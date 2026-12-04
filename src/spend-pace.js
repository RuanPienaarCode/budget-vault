'use strict';
/* Spending against "your usual" — the Budget page's per-category bar and its
   "Spending this period" chart (4 Dec 2026). Pure arithmetic: no DOM, no
   vault, no ctx. The figures handed in come from the app's own seams
   (budgetVsActualRows, periodSummary, budgetSpentByDay); this file only
   decides what to SAY about them and where to DRAW them.

   tests/spend-pace.test.cjs pins every rule below with the case that made it
   one. */
const { isoDayNumber, isoFromDayNumber } = require('./dates');

/* Within 2% of the average reads "in line": rent or a bond paid in full on
   day one is the bill landing, not spending running ahead. */
const LEVEL_BAND = 0.02;
/* "Ahead of pace" is more than 10% (and more than R1) past what was REALLY
   spent by the same day of the earlier periods. */
const AHEAD_MARGIN = 0.1;
/* The bar's scale leaves 12% of air past the larger of spent and average, so
   the average tick never sits on the bar's rounded end. */
const HEADROOM = 1.12;

/* null for no periods — an empty average is "no data", never zero. */
function mean(xs) {
  return xs && xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null;
}

/* The verdict under one bar.
     cur      spent this period so far
     hist     what each earlier period spent in full
     pace     the mean spent by the same day of those periods (null: unknown)
     running  this period is still in progress
     fixed    a fixed, committed bill — never judged on pace
   null when there is nothing to compare (no earlier period, or nothing spent
   now or before). */
function paceVerdict({ cur, hist, pace = null, running = false, fixed = false }) {
  const avg = mean(hist || []);
  if (avg === null || (avg <= 0 && cur <= 0)) return null;
  const a = Math.max(0, avg), c = Math.max(0, cur);
  const diff = Math.abs(c - a);
  if (a > 0 && diff <= a * LEVEL_BAND) return { state: 'level', avg: a, diff };
  if (c > a) return { state: 'over', avg: a, diff };
  if (!fixed && running && pace !== null && pace >= 1 && c > pace * (1 + AHEAD_MARGIN) + 1) {
    return { state: 'ahead', avg: a, diff, pace };
  }
  return { state: running ? 'left' : 'under', avg: a, diff };
}

/* Where to draw, in percent of the bar's width. `over` is the segment past
   the average (null when there is none). The pace tick is left out where it
   would say nothing: on a closed period, on the period's last days (it would
   sit on the average), within 2% of the average, and at zero.

   `scale` — the rand amount the full bar stands for. The Budget page hands
   every bar the SAME one (pageScale), so a R13 000 rent runs nearly the whole
   width and a R150 category is a short stub beside it (Ruan, 4 Dec 2026).
   Never smaller than this bar's own figures; left out, the bar is scaled to
   itself. */
function pageScale(figures) {
  let top = 0;
  for (const { cur, avg } of figures) top = Math.max(top, cur || 0, avg || 0);
  return top * HEADROOM;
}

function paceBar({ cur, avg, pace = null, share = 1, running = false, scale: shared = null }) {
  const a = Math.max(0, avg || 0), c = Math.max(0, cur || 0);
  const own = Math.max(a, c) * HEADROOM;
  const scale = Math.max(own, shared || 0) || 1;
  const pct = v => Math.min(100, (v / scale) * 100);
  const p = pace !== null && pace !== undefined ? Math.max(0, pace) : null;
  const showPace = running && share < 0.98 && p !== null && p > 0 && p < a * (1 - LEVEL_BAND);
  return {
    fill: pct(Math.min(c, a)),
    over: c > a ? { left: pct(a), width: pct(c - a) } : null,
    avgAt: pct(a),
    paceAt: showPace ? pct(p) : null,
    paceOnFill: showPace ? p <= c : false,
  };
}

/* Of the `n` periods before `period`, newest first, the ones that can stand
   for "usual":
     - covered(q) — the vault holds transactions for it at all. A period with
       none (before the data starts, or a month never imported) is "no
       data", and counting it as zero would drag the average down — the
       Dashboard trend's own `covered` rule (dashboard.js, compareTotals);
     - finished — it ended before `today`. A period still running (the
       current one, seen from next month's page) is only part of a period. */
function comparePeriods({ period, n, shiftPeriod, periodRange, covered, today }) {
  const out = [];
  for (let i = 1; i <= n; i++) {
    const q = shiftPeriod(period, -i);
    if (!q) break;
    if (periodRange(q).end < today && covered(q)) out.push(q);
  }
  return out;
}

/* Day `k` (0-based) of this period, in an earlier period's `range`: k days
   after its start, held at its end. `last` — the last day of THIS period —
   is the END of the earlier one whatever its length, so a 31-day period is
   counted in full against a 30-day one. */
function sameDayIn(range, k, last) {
  if (last) return range.end;
  const d = isoFromDayNumber(isoDayNumber(range.start) + k);
  return d > range.end ? range.end : d;
}

/* The usual line: day by day, the mean of the earlier periods' running
   totals. `series` is one array per earlier period, all of one length. */
function usualLine(series) {
  if (!series.length) return [];
  return series[0].map((_, k) => mean(series.map(s => s[k])));
}

module.exports = { mean, paceVerdict, paceBar, pageScale, comparePeriods, sameDayIn, usualLine, LEVEL_BAND, AHEAD_MARGIN, HEADROOM };
