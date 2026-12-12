'use strict';
/* The eleven food categories are STORED as English words (Receipts/ and
   Food Items.md carry them, and the filter, the By category rows and the
   re-filing select compare them), and PRINTED in the reader's language.

   So: every stored default has a key, the key is in every table, a word the
   household made up passes through as typed, and a name that is also a
   property of Object ("constructor") is not mistaken for a default.

     node tests/food-category-names.test.cjs */
const assert = require('assert');
const { FOOD_CATEGORIES } = require('../src/receipt-file');
const { foodCategoryKey } = require('../src/food-category-key');
const i18n = require('../src/i18n');

let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const eq = (a, b, m) => { assert.deepStrictEqual(a, b, m); checks++; };

for (const name of FOOD_CATEGORIES) {
  const k = foodCategoryKey(name);
  ok(k, `"${name}" has a key`);
  for (const lang of i18n.LANGUAGE_ORDER) {
    ok(typeof require('../src/lang/' + lang)['food.cat.' + k] === 'string', `food.cat.${k} exists in ${lang}`);
  }
}
eq(new Set(FOOD_CATEGORIES.map(foodCategoryKey)).size, FOOD_CATEGORIES.length, 'no two defaults share a key');
eq(foodCategoryKey('Baby'), null, 'a household’s own category has no key and prints as typed');
eq(foodCategoryKey('constructor'), null, 'an Object property is not a default');
eq(foodCategoryKey('__proto__'), null, 'nor is __proto__');
i18n.setLanguage('de');
eq(i18n.t('food.cat.produce'), 'Obst & Gemüse', 'German reads the category in German');
i18n.setLanguage('en');
console.log(`PASS food-category-names (${checks} checks)`);
