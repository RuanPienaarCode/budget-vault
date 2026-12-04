'use strict';
/* sniffDelimiter prefers the delimiter that squares every line (audit A2).
   node tests/csv-sniff-delimiter.test.cjs */
const assert = require('assert');
const { sniffDelimiter } = require('../src/csv');
const rows = (n, f) => Array.from({ length: n }, (_, i) => f(i));
assert.strictEqual(sniffDelimiter(['Date;Description;Amount', ...rows(4, () => '01/02/2026;SHOP;-10,50')].join('\n')), ';', 'semicolon with decimal commas');
assert.strictEqual(sniffDelimiter(['Date\tDescription\tAmount', ...rows(4, () => '01/02/2026\tSHOP\t-10.50')].join('\n')), '\t', 'tab');
assert.strictEqual(sniffDelimiter(['Date,Description,Amount', ...rows(4, () => '01/02/2026,SHOP,-10.50')].join('\n')), ',', 'comma');
assert.strictEqual(sniffDelimiter(['Date;Description;Amount', ...rows(4, () => '01/02/2026;SHOP, A, B;-10,50')].join('\n')), ';', 'semicolon with >=2 commas per row');
// Review of 1.64.0: a title line above the table (no delimiter at all) is a
// preamble, not a row, and must not defeat the square test.
const semi = ['Date;Description;Amount', ...rows(4, () => '01/02/2026;SHOP, A, B;-10,50')];
assert.strictEqual(sniffDelimiter(['Account 123', ...semi].join('\n')), ';', 'one preamble line');
assert.strictEqual(sniffDelimiter(['Statement', '', 'Account 123', ...semi].join('\r\n')), ';', 'several preamble lines, CRLF');
assert.strictEqual(sniffDelimiter('Date\n2026-07-01\n2026-07-02\n'), ',', 'a one-column file still falls back to comma');
console.log('PASS - csv sniff delimiter');
