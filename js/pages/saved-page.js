/**
 * Saved & Recent Trips page controller (saved.html).
 * Reads and mutates bookmarks and recent searches via js/storage.js.
 */

import {
  clearRecentSearches,
  loadRecentSearches,
  loadSavedRoutes,
  removeSavedRoute,
} from '../storage.js';
import { escapeHtml, initSiteShell, loadSiteTransitData, refreshLucideIcons } from '../site-shell.js';

initSiteShell('saved.html');

const POPULAR_TRIPS = [
  { startId: 'mirpur-10', destId: 'farmgate', label: 'Mirpur 10 → Farmgate' },
  { startId: 'uttara-house-building', destId: 'motijheel', label: 'Uttara → Motijheel' },
  { startId: 'dhanmondi-27', destId: 'banani', label: 'Dhanmondi 27 → Banani' },
  { startId: 'gabtoli', destId: 'shahbagh', label: 'Gabtoli → Shahbagh' },
];

const els = {
  savedList: document.getElementById('saved-trips-list'),
  recentList: document.getElementById('recent-trips-list'),
  popularList: document.getElementById('popular-trips-list'),
  savedCount: document.getElementById('stat-saved-count'),
  recentCount: document.getElementById('stat-recent-count'),
  clearRecentsBtn: document.getElementById('clear-recents-btn'),
};

let stopsById = new Map();

function stopName(id) {
  const s = stopsById.get(id);
  return s ? s.nameEn : id;
}

function stopNameBn(id) {
  const s = stopsById.get(id);
  return s ? s.nameBn : '';
}

function formatDate(ts) {
  if (!Number.isFinite(ts)) return '';
  try {
    return new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  } catch {
    return '';
  }
}

function renderSaved() {
  const saved = loadSavedRoutes();
  els.savedCount.textContent = String(saved.length);

  if (saved.length === 0) {
    els.savedList.innerHTML = `
      <div class="empty-state">
        <span class="empty-state-icon"><i data-lucide="bookmark" class="w-6 h-6"></i></span>
        <p style="margin:0;font-weight:600;">No saved routes yet</p>
        <p style="margin:0;font-size:14px;color:var(--text-secondary);">Search a trip on the calculator and tap the bookmark button to save it here.</p>
        <a href="index.html" class="btn-primary btn-sm" style="margin-top:6px;">Open calculator</a>
      </div>
    `;
    return;
  }

  els.savedList.innerHTML = saved
    .map(
      (item) => `
        <div class="trip-card">
          <div>
            <div class="trip-route-text">
              <span>${escapeHtml(stopName(item.startId))}</span>
              <i data-lucide="arrow-right" class="w-4 h-4" style="color:var(--text-muted);"></i>
              <span>${escapeHtml(stopName(item.destId))}</span>
            </div>
            <div style="font-size:13px;color:var(--text-muted);margin-top:2px;">
              ${escapeHtml(stopNameBn(item.startId))} → ${escapeHtml(stopNameBn(item.destId))}
              ${item.timestamp ? ` · Saved ${formatDate(item.timestamp)}` : ''}
            </div>
          </div>
          <div style="display:flex;align-items:center;gap:8px;">
            <a href="index.html?from=${encodeURIComponent(item.startId)}&to=${encodeURIComponent(item.destId)}" class="btn-primary btn-sm">
              <i data-lucide="map" class="w-4 h-4"></i>
              <span>Open</span>
            </a>
            <button type="button" class="btn-danger-soft" data-remove-start="${escapeHtml(item.startId)}" data-remove-dest="${escapeHtml(item.destId)}" aria-label="Remove saved route">
              <i data-lucide="trash-2" class="w-4 h-4"></i>
            </button>
          </div>
        </div>
      `,
    )
    .join('');
}

function renderRecents() {
  const recents = loadRecentSearches();
  els.recentCount.textContent = String(recents.length);
  els.clearRecentsBtn.hidden = recents.length === 0;

  if (recents.length === 0) {
    els.recentList.innerHTML = `
      <div class="empty-state">
        <span class="empty-state-icon"><i data-lucide="history" class="w-6 h-6"></i></span>
        <p style="margin:0;font-weight:600;">No recent searches</p>
        <p style="margin:0;font-size:14px;color:var(--text-secondary);">Trips you look up on the map will show up here automatically.</p>
      </div>
    `;
    return;
  }

  els.recentList.innerHTML = recents
    .map(
      (item) => `
        <div class="trip-card">
          <div>
            <div class="trip-route-text">
              <span>${escapeHtml(stopName(item.startId))}</span>
              <i data-lucide="arrow-right" class="w-4 h-4" style="color:var(--text-muted);"></i>
              <span>${escapeHtml(stopName(item.destId))}</span>
            </div>
            <div style="font-size:13px;color:var(--text-muted);margin-top:2px;">
              ${escapeHtml(stopNameBn(item.startId))} → ${escapeHtml(stopNameBn(item.destId))}
              ${item.timestamp ? ` · ${formatDate(item.timestamp)}` : ''}
            </div>
          </div>
          <a href="index.html?from=${encodeURIComponent(item.startId)}&to=${encodeURIComponent(item.destId)}" class="btn-secondary btn-sm">
            <span>View fare</span>
          </a>
        </div>
      `,
    )
    .join('');
}

function renderPopular() {
  els.popularList.innerHTML = POPULAR_TRIPS.map(
    (trip) => `
      <a href="index.html?from=${encodeURIComponent(trip.startId)}&to=${encodeURIComponent(trip.destId)}" class="panel-card" style="padding:16px;text-decoration:none;gap:4px;">
        <span style="font-weight:600;color:var(--text-primary);">${escapeHtml(trip.label)}</span>
        <span style="font-size:13px;color:var(--accent-direct-ink);">Check live fare →</span>
      </a>
    `,
  ).join('');
}

els.savedList.addEventListener('click', (event) => {
  const btn = event.target.closest('[data-remove-start]');
  if (!btn) return;
  removeSavedRoute(btn.getAttribute('data-remove-start'), btn.getAttribute('data-remove-dest'));
  renderSaved();
  refreshLucideIcons();
});

els.clearRecentsBtn.addEventListener('click', () => {
  clearRecentSearches();
  renderRecents();
  refreshLucideIcons();
});

async function boot() {
  renderPopular();
  if (window.location.protocol !== 'file:') {
    try {
      const data = await loadSiteTransitData();
      stopsById = data.stopsById;
    } catch {
      // Fallback to raw stop IDs if JSON cannot load
    }
  }
  renderSaved();
  renderRecents();
  refreshLucideIcons();
}

boot();
