/**
 * Interactive Leaflet 2D map controller for Dhaka Bus Fare (ঢাকা বাস ভাড়া).
 * Features:
 * - Keyless OpenStreetMap tiles with calm soft CSS filters (light & dark mode)
 * - Road-snapped OSRM driving polyline geometry per bus leg (memory + localStorage cached)
 * - Clean AbortController cancellation, 4s timeout, straight-line fallback with calm notice
 * - Smooth stroke-dashoffset draw-in animation (respects prefers-reduced-motion)
 * - Explicit Map Pick Mode (with 1.5 km nearest-stop snap)
 * - User geolocation marker + accuracy circle + nearest-stop popup
 * - Route legend shown ONLY when a route is actively drawn
 */

import { ROUTE_COLORS } from './constants.js';
import { computeHaversineKm } from './fare-engine.js';

const DEFAULT_DHAKA_CENTER = { lat: 23.7778, lng: 90.3981, zoom: 12 };
const DESKTOP_BREAKPOINT_PX = 1024;
const PICK_SNAP_MAX_KM = 1.5;
const OUTSIDE_DHAKA_KM = 25;
const COARSE_ACCURACY_M = 300;
const MAX_DISPLAY_RADIUS_M = 1800;
const TOP_NEAREST_COUNT = 3;

const OSM_TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const OSM_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

const OSRM_BASE_URL = 'https://router.project-osrm.org/route/v1/driving/';
const OSRM_TIMEOUT_MS = 4000;
const ROAD_CACHE_KEY = 'dhakaBusCalc:v1:roadGeoCache:v2';
const MAX_ROAD_CACHE_ENTRIES = 24;

// In-memory cache: legKey -> Array<[lat, lng]>
const roadMemoryCache = new Map();

/**
 * Load persisted OSRM geometries into memory cache safely.
 */
function hydrateRoadCache() {
  if (roadMemoryCache.size > 0) return;
  try {
    const raw = window.localStorage.getItem(ROAD_CACHE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return;
    for (const [key, coords] of Object.entries(parsed)) {
      if (Array.isArray(coords) && coords.length >= 2) {
        roadMemoryCache.set(key, coords);
      }
    }
  } catch {
    // Ignore storage read errors
  }
}

/**
 * Persist a leg geometry safely in localStorage with simple FIFO capping.
 * @param {string} key
 * @param {Array<[number, number]>} latLngs
 */
function storeRoadCache(key, latLngs) {
  roadMemoryCache.set(key, latLngs);
  if (roadMemoryCache.size > MAX_ROAD_CACHE_ENTRIES) {
    const oldestKey = roadMemoryCache.keys().next().value;
    if (oldestKey) roadMemoryCache.delete(oldestKey);
  }

  try {
    const obj = {};
    for (const [k, v] of roadMemoryCache.entries()) {
      obj[k] = v;
    }
    window.localStorage.setItem(ROAD_CACHE_KEY, JSON.stringify(obj));
  } catch {
    // Quota exceeded or restricted storage — keep memory cache only
  }
}

/**
 * Fetch exact road-snapped geometry for a sequence of stops via OSRM.
 * NEVER extracts or returns driving duration.
 * @param {Array<object>} legStops
 * @param {AbortSignal} signal
 * @returns {Promise<Array<[number, number]> | null>}
 */
async function fetchOsrmLegGeometry(legStops, signal) {
  if (!Array.isArray(legStops) || legStops.length < 2) return null;

  hydrateRoadCache();
  const cacheKey = legStops.map((s) => s.id).join('>');
  if (roadMemoryCache.has(cacheKey)) {
    return roadMemoryCache.get(cacheKey);
  }

  const waypoints = legStops.map((s) => `${s.lng},${s.lat}`).join(';');
  const url = `${OSRM_BASE_URL}${waypoints}?overview=full&geometries=geojson&continue_straight=true`;

  const timeoutController = new AbortController();
  const timerId = window.setTimeout(() => timeoutController.abort(), OSRM_TIMEOUT_MS);

  const forwardAbort = () => timeoutController.abort();
  signal?.addEventListener('abort', forwardAbort, { once: true });

  try {
    const res = await fetch(url, { signal: timeoutController.signal });
    if (!res.ok) return null;

    const data = await res.json();
    const coords = data?.routes?.[0]?.geometry?.coordinates;
    if (!Array.isArray(coords) || coords.length < 2) return null;

    // GeoJSON [lng, lat] -> Leaflet [lat, lng], rounded to 5 decimals (~1.1 m) for compact cache
    const latLngs = coords.map((pt) => [
      Math.round(pt[1] * 100000) / 100000,
      Math.round(pt[0] * 100000) / 100000,
    ]);

    storeRoadCache(cacheKey, latLngs);
    return latLngs;
  } catch {
    return null;
  } finally {
    window.clearTimeout(timerId);
    signal?.removeEventListener('abort', forwardAbort);
  }
}

/**
 * Create a Leaflet DivIcon with a WCAG 2.5.8 compliant hit target wrapper (>= 24px).
 * @param {string} className
 * @param {number} [hitSize=28]
 * @returns {object}
 */
function createPinIcon(className, hitSize = 28) {
  return window.L.divIcon({
    className: 'stop-pin-wrapper',
    html: `<div class="${className}"></div>`,
    iconSize: [hitSize, hitSize],
    iconAnchor: [hitSize / 2, hitSize / 2],
    popupAnchor: [0, -(hitSize / 2)],
  });
}

/**
 * Attach an explicit aria-label to a Leaflet marker element when added to the map.
 * @param {object} marker
 * @param {string} label
 */
function bindMarkerAriaLabel(marker, label) {
  marker.on('add', () => {
    const el = marker.getElement?.();
    if (el) {
      el.setAttribute('aria-label', label);
    }
  });
}

/**
 * Find the nearest stops sorted ascending by Haversine distance.
 * @param {{ lat: number, lng: number }} coord
 * @param {Array<object>} stops
 * @param {number} [limit=3]
 * @returns {Array<{ stop: object, distanceKm: number }>}
 */
export function findNearestStops(coord, stops, limit = TOP_NEAREST_COUNT) {
  if (!coord || !Array.isArray(stops) || stops.length === 0) return [];
  const ranked = stops.map((stop) => ({
    stop,
    distanceKm: computeHaversineKm(coord, stop),
  }));
  ranked.sort((a, b) => a.distanceKm - b.distanceKm);
  return ranked.slice(0, Math.max(1, limit));
}

/**
 * Find the single nearest stop to a coordinate pair using Haversine distance.
 * @param {{ lat: number, lng: number }} coord
 * @param {Array<object>} stops
 * @returns {{ stop: object, distanceKm: number } | null}
 */
export function findNearestStop(coord, stops) {
  return findNearestStops(coord, stops, 1)[0] ?? null;
}

/**
 * Format distance cleanly for popup labels.
 * @param {number} km
 * @returns {string}
 */
function formatDistance(km) {
  if (!Number.isFinite(km)) return '';
  return km < 1 ? `${Math.round(km * 1000)} m` : `${km.toFixed(1)} km`;
}

/**
 * Format GPS accuracy meters into a calm human-readable label.
 * @param {number} meters
 * @returns {string}
 */
function formatAccuracy(meters) {
  const m = Math.max(1, Math.round(Number(meters) || 0));
  return m >= 1000 ? `±${(m / 1000).toFixed(1)} km` : `±${m} m`;
}

/**
 * Compute viewport-aware padding for fitBounds so route lines are never hidden
 * behind the desktop sidebar or the mobile floating card / bottom sheet.
 * @param {string} mobileSnap
 * @returns {{ paddingTopLeft: [number, number], paddingBottomRight: [number, number] }}
 */
function getFitBoundsPadding(mobileSnap = 'mid') {
  if (window.innerWidth >= DESKTOP_BREAKPOINT_PX) {
    return {
      paddingTopLeft: [56, 72],
      paddingBottomRight: [56, 72],
    };
  }

  const bottomPad = mobileSnap === 'peek' ? 148 : mobileSnap === 'mid' ? Math.round(window.innerHeight * 0.56) : 168;
  return {
    paddingTopLeft: [36, 210],
    paddingBottomRight: [36, bottomPad],
  };
}

/**
 * Read active theme palette colors for Leaflet canvas/SVG paths.
 * @returns {{ isDark: boolean, direct: string, transfer1: string, transfer2: string, casing: string }}
 */
function getThemeColors() {
  const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
  return {
    isDark,
    direct: isDark ? '#10B981' : (ROUTE_COLORS.DIRECT || '#00795C'),
    transfer1: isDark ? '#F59E0B' : (ROUTE_COLORS.TRANSFER_LEG_1 || '#B85410'),
    transfer2: isDark ? '#FB923C' : (ROUTE_COLORS.TRANSFER_LEG_2 || '#9A430B'),
    casing: isDark ? '#0E1525' : '#FFFFFF',
  };
}

/**
 * Create the Leaflet map controller.
 */
export function createMapController({
  containerId,
  tileNoticeEl,
  legendEl,
  roadNoticeEl,
  onSetStart,
  onSetDest,
  onPickStop,
  onPickTooFar,
  onRetryLocation,
  onStopLiveLocation,
  onManualLocationDrag,
  onRequestPickOnMap,
  getEndpoints,
  getMobileSnap,
}) {
  if (typeof window.L === 'undefined') {
    if (tileNoticeEl) {
      tileNoticeEl.hidden = false;
      tileNoticeEl.textContent = 'Map library unavailable offline. Calculations still work.';
    }
    return {
      renderStops() {},
      renderRoute() {},
      setTheme() {},
      setPickMode() {},
      showUserLocation() {},
      panToUserLocation() {},
      clearUserLocation() {},
      recenter() {},
      zoomIn() {},
      zoomOut() {},
      invalidateSize() {},
      destroy() {},
    };
  }

  const L = window.L;
  const mapEl = document.getElementById(containerId);
  let defaultView = { ...DEFAULT_DHAKA_CENTER };
  let tileErrorCount = 0;
  let allStops = [];
  let pickTarget = null;
  let lastRouteParams = null;
  let activeFetchController = null;
  let activeRenderToken = 0;
  let userMarkerRef = null;
  let userAccuracyCircleRef = null;
  let userLocationState = null;

  const map = L.map(containerId, {
    center: [defaultView.lat, defaultView.lng],
    zoom: defaultView.zoom,
    zoomControl: false,
    keyboard: true,
    minZoom: 11,
    maxZoom: 18,
    maxBounds: [
      [23.56, 90.16],
      [24.08, 90.64],
    ],
    maxBoundsViscosity: 0.9,
  });

  function createTileLayer() {
    const layer = L.tileLayer(OSM_TILE_URL, {
      attribution: OSM_ATTRIBUTION,
      maxZoom: 19,
      keepBuffer: 3,
      updateWhenZooming: false,
    });

    layer.on('tileerror', () => {
      tileErrorCount += 1;
      if (tileErrorCount >= 4 && tileNoticeEl) {
        tileNoticeEl.hidden = false;
      }
    });

    layer.on('tileload', () => {
      if (tileNoticeEl && !tileNoticeEl.hidden) {
        tileNoticeEl.hidden = true;
      }
    });

    return layer;
  }

  let tileLayer = createTileLayer().addTo(map);

  const stopsLayer = L.layerGroup().addTo(map);
  const routeLayer = L.layerGroup().addTo(map);
  const pinsLayer = L.layerGroup().addTo(map);
  const userLocationLayer = L.layerGroup().addTo(map);

  map.on('click', (event) => {
    if (!pickTarget) return;
    const nearest = findNearestStop(
      { lat: event.latlng.lat, lng: event.latlng.lng },
      allStops
    );
    if (nearest && nearest.distanceKm <= PICK_SNAP_MAX_KM) {
      onPickStop?.(pickTarget, nearest.stop.id);
    } else {
      onPickTooFar?.(PICK_SNAP_MAX_KM);
    }
  });

  function setLegendVisible(visible) {
    if (legendEl) {
      legendEl.hidden = !visible;
    }
  }

  function setRoadNoticeVisible(visible) {
    if (roadNoticeEl) {
      roadNoticeEl.hidden = !visible;
    }
  }

  function setPickMode(target) {
    pickTarget = target === 'start' || target === 'dest' ? target : null;
    if (mapEl) {
      mapEl.classList.toggle('is-picking', Boolean(pickTarget));
    }
    if (pickTarget) {
      map.closePopup();
    }
  }

  function buildStopPopup(stop) {
    const wrap = document.createElement('div');

    const title = document.createElement('div');
    title.className = 'text-[16px] font-semibold text-ink leading-snug';
    title.textContent = stop.nameEn;

    const subtitle = document.createElement('div');
    subtitle.className = 'text-[14px] text-ink-secondary mt-0.5';
    subtitle.textContent = `${stop.nameBn} · ${stop.area}`;

    const actions = document.createElement('div');
    actions.className = 'map-popup-actions';

    const startBtn = document.createElement('button');
    startBtn.type = 'button';
    startBtn.className = 'map-popup-btn map-popup-btn--start';
    startBtn.textContent = 'Set as start';
    startBtn.addEventListener('click', () => {
      onSetStart(stop.id);
      map.closePopup();
    });

    const destBtn = document.createElement('button');
    destBtn.type = 'button';
    destBtn.className = 'map-popup-btn map-popup-btn--dest';
    destBtn.textContent = 'Set as destination';
    destBtn.addEventListener('click', () => {
      onSetDest(stop.id);
      map.closePopup();
    });

    actions.appendChild(startBtn);
    actions.appendChild(destBtn);
    wrap.appendChild(title);
    wrap.appendChild(subtitle);
    wrap.appendChild(actions);

    return wrap;
  }

  function formatUpdatedTime(timestamp) {
    if (!Number.isFinite(timestamp)) return '';
    try {
      return new Date(timestamp).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });
    } catch {
      return '';
    }
  }

  function buildLocationPopup(nearestList, { accuracy = 80, isRefining = false, isManual = false, isLive = false, updatedAt = null } = {}) {
    const wrap = document.createElement('div');
    wrap.className = 'location-popup';

    const header = document.createElement('div');
    header.className = 'flex items-center justify-between gap-2 flex-wrap';

    const title = document.createElement('div');
    title.className = 'text-[16px] font-semibold text-ink leading-snug';
    title.textContent = isManual
      ? 'Adjusted location'
      : isLive
        ? 'Your live location'
        : 'Your location';

    const isCoarse = !isManual && Number(accuracy) > COARSE_ACCURACY_M;
    const chip = document.createElement('span');
    chip.className = isCoarse
      ? 'location-accuracy-chip location-accuracy-chip--coarse'
      : 'location-accuracy-chip';
    chip.textContent = isManual
      ? 'Manual pin'
      : `Accuracy: ${formatAccuracy(accuracy)}`;

    header.appendChild(title);
    header.appendChild(chip);
    wrap.appendChild(header);

    if (isLive && !isManual) {
      const liveMeta = document.createElement('div');
      liveMeta.className = isCoarse
        ? 'location-live-meta location-live-meta--coarse'
        : 'location-live-meta';
      const dot = document.createElement('span');
      dot.className = 'live-pulse-dot';
      dot.setAttribute('aria-hidden', 'true');
      const timeLabel = updatedAt ? ` · ${formatUpdatedTime(updatedAt)}` : '';
      const text = document.createElement('span');
      text.textContent = isRefining
        ? `Refining exact GPS…${timeLabel}`
        : isCoarse
          ? `Approx (Wi-Fi/IP) · 10s${timeLabel}`
          : `Live exact GPS · 10s${timeLabel}`;
      liveMeta.appendChild(dot);
      liveMeta.appendChild(text);
      wrap.appendChild(liveMeta);
    }

    if (isRefining && !isLive) {
      const refText = document.createElement('div');
      refText.className = 'text-[14px] text-ink-secondary';
      refText.textContent = 'Refining location accuracy...';
      wrap.appendChild(refText);
    }

    if (isCoarse) {
      const note = document.createElement('div');
      note.className = 'location-approx-note';
      note.textContent = 'Device returned approximate Wi-Fi/IP location (no GPS lock yet). On phone, turn on high-accuracy GPS/Location. You can also drag the pin or pick your stop below.';
      wrap.appendChild(note);
    } else if (!isManual) {
      const hint = document.createElement('div');
      hint.className = 'text-[14px] text-ink-muted';
      hint.textContent = 'Drag this pin if you want to fine-tune your exact spot.';
      wrap.appendChild(hint);
    }

    const first = nearestList[0];
    if (first && first.distanceKm > OUTSIDE_DHAKA_KM) {
      const outsideNote = document.createElement('div');
      outsideNote.className = 'location-approx-note';
      outsideNote.textContent = `Outside Dhaka coverage — nearest stop is ${first.stop.nameEn}.`;
      wrap.appendChild(outsideNote);
    }

    // Top 3 nearest stops with one-tap Set as start / Dest buttons
    const list = document.createElement('div');
    list.className = 'nearest-stops-list';

    nearestList.forEach((item) => {
      const row = document.createElement('div');
      row.className = 'nearest-stop-row';

      const meta = document.createElement('div');
      meta.className = 'nearest-stop-meta';

      const nameEl = document.createElement('span');
      nameEl.className = 'text-[14px] font-semibold text-ink min-w-0 truncate';
      nameEl.textContent = `${item.stop.nameEn} · ${item.stop.nameBn}`;

      const distEl = document.createElement('span');
      distEl.className = 'text-[14px] text-ink-secondary tabular-nums shrink-0';
      distEl.textContent = formatDistance(item.distanceKm);

      meta.appendChild(nameEl);
      meta.appendChild(distEl);

      const btns = document.createElement('div');
      btns.className = 'nearest-stop-actions';

      const startBtn = document.createElement('button');
      startBtn.type = 'button';
      startBtn.className = 'nearest-btn-start';
      startBtn.textContent = 'Set as start';
      startBtn.addEventListener('click', () => {
        onSetStart(item.stop.id);
        map.closePopup();
      });

      const destBtn = document.createElement('button');
      destBtn.type = 'button';
      destBtn.className = 'nearest-btn-dest';
      destBtn.textContent = 'Dest';
      destBtn.setAttribute('aria-label', `Set ${item.stop.nameEn} as destination`);
      destBtn.addEventListener('click', () => {
        onSetDest(item.stop.id);
        map.closePopup();
      });

      btns.appendChild(startBtn);
      btns.appendChild(destBtn);

      row.appendChild(meta);
      row.appendChild(btns);
      list.appendChild(row);
    });

    wrap.appendChild(list);

    // Utility row: Resume/Stop live GPS + Pick on map
    const utilRow = document.createElement('div');
    utilRow.className = 'popup-util-row';

    if (isLive && !isManual && onStopLiveLocation) {
      const stopBtn = document.createElement('button');
      stopBtn.type = 'button';
      stopBtn.className = 'popup-util-btn';
      stopBtn.textContent = 'Stop live GPS';
      stopBtn.addEventListener('click', () => {
        map.closePopup();
        onStopLiveLocation();
      });
      utilRow.appendChild(stopBtn);
    } else {
      const retryBtn = document.createElement('button');
      retryBtn.type = 'button';
      retryBtn.className = 'popup-util-btn';
      retryBtn.textContent = isManual ? 'Resume live GPS' : 'Retry GPS';
      retryBtn.addEventListener('click', () => {
        map.closePopup();
        onRetryLocation?.();
      });
      utilRow.appendChild(retryBtn);
    }

    const pickBtn = document.createElement('button');
    pickBtn.type = 'button';
    pickBtn.className = 'popup-util-btn';
    pickBtn.textContent = 'Pick on map';
    pickBtn.addEventListener('click', () => {
      map.closePopup();
      onRequestPickOnMap?.();
    });

    utilRow.appendChild(pickBtn);
    wrap.appendChild(utilRow);

    return wrap;
  }

  function renderStops(stops, center) {
    allStops = Array.isArray(stops) ? stops : [];

    if (center && typeof center.lat === 'number' && typeof center.lng === 'number') {
      defaultView = {
        lat: center.lat,
        lng: center.lng,
        zoom: center.zoom ?? 12,
      };
      map.setView([defaultView.lat, defaultView.lng], defaultView.zoom);
    }

    const syncHubLabelVisibility = () => {
      map.getContainer().classList.toggle('show-hub-labels', map.getZoom() >= 13);
    };
    map.off('zoomend', syncHubLabelVisibility);
    map.on('zoomend', syncHubLabelVisibility);
    syncHubLabelVisibility();

    stopsLayer.clearLayers();

    for (const stop of allStops) {
      const icon = stop.isMajorHub
        ? createPinIcon('stop-marker-hub', 28)
        : createPinIcon('stop-marker-regular', 28);

      const accessibleLabel = `${stop.nameEn} (${stop.nameBn}) bus stop`;
      const marker = L.marker([stop.lat, stop.lng], {
        icon,
        title: `${stop.nameEn} (${stop.nameBn})`,
        alt: accessibleLabel,
        keyboard: true,
        zIndexOffset: stop.isMajorHub ? 50 : 10,
      });
      bindMarkerAriaLabel(marker, accessibleLabel);

      marker.bindTooltip(
        stop.isMajorHub ? stop.nameEn : `${stop.nameEn} · ${stop.nameBn}`,
        stop.isMajorHub
          ? {
              permanent: true,
              direction: 'bottom',
              offset: [0, 8],
              className: 'hub-map-label',
            }
          : {
              direction: 'top',
              offset: [0, -10],
              className: 'stop-tooltip',
            }
      );

      marker.bindPopup(() => buildStopPopup(stop), {
        maxWidth: 260,
      });

      marker.on('click', (event) => {
        if (pickTarget) {
          L.DomEvent.stopPropagation(event);
          map.closePopup();
          onPickStop?.(pickTarget, stop.id);
          return;
        }
        const { startId, destId } = getEndpoints();
        if (!startId && !destId) {
          onSetStart(stop.id);
        }
      });

      marker.addTo(stopsLayer);
    }
  }

  /**
   * Draw contrast-cased polyline with optional smooth stroke-dashoffset draw-in animation.
   */
  function addCasedPolyline(latLngs, color, casingColor, { dashArray = null, opacity = 0.96, animate = false } = {}) {
    if (latLngs.length < 2) return;

    L.polyline(latLngs, {
      color: casingColor,
      weight: 9,
      opacity: opacity * 0.94,
      lineCap: 'round',
      lineJoin: 'round',
      interactive: false,
    }).addTo(routeLayer);

    const mainLine = L.polyline(latLngs, {
      color,
      weight: 5,
      opacity,
      lineCap: 'round',
      lineJoin: 'round',
      dashArray: dashArray ?? undefined,
      className: animate && !dashArray ? 'route-path-draw' : undefined,
      interactive: false,
    }).addTo(routeLayer);

    if (animate && !dashArray) {
      const pathEl = mainLine.getElement?.();
      if (pathEl && typeof pathEl.getTotalLength === 'function') {
        try {
          const len = pathEl.getTotalLength();
          pathEl.style.strokeDasharray = `${len}`;
          pathEl.style.strokeDashoffset = `${len}`;
        } catch {
          // Safe fallback if SVG path not yet measured
        }
      }
    }
  }

  /**
   * Draw pins, intermediate decorative dots, and transfer hub ring.
   */
  function drawRoutePins({ stopsById, startId, destId, selectedOption }) {
    pinsLayer.clearLayers();

    if (selectedOption && Array.isArray(selectedOption.legs)) {
      const isTransfer = selectedOption.kind === 'transfer';

      selectedOption.legs.forEach((leg) => {
        const legStopIds = Array.isArray(leg.stopIds) ? leg.stopIds : [];
        const dotClass = isTransfer
          ? 'stop-marker-intermediate stop-marker-intermediate--transfer'
          : 'stop-marker-intermediate';

        legStopIds.slice(1, -1).forEach((sid) => {
          const stop = stopsById.get(sid);
          if (!stop) return;
          const dotMarker = L.marker([stop.lat, stop.lng], {
            icon: createPinIcon(dotClass, 12),
            interactive: false,
            keyboard: false,
            zIndexOffset: 200,
          });
          dotMarker.on('add', () => {
            const el = dotMarker.getElement?.();
            if (el) {
              el.removeAttribute('role');
              el.setAttribute('tabindex', '-1');
              el.setAttribute('aria-hidden', 'true');
            }
          });
          dotMarker.addTo(pinsLayer);
        });
      });

      if (isTransfer && selectedOption.transferStopId) {
        const hubStop = stopsById.get(selectedOption.transferStopId);
        if (hubStop) {
          const hubLabel = `Transfer hub: ${hubStop.nameEn} (${hubStop.nameBn})`;
          const hubMarker = L.marker([hubStop.lat, hubStop.lng], {
            icon: createPinIcon('stop-marker-transfer', 28),
            title: `Transfer at ${hubStop.nameEn}`,
            alt: hubLabel,
            zIndexOffset: 500,
          });
          bindMarkerAriaLabel(hubMarker, hubLabel);
          hubMarker.bindTooltip(`Transfer: ${hubStop.nameEn}`, {
            permanent: true,
            direction: 'top',
            offset: [0, -16],
            className: 'stop-tooltip',
          });
          hubMarker.addTo(pinsLayer);
        }
      }
    }

    const startStop = startId ? stopsById.get(startId) : null;
    if (startStop) {
      const startLabel = `Start stop: ${startStop.nameEn} (${startStop.nameBn})`;
      const startMarker = L.marker([startStop.lat, startStop.lng], {
        icon: createPinIcon('stop-marker-start', 28),
        title: `Start: ${startStop.nameEn}`,
        alt: startLabel,
        zIndexOffset: 600,
      });
      bindMarkerAriaLabel(startMarker, startLabel);
      startMarker.bindTooltip(startStop.nameEn, {
        direction: 'top',
        offset: [0, -15],
        className: 'stop-tooltip',
      });
      startMarker.addTo(pinsLayer);
    }

    const destStop = destId ? stopsById.get(destId) : null;
    if (destStop) {
      const destLabel = `Destination stop: ${destStop.nameEn} (${destStop.nameBn})`;
      const destMarker = L.marker([destStop.lat, destStop.lng], {
        icon: createPinIcon('stop-marker-dest', 28),
        title: `Destination: ${destStop.nameEn}`,
        alt: destLabel,
        zIndexOffset: 600,
      });
      bindMarkerAriaLabel(destMarker, destLabel);
      destMarker.bindTooltip(destStop.nameEn, {
        direction: 'top',
        offset: [0, -15],
        className: 'stop-tooltip',
      });
      destMarker.addTo(pinsLayer);
    }
  }

  /**
   * Fit map bounds smoothly around a coordinate list respecting sidebar/bottom-sheet padding.
   */
  function fitCoords(coords) {
    const padding = getFitBoundsPadding(getMobileSnap?.());
    if (coords.length >= 2) {
      map.fitBounds(coords, {
        paddingTopLeft: padding.paddingTopLeft,
        paddingBottomRight: padding.paddingBottomRight,
        maxZoom: 15,
        animate: true,
      });
    } else if (coords.length === 1) {
      map.flyTo(coords[0], 13.5, { duration: 0.45 });
    }
  }

  /**
   * Render selected endpoints and road-snapped OSRM polylines (with clean fallback).
   */
  async function renderRoute({ stopsById, startId, destId, selectedOption, shouldFit = true, animate = true }) {
    lastRouteParams = { stopsById, startId, destId, selectedOption };

    // Cancel stale in-flight OSRM fetch immediately
    if (activeFetchController) {
      activeFetchController.abort();
      activeFetchController = null;
    }

    const renderToken = ++activeRenderToken;
    routeLayer.clearLayers();
    setRoadNoticeVisible(false);

    drawRoutePins({ stopsById, startId, destId, selectedOption });

    if (!selectedOption || !Array.isArray(selectedOption.legs) || selectedOption.legs.length === 0) {
      setLegendVisible(false);
      if (shouldFit) {
        const singleCoords = [];
        const s = startId ? stopsById.get(startId) : null;
        const d = destId ? stopsById.get(destId) : null;
        if (s) singleCoords.push([s.lat, s.lng]);
        if (d) singleCoords.push([d.lat, d.lng]);
        fitCoords(singleCoords);
      }
      return;
    }

    setLegendVisible(true);

    const colors = getThemeColors();
    const isTransfer = selectedOption.kind === 'transfer';

    // Prepare leg stop arrays and immediate straight-line preview coordinates
    const legSpecs = selectedOption.legs.map((leg, legIndex) => {
      const legStops = (leg.stopIds ?? []).map((sid) => stopsById.get(sid)).filter(Boolean);
      const previewCoords = legStops.map((s) => [s.lat, s.lng]);
      const color = isTransfer ? (legIndex === 0 ? colors.transfer1 : colors.transfer2) : colors.direct;
      const dashArray = isTransfer ? (legIndex === 0 ? '10, 8' : '5, 7') : null;
      return { legStops, previewCoords, color, dashArray };
    });

    // Check if every leg already exists in memory/localStorage cache
    hydrateRoadCache();
    const allCached = legSpecs.every((spec) =>
      roadMemoryCache.has(spec.legStops.map((s) => s.id).join('>'))
    );

    if (allCached) {
      const allRoadCoords = [];
      legSpecs.forEach((spec) => {
        const roadCoords = roadMemoryCache.get(spec.legStops.map((s) => s.id).join('>'));
        addCasedPolyline(roadCoords, spec.color, colors.casing, {
          dashArray: spec.dashArray,
          opacity: 0.96,
          animate,
        });
        allRoadCoords.push(...roadCoords);
      });
      if (shouldFit) fitCoords(allRoadCoords);
      return;
    }

    // Draw subtle translucent dashed preview while OSRM road geometry loads
    const previewBounds = [];
    legSpecs.forEach((spec) => {
      addCasedPolyline(spec.previewCoords, spec.color, colors.casing, {
        dashArray: '6, 8',
        opacity: 0.45,
        animate: false,
      });
      previewBounds.push(...spec.previewCoords);
    });
    if (shouldFit) fitCoords(previewBounds);

    // Fetch exact road geometries in parallel
    const controller = new AbortController();
    activeFetchController = controller;

    const roadResults = await Promise.all(
      legSpecs.map((spec) => fetchOsrmLegGeometry(spec.legStops, controller.signal))
    );

    // Abort if superseded by a newer selection
    if (renderToken !== activeRenderToken || controller.signal.aborted) return;
    activeFetchController = null;

    let usedFallback = false;
    const finalCoords = [];
    routeLayer.clearLayers();

    legSpecs.forEach((spec, idx) => {
      const roadCoords = roadResults[idx];
      const coords = roadCoords && roadCoords.length >= 2 ? roadCoords : spec.previewCoords;
      if (!roadCoords || roadCoords.length < 2) {
        usedFallback = true;
      }
      addCasedPolyline(coords, spec.color, colors.casing, {
        dashArray: spec.dashArray,
        opacity: 0.96,
        animate: Boolean(animate && roadCoords),
      });
      finalCoords.push(...coords);
    });

    setRoadNoticeVisible(usedFallback);
    if (shouldFit && !usedFallback) {
      fitCoords(finalCoords);
    }
  }

  /**
   * Re-style active polylines on light/dark theme toggle (OSM tile tint swaps via CSS filter).
   */
  function setTheme() {
    if (lastRouteParams) {
      renderRoute({ ...lastRouteParams, shouldFit: false, animate: false });
    }
  }

  function showUserLocation({
    lat,
    lng,
    accuracy = 80,
    isRefining = false,
    isManual = false,
    isLive = false,
    updatedAt = Date.now(),
    shouldFit = true,
    openPopup = true,
  }) {
    const nearestList = findNearestStops({ lat, lng }, allStops, TOP_NEAREST_COUNT);
    const colors = getThemeColors();
    const numericAcc = Number(accuracy) || 80;
    const isCoarse = !isManual && numericAcc > COARSE_ACCURACY_M;
    const ringColor = isCoarse ? colors.transfer1 : colors.direct;
    const circleRadius = isManual
      ? 25
      : Math.max(18, Math.min(numericAcc, MAX_DISPLAY_RADIUS_M));

    userLocationState = {
      lat,
      lng,
      nearestList,
      accuracy: numericAcc,
      isRefining,
      isManual,
      isLive,
      updatedAt,
    };

    const dotClassName = isLive && !isManual
      ? 'user-location-dot user-location-dot--live'
      : 'user-location-dot';

    // Update existing marker/circle smoothly in place to avoid flicker on 10s polls
    if (userMarkerRef && userAccuracyCircleRef && userLocationLayer.hasLayer(userMarkerRef)) {
      userAccuracyCircleRef.setLatLng([lat, lng]);
      userAccuracyCircleRef.setRadius(circleRadius);
      userAccuracyCircleRef.setStyle({
        color: ringColor,
        opacity: isCoarse ? 0.5 : 0.4,
        fillColor: ringColor,
        fillOpacity: isCoarse ? 0.10 : 0.12,
      });

      const markerEl = userMarkerRef.getElement?.();
      if (markerEl) {
        markerEl.classList.toggle('is-live-tracking', Boolean(isLive && !isManual));
        const dotEl = markerEl.querySelector('.user-location-dot');
        if (dotEl) {
          dotEl.className = dotClassName;
        }
      }

      userMarkerRef.setLatLng([lat, lng]);

      if (userMarkerRef.isPopupOpen?.() && nearestList.length > 0) {
        userMarkerRef.setPopupContent(buildLocationPopup(nearestList, userLocationState));
      }
    } else {
      userLocationLayer.clearLayers();

      userAccuracyCircleRef = L.circle([lat, lng], {
        radius: circleRadius,
        color: ringColor,
        weight: 1.5,
        opacity: isCoarse ? 0.5 : 0.4,
        fillColor: ringColor,
        fillOpacity: isCoarse ? 0.10 : 0.12,
        className: 'user-accuracy-circle',
        interactive: false,
      }).addTo(userLocationLayer);

      userMarkerRef = L.marker([lat, lng], {
        icon: createPinIcon(dotClassName, 28),
        title: 'Your current location (drag to adjust)',
        alt: 'Your current location (drag to adjust)',
        draggable: true,
        keyboard: true,
        zIndexOffset: 700,
      });
      bindMarkerAriaLabel(userMarkerRef, 'Your current location (drag to adjust)');

      userMarkerRef.on('add', () => {
        const el = userMarkerRef?.getElement?.();
        if (el) {
          el.classList.toggle('is-live-tracking', Boolean(isLive && !isManual));
        }
      });

      userMarkerRef.bindPopup(
        () => buildLocationPopup(userLocationState?.nearestList ?? nearestList, userLocationState ?? { accuracy: numericAcc, isRefining, isManual, isLive, updatedAt }),
        {
          maxWidth: 310,
          autoPanPaddingTopLeft: window.innerWidth < DESKTOP_BREAKPOINT_PX ? [16, 204] : [24, 24],
          autoPanPaddingBottomRight: window.innerWidth < DESKTOP_BREAKPOINT_PX ? [16, 132] : [24, 24],
        }
      );

      userMarkerRef.on('dragstart', () => {
        const el = userMarkerRef?.getElement?.();
        el?.classList.remove('is-live-tracking');
      });

      userMarkerRef.on('dragend', () => {
        const next = userMarkerRef.getLatLng();
        onManualLocationDrag?.();
        showUserLocation({
          lat: next.lat,
          lng: next.lng,
          accuracy: 25,
          isRefining: false,
          isManual: true,
          isLive: false,
          updatedAt: Date.now(),
          shouldFit: false,
          openPopup: true,
        });
      });

      userMarkerRef.addTo(userLocationLayer);
    }

    if (shouldFit) {
      const firstStop = nearestList[0];
      if (!isCoarse && numericAcc <= 80) {
        // Exact GPS lock — zoom directly onto the user's real position
        map.flyTo([lat, lng], Math.max(map.getZoom(), 16), { duration: 0.45 });
      } else if (firstStop && firstStop.distanceKm <= OUTSIDE_DHAKA_KM) {
        const fitPoints = [
          [lat, lng],
          ...nearestList.map((item) => [item.stop.lat, item.stop.lng]),
        ];
        const padding = getFitBoundsPadding(getMobileSnap?.());
        map.fitBounds(fitPoints, {
          paddingTopLeft: padding.paddingTopLeft,
          paddingBottomRight: padding.paddingBottomRight,
          maxZoom: 15,
          animate: true,
        });
      } else {
        map.flyTo([lat, lng], Math.max(map.getZoom(), 15), { duration: 0.45 });
      }
    }

    if (openPopup && nearestList.length > 0 && userMarkerRef) {
      window.setTimeout(() => {
        userMarkerRef?.openPopup?.();
      }, shouldFit ? 260 : 40);
    }

    return {
      nearest: nearestList[0] ?? null,
      nearestList,
      accuracy: numericAcc,
      isCoarse,
    };
  }

  function panToUserLocation() {
    if (!userLocationState || !userMarkerRef) return false;
    const targetZoom = userLocationState.accuracy <= 80 ? 16 : 15;
    const openAfterMove = () => {
      userMarkerRef?.openPopup?.();
    };
    const dist = map.getCenter().distanceTo([userLocationState.lat, userLocationState.lng]);
    if (dist < 15 && map.getZoom() >= targetZoom) {
      openAfterMove();
      return true;
    }
    map.once('moveend', openAfterMove);
    map.flyTo([userLocationState.lat, userLocationState.lng], Math.max(map.getZoom(), targetZoom), {
      duration: 0.45,
    });
    return true;
  }

  function clearUserLocation() {
    userLocationLayer.clearLayers();
    userMarkerRef = null;
    userAccuracyCircleRef = null;
    userLocationState = null;
  }

  function recenter() {
    map.flyTo([defaultView.lat, defaultView.lng], defaultView.zoom, { duration: 0.4 });
  }

  function zoomIn() {
    map.zoomIn();
  }

  function zoomOut() {
    map.zoomOut();
  }

  function invalidateSize() {
    map.invalidateSize();
  }

  function destroy() {
    if (activeFetchController) activeFetchController.abort();
    map.remove();
  }

  return {
    renderStops,
    renderRoute,
    setTheme,
    setPickMode,
    showUserLocation,
    panToUserLocation,
    clearUserLocation,
    recenter,
    zoomIn,
    zoomOut,
    invalidateSize,
    destroy,
  };
}
