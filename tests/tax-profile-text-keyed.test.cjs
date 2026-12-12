'use strict';
/* The Tax page says what a country profile (src/locale.js) writes — its intro, its
   deadline and taxpayer-type labels, its season messages, its safety note — in the
   reader's language. locale.js is pure and writes English, and its sentences are pinned
   by its own tests, so views/tax.js looks each one up by the sentence itself
   (src/tax-text.js, `L` in the view) and prints it as written when there is no entry.

   That fallback is the thing this file closes: a profile that gains a sentence with no
   entry would reach every reader in English with the suite green. So, for EVERY profile
   and every state the page can be in:

     1. each sentence the page prints from the profile has an entry in tax-text.js
        (the authority's own name — SARS, IRS, HMRC — is a name, not a sentence);
     2. each entry names a key that exists in lang/en.js and in all eleven other tables;
     3. no entry is dead: every key in tax-text.js is a sentence some profile still writes;
     4. each translated sentence keeps every number the English sentence carries — a rate, a
        threshold, a date or a form number is never changed by a translation (a language
        may add a numeral of its own, such as the month a name stands for).

     node tests/tax-profile-text-keyed.test.cjs */
const assert = require('assert');
const { PROFILES, COUNTRY_ORDER } = require('../src/locale');
const TAX_TEXT = require('../src/tax-text');
const i18n = require('../src/i18n');

let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const eq = (a, b, m) => { assert.deepStrictEqual(a, b, m); checks++; };

const written = new Map();   // sentence -> where
const note = (where, s) => { if (typeof s === 'string' && s.trim() && !written.has(s)) written.set(s, where); };
const states = [];
for (const a of ['assessed', 'submit-requested', 'auto-assessed', 'unknown', 'something-typed-by-hand']) {
  for (const p of ['provisional', 'standard', 'unknown']) states.push({ assessment: a, taxpayer_type: p, figures: [], steps: [], docs: [] });
}
for (const code of COUNTRY_ORDER) {
  const p = PROFILES[code];
  for (const f of ['label', 'taxIntro', 'yearHint', 'figureCodeLabel', 'safetyNote']) note(`${code}.${f}`, p[f]);
  (p.deadlineLabels || []).forEach((s, i) => note(`${code}.deadlineLabels[${i}]`, s));
  (p.taxpayerTypes || []).forEach(([v, l]) => note(`${code}.taxpayerTypes.${v}`, l));
  (p.assessments || []).forEach(([v, l]) => note(`${code}.assessments.${v}`, l));
  for (const t of states) for (const m of p.seasonMsgs(t)) note(`${code}.seasonMsgs`, m);
}

const unkeyed = [...written].filter(([s]) => !Object.prototype.hasOwnProperty.call(TAX_TEXT, s)).map(([s, w]) => `${w}: ${s.slice(0, 70)}`);
eq(unkeyed, [], 'every sentence a profile writes onto the Tax page has an entry in src/tax-text.js');

const en = require('../src/lang/en.js');
const tables = i18n.LANGUAGE_ORDER.map(l => [l, require('../src/lang/' + l + '.js')]);
for (const [sentence, key] of Object.entries(TAX_TEXT)) {
  ok(written.has(sentence), `tax-text.js has a dead entry (no profile writes it): ${sentence.slice(0, 60)}`);
  for (const [lang, table] of tables) ok(typeof table[key] === 'string' && table[key].trim(), `${key} is present in ${lang}`);
  const digits = s => (s.match(/\d+(?:[ ,.]\d+)*/g) || []).map(d => d.replace(/[ ,.]/g, '')).sort();
  for (const [lang, table] of tables) {
    if (lang === 'xh' || lang === 'zu') continue;   // carry the English until a native reviewer reaches them
    const have = digits(table[key]);
    eq(digits(en[key]).filter(d => !have.includes(d)), [], `${lang} ${key} keeps every figure and date the English sentence has`);
  }
}
/* The South African figure checks carry their own rates in the sentence (40% penalty, 40%
   inclusion rate, 65 for the interest exemption, the sars.gov.za address); the amounts come in as
   parameters. A translation keeps each of those words-and-numbers as written. */
for (const key of Object.keys(en).filter(k => k.startsWith('tax.chk.'))) {
  const num = v => (JSON.stringify(v).match(/\d+/g) || []);
  for (const [lang, table] of tables) {
    if (lang === 'xh' || lang === 'zu') continue;
    const have = num(table[key]);
    eq([...new Set(num(en[key]))].filter(d => !have.includes(d)), [], `${lang} ${key} keeps the rates and ages the English sentence names`);
  }
}
console.log(`PASS tax-profile-text-keyed (${written.size} sentences over ${COUNTRY_ORDER.length} profiles, ${checks} checks)`);
