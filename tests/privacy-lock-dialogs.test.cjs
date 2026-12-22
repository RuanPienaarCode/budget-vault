'use strict';
/* The privacy screen and the dialogs that were open when it came up.

   lockGate() covered the plugin's own pane. A dialog is not in the pane:
   Obsidian mounts it on the document body, in a layer above. So a dialog could
   stay visible over the privacy screen, with its figures, and still save
   (1.67.0 audit, O1); and a command that opens one ran while locked (O4).

   Driven through the real plugin, controller and dialogs over the committed
   synthetic household (tests/helpers/mounted-app.cjs).

   What this suite pins:
     1. locking takes every open dialog off the screen, and its key scope with
        it, so no key reaches a form nobody can see.
     2. while locked, nothing answers a held dialog: not its OK button, not a
        key, not close(). Nothing is written, and nothing typed is lost.
     3. unlocking puts them back in order, as typed, with the focus; and only
        then does OK save, once, what was typed.
     4. a Cancel after unlocking still means cancel: a press refused while
        locked must not be remembered as the answer.
     5. a dialog opened WHILE locked (the next question of something already
        running) waits for the unlock too.
     6. two Budget views: a dialog is held only while no view is open to read.
     7. closing the view while locked cancels what it was holding, rather than
        leaving a form in memory that nothing can ever show or answer.
     8. "Tidy categorisation rules" refuses while locked, with the same notice
        as when no budget is open, and works again once unlocked.
     9. every dialog class in src/ goes through BudgetModal, or is on the short
        list here of those that must not, with the reason.

     node tests/privacy-lock-dialogs.test.cjs
*/
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const M = require('./helpers/mounted-app.cjs');
M.stubMounted();
const { SEED, B } = require('./figures/household.cjs');
const { askFields, confirmModal } = require('../src/modal');
const i18n = require('../src/i18n');

let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const eq = (a, b, m) => { assert.deepStrictEqual(a, b, m); checks++; };
const NAME = 'Holiday jar';

const field = i => M.dialogs()[0].querySelectorAll('input')[i];
const type = (input, v) => { input.value = v; input._change(v); };
const button = (dialog, text) => dialog.querySelectorAll('button').find(b => b.textContent === text);

async function unlocked(settings) {
  const a = await M.loadApp(SEED, { budgetFolder: B, ...settings });
  const v = await a.openView();
  v.$('#gateEnter').click();
  await M.settle(50);
  return { a, v };
}

(async () => {
  /* ---- 1, 2, 3: New account, half typed, when Obsidian goes away ---- */
  {
    const { a, v } = await unlocked();
    v.$('#acctAdd').click();
    await M.settle(20);
    eq(M.dialogs().length, 1, 'sanity: the New account dialog is open');
    const dialog = M.dialogs()[0];
    type(field(0), NAME);
    field(0).focus();
    dialog.querySelector('.modal-content').scrollTop = 120;
    const okBtn = button(dialog, i18n.t('modal.ok'));
    ok(okBtn, 'sanity: and it has an OK button');
    const before = a.writes().length;

    M.toBackground();
    ok(!v.$('#splashGate').classList.contains('hidden'), 'sanity: the privacy screen is up');
    eq(M.dialogs().length, 0, 'the dialog is not on screen over the privacy screen');
    eq(a.scopes.length, 0, 'and it no longer has the keyboard');
    ok(document.activeElement === v.$('#gateEnter'), 'focus is on Enter budget');

    okBtn.click();
    a.press('Enter');
    a.press('Escape');
    await M.settle(20);
    eq(a.writes().length, before, 'pressing OK while locked writes nothing');

    v.$('#gateEnter').click();
    await M.settle(20);
    eq(M.dialogs().length, 1, 'unlocking puts the dialog back');
    ok(M.dialogs()[0] === dialog, 'the same one');
    eq(field(0).value, NAME, 'with what was typed still in it');
    eq(a.scopes.length, 1, 'and the keyboard is its again');
    eq(dialog.querySelector('.modal-content').scrollTop, 120, 'scrolled to where it was');
    ok(document.activeElement === field(0), 'with the cursor where it was, not on the page heading behind it');
    eq(a.writes().length, before, 'coming back saved nothing by itself');

    okBtn.click();
    await M.settle(50);
    eq(M.dialogs().length, 0, 'OK closes it now');
    eq(a.writes().slice(before).filter(p => p === `${B}/Accounts/${NAME}.md`).length, 1, 'and the account is saved, once');
    await v.close();
  }

  /* ---- 4: a refused press is not remembered ---- */
  {
    const { v } = await unlocked();
    const form = askFields(v.view.app, 'Form', [{ key: 'x', label: 'X', type: 'text' }]);
    const confirm = confirmModal(v.view.app, { title: 'Sure?', message: 'm', confirmText: 'Delete' });
    const [formEl, confirmEl] = M.dialogs();
    M.toBackground();
    eq(M.dialogs().length, 0, 'two dialogs, one over the other: both go');
    button(formEl, i18n.t('modal.ok')).click();
    button(confirmEl, 'Delete').click();
    v.$('#gateEnter').click();
    await M.settle(20);
    ok(M.dialogs()[0] === formEl && M.dialogs()[1] === confirmEl, 'both come back, the same one on top');
    button(confirmEl, i18n.t('bx.cancel')).click();
    button(formEl, i18n.t('bx.cancel')).click();
    eq(await confirm, false, 'Cancel after the unlock is a no, whatever was pressed while locked');
    eq(await form, null, 'and so is the form\'s');
    await v.close();
  }

  /* ---- 5: opened while locked ---- */
  {
    const { a, v } = await unlocked();
    M.toBackground();
    const answer = confirmModal(v.view.app, { title: 'Next question', message: 'm', confirmText: 'Go' });
    eq(M.dialogs().length, 0, 'a dialog opened while locked does not appear over the privacy screen');
    eq(a.scopes.length, 0, 'or take the keyboard');
    v.$('#gateEnter').click();
    await M.settle(20);
    eq(M.dialogs().length, 1, 'it is asked after the unlock');
    ok(M.dialogs()[0].contains(document.activeElement), 'with the focus in it, not on the button that has gone');
    button(M.dialogs()[0], 'Go').click();
    eq(await answer, true, 'and can be answered');
    await v.close();
  }

  /* ---- 6: two views ---- */
  {
    const { a, v } = await unlocked();
    const second = await a.openView();
    ok(!second.$('#splashGate').classList.contains('hidden'), 'sanity: a second view opens behind its own privacy screen');
    const one = confirmModal(a.app, { title: 'One', message: 'm' });
    eq(M.dialogs().length, 1, 'the first view is still open to read, so its dialogs still open');
    M.toBackground();
    eq(M.dialogs().length, 0, 'both locked: the dialog goes');
    second.$('#gateEnter').click();
    await M.settle(20);
    eq(M.dialogs().length, 1, 'either view\'s Enter budget brings it back');
    button(M.dialogs()[0], i18n.t('bx.cancel')).click();
    await one;
    await second.close();
    await v.close();
  }

  /* ---- 7: the view closes while locked ---- */
  {
    const { v } = await unlocked();
    const form = askFields(v.view.app, 'Form', [{ key: 'x', label: 'X', type: 'text' }]);
    M.toBackground();
    await v.close();
    eq(await Promise.race([form, M.settle(50).then(() => 'never answered')]), null, 'a form held by a closed view is cancelled');
    eq(M.dialogs().length, 0, 'and not shown');
    const later = confirmModal(v.view.app, { title: 'Later', message: 'm' });
    eq(M.dialogs().length, 1, 'with no view left locked, nothing is held any more');
    button(M.dialogs()[0], i18n.t('bx.cancel')).click();
    await later;
  }

  /* ---- 8: Tidy categorisation rules ---- */
  {
    const { a, v } = await unlocked();
    const tidy = a.plugin.commands['tidy-categorisation-rules'];
    M.toBackground();
    M.notices.length = 0;
    tidy.callback();
    await M.settle(20);
    eq(M.notices, [i18n.t('plugin.notice.openFirst')], 'locked: Tidy says to open the budget first');
    v.$('#gateEnter').click();
    await M.settle(20);
    eq(M.dialogs().length, 0, 'and it did not run behind the privacy screen: no preview is waiting');
    M.notices.length = 0;
    tidy.callback();
    await M.settle(20);
    eq(M.dialogs().length, 1, 'unlocked: the same command opens its preview');
    eq(M.notices, [], 'with no notice');
    M.dialogs()[0].querySelectorAll('button')[0].click();
    await v.close();
  }

  /* ---- 9: no dialog can be added outside the lock ---- */
  {
    /* Why each of these is NOT held. The setup wizard opens on a first run,
       over a Budget view that is locked because nobody has entered it yet:
       held, it could never be used, and it shows only what is being typed
       into it. The two book dialogs open from the settings window and hold a
       folder name and a label, no figures. */
    const OUTSIDE = ['book-settings.js', 'budget-modal.js', 'onboarding.js'];
    const src = path.join(__dirname, '..', 'src');
    const host = [], held = [];
    const walk = dir => {
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        if (e.isDirectory()) { walk(path.join(dir, e.name)); continue; }
        if (!e.name.endsWith('.js')) continue;
        const text = fs.readFileSync(path.join(dir, e.name), 'utf8');
        if (/\{[^}]*\bModal\b[^}]*\}\s*=\s*require\('obsidian'\)|require\('obsidian'\)\.Modal/.test(text)) host.push(e.name);
        if (/\{\s*BudgetModal: Modal\s*\}\s*=\s*require\('[./]*budget-modal'\)/.test(text)) held.push(e.name);
      }
    };
    walk(src);
    eq(host.sort(), OUTSIDE, 'no other file in src/ builds a dialog on Obsidian\'s Modal directly');
    eq(held.sort(), ['budget-export-modal.js', 'modal.js', 'receipt-modal.js'], 'the files that hold the budget\'s dialogs build them on BudgetModal');
  }

  console.log(`PASS — a dialog leaves the screen with the budget, and comes back as it was (${checks} checks).`);
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
