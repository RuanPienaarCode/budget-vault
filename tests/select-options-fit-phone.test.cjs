'use strict';
/* A closed dropdown shows its whole selected value at 375px (screens check of
   PR 197, 12 Dec 2026).

   A closed native <select> cannot wrap — not in Chromium, not in iOS WebKit —
   so a translated option longer than its box is simply cut. Measured in the
   preview at 375px, in the select's own font:
     - the New note dialog's "About" box (271px for text): "General — not
       about one thing" was cut in de, fr and zu (zu by 94px), and the Notes
       page filter (339px) cut zu's too;
     - a Services row's billing-cycle box (153px): "every two weeks" was cut in
       xh, fr and zu.
   English fits everywhere and does not change.

   Where the long form fits — the Notes page filter in every language but zu,
   the Add service dialog's cycle box (271px) in all of them — it stays. The
   boxes that are too narrow read their own keys:
     notes.about.generalShort   the New/Edit note dialog
     svc.cycleShort.<cycle>     a Services table row
   whose English is the same words as the long keys.

   The bound is a width count, not pixels (bare node has no fonts): a Latin
   letter counts 1, a combining mark 0, a CJK character 2. The limits sit just
   above the widest string that was measured to fit and below the narrowest
   that was measured cut, so a later, longer translation fails here.

     node tests/select-options-fit-phone.test.cjs */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const i18n = require('../src/i18n.js');

let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const eq = (a, b, m) => { assert.deepStrictEqual(a, b, m); checks++; };

const width = s => [...String(s)].reduce((n, ch) =>
  n + (/\p{M}/u.test(ch) ? 0 : /[⺀-鿿豈-﫿＀-￯]/.test(ch) ? 2 : 1), 0);

const CYCLES = ['weekly', 'fortnightly', 'monthly', 'annual'];
/* 153px less the native arrow's ~20: "tous les 15 jours" (17) fits; "qho
   ngeeveki ezi-2" (18) was measured 5px over. */
const CYCLE_MAX = 17;
/* Fits at 271px: "Algemeen — nie oor een ding nie" (31), and the hi and xh
   long forms (both measured uncut). Cut: fr's 41. */
const DIALOG_MAX = 36;
/* Fits at 339px: de's 43. Cut: zu's 47. */
const FILTER_MAX = 44;

i18n.setLanguage('en');
const en = k => i18n.t(k);
eq(en('notes.about.generalShort'), en('notes.about.general'), 'English: the dialog\'s "General" reads the same words as before');
for (const c of CYCLES) eq(en('svc.cycleShort.' + c), en('svc.cycle.' + c), `English: the row's "${c}" reads the same words as before`);

for (const lang of i18n.LANGUAGE_ORDER) {
  i18n.setLanguage(lang);
  const s = i18n.t('notes.about.generalShort');
  ok(width(s) <= DIALOG_MAX, `${lang}: the New note dialog's "About" box holds "${s}" (${width(s)} > ${DIALOG_MAX})`);
  const f = i18n.t('notes.about.general');
  ok(width(f) <= FILTER_MAX, `${lang}: the Notes filter holds "${f}" (${width(f)} > ${FILTER_MAX})`);
  for (const c of CYCLES) {
    const v = i18n.t('svc.cycleShort.' + c);
    ok(width(v) <= CYCLE_MAX, `${lang}: a Services row's cycle box holds "${v}" (${width(v)} > ${CYCLE_MAX})`);
  }
}
i18n.setLanguage('en');

/* The wiring: each box reads the key sized for it. */
const notes = fs.readFileSync(path.join(__dirname, '..', 'src', 'views', 'notes.js'), 'utf8');
ok(/notes\.about\.generalShort/.test(notes), 'notes.js: the dialog\'s list uses notes.about.generalShort');
ok(/notes\.about\.general'/.test(notes), 'notes.js: the page filter keeps notes.about.general');
const svc = fs.readFileSync(path.join(__dirname, '..', 'src', 'views', 'services.js'), 'utf8');
ok(/el\('option'[^\n]*svc\.cycleShort\./.test(svc), 'services.js: a table row\'s cycle options read svc.cycleShort.*');
ok(/i18n\.t\('svc\.cycle\.' \+ c\); return \{ value: c, label/.test(svc), 'services.js: the Add service dialog keeps svc.cycle.*');

/* Food's category box on a phone: two of the card's three columns, the
   third holding only the "on the list" checkbox at its right edge. Measured
   with the native arrow counted, af ("Versnaperinge en sjokolade"), xh and zu
   ("Imikhiqizo yobisi namaqanda") were 11-25px over; English fits. In those
   three languages the box runs on across the empty part of the third column,
   clear of the checkbox, which stays where it was. No word changes, and no
   other language moves. */
const { readRules } = require('./helpers/css-sources.cjs');
const rules = readRules();
const PHONE = '@media (max-width: 640px)';   // the Food card fold's own width
const at = (sel, prop) => { for (const r of [...rules].reverse()) { if (!r.selectors.includes(sel)) continue; const d = r.decls.find(x => x.prop === prop); if (d) return { v: d.value, ctx: r.context.join(' ') }; } return null; };
for (const lang of ['af', 'xh', 'zu']) {
  const root = `body.is-phone .budget-app-root[lang="${lang}"] .food-items-table tbody `;
  const cat = at(root + 'td:nth-child(2)', 'grid-column');
  ok(cat && cat.v === '1 / -1' && cat.ctx === PHONE, `${lang}: Food's category cell spans the card on a phone`);
  ok((at(root + 'td:nth-child(2)', 'grid-row') || {}).v === '2', `${lang}: on the row the checkbox shares`);
  ok(parseFloat((at(root + 'td:nth-child(2)', 'padding-right') || {}).v) >= 56, `${lang}: and stops clear of the checkbox`);
  ok((at(root + 'td.food-chk', 'grid-row') || {}).v === '2' && (at(root + 'td.food-chk', 'justify-self') || {}).v === 'end',
    `${lang}: the checkbox keeps its place at the right of that row`);
}
const others = rules.filter(r => r.selectors.some(s => /\[lang=/.test(s) && /food-items-table/.test(s)))
  .flatMap(r => r.selectors).filter(s => !/\[lang="(af|xh|zu)"\]/.test(s));
ok(others.length === 0, `no other language's Food card moves (${others.join(', ')})`);

console.log(`PASS select-options-fit-phone (${checks} checks)`);
