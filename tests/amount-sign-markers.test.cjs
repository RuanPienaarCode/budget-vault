'use strict';
/* Unicode trailing minus signs and lone D/C leading letters are refused, not
   read as positive (audit A3). node tests/amount-sign-markers.test.cjs */
const assert = require('assert');
const { normalizeAmount } = require('../src/amount');
for (const s of ['250.00−', '250.00—', '250.00‒', '250.00 ‑', '250.00 −', '250.00–', '250.00﹣', '250.00－'])
  assert.strictEqual(normalizeAmount(s), null, JSON.stringify(s) + ' is refused');
for (const s of ['D 250.00', 'C 250.00', 'D250.00'])
  assert.strictEqual(normalizeAmount(s), null, JSON.stringify(s) + ' is refused');
assert.strictEqual(normalizeAmount('Dr 250.00'), -250);
assert.strictEqual(normalizeAmount('Cr 250.00'), 250);
assert.strictEqual(normalizeAmount('250.00-'), -250);
assert.strictEqual(normalizeAmount('−250.00'), -250);
assert.strictEqual(normalizeAmount('R150'), 150);
assert.strictEqual(normalizeAmount('C$100'), 100);
assert.strictEqual(normalizeAmount('1,200円'), 1200);
console.log('PASS - amount sign markers');
