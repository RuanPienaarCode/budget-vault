'use strict';
/* The Budget page's spending bars, "Spending this period" chart and "Where it
   went" card (4 Dec 2026) — rendered through the real views.

   Synthetic household (no real statement data), three full months of history
   and July running, clock pinned to 10 July:

     Groceries  1 000 a month, ~300 of it by the 10th; July 600 so far
                → under its average but AHEAD of the usual-by-today
     Fun        100 a month; July 250 → 150 OVER its average
     Rent       5 000 on the 1st every month, a fixed bill → IN LINE
     Salary     income → no bar at all
     Saving     a savings envelope, 500 a month; July 900 → still NO bar:
                saving more than usual is not overspending

   Pins: which rows get a bar and what each says, that every bar is built
   twice (wide row + phone cell, one shown by CSS), that the chart's closing
   sentence prints the "Total spent" card's own figure, and that the Budget
   page's "Where it went" is the Dashboard renderer's own output.

     node tests/budget-pace-view.test.cjs */

const assert = require('assert');
const { stubObsidian, makeCtx, loadInto } = require('./helpers/harness.cjs');
stubObsidian();
const { makeDom } = require('./helpers/dom-stub.cjs');
const { pinClock } = require('./helpers/figures.cjs');

let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const eq = (a, b, m) => { assert.deepStrictEqual(a, b, m); checks++; };

const B = 'Budget';
const TX_FM = 'tags: [finance, finance/budget, finance/budget/transactions]';
const HEAD = `---\n${TX_FM}\n---\n\n| Date | Description | Category | Amount | Excluded | Note | Split |\n|---|---|---|---:|---|---|---|\n`;
const line = r => `| ${r[0]} | ${r[1]} | ${r[2]} | ${r[3].toFixed(2)} |  |  |  |\n`;
const BUDGET = '---\nkind: budget\n---\n\n| Category | Type | Amount | Notes |\n|---|---|---:|---|\n'
  + '| Salary | income | 30000.00 | |\n| Groceries | expense | 1200.00 | |\n| Rent | expense | 5000.00 | |\n| Fun | expense | 150.00 | |\n'
  + '| Saving | savings | 500.00 | |\n';

const month = (m, groceries) => [
  [`2026-${m}-01`, 'Payroll', 'Salary', 30000],
  [`2026-${m}-01`, 'Landlord', 'Rent', -5000],
  ...groceries.map(([d, a]) => [`2026-${m}-${d}`, 'Checkers', 'Groceries', -a]),
  [`2026-${m}-15`, 'Movies', 'Fun', -100],
  [`2026-${m}-05`, 'To savings', 'Saving', -500],
];

const files = {
  [`${B}/Settings.md`]: '---\nmonth_start_day: 1\ncurrency: "R"\ncountry: za\n---\n',
  [`${B}/Categories/Salary.md`]: '---\ntype: income\n---\n',
  [`${B}/Categories/Groceries.md`]: '---\ntype: expense\n---\n',
  [`${B}/Categories/Rent.md`]: '---\ntype: expense\nfixed: true\n---\n',
  [`${B}/Categories/Fun.md`]: '---\ntype: expense\n---\n',
  [`${B}/Categories/Saving.md`]: '---\ntype: savings\n---\n',
  [`${B}/Accounts/Cheque.md`]: '---\ntype: checking\ntx_label: "Cheque"\nbalance: 1000.00\nbalance_updated: 2026-04-01\n---\n',
  [`${B}/Budgets/2026-07.md`]: BUDGET,
  [`${B}/Transactions/Cheque/2026-04.md`]: HEAD + month('04', [['05', 300], ['20', 700]]).map(line).join(''),
  [`${B}/Transactions/Cheque/2026-05.md`]: HEAD + month('05', [['03', 400], ['25', 800]]).map(line).join(''),
  [`${B}/Transactions/Cheque/2026-06.md`]: HEAD + month('06', [['02', 200], ['22', 600]]).map(line).join(''),
  [`${B}/Transactions/Cheque/2026-07.md`]: HEAD + [
    ['2026-07-01', 'Payroll', 'Salary', 30000],
    ['2026-07-01', 'Landlord', 'Rent', -5000],
    ['2026-07-03', 'Movies', 'Fun', -250],
    ['2026-07-04', 'Checkers', 'Groceries', -600],
    ['2026-07-05', 'To savings', 'Saving', -900],
  ].map(line).join(''),
};

(async () => {
  const restore = pinClock('2026-07-10');
  try {
    const ctx = makeCtx(files);
    const S = await loadInto(ctx);
    S.period = '2026-07';
    const { $ } = makeDom();
    ctx.$ = $;
    ctx.$$ = () => [];
    ctx.root = $('#root');
    ctx.view = { containerEl: $('#root') };
    ctx.money = (v, dp = 2) => `R ${Number(v).toFixed(dp)}`;
    ctx.moneyIn = (sym, v, dp = 2) => `${sym} ${Number(v).toFixed(dp)}`;
    const { el } = require('../src/dom');
    ctx.typeBadge = type => el('span', { class: `category-badge badge-${type}` }, type);
    require('../src/categories')(ctx);
    for (const f of ['dashboard', 'transactions', 'budgets']) require(`../src/views/${f}`)(ctx);

    ctx.renderBudgets();
    const table = $('#budTable');
    const catOf = tr => (tr.children[0] && tr.children[0].children[0] ? tr.children[0].children[0].textContent : '');
    const rows = table.querySelectorAll('TR').filter(tr => tr.attrs['data-focus-key'] && /^row:/.test(tr.attrs['data-focus-key']));
    const byCat = new Map(rows.map(tr => [catOf(tr), tr]));
    const textOf = n => (n ? n.textContent : "");

    /* ---- which rows get a bar ---- */
    for (const cat of ['Groceries', 'Fun', 'Rent']) {
      const tr = byCat.get(cat);
      ok(tr, `${cat} is on the page`);
      ok(tr._cls.has('bud-has-pace'), `${cat} carries a bar`);
      const cell = tr.querySelector('.bud-pace-cell');
      ok(cell && cell.querySelector('.bud-pace'), `${cat}: the phone copy sits inside its own row`);
      const next = tr.nextSibling || table.querySelectorAll('TR')[table.querySelectorAll('TR').indexOf(tr) + 1];
      ok(next && next._cls.has('bud-pace-row') && next.querySelector('.bud-pace'), `${cat}: the wide copy is the next row`);
      /* The copy CSS hides is display:none, which silences it already; an
         aria-hidden on either would silence the one on screen. */
      ok(next.attrs['aria-hidden'] === undefined && cell.attrs['aria-hidden'] === undefined, `${cat}: neither copy is aria-hidden`);
    }
    const salary = byCat.get('Salary');
    ok(salary && !salary._cls.has('bud-has-pace') && !salary.querySelector('.bud-pace-cell'), 'income gets no bar');
    const saving = byCat.get('Saving');
    ok(saving && !saving._cls.has('bud-has-pace'), 'a savings envelope gets no bar, even saving R 400 more than usual');

    /* ---- what each says ---- */
    const said = cat => textOf(byCat.get(cat).querySelector('.bud-pace-said'));
    const lineOf = cat => textOf(byCat.get(cat).querySelector('.bud-pace-line'));
    eq(said('Groceries'), 'Ahead of pace · usual by today R 300', 'Groceries: R 600 by the 10th against a usual R 300 by then');
    eq(lineOf('Groceries'), 'R 600 so far · average R 1000 (Apr–Jun)', 'Groceries: its line names the average and the months');
    eq(said('Fun'), 'R 150 over average', 'Fun: R 250 against R 100');
    eq(said('Rent'), 'In line with average', 'Rent paid in full on the 1st is in line, not ahead');

    /* ---- the chart ---- */
    const trend = $('#budTrend');
    ok(trend.querySelector('svg') || trend.querySelector('SVG'), 'the chart draws');
    const note = textOf(trend.querySelector('.bud-trend-note'));
    const cardSpent = ctx.budgetUsed('2026-07').spent;
    ok(note.startsWith(`R ${Math.round(cardSpent).toFixed(0)} spent by `), `the chart's sentence opens on the Total spent card's figure (${note})`);
    ok(/Still in progress/.test(note), 'and says the period is still running');
    ok(/average of the 3 periods before \(Apr–Jun\)/.test(textOf(trend)), 'usual is the three periods before, by default');

    /* ---- "Where it went" is the Dashboard's own output ---- */
    ok(textOf($('#budSplitSub')).length > 0, 'the Budget page\'s card is drawn');
    ctx.renderDashboard();
    eq(textOf($('#budSplitSub')), textOf($('#dashSplitSub')), 'and says exactly what the Dashboard\'s says');
    ok($('#dashSplit').children.length > 0, 'the Dashboard\'s own card still draws into its own ids');

    /* ---- a period not begun: nothing spent to compare ---- */
    S.period = '2026-08';
    ctx.invalidateBudgetDraft();
    ctx.renderBudgets();
    const future = $('#budTable').querySelectorAll('TR').filter(tr => tr._cls.has('bud-has-pace') || tr._cls.has('bud-pace-row'));
    eq(future.length, 0, 'next month, opened to plan it, draws no bars — not "under average" on every row');
    ok($('#budTrend')._cls.has('hidden'), 'and no chart');
    S.period = '2026-07';
    ctx.invalidateBudgetDraft();
    ctx.renderBudgets();
    ok(!$('#budTrend')._cls.has('hidden'), 'back on this month the chart returns');

    console.log(`budget-pace-view: ${checks} checks passed`);
  } finally { restore(); }
})().catch(e => { console.error(e); process.exit(1); });
