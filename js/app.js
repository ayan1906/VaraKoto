/**
 * Main entry point for Dhaka Bus Fare (ঢাকা বাস ভাড়া).
 * Coordinates pure domain modules, CARTO/OSRM Leaflet map controller,
 * Light/Dark theme persistence, Saved & Recent routes, Map Pick Mode,
 * Current Location GPS navigator, bilingual search comboboxes, and mobile bottom sheet.
 */

import { DEFAULT_FARE_POLICY, DEFAULT_PREFS } from './constants.js';
import { findRoutes } from './route-finder.js';
import { computeGroupSplit } from './split-calculator.js';
import { formatShareSummary } from './summary-formatter.js';
import {
  clearRecentSearches,
  isRouteSaved,
  loadPreferences,
  loadRecentSearches,
  loadSavedRoutes,
  removeSavedRoute,
  savePreferences,
  saveRecentSearch,
  toggleSavedRoute,
} from './storage.js';
import { createMapController } from './map-controller.js';
import { createSearchCombobox } from './search-combobox.js';
import { createBottomSheet } from './bottom-sheet.js';
import {
  getOptionKey,
  refreshIcons,
  renderNotice,
  renderPeekSummary,
  renderRecents,
  renderRoutesSection,
  renderSavedRoutes,
  renderSplitSection,
} from './ui-renderer.js';
import { announcePolite, showToast } from './toast.js';

const THEME_STORAGE_KEY = 'dhakaBusCalc:v1:theme';
const DESKTOP_BREAKPOINT_PX = 1024;
const GOOD_GPS_ACCURACY_M = 60;
const GPS_REFINE_WINDOW_MS = 8000;

/**
 * Safely read persisted theme preference; defaults to clean Light mode.
 * @returns {'light'|'dark'}
 */
function loadThemePreference() {
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'dark') return 'dark';
  } catch {
    // Ignore storage errors
  }
  return 'light';
}

/**
 * Persist theme preference safely.
 * @param {'light'|'dark'} theme
 */
function saveThemePreference(theme) {
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // Ignore storage errors
  }
}

/**
 * Copy plain text to clipboard with hidden textarea fallback for HTTP origins.
 * @param {string} text
 * @returns {Promise<boolean>}
 */
async function copyTextToClipboard(text) {
  if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to execCommand fallback
    }
  }

  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.setAttribute('readonly', '');
  textarea.style.position = 'fixed';
  textarea.style.left = '-9999px';
  textarea.style.top = '0';
  document.body.appendChild(textarea);

  let ok = false;
  try {
    textarea.select();
    textarea.setSelectionRange(0, text.length);
    ok = document.execCommand('copy');
  } catch {
    ok = false;
  } finally {
    document.body.removeChild(textarea);
  }
  return ok;
}

/**
 * Load initial persisted preferences safely merged with defaults.
 * @returns {object}
 */
function getInitialPrefs() {
  const saved = loadPreferences();
  return {
    ...DEFAULT_PREFS,
    ...(saved && typeof saved === 'object' ? saved : {}),
  };
}

/**
 * Application boot function.
 */
function initApp() {
  const dom = {
    envNotice: document.getElementById('env-notice'),
    startInput: document.getElementById('start-input'),
    startListbox: document.getElementById('start-listbox'),
    startClearBtn: document.getElementById('start-clear-btn'),
    destInput: document.getElementById('dest-input'),
    destListbox: document.getElementById('dest-listbox'),
    destClearBtn: document.getElementById('dest-clear-btn'),
    pickStartBtn: document.getElementById('pick-start-btn'),
    pickDestBtn: document.getElementById('pick-dest-btn'),
    mapPickBanner: document.getElementById('map-pick-banner'),
    mapPickText: document.getElementById('map-pick-text'),
    mapPickCancel: document.getElementById('map-pick-cancel'),
    mapLegend: document.getElementById('map-legend'),
    mapRoadNotice: document.getElementById('map-road-notice'),
    themeToggleBtns: document.querySelectorAll('[data-theme-toggle]'),
    swapBtn: document.getElementById('swap-btn'),
    studentToggleBtn: document.getElementById('student-toggle-btn'),
    studentRoundRow: document.getElementById('student-round-row'),
    studentRoundGroup: document.getElementById('student-round-group'),
    busFilterGroup: document.getElementById('bus-filter-group'),
    savedSection: document.getElementById('saved-section'),
    recentsSection: document.getElementById('recents-section'),
    routesSection: document.getElementById('routes-section'),
    splitSection: document.getElementById('split-section'),
    sheetEl: document.getElementById('results-sheet'),
    sheetDragArea: document.getElementById('sheet-drag-area'),
    sheetHandleBtn: document.getElementById('sheet-handle-btn'),
    sheetPeekSummary: document.getElementById('sheet-peek-summary'),
    sheetBody: document.getElementById('sheet-body'),
    mapZoomIn: document.getElementById('map-zoom-in'),
    mapZoomOut: document.getElementById('map-zoom-out'),
    mapLocateBtn: document.getElementById('map-locate-btn'),
    mapRecenter: document.getElementById('map-recenter'),
    mapTileNotice: document.getElementById('map-tile-notice'),
  };

  const initialPrefs = getInitialPrefs();
  const initialTheme = document.documentElement.getAttribute('data-theme') === 'dark'
    ? 'dark'
    : loadThemePreference();

  const state = {
    theme: initialTheme,
    stops: [],
    stopsById: new Map(),
    routes: [],
    farePolicy: { ...DEFAULT_FARE_POLICY },
    startId: null,
    destId: null,
    mapPickTarget: null,
    isLocating: false,
    studentPass: Boolean(initialPrefs.studentPass),
    studentRoundMode: initialPrefs.studentRoundMode === 'exact1' ? 'exact1' : 'nearest5',
    busTypeFilter: ['all', 'Local/Sitting', 'AC'].includes(initialPrefs.busTypeFilter)
      ? initialPrefs.busTypeFilter
      : 'all',
    roundUpToFive: Boolean(initialPrefs.roundUpToFive),
    summaryLang: ['bn', 'en', 'both'].includes(initialPrefs.summaryLang)
      ? initialPrefs.summaryLang
      : 'both',
    regularCount: 1,
    studentCount: 0,
    paidById: 'pool',
    customLabels: {},
    editingTravelerId: null,
    showAllOptions: false,
    routeResult: null,
    selectedOptionKey: null,
    selectedOption: null,
    splitResult: null,
    lastDisplayedFare: null,
    savedRoutes: loadSavedRoutes(),
    recents: loadRecentSearches(),
  };

  function persistPrefs() {
    savePreferences({
      studentPass: state.studentPass,
      studentRoundMode: state.studentRoundMode,
      roundUpToFive: state.roundUpToFive,
      busTypeFilter: state.busTypeFilter,
      summaryLang: state.summaryLang,
    });
  }

  function applyTheme(nextTheme, { persist = true, updateMap = true } = {}) {
    state.theme = nextTheme === 'dark' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', state.theme);
    const isDark = state.theme === 'dark';

    dom.themeToggleBtns.forEach((btn) => {
      btn.setAttribute('aria-pressed', isDark ? 'true' : 'false');
      btn.setAttribute('aria-label', isDark ? 'Switch to light mode' : 'Switch to dark mode');
      btn.textContent = '';
      const icon = document.createElement('i');
      icon.setAttribute('data-lucide', isDark ? 'sun' : 'moon');
      icon.className = 'w-[18px] h-[18px]';
      icon.setAttribute('aria-hidden', 'true');
      btn.appendChild(icon);
    });

    if (persist) {
      saveThemePreference(state.theme);
    }

    if (updateMap) {
      mapController.setTheme(state.theme);
    }

    refreshIcons();
  }

  const bottomSheet = createBottomSheet({
    sheetEl: dom.sheetEl,
    dragAreaEl: dom.sheetDragArea,
    handleBtnEl: dom.sheetHandleBtn,
    onSnapChange: () => {
      renderPeek();
      window.setTimeout(() => mapController.invalidateSize(), 60);
    },
  });

  const mapController = createMapController({
    containerId: 'map',
    tileNoticeEl: dom.mapTileNotice,
    legendEl: dom.mapLegend,
    roadNoticeEl: dom.mapRoadNotice,
    getEndpoints: () => ({ startId: state.startId, destId: state.destId }),
    getMobileSnap: () => bottomSheet.getSnap(),
    onSetStart: (stopId) => {
      clearMapPickMode();
      setStartStop(stopId, { shouldFit: true });
    },
    onSetDest: (stopId) => {
      clearMapPickMode();
      setDestStop(stopId, { shouldFit: true });
    },
    onPickStop: (target, stopId) => {
      clearMapPickMode();
      const stop = state.stopsById.get(stopId);
      if (target === 'start') {
        setStartStop(stopId, { shouldFit: true });
        if (stop) showToast(`Start set to ${stop.nameEn}`);
      } else {
        setDestStop(stopId, { shouldFit: true });
        if (stop) showToast(`Destination set to ${stop.nameEn}`);
      }
    },
    onPickTooFar: (maxKm) => {
      showToast(`No bus stop within ${maxKm} km — tap closer to a stop`);
    },
    onRetryLocation: () => locateCurrentPosition(),
    onRequestPickOnMap: () => startMapPickMode('start'),
  });

  function syncPickModeUI() {
    const active = state.mapPickTarget;
    dom.pickStartBtn.setAttribute('aria-pressed', active === 'start' ? 'true' : 'false');
    dom.pickDestBtn.setAttribute('aria-pressed', active === 'dest' ? 'true' : 'false');
    dom.mapPickBanner.hidden = !active;
    document.body.classList.toggle('is-picking-map', Boolean(active));

    if (active === 'start') {
      dom.mapPickText.textContent = 'Tap a stop on the map for Start';
    } else if (active === 'dest') {
      dom.mapPickText.textContent = 'Tap a stop on the map for Destination';
    }

    mapController.setPickMode(active);
  }

  function startMapPickMode(target) {
    stopLocationWatch();
    if (state.mapPickTarget === target) {
      clearMapPickMode();
      return;
    }
    state.mapPickTarget = target;
    startCombobox.close();
    destCombobox.close();

    if (window.innerWidth < DESKTOP_BREAKPOINT_PX && bottomSheet.getSnap() !== 'peek') {
      bottomSheet.setSnap('peek');
    }

    syncPickModeUI();
    announcePolite(`Map pick mode active. Tap a stop on the map for ${target === 'start' ? 'start' : 'destination'}.`);
  }

  function clearMapPickMode() {
    if (!state.mapPickTarget) return;
    state.mapPickTarget = null;
    syncPickModeUI();
  }

  let activeWatchId = null;
  let activeRefineTimerId = null;

  function stopLocationWatch() {
    if (activeRefineTimerId !== null) {
      window.clearTimeout(activeRefineTimerId);
      activeRefineTimerId = null;
    }
    if (activeWatchId !== null && navigator.geolocation?.clearWatch) {
      navigator.geolocation.clearWatch(activeWatchId);
      activeWatchId = null;
    }
    state.isLocating = false;
    dom.mapLocateBtn.classList.remove('is-busy');
    dom.mapLocateBtn.setAttribute('aria-busy', 'false');
  }

  function finalizeLocationFix(bestFix) {
    stopLocationWatch();
    if (!bestFix) {
      showToast('Location request timed out');
      return;
    }
    dom.mapLocateBtn.classList.add('is-active');
    const info = mapController.showUserLocation({
      lat: bestFix.lat,
      lng: bestFix.lng,
      accuracy: bestFix.accuracy,
      isRefining: false,
      shouldFit: true,
      openPopup: true,
    });
    if (info?.nearest) {
      announcePolite(
        `Location ready. Nearest stops: ${info.nearestList.map((n) => n.stop.nameEn).join(', ')}.`
      );
    }
  }

  function locateCurrentPosition() {
    stopLocationWatch();

    if (!navigator.geolocation || typeof navigator.geolocation.watchPosition !== 'function') {
      showToast('Location is not supported on this browser');
      return;
    }

    state.isLocating = true;
    dom.mapLocateBtn.classList.add('is-busy');
    dom.mapLocateBtn.setAttribute('aria-busy', 'true');
    announcePolite('Finding your current location.');

    if (window.innerWidth < DESKTOP_BREAKPOINT_PX && bottomSheet.getSnap() !== 'peek') {
      bottomSheet.setSnap('peek');
    }

    let bestFix = null;
    let firstShown = false;

    activeRefineTimerId = window.setTimeout(() => {
      finalizeLocationFix(bestFix);
    }, GPS_REFINE_WINDOW_MS);

    activeWatchId = navigator.geolocation.watchPosition(
      (position) => {
        const fix = {
          lat: position.coords.latitude,
          lng: position.coords.longitude,
          accuracy: Number.isFinite(position.coords.accuracy) ? position.coords.accuracy : 1000,
        };

        const improved = !bestFix || fix.accuracy < bestFix.accuracy;
        if (improved) {
          bestFix = fix;
        }

        if (bestFix.accuracy <= GOOD_GPS_ACCURACY_M) {
          finalizeLocationFix(bestFix);
          return;
        }

        if (improved) {
          if (!firstShown) {
            showToast('Refining location accuracy...');
          }
          mapController.showUserLocation({
            lat: bestFix.lat,
            lng: bestFix.lng,
            accuracy: bestFix.accuracy,
            isRefining: true,
            shouldFit: !firstShown,
            openPopup: true,
          });
          firstShown = true;
        }
      },
      (error) => {
        if (bestFix) {
          finalizeLocationFix(bestFix);
          return;
        }
        stopLocationWatch();
        if (error && error.code === 1) {
          showToast('Location permission denied');
        } else if (error && error.code === 3) {
          showToast('Location request timed out');
        } else {
          showToast('Location unavailable');
        }
      },
      {
        enableHighAccuracy: true,
        maximumAge: 0,
        timeout: 12000,
      }
    );
  }

  const startCombobox = createSearchCombobox({
    input: dom.startInput,
    listbox: dom.startListbox,
    clearBtn: dom.startClearBtn,
    idPrefix: 'start',
    getStops: () => state.stops,
    onSelect: (stopId) => setStartStop(stopId, { shouldFit: true }),
  });

  const destCombobox = createSearchCombobox({
    input: dom.destInput,
    listbox: dom.destListbox,
    clearBtn: dom.destClearBtn,
    idPrefix: 'dest',
    getStops: () => state.stops,
    onSelect: (stopId) => setDestStop(stopId, { shouldFit: true }),
  });

  function syncTopControls() {
    dom.studentToggleBtn.setAttribute('aria-pressed', state.studentPass ? 'true' : 'false');
    dom.studentRoundRow.hidden = !state.studentPass;

    dom.studentRoundGroup.querySelectorAll('[data-round-mode]').forEach((btn) => {
      const mode = btn.getAttribute('data-round-mode');
      btn.setAttribute('aria-pressed', mode === state.studentRoundMode ? 'true' : 'false');
    });

    dom.busFilterGroup.querySelectorAll('[data-filter]').forEach((btn) => {
      const filter = btn.getAttribute('data-filter');
      btn.setAttribute('aria-pressed', filter === state.busTypeFilter ? 'true' : 'false');
    });
  }

  function resolveSelectedOption(result) {
    if (!result || result.status !== 'ok' || !Array.isArray(result.all) || result.all.length === 0) {
      state.selectedOptionKey = null;
      state.selectedOption = null;
      return;
    }

    if (state.selectedOptionKey) {
      const match = result.all.find((opt) => getOptionKey(opt) === state.selectedOptionKey);
      if (match) {
        state.selectedOption = match;
        return;
      }
    }

    const fallback = result.comparison?.cheapest ?? result.all[0];
    state.selectedOption = fallback;
    state.selectedOptionKey = getOptionKey(fallback);
  }

  function validPaidById() {
    if (state.paidById === 'pool') return 'pool';
    const match = state.paidById.match(/^(regular|student)-(\d+)$/);
    if (!match) return 'pool';
    const type = match[1];
    const index = Number(match[2]);
    if (type === 'regular' && index >= 1 && index <= state.regularCount) return state.paidById;
    if (type === 'student' && index >= 1 && index <= state.studentCount) return state.paidById;
    return 'pool';
  }

  function recomputeSplit() {
    if (!state.selectedOption) {
      state.splitResult = null;
      return;
    }

    state.paidById = validPaidById();
    state.splitResult = computeGroupSplit({
      selectedOption: state.selectedOption,
      regularCount: state.regularCount,
      studentCount: state.studentCount,
      paidById: state.paidById,
      roundUpToFive: state.roundUpToFive,
      customLabels: state.customLabels,
    });
  }

  function pickStopPair(startId, destId) {
    state.startId = startId;
    state.destId = destId;
    startCombobox.setSelectedStop(state.stopsById.get(startId) ?? null);
    destCombobox.setSelectedStop(state.stopsById.get(destId) ?? null);
    recalculateRoutes({ shouldFitMap: true, saveRecent: true, expandMobile: true, announce: true });
  }

  function renderPeek() {
    renderPeekSummary(dom.sheetPeekSummary, {
      selectedOption: state.selectedOption,
      studentPass: state.studentPass,
      routeStatus: state.routeResult?.status ?? 'idle',
      currentSnap: bottomSheet.getSnap(),
      onToggleDetails: () => {
        bottomSheet.setSnap(bottomSheet.getSnap() === 'peek' ? 'mid' : 'peek');
      },
    });
  }

  function renderAll({ shouldFitMap = false, announce = false, updateMap = true } = {}) {
    syncTopControls();

    const currentFare = state.selectedOption
      ? (state.studentPass ? state.selectedOption.totalEffectiveFare : state.selectedOption.totalRegularFare)
      : null;
    const fareChanged = currentFare !== null && state.lastDisplayedFare !== null && currentFare !== state.lastDisplayedFare;
    state.lastDisplayedFare = currentFare;

    const currentIsSaved = Boolean(state.startId && state.destId && isRouteSaved(state.startId, state.destId));

    renderRoutesSection(dom.routesSection, {
      stopsById: state.stopsById,
      startId: state.startId,
      destId: state.destId,
      routeResult: state.routeResult,
      selectedOption: state.selectedOption,
      selectedOptionKey: state.selectedOptionKey,
      studentPass: state.studentPass,
      fareChanged,
      isSaved: currentIsSaved,
      showAllOptions: state.showAllOptions,
      onSelectOption: (key) => {
        state.selectedOptionKey = key;
        resolveSelectedOption(state.routeResult);
        recomputeSplit();
        renderAll({ shouldFitMap: true, announce: false, updateMap: true });
      },
      onToggleMoreOptions: () => {
        state.showAllOptions = !state.showAllOptions;
        renderAll({ shouldFitMap: false, updateMap: false });
      },
      onToggleSave: () => {
        if (!state.startId || !state.destId) return;
        const result = toggleSavedRoute(state.startId, state.destId);
        state.savedRoutes = result.routes;
        showToast(result.saved ? 'Route saved' : 'Removed from saved');
        renderAll({ shouldFitMap: false, updateMap: false });
      },
      onUseNearestStop: () => locateCurrentPosition(),
    });

    renderSavedRoutes(dom.savedSection, state.savedRoutes, state.stopsById, {
      onPickRoute: pickStopPair,
      onRemoveSaved: (startId, destId) => {
        state.savedRoutes = removeSavedRoute(startId, destId);
        showToast('Removed from saved');
        renderAll({ shouldFitMap: false, updateMap: false });
      },
    });

    renderRecents(dom.recentsSection, state.recents, state.stopsById, {
      onPickRecent: pickStopPair,
      onClearRecents: () => {
        state.recents = clearRecentSearches();
        renderAll({ shouldFitMap: false, updateMap: false });
        showToast('Recent routes cleared');
      },
    });

    renderSplitSection(dom.splitSection, {
      selectedOption: state.selectedOption,
      splitResult: state.splitResult,
      regularCount: state.regularCount,
      studentCount: state.studentCount,
      paidById: state.paidById,
      roundUpToFive: state.roundUpToFive,
      summaryLang: state.summaryLang,
      editingTravelerId: state.editingTravelerId,
      onChangeCounts: (nextRegular, nextStudent) => {
        state.regularCount = Math.max(0, nextRegular);
        state.studentCount = Math.max(0, nextStudent);
        if (state.regularCount + state.studentCount === 0) {
          state.regularCount = 1;
        }
        recomputeSplit();
        renderAll({ shouldFitMap: false, updateMap: false });
        announcePolite(`Group updated to ${state.regularCount} regular and ${state.studentCount} student.`);
      },
      onChangePaidBy: (nextPaidById) => {
        state.paidById = nextPaidById;
        recomputeSplit();
        renderAll({ shouldFitMap: false, updateMap: false });
      },
      onToggleRoundUp: () => {
        state.roundUpToFive = !state.roundUpToFive;
        persistPrefs();
        recomputeSplit();
        renderAll({ shouldFitMap: false, updateMap: false });
      },
      onChangeSummaryLang: (nextLang) => {
        state.summaryLang = nextLang;
        persistPrefs();
        renderAll({ shouldFitMap: false, updateMap: false });
      },
      onStartRename: (travelerId) => {
        state.editingTravelerId = travelerId;
        renderAll({ shouldFitMap: false, updateMap: false });
      },
      onSaveRename: (travelerId, rawName) => {
        const cleaned = String(rawName ?? '').trim().slice(0, 32);
        const nextLabels = { ...state.customLabels };
        if (cleaned) {
          nextLabels[travelerId] = cleaned;
        } else {
          delete nextLabels[travelerId];
        }
        state.customLabels = nextLabels;
        state.editingTravelerId = null;
        recomputeSplit();
        renderAll({ shouldFitMap: false, updateMap: false });
      },
      onCancelRename: () => {
        state.editingTravelerId = null;
        renderAll({ shouldFitMap: false, updateMap: false });
      },
      onCopySummary: async () => {
        if (!state.selectedOption || !state.splitResult) return;
        const summary = formatShareSummary(
          state.selectedOption,
          state.stopsById,
          state.splitResult,
          { lang: state.summaryLang }
        );
        const copied = await copyTextToClipboard(summary);
        if (copied) {
          showToast('Copied');
          announcePolite('Copied fare summary to clipboard.');
        } else {
          showToast('Could not copy summary');
        }
      },
    });

    renderPeek();

    if (updateMap) {
      mapController.renderRoute({
        stopsById: state.stopsById,
        startId: state.startId,
        destId: state.destId,
        selectedOption: state.selectedOption,
        shouldFit: shouldFitMap,
      });
    }

    if (announce && state.routeResult) {
      const startStop = state.stopsById.get(state.startId);
      const destStop = state.stopsById.get(state.destId);
      if (state.routeResult.status === 'ok' && startStop && destStop) {
        announcePolite(
          `Found ${state.routeResult.all.length} route options from ${startStop.nameEn} to ${destStop.nameEn}.`
        );
      } else if (state.routeResult.status === 'same-stop') {
        announcePolite('Start and destination are the same stop.');
      } else if (state.routeResult.status === 'no-route') {
        announcePolite('No matching routes found for the current filter.');
      }
    }
  }

  function revealResultsAfterSearch() {
    if (dom.sheetBody) {
      dom.sheetBody.scrollTop = 0;
    }
  }

  function recalculateRoutes({ shouldFitMap = true, saveRecent = false, expandMobile = false, announce = true, updateMap = true } = {}) {
    if (!state.startId || !state.destId) {
      state.routeResult = null;
      state.selectedOption = null;
      state.selectedOptionKey = null;
      state.splitResult = null;
      renderAll({ shouldFitMap, announce: false, updateMap });
      return;
    }

    const result = findRoutes(
      state.startId,
      state.destId,
      state.stopsById,
      state.routes,
      state.farePolicy,
      {
        studentPass: state.studentPass,
        studentRoundMode: state.studentRoundMode,
        busTypeFilter: state.busTypeFilter,
      }
    );

    state.routeResult = result;
    resolveSelectedOption(result);
    recomputeSplit();

    if (saveRecent && result.status === 'ok') {
      state.recents = saveRecentSearch(state.startId, state.destId);
    }

    if (expandMobile && window.innerWidth < DESKTOP_BREAKPOINT_PX) {
      bottomSheet.setSnap('mid');
    }

    renderAll({ shouldFitMap, announce, updateMap });

    if (saveRecent || expandMobile) {
      window.requestAnimationFrame(revealResultsAfterSearch);
    }
  }

  function setStartStop(stopId, { shouldFit = true } = {}) {
    state.startId = stopId;
    startCombobox.setSelectedStop(stopId ? state.stopsById.get(stopId) ?? null : null);
    recalculateRoutes({
      shouldFitMap: shouldFit,
      saveRecent: Boolean(state.startId && state.destId),
      expandMobile: Boolean(state.startId && state.destId),
      announce: true,
    });
  }

  function setDestStop(stopId, { shouldFit = true } = {}) {
    state.destId = stopId;
    destCombobox.setSelectedStop(stopId ? state.stopsById.get(stopId) ?? null : null);
    recalculateRoutes({
      shouldFitMap: shouldFit,
      saveRecent: Boolean(state.startId && state.destId),
      expandMobile: Boolean(state.startId && state.destId),
      announce: true,
    });
  }

  // Theme toggle bindings
  dom.themeToggleBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      applyTheme(state.theme === 'dark' ? 'light' : 'dark');
    });
  });

  // Map Pick Mode bindings
  dom.pickStartBtn.addEventListener('click', () => startMapPickMode('start'));
  dom.pickDestBtn.addEventListener('click', () => startMapPickMode('dest'));
  dom.mapPickCancel.addEventListener('click', () => clearMapPickMode());

  window.addEventListener('beforeunload', stopLocationWatch);

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && state.mapPickTarget) {
      clearMapPickMode();
    }
  });

  // Controls bindings
  dom.swapBtn.addEventListener('click', () => {
    const prevStart = state.startId;
    const prevDest = state.destId;
    state.startId = prevDest;
    state.destId = prevStart;
    startCombobox.setSelectedStop(state.startId ? state.stopsById.get(state.startId) ?? null : null);
    destCombobox.setSelectedStop(state.destId ? state.stopsById.get(state.destId) ?? null : null);
    recalculateRoutes({ shouldFitMap: true, saveRecent: false, announce: true });
  });

  dom.studentToggleBtn.addEventListener('click', () => {
    state.studentPass = !state.studentPass;
    persistPrefs();
    recalculateRoutes({ shouldFitMap: false, announce: false, updateMap: false });
  });

  dom.studentRoundGroup.addEventListener('click', (event) => {
    const btn = event.target.closest('[data-round-mode]');
    if (!btn) return;
    const mode = btn.getAttribute('data-round-mode');
    if (mode !== 'nearest5' && mode !== 'exact1') return;
    if (state.studentRoundMode === mode) return;
    state.studentRoundMode = mode;
    persistPrefs();
    recalculateRoutes({ shouldFitMap: false, announce: false, updateMap: false });
  });

  dom.busFilterGroup.addEventListener('click', (event) => {
    const btn = event.target.closest('[data-filter]');
    if (!btn) return;
    const filter = btn.getAttribute('data-filter');
    if (!['all', 'Local/Sitting', 'AC'].includes(filter)) return;
    if (state.busTypeFilter === filter) return;
    state.busTypeFilter = filter;
    state.selectedOptionKey = null;
    persistPrefs();
    recalculateRoutes({ shouldFitMap: true, announce: true, updateMap: true });
  });

  dom.mapZoomIn.addEventListener('click', () => mapController.zoomIn());
  dom.mapZoomOut.addEventListener('click', () => mapController.zoomOut());
  dom.mapLocateBtn.addEventListener('click', () => locateCurrentPosition());
  dom.mapRecenter.addEventListener('click', () => mapController.recenter());

  applyTheme(state.theme, { persist: false, updateMap: false });

  if (window.location.protocol === 'file:') {
    renderNotice(dom.envNotice, {
      message: 'Local file mode blocks loading route data. Serve this folder over HTTP using: python -m http.server 8000',
      tone: 'danger',
      icon: 'alert-triangle',
    });
    renderNotice(dom.routesSection, {
      message: 'Start a local server (python -m http.server 8000) and open http://localhost:8000 to load stops and routes.',
      tone: 'info',
      icon: 'terminal',
    });
    return;
  }

  async function loadTransitData() {
    try {
      const [stopsRes, routesRes] = await Promise.all([
        fetch('./data/stops.json'),
        fetch('./data/routes.json'),
      ]);

      if (!stopsRes.ok || !routesRes.ok) {
        throw new Error(`HTTP ${stopsRes.status} / ${routesRes.status}`);
      }

      const [stopsJson, routesJson] = await Promise.all([
        stopsRes.json(),
        routesRes.json(),
      ]);

      const rawStops = Array.isArray(stopsJson.stops) ? stopsJson.stops : [];
      const activeRoutes = (Array.isArray(routesJson.routes) ? routesJson.routes : []).filter(
        (r) => r && r.active !== false && r.withinDhaka !== false,
      );
      const activeStopIds = new Set();
      for (const r of activeRoutes) {
        if (Array.isArray(r.stops)) {
          for (const entry of r.stops) {
            if (entry && entry.stopId) activeStopIds.add(entry.stopId);
          }
        }
      }
      const stops = rawStops.filter((s) => activeStopIds.has(s.id));
      state.stops = stops;
      state.stopsById = new Map(stops.map((s) => [s.id, s]));
      state.routes = activeRoutes;
      state.farePolicy = {
        ...DEFAULT_FARE_POLICY,
        ...(routesJson.farePolicy && typeof routesJson.farePolicy === 'object' ? routesJson.farePolicy : {}),
      };

      mapController.renderStops(state.stops, stopsJson.defaultCenter);

      // Apply optional URL query params (?from=stop-id&to=stop-id&student=1&bus=AC)
      const params = new URLSearchParams(window.location.search);
      const qFrom = params.get('from');
      const qTo = params.get('to');
      const qStudent = params.get('student');
      const qBus = params.get('bus');

      let hasQueryTrip = false;
      if (qStudent === '1' || qStudent === 'true') {
        state.studentPass = true;
      }
      if (qBus === 'AC' || qBus === 'Local/Sitting' || qBus === 'all') {
        state.busTypeFilter = qBus;
      }
      if (qFrom && state.stopsById.has(qFrom)) {
        state.startId = qFrom;
        startCombobox.setSelectedStop(state.stopsById.get(qFrom));
        hasQueryTrip = true;
      }
      if (qTo && state.stopsById.has(qTo) && qTo !== state.startId) {
        state.destId = qTo;
        destCombobox.setSelectedStop(state.stopsById.get(qTo));
        hasQueryTrip = true;
      }

      if (hasQueryTrip && state.startId && state.destId) {
        recalculateRoutes({ shouldFitMap: true, saveRecent: true, announce: true });
      } else {
        renderAll({ shouldFitMap: false });
      }
    } catch (error) {
      renderNotice(dom.envNotice, {
        message: 'Could not load Dhaka stop or route data. Check that data/stops.json and data/routes.json are served.',
        tone: 'danger',
        icon: 'alert-triangle',
      });
      renderNotice(dom.routesSection, {
        message: `Data load error: ${error instanceof Error ? error.message : 'Unknown error'}`,
        tone: 'danger',
        icon: 'alert-circle',
      });
    }
  }

  syncTopControls();
  loadTransitData();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initApp);
} else {
  initApp();
}
