'use strict';
/* The dock's labels fit at 375px in isiXhosa and isiZulu (screens check of
   PR 197, 12 Dec 2026).

   On a phone the dock shares its width out by label width (styles.css, "Phone:
   the dock spans the width"), and a label that still does not fit ends in
   "…". Measured in the preview at 375px: isiXhosa was about 10px over across
   the five slots ("Iintengiselwano" cut), isiZulu about 50px ("Imisebenzi ye…",
   "Isabelo…", "Ama-akhaw…"). Every other language fits.

   The fix is scoped to those two through the `lang` the plugin already stamps
   on its root (i18n.followLanguage), so every other language — English
   included — renders exactly as before:
     - xh: the 2px side padding each slot keeps goes, which is the 10px;
     - zu: labels wrap at the space or hyphen onto two tight lines
       ("Imisebenzi / yemali", "Ama- / akhawunti"), and the dock grows just
       enough to hold two lines.
   Both at the 12px phone type floor (tests/phone-375.test.cjs), not below.
   Phone width only: the desktop dock's slots are 76px minimum and fit.

     node tests/dock-labels-fit-xh-zu.test.cjs */
const assert = require('assert');
const { readRules } = require('./helpers/css-sources.cjs');

let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };

const rules = readRules();
const PHONE = '@media (max-width: 600px)';
const find = sel => rules.filter(r => r.selectors.includes(sel));
const decl = (sel, prop) => {
  for (const r of find(sel).reverse()) {
    const d = r.decls.find(x => x.prop === prop);
    if (d) return { value: d.value, context: r.context.join(' ') };
  }
  return null;
};

const xh = 'body.is-phone .budget-app-root[lang="xh"] .dock-btn';
ok((decl(xh, 'padding-left') || {}).value === '0' && (decl(xh, 'padding-right') || {}).value === '0',
  'xh: the dock slots give up their side padding on a phone');
ok((decl(xh, 'padding-left') || {}).context === PHONE, 'xh: only at phone width');
for (const lang of ['xh', 'zu']) {
  const small = rules.filter(r => r.selectors.some(s => s.includes(`[lang="${lang}"]`) && /dock/.test(s)))
    .filter(r => r.decls.some(d => d.prop === 'font-size'));
  ok(small.length === 0, `${lang}: the dock label type is not shrunk below the phone floor`);
}

const zu = 'body.is-phone .budget-app-root[lang="zu"] .dock-btn .dock-l';
ok((decl(zu, 'white-space') || {}).value === 'normal', 'zu: a dock label may wrap onto a second line');
const lh = decl(zu, 'line-height');
ok(lh && Number(lh.value) <= 1.1, 'zu: on tight lines, so two lines fit under the icon');
ok((decl(zu, 'width') || {}).value === 'min-content', 'zu: each label only as wide as its longest word, so the slot can narrow');
ok((decl(zu, 'width') || {}).context === PHONE, 'zu: only at phone width');

/* Nothing outside xh and zu: no unscoped dock-label rule changed with this. */
const base = decl('.budget-app-root .dock-btn .dock-l', 'white-space');
ok(base && base.value === 'nowrap', 'every other language keeps its one-line dock label');
const other = rules.filter(r => r.selectors.some(s => /\[lang=/.test(s) && /dock/.test(s)))
  .flatMap(r => r.selectors).filter(s => !/\[lang="(xh|zu)"\]/.test(s));
ok(other.length === 0, `no other language is singled out in the dock (${other.join(', ')})`);

console.log(`PASS dock-labels-fit-xh-zu (${checks} checks)`);
