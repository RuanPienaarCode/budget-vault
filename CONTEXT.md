# Budget Vault

A household budgeting plugin whose source of truth is the markdown in the vault,
not the plugin. Every figure the plugin shows is derived from a file the user
could have written by hand.

## Language

### Books

See `docs/adr/0009-a-vault-can-hold-several-books.md`.

**Book**:
One budget folder: its own `Settings.md`, categories, budgets, transactions,
accounts and ledgers. A vault may hold several; exactly one is open at a time,
and no figure is ever computed across two.
_Avoid_: workspace, profile, client, ledger

**Home book**:
The book `settings.budgetFolder` names. The first in the list, the one opened
when the device has no choice stored or its choice has gone, and the only book
an older build knows about. A switch never rewrites it.
_Avoid_: default budget, main book

**Open book**:
The book this device is showing. Stored per device and never synced, so two
devices may have different books open and cannot conflict over it. Every path
resolves through `plugin.activeFolder()`; reading `settings.budgetFolder`
directly reads the home book, which is the wrong book whenever a client's is open.
_Avoid_: current book, active budget, selected folder

### Periods

**Period**:
The window a budget and its transactions are measured over. A period has a
*name* the user's files are addressed by, and *boundaries* that decide which
transactions fall inside it. The two are deliberately separate concepts — for
monthly periods, retuning the boundaries never changes the name.
_Avoid_: month, cycle, budget month

**Payday month**:
A monthly period that begins on a chosen day of the previous calendar month
rather than the 1st, so the window lines up with when the household is paid.
Named after the calendar month it ends in.
_Avoid_: financial month, custom month

**Pay cycle**:
The household's own rhythm of being paid, which a period length is chosen to
match. Deliberately never named in the plugin's vocabulary — "fortnightly" is
idiomatic in some of the countries the plugin ships to and foreign in others,
and "bi-weekly" means both every two weeks and twice a week. A period is
described by its length in days instead, which reads the same everywhere.
_Avoid_: pay frequency, pay period, payroll cycle

**Period length**:
How long a period runs, counted in days. Its absence means the payday month,
whose length the calendar decides rather than the household.
_Avoid_: period type, frequency, cadence, fortnightly, bi-weekly

**Anchor**:
A known start date of one period, from which every other period of an
interval-based type is derived. Meaningful only relative to the interval: two
anchors a whole number of intervals apart describe the same set of periods.
_Avoid_: start date, first payday, epoch

### Money

**Transaction**:
A single dated row of money in or out of an account. Stored under the calendar
month it fell in, regardless of which period it belongs to.
_Avoid_: entry, line, row

**Misfiled row**:
A transaction whose date falls in another calendar month than the file it sits
in — a hand edit, or a row pasted across a month boundary. A period reads a
month's file only when it touches that month, so a misfiled row can be in no
period at all while the account's implied balance still counts it. The plugin
names the file and the number of rows and leaves both where the reader put
them; it neither moves the row nor counts it by date.
_Avoid_: orphan row, lost row, stray transaction

**Budget**:
The set of per-category target amounts for one period. Targets only — a budget
never holds actual spend.
_Avoid_: plan, allocation, envelope

**Subcategory**:
An optional label on a transaction saying which part of its category the money
went to: fuel, services or tolls under Car. It belongs to exactly one category
and never has a budget of its own; a category's subcategories, together with
its transactions that have none, always add up to the category's figure. See
`docs/adr/0010-a-subcategory-is-a-label-under-a-category.md`.
_Avoid_: tag, child category, sub-budget, label

**Excluded transaction**:
A row the user has vetoed from income and spend totals. Still listed everywhere
transactions are shown, so nothing silently disappears. It is how a windfall
(a UIF payout, a tax rebate) is kept out of the income base, and since
29 Sep 2026 it keeps that windfall out of moved-to-funds and the saving rate
too.
_Avoid_: ignored, hidden, skipped

**Non-budget account**:
An account whose every transaction sits outside income and spend totals. The
per-account counterpart to an excluded transaction.
_Avoid_: off-budget, untracked, external

**Discovery Miles**:
The Discovery Bank rewards balance, imported from its own Miles export and kept
in rand at ONE household-chosen rate (`miles_rate`, default R0.10 a Mile) in a
non-budget account. One rate for every row, not each redemption's printed rand
value: the same Miles are earned at about ten to the rand and redeemed at about
seven, so booking the printed values would drive the balance negative while the
Miles balance is positive. The exact Miles count, any printed value and the
bank's own detail stay in each row's Note, so the rate is a claim that can be
set against what was realised, never a figure the file is made to agree with.
_Avoid_: points, rewards money, loyalty balance

**Set-aside**:
Money that left a budget account under a savings- or investment-typed category
in a period. Counted inside gross spend, and named separately so the one
question it must not answer — "how much is left to spend" — can take it back
out. The budget's own envelopes of those types are set-aside envelopes.
_Avoid_: saved, contribution (that is the receiving account's word), transfer

**Budget used**:
`(spend − set-aside + assume-spent provision) / budgeted` for one period, where
`budgeted` is the envelopes that are not set-aside and the provision is what an
`assume_spent` category is treated as having consumed beyond what really moved.
One rule (ADR-0005), read by every surface that prints the phrase; the Score
averages it over its trailing window and says so.
_Avoid_: adherence, consumption share, spent %

**Lens**:
A named set of row vetoes and a sign rule, under which a total is taken.
Three exist — BUDGET, HOUSEHOLD, ACCOUNT (ADR-0006). A figure is a field of a
tally under one lens, and two figures may differ only by the lens they were
taken under.
_Avoid_: filter, view (that is a page), scope

### Saving

**Contribution**:
Money the household moves into a savings or investment account out of its own
funds. Wears the budget category it came from rather than one of its own, so it
is recognised by what it is not — an inflow that isn't growth.
_Avoid_: deposit, top-up, payment in, investment

**Withdrawal**:
Money taken back out of a savings or investment account. The counterpart to a
contribution.
_Avoid_: drawdown, redemption, disinvestment

**Returned contribution**:
A contribution that came straight back: a savings debit order the bank returned.
Two equal and opposite rows on one account, under one savings- or
investment-typed category, within five days. Neither is set-aside, spending or a
refund, so the budget and Score figures leave both out, across a period boundary
too; the account's own figures keep both, because the balance moved. A return
filed under another category is not assumed to be one. The app asks "Returned
debit order?", and re-files the row only when the user says yes.
_Avoid_: bounce, reversal, refund (that is money back on spending), failed payment

**Moved to funds**:
Money the household transferred, in a period so far, from one of its own
non-fund accounts into a savings or investment account — the receiving side of
a set-aside, and the one figure behind "R X of R Y saved so far" on the
Dashboard, the Budget strip and the Report (1.49.1 reworded the interface from
"moved so far" at the household's request; this term keeps its name). An inflow counts only when an equal outflow from
another of the household's own accounts is its other leg, and never when the
household marked either leg Excluded. So a payout or gift that lands in a fund
from outside, interest the fund credited itself, a shuffle between two funds
and a windfall the household vetoed from its income are all not moved. Decided
29 Sep 2026 (ADR-0006, amendment).
_Avoid_: saved (except the decided "saved so far" sentence above), deposited, contributions, set aside (that is the sending side)

**Saving rate**:
Regular saving from normal income, over normal income: moved to funds (above),
averaged over the completed periods, divided by the same periods' budget income
— the income the Dashboard and the Budget page print, which leaves out
Excluded rows. Both sides of the ratio have the one scope, so a lump sum can
raise neither: a UIF-style payout moved into a fund once made a
household look as if it saved several times its regular rate. It is the measure behind the health card's saving
tile, the Score's saving pillar and the Report's health section. The Savings
page's growth chart is a different question — it counts every rand that went
into a fund, lump sums included — and is not the saving rate.
_Avoid_: savings rate, contribution rate, growth

**Growth**:
What an account earned without the household putting anything in. Deliberately
not the balance less what was put in — that figure counts every contribution as
growth, and was wrong on all four real accounts it was measured against.
_Avoid_: return, gain, profit, yield, performance

**Interest**:
Growth the institution credits as a dated transaction of its own. Kept out of
income and spend totals, because it cannot be spent in the period it lands in —
but read directly by everything that reports growth or taxable earnings, since
being excluded from a total was never the same as being invisible.
_Avoid_: interest earned, investment income

### Owning

**Asset**:
Something the household owns that is not an account — a house, a car, the
contents of it, gold, a ring. Held on its own page rather than as an account,
because it has no transactions, no institution and no balance to reconcile
against: the only thing the vault knows about it is what somebody says it is
worth. Counted in net worth alongside positive account balances.
_Avoid_: possession, property, item, holding

**Valuation**:
What an asset would sell for, and the date that was last worked out. A stated
balance for a thing that issues no statements — so its age is the only check
there is, and it is shown on every row. Goes stale on a year's clock rather
than the thirty days a bank balance does, because nobody re-values a house
monthly and a rule that flagged every row forever would be ignored.
_Avoid_: appraisal, market value, worth, estimate

### Balances

**Stated balance**:
What the user says an account holds, and the date they last said it. A claim
with an age, never a fact.
_Avoid_: current balance, actual balance

**Implied balance**:
What an account would hold if every transaction recorded since the stated
balance is complete and correct. The second opinion, not the answer.
_Avoid_: calculated balance, derived balance, true balance

**Reconciliation**:
Measuring the stated balance against the implied one and showing the reader the
disagreement. It never silently overwrites either figure — the reader is the one
who decides which is wrong.
_Avoid_: sync, refresh, auto-update, verification

### Accounts and their folders

See `docs/accounts-and-transaction-folders.html` for the mechanism and the two
ways it fails silently.

**Transaction folder**:
The folder under `Transactions/` holding an account's monthly files. A separate
thing from the account file, joined to it only by a string.
_Avoid_: account folder, ledger

**Transaction label** (`tx_label`):
An OVERRIDE, naming the transaction folder when it differs from the account's
own name. Reading accepts three names — `tx_label`, the account name, or the
filesystem-cleaned account name — but importing writes to exactly one,
`tx_label || name`. So a `tx_label` naming a folder that does not exist reads
perfectly and, on the next import, creates a second folder and re-imports every
row as new. It must name a folder that exists, or be absent.
_Avoid_: display name, folder name

**Orphan folder**:
A transaction folder no account claims by any of the three names. Its rows still
appear in Transactions and still count toward period totals, but they contribute
to no account balance, never appear in a reconciliation, and are absent from the
cash figure. Deliberate — the loader will not invent an account — but silent.
_Avoid_: unlinked folder, stray folder

**Account number**:
The bank's own number for an account. It routes a statement file to the right
folder, and it is what lets a transfer between the reader's own accounts be
recognised as a transfer rather than imported as income.
_Avoid_: account ID, reference
