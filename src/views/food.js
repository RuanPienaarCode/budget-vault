'use strict';
/* Food — what the grocery receipts say was bought, for the period in the
   header pill.

   The bank says "Checkers R640.00"; this page says that R640.00 was two
   chickens, a honey, three tins of tuna and R40.00 of XTRASAVE. It reads the
   receipt files under Receipts/ (receipt-file.js has the contract) and
   nothing it shows feeds a budget total — the bank line is still the figure
   the Budget and Dashboard count. Which is also why this page can be wrong
   without harm: an unread line, a slip never saved, a product filed under
   the wrong category moves a figure HERE and nowhere else.

   What it argues rather than hides:
     - coverage: how much of the period's Food-typed bank spend has a slip
       behind it — the category totals below describe only that much;
     - a receipt with no bank line yet is listed as such, and links itself
       when the statement arrives (matching is derived on every render).

   Writes: a new receipt file (Add receipt), and re-filing a product — Food
   Items.md plus the Category cell of every receipt carrying it. Each write
   happens in the same interaction, so there is no draft to protect and no
   registerDirty, the same choice views/notes.js records. */

const { opWriterOf } = require('../io');
const { el, kpiTiles, icoEl, caveatChip, tableCells, refocus } = require('../dom');
const { isSplitPart } = require('../tx-role');
const { splitAroundTable } = require('../markdown');
const { SCHEMAS } = require('../table-schema');
const {
  FOOD_ITEMS_FILE, FOOD_CATEGORIES, OTHER, itemKey, parseFoodItemsTable, mergeFoodItems, coverage,
  serializeReceipt, serializeFoodItems, refileReceiptText, receiptPath,
  matchReceipts, foodSummary, receiptPaid, foodTrend, priceChange, versusLastPeriod, findDuplicateReceipt,
} = require('../receipt-file');
const {
  RANGES, rangePills, createChart, scales, gridlines, axisLabels, linePath,
  trackPoints, themeColors, SLICE_PALETTE, phoneWidth,
} = require('../chart');
const { askReceipt } = require('../receipt-modal');
const { foodCategoryKey } = require('../food-category-key');
const { confirmModal } = require('../modal');
// For the accessible names only — the page's visible copy is still English
// (EXPECTED_ENGLISH_ONLY in tests/i18n-render.test.cjs). Namespaced, as
// everywhere in src/.
const i18n = require('../i18n');
/* A category's name on screen; what is stored, filtered and compared is the word itself. */
const catLabel = name => { const k = foodCategoryKey(name); return k ? i18n.t('food.cat.' + k) : name; };

module.exports = function registerFood(ctx) {
  const { S, $, app, plugin, toast, money, readFile, writeFile, fileAt, pathTaken, periodRange, currentPeriod, catType, dateText,
    periodShortLabel } = ctx;

  /* Seeded here for the reason views/notes.js seeds S.noteFilter: the view
     that reads the shape owns it, so it cannot be undefined anywhere the
     loader has not run yet. */
  S.receipts = S.receipts || [];
  S.foodItems = S.foodItems || new Map();
  S.foodFilter = S.foodFilter || { cat: '', q: '' };
  S.foodOpen = S.foodOpen || null;     // the Items row whose price chart is open

  /* Every statement line the bank printed, across every month on disk. Split
     PARTS are left out (tx-role.js, the single door): a part is a category a
     reader drew inside a charge, and no till slip was ever for one. The
     parent keeps the amount the card was charged, which is what a slip's
     total is. */
  function statementLines() {
    const out = [];
    for (const f of Object.values(S.txFiles || {})) {
      f.rows.forEach((r, i) => {
        if (isSplitPart(r) || typeof r.amount !== 'number') return;
        out.push({ key: `${f.label}/${f.month}#${i}`, date: r.date, amount: r.amount, desc: r.desc || '', label: f.label, row: r });
      });
    }
    return out;
  }

  /* All categories a product could be filed under: the starter list, every
     one the household has used, in that order. */
  function categoryChoices() {
    const used = new Set();
    for (const v of S.foodItems.values()) if (v.category) used.add(v.category);
    for (const r of S.receipts) for (const it of r.items) if (it.category) used.add(it.category);
    return [...new Set([...FOOD_CATEGORIES, ...[...used].sort()])];
  }

  /* ------------------------------ render -------------------------------- */
  function renderFood() {
    const { start, end } = periodRange(S.period);
    const lines = statementLines();
    const matches = matchReceipts(S.receipts, lines);
    const sum = foodSummary(S.receipts, start, end);
    const win = foodWindow();
    /* The period before the one in the header, for the Items table's Last
       month column — the same period the header's ‹ arrow would show. */
    const prev = periodRange(ctx.shiftPeriod(S.period, -1));
    const vs = versusLastPeriod(sum, foodSummary(S.receipts, prev.start, prev.end));

    /* Coverage (receipt-file.js has the rule). "Food" is the budget's own
       reading of a line — a Food-typed category, not excluded — so a line
       the Budget page leaves out is left out here too. */
    const matchedKeys = new Set([...matches.values()].map(t => t.key));
    const { spend: foodSpend, covered } = coverage(lines, matchedKeys, start, end,
      t => catType(t.row.cat) === 'food' && !t.row.excluded);

    const tile = kpiTiles($('#foodKpis'));
    tile(i18n.t('food.kpi.spent'), money(sum.spend), 'st-money', i18n.t('food.kpi.receipts', { count: sum.receipts }));
    tile(i18n.t('food.kpi.discounts'), money(sum.saved), sum.saved > 0 ? 'text-success st-money' : 'st-money', i18n.t('food.kpi.discountsSub'));
    tile(i18n.t('food.kpi.healthy'), sum.spend > 0 ? `${Math.round(sum.healthyShare * 100)}%` : '—', '',
      sum.spend > 0 ? i18n.t('food.kpi.healthySub', { amount: money(sum.healthy) }) : i18n.t('food.kpi.noReceipts'));
    /* How much of the period's receipt spend is filed into a real category,
       and how much still sits in Other (blank cells included) — the rand
       figure the By category list cannot be trusted past until it is small. */
    /* st-money only when there IS a figure: the stylesheet shrinks the first
       character of a .st-money value, and on the '—' placeholder that
       character is the dash itself (2026-11-25 audit, VIS-8). */
    tile(i18n.t('food.kpi.categorised'), sum.spend > 0 ? money(sum.categorised) : '—',
      sum.spend > 0 ? (sum.uncategorised < 0.005 ? 'text-success st-money' : 'st-money') : '',
      sum.spend > 0 ? i18n.t('food.kpi.uncatSub', { amount: money(sum.uncategorised), other: catLabel(OTHER) }) : i18n.t('food.kpi.noReceipts'));
    const covTile = tile(i18n.t('food.kpi.covered'), foodSpend > 0 ? `${Math.round((covered / foodSpend) * 100)}%` : '—', '',
      foodSpend > 0 ? i18n.t('food.kpi.coveredSub', { covered: money(covered), spend: money(foodSpend) }) : i18n.t('food.kpi.noFoodSpend'));
    if (foodSpend > 0 && covered < foodSpend - 0.005) {
      covTile.append(caveatChip(i18n.t('food.why.chip'), i18n.t('food.why.body')));
    }

    renderTrend(win);
    renderCategories(sum);
    renderItems(sum, win, vs);
    renderReceipts(matches, start, end);
  }

  function renderCategories(sum) {
    const box = $('#foodCats');
    box.empty();
    if (!sum.byCategory.length) {
      box.append(el('p', { class: 'text-muted food-empty' },
        S.receipts.length ? i18n.t('food.empty.period') : i18n.t('food.empty.none')));
      return;
    }
    const top = sum.byCategory[0].amount || 1;
    for (const c of sum.byCategory) {
      const share = sum.spend > 0 ? c.amount / sum.spend : 0;
      const active = S.foodFilter.cat === c.category;
      /* The press filters the Items table and redraws the whole page, this
         list with it, so the row pressed was destroyed by its own press and
         focus fell to <body> (audit of 11 Nov 2026, task 16). The reader is
         put back on the same category, which now reads pressed — or no longer
         does (dom.js refocus). Keyed by the category's name: the list is
         sorted by spend, and a name is on it once. */
      const row = el('button', {
        type: 'button', class: 'food-cat-row' + (active ? ' is-active' : ''),
        'aria-pressed': active ? 'true' : 'false',
        'data-focus-key': `cat:${c.category}`,
        onclick: () => { S.foodFilter.cat = active ? '' : c.category; renderFood(); refocus(box, `cat:${c.category}`); },
      },
      el('span', { class: 'food-cat-name' }, catLabel(c.category)),
      el('span', { class: 'food-cat-bar', 'aria-hidden': 'true' },
        el('span', { class: 'food-cat-fill', style: `width:${Math.max(2, Math.round((c.amount / top) * 100))}%` })),
      el('span', { class: 'food-cat-amt num' }, money(c.amount)),
      el('span', { class: 'food-cat-pct num text-muted' }, `${Math.round(share * 100)}%`));
      box.append(row);
    }
  }

  /* ------------------------------ over time ------------------------------ */

  /* 3M, 6M, 1Y — what was asked for, and all a receipt history this young can
     honestly fill. The window ends at the period in the header pill, like the
     Dashboard trend, so stepping the pill back steps the chart back. */
  const FOOD_RANGES = RANGES.filter(r => ['3m', '6m', '1y'].includes(r.key));
  /* The most category lines one chart can carry and stay readable; the rest
     are summed into one "Everything else" line so the totals still add up. */
  const MAX_LINES = 6;

  function foodWindow() {
    const range = FOOD_RANGES.find(r => r.key === (plugin.settings || {}).chartFoodRange) || FOOD_RANGES[1];
    /* Period keys straight back from the header pill, NOT trendPeriods: that
       stops at the oldest bank statement, and a household's receipts can
       start long after it — the gap is drawn as a gap either way. */
    const want = ctx.periodsForMonths ? ctx.periodsForMonths(range.months) : range.months;
    const keys = [];
    for (let i = want - 1; i >= 0; i--) keys.push(ctx.shiftPeriod(S.period, -i));
    const periods = keys.map(k => ({ key: k, ...periodRange(k), label: periodShortLabel(k) }));
    return { range, periods, start: periods[0].start };
  }

  function renderTrend(win) {
    const pills = $('#foodTrendRange');
    pills.empty();
    pills.append(rangePills({
      ranges: FOOD_RANGES, value: win.range.key, label: i18n.t('food.aria.range'),
      onPick: async key => {
        plugin.settings.chartFoodRange = key;
        try { await plugin.saveSettings(); } catch (e) { toast(i18n.t('food.err.range', { error: e.message || e }), true); }
        renderFood();
      },
    }));

    const t = foodTrend(S.receipts, win.periods);
    const wrap = $('#foodTrendChart');
    const legend = $('#foodTrendLegend');
    wrap.empty(); legend.empty();
    const coveredCount = t.covered.filter(Boolean).length;
    $('#foodTrendSub').textContent = coveredCount
      ? i18n.t('food.trend.subCovered', { covered: coveredCount, total: win.periods.length })
      : i18n.t('food.trend.sub');
    if (!coveredCount) {
      wrap.append(el('p', { class: 'text-muted food-empty' },
        i18n.t('food.trend.empty')));
      return;
    }

    /* Biggest categories get their own line; the tail is summed. */
    let lines = t.categories.slice(0, MAX_LINES).map(c => ({ name: catLabel(c), values: t.series[c] }));
    if (t.categories.length > MAX_LINES) {
      const rest = t.categories.slice(MAX_LINES);
      lines.push({ name: i18n.t('food.trend.rest'), values: win.periods.map((_, i) =>
        (t.covered[i] ? Math.round(rest.reduce((a, c) => a + t.series[c][i], 0) * 100) / 100 : null)) });
    }
    lines = lines.map((l, i) => ({ ...l, color: SLICE_PALETTE[i % SLICE_PALETTE.length] }));

    const W = 1000, H = 280;
    const max = Math.max(1, ...lines.flatMap(l => l.values.filter(v => v != null))) * 1.12;
    const s = scales({ w: W, h: H, count: win.periods.length, max, padL: 24, padR: 24, padB: phoneWidth() ? 52 : 40 });
    const { svg, add } = createChart({ w: W, h: H,
      label: i18n.t('food.aria.trend', { count: win.periods.length, categories: lines.map(l => l.name).join(', ') }) });
    gridlines(add, s, W);
    axisLabels(add, s, win.periods.map(p => p.label), H);

    /* One path per unbroken run of covered periods, a dot on every covered
       point — with one or two slips saved, the dots ARE the chart. */
    for (const l of lines) {
      let run = [];
      const flush = () => { if (run.length > 1) add('path', { d: linePath(run), fill: 'none', stroke: l.color, 'stroke-width': '2.5', 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }); run = []; };
      l.values.forEach((v, i) => {
        if (v == null) { flush(); return; }
        run.push([s.x(i), s.y(v)]);
        add('circle', { cx: s.x(i), cy: s.y(v), r: '4', fill: l.color });
      });
      flush();
    }
    const guide = add('line', { x1: 0, x2: 0, y1: s.padT, y2: s.baseline, stroke: 'currentColor', 'stroke-opacity': '0', 'stroke-width': '1' });
    wrap.append(svg);

    /* The legend doubles as the readout: it shows the window's totals, and
       the focused period's figures while a point is being inspected — one
       place to read, on a phone as on a desktop. */
    const firstLast = vals => {
      const pts = vals.map((v, i) => [v, i]).filter(([v]) => v != null);
      return pts.length > 1 ? [pts[0][0], pts[pts.length - 1][0]] : null;
    };
    const head = el('div', { class: 'food-legend-head text-muted' });
    legend.append(head);
    const rows = lines.map(l => {
      const val = el('span', { class: 'food-legend-v num' });
      const delta = el('span', { class: 'food-legend-d num' });
      legend.append(el('div', { class: 'food-legend-row' },
        el('span', { class: 'food-legend-dot', style: `background:${l.color}` }), el('span', { class: 'food-legend-n' }, l.name), val, delta));
      return { l, val, delta };
    });
    const showWindow = () => {
      head.textContent = i18n.t('food.legend.window', { range: win.range.label });
      guide.setAttribute('stroke-opacity', '0');
      for (const { l, val, delta } of rows) {
        val.textContent = money(l.values.reduce((a, v) => a + (v || 0), 0));
        const fl = firstLast(l.values);
        delta.className = 'food-legend-d num';
        if (!fl || !fl[0]) { delta.textContent = ''; continue; }
        const pct = Math.round(((fl[1] - fl[0]) / fl[0]) * 100);
        delta.textContent = `${pct > 0 ? '▲ +' : pct < 0 ? '▼ ' : ''}${pct}%`;
        delta.classList.add(pct > 0 ? 'text-danger' : pct < 0 ? 'text-success' : 'text-muted');
      }
    };
    const showPeriod = i => {
      head.textContent = t.covered[i] ? win.periods[i].label : i18n.t('food.legend.noReceipts', { period: win.periods[i].label });
      guide.setAttribute('x1', s.x(i)); guide.setAttribute('x2', s.x(i)); guide.setAttribute('stroke-opacity', '0.25');
      for (const { l, val, delta } of rows) {
        val.textContent = l.values[i] == null ? '—' : money(l.values[i]);
        delta.textContent = '';
      }
    };
    showWindow();
    trackPoints({ svg, w: W, xs: win.periods.map((_, i) => s.x(i)), onFocus: showPeriod, onClear: showWindow });
  }

  /* One product's shelf price at every purchase in the chart window. */
  function priceChart(it, win) {
    const pts = it.prices.filter(p => p.date >= win.start);
    const pc = priceChange(it.prices, win.start);
    const box = el('div', { class: 'food-price-detail' });
    if (!pc) { box.append(el('p', { class: 'text-muted' }, i18n.t('food.price.none', { range: win.range.label }))); return box; }
    /* One whole sentence per outcome — "up", "down" and "no change" move the
       figure to different places in most of the twelve languages. */
    const priceParams = { first: money(pc.first), last: money(pc.last), n: pc.n, range: win.range.label,
      amount: money(Math.abs(pc.change)), pct: `${pc.pct > 0 ? '+' : ''}${Math.round(pc.pct * 100)}%` };
    box.append(el('p', { class: 'food-price-sum' },
      pc.n === 1 ? i18n.t('food.price.once', priceParams)
        : i18n.t(pc.change > 0 ? 'food.price.up' : pc.change < 0 ? 'food.price.down' : 'food.price.same', priceParams)));
    if (pts.length < 2) return box;
    const W = 600, H = 170;
    const lo = Math.min(...pts.map(p => p.amount)), hi = Math.max(...pts.map(p => p.amount));
    const pad = Math.max(1, (hi - lo) * 0.25);
    const s = scales({ w: W, h: H, count: pts.length, max: hi + pad, min: Math.max(0, lo - pad), padL: 20, padR: 20, padT: 18, padB: phoneWidth() ? 48 : 34 });
    const { svg, add } = createChart({ w: W, h: H, cls: 'food-price-svg',
      label: i18n.t('food.aria.price', { name: it.name, first: money(pc.first), last: money(pc.last) }) });
    const c = themeColors(ctx.root);
    gridlines(add, s, W, 3);
    /* Two purchases on one day share one label — "Oct 3, Oct 3" says less. */
    axisLabels(add, s, pts.map((p, i) => (i && pts[i - 1].date === p.date ? '' : dateText(p.date))), H, { maxLabels: 6 });
    add('path', { d: linePath(pts.map((p, i) => [s.x(i), s.y(p.amount)])), fill: 'none', stroke: c.primary || 'currentColor', 'stroke-width': '2.5' });
    pts.forEach((p, i) => {
      const dot = add('circle', { cx: s.x(i), cy: s.y(p.amount), r: '4.5', fill: c.primary || 'currentColor' });
      add('title', {}, dot).textContent = `${dateText(p.date)}: ${money(p.amount)}`;
    });
    box.append(svg);
    return box;
  }

  function renderItems(sum, win, vs) {
    const sel = $('#foodCatFilter');
    const keep = S.foodFilter.cat;
    sel.empty();
    sel.append(el('option', { value: '' }, i18n.t('food.filter.all')));
    for (const c of sum.byCategory) sel.append(el('option', { value: c.category }, catLabel(c.category)));
    sel.value = sum.byCategory.some(c => c.category === keep) ? keep : '';
    if (sel.value !== keep) S.foodFilter.cat = sel.value;
    $('#foodSearch').value = S.foodFilter.q;

    const q = S.foodFilter.q.trim().toLowerCase();
    const rows = sum.items.filter(it =>
      (!S.foodFilter.cat || it.category === S.foodFilter.cat) && (!q || it.name.toLowerCase().includes(q)));
    const body = $('#foodItemsBody');
    body.empty();
    if (!rows.length) {
      body.append(el('tr', {}, el('td', { colspan: '7', class: 'text-muted' },
        sum.items.length ? i18n.t('food.items.noMatch') : i18n.t('food.items.none'))));
      return;
    }
    const cats = categoryChoices();
    /* Each of a row's three controls redraws the page under itself, and says
       where the reader should be afterwards (dom.js refocus). Keyed by the
       PRODUCT (receipt-file.js rowKey), not the row's position: the table is
       sorted by what was spent, and a row is a product once. Re-filing is the
       one press that can take its own row off the page — with the category
       filter on, a product moved to another category is no longer in the list
       — and then the landing is the row that moved up, else the one above,
       else the filter that is hiding it. On that row it is the product's
       NAME, never its category select: on Windows and Linux an arrow key on a
       closed select is a `change`, so a reader arrowing down a list of
       categories would have re-filed the product, been put on the next
       product's select, and re-filed that one with the very next press —
       one product per keystroke, down the page (review of this change). The
       name only opens a price chart. A re-file is several file writes, so a
       reader who has moved on by the time it finishes is left where they
       went: refocus only restores. */
    rows.forEach((it, n) => {
      const after = prefix => [`${prefix}:${it.key}`,
        rows[n + 1] ? `item:${rows[n + 1].key}` : null,
        rows[n - 1] ? `item:${rows[n - 1].key}` : null, sel];
      const catSel = el('select', { class: 'form-select form-select-sm', 'aria-label': i18n.t('food.aria.category', { name: it.name }),
        'data-focus-key': `filed:${it.key}` });
      for (const c of new Set([...cats, it.category])) catSel.append(el('option', { value: c }, catLabel(c)));
      catSel.value = it.category;
      catSel.addEventListener('change', async () => { await refile(it, { category: catSel.value }); refocus(body, after('filed')); });
      const healthyBox = el('input', { type: 'checkbox', 'aria-label': i18n.t('food.aria.healthy', { name: it.name }),
        'data-focus-key': `healthy:${it.key}` });
      healthyBox.checked = !!it.healthy;
      healthyBox.addEventListener('change', async () => { await refile(it, { healthy: healthyBox.checked }); refocus(body, after('healthy')); });
      /* Against last month when it was bought then — the question the
         column beside it asks — else against the start of the chart window,
         so the arrow agrees with the price chart one tap away. Each says
         which it is. */
      const last = it.lastPrice;
      const lm = vs.get(it.key);
      const move = (delta, cls, text) => el('div', { class: `food-price-move ${delta > 0 ? cls[0] : cls[1]}` }, text);
      const priceCell = el('td', { class: 'num' }, money(last));
      const pc = priceChange(it.prices, win.start);
      if (lm && lm.priceChange) {
        priceCell.append(move(lm.priceChange, ['text-danger', 'text-success'],
          `${lm.priceChange > 0 ? '▲' : '▼'} ${i18n.t('food.move.fromLast', { price: money(lm.price) })}`));
      } else if (!lm && pc && pc.change) {
        priceCell.append(move(pc.change, ['text-danger', 'text-success'],
          `${pc.change > 0 ? '▲' : '▼'} ${i18n.t('food.move.fromWindow', { price: money(pc.first), range: win.range.label })}`));
      }
      const spentCell = el('td', { class: 'num' }, money(it.amount));
      if (lm && lm.spentChange) {
        spentCell.append(move(lm.spentChange, ['text-danger', 'text-success'],
          `${lm.spentChange > 0 ? '▲' : '▼'} ${i18n.t(lm.spentChange > 0 ? 'food.move.more' : 'food.move.less', { amount: money(Math.abs(lm.spentChange)) })}`));
      }
      const lastMonthCell = lm
        ? el('td', { class: 'num' }, money(lm.spent), el('div', { class: 'food-price-move text-muted' }, i18n.t('food.move.at', { price: money(lm.price) })))
        : el('td', { class: 'num text-muted' }, '—');
      const open = S.foodOpen === it.key;
      const nameBtn = el('button', {
        type: 'button', class: 'food-item-name', 'aria-expanded': open ? 'true' : 'false',
        'data-focus-key': `item:${it.key}`,
        onclick: () => { S.foodOpen = open ? null : it.key; renderFood(); refocus(body, `item:${it.key}`); },
      }, it.name);
      body.append(el('tr', { class: open ? 'is-open' : '' },
        el('td', {}, nameBtn),
        el('td', {}, catSel),
        el('td', { class: 'food-chk' }, healthyBox),
        el('td', { class: 'num' }, String(it.count)),
        spentCell,
        lastMonthCell,
        priceCell));
      if (open) body.append(el('tr', { class: 'food-item-detail' }, el('td', { colspan: '7' }, priceChart(it, win))));
    });
    /* data-label per cell, so the phone layout can fold each row into a
       card with its own captions (src/styles.css, Food). */
    tableCells($('#foodItemsTable'), [i18n.t('food.col.item'), i18n.t('bud.col.category'), i18n.t('food.col.healthy'), i18n.t('food.col.bought'),
      i18n.t('food.col.spent'), i18n.t('food.col.lastMonth'), i18n.t('food.col.lastPrice')]);
  }

  function renderReceipts(matches, start, end) {
    const body = $('#foodReceiptsBody');
    body.empty();
    const inRange = S.receipts.filter(r => r.date >= start && r.date <= end);
    const unmatchedElsewhere = S.receipts.filter(r => !(r.date >= start && r.date <= end) && !matches.has(r.rel)).length;
    if (!inRange.length) {
      body.append(el('tr', {}, el('td', { colspan: '5', class: 'text-muted' }, i18n.t('food.empty.period'))));
    }
    inRange.forEach((r, n) => {
      const t = matches.get(r.rel);
      const paid = receiptPaid(r);
      const off = r.total != null && Math.round(paid * 100) !== Math.round(r.total * 100);
      const bank = t
        ? el('span', {}, `${t.label} · ${dateText(t.date)}`)
        : el('span', { class: 'text-warning' }, i18n.t('food.bank.none'));
      const totalCell = el('td', { class: 'num' }, money(r.total == null ? paid : r.total));
      if (off) totalCell.append(caveatChip(i18n.t('food.differ.chip'), i18n.t('food.differ.body', { paid: money(paid), total: money(r.total) })));
      body.append(el('tr', {},
        el('td', { class: 'num' }, `${dateText(r.date)}${r.time ? ' ' + r.time : ''}`),
        el('td', {}, r.store),
        totalCell,
        el('td', {}, bank),
        el('td', {}, el('button', { class: 'btn-ghost btn-ghost-sm', 'data-focus-key': `open:${n}`, onclick: () => openReceipt(r, n) },
          icoEl(['file-text', 'file']), i18n.t('food.open')))));
    });
    tableCells($('#foodReceiptsTable'), [i18n.t('tx.col.date'), i18n.t('food.col.shop'), i18n.t('food.col.total'), i18n.t('food.col.bank'), null]);
    $('#foodReceiptsNote').textContent = unmatchedElsewhere
      ? i18n.t('food.receipts.elsewhere', { count: unmatchedElsewhere })
      : '';
  }

  /* `n` is the row's position in the receipts table. Only the vanished-file
     branch redraws, and it takes the row that was pressed off the page: the
     receipt that moved up into its place, else the one above, else Add
     receipt. An Open that opens is left alone — the reader is in the new tab,
     and pulling focus back here would take them out of it. */
  async function openReceipt(r, n) {
    const f = fileAt(r.rel);
    if (!f) {
      await ctx.loadReceipts(); renderFood();
      refocus($('#foodReceiptsBody'), [`open:${n}`, `open:${n - 1}`, $('#foodAdd')]);
      return toast(i18n.t('food.err.gone'), true);
    }
    await app.workspace.getLeaf('tab').openFile(f);
  }

  /* ------------------------------ writing ------------------------------- */

  /* Remember how a product is filed. Written only when it changes, and from
     the file's current bytes (readFile clears io.js's staleness latch), so a
     line the reader added to Food Items.md by hand survives. It survives as
     the ROW it is: the file is read as an ordered list with its extra columns
     (receipt-file.js parseFoodItemsTable), merged into in place, and written
     in the order it was read - a Map keyed by barcode lost a hand-added
     column, collapsed rows sharing a barcode and re-sorted the rest on every
     receipt saved (2026-12 audit). */
  async function rememberItems(items, op = opWriterOf(ctx)) {
    const text = await readFile(FOOD_ITEMS_FILE);
    const { rows, extraCols } = parseFoodItemsTable(text);
    if (!mergeFoodItems(rows, items)) return;
    let lead = null, trail = null;
    if (text) ({ before: lead, after: trail } = splitAroundTable(text, SCHEMAS.foodItems.columns[0].header));
    await op.writeFile(FOOD_ITEMS_FILE, serializeFoodItems(rows, { lead, trail, extraCols }));
  }

  async function addReceipt() {
    /* The slip is typed for the book on screen: the dialog, the receipt write
       and the Food Items write are bound to this load (io.js opWriter). */
    const op = opWriterOf(ctx, { book: true });   // bound to the BOOK, not the exact load: this only creates from what is typed (io.js opWriter({ book: true }))
    const got = await askReceipt(app, { money, foodItems: S.foodItems, categories: categoryChoices() });
    if (!got) return;
    if (op.replaced()) return toast(op.replaced(), true);
    /* The same slip pasted twice used to be kept twice, quietly, as "... 2.md":
       that shop's food spend and item counts doubled and nothing said why
       (audit, 16 Nov 2026). Ask first. The safe answer is the highlighted one
       and Escape is it too; only "Save anyway" writes the second copy. */
    const dup = findDuplicateReceipt(S.receipts, got);
    if (dup) {
      const again = await confirmModal(app, {
        title: i18n.t('food.dup.title'),
        message: i18n.t('food.dup.message', { store: got.store, date: dateText(got.date), total: money(got.total), path: dup.rel }),
        confirmText: i18n.t('rc.saveAnyway'),
        cancelText: i18n.t('food.dup.cancel'),
        primary: 'cancel',
      });
      if (!again) return;
      if (op.replaced()) return toast(op.replaced(), true);
    }
    let rel = receiptPath(got);
    for (let n = 2; pathTaken(rel); n++) rel = receiptPath(got).replace(/\.md$/, ` ${n}.md`);
    try {
      await op.writeFile(rel, serializeReceipt(got));
    } catch (e) {
      return toast(i18n.t('food.err.save', { error: e.message || e }), true);
    }
    /* Two files, two failures. The slip is on disk from here, so a failure of
       the Food Items.md write below must not say it was not saved (it did, in
       one try with the receipt write: the page was never reloaded, the new
       slip was missing from the list, and saving again met the "already saved"
       prompt for a slip the reader had been told was lost - 2026-12 audit).
       The reload comes next either way; the reader hears about the filing
       afterwards, in its own words. */
    let rememberFailed = null;
    try { await rememberItems(got.items, op); } catch (e) { rememberFailed = e; }
    await ctx.loadReceipts();
    /* Jump the header pill to the receipt's own period, so the reader sees
       what they just saved rather than an unchanged page.

       Not while the Budgets page holds unsaved edits: its draft belongs to the
       period on screen and is rebuilt, without a word, the moment the period
       moves (views/budgets.js budgetDraft). The pill's own arrows ask before
       they do that (controller.js makePeriodChanger); a receipt save is not
       the moment to ask, so it leaves the period where it is. The receipt is
       saved either way and the toast says so (audit, 16 Nov 2026). */
    const budgetDraftDirty = typeof ctx.budgetDirty === 'function' && ctx.budgetDirty();
    if (!budgetDraftDirty) S.period = currentPeriod(got.date);
    if (rememberFailed) {
      toast(i18n.t('food.toast.savedNotRemembered', { count: got.items.length, store: got.store, error: rememberFailed.message || rememberFailed }), true);
    } else {
      toast(i18n.t('food.toast.saved', { count: got.items.length, store: got.store }));
    }
    ctx.render();
  }

  /* Re-file one Items row everywhere it appears. A row is a product NAME
     (receipt-file.js rowKey), so it can stand for several barcodes — every
     one of them is remembered and rewritten, or the next receipt carrying
     the other barcode would arrive filed the old way. */
  async function refile(it, change) {
    const category = change.category ?? it.category;
    const healthy = change.healthy ?? it.healthy;
    /* `it` and S.receipts are this load's, and the loop below reads and writes
       one receipt at a time: one load for all of it (io.js opWriter), so a
       reload committing mid-loop stops it instead of re-filing the next book's
       receipts of the same name. */
    const op = opWriterOf(ctx);
    const keys = new Set(it.members.map(itemKey));
    /* Read after the Food Items.md write, where this loop always read it. */
    let targets = [];
    /* How far it got, for the message below: Food Items.md first, then each
       receipt in turn, so a write that fails part-way leaves some re-filed and
       some not, and the reader is owed which. */
    let remembered = false, rewritten = 0;
    try {
      await rememberItems(it.members.map(m => ({ ...m, category, healthy })), op);
      remembered = true;
      targets = S.receipts.filter(r => r.items.some(x => keys.has(itemKey(x))));
      for (const r of targets) {
        let text = await readFile(r.rel);
        if (text == null) continue;
        let changed = false;
        for (const key of keys) {
          const out = refileReceiptText(text, key, change);
          if (out != null) { text = out; changed = true; }
        }
        if (changed) { await op.writeFile(r.rel, text); rewritten++; }
      }
    } catch (e) {
      const why = e.message || e;
      toast(remembered
        ? i18n.t('food.err.refilePartial', { name: it.name, why, done: rewritten, total: targets.length })
        : i18n.t('food.err.refileNone', { name: it.name, why }), true);
    }
    await ctx.loadReceipts();
    renderFood();
  }

  ctx.provide({ renderFood, addFoodReceipt: addReceipt });
};
