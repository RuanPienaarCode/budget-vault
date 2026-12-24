'use strict';
/* A TYPED AMOUNT MUST NOT TAKE THE PRESSED BUTTON OFF THE PAGE.

   Type an amount, then tap another row's arrow without leaving the field. The
   press takes focus off the field, so its `change` arrives BETWEEN the finger
   going down and coming up. That handler redrew the whole table: the arrow
   under the finger was removed, the browser had nothing left to click, and the
   tap was lost (Dec 2026, WebKit at 375px).

   Pinned on the REAL view and the REAL loader:
     1. committing an amount leaves every control of the table on the page, so
        the press in progress still has its button;
     2. the table it leaves is the table a full redraw would draw, for an
        ordinary, an overspent, an income and an already-spent row and for an
        unreadable cell, so nothing on it goes stale by not being rebuilt;
     3. a refused entry (text, or nothing) changes no amount and puts the
        stored one back in the field;
     4. one Save writes the figure, once;
     5. what moved above the table does not move the table under the finger.

     node tests/budget-amount-keeps-the-pressed-control.test.cjs */

const assert = require('assert');
const { stubObsidian, makeCtx, loadInto } = require('./helpers/harness.cjs');
stubObsidian();
const { makeDom, descend } = require('./helpers/dom-stub.cjs');

let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const eq = (a, b, m) => { assert.deepStrictEqual(a, b, m); checks++; };

const RealDate = Date;
class PinnedDate extends RealDate {
  constructor(...a) { if (a.length) super(...a); else super(2026, 6, 15, 12); }
  static now() { return new PinnedDate().getTime(); }
}

const B = 'Budget';
const TX = '---\ntags: [finance]\n---\n\n| Date | Description | Category | Amount | Excluded | Note | Split |\n|---|---|---|---:|---|---|---|\n';
const HEAD = '---\nkind: budget\n---\n\n| Category | Type | Amount | Notes |\n|---|---|---:|---|\n';
const FILES = () => ({
  [`${B}/Settings.md`]: '---\nmonth_start_day: 1\ncurrency: "R"\ncountry: za\noverspend_lag: 1\n---\n',
  [`${B}/Categories/Carry.md`]: '---\ntype: expense\nassume_spent: true\n---\n',
  [`${B}/Categories/Food.md`]: '---\ntype: expense\n---\n',
  [`${B}/Categories/Fuel.md`]: '---\ntype: expense\n---\n',
  [`${B}/Categories/Gym.md`]: '---\ntype: expense\n---\n',
  [`${B}/Categories/Salary.md`]: '---\ntype: income\n---\n',
  [`${B}/Accounts/Cheque.md`]: '---\ntype: checking\ntx_label: "Cheque"\nbalance: 1000.00\nbalance_updated: 2026-07-01\n---\n',
  [`${B}/Transactions/Cheque/2026-06.md`]: TX + '| 2026-06-01 | Pay | Salary | 9000.00 |  |  |  |\n| 2026-06-05 | Shop | Food | -2500.00 |  |  |  |\n| 2026-06-06 | Pump | Fuel | -700.00 |  |  |  |\n',
  [`${B}/Transactions/Cheque/2026-07.md`]: TX + '| 2026-07-01 | Pay | Salary | 9000.00 |  |  |  |\n| 2026-07-05 | Shop | Food | -2900.00 |  |  |  |\n| 2026-07-06 | Pump | Fuel | -650.00 |  |  |  |\n',
  [`${B}/Budgets/2026-07.md`]: HEAD + '| Food | expense | 3000.00 | |\n| Fuel | expense | about 800 | |\n| Gym | expense | 500.00 | yearly |\n| Carry | expense | 400.00 | |\n| Salary | income | 9000.00 | |\n',
});

async function mount() {
  const ctx = makeCtx(FILES());
  const S = await loadInto(ctx);
  S.period = '2026-07'; S.view = 'budgets';
  const { $ } = makeDom();
  Object.assign(ctx, { $, $$: () => [], root: $('#root'), view: { containerEl: $('#root') } });
  ctx.money = (v, dp = 2) => `R ${Number(v).toFixed(dp)}`;
  ctx.moneyIn = (sym, v, dp = 2) => `${sym} ${Number(v).toFixed(dp)}`;
  const { el } = require('../src/dom');
  ctx.typeBadge = type => el('span', { class: `category-badge badge-${type}` }, type);
  ctx.plugin.settings = { ...ctx.plugin.settings, chartTrendRange: '6m' };
  const toasts = [], writes = [];
  ctx.toast = m => toasts.push(m);
  const realWrite = ctx.writeFile;
  ctx.writeFile = (rel, text, ...rest) => { writes.push({ rel, text }); return realWrite(rel, text, ...rest); };
  require('../src/categories')(ctx);
  for (const v of ['dashboard', 'budgets']) require(`../src/views/${v}`)(ctx);
  ctx.renderBudgets();
  const t = $('#budTable');
  const by = key => descend(t).find(n => n.getAttribute && n.getAttribute('data-focus-key') === key) || null;
  /* As the browser does it: the field holds the text, then `change` fires. */
  const type = (cat, v) => { const f = by(`amount:${cat}`); f.value = v; f._fire('change'); return f; };
  return { ctx, S, $, t, by, type, toasts, writes };
}

const CONTROL = /^(BUTTON|INPUT|SELECT|TEXTAREA)$/;
const controls = t => descend(t).filter(n => CONTROL.test(n.tagName));
/* Everything a reader or a screen reader gets from a node: its tag, classes,
   attributes, text and children, in order. An empty text node draws nothing. */
const drawn = n => (n.tagName === '#TEXT' ? n._text : {
  tag: n.tagName, cls: [...n._cls].sort(),
  attrs: Object.keys(n.attrs).filter(k => k !== 'class').sort().map(k => `${k}=${n.attrs[k]}`),
  text: n._text, kids: n.children.map(drawn).filter(k => k !== ''),
});

(async () => {
  global.Date = PinnedDate;
  try {
    /* ---- 1. the press in progress keeps its button ---- */
    {
      const m = await mount();
      const before = controls(m.t);
      ok(before.length > 20, `control: the table is full of controls (${before.length})`);
      const arrow = m.by('more:Gym');
      m.type('Food', '3500');                          // finger down: the field commits
      const after = new Set(descend(m.t));
      eq(before.filter(n => !after.has(n)).map(n => n.getAttribute('data-focus-key') || n.getAttribute('aria-label')), [],
        'an amount committed under a press leaves every control of the table where it was');
      arrow.click();                                   // finger up: the click it began
      eq(m.by('more:Gym'), arrow, 'the arrow pressed is the arrow on the page');
      eq(arrow.getAttribute('aria-expanded'), 'true', 'one tap opens the row');
      eq(m.by('amount:Food').getAttribute('value'), '3500', 'and the amount typed is in its field');
    }

    /* ---- 2. the same table a redraw would draw ---- */
    for (const [cat, v, why] of [
      ['Food', '3500', 'an ordinary row'], ['Food', '100.50', 'a row pushed over its budget'],
      ['Food', '0', 'a row set to nothing'], ['Gym', '750', 'a row with nothing spent'],
      ['Salary', '12000', 'an income row'], ['Carry', '99000', 'an already-spent row, whose amount is its Actual and sets the scale of every bar'],
      ['Carry', '0', 'an already-spent row emptied of its amount'], ['Fuel', '800', 'a cell the file could not be read from'],
      ['Food', 'abc', 'a refused entry'], ['Food', '', 'an emptied field'], ['Fuel', 'about', 'a refused entry in an unreadable cell'],
    ]) {
      const m = await mount();
      m.by('more:Gym').click();
      const f = m.type(cat, v);
      const got = drawn(m.t);
      const totals = ['#budTotalsTop', '#budTotalsBottom'].map(id => drawn(m.$(id)));
      const shown = String(f.value);
      m.ctx.renderBudgets();
      eq(got, drawn(m.t), `${why} (${cat} = "${v}"): the table is the one a redraw draws`);
      eq(totals, ['#budTotalsTop', '#budTotalsBottom'].map(id => drawn(m.$(id))), `${why}: so are the totals`);
      eq(shown, m.by(`amount:${cat}`).getAttribute('value'), `${why}: the field shows the amount the row holds`);
    }

    /* ---- 3 + 4. refused entries, and one write ---- */
    {
      const m = await mount();
      for (const bad of ['abc', '']) {
        m.type('Food', bad);
        eq([m.by('amount:Food').value, m.toasts.length], ['3000', bad === '' ? 2 : 1], `"${bad}" is refused out loud and the stored amount is back`);
      }
      eq([m.$('#budSave').disabled, m.writes.length], [true, 0], 'a refused entry leaves nothing to save');
      m.type('Food', '3500');
      m.by('more:Gym').click();
      eq([m.$('#budSave').disabled, m.writes.length], [false, 0], 'a typed one waits for Save, as it always has');
      await m.ctx.saveBudget();
      eq(m.writes.map(w => w.rel), ['Budgets/2026-07.md'], 'Save writes the period file, once');
      eq((m.writes[0].text.match(/\| Food \|[^\n]*/g) || []), ['| Food | expense | 3500.00 |  |'], 'with the amount typed, on one row');
      ok(/\| Fuel \| expense \| about 800 \|/.test(m.writes[0].text), 'and the cell it could not read as the reader wrote it');
    }

    /* ---- 5. the table holds still ---- */
    {
      const { holdPlace } = require('../src/dom');
      const box = { scrollTop: 400 }; let top = 300;
      holdPlace({ isConnected: true, closest: s => (s === '.bud-scroll' ? box : null), getBoundingClientRect: () => ({ top }) }, () => { top = 180; });
      eq(box.scrollTop, 280, 'a card that went from above the table is taken out of the scroll, not out from under the finger');
      const gone = { isConnected: true, closest: () => box, getBoundingClientRect: () => ({ top: gone.isConnected ? 500 : 0 }) };
      holdPlace(gone, () => { gone.isConnected = false; });
      eq(box.scrollTop, 280, 'an element the redraw replaced (a spending bar) does not throw the page to where it was');
      let ran = 0;
      holdPlace({ closest: () => null }, () => { ran++; });
      eq(ran, 1, 'outside a scroller it only redraws');
    }
  } finally { global.Date = RealDate; }
  console.log(`PASS — budget-amount-keeps-the-pressed-control: ${checks} checks.`);
})().catch(e => { console.error(e); process.exit(1); });
