'use strict';
/* "Returned debit order?": the question and its button, shared by Transactions
   (table and phone sheet) and the import review.

   ledger.js suspectedReturns finds the row; the reader answers. One wording and
   one dialog, so the two pages cannot describe the same act differently. The
   caller re-checks the row, asks, and files it: this module changes nothing.

   The safe answer is the one drawn as the default (`primary: 'cancel'`): the
   app has two amounts that match and a guess, the reader has the statement. */
const { el } = require('../dom');
const { confirmModal } = require('../modal');
const i18n = require('../i18n');

/* `back` is the row asked about, `debit` the one it mirrors, `amount` the money
   back, already formatted in that row's own currency. */
function askReturnedDebit(ctx, { back, debit, amount }) {
  const date = iso => (typeof ctx.dateText === 'function' ? ctx.dateText(iso) : iso);
  return confirmModal(ctx.app, {
    title: i18n.t('tx.returned.title'),
    message: i18n.t('tx.returned.msg', {
      amount, date: date(back.date), outDate: date(debit.date), cat: debit.cat, old: back.cat || i18n.t('tx.uncategorised'),
    }),
    confirmText: i18n.t('tx.returned.confirm', { cat: debit.cat }),
    cancelText: i18n.t('tx.returned.keep'),
    primary: 'cancel',
  });
}

/* `r` is the row, `i` its place on screen (the focus key, dom.js refocus). The
   visible words open the accessible name, which adds which row this is. */
function returnedChip(r, i, onclick, cls = 'caveat-chip-btn') {
  return el('button', {
    type: 'button', class: cls, 'data-focus-key': `ret:${i}`,
    'aria-label': i18n.t('tx.returned.aria', { desc: r.desc, date: r.date }), onclick,
  }, i18n.t('tx.returned.chip'));
}

/* The button on exactly the rows asked about, kept so without redrawing the
   table. An edit to one row moves the question on ANOTHER: filing the debit
   under a savings category is what makes its return worth asking about. A redraw
   would do it, and would also take the control the reader is in off the page.

   `asks()` is the Map as it stands now, `chip(r, i)` builds the button. `add` a
   row's cell as it is drawn, then `sync()` once and after every edit. */
function returnedChips(asks, chip) {
  const cells = [];
  return {
    add: (r, i, td) => { cells.push({ r, i, td, at: null }); return td; },
    sync: () => {
      const now = asks();
      for (const c of cells) {
        if (now.has(c.r) && !c.at) c.td.append(c.at = el('div', {}, chip(c.r, c.i)));
        else if (!now.has(c.r) && c.at) { c.at.remove(); c.at = null; }
      }
    },
  };
}

module.exports = { askReturnedDebit, returnedChip, returnedChips };
