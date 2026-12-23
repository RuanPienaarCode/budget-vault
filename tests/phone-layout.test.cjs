'use strict';
/* THE PHONE LAYOUT (src/statement/phone-layout.css, src/views/phone-order.js,
   the Budget row's expander).

   Home, Transactions, Budget, Accounts and Plan each set their own margins,
   gaps and type sizes on a phone. Measured at 390px before this: side margins
   of 0, 5, 12, 14, 16 and 20px, headline figures of 38, 49, 52 and 56px, and a
   Budget row 314px tall. Five pages, one set of numbers now, and this holds it.

     1. the values are declared once, and only under the 600px line;
     2. all five pages read them: side margin, section gap, card padding, the
        main and the secondary figure;
     3. "Money left" has the same space above its words as below them;
     4. every Budget button is on screen;
     5. a Budget row shows name, actual, amount and what is left; its expander
        reveals type, note and buttons, stays as the reader left it across a
        redraw, and a written note is never hidden;
     6. the sections change order on a phone and go back on a wide window;
     7. nothing here reaches a window wider than 600px.

   Runs in bare node:  node tests/phone-layout.test.cjs */

const assert = require('assert');
const { stubObsidian, makeCtx, loadInto } = require('./helpers/harness.cjs');
stubObsidian();
const { makeDom } = require('./helpers/dom-stub.cjs');
const { computed, node, ROOT } = require('./helpers/css-cascade.cjs');
const { readRules } = require('./helpers/css-sources.cjs');
const i18n = require('../src/i18n');

let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const eq = (a, b, m) => { assert.deepStrictEqual(a, b, m); checks++; };

const PHONE = { width: 390, pointer: 'coarse', hover: 'none' };
const TABLET = { width: 768, pointer: 'coarse', hover: 'none' };
const DESK = { width: 1280 };
const VIEWS = ['dashboard', 'transactions', 'budgets', 'accounts', 'plan'];
const page = id => [...ROOT('phone'), node('section', [], { id: `view-${id}` })];
const val = (path, prop, env = PHONE) => (computed(path, prop, env) || {}).value;

/* ---- 1. one set of values, under the 600px line only ---- */
{
  const own = readRules().filter(r => r.decls.some(d => d.prop.startsWith('--ph-')));
  const names = own.flatMap(r => r.decls.filter(d => d.prop.startsWith('--ph-')).map(d => d.prop));
  const portrait = own.filter(r => r.context.some(c => /max-width:\s*600px/.test(c)));
  const valuesOf = rs => rs.flatMap(r => r.decls.filter(d => d.prop.startsWith('--ph-')).map(d => [d.prop, d.value]));
  const once = valuesOf(portrait).map(v => v[0]);
  eq(once.slice().sort(), [...new Set(once)].sort(), 'each shared value is declared exactly once for a phone');
  const main = Object.fromEntries(valuesOf(portrait));
  for (const [n, v] of valuesOf(own.filter(r => !portrait.includes(r)))) eq(v, main[n], `${n}: a phone on its side repeats the same value`);
  for (const n of ['--ph-side', '--ph-gap', '--ph-pad', '--ph-radius', '--ph-main', '--ph-main-long', '--ph-second', '--ph-label', '--ph-small', '--ph-control']) {
    ok(names.includes(n), `${n} is one of the shared values`);
  }
  for (const r of own) ok(portrait.includes(r) || r.selectors.every(s => s.startsWith('body.is-phone ')), 'the shared values exist on a phone only');
}

/* ---- 2. all five pages read them ---- */
const card = (id, classes = ['card', 'mb-4'], extra = {}) => [...page(id), node('div', classes, extra)];
for (const [label, path] of [
  ['Home hero', card('dashboard', ['card', 'hero', 'mb-4'], { id: 'heroCard' })],
  ['Home card', card('dashboard')],
  ['Budget card', card('budgets', ['card'])],
  ['Budget totals', card('budgets', ['bud-totals'], { id: 'budTotalsTop' })],
  ['Budget chart', card('budgets', ['bud-trend'], { id: 'budTrend' })],
  ['Budget split', card('budgets', ['card', 'mb-4', 'bud-split-card'], { id: 'budSplitCard' })],
  ['Accounts list', card('accounts', ['card'])],
  ['Accounts banner', card('accounts', ['acct-deck', 'acct-deck--banner', 'mb-4'], { id: 'acctDeck' })],
  ['Accounts owners', card('accounts', ['acct-segs', 'acct-segs--owner', 'acct-rail'], { id: 'acctOwners' })],
  ['Accounts tools', card('accounts', ['acct-strip', 'mb-4'])],
  ['Plan hero', [...page('plan'), node('div', [], { id: 'planContent' }), node('div', ['card', 'mb-4', 'plan-hero'])]],
  ['Plan buckets', [...page('plan'), node('div', [], { id: 'planContent' }), node('div', ['plan-cols']), node('div', ['card', 'plan-buckets'])]],
]) {
  eq(val(path, 'margin'), '0 var(--ph-side) var(--ph-gap)', `${label}: the shared side margin and gap`);
}
eq(val([...ROOT('phone', 'tx-phone'), node('section', [], { id: 'view-transactions' }), node('div', ['card']), node('div', ['body-pad']), node('div', ['tx-ledger'], { id: 'txLedger' })], 'margin'),
  'var(--ph-gap) var(--ph-side)', 'Transactions ledger: the shared side margin and gap');

const fig = (id, chain) => [...page(id), ...chain];
for (const [label, path, size] of [
  ['Home main figure', fig('dashboard', [node('div', ['card', 'hero'], { id: 'heroCard' }), node('div', ['hero-num'])]), 'var(--ph-main)'],
  ['Budget main figure', fig('budgets', [node('div', ['bud-totals'], { id: 'budTotalsTop' }), node('div', ['bud-total', 'bud-total-left']), node('div', ['bud-total-v', 'is-left'])]), 'var(--ph-main)'],
  ['Accounts main figure', fig('accounts', [node('div', ['card', 'hero', 'acct-hero']), node('div', ['hero-num'])]), 'var(--ph-main)'],
  ['Plan main figure', fig('plan', [node('div', ['pot']), node('div', ['pot-fig'])]), 'var(--ph-main)'],
  ['Home long main figure', fig('dashboard', [node('div', ['card', 'hero'], { id: 'heroCard' }), node('div', ['hero-num', 'is-long'])]), 'var(--ph-main-long)'],
  ['Plan long main figure', fig('plan', [node('div', ['pot']), node('div', ['pot-fig', 'pot-fig-long'])]), 'var(--ph-main-long)'],
  ['Home second figure', fig('dashboard', [node('div', ['card', 'hero'], { id: 'heroCard' }), node('div', ['stat']), node('div'), node('div', ['sv'])]), 'var(--ph-second)'],
  ['Budget second figure', fig('budgets', [node('div', ['bud-totals'], { id: 'budTotalsTop' }), node('div', ['bud-total']), node('div', ['bud-total-v'])]), 'var(--ph-second)'],
  ['Accounts second figure', fig('accounts', [node('div', ['card', 'hero', 'acct-hero']), node('div', ['acct-hero-facts']), node('div', ['acct-fact']), node('div', ['acct-fact-v'])]), 'var(--ph-second)'],
  ['Plan second figure', fig('plan', [node('div', ['pot']), node('div', ['pot-stat']), node('div', ['pot-stat-v'])]), 'var(--ph-second)'],
]) eq(val(path, 'font-size'), size, label);

for (const id of ['dashboard', 'budgets', 'accounts']) {
  ok(/var\(--ph-pad\)/.test(val([...page(id), node('div', ['card']), node('div', ['card-h'])], 'padding') || ''), `${id}: card header on the shared padding`);
  ok(/var\(--ph-pad\)/.test(val([...page(id), node('div', ['card']), node('div', ['body-pad'])], 'padding') || ''), `${id}: card body on the shared padding`);
}

/* ---- 3. "Money left": as much room above the words as below ---- */
{
  const tile = fig('budgets', [node('div', ['bud-totals'], { id: 'budTotalsTop' }), node('div', ['bud-total', 'bud-total-left', 'is-pos'])]);
  eq(val(tile, 'padding'), 'var(--ph-pad)', 'the green box has one padding on all four sides');
  /* `.bud-total + .bud-total` zeroes padding-top two classes deep; the rule
     above must out-rank it, which the sibling-blind resolver cannot show. */
  const c = computed(tile, 'padding', PHONE);
  ok(c.spec[0] >= 1, `and its rule out-ranks .bud-total + .bud-total (${c.selector})`);
}

/* ---- 4. every Budget button is on screen ---- */
{
  const row = [...page('budgets'), node('div', ['card']), node('div', ['card-h']), node('div', ['row'])];
  eq(val(row, 'display'), 'grid', 'the four buttons are a grid, not a sideways scroller');
  eq(val(row, 'grid-template-columns'), 'repeat(2, minmax(0, 1fr))', 'two to a row');
  ok([undefined, 'visible'].includes(val(row, 'overflow-x')), 'nothing is scrolled away');
  ok([undefined, 'none'].includes(val(row, 'mask-image')), 'and no edge fades out');
  ok(/wrap|normal/.test(val([...row, node('button', ['btn-ghost'], { id: 'budCopyPrev' })], 'white-space') || ''), 'a long translation wraps inside its button');
}

/* ---- 4b. nothing is cut off: the two tables that were too wide for their card ---- */
{
  const T = attrs => [...page('dashboard'), node('div', ['card']), node('div', ['body-pad', 'body-pad-tight']), node('div', ['table-responsive']), node('table', ['table'], { id: 'dashBudget', attrs }), node('tbody'), node('tr')];
  const tr = T({ role: 'table' });
  eq(val(tr, 'display'), 'grid', 'a "Budget vs actual" row is a grid on a phone');
  eq(val(tr, 'grid-template-columns'), 'repeat(3, minmax(0, 1fr))', 'its three figures share the width and cannot push past it');
  ok(val(tr, 'display', DESK) !== 'grid' && val(tr, 'display', TABLET) !== 'grid', 'and it is a table row everywhere else');
  for (const id of ['dashboard', 'budgets']) {
    const row = cls => [...page(id), node('div', ['card']), node('ul', ['donut-legend', 'donut-legend--linked']), node('li'), node('button', cls)];
    eq(val(row(['dl-link']), 'display'), 'grid', `${id}: "Where it went" gives the name a line it shares only with the amount`);
    ok(val(row(['dl-link']), 'display', DESK) !== 'grid', `${id}: on a phone only`);
  }
  // Seven digits, a long name, German: what 375px showed cut, broken or overlapping.
  const actual = [...page('budgets'), node('div', ['card']), node('table', ['table', 'bud-table'], { id: 'budTable' }), node('tbody'), node('tr'), node('td', ['num'], { nth: 4, of: 6 })];
  eq(val(actual, 'display'), 'block', 'the Actual has its label above it in every row, whatever its length');
  eq(val([...page('accounts'), node('button', ['acct-owner-row']), node('span', ['acct-owner-net', 'num'])], 'white-space'), 'nowrap', "an owner's total never breaks inside the number");
  eq(val([...page('plan'), node('button', ['env-sum']), node('span', ['env-sum-main']), node('span', ['env-sum-name'])], 'white-space'), 'normal', 'a long bucket name wraps instead of ending in dots');
  const pull = [...page('budgets'), node('div', ['card']), node('table', ['table', 'bud-table'], { id: 'budTable' }), node('tbody'), node('tr'), node('td', ['num'], { nth: 3, of: 6 }), node('button', ['btn-ghost', 'btn-ghost-sm', 'bud-pull'])];
  eq([val(pull, 'width'), val(pull, 'white-space')], ['100%', 'normal'], '"Fill from overspend" stays under the amount it fills');
}

/* ---- 4c. fields as big as what is in them, and nothing hidden sideways ---- */
{
  const amt = [...page('plan'), node('div', ['env', 'is-open']), node('div', ['env-body']), node('div', ['env-amt-row']), node('button', ['env-amt-btn'])];
  eq([val(amt, 'flex'), val(amt, 'height')], ['0 1 auto', 'var(--ph-control)'], "a bucket's amount box is as wide as its amount");
  const item = [...page('plan'), node('ul', ['env-items']), node('li', ['env-item', 'env-item-add'])];
  eq(val(item, 'flex-wrap'), 'wrap', 'the new item line can take two rows');
  eq(val([...item, node('input', ['env-add-name'], { attrs: { type: 'text' } })], 'flex-basis'), '100%', 'so its name field has a row of its own, wide enough for the example in it');

  const low = [...page('budgets'), node('div', ['card']), node('div', ['bud-totals', 'bud-totals-bottom'], { id: 'budTotalsBottom' })];
  eq(val(low, 'grid-template-columns'), 'minmax(0, 1fr)', 'the closing totals are one to a line, so their notes have the width');
  eq(val([...low, node('div', ['bud-total']), node('div', ['bud-total-n'])], 'grid-column'), '1 / -1', 'and a note runs under both the label and the figure');

  for (const cls of [['acct-segs'], ['acct-segs', 'acct-segs--owner', 'acct-rail']]) {
    const seg = [...page('accounts'), node('div', cls)];
    eq([val(seg, 'flex-wrap'), val(seg, 'overflow-x')], ['wrap', 'visible'], `${cls[cls.length - 1]}: every filter is on screen`);
  }
  const noted = cls => [...page('budgets'), node('div', ['card']), node('table', ['table', 'bud-table'], { id: 'budTable' }), node('tbody'), node('tr', cls), node('td', [], { nth: 5, of: 6, attrs: { 'data-label': 'Notes' } })];
  for (const cls of [['has-note'], ['is-open']]) eq(val(noted(cls), 'display'), 'flex', `${cls}: the word Notes stands beside the field`);
  // budget.css caps this field at 10rem for the desktop table. Turned sideways, a phone cut the note at "Overspending carr".
  for (const f of ['phone-layout.css', 'phone.css']) {
    const src = require('fs').readFileSync(require('path').join(__dirname, '../src/statement', f), 'utf8');
    ok(/#budTable tbody tr td:nth-child\(5\) input\.form-control \{[^}]*max-width: none;/.test(src), `${f}: the note field takes the row, not the desktop's 10rem`);
  }
  const css = require('fs').readFileSync(require('path').join(__dirname, '../src/statement/phone-layout.css'), 'utf8');
  ok(/tr:is\(\.is-open, \.has-note\) td:nth-child\(5\)\[data-label\]::before \{ display: block;/.test(css), 'on a closed row too, where the field stood with no word on it');
}

/* ---- 5a. the Budget row in the stylesheet ---- */
{
  const td = (n, rowCls = [], more = [], env = PHONE) => val([...page('budgets'), node('div', ['card']), node('table', ['table', 'bud-table'], { id: 'budTable' }), node('tbody'), node('tr', rowCls), node('td', more, { nth: n, of: 6 })], 'display', env);
  for (const n of [2, 5, 6]) {
    eq(td(n), 'none', `cell ${n} is folded away on a closed row`);
    ok(td(n, ['is-open']) !== 'none', `cell ${n} is shown on an open row`);
  }
  ok(td(5, ['has-note']) !== 'none', 'a written note shows without opening the row');
  const btn = (env, root = null) => val([...(root || page('budgets')), node('table', ['bud-table'], { id: 'budTable' }), node('tbody'), node('tr'), node('td', [], { nth: 1, of: 6 }), node('button', ['bud-more'])], 'display', env);
  ok(btn(PHONE) !== 'none', 'the expander is drawn on a phone');
  ok(btn({ width: 844, pointer: 'coarse', hover: 'none' }) !== 'none', 'and on the same phone turned on its side');
  const wide = cls => [node('body', cls), node('div', ['budget-app-root', 'bv-cur-1']), node('section', [], { id: 'view-budgets' })];
  eq(btn(TABLET, wide(['is-mobile', 'is-tablet'])), 'none', 'not on a tablet');
  eq(btn(DESK, wide([])), 'none', 'not on a desktop');
  const amt = val([...page('budgets'), node('table', ['table', 'bud-table'], { id: 'budTable' }), node('tbody'), node('tr'), node('td', ['num'], { nth: 3, of: 6 }), node('div', ['bud-amt-wrap']), node('input', ['form-control'], { attrs: { type: 'number' } })], 'height');
  eq(amt, 'var(--ph-control)', 'the amount field is one control tall');
}

/* The group bars and the expander reach into the card's padding. The scroller they
   sit in clips there, so it reaches as far: without it the table slid 16px
   sideways and 10px of every expander could not be pressed. */
{
  const box = [...page('budgets'), node('div', ['card', 'mb-4']), node('div', ['card-body']), node('div', ['table-responsive'])];
  eq([val(box, 'margin'), val(box, 'padding')], ['0 calc(-1 * var(--ph-pad))', '0 var(--ph-pad)'], 'the Budget scroller covers the card padding');
  const factv = [...page('accounts'), node('div', ['card', 'acct-hero']), node('div', ['acct-hero-facts']), node('div', ['acct-fact']), node('div', ['acct-fact-v'])];
  eq(val(factv, 'white-space'), 'normal', 'a long fact (isiZulu writes "izinsuku ezingu-145") wraps inside its half of the card');
}

/* A lone-cell row (the empty table, the note about rows with no category) spans
   the card, and a group bar keeps its own heading size: neither is a category. */
{
  const cell = tr => [...page('budgets'), node('table', ['table', 'bud-table'], { id: 'budTable' }), node('tbody'), node('tr', tr), node('td', [], { nth: 1, of: 1, attrs: { colspan: '6' } })];
  eq(val(cell([]), 'grid-column'), '1 / -1', 'a lone cell spans the card');
  ok(val(cell(['type-row']), 'font-size') !== '15px', 'a group bar is not sized as a category name');
}

/* ---- 5b. the Budget row's expander, in the real view ---- */
const B = 'Budget';
async function mount() {
  const ctx = makeCtx({
    [`${B}/Settings.md`]: '---\nmonth_start_day: 1\ncurrency: "R"\ncountry: za\n---\n',
    [`${B}/Categories/Rent.md`]: '---\ntype: expense\n---\n',
    [`${B}/Categories/Food.md`]: '---\ntype: expense\n---\n',
    [`${B}/Accounts/Cheque.md`]: '---\ntype: checking\ntx_label: "Cheque"\nbalance: 1000.00\nbalance_updated: 2026-07-01\n---\n',
    [`${B}/Budgets/2026-07.md`]: '---\nkind: budget\n---\n\n| Category | Type | Amount | Notes |\n|---|---|---:|---|\n| Rent | expense | 8000.00 | due on the 1st |\n| Food | expense | 3000.00 | |\n',
  });
  const S = await loadInto(ctx);
  S.period = '2026-07';
  const { $ } = makeDom();
  Object.assign(ctx, { $, $$: () => [], root: $('#root'), view: { containerEl: $('#root') } });
  ctx.money = (v, dp = 2) => `R ${Number(v).toFixed(dp)}`;
  ctx.moneyIn = (sym, v, dp = 2) => `${sym} ${Number(v).toFixed(dp)}`;
  const { el } = require('../src/dom');
  ctx.typeBadge = type => el('span', { class: `category-badge badge-${type}` }, type);
  ctx.plugin.settings = { ...ctx.plugin.settings, chartTrendRange: '6m' };
  require('../src/categories')(ctx);
  require('../src/views/budgets')(ctx);
  return { ctx, $ };
}
const rowOf = ($, cat) => $('#budTable').querySelector(`[aria-label="${i18n.t('bud.aria.amount', { category: cat })}"]`)._parent._parent._parent;
const moreOf = ($, cat) => rowOf($, cat).querySelector('.bud-more');

/* ---- 6. the order of the sections ---- */
class Sib {
  constructor(id) { this.id = id; this.kids = []; this.up = null; }
  add(...k) { for (const x of k) { x.up = this; this.kids.push(x); } return this; }
  get parentNode() { return this.up; }
  before(...k) {
    for (const x of k) {
      x.up.kids.splice(x.up.kids.indexOf(x), 1);
      this.up.kids.splice(this.up.kids.indexOf(this), 0, x); x.up = this.up;
    }
  }
  names() { return this.kids.map(k => k.id); }
}
function pageOf(build) {
  const all = {};
  const n = id => (all[id] = new Sib(id));
  const root = build(n);
  return { root, all, $: sel => all[sel.slice(1)] || null };
}

(async () => {
  const { ctx, $ } = await mount();
  ctx.renderBudgets();
  const btn = moreOf($, 'Food');
  ok(!!btn && btn.tagName === 'BUTTON', 'each category row has an expander');
  eq(btn.textContent, '', 'it prints no words, so the category cell still reads as the category alone');
  eq(btn.getAttribute('aria-label'), i18n.t('plan.env.expandAria', { name: 'Food' }), 'it says what it opens');
  ok(!rowOf($, 'Food').classList.contains('is-open'), 'a row starts closed');
  btn.click();
  ok(rowOf($, 'Food').classList.contains('is-open'), 'pressing it opens the row');
  eq(btn.getAttribute('aria-label'), i18n.t('plan.env.collapseAria', { name: 'Food' }), 'and it now says it closes it');
  eq(btn.getAttribute('aria-expanded'), 'true', 'with its state');
  ok(!rowOf($, 'Rent').classList.contains('is-open'), 'no other row moves');
  ctx.renderBudgets();
  ok(rowOf($, 'Food').classList.contains('is-open'), 'the row is still open after a redraw (every amount edit redraws the table)');
  moreOf($, 'Food').click();
  ok(!rowOf($, 'Food').classList.contains('is-open'), 'a second press closes it');

  ok(rowOf($, 'Rent').classList.contains('has-note'), 'a row with a note is marked, so the note shows');
  ok(!rowOf($, 'Food').classList.contains('has-note'), 'an empty note is not');
  const note = rowOf($, 'Food').querySelector(`[aria-label="${i18n.t('bud.aria.notes', { category: 'Food' })}"]`);
  note.value = 'weekly shop';
  note._fire('change', { target: note });
  ok(rowOf($, 'Food').classList.contains('has-note'), 'a note typed now stays on screen when the row closes');
  note.value = '';
  note._fire('change', { target: note });
  ok(rowOf($, 'Food').classList.contains('has-note'), 'emptying it does not take the field away from under the reader');

  /* A closed row's Delete is not drawn, so it cannot take focus: after a delete the
     reader goes to the neighbour's expander, which always is. */
  {
    const src = require('fs').readFileSync(require('path').join(__dirname, '../src/views/budgets.js'), 'utf8');
    const keys = (src.match(/refocus\(t, \[`del:\$\{cat\}`, `clear:\$\{cat\}`([\s\S]*?)\]\);/) || ['', ''])[1];
    ok(/del:\$\{shown\[at \+ 1\]\}[\s\S]*more:\$\{shown\[at \+ 1\]\}[\s\S]*del:\$\{shown\[at - 1\]\}[\s\S]*more:\$\{shown\[at - 1\]\}/.test(keys), 'a delete can land on the next row, open or closed, then the one above');
  }

  /* Moving a card drops the focus inside it, so a turn of the phone puts it back. */
  {
    const { wirePhoneOrder } = require('../src/views/phone-order');
    let turn; const body = {};
    const doc = { body, activeElement: null }; const btnIn = { isConnected: true, focus() { doc.activeElement = btnIn; } };
    doc.activeElement = btnIn;
    doc.defaultView = { matchMedia: () => ({ matches: false, addEventListener: (_, f) => { turn = f; } }) };
    wirePhoneOrder({ $: () => null, root: { ownerDocument: doc, contains: n => n === btnIn } }, () => { doc.activeElement = body; });
    turn();
    ok(doc.activeElement === btnIn, 'the control in use keeps the focus when the cards move');
  }

  /* The listener belongs to the view and to the window that view is drawn in. */
  {
    const { wirePhoneOrder } = require('../src/views/phone-order');
    const heard = new Set(); const undo = []; const placed = [];
    const mq = { matches: true, addEventListener: (_, f) => heard.add(f), removeEventListener: (_, f) => heard.delete(f) };
    const popout = { matchMedia: () => mq };
    wirePhoneOrder({ $: () => null, root: { ownerDocument: { defaultView: popout } },
      view: { register: f => undo.push(f) }, plugin: { register: () => { throw new Error('kept until the plugin unloads'); } } }, (_, phone) => placed.push(phone));
    eq([placed, heard.size, undo.length], [[true], 1, 1], 'it asks the window the view is in, and lets go with the view');
    undo.forEach(f => f());
    eq(heard.size, 0, 'closing the view drops the listener');
  }

  const { placeBudget, placeHome } = require('../src/views/phone-order');
  {
    const p = pageOf(n => n('view').add(n('budCard').add(n('head'), n('body').add(n('budTotalsTop'), n('budTrend'), n('wrap').add(n('budTable')), n('budTotalsBottom'))), n('budSplitCard')));
    placeBudget(p.$, true);
    eq(p.root.names(), ['budTotalsTop', 'budCard', 'budTrend', 'budSplitCard'], 'Budget on a phone: totals, categories, then the two spending charts together');
    eq(p.all.body.names(), ['wrap', 'budTotalsBottom'], 'the category card keeps its table and its closing totals');
    placeBudget(p.$, true);
    eq(p.root.names(), ['budTotalsTop', 'budCard', 'budTrend', 'budSplitCard'], 'asking twice changes nothing');
    placeBudget(p.$, false);
    eq([p.root.names(), p.all.body.names()], [['budCard', 'budSplitCard'], ['budTotalsTop', 'budTrend', 'wrap', 'budTotalsBottom']], 'a wide window gets the markup order back');
  }
  {
    const p = pageOf(n => n('view').add(n('heroCard'), n('healthCard'), n('leftCard'), n('trend')));
    placeHome(p.$, true);
    eq(p.root.names(), ['heroCard', 'leftCard', 'healthCard', 'trend'], 'Home on a phone: the money left follows the budget left');
    placeHome(p.$, false);
    eq(p.root.names(), ['heroCard', 'healthCard', 'leftCard', 'trend'], 'and goes back');
    placeHome(() => null, true);
    ok(true, 'a page without the cards is left alone');
  }

  /* ---- 7. nothing past 600px ---- */
  {
    const fs = require('fs'), path = require('path');
    const src = fs.readFileSync(path.join(__dirname, '../src/statement/phone-layout.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').trim();
    ok(/^\.budget-app-root \.bud-more \{ display: none; \}/.test(src), 'the expander is off by default');
    const at = src.indexOf('@media');
    ok(at > 0 && [...src.slice(0, at).matchAll(/([^{}]+)\{/g)].every(m => /\.bud-more\b|@supports not selector\(:focus-visible\)/.test(m[1])), 'only the expander has a rule outside the phone query');
    const outside = src.slice(at);
    ok(/^@media \(max-width: 600px\) \{/.test(outside), 'everything else opens with the phone query');
    let depth = 0, end = -1;
    for (let i = 0; i < outside.length; i++) {
      if (outside[i] === '{') depth++;
      else if (outside[i] === '}' && --depth === 0) { end = i; break; }
    }
    eq(end, outside.length - 1, 'and nothing follows its closing brace');
  }

  console.log(`PASS — phone-layout: ${checks} checks (shared values, margins, figures, Money left, buttons, the Budget row and its expander, section order, phone only).`);
})().catch(e => { console.error(e); process.exit(1); });
