'use strict';
/* S8 (December 2026 audit) — three calendar months hold three salaries, also
   when the window ends on the last day of a month.

   On a pay cycle the Debt page's monthly income averages the three calendar
   months up to the last complete period. The far end was "the same day three
   months back": from 30 June that is 30 March, so the window opened on
   31 March and took that month-end's salary as well. Four salaries over three
   months read 13 333 for a household on 10 000, and the debt-to-income ratio
   beside it a quarter too low, for that one week.

   Made-up household: 10 000 paid on the last day of every month, weekly periods
   anchored so that one of them ends on the day each case names.

     node tests/income-window-month-end.test.cjs */
const assert = require('assert');
const { stubObsidian, makeCtx, loadInto } = require('./helpers/harness.cjs');
stubObsidian();
const { atAuditDate } = require('./_audit-seed.cjs');

let checks = 0;
const eq = (a, b, m) => { assert.deepStrictEqual(a, b, m); checks++; };

const B = 'Budget';
const iso = t => t.toISOString().slice(0, 10);
const HEAD = '---\nkind: transactions\n---\n\n| Date | Description | Category | Amount | Excluded | Note | Split |\n|---|---|---|---:|---|---|---|\n';

/* `payday(y, m)` is the ISO date the salary of that month lands on. */
function vault(periodEnd, payday) {
  const anchor = iso(new Date(Date.parse(periodEnd) - 6 * 864e5));
  const files = {
    [`${B}/Settings.md`]: `---\nmonth_start_day: 1\nperiod_days: 7\nperiod_anchor: ${anchor}\ncurrency: "R"\ncountry: za\n---\n`,
    [`${B}/Categories/Salary.md`]: '---\ntype: income\n---\n',
    [`${B}/Categories/Food.md`]: '---\ntype: expense\n---\n',
    [`${B}/Accounts/Cheque.md`]: '---\ntype: checking\ntx_label: "Cheque"\nbalance: 1000.00\nbalance_updated: 2027-06-01\n---\n',
  };
  for (let i = 0; i < 24; i++) {
    const y = 2025 + Math.floor((i + 6) / 12), m = (i + 6) % 12 + 1;
    const key = `${y}-${String(m).padStart(2, '0')}`;
    files[`${B}/Transactions/Cheque/${key}.md`] = `${HEAD}| ${key}-05 | Shop | Food | -100.00 |  |  |  |\n| ${payday(y, m)} | Pay | Salary | 10000.00 |  |  |  |\n`;
  }
  return { files, anchor };
}
const lastDay = (y, m) => iso(new Date(Date.UTC(y, m, 0)));

(async () => {
  const income = (periodEnd, payday) => atAuditDate(async () => {
    const { files, anchor } = vault(periodEnd, payday);
    const ctx = makeCtx(files, { budgetFolder: B });
    await loadInto(ctx);
    assert.strictEqual(ctx.periodRange(anchor).end, periodEnd, 'fixture: the period ends on the day the case names');
    return ctx.monthlyIncome(anchor);
  }, '2027-06-20');

  /* ---- 1. the reported shape, and every short month ---- */
  for (const end of ['2026-06-30', '2026-04-30', '2026-09-30', '2026-11-30', '2027-02-28']) {
    eq(await income(end, lastDay), { income: 10000, months: 3, complete: true },
      `salary on the last day, window ending ${end}: three salaries over three months, not four`);
  }

  /* ---- 2. controls that were right before and must stay right ---- */
  for (const end of ['2026-07-31', '2026-06-29', '2026-07-01', '2026-03-30', '2026-10-15']) {
    eq((await income(end, lastDay)).income, 10000, `CONTROL: window ending ${end}`);
  }
  const the25th = (y, m) => `${y}-${String(m).padStart(2, '0')}-25`;
  for (const end of ['2026-06-30', '2027-02-28', '2026-06-25', '2026-06-24']) {
    eq((await income(end, the25th)).income, 10000, `CONTROL: salary on the 25th, window ending ${end}`);
  }

  console.log(`PASS income-window-month-end — a window ending on a month's last day is three whole months (${checks} checks)`);
})().catch(e => { console.error(e); process.exit(1); });
