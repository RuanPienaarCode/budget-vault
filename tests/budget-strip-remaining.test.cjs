'use strict';
/* The Budget page's four summary tiles (2026-11-28 owner decisions).

   The strip used to be Planned income · Total budgeted · Left to budget (the
   conditional statement tile) · Total spent. It is now

        Remaining · Planned income · Total budgeted · Total spent

   - REMAINING (`bud-remaining`) leads the strip and takes over the statement
     figure's styling. It is income RECEIVED so far, less Total spent, less
     what moved into savings funds this period — "what is actually left to
     use". A rand moved to a fund is neither spent (ADR-0005 leaves set-aside
     out of `spent`) nor available, so without the third term R 1 000 saved
     left Remaining R 1 000 too high. A magnitude is printed and the label
     carries the direction ("Remaining" / "Spent beyond income").
   - Its first note line is the SUM, each term its own data-fig:
     "R 30 000 received − R 12 100 spent − R 1 000 saved" (the saved term only
     once it is a whole rand or more). Its second is "R 5 400 still budgeted":
     the SAME figure as the Total budgeted card's "remaining" line.
   - TOTAL BUDGETED gains a FIRST note line, "R 5 400 remaining" (plan less
     spent, red "over budget" past it), and the old statement figure — income
     less the plan — survives as a line on that card at its old data-fig,
     `bud-unallocated`, still a magnitude with the direction in the words.

   The arithmetic is figures.js stripRemainders / printedDifference, pure, so
   the first half of this file runs without a page; the second half drives the
   REAL budgets view over a synthetic household (no real statement data).

   Test cases, by name:
     P1  R 41 250 less R 6 401 reads R 34 849 remaining
     P2  one subtracted term IS printedRemainder (grid sweep)
     P3  three terms: 40 238 − 6 401 − 500, and the control that the unrounded
         difference prints differently
     P4  three terms never flip the sign of the true remainder (sweep)
     P5  a remainder that prints as R 0 but is not nothing keeps its cents, and
         stays on the right side
     P6  over budget / spent beyond income are `over`, as magnitudes
     P7  a net withdrawal (negative moved) is read as nothing
     P8  the saved term is shown from half a unit up (movedWhole)
     S1  four tiles, Remaining first, top and bottom strips alike
     S2  Remaining is the printed difference of its own sum's terms
     S3  Remaining wears the statement styling: left, pos, gradient class
     S4  Total budgeted: "remaining" is the first line, then the share
     S5  "still budgeted" is the same figure as the card's remaining line
     S6  the old statement figure survives as a line, at bud-unallocated
     S7  saved > 0: the third term is drawn and equals the saved-so-far figure
     S8  over budget: red "over budget" magnitude on the card, no "still
         budgeted" line
     S9  spent beyond income: label, `over` ink, magnitude with no minus sign
     S10 over planned income is red on the card

     node tests/budget-strip-remaining.test.cjs */
const assert = require('assert');
const { B, tx, base, account, cat, find, hasClass, textOf, pinClock, mountFor } = require('./helpers/dash-audit.cjs');
const H1 = require('./figures/household.cjs');
const { printedRemainder, printedDifference, stripRemainders } = require('../src/figures');
const i18n = require('../src/i18n');

let checks = 0;
const eq = (a, b, m) => { assert.deepStrictEqual(a, b, m); checks++; };
const ok = (c, m) => { assert.ok(c, m); checks++; };

/* ---- P. the pure arithmetic ---------------------------------------------- */

/* P1 — the owner's own example. */
{
  const r = stripRemainders({ planTotal: 41250, received: 50000, spent: 6401, moved: 0 });
  eq(r.ofBudget, { value: 34849, decimals: 0, over: false }, 'P1: R 41 250 less R 6 401 is R 34 849, not over');
}

/* P2 — with one term the general rule IS the two-term one the Dashboard hero
   and the old tile used, over a grid that includes every half-unit edge. */
{
  let bad = 0;
  for (let a = 0; a <= 30; a += 0.25) {
    for (let b = 0; b <= 30; b += 0.25) {
      const x = printedRemainder(a, b), y = printedDifference(a, [b]);
      if (x.value !== y.value || x.decimals !== y.decimals) bad++;
    }
  }
  eq(bad, 0, 'P2: printedDifference(a, [b]) equals printedRemainder(a, b) on the whole grid');
}

/* P3 — three terms, as printed; the control shows the rounding matters. */
{
  eq(stripRemainders({ planTotal: 0, received: 40238, spent: 6401, moved: 500 }).ofIncome.value, 33337,
    'P3: R 40 238 less R 6 401 less R 500 is R 33 337');
  /* Each term rounds the way money() prints it, THEN they are subtracted:
     1 000,50 / 400,50 / 200,50 print as 1 001 / 401 / 201. */
  const c = stripRemainders({ planTotal: 0, received: 1000.5, spent: 400.5, moved: 200.5 });
  eq(c.ofIncome.value, 399, 'P3: the difference of the printed terms, 1 001 − 401 − 201');
  eq(Math.round(1000.5 - 400.5 - 200.5), 400,
    'P3 control: rounding the true remainder on its own says 400, a figure the three printed terms do not add to');
  const sub = stripRemainders({ planTotal: 0, received: 1000, spent: 400, moved: 0.4 });
  eq(sub.ofIncome.value, 600, 'P3: a saved term under half a unit prints as nothing and takes nothing off');
}

/* P4 — sweep: whatever the roundings do, the sign of a non-zero true
   remainder is the sign printed. */
{
  let flips = 0, n = 0;
  for (let a = 0; a <= 3; a += 0.1) for (let b = 0; b <= 2; b += 0.1) for (let c = 0; c <= 2; c += 0.1) {
    const exact = Math.round((a - b - c) * 100);
    const r = stripRemainders({ planTotal: 0, received: a, spent: b, moved: c }).ofIncome;
    n++;
    if (exact !== 0 && Math.sign(r.value) !== Math.sign(exact)) flips++;
    if (exact < 0 && !r.over) flips++;
    if (exact >= 0 && r.over) flips++;
  }
  eq(flips, 0, `P4: no sign flips across ${n} three-term combinations`);
  /* the case that motivated it: 1,4 less 0,5 less 0,5 is a true +0,4 */
  eq(printedDifference(1.4, [0.5, 0.5]), { value: 0.4, decimals: 2 }, 'P4: 1,4 − 0,5 − 0,5 is +0,40, not the printed −1');
}

/* P5 — printed zero with a real remainder. */
{
  const over = stripRemainders({ planTotal: 1000, received: 1000.1, spent: 1000.4, moved: 0 });
  eq(over.ofBudget, { value: -0.4, decimals: 2, over: true }, 'P5: R 0,40 over the plan prints to the cent and reads as over');
  const left = stripRemainders({ planTotal: 0, received: 1000.4, spent: 1000.1, moved: 0 }).ofIncome;
  eq(left, { value: 0.3, decimals: 2, over: false }, 'P5: and the mirror, R 0,30 left, not over');
  eq(stripRemainders({ planTotal: 5, received: 5, spent: 5, moved: 0 }).ofIncome, { value: 0, decimals: 0, over: false }, 'P5: exactly nothing left is a clean R 0');
}

/* P6 — direction is a flag; the magnitude is the caller's to print. */
{
  const r = stripRemainders({ planTotal: 7000, received: 5000, spent: 10500, moved: 0 });
  eq([r.ofBudget.over, r.ofBudget.value], [true, -3500], 'P6: spent past the plan is over budget by 3 500');
  eq([r.ofIncome.over, r.ofIncome.value], [true, -5500], 'P6: spent past income is over, 5 500');
}

/* P7 — only money moving IN comes off. */
{
  const withdrawn = stripRemainders({ planTotal: 0, received: 1000, spent: 100, moved: -400 });
  const none = stripRemainders({ planTotal: 0, received: 1000, spent: 100, moved: 0 });
  eq(withdrawn.ofIncome, none.ofIncome, 'P7: a net withdrawal from funds does not raise Remaining past what arrived');
  eq(withdrawn.movedWhole, 0, 'P7: and is never a "saved" term');
}

/* P8 — the saved fragment's threshold is the printed one. */
{
  eq([0.4, 0.5, 0.99, 1, 499.5].map(m => stripRemainders({ planTotal: 0, received: 9, spent: 0, moved: m }).movedWhole),
    [0, 1, 1, 1, 500], 'P8: movedWhole is the saved term as printed (half a unit rounds up, the way money() prints)');
}

/* ---- S. on screen ---------------------------------------------------------- */

/* The first money figure in a string, as a number: "R 12 000,50 left" -> 12000.5.
   The formatter's spaces and NBSPs are not the subject. */
const num = s => {
  const m = String(s).match(/R[\s  ]?(\d{1,3}(?:[\s  ]\d{3})+|\d+)(?:,(\d{2}))?/);
  return m ? Number(m[1].replace(/[\s  ]/g, '') + (m[2] ? '.' + m[2] : '')) : null;
};

const budget = ({ planSalary, groceriesBudget, fuelBudget }) =>
  '---\nkind: budget\n---\n\n| Category | Type | Amount | Notes |\n|---|---|---:|---|\n'
  + `| Salary | income | ${planSalary.toFixed(2)} |  |\n| Groceries | expense | ${groceriesBudget.toFixed(2)} |  |\n`
  + `| Fuel | expense | ${fuelBudget.toFixed(2)} |  |\n| Emergency fund | savings | 2000.00 |  |\n`;
const files = ({ salary = 20000, planSalary = 20000, groceriesBudget = 6000, fuelBudget = 4000 } = {}) => ({
  ...base(),
  [`${B}/Categories/Fuel.md`]: cat('expense'),
  [`${B}/Categories/Emergency fund.md`]: cat('savings'),
  [`${B}/Accounts/Cheque.md`]: account('Cheque', { balance: '30000.00', balance_updated: '2026-09-01' }),
  [`${B}/Budgets/2026-09.md`]: budget({ planSalary, groceriesBudget, fuelBudget }),
  [`${B}/Transactions/Cheque/2026-09.md`]: tx([
    ...(salary ? [['2026-09-01', 'Salary', 'Salary', salary]] : []),
    ['2026-09-03', 'Checkers', 'Groceries', -6500],
    ['2026-09-04', 'Engen', 'Fuel', -4000],
    ['2026-09-05', 'Fund debit order', 'Emergency fund', -2000],
  ]),
});

async function strip(fileMap, { period = '2026-09', today = '2026-09-20' } = {}) {
  const unpin = pinClock(today);
  try {
    const M = await mountFor(fileMap, { period });
    M.ctx.switchView = () => {};
    M.ctx.renderBudgets();
    const top = M.nodes.get('#budTotalsTop'), bottom = M.nodes.get('#budTotalsBottom');
    const tiles = host => host.children.filter(c => hasClass(c, 'bud-total'));
    const fig = (name, host = top) => find(host, n => n.attrs && n.attrs['data-fig'] === name)[0];
    return { top, bottom, tiles, fig, text: name => textOf(fig(name)), host: M.ctx };
  } finally { unpin(); }
}
const tileFigs = (S, host) => S.tiles(host).map(t => {
  const v = find(t, n => hasClass(n, 'bud-total-v'))[0];
  return v && v.attrs ? v.attrs['data-fig'] : null;
});

(async () => {
  const S = await strip(files());
  /* The household: income 20 000 received, plan 12 000 (10 000 spending + 2 000
     set aside), spent 10 500 (the fund debit order is set-aside, not spent). */

  /* S1 */
  const ORDER = ['bud-remaining', 'bud-income', 'bud-budgeted', 'bud-spent'];
  eq(tileFigs(S, S.top), ORDER, 'S1: Remaining, Planned income, Total budgeted, Total spent — always four, top strip');
  eq(tileFigs(S, S.bottom), ORDER, 'S1: and the bottom strip draws the same four in the same order');
  eq(S.tiles(S.top).map(t => find(t, n => hasClass(n, 'bud-total-l'))[0].textContent),
    [i18n.t('bud.total.remaining'), i18n.t('bud.total.income'), i18n.t('bud.total.budgeted'), i18n.t('bud.total.spent')],
    'S1: with their labels');

  /* S2 */
  const received = num(S.text('bud-remaining-received')), spent = num(S.text('bud-remaining-spent'));
  eq([received, spent], [20000, 10500], 'S2: the sum names received income and Total spent');
  ok(!S.fig('bud-remaining-saved'), 'S2: and no "saved" term when nothing moved into a fund');
  eq(num(S.text('bud-remaining')), received - spent, 'S2: Remaining is the difference of the figures printed in its own sum');
  eq(num(S.text('bud-spent')), spent, 'S2: and the spent term is the Total spent tile\'s figure');
  ok(/received\s*−\s*R[\s  ]?10[\s  ]?500 spent/.test(textOf(find(S.top, n => hasClass(n, 'bud-note-sum'))[0])),
    'S2: the terms read as a sum, joined by a minus sign');

  /* S3 */
  const remTile = S.tiles(S.top)[0], remVal = S.fig('bud-remaining');
  ok(hasClass(remTile, 'bud-total-left') && hasClass(remTile, 'is-pos'), 'S3: the statement tile styling moved with the figure');
  ok(hasClass(remVal, 'is-left') && hasClass(remVal, 'is-pos') && !hasClass(remVal, 'over'), 'S3: gradient figure, not red, while positive');

  /* S4 */
  const budgetedNote = find(S.tiles(S.top)[2], n => hasClass(n, 'bud-total-n'))[0];
  const lines = budgetedNote.children.filter(c => c.attrs && c.attrs['data-fig']).map(c => c.attrs['data-fig']);
  eq(lines, ['bud-budget-remaining', 'bud-budgeted-note', 'bud-unallocated', 'bud-budgeted-setaside'],
    'S4: Budget remaining is the card\'s FIRST line; the share, the old statement figure and the savings line follow');
  eq(num(S.text('bud-budget-remaining')), num(S.text('bud-budgeted')) - num(S.text('bud-spent')),
    'S4: it is Total budgeted less Total spent, as printed on the strip (12 000 − 10 500)');
  ok(/remaining$/.test(S.text('bud-budget-remaining').trim()), 'S4: worded as remaining');

  /* S5 */
  eq(S.text('bud-remaining-budgeted').replace(/\s*still budgeted$/, ''), S.text('bud-budget-remaining').replace(/\s*remaining$/, ''),
    'S5: "still budgeted" is the same printed figure as the card\'s remaining line');

  /* S6 */
  eq(num(S.text('bud-unallocated')), 8000, 'S6: the planned income (20 000) less the plan (12 000) survives as a line');
  ok(/left to budget$/.test(S.text('bud-unallocated').trim()), 'S6: plain "left to budget" while positive');
  ok(!hasClass(S.fig('bud-unallocated'), 'text-danger'), 'S6: and not red');

  /* S7: the saved term — the committed household moved R 1 000 into a fund. */
  {
    const unpin = pinClock(H1.TODAY);
    let H;
    try {
      const M = await mountFor(H1.SEED, { period: H1.PERIOD });
      M.ctx.switchView = () => {};
      M.ctx.renderBudgets();
      H = M.nodes.get('#budTotalsTop');
    } finally { unpin(); }
    const f = name => textOf(find(H, n => n.attrs && n.attrs['data-fig'] === name)[0]);
    const [r, s, v] = ['bud-remaining-received', 'bud-remaining-spent', 'bud-remaining-saved'].map(n => num(f(n)));
    eq([r, s, v], [30000, 12100, 1000], 'S7: received, spent and SAVED are all named in the sum');
    eq(num(f('bud-remaining')), r - s - v, 'S7: Remaining takes the saved money off (16 900, not 17 900)');
    ok(num(f('bud-remaining')) !== r - s, 'S7 control: income less spent alone would have said 17 900');
    const savedSoFar = find(H, n => n.attrs && n.attrs['data-fig'] === 'bud-note-setaside')[0];
    eq(num(textOf(savedSoFar)), v, 'S7: and the term is the "saved so far" sentence\'s first figure, one reading');
    eq(num(f('bud-remaining-budgeted')), num(f('bud-budget-remaining')), 'S7: still budgeted repeats the card\'s remaining');
  }

  /* S8: over budget — the plan cut to 3 000 + 2 000 + 2 000 set aside = 7 000,
     spent still 10 500. */
  {
    const O = await strip(files({ groceriesBudget: 3000, fuelBudget: 2000 }));
    eq(num(O.text('bud-budgeted')), 7000, 'S8: premise: the plan is now R 7 000');
    const t = O.text('bud-budget-remaining');
    eq(num(t), 3500, 'S8: the overspend against the plan, as the difference of the printed figures (10 500 − 7 000)');
    ok(/over budget$/.test(t.trim()) && !/remaining/.test(t), `S8: worded as over budget, not as remaining (got "${t}")`);
    ok(!/[-\u2212]/.test(t), 'S8: a magnitude, never a minus sign');
    ok(hasClass(O.fig('bud-budget-remaining'), 'text-danger'), 'S8: toned red');
    ok(!O.fig('bud-remaining-budgeted'), 'S8: and nothing is "still budgeted" once the plan is spent');
    ok(num(O.text('bud-remaining')) === 9500, 'S8: Remaining is income-based and is untouched by the plan');
  }

  /* S9: spent beyond income — no salary landed, R 10 500 spent. */
  {
    const N = await strip(files({ salary: 0 }));
    const val = N.fig('bud-remaining');
    eq(num(N.text('bud-remaining-received')), 0, 'S9: premise: nothing received');
    eq(num(textOf(val)), 10500, 'S9: the magnitude is printed (10 500)');
    ok(!/[-\u2212]/.test(textOf(val)), 'S9: with no minus sign');
    ok(hasClass(val, 'over') && !hasClass(val, 'is-pos'), 'S9: red ink, no gradient');
    eq(textOf(find(N.tiles(N.top)[0], n => hasClass(n, 'bud-total-l'))[0]), i18n.t('bud.total.remainingOver'),
      'S9: the label carries the direction');
    ok(N.fig('bud-remaining-budgeted') && num(N.text('bud-remaining-budgeted')) === 1500,
      'S9: the plan can still have money in it while income has not arrived (12 000 − 10 500 = 1 500)');
    ok(!hasClass(N.tiles(N.top)[0], 'is-pos'), 'S9: and the tile loses its positive card');
  }

  /* S10: over planned income — income planned at 10 000 against a 12 000 plan. */
  {
    const P = await strip(files({ planSalary: 10000 }));
    const t = P.text('bud-unallocated');
    eq(num(t), 2000, 'S10: the planned income less the plan, as a magnitude');
    ok(/over planned income$/.test(t.trim()), `S10: worded as over planned income (got "${t}")`);
    ok(hasClass(P.fig('bud-unallocated'), 'text-danger'), 'S10: toned red');
    ok(!/[-\u2212]/.test(t), 'S10: no minus sign');
  }

  console.log(`PASS — the Budget strip's four tiles: Remaining first (income received − spent − saved), the card's remaining line, the surviving statement figure (${checks} checks).`);
})().catch(e => { console.error(e); process.exit(1); });
