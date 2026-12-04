'use strict';
/* B2 + B3 (ponytail audit 2026-12-04).
   B2: pass-through pairs were matched only inside the window, so with
   month_start_day 23 an excluded -5000 on 22 Oct and +5000 on 23 Oct (two
   periods) showed consumption 5000 in the first period. Pairing now reads
   14 days either side of the window and keeps only rows dated inside it.
   B3: pairing had no date tie, so an excluded -5000 on 2 Oct and +5000 on
   28 Oct cancelled. Legs more than 5 days apart no longer pair; among
   several candidates the closest in date wins.

     node tests/passthrough-pairs-window.test.cjs */
const assert = require('assert');
const { stubObsidian, makeCtx, loadInto } = require('./helpers/harness.cjs');
stubObsidian();
const { atAuditDate } = require('./_audit-seed.cjs');
const { stamp, tally, LENSES } = require('../src/ledger');

let checks = 0;
const eq = (a, b, m) => { assert.deepStrictEqual(a, b, m); checks++; };

/* ---- B3: pure ---- */
const env = { catType: c => (c === 'Gifts' ? 'expense' : null), catKnown: c => c === 'Gifts' };
const g = (label, date, amount) => ({ label, date, desc: 'x', cat: 'Gifts', amount, excluded: true });
/* Counted as the number of legs dropped: unpaired legs in one category net each
   other in a tally, so the spend figure alone would hide the difference. */
const spent = rows => (stamp(rows, env).some(x => x.passthrough) ? 0 : 5000);
eq(spent([g('Card', '2026-10-02', -5000), g('Cheque', '2026-10-28', 5000)]), 5000, '28 days apart: unrelated, stays consumption');
eq(spent([g('Card', '2026-10-02', -5000), g('Cheque', '2026-10-03', 5000)]), 0, '1 day apart: one movement, cancels');
eq(spent([g('Card', '2026-10-02', -5000), g('Cheque', '2026-10-07', 5000)]), 0, 'exactly 5 days apart still pairs');
eq(spent([g('Card', '2026-10-02', -5000), g('Cheque', '2026-10-08', 5000)]), 5000, '6 days apart does not');
{
  /* closest wins: the 3 Oct inflow pairs with the 2 Oct outflow, leaving the 6 Oct one as spending-free inflow
     and the 30 Sep outflow unpaired */
  const rows = [g('Card', '2026-09-30', -5000), g('Card', '2026-10-02', -5000), g('Cheque', '2026-10-03', 5000)];
  const s = stamp(rows, env);
  eq(s.map(x => x.passthrough), [false, true, true], 'the closest-dated leg is the one paired');
}

/* ---- B2: through the real loader, month_start_day 23 ---- */
const B = 'Budget';
const table = rows => '---\nkind: transactions\n---\n\n| Date | Description | Category | Amount | Excluded | Note | Split |\n|---|---|---|---:|---|---|---|\n' + rows.join('\n') + '\n';
const files = {
  [`${B}/Settings.md`]: '---\nmonth_start_day: 23\ncurrency: "R"\ncountry: za\n---\n',
  [`${B}/Categories/Gifts.md`]: '---\ntype: expense\n---\n',
  [`${B}/Accounts/Cheque.md`]: '---\ntype: checking\nbalance: 9000.00\nbalance_updated: 2026-11-01\ntx_label: "Cheque"\n---\n',
  [`${B}/Accounts/Savings.md`]: '---\ntype: savings\nbalance: 9000.00\nbalance_updated: 2026-11-01\ntx_label: "Savings"\n---\n',
  [`${B}/Transactions/Cheque/2026-10.md`]: table(['| 2026-10-22 | Move | Gifts | -5000.00 | yes | | |']),
  [`${B}/Transactions/Savings/2026-10.md`]: table(['| 2026-10-23 | Move | Gifts | 5000.00 | yes | | |']),
};
atAuditDate(async () => {
  const ctx = makeCtx(files, { budgetFolder: B, settings: { month_start_day: 23, currency: 'R', country: 'za' } });
  await loadInto(ctx);
  ctx.S.period = '2026-11';
  const first = ctx.ledger('2026-09-23', '2026-10-22');
  const second = ctx.ledger('2026-10-23', '2026-11-22');
  eq(first.length, 1, 'the window holds only its own row');
  eq(second.length, 1, 'the next window holds only its own row');
  eq(tally(first, LENSES.HOUSEHOLD).spendByCat.Gifts || 0, 0, 'first period: the outflow leg is paired with the next period\'s inflow');
  eq(tally(second, LENSES.HOUSEHOLD).spendByCat.Gifts || 0, 0, 'second period: nothing either');
  console.log(`PASS passthrough-pairs-window (${checks} checks)`);
}, '2026-11-10').catch(e => { console.error(e); process.exit(1); });
