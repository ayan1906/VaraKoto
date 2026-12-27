/**
 * Accessible floating toast notification utility using a polite live region.
 */

const TOAST_DURATION_MS = 2400;
const TOAST_EXIT_MS = 180;

let activeTimerId = null;

/**
 * Show a transient status message inside #toast-container without shifting layout.
 * @param {string} message - Plain text notification message (e.g., "Copied").
 * @param {object} [options]
 * @param {number} [options.durationMs] - Visibility duration in milliseconds.
 */
export function showToast(message, options = {}) {
  const container = document.getElementById('toast-container');
  if (!container || !message) return;

  const durationMs = options.durationMs ?? TOAST_DURATION_MS;

  if (activeTimerId !== null) {
    window.clearTimeout(activeTimerId);
    activeTimerId = null;
  }

  container.textContent = '';

  const toastEl = document.createElement('div');
  toastEl.className = 'toast';
  toastEl.setAttribute('role', 'status');

  const label = document.createElement('span');
  label.textContent = message;
  toastEl.appendChild(label);

  container.appendChild(toastEl);

  window.requestAnimationFrame(() => {
    toastEl.classList.add('is-visible');
  });

  activeTimerId = window.setTimeout(() => {
    toastEl.classList.remove('is-visible');
    window.setTimeout(() => {
      if (toastEl.parentNode === container) {
        container.removeChild(toastEl);
      }
    }, TOAST_EXIT_MS);
    activeTimerId = null;
  }, durationMs);
}

/**
 * Announce a polite message to screen readers via #sr-live.
 * @param {string} message - Screen reader announcement text.
 */
export function announcePolite(message) {
  const liveRegion = document.getElementById('sr-live');
  if (!liveRegion || !message) return;

  liveRegion.textContent = '';
  window.setTimeout(() => {
    liveRegion.textContent = message;
  }, 40);
}
