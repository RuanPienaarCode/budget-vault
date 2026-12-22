'use strict';
/* Transactions — filterable table with inline category / exclude / note
   editing, saved back to Transactions/<account>/<month>.md files. */

const { opWriterOf } = require('../io');
const { el, icoEl, tableCells, caveatChip, refocus } = require('../dom');
const { normalizeAmount } = require('../amount');
const { patchFrontmatter, yamlStr, parseMdTableWithSeparator } = require('../markdown');
const { SCHEMAS, headerLines, rowLine, headerLinesWithExtras, rowLineWithExtras, withByHeaderColumns } = require('../table-schema');
const { csvCell } = require('../csv');
const { askFields, askSplit, confirmModal } = require('../modal');
const { transactionsCsv, categoriesCsv, transactionsMarkdown, categoriesMarkdown, exportPaths, appendTransactionsLog, withBom, onDiskPath } = require('../exporter');
const { ISO_DATE, todayIso, nowLocalMinute } = require('../dates');
const { symbolOf, formatSigned } = require('../currency');
const { localeFor } = require('../locale');
const { applySplit, splitRole, splitShortfall, SPLIT_PARENT, isSplitPart, splitPartsOf, splitPartsAmbiguous, amountCents, wholeSplits } = require('../tx-role');
const { canCopyRow, copyDraft } = require('../tx-copy');
const { pickedCreate, typedValues, createdValue, draftAfterCreate } = require('../add-create');
const { prepareRules, matchRule } = require('../rules');
const { NO_SUBCATEGORY, setRowCategory, subcategoryOf, matchesSubcategory, inUseByCategory, offeredNames, bookUsesSubcategories } = require('../subcategories');
const { unreadableAmount, unsavedCount } = require('../tx-ledger');
/* The plugin's one test for "is this a phone": the 600px width the card layout
   is gated on, or Obsidian's .is-phone body class for a phone on its side. */
const { phoneLayout } = require('../chart');
const createTxPhone = require('./tx-phone');
const { askReturnedDebit, returnedChip, returnedChips } = require('./returned-ask');
/* Namespace import: this file binds `t` as a local (`const t = $('#txTable')`). */
const i18n = require('../i18n');

/* A category colour that may be written into a style attribute (see catDots). */
const DOT_HEX = /^#[0-9a-fA-F]{3,8}$/;

module.exports = function registerTransactions(ctx) {
  // lazyCatSelect (not catSelect): builds its full <option> list only on first
  // focus, so rendering up to 800 rows doesn't create ~20-30k option nodes up
  // front — the main source of jank on the phone at 5,700 transactions.
  const { S, $, app, plugin, root, money, toast, readFile, writeFile, writeVaultFile, periodTitle, periodMonthName, txInPeriod, deferredCatSelect, lazyCatSelect, learnRules, governingRule, correctRule, txSegment, txFileRel, deferredSubSelect, subcategoryNamesFor } = ctx;

  /* A row's own currency symbol, resolved from the account whose folder it
     lives in. Every figure this view prints or exports goes through one of
     these two, never through bare money(): a €900 charge rendered "R -900,00"
     is not a missing label, it is an assertion that 900 rand left an account
     it never left. */
  const rowSymbol = r => {
    /* Late-bound off ctx, and guarded. accountForLabel is provided by
       period.js, which registers separately — the same registration-order
       trap views/savings.js's own header describes for saveAccount. Falling
       back to the household symbol is exactly what symbolOf(null, …) does
       anyway, so an unresolvable label is a single-currency vault's normal
       answer rather than a throw. */
    const a = typeof ctx.accountForLabel === 'function' ? ctx.accountForLabel(r && r.label) : null;
    return symbolOf(a, (S.settings || {}).currency);
  };
  /* money() for a household-currency row — which is every row in nearly every
     vault — and the per-symbol formatter only where the row is actually in
     another currency. That ordering is not just an optimisation: it keeps the
     common path on the one formatter the rest of the app uses, so separators
     and rounding cannot drift between this table and the page around it. */
  const rowMoney = (v, r) => {
    const sym = r ? rowSymbol(r) : '';
    if (!sym || sym === (S.settings || {}).currency || typeof ctx.moneyIn !== 'function') return money(v);
    return ctx.moneyIn(sym, v);
  };
  /* The symbol rowMoney() actually PRINTS for this row, by the same test: the
     account's own symbol or code when it differs from the household's, the
     household's otherwise. The statement stylesheet shrinks the first letter of
     an amount cell to make the currency symbol small and muted, which is only
     right when that first letter IS the whole symbol — so the cell carries
     .st-cur1 (appended after `num`, never before it: the figures harness reads
     the cell by its first class) exactly when this is one code point, the rule
     controller.js's applyCurrencyClass() uses for the household. "USD 12,00" or
     "Rp 5" gets no class and keeps one even figure. */
  const rowPrintedSymbol = r => {
    const sym = r ? rowSymbol(r) : '';
    return !sym || sym === (S.settings || {}).currency || typeof ctx.moneyIn !== 'function'
      ? String((S.settings || {}).currency || '').trim()
      : String(sym).trim();
  };
  const rowSymbolIsOneChar = r => Array.from(rowPrintedSymbol(r)).length === 1;

  /* A row amount is a FLOW, and prints in the one form this app gives a signed
     flow: "−R 50,00" / "+R 410,00", the sign BEFORE the symbol, a true minus
     (U+2212) rather than a hyphen (2026-10-20 audit, D2-04, D1-12, MT-02).

     The column used to mix two forms. Income read "+R 410,00", the plus drawn
     by a CSS ::before; spending read "R -50,00" — money()'s BALANCE form, the
     hyphen after the symbol — while the Dashboard and the Accounts page print
     the same kind of figure as "−R 3 922". currency.js's header states the
     rule: a balance prints "R -500", a signed flow prints through
     formatSigned. A transaction is money that moved, not a balance. The plus
     was also generated content, so it was in no textContent: a copied column,
     a test and most screen readers read income and spending as "R 410,00"
     and "R -50,00".

     formatSigned writes the minus and never a plus. The plus is added by the
     SAME rounding rule, not a second one: a positive amount carries a plus
     exactly when its negation would carry formatSigned's minus — so a figure
     that rounds to nothing ("R 0,00") carries neither, which is the line
     formatSigned draws ("a minus must not outlive the rounding that erased
     the number it belonged to") applied to both signs.

     The symbol is the one rowMoney() prints for this row (the account's own
     when it differs from the household's, the household's otherwise), so a
     euro row reads "−€ 900,00", never rand. formatSigned prints its digits
     through currency.js formatAmount, the one formatter controller.js's
     money() calls too, so the separators cannot drift from the money() the rest of the page uses.

     Display only. The Amount the file holds is never touched by any of this:
     serializeTxFile writes the number (or its raw text) as it was read. */
  const rowFlowSymbol = r => {
    const sym = r ? rowSymbol(r) : '';
    const household = (S.settings || {}).currency;
    return !sym || sym === household || typeof ctx.moneyIn !== 'function' ? household : sym;
  };
  function rowFlow(v, r) {
    const n = Number.isFinite(Number(v)) ? Number(v) : 0;
    /* ctx.locale is controller.js's localeFor(S.settings.country), resolved
       per call; the same expression stands in where a ctx was built without
       it, so the separators are the country's either way. */
    const loc = typeof ctx.locale === 'function' ? ctx.locale() : localeFor((S.settings || {}).country);
    const sym = rowFlowSymbol(r);
    const text = formatSigned(sym, n, 2, loc);
    return n > 0 && formatSigned(sym, -n, 2, loc) !== text ? `+${text}` : text;
  }

  /* Is this row's Amount a cell the loader could not read AT ALL — as opposed
     to one merely written in a non-canonical format ("1 234,56", "R1,234.56")
     that normalizeAmount reads correctly and the loader keeps in amountRaw for
     a lossless write-back? `amountRaw != null` alone answers the wrong
     question and would call a correct amount unreadable; only when
     normalizeAmount ALSO fails has the table schema's parse forced `amount`
     to a fabricated 0 (amount.js: a fallback "must not be a plausible wrong
     number"). The same line figures.js balanceReadable draws for an account. */
  const amountUnreadable = unreadableAmount;   // src/tx-ledger.js: the page and the phone day header ask one question

  /* The pieces of an Amount, read ONCE for both layouts: the table cell below
     and the phone ledger's row and sheet (views/tx-phone.js) draw the same
     facts — unreadable, sign, figure, credit, a one-character symbol — so the
     two cannot come to print one row two ways. */
  function amountParts(item) {
    if (amountUnreadable(item)) return { unreadable: true, raw: item.amountRaw };
    /* The sign is the cell's own TEXT, ahead of the figure, and the figure
       starts with the currency symbol (see amountCell). A figure that rounds to
       nothing has no sign at all. */
    const text = rowFlow(item.amount, item);
    const sign = text.charAt(0) === '+' || text.charAt(0) === '−' ? text.charAt(0) : '';
    return { unreadable: false, sign, figure: text.slice(sign.length), credit: item.amount > 0, oneChar: rowSymbolIsOneChar(item) };
  }

  /* The Amount cell. An unreadable one prints the text that is in the file with
     a chip that says so, instead of "R 0,00" (2026-10-14 audit, L8-02): the
     row used to look like a free transaction and nothing on this page, the
     Dashboard or an export said a cell had not been read. The Accounts page
     does this for a balance (acct.balance.unreadable). The cell cannot be
     fixed here — the amount is the one column this table never edits — so the
     chip names the file that can. `num` stays the first class: the figures
     harness addresses the cell as td.num[4] (and a readable amount's figure as
     td.num[4]/span.tx-amt, its sign being the cell's own text before it). */
  function amountCell(item) {
    /* The ITEM, not item._row: the item is the row as filteredRows() hands it
       out, the same values plus the account `label` it was read from, and
       rowSymbol() resolves the row's currency from that label. The raw row
       carries no label, so this cell used to resolve every row to the
       household's symbol — a €900 hotel bill on a euro account printed as
       "R -900,00", the very assertion rowSymbol's own header says this page
       must never make (found beside 2026-10-20 audit D2-04). The amount is
       never edited on this page, so the item's copy of it is the row's. */
    const r = item;
    const p = amountParts(r);
    if (p.unreadable) {
      return el('td', { class: 'num text-warning' }, r.amountRaw, ' ',
        caveatChip(i18n.t('tx.amount.unreadable'),
          i18n.t('tx.amount.unreadableWhy', { raw: r.amountRaw, file: txFileRel(item._file.label, item._file.month) })));
    }
    /* The sign is the cell's own TEXT, ahead of the figure, and the figure is
       a span that starts with the currency symbol. The statement sheet mutes
       the symbol with ::first-letter (src/statement/transactions.css), which
       takes the FIRST letter of the box it is set on; set on the whole cell it
       would now shrink the sign. It is set on .tx-amt instead, whose first
       letter is the symbol whatever the sign. The cell reads "−R 50,00" as one
       string to anything that reads text. A figure that rounds to nothing has
       no sign at all. */
    return el('td', { class: `num${r.amount > 0 ? ' text-success' : ''}${rowSymbolIsOneChar(r) ? ' st-cur1' : ''}` },
      p.sign ? [p.sign] : [],
      el('span', { class: 'tx-amt' }, p.figure));
  }

  /* The sentence that says why an Amount shows the file's own text, as the
     table's chip does — for the phone sheet, which has the room to show it. */
  function unreadableWhy(item) {
    return caveatChip(i18n.t('tx.amount.unreadable'),
      i18n.t('tx.amount.unreadableWhy', { raw: item.amountRaw, file: txFileRel(item._file.label, item._file.month) }));
  }

  /* Category changes made here teach the auto-categoriser too (not just the
     import review): desc → category, flushed to the rules CSV on save. A Map
     so re-picking the same transaction keeps only the final choice. */
  const pendingLearns = new Map();
  /* The subcategory half (ADR-0010 section 5): description -> { cat, sub },
     written when a subcategory is picked on an ordinary row, dropped when it is
     picked back to none or the row's category changes (the label belonged to
     the old one). Kept apart from pendingLearns because the two are different
     promises: pendingLearns is "this row ARRIVED uncategorised and was given a
     category", and a subcategory is worth teaching on a row that arrived with
     one too — a rule filed it Car, the reader says Car and Services. A Map for
     the same reason: re-picking keeps only the final choice. */
  const pendingSubs = new Map();

  /* How many of the vault's transactions a rule DECIDES: the rows whose
     description that rule would win if they were imported today. The number
     the rule-fix dialog states, because without it the dialog cannot tell a
     one-off exception from a merchant filed wrong (2026-10-07 audit,
     MT-RULEFIX-REACH: on the vault audited, one tap on one row repointed a
     rule deciding hundreds of transactions, nearly all of them stored under
     its old category).

     Counted with the REAL matcher (rules.js) over the whole rule set, so a
     longer rule that wins some of these descriptions takes them out of the
     count — the same winner an import would pick, not a second tie-break.
     The stored category does not enter into it: a row filed elsewhere by hand
     is still one the rule decides at the next import.

     A split PART is not counted (tx-role.js). It is the reader's own slice of
     a bank line, categorised in the split dialog, and no rule ever filed it;
     its parent — the line the bank printed — is counted once, like any other.
     Excluded rows are counted: excluded means "out of the budget totals", and
     the rule still decided their category.

     Each description is matched once, and only after the rule's own pattern
     has been seen to hit it: descriptions repeat, and the full rule set is
     several hundred patterns on a real vault. Published so a test can drive
     the real count (tests/transactions-rule-reach.test.cjs). */
  function ruleReach(rule) {
    const key = String((rule && rule.pattern) ?? '').trim().toLowerCase();
    if (!key) return 0;
    const alone = prepareRules([rule]);
    const all = prepareRules(S.rules);
    const decided = new Map();   // description -> does this rule win it
    let n = 0;
    for (const f of Object.values(S.txFiles)) {
      for (const r of f.rows) {
        if (isSplitPart(r)) continue;
        let wins = decided.get(r.desc);
        if (wins === undefined) {
          wins = !!matchRule(r.desc, alone) && (matchRule(r.desc, all) || {}).p === key;
          decided.set(r.desc, wins);
        }
        if (wins) n++;
      }
    }
    return n;
  }

  /* Worded through tx.ruleFix.* (2026-10-14 audit, L8-09): this dialog was
     plain English in a translated view while the lang tables could not take a
     new key from this file. The reach sentence is a plural on the number of
     transactions the rule decides, with the none case its own key
     (tx.ruleFix.reachNone) so no language's zero rule has to carry it. The
     message points at the "Just this row" button by name, so tx.ruleFix.keep
     and the name inside tx.ruleFix.msg are one phrase per language. */
  /* The correction path learnRules deliberately has none of ("an established
     rule is never silently overwritten" — categories.js). A recategorisation
     here that disagrees with the rule CURRENTLY governing the description is
     ASKED about, never applied silently: the governing rule is what will keep
     producing the same wrong category on every future import until someone
     fixes it, and until now there was no way to even find it short of
     opening Data/Categorisation Rules.csv by hand, which the app never
     mentions. Declining leaves the rule exactly as it was — this row's own
     category is unaffected either way, since the caller has already set
     r.cat by the time this runs; the only thing on offer here is whether the
     RULE follows it too.

     The dialog says how far the rule reaches, and the SAFE answer is the
     default (2026-10-07 audit, MT-RULEFIX-REACH). It used to ask "Also
     change that rule to B, so it gets this right next time too?" over
     [Cancel] [Update rule] — no reach, and a cancel button that read as
     "undo my edit". A one-off exception and a merchant filed wrong looked
     identical, and the button on offer was the one that refiles every future
     import.

     "Just this row" is confirmModal's cancel side, deliberately: Escape,
     tapping outside and closing the dialog all resolve there, so every way of
     NOT answering keeps the rule. It is also drawn as the call to action
     (`primary: 'cancel'`), with "Update the rule" plain beside it: the
     dialog's own default look used to dress the confirm side as a warning and
     leave the safe answer unstyled, so the one button that stood out was the
     one that refiles every future import.

     A split PART never reaches this (see the category control in
     renderTransactions): it is the reader's slice of a bank line, filed in
     the split dialog, and its merchant's rule was never what filed it.

     No Undo on the success toast: the app's toast is text only. It names the
     category the rule had instead, which is the way back — recategorise a row
     to it and accept the same offer. */
  async function offerRuleCorrection(desc, newCat) {
    const rule = governingRule(desc);
    if (!rule || rule.category === newCat) return;
    const old = rule.category;
    const n = ruleReach(rule);
    const reach = n === 0 ? i18n.t('tx.ruleFix.reachNone') : i18n.t('tx.ruleFix.reach', { count: n });
    const op = opWriterOf(ctx);   // `rule` is this load's object — see afterDialog
    const go = await confirmModal(app, {
      title: i18n.t('tx.ruleFix.title'),
      message: i18n.t('tx.ruleFix.msg', { pattern: rule.pattern, old, reach, cat: newCat }),
      cancelText: i18n.t('tx.ruleFix.keep'),
      confirmText: i18n.t('tx.ruleFix.confirm'),
      primary: 'cancel',
    });
    if (!go || afterDialog(op)) return;
    if (await correctRule(rule, newCat, op)) toast(i18n.t('tx.ruleFix.done', { pattern: rule.pattern, cat: newCat, old }));
  }

  /* Not ctx.dirtyFlag: dirtiness here is per transaction FILE (f.dirty), and
     the matching predicate lives in controller.js alongside the import one.
     Only the button half is registered — and this is the registration that was
     missing when the reload list was written out by hand, which left Save lit
     after a reload had already discarded the edits it was offering to save. */
  const clearSaveButton = ctx.registerSaveButton('#txSave');

  /* ------------------------ unsaved edits, counted ---------------------------
     Dirtiness here is per FILE (f.dirty), which is what Save writes and all the
     page ever needed. The phone ledger also shows WHICH rows are waiting (a
     3px edge on each) and how many (a badge on the dock's Save), so the rows
     edited since the last save are remembered by object. A Set, not a flag on
     the row: a row object is also what the serializer writes, and nothing about
     "edited this session" belongs in a month file's model.

     Counted by src/tx-ledger.js unsavedCount, which only believes a row that is
     still on a file that is still dirty — so a save, a reload (new row objects)
     and a delete all take their rows out of the count without anyone having to
     remember to. The page clears a file's entries when it writes that file.

     The count is published as `data-unsaved` on the page's own Save, for the
     dock to read (controller.js syncDock), and only while the phone layout is
     on: no other page, and no desktop, ever has the attribute. */
  const editedRows = new Set();
  const removedByFile = new Map();
  function syncUnsaved() {
    const save = $('#txSave');
    if (!save || typeof save.setAttribute !== 'function') return;
    const n = phoneLayout() ? unsavedCount(Object.values(S.txFiles || {}), editedRows, removedByFile) : 0;
    if (n) { if (save.getAttribute('data-unsaved') !== String(n)) save.setAttribute('data-unsaved', String(n)); }
    else if (save.hasAttribute('data-unsaved')) save.removeAttribute('data-unsaved');
  }
  /* The one door for "this row changed and Save has something to do". */
  function touch(item) {
    editedRows.add(item._row);
    item._file.dirty = true;
    $('#txSave').disabled = false;
    syncUnsaved();
  }
  /* Rows taken out of a file (delete, un-split), for the same count. */
  function noteRemoved(f, n) {
    removedByFile.set(f, (removedByFile.get(f) || 0) + n);
    syncUnsaved();
  }

  /* ------------------------------ phone layout -------------------------------
     On a phone the table is not drawn at all: the day ledger (views/tx-phone.js)
     is, in #txLedger beside it. "A phone" is phoneLayout() (chart.js) — the same
     two tests the stacked-card CSS is gated on (`@media (max-width: 600px)`,
     and `body.is-phone` for a phone on its side) — read at render time, and
     again when the 600px line is crossed. The result is kept as the `tx-phone`
     class on the plugin root, which every phone rule for this page hangs from,
     so the stylesheet and this file cannot disagree about which layout is up:
     there is no window in which the CSS shows an empty ledger because it
     answered the media query a frame before the render did. */
  let ledgerOn = false;
  function syncPhone() {
    ledgerOn = phoneLayout();
    if (root && root.classList) root.classList.toggle('tx-phone', ledgerOn);
    return ledgerOn;
  }
  /* Where the rows are, for the focus restore after a rebuild (dom.js refocus).
     The ledger's rows are one button each (`row:i`); the table's Split, Copy,
     Delete and Excluded controls (`split:i`, `copy:i`, `del:i`, `excl:i`) and the
     returned debit order question (`ret:i`) have no row of their own to land on there, and the row at the same position is the
     answer they were all after. */
  const listRoot = () => (ledgerOn ? $('#txLedger') : $('#txTable'));
  const focusKey = k => (ledgerOn && typeof k === 'string' ? k.replace(/^(?:split|copy|del|excl|ret):/, 'row:') : k);
  const refocusList = keys => refocus(listRoot(), [].concat(keys).map(focusKey));

  /* Is an import, or its Undo, writing this month's file right now? Late bound:
     import.js registers after this view, and a test may mount this one alone. */
  const beingImported = key => typeof ctx.importWriting === 'function' && ctx.importWriting(key);

  /* After any dialog that was opened over this load's rows: true (and said)
     when the state was replaced while it was open — another book opened, or
     the vault re-read — so the caller stops before touching objects nothing
     on screen holds any more (io.js opWriter, ADR-0007 "A confirmation dialog
     takes a load stamp"). Re-renders, so the page shows the state that won. */
  function afterDialog(op) {
    const gone = op.replaced();
    if (!gone) return false;
    renderTransactions();
    toast(gone, true);
    return true;
  }

  /* Windowing state. `renderToken` changes whenever the FILTERS change, which
     is what resets the window — a plain re-render (a category edit, a reload)
     must not throw the reader back to the first page. */
  /* The Transactions category filter's value for "names no category file
     answers to" - beside shell.js's '__none__' for "no name at all". */
  const MISSING = '__missing__';
  const PAGE = 100;
  let shown = PAGE, shownFor = null;

  /* IN-BUDGET ROWS ONLY - set by a Dashboard drill-through, never by hand
     (2026-09-29 audit, Ruan's decision). The Dashboard's category figures are
     taken under the BUDGET lens, which holds out the rows of a `budget: false`
     account, so a drill-through from one of them narrows the list to the same
     accounts and the rows add up to the figure that was clicked.

     It is bound to the CATEGORY VALUE the drill-through selected, not kept as
     a free flag: the moment the category select holds anything else the state
     is dropped (filteredRows), so choosing another category by hand - or
     coming back to this one by hand - is the page exactly as it always was,
     and nothing else has to remember to clear it. The note's "show them"
     link drops it too. The page's own category filter is untouched otherwise.

     The same scope also holds back rows DATED AFTER TODAY. A running period's
     Dashboard figures close at today (period.js periodSummary: the rest of the
     window comes back as `scheduled`, not counted), so a category clicked on
     the 10th read R500 while its list, showing the whole period, added up to
     R500 plus whatever was already dated the 20th. The cut-off is the
     Dashboard's own - todayIso(), which periodSummary defaults to - not a
     second clock. A finished period has no such row and a future period has
     nothing counted at all, so the same rule is right for both. */
  let inBudgetFor = null;
  function setTxInBudgetOnly(cat) { inBudgetFor = cat || null; }

  /* The rows the current filters select — ALL of them, before the table's page
     window is applied.

     Extracted from renderTransactions so export cannot accidentally inherit
     that window. The table shows `shown` rows at a time (100, then more on
     request); an export built from what the table happens to have rendered
     would silently write 100 of 5,700 rows and look completely successful
     doing it. One source of truth for "which rows are we talking about", used
     by both.

     Also returns how to DESCRIBE the selection, because the export names its
     file after the range and lists the filters in the document — and deriving
     that separately is how a file ends up labelled with a range it doesn't
     contain. */
  function filteredRows() {
    let list;
    const whole = $('#txWholeHistory').checked;
    if (whole) {
      list = [];
      for (const f of Object.values(S.txFiles)) for (const r of f.rows) list.push({ ...r, label: f.label, _file: f, _row: r });
    } else {
      list = txInPeriod(S.period);
    }
    /* ONE comparator for both branches, applied here rather than inside each
       one. This used to be `b.date.localeCompare(a.date)` on the whole-history
       list (date only, ties left in file order by Array.sort's stability) and
       a separate `.reverse()` on the period list — and txInRange (src/period.js)
       sorts that list `date || desc` ASCENDING first, so reversing it flipped
       the date order AND every same-date tie. Toggling "whole history" then
       inverted same-day blocks, which matters most for a split: a parent and
       its parts share both a date and (until edited) a description, so the
       parent-then-parts reading order survived txInRange's stable sort intact
       and was then undone by `.reverse()` alone. A single stable sort by date
       here, run on whichever list was built, never touches a tie either
       branch already agreed on. */
    list.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
    const acc = $('#txAccount').value, cat = $('#txCategory').value, q = $('#txSearch').value.trim().toLowerCase();
    /* ADR-0010. Empty unless the reader chose one: the select is hidden, and has
       no options, in a book that uses no subcategory. */
    const subEl = $('#txSubcategory');
    const sub = (subEl && subEl.value) || '';
    /* Self-healing, see inBudgetFor above. */
    if (inBudgetFor !== null && cat !== inBudgetFor) inBudgetFor = null;
    /* Everything the BUDGET lens holds out of the wedge, one reason each
       (ledger.js vetoes): an account opted out with `budget: false`, an account
       in another currency (the donut adds home-currency rand only), and money
       paid OUT of an earmarked fund - the hero shows that as funded from
       savings, not as spending (2026-09-29 audit: a pram paid from the
       emergency fund put R1 500 into a R2 400 Groceries list). And a savings
       debit order that came straight back, with its return: when the two fall
       either side of payday, the one in view would throw the list out by the
       whole contribution. The set is the ledger's own (ledgerEnv). */
    const scoped = inBudgetFor !== null;
    const labelsOf = fn => (scoped && typeof ctx[fn] === 'function' ? ctx[fn]() : null);
    const outside = labelsOf('nonBudgetLabels');
    const foreign = labelsOf('foreignLabels');
    const earmarked = labelsOf('earmarkedLabels');
    const returned = scoped && typeof ctx.ledgerEnv === 'function' ? ctx.ledgerEnv().returnedRows : null;
    /* "Missing categories": a name on the row that no category file answers to
       (the Dashboard tile of the same name, ledger.js's `known`). */
    const known = cat === MISSING ? new Set((S.categories || []).map(c => c.name)) : null;
    const today = inBudgetFor !== null ? todayIso() : null;
    let hiddenOutside = 0, hiddenFuture = 0, hiddenForeign = 0, hiddenFund = 0, hiddenReturned = 0;
    const rows = list.filter(t => {
      if (acc && t.label !== acc) return false;
      if (cat) {
        if (cat === '__none__') { if (t.cat) return false; }
        else if (cat === MISSING) { if (!t.cat || known.has(t.cat)) return false; }
        else if (t.cat !== cat) return false;
      }
      if (!matchesSubcategory(t, sub)) return false;
      /* The Note too: it is where a reader writes what the bank's description
         does not say. And the subcategory, which is what a reader typing "fuel"
         means to find (a row with no category has none to match: subcategoryOf). */
      if (q && ![t.desc, t.note, subcategoryOf(t)].some(v => String(v || '').toLowerCase().includes(q))) return false;
      /* Counted only among the rows every OTHER filter kept, so the note says
         how many rows this one alone took away. */
      if (outside && outside.has(t.label)) { hiddenOutside++; return false; }
      if (foreign && foreign.has(t.label)) { hiddenForeign++; return false; }
      if (earmarked && earmarked.has(t.label) && Number(t.amount) < 0) { hiddenFund++; return false; }
      if (returned && returned.has(t._row)) { hiddenReturned++; return false; }
      /* After the account test, so a row is counted under ONE reason: the note
         adds its two sentences up to the rows that went missing, never more. */
      if (today !== null && t.date > today) { hiddenFuture++; return false; }
      return true;
    });
    const filters = [];
    /* `names` — the same filters as short phrases for the export's FILE NAME
       (exporter.js exportPaths): a filtered export named by its range alone
       was silently replaced by the next unfiltered one (2026-10-07 audit,
       L4A-01). Each carries its kind, so an account and a category of one
       name never share a path, and the search is the folded text the filter
       actually matches with, so "Shell" and "shell" — one selection — are one
       file. The Dashboard's scope is one phrase: its two halves below are one
       drill-through, never applied apart. Literal English, never i18n. */
    const names = [];
    /* `labels` — the same filters again, in the reader's language, for the
       confirmation that names what a bulk action will touch. `filters` and
       `names` are literal English because they are written INTO a file (the
       export's "Filtered by" line, its file name); the delete dialog is read
       by a person, and printed "account: Cheque" and "the rows the Dashboard
       counts…" in English over an Afrikaans page (2026-10-14 audit, L8-09).
       Same entries, same order, so `filters.length` and `labels.length`
       always agree. */
    const labels = [];
    const catName = cat === '__none__' ? 'Uncategorised' : cat === MISSING ? 'Missing categories' : cat;
    const catLabel = cat === '__none__' ? i18n.t('tx.uncategorised') : cat === MISSING ? i18n.t('dash.stat.missing') : cat;
    if (acc) { filters.push(`account: ${acc}`); names.push(`account ${acc}`); labels.push(i18n.t('tx.filter.account', { name: acc })); }
    if (cat) { filters.push(`category: ${catName}`); names.push(`category ${catName}`); labels.push(i18n.t('tx.filter.category', { name: catLabel })); }
    if (sub) {
      const name = sub === NO_SUBCATEGORY ? 'none' : sub;
      filters.push(`subcategory: ${name}`); names.push(`subcategory ${name}`);
      labels.push(i18n.t('tx.filter.subcategory', { name: sub === NO_SUBCATEGORY ? i18n.t('tx.noSubcategory') : sub }));
    }
    if (q) {
      const typed = $('#txSearch').value.trim();
      filters.push(`search: "${typed}"`); names.push(`search ${q}`); labels.push(i18n.t('tx.filter.search', { text: typed }));
    }
    /* Named for the export and the bulk actions, which describe what is on
       screen: a file or a confirmation that omitted this would list a filter
       narrower than the one that was applied. */
    if (scoped) {
      filters.push('the rows the Dashboard counts: inside the budget, home currency, not paid from a savings fund, not a returned debit order');
      names.push('Dashboard rows'); labels.push(i18n.t('tx.filter.dashboard'));
    }
    if (today !== null) { filters.push('dated up to today only'); labels.push(i18n.t('tx.filter.today')); }
    return {
      rows,
      hiddenOutside,
      hiddenFuture,
      hiddenForeign,
      hiddenFund,
      hiddenReturned,
      token: `${acc}|${cat}|${q}|${whole}|${S.period}|${inBudgetFor !== null ? 'in' : 'all'}${sub ? `|${sub}` : ''}`,
      range: whole ? i18n.t('tx.wholeHistory') : `${periodMonthName(S.period)} ${periodTitle(S.period)}`,
      /* The same range for a FILE NAME: literal English like `names` above.
         The month name and the period's dates are English already
         (period.js); only the whole-history phrase follows the interface
         language, so an Afrikaans reader's export was "Transactions Hele
         geskiedenis.csv" and the same selection from a phone set to English
         was a second file beside it (2026-10-14 audit, L4a-07). */
      fileRange: whole ? 'Whole history' : `${periodMonthName(S.period)} ${periodTitle(S.period)}`,
      filters,
      labels,
      names,
    };
  }

  /* Rebuild these on CONTENT, not option count. Comparing counts meant a
     rename on another device (one label out, one in) left the select showing
     a name that no longer matches anything — the table then reads "0 rows"
     with no explanation and no way back short of reopening the view.
     The previous selection is re-applied, and falls back to "all" if the
     value it pointed at is gone.

     The skip-check has to look at the FIXED labels as well as the dynamic
     values, and that is not a refinement — it is the whole reason a language
     change used to leave this select behind. "All accounts" / "All categories"
     / "Uncategorised" are the only translated options here; the rest are
     account and category names, which a language switch does not touch. So
     comparing values alone made the guard hold on exactly the render that
     needed to run, and the filters kept the old language until something
     unrelated renamed a category. Every other page looked translated, which is
     what made it read as "some pages don't switch" rather than as a stale
     select.

     Published on ctx so a test can drive the REAL function — same reason
     accounts.js publishes accountReconcile. Nothing else on ctx calls it. */
  /* Every row of every loaded month, for the two questions that need the whole
     book rather than the period on screen: which names are in use, and whether
     the book uses subcategories at all. */
  function* allRows() {
    for (const f of Object.values(S.txFiles || {})) for (const r of f.rows) yield r;
  }

  /* The subcategory filter beside the category one (ADR-0010). Hidden, with no
     options at all, until the open book uses a subcategory. Offers all,
     "No subcategory", then names: the chosen category's own in the order its
     note lists them (then any a row carries beyond the list), or — with no
     category chosen — every name in the book, alphabetically, a name two
     categories share being one entry (it filters by the name). A choice that is
     no longer on offer falls back to all, as every filter here does. */
  function syncSubcategoryFilter(uses, inUse) {
    const sel = $('#txSubcategory');
    if (!sel || !sel.options) return;
    if (sel.classList) sel.classList.toggle('hidden', !uses);
    if (!uses) return syncOptions(sel, [], []);
    const cat = ($('#txCategory') || {}).value;
    let names;
    if (cat && cat !== '__none__' && cat !== MISSING) {
      const c = (S.categories || []).find(x => x.name === cat);
      names = offeredNames(c && c.subcategories, inUse.get(cat));
    } else {
      const all = new Set();
      for (const c of S.categories || []) for (const n of c.subcategories || []) all.add(n);
      for (const list of inUse.values()) for (const n of list) all.add(n);
      names = [...all].sort((a, b) => a.localeCompare(b));
    }
    syncOptions(sel, names, [['', i18n.t('tx.allSubcategories')], [NO_SUBCATEGORY, i18n.t('tx.noSubcategory')]]);
  }

  function syncOptions(sel, values, fixed) {
    const opts = [...sel.options];
    const current = opts.slice(fixed.length).map(o => o.value);
    const labels = opts.slice(0, fixed.length).map(o => o.textContent);
    const sameValues = current.length === values.length && current.every((v, i) => v === values[i]);
    const sameLabels = labels.length === fixed.length && fixed.every(([, l], i) => labels[i] === l);
    if (sameValues && sameLabels) return;
    const keep = sel.value;
    sel.empty();
    for (const [value, label] of fixed) sel.append(el('option', { value }, label));
    for (const v of values) sel.append(el('option', { value: v }, v));
    sel.value = [...sel.options].some(o => o.value === keep) ? keep : '';
  }

  /* Where a reader lands when the bar they just pressed a button in is gone.

     Both bars above the table remove themselves when used: dismissing or
     taking the undo drops the receipt, and "show them" drops the scope. The
     button goes with its bar, so focus fell to <body> (audit of 11 Nov 2026,
     task 16). The next thing down the page is the table those buttons were
     about, so its first row is the landing; with no rows at all it is the Add
     button, which is always there. */
  const afterBar = () => ['row:0', $('#txAdd')];

  /* What a screen reader is told when one of the two bars above the table
     appears, and when it goes.

     The bars themselves cannot do it. They were role="status" and `hidden`
     until the moment they were filled, and a live region that is not in the
     accessibility tree is not being listened to: it appears already carrying
     its text, nothing has CHANGED, and most screen readers say nothing. Nor
     would un-hiding them have helped — their whole page section is
     display:none while another page is open, and both bars are filled at the
     moment it is shown (an import sends the reader here; so does a Dashboard
     drill-through). So "42 rows imported, undo is available" reached everyone
     but the reader who could not see it (audit of 11 Nov 2026, task 18).

     The shell carries two regions for this at its top level (#txUndoSay,
     #txScopeSay): always in the tree, empty at rest. `say` writes the sentence
     into one — the sentence alone, never the bar's buttons, which a status
     region would read out as part of the message.

     Written only when it CHANGES. This runs on every render, and a render is
     every keystroke in the search box: writing the same sentence again is a
     change as far as a screen reader is concerned, and it would say it again.
     Remembered here rather than read back off the element, so a region some
     harness hands out as a stand-in is never trusted to hold state. */
  const spoken = {};
  function say(sel, text) {
    if (spoken[sel] === text || (!text && spoken[sel] === undefined)) return;
    spoken[sel] = text;
    const live = $(sel);
    if (live) live.textContent = text;
  }

  /* The undo offer for the import that just landed on this page.
     Rebuilt on every render from S.lastImport, which import.js writes on commit
     and clears once it has been used or has become unusable — so there is
     exactly one place that decides whether an undo is still possible, and this
     only draws it. See undoImport in views/import.js for why the offer does not
     survive a vault re-read. */
  function renderUndoBar() {
    const bar = $('#txUndoBar');
    if (!bar) return;
    const r = S.lastImport;
    bar.empty();
    bar.classList.toggle('hidden', !r);
    /* An import that stopped after marking the other halves of its transfers and
       before saving a row has those to undo and no rows to count. */
    const what = !r ? '' : !r.count && r.legs && r.legs.length
      ? i18n.t('imp.err.stoppedLegs', { transfers: i18n.t('imp.n.transfer', { count: r.legs.reduce((n, l) => n + l.rows.length, 0) }),
        accounts: [...new Set(r.legs.map(l => l.acct))].join(', ') })
      : i18n.t('tx.undo.what', { count: r.count, label: r.label, at: r.at });
    // What was imported, and how long the offer lasts: the two sentences the
    // bar prints, without the filename, which is a detail and not the news.
    say('#txUndoSay', r ? `${what} ${i18n.t('tx.undo.session')}` : '');
    if (!r) return;
    bar.append(el('div', { class: 'tx-undo-txt' },
      what,
      r.filename ? el('span', { class: 'tx-undo-file' }, r.filename) : '',
      el('div', { class: 'tx-undo-note' }, i18n.t('tx.undo.session'))));
    const undo = el('button', { type: 'button', class: 'tx-undo-btn' }, i18n.t('tx.undo.do'));
    /* An undo that goes through takes this bar with it, and the button that
       was pressed is part of the bar. Awaited so the landing is chosen once
       the page has settled; when the bar is still there (the confirmation was
       declined) the dialog has already handed focus back to this button and
       refocus leaves it alone. */
    undo.addEventListener('click', async () => { await ctx.undoImport(); refocusList(afterBar()); });
    const hide = el('button', { type: 'button', class: 'tx-undo-x',
      'aria-label': i18n.t('tx.undo.dismiss') }, '✕');
    /* Dismiss drops the receipt rather than only hiding the bar. Keeping it
       alive behind a closed banner would leave an undo that is still armed and
       no longer visible — and the next thing the reader does on this page is
       edit the rows it would silently take back. */
    hide.addEventListener('click', () => { S.lastImport = null; renderUndoBar(); refocusList(afterBar()); });
    bar.append(el('div', { class: 'tx-undo-acts' }, undo, hide));
  }

  /* Says what the in-budget scope left out, and gives it back. Shown only
     while the scope is on AND it hid something: a note about a filter that
     changed nothing is noise. The scope holds rows back for two reasons -
     an account outside the budget, a date after today - and each gets its own
     sentence rather than one composed from both, so the count in each stays
     under its own plural rule in every language. One button gives them all
     back: they are one scope, and it is dropped as one. */
  function renderScopeNote({ outside = 0, foreign = 0, fund = 0, returned = 0, future = 0 } = {}) {
    const note = $('#txScopeNote');
    if (!note || typeof note.empty !== 'function') return;
    note.empty();
    const any = outside + foreign + fund + returned + future;
    note.classList.toggle('hidden', !any);
    /* One sentence per reason, as before — the same strings are printed in the
       note and spoken through #txScopeSay (see `say`). */
    const lines = [];
    if (outside) lines.push(i18n.t('tx.outside.hidden', { count: outside }));
    if (foreign) lines.push(i18n.t('tx.foreign.hidden', { count: foreign }));
    if (fund) lines.push(i18n.t('tx.fund.hidden', { count: fund }));
    if (returned) lines.push(i18n.t('tx.returned.hidden', { count: returned }));
    if (future) lines.push(i18n.t('tx.future.hidden', { count: future }));
    say('#txScopeSay', lines.join(' '));
    if (!any) return;
    const show = el('button', { type: 'button', class: 'tx-undo-btn' }, i18n.t('tx.outside.show'));
    show.addEventListener('click', () => { inBudgetFor = null; renderTransactions(); refocusList(afterBar()); });
    note.append(
      el('div', { class: 'tx-undo-txt' }, lines.map(line => el('div', {}, line))),
      el('div', { class: 'tx-undo-acts' }, show));
  }

  /* ---------------- one row's controls, shared by both layouts ---------------
     The table's cells and the phone ledger's row sheet (views/tx-phone.js) are
     the same edits, so they are the same code: each builder below is what the
     table row's cell used to build inline, lifted out unchanged and handed the
     `mark` of whichever layout is asking. `mark` is the one place an edit
     becomes "the file is dirty and Save is live" (touch); the phone passes a
     mark that also redraws the ledger behind its sheet.

     The category control and its subcategory dropdown are one unit, because the
     category's change handler redraws the dropdown. `makeSelect` is the control
     itself — the table's deferred button, or (in the sheet, where there is one
     row and no 100-select cost to defer) the lazy <select> — and `env` is the
     per-render facts they read (usesSubs, inUse, listedBy). Returns the control
     and `drawSub(host)`, which puts the subcategory dropdown (or nothing) in
     `host`, the element the category control sits in, and again after a
     change. */
  function categoryControl(item, env, mark, makeSelect) {
    const r = item._row;
    // Captured once per render, before any edit — the on-disk category this
    // row arrived with. Deliberately NOT re-read from r.cat inside the
    // onchange below, where it would already hold whatever the FIRST edit
    // in this session wrote, making a second edit to the same row look
    // "already categorised" and wrongly exempt it from the empty-only rule
    // just below.
    const origCat = r.cat;
    /* ADR-0010 — the subcategory dropdown shares the category's cell, on its
       own line under the category control, and exists only for a row whose
       category has subcategories (listed, or carried by a row). Redrawn when
       the category changes: the old one belongs to the old category, and the
       new category brings its own names. In a book that uses none this never
       runs, and the cell holds the category control alone. */
    let host = null, subHost = null;
    const drawSub = at => {
      if (at) host = at;
      if (subHost) { subHost.remove(); subHost = null; }
      if (!env.usesSubs || !host || !r.cat || typeof deferredSubSelect !== 'function') return;
      if (!offeredNames(env.listedBy.get(r.cat), env.inUse.get(r.cat)).length) return;
      const catName = r.cat;
      subHost = deferredSubSelect(catName, r.subcategory || '', () => subcategoryNamesFor(catName), v => {
        setRowCategory(r, r.cat, v);
        /* A split part never teaches (see the category control below). */
        if (!isSplitPart(r)) { if (v) pendingSubs.set(r.desc, { cat: r.cat, sub: v }); else pendingSubs.delete(r.desc); }
        mark();
      }, i18n.t('tx.aria.subcategory', { date: r.date, desc: r.desc }));
      host.append(subHost);
    };
    const select = makeSelect(r.cat, v => {
        /* One door for a row's category (subcategories.js setRowCategory): a
           subcategory belongs to one category, so any change clears it. */
        setRowCategory(r, v);
        /* Learning is scoped to rows that arrived UNCATEGORISED, not every
           edit. This page is where a reader CORRECTS a category — often a
           rule's own mistake — and until now every correction here silently
           rewrote the global rule too, with no confirmation and (see
           categories.js's learnRules) no way back short of hand-editing
           Data/Categorisation Rules.csv. The import review only ever offers
           to learn behind its own visible, labelled checkbox (#impRemember);
           a page whose whole purpose is fixing mistakes should not be
           quieter about teaching them than the page that only ever adds new
           ones. First-time categorisation (origCat was empty) still teaches
           the auto-categoriser, same as it always has — that half of this
           was never the problem.

           A split PART is neither: it never teaches and never asks
           (tx-role.js isSplitPart). It is the reader's own slice of one bank
           line, and every part of that line shares its description with a
           different category, so a part left at "— none —" in the split
           dialog and categorised here became a rule for the whole merchant
           on Save — the thing splitTransaction's own note says must not
           happen — and changing a part's category offered to refile every
           future import of that merchant to one slice's category (2026-10-07
           audit, carry-overs). pendingLearns is left exactly as it was:
           it is keyed by description, and an ordinary row of the same
           merchant may have a first pick waiting in it. */
        if (isSplitPart(r)) {
          // a part teaches nothing and asks nothing
        } else if (v && !origCat) {
          pendingSubs.delete(r.desc);   // the label, if one was picked, belonged to the old category
          pendingLearns.set(r.desc, v);
        } else {
          pendingLearns.delete(r.desc);
          pendingSubs.delete(r.desc);
          // A correction, not a first pick — offer to fix the RULE behind
          // it too, rather than teach a second, shadow one. See
          // offerRuleCorrection above.
          if (v && origCat && v !== origCat) offerRuleCorrection(r.desc, v);
        }
        mark();
        drawSub();
      }, i18n.t('tx.aria.category', { date: r.date, desc: r.desc }));
    return { select, drawSub };
  }

  /* The Note field. `style` is the table's inline width; the sheet passes none
     and sizes it in CSS. */
  function noteInput(item, mark, style) {
    const r = item._row;
    return el('input', { type: 'text', class: 'form-control form-control-sm', value: r.note, ...(style ? { style } : {}),
      'aria-label': i18n.t('tx.aria.note', { date: r.date, desc: r.desc }),
      onchange: e => { r.note = e.target.value; mark(); } });
  }

  /* "Show more", for both layouts: the button, with the doubling step and the
     focus landing it always had. `revealedFrom` is how many rows are on screen,
     so the landing is the first row the press reveals. */
  function showMoreButton(revealedFrom, total, cls) {
    const remaining = total - revealedFrom;
    /* Each press doubles what is on screen (100, 200, 400 …) so 5,000 rows
       is six presses, not fifty full re-renders. The label names that step. */
    const step = Math.max(PAGE, shown);
    /* "Show 55 more of 55 remaining" says the same number twice. When what is
       left fits in one page the button takes all of it, so it says that;
       otherwise it still names the page and the pile. */
    const more = el('button', { class: `btn-ghost${cls ? ' ' + cls : ''}`, style: 'width:100%;padding:0.6rem', 'data-focus-key': 'more' },
      remaining <= step
        ? i18n.t('tx.showRest', { remaining, count: remaining })
        : i18n.t('tx.showMore', { n: step, remaining, count: remaining }));
    /* The press rebuilds the table, this button included, and focus fell to
       <body>: a keyboard reader paging through a long month was returned to
       the top of the page after every hundred rows. They land on the first
       row the press revealed — the next thing to read — and on the button
       itself if somehow nothing new arrived. */
    more.addEventListener('click', () => { shown += step; renderTransactions(); refocusList([`row:${revealedFrom}`, 'more']); });
    return more;
  }


  function renderTransactions() {
    renderUndoBar();
    ensureBulkCatButton();
    $('#txSubNote').textContent = $('#txWholeHistory').checked ? i18n.t('tx.wholeHistory') : `${periodMonthName(S.period)} · ${periodTitle(S.period)}`;
    syncOptions($('#txAccount'), [...new Set(Object.values(S.txFiles).map(f => f.label))].sort(),
      [['', i18n.t('tx.allAccounts')]]);
    /* Category names the rows carry that no category file answers to. Deleting
       a category leaves its name on its rows by design and there is no rename
       UI, so this list is how a reader gets back to them (2026-09-29 audit: the
       Dashboard's Missing categories tile could only clear a stale filter,
       because this select was built from the category files alone). Each name
       is an option of its own, so a donut wedge for one lands on its rows, and
       one pseudo-option gathers them all. Read off every row in the vault, not
       the period's: the select is period-independent. */
    const catNames = new Set((S.categories || []).map(c => c.name));
    const orphaned = new Set();
    for (const f of Object.values(S.txFiles)) for (const r of f.rows) if (r.cat && !catNames.has(r.cat)) orphaned.add(r.cat);
    syncOptions($('#txCategory'), [...S.categories.map(c => c.name), ...[...orphaned].sort((a, b) => a.localeCompare(b))],
      [['', i18n.t('tx.allCategories')], ['__none__', i18n.t('tx.uncategorised')],
        ...(orphaned.size ? [[MISSING, i18n.t('dash.stat.missing')]] : [])]);
    /* ADR-0010: nothing of subcategories shows until the open book has one — a
       name on a category note or on a row. The filter is then hidden and holds
       no options; the table is exactly what it was. */
    const inUse = inUseByCategory(allRows());
    const usesSubs = bookUsesSubcategories(S.categories, allRows());
    syncSubcategoryFilter(usesSubs, inUse);
    const { rows: filtered, token: renderToken, hiddenOutside, hiddenFuture, hiddenForeign, hiddenFund, hiddenReturned } = filteredRows();
    renderScopeNote({ outside: hiddenOutside, foreign: hiddenForeign, fund: hiddenFund, returned: hiddenReturned, future: hiddenFuture });
    require('./misfiled-note').renderMisfiledNote(ctx, $('#txScopeNote'), $('#txWholeHistory').checked ? null : S.period);
    let list = filtered;
    /* Window the table. The old shape sliced to 800 and built every one: ~13,600
       nodes and, before deferredCatSelect, 800 native <select>s — rebuilt in full
       on every search pause and filter change. Render a page at a time instead
       and let the reader ask for more; the data pipeline is not the cost here
       (building and sorting all 5,700 rows measures under a millisecond). */
    const total = list.length;
    if (shownFor !== renderToken) { shown = PAGE; shownFor = renderToken; }
    const visible = list.slice(0, shown);
    $('#txCount').textContent = total > visible.length
      ? i18n.t('tx.count.window', { shown: visible.length, total, count: total })
      : i18n.t('tx.count.all', { count: total });
    list = visible;
    /* The colour dot before a category name (statement type, Oct 2026). The
       colour is the category file's own, the one the donut already draws, and
       it travels as a CSS custom property on the category CELL, never on a
       figure's node. The value is user-writable front matter, so only a plain
       hex is let into a style attribute: anything else (a stray ";" or a
       url()) would otherwise write extra declarations. A category with no file,
       or no usable colour, simply gets no dot.

       Read before the layouts part ways, because the phone ledger draws the same
       dot (views/tx-phone.js) from the same map. */
    const listedBy = new Map((S.categories || []).map(c => [c.name, c.subcategories || []]));
    const catDots = new Map();
    for (const c of S.categories || []) if (c && c.name && DOT_HEX.test(String(c.color || ''))) catDots.set(c.name, c.color);
    const env = { usesSubs, inUse, listedBy, catDots, suspects: suspects() };
    const t = $('#txTable'); t.empty();
    const phone = syncPhone();
    const ledger = $('#txLedger');
    if (phone) {
      /* The table stays empty (emptied above); the day ledger is drawn instead.
         It is given ALL the filtered rows as well as the window, because a day
         header's net is the day's, and the last day on screen may have more rows
         past the window. */
      phoneUi.render({ list, filtered, total, env, more: total > list.length ? showMoreButton(list.length, total, 'txm-more') : null });
      syncUnsaved();
      return;
    }
    phoneUi.closeAll();
    if (ledger) ledger.empty();
    syncUnsaved();
    t.append(el('thead', {}, el('tr', {},
      el('th', { scope: 'col' }, i18n.t('tx.col.date')), el('th', { scope: 'col' }, i18n.t('tx.col.desc')), el('th', { scope: 'col' }, i18n.t('tx.col.account')),
      el('th', { scope: 'col' }, i18n.t('tx.col.category')), el('th', { scope: 'col', class: 'num' }, i18n.t('tx.col.amount')),
      /* "Excl." on its own reads as "ignore this row" — audit finding 5, and
         exactly the trap CLAUDE.md names: `excluded` means "out of the BUDGET
         totals", the money still moved, and everything measuring the ACCOUNT
         (reconcile(), periodActivity(), splitFlows(), chargeIndex()...)
         deliberately does NOT filter on it. The checkbox's own aria-label
         (tx.aria.exclude, below) already says "from budget totals" correctly
         — this header did not, and a screen reader in table-navigation mode
         announces the COLUMN header, not a row's aria-label, on landing in
         any cell of it. `title` is a stopgap for a sighted desktop hover;
         phones get nothing from it, which is exactly why the visible header
         text itself is the thing worth changing too.
         i18n wave: tx.title.excl added to lang/en.js (and all six sibling
         tables) for the hover title, and tx.col.excl reworded to
         'Excl. budget' so the phone gets the fix as well. */
      el('th', { scope: 'col', title: i18n.t('tx.title.excl') }, i18n.t('tx.col.excl')),
      el('th', { scope: 'col' }, i18n.t('tx.col.note')),
      /* One header for the whole action cell rather than one per button. Split
         and Delete (and since #188 Copy) share that cell deliberately: a ninth column costs width the
         phone does not have, and both colspans on this page — the empty state
         and the show-more row — would have to be kept in step with it. */
      el('th', { scope: 'col' }, el('span', { class: 'sr-only' }, i18n.t('tx.col.actions'))))));
    const body = el('tbody', {});
    /* `i` is the row's position in what is on screen, and the focus keys
       below are built from it (dom.js refocus). Position, not identity, on
       purpose: after a delete the row that takes index i is the one the
       reader should be on next, and a transaction has no id to key by anyway. */
    const asks = returnedChips(suspects, (_, i) => returnedButton(list[i], i));
    for (const [i, item] of list.entries()) {
      const r = item._row;
      const mark = () => { touch(item); asks.sync(); };
      /* The row itself is keyed, as the landing for "Show more". Not the
         category control, the first thing in it a reader could Tab to:
         deferredCatSelect swaps to a real <select> and opens its picker the
         moment it takes focus (categories.js), so landing there would open a
         category list nobody asked for. */
      const cat = categoryControl(item, env, mark, deferredCatSelect);
      let catTd = null;
      body.append(el('tr', { 'data-focus-key': `row:${i}` },
        el('td', { class: 'text-muted' }, r.date),
        asks.add(r, i, el('td', {}, r.desc)),
        el('td', { class: 'text-muted' }, item.label),
        // deferredCatSelect: a button until first use. See categories.js — at a
        // full page of rows this is the difference between 0 and 100 native
        // selects, and a select is the priciest control in a mobile WebView.
        catTd = el('td', catDots.has(r.cat) ? { 'data-dot': '', style: `--cat-dot:${catDots.get(r.cat)}` } : {}, cat.select),
        /* Weight and colour are the statement stylesheet's
           (src/statement/transactions.css): spending sits at 500 in the text
           colour, income is green. No inline weight here, because an inline
           style would beat the stylesheet. The sign is the cell's own text now
           (amountCell, rowFlow), not the stylesheet's. `num` stays the first
           class: the figures harness addresses this cell as td.num[4]. */
        amountCell(item),
        el('td', {}, excludedCell(item, mark, i)),
        el('td', {}, noteInput(item, mark, 'width:130px')),
        /* Split first, as it always was; Copy between it and Delete, which stays
           last (its rose hover is `:last-child`). A split parent has no Copy, so
           its cell is the two it always held. */
        el('td', {}, ...[splitButton(item, i), copyButton(item, i), deleteButton(item, i)].filter(Boolean))));
      cat.drawSub(catTd);
    }
    asks.sync();
    if (!list.length) body.append(el('tr', {}, el('td', { colspan: '8', class: 'text-muted' }, i18n.t('tx.none'))));
    if (total > list.length) {
      body.append(el('tr', {}, el('td', { colspan: '8', style: 'padding:0' }, showMoreButton(list.length, total))));
    }
    t.append(body);
    /* Phone width stacks each row into a card: keep the column names and the
       table semantics (dom.js tableCells). The actions column goes unlabelled. */
    tableCells(t, [i18n.t('tx.col.date'), i18n.t('tx.col.desc'), i18n.t('tx.col.account'), i18n.t('tx.col.category'),
      i18n.t('tx.col.amount'), i18n.t('tx.col.excl'), i18n.t('tx.col.note'), null]);
  }

  /* ------------------------------- copying ---------------------------------
     A repeat entry — the same shop, the same cash payment — is one tap and a
     date change instead of retyping (#188). It matters most to the people who
     type their entries in rather than import statements.

     The action opens the Add transaction dialog filled from the row and does
     nothing else. It reuses addTransaction's own pre-fill (`addDraft`, the
     mechanism that returns a refused entry to the reader) instead of a second
     dialog, so the copy is validated, month-checked and written by exactly the
     code a typed entry goes through, and nothing exists until the dialog is
     confirmed: cancelling leaves no row and no draft. addTransaction takes the
     draft the moment it opens and clears it, so a cancelled copy cannot fill
     the next ordinary Add.

     What is filled, and what is not, is src/tx-copy.js's (today's date; account,
     description, category, subcategory, amount, direction and note; not
     excluded; not a split). A split PARENT is not offered the button at all.
     The button sits between Split and Delete in the actions cell. */
  /* The three row actions take an optional `opts` for the phone sheet
     (views/tx-phone.js): `text` makes it a labelled button, `cls` replaces the
     icon-button class, and `before` runs first — the sheet closes itself ahead
     of the confirmation dialog the action opens. With none, they are the
     icon-only buttons the table has always had. */
  function copyButton(item, i, opts = {}) {
    const r = item._row;
    if (!canCopyRow(r)) return null;
    const b = el('button', {
      type: 'button', class: opts.cls || 'btn-ghost btn-ghost-sm', 'data-focus-key': `copy:${i}`,
      'aria-label': i18n.t('tx.aria.copy', { date: r.date, desc: r.desc }), title: i18n.t('tx.title.copy'),
    }, icoEl(['copy', 'files']), ...(opts.text ? [opts.text] : []));
    b.addEventListener('click', () => { if (opts.before) opts.before(); copyTransaction(item); });
    return b;
  }

  /* The row is read live (item._row), not from the item's spread copy, so a
     category the reader has just changed in the table is the category copied.
     The account is the file the row sits in: the label Add's own account list
     is built from. Today's date is todayIso(), not defaultAddDate(): that one
     moves a new entry into the period on screen, and a copy is a new
     occurrence of today (decided with the issue) — the toast names the month it
     lands in, as it does for any entry.

     Focus: the dialog returns it to the button on cancel. On confirm the table
     is rebuilt and the new row sorts by date, so the button's own position
     (`copy:i`) may now be another row's; the reader lands on Add instead, where
     a typed entry leaves them. refocus does nothing while focus is still live. */
  async function copyTransaction(item) {
    const draft = copyDraft(item._row, item._file.label, todayIso());
    if (!draft) return;
    addDraft = draft;
    await addTransaction();
    /* addTransaction clears the draft when it opens the dialog. Still ours
       afterwards means it returned before opening (no account to file under):
       a copy nobody saw must not fill the next ordinary Add. */
    if (addDraft === draft) addDraft = null;
    refocusList([$('#txAdd')]);
  }

  /* ----------------------- "Returned debit order?" --------------------------
     A savings debit order the bank returned, where the return is filed under
     something else: a rule read "returned" as a fee, or nobody has filed it.
     The figures leave the pair out only once both rows are under one category
     (ledger.js returnedPairs), and only the reader knows that this money is
     that debit coming back. So the row asks, and a yes changes this one row's
     category: not Excluded, no rule taught or corrected (the next row a rule
     files this way may be a real fee), and nothing on disk until Save.

     Late bound and guarded: period.js registers separately. */
  const suspects = () => (typeof ctx.suspectedReturnRows === 'function' ? ctx.suspectedReturnRows() : new Map());
  function returnedButton(item, i, opts = {}) {
    return returnedChip(item._row, i, () => { if (opts.before) opts.before(); fileReturned(item, i); }, opts.cls);
  }
  async function fileReturned(item, i) {
    const r = item._row;
    const op = opWriterOf(ctx);
    // Read again: an edit since the page was drawn may have settled it.
    const debit = suspects().get(r);
    if (debit) {
      const go = await askReturnedDebit(ctx, { back: r, debit, amount: rowMoney(r.amount, item) });
      if (!go || afterDialog(op)) return;
      setRowCategory(r, debit.cat);
      touch(item);
      toast(i18n.t('tx.returned.done', { cat: debit.cat }));
    }
    renderTransactions();
    refocusList([`ret:${i}`, `row:${i}`]);
  }

  /* ------------------------------- splitting -------------------------------
     One bank line often covers several categories — a supermarket shop that
     is half groceries and half household, a card payment covering two people.
     A split carves it into parts that sum back to the original.

     The original row is KEPT and marked excluded rather than deleted. That is
     the whole design, and it is not squeamishness:

       • Every total (dashboard, budget-vs-actual, trend) is computed from
         non-excluded rows — periodSummary filters them out — so parking the
         parent as excluded leaves the arithmetic identical to before.
       • The CSV importer dedupes on `date|desc|amount|label`. Delete the
         parent and that key vanishes from the file, so re-importing the same
         statement would cheerfully re-add the original line ON TOP of the
         parts and silently double-count it. Keeping the parent keeps the key.
       • It is reversible by hand in the markdown: untick Excluded, delete the
         parts. Nothing about the split is a one-way door. */
  function splitButton(item, i, opts = {}) {
    const r = item._row;
    const b = el('button', {
      type: 'button', class: opts.cls || 'btn-ghost btn-ghost-sm', 'data-focus-key': `split:${i}`,
      'aria-label': i18n.t('tx.aria.split', { date: r.date, desc: r.desc }), title: i18n.t('tx.title.split'),
    }, icoEl(['split', 'git-fork', 'scissors']), ...(opts.text ? [opts.text] : []));
    b.addEventListener('click', () => { if (opts.before) opts.before(); splitTransaction(item, i); });
    return b;
  }

  /* `i`: the row's position on screen, for the focus restore after the
     rebuild (dom.js refocus). Optional — a caller with no row on screen to
     return to simply gets no restore. */
  async function splitTransaction(item, i) {
    const r = item._row;
    /* Zero in cents too: 0.004 is a real stored amount that rounds to nothing,
       and the dialog would open on a total no part can be typed to. */
    if (!r.amount || !amountCents(r.amount)) return toast(i18n.t('tx.split.zero'), true);
    if (r.excluded) return toast(i18n.t('tx.split.excluded'), true);
    /* Before the modal, not after: a part passes both guards above — it has a
       real amount and is not excluded — so without this the reader allocates a
       charge across categories and only then finds out it could not be done.
       applySplit refuses the same case as the authority on roles; this is the
       half that says so. */
    if (splitRole(r.split)) return toast(i18n.t('tx.split.part'), true);
    /* The dialog prints the line it is splitting and the running remainder
       ("Unallocated: …", "Allocated … — balanced") through the formatter it is
       handed. Both are parts of this row's flow, so they print as one
       (rowFlow, 2026-10-20 audit, D2-04) — and in the row's OWN symbol, read
       off the item, which carries the account label the raw row does not: it
       was handed the household's money(), so a €900 line was offered for
       splitting as "R -900,00". */
    const op = opWriterOf(ctx);
    const parts = await askSplit(app, {
      tx: { date: r.date, desc: r.desc, label: item.label, amount: r.amount, cat: r.cat },
      categories: S.categories.map(c => c.name),
      money: v => rowFlow(v, item),
    });
    if (!parts || afterDialog(op)) return;

    /* Both roles are assigned in applySplit, and deliberately not here: the
       parent must come out excluded AND marked. `excluded` keeps it out of the
       budget totals; the role keeps it out of the ACCOUNT totals, which read
       excluded rows on purpose. Setting only the first counted every split
       charge twice in every implied balance — see src/tx-role.js. */
    const rows = applySplit(r, parts, i18n.t('tx.split.marker', { n: parts.length }));
    // applySplit is the authority and can refuse. Unreachable while the guard
    // above matches it, and handled anyway so the two can never drift into a
    // dead button that spreads null into the file's rows.
    if (!rows) return toast(i18n.t('tx.split.part'), true);
    /* Same file: every part shares the parent's date, so it shares its month.
       Spliced in directly under the parent rather than pushed onto the end:
       the parent-then-parts reading order this page keeps (filteredRows), and
       the place the parts belong in the file — the serializer keeps the
       month's own order now instead of re-sorting it (L3-22, see placeRows),
       so the end of the array would have been the end of the file. A parent
       the app itself has not placed yet (imported, not saved since) hands its
       parts the same status, so they are placed by date right behind it. */
    const f = item._file;
    const at = f.rows.indexOf(r);
    if (at < 0 || unplaced.has(r)) for (const p of rows) unplaced.add(p);
    if (at < 0) f.rows.push(...rows);
    else f.rows.splice(at + 1, 0, ...rows);
    item._file.dirty = true;
    $('#txSave').disabled = false;
    editedRows.add(r);
    for (const p of rows) editedRows.add(p);
    syncUnsaved();
    /* Deliberately NOT fed to pendingLearns: the parts share one description
       with different categories, so learning from them would teach the
       auto-categoriser a rule that contradicts itself on every import. */
    renderTransactions();
    // The parent stays where it was, now followed by its parts: back on its
    // own split button, which the dialog returned focus to before the rebuild
    // destroyed it.
    refocusList(`split:${i}`);
    // The split MODAL itself (src/modal.js — not an owner file here) does not
    // gate on every part having a category, only on the remainder being zero
    // and every part being positive: a 60/40 split can be committed with the
    // 40 left at "— none —", silently INCREASING the uncategorised count the
    // reader was trying to reduce, and nothing on the modal's own footer says
    // so. This can only say it after the fact, once the parts are already in
    // item._file.rows — src/modal.js is out of reach from here.
    const stillUncategorised = rows.filter(p => !p.cat).length;
    toast(i18n.t('tx.split.done', { n: rows.length })
      + (stillUncategorised
        ? ' ' + i18n.t('tx.split.uncategorised', { count: stillUncategorised })
        : ''));
  }

  /* ---------------------- the Excluded cell, which is two controls ----------
     `excluded` means two unrelated things, src/tx-role.js exists to keep them
     apart, and this cell was the last place in the app where they still shared
     one control.

     It rendered a plain checkbox on every row, split parents included:

       onchange: e => { r.excluded = e.target.checked; mark(); }

     supersededBySplit() requires BOTH the `parent` role and the Excluded tick,
     deliberately — so that the reversal the markdown invites ("untick Excluded,
     delete the parts") can never leave a row the budget counts and
     reconciliation skips. Read from the table, that same rule turns one tap
     into a silent double count: the tick goes while the parts sit untouched in
     the same file, the parent stops being superseded, and every reader
     measuring the ACCOUNT rather than the budget — reconcile(),
     periodActivity(), splitFlows(), chargeIndex() — counts the charge twice
     from that tap onward. That is the 1.11.9 bug, reached through a control
     that mentions splits nowhere, with no dialog and no visible change beyond
     one unticked box.

     Guarding the checkbox — refusing the change, or silently re-ticking it —
     was the smaller edit and the worse one: the bad state stays reachable and
     something in the app has to keep noticing it. Making it UNREACHABLE is the
     call ADR-0001 already took for the stale period anchor; a state the app
     cannot enter needs no rule about what to do when it does.

     So a parent gets a CHIP where its checkbox was. It says what the row is,
     says when its parts have stopped adding up, and its one action is the
     reversal a reader reaching for that checkbox actually wanted. A PART keeps
     its ordinary checkbox: excluding one slice from the budget is a legitimate
     preference, nothing about it can describe the same money twice, and taking
     it away would be a regression dressed as a fix.

     (The parts come from tx-role.js splitPartsOf, the one lookup this chip,
     Un-split and Delete share.) */
  function excludedCell(item, mark, i) {
    const r = item._row;
    if (splitRole(r.split) !== SPLIT_PARENT) {
      /* In a .tbl-tick <label>, like Services' Active and Import's tick: on a
         phone the bare checkbox was drawn as a 44px empty box (portrait) or a
         32px one (landscape) because the page raises every checkbox to the tap
         size, and a checkbox has no ::after to borrow a hit area from. The
         label carries the 44px target and the box inside is drawn at 24px
         (phone.css, #txTable .tbl-tick). On a desktop the label is
         display:contents and adds no box. The aria-label and the handler are
         the input's own, as they were. */
      /* Keyed the same as the chip a split parent gets in this cell (below):
         an un-split replaces that chip with this checkbox, and the reader who
         pressed the chip lands on what took its place. */
      return el('label', { class: 'tbl-tick' }, el('input', { type: 'checkbox', 'aria-label': i18n.t('tx.aria.exclude', { desc: r.desc }),
        'data-focus-key': `excl:${i}`,
        ...(r.excluded ? { checked: '' } : {}), onchange: e => { r.excluded = e.target.checked; mark(); } }));
    }
    const chip = splitChipInfo(item);
    const counted = chip.counted;
    const label = chip.label;
    /* A real <button>, so it is in the tab order and takes the focus ring for
       free. caveat-chip-btn rather than a class of its own: it is dom.js's own
       pill button, already legible in both themes with a :focus-visible
       outline, and the palette is sealed — a new chip style would mean moving
       scripts/presets.cjs and src/styles.css together for an affordance that
       already exists. */
    const b = el('button', { type: 'button', class: 'caveat-chip-btn', 'data-focus-key': `excl:${i}`,
      'aria-label': i18n.t(counted ? 'tx.aria.splitChipTwice' : 'tx.aria.splitChip', { desc: r.desc, date: r.date }) }, label);
    b.addEventListener('click', () => (counted ? reexcludeSplitParent(item, i) : unsplitTransaction(item, i)));
    return b;
  }

  /* What a split PARENT's chip says, and whether it is warning of something
     (its parts stopped adding up, its tick is gone so it counts twice, or its
     parts cannot be found). The chip in the table cell and the phone ledger's
     "Split" tag both read this, so they cannot disagree. The reasoning for each
     clause is the note that follows. */
  function splitChipInfo(item) {
    const r = item._row;
    const parts = splitPartsOf(item._file.rows, r);
    const gap = splitShortfall(r, parts);
    /* The shortfall stated as a MAGNITUDE. It is money the parts stopped
       describing — what a reader leaves behind by deleting one part, since the
       parent stays superseded and that slice then falls out of every total
       rather than back onto the parent (deleteTransaction's own header names
       this as the one delete that moves a figure). A minus sign here would
       read as a direction the sentence does not need: the direction is the
       parent's own and is already printed in the cell immediately to the left.

       Zero is the common case and says nothing at all. A chip that appended
       "R0.00 unaccounted" to every healthy split would teach the reader to
       stop reading the clause that matters.

       NO parts at all is a different fact, and says so (2026-11-25 audit,
       TXN-2). A part carries no id back to its parent, only its date and
       description, so a parent whose description or date was edited by hand
       finds none — while its parts sit in the file unchanged, still counted.
       "split into 0 · R 1000.00 unaccounted" read as money missing when the
       money is all there under the old name. "Parts not found" is the true
       sentence; Un-split (below) refuses on it rather than un-excluding a line
       whose parts would then count it twice. */
    /* Two more facts a chip that only weighed the parts against the line could
       not tell (2026-11-25 audit, TXN-4).

       The parent's own tick. Its Excluded cell is the one place the reader
       could undo it, and the chip replaced that cell — so a parent whose tick
       was removed by hand in the markdown (the reversal the file invites,
       "untick Excluded, delete the parts", done half-way) read "split into 2"
       while the budget counted it AND its two parts. Said on the chip, and
       pressing it offers the tick back (reexcludeSplitParent) instead of the
       un-split: the parts are fine, only the tick is gone. Only with parts to
       double it: a parent with none found is an ordinary row carrying a stale
       role word, counted once, and "counted twice" would be false of it.

       The direction of a mismatch. splitShortfall is signed like the parent
       when the parts fall short of it and the other way when they overshoot,
       and "R 400 unaccounted" is the right sentence only for the first: the
       second is money counted too often, which "unaccounted" reads as missing.
       Compared on magnitude in cents, so a parent of zero (hand-edited; the
       dialog refuses one) still has a side to be on. */
    const partsCents = parts.reduce((n, p) => n + amountCents(p.amount), 0);
    const over = !!gap && Math.abs(partsCents) > Math.abs(amountCents(r.amount));
    const counted = !!parts.length && !r.excluded;
    const label = !parts.length ? i18n.t('tx.split.chipMissing')
      : i18n.t('tx.split.chip', { count: parts.length })
        + (counted ? ' · ' + i18n.t('tx.split.chipTwice') : '')
        + (gap ? ' · ' + i18n.t(over ? 'tx.split.chipOver' : 'tx.split.chipGap', { amount: rowMoney(Math.abs(gap), item) }) : '');
    return { label, counted, warn: counted || !!gap || !parts.length };
  }

  /* Put the Excluded tick back on a split parent that lost it — one confirm,
     then `excluded = true`, which is what applySplit sets on a fresh split. The
     parts are not touched, and nor is the role: the row was never un-split, it
     only stopped being superseded, and the tick is all that is missing.

     In memory and marked dirty, like the un-split and the delete beside it:
     the page's Save is the one door to disk, and "Reload from disk" stays a
     working undo. Not refused on ambiguous parts, unlike an un-split — nothing
     is removed here, so which parts are whose does not matter. */
  async function reexcludeSplitParent(item, i) {
    const r = item._row, f = item._file;
    const op = opWriterOf(ctx);
    const go = await confirmModal(app, {
      title: i18n.t('tx.reexclude.title'),
      message: i18n.t('tx.reexclude.msg', { desc: r.desc, amount: rowFlow(r.amount, item) }),
      confirmText: i18n.t('tx.reexclude.action'),
    });
    if (!go || afterDialog(op)) return;
    r.excluded = true;
    f.dirty = true;
    $('#txSave').disabled = false;
    editedRows.add(r);
    syncUnsaved();
    renderTransactions();
    // The chip pressed is redrawn in the same cell, now the plain "split into N".
    refocusList(`excl:${i}`);
  }

  /* Two refusals before the dialog, both because un-excluding the parent is
     only safe once the rows that carry its money are gone.

     NO parts found (2026-11-25 audit, TXN-2): the parent's description or date
     was edited, so its parts no longer match it, but they are still in the
     file and still counted. The dialog used to offer "This removes the 0
     parts", remove nothing, and untick the parent — the charge counted twice,
     once as the restored line and once as the parts nobody could see were
     its. Refused, and the toast says what to look for in the file. No
     guessing at which orphaned parts were this line's: a guess that is wrong
     deletes a reader's own categories.

     AMBIGUOUS parts (TXN-1): two identical splits on one day that position
     cannot tell apart. The guess is every part with the key, so un-splitting
     on it removed the other split's parts too and left that one excluded with
     nothing describing it. Refused for the same reason. */
  function refuseSplitEdit(item) {
    const r = item._row, f = item._file;
    const file = txFileRel(f.label, f.month);
    if (!splitPartsOf(f.rows, r).length) { toast(i18n.t('tx.unsplit.noParts', { file }), true); return true; }
    if (splitPartsAmbiguous(f.rows, r)) { toast(i18n.t('tx.split.ambiguous', { file }), true); return true; }
    return false;
  }

  /* Un-split — the reversal src/tx-role.js documents as "untick Excluded,
     delete the parts", performed as ONE act rather than two hand edits that
     can be left half done.

     Confirmed, because it removes rows: the parts carry categories a reader
     chose, and there is no way back to them but typing them again. The dialog
     is the same shape the delete uses, and for the same reason.

     Works in memory and marks the file dirty rather than writing. Identical
     rule to deleteTransaction, and the reasoning is that function's, verbatim
     in substance: serializeTxFile writes the WHOLE file, so an un-split that
     saved would flush every unsaved category, note and Excluded edit sitting
     in the same month — a save the reader did not ask for, hidden inside an
     action they did. The page's Save button is the one door to disk, and until
     it is pressed "Reload from disk" is a working undo.

     No toast, deliberately. Every string this app shows goes through the
     twelve language tables, and when this was written a new key could not be
     added from here (the constraint met three times in this file, since
     lifted — the bulk actions above are keyed now). The un-split has still
     been left without a toast: that is a wording decision of its own, not
     something to slip into a wave about other strings. The row itself is the
     feedback here in a way it is not after a delete: the chip is replaced by an
     ordinary unticked checkbox, the parts are visibly gone, and Save lights up.
     The refusals in refuseSplitEdit DO toast: they change nothing on screen,
     so without one the press would look ignored. */
  async function unsplitTransaction(item, i) {
    const r = item._row, f = item._file;
    if (refuseSplitEdit(item)) return;
    const parts = splitPartsOf(f.rows, r);
    const op = opWriterOf(ctx);
    const go = await confirmModal(app, {
      title: i18n.t('tx.unsplit.title'),
      message: i18n.t('tx.unsplit.msg', { count: parts.length, desc: r.desc, amount: rowFlow(r.amount, item) }),
      confirmText: i18n.t('tx.unsplit.action'),
    });
    if (!go || afterDialog(op)) return;
    const doomed = new Set(parts);
    f.rows = f.rows.filter(x => !doomed.has(x));
    /* Both columns, together — the same pairing applySplit sets and for the
       same reason. `excluded` is what the budget totals read and the role is
       what the account totals read, so clearing one without the other leaves
       the row ordinary in half the app and superseded in the other half. */
    r.split = '';
    /* Unticked unconditionally, with no prior value remembered, and that is
       SAFE rather than lossy: splitTransaction refuses a row that is already
       excluded (`if (r.excluded) return toast(i18n.t('tx.split.excluded'), true)`
       above), so a parent's tick was ALWAYS written by applySplit and can never
       be a preference a reader set. There is no earlier state to restore —
       every parent that can exist was unticked before it was split. */
    r.excluded = false;
    /* The note is left exactly as it is. applySplit APPENDS its marker to
       whatever the reader had already written there (`note · Split into 2`),
       so removing it means guessing where their own text ends — and the note
       is their column, not the app's. A stale marker beside a row that reads
       as ordinary everywhere else is a wrong word; editing their sentence to
       fix it would be a wrong act. */
    f.dirty = true;
    $('#txSave').disabled = false;
    editedRows.add(r);
    noteRemoved(f, parts.length);
    renderTransactions();
    // The chip that was pressed is gone; the ordinary checkbox is in its cell.
    refocusList(`excl:${i}`);
  }

  /* ------------------------------- deleting --------------------------------
     The one control on this page that removes a line rather than describing it,
     so it says what that costs before doing it.

     Excluding a row was always the gentler answer and stays the default advice
     — the money still moved, and everything measuring the ACCOUNT deliberately
     reads excluded rows. But "there is a gentler answer" is not the same as
     "there is no honest reason", and there are three: a manual entry typed with
     the wrong amount, a row imported twice under two descriptions the dedup key
     could not match, and a statement imported into the wrong account. Excluding
     any of those leaves a line the reconciliation still counts and the reader
     cannot explain, which is how a page that argues about balances loses the
     argument.

     What the dialog has to say, because none of it is visible from the button:

       • The importer dedupes on `date|desc|amount|label`, and that key lives in
         the row and nowhere else. Delete it and re-importing the same statement
         re-adds the line as new — the exact trap tx-role.js documents as the
         reason a split parent is kept rather than deleted.
       • A split parent is not one row. Its parts carry the same money under
         finer categories, so they go with it — leaving them would leave rows
         marked `part` describing a line that no longer exists, and an unsplit
         has nothing left to reverse.
       • Deleting a single PART is the one case that moves a figure. The parent
         stays excluded and superseded, so the money that part carried leaves
         the account totals entirely rather than falling back to the parent —
         see supersededBySplit in tx-role.js, which requires BOTH columns. The
         way back is the one that module documents: untick Excluded on the
         original. */
  function deleteButton(item, i, opts = {}) {
    const r = item._row;
    const b = el('button', {
      type: 'button', class: opts.cls || 'btn-ghost btn-ghost-sm', 'data-focus-key': `del:${i}`,
      'aria-label': i18n.t('tx.aria.delete', { date: r.date, desc: r.desc }), title: i18n.t('tx.title.delete'),
    }, icoEl(['trash-2', 'trash']), ...(opts.text ? [opts.text] : []));
    b.addEventListener('click', () => { if (opts.before) opts.before(); deleteTransaction(item, i); });
    return b;
  }

  /* The parts of one parent come from tx-role.js splitPartsOf, the one lookup
     the chip, Un-split, Delete and the importer's Undo all ask. It matches on
     date + description (a part carries no id back to its parent) and, where two
     identical charges on one day are both split, tells their parts apart by
     position — see that function for the rule and its limit.

     When it cannot (a hand-reordered file), it returns every part with the key.
     The dialog used to delete them all after a sentence saying the count was
     high, and that took the OTHER split's parts with it: that parent stayed
     excluded with nothing describing it, out of every total (2026-11-25
     audit, TXN-1). A warning the reader agrees to does not make the act
     safe, so a parent whose parts are ambiguous is refused instead, with the
     same toast Un-split gives (refuseSplitEdit above). A parent with NO parts
     found still deletes as an ordinary row: nothing else goes with it, and
     the re-import sentence is the one that is true of it. */
  async function deleteTransaction(item, i) {
    const r = item._row, f = item._file;
    const role = splitRole(r.split);
    if (role === 'parent' && splitPartsAmbiguous(f.rows, r)) {
      return toast(i18n.t('tx.split.ambiguous', { file: txFileRel(f.label, f.month) }), true);
    }
    const parts = role === 'parent' ? splitPartsOf(f.rows, r) : [];
    const detail = role === 'parent' && parts.length ? i18n.t('tx.delete.parent', { count: parts.length })
      : role === 'part' ? i18n.t('tx.delete.part')
        : i18n.t('tx.delete.reimport');
    const op = opWriterOf(ctx);
    const go = await confirmModal(app, {
      title: i18n.t('tx.delete.title'),
      message: i18n.t('tx.delete.msg', {
        date: r.date, desc: r.desc, amount: rowFlow(r.amount, item), file: txFileRel(f.label, f.month),
      }) + ' ' + detail,
      confirmText: i18n.t('tx.delete.confirm'),
    });
    if (!go || afterDialog(op)) return;
    /* Removed from the in-memory rows and marked dirty rather than written
       straight to disk, unlike Add transaction. serializeTxFile writes the
       WHOLE file, so a delete that wrote immediately would also flush every
       unsaved category, note and Excluded edit sitting in the same month — a
       save the reader did not ask for, hidden inside a delete they did. The
       page's own Save button is the one door to disk, and until it is pressed
       "Reload from disk" is a working undo. */
    const doomed = new Set([r, ...parts]);
    f.rows = f.rows.filter(x => !doomed.has(x));
    f.dirty = true;
    $('#txSave').disabled = false;
    noteRemoved(f, doomed.size);
    renderTransactions();
    /* The row that moved up into this one's place, so deleting three in a row
       is three presses of the same key. Else the row above (this was the last
       one on screen), else "Show more", else the Add button — an emptied table
       still leaves the reader somewhere. A split parent takes its parts with
       it, and index i is then the row after them, which is the same answer. */
    refocusList([`del:${i}`, `del:${i - 1}`, 'more', $('#txAdd')]);
    toast(i18n.t('tx.deleted', { count: doomed.size }));
  }

  /* ---------------------- deleting what the filters select ------------------
     The tool for the mistake found LATER — a statement imported into the wrong
     account and noticed next week, when the session's undo is long gone. The
     filters on this page already describe that set exactly ("account: Cheque,
     search: Woolworths"), so the honest bulk delete is "remove what I am
     looking at" rather than a second selection mechanism to get wrong.

     Three gates, each there for its own reason:

       • At least one FILTER must be set. The period alone is not a
         description of anything — a button that removes every row in the
         current window because the reader happened to be looking at it is not
         a delete anyone asked for.
       • Nothing may be unsaved. serializeTxFile writes the whole file, so a
         delete over unsaved edits would flush them to disk as a side effect,
         and the reader would have no way to tell afterwards which of the two
         they had agreed to. Same rule the export follows, for the same reason.
       • The removed rows are written to a CSV beside the vault's own data
         FIRST, and the delete is abandoned if that write fails. Deleting rows
         is the one destructive act in this app the vault trash cannot undo —
         the file is modified, not removed — so this is the way back, and
         cleanupRules already established that a bulk delete which cannot leave
         one does not happen. Appended rather than overwritten: two deletes on
         one day must not cost the first one's record. */
  const DELETED_LOG = 'Data/Deleted transactions.csv';

  /* ------------------- bulk categorise what the filters select --------------
     Categorising is the most-repeated step in the whole loop — 40
     uncategorised rows is 80 interactions even when a dozen share one
     merchant — and until now the only bulk action on this page was Delete.
     Reuses deleteFilteredTransactions's own idiom exactly: filteredRows()
     IS the selection, and at least one filter must be set first, because the
     period alone describes nothing a reader chose.

     Unlike delete this does NOT write to disk on its own. A category is not
     destructive the way removing a row is — the old value is still visible
     in "Reload from disk" until Save is pressed — so this marks the touched
     files dirty exactly like a single-row category edit already does
     (see `mark()` inside renderTransactions) and leaves the existing Save
     button as the one door to disk. That also means it does not need
     delete's own "nothing may be unsaved" gate: it is just more of the same
     kind of in-memory edit a reader can already make one row at a time. */
  /* Worded through tx.bulkCat.* (2026-10-14 audit, L8-09): the dialog titles,
     the confirmation, the done toast and the button were plain English in a
     translated view. The three counted sentences are plurals on the number of
     rows; the "pick a filter first" toast has its own key, tx.bulkCat.needFilter
     — tx.bulk.needFilter talks about DELETING, and read as a warning on an
     action that deletes nothing. */
  async function categoriseFilteredTransactions() {
    const { rows, filters } = filteredRows();
    if (!filters.length) return toast(i18n.t('tx.bulkCat.needFilter'), true);
    if (!rows.length) return toast(i18n.t('tx.bulk.none'), true);

    const op = opWriterOf(ctx);
    const values = await askFields(app, i18n.t('tx.bulkCat.title'), [
      {
        key: 'cat', type: 'select',
        label: i18n.t('tx.col.category'),
        options: [
          { value: '', label: i18n.t('tx.uncategorised') },
          ...S.categories.map(c => ({ value: c.name, label: c.name })),
        ],
      },
    ]);
    if (!values) return;
    const cat = values.cat || '';

    /* Rows that belong to a split are left as they are (2026-11-25 audit,
       TXN-5 / RUL-8). A search for the merchant matches the parent and every
       part, since they share its description, and overwriting them all put
       one category on slices the reader had just divided between several in
       the split dialog — with nothing in the confirmation to say so. A part's
       category is changed on its own row; a parent's is the line the bank
       printed, which no total reads. Counted and said, in the pattern of the
       bulk delete's own splits sentence. */
    const targets = rows.filter(item => !splitRole(item._row.split));
    const skipped = rows.length - targets.length;
    const skippedNote = skipped ? i18n.t('tx.bulkCat.splitsSkipped', { count: skipped }) : '';
    if (!targets.length) return toast(skippedNote, true);

    const go = await confirmModal(app, {
      title: i18n.t('tx.bulkCat.title'),
      message: i18n.t('tx.bulkCat.msg', { count: targets.length, cat: cat || i18n.t('tx.uncategorised') })
        + (skippedNote ? ' ' + skippedNote : ''),
      confirmText: i18n.t('tx.bulkCat.confirm', { count: targets.length }),
    });
    if (!go || afterDialog(op)) return;

    for (const item of targets) {
      /* setRowCategory, the one door: a row that changes category loses its
         subcategory; one that already had this category keeps it. */
      setRowCategory(item._row, cat);
      item._file.dirty = true;
      editedRows.add(item._row);
    }
    $('#txSave').disabled = false;
    syncUnsaved();
    renderTransactions();
    toast(i18n.t('tx.bulkCat.done', { count: targets.length }));
  }

  /* Built once and inserted beside the real #txDeleteFiltered button — there
     is no static placeholder for it in shell.js, unlike every OTHER button on
     this toolbar, because it did not exist when that markup was written.

     Kept in a closure variable rather than given an id and looked up through
     $() the way every other button on this page is — that literal call would
     be exactly the kind tests/shell-contract.test.cjs exists to catch (every
     $() id-selector in src/ must resolve to a real id in shell.js), and this
     one deliberately never will, since shell.js is not a file this fix may
     touch. The variable does the same "insert exactly once" job the id would
     have: `renderTransactions` calls this on every render (a category edit, a
     filter change), and without it a fresh button would be spliced in beside
     Delete every time. */
  let bulkCatBtn = null;
  function ensureBulkCatButton() {
    if (bulkCatBtn) return;
    const delBtn = $('#txDeleteFiltered');
    if (!delBtn || !delBtn.parentNode) return;
    const btn = el('button', {
      type: 'button', class: 'btn-ghost',
    }, icoEl(['tags', 'tag', 'circle-check', 'check-circle']), ' ' + i18n.t('tx.bulkCat.button'));
    btn.addEventListener('click', categoriseFilteredTransactions);
    delBtn.parentNode.insertBefore(btn, delBtn);
    bulkCatBtn = btn;
  }

  async function deleteFilteredTransactions() {
    if (Object.values(S.txFiles).some(f => f.dirty)) return toast(i18n.t('tx.bulk.dirty'), true);
    const { rows, range, filters, labels } = filteredRows();
    if (!filters.length) return toast(i18n.t('tx.bulk.needFilter'), true);
    if (!rows.length) return toast(i18n.t('tx.bulk.none'), true);

    /* Whole splits only (2026-11-25 audit, TXN-3). The filters that select a
       parent need not select its parts — they carry finer categories — and
       this used to delete exactly what was selected, with a sentence saying
       the other rows "may not have" been selected. A category filter left a
       split's other parts behind with no parent: still counted, so the
       account total kept money for a line that was gone, and the parent's
       dedup key went with it, so a re-import re-added the whole line on top.
       tx-role.js wholeSplits widens the selection the way the single-row
       Delete already does — a parent brings its parts, a part brings its
       parent and siblings — and the dialog states how many that added.

       Twins whose parts cannot be told apart are LEFT rather than guessed at
       (unless every row of that group is selected, when deleting all of it
       splits nothing). Of the two safe answers this is the less obstructive:
       refusing the whole action would also block the job this button exists
       for — removing a statement imported into the wrong account — over rows
       it can delete or leave without harm. The rows left are counted in the
       dialog, BEFORE the reader agrees, with what to fix in the file. */
    const plan = new Map(), extra = [];
    let left = 0;
    {
      const picked = new Map();
      for (const t of rows) {
        if (!picked.has(t._file)) picked.set(t._file, []);
        picked.get(t._file).push(t._row);
      }
      for (const [f, mine] of picked) {
        const { take, left: held } = wholeSplits(f.rows, mine);
        left += held.length;
        if (!take.length) continue;
        plan.set(f, new Set(take));
        const chosen = new Set(mine);
        for (const r of take) if (!chosen.has(r)) extra.push({ ...r, label: f.label, _file: f, _row: r });
      }
    }
    /* What goes, in the order the reader saw it, then the rows the splits
       brought in: the log is read top-down by someone looking for a row. */
    const doomedItems = rows.filter(t => plan.has(t._file) && plan.get(t._file).has(t._row)).concat(extra);
    const leftNote = left ? i18n.t('tx.bulk.splitsLeft', { count: left }) : '';
    if (!doomedItems.length) return toast(leftNote || i18n.t('tx.bulk.none'), true);
    /* The load these row objects belong to: every write below is bound to it
       (io.js opWriter), and it is asked again straight after the dialog. */
    const op = opWriterOf(ctx);
    const go = await confirmModal(app, {
      title: i18n.t('tx.bulk.title'),
      message: i18n.t('tx.bulk.msg', { count: rows.length, range, filters: labels.join(', ') })
        + ' ' + i18n.t('tx.bulk.backup', { path: DELETED_LOG })
        + (extra.length ? ' ' + i18n.t('tx.bulk.splits', { count: extra.length, total: doomedItems.length }) : '')
        + (leftNote ? ' ' + leftNote : ''),
      confirmText: i18n.t('tx.bulk.confirm', { count: doomedItems.length }),
    });
    if (!go) return;
    /* A book switch (the headless API, a second view, a popout) can land while
       the dialog is open, and this page is clean, so switchBook's dirty
       refusal does not stop it (ADR 0009, 2026-11 review). With the reload
       landed, `rows` are the previous book's objects and txFileRel() resolves
       into the new book: confirming appended the household's rows to the
       client's delete log and wrote the household's month over the client's.
       A same-book reload under the dialog is the same shape — the objects are
       no longer the ones in memory. Refused, said, nothing written.

       And not only at the dialog. The log read, the log write and each month
       write are awaits too, and a switch whose reload commits between two of
       them made the NEXT write land in the new book (the 2026-11 re-review:
       `HOME Bakery` in Acme's month, then a success toast). Every write here
       goes through `op`, which refuses unless the load in memory is still the
       one these rows came from; the toast then says how far it got. */
    if (afterDialog(op)) return;
    if (Object.entries(S.txFiles).some(([key, f]) => plan.has(f) && beingImported(key))) {
      return toast(i18n.t('imp.err.busy'), true);
    }

    /* The backup, before anything is touched. Appended rather than through a
       writer that could overwrite: read what is there, keep it, and add
       today's rows under it — UNDER ITS OWN HEADER, by column name
       (exporter.js appendTransactionsLog). The rows used to go in today's
       export layout whatever header the log already had, so a log begun
       before the Currency column filed every later Amount under "Currency"
       (2026-10-07 audit, L4a). The log reads like an export and can be
       imported straight back in, which matches columns by name too. */
    try {
      const existing = await readFile(DELETED_LOG);
      await op.writeFile(DELETED_LOG, appendTransactionsLog(existing, doomedItems, rowSymbol));
    } catch (e) {
      return toast(i18n.t('tx.bulk.backupFailed', { error: (e && e.message) || e }), true);
    }

    // Grouped per file so each one is written once (`plan`, above). The row
    // OBJECTS are what identifies a row here — two identical lines in one
    // month are two rows, and only the one the filter selected (or its own
    // split brought in) may go.
    let removed = 0, files = 0;
    try {
      for (const [f, doomed] of plan) {
        const keep = f.rows.filter(x => !doomed.has(x));
        await op.writeFile(txFileRel(f.label, f.month), serializeTxFile({ ...f, rows: keep }));
        f.rows = keep;
        removed += doomed.size;
        files++;
      }
    } catch (e) {
      renderTransactions();
      /* Nothing written yet is its own sentence: the plural key is chosen on
         `count`, and fr / pt / hi give 0 their singular, so "Stopped after
         {count} files" at 0 printed a hard-coded "1" (2026-10-14 audit,
         L8-08). */
      const error = (e && e.message) || e;
      /* The log was written before the loop, so it now lists rows that are
         still in their files — said, rather than left for the reader to find
         when they next open the log to bring something back. */
      const stopped = files === 0 ? i18n.t('tx.bulk.failedNone', { error }) : i18n.t('tx.bulk.failed', { count: files, error });
      return toast(stopped + (/[.!?。]$/.test(stopped) ? ' ' : '. ') + i18n.t('tx.bulk.logKept', { path: DELETED_LOG }), true);
    }
    /* The receipt describes rows this may just have removed, and it holds them
       by object identity — an undo run afterwards would find fewer than it
       promised. Dropped rather than reconciled: the reader has been given the
       CSV, which is the better way back. */
    S.lastImport = null;
    ctx.render();
    /* tx.bulk.done is chosen on the ROW count and names "{files} files", which
       is always at least two by then (one row is one file; many rows in one
       file is the case below) — so the plural of "file" never rides on the
       row count's category. Many rows in ONE file used to print "from 1
       files" (2026-10-14 audit, L8-08). */
    toast(removed > 1 && files === 1
      ? i18n.t('tx.bulk.doneOneFile', { count: removed, path: DELETED_LOG })
      : i18n.t('tx.bulk.done', { count: removed, files, path: DELETED_LOG }));
  }

  /* ------------------------- where a row goes in its file ---------------------
     The rows already in a month file stay in the file's own order; a row the
     APP adds goes in at its date.

     The serializer used to finish with `f.rows.sort((a, b) =>
     a.date.localeCompare(b.date))`, in place, on every write. Its job — it is
     in the first release, with no note — is the rows this app appends: an
     import, Add transaction and a split all add to the END of the month's
     rows, and the sort put them in date order. But it reordered the reader's
     rows too. A card statement prints each fee straight after the charge it
     belongs to, dated a day or two later, so on the vault this was audited
     against a Save moved every fee away from its charge in three card months
     (2026-10-07 audit, L3-22): a rewrite of a synced file, and a file that no
     longer reads the way the bank printed it.

     So only a row that is NEW to the file is placed: after the last row dated
     on or before it. On a file already in date order that is exactly where
     the old sort put it — the golden gate's bytes do not move — and a file
     with no order of its own yet (a new month) still comes out in date order,
     whatever order the statement arrived in.

     Which rows are new is known three ways, because the adding paths differ:
       - a model that is NOT the month's live one (the import commit and Add
         transaction both write `{ ...existing, rows: existing.rows.concat(
         added) }`) — every row the live month does not hold;
       - no live month at all — every row;
       - `unplaced`: rows written by one of those copies and THEN pushed onto
         the end of the live month (both paths mirror into memory after the
         write). Without it, the month's next save would read that end-of-array
         position as the reader's order and move the row the import had just
         put in its place. Cleared once the live month itself is written,
         because from then on memory holds the rows in file order.
     A split's parts are spliced in directly under their parent instead (see
     splitTransaction), which is already their place in the file. */
  const unplaced = new WeakSet();
  function placeRows(rows, isNew) {
    const out = rows.filter(r => !isNew(r));
    for (const r of rows) {
      if (!isNew(r)) continue;
      let i = out.length;
      while (i > 0 && String(out[i - 1].date ?? '').localeCompare(String(r.date ?? '')) > 0) i--;
      out.splice(i, 0, r);
    }
    return out;
  }

  /* ------------------ what a month file holds besides its rows ---------------
     A month file is the household's file, not only the app's table. Until the
     2026-10-07 audit the serializer rebuilt it from
     `['---', fm, '---', '', header, sep, ...rows]`, so anything written around
     the table — "Reconciled against the September statement on 2 October"
     above it, a `## Queries` list under it, a second table — was deleted by
     the next write of that month: a one-cell recategorise and Save, an Add
     transaction, an import into the month, a bulk delete, an import's Undo
     (L3-02: 0 of 3 such lines kept on every one of those paths). The same
     write swapped the file's own separator row for the app's long one, which
     on the vault audited was the one transaction file a Save with nothing
     changed still rewrote (L3-22: `|---|---|---|---:|---|---|`).

     CONTRACT 1 (fix wave 2, with the tables lane — load.js
     verbatimAroundTable is the other half, tests/tx-file-lead-trail-sep and
     tests/transactions-file-prose-kept pin both): every month arrives with
     three pieces of its own text, LF-normalised, and this writes back
       '---\n' + fm + '\n---\n' + (lead || '\n') + header + '\n'
         + (sep || default) + '\n' + rows + trail
     — the contract's formula exactly as the fix wave wrote it down, which is
     the one both halves follow:
       lead   the text between the fence's line break and the header line,
              its own last line break included: '\n' for the one blank line
              every file this app writes carries; '' when the header follows
              the fence, written as that usual blank line; the whole text
              above the table for a file with no frontmatter, so the fence
              this adds is never glued onto the reader's first line; the
              whole file for a month with no table, so its first row lands
              under the prose.
       trail  everything after the last row's line break.
       sep    the file's own separator row — used only while its cell count
              still matches the header being written. A split adds the
              seventh column; a six-cell separator under a seven-cell header
              is not a table Obsidian will render, so that one save writes the
              default for every column instead.
     Absent, '' or not a string, each piece falls back to exactly what this
     wrote before the contract existed — a blank line under the fence, the
     default separator, nothing after the rows — so a month with none of the
     three is byte-identical to every file already on disk, and a month the
     app creates is written the way new months always were. */
  function leadBlock(lead, hadTable) {
    if (typeof lead !== 'string' || lead === '') return '\n';
    /* Only a month with no table hands over a lead like this: all of it is
       lead, and the file may end without a line break. The app is ADDING the
       table there, so it adds it the way it renders — the header never glued
       onto the reader's last word, and one blank line under their last line
       of prose (a table written straight under a paragraph line is not a
       table to a Markdown renderer). A month that brought its own table
       (`hadTable`: it had a separator row) is left exactly as the reader laid
       it out. */
    const text = lead.endsWith('\n') ? lead : `${lead}\n`;
    if (hadTable) return text;
    const lines = text.split('\n');
    return lines[lines.length - 2].trim() ? `${text}\n` : text;
  }
  function ownSeparator(sep, header) {
    if (typeof sep !== 'string') return null;
    const line = sep.replace(/\r$/, '');
    if (!line.trim()) return null;
    /* Judged with the loader's own table reader, so "is this still the
       separator of this header" is the same question load.js asks. */
    const probe = parseMdTableWithSeparator(`${header}\n${line.trim()}`);
    return probe.sep && probe.header && probe.sep.length === probe.header.length ? line : null;
  }

  function serializeTxFile(f) {
    // Preserve the file's own frontmatter (tags, any hand-added keys); patch only
    // the account label + month. amountRaw !== null means the loader could not
    // strictly parse that cell — write it back verbatim rather than corrupting it.
    const fm = patchFrontmatter(f.fmRaw || '', { account: yamlStr(f.label), month: f.month });
    /* The Split column is written only into files that NEED it. Adding it
       unconditionally would rewrite every transaction file in the vault with
       an empty seventh column the first time anything saved — a diff in every
       month of every account, in a folder the user reads and syncs, to record
       nothing. A file with no split keeps the exact six-column shape it has
       always had.

       "Needs it" is any of three things. A row carries a role. The file was
       LOADED with a Split column (load.js's splitHeaderPresent): that column
       is the reader's, and dropping it the moment no row held a role took a
       hand-typed `todo` and its column with it (2026-10-07 audit, L3-10) — it
       also fixes where an extra column sits, see ISSUE 69 below. Or a row
       still carries a Split word of its own: the schema's Split column keeps
       a word that is not a role as `splitRaw` and writes it back while the
       row has no role (table-schema.js), which needs a column to land in. */
    /* Escaping, number formatting and the splitRole write live in the
       schema's column declarations — the same ones the loader reads with
       (table-schema.js, ADR-0003). This file keeps its own document shape —
       patched frontmatter, then the household's own lead, the table and its
       trail (CONTRACT 1 above) — so it consumes only the line builders rather
       than mdTableFile. A never-split file keeps the exact six-column shape
       it has always had by slicing the schema, not by hand-writing a second
       header. */
    const hasSplit = f.rows.some(r => splitRole(r.split));
    /* ISSUE 69 — a hand-added column (a running Balance) past what this
       schema knows about, carried through via extraCells/extraCols the same
       way table-schema.js's mdTableFile does for the four flat tables. An
       extra column FIXES where Split sits on disk (position 6) even on a
       save where every split has since been cleared — dropping Split there
       would shift the reader's own column into Split's old slot instead of
       merely losing an empty one. splitHeaderPresent now keeps the column for
       that reason and for L3-10's, with or without an extra column. */
    const keepSplit = hasSplit || !!f.splitHeaderPresent
      || f.rows.some(r => r.splitRaw != null && String(r.splitRaw).trim() !== '');
    const schema = keepSplit ? SCHEMAS.transactions
      : { ...SCHEMAS.transactions, columns: SCHEMAS.transactions.columns.slice(0, 6) };
    /* ADR-0010 §4 — Subcategory, the column found by its header. A file that
       has one keeps it where it is (it is one of f.extraCols, and the cell is
       written from the row); a file whose rows first use one gets it appended
       after every column the file already has, Split and household columns
       included; a file that uses none is the same object back and the same
       bytes. Computed here, per save, from the rows — never stored on the
       model, so a clone serialized by Add transaction and a failed write leave
       the live file exactly as it was. */
    const extraCols = withByHeaderColumns(schema, f.extraCols, f.rows);
    const [header, defaultSep] = extraCols ? headerLinesWithExtras(schema, extraCols) : headerLines(schema);
    const sep = ownSeparator(f.sep, header) || defaultSep;
    const lines = [header, sep];
    /* File order kept, new rows placed — see placeRows above. Still applied
       to f.rows in place, as the sort was, so the live month holds its rows
       in the order they were written. */
    const live = (S.txFiles || {})[`${f.label}/${f.month}`];
    const isLive = !!live && (live === f || live.rows === f.rows);
    const inFile = live && !isLive ? new Set(live.rows) : null;
    const isNew = r => unplaced.has(r) || (isLive ? false : inFile ? !inFile.has(r) : true);
    const ordered = placeRows(f.rows, isNew);
    for (const r of ordered) { if (isLive) unplaced.delete(r); else if (isNew(r)) unplaced.add(r); }
    for (let i = 0; i < ordered.length; i++) f.rows[i] = ordered[i];
    for (const r of f.rows) lines.push(extraCols ? rowLineWithExtras(schema, r, extraCols) : rowLine(schema, r));
    const hadTable = typeof f.sep === 'string' && f.sep.trim() !== '';
    const out = `---\n${fm}\n---\n${leadBlock(f.lead, hadTable)}${lines.join('\n')}\n${typeof f.trail === 'string' ? f.trail : ''}`;
    /* Every piece above is LF (CONTRACT 1 normalises lead/trail/sep, and the
       frontmatter is split and rejoined on '\n'), so a file that came in CRLF
       is put back in its own ending in one place, at the end. An LF file —
       every month this plugin has written — returns the string untouched. */
    return f.eol === '\r\n' ? out.replace(/\r\n/g, '\n').replace(/\n/g, '\r\n') : out;
  }

  /* Manual entry — cash spends, transfers, savings deposits, anything that
     never reaches a bank CSV. Written to disk immediately (same lockstep
     pattern as the CSV import commit), so there's nothing extra to save.

     Except into a month with UNSAVED edits, which it refuses. The write is the
     whole month file from its live model, so an unsaved recategorise or
     Excluded tick in that month went to disk with the new row — Save never
     pressed, "Reload from disk" no longer a way back from it (2026-10-07
     audit, L3-26). The delete, the split and the un-split on this page stay in
     memory for exactly that reason. Writing the new row onto the file's
     on-disk content instead would need the month as it was last read, which
     only the loader knows how to read; refusing is the choice that cannot lose
     either change. The reader's entry is kept (addDraft) and fills the dialog
     the next time it opens, so a refusal costs a Save and a tap, not retyping.
     An edit in another month never blocks — only the month written matters. */
  let addDraft = null;

  /* The date Add transaction opens on. Today — unless the reader is looking at
     another period, because the row then lands in that period's month file and
     never shows in the list they are looking at (only the toast named the
     month; 2026-11-25 audit, FUN-4). Reading August in October and adding a
     cash spend used to file it under October and leave August exactly as it
     was.

     So: a past period gets its last day, a future one its first, and a period
     that holds today gets today. The nearest day INSIDE the viewed period, not
     its first day, for a past one: the reader is almost always catching up on
     recent days, and the last day is the one closest to now. "Whole history"
     has no period on screen, so it is today. Judged by the period's own
     boundaries (periodRange), which for a payday month are not the calendar
     month. An unreadable period falls back to today rather than guess. */
  function defaultAddDate() {
    const today = todayIso();
    const whole = $('#txWholeHistory');
    if (whole && whole.checked) return today;
    let range = null;
    try { range = typeof ctx.periodRange === 'function' && S.period ? ctx.periodRange(S.period) : null; } catch (e) { range = null; }
    if (!range || !ISO_DATE.test(range.start || '') || !ISO_DATE.test(range.end || '')) return today;
    if (today < range.start) return range.start;
    if (today > range.end) return range.end;
    return today;
  }

  /* One check for the whole form, run by the dialog while it is still open
     (askFields' `validate`, so a missing description keeps everything else the
     reader typed) and again on what comes back, so a caller that is handed the
     values some other way is held to the same rules. `{ field, message }`
     names the control to put the cursor in. */
  function checkNewTransaction(r) {
    if (!ISO_DATE.test(String(r.date || '').trim())) return { field: 'date', message: i18n.t('tx.err.date') };
    if (!String(r.desc || '').trim()) return { field: 'desc', message: i18n.t('tx.err.desc') };
    // txSegment, not safeSeg: see the path further down.
    if (!txSegment(r.label)) return { field: 'label', message: i18n.t('tx.err.account') };
    const amount = normalizeAmount(r.amount);
    if (amount == null || amount === 0) return { field: 'amount', message: i18n.t('tx.err.amount') };
    return null;
  }

  /* ----------------- creating what Add is missing (issue #189) -------------
     Account, Category and Subcategory each end in a create entry. Picking one
     does not open a second dialog over Add: Add CLOSES with everything typed
     kept as a draft (addDraft, the same one a copy or a refused entry uses), the
     existing creation dialog opens alone, and Add REOPENS pre-filled once that
     has finished saving -- with the new item selected if it landed, and with
     everything as typed if it was cancelled, refused or failed (decided with the
     issue, 2026-11-28; the pure rules are src/add-create.js's).

     That is also what makes "Add cannot be confirmed while a create is still
     saving" hold: there is no Add on screen during the save. The one gap is the
     page itself, which is not covered by a dialog while the save runs, so a
     second Add started then would open beside the one that is about to reopen
     and the two would fight over the draft. `creatingFromAdd` is true from the
     moment Add closes until the create has settled, and addTransaction returns
     at once while it is. */
  let creatingFromAdd = false;
  const REOPEN = 'reopen';

  /* Run the existing creation dialog for the field whose entry was picked, and
     answer the VALUE it created (for the dropdown to select), or null when
     nothing landed. All three creators already say why when they refuse; what
     none of them does is catch a write that throws (promptCreateCategory lets it
     out, and changing how categories are created is out of scope), so that is
     caught here and said, and the reader's entry comes back either way.

     The account is made with a bank account preselected, as the Transactions
     toolbar's own New account does: a statement's account is not a savings one. */
  async function createFor(key, typed) {
    creatingFromAdd = true;
    try {
      let made = null;
      if (key === 'label') made = typeof ctx.addAccount === 'function' ? await ctx.addAccount({ type: 'checking' }) : null;
      else if (key === 'cat') made = typeof ctx.promptCreateCategory === 'function' ? await ctx.promptCreateCategory() : null;
      else if (key === 'subcategory') made = typed.cat && typeof ctx.promptNewSubcategory === 'function' ? await ctx.promptNewSubcategory(typed.cat) : null;
      return createdValue(key, made);
    } catch (err) {
      toast(i18n.t('tx.add.createFailed', { error: (err && err.message) || err }), true);
      return null;
    } finally {
      creatingFromAdd = false;
    }
  }

  /* Add transaction. Opens the dialog, and reopens it for as long as the reader
     keeps leaving it to create something (addTransactionOnce says REOPEN). */
  async function addTransaction() {
    if (creatingFromAdd) return;
    while ((await addTransactionOnce()) === REOPEN) { /* Add closed for a create; the draft is waiting */ }
  }

  async function addTransactionOnce() {
    /* The row is typed against the book on screen; a switch while the form is
       open must not file it in the next one (afterDialog). */
    const op = opWriterOf(ctx, { book: true });   // bound to the BOOK, not the exact load: this only creates from what is typed (io.js opWriter({ book: true }))
    const labels = [...new Set([
      ...S.accounts.map(a => a.tx_label || a.name),
      ...Object.values(S.txFiles).map(f => f.label)])].sort();
    if (!labels.length) {
      /* No account to file under. Add used to stop here with a message and send
         the reader off to make one. It now leads with making one: straight into
         the New account dialog, and Add opens once there is an account. Not an
         Add whose Account dropdown holds only the create entry -- a one-entry
         <select> cannot fire `change`, so nothing could pick it, and a form that
         can never be confirmed is no place to start. Nothing has been typed, so
         going to the creation first loses nothing; cancel ends it, as any
         cancelled dialog does. Without the account dialog on the ctx (a page
         mounted without the Accounts view) the old message stands. */
      if (typeof ctx.addAccount !== 'function') return toast(i18n.t('tx.add.noAccount'), true);
      const made = await createFor('label', {});
      if (!made || op.replaced()) return;
      addDraft = draftAfterCreate(addDraft || {}, 'label', made);
      return REOPEN;
    }
    const draft = addDraft;
    addDraft = null;
    const kept = (key, fallback) => (draft && draft[key] != null ? draft[key] : fallback);
    const r = await askFields(app, i18n.t('tx.add.title'), [
      { key: 'date', label: i18n.t('tx.field.date'), type: 'date', value: kept('date', defaultAddDate()) },
      { key: 'desc', label: i18n.t('tx.field.desc'), type: 'text', placeholder: i18n.t('tx.field.descPlaceholder'), value: kept('desc', undefined) },
      { key: 'label', label: i18n.t('tx.field.account'), type: 'select', options: labels,
        value: draft && labels.includes(draft.label) ? draft.label : ($('#txAccount').value || labels[0]),
        create: { label: i18n.t('tx.add.newAccount') } },
      { key: 'dir', label: i18n.t('tx.field.direction'), type: 'select', value: kept('dir', 'out'), options: [
        { value: 'out', label: i18n.t('tx.dir.out') }, { value: 'in', label: i18n.t('tx.dir.in') }] },
      { key: 'amount', label: i18n.t('tx.field.amount'), type: 'number', placeholder: '0.00', desc: i18n.t('tx.field.amountDesc'), value: kept('amount', undefined) },
      { key: 'cat', label: i18n.t('tx.field.category'), type: 'select', options: [
        { value: '', label: i18n.t('tx.field.none') }, ...S.categories.map(c => ({ value: c.name, label: c.name }))], value: kept('cat', ''),
        create: { label: i18n.t('tx.add.newCategory') } },
      /* ADR-0010: under Category, empty and disabled until a category that has
         subcategories is chosen — and only in a book that uses them at all. */
      ...(bookUsesSubcategories(S.categories, allRows()) ? [{
        key: 'subcategory', label: i18n.t('tx.field.subcategory'), type: 'select', follows: 'cat', value: kept('subcategory', ''),
        // The table's own entry, reused verbatim (slice 1 left it out of this dialog).
        create: { label: i18n.t('tx.subcategory.new') },
        optionsFor: catName => {
          const none = { value: '', label: i18n.t('tx.field.none') };
          return catName ? [none, ...subcategoryNamesFor(catName).map(n => ({ value: n, label: n }))] : [none];
        },
      }] : []),
      { key: 'note', label: i18n.t('tx.field.note'), type: 'text', placeholder: i18n.t('tx.field.notePlaceholder'), value: kept('note', undefined) },
    ], { validate: checkNewTransaction });
    if (!r) return;
    /* A create entry was picked: Add has closed with what was typed. Run the
       creation on its own, then reopen. Nothing is validated or written here --
       the form was left, not submitted.

       If the book changed meanwhile the draft is dropped, not kept the way a
       refused entry's is: that one is kept for the SAME book's next Add, and
       this was typed for a book that is no longer on screen -- its account and
       category names would be offered by nothing in the new one. The creation
       dialogs have already refused to write into it (and said so). */
    const picked = pickedCreate(r);
    if (picked) {
      const typed = typedValues(r);
      const made = await createFor(picked, typed);
      if (op.replaced()) { renderTransactions(); return; }
      addDraft = draftAfterCreate(typed, picked, made);
      return REOPEN;
    }
    if (afterDialog(op)) { addDraft = r; return; }
    const bad = checkNewTransaction(r);
    if (bad) return toast(bad.message, true);
    const date = r.date.trim();
    const desc = r.desc.trim();
    // txSegment, not safeSeg: the key below and the path further down must be
    // the same string, and an existing folder keeps its on-disk name.
    const label = txSegment(r.label);
    let amount = normalizeAmount(r.amount);
    amount = parseFloat((r.dir === 'in' ? Math.abs(amount) : -Math.abs(amount)).toFixed(2));

    const month = date.slice(0, 7);
    const key = `${label}/${month}`;
    const row = { date, desc, cat: r.cat, amount, excluded: false, note: (r.note || '').trim() };
    /* Through the one door, so a subcategory with no category is never written:
       a row with none cannot have one. */
    if (r.subcategory) setRowCategory(row, r.cat, r.subcategory);
    const TX_FM = 'tags: [finance, finance/budget, finance/budget/transactions]';
    // Write first, then mirror into S.txFiles — memory never models a row the
    // disk doesn't have. serializeTxFile gets a cloned rows array (concat), so
    // a failed write leaves the live model untouched.
    const existing = S.txFiles[key];
    if (existing && existing.dirty) {
      addDraft = r;
      return toast(i18n.t('tx.add.dirty', { file: txFileRel(label, month) }), true);
    }
    if (beingImported(key)) {
      addDraft = r;
      return toast(i18n.t('imp.err.busy'), true);
    }
    const fileModel = existing
      ? { ...existing, rows: existing.rows.concat([row]) }
      : { label, month, rows: [row], dirty: false, fmRaw: TX_FM };
    try {
      await op.writeFile(txFileRel(label, month), serializeTxFile(fileModel));
    } catch (err) {
      return toast(i18n.t('tx.err.save', { error: err.message || err }), true);
    }
    if (!S.txFiles[key]) S.txFiles[key] = { label, month, rows: [], dirty: false, fmRaw: TX_FM };
    S.txFiles[key].rows.push(row);
    renderTransactions();
    /* The row just added, named as the flow it is and in its account's own
       symbol (rowFlow) — the form the table it lands in prints it in.

       And, when it will NOT move the balance, the reason. reconcile() takes
       every row dated on or before an account's confirmation date as already
       inside that figure, so a coffee logged today against a balance typed
       this morning changes nothing on the Accounts page — the exact surprise
       in GitHub discussion #124 ("Why transactions don't lower balance?").
       This is the one moment the app knows the row is new rather than one a
       confirmation absorbed, so it is the moment to say so; the Accounts
       drawer says it again for rows already on file. Not the red `bad`
       toast: the row WAS added, and this is a note about it, not a failure. */
    const acct = typeof ctx.accountForLabel === 'function' ? ctx.accountForLabel(label) : null;
    const counted = !(acct && ISO_DATE.test(acct.balance_updated || '') && date <= acct.balance_updated);
    toast(i18n.t('tx.add.done', { amount: rowFlow(amount, { label }), account: label, month })
      + (counted ? '' : i18n.t('tx.add.beforeBalance', { account: acct.name, date: ctx.dateText(acct.balance_updated) })));
  }

  /* Guarded per-file, deliberately not around the whole loop-plus-learn: a
     rejected write used to be an UNHANDLED rejection — nothing caught it, so
     nothing told the user their save had failed. That was the whole bug, not
     a marking one: `f.dirty = false` only ever runs AFTER its own write
     resolves, so a file already written before the failure was correctly
     clean, and a throw stops a for-loop at the failing iteration, so every
     file after it was simply never reached and stayed exactly as dirty as it
     already was. The catch here does not fix a dirty-flag bug that never
     existed; it turns the silence into a toast and a controlled stop, so the
     file that actually failed is visible and a retry knows where to resume.
     clearSaveButton() and the success toast are skipped on that path since
     the button must stay lit while any file is still unsaved. */
  async function saveTransactions() {
    let n = 0;
    /* Not while an import, or its Undo, is writing one of these months
       (import.js importWriting): memory does not have that month's new rows yet,
       and this write would land after the import's and take them out of the
       file. Nothing is written and nothing is lost: the edits stay unsaved
       and the button stays lit. */
    if (Object.entries(S.txFiles).some(([key, f]) => f.dirty && beingImported(key))) {
      return toast(i18n.t('imp.err.busy'), true);
    }
    /* One load for the whole save: the files are this load's objects, and a
       reload committing between two writes must not send the next one into
       the book that is open by then. */
    const op = opWriterOf(ctx);
    try {
      for (const f of Object.values(S.txFiles)) {
        if (!f.dirty) continue;
        await op.writeFile(txFileRel(f.label, f.month), serializeTxFile(f));
        f.dirty = false; n++;
        /* Written: its edits are on disk, so they are no longer waiting. */
        for (const r of f.rows) editedRows.delete(r);
        removedByFile.delete(f);
      }
    } catch (err) {
      syncUnsaved();
      /* Files already written are no longer waiting: the phone ledger's edited
         marks come off their rows (a table has none to clear). */
      if (phoneLayout()) renderTransactions();
      // n===0 is the likeliest failure — a dirty batch saves in file order, so
      // the earliest file is the one most likely to still be locked or
      // mid-sync — and it gets its own key rather than saveMany's count:0
      // form: no count to state, so no language-specific zero handling
      // (French's ZERO_IS_SINGULAR rule) to get wrong.
      return toast(n
        ? i18n.t('tx.err.saveMany', { count: n, error: err.message || err })
        : i18n.t('tx.err.saveNone', { error: err.message || err }), true);
    }
    let learned = 0, updated = 0;
    if (pendingLearns.size || pendingSubs.size) {
      /* Only what still stands. pendingLearns is written when a category is
         picked and nothing ever took a pair back out when the pick was later
         undone by a route that does not pass through the picker: "Reload from
         disk" (the row is uncategorised again), a bulk re-categorise of the
         search (the row now says something else), a deleted row. Each of those
         left a rule the reader had already thrown away to be taught on the
         next Save, and the next statement import then filed that merchant
         under it (2026-11-16 audit). A pair is a rule the reader stands behind
         only while a live row of this load carries that description in that
         category right now; the rest are dropped without a word. Checked here,
         at the one moment the pairs become rules, rather than at every route
         that can change a row — a new route cannot forget to call it. */
      const standing = new Set();
      for (const f of Object.values(S.txFiles || {})) {
        for (const r of f.rows) {
          if (!r.cat) continue;
          standing.add(`${r.cat}\u0000${r.desc}`);
          const sub = subcategoryOf(r);
          if (sub) standing.add(`${r.cat}\u0000${r.desc}\u0000${sub}`);
        }
      }
      /* A pair is the category the reader picked and, when they picked one, the
         subcategory — each held to the same test. A row that arrived
         categorised has no category pick, so a subcategory pick brings its row's
         own category (`sp.cat`); a subcategory the rows no longer carry is
         dropped from the pair, and a pair left with nothing the reader added is
         not a pair at all. */
      const pairs = [];
      for (const desc of new Set([...pendingLearns.keys(), ...pendingSubs.keys()])) {
        const picked = pendingLearns.get(desc), sp = pendingSubs.get(desc);
        const cat = picked !== undefined ? picked : sp && sp.cat;
        if (!cat || !standing.has(`${cat}\u0000${desc}`)) continue;
        const sub = sp && sp.cat === cat && standing.has(`${cat}\u0000${desc}\u0000${sp.sub}`) ? sp.sub : '';
        if (picked === undefined && !sub) continue;
        pairs.push(sub ? { desc, cat, subcategory: sub } : { desc, cat });
      }
      /* With what the learn UPDATED, said (ADR-0010 section 5): a later save of
         the same description with another subcategory changes a rule the file
         already held, and a change to the reader's own file is not made without
         a word. A ctx without it — a test that mounts this view alone — learns
         as before and has nothing to say. */
      if (pairs.length) {
        const res = typeof ctx.learnRulesWithCorrections === 'function'
          ? await ctx.learnRulesWithCorrections(pairs, op)
          : { added: await learnRules(pairs, op), updated: 0 };
        learned = res === null || res.added === null ? null : res.added;
        updated = res ? res.updated || 0 : 0;
      }
      /* Cleared either way: null means the state was replaced while this save
         was writing (another book, or the same one re-read), and these pairs
         were read off rows of a load nobody is looking at — keeping them for
         the next Save could teach them to another book. Said, not dropped. */
      pendingLearns.clear();
      pendingSubs.clear();
    }
    clearSaveButton();
    syncUnsaved();
    /* The ledger draws `is-edited` (the 3px edge and its sr-only text) from
       editedRows when it renders, and nothing else redraws it: without this the
       rows kept saying "unsaved" after the save that wrote them. The table has no
       such mark, so only the phone layout redraws. */
    if (phoneLayout()) renderTransactions();
    toast(i18n.t('tx.saved', { count: n })
      + (learned ? i18n.t('tx.savedLearned', { count: learned }) : '')
      + (updated ? i18n.t('tx.savedRuleUpdated', { count: updated }) : '')
      + (learned === null ? '. ' + i18n.t('tx.savedNotLearned') : ''));
  }

  /* Write the current selection out as four files: CSV for a spreadsheet,
     markdown for reading and for Obsidian's own Export to PDF.

     Into the vault rather than a browser download. An <a download> with a blob
     URL is unreliable inside Obsidian's iOS WebView, and this plugin ships with
     isDesktopOnly:false — a button that works on the desktop and quietly does
     nothing on a phone is worse than no button. Writing a file behaves the same
     everywhere, reuses the containment-guarded writeFile, and leaves the result
     somewhere the vault's own sharing can pick it up.

     Refuses while there are unsaved edits. Exporting the in-memory rows would
     produce a file that matches neither the vault nor what the reader is about
     to save, and the disagreement would only surface later, in a spreadsheet,
     with nothing to explain it. */
  /* io.js destinationProblem's answer, in the Report's own words for the three
     reasons that are not about what is written (views/report.js's
     folderProblem shows the same sentences under its field) — and its own
     for the managed folder: the Report's says "a report saved here would be
     read back in", about a document this click never makes (2026-10-14
     audit, L4a-11). */
  function destinationReason(p) {
    if (p.kind === 'traversal') return i18n.t('report.field.folderTraversal');
    if (p.kind === 'configDir') return i18n.t('bx.problem.configDir', { folder: p.folder });
    if (p.kind === 'hidden') return i18n.t('bx.problem.hiddenFolder', { folder: p.folder });
    return i18n.t('tx.export.folderManaged', { folder: p.folder });
  }

  /* `path` as the vault already spells it, when a file differing only by case
     is there.

     macOS and iOS resolve paths case-insensitively; Obsidian's index does
     not. An "exports/Transactions Whole history.csv" from an earlier export
     IS the file "Exports/Transactions Whole history.csv" names on those
     devices, and the dialog below says so (vaultPathTaken folds case) — but
     writeVaultFile missed the index's exact key, called vault.create, and
     Vault.create (app.js 1.13.7) asks the ADAPTER whether the path exists,
     case-insensitively there, and throws "File already exists.": the reader
     agreed to a replacement and got "Could not write the export"
     (2026-10-14 audit, L4a-06). Asked only when vaultPathTaken says the path
     is used and the exact key is not; Obsidian's own
     getAbstractFileByPathInsensitive does the finding, and an Obsidian
     without it keeps the path as asked (the dialog still names it).

     exporter.js's onDiskPath does the lookup, shared with
     views/budget-export.js and views/report.js. */
  const onDisk = path => onDiskPath({ app, fileAtVaultPath: ctx.fileAtVaultPath, vaultPathTaken: ctx.vaultPathTaken }, path);

  async function exportTransactions() {
    if (Object.values(S.txFiles).some(f => f.dirty)) {
      return toast(i18n.t('tx.export.dirty'), true);
    }
    const { rows, range, fileRange, filters, names } = filteredRows();
    if (!rows.length) return toast(i18n.t('tx.export.empty'), true);

    /* Ask where, every time, with last time's answer prefilled.

       A folder INSIDE THE VAULT, not an OS save dialog. Obsidian's API has no
       cross-platform file picker; reaching Electron's showSaveDialog would mean
       a Node API in src/ and a button that silently does nothing on the phone
       this plugin ships to. Once the file is in the vault, the OS share sheet
       and the desktop file manager can both take it from there.

       Asked rather than assumed even when the answer is remembered: an export
       overwrites whatever it wrote last time, and a silent overwrite of a file
       someone has since edited is not something a toast can undo. */
    const answer = await askFields(app, i18n.t('tx.export.title'), [{
      key: 'folder',
      label: i18n.t('tx.export.folder'),
      desc: i18n.t('tx.export.desc', { count: rows.length, range, cats: S.categories.length }),
      value: plugin.settings.exportFolder || 'Exports',
      placeholder: 'Exports',
    }]);
    if (!answer) return;                       // cancelled — say nothing, do nothing

    /* Named after the active filters as well as the range — see exportPaths. */
    const named = exportPaths(fileRange, answer.folder, names);
    /* Refused BEFORE the first write, for the reasons the Report and the
       budget export already refuse (2026-10-07 audit, TX-EXPORT-DEST). This
       export had none of them: into <budget>/Categories the next vault load
       read the exported .md files back as two new categories (the same for
       Accounts, Plans, Notes, Transactions — the 2026-08-29 M1 shape), and
       into .obsidian/plugins/budget-app it wrote four files the file
       explorer never shows — each with a success toast, and the folder then
       remembered as the default. io.js's destinationProblem is the one check
       every export shares (case-folded, NFC, ".." refused rather than
       rebased); asked of the folder as TYPED, because exportPaths drops a
       ".." segment and so cannot be what is checked, and of the folder the
       files would land in. */
    const problem = ctx.destinationProblem(answer.folder) || ctx.destinationProblem(named.dir);
    if (problem) return toast(destinationReason(problem), true);
    /* Each file at the spelling the vault already has it under (onDisk), so
       the dialog below names the file that will really be replaced and the
       write modifies it instead of asking Obsidian to create a second one. */
    const paths = { ...named, txCsv: onDisk(named.txCsv), txMd: onDisk(named.txMd),
      catCsv: onDisk(named.catCsv), catMd: onDisk(named.catMd) };
    /* An export REPLACES what is at its paths — that is its contract, and what
       someone who has just fixed a category and exported again wants. It is
       also how the reader's own Household/Categories.md was overwritten with
       nothing but a success toast. So the files already there are named, and
       nothing is written until the reader agrees — the budget export lists
       the same thing in its dialog, in the same words. Asked the way the
       filesystem answers (io.js vaultPathTaken: case-folded, NFC), because
       `exports/` and `Exports/` are one folder on the phone this ships to. */
    const taken = [paths.txCsv, paths.txMd, paths.catCsv, paths.catMd].filter(p => ctx.vaultPathTaken(p));
    if (taken.length) {
      const go = await confirmModal(app, {
        title: i18n.t('tx.export.title'),
        message: i18n.t('bx.replaces', { count: taken.length, files: taken.join(', ') }),
        confirmText: i18n.t('bx.go'),
        cancelText: i18n.t('bx.cancel'),
      });
      if (!go) return;
    }
    /* nowLocalMinute(), not `new Date().toISOString()` — the same M3 fix
       views/report.js took in the 2026-08-29 audit, applied to the OTHER
       document this app writes a `generated:` stamp into. toISOString() is
       UTC: an export made at 06:18 SAST stamped itself "04:18", and east of
       Greenwich that is the wrong CALENDAR DAY, not merely the wrong hour —
       in the frontmatter and in the only line telling a reader how old the
       file in front of them is. dates.js exists to hold that rule once; see
       its own header. */
    const generated = nowLocalMinute();
    let written;
    try {
      /* The open BOOK decides whether the exports carry a Subcategory column
         (ADR-0010 section 6), not the filtered rows being written: a filter that
         leaves none carrying one must not change the file's shape. One answer
         for both files. */
      const withSub = bookUsesSubcategories(S.categories, allRows());
      written = await writeVaultFile(paths.txCsv, withBom(transactionsCsv(rows, rowSymbol, { subcategory: withSub })));
      /* The SAME rowSymbol both files resolve through, injected rather than
         stamped onto copies of the rows. It used to be stamped as `_symbol`
         here for the markdown while the CSV called rowSymbol directly — one
         fact with two spellings, which is how the markdown row template came
         to be missing the Currency cell the CSV was already writing. One
         resolver, handed to both writers. */
      await writeVaultFile(paths.txMd, transactionsMarkdown(rows,
        { range, filters, generated, household: S.settings.currency, env: ctx.ledgerEnv(), subcategory: withSub }, rowMoney, rowSymbol));
      await writeVaultFile(paths.catCsv, withBom(categoriesCsv(S.categories)));
      await writeVaultFile(paths.catMd, categoriesMarkdown(S.categories, generated));
    } catch (e) {
      console.error('Budget: export failed', e);
      return toast(i18n.t('tx.export.failed'), true);
    }
    /* Remembered only after a write actually succeeded. Storing the typed value
       up front would leave a destination that failed prefilled as the default
       for every future export. */
    if (plugin.settings.exportFolder !== paths.dir) {
      plugin.settings.exportFolder = paths.dir;
      // Guarded like every other write in this app: a rejected saveSettings()
      // used to be an unhandled rejection. The export itself already landed —
      // four real vault writes, above, none of them guarded by this branch —
      // so only remembering the folder for next time failed, and the export's
      // own success toast below must still be the last word on screen.
      try {
        await plugin.saveSettings();
      } catch (e) {
        toast(i18n.t('settings.err.save', { error: e.message || e }), true);
      }
    }
    toast(i18n.t('tx.export.done', { count: rows.length, cats: S.categories.length, path: written.split('/').slice(0, -1).join('/') }));
  }

  // filteredRows, published for the same reason syncOptions is above: so a
  // test can drive the REAL row-ordering function instead of a hand-written
  // mirror of its sort (tests/transactions-sort-order.test.cjs).
  /* deleteTransaction is published alongside splitTransaction so a test can
     drive the REAL function. unsplitTransaction stays internal-only: no test
     ever exercised it through ctx, so it never earned a place here. Checked
     against the flat namespace before publishing — ctx.provide throws at mount
     on a collision, so a name only fails on the device. */
  /* The phone layout (views/tx-phone.js). Built here, after every function it
     is handed is defined; it is used only at render time. */
  const phoneUi = createTxPhone(ctx, {
    amountParts, splitChipInfo, categoryControl, noteInput, excludedCell, splitButton, copyButton, deleteButton, returnedButton,
    touch, unreadableWhy, rowFlow, lazyCatSelect, syncPhone,
    rerender: () => renderTransactions(),
    isEdited: r => editedRows.has(r),
    bulkCatButton: () => bulkCatBtn,
  });
  phoneUi.wire();

  ctx.provide({ renderTransactions, serializeTxFile, saveTransactions, addTransaction, splitTransaction,
    copyTransaction, deleteTransaction, deleteFilteredTransactions, categoriseFilteredTransactions,
    exportTransactions, syncOptions, filteredRows, setTxInBudgetOnly, ruleReach });
};
