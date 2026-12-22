'use strict';
/* The Add receipt dialog: paste a receipt's text, check what was read, save.

   Two steps in one modal. The first takes text — Live Text's Copy All from a
   photo of the slip, or nothing at all for a receipt typed in by hand. The
   second is the review table, and it is the real interface: OCR of a long
   slip is never trusted to be right (see receipt-parse.js's header for what
   it gets wrong), so every line is editable, lines can be added and removed,
   and the footer keeps the one check that matters in view — do the lines add
   up to what the slip says was paid.

   It argues, it does not correct: a receipt that does not add up can still
   be saved (the reader may know the slip is right and one line is
   unreadable), but the Save button then says so in its own words. */

const { Setting } = require('obsidian');
// Obsidian's Modal, held while the privacy screen is up (budget-modal.js).
const { BudgetModal: Modal } = require('./budget-modal');
const { el } = require('./dom');
const { normalizeAmount, roundCents } = require('./amount');
const { askFields } = require('./modal');
const { parseReceiptText, itemsTotal } = require('./receipt-parse');
const { suggestFiling, FOOD_CATEGORIES, OTHER } = require('./receipt-file');
const { todayIso } = require('./dates');
const i18n = require('./i18n');
const { foodCategoryKey } = require('./food-category-key');
/* A category's name on screen; what is stored and compared is the word itself. */
const catLabel = name => { const k = foodCategoryKey(name); return k ? i18n.t('food.cat.' + k) : name; };

const NEW_CAT = '\u0001new';

/* Three made-up slips, one per thing the reader can paste. Shown under
   "See what to paste" and loadable with one tap so the review table can be
   tried before a real slip is at hand. A receipt read from one of these
   cannot be saved — the Save button says why — so trying the dialog never
   leaves a pretend shop in the vault. */
const EXAMPLES = [
  {
    label: () => i18n.t('rc.ex.checkers.label'),
    note: () => i18n.t('rc.ex.checkers.note'),
    text: [
      'SHOPRITE CHECKERS (PTY) LTD', 'SAMPLETOWN Tel No +27 00 000 0000',
      'APPROVED AMOUNT: R118.97', 'TAX INVOICE',
      'Item/GTIN 6000000000011', 'CLOVR FCRM 2L                 R37.99A',
      ' XTRASAVE 2L CLOV                -R8.00',
      'Item/GTIN 6000000000028', 'APPLES 1.5KG (V)              R29.99A',
      'Item/GTIN 6000000000035', 'CHOC SLAB 80G                 R58.99',
      'TOTAL [3]                    R118.97',
      'Today you saved R8.00',
      'Date Time Store Reg Txn', '14/02/26 09:30 225 001 001',
    ].join('\n'),
  },
  {
    label: () => i18n.t('rc.ex.other.label'),
    note: () => i18n.t('rc.ex.other.note'),
    text: [
      'Sample The Butcher', 'Date :14 Feb 2026', 'Time :09:15:42', 'TAX INVOICE',
      '--------------------------------',
      'Free Range Biltong', '  0.250 @   100.00        100.00',
      'Beef Mince', '  1.05 @   150.00         150.00',
      '--------------------------------',
      'Sub Total               250.00', 'E.F.T                   250.00',
    ].join('\n'),
  },
  {
    label: () => i18n.t('rc.ex.hand.label'),
    note: () => i18n.t('rc.ex.hand.note'),
    text: ['Farm stall', '2026-02-14', 'Eggs 18 75', 'Honey 500g 89.90', 'Spinach 2 x 12.50  25.00', 'Total 189.90'].join('\n'),
  },
];
const isExample = text => EXAMPLES.some(e => e.text.trim() === String(text || '').trim());

const r2 = v => roundCents(Number(v) || 0);
const toAmount = s => {
  const v = normalizeAmount(String(s ?? '').trim());
  return v == null || Number.isNaN(v) ? null : v;
};

/* Keys, not sentences: this table is built when the module loads, before the
   reader's language is known, so each problem is turned into words when it is
   shown. */
const PROBLEM_TEXT = {
  'no-items': () => i18n.t('rc.problem.noItems'),
  'no-date': () => i18n.t('rc.problem.noDate'),
  'no-total': () => i18n.t('rc.problem.noTotal'),
  'unpriced': p => i18n.t('rc.problem.unpriced', { count: p.n }),
  'count-mismatch': p => i18n.t('rc.problem.countMismatch', { slip: p.slip, found: p.found }),
  'saved-mismatch': (p, money) => i18n.t('rc.problem.savedMismatch', { slip: money(p.slip), items: money(p.items) }),
  'sum-mismatch': () => i18n.t('rc.problem.sumMismatch'),
};

const HOW_TO = [
  [() => i18n.t('rc.howto.iphone.lead'), () => i18n.t('rc.howto.iphone.rest')],
  [() => i18n.t('rc.howto.mac.lead'), () => i18n.t('rc.howto.mac.rest')],
  [() => i18n.t('rc.howto.paste.lead'), () => i18n.t('rc.howto.paste.rest')],
];

class ReceiptModal extends Modal {
  /* opts: { money, foodItems (Map), categories (string[]) } */
  constructor(app, opts, resolve) {
    super(app);
    this.opts = opts;
    this.resolve = resolve;
    this.result = null;
  }

  onOpen() {
    // Body-mounted, so outside the plugin root and its `lang` (i18n.js followLanguage).
    i18n.followLanguage(this.modalEl);
    this.titleEl.setText(i18n.t('rc.title'));
    this.modalEl.addClass('bv-receipt-modal');
    this.stepPaste();
  }

  onClose() {
    this.contentEl.empty();
    this.resolve(this.result);
  }

  /* ---- step 1 ---------------------------------------------------------- */
  stepPaste() {
    const c = this.contentEl;
    c.empty();
    c.append(el('ol', { class: 'bv-receipt-howto' },
      ...HOW_TO.map(([lead, rest]) => el('li', {}, el('b', {}, lead() + ' '), rest()))));
    const ta = el('textarea', {
      class: 'bv-receipt-paste', rows: '9', spellcheck: 'false', autocorrect: 'off', autocapitalize: 'off',
      placeholder: i18n.t('rc.paste.placeholder'),
      'aria-label': i18n.t('rc.aria.text'),
    });
    ta.value = this.pasted || '';
    ta.addEventListener('input', () => { this.pasted = ta.value; });
    c.append(ta);

    /* Examples, closed by default: the reader who already knows what to do
       sees the box and two buttons, nothing more. */
    const ex = el('details', { class: 'bv-receipt-examples' }, el('summary', {}, i18n.t('rc.examples.summary')));
    for (const e of EXAMPLES) {
      const use = el('button', { type: 'button', class: 'btn-ghost btn-ghost-sm' }, i18n.t('rc.example.use'));
      use.addEventListener('click', () => { ta.value = e.text; this.pasted = e.text; this.read(e.text); });
      ex.append(el('div', { class: 'bv-receipt-example' },
        el('div', { class: 'bv-receipt-example-h' }, el('b', {}, e.label()), use),
        el('div', { class: 'bv-receipt-example-note' }, e.note()),
        el('pre', {}, e.text)));
    }
    c.append(ex);
    c.append(el('p', { class: 'bv-receipt-hint' },
      i18n.t('rc.privacy')));

    const foot = new Setting(c);
    foot.addButton(b => b.setButtonText(i18n.t('rc.btn.typeIn')).onClick(() => this.stepReview(null)));
    foot.addButton(b => b.setButtonText(i18n.t('rc.btn.read')).setCta().onClick(() => this.read(ta.value)));
    setTimeout(() => ta.focus(), 0);
  }

  read(text) {
    if (!String(text || '').trim()) return this.stepReview(null);
    const known = {};
    for (const [k, v] of this.opts.foodItems || new Map()) if (v.barcode) known[k] = v;
    this.fromExample = isExample(text);
    this.stepReview(parseReceiptText(text, { known }));
  }

  /* ---- step 2 ---------------------------------------------------------- */
  stepReview(parsed) {
    const map = this.opts.foodItems || new Map();
    const p = parsed || { store: '', date: todayIso(), time: '', total: null, items: [], problems: [] };
    this.r = {
      store: p.store || '', date: p.date || '', time: p.time || '',
      total: p.total,
      items: p.items.map(it => {
        const f = suggestFiling(it, map);
        return { barcode: it.barcode || '', name: it.name, amount: it.amount, discount: it.discount || 0, category: f.category, healthy: f.healthy };
      }),
    };
    if (!parsed) this.fromExample = false;
    if (!this.r.items.length) this.r.items.push(blankLine());
    /* sum-mismatch and rounding live in the footer, which recomputes as the
       reader edits; a list item would go stale the moment a price changed. */
    this.problems = (p.problems || []).filter(x => !['sum-mismatch', 'rounding', 'no-items'].includes(x.code));
    this.cats = [...new Set([...FOOD_CATEGORIES, ...(this.opts.categories || []), ...this.r.items.map(i => i.category)])];

    const c = this.contentEl;
    c.empty();
    const head = el('div', { class: 'bv-receipt-head' });
    const field = (label, key, attrs = {}) => {
      /* No aria-label: the <label> this returns wraps the input, so the
         field is already named by the words printed above it. The attribute
         repeated them, and would have had to stay English beside a visible
         English label — a name that differs from its own label is worse than
         either (it breaks "say what you see" for voice control). */
      const input = el('input', { class: 'form-control form-control-sm', value: this.r[key] ?? '', ...attrs });
      input.addEventListener('input', () => {
        this.r[key] = key === 'total' ? toAmount(input.value) : input.value.trim();
        this.refresh();
      });
      return el('label', { class: 'bv-receipt-field' }, el('span', { class: 'l' }, label), input);
    };
    head.append(
      field(i18n.t('food.col.shop'), 'store'),
      field(i18n.t('tx.col.date'), 'date', { type: 'date' }),
      field(i18n.t('rc.field.time'), 'time', { placeholder: i18n.t('rc.field.timeFormat'), inputmode: 'numeric' }),
      field(i18n.t('rc.field.total'), 'total', { inputmode: 'decimal', value: this.r.total == null ? '' : this.r.total.toFixed(2) }));
    c.append(head);

    if (this.fromExample) {
      c.append(el('p', { class: 'bv-receipt-example-banner', role: 'note' },
        i18n.t('rc.example.banner')));
    }
    c.append(el('p', { class: 'bv-receipt-hint' },
      i18n.t('rc.review.hint')));
    if (this.problems.length) {
      c.append(el('ul', { class: 'bv-receipt-problems', role: 'status' },
        ...this.problems.map(x => el('li', {}, (PROBLEM_TEXT[x.code] || (() => x.code))(x, this.opts.money)))));
    }

    this.linesEl = el('div', { class: 'bv-receipt-lines' });
    c.append(this.linesEl);
    const add = el('button', { type: 'button', class: 'btn-ghost btn-ghost-sm' }, i18n.t('rc.btn.addLine'));
    add.addEventListener('click', () => { this.r.items.push(blankLine()); this.renderLines(); this.refresh(); });
    c.append(add);

    this.footEl = el('div', { class: 'bv-receipt-foot', role: 'status', 'aria-live': 'polite' });
    c.append(this.footEl);

    const foot = new Setting(c);
    foot.addButton(b => b.setButtonText(i18n.t('wiz.back')).onClick(() => this.stepPaste()));
    foot.addButton(b => { this.saveBtn = b; b.setCta().onClick(() => this.submit()); });

    this.renderLines();
    this.refresh();
    if (!parsed) this.focusLine(0);
  }

  renderLines() {
    const box = this.linesEl;
    box.empty();
    box.append(el('div', { class: 'bv-receipt-line bv-receipt-line-h', 'aria-hidden': 'true' },
      el('span', {}, i18n.t('food.col.item')), el('span', {}, i18n.t('rc.col.price')), el('span', {}, i18n.t('rc.col.discount')),
      el('span', {}, i18n.t('bud.col.category')), el('span', {}, i18n.t('food.col.healthy')), el('span', {}, '')));
    this.r.items.forEach((it, i) => {
      /* data-line is how focusLine() finds this field. It used to look it up
         by its aria-label, which is a translated sentence now. */
      const name = el('input', { class: 'form-control form-control-sm', value: it.name || '', 'data-line': String(i), 'aria-label': i18n.t('rc.aria.item', { n: i + 1 }) });
      /* A line typed by hand files itself as the name is typed — HONEY goes
         to Pantry without a trip to the picker — until the reader picks a
         category themselves, after which their choice stands. */
      name.addEventListener('input', () => {
        it.name = name.value;
        if (it.typed && !it.catPicked) {
          const guess = suggestFiling({ barcode: it.barcode, name: it.name }, this.opts.foodItems || new Map());
          it.category = guess.category;
          if (guess.healthy) it.healthy = true;
          if (!this.cats.includes(it.category)) this.cats.push(it.category);
          if (![...cat.options].some(o => o.value === it.category)) cat.insertBefore(el('option', { value: it.category }, catLabel(it.category)), cat.lastChild);
          cat.value = it.category;
          healthy.checked = !!it.healthy;
        }
        this.refresh();
      });
      const amt = el('input', { class: 'form-control form-control-sm num', inputmode: 'decimal', value: it.amount == null ? '' : it.amount.toFixed(2), 'aria-label': i18n.t('rc.aria.price', { n: i + 1 }) });
      amt.addEventListener('input', () => { it.amount = toAmount(amt.value); this.refresh(); });
      const disc = el('input', { class: 'form-control form-control-sm num', inputmode: 'decimal', value: it.discount ? it.discount.toFixed(2) : '', placeholder: '0.00', 'aria-label': i18n.t('rc.aria.discount', { n: i + 1 }) });
      /* A discount is money off, so it is stored negative whichever way it
         was typed — "10" in the Discount box means R10 off, never R10 on. */
      disc.addEventListener('input', () => { const v = toAmount(disc.value); it.discount = v ? -Math.abs(v) : 0; this.refresh(); });
      const cat = this.categorySelect(it.category, v => { it.category = v; it.catPicked = true; });
      cat.setAttribute('aria-label', i18n.t('rc.aria.category', { n: i + 1 }));
      const healthy = el('input', { type: 'checkbox', 'aria-label': i18n.t('rc.aria.healthy', { n: i + 1 }) });
      healthy.checked = !!it.healthy;
      healthy.addEventListener('change', () => { it.healthy = healthy.checked; });
      const del = el('button', { type: 'button', class: 'btn-ghost btn-ghost-sm', 'aria-label': i18n.t('rc.aria.remove', { n: i + 1 }) }, '✕');
      del.addEventListener('click', () => { this.r.items.splice(i, 1); this.renderLines(); this.refresh(); });
      /* Enter walks down the list and, past the last line, starts a new
         one — typing a slip in by hand is item, price, Enter, item, price. */
      for (const input of [name, amt, disc]) {
        input.addEventListener('keydown', e => {
          if (e.key !== 'Enter' || e.isComposing) return;
          e.preventDefault();
          if (i === this.r.items.length - 1) { this.r.items.push(blankLine()); this.renderLines(); this.refresh(); }
          this.focusLine(i + 1);
        });
      }
      box.append(el('div', { class: 'bv-receipt-line' }, name, amt, disc, cat, el('span', { class: 'bv-receipt-chk' }, healthy), del));
    });
  }

  focusLine(i) {
    const input = this.linesEl.querySelector(`[data-line="${i}"]`);
    if (input) setTimeout(() => input.focus(), 0);
  }

  categorySelect(value, onPick) {
    const sel = el('select', { class: 'form-select form-select-sm' });
    const fill = cur => {
      sel.empty();
      for (const cname of this.cats) sel.append(el('option', { value: cname }, catLabel(cname)));
      sel.append(el('option', { value: NEW_CAT }, i18n.t('rc.cat.new')));
      sel.value = cur;
    };
    fill(value);
    sel.addEventListener('change', async () => {
      if (sel.value !== NEW_CAT) return onPick(sel.value);
      /* askFields, not window.prompt — Electron and the iOS app both return
         null from prompt() without ever showing it. */
      const got = await askFields(this.app, i18n.t('rc.cat.newTitle'), [{ key: 'name', label: i18n.t('wiz.sum.name'), type: 'text', placeholder: i18n.t('rc.cat.newExample') }]);
      const name = ((got && got.name) || '').trim();
      if (!name) { sel.value = value; return; }
      if (!this.cats.includes(name)) this.cats.push(name);
      value = name;
      onPick(name);
      this.renderLines();
    });
    return sel;
  }

  lines() { return this.r.items.filter(it => (it.name || '').trim() && it.amount != null); }

  refresh() {
    if (!this.footEl) return;
    const { money } = this.opts;
    const got = itemsTotal(this.lines());
    const want = this.r.total;
    this.footEl.empty();
    let label = i18n.t('rc.save');
    if (want == null) {
      this.footEl.append(el('span', {}, i18n.t('rc.foot.sum', { amount: money(got) })));
    } else if (Math.round(got * 100) === Math.round(want * 100)) {
      this.footEl.append(el('span', { class: 'bv-receipt-ok' }, `✓ ${i18n.t('rc.foot.match', { amount: money(want) })}`));
    } else {
      const diff = r2(want - got);
      const lines = this.lines();
      if (diff < 0 && diff > -0.1 && lines.length) {
        /* A few cents under: a till rounding the bill down to 10c. Offered
           as one tap, never done unasked — the reader may know a price is
           misread instead. */
        const last = lines[lines.length - 1];
        const fix = el('button', { type: 'button', class: 'btn-ghost btn-ghost-sm' },
          i18n.t('rc.foot.fix', { amount: money(-diff), name: last.name.trim() || i18n.t('rc.foot.lastLine') }));
        fix.addEventListener('click', () => { last.discount = r2((last.discount || 0) + diff); this.renderLines(); this.refresh(); });
        this.footEl.append(el('span', { class: 'bv-receipt-off' },
          i18n.t('rc.foot.rounded', { got: money(got), want: money(want), diff: money(-diff) }) + ' '), fix);
      } else {
        this.footEl.append(el('span', { class: 'bv-receipt-off' },
          i18n.t(diff > 0 ? 'rc.foot.missing' : 'rc.foot.over', { got: money(got), want: money(want), diff: money(Math.abs(diff)) })));
      }
      label = i18n.t('rc.saveAnyway');
    }
    if (this.fromExample) label = i18n.t('rc.save.example');
    const ready = !this.fromExample && !!this.r.date && /^\d{4}-\d{2}-\d{2}$/.test(this.r.date) && this.lines().length > 0;
    if (this.saveBtn) { this.saveBtn.setButtonText(label); this.saveBtn.setDisabled(!ready); }
  }

  submit() {
    const items = this.lines().map(it => ({
      barcode: (it.barcode || '').trim(), name: it.name.trim(),
      amount: r2(it.amount), discount: r2(it.discount || 0),
      category: it.category, healthy: !!it.healthy,
    }));
    if (!items.length || !this.r.date || this.fromExample) return;
    this.result = {
      store: this.r.store || 'Receipt', date: this.r.date, time: this.r.time,
      total: this.r.total == null ? itemsTotal(items) : r2(this.r.total),
      items,
    };
    this.close();
  }
}

const blankLine = () => ({ barcode: '', name: '', amount: null, discount: 0, category: OTHER, healthy: false, typed: true });

function askReceipt(app, opts) {
  return new Promise(resolve => new ReceiptModal(app, opts, resolve).open());
}

module.exports = { ReceiptModal, askReceipt };
