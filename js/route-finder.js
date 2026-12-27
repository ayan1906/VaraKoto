/**
 * Pure direct and 1-transfer route finder with detour/loop pruning and ranking.
 * Zero DOM, Leaflet, or window dependencies.
 */

import {
  BUS_TYPE_FILTERS,
  DEFAULT_FARE_POLICY,
  DETOUR_BUFFER_KM,
  DETOUR_MULTIPLIER,
  MIN_BASELINE_DISTANCE_KM,
  ROAD_TORTUOSITY_FACTOR,
} from './constants.js';
import {
  calculateLegFare,
  computeHaversineKm,
  normalizeStudentRoundMode,
} from './fare-engine.js';

/**
 * Retrieve a stop from either a Map or a plain lookup object.
 * @param {Map<string, object> | Record<string, object>} stopsById
 * @param {string} stopId
 * @returns {object | null}
 */
function getStop(stopsById, stopId) {
  if (!stopsById || !stopId) return null;
  if (stopsById instanceof Map) {
    return stopsById.get(stopId) ?? null;
  }
  return Object.prototype.hasOwnProperty.call(stopsById, stopId)
    ? stopsById[stopId]
    : null;
}

/**
 * Normalize bus type filter.
 * @param {string | undefined} filter
 * @returns {'all' | 'Local/Sitting' | 'AC'}
 */
function normalizeBusTypeFilter(filter) {
  if (typeof filter === 'string' && BUS_TYPE_FILTERS.includes(filter)) {
    return /** @type {'all' | 'Local/Sitting' | 'AC'} */ (filter);
  }
  return 'all';
}

/**
 * Round total km to 2 decimal places.
 * @param {number} value
 * @returns {number}
 */
function roundKm(value) {
  return Math.round(value * 100) / 100;
}

/**
 * Build a reverse index mapping stopId -> array of { route, index }.
 * @param {readonly object[]} routes
 * @returns {Map<string, Array<{ route: object, index: number }>>}
 */
function buildStopIndex(routes) {
  const indexMap = new Map();
  for (const route of routes) {
    if (!route || !Array.isArray(route.stops)) continue;
    for (let i = 0; i < route.stops.length; i += 1) {
      const { stopId } = route.stops[i];
      if (!indexMap.has(stopId)) {
        indexMap.set(stopId, []);
      }
      indexMap.get(stopId).push({ route, index: i });
    }
  }
  return indexMap;
}

/**
 * Check whether two leg stop sequences overlap at any stop other than the transfer hub.
 * @param {readonly string[]} leg1StopIds
 * @param {readonly string[]} leg2StopIds
 * @param {string} transferStopId
 * @returns {boolean}
 */
function hasOverlapLoop(leg1StopIds, leg2StopIds, transferStopId) {
  const leg1Set = new Set(leg1StopIds);
  for (const stopId of leg2StopIds) {
    if (stopId !== transferStopId && leg1Set.has(stopId)) {
      return true;
    }
  }
  return false;
}

/**
 * Wrap a calculated LegFare with route metadata and effective fare.
 * @param {object} route
 * @param {object} legFare
 * @param {boolean} studentPass
 * @returns {Readonly<object>}
 */
function buildLegObject(route, legFare, studentPass) {
  const effectiveFare = studentPass ? legFare.studentFare : legFare.regularFare;
  return Object.freeze({
    ...legFare,
    route,
    effectiveFare,
  });
}

/**
 * Build an immutable RouteOption from 1 or 2 leg objects.
 * @param {object[]} legs
 * @param {string | null} transferStopId
 * @param {boolean} studentPass
 * @param {'nearest5' | 'exact1'} studentRoundMode
 * @returns {Readonly<object>}
 */
function buildRouteOption(legs, transferStopId, studentPass, studentRoundMode) {
  const isTransfer = legs.length > 1;
  const firstLeg = legs[0];
  const lastLeg = legs[legs.length - 1];
  const id = isTransfer
    ? `transfer:${firstLeg.routeId}+${lastLeg.routeId}:${transferStopId}`
    : `direct:${firstLeg.routeId}:${firstLeg.fromStopId}->${firstLeg.toStopId}`;

  const totalKm = roundKm(legs.reduce((sum, leg) => sum + leg.km, 0));
  const totalRegularFare = legs.reduce((sum, leg) => sum + leg.regularFare, 0);
  const totalStudentFare = legs.reduce((sum, leg) => sum + leg.studentFare, 0);
  const totalEffectiveFare = studentPass ? totalStudentFare : totalRegularFare;
  const stopCount = legs.reduce((sum, leg) => sum + leg.stopCount, 0);
  const busTypes = Object.freeze([...new Set(legs.map((leg) => leg.route.busType))]);
  const hasIneligibleAcLeg = legs.some(
    (leg) => leg.route.studentPassEligible === false || leg.route.minStudentFare === null,
  );

  return Object.freeze({
    id,
    kind: isTransfer ? 'transfer' : 'direct',
    transfers: legs.length - 1,
    transferStopId: isTransfer ? transferStopId : null,
    legs: Object.freeze(legs),
    totalKm,
    totalRegularFare,
    totalStudentFare,
    totalEffectiveFare,
    stopCount,
    busTypes,
    hasIneligibleAcLeg,
    studentRoundMode,
    badges: Object.freeze([]),
    isCheapest: false,
    isDirect: !isTransfer,
    isAlternative: false,
    slotRole: null,
  });
}

/**
 * Deterministic comparator for ranking route options.
 * @param {object} a
 * @param {object} b
 * @returns {number}
 */
function compareRouteOptions(a, b) {
  if (a.totalEffectiveFare !== b.totalEffectiveFare) {
    return a.totalEffectiveFare - b.totalEffectiveFare;
  }
  if (a.transfers !== b.transfers) {
    return a.transfers - b.transfers;
  }
  if (a.totalKm !== b.totalKm) {
    return a.totalKm - b.totalKm;
  }
  if (a.stopCount !== b.stopCount) {
    return a.stopCount - b.stopCount;
  }
  return a.id.localeCompare(b.id);
}

/**
 * Find all direct options between startId and destId.
 * @returns {object[]}
 */
function findDirectOptions(
  startId,
  destId,
  stopToRoutes,
  policy,
  studentPass,
  studentRoundMode,
) {
  const startEntries = stopToRoutes.get(startId) ?? [];
  const seenRouteIds = new Set();
  const options = [];

  for (const { route } of startEntries) {
    if (seenRouteIds.has(route.id)) continue;
    if (!route.stops.some((s) => s.stopId === destId)) continue;

    seenRouteIds.add(route.id);
    const legFare = calculateLegFare(route, startId, destId, policy, {
      studentRoundMode,
    });
    if (!legFare) continue;

    const leg = buildLegObject(route, legFare, studentPass);
    options.push(buildRouteOption([leg], null, studentPass, studentRoundMode));
  }

  return options.sort(compareRouteOptions);
}

/**
 * Gather reachable transfer stop IDs from startIndex on a route.
 * @param {object} route
 * @param {number} startIndex
 * @param {string} startId
 * @param {string} destId
 * @returns {string[]}
 */
function getReachableTransferStops(route, startIndex, startId, destId) {
  const candidates = [];
  for (let i = 0; i < route.stops.length; i += 1) {
    if (i < startIndex && !route.bidirectional) continue;
    if (i === startIndex) continue;
    const stopId = route.stops[i].stopId;
    if (stopId === startId || stopId === destId) continue;
    candidates.push(stopId);
  }
  return candidates;
}

/**
 * Build a canonical key representing a route option's ordered stop sequence.
 * @param {readonly string[]} stopIds
 * @returns {string}
 */
function buildStopPathKey(stopIds) {
  return stopIds.join('>');
}

/**
 * Combine leg stop IDs without duplicating the transfer stop.
 * @param {readonly object[]} legs
 * @returns {string[]}
 */
function combineLegStopIds(legs) {
  if (legs.length === 0) return [];
  const combined = [...legs[0].stopIds];
  for (let i = 1; i < legs.length; i += 1) {
    combined.push(...legs[i].stopIds.slice(1));
  }
  return combined;
}

/**
 * Check whether a 1-transfer candidate is strictly redundant relative to existing direct options.
 * Prunes break-journeys where both legs already run direct, or where the combined path
 * duplicates a direct corridor at the same or higher fare.
 *
 * @param {object} candidate
 * @param {Map<string, object>} directByRouteId
 * @param {Map<string, number>} minDirectFareByPath
 * @returns {boolean}
 */
function isRedundantTransfer(candidate, directByRouteId, minDirectFareByPath) {
  const [leg1, leg2] = candidate.legs;
  const direct1 = directByRouteId.get(leg1.routeId);
  const direct2 = directByRouteId.get(leg2.routeId);

  if (direct1 && direct2) {
    const bestDirectFare = Math.min(
      direct1.totalEffectiveFare,
      direct2.totalEffectiveFare,
    );
    if (candidate.totalEffectiveFare >= bestDirectFare) {
      return true;
    }
  }

  const combinedPathKey = buildStopPathKey(combineLegStopIds(candidate.legs));
  const matchingDirectFare = minDirectFareByPath.get(combinedPathKey);
  if (
    matchingDirectFare !== undefined &&
    candidate.totalEffectiveFare >= matchingDirectFare
  ) {
    return true;
  }

  return false;
}

/**
 * Find pruned and deduplicated 1-transfer break-journey options.
 * @returns {object[]}
 */
function findTransferOptions(
  startId,
  destId,
  stopToRoutes,
  maxAllowedKm,
  directOptions,
  policy,
  studentPass,
  studentRoundMode,
) {
  const startEntries = stopToRoutes.get(startId) ?? [];
  const bestByRoutePair = new Map();

  const directByRouteId = new Map(
    directOptions.map((option) => [option.legs[0].routeId, option]),
  );
  const minDirectFareByPath = new Map();
  for (const option of directOptions) {
    const pathKey = buildStopPathKey(option.legs[0].stopIds);
    const prev = minDirectFareByPath.get(pathKey);
    if (prev === undefined || option.totalEffectiveFare < prev) {
      minDirectFareByPath.set(pathKey, option.totalEffectiveFare);
    }
  }

  for (const { route: route1, index: startIndex } of startEntries) {
    const transferStops = getReachableTransferStops(
      route1,
      startIndex,
      startId,
      destId,
    );

    for (const transferStopId of transferStops) {
      const leg1Fare = calculateLegFare(route1, startId, transferStopId, policy, {
        studentRoundMode,
      });
      if (!leg1Fare) continue;

      const transferEntries = stopToRoutes.get(transferStopId) ?? [];
      for (const { route: route2 } of transferEntries) {
        if (route2.id === route1.id) continue;
        if (!route2.stops.some((s) => s.stopId === destId)) continue;

        const leg2Fare = calculateLegFare(route2, transferStopId, destId, policy, {
          studentRoundMode,
        });
        if (!leg2Fare) continue;

        const totalKm = roundKm(leg1Fare.km + leg2Fare.km);
        if (totalKm > maxAllowedKm) continue;
        if (hasOverlapLoop(leg1Fare.stopIds, leg2Fare.stopIds, transferStopId)) {
          continue;
        }

        const pairKey = `${route1.id}+${route2.id}`;
        const leg1 = buildLegObject(route1, leg1Fare, studentPass);
        const leg2 = buildLegObject(route2, leg2Fare, studentPass);
        const candidate = buildRouteOption(
          [leg1, leg2],
          transferStopId,
          studentPass,
          studentRoundMode,
        );

        if (isRedundantTransfer(candidate, directByRouteId, minDirectFareByPath)) {
          continue;
        }

        const existing = bestByRoutePair.get(pairKey);
        if (!existing || compareRouteOptions(candidate, existing) < 0) {
          bestByRoutePair.set(pairKey, candidate);
        }
      }
    }
  }

  return [...bestByRoutePair.values()].sort(compareRouteOptions);
}

/**
 * Create an annotated immutable copy of a RouteOption for comparison slots.
 * @param {object} option
 * @param {object} meta
 * @returns {Readonly<object>}
 */
function annotateOption(option, meta) {
  return Object.freeze({
    ...option,
    badges: Object.freeze(meta.badges),
    isCheapest: Boolean(meta.isCheapest),
    isDirect: Boolean(meta.isDirect),
    isAlternative: Boolean(meta.isAlternative),
    slotRole: meta.slotRole,
  });
}

/**
 * Pick a distinct alternative option preferring AC, direct options over same-or-higher-fare
 * transfers, or a genuinely different transfer hub/kind.
 * @param {object[]} allSorted
 * @param {Set<string>} usedIds
 * @param {object[]} chosenSoFar
 * @returns {object | null}
 */
function pickAlternative(allSorted, usedIds, chosenSoFar) {
  const unused = allSorted.filter((option) => !usedIds.has(option.id));
  if (unused.length === 0) return null;

  const hasAcShown = chosenSoFar.some((o) => o.busTypes.includes('AC'));
  if (!hasAcShown) {
    const acCandidate = unused.find((o) => o.busTypes.includes('AC'));
    if (acCandidate) return acCandidate;
  }

  const shownDirects = chosenSoFar.filter((o) => o.kind === 'direct');
  const bestShownDirectFare =
    shownDirects.length > 0
      ? Math.min(...shownDirects.map((o) => o.totalEffectiveFare))
      : null;

  const unusedDirect = unused.find((o) => o.kind === 'direct');
  const cheaperTransfer =
    bestShownDirectFare !== null
      ? unused.find(
          (o) => o.kind === 'transfer' && o.totalEffectiveFare < bestShownDirectFare,
        )
      : null;

  if (cheaperTransfer) return cheaperTransfer;
  if (unusedDirect) return unusedDirect;

  const shownKinds = new Set(chosenSoFar.map((o) => o.kind));
  const diffKindCandidate = unused.find((o) => !shownKinds.has(o.kind));
  if (diffKindCandidate) return diffKindCandidate;

  const shownTransferHubs = new Set(
    chosenSoFar.map((o) => o.transferStopId).filter(Boolean),
  );
  const diffHubCandidate = unused.find(
    (o) => o.transferStopId && !shownTransferHubs.has(o.transferStopId),
  );
  if (diffHubCandidate) return diffHubCandidate;

  return unused[0];
}

/**
 * Build comparison slots (cheapest, direct, alternative) with zero duplicate cards.
 * @param {object[]} directSorted
 * @param {object[]} allSorted
 * @returns {{ comparison: { cheapest: object | null, direct: object | null, alternative: object | null }, annotatedAll: readonly object[] }}
 */
function buildComparisonSlots(directSorted, allSorted) {
  if (allSorted.length === 0) {
    return {
      comparison: Object.freeze({
        cheapest: null,
        direct: null,
        alternative: null,
      }),
      annotatedAll: Object.freeze([]),
    };
  }

  const annotations = new Map();
  const usedIds = new Set();

  const rawCheapest = allSorted[0];
  usedIds.add(rawCheapest.id);

  let cheapestSlot;
  let directSlot = null;

  if (rawCheapest.kind === 'direct') {
    cheapestSlot = annotateOption(rawCheapest, {
      badges: ['Direct & Cheapest'],
      isCheapest: true,
      isDirect: true,
      isAlternative: false,
      slotRole: 'cheapest-direct',
    });

    const nextDirect = directSorted.find((o) => !usedIds.has(o.id)) ?? null;
    if (nextDirect) {
      usedIds.add(nextDirect.id);
      const badge = nextDirect.busTypes.includes('AC')
        ? 'AC option'
        : 'Direct alternative';
      directSlot = annotateOption(nextDirect, {
        badges: [badge],
        isCheapest: false,
        isDirect: true,
        isAlternative: true,
        slotRole: 'direct-alt',
      });
    } else {
      const nextAny = allSorted.find((o) => !usedIds.has(o.id)) ?? null;
      if (nextAny) {
        usedIds.add(nextAny.id);
        const badge = nextAny.busTypes.includes('AC')
          ? 'AC option'
          : nextAny.kind === 'transfer'
            ? '1 transfer'
            : 'Alternative';
        directSlot = annotateOption(nextAny, {
          badges: [badge],
          isCheapest: false,
          isDirect: nextAny.kind === 'direct',
          isAlternative: true,
          slotRole: 'alternative',
        });
      }
    }
  } else {
    cheapestSlot = annotateOption(rawCheapest, {
      badges: ['Cheapest'],
      isCheapest: true,
      isDirect: false,
      isAlternative: false,
      slotRole: 'cheapest',
    });

    const bestDirect = directSorted.find((o) => !usedIds.has(o.id)) ?? null;
    if (bestDirect) {
      usedIds.add(bestDirect.id);
      directSlot = annotateOption(bestDirect, {
        badges: ['Direct'],
        isCheapest: false,
        isDirect: true,
        isAlternative: false,
        slotRole: 'direct',
      });
    }
  }

  annotations.set(cheapestSlot.id, cheapestSlot);
  if (directSlot) annotations.set(directSlot.id, directSlot);

  const chosenSoFar = directSlot ? [cheapestSlot, directSlot] : [cheapestSlot];
  const rawAlternative = pickAlternative(allSorted, usedIds, chosenSoFar);
  let alternativeSlot = null;

  if (rawAlternative) {
    const isAc = rawAlternative.busTypes.includes('AC');
    const badge = isAc
      ? 'AC option'
      : rawAlternative.kind === 'transfer'
        ? '1 transfer'
        : 'Alternative';
    alternativeSlot = annotateOption(rawAlternative, {
      badges: [badge],
      isCheapest: false,
      isDirect: rawAlternative.kind === 'direct',
      isAlternative: true,
      slotRole: 'alternative',
    });
    annotations.set(alternativeSlot.id, alternativeSlot);
  }

  const annotatedAll = Object.freeze(
    allSorted.map((option) => annotations.get(option.id) ?? option),
  );

  return {
    comparison: Object.freeze({
      cheapest: cheapestSlot,
      direct: directSlot,
      alternative: alternativeSlot,
    }),
    annotatedAll,
  };
}

/**
 * Create an empty search response with a given status.
 * @param {'same-stop' | 'no-route'} status
 * @returns {Readonly<object>}
 */
function emptyResult(status) {
  return Object.freeze({
    status,
    direct: Object.freeze([]),
    transfers: Object.freeze([]),
    comparison: Object.freeze({
      cheapest: null,
      direct: null,
      alternative: null,
    }),
    all: Object.freeze([]),
  });
}

/**
 * Find direct and 1-transfer bus route options between two stops.
 *
 * @param {string} startId Origin stop ID.
 * @param {string} destId Destination stop ID.
 * @param {Map<string, object> | Record<string, object>} stopsById Stop lookup dictionary.
 * @param {readonly object[]} routes Route catalog array.
 * @param {object} [farePolicy=DEFAULT_FARE_POLICY] BRTA baseline policy.
 * @param {{
 *   studentPass?: boolean,
 *   studentRoundMode?: 'nearest5' | 'exact1',
 *   busTypeFilter?: 'all' | 'Local/Sitting' | 'AC'
 * }} [options={}] Query options.
 * @returns {Readonly<{
 *   status: 'ok' | 'same-stop' | 'no-route',
 *   direct: readonly object[],
 *   transfers: readonly object[],
 *   comparison: Readonly<{ cheapest: object | null, direct: object | null, alternative: object | null }>,
 *   all: readonly object[]
 * }>}
 */
export function findRoutes(
  startId,
  destId,
  stopsById,
  routes,
  farePolicy = DEFAULT_FARE_POLICY,
  options = {},
) {
  if (!startId || !destId || !Array.isArray(routes)) {
    return emptyResult('no-route');
  }

  const startStop = getStop(stopsById, startId);
  const destStop = getStop(stopsById, destId);
  if (!startStop || !destStop) {
    return emptyResult('no-route');
  }
  if (startId === destId) {
    return emptyResult('same-stop');
  }

  const studentPass = Boolean(options?.studentPass);
  const studentRoundMode = normalizeStudentRoundMode(options?.studentRoundMode);
  const busTypeFilter = normalizeBusTypeFilter(options?.busTypeFilter);
  const policy = { ...DEFAULT_FARE_POLICY, ...(farePolicy || {}) };

  const activeRoutes = routes.filter(
    (route) => route && route.active !== false && route.withinDhaka !== false,
  );
  const eligibleRoutes =
    busTypeFilter === 'all'
      ? activeRoutes
      : activeRoutes.filter((route) => route.busType === busTypeFilter);

  if (eligibleRoutes.length === 0) {
    return emptyResult('no-route');
  }

  const baselineKm = Math.max(
    MIN_BASELINE_DISTANCE_KM,
    computeHaversineKm(startStop, destStop) * ROAD_TORTUOSITY_FACTOR,
  );
  const maxAllowedKm = Math.max(
    baselineKm * DETOUR_MULTIPLIER,
    baselineKm + DETOUR_BUFFER_KM,
  );

  const stopToRoutes = buildStopIndex(eligibleRoutes);
  const direct = findDirectOptions(
    startId,
    destId,
    stopToRoutes,
    policy,
    studentPass,
    studentRoundMode,
  );
  const transfers = findTransferOptions(
    startId,
    destId,
    stopToRoutes,
    maxAllowedKm,
    direct,
    policy,
    studentPass,
    studentRoundMode,
  );

  const allSorted = [...direct, ...transfers].sort(compareRouteOptions);
  if (allSorted.length === 0) {
    return emptyResult('no-route');
  }

  const { comparison, annotatedAll } = buildComparisonSlots(direct, allSorted);
  const annotatedById = new Map(annotatedAll.map((option) => [option.id, option]));

  return Object.freeze({
    status: 'ok',
    direct: Object.freeze(direct.map((o) => annotatedById.get(o.id) ?? o)),
    transfers: Object.freeze(transfers.map((o) => annotatedById.get(o.id) ?? o)),
    comparison,
    all: annotatedAll,
  });
}
