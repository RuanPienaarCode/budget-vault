'use strict';
/* The health card names the periods it averaged (D1, December 2026 audit).

   With August on screen, not finished importing, the card said "Averaged over
   your last completed period · August 2026 left out: ...". The only month in
   the line was the one it had NOT measured, and on a phone the line wrapped
   straight after it, so July's saving rate read as August's under a hero giving
   August a different "budget used". healthSnapshot already knew which periods
   it had read; nothing printed them.

   Pinned here over a made-up household on payday months from the 23rd, real
   loader, real views, clock pinned:
     1. one period averaged: named, with its dates, and the left-out clause is a
        line of its own;
     2. several averaged: the dates they run between, not six names;
     3. nothing left out: one line (NEGATIVE CONTROL);
     4. the Score page and the Report say the same periods;
     5. every language prints the names it is given, and no raw key.

     node tests/health-names-its-periods.test.cjs */

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { B, tx, account, cat, find, hasClass, textOf, pinClock, mountFor } = require('./helpers/dash-audit.cjs');
const i18n = require('../src/i18n');

let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };
const eq = (a, b, m) => { assert.deepStrictEqual(a, b, m); checks++; };

/* Payday months from the 23rd: 2026-07 runs 23 Jun – 22 Jul. Salary on the
   23rd, groceries on the 5th and on the period's last day, the 22nd. */
function household({ from, to }) {
  const rows = [];
  for (const m of ['2026-01', '2026-02', '2026-03', '2026-04', '2026-05', '2026-06', '2026-07', '2026-08']) {
    rows.push([`${m}-05`, 'Corner shop', 'Groceries', -3000]);
    rows.push([`${m}-22`, 'Corner shop', 'Groceries', -1000]);
    rows.push([`${m}-23`, 'EMPLOYER SALARY', 'Salary', 10000]);
  }
  const files = {
    [`${B}/Settings.md`]: '---\nmonth_start_day: 23\ncurrency: "R"\ncountry: za\nemergency_target_months: 6\n---\n',
    [`${B}/Categories/Salary.md`]: cat('income'),
    [`${B}/Categories/Groceries.md`]: cat('expense'),
    [`${B}/Accounts/Cheque.md`]: account('Cheque', { balance: '20000.00', balance_updated: '2026-07-01' }),
  };
  const by = {};
  for (const r of rows) if (r[0] >= from && r[0] <= to) (by[r[0].slice(0, 7)] ??= []).push(r);
  for (const [m, rs] of Object.entries(by)) files[`${B}/Transactions/Cheque/${m}.md`] = tx(rs);
  return files;
}
const plain = s => s.replace(/\u00a0/g, ' ');
const lines = nodes => nodes.get('#healthSub').children.map(n => plain(textOf(n)));

async function on(today, rows, fn) {
  const unpin = pinClock(today);
  try {
    const M = await mountFor(household(rows), { period: '2026-08' });
    M.ctx.renderDashboard();
    await fn(M);
  } finally { unpin(); }
}

(async () => {
  /* ---- 1. one period averaged, the one after it left out ---- */
  await on('2026-08-25', { from: '2026-06-23', to: '2026-08-05' }, async M => {
    const snap = M.ctx.healthSnapshot();
    eq(snap.metrics.countedPeriods, 1, 'fixture: one period was averaged');
    eq(snap.incompletePeriods.map(p => p.period), ['2026-08'], 'fixture: the one after it was left out');
    const said = lines(M.nodes);
    eq(said.length, 2, `the window and the left-out period are two lines: ${JSON.stringify(said)}`);
    eq(said[0], 'Averaged over your last completed period · July 2026 (Jun 23 – Jul 22, 2026)', 'the period measured is named, with its dates');
    ok(/^August 2026 left out/.test(said[1]), `and the one left out stands apart: ${said[1]}`);

    /* ---- 4. the Score page (the Report is held to the card's own lines by
       tests/report-caveats-carried.test.cjs) ---- */
    M.ctx.renderScore();
    const sub = find(M.nodes.get('#scoreHero'), n => hasClass(n, 'score-hero-sub')).map(n => plain(textOf(n)))[0];
    ok(sub.includes('July 2026 (Jun 23 – Jul 22, 2026)'), `the Score names the same period: ${sub}`);

    /* ---- 5. every language ---- */
    for (const code of fs.readdirSync(path.join(__dirname, '..', 'src', 'lang')).map(f => f.replace(/\.js$/, ''))) {
      i18n.setLanguage(code);
      M.ctx.renderDashboard();
      const spoken = lines(M.nodes);
      const july = plain(M.ctx.periodMonthName('2026-07'));
      ok(spoken.length === 2 && spoken[0].includes(july) && !/dash\.health/.test(spoken.join(' ')), `${code}: "${spoken[0]}" names ${july}`);
    }
    i18n.setLanguage('en');
  });

  /* ---- 2 and 3. several averaged, nothing left out ---- */
  await on('2026-07-25', { from: '2026-01-23', to: '2026-07-22' }, async M => {
    eq(M.ctx.healthSnapshot().metrics.countedPeriods, 6, 'fixture: six periods were averaged');
    eq(lines(M.nodes), ['Averaged over your last 6 completed periods · Jan 23 – Jul 22, 2026'],
      'six periods are the dates they run between, on one line with nothing left out');

    /* A period with nothing recorded is not averaged and not named as left out,
       so one date range drawn across it would claim it was read. */
    const { averagedLine } = require('../src/health-copy');
    const words = { nameOf: M.ctx.periodMonthName, rangeTitle: M.ctx.rangeTitle };
    const six = M.ctx.healthSnapshot().averagedPeriods;
    eq(plain(averagedLine('Five', six.filter((_, i) => i !== 2), words)), 'Five · Jan 23 – Mar 22, 2026; Apr 23 – Jul 22, 2026',
      'an empty period in the middle breaks the range in two');
    eq(plain(averagedLine('Six', six, words)), 'Six · Jan 23 – Jul 22, 2026', 'CONTROL: six in a row stay one range');
  });

  console.log(`PASS health-names-its-periods (${checks} checks)`);
})().catch(e => { console.error(e); process.exit(1); });
