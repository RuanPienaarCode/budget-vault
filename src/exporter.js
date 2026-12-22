'use strict';
/* Export — turning what is on screen into a file another program can read.

   The vault already holds every transaction as plain markdown, so this is a
   RE-SHAPING, not a rescue. What it adds is a format spreadsheets open and one
   consolidated file instead of one per month per account, which is what an
   accountant, a tax return or a pivot table actually needs.

   Two formats, and no PDF engine. CSV is for spreadsheets. Markdown is for
   reading, and for Obsidian's own "Export to PDF" on desktop — which is why
   there is no bundled PDF library: main.js is 410KB and the smallest credible
   PDF engine is ~350KB, an 85% bundle increase to draw a table. That is the
   same trade the charting library was refused for in 1.4.0, and the answer is
   the same. Obsidian already renders markdown to PDF; the plugin does not need
   to learn how.

   Pure — no DOM, no obsidian import, no vault access — so tests/exporter.test
   drives it in bare node. Callers hand it rows and get strings back; writing
   them is views/transactions.js's job.

   AMOUNTS ARE RAW IN CSV AND FORMATTED IN MARKDOWN, deliberately. A spreadsheet
   needs -1234.56 to do arithmetic on; "R -1 234,56" imports as text and every
   SUM over the column silently returns zero. The markdown is for a person, so
   it carries the currency and the thousands separators the app uses on screen.

   EXCLUDED ROWS ARE EXPORTED, and carry a column saying so. The glossary is
   explicit that an excluded transaction is vetoed from income and spend totals,
   not hidden — dropping them here would make an export disagree with the app it
   came from, and the reader would have no way to see why.

   SPLIT PARENTS ARE EXPORTED TOO, for the same reason and one more: the parent
   stays on disk after a split precisely so a re-import can't re-add the bank's
   original line on top of its own parts (src/tx-role.js). Dropping it from the
   export would make the CSV a worse audit trail than the vault file it came
   from. What it needs is not removal but a label: a Split column, same shape
   as serializeTxFile already writes into the vault, so a parent (Split:
   "parent") reads differently from a transfer (Split: "" but Excluded: yes) —
   the one distinction `Excluded` alone can never make, because both mean
   "vetoed from totals" and only one of them means "described twice". */

/* csvCell is imported, not injected. It used to be handed in as a `cell`
   argument because it lived in util.js, which pulled in obsidian and would have
   stopped this module running in bare node; the util.js split left it in a pure
   src/csv.js, so the parameter was scaffolding for a constraint that no longer
   exists. `money` further down is still injected, for a real reason: it is the
   view's own locale-aware formatter, not a fixed escaping rule. */
const { csvCell, parseCsv } = require('./csv');
const { stamp, tally, LENSES } = require('./ledger');
/* splitRole only — this module reads it exactly the way serializeTxFile does
   (src/views/transactions.js's `roleOf`), never as a third hand-copy of
   `r.split === 'parent'`. See src/tx-role.js for why that string got its own
   module: `excluded` already carries a different, unrelated meaning
   (transfer, still real money) and cannot be reused to mean "phantom row,
   described elsewhere" too. */
const { splitRole } = require('./tx-role');
/* SCHEMAS.transactions is the ONE declaration of the transaction columns
   (docs/adr/0003-columns-are-declared-once.md) — append-only, guarded by a
   tripwire and a byte-golden gate over in src/table-schema.js, which this
   module does not touch. TX_HEAD reads that declaration instead of holding a
   fourth hand-written copy of the column order (the vault file, the loader
   and the byte-golden test are the other three): a column appended there
   used to reach the vault, the loader and the golden gate while silently
   never reaching either export, with nothing going red to say so. `Account`
   is spliced in at index 2 because it is a real column on screen but not one
   the schema models — a transaction's account is which file it lives in, not
   a cell in it. */
const { SCHEMAS } = require('./table-schema');
const { subcategoryOf } = require('./subcategories');
/* `Currency` is spliced in the same export-only way `Account` is, and
   immediately BEFORE Amount so the two are read together.

   Without it the exported file was uninterpretable. A euro row and a rand row
   both wrote a bare number into one Amount column, so a file could read

     2026-08-01,Salary,Cheque,Income,20000.00
     2026-08-05,Rent Berlin,Euro Savings,Housing,-900.00

   and SUM(Amount) returned 19100 — a figure in no currency that exists. The
   account name was the only trace, and it is a free-text household label that
   an outside reader, a spreadsheet or a future version of this app cannot
   resolve. This is the export rule this repo already wrote down for the
   Report, applied to the file that outlives the app that made it: a document
   must carry the caveats its on-screen twin prints beside the number, and
   here the caveat IS the number's unit.

   Not added to SCHEMAS.transactions: a row's currency is a property of the
   account whose folder it lives in, exactly as `Account` is, and ADR-0003's
   append-only tripwire is not something to trip for a column the vault file
   does not hold. */
const TX_CURRENCY_AT = 4;
const TX_HEAD = (() => {
  const h = SCHEMAS.transactions.columns.map(c => c.header);
  h.splice(2, 0, 'Account');
  h.splice(TX_CURRENCY_AT, 0, 'Currency');
  return h;
})();
const TX_ALIGN = (() => {
  const a = SCHEMAS.transactions.columns.map(c => c.align);
  a.splice(2, 0, 'left');
  a.splice(TX_CURRENCY_AT, 0, 'left');
  return a;
})();
/* Subcategory (ADR-0010 section 6, issue #187). Declared once, in
   SCHEMAS.transactions.byHeader beside `columns` and not in them (ADR-0010
   section 4), so this is a read of that declaration and not a fifth spelling of
   the header.

   It is NOT part of TX_HEAD, deliberately: the column exists only when the open
   book uses subcategories, and a book with none must export exactly the bytes it
   always has. Every writer below takes a flag for it, defaulting to off, so the
   callers that were never asked about it (the bulk-delete log, the Report's
   detail table, which draws through the row template) are unchanged.

   It goes LAST, after Split, for the reason every column of this file is
   appended and never inserted (CLAUDE.md, "Transaction columns are
   POSITIONAL"): no existing column moves, and a reader of a file written
   before it was there finds the same nine where they were. (The budget export's
   workbook is the one place it sits beside Category: that sheet is a different,
   named-column layout with no such history.) */
const SUB_COLUMN = SCHEMAS.transactions.byHeader[0];
const SUB_HEAD = SUB_COLUMN.header;
/* The cell: subcategories.js's reading of the row, so a row with no category has
   none here exactly as it has none in every figure (ADR-0010 section 1) and the
   text arrives trimmed. */
const subCell = r => subcategoryOf(r);
/* Same derivation as table-schema.js's own headerLines — dash count equals
   the header cell's width, a right-aligned column trades its last dash for
   the colon — kept as its own small copy rather than a call into that module
   because headerLines takes a `schema` (columns carry their own read/write),
   and TX_HEAD/TX_ALIGN describe a row shape table-schema.js was never asked
   to model (Account is on-screen, not a transaction-file column). */
function txHeaderLines(withSubcategory) {
  const head = withSubcategory ? [...TX_HEAD, SUB_HEAD] : TX_HEAD;
  const align = withSubcategory ? [...TX_ALIGN, SUB_COLUMN.align] : TX_ALIGN;
  const header = `| ${head.join(' | ')} |`;
  const sep = '|' + head.map((h, i) => {
    const width = h.length + 2;
    return align[i] === 'right' ? '-'.repeat(width - 1) + ':' : '-'.repeat(width);
  }).join('|') + '|';
  return [header, sep];
}
/* escMd is markdown.js's, not a local copy. This USED to be its own
   pipes-only escaper, and that was the bug: markdown.js's escMd also turns a
   real newline into `<br>`, because a wrapped Description/Note/Category cell
   is a normal thing for a hand-typed vault file to hold and unescMd turns it
   back into `\n` on load (src/load.js). A row that reaches this module with a
   raw `\n` inside a cell and gets only the pipe-escape is written as a SECOND
   line that doesn't start with `|` — which doesn't just mangle that row, it
   ends the markdown table, so every transaction after it renders as plain
   paragraph text instead of a row. See tests/exporter.test.cjs's "wrapped
   cell" case, proven against the same fixture value
   tests/vault-roundtrip.test.cjs uses ("multi<br>line" on disk, "multi\nline"
   in state). */
const { escMdText } = require('./markdown');
/* escMdText — the escape for text in a GENERATED note (markdown.js). The two
   Markdown files this module writes are generated notes Obsidian renders, and
   the text in them is the household's and the bank's: a Description is
   whatever the payer typed as the EFT reference. With escMd alone,
   `EFT ![x](https://attacker.example/p.png)` made Obsidian fetch that URL
   every time the exported note was opened, `![[Settings]]` transcluded a note,
   `#word` joined the tag index, and a category "Home <Garden>" lost "<Garden>"
   to the HTML parser (2026-10-07 audit, L4B-MD-INJECT). It is applied
   once, and an export is never parsed back, so nothing here or in a caller
   doubles it. The vault's own month files stay on escMd: theirs is a
   round-trip format (unescMd reads it back), so it stays an exact pair with
   unescMd. Since the 2026-12 audit that escMd also writes image embeds (`![`)
   and wikilinks (`[[`) inert — the vault's own notes no longer fetch or
   transclude what a payer typed. One cost of keeping the pair exact: escMd
   is no longer a no-op on escMdText's output for those two shapes, which is
   why nothing composes them. */

/* Where exports land. A folder of its own so an export is never mistaken for
   one of the vault's own data files, and so deleting the lot is one action. */
const EXPORT_DIR = 'Exports';

/* Characters a vault path cannot carry. Ranges are built from period names the
   user controls (a household could name a period anything), so this runs over
   every generated filename rather than trusting the caller. */
function safeName(s) {
  const cleaned = String(s ?? '').replace(/[\\/:*?"<>|#^[\]]/g, '-').replace(/\s+/g, ' ').trim();
  /* A name of nothing but dots is "." or ".." — a traversal, not a name, and
     the one input that survives the character filter above untouched because
     a dot is legal in a filename everywhere else. Caught here so the traversal
     never reaches a path at all; io.js refuses it a second time at the write,
     and neither ring is allowed to be the only one that works. */
  return /^\.+$/.test(cleaned) ? 'export' : (cleaned || 'export');
}

/* ------------------------------- CSV ---------------------------------- */

/* Amounts do NOT go through csvCell, and this is the whole reason this function
   exists.

   csvCell prefixes anything starting with = + - or @ with a quote, so a
   description cannot execute as a formula when the file is opened in Excel.
   Applied to an amount that rule is a bug: every negative number becomes
   "'-250.50", which imports as TEXT, and every SUM over the column silently
   returns zero. A column of correct-looking figures that will not add up is
   about the worst thing an export can produce, because nothing announces it.

   ALWAYS row.amount, NEVER row.amountRaw — deliberately, and this used to be
   the other way round. amountRaw is the loader's "I could not strictly parse
   this on-disk cell, keep the human's exact text for the SERIALIZER to write
   back unchanged" flag (src/load.js, src/amount.js) — right for the vault
   file, which must round-trip a hand-typed "1 234,56" byte for byte. A CSV
   export has no such duty and exactly one job for this column: a number a
   spreadsheet can add. Writing amountRaw here fails BOTH ends of that job —
   the value fails the bare-number test below, so csvCell quotes it, so Excel
   reads it as text and SUM silently treats the row as zero, while
   transactionsMarkdown (which always uses `amount`, the parser's numeric best
   guess, and is right to) counts the real figure. Two files written by one
   click that disagree, and nothing on either announces it. `amount` is that
   same numeric best guess — normalizeAmount already turned "1 234,56 CR" into
   1234.56 before amountRaw was ever set — so using it here is not a loss of
   precision, only a stop to re-deriving amountRaw's OWN reason for existing
   (round-tripping the vault file) as if it were also a reason to break the
   export's arithmetic. */
function amountCell(row) {
  return Number(row.amount || 0).toFixed(2);
}

/* `symbolFor` resolves a row's own currency symbol from its account, injected
   for the same reason `money` is: the mapping is a runtime lookup over
   S.accounts, which a pure module cannot do. Optional, and defaulted to an
   EMPTY cell rather than the household symbol: a pure module does not know
   the household's symbol, and inventing one ("R") would stamp a currency the
   vault never declared onto every row. A caller that passes nothing still
   produces a valid nine-column file — the column is present, blank — and
   both writers below default the same way so the CSV and the Markdown cannot
   disagree about a row's currency. */
/* One row's finished cells, in TX_HEAD order — the one place the CSV row shape
   is spelled, shared by the export and the bulk-delete log below. */
function txCsvCells(r, sym, withSubcategory) {
  const cells = [
    csvCell(r.date),
    csvCell(r.desc),
    csvCell(r.label),
    csvCell(r.cat || ''),
    csvCell(sym(r)),
    amountCell(r),
    csvCell(r.excluded ? 'yes' : ''),
    csvCell(r.note || ''),
    csvCell(splitRole(r.split)),
  ];
  if (withSubcategory) cells.push(csvCell(subCell(r)));
  return cells;
}

/* `opts.subcategory`: the open BOOK uses subcategories, so the file gains its
   Subcategory column, last. The caller says so (a book is more than the rows
   being exported: filtered to Fuel's category, no row of the export might carry
   one and the column should still be there, and the reverse); off, the bytes are
   what they have always been. */
function transactionsCsv(rows, symbolFor, opts) {
  const withSub = !!(opts && opts.subcategory);
  const head = withSub ? [...TX_HEAD, SUB_HEAD] : TX_HEAD;
  const sym = symbolFor || (() => '');
  const body = rows.map(r => txCsvCells(r, sym, withSub).join(','));
  return [head.map(csvCell).join(','), ...body].join('\n') + '\n';
}

/* The bulk-delete log (views/transactions.js, Data/Deleted transactions.csv):
   rows appended UNDER THE LOG'S OWN HEADER, mapped by column name.

   The log is the way back from a bulk delete — the vault trash cannot undo a
   row removed from a file — and it used to take today's column layout on
   trust: new rows in transactionsCsv's current order under whatever header
   the log already had. A log begun before the Currency column existed has
   eight columns, so from then on every Amount sat under "Currency", every
   Excluded under "Amount", and the importer, which reads a CSV by header name,
   would have brought the deleted rows back with the wrong figures (2026-10-07
   audit, L4a).

   So each value goes under its own name. A column the log does not have is
   appended at the END of its header — never inserted, so no column already
   there moves and every row written before keeps its meaning, reading blank in
   the new column. One log, rather than a second file started whenever the
   layout differs: the delete's dialog names one path, and that is where the
   way back has to be. A log already in today's layout is appended to byte for
   byte as it always was, unless a row being logged carries a subcategory: then
   Subcategory is the one column added, at the end, like any other. */
function appendTransactionsLog(existing, rows, symbolFor) {
  const sym = symbolFor || (() => '');
  /* Subcategory (ADR-0010; the log was left out of #187, which says so). It is
     the way back from a delete, and a row logged without its label comes back
     as plain "Car" with nothing to say Fuel was ever there. It is added only
     when a row being logged carries one, as the other columns were added when
     they were needed: a log that has never seen a subcategory keeps its header
     and its bytes. Read through subcategoryOf, so a stale cell on an
     uncategorised row is none here as it is in every figure. */
  const needSub = rows.some(r => subCell(r) !== '');
  if (!existing || !existing.trim()) return transactionsCsv(rows, sym, { subcategory: needSub });
  const cut = existing.indexOf('\n');
  const headLine = (cut < 0 ? existing : existing.slice(0, cut)).replace(/\r$/, '');
  const names = (parseCsv(headLine)[0] || []).map(n => String(n).trim());
  const same = !needSub && names.length === TX_HEAD.length && names.every((n, i) => n === TX_HEAD[i]);
  /* Cells are always built with the Subcategory cell last, and found by name
     below: a log that already has the column (this build's, or one the reader's
     own tool put anywhere in the header) takes the value under it whether or
     not THESE rows have one, and a log that does not is given it only when
     needed, at the end. */
  const FULL_HEAD = [...TX_HEAD, SUB_HEAD];
  const body = rows.map(r => txCsvCells(r, sym, true));
  if (same) return existing.replace(/\n*$/, '\n') + body.map(c => c.slice(0, TX_HEAD.length).join(',')).join('\n') + (body.length ? '\n' : '');
  const header = names.concat(FULL_HEAD.filter(h => !names.includes(h) && (h !== SUB_HEAD || needSub)));
  const at = header.map(h => FULL_HEAD.indexOf(h));
  const lines = body.map(cells => at.map(i => (i < 0 ? '' : cells[i])).join(','));
  const rest = cut < 0 ? '' : existing.slice(cut + 1);
  const head = header.length === names.length ? headLine : header.map(csvCell).join(',');
  return `${head}\n${rest}`.replace(/\n*$/, '\n') + lines.join('\n') + (lines.length ? '\n' : '');
}

function categoriesCsv(categories) {
  const head = ['Name', 'Type', 'Colour'];
  const body = (categories || []).map(c => [c.name, c.type || '', c.color || ''].map(csvCell).join(','));
  return [head.map(csvCell).join(','), ...body].join('\n') + '\n';
}

/* ----------------------------- Markdown -------------------------------- */

/* One transaction row, rendered as a markdown table cell — the ONE place that
   decides how a row looks in a table shaped like TX_HEAD. Factored out of
   transactionsMarkdown's own loop so views/report.js's transaction-detail
   section (src/report.js) draws every row exactly the way an export does,
   instead of a second hand-written template drifting from this one the way
   income and saving-rate already have drifted from each other elsewhere in
   this codebase. splitRole, not r.split raw — see the loop below, this is
   the same call, only moved. */
/* `money` here is now a PER-ROW formatter — it is handed the row, not just an
   amount, so it can print that row's figure in that row's own currency. It
   used to be the household's formatter applied to every row, which stamped
   "R -900.00" on a €900 charge. That is not a missing label but a wrong
   figure: it asserts an amount of rand that was never spent. */
/* `symbolFor` is the SAME per-row resolver transactionsCsv already takes,
   injected for the same reason: the account -> symbol mapping is a runtime
   lookup over S.accounts that a pure module cannot do. It fills the Currency
   cell, which this template did not emit at all until now.

   That omission is the defect this signature exists to close. TX_CURRENCY_AT
   spliced `Currency` into TX_HEAD/TX_ALIGN, so txHeaderLines() started
   writing a NINE-column header, and transactionsCsv grew its matching
   `csvCell(sym(r))` — but this function, the one row template both the
   Markdown export and views/report.js's transaction-detail table draw
   through, stayed at eight. A short markdown row does not break the table;
   it SILENTLY SHIFTS, so every value from Amount onward rendered one column
   to the left: the amount under "Currency", the Excluded flag under
   "Amount", the split role under "Note". Both documents looked perfectly
   well-formed and were unreadable — the same class of failure exporter.js's
   own header describes for a CSV whose column of correct-looking figures
   will not add up, because nothing announces it.

   Defaulted to the row's stamped `_symbol` so a caller that pre-stamps its
   rows (rather than injecting a lookup) still produces a full-width row, and
   to '' rather than the household symbol for the same reason transactionsCsv
   defaults that way: a caller that knows nothing about currencies writes an
   empty cell, never a symbol it invented. */
/* Every text cell goes through escMdText, ONCE, here — for the export and for
   the Report's detail table alike, which is why the Report no longer escapes
   its own copy first (that would double every backslash). The date is a cell
   a household can hand-type too, so it gets the same treatment; an ISO date
   holds nothing it would change. The currency cell goes the same way: it is
   an account's `currency:` frontmatter, typed by a household or arriving in
   a synced note, and this cell prints it ALONE, not inside a figure. It used
   to stay on escMd (pipes and line breaks only) on the reasoning that `$`
   cannot open inline maths — true of `$`, and of no other string that fits
   in the field: `$![s](https://attacker.example/p.png)` printed an image
   Obsidian fetched on every open (2026-10-14 audit, L4b-03). A real symbol
   (R, €, kr) comes out byte for byte as before; `$` comes out `\$`, which
   every reader renders as `$`. The symbol inside the Amount cell is
   `money()`'s output and is the view's formatter's to keep safe. Excluded and
   Split are the app's own values. */
function transactionRow(r, money, symbolFor, withSubcategory) {
  const sym = symbolFor ? symbolFor(r) : (r && r._symbol) || '';
  /* The Subcategory cell is a household's text like the rest, so it takes the
     same escape; it is appended after Split, and only when asked for, so the
     Report's detail table (which passes no flag) is the row it always was. */
  return `| ${escMdText(r.date)} | ${escMdText(r.desc)} | ${escMdText(r.label)} | ${escMdText(r.cat)} | ${escMdText(sym)} | ${money(r.amount, r)} | ${r.excluded ? 'yes' : ''} | ${escMdText(r.note)} | ${splitRole(r.split)} |`
    + (withSubcategory ? ` ${escMdText(subCell(r))} |` : '');
}

/* `money(amount, row)` is the view's own formatter, injected because the
   separators and the account->symbol lookup are runtime settings off ctx, not
   something a pure module can know. The second argument is optional at every
   call site, so a caller that only ever formats a household figure passes the
   amount alone exactly as before.

   `foreignSymbols` names the other currencies present, so the totals line can
   say what it does NOT cover — see the note built below. */
function transactionsMarkdown(rows, meta, money, symbolFor) {
  /* `meta.subcategory`: the open book uses subcategories, so the table gains its
     Subcategory column, last (see transactionsCsv). */
  const { range, filters, generated } = meta;
  /* ONE symbol rule for this whole file — the totals line's "which rows may
     be added together", the Currency cell in every row, and the CSV sibling
     written by the same click all read it. It used to be two: this function
     read a `_symbol` its caller stamped onto each row, while transactionsCsv
     called an injected lookup, and nothing made the two agree. Injected here
     too, defaulting to that same stamped field so a caller that has not been
     updated is unchanged. */
  const sym = symbolFor || (r => (r && r._symbol) || '');
  /* Phase 2 of ADR-0006: the totals are a BUDGET-lens tally, the same rule
     the Dashboard hero sums under, over the same env the caller's page uses
     (meta.env, from ctx.ledgerEnv()). Without an env — a caller outside the
     app — only the row's own Excluded cell can veto it, which is what this
     function always did on its own. */
  const kept = tally(stamp(rows, meta.env), LENSES.BUDGET).kept.map(s => s.row);
  /* Totals over the HOUSEHOLD-currency rows only. They used to add every
     amount whatever its account's currency and print the result as one
     figure — R and € summed and labelled R. A total across currencies is not
     a total, and the file's only caveat covered excluded rows and nothing
     else. Rows in other currencies are still LISTED, each in its own symbol;
     they are just not summed into a number that could not mean anything. */
  const foreignSymbols = [...new Set(rows
    .map(r => sym(r) || '')
    .filter(s => s && s !== (meta.household || '')))];
  const counted = kept.filter(r => !sym(r) || sym(r) === (meta.household || ''));
  const inTotal = counted.filter(r => r.amount > 0).reduce((t, r) => t + r.amount, 0);
  const outTotal = counted.filter(r => r.amount < 0).reduce((t, r) => t + r.amount, 0);

  const out = [
    '---',
    'generated: ' + generated,
    'range: ' + JSON.stringify(String(range)),
    '---',
    '',
    '# Transactions',
    '',
    `**${range}** · ${rows.length} row${rows.length === 1 ? '' : 's'}`,
  ];
  /* Each filter repeats an account or category name, or the search text the
     reader typed — the same household text the rows hold, escaped the same
     way. */
  if (filters.length) out.push('', 'Filtered by: ' + filters.map(escMdText).join(' · '));
  out.push(
    '',
    `Money in **${money(inTotal)}** · money out **${money(outTotal)}** · net **${money(inTotal + outTotal)}**`,
    '',
    /* Said plainly rather than left for the reader to work out from a column
       of blanks: a total that ignores some listed rows has to explain itself. */
    ...(rows.length !== kept.length
      ? [`Totals cover ${kept.length} of ${rows.length} rows — excluded, transfer, non-budget and returned debit order rows are listed but not counted.`, '']
      : []),
    ...(foreignSymbols.length
      /* The same symbols as the Currency cell, so the same escape: this line
         printed them raw (2026-10-14 audit, L4b-03) and an image in a symbol
         was fetched from here too. */
      ? [`Rows in ${foreignSymbols.map(escMdText).join(', ')} are listed in their own currency and are NOT included in the totals above — `
        + 'there is no exchange rate in this file to combine them with.', '']
      : []),
    ...txHeaderLines(!!meta.subcategory),
  );
  // splitRole, not r.split raw: same reason serializeTxFile reads it this
  // way — only two strings are ever legal here, so the cell never needs
  // escMd, and a stray hand-typed word in the source column reads as ''.
  for (const r of rows) out.push(transactionRow(r, money, sym, !!meta.subcategory));
  return out.join('\n') + '\n';
}

function categoriesMarkdown(categories, generated) {
  const list = categories || [];
  const byType = new Map();
  for (const c of list) {
    const k = (c.type || '').trim() || 'other';
    if (!byType.has(k)) byType.set(k, []);
    byType.get(k).push(c);
  }
  const out = ['---', 'generated: ' + generated, '---', '', '# Categories', '',
    `${list.length} categor${list.length === 1 ? 'y' : 'ies'}`, ''];
  /* The same generated-note escape as the transaction rows: a category's name
     and type are the household's text, and its colour is too — "#22c55e" in a
     rendered cell is a TAG, so every exported Categories.md filed itself under
     one tag per colour. */
  for (const [type, cats] of [...byType].sort((a, b) => a[0].localeCompare(b[0]))) {
    out.push(`## ${escMdText(type)}`, '', '| Name | Colour |', '|------|--------|');
    for (const c of cats.sort((a, b) => a.name.localeCompare(b.name))) {
      out.push(`| ${escMdText(c.name)} | ${escMdText(c.color)} |`);
    }
    out.push('');
  }
  return out.join('\n') + '\n';
}

/* ----------------------------- filenames ------------------------------- */

/* Named by WHAT IS IN THEM, not by when they were made. Re-exporting the same
   range overwrites the earlier file, which is what a reader who just fixed a
   category and exported again expects — a folder accumulating
   "Transactions (3).csv" is a worse outcome than a file that is simply current.
   The generated timestamp lives inside the markdown for anyone who needs it. */
/* `folder` is vault-relative and comes from the export dialog. Each SEGMENT is
   sanitised rather than the whole string, so a nested destination like
   "Admin/Tax 2026" survives while a "../" segment cannot: safeName turns the
   dots into dashes, and io.js's guardedVaultPath refuses anything that still
   resolves outside the vault. Two rings, because this path is user input and
   the file write is the thing that cannot be taken back. */
/* WHAT is in them includes the filter (2026-10-07 audit, L4A-01). Named by
   range alone, an export of one category and the next, unfiltered export of
   the same period landed on one path: the filtered file was replaced without
   a word, and nothing in the CSV ever said it had been filtered. The budget
   export calls that shape data loss and names its files after the categories
   picked (src/budget-export.js budgetExportPaths); this is the same rule for
   this export's filters.

   `filters` are the active filters as short phrases, each with its kind
   ("account Cheque", "category Fuel", "search shell") — an account and a
   category can share a name, and without the kind the two selections would
   share a path. Up to three are named; past that, or when the names would
   make a file name too long to write (a long search phrase), the name counts
   them and adds a short tag of WHICH, so two different selections never meet
   on one path and the same selection still lands on, and replaces, its own
   earlier file. Literal English words, never i18n — the budget export's own
   note on file names explains how a translated word put one selection on two
   paths. The Categories files are the whole category list whatever the
   filter, so they keep their names.

   The tag is budgetExportPaths' own djb2-over-the-sorted-list rule, spelled
   again here because budget-export.js does not export it (that module
   requires this one, so it can adopt this copy).

   The named form is measured in UTF-8 BYTES, not characters: a file name's
   limit is 255 bytes on the filesystems this ships to, and a category named
   in Chinese or Devanagari spends three bytes a character — the budget
   export's uncapped names reached ENAMETOOLONG that way (L4A-12). 60 bytes
   of filter beside the range and "Transactions " keeps the whole name far
   inside the limit. TextEncoder is in every engine this supports (iOS 15
   WebKit included). */
const NAMED_FILTERS_MAX = 3;
const NAMED_FILTERS_BYTES = 60;
function pickTag(sorted) {
  let h = 5381;
  for (const ch of sorted.join('\u0000')) h = ((h * 33) ^ ch.codePointAt(0)) >>> 0;
  return h.toString(36).padStart(4, '0');
}
function filterTag(filters) {
  const list = (filters || []).map(f => String(f ?? '').replace(/\s+/g, ' ').trim()).filter(Boolean);
  if (!list.length) return '';
  const named = list.join(', ');
  if (list.length <= NAMED_FILTERS_MAX && new TextEncoder().encode(named).length <= NAMED_FILTERS_BYTES) return `(${named})`;
  return `(${list.length} ${list.length === 1 ? 'filter' : 'filters'} ${pickTag(list.slice().sort())})`;
}

function exportPaths(range, folder, filters) {
  const dir = String(folder || EXPORT_DIR).split('/')
    /* Dropped, not sanitised: turning "../../secrets" into "export/export/
       secrets" would honour a traversal attempt by inventing two folders for
       it. Removing the segments resolves it to the folder actually named. */
    .filter(seg => seg.trim() && !/^\.+$/.test(seg.trim()))
    .map(safeName).join('/') || EXPORT_DIR;
  const tag = filterTag(filters);
  const base = `${dir}/Transactions ${safeName(range)}${tag ? ` ${safeName(tag)}` : ''}`;
  return {
    dir,
    txCsv: `${base}.csv`,
    txMd: `${base}.md`,
    catCsv: `${dir}/Categories.csv`,
    catMd: `${dir}/Categories.md`,
  };
}

/* A UTF-8 byte-order mark for a CSV a reader will open in a spreadsheet. Excel
   on Windows reads a BOM-less CSV in the legacy code page and shows "Café" as
   "CafÃ©". Added ONLY where a user-facing export file is written (the
   Transactions export and the Budget export), never inside transactionsCsv:
   appendTransactionsLog reuses that and matches the log's first header cell to
   "Date", and Data/Deleted transactions.csv must stay BOM-free. Because the
   export dialogs preview file NAMES only, the BOM never reaches a preview. */
const UTF8_BOM = '\uFEFF';
const withBom = text => (String(text).charCodeAt(0) === 0xFEFF ? String(text) : UTF8_BOM + text);

/* `path` as the vault already spells it, when a file differing only by case is
   there. macOS and iOS resolve paths case-insensitively; Obsidian's index does
   not. An export from an earlier run IS the file the new path names on those
   devices — vaultPathTaken (io.js) folds case and the dialog says so — but
   writing it missed the index's exact key, called vault.create, and
   Vault.create (app.js 1.13.7) asks the ADAPTER whether the path exists,
   case-insensitively there, and throws "File already exists.": the reader
   agreed to a replacement and got "Could not write the export" (2026-10-07
   audit, L4A-07 a; 2026-10-14 audit, L4a-06). An export replaces what is at
   its path; this finds the file that IS at its path, so the preview can name
   it and the write can modify it.

   Asked only when vaultPathTaken says the path is used and the exact key is
   not; Obsidian's own getAbstractFileByPathInsensitive does the finding, and an
   Obsidian without it keeps the path as asked (the preview still names it).

   The vault is reached only through `fileAtVaultPath`, `vaultPathTaken` and
   `app.vault`, all handed in — so this stays pure. Views/budget-export.js,
   views/report.js and views/transactions.js each carried the same four lines;
   `app` is read at call time, as they did. */
function onDiskPath({ app, fileAtVaultPath, vaultPathTaken }, path) {
  if (fileAtVaultPath(path) || !vaultPathTaken(path)) return path;
  const v = app && app.vault;
  const hit = v && typeof v.getAbstractFileByPathInsensitive === 'function' ? v.getAbstractFileByPathInsensitive(path) : null;
  return hit && hit.path && fileAtVaultPath(hit.path) ? hit.path : path;
}

module.exports = {
  EXPORT_DIR, safeName, UTF8_BOM, withBom, onDiskPath,
  transactionsCsv, categoriesCsv, transactionsMarkdown, categoriesMarkdown, exportPaths, filterTag,
  appendTransactionsLog,
  /* txHeaderLines and transactionRow: published so views/report.js's own
     transaction-detail table (src/report.js) is built from the SAME column
     order and row template as this file's own export, rather than a fourth
     hand-written copy of TX_HEAD's shape. */
  txHeaderLines, transactionRow,
};
