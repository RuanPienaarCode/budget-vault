'use strict';
/* 2026-12 review, finding 1 (Medium): Settings.md is the one file every device
   syncs, and _patchSettingsMd used to read it, patch one key and hand the
   WHOLE text to writeVaultFile — which calls vault.process(f, () => content)
   and so ignores what is on disk at write time. A change landing between the
   read and the write (a sync client, another device, the person editing the
   file) was erased.

   Now the read-patch-write happens inside the vault.process callback, so the
   patch is applied to the text process() hands in. Pinned over the REAL
   BudgetPlugin and its own io, in the harness's in-memory vault:

     1. a foreign change to a DIFFERENT key, landing after the patch has
        started, survives alongside the patched key.
     2. file missing: Settings.md is created with the defaults plus the key
        (behaviour unchanged).
     3. a leading BOM is dropped and the key patched in the one frontmatter
        block (no second block prepended), foreign change still kept.
     4. the own-write stamp is still set, and the write is recorded in the
        own-write ledger, so the watcher does not read it as someone else's.
     5. the path containment guard still refuses a path that leaves the vault.

     node tests/settings-md-lost-update.test.cjs */
const assert = require('assert');
const Module = require('module');
const H = require('./helpers/harness.cjs');
const { TFile, TFolder } = H.stubObsidian();
const base = require('obsidian');

let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const eq = (a, b, m) => { assert.deepStrictEqual(a, b, m); checks++; };

class Plugin {
  constructor() { this.stored = {}; }
  async loadData() { return JSON.parse(JSON.stringify(this.stored)); }
  async saveData(d) { this.stored = JSON.parse(JSON.stringify(d)); }
}
class Notice { constructor() {} }
const prevLoad = Module._load;
Module._load = function (req, ...rest) {
  if (req === 'obsidian') return { ...base, Notice, Plugin, TFile, TFolder };
  return prevLoad.call(this, req, ...rest);
};
global.document = { createElement: () => ({}) };
global.window = { matchMedia: () => ({ matches: false }), open() {} };

const i18n = require('../src/i18n');
i18n.setLanguage('en');
const BudgetPlugin = require('../src/main');
const { makeIo } = require('../src/io');

const HOME = 'Budget';
const PATH = `${HOME}/Settings.md`;
const SETTINGS = '---\nmonth_start_day: 25\ncurrency: "R"\ncountry: za\n---\n\n# Budget Settings\n';

async function world(files) {
  const vault = H.makeVault(files);
  vault.configDir = '.obsidian';
  const p = new BudgetPlugin();
  p.stored = { budgetFolder: HOME, onboarded: true };
  p.budgetUnlocked = true;
  p.app = {
    vault,
    workspace: { getLeavesOfType: () => [] },
    loadLocalStorage: () => null,
    saveLocalStorage() {},
    metadataCache: { getFileCache: () => null },
  };
  p.forEachView = fn => fn({ hasDirty: () => false, reload: async () => {}, applyBooks() {}, applyLanguage() {} });
  await p.loadSettings();
  return { p, vault, text: () => vault._store.get(PATH) };
}

/* A change from somewhere else that lands once, AFTER the patch has begun:
   right after the patch's read returns (the old shape, where the write then
   ignores it) or right before process() runs its callback (the new shape).
   Whichever the code reaches first fires it; it fires once. */
function foreignEditAfterPatchStarts(vault, edit) {
  let done = false;
  const fire = () => { if (done) return; done = true; vault._store.set(PATH, edit(vault._store.get(PATH))); };
  const read = vault.read.bind(vault);
  vault.read = async f => { const t = await read(f); if (f.path === PATH) fire(); return t; };
  const process = vault.process.bind(vault);
  vault.process = async (f, fn) => { if (f.path === PATH) fire(); return process(f, fn); };
  return () => done;
}
const addKey = line => t => t.replace(/\n---\n/, `\n${line}\n---\n`);

(async () => {
  /* 1. the lost update */
  {
    const w = await world({ [PATH]: SETTINGS });
    const fired = foreignEditAfterPatchStarts(w.vault, addKey('household: "Synced from phone"'));
    await w.p.updateBudgetSettingsMd('currency', '"€"');
    ok(fired(), '1: the foreign edit landed during the patch');
    ok(/currency: "€"/.test(w.text()), '1: the patched key is written');
    ok(/household: "Synced from phone"/.test(w.text()), '1: the foreign change to another key is NOT lost');
    eq((w.text().match(/^---$/gm) || []).length, 2, '1: still exactly one frontmatter block');
    ok(/# Budget Settings/.test(w.text()), '1: body kept');
  }
  /* 1b. the foreign edit is to the SAME file body, not only frontmatter */
  {
    const w = await world({ [PATH]: SETTINGS });
    foreignEditAfterPatchStarts(w.vault, t => t + '\nA note typed by hand.\n');
    await w.p.updateBudgetSettingsMd('country', 'us');
    ok(/country: us/.test(w.text()) && /A note typed by hand\./.test(w.text()), '1b: a body edit landing mid-patch survives too');
  }
  /* 2. missing file: created with the defaults plus the key */
  {
    const w = await world({ [`${HOME}/Categories/Groceries.md`]: '---\ntype: food\n---\n' });
    await w.p.updateBudgetSettingsMd('household', '"Fresh"');
    const t = w.text();
    ok(typeof t === 'string', '2: Settings.md is created');
    ok(/month_start_day: 23/.test(t) && /currency: R/.test(t) && /country: za/.test(t), '2: defaults written');
    ok(/household: "Fresh"/.test(t) && /# Budget Settings/.test(t), '2: the key and the heading are written');
  }
  /* 3. BOM */
  {
    const w = await world({ [PATH]: '﻿' + SETTINGS });
    foreignEditAfterPatchStarts(w.vault, t => t.replace('country: za', 'country: za\nowners: "Alex"'));
    await w.p.updateBudgetSettingsMd('currency', '"€"');
    const t = w.text();
    ok(t.charCodeAt(0) !== 0xFEFF, '3: the BOM is dropped');
    eq((t.match(/^---$/gm) || []).length, 2, '3: no second frontmatter block prepended');
    ok(/currency: "€"/.test(t) && /owners: "Alex"/.test(t), '3: patched key and the foreign change both present');
  }
  /* 4. own-write stamp */
  {
    const w = await world({ [PATH]: SETTINGS });
    w.p._lastWrite = 0;
    await w.p.updateBudgetSettingsMd('currency', '"€"');
    ok(w.p._lastWrite > 0, '4: the write stamp is set');
    const own = w.p._writeLedger && w.p._writeLedger.own;
    ok(own && own.size > 0, '4: the write is recorded in the own-write ledger');
    const entries = [...own.values()].flat();
    ok(entries.length === 1, '4: exactly one own-write entry (no stale mark from a failed attempt)');
  }
  /* 4b. a failed write leaves no own-write mark and no stamp */
  {
    const w = await world({ [PATH]: SETTINGS });
    w.p._lastWrite = 0;
    w.vault.modify = async () => { throw new Error('disk full'); };
    let threw = false;
    try { await w.p.updateBudgetSettingsMd('currency', '"€"'); } catch (e) { threw = /disk full/.test(e.message); }
    ok(threw, '4b: the failure reaches the caller');
    ok(w.p._lastWrite === 0, '4b: no stamp for a write that failed');
    const own = w.p._writeLedger && w.p._writeLedger.own;
    ok(!own || [...own.values()].flat().length === 0, '4b: the own-write mark is undone');
  }
  /* 5. containment guard unchanged */
  {
    const w = await world({ [PATH]: SETTINGS });
    const io = makeIo({ vault: w.vault, plugin: w.p });
    let refused = false;
    try { await io.writeVaultFile('../outside.md', 'x'); } catch (e) { refused = /outside the vault/.test(e.message); }
    ok(refused, '5: writeVaultFile still refuses a path that leaves the vault');
  }
  console.log(`PASS settings-md-lost-update (${checks} checks)`);
})().catch(e => { console.error(e); process.exit(1); });
