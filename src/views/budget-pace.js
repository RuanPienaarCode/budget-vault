'use strict';
/* Spending against "your usual" on the Budget page (4 Dec 2026).

   Two things, both drawn from figures the app already prints elsewhere:

     - a bar under every spending category: this period's actual so far
       (budgetVsActualRows — the Budget page's own Actual column) against the
       average of the periods before it, with a tick for what was usually spent
       by the same day;
     - "Spending this period", after the top tiles: the Dashboard's "Spending
       trend" chart turned on its side — x is each day of THIS period, the line
       is the "Total spent" card's figure on that day (budgetSpentByDay), the
       dashed line is the same figure averaged over the earlier periods, and
       the blue line is last period.

   What to SAY and where to DRAW is src/spend-pace.js (pure, tested on its
   own); this file only fetches the figures and builds the elements. It never
   writes anything but the chart's range choice. */
const { el, refocus } = require('../dom');
const i18n = require('../i18n');
const { todayIso } = require('../dates');
const C = require('../chart');
const { mean, paceVerdict, paceBar, pageScale, comparePeriods, sameDayIn, usualLine } = require('../spend-pace');

/* The choices offered for "usual": how many earlier periods it averages. */
const TREND_RANGES = ['3m', '6m', '1y'];
const RANGE_PERIODS = { '3m': 3, '6m': 6, '1y': 12 };

function createBudgetPace(ctx) {
  const days = (a, b) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000);
  const whole = v => ctx.money(Math.round(v), 0);
  /* What a row really spent: an assume-spent row carries its provision as
     `actual`, with its real spend beside it. */
  const spentOf = r => (r ? (r.realSpend != null ? r.realSpend : r.actual) : 0);

  /* The earlier periods "usual" is made of (spend-pace.js comparePeriods):
     finished ones the vault holds transactions for — periodSpend's count is
     the Dashboard trend's own `covered` test. */
  const earlierPeriods = (p, n) => comparePeriods({
    period: p, n, shiftPeriod: ctx.shiftPeriod, periodRange: ctx.periodRange,
    covered: q => ctx.periodSpend(q, null).count > 0, today: todayIso(),
  });

  /* "Sep–Nov" — the year only when the span straddles one. */
  function spanText(prev) {
    if (!prev.length) return '';
    const yearOf = s => (String(s).match(/[’']\d{2}$/) || [''])[0];
    const bare = s => String(s).replace(/\s*[’']\d{2}$/, '');
    const a = ctx.periodShortLabel(prev[prev.length - 1]), b = ctx.periodShortLabel(prev[0]);
    if (prev.length === 1) return bare(b);   // as the span does: "Nov", not "Nov ’26"
    return yearOf(a) === yearOf(b) ? `${bare(a)}–${bare(b)}` : `${a}–${b}`;
  }

  /* Where this period stands today. A period entirely behind us is "closed":
     its bars say "under", never "left", and carry no pace tick. One not yet
     begun (next month, opened to plan it) has spent nothing to compare —
     `future`, and neither the bars nor the chart are drawn for it. */
  function clock(p) {
    const { start, end } = ctx.periodRange(p);
    const today = todayIso();
    const running = today >= start && today <= end;
    const length = days(start, end) + 1;
    return { start, end, today, running, future: today < start, length,
      elapsed: running ? days(start, today) : null,
      share: running ? (days(start, today) + 1) / length : 1 };
  }

  /* ------------------------------ the bars ------------------------------
     `rowOf` is the Budget page's own Map<category, budgetVsActualRows row>
     over the unsaved draft, and `rows` the draft itself — the earlier periods
     are asked over THIS period's categories, so a category added this month
     still gets its history. */
  function categoryBars(p, rows, rowOf) {
    const ck = clock(p);
    if (ck.future) return () => null;
    const prev = earlierPeriods(p, 3);
    const span = spanText(prev);
    const back = prev.map(q => new Map(ctx.budgetVsActualRows(q, { rows }).map(r => [r.cat, r])));
    /* "Usual by today": what was REALLY spent by the same day of each earlier
       period, not the average spread evenly — on this period's last day, the
       whole of each (sameDayIn), as the chart's usual line counts it. */
    const lastDay = ck.running && ck.elapsed === ck.length - 1;
    const toDate = ck.running ? prev.map(q => ctx.periodSummary(q, sameDayIn(ctx.periodRange(q), ck.elapsed, lastDay))) : [];
    const figures = new Map();
    for (const [cat, r] of rowOf) {
      /* Spending rows only (period.js budgetBucket): income is not spent,
         and saving more than usual into a savings or investment envelope is
         not overspending — the chart's total leaves those out too. */
      if (ctx.budgetBucket(r.type) !== 'spend') continue;
      const hist = back.map(m => spentOf(m.get(cat)));
      const pace = ck.running && toDate.length ? mean(toDate.map(s => -((s.byCat || {})[cat] || 0))) : null;
      const fixed = (ctx.S.categories || []).find(c => c.name === cat)?.fixed === true;
      const cur = spentOf(r);
      const verdict = paceVerdict({ cur, hist, pace, running: ck.running, fixed });
      if (verdict) figures.set(cat, { cur, hist, pace, verdict });
    }
    /* One rand scale for every bar on the page: lengths compare across
       categories, not only within one (spend-pace.js pageScale). */
    const scale = pageScale([...figures.values()].map(f => ({ cur: f.cur, avg: f.verdict.avg })));
    /* A fresh element per call: the desktop row and the phone card each hold
       their own copy (only one is ever shown — see budget.css). */
    return cat => {
      const f = figures.get(cat);
      return f ? bar(f, span, ck, scale) : null;
    };
  }

  function bar({ cur, hist, pace, verdict }, span, ck, scale) {
    const { state, avg, diff } = verdict;
    const g = paceBar({ cur, avg, pace, share: ck.share, running: ck.running, scale });
    const tone = state === 'over' ? ' is-over' : state === 'ahead' ? ' is-ahead' : '';
    const track = el('div', { class: 'bud-pace-bar', role: 'img', 'aria-label': i18n.t('bud.pace.aria', { spent: whole(cur), avg: whole(avg) }) });
    track.append(el('div', { class: `bud-pace-fill${tone}`, style: `width:${g.fill.toFixed(2)}%` }));
    if (g.over) track.append(el('div', { class: 'bud-pace-overfill', style: `left:${g.over.left.toFixed(2)}%;width:${g.over.width.toFixed(2)}%` }));
    if (g.paceAt !== null) {
      track.append(el('div', { class: `bud-pace-tick${g.paceOnFill ? ' on-fill' : ''}`, style: `left:${g.paceAt.toFixed(2)}%`,
        title: i18n.t('bud.pace.paceTip', { amount: whole(pace) }) }));
    }
    track.append(el('div', { class: 'bud-pace-avg', style: `left:${g.avgAt.toFixed(2)}%` }));
    const said = state === 'level' ? i18n.t('bud.pace.level')
      : state === 'ahead' ? i18n.t('bud.pace.ahead', { amount: whole(pace) })
        : i18n.t(`bud.pace.${state}`, { amount: whole(diff) });
    return el('div', { class: 'bud-pace', title: hist.slice().reverse().map(whole).join('  ·  ') },
      track,
      el('div', { class: 'bud-pace-meta' },
        el('span', { class: 'bud-pace-line' }, i18n.t('bud.pace.line', { spent: whole(cur), avg: whole(avg), span })),
        el('span', { class: `bud-pace-said${tone}` }, said)));
  }

  /* ------------------------------ the chart ------------------------------ */
  function trendRangeKey() {
    const k = ctx.plugin && ctx.plugin.settings && ctx.plugin.settings.budgetTrendRange;
    return TREND_RANGES.includes(k) ? k : '3m';
  }

  function trendData(p, n, rows) {
    const prev = earlierPeriods(p, n);
    const ck = clock(p);
    const L = ck.length;
    const upTo = ck.running ? ck.elapsed : L - 1;
    const dates = [];
    for (let k = 0; k < L; k++) dates.push(sameDayIn(ck, k, false));
    const mine = ctx.budgetSpentByDay(p, dates.slice(0, upTo + 1), { rows });
    const earlier = prev.map(q => {
      const r = ctx.periodRange(q);
      return ctx.budgetSpentByDay(q, dates.map((_, k) => sameDayIn(r, k, k === L - 1)));
    });
    const usual = usualLine(earlier);
    const pts = dates.map((date, k) => ({
      k, date, label: ctx.dayLabel(date),
      spent: k <= upTo ? mine[k] : null,
      usual: usual.length ? usual[k] : null,
      last: earlier.length ? earlier[0][k] : null,
    }));
    return { pts, prev, upTo, running: ck.running, end: ck.end };
  }

  /* `rows`: the page's unsaved draft (budgets.js). Guarded here, not by the
     caller, so a redraw from a range pill fails as visibly as the first draw:
     the error in the card, the table and tiles above it untouched. */
  function renderTrend(box, rows) {
    if (!box) return;
    try {
      buildTrend(box, rows);
    } catch (e) {
      console.error('Budget: the spending chart failed to render', e);
      box.empty();
      box.classList.remove('hidden');
      box.append(el('p', { class: 'text-danger' }, i18n.t('dash.err.render', { label: i18n.t('bud.trend.title'), error: e?.message || e })));
    }
  }

  function buildTrend(box, rows) {
    box.empty();
    const p = ctx.S.period;
    /* Nothing spent yet on a period not begun: no card at all. */
    box.classList.toggle('hidden', clock(p).future);
    if (clock(p).future) return;
    const key = trendRangeKey();
    const D = trendData(p, RANGE_PERIODS[key], rows);
    const lastLabel = D.prev.length ? ctx.periodShortLabel(D.prev[0]).replace(/\s*[’']\d{2}$/, '') : '';
    const sw = (style, cls, name) => el('span', {}, el('i', { class: cls, style }), el('span', {}, name));
    const pills = C.rangePills({
      ranges: TREND_RANGES.map(C.rangeFor),
      value: key,
      label: i18n.t('bud.trend.range'),
      onPick: async k => {
        ctx.plugin.settings.budgetTrendRange = k;
        try { await ctx.plugin.saveSettings(); } catch (e) { /* the range in memory still applies; see dashboard.js renderTrend */ }
        renderTrend(box, rows);
        /* The redraw rebuilt the pills with the card (rangePills' own refocus
           looks in the old, detached header), so the pressed pill's new copy
           is handed focus here. */
        refocus(box, `range:${k}`);
      },
    });
    box.append(el('div', { class: 'card-h' },
      el('div', {},
        el('h2', {}, i18n.t('bud.trend.title')),
        el('div', { class: 'sub' }, D.prev.length
          ? i18n.t('bud.trend.sub', { count: D.prev.length, span: spanText(D.prev) })
          : i18n.t('bud.trend.none'))),
      el('div', { class: 'card-h-controls' },
        el('div', { class: 'legend' },
          sw('background:var(--color-success)', '', i18n.t('shell.legend.spent')),
          sw('background:var(--color-danger)', '', i18n.t('bud.trend.legendAbove')),
          sw('background:var(--color-info)', '', i18n.t('bud.trend.legendLast', { period: lastLabel })),
          sw('', 'legend-dash', i18n.t('bud.trend.legendUsual'))),
        pills)));
    const wrap = el('div', { class: 'trend-svg-wrap' });
    box.append(el('div', { class: 'body-pad' }, wrap));
    if (!D.prev.length) return;
    drawTrend(wrap, D);
  }

  function drawTrend(wrap, D) {
    const data = D.pts;
    const W = 1000, H = 300;
    const c = C.themeColors(ctx.root);
    const max = Math.max(1, ...data.flatMap(d => [d.spent || 0, d.usual || 0, d.last || 0])) * 1.12;
    const s = C.scales({ w: W, h: H, count: data.length, max, padB: C.phoneWidth() ? 52 : 40 });
    const { svg, add } = C.createChart({ w: W, h: H, label: i18n.t('bud.trend.aria') });
    const fill = C.areaGradient(add, 'budPaceSpentArea', c.success);
    C.gridlines(add, s, W);
    const sp = data.filter(d => d.spent !== null);
    const above = d => d.spent !== null && d.usual !== null && d.spent > d.usual;
    if (sp.length > 1) add('path', { d: C.areaPath(sp.map(d => [s.x(d.k), s.y(d.spent)]), s.baseline), fill });
    /* Usual: dashed, across the whole period — where a period like this ends. */
    add('polyline', {
      points: data.map(d => `${s.x(d.k)},${s.y(d.usual)}`).join(' '), fill: 'none',
      stroke: 'currentColor', 'stroke-opacity': '0.28', 'stroke-width': '1.5', 'stroke-dasharray': '5 6', 'stroke-linecap': 'round',
    });
    /* Last period: thin blue context, as income is on the Dashboard chart. */
    add('path', {
      d: C.linePath(data.map(d => [s.x(d.k), s.y(d.last)])), fill: 'none', stroke: c.info, 'stroke-opacity': '0.85',
      'stroke-width': '2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round',
    });
    const segs = [];
    for (let i = 1; i < sp.length; i++) {
      const a = sp[i - 1], b = sp[i];
      segs.push(add('line', {
        class: 'trend-seg', x1: s.x(a.k), y1: s.y(a.spent), x2: s.x(b.k), y2: s.y(b.spent),
        stroke: above(a) || above(b) ? c.danger : c.success, 'stroke-width': '2.5', 'stroke-linecap': 'round',
      }));
    }
    /* A dot each week and one on the last day drawn — hollow while running. */
    for (const d of sp) {
      const isLast = d.k === D.upTo;
      if (d.k % 7 !== 0 && !isLast) continue;
      add('circle', { cx: s.x(d.k), cy: s.y(d.spent), r: '5',
        fill: isLast && D.running ? 'none' : c.hole, stroke: above(d) ? c.danger : c.success, 'stroke-width': '2.5' });
    }

    const focusG = add('g', { class: 'trend-focus', 'pointer-events': 'none' });
    const cross = add('line', { y1: s.padT, y2: s.baseline, stroke: 'currentColor', 'stroke-opacity': '0.28', 'stroke-width': '1.5', 'stroke-dasharray': '3 4' }, focusG);
    const halo = add('circle', { r: '11', 'fill-opacity': '0.18' }, focusG);
    const usualMark = add('circle', { r: '3.5', fill: 'currentColor', 'fill-opacity': '0.5' }, focusG);
    const lastMark = add('circle', { r: '4', fill: c.info }, focusG);
    const spentMark = add('circle', { r: '6', fill: c.hole, 'stroke-width': '3' }, focusG);
    const tipBox = el('div', { class: 'trend-tip', role: 'status' });
    const tipHead = el('div', { class: 'trend-tip-head' });
    const row = (cls, name) => {
      const val = el('span', { class: 'trend-tip-val num' });
      const dot = el('i', { class: `trend-tip-dot ${cls}` });
      return { node: el('div', { class: 'trend-tip-row' }, dot, el('span', { class: 'trend-tip-name' }, name), val), val, dot };
    };
    const lastName = D.prev.length ? ctx.periodShortLabel(D.prev[0]) : '';
    const rS = row('is-spent', i18n.t('bud.trend.tipSpent'));
    const rU = row('is-budget', i18n.t('bud.trend.tipUsual'));
    const rL = row('is-income', lastName);
    const tipDelta = el('div', { class: 'trend-tip-delta' });
    tipBox.append(tipHead, rS.node, rU.node, rL.node, tipDelta);
    const gapText = gap => (Math.abs(gap) < 1 ? i18n.t('bud.trend.tipOnUsual')
      : i18n.t(gap > 0 ? 'bud.trend.above' : 'bud.trend.below', { amount: whole(Math.abs(gap)) }));

    function focusAt(i) {
      const d = data[i];
      const has = d.spent !== null;
      const x = s.x(i), y = s.y(has ? d.spent : d.usual);
      const key = above(d) ? c.danger : c.success;
      cross.setAttribute('x1', x); cross.setAttribute('x2', x);
      halo.setAttribute('cx', x); halo.setAttribute('cy', y); halo.setAttribute('fill', key); halo.setAttribute('opacity', has ? '1' : '0');
      spentMark.setAttribute('cx', x); spentMark.setAttribute('cy', y); spentMark.setAttribute('stroke', key); spentMark.setAttribute('opacity', has ? '1' : '0');
      usualMark.setAttribute('cx', x); usualMark.setAttribute('cy', s.y(d.usual));
      lastMark.setAttribute('cx', x); lastMark.setAttribute('cy', s.y(d.last));
      svg.classList.add('is-focus');
      segs.forEach((n, k) => n.classList.toggle('is-on', k === i - 1 || k === i));
      tipHead.textContent = i18n.t('bud.trend.tipDay', { date: d.label, day: i + 1, total: data.length });
      rS.node.classList.toggle('hidden', !has);
      rS.val.textContent = has ? whole(d.spent) : '';
      rS.dot.classList.toggle('is-over', above(d));
      rU.val.textContent = whole(d.usual);
      rL.val.textContent = whole(d.last);
      tipDelta.textContent = has ? gapText(d.spent - d.usual) : i18n.t('bud.trend.tipToCome');
      tipDelta.classList.toggle('is-over', has && d.spent - d.usual >= 1);
      /* Placed in percent of the wrap and anchored inward at both ends —
         the Dashboard chart's readout, see dashboard.js focusAt. */
      const px = (x / W) * 100, low = y < H * 0.42;
      tipBox.style.left = `${px}%`;
      tipBox.style.top = `${(y / H) * 100}%`;
      tipBox.style.transform = `translate(${px < 16 ? '0%' : px > 84 ? '-100%' : '-50%'}, ${low ? '0' : '-100%'})`;
      tipBox.classList.toggle('is-below', low);
      tipBox.classList.add('is-on');
    }
    const clearFocus = () => { svg.classList.remove('is-focus'); for (const n of segs) n.classList.remove('is-on'); tipBox.classList.remove('is-on'); };
    C.trackPoints({ svg, w: W, xs: data.map((d, i) => s.x(i)), onFocus: focusAt, onClear: clearFocus });
    C.axisLabels(add, s, data.map(d => d.label), H);
    wrap.append(svg, tipBox);

    /* Said out loud, not only on hover — a phone reader may never focus a
       point. The last point drawn is today on a running period. */
    const now = data[D.upTo];
    const said = i18n.t('bud.trend.note', {
      spent: whole(now.spent), date: now.label, usual: whole(now.usual),
      gap: gapText(now.spent - now.usual), end: whole(data[data.length - 1].usual),
    });
    wrap.append(el('p', { class: 'text-muted fine-note bud-trend-note' },
      D.running ? `${said} ${i18n.t('bud.trend.running', { date: ctx.dayLabel(D.end) })}` : said));
  }

  return { categoryBars, renderTrend };
}

module.exports = { createBudgetPace, TREND_RANGES };
