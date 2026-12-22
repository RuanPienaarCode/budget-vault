'use strict';
/* The REAL controller, mounted: src/controller.js mountApp over its own
   SHELL_HTML, a committed synthetic household and the real dialogs.

   Every suite that needed the closure inside mountApp pinned its source text
   instead, because the shell arrives through DOMParser and bare node has none.
   That is a fair trade for a line that calls an extracted function. It is not
   one for the privacy lock: "is the dialog off the screen", "how many files
   were read" and "was anything written" are facts about the mounted app, and
   the 1.67.0 audit found three of them wrong behind green source pins.

   So this supplies the few things the mount needs and nothing else:

     - a parser for SHELL_HTML alone: a static, well-formed, developer-written
       constant. It is not an HTML parser and must not be pointed at anything
       else.
     - events that travel. FakeEl's _fire() calls one element's handlers; the
       lock refuses a click on its way DOWN to the button, so capture, bubble
       and stopImmediatePropagation have to be real here.
     - Obsidian's Modal and Keymap as its 1.15.1 app.js has them (read 22 Dec
       2026): open() pushes the dialog's scope and appends containerEl to the
       body, close() pops it, detaches and runs onClose(); a key goes to the TOP
       scope only.

   Used by tests/privacy-lock-dialogs.test.cjs and
   tests/privacy-lock-vault-reads.test.cjs. */

const Module = require('module');
const { El, makeObsidian } = require('./modal-stub.cjs');
const H = require('./harness.cjs');

/* ---- elements ---- */
const VOID = new Set(['area', 'br', 'col', 'hr', 'img', 'input', 'link', 'meta', 'path', 'circle', 'line', 'rect']);

function simpleMatch(node, sel) {
  if (sel === '*') return true;
  const m = String(sel).match(/^([a-zA-Z][\w-]*)?((?:[#.][\w-]+|\[[^\]]+\]|:[\w-]+(?:\([^)]*\))?)*)$/);
  if (!m) return false;
  if (m[1] && node.tagName !== m[1].toUpperCase()) return false;
  for (const p of m[2].match(/[#.][\w-]+|\[[^\]]+\]|:[\w-]+(?:\([^)]*\))?/g) || []) {
    if (p[0] === '#') { if (node.attrs.id !== p.slice(1)) return false; }
    else if (p[0] === '.') { if (!node._cls.has(p.slice(1))) return false; }
    else if (p[0] === '[') {
      const a = p.slice(1, -1).match(/^([\w-]+)(?:="?([^"]*)"?)?$/);
      if (!a || !(a[1] in node.attrs) || (a[2] !== undefined && node.attrs[a[1]] !== a[2])) return false;
    } else return false;     // a pseudo-class nothing here models matches nothing
  }
  return true;
}
function selects(node, sel) {
  return String(sel).split(',').some(one => {
    const parts = one.trim().split(/\s*>\s*|\s+/);
    if (!simpleMatch(node, parts.pop())) return false;
    let up = node._parent;
    while (parts.length) {
      const want = parts.pop();
      while (up && !simpleMatch(up, want)) up = up._parent;
      if (!up) return false;
      up = up._parent;
    }
    return true;
  });
}

class Node extends El {
  constructor(tag) {
    super(tag);
    this.classList[Symbol.iterator] = () => [...this._cls][Symbol.iterator]();   // applyTheme spreads it
  }
  createEl(tag, o = {}) {
    const n = new Node(tag);
    if (o.cls) n.className = o.cls;
    if (o.text != null) n.textContent = o.text;
    for (const [k, v] of Object.entries(o.attr || {})) n.setAttribute(k, v);
    if (o.type) n.type = o.type;
    this.append(n);
    return n;
  }
  /* Moving a node takes it out of where it was, as a DOM does: the shell is
     moved out of the parsed document one child at a time, and a stub that
     copies would loop there forever. */
  append(...kids) {
    for (const k of kids) if (k && k._parent) k.remove();
    super.append(...kids);
  }
  prepend(...kids) { const was = this.children; this.children = []; this.append(...kids); this.children.push(...was); }
  /* A browser forgets how far a box was scrolled once it leaves the document. */
  removeChild(k) {
    super.removeChild(k);
    k._parent = null;
    for (const n of [k, ...(k.querySelectorAll ? k.querySelectorAll('*') : [])]) n._top = 0;
    return k;
  }
  get scrollTop() { return this._top || 0; }
  set scrollTop(v) { this._top = v; }
  get parentNode() { return this._parent || null; }
  get ownerDocument() { return global.document; }
  get isConnected() { return global.document.body.contains(this); }
  get id() { return this.attrs.id || ''; }
  setAttribute(k, v) {
    super.setAttribute(k, v);
    if (k.startsWith('data-')) this.dataset[k.slice(5).replace(/-(\w)/g, (_, c) => c.toUpperCase())] = String(v);
  }
  querySelectorAll(sel) {
    const out = [];
    const walk = n => { for (const c of n.children) { if (selects(c, sel)) out.push(c); walk(c); } };
    walk(this);
    return out;
  }
  querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
  closest(sel) { for (let n = this; n; n = n._parent) if (selects(n, sel)) return n; return null; }
  focus() { if (this.isConnected) global.document.activeElement = this; }

  addEventListener(type, fn, capture) {
    (this._ev = this._ev || []).push({ type, fn, capture: capture === true || !!(capture && capture.capture) });
  }
  removeEventListener(type, fn, capture) {
    const cap = capture === true || !!(capture && capture.capture);
    this._ev = (this._ev || []).filter(l => !(l.type === type && l.fn === fn && l.capture === cap));
  }
  dispatch(type, extra = {}) {
    let stopped = false, dead = false;
    const evt = {
      type, target: this, defaultPrevented: false,
      preventDefault() { evt.defaultPrevented = true; },
      stopPropagation() { stopped = true; },
      stopImmediatePropagation() { stopped = true; dead = true; },
      ...extra,
    };
    const path = [];
    for (let n = this; n; n = n._parent) path.push(n);
    const run = (n, capture) => {
      for (const l of (n._ev || []).filter(x => x.type === type && x.capture === capture)) {
        if (dead) return;
        evt.currentTarget = n;
        l.fn.call(n, evt);
      }
    };
    for (const n of path.slice().reverse()) { if (stopped) return evt; run(n, true); }
    for (const n of path) { if (stopped) return evt; run(n, false); }
    return evt;
  }
  _fire(type, extra) { this.dispatch(type, extra); return this; }
  click() { if (!this.disabled) this.dispatch('click'); return this; }
}

/* SHELL_HTML into Nodes. See the header: this one constant, nothing else. */
function parseShell(html) {
  const body = new Node('body');
  let at = body;
  const token = /<!--[\s\S]*?-->|<\/([\w-]+)\s*>|<([\w-]+)((?:\s+[\w:-]+(?:="[^"]*")?)*)\s*(\/?)>|([^<]+)/g;
  for (let m; (m = token.exec(html));) {
    if (m[1]) { at = at._parent || body; continue; }
    if (m[2]) {
      const n = new Node(m[2]);
      for (const a of m[3].matchAll(/([\w:-]+)(?:="([^"]*)")?/g)) {
        n.setAttribute(a[1], a[2] === undefined ? '' : a[2]);
        if (a[1] === 'value' || a[1] === 'type') n[a[1]] = a[2] || '';
        if (a[1] === 'disabled') n.disabled = true;
      }
      at.append(n);
      if (!m[4] && !VOID.has(m[2].toLowerCase())) at = n;
      continue;
    }
    if (m[5] && m[5].trim()) at.append(Object.assign(new Node('#text'), { _text: m[5] }));
  }
  if (at !== body) throw new Error(`parseShell: <${at.tagName}> was never closed — the shell is not the shape this reads`);
  return body;
}

/* ---- the window ---- */
const docOn = {};
function installWindow() {
  global.document = {
    hidden: false,
    createElement: t => new Node(t),
    createElementNS: (_ns, t) => new Node(t),
    createTextNode: t => Object.assign(new Node('#text'), { _text: String(t) }),
    createDocumentFragment: () => new Node('#fragment'),
    body: new Node('body'),
    documentElement: new Node('html'),
    querySelector: s => global.document.body.querySelector(s),
    querySelectorAll: s => global.document.body.querySelectorAll(s),
    addEventListener(type, fn) { (docOn[type] = docOn[type] || []).push(fn); },
    removeEventListener(type, fn) { docOn[type] = (docOn[type] || []).filter(f => f !== fn); },
  };
  global.document.activeElement = global.document.body;
  const media = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
  global.window = {
    document: global.document,
    setTimeout: (fn, ms) => setTimeout(fn, ms), clearTimeout: id => clearTimeout(id),
    matchMedia: media, requestAnimationFrame: fn => setTimeout(fn, 0),
    getComputedStyle: () => ({ getPropertyValue: () => '' }),
    addEventListener() {}, removeEventListener() {},
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    innerWidth: 800, innerHeight: 1000, devicePixelRatio: 1,
  };
  global.matchMedia = media;
  global.getComputedStyle = global.window.getComputedStyle;
  global.requestAnimationFrame = global.window.requestAnimationFrame;
  global.DOMParser = class { parseFromString(html) { return { body: parseShell(html) }; } };
}

/* Obsidian to the background and back. The page is hidden while the listeners
   run, which is what the lock asks. */
function toBackground() {
  global.document.hidden = true;
  for (const fn of (docOn.visibilitychange || []).slice()) fn();
  global.document.hidden = false;
}

/* ---- Obsidian ---- */
const notices = [];
function stubMounted() {
  installWindow();
  H.stubObsidian();
  const base = require('obsidian');
  const forms = makeObsidian();

  class Modal extends forms.Modal {
    constructor(app) {
      super(app);
      this.containerEl = new Node('div');
      this.containerEl.className = 'modal-container';
      this.modalEl = this.containerEl.createDiv('modal');
      this.titleEl = this.modalEl.createDiv('modal-title');
      this.contentEl = this.modalEl.createDiv('modal-content');
      this.scope.register([], 'Escape', () => { this.close(); });
    }
    open() {
      if (this.isOpen) return;
      this.isOpen = true;
      this.app.keymap.pushScope(this.scope);
      global.document.body.append(this.containerEl);
      this.onOpen();
    }
    close() {
      if (!this.isOpen) return;
      this.isOpen = false;
      this.app.keymap.popScope(this.scope);
      this.containerEl.remove();
      this.onClose();
    }
    onOpen() {}
    onClose() {}
  }
  /* modal-stub's controls keep their callback on the element; these also hear
     it as an event, so a refused event is a refused press. */
  class Setting extends forms.Setting {
    addButton(cb) {
      return super.addButton(c => {
        cb(c);
        c.buttonEl.addEventListener('click', e => { if (c.buttonEl._onClick) c.buttonEl._onClick(e); });
      });
    }
  }
  class Plugin {
    constructor() { this.commands = {}; }
    register() {}
    registerEvent() {}
    registerDomEvent() {}
    registerView() {}
    addRibbonIcon() {}
    addSettingTab() {}
    addCommand(c) { this.commands[c.id] = c; }
    async loadData() { return this.stored; }
    async saveData() {}
  }
  class ItemView {
    constructor(leaf) { this.leaf = leaf; this.app = leaf.app; this.contentEl = new Node('div'); this._undo = []; }
    registerEvent(ref) { this._undo.push(() => ref.off()); }
    registerDomEvent(t, type, fn) { t.addEventListener(type, fn); this._undo.push(() => t.removeEventListener(type, fn)); }
  }
  class Notice { constructor(text) { notices.push(String(text)); } }

  const all = { ...base, Modal, Setting, Plugin, ItemView, Notice };
  const prev = Module._load;
  Module._load = function (req, ...rest) { return req === 'obsidian' ? all : prev.call(this, req, ...rest); };
  return all;
}

/* loadApp(files, settings) — the plugin, loaded, with no view open.
     reads()/writes()  what has touched the vault so far
     change(path, s)   somebody else's edit: the bytes, then Obsidian's event
     openView()        a mounted, started Budget view: { ctl, $, close } */
async function loadApp(files, settings = {}) {
  const Budget = require('../../src/main');
  const { BudgetView } = require('../../src/view');
  const vault = H.makeVault(files);
  const log = { reads: [], writes: [] };
  for (const k of ['read', 'cachedRead', 'readBinary']) {
    if (typeof vault[k] !== 'function') continue;
    const raw = vault[k].bind(vault);
    vault[k] = f => { log.reads.push(f.path); return raw(f); };
  }
  for (const k of ['create', 'modify', 'process', 'createBinary', 'modifyBinary']) {
    if (typeof vault[k] !== 'function') continue;
    const raw = vault[k].bind(vault);
    vault[k] = (f, ...rest) => { log.writes.push(typeof f === 'string' ? f : f.path); return raw(f, ...rest); };
  }
  const on = {};
  vault.on = (name, fn) => {
    (on[name] = on[name] || []).push(fn);
    return { off: () => { on[name] = on[name].filter(f => f !== fn); } };
  };
  const leaves = [];
  const scopes = [];
  const app = {
    vault,
    keymap: {
      pushScope(s) { scopes.push(s); },
      popScope(s) { const i = scopes.lastIndexOf(s); if (i >= 0) scopes.splice(i, 1); },
    },
    workspace: {
      onLayoutReady() {}, getLeavesOfType: () => leaves, revealLeaf() {}, getLeaf: () => ({}),
      on: () => ({ off() {} }),
    },
    metadataCache: { getFileCache: () => null },
  };
  const plugin = new Budget();
  plugin.app = app;
  plugin.stored = { budgetFolder: 'Budget', onboarded: true, openOnStartup: false, ...settings };
  await plugin.onload();

  return {
    app, plugin, vault, scopes,
    reads: () => log.reads.length,
    writes: () => log.writes.slice(),
    async change(path, text) {
      const f = vault.getFileByPath(path);
      const w = log.writes.length;
      await vault.modify(f, text);
      log.writes.length = w;                 // the other device's write, not this app's
      for (const fn of (on.modify || []).slice()) fn(f);
    },
    /* A key as Obsidian delivers it: the top scope, and only that one. */
    press(key, target = global.document.activeElement) {
      const top = scopes[scopes.length - 1];
      for (const k of top ? top.keys : []) if (k.key === key) k.func({ key, target, preventDefault() {} });
    },
    async openView() {
      const leaf = { app };
      const view = leaf.view = new BudgetView(leaf, plugin);
      global.document.body.append(view.contentEl);
      leaves.push(leaf);
      await view.onOpen();
      return {
        view, ctl: view.appCtl, $: s => view.contentEl.querySelector(s),
        async close() {
          leaves.splice(leaves.indexOf(leaf), 1);
          for (const fn of view._undo) fn();
          await view.onClose();
          view.contentEl.remove();
        },
      };
    },
  };
}

const dialogs = () => global.document.body.querySelectorAll('.modal-container');
const settle = (ms = 0) => new Promise(r => setTimeout(r, ms));

module.exports = { stubMounted, loadApp, toBackground, dialogs, notices, settle };
