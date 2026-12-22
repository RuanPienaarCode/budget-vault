'use strict';
/* Money left: what the household would hold in its everyday bank account once
   the credit card is paid. The Budget page's third card (it replaced "Left to
   budget", whose remainder now sits under Total budgeted as a line of its own).

   The household's own description of how it lives, which is the whole rule:
   "we use transaction account, we hardly use cash, and we use the credit card
   to buy but then pay back the money before the end of the 4th". So

       money left = Σ transaction (`checking`) accounts − Σ owed on credit cards

   and nothing else is in it: cash, savings, investment and `other` accounts are
   not (the household holds no cash; a savings balance is not money to live on),
   and neither is an account the household took out of the budget with
   `budget: false`, or one in another currency (a rand figure cannot add a euro,
   currency.js). Both kinds of account are read by the same flag the rest of the
   app reads, `in_budget !== false`, which load.js derives from `budget:`.

   NO NEW BALANCE RULE. Each account is read at the figure the Accounts page
   leads with (figures.js liveBalance, GitHub discussion #124): the implied
   balance when the account has drifted from its stated one, the stated balance
   otherwise. It is the balance AS OF TODAY — not scoped to the period the page
   is showing — and the card says so, because every other figure on that page is
   a period figure and this one is not.

   Owed on a card is the sign convention committed.js cardsOwed() and worth()
   already share: a card's balance is negative when money is owed, so the owed
   amount is the balance's magnitude when it is below zero and nothing when it
   is not. A card holding a credit (a positive balance) is not added to the
   money left: that rule is worth().fromAccounts, which counts only the negative
   side as a liability and leaves a positive balance to the owned side.

   An unreadable balance ("about 300", kept in balanceRaw) is UNKNOWN, held out
   on the one predicate every other page holds it out on (balanceReadable), and
   reported as `unreadable` so the card says the figure is partial. A zero put
   in its place would be a figure nobody wrote.

   ADR-0007 · Money left never counts an undated zero. reconcile()'s 'no-date'
   is asked here too: with nothing typed the account is held out (`noDate`),
   with a balance typed it is counted and named (`undated`).

   Pure — no DOM, no obsidian import, `today` injected — so it runs in bare node
   under tests/budget-money-left.test.cjs. */

const { accountType } = require('./vocabulary');
const { isForeign } = require('./currency');
const { reconcile } = require('./reconcile');
const { roundCents } = require('./amount');
const { balanceReadable, liveBalance, printedParts, remainderDecimals } = require('./figures');

const cents = v => roundCents(v) || 0;

/* `accounts` is S.accounts (as loaded); `opts`:
     home      the household's currency symbol
     verdicts  Map account -> reconcile() verdict, when the caller already has
               one per account (figures.js bookFigures().reconciled is exactly
               that, and is what makes this card read the Accounts page's own
               pass). Optional.
     rowsOf    account -> its transaction rows, for the accounts `verdicts` does
               not hold; and
     today     the ISO day reconcile() measures against. Both only matter when
               `verdicts` is absent.

   Returns
     hasChecking  a transaction account that counts toward the budget exists
                  (readable or not)
     accounts     [{ name, balance }] the counted transaction accounts that have
                  a readable balance, at their live figure, in the order given
     cards        [{ name, owed }] the counted credit cards that have one; owed
                  is a positive amount, 0 for a card with nothing on it
     checking     Σ accounts[].balance, to the cent
     owed         Σ cards[].owed, to the cent
     unreadable   [name] counted accounts of either kind with no readable balance
     noDate       [name] counted accounts of either kind with no balance date
                  and no balance but zero: held out, like `unreadable`
     undated      [name] counted accounts whose typed balance has no date: in
                  the figure, at what was typed
     partial      an account was held out: unreadable or noDate is not empty
     value        checking − owed, to the cent; null when no counted transaction
                  account has a readable balance (nothing to subtract from) */
function moneyLeft(accounts, opts) {
  const { home, verdicts, rowsOf, today } = opts || {};
  const out = { hasChecking: false, accounts: [], cards: [], checking: 0, owed: 0, unreadable: [], noDate: [], undated: [], partial: false, value: null };
  for (const a of accounts || []) {
    if (!a) continue;
    const type = accountType(a);
    if (type !== 'checking' && type !== 'credit_card') continue;
    if (a.in_budget === false || isForeign(a, home)) continue;
    if (type === 'checking') out.hasChecking = true;
    if (!balanceReadable(a)) { out.unreadable.push(a.name); continue; }
    const rec = (verdicts && verdicts.get(a)) || reconcile(a, rowsOf ? (rowsOf(a) || []) : [], today);
    const balance = Number(liveBalance(a, rec)) || 0;
    if (rec.state === 'no-date') {
      if (!balance) { out.noDate.push(a.name); continue; }
      out.undated.push(a.name);
    }
    if (type === 'checking') out.accounts.push({ name: a.name, balance });
    else out.cards.push({ name: a.name, owed: balance < 0 ? -balance : 0 });
  }
  out.checking = cents(out.accounts.reduce((t, x) => t + x.balance, 0));
  out.owed = cents(out.cards.reduce((t, x) => t + x.owed, 0));
  out.partial = out.unreadable.length + out.noDate.length > 0;
  out.value = out.accounts.length ? cents(out.checking - out.owed) : null;
  return out;
}

/* The card as printed, so the parts under the figure add up to it as printed
   (the Dashboard tiles' rule, figures.js printedParts) and a real remainder
   that would round to nothing keeps its cents (printedRemainder's rule,
   remainderDecimals). `sign` is 'left' | 'over' | 'zero'; `magnitude` is
   printed with money(magnitude, decimals); each account's amount is signed (an
   overdrawn account reads "R -200", the form of a balance) and `owed` is the
   magnitude of the cards line, null when no counted card exists. Null when the
   card has no figure. */
function printedMoneyLeft(ml) {
  if (!ml || ml.value === null) return null;
  const decimals = remainderDecimals(ml.value);
  const hasCards = ml.cards.length > 0;
  const signed = [...ml.accounts.map(x => x.balance), ...(hasCards ? [-ml.owed] : [])];
  const parts = decimals ? signed.map(cents) : printedParts(signed, ml.value);
  const magnitude = decimals ? Math.abs(ml.value) : Number(Math.abs(ml.value).toFixed(0));
  return {
    sign: ml.value > 0 ? 'left' : ml.value < 0 ? 'over' : 'zero',
    magnitude, decimals,
    accounts: ml.accounts.map((x, i) => ({ name: x.name, amount: parts[i] })),
    owed: hasCards ? Math.abs(parts[parts.length - 1]) : null,
  };
}

/* Which sentence the Total budgeted tile carries under its figure. `rem` is
   figures.js printedRemainder(income base, plan total) — the very remainder the
   Left to budget tile printed — so the line says exactly what that tile said:
   'left' (income not yet given a job), 'over' (the plan is larger than income),
   'fully' (to the rand, or to the cent when the remainder is real but small:
   printedRemainder keeps that fix's cents, so a R0,20 remainder is 'left'). */
function allocationState(rem) {
  if (!rem || rem.value === 0) return 'fully';
  return rem.value < 0 ? 'over' : 'left';
}

module.exports = { moneyLeft, printedMoneyLeft, allocationState };
