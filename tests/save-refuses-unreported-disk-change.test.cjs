'use strict';
/* A Save checks the text Obsidian hands it, not only what the watcher reported
   (2026-12 audit, "Save overwrite").

   save-refuses-stale-files.test.cjs covers a change the vault has ANNOUNCED.
   This suite covers the gap before the announcement: a sync client has put new
   bytes on disk and Obsidian has not noticed yet. io.writeFile called
   `vault.process(f, () => content)`, which is handed the disk's current text
   and ignored it, so the Save replaced the other device's row and said "Saved".

   The vault here behaves like Obsidian 1.15.1, read from its own bundle:
   `cachedRead` answers from a cache that only a noticed change (or the app's
   own write) refreshes, `read` goes to disk and drops a leading byte order
   mark, and `process` hands the callback the raw text on disk.

     node tests/save-refuses-unreported-disk-change.test.cjs */

const assert = require('assert');
const { stubObsidian, makeCtx, loadInto } = require('./helpers/harness.cjs');
stubObsidian();

let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const eq = (a, b, m) => { assert.deepStrictEqual(a, b, m); checks++; };
const attempt = async fn => { try { await fn(); return null; } catch (e) { return e; } };

const TX = 'Transactions/Cheque/2026-09.md';
const FULL = `Budget/${TX}`;
const TXT = '---\naccount: "Cheque"\nmonth: 2026-09\n---\n\n'
  + '| Date | Description | Category | Amount | Excluded | Note | Split |\n'
  + '|---|---|---|---:|---|---|---|\n'
  + '| 2026-09-01 | Coffee | Food | -35.00 |  |  |  |\n';
const PHONE = '| 2026-09-02 | typed on the phone | Food | -120.00 |  |  |  |\n';

/* The harness's vault with Obsidian's read cache put in front of it. */
async function rig(extra = {}) {
  const ctx = makeCtx({
    'Budget/Settings.md': '---\nmonth_start_day: 1\n---\n',
    'Budget/Accounts/Cheque.md': '---\nkind: account\nbalance: 100\n---\n',
    'Budget/Categories/Food.md': '---\ntype: expense\n---\n',
    'Budget/Notes/Plan.md': '---\ntitle: Plan\n---\n\nfirst\n',
    [FULL]: TXT, ...extra,
  });
  const v = ctx.vault, disk = v._store, cache = new Map();
  const noBom = s => (typeof s === 'string' && s.charCodeAt(0) === 0xFEFF ? s.slice(1) : s);
  v.read = async f => { const t = noBom(disk.get(f.path)); cache.set(f.path, t); return t; };
  v.cachedRead = async f => (cache.has(f.path) ? cache.get(f.path) : v.read(f));
  v.process = async (f, fn) => {
    const next = fn(disk.get(f.path));
    await v.modify(f, next);
    cache.set(f.path, next);
    return next;
  };
  await loadInto(ctx);
  return { ctx, disk, text: rel => disk.get(`Budget/${rel}`),
    /* A sync client writes; nobody has told Obsidian. */
    sync: (rel, fn) => disk.set(`Budget/${rel}`, fn(disk.get(`Budget/${rel}`))) };
}

(async () => {
  /* ---- 1. the finding ---- */
  {
    const r = await rig();
    const told = [];
    r.ctx.onStaleWrite(e => told.push(e));
    r.sync(TX, t => t + PHONE);
    const err = await attempt(() => r.ctx.writeFile(TX, TXT.replace('Coffee', 'Coffee and cake')));
    ok(r.text(TX).includes('typed on the phone'), 'a row on disk that nobody has reported survives the Save');
    ok(!r.text(TX).includes('and cake'), '…and the refused text never landed');
    ok(err, '…and the Save says it did not happen');
    eq(err.code, 'STALE', '…with the refusal every caller already knows how to show');
    eq(err.rel, TX, '…naming the file');
    eq(told.length, 1, '…and the controller is told once, so it reloads');

    /* The reload has to read the DISK: the cache still holds the old text, and
       a page rebuilt from it would refuse the same Save for ever. */
    await r.ctx.loadVault();
    r.ctx.staleClear(r.ctx.loadedBook().staleMark);            // as controller.js reloadFromDisk does
    eq(r.ctx.S.txFiles['Cheque/2026-09'].rows.length, 2, 'the reload after a refusal shows the row from disk');
    eq(await attempt(() => r.ctx.writeFile(TX, r.text(TX).replace('Coffee', 'Tea'))), null, '…and the next Save lands');
    ok(r.text(TX).includes('Tea') && r.text(TX).includes('typed on the phone'), '…with both changes');
    r.sync(TX, t => t.replace('Tea', 'Tea on the phone'));
    eq((await attempt(() => r.ctx.writeFile(TX, TXT)) || {}).code, 'STALE', '…and the file is still watched afterwards');
  }

  /* ---- 2. what must still save ---- */
  {
    const r = await rig();
    const two = TXT.replace('Coffee', 'Two'), three = TXT.replace('Coffee', 'Three');
    await r.ctx.writeFile(TX, two);
    await r.ctx.writeFile(TX, three);
    eq(r.text(TX), three, 'a second Save compares with what the first one wrote');
    await Promise.all([r.ctx.writeFile(TX, two), r.ctx.writeFile(TX, TXT)]);
    eq(r.text(TX), TXT, 'and so do two writes queued together');
    r.sync(TX, () => three);
    eq(await attempt(() => r.ctx.writeFile(TX, three)), null, 'a disk that already holds the very text being saved is no conflict');
  }
  {
    const r = await rig({ [FULL]: '\uFEFF' + TXT });
    eq(await attempt(() => r.ctx.writeFile(TX, TXT.replace('Coffee', 'Tea'))), null,
      'a byte order mark that read() drops and process() keeps is not somebody else\'s edit');
  }
  {
    const r = await rig();
    r.sync('Settings.md', t => t + '\nnote\n');
    eq(await attempt(() => r.ctx.writeFile('Settings.md', '---\nmonth_start_day: 2\n---\n')), null,
      'Settings.md stays exempt: its updater patches the text on disk');
  }

  /* ---- 3. a write that fails leaves the comparison where it was ---- */
  {
    const r = await rig();
    const real = r.ctx.vault.modify;
    r.ctx.vault.modify = async () => { throw new Error('disk full'); };
    ok(await attempt(() => r.ctx.writeFile(TX, TXT.replace('Coffee', 'Lost'))), 'the failure reaches the caller');
    r.ctx.vault.modify = real;
    eq(await attempt(() => r.ctx.writeFile(TX, TXT.replace('Coffee', 'Kept'))), null, 'and trying again is not refused');
  }

  /* ---- 4. only what the page HOLDS counts as read ---- */
  {
    /* A load that is thrown away (another book opened under it) read the new
       bytes; the page still holds the old rows and must not write them. */
    const r = await rig();
    r.sync(TX, t => t + PHONE);
    const R = r.ctx.readersAt('Budget');
    await R.readText(r.ctx.vault.getFileByPath(FULL));
    const err = await attempt(() => r.ctx.writeFile(TX, TXT.replace('Coffee', 'Old page')));
    eq(err && err.code, 'STALE', 'a load that never became the page does not vouch for the file');
  }
  {
    /* A writer that reads first holds the current text, as before. */
    const r = await rig();
    r.sync('Notes/Plan.md', t => t + 'second\n');
    await r.ctx.vault.read(r.ctx.vault.getFileByPath('Budget/Notes/Plan.md'));
    const now = await r.ctx.readFile('Notes/Plan.md');
    eq(await attempt(() => r.ctx.writeFile('Notes/Plan.md', now + 'third\n')), null, 'read, then write: allowed');
    await r.ctx.loadNotes();
    r.sync('Notes/Plan.md', t => t + 'fourth\n');
    eq((await attempt(() => r.ctx.writeFile('Notes/Plan.md', 'x')) || {}).code, 'STALE', 'and a re-read list of notes is held to the same rule');
  }

  console.log(`PASS save-refuses-unreported-disk-change (${checks} checks)`);
})().catch(e => { console.error(e); process.exit(1); });
