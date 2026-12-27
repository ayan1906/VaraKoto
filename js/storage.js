/**
 * Safe localStorage wrapper for recent searches and user calculator preferences.
 * Gracefully degrades in private browsing, quota errors, or Node.js environments.
 */

import {
  BUS_TYPE_FILTERS,
  DEFAULT_PREFS,
  MAX_RECENT_SEARCHES,
  MAX_SAVED_ROUTES,
  STORAGE_KEYS,
  STUDENT_ROUND_MODES,
  SUMMARY_LANGUAGES,
} from './constants.js';

/**
 * Safely obtain localStorage if available and accessible.
 * @returns {Storage | null}
 */
function getStorage() {
  try {
    if (typeof globalThis === 'undefined' || !globalThis.localStorage) {
      return null;
    }
    return globalThis.localStorage;
  } catch {
    return null;
  }
}

/**
 * Read and parse JSON from localStorage safely.
 * @param {string} key
 * @returns {unknown}
 */
function readJson(key) {
  const storage = getStorage();
  if (!storage) return null;
  try {
    const raw = storage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

/**
 * Serialize and store JSON in localStorage safely.
 * @param {string} key
 * @param {unknown} value
 * @returns {boolean}
 */
function writeJson(key, value) {
  const storage = getStorage();
  if (!storage) return false;
  try {
    storage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

/**
 * Validate and normalize a preferences object against allowed values.
 * @param {unknown} raw
 * @returns {Readonly<{
 *   studentPass: boolean,
 *   studentRoundMode: 'nearest5' | 'exact1',
 *   roundUpToFive: boolean,
 *   busTypeFilter: 'all' | 'Local/Sitting' | 'AC',
 *   summaryLang: 'both' | 'bn' | 'en'
 * }>}
 */
function sanitizePreferences(raw) {
  const source = raw && typeof raw === 'object' ? raw : {};

  const studentRoundMode = STUDENT_ROUND_MODES.includes(source.studentRoundMode)
    ? source.studentRoundMode
    : DEFAULT_PREFS.studentRoundMode;

  const busTypeFilter = BUS_TYPE_FILTERS.includes(source.busTypeFilter)
    ? source.busTypeFilter
    : DEFAULT_PREFS.busTypeFilter;

  const summaryLang = SUMMARY_LANGUAGES.includes(source.summaryLang)
    ? source.summaryLang
    : DEFAULT_PREFS.summaryLang;

  return Object.freeze({
    studentPass:
      typeof source.studentPass === 'boolean'
        ? source.studentPass
        : DEFAULT_PREFS.studentPass,
    studentRoundMode,
    roundUpToFive:
      typeof source.roundUpToFive === 'boolean'
        ? source.roundUpToFive
        : DEFAULT_PREFS.roundUpToFive,
    busTypeFilter,
    summaryLang,
  });
}

/**
 * Clean, deduplicate, and cap an array of { startId, destId, timestamp } route entries.
 * @param {unknown} raw
 * @param {number} maxItems
 * @returns {readonly Readonly<{ startId: string, destId: string, timestamp: number }>[]}
 */
function sanitizeRoutePairs(raw, maxItems) {
  if (!Array.isArray(raw)) return Object.freeze([]);

  const cleaned = [];
  const seenKeys = new Set();

  for (const item of raw) {
    if (
      !item ||
      typeof item !== 'object' ||
      typeof item.startId !== 'string' ||
      typeof item.destId !== 'string' ||
      item.startId.length === 0 ||
      item.destId.length === 0 ||
      item.startId === item.destId
    ) {
      continue;
    }

    const key = `${item.startId}->${item.destId}`;
    if (seenKeys.has(key)) continue;
    seenKeys.add(key);

    cleaned.push(
      Object.freeze({
        startId: item.startId,
        destId: item.destId,
        timestamp: Number.isFinite(item.timestamp) ? item.timestamp : Date.now(),
      }),
    );

    if (cleaned.length >= maxItems) break;
  }

  return Object.freeze(cleaned);
}

/**
 * Validate whether a start/destination pair is usable for storage.
 * @param {string} startId
 * @param {string} destId
 * @returns {boolean}
 */
function isValidRoutePair(startId, destId) {
  return (
    typeof startId === 'string' &&
    typeof destId === 'string' &&
    startId.length > 0 &&
    destId.length > 0 &&
    startId !== destId
  );
}

/**
 * Load recent searches from localStorage (up to MAX_RECENT_SEARCHES).
 * @returns {readonly Readonly<{ startId: string, destId: string, timestamp: number }>[]}
 */
export function loadRecentSearches() {
  const parsed = readJson(STORAGE_KEYS.RECENT);
  return sanitizeRoutePairs(parsed, MAX_RECENT_SEARCHES);
}

/**
 * Save a recent search pair to localStorage (deduplicated, newest first, capped at 8).
 * @param {string} startId
 * @param {string} destId
 * @returns {readonly Readonly<{ startId: string, destId: string, timestamp: number }>[]}
 */
export function saveRecentSearch(startId, destId) {
  const existing = loadRecentSearches();
  if (!isValidRoutePair(startId, destId)) {
    return existing;
  }

  const nextEntry = Object.freeze({
    startId,
    destId,
    timestamp: Date.now(),
  });

  const deduped = existing.filter(
    (item) => !(item.startId === startId && item.destId === destId),
  );
  const updated = Object.freeze([nextEntry, ...deduped].slice(0, MAX_RECENT_SEARCHES));

  writeJson(STORAGE_KEYS.RECENT, updated);
  return updated;
}

/**
 * Clear all stored recent searches.
 * @returns {readonly []}
 */
export function clearRecentSearches() {
  const storage = getStorage();
  if (storage) {
    try {
      storage.removeItem(STORAGE_KEYS.RECENT);
    } catch {
      // Ignore storage errors in restricted environments.
    }
  }
  return Object.freeze([]);
}

/**
 * Load bookmarked saved routes from localStorage (up to MAX_SAVED_ROUTES).
 * @returns {readonly Readonly<{ startId: string, destId: string, timestamp: number }>[]}
 */
export function loadSavedRoutes() {
  const parsed = readJson(STORAGE_KEYS.SAVED);
  return sanitizeRoutePairs(parsed, MAX_SAVED_ROUTES);
}

/**
 * Save a route bookmark to localStorage (deduplicated, newest first, capped at MAX_SAVED_ROUTES).
 * @param {string} startId
 * @param {string} destId
 * @returns {readonly Readonly<{ startId: string, destId: string, timestamp: number }>[]}
 */
export function saveRouteBookmark(startId, destId) {
  const existing = loadSavedRoutes();
  if (!isValidRoutePair(startId, destId)) {
    return existing;
  }

  const nextEntry = Object.freeze({
    startId,
    destId,
    timestamp: Date.now(),
  });

  const deduped = existing.filter(
    (item) => !(item.startId === startId && item.destId === destId),
  );
  const updated = Object.freeze([nextEntry, ...deduped].slice(0, MAX_SAVED_ROUTES));

  writeJson(STORAGE_KEYS.SAVED, updated);
  return updated;
}

/**
 * Remove a bookmarked route from localStorage.
 * @param {string} startId
 * @param {string} destId
 * @returns {readonly Readonly<{ startId: string, destId: string, timestamp: number }>[]}
 */
export function removeSavedRoute(startId, destId) {
  const existing = loadSavedRoutes();
  if (!isValidRoutePair(startId, destId)) {
    return existing;
  }

  const updated = Object.freeze(
    existing.filter((item) => !(item.startId === startId && item.destId === destId)),
  );
  writeJson(STORAGE_KEYS.SAVED, updated);
  return updated;
}

/**
 * Check whether a start/destination route pair is currently bookmarked.
 * @param {string} startId
 * @param {string} destId
 * @returns {boolean}
 */
export function isRouteSaved(startId, destId) {
  if (!isValidRoutePair(startId, destId)) {
    return false;
  }
  return loadSavedRoutes().some(
    (item) => item.startId === startId && item.destId === destId,
  );
}

/**
 * Toggle a route bookmark in localStorage.
 * @param {string} startId
 * @param {string} destId
 * @returns {Readonly<{
 *   saved: boolean,
 *   routes: readonly Readonly<{ startId: string, destId: string, timestamp: number }>[]
 * }>}
 */
export function toggleSavedRoute(startId, destId) {
  if (!isValidRoutePair(startId, destId)) {
    return Object.freeze({ saved: false, routes: loadSavedRoutes() });
  }

  if (isRouteSaved(startId, destId)) {
    return Object.freeze({
      saved: false,
      routes: removeSavedRoute(startId, destId),
    });
  }

  return Object.freeze({
    saved: true,
    routes: saveRouteBookmark(startId, destId),
  });
}

/**
 * Load user preferences merged with defaults.
 * @returns {Readonly<{
 *   studentPass: boolean,
 *   studentRoundMode: 'nearest5' | 'exact1',
 *   roundUpToFive: boolean,
 *   busTypeFilter: 'all' | 'Local/Sitting' | 'AC',
 *   summaryLang: 'both' | 'bn' | 'en'
 * }>}
 */
export function loadPreferences() {
  const parsed = readJson(STORAGE_KEYS.PREFS);
  return sanitizePreferences(parsed);
}

/**
 * Save partial or full user preferences merged with current defaults/state.
 * @param {Partial<typeof DEFAULT_PREFS>} prefs
 * @returns {Readonly<{
 *   studentPass: boolean,
 *   studentRoundMode: 'nearest5' | 'exact1',
 *   roundUpToFive: boolean,
 *   busTypeFilter: 'all' | 'Local/Sitting' | 'AC',
 *   summaryLang: 'both' | 'bn' | 'en'
 * }>}
 */
export function savePreferences(prefs) {
  const current = loadPreferences();
  const next = sanitizePreferences({ ...current, ...(prefs || {}) });
  writeJson(STORAGE_KEYS.PREFS, next);
  return next;
}
