'use strict';
/* 2026-12 review, finding 2: a toast or Notice written as a fixed English
   string reaches a German, Zulu or Japanese reader as English. tests/i18n.test.cjs
   proves every KEY exists in all twelve tables, but it cannot see a message that
   never became a key — `toast('Nothing selected to import')` has no key to be
   missing.

   This reads src/ and fails on any literal handed to toast(...) or
   `new Notice(...)` that is English: a string, template (with or without
   ${interpolation}) or concatenation, single-quoted, double-quoted or
   backticked, in a ternary branch or on a continuation line. Calls that go
   through i18n.t(...) are invisible to it by construction — only what sits at
   the top level of the first argument is examined, so a key inside i18n.t(...)
   is not mistaken for copy.

   THE ALLOWLIST IS A RATCHET, AND IT IS THE DECLARED BACKLOG, NOT A SHRUG.
   tests/i18n-render.test.cjs EXPECTED_ENGLISH_ONLY names the pages that are
   English on purpose until their own translation pass (Notes, Food, Savings,
   Owed, Services, Tax, Loans, Import), and tests/i18n.test.cjs invariant 9
   says a view that grows real i18n use must be promoted into
   TRANSLATED_VIEWS — a promotion that is a claim the whole page is
   translated. Translating only the toasts of those pages would either trip
   that invariant or promote a page that is still English, so their toasts wait
   with the rest of the page. Each entry below is the number of English call
   sites the file is allowed to keep. It is exact in BOTH directions:
     - more than the pin: a new English literal was added — key it.
     - fewer than the pin: one was translated — lower the pin here, so the
       backlog can only shrink on purpose.
   A file that is not listed is allowed none.

     node tests/no-english-toast-literals.test.cjs */
const assert = require('assert');
const fs = require('fs');
const path = require('path');

let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const eq = (a, b, m) => { assert.deepStrictEqual(a, b, m); checks++; };

/* The pages in EXPECTED_ENGLISH_ONLY that have toasts, pinned at what each
   still says in English. Lower on purpose when a page is translated. */
const ENGLISH_BACKLOG = {
  'views/import.js': 19,
  'views/notes.js': 10,
  'views/tax.js': 13,
  'views/owed.js': 4,
  'views/food.js': 5,
  'views/services.js': 2,
};

/* ------------------------------ the scanner ------------------------------- */
/* Blank out comments, keeping string, template and regex bodies and every
   newline, so offsets and line numbers still line up. A character-level state
   machine rather than a regex: a `//` inside a string or a quote inside a
   comment must not confuse it. */
function stripComments(src) {
  let out = '', i = 0;
  const n = src.length;
  const tpl = [];                                   // brace depth stack for ${ } inside templates
  let prevSig = '';                                 // last significant char, to tell a regex from a divide
  while (i < n) {
    const c = src[i], d = src[i + 1];
    if (c === '/' && d === '/') { while (i < n && src[i] !== '\n') { out += ' '; i++; } continue; }
    if (c === '/' && d === '*') {
      out += '  '; i += 2;
      while (i < n && !(src[i] === '*' && src[i + 1] === '/')) { out += src[i] === '\n' ? '\n' : ' '; i++; }
      out += '  '; i += 2; continue;
    }
    if (c === '\'' || c === '"') {
      let j = i + 1;
      while (j < n && src[j] !== c && src[j] !== '\n') { if (src[j] === '\\') j++; j++; }
      out += src.slice(i, j + 1); i = j + 1; prevSig = c; continue;
    }
    if (c === '`') {
      out += c; i++;
      for (;;) {
        if (i >= n) break;
        if (src[i] === '\\') { out += src.slice(i, i + 2); i += 2; continue; }
        if (src[i] === '`') { out += '`'; i++; break; }
        if (src[i] === '$' && src[i + 1] === '{') {
          // Copy the interpolation through, comments and all, with a nested scan.
          let depth = 1, j = i + 2;
          while (j < n && depth) {
            if (src[j] === '{') depth++;
            else if (src[j] === '}') depth--;
            else if (src[j] === '`') { const e = skipTemplate(src, j); j = e; continue; }
            else if (src[j] === '\'' || src[j] === '"') { const q = src[j]; j++; while (j < n && src[j] !== q) { if (src[j] === '\\') j++; j++; } }
            j++;
          }
          out += src.slice(i, j); i = j; continue;
        }
        out += src[i]; i++;
      }
      prevSig = '`'; continue;
    }
    if (c === '/' && /[=(,:;!&|?{}[\n]|^$/.test(prevSig || '\n')) {   // a regex literal
      let j = i + 1, inClass = false;
      while (j < n && src[j] !== '\n') {
        if (src[j] === '\\') { j += 2; continue; }
        if (src[j] === '[') inClass = true; else if (src[j] === ']') inClass = false;
        else if (src[j] === '/' && !inClass) break;
        j++;
      }
      out += src.slice(i, j + 1); i = j + 1; prevSig = '/'; continue;
    }
    out += c; if (!/\s/.test(c)) prevSig = c; i++;
  }
  return out;
}
function skipTemplate(src, i) {                     // i at the opening backtick; returns index after the closing one
  let j = i + 1;
  while (j < src.length) {
    if (src[j] === '\\') { j += 2; continue; }
    if (src[j] === '`') return j + 1;
    if (src[j] === '$' && src[j + 1] === '{') {
      let depth = 1; j += 2;
      while (j < src.length && depth) {
        if (src[j] === '{') depth++; else if (src[j] === '}') depth--;
        else if (src[j] === '`') { j = skipTemplate(src, j); continue; }
        j++;
      }
      continue;
    }
    j++;
  }
  return j;
}

/* The top-level literal pieces of the first argument of the call whose `(`
   is at `open`. Pieces inside a nested call or index — i18n.t('a.key'),
   String(x) — sit at depth > 0 and are not returned. A template contributes
   its static text with ${…} collapsed to a placeholder. */
function firstArgLiterals(src, open) {
  const pieces = [];
  let depth = 0, i = open + 1;
  while (i < src.length) {
    const c = src[i];
    if (c === '(' || c === '[' || c === '{') { depth++; i++; continue; }
    if (c === ')' || c === ']' || c === '}') { if (depth === 0) break; depth--; i++; continue; }
    if (c === ',' && depth === 0) break;
    if (c === '\'' || c === '"') {
      let j = i + 1;
      while (j < src.length && src[j] !== c) { if (src[j] === '\\') j++; j++; }
      if (depth === 0) pieces.push({ kind: 'string', text: src.slice(i + 1, j) });
      i = j + 1; continue;
    }
    if (c === '`') {
      const end = skipTemplate(src, i);
      if (depth === 0) {
        let text = '', j = i + 1;
        while (j < end - 1) {
          if (src[j] === '\\') { text += src[j + 1]; j += 2; continue; }
          if (src[j] === '$' && src[j + 1] === '{') {
            let d = 1; j += 2;
            while (j < end - 1 && d) {
              if (src[j] === '{') d++; else if (src[j] === '}') d--;
              else if (src[j] === '`') { j = skipTemplate(src, j); continue; }
              j++;
            }
            text += '\u0000'; continue;
          }
          text += src[j]; j++;
        }
        pieces.push({ kind: 'template', text });
      }
      i = end; continue;
    }
    i++;
  }
  return pieces;
}
/* English copy: a capital letter first, or two words in a row. A key
   ('cat.err.exists') is neither. Placeholders are stepped over at the front. */
function isEnglishCopy(text) {
  const t = text.replace(/^[\s\u0000]+/, '');
  if (/^[A-Z]/.test(t)) return true;
  return /[A-Za-z]{3,}[ \u0000]+[A-Za-z]{2,}/.test(t);
}
/* → [{ line, text }] for every English literal handed to toast() or Notice(). */
function englishCalls(source) {
  const src = stripComments(source);
  const found = [];
  const call = /(?:\btoast|\bNotice)\s*\(/g;
  let m;
  while ((m = call.exec(src))) {
    const open = m.index + m[0].length - 1;
    const bad = firstArgLiterals(src, open).filter(p => isEnglishCopy(p.text));
    if (bad.length) found.push({ line: src.slice(0, m.index).split('\n').length, text: bad[0].text.replace(/\u0000/g, '${…}') });
  }
  return found;
}

/* ---- the scanner proves itself on every shape it must catch, and the ones it must not ---- */
const CATCH = {
  'single-quoted': "toast('Nothing selected to import', true);",
  'double-quoted': 'toast("Nothing selected to import");',
  'template, no interpolation': 'toast(`Nothing selected`);',
  'template with interpolation': 'toast(`Imported ${n} rows`);',
  'template led by an interpolation': 'toast(`${n} rows were imported`);',
  'concatenation': "toast('Imported ' + n + ' rows');",
  'concatenation led by a variable': "toast(n + ' rows imported');",
  'ternary branch': "toast(ok ? 'Saved' : i18n.t('x.failed'));",
  'ternary, both branches': "toast(ok ? 'Saved' : 'Not saved');",
  'continuation line': "toast(`Import stopped after ${rows} ` \n + `rows`, true);",
  'return toast': "return toast('Not a number', true);",
  'new Notice, single quote': "new Notice('Budget: open the budget first.', 5000);",
  'new Notice, template': 'new Notice(`Budget: could not save (${e.message})`, 5000);',
  'lower-case English': "toast('could not save that', true);",
  'nested template': 'toast(`Saved ${n === 1 ? `one row` : `${n} rows`}`);',
};
for (const [name, code] of Object.entries(CATCH)) {
  ok(englishCalls(code).length === 1, `scanner catches: ${name}`);
}
const IGNORE = {
  'a key through i18n.t': "toast(i18n.t('cat.err.exists'), true);",
  'a key with params': "toast(i18n.t('cat.toast.deleted', { name: 'Fuel' }));",
  'a variable': 'toast(message, true);',
  'a ternary of keys': "toast(i18n.t(ok ? 'a.saved' : 'a.failed'));",
  'English only in the second argument': "toast(i18n.t('x.y'), 'Warning');",
  'English in a comment': "// toast('Nothing selected') used to say this\nfoo();",
  'English in a block comment': "/* new Notice('Budget: nope') */ foo();",
  'English inside an i18n.t params object': "toast(i18n.t('x.y', { name: 'Some Name' }));",
  'a function declaration': 'function toast(msg, isErr) { return msg; }',
  'a dotted key literal': "toast('cat.err.exists');",
};
for (const [name, code] of Object.entries(IGNORE)) {
  eq(englishCalls(code), [], `scanner ignores: ${name}`);
}
/* A template must not slip through by being a template: the whole point of
   the review's regex (`toast\(('|`)[A-Z]`) was to find these, and it missed
   `"`, concatenation and a template that starts with ${. */
ok(englishCalls('toast(`${x} could not be read`)').length === 1, 'a template that opens with ${…} is still English copy');

/* ---- the repo ---- */
const SRC = path.join(__dirname, '..', 'src');
function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { if (e.name !== 'lang') walk(p, out); }   // the language tables ARE the copy
    else if (e.name.endsWith('.js')) out.push(p);
  }
  return out;
}
const counts = {}, where = {};
for (const file of walk(SRC)) {
  const rel = path.relative(SRC, file).split(path.sep).join('/');
  const hits = englishCalls(fs.readFileSync(file, 'utf8'));
  if (hits.length) { counts[rel] = hits.length; where[rel] = hits; }
}
const show = rel => (where[rel] || []).slice(0, 5).map(h => `\n    ${rel}:${h.line}  ${JSON.stringify(h.text.slice(0, 70))}`).join('');
for (const rel of Object.keys(counts).sort()) {
  const pin = ENGLISH_BACKLOG[rel] || 0;
  ok(counts[rel] <= pin,
    `${rel} passes ${counts[rel]} English literal(s) to toast()/Notice(), ${pin ? `${pin} allowed` : 'none allowed'} — move them to i18n.t(...) keys in every language table:${show(rel)}`);
}
for (const [rel, pin] of Object.entries(ENGLISH_BACKLOG)) {
  eq(counts[rel] || 0, pin,
    `${rel} is pinned at ${pin} English toast literal(s) and now has ${counts[rel] || 0} — it was translated, so lower the pin in ENGLISH_BACKLOG (and drop the entry at 0)`);
}
console.log(`PASS no-english-toast-literals (${checks} checks; ${Object.values(ENGLISH_BACKLOG).reduce((a, b) => a + b, 0)} literals deliberately English on the ${Object.keys(ENGLISH_BACKLOG).length} backlog pages)`);
