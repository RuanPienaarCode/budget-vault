'use strict';
/* A table whose rows have no trailing pipe has a separator with none either
   (2026-12 audit). `| Date | Description | Amount` over `|---|---|---:` is a
   table to GFM and to Obsidian's reader, and parseMdTable tolerates the
   missing trailing pipe on every row — but its separator test was
   /^\|[\s:|-]+\|$/, which demands one. The divider was read as a DATA ROW of
   dashes: a transaction dated "---" in the Transactions page, and, because
   saveTx rebuilds the file from parsed state, written back as a real row.

   The shape is accepted now, with one constraint carried over from a bare
   line of dashes: it must hold a pipe. `---` alone is a thematic break (or a
   frontmatter fence), never a table separator, and a "separator" that is only
   dashes would swallow the line under any `| header`.

   Round trip through the REAL loader and serializers (tests/vault-roundtrip's
   reason: a copy of the loader here would stay green while load.js changed).

     node tests/table-separator-without-pipes.test.cjs */

const assert = require('assert');
const { stubObsidian, makeCtx, loadInto } = require('./helpers/harness.cjs');
stubObsidian();
const { isTableSeparator, parseMdTable, parseMdTableWithSeparator } = require('../src/markdown');
const rf = require('../src/receipt-file');

let checks = 0;
const eq = (a, b, m) => { assert.deepStrictEqual(a, b, m); checks++; };
const ok = (c, m) => { assert.ok(c, m); checks++; };

/* ---- 1. what counts as a separator line ---- */
for (const yes of [
  '|---|---|---|', '| --- | --- | --- |', '|:---|:---:|---:|', '| :-- | --: |',
  '|---|---|---|---:|---|---',          // no trailing pipe
  '|---|---|---:|',
  '|---',                               // one column, no trailing pipe
  '| - | - | - |',                      // a hand-typed placeholder is separator-SHAPED; the "first one only" rule keeps it a row
  '|-|-|',
]) ok(isTableSeparator(yes), `a separator: ${yes}`);
for (const no of [
  '---', '----------', '- - -', '***', ':---:',      // no pipe: a thematic break, a fence, not a separator
  '| Date | Description |', '| 2026-07-01 | A |', '| a---b | c |',
  '||', '| |', '|  |  |', '|', '| : |', '| - x |', '|---|x|',
  '', '   ',
]) ok(!isTableSeparator(no), `not a separator: ${JSON.stringify(no)}`);
ok(isTableSeparator('  |---|---|  '), 'surrounding whitespace is ignored, as the loaders trim before testing');

/* ---- 2. the two readers ---- */
const noTrail = '| Date | Description | Amount\n|---|---|---:\n| 2026-07-01 | A | -10.00\n| 2026-07-02 | B | -5.00\n';
eq(parseMdTable(noTrail), [['Date', 'Description', 'Amount'], ['2026-07-01', 'A', '-10.00'], ['2026-07-02', 'B', '-5.00']],
  'parseMdTable: the divider is not a row');
const withSep = parseMdTableWithSeparator(noTrail);
eq(withSep.dataRows.length, 2, 'parseMdTableWithSeparator: two data rows, not three');
eq(withSep.sep, ['---', '---', '---:'], 'and the divider is the separator, cell by cell');
eq(parseMdTable('---\nkind: x\n---\n\n| A | B\n|---|---\n| 1 | 2\n'), [['A', 'B'], ['1', '2']],
  'frontmatter fences above the table are not separators and not rows');
// The "first separator only" rule is kept: a later separator-shaped line is an ordinary row.
eq(parseMdTable('| A | B\n|---|---\n| - | - |\n| 1 | 2\n'), [['A', 'B'], ['-', '-'], ['1', '2']],
  'a placeholder row of dashes below the divider stays a row');

/* ---- 3. through the REAL loader and serializer ---- */
(async () => {
  const B = 'Budget';
  const rel = `${B}/Transactions/Chq/2026-07.md`;
  const files = {
    [`${B}/Settings.md`]: '---\ncurrency: "R"\n---\n',
    [rel]: '---\n---\n\n| Date | Description | Category | Amount | Excluded | Note\n|---|---|---|---:|---|---\n'
      + '| 2026-07-01 | A | Food | -10.00 |  | last\n| 2026-07-02 | B | Food | -5.00 |  |\n',
  };
  const ctx = makeCtx(files);
  const S = await loadInto(ctx);
  const key = Object.keys(S.txFiles)[0];
  eq(S.txFiles[key].rows.map(r => [r.date, r.desc, r.amount]), [['2026-07-01', 'A', -10], ['2026-07-02', 'B', -5]],
    'loader: two transactions, no junk row dated "---"');
  for (const m of ['categories', 'views/dashboard', 'views/transactions']) require(`../src/${m}`)(ctx);
  const out = ctx.serializeTxFile(S.txFiles[key]);
  ok(!/^\| --- \| --- \|/m.test(out) && !/^\|\s*---\s*\|\s*---\s*\|\s*---\s*\|\s*---:?\s*\|/m.test(out.split('\n').slice(7).join('\n')),
    'serializer: no row of dashes is written back below the separator');
  eq(out.split('\n').filter(l => l.startsWith('|')).length, 4, 'serializer: header, separator and two rows - four table lines');
  const S2 = await loadInto(makeCtx({ ...files, [rel]: out }));
  eq(S2.txFiles[Object.keys(S2.txFiles)[0]].rows.map(r => [r.date, r.desc, r.amount]), [['2026-07-01', 'A', -10], ['2026-07-02', 'B', -5]],
    'a second load of what was written is the same two transactions');

  // A receipt, through parseReceiptFile and the re-file.
  const receipt = '---\nkind: receipt\nreceipt_store: "Shop"\nreceipt_date: 2026-07-04\nreceipt_time: ""\nreceipt_total: 15.00\n---\n\n# Shop\n\n'
    + '| Barcode | Item | Amount | Discount | Category | Healthy | Note\n|---|---|---:|---:|---|---|---\n'
    + '| 6000000000011 | MILK | 10.00 |  | Other |  | keep\n| 6000000000028 | BREAD | 5.00 |  | Other |  | me\n';
  const parsed = rf.parseReceiptFile(receipt, 'r.md');
  eq(parsed.items.map(i => i.name), ['MILK', 'BREAD'], 'receipt loader: the divider is not an item');
  const refiled = rf.refileReceiptText(receipt, '6000000000011', { category: 'Dairy & eggs' });
  eq(refiled.split('\n').filter((l, i) => l !== receipt.split('\n')[i]), ['| 6000000000011 | MILK | 10.00 |  | Dairy & eggs |  | keep'],
    'refile: exactly the one Category cell changed, the divider line untouched');
  /* A product whose barcode is literally "---" (a typo, a placeholder) would
     have matched the divider and had its Category cell written into it. */
  eq(rf.refileReceiptText(receipt, '---', { category: 'Dairy & eggs' }), null, 'refile: the divider is never a product row');

  console.log(`PASS - table separator without trailing pipe (${checks} checks)`);
})().catch(e => { console.error(e); process.exit(1); });
