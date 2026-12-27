import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  DEFAULT_FARE_POLICY,
  DEFAULT_PREFS,
  MAX_PASSENGERS_PER_TYPE,
  MAX_RECENT_SEARCHES,
  MAX_SAVED_ROUTES,
  ROUND_UP_STEP_BDT,
  ROUTE_COLORS,
  STORAGE_KEYS,
} from '../js/constants.js';
import { calculateLegFare, computeHaversineKm } from '../js/fare-engine.js';
import { findRoutes } from '../js/route-finder.js';
import {
  computeGroupSplit,
  getDefaultTravelerLabel,
} from '../js/split-calculator.js';
import { formatShareSummary } from '../js/summary-formatter.js';
import {
  clearRecentSearches,
  isRouteSaved,
  loadPreferences,
  loadRecentSearches,
  loadSavedRoutes,
  removeSavedRoute,
  savePreferences,
  saveRecentSearch,
  saveRouteBookmark,
  toggleSavedRoute,
} from '../js/storage.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, '..');

/* ---------- Inline Fixtures ---------- */

const FIXTURE_STOPS = {
  'mirpur-10': {
    id: 'mirpur-10',
    nameEn: 'Mirpur 10',
    nameBn: 'মিরপুর ১০',
    area: 'Mirpur',
    lat: 23.8069,
    lng: 90.3687,
    isMajorHub: true,
  },
  agargaon: {
    id: 'agargaon',
    nameEn: 'Agargaon',
    nameBn: 'আগারগাঁও',
    area: 'Agargaon',
    lat: 23.7782,
    lng: 90.3792,
    isMajorHub: true,
  },
  farmgate: {
    id: 'farmgate',
    nameEn: 'Farmgate',
    nameBn: 'ফার্মগেট',
    area: 'Tejgaon',
    lat: 23.7561,
    lng: 90.3872,
    isMajorHub: true,
  },
  shahbagh: {
    id: 'shahbagh',
    nameEn: 'Shahbagh',
    nameBn: 'শাহবাগ',
    area: 'Ramna',
    lat: 23.7382,
    lng: 90.3958,
    isMajorHub: true,
  },
  mohakhali: {
    id: 'mohakhali',
    nameEn: 'Mohakhali',
    nameBn: 'মহাখালী',
    area: 'Banani',
    lat: 23.7778,
    lng: 90.3981,
    isMajorHub: true,
  },
  rampura: {
    id: 'rampura',
    nameEn: 'Rampura Bazar',
    nameBn: 'রামপুরা বাজার',
    area: 'Rampura',
    lat: 23.7618,
    lng: 90.4209,
    isMajorHub: true,
  },
  uttara: {
    id: 'uttara',
    nameEn: 'Uttara House Building',
    nameBn: 'উত্তরা হাউজ বিল্ডিং',
    area: 'Uttara',
    lat: 23.8759,
    lng: 90.3982,
    isMajorHub: true,
  },
  motijheel: {
    id: 'motijheel',
    nameEn: 'Motijheel',
    nameBn: 'মতিঝিল',
    area: 'Motijheel',
    lat: 23.7289,
    lng: 90.4184,
    isMajorHub: true,
  },
  'west-loop': {
    id: 'west-loop',
    nameEn: 'West Loop Stop',
    nameBn: 'ওয়েস্ট লুপ',
    area: 'West',
    lat: 23.845,
    lng: 90.26,
    isMajorHub: false,
  },
};

const FIXTURE_ROUTES = [
  {
    id: 'bihongo-local',
    nameEn: 'Bihongo',
    nameBn: 'বিহঙ্গ',
    busType: 'Local/Sitting',
    bidirectional: true,
    minRegularFare: 10,
    minStudentFare: 10,
    studentPassEligible: true,
    avgFrequencyMin: 8,
    stops: [
      { stopId: 'mirpur-10', kmFromStart: 0.0, fareFromStart: 0 },
      { stopId: 'agargaon', kmFromStart: 3.9, fareFromStart: 10 },
      { stopId: 'farmgate', kmFromStart: 6.6, fareFromStart: 25 },
      { stopId: 'shahbagh', kmFromStart: 9.4, fareFromStart: 35 },
    ],
    fareOverrides: {
      'farmgate->shahbagh': 15,
    },
  },
  {
    id: 'akash-local',
    nameEn: 'Akash',
    nameBn: 'আকাশ',
    busType: 'Local/Sitting',
    bidirectional: true,
    minRegularFare: 10,
    minStudentFare: 10,
    studentPassEligible: true,
    avgFrequencyMin: 10,
    stops: [
      { stopId: 'mirpur-10', kmFromStart: 0.0, fareFromStart: 0 },
      { stopId: 'agargaon', kmFromStart: 3.9, fareFromStart: 15 },
      { stopId: 'farmgate', kmFromStart: 6.6, fareFromStart: 30 },
      { stopId: 'shahbagh', kmFromStart: 9.4, fareFromStart: 35 },
      { stopId: 'motijheel', kmFromStart: 12.6, fareFromStart: 40 },
    ],
    fareOverrides: {},
  },
  {
    id: 'alif-local',
    nameEn: 'Alif',
    nameBn: 'আলিফ',
    busType: 'Local/Sitting',
    bidirectional: true,
    minRegularFare: 10,
    minStudentFare: 10,
    studentPassEligible: true,
    avgFrequencyMin: 9,
    stops: [
      { stopId: 'mirpur-10', kmFromStart: 0.0, fareFromStart: 0 },
      { stopId: 'agargaon', kmFromStart: 3.9, fareFromStart: 10 },
      { stopId: 'mohakhali', kmFromStart: 6.3, fareFromStart: 20 },
      { stopId: 'rampura', kmFromStart: 9.5, fareFromStart: 30 },
    ],
    fareOverrides: {},
  },
  {
    id: 'cross-connector',
    nameEn: 'Cross Link',
    nameBn: 'ক্রস লিংক',
    busType: 'Local/Sitting',
    bidirectional: true,
    minRegularFare: 10,
    minStudentFare: 10,
    studentPassEligible: true,
    avgFrequencyMin: 12,
    stops: [
      { stopId: 'agargaon', kmFromStart: 0.0, fareFromStart: 0 },
      { stopId: 'farmgate', kmFromStart: 2.7, fareFromStart: 10 },
      { stopId: 'motijheel', kmFromStart: 7.5, fareFromStart: 20 },
    ],
    fareOverrides: {},
  },
  {
    id: 'express-ac',
    nameEn: 'Metro AC',
    nameBn: 'মেট্রো এসি',
    busType: 'AC',
    bidirectional: true,
    minRegularFare: 25,
    minStudentFare: null,
    studentPassEligible: false,
    avgFrequencyMin: 10,
    stops: [
      { stopId: 'mirpur-10', kmFromStart: 0.0, fareFromStart: 0 },
      { stopId: 'agargaon', kmFromStart: 3.9, fareFromStart: 25 },
      { stopId: 'farmgate', kmFromStart: 6.6, fareFromStart: 40 },
    ],
    fareOverrides: {},
  },
  {
    id: 'one-way-shuttle',
    nameEn: 'One Way Shuttle',
    nameBn: 'ওয়ান ওয়ে',
    busType: 'Local/Sitting',
    bidirectional: false,
    minRegularFare: 10,
    minStudentFare: 10,
    studentPassEligible: true,
    avgFrequencyMin: 15,
    stops: [
      { stopId: 'mirpur-10', kmFromStart: 0.0, fareFromStart: 0 },
      { stopId: 'farmgate', kmFromStart: 6.6, fareFromStart: 20 },
    ],
    fareOverrides: {
      'mirpur-10->farmgate': 20,
    },
  },
];

/* ---------- constants.js ---------- */

test('constants expose frozen contracts with confirmed defaults', () => {
  assert.equal(STORAGE_KEYS.RECENT, 'dhakaBusCalc:v1:recentSearches');
  assert.equal(STORAGE_KEYS.SAVED, 'dhakaBusCalc:v1:savedRoutes');
  assert.equal(STORAGE_KEYS.PREFS, 'dhakaBusCalc:v1:prefs');
  assert.equal(MAX_RECENT_SEARCHES, 8);
  assert.equal(MAX_SAVED_ROUTES, 12);
  assert.equal(MAX_PASSENGERS_PER_TYPE, 20);
  assert.equal(ROUND_UP_STEP_BDT, 5);

  assert.deepEqual(DEFAULT_PREFS, {
    studentPass: false,
    studentRoundMode: 'nearest5',
    roundUpToFive: false,
    busTypeFilter: 'all',
    summaryLang: 'both',
  });

  assert.equal(ROUTE_COLORS.DIRECT, '#00795C');
  assert.equal(ROUTE_COLORS.TRANSFER_LEG_1, '#B85410');
  assert.equal(ROUTE_COLORS.TRANSFER_LEG_2, '#9A430B');
  assert.equal(ROUTE_COLORS.INACTIVE, '#94A3B8');
  assert.equal(ROUTE_COLORS.START_PIN, '#14213D');
  assert.equal(ROUTE_COLORS.DEST_PIN, '#00795C');
  assert.equal(ROUTE_COLORS.TRANSFER_HUB, '#B85410');
  assert.equal(DEFAULT_FARE_POLICY.studentDiscountRatio, 0.5);
  assert.equal(DEFAULT_FARE_POLICY.minStudentLocal, 10);
  assert.equal(Object.isFrozen(DEFAULT_PREFS), true);
  assert.equal(Object.isFrozen(ROUTE_COLORS), true);
});

/* ---------- fare-engine.js ---------- */

test('computeHaversineKm returns accurate Dhaka straight-line distance', () => {
  const zero = computeHaversineKm(
    FIXTURE_STOPS['mirpur-10'],
    FIXTURE_STOPS['mirpur-10'],
  );
  assert.equal(zero, 0);

  const km = computeHaversineKm(
    FIXTURE_STOPS['mirpur-10'],
    FIXTURE_STOPS.farmgate,
  );
  // Real straight-line distance Mirpur 10 -> Farmgate is ~5.9 km
  assert.ok(km > 5.5 && km < 6.4, `expected ~5.9 km, got ${km}`);

  assert.throws(() => computeHaversineKm(null, FIXTURE_STOPS.farmgate));
});

test('calculateLegFare supports stage delta, overrides, and bidirectional reversal', () => {
  const bihongo = FIXTURE_ROUTES[0];
  const stageLeg = calculateLegFare(
    bihongo,
    'mirpur-10',
    'farmgate',
    DEFAULT_FARE_POLICY,
  );
  assert.equal(stageLeg.regularFare, 25);
  assert.equal(stageLeg.fareSource, 'stage');
  assert.deepEqual(stageLeg.stopIds, ['mirpur-10', 'agargaon', 'farmgate']);
  assert.equal(stageLeg.stopCount, 2);
  assert.equal(stageLeg.km, 6.6);
  assert.equal(Object.isFrozen(stageLeg), true);

  const overrideForward = calculateLegFare(
    bihongo,
    'farmgate',
    'shahbagh',
    DEFAULT_FARE_POLICY,
  );
  assert.equal(overrideForward.regularFare, 15);
  assert.equal(overrideForward.fareSource, 'override');

  const overrideReverse = calculateLegFare(
    bihongo,
    'shahbagh',
    'farmgate',
    DEFAULT_FARE_POLICY,
  );
  assert.equal(overrideReverse.regularFare, 15);
  assert.equal(overrideReverse.fareSource, 'override');
  assert.deepEqual(overrideReverse.stopIds, ['shahbagh', 'farmgate']);
});

test('calculateLegFare returns null against unidirectional route', () => {
  const oneWay = FIXTURE_ROUTES.find((r) => r.id === 'one-way-shuttle');
  const forward = calculateLegFare(oneWay, 'mirpur-10', 'farmgate', DEFAULT_FARE_POLICY);
  assert.equal(forward.regularFare, 20);

  const reverse = calculateLegFare(oneWay, 'farmgate', 'mirpur-10', DEFAULT_FARE_POLICY);
  assert.equal(reverse, null);
});

test('calculateLegFare applies student rounding modes nearest5 vs exact1 accurately', () => {
  const buildRouteWithFare = (regularFare) => ({
    id: `test-${regularFare}`,
    nameEn: 'Test Bus',
    nameBn: 'টেস্ট',
    busType: 'Local/Sitting',
    bidirectional: true,
    minRegularFare: 10,
    minStudentFare: 10,
    studentPassEligible: true,
    stops: [
      { stopId: 'a', kmFromStart: 0, fareFromStart: 0 },
      { stopId: 'b', kmFromStart: 5, fareFromStart: regularFare },
    ],
  });

  const cases = [
    { regular: 15, nearest5: 10, exact1: 10 },
    { regular: 25, nearest5: 15, exact1: 13 },
    { regular: 30, nearest5: 15, exact1: 15 },
    { regular: 35, nearest5: 20, exact1: 18 },
    { regular: 10, nearest5: 10, exact1: 10 },
    { regular: 20, nearest5: 10, exact1: 10 },
  ];

  for (const { regular, nearest5, exact1 } of cases) {
    const route = buildRouteWithFare(regular);
    const defaultMode = calculateLegFare(route, 'a', 'b', DEFAULT_FARE_POLICY);
    assert.equal(
      defaultMode.studentFare,
      nearest5,
      `default nearest5 for regular ৳${regular}`,
    );
    assert.equal(defaultMode.studentRoundMode, 'nearest5');
    assert.equal(defaultMode.studentDiscountApplied, true);

    const explicitNearest5 = calculateLegFare(route, 'a', 'b', DEFAULT_FARE_POLICY, {
      studentRoundMode: 'nearest5',
    });
    assert.equal(explicitNearest5.studentFare, nearest5);

    const explicitExact1 = calculateLegFare(route, 'a', 'b', DEFAULT_FARE_POLICY, {
      studentRoundMode: 'exact1',
    });
    assert.equal(
      explicitExact1.studentFare,
      exact1,
      `exact1 for regular ৳${regular}`,
    );
    assert.equal(explicitExact1.studentRoundMode, 'exact1');
  }
});

test('calculateLegFare keeps full fare on ineligible AC routes', () => {
  const ac = FIXTURE_ROUTES.find((r) => r.id === 'express-ac');
  const leg = calculateLegFare(ac, 'mirpur-10', 'farmgate', DEFAULT_FARE_POLICY, {
    studentRoundMode: 'exact1',
  });
  assert.equal(leg.regularFare, 40);
  assert.equal(leg.studentFare, 40);
  assert.equal(leg.studentDiscountApplied, false);
});

test('calculateLegFare falls back to brtaPerKmLocal if stage delta is 0', () => {
  const route = {
    id: 'fallback-route',
    busType: 'Local/Sitting',
    bidirectional: true,
    minRegularFare: 10,
    minStudentFare: 10,
    studentPassEligible: true,
    stops: [
      { stopId: 'a', kmFromStart: 0, fareFromStart: 0 },
      { stopId: 'b', kmFromStart: 10, fareFromStart: 0 },
    ],
  };
  const leg = calculateLegFare(route, 'a', 'b', DEFAULT_FARE_POLICY);
  assert.equal(leg.regularFare, Math.round(10 * DEFAULT_FARE_POLICY.brtaPerKmLocal));
});

test('calculateLegFare throws on invalid or identical stops', () => {
  const bihongo = FIXTURE_ROUTES[0];
  assert.throws(() => calculateLegFare(bihongo, 'mirpur-10', 'mirpur-10'));
  assert.throws(() => calculateLegFare(bihongo, 'mirpur-10', 'unknown'));
  assert.throws(() => calculateLegFare(bihongo, 'unknown', 'farmgate'));
});

/* ---------- route-finder.js ---------- */

test('findRoutes handles same-stop and missing-stop edge cases', () => {
  const same = findRoutes(
    'mirpur-10',
    'mirpur-10',
    FIXTURE_STOPS,
    FIXTURE_ROUTES,
    DEFAULT_FARE_POLICY,
  );
  assert.equal(same.status, 'same-stop');
  assert.equal(same.all.length, 0);

  const missing = findRoutes(
    'mirpur-10',
    'does-not-exist',
    FIXTURE_STOPS,
    FIXTURE_ROUTES,
    DEFAULT_FARE_POLICY,
  );
  assert.equal(missing.status, 'no-route');
  assert.equal(missing.comparison.cheapest, null);
});

test('findRoutes enforces per-leg BRTA minimum on 1-transfer break-journeys', () => {
  const shortStops = {
    s1: { id: 's1', nameEn: 'S1', nameBn: '১', lat: 23.8, lng: 90.37 },
    s2: { id: 's2', nameEn: 'S2', nameBn: '২', lat: 23.79, lng: 90.375 },
    s3: { id: 's3', nameEn: 'S3', nameBn: '৩', lat: 23.78, lng: 90.38 },
  };
  const shortRoutes = [
    {
      id: 'leg1-bus',
      nameEn: 'Bus 1',
      nameBn: 'বাস ১',
      busType: 'Local/Sitting',
      bidirectional: true,
      minRegularFare: 10,
      minStudentFare: 10,
      studentPassEligible: true,
      stops: [
        { stopId: 's1', kmFromStart: 0, fareFromStart: 0 },
        { stopId: 's2', kmFromStart: 1.4, fareFromStart: 10 },
      ],
    },
    {
      id: 'leg2-bus',
      nameEn: 'Bus 2',
      nameBn: 'বাস ২',
      busType: 'Local/Sitting',
      bidirectional: true,
      minRegularFare: 10,
      minStudentFare: 10,
      studentPassEligible: true,
      stops: [
        { stopId: 's2', kmFromStart: 0, fareFromStart: 0 },
        { stopId: 's3', kmFromStart: 1.4, fareFromStart: 10 },
      ],
    },
  ];

  const result = findRoutes('s1', 's3', shortStops, shortRoutes, DEFAULT_FARE_POLICY, {
    studentPass: true,
    studentRoundMode: 'exact1',
  });
  assert.equal(result.status, 'ok');
  assert.equal(result.direct.length, 0);
  assert.equal(result.transfers.length, 1);

  const transfer = result.transfers[0];
  assert.equal(transfer.totalRegularFare, 20);
  // Critical: two ৳10 legs = ৳20 student (each bus enforces ৳10 min), NOT ৳10
  assert.equal(transfer.totalStudentFare, 20);
  assert.equal(transfer.totalEffectiveFare, 20);
  assert.equal(transfer.legs[0].studentFare, 10);
  assert.equal(transfer.legs[1].studentFare, 10);
});

test('findRoutes deduplicates comparison cards and tags Direct & Cheapest', () => {
  const stopsMap = new Map(Object.entries(FIXTURE_STOPS));
  const result = findRoutes(
    'mirpur-10',
    'farmgate',
    stopsMap,
    FIXTURE_ROUTES,
    DEFAULT_FARE_POLICY,
    { studentPass: true, studentRoundMode: 'nearest5', busTypeFilter: 'all' },
  );
  assert.equal(result.status, 'ok');

  const { cheapest, direct, alternative } = result.comparison;
  assert.ok(cheapest);
  assert.equal(cheapest.isCheapest, true);
  assert.equal(cheapest.isDirect, true);
  assert.deepEqual(cheapest.badges, ['Direct & Cheapest']);

  // Zero duplicate IDs across comparison slots
  const slotIds = [cheapest, direct, alternative].filter(Boolean).map((o) => o.id);
  assert.equal(new Set(slotIds).size, slotIds.length);

  // One-way shuttle is ৳20 regular -> ৳10 student; AC option promoted into alternative
  const shownHasAc = [cheapest, direct, alternative]
    .filter(Boolean)
    .some((o) => o.busTypes.includes('AC'));
  assert.equal(shownHasAc, true);
  assert.equal(Object.isFrozen(result), true);
  assert.equal(Object.isFrozen(result.comparison), true);
});

test('findRoutes promotes distinct Cheapest (transfer) vs Direct when transfer is cheaper', () => {
  const result = findRoutes(
    'mirpur-10',
    'motijheel',
    FIXTURE_STOPS,
    FIXTURE_ROUTES,
    DEFAULT_FARE_POLICY,
    { studentPass: false },
  );
  assert.equal(result.status, 'ok');
  const { cheapest, direct } = result.comparison;
  // Transfer: bihongo (mirpur-10->agargaon 10) + cross-connector (agargaon->motijheel 20) = 30
  // Direct: akash (mirpur-10->motijheel) = 40
  assert.equal(cheapest.kind, 'transfer');
  assert.equal(cheapest.totalRegularFare, 30);
  assert.deepEqual(cheapest.badges, ['Cheapest']);
  assert.equal(direct.kind, 'direct');
  assert.equal(direct.totalRegularFare, 40);
  assert.deepEqual(direct.badges, ['Direct']);
  assert.notEqual(cheapest.id, direct.id);
});

test('findRoutes filters by busTypeFilter AC and Local/Sitting', () => {
  const acOnly = findRoutes(
    'mirpur-10',
    'farmgate',
    FIXTURE_STOPS,
    FIXTURE_ROUTES,
    DEFAULT_FARE_POLICY,
    { busTypeFilter: 'AC', studentPass: true },
  );
  assert.equal(acOnly.status, 'ok');
  assert.equal(acOnly.all.length, 1);
  assert.equal(acOnly.all[0].busTypes[0], 'AC');
  assert.equal(acOnly.all[0].hasIneligibleAcLeg, true);
  assert.equal(acOnly.all[0].totalStudentFare, acOnly.all[0].totalRegularFare);

  const acMissing = findRoutes(
    'mirpur-10',
    'rampura',
    FIXTURE_STOPS,
    FIXTURE_ROUTES,
    DEFAULT_FARE_POLICY,
    { busTypeFilter: 'AC' },
  );
  assert.equal(acMissing.status, 'no-route');
});

test('findRoutes prunes U-turn overlapping loops and extreme detours', () => {
  const detourRoutes = [
    {
      id: 'detour-r1',
      nameEn: 'Detour 1',
      nameBn: 'ডিট্যুর ১',
      busType: 'Local/Sitting',
      bidirectional: true,
      minRegularFare: 10,
      minStudentFare: 10,
      studentPassEligible: true,
      stops: [
        { stopId: 'mirpur-10', kmFromStart: 0, fareFromStart: 0 },
        { stopId: 'west-loop', kmFromStart: 18, fareFromStart: 40 },
      ],
    },
    {
      id: 'detour-r2',
      nameEn: 'Detour 2',
      nameBn: 'ডিট্যুর ২',
      busType: 'Local/Sitting',
      bidirectional: true,
      minRegularFare: 10,
      minStudentFare: 10,
      studentPassEligible: true,
      stops: [
        { stopId: 'west-loop', kmFromStart: 0, fareFromStart: 0 },
        { stopId: 'agargaon', kmFromStart: 18, fareFromStart: 40 },
      ],
    },
    {
      id: 'overlap-r1',
      nameEn: 'Overlap 1',
      nameBn: 'ওভারল্যাপ ১',
      busType: 'Local/Sitting',
      bidirectional: true,
      minRegularFare: 10,
      minStudentFare: 10,
      studentPassEligible: true,
      stops: [
        { stopId: 'mirpur-10', kmFromStart: 0, fareFromStart: 0 },
        { stopId: 'agargaon', kmFromStart: 3.9, fareFromStart: 10 },
        { stopId: 'farmgate', kmFromStart: 6.6, fareFromStart: 20 },
      ],
    },
    {
      id: 'overlap-r2',
      nameEn: 'Overlap 2',
      nameBn: 'ওভারল্যাপ ২',
      busType: 'Local/Sitting',
      bidirectional: true,
      minRegularFare: 10,
      minStudentFare: 10,
      studentPassEligible: true,
      stops: [
        { stopId: 'farmgate', kmFromStart: 0, fareFromStart: 0 },
        { stopId: 'agargaon', kmFromStart: 2.7, fareFromStart: 10 },
      ],
    },
  ];

  const detourResult = findRoutes(
    'mirpur-10',
    'agargaon',
    FIXTURE_STOPS,
    detourRoutes,
    DEFAULT_FARE_POLICY,
  );
  // Only the direct overlap-r1 should remain; west-loop detour (36 km) and farmgate U-turn loop are pruned
  assert.equal(detourResult.transfers.length, 0);
  assert.equal(detourResult.direct.length, 1);
  assert.equal(detourResult.direct[0].legs[0].routeId, 'overlap-r1');
});

/* ---------- split-calculator.js ---------- */

test('getDefaultTravelerLabel formats Regular and Student labels', () => {
  assert.equal(getDefaultTravelerLabel('regular', 1), 'Regular 1');
  assert.equal(getDefaultTravelerLabel('student', 2), 'Student 2');
});

test('computeGroupSplit computes mixed fares, roundUpToFive surplus, and settlements with customLabels', () => {
  const option = {
    totalRegularFare: 23,
    totalStudentFare: 12,
  };

  // Plain object customLabels
  const split = computeGroupSplit({
    selectedOption: option,
    regularCount: 2,
    studentCount: 1,
    paidById: 'regular-1',
    roundUpToFive: true,
    customLabels: {
      'regular-1': 'Rafiq',
      'regular-2': '  Nadia  ',
      'student-1': '   ', // blank falls back to default
    },
  });

  assert.equal(split.totalPeople, 3);
  assert.equal(split.totalExact, 23 + 23 + 12); // 58
  // Rounded up to ৳5: regular 25, student 15 -> 25+25+15 = 65 (+7 surplus)
  assert.equal(split.totalCollected, 65);
  assert.equal(split.totalRoundingSurplus, 7);
  assert.equal(split.paidById, 'regular-1');
  assert.equal(split.payerLabel, 'Rafiq');
  assert.equal(split.payerNetCost, 25);
  assert.equal(split.totalToCollectFromOthers, 40);

  assert.deepEqual(
    split.passengers.map((p) => p.label),
    ['Rafiq', 'Nadia', 'Student 1'],
  );
  assert.deepEqual(split.settlements, [
    {
      fromId: 'regular-2',
      fromLabel: 'Nadia',
      toId: 'regular-1',
      toLabel: 'Rafiq',
      amount: 25,
    },
    {
      fromId: 'student-1',
      fromLabel: 'Student 1',
      toId: 'regular-1',
      toLabel: 'Rafiq',
      amount: 15,
    },
  ]);

  // Map customLabels
  const mapSplit = computeGroupSplit({
    selectedOption: option,
    regularCount: 1,
    studentCount: 1,
    paidById: 'student-1',
    roundUpToFive: false,
    customLabels: new Map([
      ['regular-1', 'Tarek'],
      ['student-1', 'Mina'],
    ]),
  });
  assert.equal(mapSplit.payerLabel, 'Mina');
  assert.equal(mapSplit.settlements[0].fromLabel, 'Tarek');
  assert.equal(mapSplit.settlements[0].toLabel, 'Mina');
  assert.equal(mapSplit.settlements[0].amount, 23);
  assert.equal(mapSplit.totalRoundingSurplus, 0);
});

test('computeGroupSplit handles pool mode, zero passengers, invalid payer, and count clamping', () => {
  const zero = computeGroupSplit({
    selectedOption: { totalRegularFare: 20, totalStudentFare: 10 },
    regularCount: 0,
    studentCount: 0,
  });
  assert.equal(zero.totalPeople, 0);
  assert.equal(zero.passengers.length, 0);
  assert.equal(zero.settlements.length, 0);

  const clamped = computeGroupSplit({
    selectedOption: { totalRegularFare: 20, totalStudentFare: 10 },
    regularCount: 50,
    studentCount: -3,
    paidById: 'missing-id',
  });
  assert.equal(clamped.regularCount, MAX_PASSENGERS_PER_TYPE);
  assert.equal(clamped.studentCount, 0);
  assert.equal(clamped.paidById, 'pool');
  assert.equal(clamped.settlements.length, 0);
});

/* ---------- summary-formatter.js ---------- */

test('formatShareSummary outputs clean plain text in both, en, and bn modes', () => {
  const routeResult = findRoutes(
    'mirpur-10',
    'farmgate',
    FIXTURE_STOPS,
    FIXTURE_ROUTES,
    DEFAULT_FARE_POLICY,
    { studentPass: true, studentRoundMode: 'nearest5' },
  );
  const directOpt = routeResult.direct.find(
    (o) => o.legs[0].routeId === 'bihongo-local',
  );
  const split = computeGroupSplit({
    selectedOption: directOpt,
    regularCount: 2,
    studentCount: 1,
    paidById: 'regular-1',
    roundUpToFive: false,
    customLabels: { 'regular-1': 'Ayan' },
  });

  const bothText = formatShareSummary(directOpt, FIXTURE_STOPS, split);
  assert.match(bothText, /Dhaka Bus Fare Summary \| ঢাকা বাস ভাড়া হিসাব/);
  assert.match(bothText, /Mirpur 10 \(মিরপুর ১০\) → Farmgate \(ফার্মগেট\)/);
  assert.match(bothText, /Paid by: Ayan/);
  assert.match(bothText, /Regular 2 → Ayan: ৳25/);
  assert.ok(!bothText.includes('**'), 'must not contain markdown bold');

  const enText = formatShareSummary(directOpt, FIXTURE_STOPS, split, { lang: 'en' });
  assert.match(enText, /^Dhaka Bus Fare Summary\n/);
  assert.match(enText, /Settlement:/);
  assert.ok(!enText.includes('কে কাকে দেবেন'));

  const bnText = formatShareSummary(directOpt, FIXTURE_STOPS, split, { lang: 'bn' });
  assert.match(bnText, /^ঢাকা বাস ভাড়া হিসাব\n/);
  assert.match(bnText, /মিরপুর ১০ → ফার্মগেট/);
  assert.match(bnText, /কে কাকে দেবেন:/);
  assert.match(bnText, /মোট দিয়েছেন: Ayan/);

  assert.equal(formatShareSummary(null, FIXTURE_STOPS, split), '');
});

test('formatShareSummary includes AC student note and transfer legs', () => {
  const acResult = findRoutes(
    'mirpur-10',
    'farmgate',
    FIXTURE_STOPS,
    FIXTURE_ROUTES,
    DEFAULT_FARE_POLICY,
    { busTypeFilter: 'AC' },
  );
  const acOpt = acResult.all[0];
  const acSplit = computeGroupSplit({
    selectedOption: acOpt,
    regularCount: 0,
    studentCount: 1,
  });
  const acSummary = formatShareSummary(acOpt, FIXTURE_STOPS, acSplit, { lang: 'en' });
  assert.match(acSummary, /Student half pass not accepted on AC\./);

  const transferResult = findRoutes(
    'mirpur-10',
    'motijheel',
    FIXTURE_STOPS,
    FIXTURE_ROUTES,
    DEFAULT_FARE_POLICY,
  );
  const transferOpt = transferResult.transfers[0];
  const transferSplit = computeGroupSplit({
    selectedOption: transferOpt,
    regularCount: 2,
    studentCount: 0,
    roundUpToFive: true,
  });
  const transferText = formatShareSummary(transferOpt, FIXTURE_STOPS, transferSplit, {
    lang: 'both',
  });
  assert.match(transferText, /1 Transfer at/);
  assert.match(transferText, /Leg 1:/);
  assert.match(transferText, /Leg 2:/);
  assert.match(transferText, /Rounded \(৳5 step\): On/);
});

/* ---------- storage.js ---------- */

test('storage helpers degrade safely when localStorage is unavailable', () => {
  const origDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  try {
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: undefined,
    });
    assert.deepEqual(loadRecentSearches(), []);
    const savedRecent = saveRecentSearch('mirpur-10', 'farmgate');
    assert.equal(savedRecent.length, 1);
    assert.equal(savedRecent[0].startId, 'mirpur-10');
    assert.equal(savedRecent[0].destId, 'farmgate');
    assert.deepEqual(loadRecentSearches(), []);
    assert.deepEqual(clearRecentSearches(), []);
    assert.deepEqual(loadPreferences(), DEFAULT_PREFS);
    assert.deepEqual(
      savePreferences({ studentPass: true, summaryLang: 'bn' }),
      { ...DEFAULT_PREFS, studentPass: true, summaryLang: 'bn' },
    );
  } finally {
    if (origDescriptor) {
      Object.defineProperty(globalThis, 'localStorage', origDescriptor);
    } else {
      delete globalThis.localStorage;
    }
  }
});

test('storage helpers dedupe, cap recent searches at 8, sanitize prefs, and survive errors', () => {
  const backing = new Map();
  const mockStorage = {
    getItem: (k) => (backing.has(k) ? backing.get(k) : null),
    setItem: (k, v) => backing.set(k, String(v)),
    removeItem: (k) => backing.delete(k),
  };

  const origDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  try {
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: mockStorage,
    });

    for (let i = 1; i <= 10; i += 1) {
      saveRecentSearch(`s-${i}`, `d-${i}`);
    }
    const list = loadRecentSearches();
    assert.equal(list.length, MAX_RECENT_SEARCHES);
    assert.equal(list[0].startId, 's-10');

    // Duplicate promoted to front without increasing length
    const afterDup = saveRecentSearch('s-5', 'd-5');
    assert.equal(afterDup.length, MAX_RECENT_SEARCHES);
    assert.equal(afterDup[0].startId, 's-5');

    // Corrupted JSON falls back cleanly
    backing.set(STORAGE_KEYS.RECENT, '{broken json');
    assert.deepEqual(loadRecentSearches(), []);

    // Preferences validation
    backing.set(
      STORAGE_KEYS.PREFS,
      JSON.stringify({
        studentPass: true,
        studentRoundMode: 'invalid-mode',
        busTypeFilter: 'Helicopter',
        summaryLang: 'fr',
      }),
    );
    assert.deepEqual(loadPreferences(), {
      studentPass: true,
      studentRoundMode: 'nearest5',
      roundUpToFive: false,
      busTypeFilter: 'all',
      summaryLang: 'both',
    });

    const saved = savePreferences({ studentRoundMode: 'exact1', summaryLang: 'en' });
    assert.equal(saved.studentPass, true);
    assert.equal(saved.studentRoundMode, 'exact1');
    assert.equal(saved.summaryLang, 'en');

    assert.deepEqual(clearRecentSearches(), []);

    // Throwing storage (private mode / quota exceeded)
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: {
        getItem() {
          throw new Error('SecurityError');
        },
        setItem() {
          throw new Error('QuotaExceededError');
        },
        removeItem() {
          throw new Error('SecurityError');
        },
      },
    });
    assert.deepEqual(loadRecentSearches(), []);
    const thrownSave = saveRecentSearch('a', 'b');
    assert.equal(thrownSave.length, 1);
    assert.equal(thrownSave[0].startId, 'a');
    assert.equal(thrownSave[0].destId, 'b');
    assert.deepEqual(loadRecentSearches(), []);
    assert.deepEqual(loadSavedRoutes(), []);
    assert.equal(isRouteSaved('mirpur-10', 'farmgate'), false);
    const savedBookmark = saveRouteBookmark('mirpur-10', 'farmgate');
    assert.equal(savedBookmark.length, 1);
    assert.deepEqual(removeSavedRoute('mirpur-10', 'farmgate'), []);
    const toggled = toggleSavedRoute('mirpur-10', 'farmgate');
    assert.equal(toggled.saved, true);
    assert.equal(toggled.routes.length, 1);
    assert.deepEqual(loadPreferences(), DEFAULT_PREFS);
    assert.deepEqual(savePreferences({ roundUpToFive: true }), {
      ...DEFAULT_PREFS,
      roundUpToFive: true,
    });
  } finally {
    if (origDescriptor) {
      Object.defineProperty(globalThis, 'localStorage', origDescriptor);
    } else {
      delete globalThis.localStorage;
    }
  }
});

test('saved route bookmark helpers toggle, dedupe, cap at 12, remove, and survive corrupt JSON', () => {
  const backing = new Map();
  const mockStorage = {
    getItem: (k) => (backing.has(k) ? backing.get(k) : null),
    setItem: (k, v) => backing.set(k, String(v)),
    removeItem: (k) => backing.delete(k),
  };

  const origDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  try {
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: mockStorage,
    });

    assert.deepEqual(loadSavedRoutes(), []);
    assert.equal(isRouteSaved('mirpur-10', 'farmgate'), false);

    // Same-stop / invalid pairs ignored
    assert.deepEqual(saveRouteBookmark('mirpur-10', 'mirpur-10'), []);
    assert.deepEqual(saveRouteBookmark('', 'farmgate'), []);
    assert.deepEqual(toggleSavedRoute('mirpur-10', 'mirpur-10'), {
      saved: false,
      routes: [],
    });

    // Save 15 distinct routes -> capped at MAX_SAVED_ROUTES (12), newest first
    for (let i = 1; i <= 15; i += 1) {
      saveRouteBookmark(`start-${i}`, `dest-${i}`);
    }
    const list = loadSavedRoutes();
    assert.equal(list.length, MAX_SAVED_ROUTES);
    assert.equal(list[0].startId, 'start-15');
    assert.equal(isRouteSaved('start-15', 'dest-15'), true);
    assert.equal(isRouteSaved('start-1', 'dest-1'), false);

    // Dedupe promotes existing bookmark to front without increasing length
    const promoted = saveRouteBookmark('start-10', 'dest-10');
    assert.equal(promoted.length, MAX_SAVED_ROUTES);
    assert.equal(promoted[0].startId, 'start-10');

    // Toggle removes existing bookmark
    const removed = toggleSavedRoute('start-10', 'dest-10');
    assert.equal(removed.saved, false);
    assert.equal(isRouteSaved('start-10', 'dest-10'), false);
    assert.equal(removed.routes.length, MAX_SAVED_ROUTES - 1);

    // Toggle re-adds removed bookmark at front
    const reAdded = toggleSavedRoute('start-10', 'dest-10');
    assert.equal(reAdded.saved, true);
    assert.equal(reAdded.routes[0].startId, 'start-10');
    assert.equal(isRouteSaved('start-10', 'dest-10'), true);

    // removeSavedRoute deletes target cleanly
    const afterDelete = removeSavedRoute('start-10', 'dest-10');
    assert.equal(afterDelete.some((r) => r.startId === 'start-10'), false);

    // Corrupted JSON falls back cleanly
    backing.set(STORAGE_KEYS.SAVED, '{corrupt');
    assert.deepEqual(loadSavedRoutes(), []);
    assert.equal(isRouteSaved('start-15', 'dest-15'), false);
    assert.equal(Object.isFrozen(loadSavedRoutes()), true);
  } finally {
    if (origDescriptor) {
      Object.defineProperty(globalThis, 'localStorage', origDescriptor);
    } else {
      delete globalThis.localStorage;
    }
  }
});

/* ---------- Optional real-data integration sanity check ---------- */

test('integration sanity check with real data/stops.json and data/routes.json', (t) => {
  const stopsPath = path.join(PROJECT_ROOT, 'data', 'stops.json');
  const routesPath = path.join(PROJECT_ROOT, 'data', 'routes.json');

  if (!fs.existsSync(stopsPath) || !fs.existsSync(routesPath)) {
    t.skip('data/stops.json or data/routes.json not yet created by @data');
    return;
  }

  const stopsData = JSON.parse(fs.readFileSync(stopsPath, 'utf8'));
  const routesData = JSON.parse(fs.readFileSync(routesPath, 'utf8'));
  const stopsById = new Map(stopsData.stops.map((s) => [s.id, s]));

  const directQuery = findRoutes(
    'mirpur-10',
    'farmgate',
    stopsById,
    routesData.routes,
    routesData.farePolicy,
    { studentPass: true, studentRoundMode: 'nearest5' },
  );
  assert.equal(directQuery.status, 'ok');
  assert.ok(directQuery.direct.length >= 3, 'Mirpur 10 -> Farmgate should have direct routes');
  // Redundant same-corridor transfers (e.g. akash->bihongo via agargaon) must not crowd comparison
  assert.equal(directQuery.comparison.cheapest.kind, 'direct');
  assert.equal(directQuery.comparison.direct.kind, 'direct');
  assert.ok(['direct', 'transfer'].includes(directQuery.comparison.alternative.kind));
  const redundantAkashBihongo = directQuery.transfers.find((o) =>
    o.id.startsWith('transfer:akash-local+bihongo-local:'),
  );
  assert.equal(
    redundantAkashBihongo,
    undefined,
    'redundant akash+bihongo transfer must be pruned',
  );

  const transferQuery = findRoutes(
    'gabtoli',
    'gulshan-1',
    stopsById,
    routesData.routes,
    routesData.farePolicy,
    { studentPass: false },
  );
  assert.equal(transferQuery.status, 'ok');
  assert.ok(transferQuery.all.length >= 1);
});

test('findRoutes prunes redundant same-corridor transfers when direct routes cover the trip', () => {
  const routes = [
    {
      id: 'dir-a',
      nameEn: 'Direct A',
      nameBn: 'ডাইরেক্ট এ',
      busType: 'Local/Sitting',
      bidirectional: true,
      minRegularFare: 10,
      minStudentFare: 10,
      studentPassEligible: true,
      stops: [
        { stopId: 'mirpur-10', kmFromStart: 0, fareFromStart: 0 },
        { stopId: 'agargaon', kmFromStart: 3.9, fareFromStart: 10 },
        { stopId: 'farmgate', kmFromStart: 6.6, fareFromStart: 20 },
      ],
    },
    {
      id: 'dir-b',
      nameEn: 'Direct B',
      nameBn: 'ডাইরেক্ট বি',
      busType: 'Local/Sitting',
      bidirectional: true,
      minRegularFare: 10,
      minStudentFare: 10,
      studentPassEligible: true,
      stops: [
        { stopId: 'mirpur-10', kmFromStart: 0, fareFromStart: 0 },
        { stopId: 'agargaon', kmFromStart: 3.9, fareFromStart: 10 },
        { stopId: 'farmgate', kmFromStart: 6.6, fareFromStart: 20 },
      ],
    },
    {
      id: 'dir-c',
      nameEn: 'Direct C',
      nameBn: 'ডাইরেক্ট সি',
      busType: 'Local/Sitting',
      bidirectional: true,
      minRegularFare: 10,
      minStudentFare: 10,
      studentPassEligible: true,
      stops: [
        { stopId: 'mirpur-10', kmFromStart: 0, fareFromStart: 0 },
        { stopId: 'agargaon', kmFromStart: 3.9, fareFromStart: 10 },
        { stopId: 'farmgate', kmFromStart: 6.6, fareFromStart: 20 },
      ],
    },
  ];

  const result = findRoutes(
    'mirpur-10',
    'farmgate',
    FIXTURE_STOPS,
    routes,
    DEFAULT_FARE_POLICY,
    { studentPass: false },
  );
  assert.equal(result.direct.length, 3);
  assert.equal(result.transfers.length, 0);
  assert.equal(result.comparison.cheapest.kind, 'direct');
  assert.equal(result.comparison.direct.kind, 'direct');
  assert.equal(result.comparison.alternative.kind, 'direct');
});
