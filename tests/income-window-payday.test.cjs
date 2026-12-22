'use strict';
/* S8, the half left open (December 2026 audit) — once the household says which
   day it is paid, the three-month income window holds three salaries on every
   day it can end.

   Without a payday, a window ending on 28, 29 or 30 May, 30 July or 30 December
   opened after February's, April's or September's month-end salary and closed
   before May's, July's or December's: two salaries over three months, 6 667 a
   month for a household on 10 000. No fixed span answers it, because a salary
   on the 30th and one on the last day need opposite things from the same
   window, so the day itself is a setting (`payday`).

   A payday on a weekend is paid the working day before, and that moves salaries
   across the window's edge for a payday in the twenties too.

   Made-up households, 10 000 a month, weekly periods anchored so that one ends
   on the day each case names.

     node tests/income-window-payday.test.cjs */
const assert = require('assert');
const { stubObsidian, makeCtx, loadInto } = require('./helpers/harness.cjs');
stubObsidian();
const { atAuditDate } = require('./_audit-seed.cjs');

let checks = 0;
const eq = (a, b, m) => { assert.deepStrictEqual(a, b, m); checks++; };
const ok = (v, m) => { assert.ok(v, m); checks++; };

const B = 'Budget';
const DAY = 864e5;
const iso = t => new Date(t).toISOString().slice(0, 10);
const HEAD = '---\nkind: transactions\n---\n\n| Date | Description | Category | Amount | Excluded | Note | Split |\n|---|---|---|---:|---|---|---|\n';

/* The oracle: the day a salary set for `day` arrives, spelled apart from src/. */
const paidOn = day => (y, m) => {
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  let t = Date.UTC(y, m - 1, Math.min(day, last));
  while ([0, 6].includes(new Date(t).getUTCDay())) t -= DAY;
  return iso(t);
};

/* `setting` is the Settings.md line, '' for a household that never set one. */
function vault(periodEnd, pays, setting, extra = () => '') {
  const anchor = iso(Date.parse(periodEnd) - 6 * DAY);
  const files = {
    [`${B}/Settings.md`]: `---\nmonth_start_day: 1\nperiod_days: 7\nperiod_anchor: ${anchor}\n${setting}currency: "R"\ncountry: za\n---\n`,
    [`${B}/Categories/Salary.md`]: '---\ntype: income\n---\n',
    [`${B}/Categories/Food.md`]: '---\ntype: expense\n---\n',
    [`${B}/Accounts/Cheque.md`]: '---\ntype: checking\ntx_label: "Cheque"\nbalance: 1000.00\nbalance_updated: 2027-06-01\n---\n',
  };
  for (let i = 0; i < 30; i++) {
    const y = 2025 + Math.floor(i / 12), m = i % 12 + 1;
    const key = `${y}-${String(m).padStart(2, '0')}`;
    files[`${B}/Transactions/Cheque/${key}.md`] = `${HEAD}| ${key}-05 | Shop | Food | -100.00 |  |  |  |\n| ${pays(y, m)} | Pay | Salary | 10000.00 |  |  |  |\n${extra(key)}`;
  }
  return { files, anchor };
}

(async () => {
  const income = (periodEnd, pays, setting, extra) => atAuditDate(async () => {
    const { files, anchor } = vault(periodEnd, pays, setting, extra);
    const ctx = makeCtx(files, { budgetFolder: B });
    await loadInto(ctx);
    assert.strictEqual(ctx.periodRange(anchor).end, periodEnd, 'fixture: the period ends on the day the case names');
    return ctx.monthlyIncome(anchor);
  }, '2027-06-20');
  const THREE = { income: 10000, months: 3, complete: true };

  /* ---- 1. the named windows, each in a year where the calendar shows it ---- */
  const NAMED = [
    ['2026-05-28', 31], ['2027-05-29', 31], ['2027-05-30', 31],
    ['2026-07-30', 31], ['2026-12-30', 31],
    // the same edge for a payday on the 29th and on the 30th
    ['2025-05-28', 29], ['2025-05-28', 30], ['2025-05-29', 30],
  ];
  const red = [];
  for (const [end, day] of NAMED) {
    eq(Math.round((await income(end, paidOn(day), '')).income), 6667,
      `CONTROL: ending ${end}, payday ${day} not set: the window cannot know, and still holds two`);
    const got = await income(end, paidOn(day), `payday: ${day}\n`);
    if (Math.round(got.income) !== 10000) red.push(`${end} payday ${day}: ${Math.round(got.income)}`);
    checks++;
  }
  assert.deepStrictEqual(red, [], 'three salaries over three months on every named window');

  /* ---- 2. a payday in the twenties, paid early because it fell on a weekend ----
     27 September 2026 is a Sunday: paid Friday the 25th. A window ending that
     Friday opened on 26 June, the day June's was paid early too, and held four.
     The other way round, December 2025's was paid on Friday the 26th, so a
     window ending 26 March opened the day after it and closed the day before
     March's: two. */
  for (const [end, before] of [['2026-09-25', 13333], ['2026-03-26', 6667]]) {
    eq(Math.round((await income(end, paidOn(27), '')).income), before, `CONTROL: payday 27 not set, window ending ${end}`);
    eq(await income(end, paidOn(27), 'payday: 27\n'), THREE, `payday 27, paid early, window ending ${end}`);
  }

  /* ---- 3. windows that were right stay right, set or not ---- */
  for (const end of ['2026-05-28', '2026-05-30', '2026-07-30', '2026-12-30', '2026-06-30', '2027-02-28']) {
    for (const setting of ['', 'payday: 27\n']) {
      eq(await income(end, paidOn(27), setting), THREE, `CONTROL: payday 27, ${setting.trim() || 'not set'}, ending ${end}`);
    }
  }

  /* ---- 4. the window moves by days, never by a month: other income is still
     averaged over three months of it ---- */
  const side = key => `| ${key}-10 | Side job | Salary | 900.00 |  |  |  |\n`;
  for (const [end, day] of NAMED) {
    eq((await income(end, paidOn(day), `payday: ${day}\n`, side)).income, 10900,
      `ending ${end}, payday ${day}: a side job on the 10th counts three times as well`);
  }

  /* ---- 5. the rule itself: every payday, every end date, ten years ---- */
  const { openForPayday, paydayOrZero } = require('../src/pay-window');
  const back = (end, n) => {            // the day after "n months back", as period.js counts it
    const [y, m, d] = end.split('-').map(Number);
    const lastOf = k => new Date(Date.UTC(y, m - k, 0)).getUTCDate();
    return iso(Date.UTC(y, m - 1 - n, d === lastOf(0) ? lastOf(n) : Math.min(d, lastOf(n))) + DAY);
  };
  let furthest = 0;
  for (let day = 1; day <= 31; day++) {
    const pay = [];
    for (let y = 2023; y <= 2035; y++) for (let m = 1; m <= 12; m++) pay.push(paidOn(day)(y, m));
    for (let t = Date.UTC(2024, 0, 1); t < Date.UTC(2034, 0, 1); t += DAY) {
      const end = iso(t);
      for (const n of [1, 2, 3]) {
        const natural = back(end, n), open = openForPayday(natural, end, n, day);
        const held = pay.filter(p => p >= open && p <= end).length;
        if (held !== n) assert.fail(`payday ${day}, ${n} month(s) ending ${end}, opens ${open}: holds ${held}`);
        furthest = Math.max(furthest, Math.abs(Date.parse(open) - Date.parse(natural)) / DAY);
      }
    }
    checks++;
  }
  ok(furthest <= 5, `the opening day never moves more than a few days (moved ${furthest})`);

  /* ---- 6. not set, or not a day, leaves the window alone ---- */
  for (const v of [undefined, null, '', '0', 0, 32, -1, 'Friday', '25th', 12.5]) {
    eq(paydayOrZero(v), 0, `${JSON.stringify(v)} is not a payday`);
  }
  eq([paydayOrZero('25'), paydayOrZero(31), paydayOrZero(' 1 ')], [25, 31, 1], 'a day of the month is taken as written');
  eq(openForPayday('2026-03-01', '2026-05-30', 3, 0), '2026-03-01', 'no payday: the window opens where it did');

  console.log(`PASS income-window-payday — a stated payday gives three salaries in every three-month window (${checks} checks)`);
})().catch(e => { console.error(e); process.exit(1); });
