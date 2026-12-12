'use strict';
/* The static markup of a translated page is part of the page. i18n-render.test.cjs draws the
   views' own text, but the headings, buttons, table heads and hints the shell carries are
   translated by data-i18n (applyDom), and nothing rendered ever looks at them: Debts still
   ships its card headings in English for exactly that reason. This reads src/shell.js and
   holds the six pages translated in 2026-12 — Owed, Services, Food, Notes, Import, Tax —
   to it: every piece of text, and every aria-label / title / placeholder, inside their
   <section> carries a data-i18n[-attr] key that exists in every table.

   What is allowed to stay as written, and why:
     - the text of <code> (file names, a header the reader must type) and of the column
       names the CSV help tells the reader to type (Date, Title, Amount);
     - the menu paths of Google Sheets and Excel (<em>), which are another product's words;
     - HTML comments.

     node tests/shell-translated-pages-keyed.test.cjs */
const assert = require('assert');
const { SHELL_HTML } = require('../src/shell');
const i18n = require('../src/i18n');

let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const eq = (a, b, m) => { assert.deepStrictEqual(a, b, m); checks++; };

const SECTIONS = ['view-owed', 'view-services', 'view-food', 'view-notes', 'view-import', 'view-tax'];
const STAYS = new Set(['Date', 'Title', 'Amount']);                 // CSV column names the help tells the reader to type
const VOID = new Set(['input', 'br', 'img', 'hr', 'meta', 'link']);
const tables = i18n.LANGUAGE_ORDER.map(l => [l, require('../src/lang/' + l + '.js')]);
const ATTRS = [['aria-label', 'data-i18n-aria'], ['title', 'data-i18n-title'], ['placeholder', 'data-i18n-placeholder'], ['alt', 'data-i18n-alt']];

const keysUsed = new Set();
for (const id of SECTIONS) {
  const a = SHELL_HTML.indexOf(`<section id="${id}"`);
  ok(a !== -1, `${id} is in the shell`);
  const html = SHELL_HTML.slice(a, SHELL_HTML.indexOf('</section>', a)).replace(/<!--[\s\S]*?-->/g, '');
  const re = /<(\/?)([a-zA-Z0-9]+)([^>]*)>|([^<]+)/g;
  const stack = [];
  const loose = [];
  let m;
  while ((m = re.exec(html))) {
    if (m[4] !== undefined) {
      const text = m[4].replace(/&[a-z#0-9]+;/g, ' ').trim();
      if (/[A-Za-z]{2,}/.test(text) && !stack.some(s => s.keyed || s.tag === 'code' || s.tag === 'em') && !STAYS.has(text)) loose.push(text.slice(0, 60));
      continue;
    }
    const [, close, tag, attrs] = m;
    if (close) { stack.pop(); continue; }
    const keyed = /\sdata-i18n="([^"]+)"/.exec(attrs);
    if (keyed) keysUsed.add(keyed[1]);
    for (const [attr, dataAttr] of ATTRS) {
      const own = new RegExp('\\s' + attr + '="([^"]*)"').exec(attrs);
      const key = new RegExp('\\s' + dataAttr + '="([^"]+)"').exec(attrs);
      if (key) keysUsed.add(key[1]);
      if (own && /[A-Za-z]{2,}/.test(own[1]) && !key) loose.push(`${attr}="${own[1].slice(0, 40)}"`);
    }
    if (!VOID.has(tag.toLowerCase()) && !/\/\s*$/.test(attrs)) stack.push({ tag: tag.toLowerCase(), keyed: !!keyed });
  }
  eq(loose, [], `${id}: every piece of text in the shell for this page carries a data-i18n key`);
}
for (const k of keysUsed) for (const [lang, table] of tables) ok(table[k] !== undefined, `${k} exists in ${lang}`);
console.log(`PASS shell-translated-pages-keyed (${SECTIONS.length} sections, ${keysUsed.size} keys, ${checks} checks)`);
