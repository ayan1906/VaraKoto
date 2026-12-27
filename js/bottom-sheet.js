/**
 * Mobile 3-snap draggable bottom sheet controller (peek / mid / full).
 * Uses CSS transform: translateY(...) exclusively for smooth 60fps gestures.
 * Keyboard accessible via the handle button (WCAG 2.5.7 Dragging Movements).
 */

const SNAP_ORDER = ['peek', 'mid', 'full'];
const MOBILE_BREAKPOINT_PX = 1024;
const PEEK_VISIBLE_PX = 116;

/**
 * Compute translateY pixel offset from top of sheet element for a given snap state.
 * @param {'peek'|'mid'|'full'} snap
 * @param {number} sheetHeight
 * @param {number} viewportHeight
 * @returns {number}
 */
function getSnapOffsetPx(snap, sheetHeight, viewportHeight) {
  if (snap === 'full') return 0;
  if (snap === 'mid') {
    const midVisible = viewportHeight * 0.54;
    return Math.max(0, sheetHeight - midVisible);
  }
  return Math.max(0, sheetHeight - PEEK_VISIBLE_PX);
}

/**
 * Initialize the 3-snap mobile bottom sheet.
 * @param {object} config
 * @param {HTMLElement} config.sheetEl
 * @param {HTMLElement} config.dragAreaEl
 * @param {HTMLButtonElement} config.handleBtnEl
 * @param {(snap: 'peek'|'mid'|'full') => void} [config.onSnapChange]
 * @returns {{ setSnap: (snap: 'peek'|'mid'|'full') => void, getSnap: () => string, cycleSnap: () => void }}
 */
export function createBottomSheet({
  sheetEl,
  dragAreaEl,
  handleBtnEl,
  onSnapChange,
}) {
  let currentSnap = sheetEl.dataset.snap || 'peek';
  let isDragging = false;
  let hasCaptured = false;
  let dragStartY = 0;
  let startOffsetPx = 0;
  let lastOffsetPx = 0;
  let hasMoved = false;

  function isMobile() {
    return window.innerWidth < MOBILE_BREAKPOINT_PX;
  }

  function updateHandleAria(snap) {
    const isExpanded = snap !== 'peek';
    handleBtnEl.setAttribute('aria-expanded', isExpanded ? 'true' : 'false');
    if (snap === 'peek') {
      handleBtnEl.setAttribute('aria-label', 'Expand route details sheet');
    } else if (snap === 'mid') {
      handleBtnEl.setAttribute('aria-label', 'Expand route sheet to full view');
    } else {
      handleBtnEl.setAttribute('aria-label', 'Collapse route details sheet');
    }
  }

  function setSnap(nextSnap) {
    if (!SNAP_ORDER.includes(nextSnap)) return;
    currentSnap = nextSnap;
    sheetEl.dataset.snap = nextSnap;
    sheetEl.style.transform = '';
    updateHandleAria(nextSnap);
    if (typeof onSnapChange === 'function') {
      onSnapChange(nextSnap);
    }
  }

  function cycleSnap() {
    const idx = SNAP_ORDER.indexOf(currentSnap);
    const nextSnap = SNAP_ORDER[(idx + 1) % SNAP_ORDER.length];
    setSnap(nextSnap);
  }

  function handlePointerDown(event) {
    if (!isMobile()) return;
    if (event.button !== 0 && event.pointerType === 'mouse') return;

    const rect = sheetEl.getBoundingClientRect();
    const viewportHeight = window.innerHeight;

    isDragging = true;
    hasCaptured = false;
    hasMoved = false;
    dragStartY = event.clientY;
    startOffsetPx = getSnapOffsetPx(currentSnap, rect.height, viewportHeight);
    lastOffsetPx = startOffsetPx;
  }

  function handlePointerMove(event) {
    if (!isDragging || !isMobile()) return;
    const deltaY = event.clientY - dragStartY;
    if (!hasMoved && Math.abs(deltaY) > 6) {
      hasMoved = true;
      sheetEl.classList.add('is-dragging');
      if (!hasCaptured) {
        dragAreaEl.setPointerCapture?.(event.pointerId);
        hasCaptured = true;
      }
    }

    if (!hasMoved) return;

    const rect = sheetEl.getBoundingClientRect();
    const maxOffset = Math.max(0, rect.height - PEEK_VISIBLE_PX);
    const clamped = Math.min(maxOffset, Math.max(0, startOffsetPx + deltaY));
    lastOffsetPx = clamped;
    sheetEl.style.transform = `translateY(${clamped}px)`;
  }

  function handlePointerUp(event) {
    if (!isDragging) return;
    isDragging = false;
    sheetEl.classList.remove('is-dragging');
    if (hasCaptured) {
      dragAreaEl.releasePointerCapture?.(event.pointerId);
      hasCaptured = false;
    }

    if (!hasMoved) {
      sheetEl.style.transform = '';
      return;
    }

    const rect = sheetEl.getBoundingClientRect();
    const viewportHeight = window.innerHeight;
    let closest = 'peek';
    let minDist = Infinity;

    for (const snap of SNAP_ORDER) {
      const targetOffset = getSnapOffsetPx(snap, rect.height, viewportHeight);
      const dist = Math.abs(lastOffsetPx - targetOffset);
      if (dist < minDist) {
        minDist = dist;
        closest = snap;
      }
    }

    setSnap(closest);
    window.setTimeout(() => {
      hasMoved = false;
    }, 0);
  }

  dragAreaEl.addEventListener('pointerdown', handlePointerDown);
  dragAreaEl.addEventListener('pointermove', handlePointerMove);
  dragAreaEl.addEventListener('pointerup', handlePointerUp);
  dragAreaEl.addEventListener('pointercancel', handlePointerUp);

  handleBtnEl.addEventListener('click', () => {
    if (hasMoved) {
      hasMoved = false;
      return;
    }
    cycleSnap();
  });

  window.addEventListener('resize', () => {
    if (!isMobile()) {
      sheetEl.style.transform = '';
    }
  });

  updateHandleAria(currentSnap);

  return {
    setSnap,
    getSnap: () => currentSnap,
    cycleSnap,
  };
}
