/**
 * Bilingual (English, Bangla, aliases) ARIA combobox controller for Dhaka bus stops.
 * Zero unsanitized innerHTML; all options are created via DOM textContent.
 */

const MAX_SUGGESTIONS = 8;
const INPUT_DEBOUNCE_MS = 100;

/**
 * Normalize text for forgiving bilingual search matching.
 * @param {string} value
 * @returns {string}
 */
function normalizeQuery(value) {
  return String(value ?? '')
    .normalize('NFC')
    .trim()
    .toLowerCase()
    .replace(/[-_.,/]+/g, ' ')
    .replace(/\s+/g, ' ');
}

function compactQuery(value) {
  return normalizeQuery(value).replace(/\s+/g, '');
}

/**
 * Format a stop label for display inside the input field.
 * @param {object|null} stop
 * @returns {string}
 */
export function formatStopInputLabel(stop) {
  if (!stop) return '';
  return `${stop.nameEn} · ${stop.nameBn}`;
}

/**
 * Score and rank stops against a normalized search query (English, Bangla, Banglish aliases).
 * Higher score = better match; null = no match.
 * @param {object} stop
 * @param {string} q
 * @returns {number|null}
 */
function scoreStopMatch(stop, q) {
  if (!q) return stop.isMajorHub ? 20 : 10;

  const qCompact = compactQuery(q);
  const en = normalizeQuery(stop.nameEn);
  const bn = normalizeQuery(stop.nameBn);
  const area = normalizeQuery(stop.area);
  const aliases = Array.isArray(stop.aliases) ? stop.aliases.map(normalizeQuery) : [];
  const allTargets = [en, bn, ...aliases];

  if (allTargets.includes(q) || allTargets.some((t) => compactQuery(t) === qCompact)) return 100;
  if (en.startsWith(q) || bn.startsWith(q)) return 90;
  if (aliases.some((alias) => alias.startsWith(q) || compactQuery(alias).startsWith(qCompact))) return 82;
  if (en.includes(q) || bn.includes(q) || compactQuery(en).includes(qCompact)) return 68;
  if (aliases.some((alias) => alias.includes(q) || compactQuery(alias).includes(qCompact))) return 58;

  // Multi-word token matching (e.g. "mirpur 10" or "dhanmondi 27")
  const tokens = q.split(' ').filter(Boolean);
  if (tokens.length > 1) {
    const combined = `${en} ${bn} ${area} ${aliases.join(' ')}`;
    if (tokens.every((tok) => combined.includes(tok))) return 50;
  }

  if (area.startsWith(q)) return 40;
  if (area.includes(q)) return 30;
  return null;
}

/**
 * Filter and sort top matching stops.
 * @param {Array<object>} stops
 * @param {string} rawQuery
 * @returns {Array<object>}
 */
export function searchStops(stops, rawQuery) {
  const q = normalizeQuery(rawQuery);
  const scored = [];

  for (const stop of stops) {
    const score = scoreStopMatch(stop, q);
    if (score !== null) {
      scored.push({ stop, score });
    }
  }

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (a.stop.isMajorHub !== b.stop.isMajorHub) return a.stop.isMajorHub ? -1 : 1;
    return a.stop.nameEn.localeCompare(b.stop.nameEn);
  });

  return scored.slice(0, MAX_SUGGESTIONS).map((item) => item.stop);
}

/**
 * Attach a synced bilingual ARIA combobox to an input/listbox/clear button triplet.
 * @param {object} config
 * @param {HTMLInputElement} config.input
 * @param {HTMLUListElement} config.listbox
 * @param {HTMLButtonElement} config.clearBtn
 * @param {string} config.idPrefix
 * @param {() => Array<object>} config.getStops
 * @param {(stopId: string|null) => void} config.onSelect
 * @returns {{ setSelectedStop: (stop: object|null) => void, close: () => void }}
 */
export function createSearchCombobox({
  input,
  listbox,
  clearBtn,
  idPrefix,
  getStops,
  onSelect,
}) {
  let matches = [];
  let activeIndex = -1;
  let isOpen = false;
  let selectedStop = null;
  let debounceTimer = null;

  function updateClearButton() {
    clearBtn.hidden = input.value.trim().length === 0;
  }

  function closeList() {
    isOpen = false;
    activeIndex = -1;
    listbox.hidden = true;
    input.setAttribute('aria-expanded', 'false');
    input.removeAttribute('aria-activedescendant');
  }

  function setActiveIndex(nextIndex) {
    const items = listbox.querySelectorAll('[role="option"]');
    items.forEach((el, idx) => {
      const selected = idx === nextIndex;
      el.setAttribute('aria-selected', selected ? 'true' : 'false');
      if (selected) {
        input.setAttribute('aria-activedescendant', el.id);
        el.scrollIntoView({ block: 'nearest' });
      }
    });
    activeIndex = nextIndex;
    if (nextIndex < 0) {
      input.removeAttribute('aria-activedescendant');
    }
  }

  function renderOptions(query) {
    const stops = getStops();
    matches = searchStops(stops, query);
    listbox.textContent = '';

    if (matches.length === 0) {
      const emptyItem = document.createElement('li');
      emptyItem.className = 'combobox-option-empty';
      emptyItem.textContent = 'No matching stops found';
      listbox.appendChild(emptyItem);
      activeIndex = -1;
      input.removeAttribute('aria-activedescendant');
    } else {
      matches.forEach((stop, index) => {
        const option = document.createElement('li');
        option.id = `${idPrefix}-opt-${index}`;
        option.className = 'combobox-option';
        option.setAttribute('role', 'option');
        option.setAttribute('aria-selected', index === activeIndex ? 'true' : 'false');

        const main = document.createElement('div');
        main.className = 'combobox-option-main';

        const enSpan = document.createElement('span');
        enSpan.className = 'combobox-option-en';
        enSpan.textContent = stop.nameEn;

        const bnSpan = document.createElement('span');
        bnSpan.className = 'combobox-option-bn';
        bnSpan.textContent = stop.nameBn;

        main.appendChild(enSpan);
        main.appendChild(bnSpan);

        const areaSpan = document.createElement('span');
        areaSpan.className = 'combobox-option-area';
        areaSpan.textContent = stop.area;

        option.appendChild(main);
        option.appendChild(areaSpan);

        option.addEventListener('mousedown', (event) => {
          event.preventDefault();
          commitStop(stop);
        });

        listbox.appendChild(option);
      });
    }

    isOpen = true;
    listbox.hidden = false;
    input.setAttribute('aria-expanded', 'true');
  }

  function commitStop(stop) {
    selectedStop = stop;
    input.value = formatStopInputLabel(stop);
    updateClearButton();
    closeList();
    onSelect(stop ? stop.id : null);
    input.blur();
  }

  // Prevent clicking/dragging the dropdown scrollbar from blurring the input and closing the list
  listbox.addEventListener('mousedown', (event) => {
    event.preventDefault();
  });

  // Ensure wheel and touch scrolling stay inside the dropdown instead of panning map or sheet
  listbox.addEventListener('wheel', (event) => {
    event.stopPropagation();
  }, { passive: true });

  listbox.addEventListener('touchmove', (event) => {
    event.stopPropagation();
  }, { passive: true });

  function scheduleRender() {
    if (debounceTimer !== null) {
      window.clearTimeout(debounceTimer);
    }
    debounceTimer = window.setTimeout(() => {
      activeIndex = 0;
      renderOptions(input.value);
      debounceTimer = null;
    }, INPUT_DEBOUNCE_MS);
  }

  input.addEventListener('focus', () => {
    const query = selectedStop && input.value === formatStopInputLabel(selectedStop)
      ? ''
      : input.value;
    activeIndex = -1;
    renderOptions(query);
  });

  input.addEventListener('input', () => {
    if (selectedStop && input.value !== formatStopInputLabel(selectedStop)) {
      selectedStop = null;
    }
    updateClearButton();
    scheduleRender();
  });

  input.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (!isOpen) {
        renderOptions(input.value);
      }
      if (matches.length > 0) {
        setActiveIndex((activeIndex + 1) % matches.length);
      }
      return;
    }

    if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (!isOpen) {
        renderOptions(input.value);
      }
      if (matches.length > 0) {
        const next = activeIndex <= 0 ? matches.length - 1 : activeIndex - 1;
        setActiveIndex(next);
      }
      return;
    }

    if (event.key === 'Enter') {
      if (isOpen && matches.length > 0) {
        event.preventDefault();
        const chosen = activeIndex >= 0 ? matches[activeIndex] : matches[0];
        commitStop(chosen);
      }
      return;
    }

    if (event.key === 'Escape') {
      if (isOpen) {
        event.preventDefault();
        closeList();
        if (selectedStop) {
          input.value = formatStopInputLabel(selectedStop);
          updateClearButton();
        }
      }
    }
  });

  input.addEventListener('blur', () => {
    window.setTimeout(() => {
      if (!isOpen) return;
      closeList();
      if (selectedStop) {
        input.value = formatStopInputLabel(selectedStop);
      } else if (input.value.trim() !== '') {
        input.value = '';
      }
      updateClearButton();
    }, 120);
  });

  clearBtn.addEventListener('click', () => {
    selectedStop = null;
    input.value = '';
    updateClearButton();
    closeList();
    onSelect(null);
    input.focus();
  });

  return {
    setSelectedStop(stop) {
      selectedStop = stop ?? null;
      input.value = formatStopInputLabel(selectedStop);
      updateClearButton();
      closeList();
    },
    close: closeList,
  };
}
