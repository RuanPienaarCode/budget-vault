'use strict';
/* The shell follows the PLUGIN's language, not Obsidian's (screens check of
   PR 197, 12 Dec 2026).

   The fixed shell text — page headings, the dock, the drawer, static buttons:
   every data-i18n element in src/shell.js — is translated by i18n.applyDom().
   mountApp ran that pass once, at mount, and at mount the live language is
   still i18n.defaultLanguage(): Obsidian's display language. Settings.md, which
   carries the plugin's own `language:`, is only read later, inside
   connectVault(), and load.js's setLanguage() there moved the language the
   page BODIES render in but never touched the shell. So with the plugin set to
   Afrikaans and Obsidian in English, "Owed money" and the English dock sat
   above Afrikaans cards — on every open, not only after a change. The same
   held for a hand-edit of `language:` (the file watcher reloads, it does not
   re-mount) and for switching to a book whose Settings.md names another
   language. Only the settings tab's own picker re-translated, through
   applyLanguage().

   Pinned here:
     1. makeShellTranslation re-translates the shell when the live language has
        moved since the shell was last translated — af over en, en over de —
        against the REAL applyDom and the REAL language tables;
     2. it does NOT re-run when the language is unchanged, so an ordinary
        reload (every file save) pays nothing for this;
     3. a forced apply (the settings picker) always runs, and records the
        language it ran in;
     4. the wiring: mountApp translates through it, connectVault follows the
        language straight after the vault is read (before the empty-budget
        return, so the connect screen is in the right language too), and
        applyLanguage goes through it rather than around it.

   mountApp needs a DOMParser shell no bare-node test can build (see
   tests/budget-period-change-confirm.test.cjs), so the behaviour is the
   exported factory and the wiring is held at the source.

     node tests/shell-follows-plugin-language.test.cjs */

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { stubObsidian } = require('./helpers/harness.cjs');
stubObsidian();

const i18n = require('../src/i18n.js');
const controller = require('../src/controller');

let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const eq = (a, b, m) => { assert.deepStrictEqual(a, b, m); checks++; };

/* ---------------------- the smallest real shell root ---------------------- */
/* Only what applyDom touches: querySelectorAll('[data-i18n…]'), getAttribute,
   setAttribute, textContent. The keys are the ones the screens check showed
   in the wrong language — a page heading, two dock/drawer labels and a
   static button — so the strings are the real tables' strings. */
class Node {
  constructor(attrs, text) { this.attrs = Object.assign({}, attrs); this.textContent = text; }
  getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; }
  setAttribute(k, v) { this.attrs[k] = String(v); }
}
function makeRoot() {
  const nodes = [
    new Node({ 'data-i18n': 'nav.owed' }, 'Owed money'),
    new Node({ 'data-i18n': 'nav.dashboard' }, 'Dashboard'),
    new Node({ 'data-i18n': 'nav.transactions' }, 'Transactions'),
    new Node({ 'data-i18n': 'splash.enter' }, 'Enter budget'),
    new Node({ 'data-i18n-aria': 'topbar.openMenu', 'aria-label': 'Open navigation menu' }, ''),
  ];
  let passes = 0;
  return {
    nodes,
    passes: () => passes,
    querySelectorAll(sel) {
      if (sel === '[data-i18n]') passes++;
      const attr = sel.slice(1, -1);
      return nodes.filter(n => attr in n.attrs);
    },
  };
}
const text = (root, key) => root.nodes.find(n => n.attrs['data-i18n'] === key).textContent;
const tIn = (lang, key) => { const was = i18n.languageTag(); i18n.setLanguage(lang); const s = i18n.t(key); i18n.setLanguage(was.split('-')[0]); return s; };

ok(typeof controller.makeShellTranslation === 'function',
  'controller.js exports makeShellTranslation, so the shell\'s translation pass is reachable from bare node');
const { makeShellTranslation } = controller;
const make = root => makeShellTranslation({ root, applyDom: i18n.applyDom, language: () => i18n.languageTag() });

/* The two pairs the brief names. Neither table may equal English for these
   keys, or the assertions below would pass on an untranslated shell. */
ok(tIn('af', 'nav.owed') !== tIn('en', 'nav.owed'), 'af translates nav.owed (else the test proves nothing)');
ok(tIn('de', 'nav.owed') !== tIn('en', 'nav.owed'), 'de translates nav.owed (else the test proves nothing)');

/* ---- 1. plugin af over Obsidian en: the reported screen ---- */
{
  i18n.setLanguage('en');                     // mount: defaultLanguage() is Obsidian's, English
  const root = makeRoot();
  const shell = make(root);
  shell.apply();                              // mountApp's pass
  eq(text(root, 'nav.owed'), tIn('en', 'nav.owed'), 'mounted in Obsidian\'s English');
  i18n.setLanguage('af');                     // load.js, on reading Settings.md (language: af)
  eq(shell.follow(), true, 'af over en: following the loaded language re-translates the shell');
  eq(text(root, 'nav.owed'), tIn('af', 'nav.owed'),
    'plugin af, Obsidian en: the "Owed money" heading is in Afrikaans after Settings.md is read');
  eq(text(root, 'nav.dashboard'), tIn('af', 'nav.dashboard'), 'plugin af, Obsidian en: the dock is in Afrikaans');
  eq(root.nodes[4].attrs['aria-label'], tIn('af', 'topbar.openMenu'), 'and the accessible names move with it');
}

/* ---- 1b. plugin en over Obsidian de ---- */
{
  i18n.setLanguage('de');
  const root = makeRoot();
  const shell = make(root);
  shell.apply();
  eq(text(root, 'nav.owed'), tIn('de', 'nav.owed'), 'mounted in Obsidian\'s German');
  i18n.setLanguage('en');
  eq(shell.follow(), true, 'en over de: following re-translates the shell');
  eq(text(root, 'nav.owed'), 'Owed money', 'plugin en, Obsidian de: the heading is English again');
  eq(text(root, 'splash.enter'), 'Enter budget', 'plugin en, Obsidian de: static buttons are English');
}

/* ---- 2. unchanged language: no pass ---- */
{
  i18n.setLanguage('af');
  const root = makeRoot();
  const shell = make(root);
  shell.apply();
  const after = root.passes();
  eq(shell.follow(), false, 'same language: follow() reports nothing to do');
  shell.follow(); shell.follow();
  eq(root.passes(), after, 'same language: an ordinary reload walks the shell zero extra times');
}

/* ---- 3. forced apply records its language ---- */
{
  i18n.setLanguage('en');
  const root = makeRoot();
  const shell = make(root);
  shell.apply();
  i18n.setLanguage('zu');
  shell.apply();                              // the settings picker's applyLanguage()
  eq(text(root, 'nav.owed'), tIn('zu', 'nav.owed'), 'a forced apply translates');
  const after = root.passes();
  eq(shell.follow(), false, 'and the reload that follows the picker does not translate a second time');
  eq(root.passes(), after, 'no second pass');
}
i18n.setLanguage('en');

/* ---- 4. the wiring ---- */
const src = fs.readFileSync(path.join(__dirname, '..', 'src', 'controller.js'), 'utf8');
const body = (from) => {
  const start = src.indexOf(from);
  ok(start !== -1, `controller.js still has ${from}`);
  let depth = 0;
  for (let i = src.indexOf('{', start); i < src.length; i++) {
    if (src[i] === '{') depth++;
    else if (src[i] === '}' && --depth === 0) return src.slice(start, i);
  }
  return '';
};
const mount = body('function mountApp(');
ok(/makeShellTranslation\(/.test(mount), 'mountApp builds its shell translation through makeShellTranslation');
const connect = body('async function connectVault(');
const readAt = connect.indexOf('await doReloadFromDisk()');
const followAt = connect.indexOf('shellText.follow()');
const emptyAt = connect.indexOf('!S.categories.length');
ok(readAt !== -1 && followAt !== -1, 'connectVault follows the language after reading the vault (shellText.follow())');
ok(followAt > readAt && followAt < emptyAt,
  'it follows straight after the read and before the empty-budget return, so the connect screen is in the plugin\'s language too');
ok(/applyLanguage:\s*\(\)\s*=>\s*\{\s*shellText\.apply\(\)/.test(src),
  'applyLanguage translates through the same object, so a picker change is recorded and not repeated by the reload after it');
eq((mount.match(/\bapplyDom\(root\)/g) || []).length, 0,
  'mountApp no longer calls applyDom(root) directly — every shell pass goes through makeShellTranslation');

console.log(`PASS shell-follows-plugin-language (${checks} checks)`);
