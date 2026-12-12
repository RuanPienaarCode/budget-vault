'use strict';
/* How a food category is NAMED on screen — never how it is stored.

   The eleven categories the app files a till slip's lines under (receipt-file.js
   FOOD_CATEGORIES) are written into the reader's own Receipts/ and Food Items.md
   as English words, and every comparison on the page — the filter, the By
   category rows, the re-filing select — is made on that stored word. So the
   translation is applied at the last moment, to the text of the thing printed,
   and a category the household made up ("Baby") has no key and prints as typed.

   Pure on purpose: it answers WHICH key (the part after `food.cat.`), and the caller asks i18n for the words,
   so this module stays out of the host-side set (tests/pure-types.test.cjs). */

const KEYS = {
  'Meat & fish': 'meat',
  'Dairy & eggs': 'dairy',
  Cheese: 'cheese',
  'Fruit & veg': 'produce',
  Bakery: 'bakery',
  Pantry: 'pantry',
  'Snacks & chocolate': 'snacks',
  Drinks: 'drinks',
  'Wine & alcohol': 'wine',
  Household: 'household',
  Other: 'other',
};

/* Own-property test, not `KEYS[name]`: a category called "constructor" or
   "__proto__" is a word a household can type. */
/* `null` for a name with no key. */
const foodCategoryKey = name => (Object.prototype.hasOwnProperty.call(KEYS, name) ? KEYS[name] : null);

module.exports = { foodCategoryKey };
