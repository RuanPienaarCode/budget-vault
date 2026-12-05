'use strict';
/* Delimited text, read and written.

   The generic layer under src/statement.js: this module knows about quoting,
   escaping and separators, and nothing about banks or transactions. Split that
   way because the two halves have opposite trust levels — parseCsv reads files
   THIS APP wrote (the categorisation rules), where the delimiter is known,
   while a foreign statement has to have its delimiter guessed. Conflating them
   is how a rule whose pattern contains a semicolon gets silently corrupted.

   Pure — no DOM, no obsidian import. */

function parseDelimited(text, delim) {
  const rows = []; let row = [], field = '', inQ = false;
  /* Whether everything in `field` so far is whitespace - what `field.trim() ===
     ''` used to answer, kept as a running flag. trim() copies the field, and it
     ran at EVERY quote met in an unquoted field, so a field holding n quotes
     cost O(n^2): 400 000 characters took 9.5 s on a parse that runs on the main
     thread over untrusted statement text (2026-10-14 audit, L4b-01). `\s` is
     the same character set trim() strips, so the answer is identical; the
     generated-text comparison in tests/csv-quote-scan-linear.test.cjs holds it
     to that. */
  let blank = true;
  const add = c => { field += c; if (blank && !/\s/.test(c)) blank = false; };
  /* An opening quote that never closes (the text ends while still inside it)
     is not a quoted field: it is a stray quote, e.g. `"BOBS BAR,-20.00`, and
     reading it as one merged every later line into one cell, which the import
     counted as a harmless no-money line (2026-12 audit, A1). `snap` remembers
     the state at the latest opening quote so the text can be re-read from
     there with that one quote taken as a literal character.

     The same stray quote can be CLOSED by a later quoted field instead,
     which the check above never sees because the text does not end inside a
     quote: `"BOBS BAR,-20.00` on one line and `"SHOP, A",-10.00` on the next
     read as one quoted cell holding the whole first line and the start of the
     second, and the two statement lines came back as one row that the import
     counted as one unreadable line where two were lost (2026-12 audit, A1
     follow-up). What gives it away is the quote that closes it: that is the
     OPENING quote of the next real quoted field, so the character after it is
     the field's text (`S` of SHOP), never a delimiter, a line break or the
     end. A properly closed quoted cell is always followed by one of those
     (spaces and tabs allowed in between, as some banks write `"x" ,`). So a
     quoted cell that crossed a line break (`spanNL`) and then closed into
     ordinary text is read again from its opening quote with that quote
     literal. A first attempt compared the row's width with rows[0] instead,
     and split a correctly wrapped description in any file with a title line
     above its header (the acceptance gate caught it): the header is not
     always row 0, so width is no witness. */
  let snap = null, spanNL = false;
  let i = 0;
  /* Is the quote at text[q] a proper close: followed (after spaces or tabs)
     by the delimiter, a line break, or the end of the text? */
  const closesCleanly = q => {
    let j = q + 1;
    while (text[j] === ' ' || text[j] === '\t') j++;
    return j >= text.length || text[j] === delim || text[j] === '\n' || text[j] === '\r';
  };
  const rewind = s => {
    rows.length = s.rowsLen; row = s.row; field = s.field; blank = s.blank;
    inQ = false; add('"'); i = s.i + 1; snap = null; spanNL = false;
  };
  outer: for (;;) {
  for (; i < text.length; i++) {
    const ch = text[i];
    if (inQ) {
      if (ch === '"') {
        if (text[i + 1] === '"') { add('"'); i++; }
        else if (spanNL && !closesCleanly(i)) { rewind(snap); continue outer; }
        else inQ = false;
      } else {
        if (ch === '\n' || ch === '\r') spanNL = true;
        add(ch);
      }
    } else if (ch === '"' && blank) {
      /* ISSUE 51. A quote opens a quoted field only at the START of one.

         This read `else if (ch === '"')` — a quote ANYWHERE entered quoting
         mode, so in an otherwise unquoted export every delimiter and newline
         after it was absorbed into that field until the next quote. RFC 4180
         only opens a quoted field on the first character of the field, and
         every lenient reader treats a mid-field quote as a literal.

         Measured on a twelve-row statement carrying two ordinary South
         African merchant names, `BUILDERS 15" HOSE` and `CASHBUILD 24" PIPE`:
         thirteen lines parsed to SIX rows, seven transactions swallowed into
         one merged field dated 2026-01-04. And because that merged row still
         carried a date, a description and an amount, views/import.js's skip
         counter reported "0 unparseable" — the loss was a hole in the middle
         of an import that looked entirely normal. An inch mark is not an edge
         case in hardware, tyres, plumbing or screens.

         `field.trim() === ''` rather than `field === ''` on purpose: a bank
         that writes `Date, "Description"` puts a space between the delimiter
         and the quote, and that file has always been read as quoted. Keeping
         the accumulated whitespace in `field` preserves what this function
         already returned for it. */
      inQ = true; spanNL = false;
      snap = { i, rowsLen: rows.length, row: row.slice(), field, blank };
    }
    else if (ch === delim) { row.push(field); field = ''; blank = true; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(field);
      field = ''; blank = true;
      if (row.length > 1 || row[0] !== '') rows.push(row);
      row = [];
    } else add(ch);
  }
  if (inQ && snap) { rewind(snap); continue; }
  break;
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row); }
  return rows;
}
/* Comma-delimited, always. This is the app's OWN files — Data/Categorisation
   Rules.csv, written by csvCell — where the delimiter is known and sniffing it
   would be a way to corrupt a rule whose pattern happens to contain a
   semicolon. Foreign statements go through parseStatement instead. Each cell
   it returns still carries csvCell's formula guard; uncsvCell below takes it
   off. */
const parseCsv = text => parseDelimited(text, ',');

/* Which character separates the fields of a statement we did not write?
   Comma is the SA/US/UK default, but a bank exporting for a comma-decimal
   locale writes semicolons ("1.234,56;GROCER;01/02/2026"), and "export to
   text" paths hand out tabs. Guessing wrong doesn't fail loudly — it yields
   one giant field per row, which reaches detectStatementColumns as an
   unrecognisable file and sends the user to the manual mapper with nothing
   useful to map.

   Scored by how many delimiters land inside a CONSISTENT block of rows, not
   by raw frequency: on a semicolon file the commas are decimal separators and
   are genuinely numerous, but they produce a ragged field count while the
   semicolons produce a square one. `agree * (mode - 1)` is the number of
   separators participating in that square block, which reads both signals as
   one number. Comma is tested first and ties are kept, so an ordinary CSV can
   never be talked out of being an ordinary CSV. */
const DELIMS = [',', ';', '\t', '|'];
function sniffDelimiter(text) {
  let sample = text.slice(0, 65536);
  /* A sample cut mid-line would end on a short row and spoil the squareness
     test below, so a truncated sample is trimmed back to its last newline. */
  if (text.length > sample.length) {
    const cut = Math.max(sample.lastIndexOf('\n'), sample.lastIndexOf('\r'));
    if (cut > 0) sample = sample.slice(0, cut);
  }
  /* Title lines above the table ("Account 123", a blank line) hold no
     delimiter at all. They are a preamble, not rows, and left in they break the
     square test below for every candidate (review of 1.64.0). The last line is
     always kept, so a one-column file still has something to score. */
  const lines = sample.split(/\r\n|\n|\r/);
  let lead = 0;
  while (lead < lines.length - 1 && !/[,;\t|]/.test(lines[lead])) lead++;
  if (lead) sample = lines.slice(lead).join('\n');
  let best = ',', bestScore = 0;
  /* First choice: a delimiter that gives EVERY line, header included, the same
     field count above one. On a semicolon file whose descriptions hold
     commas ("SHOP, A, B;-10,50") the commas can outscore the semicolons by
     raw count, but only the real delimiter squares the header as well
     (2026-12 audit, A2). Among square candidates the higher score wins, and
     comma still wins ties. */
  let squareBest = null, squareScore = 0;
  for (const d of DELIMS) {
    const lens = parseDelimited(sample, d).map(r => r.length);
    const counts = lens.filter(n => n > 1);
    if (!counts.length) continue;
    if (counts.length === lens.length && counts.every(n => n === counts[0])) {
      const sq = counts.length * (counts[0] - 1);
      if (sq > squareScore) { squareScore = sq; squareBest = d; }
    }
    // Modal field count, and how many rows agree with it.
    const freq = new Map();
    for (const n of counts) freq.set(n, (freq.get(n) || 0) + 1);
    let mode = 0, agree = 0;
    for (const [n, c] of freq) if (c > agree) { mode = n; agree = c; }
    const score = agree * (mode - 1);
    if (score > bestScore) { bestScore = score; best = d; }
  }
  return squareBest || best;
}

/* C0 control characters, except tab, LF and CR (those three are legal inside
   a quoted cell and can be real text). A NUL in a bank description reached
   both export CSVs and python's csv module refused the whole file with "line
   contains NUL" (2026-10-07 audit, L4A-11). The XLSX writer already dropped
   these and the PDF writer already stripped them, so the CSVs were the only
   files that kept them. Exported because rules.js folds the same characters
   out of what it matches, for the reason given at its ruleText(). */
const CONTROLS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g;
const stripControls = s => String(s ?? '').replace(CONTROLS, '');

/* Does a cell need the formula guard? A cell is a live formula in Excel and
   LibreOffice when it starts with = + - @, or with a tab or CR. The guard
   used to check the first character only, which let two shapes through
   (2026-10-07 audit, CSV-VARIANTS):
     ` =1+1`   leading whitespace (a space, a no-break space, an ideographic
               space), which a reader that trims before it parses removes
     `＝1+1`   the full-width signs ＝ ＋ － ＠, for a reader that folds
               full-width input to ASCII
   The audit printed the bytes and did not run a spreadsheet, so which
   readers actually evaluate these is unconfirmed. Guarding them costs one
   apostrophe on a cell that starts that way, and no real description in the
   audited vault did. So the guard checks the first character that is not
   whitespace, and the full-width signs with the ASCII ones.

   Leading apostrophes are skipped before the test. That keeps the guard
   reversible: a cell that already starts with `'` and then a formula sign
   gets a second apostrophe, so uncsvCell can always remove exactly the one
   csvCell added and never one that was part of the text. */
const FORMULA_START = /^(?:[\t\r]|\s*[=+\-@＝＋－＠])/;
const needsGuard = s => FORMULA_START.test(s.replace(/^'+/, ''));

/* Quote a value for a CSV cell. Beyond the usual quote/comma/newline rules,
   a cell that would start a live formula (needsGuard above) gets an
   apostrophe in front so it stays inert. The categorisation rules file is
   written from bank statement descriptions — which anyone who can send the
   user a payment reference gets to influence — and it is explicitly a file
   the user opens in a spreadsheet.

   A cell holding a ; or a tab is quoted as well as one holding a comma. A
   reader in a semicolon locale, or one that splits on tabs, would otherwise
   cut `x;=1+1` into a second cell starting with `=`. Quoted, any of them
   keeps it whole, and parseCsv reads it back the same. Control characters go
   first, so a NUL cannot hide a formula sign from the guard and then drop
   out.

   Numbers never come through here: exporter.js amountCell and
   budget-export.js num() write amounts raw, because a guarded "-250.50" is
   text and every SUM over the column skips it. */
function csvCell(v) {
  let s = stripControls(v);
  if (needsGuard(s)) s = `'${s}`;
  return /["',;\t\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/* The reader's half of csvCell's formula guard. Strip ONE leading apostrophe
   when what follows is a cell the guard would have guarded, and nothing
   else. A spreadsheet treats that apostrophe as a text marker and hides it,
   so this is the same reading, not a new rule.

   It used to have no reader half at all (2026-10-07 audit, L3-06). The rules
   file is the one CSV this app writes AND reads, so a rule learned from
   `@PARKING …` went to disk as `'@PARKING …`, came back from parseCsv with
   the apostrophe, and never matched its own merchant again. The next import
   then learned the description afresh and appended another dead copy, one
   per import. An apostrophe that guards nothing (`'tis`, `O'Brien`) is text
   and is left alone. */
function uncsvCell(s) {
  const v = String(s ?? '');
  return v[0] === "'" && needsGuard(v.slice(1)) ? v.slice(1) : v;
}

module.exports = { parseDelimited, parseCsv, sniffDelimiter, csvCell, uncsvCell, stripControls };
