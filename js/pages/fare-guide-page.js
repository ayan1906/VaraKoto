/**
 * Fare Guide page controller (fare-guide.html).
 * Provides an interactive quick distance-to-fare estimator using the project's
 * DEFAULT_FARE_POLICY from js/constants.js.
 */

import { DEFAULT_FARE_POLICY } from '../constants.js';
import { initSiteShell } from '../site-shell.js';

initSiteShell('fare-guide.html');

const kmInput = document.getElementById('est-km');
const kmValue = document.getElementById('est-km-value');
const roundGroup = document.getElementById('est-round-group');
const regularOut = document.getElementById('est-regular');
const studentOut = document.getElementById('est-student');
const tableBody = document.getElementById('fare-chart-body');

let roundMode = 'nearest5';

function computeFares(km, mode) {
  const rate = DEFAULT_FARE_POLICY.brtaPerKmLocal;
  const minReg = DEFAULT_FARE_POLICY.minRegularLocal;
  const minStu = DEFAULT_FARE_POLICY.minStudentLocal;

  const rawReg = Math.max(minReg, Math.round(km * rate));
  const rawStu = rawReg * DEFAULT_FARE_POLICY.studentDiscountRatio;
  const student =
    mode === 'nearest5'
      ? Math.max(minStu, Math.round(rawStu / 5) * 5)
      : Math.max(minStu, Math.round(rawStu));

  return { regular: rawReg, student };
}

function updateEstimator() {
  const km = Number(kmInput.value) || 1;
  kmValue.textContent = `${km} km`;
  const { regular, student } = computeFares(km, roundMode);
  regularOut.textContent = `৳${regular}`;
  studentOut.textContent = `৳${student}`;
}

function renderChart() {
  const distances = [1, 2, 3, 5, 7, 10, 12, 15, 18, 20, 25];
  tableBody.innerHTML = distances
    .map((km) => {
      const n5 = computeFares(km, 'nearest5');
      const e1 = computeFares(km, 'exact1');
      return `
        <tr>
          <td class="num"><strong>${km} km</strong></td>
          <td class="num">৳${n5.regular}</td>
          <td class="num">৳${n5.student}</td>
          <td class="num">৳${e1.student}</td>
        </tr>
      `;
    })
    .join('');
}

kmInput.addEventListener('input', updateEstimator);

roundGroup.addEventListener('click', (event) => {
  const btn = event.target.closest('[data-round]');
  if (!btn) return;
  roundMode = btn.getAttribute('data-round') === 'exact1' ? 'exact1' : 'nearest5';
  roundGroup.querySelectorAll('[data-round]').forEach((b) => {
    b.setAttribute('aria-pressed', String(b === btn));
  });
  updateEstimator();
});

updateEstimator();
renderChart();
