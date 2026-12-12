'use strict';
/* 2026-12 review, finding 3 (Low, unconfirmed): the import review has progress
   handling above 1,500 rows but nothing pinned how it behaves on a multi-year
   statement — 50,000 rows is a decade of a busy card — and a phone is the
   device that would show a freeze first.

   Drives the REAL registerImport(ctx).handleStatementFile with a synthetic
   statement generated here (nothing committed): parse -> column detection ->
   rules -> sign verdict against the balance column -> dedupe against an
   existing ledger of the same size -> review model -> first page of the
   review table. The same path a dropped file takes.

   What it records, printed on every run so a regression shows as a number and
   not only as a pass: rows, wall time, heap growth, rows per second.

   TIME BUDGET: 30 s for 50,000 rows. Measured on an Apple-silicon Mac this
   path takes well under a second (see the printed line), so the budget is
   ~100x what it needs — loose on purpose. A phone is several times slower
   than this Mac, a CI box with a cold cache is several times slower again,
   and this suite must not become flaky because a machine was busy. What the
   budget does catch is the failure that matters: a step that turns quadratic
   (rows x rows, or rows x existing-rows). At 50,000 rows that is 2.5 billion
   operations and takes minutes, so it blows 30 s on any machine, while a
   linear or n log n path cannot.

   WHY THERE IS NO ROW CAP. Measured here (Node 24, Apple silicon, this
   fixture: 300 rules, half the rows already in the vault, a balance column):
   12,500 rows 135 ms, 25,000 rows 237 ms, 50,000 rows 437-497 ms,
   100,000 rows 824 ms, heap +57 MB at 50,000 and +169 MB at 100,000 — linear in
   rows. A phone several times slower is still a second or two for 50,000 rows,
   under the "few seconds" at which a cap would earn its keep, so none was
   added: a cap is a behaviour change, and refusing a real multi-year file
   would cost more than it saves. Memory, not time, is the number to watch if
   this ever moves: it is what a phone WebView would run out of first.
   Not covered: the COMMIT (writing the rows into month files) — that is
   io.js's, not the review's — and a real phone, which this suite cannot be.

     node tests/import-large-statement.test.cjs */

const assert = require('assert');
const Module = require('module');

let checks = 0;
const eq = (a, b, m) => { assert.deepStrictEqual(a, b, m); checks++; };
const ok = (c, m) => { assert.ok(c, m); checks++; };

/* ------------------------------ obsidian --------------------------------- */
const origLoad = Module._load;
Module._load = function (req, ...rest) {
  if (req === 'obsidian') {
    return {
      setIcon() {}, Notice: class {}, Modal: class {}, Setting: class {},
      PluginSettingTab: class {}, ItemView: class {}, Plugin: class {},
      TFile: class {}, TFolder: class {},
      normalizePath: p => String(p),
    };
  }
  return origLoad.call(this, req, ...rest);
};

class FakeEl {
  constructor(tag) {
    this.tagName = String(tag).toUpperCase();
    this.nodeType = 1;
    this.children = []; this.attrs = {}; this.style = {};
    this._cls = new Set(); this._text = '';
    const self = this;
    this.classList = {
      add: (...c) => c.forEach(x => self._cls.add(x)),
      remove: (...c) => c.forEach(x => self._cls.delete(x)),
      toggle: (c, on) => (on ? self._cls.add(c) : self._cls.delete(c)),
      contains: c => self._cls.has(c),
    };
  }
  get className() { return [...this._cls].join(' '); }
  set className(v) { this._cls = new Set(String(v).split(/\s+/).filter(Boolean)); }
  get textContent() { return this._text + this.children.map(c => c.textContent).join(''); }
  set textContent(v) { this._text = v == null ? '' : String(v); this.children = []; }
  empty() { this.children = []; this._text = ''; }
  append(...kids) { for (const k of kids.flat()) this.children.push(k && k.nodeType ? k : new FakeEl('span')); }
  appendChild(n) { this.children.push(n); return n; }
  querySelectorAll() { return []; }
  querySelector() { return null; }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  hasAttribute(k) { return k in this.attrs; }   // dom.js tableCells, on the review table
  removeAttribute(k) { delete this.attrs[k]; }
  addEventListener() {}
  focus() {}
}
global.document = {
  createElement: tag => new FakeEl(tag),
  createTextNode: t => new FakeEl('span'),
};

const registerImport = require('../src/views/import');
const { PROFILES } = require('../src/locale');

function makeCtx() {
  const stub = () => new FakeEl('div');
  const S = { accounts: [], txFiles: {}, rules: [], pendingImport: null };
  const toasts = [];
  const ctx = {
    S,
    $: stub,
    app: {},
    money: v => String(v),
    toast: (msg, bad) => toasts.push({ msg, bad }),
    currentPeriod: () => '2026-01',
    periodRange: () => ({ start: '2026-01-01', end: '2026-01-31' }),
    periodTitle: () => 'January 2026',
    deferredCatSelect: () => new FakeEl('span'),
    locale: () => PROFILES.za,
    txSegment: s => s,
    accountForLabel: () => null,
    provide(obj) { Object.assign(ctx, obj); },
    _toasts: toasts,
  };
  return ctx;
}

function fakeFile(bytes, name) {
  return { name, async arrayBuffer() { return bytes; } };
}


/* A deterministic pseudo-random walk: the same bytes every run, so a timing
   difference is the code's and not the fixture's. */
function lcg(seed) { let s = seed >>> 0; return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296); }
const MERCHANTS = ['WOOLWORTHS', 'CHECKERS HYPER', 'SHELL ULTRA CITY', 'NETFLIX.COM', 'UBER *TRIP', 'TAKEALOT.COM', 'DISCOVERY INSURE',
  'ENGEN QUICKSHOP', 'PNP CRAZY STORE', 'DIS-CHEM PHARMACIES', 'SPOTIFY P1A2B3', 'VIRGIN ACTIVE', 'MR PRICE', 'CLICKS STORES', 'BUILDERS WAREHOUSE',
  'WOOLWORTHS FOOD', 'ENGEN FUEL', 'SASOL OIL', 'APPLE.COM/BILL', 'KFC MALL'];
/* Rows as the statement prints them, plus the vault copy of some of them. The
   running balance is real so the sign verdict has something to reconcile. */
function statement(n, { existingEvery = 2 } = {}) {
  const rnd = lcg(20261211);
  const lines = ['Date,Description,Amount,Balance'];
  const existing = [];
  let bal = 100000;
  const t0 = Date.UTC(2019, 0, 1);
  for (let i = 0; i < n; i++) {
    const date = new Date(t0 + Math.floor(i / 27) * 86400000).toISOString().slice(0, 10);
    const desc = MERCHANTS[Math.floor(rnd() * MERCHANTS.length)] + ' ' + (1000 + Math.floor(rnd() * 9000));
    const amount = rnd() < 0.08 ? Math.round(rnd() * 3000000) / 100 : -Math.round(rnd() * 250000) / 100;
    bal = Math.round((bal + amount) * 100) / 100;
    lines.push(`${date},${desc},${amount.toFixed(2)},${bal.toFixed(2)}`);
    if (i % existingEvery === 0) existing.push({ date, desc, amount });
  }
  return { csv: lines.join('\n'), existing };
}
/* 300 rules — a household that has been categorising for years. */
function rules() {
  const out = [];
  for (let i = 0; i < 300; i++) out.push({ pattern: i < MERCHANTS.length ? MERCHANTS[i] : 'MERCHANT-' + i + ' STORE', category: 'Cat ' + (i % 25) });
  return out;
}
const ACCOUNT = { name: 'Cheque', tx_label: 'Cheque', account_number: '12345678', in_budget: true };
const FILE = 'Cheque_12345678_statement.csv';

function ctxWith(existing) {
  const ctx = makeCtx();
  ctx.S.accounts = [ACCOUNT];
  ctx.S.rules = rules();
  ctx.S.txFiles = { '2019': { label: 'Cheque', rows: existing } };
  return ctx;
}
function bytesOf(text) { return new TextEncoder().encode(text).buffer; }

async function main() {
  const ROWS = 50000;
  const BUDGET_MS = 30000;
  const { csv, existing } = statement(ROWS);
  ok(csv.split('\n').length === ROWS + 1, 'the generated statement has the rows it should');

  /* ---- 1. 50,000 rows through the review ---- */
  {
    const ctx = ctxWith(existing);
    registerImport(ctx);
    const bytes = bytesOf(csv);
    if (global.gc) global.gc();
    const heap0 = process.memoryUsage().heapUsed;
    const t0 = process.hrtime.bigint();
    await ctx.handleStatementFile(fakeFile(bytes, FILE));
    const ms = Number(process.hrtime.bigint() - t0) / 1e6;
    const heapMB = (process.memoryUsage().heapUsed - heap0) / 1048576;
    const p = ctx.S.pendingImport;
    console.log(`large import: ${ROWS} rows -> ${p ? p.items.length : 0} review items in ${ms.toFixed(0)} ms ` +
      `(${Math.round(ROWS / (ms / 1000))} rows/s), heap +${heapMB.toFixed(0)} MB, ${existing.length} existing rows deduped against, 300 rules`);
    ok(p, 'a 50,000-row statement reaches the review screen');
    eq(ctx._toasts.filter(t => t.bad), [], 'and says nothing is wrong with it');
    eq(p.items.length + p.skipped + p.noted, ROWS, 'every row is accounted for: an item, a skipped row or a noted one — none vanishes');
    eq(p.label, 'Cheque', 'the account was recognised from the file name');
    const dups = p.items.filter(it => it.dup).length;
    eq(dups, existing.length, 'the rows already in the vault are all recognised as duplicates (dedupe matched at this size)');
    ok(p.items.some(it => it.cat), 'rules categorised rows');
    ok(ms < BUDGET_MS, `50,000 rows took ${ms.toFixed(0)} ms, over the ${BUDGET_MS} ms budget — something in parse/dedupe/rules went super-linear`);
  }

  console.log(`import-large-statement.test.cjs — ${checks} checks OK`);
}

main().catch(e => { console.error(e); process.exit(1); });
