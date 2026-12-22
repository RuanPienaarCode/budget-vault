'use strict';
/* Save, Add and Delete wait while an import is writing the same month file
   (2026-12 audit, S6).

   commitImport writes a month from a model (the rows it has plus the new ones)
   and puts the new rows into memory once the write has landed. A Save pressed
   in between serialised the month from memory, where the new rows were not yet,
   and Obsidian runs writes in the order they were asked for: the Save's text
   landed second and the imported rows were gone from the file. Both said they
   had worked. Undo has the same window the other way round: the Save put back
   the rows the undo had just taken out.

   Now the import says which month files it is writing, and any other writer of
   one of those files refuses in words, before anything is written. The edit
   stays on screen, still unsaved, and the next Save writes it.

   The vault here queues its writes and takes a moment over each, as Obsidian's
   does. Made-up accounts and rows.

     node tests/save-refused-while-importing.test.cjs */

const assert = require('assert');
const Module = require('module');
const path = require('path');

let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const eq = (a, b, m) => { assert.deepStrictEqual(a, b, m); checks++; };

const SRC = path.join(__dirname, '..', 'src') + path.sep;
let typed = null;      // what the Add dialog answers
const origLoad = Module._load;
Module._load = function (request, parent, ...rest) {
  if (parent && parent.filename && parent.filename.startsWith(SRC) && /(^|\/)modal(\.js)?$/.test(request)) {
    return { askFields: async () => typed, askSplit: async () => null, confirmModal: async () => true,
      askRulesCleanup: async () => false, askBudgetReslice: async () => null };
  }
  return origLoad.call(this, request, parent, ...rest);
};
const { stubObsidian, makeCtx, loadInto } = require('./helpers/harness.cjs');
stubObsidian();
const { mountFor, pinClock } = require('./helpers/figures.cjs');
const i18n = require('../src/i18n');

const B = 'Budget';
const HEAD = '| Date | Description | Category | Amount | Excluded | Note |\n|------|-------------|----------|-------:|----------|------|\n';
const SEP = `${B}/Transactions/Cheque/2026-09.md`, AUG = `${B}/Transactions/Cheque/2026-08.md`;
const FILES = {
  [`${B}/Settings.md`]: '---\nmonth_start_day: 1\ncurrency: "R"\ncountry: za\n---\n',
  [`${B}/Categories/Food.md`]: '---\ntype: expense\n---\n',
  [`${B}/Categories/Fun.md`]: '---\ntype: expense\n---\n',
  [`${B}/Accounts/Cheque.md`]: '---\ntype: checking\nbalance: 1.00\nbalance_updated: 2026-09-30\n---\n',
  [SEP]: HEAD + '| 2026-09-01 | BAKERY | Food | -50.00 |  |  |\n',
  [AUG]: HEAD + '| 2026-08-01 | CINEMA | Food | -90.00 |  |  |\n',
};
const CSV = 'Date,Description,Amount\n2026-09-05,GROCER,-300.00\n2026-09-06,PARKING,-20.00\n';
const wait = ms => new Promise(r => setTimeout(r, ms));

async function mount() {
  const m = await mountFor({ ...FILES }, { period: '2026-09', budgetFolder: B });
  const { ctx } = m, v = ctx.vault;
  ctx.render = () => {}; ctx.switchView = () => {};
  const real = v.process.bind(v);
  let tail = Promise.resolve();
  m.writes = [];
  v.process = (f, fn) => {
    const run = tail.then(async () => { await wait(15); m.writes.push(f.path); return real(f, fn); });
    tail = run.catch(() => {});
    return run;
  };
  m.toasts = () => ctx._toasts.splice(0).map(t => t.msg);
  m.open = async () => {
    await ctx.handleStatementFile({ name: 's.csv', async arrayBuffer() { return new TextEncoder().encode(CSV).buffer; } });
    ctx.S.pendingImport.label = 'Cheque';
    ctx.renderImportReview();
    ctx._toasts.length = 0;
  };
  /* What picking another category in the table does to the model. */
  m.recat = (key, cat) => { const f = ctx.S.txFiles[key]; f.rows[0].cat = cat; f.dirty = true; };
  m.onDisk = async key => {
    const c = makeCtx(Object.fromEntries(v._store), { budgetFolder: B });
    await loadInto(c);
    return c.S.txFiles[key].rows.map(r => `${r.desc}:${r.cat}`);
  };
  return m;
}
const BUSY = i18n.t('imp.err.busy');

(async () => {
  const unpin = pinClock('2026-10-02');
  try {
    /* ---- 1. the finding ---- */
    {
      const m = await mount();
      await m.open();
      const importing = m.ctx.commitImport();
      await wait(3);                                   // its write is under way
      m.recat('Cheque/2026-09', 'Fun');
      const saving = m.ctx.saveTransactions();
      await Promise.all([importing, saving]);
      const said = m.toasts();
      const rows = await m.onDisk('Cheque/2026-09');
      ok(rows.some(r => r.startsWith('GROCER')) && rows.some(r => r.startsWith('PARKING')),
        `the imported rows are in the file after a Save pressed mid-import: ${rows.join(', ')}`);
      ok(said.includes(BUSY), `and the Save says why it did nothing: ${said.join(' | ')}`);
      eq(m.ctx.S.txFiles['Cheque/2026-09'].dirty, true, 'the edit is still marked unsaved');
      await m.ctx.saveTransactions();
      eq(await m.onDisk('Cheque/2026-09'), ['BAKERY:Fun', 'GROCER:', 'PARKING:'], 'pressed again afterwards, it saves the edit beside the imported rows');
    }

    /* ---- 2. a month the import is not writing saves as always ---- */
    {
      const m = await mount();
      await m.open();
      const importing = m.ctx.commitImport();
      await wait(3);
      m.recat('Cheque/2026-08', 'Fun');
      await Promise.all([importing, m.ctx.saveTransactions()]);
      ok(!m.toasts().includes(BUSY), 'another month is not refused');
      eq(await m.onDisk('Cheque/2026-08'), ['CINEMA:Fun'], 'and is saved');
      eq((await m.onDisk('Cheque/2026-09')).length, 3, 'with the import whole');
    }

    /* ---- 3. Undo ---- */
    {
      const m = await mount();
      await m.open();
      await m.ctx.commitImport();
      m.toasts();
      const undoing = m.ctx.undoImport();
      await wait(5);
      m.recat('Cheque/2026-09', 'Fun');
      await Promise.all([undoing, m.ctx.saveTransactions()]);
      ok(m.toasts().includes(BUSY), 'a Save during an undo is refused too');
      eq(await m.onDisk('Cheque/2026-09'), ['BAKERY:Food'], 'the rows taken back stay out of the file');
      eq(m.ctx.S.txFiles['Cheque/2026-09'].dirty, true, 'and the edit made meanwhile still counts as unsaved');
      await m.ctx.saveTransactions();
      eq(await m.onDisk('Cheque/2026-09'), ['BAKERY:Fun'], 'so Save can write it');
    }

    /* ---- 4. Add transaction writes the same file at once ---- */
    {
      const m = await mount();
      await m.open();
      const importing = m.ctx.commitImport();
      await wait(3);
      typed = { date: '2026-09-09', desc: 'MARKET', label: 'Cheque', dir: 'out', amount: '10', cat: 'Food', note: '' };
      await Promise.all([importing, m.ctx.addTransaction()]);
      ok(m.toasts().includes(BUSY), 'Add transaction is refused while its month is being written');
      const rows = await m.onDisk('Cheque/2026-09');
      ok(rows.some(r => r.startsWith('GROCER')) && !rows.some(r => r.startsWith('MARKET')), 'nothing imported is lost, and the row is not half added');
      eq(m.ctx.S.txFiles['Cheque/2026-09'].rows.length, 3, 'memory agrees with the file');
    }
  } finally { unpin(); }
  console.log(`PASS save-refused-while-importing (${checks} checks)`);
})().catch(e => { console.error(e); process.exit(1); });
