'use strict';
/* A field dialog's title is never cut off on a phone (screens check of PR 197,
   12 Dec 2026).

   Obsidian's phone stylesheet holds every modal title to one line:
   `.is-phone .modal-title { white-space: nowrap; overflow: hidden;
   text-overflow: ellipsis; max-width: 70vw }`. A title that carries a name —
   "Repayment from {person}" on Owed money — lost the name's end to "…" in
   every language, English included, at 375px. The person is the one thing on
   that dialog that says whose money is being recorded.

   Pinned:
     1. askFields' dialog marks itself (bv-field-modal) — the real FieldModal,
        through the shared modal stub;
     2. a phone rule on that class lets the title wrap: white-space normal, no
        ellipsis, a long unbroken name breaks rather than spilling. Obsidian's
        own centring and 70vw stay, so a title that fits looks as it did.

     node tests/field-dialog-title-wraps.test.cjs */
const assert = require('assert');
const { stubModalObsidian } = require('./helpers/modal-stub.cjs');
const { readRules } = require('./helpers/css-sources.cjs');

let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };

const { Modal } = stubModalObsidian();
const { askFields } = require('../src/modal');

askFields({}, 'Repayment from Alexandra van der Westhuizen-Mokoena', [{ key: 'amount', label: 'Amount', type: 'number' }]);
const dlg = Modal.last;
ok(dlg && dlg.modalEl.hasClass('bv-field-modal'), 'askFields\' dialog carries bv-field-modal on its modalEl');
ok(dlg.titleEl.textContent.includes('Westhuizen-Mokoena'), 'the whole title is written — the cut is CSS, not text');

const SEL = '.is-phone .modal.bv-field-modal .modal-title';
const rules = readRules();
const decl = prop => {
  for (const r of [...rules].reverse()) {
    if (!r.selectors.includes(SEL)) continue;
    const d = r.decls.find(x => x.prop === prop);
    if (d) return d.value;
  }
  return null;
};
ok(decl('white-space') === 'normal', `${SEL}: the title may wrap (Obsidian's phone rule says nowrap)`);
ok(decl('text-overflow') === 'clip', `${SEL}: no ellipsis`);
ok(decl('overflow-wrap') === 'break-word', `${SEL}: a long unbroken name breaks rather than spilling past the dialog`);
ok(decl('max-width') === null && decl('text-align') === null && decl('font-size') === null,
  `${SEL}: Obsidian's width, centring and size are left as they are`);

console.log(`PASS field-dialog-title-wraps (${checks} checks)`);
