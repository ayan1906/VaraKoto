/**
 * Stops & Hubs Explorer page controller (stops.html).
 * Cross-references data/stops.json with data/routes.json to show every stop,
 * its area, aliases, major hub status, and serving bus routes.
 */

import { escapeHtml, initSiteShell, loadSiteTransitData, refreshLucideIcons } from '../site-shell.js';

initSiteShell('stops.html');

const state = {
  stops: [],
  routesByStop: new Map(),
  search: '',
  hubOnly: false,
  area: 'all',
};

const els = {
  statTotal: document.getElementById('stat-stops-total'),
  statHubs: document.getElementById('stat-stops-hubs'),
  statAreas: document.getElementById('stat-stops-areas'),
  searchInput: document.getElementById('stops-search'),
  areaSelect: document.getElementById('stops-area-filter'),
  hubToggle: document.getElementById('stops-hub-toggle'),
  count: document.getElementById('stops-count'),
  grid: document.getElementById('stops-grid'),
};

function getFilteredStops() {
  const q = state.search.trim().toLowerCase();
  return state.stops.filter((stop) => {
    if (state.hubOnly && !stop.isMajorHub) return false;
    if (state.area !== 'all' && stop.area !== state.area) return false;
    if (!q) return true;

    const haystacks = [stop.nameEn, stop.nameBn, stop.area || '', stop.id];
    if (Array.isArray(stop.aliases)) haystacks.push(...stop.aliases);
    return haystacks.some((h) => String(h).toLowerCase().includes(q));
  });
}

function renderStops() {
  const filtered = getFilteredStops();
  els.count.textContent = `Showing ${filtered.length} of ${state.stops.length} stops`;

  if (filtered.length === 0) {
    els.grid.innerHTML = `
      <div class="empty-state" style="grid-column:1/-1;">
        <span class="empty-state-icon"><i data-lucide="map-pin-off" class="w-6 h-6"></i></span>
        <p style="margin:0;font-weight:600;">No matching stops found</p>
        <p style="margin:0;font-size:14px;color:var(--text-secondary);">Try searching in English, Bangla, or another area.</p>
      </div>
    `;
    refreshLucideIcons();
    return;
  }

  els.grid.innerHTML = filtered
    .map((stop) => {
      const serving = state.routesByStop.get(stop.id) || [];
      const shownRoutes = serving.slice(0, 4);
      const extraCount = Math.max(0, serving.length - shownRoutes.length);

      return `
        <article class="panel-card" style="padding:18px;gap:10px;">
          <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:8px;">
            <div>
              <h2 style="margin:0;font-size:17px;font-weight:700;color:var(--text-primary);">${escapeHtml(stop.nameEn)}</h2>
              <p style="margin:2px 0 0;font-size:14px;color:var(--text-secondary);">${escapeHtml(stop.nameBn)}</p>
            </div>
            ${stop.isMajorHub ? '<span class="badge badge-direct">Major Hub</span>' : `<span class="badge badge-neutral">${escapeHtml(stop.area || 'Dhaka')}</span>`}
          </div>

          <div style="font-size:13px;color:var(--text-muted);display:flex;align-items:center;gap:6px;">
            <i data-lucide="bus" class="w-4 h-4"></i>
            <span>${serving.length} serving route${serving.length === 1 ? '' : 's'}</span>
          </div>

          <div style="display:flex;flex-wrap:wrap;gap:6px;">
            ${shownRoutes.map((r) => `<span class="badge badge-neutral">${escapeHtml(r.nameEn)}</span>`).join('')}
            ${extraCount > 0 ? `<span class="badge badge-neutral">+${extraCount} more</span>` : ''}
          </div>

          <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:auto;padding-top:10px;border-top:1px solid var(--border-hairline);">
            <a href="index.html?from=${encodeURIComponent(stop.id)}" class="btn-secondary btn-sm" style="flex:1;">
              From here
            </a>
            <a href="index.html?to=${encodeURIComponent(stop.id)}" class="btn-primary btn-sm" style="flex:1;">
              To here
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
    els.grid.innerHTML = `
      <div class="notice-banner" style="grid-column:1/-1;">
        <i data-lucide="alert-triangle" class="w-5 h-5" style="flex-shrink:0;"></i>
        <span>Local file mode blocks loading stop data. Serve this folder over HTTP using <code>python -m http.server 8000</code>.</span>
      </div>
    `;
    refreshLucideIcons();
    return;
  }

  try {
    const { stops, routes } = await loadSiteTransitData();
    const routesByStop = new Map();
    for (const r of routes) {
      for (const entry of r.stops || []) {
        if (!routesByStop.has(entry.stopId)) routesByStop.set(entry.stopId, []);
        routesByStop.get(entry.stopId).push(r);
      }
    }

    state.stops = [...stops].sort((a, b) => a.nameEn.localeCompare(b.nameEn));
    state.routesByStop = routesByStop;

    const areas = [...new Set(stops.map((s) => s.area).filter(Boolean))].sort();
    els.areaSelect.innerHTML =
      '<option value="all">All areas</option>' +
      areas.map((area) => `<option value="${escapeHtml(area)}">${escapeHtml(area)}</option>`).join('');

    els.statTotal.textContent = String(stops.length);
    els.statHubs.textContent = String(stops.filter((s) => s.isMajorHub).length);
    els.statAreas.textContent = String(areas.length);

    renderStops();
  } catch (err) {
    els.grid.innerHTML = `
      <div class="notice-banner" style="grid-column:1/-1;">
        <i data-lucide="alert-circle" class="w-5 h-5" style="flex-shrink:0;"></i>
        <span>Could not load stop data: ${escapeHtml(err instanceof Error ? err.message : 'Unknown error')}</span>
      </div>
    `;
    refreshLucideIcons();
  }
}

let searchDebounceId = null;
els.searchInput.addEventListener('input', () => {
  state.search = els.searchInput.value;
  if (searchDebounceId !== null) window.clearTimeout(searchDebounceId);
  searchDebounceId = window.setTimeout(renderStops, 90);
});

els.areaSelect.addEventListener('change', () => {
  state.area = els.areaSelect.value;
  renderStops();
});

els.hubToggle.addEventListener('click', () => {
  state.hubOnly = !state.hubOnly;
  els.hubToggle.setAttribute('aria-pressed', String(state.hubOnly));
  renderStops();
});

boot();
