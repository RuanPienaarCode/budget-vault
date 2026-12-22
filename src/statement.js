'use strict';
/* Reading a bank statement nobody here has ever seen.

   The bank-specific layer on top of src/csv.js and src/amount.js: which column
   is the date, which the description, which the amount — and, critically, which
   SIGN CONVENTION the file uses. The governing rule throughout is that a column
   NAME may be guessed (guess wrong and the file is rejected, loudly) but the
   sign convention may not, because getting it wrong imports every expense as
   income with totals that look entirely plausible. So the file is made to prove
   itself against its own running balance, and where it cannot, these functions
   return null — which the import view answers with the manual column mapper.
   null here always means "ask the user", never "give up and guess".

   Pure — no DOM, no obsidian import — so every bank format this app claims to
   read is testable without one. */

const { normalizeAmount } = require('./amount');
const { isRealIsoDate, daysBetween } = require('./dates');
const { parseDelimited, sniffDelimiter } = require('./csv');
const { isSplitPart, splitRole, splitPartsOf, SPLIT_PARENT, SPLIT_PART } = require('./tx-role');

/* Parse a foreign statement: sniff the delimiter, then read it. */
const parseStatement = text => parseDelimited(text, sniffDelimiter(text));

/* Decode a dropped statement's bytes to text.

   `file.text()` decodes as UTF-8 unconditionally. A statement exported from a
   Windows banking portal is often windows-1252 (or UTF-16 with a BOM), and
   decoding those as UTF-8 doesn't throw — it yields replacement characters
   inside merchant names, which then flow into the dedup key and into learned
   categorisation rules. That is a silent wrong answer, so the encoding is
   established from the bytes here rather than assumed.

   Pure and byte-in/string-out so it can be tested without a File. */
function decodeStatement(bytes) {
  const b = bytes;
  if (b.length >= 2 && b[0] === 0xFF && b[1] === 0xFE) return new TextDecoder('utf-16le').decode(b.subarray(2));
  if (b.length >= 2 && b[0] === 0xFE && b[1] === 0xFF) return new TextDecoder('utf-16be').decode(b.subarray(2));
  if (b.length >= 3 && b[0] === 0xEF && b[1] === 0xBB && b[2] === 0xBF) return new TextDecoder('utf-8').decode(b.subarray(3));
  /* BOM-less UTF-16. Worth detecting explicitly because it is the one case the
     fatal-UTF-8 probe below CANNOT catch: NUL is valid UTF-8, so ASCII text in
     UTF-16 decodes "successfully" into a string with a NUL between every
     letter — which parses, imports, and looks like a merchant name with gaps.
     ASCII in UTF-16LE puts its NUL in the odd byte, UTF-16BE in the even one. */
  const head = b.subarray(0, 256);
  let evenNul = 0, oddNul = 0;
  for (let i = 0; i < head.length; i++) if (head[i] === 0) { if (i % 2) oddNul++; else evenNul++; }
  if (head.length >= 8) {
    if (oddNul > head.length / 4 && evenNul === 0) return new TextDecoder('utf-16le').decode(b);
    if (evenNul > head.length / 4 && oddNul === 0) return new TextDecoder('utf-16be').decode(b);
  }
  // Well-formed UTF-8 wins; anything that isn't is read as windows-1252, which
  // maps every byte to something and so can never itself fail.
  try { return new TextDecoder('utf-8', { fatal: true }).decode(b); }
  catch (e) { return new TextDecoder('windows-1252').decode(b); }
}

/* Parse a bank-statement date cell to a canonical 'YYYY-MM-DD' string, or null
   if unparseable. Explicit and engine-independent — never the Date constructor,
   whose non-ISO parsing differs between V8 (desktop) and JavaScriptCore (iOS)
   and silently mis-files DD/MM vs MM/DD dates. SA bank exports are DD/MM/YYYY;
   an unambiguous MM/DD (day field > 12) is tolerated by swapping. */
/* The bounds alone let every month have 31 days, so "2026-02-30" came out as a
   real-looking ISO string — written to disk, filed into a month, and keyed into
   the dedup index, where daysApart returns Infinity for it and switches off
   near-duplicate matching for that row. isRealIsoDate settles it against the
   actual calendar; it works in Date.UTC on NUMBERS, which is fully specified,
   rather than parsing a string, which is the part engines disagree about. */
function isoParts(y, mo, d) {
  if (!y || y < 1000 || mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  const iso = `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  return isRealIsoDate(iso) ? iso : null;
}
/* Month ABBREVIATION → number, for reading a statement's "12 Mar 2026". Named
   apart from constants.js's MONTHS, which is the reverse — an array of short
   names for DISPLAY. Two things called MONTHS with opposite directions is a
   trap for whoever next reaches for one from the wrong import. */
/* Not English only (2026-11-03 math audit): the app ships Afrikaans, German,
   Indonesian, Spanish, French and Portuguese, and their statements print
   "22 Okt 2026", "22 Mei 2026", "22 Mär 2026", "22 déc. 2026" — every row in
   those months was skipped as unparseable while Jan, Feb and Jun read fine.
   Looked up on the whole word first, then its first four and three letters,
   so French "juin"/"juil" stay apart where "jui" alone could not. No key
   means two months anywhere in this table. */
const MONTH_NUM = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12,
  // af
  mrt: 3, maa: 3, mei: 5, okt: 10, des: 12,
  // de
  'mär': 3, mrz: 3, mai: 5, dez: 12,
  // id
  agu: 8, agt: 8,
  // es / pt
  ene: 1, abr: 4, ago: 8, dic: 12, fev: 2, set: 9, out: 10,
  // fr
  'fév': 2, avr: 4, juin: 6, juil: 7, 'aoû': 8, 'déc': 12,
};
const monthNum = word => {
  const w = word.toLowerCase();
  return MONTH_NUM[w] || MONTH_NUM[w.slice(0, 4)] || MONTH_NUM[w.slice(0, 3)] || null;
};
/* dayFirst picks the reading of ambiguous XX/YY/YYYY dates: true → DD/MM
   (SA, UK, AU, EU), false → MM/DD (US, CA). Unambiguous values (13+ in the
   month slot) are corrected either way. */
function parseStatementDate(raw, dayFirst = true) {
  let s = (raw ?? '').toString().trim();
  if (!s) return null;
  /* Drop a trailing clock time ("2026-03-01 00:20", "2026-01-12T09:15:00Z").
     Capitec stamps its Transaction Date column with one; without this the whole
     cell fell through to the Date constructor below, which is exactly the
     engine-dependent path this function exists to avoid. */
  s = s.replace(/[T ]\d{1,2}:\d{2}(:\d{2})?(\.\d+)?\s*(am|pm|z|[+-]\d{2}:?\d{2})?$/i, '').trim();
  /* Separators: / - and DOT. The dot is not decoration — DD.MM.YYYY is the
     ordinary format across the whole `eu` profile, and without it every such
     cell fell through to the Date constructor below. */
  let m = s.match(/^(\d{4})[/.-](\d{1,2})[/.-](\d{1,2})$/);      // ISO: YYYY-MM-DD
  if (m) return isoParts(+m[1], +m[2], +m[3]);
  m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);          // DD/MM/YYYY or MM/DD/YYYY
  if (m) {
    let d = dayFirst ? +m[1] : +m[2], mo = dayFirst ? +m[2] : +m[1];
    if (mo > 12 && d <= 12) { const t = d; d = mo; mo = t; }     // tolerate the other order
    return isoParts(+m[3], mo, d);
  }
  /* DD/MM/YY or MM/DD/YY (2026-11-25 audit, IMP-6). A two-digit year is
     ALWAYS 20YY — the pivot is "never 19YY". A bank export with a two-digit
     year is a recent download; were one ever a 1990s file, 20YY puts its rows
     in the future, where decideDayFirst and the review's own dates show them up,
     rather than quietly in a past decade nobody would look at.

     The YEAR is the last field, never the first: `26/11/22` is 26 November
     2022, not 22 November 2026. YY/MM/DD is not read at all — no bank this app
     has met writes it, and the one year-first form it does read (above) has
     four digits, so the two can never be confused. Day and month are decided
     exactly as for a four-digit year, profile first and a day past 12
     correcting the order.

     The two separators must MATCH, unlike the four-digit rule. A six-digit
     cell is short enough to be a reference or a code ("12-34/56"), and a
     consistent separator is what keeps one of those from reading as a date. */
  m = s.match(/^(\d{1,2})([/.-])(\d{1,2})\2(\d{2})$/);
  if (m) {
    let d = dayFirst ? +m[1] : +m[3], mo = dayFirst ? +m[3] : +m[1];
    if (mo > 12 && d <= 12) { const t = d; d = mo; mo = t; }
    return isoParts(2000 + +m[4], mo, d);
  }
  m = s.match(/^(\d{4})(\d{2})(\d{2})$/);                        // YYYYMMDD (Absa/SB)
  if (m) return isoParts(+m[1], +m[2], +m[3]);
  // DD Mon YYYY, separated ("24 Jul 2021") or run together ("24Jul2021" — how
  // Nedbank's cheque-account export writes every date). DD-Mon-YY too
  // ("22-Nov-26"), its year read by the same 20YY rule as above.
  m = s.match(/^(\d{1,2})[ -]?(\p{L}{3,})\.?[ -]?(\d{4}|\d{2})$/u);
  if (m) {
    const mo = monthNum(m[2]);
    if (mo) return isoParts(m[3].length === 2 ? 2000 + +m[3] : +m[3], mo, +m[1]);
  }
  /* Mon DD, YYYY — month name first ("Nov 22, 2026", "November 22 2026"), the
     way a US-style export spells it. Four-digit year only: "Nov 22, 26" puts
     two bare numbers side by side and nothing says which is the day. */
  m = s.match(/^(\p{L}{3,})\.?[ -](\d{1,2}),?[ -](\d{4})$/u);
  if (m) {
    const mo = monthNum(m[1]);
    if (mo) return isoParts(+m[3], mo, +m[2]);
  }
  /* Year-less dates ("22 Dec", "03 Jan") are deliberately NOT read. This
     function sees one cell; the only year it could supply is today's, from the
     clock, which is not the statement's evidence — a two-year-old export would
     land in the wrong year with every row looking right. Reading them soundly
     needs a year the FILE states (a preamble's statement period), which is a
     rule for the caller to add with that evidence in hand, not a guess here. */
  /* No last-resort `new Date(s)`. It used to sit here and it was the one path
     in this function that broke its own contract — measured 10 Aug 2026 against
     node v22 (V8) and macOS jsc, the JavaScriptCore line Obsidian mobile runs:

       '03.04.2026'      V8 2026-03-04   JSC Invalid Date
       'PICK N PAY 1234' V8 1234-01-01   JSC Invalid Date
       'JUN 12'          V8 2001-06-12   JSC 2000-06-12   <- different YEAR

     So the same statement produced different rows on the desktop and on the
     phone, and since isDate() decides dataStart, the data filter and the
     right-to-left description scan in detectHeaderlessColumns, it could resolve
     the whole column layout differently on each. An unrecognised cell is now
     null: the row is reported as skipped on the review screen, and a file whose
     dates none of the rules match opens the manual column mapper.

     A format that only ever worked through this branch is not supported. When a
     real export needs one, give it an explicit rule above — the same standard
     loc.banks applies to naming a bank. */
  return null;
}

/* Does this description name one of the reader's OWN other accounts?

   Every non-interest line on a linked savings statement is a transfer to or
   from the cheque account next door. Imported without recognition, moving your
   own money between your own accounts registers as income — and then the
   Dashboard reports a month where the household earned its own savings.

   Matching is exact on a run of digits, never fuzzy. A bank reference is full
   of numbers that are not account numbers, and the cost of a wrong match here
   is a real income figure quietly deleted, so the rule is deliberately strict:

     - only digit runs of 4+ are considered, so a card's " 1234" cent amount or
       a date fragment cannot collide with a short account number
     - the digits must EQUAL a known account_number, not merely contain it —
       "10410051720" is not account "1041005172", it is a different account
     - the account being imported INTO is skipped. A statement routinely quotes
       its own number in its rows, and tagging those as transfers would exclude
       an entire import.

   Returns the matching account, or null. Deciding what to do about it is the
   caller's — this function never mutates a row. */
function counterpartyAccount(desc, accounts, selfLabel) {
  const runs = String(desc || '').match(/\d{4,}/g);
  if (!runs) return null;
  for (const n of runs) {
    for (const a of accounts || []) {
      const num = String(a.account_number || '').trim();
      if (!num || num !== n) continue;
      const label = a.tx_label || a.name;
      if (selfLabel && label === selfLabel) continue;   // the statement's own account
      return a;
    }
  }
  return null;
}

/* Apply the counterparty suggestion to a whole statement's rows, for the
   account the file is currently BELIEVED to belong to.

   One function rather than one call at parse time, because the belief changes
   after the rows are built. The importer guesses the account from the filename
   and preamble; the review screen then settles it — from the user's pick, from
   an account created on the spot, or from the plain default of the first label
   in the list when the guess came back empty. That last path needs no user
   action at all, so "the guess was wrong" is the ordinary case for any
   hand-saved or renamed export, not an edge one.

   It matters because counterpartyAccount can only skip the statement's own
   account if it is told which one that is: with an empty selfLabel the skip is
   falsy and every row quoting the file's own number matches ITSELF. Those rows
   arrive pre-excluded, `excluded` is written to disk, and periodSummary vetoes
   them from income and spend — so a guess that failed silently deletes real
   money from the totals.

   `manualExclude` is the same sticky bit as nearAuto on the import tick and
   `manual` on the category: once the reader has decided, a re-render leaves
   their decision alone, in either direction. Without it this would trade a
   silent wrong exclusion for a silently reverted correction, since the review
   re-renders on every account switch and every "show more".

   A NUMBER SUGGESTS; ONLY THE OTHER LEG DECIDES (2026-10-07 audit,
   L4B-TXT-COUNTERPARTY). Whoever types the EFT reference writes the
   description, and an account number is exactly what a household hands out
   to be paid into: a client paying R5 000 with the household's Savings number
   as the reference arrived pre-excluded as a "transfer to Savings", and
   income counted half of what came in unless the reader unticked it. So the
   row is pre-excluded only when the account it names holds the OPPOSITE leg —
   the same amount the other way, dated within TRANSFER_LEG_DAYS — which is
   money that left one of the household's accounts and arrived in another,
   something no reference can fake. Without it the row keeps `transferTo` (the
   review badges it and says why) and stays counted, Excluded one tick away.

   `legsOf(account)` hands back the rows already in the vault for that account
   — the caller's, because this module never reads the vault. Omitted, there
   is no evidence, so nothing is pre-excluded: the safe side, since a missed
   transfer is a figure the reader can see and fix and a wrongly excluded
   payment is income that silently is not there. One leg answers for one row
   per pass (two identical transfers need two legs); `transferLeg` carries the
   proving leg's date so the review can cite it. */
/* Window for a transfer's two legs: the same day inside one bank, and up to
   a long weekend between two — an EFT made on a Friday lands on the Tuesday.
   The same slack src/dedupe.js allows a re-dated charge (NEAR_DAYS), chosen
   for the same reason: a bank's own dating, not the household's. */
const TRANSFER_LEG_DAYS = 4;

/* The other leg of `item` among `rows`: the same amount to the cent, the
   opposite sign, dated within TRANSFER_LEG_DAYS either way, not already
   `taken` by an earlier row. The nearest in date wins. A split PART is the
   reader's own slice of a line and never a bank leg (tx-role.js); its parent
   is the line the bank printed, and is. Returns the row, or null. */
function oppositeLeg(item, rows, taken) {
  const want = -Math.round(Number(item && item.amount) * 100);
  if (!want || !Number.isFinite(want)) return null;
  let best = null, bestGap = Infinity;
  for (const r of rows || []) {
    if (!r || isSplitPart(r) || (taken && taken.has(r))) continue;
    if (Math.round(Number(r.amount) * 100) !== want) continue;
    const days = daysBetween(item.date, r.date);
    if (days == null) continue;
    const gap = Math.abs(days);
    if (gap <= TRANSFER_LEG_DAYS && gap < bestGap) { best = r; bestGap = gap; }
  }
  return best;
}

function applyCounterparties(items, accounts, selfLabel, legsOf) {
  const taken = new Set();
  for (const it of items || []) {
    if (it.manualExclude) continue;
    const other = counterpartyAccount(it.desc, accounts, selfLabel);
    const leg = other && typeof legsOf === 'function' ? oppositeLeg(it, legsOf(other), taken) : null;
    if (leg) taken.add(leg);
    it.excluded = !!leg;
    it.transferTo = other ? (other.tx_label || other.name) : '';
    it.transferLeg = leg ? leg.date : '';
    /* The vault row itself, so the review can ask whether that half is still
       counted (transferLegStanding, below; 2026-11-25 audit, IMP-5). A
       reference to the caller's row, never a copy and never written to here. */
    it.transferLegRow = leg || null;
  }
  return items;
}

/* WHERE THE OTHER HALF STANDS (2026-11-25 audit, IMP-5). applyCounterparties
   excludes the row coming IN when the vault already holds its other leg —
   but that vault leg was imported first, when its partner did not exist yet,
   so nothing excluded it then, and nothing reached back to it now. Import
   Cheque, then Savings: the Savings half arrived excluded and the Cheque half
   stayed counted, and spending carried the whole R5 000 transfer with no
   screen saying so. This is the question the review asks of that vault row
   before it says anything about it:

     'excluded'  already out of the budget totals — nothing to say;
     'counted'   an ordinary row the totals still count — the review names it
                 and offers to mark it excluded with this import;
     'split'     a split row: the bank's line is the parent, and what the
                 totals count is its parts (tx-role.js). Named, never changed:
                 the parts are the reader's own slices under their own
                 categories, and which of them were "the transfer" is not a
                 question this importer can answer for them. A parent whose
                 Excluded tick was taken off by hand is counted itself, and is
                 'split' for the same reason.

   `fileRows` are the rows of the leg's OWN month file — the only place its
   parts can be (splitPartsOf's join is date and description within one
   file). Pure, and here beside oppositeLeg, which found the row. */
function transferLegStanding(leg, fileRows) {
  if (!leg) return 'excluded';
  const role = splitRole(leg.split);
  if (role === SPLIT_PARENT) {
    const counted = !leg.excluded || splitPartsOf(fileRows || [], leg).some(p => !p.excluded);
    return counted ? 'split' : 'excluded';
  }
  if (role === SPLIT_PART) return leg.excluded ? 'excluded' : 'split';
  return leg.excluded ? 'excluded' : 'counted';
}

/* Check a statement's amounts against its own running-balance column, and say
   whether the amounts carry the sign this app expects (negative = money out).

   This is the only way to support a bank whose export nobody here has ever
   seen. Column NAMES can be guessed safely — guess wrong and the file is
   rejected, loudly. The SIGN CONVENTION cannot: a bank that lists debits as
   positive in a single Amount column would import every expense as income, the
   totals would look plausible, and nothing would announce the error. So rather
   than assume, ask the file: on a statement that carries a balance, successive
   balances must differ by exactly the amount between them, and only one sign
   convention can satisfy that.

   `rows` is [{ amount, balance }] in FILE order. Both reading directions are
   tested because statements come both ways (oldest-first and newest-first), and
   both signs, so the file proves which of the four it is rather than the
   importer betting on one.

   Comparison is in whole cents — the values came from a printed statement, so
   exact equality is the right test and float slop is not a real tolerance.

   Returns { verified, flip, order, pairs, agreement }. `verified: false` means
   "this file did not prove itself" — never "the amounts are wrong". Callers
   must degrade to showing the user rather than to guessing. */
function reconcileAmounts(rows, { liability = false } = {}) {
  const c = v => Math.round(v * 100);
  /* An asset ledger falls when money leaves; a credit card's balance is the
     amount OWING, so it rises. Both reconcile perfectly under some sign, and
     the arithmetic alone cannot tell them apart — read as an asset, a card
     reported flip:false and every purchase imported POSITIVE, as income, under
     the review screen's most reassuring sentence. The account settles what the
     numbers cannot, so the expected step inverts for a liability. */
  const dir = liability ? -1 : 1;
  const pts = (rows || []).filter(r => r && r.amount != null && r.balance != null);
  // Under three pairs, agreement is as likely to be coincidence as proof.
  if (pts.length < 4) return { verified: false, flip: false, order: null, pairs: Math.max(0, pts.length - 1), agreement: 0 };

  let best = { verified: false, flip: false, order: null, pairs: pts.length - 1, agreement: 0 };
  for (const order of ['fwd', 'rev']) {
    for (const sign of [1, -1]) {
      let agree = 0;
      for (let i = 1; i < pts.length; i++) {
        const prev = c(pts[i - 1].balance), bal = c(pts[i].balance);
        // Oldest-first: this row's amount moved the balance to here.
        // Newest-first: the PREVIOUS row's amount moved the balance away from here.
        const step = dir * (order === 'fwd' ? sign * c(pts[i].amount) : -sign * c(pts[i - 1].amount));
        if (bal - prev === step) agree++;
      }
      if (agree > best.agreement) best = { verified: false, flip: sign === -1, order, pairs: pts.length - 1, agreement: agree };
    }
  }
  // A real statement reconciles almost everywhere; the slack is for the odd
  // reversal or out-of-order row, not for a half-right guess.
  best.verified = best.agreement >= Math.ceil(best.pairs * 0.8);
  return best;
}

/* Which sign readings a statement's balances leave standing, when there are too
   few of them for reconcileAmounts to call it (2026-12 audit, S5).

   Not a vote and not a proof: it RULES OUT. Whatever this bank's convention
   is, the right reading fits every step, so a reading that fails one in both
   directions is not it. `asPrinted`: the amounts already mean what this app
   means (minus is money out). `reversed`: every one has to be negated. Both
   true is a file that cannot tell (one balance, or neighbours of equal size,
   which fit one way read down and the other way read up); both false is a file
   whose balances do not add up. Same points, step rule and `liability` as
   reconcileAmounts, so the two cannot read one file differently. */
/** @param {Array<{amount: (number|null|undefined), balance: (number|null|undefined)}>} rows
    @param {{liability?: boolean}} [opts] */
function balanceReadings(rows, { liability = false } = {}) {
  const fits = flip => ['fwd', 'rev'].some(order =>
    balanceStepVerdicts(rows, { order, flip, liability }).every(v => v !== false));
  return { asPrinted: fits(false), reversed: fits(true) };
}

/* Row by row, does each row's own balance step agree with its amount under a
   given reading of the file? (2026-11-25 audit, IMP-1.)

   reconcileAmounts answers for the FILE, with 80% slack — and the slack is
   exactly where a wrong answer hid. A statement of six purchases and one
   salary, every amount positive, reconciles on five pairs of six with every
   amount negated: verified, flip:true, and the salary flipped with the rest
   into R25 000 of spending under "checked and corrected". The one pair that
   disagreed was the salary's own step, saying plainly that it went UP.

   So the caller asks this, for the orientation reconcileAmounts chose, and
   whatever a row's own step contradicts is put in front of the reader rather
   than carried along by the majority. `rows`, `order` and the step rule are
   reconcileAmounts' own, so the two cannot judge a row differently: oldest-
   first, a row is judged by the balance before it; newest-first, by the
   balance after it (in file order). Returns an array parallel to `rows`: true
   (agrees), false (disagrees) or null (no balance, no amount, or no neighbour
   with a balance — the oldest row of a statement has nothing before it). */
/** @param {Array<{amount: (number|null|undefined), balance: (number|null|undefined)}>} rows
    @param {{order?: (string|null), flip?: boolean, liability?: boolean}} [opts] */
function balanceStepVerdicts(rows, { order = null, flip = false, liability = false } = {}) {
  const c = v => Math.round(v * 100);
  const list = rows || [];
  const out = list.map(() => null);
  if (order !== 'fwd' && order !== 'rev') return out;
  const dir = liability ? -1 : 1, sign = flip ? -1 : 1;
  const pts = [];
  list.forEach((r, i) => { if (r && r.amount != null && r.balance != null) pts.push(i); });
  pts.forEach((i, k) => {
    const nb = order === 'fwd' ? pts[k - 1] : pts[k + 1];
    if (nb == null) return;
    out[i] = c(list[i].balance) - c(list[nb].balance) === dir * sign * c(list[i].amount);
  });
  return out;
}

/* A row that carries a balance INTO or OUT OF the statement rather than moving
   money (2026-11-25 audit, IMP-4).

   Some exports open with `OPENING BALANCE` or `BALANCE BROUGHT FORWARD` and
   print the balance in the Amount cell as well. That row imported as income —
   R5 000 on the audit's file — under the green banner, because the oldest
   row's amount is the one reconcileAmounts never tests: nothing comes before
   it. At the other end, a `CLOSING BALANCE` row cost the file a pair.

   Both halves must hold, and neither is fuzzy:
     - the description, folded for case, spacing and trailing punctuation, IS
       one of the phrases below — not merely contains one, so "OPENING BALANCE
       DEPOSIT FROM MUM" is an ordinary row;
     - the amount equals the balance beside it, to the cent, in size. A row
       whose amount happens to equal its balance is also the first deposit into
       a new account, which is why the phrase is required too; and an "Opening
       balance" row with some other amount is a real deposit oddly described.
   Size, not sign: an overdrawn opening balance prints "-500.00" in both cells,
   and a credit-marked column (amount.js) may have negated the amount already.

   The caller UNTICKS such a row and says why; it never deletes one, because
   the reader may know better (a household opening an account with a deposit
   its bank labels "Opening balance"). English and Afrikaans, the languages
   this app was built against; another language is one line here, added with
   a real statement in hand. */
const CARRY_PHRASES = new Set([
  'opening balance', 'closing balance', 'balance brought forward', 'balance carried forward',
  'brought forward', 'carried forward', 'balance b/f', 'balance c/f', 'balance forward',
  // af
  'openingsaldo', 'opening saldo', 'beginsaldo', 'aanvangsaldo', 'slotsaldo', 'sluitingsaldo', 'afsluitingsaldo',
  'saldo oorgebring', 'saldo oorgedra', 'oorgebring', 'oorgedra',
]);
const carryText = s => String(s == null ? '' : s).toLowerCase().replace(/\s+/g, ' ').trim().replace(/[\s.:*]+$/, '');
function isBalanceCarry(desc, amount, balance) {
  if (amount == null || balance == null || !Number.isFinite(amount) || !Number.isFinite(balance)) return false;
  const a = Math.abs(Math.round(amount * 100));
  if (!a || a !== Math.abs(Math.round(balance * 100))) return false;
  return CARRY_PHRASES.has(carryText(desc));
}

/* A Fee column read BESIDE an amount — what the balance column says it is.

   views/import.js reads the Fee column only when the row has no amount (a
   Capitec charge sits alone in `Fee`). A bank that prints Amount AND Fee on the
   SAME row (Revolut-shaped: -200.00 ATM withdrawal, 5.00 fee, balance moved by
   205) had the fee dropped, and because reconcileAmounts passes at 80%
   agreement the one row it disagreed on was absorbed under the green "amounts
   check out" banner.

   Whether such a fee is a separate charge or already inside the amount is a
   fact about the bank, and the only witness is the running balance on the rows
   that carry one. So this decides from those rows and nothing else, and never
   guesses:

     'none'     no row carries a fee beside its amount
     'inside'   on every judgeable fee-carrying row the balance moved by the
                amount alone — the fee is already in it, add nothing
     'extra'    the balance moved by the amount PLUS a fee on every judgeable
                fee-carrying row, consistently: `items[i]` is that fee in the
                file's own sign convention, to be imported as a second row
     'unproven' anything else — no balance, too few rows, the fee rows disagree
                with each other, or the orientation itself is not proven

   `rows` is [{ amount, balance, fee }] in FILE order, one per row that has an
   amount (the same rows reconcileAmounts is given); `fee` is the cell's number
   as written, or null/0. The statement's direction (oldest- or newest-first)
   and sign convention are learned from the rows WITHOUT a fee — the steps
   across fee-carrying rows are exactly what is in question, so they cannot also
   be the evidence for the orientation. Two readings of a fee that fit:

     signed    the movement beyond the amount equals the fee AS WRITTEN
     unsigned  it equals the fee's magnitude, with one direction for all rows
               (a charge: "amount - |fee|")

   agree wherever the fee column is one-signed, and give the same items there;
   a column with both signs only fits the signed reading, which is tried first.
   A row whose movement cannot be seen (the first row of an oldest-first
   statement has no balance before it) is not evidence, but is given the same
   reading as the rest — that is what "consistently" means.

   The caller's ledger must then carry amount + items[i] for those rows, or the
   verdict would blame the balance for a fee that is now imported. Comparison in
   whole cents, as everywhere here. Returns { reading, items } with `items`
   parallel to `rows` (null where nothing is added). */
function reconcileFeesBesideAmount(rows) {
  const c = v => Math.round(v * 100);
  const none = reading => ({ reading, items: (rows || []).map(() => null) });
  const list = rows || [];
  const carries = r => r && r.fee != null && Number.isFinite(r.fee) && c(r.fee) !== 0;
  if (!list.some(carries)) return none('none');

  const pts = [];                       // positions in `list` that a balance step can be read across
  list.forEach((r, i) => { if (r && r.amount != null && r.balance != null) pts.push(i); });
  if (pts.length < 4) return none('unproven');
  // The balance movement attributable to the row at pts[k], in each direction.
  const move = (k, order) => {
    const here = c(list[pts[k]].balance);
    if (order === 'fwd') return k >= 1 ? here - c(list[pts[k - 1]].balance) : null;
    return k < pts.length - 1 ? here - c(list[pts[k + 1]].balance) : null;
  };

  // Orientation, from the clean rows only. Unique best or nothing: a tie is
  // two orientations the file cannot choose between.
  let best = null, tie = false, cleanJudged = 0;
  for (const order of ['fwd', 'rev']) {
    for (const sign of [1, -1]) {
      let agree = 0, judged = 0;
      pts.forEach((i, k) => {
        if (carries(list[i])) return;
        const m = move(k, order);
        if (m == null) return;
        judged++;
        if (m === sign * c(list[i].amount)) agree++;
      });
      if (!best || agree > best.agree) { best = { order, sign, agree }; tie = false; cleanJudged = judged; }
      else if (agree === best.agree) tie = true;
    }
  }
  if (!best || tie || cleanJudged < 3 || best.agree < Math.ceil(cleanJudged * 0.8)) return none('unproven');

  // What each judgeable fee-carrying row moved the balance by, beyond its amount.
  // In the file's own convention: dividing by the sign is multiplying by it.
  const extra = new Map();              // list index -> residual in cents, file convention
  pts.forEach((i, k) => {
    if (!carries(list[i])) return;
    const m = move(k, best.order);
    if (m != null) extra.set(i, best.sign * (m - best.sign * c(list[i].amount)));
  });
  if (!extra.size) return none('unproven');
  const resid = [...extra.entries()];
  if (resid.every(([, r]) => r === 0)) return none('inside');

  const carriers = list.map((r, i) => (carries(r) ? i : -1)).filter(i => i >= 0);
  let items = null;
  if (resid.every(([i, r]) => r === c(list[i].fee))) {
    items = carriers.map(i => list[i].fee);
  } else if (resid.every(([i, r]) => Math.abs(r) === Math.abs(c(list[i].fee)))
    && new Set(resid.map(([, r]) => Math.sign(r))).size === 1) {
    const dir = Math.sign(resid[0][1]);
    items = carriers.map(i => dir * Math.abs(list[i].fee));
  }
  if (!items) return none('unproven');

  const out = list.map(() => null);
  carriers.forEach((i, n) => { out[i] = parseFloat(items[n].toFixed(2)); });
  // The reading must leave the whole statement reconciling, or it has proved
  // nothing the caller can show the reader.
  const total = list.map((r, i) => ({ amount: r.amount == null ? r.amount : r.amount + (out[i] || 0), balance: r.balance }));
  if (!reconcileAmounts(total).verified) return none('unproven');
  return { reading: 'extra', items: out };
}

/* Infer the column layout of a statement CSV that has NO header row — Nedbank
   exports both its cheque and credit-card statements this way, as a short
   "Statement Enquiry / Account Number / Account Description" preamble followed
   by bare data rows. The two differ in shape, which is exactly why nothing here
   may be hardcoded:

     23Jul2026,SOME PAYMENT - 1000000000,5500.00,2917.04   (date, desc, amount, balance)
     24-01-2026, 24-01-2026,VAT ON FEE,-3.00               (posted, transacted, desc, amount)

   Nothing is matched by name — the layout is read off the SHAPE of the rows:
   the first column parses as a date, a run of numeric columns sits at the far
   right, and the description is the rightmost text column before them. Where
   two numeric columns trail, the last is only treated as a running balance when
   it actually behaves like one (balance − previous balance ≈ amount) — a
   Debit/Credit pair would not, and falls through to reading the last column as
   the amount rather than being silently mis-read as a balance.

   Returns { dataStart, iDate, iDesc, iAmount, iBalance } (iBalance -1 when the
   file carries none) or null when the shape doesn't resolve — callers must
   treat null as "not a statement I can read", never as a reason to guess. */
function detectHeaderlessColumns(rows, dayFirst = true) {
  const isDate = v => !!parseStatementDate(v, dayFirst);
  const num = v => normalizeAmount(v);
  // Preamble rows are short and untyped; the first row that leads with a date
  // AND carries a number is the first real transaction.
  const dataStart = (rows || []).findIndex(r =>
    r.length >= 3 && isDate(r[0]) && r.slice(1).some(c => num(c) != null));
  if (dataStart === -1) return null;
  const width = rows[dataStart].length;
  // Ragged trailing rows (totals, disclaimers) are ignored rather than allowed
  // to widen or narrow the inferred layout.
  const data = rows.slice(dataStart).filter(r => r.length === width && isDate(r[0]));
  if (data.length < 2) return null;

  // Longest run of right-hand columns that is numeric on EVERY data row.
  let firstNum = width;
  while (firstNum > 1 && data.every(r => num(r[firstNum - 1]) != null)) firstNum--;
  if (firstNum >= width) return null;   // no numeric column at all

  let iAmount = width - 1, iBalance = -1;
  /* ONE trailing numeric column is not always an amount. When it is the running
     balance — `date, amount, desc, balance`, or `date, desc, debit, credit,
     balance` with the sparse debit/credit pair — the amount sits further left,
     behind a text column or as two half-empty ones, and the right-hand run never
     reaches it. Reading the lone trailing column as the amount then imports the
     balance as every transaction (1480, 1450, 1410 for -20, -30, -40) and, with
     iBalance left at -1, the review says the statement has no balance column.
     Only the file can say which reading is right, so each candidate is tried
     against the last column with the SAME reconcileAmounts the two-number branch
     uses, and only a verified one licenses the change. Nothing verifying — or
     two readings both verifying — is the absence of proof: fall through to what
     this function has always returned. */
  if (width - firstNum === 1) {
    const found = leftOfBalance(data, width, num);
    if (found) {
      // The amount (or the pair) is not the rightmost number, so the description
      // is the rightmost TEXT column that is not one of them or the balance.
      const iDesc = findDesc(data, width - 2, found.cols, num, isDate);
      if (iDesc === -1) return null;
      // Same keys as always for a single amount column; a pair adds iDebit and
      // iCredit, which are the only way to name it.
      return { dataStart, iDate: 0, iDesc, iAmount: -1, iBalance: width - 1, ...found.map };
    }
  }
  if (width - firstNum >= 2) {
    // Two trailing numbers: amount + running balance, or a Debit/Credit pair.
    // Only the first reconciles, so the file decides rather than the importer.
    const bal = reconcileAmounts(data.map(r => ({ amount: num(r[width - 2]), balance: num(r[width - 1]) })));
    if (bal.verified) { iAmount = width - 2; iBalance = width - 1; }
    // Reconciled is the ONLY state that licenses reading the penultimate column
    // as the amount, and `verified` is the only thing that reports it.
    // Everything else is the absence of proof, and it arrives in two flavours
    // that must not be told apart here: too few pairs to judge, and enough
    // pairs that judged and disagreed. A filtered "debits only" export is the
    // second — every row shown is real, but the rows filtered OUT moved the
    // balance too, so nothing lines up. Treating either as "provably a
    // Debit/Credit pair" reads the running balance as every transaction, which
    // books spending as income with plausible-looking totals; and because that
    // path also leaves iBalance at -1, views/import.js computes no reconcile
    // verdict, so the review screen shows no warning either. Silent twice over.
    //
    // The ambiguity is only real when BOTH columns could be the amount. A
    // penultimate column that never carries a value (the all-zero Money Out of
    // a Debit/Credit pair) is not a candidate, so the last column still wins
    // without proof. Otherwise there is nothing to choose on but a guess, and
    // null is the honest answer — the caller opens the manual column mapper.
    else if (!bal.verified && data.some(r => num(r[width - 2]) !== 0)) return null;
  }

  // Description: the rightmost column left of the amount whose values are
  // mostly free text. Scanning right-to-left is what keeps the credit-card
  // shape working — a left-to-right scan would stop on its SECOND date column
  // and import the date as every description.
  const iDesc = findDesc(data, iAmount - 1, [], num, isDate);
  if (iDesc === -1) return null;
  return { dataStart, iDate: 0, iDesc, iAmount, iBalance };
}

/* The rightmost column, scanning leftwards from `from` and never below 1, whose
   values are mostly free text, skipping any column in `skip`. Shared by both
   readings in detectHeaderlessColumns so the credit-card rule it exists for (a
   left-to-right scan stops on the SECOND date column) is spelled once. */
function findDesc(data, from, skip, num, isDate) {
  for (let c = from; c >= 1; c--) {
    if (skip.includes(c)) continue;
    const vals = data.map(r => (r[c] ?? '').toString().trim()).filter(Boolean);
    if (!vals.length) continue;
    const text = vals.filter(v => num(v) == null && !isDate(v)).length;
    if (text > vals.length / 2) return c;
  }
  return -1;
}

/* Look LEFT of a lone trailing numeric column for the amount it might be the
   running balance of: (a) one other column that is a number on every row, or
   (b) a pair of columns where every row has a number in exactly one of them (a
   Debit/Credit pair). Returns { cols, map } for the ONE reading the balances
   verify, or null. `map` carries the column keys to merge into the layout.

   (a) is accepted with either sign — a signed Amount column is flipped later
   by signVerdict, as it is everywhere. (b) is accepted only in an orientation
   that reconciles as it stands, because nothing flips a pair afterwards: the
   importer reads credit as written and negates debit (views/import.js), and
   the amount tested here is built by that same rule. A pair is tried both ways
   round; when the balances agree with one orientation unflipped, that is which
   column is money in.

   Two verified readings are as unprovable as none — a second always-numeric
   column that happens to track the balance is a reason to ask, not to pick. */
function leftOfBalance(data, width, num) {
  const last = width - 1;
  const bal = r => num(r[last]);
  const verifies = amountOf => reconcileAmounts(data.map(r => ({ amount: amountOf(r), balance: bal(r) })));
  const hits = [];
  for (let c = 1; c < last; c++) {
    if (!data.every(r => num(r[c]) != null)) continue;
    if (verifies(r => num(r[c])).verified) hits.push({ cols: [c], map: { iAmount: c } });
  }
  const carries = c => data.some(r => num(r[c]) != null);
  for (let a = 1; a < last; a++) {
    for (let b = a + 1; b < last; b++) {
      if (!carries(a) || !carries(b)) continue;
      if (!data.every(r => (num(r[a]) != null) !== (num(r[b]) != null))) continue;
      for (const [cr, dr] of [[a, b], [b, a]]) {
        // The importer's own rule: a non-zero credit as written, else a
        // non-zero debit negated.
        const amountOf = r => {
          const c = num(r[cr]);
          if (c != null && c !== 0) return c;
          const d = num(r[dr]);
          return d != null && d !== 0 ? -Math.abs(d) : null;
        };
        const v = verifies(amountOf);
        if (v.verified && !v.flip) hits.push({ cols: [a, b], map: { iDebit: dr, iCredit: cr } });
      }
    }
  }
  return hits.length === 1 ? hits[0] : null;
}

/* Header-name aliases, lowercase. Exact match wins in array order; amount can
   come from a single signed column OR a debit + credit pair (Capitec "Money
   In"/"Money Out", Debit/Credit statements). */
// 'posting date' outranks 'transaction date' where a statement carries both
// (Capitec): the posting date is the one the balance column follows, and it is
// the one that keeps a month-end row in the month the statement bills it to —
// Capitec timestamps February's interest 2026-03-01 00:20.
/* ISSUE 30 — the header names, in the languages this app now ships.

   A statement's column headings are written in the bank's language, not the
   app's. Until the interface was English-only that was a fair assumption to
   leave unexamined; it is not any more, and the currency work made it
   concrete: an Indonesian household — the one that reported issue #28 —
   downloads a file headed "Tanggal, Keterangan, Jumlah". Every heading below
   is unrecognised, detectStatementColumns returns null, and the reader is
   thrown to the manual column mapper for a file the app could have read.

   The mapper is a real fallback and nobody is stuck, so this is a papercut
   rather than the silent-data-loss class of defect — but it is a papercut on
   the very first thing a new reader does with this plugin.

   Only the languages src/i18n.js actually ships are listed. Guessing at
   headings for a language with no interface behind it would be inventing
   vocabulary nobody can check, and the substring fallbacks in
   detectStatementColumns() catch the near-misses anyway. */
const DATE_COLS = ['value date', 'date', 'posting date', 'post date', 'date posted', 'effective date',
  'transaction date', 'trans date', 'txn date', 'process date', 'action date',
  // af, de, es/pt, fr, id, zh, ja, hi
  'datum', 'buchungstag', 'wertstellung', 'fecha', 'data', 'date de valeur',
  'tanggal', 'tgl', '日期', '交易日期', '日付', 'दिनांक', 'तारीख'];
const DESC_COLS = ['description', 'title', 'narrative', 'narration', 'details', 'detail', 'particulars',
  'transaction description', 'statement description', 'transaction detail', 'reference', 'payee', 'memo',
  'beskrywing', 'buchungstext', 'verwendungszweck', 'descripción', 'concepto', 'descrição',
  'histórico', 'libellé', 'keterangan', 'uraian', 'deskripsi', '描述', '摘要', '内容', '摘要説明',
  'विवरण', 'ब्यौरा'];
const AMOUNT_COLS = ['amount', 'transaction amount', 'amount (zar)', 'signed amount', 'value',
  'bedrag', 'betrag', 'umsatz', 'importe', 'monto', 'valor', 'montant',
  'jumlah', 'nominal', '金额', '金額', 'राशि'];
const DEBIT_COLS = ['debit', 'debits', 'debit amount', 'money out', 'amount out', 'withdrawal', 'withdrawals', 'paid out',
  'debiet', 'soll', 'lastschrift', 'débito', 'cargo', 'débit', 'retrait',
  'debet', 'penarikan', 'keluar', '支出', '借方', '出金'];
const CREDIT_COLS = ['credit', 'credits', 'credit amount', 'money in', 'amount in', 'deposit', 'deposits', 'paid in',
  'krediet', 'haben', 'gutschrift', 'crédito', 'abono', 'crédit', 'dépôt',
  'kredit', 'setoran', 'masuk', '收入', '贷方', '入金'];
/* A THIRD amount column, and the one this importer was blind to.

   Capitec's export is Money In / Money Out / Fee, and a bank charge goes in the
   third one with the other two left empty — so a reader that stops after two
   columns silently drops every fee. On one real 25-month statement that was 553
   rows and R1,542.50, all of it spending, none of it visible: the rows never
   appeared anywhere to be missed, and the import reported success. It also cost
   the reconciliation, because a balance column that steps across a row nobody
   read cannot line up.

   The three columns are mutually exclusive in practice — across 1,523 rows of
   three Capitec exports, no row carried a Fee AND a Money In/Out — so reading
   fee as a fallback after the other two cannot double-count. It is a fallback
   rather than a sum for exactly that reason: if a bank ever does write both, the
   pair the header names wins and the balance column is what catches the
   disagreement, rather than this quietly inventing a combined figure.
   'charges' is deliberately absent: a column headed "Charges" on a summary
   export is as often a total as a per-row amount. */
const FEE_COLS = ['fee', 'fees', 'fee amount', 'bank charge', 'bank charges', 'service fee', 'transaction fee'];
/* Not a column the importer needs — a column it CHECKS ITSELF against. See
   reconcileAmounts: the balance is what lets a never-before-seen bank's export
   prove its own sign convention instead of the importer assuming one. */
const BALANCE_COLS = ['balance', 'running balance', 'closing balance', 'account balance', 'balance (zar)',
  'saldo', 'kontostand', 'solde', 'sisa saldo', '余额', '残高', 'शेष', 'शेष राशि'];

/* A column that says WHICH WAY each amount went, beside one Amount column
   whose values are all positive (2026-11-25 audit, IMP-1).

     Date,Description,Amount,Dr/Cr,Balance
     2026/11/04,SALARY ACME,25000.00,Cr,29400.00

   Nothing read this column, so the sign was left to the balance column — and
   reconcileAmounts, with its 80% slack, found that "every amount negated" fit
   five pairs of six and flipped the salary into spending with the rest.
   Without a balance column every purchase was income. The marker is the
   statement saying, row by row, what the balance can only infer.

   A heading alone never makes a marker column: "Type" is as often a column of
   transaction kinds ("POS Purchase", "EFT"). The column counts only when EVERY
   non-blank cell in it is a marker (drCrOf) — see drCrColumn. Headings are
   compared exactly, after the spacing around a slash is folded ("DR / CR"). The
   translated pairs are the languages this app ships, the same rule as the
   heading lists above. */
const DRCR_COLS = ['dr/cr', 'cr/dr', 'debit/credit', 'credit/debit', 'd/c', 'c/d', 'db/cr', 'drcr', 'crdr',
  'debit or credit', 'type', 'transaction type', 'trans type', 'txn type',
  // af, de, es/pt, fr, id
  'dt/kt', 'kt/dt', 'debiet/krediet', 'krediet/debiet', 'tipe', 'soll/haben', 'haben/soll', 's/h', 'typ',
  'cargo/abono', 'débito/crédito', 'crédito/débito', 'tipo', 'débit/crédit', 'crédit/débit', 'sens',
  'debet/kredit', 'kredit/debet', 'd/k', 'k/d', 'jenis'];
/* What a single cell may say. The debit and credit HEADING vocabularies above
   are reused as cell values, so a "Type" column of "Withdrawal" / "Deposit"
   reads by the same words a two-column statement is headed with, plus the
   abbreviations banks print: Dr/Cr, D/C, DB, and Afrikaans Dt/Kt, Indonesian
   D/K. German S/H is left out — one letter that is also a word in too many
   other columns to be evidence on its own. */
const DRCR_DEBIT = new Set(['dr', 'd', 'db', 'dt', 'deb', ...DEBIT_COLS]);
const DRCR_CREDIT = new Set(['cr', 'c', 'kt', 'k', 'cred', ...CREDIT_COLS]);
/* 'debit' / 'credit' / null for one marker cell. A trailing full stop is
   folded ("Dr."), nothing else: "Debit order" is not a marker. */
function drCrOf(cell) {
  const v = String(cell == null ? '' : cell).trim().toLowerCase().replace(/\.$/, '');
  if (!v) return null;
  if (DRCR_DEBIT.has(v)) return 'debit';
  if (DRCR_CREDIT.has(v)) return 'credit';
  return null;
}
/* The index of the marker column among `low` (the lowercased header row), or
   -1. A heading in DRCR_COLS whose cells below — every one that is not blank
   and not the heading itself repeated (a statement that reprints its header
   per page) — are all markers, at least one of them. */
function drCrColumn(rows, headerIdx, low) {
  const fold = c => c.replace(/\s*\/\s*/g, '/');
  for (let i = 0; i < low.length; i++) {
    if (!DRCR_COLS.includes(fold(low[i]))) continue;
    let marks = 0, other = 0;
    for (const r of rows.slice(headerIdx + 1)) {
      const v = String(r[i] == null ? '' : r[i]).trim();
      if (!v || v.toLowerCase() === low[i]) continue;
      if (drCrOf(v)) marks++; else { other++; break; }
    }
    if (marks && !other) return i;
  }
  return -1;
}

/* Does this (lowercased) header row name ANY money column — a signed amount, a
   debit/credit pair, or the amount vocabulary as a substring?

   Exported for src/miles.js, which recognises a Discovery Miles export partly by
   the ABSENCE of one. It reads the same vocabulary, and by the same exact-then-
   substring rule, that detectStatementColumns resolves the amount with, so the
   two cannot disagree about whether a header names a money column. Miles is
   asked first (views/import.js), so were it to keep its own, shorter word list a
   file with a real amount column the statement reader would have used could be
   diverted onto the Miles path and have its printed amounts replaced by a rate.
   The fee column is deliberately not asked about — it is only ever an extra
   beside a real amount. */
function hasAmountColumn(low) {
  return (low || []).some(c => AMOUNT_COLS.includes(c) || c.includes('amount')
    || DEBIT_COLS.some(n => c.includes(n)) || CREDIT_COLS.some(n => c.includes(n)));
}

/* Decide which column is which: by header name where the file has one, by the
   shape of the rows where it doesn't. Returns a column map, or null when the
   file resolves to neither — null means "ask the user", never "give up", and
   the import view answers it with the manual column mapper.

   Pure, and deliberately outside the view: this one function decides how every
   statement in the app is read, so it has to be testable on its own. */
function detectStatementColumns(rows, dayFirst = true) {
  const headerIdx = (rows || []).findIndex(r => {
    const low = r.map(c => c.trim().toLowerCase());
    const has = names => names.some(n => low.includes(n));
    return (has(DATE_COLS) || low.some(c => c.includes('date'))) &&
           /* ISSUE 95. The pair test searches the whole vocabulary as
              substrings, the same way the resolution below does. Testing the
              single words "debit"/"credit" meant `Paid Out (ZAR)` / `Paid In
              (ZAR)` was not DETECTED AS A STATEMENT at all — the aliases are
              listed, but only as exact matches, so a currency suffix took the
              file to "this doesn't look like a statement". Requiring BOTH
              sides keeps it a strong signal: one column mentioning "deposit"
              does not make a file a statement. */
           (has(AMOUNT_COLS) || low.some(c => c.includes('amount'))
             || (has(DEBIT_COLS) && has(CREDIT_COLS))
             || (low.some(c => DEBIT_COLS.some(n => c.includes(n)))
               && low.some(c => CREDIT_COLS.some(n => c.includes(n)))));
  });
  if (headerIdx !== -1) {
    const low = rows[headerIdx].map(c => c.trim().toLowerCase());
    const col = names => { for (const n of names) { const i = low.indexOf(n); if (i !== -1) return i; } return -1; };
    // Date and description fall back to a substring match, mirroring the loose
    // test the header row itself was detected with — otherwise a file headed
    // "Date Posted" passes detection and then fails as "missing columns".
    let iDate = col(DATE_COLS);
    if (iDate === -1) iDate = low.findIndex(c => c.includes('date'));
    let iDesc = col(DESC_COLS);
    if (iDesc === -1) iDesc = low.findIndex(c => c.includes('desc'));   // e.g. "Transaction Descr."
    let iBalance = col(BALANCE_COLS);
    if (iBalance === -1) iBalance = low.findIndex(c => c.includes('balance'));
    /* The same substring fallback date, description and balance have had all
       along. AMOUNT_COLS carries the literal "amount (zar)", so a South
       African statement auto-detected and the identical file headed
       "Amount (EUR)" — or (IDR), or (CNY) — did not, and was thrown to the
       manual column mapper for no reason a reader could see. The currency in
       a column heading is a label, not a different column. */
    let iAmount = col(AMOUNT_COLS);
    if (iAmount === -1) iAmount = low.findIndex(c => c.includes('amount'));
    /* ISSUE 30 — the same substring fallback, extended to the debit/credit
       PAIR. "Amount (ZAR)" was detected and "Amount (EUR)" was not; the
       identical gap sat one line down, where "Debit (IDR)" / "Credit (IDR)"
       matched nothing at all and threw a perfectly ordinary two-column
       statement to the manual mapper. A currency in a heading is a label on
       the column, not a different column. */
    /* ISSUE 95. The fallback searches the WHOLE vocabulary as substrings, not
       the single word "debit"/"credit". `Withdrawal Amount` / `Deposit Amount`
       is an ordinary heading and matched nothing: DEBIT_COLS carries
       "withdrawal" but not "withdrawal amount", and `includes('debit')` is
       false for it. No pair resolved, iAmount grabbed the withdrawal column,
       and the deposit column was never read — the salary vanished and every
       expense booked as income. Every alias already listed now works as a
       substring too, which is what "a currency in a heading is a label on the
       column" was already saying one line up. */
    let iDebit = col(DEBIT_COLS);
    if (iDebit === -1) iDebit = low.findIndex(c => DEBIT_COLS.some(n => c.includes(n)));
    let iCredit = col(CREDIT_COLS);
    if (iCredit === -1) iCredit = low.findIndex(c => CREDIT_COLS.some(n => c.includes(n)));
    /* Only ever an EXTRA column beside a pair or a signed amount, never the
       thing that makes a file importable on its own: a file whose only numeric
       column is headed "Fee" is a fee schedule, not a statement. So iFee is
       resolved here but the required-columns test below is unchanged. */
    let iFee = col(FEE_COLS);
    /* The Dr/Cr marker column (see DRCR_COLS). Resolved before the collision
       rules below because a heading like "Debit/Credit" answers the debit AND
       credit substring fallbacks above: left alone it reads as a one-column
       "pair" of text cells. A marker column is no amount column, so those
       two step aside for it. Any stronger role landing on the same column —
       date, description, amount, balance — keeps it, and the marker goes. */
    let iDrCr = drCrColumn(rows, headerIdx, low);
    if (iDrCr !== -1) {
      if ([iDate, iDesc, iAmount, iBalance].includes(iDrCr)) iDrCr = -1;
      else {
        if (iDebit === iDrCr) iDebit = -1;
        if (iCredit === iDrCr) iCredit = -1;
        if (iFee === iDrCr) iFee = -1;
      }
    }
    /* One column, one role — the rule the fee line has always been a single
       instance of, now spelled once instead of guarding one of four.

       Date, description, amount, debit, credit and balance ALL fall back to a
       substring match when no alias matches exactly, so two roles can land on
       the same index: "Credit Balance" answers both `includes('credit')` and
       `includes('balance')`. A collision means one of those two names was read
       off a column that does not hold that thing.

       What the collision COSTS differs by role, so the remedy does too. iFee is
       only ever an extra — never required, read last — and the collision that
       actually occurs is a lone "Fee Amount" column, where the amount reading
       is the right one and dropping the fee loses nothing. That is why it has
       always been a silent -1, and it stays one.

       iBalance is not an extra. It is the column the importer CHECKS ITSELF
       against (see reconcileAmounts), so a collision there fails twice over:
       the amount column is wrong, AND the only thing that would have caught it
       is gone. On the header "Transaction Date,Narrative,Debits,Credit
       Balance" the credit column resolves to the balance, and since credit is
       read before debit (views/import.js), every row imports as the running
       balance — 9750, 8850, 8805, 8185 for a file whose transactions are
       +9750, -900, -45, -620 — under a banner that blames the balances for not
       lining up. Neither heading is an exact match there, so nothing here can
       say which of the two the column meant, and quietly dropping one would be
       the importer correcting a file it cannot read. null is the honest
       answer: views/import.js opens the manual column mapper on it, which is
       this app's door for "ask the user".

       The `i !== -1` test is tidiness on the fee line and load-bearing on the
       balance one — a Debit/Credit statement carries iAmount === -1, and
       -1 === -1 would send every one of them to the mapper. */
    const collides = (i, ...roles) => i !== -1 && roles.some(r => r === i);
    if (collides(iFee, iAmount, iDebit, iCredit)) iFee = -1;
    if (collides(iBalance, iAmount, iDebit, iCredit)) return null;
    /* ISSUE 95. When the generic amount lands on a column the PAIR already
       named, the pair wins and iAmount steps aside.

       `Debit Amount` / `Credit Amount` is a heading real banks ship. DEBIT_COLS
       matches "debit amount" exactly; AMOUNT_COLS does not, so iAmount falls to
       its substring and lands on the same column. views/import.js reads iAmount
       FIRST and UNNEGATED, so the debit cell was taken as a signed amount:

         Date,Narrative,Debit Amount,Credit Amount,Balance
         imported: 9750, 900, 45          truth: +9750, -900, -45

       Every expense booked as INCOME — the spending gone from the budget and
       the income inflated by the same rand. Worse, `reconcileAmounts` then
       CONFIRMS the reading (the file genuinely reconciles under flip:true), so
       the reader gets the green "amounts check out" banner over it.

       The pair wins because it is the stronger claim: two columns whose
       headings name their directions, against one substring match on a word
       that appears in both of them. Dropping iAmount is safe precisely because
       the pair is complete — the credit branch honours the cell's own sign and
       the debit branch negates, which is how a bare Debit/Credit file has
       always been read. A collision with only ONE side of the pair leaves that
       side to the same rule; nothing is guessed. */
    if (collides(iAmount, iDebit, iCredit)) iAmount = -1;
    if (iDate === -1 || iDesc === -1 || (iAmount === -1 && (iDebit === -1 || iCredit === -1))) return null;
    /* The marker only ever qualifies ONE signed Amount column; beside a
       debit/credit pair the pair's own names already say which way. */
    if (iAmount === -1) iDrCr = -1;
    return { iDate, iDesc, iAmount, iDebit, iCredit, iFee, iBalance, iDrCr, iExtra: -1, headerIdx, dataStart: headerIdx + 1 };
  }
  const shape = detectHeaderlessColumns(rows, dayFirst);
  if (!shape) return null;
  /* A headerless file has no column NAMES, so nothing can identify a fee column
     in one — and inferring it from shape would mean guessing which of several
     numeric columns is which. Left at -1; the manual mapper is the door. The
     same goes for a Dr/Cr marker column. */
  return { iDebit: -1, iCredit: -1, ...shape, iFee: -1, iDrCr: -1, iExtra: -1, headerIdx: -1 };
}

/* ------------------------- whose statement is this? -----------------------
   The account number the FILE says it belongs to, or '' for "cannot say".

   Every Capitec row carries it in an `Account` column; Nedbank prints it once
   in the preamble ("Account Number :,1041005172"). Either is enough to notice
   that a statement is about to be written into the wrong account — which is not
   hypothetical: on one vault a mis-picked dropdown put 933 rows of one
   account's history into another, silently, and it was only found a year later
   by hashing the monthly files and finding 25 byte-identical pairs.

   Returns '' rather than a guess in every ambiguous case, including a file
   whose rows name MORE than one account: a statement that disagrees with itself
   cannot be the evidence for blocking an import. '' disables the check; it
   never blocks. */
const ACCOUNT_COLS = ['account', 'account number', 'account no', 'account no.', 'acc no', 'account_number'];

function statementAccountNumber(rows, map) {
  /* A run of digits, tolerating the spaces and dashes a bank prints inside an
     account number. Length is judged AFTER stripping — a four-digit masked tail
     is a legitimate number and a regex counting raw characters would reject it
     while accepting "12 34". */
  const digitsOf = v => {
    const m = String(v == null ? '' : v).match(/\d[\d\s-]*\d/);
    return m ? m[0].replace(/\D/g, '') : '';
  };
  if (map && map.headerIdx >= 0 && rows[map.headerIdx]) {
    const low = rows[map.headerIdx].map(c => String(c || '').trim().toLowerCase());
    let i = -1;
    for (const n of ACCOUNT_COLS) { const k = low.indexOf(n); if (k !== -1) { i = k; break; } }
    if (i !== -1) {
      const seen = new Set();
      for (const r of rows.slice(map.dataStart)) {
        const d = digitsOf(r[i]);
        if (d.length >= 4) seen.add(d);
      }
      // Exactly one, or nothing: see the header note on files that disagree.
      if (seen.size === 1) return [...seen][0];
      if (seen.size > 1) return '';
    }
  }
  /* The preamble form. Same shape detectAccountLabel already reads for a
     different purpose — it maps the number to an account, this reports the
     number itself, and the two must not drift into different ideas of where a
     statement keeps its identity. */
  for (const r of (rows || []).slice(0, 10)) {
    const i = r.findIndex(c => /account\s*(number|no)/i.test(c || ''));
    if (i === -1) continue;
    const d = digitsOf(r[i + 1]) || digitsOf(r[i]);
    if (d.length >= 4) return d;
  }
  return '';
}

/* Do two account numbers describe the same account? true / false / null for
   "not enough to say".

   Lenient by design, in one direction only. The number in a vault's account
   file is hand-typed and is very often the masked tail a bank prints on a
   statement header ("…098"), so a shorter number matching the END of a longer
   one counts as agreement. Under four digits nothing is compared at all —
   "a match" on two digits would be worth less than the silence. */
function sameAccountNumber(a, b) {
  const x = String(a == null ? '' : a).replace(/\D/g, '');
  const y = String(b == null ? '' : b).replace(/\D/g, '');
  if (x.length < 4 || y.length < 4) return null;
  if (x === y) return true;
  const [long, short] = x.length >= y.length ? [x, y] : [y, x];
  return long.endsWith(short);
}

module.exports = {
  parseStatement, decodeStatement, parseStatementDate,
  counterpartyAccount, applyCounterparties, oppositeLeg, transferLegStanding, TRANSFER_LEG_DAYS, reconcileAmounts, reconcileFeesBesideAmount,
  balanceStepVerdicts, balanceReadings, isBalanceCarry, drCrOf,
  detectHeaderlessColumns, detectStatementColumns, hasAmountColumn,
  statementAccountNumber, sameAccountNumber,
};
