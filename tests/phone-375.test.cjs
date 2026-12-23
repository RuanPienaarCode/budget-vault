'use strict';
/* THE PHONE LAYER (375x667) HOLDS, AND NEVER REACHES A DESKTOP WINDOW.

   The 13 Oct 2026 phone audit measured the plugin at 375x667, the size of the
   iPhone 6s/7/8/SE Ruan's mother uses, after she said "the font and css is
   unusable". Twelve findings, all CSS; this pins each of them, because none of
   them is visible to a suite that renders no pages:

     1. Transactions cards were 354px tall, not ~234px: an unscoped desktop rule
        (`#view-transactions .table tbody td { padding: 12px 0 }`, specificity
        1,2,2) beat the phone card's `#txTable tbody td { padding: 0 }` (1,1,2).
     2. The Transactions header was 386px tall: selects share a line, the actions
        are one sideways rail.
     3. 52 text nodes under 12px (the worst 8.8px). --st-micro is the floor, and
        every declared size under it is raised in the phone layer.
     4. Tap targets of 24-40px.
     5. Fields under 16px (iOS zooms the page on focus).
     6. Blocks sitting on the screen edge.
     7. Dashboard "Budget vs actual" 511px in a 365px scroller.
     8. The CLOSED drawer's box-shadow painting a grey strip down every screen.
     9. A title clipped by its own page.
    10. .hero-num breaking inside a number.
    11. Three contrast failures. 12. A totals band that put the first category
        1005px down. And the landscape twin of the stacked cards (a phone on its
        side is still .is-phone, but 601px+ wide).

   Plus the property that makes any of it safe to ship: nothing in
   src/statement/phone.css applies to a desktop window, and the sheet carries
   no !important.

   Negative controls, each run by hand when this file was written: delete the
   @media (min-width: 601px) around the Transactions td padding; drop one
   selector from the type-floor list; add a bare (unscoped) rule to phone.css;
   change a portrait #txTable rule without its landscape twin. Each fails here.

     node tests/phone-375.test.cjs */

const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const { readRules, readRulesOf, sources, locate } = require('./helpers/css-sources.cjs');

let checks = 0;
const failures = [];
const notes = [];
const ok = (c, m) => { checks++; if (!c) failures.push(m); };

const rules = readRules();
const PORTRAIT = '@media (max-width: 600px)';
const fileOf = line => locate(line).split(':')[0];
const px = v => {
  const m = /^(-?[\d.]+)(px|rem|em)$/.exec(String(v).trim());
  if (!m) return null;
  return m[2] === 'em' ? null : Number(m[1]) * (m[2] === 'rem' ? 16 : 1);
};
/* The last declaration of `prop` for an EXACT selector in an exact context. */
const last = (sel, prop, ctx) => {
  let hit = null;
  for (const r of rules) {
    if (JSON.stringify(r.context) !== JSON.stringify(ctx) || !r.selectors.includes(sel)) continue;
    for (const d of r.decls) if (d.prop === prop) hit = { ...d, rule: r };
  }
  return hit;
};
const want = (sel, prop, ctx, test, why) => {
  const d = last(sel, prop, ctx);
  ok(d && test(d.value), `${ctx.join(' ') || '(base)'} ${sel} { ${prop} } should ${why}; found ${d ? `"${d.value}" at ${locate(d.line)}` : 'nothing'}`);
  return d;
};
const R = '.budget-app-root';

/* ---- 0. the tokens and the file's own shape --------------------------------- */
want(R, '--st-micro', [], v => v === '12px', 'declare the 12px phone type floor (foundation.css)');

const phoneSrc = sources().find(s => s.rel === 'src/statement/phone.css');
ok(phoneSrc && phoneSrc.text.trim().length > 2000, 'src/statement/phone.css exists and is not the empty lane header');
const phoneRules = readRulesOf(phoneSrc.text, 'phone.css');
ok(phoneRules.length > 40, `phone.css should hold the phone layer, found ${phoneRules.length} rules`);

/* ---- 1. NOTHING IN phone.css REACHES A DESKTOP WINDOW ------------------------ */
const OK_CTX = [
  ['@media (max-width: 600px)'],
  ['@media (pointer: coarse)'],
  ['@media (max-width: 600px)', '@supports (overflow-wrap: anywhere)'],
];
const LANDSCAPE = ['@media (min-width: 601px)'];
const LANDSCAPE_GUTTER = ['@media (min-width: 601px) and (max-width: 768px)'];
/* The Dashboard table-fit twins (section 11 of phone.css, audit L5-03): only the narrowest landscape phone needs them. */
const LANDSCAPE_NARROW = ['@media (min-width: 601px) and (max-width: 700px)'];
const isCtx = (c, list) => list.some(x => JSON.stringify(x) === JSON.stringify(c));
for (const r of phoneRules) {
  const c = r.context;
  const portrait = isCtx(c, OK_CTX);
  const wide = c.length >= 1 && (c[0] === LANDSCAPE[0] || c[0] === LANDSCAPE_GUTTER[0] || c[0] === LANDSCAPE_NARROW[0]);
  ok(portrait || wide, `phone.css line ${r.line}: "${r.prelude.slice(0, 70)}" sits in ${c.join(' ') || 'no @media'} — it would apply to a desktop window; only the phone breakpoint, (pointer: coarse) or body.is-phone are allowed`);
  if (wide) ok(r.selectors.every(s => s.startsWith('body.is-phone ')), `phone.css line ${r.line}: a rule above 600px must be keyed on body.is-phone, found "${r.prelude.slice(0, 80)}"`);
}

/* The sheet carries no !important (the inline 11.5px notes are a class now). */
const important = [];
for (const r of rules) for (const d of r.decls) if (/!\s*important/i.test(d.value)) important.push({ r, d });
/* .fine-note replaced inline 11.5px notes: desktop must still resolve to 11.5px
   (the #dashBudget .text-muted rule outranks the bare class), the phone to the floor. */
want(`${R} .fine-note`, 'font-size', [], v => px(v) === 11.5, 'stay 11.5px on desktop');
want(`${R} #dashBudget td .text-muted.fine-note`, 'font-size', [], v => px(v) === 11.5, 'beat the #dashBudget .text-muted size on desktop');
want(`${R} #dashBudget td .text-muted.fine-note`, 'font-size', [PORTRAIT], v => /--st-micro/.test(v), 'rise to the type floor on phone');
ok(important.length === 0, `the stylesheet carries no !important, found ${important.length}: ${important.map(i => locate(i.d.line)).join(', ')}`);
ok(!/style: '[^']*font-size:11\.5px/.test(['assets','dashboard','debts','owed'].map(f => fs.readFileSync(path.join(ROOT, 'src/views/' + f + '.js'), 'utf8')).join('')), 'no view sets an inline 11.5px font size the phone floor cannot reach');

/* ---- 2. ITEM 1: THE TRANSACTIONS CARD IS NOT PADDED BY A TABLE RULE --------- */
const PAD = /^padding(-top|-bottom|-block(-start|-end)?)?$/;
for (const r of rules) {
  if (fileOf(r.line) === 'src/statement/phone.css') continue;
  const reaches = r.selectors.some(s => /#view-transactions/.test(s) && /tbody td\b[^ ]*$/.test(s) && !/#txTable/.test(s));
  if (!reaches || !r.decls.some(d => PAD.test(d.prop))) continue;
  const gated = r.context.some(c => /^@media \(min-width: 601px\)/.test(c));
  ok(gated, `${locate(r.line)}: "${r.prelude.slice(0, 70)}" pads Transactions cells outside @media (min-width: 601px). Its specificity beats the phone card's #txTable td { padding: 0 } and made every card 120px taller (354px, not ~234px)`);
}
want(`${R} #txTable tbody td`, 'padding', [PORTRAIT], v => /^0(px)?$/.test(v), 'zero the card cell padding');
ok(rules.some(r => r.context.join() === '@media (min-width: 601px)' && r.selectors.some(s => /#view-transactions \.table tbody td$/.test(s)) && r.decls.some(d => d.prop === 'padding-top' && d.value === '12px')),
  'the desktop row padding still exists, at 601px and up');

/* ---- 3. ITEM 2: THE TRANSACTIONS HEADER ------------------------------------- */
const TX = `${R} #view-transactions`;
want(`${TX} .tx-filters .form-select-sm`, 'flex', [PORTRAIT], v => /calc\(50% - 6px\)/.test(v), 'put the two selects on one line (flex 1 1 calc(50% - 6px))');
want(`${TX} .tx-filters .form-select-sm`, 'min-width', [PORTRAIT], v => /^0(px)?$/.test(v), 'let a select shrink (min-width 0)');
want(`${TX} .tx-actions`, 'flex-wrap', [PORTRAIT], v => v === 'nowrap', 'be a single rail (nowrap)');
want(`${TX} .tx-actions`, 'overflow-x', [PORTRAIT], v => v === 'auto', 'scroll sideways');
want(`${TX} .tx-actions`, '-webkit-overflow-scrolling', [PORTRAIT], v => v === 'touch', 'scroll with momentum on iOS 15');
want(`${TX} .tx-actions`, 'margin', [PORTRAIT], v => /^0 -14px$/.test(v), 'run to the card edges (-14px = the card-h side padding)');
want(`${TX} .tx-actions > *`, 'flex', [PORTRAIT], v => v === 'none', 'keep every rail child its own width');
want(`${TX} .tx-head`, 'flex-wrap', [PORTRAIT], v => v === 'nowrap',
  'not wrap: .card-h wraps, and in a wrapping COLUMN the line is as wide as the rail (991px), so the whole page scrolled sideways');
{
  const base = last(`${TX} .tx-filters .form-select-sm`, 'flex', [PORTRAIT]);
  const baseAfter = rules.filter(r => r.selectors.includes(`${TX} .tx-filters .form-select-sm`) && JSON.stringify(r.context) === '[]' && r.decls.some(d => d.prop === 'height'));
  ok(base && baseAfter.length && base.line > baseAfter[0].line, 'the phone select rule must come AFTER the transactions.css base rules (they tie on specificity)');
}

/* ---- 4. ITEM 3: NOTHING SMALLER THAN --st-micro ON A PHONE ------------------- */
/* The cascade on exact selector strings: the last font-size a selector gets in
   the base (or an enclosing phone-ish media), against the phone layer's. A size
   in em depends on its parent and is checked by name below instead. */
const CTX_OK = c => c.length === 0 || (c.length === 1 && /^@media \(max-width: (600|640|760|768|860|1100)px\)$/.test(c[0]));
const finals = new Map();
for (const r of rules) {
  if (!CTX_OK(r.context)) continue;
  for (const d of r.decls) {
    if (d.prop !== 'font-size') continue;
    const v = /var\(--st-small\)/.test(d.value) ? 13 : /var\(--st-chip\)/.test(d.value) ? 11.5 : /var\(--st-micro\)/.test(d.value) ? 12 : /var\(--st-(label|body|card-title)\)/.test(d.value) ? 14 : px(d.value);
    for (const s of r.selectors) finals.set(s, { v, line: r.line, d });
  }
}
const under = [];
for (const [s, o] of finals) if (o.v !== null && o.v < 12) under.push(`${locate(o.line)}  ${s}  (${o.d.value})`);
const ownerOf = l => /phone-tables\.css:\d+$/.test(l.split(/\s/)[0]);
const laneB = under.filter(u => ownerOf(u)), mine = under.filter(u => !ownerOf(u));
ok(mine.length === 0, `these selectors still end below the 12px floor in the phone layer (add them to the type-floor rule in phone.css):\n    ${mine.join('\n    ')}`);
for (const u of laneB) notes.push(`NOTE (Lane B's phone-tables.css, not enforced here): ${u}`);
/* The ones sized in em, which the scan above cannot judge. */
for (const s of ['.acct-caret', '.score-ring-num small', '.score-flow-in small', '.note-chip', '.ei-tick']) {
  want(`${R} ${s}`, 'font-size', [PORTRAIT], v => v === 'var(--st-micro)', 'be raised to var(--st-micro)');
}
want(`${R} #txTable tbody td[data-label]::before`, 'font-size', [PORTRAIT], v => v === 'var(--st-micro)', 'raise the cell labels (0.68rem = 10.9px) to the floor');
want(`${R} #budTable tbody td[data-label]::before`, 'font-size', [PORTRAIT], v => v === 'var(--st-micro)', 'raise the cell labels to the floor');
want(`${R} code`, 'font-size', [PORTRAIT], v => /^max\(0\.9em, var\(--st-micro\)\)$/.test(v), 'keep inline code at .9em but never under the floor');
/* The floor is what the other 600px rules in phone.css may not undercut. */
/* The landscape twins copy the portrait declarations one for one (a 0.68rem
   label among them) and are floored by the rule after them: judge that rule. */
for (const s of ['#txTable', '#budTable']) {
  const f = phoneRules.filter(r => r.context[0] === '@media (min-width: 601px)' && r.selectors.includes(`body.is-phone ${R} ${s} tbody td[data-label]::before`) && r.decls.some(d => d.prop === 'font-size'));
  ok(f.length && f[f.length - 1].decls.find(d => d.prop === 'font-size').value === 'var(--st-micro)', `the landscape ${s} cell labels end at var(--st-micro)`);
}
for (const r of phoneRules) for (const d of r.decls) {
  if (d.prop !== 'font-size' || r.context[0] === '@media (min-width: 601px)') continue;
  const v = px(d.value);
  ok(v === null ? /var\(--st-micro\)|max\(|calc\(/.test(d.value) || /^16px$/.test(d.value) : v >= 12, `phone.css line ${r.line}: font-size ${d.value} is under the 12px floor`);
}

/* ---- 5. ITEM 4: TAP TARGETS --------------------------------------------------- */
for (const sel of ['.menu-btn', '.topbar-icon-btn', '.topbar-avatar', '.drawer-close']) {
  want(`${R} ${sel}`, 'width', [PORTRAIT], v => px(v) >= 44, 'be at least 44px wide');
  want(`${R} ${sel}`, 'height', [PORTRAIT], v => px(v) >= 44, 'be at least 44px tall');
}
want(`${R} .header-period-pill .pnav-btn`, 'width', [PORTRAIT], v => px(v) >= 44, 'be 44px wide');
want(`${R} .header-period-pill .pnav-btn`, 'height', [PORTRAIT], v => px(v) >= 44, 'be 44px tall');
want(`${R} .header-period-pill .pnav-btn`, 'margin-block', [PORTRAIT], v => px(v) === -8, 'hand the extra 16px back so the pill keeps its 52px height');
for (const [sel, prop] of [['.btn-ghost-sm', 'min-width'], ['.chart-range-btn', 'min-width'], ['.donut-legend .dl-note', 'width'], ['.donut-legend .dl-note', 'height'],
  ['.env-collapse', 'width'], ['.env-collapse', 'height'], ['.plan-del-ico', 'width'], ['.plan-del-ico', 'height'], ['.btn-sm', 'min-height'],
  ['.src2-del', 'min-width'], ['.bud-act', 'min-width'], ['.bud-act', 'min-height'], ['.tx-whole', 'min-height'], ['.env-slider', 'height'], ['.loan-range', 'height']]) {
  want(`${R} ${sel}`, prop, [PORTRAIT], v => px(v) >= 44, `be at least 44px (${prop})`);
}
want(`${R} .owed-acts > button`, 'min-width', [PORTRAIT], v => px(v) >= 44, 'be at least 44px wide');
want(`${R} input[type='checkbox']`, 'width', [PORTRAIT], v => px(v) >= 44, 'be at least 44px wide');
want(`${R} label input[type='checkbox']`, 'width', [PORTRAIT], v => px(v) >= 20 && px(v) < 44, 'draw at a normal size inside its 44px label');
want(`${R} .tx-whole`, 'min-height', [PORTRAIT], v => px(v) >= 44, 'keep the labelled tick a 44px target');
/* the slider's visible track stays 8px: height less both paddings. */
for (const sl of ['.env-slider', '.loan-range']) {
  const h = last(`${R} ${sl}`, 'height', [PORTRAIT]), pb = last(`${R} ${sl}`, 'padding-block', [PORTRAIT]);
  ok(h && pb && px(h.value) - 2 * px(pb.value) === 8, `the ${sl} track stays 8px inside its 44px hit area, found ${h && h.value} / ${pb && pb.value}`);
}
{
  const ov = rules.find(r => JSON.stringify(r.context) === JSON.stringify([PORTRAIT]) && r.selectors.includes(`${R} button:not(.mod-loading)::after`));
  ok(ov && ov.decls.some(d => d.prop === 'width' && /max\(100%, 44px\)/.test(d.value)) && ov.decls.some(d => d.prop === 'height' && /max\(100%, 44px\)/.test(d.value)),
    'the 44px ::after hit-area overlay exists for phone-narrow panes (the visible 24px ticks, chips and pills borrow it)');
  const keep = rules.find(r => JSON.stringify(r.context) === JSON.stringify([PORTRAIT]) && r.selectors.some(s => /:where\(button:not\(\.mod-loading\)\)/.test(s)));
  ok(keep, 'the overlay positions through :where(), so a self-positioned button (the score ring centre) keeps its own position');
}

/* ---- 5b. FOLLOW-UP: THE TRANSACTIONS "EXCL. BUDGET" TICK ----------------------------
   A checkbox in no <label> was drawn as the 44px empty square the line above
   gives every checkbox (32px sideways, from src/styles.css). Services' Active
   and Import's tick already sit in a .tbl-tick label that carries the 44px
   target while the box inside is drawn at 24px; Transactions' Excluded cell is
   now one too (views/transactions.js excludedCell). The phone layer has to
   size that label in BOTH orientations, and the desktop must not see it. */
{
  const TICK = `${R} #txTable tbody td:nth-child(6) .tbl-tick`;
  const BOX = `${R} #txTable .tbl-tick input[type='checkbox']`;
  for (const prop of ['min-width', 'min-height']) {
    want(TICK, prop, [PORTRAIT], v => px(v) >= 44, `be at least 44px (${prop}): the label is the target`);
    want(`body.is-phone ${TICK}`, prop, LANDSCAPE, v => px(v) >= 44, `be at least 44px (${prop}) sideways too`);
  }
  for (const prop of ['width', 'height']) {
    want(BOX, prop, [PORTRAIT], v => px(v) >= 20 && px(v) <= 28, `draw the Excl. box at 20-28px (${prop}), not the 44px of a bare checkbox`);
    want(`body.is-phone ${BOX}`, prop, LANDSCAPE, v => px(v) >= 20 && px(v) <= 28, `draw the Excl. box at 20-28px (${prop}) sideways, not the 32px a coarse pointer gives a bare one`);
  }
  // the landscape box rule must out-rank src/styles.css's 32px coarse rule: later, and more specific
  {
    const base = last(`${R} input[type='checkbox']`, 'width', ['@media (pointer: coarse)']) || last(`${R} input[type='checkbox']`, 'width', []);
    const twin = last(`body.is-phone ${BOX}`, 'width', LANDSCAPE);
    ok(base && twin && twin.line > base.line, 'the landscape Excl. box rule comes after the base checkbox size rules');
  }
  // portrait and landscape twins carry the same declarations
  for (const [a, b] of [[TICK, `body.is-phone ${TICK}`], [BOX, `body.is-phone ${BOX}`]]) {
    const pa = rules.find(r => JSON.stringify(r.context) === JSON.stringify([PORTRAIT]) && r.selectors.includes(a));
    const pb = rules.find(r => JSON.stringify(r.context) === JSON.stringify(LANDSCAPE) && r.selectors.includes(b));
    ok(pa && pb && pa.decls.map(d => d.prop + ':' + d.value).join(';') === pb.decls.map(d => d.prop + ':' + d.value).join(';'),
      `the Excl. tick rule "${a.replace(R + ' ', '')}" has a landscape twin with the same declarations`);
  }
  // the markup half: the cell wraps the box in the label the CSS sizes
  const txSrc = fs.readFileSync(path.join(ROOT, 'src/views/transactions.js'), 'utf8');
  // `i` is the row's position, which the cell's focus key is built from (dom.js refocus).
  const cell = /function excludedCell\(item, mark, i\) \{[\s\S]*?\n  \}\n/.exec(txSrc);
  ok(cell && /el\('label', \{ class: 'tbl-tick' \}, el\('input', \{ type: 'checkbox'/.test(cell[0]),
    "views/transactions.js excludedCell wraps the non-parent checkbox in <label class='tbl-tick'>");
  ok(cell && /'aria-label': i18n\.t\('tx\.aria\.exclude'/.test(cell[0]) && /onchange: e => \{ r\.excluded = e\.target\.checked; mark\(\); \}/.test(cell[0]),
    'and keeps the input\'s own aria-label and change handler exactly');
  // desktop: the label is display:contents (no box), asserted for the whole table family in phone-tables-css
  ok(rules.some(r => r.context.length === 0 && r.selectors.includes(`${R} .tbl-tick`) && r.decls.some(d => d.prop === 'display' && d.value === 'contents')),
    'on a desktop the .tbl-tick label adds no box (display: contents)');
}

/* ---- 6. ITEM 5: FIELDS DO NOT ZOOM THE PAGE ---------------------------------- */
const COARSE = ['@media (pointer: coarse)'];
for (const sel of ['.form-control', '.form-select', '.category-select', '.acct-search input', '.src-name-input', 'textarea']) {
  const s = sel === 'textarea' ? `${R} textarea` : `${R} ${sel}`;
  want(s, 'font-size', COARSE, v => px(v) >= 16, 'be at least 16px on a touch screen (iOS zooms the page on focus below it)');
  want(s, 'min-height', COARSE, v => px(v) >= 44, 'be at least 44px tall on a touch screen');
}
want(`${R} .table .form-control`, 'font-size', COARSE, v => px(v) >= 16, 'stay 16px inside a table too (15px zooms exactly like 12px)');
want(`${R} .table .form-control`, 'min-height', COARSE, v => px(v) >= 36, 'be at least 36px inside a table row');
want(`${TX} .table tbody td:nth-child(7) input`, 'font-size', COARSE, v => px(v) >= 16, 'beat the lane rule that set the note field to 14px');
want(`${TX} .tx-filters .form-select-sm`, 'font-size', COARSE, v => px(v) >= 16, 'beat the lane rule that set the filters to 15px');
{
  const c = last(`${R} .form-control`, 'font-size', COARSE), b = last(`${R} .form-control`, 'font-size', []);
  ok(c && (!b || c.line > b.line), 'the coarse field rule comes after the base rules');
}

/* ---- 7. ITEM 6: GUTTERS --------------------------------------------------------- */
for (const s of ['.mini-grid:not(#planEnvelopes)', '.kpi-caveat', '.loan-tabs', '.acct-strip', '.tx-undo', '.bud-shape-note', '.acct-deck', '.plan-free']) {
  want(`${R} ${s}`, 'margin-left', [PORTRAIT], v => px(v) === 14, 'inset 14px (the cards\' own gutter)');
  want(`${R} ${s}`, 'margin-right', [PORTRAIT], v => px(v) === 14, 'inset 14px (the cards\' own gutter)');
}

/* ---- 8. ITEM 7, 10: DASHBOARD ----------------------------------------------------- */
want(`${R} #dashBudget thead th:nth-child(4)`, 'display', [PORTRAIT], v => v === 'none', 'hide the bar column heading');
want(`${R} #dashBudget tbody td:nth-child(4)`, 'display', [PORTRAIT], v => v === 'none', 'hide the bar column cells');
{
  /* A colspan row has ONE cell, at position 1: the selector cannot reach it. */
  const sel = `${R} #dashBudget tbody td:nth-child(4)`;
  ok(!rules.some(r => r.selectors.some(s => /#dashBudget/.test(s) && /td(\[colspan\]|:first-child|:nth-child\(1\))/.test(s)) && r.decls.some(d => d.prop === 'display' && d.value === 'none')),
    `${sel} must not be written so a colspan row (group bar, empty line) could be hidden`);
}
want(`${R} .donut-legend .dl-delta`, 'width', [PORTRAIT], v => v === 'auto', 'size to its content (it was a fixed 84px with nowrap, and overflowed on 7-digit values)');
want(`${R} #heroCard .hero-num`, 'white-space', [PORTRAIT], v => v === 'nowrap', 'never break inside a number');

/* ---- 9. ITEM 8: THE CLOSED DRAWER ------------------------------------------------- */
want(`${R} .app-drawer:not(.open)`, 'box-shadow', [PORTRAIT], v => v === 'none', 'paint no shadow while closed');
ok(rules.some(r => r.selectors.includes(`${R} .app-drawer`) && r.decls.some(d => d.prop === 'box-shadow' && d.value !== 'none')),
  'the base drawer still has its shadow, for the open state (this fix is a :not(.open) override, not a deletion)');

/* ---- 10. ITEM 9: TITLES ------------------------------------------------------------ */
want(R, '--st-title', [PORTRAIT], v => { const n = px(v); return n >= 32 && n <= 34; }, 'step the page title down to 32-34px');
want(`${R} .financial-period-banner-title`, 'overflow-wrap', [PORTRAIT], v => v === 'break-word', 'break a word that is wider than the column instead of being clipped');

/* ---- 11. ITEM 11: CONTRAST (tokens, no hex) --------------------------------------- */
want(`${R} .bud-total-left .bud-total-n`, 'color', [PORTRAIT], v => v === 'var(--text-muted)', 'use --text-muted (3.77:1 -> 7.1:1 on the dark tile)');
want(`${R}.bud-dark .ei-tick.done`, 'color', [PORTRAIT], v => v === 'var(--ink-on-accent)', 'use --ink-on-accent (white on the dark emerald was 2.54:1)');
want(`${R}:not(.bud-dark) .kind`, 'color', [PORTRAIT], v => v === 'var(--text-muted)', 'use --text-muted (the light-theme accent on a tint was 3.3:1)');

/* ---- 12. ITEM 12: THE BUDGET TOTALS BAND --------------------------------------------- */
want(`${R} .bud-totals`, 'grid-template-columns', [PORTRAIT], v => /repeat\(2, minmax\(0, 1fr\)\)/.test(v), 'be two columns on a phone');
want(`${R} .bud-total-left`, 'grid-column', [PORTRAIT], v => v === '1 / -1', 'give the statement figure the full width');
{
  const t = last(`${R} .bud-totals`, 'grid-template-columns', [PORTRAIT]), b = last(`${R} .bud-totals`, 'grid-template-columns', ['@media (max-width: 640px)']);
  ok(t && b && t.line > b.line, 'the phone totals grid comes after budget.css\'s 640px single column (equal specificity, order decides)');
}

{
  const RAIL = `${R} #view-budgets .card-h > .row`;
  want(RAIL, 'display', [PORTRAIT], v => v === 'grid', 'lay the Budget header actions out as a grid');
  want(RAIL, 'grid-template-columns', [PORTRAIT], v => v === 'repeat(2, minmax(0, 1fr))', 'put them two to a row, none wider than its half');
  ok(!last(RAIL, 'overflow-x', [PORTRAIT]), 'and nothing there scrolls sideways (the third button ran off the edge of a 390px screen)');
  want(`${RAIL} > #budSave`, 'order', [PORTRAIT], v => v === '-1', 'put Save first');
}

/* ---- 13. THE LANDSCAPE TWIN OF THE STACKED CARDS --------------------------------------
   Every #txTable / #budTable rule under 600px (src/styles.css and
   transactions.css) has a twin in phone.css at min-width 601px keyed on
   body.is-phone, declaration for declaration. Change a portrait rule and the
   twin has to follow, or a phone on its side gets a different table. */
{
  const key = r => r.decls.map(d => `${d.prop}:${d.value}`).join(';');
  const src = rules.filter(r => fileOf(r.line) !== 'src/statement/phone.css' && fileOf(r.line) !== 'src/statement/phone-tables.css'
    && r.selectors.some(s => /#txTable|#budTable/.test(s)) && r.context[0] === PORTRAIT);
  const twins = phoneRules.filter(r => r.context[0] === LANDSCAPE[0]);
  ok(src.length >= 40, `expected the stacked-card rules under 600px, found ${src.length}`);
  for (const r of src) {
    const want_ = r.selectors.map(s => 'body.is-phone ' + s).join(' | ');
    const hit = twins.find(t => t.selectors.join(' | ') === want_ && key(t) === key(r) && JSON.stringify(t.context.slice(1)) === JSON.stringify(r.context.slice(1)));
    ok(hit, `${locate(r.line)}: "${r.prelude.slice(0, 80)}" has no landscape twin in phone.css (body.is-phone, @media (min-width: 601px)) with the same declarations`);
  }
}

/* ---- 14. iOS 15 floor for what this file added ---------------------------------------- */
{
  const t = phoneSrc.text.replace(/\/\*[\s\S]*?\*\//g, '');
  ok(!/color-mix\(/.test(t) && !/:focus-visible/.test(t) && !/\(\?<[=!]/.test(t) && !/:has\(/.test(t) && !/@container/.test(t),
    'no color-mix, :focus-visible, :has() or container query in phone.css');
  ok(!/#[0-9a-fA-F]{3,8}\b/.test(t), 'no hex colour in phone.css (the palette is tokens only)');
  ok(!/column-gap/.test(t) && !/clip-path/.test(t), 'no column-gap and no clip-path (the scorecard lints both)');
}

/* ---- 15. THE PERIOD LABEL'S WIDTH, WITH THE BOOK SWITCHER SHOWING ---------------------
   The multi-book switcher (ADR 0009) shipped in the top bar's right-hand
   cluster, and the 6.5rem it was held to on a phone came out of the period
   label: the pill is the row's only flex:1 item, its three 44px buttons do not
   shrink, so the label absorbed it — ~0px at 375, ~18px at 393, ~55px at 430
   with a long book name, and "Oct 22 – Nov 21, 2026" broke one word per line
   and spilled out of the 60px bar. No section above mentioned the switcher.

   So the sum is done here, from the rules, the way the 13 Oct audit did it by
   hand: the row is menu | pill | right-hand cluster (the brand is hidden), and
   the label gets whatever the fixed parts leave. The cluster's children are
   read from src/shell.js and each counts unless a rule covering 600px and
   under (the 600px block, or the 900px switcher pair) hides it — the
   `hidden` class is ignored, because the multi-book case is exactly the one
   where the switcher's comes off. The assertion is that the label's width
   with every book visible EQUALS its single-book width: nothing in the phone
   row depends on how many books there are.

   Negative control, run by hand: delete
   `.budget-app-root .topbar .book-switch { display: none; }` from the 900px
   block in src/styles.css. The switcher then counts at its 13rem max-width
   and the label goes negative; this section fails.

   THE TABLET SQUEEZE (2026-11 static review). Between 601 and ~860px the
   brand is back in the row, and a long book name crushed it into the period
   pill (and pushed the avatar off under ~740px). So the switcher moves to the
   drawer at 900px and under, and the two copies' visibility is ONE predicate:
   every condition that hides the top bar copy shows the drawer copy and vice
   versa, checked pair by pair below. */
const SWITCH_AT = '@media (max-width: 900px)';
const eq2 = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), `${m} — ${JSON.stringify(a)} vs ${JSON.stringify(b)}`);
{
  const shell = fs.readFileSync(path.join(ROOT, 'src/shell.js'), 'utf8');
  const cluster = /<div class="ml-auto">([\s\S]*?)\n    <\/div>\n  <\/header>/.exec(shell);
  ok(cluster, 'src/shell.js still has the top bar\'s right-hand cluster (div.ml-auto, last in the header)');
  /* Direct children only: the cluster's own children sit at 6 spaces. */
  const kids = cluster ? [...cluster[1].matchAll(/\n {6}<(\w+) ([^>]*)>/g)].map(m => {
    const cls = (/class="([^"]*)"/.exec(m[2]) || [, ''])[1].split(/\s+/).filter(c => c && c !== 'hidden');
    return { tag: m[1], cls, id: (/id="([^"]*)"/.exec(m[2]) || [, ''])[1] };
  }) : [];
  ok(kids.some(k => k.id === 'bookSwitch') && kids.some(k => k.id === 'topbarAvatar'),
    `the cluster holds the book switcher and the avatar, found ${kids.map(k => '#' + k.id).join(' ')}`);

  /* A child is out of the phone row if a 600px rule scoped to the top bar
     sets display:none on a class it carries. */
  const hiddenOnPhone = k => rules.some(r => [JSON.stringify([PORTRAIT]), JSON.stringify([SWITCH_AT])].includes(JSON.stringify(r.context))
    && r.decls.some(d => d.prop === 'display' && d.value === 'none')
    && r.selectors.some(s => {
      const m = /^\.budget-app-root \.topbar \.([\w-]+)$/.exec(s);
      return m && k.cls.includes(m[1]);
    }));
  const inRow = kids.filter(k => !hiddenOnPhone(k));
  ok(JSON.stringify(inRow.map(k => k.id)) === '["topbarAvatar"]', `found ${inRow.map(k => '#' + k.id).join(' ')} in the row — ` +'at 600px and under the only thing left in the right-hand cluster is the avatar — the book switcher went to the drawer, Import and Report were already in it');

  const val = (sel, prop) => { const d = last(sel, prop, [PORTRAIT]); return d ? d.value : null; };
  const lenOf = v => { const parts = String(v || '').trim().split(/\s+/); return px(parts.length > 1 ? parts[1] : parts[0]); };
  const padX = lenOf(val(`${R} .topbar`, 'padding'));           // phone.css: 0 0.5rem
  const gap = px(val(`${R} .topbar`, 'gap'));                    // phone.css: 0.25rem
  const menu = px(val(`${R} .menu-btn`, 'width'));
  const avatar = px(val(`${R} .topbar-avatar`, 'width'));
  const pillPadX = lenOf(val(`${R} .header-period-pill`, 'padding')); // 0.2rem 0.25rem
  const btn = px(val(`${R} .header-period-pill .pnav-btn`, 'width'));
  ok([padX, gap, menu, avatar, pillPadX, btn].every(n => typeof n === 'number' && n >= 0),
    `every term of the row sum resolves from the 600px rules: pad ${padX}, gap ${gap}, menu ${menu}, avatar ${avatar}, pill pad ${pillPadX}, button ${btn}`);
  ok(val(`${R} .topbar .brand`, 'display') === 'none' && val(`${R} .header-period-pill .pnav-dot`, 'display') === 'none',
    'the brand and the pill\'s dot are out of the phone row (the sum below leaves them out)');
  const PILL_BORDER = 1; // the base pill's `1px solid`; the 600px block does not change it

  /* The cluster's width from the children still in the row. Anything other
     than the avatar would have failed the assertion above, and is counted at
     its declared width so the arithmetic stays honest if that one is ignored. */
  const widthOf = k => k.id === 'topbarAvatar' ? avatar
    : k.cls.includes('book-switch') ? px(String(last(`${R} .book-switch select`, 'max-width', []).value)) : 44;
  const clusterW = ks => ks.reduce((a, k) => a + widthOf(k), 0) + gap * Math.max(0, ks.length - 1);
  const label = (vw, ks) => vw - 2 * padX - menu - clusterW(ks) - 2 * gap - 2 * pillPadX - 2 * PILL_BORDER - 3 * btn;

  const single = inRow.filter(k => k.id !== 'bookSwitch');
  for (const vw of [375, 393, 430]) {
    const withBooks = label(vw, inRow), oneBook = label(vw, single);
    notes.push(`period label at ${vw}px: ${withBooks}px with the switcher showing, ${oneBook}px in a single-book vault`);
    ok(withBooks === oneBook, `at ${vw}px the period label keeps its single-book width (${oneBook}px) with books showing; it got ${withBooks}px`);
    ok(withBooks >= 110, `at ${vw}px the period label has at least 110px (two short lines of "Oct 22 – Nov 21, 2026"); it got ${withBooks}px`);
  }
  ok(label(375, inRow) === 121, `the 375px sum is the audited 121px; got ${label(375, inRow)}px — a rule in the row changed, recheck the label`);

  /* The other half: where it went. The drawer copy is hidden on a desktop
     window, shown at 600px and under and on any phone — but only when not
     .hidden, so single-book mode and the privacy splash still hide it. And
     the top bar copy is hidden on a phone held sideways, where the width rule
     alone would bring it back. */
  ok(rules.some(r => r.context.length === 0 && r.selectors.includes(`${R} .drawer-book`) && r.decls.some(d => d.prop === 'display' && d.value === 'none')),
    'the drawer copy is hidden on a desktop window (base .drawer-book display: none)');
  want(`${R} .topbar .book-switch`, 'display', [SWITCH_AT], v => v === 'none', 'hide the top bar copy at 900px and under (the tablet squeeze)');
  want(`${R} .drawer-book:not(.hidden)`, 'display', [SWITCH_AT], v => v === 'block', 'show the drawer copy at 900px and under, unless .hidden');
  /* One predicate: the set of contexts hiding the top bar copy is exactly the
     set showing the drawer copy, in each selector family (bare and .is-phone). */
  {
    const ctxs = (sel, prop, value) => rules.filter(r => r.selectors.includes(sel) && r.decls.some(d => d.prop === prop && d.value === value))
      .map(r => JSON.stringify(r.context)).sort();
    eq2(ctxs(`${R} .topbar .book-switch`, 'display', 'none'), ctxs(`${R} .drawer-book:not(.hidden)`, 'display', 'block'),
      'the top bar copy is hidden under exactly the conditions the drawer copy is shown (never both hidden, never both shown)');
    eq2(ctxs(`body.is-phone ${R} .topbar .book-switch`, 'display', 'none'), ctxs(`body.is-phone ${R} .drawer-book:not(.hidden)`, 'display', 'block'),
      '… and the same for the .is-phone twins');
    ok(!rules.some(r => r.selectors.some(s => /\.topbar \.book-switch$/.test(s)) && r.decls.some(d => d.prop === 'display' && d.value !== 'none')),
      'no rule shows the top bar copy back under any condition (it is shown only by its base display:flex)');
  }
  want(`body.is-phone ${R} .drawer-book:not(.hidden)`, 'display', [], v => v === 'block', 'show the drawer copy on a phone in either orientation, unless .hidden');
  want(`body.is-phone ${R} .topbar .book-switch`, 'display', [], v => v === 'none', 'hide the top bar copy on a phone held sideways too');
  ok(!rules.some(r => r.selectors.some(s => /\.drawer-book$/.test(s)) && r.decls.some(d => d.prop === 'display' && d.value !== 'none')),
    'no rule shows the bare .drawer-book — only .drawer-book:not(.hidden), or it would show through .hidden in single-book mode');

  /* Notes 1-4 of the same review, so they do not come back. */
  want(`${R} .book-switch select`, 'font-size', COARSE, v => /^max\(16px,/.test(v) || px(v) >= 16, 'be at least 16px on a touch screen — the (0,2,1) switcher rule otherwise beats phone.css\'s 16px anti-zoom select rule');
  {
    const c = last(`${R} .book-switch select`, 'font-size', COARSE), d = last(`${R} .book-switch-drawer select`, 'font-size', []);
    ok(c && d && c.line > d.line, 'the coarse switcher size comes after the drawer copy\'s 14px (equal specificity, order decides)');
  }
  want(`${R} .book-switch select`, 'min-height', [], v => /^0(px)?$/.test(v), 'not inherit the coarse 44px min-height: the select fills its pill, it does not overflow it');
  want(`${R} .book-switch select`, 'appearance', [], v => v === 'none', 'draw no native arrow (iOS can paint none with the border stripped) — the plugin draws a chevron');
  ok(/data-ico="chevron-down"/.test(cluster ? cluster[1] : '') && (shell.match(/class="ico book-switch-chev" data-ico="chevron-down" aria-hidden="true"/g) || []).length === 2,
    'both switcher copies carry the aria-hidden chevron-down slot');
  ok(!rules.some(r => r.selectors.some(s => /\.book-switch:focus-within/.test(s))),
    'no :focus-within ring on the switcher (it rang on every tap and stayed while iOS kept the select focused)');
  ok(rules.some(r => r.selectors.includes(`${R} .book-switch select:focus-visible`)), 'the switcher rings on :focus-visible instead');
  for (const dead of [`${R} .book-switch .ico`, `${R} .book-switch select`, `${R} .book-switch`]) {
    ok(!last(dead, 'display', [PORTRAIT]) && !last(dead, 'max-width', [PORTRAIT]), `the old 600px squeeze rule on "${dead.replace(R + ' ', '')}" is gone (dead now that the copy is hidden there)`);
  }
}

for (const n of notes) console.log(n);
if (failures.length) {
  console.log(`FAIL — phone-375: ${failures.length} of ${checks} checks\n  - ${failures.join('\n  - ')}`);
  process.exit(1);
}
console.log(`PASS — phone-375: ${checks} checks (Transactions card padding scoped, header rail, 12px floor, 44px targets, 16px fields, gutters, ` +
  'dashboard column, closed drawer, titles, contrast, totals band, landscape twins, no !important).');
