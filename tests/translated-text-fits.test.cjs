'use strict';
/* Three places where a page fitted in English and not once translated, found on screenshots
   of PR 197 (375px phone and 1280px desktop):

     1. Food's Items cards: `1fr` columns grow to their longest word, so German, Afrikaans,
        isiXhosa and isiZulu pushed the third column off the right edge.
     2. The Add receipt dialog's footer: "Beispiele können nicht gespeichert werden" pushed
        the Back button off the left edge.
     3. Services' group subtotal sat alone in the narrow remove-button column, so a longer
        "a month" made the whole desktop table scroll sideways.

     node tests/translated-text-fits.test.cjs */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { readRules } = require('./helpers/css-sources.cjs');

let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };

const rules = readRules();
const value = (selector, prop) => {
  const r = [...rules].reverse().find(x => x.selectors.includes(selector) && x.decls.some(d => d.prop === prop));
  return r && r.decls.find(d => d.prop === prop).value;
};

ok(value('.budget-app-root .food-items-table tbody tr', 'grid-template-columns') === 'repeat(3, minmax(0, 1fr))',
  'a Food card\'s three columns share the width whatever their words are');
ok(value('.modal.bv-receipt-modal .setting-item-control', 'flex-wrap') === 'wrap',
  'the Add receipt footer wraps rather than pushing a button off the dialog');

const services = fs.readFileSync(path.join(__dirname, '..', 'src', 'views', 'services.js'), 'utf8');
const bar = /class: 'type-row'[\s\S]*?subtotalText\(groups\[cat\]\)\)+;/.exec(services);
ok(bar, 'the Services group bar is still built in one place');
const spans = [...bar[0].matchAll(/colspan: '(\d)'/g)].map(m => Number(m[1]));
ok(spans.length === 2 && spans[0] + spans[1] === 7 && spans[1] >= 4,
  'the subtotal spans enough of the seven columns that it does not widen the table');

/* isiZulu and isiXhosa still scrolled 120px and 39px sideways: the column headings and the
   "last charged" chip (a .badge-chip button) were held to one line. */
ok(value('.budget-app-root #svcTable th', 'white-space') === 'normal', 'Services column headings may wrap');
ok(value('.budget-app-root #svcTable td .badge-chip', 'white-space') === 'normal', 'and so may a long chip in a service cell');

/* The wider Cycle and Next billing columns let a short date chip ("2027-07-04") sit beside
   the date field while the longer "due …" chips stayed under theirs. Desktop only: the
   phone cards already stack them. */
const chip = rules.find(r => r.selectors.includes('body:not(.is-phone) .budget-app-root #svcTable .svc-next-hint'));
ok(chip && chip.context.join(' ') === '@media (min-width: 601px)', 'a desktop rule places the Services date chip');
const decl = prop => (chip.decls.find(d => d.prop === prop) || {}).value;
ok(decl('display') === 'flex' && decl('width') === 'fit-content',
  'every date chip starts its own line under the date field, and stays chip-sized');

console.log(`PASS translated-text-fits (${checks} checks)`);
