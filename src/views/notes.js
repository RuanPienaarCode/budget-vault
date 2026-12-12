'use strict';
/* Notes — write something down about an account, a debt, a period, or nothing
   in particular, and find it again later.

   The prose half of a budget. Every other page here holds figures the vault
   can derive; this one holds the things it cannot: what the bank said on the
   phone, why last month looked wrong, which quote you are still waiting on.

   THE DIVISION OF LABOUR WITH OBSIDIAN. This page creates notes, lists them,
   filters them and opens them. It does not EDIT them — the Open button hands
   the file to a real Obsidian tab, which already has a markdown editor,
   wikilink completion, attachments, and sync. Rebuilding a worse one inside a
   view that re-renders on every vault change would be a lot of code to end up
   behind on features and at risk of writing over an edit made in the other
   tab a second earlier.

   Which is why the only write this module makes to an EXISTING note is
   patchFrontmatter (in repointNotes below), and why the body is never
   serialized from state. See the header of src/notes.js. */

const { opWriterOf } = require('../io');
const { el, kpiTiles, icoEl, refocus, caveatChip } = require('../dom');
const { askFields, confirmModal } = require('../modal');
const { yamlStr, parseFrontmatter } = require('../markdown');
const { todayIso } = require('../dates');
const {
  NOTES_DIR, NOTE_KINDS, noteForLink, isTracked,
  uniqueNotePath, serializeNote, notesFor, sortNotes, isOrphan, fold,
} = require('../note-file');
// For the accessible names only — this page's visible copy is still English.
const i18n = require('../i18n');
/* The kind's name on screen. KIND_LABELS (note-file.js) stays the English word the
   file format and the tests know; this is what the reader is shown. */
const kindLabel = kind => i18n.t('notes.kind.' + kind);

/* Separates kind from subject inside one dropdown value ("account\u001FCash").

   A control character rather than punctuation, because the subject half is a
   name the USER chose: ':', '|', '/' and '-' all turn up in real account and
   debt names, and a separator that can occur inside a subject splits the value
   in the wrong place — filtering to a debt called "Car: Toyota" would go
   looking for a debt called "Car". safeSeg strips \x00-\x1F, so no filename
   this plugin writes can carry one either.

   Written as an escape, and U+001F rather than NUL: a literal control byte in
   the source makes grep treat this file as binary, and a NUL specifically is
   replaced with U+FFFD on some DOM attribute paths — which would break the
   round trip through the <option value> this is packed into. */
const SEP = '\u001F';

module.exports = function registerNotes(ctx) {
  const { S, $, app, toast, writeFile, readFile, fileAt, mdFilesUnder } = ctx;

  /* No ctx.registerDirty and no ctx.dirtyFlag, DELIBERATELY: every edit here
     (new note, re-subject, delete) writes to disk in the same interaction, so
     there is never an unsaved draft to protect from a reload. Recorded
     because an absent registration otherwise reads as a view that forgot —
     the fail-open shape registerDirty was built to end. */

  /* The filter's SHAPE belongs to this module, so this module seeds it — the
     same split accounts.js makes for S.acctView. It lived in controller.js's
     state block for exactly one build, which was long enough for the view to
     throw on `S.noteFilter.about` anywhere the controller had not run: the
     view module and the only thing that gave its state a value were two files
     apart, and nothing connected them. */
  S.notes = S.notes || [];
  S.noteFilter = S.noteFilter || { about: '', q: '' };

  /* ---------------------- what a note can be about ----------------------
     Read from live state on every call rather than cached: an account created
     on the Accounts page has to be pickable here without a reload, and this
     list is a few dozen strings. */
  function subjectsOf(kind) {
    switch (kind) {
      case 'account': return S.accounts.map(a => a.name);
      case 'category': return S.categories.map(c => c.name);
      case 'debt': return S.debts.map(d => d.name);
      case 'asset': return S.assets.map(a => a.name);
      case 'service': return S.services.map(s => s.name);
      case 'owed': return S.owed.map(o => o.person);
      /* Periods are not a list anyone maintains — they are generated. Offer
         the one being looked at plus the recent past, which is the whole range
         a "why was this month odd" note is ever written about. */
      case 'period': return periodChoices();
      default: return [];
    }
  }

  function periodChoices() {
    const out = [];
    let p = S.period;
    for (let i = 0; i < 12 && p; i++) { out.push(p); p = ctx.shiftPeriod(p, -1); }
    return out;
  }

  /* The flat "About" list behind the one dropdown in the New note dialog and
     the page's own filter.

     One list rather than a kind picker plus a dependent subject picker,
     because askFields builds its controls once and cannot repopulate a
     dropdown when another changes — and because on a phone one scrollable list
     of everything you own beats two taps and a dependency. */
  function aboutOptions({ includeAll = false } = {}) {
    const out = includeAll ? [{ value: '', label: i18n.t('notes.about.all') }] : [];
    /* The page filter (includeAll) is wide enough for the long "General — not
       about one thing"; the dialogs' box is not in every language, so they
       read a key sized for it — the same words in English
       (tests/select-options-fit-phone.test.cjs). */
    out.push({ value: `general${SEP}`, label: i18n.t(includeAll ? 'notes.about.general' : 'notes.about.generalShort') });
    for (const kind of NOTE_KINDS) {
      if (kind === 'general') continue;
      for (const name of subjectsOf(kind)) {
        if (!name) continue;
        out.push({ value: kind + SEP + name, label: `${kindLabel(kind)} · ${name}` });
      }
    }
    /* A note whose subject no longer exists still has to be selectable in the
       filter, or the only notes you cannot reach are the ones that most need
       looking at. Added after the live entities so it reads as the tail. */
    /* Keyed FOLDED, because notesFor, isOrphan, noteButton and the Subjects
       tile all fold — and a set that compares verbatim while everything else
       compares folded disagrees with all of them. A note whose subject is
       "cash" against an account named "Cash" got a second dropdown row reading
       "Account · cash (missing)", sitting under the real one, for a note the
       card correctly showed as attached. */
    const live = new Set(out.map(o => {
      const i = o.value.indexOf(SEP);
      return i === -1 ? o.value : o.value.slice(0, i) + SEP + fold(o.value.slice(i + 1));
    }));
    for (const n of S.notes) {
      const key = n.kind + SEP + fold(n.subject);
      if (n.subject && !live.has(key)) {
        live.add(key);
        out.push({ value: n.kind + SEP + n.subject, label: i18n.t('notes.about.missing', { kind: kindLabel(n.kind), subject: n.subject }) });
      }
    }
    return out;
  }

  const splitAbout = v => {
    const i = (v || '').indexOf(SEP);
    return i === -1 ? { kind: 'general', subject: '' } : { kind: v.slice(0, i), subject: v.slice(i + 1) };
  };

  /* ------------------------------ the list ------------------------------- */

  /* Live names per kind, folded, for the orphan test. Built once per render —
     isOrphan is asked per note, and rebuilding the set inside that loop would
     walk every account for every note. */
  function knownNames() {
    const out = new Map();
    for (const kind of NOTE_KINDS) {
      if (!isTracked(kind)) continue;
      out.set(kind, new Set(subjectsOf(kind).map(fold)));
    }
    return out;
  }

  function visibleNotes() {
    const f = S.noteFilter;
    let list = S.notes;
    if (f.about) {
      const { kind, subject } = splitAbout(f.about);
      list = subject ? notesFor(list, kind, subject) : list.filter(n => n.kind === kind);
    }
    const q = fold(f.q);
    if (q) list = list.filter(n => fold(n.title).includes(q) || fold(n.excerpt).includes(q) || fold(n.subject).includes(q));
    return sortNotes(list);
  }

  function renderNotesKpis() {
    const known = knownNames();
    const tile = kpiTiles($('#notesKpis'));
    tile(i18n.t('nav.notes'), String(S.notes.length));
    /* How many things you have written about, not how many things exist —
       "12 notes across 5 accounts" is the shape of the answer. */
    const subjects = new Set(S.notes.filter(n => n.subject).map(n => n.kind + SEP + fold(n.subject)));
    tile(i18n.t('notes.kpi.subjects'), String(subjects.size));
    const orphans = S.notes.filter(n => isOrphan(n, known.get(n.kind) || new Set()));
    tile(i18n.t('notes.unmatched'), String(orphans.length), orphans.length ? 'text-warning' : '',
      orphans.length ? i18n.t('notes.kpi.gone') : '');
  }

  /* `i` is the card's position in the list as drawn. Every action on a card
     ends in renderNotes(), which rebuilds the list the pressed button is in,
     so each button carries a focus key (dom.js refocus) and its handler says
     where the reader lands: on the same note when it is still there, on the
     note that moved up when it is not (audit of 11 Nov 2026, task 16).
     Position for the ones that remove a card; the note's own path for the one
     that keeps it, because a re-pointed note can move in the list. */
  function noteCard(n, known, i) {
    const orphan = isOrphan(n, known.get(n.kind) || new Set());
    const head = el('div', { class: 'note-card-h' },
      el('button', { type: 'button', class: 'note-title', 'data-focus-key': `note-title:${i}`, onclick: () => openNote(n, i) }, n.title),
      el('span', { class: 'note-date num' }, n.created || ''));

    const meta = el('div', { class: 'note-meta' });
    if (n.subject) {
      meta.append(el('span', { class: `category-badge badge-${n.kind === 'general' ? 'transfer' : 'savings'}` },
        `${kindLabel(n.kind)} · ${n.subject}`));
    } else {
      meta.append(el('span', { class: 'category-badge badge-transfer' }, kindLabel(n.kind)));
    }
    if (orphan) {
      /* Named, not hidden and not auto-corrected. A rename the plugin can
         SEE is repaired for you (see repointNotes); a debt renamed by editing
         a cell in Debts.md, or an account renamed while the plugin was closed,
         cannot be observed at all — so the note says plainly that its subject
         has gone and puts the fix one tap away rather than pretending. */
      /* "Says plainly" was only true under a mouse. This was a button whose
         one tap went straight to the re-point dialog, with the sentence that
         explains WHY in its `title` — so on a phone the reader was asked what
         the note is about before being told that anything was wrong with it
         (audit of 11 Nov 2026, task 18). It is a chip now (dom.js caveatChip):
         the tap reveals the reason, and the reason names the button that
         fixes it, which sits on this same card. */
      meta.append(caveatChip(
        [icoEl(['unlink', 'link-2off', 'alert-triangle']), i18n.t('notes.unmatchedChip')],
        i18n.t('notes.orphan.why', { kind: i18n.t('notes.kindIn.' + n.kind), subject: n.subject }),
        'category-badge badge-dup note-orphan'));
    }

    const card = el('div', { class: 'note-card' }, head, meta);
    if (n.excerpt) card.append(el('div', { class: 'note-excerpt' }, n.excerpt));
    card.append(el('div', { class: 'note-actions' },
      el('button', { class: 'btn-ghost btn-ghost-sm', onclick: () => openNote(n, i) },
        icoEl(['file-pen', 'file-edit', 'pencil']), i18n.t('food.open')),
      el('button', { class: 'btn-ghost btn-ghost-sm', 'data-focus-key': `note-subject:${n.rel}`, onclick: () => repointOne(n) },
        icoEl(['link', 'link-2']), i18n.t('notes.changeSubject')),
      el('button', { class: 'btn-ghost btn-ghost-sm', 'aria-label': i18n.t('notes.aria.delete', { title: n.title }), 'data-focus-key': `note-del:${i}`, onclick: () => deleteNote(n, i) },
        icoEl(['trash-2', 'trash']), i18n.t('acct.btn.delete'))));
    return card;
  }

  function renderNotes() {
    renderNotesKpis();

    /* Rebuild the About filter from current state, holding the selection.
       Accounts and debts come and go while the app is open, so a list built
       once at mount goes stale — and a filter that silently drops the subject
       it was set to shows the reader "no notes" for a note that is right
       there. */
    const sel = $('#noteAbout');
    const keep = S.noteFilter.about;
    sel.empty();
    /* Collected as they are built rather than read back off the element
       afterwards: the list is already in hand, and asking the DOM what we just
       put into it is a round trip that answers a question we can answer. */
    const values = [];
    for (const o of aboutOptions({ includeAll: true })) {
      values.push(o.value);
      sel.append(el('option', { value: o.value }, o.label));
    }
    if (values.includes(keep)) sel.value = keep;
    else { sel.value = ''; S.noteFilter.about = ''; }
    $('#noteSearch').value = S.noteFilter.q;

    const list = $('#notesList');
    list.empty();
    const rows = visibleNotes();
    if (!rows.length) {
      const filtered = S.notes.length > 0;
      list.append(el('li', { class: 'note-empty text-muted' },
        filtered
          ? i18n.t('notes.empty.filtered')
          : i18n.t('notes.empty.none', { dir: NOTES_DIR + '/' })));
      return;
    }
    /* Each card in its own <li>. The card's title is a button rather than a
       heading — deliberately, since a heading that does something is its own
       anti-pattern — which left a screen reader no structure at all to move
       between notes by, only linear tabbing through every control of every
       card. A list restores "item 3 of 15" and the list rotor, and costs one
       element per card. */
    const known = knownNames();
    for (const [i, n] of rows.entries()) list.append(el('li', {}, noteCard(n, known, i)));
  }

  /* Where a reader lands when the card they were on has gone: the note that
     moved up into its place, else the one above, else New note. */
  const afterCard = (key, i) => refocus($('#notesList'), [`${key}:${i}`, `${key}:${i - 1}`, $('#noteAdd')]);

  /* ------------------------------ creating ------------------------------- */

  /* "Is this path already used?", asked the way the FILESYSTEM would answer it.

     `fileAt` is vault.getFileByPath — an exact-key lookup in Obsidian's index.
     macOS, iOS and iCloud Drive all resolve paths case-insensitively, so
     "Notes/2026-08-12 Bank call.md" and "…bank call.md" are one file on disk
     and two different keys in that index. Probing with the exact key alone
     reports the second as free, and vault.create then either writes THROUGH to
     the first note — destroying prose the user typed, the one thing this
     feature promises never to do — or throws, which before the guard above
     lost the new note just as silently.

     This repo has already paid for this once: see the comment above txSegment
     in load.js, where a `tx_label` differing only in case missed the in-memory
     lookup while the write still landed on the existing file. Same asymmetry,
     same fix — fold both sides.

     Built once per call rather than folding inside the probe, because
     uniqueNotePath may ask up to 999 times and each ask would otherwise walk
     the folder again. */
  function taken() {
    /* S.notes covers everything the loader found, including notes filed into
       subfolders; the vault listing catches anything written since. A new note
       is always created at the top of Notes/, so a nested path can never
       actually collide with one — they are in the set for completeness rather
       than because they can clash. */
    /* io.js relUnder, required here rather than at the top of the file: the
       slice it replaces (`f.path.slice(ctx.basePath().length + 1)`) dropped the
       first two characters of every path in a book at the vault root, whose
       base is '/' — 'tes/2026-08-12 bank call.md' — so the listing half of
       this set matched nothing there, and a note written since the load was
       reported free to a title differing only in case (2026-11-11 audit,
       task 2). */
    const { relUnder } = require('../io');
    const used = new Set(
      S.notes.map(n => n.rel.toLowerCase()).concat(
        mdFilesUnder(NOTES_DIR).map(f => relUnder(ctx.basePath(), f.path).toLowerCase())));
    return p => used.has(p.toLowerCase()) || !!fileAt(p);
  }

  /* `about` pre-selects a subject — passed by the note buttons on the Accounts,
     Debt, Services and Owed pages, so writing a note about the thing you are
     already looking at does not start with finding it in a dropdown. */
  async function addNote(about = '') {
    const options = aboutOptions();
    const preset = options.some(o => o.value === about) ? about : `general${SEP}`;
    const op = opWriterOf(ctx, { book: true });   // bound to the BOOK, not the exact load: this only creates from what is typed (io.js opWriter({ book: true }))
    const r = await askFields(app, i18n.t('notes.new'), [
      { key: 'title', label: i18n.t('notes.field.title'), type: 'text', placeholder: i18n.t('notes.field.titlePh') },
      { key: 'about', label: i18n.t('notes.field.about'), type: 'select', options, value: preset,
        desc: i18n.t('notes.field.aboutDesc') },
      { key: 'body', label: i18n.t('notes.field.note'), type: 'textarea', rows: 6,
        placeholder: i18n.t('notes.field.notePh') },
    /* Checked by the dialog while it is still open. This used to run after it
       had closed, so a note typed out in full but missing its title was thrown
       away with a toast (2026-11-25 audit, FUN-1) — the one form here whose
       other field is a paragraph of the reader's own writing. */
    ], { validate: v => ((v.title || '').trim() ? null : { field: 'title', message: i18n.t('notes.err.needsTitle') }) });
    if (!r) return;
    if (op.replaced()) return toast(op.replaced(), true);
    const title = (r.title || '').trim();
    if (!title) return toast(i18n.t('notes.err.needsTitle'), true);

    const { kind, subject } = splitAbout(r.about);
    const created = todayIso();
    let rel;
    try {
      rel = uniqueNotePath(created, title, taken());
    } catch (e) {
      // uniqueNotePath's own sentence is English; its code says which one it is.
      return toast(e && e.code === 'too-many' ? i18n.t('notes.err.tooMany') : (e.message || String(e)), true);
    }
    /* Guarded, because this is where the user's typed body actually lands. The
       call above was already wrapped and this one was not, so a rejected write
       — a path the case-folded probe below did not anticipate, a full disk, a
       sync lock — closed the dialog, discarded what they wrote and said
       nothing at all. */
    try {
      await op.writeFile(rel, serializeNote({ title, kind, subject, created, body: r.body || '' }));
    } catch (e) {
      return toast(i18n.t('notes.err.write', { error: e.message || e }), true);
    }

    /* Re-read rather than pushing a hand-built object onto S.notes: what the
       page lists then comes from the same parse as everything else, so a
       serializer/parser disagreement shows up on the first note instead of
       after the next reload. */
    await ctx.loadNotes();
    renderNotes();
    toast(i18n.t('cat.toast.created', { path: `${NOTES_DIR}/${rel.split('/').pop()}` }));
  }

  async function openNote(n, i) {
    const f = fileAt(n.rel);
    if (!f) { await ctx.loadNotes(); renderNotes(); afterCard('note-title', i); return toast(i18n.t('notes.err.gone'), true); }
    // A new tab, not this one — the budget view is a workspace leaf like any
    // other, and opening in place would close the app the reader is using.
    await app.workspace.getLeaf('tab').openFile(f);
  }

  /* ---------------------------- re-subjecting ----------------------------
     Both the fix for an orphan and the ordinary "actually this belongs to the
     other account". Writes ONLY the frontmatter keys — patchFrontmatter
     re-emits every line it does not model verbatim, so the body, the tags and
     anything the user added by hand come through untouched. */
  /* `op`: the writer of the operation that read `note` (io.js opWriter) — the
     read below is an await, and a repoint loop holds every note across them. */
  async function writeSubject(note, kind, subject, op = opWriterOf(ctx)) {
    const text = await readFile(note.rel);
    if (text == null) return false;
    const { raw, body } = splitFm(text);
    /* noteForLink, not `hasOwnNote(kind)` alone: that was a second rule for
       this key, and it wrote `[[Kids/School]]` — a link that resolves to
       nothing, since that category lives at Categories/Kids-School.md — where
       creating the same note writes none (2026-10-07 audit, L3-16). */
    const link = noteForLink(kind, subject);
    const updates = {
      note_kind: kind,
      note_subject: yamlStr(subject),
      /* null REMOVES the key — patchFrontmatter's contract. Moving a note from
         an account to a debt has to take the wikilink with it, or the graph
         keeps a link to a note the file no longer claims any relationship to.
         The same goes for a subject whose name cannot resolve as a link: the
         old link goes, and nothing phantom takes its place. */
      note_for: link ? yamlStr(link) : null,
    };
    await op.patchFile(note.rel, raw, body, updates);
    return true;
  }

  /* parseFrontmatter, the reader loadNotes already used to find this note's
     subject — not a regex of this file's own (2026-10-14 audit, L3-08). The
     copy did not strip a leading BOM, so a BOM'd note LOADED with its subject
     and then, on a re-point (the About chooser, the rename watcher), looked
     like a note with no frontmatter: patchFile prepended a second block and
     the household's own properties became body text. One reader means the
     loader and the writer cannot disagree about where a block starts. */
  function splitFm(text) {
    const { raw, body } = parseFrontmatter(text);
    return { raw, body };
  }

  async function repointOne(n) {
    const options = aboutOptions();
    const cur = n.kind + SEP + n.subject;
    const op = opWriterOf(ctx);   // the state this dialog was opened over (io.js opWriter)
    const r = await askFields(app, i18n.t('notes.repoint.title', { title: n.title }), [
      { key: 'about', label: i18n.t('notes.field.about'), type: 'select', options,
        value: options.some(o => o.value === cur) ? cur : `general${SEP}` },
    ]);
    if (!r) return;
    if (op.replaced()) return toast(op.replaced(), true);
    const { kind, subject } = splitAbout(r.about);
    if (kind === n.kind && subject === n.subject) return;
    if (!(await writeSubject(n, kind, subject, op))) return toast(i18n.t('notes.err.gone'), true);
    await ctx.loadNotes();
    renderNotes();
    // Still the same note, wherever it now sits; New note if the About filter
    // it was listed under no longer shows it.
    refocus($('#notesList'), [`note-subject:${n.rel}`, $('#noteAdd')]);
    toast(i18n.t('notes.toast.repointed'));
  }

  /* Move every note on one subject to another name.

     The caller is the vault rename watcher in controller.js: an account or
     category note renamed in Obsidian's own file explorer. Obsidian repairs
     the note_for wikilink itself, but not note_subject — which is the key
     everything in here reads — so without this a rename leaves the notes
     looking correctly linked and attached to nothing.

     Returns how many moved, and is silent when nothing matches: the caller
     watches every rename in the vault and should not have to ask first. */
  async function repointNotes(kind, oldSubject, newSubject) {
    if (!oldSubject || oldSubject === newSubject) return 0;
    const hits = notesFor(S.notes, kind, oldSubject);
    if (!hits.length) return 0;
    /* One load for the whole loop: a reload committing between two notes
       refuses the rest (io.js opWriter) rather than repointing a note of the
       next book that happens to share a path. The caller toasts the refusal. */
    const op = opWriterOf(ctx);
    for (const n of hits) await writeSubject(n, kind, newSubject, op);
    await ctx.loadNotes();
    return hits.length;
  }

  async function deleteNote(n, i) {
    /* Resolved BEFORE the confirm, and the TFile is what gets trashed.
       Resolving afterwards meant re-reading a path across an await the user
       spends seconds inside: if the note was renamed meanwhile, that path is
       either gone — and the old code cheerfully announced "Note deleted"
       having deleted nothing — or now points at a DIFFERENT file, which it
       would then trash. A TFile survives a rename; a path does not. */
    const f = fileAt(n.rel);
    if (!f) { await ctx.loadNotes(); renderNotes(); afterCard('note-del', i); return toast(i18n.t('notes.err.gone'), true); }
    const op = opWriterOf(ctx);   // the state this dialog was opened over (io.js opWriter)
    const go = await confirmModal(app, {
      title: i18n.t('notes.delete.title'),
      message: i18n.t('notes.delete.message', { title: n.title }),
      confirmText: i18n.t('notes.delete.title'),
    });
    if (!go) return;
    if (op.replaced()) return toast(op.replaced(), true);
    /* ctx.trashFile (io.js), not vault.trash: the file was resolved BEFORE the
       dialog and the reader spent seconds inside it. trashFile asks again
       afterwards — false when the note is gone, a STALE refusal when a
       different file now sits at the path (a sync landing under the same
       name) or another device changed it since it was read — which a bare
       vault.trash(f) did not: it trashed whatever was there, and announced
       "Note deleted" for a note that had already gone (2026-10-14 audit,
       L3-13). It is still the vault's own .trash (system-trash flag false),
       recoverable from inside Obsidian — a note is prose the user typed, so it
       earns at least the care categories.js and plan.js take. Read off ctx at
       call time, as views/accounts.js does. */
    let trashed;
    try {
      trashed = await op.trashFile(f);
    } catch (e) {
      return toast(i18n.t('notes.err.delete', { error: (e && e.message) || e }), true);
    }
    if (!trashed) { await ctx.loadNotes(); renderNotes(); afterCard('note-del', i); return toast(i18n.t('notes.err.gone'), true); }
    await ctx.loadNotes();
    renderNotes();
    afterCard('note-del', i);
    toast(i18n.t('notes.toast.deleted'));
  }

  /* ------------------- the affordance on the other pages -------------------
     A count, and a way in. Rendered next to an account/debt/service name so
     "find the notes I made about this" does not start on a different page.
     Returns a single button either way: no notes yet means "write the first
     one", which is the same gesture.

     The count is read when it is USED, not once at render. It used to be
     captured as the host page drew the chip, and the click acted on that
     captured number — so after the first note was written the chip went on
     reading "Write a note about <the account>", and a second tap opened a
     second New note dialog (2026-10-07 audit, L6-02). Nothing re-renders the host
     page after the plugin's own write: addNote refreshes the Notes page only,
     and the vault watcher deliberately ignores our own writes (controller.js).
     So the click asks S.notes at the moment of the tap, and the chip that
     started a note repaints itself once the note exists. A repaint rather
     than ctx.render(): the chip is the only thing on those five pages that
     reads S.notes, and a full re-render would throw away the reader's place
     on the page — an open drawer, an expanded caveat — to change one number.

     ONE painter for the chip's state, run at render and again after its note
     lands, so the label, the title, the style and the count cannot be written
     two ways. */
  function noteButton(kind, subject) {
    const count = () => notesFor(S.notes, kind, subject).length;
    const b = el('button', { type: 'button', class: 'note-chip' });
    const paint = () => {
      const n = count();
      const what = n ? i18n.t('notes.aria.count', { count: n, subject }) : i18n.t('notes.aria.write', { subject });
      b.classList.toggle('has-notes', n > 0);
      b.setAttribute('aria-label', what);
      b.setAttribute('title', what);
      b.empty();
      b.append(icoEl(['notebook-pen', 'sticky-note', 'file-text']), ...(n ? [String(n)] : []));
    };
    paint();
    b.addEventListener('click', async e => {
      e.stopPropagation();          // these sit inside rows and cards that are themselves clickable
      if (count()) return showNotesFor(kind, subject);
      await addNote(kind + SEP + subject);
      paint();
    });
    return b;
  }

  /* Jump to the Notes page with the filter already set. The point of the chip:
     one tap from the account to everything written about it. */
  function showNotesFor(kind, subject) {
    S.noteFilter = { about: kind + SEP + subject, q: '' };
    ctx.switchView('notes');
  }

  /* writeNoteSubject is published as the one primitive that moves a note from
     one subject to another — repointNotes (a whole rename) and repointOne (the
     reader picking from the dropdown) are both just callers of it. Exposed
     rather than kept private because its `note_for` branch is the only place
     the wikilink is REMOVED, and that branch is unreachable through
     repointNotes, which cannot change a note's kind. Untestable-through-the-
     front-door is how a graph fills up with links to files that do not exist. */
  ctx.provide({ renderNotes, addNote, repointNotes, writeNoteSubject: writeSubject, noteButton });
};
