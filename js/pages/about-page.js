/**
 * About page controller (about.html).
 * Pulls live dataset counts and last updated date from data JSON files.
 */

import { initSiteShell, loadSiteTransitData } from '../site-shell.js';

initSiteShell('about.html');

async function boot() {
  if (window.location.protocol === 'file:') return;
  try {
    const { stopsJson, stops, routes } = await loadSiteTransitData();
    const set = (id, text) => {
      const el = document.getElementById(id);
      if (el) el.textContent = text;
    };
    set('about-stops', String(stops.length));
    set('about-hubs', String(stops.filter((s) => s.isMajorHub).length));
    set('about-routes', String(routes.length));
    if (stopsJson && stopsJson.updatedAt) {
      set('about-updated', String(stopsJson.updatedAt));
    }
  } catch {
    // Keep static fallbacks if fetch fails
  }
}

boot();
