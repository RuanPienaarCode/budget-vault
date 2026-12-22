'use strict';
/* The phone Transactions ledger, pure half: which rows make a day, what a day
   nets to, and how many edits are waiting for Save.

   No DOM, no ctx, no `require('obsidian')`: views/tx-phone.js draws, this
   decides, and tests/tx-ledger.test.cjs runs it in bare node.

   THE DAY NET IS NOT A NEW MONEY RULE. The Transactions page prints no totals
   of its own, and a header that said "Net −R 3 054,02" over rows summed by a
   loop written for the occasion would be a second reading of "which rows
   count" — the shape this repo's reconciliation gate exists to catch. So the
   day's rows are stamped once and tallied under the BUDGET lens, the same two
   calls the Dashboard hero makes (src/ledger.js): an Excluded row is listed on
   the page and left out of the net, a split's parent is out and its parts are
   in, and a row on an account in another currency is not added into a
   household-currency figure.

   That last point is src/currency.js's rule, not a choice made here: sum the
   household's own currency, STATE every other symbol beside it, convert
   nothing. The BUDGET lens drops a foreign row whole, so the foreign rows come
   back separately — summed per symbol, under the same two vetoes the lens's own
   disclosure applies (not Excluded, not on a non-budget account) — for the
   header to name. Nothing is converted and nothing is silently left out.

   The lens also holds out the rows the Dashboard holds out for its own reasons
   (an account opted out of the budget, a transfer category, money paid out of
   an earmarked fund). They are still listed; they are not in the net, exactly
   as they are in no Dashboard figure, and `leftOut` hands them back so the row
   itself can say so: "Net −R 780" stood over a row of 780 and one of 186 with
   nothing on either to say which one it was (D2, December 2026 audit). `lens` is a parameter so that is one
   word to change, and the test compares against tally() so it cannot drift.

   `net` is null, not 0, when the lens counted no row: a day of only Excluded
   rows nets to nothing, and "R 0,00" would claim the household's day was
   exactly even. */

const { stamp, tally, LENSES } = require('./ledger');
const { normalizeAmount, roundCents } = require('./amount');

/* Is this row's Amount a cell the loader could not read AT ALL — as opposed to
   one merely written in a format normalizeAmount reads correctly (and the
   loader keeps in amountRaw for a lossless write-back)? Only when
   normalizeAmount ALSO fails has the table schema forced `amount` to a
   fabricated 0 (amount.js: a fallback "must not be a plausible wrong number").
   views/transactions.js held this as a closure; it is here so the page and the
   day header ask the one question. */
const unreadableAmount = r => !!r && r.amountRaw != null && normalizeAmount(r.amountRaw) === null;

/* Consecutive rows of one date make one day. The page's list is already sorted
   by date (filteredRows), so "consecutive" is "all of them"; grouping by run
   rather than by a map keeps the order the rows arrived in and cannot reorder a
   list it was handed. */
function groupByDay(items) {
  const days = [];
  for (const it of items || []) {
    const last = days[days.length - 1];
    if (last && last.date === it.date) last.items.push(it);
    else days.push({ date: it.date, items: [it] });
  }
  return days;
}

/* One day's figures.
     net         the household-currency net under `lens`, or null if it counted nothing
     counted     how many rows the lens counted in that net
     foreign     [{ symbol, amount, label }] one per foreign symbol, in its own
                 currency; `label` is an account label carrying that symbol, for
                 the caller's own money formatter to resolve the symbol by
     unreadable  rows whose amount the loader could not read — held out of the net
                 (and of `counted`), so the header can say the net is short
     leftOut     Set of the items the header's figures leave out for the lens's own
                 reasons. A foreign row the header names in its own currency is
                 not one, and neither is an unreadable one, which it counts
   `env` is period.js ledgerEnv() — the household facts every veto reads. */
function dayFigures(items, env, lens = LENSES.BUDGET) {
  /* An unreadable amount is zero in the row (amount.js: a fallback must not be a
     plausible wrong number). It is left OUT of the tally, not added as zero, so a
     day with nothing but unreadable rows has no net at all rather than "R 0,00";
     the day names it instead (`unreadable`). Adding a zero changes no figure, so
     for every other day this is the BUDGET tally exactly. */
  const stamped = stamp((items || []).filter(it => !unreadableAmount(it)), env);
  const t = tally(stamped, lens);
  const namedForeign = s => s.foreign && !s.excluded && !s.nonBudget;
  const bySymbol = new Map();
  for (const s of stamped) {
    if (!namedForeign(s)) continue;
    const g = bySymbol.get(s.symbol) || { symbol: s.symbol, amount: 0, label: s.label };
    g.amount += s.amount;
    bySymbol.set(s.symbol, g);
  }
  const foreign = [...bySymbol.values()].map(g => ({ ...g, amount: roundCents(g.amount) || 0 }));
  /* `kept` is what the lens counted AFTER dropping transfers, which is exactly
     the rows `net` was summed over; its length, not tally's `count` (which keeps
     the transfers it skipped, "a row that happened"). */
  const counted = t.kept.length;
  const inHeader = new Set(t.kept);
  for (const s of stamped) if (namedForeign(s)) inHeader.add(s);
  return {
    net: counted ? t.net : null,
    counted,
    foreign,
    unreadable: (items || []).filter(unreadableAmount).length,
    leftOut: new Set(stamped.filter(s => !inHeader.has(s)).map(s => s.row)),
  };
}

/* Group, then put each day's figures on it: [{ date, items, net, counted,
   foreign, unreadable, leftOut }]. */
function ledgerDays(items, env, lens) {
  return groupByDay(items).map(d => ({ ...d, ...dayFigures(d.items, env, lens) }));
}

/* How many changes are waiting for Save, for the badge on the dock's Save.

   `edited`   Set of the row OBJECTS edited since the last save
   `removed`  Map of file -> how many rows were taken out of it since then
   Only a file that is still dirty counts, and only rows still on it: a saved
   file's edits are on disk, a reloaded book's rows are other objects, and a row
   that was edited and then deleted is counted once, as the deletion. The page
   clears a file's entries when it writes that file. */
function unsavedCount(files, edited, removed) {
  let n = 0;
  for (const f of files || []) {
    if (!f || !f.dirty) continue;
    for (const r of f.rows || []) if (edited && edited.has(r)) n++;
    n += (removed && removed.get(f)) || 0;
  }
  return n;
}

module.exports = { groupByDay, dayFigures, ledgerDays, unreadableAmount, unsavedCount };
