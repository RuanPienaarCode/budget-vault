'use strict';
/* A debit order that posts late does not hide the next one.

   "Already charged this period" used to mean "any charge dated since the
   period opened". A payday month opens on the 23rd; a service due on the 22nd,
   the period's last day, is collected on the 23rd when the 22nd is a Sunday.
   That charge belongs to the period before, and it was read as this period's:
   the one due on the 22nd of the next month dropped out of "still committed",
   and "actually free" was too high by the whole bill for the rest of the
   period. The debt half of the card (rule 2) had the same hole (22 Dec 2026
   audit, S1 and S2).

   The rule pinned here: a charge settles the period unless its OWN next cycle
   still falls inside it. Both halves ask it of the same function.

   The negative controls matter as much. The rejected fix ("a payment only
   counts within half a cycle of the due date") claimed an instalment was still
   owed after the debit day moved or somebody paid early; sections 5 and 6 hold
   the line against that.

   Synthetic figures; the dates are real 2026 weekdays (22 Nov is a Sunday).

     node tests/committed-late-posting.test.cjs */

const assert = require('assert');
const { serviceCommitments, debtCommitments, whatsLeft } = require('../src/committed');
const { chargeStats, nextExpected } = require('../src/recurring');
const { B, tx, base, account, cat, figNumber, renderDash } = require('./helpers/dash-audit.cjs');

let checks = 0;
const failures = [];
const eq = (a, b, m) => { assert.deepStrictEqual(a, b, m); checks++; };
async function section(id, fn) {
  try { await fn(); console.log(`  ok   ${id}`); } catch (e) { failures.push(id); console.log(`  FAIL ${id}: ${e.message}`); }
}

const P_START = '2026-11-23', P_END = '2026-12-22', TODAY = '2026-11-25';
const gym = { name: 'Gym', provider: 'GymCo', cycle: 'monthly', amount: 3000, active: true, next: '' };
const loan = { name: 'Loan', lender: 'Bank', payment: 9000, extra: 0, status: 'active', category: 'Loan', start: '' };
const charges = (dates, amount = 3000, desc = 'GYMCO DEBIT') => dates.map(date => ({ date, desc, cat: 'Bills', amount: -amount }));
const payments = (dates, amount = 9000) => dates.map(date => ({ date, desc: 'LOAN', cat: 'Loan', amount: -amount }));

const service = (rows, w = {}) => serviceCommitments({
  services: [{ ...gym, ...w.service }], rows, from: w.today || TODAY, to: w.end || P_END, periodStart: w.start || P_START,
  accountOfRow: w.account ? new Map(rows.map(r => [r, w.account])) : undefined,
}).map(i => [i.basis, i.due, i.amount]);
const debt = (rows, w = {}) => debtCommitments({
  debts: [loan], rows, from: w.today || TODAY, to: w.end || P_END, periodStart: w.start || P_START,
  periodDays: w.days || 30, today: w.today || TODAY,
}).map(i => [i.due, i.amount, i.missed]);

(async () => {
await section('1. the reported shape: due on the 22nd, posted on Monday the 23rd', () => {
  eq(service(charges(['2026-09-22', '2026-10-22', '2026-11-23'])), [['charged', '2026-12-22', 3000]],
    'the 22 Dec charge is still to come: the one on 23 Nov was November\'s, a day late');
  eq(debt(payments(['2026-09-22', '2026-10-22', '2026-11-23'])), [['2026-12-22', 9000, false]],
    'and so is the 22 Dec instalment');
  eq(service(charges(['2026-09-22', '2026-10-22', '2026-11-22'])), [['charged', '2026-12-22', 3000]],
    'control: the same figure as when it posted on time');
  eq(debt(payments(['2026-09-22', '2026-10-22', '2026-11-22'])), [['2026-12-22', 9000, false]], 'for the debt too');
});

await section('2. a calendar month: due on the 31st, a Saturday, posted on 2 November', () => {
  const w = { start: '2026-11-01', end: '2026-11-30', today: '2026-11-10' };
  eq(service(charges(['2026-08-31', '2026-09-30', '2026-11-02']), w), [['charged', '2026-11-30', 3000]],
    'the 30 November charge is still to come');
  eq(debt(payments(['2026-08-31', '2026-09-30', '2026-11-02']), w), [['2026-11-30', 9000, false]],
    'and the instalment');
});

await section('3. only two charges on file: the earlier day is the order\'s, the later one the slip', () => {
  eq(service(charges(['2026-10-22', '2026-11-23'])), [['charged', '2026-12-22', 3000]], 'two charges, the second late');
  eq(debt(payments(['2026-10-22', '2026-11-23'])), [['2026-12-22', 9000, false]], 'two payments, the second late');
  eq(service(charges(['2026-09-30', '2026-11-02']), { start: '2026-11-01', end: '2026-11-30', today: '2026-11-10' }),
    [['charged', '2026-11-30', 3000]], 'round the month end, the 30th comes before the 2nd');
  eq(nextExpected(chargeStats(charges(['2027-01-31', '2027-02-28'])), 'monthly'), '2027-03-31',
    'a short month is not an earlier day: the 31st, clamped to 28 February, is due again on 31 March');
});

await section('4. a second row in the same collection does not count as a second month', () => {
  /* The bank's own fee on the charge carries the merchant's name and lands the
     same day, so three rows were a month and a half of history and two of the
     "last three days" were the late one. */
  const rows = [...charges(['2026-09-22', '2026-10-22', '2026-11-23']),
    ...charges(['2026-09-22', '2026-10-22', '2026-11-23'], 40, 'GYMCO INTL FEE')];
  eq(service(rows), [['charged', '2026-12-22', 3000]], 'the late collection is still one day out of three');
  eq(debt([...payments(['2026-09-22', '2026-10-22', '2026-11-23']), ...payments(['2026-09-22', '2026-10-22', '2026-11-23'], 60)]),
    [['2026-12-22', 9000, false]], 'and for an instalment split into two rows');
});

await section('4b. nor does the bank\'s fee, posted a day after each charge', () => {
  const on = ['2026-09-22', '2026-10-22', '2026-11-23'], fee = ['2026-09-23', '2026-10-23', '2026-11-24'];
  eq(service([...charges(on), ...charges(fee, 40, 'GYMCO INTL FEE')]), [['charged', '2026-12-22', 3000]],
    'the fee days are not three collections on the 23rd');
  eq(debt([...payments(on), ...payments(fee, 60)]), [['2026-12-22', 9000, false]], 'nor for an instalment');
});

await section('5. CONTROL: an ordinary charge this period still settles it', () => {
  const mid = ['2026-10-05', '2026-11-05', '2026-12-05'];
  eq(service(charges(mid), { today: '2026-12-08' }), [], 'charged on the 5th, next due on 5 January: nothing left');
  eq(debt(payments(mid), { today: '2026-12-08' }), [], 'the debt likewise');
  eq(service(charges(['2026-10-22', '2026-11-23', '2026-12-22']), { today: '2026-12-22' }), [],
    'the late one AND the one after it have both posted: nothing left');
  eq(debt(payments(['2026-10-22', '2026-11-23', '2026-12-22']), { today: '2026-12-22' }), [], 'nor for the debt');
});

await section('6. CONTROL: paid early, or on a day that has moved, is paid', () => {
  eq(debt(payments(['2026-09-22', '2026-10-22', '2026-11-22', '2026-12-05']), { today: '2026-12-08' }), [],
    'the 22 December instalment paid on the 5th is paid');
  eq(debt(payments(['2026-08-05', '2026-09-05', '2026-10-05', '2026-12-01']), { today: '2026-12-08' }), [],
    'the debit day moved from the 5th to the 1st');
  eq(service(charges(['2026-08-10', '2026-09-10', '2026-10-10', '2026-11-25'])), [],
    'a debit day moved from the 10th to the 25th is not claimed again in December');
});

await section('7. the next cycle has come and gone inside the period', () => {
  /* Late on 23 November, next due 20 December (a 20th order, three days late),
     read on the 21st. Whether that one is held or really missed is the
     account's to say, exactly as for a charge with no late one before it. */
  const rows = charges(['2026-09-20', '2026-10-20', '2026-11-23']);
  const acct = to => ({ name: 'Cheque', importedTo: to });
  eq(service(rows, { today: '2026-12-21', account: acct('2026-12-15') }), [['not-imported', '2026-12-20', 3000]],
    'imported to the 15th: held as not imported yet');
  eq(service(rows, { today: '2026-12-21', account: acct('2026-12-21') }), [],
    'imported past it with no charge: really missed, dropped as before');
  eq(debt(payments(['2026-09-20', '2026-10-20', '2026-11-23']), { today: '2026-12-21' }), [['2026-12-20', 9000, true]],
    'an instalment does not stop being owed: carried as missed');
});

await section('8. a weekly period never claims a monthly bill twice', () => {
  const w = { start: '2026-11-23', end: '2026-11-29', today: '2026-11-25', days: 7 };
  eq(service(charges(['2026-09-22', '2026-10-22', '2026-11-23']), w), [], 'the next one is four periods away');
  eq(debt(payments(['2026-09-22', '2026-10-22', '2026-11-23']), w), [], 'the debt too');
});

await section('9. annual: a renewal is once a year, late or not', () => {
  eq(service(charges(['2025-11-22', '2026-11-23']), { service: { cycle: 'annual' } }), [], 'next due November 2027');
});

await section('10. the card, end to end', () => {
  const L = whatsLeft({
    accounts: [{ name: 'Cheque', type: 'checking', dated: true, inBudget: true, implied: 20000 }],
    services: [gym], debts: [loan],
    rows: [...charges(['2026-09-22', '2026-10-22', '2026-11-23']), ...payments(['2026-09-22', '2026-10-22', '2026-11-23'])],
    periodStart: P_START, periodEnd: P_END, today: TODAY,
  });
  eq([L.committed, L.free], [12000, 8000], 'both are held, and "actually free" is cash less both');
});

await section('11. the Dashboard, rendered', async () => {
  const month = (m, d) => tx([[`2026-${m}-${d}`, 'GYMCO DEBIT', 'Bills', -3000], [`2026-${m}-${d}`, 'LOAN', 'Car loan', -9000]]);
  const files = {
    ...base(),
    [`${B}/Settings.md`]: '---\nmonth_start_day: 23\ncurrency: "R"\ncountry: za\n---\n',
    [`${B}/Categories/Bills.md`]: cat('expense'),
    [`${B}/Accounts/Cheque.md`]: account('Cheque', { balance: '20000.00', balance_updated: '2026-11-24' }),
    [`${B}/Services.md`]: '---\nkind: services\n---\n\n| Name | Provider | Amount | Cycle | Next billing | Category | Active | Notes | Currency |\n'
      + '|---|---|---:|---|---|---|---|---|---|\n| Gym | GymCo | 3000.00 | monthly |  | Bills | yes |  |  |\n',
    [`${B}/Debts.md`]: '---\nkind: debts\n---\n\n| Name | Lender | Type | Balance | Original | Rate | Payment | Extra | Start date | Category | Status | Notes |\n'
      + '|---|---|---|---:|---:|---:|---:|---:|---|---|---|---|\n| Loan | Bank | vehicle | 90000.00 | 120000.00 | 11.00 | 9000.00 | 0.00 |  | Car loan | active | |\n',
    [`${B}/Transactions/Cheque/2026-09.md`]: month('09', '22'),
    [`${B}/Transactions/Cheque/2026-10.md`]: month('10', '22'),
    [`${B}/Transactions/Cheque/2026-11.md`]: month('11', '23'),
  };
  const { nodes } = await renderDash(files, { today: TODAY });
  const body = nodes.get('#leftBody');
  eq([figNumber(body, 'left-committed'), figNumber(body, 'left-free')], [12000, 8000], 'still committed and actually free, as printed');
});

console.log(`committed-late-posting: ${checks} checks${failures.length ? `, ${failures.length} FAILED: ${failures.join(', ')}` : ''}`);
if (failures.length) process.exit(1);
console.log('PASS committed-late-posting');
})();
