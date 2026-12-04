'use strict';
/* A quote that opens a field and never closes must not swallow the rest of the
   file (audit A1). node tests/csv-unterminated-quote.test.cjs */
const assert = require('assert');
const { parseDelimited } = require('../src/csv');
const { parseStatement } = require('../src/statement');
const text = [
  'Date,Description,Amount,Balance',
  '02/02/2026,"BOBS BAR,-20.00,970.00',
  '03/02/2026,SHOP A,-10.00,960.00',
  '04/02/2026,SHOP B,-11.00,949.00',
  '05/02/2026,SHOP C,-12.00,937.00',
  '06/02/2026,SHOP D,-13.00,924.00',
].join('\n');
for (const [name, rows] of [['parseDelimited', parseDelimited(text, ',')], ['parseStatement', parseStatement(text)]]) {
  assert.strictEqual(rows.length, 6, `${name}: six rows, got ${rows.length}`);
  assert.deepStrictEqual(rows[1], ['02/02/2026', '"BOBS BAR', '-20.00', '970.00'], `${name}: row 2 keeps the quote as text`);
  assert.deepStrictEqual(rows.slice(2).map(r => r[2]), ['-10.00', '-11.00', '-12.00', '-13.00'], `${name}: rows 3-6 amounts`);
}
// A properly closed quoted field with a comma and newline is untouched.
assert.deepStrictEqual(parseDelimited('a,"b,\nc",d\ne,f,g', ','), [['a', 'b,\nc', 'd'], ['e', 'f', 'g']]);
// Unterminated quote on the last line only.
assert.deepStrictEqual(parseDelimited('a,b\nc,"d', ','), [['a', 'b'], ['c', '"d']]);
console.log('PASS - csv unterminated quote');
