'use strict';
/* The Financial-health inputs, assembled once for every surface that shows
   them — the Dashboard's health card and the Score page both read this one
   snapshot, so the card and the breakdown behind it cannot drift apart.
   Registered on ctx like trend-math.js because every input is a ctx helper.
   Pure of the DOM, not of ctx: the arithmetic lives in health-math.js, which
   IS pure and holds the rules. ADR-0007 · health-data.js — purpose. */

const {
  healthMetrics, resolveEarmarks, debtInterestMonthly, essentialTotal,
  scoreBreakdown, DAYS_PER_MONTH,
} = require('./health-math');
const { activeDebts } = require('./worth');
const { poolAccounts, isSetAsideType } = require('./vocabulary');
/* The same split-parent guard splitFlows applies, from the same module, so the
   saving-rate walk below and the Savings page's own flows cannot disagree
   about which rows are real. */
const { supersededBySplit } = require('./tx-role');
const { daysBetween, isRealIsoDate, todayIso } = require('./dates');
/* One definition of "how far do the statements reach" (committed.js, through
   its knownTo), so the Score's idea of an imported account and the Dashboard's
   cannot drift. */
const { statementReach: reachOf, debtMonthly } = require('./committed');

/* Account types that make up the savings pool, and the category types that
   mark a movement WITHIN it. One set, used for both, because they are the same
   idea seen from two sides: an account of this type holds saved money, and a
   category of this type names a vehicle it moved into. */

/* How far apart the two legs of one transfer may be dated and still be read as
   the same movement. Banks settle an internal transfer same-day or next-day,
   and a reader typing both sides from a statement can be a day out either way;
   three days is generous enough for a weekend and far too short to pair a
   deposit with an unrelated withdrawal a fortnight later. */

/* Which row is which, for pairing. `label` is the transactions folder the row
   was read from, so it identifies the ACCOUNT without needing the account
   object — and two legs of one movement always sit in different ones. */
/* passthroughPairs moved verbatim to src/ledger.js in Phase 2 of ADR-0006
   (it pairs ROWS since 2026-10-07, not label|date|amount|description keys —
   audit L2a-09); the comments above stay as the record of why pairing exists. */

/* ADR-0007 · Pass-through pairing: excluded rows that cancel each other. An
   excluded row is dropped only when an equal and opposite excluded row sits in
   a DIFFERENT account in the same period. Code now lives in ledger.js. */
/* ADR-0007 · The pairing window is the period, not three days. No day window
   and no description test — both were tried on a real vault and rejected. */
const { worth, otherCurrencyNet } = require('./worth');
const { isForeign } = require('./currency');

/* How far back the averages reach. Six months is long enough to absorb a bonus
   month or a double rent payment, and short enough that a household still
   recognises the answer as its own. */
const TRAILING_MONTHS = 6;

/* ADR-0007 · How far the statements reach, one rule. The default window is the
   health card's own — the trailing periods before the current one — so the
   Dashboard hero, the API and the averages read one answer. Takes any ctx that
   carries the period and index helpers, so the headless API can ask it too. */
/** @param {any} c @param {{ windowStart?: string, idx?: Map<any, any>, today?: string }} [opts] */
function statementReachFor(c, opts = {}) {
  const { windowStart, idx, today } = opts;
  const day = isRealIsoDate(today) ? today : todayIso();
  const from = windowStart != null ? windowStart
    : c.periodRange(c.shiftPeriod(c.currentPeriod(), -c.periodsForMonths(TRAILING_MONTHS))).start;
  const index = idx || c.accountIndex();
  return reachOf({
    accounts: c.S.accounts, rowsOf: a => (index.get(a) || {}).rows || [],
    currency: c.S.settings.currency, windowStart: from, today: day, manual: c.S.settings.input_mode === 'manual',
  });
}

module.exports = function registerHealthData(ctx) {
  const {
    S, periodSpend, periodSummary, budgetTotals, budgetUsed, accountIndex, ledger, tally, LENSES, catType, declaredCatType,
    periodsForMonths, shiftPeriod, periodRange, currentPeriod,
    foreignLabels, periodFigures, periodWindowAsOf, transfersIntoFunds, pairingRows,
  } = ctx;

  /* ADR-0007 · One measure of saved, assembled once. What crossed into the
     savings pool from OUTSIDE it this period: savedFromOutside does the
     pairing; this is the one assembly of its inputs, read by the ring six
     times and by the Score's flow card once. ADR-0007 · Household walks read
     household-currency rows only. ADR-0007 · The savings pool: savings and
     investment accounts, household currency only. ADR-0007 · Pool rows are
     household rows filtered by label. */
  /* ADR-0007 · The saving-rate window closes at today too. ISSUE 87 — this
     used to take txInPeriod(p) WHOLE, so a period containing today counted
     money dated later in it as already saved; periodWindowAsOf (period.js)
     is the one place that rule lives now. */
  function savingContribution(p, todayArg) {
    const window = periodWindowAsOf(p, todayArg);
    if (!window) return 0;
    const foreign = foreignLabels();
    const idx = accountIndex();
    const savers = poolAccounts(S.accounts).filter(a => !isForeign(a, S.settings.currency));
    const saverLabels = new Map();
    for (const a of savers) {
      for (const L of ((idx.get(a) || {}).labels || [])) { saverLabels.set(L, a); }
    }
    const rows = pairingRows(window).filter(t => !foreign.has(t.label));
    /* 29 Sep 2026 (Ruan): "we don't save 30%": the rate is regular saving from
       normal income. The very assembly movedToFunds uses (period.js): transfers
       in from the household's own accounts, nothing marked Excluded. Rows from
       a week before the window pair, but only what landed inside it counts. */
    return transfersIntoFunds(rows, saverLabels, window.start);
  }

  /* The one rule is committed.js statementReach; statementReachFor (above the
     registration) hands it this ctx's rows and the health card's window. */
  const statementReach = opts => statementReachFor(ctx, opts);

  function healthSnapshot() {
    /* Which categories the household has declared it cannot stop paying. A Set
       of NAMES because that is what a transaction row carries; the flag lives
       on the category file (see load.js for why it is a flag, not a type
       test). */
    const fixedCats = new Set(S.categories.filter(c => c.fixed).map(c => c.name));

    const cur = currentPeriod();
    const want = periodsForMonths(TRAILING_MONTHS);
    const idx = accountIndex();

    /* ADR-0007 · Household walks read household-currency rows only (ISSUE 28,
       second pass). Every ratio below divides rand by rand; what is held out is
       named on the page by otherCurrencies. The rows and the pool are drawn
       inside savingContribution() above, once, for the ring and the flow card. */

    const periods = [];
    const spans = [];
    for (let i = 1; i <= want; i++) {
      const p = shiftPeriod(cur, -i);
      /* ADR-0006 Phase 3 · The period snapshot, read rather than re-composed.
         ISSUE 84 — one call per trailing period instead of four. */
      const F = periodFigures(p);
      const spend = F.trend;
      const { start, end } = F.range;
      spans.push({ period: p, start, end });
      const savings = savingContribution(p);
      /* ADR-0007 · Three spend slices per period, and one of them budget-scoped.
         essential / consumption / fixed are household-wide; consumptionBudget is
         budget-scoped and feeds "budget used" alone. */
      /* ADR-0005: the SAME numerator the Dashboard hero prints, so the ring's
         six-period average is an average of the figure the reader has already
         seen. This used to sum periodSpend()'s NET map with savings types
         dropped — refunds netted, uncategorised gone — and so differed from
         the hero even over a single counted period. */
      const consumptionBudget = F.used.spent;
      /* ADR-0007 · The household walk is the HOUSEHOLD lens: every account, net
         then flip. Excluded and non-budget rows KEPT (R48,000 of essential spend
         was once divided by R8,000). Pinned by tests/ledger-lenses.test.cjs. */
      const h = tally(ledger(start, end), LENSES.HOUSEHOLD);
      const householdNet = h.byCat;
      const householdSpend = h.spendByCat;
      /* 29 Sep 2026 (Ruan): the income every ratio below divides by is the income
         the Dashboard and the Budget page print, the BUDGET lens's, so a row the
         household marked Excluded (UIF, a tax rebate) is not in the base. It was
         h.netIncome, which keeps Excluded rows: a month with a windfall read far
         higher there than the Dashboard showed, and the rate was inflated. Read off the
         snapshot already taken above rather than tallied a second time. */
      const consumption = h.consumption, fixed = h.fixed, income = F.summary.income;
      periods.push({
        income,
        /* Only the two SPENDING shares (fixed bills, all spending) divide by
           household income: their numerators are HOUSEHOLD-lens spend, which
           keeps Excluded rows and accounts outside the budget (health-math.js
           healthMetrics). Saving, debt and the net-worth multiple divide by
           `income` above, the budget income, and the Score says which base each
           figure has (2026-10-20 audit, M1-05: this comment used to put debt and
           net worth on household scope, which the code never did). */
        householdIncome: h.netIncome,
        essential: essentialTotal(householdSpend, catType, S.settings.nonessential_groups),
        savings, consumption, fixed, consumptionBudget,
        budgeted: F.budget.spend,
        /* ADR-0007 · A period counts if the household did anything in it. Read off
           householdNet, before the income/transfer drop and the sign flip. */
        counted: spend.count > 0 || Object.keys(householdNet).length > 0,
      });
    }

    /* ADR-0007 · A period joins the health averages only once its accounts are
       imported to its end. Which accounts, and how far, is statementReach's. */
    const windowStart = spans.reduce((m, s) => (s.start < m ? s.start : m), spans.length ? spans[0].start : '');
    const { feeders } = statementReach({ windowStart, idx });
    const incompletePeriods = [];
    /* The other half of the same fact: the periods the averages DID read, oldest
       first, so a page can name them (D1, December 2026 audit). */
    const averagedPeriods = [];
    periods.forEach((per, i) => {
      if (!per.counted) return;
      const behind = feeders.filter(f => f.through < spans[i].end).map(f => f.name);
      if (!behind.length) { averagedPeriods.push(spans[i]); return; }
      per.counted = false;
      incompletePeriods.push({ period: spans[i].period, start: spans[i].start, end: spans[i].end, behind });
    });
    incompletePeriods.sort((a, b) => a.start.localeCompare(b.start));
    averagedPeriods.sort((a, b) => a.start.localeCompare(b.start));

    /* ADR-0007 · Net worth and earmarks are measured on household-currency
       accounts, and the rest is named (ISSUE 28): a ratio over mixed currencies
       inverts the verdict — "0.0 months" printed where 6.7 was true. */
    // ISSUE 44 — one as-of across every net worth: the implied balance book.
    const { accounts: homeAccounts, others: scoreOthers } = ctx.bookFigures().balances.implied;
    const earmarks = resolveEarmarks(homeAccounts);
    const target = S.settings.emergency_target_months || 6;
    /* Once, not per consumer: the score, the debt tile's own figure and the
       "this is costing you" line are the same monthly interest bill, and
       computing it separately is how two of them disagree after someone
       changes the filter in only one place. */
    const debtInterest = debtInterestMonthly(S.debts, S.settings.currency);

    /* ADR-0007 · Debt instalments: null when nothing states a payment, foreign
       debts held out. A blank Payment reads 0 upstream and would score full
       marks; a partial total moves toward the truth where null stays put. */
    const active = activeDebts(S.debts)
      .filter(d => !isForeign(d, S.settings.currency));
    /* B1 (2026-12-04): Payment PLUS Extra, as debtMonthly() reads it for the Debts
       page and the cash forecast; Payment alone made the Score disagree. */
    const stated = active.filter(d => debtMonthly(d) > 0);
    const instalments = stated.length ? stated.reduce((t, d) => t + debtMonthly(d), 0) : null;

    /* ISSUE 56/57. Kept whole rather than reduced to `.net` on the spot,
       because the disclosure below is built out of the very ledgers it held
       out. Same reason views/savings.js reads it high in its own function. */
    const netWorthFull = worth(homeAccounts, S.debts, S.assets, S.settings.currency, S.owed);

    const metrics = healthMetrics({
      periods,
      monthsPerPeriod: (Number(S.settings.period_days) || 0) ? S.settings.period_days / DAYS_PER_MONTH : 1,
      earmarks,
      targetMonths: target,
      debtInterest,
      /* Null, not zero, when the Debt page does not exist: a vault that has
         never listed a debt has not declared it has none, and full marks for
         an unanswered question is the one thing this must not hand out. */
      debtInstalments: instalments,
      /* ISSUE 39. Receivables passed, so the score's net worth is the same
         figure the Dashboard tile and the report print. The score divides this
         by income (netWorthMultiple), so a ledger missing from it here is a
         wrong RATIO, not just a wrong total — the shape health-data's own
         currency note calls the more dangerous of the two. */
      netWorth: netWorthFull.net,
      hasFixed: fixedCats.size > 0,
    });

    return {
      /* ADR-0007 · otherCurrencies is ACCOUNTS ONLY — what homeRows removed from
         the RATIOS. A consumer stating a NET WORTH wants worthOtherCurrencies. */
      otherCurrencies: scoreOthers,
      /* ADR-0007 · The Score's net worth discloses every ledger it left out
         (ISSUE 56/57): accounts, assets, debts and receivables, one net per symbol. */
      worthOtherCurrencies: otherCurrencyNet(netWorthFull, scoreOthers),
      metrics, earmarks, target, debtInterest,
      /* The trailing periods left out of the averages because an in-budget
         account's records stop before they end (L1-04), oldest first, each with
         the accounts holding it up. metrics.countedPeriods is the count of those
         actually used, so "Averaged over your last N completed periods" is true
         without this; it is here for any surface that wants to say why N fell. */
      incompletePeriods, averagedPeriods,
      hasFixed: fixedCats.size > 0,
      /* ADR-0007 · debtsRecorded reads the currency-filtered debts. False means the
         pillar's full marks are an ASSUMPTION, and the surfaces say so. */
      debtsRecorded: active.length > 0,
      breakdown: scoreBreakdown(metrics, target),
      /* Nothing honest to say: no fund to measure and nothing computable from
         history. A week-old vault gets no card rather than a row of dashes. */
      empty: !earmarks.any && !metrics.score,
    };
  }

  ctx.provide({ healthSnapshot, savingContribution, statementReach });
};
module.exports.statementReachFor = statementReachFor;
