'use strict';
/* EVERY MONEY FIGURE ROUNDS HALF A CENT THE WAY roundCents DOES.

   src/amount.js's roundCents is the owner's ruling (half away from zero, on the
   DECIMAL value of the figure) and the exports already use it. The totals
   below each rounded money to the cent with `Math.round(v * 100) / 100`, which
   disagrees with it in two ways:

     - negatives: Math.round rounds a negative half toward +infinity, so
       JPY -50.5 at 1 ZAR = 100 JPY converted to -0.5 where +50.5 converted to
       0.51 — the same money, a different cent depending on its sign; and
       -0.005 collapsed to a plain 0 while +0.005 became 0.01;
     - the binary residue: 1.005 * 100 is 100.49999999999999, so Math.round
       reads it as a hair below half and prints 1.00 where the ruling says 1.01.

   Pinned here at every site that rounds MONEY: fx.convert and convertAccounts,
   worth.js (foreignTotals, worth().net, otherCurrencyNet), owed-math's
   per-symbol sums, currency.js's splitByCurrency / primaryTotal, and
   money-left's cents. Percentages and other units are not rounded by this rule
   and are not in this file.
     node tests/money-rounds-half-away-from-zero.test.cjs
*/
const assert = require('assert');
const fx = require('../src/fx');
const worth = require('../src/worth');
const { owedSummary } = require('../src/owed-math');
const { splitByCurrency, primaryTotal } = require('../src/currency');
const { moneyLeft } = require('../src/money-left');

let checks = 0;
const eq = (a, b, m) => { assert.deepStrictEqual(a, b, m); checks++; };

/* ---- fx.convert: the audit's own case ---- */
const table = { date: '2026-12-04', rates: { ZAR: 1, JPY: 100 } }; // 1 JPY = 0.01 ZAR
eq(fx.convert(50.5, 'JPY', 'ZAR', table), 0.51, 'an asset of 50.5 JPY is R0,51');
eq(fx.convert(-50.5, 'JPY', 'ZAR', table), -0.51, 'a liability of 50.5 JPY is -R0,51, not -R0,50');
eq(fx.convert(-0.5, 'JPY', 'ZAR', table), -0.01, 'a half-cent negative keeps its cent');
eq(Object.is(fx.convert(0, 'JPY', 'ZAR', table), 0), true, 'zero stays a positive zero');
eq(Object.is(fx.convert(0.4, 'JPY', 'ZAR', table), 0), true, 'and a figure under half a cent is a plain zero, never -0');

/* ---- fx.convertAccounts: the per-code sums and the total ---- */
{
  const accts = [{ balance: -50.5, currency: 'JPY', currency_code: 'JPY' }];
  const out = fx.convertAccounts(accts, { code: 'ZAR', symbol: 'R' }, table, '2026-12-05');
  eq(out.converted.map(c => c.inHome), [-0.51], 'the converted line carries the away-from-zero cent');
  eq(out.total, -0.51, 'and so does the total built from it');
}
{
  /* A balance of -0.005 in its own currency IS a cent away from zero; at a tiny
     rate it converts to nothing, and that is "unconvertible", not "converted to
     zero". Math.round(-0.5) is -0, which hid it from the vanished test. */
  const tiny = { date: '2026-12-04', rates: { ZAR: 1, JPY: 1e9 } };
  const out = fx.convertAccounts([{ balance: -0.005, currency: 'JPY', currency_code: 'JPY' }],
    { code: 'ZAR', symbol: 'R' }, tiny, '2026-12-05');
  eq(out.unconvertible.length, 1, 'a -0.005 balance that converts to nothing is named, not counted as R0,00');
}

/* ---- worth.js ---- */
eq(worth.foreignTotals([{ value: 1.005, currency: '$' }], 'R', 'value'), [['$', 1.01]],
  'foreignTotals: 1.005 is 1.01, not the 1.00 its binary residue gives');
eq(worth.worth([{ balance: -0.005 }], [], [], 'R').net, -0.01,
  'worth().net: a half-cent shortfall is -R0,01, not a break-even zero');
eq(worth.otherCurrencyNet(null, [['$', -0.005]]), [['$', -0.01]],
  'otherCurrencyNet: a -0.005 net is kept at -0,01 instead of being dropped as zero');

/* ---- owed-math.js ---- */
eq(owedSummary([{ amount: 1.005, currency: '$', status: 'open', lent: '2026-01-01' }], '2026-06-01', 'R').otherCurrencies,
  [['$', 1.01]], 'owedSummary otherCurrencies rounds 1.005 to 1.01');

/* ---- currency.js ---- */
eq(splitByCurrency([{ balance: -0.005, currency: '$' }], 'R').others, [['$', -0.01]],
  'splitByCurrency: a foreign -0.005 keeps its cent');
eq(splitByCurrency([{ balance: 1.005, currency: '$' }], 'R').others, [['$', 1.01]],
  'and 1.005 rounds up');
eq(primaryTotal([{ balance: -0.005 }], 'R'), -0.01, 'primaryTotal: -0.005 is -0.01');
eq(Object.is(primaryTotal([{ balance: -7.1e-15 }], 'R'), 0), true, 'while float dust still collapses to a positive zero');

/* ---- money-left.js ---- */
{
  const ml = moneyLeft([{ name: 'c', type: 'checking', balance: -0.005 }], { home: 'R', today: '2026-06-01' });
  eq(ml.checking, -0.01, 'moneyLeft checking: -0.005 is -0.01');
  eq(ml.value, -0.01, 'and the card value agrees');
}

console.log(`PASS tests/money-rounds-half-away-from-zero.test.cjs (${checks} checks)`);
