'use strict';
/* Reconciliation — measuring a balance somebody TYPED against what their
   transactions imply, and reporting the disagreement.

   Extracted from views/accounts.js, which is where this was written and
   debugged first. It lives here because Accounts is no longer the only page
   that needs it: a savings balance, a subscription amount and a debt balance
   are all figures a reader states once and the vault can check afterwards.

   The rule this module exists to enforce: NEVER silently overwrite either
   figure. A reconciliation reports that two numbers disagree and hands the
   reader the arithmetic; deciding which one is wrong is theirs. That is why
   `reconcile` returns a state and an implied figure rather than a corrected
   balance — the caller renders an offer, not a change.

   Pure — no DOM, no obsidian import — so it runs in bare node under
   tests/reconcile.test.cjs. `today` is injectable for the same reason: a test
   that depends on the wall clock passes in June and fails in July. */

/* ISO_DATE and todayIso come from src/dates.js — also pure, so requiring it
   here keeps this module's bare-node test working. A reconciliation is where a
   local-vs-UTC "today" does its damage: the value is compared against statement
   dates to decide which rows land after the balance was last confirmed, so an
   hour's drift silently misfiles a day's transactions. */
const { ISO_DATE, todayIso, isRealIsoDate, daysBetween: isoDaysBetween } = require('./dates');
const { supersededBySplit } = require('./tx-role');
const { roundCents } = require('./amount');

/* A balance nobody has confirmed in this long is treated as unverified. Long
   enough that a monthly statement cycle doesn't trip it, short enough that a
   figure quietly drifting for a quarter can't hide behind "recently updated". */
const STALE_DAYS = 30;

/* Whole days between an ISO date and today, or null if the value isn't a date
   this can reason about (blank, or a hand-typed "end of June"). dates.js owns
   the counting; isRealIsoDate is the realness check kept at this boundary — a
   shape-valid but impossible balance_updated (2026-13-45) must still be
   refused, not silently rolled forward a day-number library would accept.
   The wall-clock fallback stays here too, deliberately: `today` is normally
   injected so a test that reads the clock doesn't pass in June and fail in
   July, but a live reconciliation still needs an answer when nobody passed
   one in. */
function daysSince(iso, today) {
  if (!isRealIsoDate(iso)) return null;
  const now = isRealIsoDate(today) ? today : todayIso();
  return isoDaysBetween(iso, now);
}

/* Is a stated figure old enough to stop trusting? `null` (never confirmed, or
   a date this can't read) counts as stale — an unconfirmed balance and one
   confirmed before records began are the same thing to a reader.

   A NEGATIVE `d` is a `balance_updated` typo'd into the future (2027 for
   2026), and it must count as stale too, not fresh. `d > STALE_DAYS` alone is
   false for a negative number — that was the exact hole reconcile() and
   stalenessSummary() were patched for in 1.23.1, and it survived here because
   this is a third function answering "is this date usable?" by its own rule.
   dashboard.js and savings.js both call this directly (no `today`, no
   reconcile() in between), so the guard has to live here too rather than only
   upstream in statusOf(). `daysSince` itself stays signed — callers doing
   their own arithmetic on a real elapsed count (there are none today, but the
   name promises it) still get the true number; only the true/false verdict
   folds the future in with the unreadable. */
function isStale(iso, today) {
  const d = daysSince(iso, today);
  return d === null || d < 0 || d > STALE_DAYS;
}

/* The same verdict for a VALUATION, whose clock is a year rather than thirty
   days — "is this figure still current?" — with the threshold passed in
   rather than defaulted.

   Two reasons it lives here and not where it is used. The first is the
   1.23.1 hole named above: `d > staleDays` is false for a NEGATIVE d, so a
   `valued:` date typo'd into the future (2099 for 2029, or a year slip) read
   as a fresh valuation. views/assets.js and views/savings.js were each
   answering this question with their own `d !== null && d > VALUED_STALE_DAYS`,
   and BOTH still had that hole open long after isStale() and
   stalenessSummary() were patched for it — measured: an Assets page printing
   "Needs a new valuation: 0 — every value is current" directly above a row
   whose own caption (valuedAge, which has always had the `d < 0` branch) read
   "valued ahead of today". A fourth and fifth spelling of one rule is how that
   happens; this is the one spelling.

   `null` is NOT stale here, and that is deliberate rather than an oversight:
   "this date is over a year old" and "I cannot read this date at all" are two
   different claims, and views/assets.js keeps them apart on purpose (its own
   `dateUnreadable`) so a row the page cannot date is not told to its face that
   its figure is a specific kind of old. A caller that wants both —
   views/savings.js, which is asking how much MONEY rests on a figure nobody
   has checked — says so explicitly at its own call site.

   The NUMBER stays where it was documented: views/assets.js declares
   VALUED_STALE_DAYS = 365 as its single source and publishes it on `ctx`
   (tests/vocabulary.test.cjs, TERM 10, pins that). A default here would be a
   second home for exactly the constant that term exists to keep in one place,
   so this module owns the rule and that file owns the number. */
function isStaleValuation(valued, today, staleDays) {
  const d = daysSince(valued, today);
  if (d === null) return false;
  return d < 0 || d > staleDays;
}

/* What the balance should read RIGHT NOW: the last confirmed figure plus
   everything dated after it, up to and including today.

   Two windows, not one. A statement can carry rows dated ahead — a scheduled
   debit order, a pending card authorisation — and money that has not moved yet
   is not part of what the account reads today. Folding those in and then
   stamping the reconciliation with today's date would also count them a second
   time on the next pass, because they would still be dated after the new
   balance date. They are reported separately instead, and roll into the window
   on their own once the day arrives.

   Excluded rows DO count here: "exclude" keeps a row out of the BUDGET, but the
   money still left the bank, so skipping it would make every reconciliation on
   an account with one excluded transfer wrong. The glossary says the same
   thing — an excluded transaction is vetoed from income and spend totals, not
   hidden from everything.

   The ONE exception is a split parent, and it is the exception precisely
   because of the rule above. A split keeps the bank's own row, marks it
   excluded, and adds parts that sum back to it — so a reader honouring the
   rule counts that charge twice and reports an implied balance short by the
   whole amount. It is skipped by ROLE rather than by `excluded`, because those
   two now mean different things: see src/tx-role.js.

   States:
     no-tx    nothing to check against
     no-date  a balance with no readable date — can't place the window
     clean    nothing has moved since it was confirmed
     pending  nothing has moved, but rows are dated ahead
     drift    money has moved; `implied` is what it would read

   Every state that walked the rows also carries `unreadable`: how many of
   them carry a date naming no day, and so could not be placed in EITHER
   window. It is a count and not a state on purpose — views/dashboard.js and
   views/savings.js both switch on `state`, and a sixth value would have had
   to be understood by each of them before this could ship. `clean` therefore
   now means "nothing READABLE has moved", and a caller may not present it as
   agreement while `unreadable` is non-zero; src/acct-status.js is where that
   refusal is enforced for the Accounts page. */
function reconcile(a, rows, today) {
  /* The DATE is checked before the rows, and the order is load-bearing.

     Tested the other way round, an account with a stated balance, no
     `balance_updated` and no imported transactions returned 'no-tx' and never
     reached the date test at all. The Dashboard's "What's left" card derives
     `dated` from exactly this state, so that account was treated as a confirmed
     balance and its full figure counted as spendable cash — which is the one
     thing committed.js's first rule says must never happen ("An account whose
     balance has no readable date cannot be placed at all and is COUNTED AS
     UNKNOWN rather than as zero"). The shape is common: a cash wallet, a
     just-added account, anything nothing imports into.

     'no-date' is the more fundamental answer of the two — without a date there
     is no window to place, whether or not there are rows to place in it. */
  /* A real day, not just a date-shaped string: `2026-02-30` and `2026-04-31`
     pass the shape test and name no day, and used to place a window anyway —
     balance 1000 "confirmed" 2026-02-30 with rows on 02-10 (-100) and 03-01
     (-50) answered a confident drift implying 950, dropping a row that sits
     after any date February has. The future-dated case below already folds a
     date that cannot be true into 'no-date'; this is the same answer for the
     other kind of date that cannot be true. */
  if (!isRealIsoDate(a.balance_updated || '')) return { state: 'no-date' };
  const now = ISO_DATE.test(today || '') ? today : todayIso();
  /* A confirmation dated in the FUTURE is a typo, not a confirmation — and it
     used to be the most effective way to silence an account completely. A year
     slip (2027 for 2026) put every real row before the window, so `since` came
     back empty, the pill went green on "matches your transactions", and the
     account dropped out of the decision queue and the attention count while
     R2 100 of spending sat unaccounted for. Folded into no-date rather than
     given a state of its own: a date that cannot be true places no window,
     which is exactly what no-date already means, and every surface already
     handles it. */
  if (a.balance_updated > now) return { state: 'no-date' };
  if (!rows || !rows.length) return { state: 'no-tx' };
  const since = [], ahead = [];
  /* ROWS WHOSE DATE NAMES NO DAY. Both comparisons below are STRING
     comparisons — correct for a real ISO date and meaningless for anything
     else — and "anything else" is not exotic: `2026-13-05` is the ordinary
     day/month-swap typo (the writer meant 2026-05-13), `2026-02-30` is a
     month-length slip, and "end of June" is what a person types into a column
     nothing validated. Sorted as strings all three land after today, so the
     row went into `ahead`, this returned 'clean', acct-status returned 'ok',
     the Accounts pill went green on "agrees", the account left the decision
     queue and the attention count, and the R2 000 the row records was absent
     from the implied balance with nothing on screen saying so.

     `isRealIsoDate` has been imported at the top of this file since the
     balance date got its own realness test; the rows never got one.
     savings-math.js:283 learned the same lesson from the same input class —
     its `monthOf` routes an unwalkable key into a visible UNDATABLE bucket
     rather than letting the row fall off the chart.

     They are COUNTED, not placed and not dropped. Placing them in `since`
     would put money of unknown date into an offer the reader can accept in
     one tap — and because the row stays undatable, the next reconciliation
     would count it again against the freshly stamped balance, compounding on
     every accept. Placing them in `ahead` is the bug. So the count travels
     with the verdict and acct-status refuses to call the account settled
     while one exists: the app argues, it never silently corrects. */
  let unreadable = 0;
  /* ISSUE 45. Rows dated exactly ON the confirmation day, counted rather than
     merely skipped.

     The skip itself is right and must not change. views/accounts.js's accept
     handler stamps `balance_updated` to the LAST row it counted, so a row
     sharing that date has already been folded into the figure on file — read
     with `<` instead, every accept would count its own boundary rows a second
     time on the next pass. That handler's own comment names this: day-
     granularity dates "cannot distinguish [these] from the ones already
     counted".

     What was wrong was the silence. On the `BudgetAudit` household on
     2026-09-02, every account was confirmed 2026-09-01 and the cheque account
     had three rows on that date netting +R29 500 — a R35 000 salary among them
     — which "money you have right now" treated as already inside R20 000 and
     said nothing about. The reader saw R41 800 available with payday nowhere
     in it and no way to tell whether the app had missed it or the balance had
     already absorbed it. A confirmation date that lands on payday is a silent
     footgun, and silence is the part this app does not get to keep:
     currency.js:14 forbids excluding money without naming it, and this module
     already has the shape for saying so — `unreadable` is a COUNT travelling
     with the verdict rather than a sixth state, for exactly the reason a sixth
     state would have to be understood by every caller first.

     `net` as well as `count`, because the two answer different halves. Three
     rows netting nothing is a formality; three rows netting R29 500 is the
     whole of what the reader is being asked to take on trust. */
  let sameDayCount = 0, sameDayNet = 0;
  for (const r of rows) {
    if (supersededBySplit(r)) continue;   // its parts are in this same list
    if (!isRealIsoDate(r.date)) { unreadable++; continue; }
    if (r.date < a.balance_updated) continue;
    if (r.date === a.balance_updated) { sameDayCount++; sameDayNet += r.amount; continue; }
    (r.date > now ? ahead : since).push(r);
  }
  /* Cent precision, and `|| 0` to collapse the -0 a sum of signed floats
     leaves behind — the same two steps formatAmount applies, so a disclosure
     that says "R -0,00 was already counted" cannot happen. roundCents, not
     Math.round, so a negative half cent rounds away from zero like a positive
     one (2026-12 audit: -0.005 read as nothing while +0.005 read as a cent). */
  const sameDay = { count: sameDayCount, net: roundCents(sameDayNet) || 0 };
  const delta = since.reduce((s, r) => s + r.amount, 0);
  if (!since.length) {
    return ahead.length
      ? { state: 'pending', ahead: ahead.length, unreadable, sameDay }
      : { state: 'clean', unreadable, sameDay };
  }
  /* Rows that NET TO NOTHING have not moved the balance, so there is nothing
     to disagree about. Read as a drift, R2 000 out to savings and R2 000
     straight back printed "2 transactions imply R1 000,00, NOT R1 000,00" and
     "— R0 higher than the figure on file", then sorted itself above genuinely
     stale accounts in the queue. The row count survives so the view can still
     offer to move the confirmation date forward. Cent precision, because the
     rows are money and float noise is not a disagreement either. */
  if (roundCents(delta) === 0) {
    return { state: 'clean', count: since.length, ahead: ahead.length, unreadable, sameDay, since };
  }
  /* `since` travels with the verdict so the view can show WHICH rows moved the
     figure. Reporting a delta and then making the reader hunt for its cause is
     most of the work of reconciling left undone. */
  /* In cents, like the clean test above (2026-11-03 math audit). A card stated
     at -R500 and settled to the cent implied -2.27e-13, and three callers
     testing `implied < 0` read that as R0,00 still owed, a card commitment and
     an overdrawn account on the Debt tile. */
  const cents = v => roundCents(v) || 0;
  return { state: 'drift', count: since.length, ahead: ahead.length, unreadable, sameDay, delta: cents(delta), implied: cents(a.balance + delta), since };
}

/* How many of a set of accounts are carrying an unconfirmed balance, and the
   oldest confirmation among them. The Savings page states a net worth built out
   of these figures and the Dashboard wants to mention them at all — both need
   the summary rather than the per-account detail Accounts already renders. */
function stalenessSummary(accounts, today) {
  let stale = 0, oldest = null, dated = 0;
  for (const a of accounts || []) {
    const raw = daysSince(a.balance_updated, today);
    /* A future-dated confirmation is no age at all — counted with the undated
       rather than as a NEGATIVE number of days, which is what let one typo
       drag `oldest` to -1 and print "oldest none" for a vault where every
       balance carried a date. Same reading reconcile() takes of it. */
    const d = raw === null || raw < 0 ? null : raw;
    if (d !== null) dated++;
    if (d === null || d > STALE_DAYS) stale++;
    if (d !== null && (oldest === null || d > oldest)) oldest = d;
  }
  return { total: (accounts || []).length, stale, dated, oldestDays: oldest };
}

module.exports = { STALE_DAYS, daysSince, isStale, isStaleValuation, reconcile, stalenessSummary };
