'use strict';
/* 2026-12-04 ponytail audit, C4 + C2 (main.js updateBudgetSettingsMd): overlapping updates
   to one Settings.md all land (they queue per file), and an empty `---\n---` block is
   patched in place instead of gaining a second fence pair.
     node tests/settings-md-concurrent-and-empty-frontmatter.test.cjs */
const assert = require('assert');
const Module = require('module');
const H = require('./helpers/harness.cjs');
const { TFile, TFolder } = H.stubObsidian();
const base = require('obsidian');

let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const eq = (a, b, m) => { assert.deepStrictEqual(a, b, m); checks++; };

/* ------------------------------- stand-ins -------------------------------- */
/* Obsidian's Setting, as far as the tab reaches: each control remembers the
   handler it was given, keyed by the row's name, so a test can type into it. */
class FakeEl {
  constructor(tag) { this.tagName = String(tag).toUpperCase(); this.children = []; this.attrs = {}; this.value = ''; this._text = ''; }
  get textContent() { return this._text + this.children.map(c => c.textContent || '').join(''); }
  set textContent(v) { this._text = v == null ? '' : String(v); this.children = []; }
  setText(v) { this.textContent = v; }
  appendText() { return this; }
  empty() { this.children = []; this._text = ''; }
  createEl(tag, o = {}) { const n = new FakeEl(tag); if (o.text != null) n._text = String(o.text); this.children.push(n); return n; }
  createDiv() { return this.createEl('div'); }
  createSpan() { return this.createEl('span'); }
  appendChild(n) { this.children.push(n); return n; }
  addClass() {} removeClass() {} toggleClass() {} hasClass() { return false; }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  addEventListener() {}
}
const NOTICES = [];
class Notice { constructor(m) { NOTICES.push(String(m)); } }
class Setting {
  constructor(container) {
    this.row = { name: '', controls: [] };
    this.descEl = new FakeEl('div');
    (container.rows = container.rows || []).push(this.row);
    const empty = container.empty.bind(container);
    container.empty = () => { container.rows = []; empty(); };
  }
  setName(v) { this.row.name = String(v); return this; }
  setDesc() { return this; }
  setHeading() { return this; }
  _control(kind, cb) {
    const el = new FakeEl('input');
    const c = { kind, inputEl: el, selectEl: el, toggleEl: el, buttonEl: el, text: '',
      setPlaceholder() { return c; }, setValue(v) { el.value = v == null ? '' : String(v); return c; }, addOption() { return c; },
      setButtonText(t) { c.text = t; return c; }, setCta() { return c; }, setWarning() { return c; },
      onChange(fn) { c.change = fn; return c; }, onClick(fn) { c.click = fn; return c; } };
    this.row.controls.push(c);
    cb(c);
    return this;
  }
  addText(cb) { return this._control('text', cb); }
  addDropdown(cb) { return this._control('dropdown', cb); }
  addToggle(cb) { return this._control('toggle', cb); }
  addButton(cb) { return this._control('button', cb); }
}
class Plugin {
  constructor() { this.saved = []; this.stored = {}; }
  async loadData() { return JSON.parse(JSON.stringify(this.stored)); }
  async saveData(d) { const copy = JSON.parse(JSON.stringify(d)); this.saved.push(copy); this.stored = copy; }
}
class PluginSettingTab { constructor(app, plugin) { this.app = app; this.plugin = plugin; this.containerEl = new FakeEl('div'); } }
class Modal { constructor(app) { this.app = app; this.contentEl = new FakeEl('div'); this.titleEl = new FakeEl('div'); } open() {} close() {} }
const prevLoad = Module._load;
Module._load = function (req, ...rest) {
  if (req === 'obsidian') return { ...base, Notice, Modal, Setting, Plugin, PluginSettingTab, TFile, TFolder };
  return prevLoad.call(this, req, ...rest);
};
global.document = { createElement: tag => new FakeEl(tag) };
global.window = { matchMedia: () => ({ matches: false }), open() {} };

const i18n = require('../src/i18n');
i18n.setLanguage('en');
const BudgetPlugin = require('../src/main');
const { BudgetSettingTab } = require('../src/settings-tab');

/* ------------------------------ the clock --------------------------------- */
/* The tab's debounce is 800 ms. Timers that long are held here and fired by
   hand; anything shorter (io.js closes its write window on a 0 ms timer) is
   the real clock's, so the code under test runs as it does in the app. */
const realSet = global.setTimeout, realClear = global.clearTimeout;
const held = new Map();
let nextId = 1;
global.setTimeout = (fn, ms, ...a) => {
  if (!(ms >= 100)) return realSet(fn, ms, ...a);
  const id = { held: nextId++ };
  held.set(id, fn);
  return id;
};
global.clearTimeout = id => { if (id && typeof id === 'object' && 'held' in id) held.delete(id); else realClear(id); };
const tick = () => new Promise(r => realSet(r, 0));
/* Run every held timer and let what it started finish. */
async function fire() {
  const fns = [...held.values()];
  held.clear();
  for (const fn of fns) await fn();
  await tick();
}

/* ------------------------------- the vault -------------------------------- */
const HOME = 'Budget', BETA = 'Clients/Beta', ACME = 'Clients/Acme';
const LIST = [{ folder: HOME, label: 'Household' }, { folder: BETA, label: 'Beta' }, { folder: ACME, label: 'Acme' }];
const SETTINGS = name => `---\nmonth_start_day: 25\nperiod_days: 14\nperiod_anchor: 2026-08-07\ncurrency: "R"\ncountry: za\nhousehold: "${name}"\n---\n\n# Budget Settings\n`;
const FILES = () => ({
  [`${HOME}/Settings.md`]: SETTINGS('The Smiths'),
  [`${HOME}/Categories/Groceries.md`]: '---\ntype: food\n---\n',
  [`${BETA}/Settings.md`]: SETTINGS('Beta Ltd'),
  [`${BETA}/Categories/Consulting.md`]: '---\ntype: income\n---\n',
  [`${ACME}/Settings.md`]: SETTINGS('Acme Ltd'),
  [`${ACME}/Categories/Software.md`]: '---\ntype: expense\n---\n',
});
const OPEN_BOOK_KEY = require('../src/books').OPEN_BOOK_KEY;

/* A real plugin on one device. `open(folder)` is the per-device choice moving
   by any route — the top bar, a sibling plugin's setActiveBook, a sync — and
   nothing else: no reload, as in the window the audit traced. */
async function world(openFolder = null, { home = HOME, list = LIST, files = FILES() } = {}) {
  const vault = H.makeVault(files);
  vault.configDir = '.obsidian';
  const kv = {};
  const p = new BudgetPlugin();
  p.stored = { budgetFolder: home, onboarded: true, books: list.map(b => ({ ...b })) };
  p.budgetUnlocked = true;
  p.app = {
    vault,
    workspace: { getLeavesOfType: () => [] },
    loadLocalStorage: k => (k in kv ? kv[k] : null),
    saveLocalStorage: (k, v) => { if (v === null) delete kv[k]; else kv[k] = v; },
    metadataCache: { getFileCache: () => null },
  };
  p.forEachView = fn => fn({ hasDirty: () => false, reload: async () => {}, applyBooks() {}, applyLanguage() {} });
  await p.loadSettings();
  const open = folder => { if (folder === null) delete kv[OPEN_BOOK_KEY]; else kv[OPEN_BOOK_KEY] = folder; };
  if (openFolder) open(openFolder);
  const text = folder => vault._store.get(`${folder}/Settings.md`);
  return { p, vault, open, text };
}
/* The tab, drawn, with its Settings.md half read (renderMdSettings is async
   and display() does not wait for it). `type(name, value)` is a keystroke
   settling in the field of the row called `name`. */
async function tabOn(w) {
  const tab = new BudgetSettingTab(w.p.app, w.p);
  tab.display();
  await tick(); await tick();
  const rows = () => {
    const out = [];
    const walk = el => { for (const r of el.rows || []) out.push(r); for (const c of el.children || []) walk(c); };
    walk(tab.containerEl);
    return out;
  };
  const control = (name, kind) => {
    const row = rows().find(r => r.name === name);
    assert.ok(row, `the tab draws a "${name}" row`);
    const c = row.controls.find(x => x.kind === kind);
    assert.ok(c, `…with a ${kind}`);
    return c;
  };
  return { tab, rows, type: (name, value) => control(name, 'text').change(value), control };
}

const HOUSEHOLD = i18n.t('settings.household.name');
/* Every debounced text field: the row's name, what is typed, and the line the
   write leaves in Settings.md. */
const FIELDS = [
  [i18n.t('settings.household.name'), 'Typed', 'household: "Typed"'],
  ['Household members', 'Alex, Sam', 'owners: "Alex, Sam"'],
  ['Category groups', 'treats', 'groups: "treats"'],
  [i18n.t('settings.monthStart.name'), '3', 'month_start_day: 3'],
  ['Overspend lag', '4', 'overspend_lag: 4'],
  ['Emergency fund target', '7', 'emergency_target_months: 7'],
  [i18n.t('settings.milesRate.name'), '0.25', 'miles_rate: 0.25'],
  [i18n.t('settings.anchor.name'), '2026-08-21', 'period_anchor: 2026-08-21'],
  [i18n.t('settings.currency.name'), '€', 'currency: "€"'],
  [i18n.t('settings.currencyCode.name'), 'eur', 'currency_code: "EUR"'],
];

(async () => {
  /* C4: two overlapping updates to different keys both land. */
  {
    const w = await world();
    await Promise.all([
      w.p.updateBudgetSettingsMd('household', '"Both"'),
      w.p.updateBudgetSettingsMd('currency', '"€"'),
      w.p.updateBudgetSettingsMd('overspend_lag', '4'),
    ]);
    const t = w.text(HOME);
    ok(/household: "Both"/.test(t), 'C4: first key landed');
    ok(/currency: "€"/.test(t), 'C4: second key landed');
    ok(/overspend_lag: 4/.test(t), 'C4: third key landed');
    ok(/# Budget Settings/.test(t) && /month_start_day: 25/.test(t), 'C4: untouched content kept');
  }
  {
    /* a failing call does not wedge the queue behind it */
    const w = await world();
    const realMod = w.vault.modify; let n = 0;
    w.vault.modify = async (f, c) => { if (n++ === 0) throw new Error('boom'); return realMod.call(w.vault, f, c); };
    const a = w.p.updateBudgetSettingsMd('household', '"A"').then(() => 'ok', () => 'fail');
    const b = w.p.updateBudgetSettingsMd('currency', '"B"');
    eq(await a, 'fail', 'C4: the failing call rejects to its caller');
    await b;
    ok(/currency: "B"/.test(w.text(HOME)), 'C4: the call behind it still lands');
  }
  /* C2: Settings.md with empty frontmatter gets ONE fence pair. */
  {
    const w = await world(null, { files: { [`${HOME}/Settings.md`]: '---\n---\n\n# Budget Settings\n', [`${HOME}/Categories/G.md`]: '---\ntype: food\n---\n' } });
    await w.p.updateBudgetSettingsMd('currency', '"R"');
    eq(w.text(HOME), '---\ncurrency: "R"\n---\n\n# Budget Settings\n', 'C2: empty-frontmatter Settings.md is patched in place, one fence pair');
  }
  console.log(`PASS settings-md-concurrent-and-empty-frontmatter (${checks} checks)`);
})().catch(e => { console.error(e); process.exit(1); });
