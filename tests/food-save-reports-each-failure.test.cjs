'use strict';
/* Saving a receipt and remembering how its products are filed are two writes
   to two files, and a failure of the second must not read as a failure of the
   first (2026-12 audit).

   addReceipt put both in one try with one "Could not save the receipt" toast.
   When Food Items.md could not be written the receipt WAS on disk, but the
   toast said it was not, the page was never reloaded (so the new slip was
   missing from the list until something else reloaded it), and a household
   that pressed Save again got the "you already saved this slip" prompt for a
   slip they had been told was lost. Now the receipt write has its own message,
   the page always reloads once the receipt is on disk, and a Food Items.md
   failure says what it is: the slip is saved, the filing was not remembered.

   Re-filing a product rewrites Food Items.md and then every receipt carrying
   it, one at a time. A write that fails part-way left some receipts re-filed
   and some not under a single "Could not re-file" toast; it now says how many
   were done and that the rest still carry the old filing.

   Run through the app's own mount (tests/helpers/figures.cjs mountFor) with
   the dialogs answered, as tests/refocus-pages.test.cjs does for the Food page.

     node tests/food-save-reports-each-failure.test.cjs */

const assert = require('assert');
const { stubObsidian } = require('./helpers/harness.cjs');
stubObsidian();

const answers = { slip: null };
{
  const Module = require('module');
  const prev = Module._load;
  const MODAL_STUB = {
    async confirmModal() { return true; }, async askFields() { return null; }, async askSplit() { return null; },
    async askRulesCleanup() { return false; }, SplitModal: class {}, RulesCleanupModal: class {}, BudgetResliceModal: class {},
    async askBudgetReslice() { return null; },
  };
  Module._load = function (request, ...rest) {
    if (/(^|\/)modal(\.js)?$/.test(request)) return MODAL_STUB;
    if (/(^|\/)receipt-modal(\.js)?$/.test(request)) {
      return { async askReceipt() { return answers.slip; }, ReceiptModal: class {} };
    }
    return prev.call(this, request, ...rest);
  };
}
const { FakeEl, descend } = require('./helpers/dom-stub.cjs');
const { installFocus } = require('./helpers/focus-stub.cjs');
const { mountFor, pinClock } = require('./helpers/figures.cjs');
const rf = require('../src/receipt-file');

let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const eq = (a, b, m) => { assert.deepStrictEqual(a, b, m); checks++; };
installFocus();

const B = 'Budget';
const line = (barcode, name, amount, category) => ({ barcode, name, amount, discount: 0, category, healthy: false });
const SLIPS = [
  { store: 'Grocer One', date: '2026-10-03', time: '10:15', total: 70, items: [line('6000000000011', 'Milk 2L', 40, 'Dairy & eggs'), line('6000000000028', 'Brown bread', 30, 'Bakery')] },
  { store: 'Grocer Two', date: '2026-10-09', time: '17:40', total: 45, items: [line('6000000000011', 'Milk 2L', 45, 'Dairy & eggs')] },
  { store: 'Grocer Four', date: '2026-10-11', time: '09:05', total: 42, items: [line('6000000000011', 'Milk 2L', 42, 'Dairy & eggs')] },
];
const FILES = () => {
  const out = { [`${B}/Settings.md`]: '---\nmonth_start_day: 1\ncurrency: "R"\ncountry: za\n---\n' };
  for (const r of SLIPS) out[`${B}/${rf.receiptPath(r)}`] = rf.serializeReceipt(r);
  return out;
};
const SHELL = ['#foodAdd'];
async function mount() {
  const M = await mountFor(FILES(), { period: '2026-10', budgetFolder: B });
  for (const id of SHELL) { const n = new FakeEl('button'); n.attrs.id = id.slice(1); M.nodes.set(id, n); }
  M.ctx.render = () => {};
  return M;
}
/* A write that fails for the files `bad` matches, the way a full disk or a
   locked file would: through the ctx's own published writer, which every
   io.js operation writer defers to (io.js `via`). */
function failWrites(M, bad) {
  const real = M.ctx.writeFile;
  const wrote = [];
  M.ctx.writeFile = async (rel, ...rest) => {
    if (bad(rel, wrote.length)) throw new Error('disk full');
    wrote.push(rel);
    return real(rel, ...rest);
  };
  return wrote;
}
const settle = async () => { for (let i = 0; i < 12; i++) await new Promise(r => setImmediate(r)); };
const errors = M => M.ctx._toasts.filter(t => t.bad).map(t => t.msg);
const texts = M => M.ctx._toasts.map(t => t.msg);

(async () => {
  const unpin = pinClock('2026-10-15');
  try {
    const NEW = { store: 'Grocer Three', date: '2026-10-12', time: '12:00', total: 20, items: [line('6000000000042', 'Eggs', 20, 'Dairy & eggs')] };

    /* ---- the slip is saved, Food Items.md is not ---- */
    {
      const M = await mount();
      eq(M.S.receipts.length, 3, 'fixture: three slips loaded');
      failWrites(M, rel => /Food Items\.md$/.test(rel));
      answers.slip = JSON.parse(JSON.stringify(NEW));
      await M.ctx.addFoodReceipt();
      await settle();
      ok(!!M.ctx.fileAt(rf.receiptPath(NEW)), 'a: the receipt file is on disk');
      eq(M.S.receipts.length, 4, 'a: and the page reloaded, so the new slip is listed');
      ok(!texts(M).some(m => /Could not save the receipt/.test(m)), 'a: no toast says the receipt was not saved');
      const e = errors(M);
      eq(e.length, 1, 'a: one error is reported');
      ok(/Food Items/.test(e[0]) && /disk full/.test(e[0]), 'a: and it names the file that failed and the reason: ' + e[0]);
      ok(/Grocer Three/.test(texts(M).join('\n')) || /saved/i.test(e[0]), 'a: and it says the slip itself was saved');
    }

    /* ---- the slip itself cannot be written ---- */
    {
      const M = await mount();
      failWrites(M, rel => /Receipts\/2026-10\/2026-10-12/.test(rel));
      answers.slip = JSON.parse(JSON.stringify(NEW));
      await M.ctx.addFoodReceipt();
      await settle();
      ok(errors(M).some(m => /Could not save the receipt/.test(m) && /disk full/.test(m)), 'b: a failed receipt write keeps its own message');
      ok(!M.ctx.fileAt(rf.receiptPath(NEW)), 'b: nothing is on disk');
      ok(!M.ctx.fileAt(rf.FOOD_ITEMS_FILE), 'b: and Food Items.md was not written either, since the slip never was');
    }

    /* ---- nothing fails ---- */
    {
      const M = await mount();
      answers.slip = JSON.parse(JSON.stringify(NEW));
      await M.ctx.addFoodReceipt();
      await settle();
      eq(errors(M), [], 'c: no error');
      eq(M.S.receipts.length, 4, 'c: four slips');
      ok(/Saved 1 line from Grocer Three/.test(texts(M).join('\n')), 'c: the usual confirmation');
      ok(!!M.ctx.fileAt(rf.FOOD_ITEMS_FILE), 'c: Food Items.md remembers the product');
    }

    /* ---- re-filing: a write fails part-way through the receipts ---- */
    {
      const M = await mount();
      M.ctx.renderFood();
      const items = M.ctx.$('#foodItemsBody');
      const row = descend(items).find(e => e.tagName === 'TR' && descend(e).some(b => b._cls && b._cls.has('food-item-name') && b.textContent === 'Milk 2L'));
      ok(row, 'd: Milk 2L is in the Items table');
      const catSel = descend(row).find(e => /^filed:/.test(e.getAttribute('data-focus-key') || ''));
      ok(catSel, 'd: with a category select');
      /* Food Items.md goes first and the three receipts after it; the second
         receipt write fails. */
      const wrote = failWrites(M, rel => /^Receipts\/2026-10\//.test(rel) && wrote_receipts() === 1);
      function wrote_receipts() { return wrote.filter(r => /Receipts\/2026-10\//.test(r)).length; }
      catSel.value = 'Drinks';
      catSel._fire('change');
      await settle();
      const e = errors(M);
      eq(e.length, 1, 'd: one error is reported');
      ok(/Could not re-file Milk 2L/.test(e[0]) && /disk full/.test(e[0]), 'd: it names the product and the reason: ' + e[0]);
      ok(/\b1 of 3\b/.test(e[0]), 'd: and how many receipts were rewritten before it stopped: ' + e[0]);
      eq(wrote.filter(r => /Receipts\/2026-10\//.test(r)).length, 1, 'd: exactly one receipt was rewritten');
      ok(wrote.some(r => /Food Items\.md$/.test(r)), 'd: Food Items.md was updated first');
    }

    /* ---- re-filing: Food Items.md itself fails, so nothing was changed ---- */
    {
      const M = await mount();
      M.ctx.renderFood();
      const items = M.ctx.$('#foodItemsBody');
      const row = descend(items).find(e => e.tagName === 'TR' && descend(e).some(b => b._cls && b._cls.has('food-item-name') && b.textContent === 'Milk 2L'));
      const catSel = descend(row).find(e => /^filed:/.test(e.getAttribute('data-focus-key') || ''));
      const wrote = failWrites(M, rel => /Food Items\.md$/.test(rel));
      catSel.value = 'Drinks';
      catSel._fire('change');
      await settle();
      const e = errors(M);
      eq(e.length, 1, 'e: one error is reported');
      ok(/Could not re-file Milk 2L/.test(e[0]) && /disk full/.test(e[0]), 'e: it names the product and the reason: ' + e[0]);
      ok(/nothing was changed/i.test(e[0]), 'e: and says nothing was changed: ' + e[0]);
      eq(wrote.length, 0, 'e: no receipt was touched');
    }
  } finally { unpin(); }
  console.log(`PASS - receipt save and re-file report each failure on its own (${checks} checks)`);
})().catch(e => { console.error(e); process.exit(1); });
