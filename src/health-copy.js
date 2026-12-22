'use strict';
/* Wording the Score page and the Dashboard's Financial health card both say,
   kept in one place so the two cannot word one fact two ways. Pure of the DOM:
   the caller hands in `money` (the page's formatter) and `loc` (locale()), so a
   guard test drives it from bare node. The arithmetic stays in health-math.js —
   this only chooses a sentence for a gap scoreBreakdown already measured. */

const i18n = require('./i18n');
const { FULL_MARKS } = require('./health-math');
const { decimalText } = require('./locale');
const { isoDayNumber: dayNum } = require('./dates');

/* Years of income, to one place like the months of cover beside it (two places
   sat beside one, "2,40 years" by "3,9 months": 2026-10-20 audit D1-15). One
   place must not round a household UP onto the target it has not reached:
   2,96 years printed "3,0 years" beside a gap saying "to reach 3 years". Short
   of the target, a reading that would land on it is cut to the place below. */
function yearsNumber(v, loc) {
  const target = FULL_MARKS.netWorthMultiple;
  return v < target && Math.round(v * 10) / 10 >= target
    ? decimalText(Math.floor(v * 10) / 10, 1, loc) : decimalText(v, 1, loc);
}

/* The one concrete step for a pillar's gap (`pillar.gap` from scoreBreakdown),
   or '' where the vault cannot name one. Each sentence names the income its
   figure was measured against (2026-10-20 audit, M1-05/M1-06): the saving and
   net-worth gaps are shares of BUDGET income, the trim is all spending — fixed
   bills included — against HOUSEHOLD income. Moved verbatim from views/score.js
   so the Dashboard's "most points lost" line says what the Score page says. */
function gapSentence(g, { money, target }) {
  if (!g) { return ''; }
  const amount = money(g.amount, 0);
  return g.kind === 'fund' ? i18n.t('dash.health.why.fixFund', { amount, target })
    : g.kind === 'monthly' ? i18n.t('score.gap.fixMonthly', { amount, pct: Math.round(FULL_MARKS.savingsRate * 100) })
      : g.kind === 'interest' ? i18n.t('dash.health.why.fixInterest', { amount })
        : g.kind === 'trim' ? i18n.t('score.gap.fixTrim', { amount, pct: Math.round(FULL_MARKS.consumptionFloor * 100) })
          : i18n.t('score.gap.fixBuild', { amount, times: FULL_MARKS.netWorthMultiple });
}

/* The trailing periods the averages left out because their statements stop
   before the period ended (healthSnapshot's `incompletePeriods`), as one short
   clause, or '' when none were (2026-11-25 audit, NUM-2). health-data.js has
   named them since L1-04, and no surface read the list: the card said
   "Averaged over your last 5 completed periods" under a hero presenting the
   sixth as finished. `nameOf` is the caller's period namer (periodMonthName);
   `count` picks the plural, as i18n.t() reads it off `count` alone. */
function leftOutClause(incompletePeriods, nameOf) {
  const list = incompletePeriods || [];
  if (!list.length) { return ''; }
  const names = list.map(p => (typeof nameOf === 'function' ? nameOf(p.period) : p.period));
  return i18n.t('dash.health.leftOut', { periods: names.join(', '), count: list.length });
}

/* "Averaged over your last completed period · July 2026 (Jun 23 – Jul 22, 2026)":
   the page's own sentence, then WHICH periods it read (D1, December 2026 audit).
   The only month the health card named was the one it had left out, so with
   August on screen the card read as August's, under a hero giving August a
   different "budget used". One period is named the way the card's left-out
   clause names it, with its dates; several by the dates they run between, since
   six names would bury the figure, and in separate ranges where a period between them
   was not averaged: one range across it would claim it was. `averaged` is
   healthSnapshot's `averagedPeriods`; `rangeTitle` is period.js's. */
function averagedLine(sentence, averaged, { nameOf, rangeTitle }) {
  const list = averaged || [];
  if (!list.length) { return sentence; }
  const runs = [];
  for (const p of list) {
    const last = runs[runs.length - 1];
    if (last && dayNum(p.start) === dayNum(last.end) + 1) { last.end = p.end; } else { runs.push({ start: p.start, end: p.end }); }
  }
  const dates = runs.map(r => rangeTitle(r.start, r.end)).join('; ');
  return `${sentence} · ${list.length === 1 ? `${nameOf(list[0].period)} (${dates})` : dates}`;
}

module.exports = { yearsNumber, gapSentence, leftOutClause, averagedLine };
