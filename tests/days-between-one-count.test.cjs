'use strict';
/* Whole days between two ISO dates is counted in ONE place — dates.js.

   committed.js and savings-math.js each carried their own daysBetween: the
   first a three-line wrapper that turned dates.js's null into 0, the second a
   full reimplementation in LOCAL midnight with a Math.round to hide the DST
   hour. Two copies of a day count is how two pages come to disagree by one day
   in a month with a clock change, so both now call the canonical one and keep
   only their own policy for "unusable" (0 in committed.js, null in
   savings-math.js — each caller's existing answer, not a new one).

   The old implementations are copied here as ORACLES and compared over every
   boundary that could tell them apart: month ends, a leap day, a year turn,
   both orderings, and unusable input. They are driven through the exported
   seams that use them — whatsLeft().days (committed) and totalReturn()
   .years / .gapDays (savings-math) — because neither helper is exported.

   One deliberate pin on the way: the old savings-math count answered null for
   a month 13, a day 0 or a day 32 (new Date() was Invalid) where dates.js
   would have rolled it into a real date. A typed `inception_date: 2025-13-05`
   must still read "no annualised figure", not a figure measured from a
   January that was never written, so savings-math keeps that gate.

     node tests/days-between-one-count.test.cjs */

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { whatsLeft } = require('../src/committed');
const { totalReturn } = require('../src/savings-math');

let checks = 0;
const eq = (a, b, m) => { assert.deepStrictEqual(a, b, m); checks++; };

/* ---- oracles: the two replaced bodies, verbatim ---- */
const ISO = /^\d{4}-\d{2}-\d{2}$/;
const oldSavings = (fromIso, toIso) => {
  if (!ISO.test(fromIso || '') || !ISO.test(toIso || '')) return null;
  const a = new Date(`${fromIso}T00:00:00`), b = new Date(`${toIso}T00:00:00`);
  if (isNaN(a.getTime()) || isNaN(b.getTime())) return null;
  return Math.round((b.getTime() - a.getTime()) / 86400000);
};
const { daysBetween: canonical } = require('../src/dates');
const oldCommitted = (a, b) => { const n = canonical(a, b); return n === null ? 0 : n; };

/* ---- the dates under test ---- */
const DATES = [
  '2024-01-01', '2024-02-28', '2024-02-29', '2024-03-01', '2024-12-31', '2025-01-01',
  '2025-02-28', '2025-03-01', '2025-03-30', '2025-03-31', '2025-10-26', '2025-10-27',
  '2026-02-28', '2026-03-01', '2026-08-11', '2026-10-14', '2026-12-31', '2027-01-01',
];
const JUNK = ['', null, undefined, 'x', '2025-1-5', '2025-13-05', '2025-00-10', '2025-01-00', '2025-01-32'];

/* ---- committed.js: days left, inclusive, 0 on an unusable end ---- */
const accounts = [{ name: 'Cheque', type: 'checking', dated: true, inBudget: true, implied: 1000 }];
const daysLeft = (today, periodEnd) => whatsLeft({ accounts, services: [], debts: [], rows: [], periodStart: '2024-01-01', periodEnd, today }).days;
const oldDaysLeft = (today, periodEnd) => {
  const now = ISO.test(today || '') ? today : null;
  return now ? (now <= periodEnd ? oldCommitted(now, periodEnd) + 1 : 0) : null;
};
for (const t of [...DATES, ...JUNK]) {
  for (const e of [...DATES, ...JUNK, 'garbage']) {
    eq(daysLeft(t, e), oldDaysLeft(t, e), `committed days left ${t} -> ${e}`);
  }
}

/* ---- savings-math.js: years (inception -> today) and gapDays ---- */
const A = (inception) => ({ balance: 1500, starting_amount: 1000, inception_date: inception });
const yearsOf = (inception, today) => totalReturn(A(inception), [], () => 'contribution', { today }).years;
const oldYears = (inception, today) => {
  if (!ISO.test(inception || '')) return null;
  const d = oldSavings(inception, today);
  return d !== null && d > 0 ? d / 365.2425 : null;
};
for (const i of [...DATES, ...JUNK]) {
  for (const t of DATES) {
    eq(yearsOf(i, t), oldYears(i, t), `savings years ${i} -> ${t}`);
  }
}

/* gapDays: the opening date against the first record, both orderings. */
const row = (date) => ({ date, amount: 100, cat: '', desc: 'x' });
const typeOf = () => 'contribution';
const gapOf = (inception, first) => totalReturn(A(inception), [row(first)], typeOf, { today: '2027-06-01' });
for (const i of DATES) {
  for (const f of DATES) {
    const r = gapOf(i, f);
    const g = oldSavings(i, f);
    const expected = g !== null && (g > 45 || g < 0) ? g : null;
    eq(r.gapDays, expected, `savings gapDays ${i} opened, first record ${f}`);
  }
}

/* ---- structure: no second implementation left behind ---- */
const src = (f) => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');
assert.ok(!/T00:00:00/.test(src('savings-math.js')), 'savings-math.js no longer counts days in local midnight');
assert.ok(!/function daysBetween\b/.test(src('committed.js')), 'committed.js has no daysBetween of its own');
assert.ok(!/function daysBetween\b/.test(src('savings-math.js')), 'savings-math.js has no daysBetween of its own');
checks += 3;

console.log(`PASS days-between-one-count.test.cjs (${checks} checks)`);
