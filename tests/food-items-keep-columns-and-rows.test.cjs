'use strict';
/* Receipts/Food Items.md is the household's memory of how each product is
   filed, and a file they may edit. Saving a receipt used to rewrite it from a
   Map keyed by barcode, which lost two things on every save (2026-12 audit):

     - a column the household added ("My note" below). parseFoodItems read the
       schema's four columns and serializeFoodItems wrote four, so the extra
       column and every cell in it were deleted by the next receipt;
     - every row but one of any barcode. Two rows for the same barcode (a
       "Milk 1L" and a "Milk 1L full cream" under one code, which a till can
       print) collapsed to the last, and the survivor was moved: the file was
       re-sorted by category and name, so a hand-ordered list was shuffled too.

   Rows are an ordered list now. A merge updates the matching row in place,
   appends a product it has not met, and deletes and moves nothing. Where two
   rows share a key only the FIRST is updated: it is the row the reader's
   lookup returns (parseFoodItems keeps the first), so the update is the one
   the next receipt will see, and the other is a row the household wrote with
   nothing to say which of the two they meant.

   The write goes through the same three calls food.js rememberItems makes,
   and the file is read back through the REAL loader.

     node tests/food-items-keep-columns-and-rows.test.cjs */

const assert = require('assert');
const { stubObsidian, makeCtx, loadInto } = require('./helpers/harness.cjs');
stubObsidian();
const rf = require('../src/receipt-file');
const { splitAroundTable } = require('../src/markdown');
const { SCHEMAS } = require('../src/table-schema');

let checks = 0;
const eq = (a, b, m) => { assert.deepStrictEqual(a, b, m); checks++; };
const ok = (c, m) => { assert.ok(c, m); checks++; };

const FIRST = SCHEMAS.foodItems.columns[0].header;
const TEXT = [
  '---', 'kind: food-items', '---', '',
  '# Food items', '',
  'A line the household wrote.', '',
  '| Barcode | Item | Category | Healthy | My note |',
  '|---|---|---|---|---|',
  '| 6000000000011 | Milk 1L | Dairy | yes | cheapest at Checkers |',
  '| 6000000000011 | Milk 1L full cream | Dairy | yes | other name, same code |',
  '| 6000000000028 | Bread | Bakery |  |  |',
  '|  |  |  |  | a row with no product yet |',
  '| 6000000000035 | Apples | Fruit | yes | on special |',
  '',
  'Below the table.', '',
].join('\n');

/* What rememberItems in views/food.js does, step for step. */
function remember(text, items) {
  const t = text ? rf.parseFoodItemsTable(text) : { rows: [], extraCols: null };
  if (!rf.mergeFoodItems(t.rows, items)) return null;
  let lead = null, trail = null;
  if (text) ({ before: lead, after: trail } = splitAroundTable(text, FIRST));
  return rf.serializeFoodItems(t.rows, { lead, trail, extraCols: t.extraCols });
}
const dataLines = out => out.split('\n').filter(l => l.startsWith('|')).slice(2);

/* ---- 1. a product the file has not met is appended; nothing else moves ---- */
{
  const out = remember(TEXT, [{ barcode: '6000000000042', name: 'Eggs', category: 'Dairy', healthy: true }]);
  const rows = dataLines(out);
  eq(rows.length, 6, 'a: five rows plus the new one - the duplicate barcode and the nameless row both survive');
  eq(rows[0], '| 6000000000011 | Milk 1L | Dairy | yes | cheapest at Checkers |', 'a: the first row is untouched, extra cell and all');
  eq(rows[1], '| 6000000000011 | Milk 1L full cream | Dairy | yes | other name, same code |', 'a: the second row of the same barcode is still there');
  eq(rows[3], '|  |  |  |  | a row with no product yet |', 'a: a row with no barcode and no name is kept, with its note');
  eq(rows[5], '| 6000000000042 | Eggs | Dairy | yes |  |', 'a: the new row goes LAST, with a blank cell under the household\'s column');
  ok(out.includes('| Barcode | Item | Category | Healthy | My note |'), 'a: the household\'s column header is kept');
  ok(out.includes('|---|---|---|---|---|') || /\|[- :|]+\|\n\| 6000000000011/.test(out), 'a: and its separator cell');
  ok(out.includes('A line the household wrote.') && out.endsWith('Below the table.\n'), 'a: the lead and the trail are kept');
  eq(rows.map(r => r.split('|')[1].trim()).slice(0, 5), ['6000000000011', '6000000000011', '6000000000028', '', '6000000000035'],
    'a: existing rows keep their order (a category sort would have put Bakery first)');
}

/* ---- 2. a filing change updates the first match, in place ---- */
{
  const out = remember(TEXT, [{ barcode: '6000000000011', name: 'M1LK 1L', category: 'Drinks', healthy: false }]);
  const rows = dataLines(out);
  eq(rows.length, 5, 'b: no row added, none lost');
  eq(rows[0], '| 6000000000011 | Milk 1L | Drinks |  | cheapest at Checkers |',
    'b: the FIRST row takes the new category and flag, keeps its name (an OCR misread renames nothing) and its note');
  eq(rows[1], '| 6000000000011 | Milk 1L full cream | Dairy | yes | other name, same code |', 'b: the second row of that barcode is left as the household wrote it');
}

/* ---- 3. nothing to change means nothing to write ---- */
eq(remember(TEXT, [{ barcode: '6000000000028', name: 'BREAD', category: 'Bakery', healthy: false }]), null, 'c: same filing is no write');
eq(remember(TEXT, [{ barcode: '6000000000011', name: 'x', category: 'Dairy', healthy: true }]), null, 'c: same filing of a duplicated barcode is no write either');

/* ---- 4. a name-keyed line (no barcode) matches by folded name ---- */
{
  const text = TEXT.replace('| 6000000000028 | Bread |', '|  | Farm  Bread |');
  const out = remember(text, [{ barcode: '', name: 'farm bread', category: 'Pantry', healthy: false }]);
  eq(dataLines(out)[2], '|  | Farm  Bread | Pantry |  |  |', 'd: matched on the folded name and updated in place');
  eq(dataLines(out).length, 5, 'd: not appended as a second row');
}

/* ---- 5. two lines of one new barcode on one slip add one row ---- */
{
  const out = remember(TEXT, [
    { barcode: '6000000000050', name: 'Tea', category: 'Drinks', healthy: false },
    { barcode: '6000000000050', name: 'Tea', category: 'Drinks', healthy: false },
  ]);
  eq(dataLines(out).filter(l => l.includes('6000000000050')).length, 1, 'e: a repeated new barcode is appended once');
}

/* ---- 6. a file with no extra column, and no file at all ---- */
{
  const plain = remember(null, [{ barcode: '1', name: 'B', category: 'Other', healthy: false }, { barcode: '2', name: 'A', category: 'Bakery', healthy: true }]);
  eq(dataLines(plain), ['| 1 | B | Other |  |', '| 2 | A | Bakery | yes |'], 'f: a new file lists rows in the order they were filed');
  ok(plain.includes('| Barcode | Item | Category | Healthy |\n'), 'f: and carries only the schema\'s columns');
  const again = remember(plain, [{ barcode: '3', name: 'C', category: 'Other', healthy: false }]);
  eq(dataLines(again).length, 3, 'f: a second save appends to it');
  eq(remember(again, [{ barcode: '3', name: 'C', category: 'Other', healthy: false }]), null, 'f: and is then stable');
}

/* ---- 7. the reader: first row of a barcode wins, and the extras do not leak ---- */
{
  const map = rf.parseFoodItems(TEXT);
  eq(map.get('6000000000011').name, 'Milk 1L', 'g: the lookup returns the first row of a duplicated barcode - the one a merge updates');
  eq([...map.keys()], ['6000000000011', '6000000000028', '6000000000035'], 'g: a row with no product is not a lookup key');
  const t = rf.parseFoodItemsTable(TEXT);
  eq(t.rows.length, 5, 'g: the ordered list keeps every row');
  eq(t.extraCols.headers, ['My note'], 'g: and the extra column\'s header');
}

/* ---- 8. through the REAL loader after a save ---- */
(async () => {
  const B = 'Budget';
  const out = remember(TEXT, [
    { barcode: '6000000000011', name: 'M1LK', category: 'Drinks', healthy: false },
    { barcode: '6000000000042', name: 'Eggs', category: 'Dairy', healthy: true },
  ]);
  const S = await loadInto(makeCtx({
    [`${B}/Settings.md`]: '---\ncurrency: "R"\n---\n',
    [`${B}/${rf.FOOD_ITEMS_FILE}`]: out,
  }));
  eq(S.foodItems.get('6000000000011').category, 'Drinks', 'h: the loader reads the updated filing');
  eq(S.foodItems.get('6000000000042').name, 'Eggs', 'h: and the appended product');
  eq(S.foodItems.get('6000000000035').category, 'Fruit', 'h: and a product nobody touched');
  // A second save of the same text is a fixed point.
  eq(remember(out, [{ barcode: '6000000000042', name: 'Eggs', category: 'Dairy', healthy: true }]), null, 'h: re-saving the same filing writes nothing');
  const t = rf.parseFoodItemsTable(out);
  eq(rf.serializeFoodItems(t.rows, { ...(() => { const a = splitAroundTable(out, FIRST); return { lead: a.before, trail: a.after }; })(), extraCols: t.extraCols }), out,
    'h: parse then serialize returns the file it was handed');

  console.log(`PASS - Food Items.md keeps its columns and its rows (${checks} checks)`);
})().catch(e => { console.error(e); process.exit(1); });
