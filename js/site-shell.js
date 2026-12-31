/**
 * Shared site shell behavior for VaraKoto (ভাড়াকতো) multi-page layout.
 * Handles theme persistence (synced with index.html), mobile nav drawer,
 * active link highlighting, and Lucide icon hydration.
 */

export const THEME_STORAGE_KEY = 'dhakaBusCalc:v1:theme';
const TRANSIT_CACHE_KEY = 'dhakaBusCalc:v1:transitDataCache';
const TRANSIT_CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes per tab session
const INTERNAL_PAGES = ['index.html', 'routes.html', 'stops.html', 'fare-guide.html', 'saved.html', 'about.html'];
let transitMemoryPromise = null;
const prefetchedUrls = new Set();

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

  initFastNavigation();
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

function buildTransitPayload(stopsJson, routesJson) {
  const rawStops = Array.isArray(stopsJson?.stops) ? stopsJson.stops : [];
  const routes = (Array.isArray(routesJson?.routes) ? routesJson.routes : []).filter(
    (r) => r && r.active !== false && r.withinDhaka !== false,
  );
  const stopsById = new Map(rawStops.map((s) => [s.id, s]));
  return { stopsJson, routesJson, stops: rawStops, routes, stopsById };
}

function readTransitSessionCache() {
  try {
    const raw = window.sessionStorage.getItem(TRANSIT_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || !parsed.stopsJson || !parsed.routesJson) return null;
    if (typeof parsed.savedAt !== 'number' || Date.now() - parsed.savedAt > TRANSIT_CACHE_TTL_MS) {
      return null;
    }
    return buildTransitPayload(parsed.stopsJson, parsed.routesJson);
  } catch {
    return null;
  }
}

function writeTransitSessionCache(stopsJson, routesJson) {
  try {
    window.sessionStorage.setItem(
      TRANSIT_CACHE_KEY,
      JSON.stringify({ savedAt: Date.now(), stopsJson, routesJson })
    );
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

/**
 * Load stops and routes JSON data together with sessionStorage + in-memory caching
 * so page switches between Map, Routes, Stops, Saved, and About feel instant.
 * @returns {Promise<{ stopsJson: any, routesJson: any, stops: any[], routes: any[], stopsById: Map<string, any> }>}
 */
export async function loadSiteTransitData() {
  if (transitMemoryPromise) {
    return transitMemoryPromise;
  }

  const cached = readTransitSessionCache();
  if (cached) {
    transitMemoryPromise = Promise.resolve(cached);
    return transitMemoryPromise;
  }

  transitMemoryPromise = (async () => {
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

    writeTransitSessionCache(stopsJson, routesJson);
    return buildTransitPayload(stopsJson, routesJson);
  })().catch((err) => {
    transitMemoryPromise = null;
    throw err;
  });

  return transitMemoryPromise;
}

/**
 * Prefetch an internal HTML page safely (never prefetch on Save-Data / file:).
 * @param {string} href
 */
function prefetchPage(href) {
  if (!href || window.location.protocol === 'file:') return;
  if (navigator.connection && navigator.connection.saveData) return;

  try {
    const url = new URL(href, window.location.href);
    if (url.origin !== window.location.origin) return;
    if (url.pathname === window.location.pathname && !url.search) return;
    const key = url.pathname + url.search;
    if (prefetchedUrls.has(key)) return;
    prefetchedUrls.add(key);

    const link = document.createElement('link');
    link.rel = 'prefetch';
    link.as = 'document';
    link.href = url.href;
    document.head.appendChild(link);
  } catch {
    // Ignore malformed URLs
  }
}

/**
 * Speed up page switching with:
 * - Speculation Rules prefetch (Chromium / Android — near 0ms switches)
 * - Smart hover / touchstart / focus prefetch for all browsers (Safari / Firefox)
 */
export function initFastNavigation() {
  if (window.location.protocol === 'file:') return;
  if (navigator.connection && navigator.connection.saveData) return;

  // Inject Speculation Rules once for instant Chromium navigation
  if (
    HTMLScriptElement.supports &&
    HTMLScriptElement.supports('speculationrules') &&
    !document.getElementById('vk-speculation-rules')
  ) {
    const script = document.createElement('script');
    script.id = 'vk-speculation-rules';
    script.type = 'speculationrules';
    script.textContent = JSON.stringify({
      prefetch: [
        {
          urls: INTERNAL_PAGES.filter((p) => !window.location.pathname.endsWith('/' + p)),
          eagerness: 'moderate',
        },
      ],
    });
    document.head.appendChild(script);
  }

  // Fallback hover/touchstart/focus prefetching for every browser
  const onIntent = (event) => {
    const link = event.target?.closest?.('a[href]');
    if (!link) return;
    const href = link.getAttribute('href');
    if (!href || href.startsWith('#') || href.startsWith('http') || href.startsWith('mailto:')) return;
    prefetchPage(href);
  };

  document.addEventListener('pointerenter', onIntent, { capture: true, passive: true });
  document.addEventListener('touchstart', onIntent, { capture: true, passive: true });
  document.addEventListener('focusin', onIntent, { capture: true, passive: true });
}

/**
 * Initialize a smooth left slide-in mobile navigation drawer with backdrop,
 * Escape-to-close, focus restoration, and optional scroll lock.
 * @param {object} opts
 * @param {HTMLElement | null} opts.menuBtn
 * @param {HTMLElement | null} opts.drawer
 * @param {HTMLElement | null} [opts.backdrop]
 * @param {HTMLElement | null} [opts.closeBtn]
 * @param {number} [opts.desktopBreakpoint=900]
 * @param {boolean} [opts.lockScroll=true]
 */
export function initMobileDrawer({
  menuBtn,
  drawer,
  backdrop = null,
  closeBtn = null,
  desktopBreakpoint = 900,
  lockScroll = true,
}) {
  if (!menuBtn || !drawer) return null;

  let isOpen = false;
  let hideTimer = null;

  function open() {
    if (isOpen) return;
    isOpen = true;
    if (hideTimer !== null) {
      window.clearTimeout(hideTimer);
      hideTimer = null;
    }

    if (backdrop) {
      backdrop.hidden = false;
      // Trigger reflow so opacity transition plays smoothly
      void backdrop.offsetWidth;
      backdrop.classList.add('is-open');
    }

    drawer.classList.add('is-open');
    drawer.setAttribute('aria-hidden', 'false');
    menuBtn.setAttribute('aria-expanded', 'true');
    menuBtn.setAttribute('aria-label', 'Close menu');
    menuBtn.classList.add('is-open');

    if (lockScroll) {
      document.body.style.overflow = 'hidden';
    }

    window.setTimeout(() => {
      const focusTarget = closeBtn || drawer.querySelector('a, button');
      focusTarget?.focus?.({ preventScroll: true });
    }, 60);
  }

  function close({ restoreFocus = true } = {}) {
    if (!isOpen) return;
    isOpen = false;

    drawer.classList.remove('is-open');
    drawer.setAttribute('aria-hidden', 'true');
    menuBtn.setAttribute('aria-expanded', 'false');
    menuBtn.setAttribute('aria-label', 'Open menu');
    menuBtn.classList.remove('is-open');

    if (backdrop) {
      backdrop.classList.remove('is-open');
      hideTimer = window.setTimeout(() => {
        if (!isOpen) backdrop.hidden = true;
        hideTimer = null;
      }, 280);
    }

    if (lockScroll) {
      document.body.style.overflow = '';
    }

    if (restoreFocus) {
      menuBtn.focus?.({ preventScroll: true });
    }
  }

  function toggle() {
    if (isOpen) {
      close({ restoreFocus: true });
    } else {
      open();
    }
  }

  menuBtn.addEventListener('click', toggle);
  closeBtn?.addEventListener('click', () => close({ restoreFocus: true }));
  backdrop?.addEventListener('click', () => close({ restoreFocus: true }));

  drawer.querySelectorAll('a').forEach((link) => {
    link.addEventListener('click', () => close({ restoreFocus: false }));
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && isOpen) {
      close({ restoreFocus: true });
    }
  });

  window.addEventListener('resize', () => {
    if (window.innerWidth >= desktopBreakpoint && isOpen) {
      close({ restoreFocus: false });
    }
  });

  return { open, close, toggle, isOpen: () => isOpen };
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

  // Smooth left slide-in mobile navigation drawer
  initMobileDrawer({
    menuBtn: document.getElementById('site-menu-btn'),
    drawer: document.getElementById('site-mobile-nav'),
    backdrop: document.getElementById('site-mobile-backdrop'),
    closeBtn: document.getElementById('site-mobile-close'),
    desktopBreakpoint: 900,
    lockScroll: true,
  });

  initFastNavigation();
  refreshLucideIcons();
}
