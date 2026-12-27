import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const STOPS_PATH = join(__dirname, 'stops.json');
const ROUTES_PATH = join(__dirname, 'routes.json');

const DHAKA_BOUNDS = {
  minLat: 23.68,
  maxLat: 23.90,
  minLng: 90.30,
  maxLng: 90.52,
};

const KEBAB_SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const VALID_BUS_TYPES = new Set(['Local/Sitting', 'AC']);
const EXPECTED_ROUTE_IDS = [
  'achim-paribahan',
  'ajmeri-glory',
  'alif-local',
  'ayat-local',
  'boishakhi-local',
  'balaka-local',
  'basumati-local',
  'bhuiyan-paribahan',
  'bihongo-local',
  'bikolpo-auto-service',
  'brtc-local',
  'dishari-local',
  'green-dhaka-ac',
  'itihash-local',
  'labbaik-local',
  'malancha-local',
  'midline-local',
  'mirpur-super-link',
  'mohona-local',
  'nur-e-makka',
  'poristhan-local',
  'projapoti-local',
  'raida-enterprise',
  'rajanigandha-local',
  'rajdhani-super',
  'savar-paribahan',
];

const errors = [];
const warnings = [];

function fail(msg) {
  errors.push(msg);
}

function warn(msg) {
  warnings.push(msg);
}

function isNonEmptyString(val) {
  return typeof val === 'string' && val.trim().length > 0;
}

function isFiniteNumber(val) {
  return typeof val === 'number' && Number.isFinite(val);
}

function haversineKm(a, b) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const s1 = Math.sin(dLat / 2);
  const s2 = Math.sin(dLng / 2);
  const h = s1 * s1 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * s2 * s2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

function loadJson(path, label) {
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch (err) {
    fail(`${label}: failed to read/parse JSON (${err.message})`);
    return null;
  }
}

function inDhakaBounds(lat, lng) {
  return (
    isFiniteNumber(lat) &&
    isFiniteNumber(lng) &&
    lat >= DHAKA_BOUNDS.minLat &&
    lat <= DHAKA_BOUNDS.maxLat &&
    lng >= DHAKA_BOUNDS.minLng &&
    lng <= DHAKA_BOUNDS.maxLng
  );
}

function validateStops(stopsDoc) {
  const stopMap = new Map();

  if (!stopsDoc || typeof stopsDoc !== 'object' || Array.isArray(stopsDoc)) {
    fail('stops.json: root must be an object');
    return stopMap;
  }

  for (const field of ['version', 'updatedAt', 'city']) {
    if (!isNonEmptyString(stopsDoc[field])) {
      fail(`stops.json: missing or invalid top-level "${field}"`);
    }
  }

  const center = stopsDoc.defaultCenter;
  if (!center || typeof center !== 'object') {
    fail('stops.json: missing or invalid "defaultCenter"');
  } else {
    if (!inDhakaBounds(center.lat, center.lng)) {
      fail('stops.json: defaultCenter lat/lng outside Dhaka bounds');
    }
    if (!isFiniteNumber(center.zoom) || center.zoom < 1 || center.zoom > 20) {
      fail('stops.json: defaultCenter.zoom must be between 1 and 20');
    }
  }

  if (!Array.isArray(stopsDoc.stops) || stopsDoc.stops.length === 0) {
    fail('stops.json: "stops" must be a non-empty array');
    return stopMap;
  }

  stopsDoc.stops.forEach((stop, idx) => {
    const prefix = `stops[${idx}]`;
    if (!stop || typeof stop !== 'object') {
      fail(`${prefix}: must be an object`);
      return;
    }

    if (!isNonEmptyString(stop.id) || !KEBAB_SLUG_RE.test(stop.id)) {
      fail(`${prefix}: invalid kebab-case id "${stop.id}"`);
    } else if (stopMap.has(stop.id)) {
      fail(`${prefix}: duplicate stop id "${stop.id}"`);
    } else {
      stopMap.set(stop.id, stop);
    }

    for (const field of ['nameEn', 'nameBn', 'area']) {
      if (!isNonEmptyString(stop[field])) {
        fail(`${prefix} (${stop.id}): missing or empty "${field}"`);
      }
    }

    if (!inDhakaBounds(stop.lat, stop.lng)) {
      fail(`${prefix} (${stop.id}): lat/lng (${stop.lat}, ${stop.lng}) outside Dhaka bounds [${DHAKA_BOUNDS.minLat}..${DHAKA_BOUNDS.maxLat}, ${DHAKA_BOUNDS.minLng}..${DHAKA_BOUNDS.maxLng}]`);
    }

    if (typeof stop.isMajorHub !== 'boolean') {
      fail(`${prefix} (${stop.id}): "isMajorHub" must be boolean`);
    }

    if (!Array.isArray(stop.aliases) || stop.aliases.length === 0) {
      fail(`${prefix} (${stop.id}): "aliases" must be a non-empty string array`);
    } else {
      const seenAlias = new Set();
      stop.aliases.forEach((alias, aIdx) => {
        if (!isNonEmptyString(alias)) {
          fail(`${prefix} (${stop.id}): aliases[${aIdx}] must be a non-empty string`);
        } else {
          const norm = alias.trim().toLowerCase();
          if (seenAlias.has(norm)) {
            warn(`${prefix} (${stop.id}): duplicate alias "${alias}"`);
          }
          seenAlias.add(norm);
        }
      });
    }
  });

  return stopMap;
}

function validateRoutes(routesDoc, stopMap) {
  const routeIds = new Set();
  const usedStops = new Set();
  let acCount = 0;
  let localCount = 0;

  if (!routesDoc || typeof routesDoc !== 'object' || Array.isArray(routesDoc)) {
    fail('routes.json: root must be an object');
    return { routeIds, usedStops, acCount, localCount };
  }

  for (const field of ['version', 'updatedAt']) {
    if (!isNonEmptyString(routesDoc[field])) {
      fail(`routes.json: missing or invalid top-level "${field}"`);
    }
  }

  const fp = routesDoc.farePolicy;
  if (!fp || typeof fp !== 'object') {
    fail('routes.json: missing or invalid "farePolicy"');
  } else {
    if (!isNonEmptyString(fp.sourceNote)) {
      fail('routes.json: farePolicy.sourceNote must be a non-empty string');
    }
    for (const numField of ['brtaPerKmLocal', 'minRegularLocal', 'minStudentLocal', 'studentDiscountRatio', 'roundUpStepBdt']) {
      if (!isFiniteNumber(fp[numField]) || fp[numField] <= 0) {
        fail(`routes.json: farePolicy.${numField} must be a positive number`);
      }
    }
    if (fp.studentDiscountRatio >= 1) {
      fail('routes.json: farePolicy.studentDiscountRatio must be < 1');
    }
    if (typeof fp.studentRoundUpDefault !== 'boolean') {
      fail('routes.json: farePolicy.studentRoundUpDefault must be boolean');
    }
  }

  if (!Array.isArray(routesDoc.routes) || routesDoc.routes.length === 0) {
    fail('routes.json: "routes" must be a non-empty array');
    return { routeIds, usedStops, acCount, localCount };
  }

  routesDoc.routes.forEach((route, rIdx) => {
    const prefix = `routes[${rIdx}]`;
    if (!route || typeof route !== 'object') {
      fail(`${prefix}: must be an object`);
      return;
    }

    if (!isNonEmptyString(route.id) || !KEBAB_SLUG_RE.test(route.id)) {
      fail(`${prefix}: invalid kebab-case id "${route.id}"`);
    } else if (routeIds.has(route.id)) {
      fail(`${prefix}: duplicate route id "${route.id}"`);
    } else {
      routeIds.add(route.id);
    }

    const rLabel = `${prefix} (${route.id})`;

    for (const field of ['nameEn', 'nameBn']) {
      if (!isNonEmptyString(route[field])) {
        fail(`${rLabel}: missing or empty "${field}"`);
      }
    }

    if (!VALID_BUS_TYPES.has(route.busType)) {
      fail(`${rLabel}: invalid busType "${route.busType}"`);
    } else if (route.busType === 'AC') {
      acCount += 1;
      if (route.studentPassEligible !== false) {
        fail(`${rLabel}: AC route must have studentPassEligible: false`);
      }
      if (route.minStudentFare !== null) {
        fail(`${rLabel}: AC route must have minStudentFare: null`);
      }
    } else {
      localCount += 1;
      if (route.studentPassEligible !== true) {
        fail(`${rLabel}: Local/Sitting route must have studentPassEligible: true`);
      }
      if (!isFiniteNumber(route.minStudentFare) || route.minStudentFare !== 10) {
        fail(`${rLabel}: Local/Sitting route must have minStudentFare: 10`);
      }
      if (!isFiniteNumber(route.minRegularFare) || route.minRegularFare !== 10) {
        fail(`${rLabel}: Local/Sitting route must have minRegularFare: 10`);
      }
    }

    if (typeof route.bidirectional !== 'boolean') {
      fail(`${rLabel}: "bidirectional" must be boolean`);
    }

    if (!isFiniteNumber(route.minRegularFare) || route.minRegularFare <= 0) {
      fail(`${rLabel}: "minRegularFare" must be a positive number`);
    }

    if (!isFiniteNumber(route.avgFrequencyMin) || route.avgFrequencyMin <= 0) {
      fail(`${rLabel}: "avgFrequencyMin" must be a positive number`);
    }

    for (const optField of ['notesEn', 'notesBn']) {
      if (route[optField] !== undefined && !isNonEmptyString(route[optField])) {
        fail(`${rLabel}: optional "${optField}" must be a non-empty string if present`);
      }
    }

    if (!Array.isArray(route.stops) || route.stops.length < 3) {
      fail(`${rLabel}: "stops" must be an array with at least 3 stops`);
      return;
    }

    const routeStopIds = new Set();
    let prevKm = -1;
    let prevFare = -1;
    let prevStopObj = null;

    route.stops.forEach((entry, sIdx) => {
      const sLabel = `${rLabel}.stops[${sIdx}]`;
      if (!entry || typeof entry !== 'object') {
        fail(`${sLabel}: must be an object`);
        return;
      }

      if (!isNonEmptyString(entry.stopId)) {
        fail(`${sLabel}: missing stopId`);
        return;
      }

      if (!stopMap.has(entry.stopId)) {
        fail(`${sLabel}: unknown stopId "${entry.stopId}" (not in stops.json)`);
      } else {
        usedStops.add(entry.stopId);
      }

      if (routeStopIds.has(entry.stopId)) {
        fail(`${sLabel}: duplicate stopId "${entry.stopId}" within route`);
      }
      routeStopIds.add(entry.stopId);

      if (!isFiniteNumber(entry.kmFromStart) || entry.kmFromStart < 0) {
        fail(`${sLabel}: kmFromStart must be a non-negative number`);
      } else if (sIdx === 0 && entry.kmFromStart !== 0) {
        fail(`${sLabel}: kmFromStart at index 0 must be 0 (got ${entry.kmFromStart})`);
      } else if (sIdx > 0 && entry.kmFromStart <= prevKm) {
        fail(`${sLabel}: kmFromStart must strictly increase (${entry.kmFromStart} <= ${prevKm})`);
      }

      if (!isFiniteNumber(entry.fareFromStart) || entry.fareFromStart < 0) {
        fail(`${sLabel}: fareFromStart must be a non-negative number`);
      } else if (sIdx === 0 && entry.fareFromStart !== 0) {
        fail(`${sLabel}: fareFromStart at index 0 must be 0 (got ${entry.fareFromStart})`);
      } else if (sIdx > 0 && entry.fareFromStart < prevFare) {
        fail(`${sLabel}: fareFromStart must be non-decreasing (${entry.fareFromStart} < ${prevFare})`);
      }

      const currStopObj = stopMap.get(entry.stopId) || null;
      if (sIdx > 0 && prevStopObj && currStopObj && isFiniteNumber(entry.kmFromStart)) {
        const segKm = entry.kmFromStart - prevKm;
        const straightKm = haversineKm(prevStopObj, currStopObj);
        if (segKm < straightKm * 0.95) {
          fail(`${sLabel}: segment distance ${segKm.toFixed(2)} km is shorter than straight-line ${straightKm.toFixed(2)} km (${prevStopObj.id} -> ${currStopObj.id})`);
        }
      }

      prevKm = entry.kmFromStart;
      prevFare = entry.fareFromStart;
      prevStopObj = currStopObj;
    });

    if (route.fareOverrides !== undefined) {
      if (!route.fareOverrides || typeof route.fareOverrides !== 'object' || Array.isArray(route.fareOverrides)) {
        fail(`${rLabel}: "fareOverrides" must be a plain object if present`);
      } else {
        for (const [key, fare] of Object.entries(route.fareOverrides)) {
          const parts = key.split('->');
          if (parts.length !== 2 || !parts[0] || !parts[1] || parts[0] === parts[1]) {
            fail(`${rLabel}: invalid fareOverrides key "${key}" (expected "fromStopId->toStopId")`);
            continue;
          }
          const [fromId, toId] = parts;
          if (!routeStopIds.has(fromId) || !routeStopIds.has(toId)) {
            fail(`${rLabel}: fareOverrides key "${key}" references stop(s) not on this route`);
          }
          if (!isFiniteNumber(fare) || fare < route.minRegularFare) {
            fail(`${rLabel}: fareOverrides["${key}"] = ${fare} must be a number >= minRegularFare (${route.minRegularFare})`);
          }
        }
      }
    }
  });

  for (const expectedId of EXPECTED_ROUTE_IDS) {
    if (!routeIds.has(expectedId)) {
      fail(`routes.json: missing expected route "${expectedId}"`);
    }
  }

  for (const stopId of stopMap.keys()) {
    if (!usedStops.has(stopId)) {
      fail(`stops.json: orphan stop "${stopId}" is not served by any route`);
    }
  }

  return { routeIds, usedStops, acCount, localCount };
}

const stopsDoc = loadJson(STOPS_PATH, 'stops.json');
const routesDoc = loadJson(ROUTES_PATH, 'routes.json');

const stopMap = validateStops(stopsDoc);
const stats = validateRoutes(routesDoc, stopMap);

const hubCount = Array.from(stopMap.values()).filter((s) => s.isMajorHub).length;

console.log('Dhaka Bus Data Validation');
console.log('-------------------------');
console.log(`Stops:  ${stopMap.size} (${hubCount} major hubs, ${stats.usedStops.size} reachable)`);
console.log(`Routes: ${stats.routeIds.size} (${stats.localCount} Local/Sitting, ${stats.acCount} AC)`);
console.log(`Warnings: ${warnings.length}`);
console.log(`Errors:   ${errors.length}`);

if (warnings.length > 0) {
  console.log('\nWarnings:');
  warnings.forEach((w) => console.log(`  - ${w}`));
}

if (errors.length > 0) {
  console.error('\nErrors:');
  errors.forEach((e) => console.error(`  - ${e}`));
  process.exit(1);
}

console.log('\nResult: PASS (0 errors)');
