'use strict';
/* A third synthetic household: household2.cjs plus the three things a real one
   had and neither committed household did, which is why the release gate stayed
   green over two faults in the checker itself (22 December 2026):

     - CENTS in the everyday account's balance. The Budget page's Money left
       card prints whole rand by rule (money-left.js printedMoneyLeft), and
       both other households hold round balances, so nothing committed could
       tell "the figure" from "the figure as the card prints it".
     - An account of `type: other` (a loyalty wallet), which the Accounts page
       lists under a heading of its own. Out of the budget, like most of them.
     - A heading whose accounts total NOTHING: an investment account opened and
       not yet funded. The page draws the heading, reading R 0,00.

   Everything else is household2's, imported and not copied, as household-fx.cjs
   does with the first one. Every name and amount is made up. */
const { SEED: BASE, B, TODAY, PERIOD } = require('./household2.cjs');

const SEED = {
  ...BASE,

  [`${B}/Accounts/Cheque.md`]:
    '---\ntype: checking\ntx_label: "Cheque"\nowner: Alex\nbalance: 20000.63\nbalance_updated: 2026-11-23\n---\n',

  [`${B}/Accounts/Loyalty points.md`]:
    '---\ntype: other\ntx_label: "Loyalty points"\nowner: Alex\nbudget: false\nbalance: 310.40\nbalance_updated: 2026-11-23\n---\n',

  [`${B}/Accounts/New unit trust.md`]:
    '---\ntype: investment\ntx_label: "New unit trust"\nowner: Sam\nbalance: 0.00\nbalance_updated: 2026-11-23\n---\n',
};

module.exports = { SEED, B, TODAY, PERIOD };
