'use strict';
/* A modal bottom sheet, for the phone Transactions ledger (views/tx-phone.js):
   the row editor and the filter sheet are both one of these.

   WHAT "MODAL" HAS TO MEAN HERE. A sheet that only looks like an overlay leaves
   the page behind it in the tab order and in the accessibility tree — the exact
   defect the navigation drawer shipped with until the 11 Nov 2026 audit
   (src/drawer.js says so). So this is the drawer's contract, restated:

     - role="dialog" aria-modal="true", named by a heading the caller supplies
       (aria-labelledby), and focused as a whole on open (tabindex -1) rather
       than on a control, so a screen reader announces the dialog first and iOS
       does not raise a keyboard for a text field nobody tapped;
     - everything the sheet covers (drawer.js BEHIND: the top bar, the page, the
       dock) is made inert through dom.js setInert — never the bare attribute,
       which is Safari 15.5+ and this plugin's floor is iOS 15.0 — and kept so
       through a redraw (dom.js watchInert), because the page DOES redraw under
       an open sheet: every edit made in the row editor re-renders the list;
     - Tab and Shift+Tab cycle inside the sheet;
     - Escape, the Done button, the close button and a tap on the dim area all
       close it, and focus goes back to the control that opened it (or the one
       the caller names, when that control has been redrawn).

   A CLOSE RELEASES ONLY WHAT AN OPEN LOCKED, as drawer.js's does: the privacy
   gate locks the same top bar and dock, and a close that released them
   unconditionally would put the balances behind a locked gate back in the tab
   order.

   Escape is heard on the document but acted on only while focus is inside the
   sheet (or nowhere): a confirmation dialog opened FROM the sheet — the filter
   sheet holds Export and Delete these rows — owns its own Escape.

   No transform and no backdrop-filter on the sheet's ancestors: it is
   `position: absolute` inside the plugin root, which is the positioned frame the
   dock lives in, so it covers the app and stays put while the page scrolls. */

const { el, setInert, watchInert } = require('./dom');
const { BEHIND } = require('./drawer');
const i18n = require('./i18n');

let seq = 0;
const FOCUSABLE = 'a[href],button,input,select,textarea,summary,[tabindex]';

/* Visible, enabled and in the tab order. A control whose box is gone (display:
   none, inside a hidden group) cannot take focus and must not be a trap's end
   stop. Guarded: the bare-node stub has no getClientRects, and a node it cannot
   measure is taken as visible. */
function tabbable(node) {
  if (!node || node.disabled) return false;
  if (typeof node.getAttribute === 'function' && node.getAttribute('tabindex') === '-1') return false;
  if (typeof node.getClientRects === 'function' && node.getClientRects().length === 0) return false;
  return true;
}

/* opts:
     root         the element the layer is appended to — the plugin root, so the
                  scoped stylesheet and the tokens reach it, and so the page's `$`
                  can still find the controls it hands the sheet
     $            the page's selector function, for the BEHIND lookups
     className    extra class on the sheet
     header       a node: the sheet's heading block. It must contain the element
                  whose `id` is `labelId` (the dialog's accessible name)
     labelId      returned by makeLabelId() before the header is built
     body         a node (or an array of nodes)
     done         the footer button's text; false for no footer
     closeButton  true to put a close (X) button beside the header
     onClose      called after the sheet is gone, with { restoreFocus }
     returnFocus  () => the element to focus on close (defaults to what had focus)
   Returns { close(opts), layer, sheet }. */
function makeLabelId() { seq += 1; return `txm-title-${seq}`; }

function openBottomSheet(opts) {
  const doc = typeof document !== 'undefined' ? document : null;
  const opener = doc ? doc.activeElement : null;
  const body = [].concat(opts.body || []);
  const kids = [el('span', { class: 'txm-grab', 'aria-hidden': 'true' })];
  const head = el('div', { class: 'txm-sheet-h' }, opts.header);
  let closeBtn = null;
  if (opts.closeButton) {
    closeBtn = el('button', { type: 'button', class: 'txm-x', 'aria-label': i18n.t('modal.close') }, '✕');
    head.append(closeBtn);
  }
  kids.push(head, el('div', { class: 'txm-sheet-b' }, ...body));
  let doneBtn = null;
  if (opts.done !== false) {
    doneBtn = el('button', { type: 'button', class: 'txm-done' }, opts.done || i18n.t('tx.ledger.done'));
    kids.push(el('div', { class: 'txm-sheet-f' }, doneBtn));
  }
  const sheet = el('div', {
    class: `txm-sheet${opts.className ? ' ' + opts.className : ''}`,
    role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': opts.labelId, tabindex: '-1',
  }, ...kids);
  const scrim = el('div', { class: 'txm-scrim', 'aria-hidden': 'true' });
  const layer = el('div', { class: 'txm-layer' }, scrim, sheet);

  /* What this open locked, and only that. */
  const locked = [];
  for (const sel of BEHIND) {
    const node = opts.$ ? opts.$(sel) : null;
    if (!node || (typeof node.hasAttribute === 'function' && node.hasAttribute('inert'))) continue;
    locked.push(node);
  }
  let open = true;
  let stopWatch = () => {};

  /* Escape: the document's, because focus can be on <body> (a tap on the dim
     area does that). Acted on only while focus is inside the sheet or nowhere —
     see the header. */
  function onEscape(e) {
    if (!open || !e || e.key !== 'Escape') return;
    const live = doc && doc.activeElement;
    const inside = !live || live === doc.body || (typeof sheet.contains === 'function' && sheet.contains(live));
    if (!inside) return;
    if (typeof e.preventDefault === 'function') e.preventDefault();
    if (typeof e.stopPropagation === 'function') e.stopPropagation();
    close();
  }

  /* Tab: the layer's own, so it only ever sees keys pressed inside the sheet.
     Heard on the document it would also catch a Tab pressed in a dialog opened
     from here, and pull focus out of it. */
  function onTab(e) {
    if (!open || !e || e.key !== 'Tab' || typeof sheet.querySelectorAll !== 'function') return;
    const live = doc && doc.activeElement;
    const stops = Array.from(sheet.querySelectorAll(FOCUSABLE)).filter(tabbable);
    if (!stops.length) { if (typeof e.preventDefault === 'function') e.preventDefault(); return; }
    const first = stops[0], last = stops[stops.length - 1];
    const outside = !live || !sheet.contains(live);
    if (e.shiftKey && (outside || live === first || live === sheet)) {
      if (typeof e.preventDefault === 'function') e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && (outside || live === last)) {
      if (typeof e.preventDefault === 'function') e.preventDefault();
      first.focus();
    }
  }

  function close(o) {
    if (!open) return;
    /* A text field commits on `change`, which fires on blur. Removing the layer
       with the caret still in the Note field would drop the field without a blur
       (a tap on the scrim does not take focus off it), and the typed note would
       be lost with no sign. Blurred first, while the sheet and its handlers are
       still mounted, so the edit lands on the row before anything closes. */
    const live = doc && doc.activeElement;
    if (live && live !== doc.body && typeof sheet.contains === 'function' && sheet.contains(live) && typeof live.blur === 'function') live.blur();
    open = false;
    const restoreFocus = !o || o.restoreFocus !== false;
    stopWatch();
    if (doc && typeof doc.removeEventListener === 'function') doc.removeEventListener('keydown', onEscape, true);
    /* Released before the focus below: an inert control refuses focus. */
    for (const node of locked) setInert(node, false);
    layer.remove();
    if (typeof opts.onClose === 'function') opts.onClose({ restoreFocus });
    if (restoreFocus) {
      const back = typeof opts.returnFocus === 'function' ? opts.returnFocus() : null;
      const target = back || opener;
      if (target && typeof target.focus === 'function' && target !== (doc && doc.body)) target.focus();
    }
  }

  scrim.addEventListener('click', () => close());
  if (doneBtn) doneBtn.addEventListener('click', () => close());
  if (closeBtn) closeBtn.addEventListener('click', () => close());
  layer.addEventListener('keydown', onTab);
  if (doc && typeof doc.addEventListener === 'function') doc.addEventListener('keydown', onEscape, true);

  opts.root.append(layer);
  for (const node of locked) setInert(node, true);
  stopWatch = watchInert(locked, () => open);
  /* preventScroll: the sheet is already in view, and a scrolling focus() lets iOS
     shift the page behind it. */
  if (typeof sheet.focus === 'function') sheet.focus({ preventScroll: true });
  return { close, layer, sheet };
}

module.exports = { openBottomSheet, makeLabelId };
