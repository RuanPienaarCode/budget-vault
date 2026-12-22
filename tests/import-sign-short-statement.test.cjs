'use strict';
/* A short statement does not get its + and − signs by guesswork
   (2026-12 audit, S5).

   Some banks print money OUT as a plus. The importer works that out from the
   balance column, which takes four balances (statement.js reconcileAmounts).
   So a first export of five rows was read correctly, and next week's three
   rows from the same bank were not: they came in with the file's own signs,
   ticked, as income. The two that were already in the vault did not look like
   duplicates either, because a duplicate is matched on the signed amount, so
   the same spending was then in the month twice, once each way.

   Two things settle it now, and neither is a guess:
     - rows already in this account say how this bank prints its amounts;
     - failing that, a file whose few balances cannot rule out the other
       reading asks, and Import rows waits for the answer.

   The real loader, import view and commit. Made-up accounts and rows.

     node tests/import-sign-short-statement.test.cjs */

const assert = require('assert');
const Module = require('module');
const path = require('path');

let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const eq = (a, b, m) => { assert.deepStrictEqual(a, b, m); checks++; };

const SRC = path.join(__dirname, '..', 'src') + path.sep;
const origLoad = Module._load;
Module._load = function (request, parent, ...rest) {
  if (parent && parent.filename && parent.filename.startsWith(SRC) && /(^|\/)modal(\.js)?$/.test(request)) {
    return { askFields: async () => null, askSplit: async () => null, confirmModal: async () => true,
      askRulesCleanup: async () => false, askBudgetReslice: async () => null };
  }
  return origLoad.call(this, request, parent, ...rest);
};
const { stubObsidian } = require('./helpers/harness.cjs');
stubObsidian();
const { mountFor, pinClock } = require('./helpers/figures.cjs');
const { signInVault } = require('../src/dedupe');
const { balanceReadings } = require('../src/statement');

const B = 'Budget';
const FILES = {
  [`${B}/Settings.md`]: '---\nmonth_start_day: 1\ncurrency: "R"\ncountry: za\n---\n',
  [`${B}/Accounts/Cheque.md`]: '---\ntype: checking\nbalance: 1.00\nbalance_updated: 2026-09-30\n---\n',
  [`${B}/Accounts/Other.md`]: '---\ntype: checking\nbalance: 1.00\nbalance_updated: 2026-09-30\n---\n',
};
const HEAD = 'Date,Description,Amount,Balance\n';
/* Money out printed as a plus: 5 000, less 100, 200, 300, 150 and 50. */
const FIRST = HEAD + '2026-11-02,BAKERY,100.00,4900.00\n2026-11-03,CHEMIST,200.00,4700.00\n'
  + '2026-11-04,GROCER,300.00,4400.00\n2026-11-05,BOOKSHOP,150.00,4250.00\n2026-11-06,CAFE,50.00,4200.00\n';

async function mount() {
  const m = await mountFor({ ...FILES }, { period: '2026-11', budgetFolder: B });
  const { ctx } = m;
  ctx.render = () => {}; ctx.switchView = () => {}; ctx.renderTransactions = () => {};
  m.open = async (csv, label = 'Cheque') => {
    await ctx.handleStatementFile({ name: 'statement.csv', async arrayBuffer() { return new TextEncoder().encode(csv).buffer; } });
    ctx.S.pendingImport.label = label;
    ctx.renderImportReview();
    ctx._toasts.length = 0;
    return ctx.S.pendingImport;
  };
  m.rows = p => p.items.map(i => `${i.desc}:${i.amount}:${i.dup ? 'dup' : i.include ? 'new' : 'off'}`).join(' ');
  m.banner = () => ctx.$('#impReconcile');
  m.button = () => ctx.$('#impCommit').disabled;
  m.month = (label = 'Cheque') => ((ctx.S.txFiles[`${label}/2026-11`] || {}).rows || []).map(r => `${r.desc}:${r.amount}`).join(' ');
  m.said = () => ctx._toasts.map(t => t.msg).join(' | ');
  m.answers = () => m.banner().querySelectorAll('button');
  return m;
}

(async () => {
  const unpin = pinClock('2026-11-29T10:00:00');
  try {
    /* 1. The report: five rows, then three from the same bank, two of them old. */
    {
      const m = await mount();
      const p1 = await m.open(FIRST);
      eq(p1.items.map(i => i.amount), [-100, -200, -300, -150, -50], 'five rows prove the sign themselves');
      await m.ctx.commitImport();
      const p2 = await m.open(HEAD + '2026-11-04,GROCER,300.00,4400.00\n2026-11-06,CAFE,50.00,4200.00\n2026-11-08,FLORIST,250.00,3950.00\n');
      eq(m.rows(p2), 'GROCER:-300:dup CAFE:-50:dup FLORIST:-250:new',
        'three rows from the same bank are read the way the first five were');
      eq(m.button(), false, 'nothing to ask: the account settled it');
      ok(/already in this account/.test(m.banner().textContent), `and the review says so: ${m.banner().textContent}`);
      eq(m.answers().map(b => b.getAttribute('aria-pressed')), ['false', 'true'], 'the reading it used is shown');
      m.answers()[0].click();
      eq(m.rows(p2), 'GROCER:300:new CAFE:50:new FLORIST:250:new', 'and the reader can overrule it');
      m.answers()[1].click();
      await m.ctx.commitImport();
      eq(m.month(), 'BAKERY:-100 CHEMIST:-200 GROCER:-300 BOOKSHOP:-150 CAFE:-50 FLORIST:-250', 'each payment is in the month once, as money out');
    }

    /* 2. Nothing to go by: the reader is asked, and nothing imports before that. */
    {
      const m = await mount();
      const p = await m.open(HEAD + '2026-11-04,GROCER,300.00,4400.00\n2026-11-08,FLORIST,250.00,4150.00\n');
      eq(m.button(), true, 'Import rows waits for the answer');
      eq(m.answers().length, 2, 'the review asks, with two answers');
      await m.ctx.commitImport();
      eq(m.month(), '', 'nothing is written while the question is open');
      ok(m.said().includes('does not show for certain'), `and Import says why: ${m.said()}`);

      m.answers()[1].click();
      eq(m.rows(p), 'GROCER:-300:new FLORIST:-250:new', '"money out is a plus" turns the signs round');
      eq(m.button(), false, 'and Import rows is available');
      m.answers()[0].click();
      eq(m.rows(p), 'GROCER:300:new FLORIST:250:new', 'the answer can be changed');
      m.answers()[1].click();
      m.ctx.renderImportReview();
      eq(m.rows(p), 'GROCER:-300:new FLORIST:-250:new', 'and drawing the review again does not turn them back');
      await m.ctx.commitImport();
      eq(m.month(), 'GROCER:-300 FLORIST:-250', 'the answer is what is written');
    }

    /* 3. A short statement whose balances leave only the ordinary reading is not held up. */
    {
      const m = await mount();
      const p = await m.open(HEAD + '2026-11-04,GROCER,-300.00,4400.00\n2026-11-08,FLORIST,-250.00,4150.00\n2026-11-09,REFUND,40.00,4190.00\n');
      eq(m.rows(p), 'GROCER:-300:new FLORIST:-250:new REFUND:40:new', 'the signs stand');
      eq(m.button(), false, 'with no question');
    }

    /* 4. An account whose rows match as printed is not held up either. */
    {
      const m = await mount();
      await m.open(HEAD + '2026-11-04,GROCER,-300.00,4400.00\n2026-11-08,FLORIST,-250.00,4150.00\n2026-11-09,REFUND,40.00,4190.00\n');
      await m.ctx.commitImport();
      const p = await m.open(HEAD + '2026-11-09,REFUND,40.00,4190.00\n');
      eq(m.rows(p), 'REFUND:40:dup', 'a single row is recognised');
      eq(m.button(), false, 'with no question');
      const q = await m.open(HEAD + '2026-11-10,KIOSK,20.00,4170.00\n');
      eq(m.button(), true, 'one row nobody has seen, with nothing to compare, is asked about');
      q.label = 'Other'; m.ctx.renderImportReview();
      eq(m.button(), true, 'on any account');
    }

    /* 5. The account's rows speak for a file with no balance column too; without them it is only warned about. */
    {
      const m = await mount();
      await m.open(FIRST);
      await m.ctx.commitImport();
      const NOBAL = 'Date,Description,Amount\n';
      const p = await m.open(NOBAL + '2026-11-05,BOOKSHOP,150.00\n2026-11-06,CAFE,50.00\n2026-11-08,FLORIST,250.00\n2026-11-09,REFUND,-40.00\n');
      eq(m.rows(p), 'BOOKSHOP:-150:dup CAFE:-50:dup FLORIST:-250:new REFUND:40:new', 'read the way the account says, refund included');
      p.label = 'Other'; m.ctx.renderImportReview();
      eq(m.rows(p), 'BOOKSHOP:150:new CAFE:50:new FLORIST:250:new REFUND:-40:new', 'on another account the signs go back to the file\'s own');
      eq(m.button(), false, 'and a file with no balance column is still told to spot-check, not stopped');

      /* One opposite row is not enough to turn a file round: it can be a refund whose payment is not here. */
      const q = await m.open(NOBAL + '2026-11-06,CAFE,50.00\n2026-11-09,SALARY,9000.00\n2026-11-10,KIOSK,-20.00\n');
      eq(m.rows(q), 'CAFE:50:new SALARY:9000:new KIOSK:-20:new', 'a lone match turns nothing round');
      eq([m.answers().length, m.button()], [2, true], 'it asks, and waits');
      m.answers()[0].click();
      eq([m.rows(q), m.button()], ['CAFE:50:new SALARY:9000:new KIOSK:-20:new', false], 'and the answer stands');
    }

    /* 6. An account already holding rows imported the wrong way round does not teach the mistake:
       the balances rule its reading out, so the reader is asked. */
    {
      const m = await mount();
      await m.open(HEAD + '2026-11-04,GROCER,300.00,4400.00\n2026-11-08,FLORIST,250.00,4150.00\n');
      m.answers()[0].click();
      await m.ctx.commitImport();
      eq(m.month(), 'GROCER:300 FLORIST:250', 'the wrong answer went in');
      await m.open(HEAD + '2026-11-08,FLORIST,250.00,4150.00\n2026-11-09,KIOSK,20.00,4130.00\n');
      eq(m.answers().length, 2, 'the next statement asks again');
      eq(m.button(), true, 'and waits');
    }

    /* 7. No account picked yet: the account is the first question, its rows may answer the second. */
    {
      const m = await mount();
      await m.open(HEAD + '2026-11-08,FLORIST,250.00,4150.00\n', '');
      eq(m.answers().length, 0, 'the signs are not asked about before the account');
      eq(m.button(), true, 'and Import rows is off');
    }

    /* 8. The two rules on their own. */
    const vault = rows => ({ txFiles: rows });
    const idx = require('../src/dedupe').buildIndex(vault({ a: { label: 'Cheque', rows: [
      { date: '2026-11-04', desc: 'GROCER', amount: -300 }, { date: '2026-11-05', desc: 'SWAP', amount: -80 }, { date: '2026-11-05', desc: 'SWAP', amount: 80 },
      { date: '2026-11-06', desc: 'CAFE', amount: -50 }] } }).txFiles);
    const it = (date, desc, amount0, more) => ({ date, desc, amount0, ...more });
    const G = it('2026-11-04', 'GROCER', 300), C = it('2026-11-06', 'CAFE', -50);
    eq(signInVault([G], idx, 'cheque'), { as: 'reversed', rows: 1 }, 'a row there with the other sign');
    eq(signInVault([G, { ...G }], idx, 'cheque'), { as: 'reversed', rows: 1 }, 'two identical lines cannot both be that one row');
    eq(signInVault([C], idx, 'cheque'), { as: 'asPrinted', rows: 1 }, 'a row there with the same sign');
    eq(signInVault([G, C], idx, 'cheque'), null, 'rows that disagree settle nothing');
    eq(signInVault([it('2026-11-05', 'SWAP', 80)], idx, 'cheque'), null, 'a payment and its refund, both there, settle nothing');
    eq(signInVault([C, it('2026-11-06', 'CAFE', 50)], idx, 'cheque'), null, 'nor do a payment and its refund both in the file');
    eq(signInVault([G], idx, 'other'), null, 'another account settles nothing');
    eq(signInVault([it('2026-11-04', 'GROCER', 300, { carry: true })], idx, 'cheque'), null, 'a carried balance is not a payment');

    const led = (...r) => r.map(([amount, balance]) => ({ amount, balance }));
    eq(balanceReadings(led([-300, 4400], [-250, 4150])), { asPrinted: true, reversed: false }, 'only one reading fits');
    eq(balanceReadings(led([300, 4400], [250, 4150])), { asPrinted: false, reversed: true }, 'only the other fits');
    eq(balanceReadings(led([250, 4400], [250, 4150])), { asPrinted: true, reversed: true }, 'equal amounts fit both, one in each direction');
    eq(balanceReadings(led([300, 4400])), { asPrinted: true, reversed: true }, 'one balance rules nothing out');
    eq(balanceReadings(led([300, 4400], [250, 4650]), { liability: true }), { asPrinted: false, reversed: true }, 'on a card the owed balance rises as money goes out');
  } finally { unpin(); }
  console.log(`PASS import-sign-short-statement (${checks} checks)`);
})().catch(e => { console.error(e); process.exit(1); });
