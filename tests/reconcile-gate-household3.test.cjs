'use strict';
/* The reconciliation gate, over the THIRD household (tests/figures/household3.cjs):
   cents in the everyday balance, one `type: other` account, one heading that
   totals nothing.

   A read-only run over a real vault on 22 December 2026 reported three failures
   and all three were the CHECKER's: Money left, twice, held to the cent where
   its card prints whole rand by rule; and the Accounts headings, where the
   script counted a `type: other` account into the bank while the page lists it
   under Other. Both committed households passed the same checks, because neither
   had either shape. This one has both, plus the case next door that was only
   read from the code at first and does reproduce: a heading whose accounts total
   R 0,00 is still drawn, and the script dropped it.

   Loosening a check is the easy way to make a false failure go away, so each fix
   has a control here that must still FAIL on a page tampered by one rand.

     node tests/reconcile-gate-household3.test.cjs
*/
const assert = require('assert');
const { reconcile, runChecks } = require('../scripts/reconcile-page.cjs');
const H3 = require('./figures/household3.cjs');

let n = 0;
const eq = (a, b, m) => { assert.deepStrictEqual(a, b, m); n++; };
const ok = (c, m) => { assert.ok(c, m); n++; };
const clone = x => JSON.parse(JSON.stringify(x));

/* household2's two, for household2's reason: no windfall plan, so no pot. */
const CANNOT_BE_MADE = ['plan :: Σ envelopes + free = pot', 'plan :: Σ sources = pot'];
const MIN_PASSING = 150;

const run = files => reconcile({ files, budgetFolder: H3.B, today: H3.TODAY, period: H3.PERIOD });
const idsOf = (checks, status) => checks.filter(c => c.status === status).map(c => `${c.page} :: ${c.name}`).sort();
const one = (checks, page, re) => {
  const hit = checks.filter(c => c.page === page && re.test(c.name));
  assert.strictEqual(hit.length, 1, `exactly one ${page} check matching ${re} (got ${hit.length})`);
  return hit[0];
};
const figs = (pages, view, re) => pages.find(p => p.view === view).figures.filter(f => f.kind === 'money' && re.test(f.address));
const LEFT = /^budTotals(Top|Bottom)\/@bud-money-left$/;
const GROUP = /^acctTable\/@acct-group-total$/;

(async () => {
  const t0 = Date.now();
  const r = await run({ ...H3.SEED });
  ok(r.pages.length >= 16, `all sixteen views were harvested (got ${r.pages.length})`);
  eq(r.pages.filter(p => p.error).map(p => `${p.view}: ${p.error}`), [], 'no page threw while rendering');

  /* The fixture has to keep the three shapes it exists for. */
  ok(Math.abs(r.G.moneyLeft.oracle - Math.round(r.G.moneyLeft.oracle)) > 0.01, 'Money left has cents in it');
  ok(r.G.accounts.some(a => a.type === 'other'), 'an account of type other exists');
  const totals = figs(r.pages, 'accounts', GROUP);
  eq(totals.length, 4, 'the Accounts page draws four headings');
  ok(totals.some(f => f.raw === 0), 'and one of them totals nothing');

  eq(idsOf(r.checks, 'fail'), [], 'nothing on household3 disagrees — this list is empty on purpose');
  eq(idsOf(r.checks, 'unverified'), CANNOT_BE_MADE, 'and no check went quiet');
  eq(idsOf(r.checks, 'info'), [], 'no explained difference either');
  const passing = idsOf(r.checks, 'pass').length;
  ok(passing >= MIN_PASSING, `at least ${MIN_PASSING} checks pass (got ${passing})`);

  /* ---- controls: the checks still bite ----------------------------------- */
  const statusAfter = (tamper, page, re) => {
    const pages = clone(r.pages);
    tamper(pages);
    return one(runChecks(r.G, pages), page, re).status;
  };
  eq(statusAfter(p => { figs(p, 'budgets', LEFT)[0].raw += 1; }, 'budgets', /^budTotalsTop: money left$/), 'fail', 'Money left one rand out fails');
  eq(statusAfter(p => { figs(p, 'budgets', LEFT)[0].raw = r.G.moneyLeft.oracle; }, 'budgets', /^budTotalsTop: money left$/), 'fail', 'and so does a card that stopped rounding: the check is to the printed figure, not to within half a rand');
  eq(statusAfter(p => { figs(p, 'accounts', GROUP).find(f => f.raw === 310.4).raw += 1; }, 'accounts', /^Group totals/), 'fail', 'an Other total one rand out fails');
  eq(statusAfter(p => { const pg = p.find(x => x.view === 'accounts'); pg.figures = pg.figures.filter(f => !(GROUP.test(f.address) && f.raw === 310.4)); }, 'accounts', /^Group totals/), 'fail', 'an Other heading that is not drawn fails');
  eq(statusAfter(p => { const pg = p.find(x => x.view === 'accounts'); pg.figures = pg.figures.filter(f => !(GROUP.test(f.address) && f.raw === 0)); }, 'accounts', /^Group totals/), 'fail', 'and so does an empty heading that is not drawn');

  /* ---- where whole rand would read R 0, the card prints cents -------------- */
  {
    const cheque = `${H3.B}/Accounts/Cheque.md`;
    /* The balance is typed as of the 23rd and the rows since move it by
       R 28 500, so this leaves 40 cents. */
    const typed = 20000.63 - r.G.moneyLeft.oracle + 0.40;
    const small = await run({ ...H3.SEED, [cheque]: H3.SEED[cheque].replace('20000.63', typed.toFixed(2)) });
    const left = one(small.checks, 'budgets', /^budTotalsTop: money left$/);
    eq([left.status, Math.round(left.pageValue * 100), Math.round(left.globalValue * 100)], ['pass', 40, 40], '40 cents left is printed, and checked, as 40 cents');
    const pages = clone(small.pages);
    figs(pages, 'budgets', LEFT)[0].raw += 0.01;
    eq(one(runChecks(small.G, pages), 'budgets', /^budTotalsTop: money left$/).status, 'fail', 'and there it is still exact to the cent');
  }

  console.log(`PASS — reconciliation gate over household3: ${r.checks.length} checks, ${passing} agree, ${CANNOT_BE_MADE.length} not measurable (${Date.now() - t0}ms, ${n} assertions).`);
})().catch(e => { console.error(e); process.exit(1); });
