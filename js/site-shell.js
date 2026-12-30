/**
 * Shared site shell behavior for VaraKoto (ভাড়াকতো) multi-page layout.
 * Handles theme persistence (synced with index.html), mobile nav drawer,
 * active link highlighting, and Lucide icon hydration.
 */

export const THEME_STORAGE_KEY = 'dhakaBusCalc:v1:theme';

/**
 * Safely read persisted theme preference.
 * @returns {'light'|'dark'}
 */
export function getSavedTheme() {
  try {
    return window.localStorage.getItem(THEME_STORAGE_KEY) === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

/**
 * Apply and optionally persist theme.
 * @param {'light'|'dark'} theme
 * @param {boolean} [persist=true]
 */
export function applySiteTheme(theme, persist = true) {
  const next = theme === 'dark' ? 'dark' : 'light';
  document.documentElement.setAttribute('data-theme', next);
  if (persist) {
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // Ignore storage errors
    }
  }

  document.querySelectorAll('[data-theme-toggle]').forEach((btn) => {
    const isDark = next === 'dark';
    btn.setAttribute('aria-pressed', String(isDark));
    btn.setAttribute('aria-label', isDark ? 'Switch to light mode' : 'Switch to dark mode');
    btn.innerHTML = `<i data-lucide="${isDark ? 'sun' : 'moon'}" class="w-[18px] h-[18px]" stroke-width="1.75"></i>`;
  });

  refreshLucideIcons();
}

/**
 * Hydrate Lucide icons if the CDN script is available.
 */
export function refreshLucideIcons() {
  if (typeof window !== 'undefined' && window.lucide && typeof window.lucide.createIcons === 'function') {
    window.lucide.createIcons();
  }
}

/**
 * Escape HTML special characters for safe template rendering.
 * @param {unknown} value
 * @returns {string}
 */
export function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

/**
 * Load stops and routes JSON data together.
 * @returns {Promise<{ stopsJson: any, routesJson: any, stops: any[], routes: any[], stopsById: Map<string, any> }>}
 */
export async function loadSiteTransitData() {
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
  const routes = (Array.isArray(routesJson.routes) ? routesJson.routes : []).filter(
    (r) => r && r.active !== false && r.withinDhaka !== false,
  );
  const stopsById = new Map(rawStops.map((s) => [s.id, s]));

  return { stopsJson, routesJson, stops: rawStops, routes, stopsById };
}

/**
 * Initialize header theme toggle, mobile menu drawer, and current-page nav state.
 * @param {string} activePage e.g. 'index.html', 'routes.html', 'stops.html'
 */
export function initSiteShell(activePage) {
  // Highlight active navigation link
  document.querySelectorAll('.site-nav-link').forEach((link) => {
    const href = link.getAttribute('href') || '';
    if (href === activePage || (activePage === 'index.html' && href === './')) {
      link.setAttribute('aria-current', 'page');
    } else {
      link.removeAttribute('aria-current');
    }
  });

  // Theme toggle
  applySiteTheme(getSavedTheme(), false);
  document.querySelectorAll('[data-theme-toggle]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const current = document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
      applySiteTheme(current === 'dark' ? 'light' : 'dark', true);
    });
  });

  // Mobile menu drawer
  const menuBtn = document.getElementById('site-menu-btn');
  const mobileNav = document.getElementById('site-mobile-nav');
  if (menuBtn && mobileNav) {
    menuBtn.addEventListener('click', () => {
      const isOpen = !mobileNav.hidden;
      mobileNav.hidden = isOpen;
      menuBtn.setAttribute('aria-expanded', String(!isOpen));
      menuBtn.innerHTML = `<i data-lucide="${!isOpen ? 'x' : 'menu'}" class="w-[18px] h-[18px]" stroke-width="1.75"></i>`;
      refreshLucideIcons();
    });
  }

  refreshLucideIcons();
}
