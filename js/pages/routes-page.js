/**
 * Routes Directory page controller (routes.html).
 * Loads live data from data/routes.json and data/stops.json, provides
 * search, type & student eligibility filtering, and expandable stop timelines.
 */

import { escapeHtml, initSiteShell, loadSiteTransitData, refreshLucideIcons } from '../site-shell.js';

initSiteShell('routes.html');

const state = {
  routes: [],
  stopsById: new Map(),
  search: '',
  busFilter: 'all',
  studentOnly: false,
  expandedIds: new Set(),
};

const els = {
  statTotal: document.getElementById('stat-total-routes'),
  statLocal: document.getElementById('stat-local-routes'),
  statAc: document.getElementById('stat-ac-routes'),
  statStops: document.getElementById('stat-total-stops'),
  searchInput: document.getElementById('routes-search'),
  busFilterGroup: document.getElementById('routes-bus-filter'),
  studentToggle: document.getElementById('routes-student-toggle'),
  resultsCount: document.getElementById('routes-count'),
  container: document.getElementById('routes-list'),
};

function getFilteredRoutes() {
  const q = state.search.trim().toLowerCase();
  return state.routes.filter((route) => {
    if (state.busFilter !== 'all' && route.busType !== state.busFilter) return false;
    if (state.studentOnly && !route.studentPassEligible) return false;
    if (!q) return true;

    const haystacks = [
      route.nameEn,
      route.nameBn,
      route.busType,
      route.notesEn || '',
      route.notesBn || '',
    ];

    for (const s of route.stops || []) {
      const stop = state.stopsById.get(s.stopId);
      if (stop) {
        haystacks.push(stop.nameEn, stop.nameBn, stop.area || '');
        if (Array.isArray(stop.aliases)) {
          haystacks.push(...stop.aliases);
        }
      }
    }

    return haystacks.some((h) => String(h).toLowerCase().includes(q));
  });
}

function renderRoutes() {
  const filtered = getFilteredRoutes();
  els.resultsCount.textContent = `Showing ${filtered.length} of ${state.routes.length} routes`;

  if (filtered.length === 0) {
    els.container.innerHTML = `
      <div class="empty-state">
        <span class="empty-state-icon"><i data-lucide="bus" class="w-6 h-6"></i></span>
        <p style="margin:0;font-weight:600;">No matching routes found</p>
        <p style="margin:0;font-size:14px;color:var(--text-secondary);">Try clearing your search or switching the bus type filter.</p>
      </div>
    `;
    refreshLucideIcons();
    return;
  }

  els.container.innerHTML = filtered
    .map((route) => {
      const stops = Array.isArray(route.stops) ? route.stops : [];
      const first = stops[0] ? state.stopsById.get(stops[0].stopId) : null;
      const last = stops[stops.length - 1] ? state.stopsById.get(stops[stops.length - 1].stopId) : null;
      const totalKm = stops.length > 0 ? Number(stops[stops.length - 1].kmFromStart || 0).toFixed(1) : '0';
      const maxFare = stops.length > 0 ? Number(stops[stops.length - 1].fareFromStart || 0) : 0;
      const isExpanded = state.expandedIds.has(route.id);
      const isAc = route.busType === 'AC';
      const mapUrl =
        first && last
          ? `index.html?from=${encodeURIComponent(first.id)}&to=${encodeURIComponent(last.id)}`
          : 'index.html';

      const stopsHtml = isExpanded
        ? `
          <div class="route-stops-list" aria-label="Stops along ${escapeHtml(route.nameEn)}">
            ${stops
              .map((entry, idx) => {
                const st = state.stopsById.get(entry.stopId);
                const label = st ? st.nameEn : entry.stopId;
                const km = Number(entry.kmFromStart || 0).toFixed(1);
                return `
                  <a href="index.html?from=${encodeURIComponent(first?.id || entry.stopId)}&to=${encodeURIComponent(entry.stopId)}" class="stop-pill" title="Calculate fare to ${escapeHtml(label)}">
                    <span>${idx + 1}. ${escapeHtml(label)}</span>
                    <span class="stop-pill-km">${km} km</span>
                  </a>
                `;
              })
              .join('')}
          </div>
        `
        : '';

      return `
        <article class="route-card" data-route-id="${escapeHtml(route.id)}">
          <div class="route-card-head">
            <div>
              <h2 class="panel-card-title" style="margin:0;">
                ${escapeHtml(route.nameEn)}
                <span style="font-weight:500;font-size:15px;color:var(--text-secondary);">· ${escapeHtml(route.nameBn)}</span>
              </h2>
              <div class="route-endpoints" style="margin-top:4px;">
                <i data-lucide="map-pin" class="w-4 h-4"></i>
                <strong>${escapeHtml(first ? first.nameEn : '—')}</strong>
                <span aria-hidden="true">⇄</span>
                <strong>${escapeHtml(last ? last.nameEn : '—')}</strong>
              </div>
            </div>
            <div style="display:flex;flex-wrap:wrap;gap:6px;">
              <span class="badge ${isAc ? 'badge-transfer' : 'badge-direct'}">${escapeHtml(route.busType)}</span>
              <span class="badge ${route.studentPassEligible ? 'badge-direct' : 'badge-neutral'}">
                ${route.studentPassEligible ? 'Half Pass OK' : 'No Half Pass'}
              </span>
            </div>
          </div>

          <div class="route-stats-row">
            <span><i data-lucide="milestone" class="w-4 h-4"></i> ${totalKm} km total</span>
            <span><i data-lucide="banknote" class="w-4 h-4"></i> ৳${escapeHtml(route.minRegularFare ?? 10)} – ৳${maxFare}</span>
            <span><i data-lucide="list" class="w-4 h-4"></i> ${stops.length} stops</span>
            ${route.avgFrequencyMin ? `<span><i data-lucide="clock" class="w-4 h-4"></i> ~${route.avgFrequencyMin} min</span>` : ''}
          </div>

          ${route.notesEn ? `<p style="margin:0;font-size:13px;color:var(--text-muted);">${escapeHtml(route.notesEn)}</p>` : ''}

          ${stopsHtml}

          <div class="route-card-actions">
            <button type="button" class="btn-secondary btn-sm" data-toggle-stops="${escapeHtml(route.id)}" aria-expanded="${isExpanded}">
              <i data-lucide="${isExpanded ? 'chevron-up' : 'chevron-down'}" class="w-4 h-4"></i>
              <span>${isExpanded ? 'Hide stops' : `Show ${stops.length} stops`}</span>
            </button>
            <a href="${mapUrl}" class="btn-primary btn-sm">
              <i data-lucide="map" class="w-4 h-4"></i>
              <span>Open on map</span>
            </a>
          </div>
        </article>
      `;
    })
    .join('');

  refreshLucideIcons();
}

async function boot() {
  if (window.location.protocol === 'file:') {
    els.container.innerHTML = `
      <div class="notice-banner">
        <i data-lucide="alert-triangle" class="w-5 h-5" style="flex-shrink:0;"></i>
        <span>Local file mode blocks loading route data. Serve this folder over HTTP using <code>python -m http.server 8000</code>.</span>
      </div>
    `;
    refreshLucideIcons();
    return;
  }

  try {
    const { routes, stops, stopsById } = await loadSiteTransitData();
    state.routes = routes;
    state.stopsById = stopsById;

    const localCount = routes.filter((r) => r.busType === 'Local/Sitting').length;
    const acCount = routes.filter((r) => r.busType === 'AC').length;

    els.statTotal.textContent = String(routes.length);
    els.statLocal.textContent = String(localCount);
    els.statAc.textContent = String(acCount);
    els.statStops.textContent = String(stops.length);

    renderRoutes();
  } catch (err) {
    els.container.innerHTML = `
      <div class="notice-banner">
        <i data-lucide="alert-circle" class="w-5 h-5" style="flex-shrink:0;"></i>
        <span>Could not load route data: ${escapeHtml(err instanceof Error ? err.message : 'Unknown error')}</span>
      </div>
    `;
    refreshLucideIcons();
  }
}

let searchDebounceId = null;
els.searchInput.addEventListener('input', () => {
  state.search = els.searchInput.value;
  if (searchDebounceId !== null) window.clearTimeout(searchDebounceId);
  searchDebounceId = window.setTimeout(renderRoutes, 90);
});

els.busFilterGroup.addEventListener('click', (event) => {
  const btn = event.target.closest('[data-bus-filter]');
  if (!btn) return;
  const val = btn.getAttribute('data-bus-filter');
  state.busFilter = val;
  els.busFilterGroup.querySelectorAll('[data-bus-filter]').forEach((b) => {
    b.setAttribute('aria-pressed', String(b === btn));
  });
  renderRoutes();
});

els.studentToggle.addEventListener('click', () => {
  state.studentOnly = !state.studentOnly;
  els.studentToggle.setAttribute('aria-pressed', String(state.studentOnly));
  renderRoutes();
});

els.container.addEventListener('click', (event) => {
  const toggleBtn = event.target.closest('[data-toggle-stops]');
  if (!toggleBtn) return;
  const routeId = toggleBtn.getAttribute('data-toggle-stops');
  if (state.expandedIds.has(routeId)) {
    state.expandedIds.delete(routeId);
  } else {
    state.expandedIds.add(routeId);
  }
  renderRoutes();
});

boot();
