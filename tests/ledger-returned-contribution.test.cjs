'use strict';
/* A contribution that came straight back is not money set aside.

   THE DEFECT (B1). A debit order into a fund that the bank returns prints two
   rows on one account: the money out, and the same money back a day or two
   later. Filed under the fund's own category, the first counted as spending and
   as money set aside, and the second as a refund that gross spending never takes
   off. So one failed debit order for 10 000 read as 10 000 spent and 10 000
   saved, in a month in which neither happened. The Score netted it on one path
   and not on another, and saw it again when both rows were ticked Excluded.

   THE RULE. ledger.js returnedPairs stamps both rows `returned`, and the BUDGET,
   TREND and HOUSEHOLD lenses drop them: same savings- or investment-typed
   category, same account, equal and opposite, dated within PAIR_MAX_GAP_DAYS,
   each row used once and the nearest first. ACCOUNT and MERCHANT keep them: the
   balance did move, and the statement did print them.

   The letters are the design's own cases. C, D, E and C2 describe figures that
   must NOT move. Every figure here is made up.

     node tests/ledger-returned-contribution.test.cjs */
const assert = require('assert');
const { stubObsidian, makeCtx, loadInto } = require('./helpers/harness.cjs');
stubObsidian();
const ledger = require('../src/ledger');
const { stamp, tally, LENSES } = ledger;

/* Every case runs, so one run on the unfixed code shows which of them describe
   the fault and which describe a figure that was already right. */
const failed = [];
let checks = 0;
const check = (name, fn) => {
  checks++;
  try { fn(); } catch (e) { failed.push(`${name}\n      ${String(e.message).split('\n').filter(Boolean).slice(0, 14).join('\n      ')}`); }
};
const same = (a, b, m) => assert.deepStrictEqual(a, b, `${m}: got ${JSON.stringify(a)}, expected ${JSON.stringify(b)}`);

const types = { Salary: 'income', Food: 'expense', Fees: 'expense', Fund: 'investment', Rainy: 'savings', Loan: 'debt', Move: 'transfer' };
const env = { catType: c => types[c] || null, catKnown: c => c in types };
const row = (label, date, cat, amount, extra = {}) => ({ label, date, cat, amount, desc: cat, ...extra });
const BASE = [
  row('Cheque', '2026-11-23', 'Salary', 30000),
  row('Cheque', '2026-11-25', 'Food', -4000),
  row('Cheque', '2026-11-26', 'Fund', -2000),
];
const fig = (rows, lens = LENSES.BUDGET, e = env) => {
  const t = tally(stamp(rows, e), lens);
  return { spend: t.spend, setAside: t.setAside, refunds: t.refunds };
};
const F = (spend, setAside, refunds) => ({ spend, setAside, refunds });
const OUT = row('Cheque', '2026-12-01', 'Fund', -10000);
const BACK = row('Cheque', '2026-12-03', 'Fund', 10000);
const X = { excluded: true };
const both = (rows, want, m) => { same(fig(rows), want, `${m}, BUDGET`); same(fig(rows, LENSES.HOUSEHOLD), want, `${m}, HOUSEHOLD`); };

/* ---- the design's cases, at the ledger --------------------------------- */
check('A clean period', () => both(BASE, F(6000, 2000, 0), 'A'));
check('B bounce filed under the same category', () => {
  both([...BASE, OUT, BACK], F(6000, 2000, 0), 'B');
  const t = tally(stamp([...BASE, OUT, BACK], env), LENSES.TREND);
  same([t.spend, t.byCat.Fund], [6000, -2000], 'B, TREND: spend and the fund');
});
check('C return filed under Fees is not guessed at', () =>
  same(fig([...BASE, OUT, { ...BACK, cat: 'Fees' }]), F(16000, 12000, 10000), 'C'));
check('D a real drawdown stays', () =>
  same(fig([...BASE, row('Cheque', '2026-12-05', 'Fund', 5500)]), F(6000, 2000, 5500), 'D'));
check('E the fund\'s own receiving leg stays', () =>
  same(fig([...BASE, row('Unit trust', '2026-11-27', 'Fund', 2000)]), F(6000, 2000, 2000), 'E'));
check('F equal contribution and drawdown within the window read as nothing set aside', () =>
  same(fig([...BASE, row('Cheque', '2026-11-28', 'Fund', 2000)]), F(4000, 0, 0), 'F'));
check('H both rows Excluded: the Score agrees', () => {
  const rows = [...BASE, { ...OUT, ...X }, { ...BACK, ...X }];
  both(rows, F(6000, 2000, 0), 'H');
});
check('C2 return under Fees, both Excluded: why "exclude both" is never offered', () => {
  const rows = [...BASE, { ...OUT, ...X }, { ...BACK, cat: 'Fees', ...X }];
  same(fig(rows), F(6000, 2000, 0), 'C2, BUDGET');
  same(fig(rows, LENSES.HOUSEHOLD), F(16000, 12000, 10000), 'C2, HOUSEHOLD');
});
check('C3 re-filed under the fund, not excluded', () => both([...BASE, OUT, { ...BACK, cat: 'Fund' }], F(6000, 2000, 0), 'C3'));
check('C4 re-filed and both Excluded', () => both([...BASE, { ...OUT, ...X }, { ...BACK, cat: 'Fund', ...X }], F(6000, 2000, 0), 'C4'));

/* ---- the edges of the rule --------------------------------------------- */
const returnedOf = rows => stamp(rows, env).map(s => !!s.returned);
check('the window is five days, both ways round, and no more', () => {
  same(returnedOf([OUT, { ...BACK, date: '2026-12-06' }]), [true, true], 'five days');
  same(returnedOf([OUT, { ...BACK, date: '2026-12-07' }]), [false, false], 'six days');
  same(returnedOf([OUT, { ...BACK, date: '' }]), [false, false], 'no date, no pair');
});
check('one return takes one debit, the nearest, whatever the row order', () => {
  const near = { ...OUT, date: '2026-12-02' };
  same(returnedOf([OUT, near, BACK]), [false, true, true], 'nearest, in order');
  same(returnedOf([BACK, near, OUT]), [true, true, false], 'nearest, reversed');
});
check('only savings- and investment-typed categories, only one account', () => {
  for (const cat of ['Food', 'Loan', 'Salary', 'Move', '', 'No such file']) {
    same(returnedOf([{ ...OUT, cat }, { ...BACK, cat }]), [false, false], `category "${cat}"`);
  }
  same(returnedOf([{ ...OUT, cat: 'Rainy' }, { ...BACK, cat: 'Rainy' }]), [true, true], 'a savings category');
  same(returnedOf([OUT, { ...BACK, cat: 'Rainy' }]), [false, false], 'two set-aside categories are two categories');
  same(returnedOf([OUT, { ...BACK, label: 'Unit trust' }]), [false, false], 'two accounts');
  same(returnedOf([OUT, { ...BACK, amount: 9999.99 }]), [false, false], 'a cent short');
});
check('a split\'s rows never pair', () => {
  same(returnedOf([{ ...OUT, split: 'part' }, BACK]), [false, false], 'a part');
  same(returnedOf([{ ...OUT, split: 'parent', excluded: true }, BACK]), [false, false], 'a superseded parent');
});
check('ACCOUNT and MERCHANT keep both rows', () => {
  for (const lens of [LENSES.ACCOUNT, LENSES.MERCHANT]) {
    const t = tally(stamp([OUT, BACK], env), lens);
    same([t.count, t.inflow, t.outflow], [2, 10000, -10000], lens.name);
  }
});
check('a returned debit from an earmarked account is not spending a fund paid for', () => {
  const e = { ...env, earmarkedLabels: new Set(['Cheque']) };
  same(tally(stamp([OUT, BACK], e), LENSES.BUDGET).fundedFromSavings, { spend: 0, count: 0 }, 'bounce');
  same(tally(stamp([OUT], e), LENSES.BUDGET).fundedFromSavings, { spend: 10000, count: 1 }, 'control: one that went through');
});

/* ---- G and the app's own env -------------------------------------------- */
const B = 'Budget';
const HEAD = '\n| Date | Description | Category | Amount | Excluded | Note |\n|---|---|---|---:|---|---|\n';
const month = rows => `---\ntags: [finance, finance/budget, finance/budget/transactions]\n---\n${HEAD}${rows.map(r =>
  `| ${r[0]} | ${r[1]} | ${r[2]} | ${r[3].toFixed(2)} | ${r[4] || ''} |  |\n`).join('')}`;
const cat = type => `---\ntype: ${type}\ncolor: "#888888"\n---\n`;
const FILES = {
  [`${B}/Settings.md`]: '---\nmonth_start_day: 23\ncurrency: "R"\ncountry: za\n---\n',
  [`${B}/Categories/Salary.md`]: cat('income'),
  [`${B}/Categories/Food.md`]: cat('expense'),
  [`${B}/Categories/Fund.md`]: cat('investment'),
  [`${B}/Accounts/Cheque.md`]: '---\ntype: checking\nbalance: 100.00\nbalance_updated: 2026-12-31\n---\n',
  [`${B}/Transactions/Cheque/2026-11.md`]: month([
    ['2026-11-23', 'Pay', 'Salary', 30000], ['2026-11-25', 'Shop', 'Food', -4000], ['2026-11-26', 'Fund order', 'Fund', -2000]]),
  [`${B}/Transactions/Cheque/2026-12.md`]: month([
    ['2026-12-20', 'Fund order', 'Fund', -10000], ['2026-12-23', 'Pay', 'Salary', 30000], ['2026-12-24', 'Fund order returned', 'Fund', 10000]]),
};

(async () => {
  const ctx = makeCtx(FILES, { settings: { month_start_day: 23 } });
  const S = await loadInto(ctx);
  const P1 = ['2026-11-23', '2026-12-22'], P2 = ['2026-12-23', '2027-01-22'];
  const sum = ([a, b]) => { const s = ctx.summaryInRange(a, b); return F(s.spend, s.setAside, s.refunds); };

  check('G the return lands after payday: both periods drop their half', () => {
    same(sum(P1), F(6000, 2000, 0), 'G, the debit\'s period');
    same(sum(P2), F(0, 0, 0), 'G, the return\'s period');
  });
  check('G the pairing does not depend on how much of the vault a caller stamps', () => {
    const dec = Object.values(S.txFiles).find(f => f.month === '2026-12');
    /* What the exporters and the phone list do: copies of a few rows, each
       carrying the vault row it came from, stamped with ctx.ledgerEnv(). */
    const one = r => [{ ...r, label: 'Cheque', _row: r }];
    same(stamp(one(dec.rows[0]), ctx.ledgerEnv())[0].returned, true, 'the debit alone');
    same(stamp(one(dec.rows[2]), ctx.ledgerEnv())[0].returned, true, 'the return alone');
    same(stamp(one(dec.rows[1]), ctx.ledgerEnv())[0].returned, false, 'the salary between them');
    same(ctx.ledger('2026-12-20', '2026-12-20').map(s => s.returned), [true], 'a one-day window');
  });
  check('an unsaved edit moves the figure at once: nothing is remembered', () => {
    const back = Object.values(S.txFiles).find(f => f.month === '2026-12').rows[2];
    back.cat = 'Food';
    same(sum(P1), F(16000, 12000, 0), 'filed elsewhere, the debit counts again');
    back.cat = 'Fund';
    same(sum(P1), F(6000, 2000, 0), 'filed back, it does not');
  });

  if (failed.length) {
    console.error(`FAIL — ${failed.length} of ${checks} returned-contribution cases:\n  - ${failed.join('\n  - ')}`);
    process.exit(1);
  }
  console.log(`PASS — a returned contribution is neither spent nor set aside, across periods and Excluded rows (${checks} cases).`);
})().catch(e => { console.error(e); process.exit(1); });
