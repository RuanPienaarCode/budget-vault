'use strict';
/* A month file, a budget period, a plan and a tax year written with Windows
   line endings come back with them (2026-12 audit — the four writers that
   crlf-files-keep-line-endings.test.cjs, which covers the flat tables, did not
   reach).

     - serializeTxFile joined everything on '\n': a CRLF month with nothing
       edited came back all-LF, a whole-file rewrite under sync for no reason.
     - serializeBudgetFile joined on '\n' but carried the frontmatter in the
       file's own ending, so a CRLF period came back with `\r\n` inside its
       frontmatter and `\n` everywhere else — one file, two styles.
     - serializePlan and serializeTax did the same as the budget.

   Each is held to: a CRLF file with no edit is byte-identical, an edited one
   is all CRLF with the edit in it, and an LF file writes the LF bytes it
   always did. Synthetic content; real loader, real serializers, and for the
   budget the real Budgets view's Save.
     node tests/crlf-transactions-budgets-plan-tax.test.cjs */

const assert = require('assert');
const { stubObsidian, makeCtx, loadInto } = require('./helpers/harness.cjs');
stubObsidian();
const { makeDom } = require('./helpers/dom-stub.cjs');

let checks = 0;
const eq = (a, b, m) => { assert.deepStrictEqual(a, b, m); checks++; };
const ok = (c, m) => { assert.ok(c, m); checks++; };

const B = 'Budget';
const SETTINGS = '---\nmonth_start_day: 1\ncurrency: "R"\ncountry: za\n---\n';
const toCrlf = lf => lf.replace(/\n/g, '\r\n');
const bareLf = s => (s.match(/\n/g) || []).length - (s.match(/\r\n/g) || []).length;

const TX = [
  '---', 'tags: [x]', 'account: "Chq"', 'month: 2026-07', '---', '', 'Intro prose', '',
  '| Date | Description | Category | Amount | Excluded | Note |', '|---|---|---|---:|---|---|',
  '| 2026-07-01 | A | Food | -10.00 |  |  |', '', 'Trailing prose', '',
].join('\n');
/* One-line frontmatter and no prose around the table: nothing in the captured
   text but the fences carries a line break, the case a "read the ending off the
   prose" rule gets wrong. */
const BUDGET = [
  '---', 'period: 2026-07', '---', '', '# Budget — 2026-07', '',
  'With `month_start_day: 1`, this period is the calendar month — the 1st to the last day of the month.', '',
  '| Category | Type | Amount | Notes |', '|----------|------|-------:|-------|',
  '| Groceries | expense | 4000.00 | a |', '', 'my own note', '',
].join('\n');
const BUDGET_TAGS = BUDGET.replace('period: 2026-07\n', 'period: 2026-07\ntags: [x]\n');
const PLAN = [
  '---', 'kind: plan', 'plan: "P"', 'status: active', '---', '', '# P', '',
  'Money that arrives once, divided on purpose.',
  'Source `status` is `received` or `expected`; item `status` is `planned`, `part` or `done`.',
  'An envelope\'s amount is what you placed in it — it need not equal the items inside.', '',
  '## Money in', '', '| Source | Kind | Amount | Date | Status | Notes |', '|--------|------|-------:|------|--------|-------|',
  '| A | Gift | 1.00 |  | received |  |', '',
  '## Envelopes', '', '| Envelope | Amount | Note | Tint |', '|----------|-------:|------|------|', '| E | 1.00 |  |  |', '',
  '## Items', '', '| Item | Envelope | Amount | Spent | Status | Category | Notes |',
  '|------|----------|-------:|------:|--------|----------|-------|', '| I | E | 1.00 | 0.00 | planned |  |  |', '',
].join('\n');
const TAX = [
  '---', 'kind: tax', 'tax_year: 2026', 'taxpayer_type: provisional', 'assessment: assessed', '---', '',
  '# Tax Year 2026', '',
  'SARS return tracking for the 2026 tax year (1 Mar 2025 – end Feb 2026).',
  'Step `status` is `todo`, `busy`, `done` or `n/a`; document `status` is `needed`, `uploaded` or `n/a`.',
  'Uploaded files live in `Tax/2026/`.', '',
  '## Progress', '', '| Step | Status | Due | Notes |', '|------|--------|-----|-------|', '| Gather | busy | 2026-09-01 |  |', '',
  '## Documents', '', '| Document | Source | Status | File | Notes |', '|----------|--------|--------|------|-------|',
  '| IRP5 | Employer | needed |  |  |', '',
  '## Figures', '', '| Source code | Description | Source | Amount |', '|------|-------------|--------|--------|',
  '| 4201 | Interest | Bank | 15.00 |', '',
].join('\n');

async function load(files) {
  const ctx = makeCtx({ [`${B}/Settings.md`]: SETTINGS, ...files });
  const S = await loadInto(ctx);
  return { ctx, S };
}

(async () => {
  /* ---- Transactions ---- */
  for (const [name, text] of [['CRLF', toCrlf(TX)], ['LF', TX]]) {
    const { ctx, S } = await load({ [`${B}/Transactions/Chq/2026-07.md`]: text });
    require('../src/views/transactions')(ctx);
    const f = S.txFiles['Chq/2026-07'];
    eq(ctx.serializeTxFile(f), text, `Transactions ${name}: a no-change save is byte-identical`);
    f.rows[0].desc = 'changed';
    const edited = ctx.serializeTxFile(f);
    ok(edited.includes('changed'), `Transactions ${name}: the edit took`);
    eq(name === 'CRLF' ? bareLf(edited) : edited.includes('\r'), name === 'CRLF' ? 0 : false,
      `Transactions ${name}: an edited file keeps its own ending throughout`);
  }

  /* ---- Budgets, through the real view's Save ---- */
  for (const [name, text] of [['CRLF', toCrlf(BUDGET)], ['CRLF with tags', toCrlf(BUDGET_TAGS)], ['LF', BUDGET], ['LF with tags', BUDGET_TAGS]]) {
    const { ctx, S } = await load({
      [`${B}/Categories/Groceries.md`]: '---\ntype: expense\n---\n',
      [`${B}/Budgets/2026-07.md`]: text,
    });
    S.period = '2026-07'; S.view = 'budgets';
    const { $ } = makeDom();
    ctx.$ = $; ctx.$$ = () => []; ctx.root = $('#root'); ctx.view = { containerEl: $('#root') };
    ctx.money = (v, dp = 2) => `R ${Number(v).toFixed(dp)}`;
    ctx.moneyIn = (sym, v, dp = 2) => `${sym} ${Number(v).toFixed(dp)}`;
    ctx.typeBadge = () => $('#root');
    ctx.plugin.settings = { ...ctx.plugin.settings, chartTrendRange: '6m' };
    require('../src/categories')(ctx);
    for (const v of ['dashboard', 'transactions', 'budgets']) require(`../src/views/${v}`)(ctx);
    ctx.renderBudgets();
    await ctx.saveBudget();
    eq(await ctx.readFile('Budgets/2026-07.md'), text, `Budgets ${name}: a no-change save is byte-identical`);
  }

  /* ---- Plan and Tax ---- */
  for (const [name, plan, tax] of [['CRLF', toCrlf(PLAN), toCrlf(TAX)], ['LF', PLAN, TAX]]) {
    const { ctx, S } = await load({ [`${B}/Plans/P.md`]: plan, [`${B}/Tax/2026.md`]: tax });
    require('../src/views/plan')(ctx);
    require('../src/views/tax')(ctx);
    S.planName = 'P'; S.taxYear = '2026';
    eq(ctx.serializePlan('P'), plan, `Plan ${name}: a no-change save is byte-identical`);
    eq(ctx.serializeTax('2026'), tax, `Tax ${name}: a no-change save is byte-identical`);
    S.plans.P.items[0].notes = 'changed';
    S.tax['2026'].steps[0].notes = 'changed';
    for (const [what, out] of [['Plan', ctx.serializePlan('P')], ['Tax', ctx.serializeTax('2026')]]) {
      ok(out.includes('changed'), `${what} ${name}: the edit took`);
      if (name === 'CRLF') eq(bareLf(out), 0, `${what} CRLF: an edited file is all CRLF`);
      else ok(!out.includes('\r'), `${what} LF: no CR crept in`);
    }
  }

  console.log(`PASS crlf-transactions-budgets-plan-tax (${checks} checks)`);
})().catch(e => { console.error(e); process.exit(1); });
