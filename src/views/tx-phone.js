'use strict';
/* The phone Transactions layout: a day ledger with a bottom-sheet editor.

   Drawn INSTEAD of the table when the page is on a phone (transactions.js
   syncPhone — the same two tests the stacked-card CSS is gated on). It owns the
   DOM of the phone layout and nothing else: every edit it offers is a builder
   handed in by transactions.js (`kit`), the very functions the table's cells are
   made of, so a category, a note, the Excluded tick, split, copy and delete go
   through the same row state, the same unsaved-edit tracking and the same Save
   they always did. Nothing here writes a file or decides a figure; the day net is
   src/tx-ledger.js, which reads the ledger seam.

   What is on the page
     - the LEDGER: rows grouped under sticky day headers (date left, the day's
       net right), each row two lines — the merchant and the amount, then the
       category's colour dot, "category · account", a tag where the row is
       Excluded / otherwise out of the day's net / a split parent / a possible
       returned debit order / unreadable, and a note icon. There is no
       initial chip before the merchant.
     - the ROW SHEET, opened by tapping a row: every control the table's row has.
     - the FILTER SHEET, opened by the filter button in the top bar: the account,
       category, subcategory and whole-history controls, the row count, Export,
       and the actions that sat on the card's sideways rail.

   The top bar itself is the page's own controls, restyled (transactions.css,
   "THE PHONE LEDGER"): #txSearch and #txAdd stay where they are and keep their
   ids and handlers; the filter button is the one new element.

   THE FILTER SHEET MOVES THE REAL CONTROLS. #txAccount, #txCategory and the rest
   are read by id all over this page (filteredRows) and wired by the controller;
   a second copy in the sheet would be a second thing to keep in step, and the
   first thing a filter change forgot to update. So while the sheet is open the
   existing elements are moved into it and, when it closes, put back exactly where
   they were — nothing is cloned and no handler is re-attached. */

const { el, icoEl } = require('../dom');
const i18n = require('../i18n');
const { openBottomSheet, makeLabelId } = require('../bottom-sheet');
const { ledgerDays } = require('../tx-ledger');
const { isRealIsoDate, isoDayNumber } = require('../dates');
const { subcategoryOf } = require('../subcategories');
const { splitRole, SPLIT_PARENT } = require('../tx-role');

/* Written out as literal calls so the key scan sees every one (a built key is
   invisible to it, and to tests/i18n-plural-count-guard.test.cjs). Sunday first:
   the index is Date#getUTCDay's. */
const weekdayName = n => [
  i18n.t('tx.ledger.wd0'), i18n.t('tx.ledger.wd1'), i18n.t('tx.ledger.wd2'), i18n.t('tx.ledger.wd3'),
  i18n.t('tx.ledger.wd4'), i18n.t('tx.ledger.wd5'), i18n.t('tx.ledger.wd6'),
][n];

module.exports = function createTxPhone(ctx, kit) {
  const { S, $, root } = ctx;
  let open = null;        // the sheet on screen: { close }
  let subField = null;    // the filter sheet's wrapper for #txSubcategory, while that sheet is open

  /* ----------------------------- the day header ----------------------------- */

  /* "Thu, Nov 26": the weekday (a day number is Thursday-anchored: 1970-01-01),
     then the app's own prose date (ctx.dateText — "Nov 26", with the year added
     only when it is not this one, which whole-history needs). A cell that is not
     a real date is printed as it is, as everywhere else. */
  function dayHeading(iso) {
    if (!isRealIsoDate(iso)) return iso;
    const wd = (((isoDayNumber(iso) + 4) % 7) + 7) % 7;
    const date = typeof ctx.dateText === 'function' ? ctx.dateText(iso) : iso;
    return i18n.t('tx.ledger.dayHead', { weekday: weekdayName(wd), date });
  }

  /* "Net −R 3 054,02", then any other currency in its own symbol, then how many
     amounts could not be read. Empty when the day counted nothing at all. */
  function netText(day) {
    const parts = [];
    if (day.net !== null) parts.push(i18n.t('tx.ledger.net', { amount: kit.rowFlow(day.net, null) }));
    for (const g of day.foreign) parts.push(kit.rowFlow(g.amount, { label: g.label }));
    if (day.unreadable) parts.push(i18n.t('tx.ledger.unread', { count: day.unreadable }));
    return parts.join(' · ');
  }

  /* ------------------------------ the amount -------------------------------- */

  /* Sign, then the figure, from the one reading the table cell uses
     (transactions.js amountParts). An unreadable amount prints the text that is
     in the file, never "R 0,00". */
  /* The figure, with a one-character currency symbol drawn small and muted like
     the table's. The table does it with ::first-letter, which needs a block box;
     an inline-block figure made every row taller than its two lines, so the
     figure is plain inline text and the symbol is its own span, split here from
     the first code point (the figure always starts with its symbol). */
  function figureNode(p) {
    const chars = Array.from(p.figure);
    if (p.oneChar && chars.length > 1) {
      return el('span', { class: 'txm-fig' }, el('span', { class: 'txm-cur' }, chars[0]), chars.slice(1).join(''));
    }
    return el('span', { class: 'txm-fig' }, p.figure);
  }
  function amountNode(item, extra) {
    const p = kit.amountParts(item);
    if (p.unreadable) return el('span', { class: `txm-amt is-unread${extra ? ' ' + extra : ''}` }, p.raw);
    return el('span', { class: `txm-amt${p.credit ? ' is-credit' : ''}${p.oneChar ? ' st-cur1' : ''}${extra ? ' ' + extra : ''}` },
      p.sign ? el('span', { class: 'txm-sg' }, p.sign) : '',
      figureNode(p));
  }

  /* --------------------------------- a row ---------------------------------- */

  /* Every state the table's card draws, carried over:
       - the credit's green (is-credit) and the muted symbol (st-cur1);
       - a foreign-currency row, in its account's own symbol (amountParts);
       - an unreadable amount: the file's own text, with a tag that says so;
       - a split parent: its chip's facts as a tag, warning when its parts do not
         add up, it counts twice, or its parts cannot be found;
       - the subcategory, after the category;
       - the Excluded tick, which the card showed only as a ticked box and the
         ledger also marks (a tag, and a muted amount);
       - `leftOut` (D2, December 2026 audit): a row the day's net leaves out for
         any other reason (an account outside the budget, a transfer, money paid
         from a fund) is marked the same way, in the words the Accounts page
         uses. It read as an ordinary row under a net that did not add up to it;
     and the ledger's own: the colour dot, the note icon, and `is-edited`, the 3px
     edge on a row whose edit is waiting for Save. */
  function renderRow(item, i, env, leftOut) {
    const r = item._row;
    const parent = splitRole(r.split) === SPLIT_PARENT;
    const p = kit.amountParts(item);
    const sub = subcategoryOf(r);
    const catText = (r.cat || i18n.t('tx.uncategorised')) + (sub ? ` › ${sub}` : '');
    const tags = [];
    if (parent) {
      const chip = kit.splitChipInfo(item);
      tags.push(el('span', { class: `txm-tag${chip.warn ? ' is-warn' : ''}`, title: chip.label }, i18n.t('tx.ledger.splitTag')));
    } else if (r.excluded) {
      tags.push(el('span', { class: 'txm-tag', title: i18n.t('tx.title.excl') }, i18n.t('tx.ledger.exclTag')));
    } else if (leftOut) {
      tags.push(el('span', { class: 'txm-tag' }, i18n.t('tx.ledger.outTag')));
    }
    if (env.suspects.has(r)) tags.push(el('span', { class: 'txm-tag' }, i18n.t('tx.ledger.returnedTag')));
    if (p.unreadable) tags.push(el('span', { class: 'txm-tag is-warn' }, i18n.t('tx.amount.unreadable')));
    const dot = env.catDots.get(r.cat);
    const edited = kit.isEdited(r);
    const line2 = el('span', { class: 'txm-l2' },
      dot ? el('span', { class: 'txm-dot', 'aria-hidden': 'true', style: `--cat-dot:${dot}` }) : '',
      el('span', { class: 'txm-t' }, `${catText} · ${item.label}`),
      ...tags,
      r.note ? el('span', { class: 'txm-note', role: 'img', 'aria-label': i18n.t('tx.ledger.hasNote') }, icoEl(['sticky-note', 'file-text'])) : '');
    const row = el('button', {
      type: 'button',
      class: `txm-row${(r.excluded || leftOut) && !parent ? ' is-excl' : ''}${parent ? ' is-parent' : ''}${edited ? ' is-edited' : ''}`,
      'data-focus-key': `row:${i}`,
      'aria-haspopup': 'dialog',
    },
      el('span', { class: 'txm-mid' },
        el('span', { class: 'txm-l1' }, el('span', { class: 'txm-m' }, r.desc), amountNode(item)),
        line2),
      edited ? el('span', { class: 'sr-only' }, i18n.t('tx.ledger.unsaved')) : '');
    row.addEventListener('click', () => openRowSheet(item, i, env));
    return row;
  }

  /* -------------------------------- the list -------------------------------- */

  /* `list` is the window on screen, `filtered` every row the filters select,
     `total` its length. Days are built over the filtered rows from the top as far
     as the window reaches, then only the rows inside the window are drawn: the
     last day on screen may have more rows below the "Show more" line, and its net
     is the day's, not the net of the part that has been revealed. */
  function render({ list, filtered, total, env, more }) {
    const host = $('#txLedger');
    if (!host) return;
    host.empty();
    syncFilterButton();
    /* The subcategory filter appears and goes with the book (a name on a category
       or a row); a filter sheet open while that changes follows the select. */
    const subSel = $('#txSubcategory');
    if (subField && subSel && subSel.classList) subField.classList.toggle('hidden', subSel.classList.contains('hidden'));
    if (!list.length) {
      host.append(el('div', { class: 'txm-empty' }, i18n.t('tx.none')));
      return;
    }
    const lastDate = list[list.length - 1].date;
    const span = [];
    for (const it of filtered) { if (it.date < lastDate) break; span.push(it); }
    const days = ledgerDays(span, ctx.ledgerEnv());
    const onScreen = new Set(list);
    const at = new Map(list.map((it, i) => [it, i]));
    for (const day of days) {
      const rows = day.items.filter(it => onScreen.has(it));
      if (!rows.length) continue;
      const net = netText(day);
      host.append(el('div', { class: 'txm-day' },
        el('div', { class: 'txm-dayh', role: 'heading', 'aria-level': '3' },
          el('span', { class: 'txm-dayh-d' }, dayHeading(day.date)),
          net ? el('span', { class: 'txm-dayh-n' }, net) : ''),
        ...rows.map(it => renderRow(it, at.get(it), env, day.leftOut.has(it)))));
    }
    if (more) host.append(more);
  }

  /* ------------------------------- the row sheet ----------------------------- */

  function field(label, ...kids) {
    return el('div', { class: 'txm-fld' }, el('span', { class: 'txm-lbl' }, label), ...kids);
  }

  function openRowSheet(item, i, env) {
    closeAll();
    const r = item._row;
    const labelId = makeLabelId();
    /* The sheet edits one row, so an edit redraws the list behind it (the day
       net and the row's own line move) and leaves the sheet alone. */
    const mark = () => { kit.touch(item); kit.rerender(); };
    const header = el('div', { class: 'txm-who' },
      el('span', { class: 'txm-who-t' },
        el('b', { id: labelId, class: 'txm-who-m' }, r.desc),
        el('small', {}, `${typeof ctx.dateText === 'function' ? ctx.dateText(r.date) : r.date} · ${item.label}`)),
      amountNode(item, 'txm-who-amt'));
    const p = kit.amountParts(item);
    const unreadableWhy = p.unreadable
      ? el('div', { class: 'txm-fld' }, kit.unreadableWhy(item))
      : null;

    /* The category: a real <select> here (categories.js lazyCatSelect), not the
       table's deferred button — there is one row in the sheet, so the 100-select
       cost the table defers does not exist, and a native picker is one tap, not
       two. The change handler is the table's, whole. */
    const cat = kit.categoryControl(item, env, mark, kit.lazyCatSelect);
    const catField = field(i18n.t('tx.field.category'), cat.select);
    const subHost = el('div', { class: 'txm-sub', 'data-label': i18n.t('tx.field.subcategory') });
    cat.drawSub(subHost);

    const note = field(i18n.t('tx.field.note'), kit.noteInput(item, mark));

    const excl = kit.excludedCell(item, mark, i);
    const exclField = el('div', { class: 'txm-fld txm-excl' },
      el('span', { class: 'txm-lbl' }, splitRole(r.split) === SPLIT_PARENT ? i18n.t('tx.ledger.splitTag') : i18n.t('tx.col.excl')), excl);

    /* The three actions close the sheet first — the dialog each opens must not
       sit on top of a sheet that is about to describe a different row — and
       leave focus for the page to restore (the rebuilt row, by its key). */
    const before = () => { if (open) open.close({ restoreFocus: false }); };
    const acts = el('div', { class: 'txm-acts3' },
      ...[kit.splitButton(item, i, { cls: 'txm-ab', text: i18n.t('tx.ledger.split'), before }),
        kit.copyButton(item, i, { cls: 'txm-ab', text: i18n.t('tx.ledger.copy'), before }),
        kit.deleteButton(item, i, { cls: 'txm-ab is-del', text: i18n.t('tx.ledger.delete'), before })].filter(Boolean));
    /* The question on a possible returned debit order opens a dialog too. */
    const asked = env.suspects.has(r)
      ? el('div', { class: 'txm-acts3' }, kit.returnedButton(item, i, { cls: 'txm-ab', before })) : null;
    /* A split parent's chip opens a confirmation (re-exclude, or un-split). */
    if (excl && excl.tagName === 'BUTTON') excl.addEventListener('click', before);

    const ledgerEl = $('#txLedger');
    const handle = openBottomSheet({
      root, $, className: 'txm-edit',
      labelId, header,
      body: [unreadableWhy, asked, catField, subHost, note, exclField, acts].filter(Boolean),
      done: i18n.t('tx.ledger.done'),
      returnFocus: () => (ledgerEl && typeof ledgerEl.querySelector === 'function'
        ? ledgerEl.querySelector(`[data-focus-key="row:${i}"]`) : null),
      onClose: () => { if (open === handle) open = null; },
    });
    open = handle;
  }

  /* ------------------------------ the filter sheet --------------------------- */

  function anyFilter() {
    const v = sel => { const n = $(sel); return !!(n && n.value); };
    const whole = $('#txWholeHistory');
    return v('#txAccount') || v('#txCategory') || v('#txSubcategory') || !!(whole && whole.checked);
  }
  /* The dot on the filter button: something other than the search is narrowing
     the list, which the sheet would otherwise be the only place to find out. */
  function syncFilterButton() {
    const b = $('#txFilterBtn');
    if (!b || !b.classList) return;
    const on = anyFilter();
    b.classList.toggle('has-filter', on);
    b.setAttribute('aria-label', i18n.t(on ? 'tx.ledger.filtersOn' : 'tx.ledger.filters'));
  }

  function openFilterSheet() {
    closeAll();
    const moved = [];
    /* Moves `node` into `into`, remembering where it came from. Restored in the
       reverse order, so a node whose neighbour was also moved lands back
       between the same two. */
    const adopt = (node, into) => {
      if (!node || !node.parentElement) return;
      moved.push({ node, parent: node.parentElement, next: node.nextSibling || null });
      into.append(node);
    };
    const labelId = makeLabelId();
    const fields = [['#txAccount', i18n.t('tx.field.account')], ['#txCategory', i18n.t('tx.field.category')],
      ['#txSubcategory', i18n.t('tx.field.subcategory')]].map(([sel, text]) => {
      const node = $(sel);
      const f = el('div', { class: 'txm-fld' }, el('label', { class: 'txm-lbl', for: sel.slice(1) }, text));
      if (node && node.classList && node.classList.contains('hidden')) f.classList.add('hidden');
      if (sel === '#txSubcategory') subField = f;
      adopt(node, f);
      return f;
    });
    const whole = $('#txWholeHistory');
    const wholeRow = el('div', { class: 'txm-fld txm-whole' });
    adopt(whole && whole.parentElement, wholeRow);
    const countRow = el('div', { class: 'txm-count' });
    adopt($('#txCount'), countRow);
    adopt($('#txExport'), countRow);
    const more = el('div', { class: 'txm-acts' });
    for (const node of [$('#txReport'), kit.bulkCatButton(), $('#txDeleteFiltered'), $('#txNewAccount')]) adopt(node, more);

    const handle = openBottomSheet({
      root, $, className: 'txm-filter',
      labelId,
      header: el('div', { id: labelId, class: 'txm-sheet-t', role: 'heading', 'aria-level': '2' }, i18n.t('tx.ledger.filters')),
      closeButton: true,
      body: [...fields, wholeRow, countRow, more],
      done: i18n.t('tx.ledger.done'),
      returnFocus: () => $('#txFilterBtn'),
      onClose: () => {
        for (const m of moved.reverse()) {
          if (m.next && m.next.parentElement === m.parent && typeof m.parent.insertBefore === 'function') m.parent.insertBefore(m.node, m.next);
          else m.parent.append(m.node);
        }
        subField = null;
        if (open === handle) open = null;
        syncFilterButton();
      },
    });
    open = handle;
  }

  /* Closes whatever sheet is up, handing the controls back. Used when a new one
     opens and when the page stops being a phone (a window dragged past the
     600px line): no sheet outlives its layout. */
  function closeAll() {
    if (open) open.close({ restoreFocus: false });
  }

  /* --------------------------------- wiring --------------------------------- */

  /* Once, at registration: the filter button, and the media-query listener that
     redraws when the 600px line is crossed (a phone turned, a split pane
     resized). The class on the root is set by transactions.js syncPhone on every
     render, so the redraw is all this has to ask for. */
  function wire() {
    const b = typeof $ === 'function' ? $('#txFilterBtn') : null;
    if (b && typeof b.addEventListener === 'function') b.addEventListener('click', openFilterSheet);
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    try {
      const mq = window.matchMedia('(max-width: 600px)');
      if (!mq || typeof mq.addEventListener !== 'function') return;
      const changed = () => { if (S.loaded && S.view === 'transactions') kit.rerender(); else kit.syncPhone(); };
      mq.addEventListener('change', changed);
      const host = ctx.plugin;
      if (host && typeof host.register === 'function') host.register(() => mq.removeEventListener('change', changed));
    } catch (e) { /* an engine without media-query events keeps the layout it rendered with */ }
  }

  return { render, closeAll, syncFilterButton, openFilterSheet, wire, dayHeading, netText };
};
