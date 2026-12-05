'use strict';
/* THE SCREEN ROUNDS A HALF CENT THE WAY THE EXPORT DOES.

   formatAmount rounded with toFixed, which reads the BINARY value: 1.005, 2.675
   and 0.015 are stored a hair below their half, so the screen printed
   "R 1,00", "R 2,67" and "R 0,01" while the CSV, the workbook and the PDF —
   all through roundCents (src/amount.js, the owner's half-away-from-zero
   ruling) — printed 1.01, 2.68 and 0.02. The same figure, a different cent on
   the page and in the file written by the same click.

   Measured before the fix (tests/... audit script f1.js):
     1.005  screen R 1,00   export 1.01
     2.675  screen R 2,67   export 2.68
     -1.005 screen R -1,00  export -1.01

   formatAmount now rounds the magnitude with roundCents at two decimals, so the
   two can never disagree; whole-unit tiles (decimals=0) are untouched, because
   toFixed(0) already rounds every exactly-representable half away from zero.
   formatSigned (the minus-before-symbol form) shares the rule, and so does
   src/figures.js, which mirrors what the tiles print.
     node tests/format-amount-half-cent.test.cjs
*/
const assert = require('assert');
const { formatAmount, formatSigned } = require('../src/currency');
const { roundCents } = require('../src/amount');
const { printedRemainder } = require('../src/figures');

let checks = 0;
const eq = (a, b, m) => { assert.strictEqual(a, b, m); checks++; };
const ZA = { thousands: ' ', decimal: ',' };

eq(formatAmount('R', 1.005, 2, ZA), 'R 1,01', '1.005 prints 1,01 like the export');
eq(formatAmount('R', 2.675, 2, ZA), 'R 2,68', '2.675 prints 2,68');
eq(formatAmount('R', 0.015, 2, ZA), 'R 0,02', '0.015 prints 0,02');
eq(formatAmount('R', -1.005, 2, ZA), 'R -1,01', 'a negative half-cent rounds away from zero');
eq(formatAmount('R', -0.005, 2, ZA), 'R -0,01', 'and keeps its sign while a digit survives');
eq(formatAmount('R', 1234.565, 2, ZA), 'R 1 234,57', 'with grouping');
eq(formatSigned('R', -1.005, 2, ZA), '−R 1,01', 'formatSigned agrees');
eq(formatSigned('R', -0.004, 2, ZA), 'R 0,00', 'and a part that rounds to nothing carries no minus');

/* The screen and the export agree over a sweep of every half-cent from R0,005 to R50. */
for (let c = 0; c < 5000; c++) {
  const v = (c * 10 + 5) / 1000; // x.xx5
  for (const sgn of [1, -1]) {
    const x = sgn * v;
    const screen = formatAmount('', x, 2, { thousands: '', decimal: '.' }).trim();
    eq(Number(screen), roundCents(x), `screen and export agree on ${x}`);
  }
}

/* Unchanged territory. */
eq(formatAmount('R', 1234.5, 2, ZA), 'R 1 234,50', 'ordinary figure');
eq(formatAmount('R', 0.5, 0, ZA), 'R 1', 'whole-unit half rounds up as before');
eq(formatAmount('R', -0.5, 0, ZA), 'R -1', 'and down for a negative');
eq(formatAmount('R', 1e21, 2, ZA), 'R 1 000 000 000 000 000 000 000,00', 'past 1e21 still has no exponent');
eq(formatAmount('R', 12345678901234.567, 2, ZA), 'R 12 345 678 901 234,57', 'large figures keep their cents');

/* figures.js prints through the same rule: a remainder of -0.005 is "-0,01". */
{
  const r = printedRemainder(0, 0.005);
  eq(r.decimals, 2, 'a half-cent remainder is printed to the cent');
  eq(r.value, -0.01, 'and carries the away-from-zero cent');
}

console.log(`PASS tests/format-amount-half-cent.test.cjs (${checks} checks)`);
