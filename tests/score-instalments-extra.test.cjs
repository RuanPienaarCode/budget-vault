'use strict';
/* B1 (ponytail audit 2026-12-04). The Score's debt instalments are what the
   Debts page, the cash forecast and debt-math call a debt's monthly figure:
   Payment PLUS Extra (debtMonthly, src/committed.js). The Score summed Payment
   alone, so Payment 10 000 + Extra 5 000 on 30 000 income read 33% on the
   Score and 50% on Debts, and an Extra-only debt counted as "no stated
   payment" (null, full marks).

     node tests/score-instalments-extra.test.cjs */
const assert = require('assert');
const { stubObsidian, makeCtx, loadInto } = require('./helpers/harness.cjs');
stubObsidian();
const { atAuditDate } = require('./_audit-seed.cjs');
const { debtMonthly } = require('../src/committed');

let checks = 0;
const near = (a, b, m) => { assert.ok(a !== null && Math.abs(a - b) < 1e-9, `${m} (got ${a}, want ${b})`); checks++; };

const B = 'Budget';
const MONTHS = ['2026-02', '2026-03', '2026-04', '2026-05', '2026-06', '2026-07'];
const HEAD = '---\nkind: debts\n---\n\n| Name | Lender | Type | Balance | Original | Rate | Payment | Extra | Start date | Category | Status | Notes | Currency |\n|---|---|---|---:|---:|---:|---:|---:|---|---|---|---|---|\n';
const debt = (pay, extra) => `| Car | Bank A | vehicle | 80000.00 | 90000.00 | 10.00 | ${pay}.00 | ${extra}.00 | 2024-01-01 | | active | | |\n`;
function vault(debtRow) {
  const f = {
    [`${B}/Settings.md`]: '---\nmonth_start_day: 1\ncurrency: "R"\ncountry: za\n---\n',
    [`${B}/Categories/Salary.md`]: '---\ntype: income\n---\n',
    [`${B}/Accounts/Cheque.md`]: '---\ntype: checking\nbalance: 9000.00\nbalance_updated: 2026-08-01\ntx_label: "Cheque"\n---\n',
    [`${B}/Debts.md`]: HEAD + debtRow,
  };
  for (const m of MONTHS) f[`${B}/Transactions/Cheque/${m}.md`] = `---\nkind: transactions\n---\n\n| Date | Description | Category | Amount | Excluded | Note | Split |\n|---|---|---|---:|---|---|---|\n| ${m}-01 | Salary | Salary | 30000.00 | | | |\n`;
  return f;
}
async function share(row) {
  const ctx = makeCtx(vault(row), { budgetFolder: B, settings: { month_start_day: 1, currency: 'R', country: 'za' } });
  await loadInto(ctx);
  ctx.S.period = '2026-08';
  return ctx.healthSnapshot().metrics.instalmentShare;
}

atAuditDate(async () => {
  const income = 30000;
  near(await share(debt(5000, 5000)), debtMonthly({ payment: 5000, extra: 5000 }) / income, 'Payment 5000 + Extra 5000 is 10000 a month over income');
  near(await share(debt(10000, 5000)), 0.5, 'Payment 10000 + Extra 5000 is 15000 of 30000, as the Debts page says');
  near(await share(debt(0, 4000)), 4000 / income, 'an Extra-only debt states a monthly figure, it is not "no stated payment"');
  console.log(`PASS score-instalments-extra (${checks} checks)`);
}, '2026-08-15').catch(e => { console.error(e); process.exit(1); });
