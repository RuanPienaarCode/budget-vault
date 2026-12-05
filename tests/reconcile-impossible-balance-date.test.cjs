'use strict';
/* A BALANCE DATE THAT NAMES NO DAY places no window.

   reconcile() gated `balance_updated` on the SHAPE of an ISO date
   (/^\d{4}-\d{2}-\d{2}$/) and then used it as the lower edge of "rows since the
   balance was confirmed". `2026-02-30` and `2026-04-31` pass the shape and name
   no day, so a typo'd confirmation date produced a confident 'drift' with an
   implied balance — for an account whose window nothing could place. Measured
   before the fix, balance 1000 confirmed "2026-02-30", rows 2026-02-10 -100 and
   2026-03-01 -50, today 2026-06-01:

     { state: 'drift', implied: 950, since: [2026-03-01 -50] }

   while the same account confirmed on the real 2026-02-03 implies 850. The
   first figure silently dropped a row that sits AFTER any date February could
   have had, on the strength of a date that never happened.

   The same impossible date was already refused a few lines further on (a
   confirmation dated in the future folds into 'no-date'); this closes the
   other door into the same state. isRealIsoDate is the helper the BALANCE date
   was always meant to go through — it is imported at the top of reconcile.js.
     node tests/reconcile-impossible-balance-date.test.cjs
*/
const assert = require('assert');
const { reconcile } = require('../src/reconcile');

let checks = 0;
const eq = (a, b, m) => { assert.deepStrictEqual(a, b, m); checks++; };

const rows = [{ date: '2026-02-10', amount: -100 }, { date: '2026-03-01', amount: -50 }];
const TODAY = '2026-06-01';

for (const bad of ['2026-02-30', '2026-04-31', '2026-02-29', '2026-13-01', '2026-00-10', '2026-06-00']) {
  eq(reconcile({ balance: 1000, balance_updated: bad }, rows, TODAY), { state: 'no-date' },
    `${bad} names no day, so it is 'no-date' and not a drift with an invented window`);
}

/* Negative controls: a real date still places the window, and a leap day is real. */
eq(reconcile({ balance: 1000, balance_updated: '2026-02-03' }, rows, TODAY).implied, 850,
  'a real confirmation date still places the window (control)');
eq(reconcile({ balance: 1000, balance_updated: '2028-02-29' }, [], '2028-06-01').state, 'no-tx',
  '2028-02-29 is a real day: it is read as a date (no rows to place), not refused as no-date');
eq(reconcile({ balance: 1000 }, rows, TODAY), { state: 'no-date' }, 'a missing date is still no-date');

console.log(`PASS tests/reconcile-impossible-balance-date.test.cjs (${checks} checks)`);
