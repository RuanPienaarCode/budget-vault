'use strict';
/* Reading a money value that a HUMAN or a BANK wrote.

   Every amount in this app arrives as text somebody else formatted — a bank's
   CSV export, a hand-edited markdown cell, a value typed into a modal — and the
   formats genuinely differ: SA and EU write "1 234,56", the US and UK write
   "1,234.56", and a bank may add a currency symbol, parentheses or a Cr/Dr
   marker. Bare parseFloat reads "1,234.56" as 1 and "R150.00" as 0, which is
   the worst possible failure here: not an error, a plausible wrong number.

   So there is exactly one reader, and everything goes through it. Four private
   near-copies of this logic had grown across the views, the loader and the
   onboarding wizard, and they disagreed on the grouped-thousands case.

   Pure — no DOM, no obsidian import. */

/* ---- the shapes normalizeAmount accepts, kept beside it so the reasons stay with them ---- */
const COMMA_GROUPED = /^\d{1,3}(,\d{3})+(\.\d+)?$/;
const LAKH_GROUPED = /^\d{1,2}(,\d{2})*,\d{3}(\.\d+)?$/;
const TAIL_UNIT = /(?:\p{Sc}|\p{L}{2,4}|[^\x00-\x7F])$/u;

/* ISO 4217 codes in use, plus the short non-ISO markers a statement really
   prints after a figure. Used ONLY to decide whether letters stuck straight to
   a number are a currency ("50CHF", "100kr") or a typo ("2OO"); a code
   separated from the number by a space does not need to be listed. A currency
   missing from this list still reads when it is written with a space, which is
   how a bank writes a code. */
const UNIT_WORDS = new Set((
  'AED AFN ALL AMD ANG AOA ARS AUD AWG AZN BAM BBD BDT BGN BHD BIF BMD BND BOB BRL BSD BTN BWP BYN BZD CAD CDF CHF CLP CNY ' +
  'COP CRC CUP CVE CZK DJF DKK DOP DZD EGP ERN ETB EUR FJD FKP GBP GEL GHS GIP GMD GNF GTQ GYD HKD HNL HTG HUF IDR ILS INR ' +
  'IQD IRR ISK JMD JOD JPY KES KGS KHR KMF KPW KRW KWD KYD KZT LAK LBP LKR LRD LSL LYD MAD MDL MGA MKD MMK MNT MOP MRU MUR ' +
  'MVR MWK MXN MYR MZN NAD NGN NIO NOK NPR NZD OMR PAB PEN PGK PHP PKR PLN PYG QAR RON RSD RUB RWF SAR SBD SCR SDG SEK SGD ' +
  'SHP SLE SOS SRD SSP STN SVC SYP SZL THB TJS TMT TND TOP TRY TTD TWD TZS UAH UGX USD UYU UZS VES VND VUV WST XAF XCD XOF ' +
  'XPF YER ZAR ZMW ZWL KR KC RM FT ZL LEI RP RS SFR FR DH'
).toLowerCase().split(' '));
function isGluedUnit(u) {
  if (/^\p{Sc}$/u.test(u)) return true;          // a currency sign
  if (/[^\x00-\x7F]/.test(u)) return true;       // "zł", "Kč", "円" - no ASCII shorthand competes for these
  return UNIT_WORDS.has(u.toLowerCase());
}

/* Parse a statement amount cell to a Number, or null if empty/unparseable.
   Tolerates the spread of bank export styles: "R 1 234.56", "$1,234.56",
   decimal-comma "1 234,56" / "1.234,56", parenthesised negatives "(123.45)",
   trailing minus "123.45-", and Cr/Dr markers (Cr → credit/positive,
   Dr → debit/negative). Zero is a valid return — callers decide to skip it. */
/* ---- what the SEPARATORS mean, decided per FILE rather than per cell ----

   "1.500.000" cannot be a decimal — no money has two decimal points — so a
   cell like that reads as grouped thousands without needing to know anything
   about the reader. "250.000" is genuinely ambiguous on its own, and
   normalizeAmount leaves it alone for exactly that reason.

   The trouble is that a real statement contains both. An Indonesian export
   reading

     Rp -1.500.000      -> -1500000   (unambiguous, two groups)
     Rp    -250.000     ->     -250   (ambiguous, one group)

   parsed its own rows by two different rules and put -250 next to -1500000,
   which is this codebase's recurring bug shape arriving inside a single
   column. And it is the worst kind: a plausible number, off by a thousand,
   with nothing on screen to suggest anything happened.

   So the convention is inferred ONCE from the whole column and then applied
   to every cell in it. Evidence is only ever taken from the unambiguous
   forms — two-or-more dot groups, or a decimal comma — so a file that offers
   no evidence gets no guess and every cell parses exactly as it does today.
   A file offering evidence BOTH ways gets no guess either: that is a column
   this function has no business resolving on its own.

   Returns 'dot' (1.500.000 / 1.234,56), 'comma' (1,500,000 / 1,234.56), or
   null for "no evidence — do not assume". */
function inferGrouping(cells) {
  let dot = 0, comma = 0;
  for (const raw of cells || []) {
    const c = String(raw == null ? '' : raw).replace(/[\s\u00A0\u202F']/g, '');
    // Two or more dot groups, or a decimal comma: dot groups the thousands.
    if (/\d{1,3}(\.\d{3}){2,}(?!\d)/.test(c) || /\d(\.\d{3})*,\d{1,2}(?!\d)/.test(c)) dot++;
    // Two or more comma groups, or a decimal point: commas group the thousands.
    if (/\d{1,3}(,\d{3}){2,}(?!\d)/.test(c) || /\d(,\d{3})*\.\d{1,2}(?!\d)/.test(c)) comma++;
  }
  if (dot && !comma) return 'dot';
  if (comma && !dot) return 'comma';
  return null;
}

/* `opts.grouping` is inferGrouping()'s verdict for the column this cell came
   from. Optional at every call site: without it this function behaves exactly
   as it always has, which is what keeps the loader, the modals and the
   onboarding wizard — none of which have a column to infer from — unchanged. */
function normalizeAmount(raw, opts) {
  let s = (raw ?? '').toString().trim();
  if (!s) return null;
  let neg = false;
  if (/^\(.*\)$/.test(s)) { neg = true; s = s.slice(1, -1).trim(); }
  // A Dr/Cr marker can lead ("DR 100.00") or trail ("100.00 Dr") — both are
  // routine across statement exports, and only the trailing form used to be
  // read. Checked before the trailing form so a marker on ONE side of a bare
  // cell is consumed exactly once, from whichever side it's actually on.
  /* A trailing marker is a WORD (2026-11-03 math audit). Unbounded, it read
     the "DR" in a trailing "IDR" as debit and left "1.500.000 I", which parsed
     as nothing. DB is the debit marker some banks print where others print DR;
     read as a two-letter currency instead, "1,500,000.00 DB" came back
     POSITIVE. The letter test is done by hand, not with a lookbehind, which
     iOS WebKit before 16.4 cannot parse at all. The LEADING marker stays as it
     was: "DrR100", a marker glued to the rand sign, must still read -100. */
  /* A lone leading D or C is no marker this module reads ("250.00 D" is
     already refused, and Dr/Cr are the markers). The generic currency strip
     took it as a code and returned +250 for both. Refused for the same reason.
     Tested on the cell as written, before the Dr/Cr strip, so "CRC 1 000"
     (colón) is not cut to "C 1 000" and refused. */
  if (/^[dc][\s\u00A0]*[\d.,]/i.test(s)) return null;
  /* A leading Db is the debit marker too, as the trailing one is: read as a
     two-letter currency, "Db 5" came back POSITIVE (review of 1.64.0). Not when
     a letter follows ("DBX"), which is a word, not a marker; Dr keeps its old
     reach so "DrR100" still reads -100. */
  const leadMarker = s.match(/^(cr|dr|db(?![a-z]))\.?\s*/i);
  if (leadMarker) { if (leadMarker[1].toLowerCase() !== 'cr') neg = true; s = s.slice(leadMarker[0].length).trim(); }
  const marker = s.match(/(cr|dr|db)\.?\s*$/i);
  if (marker && !/[a-z]/i.test(s.charAt(marker.index - 1))) {
    if (marker[1].toLowerCase() !== 'cr') neg = true;
    s = s.slice(0, marker.index).trim();
  }
  if (s.endsWith('-')) { neg = true; s = s.slice(0, -1).trim(); }
  /* A trailing dash of any other kind (U+2010-2015 hyphens and dashes, U+2212
     minus, U+FE63, U+FF0D) is a negative sign this function does not read. The
     unit strip below took it for a unit and returned the figure POSITIVE
     ("250.00\u2212" read +250), so it is refused (2026-12 audit, A3). */
  if (/[\u2010-\u2015\u2212\uFE63\uFF0D]$/.test(s)) return null;
  /* Sign, symbol, sign - because banks write it both ways round. "-R100" puts
     the minus outside the symbol and "R-100" puts it inside, and a single pass
     can only catch one of them: stripping the sign first leaves "R-100" as
     "-100" AFTER the symbol goes, which fails the final numeric test and comes
     back as null - which parseNum then serves to every total as ZERO. A missing
     sign is a wrong number; a missing amount is a wrong number wearing an empty
     cell.

     The second pass runs ONLY where a symbol was actually removed, and that
     condition is the whole guard. Run unconditionally it also accepts "--100"
     and "+-100" as -100, because each pass sees a fresh leading sign - turning
     junk into a confident number, which is the one thing this file exists to
     refuse. A doubled sign is not a format any bank writes; it is a damaged
     cell, and null is the honest answer. */
  // ASCII hyphen-minus is not the only minus a real cell carries: U+2212 MINUS
  // SIGN is what copy-pasting a PDF bank statement or a formatted online-
  // banking page actually yields, and U+FF0D FULLWIDTH HYPHEN-MINUS shows up
  // from CJK-locale exports. Both were silently falling through to null here,
  // which parseNum then serves to every total as a plausible zero.
  const sign = () => {
    if (/^[-−－]/.test(s)) { neg = true; s = s.slice(1).trim(); return true; }
    if (s.startsWith('+')) { s = s.slice(1).trim(); return true; }
    return false;
  };
  sign();
  /* ---- the currency marker, whichever end of the cell it is on ----

     Not an allowlist. An allowlist was the first fix (issue #28: the
     reporter's "Rp 1.500.000" came back null, so an Indonesian statement
     imported ZERO rows and reported them all as "skipped"), and an
     allowlist's failure mode is the same silent nothing for the next
     currency nobody thought of. So the rule is structural instead: a money
     cell is a number with an optional UNIT attached, and the unit is either
     a currency symbol or a short alphabetic code.

     \p{Sc} is the Unicode currency-symbol category — every currency sign
     there is, present and future, rather than the fourteen somebody
     remembered. Safe on this plugin's real floor: property escapes have
     worked in WebKit since Safari 11.1, and src/controller.js already ships
     \p{L}. LOOKBEHIND is the construct that is fatal before iOS 16.4 (a
     parse-time SyntaxError that kills the whole bundle) and there is none
     here — see tests/bundle-smoke.test.cjs, which scans for it.

     Generous stripping is safe because the numeric gate at the bottom of
     this function is strict: anything left that is not a number still comes
     back null. "N/A" loses its "N" and fails on "/A"; "three thousand" loses
     "three" and fails on the rest.

     \p{L}, not [A-Za-z]: "zł", "Kč" and "лв" are currency markers whose
     letters are not ASCII, and an ASCII-only class read all three as junk and
     returned null — the same silent nothing, one alphabet over. It also picks
     up "1,200円" for free.

     The trailing form requires TWO letters if they are ASCII. Nobody writes
     an amount as "100m" in a statement column, but if a vault does, a single
     trailing ASCII letter is left alone rather than silently turning 100m
     into 100 — that cell comes back null, which is the honest answer to
     something this function cannot read. A single NON-ASCII trailing
     character has no such ambiguity: "1,200円" and "1,200元" are how those
     statements write it, and no shorthand competes for the position.

     Both strips are guarded on the result still containing a digit, which is
     what makes a generous rule safe: "three thousand" loses four letters to
     the leading strip, the remainder has no digit, and the original string is
     put back to fail the numeric gate as it always did. */
  /* Leading: a symbol and/or a code of at most four letters, optionally glued
     to the number ("R150", "Rp 1.500", "US$1,200"). The LOOKAHEAD is what
     makes a generous rule safe — the marker is only removed when a number
     actually follows it. Without it, "about 15 000" lost "abo" to the letter
     run and came back as 15000: prose read as a confident figure, which is
     the precise failure this whole module exists to refuse. Lookahead, not
     lookbehind: the latter is a parse-time SyntaxError before iOS 16.4 that
     would kill the entire bundle (tests/bundle-smoke.test.cjs scans for it).

     The lookahead admits a SIGN as well as a digit, because "R-100" puts the
     minus inside the symbol and is a form banks really write — the sign()
     pass below picks it up once the symbol is gone. */
  const bare = s.replace(
    /^(?:\p{Sc}|\p{L}){1,4}\$?[\s\u00A0]*(?=[\d.,+\-\u2212\uFF0D])/u, '');
  if (bare !== s) { s = bare; sign(); }
  /* Trailing: "1234.56 ZAR", "1 234,56 €", "50CHF", "1,200円". No lookbehind
     available, so the guard is explicit instead: only strip when what remains
     still ENDS in a digit, which "15 000 about" would not survive either.

     Two changes from the 2026-10-14 audit, both about a unit that was not one.

     (1) GLUED letters are a unit only when they are known to be one. The strip
     took any 2-4 letters after the number, so "1 5OO" (the letter O typed for
     zero) lost its "OO" and read as 15, and "2OO" as 2: `readable: true`, a
     plausible wrong number, which is the one outcome this module exists to
     refuse (L8-01). A code SEPARATED from the number by a space is still read
     as a unit - nobody types "2 OO" - and so is a glued symbol, a glued
     non-ASCII marker ("zł", "Kč", "円") or a glued known code ("50CHF").

     (2) The unit is found from the END of the string and the whitespace before
     it trimmed afterwards. The pattern used to START with an unbounded
     whitespace run and was tried from every position, so a run of n spaces
     cost O(n^2) - 80 000 spaces took 6.4 s, reached from
     detectHeaderlessColumns on every non-date cell (L4b-02). Anchored on the
     unit alone it fails in constant time at each start. */
  const unit = TAIL_UNIT.exec(s);
  if (unit) {
    const before = s.slice(0, unit.index);
    const spaced = /[\s\u00A0]$/.test(before);
    const head = before.trim();
    if (/\d$/.test(head) && (spaced || isGluedUnit(unit[0]))) s = head;
  }
  s = s.replace(/[\s\u00A0\u202F']/g, '');
  /* A trailing percent is a unit suffix, exactly like the currency prefix
     stripped above, and it is dropped for the same reason. Debts.md's `Rate`
     column reads through this function under a header literally named "Rate",
     next to prose describing it as "the annual interest rate as a percentage"
     \u2014 so "18.5%" is the obvious hand-edit. Without this it failed the decimal
     test below, came back null, and was served as a rate of ZERO: no interest
     on the Debts page, no interest in the score, and full marks for the debt
     pillar on a quarter-million rand of debt. */
  s = s.replace(/%$/, '');
  if (/^\d+(\.\d{3})*,\d{1,2}$/.test(s)) s = s.replace(/\./g, '').replace(',', '.');  // decimal comma
  /* Dot-grouped thousands with NO decimal part at all — "1.500.000", the way
     Indonesia, Germany, Brazil and much of Europe write it. Two or more groups
     is required, and that requirement is the whole reason this is safe to do
     without knowing the reader's locale: "1.500" on its own is genuinely
     ambiguous (one and a half, or one thousand five hundred?) and is left
     exactly as it always parsed, but "1.500.000" cannot be a decimal — no
     money has two decimal points. Guessing at the ambiguous case is how a
     confident wrong number gets printed, which this file refuses; declining
     to read the UNambiguous one was simply a gap. */
  else if (/^\d{1,3}(\.\d{3}){2,}$/.test(s)) s = s.replace(/\./g, '');
  /* The single-group case, resolved only where the FILE said which convention
     it uses — see inferGrouping above. This is what stops "250.000" reading
     as 250 in a column whose other rows are plainly dot-grouped. */
  else if (opts && opts.grouping === 'dot' && /^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  /* A comma is a thousands separator only where it sits in a thousands
     position. It used to be stripped wherever it was, so "7,000,00" (a typed
     7,000.00 with the point slipped to a comma) read as 700 000 and "1,234,56"
     as 123 456, both `readable: true` (L8-01). Three-digit groups cover the
     US/UK style; the Indian lakh style groups the last three and then pairs
     ("5,00,000"). Anything else with a comma - a stray group size, a leading
     comma - is not a number this function can vouch for, so it is refused and
     the caller shows the cell's own text. The decimal-comma branch above has
     already taken "1 234,56" and "12,5", so this is only reached by cells
     whose commas are claimed to be thousands. */
  else if (s.includes(',')) {
    if (!COMMA_GROUPED.test(s) && !LAKH_GROUPED.test(s)) return null;
    s = s.replace(/,/g, '');
  }
  // A bare ".50" is a real cell (some exports drop the leading zero), and it
  // must parse rather than fall to null and be served as zero by parseNum.
  if (!/^(?:\d+(?:\.\d+)?|\.\d+)$/.test(s)) return null;
  const n = Number(s);
  /* 400 digits is a string the gate above accepts and a number JS cannot hold:
     Number() gives Infinity, which import then wrote into a month file as the
     word "Infinity" and the loader read back as 0 (L4b-04). */
  if (!Number.isFinite(n)) return null;
  return neg ? -n : n;
}

/* ---- a column that marks only its credits ----

   normalizeAmount reads a marker per VALUE: "500.00 Cr" is +500 and "100 Dr" is
   -100. A statement whose Amount column marks money IN with "Cr" and leaves
   money out bare ("500.00 Cr", "1,234.56") therefore reads both as positive,
   and negating the whole column cannot separate them. One cell cannot know
   which kind of column it sits in, so the decision is the COLUMN's, taken from
   the raw cells (2026-11-17 audit, M2; plausible only - no supported bank is
   known to export this way, so every case that is not exactly this one must
   read as it always did).

   amountMark says what ONE cell states about its own sign, from the same
   markers normalizeAmount reads, and is deliberately wary: anything that might
   be a sign it did not fully understand is not 'plain'.
     null        empty cell
     'plain'     a bare number, no sign and no marker
     'credit'    a Cr marker, leading or trailing
     'debit'     Dr / DB, a minus (leading, trailing, or inside a symbol), or brackets
     'positive'  an explicit plus
     'unsure'    "CRC 1 000" - letters glued to a leading "Cr" that are more likely
                 a currency code than a marker
   No lookbehind (iOS WebKit before 16.4 cannot parse it): the letter before a
   trailing marker is tested by hand, as normalizeAmount does. */
function amountMark(raw) {
  let s = (raw ?? '').toString().trim();
  if (!s) return null;
  if (/^\(.*\)$/.test(s)) return 'debit';
  let mark = null;
  const lead = s.match(/^(cr|dr)\.?\s*/i);
  if (lead) {
    if (lead[1].toLowerCase() === 'dr') return 'debit';
    if (lead[0] === lead[1] && /^[a-z]/i.test(s.slice(lead[0].length))) return 'unsure';
    mark = 'credit';
    s = s.slice(lead[0].length).trim();
  }
  const tail = s.match(/(cr|dr|db)\.?\s*$/i);
  if (tail && !/[a-z]/i.test(s.charAt(tail.index - 1))) {
    if (tail[1].toLowerCase() !== 'cr') return 'debit';
    mark = 'credit';
    s = s.slice(0, tail.index).trim();
  }
  if (/[-−－]/.test(s)) return 'debit';
  if (s.startsWith('+')) return 'positive';
  return mark || 'plain';
}

/* True when this column marks its credits and nothing else: at least one
   NON-ZERO value carries a Cr marker and no cell at all - zero or unreadable
   included - carries a debit marker, a minus, brackets, a plus or anything
   amountMark is unsure of. Then, and only then, a bare non-zero value is money
   out. Every other column - no markers, a Dr anywhere, a minus anywhere - is
   not this shape, and nothing about it changes. */
function creditMarkedColumn(cells, opts) {
  let credit = false;
  for (const raw of cells || []) {
    const m = amountMark(raw);
    if (m === null || m === 'plain') continue;
    if (m !== 'credit') return false;
    const v = normalizeAmount(raw, opts);
    if (v != null && v !== 0) credit = true;
  }
  return credit;
}

/* One amount column, read cell by cell the way normalizeAmount reads it, with
   the credit-marked rule above applied on top. `plain` is the per-cell reading
   with no rule, kept so a caller that cannot prove the rule from a balance
   column can fall back to exactly what it always had; `applied` says whether
   the column was one that the rule changed anything in. */
function readAmountColumn(cells, opts) {
  const list = cells || [];
  const plain = list.map(raw => normalizeAmount(raw, opts));
  if (!creditMarkedColumn(list, opts)) return { values: plain, plain, applied: false };
  const values = plain.map((v, i) => (v != null && v > 0 && amountMark(list[i]) !== 'credit' ? -v : v));
  return { values, plain, applied: true };
}

/* Strict numeric-cell parse. Returns { ok, value, raw, readable }. `ok` is true
   only for a plain decimal (the app's on-disk format); anything else (e.g.
   "1 234,56", "R100") is preserved verbatim in `raw` so a serializer can write
   it back unchanged instead of silently coercing it to a wrong number.

   The fallback `value` still has to be the reader's best guess, because it
   feeds every total and KPI — but it must not be a *plausible wrong number*.
   Bare parseFloat reads "1,234.56" as 1 and "R150.00" as 0, which shows up as
   a quietly wrong balance rather than an obvious error. normalizeAmount knows
   both separator conventions and every statement flavour, so use it.

   `readable` is the THIRD question, and it is not `ok`. `ok` asks "is this
   already in the canonical on-disk form"; `readable` asks "did a number come
   out of this cell at all". "1 234,56" answers no to the first and yes to the
   second — it is read correctly as 1234.56 and rewritten canonically, which is
   the byte behaviour tests/golden-tables.test.cjs pins. "12 000 R" and
   "prime + 2" answer no to both: normalizeAmount refuses them and the 0 in
   `value` is FABRICATED, not measured.

   Callers needed that separation and could not derive it — `value: 0` looks
   identical whether the file said "0.00" or something nobody can read — so
   table-schema.js's money() reader used to write its fabricated 0 back over
   the reader's own text on the next save. The distinction lives here, beside
   the parse that makes it, rather than as a second normalizeAmount call at
   each call site that would be free to drift from this one. */
function parseNum(s) {
  const t = (s ?? '').toString().trim();
  /* Finite only: a 400-digit plain decimal passes the shape test and parses to
     Infinity, which is not a canonical on-disk figure but a cell nobody can
     read back (L4b-04). It falls through to normalizeAmount, which says null. */
  if (/^-?\d+(\.\d+)?$/.test(t) && Number.isFinite(parseFloat(t))) return { ok: true, value: parseFloat(t), readable: true };
  const n = normalizeAmount(t);
  return { ok: false, value: n ?? 0, raw: t, readable: n != null };
}

/* ONE ROUNDING, for every rendering and every suggestion. Half a cent rounds AWAY FROM ZERO, on
   the DECIMAL value of the figure.

   The three renderings of one model used to round three ways: the workbook
   with Math.round(v * 100) / 100, the CSV with toFixed(2), the PDF through
   formatAmount (toFixed too). An Average over two periods lands on half a
   cent whenever the total is an odd number of cents, and there they split —
   R0,03 over two months printed 0.01 in the CSV and the PDF and 0.02 in the
   workbook; 21.7% of two-period cent totals disagreed, and on the first real
   vault checked one category's This-tax-year Average differed by R0,01
   between files written by the same click (2026-10-07 audit, L4A-04). Both
   old rules were also wrong on their own terms: 0.015, 2.675 and 1.005 are
   stored a hair BELOW their half, so toFixed printed 0.01, 2.67 and 1.00, and
   Math.round(1.005 * 100) is 100.

   The owner's ruling: half-up on the decimal value, one helper all three
   share. The figure is first read at fifteen significant digits — the most a
   double carries faithfully, which is exactly what strips the binary
   residue (0.01499999999999999944 reads as 0.0150000000000000) — and then
   rounded in decimal by moving the point in the STRING ("…e2"), so no
   multiplication reintroduces the residue it just removed. Away from zero
   for negatives, because that is Excel's own ROUND and what "half-up" means
   for money; never -0. Non-finite values pass through: each rendering already
   says what it does with those, and this is not the place to change it.
   Values past 1e15 have no cents left to round in a double and come back as
   they went in. tests/export-one-average.test.cjs sweeps every cent total
   from -R5 to R5 over 2-12 periods against an integer-cents reference.

   FIFTEEN significant digits is thirteen in front of the point and two behind
   it, so from 1e13 the cents were already cut off before the rounding began —
   roundCents(12345678901234.567) printed …234.6 — while a double still
   resolves a cent up to about 4.5e13 (2026-12-05 audit). From 1e13 to 1e15
   the figure is therefore read at its shortest round-trip digits (String(a),
   up to seventeen), then rounded by the same decimal shift. That reading does
   keep binary residue, which is why it is not used below 1e13: down there
   0.1 * 26.75 must still read as 2.675 and round up, and there the residue
   sits seventeen digits out, well clear of any cent boundary a figure this
   size can have. tests/round-cents-large-values.test.cjs holds both sides of
   the boundary.

   Moved here from budget-export.js (Wave B, 15 Oct 2026): src/reslice.js had
   its own copy, aligned to this one by hand in Wave A, and src/report.js
   required the whole export module for this one function. reslice.js keeps the
   signed -0 it has always returned for a hair below zero at its own call site
   (tests/reslice.test.cjs holds it); everything else reads this. */
function roundCents(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return n;
  const a = Math.abs(n);
  if (a < 1e-6) return 0;
  if (a >= 1e15) return n;
  const digits = a < 1e13 ? a.toPrecision(15) : String(a);
  const r = Number(`${Math.round(Number(`${digits}e2`))}e-2`);
  return n < 0 && r !== 0 ? -r : r;
}

module.exports = { normalizeAmount, inferGrouping, parseNum, roundCents, amountMark, creditMarkedColumn, readAmountColumn };
