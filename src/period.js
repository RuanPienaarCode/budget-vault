'use strict';
/* Financial-period math + per-period summaries.

   A period has a NAME its files are addressed by and BOUNDARIES deciding which
   transactions fall inside it, and the two are deliberately separate (CONTEXT.md,
   ADR-0001). 'YYYY-MM' is a payday month, named for the month it ends in;
   'YYYY-MM-DD' is an interval period named for the day it starts on, derived
   from period_anchor plus period_days. Nothing is materialised, and the anchor
   matters only MODULO the interval.

   ADR-0007 · period.js — purpose. The full narrative, and every rule this file
   used to carry as prose, is in the ADR-0007 register. */

const { MONTHS } = require('./constants');
const { periodDaysOrZero } = require('./dates');
const { safeSeg } = require('./vault-path');
const { isForeign, symbolOf } = require('./currency');
const { ISO_DATE: DATE_KEY, isoOf, todayIso, isoDayNumber: dayNum, isoFromDayNumber: isoFromDayNum, isRealIsoDate } = require('./dates');
const { reconcile } = require('./reconcile');
/* ISSUE 43. The score already answers "how much did this household actually
   put aside" and it does it by PAIRING the two legs of a movement, so money
   shuffled between two funds is not counted as fresh saving. That reading is
   reused rather than re-spelled: a second answer to the same question is the
   defect this whole audit keeps finding. */
const { savedFromOutside, poolCatType } = require('./savings-math');
const { budgetUsedShare, budgetSpent, assumedProvision, assumedParts } = require('./money-flow');
const { SET_ASIDE_TYPES, isSetAsideType, isPoolAccount } = require('./vocabulary');
const { stamp, tally, subcategoryTotals, LENSES, keeps, returnedPairs, suspectedReturns } = require('./ledger');
const { fileOutsideWindow, uncountedRows, summariseMisfiled } = require('./misfiled');
const { openForPayday } = require('./pay-window');
const { makeRenderPass } = require('./render-pass');

/* ADR-0007 · Pay cycle is a number of days. A word would need a dialect; absent
   or zero means the payday month; periodDaysOrZero bands it on load. */

/* ADR-0007 · Month key shape. Month 01–12 and year 0100–9999 only — Date's
   rollover turned '2026-13' and '0000-01' into windows the name never claimed. */
const MONTH_KEY = /^(?:0[1-9]\d{2}|[1-9]\d{3})-(0[1-9]|1[0-2])$/;

/* Whole-day arithmetic in UTC (dayNum / isoFromDayNum, from src/dates.js).
   Local-time date maths would drift by a day across a DST boundary — a period
   would silently gain or lose a day twice a year, which is exactly the kind of
   failure that shows up as "my totals moved" with no error to point at. */

module.exports = function registerPeriod(ctx) {
  const { S } = ctx;

  /* ADR-0007 · One stamped ledger per render pass. The pass itself — a snapshot
     dropped when one synchronous render ends — is src/render-pass.js's. */
  const renderPass = makeRenderPass();

  /* ADR-0007 · Anchor must be a real date. Only an ISO round-trip catches both
     2026-13-45 and a state built without the loader ('NaN-NaN-NaN'). */
  function anchorDay() {
    return isRealIsoDate(S.settings.period_anchor) ? dayNum(S.settings.period_anchor) : null;
  }
  /* 0 for a payday month, otherwise the cycle length in days. The loader has
     already banded the stored value, so this re-check only matters for a state
     built without it — but a cycle with no usable anchor has nothing to count
     from, and that pairing must resolve to the payday month wherever it
     arises. */
  function intervalDays() {
    return anchorDay() === null ? 0 : periodDaysOrZero(S.settings.period_days);
  }
  /* The first period start on or before `day`, given the anchor's phase. A real
     floor, not a truncation — dates BEFORE the anchor must round down too, or
     every period earlier than the anchor lands one period late. */
  function periodStartOnOrBefore(day, iv) {
    const a = anchorDay();
    return a + Math.floor((day - a) / iv) * iv;
  }

  /* ADR-0007 · Period key must be addressable under current settings. S.period
     survives a reload but the period LENGTH can change underneath it. */
  function periodKeyValid(p) {
    if (typeof p !== 'string') return false;
    const iv = intervalDays();
    if (!iv) return MONTH_KEY.test(p);
    /* ADR-0007 · Interval key must sit on the anchor's phase. Shape alone is not
       enough: a length change or off-cycle anchor move redraws the set of starts. */
    if (!isRealIsoDate(p)) return false;
    return (dayNum(p) - anchorDay()) % iv === 0;
  }

  function periodRange(p) {
    const iv = intervalDays();
    if (iv && DATE_KEY.test(p)) {
      return { start: p, end: isoFromDayNum(dayNum(p) + iv - 1) };
    }
    const [y, m] = p.split('-').map(Number);
    const n = S.settings.month_start_day;
    if (n === 1) {
      return { start: `${p}-01`, end: `${p}-${String(new Date(y, m, 0).getDate()).padStart(2, '0')}` };
    }
    // Constructed and read in local time, so the month boundary is the one the
    // reader's own calendar shows — isoOf reads with the same local getters.
    return { start: isoOf(new Date(y, m - 2, n)), end: isoOf(new Date(y, m - 1, n - 1)) };
  }
  /* `today` is injected like periodSummary's, per CLAUDE.md's rule for this
     codebase — optional, so every existing caller (and production) is
     unchanged. Before this there was no seam at all: the year-rollover branch
     below (`m > 12`) could only be exercised by monkeypatching the global
     Date constructor, and nothing did, which is how a `m > 12` -> `m >= 12`
     mutation survived — it only misfires in NOVEMBER, the one month where
     incrementing lands exactly on 12 rather than past it: on the 23rd-30th
     with month_start_day 23, the correct branch leaves m at 12 (this
     December's period) while the mutant rolls it to next January
     (tests/figures/household2.cjs, ISSUE 89). */
  function currentPeriod(todayArg) {
    const today = DATE_KEY.test(todayArg || '') ? todayArg : todayIso();
    const [ty, tm, td] = today.split('-').map(Number);
    const iv = intervalDays();
    if (iv) {
      return isoFromDayNum(periodStartOnOrBefore(dayNum(today), iv));
    }
    let y = ty, m = tm;
    if (S.settings.month_start_day > 1 && td >= S.settings.month_start_day) {
      m += 1; if (m > 12) { m = 1; y += 1; }
    }
    return `${y}-${String(m).padStart(2, '0')}`;
  }
  function shiftPeriod(p, delta) {
    const iv = intervalDays();
    if (iv && DATE_KEY.test(p)) return isoFromDayNum(dayNum(p) + delta * iv);
    let [y, m] = p.split('-').map(Number);
    m += delta;
    while (m > 12) { m -= 12; y += 1; }
    while (m < 1) { m += 12; y -= 1; }
    return `${y}-${String(m).padStart(2, '0')}`;
  }
  /* "August 2026" — the period's display month (the month it ENDS in, i.e. the
     YYYY-MM the period is named after). Shown next to the date range so the
     payday convention ("August" = Jul 23 → Aug 22) is always explicit. */
  const MONTH_FULL = ['January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'];
  function periodMonthName(p) {
    const iv = intervalDays();
    if (iv && DATE_KEY.test(p)) {
      /* An interval period has no month it is "named after", so it reports the
         month(s) it spans instead — no new vocabulary for the user to learn,
         and periodTitle right beside it still carries the exact dates. */
      const { start, end } = periodRange(p);
      const [sy, sm] = start.split('-').map(Number);
      const [ey, em] = end.split('-').map(Number);
      if (sy === ey && sm === em) return `${MONTH_FULL[sm - 1]} ${sy}`;
      if (sy === ey) return `${MONTHS[sm - 1]} – ${MONTHS[em - 1]} ${ey}`;
      return `${MONTHS[sm - 1]} ${sy} – ${MONTHS[em - 1]} ${ey}`;
    }
    const [y, m] = p.split('-').map(Number);
    return `${MONTH_FULL[m - 1]} ${y}`;
  }
  /* Axis-sized label for the dashboard trend, which used to slice the key
     apart itself and would read a 'YYYY-MM-DD' key as a nonsense month.

     MT-13 (audit of 20 Oct 2026): a month period reads "Aug ’26" — U+2019,
     the typographic year elision — not "Aug 26". With periods that start on
     the 22nd, "Aug 26" on the trend axis reads as the 26th of August, the
     exact trap the ADR-0007 note below names for the day label; the
     apostrophe makes the year unmistakable without widening the axis. An
     interval period keeps "7 Aug": that label IS a day, the period's start. */
  function periodShortLabel(p) {
    if (intervalDays() && DATE_KEY.test(p)) {
      const [, m, d] = p.split('-').map(Number);
      return `${d} ${MONTHS[m - 1]}`;
    }
    return `${MONTHS[parseInt(p.slice(5), 10) - 1]} \u2019${p.slice(2, 4)}`;
  }
  /* ADR-0007 · dayLabel names a day; periodShortLabel names a period. The axis
     label renders the YEAR second, so it printed 'Aug 26' for a period ending the 22nd. */
  const dayLabel = d => `${MONTHS[parseInt(d.slice(5, 7), 10) - 1]} ${parseInt(d.slice(8), 10)}`;
  /* A date for PROSE (audit of 20 Oct 2026): dayLabel ("Oct 23"), with
     ", YYYY" appended only when the year is not today's. dayLabel alone is
     right in a sentence about this year and wrong about any other — "last
     confirmed Oct 23", read in October 2026 about a 2025 date, says days when
     it means a year. Today is the same one currentPeriod and periodSummary
     read: injected when the caller has one, the local clock otherwise, so a
     pinned test and the reconciliation's --today agree with the page.

     Anything that is not a real ISO date — empty, a word the reader typed, a
     date-shaped impossibility, a timestamp — comes back exactly as given, so
     a caller can hand it a raw cell without guarding first. */
  function dateText(iso, todayArg) {
    if (!isRealIsoDate(iso)) return iso;
    const today = DATE_KEY.test(todayArg || '') ? todayArg : todayIso();
    const label = dayLabel(iso);
    return iso.slice(0, 4) === today.slice(0, 4) ? label : `${label}, ${iso.slice(0, 4)}`;
  }

  function periodTitle(p) {
    const { start, end } = periodRange(p);
    return rangeTitle(start, end);
  }
  /* The same words for a window of several periods: "Feb 22 – Jul 21, 2026". */
  function rangeTitle(start, end) {
    const f = dayLabel;
    const sy = start.slice(0, 4), ey = end.slice(0, 4);
    if (sy === ey) return `${f(start)} – ${f(end)}, ${ey}`;
    return `${f(start)}, ${sy} – ${f(end)}, ${ey}`;
  }
  function txInPeriod(p) {
    const { start, end } = periodRange(p);
    return txInRange(start, end);
  }
  /* The same scan against an arbitrary date range. Split out because the
     monthly-income window is measured in CALENDAR MONTHS rather than in
     periods, and a second copy of this loop is how the two would come to
     disagree about what "excluded" or "in range" means. */
  function txInRange(start, end) {
    const out = [];
    for (const f of Object.values(S.txFiles)) {
      if (fileOutsideWindow(f.month, start, end)) continue;
      for (const r of f.rows) if (r.date >= start && r.date <= end) out.push({ ...r, label: f.label, _file: f, _row: r });
    }
    out.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0) || a.desc.localeCompare(b.desc));
    return out;
  }

  /* Misfiled rows are disclosed, not moved (2026-11-11 audit, task 5). The
     file-month test above is a veto on top of the row's own date: 2026-09-03
     sitting in 2026-08.md is out of August by date and out of September by
     file, while reconcile() still counts it. The fast path stays (Ruan's
     decision); these two name the rows it loses so a page can say so beside
     the figure. The rule and its evidence are src/misfiled.js's header.

     `p` null is the whole vault. With a period, the rows DATED inside it —
     the money missing from that period — and, with `withFiles`, also the
     ones sitting in a file the period reads, for the Transactions page, where
     a reader is looking at that file. Today-free: the window of a row's own
     period comes from the row's date, never the clock. */
  function misfiledRowsIn(p, opts) {
    const all = uncountedRows(S.txFiles, d => periodRange(currentPeriod(d)));
    const o = opts || {};
    let found = all;
    if (p != null) {
      const { start, end } = periodRange(p);
      found = all.filter(({ file, row }) => (row.date >= start && row.date <= end)
        || (!!o.withFiles && !fileOutsideWindow(file.month, start, end)));
    }
    /* `budgetOnly`: the rows the BUDGET lens would have kept had the period
       read them — what the hero's own figures are short by. A misfiled row the
       reader marked Excluded, or one in an account outside the budget, was
       never in those figures, and naming it beside them would be a caveat with
       no figure under it (the rule unreadableAmounts in figures.js follows).
       Stamped by the ledger itself, so the vetoes are LENSES.BUDGET's. */
    if (!o.budgetOnly || !found.length) return found;
    const stamped = stamp(found.map(({ file, row }) => ({ ...row, label: file.label, _row: row })), ledgerEnv());
    return found.filter((_, i) => keeps(LENSES.BUDGET, stamped[i]));
  }
  /* { count, files: [{ label, month, rel, count }] } — what a page prints. A
     month added this session has no `rel` yet; txFileRel names where it will
     be written, which is the same path. */
  function misfiledTx(p, opts) {
    return summariseMisfiled(misfiledRowsIn(p, opts),
      f => f.rel || (typeof ctx.txFileRel === 'function' ? ctx.txFileRel(f.label, f.month) : `Transactions/${f.label}/${f.month}.md`));
  }

  /* ---------------------------- calculations ---------------------------- */
  /* ADR-0007 · accountForLabel folds case and safeSegs both sides. The mirror of
     txSegment() in load.js; null for an orphan folder, whose rows stay in. */
  function accountForLabel(label) {
    const key = safeSeg(label).toLowerCase();
    return S.accounts.find(a =>
      a.tx_label === label || a.name === label ||
      (!!a.tx_label && safeSeg(a.tx_label).toLowerCase() === key) ||
      safeSeg(a.name).toLowerCase() === key) || null;
  }
  /* ADR-0007 · accountIndex hands over rows unfiltered. ONE pass over S.txFiles;
     callers decide what to drop, and both existing ones drop nothing. */
  /* ADR-0007 · One folded-key lookup per index. ISSUE 61 — exactly equivalent to
     accountForLabel's scan, built once instead of once per transaction file. */
  function labelLookup() {
    const map = new Map();
    for (const a of S.accounts) {
      for (const k of [a.tx_label, a.name]) {
        if (!k) continue;
        const key = safeSeg(k).toLowerCase();
        if (!map.has(key)) map.set(key, a);
      }
    }
    return label => map.get(safeSeg(label).toLowerCase()) || null;
  }
  function accountIndex() {
    const idx = new Map();
    const lookup = labelLookup();
    for (const f of Object.values(S.txFiles)) {
      const a = lookup(f.label);
      if (!a) continue;                 // an orphan folder with no account file
      let e = idx.get(a);
      if (!e) { e = { rows: [], labels: new Set() }; idx.set(a, e); }
      e.labels.add(f.label);
      for (const r of f.rows) e.rows.push(r);
    }
    return idx;
  }

  /* ADR-0007 · Implied balances are as of now, on new objects. ISSUE 44 —
     reconcile() is the one definition of "what this account should read now";
     S.accounts is never mutated, a stated balance being a claim with an age. */
  /* `verdicts` (account → its reconcile() result) lets a caller that has JUST
     reconciled every account hand that pass over instead of paying for it
     twice: bookFigures() did, on every call — 24 reconcile() calls per
     Dashboard paint over three accounts (2026-11-11 audit, task 9). The rule
     for what a verdict makes of a balance stays here, in one place; a
     verdict map is only ever the same reconcile(), run a line earlier. */
  function impliedAccounts(todayArg, verdicts) {
    const idx = verdicts ? null : accountIndex();
    /* Passed straight through to reconcile, which has always taken `today` as
       its third argument — this function simply stopped supplying one. */
    const today = DATE_KEY.test(todayArg || '') ? todayArg : undefined;
    return (S.accounts || []).map(a => {
      const rec = (verdicts && verdicts.get(a)) || reconcile(a, ((idx || accountIndex()).get(a) || {}).rows || [], today);
      return rec.state === 'drift' ? { ...a, balance: rec.implied } : a;
    });
  }

  /* ADR-0007 · Folders resolve to accounts even when empty. accountIndex() is
     built from S.txFiles and cannot see a folder with no month file yet. */
  function accountsWithFolder() {
    const set = new Set();
    const lookup = labelLookup();
    for (const name of S.txFolders || []) {
      const a = lookup(name);
      if (a) set.add(a);
    }
    return set;
  }

  /* The three folder sets every veto reads, resolved in ONE pass (audit L8-04).
     Each getter used to walk every transaction file through accountForLabel,
     whose safeSeg() runs on the label and on up to two names per account:
     files x accounts x 3 per ledger() call, 70% of a half-second Dashboard
     render on the vault this was found on. The folded-key lookup (ISSUE 61) is
     built once here and each folder resolved once. Rebuilt per call and never
     kept: accounts.js pushes into the SAME S.accounts array, so a memo keyed on
     its identity would go stale; cost is (names + files) safeSeg passes. */
  function folderSets() {
    const nonBudget = new Set(), earmarked = new Set(), foreign = new Map();
    const lookup = labelLookup();
    const home = S.settings.currency;
    /* Each LABEL resolved once, not each file: a folder holds one file per
       month, so on a twelve-year household the same 47 labels were safeSeg'd
       ~6 600 times per call, and the dashboard makes this call once per
       ledger(). Local to the call, so the never-kept rule above still holds. */
    const seen = new Set();
    for (const f of Object.values(S.txFiles)) {
      if (seen.has(f.label)) continue;
      seen.add(f.label);
      const a = lookup(f.label);
      if (!a) continue;
      if (!a.in_budget) nonBudget.add(f.label);
      if (isEarmarkedAccount(a)) earmarked.add(f.label);
      if (isForeign(a, home)) foreign.set(f.label, symbolOf(a, home));
    }
    return { nonBudget, earmarked, foreign };
  }

  /* Labels belonging to `budget: false` accounts. */
  function nonBudgetLabels() { return folderSets().nonBudget; }

  /* ADR-0007 · Earmarked outgoings leave the budget. ISSUE 41 — money leaving a
     declared fund is not this period's spend; money arriving is income. */
  /* ADR-0007 · type: savings alone is not a declaration. Earmarked means an
     emergency_fund flag, or a pool account with a goal; in_budget_stated opts out. */
  function isEarmarkedAccount(a) {
    if (!a || a.in_budget_stated) return false;
    const ef = a.emergency_fund;
    if (ef === true || (typeof ef === 'number' && ef > 0)) return true;
    if (!isPoolAccount(a)) return false;
    return (a.goal_amount > 0) || !!a.target_date || (a.monthly_contribution > 0);
  }

  /* ADR-0007 · Declared category type is null when unstated. A default is not
     evidence of intent for savedFromOutside's ISSUE 32 rule; the pool fold is
     poolCatType's, so `interest: true` reaches the saving rule too. */
  function declaredCatType(name) {
    const c = (S.categories || []).find(x => x.name === name);
    return c && c.type_stated ? poolCatType(S.categories, name) : null;
  }
  /* ADR-0007 · One as-of-today window, shared by every reader. The rule
     itself — closes at today for a period that contains it, null before the
     period starts — used to live only inside movedToFunds; savingContribution
     (health-data.js) asked savedFromOutside() the identical question over the
     WHOLE period, which is ISSUE 87. Both now call this. */
  function periodWindowAsOf(p, todayArg) {
    const { start, end } = periodRange(p);
    /* Injected like periodSummary's, and for the same reason. */
    const today = DATE_KEY.test(todayArg || '') ? todayArg : todayIso();
    /* ADR-0007 · Moved-to-funds windows as of today. ISSUE 35's shape: a period
       not yet started moves nothing, and this figure has nowhere to put a caveat. */
    if (today < start) return null;
    return { start, stop: today < end ? today : end };
  }

  /* ADR-0007 · Moved-to-funds is an aggregate, not per envelope. ISSUE 43 — no
     link exists from a transfer row to a category, and free text is not guessed. */
  /* ADR-0007 · Moved-to-funds is household currency, both directions. The way
     savingContribution() does it: a euro fund is not in the pool and a euro row
     is not in the window, so EUR 5 000 arriving cannot print as R 5 000 and
     EUR 2 000 leaving cannot cancel a real R 2 000. Every surface printing this
     figure already carries foreignLabels()' own disclosure beside it. */
  function movedToFunds(p, todayArg) {
    const foreign = foreignLabels();
    const labels = new Map();
    const lookup = labelLookup();       // L8-04: once per call, not a safeSeg scan per folder
    for (const f of Object.values(S.txFiles)) {
      if (foreign.has(f.label)) continue;
      const a = lookup(f.label);
      if (isEarmarkedAccount(a) || isPoolAccount(a)) {
        labels.set(f.label, a);
      }
    }
    if (!labels.size) return 0;
    const window = periodWindowAsOf(p, todayArg);
    if (!window) return 0;
    const rows = pairingRows(window).filter(t => !foreign.has(t.label));
    return transfersIntoFunds(rows, labels, window.start);
  }
  /* ADR-0006 amendment, 29 Sep 2026 (Ruan). The one assembly of "moved to funds"
     and of the saving rate's numerator: only a transfer in from the household's
     own non-pool accounts counts, and nothing it marked Excluded on either leg.
     `poolLabels` (label -> account) is the receiving side; the sending side is
     every other household-currency folder that resolves to an account. Excluded
     is read here too because on the vault this was decided on, a large UIF-style
     payout reached a fund as a transfer OUT of the cheque account (both legs
     Excluded), so the transfer test alone left that month far too high. */
  /* How far before a window its rows are read, so a transfer's outflow leg
     dated in the previous period can pair with an inflow inside this one. An
     inter-bank EFT lands in a few working days, and the rows read early must
     ALSO reach their own partners, or a pre-window inflow cut off from its leg
     leaves the window's sum short of the union's. A random sweep with legs up
     to five days apart still disagreed at seven days and agreed from ten; two
     weeks leaves margin over a long weekend. */
  const PAIR_LEAD_DAYS = 14;
  function pairingRows(window) {
    const from = isoFromDayNum(dayNum(window.start) - PAIR_LEAD_DAYS);
    return txInRange(from, window.stop);
  }
  function transfersIntoFunds(rows, poolLabels, countFrom) {
    const foreign = foreignLabels();
    const ownLabels = new Set();
    const lookup = labelLookup();       // L8-04: once per call, not a safeSeg scan per folder
    for (const f of Object.values(S.txFiles)) {
      if (foreign.has(f.label) || poolLabels.has(f.label)) continue;
      if (lookup(f.label)) ownLabels.add(f.label);
    }
    return savedFromOutside(rows, poolLabels, declaredCatType, { ownLabels, regular: true, countFrom });
  }

  function earmarkedLabels() { return folderSets().earmarked; }
  /* ADR-0007 · Foreign folders are held out and named. ISSUE 28 — no rate to
     convert with; a SECOND set beside nonBudgetLabels() because the disclosure
     for "opted out" is not the sentence for "cannot be added together". */
  function foreignLabels() { return folderSets().foreign; }
  function catType(name) { return S.categories.find(c => c.name === name)?.type || null; }
  /* ADR-0007 · catKnown is a separate question from catType. "No category" and
     "category file gone" are different answers, both reachable. */
  function catKnown(name) { return !!name && S.categories.some(c => c.name === name); }
  /* Is this category one whose budgeted amount IS its actual spend? See the
     comment on the flag in src/load.js. Its own lookup rather than a field on
     the budget row, because the answer belongs to the category and has to hold
     across every period the row appears in — including periods whose file was
     written before the flag existed. */
  function catAssumeSpent(name) { return S.categories.find(c => c.name === name)?.assumeSpent === true; }

  /* ADR-0007 · A budget row's type is the category's live type. The stored cell
     stands in only when no file answers; `??`, not `||`. */
  function budgetRowType(b) {
    return catType(b.category) ?? b.type;
  }

  /* ADR-0007 · Deficit is read off net, not spend − income. ADR-0007 · Deficit
     excludes the assume-spent overlay. Positive means overspent by that much;
     zero or less means there is nothing to carry. */
  function periodDeficit(p) {
    /* `0 - net`, not `-net`: negating a zero balance yields NEGATIVE zero,
       which money() formats as "-R0.00" — the same break-even wart this repo
       has already shipped once, on the Accounts hero. Subtracting from zero
       gives the same answer everywhere else and a positive zero here. */
    return 0 - periodSummary(p).net;
  }

  /* ADR-0007 · Period figures close at today. ISSUE 35 — the rest of the window
     comes back as `scheduled`, not dropped; done here so every Dashboard figure
     shares one boundary (tests/cross-page-consistency.test.cjs). */
  /* ADR-0007 · today is injected. Optional, defaulting to the clock, so the
     boundary can be driven by a test or an "as at" report, not a faked global Date. */
  function periodSummary(p, todayArg) {
    const { start, end } = periodRange(p);
    const today = DATE_KEY.test(todayArg || '') ? todayArg : todayIso();
    if (today < start || today >= end) {
      /* Behind us, or entirely ahead of us. Either way there is no "so far"
         boundary inside this window to draw. */
      const whole = summaryInRange(start, end);
      if (today < start) {
        /* ADR-0007 · A future period is all scheduled. ISSUE 73 — nothing has
           happened yet, so the headline figures are zero and the plan is `scheduled`. */
        const nothing = summaryInRange(end, start);   // an empty window, same shape
        nothing.asOf = start;
        nothing.scheduled = { income: whole.income, spend: whole.spend, count: whole.count, from: start };
        return nothing;
      }
      whole.asOf = end;
      whole.scheduled = EMPTY_SCHEDULED;
      return whole;
    }
    const soFar = summaryInRange(start, today);
    /* The remainder, measured by the same function over the complementary
       window rather than by subtracting two totals. Subtraction would be
       arithmetically identical for `income` and `spend` and quietly wrong for
       `count`, which counts ROWS the two windows classify independently — and
       a disclosure that miscounts what it is disclosing is worse than none. */
    const rest = summaryInRange(nextDay(today), end);
    soFar.asOf = today;
    soFar.scheduled = {
      income: rest.income, spend: rest.spend, count: rest.count, from: nextDay(today),
    };
    return soFar;
  }
  /* ADR-0007 · Set-aside types are one copy. ISSUE 40 — SET_ASIDE_TYPES in
     vocabulary.js, read by both halves of the budget-used ratio. */

  /* Frozen so every caller that reads `scheduled` off a finished period gets
     the same object shape rather than a fresh literal each render — and so
     nothing downstream can mutate one period's disclosure into another's. */
  const EMPTY_SCHEDULED = Object.freeze({ income: 0, spend: 0, count: 0, from: null });
  /* One day on, as an ISO string. Day arithmetic goes through dates.js's day
     numbering rather than through Date: a `new Date(iso)` here parses as UTC
     while periodRange's own boundaries are built from LOCAL getters, and the
     two disagree by a day either side of midnight in half the world. */
  const nextDay = iso => isoFromDayNum(dayNum(iso) + 1);

  /* ADR-0007 · summaryInRange is the BUDGET tally. ADR-0006 Phase 2 — every
     field is read off tally(ledger(start, end), LENSES.BUDGET). */
  function summaryInRange(start, end) {
    const t = tally(ledger(start, end), LENSES.BUDGET);
    return {
      income: t.income, spend: t.spend, net: t.net,
      uncategorised: t.uncategorised, uncatSpend: t.uncatSpend, uncatIncome: t.uncatIncome,
      unknown: t.unknown, byCat: t.byCat,
      setAside: t.setAside, fundedFromSavings: t.fundedFromSavings,
      /* What gross `spend` does not take off, in full — the figure the
         "refunds not taken off" sentences name (2026-10-20 audit, M1-02). */
      refunds: t.refunds,
      count: t.count,
      foreign: t.foreign,
    };
  }
  /* ADR-0010 §2. summaryInRange's `byCat`, split by subcategory: the same
     window, the same BUDGET lens, the same kept rows. For every category its
     subcategories plus the rows with none add up to summaryInRange(start,
     end).byCat[category] (tests/subcategory-sum.test.cjs). A separate function
     rather than a field of the summary: nothing that already reads the summary
     is shown, or can be moved by, a figure it never asked for. */
  function subcategoryTotalsInRange(start, end) {
    return subcategoryTotals(tally(ledger(start, end), LENSES.BUDGET).kept);
  }
  /* The env the ledger stamps rows against: every household fact a veto
     reads, resolved once per call. `fixedCats` rides along for the HOUSEHOLD
     lens's `fixed` slice, `returnedRows` for the pairs a window cannot see. */
  function ledgerEnv() {
    const sets = folderSets();
    return {
      nonBudgetLabels: sets.nonBudget,
      foreignLabels: sets.foreign,
      earmarkedLabels: sets.earmarked,
      fixedCats: new Set(S.categories.filter(c => c.fixed).map(c => c.name)),
      returnedRows: returnedRows(),
      catType, catKnown,
    };
  }
  /* ADR-0007 · A contribution that came straight back is not set aside. Paired
     over every row in the vault, so a return after payday still finds its debit.
     Misfiled rows pair too: the bank did return the money. */
  function returnedRows() {
    return renderPass.memo('returnedRows', () => {
      const cats = setAsideCats();
      return returnedPairs(vaultRows(r => cats.has(r.cat)), catType);
    });
  }
  /* The rows to ask about: Map(inflow row → the savings debit it mirrors). The
     answer is the reader's; until then no figure reads this. */
  function suspectedReturnRows() {
    return renderPass.memo('suspectedReturns', () => {
      const cats = setAsideCats();
      return suspectedReturns(vaultRows(r => r.amount > 0 || cats.has(r.cat)), catType, returnedRows());
    });
  }
  /* catType walks the category list, so it is asked once per category here and
     not once per row of a five-year vault. */
  const setAsideCats = () => new Set(S.categories.map(c => c.name).filter(n => isSetAsideType(catType(n))));
  const vaultRows = want => Object.values(S.txFiles)
    .flatMap(f => f.rows.filter(want).map(r => ({ ...r, label: f.label, _row: r })));
  /* Every row in the window, stamped once. The one entry point a period
     figure should take. */
  /* ADR-0007 · One stamped ledger per render pass. Outside a pass (the headless
     API, a handler) it stamps afresh; readers share the array and never write. */
  function ledger(start, end) {
    /* B2 (2026-12-04): pair over the window widened by PAIR_LEAD_DAYS each way,
       then keep only the rows dated inside it, so a pass-through whose legs
       straddle a period boundary drops from both periods, not neither. */
    return renderPass.memo(`ledger|${start}|${end}`, () => {
      /* Sentinel bounds ('', '\uffff', 0000-01-01, 9999-12-31) are already
         wider than any row: only a real date that stays real is widened. */
      const widen = (iso, days) => {
        if (!isRealIsoDate(iso)) return iso;
        const w = isoFromDayNum(dayNum(iso) + days);
        return isRealIsoDate(w) ? w : iso;
      };
      const from = widen(start, -PAIR_LEAD_DAYS);
      const to = widen(end, PAIR_LEAD_DAYS);
      /* The window's own rows are still txInRange(start, end)'s, misfiled-file
         veto included: a row only the wider read reaches is a pairing partner,
         never a figure. */
      const own = new Set(txInRange(start, end).map(r => r._row));
      return stamp(txInRange(from, to), ledgerEnv()).filter(s => own.has(s.row._row));
    });
  }

  /* ADR-0007 · Monthly income averages calendar months. For the Debt page's 36%
     threshold; scaling one period up breaks on a weekly cycle, and the payday
     month is returned untouched. */
  const MONTH_DAYS = 365.25 / 12;
  /* ADR-0007 · Income window is three calendar months, not a period count. No
     span of days holds a fixed number of monthly paydays (R26 758 for a R40 000
     household); three calendar months holds three, but for paydays at a
     month's end or moved by a weekend. Those take knowing the payday, which is
     the optional `payday` in Settings.md (src/pay-window.js). */
  const INCOME_MONTHS = 3;
  /* n calendar months before an ISO date, clamping a day the target month does
     not have: 31 March back one month is 28 February, not 3 March.

     A month's LAST day goes back to a month's last day (S8, December 2026
     audit): 30 June back three is 31 March, not the 30th. The window opens the
     day after, so the 30th let 31 March's salary in beside April's, May's and
     June's: four salaries over three months, 13 333 a month for a household on
     10 000. tests/income-window-month-end.test.cjs. */
  function isoMinusMonths(isoDate, n) {
    const [y, m, d] = isoDate.split('-').map(Number);
    const lastOf = back => new Date(Date.UTC(y, m - back, 0)).getUTCDate();
    const day = d === lastOf(0) ? lastOf(n) : Math.min(d, lastOf(n));
    return new Date(Date.UTC(y, m - 1 - n, day)).toISOString().slice(0, 10);
  }
  const nextDayIso = d => isoFromDayNum(dayNum(d) + 1);
  /* ADR-0007 · A monthly instalment is measured against a month. The month
     ending on `asOf`, for a page setting a monthly amount beside an interval
     cycle. A month's last day takes that whole month, by isoMinusMonths' own
     rule: 30 April goes back to 31 March, so the window opens on 1 April. */
  function monthWindowTo(asOf) {
    return { start: nextDayIso(isoMinusMonths(asOf, 1)), end: asOf };
  }
  /* ADR-0007 · Monthly income ends at the last complete period. A running
     period is partial, reads low, and a low income is a high ratio shown in red. */
  function monthlyIncome(p) {
    const iv = intervalDays();
    // The payday month is untouched: the period already IS a month, and
    // averaging would only blur it.
    if (!iv) return { income: periodSummary(p).income, months: 1, complete: true };

    const running = p === currentPeriod();
    const endsAt = periodRange(running ? shiftPeriod(p, -1) : p).end;
    /* (from, endsAt] — exclusive at the far end, so a payday sitting exactly on
       the boundary is not counted by two consecutive windows. */
    const win = n => summaryInRange(
      openForPayday(nextDayIso(isoMinusMonths(endsAt, n)), endsAt, n, S.settings.payday), endsAt);

    /* Months with no data at all are trimmed off the FAR end, exactly as the
       period window used to trim leading empties: a vault whose history starts
       three weeks ago must not be divided by three months of silence it was
       never around for. A gap in the MIDDLE is real silence and still counts —
       this only walks in from the oldest month while that month is empty. */
    let months = INCOME_MONTHS;
    while (months > 1 && win(months).count === win(months - 1).count) months--;

    const w = win(months);
    /* A vault set up this week has no completed period at all, and would report
       no income while the user is looking straight at the salary they just
       imported. A partial figure beats a blank ratio — but say which one it is,
       so the page can label it honestly rather than implying a settled average. */
    if (running && w.count === 0) {
      const part = periodSummary(p);
      return { income: part.income / iv * MONTH_DAYS, months: 0, complete: false };
    }
    return { income: w.income / months, months, complete: true };
  }
  /* ADR-0007 · Budget totals bucket by the live category type. Through
     budgetRowType — the stored Type cell never heals after a retype
     (tests/period-budget-totals-live-type.test.cjs). */
  /* ADR-0007 · Set-aside envelopes are not budget to spend. ISSUE 40 — a savings
     or investment row is `setAside`, budgeted and shown, but not "left to spend". */
  function budgetTotals(p) { return budgetTotalsOf(S.budgets[p] || []); }
  /* The same bucketing over any set of budget rows — the Budget page hands in
     its unsaved draft so its tiles move as the reader types. */
  function budgetTotalsOf(budget) {
    let income = 0, spend = 0, setAside = 0;
    for (const b of budget || []) {
      const bucket = budgetBucket(budgetRowType(b));
      if (bucket === 'income') income += b.amount;
      else if (bucket === 'setAside') setAside += b.amount;
      else if (bucket === 'spend') spend += b.amount;
    }
    return { income, spend, setAside };
  }
  /* The one answer to "which total does a budget row of this type go into".
     budgetTotalsOf sums by it and budgetUsed picks its assume-spent rows by it,
     so the provision can only cover rows the spending base also holds. It used
     to be spelled twice — here, and as "not income, not transfer" in
     budgetUsed — and a savings row marked assume-spent put R2 000 into the
     numerator of a base that had never counted it: 125% used, which read 75%
     the moment the transfer was made. */
  function budgetBucket(type) {
    if (type === 'income') return 'income';
    if (type === 'transfer') return 'transfer';
    return SET_ASIDE_TYPES.has(type) ? 'setAside' : 'spend';
  }

  /* ADR-0007 · Budget used has one period-level reading. The rule is ADR-0005's;
     the operands come back with the share because every surface prints both. */
  function budgetUsed(p, opts) {
    const { today, rows } = opts || {};
    const sum = periodSummary(p, today);
    const budget = rows || S.budgets[p] || [];
    const budgeted = budgetTotalsOf(budget).spend;
    /* The assume-spent provision, over the same rows the denominator was
       built from (budgetBucket 'spend' — a set-aside envelope is in neither
       the base nor the provision), measured against this period's real spend
       per category. */
    const assumedRows = budget.filter(b => budgetBucket(budgetRowType(b)) === 'spend' && catAssumeSpent(b.category));
    const assumedFrom = assumedParts(assumedRows, b => -(sum.byCat[b.category] || 0));
    const assumed = assumedFrom.reduce((t, a) => t + a.amount, 0);
    const operands = { spend: sum.spend, setAside: sum.setAside, assumed };
    return { spent: budgetSpent(operands), budgeted, assumed, assumedFrom, setAside: sum.setAside || 0,
      used: budgetUsedShare({ ...operands, budgeted }) };
  }

  /* budgetUsed(p, { today: d }).spent for each of `dates`, in one walk — the
     Budget page's "Spending this period" chart (4 Dec 2026). Asking budgetUsed
     once per day re-stamped the ledger twice per call: ~240 ms for a year of
     history on a real household, on every amount typed. Here the period's
     rows are stamped ONCE and cut at each day; the tally, the assume-spent
     provision and budgetSpent are budgetUsed's own, so the figure is the
     "Total spent" card's (tests/budget-spent-by-day.test.cjs pins it day by
     day). The cut is taken from the whole period's pairing window, so a
     pass-through whose second leg lands after a day drops from that day too
     — the reading the period will settle on. */
  function budgetSpentByDay(p, dates, opts) {
    if (!dates || !dates.length) return [];
    const { start, end } = periodRange(p);
    const rows = ledger(start, end);
    /* `rows`: the Budget page's unsaved draft, as budgetUsed takes it — the
       assume-spent provision reads the amount being typed, so the chart moves
       with the "Total spent" tile, not only after Save. */
    const budget = (opts && opts.rows) || S.budgets[p] || [];
    const assumedRows = budget.filter(b => budgetBucket(budgetRowType(b)) === 'spend' && catAssumeSpent(b.category));
    return dates.map(d => {
      const t = tally(rows.filter(s => s.row.date <= d), LENSES.BUDGET);
      const assumed = assumedProvision(assumedRows, b => -(t.byCat[b.category] || 0));
      return budgetSpent({ spend: t.spend, setAside: t.setAside, assumed });
    });
  }

  ctx.provide({
    periodRange, currentPeriod, shiftPeriod, periodTitle, rangeTitle, periodMonthName, periodShortLabel, dayLabel,
    budgetSpentByDay,
    /* Audit of 20 Oct 2026: the one way to name a date inside a sentence —
       dayLabel plus the year when it is not this year's. */
    dateText,
    txInPeriod, catType, periodSummary, monthlyIncome, monthWindowTo, budgetTotals, budgetTotalsOf, accountForLabel, accountIndex, impliedAccounts, accountsWithFolder, nonBudgetLabels,
    /* Published so the score's household walk (health-data.js) narrows rows by
       the SAME predicate summaryInRange does — a second spelling of "which
       folders are foreign" is how the ISSUE 28 fix reached the numerators and
       missed the divisors. */
    foreignLabels,
    /* ISSUE 41. Published for the same reason foreignLabels above it is: an
       oracle or a view that re-spells "which folders are set aside" is a second
       rule waiting to disagree with this one. */
    earmarkedLabels, movedToFunds, transfersIntoFunds, declaredCatType,
    /* ISSUE 87. Published so savingContribution (health-data.js) closes its
       window the same way movedToFunds does, rather than keeping a second
       copy of "as of today" that can drift from this one again. */
    periodWindowAsOf, txInRange, pairingRows,
    /* 2026-11-11 audit, task 5. The rows the file-month fast path loses, for
       every page that prints a period figure they are missing from. */
    misfiledRowsIn, misfiledTx,
    /* Published for figures.js's categoryActualsInRange — the budget export's
       exact-date window reads the SAME tally periodSummary does, rather than a
       second walk over the ledger. */
    summaryInRange, subcategoryTotalsInRange,
    intervalDays, periodKeyValid, catAssumeSpent, catKnown, periodDeficit,
    /* ADR-0005. The one period-level "budget used" reading. */
    budgetUsed,
    /* Published so figures.js's rowsFrom (and the Budgets page's assume-spent
       toggle) ask the SAME predicate budgetUsed does for "may this row be
       assumed spent" — a third spelling of the type list is how the per-row
       table came to print "already spent" under a strip that had stopped
       counting it. */
    budgetBucket,
    /* ADR-0006 Phase 2. The ledger and its lenses, for every consumer that
       needs a period figure the three named seams do not already hand back. */
    ledgerEnv, ledger, tally, LENSES, suspectedReturnRows,
    /* The render pass. `figuresPass(fn)` runs fn inside one; `passMemo` keeps
       a value for the length of it and for no longer; `renderPassState` is
       the instance, for the guard test's recompute-on-every-hit hook. */
    figuresPass: renderPass.run, passMemo: renderPass.memo, renderPassState: renderPass,
    /* The one reading of a budget row's type — views/dashboard.js's
       budgetVsActualRows reads it too, so the table, the hero and the Budget
       page cannot bucket one row three ways. */
    budgetRowType,
  });
};
