'use strict';
/* Where an income window opens, once the household has said which day it is paid.

   "The same day three months back" holds three monthly salaries for a payday
   early or in the middle of a month. It miscounts at two edges, and neither
   can be told from the calendar alone:

     - a payday at a month's end. A window ending on 30 May opens on 1 March,
       after February's salary and before May's: two, not three. But a salary
       on the 30th needs exactly that opening, so no span suits both
       (ADR-0007, "Income window is three calendar months");
     - a payday paid early. The 27th on a Sunday arrives on Friday the 25th, so
       a window ending that Friday held four.

   Pure — no DOM, no obsidian import, no clock. */

const { isoDayNumber, isoFromDayNumber } = require('./dates');

const PAYDAY_MAX = 31;
/* The stated payday, or 0 for "not set". Refused rather than clamped, like
   periodDaysOrZero: a payday nobody chose would move real salaries across a
   window's edge without saying so. */
function paydayOrZero(v) {
  const s = String(v ?? '').trim();
  const n = /^\d{1,2}$/.test(s) ? Number(s) : 0;
  return n <= PAYDAY_MAX ? n : 0;
}

/* The date a salary set for `payday` arrives in a month: a day the month does
   not have is its last day, and a Saturday or Sunday is the Friday before.
   Public holidays are not known here — the app holds no list of them — so a
   payday moved by one is expected on its ordinary day. `month` may run outside
   1–12; Date.UTC carries it into the right year. */
function arrivesOn(year, month, payday) {
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const t = new Date(Date.UTC(year, month - 1, Math.min(payday, last)));
  const weekday = t.getUTCDay();
  const early = weekday === 6 ? 1 : weekday === 0 ? 2 : 0;
  return isoFromDayNumber(Math.round(t.getTime() / 86400000) - early);
}

/* ADR-0007 · A stated payday moves the window's opening, not its length. `open`
   is the ordinary opening of a window of `months` calendar months ending on
   `end`; the answer is that day moved only as far as it takes to hold exactly
   `months` paydays. A few days at most, so other income is still averaged over
   the months it is divided by. */
function openForPayday(open, end, months, payday) {
  if (!payday) return open;
  const [y, m] = end.split('-').map(Number);
  /* Newest first, from the month AFTER the end: the 1st of a month that falls
     on a weekend is paid in the month before it. */
  const arrived = [];
  for (let k = 1; arrived.length <= months; k--) {
    const on = arrivesOn(y, m + k, payday);
    if (on <= end) arrived.push(on);
  }
  const first = arrived[months - 1];                                  // the oldest payday to hold
  const after = isoFromDayNumber(isoDayNumber(arrived[months]) + 1);  // the day after the one to leave out
  return open > first ? first : open < after ? after : open;
}

module.exports = { paydayOrZero, openForPayday };
