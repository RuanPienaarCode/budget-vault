'use strict';
/* Dashboard — hero card, spending-trend SVG, category split, budget-vs-actual. */

const { el, icoEl, longFig, tableCells } = require('../dom');
const { safeSeg } = require('../vault-path');
const { typeOrder, typeRank } = require('../groups');
/* Namespace import: this file binds `t` as a local (`const t = $('#dashBudget')`). */
const i18n = require('../i18n');
const { placeHome, wirePhoneOrder } = require('./phone-order');
const { stalenessSummary, isStale } = require('../reconcile');
const { whatsLeft, printedChain, isSettleCard, statementsStopShort } = require('../committed');
/* How far the statements reach: the health card's own rule and window. */
const { statementReachFor } = require('../health-data');
const { scoreBand, pillarRows, scoreScale } = require('../health-math');
const { gapSentence, yearsNumber, leftOutClause, averagedLine } = require('../health-copy');
const { decimalText } = require('../locale');
const { todayIso, isRealIsoDate } = require('../dates');
const { balanceReadable, printedRemainder, printedParts, usedToneClass, assumedNoteAmount, assumedNames } = require('../figures');
const { worth, cardOverlap, otherCurrencyNet } = require('../worth');
const { owedSummary } = require('../owed-math');
const { currenciesIn, symbolOf, isForeign, splitByCurrency, formatSigned } = require('../currency');
const {
  themeColors, createChart, scales, gridlines, axisLabels, phoneWidth,
  linePath, areaPath, areaGradient, arcPath, tip, trackPoints, distinctColors,
  historicalRanges, rangeFor, rangePills,
} = require('../chart');

/* Shared with views/accounts.js — see share-percents.js for why a donut's
   percentage column is allocated by largest remainder, never rounded per
   slice. Re-exported at the bottom of this file so the donut test keeps
   reading each view's own door. */
const { sharePercents, largestRemainder, sharePercentLabel } = require('../share-percents');
/* The ONE rule for what an assume-spent category's Actual reads. Declared and
   exported by views/budgets.js — the page the flag belongs to — and taken from
   there rather than restated here, because restating it is exactly what went
   wrong: this file's own copy read `assumed ? budgeted : 0` and then SKIPPED
   the transaction pass for the row, DISCARDING real spend. So one Carry
   category budgeted R2 500 against a real R4 000 payment read R4 000 and over
   on the Budget page, and R2 500 and "on budget" in the table below,
   in views/report.js and in both exports — three of the four surfaces telling
   a reader who is R1 500 over that they are fine, because budgetVsActualRows
   is the single source all three read. Required as a MODULE rather than taken
   off ctx, so neither view depends on the other's registration order. */
const { assumedActual } = require('../money-flow');
const { createDashMotion } = require('../dash-motion');
/* The first-steps card above the hero — see the header of first-steps-card.js. */
const { createFirstStepsCard } = require('./first-steps-card');
/* The income row's words ("more than planned" / "still to come" / "received as
   planned") are the Budget page's own, so one row reads the same on both.
   Since the 2026-10-20 audit (D2-05, D1-07) so are every other row's — the
   whole Remaining cell, through remainingText — and the group headings,
   through typeGroupLabel. */
const { remainingText, typeGroupLabel } = require('./budgets');
/* `keeps`/`dropsAnyOf` are the lens row tests — ledger()/LENSES come off ctx (period.js
   provides them), but the predicate itself is a pure module export. */
const { keeps, dropsAnyOf, isRefund } = require('../ledger');
const { printedRows, NO_SUBCATEGORY } = require('../subcategories');
const { poolAccounts } = require('../vocabulary');

module.exports = function registerDashboard(ctx) {
  const { S, $, app, root, plugin, money, toast, fileAt, periodSummary, budgetTotals, budgetUsed, budgetVsActualRows, categorySpendRows, categorySplitBreakdowns, categoryGap, planFigures, bookFigures, periodTitle, rangeTitle, periodMonthName, periodShortLabel, dayLabel, dateText, periodRange, shiftPeriod, currentPeriod, txInPeriod, catType, catAssumeSpent, movedToFunds, accountForLabel, periodsForMonths, trendPeriods, historySpan, elapsedDays, periodSpend, compareTotals, healthSnapshot, locale, ledger, LENSES, periodFigures } = ctx;

  /* Arrival motion — figures count up and glow in their own colour, motes
     float up through the score tile, the bars grow and spark. Decoration over text that is
     already final; see src/dash-motion.js. Getters, so a number-format change
     mid-session is read at the next count. */
  const motion = createDashMotion({ decimal: () => locale().decimal, group: () => locale().thousands });
  const TONE_OF = { 'is-good': 'good', 'is-fair': 'fair', 'is-poor': 'poor' };
  /* Decoration must never cost a card: every motion hook runs through this, so
     a host without querySelector (the guard tests' DOM) or any other throw
     leaves the card exactly as rendered. */
  const decorate = fn => { try { fn(); } catch (e) { /* decoration only */ } };
  const toneOf = node => {
    const hit = Object.keys(TONE_OF).find(c => node.classList && node.classList.contains(c));
    return hit ? TONE_OF[hit] : undefined;
  };

  /* ONE FACT PER LINE (Statement type, Oct 2026). The footnotes under a figure
     used to be a single string joined with ' · '. They are now one block per
     fact, so each reads on its own line under a large figure. A one-character
     separator stays in the DOM between the blocks, hidden by CSS (.fact-sep),
     so a reader that walks the text leaf by leaf (the figures ledger, the
     reconciliation, the guard tests) still sees "2 accounts · 2 unconfirmed".
     The parts, their order and their wording are unchanged. */
  const factLines = parts => {
    const out = [];
    parts.filter(Boolean).forEach((part, i) => {
      if (i) out.push(el('span', { class: 'fact-sep' }, '·'));
      out.push(el('span', { class: 'fact' }, part));
    });
    return out;
  };
  /* longFig — the statement-size step-down for a figure of seven or more
     digits (see .is-long in statement/dashboard.css) — is dom.js's now, shared
     with the Budget page's totals; it was a copy of that one. */

  /* ------------------------------ card guards ---------------------------
     Each card draws behind its own try/catch. Before this the four sections
     were four bare calls in a row, with no catch anywhere between here and
     controller.js's render(): a throw while building the trend took the donut
     and the budget table down with it. Crucially they did not go BLANK — both
     had already been drawn once, so they froze on the previous period's
     picture while the hero above them, built first, updated normally. A chart
     that is frozen but plausible is worse than one that is missing: it reads
     as "the graph doesn't update", so it gets reported as a staleness bug and
     the actual exception is never looked for.

     The message is deliberately on screen and not only in the console. Most of
     this plugin's users are on a phone, where there is no console to open. */
  function guard(sel, label, fn) {
    try {
      fn();
    } catch (e) {
      console.error(`Budget: the ${label} card failed to render`, e);
      /* The recovery gets its own catch. Whatever threw upstairs may well have
         been a DOM call, in which case the same call here throws again — out
         of the catch block, past render(), and the guard that was supposed to
         contain one broken card takes down all four instead. The console line
         above is already away by this point, so the diagnosis survives even
         when nothing can be painted. */
      try {
        const box = $(sel);
        if (!box) return;
        box.empty();
        const msg = i18n.t('dash.err.render', { label, error: e?.message || e });
        // A <p> dropped straight into a <table> is not rendered by any engine,
        // so the one table target gets a row instead.
        box.append(box.tagName === 'TABLE'
          ? el('tbody', {}, el('tr', {}, el('td', { class: 'text-danger', colspan: '5' }, msg)))
          : el('p', { class: 'text-danger', style: 'margin:0' }, msg));
      } catch (inner) {
        console.error(`Budget: the ${label} card could not report its own failure`, inner);
      }
    }
  }
  /* Guarded at the boundary rather than at each call site, because these two
     are also called straight from applyTheme() on a theme flip — where the
     same throw would freeze the same two cards. */
  const guardedTrend = () => guard('#trendChart', 'spending trend', renderTrend);
  const guardedSplit = () => guard('#dashSplit', 'spending split', renderSplit);
  const renderSplitOn = target => guard(target.wrap, 'spending split', () => renderSplit(target));

  const firstStepsCard = createFirstStepsCard(ctx);
  function renderDashboard() {
    /* First, and behind its own guard like every card: a throw in the
       checklist must never cost the reader the hero under it. */
    guard('#firstStepsCard', 'first steps', firstStepsCard.render);
    guard('#heroCard', 'summary', renderHero);
    guard('#healthBody', 'financial health', renderHealth);
    guard('#leftBody', "what's left", renderLeft);
    guardedTrend();
    guardedSplit();
    guard('#dashBudget', 'budget table', renderBudgetTable);
    /* Position last, and in this order: the tiles decide whether the card is
       shown at all, so they run before the caveats that live inside it. Both
       caveats keep their own guard — a throw computing net worth must not cost
       the reader the sentence explaining that the balances are months old. */
    guard('#dashPositionKpis', 'position summary', renderPosition);
    guard('#dashPositionNote', 'double-count note', renderOverlapNote);
    guard('#dashStale', 'balance staleness', renderStale);
  }

  /* ------------------------- financial health ---------------------------
     The hero is this period's budget and What's left is this period's money;
     this card is the household's years — emergency cover, the savings rate,
     the interest bill, and the composite score. All arithmetic lives in
     src/health-math.js; this function only assembles the raw material from
     the ctx helpers that already exist and renders what comes back.

     ANCHORED AT THE CURRENT PERIOD, whatever period is on screen. Every input
     is present tense — the fund is today's balances, the debts are today's
     book, and the averages trail back from now — so paging to March must not
     rewrite the household's readiness. The same reasoning renderLeft applies,
     resolved the opposite way: that card goes inert off the current period
     because its inputs would lie; this one stays live because its inputs
     never consulted the period on screen in the first place.

     TRAILING COMPLETED PERIODS ONLY, deliberately excluding the running one.
     A part-month's income against a whole month's savings target is the
     part-period trap elapsedDays() documents; completed periods are whole
     figures that no longer move. periodsForMonths(6) turns "six months" into
     however many periods that is on this vault's pay cycle. */
  function renderHealth() {
    const card = $('#healthCard');
    const body = $('#healthBody'); body.empty();

    /* One assembly, shared with the Score page — see health-data.js for why
       this is not gathered here. */
    const snap = healthSnapshot();
    const { metrics: H, earmarks, target, debtInterest } = snap;

    const nothing = snap.empty;
    if (card) card.classList.toggle('hidden', nothing);
    if (nothing) return;

    const sub = $('#healthSub');
    if (sub) {
      /* And which periods it did NOT average, and why (NUM-2): the hero of a
         period left out says the same thing about its statements. */
      /* Two lines, not one run: on a phone the joined line wrapped right after
         "August 2026", which read as the period measured (D1). */
      sub.empty();
      sub.append(...[
        H.countedPeriods
          ? averagedLine(i18n.t('dash.health.sub', { count: H.countedPeriods }), snap.averagedPeriods, { nameOf: periodMonthName, rangeTitle })
          : i18n.t('dash.health.subNone'),
        leftOutClause(snap.incompletePeriods, periodMonthName),
      ].filter(Boolean).map(line => el('div', {}, line)));
    }

    /* The score slab is a real <button> that routes to the Score page: a
       summary of a page that argues the number in full, and a reader who wants
       more wants that page, not a popup restating it where they already are.
       No aria-label: the button's own text ("70 financial score steady") already
       reads as the thing being activated, and a label would talk over it. */
    const slab = (cls, value, label, meta, extra) => el('div', { class: `health-fig ${cls} is-link` },
      el('button', { type: 'button', class: 'health-fig-btn', onclick: () => ctx.switchView('score') },
        el('div', { class: 'lv num' }, value),
        el('div', { class: 'll' }, label),
        meta ? el('div', { class: 'lm' }, meta) : '',
        extra || ''));
    /* sharePercentLabel, not a bare Math.round — ISSUE 37. The debt row's own
       fact prints the rand figure this share is OF ("R 148 a month"), so a
       share that rounds to "0%" puts two opposite claims on one line. The same
       helper the budget tiles below already use for the 100% boundary. */
    const pct = r => `${sharePercentLabel(r, locale().decimal)}%`;
    const decimalNumber = (v, places) => decimalText(v, places, locale());

    /* A window where more came out of savings than went in is a real thing to
       report, but not as a negative SHARE — "-19% of income saved" cannot be
       true of anybody. Said the way round it happened. Same rule as the Score
       page's own saving line; see its comment. */
    const drawingDown = H.savingsRate !== null && H.monthlySavings < 0;

    /* Debt's second half. Zero interest with an income to measure against is a
       fact worth its own word — "debt-free" reads as an achievement where "0%"
       reads as a rounding error — but "debt-free" is a claim about the
       household and "none recorded" a claim about the vault; saying the first
       when only the second is known is the one place this line could mislead.
       A THIRD state sits between them: debts are recorded but not one states a
       rate, so what they cost is unknown rather than nothing, and a null
       interest must not fall through to "debt-free" on a household carrying
       R250 000. */
    const debtMeta = debtInterest > 0 ? i18n.t('dash.health.perMonth', { amount: money(debtInterest, 0) })
      : debtInterest === null ? i18n.t('dash.health.debtNoRate')
        : snap.debtsRecorded ? i18n.t('dash.health.debtFree')
          : i18n.t('dash.health.debtNone');

    /* The muted line under each pillar's name: the figures the four old tiles
       carried (cover, saving rate, interest share), plus the two the card never
       showed (spending, net worth), worded as the Score page words them. Driven
       by the METRICS, not by whether the pillar is in the breakdown: a vault can
       have a real cover figure and still too little else to score, and the row
       should say what it can. Where the figure is null the line says why. */
    const factFor = key => {
      if (key === 'reserves') {
        if (H.months !== null) {
          /* The separator between the whole and fractional digit comes from
             the country profile (decimalText), not from toFixed(): toFixed(1)
             always writes a literal '.', right for en-US and wrong for the
             default za profile (","), and every OTHER number here is money. */
          return i18n.t('dash.health.fact.reserves', {
            count: target, months: decimalNumber(H.months, 1), amount: money(earmarks.total, 0),
          });
        }
        /* `months` goes null in two different situations that needHistory used
           to say the same thing about: no counted trailing period at all
           (genuinely no income history yet), or counted periods with essential
           spend of EXACTLY ZERO in every one (every category typed something
           other than essential) — not a history problem; more months would not
           fix it. Told apart on H.countedPeriods rather than re-derived. */
        return !earmarks.any ? i18n.t('dash.health.setup')
          : H.countedPeriods > 0 && H.monthlyEssential === 0 ? i18n.t('dash.health.noEssential')
            : i18n.t('dash.health.needHistory');
      }
      if (key === 'saving') {
        if (H.savingsRate === null) { return i18n.t('dash.health.needHistory'); }
        return drawingDown
          ? i18n.t('dash.health.savingDown', { amount: money(Math.abs(H.monthlySavings), 0) })
          : i18n.t('dash.health.fact.saving', { pct: pct(H.savingsRate), amount: money(H.monthlySavings, 0) });
      }
      if (key === 'debt') {
        return H.interestShare !== null
          ? `${i18n.t('dash.health.fact.debt', { pct: pct(H.interestShare) })} · ${debtMeta}`
          : debtMeta;
      }
      if (key === 'spending') {
        /* Fixed bills and budget used, in the Score page's own words
           (score.now.*). The household-income base is named because both shares
           divide by it, not by the budget income the saving line uses. */
        const bits = [];
        if (H.fixedShare !== null) { bits.push(i18n.t('score.now.fixedHousehold', { pct: pct(H.fixedShare) })); }
        if (H.budgetUsed !== null) { bits.push(i18n.t('score.now.budget', { pct: pct(H.budgetUsed) })); }
        if (!bits.length && H.consumptionShare !== null) {
          bits.push(i18n.t('score.now.allSpendHousehold', { pct: pct(H.consumptionShare) }));
        }
        return bits.length ? bits.join(' · ') : i18n.t('dash.health.needHistory');
      }
      return H.netWorthMultiple !== null
        ? i18n.t('dash.health.fact.wealth', { amount: money(H.netWorth || 0, 0), times: yearsNumber(H.netWorthMultiple, locale()) })
        : i18n.t('dash.health.needHistory');
    };

    /* Where each row goes. Reserves and saving keep the pages the old tiles
       routed to (the Accounts page is where `emergency_fund:` is set; the saving
       rate is read off contributions into savings accounts, where a household
       goes to act on it), debt its own page. Spending goes to Budget, where the
       fixed-bill toggle that feeds a third of it lives; what you own to Savings,
       where net worth's moving parts are (the Score page's GAP_DESTS agrees on
       that one). */
    const ROW_TO = { reserves: 'accounts', saving: 'savings', debt: 'debts', spending: 'budgets', wealth: 'savings' };
    const BAR_TONE = { good: '', fair: ' bg-warning', poor: ' bg-danger' };
    const clampPct = v => Math.max(0, Math.min(100, v * 100)).toFixed(1);

    /* The facts start with a figure or a lowercase fragment shared with the
       Score page ("fixed bills 48% of household income"); under a bold name
       they read as a line of their own, so the first letter is raised. */
    const sentenceCase = text => (text ? text.charAt(0).toLocaleUpperCase() + text.slice(1) : text);

    const bd = snap.breakdown;
    const row = r => {
      const name = i18n.t(`dash.health.why.name.${r.key}`);
      /* The bar is a picture of the points: its TRACK is as long as the pillar
         is worth (so the reader sees where the missing points went), its fill is
         the share of those points earned. role="img" with the same words the
         Score page's rail uses, so the figure is not only colour and length. */
      const bar = r.measured
        ? el('div', {
          class: 'cat-bar health-track', role: 'img', style: `width:${clampPct(r.track)}%`,
          'aria-label': i18n.t('score.gap.railAria', { name, points: r.shownPoints, max: r.shownMax }),
        }, el('i', { class: `cat-bar-fill${BAR_TONE[r.tone]}`, style: `width:${clampPct(r.at)}%` }))
        : el('div', {
          class: 'cat-bar health-track is-empty', role: 'img', style: `width:${clampPct(r.track)}%`,
          'aria-label': i18n.t('dash.health.pillarUnmeasured', { name }),
        });
      return el('button', {
        type: 'button', class: `health-row${r.measured ? '' : ' is-unmeasured'}`, 'data-pillar': r.key,
        onclick: () => ctx.switchView(ROW_TO[r.key]),
      },
      el('div', { class: 'hr-name' },
        el('b', {}, name),
        el('span', { class: 'hr-fact' }, sentenceCase(factFor(r.key))),
        /* The over-claim, argued rather than corrected: the cover figure
           already capped at what the account holds, so the claim itself must
           stay visible or the reader has no way to know their instruction was
           not followed. */
        r.key === 'reserves' && earmarks.over.length
          ? el('span', { class: 'hr-fact hr-over text-danger' }, i18n.t('dash.health.over', { name: earmarks.over[0].name }))
          : ''),
      el('div', { class: 'hr-bar' }, bar),
      /* "—", not "0": a pillar the vault cannot measure has not earned nothing. */
      r.measured
        ? el('div', { class: 'hr-pts num' }, el('b', {}, String(r.shownPoints)), ` / ${r.shownMax}`)
        : el('div', { class: 'hr-pts num' }, el('b', {}, '—')));
    };

    /* One band lookup for the colour AND the word — health-math owns the
       thresholds, so the slab, its scale and the Score page cannot disagree
       about whether 79 is steady. */
    const BAND_TONE = { strong: 'is-good', steady: 'is-fair', attention: 'is-poor' };
    const band = H.score ? scoreBand(H.score.value) : null;
    /* The scale under "steady": the three bands as wide as the stretch of 0-100
       each covers, the one the score is in lit, a marker at the score. Inside the
       button so the whole slab is one target, and hidden from assistive tech —
       the band word above it says the same thing in words. */
    const scale = H.score ? scoreScale(H.score.value) : null;
    const bandScale = scale
      ? el('div', { class: 'health-band', 'aria-hidden': 'true' },
        el('div', { class: 'band-bar' },
          ...scale.zones.map(z => el('span', { class: z.on ? 'on' : '', style: `flex:${z.span}` })),
          el('b', { style: `left:${scale.at}%` })),
        el('div', { class: 'band-l' },
          ...scale.zones.map(z => el('span', { style: `flex:${z.span}` }, i18n.t(`dash.health.${z.key}`)))))
      : '';
    const scoreTile = H.score
      ? slab(`${BAND_TONE[band]} is-score`, String(H.score.value),
        i18n.t('dash.health.score'), i18n.t(`dash.health.${band}`), bandScale)
      : slab('is-score', '—', i18n.t('dash.health.score'), i18n.t('dash.health.needHistory'));

    /* "Most points lost" names the biggest loss the breakdown found, with the
       Score page's own sentence for what to do about it; `drag` is null when
       every measurable pillar is already full, and a line naming a "biggest
       drag" that costs nothing would be a lie, so that case congratulates. */
    const drag = bd && bd.drag;
    const dragLine = !bd ? ''
      : drag
        ? el('p', { class: 'health-drag' },
          el('b', {}, i18n.t('dash.health.drag', {
            name: i18n.t(`dash.health.why.name.${drag.key}`), lost: drag.shownLost, max: drag.shownMax,
          })),
          ' ', gapSentence(drag.gap, { money, target }))
        : el('p', { class: 'health-drag is-clear' }, i18n.t('dash.health.dragNone'));

    const panel = el('div', { class: 'health-panel' },
      el('div', { class: 'health-panel-head' },
        el('span', {}, H.score ? i18n.t('dash.health.panel.title', { score: H.score.value }) : i18n.t('dash.health.score')),
        el('span', {}, i18n.t('dash.health.panel.points'))),
      ...pillarRows(bd).map(row),
      dragLine);

    /* The conclusion leads, then the five parts it is drawn from. */
    body.append(el('div', { class: 'health-split' }, scoreTile, panel));

    decorate(() => {
      const tone = toneOf(scoreTile);
      const ms = motion.count(scoreTile.querySelector('.lv'), { key: 'health-0', tone });
      /* The motes keep floating for as long as there is a score on screen,
         not only while it lands: they start 60% into the count when there is
         one, at once when the figure did not move. */
      if (H.score) motion.float(scoreTile, { delay: Math.round((ms || 0) * 0.6), key: 'score', loop: true });
      if (ms) motion.flash(scoreTile, tone, { cls: 'bud-ring', delay: ms, key: 'score' });
    });
  }

  /* ROWS THIS PAGE COULD NOT PLACE, said out loud wherever an implied balance
     is printed.

     reconcile() (src/reconcile.js) counts every row whose date names no day —
     `2026-13-05` is the ordinary day/month-swap typo, `2026-02-30` a
     month-length slip, "end of June" what a person types into a column
     nothing validated — and reports the count as `unreadable` on every
     row-walking verdict. It cannot PLACE those rows: putting them in `since`
     would fold money of unknown date into an offer the reader can accept in
     one tap, and putting them in `ahead` is the bug that made this class of
     row invisible in the first place. So they are counted and handed back.

     Counted is not disclosed. Both implied-balance surfaces on this page —
     the "what's left" cash chain and the position tile's drift note — were
     still printing figures those rows are absent from, with nothing beside
     either saying so. currency.js:14 forbids the identical omission for a
     foreign account, and CLAUDE.md states the general rule: the app argues,
     it never silently corrects. src/acct-status.js already enforces the
     refusal on the Accounts page; this is the same refusal on the page a
     reader actually lands on.

     THE SENTENCE ITSELF IS NOT MINE TO WRITE, AND THIS IS THE SEAM.
     `acct.deck.why.unreadable` is the Accounts page's own wording for this
     state, written for its decision deck and carried in all twelve tables in
     src/lang/. It is BORROWED rather than reworded here, and the choice
     between it and the drawer's `acct.drawer.recon.unreadable` came down to
     the count: this caveat's whole job is to say HOW MANY rows a figure is
     missing, and the drawer's sentence ("this figure cannot be checked
     against your transactions yet") deliberately does not carry one, because
     the drawer is already showing the reader the account those rows are in.
     The Dashboard is not. Two sentences for one state would also be the
     shape this repo keeps tripping on, one register up from the arithmetic.

     IT PRINTS NOTHING RATHER THAN A RAW KEY when no table carries the
     sentence. That is not hypothetical caution: a translation lookup returns
     the KEY ITSELF for a miss — deliberately, so a gap is greppable in a bug
     report rather than blank — and a key present in one language renders its
     own dotted name on screen in the other eleven, which is what
     tests/i18n-render.test.cjs's first assertion exists to stop. A missing
     caveat is a known gap; a visible `acct.deck.why.unreadable` in the middle
     of a card is a defect in every language including English. Both branches
     are driven in tests/dash-unreadable-dates-disclosed.test.cjs, which also
     asserts the English table actually carries the key today — so a rename in
     the Accounts lane turns up as a red suite rather than as a caveat that
     quietly stopped appearing.

     The key is held in a const rather than written inline because
     tests/i18n.test.cjs's invariant 6 scans src/ for a translation call whose
     first argument is a string LITERAL and requires every key it finds to
     exist in lang/en.js. That check is right for a call site that must have
     its key; here the whole contract is that the call site survives the key
     being absent, so it is the test above that owns the guarantee instead.
     The scan is a regex over the file's raw TEXT, incidentally, so writing
     the literal pattern out even inside this comment tripped it once already.
     Params: { count }, plural entry (one/other).

     Published on ctx so the Report can reach the same sentence if it ever
     starts printing an implied balance — today it prints only STATED
     balances (views/report.js builds its Net Worth section from worth(),
     which reads `a.balance` and never calls reconcile()), so there is nothing
     to qualify there. */
  const UNREADABLE_KEY = 'acct.deck.why.unreadable';
  function unreadableNote(count) {
    if (!count) return '';
    const s = i18n.t(UNREADABLE_KEY, { count });
    return s === UNREADABLE_KEY ? '' : s;
  }

  /* --------------------------- what's left ------------------------------
     The hero above says how much BUDGET is left. This says how much MONEY is —
     what the accounts hold, less the charges already scheduled against them
     before the period ends. See src/committed.js for the six rules that decide
     whether the middle figure can be trusted; this function only renders them.

     The card hides itself when there is nothing honest to show. A vault with no
     confirmed balance and no recurring charges would otherwise get three zeroes
     and a per-day rate of nothing, which reads as a broken card rather than an
     empty one.

     THE RUNNING PERIOD ONLY. Every input here except the window is present
     tense: cash is what the accounts hold NOW, staleness is measured against
     today, and committed.js starts its window at today rather than at the
     period start. Point that at another period and both directions lie, each
     in its own way.

     BACKWARDS the card goes inert. `from` (today) sits after `to` (that period's
     end), so `due < from` drops every service and debt and the middle figure
     falls to zero — while cash, which never consulted the period at all, keeps
     reporting today's balance. Every past month therefore showed the same cash,
     nothing committed, and all of it free. That is not a picture of how that
     month went; it is today's picture wearing that month's date.

     FORWARDS is worse, because it looks right. `from` becomes the period start,
     so next month's debit orders ARE found and subtracted — from TODAY's cash,
     with the rest of THIS period's claims never counted. The number comes out
     bigger than the truth on a card whose whole job is to say what is safe to
     spend. `days` compounds it, spanning from today to the far period's end, so
     the per-day rate is diluted across two periods at once.

     So: one period, the one we are standing in. The card stays on screen and
     says why rather than vanishing — a card that disappears as you page through
     months reads as the bug, and takes the layout with it on the way out. */
  function renderLeft() {
    const card = $('#leftCard');
    const body = $('#leftBody'); body.empty();
    const { start, end } = periodRange(S.period);

    if (card) card.classList.remove('hidden');
    if (S.period !== currentPeriod()) {
      const sub = $('#leftSub');
      if (sub) sub.textContent = i18n.t('dash.left.nowSub');
      body.append(el('p', { class: 'text-muted', style: 'margin:0' },
        i18n.t('dash.left.notNow', { period: periodMonthName(currentPeriod()) })));
      return;
    }

    /* Implied balances, not stated ones — reconcile() is what turns a claim
       with an age into what the account should read right now. `dated` is what
       separates "this account holds nothing" from "nobody has said". */
    /* Rows reconcile() could not place, tallied PER CURRENCY GROUP, because
       that is how the figures below are printed: the household chain states
       one cash figure and each foreign band states its own, so a rupiah row
       nobody can date does not qualify the rand number.

       The budget test is the only filter needed. An account the reader has
       opted out contributes to no figure on this card, so a caveat drawn from
       it would qualify a total it cannot have affected — the same mistake the
       cash-currency sentence below was corrected for. The other two states
       that reach no figure need no test at all: `unreadable` is only ever set
       by the verdicts that actually WALKED the rows, so 'no-date' and 'no-tx'
       carry no count to add (undefined, which is falsy) and an undated
       account is disclosed by its own `dash.left.undated` fragment instead.

       See unreadableNote() above for why the sentence may still come out
       empty even when this count is not. */
    /* ISSUE 45. The same shape, one row along: activity dated ON an account's
       own confirmation day, which reconcile() treats as already inside the
       stated balance (correctly — see its own note) and which nothing on this
       card admitted to.

       Measured on the `BudgetAudit` household on 2026-09-02: three cheque rows
       dated 2026-09-01, the day every balance was confirmed, netting +R29 500
       with a R35 000 salary among them. "Money you have right now" read
       R41 800 with payday nowhere in it, and the reader had no way to tell
       whether the app had missed the salary or the balance had already
       absorbed it. Those are opposite conclusions and only one of them is a
       reason to act.

       Same per-currency keying and same in-budget test as `unplacedBy`, for
       the identical reason: an account the reader opted out of contributes to
       no figure here, so a caveat drawn from it would qualify a total it
       cannot have affected. */
    /* Phase 3 of ADR-0006: one reconcile pass per render, in figures.js. */
    const book = bookFigures();
    const accounts = S.accounts.map(a => {
      const rec = book.reconciled.get(a);
      return {
        name: a.name,
        inBudget: a.in_budget !== false,
        dated: rec.state !== 'no-date',
        implied: rec.state === 'drift' ? rec.implied : a.balance,
        /* Whether the stated balance is stale, carried on the account so
           whatsLeft can count it among the accounts cash actually summed — a
           local recount over S.accounts named accounts the figure never
           contained (2026-09-29 audit, F2). */
        stale: !!a.balance_updated && isStale(a.balance_updated),
        /* The one predicate the balance book and the Accounts page hold an
           unreadable balance out with ("about 300" is parsed to 0 and kept in
           balanceRaw): figures.js's balanceReadable, imported not respelled. */
        readable: balanceReadable(a),
        /* The rows reconcile() could not place, and the rows dated on the
           confirmation day, per account: whatsLeft sums them over the accounts
           that reached a printed figure, instead of this card reading the
           book's per-currency totals over every in-budget account. */
        unplaced: rec.unreadable || 0,
        sameDay: rec.sameDay || null,
        /* Rule 7 and the owed line are decided inside committed.js, not here —
           this only hands over what they need to decide with. */
        type: a.type,
        settleMonthly: !!a.settle_monthly,
        /* ISSUE 48. The household's own two declarations that this money is
           spoken for — the earmark flag and the account's type. Passed as data
           the way `type` and `settleDay` already are, so committed.js decides
           what they mean and this view only hands over what it reads off the
           file. `emergency_fund` is `true` or a NUMBER; both survive the
           handover unconverted because both mean different things. */
        emergencyFund: a.emergency_fund,
        /* Whether the household ANSWERED the budget question — committed.js
           needs it to honour `budget: true` the way period.js already does. */
        budgetStated: !!a.in_budget_stated,
        settleDay: a.settle_day || 0,
        institution: a.institution || '',
        /* ISSUE 30. One field, added at the one place this list is built.
           Everything downstream — cashOnHand, cardsOwed, cardCommitments,
           settlesMonthly — is currency-agnostic arithmetic that is correct
           the moment its input is homogeneous, so the fix is to give the list
           the dimension it should always have had and then group on it,
           rather than to teach committed.js a new rule. */
        currency: symbolOf(a, S.settings.currency),
        /* The two dates committed.js's knownTo() reads to tell a debit order
           that is MISSING from one that is NOT IMPORTED YET (2026-10-07
           audit): the newest row in this account's own folders on or before
           today — filled in just below — and the confirmed balance date as
           the file states it. Facts handed over, like `stale`; what they
           mean is decided there. */
        importedTo: '',
        balanceDate: a.balance_updated || '',
      };
    });

    /* Which account every row belongs to, and how far each account's rows
       reach (2026-10-07 audit). On a real household on 7 October three debit
       orders due on the 1st, on accounts last imported on the 26th and the
       29th, were in neither cash nor "still committed": committed.js dropped
       every due date before today as missing. It can only hold one as "not
       imported yet" if it knows which account the charge came from and how
       far that account's rows go. Folders resolve through accountForLabel,
       the rule every other reader uses; a folder no account claims maps to
       nothing, as it reaches no balance either. Every row counts towards the
       date, Excluded or not: it was imported, which is all the date claims. */
    const asOfToday = todayIso();
    const entryOf = new Map(S.accounts.map((a, i) => [a, accounts[i]]));
    const accountOfRow = new Map();
    /* One account lookup per DISTINCT folder label, per render (audit L8-04).
       Both loops here walked every transaction FILE - one per account per month
       - and called accountForLabel on each, whose safeSeg() runs on the label and
       on up to two names per account; the same label resolved the same way
       dozens of times. period.js's folded-key labelLookup() is the once-per-call
       answer the other readers use, but it is not on ctx; this memoises
       accountForLabel itself, so it IS the rule (ISSUE 61's lookup is
       "exactly equivalent" to it) and cannot drift from it. Built per render and
       never kept: accounts.js pushes into the SAME S.accounts array. */
    const ownerCache = new Map();
    const ownerOf = label => {
      if (!ownerCache.has(label)) ownerCache.set(label, accountForLabel(label));
      return ownerCache.get(label);
    };
    for (const f of Object.values(S.txFiles)) {
      const entry = entryOf.get(ownerOf(f.label));
      if (!entry) continue;
      for (const r of f.rows) {
        accountOfRow.set(r, entry);
        if (isRealIsoDate(r.date) && r.date <= asOfToday && r.date > entry.importedTo) entry.importedTo = r.date;
      }
    }

    /* ISSUE 30, second pass. These three transaction lists carry the SAME
       dimension the accounts are grouped on below, and they were the half of
       the partition that got missed: ONE `rows`, one `incomeRows` and one
       `cardRows` were built across every folder in the vault and handed
       unchanged to BOTH whatsLeft calls.

       Measured on a two-currency vault: a rand settle-card spending R1 000 and
       a euro settle-card spending €500 printed "R 1 500 on the card this
       cycle" — a euro added to a rand inside the one figure that answers "did
       this cycle pay for itself". The euro band below the chain then read
       "still committed € 1 000 · actually free € 5 000" out of € 6 000 of
       cash: its own three terms did not balance, because the RAND salary in
       the shared incomeRows formed a settlement cycle for the euro group, and
       a group inside a cycle drops cardDue from `free` while the band still
       prints it as committed. In the other direction a €2 000 recurring credit
       into a euro account was announced on the household chain as "R 2 000
       lands on 2026-08-20".

       committed.js needs no change for any of it. Everything downstream is
       currency-agnostic arithmetic that is correct the moment its input is
       homogeneous — which is precisely the argument the accounts half of this
       partition already makes, applied to the other half.

       A folder no account claims keeps the household symbol (symbolOf falls
       back to it), the same reading period.js's foreignLabels() takes: an
       orphan folder's rows are household money until an account says
       otherwise, and inventing a currency for them would be a guess. */
    const home = S.settings.currency;
    const txByCurrency = new Map();
    const txGroup = sym => {
      if (!txByCurrency.has(sym)) txByCurrency.set(sym, { rows: [], incomeRows: [], cardRows: [], cardRefundRows: [] });
      return txByCurrency.get(sym);
    };
    /* Frozen and shared, for a symbol with no transaction folders of its own —
       a euro subscription in a vault with no euro account is exactly that, and
       it must reach whatsLeft with three EMPTY lists rather than borrowing the
       household's. */
    const NO_TX = Object.freeze({ rows: [], incomeRows: [], cardRows: [], cardRefundRows: [] });
    const txOf = sym => txByCurrency.get(sym) || NO_TX;
    /* A second list, in-budget accounts only, for the repeating-credit search.
       A fund's monthly debit order is a CREDIT on that fund's own statement, and
       predicting it as household income would announce money arriving when it is
       only moving between the reader's own pockets. */
    /* ONE stamp of the whole history, read three ways below: which rows may
       elect the repeating credit, which rows may settle a debt, and (for a
       foreign band) which of those belong to one currency. Every row is
       stamped once, by the ledger, with every reason it might be held out. */
    /* Every row in the vault, whatever its date cell says: '' and '\uffff' bound
       every string, where '0000-01-01'..'9999-12-31' dropped a date that begins
       with a letter. The hand walk this replaced kept those rows, and the
       service price still scores its description groups over them; the readers
       below refuse an unreal date themselves, so nothing new reaches a figure. */
    const stampedAll = ledger('', '\uffff');
    /* The rows the repeating-credit search may see: BUDGET's vetoes with the
       foreign one lifted (a foreign band asks the same question of its own
       currency's rows, and the partition below already separates them).
       That drops Excluded rows, `budget: false` accounts — the old
       `skipLabels` test, now the lens's own — and TRANSFER-category rows,
       which the hand walk never asked about: on a synthetic household a
       monthly R35 000 "from money market" transfer beat a R30 000 salary as
       the income that was "landing", because findRecurringCredit picks the
       largest repeating credit and a transfer between the household's own
       accounts is not income. */
    const incomeKept = new Set();
    /* And a third, for the settle-monthly cards only: their spending this cycle
       is what gets measured against the income that clears it. Each folder is
       resolved to its account through accountForLabel (memoised as ownerOf above) — the SAME three-way
       rule (tx_label, name, safeSeg(name)) accountIndex and reconcile use.
       A raw `tx_label || name` comparison here missed any card whose name
       carries a filesystem-illegal character ("Visa/Gold" → folder
       "Visa-Gold"): its rows were counted by every other consumer but never
       joined cardRows, so cardSpend read 0, no cycle formed, and `free`
       subtracted the full card balance — the same card, two different free
       figures, depending on whether its name survives safeSeg. The card test
       itself is isSettleCard, the one definition committed.js exports. */
    const cardAccounts = new Set(S.accounts.filter(isSettleCard));
    /* ISSUE 85 (ADR-0007 · lenses). `rows` (a service's charge history) and
       `cardRows` (what a settle card carried) are the MERCHANT lens: the split
       parent is the bank's line, the parts are dropped. They were the last two
       hand-built sets on this page - `rows` took every row with no veto and
       committed.js filtered split parts itself. Not ACCOUNT: that lens drops the
       parent and lost part of the card spend on the audited vault. */
    const merchantKept = new Set();
    /* A refund on a settle card lowers what the cycle spent on it: the MERCHANT
       rows the ledger calls refunds (positive, ordinary category on file). */
    const refundKept = new Set();
    /* One pass over the ledger for all three sets (it was three filters). */
    for (const s of stampedAll) {
      if (!dropsAnyOf(LENSES.BUDGET, s, 'foreign')) incomeKept.add(s.row._row);
      if (keeps(LENSES.MERCHANT, s)) {
        merchantKept.add(s.row._row);
        if (isRefund(s)) refundKept.add(s.row._row);
      }
    }
    /* The partition only sorts lens-approved rows into their currency; which
       rows are approved is decided once, above, by the ledger. */
    for (const f of Object.values(S.txFiles)) {
      const owner = ownerOf(f.label);
      const isCardFolder = owner ? cardAccounts.has(owner) : false;
      const g = txGroup(symbolOf(owner, home));
      for (const r of f.rows) {
        if (merchantKept.has(r)) {
          g.rows.push(r);
          if (isCardFolder) {
            g.cardRows.push(r);
            if (refundKept.has(r)) g.cardRefundRows.push(r);
          }
        }
        if (incomeKept.has(r)) g.incomeRows.push(r);
      }
    }

    /* ISSUE 30 — one card per currency, computed by the same code.

       "What's left" was the worst figure on the page: cash, committed, card
       due and free were four terms of one equation, all four summed across
       currencies, and only the FIRST carried a disclosure. Measured on a
       two-currency vault it read "R 5 017 000 − R 0 − R 4 500 000 =
       R 517 000 actually free · R 24 619 a day" where the truth was R 17 000
       free and R 809 a day — over by a factor of thirty, on the one number
       that answers "how much is safe to spend".

       Both obvious repairs are defects. Summing gives the figure above.
       FILTERING foreign accounts out before cashOnHand() looks right and is
       worse: the same shaped list feeds cardsOwed(), cardCommitments() and
       settlesMonthly, so a foreign credit card would vanish from all four at
       once — and `owedElse`, the disclosure written to catch exactly that
       state, is derived by subtracting claimed items from the same filtered
       list, so both sides go to zero together and it cannot fire.
       committed.js:390-398 names that as "the exact silent state this
       disclosure exists to end", and currency.js:14 forbids it outright.

       So: partition, and run the UNCHANGED whatsLeft once per currency.
       Services and debts belong to the household group — Services.md and
       Debts.md carry no currency column, so their amounts are in the
       household's currency by construction. Foreign groups get their own
       accounts and no service/debt commitments, which is exactly right: a
       euro card's settlement is a euro obligation, and a rand debit order is
       not. Each renders as its own compact band beneath the headline chain,
       in its own symbol, never converted and never summed across. */
    const homeish = list => (list || []).filter(x => !isForeign(x, home));
    const fxOf = (list, sym) => (list || []).filter(x => symbolOf(x, home) === sym);
    const byCurrency = new Map();
    for (const a of accounts) {
      const key = a.currency || home;
      if (!byCurrency.has(key)) byCurrency.set(key, []);
      byCurrency.get(key).push(a);
    }
    /* The set of currencies in play is the UNION of what the accounts, the
       services and the debts state — not just the accounts. A euro
       subscription in a vault with no euro account still has to land
       somewhere, and keying the groups off accounts alone would have dropped
       it out of every figure and every sentence, which is the silent
       exclusion this whole partition exists to avoid. */
    const foreignSyms = [...new Set([
      ...[...byCurrency.keys()],
      ...S.services.map(x => symbolOf(x, home)),
      ...S.debts.filter(d => d.status !== 'paid').map(x => symbolOf(x, home)),
    ])].filter(sym => sym && sym !== home);

    /* ISSUE 85 (ADR-0007 · Rule 2 asks the BUDGET lens). The rows that may
       SETTLE an instalment, asked once here and reused by every band below —
       the same question views/debts.js:390 asks with
       `tally(ledger(start, end), LENSES.BUDGET)`. Before this fix the walk
       above built `rows` with no vetoes at all, so rule 2 in committed.js let
       an Excluded row, or one from a `budget: false` account, or a payment out
       of an earmarked fund, settle a debt the Debts page still showed as
       short: the hero dropped the instalment from "still committed" and added
       it to "actually free" while the Debts page read R9 000 outstanding.
       `settleRows` fixed that for the home band; `settleRowsFx` closes the
       same gap for a foreign one, which could not ask BUDGET at all — that
       lens drops every foreign row by construction — until `dropsAnyOf`'s
       `except` parameter was exported as the seam for asking it EXCEPT the
       foreign veto, narrowed to the rows of that one currency. */
    /* ALL HISTORY up to the period's end, not the period alone (2026-09-29
       audit, F4). committed.js reads these rows twice: rule 2 filters its own
       dates to periodStart..asOf, but `usualDay(paid…)` — the day of the month
       an instalment is habitually paid — used to read every payment ever made.
       Cut to the period, a monthly debt lost its usual day (the "was due"
       flag disappeared) and on a 14-day period the instalment dropped out of
       "still committed" altogether, being unplaceable in a window under 28
       days. The BUDGET lens is kept (ISSUE 85): the vetoes are about WHICH rows
       may settle an instalment, not about how far back the habit is read. */
    /* Named `stamped`: tests/instalment-one-rule.test.cjs pins the wiring by
       this spelling (settleRows built by filtering `stamped` through the
       BUDGET lens), and the spelling is the rule. */
    const stamped = stampedAll.filter(s => s.date <= end);
    const settleRows = stamped.filter(s => keeps(LENSES.BUDGET, s)).map(s => s.row);
    const settleRowsFx = sym => stamped
      .filter(s => s.foreign && s.symbol === sym && !dropsAnyOf(LENSES.BUDGET, s, 'foreign'))
      .map(s => s.row);

    const foreignGroups = foreignSyms
      .map(sym => ({
        sym,
        L: whatsLeft({
          accounts: byCurrency.get(sym) || [],
          services: fxOf(S.services, sym),
          debts: fxOf(S.debts.filter(d => d.status !== 'paid'), sym),
          ...txOf(sym),
          settleRows: settleRowsFx(sym),
          accountOfRow,
          periodStart: start, periodEnd: end, today: todayIso(),
        }),
      }))
      .filter(g => g.L.cashKnown || g.L.items.length || g.L.owed);

    /* ISSUE 30. Services.md and Debts.md can state a currency now, so
       "they carry no currency column and are therefore household money" no
       longer holds unconditionally — it holds for the ones that say nothing,
       which is still nearly all of them. A euro subscription belongs to the
       euro band, not the household chain that subtracts it from rand cash. */
    const L = whatsLeft({
      accounts: byCurrency.get(home) || [],
      services: homeish(S.services), debts: homeish(S.debts),
      ...txOf(home),
      settleRows,
      accountOfRow,
      periodStart: start, periodEnd: end, today: todayIso(),
    });

    /* Nothing to say: no confirmed cash AND nothing scheduled. classList, not
       Obsidian's addClass/removeClass — those are host extensions to
       HTMLElement, and every other card here toggles the plain way. */
    const nothing = !L.cashKnown && !L.items.length && !L.owed && !foreignGroups.length;
    if (card) card.classList.toggle('hidden', nothing);
    if (nothing) return;

    const sub = $('#leftSub');
    if (sub) sub.textContent = i18n.t('dash.left.sub', { date: dayLabel(end) });

    /* The strip is three to five terms — the earmark and card terms are each
       conditional — and the `left-op` separators sit between them as siblings,
       so a tile's index among its siblings depends on the shape of the whole
       card. The reconciliation addressed them that way and read "still
       committed" as "actually free" on any household with an earmarked fund.
       Each tile carries its own name now, derived from the class that already
       distinguishes it: is-cash → left-cash, is-short → left-short. */
    const fig = (cls, value, label, metaParts) => {
      const lines = factLines(metaParts);
      return el('div', { class: `left-fig ${cls}` },
        el('div', { class: `lv num${longFig(value)}`, 'data-fig': `left-${cls.replace(/^is-/, '')}` }, value),
        el('div', { class: 'll' }, label),
        lines.length ? el('div', { class: 'lm' }, lines) : '');
    };

    /* Four independent facts about the cash figure, each only shown when it
       has something to say: how many accounts it counted, how many of those
       carry a balance nobody has confirmed lately, how many could not be
       counted at all because their balance has no date to measure from, and
       how many transaction rows the implied balances behind it could not
       place because their own dates name no day. */
    const cashParts = [];
    /* whatsLeft's own counts, not second ones computed here. The old local
       recount (S.accounts, in budget, home currency, stale) said "in budget AND
       dated" while the figure above it summed only what was positive, so the
       two disagreed on exactly the account that contributed nothing: on the
       real vault "2 accounts · 1 unconfirmed" named a cash account that was
       not one of the 2. `staleCounted` is a subset of `countedAccounts` by
       construction. */
    cashParts.push(i18n.t('dash.left.counted', { count: L.countedAccounts }));
    /* How fresh the figure is (2026-10-07 audit): the earliest day its
       accounts are known up to, so nothing after it is in this cash — on the
       vault this was found on, a month's same window held five figures of
       spending not imported yet. Silent when that day is today. Printed as
       a prose date (ctx.dateText), like the due dates in the list below, so
       the two can be compared at a glance, and in the Accounts page's own
       words for a balance's date (`as of {date}`), borrowed rather than
       reworded. It was the ISO key until the 2026-10-20 audit (D2-11 /
       MT-08): "as of 2026-09-26" one line under "ends on Oct 21". */
    if (L.cashAsOf && L.cashAsOf < asOfToday) cashParts.push(i18n.t('acct.badge.asOf', { date: dateText(L.cashAsOf) }));
    if (L.staleCounted) cashParts.push(i18n.t('dash.left.unconfirmed', { count: L.staleCounted }));
    if (L.unknownAccounts.length) cashParts.push(i18n.t('dash.left.undated', { count: L.unknownAccounts.length }));
    /* A balance nobody could read is held out of the figure the way the
       balance book holds it out; the sentence is the Accounts page's own. */
    if (L.unreadableAccounts.length) cashParts.push(i18n.t('acct.hero.unreadable', { count: L.unreadableAccounts.length }));
    /* The rows behind the figure, not the accounts in front of it. Every term
       of this chain is built out of IMPLIED balances (see the reconcile() call
       above), and an implied balance is the stated one plus everything dated
       after it — so a row nothing can date is money the figure does not
       contain. Counted over the accounts this figure summed (and the cards it
       states), matching the arithmetic `L` was handed: an account that
       contributed nothing cannot qualify a total it is not in.
       Silent when the sentence has no translation yet; see unreadableNote(). */
    const cashUnplaced = unreadableNote(L.unplaced);
    if (cashUnplaced) cashParts.push(cashUnplaced);
    /* ISSUE 45. Same set, same reason. `count` is passed as well as `amount`
       because i18n.t() selects the plural form off `count` alone. */
    if (L.confirmDay.count) {
      /* The rows' NET is a signed part of the cash chain, so it takes the one
         signed form ("−R 12 000", currency.js formatSigned), not formatAmount's
         balance form ("R -12 000") that sat beside the donut's "−R 2 300" on
         this very screen (2026-10-14 audit, L2a-N09). */
      cashParts.push(i18n.t('dash.left.confirmDay', {
        count: L.confirmDay.count, amount: formatSigned(S.settings.currency, L.confirmDay.net, 0, locale()),
      }));
    }
    /* NO "adds more than one currency" caveat on this figure, deliberately.

       One was printed here until 2026-09-02. It was written when cashOnHand()
       added every in-budget balance whatever its own `currency:`, and it was
       the right disclosure for that arithmetic. The ISSUE 30 partition above
       ended that arithmetic — `L` is byCurrency.get(home) alone, keyed on
       symbolOf(), so the printed cash figure is household money and nothing
       else — and the sentence went on firing off S.accounts, telling a reader
       that a total which had just stopped mixing currencies still did. A
       caveat that describes arithmetic the card no longer performs is worse
       than none: the reader who acts on it (opts the euro account out with
       `budget: false`) changes nothing, because it was never in the figure.

       The first fix re-measured currenciesIn() over the home group as a
       "tripwire for the partition" — but that group is BUILT from symbolOf(),
       so measuring it can only ever find one symbol; a tripwire that cannot
       trip is a comment pretending to be code. The foreign groups have their
       own bands below, and the accounts that partition cannot place at all
       are named in `cashUnplaced` above. Nothing here is silent. */

    const comParts = [];
    if (L.counts.service) comParts.push(i18n.t('dash.left.orders', { count: L.counts.service }));
    if (L.counts.debt) comParts.push(i18n.t('dash.left.instalments', { count: L.counts.debt }));
    /* Of those, how many are held only because their account is not imported
       past their due date — said on the tile, not only inside the collapsed
       list below, because they move the figure beside it. */
    if (L.counts.notImported) comParts.push(i18n.t('dash.left.notImportedCount', { count: L.counts.notImported }));

    const freeParts = [];
    if (L.days !== null) freeParts.push(i18n.t('dash.left.days', { count: L.days }));
    if (L.perDay) freeParts.push(i18n.t('dash.left.perDay', { amount: money(L.perDay, 0) }));

    /* FOUR terms only where the card really is a claim on this cash.

       A card SETTLED MONTHLY is not. Its balance is this cycle's spending
       waiting for the salary that clears it, and that salary lands on day one of
       the NEXT period — so subtracting it from the cheque account's leftover
       cash produced "R16 958 short" at the same point in every cycle, a warning
       that fires monthly and is therefore read by nobody. That card moves out of
       this chain entirely and into its own band below, measured against the
       income that actually settles it.

       A card NOT settled monthly stays here: a revolving balance genuinely is a
       claim, and `cycle` is null for it. So the fourth term appears exactly when
       the subtraction is true. */
    /* The strip prints a literal equation with a rendered '−' and '=' between
       the terms, so it has to actually BALANCE at whatever precision it is
       printed at. Each of the four money(…, 0) calls used to round its own
       term independently — cash, committed and card do not generally round
       to whole rand in a way that keeps summing once each is truncated on
       its own, so "R 12 000 − R 1 501 = R 10 500" printed beside terms whose
       displayed values actually summed to R 10 499. Rounded ONCE here and
       the result term DERIVED from the same rounded integers — committed.js's
       own identity (cash − committedOther − cardDue = free outside a cycle,
       cash − committedOther = free inside one; see the comment on
       `committedOther` there) — so the printed equation is exact by
       construction rather than four independent roundings that usually, but
       not always, happen to agree. */
    /* ISSUE 48. A TERM in the strip, not a subtraction hidden inside `free`.

       This chain is the one place on the page whose arithmetic has to survive
       being re-added by eye — that is why dFree is rebuilt from the ROUNDED
       terms rather than taken from L.free. An earmark deducted silently would
       have broken that in the same edit that fixed the figure: the reader
       would have seen R41 800 − R500 = R18 300 and been right to distrust the
       card. Shown only when there IS one, so a household with no declared
       funds sees the same three-term strip it always did. */
    /* The three rules above are committed.js printedChain's: which terms the
       strip shows, each rounded once, and the result derived from the rounded
       terms. Pure, so tests/printed-chain.test.cjs can reach the trade-off. */
    const { showCardTerm, showEarmark, cash: dCash, earmarked: dEarmarked, committed: dCommitted, card: dCard, free: dFree } = printedChain(L);
    const op = () => el('div', { class: 'left-op', 'aria-hidden': 'true' }, '−');
    /* ISSUE 48. The strip can now hold three, four or five terms — cash, an
       optional earmark, committed, an optional card settlement, free — so the
       column count is derived rather than named after whichever optional term
       happened to exist first. `left-grid--card` is kept alongside it: it is
       still true (there IS a card term) and something may yet key off it, but
       the WIDTH now comes from the count. */
    const terms = 3 + (showEarmark ? 1 : 0) + (showCardTerm ? 1 : 0);
    const grid = el('div', {
      class: `left-grid left-grid--n${terms}${showCardTerm ? ' left-grid--card' : ''}`,
    },
      fig('is-cash', dCash !== null ? money(dCash, 0) : '—',
        i18n.t('dash.left.cash'), cashParts));
    if (showEarmark) {
      /* Named down to the accounts in the sub-line: "R23 000 is spoken for"
         with no way to see where invites the reader to assume it is wrong,
         and the whole point of this term is that they should be able to
         disagree with it. */
      grid.append(op(), fig('is-earmarked', money(dEarmarked, 0),
        i18n.t('dash.left.earmarked'),
        (L.earmarkedFrom || []).length <= 2
          ? (L.earmarkedFrom || []).map(e => e.name)
          : [i18n.t('dash.left.earmarkedFrom', { count: L.earmarkedFrom.length })]));
    }
    grid.append(op(),
      fig('is-committed', money(dCommitted, 0),
        i18n.t('dash.left.committed'), comParts.length ? comParts : [i18n.t('dash.left.none')]));
    if (showCardTerm) {
      grid.append(op(), fig('is-card', money(dCard, 0),
        i18n.t('dash.left.cardDue'),
        [L.counts.card === 1 ? L.owedCards[0] || '' : i18n.t('dash.left.cards', { count: L.counts.card })]));
    }
    /* With the settled card out of the chain, `free` comes out of it too —
       committed.js already accounts for that (see the settlement-cycle
       comment there). L.short still decides the WORD and the colour: it is
       committed.js's own cent-precise verdict, immune to the float quirk its
       own comment documents (freeCents) — a rand-rounded dFree of exactly 0
       cannot be trusted to say which side of zero a near-exact break-even
       actually sits on. Only the printed NUMBER now comes from dFree, so the
       equation above it holds; the per-day rate and the bar below still read
       L.free, for the same reason they always have — this strip is the one
       place the printed arithmetic has to survive being re-added by eye. */
    grid.append(el('div', { class: 'left-op', 'aria-hidden': 'true' }, '='),
      /* "Short", never a negative amount of free money — a minus sign in front
         of a figure labelled "actually free" is a sentence that means nothing. */
      fig(L.short ? 'is-short' : 'is-free', money(Math.abs(dFree ?? L.free), 0),
        i18n.t(L.short ? 'dash.left.short' : 'dash.left.free'), freeParts));
    body.append(grid);
    /* Each figure counts up; the last one — free or short — glows its verdict. */
    const LEFT_TONE = { 'is-free': 'good', 'is-short': 'poor' };
    decorate(() => Array.from(grid.querySelectorAll('.left-fig')).forEach(tile => {
      const kind = Object.keys(LEFT_TONE).find(c => tile.classList.contains(c));
      const name = (tile.querySelector('.lv') || {}).dataset;
      motion.count(tile.querySelector('.lv'), { key: (name && name.fig) || tile.className, tone: kind && LEFT_TONE[kind] });
    }));

    /* One compact band per other currency, under the headline chain. Its own
       cash, its own commitments, its own free figure — the same three terms,
       computed by the same function, printed in that currency's own symbol.
       Never converted, never added to the figures above, and never dropped:
       a reader holding a euro card can see what it owes without this card
       pretending a euro is a rand. */
    for (const g of foreignGroups) {
      const gm = (v) => (typeof ctx.moneyIn === 'function' ? ctx.moneyIn(g.sym, v, 0) : `${g.sym} ${Math.round(v)}`);
      const parts = [
        g.L.cashKnown ? i18n.t('dash.left.cash') + ' ' + gm(g.L.cash) : null,
        /* This band's cash has its own as-of, read off ITS accounts. */
        g.L.cashKnown && g.L.cashAsOf && g.L.cashAsOf < asOfToday
          ? i18n.t('acct.badge.asOf', { date: dateText(g.L.cashAsOf) }) : null,
        /* Named for the same reason the home chain names it: this band's cash
           less its committed does not reach its free figure without it, and a
           term that moves a total silently is the exclusion currency.js forbids. */
        g.L.earmarked >= 1 ? i18n.t('dash.left.earmarked') + ' ' + gm(g.L.earmarked) : null,
        /* `committedShown`, not committedOther + cardDue: inside a settlement
           cycle `free` leaves the card out, so summing it here printed three
           terms (cash · committed · free) that did not add up. */
        g.L.committedShown
          ? i18n.t('dash.left.committed') + ' ' + gm(g.L.committedShown) : null,
        g.L.cashKnown
          ? i18n.t(g.L.short ? 'dash.left.short' : 'dash.left.free') + ' ' + gm(Math.abs(g.L.free)) : null,
        /* The settlement cycle, as the home chain states it and from the same
           keys, in this band's own symbol. Inside a cycle the card leaves both
           `free` and the committed term above, so without these two sentences a
           band with a euro card carrying 500 says nothing about it. */
        g.L.cycle
          ? i18n.t('dash.left.cycle', { spend: gm(g.L.cycle.spend), settling: gm(g.L.cycle.settling) }) : null,
        g.L.cycle
          ? i18n.t(g.L.cycle.over ? 'dash.left.cycleOver' : 'dash.left.cycleUnder',
            { amount: gm(Math.abs(g.L.cycle.headroom)), date: dateText(g.L.cycle.date) }) : null,
        /* This band's own cash is an implied balance too, so the same caveat
           belongs to it — and its OWN count, over ITS accounts. A euro row
           nobody can date qualifies the euro figure and nothing else. */
        unreadableNote(g.L.unplaced) || null,
        /* ISSUE 45, per foreign band — this band states its own cash figure,
           so it states its own confirmation-day caveat. */
        g.L.confirmDay.count
          ? i18n.t('dash.left.confirmDay', {
            count: g.L.confirmDay.count,
            amount: formatSigned(g.sym, g.L.confirmDay.net, 0, locale()),
          }) : null,
        g.L.unreadableAccounts.length
          ? i18n.t('acct.hero.unreadable', { count: g.L.unreadableAccounts.length }) : null,
      ].filter(Boolean);
      body.append(el('div', { class: 'left-fx' },
        el('span', { class: 'left-fx-sym' }, g.sym),
        el('span', { class: 'left-fx-txt' }, parts.join(' · '))));
    }

    /* The settlement cycle: what went on the card this period against the income
       that clears it. This is the figure that carries a verdict — under 100% the
       pattern is working, over it the cycle genuinely did not pay for itself,
       which is the one case worth colouring red. */
    if (L.cycle) {
      const c = L.cycle;
      /* sharePercentLabel, not a bare Math.round (2026-10-20 audit, M1-13 /
         D2-09). This share's whole job is the 100% line — under it the cycle
         paid for itself, over it it did not — and a card at 99,75% of the
         income that settles it printed "100%" beside "R 10 of headroom",
         the boundary rounding eating the one fact the figure exists for. The
         same helper the hero's used and allocated shares go through. The
         bar keeps the unrounded share; only its width is clamped. */
      const pct = sharePercentLabel(c.ratio, locale().decimal);
      body.append(el('div', { class: `left-cycle${c.over ? ' is-over' : ''}` },
        el('div', { class: 'lc-head' },
          el('span', { class: 'lc-t' }, i18n.t('dash.left.cycle', {
            spend: money(c.spend, 0), settling: money(c.settling, 0),
          })),
          el('span', { class: 'lc-p num' }, `${pct}%`)),
        el('div', { class: 'lc-bar', role: 'img',
          'aria-label': i18n.t('dash.left.cycleAria', {
            spend: money(c.spend), settling: money(c.settling), pct,
          }) },
        el('i', { style: `width:${Math.max(0, Math.min(100, (Number(c.ratio) || 0) * 100)).toFixed(1)}%` })),
        el('div', { class: 'lc-s' }, i18n.t(
          c.over ? 'dash.left.cycleOver' : 'dash.left.cycleUnder',
          { amount: money(Math.abs(c.headroom), 0), date: dateText(c.date) }))));
    }

    /* What is coming IN, when the rows can prove it — and nothing at all when
       they cannot. Without this the card reads as a crisis at the same point in
       every cycle, and a warning that fires every month is one nobody reads.
       With it, the card answers the question actually being asked: not "am I
       short" but "am I short until payday". */
    if (L.incoming) {
      /* Read, never recomputed: inside a settlement cycle this credit is
         already spoken for by the card band, and adding it to `free` here
         counted it twice. whatsLeft owns that netting — see afterIncoming. */
      const after = L.afterIncoming;
      body.append(el('div', { class: 'left-incoming' },
        icoEl(['arrow-down-circle', 'circle-arrow-down', 'arrow-down']),
        el('div', {},
          /* A salary past its day on an account not imported that far is held
             (committed.js heldCredit, NUM-4) and said so, the debit orders'
             own words: expected, not imported yet — never cash. */
          el('div', { class: 'li-t' }, i18n.t(L.incoming.notImported ? 'dash.left.incomingNotImported' : 'dash.left.incoming', {
            amount: money(L.incoming.amount, 0), date: dateText(L.incoming.next),
          })),
          el('div', { class: 'li-s' }, i18n.t(
            after >= 0 ? 'dash.left.incomingCovers' : 'dash.left.incomingShort',
            { amount: money(Math.abs(after), 0), count: L.incoming.count },
          )))));
    }

    /* The bar only means something when there is cash to divide.

       It must divide the cash the SAME WAY the chain above it did, or it
       contradicts the figures it sits under. Under a settlement cycle the card
       moves out of the chain and `free` is cash − committedOther (see the
       settlement-cycle comment in committed.js), so a bar built on `committed`
       — which still carries cardDue — drew a committed segment larger than the
       one the reader had just been shown and a free segment visibly smaller
       than the "actually free" figure directly above it. The aria-label was
       worse than the bar: it announced a cash, a committed and a free that no
       longer summed, so a screen-reader user got three numbers and no way to
       reconcile them.

       So the bar is derived FROM `free` rather than from a second guess at
       which terms went into it: whatever the chain subtracted is exactly
       cash − free, under a cycle and outside one alike. Written as the
       subtraction rather than as `L.cycle ? L.committedOther : L.committed`
       so that a future change to what `free` excludes cannot pull the bar out
       of step with it a second time — the condition lives in ONE place, in
       committed.js, which is the same reason `free` itself is computed there
       and only read here. Short reads correctly too: cash − free then exceeds
       cash, the clamp fills the bar, and fully-committed is the truth.

       THE LABEL SPLITS WHERE THE BAR DOES. Once commitments exceed the cash the
       neutral sentence has no true reading left: it would announce "{free} is
       free" for money that is not there. A sighted reader is covered — the bar
       is fully amber and the figure above it is labelled "short" — and a screen
       reader is not, which is exactly the asymmetry an aria-label exists to
       close. `L.short` is committed.js's own cent-rounded verdict, the same one
       that chose the word "short" above, so the two can never disagree about
       which side of zero this vault is on.

       Math.abs survives on the covered branch on purpose: `short` is false at
       exactly zero cents, and the float that rounds there can still be a hair
       under it (see the freeCents comment in committed.js), which would
       otherwise announce "R -0,00 is free". */
    if (L.cashKnown && L.cash > 0) {
      const barCommitted = L.cash - L.free;
      const comPct = Math.min(100, (barCommitted / L.cash) * 100);
      body.append(el('div', {
        class: 'left-bar', role: 'img',
        'aria-label': L.short
          ? i18n.t('dash.left.barAriaShort', {
            cash: money(L.cash), committed: money(barCommitted), short: money(Math.abs(L.free)),
          })
          : L.earmarked > 0
            /* ISSUE 65. `barCommitted` is cash − free, which since ISSUE 48
               silently means committed PLUS earmarked. The bar's geometry is
               right to derive it that way — it cannot then drift from the
               chain — but the LABEL inherited a word that no longer covers
               what it names: a screen-reader user heard "R 24 500 is
               committed", a figure on no screen, of which R 23 000 was the
               emergency and baby funds. The sighted reader gets three terms;
               so does this now. */
            ? i18n.t('dash.left.barAriaSetAside', {
              cash: money(L.cash), earmarked: money(L.earmarked),
              committed: money(Math.max(0, barCommitted - L.earmarked)),
              free: money(Math.abs(L.free)),
            })
            : i18n.t('dash.left.barAria', {
              cash: money(L.cash), committed: money(barCommitted), free: money(Math.abs(L.free)),
            }),
      },
      el('i', { class: 'b-com', style: `width:${comPct.toFixed(2)}%` }),
      el('i', { class: 'b-free', style: `width:${(100 - comPct).toFixed(2)}%` })));
      /* Committed grows in, then free after it (CSS .bud-bar-in: 0.7s each,
         the second 0.35s behind), sparking at each segment's end. */
      decorate(() => motion.bar(body.lastChild, {
        key: 'left-bar', value: comPct.toFixed(2),
        stops: [comPct, 100], tones: ['fair', L.short ? 'poor' : 'good'], times: [700, 1050],
      }));
    }

    /* What is owed on cards, stated beside the figures rather than inside them.
       Every number above this line is unchanged by it — that is the point. A
       reader who spends on a card and settles it later was being shown what the
       cheque account holds with no mention of what is already claimed against
       it, which is how "actually free" came to sit beside five figures of card
       balance and say nothing. */
    /* Only for cards NOT already in the chain — per card, not all-or-nothing.
       A card marked `settle_monthly` is subtracted above as its own term, and
       repeating that figure here as "not taken off any figure above" would
       flatly contradict the column that just took it off. But the old gate
       (`owed > 0 && cardDue === 0`) suppressed the WHOLE sentence the moment
       any one card was claimed, so in a mixed household the second, revolving
       card's balance appeared in no figure and no sentence. whatsLeft now
       derives `owedElse` — the unclaimed remainder — from the very items the
       chain claimed, and the sentence fires for exactly that remainder. */
    if (L.owedElse > 0) {
      const line = L.owedElseCards.length === 1
        ? i18n.t('dash.left.owedCard', { amount: money(L.owedElse, 0), name: L.owedElseCards[0] })
        : i18n.t('dash.left.owedCards', { amount: money(L.owedElse, 0), count: L.owedElseCards.length });
      body.append(el('div', { class: 'kpi-caveat-txt left-owed' },
        icoEl(['info', 'alert-circle']), line));
    }

    /* Accounts the household opted out of the budget, named (2026-09-29 audit,
       Ruan's decision). `cash` above leaves a `budget: false` account out on
       purpose; what was missing was the sentence saying which ones and how
       much, so a reader whose business cheque and online wallet are not in "in your
       accounts" is not left to wonder. whatsLeft's own `outside` - the accounts
       cashOnHand() itself walked past - so the sentence and the figure share
       one rule and cannot describe different sets. Everyday accounts only (a
       savings or investment pool outside the budget was never cash), and home
       currency only, because `L` is the home band; a foreign account has its
       own. `count` is passed as well as `amount`: i18n.t() picks the plural
       off `count` alone. Quiet, like the owed-cards line beside it, and named
       for the reconciliation. */
    if (L.outside && L.outside.count > 0) {
      body.append(el('div', { class: 'kpi-caveat-txt left-owed' },
        icoEl(['info', 'alert-circle']),
        el('span', { 'data-fig': 'left-outside' }, i18n.t('dash.left.outside', {
          count: L.outside.count, amount: money(L.outside.amount, 0),
        }))));
    }

    /* The disclosure is part of the feature, not a courtesy. A card asserting a
       committed figure with no way to check it is the Services page again — a
       number nobody could audit, on a page that quietly died of it. */
    if (L.items.length) {
      const list = el('table', { class: 'left-disc' });
      for (const it of L.items) {
        /* ISSUE 46. "expected 1 Sep" printed on the 2nd is the app telling
           the reader to wait for something that has already not happened. An
           instalment whose day has gone with no payment against it is still
           claimed — that is the fix — so the row has to SAY that rather than
           quietly mis-tense it. `missed` is stamped in committed.js where the
           comparison is made, so the claim and the sentence explaining it come
           from one reading of the date. */
        /* 2026-10-07 audit. A debit order whose day has passed while its
           account's rows stop short of it is neither "expected" nor "was
           due": committed.js cannot know whether it went off, only that no
           statement holding that day has been imported, and it says so. */
        /* Prose dates (ctx.dateText), not the ISO key, since the 2026-10-20
           audit (D2-11): "expected 2026-10-15" under a card whose subtitle
           reads "ends on Oct 21". */
        const when = it.basis === 'not-imported'
          ? i18n.t('dash.left.notImported', { date: dateText(it.due) })
          : it.due
            ? i18n.t(it.missed ? 'dash.left.overdue' : 'dash.left.expected', { date: dateText(it.due) })
            : i18n.t('dash.left.thisPeriod');
        /* ISSUE 47. A weekly service commits several charges in one period, so
           the row states the CADENCE — "4 × R250" — rather than a single
           R1 000 debit nobody will ever find on a statement. `dash.left
           .lastCharged` names what the merchant last took, and for a
           multi-occurrence item that is `unit`, never the total. */
        const many = (it.occurrences || 1) > 1;
        const each = it.unit != null ? it.unit : it.amount;
        /* A not-imported item is always priced from its charges (its account
           is read off one), so it reads like any charged order. */
        const src = many ? i18n.t('dash.left.times', { count: it.occurrences, amount: money(each, 0) })
          : it.basis === 'charged' || it.basis === 'not-imported' ? i18n.t('dash.left.lastCharged', { amount: money(it.amount, 0) })
          : it.basis === 'stated' ? i18n.t('dash.left.asListed')
            : it.basis === 'settled' ? i18n.t('dash.left.settledInFull')
              : i18n.t('dash.left.contracted');
        list.append(el('tr', {},
          el('td', {}, el('div', { class: 'dn' }, it.name),
            el('div', { class: 'dd' }, [it.detail, when, src].filter(Boolean).join(' · '))),
          /* ISSUE 30. This table exists because "a card asserting a committed
             figure with no way to check it is the Services page again" — and
             it was printing a foreign card's commitment under the household
             symbol, so the disclosure written to make a figure checkable was
             itself unreadable. `it.currency` is stamped on the item where it
             is built (committed.js); absent means household. */
          el('td', { class: 'da num' }, it.currency && it.currency !== S.settings.currency
            && typeof ctx.moneyIn === 'function'
            ? ctx.moneyIn(it.currency, it.amount, 0)
            : money(it.amount, 0))));
      }
      const det = el('details', { class: 'left-open' },
        el('summary', {}, i18n.t('dash.left.whatsCounted')), list,
        el('p', { class: 'left-src' }, i18n.t('dash.left.source')));
      body.append(det);
    }
  }

  /* ------------------------- where you stand ----------------------------
     Position, not flow. Every other card on this page answers "what happened
     in this period"; these four answer "what is true today", and they are the
     only things here that do NOT move when the period changes.

     That difference is the whole reason the band is labelled and sits below
     the period cards rather than being sprinkled among them. A tile that holds
     still while the control above it moves is indistinguishable from one that
     has stopped updating — the same reading failure the card guards at the top
     of this file were written for, arriving by a different route.

     Every figure here is deliberately borrowed rather than recomputed:
     worth() for the balance-sheet halves and owedSummary() for the lending
     ledger, the same functions the Savings, Debt and Owed pages call. A tile
     that disagrees with the page it links to is worse than no tile. */
  /* Case-folded and trimmed against the account's own type, not compared raw.
     `load.js` only defaults `type` when the key is ABSENT, so `type: Savings`,
     `type: TFSA` or `type: ' savings '` all reach here exactly as written in
     the file — and worth() beside this tile splits every account by SIGN, not
     by type, so it counts that same balance while this filter silently
     dropped it. worth.js:122-141 documents the identical trap costing the
     Savings composition chart R80 000 in an account of an unrecognised type;
     it was never applied here, so a household holding R85 000 saw this tile
     read R5 000 while net worth beside it counted the full amount. */
  /* ADR-0007 · Position tiles read implied balances, like the net worth beside
     them. Summing stated ones here was one account with two totals on one card
     captioned "as things stand today". `balanceOf` went with it, unused. */

  /* A tile whose value is a button into the page that owns it. kpiTiles() is
     not used here because its tiles are inert by design — these are summaries
     of pages, and the summary has to be the way in. The aria-label carries the
     whole sentence: read as-is a screen reader gets "Debt R124 000", then a
     sub-line it has no way to connect back. */
  /* `fig` is a stable name for the reconciliation's harvest — see
     tests/helpers/figures.cjs's addressOf, which stops walking the moment it
     finds a data-fig. Without one these tiles were addressed by their sibling
     index, and the index moves whenever a tile above is conditional: the
     reconciler compared the Debt tile against a household that had no greeting
     line and read the wrong node for it. A name costs nothing at runtime and
     survives a reordered card. */
  /* `sub` is a LIST of facts, one per line (factLines, the hero's pattern),
     never one concatenated string (2026-10-20 audit, MT-05 / D1-15). The
     sub-line is a fragment ("R 10 501 savings · R 5 000 invested") followed
     by whole sentences appended to it — the other-currency disclosure, the
     stated-versus-implied drift — and concatenated they read "R 5 000
     invested Your stated balances read R 500 less.": no stop, because the
     fragment has none to give and a stop cannot be added in one language's
     punctuation for all twelve. As separate facts each starts its own line,
     and the hidden '·' between them keeps a reader of the text (the ledger,
     a screen reader walking the leaves) from gluing them back together. */
  function posTile(grid, { label, value, cls, sub, view, say, fig }) {
    const btn = el('button', {
      type: 'button', class: `v num ${cls || ''}`,
      ...(fig ? { 'data-fig': fig } : {}),
      'aria-label': say, onclick: () => ctx.switchView(view),
    }, value);
    const t = el('div', { class: 'mini' }, el('div', { class: 'l' }, label), btn);
    const facts = factLines((Array.isArray(sub) ? sub : [sub]).map(s => (s || '').trim()));
    if (facts.length) t.append(el('div', { class: 's' }, facts));
    grid.append(t);
    return t;
  }

  function renderPosition() {
    const grid = $('#dashPositionKpis'); grid.empty();
    const card = $('#dashPositionCard');

    /* ISSUE 28 (2026-08-29 audit). These tiles used to ADD every balance
       whatever its own `currency:` and disclose the mix with a sentence — the
       very sentence the Accounts page retired when it stopped doing the
       arithmetic that sentence described. The result was two answers to one
       question on two screens this tile links to: Dashboard "Net worth"
       R 2 020 000 against the Accounts hero's R 20 000 + Rp 2 000 000, for
       the same files in the same session.

       Same rule as the Accounts hero and the Savings page now: split first,
       sum the household's own currency, name every other symbol beside it. */
    /* ISSUE 44. IMPLIED balances, not stated ones — the same figures the
       "money you have right now" card is built from. Two as-of dates on one
       Dashboard printed R41 800 of cash (a 2 September Checkers shop inside
       it) beside a R120 000 net worth built on a cash pile still reading as
       of 1 September. Net worth genuinely does not move with the PERIOD, and
       its caption says so; that was never a reason for it not to move with
       the DAY. */
    /* The balance book (figures.js): implied balances, home currency, the
       foreign accounts named beside it. Summed once there, read here. */
    const { balances } = bookFigures();
    const homeAccounts = balances.implied.accounts, worthOthers = balances.implied.others;
    /* The same sentence the Accounts hero carries, from the same key — so the
       two screens cannot word the same fact differently. */
    const otherLine = others => (others.length
      ? i18n.t('acct.hero.otherCurrencies', {
        list: others.map(([sym, v]) => ctx.moneyIn(sym, v, 0)).join(' · '),
      }) : '');
    /* The household symbol, passed at last. worth() has computed a
       `currencies` disclosure for its caller since it was written, and every
       caller dropped it — and, called with three arguments, computed it
       against a fallback household of "R", so an Rp vault got a list naming a
       currency it has never held. */
    /* ISSUE 39. S.owed passed: this card already computed owedSummary() a
       few lines down and printed the receivable in its own tile, so before
       this the balance sheet and the tile beside it read the same ledger and
       only one of them counted it. */
    const w = worth(homeAccounts, S.debts, S.assets, S.settings.currency, S.owed);
    /* The NET-WORTH tile's disclosure is the accounts' `others` merged with
       the two ledgers worth() reads directly — see otherCurrencyNet's own
       header in worth.js. Before this it named the accounts alone, so a
       €200 000 flat and a €100 000 bond were absent from the figure AND from
       the sentence beside it: the silent exclusion currency.js:14 forbids, on
       the one tile that claims to state the whole position.

       Deliberately only this tile. The Savings tile below keeps the
       accounts-only `savingsOthers`, because its figure is built from savings
       and investment ACCOUNTS — a Lisbon flat is not money in a savings
       account, and listing it there would qualify a figure it was never part
       of. */
    const worthOtherNet = otherCurrencyNet(w, worthOthers);
    const owed = owedSummary(S.owed, undefined, S.settings.currency);
    const savingsAccounts = poolAccounts(balances.implied.foreignAccounts);
    const { others: savingsOthers } = splitByCurrency(savingsAccounts, S.settings.currency);
    const savings = balances.implied.byType.savings || 0;
    const invest = balances.implied.byType.investment || 0;

    /* A vault that has none of this yet gets no band at all. Four tiles reading
       R0.00 is not an empty state, it is a balance sheet asserting that the
       reader owns nothing — which on a fresh install is a statement about the
       import being incomplete, not about their finances.

       The card still appears for a vault with only stale balances and no
       totals, because the caveat inside it is then the only thing on the page
       telling them why every figure is zero. */
    const hasLedger = w.assets > 0 || w.liabilities > 0 || owed.entries > 0 || savings > 0 || invest > 0;
    const hasCaveat = stalenessSummary(S.accounts).stale > 0;
    if (card) card.classList.toggle('hidden', !hasLedger && !hasCaveat);
    $('#dashPositionSub').textContent = hasLedger
      ? i18n.t('dash.pos.sub')
      : '';
    if (!hasLedger) return;

    /* The parts printed under each whole-rand tile are ALLOCATED against the
       tile's own printed figure (figures.js printedParts, 2026-10-20 audit
       D2-01), not each rounded alone: two half-rand roundings printed
       "R 1 000 owned · R 301 owed" under a net worth of R 700, and a reader
       adding the line up finds a figure the tile never claimed. A
       difference passes its subtracted term negated. */
    const [ownedPart, owedNeg] = printedParts([w.assets, -w.liabilities], w.net);
    posTile(grid, {
      label: i18n.t('dash.pos.netWorth'), value: money(w.net, 0), fig: 'pos-net',
      cls: w.net >= 0 ? 'grad-txt' : 'text-danger',
      sub: [i18n.t('dash.pos.netWorthSub', { owned: money(ownedPart, 0), owed: money(-owedNeg, 0) }),
        otherLine(worthOtherNet)],
      view: 'savings',
      /* The disclosure goes into the aria-label too. The sub-line beside it is
         a sibling and still reachable, but a screen reader following the tile
         is handed the FIGURE and its caveat together or not at all — the same
         asymmetry this file already closes deliberately for the bar below. */
      say: i18n.t('dash.pos.netWorthSay', { net: money(w.net), owned: money(w.assets), owed: money(w.liabilities) })
        + otherLine(worthOtherNet),
    });

    /* A positive figure in the tile's ordinary ink — owed money reads as a
       positive figure, the same convention the Savings composition chart uses
       for its liability slices (the Savings Debt tile that shared it is gone;
       savings.js says why) and the Debts page uses for its own totals, where
       owing is a fact to plan around and not a red state. This comment said
       so for a release while the code beside it printed money(-liabilities)
       in the danger ink: "R -4 500" (say) in rose under a label that already says
       Debt (2026-10-20 audit, D2-06).
       Split by ledger for the same reason: an overdrawn cheque account and a
       home loan are both "owed" and live in different files, so a single total
       with no breakdown sends the reader to the wrong page to find it.

       Deliberately NOT a debt-free date. That figure depends on the extra
       payment and strategy the reader sets on the Debt page, which are inputs
       to a form and not saved anywhere this card can read — so a copy here
       would compute a different, later date and put two debt-free dates in one
       app. The tile links there instead. */
    /* Which ledger the figure above actually came from. The old test asked only
       whether BOTH were in play and otherwise fell through to a count of
       debt-page rows — so a vault whose only liability is an overdrawn account
       printed the account's balance under the words "0 active", a tile stating
       a debt and denying it in the same breath. That is this vault: R8 874 on a
       credit-card account, nothing on the Debt page at all. Each ledger now
       gets its own sentence, and the count quoted is always a count of the
       thing the figure was built from. */
    const owedAccounts = bookFigures().overdrawn;
    /* ISSUE 30. `w.active` is every active debt-page row, foreign ones
       included — worth() keeps it whole on purpose, so a foreign debt holds
       its positional key and the payoff projections do not repoint (ADR-0004).
       The FIGURE above, though, is home-only: worth() filters foreign debts
       out of `fromDebts`. Quoting the whole list under it put a rand total
       under the words "2 active" on a household with one rand bond and one
       euro one — the same "count what the figure was built from" rule the
       owedAccounts line above already follows, missed one line further down. */
    const homeActive = w.active.filter(d => !isForeign(d, S.settings.currency)).length;
    const [onAccounts, onDebtPage] = printedParts([w.fromAccounts || 0, w.fromDebts || 0], w.liabilities);
    posTile(grid, {
      label: i18n.t('dash.pos.debt'), value: money(w.liabilities, 0), fig: 'pos-debt',
      sub: w.fromDebts && w.fromAccounts
        ? i18n.t('dash.pos.debtSplit', { accounts: money(onAccounts, 0), debts: money(onDebtPage, 0) })
        : w.fromDebts > 0 ? i18n.t('dash.pos.debtActive', { count: homeActive })
          : w.fromAccounts > 0 ? i18n.t('dash.pos.debtAccounts', { count: owedAccounts })
            : i18n.t('dash.pos.debtNone'),
      view: 'debts',
      say: w.liabilities > 0
        ? i18n.t('dash.pos.debtSay', { amount: money(w.liabilities) })
        : i18n.t('dash.pos.debtSayNone'),
    });

    /* The one figure on this card that is money coming TOWARDS the household,
       so it is never red — outstanding is a warning at most. Age rather than a
       due date, for the reason owed-math.js sets out. */
    /* What the figure leaves out, named (2026-10-07 audit). owedSummary()
       holds a loan in another currency OUT of `outstanding` and hands it back
       in `otherCurrencies` for the caller to state, and the Owed page's tile
       states it. This one dropped the list, so "2 outstanding" counted a euro
       loan whose amount appeared in no figure and no sentence. Same sentence
       shape as `otherLine` on the net-worth tile above, and into the
       aria-label with the figure, for the reason that tile gives. */
    const owedOthers = owed.otherCurrencies || [];
    const owedOtherList = owedOthers.map(([sym, v]) => ctx.moneyIn(sym, v, 0)).join(' · ');
    const owedOtherLine = owedOthers.length
      ? i18n.t('dash.pos.owedOtherCurrencies', { list: owedOtherList }) : '';
    /* Nothing out in the household's own currency, but money out in another.
       The figure is right — nothing is outstanding in rand — but the words
       were not: this fell to the "nothing out" branch and then appended the
       list, so a screen reader was handed "Nothing outstanding. Open Owed
       Money. Plus € 300 owed in other currencies, not converted." — a
       sentence that denies the money and then names it — and the sub-line
       read "R 2 000 recovered Plus € 300 owed …" under R 0. Its own
       sentence instead, naming the currency "nothing" is in and leading with
       what IS out; the age stays, because how long money has been gone is
       counted in every currency (owed-math.js, "pressure before money"). */
    const owedOnlyOther = !(owed.outstanding > 0) && owedOthers.length > 0;
    /* The age clause (" · oldest out N days") continues the fragment before
       it; the other-currency sentence is a fact of its own (MT-05). */
    const owedAge = owed.oldestDays !== null ? i18n.t('dash.pos.owedOldest', { days: owed.oldestDays, count: owed.oldestDays }) : '';
    posTile(grid, {
      label: i18n.t('dash.pos.owed'), value: money(owed.outstanding, 0), fig: 'pos-owed',
      cls: owed.outstanding > 0 ? 'text-warning' : '',
      sub: owedOnlyOther
        ? [i18n.t('dash.pos.owedOnlyOther', { symbol: S.settings.currency, list: owedOtherList }) + owedAge]
        : [owed.outstanding > 0
          ? i18n.t('dash.pos.owedOpen', { count: owed.open }) + owedAge
          : (owed.entries ? i18n.t('dash.pos.owedRecovered', { amount: money(owed.recovered, 0) }) : i18n.t('dash.pos.owedNone')),
        owedOtherLine],
      view: 'owed',
      say: owedOnlyOther
        ? i18n.t('dash.pos.owedSayOnlyOther', { symbol: S.settings.currency, list: owedOtherList })
        : (owed.outstanding > 0
          ? i18n.t('dash.pos.owedSay', { amount: money(owed.outstanding), count: owed.open })
          : i18n.t('dash.pos.owedSayNone'))
          + owedOtherLine,
    });

    /* Uncoloured, deliberately. The Savings page leaves its Savings and
       Investments tiles plain and spends its colour on the two figures that
       carry a verdict — net worth and debt — and this band has to read the same
       way. Given green it becomes a second green number beside the gradient one,
       and the eye stops being able to tell which of the four is the headline. */
    /* ISSUE 88 — figures.js's own contract: a page printing one base of the
       balance book must be handed the other's drift. This tile prints the
       IMPLIED savings+investment total (balances.implied.byType above) with
       no caveat beside it, while the Savings page's own KPIs printed STATED
       and disclosed the same gap — on the committed fixture R14 500 here
       against R15 000 there, with nothing here explaining why. (Those KPIs
       lead with implied too since the 2026-11-11 audit, task 7, and carry
       this tile's sentence.) Read off
       balances.driftByType (figures.js), never recomputed: it is the exact
       figure the Savings page's own driftLine() sums, combined across both
       pool types because this tile prints them combined.

       Own keys, not the Dashboard's stale-note sentence: "since then" has no
       date on this tile to be "then" — dedicated wording names what this
       page prints instead (IMPLIED) against what the reader typed (STATED).
       driftByType is implied − stated, so a POSITIVE drift means the number
       on this tile is bigger than the stated figure — i.e. the stated
       balances read LESS — and 'Up' is named for the sign, not the word. */
    const savingsDrift = (balances.driftByType.savings || 0) + (balances.driftByType.investment || 0);
    const savingsDriftLine = Math.abs(savingsDrift) >= 1
      ? i18n.t(savingsDrift > 0 ? 'dash.pos.savingsDriftUp' : 'dash.pos.savingsDriftDown', { amount: money(Math.abs(savingsDrift), 0) })
      : '';
    const [savingsPart, investPart] = printedParts([savings, invest], savings + invest);
    posTile(grid, {
      label: i18n.t('dash.pos.savings'), value: money(savings + invest, 0), fig: 'pos-savings',
      sub: [i18n.t('dash.pos.savingsSub', { savings: money(savingsPart, 0), invested: money(investPart, 0) }),
        otherLine(savingsOthers), savingsDriftLine],
      view: 'savings',
      say: i18n.t('dash.pos.savingsSay', { amount: money(savings + invest) })
        + otherLine(savingsOthers) + savingsDriftLine,
    });
  }

  /* A credit card can honestly be tracked as an account OR as a Debt-page row,
     and nothing stops someone doing both — at which point the net worth printed
     above counts it twice. The Savings page already discloses this; stating the
     same total here without the same sentence would put two net-worth figures in
     the app, one qualified and one not, and the unqualified one first. */
  function renderOverlapNote() {
    const wrap = $('#dashPositionNote'); wrap.empty();
    const o = cardOverlap(S.accounts, S.debts);
    if (!o) return;
    wrap.append(el('div', { class: 'kpi-caveat-txt' }, icoEl(['info', 'alert-circle']),
      i18n.t('dash.overlap', { accounts: o.cardAccounts, debts: o.cardDebts })));
    const btn = el('button', { type: 'button', class: 'kpi-caveat-btn',
      'aria-label': i18n.t('dash.overlap.aria') }, i18n.t('dash.overlap.btn'));
    btn.addEventListener('click', () => ctx.switchView('debts'));
    wrap.append(btn);
  }

  /* Balances nobody has confirmed in a while.

     The Accounts page has computed this per card for a long time, but you have
     to already be on that page to learn it — so on the vault this was built
     against, fourteen of sixteen balances sat four months stale while the app
     said nothing anywhere the reader actually looks. This is the one line that
     closes the loop, and it is deliberately the quietest thing on the page:
     it reports the AGE of a figure, not a problem with it.

     It used to sit under the hero, where it qualified four cards built entirely
     out of TRANSACTIONS — which do not go stale and never depended on it. It
     now sits inside the position band, under the net-worth figure those very
     balances are summed into. Same sentence, finally next to the number it is
     about, and phrased like the Savings page's copy for the same reason: this
     is the provenance of the total above, not a notice about a different page. */
  function renderStale() {
    const wrap = $('#dashStale'); wrap.empty();
    const s = stalenessSummary(S.accounts);
    if (!s.stale) return;
    const age = s.oldestDays === null ? i18n.t('dash.stale.noDate') : i18n.t('dash.stale.oldest', { days: s.oldestDays, count: s.oldestDays });
    const all = s.stale === s.total;
    const line = all
      ? i18n.t('dash.stale.all', { count: s.total })
      : i18n.t('dash.stale.some', { stale: s.stale, total: s.total });
    /* How far the transactions have ALREADY moved those balances.
       Saying a figure is old leaves the reader no way to judge whether that
       matters by a rand or by twenty thousand — on the vault this was written
       against it was twenty thousand, sitting under a net worth stated to the
       cent. The tiles keep quoting what the files SAY, deliberately: they have
       to agree with the Savings and Debt pages, which state the same figures,
       and a tile that silently reconciles itself is a third answer. So the
       correction is disclosed rather than applied.

       Summing reconcile()'s own delta, not a private recount, so this cannot
       drift from the "what's left" card that reconciles the same accounts. It
       is the exact move in NET worth because worth() splits accounts by sign
       and nets them straight back: the owned and owed halves both shift, and
       what survives is the sum of the deltas. */
    /* ISSUE 30. reconcile() itself is correct — `a.balance + delta` is
       single-account arithmetic in that account's own currency — but summing
       the deltas across accounts is not, and the comment above claims this is
       "the exact move in NET worth". That stops being true the moment two
       accounts differ in currency: on a two-currency vault this printed
       "moved them down by R 1 503 000" where the rand move was R 3 000.

       Home-currency accounts only, and the count of what that leaves out
       travels with it — the sentence below states both. */
    /* Phase 3 of ADR-0006: the same reconcile pass the what's-left card
       reads — see bookFigures() in figures.js for the counting rules. */
    const { drift, driftForeign, driftUnplaced } = bookFigures().drift;
    /* Below a whole currency unit there is nothing to report but rounding.

       The ALREADY-COUNTED sentences (2026-10-20 audit, M2-02). This note sits
       under the Where-you-stand tiles, which since ISSUE 44 print IMPLIED
       balances — the stated figure with every transaction since already added
       in. "Transactions since then add up to R X more" is the stated-basis
       sentence: true beside a figure that leaves them out, and an instruction
       to add R X a second time beside one that does not. The comment above
       still describes the decision it was written for (the tiles quoting what
       the files SAY); ISSUE 44 reversed that decision and this line was not
       moved with it. */
    const driftNote = Math.abs(drift) >= 1
      ? i18n.t(drift > 0 ? 'dash.stale.driftUpIncluded' : 'dash.stale.driftDownIncluded', { amount: money(Math.abs(drift), 0) })
      : '';
    /* Reuses the hero's own key rather than a second sentence for the same
       fact — the drift figure above covers the household's currency only, and
       this is the app's one wording for "these accounts are not in it". */
    const driftForeignNote = driftForeign
      ? ' ' + i18n.t('dash.foreignExcluded', {
        count: driftForeign,
        symbols: [...new Set(S.accounts.filter(a => isForeign(a, S.settings.currency))
          .map(a => symbolOf(a, S.settings.currency)))].join(' · '),
      })
      : '';
    /* And what the drift figure could not measure at all. The two sentences
       are complementary, not alternatives: `driftForeignNote` names accounts
       held out of the sum because they are stated in another currency, this
       names ROWS held out of every account's own implied balance because
       their dates name no day. Both are exclusions from the same figure, and
       currency.js:14's rule that neither may be silent covers them equally.
       Empty until the twelve language tables carry the sentence — see
       unreadableNote(). */
    const unplacedSentence = unreadableNote(driftUnplaced);
    const driftUnplacedNote = unplacedSentence ? ' ' + unplacedSentence : '';
    wrap.append(el('div', { class: 'kpi-caveat-txt' }, icoEl(['info', 'alert-circle']),
      i18n.t('dash.stale.line', { line, age }) + driftNote + driftForeignNote + driftUnplacedNote));
    const btn = el('button', { type: 'button', class: 'kpi-caveat-btn',
      'aria-label': i18n.t('dash.stale.aria') }, i18n.t('dash.stale.btn'));
    btn.addEventListener('click', () => ctx.switchView('accounts'));
    wrap.append(btn);
  }

  /* Each section recomputes its own totals rather than sharing one snapshot
     from renderDashboard. periodSummary is a sub-millisecond pass over the
     period's rows, and computing it inside the guard means a throw in there
     costs one card instead of all four. */
  function renderHero() {
    /* ADR-0006 Phase 3 · The period snapshot, read rather than re-composed.
       ISSUE 84 — this card asked five seams for one period. Every figure it
       prints now comes off one assembly, which is the point: the hero is where
       "two figures derived by different rules" costs the reader the most. */
    const F = periodFigures(S.period);
    const sum = F.summary;
    const bud = F.budget;
    /* ISSUE 40. SPEND against SPEND. `bud.spend` no longer holds the
       savings/investment envelopes and `spent` no longer holds the outgoings
       that fill them — both halves moved together, because a remaining figure
       built from a narrowed budget and an unnarrowed actual would be a new
       version of the same defect rather than a fix for it.

       The audit household: R14 500 budgeted against R11 590 spent left R2 910
       under a hero reading "Budget remaining this period". That R2 910 was
       R4 000 of unfilled savings envelopes less R1 090 of grocery overspend —
       two facts that had cancelled into a number that looked like headroom.
       Measured on spend alone the same household has R800 left and a grocery
       envelope already over, which is the thing worth knowing. */
    /* ADR-0005: the one "budget used" reading. `spent` here is what the Score
       chip, the Score ring's numerator and the Budget page's tile all print. */
    const used = F.used;
    const spent = used.spent;
    /* NO BUDGET FILE for this period (2026-09-29 audit). Every verdict below
       is a comparison against the plan, and there is no plan: on the first
       days of a fresh period the hero read "Over budget this period" with the whole spend
       and "0% of the R 0 income this budget plans for" — an over-budget claim
       against a budget of nothing, and a share of nothing. The test is the
       Budget page's own (`S.budgets[period]` holds no rows; see
       renderShapeNote), so the two pages agree on which periods are empty.
       What IS known — what has been spent so far — is still shown. */
    const noBudget = !(S.budgets[S.period] || []).length;
    const available = bud.spend - spent;
    /* Over or under is decided in whole cents, not on the raw float: the sums of
       signed amounts leave dust (-1e-12) that is neither over nor under, and
       the hero must not announce "Over" for it. */
    const heroNegative = !noBudget && Math.round(available * 100) < 0;
    /* The big number is the difference of the two figures the sub-line prints
       beside it, so the card adds up (2026-10-14 audit, L2a-N07). Rounding the
       true remainder on its own printed 600 under "R 401 spent of R 1 000"
       when the spend was R400,50; and a spend R0,30 over printed "0" under an
       "Over the spending budget" label. See figures.js printedRemainder. */
    const remainder = printedRemainder(bud.spend, spent);
    const meterMax = Math.max(spent, bud.spend, 1);
    const fillPct = Math.min(100, (spent / meterMax) * 100).toFixed(2);
    const markPct = bud.spend > 0 ? ((bud.spend / meterMax) * 100).toFixed(2) : null;
    /* Against the income the BUDGET states, not the income that happens to
       have landed so far — see incomeBaseFor() in money-flow.js, which now
       owns this rule for both cards that ask it. It lived here alone until the
       Score page's "Allocated of income" was found answering the same question
       off actual income and printing 102% where this line printed 100%.

       Five of this vault's eight budget files carry no income row, so the
       no-percentage branch is the normal one here, not the corner. */
    /* Both envelopes here, deliberately, where the remaining figure above takes
       only one. "How much of my income have I allocated" is a question about
       the whole plan — a rand into the emergency fund is every bit as
       allocated as a rand of groceries — and answering it off the spend
       envelopes alone would report a household that saves a fifth of its
       income as having planned for nothing. */
    /* The plan snapshot (figures.js planFigures): the whole plan, the share
       and the base it was measured against, assembled once for this hero,
       the Budget page's strip and the Report. */
    const plan = F.plan;
    const allocated = plan.allocated;
    /* sharePercentLabel, not a bare Math.round: 100.24% allocated rounding to
       "100%" sat beside the Budget page's red "over-budgeted R 97,80" tile,
       and the rounding ate the only fact the two figures disagreed on — which
       side of the line the plan is on. Same rule for "used", where 100% is
       the same kind of boundary. */
    /* No share of a plan with no income to measure it against: "0% of the R 0
       income this budget plans for" divides by nothing. A finished period with
       no budget but real income still says "0% of income budgeted" — true, and
       measured against income that exists. */
    const budgetedPct = (allocated === null || (noBudget && !(plan.incomeBase > 0)))
      ? null : sharePercentLabel(allocated, locale().decimal);
    /* ISSUE 36. WHICH income that percentage is of, when it is not the one
       printed six inches to the left.

       The denominator choice is deliberate and stays: "of income budgeted"
       measures the plan against the income the plan was built on, which is
       why incomeBaseFor prefers `budgetIncome`. What was wrong was that the
       hero states BOTH numbers and named neither. On the `BudgetAudit`
       household on 2026-09-02 the income line read R40 000 — a R35 000 salary
       plus a R5 000 family gift — and the line under "Budgeted" read "41% of
       income budgeted", which is 14 500 / 35 000. One card, one word "income",
       two figures, and no way for a reader to work out that the two were
       answering different questions.

       Named only when the two actually differ. On the common vault, where the
       budget's income row and the period's income agree, the extra clause
       would be noise qualifying nothing. */
    const incomeBase = plan.incomeBase;
    const baseDiffers = plan.baseDiffers;
    const usedPct = used.used === null ? null : sharePercentLabel(used.used, locale().decimal);
    /* ADR-0007 · Hero spent is the one numerator. Headline, meter and tag read
       budgetUsed().spent; the sub-line and stat printed GROSS beside them.
       The three adjustments that make them differ are named, not subtracted. */
    /* Every qualifier printed beside the figure — these three, and the
       scheduled-ahead, funded-from-savings and foreign lines below — comes
       from ONE builder, heroQualifiers() at the foot of this file, so the
       headless API (src/api.js) can hand a sibling plugin the sentences that
       qualify this figure rather than its own copy of one of them (2026-10-07
       audit). Grouped here by the line each one prints on. */
    /* HOW FAR THE STATEMENTS REACH (2026-11-25 audit, NUM-1/NUM-2). Every
       figure on this card is right for the rows it was given, and on the
       owner's vault the rows stopped a week before his new period began: a
       huge "R 0 spent" read as a fact about the period rather than about the
       import. committed.js statementReach is the ONE rule — the same accounts
       and the same knownTo date the health card leaves a half-imported period
       out by — so the hero of a period the card left out says why. heroFacts
       (foot of this file) is shared with the headless API. */
    const facts = heroFacts(ctx, S.period);
    const qualifiers = heroQualifiers(F, money, facts);
    const linesOf = line => qualifiers.filter(q => q.line === line).map(q => q.text);
    const subLine = parts => (parts.length ? el('div', { class: 'hero-sub hero-sub--ahead' }, factLines(parts)) : '');
    const spentNoteParts = [...linesOf('spent')];
    /* ISSUE 40. The stat column states the WHOLE plan (R14 500) while the hero
       above it now measures against the spend envelopes alone (R10 500). Both
       are right for their own question and the card must not leave a reader to
       discover the R4 000 gap by subtraction — that is the shape this whole
       audit keeps finding. Named only when there IS a set-aside envelope. */
    /* ISSUE 43. Budgeted BESIDE moved. The envelopes' own actuals are R0 and
       will stay R0 while the funding rows are categorised Transfer — there is
       no link from a transfer row to a budget category, and this repo does not
       guess at free text (worth.js's cardOverlap says why). What can be
       answered honestly is the aggregate, so the reader compares two totals
       instead of being shown a per-envelope zero that is not true.

       movedToFunds() pairs the legs, so money shuffled between two funds is
       not counted as fresh saving — the same reading the score's own saving
       rate takes, from the same function. */
    /* "OF WHICH" (2026-09-29 audit, Ruan's decision). The stat prints the whole
       plan and the hero's sub-line prints the SPENDING budget; the difference
       between them is exactly this set-aside figure, so it is worded as a part
       of the plan rather than as a second thing. A reader subtracts the two
       printed numbers and lands on the denominator of "spent of … spending
       budget" and of the used-percentage, which is the whole point.
       `plan.setAside` is planFigures' own — budgetTotalsOf's bucket — not a
       recomputation. */
    const moved = (plan.setAside || 0) > 0 ? movedToFunds(S.period) : 0;
    /* SAVING THAT CANNOT BE SEEN YET (2026-11-25 audit, NUM-3). Saving is
       counted only when the money is seen ARRIVING in a fund (ADR-0006
       amendment), so a fund whose own statements stop before this period read
       "R 0 of R 2 000 saved so far" — a claim about the household that is only
       a fact about the import. Said that way instead, the set-aside amount kept.
       Only where the sentence would print R 0: anything seen moving was moved. */
    const fundsShort = Math.round(moved) === 0 ? facts.fundsBefore : null;
    const setAsideNote = (plan.setAside || 0) <= 0 ? ''
      : fundsShort
        ? i18n.t('dash.stat.setAsideUnseen', { amount: money(plan.setAside, 0), date: dateText(fundsShort) })
        : i18n.t('dash.stat.ofWhichSetAside', {
          amount: money(plan.setAside, 0), moved: money(moved, 0),
        });

    const hero = $('#heroCard'); hero.empty();
    const cur = S.settings.currency;
    /* With no plan the big number is what was spent, not a remainder of it. */
    const heroText = noBudget ? money(spent, 0) : money(Math.abs(remainder.value), remainder.decimals);
    const heroNum = el('div', { class: `hero-num${heroNegative ? ' hero-num--negative' : ''}${longFig(heroText)}` },
      el('small', {}, cur), heroText.slice(cur.length + 1));
    const meter = el('div', { class: `hero-meter${heroNegative ? ' over' : ''}` },
      el('i', { style: `width:${fillPct}%` }));
    if (markPct !== null) meter.append(el('span', { class: 'hero-mark', style: `left:${markPct}%`, 'aria-hidden': 'true' }));
    /* Money that ARRIVED but is not in the Income figure: deposits nobody has
       categorised, plus deposits under a category name no file answers to.

       Not counted as income on purpose — an uncategorised deposit may be a
       transfer in from savings, and guessing would inflate every ratio built on
       income. But the tile is read as "what came in this period", and on the
       vault this was found in, one period was quietly, materially short of
       that. So it says so, the way the donut below already discloses its own
       gap.
       Refunds are deliberately NOT in here: they are money back inside a
       category, already netted off that category's own actual, and calling
       them uncounted income would be the noise that stops people reading the
       line at all. Silent under a currency unit, where only rounding lives. */
    const inUncounted = (sum.uncatIncome || 0) + ((sum.unknown && sum.unknown.income) || 0);
    /* ISSUE 28. Every figure on this hero — available, income, budgeted, spent
       and the meter — is built from periodSummary, which now holds foreign
       accounts OUT because a rand total cannot include rupiah. Held out is
       fine; held out SILENTLY is not, and this is the most-read card in the
       app, so the sentence goes here rather than only on the page where the
       accounts live. */
    const foreignNote = factLines(linesOf('foreign'));
    /* With no budget the big figure IS what was spent and its own sub-line says
       "Total spent"; a third stat printing the same words over the same number
       said it twice (2026-11-25 audit, NUM-1). The stat steps aside there. */
    const spentStat = noBudget ? '' : el('div', { class: 'stat' },
      el('div', {}, el('div', { class: 'sl' }, i18n.t('dash.stat.spent'))),
      el('div', {}, el('div', { class: 'sv' }, money(used.spent, 0)),
        /* Toned by ONE rule shared with the Budget strip (figures.js
           usedToneClass, 2026-10-20 audit MT-14): plain under the 85% mark,
           warning from it, danger past 100%. It was `tag warn` always, so
           49% used with a day of the period left read as a warning and the
           colour said nothing at all. */
        usedPct !== null ? el('div', { class: 'st' }, el('span', { class: `tag${usedToneClass(used) ? ' ' + usedToneClass(used) : ''}` }, i18n.t('dash.stat.used', { pct: usedPct }))) : ''));
    const statCol = el('div', { class: 'stat-col' },
      el('div', { class: 'stat' },
        el('div', {}, el('div', { class: 'sl' }, i18n.t('dash.stat.income'))),
        el('div', {}, el('div', { class: 'sv grad-txt' }, money(sum.income, 0)),
          inUncounted >= 1 ? el('div', { class: 'st' }, i18n.t('dash.stat.notIncome', { amount: money(inUncounted, 0) })) : '')),
      el('div', { class: 'stat' },
        el('div', {}, el('div', { class: 'sl' }, i18n.t('dash.stat.budgeted'))),
        el('div', {}, el('div', { class: 'sv' }, money(plan.total, 0)),
          (budgetedPct !== null || setAsideNote)
            ? el('div', { class: 'st' }, factLines([
              budgetedPct === null ? '' : baseDiffers
                ? i18n.t('dash.stat.allocatedOf', { pct: budgetedPct, amount: money(incomeBase, 0) })
                : i18n.t('dash.stat.allocated', { pct: budgetedPct }),
              setAsideNote,
            ]))
            : '')),
      spentStat);
    if (foreignNote.length) statCol.append(el('div', { class: 'stat stat-note' }, el('div', { class: 'st' }, foreignNote)));
    /* A real <button>, not a plain <div> — this is the app's clearest
       statement of outstanding work and, until now, the one figure on the
       whole hero a reader could not act on or even reach from a keyboard.
       class="stat" rather than a new component: the global button reset in
       styles.css (".budget-app-root button") already neutralises Obsidian's
       and the browser's native chrome, and .stat's own rules (cascade order
       puts them after the reset) still decide the flex row, the baseline
       alignment and the border — so a <button class="stat"> lays out exactly
       like the <div> it replaces. openUncategorised() below is the same
       drill-through openCategory() already does, pointed at the '__none__'
       sentinel shell.js's static "Uncategorised" option and transactions.js's
       own filter both already understand.

       No new aria-label, and no new i18n key for one: the button's own text
       — "Uncategorised", the count, "Review" — already reads as the thing
       being activated, the same call the health card's fig() makes just
       above in this file for exactly the same reason. */
    if (sum.uncategorised > 0) statCol.append(
      el('button', { type: 'button', class: 'stat', onclick: openUncategorised },
        el('div', {}, el('div', { class: 'sl' }, i18n.t('dash.stat.uncategorised'))),
        el('div', {}, el('div', { class: 'sv text-warning' }, String(sum.uncategorised)),
          el('div', { class: 'st' }, i18n.t('dash.stat.review')))));
    /* A category name no category file answers to — its OWN state, not a
       flavour of uncategorised, and the reason this tile exists at all.

       Deleting a category leaves the name on its rows by design, and there is
       no rename UI, so renaming one means editing the file and orphaning every
       row that used it. Nothing said so: `catType` answered null, which reads
       downstream as "not income", so an orphaned DEPOSIT was counted by
       nothing, and an orphaned TRANSFER category silently turned every past
       transfer into real spending. The count is of CATEGORIES, since that is
       what the reader has to go and fix.

       The names used to ride ONLY on a hover title — a pointer with no wall of
       text on a phone, the comment used to say, except a phone has no hover:
       touch never fires it, so the one thing a reader needs to actually go and
       fix (WHICH categories) was unreachable on the platform this plugin
       explicitly targets. They are visible text on the tile now, truncated to
       MISSING_NAMES_SHOWN with a "+N more" tail so a vault with many orphaned
       names still fits the card; the title stays too, as a full-list fallback
       where hover does exist. */
    if (sum.unknown && sum.unknown.count > 0) {
      const MISSING_NAMES_SHOWN = 3;
      const names = sum.unknown.names;
      const shown = names.slice(0, MISSING_NAMES_SHOWN).join(', ');
      const restCount = names.length - MISSING_NAMES_SHOWN;
      const namesLine = restCount > 0
        ? i18n.t('dash.stat.missingNames', { names: shown, count: restCount })
        : shown;
      /* Audit finding #5: dash.stat.missingSub says "{count} transactions —
         recategorise" as plain text on a tile that did nothing when tapped —
         copy naming an action the element could not perform, right beside the
         Uncategorised tile a few lines above that already IS a button
         (openUncategorised). A real <button>, same "stat" pattern as that
         sibling — the global button reset plus .stat's own rules already lay
         it out identically to the <div> it replaces (see the comment on the
         uncategorised button below for why no new CSS is needed).
         openMissingCategories() is the same drill-through as the donut's, with
         the Transactions page's "Missing categories" option (built from the
         names on the rows, transactions.js) so the tap lands on exactly the
         rows this tile counts, and says so when it leaves one out. */
      statCol.append(
        el('button', { type: 'button', class: 'stat', onclick: openMissingCategories },
          el('div', {}, el('div', { class: 'sl' }, i18n.t('dash.stat.missing'))),
          el('div', {}, el('div', { class: 'sv text-warning' }, String(names.length)),
            el('div', { class: 'st' }, i18n.t('dash.stat.missingSub', { count: sum.unknown.count })),
            el('div', { class: 'st', title: names.join(', ') }, namesLine))));
    }
    const hour = new Date().getHours();
    const greeting = i18n.t(hour < 5 ? 'dash.greet.evening' : hour < 12 ? 'dash.greet.morning' : hour < 18 ? 'dash.greet.afternoon' : 'dash.greet.evening');
    /* The hero always glows, in its own colour: the green of its gradient, or
       the red it turns when the budget is overspent (styles.css .bud-shine). */
    decorate(() => {
      motion.count(heroNum, { key: 'hero', tone: heroNegative ? 'poor' : 'good', ms: 1100 });
      Array.from(statCol.querySelectorAll('.sv')).forEach((sv, i) => motion.count(sv, { key: `stat-${i}` }));
      /* Sparks in the meter's own colour: green fill, or the red of an over meter. */
      motion.bar(meter, { key: 'hero-meter', value: fillPct, stops: [Number(fillPct)], tones: [heroNegative ? 'poor' : 'good'], times: [600] });
    });

    hero.append(el('div', { class: 'hero-grid' },
      el('div', {},
        S.settings.household ? el('div', { class: 'hero-greet' }, i18n.t('dash.greet.line', { greeting, name: S.settings.household })) : '',
        el('div', { class: 'hero-lbl' }, noBudget
          /* The Budget page's own words for a period with no budget yet; a
             finished period is not "new", so it says what the export says. */
          ? i18n.t(S.period >= currentPeriod() ? 'bud.fresh.title' : 'bx.doc.noteNoBudget')
          : i18n.t(heroNegative ? 'dash.hero.overspent' : 'dash.hero.remaining')),
        heroNum,
        /* Named for the harvest: the greeting above is conditional on
           `household:` being set, so addressing this line by sibling index read
           the set-aside note instead on any vault without one. */
        el('div', { class: 'hero-sub', 'data-fig': 'hero-budget' }, noBudget
          ? i18n.t('dash.stat.spent')
          : i18n.t('dash.hero.sub', { spent: money(used.spent, 0), budgeted: money(bud.spend, 0) })),
        subLine(spentNoteParts),
        /* ISSUE 35. The window this card's figures stop at, and what is on the
           other side of it.

           periodSummary now closes at today rather than at the month's end,
           because a gift dated the 28th and three gym charges dated the 10th,
           17th and 24th were being counted on the 2nd as money that had moved.
           Narrowing a figure is an exclusion like any other, so it is named:
           the rows are still in the ledger, still in the period, and still
           coming. `income + spend`, as one gross figure — the reader is being
           told how much of the month is not yet in these numbers, not asked to
           reconcile a second net. Silent on a finished period, where there is
           no other side. */
        subLine(linesOf('scheduled')),
        /* ISSUE 41. Money that left an earmarked fund. Held out of the budget
           comparison above — a pram bought from the baby fund is not the
           grocery envelope being blown — and therefore said out loud, because
           a figure this card stopped counting is an exclusion like any other. */
        subLine(linesOf('funds')),
        /* How far the statements reach (NUM-1/NUM-2), quiet and last: a fact
           about the import that qualifies every figure above it. */
        subLine(linesOf('imported')),
        /* A meter of spent against nothing is a full bar with no meaning. In
           its place, for a period still to be planned, the way on: the Budget
           page, whose banner copies the most recent earlier budget. The
           Dashboard only navigates — the copy is that page's act, with its
           draft and its Save, not something to do behind the reader's back. */
        noBudget
          ? (S.period >= currentPeriod()
            ? el('button', { type: 'button', class: 'btn btn-ghost hero-next', onclick: () => ctx.switchView('budgets') },
              i18n.t('dash.hero.setUpBudget'))
            : '')
          : meter),
      statCol));
  }


  /* The category rows behind the Budget-vs-Actual table — and, since ADR
     "the report reads what the view reads" (see views/report.js), the ONLY
     place that computes them. Pulled out of renderBudgetTable so the report
     page can show the exact same Budget/Actual/Remaining figures the
     Dashboard shows for the same period, rather than a second copy of this
     assumed-spend/orphaned-category logic drifting from this one the way
     income and saving-rate already have twice in this codebase. Pure of the
     DOM: returns data, renderBudgetTable (and now report.js) draw it. */
  /* budgetVsActualRows moved to src/figures.js in Phase 3 of ADR-0006; the
     comment above it stays as the record of the rule. */
  function renderBudgetTable() {
    const t = $('#dashBudget'); t.empty();
    $('#dashBudgetSub').textContent = `${periodMonthName(S.period)} · ${periodTitle(S.period)}`;
    t.append(el('thead', {}, el('tr', {},
      el('th', { scope: 'col' }, i18n.t('dash.col.category')), el('th', { scope: 'col', class: 'num' }, i18n.t('dash.col.budget')), el('th', { scope: 'col', class: 'num' }, i18n.t('dash.col.spent')),
      el('th', { scope: 'col', style: 'width:26%' }, ''), el('th', { scope: 'col', class: 'num' }, i18n.t('dash.col.remaining')))));
    const body = el('tbody', {});
    const sorted = budgetVsActualRows(S.period);
    let lastType = null;
    for (const r of sorted) {
      const cat = r.cat;
      if (r.type !== lastType) {
        lastType = r.type;
        /* The Budget page's own group label (typeGroupLabel), not the raw
           stored key: this row printed "income", "expense" in lowercase and
           in English under every language, beside a Budget page printing
           "Income", "Everyday expenses" for the same groups (2026-10-20
           audit, D1-07 / MT-04). */
        body.append(el('tr', { class: 'type-row' }, el('td', { colspan: '5' }, typeGroupLabel(r.type))));
      }
      /* Phase 3 of ADR-0006: the row's status comes with the row. */
      const { pct, over, unbudgeted, near } = r;
      /* Spending in a category nobody budgeted for is over budget by the whole
         amount, and it used to be the one kind of overspend this table said
         nothing about: the Remaining cell was left blank whenever there was no
         budget to subtract from. Three such rows on this vault came to R995,
         which is why the column did not add up to the figure in the hero. A
         blank cell reads as "nothing to report" — the opposite of the truth. */
      // An assume-spent row is on budget by construction, and a zero-budget one
      // has nothing to be over — neither is the unbudgeted-spending case.
      const barCls = r.type === 'income' ? '' : (over || unbudgeted) ? ' bg-danger' : near ? ' bg-warning' : '';
      /* Clamped to 0–100 at the one place it becomes a width (2026-10-20
         audit, M1-11). A refund bigger than the category's spend leaves the
         row's Actual negative — a true figure, printed as it is — and
         budgetRowStatus's share follows it below zero; "width:-40%" is not a
         width, the browser drops the declaration, and the bar rendered as
         nothing at all rather than as the empty bar it is. */
      const barPct = Math.max(0, Math.min(100, Number(pct) || 0));
      const bar = el('div', { class: 'cat-bar' }, el('i', { class: `cat-bar-fill${barCls}`, style: `width:${barPct}%` }));
      const rem = remainingText(r, money);
      body.append(el('tr', {},
        el('td', {}, cat, r.notes ? el('div', { class: 'text-muted fine-note', style: 'margin-top:2px' }, r.notes.split('\n')[0]) : ''),
        el('td', { class: 'num' }, r.budget ? money(r.budget) : '—'),
        el('td', { class: 'num' }, money(r.actual)),
        el('td', {}, bar),
        /* An INCOME row that beat its plan is not overspent: budgetRowStatus
           reports `over` and a negative `remaining` for any row whose actual
           exceeds its budget, and this cell printed that as a red "R -1 000"
           (2026-09-29 audit). It read the Budget page's own two sentences for
           income from then; every other row followed on 2026-10-20 (D2-05),
           when an expense row still read a red "R -500,00" here beside "R
           500,00 over" on the Budget page — one row, two wordings, and the
           balance form currency.js keeps for a BALANCE on a shortfall. The
           whole cell is the Budget page's remainingText now, so the two
           pages word every row one way; red exactly when it says "over". */
        el('td', { class: `num${rem.over ? ' text-danger' : ''}` }, rem.text)));
    }
    if (!sorted.length) body.append(el('tr', {}, el('td', { colspan: '5', class: 'text-muted' }, i18n.t('dash.table.empty'))));
    t.append(body);
    /* A phone's rows are grids (statement/phone-layout.css), and a grid <tr> is
       no longer a row to VoiceOver. No labels: the columns keep their heading. */
    tableCells(t, []);
  }

  /* ---------------------------- trend chart -----------------------------
     periodsForMonths / trendPeriods / historySpan (and the comparison maths
     further down) live in trend-math.js now — pure period arithmetic,
     testable in bare node. This file draws what they compute. */
  const trendRanges = () => historicalRanges(historySpan(), i18n.t('dash.range.all'));

  /* The saved range is only honoured while it is still on offer. A vault that
     had five years and then had its oldest statements removed must not sit on a
     5Y pill that is no longer drawn — the chart would keep the old span with no
     control showing which one is active. */
  const trendRange = (ranges = trendRanges()) =>
    ranges.find(r => r.key === plugin.settings.chartTrendRange)
    || ranges.find(r => r.key === '6m')
    || ranges[0]
    || rangeFor('6m');

  function renderTrend() {
    const wrap = $('#trendChart'); wrap.empty();

    const ranges = trendRanges();
    const range = trendRange(ranges);
    /* "All" asks for everything and lets trendPeriods stop itself at the
       earliest imported month, so it is given a couple of periods of headroom:
       a pay cycle that is not a calendar month rounds its month count short,
       and the oldest period would otherwise be the one that falls off. */
    const want = periodsForMonths(range.months) + (range.key === 'all' ? 2 : 0);
    const periods = trendPeriods(want);
    const data = periods.map(p => {
      const sum = periodSummary(p);
      return {
        /* ADR-0007 · Trend spend is the one numerator: a gross figure against
           spend-only envelopes made every bar's over/under verdict a different
           question from the hero's above it. */
        p, spent: budgetUsed(p).spent, income: sum.income, budget: budgetTotals(p).spend, label: periodShortLabel(p),
        /* Whether the vault covers this period AT ALL — periodSpend's own
           count, uncapped, the same test compareTotals already relies on to
           keep a never-imported month out of its own baseline. A period that
           fails this is not "spent nothing", it is a gap nothing was ever
           imported into, and drawing it as a real zero is the spend/income
           lines doing exactly what the budget line's comment below (see
           flushBudgetRun) already refuses to do for the budget line. */
        covered: periodSpend(p, null).count > 0,
        /* The period on screen right now, mid-cycle. Always the LAST point —
           trendPeriods builds backwards from S.period and reverses — and
           whatever days of it have posted so far are real, but the point
           reads as a complete period same as every other, which on day 3 of
           a month reads as a collapse in spending nobody caused. */
        running: p === currentPeriod(),
      };
    });

    /* The pills live in the header, but they are rebuilt here so the active
       one can never disagree with the series actually drawn below. */
    const pills = $('#trendRange'); pills.empty();
    pills.append(rangePills({
      ranges,
      value: range.key,
      label: i18n.t('dash.trend.range'),
      onPick: async key => {
        plugin.settings.chartTrendRange = key;
        // Guarded like every other write in this app: a rejected
        // saveSettings() used to be an unhandled rejection. The chart still
        // redraws either way — the range picked is real in memory even if it
        // did not reach data.json, and refusing to redraw over a persistence
        // failure would make one problem look like two.
        try {
          await plugin.saveSettings();
        } catch (e) {
          toast(i18n.t('settings.err.save', { error: e.message || e }), true);
        }
        renderTrend();
      },
    }));

    /* Say when the range was cut short, rather than letting a "1Y" pill sit
       above six months of chart with nothing to explain the difference. "All"
       is exempt: it asked for exactly what it got, and a note explaining that
       the history stops where the history stops explains nothing. */
    const clamped = range.key !== 'all' && periods.length < want;
    $('#trendSub').textContent = i18n.t('dash.trend.sub', { count: periods.length })
      + (clamped ? i18n.t('dash.trend.clamped') : '');

    if (data.length < 2) {
      /* The nudge has to name a move the reader can actually make. Told to
         "import a second period" a manual household would go looking for an
         Import page that manual mode does not put in front of them — a first
         run that ends by pointing at a door it just closed. Chosen at render
         time rather than at load, so flipping the setting is enough. */
      wrap.append(el('p', { class: 'text-muted', style: 'margin:0' },
        i18n.t(S.settings.input_mode === 'manual' ? 'dash.trend.empty.manual' : 'dash.trend.empty')));
      return;
    }

    const W = 1000, H = 300;
    const c = themeColors(root);
    const max = Math.max(1, ...data.flatMap(d => [d.spent, d.budget, d.income])) * 1.12;
    /* More room under the plot on a phone, where the axis text is 32 units tall
       rather than 13 (chart.js, phoneWidth): the labels' tops would otherwise
       sit 5 units below the baseline they label. */
    const s = scales({ w: W, h: H, count: data.length, max, padB: phoneWidth() ? 52 : 40 });
    const over = d => d.budget > 0 && d.spent > d.budget;
    const { svg, add } = createChart({
      w: W, h: H,
      label: i18n.t('dash.trend.aria', { count: data.length }),
    });

    const fill = areaGradient(add, 'trendSpentArea', c.success);
    gridlines(add, s, W);

    /* One area fill per unbroken run of COVERED periods, never one continuous
       shape across the whole width — the same reasoning as flushBudgetRun
       just below, applied to the fill under the spend line rather than the
       budget line drawn on top of it. A gap the vault never imported has no
       real zero to fill down to, and a single areaPath spanning the whole
       chart drew exactly that V across it. */
    let spentAreaRun = [];
    const flushSpentArea = () => {
      if (spentAreaRun.length > 1) add('path', { d: areaPath(spentAreaRun, s.baseline), fill });
      spentAreaRun = [];
    };
    data.forEach((d, i) => {
      if (d.covered) spentAreaRun.push([s.x(i), s.y(d.spent)]);
      else flushSpentArea();
    });
    flushSpentArea();

    /* One dashed run per unbroken stretch of BUDGETED periods, never a single
       line across the lot.

       A period with no budget file returns 0 from budgetTotals, and drawing
       that lands the line on the baseline — which reads as "you budgeted
       nothing", when what happened is that nothing was budgeted. On this vault
       a 1Y range covers four such months and the line visibly collapsed into
       the floor across them. The focus dot below already refuses to mark those
       points (see budgetMark) and the readout already hides the budget row for
       them; the line was the last thing still asserting the zero. Breaking the
       run also stops a straight leg being drawn ACROSS the gap, which would
       invent a budget for every month it passed over. */
    const budgetLine = { stroke: 'currentColor', 'stroke-opacity': '0.28', 'stroke-width': '1.5' };
    let run = [];
    const flushBudgetRun = () => {
      if (run.length > 1) {
        add('polyline', {
          points: run.map(pt => pt.join(',')).join(' '), fill: 'none',
          ...budgetLine, 'stroke-dasharray': '5 6', 'stroke-linecap': 'round',
        });
      } else if (run.length === 1) {
        /* A budgeted period sitting alone between two unbudgeted ones has no
           leg to be drawn as. It still gets a mark, or the one month someone
           did set a budget for would be the only one the chart never mentions. */
        add('circle', { cx: run[0][0], cy: run[0][1], r: '2', fill: 'currentColor', 'fill-opacity': '0.28' });
      }
      run = [];
    };
    data.forEach((d, i) => {
      if (d.budget > 0) run.push([s.x(i), s.y(d.budget)]);
      else flushBudgetRun();
    });
    flushBudgetRun();

    /* Income sits above spend in a healthy period, so it is drawn before the
       spend line and thinner — it is context for the spend line, not a rival
       to it.

       Broken into runs of COVERED periods for the same reason as the spend
       area above it: one continuous path across a never-imported gap draws
       income falling to zero for a month nobody's statement ever reached. */
    let incomeRun = [];
    const flushIncome = () => {
      if (incomeRun.length > 1) {
        add('path', {
          d: linePath(incomeRun),
          fill: 'none', stroke: c.info, 'stroke-opacity': '0.85',
          'stroke-width': '2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round',
        });
      } else if (incomeRun.length === 1) {
        add('circle', { cx: incomeRun[0][0], cy: incomeRun[0][1], r: '2', fill: c.info, 'fill-opacity': '0.85' });
      }
      incomeRun = [];
    };
    data.forEach((d, i) => {
      if (d.covered) incomeRun.push([s.x(i), s.y(d.income)]);
      else flushIncome();
    });
    flushIncome();

    /* Segment by segment rather than one polyline, so a period that broke its
       budget colours only the legs touching it. Kept in a list so the two legs
       touching a focused point can thicken without the rest of the line
       moving — see focusAt below.

       Still ONE entry pushed per pair, covered or not — focusAt indexes this
       array by data index (k === i - 1 || k === i), so dropping an entry for
       a gap pair would shift every later index out from under that lookup.
       A gap leg is drawn at opacity 0 instead: present for the indexing,
       invisible on screen, and .is-on only ever changes stroke-width (see
       styles.css), so a focused gap leg cannot be highlighted back into view. */
    const segs = [];
    for (let i = 1; i < data.length; i++) {
      const gap = !data[i - 1].covered || !data[i].covered;
      /* The leg leading INTO the running period is real data, drawn with a
         dash rather than hidden — that period is not a gap, it is simply not
         finished yet, and the dash is the disclosure (see the note appended
         below the chart). */
      const dashed = !gap && data[i].running;
      segs.push(add('line', {
        class: 'trend-seg',
        x1: s.x(i - 1), y1: s.y(data[i - 1].spent), x2: s.x(i), y2: s.y(data[i].spent),
        stroke: over(data[i - 1]) || over(data[i]) ? c.danger : c.success,
        'stroke-width': '2.5', 'stroke-linecap': 'round',
        opacity: gap ? '0' : '1',
        ...(dashed ? { 'stroke-dasharray': '5 5' } : {}),
      }));
    }

    /* Past a dozen points the dots merge into a bead chain and stop being
       readable — a year of weekly periods is 52 of them. The line carries the
       shape on its own from there, and the focus marks below still land on
       every period whether or not it wears a dot.

       Nothing drawn at all for an uncovered period — there is no real figure
       under it to mark. The running period keeps its dot but draws it
       hollow (no fill) so it reads as still-open rather than a settled
       reading like every other point on the line. */
    if (data.length <= 12) {
      data.forEach((d, i) => {
        if (!d.covered) return;
        add('circle', {
          cx: s.x(i), cy: s.y(d.spent), r: '5',
          fill: d.running ? 'none' : c.hole, stroke: over(d) ? c.danger : c.success, 'stroke-width': '2.5',
        });
      });
    }

    /* ------------------------- the focused period -------------------------
       Built ONCE and moved, never rebuilt: a pointermove fires many times a
       second, and adding and removing five nodes each time is the difference
       between a chart that tracks the finger and one that lags behind it.
       Inert to the pointer, or the marks would sit between the finger and the
       chart they are marking. Hidden at rest by CSS, on .is-focus. */
    const focusG = add('g', { class: 'trend-focus', 'pointer-events': 'none' });
    const cross = add('line', {
      y1: s.padT, y2: s.baseline, stroke: 'currentColor', 'stroke-opacity': '0.28',
      'stroke-width': '1.5', 'stroke-dasharray': '3 4',
    }, focusG);
    const halo = add('circle', { r: '11', 'fill-opacity': '0.18' }, focusG);
    const budgetMark = add('circle', { r: '3.5', fill: 'currentColor', 'fill-opacity': '0.5' }, focusG);
    const incomeMark = add('circle', { r: '4', fill: c.info }, focusG);
    const spentMark = add('circle', { r: '6', fill: c.hole, 'stroke-width': '3' }, focusG);

    /* The readout is HTML rather than SVG text: the chart is drawn into a fixed
       1000-unit viewBox and scaled by CSS, so SVG text at font-size 13 renders
       at about 4px once the card is phone-width. HTML sits outside that scaling
       and stays legible at any size. */
    const tipBox = el('div', { class: 'trend-tip', role: 'status' });
    const tipHead = el('div', { class: 'trend-tip-head' });
    const tipRow = (cls, name) => {
      const swatch = el('i', { class: `trend-tip-dot ${cls}` });
      const val = el('span', { class: 'trend-tip-val num' });
      return {
        node: el('div', { class: 'trend-tip-row' },
          swatch, el('span', { class: 'trend-tip-name' }, name), val),
        swatch, val,
      };
    };
    /* The legend above the chart names these three series. Reusing its keys is
       not laziness — a readout that called them anything else would be a
       second, subtly different vocabulary for the same three lines. */
    const rSpent = tipRow('is-spent', i18n.t('shell.legend.spent'));
    const rBudget = tipRow('is-budget', i18n.t('shell.legend.budget'));
    const rIncome = tipRow('is-income', i18n.t('shell.legend.income'));
    const tipDelta = el('div', { class: 'trend-tip-delta' });
    tipBox.append(tipHead, rSpent.node, rBudget.node, rIncome.node, tipDelta);

    function focusAt(i) {
      const d = data[i];
      const x = s.x(i), y = s.y(d.spent);
      const bad = over(d);
      const key = bad ? c.danger : c.success;

      cross.setAttribute('x1', x); cross.setAttribute('x2', x);
      halo.setAttribute('cx', x); halo.setAttribute('cy', y); halo.setAttribute('fill', key);
      /* No mark and no rows for a period the vault never covers — see
         `covered` above the run-breaking logic. Hidden by opacity, the same
         device budgetMark already uses just below, so the node stays in
         place and only the drawing of it turns off. */
      halo.setAttribute('opacity', d.covered ? '1' : '0');
      spentMark.setAttribute('cx', x); spentMark.setAttribute('cy', y);
      spentMark.setAttribute('stroke', key);
      spentMark.setAttribute('opacity', d.covered ? '1' : '0');
      incomeMark.setAttribute('cx', x); incomeMark.setAttribute('cy', s.y(d.income));
      incomeMark.setAttribute('opacity', d.covered ? '1' : '0');
      /* A period with no budget set has no budget point to mark — s.y(0) would
         park a dot on the baseline that reads as "budgeted nothing" rather than
         "nothing budgeted". */
      budgetMark.setAttribute('cx', x); budgetMark.setAttribute('cy', s.y(d.budget));
      budgetMark.setAttribute('opacity', d.budget > 0 ? '1' : '0');

      svg.classList.add('is-focus');
      /* Only the legs TOUCHING the point thicken. Brightening the whole line
         would say "this series", when what is being pointed at is one period. */
      segs.forEach((n, k) => n.classList.toggle('is-on', k === i - 1 || k === i));

      tipHead.textContent = d.label;
      /* Spent and income are hidden together, never shown half-true: a gap
         period has neither figure, so a reader focusing it gets the period
         label and nothing under it rather than two zeroes that look like a
         reading. TODO(i18n): dash.trend.tip.noImport — "Not imported — no
         transactions land in this period." */
      rSpent.node.classList.toggle('hidden', !d.covered);
      rIncome.node.classList.toggle('hidden', !d.covered);
      rSpent.val.textContent = money(d.spent);
      rSpent.swatch.classList.toggle('is-over', bad);
      rIncome.val.textContent = money(d.income);
      rBudget.val.textContent = money(d.budget);
      rBudget.node.classList.toggle('hidden', !(d.budget > 0));
      const gap = d.budget - d.spent;
      /* The running period's figures are not final, so a claim like "R400
         under budget" would be read as the month's result rather than a
         moving target — the same trap compareBaseline's own note exists to
         close for the comparison column. TODO(i18n):
         dash.trend.tip.inProgress — "Still in progress — not the final
         figure for this period." */
      tipDelta.textContent = !d.covered ? ''
        : d.running ? i18n.t('dash.trend.tip.inProgress')
          : d.budget > 0 ? i18n.t(bad ? 'dash.trend.tip.over' : 'dash.trend.tip.under', { amount: money(Math.abs(gap)) })
            : '';
      tipDelta.classList.toggle('is-over', bad && d.covered && !d.running);

      /* Placed in PERCENT of the wrap rather than in pixels, which is what lets
         this skip a second measurement: the svg is width:100% height:auto over
         a fixed viewBox, so a point's x is exactly x/W of the wrap's width
         however wide the card happens to be.

         Both edges get their own anchoring. Centred on the first point the box
         hangs off the left of the card, and on the last point off the right —
         on a phone that is most of the readout gone. It stops being centred on
         the point there; the crosshair is what says which period this is. */
      const px = (x / W) * 100;
      const low = y < H * 0.42;              // near the top: flip below the point
      tipBox.style.left = `${px}%`;
      tipBox.style.top = `${(y / H) * 100}%`;
      tipBox.style.transform =
        `translate(${px < 16 ? '0%' : px > 84 ? '-100%' : '-50%'}, ${low ? '0' : '-100%'})`;
      tipBox.classList.toggle('is-below', low);
      tipBox.classList.add('is-on');
    }

    function clearFocus() {
      svg.classList.remove('is-focus');
      for (const n of segs) n.classList.remove('is-on');
      tipBox.classList.remove('is-on');
    }

    const wired = trackPoints({
      svg, w: W, xs: data.map((d, i) => s.x(i)), onFocus: focusAt, onClear: clearFocus,
    });

    /* Only where the readout could not be wired at all. An engine with no
       PointerEvent gets what it always got: a native <title> per period, on an
       invisible full-height strip so there is something to hold that is bigger
       than a dot. Assembled from the same three legend labels as the readout
       rather than from a sentence of its own — this used to be hardcoded
       English, which no amount of switching the interface language fixed. */
    if (!wired) {
      data.forEach((d, i) => {
        const hit = add('rect', {
          x: s.x(i) - s.innerW / (data.length * 2), y: s.padT,
          width: s.innerW / data.length, height: s.innerH, fill: 'transparent',
        });
        /* Same gap the HTML readout hides: nothing to report for a period the
           vault never covers, and a native title carrying two zeroes is as
           misleading as the dot it stands in for. */
        tip(add, hit, d.covered
          ? `${d.label} — `
            + `${i18n.t('shell.legend.spent')} ${money(d.spent)}`
            + ` · ${i18n.t('shell.legend.budget')} ${money(d.budget)}`
            + ` · ${i18n.t('shell.legend.income')} ${money(d.income)}`
          : d.label);
      });
    }

    axisLabels(add, s, data.map(d => d.label), H);
    wrap.append(svg, tipBox);

    /* Said once, out loud, rather than only on hover — a phone user swiping
       through this card may never focus the last point at all, and the shape
       of the line (see the dashed leg and hollow dot above) is not itself
       readable as "not final" to someone who has not been told the code. The
       tooltip's own shorter version (dash.trend.tip.inProgress) covers the
       reader who does focus it; this covers everyone else.
       TODO(i18n): dash.trend.inProgress — "The current period is still in
       progress — its point on the chart will keep moving until it ends." */
    if (data.length && data[data.length - 1].running) {
      /* Not `donut-note` — that class's `flex: 1 1 100%` assumes the donut's
         own flex wrap (.donut-wrap), which #trendChart is not. Same look,
         written locally rather than borrowing a rule tied to a layout this
         card does not have. */
      wrap.append(el('p', { class: 'text-muted fine-note', style: 'margin:10px 0 0;line-height:1.5' },
        i18n.t('dash.trend.inProgress')));
    }
  }

  /* --------------------------- category split ---------------------------
     A donut of where the period's money actually went. Deliberately NOT a
     second ranked list: the table below already ranks categories against their
     budgets, and what that cannot show is proportion of the whole. */
  const SPLIT_SLICES = 8;
  /* Which categories of "Where it went" are expanded into their subcategories
     (ADR-0010, issue #186). NOT remembered: it is emptied on arriving at the
     Dashboard (see replayDashMotion in the provide below), so a visit starts
     collapsed. It does survive a re-render in place — a range pill, a theme
     flip, a vault change — which would otherwise shut the row under the reader's
     finger. A name with no expansion in the new render is simply not open. */
  const splitOpen = new Set();

  function catColor(name) {
    return S.categories.find(c => c.name === name)?.color || '#888';
  }

  /* Ranges offered by "Where it went". A LOCAL list, deliberately not
     historicalRanges() from chart.js: that table feeds the trend chart too, and
     adding a 1-month entry to it would put a 1M pill on a chart that plots one
     point per period and cannot usefully draw a single one.

     The long end is earned exactly as the trend's is, and for the same reason:
     on three years of statements a five-year average and an all-time average
     are the same column printed twice, and a reader switching between them
     learns only that the control does nothing. So All appears past a year of
     history and 5Y only past five.

     `periods` really is periods here, not months — this card averages PAY
     CYCLES, and the count that goes into compareTotals() has to be a count of
     THOSE, never a count of calendar months. That is not the same as the
     fixed entries staying LITERAL counts, which they used to: "3M" read as 3
     periods flat, so on a fortnightly vault it averaged the three fortnights
     before this one — six weeks — under a pill that also sits, unqualified,
     beside the trend chart's own "3M", which genuinely means three months
     there (periodsForMonths() converts it). One label, two spans, on one
     screen. So the fixed entries are converted through periodsForMonths()
     exactly as the trend's are: "3M" now means the periods a fortnightly
     vault would actually see across three calendar months (six or seven of
     them), same as it always meant on a monthly vault, where a month is a
     period and the conversion is a no-op. Only "Last month" stays a literal
     1 — it names the single period immediately before this one, not a span
     of months to convert. */
  const splitRanges = () => {
    const span = historySpan();
    const out = [
      { key: '1m', label: i18n.t('dash.split.r1m'), periods: 1 },
      { key: '3m', label: '3M', periods: periodsForMonths(3) },
      { key: '6m', label: '6M', periods: periodsForMonths(6) },
      { key: '1y', label: '1Y', periods: periodsForMonths(12) },
    ];
    if (span > 60) out.push({ key: '5y', label: '5Y', periods: periodsForMonths(60) });
    if (span > 12) out.push({ key: 'all', label: i18n.t('dash.range.all'), periods: periodsForMonths(span) + 2 });
    return out;
  };

  /* Same rule as the trend's: a saved range is honoured only while it is still
     on offer, so a vault whose oldest statements are removed cannot sit on an
     All baseline with no pill lit to say so. */
  const splitRange = (ranges = splitRanges()) =>
    ranges.find(r => r.key === plugin.settings.splitCompareRange)
    || ranges.find(r => r.key === '3m')
    || ranges[0];

  /* The comparison baseline: arithmetic from trend-math (compareTotals,
     elapsedDays — see there for the part-period trap this exists to avoid),
     presentation decided here. */
  function compareBaseline() {
    const r = splitRange();
    const days = elapsedDays();
    const core = compareTotals(r.periods, days);
    if (!core) return null;
    /* Below this a move gets no colour whatever proportion it works out to: a
       R40 swing inside a R40 000 month is noise, and colouring noise teaches
       the reader that the colour carries no information — which is what costs
       the R2 000 row its impact. Taken from the period rather than hardcoded,
       so it means the same thing in every currency the plugin formats. */
    const floor = periodSummary(S.period).spend * 0.0025;
    /* The column header is the pill's own wording, not a count derived from it.
       Deriving it printed "12M" above a pill reading "1Y" — the same range
       named two ways a few pixels apart — and there is no wording of "60M" or
       "all of it" that a derived count could have got right at all. */
    return {
      ...core, floor, days,
      label: r.key === '1m' ? i18n.t('dash.split.rPrev') : r.label,
    };
  }

  /* One category's change against the baseline, in RANDS — the same unit as
     every other figure on this card.

     It used to print a percentage above a size threshold and rands below it,
     which put two units in one column with an invisible rule choosing between
     them. The rule was relative to the period's own total, so a category could
     switch unit between months without changing its own behaviour, no row could
     be read against the one above it, and a reader who wanted to know what
     "−39%" cost them had to do the arithmetic themselves. The percentage is not
     lost: the baseline sits in the column immediately to the left, which is
     where the proportion can be seen without being asserted. */
  function compareCell(cat, now, base) {
    /* Nothing in this category anywhere in the window — genuinely new.
       Deliberately NOT the same test as a baseline of zero: a category that
       normally bills on the 20th has a zero baseline on the 9th, and comparing
       against it is a real comparison ("you have spent this already, and you
       usually haven't yet"), not a missing one. */
    if (!(base.full[cat] > 0)) {
      return { baseText: '—', text: i18n.t('dash.split.new'), cls: 'is-new' };
    }
    const avg = (base.totals[cat] || 0) / base.counted;
    /* `now` is the figure the Spent column PRINTS for this row — rowMoney[i],
       the largest-remainder allocation that makes the column sum to the
       centre total — and the baseline is rounded the way it prints. The
       Change is their difference, so it is exactly the sum a reader does with
       the two figures printed beside it (2026-10-20 audit, M1-01).

       This restores the 2026-09-29 rule and reverses the 2026-10-14 one
       (L2a-N08), which took `now` unrounded so the allocation's one-unit lift
       could not show as a change, and called the Spent column sitting a unit
       off the Change "the lesser lie". Three reasons it was the wrong trade:
         - every other printed difference in this app is built from the
           figures AS PRINTED (figures.js printedRemainder and printedParts,
           the what's-left strip), so a reader who checks one column by eye
           has learnt they can check them all — this was the one column that
           failed them;
         - the repo's own reconciliation (scripts/reconcile-page.cjs, "Donut
           legend: Change = Spent − baseline") holds the legend to that sum,
           and failed two rows on the vault the audit ran against;
         - the lift it was protecting against is harmless now: the one unit
           allocation adds shows identically in the Spent and Change columns,
           and the deadband below reads it as flat, so it gets no colour and
           cannot be taken for a movement. */
    const r = v => Number(v.toFixed(0));
    const diff = r(now) - r(avg);
    /* DEADBAND, both ways, on that same printed difference. A move earns a
       colour only when it is worth noticing as a proportion of what this
       category usually costs AND worth noticing as money. Either test alone
       mislabels: 3% of a large category is a real sum, and 40% of a tiny one
       is not.

       And never for one unit. Two figures each rounded to the unit can sit a
       unit apart with nothing moved at all — more so once the allocation can
       lift a row by one — so a difference of one is what rounding alone
       produces. The proportional floors already cover it on any period that
       spends more than a few hundred; this says it for the small ones too. */
    const cls = Math.abs(diff) <= 1 || Math.abs(diff) < base.floor || Math.abs(diff) < r(avg) * 0.03
      ? 'is-flat'
      : (diff > 0 ? 'is-up' : 'is-down');
    /* The explicit-direction form: a plus or a typographic minus BEFORE the
       symbol - the form currency.js formatSigned gives every signed part of a sum
       (L2a-N09); this column is where it started. */
    const text = diff === 0
      ? money(0, 0)
      : `${diff > 0 ? '+' : '−'}${money(Math.abs(diff), 0)}`;
    return { baseText: money(avg, 0), text, cls };
  }

  /* The category-spend rows behind the "Where it went" donut — and, since
     views/report.js reads it too, the ONE place that decides what counts as
     "spend by category" for a period. Same filter the donut has always used
     (income and transfer types dropped, a category that netted positive this
     period is not spending), minus the donut's own colour/slice-collapsing
     concerns, which are display, not arithmetic. Pure of the DOM. */
  /* categorySpendRows moved to src/figures.js in Phase 3 of ADR-0006. */
  /* Where "Where it went" draws. The Dashboard's card by default; the Budget
     page hands its own card's ids (renderSplitOn), so one renderer — and one
     set of figures — serves both pages (4 Dec 2026). */
  const DASH_SPLIT = { wrap: '#dashSplit', pills: '#splitRange', sub: '#dashSplitSub' };
  function renderSplit(target = DASH_SPLIT) {
    const wrap = $(target.wrap); wrap.empty();
    const sum = periodSummary(S.period);

    /* Rebuilt here rather than once at registration, so the active pill follows
       a language change, a range picked on another render, and a vault that has
       just grown past a year of history. */
    const pills = $(target.pills);
    const ranges = splitRanges();
    if (pills) { pills.empty(); pills.append(rangePills({
      ranges,
      value: splitRange(ranges).key,
      label: i18n.t('dash.split.rangeAria'),
      onPick: async k => {
        plugin.settings.splitCompareRange = k;
        // Same guard as the trend range pills above.
        try {
          await plugin.saveSettings();
        } catch (e) {
          toast(i18n.t('settings.err.save', { error: e.message || e }), true);
        }
        if (target === DASH_SPLIT) guardedSplit(); else renderSplitOn(target);
      },
    })); }

    /* byCat holds signed amounts and every type. Spending is the negative side
       of the non-income, non-transfer categories — a refund inside a category
       nets off rather than counting as spend, which is what the table does too. */
    const spend = categorySpendRows(S.period).map(x => ({ ...x, color: catColor(x.cat) }));

    const total = spend.reduce((t, x) => t + x.amount, 0);

    /* ------------------ what this donut does NOT show --------------------
       The hero's "Total Spent" counts every outgoing row gross. This donut
       leaves uncategorised rows out entirely — a gap in the data is not a
       place the money went, and it has no colour, no budget and nothing to
       drill into — and it NETS a refund off inside its category, because a
       slice is where money ended up. Both are the right call for a donut and
       both make it smaller than the figure above it, so both have to be said
       out loud or the two disagree with nothing on screen to say why. A reader
       who then categorises nothing watches the number above move on every
       import while the donut below sits still, which is indistinguishable from
       a chart that has stopped updating — and gets reported as one.

       Measured against `spend` rather than derived independently, so the note
       accounts for the WHOLE difference by construction and cannot fall behind
       a change to either figure. It used to state the uncategorised half only,
       and to state it NET: a period holding more uncategorised deposits than
       uncategorised payments nets positive, so the note said nothing at all
       while the two figures sat materially apart. Rounding is the only thing
       left under a currency unit, so that is where it goes quiet. */
    /* Phase 3 of ADR-0006: the decomposition is computed once, in
       figures.js's categoryGap(), and the Report page reads the same one. */
    const { uncat, netted } = categoryGap(S.period);
    const parts = [];
    /* Whole rands, the whole subtitle (2026-10-20 audit, MT-06 / D1-14 /
       D2-03): see the summary line below. */
    if (uncat >= 1) parts.push(i18n.t('dash.split.uncatNote', { amount: money(uncat, 0) }));
    if (netted >= 1) parts.push(i18n.t('dash.split.nettedNote', { amount: money(netted, 0) }));
    /* The slices are gross, so a set-aside contribution draws one — correct for
       a spending SPLIT, and the reason this total differs from the hero's. */
    const heroUsed = budgetUsed(S.period);
    const splitSetAside = heroUsed.setAside;
    if (splitSetAside >= 1) parts.push(i18n.t('dash.split.setAsideNote', { amount: money(splitSetAside, 0) }));
    /* And what the hero counts that no transaction stands behind: a budget line
       marked as already spent has no row to draw a slice from, so the centre sat
       below the hero by it with nothing said (D3, December 2026 audit). */
    const splitAssumed = assumedNoteAmount(heroUsed.assumed, money);
    if (splitAssumed) parts.push(i18n.t('dash.split.assumedNote', { amount: splitAssumed }));
    const gapNote = parts.join('');

    // Was hand-built English plural surgery on the word "category" (an 'y'
    // vs 'ies' suffix chosen by a ternary on spend.length), inside a view
    // that IS translated — every other language rendered the English noun
    // regardless of language setting. dash.split.summary carries the whole
    // sentence per plural form instead.
    /* In whole rands, like the centre and the legend it sits over (2026-10-20
       audit, MT-06 / D1-14 / D2-03): "R 12 480,65 across 7 categories" above
       a centre reading "R 12 481" (made up) put one figure on one card at two
       precisions. Its gap notes above go with it, and so does the sentence
       that stands in for the chart when nothing is categorised; the wedges'
       hover tooltips keep their cents. */
    $(target.sub).textContent = (total > 0
      ? i18n.t('dash.split.summary', { amount: money(total, 0), count: spend.length, month: periodMonthName(S.period) })
      : periodMonthName(S.period)) + gapNote;

    if (!total) {
      wrap.append(el('p', { class: 'text-muted', style: 'margin:0' },
        uncat > 0
          ? i18n.t('dash.split.onlyUncat', { amount: money(uncat, 0) })
          : i18n.t('dash.split.empty')));
      return;
    }

    /* Everything past the top slices collapses into one wedge. Twenty legend
       rows on a phone is a wall of text, and the tail slivers are too thin to
       point at anyway. */
    const shown = spend.slice(0, SPLIT_SLICES);
    const rest = spend.slice(SPLIT_SLICES);

    /* Category colours are chosen per category with nothing stopping two
       categories sharing one, so the drawn set has to be de-collided before it
       reaches the chart — see distinctColors() in chart.js. `spend` is already
       sorted biggest-first, which is the order that function wants: the largest
       wedge keeps the colour its category file asks for.

       Other's muted grey is RESERVED rather than assigned. It is the one colour
       here that carries a meaning — "this is a bucket, not a category" — so
       nothing may be given a colour near it, and it is never reassigned. */
    const otherColor = themeColors(root).muted;
    const resolved = distinctColors(shown.map(x => x.color), { reserved: [otherColor] });
    shown.forEach((x, i) => { x.color = resolved[i]; });

    if (rest.length) {
      shown.push({
        cat: i18n.t('dash.split.otherSlice', { count: rest.length }),
        amount: rest.reduce((t, x) => t + x.amount, 0),
        color: otherColor,
        other: true,
      });
    }

    /* Computed ONCE and indexed everywhere below — the aria-label, each
       wedge's tooltip and the legend's % column all read the same array, so
       the three can never disagree with each other the way three independent
       Math.round() calls on the same slice occasionally did. */
    const shares = sharePercents(shown.map(x => x.amount));
    /* The printed share. "<1%" for a slice that is not nothing but whose
       allocated share is 0 (2026-10-20 audit, M1-10): "0%" beside its own
       "R 40" is two claims on one row, the same trap sharePercentLabel closes
       at the 0% boundary for a single share. The allocation itself is
       untouched, so the numeric column still sums to 100. */
    const pctLabel = shares.map((p, i) => (p === 0 && shown[i].amount > 0 ? '<1' : String(p)));
    /* The legend's money column, allocated the same way as its percentage
       column just above rather than left to `money(x.amount, 0)` rounding
       each row alone. Independent rounding is exactly the trap sharePercents
       exists to close for the % column — six equal sixths, three equal
       thirds, [50,25,12.5,12.5] — and it is just as real in rand: four rows
       rounding up by 50c apiece is R2 sitting in the legend that the centre
       total (money(total, 0), a single rounding of the true sum) does not
       carry. `shown` amounts already sum to `total` exactly (the trailing
       "Other" bucket is `rest`'s own sum), so floor(each) can never exceed
       Math.round(total) — the contract largestRemainder's other two callers
       (money-flow.js, health-math.js) already rely on. */
    const rowMoney = largestRemainder(shown.map(x => x.amount), Math.round(total));
    /* What each category is made of, where it has subcategorised spending in
       the window (figures.js). A category absent from here is not expandable,
       and everything about its row is as it was before subcategories existed. */
    const breakdowns = categorySplitBreakdowns(S.period);
    /* cat -> its legend row's toggle, filled as the legend is built below, so
       the wedge (drawn first) can reach the row it stands for. */
    const expanders = new Map();

    const W = 320, H = 320, cx = W / 2, cy = H / 2, rOut = 140, rIn = 88;
    const { svg, add } = createChart({
      w: W, h: H, cls: 'donut',
      label: i18n.t('dash.split.aria', { month: periodMonthName(S.period) }) +
        shown.map((x, i) => `${x.cat} ${pctLabel[i]}%`).join(', '),
    });

    let a = -Math.PI / 2;                      // 12 o'clock, so the largest slice starts at the top
    shown.forEach((x, i) => {
      const sweep = (x.amount / total) * Math.PI * 2;
      const seg = add('path', {
        d: arcPath(cx, cy, rOut, rIn, a, a + sweep),
        fill: x.color, stroke: themeColors(root).hole, 'stroke-width': '2',
        class: x.other ? null : 'donut-slice',
      });
      tip(add, seg, `${x.cat}: ${money(x.amount)} · ${pctLabel[i]}%`);
      /* Pointer only, deliberately: the <svg> is role="img", which takes its
         whole subtree out of the accessibility tree, so a focusable wedge would
         be a tab stop no screen reader can announce. The legend below carries
         the same two actions as real buttons — that is the keyboard and AT
         path, and the wedge is the convenience one for a mouse or thumb. */
      /* A category that expands is opened by its wedge, not navigated to: the
         wedge does what its legend row's own click does. */
      if (!x.other) seg.addEventListener('click', () => {
        const row = expanders.get(x.cat);
        if (row) row.toggle(); else openCategory(x.cat);
      });
      a += sweep;
    });

    /* NOT "Total spent" — that is the hero tile's gross figure, on the same
       screen. This number is categorised spend with refunds netted off inside
       their category (the subtitle above already discloses that gap exactly;
       see `gapNote`), which is a materially smaller and different figure. */
    add('text', {
      x: cx, y: cy - 6, 'text-anchor': 'middle', 'font-size': '13',
      fill: 'currentColor', 'fill-opacity': '0.5', 'font-family': 'inherit',
    }).textContent = i18n.t('dash.split.centerLabel');
    add('text', {
      x: cx, y: cy + 22, 'text-anchor': 'middle', 'font-size': '26', 'font-weight': '600',
      'letter-spacing': '-0.03em', fill: 'currentColor', 'font-family': 'inherit',
    }).textContent = money(total, 0);

    /* What this period is measured AGAINST. Averaged over COMPLETED periods
       only — folding the running period into its own baseline makes every
       category read green for the first three weeks of every period, because a
       part-period is being compared with full ones. That figure would be
       reassuring, wrong, and wrong in the direction that stops people looking. */
    const base = compareBaseline();

    /* The figure the Change column reads for THIS period is the Spent
       column's own printed value (`rowMoney[i]` below), so Change is exactly
       printed Spent − printed baseline. See compareCell for why (2026-10-20
       audit, M1-01, reversing the 2026-10-14 rule).

       The window needs nothing extra: `spend` comes from periodSummary, which
       closes at today for the running period (ISSUE 35), and the baseline caps
       each earlier period at the same elapsed days, so Spent and baseline are
       already like-for-like. */

    const legend = el('ul', { class: 'donut-legend donut-legend--linked' });
    if (base) legend.append(el('li', { class: 'donut-legend-head' },
      el('i', { style: 'background:transparent' }),
      el('span', { class: 'dl-name' }, i18n.t('dash.split.colCat')),
      el('span', { class: 'dl-val' }, i18n.t('dash.split.colSpent')),
      el('span', { class: 'dl-pct' }, '%'),
      el('span', { class: 'dl-base' }, base.label),
      el('span', { class: 'dl-delta' }, i18n.t('dash.split.colChange'))));
    shown.forEach((x, i) => {
      const pct = pctLabel[i];
      /* Rebuilt per row rather than shared: these are appended into either a
         plain <li> or a <button>, and a node can only live in one of them. */
      /* "Other" gets no comparison: it is a bucket whose membership changes
         between periods, so its average measures a different set of categories
         each time. A change figure there would be arithmetic without meaning —
         the same reason the row has no drill-through. */
      const cmp = base && !x.other
        ? compareCell(x.cat, rowMoney[i], base)
        : null;
      const face = () => [
        el('i', { style: `background:${x.color}` }),
        el('span', { class: 'dl-name' }, x.cat),
        el('span', { class: 'dl-val num' }, money(rowMoney[i], 0)),
        el('span', { class: 'dl-pct num' }, `${pct}%`),
        ...(base ? [
          el('span', { class: 'dl-base num' }, cmp ? cmp.baseText : '—'),
          el('span', { class: `dl-delta num ${cmp ? cmp.cls : 'is-flat'}` }, cmp ? cmp.text : '—'),
        ] : []),
      ];
      /* "Other" is a bucket of categories, so neither action has a single
         target to point at — it stays an inert row. */
      if (x.other) { legend.append(el('li', { class: 'dl-other' }, face())); return; }
      const noteBtn = () => el('button', {
        type: 'button', class: 'dl-note',
        'aria-label': i18n.t('dash.split.noteAria', { cat: x.cat }),
        title: i18n.t('dash.split.noteAria', { cat: x.cat }),
        onclick: () => openCategoryFile(x.cat),
        /* An ARRAY, not the 'a|b' string the shell's data-ico attributes
           use — icoEl walks a list, and only controller.js splits on the
           pipe. Passed as a string the whole thing is treated as one icon
           name, setIcon silently draws nothing, and the button ships empty. */
      }, icoEl(['file-text', 'file']));

      const parts = breakdowns[x.cat] ? printedRows(breakdowns[x.cat], rowMoney[i]) : null;
      if (!parts) {
        legend.append(el('li', {},
          /* aria-label rather than the row's own text: read as-is a screen
             reader gets "Groceries 4 200 32", three unlabelled fragments. */
          el('button', {
            type: 'button', class: 'dl-link',
            'aria-label': i18n.t('dash.split.sliceAria', { cat: x.cat, amount: money(x.amount), pct }),
            onclick: () => openCategory(x.cat),
          }, face()),
          noteBtn()));
        return;
      }

      /* A category with subcategorised spending: the row opens in place instead
         of leaving the page, and "All transactions" inside it is the click it
         used to be. Built in place and toggled in place — never by re-rendering
         the card — so the reader's focus is still on the button they pressed.
         The rows are in the tree while closed but display:none, which takes them
         out of the tab order and the accessibility tree until they are wanted.

         The amounts are the legend's whole-unit allocation carried one level
         down (printedRows), so the rows the reader adds up are the figure on the
         row above. "All transactions" prints no figure: it is the action, and a
         total under its own parts reads as one more part to add. */
      const listId = `dash-split-subs-${i}`;
      const setOpen = on => {
        if (on) splitOpen.add(x.cat); else splitOpen.delete(x.cat);
        main.setAttribute('aria-expanded', on ? 'true' : 'false');
        list.classList.toggle('hidden', !on);
      };
      /* The chevron sits between the name and the figures, in the one column
         that flexes, so the rows around it keep their figures aligned. */
      const faceParts = face();
      faceParts.splice(2, 0, icoEl(['chevron-right'], 'dl-chev'));
      const open0 = splitOpen.has(x.cat);
      const main = el('button', {
        type: 'button', class: 'dl-link dl-expand',
        'aria-expanded': open0 ? 'true' : 'false', 'aria-controls': listId,
        'aria-label': i18n.t('dash.split.expandAria', { cat: x.cat, amount: money(x.amount), pct }),
        onclick: () => setOpen(!splitOpen.has(x.cat)),
      }, faceParts);
      const list = el('ul', {
        class: `dl-subs${open0 ? '' : ' hidden'}`, id: listId,
        'aria-label': i18n.t('dash.split.subsAria', { cat: x.cat }),
      },
      parts.map(r => el('li', {}, el('button', {
        type: 'button', class: 'dl-sub',
        'aria-label': r.kind === 'none'
          ? i18n.t('dash.split.subNoneAria', { cat: x.cat, amount: money(r.amount) })
          : i18n.t('dash.split.subAria', { cat: x.cat, sub: r.name, amount: money(r.amount) }),
        onclick: () => openCategory(x.cat, r.kind === 'none' ? NO_SUBCATEGORY : r.name),
      },
      el('span', { class: 'dl-sub-name' }, r.kind === 'none' ? i18n.t('tx.noSubcategory') : r.name),
      el('span', { class: 'dl-sub-val num' }, money(r.shown, 0))))),
      el('li', {}, el('button', {
        type: 'button', class: 'dl-sub dl-sub-all',
        'aria-label': i18n.t('dash.split.subAllAria', { cat: x.cat }),
        onclick: () => openCategory(x.cat),
      }, el('span', { class: 'dl-sub-name' }, i18n.t('dash.split.subAll')))));
      expanders.set(x.cat, { toggle: () => setOpen(!splitOpen.has(x.cat)) });
      legend.append(el('li', { class: 'dl-has-subs' }, main, noteBtn(), list));
    });
    wrap.append(svg, legend);

    /* Say out loud that the baseline is a part-month, because the column no
       longer reads as a typical one and a reader who assumed it did would think
       their spending had collapsed. Only while the period is running: once it
       is complete the two columns compare whole periods and there is nothing
       left to explain. */
    if (base && base.days !== null) {
      wrap.append(el('p', { class: 'donut-note' },
        i18n.t('dash.split.likeForLike', { count: base.days, range: base.label })));
    }
  }

  /* ---------------------- category drill-through ------------------------
     Jump to Transactions filtered to this category. switchView renders the
     view first, which is what rebuilds the category <select>'s options — so
     the name is on the list by the time it is selected. Mirrors the Accounts
     page's openTransactions(), for the same reasons.

     The other filters are cleared because a search or account left over from
     an earlier visit would land the reader on "0 rows" with nothing visible to
     explain it. `whole history` goes too, and that one matters more here than
     it does on Accounts: this donut is explicitly one period's spending, and
     leaving the box ticked answers a question the reader did not ask.

     IN-BUDGET ROWS ONLY (2026-09-29 audit, Ruan's decision). The wedge, the
     legend row and the budget-table figure are all taken under the BUDGET
     lens, which holds out the rows of a `budget: false` account. The page this
     lands on listed them anyway, so a household with a business account
     charging the same category saw rows that did not add up to the figure it
     had just clicked. setTxInBudgetOnly() narrows the list to the accounts the
     figure was built from, and the page says how many rows that hid and offers
     them back. Excluded rows are NOT hidden: they are held out of the figure
     too, but "still listed everywhere transactions are shown" (CONTEXT.md), so
     the reader can see the ones they vetoed. */
  function openCategory(cat, sub) {
    ctx.switchView('transactions');
    const sel = $('#txCategory');
    /* Always assigned. A name with no <option> used to leave the select at
       whatever it held before, so the tap landed on Transactions under a stale
       category filter from an earlier visit: a page titled by one category and
       filtered by another, or "0 rows" with nothing to explain it. The other
       three filters are cleared for exactly that reason. Orphaned names now
       have options of their own (transactions.js builds them from the rows),
       so this only falls back to "all categories" for a name that is on no
       row at all. */
    const known = [...sel.options].some(o => o.value === cat);
    sel.value = known ? cat : '';
    $('#txAccount').value = '';
    $('#txSearch').value = '';
    $('#txWholeHistory').checked = false;
    /* The subcategory filter is cleared for the same reason, and for one more:
       "Fuel" left over from a visit to Car is still on offer under Car, so
       nothing would drop it, and "All transactions" would land on a third of the
       category it just printed the whole of (ADR-0010 section 6). */
    const subSel = $('#txSubcategory');
    if (subSel) subSel.value = '';
    if (typeof ctx.setTxInBudgetOnly === 'function') ctx.setTxInBudgetOnly(known ? cat : null);
    ctx.renderTransactions();
    /* A subcategory can only be chosen once the select offers it, and what it
       offers follows the category: the render above has just rebuilt it for
       `cat`. So the second render is not a repeat — it is the one that applies
       the choice. NO_SUBCATEGORY is always offered; a name is on the list
       because a kept row carries it. */
    if (sub && known && subSel) {
      subSel.value = sub;
      if (subSel.value === sub) ctx.renderTransactions();
    }
  }
  /* The "Missing categories" tile: category names on rows that no category file
     answers to. Selects the Transactions page's own option for them - the same
     one a reader can pick by hand - rather than a bespoke filter. */
  function openMissingCategories() { openCategory('__missing__'); }

  /* The hero's uncategorised-count drill-through — same shape as
     openCategory() just above, with the '__none__' sentinel value
     shell.js's static "Uncategorised" <option> and transactions.js's own
     filter (`cat === '__none__' ? !t.cat : t.cat === cat`) already both
     understand, so no new filter vocabulary is introduced here. Unlike
     openCategory this option always exists — it ships in the shell's static
     markup rather than being rebuilt per category — so there is no list to
     check membership against first. */
  function openUncategorised() {
    ctx.switchView('transactions');
    $('#txCategory').value = '__none__';
    $('#txAccount').value = '';
    $('#txSearch').value = '';
    $('#txWholeHistory').checked = false;
    /* Cleared as openCategory() clears it, and for the same reason: "Fuel" left
       over from an earlier visit is still on offer with no category narrowing
       the select, so nothing drops it, and the tile's own count would land on a
       list its filter empties (ADR-0010 section 6, issue #187). */
    const subSel = $('#txSubcategory');
    if (subSel) subSel.value = '';
    /* The count on the tile is taken inside the budget, so the list is too —
       the same scope, and the same "N rows hidden" note, as openCategory(). */
    if (typeof ctx.setTxInBudgetOnly === 'function') ctx.setTxInBudgetOnly('__none__');
    ctx.renderTransactions();
  }

  /* Open the category's own note — where its colour, type and notes live.
     The filename is the sanitised name (safeSeg), but files made by hand or by
     an older build may sit under the raw name, so both are tried before giving
     up. A new tab, not this one: the budget view is a workspace leaf like any
     other, and opening in place would close the app the reader is using. */
  async function openCategoryFile(cat) {
    // ISSUE 97 — a category filed under Categories/Archive/ still opens.
    const known = (S.categories || []).find(c => c.name === cat);
    const file = (known && known.rel && fileAt(known.rel))
      || fileAt(`Categories/${safeSeg(cat)}.md`) || fileAt(`Categories/${cat}.md`);
    if (!file) return toast(i18n.t('dash.split.noteMissing', { cat }), true);
    await app.workspace.getLeaf('tab').openFile(file);
  }

  /* The guarded wrappers, not the raw ones: applyTheme() calls both of these
     directly on a theme flip, and an unguarded throw there freezes the same
     two cards this module just took care to isolate. */
  /* budgetVsActualRows / categorySpendRows: published so views/report.js can
     build its Budget-vs-Actual and Where-it-went sections off the exact same
     per-category arithmetic this page draws — never a second copy of either
     filter. */
  /* `unreadableNote` is published for the same reason budgetVsActualRows is:
     it is a RULE, not a rendering, and the next surface that prints an
     implied balance must reach the one sentence rather than mint a second.
     views/report.js is the obvious candidate and does not need it today —
     its Net Worth section is built from worth(), which reads stated balances
     and never calls reconcile(). */
  /* controller.js calls replayDashMotion() on arriving at the Dashboard and on
     no other occasion, which makes it the one signal for "a new visit" — the
     moment the expansion in "Where it went" is let go of (issue #186: not
     remembered). Wrapped here rather than given a second hook in the
     controller, so the controller does not learn what the Dashboard keeps. */
  const replayDashMotion = () => { splitOpen.clear(); motion.replay(); };
  wirePhoneOrder(ctx, placeHome);
  ctx.provide({ renderDashboard, renderTrend: guardedTrend, renderSplit: guardedSplit, renderSplitOn, unreadableNote, replayDashMotion });
};

/* The qualifiers the hero prints beside its figure, as ONE list (2026-10-07
   audit). renderHero used to spell six sentences inline and the headless API
   (src/api.js) kept its own copy of one of them, so a sibling plugin was
   handed "left to spend" without five of the sentences this card prints
   beside it. Pure of the DOM and of ctx: `F` is periodFigures(p) and
   `money(v, decimals)` the caller's formatter — ctx.money here, the API's own
   there — so both get the same words in the household's language.

   In print order, each { key, line, text } plus the raw figure it states.
   `line` is where the hero puts it: 'spent' (one line, joined with ' · '),
   'scheduled', 'funds', and 'foreign' (the stat column). `count` is passed
   beside `amount` on the funds line because i18n.t() picks a plural off
   `count` alone. Thresholds are the hero's own: a qualifier under one
   currency unit is rounding, and says nothing.

   `facts` is optional and carries what the period figures cannot: how far the
   statements reach (`importedTo`, an ISO day, with the caller's `dateText`).
   The view passes it; a caller that does not simply gets no such line. */
function heroQualifiers(F, money, facts) {
  const sum = (F && F.summary) || {};
  const used = (F && F.used) || {};
  const out = [];
  const add = (key, line, text, figure) => out.push({ key, line, text, ...figure });
  if (used.setAside >= 1) {
    add('setAside', 'spent', i18n.t('dash.stat.setAside', { amount: money(used.setAside, 0) }), { amount: used.setAside });
  }
  /* The threshold and the whole-rand rounding are figures.js assumedNoteAmount,
     the one rule the Budget strip and the Report read as well (NUM-7). */
  const assumedAmount = assumedNoteAmount(used.assumed, money);
  if (assumedAmount) {
    add('assumed', 'spent', i18n.t('dash.hero.assumedIncluded', { amount: assumedAmount }) + assumedNames(used.assumedFrom), { amount: used.assumed });
  }
  /* EVERY refund the period kept, in full: periodSummary().refunds (ledger.js
     tally), not the donut's gap (2026-10-20 audit, M1-02). The sentence says
     how much the gross spent figure beside it did not take off, and the gap
     floors each category at zero — a R 3 000 refund against R 1 000 of that
     category's spend was named as R 1 000. On the vault the audit ran against
     one month named about a third of the refunds that came in, and the Report
     printed both numbers in one document. The key stays 'netted' for the API's
     readers; the donut's own "netted off" note keeps the gap, where it is the
     true figure. */
  const refunds = Number(sum.refunds) || 0;
  if (refunds >= 1) add('netted', 'spent', i18n.t('dash.hero.nettedOff', { amount: money(refunds, 0) }), { amount: refunds });
  /* An amount typed into a budget row or a transaction that the loader could
     not read counts as 0 in every figure above (2026-10-14 audit, L8-02). The
     hero is the most-read card in the app and the plan's remaining figure falls
     by exactly the unreadable amount, so the sentence is here and not only
     beside the row. `count` selects the plural form. */
  const unreadable = (F && F.unreadable) || {};
  if (unreadable.count > 0) {
    add('unreadable', 'spent', i18n.t('dash.hero.unreadable', { count: unreadable.count }),
      { count: unreadable.count, budget: unreadable.budget || 0, tx: unreadable.tx || 0 });
  }
  /* Rows dated inside this period that are filed under another month's file
     are read by no period (2026-11-11 audit, task 5): reconcile() counts them,
     the spent figure beside this line does not. The app keeps the filename
     fast path and says so here rather than moving a row the reader typed. One
     file is named — the Transactions page lists them all — and `+N` stands
     for the rest in every language. `count` selects the plural form. */
  const misfiled = (F && F.misfiled) || {};
  if (misfiled.count > 0) {
    const files = (misfiled.files || []).map(f => f.rel);
    add('misfiled', 'spent', i18n.t('dash.hero.misfiled', {
      count: misfiled.count, files: files[0] + (files.length > 1 ? ` +${files.length - 1}` : ''),
    }), { count: misfiled.count, files });
  }
  const sched = sum.scheduled || { income: 0, spend: 0 };
  const ahead = (sched.income || 0) + (sched.spend || 0);
  if (ahead > 0) add('scheduledAhead', 'scheduled', i18n.t('dash.scheduledAhead', { amount: money(ahead, 0) }), { amount: ahead });
  const fromFunds = sum.fundedFromSavings || { spend: 0, count: 0 };
  if (fromFunds.count > 0) {
    add('fundedFromSavings', 'funds', i18n.t('dash.fundedFromSavings', {
      amount: money(fromFunds.spend, 0), count: fromFunds.count,
    }), { amount: fromFunds.spend, count: fromFunds.count });
  }
  /* 2026-11-25 audit, NUM-1/NUM-2: the statements stop before this period
     could be whole — the day is committed.js statementReach's, via heroFacts.
     Last of the lines under the figure, so before the stat column's note:
     print order is the order a reader (and the API) meets them. */
  const importedTo = facts && facts.importedTo;
  if (importedTo) {
    const day = typeof facts.dateText === 'function' ? facts.dateText(importedTo) : importedTo;
    add('importedTo', 'imported', i18n.t('dash.hero.importedTo', { date: day }), { date: importedTo });
  }
  if (sum.foreign && sum.foreign.count) {
    add('foreign', 'foreign', i18n.t('dash.foreignExcluded', {
      count: sum.foreign.count, symbols: sum.foreign.symbols.join(' · '),
    }), { count: sum.foreign.count, symbols: [...sum.foreign.symbols] });
  }
  return out;
}
module.exports.heroQualifiers = heroQualifiers;

/* The facts heroQualifiers takes beside the period figures, for period `p`,
   read off any ctx carrying the period and index helpers — this view's, or
   the headless API's, so the two hand out the same lines (2026-11-25 audit,
   NUM-1/NUM-2/NUM-3). `importedTo`: the day the in-budget accounts'
   statements stop, when short of what the period could hold by now.
   `fundsBefore`: the day the savings funds' statements stop, when that is
   before the period began, so its saving cannot have been seen arriving. */
function heroFacts(c, p) {
  const today = todayIso();
  const { start, end } = c.periodRange(p);
  const reach = statementReachFor(c, { today });
  const fundsBefore = reach.fundsThrough && start <= today && reach.fundsThrough < start ? reach.fundsThrough : null;
  return { importedTo: statementsStopShort(reach.through, start, end, today), fundsBefore, dateText: c.dateText };
}
module.exports.heroFacts = heroFacts;

/* Exposed for a direct, DOM-free unit test of the rounding algorithm itself —
   the six-equal / three-equal / exact-tie / single-slice / zero-slice cases
   in tests/donut-percentages.test.cjs. The full render is covered separately
   (aria-label and legend text) so a wiring bug that stops the view from
   USING this function is caught even if the function itself is correct. */
module.exports.sharePercents = sharePercents;
