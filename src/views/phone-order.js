'use strict';
/* THE ORDER OF THE SECTIONS ON A PHONE.

   A wide window shows two or three cards at once, so their order matters
   little there. A phone shows one, and the order IS the page: on Budget the
   chart stood between the totals and the categories they total, 960px down,
   with the other spending chart 4 700px further on.

   The cards are MOVED, not given a CSS `order`: `order` moves the boxes and
   leaves the keyboard and VoiceOver walking the old page. The shell's markup
   is the wide order, and every move here has its way back, because one
   mounted view crosses the line whenever a phone is turned or a split pane is
   dragged. Each function may run any number of times. */

const PHONE = '(max-width: 600px)';

const before = (ref, ...nodes) => {
  if (!ref || typeof ref.before !== 'function') return;
  const there = nodes.filter(Boolean);
  if (there.length) ref.before(...there);
};

/* Budget. Phone: the totals, the categories, then the two charts of where the
   money went, side by side in the reading order instead of a table apart. */
function placeBudget($, phone) {
  const table = $('#budTable'), split = $('#budSplitCard');
  const top = $('#budTotalsTop'), trend = $('#budTrend');
  const wrap = table && table.parentNode;                 // .table-responsive
  const card = wrap && wrap.parentNode && wrap.parentNode.parentNode;
  if (!card || !split) return;
  if (phone) { before(card, top); before(split, trend); } else before(wrap, top, trend);
}

/* Home. Phone: "Money left this period" straight after the hero. The hero says
   how much BUDGET is left and that card says how much MONEY is; the health
   card, which reads the household's years, stood 940px tall between them. */
function placeHome($, phone) {
  const health = $('#healthCard'), left = $('#leftCard');
  if (!health || !left) return;
  if (phone) before(health, left); else before(left, health);
}

/* Place now, and again whenever the 600px line is crossed. The window asked is
   the one the view is drawn in: a popout has its own width, and the stylesheet
   answers to that one. The listener goes when the view does, or every reopen
   would leave a closed page's cards being moved until the plugin unloads. */
function wirePhoneOrder(ctx, place) {
  const $ = ctx.$;
  const doc = ctx.root && ctx.root.ownerDocument;
  const win = (doc && doc.defaultView) || (typeof window === 'undefined' ? null : window);
  if (typeof $ !== 'function' || !win || typeof win.matchMedia !== 'function') return;
  const mq = win.matchMedia(PHONE);
  if (mq.matches) place($, true);
  if (typeof mq.addEventListener !== 'function') return;
  const changed = () => {
    /* Moving a card drops the focus inside it, so a turn of the phone would put
       a keyboard reader back at the top of the page. */
    const held = doc && doc.activeElement;
    place($, mq.matches);
    if (held && held !== doc.body && held !== doc.activeElement && ctx.root.contains(held)) held.focus({ preventScroll: true });
  };
  mq.addEventListener('change', changed);
  const host = [ctx.view, ctx.plugin].find(h => h && typeof h.register === 'function');
  if (host) host.register(() => mq.removeEventListener('change', changed));
}

module.exports = { placeBudget, placeHome, wirePhoneOrder };
