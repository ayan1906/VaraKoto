/**
 * Plain-text Messenger/WhatsApp share summary formatter (BN, EN, or Both).
 * Zero DOM, Leaflet, or window dependencies.
 */

import { SUMMARY_LANGUAGES } from './constants.js';

const DIVIDER = '----------------------------------------';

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
 * Normalize summary language option.
 * @param {string | undefined} lang
 * @returns {'both' | 'bn' | 'en'}
 */
function normalizeLang(lang) {
  if (typeof lang === 'string' && SUMMARY_LANGUAGES.includes(lang)) {
    return /** @type {'both' | 'bn' | 'en'} */ (lang);
  }
  return 'both';
}

/**
 * Format a bilingual entity name according to selected language.
 * @param {string} nameEn
 * @param {string} nameBn
 * @param {'both' | 'bn' | 'en'} lang
 * @returns {string}
 */
function formatName(nameEn, nameBn, lang) {
  if (lang === 'en') return nameEn || nameBn || '';
  if (lang === 'bn') return nameBn || nameEn || '';
  if (nameEn && nameBn) return `${nameEn} (${nameBn})`;
  return nameEn || nameBn || '';
}

/**
 * Format a bus type label.
 * @param {string} busType
 * @param {'both' | 'bn' | 'en'} lang
 * @returns {string}
 */
function formatBusType(busType, lang) {
  if (lang === 'bn') {
    return busType === 'AC' ? 'এসি' : 'লোকাল/সিটিং';
  }
  return busType || 'Local/Sitting';
}

/**
 * Format stop label by ID using stopsById lookup.
 * @param {Map<string, object> | Record<string, object>} stopsById
 * @param {string} stopId
 * @param {'both' | 'bn' | 'en'} lang
 * @returns {string}
 */
function formatStopLabel(stopsById, stopId, lang) {
  const stop = getStop(stopsById, stopId);
  if (!stop) return stopId;
  return formatName(stop.nameEn, stop.nameBn, lang);
}

/**
 * Format header line for the selected language.
 * @param {'both' | 'bn' | 'en'} lang
 * @returns {string}
 */
function formatHeader(lang) {
  if (lang === 'en') return 'Dhaka Bus Fare Summary';
  if (lang === 'bn') return 'ঢাকা বাস ভাড়া হিসাব';
  return 'Dhaka Bus Fare Summary | ঢাকা বাস ভাড়া হিসাব';
}

/**
 * Format route option & leg detail lines.
 * @param {object} routeOption
 * @param {Map<string, object> | Record<string, object>} stopsById
 * @param {'both' | 'bn' | 'en'} lang
 * @returns {string[]}
 */
function formatOptionLines(routeOption, stopsById, lang) {
  const legs = routeOption.legs || [];
  const lines = [];

  if (routeOption.kind === 'transfer' && legs.length > 1) {
    const hubLabel = formatStopLabel(stopsById, routeOption.transferStopId, lang);
    if (lang === 'bn') {
      lines.push(`বিকল্প: ১টি ট্রান্সফার (${hubLabel})`);
    } else {
      lines.push(`Option: 1 Transfer at ${hubLabel}`);
    }

    legs.forEach((leg, idx) => {
      const busName = formatName(leg.route.nameEn, leg.route.nameBn, lang);
      const busType = formatBusType(leg.route.busType, lang);
      const fromLabel = formatStopLabel(stopsById, leg.fromStopId, lang);
      const toLabel = formatStopLabel(stopsById, leg.toStopId, lang);
      const prefix = lang === 'bn' ? `ধাপ ${idx + 1}` : `Leg ${idx + 1}`;
      lines.push(
        `${prefix}: ${busName} [${busType}] · ${fromLabel} → ${toLabel} (৳${leg.regularFare})`,
      );
    });
  } else if (legs.length === 1) {
    const leg = legs[0];
    const busName = formatName(leg.route.nameEn, leg.route.nameBn, lang);
    const busType = formatBusType(leg.route.busType, lang);
    if (lang === 'bn') {
      lines.push(`বিকল্প: সরাসরি · ${busName} [${busType}]`);
    } else {
      lines.push(`Option: Direct · ${busName} [${busType}]`);
    }
  }

  const distStr = `${routeOption.totalKm} km`;
  if (lang === 'bn') {
    lines.push(`দূরত্ব: ${distStr} | ${routeOption.stopCount} স্টপ`);
  } else {
    const stopWord = routeOption.stopCount === 1 ? 'stop' : 'stops';
    lines.push(`Distance: ${distStr} | ${routeOption.stopCount} ${stopWord}`);
  }

  return lines;
}

/**
 * Format passenger breakdown lines (regular and student groups).
 * @param {object} splitResult
 * @param {'both' | 'bn' | 'en'} lang
 * @returns {string[]}
 */
function formatBreakdownLines(splitResult, lang) {
  const lines = [];
  const passengers = splitResult.passengers || [];
  const regularPassengers = passengers.filter((p) => p.type === 'regular');
  const studentPassengers = passengers.filter((p) => p.type === 'student');

  if (lang === 'bn') {
    lines.push(`গ্রুপ ভাড়া ভাগ (${splitResult.totalPeople} জন):`);
  } else {
    const peopleWord = splitResult.totalPeople === 1 ? 'person' : 'people';
    lines.push(`Group Split (${splitResult.totalPeople} ${peopleWord}):`);
  }

  if (regularPassengers.length > 0) {
    const each = regularPassengers[0].exactFare;
    const subtotal = regularPassengers.reduce((s, p) => s + p.exactFare, 0);
    if (lang === 'bn') {
      lines.push(`• সাধারণ x${regularPassengers.length}: জনপ্রতি ৳${each} (মোট ৳${subtotal})`);
    } else {
      lines.push(
        `• Regular x${regularPassengers.length}: ৳${each} each (subtotal ৳${subtotal})`,
      );
    }
  }

  if (studentPassengers.length > 0) {
    const each = studentPassengers[0].exactFare;
    const subtotal = studentPassengers.reduce((s, p) => s + p.exactFare, 0);
    if (lang === 'bn') {
      lines.push(
        `• স্টুডেন্ট হাফ পাস x${studentPassengers.length}: জনপ্রতি ৳${each} (মোট ৳${subtotal})`,
      );
    } else {
      lines.push(
        `• Student Half Pass x${studentPassengers.length}: ৳${each} each (subtotal ৳${subtotal})`,
      );
    }
  }

  if (lang === 'bn') {
    lines.push(`মোট ভাড়া: ৳${splitResult.totalExact}`);
    if (splitResult.roundUpToFive) {
      const surplus = splitResult.totalRoundingSurplus;
      lines.push(
        `রাউন্ড আপ (৳5 ধাপ): চালু (মোট ৳${splitResult.totalCollected}, +৳${surplus} অতিরিক্ত)`,
      );
    } else {
      lines.push('রাউন্ড আপ (৳5 ধাপ): বন্ধ');
    }
  } else {
    lines.push(`Exact Total: ৳${splitResult.totalExact}`);
    if (splitResult.roundUpToFive) {
      const surplus = splitResult.totalRoundingSurplus;
      lines.push(
        `Rounded (৳5 step): On (৳${splitResult.totalCollected}, +৳${surplus} extra)`,
      );
    } else {
      lines.push('Rounded (৳5 step): Off');
    }
  }

  return lines;
}

/**
 * Format payer and settlement lines.
 * @param {object} splitResult
 * @param {'both' | 'bn' | 'en'} lang
 * @returns {string[]}
 */
function formatSettlementLines(splitResult, lang) {
  const lines = [];
  const totalForPayer = splitResult.roundUpToFive
    ? splitResult.totalCollected
    : splitResult.totalExact;

  if (splitResult.paidById === 'pool') {
    if (lang === 'bn') {
      lines.push('পরিশোধ: আলাদাভাবে সবাই নিজের ভাড়া দেবেন');
    } else {
      lines.push('Paid by: Pool (each pays individually)');
    }
    return lines;
  }

  if (lang === 'bn') {
    lines.push(`মোট দিয়েছেন: ${splitResult.payerLabel} (৳${totalForPayer})`);
  } else if (lang === 'en') {
    lines.push(`Paid by: ${splitResult.payerLabel} (total paid: ৳${totalForPayer})`);
  } else {
    lines.push(
      `Paid by: ${splitResult.payerLabel} (মোট দিয়েছেন: ৳${totalForPayer})`,
    );
  }

  const settlements = splitResult.settlements || [];
  if (settlements.length > 0) {
    if (lang === 'bn') {
      lines.push('কে কাকে দেবেন:');
    } else if (lang === 'en') {
      lines.push('Settlement:');
    } else {
      lines.push('Settlement (কে কাকে দেবেন):');
    }

    for (const item of settlements) {
      lines.push(`• ${item.fromLabel} → ${item.toLabel}: ৳${item.amount}`);
    }
  }

  return lines;
}

/**
 * Build a clean plain-text Messenger/WhatsApp summary for a route and group split.
 *
 * @param {object} routeOption Selected RouteOption from findRoutes.
 * @param {Map<string, object> | Record<string, object>} stopsById Stop lookup dictionary.
 * @param {object} splitResult Output from computeGroupSplit.
 * @param {{ lang?: 'both' | 'bn' | 'en' }} [options={}] Formatting options.
 * @returns {string}
 */
export function formatShareSummary(
  routeOption,
  stopsById,
  splitResult,
  options = {},
) {
  if (
    !routeOption ||
    !Array.isArray(routeOption.legs) ||
    routeOption.legs.length === 0
  ) {
    return '';
  }

  const lang = normalizeLang(options?.lang);
  const firstLeg = routeOption.legs[0];
  const lastLeg = routeOption.legs[routeOption.legs.length - 1];
  const startLabel = formatStopLabel(stopsById, firstLeg.fromStopId, lang);
  const destLabel = formatStopLabel(stopsById, lastLeg.toStopId, lang);

  const lines = [formatHeader(lang), DIVIDER];

  if (lang === 'bn') {
    lines.push(`রুট: ${startLabel} → ${destLabel}`);
  } else {
    lines.push(`Route: ${startLabel} → ${destLabel}`);
  }

  lines.push(...formatOptionLines(routeOption, stopsById, lang));

  if (splitResult && splitResult.totalPeople > 0) {
    lines.push('');
    lines.push(...formatBreakdownLines(splitResult, lang));
    lines.push('');
    lines.push(...formatSettlementLines(splitResult, lang));
  }

  const hasStudents =
    splitResult && Array.isArray(splitResult.passengers)
      ? splitResult.passengers.some((p) => p.type === 'student')
      : false;

  lines.push('');
  if (hasStudents && routeOption.hasIneligibleAcLeg) {
    if (lang === 'bn') {
      lines.push('এসি বাসে স্টুডেন্ট হাফ পাস প্রযোজ্য নয়।');
    } else {
      lines.push('Student half pass not accepted on AC.');
    }
  }

  if (lang === 'bn') {
    lines.push('বিঃদ্রঃ আনুমানিক BRTA-ভিত্তিক ভাড়া; কনডাক্টরের সাথে যাচাই করুন।');
  } else {
    lines.push('Note: Estimated BRTA-based fare; verify with conductor.');
  }

  return lines.join('\n');
}
