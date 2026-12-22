'use strict';
/* The ledger and its lenses. Phase 2 of ADR-0006.

   Every figure this plugin prints about a period is a sum over transaction
   rows, and on 1.38.0 there were five separate loops deciding WHICH rows,
   each with its own subset of the vetoes. Here the deciding and the adding
   are separated, and each is done once:

     stamp(rows, env)      every row is marked, once, with every reason it
                           might be held out of a total
     tally(stamped, LENS)  one loop, summing the rows a lens keeps

   A lens is data — the stamps it drops and the sign rule it sums under — so
   two figures can differ only by the lens they were taken under, and the
   difference is a list of named rows (lensDifference) rather than an
   argument between two comments. The lenses in LENSES are the ones that
   exist; a new one is a new entry here and nothing else.

   Behaviour-preserving on purpose: summaryInRange (period.js), periodSpend
   (trend-math.js) and the household walk in health-data.js are re-expressed
   as tallies under BUDGET, TREND and HOUSEHOLD, and every figure they hand
   back is the same to the cent. Where two of them disagree, the disagreement
   is now visible as a difference between two lens rows below; whether to
   close it is a product decision for a later phase, not a side effect of
   this one.

   Pure on purpose: no DOM, no ctx, no `require('obsidian')`. The env a caller
   hands to stamp() is the only way household facts reach it. */

const { isSetAsideType } = require('./vocabulary');
const { roundCents } = require('./amount');
const { supersededBySplit, isSplitPart } = require('./tx-role');
const { subcategoryOf } = require('./subcategories');
const { isRealIsoDate, isoDayNumber } = require('./dates');

/* ------------------------------------------------------------------------
   Stamps
   ------------------------------------------------------------------------ */

/* Pass-through pairing, exactly as health-data.js did it: among EXCLUDED
   rows, an outflow on one label and an equal inflow on another, each used at
   most once. Returns the paired ROWS themselves, and stamp() marks a row by
   identity. Until 2026-10-07 this returned their keys (label|date|amount|
   description) and stamp() marked every row whose key was paired, so two
   identical Excluded rows on one account — two R500 gifts on the same day,
   written the same way — both vanished when only one of them had an opposite
   leg, and real household spending left the Score's essential and consumption
   figures (audit L2a-09). tests/passthrough-pairs-by-row.test.cjs. */
/* B3 (2026-12-04): the two legs of one movement land within days of each
   other; legs further apart are unrelated money that happens to match. */
const PAIR_MAX_GAP_DAYS = 5;
function passthroughPairs(rows) {
  const drop = new Set();
  const ex = (rows || []).filter(r => r && r.excluded
    && typeof r.amount === 'number' && r.amount);
  const used = new Array(ex.length).fill(false);
  /* Days between two legs, or null when either has no real date (then the
     date cannot veto, as before B3). */
  const gap = (a, b) => (isRealIsoDate(a.date) && isRealIsoDate(b.date)
    ? Math.abs(isoDayNumber(a.date) - isoDayNumber(b.date)) : null);
  /* Every legal pair, closest in date first, so a leg takes its nearest
     opposite rather than whichever came first in row order; ties keep row
     order. Unknown dates rank as the widest legal gap. */
  const cands = [];
  for (let i = 0; i < ex.length; i++) {
    for (let j = i + 1; j < ex.length; j++) {
      const a = ex[i], b = ex[j];
      if (a.label === b.label) { continue; }
      if (Math.abs(a.amount + b.amount) > 0.005) { continue; }
      const g = gap(a, b);
      if (g !== null && g > PAIR_MAX_GAP_DAYS) { continue; }
      cands.push({ i, j, g: g === null ? PAIR_MAX_GAP_DAYS : g });
    }
  }
  cands.sort((x, y) => x.g - y.g || x.i - y.i || x.j - y.j);
  for (const c of cands) {
    if (used[c.i] || used[c.j]) { continue; }
    used[c.i] = true; used[c.j] = true;
    drop.add(ex[c.i]); drop.add(ex[c.j]);
  }
  return drop;
}

/* The rows either pairing below may use, with the vault row each one stands
   for. A caller stamps COPIES of the vault's rows (`{ ...r, label, _row: r }`),
   so a pair found over the whole vault is remembered by the vault row and read
   back through `_row`; a hand-built row with none stands for itself. A split's
   rows are left out: the parent is superseded and the parts are the household's
   own description, so neither is a line the bank printed. Rows with no real
   date are out too: "came straight back" cannot be read off a missing date. */
const vaultRow = r => r._row || r;
const pairable = rows => (rows || []).filter(r => r && typeof r.amount === 'number' && r.amount
  && isRealIsoDate(r.date) && !isSplitPart(r) && !supersededBySplit(r));
/* Every outflow matched to at most one inflow of the same size, the nearest
   dates first. `bucketOf` names what else the two must share, so a vault of
   many thousand rows compares each row with a handful. `legal(out, back, gap)`
   takes the signed gap in days, positive when the money left first. Equal gaps
   go to money that left first, then to the earlier pair, so the answer does not
   depend on the order the files were read in. */
function matchLegs(rows, bucketOf, legal) {
  const buckets = new Map();
  for (const r of rows) {
    const key = `${roundCents(Math.abs(r.amount))}|${bucketOf(r)}`;
    if (!buckets.has(key)) buckets.set(key, { outs: [], backs: [] });
    buckets.get(key)[r.amount < 0 ? 'outs' : 'backs'].push({ r, day: isoDayNumber(r.date) });
  }
  const cands = [];
  for (const { outs, backs } of buckets.values()) {
    for (const o of outs) {
      for (const b of backs) {
        const gap = b.day - o.day;
        if (Math.abs(gap) <= PAIR_MAX_GAP_DAYS && legal(o.r, b.r, gap)) cands.push({ o, b, gap });
      }
    }
  }
  cands.sort((x, y) => Math.abs(x.gap) - Math.abs(y.gap) || y.gap - x.gap || x.o.day - y.o.day);
  const used = new Set(), pairs = [];
  for (const { o, b } of cands) {
    if (used.has(o) || used.has(b)) continue;
    used.add(o); used.add(b);
    pairs.push([o.r, b.r]);
  }
  return pairs;
}

/* A contribution that came straight back (B1): a savings debit order the bank
   returned. Both rows sit under one savings- or investment-typed category on
   one account, equal and opposite, within PAIR_MAX_GAP_DAYS. Counted, the pair
   read as spending and as money set aside, with a refund beside it that gross
   spending never takes off.

   The same ACCOUNT tells a return from the fund's own receiving leg, which
   lands on another account and is a real saving. The same CATEGORY tells it
   from an unrelated refund that happens to match: a return filed elsewhere is
   asked about (suspectedReturns), never assumed. Excluded rows pair too,
   because HOUSEHOLD keeps them.

   Returns the vault rows. tests/ledger-returned-contribution.test.cjs. */
function returnedPairs(rows, catType) {
  const mine = pairable(rows).filter(r => r.cat && isSetAsideType(catType(r.cat)));
  return new Set(matchLegs(mine, r => `${r.cat}|${r.label}`, () => true).flat().map(vaultRow));
}

/* What the app asks about rather than decides: money back on the account a
   savings or investment debit left from, the same size, on the same day or up
   to PAIR_MAX_GAP_DAYS later, filed under a DIFFERENT category or under none.
   It may be the returned debit order; it may be a refund that happens to match.
   Only the reader knows, so no figure moves until they re-file it.

   `returned` is returnedPairs() over the same rows: a row already paired is not
   asked about twice. A transfer-typed inflow is asked about like any other, as
   a rule can file a reversal anywhere. Returns Map(inflow's vault row → the
   debit row handed in). tests/returned-debit-question.test.cjs. */
function suspectedReturns(rows, catType, returned) {
  const free = pairable(rows).filter(r => !returned.has(vaultRow(r))
    && (r.amount > 0 || (r.cat && isSetAsideType(catType(r.cat)))));
  const pairs = matchLegs(free, r => r.label, (out, back, gap) => gap >= 0 && (back.cat || '') !== out.cat);
  return new Map(pairs.map(([out, back]) => [vaultRow(back), out]));
}

/* Stamp every row once.

   env:
     nonBudgetLabels  Set   labels of accounts with `budget: false`
     foreignLabels    Map   label → symbol, for accounts in another currency
     earmarkedLabels  Set   labels of accounts holding an earmark
     catType(name)          the category file's live type, or null
     catKnown(name)         whether a category file answers to the name
     fixedCats        Set   category names flagged `fixed` (optional)
     returnedRows     Set   returnedPairs() over the WHOLE vault. A debit order
                            taken before payday comes back after it, so pairing
                            only the rows handed in would fix neither period.
                            ledgerEnv() always supplies it; the fallback, pairs
                            among these rows alone, is for a caller outside the
                            app that has no vault to read.

   Each stamped row keeps `row` (the original) and the fields a tally reads,
   so nothing downstream touches the raw row again. */
function stamp(rows, env) {
  const e = env || {};
  const nonBudget = e.nonBudgetLabels || new Set();
  const foreign = e.foreignLabels || new Map();
  const earmarked = e.earmarkedLabels || new Set();
  const fixed = e.fixedCats || new Set();
  const catType = e.catType || (() => null);
  const catKnown = e.catKnown || (() => false);
  /* Paired over HOME rows only, as health-data.js's walk always did: a
     foreign account's excluded row is not the other leg of anything the
     household's own figures count. */
  const paired = passthroughPairs((rows || []).filter(r => r && !foreign.has(r.label)));
  const returned = e.returnedRows || returnedPairs(rows, catType);
  const out = [];
  for (const r of rows || []) {
    if (!r) continue;
    const amount = typeof r.amount === 'number' ? r.amount : Number(r.amount) || 0;
    const cat = r.cat || '';
    const type = catType(r.cat);
    out.push({
      row: r,
      label: r.label, date: r.date, amount, cat, type,
      known: !!cat && catKnown(r.cat),
      excluded: !!r.excluded,
      nonBudget: nonBudget.has(r.label),
      foreign: foreign.has(r.label),
      symbol: foreign.get(r.label) || null,
      /* ISSUE 41: an outflow from an earmarked account is money leaving a
         fund, not spending from the budget. Sign-aware on purpose — a deposit
         INTO the fund is still counted. */
      earmarkedOut: amount < 0 && earmarked.has(r.label),
      transfer: type === 'transfer',
      /* Both split stamps are tx-role's own predicates, never the Split cell
         read here (2026-11-11 audit, task 6). `splitParent` was stamped from
         the role alone until then, which made this the last raw-row reader to
         ignore the Excluded tick: a split reversed by hand as documented
         (Excluded unticked, parts deleted, `parent` left in the Split cell)
         was counted by the Budget page and reconcile() — R1 000 on the
         audit's repro — and dropped by ACCOUNT and HOUSEHOLD, so the Accounts
         flow chips and the Score read R0 for it. supersededBySplit requires
         the role AND the tick, so no lens can skip a row the period totals
         count. tests/ledger-split-parent-needs-excluded.test.cjs. */
      splitPart: isSplitPart(r),
      splitParent: supersededBySplit(r),
      passthrough: paired.has(r),
      returned: returned.has(vaultRow(r)),
      setAside: amount < 0 && isSetAsideType(type),
      fixed: fixed.has(cat),
    });
  }
  return out;
}

/* ------------------------------------------------------------------------
   Lenses
   ------------------------------------------------------------------------ */

/* `drop`: stamps that hold a row out. `sign`: 'gross' sums an outflow as
   spend in full and a refund as its own row; 'net' folds refunds into the
   category first and only then reads the category's sign. Every tally
   returns both readings; `sign` records which one the lens's consumers
   print. */
const LENSES = Object.freeze({
  /* "How did I do against my plan." The Dashboard hero, the Budget page,
     the Report, the deficit carry. summaryInRange's own vetoes, in order,
     and `returned` (B1): a contribution that came straight back was neither
     spent nor saved. TREND and HOUSEHOLD drop it for the same reason; ACCOUNT
     and MERCHANT keep it, because the balance moved and the bank printed it. */
  BUDGET: Object.freeze({ name: 'BUDGET', drop: Object.freeze(['excluded', 'nonBudget', 'foreign', 'earmarkedOut', 'transfer', 'returned']), sign: 'gross' }),
  /* The trend chart, the comparison column and the money rail's category
     map: BUDGET's rows under a net sign rule. Until 2026-09-03 this lens
     lacked the earmarkedOut veto — ISSUE 41 taught summaryInRange that an
     outflow from an earmarked fund is not budget spend and never taught
     periodSpend — so the trend counted fund-paid spending the hero excluded.
     Ruan closed the gap on 2026-09-03 (ADR-0006, Phase 2 findings): the two
     lenses now keep the same rows and differ only by sign rule. */
  TREND: Object.freeze({ name: 'TREND', drop: Object.freeze(['excluded', 'nonBudget', 'foreign', 'earmarkedOut', 'transfer', 'returned']), sign: 'net' }),
  /* "What actually moved through this household." The Score's pillars.
     Keeps excluded and non-budget rows — a bill paid from a joint account the
     household marked out of the budget is still a bill the emergency fund
     must cover — and drops the second leg of money already counted once.
     `splitParent` is the one correction this phase makes rather than
     preserves: a split's parent row is excluded by construction and its parts
     carry the money, so a lens that keeps excluded rows counted both — one
     R900 purchase split 600/300 read R1 800 in the Score's consumption and
     essential spend on 1.38.0. The parent is not a pass-through (same label,
     so the pairing never saw it); it is a row superseded by its parts, and
     it is dropped by name. tests/ledger-lenses.test.cjs §5b pins it.
     `uncategorised: 'spend'` (2026-10-07, audit L2a-05): the blank category is
     one more bucket of the net reading here, netted like any named one, so an
     uncategorised outgoing reaches the essential and consumption slices —
     essentialTotal's own rule ("an uncategorised debit is far more likely a
     bill than a treat"), which no blank row ever reached because the net
     reading skipped the blank bucket for every lens — on the audited vault,
     six trailing periods of it. The other lenses name categories in their
     maps and disclose uncategorised money beside them (uncatSpend /
     uncatIncome), as before.
     tests/household-essential-counts-uncategorised.test.cjs. */
  HOUSEHOLD: Object.freeze({ name: 'HOUSEHOLD', drop: Object.freeze(['foreign', 'transfer', 'passthrough', 'splitParent', 'returned']), sign: 'net', uncategorised: 'spend' }),
  /* "What did this one account do." Every row moves the balance, whatever
     the budget thinks of it; only a split's superseded parent is not money.
     The Accounts page's flow chips and sparkline. */
  ACCOUNT: Object.freeze({ name: 'ACCOUNT', drop: Object.freeze(['splitParent']), sign: 'gross' }),
  /* "What did a merchant actually charge." The Dashboard hero's service history
     (price and cadence of a debit order) and the rows on a settle-monthly card.
     Keeps everything the bank printed - excluded rows, non-budget accounts,
     foreign ones, transfers - because none of those change what a merchant took
     or what a card owes, and drops only a split's PARTS. The parent is the
     bank's own line; the parts are the household's re-description of the same
     money, so counting both charges it twice. This is the OPPOSITE of ACCOUNT,
     which drops the parent: a split whose parts sum to less than its parent
     (splitShortfall) leaves the remainder on no part at all, and ACCOUNT under a
     card lost part of its spend that way on the audited vault (ISSUE 85). */
  MERCHANT: Object.freeze({ name: 'MERCHANT', drop: Object.freeze(['splitPart']), sign: 'gross' }),
});

/* Exported (ISSUE 85) as the seam for "this lens, but ignore one veto" — the
   Dashboard hero needs BUDGET's other four vetoes on a foreign band, whose
   rows BUDGET would otherwise drop whole by its own `foreign` veto. Any
   caller doing this still names the lens it is asking, so the vetoes stay
   defined here and nowhere else. */
const dropsAnyOf = (lens, s, except) => lens.drop.some(k => k !== except && s[k]);
const keeps = (lens, s) => !dropsAnyOf(lens, s, null);

/* A refund is money coming back on a row that names an ordinary spending
   category: positive, its category on file, and neither income nor transfer.
   The net reading of every ledger folds these into the category they came from
   (tally's `spendByCat`); a card's settlement cycle needs the same reading,
   because a refund lowers what the card owes. An uncategorised inflow, an
   unknown category, a payment INTO the card (a transfer) and income deposited
   on it are all deliberately not refunds: netting a settlement payment would
   read a card as owing nothing. */
const isRefund = s => !!s && s.amount > 0 && !!s.cat && s.known === true
  && s.type !== 'income' && s.type !== 'transfer';

/* One loop. Returns every figure the three former walks produced, so a
   caller reads the field it needs and nothing computes a second time. */
function tally(stamped, lens) {
  const rows = stamped || [];
  const kept = [];
  const foreignHere = new Map();
  const fundedFromSavings = { spend: 0, count: 0 };
  const dropsForeign = lens.drop.includes('foreign');
  const dropsEarmarked = lens.drop.includes('earmarkedOut');
  /* `count` is the rows the lens kept BEFORE the transfer skip, as both
     summaryInRange and periodSpend counted it: a transfer is a row that
     happened, even though it leaves the arithmetic. */
  let count = 0;
  for (const s of rows) {
    /* Disclosures come off the rows the lens is ABOUT to drop, before the
       drop: the foreign accounts that actually contributed rows, and the
       spend a fund paid for. summaryInRange named both; the identity in
       tests/summary-conservation.test.cjs needs the second. A returned debit
       is not spend a fund paid for: the fund has its money back. */
    if (!s.excluded && !s.nonBudget) {
      if (dropsForeign && s.foreign) foreignHere.set(s.label, s.symbol);
      if (dropsEarmarked && !s.foreign && s.earmarkedOut && !s.transfer && !s.returned) {
        fundedFromSavings.spend += -s.amount; fundedFromSavings.count++;
      }
    }
    if (dropsAnyOf(lens, s, 'transfer')) continue;
    count++;
    if (s.transfer && lens.drop.includes('transfer')) continue;
    kept.push(s);
  }

  let income = 0, spend = 0, net = 0, setAside = 0, inflow = 0, outflow = 0;
  /* Every refund the lens kept, in full (2026-10-20 audit, M1-02). Gross
     `spend` takes none of these off, and the sentence beside it says so; the
     donut's gap cannot stand in for this figure, because it floors each
     category at zero and so loses whatever a refund returned beyond that
     category's own spend in the period. */
  let refunds = 0;
  let uncategorised = 0, uncatSpend = 0, uncatIncome = 0;
  const unknown = { count: 0, spend: 0, income: 0, names: [] };
  const unknownSeen = new Set();
  const byCat = Object.create(null);
  /* Gross outgoings per category — what was PAID under a name, refunds not
     netted. The Debt page's "paid vs planned" reads it. */
  const grossOutByCat = Object.create(null);
  const typeOf = Object.create(null);
  const fixedCat = Object.create(null);
  for (const s of kept) {
    net += s.amount;
    if (s.amount > 0) inflow += s.amount; else outflow += s.amount;
    if (isRefund(s)) refunds += s.amount;
    if (s.setAside) setAside += -s.amount;
    byCat[s.cat] = (byCat[s.cat] || 0) + s.amount;
    if (s.amount < 0) grossOutByCat[s.cat] = (grossOutByCat[s.cat] || 0) - s.amount;
    typeOf[s.cat] = s.type;
    fixedCat[s.cat] = s.fixed;
    if (!s.cat) {
      uncategorised++;
      if (s.amount < 0) uncatSpend += -s.amount; else uncatIncome += s.amount;
    } else if (!s.known) {
      unknown.count++;
      if (s.amount < 0) unknown.spend += -s.amount; else unknown.income += s.amount;
      if (!unknownSeen.has(s.cat)) { unknownSeen.add(s.cat); unknown.names.push(s.cat); }
    }
    if (s.type === 'income') income += s.amount;
    else if (s.amount < 0) spend += -s.amount;
  }
  /* The net reading: per category first, then the category's own sign.
     A named category that netted a refund contributes nothing to spend, not
     a negative slice; an income-typed bucket is not spend, and neither is the
     uncategorised one unless the lens says it is (HOUSEHOLD's `uncategorised:
     'spend'` — there it lands under the empty name, whose type is null). */
  /* A plain object, as periodSpend's `whole` always was — tests and the trend
     chart compare it structurally. `byCat` above stays null-prototyped, as
     summaryInRange's did, for the category-named-"constructor" case. */
  /* Every money figure leaves here in whole cents (2026-11-03 math audit).
     They are float sums of cent values, and IEEE 754 leaves a hair either side:
     762,37 + 398,97 + 9,66 is 1171.0000000000002, which read as "over" a
     R1 171 budget and printed "R 0,00 over" in red; a category refunded in
     full netted 2.27e-13 and showed as unbudgeted spend with a R0,00 donut
     slice. Rounded once at the source, every `>`, `<` and `=== 0` downstream
     compares money, not noise. amount.js's roundCents, the rounding the exports
     and the report already use, so a half-cent row rounds the same way here as
     there; `|| 0` folds a -0. */
  const cents = v => roundCents(v) || 0;
  for (const k of Object.keys(byCat)) byCat[k] = cents(byCat[k]);
  for (const k of Object.keys(grossOutByCat)) grossOutByCat[k] = cents(grossOutByCat[k]);
  const spendByCat = {};
  const blankIsSpend = lens.uncategorised === 'spend';
  let consumption = 0, fixed = 0, netIncome = 0;
  for (const [cat, amt] of Object.entries(byCat)) {
    const type = typeOf[cat];
    if (cat && type === 'income' && amt > 0) netIncome += amt;
    if ((!cat && !blankIsSpend) || type === 'income' || type === 'transfer' || amt >= 0) continue;
    spendByCat[cat] = -amt;
    if (!isSetAsideType(type)) consumption += -amt;
    if (fixedCat[cat]) fixed += -amt;
  }
  return {
    lens: lens.name, count, kept,
    income: cents(income), spend: cents(spend), net: cents(net), setAside: cents(setAside),
    byCat, grossOutByCat, inflow: cents(inflow), outflow: cents(outflow),
    refunds: cents(refunds),
    uncategorised, uncatSpend: cents(uncatSpend), uncatIncome: cents(uncatIncome),
    unknown: { ...unknown, spend: cents(unknown.spend), income: cents(unknown.income) },
    foreign: { count: foreignHere.size, labels: [...foreignHere.keys()], symbols: [...new Set(foreignHere.values())] },
    fundedFromSavings,
    spendByCat, consumption: cents(consumption), fixed: cents(fixed), netIncome: cents(netIncome),
  };
}

/* ADR-0010 §2. A category's figure, split by subcategory — and PARTITIONED:
   for every category, its subcategories plus the rows that have none are the
   category's own figure, refunds signed, to the cent.

   It takes `kept`, the rows a tally() already settled on, rather than stamping
   and vetoing again. That is the whole guarantee: the rows behind these figures
   are the rows behind byCat, chosen once by the lens, so no second reading of
   "which rows count" can drift from the first. It sums in the same order as
   tally's byCat and rounds the same way, so `total` IS byCat[category], not a
   figure that happens to match it.

   Returns { [category]: { total, none, subs: [{ name, amount }] } }, subs sorted
   by name. `none` is the rows without a subcategory — every row of an
   uncategorised bucket, which cannot have one (subcategoryOf). Signed like
   byCat: spending is negative, a refund positive. Nothing reads this but the
   new surfaces; no figure that existed before moved. */
function subcategoryTotals(kept) {
  const raw = Object.create(null);
  for (const s of kept || []) {
    const sub = subcategoryOf(s.row);
    const c = raw[s.cat] || (raw[s.cat] = { total: 0, none: 0, subs: new Map() });
    c.total += s.amount;
    if (sub) c.subs.set(sub, (c.subs.get(sub) || 0) + s.amount);
    else c.none += s.amount;
  }
  const cents = v => roundCents(v) || 0;
  const out = Object.create(null);
  for (const [cat, c] of Object.entries(raw)) {
    out[cat] = {
      total: cents(c.total),
      none: cents(c.none),
      subs: [...c.subs].map(([name, amount]) => ({ name, amount: cents(amount) }))
        .sort((a, b) => a.name.localeCompare(b.name)),
    };
  }
  return out;
}

/* The rows two lenses disagree about, by name — what a test asserts a
   difference against, and what a page could one day list. */
function lensDifference(stamped, a, b) {
  const out = { [a.name]: [], [b.name]: [] };
  for (const s of stamped || []) {
    const inA = keeps(a, s), inB = keeps(b, s);
    if (inA && !inB) out[a.name].push(s);
    if (inB && !inA) out[b.name].push(s);
  }
  return out;
}

module.exports = { stamp, tally, subcategoryTotals, LENSES, lensDifference, passthroughPairs, returnedPairs, suspectedReturns, PAIR_MAX_GAP_DAYS, keeps, dropsAnyOf, isRefund };
