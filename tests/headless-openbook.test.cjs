'use strict';
/* scripts/headless.cjs openBook() — budget-vault's own figures, outside Obsidian.

   The Pienaar MCP reads a household's vault with this plugin's code instead of
   a reader of its own (pienaar-mcp issue #2). That only means something if the
   figures openBook hands back are the figures the app prints, so the subject
   here is not "does it return an object" but "does it agree with the one
   instrument in this repo that judges figures": the reconciliation's
   INDEPENDENT ORACLE (scripts/reconcile-page.cjs — a loop over the raw rows
   spelled without ledger.js, and a naive sum of balances, assets, owed and
   debts spelled without worth()). Two committed households, because
   tests/figures/household.cjs is month_start_day 1 and household2.cjs is 23
   with TODAY on 30 November, where the period is next month's December — the
   shape that makes "which period is now" a real question.

   Five things are pinned, each for a reason the header of headless.cjs gives:

     1. Figures. periodFigures / ledger / bookFigures / netWorth against the
        oracle, for EVERY period openBook lists, not only the current one.
     2. Periods. Every transaction in the vault falls in exactly one listed
        period, and nothing is listed that holds neither a budget nor a row.
     3. The clock. Figures are as of the injected `today`, and the process's
        Date and TZ are the host's own again after close() AND between calls —
        an MCP that left Date pinned would stamp every log line 2 September.
     4. The process. Module._load, the require cache and the obsidian stub come
        back as they were found (and are LEFT alone when the host had them
        first), a failed open touches nothing, and two Books in one process give
        the same figures as one.
     5. It is a library, not part of the plugin: nothing in src/ requires it
        and the shipped bundle does not mention it.

   The vault is written to a temp directory and read BACK from disk, because the
   disk read (readVault, the budget-folder prefix) is part of what is shipped.

     node tests/headless-openbook.test.cjs
*/
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const Module = require('module');

let checks = 0;
const eq = (a, b, m) => { assert.deepStrictEqual(a, b, m); checks++; };
const ok = (c, m) => { assert.ok(c, m); checks++; };
const near = (a, b, m) => { assert.ok(Math.abs(Number(a) - Number(b)) < 0.006, `${m}: ${a} vs ${b}`); checks++; };

const ROOT = path.join(__dirname, '..');
const SRC = path.join(ROOT, 'src') + path.sep;
const srcCache = () => new Map(Object.keys(require.cache).filter(k => k.startsWith(SRC)).map(k => [k, require.cache[k]]));

/* The vault as a folder tree: SEED is { 'Budget/Settings.md': text, … } with
   `<folder>/.folder` markers for folders the loader must find empty. */
function writeVault(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'headless-openbook-'));
  for (const [k, v] of Object.entries(files)) {
    const abs = path.join(dir, k);
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    if (!k.endsWith('/.folder')) fs.writeFileSync(abs, v);
  }
  return dir;
}

/* bookFigures() holds a Map keyed by account OBJECT, which can never be equal
   across two loads, so a cross-Book comparison reads it by account name. */
const plainBook = bf => ({
  ...bf,
  reconciled: Object.fromEntries([...bf.reconciled.entries()].map(([a, r]) => [a.name, r])),
  unplacedBy: Object.fromEntries([...bf.unplacedBy.entries()].map(([a, v]) => [a.name || a, v])),
  confirmDayBy: Object.fromEntries([...bf.confirmDayBy.entries()].map(([a, v]) => [a.name || a, v])),
});

const FIXTURES = [
  ['household', require('./figures/household.cjs')],
  ['household2', require('./figures/household2.cjs')],
];

(async () => {
  const tmp = [];
  try {
    /* ---- 4a. the process, BEFORE anything else has stubbed obsidian ------- */
    /* Nothing above this line has called stubObsidian(), so the host has no
       `obsidian` of its own here: that is the only moment "taken off again"
       can be observed, and it must be observed first because requiring the
       reconciliation script below puts the stub on for good. */
    const H0 = FIXTURES[0][1];
    const dir0 = writeVault(H0.SEED); tmp.push(dir0);
    const { openBook } = require('../scripts/headless.cjs');
    const harness = require('./helpers/harness.cjs');
    const RealDate = Date;
    /* The host has a src/ module of its own in the require cache, so "put back"
       is observable as IDENTITY — without one, restoring nothing and restoring
       everything look the same. */
    const hostDates = require('../src/dates');

    for (const tz of ['Africa/Johannesburg', undefined]) {
      if (tz === undefined) delete process.env.TZ; else process.env.TZ = tz;
      const loadBefore = Module._load, cacheBefore = srcCache();
      ok(!harness.isObsidianStubbed(), 'the host has no obsidian stub to begin with');

      const b = await openBook({ vaultRoot: dir0, budgetFolder: H0.B, today: H0.TODAY });
      ok(harness.isObsidianStubbed(), 'while a Book is open the stub stands in for obsidian');
      b.periodFigures(b.currentPeriod);
      /* BETWEEN calls the clock is the host's: pinning for the Book's whole
         life would put every timestamp the host writes on 2 September. */
      ok(Date === RealDate, 'global Date is the host\'s own between calls, with the Book open');
      eq(process.env.TZ, tz, 'process.env.TZ is the host\'s own between calls, with the Book open');
      b.close();

      ok(Date === RealDate, 'close() leaves global Date as it found it');
      eq(process.env.TZ, tz, 'close() leaves process.env.TZ as it found it (' + (tz || 'unset') + ')');
      ok('TZ' in process.env === (tz !== undefined), 'and does not leave an empty TZ behind where there was none');
      ok(Module._load === loadBefore, 'close() puts Module._load back — the obsidian stub is gone');
      ok(!harness.isObsidianStubbed(), 'and the harness agrees the stub is off');
      const cacheAfter = srcCache();
      eq([...cacheAfter.keys()].sort(), [...cacheBefore.keys()].sort(), 'close() leaves the same src/ modules in the require cache');
      ok([...cacheBefore].every(([k, m]) => cacheAfter.get(k) === m), 'and they are the host\'s own copies, not the Book\'s');
      ok(require('../src/dates') === hostDates, 'the host\'s own src/dates is the one the cache serves again');
      b.close();   // idempotent
      assert.throws(() => b.periodFigures(b.currentPeriod), /closed/, 'a closed Book refuses to answer');
      checks++;
    }
    delete process.env.TZ;

    /* ---- concurrent opens (review of 1f9f526) --------------------------- */
    /* Two opens started in the same tick used to hold the pin across their
       loads at once: the second captured the first's pinned Date as "the
       host's" and TZ='UTC' as the host's zone, and the process finished on the
       pinned clock with close() unable to repair it. Both TZ cases, and both
       close orders, because the unpins used to run in load order. */
    for (const [tz, order] of [['Africa/Johannesburg', 'ab'], [undefined, 'ba']]) {
      if (tz === undefined) delete process.env.TZ; else process.env.TZ = tz;
      const loadBefore = Module._load, cacheBefore = srcCache();
      const [a, c] = await Promise.all([
        openBook({ vaultRoot: dir0, budgetFolder: H0.B, today: H0.TODAY }),
        openBook({ vaultRoot: dir0, budgetFolder: H0.B, today: H0.TODAY }),
      ]);
      const tag = `concurrent opens, TZ ${tz || 'unset'}`;
      ok(Date === RealDate, `${tag}: Date is the host's own once both have opened`);
      eq(process.env.TZ, tz, `${tag}: TZ is the host's own once both have opened`);
      ok('TZ' in process.env === (tz !== undefined), `${tag}: and no TZ was invented`);
      eq(a.currentPeriod, H0.PERIOD, `${tag}: the first Book is as of its own today`);
      eq(a.periodFigures(a.currentPeriod).summary.asOf, H0.TODAY, `${tag}: and its figures are measured from it`);
      eq(a.periodFigures(a.currentPeriod), c.periodFigures(c.currentPeriod), `${tag}: both Books give identical periodFigures`);
      eq(plainBook(a.bookFigures()), plainBook(c.bookFigures()), `${tag}: identical bookFigures`);
      eq(a.netWorth(), c.netWorth(), `${tag}: identical netWorth`);
      for (const which of order) (which === 'a' ? a : c).close();
      ok(Date === RealDate, `${tag}: Date is the host's own after both close`);
      eq(process.env.TZ, tz, `${tag}: TZ is the host's own after both close`);
      ok('TZ' in process.env === (tz !== undefined), `${tag}: no TZ left behind where there was none`);
      ok(Module._load === loadBefore && !harness.isObsidianStubbed(), `${tag}: the stub is gone`);
      const after = srcCache();
      eq([...after.keys()].sort(), [...cacheBefore.keys()].sort(), `${tag}: the require cache holds the same modules`);
      ok([...cacheBefore].every(([k, m]) => after.get(k) === m), `${tag}: and they are the host's own`);
    }
    delete process.env.TZ;

    /* A refused open in the middle of a queue does not poison it or the process. */
    {
      const loadBefore = Module._load;
      const [good, bad, good2] = await Promise.allSettled([
        openBook({ vaultRoot: dir0, budgetFolder: H0.B, today: H0.TODAY }),
        openBook({ vaultRoot: dir0, budgetFolder: 'No such folder', today: H0.TODAY }),
        openBook({ vaultRoot: dir0, budgetFolder: H0.B, today: H0.TODAY }),
      ]);
      eq([good.status, bad.status, good2.status], ['fulfilled', 'rejected', 'fulfilled'], 'a failed open in a queue rejects only itself');
      ok(Date === RealDate, 'and leaves Date alone');
      good.value.close();
      ok(harness.isObsidianStubbed(), 'the stub stays while a queued Book is still open');
      good2.value.close();
      ok(Module._load === loadBefore && !harness.isObsidianStubbed(), 'and goes when the last one closes');
    }

    /* ---- a refused stub removal resets the state (review of 1f9f526) ----- */
    /* Something wraps Module._load on top of the stub — a coverage hook, say —
       so close() cannot remove the stub without removing that wrapper. It says
       so, but it must have reset FIRST: the Book is out of the open set, the
       cache is back, and the stub it could not remove is still recorded as
       ours, so the next open/close retries instead of taking it for the host's. */
    {
      const loadBefore = Module._load, cacheBefore = srcCache();
      const b = await openBook({ vaultRoot: dir0, budgetFolder: H0.B, today: H0.TODAY });
      const ours = Module._load;
      const wrapper = function (...a) { return ours.apply(this, a); };
      Module._load = wrapper;
      assert.throws(() => b.close(), /wrapped/); checks++;
      eq([...srcCache().keys()].sort(), [...cacheBefore.keys()].sort(), 'a refused close has already put the require cache back');
      assert.throws(() => b.periodFigures(b.currentPeriod), /closed/, 'and the Book is closed regardless'); checks++;
      b.close();   // a second close neither throws nor re-releases
      ok(harness.isObsidianStubbed() && Module._load === wrapper, 'the stub (and the wrapper over it) are still there, as reported');

      Module._load = ours;   // the wrapper is gone: the stub can now come off
      const again = await openBook({ vaultRoot: dir0, budgetFolder: H0.B, today: H0.TODAY });
      eq(again.periodFigures(again.currentPeriod).summary.asOf, H0.TODAY, 'the next open works over the leftover stub');
      again.close();
      ok(Module._load === loadBefore && !harness.isObsidianStubbed(),
        'and its close removes the leftover stub — it was not mistaken for the host\'s own');
      eq([...srcCache().keys()].sort(), [...cacheBefore.keys()].sort(), 'with the cache as the host had it');
    }

    /* A failed open takes nothing with it. */
    {
      const loadBefore = Module._load, cacheBefore = srcCache();
      await assert.rejects(() => openBook({ vaultRoot: dir0, budgetFolder: 'No such folder', today: H0.TODAY }), /no budget folder/);
      await assert.rejects(() => openBook({ vaultRoot: dir0, budgetFolder: H0.B, today: 'yesterday' }), /YYYY-MM-DD/);
      await assert.rejects(() => openBook({ vaultRoot: 'relative/path', budgetFolder: H0.B, today: H0.TODAY }), /absolute/);
      checks += 3;
      ok(Module._load === loadBefore && !harness.isObsidianStubbed(), 'a refused open leaves Module._load alone');
      eq([...srcCache().keys()].sort(), [...cacheBefore.keys()].sort(), 'and the require cache');
    }

    /* Two Books at once: the stub stays until the LAST one closes, whichever
       order they close in, and each answers while the other is open. */
    {
      const loadBefore = Module._load;
      const a = await openBook({ vaultRoot: dir0, budgetFolder: H0.B, today: H0.TODAY });
      const c = await openBook({ vaultRoot: dir0, budgetFolder: H0.B, today: H0.TODAY });
      a.close();
      ok(harness.isObsidianStubbed(), 'closing one of two Books keeps the stub for the other');
      eq(plainBook(c.bookFigures()).drift, plainBook(c.bookFigures()).drift, 'the surviving Book still answers');
      c.close();
      ok(Module._load === loadBefore && !harness.isObsidianStubbed(), 'the last close removes it');
    }

    /* A period holds data when a budget is filed under it, with no row in it:
       the future month Budgets/2026-11.md plans for, and nothing for the gap
       between (2026-10 has neither, so it is not invented). */
    {
      const dir = writeVault({ ...H0.SEED, [`${H0.B}/Budgets/2026-11.md`]: H0.SEED[`${H0.B}/Budgets/2026-09.md`] }); tmp.push(dir);
      const b = await openBook({ vaultRoot: dir, budgetFolder: H0.B, today: H0.TODAY });
      eq(b.periods, ['2026-08', '2026-09', '2026-11'], 'a budget with no transactions is a period; a month with neither is not');
      b.close();
    }

    /* ---- 5. a library, not part of the plugin ------------------------------ */
    const offenders = [];
    (function walk(d) {
      for (const e of fs.readdirSync(d, { withFileTypes: true })) {
        const p = path.join(d, e.name);
        if (e.isDirectory()) walk(p);
        else if (e.name.endsWith('.js') && /require\([^)]*headless|\bopenBook\b/.test(fs.readFileSync(p, 'utf8'))) offenders.push(path.relative(ROOT, p));
      }
    })(path.join(ROOT, 'src'));
    eq(offenders, [], 'nothing in src/ requires scripts/headless.cjs or defines openBook — it can never reach the esbuild entry (api.js names it in a comment, which is the point)');
    const bundle = path.join(ROOT, 'main.js');
    if (fs.existsSync(bundle)) {
      ok(!/require\([^)]*headless|\bopenBook\b/.test(fs.readFileSync(bundle, 'utf8')), 'the shipped bundle neither requires it nor defines openBook');
    }

    /* ---- the oracle ------------------------------------------------------- */
    /* Required only now: reconcile-page.cjs stubs obsidian for the life of the
       process, which is the host-already-has-it case — and Book.close() must
       leave THAT alone. */
    const { reconcile } = require('../scripts/reconcile-page.cjs');
    ok(harness.isObsidianStubbed(), 'the reconciliation script has stubbed obsidian (the host-has-it case)');

    for (const [name, H] of FIXTURES) {
      const dir = writeVault(H.SEED); tmp.push(dir);
      const loadBefore = Module._load;
      const book = await openBook({ vaultRoot: dir, budgetFolder: H.B, today: H.TODAY });
      const label = m => `${name}: ${m}`;

      eq(book.currentPeriod, H.PERIOD, label('currentPeriod is the period the fixture declares for its own TODAY'));
      eq(book.currency, 'R', label('currency is the household symbol'));
      eq(typeof book.currencyCode, 'object', label('currencyCode is null when Settings.md names none'));

      /* ---- 2. periods ---- */
      const periods = book.periods;
      eq([...periods].sort(), periods, label('periods ascend'));
      eq(new Set(periods).size, periods.length, label('and none repeats'));
      ok(periods.includes(H.PERIOD), label('the current period holds data and is listed'));
      const everyRow = book.ledger('0001-01-01', '9999-12-31');
      ok(everyRow.length > 0, label('the vault holds transactions'));
      const ranges = periods.map(p => ({ p, ...book.periodFigures(p).range }));
      for (const r of everyRow) {
        const homes = ranges.filter(x => r.date >= x.start && r.date <= x.end).map(x => x.p);
        eq(homes.length, 1, label(`${r.date} ${r.row.desc} falls in exactly one listed period (${homes.join(',')})`));
      }
      for (const { p, start, end } of ranges) {
        const rows = everyRow.filter(r => r.date >= start && r.date <= end).length;
        ok(rows > 0 || book.periodFigures(p).budget.spend + book.periodFigures(p).budget.setAside + book.periodFigures(p).budget.income > 0,
          label(`${p} is listed because it holds a row or a budget`));
      }

      /* ---- 1. figures, against the oracle, every period ---- */
      let G0 = null;
      for (const p of periods) {
        const { G, pages, checks: result } = await reconcile({ files: { ...H.SEED }, budgetFolder: H.B, today: H.TODAY, period: p });
        if (p === H.PERIOD) G0 = G;
        const L = m => label(`${p}: ${m}`);
        eq(pages.filter(x => x.error).length, 0, L('the reconciliation rendered clean, so its oracle is trustworthy'));
        eq(result.filter(c => c.status === 'fail').length, 0, L('and agrees with the app on every page'));

        const F = book.periodFigures(p);
        eq(F.period, p, L('periodFigures answers for the period asked'));
        eq(F.range, { start: G.meta.start, end: G.meta.end }, L('range'));
        eq(F.summary.asOf, G.meta.asOf, L('asOf is measured from the injected today, not the wall clock'));

        /* The oracle's own loop over raw rows, window start..asOf — what
           periodSummary reads. */
        const o = G.oracle.soFar.budget;
        near(F.summary.income, o.income, L('income = oracle income'));
        near(F.summary.spend, o.spend, L('spend = oracle spend'));
        near(F.summary.net, o.net, L('net = oracle net'));
        near(F.summary.setAside, o.setAside, L('set aside = oracle set aside'));
        near(F.summary.refunds, o.refunds, L('refunds = oracle refunds'));
        eq(F.summary.count, o.count, L('row count = oracle row count'));

        /* The whole period, through the lens helpers a caller gets. */
        const ow = G.oracle.whole.budget, all = G.oracle.whole.all;
        const whole = book.ledger(F.range.start, F.range.end);
        const kept = book.ledgerRows(F.range.start, F.range.end, 'BUDGET');
        /* The oracle counts a row before it skips a transfer's money, so its
           `count` is the rows BUDGET's first four vetoes let through; the lens
           drops the transfers on top. Both readings are held to it. */
        const passed = whole.filter(s => !s.excluded && !s.nonBudget && !s.foreign && !s.earmarkedOut);
        eq(passed.length, ow.count, L('the rows the stamps let past the oracle\'s four vetoes are the rows it counts'));
        eq(kept.length, passed.filter(s => !s.transfer).length, L('ledgerRows(BUDGET) keeps those, less the transfers'));
        const t = book.tally(whole, 'BUDGET');
        near(t.income, ow.income, L('tally(BUDGET).income = oracle'));
        near(t.spend, ow.spend, L('tally(BUDGET).spend = oracle'));
        near(t.net, ow.net, L('tally(BUDGET).net = oracle'));
        eq(whole.length, all.rows, L('ledger() returns every row in the window — the oracle counts the same'));
        eq(whole.filter(s => s.splitParent).length, all.splitParents, L('splitParent stamps = the oracle\'s count of parent-role rows'));
        eq(whole.filter(s => s.splitPart).length, all.splitParts, L('splitPart stamps = the oracle\'s count of part-role rows'));
        const acct = book.ledgerRows(F.range.start, F.range.end, book.LENSES.ACCOUNT);
        near(acct.reduce((s, r) => s + r.amount, 0), all.sumNoParents, L('the ACCOUNT lens (an object, not a name) sums what the oracle sums with parents struck out'));
        assert.throws(() => book.ledgerRows(F.range.start, F.range.end, 'NOPE'), /unknown lens/); checks++;
      }

      /* ---- 1. the book: balances, drift, staleness, net worth ---- */
      const G = G0;
      const bf = book.bookFigures();
      const impliedByName = new Map(bf.balances.implied.accounts.map(a => [a.name, a.balance]));
      for (const a of G.accounts.filter(x => !x.foreign && x.statedRaw == null)) {
        near(impliedByName.get(a.name), a.implied, label(`implied balance of ${a.name}`));
      }
      near(bf.drift.drift, G.worth.driftSum, label('bookFigures().drift = Σ per-account drift (the oracle sums rec.delta itself)'));
      eq(bf.stale.stale, G.book.stale.stale, label('stale count'));
      eq(bf.stale.total, G.book.stale.total, label('stale total'));
      eq(bf.reconciled.size, G.census.accounts, label('every account is reconciled once'));

      const w = book.netWorth(), n = G.worth.naive;
      near(w.net, n.net, label('netWorth().net = the oracle\'s naive sum of implied balances + assets + owed − overdrafts − debts'));
      near(w.ownedAssets, n.assets, label('netWorth().ownedAssets = Σ asset values'));
      near(w.ownedOwed, n.owed, label('netWorth().ownedOwed = Σ outstanding owed'));
      near(w.liabilities, Math.abs(n.impliedNegative) + n.debts, label('netWorth().liabilities = overdrafts + active debts'));
      near(w.net, G.worth.implied.net, label('and the figure the Dashboard tile prints'));

      /* ---- 4b. the host already had the stub: close() leaves it ---- */
      /* ---- 4c. a second Book in the same process gives identical figures ---- */
      const second = await openBook({ vaultRoot: dir, budgetFolder: H.B, today: H.TODAY });
      eq(second.periods, book.periods, label('a second openBook lists the same periods'));
      eq(second.currentPeriod, book.currentPeriod, label('and the same current period'));
      for (const p of periods) eq(second.periodFigures(p), book.periodFigures(p), label(`and identical periodFigures(${p})`));
      eq(plainBook(second.bookFigures()), plainBook(book.bookFigures()), label('and identical bookFigures()'));
      eq(second.netWorth(), book.netWorth(), label('and identical netWorth()'));
      eq(second.ledger('0001-01-01', '9999-12-31').map(s => [s.date, s.label, s.amount, s.cat, s.splitParent, s.splitPart]),
        book.ledger('0001-01-01', '9999-12-31').map(s => [s.date, s.label, s.amount, s.cat, s.splitParent, s.splitPart]),
        label('and an identical ledger'));
      second.close(); book.close();
      ok(Module._load === loadBefore && harness.isObsidianStubbed(), label('the host had the stub first, so close() leaves it where it was'));
      ok(Date === RealDate, label('Date is the host\'s own after every close'));
    }

    console.log(`PASS — openBook agrees with the reconciliation oracle over ${FIXTURES.length} households, and leaves the process as it found it (${checks} assertions).`);
  } finally {
    for (const d of tmp) fs.rmSync(d, { recursive: true, force: true });
  }
})().catch(e => { console.error(e); process.exit(1); });
