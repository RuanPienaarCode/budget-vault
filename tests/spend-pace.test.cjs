'use strict';
/* The Budget page's "spending vs your usual" rules — src/spend-pace.js.

   Pure arithmetic, no DOM and no vault: the verdict under each category's bar,
   the bar's geometry, which earlier periods make up "usual", and how a day of
   this period is lined up against the same day of an earlier one. Each rule
   is pinned with the case that made it a rule while the preview was built
   (4 Dec 2026, on the household's real Sep–Nov figures):

     - rent paid in full on day one is the bill landing, not spending running
       ahead — within 2% of the average reads "in line";
     - a fixed bill is never judged on pace;
     - "usual by today" is what was REALLY spent by the same day before, not
       the average spread evenly (which called every month "ahead", because
       rent and debit orders all leave in the first days);
     - a period with no transactions yet is "no data", not "spent nothing";
     - the LAST day of this period is the END of every earlier one, whatever
       its length — a 31-day period otherwise lost its last day and the chart
       said a period ends near R 41 816 beside an average of R 41 830.

     node tests/spend-pace.test.cjs */

const assert = require('assert');
const {
  mean, paceVerdict, paceBar, pageScale, comparePeriods, sameDayIn, usualLine, LEVEL_BAND, AHEAD_MARGIN,
} = require('../src/spend-pace');

let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const eq = (a, b, m) => { assert.deepStrictEqual(a, b, m); checks++; };
const near = (a, b, m) => { assert.ok(Math.abs(a - b) < 1e-9, `${m} (${a} vs ${b})`); checks++; };

/* ---- mean ---- */
eq(mean([]), null, 'no periods, no average — never a zero that reads as "spent nothing"');
eq(mean([1, 2, 3]), 2, 'mean of three');

/* ---- paceVerdict ---- */
eq(paceVerdict({ cur: 50, hist: [], running: true }), null, 'no earlier period: no verdict');
eq(paceVerdict({ cur: 0, hist: [0, 0, 0], running: true }), null, 'nothing now and nothing before: no strip at all');
eq(LEVEL_BAND, 0.02, 'in line = within 2% of the average');
eq(AHEAD_MARGIN, 0.1, 'ahead = more than 10% over the usual-by-today');

{
  /* Rent: R 13 038 every month, all of it on day one. */
  const v = paceVerdict({ cur: 13038, hist: [13038, 13038, 13038], pace: 13038, running: true, fixed: false });
  eq(v.state, 'level', 'rent paid in full on day one is "in line", not ahead');
  near(v.avg, 13038, 'its average');
}
{
  const v = paceVerdict({ cur: 102, hist: [100, 100, 100], pace: 10, running: true });
  eq(v.state, 'level', 'inside the 2% band is in line even far ahead of the same-day pace');
}
{
  const v = paceVerdict({ cur: 479.97, hist: [194, 194, 194], pace: 50, running: true });
  eq(v.state, 'over', 'past the average is over, whatever the pace');
  near(v.diff, 479.97 - 194, 'and says by how much');
}
{
  const v = paceVerdict({ cur: 200, hist: [400, 400, 400], pace: 100, running: true, fixed: false });
  eq(v.state, 'ahead', 'under the average but well past the usual-by-today is ahead');
}
{
  const v = paceVerdict({ cur: 200, hist: [400, 400, 400], pace: 100, running: true, fixed: true });
  eq(v.state, 'left', 'a fixed bill is never judged on pace');
}
{
  const v = paceVerdict({ cur: 105, hist: [400, 400, 400], pace: 100, running: true });
  eq(v.state, 'left', 'inside the 10% margin over the usual-by-today is not ahead');
}
{
  const v = paceVerdict({ cur: 0.5, hist: [400], pace: 0, running: true });
  eq(v.state, 'left', 'a usual-by-today under R1 never calls a few cents "ahead"');
}
{
  const v = paceVerdict({ cur: 200, hist: [400, 400, 400], pace: 100, running: false });
  eq(v.state, 'under', 'a closed period is under its average, never "left"');
  near(v.diff, 200, 'by the gap');
}
{
  const v = paceVerdict({ cur: 75, hist: [663, 663, 663], pace: null, running: true });
  eq(v.state, 'left', 'no pace figure: left before average');
  near(v.diff, 588, 'R 588 left (Household, 4 Dec 2026)');
}

/* ---- one rand scale across the page (Ruan, 4 Dec 2026) ---- */
{
  const scale = pageScale([{ cur: 13038, avg: 13038 }, { cur: 75, avg: 663 }, { cur: 150, avg: 100 }]);
  near(scale, 13038 * 1.12, 'the page scale is the largest figure on it, plus the headroom');
  const rent = paceBar({ cur: 13038, avg: 13038, scale });
  const small = paceBar({ cur: 75, avg: 663, scale });
  near(rent.avgAt, 100 / 1.12, 'rent at its average runs nearly the full width');
  near(small.avgAt, (663 / scale) * 100, 'a R663 average sits where R663 falls on the same scale');
  ok(small.fill < 1 && small.avgAt < 6, 'so R75 of R663 is a stub beside rent, not half a bar');
  near(paceBar({ cur: 75, avg: 663 }).avgAt, 100 / 1.12, 'left without a scale, a bar is still scaled to itself');
  near(paceBar({ cur: 500, avg: 100, scale: 200 }).over.left + paceBar({ cur: 500, avg: 100, scale: 200 }).over.width, 100 / 1.12,
    'a scale smaller than the bar\'s own figures is never used — nothing runs off the end');
  eq(pageScale([]), 0, 'no bars, no scale');
}

/* ---- paceBar ---- */
{
  const b = paceBar({ cur: 50, avg: 100, pace: 30, share: 0.4, running: true });
  near(b.avgAt, 100 / 1.12, 'the average tick sits at avg / (max × 1.12)');
  near(b.fill, 50 / 1.12, 'the fill runs to what is spent');
  eq(b.over, null, 'no over-run segment under the average');
  near(b.paceAt, 30 / 1.12, 'the usual-by-today tick');
  eq(b.paceOnFill, true, 'a pace tick inside the fill is marked so it can be drawn light');
}
{
  const b = paceBar({ cur: 150, avg: 100, pace: 80, share: 0.4, running: true });
  near(b.fill, 100 / 1.68, 'over: the fill stops at the average');
  near(b.over.left, 100 / 1.68, 'the over-run starts at the average');
  near(b.over.width, 50 / 1.68, 'and runs to what is spent');
}
eq(paceBar({ cur: 50, avg: 100, pace: 30, share: 0.4, running: false }).paceAt, null, 'no pace tick on a closed period');
eq(paceBar({ cur: 50, avg: 100, pace: 30, share: 0.99, running: true }).paceAt, null, 'none on the last day either — it would sit on the average');
eq(paceBar({ cur: 50, avg: 100, pace: 99, share: 0.5, running: true }).paceAt, null, 'none when the pace is all but the average');
eq(paceBar({ cur: 50, avg: 100, pace: 0, share: 0.5, running: true }).paceAt, null, 'none at zero');
{
  const b = paceBar({ cur: 0, avg: 0, pace: null, share: 0.5, running: true });
  ok(Number.isFinite(b.fill) && Number.isFinite(b.avgAt), 'all-zero stays finite');
}

/* ---- comparePeriods ---- */
{
  const keys = ['2026-08', '2026-09', '2026-10', '2026-11', '2026-12'];
  const shiftPeriod = (p, n) => keys[keys.indexOf(p) + n];
  const ends = { '2026-08': '2026-08-21', '2026-09': '2026-09-21', '2026-10': '2026-10-21', '2026-11': '2026-11-21', '2026-12': '2026-12-21' };
  const periodRange = p => ({ start: null, end: ends[p] });
  const all = () => true;
  const today = '2026-12-04';
  eq(comparePeriods({ period: '2026-12', n: 3, shiftPeriod, periodRange, covered: all, today }),
    ['2026-11', '2026-10', '2026-09'], 'the three before, newest first');
  eq(comparePeriods({ period: '2026-12', n: 3, shiftPeriod, periodRange, covered: q => q >= '2026-10', today }),
    ['2026-11', '2026-10'], 'a period before the data starts is left out — no data, not zero');
  eq(comparePeriods({ period: '2026-12', n: 3, shiftPeriod, periodRange, covered: q => q !== '2026-10', today }),
    ['2026-11', '2026-09'], 'a month never imported is left out too, not averaged in as R0');
  eq(comparePeriods({ period: '2026-12', n: 3, shiftPeriod, periodRange, covered: () => false, today }), [], 'no transactions at all: nothing to compare');
  eq(comparePeriods({ period: '2026-12', n: 3, shiftPeriod, periodRange, covered: all, today: '2026-11-10' }),
    ['2026-10', '2026-09'], 'a period still running (seen from a later page) is only part of a period — left out');
}

/* ---- sameDayIn ---- */
{
  const oct = { start: '2026-09-22', end: '2026-10-21' };   // 30 days
  const nov = { start: '2026-10-22', end: '2026-11-21' };   // 31 days
  eq(sameDayIn(nov, 0, false), '2026-10-22', 'day 0 is the start');
  eq(sameDayIn(nov, 12, false), '2026-11-03', 'day 12 is twelve days in');
  eq(sameDayIn(oct, 30, false), '2026-10-21', 'past a shorter period\'s end: its end');
  eq(sameDayIn(nov, 29, false), '2026-11-20', 'day 29 of 31 is the 20th');
  eq(sameDayIn(nov, 29, true), '2026-11-21', 'but the LAST day of this period is the END of the earlier one');
}

/* ---- usualLine ---- */
eq(usualLine([]), [], 'no earlier periods, no usual line');
eq(usualLine([[0, 10, 20], [0, 30, 40]]), [0, 20, 30], 'day by day, the mean of the earlier periods');

console.log(`spend-pace: ${checks} checks passed`);
