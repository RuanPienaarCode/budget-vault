'use strict';
/* The phone Transactions ledger groups the rows it is handed by day and puts a
   NET on each day's header. This pins the two pure functions behind that
   (src/tx-ledger.js) — and, above all, that the net is the app's own money rule
   and not a second one.

   WHICH RULE. The page prints no totals of its own, so the day net reads the
   ledger seam the Dashboard reads (src/ledger.js: stamp() once, tally() under a
   lens) under the BUDGET lens. That is what "excluded rows skipped, home
   currency" means in this app, and it is why a foreign-account row is named
   beside the net rather than added into it (src/currency.js: sum the household's
   currency, state every other symbol, convert nothing). The negative controls
   below compare the day net with an independent tally() of the same rows, so a
   rewrite that sums the amounts itself fails.

   What is pinned:
     1. grouping — consecutive rows of one date make one day, order kept; no rows
        make no days
     2. an Excluded row is listed but never added to the net; a day of nothing but
        Excluded rows has no net at all (null), not "R 0,00"
     3. a credit-only day nets positive
     4. a day with rows in another currency: the household net stays in its own
        currency, the foreign rows are summed per symbol and named
     5. a split parent (Excluded by construction) is out, its parts are in, so a
        split line is counted once
     6. an unreadable amount is named, so the header can say the net is short, and
        is held out of the net rather than added as a made-up zero
     7. every row the day's figures leave out is handed back (`leftOut`), so the
        page can mark it: an account outside the budget, a transfer, money paid
        from a fund (D2, December 2026 audit)
     8. unsavedCount: edited rows that are still on a dirty file, plus removed rows

     node tests/tx-ledger.test.cjs */

const assert = require('assert');

let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const eq = (a, b, m) => { assert.deepStrictEqual(a, b, m); checks++; };

const { groupByDay, dayFigures, ledgerDays, unreadableAmount, unsavedCount } = require('../src/tx-ledger');
const { stamp, tally, LENSES } = require('../src/ledger');

/* An item as filteredRows() hands it out: the row's own fields plus its account
   label, and `_row` standing for the live row. */
const item = (date, desc, amount, extra = {}) => {
  const row = { date, desc, cat: 'Groceries', amount, excluded: false, note: '', ...extra };
  return { ...row, label: extra.label || 'Cheque', _row: row };
};
const ENV = {
  nonBudgetLabels: new Set(),
  foreignLabels: new Map([['Euro', '€']]),
  earmarkedLabels: new Set(),
  catType: () => 'expense',
  catKnown: () => true,
};

/* ---- 1. grouping ------------------------------------------------------------ */
eq(groupByDay([]), [], 'no rows make no days');
{
  const rows = [item('2026-11-26', 'A', -10), item('2026-11-26', 'B', -20), item('2026-11-25', 'C', -5), item('2026-11-26', 'D', -1)];
  const g = groupByDay(rows);
  eq(g.map(d => d.date), ['2026-11-26', '2026-11-25', '2026-11-26'], 'consecutive rows of one date are one day; a date met again later starts another (the list is already date-sorted, so this never happens on the page)');
  eq(g[0].items.map(r => r.desc), ['A', 'B'], 'rows keep the order they arrived in');
}

/* ---- 2. an Excluded row is listed, never added ------------------------------- */
{
  const day = [item('2026-11-26', 'Shop', -100), item('2026-11-26', 'Refund of a thing', 40), item('2026-11-26', 'Gift out', -999, { excluded: true })];
  const f = dayFigures(day, ENV);
  eq(f.net, -60, 'the day net skips the Excluded row');
  eq(f.net, tally(stamp(day, ENV), LENSES.BUDGET).net, 'and is exactly the BUDGET tally of the same rows (the app\'s own rule, not a second sum)');
  eq(f.counted, 2, 'two rows were counted');
  eq(f.foreign, [], 'no foreign rows');
  const only = dayFigures([item('2026-11-26', 'Gift', -50, { excluded: true })], ENV);
  eq(only.net, null, 'a day of nothing but Excluded rows has no net');
  eq(only.counted, 0, 'counted says why');
}

/* ---- 3. a credit-only day --------------------------------------------------- */
{
  const f = dayFigures([item('2026-11-30', 'Salary', 20000.5, { cat: 'Salary' }), item('2026-11-30', 'Interest', 12.25)], ENV);
  eq(f.net, 20012.75, 'a credit-only day nets positive, to the cent');
}

/* ---- 4. a day across currencies --------------------------------------------- */
{
  const day = [
    item('2026-11-26', 'Shop', -100),
    item('2026-11-26', 'Hotel', -900, { label: 'Euro' }),
    item('2026-11-26', 'Taxi', -20.1, { label: 'Euro' }),
    item('2026-11-26', 'Hotel deposit back', 5, { label: 'Euro', excluded: true }),
  ];
  const f = dayFigures(day, ENV);
  eq(f.net, -100, 'the household net does not add the euro rows');
  eq(f.net, tally(stamp(day, ENV), LENSES.BUDGET).net, 'and is the BUDGET tally');
  eq(f.foreign.length, 1, 'the euro is named once');
  eq([f.foreign[0].symbol, f.foreign[0].amount, f.foreign[0].label], ['€', -920.1, 'Euro'], 'summed in its own currency, an Excluded euro row left out, with an account label to print it by');
  eq(f.counted, 1, 'counted is the household rows only');
  const euroOnly = dayFigures([item('2026-11-26', 'Hotel', -900, { label: 'Euro' })], ENV);
  eq(euroOnly.net, null, 'a day with only foreign rows has no household net');
  eq(euroOnly.foreign.length, 1, 'but still names the euro');
}

/* ---- 5. a split is counted once --------------------------------------------- */
{
  const day = [
    item('2026-11-26', 'Supermarket', -900, { excluded: true, split: 'parent' }),
    item('2026-11-26', 'Supermarket', -600, { split: 'part' }),
    item('2026-11-26', 'Supermarket', -300, { split: 'part', cat: 'Household' }),
  ];
  eq(dayFigures(day, ENV).net, -900, 'the parent is out and its parts are in: R900, not R1 800');
}

/* ---- 7. the rows the header leaves out ---------------------------------------- */
{
  const env = { ...ENV, nonBudgetLabels: new Set(['Joint']), earmarkedLabels: new Set(['Holiday']), catType: c => (c === 'Transfer' ? 'transfer' : 'expense') };
  const day = [
    item('2026-11-26', 'Shop', -780),
    item('2026-11-26', 'Joint shop', -186, { label: 'Joint' }),
    item('2026-11-26', 'To savings', -5000, { cat: 'Transfer' }),
    item('2026-11-26', 'Hotel', -700, { label: 'Holiday' }),
    item('2026-11-26', 'Gift out', -999, { excluded: true }),
    item('2026-11-26', 'Taxi', -20, { label: 'Euro' }),
    item('2026-11-26', 'Flat rent', 0, { amountRaw: '-13 038,0O' }),
  ];
  const f = dayFigures(day, env);
  eq(f.net, -780, 'fixture: the net is the one budget row');
  eq([...f.leftOut].map(i => i.desc), ['Joint shop', 'To savings', 'Hotel', 'Gift out'],
    'every row the header leaves out is handed back: the foreign row it names and the amount it could not read are not among them');
  const inNet = day.filter(i => !f.leftOut.has(i) && i.label !== 'Euro' && !unreadableAmount(i));
  eq(inNet.reduce((s, i) => s + i.amount, 0), f.net, 'so the rows left unmarked add up to the net above them');
}

/* ---- 6. an unreadable amount is counted ------------------------------------- */
{
  const bad = item('2026-11-26', 'Flat rent', 0, { amountRaw: '-13 038,0O' });
  const good = item('2026-11-26', 'Water', -10, { amountRaw: '-10,00' });
  ok(unreadableAmount(bad) && !unreadableAmount(good), 'a cell the loader could not read at all is unreadable; one merely written in another format is not');
  eq(dayFigures([bad, good], ENV).unreadable, 1, 'the day says how many cells it could not read');
  eq(dayFigures([good], ENV).unreadable, 0, 'and none when it read them all');
  const mixed = dayFigures([bad, good], ENV);
  eq([mixed.net, mixed.counted], [-10, 1], 'an unreadable amount is held out of the net and of the count, not added as a made-up zero');
  const onlyBad = dayFigures([bad], ENV);
  eq([onlyBad.net, onlyBad.counted, onlyBad.unreadable], [null, 0, 1], 'a day of nothing but unreadable amounts has no net ("R 0,00" would claim an even day), and says what it could not read');
}

/* ---- ledgerDays: grouping + figures in one go ------------------------------- */
{
  const rows = [item('2026-11-26', 'A', -10), item('2026-11-25', 'B', 5)];
  const days = ledgerDays(rows, ENV);
  eq(days.map(d => [d.date, d.net]), [['2026-11-26', -10], ['2026-11-25', 5]], 'every day carries its own net');
  eq(days[0].items.length, 1, 'and its rows');
  eq(ledgerDays([], ENV), [], 'nothing in, nothing out');
}

/* ---- 8. the unsaved count ---------------------------------------------------- */
{
  const a = { desc: 'a' }, b = { desc: 'b' }, c = { desc: 'c' }, gone = { desc: 'gone' };
  const clean = { dirty: false, rows: [c] };
  const dirty = { dirty: true, rows: [a, b] };
  const edited = new Set([a, c, gone]);
  eq(unsavedCount([clean, dirty], edited, new Map()), 1, 'only edited rows that are still on a DIRTY file count (c is on a saved file, gone is on none)');
  eq(unsavedCount([clean, dirty], edited, new Map([[dirty, 2], [clean, 5]])), 3, 'rows removed from a dirty file add to it; a clean file\'s removals are already saved');
  eq(unsavedCount([], new Set(), new Map()), 0, 'nothing edited, nothing unsaved');
}

console.log(`PASS tx-ledger — day grouping, the day net under the BUDGET lens (Excluded out, foreign named, splits once), the unsaved count (${checks} checks)`);
