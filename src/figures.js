'use strict';
/* Period figures: the one snapshot the period pages read. Phase 3 of ADR-0006.

   The Dashboard, the Budget page, the Report page and the report serialiser
   all print the same period: its summary, its budget, the budget-vs-actual
   rows, the category split and the gap between the split and gross spend.
   On 1.38.0 the rows and the split were built in views/dashboard.js and
   published from there, and the arithmetic ON them — "remaining", the
   "unbudgeted" flag, the donut's gap into uncategorised and netted parts —
   was written three times and had already drifted once (the Dashboard's
   `unbudgeted` excluded assume-spent rows; the serialiser's did not).

   This module owns that. Views render what periodFigures(p) hands them and
   compute nothing about the period themselves; tests/period-figures.test.cjs
   forbids the old arithmetic anywhere outside the owners. The pure row rule
   lives in money-flow.js (budgetRowStatus) so the serialiser, which has no
   ctx, reads the same one. */

const { typeOrder, typeRank } = require('./groups');
const { reconcile, stalenessSummary } = require('./reconcile');
const { isForeign, symbolOf, splitByCurrency } = require('./currency');
const { assumedActual, budgetRowStatus, categoryGap: gapOf, incomeBaseFor, allocatedShare } = require('./money-flow');
const { accountType } = require('./vocabulary');
const { netByOwner } = require('./owners');
const { normalizeAmount, parseNum } = require('./amount');
const { todayIso } = require('./dates');
const { largestRemainder } = require('./share-percents');
const { fileOutsideWindow } = require('./misfiled');
const { rowIsWritten } = require('./budget-file');
const { breakdownOf } = require('./subcategories');

/* ADR-0007 · One readable-balance rule. The loader parses "about 300" to 0 and
   keeps the text in `balanceRaw`; only when normalizeAmount ALSO fails on that
   text is the balance unknown ("1 234,56" is kept too and is real money). The
   balance book, the Dashboard's what's-left accounts and the Accounts page all
   hold an unreadable balance out on this one test. */
const balanceReadable = a => !(a.balanceRaw != null && normalizeAmount(a.balanceRaw) === null);

/* The figure the Accounts page leads with (GitHub discussion #124, 2 Oct
   2026): what the transactions say, exactly as impliedAccounts() rolls it for
   every other page — the implied balance when the account has drifted from
   its stated one, the stated balance otherwise. `rec` is the account's
   reconcile() verdict. An unreadable balance is handed back as it is: rolling
   a fabricated zero forward would print a number nobody ever had.

   Here, beside balanceReadable and the balance book it has to agree with,
   since the 2026-11-11 audit (task 23); it sat in views/accounts.js, where no
   bare-node guard could hold it to that. The page's own comment on why it
   leads with this figure stays with the page. */
function liveBalance(a, rec) {
  if (!balanceReadable(a)) return a.balance;
  return rec && rec.state === 'drift' ? rec.implied : a.balance;
}

/* The same rule for a row's AMOUNT cell (2026-10-14 audit, L8-02). The loader
   reads a cell it cannot parse as 0 and keeps the reader's own text in
   `amountRaw` — for budget rows and transaction rows alike — so that the next
   save writes their text back rather than a fabricated "0.00". But amountRaw
   is set for every cell that is not already canonical, and "1 234,56" is real
   money that merely fails the strict test; only a cell parseNum calls
   unreadable yielded no number at all. Asking `.readable` here, rather than
   re-parsing in each view, is the same one-test discipline balanceReadable
   gives balances: on the vault this was found against, a budget cell typed
   "7000.00.00" took R7 000 out of the plan, the hero's remaining figure fell
   by exactly that, and nothing on any page said an amount had been typed. */
const amountUnreadable = row => !!row && row.amountRaw != null && !parseNum(row.amountRaw).readable;

/* The figure to print for a remainder, in whole currency units except where
   that would erase it (2026-10-14 audit, L2a-N07).

   Whole-rand printing (1.51.0) rounds a real R0,30 over-budget to "0" under an
   "Over the spending budget" label: the label says over, the figure says
   nothing, and a reader cannot tell a household that is R0,30 over from one
   that is on the line. So a remainder that is not nothing but rounds to
   nothing is printed to the cent — the same boundary rule sharePercentLabel
   applies to 0% and 100%. 'Not nothing' is half a cent or more: the sums of
   signed cents leave dust like 1e-12 that must still read as a clean zero.

   Returns the decimals to hand to money(). */
function remainderDecimals(v) {
  const cents = Math.abs(Math.round(v * 100));
  return cents > 0 && Math.abs(v).toFixed(0) === '0' ? 2 : 0;
}

/* The remainder between two figures that are themselves printed in whole
   units, taken from the figures AS PRINTED (L2a-N07). The hero prints "R 401
   spent of R 1 000" under a big number; rounding the true remainder
   (599,50) on its own printed 600, and 401 + 600 is not 1 000 — three numbers
   on one card that do not add. The difference of the two rounded parts always
   does, so that is what is printed, and rounding is monotonic, so it can
   never flip the sign of the true remainder: the only way it and the true
   figure can disagree is by both being zero-ish, which remainderDecimals then
   handles (parts equal, true figures not: print the cents).

   Rounds the way formatAmount does (toFixed on the magnitude), not Math.round,
   so a half-unit rounds the same way it prints. { value, decimals } for
   money(Math.abs(value), decimals); value carries the sign. */
/* A figure as money(v, 0) prints it, as a signed whole number: the magnitude
   rounded by toFixed (formatAmount's own rounding), the sign put back. */
const printedWhole = v => (v < 0 ? -1 : 1) * Number(Math.abs(v).toFixed(0));

function printedRemainder(budget, spent) {
  const diff = printedWhole(budget) - printedWhole(spent);
  if (diff !== 0) return { value: diff, decimals: 0 };
  const exact = budget - spent;
  const decimals = remainderDecimals(exact);
  return { value: decimals ? Math.round(exact * 100) / 100 : 0, decimals };
}

/* printedRemainder for any number of subtracted terms: `from` less each of
   `takeAway`, taken from the figures AS PRINTED, so a reader who writes the
   sum out ("R 40 238 − R 6 401 − R 500") lands on the figure beside it.

   With one term it IS printedRemainder (tests/strip-remainders pins that).
   With two or more it cannot lean on that function's monotonicity argument:
   one rounded term at a time stays on the right side of the true figure, but
   three can pile their roundings up — 1,4 less 0,5 less 0,5 is a true 0,4 and
   prints as 1 − 1 − 1 = −1, an "over" for a household that is not. So when the
   printed difference lands on the wrong side of the true remainder (or on
   zero while the true one is not) the TRUE remainder is printed, to the cent,
   the same escape printedRemainder takes when its parts are equal and the
   figures are not. The sign is never the one thing a rounding may change. */
function printedDifference(from, takeAway) {
  const terms = takeAway.map(Number).map(v => (Number.isFinite(v) ? v : 0));
  const diff = terms.reduce((d, v) => d - printedWhole(v), printedWhole(from));
  const exact = terms.reduce((d, v) => d - v, from);
  const exactCents = Math.round(exact * 100);
  if (diff !== 0) {
    return Math.sign(diff) === Math.sign(exactCents)
      ? { value: diff, decimals: 0 }
      : { value: exactCents / 100, decimals: 2 };
  }
  /* Printed zero. With one term the true figure is under a unit and
     remainderDecimals decides; with more, three roundings can hide up to a
     unit and a half, so any true remainder that is not nothing is printed. */
  const decimals = remainderDecimals(exact) || (terms.length > 1 && exactCents !== 0 ? 2 : 0);
  return { value: decimals ? exactCents / 100 : 0, decimals };
}

/* The Budget strip's two "what is left" figures (2026-11-28 owner decisions,
   which replaced the strip's third tile — the "Left to budget / Over-budgeted"
   statement figure — with these two, then moved the statement figure to the
   front and took savings off it).

     ofBudget  Total budgeted less Total spent
                 -> the Total budgeted card's first note line
     ofIncome  income RECEIVED less Total spent less what moved into funds
                 -> the first tile, "Remaining"

   Both are printed differences of figures the strip prints as whole units, for
   the reason printedRemainder gives: R 41 250 and R 6 401 must read
   "R 34 849 remaining", not whatever the unrounded difference rounds to. The
   operands are the PRINTED ones — `planTotal` is the Total budgeted tile's own
   figure, `received` the figure the Planned income tile's note prints
   (periodSummary().income, NOT the planned income: the tile's whole claim is
   what has actually arrived), `spent` the Total spent tile's, and `moved` the
   "R X of R Y saved so far" sentence's first figure (movedToFunds) — so a
   reader subtracting the numbers off the strip lands on the third.

   Why savings come off: Remaining answers "what is actually left to use", and
   a rand moved into a fund is neither spent (budgetUsed leaves set-aside out
   of `spent`, ADR-0005) nor available. Without this term, R 500 moved to a
   savings account left Remaining R 500 too high. Only money moving IN counts:
   movedToFunds is net of withdrawals, and a net withdrawal is not income
   received, so a negative `moved` is read as nothing rather than raising the
   figure past what arrived.

   `over` is the sign, carried apart from the magnitude because both surfaces
   print a MAGNITUDE and let the words carry the direction ("R 268 over", never
   "R -268"). `movedWhole` is the saved term as printed, so the caller shows
   its fragment exactly when it is worth a line (a whole rand or more) and
   never prints "R 0 saved" in a sum. Pure, so the guard test and the
   reconcile script read the same arithmetic the page does.
   Returns { ofBudget, ofIncome, movedWhole }, the first two { value,
   decimals, over }. */
function stripRemainders({ planTotal, received, spent, moved }) {
  const saved = Number(moved) > 0 ? Number(moved) : 0;
  const shape = r => ({ value: r.value, decimals: r.decimals, over: r.value < 0 });
  return {
    ofBudget: shape(printedRemainder(planTotal, spent)),
    ofIncome: shape(printedDifference(received, [spent, saved])),
    movedWhole: printedWhole(saved),
  };
}

/* The whole-unit parts of a whole-unit figure, allocated so they add up to it
   AS PRINTED (2026-10-20 audit, D2-01). The Dashboard's Where-you-stand tiles
   print a total in whole rands with its parts on the line beneath ("R 1 000
   owned · R 301 owed" under a net worth of R 700), and each part used to be
   rounded on its own — two roundings of half a rand each can miss the total
   by a rand, and the reader adding the line up finds a figure the tile never
   claimed. The total is printedWhole of the parts' true sum (the one rounding
   the tile itself makes); the parts are that total distributed by largest
   remainder, the donut legend's rule (share-percents.js), so each part stays
   within a unit of its own true value.

   `values` are SIGNED parts of the sum: a difference passes its subtracted
   term negated (net worth is [owned, −owed]) and the caller prints its
   magnitude. `total` is the figure the tile itself prints, when the caller
   holds it already (worth() hands net worth back rounded to the cent, which
   can sit on the other side of a half-rand from the raw sum of its parts);
   it defaults to that sum. Returns whole numbers in the same order. */
function printedParts(values, total) {
  const nums = values.map(v => Number(v) || 0);
  const sum = total === undefined ? nums.reduce((s, v) => s + v, 0) : Number(total) || 0;
  return largestRemainder(nums, printedWhole(sum));
}

/* "includes R x already spent" — the assume-spent provision's sentence, with
   ONE threshold and ONE rounding for every surface that prints it (2026-11-25
   audit, NUM-7). The Dashboard hero hid it below R 1 and printed whole rands;
   the Budget strip printed it from a cent, rounding R 0,52 up to "R 1"; the
   Report printed it from a cent, to the cent. Three readings of one figure,
   two of them a sentence about rounding noise the third never said.

   The Dashboard's rule is the one kept: a provision under one currency unit is
   nothing worth a sentence, and what is said is said in whole units. Returns
   the formatted amount for the sentence, or '' when there is nothing to say,
   so a caller cannot take the threshold and forget the rounding.
   `money(v, decimals)` is the caller's formatter (ctx.money, the Report's
   injected one). */
const ASSUMED_NOTE_MIN = 1;
function assumedNoteAmount(assumed, money) {
  const a = Number(assumed);
  return a >= ASSUMED_NOTE_MIN ? money(a, 0) : '';
}

/* The tone of "{pct}% of spending budget used", ONE rule for the Dashboard
   hero and the Budget strip (2026-10-20 audit, MT-14). The Dashboard painted
   it amber always — 49% used with a day of the period left read as a warning,
   so the colour carried nothing — while the Budget page printed the same line
   plain always. The thresholds are the budget table's own, read from
   budgetRowStatus rather than restated: a category row turns amber at 85% of
   its envelope (`near`) and red past it (`over`), and the whole spending
   budget is one more envelope. Returns the class to add, '' for none; the
   classes are the app's two existing tone inks. `used` is budgetUsed(p). */
function usedToneClass(used) {
  if (!used || !(Number(used.budgeted) > 0)) return '';
  const { over, near } = budgetRowStatus({ budget: used.budgeted, actual: used.spent, type: 'expense' });
  return over ? 'text-danger' : near ? 'text-warning' : '';
}

module.exports = function registerFigures(ctx) {
  const { S, summaryInRange, periodSummary, budgetTotals, budgetTotalsOf, budgetUsed, periodSpend, periodRange, catType, catAssumeSpent, budgetRowType, accountIndex, impliedAccounts, currentPeriod, budgetBucket } = ctx;

  /* Budget vs actual, one row per category that is either budgeted or
     spent, the type read live (budgetRowType), and an assume-spent row's
     Actual through assumedActual() — the rule the Budget page's own Actual
     column reads. Every row carries its status (budgetRowStatus) so no page
     recomputes "remaining" or "unbudgeted".

     `opts.rows` is the Budget page's unsaved draft, handed in the way
     planFigures and budgetUsed already take it. On 1.47.1 that page kept its
     own Actual and remaining rule and forgot this one's type guard, so an
     income category carrying assume_spent printed its budget as "already
     spent" beside a Dashboard row reading what really arrived. Every other
     reader takes the saved file. */
  function budgetVsActualRows(p, opts) {
    return rowsFrom(periodSummary(p), (opts && opts.rows) || S.budgets[p] || []);
  }

  /* The same rows over an arbitrary DATE window — what the budget export's
     "tax year" range prints as exact-date actuals. No budget is handed in: a
     budget belongs to a period and cannot be cut at a date, so these rows carry
     actuals only, and an assume-spent category therefore shows what really
     moved rather than its plan. One rule (rowsFrom), two windows — a second
     spelling of "which categories are rows and which sign they carry" is how
     the exact-dates table would come to disagree with the period tables
     printed under it. Capped at today, as periodSummary caps a running
     period: what is dated ahead is scheduled, not spent. */
  function categoryActualsInRange(start, end, todayArg) {
    const today = todayArg || todayIso();
    const stop = end > today ? today : end;
    const sum = stop < start ? null : summaryInRange(start, stop);
    /* `summary` rides along so the export can print the window's income, gross
       spend and uncategorised share from the SAME tally the rows came from —
       the headline every period table already carries. */
    return { rows: sum ? rowsFrom(sum, []) : [], through: sum ? stop : start, summary: sum };
  }

  function rowsFrom(sum, budget) {
    const rows = new Map();
    for (const b of budget) {
      const type = budgetRowType(b);
      /* Only a row budgetUsed's provision covers can be "already spent":
         budgetBucket 'spend'. A savings or investment row (set-aside) is in
         neither the spending base nor the provision, so on this table it
         reads what really moved, with no tag, as the strip above it does. */
      const assumed = budgetBucket(type) === 'spend' && catAssumeSpent(b.category);
      /* `realSpend` rides along on an assume-spent row only: the Budget page
         says "no transaction expected" when it is 0, and the row's actual
         (the larger of plan and real) cannot tell 0 from "less than plan". */
      /* A category budgeted on two rows of the file is budgeted their SUM: the
         totals (budgetTotalsOf) already add both, and overwriting printed the
         last row's R1 000 and "R2 500 over" under a hero saying R500 left of
         R4 000 (2026-11-03 math audit). Only a hand-edited file has two. */
      const prior = rows.get(b.category);
      const amount = (prior ? prior.budget : 0) + (Number(b.amount) || 0);
      rows.set(b.category, { budget: amount, type, actual: assumed ? assumedActual(amount, 0) : 0,
        notes: prior && prior.notes ? prior.notes : b.notes, assumed,
        ...(assumed ? { realSpend: 0 } : {}) });
    }
    for (const [cat, amt] of Object.entries(sum.byCat)) {
      if (!cat) continue;
      const type = catType(cat);
      if (type === 'transfer') continue;
      const existing = rows.get(cat);
      if (existing && existing.assumed) {
        existing.actual = assumedActual(existing.budget, -amt);
        existing.realSpend = -amt;
        continue;
      }
      /* A category with no file and no budget row is the uncategorised /
         unknown bucket the summary already discloses; it is not a table row. */
      if (type === null && !existing) continue;
      const r = existing || rows.set(cat, { budget: 0, type: type || 'expense', actual: 0, notes: '' }).get(cat);
      const signType = type === null ? r.type : type;
      r.actual += signType === 'income' ? amt : -amt;
    }
    const order = typeOrder(S.settings.groups);
    return [...rows.entries()]
      .sort((a, b) => typeRank(a[1].type, order) - typeRank(b[1].type, order) || a[0].localeCompare(b[0]))
      .map(([cat, r]) => ({ cat, ...r, ...budgetRowStatus(r) }));
  }

  /* The category split: named, non-income, non-transfer categories whose net
     for the period is an outflow, largest first. The donut and the Report's
     spend-by-category table. */
  function categorySpendRows(p) {
    const sum = periodSummary(p);
    const spend = [];
    for (const [cat, amt] of Object.entries(sum.byCat)) {
      const type = catType(cat);
      if (!cat || type === 'income' || type === 'transfer') continue;
      if (amt >= 0) continue;
      spend.push({ cat, amount: -amt });
    }
    spend.sort((a, b) => b.amount - a.amount);
    return spend;
  }

  /* What each donut category is made of, by subcategory (ADR-0010, issue #186):
     { [category]: Row[] } for the categories of categorySpendRows(p) that have
     subcategorised spending, and no key for the rest — an absent key is what
     tells the legend a row is NOT expandable. Rows are subcategories.js
     breakdownOf's: money out positive, biggest first, the rows with none last.

     The window is the donut's own: periodSummary(p) closes a running period at
     today and `asOf` says where, so a subcategory is counted over exactly the
     days its category's printed figure is. Read through the same BUDGET lens
     (period.js subcategoryTotalsInRange), so for every key the rows add up to
     the row categorySpendRows hands back (tests/dashboard-subcategories.test.cjs
     pins it on both households). Nothing that existed before reads this. */
  function categorySplitBreakdowns(p) {
    const rows = categorySpendRows(p);
    if (!rows.length || typeof ctx.subcategoryTotalsInRange !== 'function') return {};
    const { start } = periodRange(p);
    const totals = ctx.subcategoryTotalsInRange(start, periodSummary(p).asOf);
    const out = {};
    for (const { cat } of rows) {
      const b = breakdownOf(totals[cat]);
      if (b) out[cat] = b;
    }
    return out;
  }

  /* What the split leaves out of gross spend, decomposed: uncategorised
     outgoings and refunds netted inside named categories. The identity
     tests/cross-page-consistency.test.cjs pins, computed once. */
  function categoryGap(p) {
    const sum = periodSummary(p);
    const rows = categorySpendRows(p);
    return gapOf({ spend: sum.spend, uncatSpend: sum.uncatSpend, rows });
  }

  /* The plan: what this period's budget file promises, and how it measures
     against income. The RULES are money-flow.js's (incomeBaseFor,
     allocatedShare); what lives here is the one assembly of their operands.
     On 1.41.1 the Dashboard hero, the Budget page's totals strip and the
     Report each gathered these themselves, and the strip carried a comment
     admitting it mirrored the hero's denominator logic by hand.

     `rows` is the Budget page's: its strip moves with the unsaved draft, so
     it hands the draft in the way budgetUsed(p, { rows }) already takes it.
     Every other reader takes the saved file.

       total        the WHOLE plan — spend and set-aside envelopes, a rand
                    into the emergency fund being as allocated as a rand of
                    groceries (ISSUE 40)
       hasIncomeRow a row that came from the file or was deliberately touched
                    (an amount or a note typed into it), never a zero row the
                    draft seeded for a category nobody has budgeted — the
                    rule Save uses to decide a row is written, budget-file.js
                    rowIsWritten (BUD-8, 2026-11-25 audit)
       incomeBase   the plan's own income; a finished period's actual income
                    stands in when the plan names none (ISSUE 73: finished
                    means BEFORE today's period, a future one has not)
       allocated    total / incomeBase, null with nothing honest to divide by
       baseDiffers  the base is not the income that arrived — the hero names
                    which one it divided by only then (ISSUE 36)
       unallocated  income − total when the plan states an income row, the
                    settled actual income − total once the period is
                    finished, and null mid-period with no income row: a
                    part-period income is not a base to budget against */
  function planFigures(p, opts) {
    const rows = (opts && opts.rows) || S.budgets[p] || [];
    const totals = budgetTotalsOf(rows);
    const total = totals.spend + totals.setAside;
    const hasIncomeRow = rows.some(r => budgetRowType(r) === 'income' && rowIsWritten(r));
    const actualIncome = periodSummary(p).income;
    const periodFinished = p < currentPeriod();
    const args = { budgetIncome: totals.income, actualIncome, periodFinished };
    const incomeBase = incomeBaseFor(args);
    const allocated = allocatedShare({ budgeted: total, ...args });
    const baseDiffers = allocated !== null && Math.round((incomeBase - actualIncome) * 100) !== 0;
    /* `unallocatedBase` is the income the remainder is taken from, named so
       the Budget strip can print the remainder from the figure its own
       income tile (or that tile's "received so far" note) prints beside it
       (2026-10-20 audit, D2-01) rather than from a third rounding. */
    const unallocatedBase = (hasIncomeRow || totals.income > 0) ? totals.income
      : (periodFinished ? actualIncome : null);
    const unallocated = unallocatedBase === null ? null : unallocatedBase - total;
    return { total, spend: totals.spend, setAside: totals.setAside, income: totals.income, hasIncomeRow,
      actualIncome, periodFinished, incomeBase, allocated, baseDiffers, unallocated, unallocatedBase };
  }

  /* The snapshot. Everything a period page prints about the period, built
     once per call, with its caveats riding along. */
  function periodFigures(p) {
    const summary = periodSummary(p);
    const budget = budgetTotals(p);
    let misfiled;
    return {
      period: p,
      range: periodRange(p),
      summary,
      budget,
      plan: planFigures(p),
      used: budgetUsed(p),
      trend: periodSpend(p, null),
      rows: budgetVsActualRows(p),
      split: categorySpendRows(p),
      gap: categoryGap(p),
      scheduled: summary.scheduled || { income: 0, spend: 0, count: 0, from: null },
      fundedFromSavings: summary.fundedFromSavings || { spend: 0, count: 0 },
      foreign: summary.foreign,
      uncountedIncome: (summary.uncatIncome || 0) + ((summary.unknown && summary.unknown.income) || 0),
      unreadable: unreadableAmounts(p),
      /* Rows dated inside this period that sit in another month's file, which
         the file-month fast path (period.js txInRange, and unreadableAmounts
         below) never reads for it: counted by reconcile(), in none of the
         figures above (2026-11-11 audit, task 5). A count and the files, for
         the hero's sentence; src/misfiled.js holds the rule. Only the rows
         the BUDGET lens would have kept, like `unreadable` above: a misfiled
         row the figures would have held out anyway is not what they are
         short by. (The Transactions page lists every one.)

         Read on first use and kept for THIS snapshot only: finding them walks
         every row in the vault, a Dashboard paint builds this snapshot several
         times, and only the hero's qualifier list (and the API that carries
         it) asks. Eagerly it cost 2.7 ms of a 77 ms paint at five years of
         history — in the pipeline the same audit's task 9 was thinning. */
      get misfiled() { return misfiled || (misfiled = ctx.misfiledTx(p, { budgetOnly: true })); },
    };
  }

  /* How many amounts this period's figures are counting as 0 because the cell
     could not be read (L8-02). Budget rows of the saved file, and the
     transaction rows in the period that the budget figures actually read:
     not excluded, not in a `budget: false` account. A row the totals already
     hold out is not what makes the figure wrong, and saying "1 amount could
     not be read" about money the hero never counted would be a caveat with
     no figure under it. A pure count: the sentence, and where it goes, are
     the hero's. */
  function unreadableAmounts(p) {
    const { start, end } = periodRange(p);
    const out = { budget: (S.budgets[p] || []).filter(amountUnreadable).length, tx: 0 };
    const held = ctx.nonBudgetLabels();
    for (const f of Object.values(S.txFiles)) {
      if (fileOutsideWindow(f.month, start, end) || held.has(f.label)) continue;
      for (const r of f.rows) if (!r.excluded && r.date >= start && r.date <= end && amountUnreadable(r)) out.tx++;
    }
    out.count = out.budget + out.tx;
    return out;
  }

  /* The book: every account reconciled ONCE, and the figures the Dashboard's
     cards derive from that pass. On 1.38.0 the Dashboard ran reconcile() over
     every account three times in one render (the what's-left card, the drift
     note and net worth), each with its own filter. */
  /* Once per RENDER PASS (2026-11-11 audit, task 9b): the Dashboard asks four
     times in one paint — the what's-left card, the position tiles, the Debt
     tile's count and the drift note — and each was a reconcile() of every
     account. Kept only for the length of one synchronous render
     (src/render-pass.js); outside a pass, and on the next render, it is
     computed again, so an edit that never reloads still moves it. Callers
     share the object within a pass and only read it. */
  function bookFigures() {
    return ctx.passMemo('bookFigures', computeBookFigures);
  }
  function computeBookFigures() {
    const cur = S.settings.currency;
    const idx = accountIndex();
    const reconciled = new Map();
    const unplacedBy = new Map();
    const confirmDayBy = new Map();
    let drift = 0, driftForeign = 0, driftUnplaced = 0;
    for (const a of S.accounts) {
      const rec = reconcile(a, (idx.get(a) || {}).rows || []);
      reconciled.set(a, rec);
      const foreign = isForeign(a, cur);
      const sym = symbolOf(a, cur);
      /* The what's-left card's disclosures: in-budget accounts only. */
      if (rec.unreadable && a.in_budget !== false) unplacedBy.set(sym, (unplacedBy.get(sym) || 0) + rec.unreadable);
      if (rec.sameDay && rec.sameDay.count && a.in_budget !== false) {
        const at = confirmDayBy.get(sym) || { count: 0, net: 0 };
        confirmDayBy.set(sym, { count: at.count + rec.sameDay.count, net: at.net + rec.sameDay.net });
      }
      /* The drift note's: household currency only, unreadable rows counted
         on every verdict (an all-undatable account comes back 'clean'). */
      if (!foreign) driftUnplaced += rec.unreadable || 0;
      if (rec.state === 'drift') { if (foreign) driftForeign++; else drift += rec.delta; }
    }
    /* The pass above IS the implied book's: balanceBook used to call
       impliedAccounts(), which reconciled every account a second time with
       the same rows and the same clock (2026-11-11 audit, task 9 — half the
       reconcile() calls in a paint). Handed over rather than recomputed; the
       rule that turns a verdict into a balance is still impliedAccounts'. */
    const balances = balanceBook(reconciled);
    return {
      reconciled, unplacedBy, confirmDayBy,
      drift: { drift, driftForeign, driftUnplaced },
      stale: stalenessSummary(S.accounts),
      /* The Debt tile's "all on N accounts", counted on the basis and scope of
         the amount beside it (worth().fromAccounts over the implied, readable,
         household-currency accounts): a STATED overdraft a later deposit has
         cleared, a euro card and an unreadable balance are none of them in
         that amount, so none of them is in this count. */
      overdrawn: balances.implied.accounts.filter(a => (a.balance || 0) < 0).length,
      balances,
    };
  }

  /* The balance book: the household's accounts summed ONCE on each of the
     two bases a page may print, with the difference between them named.

     `stated` is the balance: line of each account file — a claim with an
     age. `implied` is that claim rolled forward by the rows dated after it
     (impliedAccounts, one as-of across the app — ISSUE 44). On 1.41.1 the
     Savings KPIs and the Accounts page summed the first and the Dashboard
     tile, the Savings chart, the Score and the Report summed the second, each
     in its own loop; on the vault this was built against the Savings page
     printed one invested figure above a chart segment reading another some
     R 17 000 higher, and nothing on that page said the gap between them was
     rows nobody had confirmed yet. Both bases live here so a page
     that prints one is handed the other, and the drift, with it. Since the
     2026-11-11 audit no page LEADS with `stated`: Accounts went implied with
     discussion #124 and the Savings KPIs, the last, with task 7 — each prints
     what the stated balances read beneath its implied figure.

     Home currency only, the way every total in this app is (currency.js);
     the foreign accounts are `others`, named beside the book and never
     summed into it. An unreadable balance — "about 300" — is held out of
     BOTH bases, matching the Accounts hero's own rule: a figure that cannot
     be read cannot be added. Types are case-folded through accountType();
     owners through netByOwner(), the Accounts page's own rule. */
  function balanceBook(reconciled) {
    const cur = S.settings.currency;
    const declared = Array.isArray(S.settings.owners) ? S.settings.owners : [];
    const summarise = (accounts, all) => {
      const byType = {};
      let positive = 0, negative = 0;
      for (const a of accounts) {
        const bal = Number(a.balance) || 0;
        const t = accountType(a) || 'other';
        byType[t] = (byType[t] || 0) + bal;
        if (bal > 0) positive += bal; else negative -= bal;
      }
      for (const t of Object.keys(byType)) byType[t] = Math.round(byType[t] * 100) / 100 || 0;
      return {
        accounts, byType, byOwner: netByOwner(accounts, declared),
        /* The foreign accounts on the same base, named (pairs of symbol and
           total) and listed, for the disclosures a page prints beside a
           home-currency figure — never summed into it. */
        others: splitByCurrency(all, cur).others,
        foreignAccounts: all.filter(a => isForeign(a, cur)),
        positive: Math.round(positive * 100) / 100 || 0,
        negative: Math.round(negative * 100) / 100 || 0,
        net: Math.round((positive - negative) * 100) / 100 || 0,
      };
    };
    const statedAll = S.accounts.filter(balanceReadable);
    const impliedAll = impliedAccounts(undefined, reconciled).filter(balanceReadable);
    const stated = summarise(splitByCurrency(statedAll, cur).primary, statedAll);
    const implied = summarise(splitByCurrency(impliedAll, cur).primary, impliedAll);
    const driftByType = {};
    for (const t of new Set([...Object.keys(stated.byType), ...Object.keys(implied.byType)])) {
      const d = Math.round(((implied.byType[t] || 0) - (stated.byType[t] || 0)) * 100) / 100;
      if (d) driftByType[t] = d;
    }
    return {
      stated, implied,
      drift: Math.round((implied.net - stated.net) * 100) / 100 || 0,
      driftByType,
      others: stated.others,
    };
  }

  ctx.provide({ categoryActualsInRange, budgetVsActualRows, categorySpendRows, categorySplitBreakdowns, categoryGap, planFigures, periodFigures, bookFigures });
};
module.exports.balanceReadable = balanceReadable;
module.exports.liveBalance = liveBalance;
module.exports.amountUnreadable = amountUnreadable;
module.exports.remainderDecimals = remainderDecimals;
module.exports.printedRemainder = printedRemainder;
module.exports.printedDifference = printedDifference;
module.exports.stripRemainders = stripRemainders;
module.exports.printedParts = printedParts;
module.exports.usedToneClass = usedToneClass;
module.exports.assumedNoteAmount = assumedNoteAmount;
