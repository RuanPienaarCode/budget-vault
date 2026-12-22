'use strict';
/* Vault file access, rooted at the open book's folder (plugin.activeFolder(),
   ADR 0009 — the home book unless this device has another book open). All
   paths given to these helpers are relative to that folder. Tracks the time
   of our own writes so the change-watcher can tell them apart from external
   edits.

   A FACTORY plus a thin registrar, not a closure over a view ctx. The guards
   here only protect writers who can reach them, and two writers cannot go
   through a mounted view: the onboarding wizard and main.js's Settings.md
   updater both run before any view exists. As a ctx closure they each
   reimplemented ensureFolder and the `_lastWrite` stamping by hand (three
   copies of one, five hand-spelled stamps of the other — miss one and the
   watcher reloads over the wizard mid-run), and the wizard's writes were the
   only ones in the app with no containment check at all, on a folder that
   comes from a text field. makeIo needs only { vault, plugin }, which both
   boot-time writers already hold. */

const { normalizePath, TFile, TFolder } = require('obsidian');
const { collapsePath, hiddenSegment } = require('./vault-path');
const { patchFrontmatter } = require('./markdown');
const { lineEndingOf } = require('./table-schema');

/* One path segment as macOS, iOS and iCloud Drive compare it: case-folded and
   in NFC. Those filesystems are case-insensitive AND normalisation-insensitive
   — `Categories` and `categories` are one folder, and so are a composed and a
   decomposed "é" — while every lookup Obsidian offers is an exact-key match.
   ISSUE 64 taught pathTaken this for one filename; the helpers below apply it
   to every segment of a vault-root path. */
const foldSeg = s => String(s ?? '').normalize('NFC').toLowerCase();

/* ---- a book at the vault root (2026-11-11 audit, task 2) ----

   Every "is this path inside the book" and "what is this path called inside
   the book" question used to be spelled `p.startsWith(base + '/')` and
   `p.slice(base.length + 1)`, each written for a book in a folder. A book AT
   the vault root has no folder name to be a prefix: Obsidian's normalizePath
   answers '/' for it (read out of obsidian-1.15.0.asar: an empty result
   becomes "/"), the bare-node harness's stub answers '', and collapsePath
   turns both into ''. Against that base the prefix test is startsWith('/'),
   which no vault path satisfies, and the slice dropped the first two
   characters of every path load.js read ('Categories/Food.md' →
   'tegories/Food.md') — so the `rel` each writer addresses a file by named a
   file that does not exist.

   These two are the one spelling of both questions, root included. Both take
   the book's folder in basePath()'s form and a vault path; both are pure.

   insideBook: `resolved` is collapsePath's answer for the path — null when it
   climbed above the vault root, which is outside every book. At the root that
   is the WHOLE containment test, and it is not a weaker one: the root book's
   folder is the vault, so "outside the book" and "outside the vault" are the
   same set, and `../` is the only way into it. Only a base that IS the root
   counts as it: one that merely collapses to nothing ("." or "a/..", which
   books.js refuses as a book and only a hand-edited data.json can hold) is
   inside nothing. */
function insideBook(base, resolved) {
  if (resolved === null) return false;
  if (String(base ?? '').split('/').some(seg => /^\.+$/.test(seg))) return false;
  const root = collapsePath(base);
  if (root === null) return false;
  if (root === '') return true;
  return resolved === root || resolved.startsWith(root + '/');
}
/* relUnder: the book-relative form of a vault path — what readFile, writeFile
   and fileAt deal in. A path that is not under the book comes back as it was
   given (a message can still name it); at the root the two forms are the same
   string. */
function relUnder(base, path) {
  const root = collapsePath(base);
  if (!root) return path;
  return path.startsWith(root + '/') ? path.slice(root.length + 1) : path;
}

/* ---- what a book at the vault root OWNS (2026-11-11 audit, task 2) ----

   insideBook answers "is this path under the book's folder", and for a book in
   a folder that is the whole of "is this the book's": the folder was given to
   the budget, and everything in it has always been treated as the budget's.
   At the vault root the two questions come apart. The folder is the VAULT,
   and most of a vault is not a budget — the daily notes, a project folder,
   another plugin's files. Asked only insideBook there, the watcher would
   re-read the whole budget 800 ms after every save of any note in the vault
   and mark that note stale, and the write containment would let a rel built
   from bad data be written over, or trashed, anywhere the vault reaches.

   So a root book owns what this app keeps in a book and nothing else, told by
   the first segment of the path: the six files it reads and writes beside
   Settings.md, and the nine folders it reads files from or writes them into
   (load.js's mdFilesUnder / subfoldersUnder / readFile call sites, plus
   Receipts/ and Data/, which report.js's MANAGED_SUBFOLDERS does not need).
   A folder name on its own is the book's too: `Transactions` renamed away is
   a change to every month in it. tests/root-book-watcher.test.cjs holds the
   two lists to the names the rest of src/ spells, so a new book-level file
   that is not added here fails that suite — and, in a root book, is refused
   as outside the budget folder rather than written unwatched.

   Compared the way the filesystem compares (foldSeg): `categories/Food.md` is
   a file in Categories/ on APFS and iOS, and this one predicate is asked by
   BOTH the watcher (controller.js fsChangeInBudget, api.js underBudget) and
   the write containment (withinBudget, below) — a path one of them owned and
   the other did not is exactly a write the stale ledger never hears about.
   Folding can only ever add a reload or a refusal.

   `resolved` is collapsePath's answer, as for insideBook. For a book in a
   folder this IS insideBook: nothing about such a book changes. */
const BOOK_FILES = ['Settings.md', 'Exchange Rates.md', 'Owed Money.md', 'Debts.md', 'Assets.md', 'Services.md'];
const BOOK_FOLDERS = ['Categories', 'Accounts', 'Budgets', 'Plans', 'Tax', 'Transactions', 'Notes', 'Receipts', 'Data'];
const BOOK_FILE_KEYS = BOOK_FILES.map(foldSeg);
const BOOK_FOLDER_KEYS = BOOK_FOLDERS.map(foldSeg);
function bookOwns(base, resolved) {
  if (!insideBook(base, resolved)) return false;
  if (collapsePath(base) !== '') return true;
  const cut = resolved.indexOf('/');
  const top = foldSeg(cut < 0 ? resolved : resolved.slice(0, cut));
  return BOOK_FOLDER_KEYS.includes(top) || (cut < 0 && BOOK_FILE_KEYS.includes(top));
}
/* bookOwns for a path as a vault EVENT hands it over (a TAbstractFile's path,
   or a rename's old path): anything that is not a non-empty string is no
   path, and so nobody's. The spelling the three watchers share. */
function bookOwnsPath(base, path) {
  return typeof path === 'string' && path !== '' && bookOwns(base, collapsePath(path));
}

/* destinationProblem(folder, { configDir, budgetFolder, budgetFolders }) — may an export
   write into the folder the reader TYPED? The one answer for every export
   that takes a destination: the Report uses it; the Transactions export and
   the budget export are to adopt it rather than keep their partial copies.

   Returns null when the folder is acceptable, or a plain object naming the
   problem — never a sentence, because io.js speaks no language and each page
   words the refusal in its own (views/report.js maps `kind` to a key):

     { kind: 'traversal' }                   a segment made only of dots ("..",
                                             "...") — refused, NEVER rebased.
                                             reportPaths() used to drop it, so
                                             "../outside" wrote to vault-root
                                             outside/, which is the silent
                                             correction guardedVaultPath's own
                                             header says this app refuses
     { kind: 'configDir', folder: <configDir> }
                                             inside Obsidian's config folder
                                             (".obsidian" unless the vault
                                             renamed it): a real file, a
                                             success toast, and nothing the
                                             file explorer will ever show
     { kind: 'managed', folder: 'Categories' | 'Accounts' | 'Budgets' |
                                'Plans' | 'Tax' | 'Transactions' | 'Notes' }
                                             inside a book's folder, at or
                                             below a folder load.js reads, so
                                             the next load parses the export
                                             back in as data (src/report.js
                                             M1). `folder` is the canonical
                                             name, for the message

   Checked in that order, so a traversal is reported before whatever it might
   collapse onto. The folder is read the way the writers read it: `/` and `\`
   both separate (normalizePath turns one into the other), every segment is
   trimmed, empty and single-dot segments mean nothing ("./Budget/Categories"
   IS Budget/Categories — dropping "." is not a rebase, keeping it would be a
   bypass). Config and managed folders are compared segment by segment,
   case-folded and in NFC (foldSeg above): ".Obsidian/x" and
   "budget/categories" are refused on the filesystems that would resolve
   them onto the real folder, and ".obsidian-notes" or
   "Budget/CategoriesOfSpending" are ordinary folders. An empty folder is
   null — the caller applies its own default. `configDir` defaults to
   ".obsidian" and `budgetFolder` to the vault root; `budgetFolders`, when
   given, adds more roots whose managed folders are refused just the same —
   every book in the vault (ADR 0009), since an export in client B's
   Transactions/ is B's data the next time B opens. makeIo() below publishes a
   copy bound to the live vault's config folder, the open book and every other
   book, which is the one a view should call.

   Pure apart from reading src/report.js's managed-folder list — required
   lazily, because io.js is the first module every boot path loads and the
   report's module graph (twelve language tables among it) has no business
   loading with it. */
function destinationProblem(folder, { configDir, budgetFolder, budgetFolders } = {}) {
  const segs = String(folder ?? '').replace(/\\/g, '/').split('/')
    .map(s => s.trim()).filter(s => s && s !== '.');
  if (!segs.length) return null;
  if (segs.some(s => /^\.{2,}$/.test(s))) return { kind: 'traversal' };
  const cfg = String(configDir || '.obsidian');
  const cfgSegs = cfg.split('/').map(s => s.trim()).filter(Boolean);
  if (cfgSegs.length && cfgSegs.length <= segs.length && cfgSegs.every((c, i) => foldSeg(segs[i]) === foldSeg(c))) {
    return { kind: 'configDir', folder: cfg };
  }
  const { managedFolderMatch } = require('./report');
  /* Every book's managed folders, not only one: `budgetFolders` lists the
     vault's books (ADR 0009). With neither option given the root stands in,
     as it always has; with only the list, the list alone is checked. */
  const roots = [];
  if (budgetFolder != null || !Array.isArray(budgetFolders)) roots.push(budgetFolder || '');
  if (Array.isArray(budgetFolders)) for (const b of budgetFolders) roots.push(b || '');
  for (const root of roots) {
    const managed = managedFolderMatch(segs.join('/'), root);
    if (managed) return { kind: 'managed', folder: managed };
  }
  // Any other dot-segment: Obsidian indexes nothing under it (vault-path.js).
  const hidden = hiddenSegment(segs.join('/'));
  return hidden ? { kind: 'hidden', folder: hidden } : null;
}


/* ---------------------------------------------------------------------------
   What this app wrote, and what changed under it since.

   Every whole-file writer in the app serialises from state captured at LOAD
   and hands io.writeFile a complete new file, and nothing compared the file
   with what that state was read from. A row typed on the phone (iCloud), or in
   the markdown view, between the load and the Save was deleted by the Save
   (2026-10-14 audit, L3-01); the same Save, run on a file renamed in the
   meantime, created a second copy of it at the old path (L3-06).

   The vault watcher cannot fix that by reloading, because a page with unsaved
   edits defers its reload (and must — it is the only copy of those edits), so
   the change sits unread while the Save button stays lit. The fix is on the
   WRITE side: the watcher reports what it saw (observeChange), and a write to
   a file the page has not read since refuses instead of overwriting.

   Two records:

     own    path -> [{ h, at, by }] what THIS app wrote there, as a content
                                  hash. Kept on the PLUGIN object (the same
                                  place `_lastWrite` lives, for the same reason:
                                  main.js's Settings.md updater and the setup
                                  wizard build their own io and must be
                                  recognised as this app by the view's).
                                  An event whose file now holds exactly one of
                                  those hashes is our own echo and is ignored;
                                  anything else is somebody else's edit.
                                  This replaced a single global 2-second window
                                  that dropped ANY budget change landing within
                                  2 s of ANY write (L3-02): a phone edit that
                                  arrived just after a Save was never loaded,
                                  and the next Save deleted it.
                                  `by` is the io that wrote, and a write by
                                  ANOTHER VIEW is not this view's echo: two
                                  Budget tabs each hold their own load-time
                                  copy, so tab A's Save is somebody else's edit
                                  to tab B. Read as B's own, B never reloaded
                                  and its next Save put B's old copy back over
                                  A's — after A had said "Saved" (22 Oct 2026,
                                  "the plan edit is gone later"). Writes by an
                                  io that is no view (main.js, the wizard) stay
                                  every view's echo, as before.
     stale  path -> { seq, folder } paths changed (or moved, or deleted) by
                                  someone else since THIS io last read them —
                                  one record per io, not per plugin, for the
                                  same two-tab reason: B seeing A's write must
                                  not refuse A's next Save of a file A holds
                                  current. Cleared per path by readFile (the
                                  caller now holds the file's current bytes)
                                  and wholesale by a completed full reload.
     held   path -> { text, seq } what this io's page is holding for a file: the
                                  text its state was read from, or the last text
                                  it wrote. `stale` knows only what the vault
                                  has ANNOUNCED; a sync client's bytes can be
                                  on disk before that, and a Save in the gap
                                  replaced them and said "Saved" (2026-12
                                  audit). writeFile compares this with the text
                                  process() hands it. The text and not a hash of
                                  it: load.js already keeps every month's text,
                                  so this is a second reference to the same
                                  string and costs no hashing at load.

   Hashes, not content (`own`): a month of transactions is tens of kilobytes and the
   record only has to answer "is this the thing I wrote". A 53-bit hash plus
   the length makes a false "yes" astronomically unlikely, and a false "yes"
   would only ever mean one skipped refusal — the pre-fix behaviour. */
const OWN_TTL_MS = 30000;
const GONE = 'gone', DIR = 'dir', BIN = 'bin';
function hashText(str) {
  const s = String(str);
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) {
    const ch = s.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)) + ':' + s.length;
}
function ledgerOf(plugin) {
  if (!plugin._writeLedger) {
    plugin._writeLedger = { own: new Map(), pending: new Set() };
  }
  return plugin._writeLedger;
}
/* Files whose writers are NOT built from load-time state, so a change under
   them is no reason to refuse. Settings.md: main.js's updater re-reads the file
   and patches the one key it was asked to (and the Settings page must keep
   working the moment a phone has edited the file). Exchange Rates.md: replaced
   wholesale from the provider's answer, never merged with what was there.
   tests/save-refuses-stale-files.test.cjs pins both names against their owners. */
const FRESH_WRITERS = ['settings.md', 'exchange rates.md'];
const isTextPath = p => /\.(md|csv|txt|json)$/i.test(p);

/* `view: true` is the io a Budget view watches the vault through (registerIo
   below); main.js and the wizard build theirs without it. See the ledger's
   `by` above for what the difference decides. */
function makeIo(deps, { view = false } = {}) {
  const { vault, plugin } = deps;
  // Write-guard timestamp lives on the plugin (not this closure) so writes made
  // outside the view — the Settings.md updater in main.js — can stamp it too and
  // be recognised as our own, suppressing a redundant watcher reload.
  /* Stamped AFTER a write succeeds, never before. It used to run before the
     write as well, so a write that threw (a locked file, a full disk) still
     muted the watcher for two seconds (2026-10-14 audit, L8 Info). Nothing
     reads it to decide anything any more — the watcher compares content, see
     the ledger above — but lastWriteAt() is still published and must not lie. */
  const stampWrite = () => { plugin._lastWrite = Date.now(); };
  const L = ledgerOf(plugin);
  /* This io's identity in the shared own-record, and its private records. */
  const me = { view };
  const rec = { stale: new Map(), held: new Map(), unseen: new Set(), seq: 0, listeners: new Set() };
  // An own-record entry is this io's echo if this io wrote it, or no view did.
  const mine = e => e.by === me || !(e.by && e.by.view);

  /* The OPEN book's folder (ADR 0009), resolved afresh on every call so a
     switch is seen by the next path built — the same freshness reading
     settings.budgetFolder here always had. Never the home book directly: in a
     vault with several books that would read and write the wrong client's
     files while the screen showed the right one's. */
  const basePath = () => normalizePath(plugin.activeFolder());
  const relPath = p => normalizePath(basePath() + '/' + p);
  const keyOf = p => foldSeg(p);
  /* The budget-relative form of a vault path, for a message a person reads. */
  const relOf = p => relUnder(basePath(), p);

  /* ---- own-write record ---- */
  function ownRemember(path, mark) {
    const k = keyOf(path);
    const now = Date.now();
    const list = (L.own.get(k) || []).filter(e => now - e.at < OWN_TTL_MS);
    const entry = { h: mark, at: now, by: me };
    list.push(entry);
    if (list.length > 8) list.shift();
    L.own.set(k, list);
    // Undo, for a write that failed: remove exactly this entry.
    return () => {
      const cur = L.own.get(k);
      if (!cur) return;
      const i = cur.indexOf(entry);
      if (i >= 0) cur.splice(i, 1);
      if (!cur.length) L.own.delete(k);
    };
  }
  function ownIs(path, mark) {
    const now = Date.now();
    return (L.own.get(keyOf(path)) || []).some(e => e.h === mark && now - e.at < OWN_TTL_MS && mine(e));
  }
  /* A delete event for something beneath a folder this app trashed. */
  function ownGone(path) {
    if (ownIs(path, GONE)) return true;
    const k = keyOf(path) + '/';
    const now = Date.now();
    for (const [p, list] of L.own) {
      if (k.startsWith(p + '/') && list.some(e => e.h === GONE && now - e.at < OWN_TTL_MS && mine(e))) return true;
    }
    return false;
  }

  /* ---- stale record ---- */
  function markStale(path, folder) {
    rec.stale.set(keyOf(path), { seq: ++rec.seq, folder: !!folder });
  }
  function staleHit(path) {
    const k = keyOf(path);
    if (rec.stale.has(k)) return true;
    for (const [p, v] of rec.stale) if (v.folder && k.startsWith(p + '/')) return true;
    return false;
  }
  /* Obsidian's read() drops a leading byte order mark and process() does not. */
  const noBom = t => (typeof t === 'string' && t.charCodeAt(0) === 0xFEFF ? t.slice(1) : t);
  const hold = (map, path, text) => { map.set(keyOf(path), { text: noBom(text), seq: rec.seq }); };
  const isFreshWriter = rel => FRESH_WRITERS.includes(foldSeg(rel));
  async function settled() {
    while (L.pending.size) await Promise.all(Array.from(L.pending));
  }
  /* The refusal. Plain words, no placeholders left unfilled, and a code the
     callers (and tests) can test for; the callers already catch a write error
     and toast it, so this message is what the reader sees there. io.js speaks
     no language of its own, so the text comes from the table at throw time
     (required lazily, as destinationProblem does with report.js — this is the
     first module every boot path loads). */
  function staleError(rel) {
    let message;
    try {
      message = require('./i18n').t('io.stale.message', { file: rel });
    } catch (e) { message = null; }
    if (!message || message === 'io.stale.message') {
      message = `${rel} was changed outside this page after it loaded, so nothing was written`;
    }
    const err = new Error(message);
    err.code = 'STALE';
    err.rel = rel;
    for (const fn of Array.from(rec.listeners)) { try { fn({ rel, path: relPath(rel) }); } catch (e) { /* a listener must not mask the refusal */ } }
    return err;
  }
  /* ---- the book a state was read from (ADR 0009) ----

     Every whole-file writer serialises from the state its ctx's load built,
     and addresses the file through basePath() — the OPEN book, resolved afresh
     per call. Those two can disagree: a book switch writes the per-device key
     first and reloads after, a reload can fail or be declined over unsaved
     edits, and a load that was reading when the switch landed belongs to the
     book it started in (load.js). In that window book A's rows sat in memory
     while every path pointed into book B, and the next Save wrote A's rows
     over B's files — on the 2026-11 review's repro, `Clients/Acme/
     Transactions/Cheque/2026-01.md` ended up holding the household's row.

     So a write is refused when the folder the ctx's state was LOADED from
     (load.js publishes it as loadedBook(); absent for the boot-time writers
     main.js and the wizard build, which serialise nothing from a load) is not
     the folder the write would land in. Refused, never redirected: writing A's
     rows back into A behind the reader's back, after the screen has moved to
     B, is a correction nobody asked for. The page says what happened and
     nothing is written; the reader makes the change again in the book now on
     screen. Not a STALE refusal and does not tell the stale listeners — the
     controller's handler for those forces a reload, which over unsaved edits
     is exactly what this refusal is protecting. */
  function loadedFolder() {
    const lb = typeof deps.loadedBook === 'function' ? deps.loadedBook() : null;
    return lb && typeof lb.folder === 'string' ? lb.folder : null;
  }
  function bookChangedError(rel) {
    let message;
    try {
      message = require('./i18n').t('io.bookChanged.message', { file: rel });
    } catch (e) { message = null; }
    if (!message || message === 'io.bookChanged.message') {
      message = `Another book was opened after this page was read, so ${rel} was not written`;
    }
    const err = new Error(message);
    err.code = 'BOOK_CHANGED';
    err.rel = rel;
    return err;
  }
  /* Asked twice per write: before anything is awaited, and again straight
     before the vault call, with nothing awaited in between — a switch landing
     inside assertFresh's wait must not slip through on the first answer.
     `path`, when given, must also still sit inside the loaded folder: it was
     resolved before the wait. */
  function assertSameBook(rel, path, stamp) {
    assertStamp(rel, stamp);
    const folder = loadedFolder();
    if (folder === null) return;
    const base = basePath();
    if (folder !== base) throw bookChangedError(rel);
    /* The write window (below): a write in the same burst as one that began
       under another book's state is that operation's, not a new one's. */
    if (win.folder != null && win.folder !== folder) throw bookChangedError(rel);
    // insideBook (top of this file) knows a book at the vault root.
    if (path != null && !insideBook(base, collapsePath(path))) throw bookChangedError(rel);
  }

  /* ---- an operation's own load (the 2026-11 re-review) ----

     The check above compares FOLDERS: the folder the state was loaded from
     against the open one. That holds until the new book's reload commits —
     from then on the two agree again, and an operation that gathered its
     month objects BEFORE the switch writes the next of them into the new
     book. On the re-review's repro the Transactions bulk delete wrote its
     delete log, a sibling plugin switched books while that write was landing,
     the client's reload committed, and the loop's next writeFile put the
     household's month — `HOME Bakery` — into `Clients/Acme/Transactions/
     Cheque/2026-09.md`, followed by a success toast.

     So an operation that reads the state and then awaits anything before (or
     between) its writes carries a STAMP: load.js's loadedBook() taken before
     its first await — a frozen object, one per committed load. opWriter()
     hands it writers that refuse unless the state in memory is still that very
     load (identity, not folder: a same-book reload also replaces every object
     the operation is holding) AND it is still the open book's. Checked when the
     write is called and again after the stale wait, with nothing awaited
     between that check and the vault call. A refusal is BOOK_CHANGED when the
     book moved, RELOADED when the same book was re-read; either way nothing
     was written by that call, and the caller says how far it got. */
  function reloadedError(rel) {
    let message;
    try {
      message = require('./i18n').t('io.reloadedWrite.message', { file: rel });
    } catch (e) { message = null; }
    if (!message || message === 'io.reloadedWrite.message') {
      message = `The budget was read again after this began, so ${rel} was not written`;
    }
    const err = new Error(message);
    err.code = 'RELOADED';
    err.rel = rel;
    return err;
  }
  const currentLoad = () => (typeof deps.loadedBook === 'function' ? deps.loadedBook() : null);
  function assertStamp(rel, stamp) {
    if (stamp === undefined) return;
    /* A BOOK stamp (opWriter({ book: true }), below): only the book matters. */
    if (stamp && typeof stamp.book === 'string') {
      const lf = loadedFolder();
      if (stamp.book !== basePath() || (lf !== null && lf !== stamp.book)) throw bookChangedError(rel);
      return;
    }
    if (stamp && stamp.folder !== basePath()) throw bookChangedError(rel);
    if (currentLoad() !== stamp) {
      const now = currentLoad();
      throw (now && stamp && now.folder !== stamp.folder) ? bookChangedError(rel) : reloadedError(rel);
    }
  }
  /* opWriter(stamp = the load in memory now) → the writers, bound to it, plus
     replaced(): null while the stamp still holds, else the sentence to show
     for an operation that has not written anything yet (after a dialog). */
  const via = (name, own) => (typeof deps[name] === 'function' ? deps[name] : own);
  /* opWriter({ book: true }) — bound to the BOOK, not the exact load (the
     2026-11 final review). For a flow that only CREATES from what the reader
     typed — a note, a receipt slip, a category, an account, a row added to a
     list — and reads whatever state it needs AFTER its dialog closes, from the
     state in memory then. A same-book reload under the dialog (a phone's sync
     of an unrelated month, which the watcher reloads for while a plugin modal
     is up) replaced nothing that flow holds, and refusing it threw away what
     the reader had just typed: on a single-book vault — every vault today —
     that was the only way the stamp could fire. A switch to another book is
     still refused (BOOK_CHANGED): the typing was for the book on screen.

     reason(): null, 'book' (another book is open, or its state is), or
     'reload' (the same book was re-read — never for a book-bound writer). */
  function opWriter(mode) {
    if (mode && mode.book === true) {
      const book = loadedFolder();
      const opt = { stamp: book === null ? undefined : { book } };
      const reason = () => {
        if (book === null) return null;
        const lf = loadedFolder();
        return book !== basePath() || (lf !== null && lf !== book) ? 'book' : null;
      };
      return writersFor(opt, reason, opt.stamp);
    }
    const stamp = mode === undefined ? currentLoad() : mode;
    const reason = () => {
      const now = currentLoad();
      if (now === stamp && (!stamp || stamp.folder === basePath())) return null;
      return (stamp && stamp.folder !== basePath()) || (now && stamp && now.folder !== stamp.folder) ? 'book' : 'reload';
    };
    return writersFor({ stamp }, reason, stamp);
  }
  function writersFor(opt, reason, stamp) {
    return {
      stamp,
      reason,
      replaced() {
        if (!reason()) return null;
        let m = null;
        try { m = require('./i18n').t('io.reloaded.message'); } catch (e) { m = null; }
        return m && m !== 'io.reloaded.message' ? m : 'The budget was read again while this was waiting, so nothing was changed.';
      },
      /* Through the ctx's published writer when there is one (it is this io's
         own unless something replaced it — a test's spy, say), so an operation
         that moved to opWriter is still seen by whatever watches ctx.writeFile. */
      writeFile: (rel, content) => via('writeFile', writeFile)(rel, content, opt),
      writeBinary: (rel, data) => via('writeBinary', writeBinary)(rel, data, opt),
      patchFile: (rel, raw, body, updates) => via('patchFile', patchFile)(rel, raw, body, updates, opt),
      trashFile: file => via('trashFile', trashFile)(file, opt),
    };
  }

  /* ---- the write window: the backstop for a writer that carries no stamp ----

     Every writer in a view that awaits between reading the state and writing
     is meant to carry a stamp (opWriter, above). This is for the one that does
     not yet: a burst of writes — each started before the previous one's
     macrotask is over — is treated as one operation, and the folder the state
     was loaded from when the burst BEGAN is the folder every write in it must
     still match. A book's reload that commits between two writes of a loop
     (the re-review's shape, by any trigger: a sibling's setActiveBook, a
     second view or popout, onExternalSettingsChange) then refuses the rest of
     the loop rather than writing it into the new book. Folder, not load: a
     same-book reload mid-burst is the stamp's business. The window closes one
     macrotask after the last write settles, so the next thing the reader does
     — always a new event — opens a new one. */
  const win = { folder: null, active: 0, timer: null };
  function winEnter() {
    if (win.active === 0 && win.timer === null) win.folder = loadedFolder();
    if (win.timer !== null) { clearTimeout(win.timer); win.timer = null; }
    win.active++;
  }
  function winLeave() {
    win.active--;
    if (win.active > 0) return;
    win.timer = setTimeout(() => { win.timer = null; if (win.active === 0) win.folder = null; }, 0);
  }

  /* Throws STALE when somebody else changed, moved or deleted this path since
     the page last read it. Waits first for any change event still being
     judged, so a Save clicked in the instant between an edit arriving and the
     watcher classifying it cannot slip through. */
  async function assertFresh(path, rel) {
    await settled();
    if (isFreshWriter(rel)) return;
    if (staleHit(path)) throw staleError(rel);
  }

  /* observeChange(file, oldPath, kind) — the watcher's report. Resolves to
     { own: true } when the change is this app's own echo (nothing to do), or
     { own: false } when somebody else made it (the path is now stale and the
     caller schedules its reload). `kind` is optional: a rename is recognised by
     its oldPath, a delete by the file no longer being in the vault. */
  async function judge(file, oldPath, kind) {
    const path = file && file.path;
    if (typeof path !== 'string') return { own: false };
    const dir = Array.isArray(file.children);
    /* Obsidian hands modify, create and delete the file alone, and a delete's
       file is no longer in the index — so the three need no label from the
       caller: a file that is gone was deleted, one that is there changed. */
    const k = typeof oldPath === 'string' ? 'rename'
      : (kind === 'delete' || (!kind && !vault.getAbstractFileByPath(path))) ? 'delete' : 'modify';
    if (k === 'rename') {
      markStale(oldPath, dir);
      markStale(path, dir);
      return { own: false };
    }
    if (k === 'delete') {
      if (ownGone(path)) return { own: true };
      markStale(path, dir);
      return { own: false };
    }
    // create / modify. No record lives in a folder, so a folder appearing
    // invalidates nothing: it is ours (ensureFolder) or it just reloads.
    if (dir) return { own: ownIs(path, DIR) };
    if (!isTextPath(path)) {
      if (ownIs(path, BIN)) return { own: true };
      markStale(path, false);
      return { own: false };
    }
    const text = await vault.cachedRead(file);
    if (ownIs(path, hashText(text))) return { own: true };
    markStale(path, false);
    return { own: false };
  }
  function observeChange(file, oldPath, kind) {
    const p = (async () => {
      try { return await judge(file, oldPath, kind); } catch (e) {
        if (file && typeof file.path === 'string') markStale(file.path, false);
        return { own: false };
      }
    })();
    L.pending.add(p);
    const done = () => { L.pending.delete(p); };
    p.then(done, done);
    return p;
  }
  /* A full load brackets itself: staleMark() before it reads anything,
     staleClear(mark) once it has completed. Only marks made BEFORE the mark
     are cleared — a change that lands while the load is reading is newer
     than what the load read and must survive it. The mark is taken by the
     LOAD (load.js, kept on loadedBook()), never by a caller that may only
     have joined one already reading: see controller.js reloadFromDisk. */
  const staleMark = () => rec.seq;
  function staleClear(mark) {
    for (const [k, v] of Array.from(rec.stale)) {
      if (v.seq > mark) continue;
      rec.stale.delete(k);
      /* Lifting the mark says the page has read this file since. A text noted
         before the mark is therefore not what the page holds any more. */
      const h = rec.held.get(k);
      if (h && h.seq < v.seq) rec.held.delete(k);
    }
    return rec.stale.size;
  }
  const isStaleFile = rel => staleHit(relPath(rel));
  function onStaleWrite(fn) {
    rec.listeners.add(fn);
    return () => { rec.listeners.delete(fn); };
  }

  async function ensureFolder(path) {
    if (!path || path === '/') return;
    if (vault.getAbstractFileByPath(path)) return;
    await ensureFolder(path.split('/').slice(0, -1).join('/'));
    const undo = ownRemember(path, DIR);
    try { await vault.createFolder(path); } catch (e) { undo(); /* raced into existence */ }
  }
  const live = readersAt(basePath, rec.held);
  const readFile = live.readFile;
  // Defence in depth: refuse any write that resolves outside the budget
  // folder. normalizePath does NOT strip "../", so a label like
  // "../../evil" pulled from a synced Accounts file could otherwise escape;
  // collapse the segments and verify containment before touching disk.
  /* withinBudget is that containment, on a vault path already collapsed — the
     one test both halves of a budget-rooted change go through: a write
     (guardedPath, below) and a delete (trashFile).

     It is bookOwns (top of this file), which is what lets a book at the
     vault root write at all: the test here was a bare prefix match against a
     base that collapses to '' there, and refused "Settings.md" as outside the
     budget folder (2026-11-11 audit, task 2). For a book in a folder bookOwns
     is that prefix match, so nothing about such a book moves.

     THIS ONLY HOLDS TOGETHER WITH THE WATCHER, and by being the watcher's own
     predicate. A root book may write because a change somebody else makes in
     one is now reported: controller.js fsChangeInBudget asks bookOwns too,
     tells observeChange, and a Save over that file refuses as stale. Had this
     asked a wider question than the watcher does — insideBook, say, which at
     the root is every path in the vault — there would be paths a Save could
     land on that no event is ever reported for. tests/root-book.test.cjs
     holds the two to each other over a corpus, through the real io.

     And it is why a root book cannot touch the rest of the vault. Its folder
     holds the reader's journal and every other note they keep; the book owns
     Settings.md, its five sibling files and its nine folders. A rel built
     from bad data that resolves anywhere else is refused here as `../` is,
     for a write and for a delete.

     One thing a root book's folder holds that the lists cannot rule out on
     their own: Obsidian's config folder (books.js refuses a book inside it;
     the root merely contains it). Its name is the vault's to choose, and
     data.json is in there. No budget file lives in it — Obsidian indexes
     nothing under a dot-folder for the loader to have read — so a
     budget-rooted write or delete resolving into it is refused whatever it is
     called, compared the way the filesystem compares (foldSeg): `.Obsidian/`
     is the same folder on APFS. */
  const withinBudget = resolved => {
    const base = basePath();
    if (!bookOwns(base, resolved)) return false;
    if (collapsePath(base) !== '') return true;
    const cfg = foldSeg(collapsePath(normalizePath(String(vault.configDir || '.obsidian'))) || '');
    const at = foldSeg(resolved);
    return !(cfg && (at === cfg || at.startsWith(cfg + '/')));
  };
  /* Hands back the path it CHECKED — collapsed — never the one it was given.
     It used to check the collapsed path and return the uncollapsed one, so
     for a rel that steps out and back (`Journal/../Accounts/Cheque.md`)
     everything after the check worked on a spelling no vault event carries:
     the stale check found no mark and a Save over a phone's edit landed, the
     vault found no file at that key and CREATED one — making the folders the
     detour named, which in a book at the vault root put a Journal/ at the top
     of the reader's vault — and the write was remembered as ours under a key
     its own echo never arrives with (found by the pre-merge review of the
     root-book change; it ran "direct: STALE; via Journal/../: landed" in a
     folder book and a root book alike). No caller in src/ builds such a rel;
     this guard exists for the one that arrives by sync. For a rel with no
     `.` or `..` segment the two are the same string, so nothing else moves
     (tests/write-path-checked-is-written.test.cjs). */
  function guardedPath(rel) {
    const path = collapsePath(relPath(rel));
    if (!withinBudget(path)) {
      throw new Error(`Refused write outside the budget folder: ${rel}`);
    }
    return path;
  }
  /* Write somewhere the user NAMED, anywhere in the vault.

     Separate from writeFile on purpose. writeFile is rooted at the budget
     folder and refuses to leave it, because the paths it is handed are built
     from data — an account label, a category name — that arrives by sync and
     could be anything; "../../evil" in a synced Accounts file must not become a
     write. Export is the opposite case: the destination is typed into a dialog
     by the person sitting there, and confining it to the budget folder would
     mean you cannot put an export next to the tax return it is for.

     So the containment moves out one ring rather than disappearing: still no
     escaping the VAULT, still collapsed before it is trusted, still refused
     rather than silently rebased. */
  function guardedVaultPath(rel) {
    const collapsed = collapsePath(normalizePath(String(rel || '')));
    if (!collapsed) throw new Error(`Refused write outside the vault: ${rel}`);
    return collapsed;
  }
  async function writeVaultFile(rel, content) {
    const path = guardedVaultPath(rel);
    const undo = ownRemember(path, hashText(content));
    try {
      const f = vault.getFileByPath(path);
      if (f) { await vault.process(f, () => content); }
      else {
        await ensureFolder(path.split('/').slice(0, -1).join('/'));
        await vault.create(path, content);
      }
    } catch (e) { undo(); throw e; }
    stampWrite();
    return path;
  }
  /* writeVaultFile's read-modify-write sibling. `transform(current)` gets the
     text that is ON DISK at the moment Obsidian runs the write (null when the
     file does not exist yet) and returns the text to store.

     Why it exists: writeVaultFile(rel, content) hands process() a callback that
     ignores what it is given, so a caller that READ the file first and patched
     it wrote its stale copy over anything that landed in between — a sync
     client, another device, the person typing. Settings.md is the file every
     device syncs, and the settings updater lost a key that way. Here the
     patch is applied to process()'s own argument, so read and write are one
     step. The callback must be synchronous (Obsidian's contract).

     Same ring and the same bookkeeping as writeVaultFile: the path is
     collapsed and refused if it leaves the vault, the own-write mark is
     recorded for the text actually written (known only inside the callback)
     and undone if the write fails, and the write stamp is set after. */
  async function patchVaultFile(rel, transform) {
    const path = guardedVaultPath(rel);
    const f = vault.getFileByPath(path);
    if (!f) return writeVaultFile(path, transform(null));
    let undo = null;
    try {
      await vault.process(f, current => {
        const next = transform(current);
        undo = ownRemember(path, hashText(next));
        return next;
      });
    } catch (e) { if (undo) undo(); throw e; }
    stampWrite();
    return path;
  }
  /* writeVaultFile's BINARY sibling, the way writeBinary is writeFile's — a PDF
     or a workbook is bytes, and a text write of bytes would UTF-8-encode
     them: every byte above 0x7F becomes two, which shifts every offset a PDF's
     xref table and a zip's central directory depend on. The file would exist,
     have a plausible size, and open nowhere. Same vault ring as writeVaultFile
     because the destination is the same dialog-typed export folder; takes a
     Uint8Array and hands Obsidian exactly the bytes it views (not the whole
     backing buffer, which a subarray can share with something larger). */
  async function writeVaultBinary(rel, bytes) {
    const path = guardedVaultPath(rel);
    const buf = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
    const undo = ownRemember(path, BIN);
    try {
      const f = vault.getFileByPath(path);
      if (f) { await vault.modifyBinary(f, buf); }
      else {
        await ensureFolder(path.split('/').slice(0, -1).join('/'));
        await vault.createBinary(path, buf);
      }
    } catch (e) { undo(); throw e; }
    stampWrite();
    return path;
  }
  /* The wizard's sibling of writeVaultFile: same vault-ring containment, same
     write-guard stamping, but SKIPS a file that already exists — re-running
     the wizard (or racing device sync) must never overwrite real data. Same
     ring as writeVaultFile because the wizard's folder is typed by the person
     sitting there, not built from synced data. Returns whether it wrote.

     "Already exists" is asked the filesystem's way (vaultPathTaken, below).
     The exact-key getAbstractFileByPath it used read `Budget/settings.md` as
     absent beside a requested `Budget/Settings.md` — one file on APFS and iOS
     — and wrote over the household's own settings (2026-10-07 audit, L4A-07).
     And a create that THROWS returns false now. The catch said "raced into
     existence" and fell through to `return true`, so a refused create was
     reported as a write — and onboarding.js's celebration screen reads this
     value (budgetWritten) to tell the household their first budget was
     saved. Raced or refused, this call wrote nothing. */
  async function createVaultFileIfAbsent(rel, content) {
    const path = guardedVaultPath(rel);
    if (vaultPathTaken(path)) return false;
    await ensureFolder(path.split('/').slice(0, -1).join('/'));
    let wrote = true;
    const undo = ownRemember(path, hashText(content));
    try { await vault.create(path, content); } catch (e) { wrote = false; undo(); }
    if (wrote) stampWrite();
    return wrote;
  }
  /* Guarded folder creation for user-named destinations (the wizard's
     scaffold). ensureFolder itself stays unguarded because every existing
     caller hands it a path that already passed a guard. */
  async function ensureVaultFolder(rel) {
    await ensureFolder(guardedVaultPath(rel));
  }
  /* Refuses (code 'STALE') when somebody else changed, moved or deleted this
     path since the page last read it — see the ledger above. That includes the
     file being GONE: a writer addressing a path the page loaded must not bring
     a moved file back as a second copy (L3-06). A path no event ever named is
     simply new, and is created. */
  /* `opts.stamp`: the load the calling operation began from (opWriter).

     And refuses, the same way, when the text process() hands over is not the
     text this page holds for the file (rec.held, in the ledger above): a change
     that is on disk and not yet reported. The comparison is made inside the
     callback because that is the one place reading and writing are a single
     step, the shape patchVaultFile has for Settings.md. The refusal itself is
     raised after process() has given up, since raising it starts a reload. The
     path is marked stale and unseen, so that reload reads the disk (readText,
     below). A file
     this page never read has nothing to compare and is written as before. */
  async function writeFile(rel, content, opts) {
    const stamp = opts ? opts.stamp : undefined;
    winEnter();
    try {
      assertSameBook(rel, null, stamp);
      const path = guardedPath(rel);
      await assertFresh(path, rel);
      assertSameBook(rel, path, stamp);
      const undo = ownRemember(path, hashText(content));
      const k = keyOf(path);
      let conflict = false, before, wrote;
      try {
        const f = vault.getFileByPath(path);
        if (f) {
          await vault.process(f, current => {
            before = rec.held.get(k);
            const disk = noBom(current);
            if (before && disk !== before.text && disk !== noBom(content) && !isFreshWriter(rel)) {
              conflict = true;
              throw new Error('changed on disk');
            }
            /* Set here, not after the await: the next write of this file may
               already be queued behind this one. */
            hold(rec.held, path, content);
            wrote = rec.held.get(k);
            return content;
          });
        } else {
          await ensureFolder(path.split('/').slice(0, -1).join('/'));
          await vault.create(path, content);
          hold(rec.held, path, content);
        }
      } catch (e) {
        undo();
        if (conflict) { rec.unseen.add(k); markStale(path, false); throw staleError(rel); }
        if (wrote && rec.held.get(k) === wrote) {
          if (before) rec.held.set(k, before); else rec.held.delete(k);
        }
        throw e;
      }
      stampWrite();
    } finally { winLeave(); }
  }
  /* Binary sibling of writeFile — same containment guard. Used for uploaded
     tax documents (PDFs, images). */
  async function writeBinary(rel, data, opts) {
    const stamp = opts ? opts.stamp : undefined;
    winEnter();
    try {
      assertSameBook(rel, null, stamp);
      const path = guardedPath(rel);
      await assertFresh(path, rel);
      assertSameBook(rel, path, stamp);
      const undo = ownRemember(path, BIN);
      try {
        const f = vault.getFileByPath(path);
        if (f) { await vault.modifyBinary(f, data); }
        else {
          await ensureFolder(path.split('/').slice(0, -1).join('/'));
          await vault.createBinary(path, data);
        }
      } catch (e) { undo(); throw e; }
      stampWrite();
    } finally { winLeave(); }
  }
  /* THE body-preserving write, as a named operation. note-file.js calls this
     invariant "THE ONE INVARIANT THAT MATTERS" — patch the frontmatter, never
     touch the body — but it used to live at four call sites as a bare string
     idiom, `writeFile(rel, \`---\n${patchFrontmatter(raw, u)}\n---${body}\`)`,
     syntactically identical to the seven REBUILD writes that deliberately
     stamp over the body. Two opposite contracts wearing the same syntax: a
     new view copying the nearest example had a coin-flip chance of eating
     user prose. The name is the whole value — "I am preserving the body" is
     now greppable and reviewable. No newline before `body`: parseFrontmatter's
     body starts immediately after the closing fence and keeps its own leading
     break, so adding one would grow the file on every save. Returns the
     patched block, because accounts.js must re-capture it (each patch is
     computed against the PREVIOUS block, or saves undo each other). */
  /* One line ending for the whole file: the body's, or failing that the
     captured block's, or LF. The block used to be joined with '\n' onto a body
     that kept its own '\r\n', so a Windows-edited note came back with a CRLF
     body under an LF frontmatter — mixed endings, a whole-file diff under sync
     (2026-10-14 audit, L3-11). The captured block is read as LF first so
     patchFrontmatter sees the same lines whatever the file's ending. */
  async function patchFile(rel, raw, body, updates, opts) {
    const eol = lineEndingOf(body) || lineEndingOf(raw) || '\n';
    const lf = patchFrontmatter(String(raw == null ? '' : raw).replace(/\r\n/g, '\n'), updates);
    const fm = eol === '\n' ? lf : lf.replace(/\n/g, eol);
    await writeFile(rel, `---${eol}${fm}${eol}---${body}`, opts);
    return fm;
  }
  /* Delete, as the only deletion this plugin performs.

     `vault.trash(f, false)` — the SYSTEM-trash flag is deliberately false, so
     whatever goes lands in the vault's own `.trash` and is recoverable from
     inside Obsidian. Every file this app deletes is one the user could have
     written by hand, so a one-way door is never the right shape; categories.js
     and notes.js each reasoned their way to that call separately, and a third
     and fourth copy is how one of them eventually gets the flag backwards.

     Takes a TAbstractFile, not a path, and takes it from the caller: a path
     re-resolved after a confirmation dialog either no longer exists — and the
     old note code cheerfully announced a delete having deleted nothing — or now
     points at a DIFFERENT file, which it would then trash. A TFile survives a
     rename; a path does not. Folders go through here too (an account's
     Transactions/ folder), which is why this reaches for the abstract type.

     Stamped both sides like every write, so the vault watcher recognises the
     change as ours and does not schedule a reload on top of the caller's own
     in-memory cleanup. Returns false for nothing-to-delete so a caller can say
     so rather than claim a success. */
  async function trashFile(file, opts) {
    if (!file) return false;
    const stamp = opts ? opts.stamp : undefined;
    winEnter();
    try {
      /* A TFile taken before a dialog is a file of the book that was open THEN;
         the same refusal as a write (assertSameBook, above), before and after
         the wait. */
      assertSameBook(relOf(file.path), null, stamp);
      /* And the containment a write gets (withinBudget, above): this app
         deletes nothing outside the open book's folder — and, in a book at the
         vault root, nothing that is not one of the book's own files, however
         the caller came by the TFile. */
      if (!withinBudget(collapsePath(file.path))) {
        throw new Error(`Refused delete outside the budget folder: ${relOf(file.path)}`);
      }
      /* Re-asked here, after whatever dialog the caller put the reader through
         (2026-10-14 audit, L3-13). A TFile follows its file through a rename, so
         a path that no longer resolves to THIS file means it is gone (nothing to
         delete — said as false, not as a success) or was deleted and replaced by
         a different file (a sync, another pane), which this would otherwise trash
         at the old path. categories.js carried the check for itself; plans, tax
         years, accounts and notes did not.

         "This file" is the same object, or — because a vault may rebuild its
         index and hand back a fresh object for an unchanged file — the same path
         with the same creation time (both without stat only in the bare-node
         harness). A FOLDER has no content of its own to be mistaken for another,
         so it only has to still exist. */
      const isFolder = Array.isArray(file.children);
      const now = isFolder ? vault.getFolderByPath(file.path) : vault.getFileByPath(file.path);
      if (!now) return false;
      const same = isFolder || now === file || (now.path === file.path
        && (now.stat && file.stat ? now.stat.ctime === file.stat.ctime : !now.stat && !file.stat));
      if (!same) throw staleError(relOf(file.path));
      await assertFresh(file.path, relOf(file.path));
      assertSameBook(relOf(file.path), file.path, stamp);
      const undo = ownRemember(file.path, GONE);
      try { await vault.trash(file, false); } catch (e) { undo(); throw e; }
      rec.held.delete(keyOf(file.path));   // nothing is there any more to compare a new file with
      stampWrite();
      return true;
    } finally { winLeave(); }
  }
  function fileAt(rel) {
    return vault.getFileByPath(relPath(rel));
  }
  /* The folder at `rel`, or null. The sibling of fileAt, and it exists for the
     same reason: a caller that needs to hand a folder to trashFile should not
     have to know that Obsidian keeps files and folders behind two lookups. */
  function folderAt(rel) {
    return vault.getFolderByPath(relPath(rel));
  }
  /* fileAt's VAULT-ROOT sibling — the read half of the split writeFile /
     writeVaultFile already draws for writes. `rel` here is a path from the
     VAULT root, exactly what writeVaultFile()/exportPaths()/reportPaths()
     hand back (Exports/, Reports/ — folders that are deliberately siblings
     of the budget folder, not inside it). fileAt() cannot be reused for
     these: it resolves through relPath(), which PREFIXES the budget folder
     unconditionally, so `fileAt('Reports/x.md')` actually looks up
     `<budget folder>/Reports/x.md` — a path nothing ever writes to. That
     exact mismatch shipped in 1.28.0: writeVaultFile() wrote the report to
     the real `Reports/x.md`, refreshResult() immediately looked it up
     through fileAt() at the wrong root, found nothing, and cleared the
     result the write had just set — the report existed on disk from the
     first click, and the button looked dead forever after. Guarded the same
     way the write side is (guardedVaultPath, not a bare vault.getFileByPath)
     so a hostile path is refused here too, not just on the way in. */
  function fileAtVaultPath(rel) {
    let path;
    try { path = guardedVaultPath(rel); } catch (e) { return null; }
    return vault.getFileByPath(path);
  }
  /* readFile's vault-root sibling, for the same reason fileAtVaultPath is
     fileAt's — a report/export note living outside the budget folder needs
     its content read back (the Copy affordance, for a report found on disk
     rather than freshly generated) through the SAME root convention it was
     written under. */
  async function readVaultFile(rel) {
    const f = fileAtVaultPath(rel);
    return f ? await vault.cachedRead(f) : null;
  }
  /* folderAt's vault-root sibling — same reasoning as fileAtVaultPath, for a
     caller that wants the Reports/ folder itself (revealing it in the file
     explorer when no individual report file is on hand yet to reveal). */
  function folderAtVaultPath(rel) {
    let path;
    try { path = guardedVaultPath(rel); } catch (e) { return null; }
    return vault.getFolderByPath(path);
  }
  /* ISSUE 64. "Is this path already used?", asked the way the FILESYSTEM would
     answer it rather than the way Obsidian's index does.

     `fileAt` is vault.getFileByPath — an exact-key lookup. macOS, iOS and
     iCloud Drive all resolve paths case-insensitively, so `IRP5.pdf` and
     `irp5.pdf` are ONE file on disk and two keys in that index. Probing with
     the exact key alone reports the second as free, and the write then either
     lands on the first file or throws.

     views/notes.js worked this out first and folds both sides in its own
     `taken()`; three other guards did not, and one of them
     (views/tax.js's certificate upload) protects a BINARY write whose own
     comment promises "a re-upload never silently overwrites an earlier
     certificate". load.js's txSegment comment records the repo paying for this
     asymmetry once already.

     Folds the FILENAME against the folder's own children, so it costs one
     folder read rather than a vault walk. */
  function pathTaken(rel) {
    if (fileAt(rel)) return true;
    const full = relPath(rel);
    const cut = full.lastIndexOf('/');
    if (cut < 0) return false;
    const folder = vault.getFolderByPath(full.slice(0, cut));
    if (!folder) return false;
    const want = full.slice(cut + 1).toLowerCase();
    return (folder.children || []).some(c => String(c.name || '').toLowerCase() === want);
  }
  /* pathTaken's VAULT-ROOT twin: is `rel` (a path from the vault root, the
     convention writeVaultFile/fileAtVaultPath use) already used — by a file
     OR a folder, since neither leaves room to create a file — asked the way
     the filesystem answers rather than the way Obsidian's index does?

     Every segment is compared through foldSeg (case-folded, NFC), not only
     the filename as pathTaken does, because the vault-root destinations are
     typed folders and a folder can differ by case as easily as a file can:
     an export into `Exports/` lands on disk in an existing `exports/`.

     Walks from the deepest prefix the index knows EXACTLY — usually the
     parent, so it costs one folder's children — and only from the vault root
     (vault.getRoot()) when not even the first segment matches exactly. A
     vault that cannot hand back its root (the bare-node harness) then
     answers false for a folder-CASE variant at the very top; the filename
     and every deeper segment still fold. A FILE where a folder segment
     should be is not "taken" (nothing can be created there, and the write
     will say so). A path guardedVaultPath refuses — one escaping the vault —
     is false: it is refused, not occupied.

     Returns a boolean. createVaultFileIfAbsent uses it; the budget export's
     "this replaces …" list is to adopt it (2026-10-07 audit, L4A-07 a),
     where fileAtVaultPath's exact lookup missed `exports/…summary.csv` that
     the click then overwrote. fileAtVaultPath itself stays exact: it hands
     back the TFile to OPEN, and folding there would open a different key. */
  function vaultPathTaken(rel) {
    let path;
    try { path = guardedVaultPath(rel); } catch (e) { return false; }
    if (vault.getAbstractFileByPath(path)) return true;
    const segs = path.split('/');
    let i = segs.length - 1;
    let folder = null;
    for (; i > 0; i--) {
      folder = vault.getFolderByPath(segs.slice(0, i).join('/'));
      if (folder) break;
    }
    if (!folder) {
      folder = typeof vault.getRoot === 'function' ? vault.getRoot() : null;
      i = 0;
    }
    if (!folder) return false;
    for (; i < segs.length; i++) {
      const want = foldSeg(segs[i]);
      const hit = (folder.children || []).find(c => foldSeg(c.name) === want);
      if (!hit) return false;
      if (i === segs.length - 1) return true;
      if (!(hit instanceof TFolder)) return false;
      folder = hit;
    }
    return false;
  }
  const { mdFilesIn, mdFilesUnder, subfoldersIn, subfoldersUnder } = live;

  /* readersAt(base) — the READ half of this io (readFile and the four folder
     walkers), rooted at `base()` instead of the open book. The functions above
     are readersAt(basePath): rooted at the open book, resolved per call, as
     they always were.

     WHY A LOAD NEEDS ITS OWN ROOT (ADR 0009, 2026-11 review). A full load is
     dozens of awaited reads, and each one used to resolve its path through
     activeFolder() at the moment it ran. A book switch landing mid-load
     therefore split the load across two books — the household's categories
     and Settings.md, the client's transaction rows — and that mixture was
     handed to every caller as "the state". load.js now captures the folder
     ONCE when a load starts and reads every file through readersAt() pinned
     to it, so a load reads one book whatever happens to the open book while
     it runs; whether its result is still wanted is load.js's decision.

     Same per-io stale record as the live readers: a file read here is held
     current by this io, exactly as before. Published on the view ctx as
     `readersAt(folder)`, folder in basePath()'s form.

     `held` is where the texts read are noted (rec.held, in the ledger). The
     live readers note them at once: their caller has them. A pinned reader
     keeps its own until keep() is called, because a load's reads are what the
     page holds only once that load has become the page. */
  function readersAt(base, held = new Map()) {
    const rp = p => normalizePath(base() + '/' + p);
    /* A path writeFile found changed is read from the DISK, once. cachedRead
       answers from a copy that only a change Obsidian has noticed refreshes,
       and writeFile found this one first (rec.unseen); vault.read refreshes
       that copy too. Every other change was reported, so cachedRead has it. */
    async function readText(f) {
      const k = keyOf(f.path);
      let text;
      if (rec.unseen.has(k)) { text = await vault.read(f); rec.unseen.delete(k); }
      else text = await vault.cachedRead(f);
      hold(held, f.path, text);
      return text;
    }
    const keep = () => { for (const [k, e] of held) rec.held.set(k, e); };
    async function readFile(rel) {
      const path = rp(rel);
      const f = vault.getFileByPath(path);
      const text = f ? await readText(f) : null;
      /* The caller now holds this file's CURRENT bytes, so whatever it writes
         back is built on them: whatever made the path stale is no longer a
         reason to refuse. (Writers that read first — the rules file, the deleted
         log, the Settings updater — rely on this; load-time writers never call
         it between the load and the Save.) */
      rec.stale.delete(keyOf(path));
      return text;
    }
    function mdFilesIn(rel) {
      const f = vault.getFolderByPath(rp(rel));
      if (!f) return [];
      return f.children.filter(c => c instanceof TFile && c.extension === 'md');
    }
    /* Every .md at or below `rel`, depth-first.

       mdFilesIn reads one level, and the reason is the WRITERS, not the folder.
       No folder in this vault is flat by construction — it is user-writable
       markdown, and filing dormant accounts into Accounts/Closed/ or a year of
       notes into Notes/2026/ is an ordinary tidy-up. Notes/ is read with this
       function because every note writer addresses `n.rel`, the path the note
       was read from. Accounts/ joined it once its writers learned `a.rel` too
       (ISSUE 60) — before that, a recursing loader plus one balance edit left
       R88 000 nested and R90 000 flat, one account in two files. Categories/,
       Budgets/, Plans/ and Tax/ are still read one level, because their writers
       ASSEMBLE `<Folder>/<name>.md` and would fork a nested file the same way.
       Switching a folder to this function means teaching its writers the path
       FIRST; tests/account-file-paths.test.cjs holds that order.

       Walks the tree rather than filtering vault.getMarkdownFiles(), so the cost
       stays proportional to the folder rather than to the vault. */
    function mdFilesUnder(rel) {
      const root = vault.getFolderByPath(rp(rel));
      if (!root) return [];
      const out = [];
      const walk = folder => {
        for (const c of folder.children) {
          if (c instanceof TFile) { if (c.extension === 'md') out.push(c); }
          else if (c instanceof TFolder) walk(c);
        }
      };
      walk(root);
      return out;
    }
    function subfoldersIn(rel) {
      const f = vault.getFolderByPath(rp(rel));
      if (!f) return [];
      return f.children.filter(c => c instanceof TFolder);
    }
    /* Every folder at or below `rel`, shallowest first. ISSUE 97.

       subfoldersIn reads one level, and for Transactions/ that costs ROWS: an
       account filed under Transactions/Closed/<name>/ loads its balance (since
       ISSUE 60 taught Accounts/ to recurse) while its money silently is not
       there. There is no disclosure list for transactions, so nothing says so.

       Breadth-first is load-bearing, not tidiness. Two folders can present the
       same leaf name — Transactions/<name>/ and Transactions/Closed/<name>/ —
       and the label is the leaf. Shallowest-first makes "the first one wins"
       mean the obvious one, deterministically, rather than depending on the
       order the vault hands back its children; the losers are disclosed rather
       than dropped. */
    function subfoldersUnder(rel) {
      const root = vault.getFolderByPath(rp(rel));
      if (!root) return [];
      const out = [];
      let level = root.children.filter(c => c instanceof TFolder);
      while (level.length) {
        const next = [];
        for (const f of level) { out.push(f); for (const c of f.children) if (c instanceof TFolder) next.push(c); }
        level = next;
      }
      return out;
    }
    /* relOf: what a file these readers found is called inside their book —
       the `rel` load.js keeps beside everything it reads, so a writer can
       address the file it came from. relUnder (top of this file), so a book at
       the vault root gets the path whole instead of minus its first letters. */
    return { basePath: base, relPath: rp, relOf: p => relUnder(base(), p), readFile, readText, keep, mdFilesIn, mdFilesUnder, subfoldersIn, subfoldersUnder };
  }

  return {
    basePath, relPath, readFile, writeFile, writeVaultFile, patchVaultFile, writeVaultBinary, writeBinary, patchFile, trashFile, fileAt, pathTaken, folderAt, mdFilesIn, mdFilesUnder, subfoldersIn, subfoldersUnder, ensureFolder,
    /* A load's own root (see readersAt above): the read half, pinned. */
    readersAt: folder => readersAt(() => normalizePath(folder)),
    /* An operation's writers, bound to the load it began from (see above). */
    opWriter,
    createVaultFileIfAbsent, ensureVaultFolder, fileAtVaultPath, readVaultFile, folderAtVaultPath, vaultPathTaken,
    /* The change ledger (see the block above makeIo): the watcher reports what
       it saw, a full reload brackets itself, the controller hears refusals. */
    observeChange, staleMark, staleClear, isStaleFile, onStaleWrite,
    /* destinationProblem (module level, above) bound to THIS vault: its own
       config folder (vault.configDir, read at call time), the open book, and
       every other book the vault holds — an export written into client B's
       Transactions/ while A is open is parsed back in as B's data the next
       time B opens (ADR 0009 §4). `opts` still overrides any of them, for a
       caller that knows better. Same contract and return as the unbound
       function. */
    destinationProblem: (folder, opts) => destinationProblem(folder, {
      configDir: vault.configDir, budgetFolder: plugin.activeFolder(), budgetFolders: plugin.allBookFolders(), ...(opts || {}),
    }),
    lastWriteAt: () => plugin._lastWrite || 0,
  };
}

/* An operation's writer for a ctx, whoever built it. The plugin's ctx always
   has io.js's opWriter (registerIo, below), and that is what this returns. A
   ctx assembled WITHOUT io.js — the bare-node harnesses that publish a
   writeFile spy of their own and register one view on it — has no load to
   stamp, so it gets that ctx's own writers, never refusing: there is no
   second book in such a ctx for a write to land in. Views call this rather
   than ctx.opWriter() so those harnesses keep driving the real view code. */
function opWriterOf(ctx, mode) {
  if (ctx && typeof ctx.opWriter === 'function') return ctx.opWriter(mode);
  const call = name => (...a) => ctx[name](...a);
  return { stamp: undefined, reason: () => null, replaced: () => null,
    writeFile: call('writeFile'), writeBinary: call('writeBinary'), patchFile: call('patchFile'), trashFile: call('trashFile') };
}

function registerIo(ctx) {
  ctx.provide(makeIo(ctx, { view: true }));
}

module.exports = registerIo;
module.exports.makeIo = makeIo;
module.exports.destinationProblem = destinationProblem;
module.exports.opWriterOf = opWriterOf;
/* The two root-aware path questions, for any module that still spells them by
   hand (see "a book at the vault root", top of this file). */
module.exports.insideBook = insideBook;
module.exports.relUnder = relUnder;
/* And what a book owns — the same question at a folder, a narrower one at the
   vault root (see "what a book at the vault root OWNS", above). */
module.exports.bookOwns = bookOwns;
module.exports.bookOwnsPath = bookOwnsPath;
module.exports.BOOK_FILES = BOOK_FILES;
module.exports.BOOK_FOLDERS = BOOK_FOLDERS;
