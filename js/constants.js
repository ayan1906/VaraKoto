/**
 * Shared immutable constants for the Dhaka Bus Fare & Route Split Calculator.
 * Zero DOM or browser dependencies so all domain modules work in Node and browsers.
 */

export const STORAGE_KEYS = Object.freeze({
  RECENT: 'dhakaBusCalc:v1:recentSearches',
  SAVED: 'dhakaBusCalc:v1:savedRoutes',
  PREFS: 'dhakaBusCalc:v1:prefs',
});

export const MAX_RECENT_SEARCHES = 8;
export const MAX_SAVED_ROUTES = 12;
export const MAX_PASSENGERS_PER_TYPE = 20;
export const ROUND_UP_STEP_BDT = 5;

export const STUDENT_ROUND_MODES = Object.freeze(['nearest5', 'exact1']);
export const SUMMARY_LANGUAGES = Object.freeze(['both', 'bn', 'en']);
export const BUS_TYPE_FILTERS = Object.freeze(['all', 'Local/Sitting', 'AC']);

export const DEFAULT_PREFS = Object.freeze({
  studentPass: false,
  studentRoundMode: 'nearest5',
  roundUpToFive: false,
  busTypeFilter: 'all',
  summaryLang: 'both',
});

export const ROUTE_COLORS = Object.freeze({
  DIRECT: '#00795C',
  TRANSFER_LEG_1: '#B85410',
  TRANSFER_LEG_2: '#9A430B',
  INACTIVE: '#94A3B8',
  START_PIN: '#14213D',
  DEST_PIN: '#00795C',
  TRANSFER_HUB: '#B85410',
});

export const DEFAULT_FARE_POLICY = Object.freeze({
  sourceNote:
    'Based on BRTA Dhaka Metro diesel bus fare chart (22 Sep 2026, ৳2.70/km, min ৳10). Verify onboard.',
  brtaPerKmLocal: 2.7,
  minRegularLocal: 10,
  minStudentLocal: 10,
  studentDiscountRatio: 0.5,
  studentRoundUpDefault: true,
  roundUpStepBdt: ROUND_UP_STEP_BDT,
});

export const EARTH_RADIUS_KM = 6371;
export const ROAD_TORTUOSITY_FACTOR = 1.35;
export const MIN_BASELINE_DISTANCE_KM = 1.0;
export const DETOUR_MULTIPLIER = 1.9;
export const DETOUR_BUFFER_KM = 4.0;
