'use strict';
/* D2 (4 Dec 2026 audit). A CSV a person opens in Excel on Windows needs a
   UTF-8 byte-order mark, or "Café" arrives as "CafÃ©". The BOM is added only
   where a user-facing export FILE is written (Transactions export, Categories
   export, Budget export CSVs). It is NOT part of transactionsCsv, because
   appendTransactionsLog reuses it and Data/Deleted transactions.csv must stay
   BOM-free (the log matches its first header cell to "Date").

   The export dialogs preview file NAMES only, so the preview-equals-written
   guarantee is untouched by the BOM.
     node tests/export-utf8-bom.test.cjs */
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
    return { askFields: async () => ({ folder: 'Exports' }), askSplit: async () => null,
      confirmModal: async () => true, askRulesCleanup: async () => false, askBudgetReslice: async () => null };
  }
  return origLoad.call(this, request, parent, ...rest);
};
const { stubObsidian, makeCtx, loadInto } = require('./helpers/harness.cjs');
stubObsidian();
const { mountFor, pinClock } = require('./helpers/figures.cjs');
const ex = require('../src/exporter');

const B = 'Budget';
const HEAD = '| Date | Description | Category | Amount | Excluded | Note |\n|------|-------------|----------|-------:|----------|------|\n';
const FILES = {
  [`${B}/Settings.md`]: '---\nmonth_start_day: 1\ncurrency: "R"\ncountry: za\n---\n',
  [`${B}/Categories/Food.md`]: '---\ntype: expense\ncolor: "#888888"\n---\n',
  [`${B}/Accounts/Cheque.md`]: '---\ntype: checking\nbalance: 1.00\nbalance_updated: 2026-09-30\n---\n',
  [`${B}/Transactions/Cheque/2026-09.md`]: '---\naccount: "Cheque"\nmonth: 2026-09\n---\n\n' + HEAD
    + '| 2026-09-05 | Café Crème | Food | -35.00 |  |  |\n',
};
const BOM = '﻿';

(async () => {
  /* pure layer: transactionsCsv stays BOM-free; the log built from it too */
  {
    const rows = [{ date: '2026-09-05', description: 'Café', category: 'Food', amount: -35, account: 'Cheque' }];
    ok(!ex.transactionsCsv(rows, () => 'R').startsWith(BOM), 'transactionsCsv itself carries no BOM');
    const log = ex.appendTransactionsLog('', rows, () => 'R');
    ok(!log.startsWith(BOM), 'the deleted-transactions log is BOM-free');
    ok(log.startsWith('Date'), 'and its first header cell is still "Date"');
    eq(ex.withBom('a'), BOM + 'a', 'withBom prepends U+FEFF');
    eq(ex.withBom(BOM + 'a'), BOM + 'a', 'and never doubles it');
    eq(Buffer.from(ex.withBom('a'), 'utf8').slice(0, 3), Buffer.from([0xEF, 0xBB, 0xBF]), 'as the bytes EF BB BF');
  }
  /* Transactions export */
  const unpin = pinClock('2026-10-07');
  try {
    const m = await mountFor(FILES, { period: '2026-09', budgetFolder: B });
    const { ctx } = m;
    ctx.render = () => {};
    ctx.plugin.settings.exportFolder = 'Exports';
    ctx.app.vault.configDir = '.obsidian';
    await ctx.exportTransactions();
    const csvs = [...ctx.vault._store.entries()].filter(([k]) => k.startsWith('Exports/') && k.endsWith('.csv'));
    ok(csvs.length >= 2, `the Transactions export wrote its CSVs (${csvs.length})`);
    for (const [k, v] of csvs) ok(String(v).startsWith(BOM), `${k} starts with U+FEFF`);
    const txCsv = csvs.find(([k]) => /Transactions/.test(k));
    ok(txCsv && txCsv[1].includes('Café Crème'), 'the accent survives intact after the BOM');
  } finally { unpin(); }

  /* Budget export */
  {
    const ctx = makeCtx(FILES, { budgetFolder: B });
    await loadInto(ctx);
    ctx.money = v => `R ${Number(v).toFixed(2)}`;
    ctx.currentPeriod = () => '2026-09';
    require('../src/views/budget-export')(ctx);
    const pick = { mode: 'months', range: '3', includeCurrent: true, content: 'full', categories: null, includeTx: true, formats: ['csv'], folder: 'Exports' };
    const { written } = await ctx.runBudgetExport(pick);
    ok(written.length >= 1 && written.every(f => f.endsWith('.csv')), 'the Budget export wrote CSV files');
    for (const f of written) ok(String(ctx.vault._store.get(f)).startsWith(BOM), `${f} starts with U+FEFF`);
  }
  console.log(`PASS export-utf8-bom (${checks} checks)`);
})().catch(e => { console.error(e); process.exit(1); });
