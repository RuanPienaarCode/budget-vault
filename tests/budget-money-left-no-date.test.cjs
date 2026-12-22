'use strict';
/* Money left never passes an account with no balance date off as confirmed.

   A card note with no `balance:` and no `balance_updated:` loads as a readable
   0, so the Budget page printed "− Credit card owed R 0 · Balances as of
   today" beside thousands of purchases on that very card, and money left was
   too high by all of them (22 Dec 2026 audit, S3). reconcile() had said
   'no-date' all along; nothing asked it.

   Two cases, two answers:
     - nothing typed and no date: nobody has said what the account holds. It is
       held out and the card says so — never counted as R 0.
     - a balance typed with no date: a claim with no age. It is counted at what
       was typed (dropping a card typed as -1 200 would make money left MORE
       wrong, and dropping the only bank account would lose the figure), and
       the card says it may be old.
   Neither uses "has no balance yet", which is untrue of a typed balance.

   Synthetic figures.

     node tests/budget-money-left-no-date.test.cjs */

const assert = require('assert');
const { moneyLeft, printedMoneyLeft } = require('../src/money-left');
const { B, tx, base, account, find, textOf, hasClass, pinClock, mountFor } = require('./helpers/dash-audit.cjs');

let checks = 0;
const failures = [];
const eq = (a, b, m) => { assert.deepStrictEqual(a, b, m); checks++; };
const ok = (c, m) => { assert.ok(c, m); checks++; };
async function section(id, fn) {
  try { await fn(); console.log(`  ok   ${id}`); } catch (e) { failures.push(id); console.log(`  FAIL ${id}: ${e.message}`); }
}

const TODAY = '2026-09-20';
const dated = (name, type, balance) => ({ name, type, balance, balance_updated: '2026-09-01', in_budget: true });
const undated = (name, type, balance) => ({ name, type, balance, balance_updated: '', in_budget: true });
const ml = accounts => moneyLeft(accounts, { home: 'R', today: TODAY });

const budget = '---\nkind: budget\n---\n\n| Category | Type | Amount | Notes |\n|---|---|---:|---|\n| Salary | income | 1000.00 |  |\n| Groceries | expense | 700.00 |  |\n';
async function card(accounts, rows = {}) {
  const unpin = pinClock(TODAY);
  try {
    const files = { ...base(), [`${B}/Budgets/2026-09.md`]: budget };
    for (const [name, fm] of accounts) files[`${B}/Accounts/${name}.md`] = account(name, fm);
    for (const [name, list] of Object.entries(rows)) files[`${B}/Transactions/${name}/2026-09.md`] = tx(list);
    const M = await mountFor(files, { period: '2026-09' });
    M.ctx.switchView = () => {};
    M.ctx.renderBudgets();
    const tile = find(M.nodes.get('#budTotalsTop'), x => hasClass(x, 'bud-total'))[2];
    return textOf(tile).replace(/[\u00a0\u202f]/g, ' ');
  } finally { unpin(); }
}

(async () => {
await section('nothing typed, no date: held out and named, never R 0', () => {
  const r = ml([dated('Cheque', 'checking', 5000), undated('Card', 'credit_card', 0)]);
  eq(r.cards, [], 'a card nobody has given a balance is not a card owing nothing');
  eq([r.noDate, r.undated, r.unreadable], [['Card'], [], []], 'held out for its own reason');
  eq(r.partial, true, 'so the figure is partial');
  eq(printedMoneyLeft(r).owed, null, 'and no "owed R 0" line is printed');
});

await section('typed with no date: counted at what was typed, and flagged', () => {
  const r = ml([dated('Cheque', 'checking', 5000), undated('Card', 'credit_card', -1200), undated('Side', 'checking', 300)]);
  eq(r.value, 4100, '5 000 and 300 less the 1 200 typed on the card');
  eq([r.noDate, r.undated], [[], ['Card', 'Side']], 'both named as resting on no date');
});

await section('the only account is undated', () => {
  const typed = ml([undated('Cheque', 'checking', 5000)]);
  eq([typed.value, typed.undated], [5000, ['Cheque']], 'a typed balance still gives a figure');
  const blank = ml([undated('Cheque', 'checking', 0)]);
  eq([blank.value, blank.hasChecking, blank.noDate], [null, true, ['Cheque']], 'nothing typed: no figure, and the reason');
});

await section('CONTROL: a dated zero is a real zero, and a dated book is untouched', () => {
  const r = ml([dated('Cheque', 'checking', 5000), dated('Card', 'credit_card', 0)]);
  eq([r.value, r.cards, r.noDate, r.undated, r.partial], [5000, [{ name: 'Card', owed: 0 }], [], [], false], 'nothing owed, confirmed');
  const bad = ml([dated('Cheque', 'checking', 5000), { ...undated('Card', 'credit_card', 0), balanceRaw: 'about 300' }]);
  eq([bad.unreadable, bad.noDate], [['Card'], []], 'unreadable text keeps its own message, and is named once');
});

const CHEQUE = ['Cheque', { balance: '5000.00', balance_updated: '2026-09-01' }];
const SHOP = { Card: [['2026-09-10', 'Shop', 'Groceries', -8000]] };

await section('the page: the reported card', async () => {
  const t = await card([CHEQUE, ['Card', { type: 'credit_card' }]], SHOP);
  ok(!/Credit card owed/.test(t), `8 000 of purchases must not read "owed R 0": ${t}`);
  ok(/1 account is left out: it has no balance date/.test(t), `the card says what is missing: ${t}`);
  ok(!/no balance yet/.test(t), 'in its own words');
});

await section('the page: a typed balance with no date', async () => {
  const t = await card([CHEQUE, ['Card', { type: 'credit_card', balance: '-1200.00' }]]);
  ok(/R 3 800/.test(t) && /Credit card owed R 1 200/.test(t), `counted: ${t}`);
  ok(/1 account has no balance date, so its balance may be old/.test(t), `and flagged: ${t}`);
  ok(!/no balance yet/.test(t), 'a typed balance is not "no balance yet"');
});

await section('the page: the only account, undated', async () => {
  const typed = await card([['Cheque', { balance: '5000.00' }]]);
  ok(/^Money left R 5 000/.test(typed), `the figure is kept: ${typed}`);
  ok(/1 account has no balance date, so its balance may be old/.test(typed), `with its caveat: ${typed}`);
  const blank = await card([['Cheque', {}]]);
  ok(/1 account is left out: it has no balance date/.test(blank), `nothing typed says why there is no figure: ${blank}`);
  ok(!/R 0/.test(blank), 'and prints no R 0');
});

console.log(`budget-money-left-no-date: ${checks} checks${failures.length ? `, ${failures.length} FAILED: ${failures.join(', ')}` : ''}`);
if (failures.length) process.exit(1);
console.log('PASS budget-money-left-no-date');
})();
