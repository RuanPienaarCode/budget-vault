'use strict';
/* The Score's "Where the money went" says what its Spent does not take off (B2,
   December 2026 audit).

   Buy something for 3 000 and return it: the Dashboard, the Budget page and the
   Report print the same gross Spent and each adds "R 3 000 in refunds not taken
   off this figure". The Score printed the figure and no such line, so the
   household read as over its budget with nothing to say the money had come back.
   Gross spending itself is ADR-0005's choice and does not change.

   Pinned over a made-up household, real loader, real views, clock pinned:
     1. the Score names the refund, in the Dashboard's words and to its figure;
     2. Spent itself has not moved;
     3. no refund, or one under R 1: no line (NEGATIVE CONTROL).

     node tests/score-names-refunds.test.cjs */

const assert = require('assert');
const { B, base, tx, account, find, textOf, mountFor, pinClock } = require('./helpers/dash-audit.cjs');
const { heroQualifiers } = require('../src/views/dashboard');

let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const eq = (a, b, m) => { assert.deepStrictEqual(a, b, m); checks++; };
const plain = s => String(s || '').replace(/[\s\u00a0]+/g, ' ').trim();

const files = refund => ({
  ...base(),
  [`${B}/Accounts/Cheque.md`]: account('Cheque', { balance: '30000.00', balance_updated: '2026-09-01' }),
  [`${B}/Budgets/2026-09.md`]: '---\nkind: budget\n---\n\n| Category | Type | Amount | Notes |\n|---|---|---:|---|\n'
    + '| Salary | income | 30000.00 |  |\n| Groceries | expense | 5000.00 |  |\n',
  [`${B}/Transactions/Cheque/2026-09.md`]: tx([
    ['2026-09-01', 'EMPLOYER SALARY', 'Salary', 30000],
    ['2026-09-03', 'Corner shop', 'Groceries', -3900],
    ['2026-09-04', 'Appliance shop', 'Groceries', -3000],
    ...(refund ? [['2026-09-06', 'Appliance shop refund', 'Groceries', refund]] : []),
  ]),
});

async function on(refund, fn) {
  const unpin = pinClock('2026-09-10');
  try {
    const M = await mountFor(files(refund), { period: '2026-09' });
    M.ctx.renderScore();
    const fig = f => plain(textOf(find(M.ctx.$('#view-score'), n => n.attrs && n.attrs['data-fig'] === f)[0]));
    await fn(M.ctx, fig);
  } finally { unpin(); }
}

(async () => {
  await on(3000, async (ctx, fig) => {
    const hero = heroQualifiers(ctx.periodFigures('2026-09'), (v, d) => ctx.money(v, d)).find(q => q.key === 'netted');
    eq(plain(hero.text), 'R 3 000 in refunds not taken off this figure', 'fixture: the Dashboard names the refund');
    eq(fig('score-refunds'), `Spent · ${plain(hero.text)}`, 'the Score says the same sentence, beside the figure it is about');
    eq(fig('score-spent'), 'R 6 900', 'and Spent is still the gross figure');
  });
  for (const none of [0, 0.4]) {
    await on(none, async (ctx, fig) => {
      eq(fig('score-spent'), 'R 6 900', 'the same Spent');
      ok(fig('score-refunds') === '', `a refund of ${none}: nothing to say`);
    });
  }
  console.log(`PASS score-names-refunds (${checks} checks)`);
})().catch(e => { console.error(e); process.exit(1); });
