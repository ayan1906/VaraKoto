/**
 * Pure group fare split and settlement calculator.
 * Zero DOM, Leaflet, or window dependencies.
 */

import { MAX_PASSENGERS_PER_TYPE, ROUND_UP_STEP_BDT } from './constants.js';

const POOL_PAYER_ID = 'pool';
const POOL_PAYER_LABEL = 'Pool (Pay individually)';

/**
 * Return the default display label for a traveler slot.
 * @param {'regular' | 'student'} type Traveler fare type.
 * @param {number} index 1-based traveler index within that type.
 * @returns {string}
 */
export function getDefaultTravelerLabel(type, index) {
  return type === 'student' ? `Student ${index}` : `Regular ${index}`;
}

/**
 * Clamp a passenger count to an integer within [0, MAX_PASSENGERS_PER_TYPE].
 * @param {number | undefined} raw
 * @returns {number}
 */
function clampCount(raw) {
  const num = Number(raw);
  if (!Number.isFinite(num)) return 0;
  return Math.min(MAX_PASSENGERS_PER_TYPE, Math.max(0, Math.floor(num)));
}

/**
 * Resolve a custom traveler label from a Map or plain object, falling back to default.
 * @param {string} travelerId
 * @param {string} defaultLabel
 * @param {Map<string, string> | Record<string, string> | null | undefined} customLabels
 * @returns {string}
 */
function resolveTravelerLabel(travelerId, defaultLabel, customLabels) {
  if (!customLabels) return defaultLabel;

  let candidate;
  if (customLabels instanceof Map) {
    candidate = customLabels.get(travelerId);
  } else if (
    typeof customLabels === 'object' &&
    Object.prototype.hasOwnProperty.call(customLabels, travelerId)
  ) {
    candidate = customLabels[travelerId];
  }

  if (typeof candidate === 'string') {
    const trimmed = candidate.trim();
    if (trimmed.length > 0) return trimmed;
  }

  return defaultLabel;
}

/**
 * Round a passenger share up to ৳5 cash step (when enabled) or whole ৳1.
 * @param {number} amount
 * @param {boolean} roundUpToFive
 * @returns {number}
 */
function roundPassengerShare(amount, roundUpToFive) {
  if (roundUpToFive) {
    return Math.ceil(amount / ROUND_UP_STEP_BDT) * ROUND_UP_STEP_BDT;
  }
  return Math.ceil(amount);
}

/**
 * Compute per-person shares, rounding surplus, and "Paid by" settlements for a group.
 *
 * @param {{
 *   selectedOption: {
 *     totalRegularFare: number,
 *     totalStudentFare: number,
 *     studentRoundMode?: 'nearest5' | 'exact1'
 *   } | null,
 *   regularCount?: number,
 *   studentCount?: number,
 *   paidById?: string,
 *   roundUpToFive?: boolean,
 *   customLabels?: Map<string, string> | Record<string, string> | null
 * }} params
 * @returns {Readonly<{
 *   totalPeople: number,
 *   regularCount: number,
 *   studentCount: number,
 *   totalExact: number,
 *   totalCollected: number,
 *   totalRoundingSurplus: number,
 *   roundUpToFive: boolean,
 *   paidById: string,
 *   payerLabel: string,
 *   payerNetCost: number,
 *   totalToCollectFromOthers: number,
 *   passengers: readonly object[],
 *   settlements: readonly Readonly<{
 *     fromId: string,
 *     fromLabel: string,
 *     toId: string,
 *     toLabel: string,
 *     amount: number
 *   }>[]
 * }>}
 */
export function computeGroupSplit(params) {
  const {
    selectedOption = null,
    regularCount = 0,
    studentCount = 0,
    paidById = POOL_PAYER_ID,
    roundUpToFive = false,
    customLabels = null,
  } = params || {};

  const safeRegularCount = clampCount(regularCount);
  const safeStudentCount = clampCount(studentCount);
  const shouldRoundUp = Boolean(roundUpToFive);
  const totalPeople = safeRegularCount + safeStudentCount;

  if (!selectedOption || totalPeople === 0) {
    return Object.freeze({
      totalPeople: 0,
      regularCount: safeRegularCount,
      studentCount: safeStudentCount,
      totalExact: 0,
      totalCollected: 0,
      totalRoundingSurplus: 0,
      roundUpToFive: shouldRoundUp,
      paidById: POOL_PAYER_ID,
      payerLabel: POOL_PAYER_LABEL,
      payerNetCost: 0,
      totalToCollectFromOthers: 0,
      passengers: Object.freeze([]),
      settlements: Object.freeze([]),
    });
  }

  const rawRegularFare = selectedOption.totalRegularFare;
  const rawStudentFare = selectedOption.totalStudentFare;
  const regularShareFare = roundPassengerShare(rawRegularFare, shouldRoundUp);
  const studentShareFare = roundPassengerShare(rawStudentFare, shouldRoundUp);

  const draftPassengers = [];

  for (let i = 1; i <= safeRegularCount; i += 1) {
    const id = `regular-${i}`;
    const defaultLabel = getDefaultTravelerLabel('regular', i);
    draftPassengers.push({
      id,
      defaultLabel,
      label: resolveTravelerLabel(id, defaultLabel, customLabels),
      type: 'regular',
      exactFare: rawRegularFare,
      shareFare: regularShareFare,
      roundingDelta: regularShareFare - rawRegularFare,
    });
  }

  for (let i = 1; i <= safeStudentCount; i += 1) {
    const id = `student-${i}`;
    const defaultLabel = getDefaultTravelerLabel('student', i);
    draftPassengers.push({
      id,
      defaultLabel,
      label: resolveTravelerLabel(id, defaultLabel, customLabels),
      type: 'student',
      exactFare: rawStudentFare,
      shareFare: studentShareFare,
      roundingDelta: studentShareFare - rawStudentFare,
    });
  }

  const payerPassenger =
    paidById && paidById !== POOL_PAYER_ID
      ? draftPassengers.find((p) => p.id === paidById) ?? null
      : null;

  const effectivePaidById = payerPassenger ? payerPassenger.id : POOL_PAYER_ID;
  const payerLabel = payerPassenger ? payerPassenger.label : POOL_PAYER_LABEL;

  const passengers = Object.freeze(
    draftPassengers.map((p) =>
      Object.freeze({
        ...p,
        isPayer: payerPassenger ? p.id === payerPassenger.id : false,
      }),
    ),
  );

  const totalExact = passengers.reduce((sum, p) => sum + p.exactFare, 0);
  const totalCollected = passengers.reduce((sum, p) => sum + p.shareFare, 0);
  const totalRoundingSurplus = totalCollected - totalExact;

  const settlements = payerPassenger
    ? Object.freeze(
        passengers
          .filter((p) => p.id !== payerPassenger.id)
          .map((p) =>
            Object.freeze({
              fromId: p.id,
              fromLabel: p.label,
              toId: payerPassenger.id,
              toLabel: payerLabel,
              amount: p.shareFare,
            }),
          ),
      )
    : Object.freeze([]);

  const totalToCollectFromOthers = settlements.reduce(
    (sum, item) => sum + item.amount,
    0,
  );

  return Object.freeze({
    totalPeople,
    regularCount: safeRegularCount,
    studentCount: safeStudentCount,
    totalExact,
    totalCollected,
    totalRoundingSurplus,
    roundUpToFive: shouldRoundUp,
    paidById: effectivePaidById,
    payerLabel,
    payerNetCost: payerPassenger ? payerPassenger.shareFare : 0,
    totalToCollectFromOthers,
    passengers,
    settlements,
  });
}
