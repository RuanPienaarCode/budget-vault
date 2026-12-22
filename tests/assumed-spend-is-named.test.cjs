'use strict';
/* "Includes R 1 900 already spent" says WHICH budget line (D3, December 2026
   audit).

   A category marked "already spent" counts its budget as spent with no
   transaction behind it: usually last period's overspend carried forward. The
   Dashboard hero, the Budget page's Total spent and the Report all said
   "includes {amount} already spent", which reads like ordinary transactions,
   and further down the Dashboard the "Where it went" donut held that much less
   and did not say so. The figures were right; nothing named the source.

   Pinned here over a made-up household, real loader, real views, clock pinned:
     1. the hero, the Budget strip, the Report and the budget export's caveat
        all name the category;
     2. the donut says the amount is not in it, and the donut, its notes and the
        hero add up;
     3. two names at most, the largest first, then "+n"; an ordinary overspend
        that already covers its provision is not named;
     4. no provision, no sentence and no brackets (NEGATIVE CONTROL).

     node tests/assumed-spend-is-named.test.cjs */

const assert = require('assert');
const { B, base, tx, account, find, textOf, mountFor, pinClock } = require('./helpers/dash-audit.cjs');
const { createReport } = require('./helpers/report-page.cjs');
const { heroQualifiers } = require('../src/views/dashboard');

let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const eq = (a, b, m) => { assert.deepStrictEqual(a, b, m); checks++; };
const plain = s => String(s || '').replace(/[\s\u00a0]+/g, ' ').trim();

const assumed = '---\ntype: expense\ncolor: "#c0392b"\nassume_spent: true\n---\n';
const HEAD = '| Category | Type | Amount | Notes |\n|---|---|---:|---|\n';
/* `lines`: the assume-spent budget rows, [category, budgeted, really spent]. */
const files = lines => ({
  ...base(),
  ...Object.fromEntries(lines.map(([c]) => [`${B}/Categories/${c}.md`, assumed])),
  [`${B}/Accounts/Cheque.md`]: account('Cheque', { balance: '10000.00', balance_updated: '2026-09-01' }),
  [`${B}/Budgets/2026-09.md`]: `---\nkind: budget\n---\n\n${HEAD}| Groceries | expense | 3000.00 |  |\n`
    + lines.map(([c, amount]) => `| ${c} | expense | ${amount.toFixed(2)} |  |\n`).join(''),
  [`${B}/Transactions/Cheque/2026-09.md`]: tx([['2026-09-03', 'Corner shop', 'Groceries', -1200],
    ...lines.filter(l => l[2]).map(([c, , real]) => ['2026-09-04', 'Shop', c, -real])]),
});

async function on(lines, fn) {
  const unpin = pinClock('2026-09-10');
  try {
    const M = await mountFor(files(lines), { period: '2026-09' });
    M.ctx.renderDashboard();
    M.ctx.renderBudgets();
    await fn(M.ctx, M);
  } finally { unpin(); }
}
const heroSays = ctx => plain((heroQualifiers(ctx.periodFigures('2026-09'), (v, d) => ctx.money(v, d)).find(q => q.key === 'assumed') || {}).text);
const stripSays = ctx => plain(textOf(find(ctx.$('#budTotalsTop'), n => n.attrs && n.attrs['data-fig'] === 'bud-note-spent')[0]));

(async () => {
  /* ---- 1 and 2. one carried overspend ---- */
  await on([['Previous Month Overspending', 1900, 0]], async (ctx, M) => {
    const want = 'R 1 900 already spent (Previous Month Overspending)';
    eq(heroSays(ctx), `includes ${want}`, 'the hero names the budget line');
    ok(stripSays(ctx).endsWith(want), `the Budget page names it: ${stripSays(ctx)}`);
    const md = plain((await createReport(M, { json: false })).md);
    ok(md.includes(want), 'the Report names it');
    const { model } = await ctx.runBudgetExport({ mode: 'months', range: '1', includeCurrent: true, content: 'full', categories: null, includeTx: false, formats: ['csv'], folder: 'Exports' });
    ok(/already spent \(Previous Month Overspending\)$/.test(plain(model.budgets[0].caveats.find(c => c.key === 'assumed').text)), 'and so does the budget export');

    const sub = plain(textOf(ctx.$('#dashSplitSub')));
    ok(sub.includes('R 1 900 counted as already spent, not shown'), `the donut says what it leaves out: ${sub}`);
    const used = ctx.budgetUsed('2026-09');
    const drawn = ctx.categorySpendRows('2026-09').reduce((t, x) => t + x.amount, 0);
    eq(drawn + 1900, used.spent, 'and with it the donut reaches the hero\'s figure');
  });

  /* ---- 3. several ---- */
  await on([['Rates', 400, 0], ['Previous Month Overspending', 1900, 0], ['Insurance', 700, 200], ['Fuel', 300, 350]], async ctx => {
    eq(ctx.budgetUsed('2026-09').assumedFrom, [
      { category: 'Rates', amount: 400 }, { category: 'Previous Month Overspending', amount: 1900 }, { category: 'Insurance', amount: 500 },
    ], 'each line by what it adds; Fuel, already overspent, adds nothing');
    eq(heroSays(ctx), 'includes R 2 800 already spent (Previous Month Overspending, Insurance +1)', 'the two largest, then how many more');
  });

  /* ---- 4. none ---- */
  await on([], async ctx => {
    eq(heroSays(ctx), '', 'no provision, no sentence');
    ok(!/already spent|\(\)/.test(stripSays(ctx) + textOf(ctx.$('#dashSplitSub'))), 'and no empty brackets anywhere');
  });

  console.log(`PASS assumed-spend-is-named (${checks} checks)`);
})().catch(e => { console.error(e); process.exit(1); });
