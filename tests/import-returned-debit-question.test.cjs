'use strict';
/* "Returned debit order?" in the import review.

   A returned savings debit order usually reaches the vault in a statement, and
   a rule files the return under fees: "ORDER RETURNED" reads like a charge. The
   review asks there too (Transactions: tests/returned-debit-question.test.cjs),
   against the debit in the same statement or one already in the vault.

   Pinned, over the real loader, review and commit:
     1. an incoming row is asked about against a debit in the vault, or in the
        same file; not against another account, an unticked row or a duplicate;
     2. "no" changes nothing;
     3. yes files that one row under the debit's category, and "remember new
        categorisations" learns nothing from it, even where the reader had first
        picked a category by hand;
     4. closing a review with such an answer in it asks first;
     5. a review replaced while the dialog is open is not written to.
   Every row is made up.

     node tests/import-returned-debit-question.test.cjs */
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

const B = 'Budget';
const RULES = `${B}/Data/Categorisation Rules.csv`;
const cat = type => `---\ntype: ${type}\ncolor: "#888888"\n---\n`;
const acct = '---\ntype: checking\nbalance: 1.00\nbalance_updated: 2026-11-30\n---\n';
const FILES = {
  [`${B}/Settings.md`]: '---\nmonth_start_day: 1\ncurrency: "R"\ncountry: za\n---\n',
  [`${B}/Categories/Food.md`]: cat('expense'),
  [`${B}/Categories/Fees.md`]: cat('expense'),
  [`${B}/Categories/Fund.md`]: cat('investment'),
  [`${B}/Accounts/Cheque.md`]: acct,
  [`${B}/Accounts/Spare.md`]: acct,
  [RULES]: 'pattern,category,why\nORDER RETURNED,Fees,\nMONTHLY FUND,Fund,\n',
  [`${B}/Transactions/Cheque/2026-12.md`]: '---\naccount: "Cheque"\nmonth: 2026-12\n---\n\n| Date | Description | Category | Amount | Excluded | Note |\n|---|---|---|---:|---|---|\n'
    + '| 2026-12-01 | MONTHLY FUND 1 | Fund | -10000.00 |  |  |\n',
};
const HEAD = 'Date,Description,Amount\n';
const RETURN = HEAD + '2026-12-03,ORDER RETURNED 1,10000.00\n2026-12-04,CORNER SHOP,-50.00\n';
const BOTH = HEAD + '2026-12-10,MONTHLY FUND 2,-7000.00\n2026-12-11,ORDER RETURNED 2,7000.00\n';

const walk = (n, f, out = []) => { for (const c of n.children || []) { if (c.nodeType === 1) { if (f(c)) out.push(c); walk(c, f, out); } } return out; };
const pickCategory = (tr, cat) => {
  const btn = walk(tr, e => e.tagName === 'BUTTON' && e.classList.contains('cat-cell-btn'))[0];
  if (btn) btn._fire('click');
  const sel = walk(tr, e => e.tagName === 'SELECT')[0];
  sel.value = cat; sel._fire('change', { target: sel });
};
const tick = () => new Promise(r => setTimeout(r, 0));

(async () => {
  const unpin = pinClock('2026-12-22');
  const mount = async (csv, label = 'Cheque') => {
    const { ctx } = await mountFor(FILES, { period: '2026-12', budgetFolder: B });
    ctx.render = () => {}; ctx.switchView = () => {}; ctx.renderTransactions = () => {};
    asked.length = 0; answer = false; during = null;
    await ctx.handleStatementFile({ name: 'stmt.csv', async arrayBuffer() { return new TextEncoder().encode(csv).buffer; } });
    const p = ctx.S.pendingImport;
    p.label = label;
    ctx.renderImportReview();
    const chips = () => walk(ctx.$('#impTable'), e => e.tagName === 'BUTTON' && /Returned debit order\?/.test(e.textContent));
    return { ctx, p, chips, back: p.items.find(i => /RETURNED/.test(i.desc)),
      press: async () => { chips()[0]._fire('click'); await tick(); await tick(); },
      /* The row's own category control, used the way a reader uses it. */
      pick: (desc, cat) => {
        const tr = walk(ctx.$('#impTable'), e => e.tagName === 'TR').find(r => r.textContent.includes(desc));
        pickCategory(tr, cat);
      },
      disk: f => ctx.vault._store.get(f) };
  };

  /* ---- 1. which rows ----------------------------------------------------- */
  {
    const m = await mount(RETURN);
    eq(m.back.cat, 'Fees', 'fixture: a rule files the return under fees');
    eq(m.chips().length, 1, 'the return is asked about, against the debit in the vault');
    eq((await mount(BOTH)).chips().length, 1, 'and against a debit in the same statement');
    {
      const both = await mount(BOTH);
      const box = () => walk(both.ctx.$('#impTable'), e => e.tagName === 'INPUT' && e.getAttribute('data-focus-key') === 'inc:0')[0];
      const tickTo = on => { const e = box(); e.checked = on; e._fire('change', { target: e }); };
      tickTo(false);
      eq(both.chips().length, 0, 'a debit unticked takes the question with it');
      tickTo(true);
      eq(both.chips().length, 1, 'and ticked again brings it back');
    }
    {
      const by = await mount(BOTH);
      const out = by.p.items.find(i => i.amount < 0);
      out.cat = ''; by.ctx.renderImportReview();
      eq(by.chips().length, 0, 'fixture: a debit nobody has filed is not a savings debit yet');
      by.pick(out.desc, 'Fund');
      eq(by.chips().length, 1, 'filing the DEBIT by hand brings the question to its return');
      by.pick(by.back.desc, 'Fund');
      eq(by.chips().length, 0, 'and filing the return by hand answers it');
    }
    eq((await mount(RETURN, 'Spare')).chips().length, 0, 'not against a debit on another account');
    m.back.include = false; m.back.manualInclude = true;
    m.ctx.renderImportReview();
    eq(m.chips().length, 0, 'a row that will not be imported is not asked about');
  }

  /* ---- 2. no ------------------------------------------------------------- */
  {
    const m = await mount(RETURN);
    await m.press();
    eq(asked.length, 1, 'pressing it asks');
    ok(/Fund/.test(asked[0].message) && /Fees/.test(asked[0].message), 'and names both categories');
    eq([m.back.cat, m.chips().length], ['Fees', 1], '"no" changes nothing');
  }

  /* ---- 3. yes, committed with "remember" on ------------------------------- */
  for (const byHand of [false, true]) {
    const m = await mount(RETURN);
    m.ctx.$('#impRemember').checked = true;
    if (byHand) { m.back.cat = 'Food'; m.back.manual = true; m.ctx.renderImportReview(); }
    const rules = m.disk(RULES);
    answer = true;
    await m.press();
    eq([m.back.cat, m.chips().length], ['Fund', 0], 'filed under the debit\'s category');
    ok(!/matched/i.test(walk(m.ctx.$('#impTable'), e => e.tagName === 'TR').find(r => /ORDER RETURNED/.test(r.textContent)).textContent),
      'and the row no longer says a rule chose it');
    await m.ctx.commitImport();
    const line = m.disk(`${B}/Transactions/Cheque/2026-12.md`).split('\n').find(l => /ORDER RETURNED/.test(l));
    ok(/\| Fund \| 10000\.00 \|/.test(line), `written so: ${line}`);
    eq(m.disk(RULES), rules, `${byHand ? 'even after a pick by hand, ' : ''}no rule is taught or corrected`);
    eq(asked.length, 1, 'and none is asked about');
    const s = m.ctx.periodSummary('2026-12');
    eq([s.spend, s.setAside, s.refunds], [50, 0, 0], 'the pair is out of the figures');
  }

  /* ---- 4. closing the review --------------------------------------------- */
  {
    const m = await mount(RETURN);
    answer = true; await m.press();
    answer = false; await m.ctx.cancelImport();
    eq([asked.length, m.ctx.S.pendingImport === m.p], [2, true], 'an answer given here is work to lose: closing asks first');
  }

  /* ---- 5. another review took its place ---------------------------------- */
  {
    const m = await mount(RETURN);
    answer = true;
    during = () => { m.ctx.S.pendingImport = null; };
    await m.press();
    eq(m.back.cat, 'Fees', 'a review that is gone is not written to');
  }
  unpin && typeof unpin === 'function' && unpin();
  console.log(`PASS — the import review asks about a returned debit order, and a yes files one row and teaches nothing (${checks} assertions).`);
})().catch(e => { console.error(e); process.exit(1); });
