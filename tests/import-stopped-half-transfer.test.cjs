'use strict';
/* An import that stops part way never leaves half a transfer counted
   (2026-12 audit, S4).

   A transfer into Savings arrives excluded because Cheque already holds its
   other leg, and the commit marks that Cheque leg excluded too. The commit
   wrote the Savings rows FIRST. When the Cheque month then could not be written
   (its file changed on another device while the review was open), Savings held
   an excluded row and Cheque still counted R5 000 of spending that was never
   spent. After the reload the same statement was "already in the vault", so
   there was nothing left to import and no way to finish.

   Now the other legs are written first. Whatever stops the import after that,
   both halves are out of the budget or neither is, and opening the statement
   again finishes it. And the message is true: a stop caused by a changed file
   reloads the page, which closes the review and forgets the Undo, so it no
   longer says to click Import rows again or to undo it.

   The real loader, import view, commit and undo. Made-up accounts and rows.

     node tests/import-stopped-half-transfer.test.cjs */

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
const { stubObsidian, makeCtx, loadInto } = require('./helpers/harness.cjs');
stubObsidian();
const { mountFor, pinClock } = require('./helpers/figures.cjs');

const B = 'Budget';
const HEAD = '| Date | Description | Category | Amount | Excluded | Note |\n|------|-------------|----------|-------:|----------|------|\n';
const CHEQUE = `${B}/Transactions/Cheque/2026-11.md`;
const FILES = {
  [`${B}/Settings.md`]: '---\nmonth_start_day: 1\ncurrency: "R"\ncountry: za\n---\n',
  [`${B}/Categories/Saving.md`]: '---\ntype: savings\n---\n',
  [`${B}/Accounts/Cheque.md`]: '---\ntype: checking\naccount_number: "1234567890"\nbalance: 1.00\nbalance_updated: 2026-09-30\n---\n',
  [`${B}/Accounts/Savings.md`]: '---\ntype: savings\naccount_number: "62000000001"\nbalance: 0.00\nbalance_updated: 2026-09-30\n---\n',
  [CHEQUE]: HEAD + '| 2026-11-26 | TRANSFER TO 62000000001 | Saving | -5000.00 |  |  |\n',
};
/* An October row first, so the import writes two months of its own. */
const CSV = 'Date,Description,Amount\n2026-10-31,INTEREST,12.00\n2026-11-26,TRANSFER FROM 1234567890,5000.00\n';

async function mount() {
  const m = await mountFor({ ...FILES }, { period: '2026-11', budgetFolder: B });
  const { ctx } = m;
  m.page = ctx.renderTransactions;
  ctx.render = () => {}; ctx.switchView = () => {}; ctx.renderTransactions = () => {};
  m.open = async () => {
    await ctx.handleStatementFile({ name: 'savings.csv', async arrayBuffer() { return new TextEncoder().encode(CSV).buffer; } });
    ctx.S.pendingImport.label = 'Savings';
    ctx.renderImportReview();
    ctx._toasts.length = 0;
    return ctx.S.pendingImport;
  };
  m.said = () => ctx._toasts.map(t => t.msg).join(' | ');
  /* Another device edits a file and the watcher reports it. */
  m.phone = async rel => {
    const p = `${B}/${rel}`;
    ctx.vault._store.set(p, ctx.vault._store.get(p) + '| 2026-11-28 | TYPED ON THE PHONE |  | -7.00 |  |  |\n');
    await ctx.observeChange(ctx.vault.getFileByPath(p), undefined, 'modify');
  };
  /* What controller.js reloadFromDisk does to this page. */
  m.reload = async () => {
    ctx.S.pendingImport = null; ctx.S.lastImport = null;
    await ctx.loadVault();
    ctx.staleClear(ctx.loadedBook().staleMark);
  };
  /* The two halves as the bytes on disk have them: 'out', 'counted' or 'none'. */
  m.halves = async () => {
    const c = makeCtx(Object.fromEntries(ctx.vault._store), { budgetFolder: B });
    await loadInto(c);
    const all = label => Object.values(c.S.txFiles).filter(f => f.label === label).flatMap(f => f.rows).filter(r => /^TRANSFER/.test(r.desc));
    const one = rows => (rows.length > 1 ? `${rows.length} rows` : !rows.length ? 'none' : rows[0].excluded ? 'out' : 'counted');
    return { cheque: one(all('Cheque')), savings: one(all('Savings')) };
  };
  return m;
}

(async () => {
  const unpin = pinClock('2026-12-05');
  try {
    /* ---- 1. the leg's month changed on another device during the review ---- */
    {
      const m = await mount();
      const p = await m.open();
      eq(p.items.map(i => i.excluded), [false, true], 'precondition: the transfer arrives excluded, the interest counted');
      await m.phone('Transactions/Cheque/2026-11.md');
      await m.ctx.commitImport();
      const h = await m.halves();
      ok(!(h.savings === 'out' && h.cheque === 'counted'), `a stopped import does not leave one half counted for good: ${JSON.stringify(h)}`);
      ok(!/click Import rows again|Undo it/.test(m.said()), `the message does not point at a review and an Undo the reload has cleared: ${m.said()}`);
      ok(/statement again/.test(m.said()), 'it says what does work: open the statement again');
      eq(m.ctx.S.lastImport || null, null, 'and leaves no Undo behind');

      await m.reload();
      await m.open();
      await m.ctx.commitImport();
      eq(await m.halves(), { cheque: 'out', savings: 'out' }, 'opening the statement again finishes the transfer');
      ok(m.ctx.vault._store.get(CHEQUE).includes('TYPED ON THE PHONE'), 'with the other device\'s row still there');
    }

    /* ---- 2. the import's own second month changed ---- */
    {
      const m = await mount();
      const SAV = `${B}/Transactions/Savings/2026-11.md`;
      await m.ctx.vault.create(SAV, HEAD);
      await m.reload();
      await m.open();
      await m.phone('Transactions/Savings/2026-11.md');
      await m.ctx.commitImport();
      const h = await m.halves();
      ok(h.cheque === 'out' && h.savings === 'none', `the leg is out and its partner is not in yet, so nothing is counted: ${JSON.stringify(h)}`);
      ok(/1 row/.test(m.said()), `the message counts the month that landed: ${m.said()}`);
      ok(/Cheque/.test(m.said()) && /excluded/.test(m.said()), 'and names the half already marked');
      await m.reload();
      const p = await m.open();
      eq(p.items.map(i => !!i.dup), [true, false], 'the row that landed is recognised');
      eq(p.items[1].excluded, true, 'and the transfer still finds its other leg');
      await m.ctx.commitImport();
      eq(await m.halves(), { cheque: 'out', savings: 'out' }, 'the second go finishes it');
    }

    /* ---- 3. a plain write failure: no reload, so retry and Undo do work ---- */
    {
      const m = await mount();
      await m.open();
      const create = m.ctx.vault.create;
      m.ctx.vault.create = async () => { throw new Error('disk full'); };
      await m.ctx.commitImport();
      eq(await m.halves(), { cheque: 'out', savings: 'none' }, 'the leg first, then the rows');
      ok(/Nothing was imported/.test(m.said()) && /Import rows again/.test(m.said()), `the review is still there, and offered: ${m.said()}`);
      ok(!/0 rows/.test(m.said()) && /Cheque/.test(m.said()), 'and it names the half that was marked, not a count of no rows');
      m.page();
      const bar = m.ctx.$('#txUndoBar').textContent;
      ok(/Undo import/.test(bar) && /Cheque/.test(bar) && !/0 rows/.test(bar), `the Undo is there and says the same: ${bar}`);
      m.ctx.vault.create = create;
      await m.ctx.commitImport();
      eq(await m.halves(), { cheque: 'out', savings: 'out' }, 'Import rows again finishes it');
      await m.ctx.undoImport();
      eq(await m.halves(), { cheque: 'counted', savings: 'none' }, 'and one Undo takes back both attempts');
    }
    {
      const m = await mount();
      await m.open();
      m.ctx.vault.create = async () => { throw new Error('disk full'); };
      await m.ctx.commitImport();
      await m.ctx.undoImport();
      eq(await m.halves(), { cheque: 'counted', savings: 'none' }, 'Undo straight after the stop counts the leg again');
    }
  } finally { unpin(); }
  console.log(`PASS import-stopped-half-transfer (${checks} checks)`);
})().catch(e => { console.error(e); process.exit(1); });
