/**
 * Pure fare calculation and distance helpers.
 * Zero DOM, Leaflet, or window dependencies.
 */

import {
  DEFAULT_FARE_POLICY,
  EARTH_RADIUS_KM,
  ROUND_UP_STEP_BDT,
  STUDENT_ROUND_MODES,
} from './constants.js';

const DEG_TO_RAD = Math.PI / 180;
const FLOAT_EPSILON_FACTOR = 1000;

/**
 * Normalize a student rounding mode to a supported value.
 * @param {string | undefined} mode
 * @returns {'nearest5' | 'exact1'}
 */
export function normalizeStudentRoundMode(mode) {
  if (typeof mode === 'string' && STUDENT_ROUND_MODES.includes(mode)) {
    return /** @type {'nearest5' | 'exact1'} */ (mode);
  }
  return 'nearest5';
}

/**
 * Round a floating-point number to 2 decimal places.
 * @param {number} value
 * @returns {number}
 */
function roundKm(value) {
  return Math.round(value * 100) / 100;
}

/**
 * Compute straight-line Haversine distance in kilometers between two coordinates.
 * @param {{ lat: number, lng: number }} coordA
 * @param {{ lat: number, lng: number }} coordB
 * @returns {number}
 */
export function computeHaversineKm(coordA, coordB) {
  if (
    !coordA ||
    !coordB ||
    !Number.isFinite(coordA.lat) ||
    !Number.isFinite(coordA.lng) ||
    !Number.isFinite(coordB.lat) ||
    !Number.isFinite(coordB.lng)
  ) {
    throw new TypeError('computeHaversineKm requires valid { lat, lng } coordinates');
  }

  const dLat = (coordB.lat - coordA.lat) * DEG_TO_RAD;
  const dLng = (coordB.lng - coordA.lng) * DEG_TO_RAD;
  const lat1 = coordA.lat * DEG_TO_RAD;
  const lat2 = coordB.lat * DEG_TO_RAD;

  const sinHalfLat = Math.sin(dLat / 2);
  const sinHalfLng = Math.sin(dLng / 2);
  const a =
    sinHalfLat * sinHalfLat +
    Math.cos(lat1) * Math.cos(lat2) * sinHalfLng * sinHalfLng;
  const clamped = Math.min(1, Math.max(0, a));
  const c = 2 * Math.atan2(Math.sqrt(clamped), Math.sqrt(1 - clamped));

  return EARTH_RADIUS_KM * c;
}

/**
 * Look up an explicit regular fare override between two stop IDs.
 * @param {object} route
 * @param {string} fromStopId
 * @param {string} toStopId
 * @returns {number | null}
 */
function findFareOverride(route, fromStopId, toStopId) {
  const overrides = route.fareOverrides;
  if (!overrides || typeof overrides !== 'object') {
    return null;
  }

  const directKey = `${fromStopId}->${toStopId}`;
  if (Object.prototype.hasOwnProperty.call(overrides, directKey)) {
    const val = overrides[directKey];
    if (Number.isFinite(val)) return val;
  }

  if (route.bidirectional) {
    const inverseKey = `${toStopId}->${fromStopId}`;
    if (Object.prototype.hasOwnProperty.call(overrides, inverseKey)) {
      const val = overrides[inverseKey];
      if (Number.isFinite(val)) return val;
    }
  }

  return null;
}

/**
 * Slice ordered stop IDs between two indices (inclusive), supporting reverse travel.
 * @param {Array<{ stopId: string }>} stops
 * @param {number} fromIdx
 * @param {number} toIdx
 * @returns {readonly string[]}
 */
function extractStopIds(stops, fromIdx, toIdx) {
  if (fromIdx < toIdx) {
    return Object.freeze(stops.slice(fromIdx, toIdx + 1).map((s) => s.stopId));
  }
  const ids = [];
  for (let i = fromIdx; i >= toIdx; i -= 1) {
    ids.push(stops[i].stopId);
  }
  return Object.freeze(ids);
}

/**
 * Compute student half-pass fare for a single bus leg enforcing BRTA rules per leg.
 * @param {object} route
 * @param {number} regularFare
 * @param {object} policy
 * @param {'nearest5' | 'exact1'} roundMode
 * @returns {{ studentFare: number, studentDiscountApplied: boolean }}
 */
function computeStudentLegFare(route, regularFare, policy, roundMode) {
  const isIneligible =
    route.studentPassEligible === false || route.minStudentFare === null;

  if (isIneligible) {
    return { studentFare: regularFare, studentDiscountApplied: false };
  }

  const minStudentFare = Number.isFinite(route.minStudentFare)
    ? route.minStudentFare
    : policy.minStudentLocal ?? DEFAULT_FARE_POLICY.minStudentLocal;
  const discountRatio = Number.isFinite(policy.studentDiscountRatio)
    ? policy.studentDiscountRatio
    : DEFAULT_FARE_POLICY.studentDiscountRatio;
  const stepBdt = Number.isFinite(policy.roundUpStepBdt) && policy.roundUpStepBdt > 0
    ? policy.roundUpStepBdt
    : ROUND_UP_STEP_BDT;

  const rawHalf =
    Math.round(regularFare * discountRatio * FLOAT_EPSILON_FACTOR) /
    FLOAT_EPSILON_FACTOR;

  const roundedHalf =
    roundMode === 'exact1'
      ? Math.ceil(rawHalf)
      : Math.ceil(rawHalf / stepBdt) * stepBdt;

  const withMinimum = Math.max(minStudentFare, roundedHalf);
  const studentFare = Math.min(regularFare, withMinimum);

  return {
    studentFare,
    studentDiscountApplied: true,
  };
}

/**
 * Calculate fare and distance for a single bus leg between two stops on a route.
 * Returns null if the leg goes against a unidirectional route.
 *
 * @param {object} route Route entry matching data/routes.json schema.
 * @param {string} fromStopId Boarding stop ID.
 * @param {string} toStopId Alighting stop ID.
 * @param {object} [farePolicy=DEFAULT_FARE_POLICY] Fare policy metadata.
 * @param {{ studentRoundMode?: 'nearest5' | 'exact1' }} [options={}] Calculation options.
 * @returns {Readonly<{
 *   routeId: string,
 *   fromStopId: string,
 *   toStopId: string,
 *   stopIds: readonly string[],
 *   stopCount: number,
 *   km: number,
 *   regularFare: number,
 *   studentFare: number,
 *   studentDiscountApplied: boolean,
 *   studentRoundMode: 'nearest5' | 'exact1',
 *   fareSource: 'override' | 'stage'
 * }> | null}
 */
export function calculateLegFare(
  route,
  fromStopId,
  toStopId,
  farePolicy = DEFAULT_FARE_POLICY,
  options = {},
) {
  if (!route || !Array.isArray(route.stops)) {
    throw new TypeError('calculateLegFare requires a valid route with stops[]');
  }
  if (!fromStopId || !toStopId) {
    throw new Error('calculateLegFare requires non-empty fromStopId and toStopId');
  }
  if (fromStopId === toStopId) {
    throw new Error(`fromStopId and toStopId cannot be identical: "${fromStopId}"`);
  }

  const fromIdx = route.stops.findIndex((s) => s.stopId === fromStopId);
  const toIdx = route.stops.findIndex((s) => s.stopId === toStopId);

  if (fromIdx === -1) {
    throw new Error(`Stop "${fromStopId}" not found on route "${route.id}"`);
  }
  if (toIdx === -1) {
    throw new Error(`Stop "${toStopId}" not found on route "${route.id}"`);
  }

  if (fromIdx > toIdx && !route.bidirectional) {
    return null;
  }

  const policy = { ...DEFAULT_FARE_POLICY, ...(farePolicy || {}) };
  const studentRoundMode = normalizeStudentRoundMode(options?.studentRoundMode);
  const stopIds = extractStopIds(route.stops, fromIdx, toIdx);

  const rawKm = Math.abs(
    route.stops[toIdx].kmFromStart - route.stops[fromIdx].kmFromStart,
  );
  const km = roundKm(rawKm);

  const overrideFare = findFareOverride(route, fromStopId, toStopId);
  let rawFare;
  let fareSource = 'stage';

  if (overrideFare !== null) {
    rawFare = overrideFare;
    fareSource = 'override';
  } else {
    const rawStageFare = Math.abs(
      route.stops[toIdx].fareFromStart - route.stops[fromIdx].fareFromStart,
    );
    rawFare =
      rawStageFare === 0 && rawKm > 0
        ? Math.round(rawKm * policy.brtaPerKmLocal)
        : rawStageFare;
  }

  const minRegularFare = Number.isFinite(route.minRegularFare)
    ? route.minRegularFare
    : policy.minRegularLocal;
  const regularFare = Math.max(minRegularFare, Math.round(rawFare));

  const { studentFare, studentDiscountApplied } = computeStudentLegFare(
    route,
    regularFare,
    policy,
    studentRoundMode,
  );

  return Object.freeze({
    routeId: route.id,
    fromStopId,
    toStopId,
    stopIds,
    stopCount: Math.max(0, stopIds.length - 1),
    km,
    regularFare,
    studentFare,
    studentDiscountApplied,
    studentRoundMode,
    fareSource,
  });
}
