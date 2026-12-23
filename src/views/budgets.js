'use strict';
/* Budget page — per-period category amounts, edited as a draft and saved to
   Budgets/<period>.md. */

const { opWriterOf } = require('../io');
const { el, icoEl, tableCells, longFig, caveatChip, refocus, holdPlace } = require('../dom');
const { parseFrontmatter } = require('../markdown');
/* The Budgets/<period>.md format lives in one pure module, shared with the
   setup wizard — see the header of budget-file.js for why it stopped being
   inline here. */
const { serializeBudgetFile, budgetFileRows, budgetRangeNote, carriedFrontmatter, rowIsWritten, earlierBudgetKey } = require('../budget-file');
/* Row order must agree with serializeBudgetFile() and the Dashboard: a custom
   group slots in before `expense` and an undeclared type sorts LAST. Plain
   indexOf() over the built-in order cannot express that — it returns -1 for
   a custom group, which sorted it above income on this page alone. */
const { typeOrder, typeRank } = require('../groups');
/* The one parser for a hand-typed money cell — see the amount input below. */
const { normalizeAmount } = require('../amount');
const { askBudgetReslice, askSubcategories, confirmModal } = require('../modal');
const { inferIntervalFromKeys, resliceBudget } = require('../reslice');
const { ISO_DATE, isoDayNumber } = require('../dates');
const { sharePercentLabel } = require('../share-percents');
const { amountUnreadable, printedRemainder, usedToneClass, assumedNoteAmount, assumedNames } = require('../figures');
const { moneyLeft, printedMoneyLeft, allocationState } = require('../money-left');
/* Namespace import — this file binds `t` as a local (`const t = $('#budTable')`),
   so a bare `t` from i18n would be shadowed inside renderBudgets(). */
const i18n = require('../i18n');
const { createBudgetPace } = require('./budget-pace');
const { placeBudget, wirePhoneOrder } = require('./phone-order');

/* THE Actual an assume-spent category reads, on every surface that shows one.

   `assume_spent` says the money was committed in an earlier period, so this
   period's transactions will not match it — an assertion the toggle's own
   tooltip makes and a reader can contradict simply by paying the bill from a
   tracked account anyway. Whichever is BIGGER is the honest figure: the
   assumption while nothing (or less) really moved, and the real spend once it
   overran, because at that point the category IS an ordinary one and real
   money went past what was set aside for it. Never the sum — adding them is
   what doubled a category that both transacted and carried the flag (R4 000
   budget, R3 000 really spent, read as R7 000 and 175% used on R3 000 that
   actually moved).

   Module-level and exported because FOUR surfaces state this one rule: this
   page's Actual column, the totals strip's overlay (its exact complement —
   see budgetTotalsStrip), and, through dashboard.js's budgetVsActualRows, the
   Dashboard's Budget-vs-Actual table, views/report.js and both exports. It was
   written twice instead, and the copies drifted: the Dashboard's read
   `assumed ? budgeted : 0` and then skipped the transaction pass, DISCARDING
   real spend — so one Carry category budgeted R2 500 against a real R4 000
   payment was red and over here and "on budget" on the other three surfaces.
   Two figures for one quantity, derived by two rules: this repo's
   most-repeated defect, and the reason there is now one function to be right.

   Pure, and takes both figures rather than reading them: no DOM, no ctx, so
   tests/dash-assumed-actual.test.cjs can drive both callers against it. */
const { assumedActual } = require('../money-flow');
// Kept as its own require (not folded into the one above): tests/vocabulary.test.cjs
// matches that exact line verbatim as the assume-spent seam's import shape.
const { budgetStripGap } = require('../money-flow');

/* A row brought in from ANOTHER period's file (Copy previous period, Bring
   over) carries that period's modelled fields and nothing else. Its extra
   cells (2026-10-07 audit, L3-25) belong to that file's own hand-added
   columns; written into this period they would sit under whatever header
   this file has there, as somebody else's figures. */
function fromAnotherPeriod(r) {
  const out = { ...r };
  delete out.extraCells;
  return out;
}

/* What an INCOME row says about its plan, on the Budget page and the
   Dashboard's budget table alike (2026-09-29 audit). Three states, not two:
   short of plan ("still to come"), past it ("more than planned"), and exactly
   on it. The third used to fall into the first and print "R 0,00 still to
   come" beside an income line that had arrived in full - the one moment the
   sentence was plainly wrong. "Exactly" is to the cent, the precision money
   is stored and printed at, so a float residue from summing rows (a
   remaining of 0.0000000004) reads as on plan rather than as R 0,00 still
   to come; a genuine one-cent gap still reads as one.

   Module-level and exported for the same reason assumedActual is: two pages
   word this one fact, and a sentence written twice is how they came to
   disagree in the first place. Takes `money` rather than reading ctx, so a
   bare-node test can drive it. */
function incomeRemainingText(remaining, money) {
  const r = Number(remaining) || 0;
  const cents = Math.round(r * 100);
  if (cents === 0) return i18n.t('bud.remaining.incomeAsPlanned');
  return cents < 0
    ? i18n.t('bud.remaining.incomeMore', { amount: money(-r) })
    : i18n.t('bud.remaining.incomeToCome', { amount: money(r) });
}

/* The WHOLE Remaining cell of one budget-vs-actual row, on the Budget page
   and the Dashboard's budget table alike (2026-10-20 audit, D2-05). Only the
   income branch above was shared; an expense row read "R 500,00 over" here
   and a red "R -500,00" on the Dashboard — one row, two wordings and two
   signs, the second in the balance form currency.js keeps for a balance, not
   for a shortfall. `row` is a budgetVsActualRows row (figures.js), which
   carries its status; nothing is recomputed here.

   Returns { text, over, assumed }: `over` is the one state either page
   paints red (never an income row, which beating its plan is not), and
   `assumed` the carried-in "already spent" state the Budget page styles.
   Module-level and exported for the reason incomeRemainingText is. */
function remainingText(row, money) {
  if (!row) return { text: '', over: false, assumed: false };
  /* Spend in a category nobody budgeted for is over by the whole amount —
     the one kind of overspend a blank cell used to hide. */
  if (!row.budget) {
    return row.unbudgeted
      ? { text: i18n.t('bud.remaining.over', { amount: money(row.actual) }), over: true, assumed: false }
      : { text: '', over: false, assumed: false };
  }
  /* An assume-spent row is its own actual until real spend overruns it; past
     that it IS an ordinary row and falls through to the arithmetic below. */
  if (row.assumed && !row.over) return { text: i18n.t('bud.remaining.assumed'), over: false, assumed: true };
  if (row.type === 'income') return { text: incomeRemainingText(row.remaining, money), over: false, assumed: false };
  return row.remaining < 0
    ? { text: i18n.t('bud.remaining.over', { amount: money(-row.remaining) }), over: true, assumed: false }
    : { text: i18n.t('bud.remaining.left', { amount: money(row.remaining) }), over: false, assumed: false };
}

/* The group heading used to print the raw stored `type` string verbatim —
   'income', 'luxuries', 'transfer' — straight onto the page, never routed
   through i18n (audit finding 4). controller.js's typeBadge was already
   fixed for the SAME text on the row's own Type column; this is the same
   wiz.type.* lookup with the same raw fallback, reused rather than
   re-derived, because two things translating one enum by different rules is
   exactly this repo's recurring bug shape. i18n.t() returns the key itself
   when nothing matches (its documented worst case), and rendering THAT
   ('wiz.type.mygroup') for a household's own custom group would read worse
   than the raw word it replaced — so the fallback compares against the key
   it asked for, not against `undefined`, same as typeBadge does.

   Module-level and exported since the 2026-10-20 audit (D1-07 / MT-04): the
   Dashboard's budget table printed the same groups as raw lowercase keys
   ("income", "expense") under the same heading this page prints "Income",
   "Everyday expenses". */
function typeGroupLabel(type) {
  const key = 'wiz.type.' + type;
  const label = i18n.t(key);
  return label === key ? type : label;
}

module.exports = function registerBudgets(ctx) {
  /* Spending against "your usual": a bar under each category and the
     "Spending this period" chart (src/views/budget-pace.js). */
  const pace = createBudgetPace(ctx);
  /* "Where it went" — the Dashboard's renderer, drawn into this page's card. */
  const BUD_SPLIT = { wrap: '#budSplit', pills: '#budSplitRange', sub: '#budSplitSub' };
  const { S, $, app, money, toast, typeBadge, writeFile, readFile, periodTitle, periodMonthName, periodSummary, periodRange, shiftPeriod, periodKeyValid, intervalDays, promptCreateCategory, promptDeleteCategory, catAssumeSpent, budgetUsed, budgetVsActualRows, planFigures, movedToFunds, periodDeficit, catType, budgetRowType, budgetBucket, currentPeriod, locale } = ctx;

  /* Budgets saved under the OTHER period-name shape — what a vault accumulates
     when someone switches between a payday month and a pay cycle. They are not
     deleted and they are not lost; they simply cannot be addressed while the
     other length is active, and they come back on switching back. Nothing in
     the app said so, which is how a switch reads as "my budget was wiped": the
     categories all reappear from S.categories, but every amount is zero. */
  function otherShapeBudgets() {
    return Object.keys(S.budgets)
      .filter(k => !periodKeyValid(k) && (S.budgets[k] || []).length)
      .sort();
  }
  /* A fresh period with nothing saved yet renders IDENTICALLY to a genuinely
     all-zero budget: currentPeriod() flips on the clock alone, nothing on
     screen announces it, and budgetDraft() seeds a zero row for every
     category regardless of whether the period was ever opened before (audit
     finding 2). "Copy previous period" already exists for exactly this moment
     (copyPreviousBudget, below) but sat as a permanently-visible ghost button
     among three, with nothing to say THIS is when to press it.

     Pure and separate from the render, same reason otherShapeBudgets is just
     above: a bare-node test can pin the decision without touching the DOM.
     This checks the most recent EARLIER same-shape period that has a budget
     (previousBudgetKey, below) — the ordinary roll, or a roll that skipped a
     month — a different case from otherShapeBudgets() (a
     DIFFERENT period-length shape, reachable only after a settings change). A
     vault can be in both states at once; renderShapeNote checks this one
     FIRST because it is the common case (every period roll), where the other
     only fires on a length switch. */
  function freshPeriodNote() {
    const prevKey = previousBudgetKey();
    return prevKey ? { prevKey, count: S.budgets[prevKey].length } : null;
  }
  /* The period "Copy previous period" and the new-period banner read from
     (2026-11-25 audit, BUD-3): the most recent EARLIER period of the shape in
     force that has a budget, over the keys already loaded (budget-file.js
     earlierBudgetKey — one pass, never forward). It was exactly shiftPeriod(-1),
     so a skipped month meant no banner and "No budget found for the previous
     period" with an older budget sitting on disk. */
  function previousBudgetKey() {
    return earlierBudgetKey(S.budgets, S.period, periodKeyValid);
  }

  /* The note only earns its place when this period is genuinely unbudgeted AND
     there is something on the other side to explain. Shown otherwise it would
     be noise on every fresh period, and people stop reading a banner that is
     always there. */
  function renderShapeNote() {
    const box = $('#budShapeNote');
    box.empty();
    const thisOne = S.budgets[S.period] || [];
    if (thisOne.length) { box.classList.add('hidden'); return; }

    const fresh = freshPeriodNote();
    if (fresh) {
      /* Copy previous period has been pressed (or a row typed): the DRAFT now
         holds rows that Save would write, even though nothing is saved yet,
         and the test above reads the SAVED budget. The banner stayed up until
         Save, still offering a copy that a second click answered with "Nothing
         to copy". It steps aside instead - the lit Save button already says
         the period is unsaved, and the ghost button above the table still
         copies into whatever is left. The predicate is saveBudget's own
         (persistedRows), so "the draft has rows" and "Save would write rows"
         cannot come apart. Only this branch: the other-shape offer below
         brings over categories and notes, a different act. */
      if (persistedRows(budgetDraft()).length) { box.classList.add('hidden'); return; }
      box.classList.remove('hidden');
      const label = `${periodMonthName(fresh.prevKey)} · ${periodTitle(fresh.prevKey)}`;
      /* i18n wave: bud.fresh.title / bud.fresh.body added to lang/en.js (and
         all six sibling tables) — see src/lang/en.js for the plural shape.
         The CTA button below reuses the EXISTING shell.bud.copyPrev key
         ('Copy previous period') rather than inventing a new one — it does
         the exact same thing the ghost button above the table already does,
         just with a reason attached to it. */
      box.append(el('div', { class: 'bud-shape-note-t' }, i18n.t('bud.fresh.title')));
      box.append(el('p', {}, i18n.t('bud.fresh.body', { count: fresh.count, period: label })));
      box.append(el('button', {
        class: 'btn btn-ghost', type: 'button', 'data-focus-key': 'copy',
        /* The copy fills the draft, and a draft with rows is what makes this
           note step aside (above) — so the button pressed is gone, with the
           box around it, and focus fell to <body>. The reader lands on the
           first row of the budget the press just filled; if nothing was
           copied the note is still up, and so is this button (audit of
           11 Nov 2026, task 16). */
        onclick: () => { copyPreviousBudget(); afterNote('copy'); },
      }, i18n.t('shell.bud.copyPrev')));
      return;
    }

    const others = otherShapeBudgets();
    if (!others.length) { box.classList.add('hidden'); return; }
    box.classList.remove('hidden');
    const newest = others[others.length - 1];
    const n = others.length;
    box.append(el('div', { class: 'bud-shape-note-t' }, i18n.t('bud.shape.title')));
    box.append(el('p', {}, i18n.t('bud.shape.body', { count: n, newest })));
    /* Both offers redraw the page, this note with it. The note reads the
       SAVED budget, which neither offer changes, so each button is drawn
       again and takes focus back by its key. */
    box.append(el('button', {
      class: 'btn btn-ghost', type: 'button', 'data-focus-key': 'bring',
      onclick: () => { bringOverFrom(newest); afterNote('bring'); },
    }, i18n.t('bud.shape.bring', { newest })));
    box.append(el('button', {
      class: 'btn btn-ghost', type: 'button', 'data-focus-key': 'reslice',
      onclick: async () => { await resliceFrom(newest); afterNote('reslice'); },
    }, i18n.t('bud.shape.bringAmounts')));
  }
  /* Where the reader is after one of the note's own buttons redrew the page:
     on the new copy of that button while the note is still up, else on the
     first row of the table the note was about (dom.js refocus — it only ever
     restores, so a press that redrew nothing is left where it is). The note is
     asked only while it is shown: a hidden box has been emptied, and a key
     looked up in it would find nothing anyway. */
  function afterNote(key) {
    const box = $('#budShapeNote');
    if (!box.classList.contains('hidden')) refocus(box, key);
    refocus($('#budTable'), 'row:0');
  }

  /* How many days the CURRENT period runs — the denominator's partner in the
     pro-rata. An interval cycle knows its own length; a payday month has to be
     measured, because "a month" is 28 to 31 days and scaling by the wrong one
     puts every suggestion out by up to 10%. */
  function currentPeriodDays() {
    const iv = intervalDays();
    if (iv) return iv;
    const r = periodRange(S.period);
    return isoDayNumber(r.end) - isoDayNumber(r.start) + 1;
  }
  /* How many days the STRANDED periods ran.

     A month-named file can be measured the same way — periodRange falls to its
     month branch for a YYYY-MM key even while an interval is running, so it
     still describes the payday month that key names. A date-named file cannot:
     its length was the cycle in force when it was written, which nothing
     records, so it is inferred from the spacing of its siblings and comes back
     null when there is only one. periodRange is NOT asked about a date key —
     under a monthly setting it would read '2026-08-07' as August and answer
     with a month.

     `allKeys` used to be otherShapeBudgets() — the STRANDED subset alone. That
     is exactly the wrong set to infer FROM: it holds, by construction, only
     the keys the current settings cannot address, so on a 7→14 switch its
     survivors are already 14 days apart, and inferIntervalFromKeys read that
     back as "the old cycle was 14" — the new length, dressed up as the old
     one. Every ISO-named key the vault holds (phase-valid ones included) is
     the honest population to measure spacing over.

     Even over the full population, a gap that lands exactly on `dstDays` is
     indistinguishable from a real old cycle that coincidentally matches the
     new one — and on a vault with too few date-named files either side of the
     switch, the survivors ARE the whole population, so the same collision can
     still occur. Rather than let that collision silently re-emit a factor of
     1 flagged `scaled: true`, it comes back null: unknown is the honest
     answer once the two lengths cannot be told apart. */
  function strandedPeriodDays(key, allKeys, dstDays) {
    if (ISO_DATE.test(key)) {
      const inferred = inferIntervalFromKeys(allKeys);
      return (inferred !== null && inferred === dstDays) ? null : inferred;
    }
    const r = periodRange(key);
    return isoDayNumber(r.end) - isoDayNumber(r.start) + 1;
  }

  /* The amounts half of the offer above. Writes nothing to disk: accepted rows
     land in the draft and the Save button lights up, so a re-slice is still one
     more deliberate act away from the vault — and is discarded by simply
     navigating away, like any other unsaved edit. */
  /* After a dialog opened over this load's rows: true (and said) when the
     state was replaced while it was open — another book opened, or the vault
     re-read — so the caller stops before changing a draft of a book that is
     no longer on screen (io.js opWriter). */
  function afterDialog(op) {
    const gone = op.replaced();
    if (!gone) return false;
    renderBudgets();
    toast(gone, true);
    return true;
  }

  async function resliceFrom(key) {
    const src = S.budgets[key] || [];
    if (!src.length) return toast(i18n.t('bud.shape.empty'), true);
    const draft = budgetDraft();
    const existingByCategory = {};
    for (const d of draft) if (d.amount) existingByCategory[d.category] = d.amount;
    const dstDays = currentPeriodDays();
    const plan = resliceBudget({
      rows: src,
      // Every ISO-named key S.budgets holds, not just the stranded subset —
      // see strandedPeriodDays above for why the stranded-only set could
      // never tell the old cycle apart from the new one.
      oldDays: strandedPeriodDays(key, Object.keys(S.budgets), dstDays),
      dstDays,
      existingByCategory,
    });
    const op = opWriterOf(ctx);   // `draft` and `src` are this load's — see afterDialog
    const accepted = await askBudgetReslice(app, plan, { money, sourceLabel: key });
    if (!accepted || !accepted.length || afterDialog(op)) return;
    for (const a of accepted) {
      let d = draft.find(x => x.category === a.category);
      if (!d) {
        const from = src.find(r => r.category === a.category) || {};
        d = { category: a.category, type: from.type, amount: 0, notes: '' };
        draft.push(d);
      }
      d.amount = a.amount;
      // The loader's "could not parse, write back verbatim" flag belongs to the
      // figure it was read with. This is a number we just computed.
      d.amountRaw = null;
      d.inFile = true;
      if (!(d.notes && d.notes.trim()) && a.notes) d.notes = a.notes;
    }
    budDirty = true;
    $('#budSave').disabled = false;
    renderBudgets();
    toast(i18n.t('bud.shape.broughtAmounts', { count: accepted.length }));
  }
  /* Carries structure, never amounts — kept pure and separate from the button
     so the promise in that last clause is actually testable. Halving a monthly
     figure is right for groceries and wrong for rent, and nothing on screen
     would say which line had been guessed at, so the tedious part is carried
     and the judgement is asked for. Mutates `draft`, returns the count. */
  function carryStructure(src, draft) {
    let brought = 0;
    for (const r of src) {
      const d = draft.find(x => x.category === r.category);
      if (d) {
        // Never overwrite something already set for THIS period.
        if (!d.inFile && !d.amount && !(d.notes && d.notes.trim()) && r.notes) {
          d.notes = r.notes; d.inFile = true; brought++;
        }
      } else {
        draft.push({ ...fromAnotherPeriod(r), amount: 0, amountRaw: null, inFile: true });
        brought++;
      }
    }
    return brought;
  }
  function bringOverFrom(key) {
    const src = S.budgets[key] || [];
    if (!src.length) return toast(i18n.t('bud.shape.empty'), true);
    const brought = carryStructure(src, budgetDraft());
    if (brought) { budDirty = true; $('#budSave').disabled = false; }
    renderBudgets();
    toast(brought
      ? i18n.t('bud.shape.brought', { count: brought })
      : i18n.t('bud.shape.allHere'));
  }

  /* The draft rows that reach the file. Rows already in the period file (a
     deliberately zero-budgeted category must survive) plus any virtual row the
     user gave an amount or a note; untouched zero rows stay display-only, so
     the period file does not bloat to all 50+ categories. saveBudget writes
     exactly these, and the new-period banner asks the same question. */
  /* The rule itself is budget-file.js rowIsWritten, shared with planFigures'
     "does the plan have an income row" (2026-11-25 audit, BUD-8). */
  const persistedRows = draft => draft.filter(rowIsWritten);

  let budDraft = null, budDraftPeriod = null;
  /* Set by Copy previous period: the earlier period whose file this draft was
     copied from, and the period the copy went into. Save reads it to carry
     that file's own frontmatter into a period file that is being CREATED
     (budget-file.js carriedFrontmatter, BUD-9). Dropped with the draft. */
  let budCopiedFrom = null;
  /* This page's dirty state used to live only in the DOM, read back off
     #budSave.disabled. That gates the file watcher, and reading a button
     fails OPEN — if the button is ever missing it reports "clean" and the
     watcher reloads over unsaved edits. Back it with a real flag; the DOM
     check stays as a fallback for any path that only touches the button. */
  let budDirty = false;
  /* Like the Laravel app's Budget page, the draft covers EVERY category — rows
     present in Budgets/<period>.md carry their amounts (inFile: true); all
     other categories appear as zero rows (inFile: false) that only persist
     once the user actually sets an amount or a note. */
  function budgetDraft() {
    if (budDraftPeriod !== S.period || !budDraft) {
      budDraft = (S.budgets[S.period] || []).map(r => ({ ...r, inFile: true }));
      budCopiedFrom = null;
      budDraftPeriod = S.period;
      budDirty = false;
      $('#budSave').disabled = true;
    }
    /* On EVERY draw, not once per period (2026-11-25 audit, BUD-2): a category
       created from another page (Transactions "Add new category", the import
       review) joins S.categories while this draft is alive, and a list built
       once never showed it until the period changed or the vault reloaded.
       Only missing categories are appended, as the zero rows a fresh draft
       seeds — nothing in the draft is replaced, reordered or dropped, so an
       unsaved edit survives, and an untouched row stays display-only
       (rowIsWritten) and is not saved. */
    const have = new Set(budDraft.map(d => d.category));
    for (const c of S.categories) {
      if (!have.has(c.name)) budDraft.push({ category: c.name, type: c.type, amount: 0, notes: '', inFile: false });
    }
    return budDraft;
  }
  // Drop the in-memory draft so it rebuilds from S.budgets on next render.
  // Called after any reload from disk (sync / manual edit) so a stale draft
  // can never be saved over freshly-loaded data, and when the reader confirms
  // a period change that discards their edits.
  /* Save goes dark here too, not only when the draft is next rebuilt. budgetDirty()
     reads that button as a fallback, and a period change confirmed from another
     page repaints THAT page — budgetDraft() does not run, the button stays lit,
     and the vault watcher then reads "dirty" and defers every reload until the
     reader happens to open Budgets again. */
  function invalidateBudgetDraft() {
    budDraft = null; budDraftPeriod = null; budDirty = false; budCopiedFrom = null;
    const save = $('#budSave');
    if (save) save.disabled = true;
  }
  // True when the budget view holds unsaved edits.
  function budgetDirty() { const b = $('#budSave'); return budDirty || (!!b && !b.disabled); }
  ctx.registerDirty(budgetDirty);
  /* Not ctx.dirtyFlag: this page's dirty state is a draft-vs-file comparison,
     not a boolean on S. The Save button still has to go back to disabled when
     the vault is re-read, so it registers for that half on its own. */
  ctx.registerSaveButton('#budSave');

  /* ADR-0007 · Budget strip gap. namedNetSpend, summed over the DRAFT's own
     row population, then handed to budgetStripGap (money-flow.js) — the pure
     identity gross spend minus what the rows account for, split into
     uncategorised and netted. A named seam of its own, distinct from
     figures.js's categoryGap: the donut's categorySpendRows also shows a
     spend row for a category with no .md file (any non-income, non-transfer
     category is shown, known type or not), so its gap sees nothing missing
     for that money, while the draft here never seeds a row for it — two
     honest gaps over two different row populations. Exposed on ctx (ISSUE 96)
     so scripts/reconcile-page.cjs can check the printed note against exactly
     this, not a re-derivation of it. */
  function budgetSpendGap() {
    const draft = budgetDraft();
    const sum = periodSummary(S.period);
    let namedNetSpend = 0;
    for (const d of draft) {
      /* The row's own stored Type cell (d.type, the Type column read out of
         Budgets/<period>.md) versus the category's CURRENT type (catType).
         There is no re-type UI — editing the category file is the supported
         correction — so a save writes the stale cell straight back and it is
         permanently wrong until then. catType is the live answer; d.type is
         kept only as the fallback for a category with no file to ask, which
         is exactly what `?? ` (not `||`) buys: catType returns null for that
         case and the row's own amount for income can legitimately be 0. */
      const type = budgetRowType(d);
      if (type === 'income' || type === 'transfer') continue;
      /* Real spend already inside sum.spend for THIS category — periodSummary
         doesn't know an assume-spent flag exists, but it knows every real
         transaction, including one in a category the flag was turned on for.
         budgetUsed()'s own overlay used to add the WHOLE budgeted amount on
         top of that, regardless: a category with real spend double-counted
         its own money (R4 000 budget, R3 000 real spend, flag on -> read
         R7 000, 175% used, on R3 000 that actually moved). The overlay is
         only the SHORTFALL beyond what already happened — clamped to zero so
         a category the assumption undershot never goes negative and pulls
         the total down. */
      const raw = sum.byCat[d.category] || 0;
      const realSpend = -raw;
      /* Written as the row's own Actual MINUS what really moved, rather than
         as a second expression of the same idea. The overlay and the Actual
         cell are the same quantity seen from two sides, and while they were
         two expressions they COULD disagree — an earlier version of this
         line subtracted an UNCLAMPED `realSpend`, so a category that nets
         POSITIVE (a refund larger than the month's spending) inflated the
         overlay by the refund's own excess: budgeted R1 000 against a net
         refund of R700 computed an overlay of R1 700 for a row the table
         itself showed at R1 000. That clamp was already in place before the
         2026-09-02 rewrite; what changed is that it is no longer a second
         expression. Derived from assumedActual() it cannot drift again: whatever
         that rule says the row reads, this is the part of it no transaction
         accounts for. Math.max(0, realSpend) is the same clamp namedNetSpend
         below applies — a refunded category contributes nothing to "how much
         was spent", never a negative slice of it. */
      // Net per-category spend, refunds folded in — the same figure each row
      // below reads as its own Actual. Summed here so "Total spent" (gross)
      // can disclose exactly how it differs from the table under it.
      namedNetSpend += Math.max(0, realSpend);
    }
    return budgetStripGap({ spend: sum.spend, namedNetSpend, uncatSpend: sum.uncatSpend, unknownSpend: sum.unknown.spend });
  }

  /* The third card: what is in the household's transaction accounts, less what
     is owed on its credit cards (src/money-left.js holds the rule, and why). A
     BALANCE as of today, read off the same reconcile pass the Accounts page
     leads with (bookFigures().reconciled -> liveBalance) — not a period figure
     like every other tile on this strip, and the last line says so.

     Over the line it reads "Over by R x" (the label flips and the figure stays
     a magnitude, as the Over-budgeted tile it replaces did); an account whose
     balance cannot be read is named in a note and left out of the sum, never
     counted as R 0; so is one with neither a balance nor a date, in its own
     words, and a typed balance with no date is counted and says it may be old;
     with no transaction account in the budget there is no
     figure at all. */
  function moneyLeftTile() {
    const ml = moneyLeft(S.accounts, { home: S.settings.currency, verdicts: ctx.bookFigures().reconciled });
    const p = printedMoneyLeft(ml);
    const parts = [];
    const add = (fig, text) => parts.push({ fig, text: (parts.length ? ' · ' : '') + text });
    if (!ml.hasChecking) add('bud-left-none', i18n.t('bud.left.noAccount'));
    if (p) {
      for (const a of p.accounts) add('bud-left-account', i18n.t('bud.left.account', { name: a.name, amount: money(a.amount, p.decimals) }));
      if (p.owed !== null) {
        add('bud-left-owed', i18n.t('bud.left.cardsOwed', { amount: money(p.owed, p.decimals) }));
        add('bud-left-after', i18n.t(p.sign === 'over' ? 'bud.left.intoCard' : 'bud.left.afterCard'));
      } else if (p.sign === 'over') add('bud-left-after', i18n.t('bud.left.overdrawn'));
    }
    if (ml.unreadable.length) add('bud-left-unreadable', i18n.t('bud.left.unreadable', { count: ml.unreadable.length }));
    if (ml.noDate.length) add('bud-left-nodate', i18n.t('bud.left.noDate', { count: ml.noDate.length }));
    if (ml.undated.length) add('bud-left-undated', i18n.t('bud.left.undated', { count: ml.undated.length }));
    if (p) add('bud-left-asof', i18n.t('bud.left.asOfToday'));
    return {
      label: i18n.t(p && p.sign === 'over' ? 'bud.left.over' : 'bud.left.label'),
      value: p ? money(p.magnitude, p.decimals) : null,
      fig: 'bud-money-left',
      over: !!p && p.sign === 'over',
      /* The page's statement figure (Statement type, Oct 2026): display size,
         and the gradient only for money left — zero and over keep their plain
         and red inks. */
      left: true, pos: !!p && p.sign === 'left',
      note: parts.map(x => x.text).join(''), noteParts: parts,
    };
  }

  /* Totals across the whole draft — budgeted income, budgeted spend, and the
     actual spend so far. Read off the live draft (not S.budgets) so the strips
     move as soon as an amount is edited, before the file is saved. */
  function budgetTotalsStrip() {
    const draft = budgetDraft();
    const sum = periodSummary(S.period);
    /* The plan snapshot (figures.js planFigures) over the DRAFT, so the
       strip moves as an amount is typed: the whole plan, its income, the
       share and what is left — the same assembly the Dashboard hero reads. */
    const plan = planFigures(S.period, { rows: draft });
    const income = plan.income, budgeted = plan.total;
    /* Assume-spent rows have no transactions to find, so periodSummary knows
       nothing about them — and "Total spent" read R1 900 low all month while
       the row itself claimed R1 900 still to go. Added here, off the LIVE draft
       rather than the saved file, so the tile moves as the amount is typed,
       like every other figure on this strip. */
    /* ADR-0005: "spent" and "% used" are the Dashboard hero's figures, read
       from the one rule. This tile used to add the assume-spent overlay into
       the numerator and divide by envelopes that excluded set-aside while the
       numerator included it — two rules on one tile. The overlay is still
       disclosed in the note below and per row in the table, and is no part of
       the percentage. */
    const used = budgetUsed(S.period, { rows: draft });
    const spent = used.spent;
    const assumed = used.assumed;
    /* sharePercentLabel, not a bare Math.round: "100% of budgeted income" sat
       on this very strip beside a red "over-budgeted R 97,80" tile — 100.24%
       rounded onto the boundary the red tile says the plan has crossed. Same
       rule for "used": 100% is the same kind of boundary there. */
    const allocPct = plan.allocated === null ? null : sharePercentLabel(plan.allocated, locale().decimal);
    const usedPct = used.used === null ? null : sharePercentLabel(used.used, locale().decimal);

    /* "Total spent" reads GROSS: sum.spend, every outgoing row, refunds not
       netted, uncategorised and unknown-name spend counted in full. Every row
       below is NET per category (refunds folded in) and only exists for a
       category this vault actually has — budgetSpendGap() above is that same
       figure, decomposed. Reuses the donut's own i18n keys below: the words
       fit a category-netting gap regardless of which page it's disclosed on. */
    const stripGap = budgetSpendGap();
    const gapUncat = stripGap.uncat;
    /* The tile's OWN sentence, computed here rather than at the return below,
       because every separator decision under it needs to know whether anything
       precedes it. It did not, and the two fragments that carry no leading
       ' · ' of their own guarded on `gapNote` alone — so on a period whose
       only disclosure was a foreign account, or (now) a fund purchase, the
       fragment ran straight onto the end of the sentence:
       "45% of budget usedR 5000,00 more went out of your funds". */
    /* The provision is named only from R 1, in whole rands — the Dashboard's
       rule, figures.js assumedNoteAmount, shared with the Report (NUM-7). It
       was named from a cent and rounded up to "R 1" for R 0,52. */
    const assumedAmount = assumedNoteAmount(assumed, money);
    const spentNote = assumedAmount
      ? i18n.t('bud.total.spentNoteAssumed', { pct: usedPct ?? 0, amount: assumedAmount }) + assumedNames(used.assumedFrom)
      : (usedPct !== null ? i18n.t('bud.total.spentNote', { pct: usedPct }) : '');

    /* The note is assembled as NAMED fragments rather than one string. The
       rendered sentence is unchanged — they are concatenated in order, each
       still carrying its own leading separator — but each fragment gets a
       data-fig, so a reconciliation can address "the set-aside figure" instead
       of "the second money figure in the note". It addressed them by ordinal
       before, and the ordinals move with the fragments that happen to fire:
       three checks on this note were passing only because an assume-spent row
       occupied slot 0 on the household they were written against. */
    const gapParts = [];
    const gapText = () => gapParts.map(x => x.text).join('');
    const addPart = (fig, text) => { if (text) gapParts.push({ fig, text }); };
    /* ' · ' exactly when something already stands to the left of this
       fragment — the tile's own sentence, or an earlier fragment. */
    const sep = () => ((spentNote || gapParts.length) ? ' · ' : '');
    if (gapUncat >= 1) addPart('bud-note-uncat', i18n.t('dash.split.uncatNote', { amount: money(gapUncat, 0) }));
    /* The Dashboard hero's sentence, not the donut's. "Total spent" reads GROSS
       (ADR-0005) and these refunds are NOT taken off it; the donut's subtitle
       says "netted off" because its slices are net per category, and that
       wording printed here told a reader the opposite of what the figure had
       done (2026-10-14 audit, L2b-02). The hero's key, so the two pages cannot
       word one fact differently; it carries no leading separator, so sep()
       supplies it exactly when something stands to the left.

       And the hero's FIGURE: every refund the period kept, in full
       (periodSummary().refunds, ledger.js tally). It named the strip's own gap
       until the 2026-10-20 audit (M1-02), and a gap is not a refund total —
       it floors each category at zero, so a R 3 000 refund against R 1 000 of
       that category's spend was named as R 1 000, on a sentence whose whole
       claim is how much the gross figure did not take off. On the vault the
       audit ran against, one month's sentence named about a third of the
       refunds that came in. The gap's own netted half is still the donut's to
       print, on the one card where "netted off" is true. */
    const refunds = sum.refunds || 0;
    if (refunds >= 1) addPart('bud-note-netted', sep() + i18n.t('dash.hero.nettedOff', { amount: money(refunds, 0) }));
    /* ISSUE 30. A SECOND omission, and a different one: the gap note above
       accounts for what this tile's gross figure holds that the table below it
       nets away, and this accounts for what periodSummary never counted at
       all. summaryInRange drops every row from a foreign account, because a
       rand total cannot include a euro and this vault stores no rate — and
       period.js:517-520 puts the caveat INSIDE the returned object precisely
       so no consumer can read the totals without being handed it: "every tile,
       table, chart and aria-label built from this object is expected to say
       something when foreign.count is non-zero." This tile read the object and
       said nothing, so a household with a euro account saw a spend figure here
       that quietly omitted every euro row while the Dashboard hero one screen
       away disclosed the same omission. Same key as the hero's, so the two
       screens cannot word one fact differently; appended rather than
       substituted, because both omissions can be true at once. */
    if (sum.foreign && sum.foreign.count) {
      /* Joined with ' · ' only when something precedes it: the two keys above
         carry their own leading separator and this one does not (the
         Dashboard prints it as a line of its own, where a separator would be
         a stray bullet). On a period with a foreign account and no home
         spend or budget — gapNote still empty — an unconditional ' · ' opened
         the tile's note with a bullet. */
      addPart('bud-note-foreign', sep() + i18n.t('dash.foreignExcluded', {
        count: sum.foreign.count, symbols: sum.foreign.symbols.join(' · '),
      }));
    }
    /* A THIRD omission, and the newest: money that left an account the
       household has declared set aside (ISSUE 41). summaryInRange vetoes those
       outgoings, so "Total spent" here is R4 700 on a household that moved
       R9 700 out of its accounts this period — and until now the Dashboard
       hero was the only surface that said so. Two screens, one figure, one of
       them silent, which is the shape this whole audit keeps finding.

       Same key as the hero's, so the two cannot word one fact differently, and
       appended rather than substituted because all three omissions can be true
       at once. */
    /* "R X of R Y saved so far" — X what moved into the funds this period, Y
       the saving the PLAN holds: planFigures' setAside over the same draft
       the Budgeted tile names it from ("… planned for savings"). That is the
       meaning 1.49.1's changelog gave the sentence and the one the Dashboard hero
       prints, under the hero's own key and the hero's gate — the plan sets
       something aside, paid or not (2026-10-07 audit, REPORT-3, the owner's
       decision).
       It used to fill Y with the set-aside PAID (budgetUsed's setAside) and
       to stay silent until something had been, so the tile could say "R X of
       R X saved so far" — every rand in — with a quarter of the plan still to
       go, and nothing at all on the first day of a period. Moved stays the
       FIRST figure: scripts/reconcile-page.cjs reads the two by position
       inside this fragment. */
    if ((plan.setAside || 0) > 0) {
      addPart('bud-note-setaside', sep() + i18n.t('dash.stat.ofWhichSetAside', {
        amount: money(plan.setAside, 0), moved: money(movedToFunds(S.period), 0),
      }));
    }
    const fromFunds = sum.fundedFromSavings || { spend: 0, count: 0 };
    if (fromFunds.count) {
      addPart('bud-note-funds', sep() + i18n.t('dash.fundedFromSavings', {
        amount: money(fromFunds.spend, 0), count: fromFunds.count,
      }));
    }

    /* Income minus what's been budgeted — the number that answers "have I given
       every rand a job yet?". It used to be a card of its own ("Left to budget");
       it is now the first line under Total budgeted, with the same figure: the
       remainder is computed exactly as that card computed it, and only the
       sentence around it is new. Over the plan is the one state here that
       deserves red.

       Denominator problem, same shape as renderHero's incomeBase (dashboard.js):
       with no income row at all, `income` is 0 by construction, not because
       nothing was earned — and "over-allocated" then fires against the
       WHOLE spend budget, in red, on a vault that never named an income figure
       to compare against. Five of this vault's eight budget files carry no
       income row, so this is the normal case, not the corner. While the period
       is still running there is no honest number to fall back to either — an
       in-progress period's actual income is a part-period figure — so the line
       is simply omitted. Once the period is FINISHED, actual income is a whole,
       settled figure and stands in, exactly as renderHero's incomeBase does.
       `plan.unallocated` is null exactly when this line has nothing honest
       to say: a running period whose plan names no income row. */
    const budgetedParts = [];
    /* ' · ' exactly when something already stands to the left, as the Total
       spent tile's sep() does. */
    const budgetedSep = () => (budgetedParts.length ? ' · ' : '');
    if (plan.unallocated !== null) {
      /* The difference of the two figures this strip prints beside it, as
         printed (2026-10-20 audit, D2-01): the income tile (or, with no income
         row on a finished period, its "received so far" note) less the
         Budgeted tile — planFigures' `unallocatedBase` is whichever of the two
         the remainder was taken from. Rounding the true remainder on its own
         printed "R 8 001" between "R 24 000" and "R 16 000" for a plan of
         24 000,40 against 15 999,60 (made up): the Dashboard hero's own defect
         (L2a-N07), on this page's statement figure. printedRemainder keeps
         that fix's cents rule with it — a real over/left that rounds to R0
         prints to the cent, because "R 0 over-allocated" says the plan is over
         and states no amount — and never flips the sign of the true
         remainder, so the wording still follows `unallocated`. The figure is
         a MAGNITUDE and the sentence carries the direction, so a
         reconciliation must compare it to |unallocated|. */
      const rem = printedRemainder(plan.unallocatedBase, plan.total);
      const state = allocationState(rem);
      const amount = money(Math.abs(rem.value), rem.decimals);
      budgetedParts.push({ fig: 'bud-unallocated',
        ...(state === 'left' ? { cls: 'text-success' } : state === 'over' ? { cls: 'text-danger' } : {}),
        text: state === 'left' ? i18n.t('bud.total.leftToAllocate', { amount })
          : state === 'over' ? i18n.t('bud.total.overAllocated', { amount })
            : i18n.t('bud.total.fullyAllocated') });
    }
    /* "Total budgeted" is the WHOLE plan; the percentage on the Total spent
       tile is of the SPENDING budget (ADR-0005), which is the plan less its
       set-aside envelopes. Without the second line a reader dividing the
       printed spent by the printed total gets 88% beside a printed 105%
       (2026-09-29 audit). The figure is planFigures' own (`plan.setAside`,
       over the same draft as everything else on the strip), not a recount. */
    /* Named by its base, the Dashboard's rule: "of planned income" only when the
       plan has an income row; measured against the income that arrived, it is
       just "of income". */
    const budgetedNote = allocPct === null ? ''
      : plan.hasIncomeRow ? i18n.t('bud.total.budgetedNote', { pct: allocPct })
        : i18n.t('dash.stat.allocated', { pct: allocPct });
    if (budgetedNote) budgetedParts.push({ fig: 'bud-budgeted-note', text: budgetedSep() + budgetedNote });
    /* PLANNED, and worded so (2026-10-07 audit: two rules, one wording).
       "{amount} for savings" is the Dashboard hero's and the Report's words
       for the set-aside PAID this period (budgetUsed's setAside). This tile
       printed the same words — under its own key — with the set-aside the
       PLAN holds, so a household that planned R2 000 and had paid R500 read
       "R 2 000 for savings" here and "R 500 for savings" on the Dashboard.
       The tile keeps the planned figure, because it is breaking the plan
       total down (Total budgeted less this is the spending budget the spent
       tile's % is of) and because this page's own "R X of R Y saved so far"
       already names the same planned Y — so it changes its words instead. */
    if (plan.setAside > 0) {
      budgetedParts.push({ fig: 'bud-budgeted-setaside',
        text: budgetedSep() + i18n.t('bud.total.setAsidePlanned', { amount: money(plan.setAside, 0) }) });
    }
    /* Every tile names itself, so a figure is addressed by name and never by
       its position among the tiles. */
    return [
      { label: i18n.t('bud.total.income'), value: money(income, 0), grad: true, fig: 'bud-income',
        note: i18n.t('bud.total.incomeNote', { amount: money(sum.income, 0) }) },
      { label: i18n.t('bud.total.budgeted'), value: money(budgeted, 0), fig: 'bud-budgeted',
        note: budgetedParts.map(x => x.text).join(''),
        noteParts: budgetedParts },
      moneyLeftTile(),
      { label: i18n.t('bud.total.spent'), value: money(spent, 0), over: used.budgeted > 0 && spent > used.budgeted,
        fig: 'bud-spent', note: spentNote + gapText(),
        /* The percentage's tone is the Dashboard hero's, from one rule
           (figures.js usedToneClass, 2026-10-20 audit MT-14): this line was
           always plain here while the hero painted it amber always. */
        noteParts: [...(spentNote ? [{ fig: 'bud-note-spent', text: spentNote, cls: usedToneClass(used) }] : []), ...gapParts] },
    ];
  }

  /* One note line per fact (Statement type, Oct 2026). The strings are the
     ones the strip already built; only the layout changes. The ' · ' a fragment
     was joined with moves OUT of the fragment into a sibling span the
     stylesheet hides: it stays in the tile's text (a reader of the text still
     gets "used · R 5 000 more went out..." and never "usedR 5 000"), and the
     fragment itself keeps its figures as plain text at the address they had,
     which is how the figures ledger finds them. `splitInner` is for the one
     fragment whose OWN string holds two facts ("45% of spending budget used ·
     includes R 1 900 already spent"): a line break replaces its separator. In
     the others an inner ' · ' belongs to the sentence (the foreign-account
     list is "£ · €") and is left alone. */
  const NOTE_SEP = ' · ';
  function noteFragment(pt) {
    const lead = pt.text.startsWith(NOTE_SEP);
    const rest = lead ? pt.text.slice(NOTE_SEP.length) : pt.text;
    const out = [];
    (pt.fig === 'bud-note-spent' ? rest.split(NOTE_SEP) : [rest]).forEach((piece, i) => {
      if (i) out.push(el('br'));
      out.push(piece);
    });
    return [...(lead ? [el('span', { class: 'bud-sep' }, NOTE_SEP)] : []),
      el('span', { 'data-fig': pt.fig, ...(pt.cls ? { class: pt.cls } : {}) }, ...out)];
  }

  /* longFig (.is-long in statement/budget.css) is dom.js's, shared with the
     Dashboard hero — see there. */

  // Same three tiles above and below the table, so the totals are in reach
  // from either end of a long category list.
  function renderBudgetTotals() {
    const tiles = budgetTotalsStrip();
    for (const id of ['#budTotalsTop', '#budTotalsBottom']) {
      const host = $(id);
      if (!host) continue;
      host.empty();
      for (const t of tiles) {
        host.append(el('div', { class: `bud-total${t.left ? ' bud-total-left' : ''}${t.pos ? ' is-pos' : ''}${t.left && t.over ? ' is-over' : ''}` },
          el('div', { class: 'bud-total-l' }, t.label),
          /* No figure at all (Money left with no transaction account to add up)
             draws no figure, not an empty one. */
          t.value === null ? '' : el('div', { class: `bud-total-v${t.grad ? ' is-income' : ''}${t.left ? ' is-left' : ''}${t.pos ? ' is-pos' : ''}${t.over ? ' over' : ''}${longFig(t.value)}`,
            ...(t.fig ? { 'data-fig': t.fig } : {}) }, t.value),
          /* A tile whose note is one plain sentence names the note itself; the
             spent tile's note is many fragments and names each of them. */
          t.note ? el('div', { class: 'bud-total-n',
            ...(t.fig && !(t.noteParts && t.noteParts.length) ? { 'data-fig': `${t.fig}-note` } : {}) },
            ...(t.noteParts && t.noteParts.length
              ? t.noteParts.flatMap(noteFragment)
              : [t.note])) : ''));
      }
    }
  }

  /* typeGroupLabel — the group heading's words — is module-level now (see
     above), shared with the Dashboard's budget table. */

  /* The rows the reader has opened on a phone, by category, for as long as the
     view is mounted: a clear, a delete or a save redraws this table, and a row
     that shut itself under the finger would be a new row to find. */
  const openRows = new Set();

  function renderBudgets() {
    $('#budPeriodLabel').textContent = `${periodMonthName(S.period)} · ${periodTitle(S.period)}`;
    renderShapeNote();
    const draft = budgetDraft();
    let rowOf, barFor;
    const readFigures = () => {
      /* The Dashboard table's rows, over the unsaved draft. */
      rowOf = new Map(budgetVsActualRows(S.period, { rows: draft }).map(r => [r.cat, r]));
      /* A bar per category, built after the rows it reads. Behind a guard: a
         throw here must cost the reader the bars, never the table. */
      barFor = () => null;
      try { barFor = pace.categoryBars(S.period, draft, rowOf); } catch (e) { console.error('Budget: the spending bars could not be built', e); }
    };
    readFigures();
    const t = $('#budTable'); t.empty();
    /* What is under the finger, for redrawFigures below. A key says the last
       press is over: an amount committed from the keyboard holds its own row. */
    let pressed = null;
    t.onpointerdown = e => { pressed = e.target; };
    t.onkeydown = () => { pressed = null; };
    /* AN AMOUNT EDIT REDRAWS THE FIGURES, NEVER THE CONTROLS. Pressing a button
       takes focus off the amount field, so the field's `change` arrives between
       the finger going down and coming up. This table used to be emptied and
       built again right there: the button pressed was no longer on the page,
       the browser had nothing to click, and the first tap was lost (Dec 2026).
       So each row leaves a function here that redraws what depends on an
       amount, and every row runs its own: the bars share one scale, and a
       category on two rows of the file shares one figure.
       The pressed control also has to stay where it is (dom.js holdPlace): a
       "left" line appearing in the row above it moves it off the finger, and
       the click with it. */
    const rowFigures = [];
    const redrawFigures = (field, drawField) => holdPlace(pressed && pressed.isConnected ? pressed : field, () => {
      drawField();
      readFigures();
      for (const draw of rowFigures) draw();
      labelCells();
      renderShapeNote();
      renderBudgetTotals();
      renderPaceCharts(draft);
    });
    /* The statement stylesheet addresses this table by class (see budget.css). */
    t.classList.add('bud-table');
    t.append(el('thead', {}, el('tr', {},
      el('th', { scope: 'col' }, i18n.t('bud.col.category')), el('th', { scope: 'col' }, i18n.t('bud.col.type')),
      el('th', { scope: 'col', class: 'num' }, i18n.t('bud.col.amount')), el('th', { scope: 'col', class: 'num' }, i18n.t('bud.col.actual')), el('th', { scope: 'col' }, i18n.t('bud.col.notes')),
      // Was `el('th', { scope: 'col' }, '')` — completely unlabelled. This is
      // the "assume spent" / clear / delete cell, and one of its two icon-only
      // buttons deletes a category EVERYWHERE while the other only clears it
      // from this period's file (audit finding 1). A screen reader in
      // table-navigation mode announces the COLUMN header on landing in any
      // cell of it, ahead of a row's own per-button aria-label, so an empty
      // header left that first announcement blank. tx.col.actions (already
      // shipped, same sr-only pattern) is the precedent reused here rather than
      // inventing a new bud.col.actions key this round cannot add to lang/*.js
      // — "row actions" reads correctly on this table too.
      el('th', { scope: 'col' }, el('span', { class: 'sr-only' }, i18n.t('tx.col.actions'))))));
    const body = el('tbody', {});
    const mark = () => { budDirty = true; $('#budSave').disabled = false; };
    const order = typeOrder(S.settings.groups);
    /* Group FIRST, then order the groups — building a Map<type, rows[]> and
       sorting its keys by typeRank, the way src/views/services.js already
       does. Sorting the flat row list by typeRank and emitting a bar on every
       type change used to do the opposite: typeRank returns order.length for
       EVERY unrecognised type, so two distinct unknown types tie and sort by
       category name, interleaving two group bars instead of one — and a
       blank Type cell rendered its own empty full-width bar for the same
       reason. Grouping first means every type gets exactly one bar,
       wherever typeRank puts it. */
    const groups = new Map();
    for (const d of draft) {
      /* The row's own stored Type cell vs the category's CURRENT type — see
         the comment in budgetTotalsStrip. Computed once per row and reused
         for the group it lands in, the sign of its Actual, and every other
         type-driven decision below, so all four can never disagree with each
         other about which group this row belongs to. */
      const type = budgetRowType(d);
      if (!groups.has(type)) groups.set(type, []);
      groups.get(type).push(d);
    }
    const sortedTypes = [...groups.keys()].sort((a, b) => typeRank(a, order) - typeRank(b, order));
    /* The categories in the order their rows are drawn, for the handlers below
       that redraw this table under their own control and have to say where
       the reader should be afterwards (dom.js refocus). Every control worth
       finding again is keyed by its row's CATEGORY, not its position: a row's
       position moves when a category is deleted or changes group, its name
       does not, and a category is on this page once. `shown` is read when a
       handler fires, by which time it holds every row. */
    const shown = [];
    for (const type of sortedTypes) {
      const catRows = groups.get(type).sort((a, b) => a.category.localeCompare(b.category));
      /* The dot takes its colour from `data-type` in budget.css; a custom group
         (or an undeclared type) falls to the neutral dot. */
      body.append(el('tr', { class: 'type-row', 'data-type': type },
        el('td', { colspan: '6' }, el('span', { class: 'bud-grp-dot', 'aria-hidden': 'true' }), typeGroupLabel(type))));
      for (const d of catRows) {
        /* Actual and remaining come from the row budgetVsActualRows handed
           back, not from a rule of this page's own. An assume-spent row is its
           own actual (the money left in an earlier period) until real spend
           overruns it, and only an expense can be one: the row carries
           `assumed` with the income/transfer guard already applied. This page
           used to ask catAssumeSpent(d.category) directly, without that guard,
           and printed an income category's budget as "already spent" beside a
           Dashboard row reading what had really arrived. `over`, `unbudgeted`
           and `remaining` are budgetRowStatus's, the Dashboard's own. */
        let row = rowOf.get(d.category);
        const cat = d.category;
        const at = shown.push(cat) - 1;
        /* The loader reads an amount cell it cannot parse as 0 and keeps the
           reader's text in amountRaw. Without this the Budget field was
           blank and nothing said why a typed figure had stopped counting
           (2026-10-14 audit, L8-02). figures.js amountUnreadable is the one
           test, shared with the Dashboard hero's count. */
        const unreadableAmt = amountUnreadable(d);
        const assumed = row.assumed;
        const isIncome = type === 'income';
        /* Whether this category is a fixed, committed bill — its own read
           straight off S.categories rather than a shared ctx helper, because
           period.js (which owns catType/catAssumeSpent) is not this lane's to
           edit this round; a local lookup here costs nothing and needs no
           export. See load.js for why `fixed` is its own flag rather than a
           guess from `type`. */
        const fixed = S.categories.find(c => c.name === d.category)?.fixed === true;
        /* Live "remaining" line under the amount input: it moves with the edit
           (redrawFigures) before anything is saved. Red when overspent,
           never for income: earning above target is fine, and reads as a
           surplus ("more than planned") rather than a negative "left". An
           assumed row that has not overrun its provision reads the static
           "already spent" label; one that has falls through to the same
           over/left arithmetic as an ordinary row, because at that point it
           IS one. */
        const remainingEl = el('div', { class: 'bud-remaining' });
        /* The words are remainingText's (module level above), the one
           wording the Dashboard's budget table prints for the same row
           (2026-10-20 audit, D2-05); only the classes are this page's. */
        const updateRemaining = () => {
          const r = remainingText(row, money);
          remainingEl.textContent = r.text;
          remainingEl.className = 'bud-remaining' + (r.over ? ' over st-over' : r.assumed ? ' bud-remaining-assumed' : '');
        };
        updateRemaining();
        /* Actual cell. For an assume-spent row it IS a function of the amount
           (the max() above), so an amount edit redraws it too: it once kept
           the figure from before the edit while the totals had moved on. */
        const actualTd = el('td', { style: 'white-space:nowrap' });
        const drawActual = () => {
          actualTd.className = `num${row.over && !isIncome ? ' text-danger' : assumed ? ' bud-actual-assumed' : ' text-muted'}`;
          actualTd.textContent = money(row.actual);
          if (assumed && row.realSpend <= 0) actualTd.append(el('div', { class: 'bud-assumed-note' }, i18n.t('bud.assumed.note')));
        };
        drawActual();
        /* A phone's row prints the name, the actual, the amount and what is left;
           the type, an empty note and the buttons are one press away
           (statement/phone-layout.css; the button is not drawn on a wider
           window). A glyph and an aria-label, no text of its own: this cell
           reads as the category's name. The words are Plan's bucket's, which
           asks the same question in all twelve languages. */
        const moreLabel = () => i18n.t(openRows.has(cat) ? 'plan.env.collapseAria' : 'plan.env.expandAria', { name: cat });
        const moreBtn = el('button', { class: 'bud-more', type: 'button', 'aria-label': moreLabel(), 'aria-expanded': String(openRows.has(cat)), 'data-focus-key': `more:${cat}`,
          onclick: () => {
            if (!openRows.delete(cat)) openRows.add(cat);
            rowTr.classList.toggle('is-open', openRows.has(cat));
            moreBtn.setAttribute('aria-label', moreLabel());
            moreBtn.setAttribute('aria-expanded', String(openRows.has(cat)));
          } }, icoEl(['chevron-down']));
        let chip = unreadableAmt ? caveatChip(i18n.t('bud.amount.unreadableChip'), i18n.t('bud.amount.unreadable', { raw: d.amountRaw })) : null;
        const amountEl = el('input', { ...(unreadableAmt
          /* A number input cannot hold text it cannot parse — the browser
             shows it blank — so a cell the loader could not read is shown
             in a text field, verbatim, with the reason beside it. The
             same handler below retypes it: a valid entry replaces the raw,
             and until then a save writes the reader's own text back. */
          ? { type: 'text', inputmode: 'decimal', class: 'form-control form-control-sm', value: d.amountRaw, 'aria-invalid': 'true' }
          : { type: 'number', step: '0.01', class: 'form-control form-control-sm', value: d.amount || '' }),
          'aria-label': i18n.t('bud.aria.amount', { category: d.category }),
          'data-focus-key': `amount:${cat}`,
          /* normalizeAmount, not `parseFloat(...) || 0` — the guard
             views/assets.js documents. An empty field is what a plain
             number input reports when an SA-locale keypad writes
             "15 000 000,00" into it, and reading that as 0 while clearing
             amountRaw beside it erases the reader's own text on save.
             Two existing keys composed rather than a thirteenth invented:
             both already carry all twelve translations.

             Either way the field stays and shows the figure the row now
             holds: Enter commits without leaving it, and the next keystroke
             belongs here. */
          onchange: e => {
            const v = normalizeAmount(e.target.value);
            if (v === null) { toast(i18n.t('acct.err.notNumber', { field: i18n.t('bud.col.amount') }), true); drawAmount(); return; }
            d.amount = v; d.amountRaw = null; mark();
            redrawFigures(amountEl, drawAmount);
          } });
        /* The field as a redraw would build it, on the field that is there. */
        const drawAmount = () => {
          const unread = amountUnreadable(d);
          if (chip && !unread) {
            chip.remove(); chip = null;
            amountEl.setAttribute('type', 'number'); amountEl.setAttribute('step', '0.01');
            amountEl.removeAttribute('inputmode'); amountEl.removeAttribute('aria-invalid');
          }
          const shows = String(unread ? d.amountRaw : d.amount || '');
          amountEl.setAttribute('value', shows); amountEl.value = shows;
        };
        const rowTr = el('tr', { 'data-focus-key': `row:${at}`, class: [openRows.has(cat) && 'is-open', d.notes && 'has-note'].filter(Boolean).join(' ') },
          el('td', {}, d.category,
            assumed ? el('div', { class: 'bud-assumed-tag' }, i18n.t('bud.assumed.tag')) : '',
            moreBtn),
          // Deliberately the RAW stored cell, not `type` — this is the one
          // place on the row that shows what the file actually says, so a
          // mismatch against the group this row landed in (computed from
          // catType) is the visible signal that the file's Type cell is
          // stale and the category file is where to fix it.
          el('td', {}, typeBadge(d.type)),
          el('td', { class: 'num' }, el('div', { class: 'bud-amt-wrap' },
            amountEl,
            chip || '',
            remainingEl,
            // Only offered where it means something. On an ordinary row the
            // figure would be written into a budget that transactions will then
            // contradict.
            assumed ? el('button', {
              class: 'btn-ghost btn-ghost-sm bud-pull', type: 'button',
              /* `count` as well as `lag`: the key is a plural entry now (it
                 used to carry a literal "period(s)", which en.js's own header
                 forbids), and without a count t() can only ever resolve the
                 `other` form — so "1 period back" would read as "1 periods". */
              title: i18n.t('bud.pull.title', { lag: S.settings.overspend_lag, count: S.settings.overspend_lag }),
              'data-focus-key': `pull:${cat}`,
              onclick: async () => { await pullPreviousOverspend(d); refocus(t, `pull:${cat}`); },
            }, i18n.t('bud.pull.label')) : '')),
          actualTd,
          el('td', {}, el('input', { type: 'text', class: 'form-control form-control-sm', value: d.notes, style: 'width:230px',
            'aria-label': i18n.t('bud.aria.notes', { category: d.category }), onchange: e => { d.notes = e.target.value; if (d.notes) rowTr.classList.add('has-note'); /* an emptied field stays until the next redraw: hiding it here took the focus with it */ mark(); } })),
          el('td', { style: 'white-space:nowrap' },
            // Only a spending row can be "already spent" (period.js budgetBucket,
            // the predicate budgetUsed and the per-row table read): income and
            // transfers never are, and a savings / investment row is in neither
            // the spending base nor the provision, so the toggle there would
            // change nothing. A category file already carrying the flag is left
            // as it is — it is read by nothing.
            budgetBucket(type) !== 'spend' ? '' : el('button', {
              class: `btn-ghost btn-ghost-sm bud-act bud-act-assume${assumed ? ' bud-assume-on' : ''}`, type: 'button',
              'aria-pressed': assumed ? 'true' : 'false',
              'aria-label': i18n.t('bud.aria.assume', { category: d.category }),
              title: i18n.t(assumed ? 'bud.title.assumeOff' : 'bud.title.assumeOn'),
              'data-focus-key': `assume:${cat}`,
              onclick: async () => { await toggleAssumeSpent(d.category, !assumed); refocus(t, `assume:${cat}`); },
            }, icoEl(['circle-check', 'check-circle', 'check'])),
            // Same income/transfer exclusion as the assume-spent button just
            // above, same reason: a fixed bill is a commitment to pay, and
            // neither of those is one. `lock` (not `circle-check`) so the two
            // toggles read as two different questions at a glance, not two
            // flavours of the same checkmark — verified against Obsidian's
            // actually-bundled lucide set (obsidian.asar's app.js, not
            // lucide.dev, which lags it): lock, pin and landmark are all in
            // it, `lock` chosen as the one that reads as "locked in" rather
            // than a place or a pin.
            type === 'income' || type === 'transfer' ? '' : el('button', {
              // `bud-fixed-on` is the pressed state's class, mirroring
              // bud-assume-on. Its rule is in src/styles.css (and again, at
              // the page's own specificity, in src/statement/budget.css): the
              // lock is drawn in --color-info-ink, #0369a1 in light — 5.93:1
              // on a card where the info FILL it first used was 2.77:1 — and
              // the fill itself in dark, where that already clears AA
              // (tests/palette.test.cjs, 7c). aria-pressed still carries the
              // state for a screen reader; the colour is for everyone else.
              class: `btn-ghost btn-ghost-sm bud-act bud-act-fixed${fixed ? ' bud-fixed-on' : ''}`, type: 'button',
              'aria-pressed': fixed ? 'true' : 'false',
              'aria-label': i18n.t('bud.aria.fixed', { category: d.category }),
              title: i18n.t(fixed ? 'bud.title.fixedOff' : 'bud.title.fixedOn'),
              'data-focus-key': `fixed:${cat}`,
              onclick: async () => { await toggleFixed(d.category, !fixed); refocus(t, `fixed:${cat}`); },
            }, icoEl(['lock', 'pin', 'landmark'])),
            /* Clear (this period only) vs Delete (everywhere) sat side by side
               with the distinction living only in `title` — invisible on touch,
               which is most of where this app runs (audit finding 1). Both
               already carry a correct, DIFFERENT aria-label (bud.aria.clear /
               bud.aria.delete) for a screen reader, but a sighted phone user
               gets neither title nor aria-label, only the glyph — and a bare
               '✕' reads as "remove/close", the same idea a trash can right next
               to it already signals, so the two buttons collided on meaning
               even though they never collided on pixels. Swapped for an
               undo/reset icon (semantically "put this back", not "take this
               away") so the two buttons disagree on WHAT they do, not just on
               shape. Names checked against Obsidian's actually-bundled lucide
               set (app.js, not lucide.dev, which lags it) — 'eraser' is NOT in
               it, 'rotate-ccw' is.

               Not moved into a category-edit dialog, despite the finding's
               "seriously consider" — there is no such dialog anywhere in this
               app (grepped for one; categories are create-only, never edited),
               so that would be new UI surface crossing modal.js, which no one
               owns this round, for a destructive action that already sits
               behind its own confirmModal with the used-transaction count and
               vault-trash explanation spelled out (see promptDeleteCategory in
               categories.js). The confirm dialog is the real safety net here;
               the row button is only ever the entry point to it.

               Where the reader is afterwards (dom.js refocus). Clear takes
               itself off the row — a cleared row is no longer in the file,
               and only a row in the file has one — so focus goes to what
               stands beside where it was, in the same cell. Delete takes the
               row off the page unless this period's file still names the
               category: the row itself if it stayed, else the one that moved
               up into its place, else the one above, else Add category. (A row
               that stays has lost its Delete with its category: Clear it is.) */
            d.inFile
              ? el('button', { class: 'btn-ghost btn-ghost-sm bud-act bud-act-clear', 'aria-label': i18n.t('bud.aria.clear', { category: d.category }), title: i18n.t('bud.title.clear'), 'data-focus-key': `clear:${cat}`, onclick: () => { d.amount = 0; d.amountRaw = null; d.notes = ''; d.inFile = false; mark(); renderBudgets(); refocus(t, [`clear:${cat}`, `del:${cat}`, `amount:${cat}`]); } }, icoEl(['rotate-ccw', 'undo-2', 'list-restart']))
              : '',
            /* Not offered for a row whose category note is gone (2026-11-25
               audit, BUD-10a). There is no category left to delete —
               promptDeleteCategory answers false for a name no note carries —
               so the button did nothing and said nothing, on exactly the rows
               a reader is most likely to try it on. The smaller of the two
               honest options: Clear (above) is what takes such a row out of
               this period's budget, and it needs no new words or look. */
            /* ADR-0010 — the category's Subcategories dialog, beside Delete: the
               names a transaction may carry under it. On EVERY category with a
               note, whatever its type (income and transfer may have them too),
               and whether or not the book uses subcategories yet: this dialog is
               how the first one is made, the one control that exists before any
               dropdown does. `list-tree` is in Obsidian's bundled lucide set
               (read out of obsidian.asar's app.js, not lucide.dev, which lags
               it), with `list` and `layers` behind it. */
            !S.categories.some(c => c.name === d.category) ? '' : el('button', { class: 'btn-ghost btn-ghost-sm bud-act bud-act-subcats', type: 'button',
              'aria-label': i18n.t('bud.aria.subcats', { category: d.category }), title: i18n.t('bud.title.subcats'), 'data-focus-key': `subs:${cat}`,
              onclick: async () => { await openSubcategories(d.category); refocus(t, `subs:${cat}`); },
            }, icoEl(['list-tree', 'list', 'layers'])),
            !S.categories.some(c => c.name === d.category) ? '' : el('button', { class: 'btn-ghost btn-ghost-sm bud-act bud-act-delete', 'aria-label': i18n.t('bud.aria.delete', { category: d.category }), title: i18n.t('bud.title.delete'), 'data-focus-key': `del:${cat}`, onclick: async () => {
              if (await promptDeleteCategory(d.category)) {
                const draft = budgetDraft();
                const i = draft.indexOf(d);
                if (i !== -1 && !d.inFile) draft.splice(i, 1);
                renderBudgets();
                /* A row that stays (this period's file still names the category) no longer
                   has a Delete — its category is gone, BUD-10a — so the reader is put
                   on its Clear, the one button left in that cell. */
                refocus(t, [`del:${cat}`, `clear:${cat}`,
                  /* On a phone a closed row draws no Delete, so its expander stands in. */
                  ...(at + 1 < shown.length ? [`del:${shown[at + 1]}`, `more:${shown[at + 1]}`] : []),
                  ...(at > 0 ? [`del:${shown[at - 1]}`, `more:${shown[at - 1]}`] : []), $('#budAddCat')]);
              }
            } }, icoEl(['trash-2', 'trash']))));
        body.append(rowTr);
        /* The bar twice, one of which is ever shown (budget.css): a full-width
           row under this one on a wide table, and a cell inside the row's own
           card on a phone, where each row is a grid and a second row would be
           a second card. The other copy is display:none, which already takes
           it out of what a screen reader hears — neither carries aria-hidden,
           or the one on screen would be silent. */
        let bars = [];
        const drawBars = () => {
          for (const b of bars) b.remove();
          const wideBar = barFor(cat);
          rowTr.classList.toggle('bud-has-pace', !!wideBar);
          bars = wideBar ? [el('td', { class: 'bud-pace-cell' }, barFor(cat)),
            el('tr', { class: 'bud-pace-row' }, el('td', { colspan: '6' }, wideBar))] : [];
          if (!wideBar) return;
          rowTr.append(bars[0]);
          body.insertBefore(bars[1], rowTr.nextSibling);
        };
        drawBars();
        rowFigures.push(() => { row = rowOf.get(cat); updateRemaining(); drawActual(); drawBars(); });
      }
    }
    // Mirrors dashboard.js's renderBudgetTable: a vault with no categories at
    // all used to leave a header bar sitting over an empty <tbody>.
    if (!draft.length) body.append(el('tr', {}, el('td', { colspan: '6', class: 'text-muted' }, i18n.t('dash.table.empty'))));
    /* Rows of this period's file that have no category (2026-10-07 audit,
       L3-12). load.js keeps them beside the period's rows rather than in them
       — every figure keys budget rows by category, and the blank one is where
       uncategorised spend lives — and the Save writes them back where they
       were. So nothing on any page counts them, and this is the one place
       that says so, with the amount it is not counting: the app argues, it
       never silently drops. */
    const unnamed = ((S.budgetMeta || {})[S.period] || {}).unnamed || [];
    if (unnamed.length) {
      const total = unnamed.reduce((t, r) => t + (Number(r.amount) || 0), 0);
      body.append(el('tr', {}, el('td', { colspan: '6', class: 'text-muted', 'data-fig': 'bud-unnamed' },
        i18n.t('bud.unnamed.note', { count: unnamed.length, amount: money(total) }))));
    }
    t.append(body);
    /* Phone width stacks each row into a card (dom.js tableCells). */
    const labelCells = () => tableCells(t, [i18n.t('bud.col.category'), i18n.t('bud.col.type'), i18n.t('bud.col.amount'),
      i18n.t('bud.col.actual'), i18n.t('bud.col.notes'), null]);
    labelCells();
    renderBudgetTotals();
    renderPaceCharts(draft);
  }

  /* The chart after the tiles and "Where it went" at the foot of the page.
     Each behind its own guard, as the Dashboard's cards are: a throw in one
     must not freeze the other or the table above them. Also the theme flip's
     redraw (controller.js): both bake the palette into SVG. */
  function renderPaceCharts(draft = budgetDraft()) {
    pace.renderTrend($('#budTrend'), draft);
    if (ctx.renderSplitOn) ctx.renderSplitOn(BUD_SPLIT);
  }

  async function saveBudget() {
    // Persist rows that were already in the period file (a deliberately
    // zero-budgeted category must survive) plus any virtual row the user
    // gave an amount or a note. Untouched zero rows stay display-only, so
    // the period file doesn't bloat to all 50+ categories.
    /* NOTHING SHARED IS TOUCHED UNTIL THE WRITE LANDS. This used to assign
       S.budgets[S.period] and flip every draft row's inFile before the write,
       so a rejected write (an iCloud conflict, a locked file) left the unsaved
       rows in memory as if saved: the Dashboard and Report printed them, and
       "Discard & switch" rebuilt the draft from them, bringing the edit back
       looking saved with Save disabled and nothing on disk. So the rows to
       write are COPIES marked inFile, the shared state and the draft's own
       flags are set only after the write, and a failure leaves the draft
       dirty with the typed values and every flag as it was. */
    const kept = persistedRows(budgetDraft());
    const draft = kept.map(d => ({ ...d, inFile: true }));
    /* The period these rows belong to, read ONCE. The shared state is now set
       after an await, and the header pill can move S.period while the write is
       in flight (the reader confirms "Discard & switch"): read again down
       there, S.period would file this period's rows under the next one. */
    const period = S.period;
    const meta = S.budgetMeta[period];
    /* Both the range note and the file itself come out of src/budget-file.js.
       This used to be built here, inline — frontmatter patch, heading, range
       note, column header, separator and row template all as literals inside a
       function no bare-node test can call. The setup wizard now seeds a
       household's first budget as well, and two hand-built copies of one table
       format is this repo's recurring bug shape: two things derived by
       different rules, agreeing right up until one of them is edited. */
    const text = serializeBudgetFile({
      period: S.period,
      /* A period file that is being CREATED from a copy of an earlier one
         starts from that file's own frontmatter (BUD-9); every other new file
         starts from the plugin's default (serializeBudgetFile), and an existing
         file patches its own block as before. */
      rawFrontmatter: (meta && meta.raw) || carriedRawFor(period),
      rows: draft,
      groups: S.settings.groups,
      // ISSUE 67 — a paragraph a household added above or below the table;
      // null for a period whose file was never on disk at load, which is
      // exactly what a brand-new period's fixed shape already means.
      leadRaw: (meta && meta.leadRaw) ?? null,
      trailRaw: (meta && meta.trailRaw) ?? null,
      eol: (meta && meta.eol) || null,   // CRLF in, CRLF out — see serializeBudgetFile
      /* 2026-10-07 round-trip audit: the file's own row order (L3-22), its
         rows with no category (L3-12) and its hand-added columns (L3-25) —
         see load.js. All absent for a period whose file was never loaded. */
      ...budgetFileShape(meta),
      rangeNote: budgetRangeNote({
        monthStartDay: S.settings.month_start_day,
        intervalDays: ctx.intervalDays(),
        periodStart: periodRange(S.period).start,
        periodAnchor: S.settings.period_anchor,
      }),
    });
    // The period name IS the filename, for both shapes — no reassembling it
    // from parts, which is what limited this to 'YYYY-MM'.
    /* Guarded as every Save is (table-schema.js saveGuarded carries the why):
       a failed write toasts and leaves budDirty set, since it is only cleared
       below on success, so the same click retries. This page cannot call that
       helper — its toasts are keyed and its post-save state is its own. */
    try {
      // ISSUE 97 — where this period was READ from. A period filed under
      // Budgets/2025/ used to be written back flat, forking the file.
      await writeFile((meta || {}).rel || `Budgets/${period}.md`, text);
    } catch (e) {
      return toast(i18n.t('bud.err.save', { error: e.message || e }), true);
    }
    S.budgets[period] = draft.map(d => ({ ...d }));
    for (const d of kept) d.inFile = true;
    /* The file's order is now the order just written, so a second Save before
       the next load keeps the rows this one placed where it placed them. */
    if (meta) {
      meta.order = budgetFileRows({ rows: draft, groups: S.settings.groups, ...budgetFileShape(meta) })
        .map(r => r.category || null);
    }
    /* Clean is a fact about the draft that was SAVED. If the pill moved while
       the write was in flight, the draft on the page is another period's, and
       anything typed into it since is not saved by this: leave its dirty state
       and its Save button as they are. */
    if (S.period === period) {
      budDirty = false;
      $('#budSave').disabled = true;
    }
    toast(i18n.t('bud.saved', { period }));
  }

  /* The frontmatter a new period file is born with when the draft was copied
     from an earlier period's (budget-file.js carriedFrontmatter); '' — the
     serializer's own default — for any other new file. Only while the copy is
     still the draft's (budCopiedFrom is dropped with it). */
  function carriedRawFor(period) {
    if (!budCopiedFrom || budCopiedFrom.period !== period) return '';
    const from = (S.budgetMeta || {})[budCopiedFrom.key];
    return from && from.raw ? carriedFrontmatter(from.raw) : '';
  }

  /* The parts of a period file's shape load.js recorded beside its rows. */
  function budgetFileShape(meta) {
    return { order: (meta && meta.order) || null, unnamed: (meta && meta.unnamed) || [], extraCols: (meta && meta.extraCols) || null };
  }

  /* The Subcategories dialog for one category (ADR-0010). The dialog saves each
     add and remove to the category's note as it happens (saveSubcategories),
     so nothing here waits for the page's Save and nothing is left unsaved when
     it closes. It touches no transaction: removing a name only stops it being
     offered. `inUse` is every name the category's transactions carry, so the
     dialog can say which of them are not on the list. */
  async function openSubcategories(name) {
    const cat = S.categories.find(c => c.name === name);
    if (!cat) return;
    await askSubcategories(app, {
      category: name,
      names: [...(cat.subcategories || [])],
      inUse: ctx.subcategoriesInUse(name),
      save: names => ctx.saveSubcategories(name, names),
    });
  }

  /* Flip a category's assume-spent flag and persist it to its own note.

     Writes the CATEGORY file, not the period file, because the answer belongs
     to the category — "previous month overspending" is never funded by a
     transaction in any period, not just this one. Mirrors promptCreateCategory:
     the file is written and S.categories is updated in place rather than
     triggering a full reload, so an unsaved budget draft on this page survives
     the toggle. */
  async function toggleAssumeSpent(name, on) {
    const cat = S.categories.find(c => c.name === name);
    if (!cat) return toast(i18n.t('bud.assumed.missing', { category: name }), true);
    if (!cat.rel) return toast(i18n.t('bud.assumed.noFile', { category: name }), true);
    /* `cat` is this load's; the read below is an await, so the patch is bound
       to the load (io.js opWriter) and cannot land in another book's file of
       the same name. */
    const op = opWriterOf(ctx);
    const text = await readFile(cat.rel);
    if (text == null) return toast(i18n.t('bud.assumed.noFile', { category: name }), true);
    const { raw, body } = parseFrontmatter(text);
    // null removes the key outright rather than writing `assume_spent: false` —
    // absent is this flag's own default, so turning it off should leave the file
    // as it would have been had it never been turned on.
    /* A failed write is said, not swallowed (2026-10-14 audit, L8-07). The
       button's onclick drops the promise, so a rejection here was an unhandled
       rejection and no toast: the toggle looked pressed or not by luck, and the
       reader had no way to know the category file never changed. The in-memory
       flag is only flipped after the write lands, so a failure leaves the page
       showing what the file says. */
    try {
      await op.patchFile(cat.rel, raw, body, { assume_spent: on ? 'true' : null });
    } catch (e) {
      return toast(i18n.t('bud.err.toggle', { category: name, error: e.message || e }), true);
    }
    cat.assumeSpent = on;
    renderBudgets();
    toast(i18n.t(on ? 'bud.assumed.on' : 'bud.assumed.off', { category: name }));
  }

  /* Flip a category's fixed/committed-bill flag and persist it to its own
     note. This is the ONLY UI for the flag anywhere in the app — load.js's
     `fixed` comment explains why it has to be its own flag rather than a
     guess from `type` (rent is an ordinary expense and is most households'
     biggest fixed cost; deriving from type undercounted a real vault's
     committed spend by more than half). Before this toggle existed the flag
     could only be set by hand-editing YAML, which is also why the Score
     page's empty state used to say exactly that.

     Mirrors toggleAssumeSpent above line for line: same file (the category's
     own, not the period file — the answer belongs to the category, not to
     any one month), same in-place S.categories update so an unsaved budget
     draft survives, same null-removes-the-key trick so turning it off leaves
     the file as if it had never been on. */
  async function toggleFixed(name, on) {
    const cat = S.categories.find(c => c.name === name);
    if (!cat) return toast(i18n.t('bud.fixed.missing', { category: name }), true);
    if (!cat.rel) return toast(i18n.t('bud.fixed.noFile', { category: name }), true);
    /* `cat` is this load's; the read below is an await, so the patch is bound
       to the load (io.js opWriter) and cannot land in another book's file of
       the same name. */
    const op = opWriterOf(ctx);
    const text = await readFile(cat.rel);
    if (text == null) return toast(i18n.t('bud.fixed.noFile', { category: name }), true);
    const { raw, body } = parseFrontmatter(text);
    try {
      await op.patchFile(cat.rel, raw, body, { fixed: on ? 'true' : null });
    } catch (e) {
      // See toggleAssumeSpent: the page keeps showing what the file says.
      return toast(i18n.t('bud.err.toggle', { category: name, error: e.message || e }), true);
    }
    cat.fixed = on;
    renderBudgets();
    toast(i18n.t(on ? 'bud.fixed.on' : 'bud.fixed.off', { category: name }));
  }

  /* Write the overspend of an earlier period into this row's amount.

     The figure is that period's DEFICIT — what actually went out, less what
     actually came in — so it is the size of the hole the bank account is in,
     not the sum of the lines that broke their own budget (under-spends
     elsewhere are real money and do offset it). See periodDeficit in period.js
     for why it deliberately excludes assume-spent rows.

     How far back to look is `overspend_lag` in Settings.md, because a credit
     card settles in arrears: the hole being funded in August is often June's.
     Confirms first — this overwrites a figure that may have been typed by hand,
     and the number is worth reading before it lands. */
  async function pullPreviousOverspend(d) {
    const lag = S.settings.overspend_lag || 1;
    const src = shiftPeriod(S.period, -lag);
    const deficit = periodDeficit(src);
    const label = `${periodMonthName(src)} · ${periodTitle(src)}`;
    if (!(deficit > 0)) {
      return toast(i18n.t('bud.pull.none', { period: label, amount: money(-deficit) }), true);
    }
    const rounded = Math.round(deficit * 100) / 100;
    const op = opWriterOf(ctx);
    const ok = await confirmModal(app, {
      title: i18n.t('bud.pull.confirmTitle'),
      message: i18n.t('bud.pull.confirmBody', {
        amount: money(rounded), period: label, category: d.category, current: money(d.amount || 0),
      }),
      confirmText: i18n.t('bud.pull.confirmOk'),
      cancelText: i18n.t('bud.pull.confirmCancel'),
    });
    if (!ok || afterDialog(op)) return;
    d.amount = rounded;
    // Same reason resliceFrom clears it: the "could not parse, write back
    // verbatim" flag belongs to the figure it was read with, and this is a
    // number we just computed.
    d.amountRaw = null;
    d.inFile = true;
    budDirty = true;
    $('#budSave').disabled = false;
    renderBudgets();
    toast(i18n.t('bud.pull.done', { amount: money(rounded), period: label }));
  }

  function copyPreviousBudget() {
    const prevKey = previousBudgetKey();
    const prev = prevKey ? S.budgets[prevKey] : null;
    if (!prev || !prev.length) return toast(i18n.t('bud.copy.none'), true);
    const draft = budgetDraft();
    let copied = 0;
    for (const r of prev) {
      const d = draft.find(x => x.category === r.category);
      if (d) {
        // Fill categories the user hasn't budgeted this period; never
        // overwrite an amount already set here.
        if (!d.inFile && !d.amount && !(d.notes && d.notes.trim())) {
          d.amount = r.amount; d.amountRaw = r.amountRaw ?? null; d.notes = r.notes; d.inFile = true; copied++;
          // The same figure, so the same spelling of it (L3-17, budget-file.js amountCell).
          if (r.amountText != null) d.amountText = r.amountText;
        }
      } else { draft.push({ ...fromAnotherPeriod(r), inFile: true }); copied++; }
    }
    if (copied) {
      budDirty = true; $('#budSave').disabled = false;
      budCopiedFrom = { period: S.period, key: prevKey };
    }
    renderBudgets();
    /* The period is named when it is not the one just before this (BUD-3): a
       toast that says "the previous period" over a budget from three months
       back would be the one place the reader could not tell. */
    toast(!copied ? i18n.t('bud.copy.nothing')
      : prevKey === shiftPeriod(S.period, -1) ? i18n.t('bud.copy.done', { count: copied })
        : i18n.t('bud.copy.doneFrom', { count: copied, period: `${periodMonthName(prevKey)} · ${periodTitle(prevKey)}` }));
  }

  async function addNewCategory() {
    const cat = await promptCreateCategory();
    if (!cat) return;
    budgetDraft().push({ category: cat.name, type: cat.type, amount: 0, notes: '', inFile: false });
    renderBudgets();
  }

  wirePhoneOrder(ctx, placeBudget);

  // ISSUE 92: freshPeriodNote and typeGroupLabel used to be provided here too,
  // on the same "worth pinning directly" reasoning as strandedPeriodDays below
  // — but no test ever called ctx.freshPeriodNote() or ctx.typeGroupLabel();
  // every guard on them (e.g. tests/budget-stale-type-guard.test.cjs) goes
  // through renderBudgets' DOM instead, which is the only caller either ever
  // had. Dropped rather than left as an unread key promising a test that was
  // never written; both functions are unchanged and still used internally.
  ctx.provide({ renderBudgets, renderPaceCharts, saveBudget, copyPreviousBudget, addNewCategory, invalidateBudgetDraft, budgetDirty,
    otherShapeBudgets, carryStructure,
    // Exposed the same way otherShapeBudgets and carryStructure already are —
    // a pure-ish helper (periodRange aside) worth pinning directly in a bare
    // node test rather than only reachable through the reslice modal's DOM.
    strandedPeriodDays,
    // ISSUE 96: the strip's own gap, so scripts/reconcile-page.cjs can check
    // the printed note fragments against the seam budgetTotalsStrip() itself
    // reads, rather than there being nothing correct to compare them to.
    budgetSpendGap });
};

/* Hung off the module the way dashboard.js hangs sharePercents off its own —
   a pure rule this view OWNS, reachable by the one other view that has to
   state it identically (views/dashboard.js requires it straight from here) and
   by a guard test, without either of them going through ctx. ctx would have
   forced a registration order on two views that are otherwise independent, and
   a test mounting one without the other would then fail on the wiring rather
   than on its subject. */
module.exports.assumedActual = assumedActual;
module.exports.incomeRemainingText = incomeRemainingText;
module.exports.remainingText = remainingText;
module.exports.typeGroupLabel = typeGroupLabel;
