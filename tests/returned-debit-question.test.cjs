'use strict';
/* "Returned debit order?" on Transactions: asked, never assumed.

   A savings debit order the bank returned is left out of the figures when both
   rows sit under the fund's category (tests/ledger-returned-contribution
   .test.cjs). A return a rule filed under fees, or one nobody has filed, is not
   guessed at: the amounts may match by chance, and cancelling a real refund
   silently would be the app correcting rather than arguing. So the row carries
   a question, and only a yes changes anything.

   Pinned here, over the real loader, the real page and the bytes Save writes:
     1. which rows are asked about, and which are not;
     2. asking moves no figure, and neither does saying no;
     3. yes changes ONE cell of ONE row, the category, through the page's own
        Save, and teaches or corrects no rule;
     4. the question goes when the answer no longer fits, without a dialog;
     4b. an edit by hand, to either row, brings the question or takes it away;
     5. a vault re-read while the dialog is open is not written to;
     5b. the rows a Dashboard figure opens on leave out the pair it left out;
     6. the phone layout asks the same question, on the row and in its sheet.
   Every row is made up.

     node tests/returned-debit-question.test.cjs */
const assert = require('assert');
const Module = require('module');
const path = require('path');
let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const eq = (a, b, m) => { assert.deepStrictEqual(a, b, m); checks++; };

const SRC = path.join(__dirname, '..', 'src') + path.sep;
const asked = [];
let answer = false, during = null;
const origLoad = Module._load;
Module._load = function (request, parent, ...rest) {
  if (parent && parent.filename && parent.filename.startsWith(SRC) && /(^|\/)modal(\.js)?$/.test(request)) {
    return {
      askFields: async () => null, askSplit: async () => null, askRulesCleanup: async () => false, askBudgetReslice: async () => null,
      confirmModal: async (_app, opts) => { asked.push(opts); if (during) await during(); return answer; },
    };
  }
  return origLoad.call(this, request, parent, ...rest);
};
const { stubObsidian } = require('./helpers/harness.cjs');
stubObsidian();
const { mountFor, pinClock } = require('./helpers/figures.cjs');
const { suspectedReturns, returnedPairs } = require('../src/ledger');
const { installDom } = require('./helpers/dom-stub.cjs');
installDom();
let phone = false;
global.window = global.window || {};
global.window.matchMedia = q => ({ matches: phone && /max-width:\s*600px/.test(q), addEventListener() {}, removeEventListener() {} });

/* ---- 1a. which rows, at the ledger -------------------------------------- */
{
  const types = { Fund: 'investment', Rainy: 'savings', Fees: 'expense', Food: 'expense' };
  const catType = c => types[c] || null;
  const row = (label, date, cat, amount, extra = {}) => ({ label, date, cat, amount, desc: 'x', ...extra });
  const OUT = row('Cheque', '2026-12-01', 'Fund', -10000);
  const BACK = row('Cheque', '2026-12-03', 'Fees', 10000);
  const ask = (...rows) => {
    const m = suspectedReturns(rows, catType, returnedPairs(rows, catType));
    return rows.map(r => (m.has(r) ? rows.indexOf(m.get(r)) : null)).filter(v => v !== null);
  };
  eq(ask(OUT, BACK), [0], 'filed under Fees: asked, and it names the debit');
  eq(ask(OUT, { ...BACK, cat: '' }), [0], 'filed under nothing: asked');
  eq(ask(OUT, { ...BACK, cat: 'Rainy' }), [0], 'filed under another set-aside category: asked');
  eq(ask({ ...OUT, excluded: true }, { ...BACK, excluded: true }), [0], 'both Excluded: asked, because the Score still counts the debit');
  eq(ask(OUT, { ...BACK, date: '2026-12-01' }), [0], 'the same day: asked');
  eq(ask(OUT, { ...BACK, cat: 'Fund' }), [], 'already under the fund: the rule has it, nothing to ask');
  eq(ask(OUT, { ...BACK, date: '2026-11-30' }), [], 'money that came in BEFORE the debit is not its return');
  eq(ask(OUT, { ...BACK, date: '2026-12-07' }), [], 'six days later is not asked about');
  eq(ask(OUT, { ...BACK, label: 'Unit trust' }), [], 'another account is the fund\'s own receiving leg');
  eq(ask(OUT, { ...BACK, amount: 9950 }), [], 'a different amount is not asked about');
  eq(ask({ ...OUT, cat: 'Food' }, BACK), [], 'an ordinary refund is not asked about');
  eq(ask(OUT, { ...BACK, split: 'part' }), [], 'a split\'s part is not asked about');
  eq(ask(OUT, { ...BACK, cat: 'Fund' }, BACK), [], 'one debit already returned does not claim a second row');
  eq(ask(OUT, BACK, { ...BACK, date: '2026-12-02' }), [0], 'one debit asks about one row');
}

const B = 'Budget';
const MONTH = `${B}/Transactions/Cheque/2026-12.md`;
const RULES = `${B}/Data/Categorisation Rules.csv`;
const HEAD = '---\naccount: "Cheque"\nmonth: 2026-12\n---\n\n| Date | Description | Category | Amount | Excluded | Note |\n|---|---|---|---:|---|---|\n';
const line = (date, desc, cat, amount) => `| ${date} | ${desc} | ${cat} | ${amount.toFixed(2)} |  |  |\n`;
const cat = type => `---\ntype: ${type}\ncolor: "#888888"\n---\n`;
const FILES = (backCat = 'Fees') => ({
  [`${B}/Settings.md`]: '---\nmonth_start_day: 1\ncurrency: "R"\ncountry: za\n---\n',
  [`${B}/Categories/Salary.md`]: cat('income'),
  [`${B}/Categories/Food.md`]: cat('expense'),
  [`${B}/Categories/Fees.md`]: cat('expense'),
  [`${B}/Categories/Fund.md`]: cat('investment'),
  [`${B}/Accounts/Cheque.md`]: '---\ntype: checking\nbalance: 1.00\nbalance_updated: 2026-12-31\n---\n',
  [RULES]: 'pattern,category,why\nFUND ORDER RETURNED,Fees,\n',
  [MONTH]: HEAD + line('2026-12-01', 'Pay', 'Salary', 30000) + line('2026-12-02', 'Shop', 'Food', -4000)
    + line('2026-12-05', 'FUND ORDER', 'Fund', -10000) + line('2026-12-07', 'FUND ORDER RETURNED', backCat, 10000),
});
const walk = (n, f, out = []) => { for (const c of n.children || []) { if (c.nodeType === 1) { if (f(c)) out.push(c); walk(c, f, out); } } return out; };
const chips = host => walk(host, e => e.tagName === 'BUTTON' && /Returned debit order\?/.test(e.textContent));
const tick = () => new Promise(r => setTimeout(r, 0));

(async () => {
  const unpin = pinClock('2026-12-22');
  const mount = async backCat => {
    const m = await mountFor(FILES(backCat), { period: '2026-12', budgetFolder: B });
    asked.length = 0; answer = false; during = null;
    m.ctx.renderTransactions();
    m.back = () => Object.values(m.ctx.S.txFiles)[0].rows.find(r => r.amount === 10000);
    m.disk = p => m.ctx.vault._store.get(p);
    m.figures = () => { const s = m.ctx.periodSummary('2026-12'); return [s.spend, s.setAside, s.refunds]; };
    m.press = async () => { chips(m.ctx.$('#txTable'))[0]._fire('click'); await tick(); await tick(); };
    return m;
  };

  /* ---- 1b, 2. asked on the one row; asking and "no" change nothing ------- */
  {
    const m = await mount();
    const found = chips(m.ctx.$('#txTable'));
    eq(found.length, 1, 'one row on the page is asked about');
    ok(/FUND ORDER RETURNED/.test(found[0].getAttribute('aria-label')), 'the chip\'s name says which row it is on');
    eq(m.figures(), [14000, 10000, 10000], 'asking moves no figure');
    await m.press();
    eq(asked.length, 1, 'pressing it asks');
    ok(/Fund/.test(asked[0].message) && /Fees/.test(asked[0].message), `the question names both categories: ${asked[0].message}`);
    ok(/10 000/.test(asked[0].message.replace(/\u00a0/g, ' ')), 'and the amount');
    eq(asked[0].primary, 'cancel', 'the safe answer is the one drawn as the default');
    eq([m.back().cat, m.figures(), Object.values(m.ctx.S.txFiles)[0].dirty === true], ['Fees', [14000, 10000, 10000], false], '"no" changes nothing');
    eq(chips(m.ctx.$('#txTable')).length, 1, 'and the question stays, for a reader who was not sure');
  }

  /* ---- 3. yes: one cell, by the page's Save, and no rule ------------------ */
  for (const from of ['Fees', '']) {
    const m = await mount(from);
    const rules = m.disk(RULES), before = m.disk(MONTH);
    answer = true;
    await m.press();
    eq(asked.length, 1, `from "${from}": one question, and none about a rule`);
    eq(m.back().cat, 'Fund', 'the row is filed under the debit\'s category');
    eq(m.figures(), [4000, 0, 0], 'neither spent, set aside nor refunded');
    eq(chips(m.ctx.$('#txTable')).length, 0, 'the question is answered');
    eq(m.disk(MONTH), before, 'nothing is written until Save');
    ok(!m.ctx.$('#txSave').disabled, 'and Save has something to do');
    await m.ctx.saveTransactions();
    const cells = s => s.split('\n').filter(l => /^\| 2026/.test(l)).map(l => l.split('|').map(c => c.trim()));
    const was = cells(before), now = cells(m.disk(MONTH));
    const moved = [];
    now.forEach((r, y) => r.forEach((c, x) => { if (c !== was[y][x]) moved.push([was[y][2], x, was[y][x], c]); }));
    eq(moved, [['FUND ORDER RETURNED', 3, from, 'Fund']], 'one cell of one row changed on disk');
    eq(m.disk(RULES), rules, 'no rule was taught, and the one that filed it is as it was');
  }

  /* ---- 4. the answer no longer fits -------------------------------------- */
  {
    const m = await mount();
    answer = true;
    m.back().cat = 'Fund';
    await m.press();
    eq([asked.length, chips(m.ctx.$('#txTable')).length], [0, 0], 'a row filed by hand since is not asked about again, and the chip goes');
  }

  /* ---- 4b. filing by hand, on the page as it stands ---------------------- */
  {
    const m = await mount();
    const n = () => chips(m.ctx.$('#txTable')).length;
    const seen = [];
    for (const [desc, to] of [['FUND ORDER', 'Food'], ['FUND ORDER', 'Fund'], ['FUND ORDER RETURNED', 'Fund']]) {
      const rows = walk(m.ctx.$('#txTable'), e => e.tagName === 'TR').filter(r => r.children[1] && r.children[1].textContent.replace('Returned debit order?', '') === desc);
      eq(rows.length, 1, `fixture: one row reads "${desc}"`);
      const sel0 = walk(rows[0], e => e.tagName === 'BUTTON' && e.classList.contains('cat-cell-btn'))[0];
      if (sel0) sel0._fire('click');
      const sel = walk(rows[0], e => e.tagName === 'SELECT')[0];
      sel.value = to; sel._fire('change', { target: sel });
      seen.push(n());
    }
    eq(seen, [0, 1, 0], 'the question follows the DEBIT\'s category too: gone, back, then answered by hand');
  }

  /* ---- 5. the vault was read again under the dialog ---------------------- */
  {
    const m = await mount();
    answer = true;
    const old = m.back();
    during = () => m.ctx.loadVault();
    await m.press();
    eq([old.cat, m.back().cat], ['Fees', 'Fees'], 'neither the old row nor the new one is touched');
  }

  /* ---- 5b. the list a Dashboard figure opens on ---------------------------
     The category figure leaves a returned pair out, so the rows it opens on do
     too, and the note says so. The debit is last period's here, which is when
     the return alone would throw the list out. Found by running
     scripts/reconcile-page.cjs over a made-up vault holding such a pair. */
  {
    const files = FILES('Fund');
    files[MONTH] = files[MONTH].replace(line('2026-12-05', 'FUND ORDER', 'Fund', -10000), line('2026-12-06', 'FUND ORDER 2', 'Fund', -500))
      .replace('2026-12-07', '2026-12-02');
    files[MONTH.replace('2026-12', '2026-11')] = HEAD.replace('2026-12', '2026-11') + line('2026-11-29', 'FUND ORDER', 'Fund', -10000);
    const { ctx } = await mountFor(files, { period: '2026-12', budgetFolder: B });
    const sel = ctx.$('#txCategory');
    // The DOM stub's <select> has no `options`; the page reads them to keep its choice.
    Object.defineProperty(sel, 'options', { configurable: true, get: () => sel.children.filter(c => c.tagName === 'OPTION').map(o => ({ value: o.attrs.value, textContent: o.textContent })) });
    ctx.renderTransactions();
    sel.value = 'Fund';
    const listed = () => { const f = ctx.filteredRows(); return [f.rows.reduce((n, r) => n + r.amount, 0), f.hiddenReturned]; };
    eq(ctx.periodSummary('2026-12').setAside, 500, 'fixture: the figure counts the one order that stood');
    eq(listed(), [9500, 0], 'chosen by hand, the category lists every row, as it always did');
    ctx.setTxInBudgetOnly('Fund');
    eq(listed(), [-500, 1], 'opened from the figure, the rows add up to it');
    ctx.renderTransactions();
    ok(/1 returned debit order row is hidden/.test(ctx.$('#txScopeNote').textContent), 'and the note says what was left out');
  }

  /* ---- 6. the phone ------------------------------------------------------ */
  {
    phone = true;
    const m = await mount();
    const ledger = m.ctx.$('#txLedger');
    const cls = (n, c) => !!(n._cls && n._cls.has(c));
    const rows = walk(ledger, e => e.tagName === 'BUTTON' && cls(e, 'txm-row'));
    const tagged = rows.filter(r => walk(r, e => cls(e, 'txm-tag')).some(t => /Returned\?/.test(t.textContent)));
    eq(tagged.map(r => /FUND ORDER RETURNED/.test(r.textContent)), [true], 'the row is tagged, and only that one');
    tagged[0]._fire('click');
    const layer = () => walk(m.ctx.root, e => cls(e, 'txm-layer'));
    const inSheet = chips(layer()[0]);
    eq(inSheet.length, 1, 'its sheet asks the question');
    answer = true;
    inSheet[0]._fire('click'); await tick(); await tick();
    eq([asked.length, m.back().cat, layer().length], [1, 'Fund', 0], 'the sheet closes, the dialog asks, the row is re-filed');
    ok(!/Returned\?/.test(ledger.textContent), 'and the tag goes');
    phone = false;
  }
  unpin && typeof unpin === 'function' && unpin();
  console.log(`PASS — a return filed elsewhere is asked about, and only a yes re-files it, one cell, no rule (${checks} assertions).`);
})().catch(e => { console.error(e); process.exit(1); });
