'use strict';
/* budgetSpentByDay(p, dates) — the Budget page chart's running total.

   The chart draws, for every day of a period, what budgetUsed(p, { today })
   would print in the "Total spent" card on that day. Asking budgetUsed once
   per day per period cost ~240 ms for a year of history on the real
   household (4 Dec 2026), and this app keeps no figure across an edit
   (src/render-pass.js), so the running total is taken from ONE stamped
   ledger per period cut at each day instead — the same tally, the same
   assume-spent provision, the same budgetSpent rule.

   This suite pins that it IS the same figure: for every day of the fixture
   period, budgetSpentByDay equals budgetUsed(p, { today: day }).spent, and
   the period's last day equals budgetUsed(p).spent. The household carries
   the shapes that move "spent": an assume-spent row overrun part-way through,
   a set-aside transfer, a refund, an excluded row and an income row.

     node tests/budget-spent-by-day.test.cjs */

const assert = require('assert');
const { stubObsidian, makeCtx, loadInto } = require('./helpers/harness.cjs');
stubObsidian();
const { pinClock } = require('./helpers/figures.cjs');

let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const near = (a, b, m) => { assert.ok(Math.abs(a - b) < 0.005, `${m} (${a} vs ${b})`); checks++; };

const B = 'Budget';
const TX_FM = 'tags: [finance, finance/budget, finance/budget/transactions]';
const HEAD = `---\n${TX_FM}\n---\n\n| Date | Description | Category | Amount | Excluded | Note | Split |\n|---|---|---|---:|---|---|---|\n`;
const line = r => `| ${r[0]} | ${r[1]} | ${r[2]} | ${r[3].toFixed(2)} | ${r[4] || ''} |  |  |\n`;

const files = {
  [`${B}/Settings.md`]: '---\nmonth_start_day: 1\ncurrency: "R"\ncountry: za\n---\n',
  [`${B}/Categories/Salary.md`]: '---\ntype: income\n---\n',
  [`${B}/Categories/Groceries.md`]: '---\ntype: expense\n---\n',
  [`${B}/Categories/Rent.md`]: '---\ntype: expense\nassume_spent: true\n---\n',
  [`${B}/Categories/Saving.md`]: '---\ntype: savings\n---\n',
  [`${B}/Categories/Fun.md`]: '---\ntype: expense\n---\n',
  [`${B}/Accounts/Cheque.md`]: '---\ntype: checking\ntx_label: "Cheque"\nbalance: 1000.00\nbalance_updated: 2026-07-01\n---\n',
  [`${B}/Budgets/2026-07.md`]: '---\nkind: budget\n---\n\n| Category | Type | Amount | Notes |\n|---|---|---:|---|\n'
    + '| Salary | income | 30000.00 | |\n| Groceries | expense | 3000.00 | |\n| Rent | expense | 9000.00 | |\n'
    + '| Saving | savings | 2000.00 | |\n| Fun | expense | 500.00 | |\n',
  [`${B}/Transactions/Cheque/2026-07.md`]: HEAD + [
    ['2026-07-01', 'Payroll', 'Salary', 30000],
    ['2026-07-02', 'Checkers', 'Groceries', -800],
    ['2026-07-04', 'Checkers refund', 'Groceries', 120],
    ['2026-07-05', 'Rent part', 'Rent', -4000],
    ['2026-07-09', 'To savings', 'Saving', -2000],
    ['2026-07-12', 'Rent rest', 'Rent', -6000],
    ['2026-07-15', 'Refunded gift', 'Fun', -400, 'yes'],
    ['2026-07-20', 'Movies', 'Fun', -350],
    ['2026-07-31', 'Pick n Pay', 'Groceries', -1100],
  ].map(line).join(''),
};

(async () => {
  const ctx = makeCtx(files);
  const S = await loadInto(ctx);
  ok(typeof ctx.budgetSpentByDay === 'function', 'period.js publishes budgetSpentByDay');

  const days = [];
  for (let d = 1; d <= 31; d++) days.push(`2026-07-${String(d).padStart(2, '0')}`);

  /* A closed period (the clock is after it) and the same period running. */
  for (const today of ['2026-08-10', '2026-07-14']) {
    const restore = pinClock(today);
    try {
      S.period = '2026-07';
      const got = ctx.budgetSpentByDay('2026-07', days);
      ok(Array.isArray(got) && got.length === days.length, `one figure per day asked (clock ${today})`);
      days.forEach((d, i) => {
        near(got[i], ctx.budgetUsed('2026-07', { today: d }).spent, `${d}: the card's own figure on that day (clock ${today})`);
      });
      if (today > '2026-07-31') near(got[got.length - 1], ctx.budgetUsed('2026-07').spent, 'the last day is the whole period');
      /* Values, so the two cannot pass by agreeing on a wrong rule. */
      /* Rent is assume-spent: its R9 000 counts as spent from day one until
         real rent overruns it — the card's own rule, not the chart's. */
      near(got[0], 9000, 'day 1: the salary is not spend; rent\'s provision is');
      near(got[1], 9800, 'day 2: plus the groceries');
      near(got[11] >= got[4] ? 1 : 0, 1, 'a running total never falls when nothing is refunded across it');
    } finally { restore(); }
  }
  ok(ctx.budgetSpentByDay('2026-07', []).length === 0, 'no days asked, none answered');

  /* The Budget page's unsaved draft, as budgetUsed takes it: Rent typed up to
     R12 000 and not saved moves the chart with the tile. */
  {
    const restore = pinClock('2026-08-10');
    try {
      const draft = S.budgets['2026-07'].map(b => (b.category === 'Rent' ? { ...b, amount: 12000 } : b));
      const got = ctx.budgetSpentByDay('2026-07', days, { rows: draft });
      near(got[0], 12000, 'day 1 reads the draft\'s provision, not the saved one');
      days.forEach((d, i) => near(got[i], ctx.budgetUsed('2026-07', { today: d, rows: draft }).spent, `${d}: the tile's figure over the same draft`));
    } finally { restore(); }
  }

  console.log(`budget-spent-by-day: ${checks} checks passed`);
})().catch(e => { console.error(e); process.exit(1); });
