'use strict';
/* Where a savings or investment balance actually came from. Every provider
   statement reports Opening + Contributions + Growth − Withdrawals = Closing,
   and this module DERIVES that split from the account's own transactions
   rather than a hand-typed baseline. Classification (ADR-0007 · The savings
   classification rule): outflow → withdrawal; inflow whose category carries
   `interest: true` → growth; any other real, non-transfer inflow →
   contribution. Excluded rows count; a split parent does not. Every caller
   injects poolCatType, never ctx.catType. Pure — no DOM, no obsidian
   import. Narrative: ADR-0007, savings-math.js — purpose. */

const { ISO_DATE, todayIso, isRealIsoDate, daysBetween: isoDaysBetween } = require('./dates');
const { supersededBySplit } = require('./tx-role');
/* reconcile() is the one reading of "what this account holds now" — period.js's
   impliedAccounts() is a map over it — so totalReturn measures growth on it
   rather than rolling a stated balance forward by a rule of its own. */
const { reconcile } = require('./reconcile');
/* The share-label rule goalPercentLabel builds on, and the household's decimal
   mark returnPercentText prints with — see those two functions. Both pure. */
const { sharePercentLabel } = require('./share-percents');
const { decimalText } = require('./locale');
const { isForeign } = require('./currency');

/* ADR-0007 · poolCatType is built once and shared byte-for-byte. Passing
   ctx.catType instead reverts that one screen to the old rule (two call
   sites once disagreed by R60 000 on one account). */
function poolCatType(categories, name) {
  const c = (categories || []).find(x => x.name === name);
  if (!c) return null;
  return (c.type === 'income' && c.interest) ? 'interest' : c.type;
}

/* ADR-0007 · classifyRow is the one rule, and it does not apply the date
   window: callers window AFTER it, so a split parent at the window's edge
   cannot count twice. Only the string 'interest' reads as growth. */
function classifyRow(r, typeOf) {
  if (!r || typeof r.amount !== 'number' || !r.amount) return null;
  if (supersededBySplit(r)) return null;   // its parts are in this same list
  if (r.amount < 0) return 'withdrawal';
  return (typeOf ? typeOf(r.cat) : null) === 'interest' ? 'growth' : 'contribution';
}

/* The upper bound, one predicate for splitFlows and monthlyFlows so the two
   cannot window differently. Only a REAL date after `to` is held out — what
   reconcile() calls `ahead`, money in no balance yet. A date that names no day
   is not "after" anything; it cannot be placed at all, so it keeps the path it
   had before this bound existed: counted, and folded into the chart's first
   point (degenerate-vaults' NC3 holds that path). */
const pastAsOf = (r, to) => !!to && r.date > to && isRealIsoDate(r.date);

/* Split one account's rows. `typeOf(categoryName)` returns the category's type
   or null. Rows are [{ date, amount, cat }] — the shape the loader produces. */
function splitFlows(rows, typeOf, opts) {
  const from = (opts && opts.from) || '';
  const to = (opts && opts.to) || '';
  let contributions = 0, growth = 0, withdrawals = 0, count = 0, first = null;
  const growthCategories = new Map();
  for (const r of rows || []) {
    const kind = classifyRow(r, typeOf);
    if (!kind) continue;
    if (from && r.date < from) continue;
    if (pastAsOf(r, to)) continue;
    count++;
    /* The earliest row that actually COUNTED, reported here rather than
       recomputed by callers — the filtering above (usable amount, split parent,
       window) is the whole reason a caller cannot just take rows[0], and a
       second copy of these four conditions is how the two would drift. */
    if (first === null || r.date < first) first = r.date;
    if (kind === 'withdrawal') { withdrawals += -r.amount; continue; }
    if (kind === 'growth') {
      growth += r.amount;
      const k = r.cat || '(uncategorised)';
      growthCategories.set(k, (growthCategories.get(k) || 0) + r.amount);
    } else {
      contributions += r.amount;
    }
  }
  return {
    contributions, growth, withdrawals, count, first,
    net: contributions + growth - withdrawals,
    growthCategories: [...growthCategories]
      .sort((a, b) => b[1] - a[1])
      .map(([cat, amount]) => ({ cat, amount })),
  };
}

/* ADR-0007 · An account's opening balance is inferred so the identity holds.
   basis: 'derived' | 'stated' (balance − total_invested) | 'none'.

   ONE AS-OF, as totalReturn() measures (2026-10-20 audit, M2-01). Every row
   used to be set against the STATED balance, which holds none of the rows
   dated after it: "before your records begin" came out short by exactly those
   rows (three funds on the vault the audit ran against). Now the balance is
   rolled forward by reconcile() to today and the flows stop at today. The
   opening is the same at either as-of; `balanceBasis` lets the card say when
   the closing is not the balance typed. Hand it the account AS LOADED, never
   an impliedAccounts() copy, or it is rolled twice. */
function accountFlows(account, rows, typeOf, opts) {
  const a = account || {};
  const stated = typeof a.balance === 'number' ? a.balance : 0;
  const has = (rows || []).length > 0;

  if (has) {
    const asked = (opts && opts.today) || '';
    const today = ISO_DATE.test(asked) ? asked : todayIso();
    const rec = reconcile(a, rows, today);
    const drift = rec.state === 'drift';
    const balance = drift ? rec.implied : stated;
    /* A caller's own window still wins; otherwise the flows stop where the
       balance does. A row dated after today is in no balance yet. */
    const f = splitFlows(rows, typeOf, { from: (opts && opts.from) || '', to: (opts && opts.to) || today });
    return {
      basis: 'derived',
      opening: balance - f.net,
      contributions: f.contributions,
      growth: f.growth,
      withdrawals: f.withdrawals,
      closing: balance,
      count: f.count,
      growthCategories: f.growthCategories,
      statedBalance: stated,
      balanceBasis: drift ? 'implied' : 'stated',
      sinceStated: drift ? rec.count : 0,
      asOf: today,
    };
  }
  const balance = stated;

  /* ADR-0007 · Stated baseline: starting_amount first, and a written zero is
     real. `typeof` is the was-it-written test; the old `||` chain got both wrong. */
  const baseline = typeof a.starting_amount === 'number' ? a.starting_amount
    : typeof a.total_invested === 'number' ? a.total_invested : null;
  if (baseline !== null) {
    return {
      basis: 'stated',
      opening: baseline,
      contributions: 0,
      growth: balance - baseline,
      withdrawals: 0,
      closing: balance,
      count: 0,
      growthCategories: [],
    };
  }
  return {
    basis: 'none', opening: balance, contributions: 0, growth: 0,
    withdrawals: 0, closing: balance, count: 0, growthCategories: [],
  };
}

/* ADR-0007 · Total return works backwards from the balance — growth =
   balance − starting_amount − contributions + withdrawals — and reports its
   own trust, because a late-starting history overstates growth silently. */

const HISTORY_GAP_DAYS = 45;
const DAYS_PER_YEAR = 365.2425;   // Gregorian mean, so leap years do not drift the rate

/* Whole days between two dates, null when either can't be counted — the
   policy this module's callers were written against (a null gap is "no
   disclosure", never 0 days). dates.js owns the counting, in UTC; this used
   to redo it in LOCAL midnight and Math.round away the DST hour.

   The one thing kept from that copy is what it refused: new Date() is Invalid
   for a month 13, day 0 or day 32, so an `inception_date: 2025-13-05` typed by
   hand read "no annualised return". dates.js's count rolls such a date into a
   real one (Date.UTC does not complain), which would have printed a return
   measured from a January nobody wrote — so the range check stays here. */
const countableDay = s => ISO_DATE.test(s || '')
  && +s.slice(5, 7) >= 1 && +s.slice(5, 7) <= 12 && +s.slice(8, 10) >= 1 && +s.slice(8, 10) <= 31;
const daysBetween = (fromIso, toIso) => (countableDay(fromIso) && countableDay(toIso) ? isoDaysBetween(fromIso, toIso) : null);

/* ADR-0007 · Undatable rows keep a bucket, or the total holds money the
   bands never show — see monthlyFlows below. */
const UNDATABLE = '';

/* ADR-0007 · Month keys come from real dates only. '2025-13-05' used to
   vanish from the chart (64/4000 fuzzed vaults); '' routes it to UNDATABLE. */
const monthOf = iso => (isRealIsoDate(iso) ? String(iso).slice(0, 7) : UNDATABLE);

function nextMonth(m) {
  let y = +m.slice(0, 4), mo = +m.slice(5, 7) + 1;
  if (mo > 12) { mo = 1; y++; }
  return `${y}-${String(mo).padStart(2, '0')}`;
}

/* ADR-0007 · Total return: basis 'measured' | 'stated' | 'none'; trust 'ok' |
   'history-gap' (first row > HISTORY_GAP_DAYS after inception) |
   'no-records' (none at all, opened longer ago than that) |
   'pre-inception' | 'none'. */
function totalReturn(account, rows, typeOf, opts) {
  const a = account || {};
  const asked = (opts && opts.today) || '';
  const today = ISO_DATE.test(asked) ? asked : todayIso();
  const stated = typeof a.balance === 'number' ? a.balance : 0;

  /* ONE AS-OF, today, for both sides of `growth = balance − capital`. A balance
     stated on the 12th cannot hold a debit order dated the 3rd of the next
     month, yet the capital sum counted it: growth came out a whole debit order short on the card, the tile,
     the Accounts drawer and the Report — and a withdrawal flipped the error to
     an overstatement. So the balance is the stated one rolled forward by
     reconcile(), as impliedAccounts() rolls it for every other page, and the
     capital stops at the same day. Decided 7 Oct 2026 (the audit's default).
     Hand it the account AS LOADED (S.accounts), never an impliedAccounts()
     copy: that one is rolled forward already and would be rolled twice. */
  const rec = reconcile(a, rows, today);
  const balance = rec.state === 'drift' ? rec.implied : stated;

  /* ADR-0007 · Capital sums are windowed from inception; the first-row test is
     not. Unwindowed sums counted pre-inception contributions twice (a fund
     that earned R200 reported R0); `all` must see the whole record. */
  const all = splitFlows(rows, typeOf);
  const from = ISO_DATE.test(a.inception_date || '') ? a.inception_date : '';
  /* `held` answers the basis question — does the vault hold ANY row for this
     account since it opened, a scheduled one included — so a debit order
     captured in advance cannot turn a fund into a 'stated' one. `f` is the
     capital, bounded at today: a real date after it is in no balance yet. */
  const held = from ? splitFlows(rows, typeOf, { from }) : all;
  const f = splitFlows(rows, typeOf, { from, to: today });

  /* What the figure was measured on travels with it, so a page printing the
     typed balance beside it can say why the two differ. */
  const measuredOn = {
    balance, statedBalance: stated, balanceBasis: rec.state === 'drift' ? 'implied' : 'stated',
    sinceStated: rec.state === 'drift' ? rec.count : 0, asOf: today,
  };

  /* fmNum writes null for an absent key and a number for a written one, so a
     deliberate `starting_amount: 0` — an account opened empty and funded by
     transfer — is a real baseline and must not fall through to 'none'. */
  const hasBaseline = typeof a.starting_amount === 'number';
  /* ADR-0007 · Stated baseline: a written `total_invested: 0` is real; the
     same `typeof` rule accountFlows applies, from which this had drifted. */
  const statedBasis = !hasBaseline && !held.count && typeof a.total_invested === 'number';

  let basis, baseline, capitalIn, postedGrowth;
  if (hasBaseline) {
    basis = 'measured';
    baseline = a.starting_amount;
    /* In cents (2026-11-03 math audit): a fund emptied of exactly what was put
       in summed to 9.09e-13 rather than 0, passed the `capitalIn > 0` gate the
       return rests on, and printed a return of +9 389 829 301 206 940 %. */
    capitalIn = Math.round((baseline + f.contributions - f.withdrawals) * 100) / 100 || 0;
    postedGrowth = f.growth;
  } else if (statedBasis) {
    basis = 'stated';
    baseline = a.total_invested;
    capitalIn = baseline;
    postedGrowth = 0;
  } else {
    return {
      basis: 'none', trust: 'none', baseline: null, capitalIn: null, growth: null,
      postedGrowth: 0, undatedGrowth: 0, returnPct: null, annualisedPct: null,
      years: null, since: null, gapDays: null, ...measuredOn,
      contributions: f.contributions, withdrawals: f.withdrawals,
      growthCategories: f.growthCategories, count: f.count,
    };
  }

  const growth = Math.round((balance - capitalIn) * 100) / 100 || 0;

  /* Growth that no row carries a date for. The chart cannot draw a curve
     through it — see growthSeries — and the card must not imply it arrived
     evenly, so it is reported as its own figure rather than folded in. */
  const undatedGrowth = growth - postedGrowth;

  /* Return ON CAPITAL, and only where capital is positive. An account that has
     had more taken out of it than was ever put in has a negative or zero
     denominator, and a percentage against that is arithmetic noise, not a
     return. */
  const returnPct = capitalIn > 0 ? (growth / capitalIn) * 100 : null;

  const since = ISO_DATE.test(a.inception_date || '') ? a.inception_date : f.first;
  /* The stretch of time the growth above was MEASURED over. A typed balance is a
     fact about one day, `balance_updated`; running the clock to today instead
     made the same R5 000 of growth read a lower yearly rate every morning the
     balance was not retyped (a third lower ten months on — audit 2026-10-14,
     L2a-N10). So the period
     ends on the balance date when no row follows it, and on the LAST row dated
     after it (up to today; a later one is in no balance yet) when rows do — the
     point to which the vault actually knows this account. No readable balance
     date, nothing to anchor on: today stands, as before. */
  let endIso = today;
  if (ISO_DATE.test(a.balance_updated || '') && a.balance_updated <= today) {
    endIso = a.balance_updated;
    for (const r of rows || []) {
      if (isRealIsoDate(r.date) && r.date > endIso && r.date <= today) { endIso = r.date; }
    }
  }
  const days = since ? daysBetween(since, endIso) : null;
  const years = days !== null && days > 0 ? days / DAYS_PER_YEAR : null;

  /* ADR-0007 · Annualised return is approximate (not money-weighted) and
     withheld under a year ("+180% a year" otherwise). */
  const annualisedPct = years !== null && years >= 1 && capitalIn > 0 && balance > 0
    ? (Math.pow(balance / capitalIn, 1 / years) - 1) * 100
    : null;

  /* The gap is measured against the account's OWN opening date, so an account
     with no `inception_date` never reports one — there is nothing to be short
     of. An account that opened long ago and holds no transactions at all is the
     same failure as one whose history starts late, and gets the same flag. */
  let trust = 'ok', gapDays = null;
  if (ISO_DATE.test(a.inception_date || '')) {
    /* Against the UNWINDOWED first row: the question is when the record
       begins, and the window above deliberately hides everything before
       inception, so asking `f` would always answer "on or after inception"
       and the gap could never be seen. */
    const g = daysBetween(a.inception_date, all.first || today);
    /* No row at all is not a late START: there is no first record to be late.
       It is the same overstatement (nothing put in is visible, so all of it
       reads as growth) and is flagged at the same threshold, under its own
       name — "records begin N days after it opened" was printed for a fund
       holding no records whatever. */
    if (all.first === null) {
      if (g !== null && g > HISTORY_GAP_DAYS) { trust = 'no-records'; gapDays = g; }
    } else if (g !== null && g > HISTORY_GAP_DAYS) { trust = 'history-gap'; gapDays = g; }
    /* ADR-0007 · Records before the opening date are named, not swallowed. Gated
       on all.first being real: with no rows `g` is measured from today, not a row. */
    else if (g !== null && g < 0) { trust = 'pre-inception'; gapDays = g; }
  }

  return {
    basis, trust, baseline, capitalIn, growth, postedGrowth, undatedGrowth,
    returnPct, annualisedPct, years, since, gapDays, ...measuredOn,
    contributions: f.contributions, withdrawals: f.withdrawals,
    growthCategories: f.growthCategories, count: f.count,
  };
}

/* One account's rows folded into monthly buckets, by the SAME rule splitFlows
   uses. `capital` is money the household moved (contributions less
   withdrawals, so a withdrawal month is negative); `posted` is growth the
   account actually wrote down. */
function monthlyFlows(rows, typeOf, opts) {
  const from = (opts && opts.from) || '';
  const to = (opts && opts.to) || '';
  const out = new Map();
  for (const r of rows || []) {
    const kind = classifyRow(r, typeOf);
    if (!kind) continue;
    /* ADR-0007 · monthlyFlows windows exactly as splitFlows does; a non-ISO date
       cell once put R200 in the bands the total had already called undated. */
    if (from && r.date < from) continue;
    if (pastAsOf(r, to)) continue;
    const m = monthOf(r.date);          // '' when the date is not a real ISO date
    if (!out.has(m)) out.set(m, { capital: 0, posted: 0 });
    const b = out.get(m);
    if (kind === 'growth') b.posted += r.amount;
    else b.capital += r.amount;          // withdrawals are already negative
  }
  return out;
}

/* ADR-0007 · The growth chart carries only dated money, and closing =
   capital + posted + undated = Σ balances of included accounts. `entries` is
   [{ account, rows }]; an unmeasurable account is excluded and COUNTED. */
/* ADR-0007 · chartable: measured basis AND a placeable month, and the tile counts the same set. Exported so
   the Growth tile counts the SAME set the chart draws. */
function chartable(account, r) {
  const at = monthOf((account || {}).inception_date) || monthOf(r.since);
  return r.basis === 'measured' && !!at;
}

/* ADR-0007 · growthTotals is the one pool aggregate (2026-08-29 audit, M4);
   drawn-down accounts (capitalIn <= 0) stay in `growth` but leave the rate
   as `negCapital`, counted so a caller can disclose them. */
function growthTotals(entries, typeOf, opts) {
  let growth = 0, rateGrowth = 0, rateCapital = 0, measured = 0, unmeasured = 0, negCapital = 0;
  for (const e of entries) {
    const r = totalReturn(e.account, e.rows, typeOf, opts);
    if (!chartable(e.account, r)) { unmeasured++; continue; }
    measured++;
    growth += r.growth;
    if (r.capitalIn > 0) { rateGrowth += r.growth; rateCapital += r.capitalIn; }
    else negCapital++;
  }
  return { growth, rateGrowth, rateCapital, measured, unmeasured, negCapital, total: measured + unmeasured };
}

/* ADR-0007 · The growth tile pools one currency. Is this entry's account
   stated in the household's own currency? The one test a pooled figure may
   gate on; a conflicted account is foreign (currency.js isForeign). */
const isHomeEntry = (e, currency) => !isForeign(e.account, currency);

/* ADR-0007 · The growth tile pools one currency. The tile's three readings:
   the totals over the home-currency entries, how many of those may be
   overstated, and the entries left out — named by the tile, never dropped. */
function growthTileFigures(entries, typeOf, opts) {
  const { today, currency } = opts;
  const home = entries.filter(e => isHomeEntry(e, currency));
  const overstated = home.filter(e => {
    const r = totalReturn(e.account, e.rows, typeOf, { today });
    return chartable(e.account, r) && (r.trust === 'history-gap' || r.trust === 'no-records');
  }).length;
  return {
    totals: growthTotals(home, typeOf, { today }),
    overstated,
    foreign: entries.filter(e => !isHomeEntry(e, currency)),
  };
}

function growthSeries(entries, typeOf, opts) {
  /* Normalised the way totalReturn normalises it: the bands below are cut at
     this date, and must be cut where the capital sum was. */
  const asked = (opts && opts.today) || '';
  const today = ISO_DATE.test(asked) ? asked : todayIso();
  const maxMonths = (opts && opts.maxMonths) || 60;

  const deltas = new Map();
  let firstMonth = '', undated = 0, included = 0, excluded = 0, closing = 0, rolled = 0;

  /* Money that counts toward the total but carries no placeable date. Held
     here and folded into the first point once that point is known — the same
     treatment truncation already gives the months it drops, and for the same
     reason: the curve starting partway up is honest, money missing from it is
     not. Dropping these was one of the two ways the identity could fail. */
  const pending = { capital: 0, posted: 0 };

  const bump = (m, key, amt) => {
    if (!amt) return;
    if (!m) { pending[key] += amt; return; }
    if (!deltas.has(m)) deltas.set(m, { capital: 0, posted: 0 });
    deltas.get(m)[key] += amt;
    if (!firstMonth || m < firstMonth) firstMonth = m;
  };

  for (const e of entries || []) {
    const a = (e && e.account) || {};
    const rows = (e && e.rows) || [];
    const r = totalReturn(a, rows, typeOf, { today });
    /* 'stated' accounts are excluded too: they have no transactions at all, so
       every figure they carry is undated and they would contribute a flat step
       from a date nobody wrote down. */
    /* The opening capital sits AT the opening date. Where there is no
       inception_date it sits at the first month the account did anything,
       which is the earliest point the vault can honestly place it. */
    const at = monthOf(a.inception_date) || monthOf(r.since);
    /* ADR-0007 · An account that can be placed nowhere is excluded, not
       half-included — test `at` via chartable, never the baseline's truthiness
       (a `starting_amount: 0` account once broke closing = Σ balances). */
    if (!chartable(a, r)) { excluded++; continue; }
    included++;
    /* The balance growth was measured ON — implied as of today — so closing
       is Σ implied balances and the identity holds on the cards' own basis. */
    closing += r.balance;
    rolled += r.balance - r.statedBalance;   // how far that is from the balances typed
    bump(at, 'capital', r.baseline);
    /* Windowed exactly as totalReturn windows its capital sum — see the note
       in monthlyFlows. The baseline already contains everything before the
       opening date, so counting those rows again in the bands would draw money
       the total does not have; a row after today is in no balance yet, so it
       is in no band either. */
    const from = ISO_DATE.test(a.inception_date || '') ? a.inception_date : '';
    for (const [m, b] of monthlyFlows(rows, typeOf, { from, to: today })) {
      bump(m, 'capital', b.capital);
      bump(m, 'posted', b.posted);
    }
    undated += r.undatedGrowth;
  }

  if (!firstMonth) {
    return { points: [], undated: 0, closing: 0, included, excluded, truncatedFrom: '', rolled: 0 };
  }

  /* Everything that could not be dated joins the first point. */
  if (pending.capital || pending.posted) {
    const d = deltas.get(firstMonth);
    d.capital += pending.capital;
    d.posted += pending.posted;
  }

  /* ADR-0007 · The month walk reaches the last month anything happened in; a
     future-dated row is otherwise counted but never accumulated. */
  let lastMonth = monthOf(today) || firstMonth;
  for (const m of deltas.keys()) if (m > lastMonth) lastMonth = m;
  const months = [];
  for (let m = firstMonth; m <= lastMonth; m = nextMonth(m)) months.push(m);
  if (!months.length) months.push(firstMonth);

  /* Truncation folds the dropped months' totals INTO the first point kept,
     rather than discarding them — the curve then starts partway up, which is
     honest, instead of starting at zero and understating everything after it.
     The month it starts from is returned so the caller can say so. */
  let truncatedFrom = '';
  let kept = months;
  if (months.length > maxMonths) {
    truncatedFrom = months[months.length - maxMonths];
    kept = months.slice(-maxMonths);
  }

  let capital = 0, posted = 0;
  const points = [];
  for (const m of months) {
    const d = deltas.get(m);
    if (d) { capital += d.capital; posted += d.posted; }
    if (m >= kept[0]) points.push({ month: m, capital, posted });
  }

  return { points, undated, closing, included, excluded, truncatedFrom, rolled: Math.round(rolled * 100) / 100 || 0 };
}


/* ADR-0007 · Money cannot arrive before it leaves: a DIRECTION, not a window
   (a window re-opens the 66 -> 76 settlement cliff tests/household-shapes
   .test.cjs pins). Backstamp covers reversed value-dating; null never matches. */
const BACKSTAMP_DAYS = 3;
function couldBeSameMovement(outIso, inIso) {
  const d = daysBetween(outIso, inIso);   // positive when the money left first
  return d !== null && d >= -BACKSTAMP_DAYS;
}

/* ADR-0007 · savedFromOutside is the one answer to "how much did you save"
   for health-data.js and views/score.js alike (R4 270 moved fund-to-fund once
   read as saving on one surface and R0 on the other). `saverLabels`: label → pool account. */
/* ADR-0007 · The outflow's category closes the mirror case, on the outflow
   side only (ISSUE 32). Optional; absent or unknown means every outflow
   stays matchable. */
/* ADR-0006 amendment, 29 Sep 2026 (Ruan). `opts.ownLabels` (Set or Map of folder
   labels: the household's own accounts NOT in the pool) makes "moved" mean a
   TRANSFER. An inflow then counts only when it pairs, by the same
   couldBeAnInternalLeg / couldBeSameMovement test the pool-to-pool cancel uses,
   with an outflow from one of those accounts. A UIF payout, gift or refund paid
   straight into a fund has no such leg: outside money, not moved. Absent, the
   old reading holds. `opts.regular` also counts nothing the household marked
   Excluded, on either leg: Excluded is the household's own veto of a windfall
   from the income base, so it cannot stay in the saving rate's numerator. */
function savedFromOutside(rows, saverLabels, catType, opts) {
  const ownLabels = opts && opts.ownLabels ? opts.ownLabels : null;
  const regular = !!(opts && opts.regular);
  /* `opts.countFrom` (YYYY-MM-DD): rows before it are there to PAIR, not to
     count. A transfer whose outflow left on the 21st — the last day of a
     period — and landed in the fund on the 23rd had its legs in two windows,
     so neither found its partner and the R2 000 was counted in no period
     (2026-11-03 math audit). The caller hands rows from a little before the
     window; an inflow dated before countFrom still claims its leg, so that leg
     cannot be borrowed by a later one, but adds nothing. */
  const countFrom = opts && typeof opts.countFrom === 'string' ? opts.countFrom : null;
  let savings = 0;
  const labels = saverLabels instanceof Map ? saverLabels : new Map(saverLabels || []);
  const householdRows = rows || [];
/* ADR-0007 · The category is consulted only where the dates have run out
   (ISSUE 32): inside the backstamp window equal-and-opposite rows pair
   whatever they are called — tests/health-data.test.cjs pins `Move`. */
const { isInternalLegType } = require('./vocabulary');
const looksLikeSpending = r => {
  if (typeof catType !== 'function') return false;  // unchanged for every caller that has not been taught
  const t = catType(r.cat);
  /* An unknown category stays matchable: a row under a name no category file
     answers to has told us nothing, and reading that as "definitely a
     purchase" is the same unprovable-is-not-disproved error one direction
     over. */
  return !!t && !isInternalLegType(t);
};
const couldBeAnInternalLeg = (outRow, inRow) => {
  const gap = daysBetween(outRow.date, inRow.date);   // positive when the money left first
  if (gap === null || gap <= BACKSTAMP_DAYS) return true;
  return !looksLikeSpending(outRow);
};
/* ADR-0007 · Interest credited inside the pool is growth, not saving. The
   declared 'interest' fold only (poolCatType); an interest credit has no other
   leg, so it never enters the pairing. */
const isPoolGrowth = r => (typeof catType === 'function' ? catType(r.cat) : null) === 'interest';
const inflows = [], outflows = [], ownOutflows = [];
{
  for (const r of householdRows) {
    if (!r || typeof r.amount !== 'number' || !r.amount) { continue; }
    if (supersededBySplit(r)) { continue; }   // its parts are in this same list
    if (ownLabels && r.amount < 0 && ownLabels.has(r.label) && !labels.has(r.label)) { ownOutflows.push(r); continue; }
    const a = labels.get(r.label);
    if (!a) { continue; }                     // not a savings or investment account
    if (r.amount > 0 && isPoolGrowth(r)) { continue; }
    /* ADR-0007 · Nothing is skipped on the strength of a row's own flags; the
       pool boundary and the household's own declaration are the only tests.
       Since 29 Sep 2026 the saving RATE (opts.regular) does read Excluded, as
       the household's stated veto rather than an inference from it. */
    (r.amount > 0 ? inflows : outflows).push({ acct: a, row: r });
  }
}
/* With `countFrom`, the rows before it are there only to hold their own legs.
   They are matched FIRST, and only against legs also dated before countFrom: a
   pre-window inflow free to take any leg could claim a fund-to-fund move inside
   the window (and its real partner was then counted again by a later inflow),
   or, its real partner out of reach, take the next transfer's leg — counting one
   saving in two periods or in none. Matched this way, the periods add up to the
   count over their union (2026-11-03 review of the math audit). */
const early = r => !!countFrom && r.date < countFrom;
if (countFrom) { inflows.sort((x, y) => (early(y.row) ? 1 : 0) - (early(x.row) ? 1 : 0)); }
const spent = new Set(), ownSpent = new Set();
for (const { acct, row } of inflows) {
  const reach = early(row) ? (o => early(o)) : () => true;
  /* ADR-0007 · Saving is what crossed into the pool from outside it — not
     gross inflow (1.23.0, +R1 250 a month) and not net of every outflow
     (1.23.1, a sinking fund read as dis-saving). Rows read directly. */
  /* ADR-0007 · The other leg is the only test, and the dates are consulted:
     equal and opposite, a DIFFERENT pool account, one cancel per outflow,
     couldBeAnInternalLeg and couldBeSameMovement (the 1 Aug / 28 Aug pram). */
  const j = outflows.findIndex((o, i) => !spent.has(i)
    && reach(o.row)
    && o.acct !== acct
    && couldBeAnInternalLeg(o.row, row)
    && Math.abs(-o.row.amount - row.amount) < 0.005
    && couldBeSameMovement(o.row.date, row.date));
  if (j !== -1) { spent.add(j); continue; }

  if (ownLabels) {
    /* Not a fund-to-fund shuffle. It is moved money only if some other account
       of the household's own sent it. */
    /* The NEAREST dated candidate, not the first: on the vault this was built
       against, a R500 unit-trust deposit took an unrelated Excluded R500 from
       four days before as its leg, and the real same-day one was left over. */
    let k = -1, best = Infinity;
    ownOutflows.forEach((o, i) => {
      if (ownSpent.has(i) || !reach(o) || !couldBeAnInternalLeg(o, row)
        || Math.abs(-o.amount - row.amount) >= 0.005 || !couldBeSameMovement(o.date, row.date)) { return; }
      const gap = Math.abs(daysBetween(o.date, row.date));
      if (gap < best) { best = gap; k = i; }
    });
    if (k === -1) { continue; }
    ownSpent.add(k);
    if (regular && (row.excluded || ownOutflows[k].excluded)) { continue; }
  } else if (regular && row.excluded) { continue; }

  if (countFrom && row.date < countFrom) { continue; }
  savings += row.amount;
}
  return savings;
}

/* The pool's growth rate, as a percentage of the capital it was measured on,
   or null when nothing rated was put in. One owner (Phase 3 of ADR-0006):
   views/savings.js and report.js each divided the two figures growthTotals()
   hands back. */
function growthRate(g) {
  const cap = Number(g && g.rateCapital) || 0;
  return cap > 0 ? ((Number(g.rateGrowth) || 0) / cap) * 100 : null;
}

/* A growth or return percentage as the pages print it, without the "%": one
   decimal in the household's own mark, "+" when it is not a loss — "+13,7",
   "-13,7". ONE formatter for the Savings cards and tile and the Accounts goal
   cell (2026-10-20 audit, D2-10): the Accounts cell rounded to a whole
   percent ("-14%") beside a Savings card reading "-13,7%" for the same fund.
   `loc` is the household's locale profile (ctx.locale()); decimalText does
   the mark and drops the sign from a figure that rounds to zero. */
function returnPercentText(v, loc) {
  const n = Number(v);
  return `${n >= 0 ? '+' : ''}${decimalText(n, 1, loc)}`;
}

/* How far toward its savings goal an account is, as a label with no "%" —
   ONE rule for the two pages that print it (2026-10-20 audit, M2-08, D2-09).
   Accounts rounded a goal at 99.6% to "100%" while Savings floored the same
   account to "99%". sharePercentLabel is the app's rule for a share that can
   land on 0% or 100% (a decimal only where a whole percent would claim the
   boundary): 99.6% reads "99,6", R30 of R10 000 reads "0,3". Clamped to
   [0, 100] like the bar it labels. Within half a hundredth of 100 that rule
   says 100; short of the goal is never "100" here, so that reads "99,99". */
function goalPercentLabel(balance, goal, decimalSep) {
  const b = Number(balance), g = Number(goal);
  if (!(g > 0)) { return '0'; }
  if (b >= g) { return '100'; }
  const label = sharePercentLabel(Math.min(1, Math.max(0, b / g)), decimalSep);
  return label === '100' ? `99${decimalSep || '.'}99` : label;
}

module.exports = { splitFlows, savedFromOutside, accountFlows, totalReturn, growthTotals, growthTileFigures, isHomeEntry, growthSeries, classifyRow, chartable, poolCatType, growthRate, goalPercentLabel, returnPercentText };
