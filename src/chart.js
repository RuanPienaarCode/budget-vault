'use strict';
/* Shared inline-SVG chart primitives.

   Hand-rolled rather than library-backed on purpose. The plugin ships as one
   bundled main.js with no node_modules and no package.json; a charting library
   would be several times the size of everything else here combined, on a phone,
   to draw four static charts. Everything below is plain SVG through
   createElementNS, which has nothing to fear from the iOS 15 WebKit floor.

   Two things every chart MUST get right — and the reason this file exists
   rather than a second private copy of the trend chart's helpers:

     1. Colours are read from the live CSS custom properties at render time,
        never baked in. The palette is theme-switched, so a hard-coded hex
        renders invisible in one of the two themes.
     2. A bare <svg> is nothing to a screen reader. createChart() wires
        role="img" and aria-label so a new chart cannot forget them.

   No DOM measurement anywhere: every chart draws into a fixed viewBox and is
   scaled by CSS. That keeps rendering correct inside a hidden tab, which is
   where every view except the active one lives — getBoundingClientRect() on a
   `display:none` section returns zeroes and would silently collapse the
   geometry. */

const { el, refocus } = require('./dom');

const NS = 'http://www.w3.org/2000/svg';

/* ------------------------------- theme -------------------------------- */

/* Live palette read. Fallbacks match styles.css's light theme so a chart still
   draws if it somehow renders before the stylesheet lands. */
function themeColors(root) {
  const css = getComputedStyle(root);
  const v = (name, fallback) => (css.getPropertyValue(name) || '').trim() || fallback;
  return {
    success:    v('--color-success', '#22c55e'),
    danger:     v('--color-danger', '#f43f5e'),
    warning:    v('--color-warning', '#f59e0b'),
    info:       v('--color-info', '#0ea5e9'),
    accent:     v('--color-accent', '#0d9488'),
    primary:    v('--color-primary', '#065f46'),
    investment: v('--color-investment', '#6f42c1'),
    muted:      v('--ink-faint', '#5f6779'),
    /* Dot holes punch through to the card behind them, so this tracks the card
       surface rather than the page. Kept as the literal pair the trend chart
       has always used: --surface is close but not identical, and changing it
       here would be a silent visual change to a shipped chart. */
    hole: root.classList.contains('bud-dark') ? '#0a0f1e' : '#ffffff',
  };
}

/* ------------------------------- phone -------------------------------

   Every chart draws into a fixed 1000-unit viewBox that CSS scales to the
   card, which on a 375px phone is a factor of about 0.35. SVG text written at
   font-size 13 therefore rendered at 4.5px (measured on the 1.51.0 build), and
   savings.js's 9.5 and 12 at 3.3 and 4.2px. The stylesheet's phone block
   (src/statement/phone-tables.css) lifts chart text to PHONE_TEXT user units,
   which is 11px at that factor — and text four times the size takes four
   times the room, so the geometry that used to have slack (how many x-axis
   labels fit, how much space sits under the plot, how far above a bar its
   heading can hang) has to be asked the same question. phoneWidth() is that
   question, read at render time: a chart is not redrawn when the phone is
   turned, which is why the rule it feeds is the 600px line the stylesheet's
   phone block also keys on, and nothing finer.

   Guarded: the guard suite renders these in bare node, where there is no
   window, and an embedded webview without matchMedia must fall back to the
   desktop geometry rather than throw. */
const PHONE_TEXT = 32;          // user units; keep in step with phone-tables.css
const PHONE_MAX_LABELS = 5;
function phoneWidth() {
  try {
    return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      && window.matchMedia('(max-width: 600px)').matches;
  } catch (e) { return false; }
}

/* A phone held sideways. Obsidian puts .is-phone on <body> whatever the
   orientation, but a landscape iPhone is 667-932px wide, so phoneWidth() is
   false there and the 32-unit text of the portrait rule does not apply. The
   savings charts come out at about 0.62 of their 1000-unit viewBox there,
   which left the SVG attribute sizes (13, 12 and 9.5 units) at 8, 7.5 and 6px
   (measured at 667x375 on the 1.51.0 build). The stylesheet lifts them to
   PHONE_TEXT_WIDE units (12.5px at that factor) under .is-phone, and text that
   size needs the roomier geometry the portrait text gets, so those charts ask
   phoneLayout() rather than phoneWidth(). It is the union on purpose: the
   geometry is fixed when the chart is drawn and a phone can be turned
   afterwards, so a chart drawn in either orientation has room for the text of
   both. A desktop has no .is-phone and is untouched. */
const PHONE_TEXT_WIDE = 20;     // user units; keep in step with phone-tables.css
function phoneBody() {
  try {
    return typeof document !== 'undefined' && !!document.body
      && document.body.classList.contains('is-phone');
  } catch (e) { return false; }
}
function phoneLayout() { return phoneWidth() || phoneBody(); }

/* ---------------------------- slice colours ----------------------------

   Category colours are the user's, set in each Categories/<name>.md. Nothing
   has ever stopped two categories carrying the same one, and in practice they
   do — a real vault here had 15 categories on #dc3545 and 10 on #3b82f6 — so a
   donut drawn straight from them comes out as several wedges of the same red
   and several of the same blue, which is a chart that cannot be read.

   distinctColors() below fixes that at RENDER time and never writes to the
   vault: a colour someone chose deliberately is still theirs, it just cannot
   be worn by two wedges at once. */

/* Fallback wedge colours.

   Fixed hexes rather than theme variables: a wedge must stay the same colour
   when the theme flips, and the plugin's --color-* set is redefined between
   light and dark. Every entry clears 1.9:1 on the light card and 3:1 on the
   dark one, and no two are closer than 173 under colorDistance() — comfortably
   past the ~115 where two fills stop being tellable apart at wedge size, and
   past SLICE_MIN_DISTANCE so the palette can always satisfy its own rule.

   Deliberately no red, and no near-red: red means "over budget" on the trend
   chart and in the budget table, so a category wearing it would have the
   dashboard signalling something it does not mean. That is easy to break by
   eye — the first draft of this list had #ea580c in it, which scores 90
   against #ef4444 and reads as plain red on a wedge — so tests/slice-colours
   pins every entry at least SLICE_MIN_DISTANCE away from the common reds
   rather than trusting the hue name. */
const SLICE_PALETTE = [
  '#fb923c', '#0ea5e9', '#a16207', '#0369a1', '#84cc16',
  '#6366f1', '#15803d', '#e879f9', '#34d399', '#a21caf',
];

/* Below this distance two fills read as "the same colour" on a wedge. Measured
   against the colours real category files actually carry: the closest genuinely
   distinguishable pair sat at 133 and the worst confusable pair at 79, so 130
   separates them. It also has to stay under the palette's own 148 minimum, or
   the palette would reject its own entries and have nothing left to hand out. */
const SLICE_MIN_DISTANCE = 130;

/* The colour promptCreateCategory() stamps on every new category file, and the
   loader's fallback for a file with no colour at all. Neither is a choice
   anyone made, so both are treated as "unset" and always replaced — otherwise
   the first category to be drawn wins grey and every donut has a wedge the
   same colour as its own "Other". */
const PLACEHOLDER_COLORS = ['#888', '#888888'];

/* "#abc", "#aabbcc" or "rgb(…)" → [r,g,b]; anything else → null.
   Both forms are needed: frontmatter is hand-written hex, but a colour read
   back through getComputedStyle arrives as rgb(). A colour that parses as
   neither (a CSS keyword, a typo) is left alone rather than guessed at. */
function parseColor(value) {
  const raw = (value || '').trim();
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(raw);
  if (hex) {
    const h = hex[1].length === 3 ? hex[1].replace(/./g, c => c + c) : hex[1];
    return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16));
  }
  /* Anchored to the END of the string, not just the start. distinctColors
     returns the ORIGINAL string for a colour it keeps, and the donut legend
     interpolates that string into a style attribute — so an unanchored match
     accepted `rgb(1,2,3);position:fixed;inset:0;…` from a category file's
     frontmatter and the whole declaration list rode along into the DOM.
     Anything a caller renders as CSS must therefore BE a colour, entire: an
     optional alpha channel is allowed (getComputedStyle emits rgba()), and
     trailing junk means "not a colour" — the palette takes over. */
  const rgb = /^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)\s*(?:[,/]\s*[\d.]+%?\s*)?\)$/i.exec(raw);
  return rgb ? [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])] : null;
}

/* Distance between two colours, 0 (identical) to ~765.

   "Redmean" — a weighted RGB metric — rather than plain euclidean distance.
   It costs one extra divide and is markedly better at agreeing with the eye
   about blues, which is exactly where category colours collide: plain RGB
   scores #3b82f6 against #0d6efd far enough apart to keep both, and on screen
   they are the same blue. A full Lab conversion would be better still and is
   not worth the code here. */
function colorDistance(a, b) {
  const rmean = (a[0] + b[0]) / 2;
  const dr = a[0] - b[0], dg = a[1] - b[1], db = a[2] - b[2];
  return Math.sqrt(
    (2 + rmean / 256) * dr * dr + 4 * dg * dg + (2 + (255 - rmean) / 256) * db * db);
}

/* Resolve a list of wanted colours to ones that can actually be told apart.

   `wanted` MUST arrive in priority order — largest wedge first — because the
   rule is "first claim wins": the biggest slice keeps the colour its category
   file asks for, and the smaller ones that would have duplicated it move to
   the palette. Sorted the other way round, the largest wedge on the chart is
   the one that gets its colour taken away, which is the most visible possible
   place to overrule the user.

   `reserved` are colours already spoken for by something not in this list —
   the muted "Other" wedge — so nothing is assigned close enough to be mistaken
   for it. Returns the ORIGINAL string when a colour is kept, so a hand-written
   #3B82F6 is not silently rewritten to lowercase in the legend swatch. */
function distinctColors(wanted, { reserved = [], palette = SLICE_PALETTE,
                                  minDistance = SLICE_MIN_DISTANCE } = {}) {
  const taken = reserved.map(parseColor).filter(Boolean);
  const clashes = rgb => taken.some(t => colorDistance(rgb, t) < minDistance);
  const out = [];
  for (const raw of wanted) {
    const placeholder = PLACEHOLDER_COLORS.includes((raw || '').trim().toLowerCase());
    const own = placeholder ? null : parseColor(raw);
    if (own && !clashes(own)) { taken.push(own); out.push(raw); continue; }
    /* More wedges than the palette can keep apart — only reachable if the
       slice count is raised past the palette length. Wrapping repeats a colour,
       which is the same failure this function exists to prevent, but a repeat
       at position 11 beats leaving a wedge with no fill at all. */
    const pick = palette.find(p => !clashes(parseColor(p))) || palette[out.length % palette.length];
    taken.push(parseColor(pick));
    out.push(pick);
  }
  return out;
}

/* ------------------------------ scaffold ------------------------------ */

/* An <svg> plus the `add(tag, attrs, parent)` helper every chart builds with.
   `label` is the screen-reader description — it is the ONLY thing a
   non-sighted reader gets, so it should state what the chart shows, not that
   it is a chart. */
function createChart({ w, h, label, cls }) {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
  svg.setAttribute('role', 'img');
  if (label !== undefined && label !== null) svg.setAttribute('aria-label', label); // no label, no attribute: a decorative sparkline read "undefined" (2026-10-20 audit)
  if (cls) svg.setAttribute('class', cls);
  // currentColor drives axis text and gridlines, so both follow the theme
  // without a second getComputedStyle read per element.
  svg.style.color = 'var(--text-primary)';
  const add = (tag, attrs = {}, parent = svg) => {
    const n = document.createElementNS(NS, tag);
    for (const [k, val] of Object.entries(attrs)) {
      if (val !== null && val !== undefined) n.setAttribute(k, val);
    }
    parent.append(n);
    return n;
  };
  return { svg, add };
}

/* Value→pixel mappers for a padded plot box.

   `x(i)` spreads `count` points edge to edge — for lines, where the first and
   last points sit ON the axis ends. `band(i)` centres them in `count` equal
   slots instead — for bars, where a point owns a width rather than a position.
   Using x() for bars is the classic off-by-half that pushes the last bar off
   the right edge. */
function scales({ w, h, padL = 24, padR = 24, padT = 24, padB = 40, count, max, min = 0 }) {
  const innerW = w - padL - padR;
  const innerH = h - padT - padB;
  const span = (max - min) || 1;
  const slots = Math.max(1, count);
  return {
    padL, padR, padT, padB, innerW, innerH, count,
    x: i => (count <= 1 ? padL + innerW / 2 : padL + i * (innerW / (count - 1))),
    band: i => padL + (i + 0.5) * (innerW / slots),
    bandWidth: innerW / slots,
    y: v => padT + (1 - (v - min) / span) * innerH,
    baseline: padT + innerH,
  };
}

/* Horizontal rules behind the data. Deliberately faint: they are a reading
   aid, and at full contrast they compete with the series. */
function gridlines(add, s, w, rows = 4) {
  for (let g = 1; g < rows; g++) {
    const gy = s.padT + g * (s.innerH / rows);
    add('line', {
      x1: s.padL, x2: w - s.padR, y1: gy, y2: gy,
      stroke: 'currentColor', 'stroke-opacity': '0.06',
    });
  }
}

const AXIS_TEXT = 13;   // an axis label's size, in viewBox units, on a desktop

/* X-axis labels, thinned so they never collide.

   A year of weekly periods is 52 points; drawing 52 labels across 1000 units
   produces an unreadable smear, and on a phone that smear is the whole chart.
   `stride` keeps roughly `maxLabels` of them, always including the last one so
   the axis ends on a real date rather than wherever the stride happened to
   land.

   Two edge cases that only show up with long labels ("Sep 2029" rather than
   "Sep 26"), both of which shipped visibly broken on the first draft:

     - The end labels are centred on points sitting ON the axis ends, so half
       of each one hangs off the viewBox and gets clipped. They anchor to the
       inside instead. Widening the padding would fix the clipping too, but at
       the cost of squeezing the plot on every chart to suit its two outermost
       labels.
     - Forcing the last label can land it right beside the final stride label
       and overprint it. A stride label inside half a stride of the end is
       dropped in favour of the end, which is the one that has to be there. */
function axisLabels(add, s, labels, h, { maxLabels = 8, band = false } = {}) {
  const n = labels.length;
  /* On a phone the label text is PHONE_TEXT units tall instead of 13, so the
     eight labels a 1000-unit axis used to carry (125 units apart) would overprint
     — "Sep 2029" is about 150 units wide at that size. Fewer of them, and never
     closer than the widest label needs: one and a half widths, because the two end
     labels are anchored inward and the next one is centred on its point, so the
     pair spans half of each plus the air between them.
     Desktop keeps the stride it always used, and drops the label before the last
     one when the two would print over each other (D6, December 2026 audit): half
     a stride is counted in points, not in text, so a 31-day month put "Aug 20"
     and "Aug 22" 60 units apart and they read as one word. */
  const phone = phoneWidth();
  const pitch = band ? s.bandWidth : (n > 1 ? s.innerW / (n - 1) : s.innerW);
  const longest = Math.max(0, ...labels.map(l => String(l).length)) * 0.58;
  let stride = Math.max(1, Math.ceil(n / (phone ? Math.min(maxLabels, PHONE_MAX_LABELS) : maxLabels)));
  /* The last label ends on its point and the one before is centred on its own:
     half a width and a whole one, unless both are centred on bands. */
  let endRoom = Math.max(stride / 2, longest * AXIS_TEXT * (band ? 1 : 1.5) / pitch);
  if (phone) {
    const widest = longest * PHONE_TEXT;
    const minGap = widest * 1.5 + 12;
    // Counted from the last point back, so first + every stride + last never
    // exceeds the cap (n / cap alone can leave one over when the last label
    // is not on a stride).
    const cap = Math.max(2, Math.min(maxLabels, PHONE_MAX_LABELS));
    stride = Math.max(1, Math.ceil((n - 1) / (cap - 1)), Math.ceil(minGap / pitch));
    endRoom = Math.max(stride / 2, minGap / pitch);
  }
  labels.forEach((text, i) => {
    const last = i === n - 1;
    if (!last && (i % stride !== 0 || n - 1 - i < endRoom)) return;
    add('text', {
      x: band ? s.band(i) : s.x(i), y: h - 12,
      'text-anchor': i === 0 && !band ? 'start' : last && !band ? 'end' : 'middle',
      'font-size': String(AXIS_TEXT), fill: 'currentColor', 'fill-opacity': '0.45',
      'font-family': 'inherit',
    }).textContent = text;
  });
}

/* --------------------------------- marks ------------------------------- */

const linePath = pts => 'M' + pts.map(p => `${p[0]},${p[1]}`).join(' L ');

/* A line closed down to the baseline, for a filled area under it. */
const areaPath = (pts, baseline) =>
  linePath(pts) + ` L ${pts[pts.length - 1][0]},${baseline} L ${pts[0][0]},${baseline} Z`;

/* A top-to-transparent fill, returned as the url(#id) to hand to `fill`.
   `id` must be unique per chart: two charts on one view sharing an id means
   whichever rendered last wins, and the other quietly takes its colour. */
function areaGradient(add, id, color, opacity = 0.22) {
  const defs = add('defs', {});
  const grad = add('linearGradient', { id, x1: 0, y1: 0, x2: 0, y2: 1 }, defs);
  add('stop', { offset: '0%', 'stop-color': color, 'stop-opacity': String(opacity) }, grad);
  add('stop', { offset: '100%', 'stop-color': color, 'stop-opacity': '0' }, grad);
  return `url(#${id})`;
}

/* A donut segment between two angles (radians, 0 = 3 o'clock).

   The sweep is clamped just under a full turn: at exactly 2π the start and end
   points coincide and the A command has no way to tell "no arc" from "the whole
   circle", so a single-category donut would render as nothing at all. The
   hairline this leaves is well under a pixel at any size we draw. */
function arcPath(cx, cy, rOut, rIn, a0, a1) {
  const end = Math.min(a1, a0 + Math.PI * 2 - 0.0001);
  const p = (r, a) => [cx + r * Math.cos(a), cy + r * Math.sin(a)];
  const large = end - a0 > Math.PI ? 1 : 0;
  const [x0, y0] = p(rOut, a0), [x1, y1] = p(rOut, end);
  const [x2, y2] = p(rIn, end), [x3, y3] = p(rIn, a0);
  return `M ${x0} ${y0} A ${rOut} ${rOut} 0 ${large} 1 ${x1} ${y1} ` +
         `L ${x2} ${y2} A ${rIn} ${rIn} 0 ${large} 0 ${x3} ${y3} Z`;
}

/* Native SVG tooltip. Works with touch-and-hold on iOS and is read by screen
   readers, which a CSS-only tooltip is not. */
function tip(add, node, text) {
  add('title', {}, node).textContent = text;
}

/* ----------------------------- point tracking ---------------------------- */

/* Turns pointer and keyboard input over a chart into "the reader is inspecting
   point i". It decides WHICH point only — what a focused point looks like is
   the calling chart's business, because a line chart, a donut and a bar row all
   answer that differently.

   `xs` is the viewBox x of every point, in order, and `w` the viewBox width.
   Returns true when it wired itself up, false when the engine has no
   PointerEvent — the caller uses that to decide whether to fall back to the
   native <title> tooltips. Both must never be present at once: two tooltips for
   one point is worse than either.

   The whole-chart handler replaces per-point hit shapes deliberately. A dot is
   5 units across in a 1000-unit viewBox — three or four pixels on a phone —
   and no finger has ever hit one. Anywhere in the chart resolves to the nearest
   point instead. */
function trackPoints({ svg, w, xs, onFocus, onClear }) {
  const count = xs.length;
  if (!count || typeof window === 'undefined'
      || typeof window.PointerEvent !== 'function') return false;

  let at = -1;
  let down = false;

  const go = i => {
    const n = i < 0 ? 0 : i > count - 1 ? count - 1 : i;
    if (n === at) return;
    at = n;
    onFocus(n);
  };
  const clear = () => {
    down = false;
    if (at === -1) return;
    at = -1;
    onClear();
  };

  /* getBoundingClientRect at POINTER TIME. That is not the hidden-tab
     measurement this file forbids at the top: a pointer event over the chart is
     the one moment the chart is guaranteed to be laid out and on screen. The
     zero-width guard is still there, because a pointer event can arrive on the
     same frame a pane is being torn down. */
  const seek = e => {
    const r = svg.getBoundingClientRect();
    if (!r.width) return;
    const vx = ((e.clientX - r.left) / r.width) * w;
    let best = 0;
    for (let i = 1; i < count; i++) {
      if (Math.abs(xs[i] - vx) < Math.abs(xs[best] - vx)) best = i;
    }
    go(best);
  };

  const fine = e => e.pointerType === 'mouse' || e.pointerType === 'pen';

  svg.addEventListener('pointerdown', e => { down = true; seek(e); });
  svg.addEventListener('pointermove', e => { if (down || fine(e)) seek(e); });

  /* A finger keeps the readout only while it is down — a tooltip left standing
     after the touch ends sits over the chart with nothing on a phone to dismiss
     it. pointercancel is the one that matters most: it is what a touch fires
     when the gesture turns out to be a page scroll, and without it every scroll
     past the chart would leave a readout behind. Nothing here calls
     preventDefault, so that scroll is never blocked in the first place. */
  svg.addEventListener('pointerup', e => { down = false; if (!fine(e)) clear(); });
  svg.addEventListener('pointercancel', clear);
  svg.addEventListener('pointerleave', clear);

  /* createChart marks every chart role="img", which collapses it to a single
     node for a screen reader: the aria-label carries the totals, and the
     per-point figures are reachable by pointer only. Arrow keys walk the same
     readout, so they are reachable without one. Entering from the end because
     the newest period is the one a reader is nearly always after. */
  svg.setAttribute('tabindex', '0');
  svg.addEventListener('focus', () => { if (at === -1) go(count - 1); });
  svg.addEventListener('blur', clear);
  svg.addEventListener('keydown', e => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      go((at === -1 ? count : at) + (e.key === 'ArrowLeft' ? -1 : 1));
    } else if (e.key === 'Home') go(0);
    else if (e.key === 'End') go(count - 1);
    else if (e.key === 'Escape') clear();
    else return;
    // Only once a key we actually handled has been handled — otherwise this
    // would swallow Tab and trap focus on the chart.
    e.preventDefault();
  });

  return true;
}

/* A chart's figures, one point at a time, for a reader who cannot hover.

   createChart marks every chart role="img", so to a screen reader it is ONE
   node and to a keyboard it is nothing at all: whatever a per-point <title>
   says is said to a mouse and to nobody else. The Dashboard's trend chart and
   the Food chart each answer that with trackPoints and a readout of their own
   design; the Debt page's payoff curve and the Savings page's growth chart had
   only the <title>s (audit of 11 Nov 2026, task 18). This is the plain version
   of the same pattern, for a chart with no readout to reuse:

     - a status line the caller mounts under the chart. It is built here,
       EMPTY, and goes into the page with the chart — a live region has to be
       in the accessibility tree before it is written to, or the write is not
       announced. HTML rather than SVG text, for the reason the trend chart
       gives: text inside a 1000-unit viewBox is about 4px on a phone.
     - a hairline in the chart marking the point being read.
     - trackPoints, which gives the chart a tab stop, arrow keys, Home/End and
       Escape, and the same readout under a finger or a mouse.

   `text(i)` is the sentence for point i; `xs` the viewBox x of every point.
   `top`/`bottom` are the plot's own edges, for the hairline.

   Returns the status element — or null where trackPoints could not wire
   itself (no PointerEvent). The caller keeps its <title> tooltips in that
   case and mounts nothing: never both, and never an empty line that could not
   be filled. */
function pointReadout({ svg, add, w, xs, top, bottom, text }) {
  const out = el('div', { class: 'chart-readout', role: 'status' });
  const guide = add('line', {
    x1: 0, x2: 0, y1: top, y2: bottom,
    stroke: 'currentColor', 'stroke-opacity': '0', 'stroke-width': '1',
  });
  const wired = trackPoints({
    svg, w, xs,
    onFocus: i => {
      guide.setAttribute('x1', xs[i]); guide.setAttribute('x2', xs[i]);
      guide.setAttribute('stroke-opacity', '0.3');
      out.textContent = text(i);
    },
    onClear: () => { guide.setAttribute('stroke-opacity', '0'); out.textContent = ''; },
  });
  return wired ? out : null;
}

/* -------------------------------- ranges ------------------------------- */

/* Time ranges offered by the chart controls.

   `months` is calendar months in both directions — backwards for charts drawn
   from transaction history, forwards for charts projected from a repayment
   schedule. Months rather than periods because a period is a pay cycle, which
   may be a week: "6M" has to mean six months whether that is 6 points or 26.

   `historical: false` marks the ranges that only make sense projected forward.
   Nobody has ten years of imported statements, and offering 10Y on the spending
   trend would draw nine flat-zero years and read as "you spent nothing until
   last year" — which is a lie the chart would be telling on our behalf. */
const RANGES = [
  { key: '3m',  label: '3M',  months: 3,   historical: true },
  { key: '6m',  label: '6M',  months: 6,   historical: true },
  { key: '1y',  label: '1Y',  months: 12,  historical: true },
  { key: '5y',  label: '5Y',  months: 60,  historical: true },
  { key: '10y', label: '10Y', months: 120, historical: false },
];

const rangeFor = key => RANGES.find(r => r.key === key);

/* The historical ranges worth OFFERING for `span` months of imported history.

   The long ranges are earned, not fixed. A pill has to draw something the pill
   beside it does not, or it is a control that appears to do nothing: on two
   years of statements, 5Y and All and 1Y-clamped are the same picture three
   times over, and a reader who clicks between them learns only that the chart
   is unresponsive.

   So: 3M/6M/1Y always — they are the questions asked of a vault of any size.
   5Y once there is more than five years to distinguish it from All. All once
   there is more than a year, which is the point at which "everything" stops
   being a synonym for 1Y. Under a year, neither appears, and the flat-zero
   history the old comment warned about is never drawn.

   All carries `months: span` rather than Infinity so the caller can size its
   request in the same unit as every other range; the caller is still expected
   to stop at the earliest month it actually holds. */
function historicalRanges(span = 0, allLabel = 'All') {
  const out = RANGES.filter(r => r.historical && (r.months <= 12 || span > r.months));
  if (span > 12) out.push({ key: 'all', label: allLabel, months: span, historical: true });
  return out;
}

/* Segmented pill control. Returns the element; the caller mounts it.

   role="group" rather than a radiogroup: these are buttons that act
   immediately, and announcing them as radios promises a selection the reader
   then has to commit, which is not what happens. aria-pressed carries the
   state instead.

   Picking a range keeps the reader ON the range. Every caller answers onPick
   by redrawing its chart and mounting a fresh set of pills where these were,
   so the pill that was pressed is destroyed by its own click and focus fell to
   <body>: a keyboard reader comparing 3M with 6M was sent to the top of the
   page between the two presses, every time (audit of 11 Nov 2026, task 16).
   The restore lives here rather than in the six callers because none of them
   holds the pill — they hold the container, which is what `host` is: the
   element the caller mounted this group into, read when the pill is pressed
   and still on the page after the redraw. Each pill is keyed by its range, so
   the new copy of the one that was pressed is the one that takes focus.

   onPick is still called synchronously and its result is only OBSERVED, never
   handled: a caller that awaits a settings write before redrawing (the
   Dashboard, Food) is waited for, and a rejection it did not catch itself
   surfaces exactly as it did before. */
function rangePills({ ranges, value, onPick, label }) {
  const wrap = el('div', { class: 'chart-range', role: 'group', 'aria-label': label });
  for (const r of ranges) {
    const active = r.key === value;
    const key = `range:${r.key}`;
    wrap.append(el('button', {
      type: 'button',
      class: `chart-range-btn${active ? ' is-active' : ''}`,
      'aria-pressed': active ? 'true' : 'false',
      'data-focus-key': key,
      onclick: () => {
        if (active) return;
        const host = wrap.parentElement;
        const done = onPick(r.key);
        const restore = () => refocus(host, key);
        if (done && typeof done.then === 'function') done.then(restore);
        else restore();
      },
    }, r.label));
  }
  return wrap;
}

module.exports = {
  themeColors, createChart, scales, gridlines, axisLabels, phoneWidth, phoneLayout, PHONE_TEXT, PHONE_TEXT_WIDE,
  linePath, areaPath, areaGradient, arcPath, tip, trackPoints, pointReadout,
  SLICE_PALETTE, parseColor, colorDistance, distinctColors,
  RANGES, historicalRanges, rangeFor, rangePills,
};
