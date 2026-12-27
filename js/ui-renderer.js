/**
 * Pure DOM renderers for Dhaka Bus Fare (ঢাকা বাস ভাড়া).
 * Strict Anek Bangla >= 14px typography, zero unsanitized innerHTML,
 * zero invented travel times.
 *
 * Includes:
 * - Empty state with prominent "Use my nearest stop" button
 * - Saved (bookmarked) routes section & Recent routes section
 * - Hero fare card (large Green/Orange per-person fare + bookmark toggle + pop on change)
 * - Route comparison cards (with clear per-leg fares on break-journeys)
 * - Stop-by-stop vertical timeline highlighting Transfer Hub in Orange
 * - Group Split receipt card with inline friend rename, Paid by, Round-up ৳5, BN|EN|Both
 */

import { MAX_PASSENGERS_PER_TYPE } from './constants.js';

/**
 * Safely invoke Lucide icon hydration if the CDN loaded.
 */
export function refreshIcons() {
  if (typeof window !== 'undefined' && window.lucide && typeof window.lucide.createIcons === 'function') {
    window.lucide.createIcons({
      attrs: { 'stroke-width': '1.75' },
    });
  }
}

/**
 * Format BDT amount consistently with tabular numerals.
 * @param {number} amount
 * @returns {string}
 */
export function formatBdt(amount) {
  return `৳${Math.round(Number(amount) || 0)}`;
}

/**
 * Format stop count with proper singular/plural grammar.
 * @param {number} count
 * @returns {string}
 */
function formatStopCount(count) {
  const n = Math.max(0, Math.round(Number(count) || 0));
  return `${n} ${n === 1 ? 'stop' : 'stops'}`;
}

/**
 * Create a Lucide placeholder icon element.
 * @param {string} name
 * @param {string} className
 * @returns {HTMLElement}
 */
function createIcon(name, className = 'w-4 h-4') {
  const icon = document.createElement('i');
  icon.setAttribute('data-lucide', name);
  icon.setAttribute('aria-hidden', 'true');
  icon.className = className;
  return icon;
}

/**
 * Compute a deterministic unique key for a RouteOption object.
 * @param {object} option
 * @returns {string}
 */
export function getOptionKey(option) {
  if (!option) return '';
  if (option.id) return option.id;
  const legsKey = (option.legs ?? [])
    .map((leg) => `${leg.route?.id ?? 'r'}:${leg.fromStopId}>${leg.toStopId}`)
    .join('|');
  return `${option.kind}:${legsKey}`;
}

/**
 * Determine whether a RouteOption accepts student half pass on all or any legs.
 * @param {object} option
 * @returns {{ allEligible: boolean, anyIneligible: boolean, hasAcLeg: boolean }}
 */
export function getOptionStudentEligibility(option) {
  const legs = option?.legs ?? [];
  const hasAcLeg = Array.isArray(option?.busTypes)
    ? option.busTypes.includes('AC')
    : legs.some((leg) => leg.route?.busType === 'AC');
  const anyIneligible = typeof option?.hasIneligibleAcLeg === 'boolean'
    ? option.hasIneligibleAcLeg
    : legs.some((leg) => leg.route?.studentPassEligible === false || leg.route?.minStudentFare === null);
  const allEligible = legs.length > 0 && !anyIneligible;
  return { allEligible, anyIneligible, hasAcLeg };
}

/**
 * Build comparison card list ensuring zero duplicates while honoring Cheapest / Direct / Alternative.
 * @param {object} result
 * @returns {Array<{ key: string, option: object, tags: string[] }>}
 */
export function buildComparisonItems(result) {
  if (!result || result.status !== 'ok') return [];

  const cmp = result.comparison ?? {};
  const entries = [];
  const byKey = new Map();

  function addSlot(option, fallbackTag) {
    if (!option) return;
    const key = getOptionKey(option);
    if (byKey.has(key)) return;
    const tags = Array.isArray(option.badges) && option.badges.length > 0
      ? [...option.badges]
      : [fallbackTag];
    const item = { key, option, tags };
    byKey.set(key, item);
    entries.push(item);
  }

  addSlot(cmp.cheapest, 'Cheapest');
  addSlot(cmp.direct, 'Direct');
  addSlot(cmp.alternative, 'Alternative');

  if (entries.length < 3 && Array.isArray(result.all)) {
    for (const option of result.all) {
      if (entries.length >= 3) break;
      addSlot(option, option.kind === 'direct' ? 'Direct' : 'Break-journey');
    }
  }

  return entries;
}

/**
 * Render an inline notice banner.
 */
export function renderNotice(container, { message, tone = 'info', icon = 'info' }) {
  container.textContent = '';
  const box = document.createElement('div');
  box.className = tone === 'warning'
    ? 'inline-notice inline-notice--warning'
    : tone === 'danger'
      ? 'inline-notice inline-notice--danger'
      : 'inline-notice';

  box.appendChild(createIcon(icon, 'w-[18px] h-[18px] shrink-0 mt-0.5'));

  const text = document.createElement('span');
  text.textContent = message;
  box.appendChild(text);

  container.appendChild(box);
  container.hidden = false;
  refreshIcons();
}

/**
 * Render Saved (bookmarked) routes section.
 */
export function renderSavedRoutes(container, savedRoutes, stopsById, { onPickRoute, onRemoveSaved }) {
  container.textContent = '';

  const valid = (savedRoutes ?? []).filter((r) => stopsById.has(r.startId) && stopsById.has(r.destId));
  if (valid.length === 0) {
    container.hidden = true;
    return;
  }

  const header = document.createElement('div');
  header.className = 'flex items-center justify-between gap-2';

  const title = document.createElement('h2');
  title.className = 'text-[14px] font-semibold text-ink';
  title.textContent = 'Saved routes';
  header.appendChild(title);

  const list = document.createElement('div');
  list.className = 'flex flex-wrap gap-2';

  valid.forEach((item) => {
    const start = stopsById.get(item.startId);
    const dest = stopsById.get(item.destId);

    const row = document.createElement('div');
    row.className = 'route-chip-row';

    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'recent-chip recent-chip--inline';
    chip.addEventListener('click', () => onPickRoute(item.startId, item.destId));
    chip.appendChild(createIcon('bookmark', 'w-4 h-4 text-transfer-ink shrink-0'));

    const label = document.createElement('span');
    label.textContent = `${start.nameEn} → ${dest.nameEn}`;
    chip.appendChild(label);

    const removeBtn = document.createElement('button');
    removeBtn.type = 'button';
    removeBtn.className = 'chip-remove-btn';
    removeBtn.setAttribute('aria-label', `Remove saved route ${start.nameEn} to ${dest.nameEn}`);
    removeBtn.appendChild(createIcon('x', 'w-4 h-4'));
    removeBtn.addEventListener('click', () => onRemoveSaved(item.startId, item.destId));

    row.appendChild(chip);
    row.appendChild(removeBtn);
    list.appendChild(row);
  });

  container.appendChild(header);
  container.appendChild(list);
  container.hidden = false;
  refreshIcons();
}

/**
 * Render recent searches strip.
 */
export function renderRecents(container, recents, stopsById, { onPickRecent, onClearRecents }) {
  container.textContent = '';

  const valid = (recents ?? []).filter((r) => stopsById.has(r.startId) && stopsById.has(r.destId));
  if (valid.length === 0) {
    container.hidden = true;
    return;
  }

  const header = document.createElement('div');
  header.className = 'flex items-center justify-between gap-2';

  const title = document.createElement('h2');
  title.className = 'text-[14px] font-semibold text-ink';
  title.textContent = 'Recent routes';

  const clearBtn = document.createElement('button');
  clearBtn.type = 'button';
  clearBtn.className = 'clear-recents-btn';
  clearBtn.textContent = 'Clear';
  clearBtn.addEventListener('click', onClearRecents);

  header.appendChild(title);
  header.appendChild(clearBtn);

  const list = document.createElement('div');
  list.className = 'flex flex-wrap gap-2';

  valid.forEach((item) => {
    const start = stopsById.get(item.startId);
    const dest = stopsById.get(item.destId);
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'recent-chip';
    chip.addEventListener('click', () => onPickRecent(item.startId, item.destId));

    const label = document.createElement('span');
    label.textContent = `${start.nameEn} → ${dest.nameEn}`;
    chip.appendChild(label);
    list.appendChild(chip);
  });

  container.appendChild(header);
  container.appendChild(list);
  container.hidden = false;
}

/**
 * Render compact mobile bottom-sheet peek summary headline.
 */
export function renderPeekSummary(container, { selectedOption, studentPass, routeStatus, currentSnap, onToggleDetails }) {
  container.textContent = '';

  const left = document.createElement('div');
  left.className = 'min-w-0 flex-1';

  const headline = document.createElement('div');
  headline.className = 'text-[16px] font-semibold text-ink truncate leading-snug';

  const meta = document.createElement('div');
  meta.className = 'text-[14px] text-ink-secondary truncate tabular-nums';

  if (selectedOption) {
    const isTransfer = selectedOption.kind === 'transfer';
    const routeNames = (selectedOption.legs ?? []).map((l) => l.route?.nameEn).filter(Boolean).join(' + ');
    headline.textContent = `${isTransfer ? 'Break-journey' : 'Direct'} · ${routeNames}`;

    const { anyIneligible } = getOptionStudentEligibility(selectedOption);
    const fare = studentPass ? selectedOption.totalEffectiveFare : selectedOption.totalRegularFare;
    const baseMeta = `${formatBdt(fare)} · ${formatStopCount(selectedOption.stopCount ?? 0)}`;
    meta.textContent = studentPass && anyIneligible
      ? `${baseMeta} · AC full fare`
      : studentPass
        ? `${baseMeta} · Student`
        : baseMeta;
  } else if (routeStatus === 'same-stop') {
    headline.textContent = 'Choose two different stops';
    meta.textContent = 'Start and destination cannot match';
  } else if (routeStatus === 'no-route') {
    headline.textContent = 'No route found';
    meta.textContent = 'Try switching filter to All';
  } else {
    headline.textContent = 'Pick start and destination';
    meta.textContent = 'Search above or tap map';
  }

  left.appendChild(headline);
  left.appendChild(meta);

  const detailsBtn = document.createElement('button');
  detailsBtn.type = 'button';
  detailsBtn.className = 'btn-secondary shrink-0 px-3';
  detailsBtn.textContent = currentSnap === 'peek' ? 'Details' : 'Map';
  detailsBtn.addEventListener('click', onToggleDetails);

  container.appendChild(left);
  container.appendChild(detailsBtn);
}

/**
 * Build the prominent Hero Fare card for the currently selected route.
 */
function createHeroFareCard({
  option,
  studentPass,
  fareChanged,
  isSaved,
  stopsById,
  onToggleSave,
}) {
  const isTransfer = option.kind === 'transfer';
  const { anyIneligible, hasAcLeg } = getOptionStudentEligibility(option);
  const displayFare = studentPass ? option.totalEffectiveFare : option.totalRegularFare;

  const card = document.createElement('div');
  card.className = isTransfer ? 'hero-fare-card hero-fare-card--transfer' : 'hero-fare-card';

  const topRow = document.createElement('div');
  topRow.className = 'flex items-start justify-between gap-3';

  const fareGroup = document.createElement('div');
  fareGroup.className = 'min-w-0';

  const caption = document.createElement('div');
  caption.className = 'text-[14px] text-ink-secondary font-medium';
  caption.textContent = studentPass && !anyIneligible
    ? 'Estimated student fare per person'
    : 'Estimated fare per person';

  const amountRow = document.createElement('div');
  amountRow.className = 'flex items-baseline gap-2 mt-1';

  const amountEl = document.createElement('span');
  amountEl.className = fareChanged ? 'hero-fare-amount fare-pop' : 'hero-fare-amount';
  amountEl.textContent = formatBdt(displayFare);
  amountRow.appendChild(amountEl);

  if (studentPass && !anyIneligible && option.totalStudentFare < option.totalRegularFare) {
    const strike = document.createElement('span');
    strike.className = 'text-[16px] text-ink-muted line-through tabular-nums';
    strike.textContent = formatBdt(option.totalRegularFare);
    amountRow.appendChild(strike);
  }

  fareGroup.appendChild(caption);
  fareGroup.appendChild(amountRow);

  const saveBtn = document.createElement('button');
  saveBtn.type = 'button';
  saveBtn.className = 'bookmark-btn';
  saveBtn.setAttribute('aria-pressed', isSaved ? 'true' : 'false');
  saveBtn.setAttribute('aria-label', isSaved ? 'Remove route from saved' : 'Save this route');
  saveBtn.title = isSaved ? 'Saved route' : 'Save route';
  saveBtn.appendChild(createIcon('bookmark', 'w-5 h-5'));
  saveBtn.addEventListener('click', onToggleSave);

  topRow.appendChild(fareGroup);
  topRow.appendChild(saveBtn);
  card.appendChild(topRow);

  // Badges + route operator summary
  const badgeRow = document.createElement('div');
  badgeRow.className = 'flex flex-wrap items-center gap-2';

  const kindBadge = document.createElement('span');
  kindBadge.className = isTransfer ? 'badge badge--transfer' : 'badge badge--direct';
  kindBadge.appendChild(createIcon(isTransfer ? 'git-branch' : 'arrow-right', 'w-4 h-4'));
  const kindText = document.createElement('span');
  kindText.textContent = isTransfer ? 'Break-journey' : 'Direct bus';
  kindBadge.appendChild(kindText);
  badgeRow.appendChild(kindBadge);

  const typeBadge = document.createElement('span');
  typeBadge.className = 'badge badge--neutral';
  typeBadge.textContent = hasAcLeg ? 'AC' : 'Local/Sitting';
  badgeRow.appendChild(typeBadge);

  const distBadge = document.createElement('span');
  distBadge.className = 'badge badge--neutral tabular-nums';
  distBadge.textContent = `${Number(option.totalKm ?? 0).toFixed(1)} km · ${formatStopCount(option.stopCount ?? 0)}`;
  badgeRow.appendChild(distBadge);

  card.appendChild(badgeRow);

  // Operator & per-leg fare breakdown
  const legsWrap = document.createElement('div');
  legsWrap.className = 'flex flex-col gap-1';

  (option.legs ?? []).forEach((leg, idx) => {
    const line = document.createElement('div');
    line.className = 'flex items-baseline justify-between gap-2 text-[15px] text-ink';

    const name = document.createElement('span');
    name.className = 'font-medium min-w-0';
    const opName = leg.route?.nameBn
      ? `${leg.route.nameEn} (${leg.route.nameBn})`
      : (leg.route?.nameEn ?? 'Bus');
    name.textContent = isTransfer ? `Leg ${idx + 1}: ${opName}` : opName;

    const fare = document.createElement('span');
    fare.className = 'font-semibold tabular-nums shrink-0';
    const legAmt = studentPass ? (leg.effectiveFare ?? leg.studentFare) : leg.regularFare;
    fare.textContent = formatBdt(legAmt);

    line.appendChild(name);
    line.appendChild(fare);
    legsWrap.appendChild(line);
  });

  if (isTransfer && option.transferStopId) {
    const hub = stopsById.get(option.transferStopId);
    const hubNote = document.createElement('div');
    hubNote.className = 'text-[14px] font-medium text-transfer-ink';
    hubNote.textContent = `Change bus at ${hub ? `${hub.nameEn} (${hub.nameBn})` : option.transferStopId}`;
    legsWrap.appendChild(hubNote);
  }

  card.appendChild(legsWrap);

  if (studentPass && anyIneligible) {
    const acNote = document.createElement('div');
    acNote.className = 'text-[14px] text-ink-muted';
    acNote.textContent = 'Student half pass not accepted on AC';
    card.appendChild(acNote);
  }

  return card;
}

/**
 * Render the crisp vertical stop-by-stop timeline for the selected route.
 */
function createStopTimeline(option, stopsById, studentPass) {
  const card = document.createElement('div');
  card.className = 'panel-card';

  const heading = document.createElement('h2');
  heading.className = 'text-[16px] font-semibold text-ink m-0';
  heading.textContent = 'Stop-by-stop route';
  card.appendChild(heading);

  const list = document.createElement('ol');
  list.className = 'stop-timeline';

  const legs = option.legs ?? [];
  const isTransfer = option.kind === 'transfer';

  legs.forEach((leg, legIdx) => {
    const stopIds = Array.isArray(leg.stopIds) ? leg.stopIds : [];
    const legFare = studentPass ? (leg.effectiveFare ?? leg.studentFare) : leg.regularFare;

    if (isTransfer) {
      const banner = document.createElement('li');
      banner.className = 'timeline-leg-banner tabular-nums';
      banner.textContent = `Leg ${legIdx + 1}: ${leg.route?.nameEn ?? 'Bus'} · ${formatBdt(legFare)}`;
      list.appendChild(banner);
    }

    stopIds.forEach((sid, idx) => {
      const stop = stopsById.get(sid);
      const isGlobalStart = legIdx === 0 && idx === 0;
      const isGlobalEnd = legIdx === legs.length - 1 && idx === stopIds.length - 1;
      const isTransferHub = isTransfer && sid === option.transferStopId;
      const isFirstInLeg = idx === 0;
      const isLastInLeg = idx === stopIds.length - 1;

      const row = document.createElement('li');
      row.className = 'stop-timeline-row';

      const rail = document.createElement('div');
      rail.className = 'timeline-rail';
      rail.setAttribute('aria-hidden', 'true');

      const topLine = document.createElement('span');
      topLine.className = isFirstInLeg
        ? 'timeline-line timeline-line--empty'
        : isTransfer
          ? 'timeline-line timeline-line--transfer'
          : 'timeline-line';
      rail.appendChild(topLine);

      const dot = document.createElement('span');
      if (isTransferHub) {
        dot.className = 'timeline-dot timeline-dot--hub';
      } else if (isGlobalStart) {
        dot.className = 'timeline-dot timeline-dot--origin';
      } else if (isGlobalEnd) {
        dot.className = isTransfer
          ? 'timeline-dot timeline-dot--dest timeline-dot--dest-transfer'
          : 'timeline-dot timeline-dot--dest';
      } else {
        dot.className = isTransfer
          ? 'timeline-dot timeline-dot--mid-transfer'
          : 'timeline-dot';
      }
      rail.appendChild(dot);

      const bottomLine = document.createElement('span');
      bottomLine.className = isLastInLeg
        ? 'timeline-line timeline-line--empty'
        : isTransfer
          ? 'timeline-line timeline-line--transfer'
          : 'timeline-line';
      rail.appendChild(bottomLine);

      const content = document.createElement('div');
      content.className = 'timeline-content';

      const nameRow = document.createElement('div');
      nameRow.className = isGlobalStart || isGlobalEnd || isTransferHub
        ? 'text-[15px] font-semibold text-ink'
        : 'text-[14px] font-normal text-ink';
      nameRow.textContent = stop ? `${stop.nameEn} · ${stop.nameBn}` : sid;
      content.appendChild(nameRow);

      if (isTransferHub && legIdx === 0) {
        const tag = document.createElement('div');
        tag.className = 'text-[14px] font-medium text-transfer-ink';
        tag.textContent = 'Transfer here to next bus';
        content.appendChild(tag);
      }

      row.appendChild(rail);
      row.appendChild(content);
      list.appendChild(row);
    });
  });

  card.appendChild(list);
  return card;
}

/**
 * Render a single compact selectable route comparison card.
 */
function createRouteCard({
  option,
  tags,
  isSelected,
  studentPass,
  stopsById,
  onSelect,
}) {
  const isTransfer = option.kind === 'transfer';
  const { anyIneligible, hasAcLeg } = getOptionStudentEligibility(option);
  const displayFare = studentPass ? option.totalEffectiveFare : option.totalRegularFare;

  const card = document.createElement('button');
  card.type = 'button';
  card.className = isTransfer ? 'route-card route-card--transfer' : 'route-card';
  card.setAttribute('role', 'radio');
  card.setAttribute('aria-checked', isSelected ? 'true' : 'false');
  card.addEventListener('click', () => onSelect(getOptionKey(option)));

  const topRow = document.createElement('div');
  topRow.className = 'flex items-start justify-between gap-2 w-full';

  const badgesWrap = document.createElement('div');
  badgesWrap.className = 'flex flex-wrap items-center gap-1.5 min-w-0';

  const labelText = tags.length > 0
    ? tags.slice(0, 2).join(' · ')
    : isTransfer
      ? 'Break-journey'
      : 'Direct';

  const primaryBadge = document.createElement('span');
  primaryBadge.className = isTransfer ? 'badge badge--transfer' : 'badge badge--direct';
  primaryBadge.appendChild(createIcon(isTransfer ? 'git-branch' : 'arrow-right', 'w-4 h-4'));
  const badgeText = document.createElement('span');
  badgeText.textContent = labelText;
  primaryBadge.appendChild(badgeText);
  badgesWrap.appendChild(primaryBadge);

  if (hasAcLeg) {
    const acBadge = document.createElement('span');
    acBadge.className = 'badge badge--neutral';
    acBadge.textContent = 'AC';
    badgesWrap.appendChild(acBadge);
  }

  const fareEl = document.createElement('div');
  fareEl.className = 'text-[20px] font-bold leading-none tabular-nums shrink-0';
  fareEl.style.color = isTransfer ? 'var(--accent-transfer-ink)' : 'var(--accent-direct-ink)';
  fareEl.textContent = formatBdt(displayFare);

  topRow.appendChild(badgesWrap);
  topRow.appendChild(fareEl);
  card.appendChild(topRow);

  // Leg summary lines (explicit per-leg fare for break-journey!)
  const legs = option.legs ?? [];
  const legsList = document.createElement('div');
  legsList.className = 'flex flex-col gap-1 w-full';

  legs.forEach((leg, idx) => {
    const row = document.createElement('div');
    row.className = 'flex items-baseline justify-between gap-2 text-[14px] text-ink';

    const name = document.createElement('span');
    name.className = 'font-medium min-w-0 truncate';
    const label = leg.route?.nameBn
      ? `${leg.route.nameEn} · ${leg.route.nameBn}`
      : (leg.route?.nameEn ?? 'Bus');
    name.textContent = isTransfer ? `Leg ${idx + 1}: ${label}` : label;

    const legAmt = studentPass ? (leg.effectiveFare ?? leg.studentFare) : leg.regularFare;
    const price = document.createElement('span');
    price.className = 'text-ink-secondary tabular-nums shrink-0';
    price.textContent = formatBdt(legAmt);

    row.appendChild(name);
    row.appendChild(price);
    legsList.appendChild(row);
  });

  if (isTransfer && option.transferStopId) {
    const hub = stopsById.get(option.transferStopId);
    const hubLine = document.createElement('div');
    hubLine.className = 'text-[14px] font-medium text-transfer-ink';
    hubLine.textContent = `Via ${hub ? hub.nameEn : option.transferStopId}`;
    legsList.appendChild(hubLine);
  }

  card.appendChild(legsList);

  const metaRow = document.createElement('div');
  metaRow.className = 'text-[14px] text-ink-muted tabular-nums';
  metaRow.textContent = `${Number(option.totalKm ?? 0).toFixed(1)} km · ${formatStopCount(option.stopCount ?? 0)}`;
  card.appendChild(metaRow);

  if (studentPass && anyIneligible) {
    const acNote = document.createElement('div');
    acNote.className = 'text-[14px] text-ink-muted';
    acNote.textContent = 'Student half pass not accepted on AC';
    card.appendChild(acNote);
  }

  return card;
}

/**
 * Render empty state (with "Use my nearest stop" CTA), Hero Fare Card,
 * Comparison Cards, expandable More options, and Stop-by-Stop Timeline.
 */
export function renderRoutesSection(container, {
  stopsById,
  startId,
  destId,
  routeResult,
  selectedOption,
  selectedOptionKey,
  studentPass,
  fareChanged,
  isSaved,
  showAllOptions,
  onSelectOption,
  onToggleMoreOptions,
  onToggleSave,
  onUseNearestStop,
}) {
  container.textContent = '';

  if (!startId || !destId) {
    const emptyCard = document.createElement('div');
    emptyCard.className = 'empty-state-card';

    const title = document.createElement('h2');
    title.className = 'text-[18px] font-semibold text-ink m-0';
    title.textContent = 'Where are you going?';

    const desc = document.createElement('p');
    desc.className = 'text-[14px] text-ink-secondary m-0 leading-relaxed';
    desc.textContent = 'Search your From and To stops in English, Bangla, or Banglish — or tap the crosshair buttons to pick straight on the map.';

    const locateBtn = document.createElement('button');
    locateBtn.type = 'button';
    locateBtn.className = 'btn-primary w-full';
    locateBtn.appendChild(createIcon('locate-fixed', 'w-5 h-5'));
    const btnText = document.createElement('span');
    btnText.textContent = 'Use my nearest stop';
    locateBtn.appendChild(btnText);
    locateBtn.addEventListener('click', onUseNearestStop);

    emptyCard.appendChild(title);
    emptyCard.appendChild(desc);
    emptyCard.appendChild(locateBtn);
    container.appendChild(emptyCard);
    refreshIcons();
    return;
  }

  if (!routeResult || routeResult.status === 'same-stop') {
    renderNotice(container, {
      message: 'Start and destination are the same stop. Choose two different stops to compare fares.',
      tone: 'warning',
      icon: 'alert-circle',
    });
    return;
  }

  if (routeResult.status === 'no-route' || !routeResult.all || routeResult.all.length === 0) {
    renderNotice(container, {
      message: 'No matching bus routes found in our data for the current filter. Try switching to All buses.',
      tone: 'warning',
      icon: 'route-off',
    });
    return;
  }

  // 1. Hero fare card for the selected route
  if (selectedOption) {
    container.appendChild(
      createHeroFareCard({
        option: selectedOption,
        studentPass,
        fareChanged,
        isSaved,
        stopsById,
        onToggleSave,
      })
    );
  }

  // 2. Calm notice if no direct route exists
  if ((routeResult.direct?.length ?? 0) === 0) {
    const noDirectBanner = document.createElement('div');
    noDirectBanner.className = 'inline-notice inline-notice--warning';
    noDirectBanner.appendChild(createIcon('git-branch', 'w-5 h-5 shrink-0 mt-0.5'));
    const txt = document.createElement('span');
    txt.textContent = 'No direct bus found in our data — break-journey options below.';
    noDirectBanner.appendChild(txt);
    container.appendChild(noDirectBanner);
  }

  // 3. Comparison cards
  const comparisonItems = buildComparisonItems(routeResult);
  const shownKeys = new Set(comparisonItems.map((item) => item.key));
  const extraOptions = routeResult.all.filter((opt) => !shownKeys.has(getOptionKey(opt)));

  const header = document.createElement('div');
  header.className = 'flex items-center justify-between gap-2';

  const heading = document.createElement('h2');
  heading.className = 'text-[16px] font-semibold text-ink m-0';
  heading.textContent = 'Compare options';

  const count = document.createElement('span');
  count.className = 'text-[14px] text-ink-muted tabular-nums';
  count.textContent = `${routeResult.all.length} found`;

  header.appendChild(heading);
  header.appendChild(count);
  container.appendChild(header);

  const grid = document.createElement('div');
  grid.className = 'route-cards-grid';
  grid.setAttribute('role', 'radiogroup');
  grid.setAttribute('aria-label', 'Route comparison options');

  comparisonItems.forEach((item) => {
    grid.appendChild(
      createRouteCard({
        option: item.option,
        tags: item.tags,
        isSelected: item.key === selectedOptionKey,
        studentPass,
        stopsById,
        onSelect: onSelectOption,
      })
    );
  });

  container.appendChild(grid);

  if (extraOptions.length > 0) {
    const toggleBtn = document.createElement('button');
    toggleBtn.type = 'button';
    toggleBtn.className = 'btn-secondary w-full justify-between';
    toggleBtn.setAttribute('aria-expanded', showAllOptions ? 'true' : 'false');
    toggleBtn.addEventListener('click', onToggleMoreOptions);

    const lbl = document.createElement('span');
    lbl.textContent = showAllOptions
      ? 'Hide extra options'
      : `More options (${extraOptions.length})`;

    toggleBtn.appendChild(lbl);
    toggleBtn.appendChild(createIcon(showAllOptions ? 'chevron-up' : 'chevron-down', 'w-5 h-5'));
    container.appendChild(toggleBtn);

    if (showAllOptions) {
      const moreList = document.createElement('div');
      moreList.className = 'flex flex-col gap-2';
      moreList.setAttribute('role', 'radiogroup');
      moreList.setAttribute('aria-label', 'Additional route options');

      const MAX_EXTRA_RENDER = 25;
      const visibleExtras = extraOptions.slice(0, MAX_EXTRA_RENDER);

      visibleExtras.forEach((opt) => {
        const key = getOptionKey(opt);
        moreList.appendChild(
          createRouteCard({
            option: opt,
            tags: [opt.kind === 'direct' ? 'Direct' : 'Break-journey'],
            isSelected: key === selectedOptionKey,
            studentPass,
            stopsById,
            onSelect: onSelectOption,
          })
        );
      });

      if (extraOptions.length > MAX_EXTRA_RENDER) {
        const moreNote = document.createElement('p');
        moreNote.className = 'text-body-sm text-ink-muted m-0 text-center py-1 tabular-nums';
        moreNote.textContent = `Showing top ${MAX_EXTRA_RENDER} of ${extraOptions.length} additional options`;
        moreList.appendChild(moreNote);
      }

      container.appendChild(moreList);
    }
  }

  // 4. Stop-by-stop timeline for the selected route
  if (selectedOption) {
    container.appendChild(createStopTimeline(selectedOption, stopsById, studentPass));
  }

  refreshIcons();
}

/**
 * Create a 44px accessible stepper row for Regular or Student passengers.
 */
function createStepperRow({ label, sublabel, value, canDecrease, canIncrease, onDecrease, onIncrease }) {
  const row = document.createElement('div');
  row.className = 'flex items-center justify-between gap-2';

  const left = document.createElement('div');
  left.className = 'min-w-0';

  const titleEl = document.createElement('div');
  titleEl.className = 'text-[15px] font-medium text-ink';
  titleEl.textContent = label;

  const subEl = document.createElement('div');
  subEl.className = 'text-[14px] text-ink-muted tabular-nums';
  subEl.textContent = sublabel;

  left.appendChild(titleEl);
  left.appendChild(subEl);

  const stepper = document.createElement('div');
  stepper.className = 'stepper-group';

  const decBtn = document.createElement('button');
  decBtn.type = 'button';
  decBtn.className = 'stepper-btn';
  decBtn.disabled = !canDecrease;
  decBtn.setAttribute('aria-label', `Decrease ${label}`);
  decBtn.appendChild(createIcon('minus', 'w-5 h-5'));
  decBtn.addEventListener('click', onDecrease);

  const valEl = document.createElement('span');
  valEl.className = 'stepper-value';
  valEl.textContent = String(value);

  const incBtn = document.createElement('button');
  incBtn.type = 'button';
  incBtn.className = 'stepper-btn';
  incBtn.disabled = !canIncrease;
  incBtn.setAttribute('aria-label', `Increase ${label}`);
  incBtn.appendChild(createIcon('plus', 'w-5 h-5'));
  incBtn.addEventListener('click', onIncrease);

  stepper.appendChild(decBtn);
  stepper.appendChild(valEl);
  stepper.appendChild(incBtn);

  row.appendChild(left);
  row.appendChild(stepper);
  return row;
}

/**
 * Render the Group Split receipt card with inline friend rename, Paid by,
 * Round up to ৳5 toggle, settlements, BN | EN | Both switch, and Copy & share button.
 */
export function renderSplitSection(container, {
  selectedOption,
  splitResult,
  regularCount,
  studentCount,
  paidById,
  roundUpToFive,
  summaryLang,
  editingTravelerId,
  onChangeCounts,
  onChangePaidBy,
  onToggleRoundUp,
  onChangeSummaryLang,
  onStartRename,
  onSaveRename,
  onCancelRename,
  onCopySummary,
}) {
  container.textContent = '';

  if (!selectedOption || !splitResult) {
    return;
  }

  const card = document.createElement('div');
  card.className = 'receipt-card';

  const header = document.createElement('div');
  header.className = 'flex items-center justify-between gap-2';

  const heading = document.createElement('h2');
  heading.className = 'text-[16px] font-semibold text-ink m-0';
  heading.textContent = 'Group fare split';

  const countBadge = document.createElement('span');
  countBadge.className = 'badge badge--neutral tabular-nums';
  countBadge.textContent = `${splitResult.totalPeople} ${splitResult.totalPeople === 1 ? 'person' : 'people'}`;

  header.appendChild(heading);
  header.appendChild(countBadge);
  card.appendChild(header);

  const { anyIneligible } = getOptionStudentEligibility(selectedOption);

  card.appendChild(
    createStepperRow({
      label: 'Regular',
      sublabel: `${formatBdt(selectedOption.totalRegularFare)} each`,
      value: regularCount,
      canDecrease: regularCount > 0 && regularCount + studentCount > 1,
      canIncrease: regularCount < MAX_PASSENGERS_PER_TYPE,
      onDecrease: () => onChangeCounts(regularCount - 1, studentCount),
      onIncrease: () => onChangeCounts(regularCount + 1, studentCount),
    })
  );

  card.appendChild(
    createStepperRow({
      label: 'Student (half pass)',
      sublabel: anyIneligible
        ? `${formatBdt(selectedOption.totalStudentFare)} each (full AC fare)`
        : `${formatBdt(selectedOption.totalStudentFare)} each`,
      value: studentCount,
      canDecrease: studentCount > 0 && regularCount + studentCount > 1,
      canIncrease: studentCount < MAX_PASSENGERS_PER_TYPE,
      onDecrease: () => onChangeCounts(regularCount, studentCount - 1),
      onIncrease: () => onChangeCounts(regularCount, studentCount + 1),
    })
  );

  if (anyIneligible && studentCount > 0) {
    const acNote = document.createElement('p');
    acNote.className = 'text-[14px] text-ink-muted m-0';
    acNote.textContent = 'Student half pass not accepted on AC';
    card.appendChild(acNote);
  }

  // Inline editable traveler labels
  if (Array.isArray(splitResult.passengers) && splitResult.passengers.length > 0) {
    const travelersWrap = document.createElement('div');
    travelersWrap.className = 'flex flex-col gap-2';

    const travelersTitle = document.createElement('div');
    travelersTitle.className = 'text-[14px] text-ink-muted';
    travelersTitle.textContent = 'Travelers (tap name to rename)';
    travelersWrap.appendChild(travelersTitle);

    const listEl = document.createElement('div');
    listEl.className = 'flex flex-col gap-1.5';

    splitResult.passengers.forEach((person) => {
      const row = document.createElement('div');
      row.className = 'traveler-row';

      if (editingTravelerId === person.id) {
        const input = document.createElement('input');
        input.type = 'text';
        input.className = 'traveler-rename-input';
        input.value = person.label;
        input.maxLength = 32;
        input.setAttribute('aria-label', `Rename ${person.label}`);

        let committed = false;
        const commit = () => {
          if (committed) return;
          committed = true;
          onSaveRename(person.id, input.value);
        };

        input.addEventListener('keydown', (event) => {
          if (event.key === 'Enter') {
            event.preventDefault();
            commit();
          } else if (event.key === 'Escape') {
            event.preventDefault();
            committed = true;
            onCancelRename();
          }
        });

        input.addEventListener('blur', commit);

        row.appendChild(input);
        window.requestAnimationFrame(() => {
          input.focus();
          input.select();
        });
      } else {
        const nameBtn = document.createElement('button');
        nameBtn.type = 'button';
        nameBtn.className = 'traveler-label-btn';
        nameBtn.setAttribute('aria-label', `Rename ${person.label}`);
        nameBtn.addEventListener('click', () => onStartRename(person.id));

        const nameSpan = document.createElement('span');
        nameSpan.className = 'truncate';
        nameSpan.textContent = person.label;

        nameBtn.appendChild(nameSpan);
        nameBtn.appendChild(createIcon('pencil', 'w-4 h-4 text-ink-muted shrink-0'));
        row.appendChild(nameBtn);
      }

      const right = document.createElement('div');
      right.className = 'flex items-center gap-2 shrink-0';

      if (person.isPayer) {
        const payerTag = document.createElement('span');
        payerTag.className = 'badge badge--direct';
        payerTag.textContent = 'Paid';
        right.appendChild(payerTag);
      }

      const fareEl = document.createElement('span');
      fareEl.className = 'text-[15px] font-semibold text-ink tabular-nums';
      fareEl.textContent = formatBdt(person.shareFare);
      right.appendChild(fareEl);

      row.appendChild(right);
      listEl.appendChild(row);
    });

    travelersWrap.appendChild(listEl);
    card.appendChild(travelersWrap);
  }

  // Paid by select
  const paidRow = document.createElement('div');
  paidRow.className = 'flex flex-col gap-1.5';

  const paidLabel = document.createElement('label');
  paidLabel.setAttribute('for', 'paid-by-select');
  paidLabel.className = 'text-[14px] font-medium text-ink-secondary';
  paidLabel.textContent = 'Paid by';

  const select = document.createElement('select');
  select.id = 'paid-by-select';
  select.className = 'select-field';

  const poolOpt = document.createElement('option');
  poolOpt.value = 'pool';
  poolOpt.textContent = 'Pool / Pay individually';
  poolOpt.selected = paidById === 'pool';
  select.appendChild(poolOpt);

  (splitResult.passengers ?? []).forEach((person) => {
    const opt = document.createElement('option');
    opt.value = person.id;
    opt.textContent = person.label;
    opt.selected = paidById === person.id;
    select.appendChild(opt);
  });

  select.addEventListener('change', (event) => {
    onChangePaidBy(event.target.value);
  });

  paidRow.appendChild(paidLabel);
  paidRow.appendChild(select);
  card.appendChild(paidRow);

  // Round up shares to ৳5 toggle
  const roundBtn = document.createElement('button');
  roundBtn.type = 'button';
  roundBtn.className = 'toggle-chip justify-between w-full';
  roundBtn.setAttribute('aria-pressed', roundUpToFive ? 'true' : 'false');
  roundBtn.addEventListener('click', onToggleRoundUp);

  const roundLeft = document.createElement('span');
  roundLeft.className = 'flex items-center gap-2';
  roundLeft.appendChild(createIcon('coins', 'w-[18px] h-[18px]'));
  const roundText = document.createElement('span');
  roundText.textContent = 'Round up shares to ৳5';
  roundLeft.appendChild(roundText);

  const roundState = document.createElement('span');
  roundState.className = 'text-[14px] font-medium tabular-nums';
  roundState.textContent = roundUpToFive ? 'On' : 'Off';

  roundBtn.appendChild(roundLeft);
  roundBtn.appendChild(roundState);
  card.appendChild(roundBtn);

  // Totals
  const divider = document.createElement('hr');
  divider.className = 'receipt-divider';
  card.appendChild(divider);

  const totalRow = document.createElement('div');
  totalRow.className = 'flex items-baseline justify-between gap-2';

  const totalLabel = document.createElement('span');
  totalLabel.className = 'text-[15px] font-medium text-ink-secondary';
  totalLabel.textContent = roundUpToFive && splitResult.totalRoundingSurplus > 0
    ? 'Collected total (rounded)'
    : 'Total fare';

  const totalValue = document.createElement('span');
  totalValue.className = 'text-[26px] font-bold text-ink tabular-nums';
  totalValue.textContent = formatBdt(
    roundUpToFive ? splitResult.totalCollected : splitResult.totalExact
  );

  totalRow.appendChild(totalLabel);
  totalRow.appendChild(totalValue);
  card.appendChild(totalRow);

  if (roundUpToFive && splitResult.totalRoundingSurplus > 0) {
    const surplusNote = document.createElement('div');
    surplusNote.className = 'text-[14px] text-ink-muted tabular-nums';
    surplusNote.textContent = `Exact conductor total ${formatBdt(splitResult.totalExact)} · Cash rounding surplus +${formatBdt(splitResult.totalRoundingSurplus)}`;
    card.appendChild(surplusNote);
  }

  // Settlements
  if (Array.isArray(splitResult.settlements) && splitResult.settlements.length > 0) {
    const settleBox = document.createElement('div');
    settleBox.className = 'flex flex-col gap-1.5 pt-1';

    const settleTitle = document.createElement('div');
    settleTitle.className = 'text-[14px] font-medium text-ink-secondary';
    settleTitle.textContent = 'Settlements';
    settleBox.appendChild(settleTitle);

    splitResult.settlements.forEach((s) => {
      const sRow = document.createElement('div');
      sRow.className = 'flex items-center justify-between gap-2 text-[15px] text-ink';

      const fromTo = document.createElement('span');
      fromTo.className = 'min-w-0 truncate';
      fromTo.textContent = `${s.fromLabel} → ${s.toLabel}`;

      const amt = document.createElement('span');
      amt.className = 'font-semibold tabular-nums shrink-0';
      amt.textContent = formatBdt(s.amount);

      sRow.appendChild(fromTo);
      sRow.appendChild(amt);
      settleBox.appendChild(sRow);
    });

    card.appendChild(settleBox);
  }

  // Summary language switch (BN | EN | Both) + Copy & share summary button
  const shareBlock = document.createElement('div');
  shareBlock.className = 'flex flex-col gap-3 pt-1';

  const langRow = document.createElement('div');
  langRow.className = 'flex items-center justify-between gap-2';

  const langLabel = document.createElement('span');
  langLabel.className = 'text-[14px] font-medium text-ink-secondary';
  langLabel.textContent = 'Summary language';

  const langGroup = document.createElement('div');
  langGroup.className = 'segmented-control';
  langGroup.setAttribute('role', 'group');
  langGroup.setAttribute('aria-label', 'Summary copy language');

  [
    { id: 'bn', label: 'BN' },
    { id: 'en', label: 'EN' },
    { id: 'both', label: 'Both' },
  ].forEach((item) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'seg-btn';
    btn.textContent = item.label;
    btn.setAttribute('aria-pressed', summaryLang === item.id ? 'true' : 'false');
    btn.addEventListener('click', () => onChangeSummaryLang(item.id));
    langGroup.appendChild(btn);
  });

  langRow.appendChild(langLabel);
  langRow.appendChild(langGroup);
  shareBlock.appendChild(langRow);

  const copyBtn = document.createElement('button');
  copyBtn.type = 'button';
  copyBtn.id = 'copy-summary-btn';
  copyBtn.className = 'btn-primary w-full';
  copyBtn.appendChild(createIcon('copy', 'w-5 h-5'));
  const copyText = document.createElement('span');
  copyText.textContent = 'Copy & share summary';
  copyBtn.appendChild(copyText);
  copyBtn.addEventListener('click', onCopySummary);

  shareBlock.appendChild(copyBtn);
  card.appendChild(shareBlock);

  container.appendChild(card);
  refreshIcons();
}
