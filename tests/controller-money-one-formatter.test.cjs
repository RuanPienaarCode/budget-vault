'use strict';
/* ONE MONEY FORMATTER, not two that a test holds together.

   controller.js carried formatMoney and fixedNoExponent as a byte-for-byte copy
   of currency.js's formatAmount and fixedNoExponent, on the claim that nothing
   pure can import controller.js. That runs the wrong way round: controller.js
   can import currency.js, which requires nothing. The copy's cost was a
   pairing assertion in tests/controller-money.test.cjs and a promise in two
   comments that every fix would be applied twice — the next rounding change
   (half a cent away from zero) would have had to land in both, and a test that
   only watches the pair cannot say which of the two is the one the screen uses.

   moneyIn() is the screen's door, so it now calls formatAmount directly. This
   file pins the shape: controller.js defines neither helper, exports no
   formatMoney, and moneyIn reaches the shared function.
     node tests/controller-money-one-formatter.test.cjs
*/
const assert = require('assert');
const fs = require('fs');
const path = require('path');
require('./helpers/harness.cjs').stubObsidian();

let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };

const src = fs.readFileSync(path.join(__dirname, '..', 'src', 'controller.js'), 'utf8');
const controller = require('../src/controller');

ok(!('formatMoney' in controller), 'controller.js exports no formatMoney — the one formatter is currency.js formatAmount');
ok(!/function\s+formatMoney\b/.test(src), 'controller.js defines no formatMoney');
ok(!/function\s+fixedNoExponent\b/.test(src), 'controller.js carries no second copy of fixedNoExponent');
ok(/require\('\.\/currency'\)/.test(src) && /formatAmount/.test(src), 'controller.js takes formatAmount from currency.js');
ok(/function moneyIn\([^)]*\)\s*\{\s*return formatAmount\(/.test(src), 'moneyIn() calls formatAmount directly');

/* No src file may still import the deleted export. */
const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e =>
  e.isDirectory() ? walk(path.join(d, e.name)) : (e.name.endsWith('.js') ? [path.join(d, e.name)] : []));
for (const f of walk(path.join(__dirname, '..', 'src'))) {
  const t = fs.readFileSync(f, 'utf8');
  ok(!/\{[^}]*\bformatMoney\b[^}]*\}\s*=\s*require\('[^']*controller'\)/.test(t), `${path.basename(f)} does not import formatMoney from controller`);
}

console.log(`PASS tests/controller-money-one-formatter.test.cjs (${checks} checks)`);
