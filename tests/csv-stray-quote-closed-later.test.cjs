'use strict';
/* A stray quote that a LATER quoted field closes must not merge rows
   (2026-12 audit, A1 follow-up).

   csv-unterminated-quote.test.cjs covers the stray quote nothing ever closes:
   the text ends inside it and parseDelimited re-reads with that quote literal.
   This is the neighbour that retry missed. `"BOBS BAR,-20.00` on one line and
   `"SHOP, A"` on the next: the stray quote is CLOSED by the first quote of the
   next row's real quoted field, so the text never ends inside a quote, the
   retry never fires, and two statement lines come back as one row of four
   cells. views/import.js counts a row that still has a date and an amount as
   fine, so the loss reported "0 unparseable".

   The tell is the quote that closes it: the opening quote of the next real
   field, so it is followed by text rather than a delimiter, a line break or
   the end. A properly wrapped description closes cleanly and stays one cell
   whatever its row's width, and whether or not a title line sits above the
   header (a first, width-based attempt split exactly that file).

     node tests/csv-stray-quote-closed-later.test.cjs */
const assert = require('assert');
const { parseDelimited } = require('../src/csv');
const { parseStatement } = require('../src/statement');

let checks = 0;
const eq = (a, b, m) => { assert.deepStrictEqual(a, b, m); checks++; };

const stray = [
  'Date,Description,Amount',
  '01/01/2026,"BOBS BAR,-20.00',
  '02/01/2026,"SHOP, A",-10.00',
  '03/01/2026,PNP,-5.00',
  '',
].join('\n');
const want = [
  ['Date', 'Description', 'Amount'],
  ['01/01/2026', '"BOBS BAR', '-20.00'],
  ['02/01/2026', 'SHOP, A', '-10.00'],
  ['03/01/2026', 'PNP', '-5.00'],
];
eq(parseDelimited(stray, ','), want, 'stray quote closed by the next row\'s quoted field: four rows, the quote kept as text');
eq(parseStatement(stray), want, 'parseStatement reads it the same way');
eq(parseDelimited(stray.replace(/\n$/, ''), ','), want, 'and with no newline after the last row');
eq(parseDelimited(stray.replace(/\n/g, '\r\n'), ','), want, 'and with CRLF line endings');

// Several good rows between the stray and the quote that closes it.
eq(parseDelimited([
  'Date,Description,Amount',
  '01/01/2026,"A,-1.00',
  '02/01/2026,B,-2.00',
  '03/01/2026,"C, D",-3.00',
].join('\n'), ','), [
  ['Date', 'Description', 'Amount'],
  ['01/01/2026', '"A', '-1.00'],
  ['02/01/2026', 'B', '-2.00'],
  ['03/01/2026', 'C, D', '-3.00'],
], 'a stray quote closed three lines later');

// What must NOT change: a wrapped description whose row is the header's width.
eq(parseDelimited('a,b,c\n1,"two\nlines",3\n4,5,6\n', ','),
  [['a', 'b', 'c'], ['1', 'two\nlines', '3'], ['4', '5', '6']], 'a legitimate multi-line quoted cell stays one cell');
eq(parseDelimited('a,b,c\n"x\ny",2,3\n"p, q",5,6\n', ','),
  [['a', 'b', 'c'], ['x\ny', '2', '3'], ['p, q', '5', '6']], 'a quoted cell at the start of the row, and a quoted comma, are untouched');
eq(parseDelimited('a,"b,\nc",d\ne,f,g', ','), [['a', 'b,\nc', 'd'], ['e', 'f', 'g']],
  'a multi-line cell in the FIRST row has no header to disagree with');
eq(parseDelimited('"Date\nstamp",b\n1,2\n', ','), [['Date\nstamp', 'b'], ['1', '2']], 'a wrapped header cell is a cell');
// The width-based first attempt split these; the header is not always row 0.
eq(parseDelimited('Account: 1234\nPeriod: Dec\nDate,Description,Amount,Balance\n2026-12-01,"LINE ONE\nLINE TWO",-10.00,100\n2026-12-02,SHOP,-5,95\n', ','),
  [['Account: 1234'], ['Period: Dec'], ['Date', 'Description', 'Amount', 'Balance'], ['2026-12-01', 'LINE ONE\nLINE TWO', '-10.00', '100'], ['2026-12-02', 'SHOP', '-5', '95']],
  'a wrapped description under a title line above the header stays one cell');
eq(parseDelimited('a,b,c,d\n1,"A\nB",3\n', ','), [['a', 'b', 'c', 'd'], ['1', 'A\nB', '3']], 'a wrapped cell in a SHORT row stays one cell');
eq(parseDelimited('a,b\n1,"A\nB",3\n', ','), [['a', 'b'], ['1', 'A\nB', '3']], 'a wrapped cell in a LONG row stays one cell');
eq(parseDelimited('a,b,c\n1,"two\nlines" ,3\n', ','), [['a', 'b', 'c'], ['1', 'two\nlines ', '3']], 'a space between the closing quote and the delimiter is still a clean close');
// Two strays in a row: each is caught, the second by the unclosed-quote retry.
eq(parseDelimited('a,b,c\n01,"A,-1\n02,"B,-2\n', ','), [['a', 'b', 'c'], ['01', '"A', '-1'], ['02', '"B', '-2']], 'two adjacent stray quotes');
// A quoted cell that never crosses a line break is never second-guessed, whatever the width.
eq(parseDelimited('a,b,c\n1,"x, y",3,4\n', ','), [['a', 'b', 'c'], ['1', 'x, y', '3', '4']], 'a single-line quoted cell is not re-read for a ragged row');

console.log(`PASS - csv stray quote closed by a later quoted field (${checks} checks)`);
