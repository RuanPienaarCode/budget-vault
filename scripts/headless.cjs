'use strict';
/* openBook — budget-vault's own figures, read outside Obsidian.

   WHY THIS EXISTS. The Pienaar MCP answers "how are we doing against the
   budget" for a household whose vault is a folder of markdown on disk. The one
   way to get an answer that matches the screen is to run the app's own code
   over those files: a second reader of Categories/Budgets/Transactions is the
   defect this repo keeps finding under a new name ("two figures derived by
   different rules" — nine occurrences by commit message), and an MCP that
   re-added the rows itself would be the tenth. So this is not a reimplementation
   and holds no arithmetic of its own. It is a mount: the real loader over the
   real files, then the real seams (periodFigures, bookFigures, worth, ledger)
   asked the way the views ask them.

   WHAT IT IS NOT. It is not bundled into main.js (scripts/ is outside the
   esbuild entry's reach, and nothing in src/ requires it), it renders no view,
   and it WRITES NOTHING: the vault is read once, into memory, by the same
   readVault the reconciliation script uses, and the loader runs over that copy.
   A later edit on disk is not seen by an open Book — open another.

   THE CONTRACT
     openBook({ vaultRoot, budgetFolder, today }) -> Promise<Book>
       vaultRoot     absolute path of the vault
       budgetFolder  vault-relative, as budget-app's data.json holds it ('' is
                     a book at the vault root)
       today         'YYYY-MM-DD' — the clock every figure is measured by

     Book
       currency        the household symbol, as ctx.money prints it ('R', '€')
       currencyCode    Settings.md's currency_code, or null — api.js's `code`
       currentPeriod   the period `today` falls in (payday month 'YYYY-MM', or
                       an interval period named for the day it starts)
       periods         string[], ascending: every period holding a budget or a
                       transaction dated inside it. NOT padded with empty
                       periods, and `currentPeriod` is in it only if it has
                       either — a caller that wants "now" asks currentPeriod.
       periodFigures(p)  ctx.periodFigures(p), unaltered
       bookFigures()     ctx.bookFigures(), unaltered (contains a Map)
       netWorth()        worth(implied accounts, debts, assets, currency, owed),
                         the line views/report.js and views/score.js both write
       ledger(start, end)            ctx.ledger: every row dated in the window,
                         stamped by src/ledger.js (splitParent, excluded,
                         foreign, … — tx-role's predicates, not the Split cell)
       ledgerRows(start, end, lens)  the stamped rows `lens` KEEPS. lens is a
                         name ('BUDGET', 'ACCOUNT', …) or an object from LENSES
       tally(rows, lens)             ctx.tally, for a caller that wants the
                         lens's own totals over rows it already holds
       LENSES          the frozen lens table, so a caller names a lens by the
                       app's own definition and never restates its vetoes
       close()         puts back everything this module touched

   THE CLOCK. src/ reads `new Date()` in two dozen places, and the only way to
   move it is to replace the process-global Date (and TZ — see pinClock in
   tests/helpers/figures.cjs for why the day is not pinned by the instant
   alone). That is not something a long-lived server can leave swapped: its own
   timestamps, timeouts and logs read the same Date. So the pin is held for
   exactly the extent of ONE synchronous Book call and dropped in `finally`;
   nothing awaits inside a figure, so no other code can run while it is held.
   The one asynchronous stretch is the load itself, whose awaits are on an
   in-memory vault and resolve as microtasks — no timer or I/O callback can run
   between them. The consequence the caller keeps: do not call a Book method
   from inside another pinned region (two Books are fine, one inside the other
   is not needed and not guarded).

   THE PROCESS. Three things are changed and all three come back on close():
     - the `obsidian` stub: src/ requires 'obsidian' at module scope, so a
       Module._load interceptor stands in for it. Taken off by the LAST open
       Book to close, and only if it was this module that put it on;
     - the require cache: src/ keeps module-level state (i18n's current
       language is set by every load), so each Book is mounted over fresh
       copies of src/ and the host's own copies — if it had any — are put back
       when the last Book closes;
     - Date and process.env.TZ: never held between calls (above), so close()
       has nothing to put back there, and tests/headless-openbook.test.cjs
       asserts that rather than assuming it.
   Opens are SERIALISED (openBook's queue): an open holds the pin across its
   load and rewrites the cache, and two overlapping ones left the process on
   the pinned Date for good. Callers may still Promise.all them; they simply
   run one after the other.
   A closed Book throws on every method: a figure from a Book whose process
   state has been given back would be computed against modules that no longer
   exist as far as the host can tell. */

const fs = require('fs');
const path = require('path');
const Module = require('module');

const { stubObsidian, unstubObsidian, isObsidianStubbed, makeVault, bookSeam } = require('../tests/helpers/harness.cjs');
const { readVault, pinClock } = require('../tests/helpers/figures.cjs');

const SRC = path.join(__dirname, '..', 'src') + path.sep;
const ISO = /^\d{4}-\d{2}-\d{2}$/;

/* ---- process state, shared by every open Book -------------------------- */
const open = new Set();
let host = null;     // { cache: Map(path -> module), hadStub: bool } captured by the FIRST open Book
/* True from the moment THIS module puts the obsidian stub on until it has
   taken it off. It outlives `host` on purpose: when unstubObsidian() is
   refused (a wrapper sits on top of the stub) the stub is still ours, and the
   next open must not read it as the host's own — it would then never try to
   remove it, and the process would keep a stub nobody is answerable for. */
let ownsStub = false;

const srcKeys = () => Object.keys(require.cache).filter(k => k.startsWith(SRC));

function acquire() {
  if (!open.size) {
    host = { cache: new Map(srcKeys().map(k => [k, require.cache[k]])), hadStub: isObsidianStubbed() && !ownsStub };
    if (!isObsidianStubbed()) { stubObsidian(); ownsStub = true; }
  }
  /* Fresh src/ for THIS Book, every time — two Books in one process must not
     share i18n's language or any other module-level state a load sets. */
  for (const k of srcKeys()) delete require.cache[k];
}

function release(book) {
  open.delete(book);
  if (open.size) return;
  for (const k of srcKeys()) delete require.cache[k];
  for (const [k, m] of host.cache) require.cache[k] = m;
  /* State is reset BEFORE anything can throw: the Book is out of `open`, the
     cache is back, `host` is gone. Only `ownsStub` survives a refusal, and
     that is the truth — the stub is still on and still ours. */
  host = null;
  if (ownsStub && unstubObsidian()) ownsStub = false;
  else if (ownsStub) {
    /* Refused when something wrapped Module._load after us (unstubObsidian).
       Said out loud: a close() that claims a clean process it does not have is
       the failure this function exists to prevent. The next open that comes
       and goes retries the removal. */
    throw new Error('openBook.close(): Module._load was wrapped after the obsidian stub went on, so it cannot be removed without removing that wrapper too.');
  }
}

function readBook(vaultRoot, budgetFolder) {
  const folder = String(budgetFolder || '').replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
  const abs = folder ? path.join(vaultRoot, folder) : vaultRoot;
  if (!fs.existsSync(abs) || !fs.statSync(abs).isDirectory()) {
    throw new Error(`openBook: no budget folder at ${abs} (vaultRoot + budgetFolder "${budgetFolder}")`);
  }
  /* Keyed the way Obsidian addresses the file — vault-relative, budget folder
     first — exactly as scripts/reconcile-page.cjs main() keys a real vault. */
  const files = {};
  for (const [k, v] of Object.entries(readVault(abs))) files[folder ? `${folder}/${k}` : k] = v;
  return { files, folder };
}

/* ONE open at a time. An open holds the pin across `await ctx.loadVault()` and
   rewrites the require cache, so a second one started in the same tick would
   capture the first's pinned Date as "the host's" and TZ='UTC' as the host's
   zone, and the unpins — run in the order the loads finish — would leave the
   process on the pinned clock for good (found in review of 1f9f526: two
   Promise.all'd opens ended with Date pinned to 2 September and TZ=UTC, and
   close() did not repair it). Serialised here, a load and its acquire/release
   never overlap another's. A Book that is already open is unaffected: its
   methods are synchronous and pin/unpin LIFO inside the open's own pin, and
   closing one never waits for an open (the `open` set already counts a Book
   that is mid-load, so it cannot be the "last" close and tear the cache down
   under it). The queue survives a failed open: each link swallows the
   previous one's rejection, and the caller still gets its own. */
let queue = Promise.resolve();
function openBook(opts) {
  const run = queue.then(() => openOne(opts));
  queue = run.then(() => {}, () => {});
  return run;
}

async function openOne({ vaultRoot, budgetFolder, today } = {}) {
  if (!vaultRoot || !path.isAbsolute(vaultRoot)) throw new Error('openBook: vaultRoot must be an absolute path');
  if (typeof budgetFolder !== 'string') throw new Error('openBook: budgetFolder must be a string (vault-relative; "" for the vault root)');
  if (!ISO.test(String(today || ''))) throw new Error('openBook: today must be YYYY-MM-DD');

  /* Disk first, synchronously, before anything is pinned or stubbed: a bad
     path fails having touched nothing. */
  const { files, folder } = readBook(vaultRoot, budgetFolder);

  const book = {};
  acquire();
  open.add(book);
  let ctx;
  try {
    /* Required only now, over the fresh cache, so every module below is this
       Book's own. */
    const { buildCtx } = require('../src/api');
    const dates = require('../src/dates');
    const worthMod = require('../src/worth');
    const { keeps } = require('../src/ledger');

    const plugin = bookSeam({ settings: { budgetFolder: folder }, app: { vault: makeVault(files) }, _lastWrite: 0 });
    ctx = buildCtx(plugin);

    const unpin = pinClock(today);
    try {
      const committed = await ctx.loadVault();
      if (committed === false) throw new Error('openBook: loadVault did not commit — the open book changed under it');
    } finally { unpin(); }

    const S = ctx.S;
    let closed = false;

    /* One synchronous call, clock pinned for exactly its extent, inside a
       render pass so the figures that read bookFigures()/ledger() several times
       share one reading (src/render-pass.js — the same scope a view paints in).
       The pass is dropped in its own `finally`; nothing is kept between calls. */
    const call = fn => {
      if (closed) throw new Error('openBook: this Book is closed');
      const off = pinClock(today);
      try { return ctx.figuresPass(fn); } finally { off(); }
    };

    const lensOf = lens => {
      const L = typeof lens === 'string' ? ctx.LENSES[lens] : lens;
      if (!L || !L.drop) throw new Error(`openBook: unknown lens ${JSON.stringify(lens)} — known: ${Object.keys(ctx.LENSES).join(', ')}`);
      return L;
    };

    const periodList = () => {
      /* A period holds data when a budget is filed under its name or a
         transaction is dated inside it. The date -> period step is the app's
         own (currentPeriod takes any date), never a second spelling of the
         payday/interval rule; a row whose date is not a real calendar day is
         skipped, because currentPeriod would quietly answer "today" for it. */
      const found = new Set(Object.keys(S.budgets).filter(ctx.periodKeyValid));
      for (const f of Object.values(S.txFiles)) {
        for (const r of f.rows) if (dates.isRealIsoDate(r.date)) found.add(ctx.currentPeriod(r.date));
      }
      return [...found].sort();
    };

    Object.assign(book, {
      currency: S.settings.currency,
      currencyCode: S.settings.currency_code || null,
      /* Plain values, read once: a Book is the vault as it was when opened, so
         neither can move under the caller. */
      currentPeriod: call(() => ctx.currentPeriod(today)),
      periods: call(periodList),
      periodFigures: p => call(() => ctx.periodFigures(p)),
      bookFigures: () => call(() => ctx.bookFigures()),
      netWorth: () => call(() => {
        /* views/report.js and views/score.js, verbatim: the IMPLIED balances
           (the page prints those, discussion #124), the three ledgers worth()
           reads, the household symbol. */
        const b = ctx.bookFigures().balances;
        return worthMod.worth(b.implied.accounts, S.debts, S.assets, S.settings.currency, S.owed);
      }),
      ledger: (start, end) => call(() => ctx.ledger(start, end)),
      ledgerRows: (start, end, lens) => call(() => {
        const L = lensOf(lens);
        return ctx.ledger(start, end).filter(s => keeps(L, s));
      }),
      tally: (rows, lens) => call(() => ctx.tally(rows, lensOf(lens))),
      LENSES: ctx.LENSES,
      close() {
        if (closed) return;
        closed = true;
        release(book);
      },
    });
    return book;
  } catch (e) {
    /* The open's own failure is what the caller needs; a refused stub removal
       on the way out must not replace it (it is retried by the next open). */
    try { release(book); } catch (_) { /* original error wins */ }
    throw e;
  }
}

module.exports = { openBook };
