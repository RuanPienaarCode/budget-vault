'use strict';
/* "Nothing is read from the vault until you tap": the privacy setting's own
   words, kept while files change underneath.

   A cold start behind the privacy screen read nothing. Then one synced month
   file ran the watcher's reload, and the whole budget was loaded and drawn
   behind the cover (1.67.0 audit, O3).

   Driven through the real plugin, controller, loader and watcher over the
   committed synthetic household (tests/helpers/mounted-app.cjs), counting
   every read the vault is asked for.

   What this suite pins:
     1. never unlocked: a changed file causes no read at all, not even of
        itself, and leaves nothing on the page.
     2. never unlocked: neither does a settings change's reload.
     3. the unlock that follows reads the CHANGED file: skipping the reload
        lost nothing.
     4. loaded, then locked: the reload waits, and runs after the unlock.
     5. and it still gives way to a dialog the unlock has just put back: the
        budget is not reloaded under a form somebody is filling in.
     6. a change already waiting out its debounce when the lock comes up waits
        as well.
     7. NEGATIVE CONTROL: unlocked, the same change reloads as it always has.
     8. a lock that comes up while the FIRST read is still running: a file
        changed after that read passed it is still noticed, so a Save over it
        is refused rather than writing over the other device's edit.

     node tests/privacy-lock-vault-reads.test.cjs
*/
const assert = require('assert');
const M = require('./helpers/mounted-app.cjs');
M.stubMounted();
/* Section 8 asks the mounted view's own io, which the controller keeps to
   itself: the real registerIo, with the ctx it was handed remembered. */
const ioPath = require.resolve('../src/io');
const realIo = require(ioPath);
let lastCtx = null;
require.cache[ioPath].exports = Object.assign(ctx => { lastCtx = ctx; return realIo(ctx); }, realIo);
const { SEED, B } = require('./figures/household.cjs');
const { confirmModal } = require('../src/modal');

let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const eq = (a, b, m) => { assert.deepStrictEqual(a, b, m); checks++; };

/* An account's balance is the change: one file, one figure, printed on the
   Accounts page. */
const ACCT = Object.keys(SEED).find(p => p.startsWith(`${B}/Accounts/`) && /^balance: /m.test(SEED[p]));
const withBalance = n => SEED[ACCT].replace(/^balance: .*$/m, `balance: ${n}`);
const shows = (v, digits) => v.view.contentEl.textContent.replace(/[^\d]/g, '').includes(digits);
const DEBOUNCE = 1100;     // the watcher waits 800 ms

(async () => {
  ok(ACCT, 'sanity: the household has an account with a balance');

  /* ---- 1, 2, 3 ---- */
  {
    const a = await M.loadApp(SEED, { budgetFolder: B });
    const v = await a.openView();
    eq(a.reads(), 0, 'a cold start behind the privacy screen reads nothing');
    await a.change(ACCT, withBalance(7654321));
    await M.settle(DEBOUNCE);
    eq(a.reads(), 0, 'a file changed while never unlocked: still not one read');
    ok(!shows(v, '7654321'), 'and no figure is on the page behind the cover');
    await a.plugin.reloadViews();
    eq(a.reads(), 0, 'nor does a settings change read it early');

    v.$('#gateEnter').click();
    await M.settle(100);
    ok(a.reads() > 0, 'the tap reads the budget');
    v.ctl.parkView('accounts');
    ok(shows(v, '7654321'), 'with the change in it');
    const after = a.reads();
    await M.settle(DEBOUNCE);
    eq(a.reads(), after, 'once: the first read already had the change, so nothing is owed');
    await v.close();
  }

  /* ---- 4, 5 ---- */
  {
    const a = await M.loadApp(SEED, { budgetFolder: B });
    const v = await a.openView();
    v.$('#gateEnter').click();
    await M.settle(100);
    v.ctl.parkView('accounts');
    M.toBackground();
    const at = a.reads();
    await a.change(ACCT, withBalance(7654322));
    await M.settle(DEBOUNCE);
    ok(a.reads() - at <= 1, `loaded, then locked: the budget is not reloaded behind the cover (${a.reads() - at} reads; one is the watcher asking whose edit it was)`);
    ok(!shows(v, '7654322'), 'and the page behind it is as it was');
    v.$('#gateEnter').click();
    await M.settle(300);
    ok(shows(v, '7654322'), 'unlocking brings the change in');

    const answer = confirmModal(a.app, { title: 'Q', message: 'm' });
    M.toBackground();
    await a.change(ACCT, withBalance(7654323));
    await M.settle(DEBOUNCE);
    v.$('#gateEnter').click();
    await M.settle(300);
    eq(M.dialogs().length, 1, 'sanity: the dialog is back');
    ok(!shows(v, '7654323'), 'the reload waits for it, as it does for any open dialog');
    M.dialogs()[0].querySelectorAll('button')[0].click();
    await answer;
    await M.settle(1800);
    ok(shows(v, '7654323'), 'and runs once it is closed');
    await v.close();
  }

  /* ---- 6, 7 ---- */
  {
    const a = await M.loadApp(SEED, { budgetFolder: B });
    const v = await a.openView();
    v.$('#gateEnter').click();
    await M.settle(100);
    v.ctl.parkView('accounts');
    await a.change(ACCT, withBalance(7654324));
    await M.settle(DEBOUNCE);
    ok(shows(v, '7654324'), 'negative control: unlocked, a change reloads by itself');

    await a.change(ACCT, withBalance(7654325));
    await M.settle(50);
    M.toBackground();
    await M.settle(DEBOUNCE);
    ok(!shows(v, '7654325'), 'a reload already waiting when the lock came up does not run behind it');
    v.$('#gateEnter').click();
    await M.settle(300);
    ok(shows(v, '7654325'), 'and is not lost either');
    await v.close();
  }

  /* ---- 8 ---- */
  {
    const a = await M.loadApp(SEED, { budgetFolder: B });
    const v = await a.openView();
    const ctx = lastCtx;
    const rel = ACCT.slice(B.length + 1);
    const slow = Object.keys(SEED).find(p => p.startsWith(`${B}/Transactions/`));
    const seen = [];
    let letGo;
    const held = new Promise(r => { letGo = r; });
    for (const k of ['read', 'cachedRead']) {
      const raw = a.vault[k];
      a.vault[k] = async f => { const text = await raw(f); seen.push(f.path); if (f.path === slow) await held; return text; };
    }
    v.$('#gateEnter').click();
    await M.settle(100);
    ok(seen.includes(ACCT) && seen.includes(slow), 'sanity: the first read is past the account and waiting on a slow month file');
    M.toBackground();
    await a.change(ACCT, withBalance(7654326));
    await M.settle(20);
    letGo();
    await M.settle(100);
    ok(ctx.isStaleFile(rel), 'a file changed behind the lock after the first read passed it is known to be out of date');
    const answer = confirmModal(a.app, { title: 'Q', message: 'm' });     // the reload gives way to it
    v.$('#gateEnter').click();
    await M.settle(100);
    await assert.rejects(ctx.writeFile(rel, 'a save from the page as it was read'), e => e.code === 'STALE'); checks++;
    ok(a.vault.getFileByPath(ACCT) && (await a.vault.read(a.vault.getFileByPath(ACCT))).includes('7654326'), 'so a Save does not write over the other device\'s edit');
    M.dialogs()[0].querySelectorAll('button')[0].click();
    await answer;
    await v.close();
  }

  console.log(`PASS — nothing is read behind the privacy screen, and nothing that changed there is missed (${checks} checks).`);
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
