# Changelog

All notable changes to Budget Vault. Versions match the plugin version in
`manifest.json` and the release tag exactly (no `v` prefix).

## 1.71.0 — 2026-12-22

One new optional setting, for budgets that run on a number of days (weekly or
fortnightly, for example) in a household paid once a month.

### Added

- **Salary day of the month**, in the plugin settings. Say which day of the
  month your salary is paid, from 1 to 31. A day the month does not have means
  its last day, and a payday on a weekend is expected the working day before.
  Leaving it empty changes nothing.

### Fixed

- **The income average on the Debt page.** On a weekly or fortnightly budget,
  the three months it looks at could hold only two month-end salaries, so
  10 000 a month read as 6 667. With the salary day filled in, three are
  counted. This closes the month-end case left open in 1.70.0.

### Good to know

- Public holidays are not known. A salary moved by one, or paid on another day
  for any other reason, can still be counted once too many or too few when the
  three months begin or end within those few days.
- All income shares the same three months. On the few dates where the setting
  moves their start, a second income paid close to the salary day can be
  counted once too many or too few.
- The setting moves no budget period, and is not used when a period is a
  calendar month.
- The new wording is in all twelve languages. The non-English wording has not
  yet been checked by a first-language speaker, and the setting has not yet
  been tried by hand in Obsidian or on a phone.

## 1.70.0 — 2026-12-22

More fixes from the December 2026 audit: a monthly income that could read a
third too high, and several figures that did not say what they left out.

### Fixed

- **Salaries paid on the last day of the month.** When the three months used
  for monthly income ended on the last day of a shorter month, four salaries
  were counted instead of three, so 10 000 a month read as 13 333. Three are
  now counted.
- **"Averaged over your last completed period"** never said which period. The
  Dashboard's health card, the Score and the Report now name the period, or
  give the dates when there are several.
- **"Already spent" amounts** now name the budget lines they come from, and the
  Dashboard's spending chart says how much of that it does not show.
- **Refunds on the Score.** The spending figure there is before refunds, and
  the page now says so, as the Dashboard, Budget page and Report already did.
- **Transactions on a phone.** A row that is left out of the day's net now says
  "Not in budget".
- **Keyboard focus** can be seen on the status pills and on the "still to go
  out" row.
- **The "Loaded" message** no longer appears every time the vault opens, only
  after a reload you asked for.
- **Chart dates.** In a 31-day period the last two date labels printed over
  each other. The second-last one is now left out.

### Good to know

- One month-end case is still open. When the three months end on 28, 29 or
  30 May, 30 July or 30 December, only two salaries paid on the last day of the
  month are counted instead of three, so monthly income reads too low.
- The new messages are in all twelve languages. The non-English wording has not
  yet been checked by a first-language speaker.
- The focus ring and the chart labels were checked by automated tests, not yet
  by eye in Obsidian or on a phone.

## 1.69.0 — 2026-12-22

A savings or investment debit order that the bank sends straight back no
longer looks like money saved.

### Fixed

- **Returned debit orders.** When a bank returned a savings or investment debit
  order, the money going out counted as spending and as money set aside, and
  the same money coming back counted as a refund. A month in which nothing was
  saved could read as a good one. The two rows now cancel out in the budget,
  trend and Score figures, also when the return lands in the next period.
  Account balances still show both, because the money did move. The two rows
  must be on the same account, under the same savings or investment category,
  for the same amount and no more than five days apart.
- **The rows behind a Dashboard figure** leave out a returned pair as well, and
  the list says how many rows are hidden. Exports flag both rows as "returned
  debit order".

### Added

- **"Returned debit order?"** on Transactions and in the import review. When the
  money coming back is under another category, or none, nothing changes until
  you say yes. Yes files that one row under the debit order's category, and it
  is kept when you save or import. No rule is learned from it.

### Good to know

- A real payment into savings and a real withdrawal of the same amount, within
  five days and under the same category and account, are treated as a returned
  pair without asking.
- A return is not matched when a fee was taken off it, when it comes more than
  five days later, or when it comes back in two parts.
- If you answer no, the question stays on the row.
- The new messages are in all twelve languages. The non-English wording has not
  yet been checked by a first-language speaker.

## 1.68.0 — 2026-12-22

Fixes from the December 2026 audit: four figures that could read wrong, the
privacy screen, and imports and saves that could lose or miscount rows.

### Fixed

- **Late bills.** A service charge or debt instalment due on the last day of a
  period but posted a few days later counted as the next period's payment. The
  next bill then vanished from "still committed", and "actually free" read too
  high. A late charge now counts in the period it was due in.
- **Money left** no longer counts an account with no balance and no balance
  date as zero. It is left out, and the card says so. A balance typed without
  a date is still counted, with a note that it may be old.
- **"Short this period" on weekly and fortnightly budgets.** The Debts page
  compared a monthly instalment with one or two weeks of payments. It now
  compares it with the past month, and says so. Monthly budgets are unchanged.
- **The privacy screen covers open dialogs.** They are hidden while the budget
  is locked and come back on unlock with what you had typed.
- **Nothing is loaded behind the privacy screen** when a file changes before
  the first unlock, and "Tidy categorisation rules" asks you to open the
  budget first.
- **HTML tags in imported text are written as plain text**, so a bank
  description can no longer put a live tag in a month note. They read the same
  in the app. A device still on an older version shows `&#60;` in place of the
  `<` until it is updated.
- **An import that stops part way** no longer leaves one half of a transfer
  counted. Opening the statement again finishes the import. Transfers left
  half counted by an earlier stopped import are not repaired: tick Excluded on
  the other row by hand.
- **Short statements from banks that print money out as a plus** could import
  spending as income. The rows already in the account now show how the bank
  prints its amounts; when they can't settle it, the review asks you first.
- **Saving during an import.** Save, Add transaction and bulk delete are
  refused, with a message, for a month that an import is writing. Both used to
  say they had worked, and the imported rows were lost.
- **Saving over a change made elsewhere.** If a month file changed on disk
  since it was loaded, the save is refused and the page reads the file again,
  instead of overwriting the change.

The new messages are in all twelve languages. The non-English wording has not
yet been checked by a first-language speaker.

## 1.67.0 — 2026-12-12

Six more pages are in your language (five in isiXhosa and isiZulu), and a
settings change made elsewhere is no longer lost when the plugin saves one of
its own. Importing a very large statement (50,000 rows) is now checked on every
build to stay quick.

### Added

- **Owed, Services, Food, Notes, Import and Tax are translated** in all twelve
  languages: headings, buttons, labels, messages and dialogs, Food's Add
  receipt dialog included. **In isiXhosa and isiZulu the Tax page is still in
  English**; the other five pages are translated. On the Tax page official
  names, form numbers and portals stay as written, and no figure, rate or
  threshold changed. Month names ("Jul 3") are still English everywhere. The
  non-English wording has not yet been checked by a first-language speaker.
- **Messages in your language** when you save on Categories, Plan, Assets and
  Debts, when a table is saved, and from the plugin's settings — in nine
  languages. isiXhosa and isiZulu still show these in English.

### Fixed

- **A settings change lost to sync.** If `Settings.md` changed on another
  device, or by hand, while the plugin was saving a setting, that change was
  overwritten. The plugin now makes its change to the file as it stands at
  that moment.
- **Headings, the dock and the menu follow the plugin's language.** They were
  shown in Obsidian's language when the plugin was set to a different one.
- **Dock labels fit in isiXhosa and isiZulu** on a phone; isiZulu labels wrap
  onto two lines.
- **Dialog titles wrap on a phone** instead of being cut off with "…" (such as
  "Repayment from …").
- **Dropdowns show the whole chosen value** on a phone: a note's type, a
  service's billing cycle and a food item's category.
- **Translated text fits** on the six newly translated pages on a phone, and
  the date on the Services page stays under its field on a computer.

## 1.66.1 — 2026-12-11

Fixes from the 5 Dec whole-repo audit. Nothing new on screen.

### Fixed

- **Lost statement rows.** A stray quote in a CSV could swallow the next line
  and merge two transactions into one unreadable row; the quote is now read
  literally.
- **Junk rows.** A `|---|---` divider without outer pipes was loaded as a
  transaction dated "---" and written back every time.
- **Food Items** keep hand-added columns, rows that share a barcode and their
  order when a receipt is saved, and a failed write is reported on its own.
- **Inert embeds.** `![` and `[[` in a bank reference are written harmlessly,
  so a reference can no longer make Obsidian fetch a remote image.
- **Impossible balance dates** (such as 30 February) no longer show as drift.
- **Plan tints.** Hand-typed `rgb()`, `hsl()` and colour names now tint an
  envelope; hostile values are still refused.
- **One rounding rule** (half away from zero) across exchange rates, worth,
  owed, money left and the exports.
- Windows line endings are kept when transactions, budgets, plans and tax are
  saved.

## 1.66.0 — 2026-12-04

The Budget page now shows how this period's spending compares with your usual.

### Added

- **A bar under every spending category.** It compares what you have spent so
  far with the average of the three finished periods before, and says "In line
  with average", "R X over average", "Ahead of pace" (more than you usually
  had spent by this day), or how much is left before the average. Every bar is
  drawn on the same rand scale, so rent runs nearly the full width and a small
  subscription is a short stub beside it. Income, transfers and savings or
  investment envelopes get no bar, and neither does a period that has not
  started yet.
- **"Spending this period" chart** after the top cards: the Total spent figure
  day by day, against your usual and against last period. 3M, 6M and 1Y choose
  how many earlier periods "usual" averages. Months with no imported
  statements are left out of the average rather than counted as R 0.
- **"Where it went"** at the bottom of the Budget page — the same donut card as
  the Dashboard.

## 1.65.0 — 2026-12-04

Transactions are much easier to read on a phone, and the Budget page now shows
how much money is actually left in the bank.

### Added

- **Money left on the Budget page.** The third card shows what is in your
  transaction accounts that count toward the budget, less what is owed on the
  credit card, at today's balances (the same balance the Accounts page shows).
  When the card owes more than the account holds, it reads "Over by" in red
  and says the difference went onto the credit card. Cash, savings,
  investments and accounts outside the budget are left out.
- **Transactions on a phone: a day ledger.** Rows are two short lines
  (merchant and amount; category, account and a note mark), grouped under
  sticky day headers with the day's net. Tapping a row opens a sheet with every
  edit (category, note, Excl. budget, split, copy, delete). Filters, the row
  count and Export sit behind a filter button, and the dock's Save shows how
  many rows are unsaved. Computers and tablets look as before.

### Changed

- **Left to budget is now a line under Total budgeted**: "R … left to
  allocate", "R … over-allocated" or "Fully allocated". The figure is computed
  exactly as before.

## 1.64.1 — 2026-12-04

Two import fixes found when reviewing 1.64.0.

### Fixed

- **A leading `Db` reads as a debit.** `Db 5` came back as +5, because only
  a trailing `Db` was read as the debit marker.
- **A title line above a statement** (an account name, a blank line) no
  longer stops a semicolon file with commas in its descriptions from being
  recognised as semicolon-separated.

## 1.64.0 — 2026-12-04

Fixes from the 4 December 2026 audit. Nothing new to learn: transactions that
could go missing without a word are now shown or kept, the Score reads debts
the way the Debts page does, and exports open cleanly in Excel.

### Fixed

- **Sync-conflict copies are named, not skipped.** A month file such as
  `Transactions/Cheque/2026-07 2.md` (or a stray file under `Budgets/`) was
  never read and nothing said so, so its rows were in no figure. The banner now
  lists it and says it may be a sync conflict copy. Nothing is merged.
- **A stray quote no longer swallows an import.** A statement line with an
  opening quote that never closes merged every later line into one cell, and
  those transactions vanished. The stray quote is now read as a character.
- **The Score counts a debt's Extra payment.** Instalments now use Payment plus
  Extra, as the Debts page and the cash forecast do; a debt with only Extra
  filled in counts too.
- **Transfers across a period boundary.** An excluded transfer whose two legs
  fall either side of a period start no longer shows as spending in the Score,
  and two unrelated excluded amounts that happen to match only cancel when
  they are at most five days apart.
- **Exported CSVs start with a UTF-8 marker**, so Excel on Windows shows
  accented names correctly. The deleted-transactions log is unchanged.
- **Amounts that flipped sign are refused.** A trailing Unicode minus or dash
  (`250.00−`) and a lone leading `D` or `C` read as positive; they now go to
  the column mapper instead.
- **Semicolon statements with commas in the descriptions** are now recognised
  as semicolon files.
- **Empty frontmatter** (`---` straight after `---`) is read, so a save no
  longer leaves a stray pair of fences in the note.
- **A hand-typed placeholder row of dashes** in a table is kept instead of
  being deleted on the next save.
- **Settings saves made at the same moment** queue instead of overwriting each
  other.
- **A hung exchange-rate request** times out after 15 seconds instead of
  blocking every later refresh until Obsidian restarts.
- **The SA prime rate fact** was rechecked after the November MPC hold (still
  10.75%).

### Faster

- **Show more** on Transactions doubles what is shown each press, so 5,000 rows
  take six presses instead of fifty full rebuilds.
- The Dashboard builds three row sets in one pass, and dates sort without
  `localeCompare`.
- `npm test` runs suites several at a time and still reports them in order.

## 1.63.0 — 2026-11-28

The app's own figures can now be read outside Obsidian. Nothing changes
inside the plugin: this release adds a headless entry point so other tools on
the same Mac (the Pienaar MCP server, scripts, tests) get exactly the numbers
the Budget pages show, computed by the same code rather than re-derived.

### Added

- **`openBook()` in `scripts/headless.cjs`.** Given a vault folder, the
  budget folder and a day, it loads the book through the plugin's real loader
  and returns its currency, current period, every period with data, a
  period's figures, the whole-book figures, net worth, the ledger rows under
  the budget or account lens, and the tally. Opens are serialised and the
  clock is pinned for each call, so two overlapping opens cannot leave the
  date or time zone of the other behind; `close()` releases it. (#195)

## 1.62.0 — 2026-11-28

Subcategories arrive: a transaction can carry one optional label under its
category, such as fuel, services or tolls under Car. It can be set by hand
or by an import rule, it opens up on the Dashboard, and it goes out in the
exports. A transaction can now be copied into Add, and Add can create a
missing account or category without starting over. This release also fixes
a battery drain on the locked Enter budget screen, and the defects found by
three audits of Import, Transactions, Budget and Food.

### Added

- **Subcategories.** Each category can list subcategories on its note,
  managed from a new Subcategories button on the Budget page. On
  Transactions a row whose category has subcategories shows a second
  dropdown, which ends in "＋ New subcategory…". The page also gains a
  subcategory filter (with "No subcategory") and search by subcategory.
  Changing a row's category clears its subcategory. A book that uses no
  subcategories looks and saves exactly as before: no column is added to a
  month file until a row uses one. (#184)
- **Import rules learn subcategories.** A rule can set a subcategory as well
  as a category, and saving a row with both teaches the pair. The import
  review shows the subcategory a rule chose. A rules file with two columns
  is left as it is until a rule needs a third. (#185)
- **The Dashboard breaks a category down.** In "Where it went", a category
  with subcategorised spending opens in place into its subcategories, and
  the amounts add up to the category's own figure. Each one opens
  Transactions filtered to it, and "All transactions" does what the click
  did before. (#186)
- **Exports carry the subcategory.** The transactions CSV and Markdown, the
  budget export's workbook and CSV, and the report's JSON gain a
  Subcategory column when the book uses subcategories. A book without them
  exports exactly what it did before, and the PDF is unchanged. The
  bulk-delete log keeps a deleted row's subcategory too. (#187)
- **Copy a transaction.** A Copy action beside Split and Delete opens Add
  filled in from the row and dated today. Nothing is written until you
  confirm. (#188)
- **Create from inside Add.** The Account, Category and Subcategory
  dropdowns in Add end in an entry that creates a new one and comes back to
  Add with everything you typed. With no account yet, Add starts by creating
  one instead of refusing. (#189)

### Fixed

- **The Enter budget screen no longer keeps the computer busy.** Its
  drifting background ran forever, so with the budget left locked the
  window redrew itself non-stop. On one laptop that took power from about
  7 W to 17 W. The background now drifts once and then holds still. (#194)
- **Drill-throughs clear a stale subcategory filter.** The Uncategorised
  tile and an account's "See transactions" no longer land on an empty list
  under a filter left over from before.
- **Import.** These fixes come from three audits:
  - Statements with a Dr/Cr column beside the amount import with the right
    signs.
  - A second tap on Import or Undo while it is saving no longer acts twice.
  - Undo after a retried import takes back every row.
  - Opening and closing balance rows arrive unticked instead of importing
    as income.
  - A fee beside an amount becomes its own row.
  - A headerless balance column is no longer read as the amount.
  - Dates like 22/11/26 and 22-Nov-26 import.
  - The review's counts match what is written.
  - The second half of a transfer between your own accounts points out the
    first. (#191, #192, #193)
- **Transactions and splits.**
  - A bulk delete takes whole splits.
  - Bulk Set category leaves split rows alone and says so.
  - Twin same-day splits are no longer told apart by a guess.
  - Undo removes every part of an undone split.
  - A form with a missing or mistyped field stays open and says what is
    wrong instead of discarding what you typed.
  - Add opens on a day inside the period you are looking at.
- **Budget, Plan and Food.**
  - Assume-spent amounts that are set aside no longer count as spent.
  - A failed budget save keeps what you had.
  - Plan's "Add the rest" is right when you are overspent.
  - A period change with unsaved edits asks once.
  - Receipt lines with pack sizes, quantities, a trailing minus or words
    like "Cake Mix" are read correctly.

## 1.61.0 — 2026-11-16

The Plan page is rebuilt around two words: money in, and allocated. It
opens with what is left to allocate and draws the plan as one bar cut into
its spending buckets, with the buckets and where the money came from side
by side beneath it. More can be done to a bucket without a dialog, and the
page's wording changed in all twelve languages. The Food page gains a tile
that says how much of your receipt spend is filed.

### Added

- **Food shows how much is filed.** A fifth tile on the Food page states how
  much receipt spend sits in a real category and how much is still in Other
  (or has no category). The two always add back to the total.

### Changed

- **The Plan page is laid out around money in and allocated.** The top of
  the page says what is left to allocate, with money in, allocated and
  spent beside it. Under that the plan is drawn as one bar cut into its
  spending buckets: each slice is a bucket, as wide as its share, with the
  dark part already spent and the hatched end not yet allocated. Press a
  slice to open its bucket. The buckets and Money in sit side by side on a
  wide pane and stack on a phone, buckets first.
- **Bucket bars share one scale**, so a bucket twice the size draws a bar
  twice as long and the column can be read downwards. On a phone the bar
  sits on its own line under the bucket's name.
- **An open bucket does more in place.** Step its amount up or down by 100,
  drag the slider (the figure at the top of the page now follows the
  drag), or tap the amount to type it. When it applies, one button adds
  everything left to allocate to this bucket, raises an overspent bucket to
  what was spent, or matches the bucket to its items.
- **Add an item by typing a line and pressing Enter.** No dialog; the line
  stays put for the next one. Tap an item's name to set its category,
  notes or what was spent, as before.
- **A source's status is one tap.** "Expected" and "In the account" are a
  button on each Money in row. Removing a source is in its edit sheet; the
  row's own remove button is gone.
- **Money no bucket holds is dealt with under the bar**: allocate it to a new
  bucket, or add it to an existing one. The separate card at the foot of
  the page is gone. An overspent plan says so in the same place and offers
  to open the bucket that ran over.
- **The Plan page's words changed**, in all twelve languages: "Left to
  allocate", "Money in", "Allocated", "Spent" and "Not allocated" replace
  "Left to place", "Spoken for", "Not spoken for" and "Already spent".
  "Spoken for" (allocated and not yet spent) is no longer shown as a
  figure. No figure is calculated differently and plan files are unchanged.

## 1.60.0 — 2026-11-13

One vault can now hold several books, each a budget folder of its own, with
one open per device. The rest of the release works through the 2026-11-11
audit: a book at the vault root saves and reloads what is its own, the
derived figures agree with each other, dialogs and the drawer behave for a
keyboard and a screen reader, every accessible name is spoken in the
reader's language, and three contrast failures are fixed on every palette.

### Added

- **Several books in one vault.** A book is one budget folder, with its own
  Settings.md, categories, accounts and transactions. Keep a book per
  client, or a personal and a business one, and switch between them from
  the top bar (on a phone, from the menu drawer). Add one under Settings →
  Books: a new or empty folder is set up by the setup wizard, and a folder
  that already holds a budget is added as it is. Which book is open is
  remembered on each device and never synced, so a phone and a laptop can
  have different books open. A switch is refused while anything is unsaved.
  Nothing is added up across books. Removing a book edits the list and
  touches no files. A vault with one book looks exactly as it did.
- **The headless API is at version 2.** `books()` lists the books and says
  which is open, `setActiveBook(folder)` switches it under the same rules
  as the top bar, and the figure from `currentPeriod()` now names the book
  it is for. Version 2 only adds to version 1, so an existing consumer
  keeps working; test `apiVersion >= 2` before calling the new functions.
  While the privacy splash screen is closed, `books()` says only that it is
  locked.
- **The debt and savings charts state their figures**, and each point can be
  read with the keyboard.

### Changed

- **Savings leads with the implied figure.** The KPIs show what the
  transactions say a pot holds, with the balance you typed beneath it as a
  claim with a date.
- **A row filed under the wrong month is disclosed.** A transaction whose
  date falls outside the month file it sits in used to drop out of every
  period in silence while still moving the account's balance. Nothing is
  moved or recounted; the dashboard says the spend is missing rows, and an
  app-wide banner names them so you can move them.
- **Faster reloads and renders.** A reload parses only the month files that
  changed, each render works from one snapshot of the figures, a language
  table loads the first time it is read, and the stylesheet ships without
  its comments and whitespace.

### Fixed

- **A book at the vault root** is read from, saved to and watched at the
  paths it is actually in, and can save and delete what is its own — and
  nothing outside it.
- **Each book keeps to itself.** A setting lands in the book it was typed
  for, each book converts with its own exchange-rate table, a reload of the
  same book keeps what you were typing, and no operation that writes
  several files can finish in a different book from the one it began in.
  Arrowing through the book switcher no longer opens every book on the way.
- **Figures that disagreed.** The dashboard's money-left figures share one
  baseline, and a split parent is dropped from the totals only while it
  still carries its Excluded tick — including in the export.
- **Dialogs.** Every field is named by its label and described by its hint,
  and Enter on Cancel, a dropdown or a toggle no longer submits the dialog.
- **The drawer is modal.** Nothing behind its overlay can be reached, and it
  stays modal when the page behind it is redrawn.
- **Focus stays where you acted.** On Budget, Plan, Food, Accounts and
  Report, and after any handler that redraws the page under its own button,
  the keyboard lands back on the row or control you used instead of the top
  of the page.
- **Screen readers.** The plugin says which language it is written in, every
  accessible name is spoken in your language, status lines are written into
  regions that were already listening, and an error toast interrupts. Nine
  flags whose reason was only a hover tooltip now open on a tap or a Tab.
- **Contrast.** Fields and dropdowns have an edge you can see: it was the
  same hairline as a table rule (1.20:1 against the field) and is now 3.5:1
  or better on every palette, in light and dark. The label on a gradient
  button, the top bar's initials and the dock's Save were 3.74:1 at their
  lightest point on Vault Green and now clear 4.5:1. The pressed "fixed
  bill" lock on the Budget page was a pale blue (2.77:1 on a white card)
  and is now 5.93:1.
- The Food search no longer fires after you have left the page.

## 1.59.0 — 2026-11-08

The Accounts page becomes a quiet list with one inspector beside it, and a
Discovery Miles export now imports in rand at one rate instead of a Mile per
rand.

### Changed

- **Accounts: a quiet list and an inspector.** The eight-column table is
  gone. Each account is one line (name, balance, this period's movement and
  a status word), with no buttons. The account you pick opens in an
  inspector beside the list, which shows the disagreement worked out line
  by line (stated on a date, the transactions since, what they imply today)
  and holds Confirm, See transactions and Ignore, plus everything the old
  drawer under the row used to show. With nothing picked, it opens the
  first account that wants a look. On a phone the inspector sits below the
  list as a sheet. Flagged rows used to grow to about 270px on a 760px pane
  with their buttons clipped; every row is now a single line. Column
  resizing went with the old columns.

### Added

- **Discovery Miles exports.** A Miles export has no amount column, and it
  used to import every Mile as one rand. It is now recognised and read at
  one fixed rate (R0.10 a Mile by default, `miles_rate` in Settings.md), so
  the balance equals your Miles times the rate. The exact Miles count and
  the bank's own detail go in the row's Note. It only routes to an account
  that doesn't count toward the budget, and the import review says what the
  file was read as and what it comes to.

### Fixed

- A bank statement now prefers the budget account when two accounts share
  an account number.
- The import date reading no longer stays on screen over the next file.

## 1.58.0 — 2026-11-05

Setup talks back and ends with a door shutting on your new vault, the
Dashboard gets a first-steps checklist, the Financial health card shows what
the score is made of, and Services and the Dashboard stay quick as a
household's history grows.

### Added

- **First steps on the Dashboard.** A small card with five milestones —
  give your budget its amounts, get your spending in, sort every
  transaction, check an account against your bank, finish your first month.
  Nothing is stored: each tick is read off your files, so typing things in
  by hand counts too. A step that just ticked draws its tick; all five says
  "All set" once and the card goes. Only new vaults made by the setup
  wizard turn it on — Settings → First steps checklist has the switch.
- **The setup wizard talks back.** Each question opens with a line saying
  your last answer back ("Paid on the 25th, so your month runs from the
  25th to the 24th"), so a wrong answer is easy to spot. The longer
  explanations sit behind "Why are we asking?", and each screen slides in
  from the side you came from.
- **Setup ends on the vault door shutting** on the vault it just made, for
  bank-statement and by-hand households alike. It replaces the confetti.
- **What the score is made of.** The Financial health card shows its five
  pillars, each with a fact line, a bar of points earned against the
  pillar's weight, and a link to its page.

### Fixed

- **Tax:** a total exactly at a SARS limit (TFSA, interest exemption, CGT
  exclusion) is within it, not a red card about a R 0,00 excess.

### Performance

- **Services about 3.5× and the Dashboard about 2× faster** on a large
  history, with every figure unchanged.

## 1.57.0 — 2026-11-04

Accounts lead with the live balance, the Food page shows spend over time,
the welcome screen and the Dashboard move, and a math audit fixes fifteen
figures that came out wrong on ordinary data.

### Added

- **Food over time.** One line per food category across 3M / 6M / 1Y, each
  product's shelf price at every purchase, and a Last month column beside
  this month's spend and price.
- **An animated welcome** on the setup wizard's first screen: the vault door
  opens, then setup, import, budget and plan play through. A pause button,
  and nothing moves under reduced motion.
- **Dashboard arrival motion.** Figures count up to their value and a band of
  light sweeps across them once; the score tile's motes keep floating while
  it is on screen. Plays only when a figure changed. Off under reduced motion.
- **Transactions search matches the Note** as well as the Description.

### Changed

- **Accounts lead with the live balance** — the balance on file plus every
  transaction since — with the typed figure and its date on the line under
  it. A difference is an amber "Confirm" prompt, not a red error, and the
  drawer names rows dated on the confirmation day (already counted).
- **ZA prime rate default is 10.75%** (from the 25 Sep 2026 repo-rate move).

### Fixed

- **The next payday or charge was predicted from the day the last one
  happened to land.** A salary paid early because the 25th fell on a Sunday
  was expected on the 23rd next month, so a day later the Dashboard dropped
  the incoming pay and the card's settlement cycle from "actually free"; a
  debit order on the 31st taken on 28 February was expected on 28 March.
  Both now step to the usual day.
- **A salary that stopped could hide the one still being paid.** A larger
  old salary beat the current one and was then found stale, so no salary
  was found at all.
- **An unlisted debit order collected a day early across a month end**
  (31 July for 1 August) dropped out of "still committed" for three months.
- **Exactly on budget read "R 0,00 over" in red**, a category refunded in
  full showed as R 0,00 of unbudgeted spend, a credit card paid off to the
  cent still read as owed and overdrawn, and a fund emptied of exactly what
  was put in printed a sixteen-digit return. Money figures are now summed in
  cents.
- **A transfer into savings whose two legs fall either side of a period
  boundary** was counted in neither period's "moved to funds" or saving
  rate. It now counts once, in the period it arrived.
- **The Score popup's pillar points could add up to one more than the
  score**, and the Score's spending bands, when spending ran past income,
  could add up to a rand less than the income.
- **Two budget rows for one category**: the table showed only the last one
  while the totals counted both. The table now budgets their sum.
- **Owed Money: a negative Repaid** raised what is still owed above what was
  lent and made Recovered negative. It now counts as nothing repaid.
- **Import: South African bank wording counted as the payee** in the
  near-duplicate check — "FNB App Payment To Alice" and "…To Bob", or two
  different debit orders, were unticked as copies of each other.
- **Import: amounts with a trailing currency code** ("1.500.000 IDR") read as
  nothing, and a trailing "DB" read as a credit. **Dates with Afrikaans,
  German, Indonesian, Spanish, French or Portuguese month names** ("22 Okt
  2026", "22 Mär 2026") were skipped.
- **Bring amounts after moving payday** read the two-day shift as a two-day
  cycle and offered seven times the rent.
- **Phone:** the period pill fits on one row on a 414px iPhone.

## 1.56.0 — 2026-10-22

A Food page that splits grocery spend into what was actually bought, a
floating dock with Save and four page shortcuts, and a fix for edits lost
when two Budget tabs were open.

### Added

- **A Food page** (menu: Budget → Food). For the period in the header it shows
  spend by category — meat & fish, dairy, cheese, fruit & veg, snacks &
  chocolate, wine and the rest — every product with how often it was bought,
  what it cost and whether its price moved, the discounts on the slips, the
  share that was Vitality HealthyFood, and how much of the period's grocery
  spend on the bank has a receipt behind it. Change a product's category once
  and every receipt carrying it follows.
- **Add receipt.** Paste the text of a till slip — on an iPhone or Mac, press
  and hold on the photo, Select All, Copy — and check every line in an
  editable table before saving. Checkers slips are read line by line,
  XTRASAVE discounts, voided lines and (V) marks included, and checked against
  the slip's own total, line count and "Today you saved". Any other shop's
  slip is read too (prices without an R, weights, "26 Aug 2026"), or a list
  typed by hand. Three examples show what to paste; a few cents of till
  rounding can be recorded in one tap. Nothing leaves the device.
- **Receipts are plain notes** in `Receipts/<YYYY-MM>/`, one per slip, and
  `Receipts/Food Items.md` remembers how each product is filed. The bank
  transaction stays one row and its budget figures do not move: a receipt is
  matched to its bank line by amount and date, so a slip saved before the
  statement is imported links itself when the statement arrives.
- **A floating dock** at the bottom of every page: Transactions, Budget,
  Accounts and Plan, plus the open page's own Save, so a long table no longer
  means scrolling back up to save it.

### Fixed

- **A Save in one Budget tab could be undone by another.** With two Budget
  views open, the second treated the first one's write as its own, kept its
  old copy, and wrote it back on its next Save. Each view now tells its own
  writes from another's: the other tab reloads, and a Save over a stale copy
  is refused with a notice instead of overwriting.
- **The dock's edge is visible** in light and dark, and it keeps one width as
  you switch pages.

## 1.55.0 — 2026-10-21

Accounts held in another currency can now be converted without editing the
account's note by hand.

### Added

- **A Currency code field on the account forms.** Edit account and New account
  ask for the three-letter code (CNY, USD, EUR) under Currency. Exchange rates
  need the code to convert an account, because one symbol can mean several
  currencies. A typed code is saved in capitals, a blank clears it, and
  anything that isn't a three-letter code is refused rather than quietly
  deleting the code you had.

### Changed

- **The Currency field no longer says "nothing is converted" while exchange
  rates are on.** It points you to the currency code instead.
- **A code that contradicts the account's symbol is flagged as soon as you
  save,** not after the next reload.

## 1.54.0 — 2026-10-20

An audit of 1.53.0 for math, totals and design. Adding up the raw files still
matched to the cent across thirteen periods; what changed is where two printed
figures meet — a rounding taken twice, a refund counted by the wrong rule, one
word for two amounts, one amount in two formats — and a handful of places where
the design system lost a CSS tie. Every fix has a guard test.

### Changed

- **"Refunds not taken off this figure" names every refund.** It used to read
  the donut's per-category gap, which stops at zero, so a refund bigger than its
  category's spend that period was mostly lost. The Dashboard, the Budget page
  and the PDF export now print the full figure.
- **Figures in a sentence never break across lines.** An amount inside a
  sentence is joined with no-break spaces, so "R 14 765" can't wrap mid-number.
- **One sign for money that moved.** Transactions print "−R 50,00" and
  "+R 410,00", as the Dashboard always did; balances keep "R -500". The
  Dashboard's budget table says "R 500,00 over" like the Budget page, and the
  Debt tile prints what you owe as a positive figure.
- **The Score names its base.** "Worth 1,8 years of budget income (R X a
  month)"; saving and debt say "budget income"; the Spending row's measure is
  "all spending (fixed bills included)", and "Living costs" names only the flow
  band. The "Not yet spent" caption adds up to its band.
- **The Report and exports.** Income rows read "more than planned / still to
  come / received as planned"; a 12-month report compares income only over
  periods that plan it and names the rest; net worth carries the card-overlap
  caveat. The workbook's About sheet has a per-period Income, Spent,
  Uncategorised and Refunds table.
- **Where two figures sit together they agree.** Remainders and parts are taken
  from the figures as printed; a figure beside its twin prints at the twin's
  precision (whole rands stay on the Dashboard and Budget summary figures);
  decimals use your locale's mark everywhere; dates in sentences read "Sep 26";
  the trend axis reads "May ’26".
- **One word per amount.** "In your funds" and "in your emergency funds" for
  fund balances ("set aside" keeps its meaning), "you owe" beside "Owed to
  you", and on the Plan page spoken for / not spoken for / placed / left to
  place. Navigation and headings are sentence case.
- **"% of spending budget used"** is neutral until 85%, amber near the limit and
  red over it, on the Dashboard and the Budget page alike.

### Fixed

- Plan on a phone: collapsed buckets show their names again (a phone rule lost
  to a later one; ten more such rules are fixed and now guarded).
- Savings: "before your records begin" is measured at one date, so funds whose
  balance was typed before their latest transactions read correctly.
- Dashboard "Where it went": Change is the printed Spent minus the printed
  baseline; a slice under 1% reads "<1%".
- Accounts: the card-overlap note says where the double count is; a card's
  Available is its limit plus its balance; growth reads to one decimal.
- Loans: costs are neutral ink, and total cost of ownership includes insurance
  when it is switched on.
- Transactions: a row on a foreign account shows that account's symbol; the
  Transactions and Owed tables fit a desktop window.
- Copy report formats money the way Save report does.
- The setup wizard prints amounts in your country's format.
- Tax: the assessed callout uses the tax pack's currency; "3 days overdue".
- PDF: a type heading row is never left alone at the foot of a page; the Plan
  bar's screen-reader label no longer reads a negative as an amount.
- Import: an account the review can't match asks again instead of showing one
  account and writing to another.
- Tone colours always win (an overdrawn balance prints red); Obsidian's centred
  buttons are aligned; money tiles get the muted currency symbol everywhere.

## 1.53.0 — 2026-10-15

A full audit of 1.52.0 — figures, saves, exports, security, iOS and the
running app — found about eighty issues. Every one is fixed with a guard test,
and written down as a rule in ADR-0007 where it is one, except a rule that
matches a whole description exactly, which is a new feature for a later
release. Adding up the raw files still matched to
the cent; what changed are the rules where two figures meet: a period boundary,
a multi-period report, a save racing another device, a mistyped amount.

### Changed

- **A save never overwrites what another device wrote.** If a file changed
  since the page loaded — on your phone through iCloud, in the markdown view,
  or by a rename — Save refuses, says which file and that nothing was written,
  and reloads. A change that lands just after one of the plugin's own saves is
  no longer missed.
- **"Actually free" holds what is still coming at a period boundary.** A monthly
  service whose last imported charge is a cycle behind is stepped forward into
  the new period instead of being dropped, and debit orders that leave a cash
  account on about the same day every month (medical aid, insurance, a transfer
  into an investment) are held like services until they land. A fixed payment
  to a card is left to the card. Days left counts today.
- **The Score waits for complete periods.** A period whose in-budget accounts
  are not imported to its last day is left out of the averages, so the score no
  longer jumps when a half-imported period joins them.
- **The Report compares like for like.** Over several periods, "% of spending
  budget used", Budget vs Actual and "saved so far" use only the periods that
  have a budget, and the Report names the periods it left out.
- **The PDF's "Spent" is the Budget page's Total spent** — money moved into
  savings and investments is no longer counted as spending there. The
  transaction listing flags every row the figures leave out (transfers,
  accounts outside the budget, scheduled rows), and the summary marks each type
  with a heading row.
- **An amount the plugin can't read is said, not guessed.** "7,000,00" or a
  letter O typed for a zero is refused instead of being read as R 700 000 or
  R 15; the row shows the text with a "Could not read" chip, and the Dashboard
  says how many amounts count as 0. A Settings.md, account file or table file
  that can't be read is named in a banner instead of silently falling back to
  defaults.
- **One rule per figure.** "Budgeted beyond income" is measured against planned
  income on both the Budget page and the Score; the Score's flow bands add up to
  income; the Budget page's tile reads "Planned income"; the refunds line says
  refunds were not taken off the figure beside it.
- **Exchange rates name their source.** The README, the setting and the setup
  wizard name open.er-api.com (ExchangeRate-API) and carry its attribution.
- **Faster.** The Dashboard and Score draw about five times faster on a large
  vault.

### Fixed

- Saves: a rules file saved by a spreadsheet with semicolons is read, not
  emptied; Plans and Tax keep paragraphs, extra columns, rows without a name and
  headings that merely start with a section's name; a nested plan saves in
  place; a note with a byte-order mark keeps its properties; a YAML block list
  of mutes is kept; a small table above the plugin's own is left alone; CRLF
  files stay CRLF; your own top heading is kept.
- Figures: the debt "usual payment day" no longer jumps a week early after one
  late payment; Savings growth names the opening amount and says when it may be
  overstated, and its yearly rate stops at the balance date; foreign holdings
  name which reading they print; decimals use your locale everywhere; rounded
  figures add up and never print "0" beside "Over".
- Tax: the 2027 capital-gains annual exclusion is R50 000 (SARS).
- Import: a month-first statement is no longer read day-first; zero-amount rows
  are not "unparseable"; no account is pre-selected when the file doesn't say;
  rule patterns ending " ZA" match.
- Services: a typed negative counts as 0, on the page and in "actually free".
- Exports: dates are never cut in the image PDF; the workbook marks the running
  period; repeated period names carry their dates; the Transactions export
  handles a file whose name differs only in case and keeps English file names.
- Desktop: the Accounts and Budget tables fit the page; small text is at least
  11px; the settled-debt pill and three badges meet contrast.
- Phone and iPad: the type floor and tap targets hold in landscape; Obsidian's
  iPad button padding no longer overrides the plugin's; loan sliders are thin
  tracks; text can be selected and copied.
- Security: a hostile currency symbol is escaped in generated notes; very long
  quote or space runs no longer slow the CSV and amount parsers; a 309-digit
  amount is refused.
- Translations: the Transactions dialogs, shell messages and Dashboard labels
  are translated in all twelve languages.

## 1.52.0 — 2026-10-14

Budget Vault is now comfortable on a small phone (an iPhone 6s, 7, 8 or SE —
375 points wide), in portrait and landscape. Desktop looks exactly as before,
and no figure changed value.

### Fixed

- **Transactions.** Each transaction card is back to its intended height (it
  had been drawn twice as tall), the filters sit two to a row and the action
  buttons are one row you can swipe, so the first transaction is on the first
  screen. The "Excl. budget" tick is a normal size with a large tap area.
- **Tables that scrolled sideways.** Debts, Money owed, Assets, Services, Tax
  and Import now show one card per row on a phone, with each field labelled,
  instead of a desktop table several screens wide. Tax steps are compact
  two-line cards.
- **Readable text.** Nothing on a phone is set smaller than 12px, and chart
  labels (spending trend, debt payoff, savings growth, net worth) are readable
  instead of about 4px tall, in landscape too.
- **Easier to tap.** Buttons and controls, the top bar included, have at least
  a 44px target, and text fields use 16px type so the iPhone no longer zooms
  in when you tap one.
- **Smaller fixes.** Blocks no longer touch the screen edges, the Dashboard's
  Budget vs actual table fits the screen, page titles no longer get cut off,
  the closed menu no longer shades the left edge, the Budget totals sit in two
  columns, and a few low-contrast labels are darker.

## 1.51.0 — 2026-10-12

A louder, clearer type system. The layout, cards, colours and menu are exactly
as before; what changed is how the words and numbers are set. No figure changed
value — the numbers ledger was compared value by value against 1.50.0.

### Changed

- **A new typeface, built in.** Budget Vault now ships the Geist font (SIL Open
  Font Licence, credited in NOTICE) inside the plugin, so it looks the same on
  desktop and phone and works offline. Chinese, Japanese and Hindi text falls
  back to your system font as before.
- **One statement figure per page.** The Dashboard's spending budget remaining
  is set large, with the score, "actually free" and the Budget page's "Left to
  budget" a step below it; secondary figures and tiles sit a clear step down
  again. Sizes scale down on phones.
- **Calmer labels.** The small all-capitals, letter-spaced labels are now
  sentence case throughout the plugin, and long "A · B · C" notes on the
  Dashboard and Budget totals read one fact per line.
- **Numbers.** Figures use lined-up (tabular) digits, and the currency symbol
  beside a large figure is smaller and muted. Summary figures on the Dashboard
  and the Budget totals show whole rands; tables and inputs keep cents.
- **Transactions.** Each row shows its category's colour as a dot, and income
  reads in green with a "+".
- **Budget.** Category group rows carry their group colour as a dot, and an
  overspend reads in rose.
- **Readable green on light.** Positive figures that were printed in the bright
  success green on light tiles (Owed Money "Recovered", Savings growth, the
  Accounts and Debt chips) now use the darker primary green, which reads at a
  proper contrast. Dark theme is unchanged.

### Fixed

- A figure no longer wraps across two lines in the five-tile Savings row on a
  wide screen.
- A currency code such as "USD" on a foreign account is no longer partly
  restyled; the smaller-symbol treatment applies only to a one-character
  symbol.

## 1.50.0 — 2026-10-07

A full audit of 1.49.1 — figures, saves, exports, iOS and the headless API —
found 97 issues. Every one is fixed with a guard test, or settled by a rule
written down in ADR-0007. Adding up the raw files still matched to the cent;
what changed are the rules some figures are built on, what a save did to the
files you wrote, and what the exports and the API carried.

### Changed

- **The privacy lock covers the headless API.** While the budget is locked and
  has not been opened this session, `api.currentPeriod()` answers
  `{ locked: true }` and reads nothing. A period with no budget answers
  `noBudget: true` with `left: null`, and the API's notes are the Dashboard
  hero's own caveat lines. Update Vista at the same time: an older Vista shows
  "Left to spend R 0" for a period with no budget.
- **A debt with no stated rate reads "rate unknown"** and is no longer
  projected as a 0% loan: no interest still to pay, no clear-by date, no place
  in the attack order. A rate of 0 reads the same way, as the Interest tile
  already did.
- **A figure typed below zero is kept** in the field and the file. Totals
  count it as 0, and the row says so.
- **The Score names its base:** fixed bills and living costs read "of
  household income", and the page states what household income averages.
- **Where the money went shows three kinds of money left** — inside the
  spending budget, set aside but still to move, never budgeted — and says
  when the plan is budgeted beyond income.
- **Charges not yet imported are held as committed**, not dropped, and money
  left states the date its cash is as of.
- **Savings growth** subtracts the capital counted to the date of the stated
  balance; the account drawer says what growth is measured on, and a fund
  with no transactions says so.
- **Uncategorised outgoings count as essential spend** in emergency cover.
- **Every export and the Report refuse** a folder whose name starts with a
  dot, Obsidian's config folder, a folder the budget manages and a `..` path,
  and name the files they would replace. A filtered Transactions export is
  named after its filter.
- **Add transaction and an import refuse to write into a month with unsaved
  edits.** Your entry is kept for the next time you open the dialog.
- **An import pre-excludes a transfer only when it finds the other leg** —
  same amount, opposite sign, within four days. Otherwise it suggests
  "transfer?" and keeps the row counted.

### Fixed

- A save no longer rewrites what you wrote. A month keeps its own separator
  row and the prose around its table; a file with no frontmatter gets its
  fence on a line of its own; frontmatter comment lines, hand-added columns,
  CRLF line endings in the flat tables, amounts with more than two decimals,
  words such as "cancelled" or "x", rows without a name and a budget file's
  own row order all survive. A save that changes nothing changes no bytes.
- An account save no longer erases `budget: true`.
- Tax: an amount typed with a decimal comma was stored 100 times too large;
  cells no longer gain a backslash on every save; a taxpayer type or
  assessment word is no longer replaced with "unknown"; an assessed year gets
  the right season copy.
- Rules: a learned rule starting with `=`, `+`, `-` or `@` no longer dies on
  the first save, and the rules file keeps its own columns and order.
- Plan: "New plan" keeps the unsaved-edit guard; Collapse collapses; envelope
  shares sum to 100%; a plan whose buckets claim more than is left offers
  nothing to place.
- Report: one total per category across periods; Net explains its gap to
  Income − Spend; the Net Worth and Health sections carry their on-screen
  caveats; Copy runs inside the tap on iPhone; generated notes escape
  markdown.
- Exports: one rounding rule (half a cent away from zero) for the CSV, the
  workbook and the PDF; the running period is labelled "(in progress)"; PDF
  titles keep non-ASCII characters; creation times carry the time zone; sheet
  names are always valid; very long names fall back to a short tag; a large
  PDF is assembled without copying every page.
- Exchange rates: an absurd rate table is refused whole, a balance that
  converts to nothing is named as not converted, and rates are fetched once
  per interval with a back-off after a failure.
- Services: a price is checked only against charges in its own currency, and
  the 2-unit agreement floor applies to the household's own currency only.
- Light theme: an expanded caveat chip is readable, and the Savings account
  sheet no longer takes the host theme's background.
- iOS 15: `overflow-wrap` and focus-ring fallbacks; tap targets of at least
  24px, the Plan bucket slider included; on a phone the Accounts rows become
  cards with their table roles stamped.
- A file renamed out of the budget folder is noticed.
- Notes: the chip counts a note just written, its second tap opens the Notes
  page, and a repointed note never gets a link that cannot resolve.
- Deleting a category checks its file before the dialog; an import's Undo
  removes a month file it created.

New strings in all twelve languages; the non-English wording is not yet
native-reviewed.

## 1.49.1 — 2026-09-29

### Changed

- **The Budgeted line says it plainly.** "103% of the R 40 795 income this
  budget plans for · of which R 4 079 set aside, R 0 moved so far" now reads
  "103% of planned income (R 40 795) · R 0 of R 4 079 saved so far": how much
  of the saving you planned has actually reached your savings accounts. The
  Budget page and the report say it the same way.

### Fixed

- The Budget page said "of budgeted income" even when a finished period with
  no income row was measured against the income that arrived. It now says
  "of income" there, as the Dashboard does.

## 1.49.0 — 2026-09-29

A totals audit of the Dashboard, Transactions and Budget pages. An independent
count from the raw transaction files matched every money figure on those pages
to the cent; what was wrong was two different figures under one word, labels
and drill-throughs that disagreed with the figure beside them, and a saving
rate inflated by lump sums.

### Changed

- **"Budgeted" now names which budget.** The figure "budget used" is measured
  against is labelled the **spending budget** wherever it appears; the whole
  plan says "of which R X set aside". Dividing the printed spent by the printed
  budget now gives the printed percentage.
- **The saving rate is regular saving from normal income.** It counts transfers
  into your funds from your own accounts and divides by the income the
  Dashboard prints. Rows you mark Excluded (a UIF payout, a tax rebate) leave
  both sides, so a windfall no longer reads as saving. "Moved to funds" follows
  the same rule. Living costs and fixed bills still divide by household income.
- **Dashboard drill-throughs list what the figure counts.** Tapping a category,
  the Uncategorised tile or the Missing categories tile lists only rows the
  Dashboard counted — not accounts outside the budget, foreign-currency
  accounts, spending paid from an earmarked fund, or rows dated after today —
  with a "N rows hidden · Show them" note.
- **Money left this period** names the everyday accounts outside the budget it
  leaves out, and nets refunds on the card against the card cycle.

### Fixed

- The Budget page's Actual column used its own rule; it now reads the
  Dashboard's.
- A service whose debit order changed description kept its old price on the
  Dashboard and the Services page; both now read the current charge.
- The donut's Change column now equals the difference of the two figures
  printed beside it.
- A period with no budget file no longer reads "Over budget".
- Income rows read "more than planned", "still to come" or "received as
  planned", never a red negative.
- Money left: an "unconfirmed" count that included an account it never
  counted, an unreadable balance counted as cash, a foreign band whose terms
  did not add up, and a transfer mistaken for the incoming salary.
- The Debt tile's account count uses the same balances as its amount.
- Set category no longer shows the Delete warning; a blank category name says
  so; "Show the remaining N rows"; the new-period banner hides once a budget
  is copied in.
- On a phone, Transactions and Budget rows stack into labelled cards, so row
  actions no longer need a sideways swipe; the period pill, the export
  buttons and long legend names stay readable.

New strings in all twelve languages; the non-English wording is not yet
native-reviewed.

## 1.48.0 — 2026-09-29

### Added

- **A read-only API for other plugins.** `app.plugins.plugins['budget-app'].api`
  (`apiVersion: 1`) hands a sibling plugin the Dashboard's own "left to spend"
  figure for today's period — start, end, budgeted, spent, left, the categories
  over budget and the caveats the Dashboard prints beside it — with no view
  open. `onChange(cb)` fires after the budget folder changes and returns an
  unsubscribe. Built for the Vista dashboard, whose Budget card used to count
  the figure itself and drifted from this app in thirteen ways. It is a second
  assembly of the app's own reader, not a second reader; checked against the
  golden household fixture and against the Dashboard rendered over a real
  vault.

## 1.47.1 — 2026-09-17

### Fixed

Found by reading two real exports — a twelve-period tax year over a household
with seventeen category types — rather than by a test. Every fixture had all of
its categories present in the first month; no real household does.

- **The summary table was out of order.** Rows were kept in the order a
  category first appeared, on the theory that this *was* type order. It is only
  while every category exists in month one: "Household" first appeared in month
  three and landed after the luxuries, "Electricity" at the very bottom. Rows
  are now grouped by type, in your own group order, then by name.
- **Subtotals sit under their own group.** Seventeen "Total …" lines in one
  block, a page away from the rows they total and split across a page break,
  are now one line beneath each group. A group of one has none — the row is its
  own total.
- **An income row no longer shows a negative "Remaining".** With no budget line
  a pay cheque printed "R -32 400,55 remaining", which reads as a loss. The
  export now follows the Dashboard's rule: the cell is filled when the row has
  a budget or is an unbudgeted overspend, and blank otherwise. The CSV keeps
  the raw number.
- **A period with no budget at all says so once**, above its table, and leaves
  the Remaining column blank — instead of flagging every expense in an
  unplanned month as its own overspend.
- **The tax-year table now has the headline every period table has** — income,
  spent and uncategorised for the exact dates, from the same tally as its rows.
- **The month-by-month table is readable.** Its cells no longer repeat the
  currency symbol (the unit is stated once above it), and the font size is now
  chosen so that category names stay whole, not only the numbers: the first
  export printed "Christin…" and "Total h…" in a table with room to spare one
  size down. When text columns must give way, only the long one does — a long
  name no longer crushes the short "Type" column beside it.
- **Narrow tables are no longer stretched across the page.** A three-column
  table on a landscape sheet put twenty centimetres between a category and its
  amount; tables now take the room they need plus some air.
- **Each period starts on its own page** in a full export.

## 1.47.0 — 2026-09-17

### Added

- **Export a tax year, a calendar year or any two dates.** The Budget page's
  Export dialog now opens with a choice — **Months back** or **Date range** —
  and the date range comes with ready-made spans from your own country profile:
  *This tax year*, *Last tax year*, *This year*, *Last year*. A South African
  vault is offered 1 March to the end of February, a UK one 6 April to 5 April,
  an Australian one 1 July to 30 June; countries that tax the calendar year get
  the calendar year. Two date fields underneath always show the span and can be
  edited, which is what **Custom** means. *Last tax year* is the default,
  because it is the one a return or an accountant asks for, and it is complete.

  A tax year and a budget period rarely share edges — a payday household's
  March runs 23 February to 22 March — so a date-range export answers two
  questions with two rules, and says so on its first page:

  - **Money is exact.** A new first table, *Actual by category*, and the
    transactions use exactly the dates you chose. It is the same row rule the
    budget tables use, read over a date window instead of a period.
  - **Budgets are whole periods.** The budget tables show every period that
    *ends* inside the range — so two consecutive tax years never both claim the
    period that straddles their boundary — and a budget is never prorated to a
    date, because a prorated budget is a figure nobody set.

  When the range runs into the future the document says which day the figures
  actually run through. A range no budget period ends in still exports its
  exact-date table, without empty budget tables beside it. A remembered preset
  is re-resolved against today's date, so "last tax year" chosen in 2026 means
  2026/27 in 2027 rather than quietly staying a year behind.

- Each country profile now states its tax year as dates (`taxYearRange`) beside
  the label the Tax page has always printed, and a test holds the two together:
  consecutive years must tile the calendar with no gap and no overlap.

- Seventeen new interface strings in all twelve languages.

## 1.46.0 — 2026-09-17

### Added

- **Export your budget as a PDF, an Excel workbook or CSV.** A new **Export**
  button on the Budget page opens a dialog that asks four things: how far back
  (1, 2, 3, 6 months, a year, or everything), what to export, which categories,
  and what kind of file. The line at the bottom names the periods covered and
  the exact files it is about to write before anything is written, and the
  Export button stays dead — with the reason in words — when there would be
  nothing to write.

  - **Full budget** is a month-by-month summary followed by every period's own
    table: budgeted, actual, remaining and percentage used per category, with a
    subtotal per type. **Category summary** is the first table alone — one
    column per period, then Total, Average and Budgeted — so six months read as
    a trend rather than a lump sum.
  - **All categories or the ones you tick.** A filter narrows everything at
    once — summary, period tables, subtotals and transactions — and the document
    says so on its first page, because a total over rows you cannot see is not a
    total. A filtered export is named for what it holds — `Budget June 2026
    (Groceries, Fuel).pdf` — so it never overwrites the full one.
  - **Include the current period** is a switch, on by default. Switch it off
    and "last 3 months" means the three *finished* periods. When the
    in-progress period is included the document says its figures are for part
    of a period and pull the average down.
  - **Include the transactions** adds the rows behind the figures: an appendix
    in the PDF, a sheet in the workbook, a third CSV. Excluded rows and split
    parents are listed and flagged, not dropped — the same rule the
    transactions export has always followed.
  - The dialog remembers your last range, content, file types and folder. The
    category ticks are deliberately not remembered: categories come and go, and
    a stale tick list would silently narrow next month's file.
  - **It tells you before it replaces anything.** Exporting the same selection
    again overwrites the earlier files — that is what you want after fixing a
    category — so the preview names any file that is already there, in case it
    is one you edited by hand. Obsidian's own settings folder and the folders
    this app loads data from are refused as destinations.
  - Afterwards a second dialog lists what was written with **Open** and **Show
    in file explorer** — the two honest ways onward, since a plugin cannot raise
    the share sheet itself. Files land in the vault (`Exports/` by default), as
    every export here does: a browser download quietly does nothing inside
    Obsidian on a phone.

  Every figure is the one the Budget page prints. Each period's rows come from
  the same function the Budget page and the Dashboard table read, the PDF, the
  workbook and the CSVs are three arrangements of one model built once, and an
  end-to-end test compares the exported Actual against that function's own
  answer rather than re-deriving it.

- **No new dependencies.** The PDF writer, the XLSX writer and the ZIP
  container underneath it are written by hand in this repository — about 1 500
  lines, **29 KB** on a 1.8 MB bundle — and `package.json` still lists `esbuild`
  and nothing else. `docs/adr/0008` records why: the long-standing "no PDF"
  decision was an argument against *bundling a PDF library*, and it still
  stands; it had quietly become a refusal of PDF itself, and Obsidian's own
  Export to PDF — the suggested alternative — does not exist on mobile.
  - Workbook amounts are real numbers with a money format, never text, so a
    `SUM` over a column works. Text is stored as inline strings, which a
    spreadsheet never evaluates — a bank description beginning `=` is inert.
  - The PDF is real, selectable text in the built-in Helvetica, a few kilobytes
    a page. Those fonts are Latin-only, so when a category or note uses a script
    they cannot draw (Chinese, Japanese, Hindi…) the **same layout** is painted
    through the browser's own text engine and each page is stored as an image
    instead of printing question marks. The dialog tells you when that happened,
    because that PDF's text cannot be searched. The workbook and CSVs are UTF-8
    and unaffected.
  - Past twelve periods the PDF summary drops its month columns — they do not
    fit on a page — and says that the workbook and CSV carry every month.

- Ninety new interface strings in all twelve languages, including every
  heading and caveat printed into the exported document. File and sheet names
  stay English on purpose, so re-exporting after a language change still
  overwrites the earlier file instead of orphaning it.

## 1.45.0 — 2026-09-13

### Fixed

- **An overspent plan told you there was money to place that was already gone.**
  A plan holding R 48 200 with R 28 282 across five spending buckets, and a
  second car repair pushing what had actually been spent to R 33 659, led with
  **LEFT TO PLACE R 19 918,00**. Only R 14 541 existed. Every figure on the page
  was arithmetically correct — the headline was a lie by omission.

  The cause is one line of arithmetic. `free` is `pot − allocated` and never
  looks at `spent`, so money leaving an *overspent* bucket leaves the pot without
  reducing it. The hero printed `free`, and so did the envelope slider's ceiling,
  which would happily have let a bucket be dragged R 5 377 past what the plan
  still had. Worse, nothing on the page named that R 5 377: the hero's alarm
  state and the loud card at the bottom both keyed off `free < 0`, and free was
  a comfortable +19 918. The one card whose entire job is to raise its voice sat
  there encouraging the reader to place money that was already spent.

  Two figures close it, derived once in `plan-math.js` beside the four that were
  already there:

  - `overspend` = `max(0, spent − allocated)` — what went past the buckets.
  - `placeable` = `pot − max(allocated, spent)` — what can still be placed.
    Equal to `min(free, left)`, because placing a rand needs it to be both not
    already in a bucket *and* not already gone.

  The hero now leads with `placeable`, an **Overspent** row appears in the key,
  the loud card fires on an overspend and says what to do about it, and the
  slider ceiling uses the same figure as the headline so the two can never
  disagree about how much room is left.

### Changed

- **The Plan hero carries two figures instead of one.** "Still left to spend"
  was a 14px italic subtotal at the bottom of the key, rendered only when it
  disagreed with the hero. It is a hero figure of its own now, at 30px beside
  the first (24px on a phone), from the moment anything has been spent — before
  that it would only restate the pot. On an overspent plan the slot carries the
  overspend instead, because `placeable` collapses onto `left` there and the two
  would otherwise print the same number twice.

- **Each collapsed spending bucket states what is left in it**, under its name:
  "R 4 001,00 left", "all of it spent", "nothing spent yet", or "R 600,00 over".
  The amount on the right is what was *placed*, and it has not moved since the
  day it was set; answering "have I anything left for the dentist?" used to mean
  opening every bucket in turn.

- **…and draws it, on tablet and desktop.** A three-segment bar in the row's
  middle column — primary for money gone, accent for placed-and-unspent, danger
  for the overshoot, the same colour language as the hero key. Scaled to
  `max(amount, spent)` so an overspent bucket's green stops where the bucket did
  and the red runs to where the money did. Hidden below 640px, where the row has
  no width to spare and the words already carry it.

### Internal

- `round2` could return **negative zero**, which prints as "-R 0,00" through a
  formatter that reads the sign bit. Any plan that balanced to the cent would
  have shown "-R 0,00 overspent" on the new row.

- New guard suite `css-class-coverage.test.cjs`: every class the views emit must
  have a rule in `src/styles.css`, and root `styles.css` must be exactly
  `src/styles.css + src/styles-presets.css` by digest. Written because the first
  cut of this release put its CSS in the repo-root `styles.css` — which is build
  output, regenerated on every build — so the shipped bundle carried the new
  markup with none of its styling, and every existing gate stayed green.
  `css-structure.test.cjs` asks whether the stylesheet parses; nothing asked
  whether it covered what the views render.

## 1.44.0 — 2026-09-12

### Fixed

- **A folder you tidied could take your money off every screen.** The plugin
  read `Transactions/`, `Categories/`, `Budgets/`, `Plans/` and `Tax/` one level
  deep only. File a dormant account's months into `Transactions/Closed/`, or a
  past year's budgets into `Budgets/2025/`, and those files were simply not
  there — no message, no caveat, nothing on screen to say a figure was missing.
  Filing things into sub-folders is an ordinary tidy-up in a vault you own, and
  the plugin's own README promises files you could have written by hand.

  Worse, it had just become *inconsistent*. 1.43.0 taught `Accounts/` to read at
  any depth, so from that release a nested account loaded its balance while a
  nested transactions folder still lost its rows: the account present and
  counted at R88 000, its R250 of interest absent from every figure, and the two
  never reconciled.

  All five folders now read at any depth. Nothing about where you file a file
  changes what the plugin reads out of it.

- **And a file read from a sub-folder is now written back to it.** This is the
  half that mattered most, and the reason the fix was not simply "look deeper":
  every writer used to *assemble* a path from the record's name. Reading a
  nested file without teaching the writers first would have turned a missing
  figure into a duplicated one — the month read from `Transactions/Closed/…`
  and saved back to `Transactions/…`, two files holding one account's month and
  the one on screen going stale. Every writer now addresses the path its record
  was actually read from, including deletes, which used to leave a nested
  account's transactions orphaned on disk.

- **A tax document named after its year is no longer mistaken for a tax year.**
  `Tax/<year>/` holds your attachments, and the year-file rule only looked at
  the filename — so reading deeper would have read `Tax/2026/2023.md`, a receipt
  named for the year it covers, as a tax year you never created, and offered to
  write to it.

### Internal

- The period snapshot behind the Dashboard hero, the Report, the Score's flow
  card and the six-period ring now has real callers. Those surfaces each used to
  assemble their own period from the same seven parts — the shape behind this
  app's recurring "two figures, two answers" bug. No figure moved: all 770
  figures the test ledger pins are byte-identical across the change.

- The Budget page deliberately stays out of that: its strip is computed over
  your *unsaved* edits so the numbers move as you type, which a saved-state
  snapshot cannot do. The exception is now pinned by a test rather than left to
  be rediscovered.

- A performance guard that failed one run in five on unchanged code — and, it
  turned out, *passed* the regression it existed to catch — now counts work
  instead of milliseconds.

## 1.43.0 — 2026-09-10

### Fixed

- **A pipe in a category's type sheared its budget row, and the next save made
  it permanent.** `Type` was the one text cell written without escaping, and it
  is as hand-typed as the others — it comes off a category's `type:`
  frontmatter, and a household can name its own groups. `needs | wants` split
  the row into five cells: the reader took `wants` as the amount (R4 500 → R0)
  and `4500.00` as the note. Harmless for one render; permanent on the *next*
  save, because an unreadable amount is written back verbatim — so the amount
  column ended up literally holding the word `wants`.

- **Five money fields zeroed a real figure when the box was left empty.** On the
  Debts page (balance, rate, payment, extra), Owed, Services and Budget, an
  empty field read as 0 while clearing the verbatim text kept for a cell that
  could not be read — so a balance of "1 234 567,89" went to 0.00 on disk with
  no message and nothing to undo. An empty box is not hypothetical: it is what a
  plain number input reports when a phone's numeric keypad writes
  "15 000 000,00" into it. The Assets page had this fixed already; the other
  five now use the same guard, which leaves the stored figure alone and says so.

- **One instalment, two answers.** The Debts page asked whether a debt had been
  paid this period using the budget's own rules; the Dashboard asked by walking
  the rows directly. An instalment paid on an excluded row, from an account
  marked out of the budget, or out of an earmarked fund therefore settled on one
  screen and stayed outstanding on the other — the hero dropping it from "still
  committed" and adding it to "actually free" while the Debts page read R9 000
  short, both on screen at once.

- **A subscription billed from two accounts reported its oldest charges as its
  current price.** The price history was sorted by date and then read in the
  order the rows happened to arrive, which is account by account. A service that
  rose from R699 to R899 when it moved card reported R699 as current against a
  correctly listed R899, printed a +29% rise as a −22% fall, and carried R200
  too little into "still committed".

- **Money moved into a foreign fund was counted as rands, and a foreign
  withdrawal could delete a real contribution.** "Moved to funds" had no currency
  filter in either direction, while the same question asked elsewhere did. €5 000
  arriving printed as R 12 000 moved; a €2 000 withdrawal, equal and opposite as
  a bare number, cancelled a genuine R 2 000 — both beside a card already saying
  an account in another currency was not in the figures.

- **A statement column can only hold one role.** `Debit Amount` / `Credit
  Amount` — a heading real banks ship — was read as a signed amount column, so
  every expense imported as **income**: the spending vanished from the budget and
  the income inflated by the same rand, under a green "amounts check out"
  banner. `Withdrawal Amount` / `Deposit Amount` matched nothing at all, so the
  salary vanished. `Paid Out (ZAR)` / `Paid In (ZAR)` was not recognised as a
  statement at all. And a file with no balance column now says its amounts could
  not be checked, instead of hiding the message entirely.

- **An account filed in a sub-folder is read.** A household filing dormant
  accounts into `Accounts/Closed/` had a vault that contradicted itself: the
  transactions counted, the balance did not — R12 000 of net worth against
  R100 000 on disk. An account is now addressed by the file it came from, which
  is what makes reading it safe: doing it the obvious way round writes a second
  copy at the top level and leaves the original stale.

- **A date that names no day cannot prove a charge went off.** A typo like
  `2026-02-30` is date-shaped, sorts where a real February date would, and was
  allowed into the comparison that decides whether a debit order has already
  been paid — so R2 500 of medical aid moved out of "still committed" and into
  "actually free". Three separate places asked that question; all three now
  check the date is real.

- **A failed import looked like a hung one.** A drop or a column-mapper Apply
  that threw reported nothing at all and left the progress bar frozen at 95%.
  Both now say what failed and leave everything needed to retry.

- **A date or currency cell holding a pipe gained a backslash on every save**,
  across eight columns in six tables, until a cell that was merely unparseable
  became unreadable. Cells already damaged by an older build heal themselves as
  they are saved.

- **The Plan file's own tests were checking a copy of the reader**, not the
  reader — so two defects hid behind them: an unreadable cell gained a backslash
  per save, and retyping one was discarded on the next.

### Changed

- Every figure the app prints now has a stable name, and a reconciliation runs
  over all sixteen pages on every test run — three readings of the same money
  side by side, one of them derived without the shared calculation code, so a
  figure that disagrees with itself fails the build. Internal, but it is what
  found several of the fixes above.

## 1.42.0 — 2026-09-09

### Changed

- **Balances are summed once, on both bases, and the Savings page says what
  moved.** The Savings KPIs and the Accounts page sum *stated* balances (the
  figure you typed); the Dashboard's position tile, the Savings worth chart,
  the Score and the Report sum *implied* ones (that figure rolled forward by
  the rows since). Each surface used to do its own summing, so on the
  household this was measured against the Savings page printed
  "Investments R 674 463,50" above a chart segment reading R 691 357,55 with
  nothing to say why. `bookFigures().balances` now carries both bases and the
  drift between them, and the Savings and Investments tiles print
  "Transactions since then add up to R 16 894 more" under the stated figure —
  the same sentence the Dashboard's stale note already used.
- **The plan is one snapshot.** "Total budgeted", "% of income budgeted",
  "left to budget" and the income each is measured against were assembled
  separately on the Dashboard hero, the Budget page's totals strip and the
  Report. `periodFigures(p).plan` assembles them once; the Budget strip reads
  it over its unsaved draft. One visible consequence: a finished period with
  no income row now states its "% of budgeted income" on the Budget strip,
  by the hero's rule, where the strip alone left it blank.

### Fixed

- **The Score's flow card counted a foreign fund's deposit as rand saving.**
  The card rebuilt the saver pool itself from every account, where the ring
  beside it counted household-currency accounts only — so a €200 deposit into
  a euro fund read as R 200 saved on the card and as nothing on the ring, on
  one screen. Both now read `savingContribution(p)` from health-data.js.

### Internal

- `scripts/reconcile-page.cjs` renders every view over a real vault, harvests
  each figure the page put on screen and checks it against the ledger's
  lenses, the seams and an independent re-adding of the raw rows. Its output
  is gitignored (it embeds real balances). Three new suites pin the seams
  (`book-balances`, `plan-figures`, `saving-contribution`); ADR-0007 gains
  a figures.js section. Every rendered figure on the reference vault is
  unchanged by this release except the new drift sentence.

## 1.41.1 — 2026-09-07

### Fixed

- **The money-flow chart clipped its last row.** Each row's label was placed at
  its own band, and a band is proportional — a real one can be a three-unit
  sliver while the text beside it is 13px tall whatever the band does. A
  household with two large bands and two small ones therefore stacked its last
  two labels on top of each other and drew the final one below the plot, where
  it was cut off by the edge of the card. Measured on a real household: "Saving"
  at y=262 and "Overspent" at y=284 inside a plot 280 units tall.

  The chart's own history records this defect once already, from 1.22.0, where
  four labels piled up eight pixels apart; that fix only rescued a plot whose
  bands were *all* zero, and this shape takes the proportional path instead. So
  the bands keep their honest proportions and the labels now get a floor: each
  sits at its band or one line below the label above it, whichever is lower, and
  the plot grows to hold them. A guard pins the invariant for any proportions
  rather than for this one household.

## 1.41.0 — 2026-09-07

### Changed

- **The summary card states one "spent" figure, not two.** ADR-0005 settled that
  "budget used" has a single rule — outgoings, less what you moved into your own
  funds, plus what an assume-spent category has already consumed — and moved the
  card's headline, meter and "% used" tag onto it. The two rand figures printed
  between them stayed on gross spend, so the card could say "R 3 400 remaining"
  above a line reading "R 13 600,00 spent of R 15 500,00 budgeted", which
  subtracts to R 1 900. On a real household it read "Over budget R 6 161" above
  "R 47 054,27 spent of R 36 814,00 budgeted", which implies R 10 240. Both
  figures now read the one rule, and a new line under them names what makes that
  figure differ from every rand that left: the amount set aside, the assume-spent
  provision, and any refunds netted off inside the period.

- **Interest a fund earns is no longer counted as money you saved.** "How much
  did you save" means what crossed into your funds from outside them, and a fund
  paying itself interest crossed nothing. An inflow under a category you have
  typed `income` and flagged `interest: true` is now treated as growth: it leaves
  the saving rate, the score's saving pillar and the "moved so far" figure beside
  your set-aside envelopes. Only a category you have flagged yourself is affected
  — nothing is inferred from a description or an amount — so a vault that has not
  flagged its interest categories sees no change. Households that have will see
  their saving rate fall slightly, to the truer number.

### Fixed

- **"Left in the budget" on the Score page was a second answer to a question the
  summary card already answered.** It subtracted gross spend where the card
  subtracted the one rule, so the two disagreed by exactly the amount set aside:
  R 1 900 against R 3 400 on the test household, R −10 240 against R 6 161 on a
  real one. It now reads the same numerator, and the sentence about spending more
  than came in is measured the same way.

- **The spending trend compared unlike things.** Each bar plotted gross spend
  against the spend envelopes alone, then passed an "over budget"/"under budget"
  verdict on the gap — a narrowed budget against an unnarrowed actual, the shape
  the summary card was corrected for two releases ago. The spend line now carries
  the same figure the card prints.

- **"Savings & investments" summed stated balances beside a net worth built from
  implied ones.** One account could appear twice on one card, at two amounts,
  under a caption reading "as things stand today". Both that tile and the Savings
  page's own tiles now roll balances forward the way every figure around them
  does.

- **The exported report could not be reconciled to the app.** It paired gross
  spend with the whole plan, a third pairing that appeared on no screen, and
  printed no "% used" at all. It now states the app's own pair beside the totals,
  in the same words the summary card and the budget totals strip use.

- **Figures held out of a total are now named where they were silently dropped.**
  The spending split discloses the set-aside slice inside "categorised spending";
  a foreign-currency band names the money it holds back as set aside, instead of
  losing it between "in your accounts" and "actually free"; and the count of
  unconfirmed balances stops counting accounts in another currency, or accounts
  with no balance date at all, which were already reported separately.

## 1.40.1 — 2026-09-04

### Fixed

- **styles.css did not parse.** 1.40.0 shipped a stray comment closer at line
  4402, left behind when two comments were merged by hand. Browsers recover
  from it, but the directory review's parser does not, and it is exactly the
  class of hand-edit `tests/css-structure.test.cjs` exists to catch, so that
  test now also pins comment delimiters: every `*/` closes an open comment
  and every comment closes.

## 1.40.0 — 2026-09-03

### Changed

- **Eight screens redrawn for the phone.** Plan: the plan's name is the title,
  the hero is "Left to place", sources are compact ledger rows with an edit
  sheet, buckets are an accordion with delete in the header, and the whole
  view keeps one gutter. Savings: Investments and Growth sit as a pair, the
  staleness note is a banner with its button inside, the composition strips
  carry no text and are read from a ranked, tappable list, and each account
  is a row that opens an action sheet with Delete fenced below a divider.
  Assets: one hero with items and largest on a strip and valuation health as
  a badge. Score: an "Overspent" row replaces "Not yet spent" when spending
  exceeds income, and nothing prints with a minus sign. Accounts: the
  decision deck is a one-line banner, the reason prints once per group and
  on each flagged row, and the filter chips scroll instead of clipping.
- Action and chip rows across the plugin scroll sideways on a narrow screen
  instead of being pushed off the left edge.

### Added

- **Ignore on a flagged account row.** Beside Review and the one-tap fix, it
  appends that row's own reason to `ignore_warnings` and saves only that
  key; the pill still states the fact. Never offered for an unreadable date.
- Fifty-two new interface strings in all twelve languages; the Plan page is
  now translated.

## 1.39.1 — 2026-09-03

### Changed

- **The numbers ledger now pins the rules 1.39.0 settled.** The committed
  fixture household gained a set-aside envelope with its contribution, an
  assume-spent category with no transaction behind it, a split, and an outflow
  from the earmarked emergency fund. It held none of these before, which is
  why the 1.39.0 refactor could leave the ledger byte-identical at every step.
  705 pinned figures became 745. No behaviour changed.

## 1.39.0 — 2026-09-03

### Fixed

The third audit batch — seven more, in the importer, the committed chain and
the page's own speed.

- **Statement dates are read the way the file itself supports.** A US-format
  export on a day/month household read `01/03` as the 1st of March and spread a
  three-month statement across five months. The file's own row order now
  decides when the two readings disagree, and the review says which was used.
- **A statement with no grouping evidence no longer imports a thousandfold
  small.** `250.000` on a dot-grouping household is a quarter of a million, not
  two hundred and fifty; your own country profile now breaks the tie.
- **Short learned rules stopped eating unrelated merchants.** `CASH` no longer
  categorises CASHBUILD, and `FEES` no longer catches COFFEES.
- **Two accounts pointing at one transaction folder are now named on the
  Accounts page.** Before, the second silently got no transactions and could
  never be reconciled.
- **Viewing next month no longer shows its money twice.** A period that has not
  started reports nothing so far and everything as scheduled, and is no longer
  treated as finished.
- **A debt paid either side of a month end is due around the 1st, not the
  16th.** Days of the month are a circle; the old median treated them as a
  line, and on a fortnightly cycle the half holding the payment said nothing
  was due.
- **The Dashboard is much faster with many accounts** — the account index was
  rebuilt with a scan that grew with the square of the account count.

### Changed

The calculation layer, rebuilt in four phases (ADR-0005, ADR-0006,
ADR-0007). The arithmetic was never the problem; five separate loops over the
same transaction rows each decided for themselves which rows count, and every
audit since 1.34.0 found the next loop that had missed the last rule. There
is now one ledger, three named lenses, and one owner per rule.

- **"Budget used" is one figure.** It was computed four ways on three pages
  — the Dashboard hero, the Score chip, the Score ring and the Budget page's
  tile could all disagree about one month, and the chip's answer depended on
  whether a savings account was flagged in-budget. One rule now: spend, less
  what was set aside, plus the assume-spent provision, over the spend
  envelopes. The Score chip prints the same rand figure the hero does.
- **The Score no longer double-counts a split.** A split's parent row is
  excluded by construction; the household walk kept excluded rows; so one
  R900 purchase split 600/300 read R1 800 in consumption and essential
  spend. Vaults that split transactions will see the Score's monthly figures
  fall by exactly the parents they had been counting.
- **The trend chart and comparison column now leave out fund-paid spending,
  as the hero always did.** The 1.36.0 earmark rule had reached the hero and
  never reached the trend.
- **The exported Markdown's "money in / money out" uses the same rule as the
  Dashboard hero.** It used to apply two of the five vetoes.
- **The report's "unbudgeted" flag matches the Dashboard's.** An
  assume-spent row could be flagged in the Markdown and on budget on screen.
- **Every row-selection rule lives in one place.** `src/ledger.js` stamps
  each row once with every reason it might be held out; a lens is data, not
  a loop; the difference between two figures is a list of named rows. The
  "savings or investment" set, spelled fifteen times under six names, has
  one owner (`src/vocabulary.js`), and a grep gate forbids a second copy.
- **The reasoning moved out of the code.** 208 rules the calculation modules
  carried as comments are registered in ADR-0007 with their evidence; the
  modules keep three-line pointers. Nothing but comments moved — the
  comment-stripped source was byte-identical before and after.

Every phase shipped against the same gate: all guard suites green and the
numbers ledger byte-identical, except for the corrections named above.

## 1.38.0 — 2026-09-03

### Fixed

The second batch from the audit — nine more defects, in the figures you act on
and in the files the app writes.

- **A debt payment dated later this month was read as already paid**, so the
  instalment disappeared from "still committed" while the money was still in
  your account. "Actually free" over-stated by the whole instalment.
- **Your Score said it had left out one account when it had left out three
  ledgers.** With a foreign savings account, an overseas property and a loan in
  another currency, it named the account and silently dropped the rest from the
  net worth it scores you on. It now names the lot, the way every other page
  already did.
- **The exported report stated a score with nothing at all to qualify it** —
  the screen said which money was left out and the document said nothing. It
  now carries the same caveat, in the Markdown and in the JSON.
- **The exported report listed transactions it did not count.** Since totals
  stop at today, a report could show twelve rows under figures covering six.
  It now says so.
- **Tax and Plan cells stopped being overwritten.** An amount the app cannot
  read — `12 000 R`, or an estimate range like `8000 - 12000` — was replaced
  with `0.00` on the next save, and a status word it did not recognise was
  replaced too, turning a plan source marked `pending` into `received`. Both
  now keep exactly what you typed.
- **A blank "Original" on a debt is no longer filled in for you.** The app
  needs a figure to draw the paid-off bar and was writing its guess into your
  file, putting you on record as having borrowed exactly what you still owe.
- **Uploading a certificate named `IRP5.pdf` where `irp5.pdf` exists no longer
  risks overwriting it** — that check, and two others, now compare the way the
  filesystem does.
- **One mistyped transaction date no longer breaks a subscription's schedule.**
  A single bad date became the anchor for the whole prediction, producing due
  dates like `2026-14-05` that the app then offered to write into your
  Services file.
- **The screen-reader description of the money bar matches the screen.** It
  said "R 24 500 is committed" where the bar showed R 23 000 set aside and
  R 1 500 committed — a figure that appeared nowhere, and which counted your
  emergency and baby funds as committed spending.
- The Accounts hero no longer says a converted total is "included" in a figure
  that excludes it.

## 1.37.0 — 2026-09-03

### Fixed

Four defects found by an audit of the whole app, two of them destroying data
you had typed. None came from the recent changes — all four have been shipping
for some time.

- **Importing a statement could silently swallow a block of transactions.** A
  double quote anywhere in a field — an inch mark in a merchant name, like
  `BUILDERS 15" HOSE` — made the reader treat everything after it as one long
  field. On a twelve-row file, seven transactions disappeared into one merged
  row, and the import screen still said "0 unparseable". Quotes now only open a
  quoted field where a quote is supposed to: at the start of one.
- **Tax assessment amounts were read 100× wrong.** A refund typed the way SARS
  prints it, `-1 234,56`, was read as `-123456` — the reader deleted the
  spacing instead of understanding it — and saved back in that form. It now
  goes through the same amount reader everything else in the app uses, and a
  figure it cannot read keeps your original text instead of being replaced with
  `0.00`.
- **Text with quotes or backslashes in it grew slashes on every save.** An
  account at `O"Reilly Bank` became `O\"Reilly Bank`, then `O\\\"Reilly
  Bank`, doubling each time you saved. It affected account names and numbers,
  institution, owner, household name, plan names and the tax reference fields.
- **Correcting the account on an import did not re-check the +/− signs.** If the
  app could not tell which account a statement belonged to and you picked it
  yourself, the sign check kept its original guess — so a credit-card statement
  could import every purchase as income, under a green "amounts check out"
  message.

Also: an account file you have filed into a sub-folder of `Accounts/` is not
read, which made its balance vanish from every total while its transactions
still counted. The Accounts page now names any file it is skipping so you can
move it back.

## 1.36.4 — 2026-09-03

### Fixed

- **An account stating both a currency symbol and a currency code could have
  them contradict each other,** and the app believed a different one depending
  on which page you were looking at. `currency: R` with `currency_code: USD` in
  a rand vault was counted as R 1 000 of your own money in the Accounts
  headline and as R 17 985,61 of converted dollars on the line underneath it.
  Such an account is now treated as foreign everywhere — held out of your
  household total and listed under its code — and the account row is flagged
  with a badge saying which of the two words the app is reading, so you can
  correct the file. Nothing is rewritten for you.

## 1.36.3 — 2026-09-03

### Fixed

- **Money spent out of a fund is now disclosed everywhere, not just on the
  Dashboard.** When you buy something out of an account you have set aside, the
  budget deliberately does not count it — so "Total spent" can read R4 700 in a
  month where R9 700 left your accounts. The Dashboard said so; the Budget page
  and the exported report did not. Both do now, and the report carries it in
  its JSON as well, so whoever reads that file can reconcile it against a bank
  statement without having seen either screen.
- **A note could run onto the end of the sentence before it** on the Budget
  page's "Total spent" tile — "45% of budget usedR 5 000,00 more went out of
  your funds". Two of that note's fragments carried no separator of their own
  and asked the wrong question about whether one was needed.
- **Viewing a month that has not started yet** reported the whole month's
  transfers into your funds as already moved.

### Changed

- Period figures now take the date they are measured against as a parameter
  rather than reading the clock. Nothing you see changes; it means the app's
  as-of behaviour can be tested by naming a day instead of by pretending it is
  one, which is how the rest of this codebase already works.

## 1.36.2 — 2026-09-03

### Fixed

Four more consequences of 1.36.0's budget split, found by an audit pass over
that release. Splitting the budget into "spend" and "set aside" reached the
Dashboard and not the three other places that state the same figures.

- **The exported report contradicted its own table.** It stated your budget as
  R10 500 directly above a Budget-vs-Actual table listing envelopes that add up
  to R14 500 — in one file, with nothing to explain the gap. This is the
  document that leaves the app, so it now states the whole plan its own table
  shows.
- **"Share of income budgeted" said 41% on two pages and 30% on the Score.**
  Same household, same month. It is the whole plan everywhere now — a rand into
  your emergency fund is as budgeted as a rand of groceries.
- **"% of budget used" said 45% on the Dashboard and 32% on the Budget page.**
  The Budget page was dividing by envelopes nothing can ever fill: savings
  envelopes are funded by transfers, which the budget deliberately does not
  count as spending. It divides by your spending budget now, like the
  Dashboard.
- **Saying `budget: true` on a savings account only half worked.** Your budget
  started counting that account's spending, but "actually free" carried on
  withholding the whole balance — one setting, two answers, on one screen.
- **A weekly or fortnightly service could go silent without being noticed.**
  The "is this still being charged" check still measured every non-annual
  cycle as a month, so a weekly gym could stop for forty days — six missed
  charges — and still read as active.

## 1.36.1 — 2026-09-03

### Fixed

Two regressions introduced by 1.36.0 itself, found by a red-team pass over that
release and reproduced before either was touched. Both had one cause: **a
loader default was read as something the household had said.**

- **A savings-typed everyday account stopped the budget measuring anything.**
  1.36.0 took outgoings from savings and investment accounts out of budget
  spending. But `type: savings` says what kind of account it is, not that its
  money is spoken for — and a high-interest transactional account is an
  ordinary product that carries that word. A household whose only account was
  one saw every category read R0 spent and the whole budget still available,
  with R4 250 already gone. Now only an account you have actually flagged —
  `emergency_fund`, or a savings account with a goal on it — is treated as set
  aside. A bare `type: savings` still comes out of "actually free", where the
  deduction is a visible line you can disagree with, and its spending is still
  labelled on the Dashboard; it no longer disappears from your budget.
- **Money moved between two of your own funds could count as saving.** 1.36.0
  used a transaction's category type to tell a purchase from a transfer. A
  category note with no `type:` line loads as an expense, so an ordinary
  internal transfer that took four days to clear was read as a purchase and
  counted as new saving, inflating the savings rate on your score. Only a type
  you have actually written now counts as you saying so.

## 1.36.0 — 2026-09-03

Everything below came out of a live audit of 1.35.1 run on 2 September 2026,
and every item was reproduced against one seeded household before it was
touched.

### Fixed

- **The Dashboard was counting money that had not moved.** Read on the 2nd,
  September's income included a family gift dated the 28th and its spending
  included gym charges dated the 10th, 17th and 24th. Period figures now stop
  at today, and what is dated later in the period is stated underneath instead
  of folded in. The same as-of now runs through the Accounts change pills, net
  worth, and the Score.
- **"Actually free" was offering your emergency fund.** R41 800 at R1 493 a
  day, sinking funds included, on the same screen as a health card saying you
  had 1.6 months of cover. Money you have flagged as an emergency fund, or that
  sits in a savings or investment account, is now shown as set aside and comes
  out of what is free to spend. Say `budget: true` on such an account if you
  really do spend from it.
- **"Budget remaining" counted envelopes you never meant to spend.** R2 910
  "remaining" was R4 000 of unfilled savings envelopes less R1 090 of grocery
  overspend. Savings and investment envelopes are now stated separately from
  what is left to spend, and a purchase made out of a fund no longer burns the
  grocery budget.
- **Debt interest showed 0%.** A card at 22.25% on R8 000 costs R148 a month;
  against a R35 000 income that is 0.42%, which rounded to "0%" directly above
  the tile's own "R 148 / month". Percentages that would round away to nothing
  now keep the digit that says they are not nothing.
- **Net worth ignored money owed to you.** R2 000 out on loan was absent from
  the total on a card that printed "1 outstanding" in the tile beside it.
- **A missed debt instalment vanished** from "still committed" the day after it
  was due. It stays, marked "was due", until something pays it.
- **Weekly and fortnightly billing cycles exist.** `Services.md` could state
  only `monthly` or `annual`; anything else was quietly stored as `monthly`. A
  weekly R250 gym now records as weekly and the "still committed" figure counts
  every charge left in the period rather than dropping the whole service after
  the first one.
- **Cash on hand now says what it is standing on.** Transactions dated on the
  day a balance was confirmed are treated as already inside that balance —
  which is right, and was silent. On a payday confirmation it looked like the
  salary had been missed.
- **Two figures on one card no longer disagree** about what "income" means, or
  about which day it is. The Accounts hero's headline is the same
  home-currency split every other page uses; a converted total is shown
  separately and labelled as one (see ADR-0004's amendment).
- **A fund purchase can no longer cancel a later deposit** in the savings rate,
  where the two happened weeks apart and the purchase carries a real spending
  category.
- **The README and the setup wizard now say** that opening your `Finances/`
  folder as a vault hides the plugin — Obsidian loads plugins from the vault
  root, so it is an install that looks failed and is not.

### Files

- `Services.md`'s header comment gains the two new cycle names on its next
  save. One comment line; no table, column or cell changes, and existing rows
  round-trip byte for byte.

## 1.35.1 — 2026-09-02

### Fixed

- **Money owed can finally record when you lent it.** The Owed page shows how
  long money has been out under a person's name, and the Dashboard reads the
  age of your oldest loan, both worked out from a Lent date. That column has
  always existed in `Owed Money.md`, and the app read it and wrote it back
  faithfully — but there was no field for it anywhere on the page, and a new
  entry was created with it empty. So unless you edited the markdown by hand
  the date stayed blank, the "out N days" line never appeared, and the
  oldest-loan figure was empty no matter how long someone had owed you. There
  is now a Lent date field beside the due date, and a new entry is stamped with
  today's date, which you can correct in one tap. The due date is still left
  empty, because nothing can guess when money comes back.

## 1.35.0 — 2026-09-02

The follow-on from 1.34.0's calculation audit. Five things it found and did
not fix: four figures that were wrong or claims the app could not support,
and one control that could break its own arithmetic in a single click.

### Changed

- **A split transaction's Excluded box is now a chip that says what it is.**
  On the original row of a split, that checkbox never meant what it means
  everywhere else. On an ordinary row it means "leave this out of my budget",
  which is yours to decide. On a split original it means "the parts have taken
  this over", which is not a preference at all: untick it and every total
  counted the charge twice, silently, from that tap onward. The cell now shows
  how many parts the row was split into, and its only action is to un-split,
  which removes the parts and puts the row back. Nothing reaches disk until
  you press Save, so "Reload from disk" undoes it. The parts keep their own
  ordinary Excluded boxes, because leaving one slice out of your budget is a
  real choice.
- **A split whose parts no longer add up says so on the same chip.** Deleting
  one part of a split leaves its money in no total anywhere, because the
  original is still standing aside for parts that are no longer all there. The
  chip names the gap, and un-splitting is the way back.

### Fixed

- **"Interest this month" claimed you paid none when it simply did not know.**
  A household that listed its debts and left the Rate column empty was told
  its interest was zero, on the Debt page and in a generated report, while the
  health score correctly withheld the same figure as unknown. All three now
  read one rule. With no rate recorded anywhere the figure is withheld and the
  page says a rate would make it knowable. With some rates recorded it shows
  the total it can work out and says how much of your debt that covers. A
  report's per-debt table does the same, so a row with no rate no longer
  reports a monthly interest of zero beside a dash.
- **Money lent in another currency applied no pressure.** The amount was
  shown, but the count of open loans and the age of the oldest one both
  skipped it, so a loan out for over a year sat on the page contributing to
  neither. Neither of those figures is an amount, so there was never a reason
  to leave it out. Both now count every unsettled loan, whatever currency it
  is in, while the money totals stay separated as before.
- **"Largest" asset compared numbers, not worth.** With no exchange rate to go
  on, the tile picked the biggest number, so an item priced in a currency that
  runs many units to the rand beat a house worth several times more. It now
  ranks what you own in your own currency, and names the largest in each other
  currency beside it.
- **A billing cycle the app did not recognise was overwritten.** Typing
  anything other than monthly or annual into a service's Cycle column, or an
  unfamiliar word into a debt's or an owed entry's Status column, was read as
  the default and then written back over your own word on the next save. Your
  text now survives, exactly as an unreadable amount has since 1.34.0. Weekly
  and fortnightly billing still are not calculated, which is
  [issue #33](https://github.com/RuanPienaarCode/budget-vault/issues/33), but
  asking for them no longer erases the request.

## 1.34.0 — 2026-09-02

A calculation audit. Five reviewers each took one slice of the arithmetic —
the foundation (amounts, periods, currency), the budget and spend chain,
savings and net worth, debt and the score, and every page that restates a
figure another page already computes — and derived each number by hand
before reading the code that produced it. Twenty-six of the figures they
checked were wrong, none caught by the guard suite, and most of them in one
family: a currency filter applied to the numerator of a figure and not to
its divisor, or to accounts and not to the other ledgers. Every one below is
now pinned by a test that was red before the fix.

### Fixed

- **The transaction table in the Markdown export and in the Report was one
  cell short.** The header declared nine columns — Currency among them — and
  each row wrote eight, so from Amount onward every value sat under the wrong
  heading: the amount under Currency, "yes" under Amount, the note under
  Excluded. The CSV written by the same click was right. Both files now come
  from one row template, and a test compares a real row against the header.
- **The Report's Debt section added foreign debts as if they were in your
  currency**, and its Savings growth was a percentage of a pool spanning two
  currencies — while the Debt and Savings pages, and the Report's own Net
  Worth section three headings down, had already held them out. The Report
  now takes the same one-currency slice its on-screen twins take and says
  what it left out. Its Net Worth section also prints the disclosure it had
  been computing and never writing, and its Income & Spend section now
  carries the same "account in another currency is not in these figures"
  line the Dashboard hero does. So does the Budget page.
- **The financial health score divided rand by rupiah.** The 1.32.0 fix
  narrowed the accounts it reads to your own currency but not the
  transactions, so every ratio behind the score — months of cover, savings
  rate, consumption share — had a mixed-currency divisor under a one-currency
  numerator. Measured: adding one small foreign holiday account took a score
  from 67 to 22 and "6 months of cover" to 0.04, while the page said the
  account was not in these figures. The score's debt pillar and the money
  card's "of which interest" had the same gap for a foreign debt. All of it
  now filters on the one predicate the period totals already use.
- **A foreign loan you had marked paid was still counted as owed**, forever,
  because the currency branch returned before the settled check ran. Settled
  foreign entries now land in a disclosed "recovered in other currencies"
  bucket.
- **Net worth dropped a foreign house or a foreign mortgage with nothing
  said.** The figure held them out correctly; the disclosure beside it named
  foreign accounts only, on the Dashboard, the Savings page and the Report
  alike. All three now name the net of accounts, assets and debts per
  currency. The Savings composition chart drew those foreign rows as segments
  against a total that excluded them — the bar ran to 115% of its track — and
  the "valued over a year ago" caveat summed euros into a rand figure. Fixed,
  with the Assets page's "share of the total" caveat brought onto the same
  one-currency basis.
- **The Services page added a euro subscription into a rand "Per month"**
  while the Dashboard partitioned the same list. It holds foreign services
  out and names them now.
- **"What's left" on the Dashboard mixed currencies in three places the
  1.32.0 partition missed:** the transactions, income and card rows behind
  the settlement-cycle band, the incoming-salary line and each foreign band's
  own committed figure were one household-wide list. A euro card's spend
  landed in the rand cycle; a euro band's three terms did not add up; a €2 000
  recurring credit was announced as "R 2 000 lands on…". Each currency now
  gets its own three lists. The cash figure's "adds more than one currency"
  caveat, which had kept firing on a figure that no longer mixed anything, is
  measured over the right set.
- **The Dashboard, Report and both exports under-reported an assume-spent
  category that had real spend.** The Budget page took the larger of the
  budgeted amount and what was actually spent; the Dashboard table discarded
  the real spend, printing "on budget" over R1 500 of statement-backed
  overspend. One shared rule now, called by every surface.
- **The Dashboard hero, the trend line, the score and the Report used a
  budget row's stored Type, which goes stale the moment you retype the
  category** — the Budget page had read the live type since 1.28. Retyping
  Bonus from expense to income made the hero say R 5 000 more remained than
  the Budget page did. One predicate now.
- **A transaction whose date was not a real date — the ordinary 2026-13-05
  day/month swap — made its account read as agreeing with its statement.**
  As a plain string it sorted after today, so reconciliation filed it as
  "dated ahead", called the account clean and dropped its money from the
  implied balance. Those rows are now counted, the account shows a "date
  unreadable" state that cannot be dismissed, and the Dashboard says how many
  it left out of the cash figure.
- **The savings-rate pairing rule could cancel a real deposit against an
  unrelated purchase of the same size.** A R5 000 emergency-fund deposit on
  the 1st and a R5 000 pram from the baby fund on the 28th read as one
  internal move; R4 999 flipped the answer by R5 000. Its own comment had
  promised a date test for two releases. Money cannot arrive before it
  leaves: the rule now requires the legs to be in that order, with a short
  allowance for value-dating.
- **A money cell the app could not read was rewritten as 0.00 on the next
  save.** "12 000 R" in Assets.md, "prime + 2" in a debt's rate column — read
  as zero, and then written back as zero, the reader's own text gone. The
  transactions table had kept such cells verbatim since 1.11; the other four
  tables now do the same, and typing a number over one clears it.
- **A valuation date typed into the future read as current.** "Needs a new
  valuation: 0, every value is current" beside a row captioned "valued ahead
  of today". The same hole reconciliation closed in 1.23.1, in a fifth place;
  one shared rule now.
- **The trend chart, the comparison column and the score's "budget used"
  read every account's transactions regardless of currency**, unlike the
  period totals beside them. One filter now.
- **The Dashboard Debt tile said "2 active" over a figure built from one.**
  The caption counted foreign debts the figure had held out.
- **A loan's headline "Total interest" was an instalment times the full
  term, while the schedule drawn beneath it cleared two months early.** R669
  apart on one card for an R11 000, 30-year example. The headline is now read
  off the schedule.
- **Any negative that rounded to nothing printed with a minus sign** —
  "Over by R 0,00" in red on a budget row that was exactly on target.
- **The Tax page's totals row printed your household symbol on figures the
  page had just declared were in the tax authority's currency.**
- **The UK tax year turned over on 1 April, five days early.** It ends on the
  5th; the check tested the month alone.
- **The transactions export stamped "generated" in UTC**, the wrong calendar
  day east of Greenwich, after the Report's stamp was fixed in 1.32.0.
- **Found by the verification pass on the fixes above:** the Report's Debt
  section said a foreign bond was "held" in another currency, an asset's verb
  for money owed — it now says owed, in all twelve languages; the Report's
  JSON dropped its savings caveat on a household whose savings are entirely
  in another currency; and the Savings page still said "matches your
  transactions" over rows it could not date.

## 1.33.0 — 2026-08-30

### Changed

- **Choose how often exchange rates are fetched** — daily, weekly or monthly.
  There was no honest way to add this without first admitting the old
  behaviour: the refresh was gated on the staleness constant, so a plugin
  promising "once a day" asked once a week, and the "this rate is old" badge
  was nearly unreachable online because the refresh fired at exactly the age
  that would have shown it. Two questions, two constants now. `rate_refresh`
  is a new Settings.md key; absent means daily, so nothing changes for a
  vault written before it existed.
- **The Non-essential groups setting is a tick-list**, labelled with the same
  words the Budget page uses, instead of a free-text box that made you retype
  a group you had declared one row above and silently discarded anything it
  did not recognise. The six types that are non-essential whatever the
  setting says are not offered at all.

### Fixed

- **Declaring a group and naming it non-essential in the same visit dropped
  the word.** The tab read Settings.md once on open, so the second field
  validated against the group list from before the first. The section
  redraws when groups change now.

## 1.32.1 — 2026-08-30

### Fixed

- **The description said something that had stopped being true.** It read "no
  account, no server — nothing ever leaves your device", written before
  exchange rates existed and not true once you switch them on. It now says
  what the app actually does: no account, no server, and exchange rates as
  something you can optionally turn on. It also said the interface was in nine
  languages; it is in twelve.
- **Three releases were missing from this file.** 1.31.0, 1.31.1 and 1.32.0
  shipped without an entry here. They are written up below, from the commits,
  rather than left as a gap in a file that claims to record every notable
  change.

No code changed in this release.

## 1.32.0 — 2026-08-30

The rest of the multi-currency work, and the part of it that was not a wrong
number but a missing field.

### Added

- **A debt, an asset, money owed to you or a service can now say which
  currency it is in.** Until now only accounts could. A euro mortgage, a flat
  abroad, a loan to a relative overseas or a dollar-billed subscription had to
  be typed as though it were in your own currency — and then every total,
  ratio and payoff schedule built on it was quietly wrong, with no way for you
  to say otherwise. Each of those four pages now has a Currency field. Leave
  it blank and nothing changes: blank means your own currency, which is what
  every file already on your disk says by saying nothing, and the new column
  is not written into a file until something in it uses one.
- **Exchange rates now actually do something.** The setting and the wizard
  question shipped in 1.30.0 with nothing behind them — switching it on
  changed no figure on any screen. It does now: with rates on, the Accounts
  headline is a single total in your own currency, and it never appears
  without saying what was converted and the date the rates are for. A rate
  more than a week old says so. Off by default, and off means no network
  requests at all.

### Fixed

- **Importing a statement in any currency.** 1.30.0 widened a list of about
  twenty currency symbols, which fixes twenty and leaves the twenty-first
  failing the same silent way. Any currency symbol or code is read now, at
  either end of the cell — "Rp 1.500.000", "1234.56 ZAR", "1 234,56 €",
  "zł 99,00", "1,200円".
- **A statement whose amounts mixed grouped and ungrouped thousands.** On a
  real Indonesian export, "Rp -1.500.000" read correctly as -1500000 while
  "Rp -250.000" read as -250 — off by a thousand, in the same column, with
  nothing on screen to say so. What "1.500" means is now decided once per
  file rather than once per cell.
- **Statements headed in your own language.** "Tanggal, Keterangan, Jumlah"
  matched nothing and went to the manual column mapper. Column names are
  recognised in every language the app speaks, and debit/credit columns with
  the currency in their heading ("Debit (IDR)") are found too.
- **The Services page claimed price changes that never happened.** A
  subscription listed at R199 and really billed $15.99 on a dollar card showed
  a green "really R 16" — a 92% price cut, asserted as fact. Price is only
  compared against charges in your own currency now.
- **The Tax page put your currency on SARS's figures.** A household budgeting
  in another currency saw the R23 800 interest exemption printed in that
  currency and compared against it. Tax figures are in rand; the page says so
  when your budget is not.
- **The Loans page contradicted itself** — transfer duty and the fee caps are
  rand amounts fixed by regulation, printed in the household's symbol directly
  above a note quoting them in rand.
- **A hand-edited unknown country gave you two countries at once** — the full
  SARS checklist on one page and a generic loan profile on another.
- **A stale figure in the seeded tax checklist** — it said R36 000 where the
  page above it said R46 000, and it was written into your own vault.
- **"What's left to spend" is now one card per currency.** It was adding cash
  in one currency against commitments in another; on a two-currency vault it
  could read thirty times too high.
- Smaller: the Debt page's payment bars and debt-to-income ratio, the import
  preview, the "What's counted" table, the staleness note, and the Score page
  — which now says which accounts its ratios could not include.

## 1.31.1 — 2026-08-29

### Fixed

- The currency repairs below, released. The Savings page, the Dashboard
  tiles, the Report and both exported formats stopped stating figures that
  added unlike currencies together.

## 1.31.0 — 2026-08-29

### Added

- **Português, हिन्दी and Bahasa Indonesia** — the interface now reads in
  twelve languages.
- **More currency symbols in the setup wizard** — ₹, Rp and R$ join rand,
  dollar, euro and pound, so a new vault can pick its own without typing it in.

## 1.30.0 — 2026-08-29

Issue [#28](https://github.com/RuanPienaarCode/budget-vault/issues/28) reported
one wrong figure on the Accounts page. Fixing it prompted a full audit of how
this app handles a household that holds money in more than one currency, and
the audit found the same defect on almost every other page. This release is
that repair.

The rule, everywhere now: **your own currency is added up, and money in any
other currency is shown beside it in its own symbol, never folded in and never
silently dropped.** Nothing is converted — there is still no exchange rate
stored anywhere in your vault unless you switch one on (see below).

### Fixed

- **Savings page figures were wrong, and said nothing.** Net worth read
  "Rp 6 203 956" where the Accounts page read "Rp 6 200 000" for the same
  accounts. The growth rate was worse: "+11,2% on Rp 903 000 put in", where
  that 903 000 was Rp 900 000 and ¥ 3 000 added together — a percentage of an
  amount that does not exist. Every per-account figure was also printed with
  the household's symbol, so a ¥ balance appeared as "Rp 3 956,00".
- **The Dashboard was counting foreign spending as your own.** Currency never
  reached transactions at all, so a Rp 1 500 000 lunch and a R 3 000 grocery
  shop were the same number. On a two-currency vault the hero read
  "−R 1 499 000" where R 1 000 was actually left, and the Groceries budget row
  read "spent R 1 503 000" of R 4 000. The donut, the trend line and the
  month-on-month comparison were all built on the same figure.
- **The health tile inverted its own verdict.** Months of cover is a ratio,
  and a ratio built from two currencies does not merely overstate — it flips.
  A household with 6.7 months of cover was shown "0.0 months" in red, and the
  overall score fell 26 points.
- **A statement that was not in rand could not be imported at all.** "Rp
  1.500.000" could not be read, so every row was counted as "skipped" — an
  Indonesian or Chinese statement imported nothing and never said why. ¥, ₹,
  R$, kr, CHF, zł and ₩ are now read too, and a file headed "Amount (EUR)" is
  detected the same way "Amount (ZAR)" always was.
- **Exported files could not be interpreted later.** The CSV put two
  currencies in one Amount column with nothing to tell them apart, so summing
  that column gave a figure in no currency at all. There is now a Currency
  column beside it. The exported Markdown stamped every row with the household
  symbol — "R -900.00" on a €900 charge — and totalled across currencies; each
  row now prints in its own currency and the totals say what they leave out.
- **The Report said nothing about any of it.** It is the one document meant to
  leave the app and be read by someone else, and it was the only place with no
  caveat at all. Its JSON declared a single currency and then carried rows in
  another; every row now carries its own.
- **The Accounts ring and the "Whose it is" rows** — the original #28 fix,
  released as 1.29.1 and included here.

### Added

- **Exchange rates, off by default.** If you do hold money in more than one
  currency, the setup wizard now asks — on its own screen, with "no" offered
  first — whether you want daily rates fetched so those accounts can be added
  into your totals. It is also a setting you can change at any time.

  This is the only thing in the plugin that uses the internet. It sends a
  three-letter currency code and nothing else: no balances, no account names,
  nothing about your vault. The rates are saved as an ordinary note in your
  budget folder that you can read, edit or delete, and every converted figure
  is printed with the date its rate is for — a rate more than a week old says
  so. Leave it off and the plugin makes no network requests, exactly as before.

- **`currency_code` on an account**, for the same feature. Your `currency:` is
  still the symbol that gets printed; the code says which currency that symbol
  means, because "$" alone could be four different ones.

### Still to come

Debts, assets, money owed to you and services cannot record a currency at all,
so a foreign loan or an overseas property still has to be entered in your own
currency. The "left to spend" card, the Services price-drift flag and the Tax
page's SARS thresholds also still assume a single currency. These are tracked
and are next.

## 1.29.1 — 2026-08-29

### Fixed

- **The Accounts ring stopped adding unlike currencies together.** On a
  household set to one currency with an account held in another, the "Where
  it sits" donut summed both into one figure — so its centre read
  "Rp 5 203 956" while the headline directly above it read "Rp 5 200 000",
  the same accounts, two different totals. The ring, its legend and the
  "Whose it is" owner rows now follow the rule the headline and the table
  have used since 1.28: the household's own currency is added up, and every
  other currency is stated beside it in its own symbol, never converted and
  never folded in. A group or an owner holding nothing but foreign money is
  listed with its own totals named rather than dropped. Reported in
  [#28](https://github.com/RuanPienaarCode/budget-vault/issues/28).

  The Dashboard's Net worth, Savings and "left to spend" figures still add
  unlike currencies and say so; they are tracked separately.

## 1.29.0 — 2026-08-29

An audit of the Report feature — three independent review passes plus a
live click-through — found the report could state things that were not
true, and could promise more safety than it delivered. This release is
the fix.

### Fixed

- **"Last 3 months" could report one month.** The period buttons on the
  Report page and the period arrows in the header were answering to two
  different clocks, so the range you picked was not always the range you
  got. All three buttons now mean what they say, and the header arrows
  are hidden on the Report page so there is only one place to choose a
  period.
- **Spend by category no longer hides the gap.** If some of your spending
  has no category, the table used to show only the categorised part and
  still call it 100%. It now says how much was left out, and marks a
  category whose file no longer exists instead of listing it as an
  ordinary one.
- **Budget vs actual tells income apart from spending.** Earning more
  than you planned used to read as a negative "Remaining", exactly like
  overspending. There is now a Type column, and rows keep the same order
  the Budget page uses.
- **Savings growth stops quietly dropping accounts.** An account you have
  drawn down more than you put in was left out of the growth rate with
  no mention, while the Savings page said so plainly. Both pages now use
  one shared calculation, and the report says the same thing the page
  does.

### Changed

- **The report says what it is.** Every generated report now carries a
  line saying it is not financial advice and to confirm anything
  important with a professional — placed so it travels with the file and
  with anything you copy out of it. The financial health score comes
  with a short note on what it actually measures.
- **"Summary only" describes itself honestly.** It used to say it was
  "safe to hand to an advisor". It now says what it really contains — no
  individual transactions, but still your category names, totals, debts
  and net worth — so you can decide that for yourself.
- **The README says where reports are written.** `Reports/` and
  `Exports/` sit beside your budget folder rather than inside it, which
  the "Where your data lives" section had never mentioned.
- **The report folder refuses to write into your budget data.** Pointing
  it at a folder the plugin manages — Categories, Accounts, Budgets and
  the rest — used to write a report there that was then read back as
  budget data, so a report could turn up as a category in every picker.
  The page now says so and stops you before you create it.
- **An empty vault no longer invents a year of history.** A brand-new
  vault asked for twelve months produced twelve months of zeroes. It now
  reports only what it has — which also fixes the same behaviour in the
  Dashboard's trend chart.
- **The generated time is your time.** It was stamped in UTC while every
  other date in the app is local, so for some time zones a report made in
  the morning was stamped the previous evening.
- **The report file keeps its name in every language.** The filename used
  a translated word, so switching language produced a second file for the
  same period instead of replacing the first.
- **Percentages agree with themselves.** The spend-by-category percentages
  and the savings growth rate are now worked out once and shared by both
  the readable and the data version of the report. If you have more than
  eight spending categories, the report says why its percentages can look
  different from the Dashboard's donut.
- **A renamed category is flagged, not silently split.** Over a long
  window, a category renamed partway through appears as two rows. The
  report cannot tell a rename from a deletion, so it now marks the row
  and says so rather than quietly reporting a smaller total.

### Internal

- The Report page's styling moved out of the markup into the stylesheet,
  so themes and CSS snippets can restyle it.

## 1.28.1 — 2026-08-28

### Fixed

- **Create report looked dead — it wasn't.** Every created report landed
  correctly on disk, but the page read it back from the wrong folder root
  (inside the Budget folder instead of the vault root), so the result panel
  with Open and Copy never appeared and the success toast faded before most
  people saw it. The read path now uses the same root the write uses, a
  round-trip test pins the two together, and any failure now shows an error
  message instead of doing nothing.

### Added

- **Copy report without creating a file.** A Copy report button next to
  Create builds the report in memory and puts paste-ready Markdown straight
  on the clipboard — nothing written to the vault.
- **Open report folder.** The result panel can reveal the Reports folder in
  Obsidian's file explorer (or open the report itself when the explorer is
  turned off).
- **Generate report from the top bar.** A report icon next to Import jumps
  straight to the Report page, and appears only once the vault is loaded.

### Changed

- **Report moved down the side menu.** It now lives with the tools, next to
  Import CSV, rather than among the main pages.

## 1.28.0 — 2026-08-28

### Added

- **A Report page, one tap from Transactions.** A new Report button beside
  Export opens a page where you pick the period (this month, last 3 or last
  12 months), choose a summary or full transaction detail, and pick Markdown
  and/or JSON output — with the file name shown before you create anything.
  Create report writes the file(s) into your Reports folder.
- **Share it your way.** After creating, the page offers *Open report* (from
  the opened note, your device's share menu reaches mail, WhatsApp or a
  financial advisor, and desktop Obsidian can export it to PDF) and *Copy
  for AI* / *Copy JSON* — paste-ready output for dropping straight into an
  AI chat as context.
- **The report can never disagree with the app.** Every figure — income vs
  spend, category breakdown, budgets vs actuals, savings growth, debts, net
  worth, health score — is read from the same functions the Dashboard draws
  from, and the Markdown and JSON outputs are two renderings of one computed
  result, pinned together by a test.

## 1.27.0 — 2026-08-26

### Changed

- **The Debt-free headline stops moving when you play.** The headline now
  reads only what is recorded — your payments and standing extras — and the
  payoff planner's what-if carries its own line inside the planner card
  ("With this extra: debt-free Jun 2028"), so a sandbox experiment can never
  rewrite the page's answer.
- **"Growth" now means only what the money made on its own.** A salary, a
  client payment or a payout landing straight in a savings account counts as
  money you put in, not growth. Interest still counts as growth — mark the
  category with `interest: true` at the top of its file (the Interest income
  category is the usual one).
- **Caveats open on tap.** The small notes that only appeared when hovering a
  mouse — the interest column's explanation, the Savings page's account-file
  notes, the Accounts reconciliation lines — are now buttons that expand
  inline, so phones see them too.
- **Totals stop mixing currencies.** The Accounts page sums only your main
  currency and shows the rest beside it in their own symbols ("plus € 640
  held in other currencies, not converted") — never folded into one number.
- **"Budget used this period" says which window it is**, now that the score
  above it averages six.

## 1.26.4 — 2026-08-26

### Changed

- **The words now say what the numbers mean.** A copy pass over the Dashboard,
  Score, Debt, Savings & Investments, Assets and Accounts pages for readers
  without a finance background: "earmarked" is now "set aside", "allocated" is
  "of income budgeted", balances that "drifted" now simply "don't match", what
  transactions "imply" they now "add up to", debt "instalments" are
  "repayments", and the reconciler stops introducing itself by name. The two
  interest figures on the Debt page stop sharing one label — the lifetime one
  is "Total interest", and the column is "Interest still to pay" in words
  rather than a hover note phones cannot see. Nine languages where the old
  wording had the same problem; a handful of languages already said it plainly
  and kept their words.
- **"1 accounts" is now "1 account".**

## 1.26.3 — 2026-08-25

### Changed

- **The dashboard tiles say they are averages too.** "26% of income saved" and
  "4% of income to debt interest" leaned on the small "averaged over your last
  periods" line above them; the tiles now carry it themselves — "of income
  saved on average" — and the Score page's debt line drops its "Now:" for the
  same averaging language the saving line already uses. All nine languages.
- **The plugin description says nine languages**, which has been true since
  isiXhosa and isiZulu landed, instead of seven.

## 1.26.2 — 2026-08-25

### Changed

- **The saving line owns up to being an average.** "Now: 26% of income saved ·
  R 13 474 a month" was a six-period trailing average wearing the present
  tense — a one-off windfall (a UIF payout, an insurance claim) landing in a
  savings account read as today's saving habit. The rule is deliberate and
  unchanged; the line now says it averages recent periods and that one-off
  windfalls count and fade as they age out. All nine languages.

### Fixed

- **The printed figures add up, and 100% never hides which side of the line
  you are on.** Percentage labels across the Budget page, the Dashboard and
  the Score page now come from one largest-remainder rule, so a set of parts
  always sums to what the whole says, and a value a fraction short of (or
  past) a threshold no longer rounds into looking exactly on it.

## 1.26.1 — 2026-08-25

### Fixed

- **Typing 0 into "Total invested" no longer disappears on the next save.**
  Zero is a real baseline — an account opened empty and funded entirely by
  transfer — and the maths has honoured it for a while. But saving any other
  field on that account (a new owner, a renamed institution) silently deleted
  the key from the file, and the growth figure went from a real number to
  nothing with no message. This is the same bug `starting_amount` had, fixed
  the same way, and this time a test stands guard over both save paths.

- **A savings account typed `Savings` instead of `savings` now counts
  everywhere, not just in some places.** The score's ring folded the case;
  the "Where the money went" card on the same screen did not — so one capital
  letter in a note's frontmatter could make the ring count a contribution the
  card reported as R0. Both now read the type the same way.

- **Growth now shows for accounts measured from a starting amount.** An
  investment set up the recommended way — a starting amount and an inception
  date, no running total — had its growth computed and then hidden, because
  the display only checked for the running total. The gate now asks the right
  question: is there a real figure to show?

- **"+0% growth" is no longer claimed where no honest percentage exists.**
  When withdrawals exceed what went in, a percentage against that base is
  noise, and the maths refuses to state one — but the Accounts page was
  quietly substituting 0%. It now shows a dash, like everywhere else that
  declines to guess.

- **Break-even totals no longer show "−R0,00".** A group or owner whose
  balances cancel to zero could leave a trillionth-of-a-cent float remainder
  that rendered as negative zero in warning red — on the ring, the table's
  group totals, and the owner split. All three now round to the cent and
  collapse the sign, the same rule the net-worth figure has always used.

- **Small edit-form honesty fixes.** A starting amount of 0 stays visible in
  the edit form instead of vanishing from it; fixing an unreadable balance no
  longer pre-fills "0.00" (one reflexive Enter used to overwrite the original
  text the app had carefully preserved).

- **Two messages that only spoke English now speak all nine languages** (the
  "account updated" and "account created" toasts), and the Dashboard's
  emergency tile now distinguishes "no spending history yet" from "no
  essential spending recorded" instead of blaming missing income history for
  both.

## 1.26.0 — 2026-08-25

### Fixed

- **Your savings rate could change because of how fast your bank settles a
  transfer.** Money moved between your own accounts shows up as two rows, and
  the two do not always land on the same day. Whether they counted as one
  movement or two was decided by a three-day window, and that window set real
  figures: R3 000 moved from a cheque account into a pot read as nothing when
  the legs landed within three days and as R3 000 when they landed four apart.
  Two households doing exactly the same thing got different scores because of
  their banks.

  It ran both ways. Money shuffled between two of your own savings accounts was
  counted as brand-new saving as soon as its legs fell outside the window — the
  same rand, in a different pot, reading as money set aside. The same window
  decided spending too, so a card settled slowly could put one rand into your
  living costs twice and quietly lower the months of cover you were shown.

  One rule replaces it, and it never looks at a calendar: money arriving in a
  savings account is a move if the matching amount left another of your savings
  accounts, and saving if it came from anywhere else.

- **A R40 000 payment that was received and put away was not counted as
  saving.** The old rule dropped it to stop the rate sitting on "a base the
  household never earned" — but that base always did include it. Income is
  built without reference to the excluded flag, so the money was in the
  denominator the whole time and only the numerator was missing it. It now
  counts on both sides, which is what actually happened: the money came in and
  it was put away.

  On the vault this was found on, saving read R5 008 a month and now reads
  R13 474.

- **Two pages disagreed about how much of your income the budget had claimed.**
  The Dashboard said 100% allocated and the Score page said 102%, from the same
  files on the same day. One measured the budget against the income the budget
  states; the other against the income that had landed so far, which part-way
  through a period is a part-month figure that drifts daily.

- **Two cards on the Score page disagreed about what "saved" means.** "Where
  the money went" reported R4 270 saved in a period whose only movement was
  R4 270 travelling from a baby fund into an emergency fund, while the ring
  directly above it counted that as nothing. The card showed money arriving in
  a savings account; the ring showed money arriving from OUTSIDE your savings.
  Both now read the same rule. They still cover different windows — one period
  against six — and each says so.

### Known

- **Money refunded into a savings account counts as saving.** If a fund pays
  for something and the money comes back, the return reads as money set aside.
  This is the cost of counting what arrives and ignoring what leaves — the same
  choice that stops a sinking fund doing its job from looking like a failure to
  save. Every rule tried against real data that caught refunds also threw away
  genuine saving, so it is left visible rather than half-fixed.

## 1.25.0 — 2026-08-25

### Fixed

- **A household with no recorded income was told its finances were perfect.**
  Four of the five things the score measures — saving, spending, debt and net
  worth — are shares of what you earn, so with no income recorded they all go
  unmeasurable at once. The score then quietly rescaled itself over the one
  survivor, your emergency cover, and a healthy fund against a modest rent is
  full marks on that one measure. The result was a score of 100 out of 100 for
  a household living off its capital with nothing coming in.

  Worse, it ran the wrong way round: the same household, same R500 000 put by
  and same R14 000 rent, scored 70 while earning R40 000 a month and 100 while
  earning nothing. Losing your income raised your score.

  Rescaling is right when a measure genuinely does not apply — a household with
  no debts should not be marked down for debt it does not have. It is wrong
  when the measure is missing because something is. The score now reports only
  when the measures it can take cover at least half of what it weighs: no
  income leaves a quarter and reports nothing, no debts leaves four fifths and
  scores exactly as before.

- **The Score page no longer tells you to add history you already have.** When
  there was no score it said "Not enough history yet" whatever the reason. A
  household with six months of statements and no categorised income was sent
  looking for periods it already had. The page now names the real reason and
  what to do about it, in all nine languages.

### Known

- **Your savings rate can move with how quickly your bank settles a transfer.**
  Where the two sides of a transfer between your own accounts land more than a
  few days apart, the money can be counted as fresh saving rather than
  recognised as a move. The same household saving the same amount reads one way
  on an instant transfer and another on a slow one.

  It is not fixed in this release, and deliberately so. Telling a genuine
  deposit apart from a payment merely passing through needs to know where the
  money came from, which your files do not currently record — and the two
  obvious shortcuts both throw away real saving. Two of them were written,
  tested against real data, and reverted rather than shipped. The behaviour is
  now pinned by a test so it cannot drift while the proper fix is designed.

## 1.24.0 — 2026-08-25

### Added

- **The interface now speaks isiXhosa and isiZulu.** Two more of South Africa's
  home languages, bringing the total to nine. Pick either under Settings →
  Budget Vault → Language, or in the setup wizard. As with every other language,
  this is independent of Country: living somewhere does not decide what you want
  to read, and your own budget text — category names, notes, account names — is
  never translated.

  Both tables carry all 845 interface strings, so nothing falls back to English
  on a translated page. Day-of-month reads the way the languages actually build
  it — "ngomhla we-25" rather than a bare English "25th" dropped into a Nguni
  sentence — and every sentence carrying a count is written out in full per
  form, because the plural of a noun here is a changed class prefix rather than
  a suffix.

  These two translations are machine-assisted and have not yet been read by
  first-language speakers. The everyday wording is sound; the financial
  vocabulary is the part most worth a native reader's eye. Corrections are
  welcome through Settings → Send feedback.

- **You can mark a category as a fixed bill.** Rent, medical aid, the debit
  orders — the things you cannot stop paying this month. There is a toggle on
  each Budget row and a field when you create a category. Until now this could
  only be set by hand-editing the category file, which is why the "Committed &
  fixed bills" band read R0 for households that plainly had fixed bills — and
  why a third of the Spending part of your score had nothing to work with.

  Creating a category and immediately toggling it also works now. It did not
  before: a newly created category was missing the link to its own file, which
  silently broke the "assume spent" toggle in the same way.

### Fixed

- **Your savings rate, your living costs and your fixed-bill share were being
  measured against a different set of transactions than each other.** Your
  vault supports two honest readings of the same money: one that counts only
  what your budget covers, and one that counts everything that moved through
  the household. They can differ by a lot — on the vault this was checked
  against, about R16 000 a month.

  Each reading is fine on its own. The problem was mixing them inside a single
  percentage: the savings rate was dividing household saving by budget income,
  which made it read 11.3% when every consistent way of working it out gives
  about 9%. The giveaway had been on screen for a while — "essential spending"
  was coming out HIGHER than total living costs, which cannot happen, since
  essential is a subset of it.

  Every share of income is now worked out from the same set of transactions,
  with one deliberate exception: **"budget used" still compares your spending
  to your plan**, and a plan only ever covered what was in the budget.

- **Spending a fund you built on purpose is no longer counted against your
  savings rate**, and money moving between your own accounts is no longer
  counted as new saving. Both were wrong in opposite directions, and both are
  now decided by whether a matching leg exists somewhere else in your vault
  rather than by guessing from a label.

### Internal

- A new guard suite asks the blunt questions the others never did: can
  essential spending exceed total spending, can a share of income come out
  negative, does a fund spending itself read as a failure to save. Three
  releases in a row shipped a figure that was internally consistent and simply
  wrong, each time past a fully green test suite — because every existing test
  checks that a number is worked out the same way in two places, and none
  checked whether the definition was right. 107 suites in total.

## 1.23.3 — 2026-08-25

### Fixed

- **Your savings score could read zero while you were saving well.** 1.23.1
  started subtracting what came out of savings from what went in. That is right
  for money shuffled between your own accounts and wrong for a sinking fund: if
  you save into a car fund and then service the car, spending it is the fund
  working, not a failure to save. On one household it wiped out R12 022 a month
  of real spending against R13 474 a month of real saving and reported nothing
  saved at all.

  The rate now counts money arriving in your savings from outside it, and
  ignores money moving between your own savings accounts in either direction. A
  transfer is recognised by its matching pair — the same amount leaving another
  savings account within a few days — so it no longer counts twice, while
  spending a fund you built on purpose no longer counts against you.

  Money paid in and spent straight back out in the same window does still
  count, because nothing in your files separates that from drawing on a fund
  you built last year. The Savings page tells that story properly.

- **Two numbers on the Dashboard were labelled almost identically.** "Remaining
  this period" is how much BUDGET is left; the card right below it is how much
  MONEY is left. They can differ enormously — R12 000 against R400 — and the
  first is the one people act on. They now read "Budget remaining this period"
  and "Money left this period".

- **"Essential spending" is now explained where it is used.** It decides the
  largest part of your score and appeared nowhere on screen; the page now says
  what counts as essential and what yours averages a month.

- **Clearing a budget row and deleting a category everywhere looked the same.**
  Two icon buttons side by side, told apart only by a hover tooltip — which
  does not exist on a phone. Different icons now, and the column is labelled.

- **A new period says so.** When a period rolls over, the Budget page now names
  what the previous one held and offers to copy it, instead of showing a full
  list of categories at zero that looks exactly like a saved budget.

- **Savings goals and growth no longer tell you to edit a file.** Both pointed
  at a setting that has had a proper field for a long time; they now point at
  the field, with a button to get there.

- **A credit card entered as both an account and a debt is now flagged on the
  two pages that invite it** — Accounts and Debt — not only on the two that
  merely mention it.

- **A brand-new vault no longer shows an empty ring under a R0,00 heading**, two
  health tiles that looked like links now are, and several error messages that
  named a problem now say what to do about it.


## 1.23.2 — 2026-08-24

Six new kinds of test were added after the 1.23.0 audit, and they immediately
found nine more real problems — two of them in the audit's own fixes. All are
below.

### Fixed

- **A balance date typed in the future could still silence an account.** 1.23.1
  fixed two of the three places this was read; the third was missed, so an
  account with a typo'd year could still report "agrees with your transactions"
  and quietly drop off the list of accounts wanting a look.

- **Savings and investment accounts were still missed if their type was
  capitalised** — on the Savings page's own tiles, in the saving part of your
  score, and in the colours of the net-worth breakdown. Only the Dashboard had
  been fixed. An account written `type: Savings` counted toward your net worth
  while showing as nothing on the savings tile beside it.

- **A household that had just paid off everything still saw four zeros.** The
  congratulatory panel only appeared when no debt had ever been recorded, not
  when every recorded debt was settled. Those are different things and now read
  differently — the second one is an achievement.

- **An impossible date like 30 February produced a real-looking projection.**
  The debt page's "the schedule says…" line checked only that a date was
  shaped right, not that it existed, and then measured elapsed time from it.

- **"Budget used" was two different figures on one screen.** The one in your
  score averages six periods; the one on the money-flow card is this period
  only. That difference is deliberate and now says so — but they were also
  measuring different things, counting money moved into savings as spending in
  one and not the other. They no longer disagree about that.

- **A refund could inflate "Total spent".** For a category marked "assume
  spent", a refund bigger than the month's spending pushed the total UP instead
  of leaving it alone — R1 700 reported on a R1 000 budget the table itself
  showed at R1 000.

- **The money-flow bands could round to 102%** on a perfectly ordinary month.
  The check that decides how to round them could be tipped by a rounding error
  far too small to see, sending a normal month down the path meant for months
  that overspend. Introduced by 1.23.0's fix for the same symptom.

- **Category types showed as internal words.** "expense", "housing" and the
  rest appeared as-is in the budget table, though translations for them already
  existed in every language.

- **Three messages said "period(s)" and "row(s)".** They now say "period" or
  "periods" as appropriate, in all seven languages. Two of the three were
  introduced by 1.23.0.

- **The accounts ring now says how much it left out** when every group is
  overdrawn, instead of only naming which ones.

### Internal

- The guard suite goes from 78 to 103 files. The new ones check that one word
  means one thing across pages, that figures on different pages still reconcile,
  that no chart can draw outside its own frame, that 36 awkward vault shapes
  render sensibly on all 15 pages, that a blank field is never quietly read as
  a zero, and that no untranslated text or raw placeholder reaches the screen in
  any language. Most were written to fail against the old behaviour first.


## 1.23.1 — 2026-08-24

### Fixed

- **Your savings rate could read as a negative share of your income.** 1.23.0
  started subtracting what you took out of savings from what you put in, which
  was the right idea and the wrong sum. Money arriving in a savings account
  under an income-typed category — a reimbursement, a refund, interest — was
  being set aside as "growth" and left out of the total, while every rand that
  left was counted in full. So the inflow could vanish from the very figure the
  outflow was subtracted from.

  On one real month that meant the page reported R16 684 taken out of savings
  when R23 316 had gone in. The rate now counts everything that arrived against
  everything that left.

- **And a window where more came out than went in now says so in words.** It is
  a real thing to report, but not as "-19% of income saved" — nobody can save a
  negative share of their income. The figure reads 0% and the line beneath it
  says which way the money actually went. The score was already 0 for that case
  and has not changed.

- **Confetti is for a strong score, not for any finished part.** It used to
  fire whenever any single part hit full marks — and a household with no debts
  recorded gets full marks on interest by default, so a page that was otherwise
  all gaps still got a shower.

## 1.23.0 — 2026-08-24

A wide correctness pass. Every figure on the Dashboard, Budget, Score, Debt,
Assets, Savings and Accounts pages was re-derived and checked against the
module it claims to come from. All of the below shipped green through the
existing guard suites — the maths was never hard, nothing was asking these
particular questions — so each one now has a test that fails without its fix.

### Fixed

- **A household with no recognised income scored 100 out of 100, "Strong".**
  Budget adherence was the one part of the score not gated on income, so when
  every other part went unmeasurable it inherited the whole 100 on its own. A
  vault whose salary sat under a mistyped category name, or arrived in an
  account marked as not part of the budget, was congratulated while overdrawn.
  Nothing measurable now means no score at all, which is the honest answer.

- **Debt with no interest rate recorded earned full marks, under the words
  "Nothing is lost to interest."** A blank `Rate` cell was read as a rate of
  zero rather than as an unanswered question — the same distinction the score
  already drew for a blank `Payment`, never carried across to `Rate`. Debts
  with no rate now count as unmeasured, and both the Dashboard tile and the
  Score page say so instead of implying the debt is free.

- **A rate written as `18.5%` was read as zero, then overwritten with `0.00`.**
  The column is headed `Rate` and the file describes it as a percentage, so
  typing the percent sign is the obvious thing to do. It now parses, and the
  interest, payoff date and score that depend on it are right.

- **Updating a balance never checked it against your transactions, then said it
  matched them.** The one screen where a real bank figure enters the vault took
  the number, stamped today, and compared nothing — after which the account
  reported "This figure matches your transactions", which was untrue by
  construction whenever it did not. It now shows what your transactions imply
  before you type, asks which date the figure was true on, and says plainly
  when the two disagree. You can still save whatever you typed: the app argues,
  it does not correct.

- **Accepting a drift buried every transaction between the last one counted and
  today.** Confirming on the 24th when the newest row was the 20th made rows
  dated the 21st to the 24th unreachable for ever, so a statement imported
  later was silently never folded in. The confirmation is now dated by the rows
  it actually absorbed.

- **A balance date typed in the future silenced the account completely.** A year
  slip put every real transaction behind the confirmation window, so the
  account went green and dropped out of the attention list over real spending.
  A date the vault has not reached is now treated as no date at all.

- **Money out and straight back was reported as a disagreement.** Two
  transactions that cancel each other produced "2 transactions imply
  R1 000,00, not R1 000,00", and sorted above accounts that genuinely needed
  looking at.

- **The "arriving soon" line spent your salary twice.** When a credit card is
  settled monthly, the card's own band is already funded by that salary — and
  the line below added it to your free cash a second time, overstating what is
  safe to spend by the whole card balance. With R13 000 free, an R18 000 card
  and a R20 000 salary it read R33 000; the answer is R15 000.

- **The savings growth chart hid most of its own history.** The plot was scaled
  to its final point, so a fund that peaked before a large withdrawal drew
  everything above that closing figure off the top of the chart and discarded
  it — on one real shape, 31 of 44 months were invisible. That chart has no
  vertical axis, so nothing on screen revealed it.

- **Bands on "Where the money went" could be drawn off the bottom of the
  chart.** In any period that spent more than it earned the bands come to more
  than 100% of income — which is true, and worth saying — but they were laid
  out as though they always summed to exactly 100, pushing real bands and their
  labels outside the picture. The percentages are unchanged; the drawing now
  fits them.

- **Finishing setup with no categories selected landed on "Budget folder not
  found".** One second after "Budget folder created — welcome!", and the error
  was not even true: the folder was there, and empty. The wizard now asks for
  at least one category, and a newly created budget opens on the Budgets page —
  which already lists every category you just chose — rather than on a
  dashboard with nothing on it yet.

#### One figure, one rule

Several numbers were being worked out two different ways in two different
places, so the same thing could read differently depending on which page you
were on. Each of these now has a single definition.

- **"Growth" meant two different things.** Savings & Investments worked out
  what an account had actually earned; the Accounts drawer used an older rule
  that counts every deposit you have made since as growth. The same account
  could read R8 000 on one page and R68 000 on the other, one click apart.
  Accounts now uses the same figure the Savings page does.

- **Marking a category "assume spent" double-counted it if it also had
  transactions.** The assumption was added on top of the real spending rather
  than covering the gap, so a R4 000 grocery budget with R3 000 actually spent
  reported R7 000 and "175% of budget used". It now counts the shortfall only.

- **A category's type was read from the budget file on one page and from the
  category file on another.** Since correcting a category means editing its
  file, the budget file's copy went permanently stale — one row could read
  −R5 000 on the Budget page and +R5 000 on the Dashboard.

- **Savings and investment accounts were missed if their type was capitalised.**
  `type: Savings` counted toward net worth but not toward the savings tile
  beside it, so a household holding R85 000 saw R5 000.

- **The emergency-fund figure divided by the wrong thing.** It counted every
  account's earmarked money, but measured your essential spending only from
  accounts inside the budget — so bills paid from a joint account marked "not
  in budget" vanished from the divisor. A household with two months of cover
  was told it had six, and given full marks for it.

- **"Budget used" divided by periods that never had a budget.** Start budgeting
  partway through the window and the figure read 273% for a household that was
  9% under budget.

- **Money moved into savings was counted as both spending and saving** on the
  "Where the money went" chart, drawing the same rand twice.

- **The tax page printed money in a different format from every other page** —
  and took its currency symbol from your country rather than your chosen
  currency, so a household using dollars saw rands there and dollars elsewhere.

#### Numbers that were wrong, or wrongly presented

- **A rate cell containing a percent sign is now read properly**, and 0% loans
  no longer report a small negative "total interest" from rounding.
- **A negative "owed to you" entry no longer eats the Recovered total.**
- **The Accounts ring** now says when it spans more than one currency, states
  what it left out of its centre figure, and explains itself instead of drawing
  an empty card when every group is overdrawn.
- **An unreadable balance** (`TBC`, `about 15 000`) is shown as unreadable
  rather than silently counted as R0,00 in five different totals.
- **Money belonging to one account** is printed in that account's own currency
  in six more places that were using the household symbol.
- **Percentages that must add to 100 now do**, on the net-worth breakdown and
  the donut's money column as well as the slices.
- **The trend chart no longer draws a drop to zero** across months you never
  imported, and marks the period still in progress instead of showing it as a
  finished one.
- **Spending in a category with no budget** now shows as over budget instead of
  a blank cell that read as "nothing to report".
- **The "left to spend" sum adds up.** Its terms were each rounded separately,
  so the arithmetic on screen could be out by a rand.
- **Assets:** "Unvalued" counted things that had a value but an old one, and is
  now "Needs a new valuation"; a valuation exactly 18 months old no longer
  jumps to "2 years ago"; and typing a value the app cannot read no longer
  silently sets it to zero.

#### Easier to use

- **Categorise many transactions at once**, beside the existing bulk delete.
- **See which rule categorised a row**, and change that rule from the
  Transactions page when you correct it — previously a rule learned once could
  never be corrected from inside the app.
- **Corrections no longer silently re-teach the categoriser** — only rows that
  arrived uncategorised do.
- **Dropping a PDF on the import area** now says so, instead of showing you
  garbled text and blaming the file's columns.
- **The Score page's advice now links to the page it names.**
- **The uncategorised count on the Dashboard is now a button** that takes you
  to exactly those transactions.
- **A household with no debt** gets told that is a good position, rather than
  four zeros and a dash under the word "Debt-free".
- **The Accounts table no longer jumps back to the left** when you sort it or
  open an account on a phone.
- **The Budget page** groups its rows correctly when a category has an
  unrecognised type, and shows an empty state instead of a bare header.

#### Under the hood

- **Exporting to markdown could truncate the table.** A transaction whose note
  or description wrapped onto a second line ended the table, and everything
  after it exported as plain text. Both export formats now also take their
  columns from the same declaration the vault files use, so they cannot drift.
- 15 new guard suites and several hundred new assertions, most written to fail
  against the old behaviour first.

## 1.22.7 — 2026-08-23

### Changed

- **Pointing at the score ring is cheaper.** The readout measured itself on
  every mouse movement, which made the browser recalculate the page layout
  three times per pixel of travel. It now measures once when you move onto a
  part. Nothing looks different; it just stops doing work it never needed to.

## 1.22.6 — 2026-08-23

### Fixed

- **A thin dark line ran down the Dashboard hero card.** 1.22.5 left three
  orphaned rule bodies in the stylesheet when it removed the score-explainer
  popup, which made the browser silently drop the rules that followed —
  including the one that keeps the budget bar's pace mark inside the bar. The
  mark escaped and painted a line down the whole card. The stylesheet is
  repaired, and a new check fails the build if a rule body is ever orphaned
  again.

## 1.22.5 — 2026-08-23

### Added

- **The score ring explains itself.** Point at a part and a readout follows
  your cursor with its name, its score, where you stand in it, and what it
  measures. On a phone, touch-and-hold a part for the same thing.
- **Tap a part in the legend** and it now tells you what that part measures,
  under its own row.
- **The Dashboard's score and debt tiles are links.** The score tile opens the
  Score page; the debt-interest tile opens Debt.
- **Accounts columns can be dragged wider or narrower**, and the widths are
  remembered next time you open the vault. Double-click a column edge to reset
  that one. Not applied on a phone, where three of the columns are hidden — the
  widths are kept and come back on a desktop.

### Changed

- **"How the score is built" is no longer a separate card.** What each part
  measures now lives on that part; the band scale and the note about parts your
  files cannot answer sit under the score as footnotes.
- **The Dashboard's score popup is gone** — the tile opens the Score page,
  which says all of it and more.
- **Transactions filters sit on their own line** above Export and the other
  buttons, instead of being squeezed beside them.
- The band under the score ("steady") now sits **below** the number rather than
  beside it, and the lines under the score run wider, so fewer of them wrap.
- The celebration confetti falls across the whole page rather than inside the
  score card.

## 1.22.4 — 2026-08-23

### Added

- **The Plan page says what is still left.** The split under the pot bar gains
  a "Still left" subtotal — what came in, minus what has actually gone —
  answering the one question "already spent / spoken for / not spoken for"
  never answered on its own.
- **A spending bucket now says when it is over, while you drag it.** Two
  separate signals rather than one: money already spent past what the bucket
  holds, and an item list that claims more than it holds. A bucket can be both
  at once, so both show. Dragging a bucket's amount below what it has already
  spent warns on the drag rather than only when you let go.

### Changed

- **"Envelopes" are now "spending buckets"** throughout the Plan page.

### Fixed

- **A newly created period file now carries the vault's tags.** Saving a month
  that had no budget file yet wrote only its `period:` key, so the new file sat
  outside every `finance/budget/budgets` search in the vault while looking
  perfectly ordinary on the page that made it. New files are now born with the
  same tag line and the same key order as every file already on disk; a file
  that already has frontmatter is untouched, `hub:` and aliases included.
- **The Accounts table stopped squeezing the name column.** With every other
  column set not to wrap, a narrow pane collapsed account names to one word per
  line; the column now keeps a readable floor and the table scrolls instead.

## 1.22.3 — 2026-08-23

### Changed

- **The score is drawn as a ring.** The five parts that build it are arcs
  whose lengths are what each part is worth and whose fills are what was
  earned, with the number and its band in the centre — so the score is the
  visible amount of ring that is coloured in. A legend beside it carries the
  figures; tap a part to see it on its own. This replaces the row of five
  small bars, which was hard to read.

## 1.22.2 — 2026-08-23

### Changed

- **The score leads the Score page again.** The number, its band and the rail
  of five parts come first; what is going well, what would move it and how the
  score is built follow; "Where the money went" closes the page as the context
  underneath all of that rather than the thing you meet before the answer.

## 1.22.1 — 2026-08-23

### Fixed

- **A period with nothing in it no longer draws a broken flow.** On a period
  with no income yet — the new current period, before anything has landed —
  every band in "Where the money went" had no height, so its four labels
  printed on top of each other, four empty-band hairlines stacked on one row,
  and the chart kept the full height of a picture it was not drawing. The card
  now says plainly that nothing has come in yet (or that money came in but
  nothing has been spent or set aside), drops the figures that would only say
  zero, and keeps the budget against which the period will be measured.

## 1.22.0 — 2026-08-22

The Score page now shows, not tells. Where the money went leads the page, the
score is drawn as the five parts that build it, and every gap shows the lift
closing it buys.

### Added

- **Where the money went.** The Score page opens with this period's income
  split into committed & fixed bills, living costs, saving, and what is not yet
  spent — drawn as a flow on a desktop and as stacked bars on a phone — with
  what sits inside "committed", the figures against the budget, and the two
  genuinely different "left" numbers (what the plan still allows, and what the
  plan never claimed) named apart rather than one standing in for the other.
  Every figure comes from the same place the Dashboard reads it; nothing is
  worked out twice.
- **The score as a rail.** One bar, five parts sized by what each is worth and
  filled by what was earned, so the number is the visible amount of bar that
  is coloured in. Each gap below shows that rail again with the points closing
  it would add.
- **Manual-mode onboarding.** The first-run wizard now carries households that
  enter their figures by hand rather than importing statements — welcome, a
  word about how the plugin works, then categories and an account or a first
  budget, then finish. `input_mode` is a Settings.md key.
- **Category groups.** Categories sort and roll up by group on the Budget page,
  the Dashboard and in the health model, from one declared order.

### Changed

- **Completed goals glow.** A part at full marks keeps its gold crown, lands
  with the same stamp, and now breathes a slow gold glow; the ribbon beside it
  reads "Completed". Reduced-motion settings switch both off.

### Fixed

- **The full-marks crown was blank.** Since 1.21.0 the badge asked for its icon
  as one name with two pipes in it, which Obsidian quietly ignores. Fallback
  chains written that way now work everywhere an icon is set.
- **No categories marked fixed no longer shows three zero rows.** "Inside
  committed" says what to do instead — set `fixed: true` at the top of the
  category file for rent, debt repayments and policies — because that is the
  only control there is.

## 1.21.1 — 2026-08-18

### Fixed

- **A debt whose repayment you never filled in no longer scores as no
  repayment.** The Debts table reads a blank `Payment` cell as zero, so a
  household that listed its debts and left that column empty was told it carried
  none of the burden — full marks on a question it had not answered. A blank
  now means unmeasured, and the score reflects only what the file actually
  says.
- **The score no longer claims you are debt-free when it only means it found no
  debts.** An empty Debt page still earns those points — refusing to credit it
  would leave a genuinely debt-free household unscored on the one thing it has
  finished — but the card now says "no debts recorded" rather than "debt-free",
  and the Score page says the same in words. The app argues; it does not assume
  in silence.

### Changed

- **Full marks now earns a gold badge with a crown**, so the parts that are
  genuinely finished stand apart from the ones that are merely close.

## 1.21.0 — 2026-08-18

The Dashboard says what your score is. This adds the page that says why, what
you are already doing well, and what to do next.

### Added

- **A Score page**, in the menu below Budget. It opens with the score and a
  reading of it, then celebrates what is going well BEFORE listing what to work
  on — the parts at full marks are finished work, and a page that opens with
  five failures is one nobody comes back to. Each gap shows where you are, the
  concrete step, and how anyone actually does that thing. A closing section
  explains all five parts of the score and why a part your files cannot answer
  is left out rather than marked zero.
- **A small celebration** when something is at full marks, skipped entirely when
  the system asks for reduced motion, and never shown to a household that has
  nothing to celebrate yet.
- **The emergency-cover bar says what it is a picture of.** Hovering it — or
  touching and holding on a phone — gives the money set aside against the money
  the goal actually asks for.

- **A badge on each thing going well**, with a stamp and a "Full marks" ribbon
  for a part that is genuinely finished rather than merely close.
- **The score meter fills in and glows** as it lands, and the score tile on the
  Dashboard is inverted — it is the card's conclusion, and the three beside it
  are the inputs it is drawn from.

### Changed

- **The cover figure carries its unit**: "3.9 months" rather than "3.9" with the
  word a line below. It was the only tile whose number meant nothing on sight.
- **"target 6" is now "Goal 6 months"**, and "What's left" is "What's left this
  period", so each says what it is counting.

## 1.20.1 — 2026-08-18

The score explanation shipped in 1.20.0 was hard to read: it was cut off, and it
was wordier than it needed to be.

### Fixed

- **The score panel is no longer cut off.** Three things were wrong at once. It
  was about a quarter of the card wide, which made it tall enough to overflow.
  It flipped upward when it overran the bottom of the card without ever checking
  whether upward had room, so it escaped one clipped edge into another — losing
  the opening lines that say what the score is. And the card below it painted
  straight over it, because a panel can only be raised within its own card's
  stacking context. It is now wider, opens on whichever side has more room,
  scrolls inside the room that side has, and brings its card forward while open.

### Changed

- **The score explanation is written more plainly.** "Full marks at 6 months of
  essential spending set aside" is now "Aim for 6 months of essential spending
  saved", and the panel opens with two short sentences instead of three long
  ones.
- **The emergency-cover line says what it is counting.** "target 6" became
  "Goal 6 months" — and "Goal 1 month" when the target is set to one.
- **"What's left" is now "What's left this period"**, so it reads as a different
  question from the budget figure above it rather than a restatement of it.

## 1.20.0 — 2026-08-18

The Dashboard could say what was left this period and what was budgeted, but
nothing said whether the household was actually all right. This adds the card
that answers the years rather than the month.

### Added

- **A Financial health card**, between the hero and What's left — the two above
  it answer this period; this one answers the years. Four figures lead: how many
  months of essential spending the emergency fund covers, the savings rate, the
  share of income going to debt interest, and a 0–100 score. It hides itself
  until the vault can say something honest, rather than showing four dashes.
- **An explanation for the score.** Hover it, tap it or focus it and a panel
  says how the score is built, where this household's points went, and the one
  thing costing the most — with a figure to act on rather than an adjective.
  Hover only where a fine pointer exists; a tap opens the same panel everywhere,
  so nothing hover-only is invented for a finger.
- **`emergency_fund` on an account** — `true` for the whole balance, or an
  amount to earmark part of it. An earmark larger than the balance counts only
  what is really there, and says so instead of quietly correcting the claim.
  Editable from the Accounts page; its third option appears only when a partial
  earmark already exists, so the form can never wipe one it did not offer.
- **`emergency_target_months` in Settings.md**, with a control in the settings
  tab, for households aiming at three months rather than six.
- **`fixed: true` on a category**, marking money that cannot be stopped this
  month, which the score reads as the household's committed share of income.

### The two measurements that are easy to get confidently wrong

- **Consumption is not total spend.** Moving money into a savings account leaves
  the cheque account as an ordinary debit, so a household saving a fifth of its
  income reads as spending more than it earns. The ratio excludes what was saved
  or invested; it measures what living actually cost.
- **Fixed costs need a flag, not a type test.** The biggest fixed cost most
  households have is rent, and rent is an ordinary expense. Deriving the set
  from category type omitted it entirely and reported less than half the true
  figure. A ratio that silently drops its largest term is worse than no ratio,
  so the measure stays unscored until at least one category is flagged.

## 1.19.1 — 2026-08-13

Money that arrived was being counted by nothing. Three different ways in,
one cause, and the figure it corrupted is the one the Budget page offers
to carry forward as already spent.

### Fixed

- **A period's overspend now credits every rand that came in.** The figure
  behind "pull last month's overspend" was computed as total spent minus
  total income — which is not the same thing as what went out less what came
  in, because "total spent" counts an uncategorised payment in full while
  "total income" counts only rows in an income category. So the deposit
  beside it was credited to nothing. Any period holding uncategorised money
  in, a refund inside a spending category, or money under a category that
  had since been deleted was reported deeper in the hole than it was — on
  the vault this was found against, **two periods' stated overspend was
  materially overstated, and a third reported an overspend in a month that
  had comfortably finished ahead.** That number is written into an
  assume-spent budget row, so the app was not merely mis-stating those
  holes, it was funding them. If you have ever pulled an overspend forward,
  the figure is worth re-checking against this release.

- **Total Income says what it is leaving out.** Money that arrives with no
  category is still not counted as income — it may be a transfer in from
  your own savings, and guessing would inflate every ratio built on income —
  but the tile now names the amount underneath itself, the way the spending
  donut has always declared its own gap. Refunds are deliberately not in
  that note: they are money back inside a category, already netted off that
  category's own actual.

- **A category that no longer exists is now visible.** Deleting a category
  leaves its name on existing transactions on purpose, and renaming one
  means editing the file, which orphans every row that used it. Nothing said
  so. Those rows were treated as "not income", so an orphaned PAYMENT still
  counted as spending while an orphaned DEPOSIT was counted by nothing at
  all — and the "Uncategorised" tile never mentioned them, because it only
  ever counted a blank category. A **Missing categories** tile now shows how
  many categories have gone missing and how many transactions they touch.
  Worth knowing if you use a transfer category: its rows stop being excluded
  from your totals the moment its file is renamed.

### Internal

- The per-period summary now takes a single signed ledger total before it
  classifies anything, and the overspend figure is derived from that and
  nothing else — so a mistake in classification can now make a label wrong,
  where it used to make a rand disappear. `tests/summary-conservation.test.cjs`
  pins the buckets back to that total over 60 randomised rounds, checked
  against an independent oracle rather than against the code under test.

## 1.19.0 — 2026-08-13

Nothing in this app is one-way any more — and what made that urgent is a bug
that had been quietly leaving money out of the record for two years.

### Fixed

- **Capitec's `Fee` column is read.** That export has THREE mutually exclusive
  amount columns — Money In, Money Out and Fee — and the importer read two, so
  every bank charge landed in the third and vanished. On the statement this was
  found against that is **553 rows and R1,542.50 over 25 months**, all of it
  spending, none of it visible anywhere to be missed: no error, no warning, no
  skipped-row count, and a "bank fees" budget line built from data that was
  short R62 a month. Fee is now read after the other two, honouring the cell's
  own sign — 8 of those rows are reversals (`Correction: Cash Withdrawal Fee`,
  +30.00), and negating by magnitude would invent money leaving, which is worse
  than failing to see it leave. Rows with all three columns empty are still
  skipped; they are notices, not transactions. **Vaults imported before this
  are still short those rows — re-import the same statements and only the fee
  rows land, because everything already on disk is skipped as an exact
  duplicate.**

- **Those fee rows also fixed the reconciliation.** A balance column that steps
  across rows nothing has read cannot line up, so these files could never prove
  their own sign convention. They do now.

- **A statement can no longer land in the wrong account.** The file's own
  account number — Capitec's `Account` column, Nedbank's preamble — is checked
  against the account picked, and a disagreement BLOCKS the import rather than
  warning about it. One wrong pick in that dropdown wrote 933 rows of one
  account's history into another; it survived a year of daily use because the
  result looks entirely normal, and was found only by hashing the monthly files
  and noticing 25 byte-identical pairs across two folders. An account with no
  number recorded is offered the one the file carries. A masked tail (`…0098`)
  matches the full number; anything ambiguous stays silent rather than blocking.

- **Rows the bank still marks `(Pending)` arrive unticked.** The marker is
  stripped before the merchant comparison, so a settled row can absorb its
  pending twin — but the pair's amounts can differ (a tip, a fuel pre-auth, a
  currency conversion), and no rewriting rule matches across a changed amount.
  The honest answer is to let the purchase arrive settled on the next statement.

### Added

- **Delete, everywhere this app can create.** A trash button on every
  transaction row — deleting a split parent takes its parts with it, and
  deleting a part says plainly that the remainder no longer sums to the
  original. Accounts, plans and tax years get their own.

- **Deleting an account asks about its transactions folder** rather than
  assuming, with the row and file counts in the question. Kept, those rows
  still count toward every period total under a folder no account claims — the
  orphan folder `CONTEXT.md` names. It is a choice, not a default.

- **Delete these rows** removes what the Transactions filters select, for the
  wrong statement noticed a week later. It refuses without a filter, refuses
  over unsaved edits, and writes the rows to `Data/Deleted transactions.csv`
  first: the vault trash cannot undo a row delete, because the monthly file is
  edited rather than removed.

- **Undo import.** A commit now leaves a receipt holding the rows it added, so
  an undo removes exactly those — even where every row has a twin. It appears
  on the Transactions page, because that is where a mis-picked account is
  actually noticed, and it does not survive a vault re-read (which rebuilds
  every row) rather than becoming an undo that silently removes nothing.

- **Deleting a tax year leaves `Tax/<year>/` alone.** The plugin wrote the
  page; your bank wrote the certificates. The folder lands in the orphan-year
  state this page already offers to build a fresh year around.

- **Touch targets meet Apple's 44pt floor.** On coarse pointers every button
  grows an invisible centred hit area, and toolbars, chip rows and list rows
  free to thicken get a real `min-height`. Desktop density is untouched.

### Changed

- Two new guard suites. `delete-and-undo` drives the real views with the modals
  stubbed, because the dialogs are where the decisions are taken.
  `import-fee-column` reconciles a three-column statement row for row from
  bytes to disk — the multiset of (date, amount) in both directions plus the
  sums, which fails as loudly on a double-count or a flipped sign as on a
  dropped row.

## 1.18.0 — 2026-08-13

Columns are now declared once. Nothing you can see changed — and this release
exists to make that sentence provable.

### Changed

- **One declaration per flat table drives the loader, the serializers and
  the tests** (`src/table-schema.js`, ADR-0003). Before this, the column
  order of transactions, debts, owed, assets and services lived three times
  — a positional mapping in the loader, a hand-built header and row template
  in each view, and (for transactions) a hand-written mirror inside a test
  whose comment politely asked future editors to keep both copies in sync.
  Adding a column to the serializer but not the loader would have shifted
  every later value into the wrong field of every file on disk, silently.
  That edit is now impossible to make in one place.

- **Append-only is enforced, not written down.** A tripwire test holds each
  table's shipped column history and goes red on any reorder, rename or
  mid-table insertion; a truncation sweep proves every column — current and
  future — reads an absent cell as its documented default, which is what a
  file written by an older version looks like.

- **The on-disk format is pinned byte for byte.** A golden-gate test captures
  1.17.5's exact serializer output and every entity must keep producing it:
  no whitespace churn, no sync noise, no rewrite of your files on first save
  after upgrading.

## 1.17.5 — 2026-08-13

An architect's pass over the whole plugin answered "should we simplify?"
with "mostly no" — but surfaced four more instances of the recurring bug
shape, one figure derived by two different rules. Each derivation now has
exactly one owner.

### Fixed

- **The Accounts hero reads net worth from the module that owns it.** The
  hero re-derived the by-sign asset/liability split with its own raw loop
  and read the difference unrounded — so the float-remainder failure
  worth.js was written to end (a break-even household rendering "-R0.00")
  was still reachable on that one page while Dashboard and Savings agreed.
  The hero now calls `worth()` with no debts or assets passed, which
  collapses to the accounts-only figure it always meant.

- **Days are counted between dates by one rule.** dates.js wrote the rule
  down — format local, count in UTC — and then three other files kept
  their own counters, two of them counting local. committed.js and
  reconcile.js now call the one shared `daysBetween`, each keeping its own
  bad-input policy at its own boundary; reconcile still refuses an
  impossible date and still falls back to the wall clock deliberately.
  savings-math.js deliberately keeps its local counter for now: it rejects
  a hand-typed impossible `inception_date` the shared one would roll
  forward, and that difference deserves its own decision, not a drive-by.

### Changed

- **Two verbatim duplicates folded into their single owners.** load.js
  carried the same `section()` heading-slicer twice, character for
  character; it is one function now. worth.js's `debtsByType` and
  `assetsByType` were the same grouping over a different value key; both
  now call one `groupedByType`, so the drop rule and the sort cannot
  drift between the chart's two sides.

## 1.17.4 — 2026-08-13

A plumbing pass in the audit's wake: two more instances of this codebase's
recurring bug shape — one rule spelled differently in two places — found by
hunting for the shape itself rather than waiting for the figures to disagree.

### Fixed

- **A hand-typed `Credit_Card` is a card everywhere, or nowhere.** The type
  test lived in four places and only committed.js trimmed and case-folded it —
  so an account whose frontmatter said `Credit_Card` joined the committed
  chain's card arithmetic while net worth's double-count warning, the
  importer's liability reading and the utilisation bar all looked straight
  past it. `isCreditCard` is now one exported rule in committed.js, read by
  all four.

- **A folder differing from its account only in case resolves again.** The
  write side (`txSegment`) learned to match folders case-blind because the
  filesystems this plugin ships on are; the read side (`accountForLabel`)
  never did. A `tx_label: cheque` against an on-disk `Cheque` folder imported
  happily while every page reading the other way saw an orphan — rows counted
  in the budget, the account told to link a folder it was already importing
  from. Both sides of the contract now fold the same way, and `tx_label`
  passes through safeSeg like the account name always has.

## 1.17.3 — 2026-08-13

Phase three closes the four-lane audit of 1.17.0: polish, latent traps, and
housekeeping. Nothing here changes a figure you have already seen.

### Fixed

- **Bigger touch targets on a phone.** Row-action buttons ("Open", "Change
  subject", "Delete" on a note card, and their siblings across the app) now
  meet Apple's 44-point minimum on touch screens, with more space between
  them — so a near-miss lands on nothing instead of on Delete. Desktop
  spacing is unchanged.

- **The fact-review reminder respects your timezone.** The banner asking you
  to re-check a tax bracket or levy read the date in UTC, so it could appear
  up to two hours before the review date actually arrived locally.

- **Two latent traps closed before they could bite.** A savings account with
  a deliberate starting amount of 0 now reads as a real baseline on every
  code path (previously one path would have called it unmeasurable), and the
  trend/comparison arithmetic moved into its own tested module — the maths
  behind "how does this month compare" now has 20 assertions of its own.

### Changed

- **Neutral example names.** Placeholders and examples throughout the app
  and its source now say "Alex, Sam" instead of the author's household.

## 1.17.2 — 2026-08-13

Phase two of the four-lane audit: the credit-card rules on the "What's left"
card now agree with each other, and every write goes through one guarded door.

### Fixed

- **A second card is no longer silently ignored.** If one card was settled
  monthly and counted in the committed chain, the "owed on cards" sentence
  went quiet entirely — so a second, revolving card's balance appeared in no
  figure and no sentence anywhere on the dashboard. The sentence now
  discloses exactly the cards the chain did NOT claim, per card, including a
  settle-monthly card whose settlement day falls after the period ends.

- **"Settle monthly" only means something on a credit card.** Three parts of
  the committed maths each read the setting slightly differently, and a
  `settle_monthly` flag on a non-card account dropped money out of the
  arithmetic through the gap: it was subtracted as a card settlement while
  nothing measured its spending against settling income. One shared
  definition now; on anything that is not a credit card the flag does
  nothing, and the account keeps its ordinary treatment.

- **A card whose name carries a filesystem-illegal character cycles
  correctly.** Transactions are stored under a cleaned-up folder name
  ("Visa: Gold" lives in "Visa- Gold"), and the settlement-cycle band
  matched folders against the raw name — so such a card's spending read as
  zero, no cycle formed, and "actually free" subtracted the full card
  balance instead. Folders now resolve through the same rule every other
  page uses.

- **The setup wizard's files are written through the same guarded machinery
  as everything else.** Its writes were the only ones in the app without the
  path-containment check, on a folder typed into a text field, with its own
  hand-rolled copies of the folder-creation and write-stamping logic. One
  write path now — the wizard gains the guard, and the copies are gone.

### Internal

- The savings view no longer depends on the order modules register in; a new
  build check enforces that rule for every view, mutation-proven. The ctx
  collision check regained sight of the io surface through the new factory.

## 1.17.1 — 2026-08-13

Phase one of a four-lane audit (logic, design, security, iOS) of 1.17.0.
Nothing here changes what the app is for; everything here closes a way it
could have been silently wrong or silently stuck.

### Fixed

- **Reloading twice no longer doubles your figures.** Tapping the drawer's
  reload link again while a slow load was still running (an iCloud vault
  materialising files takes a moment) ran two loads at once, and every
  category, account, debt, asset and owed entry landed twice — the totals
  doubled until the next clean reload. A load already in progress is now
  joined instead of restarted.

- **Writing a setting can no longer blank the settings tab.** If `owners:` in
  Settings.md was hand-written as a YAML list, the plugin's own settings
  writer broke the file's frontmatter in a way Obsidian responds to by
  dropping *every* property on the file — the plugin kept working, the
  settings tab went blank, and the broken file synced to every device.
  Settings.md is now patched by the same frontmatter writer every other file
  uses, which folds a list value into a scalar instead of orphaning it.

- **The setup wizard quotes what you type.** A quote, backslash or colon in a
  household name, currency symbol, or bank name was written into frontmatter
  either half-escaped or not quoted at all — the same silent property-drop as
  above, on the very first files a new user creates. The wizard now uses the
  one escaping rule the rest of the app already follows.

- **A category colour must be a colour.** The dashboard legend renders each
  category's `color:` value straight into its swatch, and anything trailing a
  valid-looking `rgb(…)` prefix rode along with it — a crafted value in a
  synced vault could restyle the whole pane. Anything that is not entirely a
  colour now falls back to the palette.

- **A malformed bank statement can no longer freeze the import.** Rule
  learning re-scanned the whole description once per trimmed token, so one
  absurdly long description cell (hundreds of kilobytes) cost seconds of
  frozen screen — and a file can contain fifty of them. Descriptions are
  capped at 512 characters before learning; no real bank prints one longer,
  and learned rules match exactly as before.

### Internal

- The savings-growth guard test read the real clock and went red on
  2026-08-13 by itself, blocking every build. It now pins its date the way
  the dashboard tests always have. New guard tests pin all five fixes above.

## 1.17.0 — 2026-08-12

### Added

- **Notes filed into subfolders are found.** `Notes/` was read one level deep,
  so tidying a year of notes into `Notes/2025/` emptied the page while every
  one of them sat safely on disk. The whole folder is read now, however deeply
  you nest it, and renaming an account still reaches the notes you filed away.
  New notes are still created at the top of `Notes/` — nothing moves your files
  around.

## 1.16.1 — 2026-08-12

Everything a six-lane audit of 1.16.0 turned up. Nothing here changes what the
app is for; several things change what it *told you*, and those are worth
reading if you use the Savings page.

### Fixed — figures that were wrong on screen

- **The growth chart could disagree with the total above it.** An account with
  a starting amount but no opening date and no transactions had its balance
  counted into the total while its opening capital went nowhere — a fund
  printed R95 000 over bands that came to R35 000, and described the missing
  R60 000 as "growth carrying no date". Exactly the market-linked holding the
  feature exists for. Such an account is now left out of the chart and counted
  as unmeasurable, like every other one that cannot be placed.

- **Transactions the chart could not date were dropped from it.** A date typed
  in a format the plugin does not read, or a row dated in a future month, was
  counted in the total and then left out of every band. Both now land in the
  chart — the undatable at the first point, the future-dated at the last.

- **Contributions made before an account's opening date were counted twice.**
  The starting amount IS the balance on that date, so those rows were already
  inside it. The error made capital too high and growth too low, and nothing
  disclosed it — the existing warning only fires when records start *after* the
  opening date. It now says so in the other direction too.

- **A starting amount of zero could not be saved.** An account opened empty and
  funded entirely by transfer is a real case the growth maths handles, but
  typing 0 dropped the value on save, so the growth block vanished and the card
  asked for a starting amount again.

### Fixed — notes

- **A note about something whose name contains a line break corrupted its own
  properties.** Wrapping a long debt or service name in its table left the note
  with frontmatter Obsidian could not read, so it silently fell out of its tag,
  out of Dataview and out of Bases — while the plugin went on displaying it
  fine. Names with quotes, tabs and backslashes are handled properly now too.

- **Two notes titled the same thing on one day could overwrite each other** if
  the titles differed only in capitalisation, because macOS and iOS treat those
  as one filename. And if a note could not be written at all, the dialog closed
  and said nothing; it now tells you and keeps what you typed on screen.

- **Renaming a category file no longer detaches notes from a category that did
  not actually change name.** A category whose name is set in its properties
  keeps that name wherever the file lives.

- **A note about something Obsidian cannot link to no longer adds a dead node
  to your graph** — a category called `Kids/School`, or a name with brackets.
  The note still knows what it is about; it just does not draw a link that
  goes nowhere.

- Deleting a note that had been renamed elsewhere in the meantime could report
  a deletion that did not happen. It now checks first.

### Fixed — reading and accessibility

- **Small print in dark mode was below the accessible contrast minimum** on
  every card — subtitles, the labels above each figure, account sub-lines, the
  ages under Owed and Assets. About fifty places, and it predates the Notes
  page. The faint text colour in the default palette is slightly lighter as a
  result; the other three palettes already cleared it.
- The notes chip on the Accounts, Debt, Assets, Services and Owed pages was
  too small to tap reliably on a phone, and sat next to controls that do
  something else.
- Notes are a real list, so a screen reader can move between them.
- A household with someone named "Joint" no longer sees the word twice in
  every owner dropdown.

### Changed

- The Notes folder is read in parallel rather than one file at a time. At
  thirty notes that was three quarters of the time the plugin took to open,
  and it grew with every note you wrote.

## 1.16.0 — 2026-08-11

### Added

- **Notes — the things the figures can't tell you.** Every page in this plugin
  holds numbers the vault can derive. None of them held what the bank actually
  said on the phone, why last month looked wrong, or which quote you are still
  waiting on. There is now a Notes page, and a Notes entry in the menu.

  A note is a **real markdown file** under `Notes/`, not a row in a table like
  `Services.md`. That difference is the whole point: a note is prose you write,
  so it has to be editable in Obsidian, searchable by Obsidian, and joined to
  the graph — a table cell is none of those. The page creates, lists, filters
  and opens; it deliberately does not edit. **Open** hands the file to a real
  Obsidian tab, which already has a markdown editor, wikilink completion,
  attachments and sync.

  That split is load-bearing rather than a shortcut. Every other serializer
  here rebuilds its file from state on save; doing that to a note would eat the
  paragraph you typed in the other tab ten seconds earlier. So the only write
  this makes to an existing note is a frontmatter patch, and the body coming
  back byte-identical is pinned by a test carrying a negative control.

  A note can be about an account, a category, a period, a debt, an asset, a
  service, an owed entry — or nothing in particular. It points at its subject
  through `note_kind` + `note_subject`, plus a `note_for` wikilink for the two
  kinds that have a note of their own (accounts and categories). Debts, assets,
  services and owed entries are table rows with no file, so a wikilink for them
  would be a permanent unresolved node in your graph, once per note — hence it
  is written only where it actually resolves.

  Renaming an account note in Obsidian's own file explorer repairs the
  wikilink, but not `note_subject`, which is the key the plugin reads — so a
  rename would have left its notes looking correctly linked and attached to
  nothing. Both keys now move together. A rename the plugin cannot see — a debt
  renamed by editing a cell in `Debts.md` — is reported on the note as
  **unmatched**, with the fix one tap away, rather than hidden.

  A notes chip sits beside every account, debt, asset, service and owed name:
  it shows how many notes there are, and opens them filtered to that subject —
  or starts the first one.

- **Growth the fund never posted, and an account you can edit where you read
  it.** Growth was only ever counted where an account POSTED it as a
  transaction — interest, a dividend. A market-linked fund posts none: the
  value moves, the balance is retyped, and no row is ever written. So the
  holding with the most growth on the page reported the least, under the words
  "no growth recorded".

  Total return now works backwards from the balance instead — anything in the
  balance the household did not put there is, by definition, what the account
  earned. That buys a dependency the derived figure does not have: where the
  transaction history starts after the account did, contributions are
  undercounted and growth is overstated, silently and in the flattering
  direction. So the gap is measured and the card says so rather than letting
  the figure pass as measured; an account with no baseline gets no figure and
  the action that fixes it.

  The chart deliberately does not draw a growth curve — undated growth has no
  date by definition, and spreading it across the months would draw a line
  through measurements nobody took. It is a labelled block at the right edge,
  and capital plus posted growth plus undated growth equals the balances on the
  cards below, so the chart cannot disagree with the tiles above it. The
  annualised rate is marked approximate wherever it appears, and withheld
  entirely under a year rather than annualising a few months of noise.

  Accounts can now be edited from the Savings page, reusing the Accounts page's
  own editors rather than a second copy — so the fields a type offers and the
  frontmatter keys written keep exactly one owner.

### Changed

- The input modal grows a multi-line field type, used for a note's first
  paragraph. Enter no longer submits from inside one, which would have made
  every multi-line field silently single-line.

## 1.15.0 — 2026-08-11

### Added

- **A budget line can be its own actual, and carry last period's hole.**
  "Previous month overspending" is not waiting for a transaction to arrive. The
  money already left, in an earlier period; this period's row is the provision
  that funds the hole. Budgeted as an ordinary row it read "R1 900 left" all
  month — the exact opposite of the truth — the Dashboard drew it as a full
  green bar, and Total spent was short by the same amount, because there was
  nothing for the period summary to find.

  A category can now carry `assume_spent: true`, and its budgeted amount **is**
  its actual, on the Budget page and in the Dashboard's category table alike.
  The flag lives on the category rather than on the period row, because the
  answer holds in every period the row appears in — including periods whose file
  was written before the flag existed. It is toggled from the row itself.

  **Pull overspend** fills such a row from an earlier period's deficit — what
  actually went out, less what actually came in — behind a confirmation that
  names the period, the figure, and what the row currently says. How far back to
  look is `overspend_lag` in `Settings.md` (default 1, clamped 1–12), because a
  credit card settles in arrears: the hole funded in August is often June's.

  The deficit counts real transactions only, and deliberately excludes
  assume-spent rows — counting those would carry one overspend forward again the
  next period, and again the one after, compounding off no bank line at all. The
  flag defaults off, so every existing vault behaves exactly as it always did.

### Fixed

- **The "What's left" bar disagreed with the figure above it.** The bar split
  the cash on one set of commitments while the "actually free" number directly
  above it used another; under a settlement cycle those differ by the whole card
  balance, so the green segment was visibly smaller than the figure it sat
  beneath. The screen-reader label announced a cash, a committed and a free that
  did not sum — a sentence there is no way to correct by looking. The bar is now
  derived from the free figure itself rather than from a second guess at what
  went into it, and once commitments exceed the cash the label stops offering
  "{free} is free" for money that is not there.

### Changed

- **Figures about the outside world now carry their provenance.** Every SARS
  bracket, National Credit Act cap and lending rate has moved into a single
  ledger where each records what it claims in words, the primary source it was
  read from, the date it was last read, and a date after which the build fails
  until someone checks it again. No figure changed; the calculators return
  exactly what they returned before.

  The reason is the class of failure this app has already had. It shipped a SARS
  transfer-duty table whose top brackets appear in no published table from any
  year, National Credit Act caps described to the reader as statutory maximums
  that nobody had read from the regulation, and a tax threshold that would have
  told compliant savers they owed a penalty they did not. Each was a bare
  number, and a bare number cannot say whether it was checked last week or
  invented.

  Four figures now state plainly that nobody has ever verified them against a
  primary source — the prime-rate default, the conveyancing cost anchors, the
  vehicle insurance estimate, and the 36% debt-to-income reference. That is a
  deliberate value, not a gap: "nobody has checked this" and "checked against
  SARS last week" used to be the same thing on screen.

- **Every view now has a test that runs it.** The Debt page threw on every
  render for the whole of 1.13.0, and forty-nine green suites did not notice,
  because no test ever called the page — the arithmetic beneath a view is easy
  to cover and reads, at a glance, like coverage of the view. All thirteen views
  are now mounted and rendered in four states: populated, empty as a new install
  is, twice over as the app repaints on every period change, and on a period the
  vault has no data for. Nothing else was found broken.

## 1.14.0 — 2026-08-11

### Fixed

- **The Debt page did not open in 1.13.0.** The Debt-free tile's new caption
  reached for a value declared inside a different function, which is a
  ReferenceError the instant the page draws its tiles — and unlike the
  Dashboard, this view has no per-card guard, so the throw escaped into the
  view dispatcher and the page never rendered at all. If you are on 1.13.0 and
  the Debt page appeared blank or frozen, this is why, and updating fixes it.
  Nothing was written to your vault and nothing needs repairing; only the
  drawing of that one page was broken.

  It shipped because `views/debts.js` had no test that ever *called* it. The
  arithmetic underneath it is covered thoroughly, and coverage of the maths
  reads like coverage of the page — so all forty-nine checks were green while
  the page was dead. There is now a render test that mounts the real view and
  fails on a throw; `node --check` cannot catch this class, because an
  out-of-scope name is perfectly valid syntax.

- **Stated monthly income moved by up to 50% from one period to the next.** The
  figure the Debt page divides by to work out what share of your income goes to
  debt was averaged over a window measured in *periods* — thirteen weeks, say —
  chosen because thirteen weeks is 2.99 months and was believed to catch three
  paydays every time. It does not. A monthly payday recurs every 28 to 31 days,
  so whether a fixed span of days contains two of them or three depends on where
  in the month the span happens to start, and no length fixes that: swept over
  every start date, every candidate from 63 to 366 days holds a varying count —
  even a full year holds eleven paydays or twelve.

  A household earning R40 000 a month could see that figure read anywhere from
  R26 758 to R40 137 depending only on which week they opened the app. The
  window is now three calendar months, which is exact rather than approximate:
  step back three months and you have stepped over exactly three monthly
  paydays, whatever days they fall on. Measured across the same sweep, it holds
  three every time. The same household now reads R40 000, every week.

- **A long-running debt could be told its balance was hundreds of thousands
  out.** The "schedule says" chip projects from a debt's original amount and its
  start date — but neither is editable in the Debt table, and adding a debt
  seeds them from today. Correct the original amount by hand in `Debts.md`, as
  the app itself suggests, and the start date silently stays at the day you
  added the row: a twenty-year bond then projects one month of amortisation and
  announces a six-figure discrepancy in the alarming direction. The chip now
  stays silent when the pair cannot describe one continuous debt — a balance can
  only fall by cash actually paid, and that is a bound, not a guess — and when
  it does appear it names the date it is projecting from, in the text rather
  than in a tooltip no phone can show.

- **Two different charges of the same amount could be treated as the same one.**
  Near-duplicate detection compared the first eight characters of a description,
  which was calibrated on merchant names — but every bank prefixes its
  descriptors, and "Card Purchase" alone is twelve. So a R450 charge at one shop
  quietly un-ticked a R450 charge at another two days later, and the import
  dropped a real transaction unless you read every row. The comparison now
  strips the bank's own verb before looking at the merchant. Duplicate detection
  was also blind at the very edge of a statement's date range, which is exactly
  where a re-dated pending charge lands.

- **The "What's left" card contradicted itself.** With a settle-monthly card in
  the picture, the headline showed one figure while the per-day rate, the "this
  leaves you short / covered" sentence and the bar's screen-reader label were all
  derived from a different one — so the card could read "R28 800 free" above
  "R1 486/day" for a fortnight, and say *short* directly beneath *free*. There is
  now one figure, and everything on the card comes from it.

- **A household exactly break-even was told it was short.** Whether you are
  short was decided by the sign of a floating-point subtraction, so cash of
  R4 001.60 against debits of R1 000.70 and R3 000.90 came out at minus
  0.000000000000455 and rendered as "R -0,00". Net worth had the same edge.
  Both now compare in cents.

- **Copy-pasted amounts could silently import as zero.** A minus sign copied
  from a PDF statement or a bank's web page is often the Unicode minus, not the
  ASCII one, and the amount reader did not recognise it — so a R100 debit
  contributed nothing to every total while the original text sat correctly in
  the file. A leading `DR`/`CR` marker had the same problem, though the trailing
  form worked. Both are read now.

- **A refund reversal in a Credit column imported as income.** Money-in cells
  were forced positive regardless of what they said, so a `-30.00` posted in the
  Credit column — money out — became `+30.00`.

- **A category named `constructor` or `__proto__` blanked the spending donut.**
  The per-category accumulator was a plain object, so those names collided with
  JavaScript's own, and the chart rendered "nothing to show" while real spending
  sat in the period.

- **The CSV export double-counted split transactions**, with no way for the
  reader to correct it: parent and parts both appeared, and the parent's only
  marker was identical to an ordinary transfer, so filtering it out also deleted
  every transfer. Both exports now carry a Split column. Amounts also export as
  the parsed number rather than the raw cell, so a grouped-thousands figure is no
  longer silently read as text by a spreadsheet and left out of the total.

- **Donut percentages did not add up to 100** — each slice was rounded on its
  own, three separate times per chart, so the legend, the tooltips and the
  screen-reader label could disagree with each other as well as with arithmetic.
  Largest-remainder allocation now shares one set of figures across all three.

- **The home-loan calculator did not charge the monthly service fee its own
  costs note advertises** — R16 560 over a twenty-year bond, absent from the
  monthly figure a buyer checks affordability against.

- **Changing the month start day silently moved every historical budget.**
  Budget files are named by month and keep their names while the window they are
  measured against moves, so budget-vs-actual for past periods could change by
  more than double with nothing on screen. It now warns, as the two settings
  either side of it already did.

- Smaller: an annual recurring charge could be given a date that does not exist
  (29 February in a non-leap year); a non-finite amount rendered as
  "R NaN,undefined"; and `contributionRate` — a savings comparison no screen
  ever called, carrying twelve passing assertions — has been removed rather than
  left looking like a feature.

### Changed

- The Debt page's income note now says "the last 3 complete months" rather than
  naming a number of periods, because that is what is now measured.

## 1.13.0 — 2026-08-10

### Added

- **Plan — a new page for money that arrives once.** A budget is a rate: R4 000
  a month on groceries, every period, forever. A windfall is not. When a UIF
  payout, a tax refund, a bonus or the proceeds of something you sold lands in
  the account, the question is not *what is our monthly allowance* but *where
  does every rand of this particular sum go* — and the Budget page has no way to
  ask it. Plan does, and lives under Budget in the menu because it is a thing
  you keep rather than a calculator you visit.

  A plan is funded by **sources you name yourself**. Anything at all: a payout,
  a refund, next month's salary surplus, a gift, a sale. Each carries an amount,
  a date and a free-text kind — *UIF*, *Tax*, *Salary*, *Bonus*, *Gift*,
  *Once-off*, or your own word — where the kind is only a label and the date is
  what does the real work. A source dated in the future counts toward what you
  can plan with but not toward what you can spend this afternoon, so the page
  states both figures and never lets the second be mistaken for the first.

  The money is divided into **envelopes**, each with a slider that visibly takes
  from what is not yet spoken for. An envelope's amount is deliberately *not*
  the sum of the items listed inside it: you decide that R12 300 goes to the
  baby before you know the four things you will buy, and the card reports the
  difference as *unassigned* rather than quietly forcing the two to agree. Items
  cycle planned → part-bought → done, and a part-bought item shows both what has
  gone and what was planned, because neither figure alone is the answer.

  One bar across the top says what has happened to the whole sum — already
  spent, spoken for, not spoken for — and the card underneath it goes loud while
  anything is unplaced and disappears entirely once the split balances. Leaving
  money unallocated is a decision too; it should just be one you made rather
  than one you forgot.

  Saved as `Plans/<name>.md` — three markdown tables in one file, hand-editable
  like every other page, with any frontmatter the plugin does not model left
  untouched.

- **An account can now state its own currency.** Put `currency: "€"` in an
  account's frontmatter and that account's own figures print in it — the
  balance cell, the drawer, the dialog that edits it. A euro account reads
  `€ 1 200,00` instead of claiming to hold twelve hundred rand. The separators
  do not move: a South African reading a euro balance still reads `1 234,56`,
  because that convention belongs to the person reading the figure rather than
  to the currency it is denominated in. Accounts without the key print in the
  household currency exactly as before, so a single-currency vault — nearly all
  of them — needs no frontmatter and changes in no way.

  What it deliberately does **not** do is convert, or exclude. No conversion,
  because an exchange rate is a fact about a *day*, and this vault does not hold
  one; storing a rate would mean every figure derived from it silently ages, and
  a household total that was right last month is the worst kind of wrong,
  because it looks exactly like one that still is. No exclusion, because
  `budget: false` is already the single mechanism for keeping an account out of
  the household totals, and a currency rule layered on top would be a second,
  invisible one — which is how a reader ends up unable to explain their own
  total.

  So a total that spans more than one currency is still added up, and now says
  so. The Accounts hero names the symbols it folded together, and a group total
  that mixes them carries an asterisk explaining the same thing. A disclosure
  you can act on — opt the account out with `budget: false`, which you already
  know how to do — beats a silent rule you cannot see.

- **Warnings you have already answered can be switched off, per account.** Some
  accounts are permanently odd in a way that is not a problem: a cash float
  nothing imports into, a pension whose statement arrives once a year. Both sat
  in the Accounts queue forever, and a queue that always has something in it is
  a queue nobody reads. `ignore_warnings:` in an account's frontmatter — or the
  switches in the account dialog — quietens any of the five: the balance
  drifted from the transactions, it has not been confirmed recently, it was
  never confirmed, nothing has imported yet, or no folder is linked at all.
  Write `true` for all of them or list the ones you mean; spellings normalise,
  so `no_transactions`, `no transactions` and `no-transactions` are one
  instruction. A word it does not recognise is dropped rather than read as
  "mute everything" — guessing wide on a typo would hide the very state you
  were trying to name.

  A muted account **keeps its state**. The row still shows the pill saying what
  the balance actually is; only the queue, the attention count and the "Needs a
  look" filter let it go, and the hero counts how many warnings are being
  ignored so the quiet is never invisible. Reporting it as fine instead would
  have been fewer lines and a lie: a figure nothing has ever confirmed does not
  agree with your transactions, it is merely one you have said you do not want
  asked about. That distinction is the whole reason this is a mute and not a
  fix.

### Fixed

- **Six ways a statement import could write wrong figures into your vault, and
  one that could quietly delete real income.** A six-agent audit went through
  the money paths and ranked what it found by a single question — *does it
  write?* — because a wrong number on a calculator screen is one page refresh
  from correct, while a wrong number in a markdown file is there until someone
  notices. These are the ones that wrote.

  **A filtered bank export could import the running-balance column as every
  transaction amount.** Column detection knew three states — reconciled,
  provably-not-a-balance, and not-enough-file-to-tell — and guarded only two of
  them. A "debits only" export whose balance column has gaps cannot reconcile,
  and that was read as proof the column was not a balance at all. On a realistic
  file that turned R4 756 of spending into R148 108 of income, and because the
  fall-through also cleared the balance-column index, the review screen's
  reconciliation banner was hidden entirely — including the warning written for
  precisely this case. Anything that cannot prove itself now opens the manual
  column mapper. More files will land there, which is the right trade: a file
  you map by hand is a file you looked at.

  **A credit-card statement imported every purchase as income.** A card's
  balance column is the amount owing, so it rises when you spend, while every
  asset ledger falls — and both reconcile perfectly under some sign. Read as an
  asset, a card statement verified cleanly and reported that its signs were
  already right, under the most reassuring sentence the review screen has. The
  account settles what the arithmetic cannot, so a card account now inverts the
  expected relation.

  **European dates filed into the wrong month.** `DD.MM.YYYY` is the ordinary
  format across the whole EU profile, and the date rules accepted only `/` and
  `-`, so every such cell fell through to JavaScript's `Date` constructor — the
  one path this app's own date parser exists to avoid. Measured against both
  engines: `03.04.2026` became 4 March on the desktop and was dropped on the
  phone; `JUN 12` produced a different *year* on each. Since the same test also
  decides which column is which, a file's whole layout could resolve differently
  on an iPhone than on a laptop. Dotted separators are handled properly and the
  fallback is gone, so an unrecognised cell is now reported as skipped rather
  than guessed at.

  **A hand-typed amount in Owed Money or Services was destroyed on save.**
  Three columns still used a lenient number reader that stops at the first
  character it cannot use, so `1 500,00` loaded as R1 and `R4000` as nothing —
  and because saving writes the parsed number straight back, one click made the
  truncation permanent. A R4 000 loan with a part-payment recorded read as
  *Paid* and left the totals entirely.

  **An import whose account could not be identified arrived pre-excluded.**
  Statements routinely quote their own account number, and the guard that stops
  those rows being tagged as transfers needs to know which account the file
  belongs to. When the filename gave nothing away the guard was inert, so every
  such row was ticked *Exclude* — written to disk, and vetoed from income and
  spending for good. The suggestion now follows whichever account the review
  screen has actually settled on, while leaving alone any row you have ticked
  yourself.

  **Splitting a row that was already part of a split counted the money twice.**
  The intermediate row stopped being a part and became a parent, so every reader
  that skips parts counted it as a line the bank had printed: one R1 000 charge
  totalled R1 600. Splitting a row that already carries a split role is refused.

  **A split could be approved for one set of amounts and write another.** The
  balance check rounded the total while the save rounded each part, so three
  thirds of R100 typed as `33.333` reported *balanced* and then wrote R99.99 —
  and since the original row is excluded on the way out, the missing cent left
  the budget. The gate now weighs the values it is about to write.

  Also: two different sanitisers could turn one account name into two different
  folder paths, so a `tx_label` differing only in case could stop a month's
  transactions importing; and impossible dates like 30 February were accepted,
  filed, and used as duplicate-detection keys.

- **Figures the app stated as fact about South African tax and credit law,
  which were wrong.**

  **The SARS transfer-duty table above R2 329 300 was not SARS's.** The bracket
  boundaries and base amounts appear in no published table from any year, under
  a note calling the result *exact arithmetic on the published table*. The tell
  was arithmetic: a real table's published base equals the duty compounded from
  the band below it, exactly, and this one was two rand out — a gap that had
  been explained away as a rounding quirk, hidden behind a clamp, and defended
  by a test. On a R5 000 000 house the duty was understated by R4 626. The
  published figures are in, the clamp and its test are out, and the invariant is
  asserted directly, so a base that was never published now fails the build.

  **From 1 March 2026 the tax page told compliant savers they owed a penalty.**
  SARS raised the tax-free-investment annual limit from R36 000 to R46 000 for
  the 2027 tax year. The threshold was fixed in place, and the function checking
  it had always received the tax year and never read it — so a 2027 page told
  someone who had contributed R40 000, entirely within the limit, that they
  faced a 40% penalty on R4 000, while the header two cards above read *Tax
  year 2027*. Thresholds are now keyed by tax year and each message names the
  year whose figure it used.

  **The National Credit Act fee caps were quoted as statutory maximums without
  ever having been read from the regulation.** Against Government Gazette 39379
  of 6 November 2015: the mortgage initiation fee is R1 100 plus 10% above
  R10 000 capped at R5 250, not R1 207 capped at R5 707; the monthly service fee
  is R60 excluding VAT, not R74.50. Vehicle finance was charged against the
  *mortgage* cap when it is an "other credit agreement" capped at R1 050 — on a
  R315 000 car, R3 622 against a statutory maximum of R1 207.50. All four
  figures are corrected and the wording now says the fees are *modelled on* the
  caps, and names the gazette.

### Changed

- **The Debt page stops grading your finances.** It projected payoff dates fifty
  years out, quoted total interest in the hundreds of thousands, ranked your
  debts and rendered the answer in the page's celebratory style — with no
  disclaimer anywhere and its assumptions stated nowhere you could see them.
  The debt-to-income ratio was coloured red, amber or green against a 36%
  threshold introduced as *"lenders treat above 36% as stretched"* — a United
  States mortgage-underwriting convention, unattributed, shown identically in
  all eight country profiles, and one that does not describe South African
  affordability testing at all. The percentage stays because it is arithmetic on
  your own numbers; the grade and the claim are gone, and so is the red on
  simply having any debt. *"Put every spare rand at these in order"* now reads
  *"The plan below aims spare money in this order."* The page states what it
  assumes, and says plainly that it is not financial advice.

- **"Debt-free: never" now says what is actually known.** Projections stop at
  fifty years, and anything that had not closed by then was reported as a
  payment too small to cover its own interest. That is a different statement,
  and often false: R500 000 at 11% paying R4 600 covers its R4 583 of monthly
  interest and closes in 616 months. Those dates now read *not at this payment*
  and *does not clear within 50 years*. The debt-free headline also names the
  assumptions it had been folding in silently — the what-if extra typed into the
  planner below it, and each cleared payment rolling into the next.

- **An account with no transactions folder is told apart from one with an empty
  folder.** Both used to read the same, so an account nothing imports into
  looked merely quiet rather than unconnected. The Accounts queue now names it,
  and offers the action that fixes it.

## 1.12.0 — 2026-08-10

### Changed

- **The Accounts page now names what needs deciding, and then gets out of the
  way.** It was a grid of tiles, and every tile said the same eight things about
  an account whether or not any of them mattered — at roughly 180px of height
  each, a vault with fifteen accounts was four screens of mostly-quiet cards
  with the two that actually needed a decision buried somewhere inside. The page
  already *knew* which those were: it counted them into a tile reading "Needs
  attention: 3" and then left you to go and find them.

  Three bands now, in the order you need them:

  **One figure.** What these accounts are worth between them, with a ring
  saying what it is made of — the same opening move the Dashboard makes, so the
  two pages finally read as siblings.

  **The queue.** The accounts whose stated balance cannot currently be trusted,
  most urgent first, each with the one action that settles it. An account that
  has drifted is offered its arithmetic; one that is merely old is offered a
  confirmation. It is capped at four, and the remainder is *named* rather than
  quietly dropped — a queue that scrolls is not a queue, and a silent cap reads
  as "that is all of them". When nothing wants a decision the whole band
  collapses to a single green line.

  **The ledger.** Every account as one table row — sortable, filterable,
  searchable — with everything the tile used to carry below its balance folded
  into a drawer that opens under the row. On a phone it keeps the name, the
  balance and the state, and the drawer holds the rest.

  Nothing about the arithmetic changed: the same reconciliation, the same
  utilisation thresholds, the same refusal to silently overwrite either figure.

### Fixed

- **A never-confirmed balance sorted as `Infinity`,** so two of them subtracted
  to `NaN`. A `NaN` comparator does not merely mis-sort — it is *unstable*, so
  the order could change between renders and the row you were about to tap moved
  out from under you.

- **The page's sort, filter and open row no longer reset while you are reading.**
  They lived in the view's own closure, and the file watcher re-renders the whole
  app whenever anything in the vault changes — so an import saving a file in
  another window threw away whatever you had set up.

## 1.11.17 — 2026-08-10

### Changed

- **A credit card you settle every month is no longer treated as a claim on your
  cash.** It never was one. If you run the month through the card and clear it on
  payday, the balance is this cycle's spending waiting for a salary that has been
  earned but not yet paid — and the cash sitting in your cheque account is the
  tail of *last* month's salary, which was never going to pay it. Subtracting one
  from the other produced "R16 958 short" at the same point in every single
  cycle, and a warning that fires every month is one nobody reads.

  The card now gets its own line, measured against the thing that actually
  clears it: **what went on the card this cycle, against the income due to
  settle it.** Under 100% the pattern is working and the line stays quiet. Over
  100% it turns red — because a cycle whose card spending exceeded the income
  coming to settle it is the one case that genuinely means something.

  This also fixes a feature that could never fire. The income line was gated to
  money landing *before* the period ends, but under a payday month anchored on
  payday the settling salary always lands on day one of the *next* period — so
  the only income that was ever going to clear the balance was the one income
  the card refused to look at.

  A card you carry a balance on is deliberately untouched: it stays a real claim
  and keeps its old treatment, and it is re-checked inside the calculation rather
  than trusted from the caller — telling someone with revolving debt they have
  "headroom before the 23rd" is the most dangerous sentence this card could
  print.

## 1.11.16 — 2026-08-10

### Fixed

- **"What's left" was naming the wrong end date for the period.** It read
  "Before this period ends on Aug 26" while the header at the top of the same
  screen read "Jul 23 – Aug 22, 2026". The 26 was the *year* — the subtitle was
  built with the trend chart's axis label, where "Aug 26" correctly means August
  2026, and handed it a date instead of a period. It now names the day, and the
  two agree.

## 1.11.15 — 2026-08-10

### Added

- **"What's left" now shows the card settlement as its own figure, and says what
  is coming in.** A card you settle every month was being folded into "still
  committed" alongside your debit orders — where seventeen thousand rand of card
  hid a ninety-five rand Spotify order and neither could be checked. It now gets
  its own column, so the card reads as one line of arithmetic you can add up:
  what you hold, less the debit orders, less the card, leaves what is actually
  free. Set `settle_monthly: true` on a credit-card account to turn it on. A card
  you carry a balance on is deliberately left alone and still just disclosed
  beside the figures — it is not due this period, and claiming it would be wrong.

- **The card can now tell you that payday is coming.** When your transactions
  prove a repeating credit — the same payer, a monthly rhythm and a steady
  amount — it says what lands and when, and whether that covers what you owe. So
  a figure that reads "short" says *short until the 23rd*, which is the question
  actually being asked.

  It refuses far more often than it answers, deliberately: three occurrences at
  minimum, a monthly gap, the last three amounts within 15% of each other, and
  nothing you have excluded. Irregular income gets silence rather than a guess.
  This matters more than it sounds — a plain average of everything landing in one
  real account came to R61 000 against a true salary of R40 240, because it had
  quietly folded in a second earner who had stopped months earlier, a payment
  that arrived one day and left the next, and two insurance claims.

### Fixed

- **A service that bills under more than one name is no longer dropped from
  "What's left".** Providers rename their debit orders — one real vault has eight
  different descriptions for the same phone contract — and the card was reading
  only the most common one. So a live service whose last charge under that name
  was months ago projected a due date in the past and vanished from the committed
  figure entirely, while a charge that had already gone off under a new name was
  still being counted as coming. On the vault this was found in, two services
  worth R1 185 a period were invisible. The price still comes from the merchant's
  main description; only the timing now follows every name it bills under.

## 1.11.14 — 2026-08-09

### Added

- **"What's left" now says what you owe on your credit cards.** The card
  answers how much money is free before the period ends, and it was building
  that answer out of your cheque account alone. Spend on a card and settle it
  later — for the points, or the interest-free weeks — and the cheque balance
  it reads is money already claimed by a card sitting in another account the
  card never looked at. On the vault this was found in, it reported R 53
  actually free beside R 17,011 outstanding on a credit card, and said nothing.

  A line beneath the figures now states the outstanding total and names the
  card. Deliberately a sentence rather than arithmetic: **cash, committed and
  free are all unchanged by it.** Folding a card balance into cash would report
  money the household does not have; folding it into *committed* would claim it
  leaves the cheque account before the period ends, which for a card topped up
  several times a month cannot be placed — and asserting what cannot be placed
  is the one thing this module's rules forbid. So the figures stay honest and
  the missing fact goes on screen next to them.

  It uses the implied balance, so a settlement made since you last confirmed
  the balance is already taken off, and it stays quiet for a card in credit, an
  undated balance, or an account you have excluded from the budget.

- **A credit card you clear in full each month can now count as committed.**
  Opt in per account with `settle_monthly: true` in the account note, and the
  outstanding balance is treated as a charge still to come rather than as a
  card you revolve — it appears in "What's counted" with the rest. Off by
  default, because a card genuinely carried at interest belongs on the Debt
  page and must keep behaving like one.

### Fixed

- **"N accounts" under the cash figure no longer counts accounts that put
  nothing into it.** The count incremented before the balance was tested, so a
  credit card at −R 8,874 — which contributes nothing to spendable cash, by
  design — still padded the line printed directly beneath the total it formed
  no part of. It now describes what the figure is actually made of.

## 1.11.13 — 2026-08-09

### Fixed

A pass over every figure the plugin asserts — the arithmetic modules and the
screens that render them. Nothing here changes how anything looks; it changes
what several numbers actually say.

- **The Dashboard's spending figures now reconcile with each other.** "Total
  Spent" counts every outgoing row; the donut below it leaves uncategorised rows
  out and nets a refund off inside its category. Both are right for what they
  are, and both make the donut smaller than the figure above it — with nothing
  on screen to say why. The donut now declares the whole difference: what was
  uncategorised and not shown, and how much was refunds netted off. The two
  figures tie to the cent on every period.

- **An account whose balance you have never dated is no longer counted as
  spendable cash.** "What's left" is built on what your accounts *should* read
  now, and an undated balance cannot be placed at all — the card says so for
  accounts that have transactions. An account with a stated balance and no
  imported transactions slipped past that check and had its full figure counted
  as cash. It is now named as unconfirmed, like any other undated balance.

- **A minus sign inside a currency symbol is no longer read as zero.** A cell
  written `R-100` (rather than `-R100`) failed to parse, and an unparseable
  amount falls back to **0** — a wrong number that looks like an empty cell.
  Both spellings now read correctly, in every currency, and a bare `.50` parses
  too. A damaged cell like `--100` is still refused rather than guessed at.

- **A statement whose money-in and money-out columns are the wrong way round is
  now flagged.** Every import is checked against the statement's own running
  balance. When that check *disproves* the columns, the amounts are deliberately
  not auto-corrected — the signs came from the column names, so the mapping is
  what is wrong. But the review screen was showing "amounts check out" on
  exactly those files. It now says the columns look swapped and points at
  "Columns wrong?".

- **The debt payoff curve no longer loses a plan that never clears.** The chart
  was scaled to the opening balance, on the assumption that a plan starts at its
  highest point. A payment at or below the monthly interest makes the balance
  *rise*, so that line was drawn off the top of the chart and vanished — which
  reads as a broken chart rather than a debt going the wrong way. It now scales
  to the tallest point on screen.

- **The Debt page's projected balance no longer counts a part-month as a whole
  one.** A debt starting on the 31st and read on the 1st was credited a full
  instalment for one day elapsed, reporting the debt smaller than it is. Only
  completed months count now, with a short month billing on its last day.

- **The Savings page's monthly-contribution rate divides by the months the
  account has actually existed**, not by the months asked for. A fund opened
  part-way through the window was reporting a fraction of its real rate, and
  that figure is there to be checked against what you said you contribute. A gap
  in the middle of the window still counts — that silence is real.

- **A subscription's billing day is a whole day.** An even number of recorded
  charges could report "billed around day 15.5".

- **Loan calculator: the vehicle initiation fee now includes VAT**, like the
  mortgage one and like what a lender actually debits — it was capped against a
  VAT-inclusive maximum but returned without VAT. **Transfer duty** no longer
  dips by two rand at the top bracket boundary, where paying more for a house
  briefly cost less in duty.

- **The tax page's capital-gains check no longer overstates what is taxable.**
  Gains above the annual exclusion are subject to a 40% inclusion rate for
  individuals; the message was presenting the whole excess as taxable income,
  overstating it two and a half times.

- **Smaller Dashboard corrections.** The Debt tile no longer reads "0 active"
  while showing a balance. Categories you spent in but never budgeted for now
  show what they cost in the Remaining column instead of a blank cell. The trend
  chart's budget line breaks across months you never budgeted rather than
  claiming you budgeted nothing. The "% allocated" figure is measured against
  budgeted income rather than income that happens to have landed so far. The
  staleness note now says how far behind your balances are.

## 1.11.12 — 2026-08-09

### Added

- **The Dashboard's range pills now follow the size of your vault.** "Spending
  Trend" and "Where it went" each offered 3M, 6M and 1Y and stopped there — the
  same menu whether the vault held eight months or eight years. Past a year of
  imported history both gain **All**; past five years both gain **5Y** as well.

  Each is earned rather than fixed, because a pill that draws the same picture
  as the one beside it is a control that appears to be broken. On three years of
  statements a five-year range, an all-time range and a 1Y range clamped to the
  data are the same chart three times over — so 5Y stays hidden until there is
  more than five years to tell it apart from All, and All stays hidden until
  there is more than a year to tell it apart from 1Y. Under a year, neither
  appears and nothing changes.

  Picking All draws every period the vault holds and drops the "all the history
  imported so far" note, which existed to explain a shortfall All does not have.
  A range you had selected that the vault no longer earns — 5Y after the oldest
  statements are removed — falls back rather than leaving a chart on a span with
  no pill lit to say so.

### Changed

- **"Where it went" compares like-for-like while a period is still running.**
  Nine days of August were being measured against three whole Julys: every
  category that bills late in the month showed a large green fall, every
  category that bills on the 1st showed a rise, and both figures were reporting
  nothing but today's date. The card said spending was down 39% on food in a
  month that had barely started. Each earlier period is now counted only as far
  into itself as this one has run, and the card says so underneath.

- **The change column speaks in rands, not percentages.** It used to print a
  percentage above a size threshold and rands below it, which put two units in
  one column with an invisible rule choosing between them — a category could
  switch unit between months without changing its own behaviour, and a reader
  who wanted to know what "−39%" cost them had to work it out themselves. The
  proportion is not lost: the baseline sits in the column immediately to its
  left. The baseline column also now carries the same wording as the pill above
  it, rather than deriving "12M" over a pill that reads "1Y".

- **Relicensed to the GNU Affero General Public License v3.** Budget Vault stays
  free to use, change and share, personally or commercially. What changes is
  reciprocity: a modified version that is distributed — or that other people are
  given access to over a network — must reach those people under this same
  licence, with its source. Releases up to and including 1.11.11 were published
  under MIT and remain MIT for anyone holding a copy of them; a licence already
  granted cannot be withdrawn. `NOTICE` carries the full history.

## 1.11.11 — 2026-08-09

### Added

- **"What's left" — a new card on the Dashboard, directly below the hero.** The
  hero tells you how much *budget* is left. On day 3 of a period that reads like
  a fortune, while the medical aid, the bond and four debit orders have not gone
  off yet. This card tells you how much *money* is left: what your accounts
  hold, less the charges already scheduled against them before the period ends,
  and what that leaves you per day for the days remaining.

  It counts only charges it can stand behind. A charge that has already gone off
  this period is spending, not a commitment, so it is not counted again — and the
  card names what it left out. Amounts are what was really charged last time, not
  the figure typed on the Services page. Your budget targets are deliberately not
  included: a budget is an intention, not a debit order. And a charge it cannot
  place a date on is not claimed at all, so a weekly budget period never asserts
  a monthly instalment it has no way to date.

  Cash is what your accounts *should* read right now given everything recorded
  since you last confirmed a balance — and an account whose balance carries no
  date is named rather than quietly counted as empty. Open **What's counted as
  committed** to see every charge behind the figure, when it is expected, and
  where its amount came from.

- **"Where it went" now says how this period compares.** Pick a range — last
  month, 3, 6 or 12 months — and each category gains two columns: what it
  averaged over that range, and how far this period has moved from it. Up is
  red, down is green.

  The average covers *completed* periods only. Including the period you are
  standing in would compare a part-month against full ones and paint everything
  green for the first three weeks of every month. A category with too small a
  base shows the rands that moved rather than a percentage that would be
  arithmetically true and practically meaningless, anything within 3% carries no
  colour at all, and a category with no history reads "new" rather than "+100%".

## 1.11.10 — 2026-08-09

### Added

- **The Spending Trend chart can now be inspected.** Pointing at it names the
  period and its three figures, and marks the point being described: a dashed
  crosshair, an enlarged spent dot haloed in that period's own colour — red
  where it broke its budget — small markers on the income and budget lines, and
  the two line legs either side thickened.

  Hover, touch-and-drag and the arrow keys all drive the same readout, which
  carries Spent, Budget and Income against the chart legend's own labels and
  closes on how far under or over budget the period landed. A period with no
  budget set simply drops that row rather than claiming a budget of zero.

  The whole chart is now one hit area resolving to the nearest point, replacing
  the tooltip hung off each dot. A dot is five units across in a thousand-unit
  drawing — about four pixels on a phone — and reaching one with a finger was
  never realistic. The readout is placed as a fraction of the chart rather than
  in pixels, so it lands on the point at any card width, anchors inward at the
  first and last periods instead of hanging off the edge, and flips below the
  point when the point sits too near the top of the card to have room above it.

  Because the chart takes a tab stop now, it also answers the keyboard: arrows
  walk period by period, Home and End jump to either end, Escape dismisses.

### Fixed

- The pointer tooltip on the trend chart was written in English regardless of
  the interface language. It now uses the same translated labels as the legend
  above the chart.

## 1.11.9 — 2026-08-09

### Fixed

- **A split transaction is no longer counted twice against your account
  balance.** Splitting a charge keeps the row the bank actually printed, marks
  it excluded, and adds the parts beneath it. But "excluded" only ever meant
  *out of your income and spending totals* — anything measuring the **account**
  rather than the budget reads excluded rows on purpose, because an internal
  transfer is out of the budget and the money still left the bank.

  So everything that correctly refused to skip excluded rows was, by that same
  refusal, adding split parents to its totals. A R1,000 grocery charge split
  into R600 and R400 moved the implied balance by R2,000. The Accounts page then
  reported drift that did not exist and offered **Use this** on a figure short
  by the whole charge — and accepting it stamps today's date, which is exactly
  what stops those rows counting again, so the wrong balance became permanent
  and silent.

  Four figures were affected, none of them in your budget totals: the implied
  balance on Accounts and on Savings & Investments, the "in / out / N
  transactions" line on an account card, and derived contributions, growth and
  withdrawals on a savings account.

  A split parent now carries a role of its own alongside the Excluded tick, so
  the two meanings stop sharing one cell. It takes both, deliberately: a split
  stays reversible by hand, and unticking Excluded in the markdown has to bring
  the row back everywhere at once rather than in half the app.

  Two smaller faults went with it: a split subscription charge counted as two
  charges by the Services page, dragging the price it reports and the next
  billing date it derives, and the importer indexed the parts as though a
  statement had carried them, so a genuine later transaction matching a part
  could be flagged a duplicate and dropped.

  **If you have split a transaction and accepted an implied balance since,**
  that account's balance may be understated by the split amount. The stamp
  removes the evidence, so nothing can correct it after the fact — confirm the
  balance against your bank once and it is right from there on.

### Changed

- **Transaction files gain a `Split` column — but only the ones with a split in
  them.** Appended at the end, so a file written before it existed loads
  unchanged. A month with no split keeps the exact six-column shape it has
  always had rather than gaining an empty column that records nothing.

## 1.11.8 — 2026-08-08

### Changed

- **The build is now declared where it can be verified.** Obsidian's community
  scorecard checks a release by cloning the source and rebuilding it, then
  comparing the result to the published `main.js`. This repository had no
  `package.json` and no lockfile — the build was a shell script calling `bun` —
  so there was no build the check could run, and it reported the release as
  unverifiable.

  The bundle is now built by `esbuild`, pinned in `package-lock.json` and
  declared in `package.json`, with `build.sh` reduced to a wrapper so the local
  build and the verified build cannot drift. A clean clone rebuilds `main.js`
  byte-identically.

  `main.js` is about 7% larger than before (514KB to 549KB) because esbuild
  minifies less aggressively than bun. Nothing about what the plugin does has
  changed, and the syntax floor is unchanged — the bundle still targets the
  Safari 15 engine that older iPhones run.

## 1.11.7 — 2026-08-08

### Fixed

- **Publishes a current version for the community listing to pick up.** The
  manifest had moved to 1.11.7 with no matching release, which Obsidian reports
  as "no release matches your manifest version" and which blocks scanning and
  distribution entirely.

  No functional change. The code is identical to 1.11.4.

### Changed

- **Relicensed back to the MIT licence.** Budget Vault is free to use, modify
  and redistribute, including commercially. This reverses the PolyForm
  Noncommercial change made in 1.11.2; releases 1.11.2 through 1.11.6 remain
  under PolyForm Noncommercial, and this applies from 1.11.7 onward.

  MIT is a licence GitHub recognises, so this also clears the directory
  review's "the repository does not have a recognized license" finding.

## 1.11.6 — 2026-08-08

### Fixed

- **Re-fires the community scorecard's build verification.** The HIGH finding
  ("release build could not be verified against the private source repository")
  is pinned to the scan that produced it and only clears on a new release event.
  Two earlier attempts were spent before the underlying state was actually
  sound: 1.11.4 landed while the repository was private again, and 1.11.5 was
  cut while seven release tags still pointed at commits a history rewrite had
  orphaned, so a clone could not reach the source those releases were built
  from.

  Both are fixed now — the repository answers 200 to an anonymous request, every
  tag from 1.7.1 onward matches the commit its release was built and attested
  from, and 1.11.5 was confirmed to rebuild byte-identical to its published
  `main.js` from a clean anonymous clone.

  No functional change. The code is identical to 1.11.4.

## 1.11.5 — 2026-08-08

### Fixed

- **The community scorecard could not verify the build.** It reported "release
  build could not be verified against the private source repository" — the scan
  clones the source to rebuild it, and the repository was briefly private while
  the licence was being settled. Attestations kept passing throughout, which is
  what made the finding confusing: the provenance was never in doubt, only the
  clone. The repository is public again, and this release exists to trigger a
  fresh scan, because the finding does not clear on its own when visibility
  changes back — it is pinned to the scan that failed.

  No functional change. The code is identical to 1.11.4.

## 1.11.4 — 2026-08-08

### Added

- **An account can be made from wherever one is asked for.** Creating an account
  used to live only on Accounts and Savings & Investments, so an empty vault
  dead-ended on "add an account first" with no account page in sight. The
  Transactions toolbar and the import review now offer it too, and the import
  review selects the new account as the destination for the rows on screen.

### Fixed

- **The Transactions filters follow the language.** Switching language left
  "All accounts", "All categories" and "Uncategorised" in the previous one.
  The filter selects are deliberately not rebuilt when their contents already
  match — a blind rebuild drops the reader's current selection — but the check
  compared only the account and category names, which a language switch does
  not touch. It therefore held on exactly the render that had to run.

## 1.11.3 — 2026-08-08

### Fixed

- **A period name could name a century nobody meant**, and the tab described a
  cycle it was not running.

### Changed

- The store description now promises the screens that are actually translated
  rather than all of them, and says what the app does instead of only what it
  does not do.

## 1.11.2 — 2026-08-07

### Changed

- **Relicensed to PolyForm Noncommercial 1.0.0** — free for any personal use,
  commercial use not permitted. A NOTICE file records the change.

  Releases up to and including 1.11.1 were published under the MIT licence and
  remain available under it; a licence already granted cannot be withdrawn from
  copies already distributed. The change applies going forward.

  PolyForm Noncommercial is not an OSI-approved licence — by definition, since
  a noncommercial restriction is not open source — so GitHub reports NOASSERTION
  and the directory review warns "no recognized license". That is the standing
  cost of the choice, not a defect.

## 1.11.1 — 2026-08-07

### Fixed

- **Two German strings told you to do the opposite of what they meant.** The
  category step of the setup wizard and the split-transaction warning both said
  *abhaken* — to tick — where the instruction is to **un**tick. Anyone following
  them literally selected every category they had just been told to remove.

- **Grammar across the seven language tables.** Afrikaans had a clause with no
  verb ("waarheen die geld is"), a promise that never finished ("gratis en sal
  altyd wees"), and a plural sentence that referred back to its subject in the
  singular. German had "davon aus gezählt" twice, which is not German. Spanish
  paired a perfect tense with *hace tiempo* in a way that does not parse.

- **Words that were the wrong word.** Afrikaans used *hardloop* — to jog — for
  running the setup wizard. Spanish used *debido* ("due to") for money owed,
  against the *adeudado* used everywhere else. French listed loan tools as
  *calculateurs* rather than *simulateurs de prêt*.

- **Two labels read as nouns instead of verbs.** On the account form, Spanish
  "Cuenta para el presupuesto" and French "Compte dans le budget" both read as
  *account*, not *counts*. They now read as the setting they are.

- **Counts no longer disagree with their nouns.** Seven strings interpolated a
  number without a singular form, so a single item read "1 dae", "1 jours",
  "1 Tagen", "1 días" — and in English, "over the last 1 periods". Each is now
  a plural entry with its own singular, and the views pass the count that
  selects between them.

### Changed

- **Two sentences carried two independent counts each**, which no plural rule
  can agree with at once. Both were reworded so each number follows a label
  rather than preceding a noun that has to match it.

- The debt breakdown on the dashboard read "{amount} accounts" because it
  interpolates money into a slot the wording treated as a count. It now reads
  "{amount} on accounts".

- Spanish and French page names dropped English Title Case — "Dinero adeudado",
  "Sommes dues", "Épargne et placements" — with every in-sentence reference to
  those names updated to match.

- Typographic consistency per language: straight quotes in English and
  Afrikaans, full-width colons and parentheses in Chinese, question marks rather
  than full stops on Japanese questions.

## 1.11.0 — 2026-08-07

### Added

- **The Accounts page is translated.** Group headings, account types, the four
  summary tiles, every card — balance, badges, activity line, the
  reconciliation prompt and its "Use this" button — plus the edit and new-account
  forms with all their field descriptions and validation messages.

  Account types now come from one shared set of labels rather than a second copy
  kept beside the setup wizard's, so the same account cannot read as one thing
  when you create it and another when you edit it.

### Changed

- **The Afrikaans reads like Afrikaans now.** A batch of phrases had been
  translated word by word, which is accurate on each word and wrong as a
  sentence — "Where it went" had become "Waarheen dit is", which is not
  something anyone would say. It now reads "Waar dit gegaan het", and fifteen
  others were rewritten the same way: "dated ahead" no longer comes out as
  "vorentoe gedateer", stale balances are "bereken uit" rather than "gebou uit",
  and "oudste {n} dae uit" became "oudste al {n} dae uitstaande".

- **The plugin is a quarter smaller and starts faster**, on the phone most of
  all. The shipped bundle is built minified from now on: 679KB down to 504KB.
  Nothing about what the plugin does has changed — the missing 175KB was source
  comments and indentation, written for people reading the code and parsed by
  the browser engine on every single load anyway.

### Internal

- A bundle-level smoke test now guards that build. Every other test reads the
  source files directly, so all of them would pass just as happily against a
  bundle that was mangled into uselessness — the new one loads the built
  `main.js` itself and checks it still exports a working plugin.

### Notes

- Eight pages are still English: Tax, Debt, Loan Calculators, Import, Savings,
  Assets, Services and Owed Money.

## 1.10.0 — 2026-08-07

### Added

- **The Dashboard is translated.** The greeting, the big remaining figure and
  its label, the income/budgeted/spent column, the percentages, the budget
  table, the "where you stand" tiles, the trend and split cards and every
  screen-reader description behind them.

- **Card headings across the whole app now translate too.** "Spending Trend",
  "Where it went", "Budget vs Actual", "Where you stand", the chart legend, the
  Transactions filters and buttons, and the Budget page's own header row were
  written into the app's fixed markup and had been missed — so they stayed
  English on every page regardless of the language. They no longer do.

### Notes

- Nine pages are still English: Tax, Accounts, Debt, Loan Calculators, Import,
  Savings, Assets, Services and Owed Money. Their card headings are translated;
  their contents are not yet.

## 1.9.0 — 2026-08-07

### Added

- **The Budget and Transactions pages are translated.** Both now read in
  whichever of the seven languages you have chosen — the totals tiles, the
  table headers, the live "left / over" line under each amount, the filters and
  row counts, the add-transaction dialog, the split flow, the export flow, and
  every screen-reader label along the way.

  Date hints are localised properly rather than shared: German asks for
  JJJJ-MM-TT, French for AAAA-MM-JJ. Counts agree with their own language too —
  Spanish gives "Copiada 1 categoría" against "Copiadas 7 categorías".

### Fixed

- **Changing the language now updates the page you are looking at, not just the
  menu around it.** 1.8.1 re-translated the app's frame; the pages themselves
  were still redrawn from their old text until you switched away and back.

### Notes

- Ten pages are still English — Tax, Accounts, Debt, the Dashboard, Loan
  Calculators, Import, Savings, Assets, Services and Owed Money — along with
  most settings descriptions and the Tax view's country checklists.

## 1.8.1 — 2026-08-07

### Fixed

- **Changing the language now changes the language.** In 1.8.0, picking a new
  one in settings wrote the setting and did nothing you could see: the budget
  view is translated once when it opens, so a view that was already open kept
  the language it opened in until you closed and reopened it. It now
  re-translates in place, immediately, as often as you change it.

  What this covers is the app's frame — the menu, the page titles, the top bar
  and the welcome screen. The pages themselves, most of the settings
  descriptions and the Tax view's country checklists are still English; they are
  the next piece of work, not part of this fix.

## 1.8.0 — 2026-08-07

### Added

- **Budget Vault speaks seven languages.** English, Afrikaans, German, Spanish,
  French, Japanese and Chinese. Pick yours under Settings → Budget Vault →
  Language, or on the first screen of the setup wizard, which is translated too.

  Language is its own setting, deliberately separate from Country. Where you
  live decides how your money is formatted, which date order your bank statements
  use and which tax authority's checklist the Tax view shows. It does not decide
  what language you want to read. Someone in Germany can run the app in English,
  and someone in South Africa can run it in German with South African tax
  handling intact — neither choice drags the other with it.

  If you have never set it, the app follows Obsidian's own display language and
  falls back to English. Afrikaans is the one exception: Obsidian does not offer
  it, so it has to be chosen here.

  Your own words are never touched. Category names, account names, notes and
  every file in your budget folder stay exactly as you wrote them — this
  translates the app, not your budget.

### Notes

- Japanese and Chinese are a first pass. The structure is right, but if a
  financial term reads oddly to a native speaker, the feedback form is the place
  to say so.
- The views, the settings descriptions and the Tax view's country checklists are
  still English for now.

## 1.7.1 — 2026-08-07

### Changed

- **"What net worth is made of" is worth looking at now.** The two bars draw
  themselves in from the left when the page opens, owned first and owed a beat
  behind, and each block carries a soft sheen and a faint glow in its own colour
  instead of sitting flat.

  On a computer, resting the pointer on any block names it and gives you the
  figure and its share — "Investments · R302,000.00 · 9% of what you own" —
  while every other block dims, so you can see how much of the bar one thing
  actually is. On a phone nothing changes: touch and hold still gives you the
  same figure, and no affordance that needs a mouse was invented for a finger.

  The motion is decoration and knows it. It respects your system's reduce-motion
  setting, and on older iPhones it simply doesn't run — the bars draw complete
  rather than half-drawn.

### Fixed

- **A screen reader now hears what the net-worth bars are made of.** The chart
  announces itself as a single image, which meant the per-block descriptions
  underneath it were never read out — you got two totals and no breakdown. The
  description now lists every block on both sides with its amount.

## 1.7.0 — 2026-08-07

### Added

- **An Assets page — what you own that isn't a bank account.** Your house, your
  car, the contents of it, gold, a ring. Net worth was built out of your bank
  balances and your debts, so if you had a bond you read as several hundred
  thousand rand in the hole while living in a house worth several million. The
  loan was counted in full and the thing it bought was not counted at all.

  Anything you list here now counts toward net worth, and shows up as its own
  block in "What net worth is made of" on the Savings page, so the house, the
  car and the ring are told apart rather than lumped together.

  A value is a claim with an age, and the page says so. Each row shows when it
  was last worked out — "valued 6 months ago", "never valued" — and anything
  over a year old is called out above the table and again on the Savings page.
  A year rather than the thirty days a bank balance gets: nobody has a house
  valued monthly, and a warning that fired on every row forever would be one
  you learned to skip.

  Saved to `Assets.md` as an ordinary table you can edit by hand.

- **"Where you stand" on the Dashboard.** Net worth, what you owe, what you have
  lent out and what you have saved were four taps away on four different pages.
  They now sit in a band below the period cards. Nothing in that band moves when
  you change period, and it says so — a figure that holds still while the
  control above it moves looks broken otherwise.

### Changed

- **The Accounts page calls its top figures "In credit" and "Overdrawn".** They
  were "Assets" and "Liabilities", which now means something else one line down
  in the menu. Its "Net worth" also says *across these accounts only* whenever
  there is something on the Assets or Debt page that would make it differ from
  the whole-household figure on Savings — both numbers are true, and now you can
  tell which is which.

### Fixed

- **An out-of-date valuation is now legible in light mode.** The warning amber is
  a fill colour, and as small text on white it measured 2.2:1 — the line telling
  you a figure is stale was the least readable thing in the row. It now has its
  own darker ink and measures 5.4:1. Dark mode is unchanged.

- **Date fields stop borrowing Obsidian's colours.** The "/" separators and the
  empty `yyyy/mm/dd` placeholder were painted from the app's theme rather than
  the plugin's, so with the plugin set to light inside a dark Obsidian (or the
  reverse) they came out the wrong grey on the wrong background. Every date
  field in the app, not just the new one.

- **Hand-typed amounts with spaces or commas are read, not truncated.** A credit
  limit written `15,000` was read as `15` and then written back over your own
  figure the next time anything on that account was edited.

- **"Reload from disk" no longer leaves the Transactions Save button lit** over
  edits it had already discarded.

## 1.6.2 — 2026-08-07

### Changed

- **Each palette now has its own gold.** All four shared the same amber, so the
  big "remaining this period" figure faded to the same warm tail and one of the
  background washes stayed amber whichever palette you were on. Ocean now takes
  an orange, Plum a warm yellow-gold, and Slate a muted bronze — a bright amber
  on a grey palette reads as a mistake rather than an accent. Vault Green is
  unchanged.

## 1.6.1 — 2026-08-07

### Fixed

- **The background follows the palette you picked.** The soft washes of colour
  behind the app and behind the lock screen were painted green whichever
  palette you were on, so Ocean and Plum sat on a faintly emerald background.
  They now take their colour from the palette. Vault Green is unchanged, down
  to the exact shade it always used.

### Changed

- **Export asks where to save.** Choosing Export now opens a dialog with the
  folder to write to, filled in with wherever you sent the last one, and tells
  you what it is about to write before it writes it. The folder is somewhere in
  your vault — Obsidian gives a plugin no way to open your system's own save
  dialog, and a button that worked on the desktop and did nothing on your phone
  would be worse than asking. Once the file is in the vault, sharing it out
  works the way any other note does.

  A folder that fails is never remembered as your default, and cancelling does
  nothing at all.

## 1.6.0 — 2026-08-07

### Added

- **Colour palettes.** A second setting beside Theme, offering Vault Green
  (unchanged, and still what you get), Ocean, Plum and Slate. The two settings
  are independent: every palette has its own light *and* dark version, so
  choosing one never costs you the ability to follow Obsidian's light/dark
  switch.

  Nothing is calculated while the plugin runs. Each palette's colours are
  worked out when the plugin is built and shipped as plain CSS, so switching
  palette costs a phone nothing. Status colours are deliberately left alone —
  red still means over budget under every palette, because a colour that means
  something cannot also be decoration.

- **Export.** A button on the Transactions page writes what you are looking at
  to `Exports/` — transactions and categories, each as a CSV a spreadsheet
  opens and a markdown file you can read (and, on desktop, hand to Obsidian's
  own Export to PDF).

  It exports exactly what is on screen. The account, category, search and
  "whole history" controls you already use decide what goes in the file, the
  file is named after the range, and any filters you applied are written inside
  the document — so a partial export can never be mistaken for the whole set.
  Excluded rows are included and marked, because they are vetoed from your
  totals, not hidden from you; the totals count only the rest, and say so when
  the two differ.

### Fixed

- **A savings balance no longer reports contributions as growth.** The Savings
  page showed `balance − total invested` and called the difference growth.
  Those agree only while the invested figure keeps pace with every
  contribution, and nothing made it: a monthly debit order moved the balance,
  left the baseline behind, and the gap was then presented as performance.
  Measured against four real accounts it was wrong on all four — most starkly
  on a tax-free account where contributions outweighed real growth by roughly
  twenty to one. The page now reports the shape every provider statement uses:
  opening, plus contributions, plus growth, less withdrawals.

- **Listed services are now measured against what actually left the account.**
  The Services page is a list of what you believe you pay, and nothing had ever
  compared it to your statements. On the vault this was built against, four of
  six listed services disagreed — a fibre line listed R80 under its real price,
  a subscription that had quietly risen 19%, and one still marked active whose
  last charge under that name was five months earlier. Matching is by merchant
  rather than by budget category, because a phone contract and a cloud
  subscription commonly share a category, and when nothing matches you are told
  so rather than shown another company's debit order.

- **One broken dashboard card no longer takes the rest of the page with it.**
  Each card now fails on its own and says so in place, instead of stopping
  every card below it from rendering.

### Changed

- Debt rows show where the payment schedule says the balance should be, Owed
  Money shows how long the money has been out, and Services offers the next
  billing date it works out from your history beside the one you typed.

## 1.5.0 — 2026-08-07

### Fixed

- **Net worth counts everything you owe.** The liabilities figure on the
  Savings page was built from account balances alone, so a card in overdraft
  counted and a home loan on the Debt page did not. The tile and the chart
  beneath it both read from the same short definition now — assets are the
  positive balances, liabilities are the negative ones *plus* every active
  debt row — so the headline number and the picture under it can no longer
  disagree.

  A credit card can honestly be tracked as an account or as a debt row, and
  nothing stops you doing both, which would count it twice. That case is
  reported rather than guessed at: names are free text, and any rule for
  matching "Discovery" against "Discovery Bank" would be wrong on real data
  in both directions. You are told the overlap is possible and get to look.

### Added

- **Every stated balance now says how old it is.** A balance is something you
  typed, not something the vault knows, and one confirmed in March should not
  prop up a net-worth figure read in August. Balances unconfirmed for more
  than 30 days are counted and disclosed where the total is stated. An
  account that has never been confirmed says so, rather than reporting zero
  days.

- **Moving your own money between your own accounts stops counting as income
  and spend.** An import that names another of your accounts by its number is
  recognised as a transfer and arrives excluded. It is excluded *by name* —
  the row says what made it so, so a figure that looks missing later has a
  trail rather than a mystery.

### Changed

- **Two categories can no longer wear the same colour on the donut.** Category
  colours are yours, one per file, and nothing ever stopped two files carrying
  the same one — the vault this was measured on had 15 categories on one red
  and 10 on one blue, which drew a chart that could not be read. Duplicates are
  now separated at draw time, the biggest wedge keeping the colour its file
  asks for, and nothing is written back to your files.

  Two colours also no longer have to be *identical* to be a problem: near
  matches are separated too, because a wedge of `#3b82f6` beside one of
  `#0d6efd` is the same blue to the eye whatever the files say. The stand-in
  colours are never red — red already means "over budget" on the trend chart
  and in the budget table, and a category wearing it would have the dashboard
  signalling something it does not mean.

- **"Where it went" links through to the spending behind it.** A wedge or a
  legend row opens Transactions filtered to that category, for the period on
  screen rather than all of history; a second button on each row opens the
  category's own note. The "Other" row stays inert — it is a bucket of several
  categories, so neither action has a single thing to point at.

## 1.4.1 — 2026-08-06

### Fixed

- **"Tidy categorisation rules" now leaves a way back.** The command can
  delete most of your rules file in one click — 832 of 1,342 on the vault it
  was built against — and until now the only thing in front of that was the
  preview. The preview still lists every removal, but nobody reads eight
  hundred lines in a dialog, so the rules as they were are now saved to
  `Data/Categorisation Rules.pre-tidy-<date>.csv` before anything is deleted.
  If that file cannot be written, nothing is deleted at all.

  Tidying twice in one day keeps the *first* backup rather than replacing it:
  the earlier file is the one that predates both deletes, and it is the copy
  worth having.

## 1.4.0 — 2026-08-06

### Added

- **Charts on the pages that already held the numbers.** A spend trend and a
  category-split donut on the dashboard, a net-worth stack on savings, and a
  payoff curve on debts with a range you pick once and it remembers. Drawn as
  plain inline SVG — no charting library, because one would outweigh the whole
  plugin to draw four static pictures on a phone. Colours are read from the
  theme at draw time, so they follow a light/dark switch instead of staying
  painted in the theme you left.

- **A "Tidy categorisation rules" command.** Every merchant you categorise
  writes a rule, so the rules file only ever grew — and most of what
  accumulated was a longer version of a rule that already gave the same
  answer. On a real 1,342-rule vault, 832 of them could never have changed an
  import's outcome. The command finds those and shows you the full list, with
  the rule that covers each one, before anything is deleted.

  It does not guess from the look of a pattern. Each candidate is removed and
  every transaction description in your vault is re-categorised; the removal
  is only offered if every single answer comes out identical. Rules that match
  nothing yet are kept and told to you separately — a rule with no
  transactions behind it may just be waiting for one.

### Changed

- **Statements that aren't comma-separated UTF-8 now import.** A semicolon- or
  tab-delimited export used to arrive as one unreadable column, and a
  windows-1252 or UTF-16 export imported merchant names full of replacement
  characters — which then became a permanent rule matching a name your bank
  will never send again. Both the separator and the encoding are now read from
  the file instead of assumed.

- **Categorising a merchant no longer writes a rule that changes nothing.** If
  your existing rules already put that description in that category, no rule
  is added. The rules file settles instead of growing with your history.

### Fixed

- Import matching no longer walks a rules list padded with entries that could
  not affect the result — the same work, over a list that stops growing.

## 1.3.6 — 2026-08-05

### Changed

- **The setup wizard no longer offers "Calendar month" and "Payday to payday"
  as if they were different things.** They were the same setting: a calendar
  month is simply a budget month that starts on the 1st, and both options ran
  the same code and wrote the same file. Worse, neither name appeared anywhere
  in **Settings → Budget Vault**, which has only ever had a *month start day*
  and a *period length* — so the wizard and the settings screen were teaching
  two different ideas of one setting. The wizard now asks the same two
  questions the settings screen does, in the same order: **how often are you
  paid**, then either **which day your budget month starts** (with "choose 1
  for an ordinary calendar month" said plainly) or **when you were last paid**.
  Nothing about how periods are stored or calculated has changed, so existing
  budgets are completely unaffected.
- **"Month start day" in settings now mentions that 1 gives you an ordinary
  calendar month.**

### Fixed

- **Re-running the setup wizard on a budget with an unusual pay cycle no longer
  shows you the wrong one.** If `period_days` in your `Settings.md` was set by
  hand to something outside the offered list — every 10 days, say — the
  wizard's dropdown had no such option and fell back to displaying "Every
  week". Your real setting was kept and written back correctly, but what you
  saw was wrong. Both the wizard and the settings screen now list the value you
  actually have.

## 1.3.5 — 2026-08-05

### Fixed

- **Closing the setup wizard on its very first screen no longer hides it
  forever.** Tapping outside the wizard, or pressing Escape before you had read
  it, counted as "no thanks" and the wizard never opened again — which on a
  fresh install left you with an empty plugin and no visible way to set it up.
  Closing it on the welcome screen now simply asks again next time. Closing it
  partway through is still taken as a real answer, and the message that appears
  now points at **Settings → Budget Vault → Run setup wizard**, not only at the
  command palette.
- **Choosing a country in the wizard now updates the currency you can see.**
  The country sets the currency, but the currency control was drawn before that
  happened, so picking, say, the United Kingdom left "R" on screen while "£"
  was what actually got saved. The two now always agree, and they share one
  step instead of asking the same question twice in a row.
- **The privacy splash no longer greets you with "Welcome back" the first time
  you ever open the plugin.**

### Changed

- **Every step of the setup wizard now has a name, not just a number.**
  "Step 3 of 7" told you how far along you were but not what you were being
  asked.
- **The wizard explains how budget periods are named.** If you are paid on the
  25th, the period running 25 August to 24 September is called *September* —
  the whole app works that way, and nothing said so. The payday step now works
  it out using the day you actually entered, and the pay-cycle step shows the
  date your current period started. The 1–28 limit on paydays is explained too,
  along with what to do if you are paid on the last day of the month.
- **The wizard checks your answers in the window, next to the fields.**
  Problems used to appear as a small message in the corner of the screen, away
  from the step it was about, easy to miss on a phone and sometimes behind the
  wizard itself.
- **The category step is grouped by kind, with colour previews and
  Select all / Select none.** Twenty ticked boxes in one flat list was a wall.
- **The "found an existing budget" message is now a note on the next step
  rather than a screen of its own,** and it is honest about what connecting
  does and doesn't change: your categories, accounts and transactions are left
  alone, but the settings in `Settings.md` are rewritten.
- **The last step says what to do next** — set your category amounts on the
  Budgets page, then import your bank's CSV — and warns you that the budget
  opens behind the tap-to-enter privacy screen, so that is no longer a
  surprise the moment setup ends.
- **Cancel moved away from Back and Next** in the wizard, where it was one
  mis-tap from leaving setup.

## 1.3.4 — 2026-08-05

### Fixed

- **The Import button in the header now shows a focus ring on older iPhones and
  iPads.** If you move through the app with a keyboard rather than taps, every
  button draws a ring when it takes focus so you can see where you are. That
  ring is drawn with a rule older Safari doesn't understand, and the app keeps
  a plain-focus copy of every one of them for those devices — but the header
  Import button was added without its copy, so on iOS 15.0 to 15.3 it was the
  one control you could tab to and not see. It has been missing since 1.0.27.
  A test now checks the two lists against each other, so a button can't be
  added to one and forgotten in the other again.

## 1.3.3 — 2026-08-05

### Fixed

- **Your debt-to-income figure no longer climbs just because the week is
  young.** If you are paid on a cycle rather than monthly, the Debt page works
  out a monthly income by averaging recent periods — and it was counting the
  period you are currently in, which has only had part of its days. Before your
  pay landed, that part-period pulled the average down, and because the figure
  is a ratio, a lower income showed as a *higher* percentage. The number crept
  up through the week and dropped again on payday, and on a weekly cycle it
  could sit around 8% too high — enough to put a healthy household in red
  against the 36% mark on nothing more than the day of the week. Only finished
  periods are averaged now, so the figure holds steady. If you have just set
  the vault up and have no finished periods yet, it still shows what it can and
  now says it is going on this period so far.

- **The income average now keeps to the window it was meant to use.** It aims
  to cover two to four months. On a two-week cycle it was reaching for about
  4.1 months — just past its own limit. Harmless in practice, because pay lands
  every period on that cycle, but it was luck rather than intent.

## 1.3.2 — 2026-08-05

### Fixed

- **A last-payday date that isn't a real date now falls back cleanly instead of
  quietly counting from somewhere else.** Only reachable by editing
  `Settings.md` by hand, but the two halves of the app disagreed about it: the
  file reader accepted anything shaped like a date, so `2026-13-45` was stored
  as a live two-week cycle, while the period maths refused to run it. The
  result was a settings screen showing a pay cycle the app wasn't using. One
  test now decides what counts as a date, and the file reader, the period
  maths, both settings screens and the setup wizard all use it.

- **A budget file named for a month that doesn't exist is no longer opened.**
  `Budgets/2026-13.md` was treated as a real period: it produced a normal
  31-day window you could page through, titled "undefined 2026". Month names
  must now be 01 to 12.

## 1.3.1 — 2026-08-05

### Fixed

- **Changing your pay cycle length no longer strands you between periods.**
  Going from weekly to every-two-weeks (or every-two-weeks to every-four) left
  the app sitting on a date that was no longer the start of a period. The dates
  it showed straddled two real periods, and the back and forward arrows walked
  that wrong track forever — only "jump to current period" brought you back.
  A budget saved while it was wrong went into a file no later period could
  open, and the Budgets page didn't count it among the ones waiting for you.
  Period names are now checked against your actual pay cycle rather than just
  their shape, so changing the length puts you on a real period straight away.
  Moving your last-payday date by a few days had the same effect, and is fixed
  by the same change.

- **The "your budgets are still here" message now appears when you switch
  between two pay cycle lengths.** It only spoke up when you moved to or from a
  payday month, so the one case that quietly puts half your budget files out of
  reach — weekly to every-two-weeks — said nothing at all.

- **A pay cycle whose last-payday date isn't a real date now falls back to the
  payday month** instead of producing a period with no name.

### Changed

- **Debt-to-income now reads the same in every week of the month.** On a weekly
  cycle a monthly salary lands in one week out of four, so three weeks showed
  no ratio at all and the fourth multiplied a single paycheque by 4.35. The
  income figure is now averaged over a window of a few months — thirteen weeks
  for a weekly cycle, chosen so it catches the same number of paydays every
  time — and the percentage stays put. A vault with only a week of history is
  still scaled up rather than averaged into nothing, and a payday month is
  untouched: the period is already a month.

## 1.3.0 — 2026-08-05

### Added

- **Changing the period length no longer looks like losing your budget.**
  Switching between a payday month and a pay cycle leaves your existing budget
  files untouched in the vault, but they can't be shown at the other length —
  so every category came back with an amount of zero and nothing said why. The
  Budgets page now explains it: how many files are waiting, which one is the
  most recent, and that they return the moment you change the length back. The
  settings screen says the same thing at the moment you switch, since that's
  where the surprise is made.

  There's also a one-tap way to bring the categories and notes across from your
  last budget. It deliberately does **not** bring the amounts: halving a monthly
  figure is right for groceries and wrong for rent, and nothing on screen would
  tell you which line had been guessed at. The tedious part is carried; the
  judgement is left to you.

## 1.2.1 — 2026-08-05

### Added

- **The setup wizard can now set up a pay cycle.** 1.2.0 added fortnightly and
  weekly periods but only offered them in Settings, so anyone going through the
  wizard was set up monthly with no sign the option existed. The budget-period
  step now offers a third choice — a pay cycle — and asks how often you're paid
  and when you were last paid. The first budget file it creates is named for
  the right period, so a new fortnightly vault opens on a real period instead
  of an empty page.

  Re-running the wizard against a vault that already uses a pay cycle now shows
  that cycle rather than presenting it as monthly and writing that back.

## 1.2.0 — 2026-08-05

Budget periods no longer have to be monthly. Requested in
[#1](https://github.com/RuanPienaarCode/budget-vault/issues/1).

### Added

- **A pay cycle that isn't a month.** Budget periods can now run on a fixed
  number of days instead of a payday month, so a fortnightly or weekly pay
  cycle gets budget windows that line up with it. Two settings: **Period
  length** — monthly, every week, every 2 weeks, every 4 weeks — and **Last
  payday**, one recent payday everything else is counted from. Any recent one
  will do; only where it falls within the cycle matters, so an earlier or later
  payday gives the same result.

  Monthly bills land in whichever period they fall in rather than being spread
  across several. That lumpiness is the point: the question a payday-aligned
  budget answers is whether this pay covers what's due before the next one.

  Nothing changes for anyone who leaves the period length on monthly, which is
  the default and what every existing vault already has. Switching between the
  two leaves both sets of budget files in place — the ones the other length
  can't address simply wait, and come back if you switch back.

- **Accounts that sit outside the budget.** `budget: false` in an account's
  frontmatter takes it out of the household income and spend totals — an
  investment or tax-free wrapper whose interest isn't income and whose debit
  orders aren't spending. Absent means in, so no existing vault's figures move.
  Only the arriving leg is suppressed; the money leaving your cheque account is
  still budgeted, which is what stops a transfer being counted twice.
  Transactions keeps listing every row, so nothing goes invisible.

- **An Accounts page that makes a balance trustworthy, not just displayed.** A
  KPI row, a reconciliation line comparing the last confirmed balance against
  what the transaction history implies, a staleness badge when nobody has
  confirmed a balance in too long, credit-card utilisation, and the account
  name as a drill-through to that account's transactions. The edit form
  validates every field before assigning any of them, so a rejected value can't
  leave a half-applied account on disk.

### Fixed

- **The privacy gate was reachable by keyboard on older iPhones.** The gate and
  the closed drawer both rely on `inert`, which is Safari 15.5+ while this
  plugin supports iOS 15.0. On 15.0–15.4 the attribute parsed and did nothing,
  so Tab walked into the balances behind a gate whose entire purpose is that it
  can't. The behaviour is now reproduced by hand where the attribute is absent.

- **Bar and meter fills had never animated.** Every call site built the element
  at its final width before appending it, so the first style resolution held
  the end value and the declared transition had no state to run from. They now
  animate from a keyframe that takes its target from the element's own computed
  width — nothing for a hidden pane to starve, and the width stays authoritative
  if the animation is skipped.

- **Checkboxes were 15×15 with no padding** — the most-tapped control in the
  app, one per row on a phone, under the 24px WCAG 2.5.8 minimum already
  applied to the row buttons.

- A household name containing a quote lost it rather than escaping it. An
  out-of-range month start day now says so instead of silently keeping the old
  one. Focus rings moved onto a per-theme token — the hardcoded literal was a
  green from a superseded palette — and the reduced-motion block gained the four
  selectors it was missing.

- **Debt-to-income no longer overstates itself on a non-monthly cycle.** The
  ratio divided monthly debt payments by a single period's income while showing
  a monthly threshold, so a fortnightly household paying 20% of its income to
  debt was shown 43.5% in red and told lenders treat that as stretched. Income
  is now scaled to a monthly equivalent, and the label says so, so the figure
  can be checked rather than merely believed. Monthly budgets are unaffected.

## 1.1.0 — 2026-08-03

Two new pages. The version moves to 1.1.0 rather than another 1.0.x because
this adds features rather than fixing them. 1.0.31 was prepared but never
released; the support link it carried ships here instead.

### Added

- **Debt.** Every debt the household owes, what the interest is costing this
  month before a cent of principal moves, and a payoff plan. Three runs sit
  side by side — minimum payments, snowball (smallest balance first), avalanche
  (highest rate first) — with a debt-free date for each and what the method
  saves against doing nothing. Set a budget category on a debt and the page
  reads its real payments out of your transactions, so what you meant to pay
  and what actually left the account sit next to each other. Saved to
  `Debts.md`, which is a plain markdown table you can edit by hand.

- **Loan Calculators.** A scratchpad for a purchase you have not made yet, so
  nothing here is saved. *Home loan*: price, deposit, rate and term, plus what
  buying actually costs on the day — SARS transfer duty, bond registration,
  transfer costs and the initiation fee — and the cash you need upfront.
  *Vehicle finance*: the same shape with a term in months, an optional balloon,
  and the service fees and rough insurance that turn an instalment into what
  the car costs a month. Both show a year-by-year amortisation.

  The deposit takes an amount or a percentage, whichever you know. Transfer
  duty is exact arithmetic on the SARS 2025/26 table; the conveyancing figures
  are interpolated from the guideline tariff and will differ from your
  attorney's quote. Outside South Africa the repayment maths still works and
  the local-cost cards drop away.

- **An optional support link in settings**, for anyone who wants to fund the
  work. Off unless you go looking for it; the plugin still never touches the
  network.

## 1.0.30 — 2026-08-02

### Fixed

- **A second table in a budget or transactions file was merged into the first.**
  The file reader collected every table row in a file without noticing where one
  table ended and the next began, and every reader then dropped just one header
  row. So if a `Budgets/YYYY-MM.md` or `Transactions/<account>/YYYY-MM.md` file
  had a second table under it — a note to yourself, something a script wrote —
  its rows were folded into the real one and its heading row turned into a
  budget line: a category literally called "Category", counted in your totals.
  Because the app rewrites these files from what it read, the next save made
  that line permanent. Files now stop at the end of the first table, which is
  also where the table visibly ends when you look at the note. Nothing the app
  writes itself could trigger this, and no existing file in a normal budget
  folder is affected — but a hand-edited one could be, and it changed your data
  silently rather than complaining.

- **The "which column is which?" screen opened on a setting it would reject.**
  Date and Description both started on the first column, so the first press of
  "Use these columns" always failed with "Date and Description are the same
  column". It now opens with the two pointed at different columns, picked by
  reading the file the same way automatic detection does.

- **A warning on that screen could outlive the problem it described.** Correct
  the mapping after a rejected attempt and the old red sentence stayed on
  screen. It now clears when you press the button.

- **Opening the plugin left keyboard focus outside the app.** After tapping
  "Enter budget" for the first time in a session, focus stayed on the page
  behind rather than moving to the view, so the first Tab started from the top
  of Obsidian instead of from your budget. Later unlocks already did this
  correctly; the first one now matches.

## 1.0.29 — 2026-08-02

### Fixed

- **A very short statement could import the running balance as the amount.**
  On a statement with no header row and only three transactions, the importer
  had too little to work with to tell which of the two number columns was the
  amount and which was the running balance — and it picked wrong, silently. A
  R250 expense imported as R4 750 of income, and nothing on the review screen
  said so. The importer now recognises when a file is too short to prove which
  column is which and asks you instead, using the same "which column is which?"
  screen an unrecognised bank already gets. Longer statements are unaffected —
  from four transactions up there is enough of a balance trail to settle it
  automatically, as before.

## 1.0.28 — 2026-08-02

### Added

- **Nedbank statements now import — both the cheque account and the credit
  card.** Nedbank exports with no header row at all — just a short account
  preamble and then the rows — so the importer rejected the file outright. It
  now reads the layout from the shape of the rows instead: the date leads, the
  amount sits at the right, and the description is between them. The two
  statements aren't the same shape, and both are handled: the cheque account's
  trailing running-balance column is recognised and left out, and the credit
  card's second date column is stepped past rather than mistaken for the
  description. Dates written without separators (`23Jul2026`) are understood
  too.

- **Any bank can now be imported, even one the app has never seen.** If a
  statement isn't recognised automatically, the import screen now shows you the
  file's first rows and asks which column is the date, the description and the
  amount (or money out / money in, plus an optional balance). Previously an
  unrecognised export was simply refused. A second text column can be mapped as
  "extra detail" for statements that split the payee from the reference.

- **"Columns wrong?" on the review screen.** Auto-detection still runs first and
  usually gets it right, but you can now correct it — the mapper opens
  prefilled with what was detected, against the file you already dropped.

- **Amounts are checked against the statement's own balance column.** Where a
  statement carries a running balance, the importer verifies that the amounts
  actually reproduce it. If a bank lists money out as a positive number, that
  check catches it and the signs are corrected — otherwise every expense would
  have imported as income. If the amounts can't be verified, they are imported
  unchanged and the review screen asks you to spot-check the signs. Nothing is
  ever silently corrected on a guess.

### Fixed

- **Capitec month-end rows landed in the wrong month.** Where a statement
  carries both a posting date and a transaction date, the posting date now wins
  — it is the one the balance column follows. Capitec timestamps February's
  interest just after midnight on 1 March, which previously filed it under
  March.

- **Dates with a time on them** (`2026-07-23 20:50`) were parsed by the
  JavaScript engine rather than by the plugin, which reads them differently on
  iPhone than on desktop. They are now parsed explicitly, like every other date
  format.

## 1.0.27 — 2026-08-02

### Added

- **Import a statement from anywhere in the app.** A new import button sits in
  the top bar, next to your initials. Tap it from any screen and it takes you
  to the Import page and opens the file picker straight away, so choosing a CSV
  is one tap instead of opening the menu first. If you already have an import
  waiting to be reviewed, it just takes you back to that review rather than
  discarding it.

- **Privacy splash screen.** The budget is now covered by a welcome screen
  until you tap "Enter budget" — when you open it, and again whenever Obsidian
  goes to the background. Nothing is read from your vault until you tap, so no
  balances appear in the app switcher or over your shoulder. It is on by
  default and can be turned off in **Settings → Budget Vault**.

- **Send feedback.** A button in **Settings → Budget Vault** opens a form in
  your browser for bug reports and feature requests. Nothing from your budget
  is attached or sent — the plugin itself still makes no network requests of
  its own.

## 1.0.26 — 2026-08-01

Compatibility pass for older iPhones and iPads. **Nothing changes on an
up-to-date device** — every fix here only takes effect on iOS 15, the oldest
version Obsidian Mobile still supports. Updating is worthwhile only if you use
the plugin on an older phone or tablet.

### Fixed

- **Cards, badges and tints no longer come out blank on older iPhones.** The
  colours throughout the app are blended at display time, and that blending was
  added to Safari after iOS 15. On an older phone the affected backgrounds were
  simply skipped, so parts of the app lost their shading: the top bar its
  frosted tint, inline code and table section headers their grey wash, the
  import review its emerald highlight, the card headers their hairline. Each of
  these now has a plain-colour stand-in that older phones use instead. Newer
  devices are untouched and still get the blended colours.

  The current-period marker in the import review never actually broke — the
  emerald bar down the left of those rows always drew correctly — but the soft
  tint behind it was missing. That tint is now back.

- **Keyboard focus outlines return on iPads running iOS 15.0–15.3.** The app
  marks which control has keyboard focus using a rule those specific versions
  do not recognise, and Safari discards the entire rule when that happens — so
  on those iPads no control ever showed a focus outline, making the app very
  hard to navigate with an external keyboard. Those versions now fall back to a
  simpler outline rule. The trade-off is that on those devices the outline also
  appears briefly on tap; every other device is unaffected.

### Changed

- **Dropped a CSS property that Obsidian's community plugin review flags.** The
  hidden-label helper used two properties that do the same job, one modern and
  one long-established. The modern one is reported as only partially supported
  regardless of how it is used, which counts against the plugin's review score.
  It has been removed; the other property was already doing the work, so screen
  readers and the visible layout both behave exactly as before.

## 1.0.25 — 2026-07-30

Small navigation and table-readability pass.

### Added

- **The Budget Vault logo in the top bar is now a link to the Dashboard.**
  Tapping the wallet icon or the title takes you home from any page, the way a
  logo does on a website. It is a real button, so it is reachable by keyboard
  and announced as "Go to Dashboard"; the old markup was inert text.

### Fixed

- **Amounts no longer wrap onto two lines in narrow panes.** In a phone-width
  pane the money columns got tight enough that a figure broke after the
  currency symbol, which doubled the height of every row it hit and left the
  Dashboard's Budget vs Actual table looking ragged. Amounts now stay on one
  line and the table scrolls sideways instead, which it was already set up to
  do. The category progress bar gives up a little width to help it fit.

- **Table rows sat flush against the screen edge on phones.** Full-bleed table
  cards now keep a 5px rim, so the first and last columns read as inside the
  card rather than touching the bezel.

## 1.0.24 — 2026-07-30

Housekeeping only — **no functional change**. The plugin behaves exactly as
1.0.23; `main.js` and `styles.css` are byte-identical. Updating is optional.

### Changed

- **Test fixtures and code comments no longer use real bank-statement data.**
  Several tests and comments illustrated the duplicate-detection rules with
  descriptions, amounts and dates copied from a real statement — including
  merchant names carrying suburbs, a masked card number and transaction
  reference codes. This repository is public, and that material does not
  belong in it.

  Everything is now synthetic, chosen to preserve the property each test
  actually pins: the common-prefix lengths that drive merchant matching, the
  masked-card pattern, and the digit-ratio thresholds in `learnPattern`. Every
  suite passes with the same number of checks as before.

  Retailer and bank names elsewhere are unchanged — naming the banks it imports
  from is what the importer is for, and those identify nobody.

  This release exists so the newest tag points at a source tree free of that
  data; the published `main.js` never contained it, since the bundler strips
  comments.

## 1.0.23 — 2026-07-30

Import no longer discards a transaction that legitimately repeats. No
file-format change.

### Fixed

- **A repeated transaction could be dropped and never recovered.** Duplicate
  detection held the existing transactions in a membership set — it could
  answer "has this date/description/amount been seen before?" but not "how many
  times?". Some transactions genuinely repeat identically: three `Returned
  debit order fee` -9.00 on one day, two shop visits of the same amount.

  When an early statement listed such a charge once and a later statement
  listed it twice, the second copy matched the same single entry, was flagged a
  duplicate, and never imported — on that statement or any statement after it.
  It was silent: the row appeared under "duplicates skipped", so nothing looked
  wrong, and the transaction was simply absent from every total from then on.

  The index now counts occurrences instead of testing membership, and the
  statement's copies are matched against the vault's copies one for one. The
  Nth identical row is a duplicate only while the vault still has an Nth
  identical row to pair it with; beyond that it is a real transaction and
  imports normally.

  The same fix applies to the near-duplicate pass added in 1.0.22, which
  identified candidates by their key — so two identical pending rows collapsed
  to one and only one of them could be matched. Candidates are now tracked
  individually.

  Replayed across a run of overlapping statements, imports are now lossless:
  every transaction on the final statement survives, where the previous
  behaviour dropped one.

## 1.0.22 — 2026-07-30

Import no longer duplicates a card transaction when the bank rewrites it
between statement exports. No file-format change.

### Fixed

- **Duplicate transactions after re-importing an overlapping statement.**
  Card charges arrive twice from the bank: first as `Pending`, carrying the raw
  terminal descriptor and a provisional timestamp, then again a few days later
  once they settle, with a normalised merchant string and a new time.

      8 Jun export   2026-06-08 12:07  "GROCER ONE TERM0099 ZA"  Pending
      22 Jun export  2026-06-08 20:13  "GROCER ONE CITYVILLE"   Apple Pay

  Duplicate detection keyed on `date|description|amount|account`, and **two of
  those four fields change when a charge settles** — so the settled row read as
  brand new and landed next to the pending one it was meant to replace. Both
  flavours occur: the description rewritten, and the date shifted by a day
  (which can duplicate a whole day of debit orders at once).

  Import now runs a second pass for this. A row is flagged when it matches an
  existing transaction on account and amount, falls within four days, and shares
  a merchant stem — **and** the incoming statement no longer contains the row it
  matched. That last condition is what makes it safe: a pending row *vanishes*
  from later exports once it settles, so a still-present row can never be
  absorbed by a different one. Without it, two same-amount international fees a
  day apart would collide on their shared prefix.

  Flagged rows are **unticked and labelled with the transaction they collided
  with — never silently skipped**, so a genuine second identical purchase is one
  click away. Replayed over four years of real statements, this removes every
  pending/settled duplicate while suppressing no real transaction that the
  previous behaviour kept.

### Added

- **Declarative settings on Obsidian 1.13+.** The settings tab is now also
  described through `getSettingDefinitions()`, which 1.13 renders itself. Older
  versions keep the existing imperative tab unchanged. Both describe the same
  settings, and a test asserts they stay in step.

## 1.0.20 — 2026-07-30

Split transactions, a Budget totals strip, and the end of a family of layout
bugs caused by Obsidian's own stylesheet reaching into the plugin.
No file-format change.

### Added

- **Split a transaction across categories.** One bank line often covers two
  things — half the supermarket shop is groceries, half is household. Each row
  in Transactions now has a split button that carves it into parts with their
  own category and note. The parts must sum to the original exactly; the modal
  will not let you submit while there is a remainder.

  The original line is **kept and marked Excluded** rather than deleted. Every
  total is computed from non-excluded rows, so the period figures are identical
  before and after a split — and because the CSV importer dedupes on
  `date|desc|amount|account`, keeping the original means re-importing the same
  statement can't re-add the line on top of its own parts. It is reversible by
  hand in the markdown: untick Excluded and delete the parts.
- **Budget page totals strip.** Three tiles — total income, total budgeted,
  total spent — repeated above and below the category table, so the totals stay
  in reach at either end of a long list. They read the live draft, so they move
  as you type rather than after you save.

### Fixed — Obsidian's stylesheet was reaching into the plugin

All three of these are the same root cause: `app.css` rules that match the
plugin's own markup and beat its rules on specificity. They are now answered by
name rather than by hoping source order wins.

- **Cards were never actually full-bleed on a phone, and rows were cramped.**
  Obsidian ships its own `.card` class. The plugin's `.card` declared colours
  and radius, so those were safe — but `margin: 0 10px`, `padding: 15px 30px`
  and `display: flex` fell straight through, and `.workspace-leaf-content
  .view-content` added another 12px of gutter each side. That is ~80px of a
  375px screen gone before the first table cell, which is why the earlier
  full-bleed passes looked like they had done nothing: they trimmed
  `.main-content` and `.body-pad` while the real gutters were elsewhere. The
  Transactions table now gets 373px of a 375px screen instead of 269px. Cards
  also square their sides at the screen edge instead of showing two clipped
  corners.
- **In light mode, note fields turned black under the cursor and the Excl.
  checkboxes were dark squares.** The plugin's theme is its own setting, so it
  can legitimately run light while Obsidian runs dark — and then
  `input[type=text]:hover` (more specific than the plugin's `.form-control`)
  repainted the field with Obsidian's dark form-field colour, while Obsidian's
  `color-scheme: dark` made the UA paint the native checkboxes dark. The plugin
  now pins `color-scheme` to its own theme and re-points the host variables
  those rules read at its own palette, which fixes the mismatch in both
  directions.
- **A stray ✓ at the top-left corner of every card.** Obsidian draws a
  checkbox's tick as an absolutely-positioned `::after` on the input, which
  only lands correctly because Obsidian also makes the input `position:
  relative`. The plugin restores the native checkbox and resets that to
  `static` — so the tick went looking for the nearest positioned ancestor,
  found `.card`, and painted itself at the card's corner, one per ticked box.
  The native control draws its own tick, so the overlay is now switched off.

### Added — tests

- `tests/split-transaction.test.cjs` — guards the split arithmetic (parts sum
  exactly, cent-rounding so `0.10 + 0.20` balances `0.30` while a one-cent
  shortfall still blocks), the sign coming from the parent, and the on-disk
  shape including that non-excluded rows total exactly what they totalled
  before the split. Runs in bare node, wired into `build.sh`,
  negative-control-proven.

## 1.0.19 — 2026-07-29

The structural half of the audit — the work deliberately held back from 1.0.18
so that data-integrity fixes and refactors did not ship in the same release.
No file-format change.

### Changed — structure

- **Unsaved-work detection can no longer be forgotten.** Each view registers its
  own dirty predicate instead of `hasDirty()` enumerating four different
  mechanisms. The old shape failed *open*: a view missing from that list looked
  clean to the file watcher, which then reloaded the vault over the user's
  edits. The Budget page's state, which lived only in a button's `disabled`
  attribute, is now backed by a real flag.
- **`ctx` collisions throw at mount.** Sixty-five keys shared one flat namespace
  with no detection; a silent overwrite would have surfaced later as "the wrong
  function ran".
- **`render` and `switchView` are available to every module.** They were
  attached after the register chain, creating an unwritten "destructure
  everything except these two" rule. The load-bearing register order is now
  documented where it is easy to break.
- The Tax page's per-field refresh lists collapsed into one `refreshDerived()`.
  Each handler used to name its own dependents in a comment — knowledge that
  grows with every field. The rule is now stated once: a handler may rebuild any
  subtree with no focusable controls in it, never the one holding the control
  that fired.

### Changed — performance

- **The transactions table renders 100 rows at a time** with a "show more"
  control, instead of building up to 800 at once and rebuilding all of them on
  every search pause and filter change.
- **Category cells are a button until first use.** A native `<select>` is the
  most expensive control in a mobile WebView; at a full page this is the
  difference between zero and a hundred of them.
- **The import review is paged too.** It previously rendered every parsed row —
  a 12-month export froze the screen right after "Preparing review… 95%", for
  longer than the progress bar had been measuring. It now says plainly how many
  rows are shown and that all of them will import.

### Fixed — accessibility

- Cycling a tax step or document status no longer throws keyboard and
  screen-reader users to the top of the page.
- Switching view moves focus to the new page's heading.
- Accessible names on the remaining table controls: budget amounts and notes,
  tax figures, step and document notes.

### Internal

- **The round-trip tests now drive the real `loadVault`.** They used to parse
  with a hand-written copy of the loader, so changing a column in `load.js`
  alone left every test green while every save corrupted data. A new in-memory
  vault harness closes that for transactions, budgets, owed, services and tax at
  once, and pins that the memory key and the written path agree.
- New tests for period maths (untested until now, and it decides which month
  every figure is attributed to), `normalizeAmount`, `parseStatementDate` and
  `learnPattern`.
- New contract test: every `$('#id')` resolves, every drawer link has a section,
  every section has a render-map entry, and no two modules publish the same
  `ctx` key. All were true; now a rename fails the build instead of shipping.
- Test assertions across the suite: 195 → 247. Dead CSS removed.

## 1.0.18 — 2026-07-29

A full audit pass across logic, mobile behaviour, data integrity, accessibility
and performance. Nothing in this release changes the file format.

### Fixed — data integrity

- **A transactions folder whose name contains `:`, `*`, `?`, `"`, `<`, `>` or `|`
  could lose a month of history.** The in-memory key and the path written to
  disk were derived by two different functions, so the lookup missed while the
  write still landed on the existing file — rebuilding that month with only the
  new rows. Both now resolve through one canonicaliser, which also folds Unicode
  to NFC so a decomposed accent (what macOS and iCloud hand you) can no longer
  key one way and write another.
- **Values written into frontmatter are now quoted and escaped.** A category
  named `Kids "school" fees`, or a tax reference typed as `ITA34: 2026/0031`,
  produced invalid YAML. Obsidian dropped the whole property block from its
  metadata cache — and the plugin's own parser read it back happily, so the
  breakage was invisible from inside the app.
- **Hand-edited amounts are read instead of guessed at.** `1 234,56` was read as
  `1` and `R150.00` as `0`. For account balances this was destructive: the wrong
  figure was written straight back on the next edit. Balances the loader cannot
  strictly parse are now preserved byte-for-byte, as transaction cells already
  were.
- **Switching tax year no longer discards other pages' unsaved work.** It
  bypassed the shared reload cleanup, leaving a stale budget draft armed and
  silently resetting unsaved Owed and Services edits behind still-enabled Save
  buttons. All reloads now go through one entry point.
- **Two tax-year switches skipped the unsaved-changes prompt entirely** — the
  "add this year" button and picking an existing year from the New Tax Year
  dialog. Either could strand a year's edits in memory, unreachable and
  unwarned.
- **Reloading mid-import no longer re-imports everything.** The duplicate-
  detection snapshot was taken before the reload and never rebuilt, so every row
  looked new.
- **Bank statement descriptions can no longer inject a spreadsheet formula** into
  the categorisation rules CSV.

### Fixed — behaviour

- The vault watcher no longer stops working after you touch a filter. It also
  retries instead of dropping a change that arrives while you are typing.
- Pending timers are cancelled when the view closes, instead of firing against a
  torn-down page.
- CSV headers like `Date Posted` or `Effective Date` now import. They passed
  header detection and then failed as "missing columns".
- Account and category filters refresh when a name changes on another device,
  rather than showing a stale name that matches nothing.
- Uploading a tax document attaches to the row you picked, even when two rows
  share a name. A failed upload no longer leaves an empty row behind.
- Uploaded tax documents appear immediately instead of on the next redraw.
- The import review's "Excl." ticks now reflect their own state after a retry.

### Fixed — mobile

- Owed and Services got the same treatment the Tax page received in 1.0.17:
  editing a field no longer rebuilds the table under your finger, and horizontal
  scroll position survives a redraw.
- Services' next-billing date no longer renders blank when the stored value
  isn't a plain `YYYY-MM-DD`.
- Date fields have an explicit width range — iOS clipped them, desktop stretched
  them out of line with their neighbours.
- Cards and badges keep their backgrounds on iOS below 16.2, which has no
  `color-mix()` support.

### Fixed — accessibility

- Status pills meet AA contrast in light mode. The category badges already did;
  the pills were missed.
- Cycling a status no longer throws keyboard and screen-reader users back to the
  top of the page.
- The import checkbox that decides whether a transaction is imported now has a
  name. So do the category, note, amount, date and exclude controls in every
  table.
- The Dashboard has a page heading.
- Row-action buttons meet the 24px touch-target floor.

### Changed — performance

- The vault is read in parallel rather than one file at a time. On a vault with
  ~160 budget files this was several hundred milliseconds of pure latency at
  every startup and reload, and more on a phone.
- CSV auto-categorisation no longer re-normalises the rule list once per row —
  roughly 2.7× faster at 2,000 rules, and it stops degrading as the rule set
  grows.

### Internal

- Release CI rebuilds `main.js` and fails if it differs from the committed
  bundle, and runs the guard tests. Previously the tests only ever ran on a
  developer's machine and a stale bundle could ship unnoticed.
- Round-trip test coverage grew from 38 to 90 assertions, now covering path
  canonicalisation, YAML and CSV escaping, and non-canonical amount cells.

## 1.0.17 and earlier

See the [release notes](https://github.com/RuanPienaarCode/budget-vault/releases).
