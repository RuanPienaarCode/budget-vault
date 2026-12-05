'use strict';
/* roundCents past ten trillion still has its cents.

   The helper reads a figure at fifteen significant digits (toPrecision(15)) to
   strip binary residue before it rounds in decimal. Fifteen digits is thirteen
   in front of the point and two behind it — so from 1e13 up the cents were
   already gone before the rounding began, while the passthrough that admits
   "no cents left in a double" only started at 1e15:

     roundCents(12345678901234.567)  → 12345678901234.6   (should be …234.57)
     roundCents(10000000000000.25)   → 10000000000000.3   (should be …00.25)

   Both are inside the range where a double still resolves a cent (spacing is
   0.002 at 1.2e13 and does not pass 0.01 until about 4.5e13), so the answer is
   not "no cents to round", it is a wrong cent. Between 1e13 and 1e15 the
   figure is read at its shortest round-trip digits instead (String(a), up to
   seventeen) — the same decimal string-shift rounding, from a reading that
   does not throw the cents away. Below 1e13 the fifteen-digit reading is kept
   byte for byte: it is what makes 2.675 and 1.005 round up, and
   tests/export-one-average.test.cjs sweeps it.

     node tests/round-cents-large-values.test.cjs */
const assert = require('assert');
const { roundCents } = require('../src/amount');

let checks = 0;
const eq = (a, b, m) => { assert.ok(Object.is(a, b), `${m}: got ${a}, want ${b}`); checks++; };

eq(roundCents(12345678901234.567), 12345678901234.57, 'the audit case, past 1e13');
eq(roundCents(-12345678901234.567), -12345678901234.57, 'and its negative, away from zero');
eq(roundCents(10000000000000.25), 10000000000000.25, 'a whole-cent figure at exactly 1e13 comes back as it went in');
eq(roundCents(10000000000000.005), 10000000000000.01, 'half a cent at 1e13 rounds away from zero on the decimal value');

/* Every whole-cent figure from just under 1e13 to 4e13 is its own answer: a
   figure that already has two decimals must never be moved by rounding it. */
for (const base of [9999999999000, 10000000000000, 12345678901234, 25000000000000, 40000000000000]) {
  for (let c = 0; c < 2000; c += 7) {
    const v = (base * 100 + c) / 100;
    eq(roundCents(v), v, `whole-cent ${v} is unchanged`);
  }
}

/* The boundary. Just under 1e13 is the unchanged fifteen-digit path; at and
   past it the shortest-digits path; both agree on a figure either can read. */
eq(roundCents(9999999999999.99), 9999999999999.99, 'last whole-cent figure under 1e13');
eq(roundCents(9999999999999.999), 10000000000000, 'a figure just under 1e13 that rounds up carries into the next unit');
eq(roundCents(10000000000000), 10000000000000, '1e13 itself');

/* Unchanged territory: below 1e13 the half-cent rulings of amount.js stand,
   and from 1e15 up there are no cents and the figure comes back as given. */
eq(roundCents(1.005), 1.01, 'the 1.005 ruling');
eq(roundCents(2.675), 2.68, 'the 2.675 ruling');
eq(roundCents(-1.005), -1.01, 'negative half-cent away from zero');
eq(roundCents(1e15), 1e15, 'at 1e15 the figure comes back as it went in');
eq(roundCents(1234567890123456.7), 1234567890123456.7, 'past 1e15 too');
eq(roundCents(NaN), NaN, 'non-finite passes through');

console.log(`PASS tests/round-cents-large-values.test.cjs (${checks} checks)`);
