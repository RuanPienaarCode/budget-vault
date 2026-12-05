'use strict';
/* Per-account currency — a DISPLAY symbol, and deliberately nothing more.

   The household has one currency, set once in Settings.md, and every total in
   this app is stated in it. An account may now carry its own `currency:` in
   frontmatter, which changes how THAT ACCOUNT'S OWN figures are printed — its
   balance cell, its drawer, the dialog that edits it. A euro account reads
   "€ 1 200,00" instead of claiming to hold twelve hundred rand.

   What it explicitly does NOT do is convert, and it does not exclude.

   ISSUE 31, and the one nuance that has been added since: exchange rates are
   an opt-in feature now, and where they are on and fresh a CONVERTED TOTAL may
   be shown — but never as the headline figure, and never without the date its
   rates are from. The headline on every surface is the split this module
   describes; a conversion is a derived view of it, labelled as one. For one
   release the Accounts hero had it the other way round and was the only page
   in the app running a different rule from its neighbours — it printed a
   converted number over its own home-currency subtitle. ADR-0004's 2026-09-03
   amendment records the decision.

   No conversion, because a rate is a fact about a day that this vault does not
   hold. Storing one would mean every figure derived from it silently ages, and
   a household total that was right last month is the worst kind of wrong —
   it looks the same.

   No exclusion, because `budget: false` is already the one mechanism this app
   has for keeping an account out of the household totals, and committed.js
   says plainly why there must not be a second: "two overlapping ways to
   exclude the same account is how a reader ends up unable to explain their own
   total." A currency rule layered on top would be exactly that second way.

   So a total that spans more than one currency is still added up — and SAYS
   SO, via currenciesIn() below. A disclosure the reader can act on (opt the
   account out with `budget: false`, which they already know how to do) beats a
   silent rule they cannot see. Pure — no DOM, no obsidian import — so
   tests/currency.test.cjs runs it in bare node. */

/* amount.js requires nothing, so this import cannot make a cycle. */
const { roundCents } = require('./amount');

/* The symbol to print this account's own figures in. Falls back to the
   household's, so every account in a single-currency vault — which is nearly
   all of them — is unchanged and needs no frontmatter key. */
function symbolOf(a, household) {
  /* A conflicted account is labelled by its CODE, not by the symbol it states.
     Its symbol claims to be the household's, so leaving it alone would file a
     dollar balance under "R … held in other currencies" in a rand vault —
     a disclosure naming the household's own symbol as a foreign one, which
     reads as a bug rather than as the warning it is. The code is the half of
     the contradiction that says something specific. */
  const clash = a && a.currency_conflict;
  if (clash) return clash.code;
  const own = String((a && a.currency) || '').trim();
  return own || String(household || '').trim() || 'R';
}

/* Does this account state a currency that is not the household's? Compared on
   the trimmed symbol, so `currency: "R"` in a rand vault is correctly read as
   "same", not as a second currency that happens to look identical. */
function isForeign(a, household) {
  const own = String((a && a.currency) || '').trim();
  if (own && own !== String(household || '').trim()) return true;
  /* An account whose `currency_code` contradicts its symbol is NOT household
     money, whatever its symbol says — see load.js, which is where the two
     fields are compared. Foreign is the safe direction and the only one this
     module may take: held out of the rand total and NAMED, which is what
     currency.js has always done with money it cannot add. Counting it at par
     is the alternative, and it is how R1 000 of dollars became R1 000 of
     rands. */
  return !!(a && a.currency_conflict);
}

/* Every distinct symbol across a set of accounts, household first, in the
   order first met after that — so the caller can say "this total spans R and
   €" and name them in a stable order rather than whatever Set iteration gives.

   One entry means the total is honest as printed and the caller says nothing;
   two or more is what the disclosure is for. */
function currenciesIn(accounts, household) {
  const home = String(household || '').trim() || 'R';
  const seen = [];
  for (const a of accounts || []) {
    const s = symbolOf(a, home);
    if (!seen.includes(s)) seen.push(s);
  }
  // Household first when present, so the list reads from what the total is
  // stated in outwards to what it is quietly folding in.
  return seen.includes(home) ? [home, ...seen.filter(s => s !== home)] : seen;
}

/* Split a set of accounts into the ones stated in the household's own currency
   — safe to add straight up — and a running total per FOREIGN symbol present.

   This is the rule the whole app now sums by, and it lives HERE rather than in
   a view because of how it got here. It was written inside views/accounts.js,
   applied to that page's hero and table, and deliberately not applied to the
   ring or the owner rows. A reporter found the gap from the outside (issue
   #28): the donut's centre said Rp 5,203,956 while the hero directly above it
   said Rp 5,200,000. The ring and the owner rows were fixed. An audit then
   found the Savings page — a different file that never had the rule at all —
   printing Rp 6,203,956 against the Accounts page's Rp 6,200,000, with no
   disclosure of any kind.

   That is three rounds of the same defect, and every round had the same cause:
   the rule existed in ONE view, so every other view was free to sum its own
   way. This repo's recurring bug shape is "two figures derived by different
   rules"; a rule that lives in a view is that shape waiting to happen. It is
   module-level now so there is one implementation to be right, and any view
   that wants a total has to come here to get it.

   Never converts — see the header above. `others` is a list of [symbol, total]
   pairs, each in ITS OWN currency, for the caller to state beside the primary
   figure rather than fold into it. Household first is not needed here (these
   are only the non-household symbols), but insertion order is stable so two
   callers listing the same accounts print them in the same order. */
function splitByCurrency(accounts, household) {
  const home = String(household || '').trim();
  const primary = [];
  const bySymbol = new Map();
  for (const a of accounts || []) {
    if (isForeign(a, home)) {
      const sym = symbolOf(a, home);
      bySymbol.set(sym, (bySymbol.get(sym) || 0) + (Number(a.balance) || 0));
    } else {
      primary.push(a);
    }
  }
  /* Rounded to the cent and -0 collapsed, the same two-step every other total
     in this app applies — a foreign side figure is a figure like any other,
     and "¥ -0" beside a headline reads as a debt that does not exist. */
  return {
    primary,
    others: [...bySymbol].map(([sym, v]) => [sym, roundCents(v) || 0]),
  };
}

/* The same split, reduced to the one number a caller usually wants: the sum of
   the household-currency accounts, rounded to the cent with -0 collapsed.

   Every page was rounding this by hand — accounts.js's roundedSum, worth.js's
   own two-step, owners.js's per-row pass — which is three copies of a rule
   that exists because summing signed floats leaves a remainder like -7.1e-15
   behind, and read raw that renders a break-even household as "-R0,00" in
   danger red. */
function primaryTotal(accounts, household) {
  const { primary } = splitByCurrency(accounts, household);
  return roundCents(primary.reduce((s, a) => s + (Number(a.balance) || 0), 0)) || 0;
}

/* The one money-formatting routine, so a figure printed by a callout and one
   printed by money() on the same page never disagree.

   Symbol, a space, then sign-and-digits (so "-100" reads "R -100,00", not "-R100,00"),
   thousands grouped per `loc.thousands`, decimals joined with `loc.decimal`,
   and non-finite input rendered as 0 rather than "RNaN" or "RInfinity".

   controller.js's moneyIn() calls this function directly — there is no second
   copy of it. `loc` only needs
   `{thousands, decimal}`, which both a locale.js country profile and a bare
   `{thousands, decimal}` object satisfy — so views/tax.js's second formatter
   (locale.js's fmtAmt) can delegate here instead of re-deriving the same
   separator logic and drifting from it, which is the bug this closes: fmtAmt
   used to take no currency argument at all and print the COUNTRY's default
   symbol instead of the household's, so a household set to "$" saw its own
   tax callouts labelled "R". */
/* The sign is decided from the ROUNDED magnitude, not from `v`. Taking it from
   the unrounded value while the digits came from the rounded one let the two
   halves of the string disagree, and the reader got a minus in front of a zero.
   -0 was safe by accident (`-0 < 0` is false in JS); every other negative that
   rounds away to nothing was not — and this module is where that bites hardest,
   because primaryTotal a few lines up exists precisely because summing signed
   floats leaves a remainder like -7.1e-15 behind. A break-even household
   therefore printed "R -0,00": a negative figure, in danger red, for a
   household that owes nothing. At decimals=0 (the compact tiles) every amount
   between -0,5 and 0 printed "R -0" for the same reason.

   A minus is the strongest claim a money label makes; it must not outlive the
   rounding that erased the number it belonged to. It survives only while a
   digit does — -0,005 still rounds to a cent, so it keeps its sign. */
/* `toFixed` switches to exponential notation at 1e21 REGARDLESS of the
   decimals argument (that threshold is in the spec, not this codebase), so a
   dp=0 tile and a dp=2 sentence built from the same figure disagreed the
   moment either crossed it — the Dashboard's net worth card names both:
   dash.pos.netWorthSub (dp=0) beside dash.pos.netWorthSay (dp=2) reading the
   same w.assets. Worse, at exactly 1e21 `.toFixed(2)` returns the bare string
   "1e+21" — no '.' to split on — so the decimals branch below appended
   ",undefined" (#76 item 2's own repro: "R 1e+21,undefined").

   Any double this large is already, unconditionally, an exact integer: the
   gap between adjacent doubles exceeds 1 long before 1e21 (the smallest gap
   at that magnitude is 2^(1023-52)-ish, far above 1), so there is no
   fractional part `decimals` could ever reveal. BigInt(v) on such a value
   recovers its exact integer digits with no exponent — it is not an
   approximation, it is the same bits toFixed was about to mis-render. Below
   1e21 nothing changes: this is the untouched fast path every other case in
   tests/controller-money.test.cjs pins. */
function fixedNoExponent(v, decimals) {
  if (v < 1e21) return v.toFixed(decimals);
  const digits = BigInt(Math.trunc(v)).toString();
  return decimals > 0 ? `${digits}.${'0'.repeat(decimals)}` : digits;
}
/* The magnitude as printed. At two decimals it is rounded by roundCents —
   half a cent away from zero on the DECIMAL value, the ruling every export
   already follows — and only then written out. toFixed alone reads the binary
   value, and 1.005, 2.675 and 0.015 are stored a hair below their half: the
   screen printed "R 1,00", "R 2,67", "R 0,01" while the CSV, workbook and PDF
   written by the same click printed 1.01, 2.68, 0.02 (2026-12-05 audit). The
   rounded double is the nearest to a two-decimal number, so toFixed(2) of it
   prints exactly those two digits and rounds nothing further.

   Other decimals (the compact whole-unit tiles) keep toFixed: it already
   rounds every exactly-representable half away from zero, and a whole-unit
   half such as R 0,50 is exact in binary. src/figures.js's printedWhole
   mirrors that and is held to it by tests/figures-ledger.test.cjs. */
function fixedMagnitude(abs, decimals) {
  return fixedNoExponent(decimals === 2 ? roundCents(abs) : abs, decimals);
}
function formatAmount(symbol, v, decimals, loc) {
  if (!Number.isFinite(v)) v = 0;
  const abs = fixedMagnitude(Math.abs(v), decimals);
  const sign = v < 0 && Number(abs) !== 0 ? '-' : '';
  const parts = abs.split('.');
  parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, loc.thousands);
  return `${symbol} ${sign}${parts[0]}${decimals > 0 ? loc.decimal + parts[1] : ''}`;
}

/* A signed part of a sum, in the one form this app prints it: a minus sign
   (U+2212) BEFORE the symbol, "−R 900", as the Dashboard's own changes and
   differences already do. formatAmount's "R -900" is the form for a BALANCE
   and stays that; the Score printed its signed parts in that form beside a
   Dashboard printing "−R 2 300", and the same page read "R -900" in one row
   and a plain "R 900" in the sentence over it (audit L2a-N09). The sign is
   decided from the ROUNDED magnitude, as in formatAmount: a part that rounds to
   nothing carries no minus.

   The digits come through module.exports.formatAmount, not the local binding, so
   anything that wraps the exported function (tests/helpers/figures.cjs records
   every formatted amount that way, which is how the numbers ledger knows a
   figure is money and what its raw value was) sees these amounts too. */
function formatSigned(symbol, v, decimals, loc) {
  const x = Number.isFinite(v) ? v : 0;
  const body = module.exports.formatAmount(symbol, Math.abs(x), decimals, loc);
  return (x < 0 && Number(fixedMagnitude(Math.abs(x), decimals)) !== 0 ? '\u2212' : '') + body;
}

/* "Held in other currencies" has two honest readings of the same account: the
   balance the reader TYPED (stated) and that balance rolled forward through the
   transactions since (implied). Which one a page prints beside its headline is
   decided by the headline (Accounts prints stated; Savings and the Score print
   implied, to agree with the Dashboard), but the sentence used to carry the
   amount with no basis, so the same USD account read 0 on one page and 460 on
   the next (audit L8-05). This is the ONE place that picks the amount, and it
   hands back the basis and the other reading so the page can name it when the
   two differ.

   `stated` and `implied` are [symbol, total] lists in the shape
   splitByCurrency().others has; `fold` (optional) maps either list to what the
   page prints (the Score and Savings fold in assets and debts through
   worth.js's otherCurrencyNet, which this module cannot import). Returns
     shown     [symbol, total] pairs the page prints, on `basis`
     other     the same pairs on the other basis
     basis     'stated' | 'implied'
     otherBasis
     differs   the two readings disagree at the cent for some symbol
   Nothing is converted. */
function otherHoldings(stated, implied, basis, fold) {
  const f = fold || (x => x);
  const useStated = basis === 'stated';
  const shown = f(useStated ? stated : implied) || [];
  const elsewhere = f(useStated ? implied : stated) || [];
  const cents = list => new Map((list || []).map(([sym, v]) => [sym, Math.round((Number(v) || 0) * 100)]));
  const a = cents(shown), b = cents(elsewhere);
  let differs = false;
  for (const sym of new Set([...a.keys(), ...b.keys()])) {
    if ((a.get(sym) || 0) !== (b.get(sym) || 0)) { differs = true; break; }
  }
  /* The other reading, listed over the symbols the page prints (a symbol the
     other basis nets to nothing is a real 0 there, and "$ 0" is the answer,
     not a missing entry) and then any symbol only that reading holds. */
  const syms = [...shown.map(([sym]) => sym), ...elsewhere.map(([sym]) => sym).filter(sym => !a.has(sym))];
  const other = syms.map(sym => [sym, (b.get(sym) || 0) / 100]);
  return { shown, other, basis: useStated ? 'stated' : 'implied', otherBasis: useStated ? 'implied' : 'stated', differs };
}

module.exports = { symbolOf, isForeign, currenciesIn, splitByCurrency, primaryTotal, formatAmount, formatSigned, otherHoldings };
