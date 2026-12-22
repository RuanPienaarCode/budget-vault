'use strict';
/* Headless read API — app.plugins.plugins['budget-app'].api.

   Built for a SIBLING plugin (Vista's dashboard card today) that wants the
   Dashboard hero's own "left to spend" figure without re-deriving it from the
   vault files itself. A second reader of Settings.md/Categories/Budgets/
   Transactions is exactly the defect this repo keeps finding under a new
   name — "two figures derived by different rules" — so this module builds NO
   arithmetic of its own beyond the lines the Dashboard hero itself does
   (views/dashboard.js's renderHero): `available = bud.spend - used.spent`,
   and its no-budget test `noBudget = !(S.budgets[S.period] || []).length`.
   Everything else is periodFigures(p) (figures.js), read here exactly as the
   hero reads it. Those two lines are RE-SPELLED here, not shared — renderHero
   computes both inline — so a change to either in the hero (#85 included)
   has to be made here as well. tests/api.test.cjs holds the subtraction to
   periodFigures; tests/api-no-budget.test.cjs holds the no-budget test to the
   rendered hero, so a hero that moves without this file goes red there.

   THE CONTRACT (apiVersion 2)
     Version 2 is ADDITIVE over version 1 (ADR 0009 rule 6, issue #169): every
     name, shape and guarantee below that is not marked "v2" is what a version 1
     consumer — Vista's card — was written against, and reads exactly as
     before. A consumer that wants the books surface tests `apiVersion >= 2`;
     one that does not care never needs to.

     currentPeriod() resolves to exactly one of:
       null              the budget folder is not set up (no Settings.md and no
                         Categories/ — main.js's hasBudgetData()). Decided by
                         two path lookups; no file is read. A consumer does
                         whatever it would do without this plugin.
       { locked: true }  the privacy splash is on and has not been opened this
                         session. Nothing else, and NOTHING is read from the
                         vault to produce it (THE PRIVACY LOCK, below). A
                         consumer says it is locked; it must NOT fall back to
                         reading the budget files itself, or the lock hides
                         nothing.
       the figure        { start, end, asOf, label, budgeted, spent, left,
                           noBudget, over, currency, notes, book }
                         noBudget is true when the period has no budget rows —
                         the hero then reads "New period — nothing budgeted
                         yet" over what was spent — and `left` is null (there
                         is no budget for anything to be left of), while
                         budgeted (0) and spent still say what is known. Up to
                         1.49 there was no noBudget and left was −spent, which
                         Vista printed as "Over budget R X".
                         notes are the qualifier lines the hero prints beside
                         this figure — strings, one per printed line, in the
                         hero's order, in the household's language (HERO
                         NOTES, below).
                         book (v2) is { folder, label } — the BOOK the figure
                         is for, named as books() names it (BOOKS, below). A
                         vault can hold several books with one open per
                         device, so "R 1 200 left" with no name on it is
                         ambiguous the moment a bookkeeper has switched
                         client: a card that printed it under the wrong
                         heading would quote one client's budget as another's.
                         The null and { locked: true } shapes carry no book
                         and are unchanged.
     onChange(cb) → unsubscribe. cb() takes no arguments; re-read with
       currentPeriod(). Called after a change under the budget folder has been
       reloaded, and whenever the lock opens or closes. Never for a read the
       consumer made itself, never for a file change while locked (there is
       nothing it could be shown), never after this plugin has unloaded.
       (v2) Also once after a successful setActiveBook(): a switch is not a
       vault event, so the watcher that normally says "something changed"
       would never fire, and a card left showing the previous book's figure is
       the exact failure the switch exists to avoid. main.js switchBook() tells
       the subscribers itself, after the views have reloaded, so the figure a
       callback re-reads is the new book's. Once per switch, and not at all for
       a switch to the book that is already open.

     books() (v2) resolves to exactly one of:
       { locked: true }  the privacy splash is on and not opened this session.
                         Nothing is read to produce it — it is decided BEFORE
                         any file is looked at, as currentPeriod()'s is: a
                         book's label is usually a client's name, and the
                         splash promises that nothing is on show.
       [ { folder, label, active } ]
                         every book, the home book first, then the listed ones
                         in list order; exactly one has active: true — the book
                         currentPeriod() answers for. Single-book mode (no
                         list, the state every vault was in before 1.59) is ONE
                         entry, the home book, active: true, so a consumer need
                         not special-case "no books", only "one book".
                         `folder` is the vault-relative path in the form
                         setActiveBook() takes back ('' for a book at the vault
                         root): treat it as an opaque key and hand it back
                         unchanged. `label` is the string the in-app switcher
                         shows (BOOKS, below).
       A Promise, as currentPeriod() is: the home book's name is a file read
       (its Settings.md), so it could not honestly be synchronous.

     setActiveBook(folder) (v2) resolves to exactly one of:
       { ok: true }
       { ok: false, reason: 'unknown' | 'dirty' | 'locked' }
       main.js switchBook()'s own return, verbatim — the refusals live there
       once, this file adds none, and it is the same function the top-bar
       switcher calls. 'unknown': not a book (or a listed book whose folder has
       gone); 'dirty': a Budget view holds unsaved edits, which a switch would
       carry into another client's files; 'locked': the splash is up. It never
       throws for any of the three, and a refusal leaves the open book, the
       stored choice and the unsaved edits as they were. Take folders from
       books() rather than guessing them: an unlisted folder is 'unknown'
       however much it looks like a book. The switch is per DEVICE
       (vault-scoped local storage) and never rewrites the home book, so it
       does not follow the user to another device — the difference from what a
       sibling plugin used to do, writing settings.budgetFolder and calling
       reload() on the view (discussion #154).
       On a plugin that has UNLOADED it resolves { ok: false, reason: 'unknown' }
       and does nothing: a stale reference to an instance Obsidian has let go
       of must not write a device key or reload views that are gone. 'unknown'
       is the closest of the three truths — "there is no such book here" — the
       same choice switchBook() makes when it cannot store the key, and it
       keeps a consumer's refusal handling to the three reasons it already has.

   BOOKS (v2)
     The labels are NOT derived here. src/books.js bookChoices() is what the
     top-bar switcher renders from, and books(), the figure's `book` and the
     switcher all call it with the same inputs — the settings' list, the home
     folder, the home book's household name (plugin.homeBookName(), asked only
     when the list does not already name the home book, as controller.js's
     applyBooks asks it) and the open folder — so a book is called one thing
     everywhere. A second labelling rule here would be "two figures, two rules"
     under a new name, and it would show: bookChoices suffixes a repeated label
     with its folder ("Acme (Clients/Acme)"), so a re-derivation that left the
     suffix out would print a card heading the switcher disagrees with.

   THE PRIVACY LOCK
     settings.privacy.desc promises "Nothing is read from the vault until you
     tap", and wiz.finish.privacy "nothing is on show if someone glances at
     your vault". The Budget view kept both. This API kept neither until the
     2026-10-07 audit: with the splash on and the gate never opened it read
     every file in the budget folder and handed Vista's card left, budgeted,
     spent and the over-budget categories. The gate's own state is per view
     (controller.js's `locked`), and there may be no view at all, so the API
     reads a PLUGIN-level session flag instead:
       plugin.budgetUnlocked — false at load (main.js onload). True once a gate
         is opened (controller.js unlockGate → main.js setBudgetUnlocked).
         False again when a gate closes (lockGate — which is also what a newly
         opened view and the setting being switched on run); the moment
         Obsidian goes to the background, even with no Budget view open (the
         listener in buildApi — the splash's copy says "again whenever Obsidian
         goes to the background", and closing the view is not leaving the
         app); and whenever the splash setting is off, so switching it back on
         starts locked, as a freshly opened view does, rather than inheriting
         a tap from before.
     locked = settings.privacyLock && !plugin.budgetUnlocked. Every change of
     it notifies subscribers, so a figure already on a consumer's screen is
     re-read and replaced. A read in flight when the lock closes hands back
     { locked: true }, not the figure it was computing. The setting reaches
     this module through main.js saveData(), the one writer both of
     Obsidian's settings paths share (1.13's declarative tab never calls
     saveSettings()).

   HERO NOTES
     The hero prints up to six qualifiers beside its figure: set-aside, the
     assume-spent provision and netted refunds on one line, then what is dated
     later this period, what left an earmarked fund, and the foreign accounts
     held out. This file used to build `notes` from its own copy of the last
     one only, under a comment reading "Today that is exactly one" — so on the
     committed synthetic household the hero said "R 2 000 for savings ·
     includes R 500 already spent" and "R 1 500 more went out of your funds
     (1 transaction), which this budget does not count", and the API said
     nothing at all (2026-10-07 audit): Vista's "spent" carried a R 500
     provision with no word about it. Now both read ONE builder,
     heroQualifiers() in views/dashboard.js, and this file only groups its
     list into lines the way renderHero does — the parts of one line joined
     with ' · ' (renderHero's subLine, and its foreign note). That grouping is
     the third re-spelled line; tests/api-hero-caveats.test.cjs holds the
     notes to the hero as RENDERED over every committed fixture, so a hero
     that regroups its lines without this file goes red there.

   No view required. mountApp() in controller.js parses a DOM shell and wires
   every page's render/save handlers onto it — necessary for the UI, useless
   weight for a read-only figure. What periodFigures needs is five modules
   that touch no DOM at all: io (vault access), period (period maths +
   periodSummary/budgetTotals), load (loadVault), trend-math (periodFigures'
   own `trend` field reads periodSpend) and figures itself. Their registration
   order below is the same one controller.js uses, for the reason its own
   comment gives: "reordering these silently produces 'x is not a function' a
   whole screen away from the cause."

   views/dashboard.js is required for heroQualifiers alone — a pure export,
   not registerDashboard, which is never called here. Requiring it costs
   nothing in the plugin: main.js requires view.js (→ controller.js → every
   view) before this file, so the module is already evaluated by the time
   this line runs. Its module scope touches no DOM — tests/api.test.cjs
   requires this file in bare node, with no `document` at all. */

const registerIo = require('./io');
const registerPeriod = require('./period');
const registerLoad = require('./load');
const registerTrendMath = require('./trend-math');
const registerFigures = require('./figures');
const { heroQualifiers, heroFacts } = require('./views/dashboard');
const { formatAmount } = require('./currency');
const { localeFor } = require('./locale');
const books = require('./books');
const i18n = require('./i18n');

/* The S.settings defaults doLoadVault() relies on already being there before
   it starts patching individual keys off Settings.md's frontmatter — most
   keys are assigned unconditionally, but a few (month_start_day, currency)
   are only overwritten `if (fm.xxx)`, so a state that starts without a
   default disagrees with controller.js's mount the moment a hand-edited or
   pre-upgrade Settings.md omits one. Byte-identical to the literal inside
   controller.js's `const S = {…}` — tests/api-state-settings-parity.test.cjs
   holds the two together so this copy cannot drift from that one. */
const DEFAULT_STATE_SETTINGS = {
  month_start_day: 23, currency: 'R', country: 'za', language: 'en', input_mode: 'csv',
  period_days: 0, period_anchor: '', payday: 0, overspend_lag: 1, emergency_target_months: 6, miles_rate: 0.1,
  owners: [], groups: [], nonessential_groups: [],
};

/* A headless ctx: the same four register* modules controller.js mounts,
   assembled onto a bare object with no DOM and no view. `ctx.provide`
   mirrors controller.js's collision guard — two modules publishing the same
   name is a wiring bug worth throwing on here too, not a reason to drop it
   just because there is no shell to have wired wrong. */
function buildCtx(plugin) {
  const ctx = {
    plugin, app: plugin.app, vault: plugin.app.vault,
    S: { settings: { ...DEFAULT_STATE_SETTINGS } },
  };
  ctx.provide = obj => {
    for (const k of Object.keys(obj)) {
      if (k in ctx) throw new Error(`Budget API: ctx.${k} is already defined — two modules are publishing the same name.`);
    }
    Object.assign(ctx, obj);
  };
  registerIo(ctx);         // basePath, readFile, mdFilesUnder, subfoldersUnder, lastWriteAt, …
  registerPeriod(ctx);     // currentPeriod, periodTitle, periodSummary, budgetTotals, …
  registerLoad(ctx);       // loadVault — same slot controller.js gives it, before trend-math/figures
  registerTrendMath(ctx);  // periodSpend — periodFigures' own `trend` field reads it
  registerFigures(ctx);    // periodFigures
  return ctx;
}

/* True once Settings.md or a Categories/ folder exists under the configured
   budget folder — main.js's own `hasBudgetData()`, re-derived off the ctx
   rather than called on the plugin directly so this module has no dependency
   on main.js's shape, only on the io seam every writer already goes through. */
function configured(ctx) {
  return !!ctx.vault.getFileByPath(ctx.relPath('Settings.md'))
    || !!ctx.vault.getFolderByPath(ctx.relPath('Categories'));
}

/* Categories over budget for the period, most over first. One rule
   (money-flow.js's budgetRowStatus, read through figures.js's
   budgetVsActualRows) — not a second "is this row over" test. */
function overCategories(rows) {
  return rows.filter(r => r.over)
    .map(r => ({ category: r.cat, budgeted: r.budget, spent: r.actual }))
    .sort((a, b) => (b.spent - b.budgeted) - (a.spent - a.budgeted));
}

/* The hero's own formatter, for a ctx that has no view. controller.js's
   money() is currency.js's formatAmount(S.settings.currency, v, decimals,
   localeFor(S.settings.country)), the same function called here, so a figure inside a note reads exactly as it does on screen —
   "R 2 000", not "R2000" or "R 2,000". */
function moneyFor(ctx) {
  return (v, decimals = 2) => formatAmount(ctx.S.settings.currency, v, decimals, localeFor(ctx.S.settings.country));
}

/* The caveats the hero prints beside this figure, as the lines it prints
   them on (HERO NOTES, in the header). heroQualifiers() hands back the
   qualifiers in print order, each tagged with its `line`; the parts of one
   line are joined with ' · ', as renderHero joins them, and lines keep the
   order they first appear in. Through i18n, inside the builder, so every
   sentence is the household's own — the string the Dashboard is showing on
   screen, not a second English-only copy of it. */
function heroNotes(F, money, facts) {
  const order = [];
  const parts = new Map();
  for (const q of heroQualifiers(F, money, facts)) {
    if (!parts.has(q.line)) { parts.set(q.line, []); order.push(q.line); }
    parts.get(q.line).push(q.text);
  }
  return order.map(line => parts.get(line).join(' · '));
}

function buildApi(plugin) {
  let ctx = null;
  const subscribers = new Set();
  const ensureCtx = () => { if (!ctx) ctx = buildCtx(plugin); return ctx; };
  /* Set by the plugin's own unload (registered further down). Everything that
     could still run afterwards — a debounced reload, a deferred registration,
     a late subscriber, a lock change — checks it, so the unloaded instance
     reads nothing and calls nobody. */
  let unloaded = false;

  /* ---- one read per change ----
     A subscriber is told "re-read with currentPeriod()" by reloadAndNotify,
     right after that function has read the whole budget folder — and
     currentPeriod() then read the whole folder again, so every change cost
     two full reads (2026-10-07 audit, follow-up; hundreds of files a read on
     a real vault). So currentPeriod() reuses the reload that has just
     finished, and only while nothing can have made it out of date:
       - no change under the budget folder since that read BEGAN — a change
         arriving mid-read means the read may have missed it, so it is never
         reused at all;
       - no write of the session flag or of data.json since (syncLock) — the
         lock may have moved, or a setting the figure depends on, and nothing
         read before a lock change is served after it;
       - not unloaded;
       - and not for long: FRESH_MS of ELAPSED time (performance.now, which a
         changed device clock cannot move, and which a test's pinned Date does
         not freeze). Long enough for a subscriber that re-reads the moment it
         is told — Vista's card calls currentPeriod() synchronously inside its
         onChange callback — and short enough that a reader coming back later
         reads the folder, as every reader did before.
     `generation` counts the events that make a completed read out of date;
     `fresh` is { at, generation } for the reload that set it. Locked, nothing
     is read either way: a lock change has already cleared `fresh`, and
     currentPeriod() answers the lock before it would look. */
  const FRESH_MS = 1000;
  const elapsedMs = () => ((typeof performance !== 'undefined' && performance && typeof performance.now === 'function')
    ? performance.now() : Date.now());
  let generation = 0;
  let fresh = null;
  function outOfDate() { generation++; fresh = null; }
  /* …and only while the state that read left behind is still the OPEN book's
     (ADR 0009). A switch retires `fresh` through syncLock(), but a read that
     was already in flight when the switch landed belongs to the book it began
     in; serving it as fresh afterwards would answer for the wrong book. */
  const holdsOpenBook = () => {
    const lb = ctx && typeof ctx.loadedBook === 'function' ? ctx.loadedBook() : null;
    return !!lb && lb.folder === ctx.basePath();
  };
  const reusable = () => !!fresh && fresh.generation === generation && elapsedMs() - fresh.at <= FRESH_MS && holdsOpenBook();

  /* ---- the privacy lock (the header has the contract) ---- */
  const lockSetting = () => !!(plugin.settings && plugin.settings.privacyLock);
  const isLocked = () => lockSetting() && plugin.budgetUnlocked !== true;
  let lockedSeen = isLocked();

  /* Every subscriber, each on its own: a throwing one must not silence the
     rest, and an ASYNC one that rejects must not escape as an unhandled
     rejection — the try/catch this replaced only ever saw the promise, never
     its rejection (the audit's repro: one `async () => { throw … }`
     subscriber, one unhandled rejection per reload). Over a copy, so a
     callback that unsubscribes mid-loop changes nothing for the others. */
  function notify() {
    for (const cb of [...subscribers]) {
      try { Promise.resolve(cb()).catch(() => {}); } catch (e) { /* one bad listener must not silence the rest */ }
    }
  }

  /* Re-reads the lock and tells subscribers when it moved. Runs after every
     write of the session flag and of data.json (main.js saveData), so it has
     to be cheap and silent when nothing changed: saving the theme is not a
     lock event. With the splash setting off there is no gate session left to
     remember, so the flag is cleared — switching the setting back on then
     starts locked, as a freshly opened view does, instead of inheriting a tap
     from before it was switched off. */
  function syncLock() {
    /* Every write of the flag or of data.json, whether or not the lock moved:
       a settings change (the budget folder itself among them) can make a
       completed read out of date, and nothing read before a lock change is
       served after it (ONE READ PER CHANGE, below). */
    outOfDate();
    if (!lockSetting()) plugin.budgetUnlocked = false;
    const now = isLocked();
    if (now === lockedSeen) return;
    lockedSeen = now;
    if (!unloaded) notify();
  }
  function setUnlocked(open) {
    plugin.budgetUnlocked = open === true;
    syncLock();
  }

  /* Obsidian going to the background closes the session even when no Budget
     view is open to close its own gate: the view's listener (controller.js,
     the same `document.hidden && privacyLock` condition) only exists while a
     view does, so without this a gate opened, then a view closed, left the
     figure on Vista's card through every later trip to the background.
     Guarded like the watcher below — a bare-node host has no document and no
     registerDomEvent. */
  if (typeof document !== 'undefined' && typeof plugin.registerDomEvent === 'function') {
    plugin.registerDomEvent(document, 'visibilitychange', () => {
      if (document.hidden && lockSetting()) setUnlocked(false);
    });
  }

  /* One of the two places onChange fires (the other is a change of lock,
     syncLock above): after a reload this module itself decided to run (the
     vault watcher below, or a direct call in tests). currentPeriod() below
     reads the folder on every call too — always-fresh over cached-and-maybe-
     stale — except straight after this reload, which it reuses (ONE READ PER
     CHANGE, above); it never notifies: a subscriber asking "did anything
     change" would otherwise hear about its own read. Nobody listening,
     locked, or unloaded: nothing is read, because nothing could be shown. */
  async function reloadAndNotify() {
    if (unloaded || !subscribers.size || isLocked()) return;
    const started = generation;
    fresh = null;   // the state is about to be rebuilt; nothing is served from it mid-read
    await ensureCtx().loadVault();
    if (unloaded || isLocked()) return;   // unloaded or locked while reading: nothing to tell
    if (generation === started) fresh = { at: elapsedMs(), generation };
    notify();
  }

  /* ---- the vault watcher ----
     Real vault, real watcher — guarded so a harness vault with no `.on` (bare
     node tests, and any future non-Obsidian host) skips registration rather
     than throwing. Scoped to the budget folder and debounced 800ms, the same
     window controller.js's own watcher uses for the same reason: a sync
     client delivers a folder's files as a burst of individual events, not
     one. There is deliberately NO ctx.lastWriteAt() guard here: controller.js
     skips the view's own saves because the view already holds that state, but
     this ctx is a separate one that has not seen the write — a subscriber must
     hear about a save made in the Budget view.

     Registered on the FIRST subscriber, not in onload. In onload it ran on
     every install whether or not anything ever subscribed, and one change
     under the budget folder re-read the whole folder 800ms later for no
     listener at all (the 2026-10-07 audit: every file in the budget folder,
     hundreds of reads on a real vault, with the lock on and no view open). And registered inside onLayoutReady, because
     Obsidian's own typings for Vault.on('create') say it also fires for every
     existing file while the vault first loads, unless the handler is
     registered inside Workspace.onLayoutReady — a full re-read per launch.
     registerEvent after onload is still undone at unload: Component.register
     only queues the undo (Obsidian 1.13.7 app.js). With every subscriber gone
     the handlers stay registered but schedule nothing. */
  let timer = null;
  let watching = false;
  function scheduleReload() {
    clearTimeout(timer);
    timer = setTimeout(() => { timer = null; reloadAndNotify().catch(() => {}); }, 800);
  }
  /* Is this path the budget folder or under it? Both ends of a rename are
     asked: Obsidian's 'rename' hands over the file at its NEW path and the
     path it HAD, and only the new one was checked here — so an account file
     moved out to an archive folder, or a month file dragged away, left the
     budget without anything hearing it, and a sibling's card kept a figure
     that file had been part of (2026-10-07 audit, follow-up). */
  function underBudget(path) {
    if (typeof path !== 'string' || !path) return false;
    /* io.js bookOwns — the one spelling the Budget view's watcher uses too
       (controller.js fsChangeInBudget). The prefix that stood here could not
       see a book at the vault root, whose base is '/': a sibling's card kept
       its figure through every change in such a book (2026-11-11 audit,
       task 2). At the root it is the book's own files and folders, not the
       whole vault; in a folder it is the prefix's answer. */
    return registerIo.bookOwnsPath(ensureCtx().basePath(), path);
  }
  function onFsChange(file, oldPath) {
    if (unloaded) return;
    if (!underBudget(file && file.path) && !underBudget(oldPath)) return;
    /* Before the subscriber and lock checks: whatever happens next, a read
       that began before this change is no longer the vault, and must not be
       handed to a reader who calls currentPeriod() directly. */
    outOfDate();
    if (!subscribers.size || isLocked()) return;
    scheduleReload();
  }
  function watch() {
    if (watching || unloaded) return;
    const vault = plugin.app.vault;
    if (typeof vault.on !== 'function' || typeof plugin.registerEvent !== 'function') return;
    watching = true;
    const attach = () => {
      if (unloaded) return;   // the plugin went before the layout was ready
      /* The old path is read off 'rename' alone: modify/create/delete hand
         over the file and nothing else, and a second argument there must
         never be mistaken for one. */
      plugin.registerEvent(vault.on('modify', file => onFsChange(file)));
      plugin.registerEvent(vault.on('create', file => onFsChange(file)));
      plugin.registerEvent(vault.on('delete', file => onFsChange(file)));
      plugin.registerEvent(vault.on('rename', (file, oldPath) => onFsChange(file, oldPath)));
    };
    const ws = plugin.app.workspace;
    if (ws && typeof ws.onLayoutReady === 'function') ws.onLayoutReady(attach);
    else attach();
  }

  /* Unload: Obsidian detaches every registerEvent handler itself, but this
     timer is a bare setTimeout and the subscriber set is this module's own.
     Without this, a reload scheduled just before the plugin was disabled or
     updated still ran 800ms later — a full read of the budget folder — and
     called into the unloaded instance's subscribers (the audit's repro: 21
     reads and a subscriber call after unload). */
  if (typeof plugin.register === 'function') {
    plugin.register(() => {
      unloaded = true;
      clearTimeout(timer);
      timer = null;
      subscribers.clear();
      outOfDate();
    });
  }

  /* The switcher's own model (BOOKS, in the header): books.bookChoices over the
     same inputs controller.js's applyBooks() hands it. The home book's
     household name is a file read, so it is asked only when the list does not
     name the home book (a listed label is the reader's own and wins — no file
     to read), and a host with no homeBookName (a bare-node plugin) is "no
     name", as the controller treats it. Callers have already answered the
     lock: this may read a file. */
  async function bookModel() {
    const s = plugin.settings || {};
    const home = plugin.allBookFolders()[0];
    const homeListed = books.bookFolders(s.books).includes(books.normalizeFolder(home));
    const homeName = homeListed || typeof plugin.homeBookName !== 'function' ? '' : await plugin.homeBookName();
    return books.bookChoices({
      books: s.books,
      homeFolder: home,
      homeName,
      openFolder: plugin.activeFolder(),
      homeFallback: i18n.t('books.homeFallback'),
    });
  }

  async function booksList() {
    if (isLocked()) return { locked: true };
    const model = await bookModel();
    /* Locked while the home book's name was being read: what a consumer is
       handed is decided at hand-over, as currentPeriod()'s is. */
    if (isLocked()) return { locked: true };
    return model.items.map(it => ({ folder: it.folder, label: it.label, active: it.active }));
  }

  /* An unloaded instance switches nothing (the header says why), by the same
     flag onChange() and every deferred path read. A plugin with no switchBook
     (a bare-node host) cannot switch either: the same answer. */
  async function setActiveBook(folder) {
    if (unloaded || typeof plugin.switchBook !== 'function') return { ok: false, reason: 'unknown' };
    return plugin.switchBook(folder);
  }

  /* The book a figure is computed from, named from the model: the item whose
     folder is the folder the state in memory was READ from (load.js
     loadedBook), not the folder that happens to be open now. null when the
     model does not list that folder — it was built for another list or
     another open book, and is asked again. */
  function bookOfState(c, model) {
    const lb = typeof c.loadedBook === 'function' ? c.loadedBook() : null;
    if (!lb) return null;
    const folder = books.normalizeFolder(lb.folder);
    const it = model.items.find(i => i.folder === folder);
    return it ? { folder: it.folder, label: it.label } : null;
  }

  async function currentPeriod() {
    const c = ensureCtx();
    if (!configured(c)) return null;
    if (isLocked()) return { locked: true };
    /* THE FIGURE AND ITS LABEL MUST NAME ONE BOOK (ADR 0009, 2026-11 review).
       The label used to be taken from the model BEFORE the read, on the
       reasoning that the read was about to be made under that folder. But a
       switch can land during the read, and the loader then follows it
       (load.js rule 3) — so the numbers were the new book's under the old
       book's name, or, before load.js followed switches at all, the old
       book's numbers marked fresh and served under the new one's. Now the
       label is looked up for the folder the state was actually read from,
       after the read; a model that does not know that folder (the list or
       the open book changed while the home book's name was being read) is
       built again. Three rounds: a reader flipping books faster than a read
       completes is answered for whichever book the last read was of, with
       the folder named and no label rather than a label that could be wrong. */
    let book = null;
    for (let round = 0; round < 3 && !book; round++) {
      const model = await bookModel();
      if (!reusable()) await c.loadVault();
      /* Locked while reading: the splash closed (Obsidian went to the
         background, a gate closed) after this read began. What a consumer is
         handed is decided at hand-over, not at request — the figure computed
         for a reader who is no longer there stays here. */
      if (isLocked()) return { locked: true };
      book = bookOfState(c, model);
    }
    if (!book) {
      const lb = typeof c.loadedBook === 'function' ? c.loadedBook() : null;
      book = { folder: books.normalizeFolder(lb ? lb.folder : plugin.activeFolder()), label: '' };
    }
    const p = c.currentPeriod();
    const F = c.periodFigures(p);
    /* views/dashboard.js's renderHero, verbatim: bud = F.budget (budgetTotals,
       which excludes set-aside envelopes — ISSUE 40), spent = F.used.spent
       (budgetUsed, which already carries the assume-spent provision). */
    const budgeted = F.budget.spend;
    const spent = F.used.spent;
    /* renderHero's no-budget test, verbatim: the period's budget ROWS, the
       Budget page's own test (renderShapeNote), so a budget file whose table
       is empty is no budget either. `left` is null then rather than −spent:
       "Over budget R X" against a budget of nothing is the claim the hero
       stopped making on 2026-09-29, and a consumer that printed every
       negative `left` as over budget made it for the hero. `over` needs no
       such guard — budgetRowStatus never calls a row over a budget of 0. */
    const noBudget = !(c.S.budgets[p] || []).length;
    const symbol = c.S.settings.currency;
    const code = c.S.settings.currency_code;
    return {
      start: F.range.start, end: F.range.end, asOf: F.summary.asOf, label: c.periodTitle(p),
      budgeted, spent, left: noBudget ? null : budgeted - spent, noBudget,
      over: overCategories(F.rows),
      currency: code ? { symbol, code } : { symbol },
      notes: heroNotes(F, moneyFor(c), heroFacts(c, p)),
      book,
    };
  }

  const api = {
    apiVersion: 2,
    currentPeriod,
    books: booksList,
    setActiveBook,
    onChange(cb) {
      // An unloaded instance will never notify again; registering a watcher
      // on it would only leak handlers onto a plugin Obsidian has let go of.
      if (unloaded) return () => false;
      subscribers.add(cb);
      watch();
      return () => subscribers.delete(cb);
    },
  };
  /* The three writers below are NOT on the object above. That object is what
     app.plugins.plugins['budget-app'].api hands every plugin in the vault, and
     `_setUnlocked` used to sit on it: any sibling could open the splash's
     session flag itself and read figures while the screen still said "tap to
     enter" (the exact thing this file's header promises cannot happen). They
     reach main.js — and the bare-node tests — through apiInternals() instead,
     a lookup keyed by the public object that lives only in this module's
     scope; the bundle exports nothing a sibling can call.
       reload      the exact function the vault watcher above calls, so a host
                   with no live `vault.on` (bare-node tests, any future
                   non-Obsidian embedding) can exercise "a reload happened"
                   without faking a filesystem event bus.
       setUnlocked the session flag's writer (the gate, through
                   setBudgetUnlocked).
       syncLock    data.json's writer (saveData, where a toggled privacyLock
                   arrives).
     None of it is part of the apiVersion 2 contract. */
  internals.set(api, { reload: reloadAndNotify, setUnlocked, syncLock });
  return api;
}

/* The public api object -> its private writers. A WeakMap so the entry dies
   with the api (an unloaded plugin's instance is not kept alive by this). */
const internals = new WeakMap();
function apiInternals(api) { return internals.get(api); }

/* buildCtx is exported for scripts/headless.cjs — the same five-module ctx,
   assembled by the one function that knows the order, so a process outside
   Obsidian (the Pienaar MCP) reads figures through the wiring the plugin's own
   API does and cannot be left holding a copy that misses the sixth module the
   day one is added. Nothing in the plugin calls it from outside this file. */
module.exports = { buildApi, apiInternals, buildCtx, DEFAULT_STATE_SETTINGS };
