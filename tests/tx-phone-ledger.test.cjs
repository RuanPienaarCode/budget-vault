'use strict';
/* The phone Transactions layout: a day ledger and two bottom sheets, drawn
   instead of the table (src/views/tx-phone.js). This pins the shape of its
   markup and the contracts the rest of the page depends on, over the real
   loader and the real Transactions view.

   What is pinned:
     1. THE GATE. On a phone (window.matchMedia says max-width 600px, the same
        test chart.js phoneLayout() reads) the root carries `tx-phone`, the table
        is left empty and the ledger holds the rows; with no phone, the table is
        drawn exactly as before, the ledger is empty, and no `data-unsaved` is
        ever written on the page's Save.
     2. DAYS. Rows sit under one header per day: the weekday and date on the
        left, "Net ..." on the right. The net is the whole day's, also when
        "Show more" has revealed only part of it.
     3. ROWS. Each is one button, two lines, with NO letter/initial chip: the
        first thing on line 2 is the category's colour dot. An Excluded row is
        tagged and muted, a row the net leaves out for another reason (an
        account outside the budget, a transfer) is tagged "Not in budget" and
        muted the same way (D2, December 2026 audit), a row with a note carries the note icon, a split
        parent is tagged, an unreadable amount shows the file's own text.
     4. THE SHEET. Tapping a row opens role="dialog" aria-modal="true" named by
        its heading, with every edit the table row has (category, note,
        Excluded, split, copy, delete) and a Done button. An edit goes through
        the same row state: the row is marked unsaved (3px edge class), the
        page's Save is enabled and counts it (`data-unsaved`). It closes on Done,
        the scrim and Escape and focus returns to the row; Delete keeps its
        confirm.
     5. THE FILTER SHEET moves the page's OWN controls in and puts them back
        where they were: no id is duplicated, no handler re-attached.
     6. IDS. Every id the page's controls had (#txAccount, #txCategory,
        #txSearch ...) is still in the shell, once.
     7. "Show more" keeps working inside the grouped list.

     node tests/tx-phone-ledger.test.cjs */

const assert = require('assert');
const Module = require('module');
const fs = require('fs');
const path = require('path');

let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const eq = (a, b, m) => { assert.deepStrictEqual(a, b, m); checks++; };

const SRC = path.join(__dirname, '..', 'src') + path.sep;

/* The modal module is replaced, as the other Transactions suites do, so Delete's
   confirm can be answered and counted. */
const confirms = [];
const origLoad = Module._load;
Module._load = function (request, parent, ...rest) {
  if (parent && parent.filename && parent.filename.startsWith(SRC) && /(^|\/)modal(\.js)?$/.test(request)) {
    return {
      askFields: async () => null,
      confirmModal: async (_app, opts) => { confirms.push(opts); return false; },
      askSplit: async () => null, askRulesCleanup: async () => false, askBudgetReslice: async () => null,
    };
  }
  return origLoad.call(this, request, parent, ...rest);
};

const { stubObsidian } = require('./helpers/harness.cjs');
stubObsidian();
const { mountFor, pinClock } = require('./helpers/figures.cjs');
const { FakeEl, installDom } = require('./helpers/dom-stub.cjs');
installDom();

/* ---- the environment: a toggleable phone, a document that keeps its key handlers, a focus log ---- */
let phone = true;
global.window = global.window || {};
global.window.matchMedia = q => ({ matches: phone && /max-width:\s*600px/.test(q), addEventListener() {}, removeEventListener() {} });
const keyHandlers = [];
global.document.addEventListener = (type, fn) => { if (type === 'keydown') keyHandlers.push(fn); };
global.document.removeEventListener = (type, fn) => { const i = keyHandlers.indexOf(fn); if (i >= 0) keyHandlers.splice(i, 1); };
const focused = [];
const focusArgs = new Map();
FakeEl.prototype.focus = function (o) { focused.push(this); focusArgs.set(this, o); document.activeElement = this; };
/* A browser fires `change` on a text field when it loses focus after an edit; the
   stub does nothing on blur, so it is given that one behaviour. */
FakeEl.prototype.blur = function () {
  if (document.activeElement === this) { document.activeElement = document.body; this._fire('change'); }
};
/* The stub DOM, made to move nodes the way a browser does: appending a node that
   has a parent takes it out of that parent, it knows its next sibling, and
   insertBefore honours its reference. The filter sheet adopts the page's own
   controls and puts them back, and none of that can be proved on a stub that
   leaves a node in two parents' child lists. */
const stubAppend = FakeEl.prototype.append;
FakeEl.prototype.append = function (...kids) {
  for (const k of kids) if (k && typeof k === 'object' && k._parent && k._parent !== this) k._parent.removeChild(k);
  return stubAppend.apply(this, kids);
};
FakeEl.prototype.insertBefore = function (k, ref) {
  if (k._parent) k._parent.removeChild(k);
  k._parent = this;
  const i = ref ? this.children.indexOf(ref) : -1;
  if (i < 0) this.children.push(k); else this.children.splice(i, 0, k);
  return k;
};
Object.defineProperty(FakeEl.prototype, 'nextSibling', {
  configurable: true,
  get() { const p = this._parent; return p ? (p.children[p.children.indexOf(this) + 1] || null) : null; },
});

const B = 'Budget';
const HEAD = '---\naccount: "Cheque"\nmonth: 2026-11\n---\n\n'
  + '| Date | Description | Category | Amount | Excluded | Note | Split |\n|---|---|---|---:|---|---|---|\n';
const row = (date, desc, cat, amount, { excl = false, note = '', split = '' } = {}) =>
  `| ${date} | ${desc} | ${cat} | ${typeof amount === 'number' ? amount.toFixed(2) : amount} | ${excl ? 'yes' : ''} | ${note} | ${split} |\n`;
const book = extra => ({
  [`${B}/Settings.md`]: '---\nmonth_start_day: 1\ncurrency: "R"\ncountry: za\n---\n',
  [`${B}/Accounts/Cheque.md`]: '---\ntype: checking\ntx_label: "Cheque"\nbalance: 5000.00\nbalance_updated: 2026-10-31\n---\n',
  [`${B}/Categories/Groceries.md`]: '---\ntype: expense\ncolor: "#123456"\n---\n',
  [`${B}/Categories/Salary.md`]: '---\ntype: income\ncolor: "#2a7a4b"\n---\n',
  [`${B}/Transactions/Cheque/2026-11.md`]: HEAD + [
    row('2026-11-26', 'Checkers', 'Groceries', -150),
    row('2026-11-26', 'Gift from Gran', 'Salary', 40, { note: 'birthday' }),
    row('2026-11-26', 'Moved to savings', 'Groceries', -999, { excl: true }),
    row('2026-11-25', 'Salary', 'Salary', 20000.5),
    row('2026-11-24', 'Supermarket', 'Groceries', -900, { excl: true, split: 'parent' }),
    row('2026-11-24', 'Supermarket', 'Groceries', -600, { split: 'part' }),
    row('2026-11-24', 'Supermarket', 'Groceries', -300, { split: 'part' }),
    row('2026-11-23', 'Flat rent', 'Groceries', '-13 038,0O'),
    ...(extra || []),
  ].join(''),
});

const walk = (n, f, out = []) => { for (const c of n.children || []) { if (c.nodeType === 1) { if (f(c)) out.push(c); walk(c, f, out); } } return out; };
const cls = (n, c) => !!(n && n._cls && n._cls.has(c));
const byClass = (n, c) => walk(n, e => cls(e, c));
const text = n => n.textContent.replace(/\s+/g, ' ').trim();
const tick = () => new Promise(r => setTimeout(r, 0));
const rowsOf = ledger => walk(ledger, e => e.tagName === 'BUTTON' && cls(e, 'txm-row'));
const rowNamed = (ledger, desc, nth = 0) => rowsOf(ledger).filter(r => text(byClass(r, 'txm-m')[0]) === desc)[nth];
const layers = ctx => byClass(ctx.root, 'txm-layer');
const BEHIND = ['.topbar', '.main-content', '#bvDock'];
const { readRules } = require('./helpers/css-sources.cjs');
const decl = (selector, prop) => {
  const hits = readRules().filter(r => r.selectors.includes(selector)).flatMap(r => r.decls.filter(d => d.prop === prop));
  return hits.length ? hits[hits.length - 1].value : undefined;
};

async function open(extra) {
  const unpin = pinClock('2026-11-28');
  const M = await mountFor(book(extra), { period: '2026-11' });
  M.unpin = unpin;
  M.ctx.switchView = () => {};
  return M;
}

(async () => {
  /* ---- 3b. a row the day's net leaves out says so (D2) --------------------------- */
  phone = true;
  {
    const unpin = pinClock('2026-11-28');
    const M = await mountFor({
      ...book([row('2026-11-22', 'Corner shop', 'Groceries', -780), row('2026-11-21', 'To savings', 'Transfer', -5000)]),
      [`${B}/Accounts/Joint.md`]: '---\ntype: checking\ntx_label: "Joint"\nbalance: 900.00\nbalance_updated: 2026-10-31\nbudget: false\n---\n',
      [`${B}/Categories/Transfer.md`]: '---\ntype: transfer\n---\n',
      [`${B}/Transactions/Joint/2026-11.md`]: HEAD.replace('"Cheque"', '"Joint"') + row('2026-11-22', 'Joint shop', 'Groceries', -186),
    }, { period: '2026-11' });
    M.ctx.renderTransactions();
    const ledger = M.ctx.$('#txLedger');
    const day = byClass(ledger, 'txm-day').find(d => rowNamed(d, 'Joint shop'));
    eq(text(byClass(day, 'txm-dayh-n')[0]), 'Net −R 780,00', 'fixture: the net leaves the joint account out');
    const tagsOf = r => byClass(r, 'txm-tag').map(text);
    eq(tagsOf(rowNamed(ledger, 'Joint shop')), ['Not in budget'], 'the row on an account outside the budget says it is not in the net');
    ok(cls(rowNamed(ledger, 'Joint shop'), 'is-excl'), 'and is muted like an Excluded one');
    eq(tagsOf(rowNamed(ledger, 'To savings')), ['Not in budget'], 'and so does a transfer, on a day with no net at all');
    eq([tagsOf(rowNamed(ledger, 'Corner shop')), cls(rowNamed(ledger, 'Corner shop'), 'is-excl')], [[], false], 'the row that IS the net carries no mark');
    eq(tagsOf(rowNamed(ledger, 'Moved to savings')), ['Excl.'], 'an Excluded row keeps its own tag, once');
    eq(tagsOf(rowNamed(ledger, 'Flat rent')).length, 1, 'and an unreadable amount keeps its own');
    unpin(); M.restore();
  }

  /* ---- 6. ids: the shell still has every control, once ------------------------ */
  {
    const shell = fs.readFileSync(path.join(SRC, 'shell.js'), 'utf8');
    for (const id of ['txAccount', 'txCategory', 'txSubcategory', 'txSearch', 'txWholeHistory', 'txCount', 'txExport',
      'txReport', 'txDeleteFiltered', 'txNewAccount', 'txAdd', 'txSave', 'txTable', 'txLedger', 'txFilterBtn']) {
      eq((shell.match(new RegExp(`id="${id}"`, 'g')) || []).length, 1, `#${id} is in the shell exactly once`);
    }
    const ctl = fs.readFileSync(path.join(SRC, 'controller.js'), 'utf8');
    ok(/attributeFilter:\s*\[\s*'disabled',\s*'data-unsaved'\s*\]/.test(ctl), 'the dock watches the page Save for data-unsaved as well as disabled');
    ok(/id="dockSaveCount"/.test(shell), 'the dock Save carries the count badge');
    const phoneSrc = fs.readFileSync(path.join(SRC, 'views', 'tx-phone.js'), 'utf8');
    ok(!/innerHTML|outerHTML|insertAdjacentHTML/.test(phoneSrc), 'the phone view builds nodes, never HTML strings');
  }

  /* ---- CSS pins from the browser / iOS review (each would fail if reverted) ----- */
  {
    const R = '.budget-app-root';
    eq(decl(`${R} .txm-sheet select`, 'background-blend-mode'), 'normal', 'the sheet\'s selects reset Obsidian\'s hard-light blend, which hid the chevron on the light theme');
    eq(decl(`${R} .txm-sheet select`, 'max-width'), 'none', 'and the page\'s 200px .category-select cap, so the Category field is full width');
    const pad = decl(`${R} .txm-sheet-f`, 'padding') || '';
    ok(/max\(\s*calc\(16px \+ env\(safe-area-inset-bottom, 0px\)\),\s*var\(--bv-dock-bottom\)\s*\)/.test(pad), 'the footer of both sheets clears Obsidian\'s floating toolbar (--bv-dock-bottom), not just the home indicator: ' + pad);
    eq(decl(`${R}.tx-phone .txm-fig`, 'display'), 'inline', 'the figure is inline: an inline-block figure grew every row past two lines');
    eq(decl(`${R}.tx-phone .txm-sg`, 'line-height'), '1', 'the small sign has line-height 1, so it does not grow the line');
    eq(decl(`${R} .txm-cur`, 'line-height'), '1', 'nor does the small currency symbol');
    eq(decl(`${R}.tx-phone .txm-tag`, 'line-height'), '13px', 'a tag (13px + 2px border) is line 2\'s own 15px, so Excl. rows are no taller');
    const src = fs.readFileSync(path.join(SRC, 'bottom-sheet.js'), 'utf8');
    ok(/sheet\.focus\(\{ preventScroll: true \}\)/.test(src), 'the sheet takes focus without scrolling the page behind it');
  }

  /* ---- 1. the gate: not a phone ------------------------------------------------ */
  phone = false;
  {
    const M = await open();
    const { ctx } = M;
    ctx.renderTransactions();
    ok(!cls(ctx.root, 'tx-phone'), 'no phone: the root is not tx-phone');
    ok(walk(ctx.$('#txTable'), e => e.tagName === 'TR').length >= 8, 'no phone: the table is drawn');
    eq(ctx.$('#txLedger').children.length, 0, 'no phone: the ledger is empty');
    ok(!ctx.$('#txSave').hasAttribute('data-unsaved'), 'no phone: the page Save never carries data-unsaved');
    const tableNote = walk(ctx.$('#txTable'), e => e.tagName === 'INPUT' && e.attrs.type === 'text')[0];
    tableNote.value = 'edited on a desktop';
    tableNote._fire('change');
    ok(!ctx.$('#txSave').disabled, 'no phone: an edit in the table still enables Save, as it always did');
    ok(!ctx.$('#txSave').hasAttribute('data-unsaved'), 'no phone: and still no data-unsaved (the badge is a phone-only feature)');
    M.unpin(); M.restore();
  }

  /* ---- 1-3. a phone: days and rows ------------------------------------------- */
  phone = true;
  {
    const M = await open();
    const { ctx } = M;
    ctx.renderTransactions();
    const ledger = ctx.$('#txLedger');
    ok(cls(ctx.root, 'tx-phone'), 'phone: the root is tx-phone');
    eq(ctx.$('#txTable').children.length, 0, 'phone: the table is left empty');

    /* 2. days */
    const days = byClass(ledger, 'txm-day');
    eq(days.length, 4, 'four dates, four day groups');
    const head = d => ({ date: text(byClass(d, 'txm-dayh-d')[0]), net: (byClass(d, 'txm-dayh-n')[0] ? text(byClass(d, 'txm-dayh-n')[0]) : '') });
    eq(head(days[0]), { date: 'Thu, Nov 26', net: 'Net −R 110,00' },
      'the day header: weekday and date on the left; the net on the right skips the Excluded R999 (−150 + 40)');
    eq(head(days[1]), { date: 'Wed, Nov 25', net: 'Net +R 20 000,50' }, 'a credit-only day nets positive, with its plus');
    eq(head(days[2]), { date: 'Tue, Nov 24', net: 'Net −R 900,00' }, 'a split counts once: the parent is out, its two parts (600 + 300) are in');
    eq(head(days[3]), { date: 'Mon, Nov 23', net: '1 unreadable' }, 'a day with only an unreadable amount has no net, and says so');
    ok(byClass(days[0], 'txm-dayh').length === 1 && days[0].children[0].attrs.role === 'heading', 'each day starts with its header, a heading');

    /* 3. rows */
    const all = rowsOf(ledger);
    eq(all.length, 8, 'every row is on screen');
    for (const r of all) {
      eq(r.attrs['aria-haspopup'], 'dialog', 'a row is a button that opens a dialog');
      ok(/^row:\d+$/.test(r.attrs['data-focus-key']), 'and carries its focus key');
      eq(r.children[0] && r.children[0]._cls.has('txm-mid'), true, 'the title block is the first thing in the row: nothing sits before the merchant');
      eq(walk(r, e => ['chip', 'txm-chip', 'txm-ini', 'txm-initial', 'txm-letter'].some(c => cls(e, c))).length, 0, 'no letter or initial chip');
    }
    const checkers = rowNamed(ledger, 'Checkers');
    const l2 = byClass(checkers, 'txm-l2')[0];
    ok(cls(l2.children[0], 'txm-dot') && /--cat-dot:#123456/.test(l2.children[0].attrs.style), 'line 2 starts with the category\'s own colour dot');
    eq(text(byClass(l2, 'txm-t')[0]), 'Groceries · Cheque', 'then the category and the account');
    eq(byClass(byClass(checkers, 'txm-l1')[0], 'txm-m').length, 1, 'line 1 is the merchant and the amount');
    const amt = byClass(checkers, 'txm-amt')[0];
    eq([text(amt), text(byClass(amt, 'txm-cur')[0])], ['−R 150,00', 'R'], 'the amount reads as one string, with the one-character symbol in its own small span (no ::first-letter, which needs a block box)');
    ok(cls(byClass(rowNamed(ledger, 'Gift from Gran'), 'txm-amt')[0], 'is-credit'), 'a credit is green');
    eq(byClass(rowNamed(ledger, 'Gift from Gran'), 'txm-note').length, 1, 'a row with a note carries the note icon');
    eq(byClass(checkers, 'txm-note').length, 0, 'and one without does not');
    const excl = rowNamed(ledger, 'Moved to savings');
    ok(cls(excl, 'is-excl') && text(byClass(excl, 'txm-tag')[0]) === 'Excl.', 'an Excluded row is muted and tagged');
    const parent = rowNamed(ledger, 'Supermarket', 0), part = rowNamed(ledger, 'Supermarket', 1);
    ok(cls(parent, 'is-parent') && text(byClass(parent, 'txm-tag')[0]) === 'Split', 'a split parent is tagged');
    ok(!cls(part, 'is-parent') && byClass(part, 'txm-tag').length === 0, 'and its parts are ordinary rows');
    const bad = rowNamed(ledger, 'Flat rent');
    ok(cls(byClass(bad, 'txm-amt')[0], 'is-unread') && text(byClass(bad, 'txm-amt')[0]) === '-13 038,0O', 'an unreadable amount shows the file\'s own text, never "R 0,00"');
    ok(byClass(bad, 'txm-tag').some(t => /Could not read/.test(text(t))), 'and is tagged');
    ok(all.every(r => !cls(r, 'is-edited')), 'nothing is waiting for Save yet');

    /* 4. the row sheet */
    eq(layers(ctx).length, 0, 'no sheet until a row is tapped');
    checkers._fire('click');
    eq(layers(ctx).length, 1, 'tapping a row opens one sheet');
    let sheet = byClass(layers(ctx)[0], 'txm-sheet')[0];
    eq([sheet.attrs.role, sheet.attrs['aria-modal']], ['dialog', 'true'], 'the sheet is role=dialog aria-modal');
    const named = walk(sheet, e => e.attrs.id === sheet.attrs['aria-labelledby'])[0];
    ok(named && text(named) === 'Checkers', 'and is labelled by its heading, the merchant');
    ok(sheet.attrs.tabindex === '-1' && focused[focused.length - 1] === sheet, 'focus moves to the sheet as a whole');
    for (const sel of BEHIND) ok(ctx.$(sel).hasAttribute('inert'), `${sel} is inert behind the sheet`);
    const sel = walk(sheet, e => e.tagName === 'SELECT' && cls(e, 'category-select'))[0];
    const note = walk(sheet, e => e.tagName === 'INPUT' && e.attrs.type === 'text')[0];
    const tick1 = walk(sheet, e => e.tagName === 'INPUT' && e.attrs.type === 'checkbox')[0];
    const acts = byClass(sheet, 'txm-ab');
    ok(sel && note && tick1, 'the sheet has the category, the note and the Excluded tick');
    eq(acts.length, 3, 'and Split, Copy and Delete');
    ok(cls(acts[2], 'is-del'), 'Delete is last, and marked');
    const done = byClass(sheet, 'txm-done')[0];
    ok(done && text(done) === 'Done', 'and a Done button');

    /* an edit goes through the same row state: marked, counted, Save enabled */
    note.value = 'weekly shop';
    note._fire('change');
    ok(!ctx.$('#txSave').disabled, 'the page Save is enabled by an edit made in the sheet');
    eq(ctx.$('#txSave').attrs['data-unsaved'], '1', 'and counts it, for the dock badge');
    ok(cls(rowNamed(ledger, 'Checkers'), 'is-edited'), 'the edited row carries the unsaved edge');
    eq(byClass(rowNamed(ledger, 'Checkers'), 'txm-note').length, 1, 'and its line 2 now has a note icon');
    eq(layers(ctx).length, 1, 'the sheet stays open under the redraw');
    for (const sel2 of BEHIND) ok(ctx.$(sel2).hasAttribute('inert'), `${sel2} stays inert through the redraw`);
    tick1.checked = true;
    tick1._fire('change');
    eq(ctx.$('#txSave').attrs['data-unsaved'], '1', 'a second edit to the same row is still one unsaved row');
    const net = () => text(byClass(byClass(ctx.$('#txLedger'), 'txm-day')[0], 'txm-dayh-n')[0]);
    eq(net(), 'Net +R 40,00', 'the day net follows the edit (Checkers is now Excluded)');
    ok(cls(rowNamed(ledger, 'Checkers'), 'is-excl'), 'and the row is muted');

    /* closing: Done */
    sheet = byClass(layers(ctx)[0], 'txm-sheet')[0];
    byClass(sheet, 'txm-done')[0]._fire('click');
    eq(layers(ctx).length, 0, 'Done closes the sheet');
    for (const sel2 of BEHIND) ok(!ctx.$(sel2).hasAttribute('inert'), `${sel2} is released`);
    ok(focused[focused.length - 1] === rowNamed(ledger, 'Checkers'), 'and focus returns to the row (the rebuilt one, found by its key)');

    /* closing: scrim, Escape */
    rowNamed(ledger, 'Checkers')._fire('click');
    byClass(layers(ctx)[0], 'txm-scrim')[0]._fire('click');
    eq(layers(ctx).length, 0, 'a tap on the dim area closes the sheet');
    rowNamed(ledger, 'Checkers')._fire('click');
    eq(keyHandlers.length, 1, 'an open sheet listens for Escape');
    keyHandlers.slice().forEach(h => h({ key: 'Escape', preventDefault() {}, stopPropagation() {} }));
    eq(layers(ctx).length, 0, 'Escape closes it');
    eq(keyHandlers.length, 0, 'and stops listening');
    ok(focused[focused.length - 1] === rowNamed(ledger, 'Checkers'), 'focus is on the row again');

    /* the sheet is focused with preventScroll */
    rowNamed(ledger, 'Flat rent')._fire('click');
    sheet = byClass(layers(ctx)[0], 'txm-sheet')[0];
    eq(focusArgs.get(sheet), { preventScroll: true }, 'focus moves to the sheet with preventScroll');
    byClass(sheet, 'txm-done')[0]._fire('click');

    /* a note still being typed is kept when the sheet is closed without a blur */
    rowNamed(ledger, 'Salary')._fire('click');
    sheet = byClass(layers(ctx)[0], 'txm-sheet')[0];
    const typing = walk(sheet, e => e.tagName === 'INPUT' && e.attrs.type === 'text')[0];
    typing.value = 'march bonus';
    document.activeElement = typing;                        // the caret is still in the field
    ok(!cls(rowNamed(ledger, 'Salary'), 'is-edited'), 'typing alone has not committed yet (change fires on blur)');
    byClass(layers(ctx)[0], 'txm-scrim')[0]._fire('click'); // closes with no explicit blur
    eq(layers(ctx).length, 0, 'the scrim closes the sheet');
    ok(cls(rowNamed(ledger, 'Salary'), 'is-edited'), 'the note typed in the open field was committed, not dropped');
    eq(ctx.$('#txSave').attrs['data-unsaved'], '2', 'and counted (Checkers + Salary)');
    eq(ctx.S.txFiles && Object.values(ctx.S.txFiles).flatMap(f => f.rows).find(r => r.desc === 'Salary').note, 'march bonus', 'on the row itself');

    /* a successful Save takes the unsaved marks off the rows */
    eq(rowsOf(ctx.$('#txLedger')).filter(r => cls(r, 'is-edited')).length, 2, 'two rows are marked before the save');
    await ctx.saveTransactions();
    ok(rowsOf(ctx.$('#txLedger')).every(r => !cls(r, 'is-edited')), 'after Save no row carries the unsaved edge');
    eq(walk(ctx.$('#txLedger'), e => cls(e, 'sr-only') && /Unsaved change/.test(text(e))).length, 0, 'nor the sr-only "Unsaved change" text');
    ok(!ctx.$('#txSave').hasAttribute('data-unsaved'), 'and the count is gone');

    /* a split parent's sheet: the chip, no Copy */
    rowNamed(ledger, 'Supermarket', 0)._fire('click');
    sheet = byClass(layers(ctx)[0], 'txm-sheet')[0];
    ok(walk(sheet, e => e.tagName === 'BUTTON' && cls(e, 'caveat-chip-btn')).length === 1, 'a split parent offers its chip where the Excluded tick would be');
    eq(byClass(sheet, 'txm-ab').length, 2, 'and no Copy (a parent is not copied)');
    byClass(sheet, 'txm-done')[0]._fire('click');

    /* Delete keeps its confirm */
    const before = Object.values(ctx.S.txFiles).reduce((n, f) => n + f.rows.length, 0);
    rowNamed(ledger, 'Gift from Gran')._fire('click');
    sheet = byClass(layers(ctx)[0], 'txm-sheet')[0];
    byClass(sheet, 'txm-ab').filter(b => cls(b, 'is-del'))[0]._fire('click');
    await tick();
    eq(layers(ctx).length, 0, 'Delete closes the sheet before its dialog');
    eq(confirms.length, 1, 'and asks first');
    eq(Object.values(ctx.S.txFiles).reduce((n, f) => n + f.rows.length, 0), before, 'a declined confirm deletes nothing');

    /* 5. the filter sheet */
    const filters = new FakeEl('div'), actions = new FakeEl('div'), wholeLabel = new FakeEl('label');
    wholeLabel._cls.add('tx-whole');
    wholeLabel.append(ctx.$('#txWholeHistory'));
    filters.append(ctx.$('#txAccount'), ctx.$('#txCategory'), ctx.$('#txSubcategory'), ctx.$('#txSearch'), wholeLabel);
    actions.append(ctx.$('#txFilterBtn'), ctx.$('#txCount'), ctx.$('#txExport'), ctx.$('#txReport'), ctx.$('#txAdd'));
    const order = [...filters.children];
    const actionOrder = [...actions.children];
    ctx.$('#txFilterBtn')._fire('click');
    eq(layers(ctx).length, 1, 'the filter button opens a sheet');
    sheet = byClass(layers(ctx)[0], 'txm-sheet')[0];
    eq([sheet.attrs.role, sheet.attrs['aria-modal']], ['dialog', 'true'], 'a dialog too');
    ok(walk(sheet, e => e.attrs.id === sheet.attrs['aria-labelledby']).length === 1, 'labelled by its heading');
    for (const id of ['#txAccount', '#txCategory', '#txWholeHistory', '#txCount', '#txExport', '#txReport']) {
      ok(sheet.contains(ctx.$(id)), `${id} is the page's own control, moved into the sheet`);
    }
    ok(!filters.contains(ctx.$('#txAccount')) && filters.contains(ctx.$('#txSearch')), 'moved, not copied; the search stays in the top bar');
    ok(byClass(sheet, 'txm-x').length === 1, 'with a close button');
    byClass(sheet, 'txm-done')[0]._fire('click');
    eq(layers(ctx).length, 0, 'Done closes it');
    eq(filters.children, order, 'every control is back where it was, in order');
    eq(actions.children, actionOrder, 'the action buttons too');
    ok(focused[focused.length - 1] === ctx.$('#txFilterBtn'), 'focus returns to the filter button');
    ctx.$('#txFilterBtn')._fire('click');
    byClass(layers(ctx)[0], 'txm-x')[0]._fire('click');
    eq(layers(ctx).length, 0, 'the close button closes it');

    M.unpin(); M.restore();
  }

  /* ---- 2 and 7. Show more, inside the grouped list ----------------------------- */
  {
    const bulk = Array.from({ length: 130 }, (_, i) => row('2026-11-27', `Bulk ${i}`, 'Groceries', -1));
    const M = await open(bulk);
    const { ctx } = M;
    ctx.renderTransactions();
    const ledger = ctx.$('#txLedger');
    eq(rowsOf(ledger).length, 100, 'the first page is 100 rows');
    const first = byClass(ledger, 'txm-day')[0];
    eq(text(byClass(first, 'txm-dayh-d')[0]), 'Fri, Nov 27', 'the newest day leads');
    eq(text(byClass(first, 'txm-dayh-n')[0]), 'Net −R 130,00', 'its net is the whole day\'s (130 rows), though only 100 are on screen');
    const more = byClass(ledger, 'txm-more')[0];
    ok(more, 'a Show more button ends the list');
    more._fire('click');
    eq(rowsOf(ledger).length, 138, 'pressing it doubles the page: every row is there');
    eq(byClass(ledger, 'txm-more').length, 0, 'and the button is gone');
    eq(byClass(ledger, 'txm-day').length, 5, 'under five day headers');
    M.unpin(); M.restore();
  }

  console.log(`PASS tx-phone-ledger — gate, day headers + net, row markup (no initial chip), row sheet (dialog, edits, unsaved count, close paths, delete confirm), filter sheet (controls moved and restored), Show more (${checks} checks)`);
})().catch(e => { console.error(e); process.exit(1); });
