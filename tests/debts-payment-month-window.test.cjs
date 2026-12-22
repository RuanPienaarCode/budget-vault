'use strict';
/* A monthly instalment is measured against a month, on every pay cycle.

   The Debts page's payment bar set a MONTHLY instalment beside what was paid
   in one PERIOD. On a payday month those are the same length. On a 7- or
   14-day cycle they are not: a household paying 1 000 every week toward 4 000
   a month read "R 3 000 short this period" every week, and one that had paid
   in full a fortnight earlier read the whole instalment as short (22 Dec 2026
   audit, S7).

   On an interval cycle the bar now covers the month up to the period's end, or
   to today while it runs. Not the calendar month: that would call the same
   household short from the 1st until its pay day, the same false alarm moved.
   The payday month is untouched, and section 5 holds it so.

   Synthetic figures, real loader, real view, clock pinned.

     node tests/debts-payment-month-window.test.cjs */

const assert = require('assert');
const { B, tx, base, textOf, pinClock, mountFor } = require('./helpers/dash-audit.cjs');

let checks = 0;
const failures = [];
const ok = (c, m) => { assert.ok(c, m); checks++; };
async function section(id, fn) {
  try { await fn(); console.log(`  ok   ${id}`); } catch (e) { failures.push(id); console.log(`  FAIL ${id}: ${e.message}`); }
}

const DEBTS = '---\nkind: debts\n---\n\n'
  + '| Name | Lender | Type | Balance | Original | Rate | Payment | Extra | Start date | Category | Status | Notes |\n'
  + '|---|---|---|---:|---:|---:|---:|---:|---|---|---|---|\n'
  + '| Car | Bank | vehicle | 90000.00 | 120000.00 | 11.00 | 4000.00 | 0.00 | 2024-01-25 | Car loan | active | |\n';

/* 2 November 2026 is a Monday; the weekly periods run Monday to Sunday. */
async function bar(payments, { today, period, days = 7 }) {
  const unpin = pinClock(today);
  try {
    const files = { ...base(days ? `period_days: ${days}\nperiod_anchor: 2026-11-02\n` : ''), [`${B}/Debts.md`]: DEBTS };
    const months = {};
    for (const [date, amount] of payments) (months[date.slice(0, 7)] ??= []).push([date, 'CAR FINANCE', 'Car loan', -amount]);
    for (const [m, rows] of Object.entries(months)) files[`${B}/Transactions/Cheque/${m}.md`] = tx(rows);
    const M = await mountFor(files, { period });
    M.ctx.renderDebts();
    return textOf(M.nodes.get('#debtPayments')).replace(/[\u00a0\u202f]/g, ' ').replace(/,00/g, '');
  } finally { unpin(); }
}

(async () => {
await section('1. paying every week toward a monthly instalment', async () => {
  const t = await bar([['2026-10-30', 1000], ['2026-11-06', 1000], ['2026-11-13', 1000], ['2026-11-20', 1000]],
    { today: '2026-11-20', period: '2026-11-16' });
  ok(/Paid in full/.test(t), `4 x 1 000 in the month is the instalment: ${t}`);
  ok(!/short/.test(t), 'nothing is short');
  ok(/R 4 000 paid of the R 4 000 you track by category over the past month/.test(t), `and the total names its window: ${t}`);
});

await section('2. paid in full two weeks ago, across the month end', async () => {
  const t = await bar([['2026-09-25', 4000], ['2026-10-25', 4000]], { today: '2026-11-04', period: '2026-11-02' });
  ok(/Paid in full/.test(t), `the instalment of 25 October still covers the week of 2 November: ${t}`);
  ok(!/extra/.test(t), 'and September\'s is not counted with it');
});

await section('3. really short is still short, and says over what', async () => {
  const t = await bar([['2026-10-30', 1000], ['2026-11-06', 1000]], { today: '2026-11-20', period: '2026-11-16' });
  ok(/R 2 000 short over the past month/.test(t), `two of four weekly payments: ${t}`);
  ok(!/this period/.test(t), `no line still says "this period": ${t}`);
});

await section('4. each month\'s own payment, once', async () => {
  const paid = [['2026-08-31', 4000], ['2026-09-30', 4000], ['2026-10-31', 4000], ['2026-11-30', 4000]];
  for (const [today, period] of [['2026-10-31', '2026-10-26'], ['2026-11-29', '2026-11-23'], ['2026-11-30', '2026-11-30']]) {
    const t = await bar(paid.filter(([d]) => d <= today), { today, period });
    ok(/Paid in full/.test(t) && !/extra/.test(t), `month-end payer read on ${today}: ${t}`);
  }
  const past = await bar([['2026-09-25', 4000], ['2026-10-25', 4000], ['2026-11-25', 4000]], { today: '2026-12-20', period: '2026-11-02' });
  ok(/Paid in full/.test(past) && !/extra/.test(past), `a past week is read at its own end, not today: ${past}`);
  const fortnight = await bar([['2026-10-25', 4000]], { today: '2026-11-04', period: '2026-11-02', days: 14 });
  ok(/Paid in full/.test(fortnight), `a 14-day cycle too: ${fortnight}`);
});

await section('5. CONTROL: a monthly budget is unchanged', async () => {
  const w = { today: '2026-11-20', period: '2026-11', days: 0 };
  const short = await bar([['2026-10-25', 4000], ['2026-11-06', 1000]], w);
  ok(/R 3 000 short this period/.test(short), `the period's own payments, in the same words: ${short}`);
  ok(/R 1 000 paid of the R 4 000 you track by category this period\./.test(short), `and the same total line: ${short}`);
  const full = await bar([['2026-11-06', 4000]], w);
  ok(/Paid in full/.test(full), `paid is paid: ${full}`);
});

console.log(`debts-payment-month-window: ${checks} checks${failures.length ? `, ${failures.length} FAILED: ${failures.join(', ')}` : ''}`);
if (failures.length) process.exit(1);
console.log('PASS debts-payment-month-window');
})();
