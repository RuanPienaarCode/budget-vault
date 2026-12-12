'use strict';
/* English — the fallback table, and the source of truth for what keys exist.

   Every other language is checked against this file at build time
   (tests/i18n.test.cjs): a table missing a key English has, or carrying a key
   English does not, fails the build. So a string is added HERE first, then
   translated outward.

   A value is either a plain string, or a plural entry — an object keyed by
   category (`one` / `other`) selected by `count`. Whole sentences per form, not
   fragments concatenated around a number: languages disagree about where the
   number goes and which words around it change, and a translator handed
   "file" / "files" has no way to fix a sentence that reads wrong.

   `{name}` placeholders are interpolated from the params object. An unknown
   one is left standing, so it shows up in the interface rather than silently
   becoming "undefined". */

module.exports = {
  /* ------------------------------- splash -------------------------------- */
  'splash.sub': 'Your private budget, kept safely inside your vault.',
  'splash.enter': 'Enter budget',

  /* -------------------------------- drawer -------------------------------- */
  'nav.menu': 'Menu',
  'nav.close': 'Close menu',
  'nav.section.budget': 'Budget',
  'nav.section.accounts': 'Accounts',
  'nav.section.tools': 'Tools',

  'nav.dashboard': 'Dashboard',
  'nav.transactions': 'Transactions',
  'nav.budgets': 'Budget',
  'nav.plan': 'Plan',
  'nav.food': 'Food',
  'nav.notes': 'Notes',
  'nav.report': 'Report',
  'nav.savings': 'Savings & investments',
  'nav.accounts': 'Accounts',
  'nav.assets': 'Assets',
  'nav.debts': 'Debt',
  'nav.owed': 'Owed money',
  'nav.services': 'Services',
  'nav.tax': 'Tax',
  'nav.loans': 'Loan calculators',
  'nav.import': 'Import CSV',
  'dock.nav': 'Quick menu',
  'dock.save': 'Save',
  'nav.reload': 'Reload from disk',
  'nav.pluginSettings': 'Plugin settings',

  /* -------------------------------- topbar -------------------------------- */
  'topbar.nav': 'Budget navigation',
  'topbar.mainMenu': 'Main menu',
  'topbar.openMenu': 'Open navigation menu',
  'topbar.home': 'Go to Dashboard',
  'topbar.brandSub': 'Obsidian vault budget',
  'topbar.periodNav': 'Period navigation',
  'topbar.prevPeriod': 'Previous period',
  'topbar.currentPeriod': 'Jump to current period',
  'topbar.nextPeriod': 'Next period',
  'topbar.import': 'Import CSV',
  'topbar.importTitle': 'Import a bank statement CSV',
  'topbar.report': 'Generate report',
  'topbar.reportTitle': 'Generate a financial report',
  'topbar.settings': 'Open budget settings',

  /* The avatar button once the household has a name (controller.js
     applyIdentity): its accessible name, and its hover title with and without
     the name. Unnamed, the name is topbar.settings above. */
  'topbar.settingsFor': 'Budget settings — {name}',
  'topbar.settingsTitle': 'Budget settings',
  'topbar.settingsTitleFor': '{name} · budget settings',

  /* ------------------------------- settings -------------------------------- */
  'settings.folder.name': 'Budget folder',
  'settings.folder.desc': 'Vault path of the folder holding Categories/, Accounts/, Budgets/, Transactions/, Settings.md, etc.',

  'settings.theme.name': 'Theme',
  'settings.theme.desc': 'Follow Obsidian\'s light/dark mode, or force the Airy Glass dark or light palette.',
  'settings.theme.auto': 'Follow Obsidian',
  'settings.theme.dark': 'Always dark',
  'settings.theme.light': 'Always light',

  'settings.palette.name': 'Colour palette',
  'settings.palette.desc': 'Which colours the budget is drawn in. Each palette has its own light and dark version, so this is independent of the Theme setting above.',

  'settings.wizard.name': 'Setup wizard',
  'settings.wizard.desc': 'Re-run the first-run wizard — folder, name, budget period, currency, starter files.',
  'settings.wizard.button': 'Run setup wizard',

  'settings.startup.name': 'Open on startup',
  'settings.startup.desc': 'Open the budget view automatically when Obsidian starts.',

  'settings.privacy.name': 'Privacy splash screen',
  'settings.privacy.desc': 'Cover the budget with a splash screen until you tap "Enter budget" — on open, and again whenever Obsidian goes to the background. Nothing is read from the vault until you tap.',
  'settings.firstSteps.name': 'First steps checklist',
  'settings.firstSteps.desc': 'Show the five getting-started steps at the top of the dashboard. They tick themselves off from what is in your vault.',

  'settings.feedback.name': 'Send feedback',
  'settings.feedback.desc': 'Report a bug, flag an issue or request a feature. Opens a Google Form in your browser — nothing from your budget is attached or sent.',
  'settings.feedback.button': 'Open feedback form',

  'settings.support.name': 'Support Budget Vault',
  'settings.support.desc': 'Budget Vault is free and always will be. If you\'d like to say thanks, this opens PayPal in your browser — entirely optional, and nothing in the plugin changes either way.',
  'settings.support.button': 'Send a thank you',

  'settings.data.name': 'Budget data',
  'settings.data.desc': 'Stored in Settings.md inside the budget folder, so they apply on every device.',

  'settings.household.name': 'Name / household',
  'settings.household.desc': 'Shown in the dashboard greeting and top bar. Leave blank for none.',
  'settings.household.placeholder': 'Leave blank for none',

  'settings.monthStart.name': 'Month start day',
  'settings.monthStart.desc': 'Day of the month each financial period begins on — usually your payday. Choose 1 for an ordinary calendar month. 1–28.',
  'settings.monthStart.invalid': 'Pick a day between 1 and 28.',

  'settings.periodLength.name': 'Period length',
  'settings.periodLength.desc': 'How long each budget period runs. Monthly uses the month start day above. The other options line periods up with a pay cycle instead, counting from the date below.',

  'settings.anchor.name': 'Last payday',
  'settings.anchor.desc': 'When were you last paid? Any recent payday works — only the day it falls on within the cycle matters, so an earlier or later one gives the same result. Ignored when the period length is monthly.',
  'settings.anchor.invalid': 'Use a real date as YYYY-MM-DD, e.g. 2026-08-07.',

  'settings.country.name': 'Country',
  'settings.country.desc': 'Drives amount formatting, bank-statement date order and the Tax view\'s checklist (tailored to your country\'s tax authority). Existing tax years keep their data — only labels and new-year seeds change. Independent of the interface language below.',

  'settings.language.name': 'Language',
  'settings.language.desc': 'The language the interface is written in. Independent of Country above — living somewhere does not decide what you want to read. Defaults to Obsidian\'s own display language, falling back to English. Your own budget text — category names, notes, account names — is never translated.',

  'settings.currency.name': 'Currency symbol',
  'settings.currency.desc': 'Shown before every amount, e.g. R.',
  'settings.currency.invalid': 'Enter a currency symbol.',

  /* ------------------------- settings notices ------------------------------ */
  /* Whole sentences per plural form: the count sits in a different place in
     different languages, and so does the verb that agrees with it. */
  'settings.budgetsKept': {
    one: 'Budget: your {count} existing budget file stays in the vault. It can\'t be shown at this period length, and it comes straight back if you change it back.',
    other: 'Budget: your {count} existing budget files stay in the vault. They can\'t be shown at this period length, and they come straight back if you change it back.',
  },
  'settings.anchorReslices': {
    one: 'Budget: this shifts every period boundary. {count} budget file named by date will stop matching — it stays in your vault, and setting this date back to {prev} brings it straight back.',
    other: 'Budget: this shifts every period boundary. {count} budget files named by date will stop matching — they stay in your vault, and setting this date back to {prev} brings them straight back.',
  },
  'settings.dateNotReal': 'Budget: "{value}" is not a date — use the picker, or type YYYY-MM-DD.',
  // Shared by every plugin-data setting that saves through plugin.saveSettings()
  // outside controller.js (which keeps its own un-i18n'd copy of this same
  // wording, since controller.js has no i18n import at all) — the settings
  // tab's folder/theme/palette/startup/privacy toggles, the dashboard's chart
  // range pills, the export-folder setting and the wizard's skip-and-remember.
  'settings.err.save': 'Could not save that setting ({error})',
  'settings.monthStartReslices': {
    one: 'Budget: this moves the window each monthly budget file is measured against, without renaming the file — budget vs actual for {count} past period will change. Nothing is deleted, and setting the day back restores it.',
    other: 'Budget: this moves the window each monthly budget file is measured against, without renaming the file — budget vs actual for {count} past periods will change. Nothing is deleted, and setting the day back restores it.',
  },

  /* ============================ setup wizard ============================== */
  /* Day numbers reach these sentences through i18n.day(), never as a bare
     "25th" — see ORDINAL_DAY in i18n.js. Each language formats its own. */

  'wiz.title': 'Set up Budget Vault',
  'wiz.stepOf': 'Step {n} of {total}',
  'wiz.cancel': 'Cancel',
  'wiz.back': 'Back',
  'wiz.next': 'Next',
  'wiz.letsGo': 'Let\'s go!',
  'wiz.motion.pause': 'Pause the animation',
  'wiz.motion.play': 'Play the animation',
  'wiz.connectBtn': 'Connect budget',
  'wiz.createBtn': 'Create my budget',
  'wiz.skipped': 'Setup skipped — you can run it again from Settings → Budget Vault → Run setup wizard, or the command palette.',

  'wiz.step.name': 'What should we call you?',
  'wiz.step.period': 'When are you paid?',
  'wiz.step.how': 'How will you add your spending?',
  'wiz.step.rates': 'Money in another currency?',
  'wiz.step.categories': 'Your budget categories',
  'wiz.step.account': 'Your first account',
  'wiz.step.firstBudget': 'Your first budget',
  'wiz.step.finish': 'Ready to go',

  'wiz.err.folder': 'Enter a folder path for the budget — for example Finances/Budget.',
  'wiz.err.monthStart': 'The month start day must be from 1 to 28. Not every month has a 29th, 30th or 31st, so if you are paid on the last day of the month, use 28.',
  'wiz.err.anchor': 'Enter the date you were last paid — every pay cycle is counted from it, so without it the budget falls back to monthly periods.',
  'wiz.err.currency': 'Enter a currency symbol, or pick one from the list above.',
  'wiz.err.amount': 'Every amount must be a number, and none of them can be negative. Leave a line blank if it does not apply.',
  'wiz.err.firstBudgetEmpty': 'Enter at least one amount — even just your income — or go back and choose CSV import.',
  'wiz.err.catsEmpty': 'Pick at least one category — the budget needs something to sort your spending into. Untick the ones you do not want, or choose "Type it in myself" to start with the full set.',

  /* ---- welcome ---- */
  'wiz.welcome.title': 'Welcome to Budget Vault!',
  'wiz.welcome.intro': 'Your whole budget, living right here in your vault as plain markdown — no accounts, no cloud, no one else\'s server. If your vault syncs to your phone, your budget rides along for free.',
  'wiz.welcome.planLead': 'Here\'s the plan — this wizard sets you up:',
  'wiz.welcome.plan1': 'Tell us what to call you — and check your language, country and currency',
  'wiz.welcome.plan2': 'Tell us when you are paid — so your budget periods line up with payday',
  'wiz.welcome.plan3': 'Choose how you will add your spending — your bank’s CSV, or typed in by hand',
  'wiz.welcome.plan4': 'Set up your money — your categories and first account, or your very first budget',
  'wiz.welcome.thenLead': 'Then the fun starts in the app:',
  'wiz.welcome.app1': 'Set your budget — give every category a number to aim for',
  'wiz.welcome.app2': 'Add your spending — import your bank\'s CSV, or type it in yourself',
  'wiz.welcome.app3': 'Add new categories anytime — your budget grows with you',
  'wiz.welcome.app4': 'Review as you go — the dashboard shows exactly where the money went',
  'wiz.welcome.close': 'About two minutes of setup. You can change any of it later. Ready?',

  /* ---- folder ---- */
  'wiz.folder.blank': 'Enter a folder path — for example Finances/Budget.',
  'wiz.folder.found': 'Found an existing budget in "{folder}" — the wizard will connect to it rather than create new files.',
  'wiz.folder.exists': '"{folder}" already exists — the budget files will be added inside it.',
  'wiz.folder.willCreate': '"{folder}" doesn\'t exist yet — it will be created for you.',
  'wiz.folder.name': 'Budget folder',
  'wiz.folder.desc': 'Where the categories, accounts, budgets and transactions are kept.',
  'wiz.folder.notVault': 'A folder inside this vault — not a vault of its own. Opening it as its own vault hides the plugin.',
  'wiz.folder.connected': 'Found an existing budget in "{folder}" — connecting to it instead of creating new files. Your categories, accounts and transactions are left exactly as they are; only the settings on this screen are written into its Settings.md.',
  'wiz.how.desc': 'You can change this later in Settings.',
  'wiz.how.csv.title': 'Import bank statements (CSV)',
  'wiz.how.csv.desc': 'Download a CSV from your bank and the app sorts it into categories as you teach it.',
  'wiz.how.manual.title': 'Type it in myself',
  'wiz.how.manual.desc': 'No bank files — you add your income and spending by hand, a line at a time. The simplest way to start.',

  /* The one screen in this wizard that asks about the network. It is asked
     outright rather than defaulted on, because the plugin's whole claim is
     that it makes no network requests, and quietly starting to make one on
     someone's financial vault is not a default anybody gets to choose for
     them. "Not now" is offered first and is the answer if the wizard is
     closed. */
  'wiz.rates.desc': 'Only answer yes if some of your accounts are in a different currency from {symbol}. This is the only part of the plugin that uses the internet.',
  'wiz.rates.off.title': 'No, or not now',
  'wiz.rates.off.desc': 'Nothing is fetched and nothing leaves your device. Accounts in another currency are still listed — their totals are just shown separately instead of added in. You can turn this on later in Settings.',
  'wiz.rates.on.title': 'Yes — fetch daily exchange rates',
  'wiz.rates.on.desc': 'The plugin asks exchangerate-api.com for the day\'s rates and saves them as a note in your vault — once a day to start with, which you can change to weekly or monthly in Settings. It sends only a currency code — never your balances, your accounts or anything else. Every converted figure is shown with the date its rate is for.',
  'wiz.rates.code': 'Your currency code',
  'wiz.rates.codeDesc': 'The three-letter code for {symbol} — for example ZAR, USD, EUR, IDR or CNY. Rates cannot be fetched without it.',
  'wiz.err.code': 'Enter a three-letter currency code like ZAR, USD or EUR — not a symbol.',
  'wiz.locale.group': 'Language · Country · Currency',

  /* ---- name ---- */
  'wiz.name.name': 'Your name or nickname',
  'wiz.name.desc': 'Shown in the dashboard greeting and the top bar. Leave blank to skip.',
  'wiz.name.placeholder': 'e.g. Alex, or The Smiths',

  /* ---- language / country / currency ---- */
  'wiz.language.desc': 'The language the app is written in. Independent of the country below — where you live does not decide what you want to read. Your own budget text is never translated.',
  'wiz.country.desc': 'Sets amount formatting, the date order used when reading bank statements, and the Tax view\'s return checklist for your country\'s tax authority.',
  'wiz.currency.desc': 'Shown before every amount. Starts from your country — change it if you budget in something else.',
  'wiz.currency.custom': 'Custom symbol',
  'wiz.currency.customPlaceholder': 'e.g. CHF',

  /* Currency NAMES for the wizard dropdown; the stored value is the symbol. */
  'wiz.ccy.rand': 'R — South African Rand',
  'wiz.ccy.dollar': '$ — Dollar',
  'wiz.ccy.euro': '€ — Euro',
  'wiz.ccy.pound': '£ — Pound',
  'wiz.ccy.rupee': '₹ — Indian Rupee',
  'wiz.ccy.rupiah': 'Rp — Indonesian Rupiah',
  'wiz.ccy.real': 'R$ — Brazilian Real',
  'wiz.ccy.other': 'Other…',

  /* ---- period ---- */
  'wiz.period.howOften': 'How often are you paid?',
  'wiz.period.howOftenDesc': 'Monthly periods are named by month and start on the day you choose below. The others line up with a pay cycle instead, counted from your last payday.',
  'wiz.period.startDay': 'Which day does your budget month start?',
  'wiz.period.startDayDesc': 'Usually your payday. Choose 1 for an ordinary calendar month. (1–28)',
  'wiz.period.badDay': 'Pick a day from 1 to 28. Not every month has a 29th, 30th or 31st, so if you are paid on the last day of the month, use 28.',
  'wiz.period.calendarEg': 'An ordinary calendar month: each period runs from the {first} to the end of the month, and is named after that month. Right now you are in {month}.',
  'wiz.period.paydayEg': 'Each period runs from the {start} to the {end} of the next month, and is named after the month it ends in. Right now you are in {month}.',
  'wiz.period.anchorBlank': 'Enter the date you were last paid and the periods are worked out from there.',
  'wiz.period.anchorEg': 'Counting from there, the period you are in right now started on {date}. Budget files are named by that start date.',
  'wiz.period.anchorName': 'When were you last paid?',
  'wiz.period.anchorDesc': 'Any recent payday will do — only where it falls within the cycle matters, so an earlier or later one gives the same periods.',

  /* ---- categories ---- */
  'wiz.cats.intro': 'Start with a set of budget categories — untick any you don\'t want. You can add, rename or recolour them later, so nothing here is final.',
  'wiz.cats.selected': '{count} of {total} selected',
  'wiz.cats.selectAll': 'Select all',
  'wiz.cats.selectNone': 'Select none',

  'wiz.type.income': 'Income',
  'wiz.type.housing': 'Housing',
  'wiz.type.utilities': 'Utilities',
  'wiz.type.food': 'Food & groceries',
  'wiz.type.transport': 'Transport',
  'wiz.type.health': 'Health & medical',
  'wiz.type.family': 'Family & kids',
  'wiz.type.personal': 'Personal care',
  'wiz.type.fees': 'Bank & fees',
  'wiz.type.expense': 'Everyday expenses',
  'wiz.type.debt': 'Debt repayments',
  'wiz.type.services': 'Services & subscriptions',
  'wiz.type.insurance': 'Insurance',
  'wiz.type.giving': 'Giving',
  'wiz.type.savings': 'Savings',
  'wiz.type.investment': 'Investments',
  'wiz.type.luxuries': 'Nice-to-haves',
  'wiz.type.transfer': 'Transfers',

  /* ---- first account ---- */
  'wiz.acct.intro': 'Transactions are stored per account. Add your main account now, or leave the name blank to skip — you can add accounts any time.',
  'wiz.acct.name': 'Account name',
  'wiz.acct.namePlaceholder': 'e.g. Cheque account',
  'wiz.acct.type': 'Type',
  'wiz.acct.institution': 'Bank / institution',
  'wiz.acct.institutionDesc': 'Optional — who the account is with.',
  'wiz.acct.balance': 'Current balance',
  'wiz.acct.balanceDesc': 'Optional — what\'s in the account right now.',
  'wiz.acct.balanceHint': 'Use your latest statement\'s closing balance, or whatever your banking app shows. The balance is a snapshot you keep up to date yourself — importing only recent transactions never throws it off — and you can change it any time by tapping the balance on the Accounts page.',
  'wiz.first.intro': 'Five numbers are enough to start. Leave a line blank if it doesn\'t apply — you can change everything on the Budgets page later.',
  'wiz.first.left': 'Income {income} − planned {spend} = {left} left over',
  'wiz.first.blank': 'Fill in what you can — a budget with one line is still a budget.',
  'wiz.first.income': 'Income (take-home pay)',
  'wiz.first.housing': 'Rent or bond',
  'wiz.first.food': 'Food & groceries',
  'wiz.first.services': 'Services & utilities',
  'wiz.first.savings': 'Savings',
  'wiz.manual.defaultAccount': 'My account',

  'acctType.checking': 'Cheque / current account',
  'acctType.savings': 'Savings account',
  'acctType.credit_card': 'Credit card',
  'acctType.cash': 'Cash',
  'acctType.investment': 'Investment',
  'acctType.other': 'Other',

  /* ---- finish ---- */
  'wiz.sum.name': 'Name',
  'wiz.sum.language': 'Language',
  'wiz.sum.country': 'Country',
  'wiz.sum.period': 'Budget period',
  'wiz.sum.currency': 'Currency',
  'wiz.sum.categories': 'Categories',
  'wiz.sum.account': 'First account',
  'wiz.sum.opening': 'Opening balance',
  'wiz.sum.firstBudget': 'First budget',
  'wiz.sum.firstBudgetLines': {
    one: '{count} line · {amount} planned spending',
    other: '{count} lines · {amount} planned spending',
  },
  'wiz.sum.catCount': {
    one: '{count} starter category',
    other: '{count} starter categories',
  },
  'wiz.sum.monthlyCalendar': 'Monthly (calendar month)',
  'wiz.sum.monthlyOn': 'Monthly, starting on the {day}',
  'wiz.sum.cycleFrom': '{preset}, counted from {date}',
  'wiz.finish.connectLead': 'Connecting to the existing budget folder and saving these settings into its Settings.md:',
  'wiz.finish.createLead': 'This will create the budget folder with Settings.md, your categories, the first budget file and empty Owed Money / Services files:',
  'wiz.finish.nextLead': 'What to do next: ',
  'wiz.finish.nextBody': 'give your categories an amount on the Budgets page, then import your bank\'s CSV on the Transactions page.',
  'wiz.finish.nextBody.manual': 'check the amounts on the Budgets page, then add what you spend on the Transactions page as you go.',
  'wiz.finish.privacy': 'Your budget opens behind a tap-to-enter privacy screen, so nothing is on show if someone glances at your vault. Turn it off in Settings → Budget Vault → Privacy splash screen.',
  'wiz.celebrate.title': '🎉 You\'ve set your first budget!',
  'wiz.celebrate.body': 'Your {period} budget is saved. From here, add what you spend as it happens and the dashboard keeps score.',
  'wiz.celebrate.bodyKept': 'A budget for {period} was already in that folder, so yours was not written over it — check it on the Budgets page.',
  'wiz.celebrate.cta': 'Open my dashboard',
  'wiz.ready.title': 'Your vault is ready',
  'wiz.ready.body': 'First up: give your budget its amounts. Your first steps are waiting on the dashboard, and they tick themselves off as you go.',
  'wiz.ready.cta': 'Open my budget',
  'wiz.why': 'Why are we asking?',
  'fs.title': 'Your first steps',
  'fs.count': '{n} of {total} done',
  'fs.hide': 'Hide first steps',
  'fs.showAll': 'Show all five',
  'fs.budget.title': 'Give your budget its amounts',
  'fs.budget.desc': 'Next to each category, type what you expect to earn or spend this month.',
  'fs.budget.btn': 'Open Budgets',
  'fs.spending.title': 'Get your spending in',
  'fs.spending.desc.csv': 'Download a statement from your bank as a CSV file and import it.',
  'fs.spending.desc.manual': 'Add what you spend as it happens. Five transactions gets you going.',
  'fs.spending.btn.csv': 'Import a statement',
  'fs.spending.btn.manual': 'Add transactions',
  'fs.sorted.title': 'Sort every transaction',
  'fs.sorted.desc': 'Give each of this month\'s transactions a category, so the budget can count it.',
  'fs.sorted.btn': 'Open Transactions',
  'fs.balance.title': 'Check an account against your bank',
  'fs.balance.desc': 'Type in what your bank says one account holds today. If the app\'s figure disagrees, you will see by how much.',
  'fs.balance.btn': 'Open Accounts',
  'fs.month.title': 'Finish your first month',
  'fs.month.desc': 'Nothing to do but live it. This ticks itself on {date}.',
  'fs.done.title': 'All set',
  'fs.done.body': 'That is all five. This card will not show again; turn it back on in Settings if you miss it.',
  'wiz.echo.name': 'Nice to meet you, {name}.',
  'wiz.echo.calendar': 'Your month runs with the calendar, from the 1st to the last day.',
  'wiz.echo.payday': 'Paid on the {start}, so your month runs from the {start} to the {end}.',
  'wiz.echo.cycle': 'Every {days} days, counted from {date}.',
  'wiz.echo.csv': 'Bank statements it is.',
  'wiz.echo.manual': 'By hand it is. We\'ll keep it short.',
  'wiz.echo.ratesOn': 'Exchange rates on.',
  'wiz.echo.ratesOff': 'One currency, nothing fetched.',

  'wiz.done.connected': 'Connected to your budget folder.',
  'wiz.failed': 'Setup failed: {error}',

  /* ============================== Budget page ============================= */
  /* NOT here: the markdown Budgets/<period>.md is written with. That is vault
     file content, not interface copy — same rule the wizard follows. */

  'bud.fresh.title': 'New period — nothing budgeted yet',
  'bud.fresh.body': {
    one: '{period} had {count} category budgeted — copy it across, or start fresh.',
    other: '{period} had {count} categories budgeted — copy them across, or start fresh.',
  },

  'bud.shape.title': 'Your other budgets are still here',
  'bud.shape.body': {
    one: '{count} budget file is saved under a different period length — it is Budgets/{newest}.md. It stays in your vault, and it comes back as soon as you set the period length back. Amounts start blank here because this period isn\'t the same length as that one was.',
    other: '{count} budget files are saved under a different period length — the most recent is Budgets/{newest}.md. They stay in your vault, and they come back as soon as you set the period length back. Amounts start blank here because this period isn\'t the same length as those were.',
  },
  'bud.shape.bring': 'Bring over the categories and notes from {newest}',
  'bud.shape.empty': 'That budget is empty',
  'bud.shape.brought': {
    one: 'Brought over {count} category — set the amount for this period',
    other: 'Brought over {count} categories — set the amounts for this period',
  },
  'bud.shape.allHere': 'Every category from that budget is already here',
  'bud.shape.bringAmounts': 'Bring the amounts across too…',
  'bud.shape.broughtAmounts': {
    one: 'Brought {count} amount across — check it, then save',
    other: 'Brought {count} amounts across — check them, then save',
  },

  'bud.total.income': 'Planned income',
  'bud.total.incomeNote': '{amount} received so far',
  'bud.total.budgeted': 'Total budgeted',
  'bud.total.budgetedNote': '{pct}% of planned income',
  'bud.total.setAsidePlanned': '{amount} planned for savings',
  'bud.unnamed.note': {
    one: '{count} row in this period\'s file has no category ({amount}). It stays in the file, but no figure counts it until it has one.',
    other: '{count} rows in this period\'s file have no category ({amount} in total). They stay in the file, but no figure counts them until each has one.',
  },
  'bud.total.left': 'Left to budget',
  'bud.total.spent': 'Total spent',
  'bud.total.spentNote': '{pct}% of spending budget used',
  'bud.total.spentNoteAssumed': '{pct}% of spending budget used · includes {amount} already spent',
  'bud.total.leftToAllocate': '{amount} left to allocate',
  'bud.total.overAllocated': '{amount} over-allocated',
  'bud.total.fullyAllocated': 'Fully allocated',
  'bud.left.label': 'Money left',
  'bud.left.over': 'Over by',
  'bud.left.account': '{name} {amount}',
  'bud.left.cardsOwed': '− Credit card owed {amount}',
  'bud.left.afterCard': 'after the card is paid',
  'bud.left.intoCard': 'into the credit card',
  'bud.left.overdrawn': 'the transaction account is overdrawn',
  'bud.left.asOfToday': 'Balances as of today, not this period',
  'bud.left.unreadable': { one: '{count} account has no balance yet', other: '{count} accounts have no balance yet' },
  'bud.left.noAccount': 'No transaction account in the budget',

  'bud.col.category': 'Category',
  'bud.col.type': 'Type',
  'bud.col.amount': 'Amount',
  'bud.col.actual': 'Actual so far',
  'bud.col.notes': 'Notes',

  'bud.remaining.over': '{amount} over',
  'bud.remaining.left': '{amount} left',
  'bud.remaining.assumed': 'already spent',
  'bud.remaining.incomeMore': '{amount} more than planned',
  'bud.remaining.incomeToCome': '{amount} still to come',
  'bud.remaining.incomeAsPlanned': 'received as planned',

  /* Assume-spent: a category whose budgeted amount IS its actual spend,
     because the money left in an earlier period. */
  'bud.assumed.tag': 'already spent',
  'bud.assumed.note': 'no transaction expected',
  'bud.assumed.on': '{category} now counts its budget as already spent',
  'bud.assumed.off': '{category} counts actual transactions again',
  'bud.assumed.missing': 'No category called {category}',
  'bud.assumed.noFile': 'Could not read the note for {category}',

  /* Fixed / committed bill: money the household cannot stop paying this
     month — rent, debt repayments, policies. Its own toggle, mirroring
     assume-spent's, for the same reason the flag itself is its own field
     rather than derived from type — see load.js's `fixed` comment. */
  'bud.fixed.on': '{category} is now marked as a fixed, committed bill',
  'bud.fixed.off': '{category} is no longer marked as a fixed bill',
  'bud.fixed.missing': 'No category called {category}',
  'bud.fixed.noFile': 'Could not read the note for {category}',

  'bud.pull.label': 'Fill from overspend',
  /* Object form, not the '(s)' string this key carried before — but the
     call site (views/budgets.js:480, a teammate-owned file) passes `lag`
     only, no `count`, so pluralCategory() never sees the real value and
     always resolves 'other' here. The 'one' form is written correctly and
     ready the moment that call site adds `count: S.settings.overspend_lag`
     alongside `lag` — reported, not fixed here, since budgets.js is out of
     this lane's owner-file list. */
  'bud.pull.title': { one: 'Fill this in from the overspend {lag} period back', other: 'Fill this in from the overspend {lag} periods back' },
  'bud.pull.none': '{period} did not overspend — it ended {amount} up',
  'bud.pull.confirmTitle': 'Pull previous overspend',
  'bud.pull.confirmBody': '{period} spent {amount} more than it received. Set {category} to {amount}? It currently reads {current}.',
  'bud.pull.confirmOk': 'Set the amount',
  'bud.pull.confirmCancel': 'Leave it',
  'bud.pull.done': 'Set to {amount} from {period} — save the budget to keep it',

  'bud.aria.amount': 'Budget amount for {category}',
  'bud.aria.notes': 'Notes for {category}',
  'bud.aria.clear': 'Clear budget for {category}',
  'bud.title.clear': 'Clear this category from the period file',
  'bud.aria.assume': 'Count the budget for {category} as already spent',
  'bud.title.assumeOn': 'Count this budget as already spent — no transaction will arrive for it',
  'bud.title.assumeOff': 'Go back to measuring this category against actual transactions',
  'bud.aria.fixed': 'Mark {category} as a fixed, committed bill',
  'bud.title.fixedOn': 'Mark this as a fixed bill you are committed to pay — rent, debt repayments, policies',
  'bud.title.fixedOff': 'Remove the fixed-bill flag',
  'bud.aria.delete': 'Delete category {category}',
  'bud.title.delete': 'Delete this category everywhere',

  'bud.saved': 'Budget saved to Budgets/{period}.md',
  'bud.err.save': 'Could not save the budget ({error})',
  'bud.copy.none': 'No budget found for the previous period',
  'bud.copy.done': {
    one: 'Copied {count} category from the previous period',
    other: 'Copied {count} categories from the previous period',
  },
  'bud.copy.doneFrom': {
    one: 'Copied {count} category from {period}, the latest earlier period with a budget',
    other: 'Copied {count} categories from {period}, the latest earlier period with a budget',
  },
  'bud.copy.nothing': 'Nothing to copy — every category already has a value',

  /* =========================== Transactions page ========================== */
  'tx.wholeHistory': 'Whole history',
  'tx.allAccounts': 'All accounts',
  'tx.allCategories': 'All categories',
  'tx.uncategorised': 'Uncategorised',
  'tx.outside.hidden': {
    one: '{count} row from an account outside the budget is hidden',
    other: '{count} rows from accounts outside the budget are hidden',
  },
  'tx.outside.show': 'Show them',
  'tx.misfiled.file': {
    one: '{file} holds {count} transaction dated outside the month the file is named for, so no period lists or counts it.',
    other: '{file} holds {count} transactions dated outside the month the file is named for, so no period lists or counts them.',
  },
  'tx.misfiled.more': {
    one: 'and {count} more file',
    other: 'and {count} more files',
  },
  'tx.misfiled.why': {
    one: 'The account balance still counts it. Move the row to the file for its own month, or correct its date.',
    other: 'The account balance still counts them. Move each row to the file for its own month, or correct its date.',
  },
  'tx.future.hidden': {
    one: '{count} row dated after today is hidden',
    other: '{count} rows dated after today are hidden',
  },
  'tx.foreign.hidden': {
    one: '{count} row in another currency is hidden',
    other: '{count} rows in another currency are hidden',
  },
  'tx.fund.hidden': {
    one: '{count} row paid from a savings fund is hidden',
    other: '{count} rows paid from a savings fund are hidden',
  },
  'tx.count.window': {
    one: '{shown} of {total} row',
    other: '{shown} of {total} rows',
  },
  'tx.count.all': { one: '{count} row', other: '{count} rows' },

  'tx.col.date': 'Date',
  'tx.col.desc': 'Description',
  'tx.col.account': 'Account',
  'tx.col.category': 'Category',
  'tx.col.amount': 'Amount',
  'tx.col.excl': 'Excl. budget',
  'tx.col.note': 'Note',
  'tx.col.actions': 'Row actions',

  'tx.aria.category': 'Category for {date} {desc}',
  'tx.aria.exclude': 'Exclude {desc} from budget totals',
  'tx.title.excl': 'Out of the budget totals only — the money still moved, and everything measuring this account still counts it.',
  'tx.aria.note': 'Note for {date} {desc}',
  'tx.aria.split': 'Split {date} {desc} into categories',
  'tx.title.split': 'Split into categories',
  'tx.aria.delete': 'Delete the {desc} transaction on {date}',
  'tx.title.delete': 'Delete this row',
  'tx.aria.copy': 'Copy the {desc} transaction on {date} into a new entry',
  'tx.title.copy': 'Copy into a new transaction',
  'tx.delete.title': 'Delete transaction',
  'tx.delete.msg': '{date} · {desc} · {amount} — removed from {file} when you save.',
  'tx.delete.reimport': 'This row carries the key that stops a re-import of the same statement adding it twice, so importing that statement again later will re-add the line.',
  'tx.delete.parent': {
    one: 'Its split part goes with it.',
    other: 'Its {count} split parts go with it.',
  },
  /* The way back names the control the original line really has, as it is
     labelled (2026-10-20 audit, D2-21): it said "Untick Excluded", but the
     column is "Excl. budget" and a split parent has no tick at all — its cell
     is the split chip, whose one action is Un-split (tx.unsplit.action). Every
     language names its own tx.unsplit.action word for word. */
  'tx.delete.part': 'This is one part of a split: the parts will no longer add up to the original line, and the difference leaves your account totals. To put it back, choose Un-split on the original line.',
  'tx.delete.confirm': 'Delete row',
  'tx.deleted': {
    one: 'Row removed — Save changes to write it to the file',
    other: '{count} rows removed — Save changes to write them to the file',
  },

  'tx.undo.what': {
    one: 'Imported 1 row into {label} at {at}.',
    other: 'Imported {count} rows into {label} at {at}.',
  },
  'tx.undo.session': 'Undo stays available until the vault is re-read.',
  'tx.undo.do': 'Undo import',
  'tx.undo.dismiss': 'Dismiss the undo offer',

  'tx.bulk.dirty': 'Save your changes first — deleting rows rewrites the same files',
  'tx.bulk.needFilter': 'Pick an account, a category or a search first — this deletes what the filters select, and no filter selects everything',
  'tx.bulkCat.needFilter': 'Pick an account, a category or a search first — this sets the category on every row the filters select, and no filter selects everything',
  'tx.bulk.none': 'No rows match the current filters',
  'tx.bulk.title': 'Delete the rows on screen',
  'tx.bulk.msg': {
    one: 'Delete the 1 row matching {filters} in {range}?',
    other: 'Delete all {count} rows matching {filters} in {range}?',
  },
  'tx.bulk.backup': 'They are written to {path} first, so they can be brought back — the vault trash cannot undo this on its own, because the monthly files are edited rather than deleted.',
  'tx.bulk.splits': {
    one: '1 more row goes with them, {total} in all: a split is deleted whole — its original line and every part — so no part is left describing a line that is gone.',
    other: '{count} more rows go with them, {total} in all: a split is deleted whole — its original line and every part — so no part is left describing a line that is gone.',
  },
  'tx.bulk.splitsLeft': {
    one: "1 matching row is left alone: it belongs to identical splits on the same day whose parts cannot be told apart. Put each original line's parts directly under it in its file, adding up to it, then delete again.",
    other: "{count} matching rows are left alone: they belong to identical splits on the same day whose parts cannot be told apart. Put each original line's parts directly under it in its file, adding up to it, then delete again.",
  },
  'tx.bulk.confirm': {
    one: 'Delete 1 row',
    other: 'Delete {count} rows',
  },
  'tx.bulk.backupFailed': 'Could not write the backup, so nothing was deleted ({error})',
  'tx.bulk.failed': {
    one: 'Stopped after 1 file ({error}) — the rest are unchanged',
    other: 'Stopped after {count} files ({error}) — the rest are unchanged',
  },
  'tx.bulk.done': {
    one: 'Deleted 1 row · a copy is in {path}',
    other: 'Deleted {count} rows from {files} files · a copy is in {path}',
  },

  'tx.none': 'No transactions match.',
  'tx.showMore': {
    one: 'Show {n} more of {remaining} remaining',
    other: 'Show {n} more of {remaining} remaining',
  },
  'tx.showRest': {
    one: 'Show the remaining row',
    other: 'Show the remaining {remaining} rows',
  },

  'tx.split.zero': 'A zero-amount line has nothing to split',
  'tx.split.excluded': 'This line is already excluded — untick it first',
  'tx.split.part': 'This line is already part of a split — undo that split first',
  'tx.split.marker': 'Split into {n}',
  'tx.split.done': 'Split into {n} — review, then Save changes',

  /* The split chip, and the un-split it offers. The chip REPLACES the Excluded
     checkbox on a split parent row, because on that one row the tick meant two
     things a reader cannot tell apart: "I excluded this line from the budget"
     and "the app excluded it, because its parts now carry the money". A parent
     has no honest checkbox state — untick it and the money is counted twice —
     so the row states the fact instead, and offers the one action that changes
     it. `chipGap` is appended after ' · ' when the parts no longer sum to the
     parent: a split that does not add up is a disagreement about the account,
     and this app argues rather than quietly absorbing the difference. */
  'tx.split.chip': 'split into {count}',
  'tx.split.chipGap': '{amount} unaccounted',
  'tx.split.chipMissing': 'split · parts not found',
  'tx.split.chipOver': '{amount} more than the line',
  /* `chipOver` replaces `chipGap` when the parts add up to MORE than the line:
     "unaccounted" reads as money missing, and this is money counted too often.
     `chipTwice` is a parent whose Excluded tick was removed by hand while its
     parts are still in the file — both are counted. Pressing that chip offers
     to put the tick back (tx.reexclude.*). */
  'tx.split.chipTwice': 'no longer excluded, counted twice',
  'tx.split.ambiguous': "This split's parts cannot be told apart from those of another identical split on the same day, so nothing was changed. In {file}, put each original line's parts directly under it, adding up to it, then try again.",
  'tx.aria.splitChip': 'Split options for {desc} on {date}',
  'tx.aria.splitChipTwice': 'Put the Excluded tick back on {desc} on {date}: it is counted twice',

  /* The split dialog (modal.js SplitModal). Its three fields per part carry no
     visible label — the row is amount, category, note — so these are the only
     names they have. {n} counts from 1. */
  'tx.split.aria.amount': 'Amount for part {n}',
  'tx.split.aria.category': 'Category for part {n}',
  'tx.split.aria.note': 'Note for part {n}',
  'tx.split.aria.remove': 'Remove part {n}',
  /* The rest of the split dialog's own words (modal.js SplitModal). The
     '— none —' category option is tx.field.none and the Cancel button bx.cancel. */
  'tx.split.title': 'Split transaction',
  'tx.split.addPart': '＋ Add part',
  'tx.split.submit': 'Split',
  'tx.split.notePlaceholder': 'Note (optional)',
  'tx.split.unallocated': 'Unallocated: {amount}',
  'tx.split.balanced': 'Allocated {amount} — balanced',
  'tx.split.needAmount': 'Every part needs an amount',
  'tx.split.hint': 'Amounts are entered as positive — the split keeps the original’s direction. The original line stays in the file marked Excluded, so the totals are unchanged and re-importing this statement will not duplicate it.',

  'tx.unsplit.action': 'Un-split',
  'tx.unsplit.title': 'Un-split this transaction?',
  'tx.unsplit.msg': {
    one: 'This removes the 1 part and puts {desc} back as a single transaction of {amount}.',
    other: 'This removes the {count} parts and puts {desc} back as a single transaction of {amount}.',
  },
  'tx.unsplit.noParts': "No split parts with this line's date and description were found in {file}, so it stays split and out of the totals. If its date or description was edited, change it back to match its parts; if its parts were deleted, clear this line's Excluded and Split cells in the file.",
  /* Putting the Excluded tick back on a split parent that lost it. Nothing
     but the tick changes: the parts are left exactly as they are. */
  'tx.reexclude.title': 'Exclude this line again?',
  'tx.reexclude.msg': '{desc} ({amount}) was split, but its Excluded tick has been removed, so it is counted once as itself and again through its parts. This puts the tick back, so only the parts count. The parts are not changed.',
  'tx.reexclude.action': 'Exclude it again',

  'tx.add.noAccount': 'Add an account first — every transaction belongs to one',
  'tx.add.title': 'Add transaction',
  /* 2026-10-07 audit, L3-26. Add transaction writes the whole month file, so
     into a month with unsaved edits it would have saved them too; it refuses
     instead, and the entry is kept for the next time the dialog opens. {file}
     is the month file's path, e.g. Transactions/Cheque/2026-09.md. */
  'tx.add.dirty': '{file} has changes you have not saved, and adding a transaction writes that whole file — so it would save them too. Save or reload first; your entry is kept for when you open Add transaction again.',
  'tx.field.date': 'Date',
  'tx.field.desc': 'Description',
  'tx.field.descPlaceholder': 'e.g. Cash — vegetables at the market',
  'tx.field.account': 'Account',
  'tx.field.direction': 'Direction',
  'tx.dir.out': 'Money out',
  'tx.dir.in': 'Money in',
  'tx.field.amount': 'Amount',
  'tx.field.amountDesc': 'Always positive — direction sets the sign',
  'tx.field.category': 'Category',
  'tx.field.none': '— none —',
  'tx.field.note': 'Note',
  'tx.field.notePlaceholder': 'optional',

  'tx.err.date': 'Date must be YYYY-MM-DD',
  'tx.err.desc': 'Description is required',
  'tx.err.account': 'Invalid account name',
  'tx.err.amount': 'Amount must be a number other than 0',
  'tx.err.save': 'Could not save the transaction ({error})',
  'tx.err.saveMany': {
    one: 'Saved 1 file, then failed ({error}) — the rest are still marked unsaved',
    other: 'Saved {count} files, then failed ({error}) — the rest are still marked unsaved',
  },
  // Reached when the very first write failed — the common case, since a
  // dirty batch is usually saved in order and the earliest file is the one
  // most likely to still be locked or mid-sync. No count to state at all,
  // so no plural form and no language-specific zero handling to get wrong.
  'tx.err.saveNone': 'Save failed ({error}) — nothing landed, all files are still marked unsaved',

  'tx.saved': { one: 'Saved {count} file', other: 'Saved {count} files' },
  'tx.savedLearned': { one: ' · learned {count} new rule', other: ' · learned {count} new rules' },
  'tx.savedRuleUpdated': { one: ' · updated {count} rule', other: ' · updated {count} rules' },

  'tx.export.dirty': 'Save your changes first — an export of unsaved edits would not match the vault',
  'tx.export.empty': 'Nothing to export — no rows match the current filters',
  'tx.export.title': 'Export transactions',
  'tx.export.folder': 'Save to folder',
  'tx.export.desc': {
    one: 'Vault folder for the export. {count} row ({range}) plus {cats} categories, as CSV and markdown.',
    other: 'Vault folder for the export. {count} rows ({range}) plus {cats} categories, as CSV and markdown.',
  },
  'tx.export.failed': 'Could not write the export — check the folder name',
  'tx.export.done': {
    one: 'Exported {count} row and {cats} categories to {path}/',
    other: 'Exported {count} rows and {cats} categories to {path}/',
  },

  /* ============================ Budget export =============================
     The dialog (bx.*) and the words printed INTO the exported document
     (bx.doc.*). The doc strings that carry {type} {list} {period} {income}
     {spend} {uncat} are filled by src/budget-export.js, not by t() — the view
     hands each placeholder through as itself — so they must keep those names
     exactly. File and sheet names are deliberately NOT here: see
     budgetExportPaths() on why a translated file name breaks overwrite. */
  'bx.title': 'Export budget',
  'bx.mode': 'Period',
  'bx.mode.months': 'Months back',
  'bx.mode.dates': 'Date range',
  'bx.preset.taxThis': 'This tax year',
  'bx.preset.taxLast': 'Last tax year',
  'bx.preset.calThis': 'This year',
  'bx.preset.calLast': 'Last year',
  'bx.preset.custom': 'Custom',
  'bx.dates.from': 'From',
  'bx.dates.to': 'To',
  'bx.dates.desc': 'Spending and transactions use exactly these dates. The budget tables show every whole budget period that ends inside them — a budget is never split across a date.',
  'bx.previewDates': {
    one: '{range} · {count} budget period · {cats} categories',
    other: '{range} · {count} budget periods · {cats} categories',
  },
  'bx.problem.badDates': 'Choose a start date and an end date, with the start first.',
  'bx.range': 'How far back',
  'bx.range.1': '1 month',
  'bx.range.2': '2 months',
  'bx.range.3': '3 months',
  'bx.range.6': '6 months',
  'bx.range.12': '1 year',
  'bx.range.all': 'Everything',
  'bx.includeCurrent': 'Include the current period',
  'bx.includeCurrent.desc': 'It is still in progress, so its figures are for part of a period. Switch off to export finished periods only.',
  'bx.content': 'What to export',
  'bx.content.full': 'Full budget',
  'bx.content.summary': 'Category summary',
  'bx.content.full.desc': 'A month-by-month summary, then every period\'s budget: what was planned, what was spent and what was left, per category.',
  'bx.content.summary.desc': 'One table: what each category came to in each period, with a total, an average and the amount budgeted.',
  'bx.cats': 'Categories',
  'bx.cats.all': 'All categories',
  'bx.cats.pick': 'Choose…',
  'bx.cats.selectAll': 'Select all',
  'bx.cats.selectNone': 'Select none',
  'bx.cats.count': '{count} of {total} selected',
  'bx.includeTx': 'Include the transactions',
  'bx.includeTx.desc': 'Adds the individual transactions behind the figures, for the same periods and categories.',
  'bx.format': 'File type',
  'bx.format.pdf': 'PDF',
  'bx.format.xlsx': 'Excel',
  'bx.format.csv': 'CSV',
  'bx.format.pdf.desc': 'PDF — to read, print or send.',
  'bx.format.xlsx.desc': 'Excel — one workbook with a sheet per table, amounts as real numbers.',
  'bx.format.csv.desc': 'CSV — one plain file per table, for another program.',
  'bx.folder': 'Save to folder',
  'bx.folder.desc': 'A folder in this vault. Exporting the same selection again replaces the earlier files.',
  'bx.cancel': 'Cancel',
  'modal.ok': 'OK',
  'modal.close': 'Close',
  'bx.go': 'Export',
  'bx.preview': {
    one: '{count} period · {range} · {cats} categories',
    other: '{count} periods · {range} · {cats} categories',
  },
  'bx.replaces': {
    one: 'This replaces a file that is already there: {files}',
    other: 'This replaces {count} files that are already there: {files}',
  },
  'bx.problem.configDir': 'That is inside {folder}, where Obsidian keeps its own settings — files there do not show in your vault. Choose a different folder.',
  // {folder} is the one folder name in the path that starts with a dot (".trash", ".archive") — Obsidian hides every such folder
  'bx.problem.hiddenFolder': '"{folder}" starts with a dot, and Obsidian hides every folder like that — files saved there would not show in your vault. Choose a different folder.',
  'bx.problem.noPeriods': 'There is no finished period with data yet — switch "Include the current period" on.',
  'bx.problem.noCats': 'Choose at least one category.',
  'bx.problem.noRows': 'Nothing to export — no budget or spending in the chosen categories for this range.',
  'bx.dirty': 'Save your changes first — an export of unsaved edits would not match the vault',
  'bx.failed': 'Could not write the export ({error}) — check the folder name',
  'bx.failedPartial': {
    one: 'The export stopped after {count} file ({error})',
    other: 'The export stopped after {count} files ({error})',
  },
  'bx.done': {
    one: 'Exported {count} file to {path}/',
    other: 'Exported {count} files to {path}/',
  },
  'bx.done.title': 'Budget exported',
  'bx.done.open': 'Open',
  'bx.done.reveal': 'Show in file explorer',
  'bx.done.close': 'Done',
  'bx.done.hint': 'The files are in your vault. To send one, open it or find it in the file explorer and use your device\'s share or save option.',
  'bx.done.raster': 'Some text in this export uses characters the built-in PDF font cannot draw, so the PDF pages were saved as images. It looks the same, but its text cannot be selected or searched. The Excel and CSV files are not affected.',
  'bx.doc.title': 'Budget',
  'bx.doc.titleSummary': 'Budget summary',
  'bx.doc.category': 'Category',
  'bx.doc.type': 'Type',
  'bx.doc.total': 'Total',
  'bx.doc.average': 'Average',
  'bx.doc.budgeted': 'Budgeted',
  'bx.doc.period': 'Period',
  'bx.doc.from': 'From',
  'bx.doc.to': 'To',
  'bx.doc.budget': 'Budget',
  'bx.doc.actual': 'Actual',
  'bx.doc.remaining': 'Remaining',
  'bx.doc.used': 'Used',
  'bx.doc.notes': 'Notes',
  'bx.doc.date': 'Date',
  'bx.doc.description': 'Description',
  'bx.doc.account': 'Account',
  'bx.doc.subcategory': 'Subcategory',
  'bx.doc.currency': 'Currency',
  'bx.doc.amount': 'Amount',
  'bx.doc.flag': 'Flag',
  'bx.doc.excluded': 'excluded',
  'bx.doc.splitParent': 'split parent',
  'bx.doc.splitPart': 'split part',
  'bx.doc.subtotal': 'Total {type}',
  'bx.doc.summaryHeading': 'Summary by category',
  'bx.doc.transactionsHeading': 'Transactions',
  'bx.doc.generated': 'Generated',
  'bx.doc.range': 'Range',
  'bx.doc.categories': 'Categories',
  'bx.doc.allCategories': 'All categories',
  'bx.doc.periodLine': 'Income {income} · Spent {spend}',
  'bx.doc.periodUncat': ' · Uncategorised {uncat}',
  'bx.doc.noteFilter': 'Only these categories are included: {list}. Totals cover the listed categories, not the whole budget.',
  'bx.doc.noteForeign': 'Accounts in {list} are not included in any figure here — there is no exchange rate in this file to combine them with.',
  'bx.doc.noteInProgress': '{period} is still in progress, so its figures are for part of a period and pull the average down.',
  'bx.doc.noteWide': 'The month-by-month columns do not fit on a page for this many periods — the Excel and CSV exports carry every month.',
  'bx.doc.noteTx': 'Rows that are not part of the budget figures above are still listed, and each carries its reason in the Flag column — excluded, a transfer, a non-budget account, another currency, paid from a fund, scheduled (dated after today), or a split parent.',
  'bx.doc.amountsIn': 'Amounts in {currency}.',
  'bx.doc.noteNoBudget': 'No budget was set for this period, so these are actual figures only.',
  'bx.doc.exactHeading': 'Actual by category · {from} to {to}',
  'bx.doc.noteExact': 'These figures cover exactly {from} to {to}. The budget tables further on cover whole budget periods, {pfrom} to {pto} — every period ending inside the range — so their totals differ at the edges. Budgets are never split across a date.',
  'bx.doc.noteExactOnly': 'These figures cover exactly {from} to {to}. No budget period ends inside this range, so there are no budget tables.',
  'bx.doc.noteExactThrough': 'The range ends on {to}; the figures run through {through}, the day this was made.',
  'bx.doc.pageOf': 'Page {n} of {m}',
  /* 2026-10-20 audit, M2-04 — the workbook About sheet's headline table:
     each period's line, the PDF's "Income · Spent · Uncategorised", as
     numbers, with the refunds that Spent does not take off. */
  'bx.doc.headlineHeading': 'Income and spending by period',
  'bx.doc.income': 'Income',
  'bx.doc.spent': 'Spent',
  'bx.doc.uncategorised': 'Uncategorised',
  'bx.doc.refunds': 'Refunds not taken off',

  /* ============================= Accounts page ============================ */
  'acct.group.bank': 'Bank accounts',
  'acct.group.savings': 'Savings',
  'acct.group.investments': 'Investments',
  'acct.group.other': 'Other',
  'acct.group.count': { one: '{count} account', other: '{count} accounts' },

  'acct.noteMissing': 'Accounts/{name}.md not found',
  'acct.balance.title': 'Update balance — {name}',
  'acct.balance.field': 'New balance',
  'acct.balance.inCurrency': 'Entered in {symbol}.',
  'acct.balance.updated': '{name} balance updated',
  'acct.balance.impliedHint': { one: 'Your transactions add up to {amount} — {count} of them since you last confirmed.', other: 'Your transactions add up to {amount} — {count} of them since you last confirmed.' },
  'acct.balance.asAt': 'As at which date?',
  'acct.balance.asAtDesc': 'The date this figure was true — the date on the statement, not necessarily today. Anything dated after it still counts toward the balance.',
  'acct.balance.updatedDrift': { one: '{name} balance saved — but {count} transaction since then adds up to {amount} more or less than the figure you saved. Open the account to see it.', other: '{name} balance saved — but {count} transactions since then add up to {amount} more or less than the figure you saved. Open the account to see them.' },
  'acct.balance.unreadable': 'Could not read "{raw}" — click to fix',
  'acct.reconciled': '{name} balance set to {amount} — matches your transactions',
  'acct.toast.updated': '{name} updated',
  'acct.deck.ignore': 'Ignore',
  'acct.deck.ariaIgnore': 'Ignore this warning on {name}',
  'acct.toast.ignored': '{name}: this warning is ignored now. Undo it under Edit.',
  'acct.toast.created': 'Created {path}',
  'acct.err.nan': '{field} isn\'t a number — try a plain figure like {example}.',
  'acct.err.code': '{field} should be a three-letter code like {example}.',
  'acct.err.type': '{field} isn\'t valid — pick one from the list, e.g. {example}.',
  'acct.err.notNumber': '{field} is not a number',
  'acct.err.nameRequired': 'Account name required',
  'cat.err.nameRequired': 'Category name required',

  /* The category cell before it becomes a real <select> (categories.js
     deferredCatSelect): {label} is the name the caller gives the control, then
     what it is set to. Two keys, because "currently uncategorised" is a
     sentence, not a category called "uncategorised" dropped into one. */
  'cat.aria.current': '{label} — currently {value}',
  'cat.aria.currentNone': '{label} — currently uncategorised',

  /* The delete-category confirm (categories.js promptDeleteCategory), built
     from sentences so each can be left out: the count and the rule sentence
     take `count` for their plural, and a category's kind is a word the file
     itself holds ({kind} is its translated group name). What a delete changes
     is told by kind, because a transaction's kind is read from the category's
     note — income stops counting as income, a transfer becomes spending. */
  'cat.delete.title': 'Delete category',
  'cat.delete.confirm': 'Delete',
  'cat.delete.lead': 'Delete "{name}"?',
  'cat.delete.unused': 'No transaction uses it. Past budget files are not changed.',
  'cat.delete.used': {
    one: '{count} transaction is filed under it.',
    other: '{count} transactions are filed under it.',
  },
  'cat.delete.kindLost': 'A category\'s kind ("{kind}") is read from its file, so deleting the file removes that kind from the money filed under it.',
  'cat.delete.effect.income': 'Money that came in under it stops counting as income, in every period, past ones included, until it is re-categorised.',
  'cat.delete.effect.transfer': 'Money that moved under it stops being a transfer and counts as uncategorised spending, in every period, past ones included, until it is re-categorised.',
  'cat.delete.effect.other': 'Money filed under it counts as uncategorised spending in every period, past ones included, until it is re-categorised.',
  'cat.delete.rules': {
    one: '{count} categorisation rule still files new imports under "{name}", and will keep doing so.',
    other: '{count} categorisation rules still file new imports under "{name}", and will keep doing so.',
  },
  'cat.delete.trash': 'The category file goes to your vault trash.',

  'acct.err.exists': 'Account already exists',
  'acct.err.save': 'Could not save {name} ({error}) — nothing was written to the file; try the same action again.',

  'acct.edit.title': 'Edit account — {name}',
  'acct.new.title': 'New account',
  'acct.field.name': 'Account name',
  'acct.field.type': 'Type',
  'acct.field.institution': 'Institution',
  'acct.field.number': 'Account number',
  'acct.field.numberDesc': 'Used to match a downloaded statement to this account on import.',
  'acct.field.folder': 'Transactions folder',
  'acct.field.folderDesc': 'Leave blank to use "{name}". Set it only when the folder under Transactions/ has a different name.',
  'acct.field.currency': 'Currency',
  'acct.field.currencyDesc': 'Leave blank to use the household currency ({symbol}). Set it only for an account held in another currency — the symbol changes, nothing is converted.',
  'acct.field.currencyDescRates': 'Leave blank to use the household currency ({symbol}). Set it only for an account held in another currency. Exchange rates are on, so give it a currency code below and the Accounts page converts it into your totals.',
  'acct.field.currencyCode': 'Currency code',
  'acct.field.currencyCodeDesc': 'The three-letter ISO code for this account\'s currency, e.g. CNY, USD or EUR. Used only when exchange rates are on in Settings: it says which currency the symbol above means, because one symbol can stand for several. Leave blank for the household currency.',
  'acct.field.mute': 'Warnings to ignore',
  'acct.field.muteDesc': 'Switch one on to stop this account being listed under "Needs a look" for that reason. The row still shows what the balance is — this quietens the nag, it does not change the fact.',
  'acct.mute.drift': 'Balance doesn\'t match the transactions',
  'acct.mute.stale': 'Balance not confirmed recently',
  'acct.mute.nodate': 'Balance never confirmed',
  'acct.mute.notx': 'Nothing imported yet',
  'acct.mute.nofolder': 'No transactions folder linked',
  'acct.field.counts': 'Counts toward the budget',
  'acct.counts.yes': 'Yes — normal spending account',
  'acct.counts.no': 'No — savings or investment account',
  'acct.field.countsDesc': 'Choose No for an account whose interest is not household income and whose contributions are not household spending. Its transactions still import and show in Transactions.',
  'acct.field.emergency': 'Emergency fund',
  'acct.field.emergencyDesc': 'Counts this account toward the emergency-fund cover on the Dashboard\'s Financial health card. Set the months you are aiming for in Settings → Budget Vault.',
  'acct.emergency.no': 'Not the emergency fund',
  'acct.emergency.all': 'All of this account',
  'acct.emergency.part': 'Keep {amount} set aside',
  'acct.field.limit': 'Credit limit',
  'acct.field.limitDesc': 'Shows how much of the limit is used, on credit cards.',
  'acct.field.balance': 'Current balance',
  'acct.field.goal': 'Savings goal',
  'acct.field.goalOpt': 'Savings goal (optional)',
  'acct.field.goalOptDesc': 'Shows a progress bar on Savings & investments.',
  'acct.field.goalDate': 'Goal target date',
  'acct.field.monthly': 'Monthly contribution',
  'acct.field.invested': 'Total invested',
  'acct.field.investedOpt': 'Total invested (optional)',
  'acct.field.investedDesc': 'What you have put in, so growth can be shown against it.',
  'acct.field.starting': 'Starting amount',
  'acct.field.startingDesc': 'What the account held on its start date, so the Savings page can split what you put in from what it grew. Leave it blank and the Growth tile there has nothing to measure from and reads as a dash.',
  'acct.field.opened': 'Opened on',

  'acct.budget.on': '{name} counts toward the budget again',
  'acct.budget.off': '{name} no longer counts toward budget totals',

  'acct.overLimit': 'Over limit by {amount}',

  'acct.kpi.attention': 'Needs attention',

  'acct.aria.showTx': 'Show {name} transactions',
  'acct.aria.balance': 'Balance for {name}, {amount} — click to update',

  'acct.badge.notInBudget': 'not in budget',
  'acct.badge.noTx': 'no transactions',
  'acct.badge.asOf': 'as of {date}',
  'acct.badge.currencyClash': 'reads as {code}, not {symbol}',
  'acct.drawer.currencyClash': 'Currency conflict',

  'acct.recon.pending': {
    one: ' · {count} dated ahead, not counted yet',
    other: ' · {count} dated ahead, not counted yet',
  },
  'acct.recon.undatable': { one: ' · {count} transaction carrying a date this app cannot read, in neither window', other: ' · {count} transactions carrying dates this app cannot read, in neither window' },
  'acct.recon.useThis': 'Confirm this',
  'acct.aria.useThis': 'Set {name} balance to {amount}',
  'acct.recon.upToDate': { one: 'Up to date · {count} transaction dated ahead', other: 'Up to date · {count} transactions dated ahead' },

  'acct.aria.exclude': 'Stop counting {name} toward budget totals',
  'acct.aria.include': 'Count {name} toward budget totals again',
  'acct.btn.exclude': 'Exclude from budget',
  'acct.btn.include': 'Include in budget',
  'acct.aria.edit': 'Edit {name}',
  'acct.btn.edit': 'Edit',
  'acct.aria.openNote': 'Open the {name} note',
  'acct.btn.openNote': 'Open note',
  'acct.btn.delete': 'Delete',
  'acct.aria.delete': 'Delete the account {name}',
  'acct.delete.title': 'Delete {name}',
  'acct.delete.gone': 'Accounts/{name}.md is no longer in the vault',
  'acct.delete.folderField': 'Transactions/{label}/',
  'acct.delete.folderDesc': {
    one: 'That folder holds {count} transaction in {months} monthly file.',
    other: 'That folder holds {count} transactions in {months} monthly files.',
  },
  'acct.delete.keep': 'Keep the folder — the rows stay in your totals',
  'acct.delete.drop': 'Delete the folder too — the rows go with it',
  'acct.delete.msg': 'Move Accounts/{name}.md to your vault trash?',
  'acct.delete.noFolder': 'It has no transactions folder, so nothing else changes.',
  'acct.delete.willKeep': {
    one: 'Transactions/{label}/ is kept, so its {count} row still counts toward every period total — under a folder no account claims.',
    other: 'Transactions/{label}/ is kept, so its {count} rows still count toward every period total — under a folder no account claims.',
  },
  'acct.delete.willDrop': {
    one: 'Transactions/{label}/ goes to the trash with it, and its {count} row leaves your totals.',
    other: 'Transactions/{label}/ goes to the trash with it, and its {count} rows leave your totals.',
  },
  'acct.delete.notes': 'Notes you wrote about it stay in Notes/ and will read as unmatched. Everything goes to the vault trash, recoverable from inside Obsidian.',
  'acct.delete.confirm': 'Delete account',
  'acct.delete.failed': 'Could not delete that account ({error}) — the vault was re-read',
  'acct.deleted': 'Deleted {name}',
  'acct.deleted.withRows': {
    one: 'Deleted {name} and {count} transaction',
    other: 'Deleted {name} and {count} transactions',
  },
  'acct.empty': 'No accounts yet. Use "New account" above to add a bank account, savings pot or investment.',

  /* ---- the page header: one figure, and what it is made of ---- */
  'acct.hero.label': 'Net across your accounts',
  'acct.hero.sub': '{assets} in credit against {liabilities} overdrawn.',
  'acct.hero.elsewhere': ' Assets and debts recorded on their own pages are not counted here.',
  'imp.dateReading.dayFirst': 'Dates in this file were read as day/month, because reading them the other way put them out of order.',
  'imp.dateReading.monthFirst': 'Dates in this file were read as month/day, because reading them the other way put them out of order.',

  /* The import review table. The page is otherwise still English (see
     EXPECTED_ENGLISH_ONLY in tests/i18n-render.test.cjs); these are the names
     of its controls, and the two reasons a row arrives unticked.

     imp.near.why and imp.pending.why are printed beside the row as well as
     spoken: each is the hover title of its badge, the line under the
     description, and — through importRowWhy's {why} — the end of the tick
     box's name, so the reader hears why the box is empty before deciding.
     Kept as one string each so the three can never say different things. */
  'imp.aria.importRow': 'Import {date} {desc}, {amount}',
  'imp.aria.importRowWhy': 'Import {date} {desc}, {amount}. {why}',
  'imp.aria.category': 'Category for {desc}',
  'imp.near.why': 'Looks like the already-imported "{desc}" on {date} — the bank re-dates and re-words a charge when it settles. Tick to import anyway.',
  'imp.pending.why': 'The bank still lists this as pending, so its date and amount can both change when it settles — and a settled row at a different amount would import as a second transaction. It will arrive on the next statement as a final figure. Tick to import it now anyway.',
  'imp.aria.cancelTip': 'Discard this statement without importing anything',
  'imp.aria.remapTip': 'Set which column is the date, description and amount',
  'imp.aria.newAccountTip': 'Create an account for these rows to land in',

  'acct.duplicateFolders': {
    one: '{count} transaction folder is claimed by two accounts ({names}); only the first is read. Give each account its own folder name.',
    other: '{count} transaction folders are claimed by two accounts each ({names}); only the first is read. Give each account its own folder name.',
  },
  'acct.ignoredFiles': {
    one: '{count} account file in a sub-folder of Accounts/ is not being read ({names}). Move it directly into Accounts/ to include it.',
    other: '{count} account files in sub-folders of Accounts/ are not being read ({names}). Move them directly into Accounts/ to include them.',
  },
  /* The provenance a converted figure must never appear without. currency.js
     refused conversion because "a rate is a fact about a day that this vault
     does not hold" — so the day travels with the number, and a rate old
     enough to matter says how old. */
  'acct.hero.converted': ' Plus {list} — converted on the line above at rates for {date}.',
  'acct.hero.convertedTotal': 'Converted total {amount}',
  'acct.hero.convertedStale': ' Plus {list} — converted on the line above at rates for {date}, {days} days old.',
  'acct.hero.otherCurrencies': ' Plus {list} held in other currencies, not converted.',
  /* The liability-side twin, for the Report's Debt section. The line above
     says "held", which under a Debt heading reads as an asset — "Plus
     € 100 000 held in other currencies" about a euro bond the household
     OWES. The figure is right; the verb inverts its sign. */
  'report.debt.otherCurrencies': ' Plus {list} owed in other currencies, not converted.',
  'acct.hero.muted': 'Warnings ignored',
  /* Settings' half of the same two questions the wizard asks above. */
  /* The transaction path's own disclosure. Every figure built from
     periodSummary — hero, budget rows, donut, trend, comparison — leaves out
     accounts held in another currency, because a total in one currency cannot
     include another and this app stores no rate to convert with. Said rather
     than assumed: a silent exclusion is the one thing currency.js rules out. */
  'dash.foreignExcluded': {
    one: '{count} account in another currency ({symbols}) is not in these figures.',
    other: '{count} accounts in other currencies ({symbols}) are not in these figures.',
  },

  'settings.currencyCode.name': 'Currency code',
  'settings.currencyCode.desc': 'The three-letter ISO code for your currency symbol — ZAR, USD, EUR, IDR, CNY. Only needed if you switch exchange rates on below; the symbol above is what actually gets printed. It is asked separately because no symbol identifies a currency on its own — "$" is used by the US, Australia, Canada and Singapore alike.',
  'settings.exchangeRates.name': 'Exchange rates',
  'settings.exchangeRates.off': 'Off — never use the internet',
  'settings.exchangeRates.on': 'On — fetch exchange rates',
  'settings.exchangeRates.desc': 'Off by default, and the only thing in this plugin that makes a network request. Switched on, it asks exchangerate-api.com for the day\'s rates as often as you choose below, saves them as a readable note in your budget folder, and adds accounts held in other currencies into your totals. It sends only a currency code — never your balances or account names. Every converted figure is printed with the date its rate is for, and a rate more than a week old says so.',
  'settings.rateRefresh.name': 'How often to fetch rates',
  'settings.rateRefresh.desc': 'How often the plugin may ask for new rates, when exchange rates are on above. Daily is what it has always promised. Weekly or monthly means fewer requests — every converted figure still prints the date its rate is for, so a rate you chose to fetch rarely still says how old it is.',
  'settings.rateRefresh.daily': 'Daily',
  'settings.rateRefresh.weekly': 'Weekly',
  'settings.rateRefresh.monthly': 'Monthly',

  'acct.hero.count': 'Accounts',
  'acct.hero.oldest': 'Oldest balance check',
  'acct.hero.oldestDays': { one: '{count} day', other: '{count} days' },
  'acct.hero.oldestNone': 'none',
  'acct.hero.unreadable': { one: '{count} account balance could not be read and is left out of this total.', other: '{count} account balances could not be read and are left out of this total.' },
  'acct.hero.driftUp': ' Your stated balances read {amount} less.',
  'acct.hero.driftDown': ' Your stated balances read {amount} more.',
  'acct.where.title': 'Where it sits',
  'acct.where.sub': 'Share of what these accounts hold',
  // 2026-10-20 audit, D1-15: the same caption with its closing stop, used when
  // the other-currency sentence (acct.hero.otherCurrencies) follows it.
  'acct.where.subStop': 'Share of what these accounts hold.',
  // 2026-10-20 audit, M2-06: the Accounts hero leaves Debt-page rows out, so a
  // card in both is counted twice in net worth, not "above" (dash.overlap).
  'acct.overlap': 'Credit-card accounts tracked: {accounts} · card debts tracked: {debts} — if any card is in both, it is counted twice in net worth on the Savings page and the Dashboard.',
  'acct.where.aria': 'Share of what these accounts hold: {parts}',
  'acct.where.part': '{group} {pct}%',
  'acct.where.empty': 'Nothing to show yet.',
  /* A group whose card debt exceeds its cash cannot be drawn as a wedge. Said
     out loud rather than dropped, so the ring and the total still agree. */
  'acct.where.negative': { one: '{count} group is net negative and is not drawn: {names}', other: '{count} groups are net negative and are not drawn: {names}' },
  'acct.where.excluded': '{amount} excluded from the total above.',

  /* ---- the queue: the accounts that actually want a decision ---- */
  'acct.deck.title': { one: 'One account wants a decision', other: '{count} accounts want a decision' },
  'acct.deck.clear': 'Everything agrees with your transactions',
  'acct.deck.clearSub': 'Nothing on this page needs a decision today.',
  'acct.deck.why.drift': { one: '{count} transaction since you last confirmed implies {implied}, not {stated}', other: '{count} transactions since you last confirmed imply {implied}, not {stated}' },
  'acct.deck.why.unreadable': { one: '{count} transaction carries a date this app cannot read, so the balance cannot be checked against it', other: '{count} transactions carry dates this app cannot read, so the balance cannot be checked against them' },
  'acct.deck.why.stale': { one: 'Unconfirmed for {count} day — last checked {date}', other: 'Unconfirmed for {count} days — last checked {date}' },
  'acct.deck.why.nodate': 'No date on this figure, so nothing can check it',
  'acct.deck.why.notx': 'A folder is linked, but nothing has imported into it yet',
  'acct.deck.why.nofolder': 'Nothing imports into this account, so nothing can check the figure',
  'acct.deck.do.drift': 'Confirm {amount}',
  'acct.deck.do.stale': 'Confirm balance',
  'acct.deck.do.nodate': 'Set the date',
  'acct.deck.do.notx': 'Import transactions',
  'acct.deck.do.nofolder': 'Link a folder',

  /* ---- redesign: group-level reason + button (variant B) ---- */
  'acct.deck.show': "Show them",
  'acct.deck.groupReason.drift': "Transactions since the last confirmed balance",
  'acct.deck.groupReason.stale': "The balance hasn't been confirmed in a while",
  'acct.deck.groupReason.unreadable': "Some of the transactions have a date nothing can read",
  'acct.deck.groupReason.nodate': "The balance has no readable confirmation date",
  'acct.deck.groupReason.notx': "A folder is linked, but nothing has imported into it yet",
  'acct.deck.groupReason.nofolder': "Nothing imports into these, so nothing can check the figure",

  /* ---- who an account belongs to ---- */
  'acct.field.owner': 'Owner',
  'acct.field.ownerDesc': 'Who this account belongs to. The names come from "Household members" in the plugin settings.',
  'acct.owner.none': 'Not set',
  'acct.owner.joint': 'Joint',
  'acct.owner.all': 'Everyone',
  'acct.owner.title': 'Whose it is',
  'acct.owner.sub': 'The same net figure, split by who each account belongs to',
  'acct.owner.aria': '{owner}: {amount}. Show only these accounts',

  /* ---- the ledger ---- */
  'acct.filter.all': 'All',
  'acct.filter.flag': 'Needs a look',
  'acct.search': 'Find an account…',
  'acct.groupBy': 'Group by kind',
  'acct.table.title': 'All accounts',
  'acct.table.subAll': { one: '{count} account', other: 'All {count} accounts' },
  'acct.table.subSome': '{shown} of {total} accounts',
  'acct.table.grouped': ' · grouped by kind',
  'acct.table.flat': ' · flat',
  'acct.table.sortedBy': ' · sorted by {column}',
  // ITEM 5: the compact companion to acct.hero.otherCurrencies — a group
  // subtotal row is narrow, so this is a short tag rather than a sentence.
  'acct.table.otherCurrencies': 'plus {list}',
  'acct.col.account': 'Account',
  'acct.col.balance': 'Balance',
  'acct.col.goal': 'Progress',
  'acct.col.confirmed': 'Confirmed',
  'acct.col.state': 'State',
  'acct.col.notes': 'Notes',
  'acct.sort.name': 'name',
  'acct.sort.balance': 'balance',
  'acct.sort.flow': 'this period',
  'acct.sort.stale': 'how stale',
  'acct.aria.sortBy': 'Sort by {column}',
  'acct.aria.row': 'Show detail for {name}',
  'acct.state.ok': 'agrees',
  'acct.state.drift': 'to confirm',
  'acct.state.unreadable': 'date unreadable',
  'acct.state.stale': { one: '{count} day old', other: '{count} days old' },
  'acct.state.nodate': 'never confirmed',
  'acct.state.notx': 'nothing imported',
  'acct.state.nofolder': 'no folder linked',
  'acct.state.muted': 'ignored',
  'acct.mutedTitle': 'Ignored on this account, so it is not listed under "Needs a look".',
  'acct.emptySearch': 'No account matches that.',
  'acct.noDate': 'no date',
  'acct.growthOn': '{pct}% on {amount}',
  'acct.goalOf': '{pct}% of {amount}',
  'acct.limitOf': '{pct}% of {amount}',
  'acct.drawer.recon.ok': 'This figure matches your transactions — nothing outstanding.',
  'acct.drawer.recon.stale': 'Last confirmed {date}. Confirm it and the checking starts fresh from today.',
  'acct.drawer.recon.nodate': 'No confirmed date yet — set one and this figure can be checked against your transactions.',
  'acct.drawer.recon.notx': 'A transactions folder is linked, but nothing has imported into it yet. Import a statement and the figure becomes checkable.',
  'acct.drawer.recon.nofolder': 'Nothing imports into this account. Link a transactions folder and the figure becomes checkable.',
  'acct.drawer.recon.unreadable': 'This figure cannot be checked against your transactions yet.',
  'acct.drawer.drift': { one: '{count} transaction since {date} implies {implied} — {diff} {dir} than the figure on file.', other: '{count} transactions since {date} imply {implied} — {diff} {dir} than the figure on file.' },
  'acct.insp.aria': 'Account detail',
  'acct.insp.drift': 'The transactions since you last confirmed disagree with the figure you typed.',
  'acct.insp.which': 'Which one is wrong?',
  'acct.insp.stated': 'Stated on {date}',
  'acct.insp.since': { one: '{count} transaction since', other: '{count} transactions since' },
  'acct.insp.implied': 'Implied today',
  'acct.row.flow': '{amount} in {period}',
  'acct.drawer.sameDay': { one: "{count} transaction on {date} ({amount}) counts as already inside the confirmed balance. If it isn't, set an earlier date.", other: "{count} transactions on {date} ({amount}) count as already inside the confirmed balance. If they aren't, set an earlier date." },
  'acct.drawer.lower': 'lower',
  'acct.drawer.higher': 'higher',
  'acct.drawer.limit': 'Credit limit',
  'acct.drawer.available': 'Available',
  'acct.drawer.goal': 'Savings goal',
  'acct.drawer.toGo': 'To go',
  'acct.drawer.invested': 'Total invested',
  'acct.drawer.growth': 'Growth',
  /* Audit of 7 Oct 2026 (Savings + Accounts). The drawer's growth on one basis:
     Put in + Growth = the balance it is measured on, and the file's own
     total_invested captioned as the file's. Then the owner-scoped counts, and
     the "Needs a look" table's own grouping (acct.table.grouped stays: it is
     still right for every other filter). */
  'acct.drawer.putIn': 'Put in',
  'acct.drawer.measuredOn': 'Growth is measured on',
  'acct.drawer.investedFile': 'Total invested (account file)',
  'acct.hero.factsScope': 'These counts are for “{owner}” only — the total above covers every account.',
  'acct.deck.clearOwner': 'Nothing for “{owner}” needs a decision',
  'acct.table.byReason': ' · grouped by reason',
  'acct.drawer.monthly': 'Monthly',
  'acct.drawer.flow': 'This period',
  'acct.drawer.rows': { one: '{count} transaction', other: '{count} transactions' },
  'acct.drawer.ahead': 'Still to come',
  'acct.drawer.aheadRows': { one: '{count} transaction dated later this period', other: '{count} transactions dated later this period', },
  'acct.drawer.folder': 'Transactions folder',
  'acct.drawer.inBudget': 'Counts toward the budget',
  'acct.drawer.yes': 'Yes',
  'acct.drawer.no': 'No',
  'acct.btn.seeTx': 'See transactions',
  'acct.btn.editBalance': 'Edit balance',

  /* ===================== shell chrome + Dashboard page ==================== */
  'shell.connect.title': 'Budget folder not found',
  'shell.connect.btn': 'Open plugin settings…',
  'shell.saveChanges': 'Save changes',
  'shell.dash.trend': 'Spending trend',
  'shell.dash.trendSub': 'Spent vs spending budget',
  'shell.dash.split': 'Where it went',
  'shell.dash.vsActual': 'Budget vs actual',
  'shell.dash.position': 'Where you stand',
  'shell.legend.spent': 'Spent',
  'shell.legend.over': 'Over budget',
  'shell.legend.income': 'Income',
  'shell.legend.budget': 'Spending budget',
  'shell.tx.search': 'Search description or note…',
  'shell.tx.wholeHistory': 'whole history',
  'shell.tx.export': 'Export',
  'shell.tx.report': 'Report',
  'shell.tx.deleteFiltered': 'Delete these rows',
  'shell.tx.add': 'Add transaction',
  'shell.bud.title': 'Category budgets',
  'shell.bud.export': 'Export',
  'shell.bud.copyPrev': 'Copy previous period',
  'shell.bud.save': 'Save budget',

  'dash.greet.morning': 'Good morning',
  'dash.greet.afternoon': 'Good afternoon',
  'dash.greet.evening': 'Good evening',
  'dash.greet.line': '{greeting}, {name}',
  'dash.hero.remaining': 'Spending budget remaining this period',
  'dash.hero.overspent': 'Over the spending budget this period',
  'dash.hero.sub': '{spent} spent of {budgeted} spending budget',
  'dash.hero.assumedIncluded': 'includes {amount} already spent',
  'dash.hero.nettedOff': '{amount} in refunds not taken off this figure',
  'dash.hero.importedTo': 'Statements imported to {date}',
  'dash.hero.setUpBudget': 'Set up this period\'s budget',
  'dash.stat.income': 'Total income',
  'dash.stat.budgeted': 'Budgeted',
  'dash.stat.spent': 'Total spent',
  'dash.stat.uncategorised': 'Uncategorised',
  'dash.stat.allocated': '{pct}% of income',
  'dash.stat.allocatedOf': '{pct}% of planned income ({amount})',
  'dash.stat.setAside': '{amount} for savings',
  'dash.stat.ofWhichSetAside': '{moved} of {amount} saved so far',
  'dash.stat.setAsideUnseen': '{amount} for savings — fund statements stop on {date}, so what was saved cannot be seen yet',
  'dash.scheduledAhead': 'Up to today · {amount} more is dated later this period',
  'dash.fundedFromSavings': {
    one: '{amount} more went out of your funds ({count} transaction), which this budget does not count',
    other: '{amount} more went out of your funds ({count} transactions), which this budget does not count',
  },
  'dash.stat.used': '{pct}% of spending budget used',
  'dash.stat.review': 'review in Transactions',
  'dash.stat.notIncome': '{amount} came in without a category — not counted here',
  'dash.stat.missing': 'Missing categories',
  'dash.stat.missingSub': { one: '{count} transaction — recategorise', other: '{count} transactions — recategorise' },
  'dash.stat.missingNames': '{names} +{count} more',

  'dash.col.category': 'Category',
  'dash.col.budget': 'Budget',
  'dash.col.spent': 'Spent',
  'dash.col.remaining': 'Remaining',
  'dash.table.empty': 'No budget or transactions in this period yet.',

  'dash.pos.sub': 'As things stand today — these do not move with the period above',
  'dash.pos.netWorth': 'Net worth',
  /* "{owed} you owe", not "{owed} owed" (2026-10-20 audit, D2-13): the tile
     two places along is "Owed to you", and a bare "owed" named the opposite
     direction beside it. */
  'dash.pos.netWorthSub': '{owned} owned · {owed} you owe',
  'dash.pos.netWorthSay': 'Net worth {net} — {owned} owned against {owed} owed. Open Savings and Investments.',
  'dash.pos.debt': 'Debt',
  'dash.pos.debtSplit': '{accounts} on accounts · {debts} on the debt page',
  'dash.pos.debtActive': { one: '{count} active', other: '{count} active' },
  /* Everything owed sits on ACCOUNTS — an overdrawn cheque account, a card in
     the red — and nothing on the Debt page. Says which ledger the figure came
     from, because quoting a count of debt-page rows here printed "0 active"
     under a real amount. */
  'dash.pos.debtAccounts': { one: 'all on {count} account', other: 'all on {count} accounts' },
  'dash.pos.debtNone': 'nothing owed',
  'dash.pos.debtSay': 'Debt {amount} owed. Open the Debt page.',
  'dash.pos.debtSayNone': 'No debt owed. Open the Debt page.',
  'dash.pos.owed': 'Owed to you',
  'dash.pos.owedOpen': {
    one: '{count} outstanding',
    other: '{count} outstanding',
  },
  'dash.pos.owedOldest': {
    one: ' · oldest out {days} day',
    other: ' · oldest out {days} days',
  },
  'dash.pos.owedRecovered': '{amount} recovered',
  'dash.pos.owedNone': 'nothing lent out',
  'dash.pos.owedSay': {
    one: '{amount} owed to you across {count} entry. Open Owed money.',
    other: '{amount} owed to you across {count} entries. Open Owed money.',
  },
  'dash.pos.owedSayNone': 'Nothing outstanding. Open Owed money.',
  'dash.pos.savings': 'Savings & investments',
  'dash.pos.savingsSub': '{savings} savings · {invested} invested',
  'dash.pos.savingsSay': '{amount} in savings and investments. Open Savings and Investments.',
  'dash.pos.savingsDriftUp': ' Your stated balances read {amount} less.',
  'dash.pos.savingsDriftDown': ' Your stated balances read {amount} more.',

  'dash.overlap': 'Credit-card accounts tracked: {accounts} · card debts tracked: {debts} — if any card is in both, it is counted twice above.',
  'dash.overlap.btn': 'Review debts',
  'dash.overlap.aria': 'Review tracked debts on the Debt page',
  'dash.stale.noDate': 'none of them carry a date',
  'dash.stale.oldest': {
    one: 'the oldest {days} day ago',
    other: 'the oldest {days} days ago',
  },
  'dash.stale.all': { one: 'Built from a balance nobody has confirmed recently', other: 'Built from {count} balances nobody has confirmed recently' },
  'dash.stale.some': 'Built from {stale} of {total} balances nobody has confirmed recently',
  'dash.stale.line': '{line} — {age}.',
  /* Appended to the line above. How far the imported transactions have already
     moved those balances, so "old" carries a size rather than only an age. */
  'dash.stale.driftUpIncluded': ' Transactions since then add {amount}, already counted in these figures.',
  'dash.stale.driftDownIncluded': ' Transactions since then take off {amount}, already counted in these figures.',
  'dash.stale.btn': 'Review balances',
  'dash.stale.aria': 'Review account balances on the Accounts page',

  /* The pill for "every period this vault holds". Sits beside 3M/6M/1Y/5Y, so
     it has to stay about that short in every language. */
  'dash.range.all': 'All',
  'dash.trend.range': 'Spending trend range',
  'dash.trend.sub': { one: 'Spent vs spending budget · {count} period', other: 'Spent vs spending budget · {count} periods' },
  'dash.trend.clamped': ' · all the history imported so far',
  'dash.trend.empty': 'Import a second period of transactions and the trend line starts here.',
  'dash.trend.empty.manual': 'Add a second period of transactions and the trend line starts here.',
  'dash.trend.aria': {
    one: 'Spent, spending budget and income over the last {count} period',
    other: 'Spent, spending budget and income over the last {count} periods',
  },
  'dash.trend.inProgress': 'The current period is still in progress — its point on the chart will keep moving until it ends.',
  /* The trend chart is history: every point but the last is a closed period, so
     these read as a verdict on it rather than as the Budgets page's "left",
     which is about a period still being spent. The running period is the one
     exception, and gets its own shorter note here. */
  'dash.trend.tip.inProgress': 'Still in progress — not the final figure for this period.',
  'dash.trend.tip.over': '{amount} over the spending budget',
  'dash.trend.tip.under': '{amount} under the spending budget',

  'dash.split.summary': { one: '{amount} across {count} category · {month}', other: '{amount} across {count} categories · {month}' },
  'dash.split.uncatNote': ' · {amount} uncategorised, not shown',
  /* The other half of the difference between this donut and "Total Spent":
     refunds and credits that shrank a slice instead of drawing one. */
  'dash.split.nettedNote': ' · {amount} in refunds netted off',
  'dash.split.setAsideNote': ' · {amount} set aside',
  'dash.split.onlyUncat': '{amount} went out this period, but none of it is categorised yet — set categories in Transactions and the split appears here.',
  'dash.split.empty': 'Nothing categorised as spending in this period yet.',
  'dash.split.aria': 'Spending split for {month}: ',
  'dash.split.sliceAria': '{cat}: {amount}, {pct}% of spending — show transactions',
  'dash.split.noteAria': 'Open the {cat} category note',
  'dash.split.expandAria': '{cat}: {amount}, {pct}% of spending — show its subcategories',
  'dash.split.subsAria': '{cat} subcategories',
  'dash.split.subAria': '{cat}, {sub}: {amount} — show transactions',
  'dash.split.subNoneAria': '{cat}, no subcategory: {amount} — show transactions',
  'dash.split.subAllAria': 'Show all {cat} transactions',
  'dash.split.subAll': 'All transactions',
  'dash.split.noteMissing': 'No category note found for "{cat}"',
  /* The donut's centre figure, NOT "Total spent" — that's the hero tile's
     gross figure above it. This one is categorised spend with refunds netted
     off inside their category, which the subtitle already discloses. */
  'dash.split.centerLabel': 'Categorised spending',

  /* -------------------------- financial health ---------------------- */
  'shell.dash.health': 'Financial health',
  'dash.health.sub': {
    one: 'Averaged over your last completed period',
    other: 'Averaged over your last {count} completed periods',
  },
  'dash.health.subNone': 'No completed periods to average yet',
  'dash.health.leftOut': {
    one: '{periods} left out: statements stop before it ended',
    other: '{periods} left out: statements stop before they ended',
  },
  'dash.health.months': 'of essential spending covered',
  /* The setup hint doubles as the only documentation most readers will meet, so
     it names the CONTROL rather than the frontmatter key it writes: the key is
     still hand-editable, but sending a reader to YAML when a dropdown exists
     reads as the app admitting it has no UI for its own feature. */
  'dash.health.setup': 'Mark a savings account as your Emergency fund on the Accounts page to start tracking this',
  'dash.health.needHistory': 'needs income history',
  'dash.health.noEssential': 'no essential spending recorded to measure this against',
  'dash.health.over': '{name} is marked to set aside more than it actually holds',
  /* "of budget income": both shares divide by BUDGET income (health-data.js),
     the base the Score's saving and debt parts now name — so the tile and the
     part read alike (2026-10-20 audit, L2 alignment). */
  'dash.health.savings': 'of budget income saved on average',
  'dash.health.savingDown': 'averaging {amount} a month coming out',
  /* One per-unit form for Dashboard prose, " a month" / " a day" (2026-10-20
     audit, MT-12): this read "R 4 210 / month" on the same page as
     "R 870/day" (figures made up). */
  'dash.health.perMonth': '{amount} a month',
  'dash.health.debt': 'of budget income to debt interest on average',
  'dash.health.debtNone': 'no debts recorded',
  'dash.health.debtFree': 'debt-free',
  'dash.health.debtNoRate': 'no rate recorded on your debts',
  'dash.health.score': 'financial score',
  'dash.health.strong': 'strong',
  'dash.health.steady': 'steady',
  'dash.health.attention': 'needs attention',
  /* The Financial health card's pillar panel (variant B, Nov 2026). Names come from
     dash.health.why.name.*, the points aria from score.gap.railAria and the fix sentence
     under the footer from the same keys the Score page uses, so the two pages say the
     same thing. xh and zu carry English here until a native reviewer reaches them. */
  'dash.health.panel.title': 'What the {score} is made of',
  'dash.health.panel.points': 'points earned / possible',
  'dash.health.fact.reserves': {
    one: '{months} of {count} month covered · {amount}',
    other: '{months} of {count} months covered · {amount}',
  },
  'dash.health.fact.saving': '{pct} of budget income · {amount} a month',
  'dash.health.fact.debt': '{pct} of budget income to interest',
  'dash.health.fact.wealth': '{amount} net worth · {times} years of budget income',
  'dash.health.drag': 'Most points lost: {name}, {lost} of its {max}.',
  'dash.health.dragNone': 'Every part is earning full marks. Well done.',
  'dash.health.pillarUnmeasured': '{name}: not measured yet',
  /* The explanation popup. It answers three questions in order — what the score
     is, where this household's points went, and what to do next — because a
     reader who opens it is asking the third one and will not find it under a
     wall of methodology. */
  'dash.health.why.bands': '{strong}+ is strong · {steady}–{strongLess} is steady · under {steady} needs attention',
  'dash.health.why.name.reserves': 'Emergency cover',
  'dash.health.why.name.saving': 'Saving',
  'dash.health.why.name.debt': 'Debt',
  'dash.health.why.name.spending': 'Spending',
  'dash.health.why.name.wealth': 'What you own',
  'dash.health.why.fixTrim': 'Spend {amount} less a month on day-to-day living to bring it under {pct}% of your income.',
  'dash.health.why.fixBuild': 'Grow your savings, investments or property by {amount} — or pay down debt by the same — to reach {times} years of income.',
  'dash.health.why.points': '{points} of {max}',
  'dash.health.why.fixFund': 'Put {amount} more into your emergency savings to cover {target} months.',
  'dash.health.why.fixMonthly': 'Save {amount} more each month to reach {pct}% of your income.',
  'dash.health.why.fixInterest': 'You pay {amount} a month in interest that gets you nothing. Clear that debt and the points come back.',

  /* ------------------------------ score page ----------------------------- */
  'nav.score': 'Score',
  'score.subNote': 'How your score is worked out, what is going well, and what would move it',
  'score.outOf': '/ 100',
  'score.meterAria': 'Financial score {score} out of 100',
  'score.hero.sub': {
    one: 'Averaged over your last completed period',
    other: 'Averaged over your last {count} completed periods',
  },
  'score.say.strong': 'This is a strong position. The habits behind it are the ones worth protecting when something changes — a move, a new job, a rate rise.',
  'score.say.steady': 'A solid base with room to build on. The list below is in order: the first one moves the number most.',
  'score.say.attention': 'There is ground to make up, and the good news is that it is specific. Start at the top of the list below — one thing, not five.',
  'score.good.title': 'What is going well',
  'score.good.sub': {
    one: '{count} part of your money is at or near full marks',
    other: '{count} parts of your money are at or near full marks',
  },
  'score.work.title': 'What would move it most',
  'score.work.sub': 'Biggest gap first — each shows where you are, what to aim for, and how to get there',
  'score.gap.points': '{points} points to gain',
  'score.win.fullMarks': 'Completed',
  'score.win.reserves': 'You could cover months of essentials with nothing coming in. That is the difference between a setback and a crisis.',
  'score.win.saving': 'You put real money aside every month, not just what happens to be left over.',
  'score.win.debtNone': 'Nothing is going to interest — though no debts are recorded, so this reflects what your files say rather than a check of them.',
  'score.win.debt': 'Nothing is lost to interest. Every rand you earn is still yours to use.',
  'score.win.debtNoRate': 'Your repayments sit comfortably against your income — though none of your debts records an interest rate, so what they cost you to carry is not counted here.',
  'score.win.spending': 'Your outgoings leave room to breathe — you are not living at the edge of what comes in.',
  'score.win.wealth': 'What you own has grown well past what you owe. That is the part that quietly grows on its own.',
  'score.now.reserves': 'Now: {months} months covered · {amount} in your emergency funds · goal {target} months',
  'score.now.reserves.essentials': 'Essentials average {amount} a month.',
  'score.now.saving': 'Averaging {pct} of budget income saved · {amount} a month over recent periods — regular transfers into your funds; windfalls ticked Excl. budget are left out',
  'score.now.savingDown': 'Averaging {amount} a month drawn out of savings over recent periods, not added to it',
  'score.now.debt': 'Averaging {pct} of budget income going to interest over recent periods',
  'score.now.budget': 'budget used {pct}',
  'score.how.reserves': 'Money set aside that could carry the household with no income, counted in months of essential spending.',
  'score.how.reserves.essentialDef': '"Essential" excludes luxuries, giving, savings, investment, income and transfers, plus anything added under Settings → Non-essential groups.',
  'score.how.saving': 'What reaches your savings and investments each month, as a share of your budget income.',
  'score.how.debt': 'What debt costs you — interest, and the repayments you are committed to.',
  'score.how.spending': 'How much of your household income is promised before you decide anything, how much of it you spend in all, and whether you stay inside your own budget.',
  'score.how.wealth': 'Everything you own, less everything you owe, against a year of budget income.',
  'score.how.foot': 'A part your files cannot answer yet is left out and the rest share its weight — so the score is always out of 100, and never marks you down for a question you have not been asked.',
  'score.guide.reserves': 'Mark the account holding this money as your emergency fund on the Accounts page, then feed it whatever is comfortable each month. Consistency beats size — a standing transfer on payday beats whatever is left at month end.',
  'score.guide.saving': 'Move the transfer to the day you are paid rather than the day before the next one. Saving what is left over means saving what nothing else wanted; saving first means the rest of the month adjusts around it.',
  'score.guide.debt': 'Put every spare rand at the debt with the highest rate, not the biggest balance — that is the one quietly costing the most. Keep the minimums on the rest so nothing slips while you clear it.',
  'score.guide.spending': 'Look first at what is committed before you decide anything: the debit orders, the policies, the subscriptions that renewed without asking. One cancelled contract lowers this every month from now on, where a careful week lowers it once.',
  'score.guide.wealth': 'This moves slowly, and that is normal. It grows out of the other four — money kept rather than spent, debt cleared rather than carried — so working the list above is what moves it.',
  'score.empty.title': 'Not enough history yet',
  'score.empty.body': 'The score averages your last six completed periods, so it appears once there are transactions to average. Import a statement, or add a few periods, and it fills in on its own.',
  'score.empty.body.manual': 'The score averages your last six completed periods, so it appears once there are transactions to average. Add a few transactions, or a few periods, and it fills in on its own.',
  'score.empty.unmeasured.title': 'Not enough to score yet',
  'score.empty.unmeasured.body': 'Most of the score is measured against what you earn — saving, spending, debt and net worth are all shares of income. Without income recorded there is too little here to score honestly. Give the transactions that pay you an income-type category and the score appears.',

  /* ------------------------- money-flow card -------------------------- */
  'score.flow.title': 'Where the money went',
  'score.flow.sub': 'Every rand of budget income this period, and what happened to it',
  'score.flow.moneyIn': 'Money in',
  'score.flow.thisPeriod': 'this period',
  'score.flow.committed': 'Committed & fixed bills',
  'score.flow.living': 'Living costs',
  'score.flow.saving': 'Saving',
  'score.flow.notYetSpent': 'Not yet spent',
  'score.flow.overspent.name': "Overspent",
  'score.flow.overspent.sub': "You spent {amount} more than came in",
  'score.flow.empty.noIncome': 'Nothing has come in yet this period — the picture fills in as income and spending land.',
  'score.flow.empty.noSpend': '{amount} came in, but nothing has been spent or set aside yet.',
  'score.flow.sub.pctOfIncome': '{pct} of income',
  'score.flow.sub.committedDebt': '{pct} of income · incl. {amount} debt repayments',
  'score.flow.sub.savingZero': 'Nothing reached savings or investments this period',
  'score.flow.sub.notYetSpent': '{inBudget} still inside the spending budget · {neverBudgeted} never budgeted at all',
  'score.flow.subA.overBudget': "{amount} over the spending budget · {neverBudgeted} never budgeted at all",
  'score.flow.amountPct': '{amount} · {pct}',
  'score.flow.ariaLabel': 'Income of {income} splits into {committed} committed and fixed bills, {living} living costs, {saving} saving, and {notYetSpent} not yet spent.',
  'score.flow.chip.committed': 'Inside committed',
  'score.flow.committed.empty': 'No categories are marked fixed yet — use the fixed-bill toggle on the Budget page for each one (rent, debt repayments, policies) and this will fill in.',
  'score.flow.committed.empty.scoreNote': 'This also feeds a third of the Spending part of your Score — until something is flagged fixed, that part reads as if you have no fixed bills at all.',
  'score.flow.chip.debtRepayments': 'Debt repayments',
  'score.flow.chip.ofWhichInterest': 'interest inside that',
  'score.flow.chip.housing': 'Housing & utilities',
  'score.flow.chip.subscriptions': 'Insurance & subscriptions',
  'score.flow.chip.other': 'Other committed',
  'score.flow.chip.budget': 'Against the budget',
  'score.flow.chip.budgeted': 'Spending budget',
  'score.flow.chip.allocatedOfIncome': 'Share of income budgeted',
  'score.flow.chip.spent': 'Spent',
  'score.flow.chip.budgetUsed': 'Budget used this period',
  'score.flow.chip.budgetUsedNote': 'This period only — the score above uses a six-period average.',
  'score.flow.chip.lefts': 'Money left — two kinds',
  'score.flow.chip.leftInBudget': 'Left in the spending budget',
  'score.flow.chip.neverBudgeted': 'Income never budgeted',
  'score.flow.chip.together': 'Together',
  /* 2026-10-07 audit (L2a-03): "never budgeted" is income the WHOLE plan never
     claimed, so the plan's set-aside gets its own left, and a plan claiming more
     than its income says so in words. The two sub-line variants are the
     over-allocated twins of score.flow.sub.notYetSpent / score.flow.subA.overBudget;
     setAsideToMove is appended to either after " · ". */
  'score.flow.chip.leftsThree': 'Money left — three kinds',
  'score.flow.chip.setAsideToMove': 'Set aside, still to move',
  'score.flow.chip.overAllocated': 'Budgeted beyond income',
  'score.flow.sub.overAllocated': '{inBudget} still inside the spending budget · {beyond} budgeted beyond income',
  'score.flow.subA.overAllocated': '{amount} over the spending budget · {beyond} budgeted beyond income',
  'score.flow.sub.setAsideToMove': '{amount} still to move into savings',
  /* 2026-10-07 audit (L2a-06): the fixed-bills and living-costs shares, and the
     trim built from them, divide by HOUSEHOLD income, and now say so; the saving
     line keeps "of income" (budget income). These replace score.now.fixed,
     score.now.living and dash.health.why.fixTrim on the Score. */
  'score.now.fixedHousehold': 'fixed bills {pct} of household income',
  'score.now.householdIncome': 'household income averages {amount} a month, counting money kept out of the budget',
  'dash.health.why.fixTrimHousehold': 'Spend {amount} less a month on day-to-day living to bring it under {pct}% of your household income.',
  'score.ring.aria': 'Score {score} of 100. {parts}.',
  'score.ring.showAll': 'Show all five parts',
  'score.ring.hint': 'Tap a part to see it on its own.',
  'score.gap.railAria': '{name}: {points} of {max} points earned.',
  /* 2026-10-20 audit (M1-05, M1-06, M1-07). Which income each figure divides
     by, named beside it: the saving, debt and net-worth figures divide by
     BUDGET income (the Dashboard's, Excluded windfalls out), the two spending
     shares by HOUSEHOLD income. The Spending row's inclusive measure is "all
     spending" — the flow card's "Living costs" band is what is left after
     fixed bills and saving, a different quantity. And every part of "Not yet
     spent" is named under it, so its caption adds up to the band. */
  'score.now.wealthBase': 'Now: {amount} net worth · worth {times} years of budget income ({income} a month)',
  'score.now.allSpendHousehold': 'all spending (fixed bills included) {pct} of household income',
  'score.gap.fixMonthly': 'Save {amount} more each month to reach {pct}% of your budget income.',
  'score.gap.fixBuild': 'Grow your savings, investments or property by {amount} — or pay down debt by the same — to reach {times} years of budget income.',
  'score.gap.fixTrim': 'Spend {amount} less a month in all, fixed bills included, to bring your spending under {pct}% of your household income.',
  'score.flow.sub.incomeToCome': '{amount} of planned income not in yet',
  'score.flow.sub.incomeAbovePlan': '{amount} more income than planned',
  'score.flow.sub.setAsideOver': '{amount} more sent to savings than the plan set aside',
  'score.flow.sub.alreadySpent': '{amount} the budget already counts as spent',
  'score.flow.chip.alreadySpentNote': 'Not yet spent, above, is {amount} more than Together: money still in hand that the budget already counts as spent.',

  /* --------------------- what's left + comparison ------------------- */
  'shell.dash.left': 'Money left this period',
  'dash.left.sub': 'Before this period ends on {date}',
  'dash.left.nowSub': 'Money you have right now',
  'dash.left.notNow': 'This card measures the money you have right now, so it only reads true for the period you are in. Switch to {period} to see it.',
  'dash.left.cash': 'in your accounts',
  'dash.left.committed': 'still committed',
  /* Earmarked fund balances — "in your funds", not "set aside" (2026-10-20
     audit, D2-12): CONTEXT.md reserves "set aside" for money moved under a
     savings or investment category in a period, which is a different
     quantity printed on the same Dashboard. barAriaSetAside below names this
     same term for a screen reader and says it the same way. */
  'dash.left.earmarked': 'in your funds',
  'dash.left.earmarkedFrom': { one: '{count} fund', other: '{count} funds', },
  'dash.left.free': 'actually free',
  'dash.left.short': 'short',
  'dash.left.counted': {
    one: '{count} account',
    other: '{count} accounts',
  },
  'dash.left.unconfirmed': '{count} unconfirmed',
  'dash.left.undated': '{count} with no balance date',
  'dash.left.outside': {
    one: '{count} account outside the budget not counted ({amount})',
    other: '{count} accounts outside the budget not counted ({amount})',
  },
  'dash.left.confirmDay': {
    one: '{count} row on a confirmation day ({amount}) is already inside these balances',
    other: '{count} rows on a confirmation day ({amount}) are already inside these balances',
  },
  'dash.left.orders': {
    one: '{count} debit order',
    other: '{count} debit orders',
  },
  'dash.left.instalments': {
    one: '{count} debt repayment',
    other: '{count} debt repayments',
  },
  'dash.left.cards': {
    one: '{count} card settlement',
    other: '{count} card settlements',
  },
  'dash.left.none': 'nothing scheduled',
  'dash.left.cardDue': 'card to settle',
  'dash.left.cycle': '{spend} on the card this cycle, of the {settling} that settles it',
  'dash.left.cycleAria': 'Card spending {spend} against {settling} of settling income, {pct} percent',
  'dash.left.cycleUnder': '{amount} of headroom before the {date} settlement.',
  'dash.left.cycleOver': '{amount} MORE than the income that settles it on {date}.',
  'dash.left.incoming': '{amount} lands on {date}',
  'dash.left.incomingNotImported': '{amount} expected {date} — not imported yet',
  'dash.left.incomingCovers': 'That covers everything above and leaves about {amount}.',
  'dash.left.incomingShort': 'Even after that you are {amount} short.',
  'dash.left.days': {
    one: '{count} day',
    other: '{count} days',
  },
  'dash.left.perDay': '{amount} a day',
  'dash.left.barAria': 'Of {cash}, {committed} is committed and {free} is free',
  'dash.left.barAriaSetAside': 'Of {cash}, {earmarked} is in your funds, {committed} is committed and {free} is free',
  /* The same bar when the commitments exceed the cash. The sighted reader sees
     a fully-amber bar and the figure above it labelled "short"; the neutral
     wording announced "{free} is free" for money that is not there, which is
     the one sentence a screen-reader user has no second cue to correct. */
  'dash.left.barAriaShort': 'Of {cash}, {committed} is committed — {short} more than you have',
  'dash.left.owedCard': '{amount} is owed on {name} — already spent, and not taken off any figure above.',
  'dash.left.owedCards': '{amount} is owed across {count} credit cards — already spent, and not taken off any figure above.',
  'dash.left.whatsCounted': 'What\'s counted as committed',
  'dash.left.expected': 'expected {date}',
  'dash.left.overdue': 'was due {date}',
  'dash.left.thisPeriod': 'due this period',
  /* 2026-10-07 audit. A debit order whose due date has passed while its
     account has not been imported up to that day: held in "still
     committed" rather than dropped. {date} is the due date in prose form
     ("Oct 1", ctx.dateText — the ISO key until the 2026-10-20 audit), as in
     dash.left.expected / dash.left.overdue; the count is how many such
     orders, beside "N debit orders" under "still committed". */
  'dash.left.notImported': 'due {date} — not imported yet',
  'dash.left.notImportedCount': { one: '{count} not imported yet', other: '{count} not imported yet' },
  /* The Dashboard's "Owed to you" tile (dash.pos.*): money owed TO the
     household in another currency, held out of the tile's figure. {list} is
     the amounts in their own symbols, joined with " · ". Leading space: it
     is appended to the tile's sub-line and its aria-label, like
     acct.hero.otherCurrencies on the net-worth tile beside it. */
  'dash.pos.owedOtherCurrencies': ' Plus {list} owed in other currencies, not converted.',
  /* The same tile when NOTHING is outstanding in the household's own
     currency but money is still out in another: the tile's own sentence
     rather than "Nothing outstanding." followed by the list, which denied the
     money and then named it. {symbol} is the household's currency symbol;
     {list} as above. The sub-line is followed by dash.pos.owedOldest when a
     lending date is known; the second key is the tile's aria-label. */
  'dash.pos.owedOnlyOther': 'Nothing outstanding in {symbol} · {list} owed in other currencies, not converted',
  'dash.pos.owedSayOnlyOther': 'Nothing outstanding in {symbol}. {list} owed to you in other currencies, not converted. Open Owed money.',
  'dash.left.lastCharged': 'usually about {amount}',
  'dash.left.times': '{count} × {amount}',
  'dash.left.asListed': 'as listed, no charge history',
  'dash.left.contracted': 'contracted instalment',
  'dash.left.settledInFull': 'settled in full, current balance',
  'dash.left.source': 'Amounts are what is usually charged (the middle of the last three charges), not the figure typed on the Services page. Counted: your Services list, your Debt page, and debit orders seen going off for the same amount on about the same day each month. A charge paid by hand on different days — rent paid by EFT, say — is not counted unless it is on your Services list.',
  'dash.split.colCat': 'Category',
  'dash.split.colSpent': 'Spent',
  'dash.split.colChange': 'Change',
  'dash.split.new': 'new',
  'dash.split.r1m': 'Last month',
  'dash.split.rPrev': 'Prev',
  'dash.split.rangeAria': 'Comparison range',
  'dash.split.likeForLike': {
    one: 'This period is {count} day old, so the {range} column counts only the first day of each earlier period. Like-for-like — it is not a full-period average.',
    other: 'This period is {count} days old, so the {range} column counts only the first {count} days of each earlier period. Like-for-like — it is not a full-period average.',
  },

  'dash.err.render': 'Could not draw the {label} — {error}',

  /* Owed money. The chip beside a partly-repaid entry's status: how much has
     come back. Its tap reveals the whole sum (lent, back, outstanding). */
  'owed.repaid.chip': '{amount} back',

  /* The Owed money table's control names. The status pill is one sentence per
     state rather than a status word dropped into a frame: "paid", "{amount}
     left" and "outstanding" do not take the same grammar in most languages. */
  'owed.aria.statusPaid': '{person}: Paid — click to change',
  'owed.aria.statusLeft': '{person}: {amount} left — click to change',
  'owed.aria.statusOutstanding': '{person}: Outstanding — click to change',
  'owed.aria.description': 'Description for {person}',
  'owed.aria.amount': 'Amount for {person}',
  'owed.aria.lent': 'Date lent to {person}',
  'owed.aria.due': 'Due date for {person}',
  'owed.aria.repay': 'Record a repayment from {person}',
  'owed.aria.repayTip': 'Record money that came back',
  'owed.aria.remove': 'Remove {person}',

  /* ------------------------------- Debt page ------------------------------
     "Interest this month" on the Debt page. Both strings exist because a debt
     with a BLANK rate is unknown, not zero: summing only the debts that state
     a rate and printing that total unqualified quotes a figure the vault does
     not support, and reading a blank as 0% understates what the debt costs to
     carry. So the tile says what it covers instead of picking one of those.

     `partial` pluralises on the number MISSING a rate, but t() only ever reads
     `count` to choose the form — so the caller passes it twice, the same way
     'tx.showMore' does:

       i18n.t('debt.interest.partial',
              { shown, total, missing, count: missing })

     Pass `missing` alone and every language picks its `other` form, which
     reads "1 have no rate" — wrong in the exact case the tile exists for. */
  'debt.interest.noRates': 'add a rate to any debt to see this',
  'debt.interest.partial': {
    one: 'covers {shown} of {total} debts · {missing} has no rate',
    other: 'covers {shown} of {total} debts · {missing} have no rate',
  },
  /* The payoff curve's accessible name. The chart is role="img", so this is
     everything a screen reader gets from it: what is owed today, then one
     sentence per plan ({plans}, joined by a space) saying where its line ends —
     the month it reaches zero, or what is still owed where the chart stops.
     {plan} is the plan's name as the cards beside the chart print it. */
  'debt.curve.aria': 'Total owed under each payoff plan, {from} to {to}, starting at {start}. {plans}',
  'debt.curve.aria.cleared': '{plan}: cleared by {month}.',
  'debt.curve.aria.owed': '{plan}: {amount} still owed in {month}.',

  /* The Debt table's control names, the two selects above the payoff chart
     (shell.js, through data-i18n-aria), and the button on the card-overlap
     caveat. As on Owed money, the status pill is a sentence per state. */
  'debt.aria.reviewCards': 'Review credit-card accounts on the Accounts page',
  'debt.aria.statusSettled': '{name}: Settled — click to change',
  'debt.aria.statusActive': '{name}: Active — click to change',
  'debt.aria.balance': 'Balance owed on {name}',
  'debt.aria.rate': 'Annual interest rate on {name}',
  'debt.aria.payment': 'Monthly payment on {name}',
  'debt.aria.extra': 'Extra paid each month on {name}',
  'debt.aria.category': 'Budget category for {name}',
  'debt.aria.remove': 'Remove {name}',
  'debt.aria.strategy': 'Payoff method',
  'debt.aria.range': 'Payoff chart range',

  /* ------------- accessible names on pages still written in English -------------
     Savings, Services, Tax, Food, Notes and the loan calculators have not had
     their translation pass: their headings, table text and buttons are English
     in every language, on purpose, until each page is done as a whole (the
     ratchets are EXPECTED_ENGLISH_ONLY in tests/i18n-render.test.cjs and
     invariant 9 of tests/i18n.test.cjs). What follows is NOT that pass. It is
     the part of those pages that is only ever spoken: the aria-label on a
     field with no visible label, the name of a chart, the hover title of an
     icon button. A sighted reader on a half-English page can see which half
     is which; a name that is only heard arrives with no such context, so it is
     keyed on every page (audit of 11 Nov 2026, task 19;
     tests/accessible-names-keyed.test.cjs keeps it that way).

     Every key here has `.aria.` in it. That is how invariant 9 tells a page
     whose names are keyed from a page that has been translated — keep to it.

     Savings. `sav.aria.growth.*` and `sav.aria.worth*` are the whole of what a
     screen reader gets from the two charts (both are role="img"), one complete
     sentence per combination of what there is to say. `{page}` in share.* is
     the page's name as the drawer prints it (nav.*). */
  'sav.aria.reviewAssets': 'Review asset valuations on the Assets page',
  'sav.aria.goalAccounts': 'Go to the Accounts page to set a savings goal',
  'sav.aria.addAccounts': 'Go to the Accounts page to add a savings or investment account',
  'sav.aria.row': '{name}, {amount}. Show account actions.',
  'sav.aria.balance': 'Update the balance of {name}, currently {amount}',
  'sav.aria.addStart': 'Add a starting amount and opening date for {name}',
  'sav.aria.barGrowth': '{putIn} put in · {earned} earned',
  'sav.aria.barLoss': '{left} left of {putIn} put in',
  'sav.aria.growth.capital': 'What built this balance of {closing}: {capital} put in. From {from} to {to}.',
  'sav.aria.growth.posted': 'What built this balance of {closing}: {capital} put in, {posted} of recorded growth. From {from} to {to}.',
  'sav.aria.growth.undated': 'What built this balance of {closing}: {capital} put in, and {undated} of growth carrying no date. From {from} to {to}.',
  'sav.aria.growth.both': 'What built this balance of {closing}: {capital} put in, {posted} of recorded growth, and {undated} of growth carrying no date. From {from} to {to}.',
  'sav.aria.worth': 'Net worth {net}: assets {assets} against debts {debts}',
  'sav.aria.worth.owned': 'Net worth {net}: assets {assets} against debts {debts}. Owned: {owned}',
  'sav.aria.worth.owed': 'Net worth {net}: assets {assets} against debts {debts}. Owed: {owed}',
  'sav.aria.worth.both': 'Net worth {net}: assets {assets} against debts {debts}. Owned: {owned}. Owed: {owed}',
  'sav.aria.share.own': '{label}, {amount}, {share}% of what you own. Open {page}.',
  'sav.aria.share.owe': '{label}, {amount}, {share}% of what you owe. Open {page}.',

  /* Services. `hint.*` is the hover title of the "use the date the charges
     imply" button — one sentence per billing cycle, because "every week" and
     "every fortnight" are not one frame with a noun swapped in. `gap.*` is the
     sentence that follows it when the expected date has already passed. */
  'svc.aria.amount': 'Amount for {name}',
  'svc.aria.cycle': 'Billing cycle for {name}',
  'svc.aria.next': 'Next billing date for {name}',
  'svc.aria.active': '{name} is active',
  'svc.aria.remove': 'Remove {name}',
  'svc.aria.setNext': 'Set next billing for {name} to {date}',
  'svc.aria.hint.weekly': 'Last charged {last}, billed every week, so the next charge is due {date}.',
  'svc.aria.hint.fortnightly': 'Last charged {last}, billed every fortnight, so the next charge is due {date}.',
  'svc.aria.hint.monthly': 'Last charged {last}, billed every month, so the next charge is due {date}.',
  'svc.aria.hint.annual': 'Last charged {last}, billed every year, so the next charge is due {date}.',
  'svc.aria.gap.import': '{first} has passed, but {account} is not imported yet that far (last import {through}), so this is the next date after today.',
  'svc.aria.gap.confirmed': '{first} has passed, but {account} is not imported yet that far (balance confirmed {through}), so this is the next date after today.',
  'svc.aria.gap.noCharge': '{first} has passed with no charge in your transactions yet, so this is the next date after today.',

  /* Tax. A status pill is a sentence per status (`step.*`, `doc.*` — the last
     segment is the stored status, with "n/a" spelled "na"). `{label}` in
     codeFor* is the country profile's own word for a figure's code (locale.js
     figureCodeLabel — "Source code" for SARS), which the column header prints
     too. figDescription / figSource keep the lower-case start they always had:
     they name a free-text field by the column it sits in. */
  'tax.aria.year': 'Tax year',
  'tax.aria.createYear': 'Create a tax page for {year}, which already has documents',
  'tax.aria.figDescription': 'description for figure {code}',
  'tax.aria.figSource': 'source for figure {code}',
  'tax.aria.codeFor': '{label} for {description}',
  'tax.aria.codeForThis': '{label} for this figure',
  'tax.aria.amountFor': 'Amount for {code}',
  'tax.aria.amountForThis': 'Amount for this figure',
  'tax.aria.figRemove': 'Remove figure {code}',
  'tax.aria.step.todo': 'Status: To do — click to change',
  'tax.aria.step.busy': 'Status: Busy — click to change',
  'tax.aria.step.done': 'Status: Done — click to change',
  'tax.aria.step.na': 'Status: N/A — click to change',
  'tax.aria.stepDue': 'Due date for {step}',
  'tax.aria.stepNotes': 'Notes for {step}',
  'tax.aria.stepRemove': 'Remove step {step}',
  'tax.aria.doc.needed': 'Status: Needed — click to change',
  'tax.aria.doc.uploaded': 'Status: Uploaded — click to change',
  'tax.aria.doc.na': 'Status: N/A — click to change',
  'tax.aria.openFile': 'Open {name}',
  'tax.aria.addFile': 'Add another file to {name}',
  'tax.aria.uploadFile': 'Upload file for {name}',
  'tax.aria.docNotes': 'Notes for {name}',
  'tax.aria.docRemove': 'Remove document {name}',

  /* Food, and the Add receipt dialog it opens (`rc.*`; {n} counts lines from
     1). `food.aria.trend` is plural on the number of periods charted, and
     {categories} is the list of lines drawn, already joined. */
  'food.aria.range': 'Chart range',
  'food.aria.trend': {
    one: 'Food spend by category over {count} period; {categories}',
    other: 'Food spend by category over {count} periods; {categories}',
  },
  'food.aria.price': '{name}: price at each purchase, {first} to {last}',
  'food.aria.category': 'Category for {name}',
  'food.aria.healthy': '{name} is healthy',
  'rc.aria.text': 'Receipt text',
  'rc.aria.item': 'Line {n} item',
  'rc.aria.price': 'Line {n} price',
  'rc.aria.discount': 'Line {n} discount',
  'rc.aria.category': 'Line {n} category',
  'rc.aria.healthy': 'Line {n} healthy',
  'rc.aria.remove': 'Remove line {n}',

  /* Notes — including the note chip every other page draws beside an account,
     a debt, a person or a service (views/notes.js noteButton), which is why
     these are heard on translated pages too. {subject} is that thing's name.
     And the loan calculators. */
  'notes.aria.delete': 'Delete {title}',
  'notes.aria.count': {
    one: '{count} note about {subject}',
    other: '{count} notes about {subject}',
  },
  'notes.aria.write': 'Write a note about {subject}',
  'loans.aria.tabs': 'Choose a calculator',
  'loans.aria.deposit': 'Deposit amount',
  'loans.aria.depositPct': 'Deposit as a percentage of the price',

  /* --------------------------------- report -------------------------------
     views/report.js (the page) and src/report.js (the generated note's own
     words — headings, table columns, section labels) share this prefix.
     Whole sentences per form, same rule as everywhere else in this file. */
  'report.pageSub': 'One Markdown note · read it in Obsidian, share it, or paste it into an AI chat',
  'report.options.title': 'Report options',
  'report.field.period': 'Period',
  'report.field.detail': 'Detail',
  'report.field.format': 'Format',
  'report.field.folder': 'Folder',
  'report.field.folderDesc': 'Where the note is written — remembered for next time.',
  'report.field.folderManaged': 'This is inside {folder}, a folder this app manages — a report saved here would be read back in as data (for example, a new category) the next time the vault loads. Choose a different folder.',
  /* 2026-10-07 audit. The Report's folder field refuses a ".." segment rather
     than quietly dropping it (which wrote "../outside" to vault-root
     outside/). Shown under the field, Create disabled. */
  'report.field.folderTraversal': 'A ".." in this path points outside the folder it sits in, and this app will not guess where you meant. Type the folder as a path from the top of your vault.',
  /* 2026-10-07 audit. Under the Report's Income & Spend table: the two things
     Net holds that Income and Spend do not, so Income − Spend ≠ Net is
     explained in the document. {amount} is money; printed only when it
     reaches a whole currency unit; joined with a space when both appear. */
  'report.net.refunds': 'Net includes {amount} in refunds, which Spend above does not take off.',
  'report.net.uncounted': 'Net includes {amount} that came in without a recognised category, which Income above leaves out.',
  'report.period.current': 'Current month',
  'report.period.current.desc': 'This budget period only.',
  'report.period.3m': 'Last 3 months',
  'report.period.3m.desc': 'The last 3 months, or fewer if the vault does not go back that far.',
  'report.period.12m': 'Last 12 months',
  'report.period.12m.desc': 'The last 12 months, or fewer if the vault does not go back that far.',
  'report.period.pillsAria': 'Report period',
  'report.detail.summary': 'Summary only',
  'report.detail.summary.desc': 'No individual transactions — but it still shows your category names, totals, debts and net worth.',
  'report.detail.detail': 'Include transaction detail',
  'report.detail.detail.desc': 'Every transaction in the period, listed — more useful to an AI chat, more to share.',
  'report.detail.pillsAria': 'Report detail level',
  'report.format.md': 'Markdown',
  'report.format.md.desc': 'Read it in Obsidian, share it, or open it as a PDF from the desktop app.',
  'report.format.json': 'JSON',
  'report.format.json.desc': 'Raw numbers and a currency code, for a tool that would rather parse than read.',
  'report.format.pillsAria': 'Report file format',
  'report.to': 'to',
  'report.preview': 'Will create: {path}',
  'report.exists': 'Already exists for this selection ({formats}) — creating again overwrites it.',
  'report.create': 'Create report',
  'report.recreate': 'Re-create report (overwrite)',
  'report.copyNow': 'Copy report',
  'report.contains.title': 'This report will include:',
  'report.contains.incomeSpend': 'Income vs spend',
  'report.contains.category': 'Spend by category',
  'report.contains.budget': 'Budget vs actual',
  'report.contains.savings': 'Savings & investment growth (as of today)',
  'report.contains.debt': 'Debt position (as of today)',
  'report.contains.netWorth': 'Net worth (as of today)',
  'report.contains.health': 'Financial health score (as of today), if there is enough history',
  'report.contains.transactions': 'Every transaction in the period, listed',
  'report.created': 'Report created',
  'report.createdPartial': 'Report partly created — one file failed ({error})',
  'report.createFailed': 'Could not create the report ({error})',
  'report.result.title': 'Report ready',
  'report.result.generated': 'Generated {date}',
  'report.result.found': 'Already on disk from an earlier report',
  'report.open': 'Open report',
  'report.openFailed': 'Could not open that report — the file may have moved',
  'report.reveal': 'Open report folder',
  'report.revealNone': 'Nothing to reveal yet — create a report first.',
  'report.revealUnavailable': 'The file explorer is turned off in Obsidian, so this report cannot be revealed there.',
  'report.revealFailed': 'Could not reveal that report ({error})',
  'report.copy': 'Copy for AI',
  'report.copyJson': 'Copy JSON',
  'report.copied': 'Copied to clipboard',
  'report.copyFailed': 'Could not copy the report ({error})',
  'report.shareHint': 'To send it another way, open the note and use Obsidian\'s own share menu.',

  /* The generated NOTE's own words — src/report.js's financialReportMarkdown().
     Rendered in the reader's own language because the note is meant to leave
     the app: an advisor or an AI chat reads only the words on the page, never
     the interface around it. Headings in sentence case, as every page title
     and the budget export's PDF from the same Budget page are (2026-10-20
     audit, D2-20: they were Title Case here alone). */
  'report.title': 'Financial report — {period}',
  'report.generatedLine': 'Generated {date}',
  'report.rule': 'Figures follow the app\'s own rules — an excluded transaction is left out of income and spend totals but still listed below if this report includes transaction detail.',
  'report.disclaimer': 'This report summarises your own numbers. It is not financial advice — confirm anything important with a financial advisor or other qualified professional before acting on it.',
  'report.section.incomeSpend': 'Income & spend',
  'report.col.income': 'Income',
  'report.col.spend': 'Spend',
  'report.col.net': 'Net',
  'report.col.budgetIncome': 'Budgeted income',
  'report.col.budgetSpend': 'Total budgeted',
  'report.section.category': 'Spend by category',
  'report.category.empty': 'No spending recorded in this report.',
  'report.category.uncat': '{amount} of spend in this report is uncategorised and does not appear as a row above.',
  'report.category.netted': '{amount} in refunds is netted off inside its own category and does not appear as a separate row.',
  'report.category.scheduled': {
    one: '{count} transaction dated after today ({amount}) is listed below but not counted in the totals above.',
    other: '{count} transactions dated after today ({amount}) are listed below but not counted in the totals above.',
  },
  'report.health.otherCurrencies': 'This score was measured without {list}.',
  'report.category.fromFunds': {
    one: '{amount} left an account you have set aside ({count} transaction) and is not counted above.',
    other: '{amount} left accounts you have set aside ({count} transactions) and is not counted above.',
  },
  'report.category.orphaned': 'Rows marked * use a category name no category file answers to, so nothing budgets or classifies them: {names}.',
  'report.category.renameCaveat': 'This report spans more than one period. A row marked * might be a category that was renamed partway through — this app cannot always tell a rename from a deleted category after the fact, so check before assuming the totals are two categories rather than one.',
  'report.category.percentNote': 'This table lists every category in full — the Dashboard\'s "Where it went" chart groups everything past the top {count} into "Other", so a percentage here may not exactly match the chart\'s for the same category.',
  'report.col.category': 'Category',
  'report.col.amount': 'Amount',
  'report.col.percent': '%',
  'report.section.budgetActual': 'Budget vs actual',
  'report.budget.empty': 'No budget or spending recorded in this report.',
  'report.col.type': 'Type',
  'report.col.budget': 'Budget',
  'report.col.actual': 'Actual',
  'report.col.remaining': 'Remaining',
  'report.section.savings': 'Savings & investment growth',
  'report.asOf': '_As of today — not scoped to the period above; see the note under this heading in the app._',
  'report.savings.none': 'No savings or investment accounts recorded.',
  'report.savings.unmeasured': 'No savings or investment account has a starting amount or inception date set, so growth cannot be measured yet.',
  'report.savings.growth': 'Total growth',
  'report.savings.rate': 'Rate of growth',
  'report.savings.partial': '{count} of {total} accounts are missing a starting amount or date and are left out of the figures above.',
  'report.savings.negCapital': '{count} of {total} accounts have taken out more than they put in, so they are left out of the rate of growth above.',
  'report.section.debt': 'Debt',
  'report.debt.none': 'No debt recorded.',
  'report.debt.free': {
    one: 'Debt-free — {count} debt tracked, paid off.',
    other: 'Debt-free — {count} debts tracked, all paid off.',
  },
  'report.debt.total': 'Total balance',
  'report.debt.perMonth': 'Committed per month',
  'report.debt.interest': 'Interest this month',
  /* The report leaves the app, so it states in a full sentence the caveat its
     on-screen twin compresses into a chip — a reader holding the exported note
     has no tile to hover. */
  'report.debt.interestNone': 'Interest this month is not shown, because no debt states a rate.',
  'report.debt.interestPartial': { one: 'Interest this month covers {shown} of {total} debts; {missing} states no rate.', other: 'Interest this month covers {shown} of {total} debts; {missing} state no rate.' },
  'report.col.debt': 'Debt',
  'report.col.balance': 'Balance',
  'report.col.rate': 'Rate',
  'report.col.interest': 'Monthly interest',
  'report.section.netWorth': 'Net worth',
  'report.col.netWorth': 'Net worth',
  'report.col.owned': 'Owned',
  'report.col.owed': 'Owed',
  'report.section.health': 'Financial health',
  'report.health.score': 'Score',
  'report.health.months': 'Emergency fund',
  'report.health.savingsRate': 'Saving rate',
  'report.health.interestShare': 'Debt interest share of income',
  'report.health.note': 'A single number combining emergency-fund months, saving rate and debt interest share — a rough gauge from the numbers in this vault, not a professional assessment.',
  'report.section.transactions': 'Transaction detail',
  'report.transactions.count': {
    one: '{count} transaction in this report.',
    other: '{count} transactions in this report.',
  },

  /* ------------------------- assets page hero (redesign) ------------------------- */
  'assets.hero.totalLabel': "Total value",
  'assets.hero.items': { one: "{count} item", other: "{count} items" },
  'assets.hero.largest': "largest",
  'assets.hero.badgeOk': "every value current",
  'assets.hero.badgeWarn': { one: "{count} needs a new valuation", other: "{count} need a new valuation" },
  'assets.hero.heldAbroad': "plus {list} held abroad, not converted",
  'assets.hero.largestAbroad': "largest abroad {list}, not converted",

  /* The Assets table's control names — one per editable cell, and the row's Remove. */
  'assets.aria.kind': 'Kind of {name}',
  'assets.aria.value': 'Value of {name}',
  'assets.aria.valued': 'Date {name} was valued',
  'assets.aria.notes': 'Notes for {name}',
  'assets.aria.remove': 'Remove {name}',

  /* ------------------------- plan view (mobile redesign) ------------------------- */
  /* THE PLAN PAGE'S WORDS, since the redesign of 15 Nov 2026: the page reads
     as "money in" against "allocated". One word per quantity, on screen and
     spoken alike (the 2026-10-20 audit's rule, D2-14, with new words):

       pot        what the sources add up to            "money in"
       allocated  what the buckets hold                 "allocated"
       free       pot less allocated                    "not allocated"
       placeable  what can still go into a bucket       "left to allocate"
       spent      what has gone                         "spent"
       left       pot less spent                        "left to spend"

     "Spoken for" (allocated and not yet gone) is no longer a figure the page
     prints, so the word is gone with it. */
  'plan.hero.leftToPlace': "Left to allocate",
  'plan.hero.overPlaced': "Allocated more than the money in",
  'plan.hero.overSpent': "Spent more than the money in",
  'plan.hero.overClaimed': "More is allocated than is left",
  'plan.hero.allAllocated': "All of it is allocated",
  'plan.hero.empty': "No money in yet",
  'plan.hero.allIn': "All of the money in has been received.",
  'plan.hero.noneIn': "None of the money in has arrived yet.",
  'plan.hero.partial': "{received} of the money in is in the account today. {expected} is still expected.",
  'plan.hero.noSources': "Add the money that funds this plan, then allocate it to spending buckets.",
  /* The three figures beside the hero, each with one quiet line under it. */
  'plan.stat.moneyIn': "Money in",
  'plan.stat.allocated': "Allocated",
  'plan.stat.spent': "Spent",
  'plan.stat.sources': { one: '{count} source', other: '{count} sources' },
  'plan.stat.allocatedNote': {
    one: '{count} spending bucket, {pct}% of money in',
    other: '{count} spending buckets, {pct}% of money in',
  },
  'plan.stat.leftToSpend': "{amount} left to spend",
  'plan.stat.overMoneyIn': "{amount} more than the money in",
  'plan.stat.overBucket': "{amount} over its bucket",
  /* Under the bar's last slice, and one slice of the bar as a screen reader
     hears it (each slice is a button that opens its bucket). */
  'plan.split.notAllocated': "Not allocated",
  'plan.slice.aria': "{name}: {amount} allocated, {spent} spent. Open this spending bucket.",
  'plan.slice.ariaOver': "{name}: {amount} allocated, {spent} spent, {over} over. Open this spending bucket.",
  'plan.slice.orphan': "{amount} spent from no spending bucket",
  'plan.source.editAria': "Edit source {name}",
  /* A source's status is a button now: one press moves it between the two. */
  'plan.source.inAccount': "In the account",
  'plan.source.expected': "Expected",
  'plan.source.pillInAria': "{name} is in the account. Press to mark it as still expected.",
  'plan.source.pillExpectedAria': "{name} is still expected. Press to mark it as received.",
  'plan.source.keyIn': "{amount} in the account",
  'plan.source.keyExpected': "{amount} still expected",
  'plan.source.noDate': "No date",
  'plan.source.fieldName': "What is it?",
  'plan.source.fieldKind': "Kind",
  'plan.source.fieldKindDesc': "A label for grouping only — it changes nothing about the arithmetic.",
  'plan.source.fieldAmount': "Amount",
  'plan.source.fieldDate': "When does it land?",
  'plan.source.fieldDateDesc': "A date in the future counts toward the plan, but not toward what you can spend today.",
  'plan.source.fieldStatus': "Status",
  'plan.source.statusReceived': "received",
  'plan.source.statusExpected': "expected",
  'plan.source.fieldNotes': "Notes",
  'plan.source.fieldRemove': "Remove this source",
  'plan.source.fieldRemoveYes': "Remove it",
  'plan.env.expandAria': "Expand {name}",
  /* The line over the spending buckets (2026-10-20 audit, D1-05: built by
     hand, it wrapped mid-figure on a phone — through t() the figures are
     glued). {placed} is what the buckets hold: "allocated", the page's word
     for it since 15 Nov 2026. */
  'plan.env.sub': {
    one: '{placed} allocated to {count} spending bucket',
    other: '{placed} allocated across {count} spending buckets',
  },
  'plan.env.leftInBucket': "{amount} left",
  'plan.env.allSpent': "all of it spent",
  'plan.env.nothingSpent': "nothing spent yet",
  'plan.env.collapseAria': "Collapse {name}",
  'plan.env.deleteAria': "Remove spending bucket {name}",
  'plan.actions.deleteAria': "Delete plan",
  'plan.err.nameRequired': 'It needs a name',

  /* The Plan page's remaining spoken-only strings (audit of 11 Nov 2026, task
     19). `plan.split.aria.*` is the split bar's name, read as two or three
     whole sentences joined by a space: the first is free OR overPlaced, the
     second left OR overSpent, and pastBucket follows when a bucket was
     overspent. `plan.env.overBy` is also printed, as an overspent bucket's
     remainder. An item's tick is a sentence per state, and cycleTip is its
     hover title — the order a tap moves it through. */
  'plan.pickerAria': 'Choose a plan',
  'plan.split.aria.free': 'Money in {pot}. {allocated} allocated, of which {spent} is spent. {free} is not allocated.',
  'plan.split.aria.overPlaced': 'Money in {pot}. {allocated} allocated, of which {spent} is spent. {over} more is allocated than the money in.',
  'plan.split.aria.left': '{left} left to spend, {placeable} of it left to allocate.',
  'plan.split.aria.overSpent': '{over} more spent than the money in.',
  'plan.split.aria.pastBucket': '{amount} was spent past what its bucket held.',
  'plan.env.overBy': '{amount} over',
  'plan.env.sliderAria': 'Amount allocated to {name}',
  /* The open bucket's own controls: a step either side of the amount, the
     moves it offers when one is true, and its type-and-Enter item line. */
  'plan.env.stepUpAria': 'Add {step} to {name}',
  'plan.env.stepDownAria': 'Take {step} from {name}',
  'plan.env.addRest': 'Add the {amount} left to allocate',
  'plan.env.raiseTo': 'Raise the bucket to {amount}',
  'plan.env.matchItems': 'Match the items ({amount})',
  'plan.env.newBucket': 'New bucket',
  'plan.item.addPlaceholder': 'Add an item, e.g. Car seat',
  'plan.item.addAria': 'New item in {name}',
  'plan.item.addAmountAria': 'What you expect it to cost',
  'plan.item.add': 'Add',
  /* Under the bar: what to do about money no bucket holds, or about an
     overrun. Whole sentences, each figure glued by t(). */
  'plan.free.place': 'Allocate it to a new bucket',
  'plan.free.addTo': 'Add it to an existing bucket',
  'plan.free.addToLead': 'Allocate {amount} to',
  'plan.free.addToAria': 'Add {amount} to {name}',
  'plan.free.cancel': 'Cancel',
  'plan.free.addSource': 'Add a source',
  'plan.free.open': 'Open {name}',
  'plan.free.overspent': '{amount} was spent past what its bucket held.',
  'plan.free.overPlaced': '{amount} more is allocated than the money in.',
  'plan.free.overPlacedBody': 'Take some back out of a spending bucket, or add the source that covers it.',
  'plan.free.leaves': 'That leaves {left} in this plan, of which {placeable} can still be allocated.',
  'plan.free.leavesContrast': 'That leaves {left} in this plan, of which {placeable} can still be allocated, not the {free} the buckets alone suggest.',
  'plan.free.leavesNone': 'That leaves {left} in this plan, none of it still in a bucket.',
  'plan.free.leavesNoneContrast': 'That leaves {left} in this plan, none of it still in a bucket, not the {free} the buckets alone suggest.',
  'plan.free.overspentFix': 'Raise the bucket that ran over, or record where the extra came from.',
  'plan.env.typeAria': 'Set the amount for {name} by typing it',
  'plan.env.renameAria': 'Rename spending bucket {name}',
  'plan.item.aria.planned': '{name}: planned — click to advance',
  'plan.item.aria.part': '{name}: part — click to advance',
  'plan.item.aria.done': '{name}: done — click to advance',
  'plan.item.cycleTip': 'planned → part-bought → done',

  'io.stale.message': "{file} was changed outside this page after it loaded, so nothing was written",
  'io.stale.notice': "Budget: {file} was changed outside this page (another device, or the markdown view) after it loaded, so your save was not written. The page has reloaded what is on disk now — please make the edit again.",
  'io.bookChanged.message': "Another book was opened on this device after this page was read, so {file} was not written — it would have gone into the wrong book. Make the change again in the book now on screen",
  'io.reloaded.message': "Budget: the budget was read again while this was waiting for your answer (another book was opened, or its files changed), so nothing was changed. Look at the page again and repeat it if it is still what you want.",
  'io.reloadedWrite.message': "The budget was read again after this began (its files changed, or another book was opened), so {file} was not written",
  'tx.bulk.logKept': "{path} already lists these rows, although the ones still in their files were not deleted.",
  'tx.savedNotLearned': "The categories you set were not learned as rules, because the budget was read again while saving.",
  'load.unreadable.head': "Some files could not be read: {list}.",
  'load.unreadable.item': "{file} ({why})",
  'load.unreadable.why.missing': "missing",
  'load.unreadable.why.frontmatter': "its opening --- block is broken",
  'load.unreadable.why.table': "no table it can read",
  'load.unreadable.why.name': "not named like a month, so its rows are left out — perhaps a sync conflict copy",
  'load.unreadable.why.other': "could not be read",
  'load.unreadable.tail': "What they hold is treated as empty or as default settings, so every figure below assumes that.",
  'load.misfiled.head': {
    one: '{count} transaction is filed under another month than its date: {list}.',
    other: '{count} transactions are filed under another month than their date: {list}.',
  },
  'load.misfiled.item': '{file} ({count})',
  'load.misfiled.tail': {
    one: 'No period lists or counts it, while the account balance still does.',
    other: 'No period lists or counts them, while the account balance still does.',
  },

  'bud.amount.unreadableChip': 'Could not read',
  'bud.amount.unreadable': 'Could not read "{raw}" — it counts as 0 until you type the amount again',
  'dash.hero.unreadable': {
    one: '{count} amount could not be read and counts as 0',
    other: '{count} amounts could not be read and count as 0',
  },
  'dash.hero.misfiled': {
    one: '{count} transaction dated in this period is filed under another month and is not counted ({files})',
    other: '{count} transactions dated in this period are filed under another month and are not counted ({files})',
  },
  'dash.split.otherSlice': 'Other ({count})',
  'bud.err.toggle': 'Could not update the note for {category} ({error})',

  'score.flow.chip.leftsFour': 'Money left — four kinds',
  'score.flow.chip.incomeToCome': 'Income still to come',
  'score.flow.chip.incomeAbovePlan': 'Income above the plan',
  'score.flow.sub.savingMoved': 'Nothing went out under a savings or investment category · {amount} moved into your funds from your own accounts',
  'acct.hero.otherAsImplied': ' That counts the transactions since the balance was last typed; as typed, {list}.',
  'acct.new.namePlaceholder': 'e.g. Easy Equities TFSA',
  'acct.new.institutionPlaceholder': 'e.g. Easy Equities',

  'bx.doc.flagTransfer': 'transfer',
  'bx.doc.flagOutside': 'non-budget account',
  'bx.doc.flagForeign': 'other currency',
  'bx.doc.flagFund': 'paid from a fund',
  'bx.doc.flagScheduled': 'scheduled',
  'bx.doc.inProgress': '(in progress)',
  'bx.problem.managedFolder': 'This is inside {folder}, a folder this app manages and reads data back from — exports are kept out of it. Pick another folder.',
  'report.budget.leftOut': {
    one: '{count} of {total} periods has no budget and is not compared: {names}. The budget figures (budget used, budget against actual, saved so far) cover only the other periods; income and spend above cover all {total}.',
    other: '{count} of {total} periods have no budget and are not compared: {names}. The budget figures (budget used, budget against actual, saved so far) cover only the other periods; income and spend above cover all {total}.',
  },
  /* 2026-10-20 audit, M1-04 — the income side of the like-for-like rule:
     which of the compared periods plan no income at all. */
  'report.budget.incomeLeftOut': {
    one: '{count} of the {total} periods compared has no income in its budget: {names}. Budgeted income, and each income row in budget against actual, cover only the periods whose budget plans that income; income above covers every period.',
    other: '{count} of the {total} periods compared have no income in their budget: {names}. Budgeted income, and each income row in budget against actual, cover only the periods whose budget plans that income; income above covers every period.',
  },
  /* 2026-10-20 audit, M1-08 — the score has five parts, and the old note
     (report.health.note) named three. {parts} is the Score page's own names
     for them (dash.health.why.name.*), joined with " · ". */
  'report.health.noteParts': 'A single number built from the parts the Score page shows ({parts}) — a rough gauge from the numbers in this vault, not a professional assessment.',

  'tx.ruleFix.title': 'Update the matching rule too?',
  'tx.ruleFix.msg': 'Rows matching "{pattern}" are filed as {old} by a rule. {reach} Update it to {cat} only if they all belong there. If this one is an exception, choose Just this row.',
  'tx.ruleFix.reach': {
    one: 'It decides 1 of your transactions, and every future import like it.',
    other: 'It decides {count} of your transactions, and every future import of them.',
  },
  'tx.ruleFix.reachNone': 'It decides none of the transactions already in your vault, only future imports.',
  'tx.ruleFix.keep': 'Just this row',
  'tx.ruleFix.confirm': 'Update the rule',
  'tx.ruleFix.done': 'Rule "{pattern}" now points to {cat} (it was {old}).',
  'tx.bulkCat.button': 'Set category',
  'tx.bulkCat.title': 'Set category for these rows',
  'tx.bulkCat.msg': {
    one: '1 row will be set to {cat}.',
    other: '{count} rows will be set to {cat}.',
  },
  'tx.bulkCat.splitsSkipped': {
    one: '1 matching row belongs to a split and keeps its category — change it on its own row.',
    other: '{count} matching rows belong to splits and keep their categories — change them on their own rows.',
  },
  'tx.bulkCat.confirm': {
    one: 'Set category (1)',
    other: 'Set category ({count})',
  },
  'tx.bulkCat.done': {
    one: '1 row recategorised — remember to Save.',
    other: '{count} rows recategorised — remember to Save.',
  },
  'tx.split.uncategorised': {
    one: '1 of the new parts still needs a category.',
    other: '{count} of the new parts still need a category.',
  },
  'tx.add.done': 'Added {amount} · {account} · {month}',
  'tx.add.beforeBalance': " It is dated on or before {account}'s balance date ({date}), so it counts as already inside that balance — set an earlier balance date on Accounts if it isn't.",
  'tx.filter.account': 'account: {name}',
  'tx.filter.category': 'category: {name}',
  'tx.filter.search': 'search: "{text}"',
  'tx.filter.dashboard': 'the rows the Dashboard counts: inside the budget, home currency, not paid from a savings fund',
  'tx.filter.today': 'dated up to today only',
  'tx.bulk.failedNone': 'Stopped before any file was changed ({error}) — nothing was deleted',
  'tx.bulk.doneOneFile': 'Deleted {count} rows from 1 file · a copy is in {path}',
  'tx.export.folderManaged': 'This is inside {folder}, a folder this app manages — files exported here would be read back in as data (for example, as new categories) the next time the vault loads. Choose a different folder.',
  'tx.amount.unreadable': 'Could not read',
  'tx.amount.unreadableWhy': 'This cell holds "{raw}", which is not an amount the app can read, so the row counts as 0 until it is fixed in {file}.',

  'imp.dateReading.assumedDayFirst': 'Dates in this file could be read either way round, so they were read as day/month, the way your household writes them. If the months look wrong below, check the dates in the file.',
  'imp.dateReading.assumedMonthFirst': 'Dates in this file could be read either way round, so they were read as month/day, the way your household writes them. If the months look wrong below, check the dates in the file.',

  'ctl.toast.loaded': {
    one: 'Loaded 1 transaction',
    other: 'Loaded {count} transactions',
  },
  'ctl.toast.reloadedChanged': 'Reloaded — files changed in the vault',
  'ctl.toast.reloadedDisk': 'Reloaded from disk',
  'ctl.toast.reloadFailed': 'Could not reload from disk ({error})',
  'ctl.toast.repointed': {
    one: 'Re-pointed 1 note from "{from}" to "{to}"',
    other: 'Re-pointed {count} notes from "{from}" to "{to}"',
  },
  'ctl.toast.repointFailed': 'Could not re-point notes for the "{from}" → "{to}" rename ({error})',
  'ctl.notice.unsavedReloadSkipped': 'Budget: unsaved changes — reload skipped. Save (or "Reload from disk" to discard), then retry.',
  'ctl.reload.confirmTitle': 'Unsaved changes',
  'ctl.reload.confirmMessage': 'Reloading from disk will discard your unsaved changes. Continue?',
  'ctl.reload.confirmDiscard': 'Discard & reload',
  'ctl.toast.fileFailed': 'Could not process "{name}" ({error})',
  'ctl.toast.thatFile': 'that file',
  'settings.exchangeRates.source': 'Exchange-rate source',
  'settings.exchangeRates.sourceDesc': 'When switched on, rates come from open.er-api.com, a free service run by ExchangeRate-API (exchangerate-api.com). The only thing sent is the three-letter currency code in the address of the request; like any request over the internet, it also shows them your IP address.',
  /* Discovery Miles import (src/miles.js): the value-of-a-Mile setting and the review
     screen's lines about it. English is the source. */
  'settings.milesRate.name': 'Discovery Miles value',
  'settings.milesRate.desc': 'What one Discovery Mile is worth, in your currency, when you import a Miles export. Every Mile is valued at this one rate — 0.10 means 10 Miles are worth 1 — so the account balance always equals your Miles balance times the rate. A redemption prints its own value; that is kept in the row’s note, not used. Above 0, at most 1.',
  'settings.milesRate.invalid': 'Budget: “{value}” is not a valid Miles value — enter what one Mile is worth, above 0 and at most {max}. 0.10 means 10 Miles are worth 1.',
  'settings.milesRate.validate': 'Pick a value above 0 and at most {max}.',
  'imp.miles.banner': 'Read as a Discovery Miles export. Each Mile is recorded at {rate} (set in Settings), so {miles} Miles come to {value}. The Miles count, any printed rand value and the bank’s own detail are kept in each row’s note.',
  'imp.miles.budgetWarn': '{account} counts toward your budget, and Miles are a rewards balance rather than money in the bank — here they would be counted as income. Choose or create a non-budget account instead.',
  'imp.miles.newAccountName': 'Discovery Miles',
  'topbar.book': 'Switch book',
  'topbar.bookTitle': 'Switch to another book',
  'books.homeFallback': 'Home book',
  'books.switch.unknown': 'Budget: that book is not in your list, so nothing was changed.',
  'books.switch.dirty': 'Budget: you have unsaved changes. Save them (or choose "Reload from disk" to discard them), then switch books.',
  'books.switch.locked': 'Budget: the privacy screen is still on. Open the budget first, then switch books.',
  'settings.books.name': 'Books',
  'settings.books.desc': 'A book is one budget folder — its own Settings.md, categories, accounts and transactions. Keep several (one per client, or a personal and a business book) and switch between them from the top bar. Which book is open is remembered on each device, and nothing is ever added up across books.',
  'settings.books.home': 'home book',
  'settings.books.open': 'open on this device',
  'settings.books.relabel': 'Change label',
  'settings.books.remove': 'Remove',
  'settings.books.add.name': 'Add a book',
  'settings.books.add.desc': 'Choose a folder for the new book. A new or empty folder is set up by the setup wizard; a folder that already holds a budget is added exactly as it is.',
  'settings.books.add.button': 'Add book',
  'books.add.title': 'Add a book',
  'books.add.lead': 'Each book lives in its own folder, and no two books may share one: a folder inside another book, or one that contains another book, is refused.',
  'books.add.folder': 'Folder',
  'books.add.folderDesc': 'Vault path of the book’s folder. It may already hold a budget, or not exist yet.',
  'books.add.folderPlaceholder': 'Clients/Acme',
  'books.add.label': 'Label',
  'books.add.labelDesc': 'What the book is called in the top bar. Leave it blank to use the folder’s name.',
  'books.add.labelPlaceholder': 'Acme Ltd',
  'books.add.continue': 'Continue',
  'books.relabel.title': 'Change label',
  'books.relabel.desc': 'What the book in "{folder}" is called in the top bar. The folder itself is not renamed. Leave it blank to use the folder’s name.',
  'books.relabel.save': 'Save',
  'books.problem.empty': 'Type the folder this book should live in.',
  'books.problem.root': 'A book cannot be the whole vault — choose a folder inside it.',
  'books.problem.traversal': 'Folder names made only of dots ("..") are not allowed — type the path from the top of the vault.',
  'books.problem.hidden': 'Obsidian hides folders whose names start with a dot, such as "{folder}", so the app could never read a book kept there. Choose another folder.',
  'books.problem.duplicate': '"{folder}" is already one of your books.',
  'books.problem.nested': 'That folder is inside the book in "{folder}". Two books cannot share files — choose a folder outside it.',
  'books.problem.contains': 'That folder contains the book in "{folder}". Two books cannot share files — choose a folder that does not hold another book.',
  'books.added': 'Budget: added "{label}" to your books.',
  'books.removed': 'Budget: forgot "{label}". Its folder "{folder}" and every file in it are untouched — add it again any time.',
  'books.remove.dirty': 'Budget: that book is open and has unsaved changes. Save them (or choose "Reload from disk" to discard them), then remove it.',
  'books.remove.home': 'Budget: the home book cannot be removed. Change it with the Budget folder setting instead.',
  'wiz.book.title': 'Add a book',
  'wiz.book.connectTitle': 'Add this book',
  'wiz.book.addBtn': 'Add book',
  'wiz.book.connected': '"{folder}" already holds a budget. It is added to your books exactly as it is — nothing in the folder is written or changed. To change its settings, open it and use Settings.',

  /* Subcategories (ADR-0010, issue #184): the Budget page's dialog, the Transactions dropdown,
     filter and Add dialog. */
  'bud.aria.subcats': 'Subcategories of {category}',
  'bud.title.subcats': 'Name the parts of this category',
  'bud.subcat.title': 'Subcategories of {category}',
  'bud.subcat.help': 'The names a transaction can carry under this category. Removing a name only stops it being offered; it never changes a transaction.',
  'bud.subcat.addLabel': 'New subcategory',
  'bud.subcat.placeholder': 'e.g. Fuel',
  'bud.subcat.add': 'Add',
  'bud.subcat.done': 'Done',
  'bud.subcat.empty': 'No subcategories yet.',
  'bud.subcat.removeBtn': 'Remove',
  'bud.subcat.remove': 'Remove {name}',
  'bud.subcat.unlisted': 'Also used on transactions but not on the list: {names}.',
  'bud.pace.line': '{spent} so far · average {avg} ({span})',
  'bud.pace.level': 'In line with average',
  'bud.pace.over': '{amount} over average',
  'bud.pace.ahead': 'Ahead of pace · usual by today {amount}',
  'bud.pace.left': '{amount} left before average',
  'bud.pace.under': '{amount} under average',
  'bud.pace.aria': '{spent} spent so far; average {avg}',
  'bud.pace.paceTip': 'Usual by today: {amount}',
  'bud.trend.title': 'Spending this period',
  'bud.trend.sub': { one: 'Spent so far vs your usual · the period before ({span})', other: 'Spent so far vs your usual · average of the {count} periods before ({span})' },
  'bud.trend.none': 'No earlier periods to compare with yet',
  'bud.trend.legendAbove': 'Above usual',
  'bud.trend.legendLast': 'Last period ({period})',
  'bud.trend.legendUsual': 'Usual',
  'bud.trend.range': 'Compare with',
  'bud.trend.aria': 'Spending so far this period against your usual, day by day',
  'bud.trend.tipDay': '{date} · day {day} of {total}',
  'bud.trend.tipSpent': 'Spent so far',
  'bud.trend.tipUsual': 'Usual by this day',
  'bud.trend.tipToCome': 'Still to come',
  'bud.trend.tipOnUsual': 'Right on your usual',
  'bud.trend.above': '{amount} above usual',
  'bud.trend.below': '{amount} below usual',
  'bud.trend.note': '{spent} spent by {date} · usually {usual} by this day ({gap}) · a period usually ends near {end}.',
  'bud.trend.running': 'Still in progress — the line stops at today and keeps moving until {date}.',
  'subcat.err.empty': 'Type a name.',
  'subcat.err.comma': 'A name cannot contain a comma.',
  'subcat.err.duplicate': 'That name is already on the list.',
  'subcat.err.noFile': '{category} has no note to keep its subcategories in.',
  'subcat.err.save': 'Could not save the subcategories of {category}: {error}',
  'subcat.added': 'Added "{name}" to {category}.',
  'subcat.aria.currentNone': '{label} — currently none',
  'tx.subcategory.new': '＋ New subcategory…',
  'tx.subcategory.newTitle': 'New subcategory under {category}',
  'tx.add.newAccount': '＋ Add new account…',
  'tx.add.newCategory': '＋ Add new category…',
  'tx.add.createFailed': 'Could not create it ({error}) — what you typed is kept.',
  'tx.field.subcategory': 'Subcategory',
  'tx.allSubcategories': 'All subcategories',
  'tx.noSubcategory': 'No subcategory',
  'tx.aria.subcategory': 'Subcategory for {date} {desc}',
  'tx.filter.subcategory': 'subcategory: {name}',

  /* ---- the phone Transactions ledger (day headers, row sheet, filter sheet) ---- */
  'tx.ledger.add': 'Add',
  'tx.ledger.filters': 'Filters',
  'tx.ledger.filtersOn': 'Filters (on)',
  'tx.ledger.done': 'Done',
  'tx.ledger.exclTag': 'Excl.',
  'tx.ledger.splitTag': 'Split',
  'tx.ledger.hasNote': 'Has a note',
  'tx.ledger.net': 'Net {amount}',
  'tx.ledger.unread': { one: '{count} unreadable', other: '{count} unreadable' },
  'tx.ledger.dayHead': '{weekday}, {date}',
  'tx.ledger.wd0': 'Sun',
  'tx.ledger.wd1': 'Mon',
  'tx.ledger.wd2': 'Tue',
  'tx.ledger.wd3': 'Wed',
  'tx.ledger.wd4': 'Thu',
  'tx.ledger.wd5': 'Fri',
  'tx.ledger.wd6': 'Sat',
  'tx.ledger.split': 'Split',
  'tx.ledger.copy': 'Copy',
  'tx.ledger.delete': 'Delete',
  'tx.ledger.unsaved': 'Unsaved change',
  'dock.saveCount': { one: '{label}: {count} unsaved change', other: '{label}: {count} unsaved changes' },

  /* ---- toasts and notices that were fixed English (2026-12 review, finding 2) ----
     Keys: cat.err/cat.toast (Categories page), plan.err/plan.toast, assets.err, debt.err,
     tbl.toast (the shared table-save toasts), plugin.notice, settings.err.*, view.notice.
     English is the source of truth for these. */
  'cat.err.exists': 'Category already exists',
  'cat.err.invalidType': 'Invalid type',
  'cat.err.badFilename': 'That name has no usable characters for a filename',
  'cat.err.fileExists': '{path} already exists',
  'cat.toast.created': 'Created {path}',
  'cat.err.deleteMoved': 'The file for "{name}" was moved or replaced while this dialog was open, so nothing was deleted.',
  'cat.err.deleteFailed': 'Could not delete that category: {error}',
  'cat.toast.deleted': 'Deleted category "{name}"',
  'cat.err.rulesUnreadable': 'Data/Categorisation Rules.csv has lines this app could not read as rules (it expects one rule per line: pattern, then category, separated by commas), so nothing was changed. Open it in a text editor and fix it, then reload.',
  'cat.err.noData': 'No budget data loaded yet.',
  'cat.err.backupFailed': 'Could not write the backup — nothing was deleted. {error}',
  'cat.toast.rulesRemoved': { one: 'Removed {count} categorisation rule — {left} left. Previous set saved to {file}', other: 'Removed {count} categorisation rules — {left} left. Previous set saved to {file}' },
  'plan.err.notNumber': 'Not a number',
  'plan.err.bucketExists': 'That spending bucket already exists',
  'plan.err.saveFirst': 'Save this plan first',
  'plan.err.badFilename': 'That name has nothing a filename can keep',
  'plan.err.fileExists': 'A file with that name already exists in Plans/',
  'plan.err.deleteFailed': 'Could not delete that plan: {error}',
  'plan.toast.deleted': 'Deleted plan “{name}”',
  'assets.err.valueNumber': 'Value must be a number',
  'debt.err.numbers': 'Balance, rate and payment must be numbers',
  'debt.err.originalNumber': 'Original amount must be a number',
  'debt.err.balanceNumber': 'Balance must be a number',
  'debt.err.rateNumber': 'Rate must be a number',
  'debt.err.paymentNumber': 'Payment must be a number',
  'debt.err.extraNumber': 'Extra must be a number',
  'tbl.toast.saveFailed': 'Could not save {label} ({error})',
  'tbl.toast.saved': 'Saved {label}',
  'plugin.notice.openFirst': 'Budget: open the budget first, then run this again.',
  'settings.err.monthStart': 'Budget: "{value}" is not a valid month start day — enter a number from 1 to 28.',
  'settings.err.overspendLag': 'Budget: "{value}" is not a valid overspend lag — enter a number from 1 to {max}.',
  'settings.err.emergencyTarget': 'Budget: "{value}" is not a valid emergency fund target — enter a number of months from 1 to {max}.',
  'settings.err.anchorNeeded': 'Budget: set "{name}" below so periods know where to start — until then they stay monthly.',
  'view.notice.unsaved': 'Budget: the view closed with unsaved changes — they were not written to disk.',
  'plugin.notice.settingSaveFailed': 'Budget: could not save that setting ({error})',

  /* ---- Owed Money page (2026-12 whole-page pass) ---- */
  'owed.sub': 'Money owed to the household · saved to',
  'owed.people': 'People',
  'owed.people.sub': 'Toggle a status or edit an amount, then save',
  'owed.new': 'New entry',
  'owed.kpi.outstanding': 'Outstanding',
  'owed.kpi.recovered': 'Recovered',
  'owed.kpi.entries': 'Entries',
  'owed.kpi.plusOwed': 'plus {list} owed in other currencies',
  'owed.kpi.plusRecovered': 'plus {list} recovered in other currencies',
  'owed.col.person': 'Person',
  'owed.col.lent': 'Lent',
  'owed.col.due': 'Due date',
  'owed.col.status': 'Status',
  'owed.status.paid': 'Paid',
  'owed.status.left': '{amount} left',
  'owed.repaid.sum': '{lent} lent · {back} back · {left} outstanding',
  'owed.age': { one: 'out {count} day', other: 'out {count} days' },
  'owed.belowZero': 'counts as 0 in the totals',
  'owed.empty': 'No entries yet.',
  'owed.err.amountNumber': 'Amount must be a number',
  'owed.repay.title': 'Repayment from {person}',
  'owed.repay.amount': 'Amount that came back',
  'owed.repay.desc': '{lent} lent · {back} back so far.',
  'owed.toast.repaid': '{amount} back from {person}',
  'owed.add.title': 'New owed entry',
  'owed.add.person': 'Who owes you?',
  'owed.add.personDesc': 'Money owed to the household. If it is money you owe someone, add it on the Debt page instead, where it is counted against you.',
  'owed.add.currency': 'Currency',
  'owed.add.currencyDesc': 'Leave blank if it is in your own currency. Set it if this one is not — the figure is then shown in its own currency and stated separately rather than added into your totals.',

  /* ---- Services page (2026-12 whole-page pass) ---- */
  'svc.sub': 'Recurring services & subscriptions · saved to',
  'svc.subs': 'Subscriptions',
  'svc.subs.sub': 'Grouped by budget category',
  'svc.new': 'New service',
  'svc.kpi.perMonth': 'Per month',
  'svc.kpi.perYear': 'Per year',
  'svc.kpi.active': 'Active',
  'svc.kpi.total': 'Total services',
  'svc.perMonth': '{amount} a month',
  'svc.flag.notSeen': 'not seen',
  'svc.why.notSeen': 'No charge in your transactions matches "{name}". Either it is paid from an account you have not imported, or the name here does not match what your bank prints.',
  'svc.flag.lastCharged': 'last charged {months}mo ago',
  'svc.why.lastCharged': 'Last charged {date}. Still marked active — has it been cancelled?',
  'svc.flag.billedIn': 'billed in {symbols}',
  'svc.why.billedIn': 'This service is billed in {symbols}, and the amount on this page is in {symbol}. Comparing them would need an exchange rate for the day of each charge, which this vault does not store — so no price check is offered rather than a wrong one.',
  'svc.flag.varies': 'varies',
  'svc.why.varies': 'The recent charges for this merchant differ too much from each other to call any of them the price — top-ups, or several products billed under one name.',
  'svc.flag.really': 'really {amount}',
  'svc.why.settled': 'Your last two charges were {actual}, not {stated} — the price looks to have changed.',
  'svc.why.priceDiffers': 'Your bank is charging {actual}, not {stated}. Based on the last few charges, so a price rise shows up here rather than an old average.',
  'svc.hint.due': 'due {date}',
  'svc.col.service': 'Service',
  'svc.col.provider': 'Provider',
  'svc.col.cycle': 'Cycle',
  'svc.col.next': 'Next billing',
  'svc.col.active': 'Active',
  'svc.cycle.weekly': 'weekly',
  'svc.cycle.fortnightly': 'fortnightly',
  'svc.cycle.monthly': 'monthly',
  'svc.cycle.annual': 'annual',
  'svc.empty': 'No services yet.',
  'svc.add.name': 'Service name',
  'svc.add.amount': 'Amount per billing cycle',
  'svc.add.cycle': 'Billing cycle',
  'svc.add.next': 'Next billing (optional)',
  'svc.add.category': 'Budget category',
  'svc.add.currencyDesc': 'Leave blank if it is in your own currency. Set it if this one is not — the figure is then shown in its own currency and stated separately rather than added in.',

  /* ---- Food page and Add-receipt dialog (2026-12 whole-page pass) ---- */
  'food.sub': 'What your grocery receipts say you bought · one markdown file per slip, in',
  'food.trend.h': 'Over time',
  'food.trend.sub': 'What was paid per period, by category',
  'food.trend.subCovered': 'What was paid per period, by category · {covered} of {total} periods have receipts',
  'food.cats.h': 'By category',
  'food.cats.sub': 'What was paid, after XTRASAVE · tap one to list its items',
  'food.add': 'Add receipt',
  'food.items.h': 'Items',
  'food.items.sub': 'Change a category once and every receipt with that product follows',
  'food.filter.label': 'Show category',
  'food.search.label': 'Search items',
  'food.search.ph': 'Search items…',
  'food.col.item': 'Item',
  'food.col.healthy': 'Healthy',
  'food.col.bought': 'Bought',
  'food.col.spent': 'Spent',
  'food.col.lastMonth': 'Last month',
  'food.col.lastPrice': 'Last price',
  'food.col.shop': 'Shop',
  'food.col.total': 'Total',
  'food.col.bank': 'Bank line',
  'food.receipts.h': 'Receipts',
  'food.receipts.sub': 'Each slip is matched to its bank line by amount and date',
  'food.kpi.spent': 'Spent on receipts',
  'food.kpi.receipts': { one: '{count} receipt this period', other: '{count} receipts this period' },
  'food.kpi.discounts': 'Discounts',
  'food.kpi.discountsSub': 'XTRASAVE, specials and till rounding',
  'food.kpi.healthy': 'Healthy',
  'food.kpi.healthySub': '{amount} on (V) HealthyFood lines',
  'food.kpi.noReceipts': 'no receipts this period',
  'food.kpi.categorised': 'Categorised',
  'food.kpi.uncatSub': '{amount} uncategorised (in {other})',
  'food.kpi.covered': 'With a receipt',
  'food.kpi.coveredSub': '{covered} of {spend} grocery spend',
  'food.kpi.noFoodSpend': 'no Food spend on the bank this period',
  'food.why.chip': 'why not 100%?',
  'food.why.body': 'The categories below describe only the shops you saved a slip for. Food spend on the bank with no matching receipt — a takeaway, a shop you did not keep the slip for, a statement not imported yet — cannot be broken down here. This figure reads the bank lines as they are filed; the Budget page applies its own rules (foreign-currency and set-aside accounts), so the two need not agree to the cent.',
  'food.empty.period': 'No receipts dated in this period.',
  'food.empty.none': 'No receipts yet. Add one and its lines are filed into categories here.',
  'food.err.range': 'Could not save the chart range: {error}',
  'food.trend.empty': 'No receipts in this window yet. Each slip you add becomes a point here.',
  'food.trend.rest': 'Everything else',
  'food.legend.window': 'Total over {range} · change from first to last period with receipts',
  'food.legend.noReceipts': '{period} · no receipts saved',
  'food.price.none': 'Not bought in the last {range}.',
  'food.price.once': 'Bought once in the last {range}, at {first}.',
  'food.price.up': '{first} → {last} over {n} purchases in the last {range}: up {amount} ({pct}).',
  'food.price.down': '{first} → {last} over {n} purchases in the last {range}: down {amount} ({pct}).',
  'food.price.same': '{first} → {last} over {n} purchases in the last {range}: no change.',
  'food.filter.all': 'All categories',
  'food.items.noMatch': 'Nothing matches this filter.',
  'food.items.none': 'Nothing bought on a saved receipt this period.',
  'food.move.fromLast': 'from {price} last month',
  'food.move.fromWindow': 'from {price} in {range}',
  'food.move.more': '{amount} more',
  'food.move.less': '{amount} less',
  'food.move.at': 'at {price}',
  'food.bank.none': 'No bank line yet',
  'food.differ.chip': 'lines differ',
  'food.differ.body': 'The lines on this receipt add up to {paid}, not the slip total of {total}. Open it to check a line against the paper.',
  'food.open': 'Open',
  'food.receipts.elsewhere': { one: '{count} receipt in other periods still has no bank line.', other: '{count} receipts in other periods still have no bank line.' },
  'food.err.gone': 'That receipt is no longer in the vault',
  'food.dup.title': 'You already saved this slip',
  'food.dup.message': '{store} on {date} for {total} is already in Receipts ({path}). Saving it again would count that shop twice.',
  'food.dup.cancel': 'Do not save',
  'rc.saveAnyway': 'Save anyway',
  'food.err.save': 'Could not save the receipt: {error}',
  'food.toast.saved': { one: 'Saved {count} line from {store}', other: 'Saved {count} lines from {store}' },
  'food.toast.savedNotRemembered': { one: 'Saved {count} line from {store}, but could not update Food Items.md, so how these products are filed was not remembered: {error}', other: 'Saved {count} lines from {store}, but could not update Food Items.md, so how these products are filed was not remembered: {error}' },
  'food.err.refilePartial': 'Could not re-file {name}: {why}. Food Items.md has the new filing and {done} of {total} receipts were rewritten before it stopped; the rest still carry the old filing.',
  'food.err.refileNone': 'Could not re-file {name}: {why}. Nothing was changed.',
  'food.cat.meat': 'Meat & fish',
  'food.cat.dairy': 'Dairy & eggs',
  'food.cat.cheese': 'Cheese',
  'food.cat.produce': 'Fruit & veg',
  'food.cat.bakery': 'Bakery',
  'food.cat.pantry': 'Pantry',
  'food.cat.snacks': 'Snacks & chocolate',
  'food.cat.drinks': 'Drinks',
  'food.cat.wine': 'Wine & alcohol',
  'food.cat.household': 'Household',
  'food.cat.other': 'Other',
  'rc.ex.checkers.label': 'Checkers slip',
  'rc.ex.checkers.note': 'Copied from the Checkers app or a photo. Barcodes, XTRASAVE and (V) are all read.',
  'rc.ex.other.label': 'Any other shop',
  'rc.ex.other.note': 'A butcher, a farm stall, a pharmacy — one product per line, weights and "@" prices are fine.',
  'rc.ex.hand.label': 'Typed by hand',
  'rc.ex.hand.note': 'No slip text at all? Type one product per line with its price, and a Total line.',
  'rc.problem.noItems': 'No product lines were found. Type them in below, or paste the text again.',
  'rc.problem.noDate': 'No purchase date was found on it — set one before saving.',
  'rc.problem.noTotal': 'The slip total was not found — type it in so the lines can be checked against it.',
  'rc.problem.unpriced': { one: '{count} line came through without a price.', other: '{count} lines came through without a price.' },
  'rc.problem.countMismatch': 'The slip says {slip} lines; {found} were read. Look for a line OCR skipped.',
  'rc.problem.savedMismatch': 'The slip says you saved {slip}; the discounts read come to {items}.',
  'rc.problem.sumMismatch': 'The prices read do not add up to the slip total — check them against the paper.',
  'rc.howto.iphone.lead': 'iPhone or iPad:',
  'rc.howto.iphone.rest': 'Open the photo of the slip (or a screenshot of the receipt in the Checkers app). Press and hold on any word, tap Select All, then Copy.',
  'rc.howto.mac.lead': 'Mac:',
  'rc.howto.mac.rest': 'Open the photo in Preview or Photos, click into the text, press ⌘A then ⌘C.',
  'rc.howto.paste.lead': 'Paste it below:',
  'rc.howto.paste.rest': 'and tap Read receipt. You check every line before anything is saved.',
  'rc.title': 'Add a receipt',
  'rc.paste.placeholder': 'Paste the receipt text here',
  'rc.examples.summary': 'See what to paste — three examples',
  'rc.example.use': 'Try this example',
  'rc.privacy': 'Nothing leaves this device: the text is read here, and the receipt is saved as a note in Receipts/.',
  'rc.btn.typeIn': 'Type it in instead',
  'rc.btn.read': 'Read receipt',
  'rc.field.time': 'Time',
  'rc.field.timeFormat': 'HH:MM',
  'rc.field.total': 'Slip total',
  'rc.example.banner': 'This is an example, so it cannot be saved. Go Back and paste your own receipt.',
  'rc.review.hint': 'Check each line against the slip. Price is what the slip printed; Discount is money off it (XTRASAVE, a special, till rounding). Healthy is the slip’s (V) for Vitality HealthyFood. Enter moves to the next line, and adds one at the end.',
  'rc.btn.addLine': '＋ Add line',
  'rc.col.price': 'Price',
  'rc.col.discount': 'Discount',
  'rc.cat.new': 'New category…',
  'rc.cat.newTitle': 'New food category',
  'rc.cat.newExample': 'e.g. Baby',
  'rc.save': 'Save receipt',
  'rc.foot.sum': 'Lines add up to {amount}. Type the slip total to check them.',
  'rc.foot.match': 'Lines add up to the slip: {amount}',
  'rc.foot.fix': 'Record {amount} as a discount on {name}',
  'rc.foot.lastLine': 'the last line',
  'rc.foot.rounded': 'Lines come to {got}; the slip says {want}. The till rounded {diff} off.',
  'rc.foot.missing': 'Lines come to {got}; the slip says {want} — {diff} missing.',
  'rc.foot.over': 'Lines come to {got}; the slip says {want} — {diff} too much.',
  'rc.save.example': 'Examples can’t be saved',

  /* ---- Notes page (2026-12 whole-page pass) ---- */
  'notes.sub': 'Things the figures can\'t tell you · one markdown note each, in',
  'notes.list.h': 'Your notes',
  'notes.list.sub': 'Open one to carry on writing in Obsidian',
  'notes.new': 'New note',
  'notes.filter.about': 'Show notes about',
  'notes.filter.search': 'Search notes',
  'notes.filter.searchPh': 'Search notes…',
  'notes.kind.account': 'Account',
  'notes.kind.category': 'Category',
  'notes.kind.period': 'Period',
  'notes.kind.debt': 'Debt',
  'notes.kind.asset': 'Asset',
  'notes.kind.service': 'Service',
  'notes.kind.owed': 'Owed money',
  'notes.kind.general': 'General',
  'notes.kindIn.account': 'account',
  'notes.kindIn.category': 'category',
  'notes.kindIn.debt': 'debt',
  'notes.kindIn.asset': 'asset',
  'notes.kindIn.service': 'service',
  'notes.kindIn.owed': 'owed money',
  'notes.about.all': 'Everything',
  'notes.about.general': 'General — not about one thing',
  'notes.about.missing': '{kind} · {subject} (missing)',
  'notes.kpi.subjects': 'Subjects',
  'notes.unmatched': 'Unmatched',
  'notes.unmatchedChip': 'unmatched',
  'notes.kpi.gone': 'subject no longer exists',
  'notes.orphan.why': 'Nothing in your {kind} list is called "{subject}" any more — it was probably renamed. Use Change subject, below, to point this note at something else.',
  'notes.changeSubject': 'Change subject',
  'notes.empty.filtered': 'No notes match this filter.',
  'notes.empty.none': 'No notes yet. Write one and it lands in {dir} as an ordinary markdown note — editable in Obsidian, and linked to whatever it is about.',
  'notes.field.title': 'Title',
  'notes.field.titlePh': 'What is this about?',
  'notes.field.about': 'About',
  'notes.field.aboutDesc': 'Pick an account, debt, service or period — or leave it general.',
  'notes.field.note': 'Note',
  'notes.field.notePh': 'Write as much or as little as you like — you can carry on in Obsidian.',
  'notes.err.needsTitle': 'A note needs a title',
  'notes.err.tooMany': 'Too many notes with that title today',
  'notes.err.write': 'Could not write that note: {error}',
  'notes.err.gone': 'That note is no longer in the vault',
  'notes.err.delete': 'Could not delete that note: {error}',
  'notes.repoint.title': 'What is "{title}" about?',
  'notes.toast.repointed': 'Note re-pointed',
  'notes.delete.title': 'Delete note',
  'notes.delete.message': 'Move "{title}" to your vault trash? The note file goes with it — this does not touch the account or debt it is about.',
  'notes.toast.deleted': 'Note deleted',

  /* ---- Import page (2026-12 whole-page pass) ---- */
  'imp.sub.banks': 'Bank statement exports — tested with {banks}, other banks usually work too — or your own CSV',
  'imp.sub.generic': 'Bank statement exports — or any CSV / TSV with Date / Description / Amount columns',
  'imp.sub.shell': 'Bank statement CSV exports — or your own CSV',
  'imp.hint.generic': 'Any CSV with a Date, Description and Amount (or Debit/Credit) header row works.',
  'imp.drop': 'Drop a bank statement here, or click to choose a file.',
  'imp.hint.d1': 'Discovery filenames like',
  'imp.hint.d2': 'auto-select the account. A Discovery Miles export (',
  'imp.hint.d3': ') is read in rand at the value set under Settings, and goes to an account that is outside the budget.',
  'imp.help.summary': 'Not one of the supported banks? Build your own CSV',
  'imp.help.p1a': 'Most banks import as-is — columns are matched by header name, the layout is read from the rows when there\'s no header, and if neither works you\'ll be asked which column is which. To build your own, any CSV with a header row of',
  'imp.help.p1b': 'imports fine. In Google Sheets or Excel, make three columns:',
  'imp.help.or': 'or',
  'imp.help.title': '— the transaction description, e.g.',
  'imp.help.amount': '— negative for money out, positive for money in, e.g.',
  'imp.help.p2a': 'Then',
  'imp.help.p2b': 'in Sheets, or',
  'imp.help.p2c': 'in Excel, and drop the file above. Separate',
  'imp.help.p2d': '(or',
  'imp.help.p2e': ') columns also work — debits import as negative amounts.',
  'imp.progress.reading': 'Reading statement…',
  'imp.progress.categorising': 'Categorising transactions…',
  'imp.progress.preparing': 'Preparing review…',
  'imp.err.notStatement': '"{file}" doesn\'t look like a bank statement export — this importer reads CSV, TSV or TXT files. If your bank only gives you a PDF, export or save it as CSV first.',
  'imp.err.empty': 'Empty statement file',
  'imp.err.columns': 'Could not read "{file}" with those columns ({error})',
  'imp.err.thatFile': 'that file',
  'imp.map.title': 'Which column is which?',
  'imp.map.apply': 'Use these columns',
  'imp.map.date': 'Date',
  'imp.map.dateHint': 'When the transaction happened',
  'imp.map.desc': 'Description',
  'imp.map.descHint': 'The payee or reference',
  'imp.map.extra': 'Extra detail',
  'imp.map.extraHint': 'Optional second text column — added to the description',
  'imp.map.amount': 'Amount',
  'imp.map.amountHint': 'One signed column: negative is money out',
  'imp.map.drcr': 'Dr/Cr marker',
  'imp.map.drcrHint': 'Optional — a column saying which way each Amount went (Dr/Cr, Debit/Credit, D/C)',
  'imp.map.debit': 'Money out',
  'imp.map.debitHint': 'Use instead of Amount when out and in are separate columns',
  'imp.map.credit': 'Money in',
  'imp.map.creditHint': 'The partner column to Money out',
  'imp.map.fee': 'Fee',
  'imp.map.feeHint': 'A third amount column for bank charges (Capitec) — read when the other two are empty',
  'imp.map.balance': 'Balance',
  'imp.map.balanceHint': 'Optional — lets the amounts be checked against the running balance',
  'imp.map.noteDetected': '{file} — change any column the importer got wrong, then re-read the file.',
  'imp.map.noteUnknown': '{file} — this export isn\'t one the importer recognises. Point it at the right columns and it will import like any other.',
  'imp.map.example': 'e.g. {sample}',
  'imp.map.none': '(none)',
  'imp.map.optional': '{label} (optional)',
  'imp.map.warnSame': 'Date and Description are the same column — pick different ones.',
  'imp.map.warnAmount': 'Pick an Amount column, or both Money out and Money in.',
  'imp.map.warnNone': 'That mapping produced no transactions — check the Date column especially.',
  'imp.why.carry': 'Described as a balance carried in or out, and its amount equals the balance beside it — a balance, not money moving. Tick to import it anyway if it really was a deposit.',
  'imp.why.step': 'The balance beside this row does not move by this amount the way it does for the rest of the statement, so the row is left as the file wrote it. Check it against your statement, then tick to import it.',
  'imp.leg.what': '“{desc}” on {date}, {flow}',
  'imp.leg.split': 'The other half of this transfer is in {account} ({what}), split into parts that are still counted. Split rows are left as they are — if those parts are this transfer, exclude them on the Transactions page.',
  'imp.leg.counted': 'The other half of this transfer is still counted in {account}: {what}.',
  'imp.leg.mark': 'Mark it excluded in {account} with this import',
  'imp.account.choose': 'Choose an account…',
  'imp.stats.head': { one: '{file} — {count} row', other: '{file} — {count} rows' },
  'imp.stats.newDupes': '{writes} new · {dupes} duplicates skipped',
  'imp.stats.chooseAccount': 'choose an account to check which of these are already in the vault',
  'imp.stats.nears': '{count} likely re-dated/re-worded (unticked)',
  'imp.stats.pendings': '{count} still pending (unticked)',
  'imp.stats.carried': '{count} balance carried in or out (unticked)',
  'imp.stats.disputed': '{count} disagree with the balance column (unticked)',
  'imp.stats.legsMarked': { one: '{count} transfer’s other half in another account will be marked excluded', other: '{count} transfers’ other halves in another account will be marked excluded' },
  'imp.stats.legsLeft': { one: '{count} transfer’s other half stays counted in another account', other: '{count} transfers’ other halves stay counted in another account' },
  'imp.stats.auto': '{count} auto-categorised',
  'imp.stats.skipped': '{count} unparseable',
  'imp.stats.noted': '{count} with no amount (not imported)',
  'imp.stats.dupNote': 'already in the vault — check the Transactions page if you expected to see them',
  'imp.stats.shown': 'showing {shown}, all {writes} will import',
  'imp.legend.current': '{count} in the current period — {period}',
  'imp.rec.uncheckedDc': 'This statement has no balance column, so these amounts could not be checked against it. Their signs were read from its {dc} column, row by row — spot-check a few rows below before importing.',
  'imp.rec.uncheckedOneSign': 'This statement has no balance column, so these amounts could not be checked against anything — and every one of them has the same sign, which usually means a money-in and money-out pair was read as a single column. Check the + and − signs below, and use “Columns wrong?” if they are.',
  'imp.rec.unchecked': 'This statement has no balance column, so these amounts could not be checked against it. Spot-check a few rows below before importing, especially the + and − signs.',
  'imp.rec.flippedDc': 'This statement’s {dc} column and its balance column disagree: read the way the {dc} column says, the amounts move the balance the wrong way. The balance column was followed — money out shows as negative below. Check a few rows against the statement, and use “Columns wrong?” if the wrong column was read as {dc}.',
  'imp.rec.flipped': 'This statement lists money out as positive. Checked against its balance column and corrected — money out shows as negative below.',
  'imp.rec.inverted': 'This statement’s balance column says the money-in and money-out columns are the wrong way round — every amount below has the opposite sign to what the balances imply. Nothing has been corrected, because the signs came from the column names: open “Columns wrong?” and swap them before importing.',
  'imp.rec.verified': 'Amounts check out against this statement’s own balance column.',
  'imp.rec.signsRowByRow': 'Their signs were read from its {dc} column, row by row.',
  'imp.rec.unverified': 'Could not check these amounts against the balance column — the balances don’t line up. Spot-check a few rows below before importing, especially the + and − signs.',
  'imp.rec.signsFrom': 'Their signs were read from its {dc} column.',
  'imp.rec.creditMarked': 'This statement’s amounts mark money in with “Cr” and leave money out unmarked, so the unmarked amounts were read as money out.',
  'imp.rec.feeAdded': { one: '1 row printed a fee beside its amount ({total} in total); the balance column shows it was charged on top, so it is imported as a separate “(fee)” row.', other: '{count} rows printed a fee beside its amount ({total} in total); the balance column shows each was charged on top, so each is imported as a separate “(fee)” row.' },
  'imp.rec.feeNotAdded': { one: '1 row carries a fee beside its amount ({total} in total), and it was NOT added to the amounts below.', other: '{count} rows carry a fee beside its amount ({total} in total), and they were NOT added to the amounts below.' },
  'imp.rec.feeNoBalance': 'There is no balance column to show whether a fee is already inside the amount or charged on top of it.',
  'imp.rec.feeUnsettled': 'The balance column does not settle whether a fee is already inside the amount or charged on top of it.',
  'imp.rec.feeAdvice': 'If a fee is a charge of its own, add it on the Transactions page after importing.',
  'imp.rec.disputedDc': { one: '1 row’s {dc} marker disagrees with the balance beside it, so it was left as the marker says and unticked — check it below.', other: '{count} rows’ {dc} markers disagree with the balance beside them, so they were left as the markers say and unticked — check each below.' },
  'imp.rec.disputed': { one: '1 row’s own balance step does not fit that, so it was left as the file wrote it and unticked — check it below.', other: '{count} rows’ own balance steps do not fit that, so they were left as the file wrote them and unticked — check each below.' },
  'imp.rec.carried': { one: '1 row is described as a balance carried in or out, with an amount equal to the balance beside it, so it arrives unticked: a balance is not money moving. Tick it if it was a real deposit.', other: '{count} rows are described as a balance carried in or out, with an amount equal to the balance beside them, so they arrive unticked: a balance is not money moving. Tick one if it was a real deposit.' },
  'imp.nonBudget': '{account} is excluded from the budget — these rows will import and show in Transactions, but won’t count toward income or spending totals.',
  'imp.acct.mismatch': 'This statement says it belongs to account {ours}, but {account} is recorded as {theirs}. Nothing will import until they agree — pick the right account above, or correct the number on the account itself. A statement written into the wrong account looks entirely normal afterwards and is very hard to unpick.',
  'imp.col.import': 'Import',
  'imp.col.excl': 'Excl.',
  'imp.badge.dup': 'dup',
  'imp.badge.likelyDup': 'likely dup',
  'imp.badge.pending': 'pending',
  'imp.badge.balance': 'balance',
  'imp.badge.check': 'check',
  'imp.badge.transfer': 'transfer',
  'imp.badge.transferMaybe': 'transfer?',
  'imp.transfer.leg': 'The description names your {account} account, and {account} already has the same amount the other way on {date} — money moved between your own accounts rather than income or spend.',
  'imp.transfer.legExcluded': 'So it arrives excluded; untick Exclude to count it.',
  'imp.transfer.legCounted': 'You have chosen to count it anyway.',
  'imp.transfer.noLeg': 'The description quotes the number of your {account} account, but {account} has no matching amount the other way within {days} days — and anyone paying you can type that number as their reference.',
  'imp.transfer.noLegExcluded': 'You have excluded it as a transfer.',
  'imp.transfer.noLegCounted': 'So it is counted as income or spend, not as a transfer; tick Exclude if it really was money moved between your own accounts.',
  'imp.matched': 'matched "{pattern}"',
  'imp.showMore': 'Show {count} more of {rest} remaining',
  'imp.err.busy': 'The last import is still being written — try again in a moment.',
  'imp.err.pickAccount': 'Pick an account first',
  'imp.err.badAccount': 'Invalid account name for import',
  'imp.err.nothing': 'Nothing selected to import',
  'imp.err.mismatch': 'That statement belongs to account {ours}, not {account} ({theirs}) — nothing was imported',
  'imp.err.unsaved': { one: '{files} has changes you have not saved. Importing writes each month file whole, so it would save them too — Save or reload them on the Transactions page first, then Import rows again. Nothing was imported.', other: '{files} have changes you have not saved. Importing writes each month file whole, so it would save them too — Save or reload them on the Transactions page first, then Import rows again. Nothing was imported.' },
  'imp.adopt.title': 'Record this account number?',
  'imp.adopt.message': '{file} says it belongs to account {ours}. Recording that on {account} is what lets a future import stop itself before writing a statement into the wrong account — which is silent, and expensive to unpick afterwards.',
  'imp.adopt.confirm': 'Record it',
  'imp.adopt.cancel': 'Not now',
  'imp.err.adoptFailed': 'Could not record the account number — importing anyway',
  'imp.n.row': { one: '{count} row', other: '{count} rows' },
  'imp.n.file': { one: '{count} file', other: '{count} files' },
  'imp.n.monthlyFile': { one: '{count} monthly file', other: '{count} monthly files' },
  'imp.n.splitPart': { one: '{count} split part', other: '{count} split parts' },
  'imp.n.transfer': { one: '{count} transfer', other: '{count} transfers' },
  'imp.err.stoppedReloaded': 'Import stopped after {rows} ({error}). Those rows are saved in their month files, but the budget was read again meanwhile, so this import cannot be undone from here — check the Transactions page and delete any that should not be there.',
  'imp.err.stoppedNothing': 'Import stopped after {rows} ({error}). Nothing was imported.',
  'imp.err.stoppedKept': 'Import stopped after {rows} ({error}). Saved rows kept — click Import rows again to retry the rest, or Undo it on the Transactions page.',
  'imp.err.stoppedBefore': 'Import stopped before any row was saved ({error}). Nothing was imported — click Import rows again to retry.',
  'imp.done.sep': ', ',
  'imp.done.head': 'Imported {rows} transactions into {files}',
  'imp.done.legs': 'and marked the other half of {transfers} excluded in {accounts}',
  'imp.done.kept': 'The other half of {transfers} is still counted in {accounts}.',
  'imp.done.rules': { one: 'saved {count} new rule', other: 'saved {count} new rules' },
  'imp.done.updated': { one: 'updated {count} rule to the category you chose', other: 'updated {count} rules to the categories you chose' },
  'imp.done.end': '.',
  'imp.rules.more': 'and {count} more',
  'imp.rules.conflicts': { one: 'One rule is left as it is, because the rows matching it were filed under different categories: {list}.', other: '{count} rules are left as they are, because the rows matching each were filed under different categories: {list}.' },
  'imp.rules.conflictItem': '"{pattern}" (the rule says {category}; you chose {chosen})',
  'imp.rules.chosenOne': '{cat} for {rows}',
  'imp.rules.chosenJoin': ' and ',
  'imp.rules.title': { one: 'Update the matching rule too?', other: 'Update the matching rules too?' },
  'imp.rules.message': { one: 'You filed rows differently from the rule that matched them, so the next import would file them the old way again: {list}. Update the rule only if every row matching it belongs in the category you chose. Your rows are filed as you chose either way.', other: 'You filed rows differently from the rules that matched them, so the next import would file them the old way again: {list}. Update them only if every row matching each pattern belongs in the category you chose. Your rows are filed as you chose either way.' },
  'imp.rules.correctionItem': '"{pattern}" (the rule says {from}, you chose {to} for {rows})',
  'imp.rules.keep': 'Keep the rules',
  'imp.rules.update': { one: 'Update the rule', other: 'Update the rules' },
  'imp.rules.kept': { one: 'The rule for {names} still points to {from}, so the next import files those rows that way again.', other: 'The rules for {names} still point to their old categories, so the next import files those rows that way again.' },
  'imp.undo.gone': 'Those rows are no longer in the app — nothing to undo',
  'imp.undo.actRewrite': 'rewrite {files}',
  'imp.undo.actTrash': 'move the {files} this import created to the vault\'s trash',
  'imp.undo.actJoin': ', and ',
  'imp.undo.title': 'Undo this import',
  'imp.undo.remove': 'Remove the {rows} imported into {label}{from}{parts}, and {acts}?',
  'imp.undo.from': ' from {file}',
  'imp.undo.parts': ', plus the {parts} of rows you split afterwards',
  'imp.undo.goneButLegs': 'The rows imported into {label} are already gone, but the other half of {transfers} this import marked excluded in {accounts} will be counted again. Go ahead?',
  'imp.undo.legs': 'The other half of {transfers} this import marked excluded in {accounts} will be counted again.',
  'imp.undo.rulesKept': 'Categorisation rules learned during the import are kept — they cost nothing and are useful whichever account the statement really belongs to.',
  'imp.undo.alsoSaves': 'Unsaved edits you have made in those same months will be written out too.',
  'imp.undo.kept': { one: '{count} split part could not be told apart from those of another split row with the same date and description that is not in this import, so it stays in place — delete it on the Transactions page if it is not wanted.', other: '{count} split parts could not be told apart from those of another split row with the same date and description that is not in this import, so they stay in place — delete them on the Transactions page if they are not wanted.' },
  'imp.undo.confirm': { one: 'Remove {count} row', other: 'Remove {count} rows' },
  'imp.undo.countAgain': 'Count them again',
  'imp.undo.stopped': 'Undo stopped after {files} ({error}) — the rest are unchanged',
  'imp.undo.done': 'Undone — {rows} removed from {files}',
  'imp.undo.doneParts': '({parts} included)',
  'imp.undo.doneLegs': 'and the other half of {transfers} in {accounts} counted again',
  'imp.err.dropFirst': 'Drop a statement first',
  'imp.discard.title': 'Discard this import?',
  'imp.discard.message': '{file} hasn\'t been imported yet. The categories you picked on this screen will be lost.',
  'imp.discard.confirm': 'Discard import',
  'imp.cancelled': 'Import cancelled — nothing was saved',
  'imp.review.title': 'Review import',
  'imp.btn.cancel': 'Cancel import',
  'imp.btn.remap': 'Columns wrong?',
  'imp.btn.newAccount': 'New account',
  'imp.remember': 'remember new categorisations',
  'imp.btn.commit': 'Import rows',
};
