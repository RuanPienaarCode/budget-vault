'use strict';
/* The Budget page's summary cards: "Left to budget" is gone as a card.

   Its remainder (income less the whole plan, as printed) moved under Total
   budgeted as a line of its own, and the third card is now MONEY LEFT: the
   household's transaction accounts less what it owes on its credit cards, as of
   today (src/money-left.js — read its header for the rule and where each part
   comes from).

   1. The pure function: positive, negative (into the card), zero, a card with
      nothing owed, a card in credit, every kind of account that is NOT in it
      (cash, savings, investment, other, budget:false, another currency), the
      live (implied) balance the Accounts page leads with, an unreadable balance
      (partial, never a silent zero), no transaction account at all.
   2. The printing: the parts under the figure add up to it as printed, and a
      real remainder that rounds to nothing keeps its cents.
   3. The page: the Total budgeted line (left to allocate / over-allocated /
      fully allocated) is the old tile's remainder; the Money left card draws the
      figure, one line per account, the card, and says it is a balance as of
      today.

   Synthetic households; every figure is typed into the fixture.

     node tests/budget-money-left.test.cjs */
const assert = require('assert');
const { moneyLeft, printedMoneyLeft, allocationState } = require('../src/money-left');
const { reconcile } = require('../src/reconcile');
const { liveBalance, printedRemainder } = require('../src/figures');
const { B, tx, base, account, find, textOf, hasClass, pinClock, mountFor } = require('./helpers/dash-audit.cjs');

let checks = 0;
const failures = [];
const eq = (a, b, m) => { assert.deepStrictEqual(a, b, m); checks++; };
const ok = (c, m) => { assert.ok(c, m); checks++; };
async function section(id, fn) {
  try { await fn(); console.log(`  ok   ${id}`); } catch (e) { failures.push(id); console.log(`  FAIL ${id}: ${e.message}`); }
}

const TODAY = '2026-12-04';
const acct = (name, type, balance, extra = {}) => ({ name, type, balance, balance_updated: '2026-12-01', in_budget: true, ...extra });
const ml = (accounts, opts = {}) => moneyLeft(accounts, { home: 'R', today: TODAY, ...opts });

/* ---- 1. the pure function ---- */
(async () => {
await section('positive: transaction account less the card', () => {
  const r = ml([acct('Cheque', 'checking', 5000), acct('Card', 'credit_card', -1200)]);
  eq(r.value, 3800, 'R5 000 less R1 200 owed');
  eq(r.accounts, [{ name: 'Cheque', balance: 5000 }], 'the account, by name');
  eq(r.cards, [{ name: 'Card', owed: 1200 }], 'owed is a positive amount');
  eq([r.checking, r.owed, r.partial, r.hasChecking], [5000, 1200, false, true], 'the parts');
});

await section('negative: gone into the card', () => {
  const r = ml([acct('Cheque', 'checking', 1000), acct('Card', 'credit_card', -1800)]);
  eq(r.value, -800, 'R1 000 less R1 800 owed is R800 over');
  const p = printedMoneyLeft(r);
  eq([p.sign, p.magnitude, p.decimals], ['over', 800, 0], 'printed as an amount over');
});

await section('zero: the balance exactly pays the card', () => {
  const r = ml([acct('Cheque', 'checking', 1000), acct('Card', 'credit_card', -1000)]);
  eq(r.value, 0, 'nothing left, nothing over');
  eq(printedMoneyLeft(r).sign, 'zero', 'and neither word is used');
});

await section('a card with nothing owed, and a card in credit, take nothing off', () => {
  const none = ml([acct('Cheque', 'checking', 700), acct('Card', 'credit_card', 0)]);
  eq([none.value, none.owed, none.cards], [700, 0, [{ name: 'Card', owed: 0 }]], 'a zero card is still a card');
  const credit = ml([acct('Cheque', 'checking', 700), acct('Card', 'credit_card', 300)]);
  eq([credit.value, credit.owed], [700, 0], 'a credit on the card is not money in the bank (worth().fromAccounts rule)');
  const noCard = ml([acct('Cheque', 'checking', 700)]);
  eq([noCard.value, noCard.cards, printedMoneyLeft(noCard).owed], [700, [], null], 'no card: no owed line at all');
});

await section('only transaction accounts and cards count', () => {
  const r = ml([
    acct('Cheque', 'checking', 1000),
    acct('Wallet', 'cash', 400),
    acct('Pot', 'savings', 9000),
    acct('Shares', 'investment', 7000),
    acct('Misc', 'other', 300),
    acct('Business', 'checking', 5000, { in_budget: false }),
    acct('Business card', 'credit_card', -999, { in_budget: false }),
    acct('Euro cheque', 'checking', 2000, { currency: '€' }),
    acct('Euro card', 'credit_card', -888, { currency: '€' }),
    acct('Conflicted', 'checking', 3000, { currency_conflict: true }),
    acct('Card', 'credit_card', -100),
  ]);
  eq(r.accounts.map(x => x.name), ['Cheque'], 'cash, savings, investment, other, budget:false and foreign are out');
  eq(r.cards.map(x => x.name), ['Card'], 'so are the cards that are out of the budget or in another currency');
  eq(r.value, 900, '1 000 less 100');
  const typed = ml([acct('Cheque', 'Checking ', 100), acct('Card', ' CREDIT_CARD', -40)]);
  eq(typed.value, 60, 'the type is folded like every other reader of it (accountType)');
  ok(ml([acct('Cheque', 'checking', 1, { in_budget: undefined })]).hasChecking, 'an absent budget flag is in the budget (load.js defaults it true; only `false` opts out)');
});

await section('it is the balance the Accounts page leads with', () => {
  const a = acct('Cheque', 'checking', 1000, { balance_updated: '2026-11-01' });
  const rows = [{ date: '2026-11-10', amount: -200, desc: 'Shop' }, { date: '2026-11-20', amount: 50, desc: 'Refund' }];
  const rec = reconcile(a, rows, TODAY);
  eq(rec.state, 'drift', 'premise: the account has drifted from its stated figure');
  eq(rec.implied, 850, 'premise: implied balance');
  const viaRows = ml([a], { rowsOf: () => rows });
  eq(viaRows.value, liveBalance(a, rec), 'the same figure figures.js liveBalance hands the Accounts page');
  const viaVerdicts = ml([a], { verdicts: new Map([[a, rec]]) });
  eq(viaVerdicts.value, 850, 'and the same when the caller hands over its own verdicts (bookFigures().reconciled)');
  const clean = ml([acct('Cheque', 'checking', 1000, { balance_updated: '2026-11-01' })], { rowsOf: () => [] });
  eq(clean.value, 1000, 'no rows since the statement: the stated balance');
  const future = ml([a], { rowsOf: () => [{ date: '2026-12-20', amount: -500 }] });
  eq(future.value, 1000, 'a row dated ahead of today is not in it (reconcile leaves scheduled rows out)');
});

await section('an unreadable balance makes the figure partial, never zero', () => {
  const part = ml([acct('Cheque', 'checking', 2000), acct('Old', 'checking', 0, { balanceRaw: 'about 300' }), acct('Card', 'credit_card', -500)]);
  eq([part.value, part.partial, part.unreadable], [1500, true, ['Old']], 'the readable parts, flagged partial, the account named');
  const card = ml([acct('Cheque', 'checking', 2000), acct('Card', 'credit_card', 0, { balanceRaw: 'n/a' })]);
  eq([card.value, card.partial, card.unreadable], [2000, true, ['Card']], 'an unreadable CARD is unknown owed, so the figure is partial too');
  const only = ml([acct('Old', 'checking', 0, { balanceRaw: 'about 300' })]);
  eq([only.value, only.hasChecking, only.partial], [null, true, true], 'nothing readable to add up: no figure at all, not R 0');
  eq(printedMoneyLeft(only), null, 'and nothing to print');
  const real = ml([acct('Cheque', 'checking', 1234.56, { balanceRaw: '1 234,56' })]);
  eq(real.partial, false, '"1 234,56" is real money that merely fails the strict test (balanceReadable)');
});

await section('no transaction account in the budget', () => {
  const r = ml([acct('Wallet', 'cash', 100), acct('Card', 'credit_card', -50), acct('Business', 'checking', 10, { in_budget: false })]);
  eq([r.hasChecking, r.value, r.partial], [false, null, false], 'a card and cash do not make a figure');
  eq(ml([]).hasChecking, false, 'an empty book too');
  eq(ml(undefined).value, null, 'and a missing list');
});

/* ---- 2. the printing ---- */
await section('the parts under the figure add up to it as printed', () => {
  const sets = [
    [[100.5, 200.5], 50.5], [[10.4, 10.4, 10.4], 0], [[999.5, 0.5], 1000.5], [[333.33, 333.33, 333.34], 100],
    [[1200.6], 2000.5], [[-200.4, 100.4], 0.4], [[700.5], 300.5], [[0.49], 0],
  ];
  for (const [bals, owed] of sets) {
    const r = ml([...bals.map((b, i) => acct(`A${i}`, 'checking', b)), acct('Card', 'credit_card', -owed)]);
    const p = printedMoneyLeft(r);
    const sum = p.accounts.reduce((t, x) => t + x.amount, 0) - p.owed;
    const printed = p.sign === 'over' ? -p.magnitude : p.magnitude;
    eq(Math.round(sum * 100) / 100, printed, `${JSON.stringify(bals)} less ${owed}: the printed parts add to the printed figure`);
  }
});

await section('a real remainder that rounds to nothing keeps its cents', () => {
  const left = printedMoneyLeft(ml([acct('Cheque', 'checking', 1000.3), acct('Card', 'credit_card', -1000)]));
  eq([left.sign, left.magnitude, left.decimals], ['left', 0.3, 2], 'R0,30 left prints to the cent, not as "R 0"');
  const over = printedMoneyLeft(ml([acct('Cheque', 'checking', 1000), acct('Card', 'credit_card', -1000.3)]));
  eq([over.sign, over.magnitude, over.decimals], ['over', 0.3, 2], 'R0,30 over, likewise');
});

await section('the Total budgeted line says what the old tile said', () => {
  eq(allocationState(printedRemainder(40982, 40950)), 'left', 'income above the plan: left to allocate');
  eq(allocationState(printedRemainder(1000, 1120)), 'over', 'plan above income: over-allocated');
  eq(allocationState(printedRemainder(1000, 1000)), 'fully', 'exactly equal: fully allocated');
  eq(allocationState(printedRemainder(1000, 1000 + 1e-12)), 'fully', 'float dust is not an amount');
  eq(allocationState(printedRemainder(1000.3, 1000.1)), 'left', 'a real R0,20 still reads as left');
  eq(allocationState(printedRemainder(1000.1, 1000.3)), 'over', '... or over');
  eq(allocationState(null), 'fully', 'no remainder to speak of');
});

/* ---- 3. the page ---- */
const budget = rows => '---\nkind: budget\n---\n\n| Category | Type | Amount | Notes |\n|---|---|---:|---|\n'
  + rows.map(([c, t, a]) => `| ${c} | ${t} | ${a.toFixed(2)} |  |\n`).join('');
async function strip(rows, accounts) {
  const unpin = pinClock('2026-09-20');
  try {
    const files = { ...base(), [`${B}/Budgets/2026-09.md`]: budget(rows) };
    for (const [name, fm] of accounts) files[`${B}/Accounts/${name}.md`] = account(name, fm);
    const M = await mountFor(files, { period: '2026-09' });
    M.ctx.switchView = () => {};
    M.ctx.renderBudgets();
    const top = M.nodes.get('#budTotalsTop'), bottom = M.nodes.get('#budTotalsBottom');
    const tiles = n => find(n, x => hasClass(x, 'bud-total'));
    const fig = (n, f) => find(n, x => x.attrs && x.attrs['data-fig'] === f);
    return { top, bottom, tiles: tiles(top), tilesBottom: tiles(bottom), fig: f => fig(top, f), figBottom: f => fig(bottom, f), text: textOf(top) };
  } finally { unpin(); }
}
const PLAN = [['Salary', 'income', 1000], ['Groceries', 'expense', 700]];
const ACCOUNTS = [
  ['Cheque', { balance: '4000.00', balance_updated: '2026-09-01' }],
  ['Card', { type: 'credit_card', balance: '-1500.00', balance_updated: '2026-09-01' }],
  ['Pot', { type: 'savings', balance: '9000.00', balance_updated: '2026-09-01' }],
  ['Wallet', { type: 'cash', balance: '100.00', balance_updated: '2026-09-01' }],
  ['Side', { balance: '7000.00', budget: 'false', balance_updated: '2026-09-01' }],
];

await section('the page: four cards, the third is Money left', async () => {
  const s = await strip(PLAN, ACCOUNTS);
  eq(s.tiles.length, 4, 'income, budgeted, money left, spent');
  eq(s.tilesBottom.length, 4, 'the same four under the table');
  ok(!/Left to budget/.test(s.text), 'no card is called Left to budget any more');
  const third = textOf(s.tiles[2]);
  ok(/^Money left/.test(third), `the third card: ${third}`);
  const v = s.fig('bud-money-left');
  eq(v.length, 1, 'the figure is named');
  eq(textOf(v[0]).replace(/\s/g, ''), 'R2500', 'R4 000 in the cheque account less R1 500 on the card');
  eq(s.figBottom('bud-money-left').length, 1, 'and drawn under the table too');
});

await section('the page: the lines under the figure', async () => {
  const s = await strip(PLAN, ACCOUNTS);
  const lines = ['bud-left-account', 'bud-left-owed', 'bud-left-after', 'bud-left-asof'].map(f => s.fig(f).map(n => textOf(n).replace(/[\u00a0\u202f]/g, ' ')));
  eq(lines[0], ['Cheque R 4 000'], 'one line per counted account, by name — and not the savings, cash or budget:false ones');
  eq(lines[1], ['− Credit card owed R 1 500'], 'what is owed on the card');
  eq(lines[2], ['after the card is paid'], 'positive: the figure is after the card');
  eq(lines[3], ['Balances as of today, not this period'], 'the card says it is not a period figure');
});

await section('the page: over into the card', async () => {
  const s = await strip(PLAN, [
    ['Cheque', { balance: '1000.00', balance_updated: '2026-09-01' }],
    ['Card', { type: 'credit_card', balance: '-1800.00', balance_updated: '2026-09-01' }]]);
  const third = textOf(s.tiles[2]).replace(/[\u00a0\u202f]/g, ' ');
  ok(/^Over by R 800/.test(third), `label then magnitude: ${third}`);
  ok(/into the credit card/.test(third), 'and where it went');
  const v = s.fig('bud-money-left')[0];
  ok(hasClass(v, 'over'), 'in the danger ink');
  ok(!hasClass(v, 'is-pos'), 'and not the gradient');
  ok(hasClass(s.tiles[2], 'is-over'), 'the whole card is marked over, so the label takes the danger ink too');
  ok(/\.bud-total-left\.is-over \.bud-total-l \{[^}]*--color-danger-ink/.test(require('fs').readFileSync(require('path').join(__dirname, '../src/statement/budget.css'), 'utf8')), 'and the stylesheet paints that label in danger ink');
});

await section('the page: partial and absent', async () => {
  const part = await strip(PLAN, [...ACCOUNTS, ['Old', { balance: '0', balance_updated: '2026-09-01' }]].map(([n, fm]) => (n === 'Old' ? [n, { ...fm, balance: 'about 300' }] : [n, fm])));
  const t = textOf(part.tiles[2]).replace(/[\u00a0\u202f]/g, ' ');
  ok(/1 account has no balance yet/.test(t), `partial says so: ${t}`);
  ok(/R 2 500/.test(t), 'beside the part it could add up');
  const none = await strip(PLAN, [['Wallet', { type: 'cash', balance: '100.00', balance_updated: '2026-09-01' }]]);
  const nt = textOf(none.tiles[2]).replace(/[\u00a0\u202f]/g, ' ');
  ok(/No transaction account in the budget/.test(nt), `no account: ${nt}`);
  eq(none.fig('bud-money-left').length, 0, 'and no figure');
});

await section('the page: the Total budgeted line', async () => {
  const noAccounts = [];
  const left = await strip([['Salary', 'income', 1000], ['Groceries', 'expense', 968]], noAccounts);
  const l = textOf(left.fig('bud-unallocated')[0]).replace(/[\u00a0\u202f]/g, ' ');
  eq(l, 'R 32 left to allocate', 'income above the plan');
  ok(hasClass(left.fig('bud-unallocated')[0], 'text-success'), 'in the success colour');
  const budgeted = textOf(left.tiles[1]).replace(/[\u00a0\u202f]/g, ' ');
  ok(budgeted.indexOf('left to allocate') < budgeted.indexOf('% of planned income'), `directly under the figure, before the percentage: ${budgeted}`);
  const over = await strip([['Salary', 'income', 1000], ['Groceries', 'expense', 1120]], noAccounts);
  eq(textOf(over.fig('bud-unallocated')[0]).replace(/[\u00a0\u202f]/g, ' '), 'R 120 over-allocated', 'plan above income');
  ok(hasClass(over.fig('bud-unallocated')[0], 'text-danger'), 'in the danger colour');
  const exact = await strip([['Salary', 'income', 1000], ['Groceries', 'expense', 1000]], noAccounts);
  eq(textOf(exact.fig('bud-unallocated')[0]), 'Fully allocated', 'exactly equal');
  const cents = await strip([['Salary', 'income', 1000.3], ['Groceries', 'expense', 1000.1]], noAccounts);
  eq(textOf(cents.fig('bud-unallocated')[0]).replace(/[\u00a0\u202f]/g, ' '), 'R 0,20 left to allocate', 'a real remainder keeps its cents');
});

console.log(`budget-money-left: ${checks} checks${failures.length ? `, ${failures.length} FAILED: ${failures.join(', ')}` : ''}`);
if (failures.length) process.exit(1);
console.log('PASS budget-money-left');
})();
