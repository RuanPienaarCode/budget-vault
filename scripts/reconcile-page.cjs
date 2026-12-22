'use strict';
/* The reconciliation page: every page's figures beside ONE set of global totals.

     node scripts/reconcile-page.cjs --vault "<abs path to the budget folder>"
     node scripts/reconcile-page.cjs --obsidian-vault "<abs path to the vault root>"
     node scripts/reconcile-page.cjs --household [fx|cents]  # a committed synthetic household
     options: --today YYYY-MM-DD   --period YYYY-MM   --out <file.html>

   Why this exists. The recurring bug shape in this repo is "two figures
   derived by different rules" — nine occurrences by commit message, and the
   numbers ledger (scripts/figures.cjs) was built to LIST what each page
   prints. Listing is not judging. This script does the judging, on a real
   household, by putting three readings of the same money side by side:

     1. what each page RENDERED — the DOM harvest, exactly what the reader sees
     2. what the SEAMS hand back — periodSummary, budgetUsed, periodFigures,
        worth, healthSnapshot, the four lenses of ledger.js
     3. an INDEPENDENT ORACLE — this file's own loop over the raw rows, spelled
        without ledger.js, so a bug inside the ledger cannot agree with itself

   and writing one HTML page that says where the three agree, where they
   differ, and — where they differ — which documented gap (drift, set-aside,
   assumed spend, netted refunds, uncategorised spend, money funded from
   savings) accounts for the difference.

   Output is written to tests/figures/live/ by default. That folder is
   gitignored on purpose: the page embeds a real household's balances and
   rows, and this repo is public. Never commit the output; the script itself
   holds no data and is safe. */

const fs = require('fs');
const path = require('path');
const { stubObsidian } = require('../tests/helpers/harness.cjs');
stubObsidian();
const { dispatchedViews, pinClock, mountFor, harvestView, readVault, readable } = require('../tests/helpers/figures.cjs');
const { PILLARS } = require('../src/health-math');

const argv = process.argv.slice(2);
const flag = n => { const i = argv.indexOf(`--${n}`); return i < 0 ? null : (argv[i + 1] || true); };

/* ---- reading a real vault ----------------------------------------------
   readVault lives in tests/helpers/figures.cjs, shared with scripts/figures.cjs.
   It was a copy here (fixed on 7 Oct 2026, audit H-1, to keep the `.csv` files
   and a marker for every folder that would otherwise vanish) while
   scripts/figures.cjs kept its own `.md`-only loop: run over one real vault the
   two scripts then loaded different trees (audit L8-11, 15 Oct 2026). */

/* --household: the committed synthetic household instead of a real vault.

   This script was written for a real household and could only ever run on one,
   which is why it was in no gate — the vault it needs cannot be committed to a
   public repo. tests/figures/household.cjs is already a full vault in exactly
   the shape readVault() returns ({ 'Budget/Settings.md': text, … }), built to
   light up all sixteen views, so the reconciliation can run over it with no
   private data anywhere near it.

   It is not the same subject. The real vault is broader; this fixture is
   deliberately NARROW and deliberately exotic — one of each row shape the
   ADR-0005/0006 refactor settled (set-aside, assume-spent, a split, an
   earmarked outflow), which is more of that per row than a real household
   carries. Expect it to reconcile differently, and read tests/reconcile-gate
   for what is currently unexplained. */
function householdVault(which) {
  /* `--household fx` is the mixed-currency variant (2026-11-11 audit, task 8):
     the same household with exchange rates on and a fixed rate table, so the
     converted Accounts hero can be read on the page this script writes.
     `--household cents` is household3.cjs: cents in the everyday balance, a
     `type: other` account and a heading that totals nothing. Any other name is
     refused rather than falling back to the first household — a page headed
     with the wrong fixture's name is worse than no page. */
  const FIXTURES = { household: '../tests/figures/household.cjs', fx: '../tests/figures/household-fx.cjs', cents: '../tests/figures/household3.cjs' };
  const name = which == null || which === true ? 'household' : String(which);
  if (!FIXTURES[name]) throw new Error(`No committed household "${name}" — known: ${Object.keys(FIXTURES).join(', ')}`);
  const { SEED, B, TODAY, PERIOD } = require(FIXTURES[name]);
  return { files: { ...SEED }, budgetFolder: B, today: TODAY, period: PERIOD, source: FIXTURES[name].replace('../', '') };
}

function resolveBudgetFolder() {
  const v = flag('vault');
  if (v && v !== true) return path.resolve(String(v));
  const ov = flag('obsidian-vault');
  if (ov && ov !== true) {
    const root = path.resolve(String(ov));
    const dataJson = path.join(root, '.obsidian', 'plugins', 'budget-app', 'data.json');
    if (!fs.existsSync(dataJson)) { console.error(`No plugin settings at ${dataJson}`); process.exit(1); }
    const settings = JSON.parse(fs.readFileSync(dataJson, 'utf8'));
    if (!settings.budgetFolder) { console.error('data.json names no budgetFolder'); process.exit(1); }
    return path.join(root, settings.budgetFolder);
  }
  console.error('Usage: node scripts/reconcile-page.cjs --household | --vault "<budget folder>" | --obsidian-vault "<vault root>" [--today YYYY-MM-DD] [--period YYYY-MM] [--out file.html]');
  process.exit(1);
}

/* The run itself, with no argv, no filesystem and no HTML — so a guard test can
   call it. main() below is this plus the page and the console summary.

   `files` is the vault as { path: text }; everything else is optional. Returns
   the three readings the page compares (rendered / seams / oracle) and the
   checks over them. */
async function reconcile({ files, budgetFolder, today, period: wantPeriod }) {
  const unpin = pinClock(today);
  try {
    const M = await mountFor(files, { budgetFolder });
    const period = String(wantPeriod || M.ctx.currentPeriod());
    M.S.period = period;
    /* The book's own rate cache, as TEXT: the fx oracle below reads it with its
       own two patterns rather than through fx-fetch.js. Absent on every vault
       that has never switched exchange rates on. */
    const G = globals(M.ctx, M.S, period, today, files[`${budgetFolder}/${RATES_FILE}`]);
    M.restore();
    const pages = await harvestPages(files, { period, budgetFolder });
    return { G, pages, checks: runChecks(G, pages), matrix: presenceMatrix(G, pages), period, today };
  } finally { unpin(); }
}

const pad = n => String(n).padStart(2, '0');
function localToday() { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }

/* ---- numbers -------------------------------------------------------------- */
const CENT = 0.006;
const cents = v => Math.round(v * 100);
const isNum = v => typeof v === 'number' && Number.isFinite(v);
const near = (a, b, tol = CENT) => isNum(a) && isNum(b) && Math.abs(a - b) <= tol;
/* The za locale prints "R 42 975,46" and "100,2%". Strip to digits, sign and
   separators; a comma is the decimal mark when present. */
function parseNum(text) {
  let s = String(text).replace(/[^\d,.\-]/g, '');
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  const v = Number(s);
  return Number.isFinite(v) ? v : null;
}
const figValue = f => (f ? (f.raw != null ? f.raw : parseNum(f.text)) : null);
/* A figure printed with two decimals is exact to the cent; one printed
   rounded to the rand can only be checked to half a rand. A percent printed
   with one decimal is exact to 0.05. */
function figTol(f) {
  if (!f) return CENT;
  if (f.raw != null) return CENT;
  if (f.kind === 'percent') return /[,.]\d$/.test(f.text.replace('%', '').trim()) ? 0.06 : 0.51;
  return /[,.]\d{2}$/.test(f.text) ? CENT : 0.51;
}
function primitives(obj) {
  const out = {};
  for (const [k, v] of Object.entries(obj || {})) {
    if (v === null || ['number', 'string', 'boolean'].includes(typeof v)) out[k] = v;
  }
  return out;
}
const sortedPairs = m => Object.entries(m || {}).map(([k, v]) => ({ key: k, value: v })).sort((a, b) => a.value - b.value);

/* ---- the fx oracle: this file's own conversion, no fx.js -----------------
   2026-11-11 audit, task 8. The Accounts hero's "Converted total" is the one
   place a converted figure reaches a screen, and fxConvert (fx-live.js) over
   convertAccounts (fx.js) is the one rule that produces it. A third reading
   that called either would be agreeing with itself, so this one is spelled
   from the vault's own files and nothing in src/: the rate table is read out
   of `Exchange Rates.md` as text, the currency of each account off its own
   frontmatter fields, and the arithmetic is written here.

   The RULES it restates are the ones fx.js documents, because an oracle has to
   be an oracle OF something:

     - conversion runs only when the setting is on, the household has a code,
       and the table quotes that code;
     - an account's currency is its `currency_code`, else the household's when
       its symbol is the household's or blank, else unknown;
     - each balance converts on its own and is rounded to the cent, the way a
       statement would print it — NOT the sum converted once. With several
       accounts in one currency the two differ by cents, and the app's rule is
       the first;
     - a balance with no code, with a code the table does not quote, or worth
       less than half a cent of the household's currency is NAMED, never
       counted;
     - a table seven or more days old (or dated ahead of today) is stale.

   `accounts` are live (implied) balances that could be read. Returns null when
   conversion would not run. */
const RATES_FILE = 'Exchange Rates.md';
function fxOracle({ accounts, settings, ratesText, today }) {
  const text = String(ratesText || '');
  const cur = String(settings.currency || '').trim();
  const homeCode = String(settings.currency_code || '').trim().toUpperCase();
  const front = /^---\n([\s\S]*?)\n---/.exec(text);
  const field = name => {
    const m = front && new RegExp(`^${name}:[ \\t]*"?([^"\\n]*)"?[ \\t]*$`, 'm').exec(front[1]);
    return m ? m[1].trim() : '';
  };
  const base = field('base').toUpperCase();
  const date = field('date');
  /* "One <base> buys this many <code>" — so <code> -> home is perBase[home] / perBase[code]. */
  const perBase = {};
  for (const line of text.split('\n')) {
    const cells = line.trim().split('|').map(c => c.trim());
    if (cells.length === 4 && /^[A-Za-z]{3}$/.test(cells[1]) && Number(cells[2]) > 0) perBase[cells[1].toUpperCase()] = Number(cells[2]);
  }
  if (base) perBase[base] = 1;
  if (settings.exchange_rates !== true || !homeCode || !base || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !(perBase[homeCode] > 0)) return null;

  const round2 = v => Math.round(v * 100) / 100 || 0;
  let home = 0;
  const byCode = {};
  const unconvertible = [];
  for (const a of accounts) {
    const bal = Number(a.balance) || 0;
    const symbol = String(a.currency || '').trim();
    const own = String(a.currency_code || '').trim().toUpperCase();
    const code = own || (symbol && symbol !== cur ? '' : homeCode);
    if (code === homeCode) { home += bal; continue; }
    const inHome = code && perBase[code] > 0 ? round2(bal * perBase[homeCode] / perBase[code]) : null;
    if (inHome === null || (inHome === 0 && Math.round(bal * 100) !== 0)) {
      unconvertible.push({ name: a.name, symbol, amount: bal });
      continue;
    }
    const at = byCode[code] || (byCode[code] = { code, amount: 0, inHome: 0 });
    at.amount += bal; at.inHome += inHome;
  }
  const converted = Object.values(byCode).map(c => ({ code: c.code, amount: round2(c.amount), inHome: round2(c.inHome) }));
  const day = iso => { const [y, m, d] = iso.split('-').map(Number); return Date.UTC(y, m - 1, d) / 86400000; };
  const age = day(today) - day(date);
  return {
    home: round2(home), converted, unconvertible,
    total: round2(home + converted.reduce((t, c) => t + c.inHome, 0)),
    date, age, stale: !(age >= 0 && age < 7),
  };
}

/* ---- the global totals ------------------------------------------------ */
function globals(ctx, S, period, today, ratesText) {
  const { worth } = require('../src/worth');
  const { isForeign, symbolOf } = require('../src/currency');
  const { accountType, isPoolAccount } = require('../src/vocabulary');
  const { splitRole, SPLIT_PARENT, SPLIT_PART } = require('../src/tx-role');
  const { outstandingOf, isSettled } = require('../src/owed-math');
  const { activeDebts } = require('../src/worth');
  const cur = S.settings.currency;

  const { start, end } = ctx.periodRange(period);
  const summary = ctx.periodSummary(period);
  const asOf = summary.asOf || today;
  const running = period === ctx.currentPeriod() && today >= start && today < end;
  const budget = ctx.budgetTotals(period);
  const used = ctx.budgetUsed(period);
  const fig = ctx.periodFigures(period);
  const FC = period === ctx.currentPeriod() ? fig : ctx.periodFigures(ctx.currentPeriod());
  /* ISSUE 96: the Budget strip's OWN gap, not periodFigures.gap (the donut's —
     see the ADR-0007 entry money-flow.js's budgetStripGap points at). reconcile()
     sets S.period to `period` before calling this function, so this reads the
     saved file, the same as every other seam checked here. */
  const stripGap = ctx.budgetSpendGap();
  const spend = ctx.periodSpend(period, null);
  /* The SAME window the donut is built over. periodFigures.split reads
     periodSummary(p), which closes at `asOf` (today, for the running period),
     while periodSpend(p, null).whole is the whole period. Comparing the two
     failed on any faked mid-period clock by exactly the rows dated after
     today. periodSpend's own day cap is the seam for "start..asOf", so the
     capped reading is taken THROUGH the seam rather than rebuilt from the
     ledger: a finished period has no cap (asOf = end), and a period still
     ahead of us has an empty window (0 days). */
  const dayNo = require('../src/dates').isoDayNumber;
  const capDays = today < start ? 0 : (asOf >= end ? null : dayNo(asOf) - dayNo(start) + 1);
  const spendSoFar = ctx.periodSpend(period, capDays);
  const income = ctx.monthlyIncome(period);
  const deficit = ctx.periodDeficit(period);
  const moved = ctx.movedToFunds(period);

  /* Lens tallies over the window the hero reads (start..asOf) and the whole
     period, every lens, from the same stamped rows. */
  const LENSES = ctx.LENSES;
  const stampedSoFar = ctx.ledger(start, asOf);
  const stampedWhole = ctx.ledger(start, end);
  const tallyOf = (stamped, lens) => {
    const t = ctx.tally(stamped, lens);
    const spendByCatTotal = Object.values(t.spendByCat).reduce((a, b) => a + b, 0);
    return {
      lens: t.lens, count: t.count, kept: t.kept.length,
      income: t.income, spend: t.spend, net: t.net, setAside: t.setAside,
      inflow: t.inflow, outflow: t.outflow, refunds: t.refunds,
      uncategorised: t.uncategorised, uncatSpend: t.uncatSpend, uncatIncome: t.uncatIncome,
      unknownCount: t.unknown.count, unknownSpend: t.unknown.spend, unknownIncome: t.unknown.income, unknownNames: t.unknown.names,
      foreignCount: t.foreign.count, foreignLabels: t.foreign.labels,
      fundedFromSavings: t.fundedFromSavings.spend, fundedCount: t.fundedFromSavings.count,
      consumption: t.consumption, fixed: t.fixed, netIncome: t.netIncome,
      spendByCatTotal, byCatTotal: Object.values(t.byCat).reduce((a, b) => a + b, 0),
      byCat: sortedPairs(t.byCat), spendByCat: sortedPairs(t.spendByCat),
    };
  };
  /* The window the summary calls `scheduled`: the day after asOf to the end
     (the whole period when it is still ahead of us). Empty for a finished one. */
  const restFrom = summary.scheduled && summary.scheduled.from ? summary.scheduled.from : null;
  const stampedRest = restFrom ? ctx.ledger(restFrom, end) : [];
  const lensNames = Object.keys(LENSES);
  const lenses = {
    soFar: Object.fromEntries(lensNames.map(n => [n, tallyOf(stampedSoFar, LENSES[n])])),
    whole: Object.fromEntries(lensNames.map(n => [n, tallyOf(stampedWhole, LENSES[n])])),
  };

  /* ---- the independent oracle: this file's own loop, no ledger.js -------- */
  const nonBudget = ctx.nonBudgetLabels();
  const foreign = ctx.foreignLabels();
  const earmarked = ctx.earmarkedLabels();
  const rawRows = (from, to) => {
    const out = [];
    for (const f of Object.values(S.txFiles)) {
      for (const r of f.rows) if (r.date >= from && r.date <= to) out.push({ ...r, label: f.label, src: r });
    }
    return out;
  };
  /* A savings contribution the bank sent straight back (ADR-0007), restated
     here and not asked of ledger.js: walk every inflow under a savings or
     investment category from the nearest day outward, and let it cancel one
     outflow of the same size, category and folder within five days. */
  const cameBack = new Set();
  {
    const dayOf = r => dayNo(r.date);
    const kept = r => ['savings', 'investment'].includes(String(ctx.catType(r.cat) || '').toLowerCase());
    const all = rawRows('0000-01-01', '9999-12-31').filter(r => r.amount && kept(r) && require('../src/dates').isRealIsoDate(r.date)
      && splitRole(r.split) !== SPLIT_PART && !(r.excluded && splitRole(r.split) === SPLIT_PARENT));
    const backs = all.filter(r => r.amount > 0), outs = all.filter(r => r.amount < 0);
    for (const gap of [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5]) {
      for (const b of backs) {
        if (cameBack.has(b.src)) continue;
        const o = outs.find(x => !cameBack.has(x.src) && x.label === b.label && x.cat === b.cat
          && Math.round((x.amount + b.amount) * 100) === 0 && dayOf(b) - dayOf(x) === gap);
        if (o) { cameBack.add(b.src); cameBack.add(o.src); }
      }
    }
  }
  const oracleBudget = rows => {
    const o = { count: 0, income: 0, spend: 0, net: 0, setAside: 0, refunds: 0 };
    for (const r of rows) {
      const amount = Number(r.amount) || 0;
      if (r.excluded) continue;
      if (nonBudget.has(r.label)) continue;
      if (foreign.has(r.label)) continue;
      if (amount < 0 && earmarked.has(r.label)) continue;
      if (cameBack.has(r.src)) continue;
      const type = ctx.catType(r.cat);
      o.count++;
      if (type === 'transfer') continue;
      o.net += amount;
      /* Money back on a row under a category that has a file and is neither
         income nor transfer — restated here, not asked of ledger.js isRefund,
         so the "refunds not taken off" figure has a reading of its own
         (2026-10-20 audit, M1-02). */
      if (amount > 0 && r.cat && ctx.catKnown(r.cat) && type !== 'income') o.refunds += amount;
      if (type === 'income') o.income += amount;
      else if (amount < 0) { o.spend += -amount; if (['savings', 'investment'].includes(String(type || '').toLowerCase())) o.setAside += -amount; }
    }
    return o;
  };
  const allOf = rows => {
    const o = { rows: rows.length, sum: 0, inflow: 0, outflow: 0, excluded: 0, splitParents: 0, splitParts: 0, sumNoParents: 0 };
    for (const r of rows) {
      const amount = Number(r.amount) || 0;
      const role = splitRole(r.split);
      o.sum += amount;
      if (amount > 0) o.inflow += amount; else o.outflow += amount;
      if (r.excluded) o.excluded++;
      if (role === SPLIT_PARENT) o.splitParents++; else o.sumNoParents += amount;
      if (role === SPLIT_PART) o.splitParts++;
    }
    return o;
  };
  const rowsSoFar = rawRows(start, asOf), rowsWhole = rawRows(start, end);
  const oracle = {
    soFar: { budget: oracleBudget(rowsSoFar), all: allOf(rowsSoFar) },
    whole: { budget: oracleBudget(rowsWhole), all: allOf(rowsWhole) },
  };

  /* The rows BUDGET and HOUSEHOLD disagree about, by name. */
  const stampNames = ['excluded', 'nonBudget', 'foreign', 'earmarkedOut', 'transfer', 'passthrough', 'returned', 'splitParent', 'splitPart', 'setAside'];
  const rowOut = s => ({ date: s.date, label: s.label, desc: s.row.desc || '', cat: s.cat, type: s.type, amount: s.amount, stamps: stampNames.filter(k => s[k]) });
  const diff = ctx.lensDifference ? ctx.lensDifference(stampedSoFar, LENSES.BUDGET, LENSES.HOUSEHOLD) : null;
  const lensDiff = diff ? { BUDGET: diff.BUDGET.map(rowOut), HOUSEHOLD: diff.HOUSEHOLD.map(rowOut) } : null;
  const droppedByBudget = stampedSoFar.filter(s => !ctx.keeps || !ctx.keeps(LENSES.BUDGET, s)).map(rowOut);

  /* ---- balances: stated, implied, and the naive sum of each ---------------- */
  const readable = a => a.balanceRaw == null;
  const home = a => !isForeign(a, cur);
  const stated = S.accounts.filter(readable);
  const implied = ctx.impliedAccounts();
  const impliedHome = implied.filter(home);
  const statedHome = stated.filter(home);
  /* What the Accounts page prints since discussion #124: each readable
     account at its implied (live) balance. Readable by the same test as
     `stated`, so an unreadable figure is out of both and a live total never
     carries a fabricated zero rolled forward. */
  const liveHome = implied.filter(readable).filter(home);
  const W = worth(impliedHome, S.debts, S.assets, cur, S.owed);
  const Wstated = worth(statedHome, null, null);
  const sumPos = list => list.reduce((t, a) => t + Math.max(0, a.balance || 0), 0);
  const sumNeg = list => -list.reduce((t, a) => t + Math.min(0, a.balance || 0), 0);
  const naiveAssets = (S.assets || []).filter(x => !isForeign(x, cur)).reduce((t, x) => t + Math.max(0, Number(x.value) || 0), 0);
  const naiveOwed = (S.owed || []).filter(o => o && !isSettled(o) && !isForeign(o, cur)).reduce((t, o) => t + Math.max(0, Number(outstandingOf(o)) || 0), 0);
  const naiveDebts = activeDebts(S.debts).filter(d => !isForeign(d, cur)).reduce((t, d) => t + Math.max(0, d.balance || 0), 0);
  const naive = {
    impliedPositive: sumPos(impliedHome), impliedNegative: sumNeg(impliedHome),
    statedPositive: sumPos(statedHome), statedNegative: sumNeg(statedHome),
    assets: naiveAssets, owed: naiveOwed, debts: naiveDebts,
  };
  naive.net = Math.round((naive.impliedPositive + naive.assets + naive.owed - naive.impliedNegative - naive.debts) * 100) / 100;

  const byType = list => {
    const m = {};
    for (const a of list) { const t = accountType(a) || 'other'; m[t] = (m[t] || 0) + (a.balance || 0); }
    return m;
  };
  /* Bucketed over EVERY account but valued in home currency only, because that
     is what the page does: netByOwner() opens a bucket for each owner it finds
     and prints its home-currency net, so an owner holding nothing but a foreign
     account gets a row reading R 0,00 with the foreign amount named beside it.
     Bucketing over home accounts alone dropped that row from the seam and made
     a correct page look one row long.

     A blank owner keys on '' — src/owners.js labels it Unassigned. NOT 'joint':
     that is a reserved value a household can declare, and folding the two
     together would hide a real owner behind an absent one. */
  const byOwner = (list, valued) => {
    const m = {};
    const inHome = new Set((valued || list).map(a => a.file || a.name));
    for (const a of list) {
      const o = String(a.owner || '').trim().toLowerCase();
      m[o] = (m[o] || 0) + (inHome.has(a.file || a.name) ? (a.balance || 0) : 0);
    }
    return m;
  };

  const book = ctx.bookFigures();
  const idx = ctx.accountIndex();
  const impliedByName = new Map(implied.map(a => [a.name, a]));
  const accounts = S.accounts.map(a => {
    const rec = book.reconciled.get(a) || {};
    const labels = new Set((idx.get(a) || {}).labels || []);
    const mine = stampedWhole.filter(s => labels.has(s.label));
    const done = ctx.tally(mine.filter(s => s.date <= asOf), LENSES.ACCOUNT);
    const ahead = ctx.tally(mine.filter(s => s.date > asOf), LENSES.ACCOUNT);
    const im = impliedByName.get(a.name);
    return {
      name: a.name, type: accountType(a) || a.type || '', owner: a.owner || '', symbol: symbolOf(a, cur),
      foreign: !home(a), inBudget: a.in_budget !== false, pool: isPoolAccount(a), earmarked: [...earmarked].some(L => labels.has(L)),
      stated: a.balance, statedRaw: a.balanceRaw, balanceDate: a.balance_date || a.balanceDate || a.as_of || null,
      implied: im ? im.balance : null,
      rec: primitives(rec),
      labels: [...labels],
      activity: { inAmt: done.inflow, outAmt: -done.outflow, net: done.net, count: done.count,
        aheadIn: ahead.inflow, aheadOut: -ahead.outflow, aheadCount: ahead.count },
    };
  });
  const driftSum = accounts.filter(a => !a.foreign && a.rec.state === 'drift').reduce((t, a) => t + (a.rec.delta || 0), 0);

  /* The converted total, on two readings (the third is the page's own line).
     The SEAM is fxConvert over the live book exactly as the Accounts hero
     hands it over — bookFigures' implied accounts, home and foreign. The
     ORACLE is fxOracle above, over this function's own list of live readable
     accounts and the rate file's text. Both null on a vault with rates off,
     which is every household but the mixed-currency one; the checks then assert
     only that no converted line is drawn. */
  const fxSeam = typeof ctx.fxConvert === 'function'
    ? ctx.fxConvert([...book.balances.implied.accounts, ...book.balances.implied.foreignAccounts]) : null;
  const fx = {
    seam: fxSeam && {
      total: fxSeam.total, home: fxSeam.home, converted: fxSeam.converted, date: fxSeam.date, age: fxSeam.age, stale: fxSeam.stale,
      unconvertible: fxSeam.unconvertible.map(u => ({ name: u.account.name, symbol: u.symbol, amount: Number(u.account.balance) || 0 })),
    },
    oracle: fxOracle({ accounts: implied.filter(readable), settings: S.settings, ratesText, today }),
  };

  /* Cash on hand, spelled as committed.js's cashOnHand() defines it (ADR-0007):
     the IMPLIED balance of every account that is in the budget, in the
     household's currency, and has a balance date — only when positive, pool
     accounts (savings, investment, emergency fund) INCLUDED. It is not the bank
     total: that is a different question (Σ implied over non-pool TYPES, every
     account, whatever `budget:` says), and comparing the two made an
     intentional definition look like a disagreement. Spelled here from the
     account list, not by calling cashOnHand, so it stays a second reading.

     `heldOut` names what the rule leaves out on purpose - the EVERYDAY
     `budget: false` accounts with money in them (home currency, dated,
     readable, positive, and not a savings or investment pool) - because "the
     card omits an account" is an exclusion the reader is entitled to see
     named, not a silent one. It is the scope the card's own sentence uses
     ("N accounts outside the budget not counted"), spelled here from the
     account list so the page is checked against a second reading; a pool
     outside the budget is a different declaration and is not in it. */
  const cashCounts = a => a.inBudget && !a.foreign && a.rec.state !== 'no-date';
  const cashOf = a => Math.max(0, isNum(a.implied) ? a.implied : (a.stated || 0));
  const cash = {
    oracle: accounts.filter(cashCounts).reduce((t, a) => t + cashOf(a), 0),
    counted: accounts.filter(a => cashCounts(a) && cashOf(a) > 0).map(a => a.name),
    heldOut: accounts.filter(a => !a.inBudget && !a.foreign && !a.pool && a.statedRaw == null
      && a.rec.state !== 'no-date' && cashOf(a) > 0)
      .map(a => ({ name: a.name, amount: cashOf(a) })),
  };

  /* Money left (the Budget page's third card), spelled from the account list
     and not by calling src/money-left.js, so the page and the seam each have a
     second reading to be held to. Its rule: the live (implied) balance of every
     transaction account that is in the budget, in the household's currency and
     readable, less what the in-budget credit cards owe (the negative side of
     their live balance only; a card in credit takes nothing off). An account
     with no balance date and nothing typed is no balance at all, not a zero.
     Null when no such transaction account exists or none has a balance. */
  const liveOf = a => (isNum(a.implied) ? a.implied : (a.stated || 0));
  const mlCounts = a => a.inBudget && !a.foreign && a.statedRaw == null && !(a.rec.state === 'no-date' && !a.stated);
  const mlChecking = accounts.filter(a => mlCounts(a) && a.type === 'checking');
  const mlCards = accounts.filter(a => mlCounts(a) && a.type === 'credit_card');
  const moneyLeft = {
    oracle: mlChecking.length
      ? mlChecking.reduce((t, a) => t + liveOf(a), 0) - mlCards.reduce((t, a) => t + Math.max(0, -liveOf(a)), 0) : null,
    accounts: mlChecking.map(a => a.name), cards: mlCards.map(a => a.name),
    seam: (() => {
      const r = require('../src/money-left').moneyLeft(S.accounts, { home: cur, verdicts: book.reconciled });
      return r.value;
    })(),
  };

  /* The rows the Transactions page itself selects for this period — its own
     filteredRows(), before the table's window is applied, in the order the
     table draws them. The page shows the first PAGE (100) of these and says so,
     so "what should be on screen" is a slice of THIS list, not of the raw rows
     the oracle adds up. */
  const txPage = ctx.filteredRows().rows.map(r => Number(r.amount) || 0);

  const health = ctx.healthSnapshot();
  const debtsActive = activeDebts(S.debts);

  return {
    meta: { period, start, end, asOf, today, running, currency: cur, currentPeriod: ctx.currentPeriod(),
      periodTitle: ctx.periodTitle ? ctx.periodTitle(period) : period },
    settings: primitives(S.settings),
    census: {
      accounts: S.accounts.length, categories: S.categories.length,
      txFiles: Object.keys(S.txFiles).length,
      txRows: Object.values(S.txFiles).reduce((t, f) => t + f.rows.length, 0),
      budgets: Object.keys(S.budgets).length, assets: (S.assets || []).length, owed: (S.owed || []).length,
      services: (S.services || []).length, debts: (S.debts || []).length, rules: (S.rules || []).length,
    },
    summary: { ...primitives(summary), scheduled: summary.scheduled, foreign: summary.foreign, unknown: summary.unknown,
      fundedFromSavings: summary.fundedFromSavings, byCat: sortedPairs(summary.byCat) },
    budget, used, deficit, moved, income,
    figures: {
      rows: fig.rows, split: fig.split, gap: fig.gap, stripGap, scheduled: fig.scheduled, fundedFromSavings: fig.fundedFromSavings,
      uncountedIncome: fig.uncountedIncome,
      trend: { whole: sortedPairs(spend.whole), wholeTotal: Object.values(spend.whole).reduce((a, b) => a + b, 0), count: spend.count,
        part: sortedPairs(spendSoFar.part), partTotal: Object.values(spendSoFar.part).reduce((a, b) => a + b, 0), capDays },
      planTotal: budget.spend + budget.setAside,
      /* The app's own allocatedShare, carried through from periodFigures.plan
         rather than re-derived. This line used to be `income > 0 ? total /
         income : null` — the checker's private rule for the one figure the
         Dashboard hero, the Budget strip and the Score chip all print, and it
         differs from the app's on exactly the edges allocatedShare exists for
         (zero budget beside real income is 0%, a finished period stands its
         actual income in for a plan that names none). Spelling a rule here that
         the app already owns is the bug shape this instrument is built to find. */
      allocated: fig.plan.allocated,
      /* What the SCORE page draws. score.js buildFlow() is anchored to
         currentPeriod() whatever month is on screen ("this period's income"),
         so its flow card and chips are checked against THAT period's snapshot,
         not the selected one. Primitives only — the whole snapshot would bloat
         the JSON twin. */
      current: {
        period: ctx.currentPeriod(),
        income: FC.summary.income, spent: FC.used.spent, used: FC.used.used,
        budgeted: FC.budget.spend + FC.budget.setAside, budgetSpend: FC.budget.spend, allocated: FC.plan.allocated,
      },
      /* periodFigures' OWN plan snapshot, carried through rather than
         re-derived. ADR-0007 registers `unallocated` as income − total; this
         script had spelled it total − income by hand a few lines away and so
         disagreed with the page by exactly twice itself. An instrument built
         to catch "two figures derived by different rules" is the last place
         that rule should be spelled twice. */
      plan: fig.plan,
    },
    lenses, oracle, lensDiff, droppedByBudget,
    rest: { from: restFrom, TREND: tallyOf(stampedRest, LENSES.TREND), BUDGET: tallyOf(stampedRest, LENSES.BUDGET) },
    worth: { implied: primitives(W), stated: primitives(Wstated), naive, driftSum,
      otherCurrencies: W.otherCurrencies,
      byTypeStated: byType(statedHome), byTypeImplied: byType(impliedHome), byOwnerStated: byOwner(stated, statedHome),
      liveNet: Math.round((sumPos(liveHome) - sumNeg(liveHome)) * 100) / 100,
      byTypeLive: byType(liveHome), byOwnerLive: byOwner(implied.filter(readable), liveHome) },
    book: { drift: book.drift, stale: primitives(book.stale), overdrawn: book.overdrawn,
      unplaced: [...book.unplacedBy.entries()], confirmDay: [...book.confirmDayBy.entries()].map(([k, v]) => [k, v]) },
    accounts, cash, moneyLeft, txPage, fx,
    health: { metrics: primitives(health.metrics), breakdown: health.breakdown, target: health.target,
      debtInterest: health.debtInterest, earmarks: primitives(health.earmarks), empty: health.empty, debtsRecorded: health.debtsRecorded },
    assets: (S.assets || []).map(x => ({ name: x.name, type: x.type, value: x.value, valued: x.valued || x.valued_on || null, foreign: isForeign(x, cur) })),
    owed: (S.owed || []).map(o => ({ who: o.who || o.name || '', amount: o.amount, outstanding: outstandingOf(o), settled: isSettled(o), direction: o.direction || o.type || '' })),
    owedTotals: { outstanding: naiveOwed, lent: (S.owed || []).reduce((t, o) => t + (Number(o.amount) || 0), 0) },
    debts: { active: debtsActive.length, total: naiveDebts, rows: debtsActive.map(d => ({ name: d.name, balance: d.balance, rate: d.rate, payment: d.payment })) },
    services: (S.services || []).map(s => primitives(s)),
  };
}

/* ---- the DOM harvest, with the words around each number -----------------
   Each figure carries its own `context: { own, parent }`, recorded by
   harvestView() at the moment it reads the leaf. This used to be rebuilt here
   as a Map keyed by ADDRESS, and an address is not a key: every
   acct-group-total shares one, and so does every worth-chart segment, so the
   last leaf written won and the rest read its neighbours. */
async function harvestPages(files, { period, budgetFolder }) {
  const out = [];
  for (const v of dispatchedViews()) {
    const m = await mountFor(files, { period, budgetFolder });
    const r = harvestView(m.ctx, m.nodes, m.raws, v);
    /* The Dashboard's drill-throughs are clicked AFTER its figures are read:
       opening Transactions renders that view into the same stub DOM. */
    if (v.view === 'dashboard' && !r.error) r.drill = drillThrough(m.ctx, m.nodes, period);
    m.restore();
    out.push(r);
  }
  return out;
}

/* ---- the Dashboard's drill-throughs, clicked the way the page wires them -----
   A wedge, the Uncategorised tile and the Missing categories tile each open
   Transactions filtered to the rows behind the figure. What the reader is told
   ("this is what adds up to the number you tapped") is only true if the rows
   listed sum to it, so each is clicked and its list summed.

   The stub DOM does not reflect an <option>'s value attribute onto `.value` the
   way a browser does; realSelect makes it so, exactly as
   tests/dashboard-audit-outside-budget.test.cjs does, so the page's own
   membership test in openCategory() runs against real values. switchView is the
   one controller.js function the click needs: it renders the target view.

   Returns plain sums, never rows: the JSON twin of a live run must not carry a
   vault's transactions. `after` is the part of a list dated after the period's
   asOf - a running period lists rows the figure (closed at today) has not
   reached, and that is a difference worth naming rather than hiding. */
function drillThrough(ctx, nodes, period) {
  const { find, hasClass, textOf } = domReaders();
  const asOf = ctx.periodSummary(period).asOf;
  ctx.switchView = () => ctx.renderTransactions();
  const sel = ctx.$('#txCategory');
  if (!sel) return { error: 'no #txCategory in the stub DOM', wedges: [], tiles: [] };
  Object.defineProperty(sel, 'options', {
    configurable: true,
    get() { return sel.children.filter(c => c.tagName === 'OPTION').map(o => ({ value: o.attrs.value, textContent: o.textContent })); },
  });
  const rounded = v => Math.round(v * 100) / 100;
  const listed = () => {
    const { rows, hiddenOutside } = ctx.filteredRows();
    const counted = rows.filter(r => !r.excluded);
    const later = counted.filter(r => r.date > asOf);
    return {
      listed: rows.length, hiddenOutside: hiddenOutside || 0,
      count: counted.length, sum: rounded(counted.reduce((t, r) => t + (Number(r.amount) || 0), 0)),
      after: { count: later.length, sum: rounded(later.reduce((t, r) => t + (Number(r.amount) || 0), 0)) },
      excludedListed: rows.length - counted.length,
    };
  };
  const reset = () => { ctx.$('#txWholeHistory').checked = false; };
  reset();

  const wedges = [];
  const legend = nodes.get('#dashSplit');
  const items = find(legend, n => n.tagName === 'LI' && find(n, m => hasClass(m, 'dl-link')).length);
  for (const li of items) {
    const name = textOf(find(li, m => hasClass(m, 'dl-name'))[0]);
    const link = find(li, m => hasClass(m, 'dl-link'))[0];
    reset();
    link._fire('click');
    wedges.push({ name, selected: sel.value, ...listed() });
  }

  const tiles = [];
  const heroBtns = find(nodes.get('#heroCard'), n => n.tagName === 'BUTTON' && hasClass(n, 'stat'));
  const sum = ctx.periodSummary(period);
  /* dashboard.js draws Uncategorised (when its count is above zero), then
     Missing categories (when its own is): position is the language-free way to
     tell them apart, and the count of buttons is itself checked below. */
  const expect = [];
  if (sum.uncategorised > 0) expect.push('uncategorised');
  if (sum.unknown && sum.unknown.count > 0) expect.push('missing');
  heroBtns.forEach((b, i) => {
    const kind = expect[i] || `unexpected-${i}`;
    reset();
    b._fire('click');
    tiles.push({ kind, selected: sel.value, ...listed() });
  });
  return { error: null, asOf, wedges, tiles, expectedTiles: expect };
}

/* Three readers over the stub DOM. Spelled here rather than borrowed from
   tests/helpers/dash-audit.cjs: that file belongs to the audit suites, and a
   script that reads a real vault should not stop working when one is renamed. */
function domReaders() {
  const { leaves, ownText } = require('../tests/helpers/figures.cjs');
  const find = (node, pred, out = []) => {
    if (!node) return out;
    if (pred(node)) out.push(node);
    for (const c of node.children || []) if (c.nodeType === 1) find(c, pred, out);
    return out;
  };
  const hasClass = (n, c) => !!(n._cls && n._cls.has(c));
  const textOf = node => (node ? leaves(node).map(ownText).filter(Boolean).join(' ') : '');
  return { find, hasClass, textOf };
}

/* ---- checks ---------------------------------------------------------- */
function makeChecker(G, pages) {
  const byView = Object.fromEntries(pages.map(p => [p.view, p]));
  const checks = [];
  const figs = (view, re, kind) => ((byView[view] || { figures: [] }).figures)
    .filter(f => re.test(f.address) && (!kind || f.kind === kind));
  const fig = (view, re, kind = 'money') => figs(view, re, kind)[0] || null;

  /* The documented gaps a difference may be made of. */
  const gaps = [
    ['reconcile drift (implied − stated balances)', G.worth.driftSum],
    ['set-aside spent this period', G.used.setAside],
    ['assume-spent provision', G.used.assumed],
    ['uncategorised spend', G.figures.gap.uncat],
    ['refunds netted inside categories', G.figures.gap.netted],
    ['spend funded from savings', G.figures.fundedFromSavings.spend],
    ['scheduled spend (rest of period)', G.figures.scheduled.spend],
    ['scheduled income (rest of period)', G.figures.scheduled.income],
    ['assets', G.worth.implied.ownedAssets],
    ['money owed to you', G.worth.implied.ownedOwed],
    ['active debts', G.worth.implied.fromDebts],
    ['budget set-aside envelopes', G.budget.setAside],
  ].filter(([, v]) => isNum(v) && Math.abs(v) >= 0.005);
  function explain(delta) {
    const d = Math.abs(delta);
    const out = [];
    for (const [n, v] of gaps) if (near(d, Math.abs(v), 0.011)) out.push(n);
    for (let i = 0; i < gaps.length; i++) for (let j = i + 1; j < gaps.length; j++) {
      if (near(d, Math.abs(gaps[i][1]) + Math.abs(gaps[j][1]), 0.011)) out.push(`${gaps[i][0]} + ${gaps[j][0]}`);
      if (near(d, Math.abs(Math.abs(gaps[i][1]) - Math.abs(gaps[j][1])), 0.011)) out.push(`${gaps[i][0]} − ${gaps[j][0]}`);
    }
    return out;
  }

  /* `expectDiff`: the two figures are derived by two DOCUMENTED rules (a
     stated balance against an implied one, a six-period average against one
     period) and are allowed to differ. Such a check reports `info` when they
     do and `pass` when they happen to agree — it is on the page so the reader
     can SEE the difference, not to count it as a defect. */
  function add({ page, name, formula, pageValue, pageSource, globalValue, globalSource, tol, kind = 'money', note = '', expectDiff = false }) {
    let status, delta = null, why = [];
    if (!isNum(pageValue)) status = 'unverified';
    else if (!isNum(globalValue)) status = 'unverified';
    else if (near(pageValue, globalValue, tol == null ? CENT : tol)) status = 'pass';
    else { status = expectDiff ? 'info' : 'fail'; delta = pageValue - globalValue; why = kind === 'money' ? explain(delta) : []; }
    checks.push({ page, name, formula, pageValue, pageSource, globalValue, globalSource, status, delta, why, kind, note });
  }
  /* A rendered figure against a global one.

     `renderedFrom` names a note the page only draws once its figure is big
     enough to be worth a sentence (budgets.js: `gapUncat >= 1`, `used.setAside
     > 0`; dashboard.js: `Math.abs(drift) >= 1`). Such a check used to report
     `unverified` whenever the figure was missing, which made two very
     different states look the same: "absent because the seam is below the bar"
     and "absent because the note failed to render while the seam says R 4 000".
     The second is a defect and was invisible. Now, with the figure missing:

       |gate| <  renderedFrom  ->  pass  (absent by design)
       |gate| >= renderedFrom  ->  fail  (the seam says it should be there)
       gate is null            ->  pass  (the seam has nothing to say, so the
                                   page saying nothing is the same reading)

     `gate` is `renderedWhen` when the app's own condition tests a DIFFERENT
     quantity than the one printed (the moved-to-funds figure rides in the
     set-aside sentence and is drawn whenever set-aside is), else the global
     value itself. A figure that IS found is compared exactly as before. */
  function dom({ page, name, formula, re, globalValue, globalSource, kind = 'money', note, index = 0, expectDiff = false, renderedFrom = null, renderedWhen }) {
    const f = figs(page, re, kind)[index] || null;
    if (!f && renderedFrom != null) {
      const gate = renderedWhen === undefined ? globalValue : renderedWhen;
      if (!isNum(gate) && !isNum(globalValue)) {
        checks.push({ page, name, formula, pageValue: null, globalValue: null, kind, note: note || '',
          pageSource: `not rendered — and the seam is null, so there is nothing to print`, globalSource: globalSource || '',
          status: 'pass', delta: null, why: [] });
        return;
      }
      if (isNum(gate)) {
        const absentByDesign = Math.abs(gate) < renderedFrom;
        checks.push({ page, name, formula, pageValue: null, globalValue, kind, note: note || '',
          pageSource: absentByDesign ? `not rendered — |${Math.round(gate * 100) / 100}| is under ${renderedFrom}, the bar the page draws this note from` : `NOT RENDERED although the seam says ${gate} (drawn from ${renderedFrom} up) — no ${kind} figure at /${re.source}/`,
          globalSource: globalSource || '', status: absentByDesign ? 'pass' : 'fail', delta: null, why: [] });
        return;
      }
    }
    add({ page, name, formula, pageValue: figValue(f), pageSource: f ? `${f.address} = "${f.text}"` : `no ${kind} figure at /${re.source}/`,
      globalValue, globalSource, tol: figTol(f), kind, note, expectDiff });
  }
  /* A column of rendered figures against a list of seam values, as multisets
     in cents — the order a table draws its rows in is not the check.
     `allowExtraZero`: a table that draws EVERY category prints 0,00 for the
     ones the seam has no row for; those zeros are not a disagreement. */
  function column({ page, name, formula, re, seam, globalSource, note, decimals = 2, allowExtraZero = false }) {
    const fs_ = figs(page, re, 'money');
    const key = v => Math.round(v * Math.pow(10, decimals));
    const count = list => { const m = new Map(); for (const v of list) m.set(key(v), (m.get(key(v)) || 0) + 1); return m; };
    const pageVals = fs_.map(figValue).filter(isNum), seamVals = seam.filter(isNum);
    const a = count(pageVals), b = count(seamVals);
    const onlyPage = [], onlySeam = [];
    for (const [k, n] of a) { const d = n - (b.get(k) || 0); for (let i = 0; i < d; i++) if (!(allowExtraZero && k === 0)) onlyPage.push(k / Math.pow(10, decimals)); }
    for (const [k, n] of b) { const d = n - (a.get(k) || 0); for (let i = 0; i < d; i++) onlySeam.push(k / Math.pow(10, decimals)); }
    const status = !fs_.length ? 'unverified' : (!onlyPage.length && !onlySeam.length ? 'pass' : 'fail');
    checks.push({ page, name, formula, kind: 'column', status,
      pageValue: pageVals.length, globalValue: seamVals.length,
      pageSource: `${pageVals.length} figures at /${re.source}/`, globalSource,
      delta: status === 'fail' ? (onlyPage.length + onlySeam.length) : null,
      why: [], note: status === 'fail'
        ? `${note ? note + ' · ' : ''}only on page: [${onlyPage.slice(0, 12).join(', ')}]${onlyPage.length > 12 ? '…' : ''} · only in seam: [${onlySeam.slice(0, 12).join(', ')}]${onlySeam.length > 12 ? '…' : ''}`
        : (note || '') });
  }
  /* A seam-vs-seam or oracle identity, no DOM. */
  function identity({ page = 'global', name, formula, left, leftSource, right, rightSource, tol, kind = 'money', note }) {
    add({ page, name, formula, pageValue: left, pageSource: leftSource, globalValue: right, globalSource: rightSource, tol, kind, note });
  }
  return { checks, fig, figs, dom, column, identity, add, byView };
}

function runChecks(G, pages) {
  const C = makeChecker(G, pages);
  const { dom, column, identity } = C;
  const sf = G.lenses.soFar, or = G.oracle.soFar;
  const F = G.figures, S = G.summary, U = G.used, B = G.budget, W = G.worth;
  const splitTotal = F.split.reduce((t, r) => t + r.amount, 0);

  /* ---- global: the ledger against the oracle, and the seams against the lens */
  for (const k of ['income', 'spend', 'net', 'refunds']) {
    identity({ name: `Oracle ${k} = BUDGET lens ${k}`, formula: 'independent loop over raw rows (excluded, non-budget, foreign, earmarked outflow, transfer, returned contribution dropped) vs tally(ledger, BUDGET)',
      left: or.budget[k], leftSource: 'oracle (this script)', right: sf.BUDGET[k], rightSource: 'ledger.js tally BUDGET, start..asOf' });
  }
  identity({ name: 'Oracle row count = BUDGET lens count', formula: 'rows the lens kept before the transfer skip', kind: 'count',
    left: or.budget.count, leftSource: 'oracle', right: sf.BUDGET.count, rightSource: 'tally.count', tol: 0 });
  for (const k of ['income', 'spend', 'net', 'setAside', 'uncatSpend', 'refunds', 'count']) {
    identity({ name: `periodSummary.${k} = BUDGET lens ${k}`, formula: 'summaryInRange IS the BUDGET tally (ADR-0006 Phase 2)', kind: k === 'count' ? 'count' : 'money',
      left: S[k], leftSource: 'periodSummary(p)', right: sf.BUDGET[k], rightSource: 'tally BUDGET so far', tol: k === 'count' ? 0 : CENT });
  }
  for (const n of Object.keys(sf)) {
    identity({ name: `${n}: net = inflow + outflow`, formula: 'every kept rand lands in exactly one of the two signs',
      left: sf[n].net, leftSource: `${n}.net`, right: sf[n].inflow + sf[n].outflow, rightSource: `${n}.inflow + ${n}.outflow` });
    identity({ name: `${n}: Σ byCat = net`, formula: 'the per-category map conserves the total',
      left: sf[n].byCatTotal, leftSource: `Σ ${n}.byCat`, right: sf[n].net, rightSource: `${n}.net` });
  }
  identity({ name: 'BUDGET and TREND keep the same rows', formula: 'the two lenses differ by sign rule only (ADR-0006, closed 2026-09-03)', kind: 'count',
    left: sf.BUDGET.kept, leftSource: 'BUDGET.kept', right: sf.TREND.kept, rightSource: 'TREND.kept', tol: 0 });
  identity({ name: 'Σ split rows = Σ TREND spendByCat', formula: 'the donut and the comparison column are one net-per-category reading',
    left: splitTotal, leftSource: 'Σ periodFigures.split', right: sf.TREND.spendByCatTotal, rightSource: 'Σ tally(TREND).spendByCat' });
  /* Same window on both sides (item 1 of the 2026-09-29 lane-Z brief). The split
     closes at asOf, so it is read against periodSpend's capped `part`; the WHOLE
     period is compared only when the window is the whole period (asOf = end).
     What lies between the two - net spend on rows dated after asOf - is not
     additive across categories (spendByCat clips each window's category net
     at zero), so it is stated, not subtracted: see the next check. */
  identity({ name: 'Σ split rows = Σ periodSpend(p).whole', formula: 'identity 2 of tests/cross-page-consistency, over one window: start..asOf on both sides (periodSpend capped to the days elapsed; the whole period once asOf = end)',
    left: splitTotal, leftSource: 'Σ periodFigures.split (start..asOf)',
    right: F.trend.partTotal, rightSource: F.trend.capDays === null ? 'Σ periodSpend(p).whole (finished period: the window IS the period)' : `Σ periodSpend(p, ${F.trend.capDays}).part (start..${G.meta.asOf})` });
  {
    /* The named difference, stated and then checked exactly. Between the split
       (start..asOf) and the whole period lies the spend dated after asOf, and it
       cannot be subtracted from the two spend totals: spendByCat clips each
       window's per-category net at zero, so a category that nets to a refund in
       one window and to spend in the other is clipped differently on each side.
       What IS exact is the un-clipped net per category, so the two are pinned
       there, and the summary's own `scheduled` disclosure is pinned to the
       BUDGET lens over the rest of the period. */
    const rest = G.rest;
    const cats = new Set([...G.lenses.whole.TREND.byCat.map(x => x.key), ...G.lenses.soFar.TREND.byCat.map(x => x.key), ...rest.TREND.byCat.map(x => x.key)]);
    const get = (t, k) => (t.byCat.find(x => x.key === k) || { value: 0 }).value;
    let resid = 0, worst = '';
    for (const k of cats) {
      const r = Math.abs(get(G.lenses.whole.TREND, k) - get(G.lenses.soFar.TREND, k) - get(rest.TREND, k));
      if (r > resid) { resid = r; worst = k; }
    }
    identity({ name: 'Whole period = start..asOf + after asOf (TREND net, per category)', formula: 'ledger additivity: the un-clipped net of every category over the period is its net so far plus its net still to come',
      left: resid, leftSource: `largest per-category residual${resid > CENT ? ` (${worst})` : ''}`, right: 0, rightSource: 'exact',
      note: `after-asOf window: ${rest.from || 'none'}..${G.meta.end}` });
    identity({ name: 'periodSummary.scheduled.spend = BUDGET spend of the rows after asOf', formula: 'the "rest of period" disclosure is the BUDGET tally over the complementary window',
      left: F.scheduled.spend || 0, leftSource: 'periodSummary.scheduled.spend',
      right: rest.BUDGET.spend, rightSource: 'tally(ledger(after asOf..end), BUDGET).spend' });
  }
  identity({ name: 'Donut gap identity: split + uncat + netted = gross spend', formula: 'hero spend = donut total + uncategorised spend + refunds netted (identity 1)',
    left: splitTotal + F.gap.uncat + F.gap.netted, leftSource: 'Σ split + gap.uncat + gap.netted', right: S.spend, rightSource: 'periodSummary.spend' });
  identity({ name: 'budgetUsed.spent = max(0, spend − setAside) + assumed', formula: 'ADR-0005, the one rule',
    left: U.spent, leftSource: 'budgetUsed(p).spent', right: Math.max(0, S.spend - S.setAside) + Math.max(0, U.assumed), rightSource: 'restated from periodSummary + assumed' });
  identity({ name: 'budgetUsed.used = spent / budgeted', formula: 'ADR-0005', kind: 'ratio', tol: 1e-9,
    left: U.used, leftSource: 'budgetUsed(p).used', right: U.budgeted > 0 ? U.spent / U.budgeted : null, rightSource: 'spent / budgetTotals.spend' });
  identity({ name: 'periodDeficit = −net', formula: '0 − periodSummary.net',
    left: G.deficit, leftSource: 'periodDeficit(p)', right: 0 - S.net, rightSource: '0 − periodSummary.net' });
  identity({ name: 'Money left (money-left.js) = independent reading', formula: 'live in-budget transaction accounts − owed on in-budget credit cards, home currency, readable',
    left: G.moneyLeft.seam, leftSource: 'moneyLeft(S.accounts, bookFigures().reconciled).value', right: G.moneyLeft.oracle, rightSource: 'Σ accounts[] (this script)' });
  identity({ name: 'Net worth (worth.js) = naive net worth', formula: 'Σ positive implied home balances + assets + owed − Σ negative balances − active home debts',
    left: W.implied.net, leftSource: 'worth(impliedAccounts…).net', right: W.naive.net, rightSource: 'naive sum (this script)' });
  identity({ name: 'Implied − stated account total = reconcile drift', formula: 'Σ(implied) − Σ(stated), home accounts vs Σ delta over accounts in state "drift"',
    left: (W.naive.impliedPositive - W.naive.impliedNegative) - (W.naive.statedPositive - W.naive.statedNegative), leftSource: 'implied net − stated net',
    right: W.driftSum, rightSource: 'Σ reconcile().delta where state = drift' });
  identity({ name: 'bookFigures.drift = Σ per-account drift', formula: 'one reconcile pass, read twice',
    left: G.book.drift.drift, leftSource: 'bookFigures().drift.drift', right: W.driftSum, rightSource: 'Σ accounts[].rec.delta (drift)' });

  /* ---- dashboard ---------------------------------------------------- */
  const D = 'dashboard';
  dom({ page: D, name: 'Hero: income', formula: 'periodSummary.income (BUDGET lens, income-typed rows, start..asOf)',
    re: /^heroCard\/.*stat-col.*\/div\.stat\[0\]\/.*div\.sv/, globalValue: S.income, globalSource: 'periodSummary.income' });
  dom({ page: D, name: 'Hero: whole plan (spend + set-aside envelopes)', formula: 'budgetTotals.spend + budgetTotals.setAside',
    re: /^heroCard\/.*stat-col.*\/div\.stat\[1\]\/.*div\.sv/, globalValue: F.planTotal, globalSource: 'budgetTotals(p)' });
  dom({ page: D, name: 'Hero: allocated of income', formula: 'plan / budgetTotals.income', kind: 'percent',
    re: /^heroCard\/.*stat-col.*\/div\.stat\[1\]\//, globalValue: F.allocated == null ? null : F.allocated * 100, globalSource: '(spend + setAside envelopes) / budget income × 100' });
  dom({ page: D, name: 'Hero: spent', formula: 'budgetUsed.spent = max(0, spend − setAside) + assumed',
    re: /^heroCard\/.*stat-col.*\/div\.stat\[2\]\/.*div\.sv/, globalValue: U.spent, globalSource: 'budgetUsed(p).spent' });
  dom({ page: D, name: 'Hero: budget used %', formula: 'budgetUsed.used × 100', kind: 'percent',
    re: /^heroCard\/.*stat-col.*\/div\.stat\[2\]\//, globalValue: U.used == null ? null : U.used * 100, globalSource: 'budgetUsed(p).used' });
  /* @hero-budget, not a sibling index: the greeting above this line renders
     only when Settings.md carries `household:`, so every index below it moved
     on a vault without one and these two read the set-aside note instead. */
  dom({ page: D, name: 'Hero sub: "spent X"', formula: 'dash.hero.sub {spent: used.spent}',
    re: /^heroCard\/@hero-budget$/, globalValue: U.spent, globalSource: 'budgetUsed(p).spent', index: 0 });
  dom({ page: D, name: 'Hero sub: "of budgeted Y"', formula: 'dash.hero.sub {budgeted: budgetTotals.spend}',
    re: /^heroCard\/@hero-budget$/, globalValue: B.spend, globalSource: 'budgetTotals(p).spend', index: 1 });
  dom({ page: D, name: 'Donut: total', formula: 'Σ categorySpendRows (named, non-income, non-transfer, net outflow)',
    re: /^dashSplit\/svg\.donut\/text\[1\]/, globalValue: splitTotal, globalSource: 'Σ periodFigures.split' });
  dom({ page: D, name: 'Donut note: total', formula: 'the note under the donut restates the total',
    re: /^dashSplitSub\//, globalValue: splitTotal, globalSource: 'Σ periodFigures.split', index: 0 });
  {
    /* The donut draws the largest N−1 categories and folds the rest into one
       "other" slice, so the last slice is a sum, not a row. */
    const slices = C.figs(D, /^dashSplit\/svg\.donut\/path[^/]*\/title/, 'money');
    const n = slices.length;
    const seam = n && F.split.length > n
      ? [...F.split.slice(0, n - 1).map(r => r.amount), F.split.slice(n - 1).reduce((t, r) => t + r.amount, 0)]
      : F.split.map(r => r.amount);
    column({ page: D, name: `Donut slices = split rows (${n ? n - 1 : 0} named + other)`, formula: 'slice i = split[i]; the last slice = Σ split[n−1..]',
      re: /^dashSplit\/svg\.donut\/path[^/]*\/title/, seam, globalSource: 'periodFigures.split[].amount, tail folded' });
  }
  {
    /* The legend's three money columns are one sum the reader does in their
       head: Spent, the baseline (3M / prev), and Change, which the header says
       is Spent against that baseline. dashboard.js compareCell() rounds both
       operands BEFORE subtracting "so the change really is the difference
       between the two figures printed beside it" — but it subtracts the
       windowed `now` it computed, while the Spent column beside it prints
       rowMoney[i] (a whole-period, sum-preserving allocation). The two only
       agree when no row is dated ahead of today and no allocation nudged a row
       by a unit, and nothing checked that they do. A row prints R 2 400 spent,
       R 4 000 usual, and "−R 1 500".

       Per row, in whole currency units (all three are printed at 0 decimals).

       M1-01 (audit of 20 Oct 2026): the check reads the three PRINTED figures
       and holds them to the reader's sum EXACTLY. From the 14 Oct 2026 audit
       until then it compared the Change against the RAW values behind Spent
       and the baseline at a 1.01 tolerance — on the grounds that the Change
       column was the rounded true movement and could sit one unit off the
       printed parts — and so a real row printing (figures made up here)
       Spent R 2 718, 3M R 2 717 and Change R 0 passed. The reader of that row does 2 718 − 2 717 in their
       head and gets 1; a checker that excuses the page from its own
       arithmetic is not checking what the reader reads. Lane L1 fixes the
       page; until it lands this check may FAIL, which is the point of it.

       Each figure is read off its printed text (U+00A0 mapped to a space
       first: a figure inside a translated sentence is glued with it since the
       same audit), never off `raw`, which is the unrounded value the page did
       not print. The sign is a glyph in the delta's own text ("+R 1 600",
       "−R 1 600"), not part of the harvested figure, so it is read from the
       leaf's context. A row with no baseline ("new", "—") has no sum to check
       and is not counted. */
    const printedValue = f => parseNum(readable(f.text));
    const legend = C.figs(D, /^dashSplit\/ul\.donut-legend\/li\[\d+\]\/.*span\.dl-(val|base|delta)\[/, 'money');
    const rowsOf = new Map();
    for (const f of legend) {
      const [, i, col] = f.address.match(/li\[(\d+)\]\/.*span\.dl-(val|base|delta)\[/);
      (rowsOf.get(i) || rowsOf.set(i, {}).get(i))[col] = f;
    }
    const compared = [], bad = [];
    for (const [i, r] of rowsOf) {
      if (!r.val || !r.base || !r.delta) continue;
      const own = readable(r.delta.context.own || '');
      const sign = /^\s*[\u2212-]/.test(own) ? -1 : 1;
      const spent = printedValue(r.val), base = printedValue(r.base);
      const shownChange = sign * printedValue(r.delta), want = spent - base;
      compared.push(i);
      if (!isNum(shownChange) || !isNum(want) || cents(shownChange) !== cents(want)) {
        bad.push(`row ${i}: ${r.val.text} − ${r.base.text} = ${want}, page prints ${shownChange}`);
      }
    }
    C.add({ page: D, name: 'Donut legend: Change = Spent − baseline (per row)', formula: 'the printed Change column is exactly the printed Spent column minus the printed 3M / prev column', kind: 'count',
      pageValue: compared.length ? compared.length - bad.length : null,
      pageSource: compared.length ? `${compared.length - bad.length} of ${compared.length} rows hold${bad.length ? ` · failing: ${bad.join('; ')}` : ''}` : 'no legend row carries a baseline',
      globalValue: compared.length, globalSource: 'legend rows with a Spent, a baseline and a Change', tol: 0 });
  }
  /* dashboard.js:1669 prints a remaining figure for a budgeted row and for
     an `unbudgeted` one (budgetRowStatus: spend with no envelope, not income,
     not assumed) — never for an unbudgeted income row or a netted refund. */
  const drawn = F.rows.filter(r => r.budget || r.unbudgeted);
  /* budgets.js:621-648 prints the SAME rows, but an overspend as a magnitude
     ("over by R 197,60") where the Dashboard prints "R -197,60"; and an
     assume-spent row still inside its envelope prints words, not a number. */
  /* An income row above its plan prints "R X more than planned" on the
     Dashboard too (2026-09-29 follow-up: it printed a red "R -X" until then),
     so its figure is the magnitude; every other row prints the signed one. */
  /* An income row exactly on its plan prints the words "received as planned"
     on both pages now (budgets.js incomeRemainingText), so no figure to match. */
  const onPlanIncome = r => r.type === 'income' && r.budget && Math.round(r.remaining * 100) === 0;
  const drawnBudgetPage = F.rows
    .filter(r => (r.budget && !(r.assumed && r.actual <= r.budget)) || r.unbudgeted)
    /* An income row that landed exactly on its plan (to the cent) prints the
       words "as planned" (budgets.js incomeRemainingText), not "R 0,00 still to
       come", so it has no figure for the seam's 0 to match. allowExtraZero on the
       column below keeps a build that still prints the zero passing. */
    .filter(r => !onPlanIncome(r))
    /* Income folds too since the 2026-09-29 audit: an income row above its plan
       prints "R X more than planned", a magnitude, not "R -X left". */
    .map(r => r.remaining < 0 ? -r.remaining : r.remaining);
  column({ page: D, name: 'Budget table: Budget column = rows', formula: 'budgetVsActualRows[].budget',
    re: /^dashBudget\/tbody\/tr(?:\[\d+\])?\/td\.num\[1\]$/, seam: F.rows.map(r => r.budget).filter(v => v), globalSource: 'periodFigures.rows[].budget (non-zero)' , note: 'zero budgets print blank' });
  column({ page: D, name: 'Budget table: Actual column = rows', formula: 'budgetVsActualRows[].actual',
    re: /^dashBudget\/tbody\/tr(?:\[\d+\])?\/td\.num\[2\]$/, seam: F.rows.map(r => r.actual), globalSource: 'periodFigures.rows[].actual' });
  /* Since the 2026-10-20 audit (D2-05) the Dashboard's Remaining cell is the
     Budget page's own (budgets.js remainingText): "R X over" / "R X left" as
     a magnitude, "already spent" for an assume-spent row inside its
     provision, the income sentences — so it is held to the Budget page's
     seam. It printed the signed "R -X" until then. */
  column({ page: D, name: 'Budget table: Remaining column = rows', formula: 'budgetRowStatus.remaining = budget − actual, printed as the Budget page prints it',
    re: /^dashBudget\/tbody\/tr(?:\[\d+\])?\/td\.num\[4\]$/, seam: drawnBudgetPage, allowExtraZero: true, globalSource: 'periodFigures.rows[].remaining, sign folded for over rows (budgets.js remainingText, shared with the Budget page)' });
  {
    /* `last` is the last bar that PRINTS ANYTHING, not the last bar that prints
       money. A period the vault holds no rows for is drawn with a title of just
       its label ("Oct 26" — dashboard.js renderTrend's `covered` test, the same
       periodSpend count), so taking `last` over money figures alone skipped it
       and read the PREVIOUS period's bar as the current one. Every label ends in
       a number, so the harvest sees every bar's title as a figure of some kind. */
    const titles = C.figs(D, /^trendChart\/svg\/rect\[\d+\]\/title/, null);
    const idxOf = f => Number((f.address.match(/rect\[(\d+)\]/) || [])[1]);
    const last = titles.reduce((m, f) => Math.max(m, idxOf(f)), -1);
    const vals = titles.filter(f => idxOf(f) === last && f.kind === 'money').map(figValue);
    /* views/dashboard.js:2106 — the bar's title is the label, then three money
       figures in a FIXED order: spent, budget, income. Read by position, so a
       series whose value equals another's (an unbudgeted period draws R 0 twice;
       spent can equal income) cannot be satisfied by the wrong slot. `spent` is
       budgetUsed(p).spent, the ADR-0005 numerator, not gross spend. */
    const want = [['spent', U.spent, 'budgetUsed(p).spent'], ['budget', B.spend, 'budgetTotals.spend'], ['income', S.income, 'periodSummary.income']];
    const uncovered = F.trend.count === 0;
    want.forEach(([n, v, src], i) => {
      /* No rows in the period: the page draws NO money for it, by design, and
         that absence is the correct reading. A pass, worded as one — not a
         comparison of a value that is not there. */
      const absent = uncovered && !vals.length;
      C.add({ page: D, name: `Trend chart, current bar: ${n}`, formula: 'the last bar of the trend is this period (dashboard.js renderTrend data row); read by position: spent, budget, income',
        pageValue: absent ? 0 : (i < vals.length ? vals[i] : null),
        pageSource: absent ? `trendChart rect[${last}] prints its label only — the period holds no rows` : `trendChart rect[${last}] titles: [${vals.join(', ')}]`,
        globalValue: absent ? 0 : v, globalSource: absent ? 'periodSpend(p).count = 0, so no money is drawn' : src });
    });
  }
  const poolsImplied = (W.byTypeImplied.savings || 0) + (W.byTypeImplied.investment || 0);
  dom({ page: D, name: 'Position: net worth', formula: 'worth(impliedAccounts, debts, assets, owed).net',
    re: /^dashPositionKpis\/@pos-net$/, globalValue: W.implied.net, globalSource: 'worth().net' });
  /* The tile prints worth().liabilities = fromAccounts + fromDebts, as a
     positive figure in plain ink since the 2026-10-20 audit (D2-06: it printed
     −liabilities in red, against its own comment and the Debts page). This
     named fromDebts and dropped the sign once: indistinguishable on a household
     with no overdrawn account, wrong on every household with one. */
  dom({ page: D, name: 'Position: debts', formula: 'worth().liabilities, as the tile prints it',
    re: /^dashPositionKpis\/@pos-debt$/, globalValue: W.implied.liabilities, globalSource: 'worth().liabilities' });
  dom({ page: D, name: 'Position: owed to you', formula: 'worth().ownedOwed',
    re: /^dashPositionKpis\/@pos-owed$/, globalValue: W.implied.ownedOwed, globalSource: 'worth().ownedOwed' });
  dom({ page: D, name: 'Position: savings & investments (implied)', formula: 'Σ implied balances of savings- and investment-typed home accounts',
    re: /^dashPositionKpis\/@pos-savings$/, globalValue: poolsImplied, globalSource: 'byTypeImplied.savings + investment' });
  /* The two parts are allocated against the tile's own printed whole since
     the 2026-10-20 audit (D2-01, figures.js printedParts): rounded alone they
     missed the tile by a rand. So each is held to the allocation, and the
     allocation to the reader's sum: the parts add to the tile AS PRINTED. */
  {
    const { printedParts } = require('../src/figures');
    const [sAlloc, iAlloc] = printedParts([W.byTypeImplied.savings || 0, W.byTypeImplied.investment || 0], poolsImplied);
    dom({ page: D, name: 'Position sub: savings (implied)', formula: 'Σ implied, type savings, allocated against the printed tile',
      re: /^dashPositionKpis\/div\.mini\[3\]\/div\.s/, globalValue: sAlloc, globalSource: 'printedParts(byTypeImplied.savings, .investment)[0]', index: 0 });
    dom({ page: D, name: 'Position sub: invested (implied)', formula: 'Σ implied, type investment, allocated against the printed tile',
      re: /^dashPositionKpis\/div\.mini\[3\]\/div\.s/, globalValue: iAlloc, globalSource: 'printedParts(byTypeImplied.savings, .investment)[1]', index: 1 });
    const printedOf = f => (f ? parseNum(readable(f.text)) : null);
    const parts = C.figs(D, /^dashPositionKpis\/div\.mini\[3\]\/div\.s/, 'money').slice(0, 2).map(printedOf);
    const tile = printedOf(C.fig(D, /^dashPositionKpis\/@pos-savings$/));
    C.add({ page: D, name: 'Position sub: savings + invested = the tile, as printed', formula: 'the two printed parts add to the printed tile', kind: 'money',
      pageValue: parts.length === 2 && parts.every(isNum) ? parts[0] + parts[1] : null, pageSource: `sub parts [${parts.join(', ')}]`,
      globalValue: tile, globalSource: 'the tile as printed', tol: 0 });
  }
  {
    /* The note prints |drift| and says the direction in WORDS ("add up to R 6 100
       more" / "less") — dashboard.js renderStale: `Math.abs(drift)`, key
       dash.stale.driftUp / driftDown. This compared the printed magnitude to the
       SIGNED seam, so every household whose balances had drifted DOWN failed by
       exactly twice the figure. Magnitude here; the direction is its own check
       below, so the sign is still guarded.

       And the whole sentence is drawn only when some balance is stale
       (`if (!s.stale) return`), with the drift clause only from R1 up, so absence
       is judged against THAT: with nothing stale the note is correctly not there,
       and with a stale balance and a R6 100 drift a missing note is a failure. */
    const stale = G.book.stale.stale > 0;
    const gate = stale ? Math.abs(W.driftSum) : 0;
    dom({ page: D, name: 'Stale note: drift', formula: '|Σ reconcile delta where state = drift| (home currency), printed as a magnitude',
      re: /^dashStale\//, globalValue: Math.abs(W.driftSum), globalSource: '|bookFigures().drift.drift|', renderedFrom: 1, renderedWhen: gate });
    const f = C.fig(D, /^dashStale\//);
    const own = f ? String(f.context.own || '') : '';
    /* The note prints the ALREADY-COUNTED sentences since the 2026-10-20
       audit (M2-02: the tiles it sits under are implied): "add R X, already
       counted" (up) / "take off R X, already counted" (down). The stated-basis
       "add up to R X more / less" is read too, "less" first because it also
       contains "add". */
    const word = /\bless\b|\btake off\b/i.test(own) ? -1 : /\bmore\b|\badd\b/i.test(own) ? 1 : null;
    const absent = !f && gate < 1;
    C.add({ page: D, name: 'Stale note: drift direction', formula: 'dash.stale.driftUpIncluded ("add") when Σ delta > 0, driftDownIncluded ("take off") when < 0', kind: 'count',
      pageValue: absent ? Math.sign(W.driftSum) : word, pageSource: absent ? 'not rendered — nothing stale, or drift under R1' : (f ? `${f.address}: "…${own.slice(-40)}"` : 'no drift note'),
      globalValue: Math.sign(W.driftSum), globalSource: 'sign of bookFigures().drift.drift', tol: 0,
      note: 'reads the English wording; another interface language reports unverified rather than guessing' });
  }
  /* Drill-through: tap a wedge, a legend row or a hero tile, land on
     Transactions, and the rows listed are the figure you tapped. Clicked by
     drillThrough() above, the way the page wires it. Excluded rows are listed
     on purpose (CONTEXT.md: nothing silently disappears) and are out of the
     figure, so they are not summed. A running period can list rows dated after
     today that the figure (closed at today) has not reached; such a difference
     is a FAIL that names the rows, because the reader sees a list that does not
     add up. */
  {
    const drill = (C.byView[D] || {}).drill;
    const push = (o) => C.checks.push({ page: D, formula: '', pageValue: null, globalValue: null, delta: null, why: [], kind: 'count', note: '', ...o });
    if (!drill || drill.error) {
      push({ name: 'Drill-through: exercised', pageSource: drill ? drill.error : 'the Dashboard did not render, so nothing was clicked', globalSource: 'harvestPages → drillThrough()', status: 'unverified' });
    } else {
      const laterNote = w => (w.after.count ? `${w.after.count} listed row(s) dated after ${drill.asOf} (${money(-w.after.sum)}) are not in a figure that closes at ${drill.asOf}` : '');
      const named = drill.wedges.map(w => w.name);
      const want = F.split.slice(0, named.length).map(r => r.cat);
      push({ name: 'Drill-through: every legend row is a split row, in order', formula: 'the clickable rows are the top of periodFigures.split',
        pageValue: named.length, globalValue: F.split.length ? Math.min(F.split.length, Math.max(named.length, 1)) : 0, kind: 'count',
        pageSource: `${named.length} legend link(s): ${named.join(' | ')}`, globalSource: `split: ${want.join(' | ')}`,
        status: named.length && JSON.stringify(named) === JSON.stringify(want) || (!named.length && !F.split.length) ? 'pass' : 'fail' });
      for (const w of drill.wedges) {
        const row = F.split.find(r => r.cat === w.name);
        if (!row) { push({ name: `Drill-through: wedge "${w.name}"`, pageSource: `legend row "${w.name}" has no split row`, globalSource: 'periodFigures.split', status: 'fail' }); continue; }
        if (w.selected !== w.name) push({ name: `Drill-through: wedge "${w.name}" selects its category`, pageValue: null, pageSource: `Transactions category filter reads "${w.selected}"`, globalSource: `"${w.name}"`, status: 'fail' });
        C.add({ page: D, name: `Drill-through: wedge "${w.name}" lists rows that sum to it`, formula: 'Σ counted rows listed on Transactions after tapping the wedge = the wedge (net outflow of the category)',
          pageValue: -w.sum, pageSource: `${w.count} counted row(s) listed (${w.excludedListed} excluded shown, ${w.hiddenOutside} outside the budget hidden)`,
          globalValue: row.amount, globalSource: 'periodFigures.split[].amount', kind: 'money', note: laterNote(w) });
        const last = C.checks[C.checks.length - 1];
        if (last.status === 'fail' && w.after.count && near(last.delta, -w.after.sum, 0.011)) last.why.push('rows dated after today are listed but not yet in the figure');
      }
      const tileWant = drill.expectedTiles;
      push({ name: 'Drill-through: hero tiles drawn exactly when their counts are above zero', formula: 'Uncategorised when periodSummary.uncategorised > 0; Missing categories when unknown.count > 0',
        pageValue: drill.tiles.length, globalValue: tileWant.length, pageSource: `${drill.tiles.length} tile button(s)`, globalSource: `expected: ${tileWant.join(', ') || 'none'}`,
        status: drill.tiles.length === tileWant.length ? 'pass' : 'fail' });
      for (const t of drill.tiles) {
        if (t.kind === 'uncategorised') {
          if (t.selected !== '__none__') push({ name: 'Drill-through: Uncategorised tile selects Uncategorised', pageSource: `filter reads "${t.selected}"`, globalSource: '__none__', status: 'fail' });
          C.add({ page: D, name: 'Drill-through: Uncategorised tile lists as many counted rows as it says', formula: 'periodSummary.uncategorised = counted rows listed', kind: 'count', tol: 0,
            pageValue: t.count, pageSource: `${t.count} counted row(s) listed (${t.hiddenOutside} outside the budget hidden)`, globalValue: S.uncategorised, globalSource: 'periodSummary.uncategorised',
            note: t.after.count ? `${t.after.count} of the listed rows are dated after ${drill.asOf}` : '' });
        } else if (t.kind === 'missing') {
          if (t.selected !== '__missing__') push({ name: 'Drill-through: Missing categories tile selects its option', pageSource: `filter reads "${t.selected}"`, globalSource: '__missing__', status: 'fail' });
          C.add({ page: D, name: 'Drill-through: Missing categories tile lists as many counted rows as it says', formula: 'periodSummary.unknown.count = counted rows listed', kind: 'count', tol: 0,
            pageValue: t.count, pageSource: `${t.count} counted row(s) listed (${t.hiddenOutside} outside the budget hidden)`, globalValue: S.unknown && S.unknown.count, globalSource: 'periodSummary.unknown.count',
            note: t.after.count ? `${t.after.count} of the listed rows are dated after ${drill.asOf}` : '' });
        }
      }
    }
  }
  /* The health card: three figures off healthSnapshot(), now the fact lines of the
     Emergency cover row (button.health-row[0]) and the Saving row ([1]) — the card
     is a score slab plus one row per pillar since the Nov 2026 redesign. */
  dom({ page: D, name: 'Health: emergency fund set aside', formula: 'resolveEarmarks(home accounts).total',
    re: /^healthBody\/.*button\.health-row\[0\]\//, globalValue: G.health.earmarks.total, globalSource: 'healthSnapshot().earmarks.total' });
  dom({ page: D, name: 'Health: months of essentials covered', formula: 'earmarks.total / monthlyEssential', kind: 'number',
    re: /^healthBody\/.*button\.health-row\[0\]\//, globalValue: G.health.metrics.months, globalSource: 'healthSnapshot().metrics.months', note: 'printed to one decimal' });
  dom({ page: D, name: 'Health: income saved on average', formula: 'monthlySavings / monthlyIncome over the trailing six periods', kind: 'percent',
    re: /^healthBody\/.*button\.health-row\[1\]\//, globalValue: isNum(G.health.metrics.savingsRate) ? G.health.metrics.savingsRate * 100 : null, globalSource: 'metrics.savingsRate' });
  dom({ page: D, name: 'Health: saved per month', formula: 'monthlySavings',
    re: /^healthBody\/.*button\.health-row\[1\]\//, globalValue: G.health.metrics.monthlySavings, globalSource: 'metrics.monthlySavings' });
  /* The what's-left card is a projection over commitments (committed.js), not
     a lens over rows; its own arithmetic is checked, and its cash figure is
     shown beside the implied bank balances it is a subset of. */
  {
    /* Every term by name. The strip is three to five tiles — the earmark and
       card terms are each conditional — and `left-op` separators are siblings
       too, so indexing tiles positionally read "still committed" as "actually
       free" the moment a household had an earmarked fund. The identity the
       card actually prints is cash − earmarked − committed − cardDue = free,
       not cash − committed; the old check's name was wrong as well as its
       addresses. A short household prints @left-short, and it is the same
       identity with the sign the label already carries. */
    const cash = C.fig(D, /^leftBody\/@left-cash$/);
    const earmarked = C.fig(D, /^leftBody\/@left-earmarked$/);
    const committed = C.fig(D, /^leftBody\/@left-committed$/);
    const cardDue = C.fig(D, /^leftBody\/@left-card$/);
    const freeFig = C.fig(D, /^leftBody\/@left-free$/);
    const shortFig = C.fig(D, /^leftBody\/@left-short$/);
    const free = freeFig || shortFig;
    const term = f => (f ? figValue(f) : 0);
    /* Absence is a reading, not a skip. This whole block used to sit behind
       `if (cash)`, so a card that failed to render passed every check by not
       being there. dashboard.js renderLeft() has two rules for not drawing the
       chain, and both are checked here:
         - the period is not the one you are in (S.period !== currentPeriod()):
           the card prints its "only reads true for the period you are in"
           sentence and no figure, so a figure would be the defect;
         - the current period, but nothing to say (`nothing`: no confirmed cash,
           nothing scheduled, nothing owed, no other currency): the card hides.
           cashKnown is "at least one in-budget, dated account with a positive
           implied balance", which is G.cash.counted, so a card that is absent
           while that list is not empty is a defect. What the checker cannot see
           (services, debts and card commitments with no counted cash) is named
           in the pass, not assumed away. */
    const isCurrent = G.meta.period === G.meta.currentPeriod;
    const leftFigs = C.figs(D, /^leftBody\//, 'money').length + C.figs(D, /^leftBody\//, 'number').length;
    {
      let status, pageSource, globalSource;
      if (!isCurrent) {
        status = cash || freeFig || shortFig ? 'fail' : 'pass';
        pageSource = status === 'pass' ? 'card carries no figure (it prints its "only for the period you are in" sentence)' : `a what's-left figure IS drawn at ${(cash || free).address}`;
        globalSource = `period ${G.meta.period} is not the current period (${G.meta.currentPeriod}); the page draws the card only for the current one (dashboard.js renderLeft)`;
      } else if (cash) {
        status = 'pass'; pageSource = cash.address;
        globalSource = 'current period: the card renders';
      } else if (G.cash.counted.length) {
        status = 'fail';
        pageSource = `NOT RENDERED - no @left-cash figure (${leftFigs} figures under leftBody)`;
        globalSource = `current period and ${G.cash.counted.length} counted account(s) (${G.cash.counted.join(', ')}): cashKnown is true, so the card must draw`;
      } else {
        status = 'pass'; pageSource = 'not rendered - the card hides itself when it has nothing to say';
        globalSource = 'current period, no counted cash (no in-budget dated account holds a positive balance); a card with only commitments to show is outside what this checker can see';
      }
      C.checks.push({ page: D, name: "What's left: the card renders when it should", formula: 'renderLeft(): drawn for the current period when cash is known, and only then',
        pageValue: null, pageSource, globalValue: null, globalSource, status, delta: null, why: [], kind: 'count', note: '' });
    }
    if (cash && !free) C.checks.push({ page: D, name: "What's left: the free (or short) tile is drawn", formula: 'the card always ends in = free or = short',
      pageValue: null, pageSource: 'cash tile drawn, but neither @left-free nor @left-short', globalValue: null, globalSource: 'renderLeft() appends one of them after the cash tile',
      status: 'fail', delta: null, why: [], kind: 'count', note: '' });
    if (cash && free) C.add({
      page: D, name: "What's left: free = cash − earmarked − committed − card",
      formula: 'the equation the card prints, term by term',
      pageValue: shortFig ? -figValue(shortFig) : figValue(free), pageSource: free.address,
      globalValue: term(cash) - term(earmarked) - term(committed) - term(cardDue),
      globalSource: 'cash − earmarked − committed − cardDue, as the card prints them', tol: 1.01 });
    /* cashOnHand() (committed.js) counts the implied balance of every in-budget,
       home-currency account with a balance date, when positive — pool accounts
       INCLUDED. So the oracle is G.cash.oracle, spelled that way, and the two
       must AGREE. The old oracle summed every non-pool TYPE regardless of
       `budget:`, and its formula text said "confirmed" and "non-pool", neither
       of which the app does; it reported an `info` difference on a household
       where nothing differed. */
    if (cash) C.add({ page: D, name: "What's left: cash in your accounts = cash on hand", formula: 'cashOnHand(): Σ positive implied balance of in-budget, home-currency accounts that carry a balance date (pool accounts included)', pageValue: figValue(cash), pageSource: cash.address,
      globalValue: G.cash.oracle, globalSource: `Σ implied over ${G.cash.counted.length} account(s): ${G.cash.counted.join(', ') || 'none'}`,
      /* Printed to the whole currency unit, and the recorded raw value is the
         view's already-rounded operand — so cents cannot be asked of it. On a
         real vault the tile read a whole-unit figure against an implied balance
         with cents and failed by pure rounding. */
      tol: Math.max(figTol(cash), 0.51) });
    /* What that rule leaves out on purpose, NAMED on the card (2026-09-29 audit,
       Ruan's decision): "N accounts outside the budget not counted (R X)". It
       used to be an `info` row comparing the cash figure to itself plus the
       held-out money - a tautology that could not fail. Now the sentence is a
       figure like any other: the amount and the count it prints are compared to
       the checker's own reading of the same scope (G.cash.heldOut), and a sentence
       that is missing while an account is held out is a FAIL. With nothing held
       out the page prints nothing, which is a pass. Gated on the cash figure
       being on the card at all, as every check in this block is: on a period
       other than the one you are in the card prints its "only reads true for
       the period you are in" sentence instead of any of these. */
    if (cash) dom({ page: D, name: "What's left: accounts outside the budget - amount", formula: 'Σ implied balance of the everyday (non-pool), home-currency, dated, readable `budget: false` accounts with money in them - the sentence under the card',
      re: /^leftBody\/@left-outside$/, globalValue: G.cash.heldOut.reduce((t, x) => t + x.amount, 0),
      globalSource: G.cash.heldOut.length ? G.cash.heldOut.map(x => `${x.name} (${money(x.amount)})`).join(' + ') : 'no everyday budget:false account holds money',
      renderedFrom: 0.005,
      note: G.cash.heldOut.length ? `held out on purpose: ${G.cash.heldOut.map(x => x.name).join(', ')}` : '' });
    if (cash) dom({ page: D, name: "What's left: accounts outside the budget - count", formula: 'how many accounts that is',
      re: /^leftBody\/@left-outside$/, kind: 'number', globalValue: G.cash.heldOut.length,
      globalSource: 'accounts held out', renderedFrom: 1 });
  }

  /* ---- budget page ---------------------------------------------------- */
  const BP = 'budgets';
  column({ page: BP, name: 'Actual column = budgetVsActualRows', formula: 'the same rows the Dashboard table draws; the Budget page draws EVERY category, so extra 0,00 cells are allowed',
    re: /^budTable\/tbody\/tr(?:\.bud-has-pace)?(?:\[\d+\])?\/td\.num\[3\]$/, seam: F.rows.map(r => r.actual), globalSource: 'periodFigures.rows[].actual', allowExtraZero: true });
  column({ page: BP, name: 'Remaining column = rows (overspend printed as a magnitude)', formula: 'budgetRowStatus.remaining; "over by R X" prints −remaining where the Dashboard prints the signed figure — same number, opposite sign on the two pages',
    re: /^budTable\/tbody\/tr(?:\.bud-has-pace)?(?:\[\d+\])?\/td\.num\[2\]\/div\.bud-amt-wrap\/div\.bud-remaining$/, seam: drawnBudgetPage, globalSource: 'periodFigures.rows[].remaining, sign folded for over rows', allowExtraZero: true });
  /* |Money left| as its card prints it - see the check below. */
  const moneyLeftPrinted = (() => {
    if (G.moneyLeft.oracle == null) return null;
    const exact = Math.round(Math.abs(G.moneyLeft.oracle) * 100) / 100;
    return Math.round(exact) || exact;
  })();
  /* The totals strip, drawn twice (top and bottom) from one set of operands. */
  for (const strip of ['budTotalsTop', 'budTotalsBottom']) {
    /* Kept for any tile that has not earned a name yet; every check below
       addresses a data-fig instead, because the unallocated tile is omitted on
       a running period with no income row and every index after it moved. */
    const at = (i, cls) => new RegExp(`^${strip}/div\\.bud-total\\[${i}\\]/div\\.${cls}`);
    dom({ page: BP, name: `${strip}: total income (budgeted)`, formula: 'budgetTotals(p).income', re: new RegExp(`^${strip}/@bud-income$`), globalValue: B.income, globalSource: 'budgetTotals.income' });
    dom({ page: BP, name: `${strip}: income received so far`, formula: 'periodSummary.income', re: new RegExp(`^${strip}/@bud-income-note$`), globalValue: S.income, globalSource: 'periodSummary.income' });
    dom({ page: BP, name: `${strip}: total budgeted (whole plan)`, formula: 'budgetTotals.spend + setAside', re: new RegExp(`^${strip}/@bud-budgeted$`), globalValue: F.planTotal, globalSource: 'whole plan' });
    dom({ page: BP, name: `${strip}: % of budgeted income`, formula: 'whole plan / budget income', kind: 'percent', re: new RegExp(`^${strip}/@bud-budgeted-note$`), globalValue: F.allocated == null ? null : F.allocated * 100, globalSource: 'allocated share' });
    /* The tile prints a MAGNITUDE and its label carries the direction
       ("Left to budget" / "Over-budgeted"), so it is compared to |unallocated|
       off the registered seam. Named, too: this tile is omitted entirely on a
       running period with no income row, which silently shifted every index
       after it. */
    /* The difference of the Income and Budgeted tiles AS PRINTED since the
       2026-10-20 audit (D2-01, figures.js printedRemainder): to the cent only
       when that difference is 0 and the true one is not. */
    {
      const { printedRemainder } = require('../src/figures');
      const p = F.plan;
      const rem = p && p.unallocated != null ? printedRemainder(p.unallocatedBase, p.total) : null;
      /* Now the first line under Total budgeted ("R 32 left to allocate" /
         "R 120 over-allocated" / "Fully allocated"): the sentence prints the
         magnitude, and "Fully allocated" prints none — absent by design at 0. */
      dom({ page: BP, name: `${strip}: unallocated (left to allocate / over-allocated)`, formula: '|printed income − printed whole plan| (printedRemainder)',
        re: new RegExp(`^${strip}/@bud-unallocated$`),
        globalValue: rem ? Math.abs(rem.value) : null, globalSource: '|printedRemainder(plan.unallocatedBase, plan.total)|',
        renderedFrom: 0.005 });
    }
    /* Money left. The tile prints a MAGNITUDE (the label flips to "Over by"),
       so it is compared to |figure|; no figure is drawn when there is no
       counted transaction account (the seam is null then).

       And to |figure| AS THE CARD PRINTS IT: whole rand, or cents when whole
       rand would read R 0 (money-left.js printedMoneyLeft, spelled again here).
       The card rounds before it formats, so the harvested raw value is already
       whole and figTol() rightly asks it for the cent; holding it to the
       unrounded sum failed every balance with cents in it, on a page that was
       right (22 Dec 2026). The unrounded figure keeps its own cent-exact check:
       "Money left (money-left.js) = independent reading", above. */
    dom({ page: BP, name: `${strip}: money left`, formula: 'Σ live transaction accounts − Σ owed on credit cards (in budget, home currency, readable)',
      re: new RegExp(`^${strip}/@bud-money-left$`),
      globalValue: moneyLeftPrinted,
      globalSource: `${G.moneyLeft.accounts.join(' + ') || 'no transaction account'}${G.moneyLeft.cards.length ? ` − owed on ${G.moneyLeft.cards.join(', ')}` : ''}`,
      renderedFrom: 0 });
    dom({ page: BP, name: `${strip}: total spent`, formula: 'budgetUsed(p).spent', re: new RegExp(`^${strip}/@bud-spent$`), globalValue: U.spent, globalSource: 'budgetUsed.spent' });
    dom({ page: BP, name: `${strip}: % of budget used`, formula: 'budgetUsed(p).used', kind: 'percent', re: new RegExp(`^${strip}/@bud-note-spent$`), globalValue: U.used == null ? null : U.used * 100, globalSource: 'budgetUsed.used' });
    /* RESTORED (ISSUE 96). This used to compare the Budget strip's gap
       against `periodFigures.gap.notShown` — the DONUT's gap, over a
       different row population (categorySpendRows includes a category with
       no .md file; the strip's draft never seeds one) — and was withdrawn
       because there was nothing correct to compare the strip's own gap to.
       views/budgets.js's budgetSpendGap() is that seam now (money-flow.js's
       budgetStripGap, ADR-0007), so the check reads it instead. Each figure
       is its own data-fig and, like the tile's other fragments, omitted
       (never printed as R 0,00) below R1 — so a fixture with no such gap
       reads `unverified` here, not `pass`. */
    dom({ page: BP, name: `${strip}: uncategorised / unknown-name note`, formula: 'budgetSpendGap().uncat',
      re: new RegExp(`^${strip}/@bud-note-uncat$`), globalValue: F.stripGap.uncat, globalSource: 'budgetSpendGap().uncat',
      /* budgets.js: `if (gapUncat >= 1) addPart(...)`. */
      renderedFrom: 1 });
    /* "R X in refunds not taken off this figure" names every refund, in full,
       since the 2026-10-20 audit (M1-02): periodSummary().refunds. It named
       the strip's own gap until then, which floors each category at zero. */
    dom({ page: BP, name: `${strip}: refunds not taken off note`, formula: 'periodSummary().refunds',
      re: new RegExp(`^${strip}/@bud-note-netted$`), globalValue: S.refunds, globalSource: 'periodSummary().refunds',
      renderedFrom: 1 });
    /* Both figures live in ONE named fragment ("R2 000 set aside, R1 000 moved
       so far"), so they are index 0 and 1 WITHIN it — stable however many other
       fragments the note carries. Addressed by ordinal across the whole note
       before, which is why both were passing by coincidence. */
    const setAsideNote = new RegExp(`^${strip}/@bud-note-setaside$`);
    /* The sentence is drawn when the PLAN holds a set-aside (budgets.js, since
       the 7 Oct 2026 audit's REPORT-3 — it used to be the set-aside SPENT), and
       the moved-to-funds figure rides inside it — so ITS gate is the plan's
       set-aside, not itself: a household that moved money to a fund without
       planning any set-aside has a moved figure and, correctly, no sentence. */
    /* The note reads "R {moved} of R {setAside} saved so far" (1.49.1): moved is
       the first figure, the plan's set-aside the second. */
    dom({ page: BP, name: `${strip}: set-aside note`, formula: 'planFigures(p).setAside', re: setAsideNote, globalValue: B.setAside, globalSource: 'budgetTotals.setAside (the plan)', index: 1, renderedFrom: 0.005 });
    dom({ page: BP, name: `${strip}: moved to funds`, formula: 'movedToFunds(p)', re: setAsideNote, globalValue: G.moved, globalSource: 'movedToFunds(p)', index: 0, renderedFrom: 0.005, renderedWhen: B.setAside });
  }

  /* ---- score ---------------------------------------------------------- */
  const SC = 'score';
  /* score.js buildFlow() is anchored to currentPeriod(), not the selected
     period, so these compare against THAT period's snapshot (G.figures.current).
     They compared against the selected period's before, which is the same
     number only when the selection is the running period — pick September on
     the fifth of October and the page (correctly) still said October while the
     check said September. Every figure is addressed by its data-fig name: the
     chip rows are conditional (allocated, budget used), so a row's position
     moves with the household. */
  const CU = F.current;
  dom({ page: SC, name: 'Flow: income in', formula: 'periodSummary(currentPeriod).income',
    re: /\/@score-flow-in$/, globalValue: CU.income, globalSource: `periodFigures(currentPeriod ${CU.period}).summary.income` });
  /* "Spending budget" is the spend envelopes, the denominator of the "Budget
     used" printed under it; the whole plan is its own row, "Total budgeted",
     beside the share of income it is (2026-10-07, audit L2a-02). This check
     passed the whole plan under the spending-budget label until then — the
     instrument agreeing with the screen about the wrong figure. */
  dom({ page: SC, name: 'Budget chip: budgeted (spending budget)', formula: 'budgetTotals(currentPeriod).spend',
    re: /\/@score-budgeted$/, globalValue: CU.budgetSpend, globalSource: `budgetTotals(currentPeriod ${CU.period}).spend` });
  dom({ page: SC, name: 'Budget chip: total budgeted (whole plan)', formula: 'budgetTotals(currentPeriod).spend + setAside',
    re: /\/@score-whole-plan$/, globalValue: CU.budgeted, globalSource: `budgetTotals(currentPeriod ${CU.period})` });
  dom({ page: SC, name: 'Budget chip: allocated of income', formula: 'periodFigures(currentPeriod).plan.allocated', kind: 'percent',
    re: /\/@score-allocated$/, globalValue: CU.allocated == null ? null : CU.allocated * 100, globalSource: 'plan.allocated (allocatedShare)', renderedFrom: 0 });
  dom({ page: SC, name: 'Budget chip: spent', formula: 'budgetUsed(currentPeriod).spent',
    re: /\/@score-spent$/, globalValue: CU.spent, globalSource: `budgetUsed(currentPeriod ${CU.period}).spent` });
  dom({ page: SC, name: 'Budget chip: budget used', formula: 'budgetUsed(currentPeriod).used', kind: 'percent',
    re: /\/@score-used$/, globalValue: CU.used == null ? null : CU.used * 100, globalSource: `budgetUsed(currentPeriod ${CU.period}).used`, renderedFrom: 0 });
  /* The ring legend, one row per pillar, every figure off healthSnapshot(). */
  const H = G.health.metrics;
  /* The legend draws one row per pillar the score LIVES on (money-flow.js
     railSegments: PILLARS' declaration order, a pillar missing from
     breakdown.pillars skipped), so a row's index is its rank among the live
     pillars, not a constant. These were 0..4, and on a vault with no
     emergency fund flagged (health-math `months` null, so `reserves` is
     unmeasured and left out) every row moved up one: the saving checks read
     the debt row, the spending checks found nothing, net worth found nothing
     — four FAILs made by the checker (Susan Vault, 2026-11-04). */
  const livePillars = new Set(((G.health.breakdown && G.health.breakdown.pillars) || []).map(p => p.key));
  const ringKeys = PILLARS.map(p => p.key).filter(k => livePillars.has(k));
  const ringAt = k => ringKeys.indexOf(k);
  const ring = k => new RegExp(`score-ring-legend\\[\\d+\\]/button\\.score-ring-row\\[${ringAt(k)}\\]/`);
  /* A pillar the ring leaves out is only right when health-math could measure
     none of it. Its figure checks are then moot; one check stands for them. */
  const PILLAR_MEASURES = { reserves: ['months'], saving: ['savingsRate'], debt: ['interestShare', 'instalmentShare'],
    spending: ['fixedShare', 'consumptionShare', 'budgetUsed'], wealth: ['netWorthMultiple'] };
  for (const { key } of PILLARS) {
    if (livePillars.has(key)) {
      /* And the row really is that pillar: its "out of" points are the ones the
         breakdown allots it (score-ring-row-pts: earned, then max). */
      const p = G.health.breakdown.pillars.find(x => x.key === key);
      const pts = C.figs(SC, new RegExp(`score-ring-legend\\[\\d+\\]/button\\.score-ring-row\\[${ringAt(key)}\\]/span\\.score-ring-row-pts`), 'number');
      C.add({ page: SC, name: `Ring: row ${ringAt(key)} is the ${key} pillar (points out of)`, formula: 'breakdown pillar shownMax at its railSegments rank', kind: 'count',
        pageValue: pts[1] ? figValue(pts[1]) : null, pageSource: pts[1] ? pts[1].address : 'no points figure', globalValue: p.shownMax, globalSource: `breakdown.${key}.shownMax`, tol: 0 });
      continue;
    }
    const known = (PILLAR_MEASURES[key] || []).filter(m => isNum(H[m]));
    C.checks.push({ page: SC, name: `Ring: ${key} pillar left out`, formula: `a pillar is drawn when health-math measures any of ${(PILLAR_MEASURES[key] || []).join(', ')}`, kind: 'count',
      pageValue: null, pageSource: 'no row drawn', globalValue: known.length, globalSource: known.length ? `measured: ${known.join(', ')}` : 'none of its measures is known',
      status: known.length ? 'fail' : 'pass', delta: null, why: [], note: '' });
  }
  const ringDom = (key, opts) => { if (livePillars.has(key)) dom({ ...opts, re: ring(key) }); };
  ringDom('reserves', { page: SC, name: 'Ring: emergency fund set aside', formula: 'resolveEarmarks(home accounts).total', globalValue: G.health.earmarks.total, globalSource: 'earmarks.total', index: 0 });
  ringDom('reserves', { page: SC, name: 'Ring: essentials per month', formula: 'monthlyEssential (HOUSEHOLD lens essential spend, six-period average)', globalValue: H.monthlyEssential, globalSource: 'metrics.monthlyEssential', index: 1 });
  ringDom('saving', { page: SC, name: 'Ring: % of income saved', formula: 'savingsRate', kind: 'percent', globalValue: isNum(H.savingsRate) ? H.savingsRate * 100 : null, globalSource: 'metrics.savingsRate' });
  ringDom('saving', { page: SC, name: 'Ring: saved per month', formula: 'monthlySavings', globalValue: H.monthlySavings, globalSource: 'metrics.monthlySavings' });
  /* score.js whereYouAre('debt') prints nothing when interestShare is null (a
     debt-free household still scores the pillar), so a null seam beside no
     figure is the page agreeing. */
  ringDom('debt', { page: SC, name: 'Ring: % of income to interest', formula: 'interestShare', kind: 'percent', globalValue: isNum(H.interestShare) ? H.interestShare * 100 : null, globalSource: 'metrics.interestShare', renderedFrom: 0 });
  /* The spending pillar's row is ONE sentence of up to three percentages, each
     conditional on its own measure being known (score.js scoreNow, key
     'spending': fixed bills, living costs, budget used — in that order, a bit
     dropped when its metric is null). So a figure's ordinal is its rank among
     the measures that are PRESENT, not a constant. These were index 0/1/2, and
     on a household with no fixed-bill category the row reads "45% living costs
     · 78% budget used": the living-costs check then took index 1 and compared
     the BUDGET-USED percent to consumptionShare (page 78, global 45.17 — a
     disagreement made entirely by the checker). `spendingBits` is the same
     presence rule, read off the same metrics. */
  const spendingBits = [['fixed', H.fixedShare], ['living', H.consumptionShare], ['budget', H.budgetUsed]].filter(([, v]) => isNum(v)).map(([k]) => k);
  const spendingAt = k => spendingBits.indexOf(k);
  /* The "now" sentence only — the row's "how" prose sits in the same button and
     can carry a percentage of its own. */
  const spendingNow = new RegExp(`score-ring-legend\\[\\d+\\]/button\\.score-ring-row\\[${ringAt('spending')}\\]/span\\.score-ring-row-body\\[\\d+\\]/span\\.score-ring-row-now`);
  const spendingDom = (name, formula, k, v, src) => dom({ page: SC, name, formula, kind: 'percent', re: spendingNow,
    /* Absent measure: nothing to find, and nothing to compare. score.js scoreNow
       drops a bit whose metric is null, so a null seam beside no figure is the
       page saying what the seam says (a PASS, via renderedFrom); a non-null seam
       with no figure to find is a FAIL. Index -1 finds no figure. */
    index: spendingAt(k), globalValue: isNum(v) ? v * 100 : null, globalSource: src, renderedFrom: 0 });
  spendingDom('Ring: fixed bills % of income', 'fixedShare', 'fixed', H.fixedShare, 'metrics.fixedShare');
  spendingDom('Ring: living costs % of income', 'consumptionShare', 'living', H.consumptionShare, 'metrics.consumptionShare');
  spendingDom('Ring: budget used (six-period average)', 'metrics.budgetUsed', 'budget', H.budgetUsed, 'metrics.budgetUsed');
  {
    /* And the presence rule itself: the row prints exactly one percentage per
       known measure. A fourth figure, or one too few, means a bit was added or
       dropped on one side only — the state the ordinal above cannot see. */
    const printed = C.figs(SC, spendingNow, 'percent').length;
    C.add({ page: SC, name: 'Ring: spending row prints one percentage per known measure', formula: 'fixedShare, consumptionShare, budgetUsed — each only when non-null', kind: 'count',
      pageValue: printed, pageSource: `${printed} percentages in the spending row`, globalValue: spendingBits.length, globalSource: `known measures: ${spendingBits.join(', ') || 'none'}`, tol: 0 });
  }
  ringDom('wealth', { page: SC, name: 'Ring: net worth', formula: 'healthSnapshot → worth(impliedAccounts…).net', globalValue: W.implied.net, globalSource: 'worth().net' });
  {
    /* Two "budget used" readings on one screen, by two documented rules. */
    const chip = C.fig(SC, /\/@score-used$/, 'percent');
    if (!isNum(H.budgetUsed)) C.checks.push({ page: SC, name: 'Budget chip "budget used" (this period) vs ring (six-period average)', formula: 'budgetUsed(p).used vs healthMetrics.budgetUsed — same numerator rule, different window', kind: 'percent',
      pageValue: figValue(chip), pageSource: chip ? chip.address : 'no chip', globalValue: null, globalSource: 'metrics.budgetUsed is null (no completed period with a budget to average), so the ring prints no such figure and there is nothing to set the chip against',
      status: 'pass', delta: null, why: [], note: 'the chip itself is checked by "Budget chip: budget used"' });
    else C.add({ page: SC, name: 'Budget chip "budget used" (this period) vs ring (six-period average)', formula: 'budgetUsed(p).used vs healthMetrics.budgetUsed — same numerator rule, different window', kind: 'percent',
      pageValue: figValue(chip), pageSource: chip ? chip.address : 'no chip', globalValue: isNum(H.budgetUsed) ? H.budgetUsed * 100 : null, globalSource: 'metrics.budgetUsed × 100', tol: 0.51, expectDiff: true });
  }

  /* ---- transactions ---------------------------------------------------- */
  const T = 'transactions';
  {
    /* A row amount prints as a FLOW since the 20 Oct 2026 audit (D2-04):
       "−R 50,00" / "+R 410,00", the sign the cell's own text ahead of the
       figure's span (views/transactions.js amountCell), so ::first-letter can
       still mute the symbol. The figure is therefore td.num[4]/span.tx-amt,
       harvested as a MAGNITUDE (formatSigned formats the digits of |v|), and
       its sign is read off the cell — the figure's parent, whose text is the
       whole "−R 50,00". */
    const cells = C.figs(T, /^txTable\/tbody\/tr(?:\[\d+\])?\/td\.num\[4\]\/span\.tx-amt$/, 'money');
    const txSigned = f => {
      const v = figValue(f);
      if (!isNum(v)) return v;
      return /^\s*\u2212/.test(readable((f.context && f.context.parent) || '')) ? -Math.abs(v) : Math.abs(v);
    };
    const shown = cells.length, total = G.oracle.whole.all.rows, mine = G.txPage;
    /* transactions.js `const PAGE = 100`: the table draws that many rows and a
       "Show more" for the rest. tests/reconcile-checker-fixes.test.cjs pins this
       constant against the source, so it cannot drift silently. */
    const WINDOW = 100;
    C.add({ page: T, name: 'Rows selected = rows in period', formula: "the page's own filteredRows() (before its window) against the raw rows in the period", kind: 'count',
      pageValue: mine.length, pageSource: "ctx.filteredRows().rows — the page's own selection", globalValue: total, globalSource: 'raw rows in period (this script)', tol: 0 });
    /* This compared the rendered rows to ALL the rows in the period, so a period
       past 100 rows ("100 of 108 rows" + Show more) failed on the very window
       the page announces, and the sum check under it was skipped — the one
       check that says the rendered amounts are the right ones. It compares
       against the window now, so it runs on every household. */
    const windowSize = Math.min(mine.length, WINDOW);
    C.add({ page: T, name: 'Rows rendered = rows in the window', formula: 'min(filteredRows().length, PAGE); the table windows to PAGE rows and says so', kind: 'count',
      pageValue: shown, pageSource: `${shown} amount cells in txTable`, globalValue: windowSize, globalSource: `min(${mine.length} selected rows, ${WINDOW})`, tol: 0,
      note: mine.length > WINDOW ? `windowed: ${shown} of ${mine.length} rows shown, the rest behind "Show more"` : '' });
    C.add({ page: T, name: 'Σ rendered amounts = Σ the window of filteredRows()', formula: 'the rows the table drew are the first PAGE rows the page selected, and their amounts add up',
      pageValue: cells.reduce((t, f) => t + (txSigned(f) || 0), 0), pageSource: `Σ ${shown} txTable amounts`,
      globalValue: mine.slice(0, windowSize).reduce((t, v) => t + v, 0), globalSource: `Σ first ${windowSize} of filteredRows()` });
    if (mine.length <= WINDOW) {
      C.add({ page: T, name: 'Σ rendered amounts = Σ raw rows', formula: 'every row, excluded and split parents included (unwindowed: the whole period is on screen)',
        pageValue: cells.reduce((t, f) => t + (txSigned(f) || 0), 0), pageSource: 'Σ txTable amounts', globalValue: G.oracle.whole.all.sum, globalSource: 'oracle Σ amount' });
    }
  }

  /* ---- savings -------------------------------------------------------- */
  const V = 'savings';
  dom({ page: V, name: 'KPI: net worth', formula: 'worth(impliedAccounts…).net', re: /^savingsKpis\/div\.mini\[0\]\/div\.v/, globalValue: W.implied.net, globalSource: 'worth().net' });
  /* IMPLIED since the 2026-11-11 audit (task 7): the two KPIs lead with the
     stated balance rolled through the transactions since, like the Dashboard
     tile and the Accounts page (discussion #124), and print what the stated
     balances read beneath. Until then both were checked against Σ STATED and
     were expected to DIFFER from the chart segment under them. */
  dom({ page: V, name: 'KPI "Savings" (implied balances)', formula: 'Σ implied balance of savings-type home accounts (views/savings.js reads bookFigures().balances.implied.byType)', re: /^savingsKpis\/div\.mini\[1\]\/div\.v/, globalValue: W.byTypeImplied.savings || 0, globalSource: 'Σ implied, type savings' });
  dom({ page: V, name: 'KPI "Investments" (implied balances)', formula: 'Σ implied balance of investment-type home accounts', re: /^savingsKpis\/div\.mini\[2\]\/div\.v/, globalValue: W.byTypeImplied.investment || 0, globalSource: 'Σ implied, type investment' });
  /* The chart is TWO partitions, and neither of its bar totals is the net.
     This read the OWNED bar's total and compared it to worth().net, so it was
     always short by exactly the liabilities — which is the definition of net,
     not a disagreement. Each bar is now checked against its own total, and the
     net is checked as the identity between them. */
  dom({ page: V, name: 'Worth chart: "What you own" total', formula: 'worth().assets', re: /^savingsWorth\/@worth-owned-total$/, globalValue: W.implied.assets, globalSource: 'worth().assets' });
  dom({ page: V, name: 'Worth chart: "What you owe" total', formula: 'worth().liabilities', re: /^savingsWorth\/@worth-owed-total$/, globalValue: W.implied.liabilities, globalSource: 'worth().liabilities' });
  {
    const owned = C.fig(V, /^savingsWorth\/@worth-owned-total$/);
    const owed = C.fig(V, /^savingsWorth\/@worth-owed-total$/);
    if (owned) C.add({ page: V, name: 'Worth chart: own − owe = net worth', formula: 'the two bars the chart prints, subtracted', kind: 'money',
      pageValue: figValue(owned) - (owed ? figValue(owed) : 0), pageSource: 'owned bar − owed bar',
      globalValue: W.implied.net, globalSource: 'worth().net' });
  }
  {
    /* The old selector required an UNINDEXED band `g` and an INDEXED segment,
       which together describe exactly one shape: a vault with one bar and two
       or more segments in it — i.e. a household with no debts. Anywhere else it
       matched nothing, and Σ of nothing is 0, which the check then compared to
       the net as though the page had said zero. Named per bar now, and each bar
       is a partition of its OWN total; Σ of all segments across both bars
       equals no figure the page prints. */
    /* The name sits on the segment's <g>; the money is in the <title> beneath
       it ("Savings: R 14 500,00 · 13% of what you own"), so the address runs on
       past `-seg`. Anchoring the pattern at `-seg$` matched nothing, the two
       Σ-segment checks below are guarded by `.length` and so were silently
       never made, and the per-type segment lookup found no segment at all. */
    const ownedSegs = C.figs(V, /^savingsWorth\/@worth-owned-seg\//, 'money');
    const owedSegs = C.figs(V, /^savingsWorth\/@worth-owed-seg\//, 'money');
    const segFigs = [...ownedSegs, ...owedSegs];
    const sumOf = fs_ => fs_.map(figValue).reduce((a, b) => a + b, 0);
    if (ownedSegs.length) C.add({ page: V, name: 'Worth chart: Σ owned segments = "What you own"', formula: 'the owned bar is a partition of its own total', pageValue: sumOf(ownedSegs), pageSource: `Σ ${ownedSegs.length} segments`, globalValue: W.implied.assets, globalSource: 'worth().assets' });
    if (owedSegs.length) C.add({ page: V, name: 'Worth chart: Σ owed segments = "What you owe"', formula: 'the owed bar is a partition of its own total', pageValue: sumOf(owedSegs), pageSource: `Σ ${owedSegs.length} segments`, globalValue: W.implied.liabilities, globalSource: 'worth().liabilities' });
    /* Segments are named in their titles ("Investments: R …"), so each can be
       matched to the implied per-type total it is drawn from. */
    const segNamed = name => segFigs.find(f => new RegExp(`^${name}:`, 'i').test(f.context.parent || ''));
    for (const [label, type] of [['Investments', 'investment'], ['Savings', 'savings']]) {
      const f = segNamed(label);
      /* A segment exists only for a type that holds money (savings.js builds
         `assets` from worth()'s groups), so no segment beside an implied total
         of nil is the chart drawing exactly what it should. It used to read
         `unverified` because the value was null; it is a reading, and the
         opposite case - no segment while the seam holds money - stays a FAIL
         (add() reports a missing page value as unverified, so that is made
         explicit below). */
      const implied = W.byTypeImplied[type] || 0;
      const absentByDesign = !f && Math.abs(implied) < 0.005;
      if (!f && !absentByDesign) C.checks.push({ page: V, name: `Worth chart: "${label}" segment (implied)`, formula: 'worth(impliedAccounts…) — accountGroups over implied balances', pageValue: null, pageSource: `NOT DRAWN although the seam holds ${implied}`, globalValue: implied, globalSource: `byTypeImplied.${type}`, status: 'fail', delta: null, why: [], kind: 'money', note: '' });
      else if (absentByDesign) C.checks.push({ page: V, name: `Worth chart: "${label}" segment (implied)`, formula: 'worth(impliedAccounts…) — accountGroups over implied balances', pageValue: 0, pageSource: `no segment titled ${label} - the chart draws only types that hold money`, globalValue: 0, globalSource: `byTypeImplied.${type}`, status: 'pass', delta: null, why: [], kind: 'money', note: '' });
      else C.add({ page: V, name: `Worth chart: "${label}" segment (implied)`, formula: 'worth(impliedAccounts…) — accountGroups over implied balances', pageValue: figValue(f), pageSource: f ? f.address : `no segment titled ${label}`,
        globalValue: implied, globalSource: `byTypeImplied.${type}`, tol: figTol(f) });
      /* The KPI above the chart and the chart's own segment: one page, ONE
         base since the 2026-11-11 audit (task 7). This pair was the last
         `expectDiff` on the page — the KPI read stated, the segment implied,
         and they differed by the drift (R15 000 against R14 500 on the
         committed household). They must agree now, to the segment's own
         printed precision. */
      const kpi = C.fig(V, type === 'savings' ? /^savingsKpis\/div\.mini\[1\]\/div\.v/ : /^savingsKpis\/div\.mini\[2\]\/div\.v/);
      C.add({ page: V, name: `KPI "${label}" = chart "${label}" segment (both implied)`, formula: 'the KPI and the chart both sum impliedAccounts() — same accounts, one base', pageValue: figValue(kpi), pageSource: kpi ? kpi.address : 'no KPI',
        /* No segment beside an implied total of nil is a chart segment worth 0. */
        globalValue: f ? figValue(f) : (absentByDesign ? 0 : null), globalSource: f ? f.address : (absentByDesign ? `no segment drawn (implied ${type} total is nil)` : 'no segment'), tol: Math.max(figTol(kpi), f ? figTol(f) : 0) });
    }
    C.add({ page: V, name: 'KPI "Investments" = Dashboard tile "invested" (both implied)', formula: 'views/savings.js totalInvest and the Dashboard position tile both read the implied balance book', pageValue: figValue(C.fig(V, /^savingsKpis\/div\.mini\[2\]\/div\.v/)), pageSource: 'savingsKpis mini[2]',
      globalValue: W.byTypeImplied.investment || 0, globalSource: 'byTypeImplied.investment (what the Dashboard prints)' });
  }

  /* ---- accounts -------------------------------------------------------- */
  /* LIVE balances since discussion #124 (2 Oct 2026): each row leads with the
     implied figure — the stated one rolled through the transactions since —
     and the hero, owner rows, donut and group totals sum the same. Until then
     every check below read STATED, and the group totals were expected to
     DIFFER from the Dashboard's implied tile; they must agree now. */
  const A = 'accounts';
  const liveNet = W.liveNet;
  dom({ page: A, name: 'Hero: accounts total (live, home currency)', formula: 'worth(implied home accounts, null, null).net', re: /^acctSummary\/div\.card\[0\]\/div\.hero-num/, globalValue: liveNet, globalSource: 'Σ live home balances' });
  {
    /* @acct-owner-net exactly: the foreign "plus $ 1 000" tag is a CHILD of
       this span, and an unanchored match summed it in as another owner. */
    const owners = C.figs(A, /^acctSummary\/@acct-owner-net$/, 'money').map(figValue);
    /* accounts.js draws the owner card from two owners up (`rows.length < 2`
       → no card): a one-owner vault has no rows to sum, and that is the page
       being right, not a figure gone missing (Susan Vault, 2026-11-04). */
    const ownerKeys = Object.keys(W.byOwnerLive);
    if (ownerKeys.length < 2) {
      C.checks.push({ page: A, name: 'Owner rows: card drawn only from two owners up', formula: 'accounts.js netByOwner(...).length < 2 → no owner card', kind: 'count',
        pageValue: owners.length, pageSource: `${owners.length} owner rows`, globalValue: 0, globalSource: `${ownerKeys.length} owner on the live accounts`,
        status: owners.length === 0 ? 'pass' : 'fail', delta: null, why: [], note: '' });
    } else {
    C.add({ page: A, name: 'Owner rows sum to the hero', formula: 'Σ per-owner net = accounts total', pageValue: owners.reduce((a, b) => a + b, 0), pageSource: `Σ ${owners.length} owner rows`, globalValue: liveNet, globalSource: 'Σ live home balances' });
    column({ page: A, name: 'Owner rows = Σ by owner', formula: 'a.owner; a blank owner buckets under Unassigned, never "joint"', re: /^acctSummary\/@acct-owner-net$/, seam: Object.values(W.byOwnerLive), globalSource: 'Σ live by owner (this script)' });
    }
  }
  dom({ page: A, name: 'Donut: total', formula: 'Σ live home balances', re: /^acctSummary\/div\.card\[2\]\/.*svg\.donut\/text/, globalValue: liveNet, globalSource: 'Σ live home balances' });
  {
    /* The headings accounts.js draws (its ACCT_GROUPS): the everyday types are
       "Bank accounts", the two pools have one each, and anything else is
       "Other". This summed every non-pool type into the bank, so a vault with
       one loyalty wallet failed on a page that was right (22 Dec 2026).

       A heading is drawn for every kind an account EXISTS of, whatever it adds
       up to: an unfunded investment account is a heading reading R 0,00. So the
       seam opens a group per account held, not per non-zero total, and values it
       in home currency only (a foreign amount is named beside the total). */
    const groupOf = t => (['checking', 'credit_card', 'cash'].includes(t) ? 'bank' : ['savings', 'investment'].includes(t) ? t : 'other');
    const groups = {};
    for (const a of G.accounts) groups[groupOf(a.type)] = 0;
    for (const [t, v] of Object.entries(W.byTypeLive)) groups[groupOf(t)] = (groups[groupOf(t)] || 0) + v;
    column({ page: A, name: 'Group totals = Σ by group (bank / savings / investments / other)', formula: 'type-row totals; bank = checking, credit card and cash, other = every type with no heading of its own', re: /^acctTable\/@acct-group-total$/, seam: Object.values(groups), globalSource: 'Σ live by group (this script)' });
    for (const [label, type] of [['Savings', 'savings'], ['Investments', 'investment']]) {
      const f = C.figs(A, /^acctTable\/@acct-group-total$/, 'money').find(x => new RegExp(`^${label}`).test(x.context.parent || ''));
      /* accounts.js draws a group only when an account of that kind exists
         (`if (!inGroup.length) continue`), so no group with no such account is
         the table as designed. A group missing while an account of the type
         exists is a FAIL. */
      const held = G.accounts.some(a => a.type === type);
      if (!f && !held) C.checks.push({ page: A, name: `Group "${label}" = Dashboard tile (both live)`, formula: 'the Accounts page and the Dashboard position tile both print implied balances',
        pageValue: 0, pageSource: `no ${label} group - no account of type ${type}, and the table draws a group only for a kind it holds`, globalValue: 0, globalSource: `byTypeImplied.${type}`, status: 'pass', delta: null, why: [], kind: 'money', note: '' });
      else if (!f) C.checks.push({ page: A, name: `Group "${label}" = Dashboard tile (both live)`, formula: 'the Accounts page and the Dashboard position tile both print implied balances',
        pageValue: null, pageSource: `NOT DRAWN although an account of type ${type} exists`, globalValue: W.byTypeLive[type] || 0, globalSource: `byTypeLive.${type}`, status: 'fail', delta: null, why: [], kind: 'money', note: '' });
      else C.add({ page: A, name: `Group "${label}" = Dashboard tile (both live)`, formula: 'the Accounts page and the Dashboard position tile both print implied balances', pageValue: figValue(f), pageSource: f ? f.address : `no ${label} group`,
        globalValue: W.byTypeLive[type] || 0, globalSource: `byTypeLive.${type}`, tol: figTol(f) });
    }
  }
  /* No `!a.foreign` on the seam: the column renders every account in its OWN
     symbol, converting and summing nothing, so narrowing the seam to home
     accounts left the foreign row with no counterpart. `statedRaw == null`
     stays — an unreadable balance renders as prose, not as a money figure. */
  column({ page: A, name: 'Balance column = live balances', formula: 'button.acct-bal per row, each in its own currency', re: /^acctTable\/@acct-bal$/, seam: G.accounts.filter(a => a.statedRaw == null).map(a => a.implied), globalSource: 'impliedAccounts()[].balance (readable)' });
  {
    /* The chip renders its sign as a separate glyph, so the harvested number is
       a magnitude and a naive compare accepted +500 for a −500. The direction
       is in the data-fig name instead, and the sign is rebuilt from it — so a
       chip that printed the wrong way round now fails, which is the whole
       point of checking it. */
    const inChips = C.figs(A, /^acctTable\/@acct-flow-in$/, 'money').map(f => ({ f, v: figValue(f) }));
    const outChips = C.figs(A, /^acctTable\/@acct-flow-out$/, 'money').map(f => ({ f, v: -figValue(f) }));
    const chips = [...inChips, ...outChips].map(x => x.f);
    const signed = [...inChips, ...outChips];
    const acts = G.accounts.flatMap(a => [a.activity.net, a.activity.inAmt, a.activity.outAmt]);
    let matched = 0; const miss = [];
    for (const { f, v } of signed) { if (acts.some(x => near(x, v, figTol(f)))) matched++; else miss.push(`${f.text} (as ${v})`); }
    C.add({ page: A, name: 'Flow chips = ACCOUNT-lens activity', formula: 'each chip equals one of net / in / out under tally(rows of that account, ACCOUNT), start..asOf', kind: 'count',
      pageValue: matched, pageSource: `${matched} of ${chips.length} chips matched${miss.length ? ` · unmatched: ${miss.join(', ')}` : ''}`, globalValue: chips.length, globalSource: 'chips on the page', tol: 0 });
  }

  /* ---- accounts: the converted total ------------------------------------
     Opt-in, so most households have neither reading; the page must then draw
     no converted line at all, and that absence is the check. With rates on,
     the line is checked three ways: against the seam, against the oracle, and
     against the figures printed around it — the headline it sits under and
     the holdings the sentence beneath says it is made of. */
  {
    const X = G.fx || { seam: null, oracle: null };
    const convertedLine = /^acctSummary\/div\.card\[0\]\/div\.acct-hero-converted/;
    const heroSub = C.figs(A, /^acctSummary\/div\.card\[0\]\/div\.hero-sub/);
    const count = ({ name, formula, matched, of, missing, globalSource }) => C.add({ page: A, name, formula, kind: 'count', tol: 0,
      pageValue: matched, pageSource: `${matched} of ${of} found${missing.length ? ` · missing: ${missing.join(', ')}` : ''}`,
      globalValue: of, globalSource });
    if (!X.seam && !X.oracle) {
      const drawn = C.figs(A, convertedLine).length;
      C.checks.push({ page: A, name: 'Hero: no converted total while exchange rates are off', formula: 'fxConvert() is null → the hero prints the un-converted split and no converted line',
        kind: 'count', pageValue: drawn, pageSource: `${drawn} figure(s) on a converted line`, globalValue: 0, globalSource: 'fxConvert() = null; the oracle would not convert either',
        status: drawn === 0 ? 'pass' : 'fail', delta: null, why: [], note: '' });
    } else {
      identity({ page: A, name: 'Oracle: conversion runs exactly when fxConvert does', formula: 'setting on, a household code, a table that quotes it', kind: 'count', tol: 0,
        left: X.oracle ? 1 : 0, leftSource: 'this script, from Settings and the rate file', right: X.seam ? 1 : 0, rightSource: 'fxConvert() !== null' });
    }
    if (X.seam && X.oracle) {
      const S_ = X.seam, O = X.oracle;
      dom({ page: A, name: 'Hero: converted total', formula: 'fxConvert(live accounts).total', re: convertedLine, globalValue: S_.total, globalSource: 'fxConvert([...implied home, ...implied foreign]).total' });
      identity({ page: A, name: 'Oracle converted total = fxConvert total', formula: 'Σ live home + Σ round(live foreign × rate), each balance to the cent',
        left: O.total, leftSource: 'this script, from the rate file', right: S_.total, rightSource: 'fxConvert().total' });
      identity({ page: A, name: 'Oracle: the home part of the converted total = the headline\'s live home total', formula: 'accounts whose currency is the household\'s, summed un-converted',
        left: O.home, leftSource: 'this script: Σ live balances with the household\'s code', right: liveNet, rightSource: 'Σ live home balances' });
      {
        const headline = C.fig(A, /^acctSummary\/div\.card\[0\]\/div\.hero-num/), line = C.fig(A, convertedLine);
        C.add({ page: A, name: 'Converted total = headline + Σ converted holdings (as printed)', formula: 'the line under the headline is the headline plus what each foreign holding converts to',
          pageValue: headline ? figValue(headline) + O.converted.reduce((t, c) => t + c.inHome, 0) : null,
          pageSource: `${headline ? headline.text : 'no headline'} + ${O.converted.map(c => `${c.code} ${c.amount} → ${c.inHome}`).join(' + ') || 'nothing converted'}`,
          globalValue: figValue(line), globalSource: line ? `${line.address} = "${line.text}"` : 'no converted line', tol: figTol(line) });
      }
      {
        const key = c => `${c.code}:${cents(c.amount)}:${cents(c.inHome)}`;
        const seam = new Set(S_.converted.map(key));
        const missing = O.converted.filter(c => !seam.has(key(c))).map(c => `${c.code} ${c.amount} → ${c.inHome}`);
        count({ name: 'Oracle converted holdings = fxConvert\'s, currency by currency', formula: 'per code: Σ live balance, and Σ of each balance converted to the cent',
          matched: O.converted.length - missing.length, of: Math.max(O.converted.length, S_.converted.length), missing, globalSource: 'fxConvert().converted' });
      }
      {
        /* The sentence prints each holding as "<CODE> <amount>" in whole units
           of ITS currency. The harvest reads a run such as "Aug 23, 10 days
           old" as one number, so every figure's text is cut at ", " before it
           is read — which is also how the age below is found. */
        const printed = heroSub.flatMap(f => String(f.text).split(/,\s+/)).map(parseNum).filter(isNum);
        /* A holding is matched only against figures that are NOT that
           date-and-age run, or a holding of ten units would be "named" by a
           table ten days old. */
        const holdings = heroSub.filter(f => !/,\s/.test(String(f.text))).map(f => parseNum(f.text)).filter(isNum);
        const missing = O.converted.filter(c => !holdings.some(v => near(v, c.amount, 0.51))).map(c => `${c.code} ${c.amount}`);
        count({ name: 'Converted sentence names each holding in its own currency', formula: '"Plus USD 1 000 · EUR 400 — converted on the line above"',
          matched: O.converted.length - missing.length, of: O.converted.length, missing, globalSource: 'this script: Σ live balance per currency code' });
        if (O.stale) {
          /* Pushed with its own verdict rather than through add(): add() reads
             a missing figure as "unverified", and a stale table printed with no
             age beside it is not unmeasurable — it is the defect. */
          const said = printed.some(v => v === O.age);
          C.checks.push({ page: A, name: 'Stale rates: the sentence says how many days old', formula: 'today − the rate table\'s date, printed once the table is 7 days old', kind: 'count',
            pageValue: said ? O.age : null, pageSource: said ? `"${O.age}" in the hero sentence` : `NOT PRINTED — no ${O.age} in the hero sentence, and the table is stale`,
            globalValue: O.age, globalSource: `this script: ${O.date} → ${G.meta.today}`, status: said ? 'pass' : 'fail', delta: null, why: [], note: '' });
        }
      }
      {
        const named = new Map();
        for (const u of O.unconvertible) named.set(u.symbol, (named.get(u.symbol) || 0) + u.amount);
        const money_ = heroSub.filter(f => f.kind === 'money');
        const missing = [...named].filter(([sym, v]) => !money_.some(f => f.text.startsWith(sym) && near(figValue(f), v, figTol(f)))).map(([sym, v]) => `${sym} ${v}`);
        count({ name: 'Unconvertible holdings are named beside the total, in their own currency', formula: 'no code, or no rate for it → "held in other currencies, not converted"',
          matched: named.size - missing.length, of: named.size, missing, globalSource: 'this script: live balances with no convertible currency' });
        identity({ page: A, name: 'Oracle unconvertible accounts = fxConvert\'s', formula: 'the accounts left OUT of the converted total', kind: 'count', tol: 0,
          left: O.unconvertible.length, leftSource: O.unconvertible.map(u => u.name).sort().join(', ') || 'none',
          right: S_.unconvertible.length, rightSource: S_.unconvertible.map(u => u.name).sort().join(', ') || 'none' });
      }
      identity({ page: A, name: 'Oracle rate age (days) = fxConvert age', formula: 'today − the rate table\'s date', kind: 'count', tol: 0,
        left: O.age, leftSource: `${O.date} → ${G.meta.today}`, right: S_.age, rightSource: `fxConvert().age, table dated ${S_.date}` });
      identity({ page: A, name: 'Oracle staleness = fxConvert stale', formula: '7 days or older, or dated ahead of today', kind: 'count', tol: 0,
        left: O.stale ? 1 : 0, leftSource: `age ${O.age}`, right: S_.stale ? 1 : 0, rightSource: 'fxConvert().stale' });
    }
  }

  /* ---- assets / owed / services / debts ---------------------------------- */
  dom({ page: 'assets', name: 'Hero: total', formula: 'assetTotal(assets, household)', re: /assets-hero-num/, globalValue: W.implied.ownedAssets, globalSource: 'worth().ownedAssets' });
  dom({ page: 'owed', name: 'KPI: outstanding', formula: 'Σ outstandingOf(o) over unsettled home rows', re: /^owedKpis\/div\.mini\[0\]\/div\.v/, globalValue: W.implied.ownedOwed, globalSource: 'worth().ownedOwed' });
  dom({ page: 'owed', name: 'KPI: recovered', formula: 'Σ amount − Σ outstanding', re: /^owedKpis\/div\.mini\[1\]\/div\.v/, globalValue: G.owedTotals.lent - G.owedTotals.outstanding, globalSource: 'Σ owed[].amount − Σ outstandingOf' });
  {
    const m = C.fig('services', /^servicesKpis\/div\.mini\[0\]\/div\.v/), y = C.fig('services', /^servicesKpis\/div\.mini\[1\]\/div\.v/);
    C.add({ page: 'services', name: 'Yearly = 12 × monthly', formula: 'the two KPIs are one figure at two cycles', pageValue: figValue(y), pageSource: y ? y.address : 'no yearly KPI', globalValue: isNum(figValue(m)) ? figValue(m) * 12 : null, globalSource: '12 × monthly KPI', tol: 0.06 });
  }
  if (G.debts.active) {
    dom({ page: 'debts', name: 'Debts total', formula: 'Σ active home debt balances', re: /debt/i, globalValue: G.debts.total, globalSource: 'activeDebts Σ balance' });
  }

  /* ---- plan / loans: the page's own arithmetic ------------------------------ */
  {
    const P = 'plan';
    const srcs = C.figs(P, /^planSources\/.*src2-amt/, 'money').map(figValue);
    /* The pot is the hero's "Money in" figure since the layout of 15 Nov 2026
       (it was the first figure of the sentence under the hero). */
    const pot = C.fig(P, /^planPot\/.*div\.pot-stat\[0\]\/div\.pot-stat-v/);
    C.add({ page: P, name: 'Σ sources = pot', formula: 'the pot is the sum of its sources', pageValue: srcs.reduce((a, b) => a + b, 0), pageSource: `Σ ${srcs.length} sources`, globalValue: figValue(pot), globalSource: 'planPot Money in', tol: figTol(pot) });
    /* One amount per bucket: every row carries .env-sum-amt, the open bucket's
       header included — so its amount box (.env-amt) is NOT read as well, or
       the open bucket would be counted twice. */
    const envs = C.figs(P, /^planEnvelopes\/.*env-sum-amt/, 'money').map(figValue);
    const freeHeading = C.fig(P, /^planFree\/.*h2/);
    const hero = C.fig(P, /^planPot\/.*div\.pot-fig\b/);
    /* The words under the bar hold a different figure in each alarmed state
       (views/plan.js renderFree): the over-placed amount as a positive
       magnitude ("… more is allocated than the money in", i.e. free is
       NEGATIVE), or — once any bucket has run over, which the 7 Oct 2026
       audit's per-bucket rule (L2a-08) makes reachable whenever one does — the
       OVERSPEND ("… was spent past what its bucket held"), with free not
       printed at all. Reading that sentence as free in every state added the
       overspend as if it were unallocated money. The gate runs in English, so
       the sentence's own words tell the states apart. */
    const freeCtx = freeHeading && freeHeading.context ? `${freeHeading.context.own || ''} ${freeHeading.context.parent || ''}` : '';
    const overspentCard = /spent past what its bucket held/.test(freeCtx);
    const overplacedCard = /more is allocated than the money in/.test(freeCtx);
    /* A healthy plan prints no sentence under the bar since 15 Nov 2026: its
       free money is the hero's own figure ("Left to allocate"), which is free
       exactly when no bucket has run over — the only state this branch reads
       it in. Over-placed still reads the sentence's magnitude. */
    const free = overplacedCard ? freeHeading : hero;
    if (!overspentCard) {
      const freeSigned = (figValue(free) || 0) * (overplacedCard ? -1 : 1);
      C.add({ page: P, name: 'Σ envelopes + free = pot', formula: 'every rand in the pot has a job or is free', pageValue: envs.reduce((a, b) => a + b, 0) + freeSigned, pageSource: `Σ ${envs.length} envelopes ${overplacedCard ? '− over-placed' : '+ free'}`, globalValue: figValue(pot), globalSource: 'planPot Money in', tol: figTol(pot) });
    }
  }
  {
    const L = 'loans';
    const rows = new Map();
    for (const f of C.figs(L, /^loanHomeAmort\/tbody\/tr(?:\[\d+\])?\/td\.num\[\d\]$/, 'money')) {
      const [, r, c] = f.address.match(/tr\[(\d+)\]\/td\.num\[(\d)\]/);
      (rows.get(r) || rows.set(r, {}).get(r))[c] = figValue(f);
    }
    let ok = 0, bad = [];
    for (const [r, cols] of rows) {
      if (![1, 3, 4].every(c => isNum(cols[c]))) continue;
      if (near(cols[1] - cols[3], cols[4], 0.51)) ok++; else bad.push(`row ${r}`);
    }
    if (rows.size) C.add({ page: L, name: 'Amortisation: opening − principal = closing', formula: 'per row of the home-loan table', kind: 'count', pageValue: ok, pageSource: `${ok} rows hold${bad.length ? ` · failing: ${bad.join(', ')}` : ''}`, globalValue: ok + bad.length, globalSource: 'rows with all three cells', tol: 0 });
  }

  return C.checks;
}

/* ---- the presence matrix: which global figures appear on which page ---- */
function presenceMatrix(G, pages) {
  const F = G.figures, S = G.summary, U = G.used, B = G.budget, W = G.worth;
  const rows = [
    ['periodSummary.income', S.income], ['periodSummary.spend (gross)', S.spend], ['periodSummary.net', S.net],
    ['periodSummary.setAside', S.setAside], ['budgetUsed.spent', U.spent], ['budgetUsed.assumed', U.assumed],
    ['budgetTotals.spend', B.spend], ['budgetTotals.setAside', B.setAside], ['budgetTotals.income', B.income], ['whole plan', F.planTotal],
    ['Σ split (donut total)', F.split.reduce((t, r) => t + r.amount, 0)], ['gap.uncat', F.gap.uncat], ['gap.netted', F.gap.netted],
    ['fundedFromSavings', F.fundedFromSavings.spend], ['scheduled.spend', F.scheduled.spend], ['scheduled.income', F.scheduled.income],
    ['monthlyIncome', G.income.income], ['movedToFunds', G.moved], ['periodDeficit', G.deficit],
    ['worth.net (implied)', W.implied.net], ['accounts implied net', W.implied.ownedAccounts - W.implied.fromAccounts],
    ['accounts stated net', W.naive.statedPositive - W.naive.statedNegative], ['assets', W.implied.ownedAssets],
    ['owed to you', W.implied.ownedOwed], ['debts', W.implied.fromDebts], ['reconcile drift', W.driftSum],
    ['HOUSEHOLD.consumption', G.lenses.soFar.HOUSEHOLD.consumption], ['HOUSEHOLD.netIncome', G.lenses.soFar.HOUSEHOLD.netIncome],
    ['TREND Σ spendByCat', G.lenses.soFar.TREND.spendByCatTotal],
  ].filter(([, v]) => isNum(v));
  return rows.map(([name, value]) => ({
    name, value,
    pages: pages.map(p => {
      const hit = p.figures.find(f => f.kind === 'money' && near(figValue(f), value, figTol(f)) && Math.abs(value) >= 0.005);
      return { view: p.view, hit: !!hit, address: hit ? hit.address : '' };
    }),
  }));
}

/* ---- HTML -------------------------------------------------------------- */
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function money(v, dp = 2) {
  if (!isNum(v)) return '—';
  const neg = v < 0; const a = Math.abs(v).toFixed(dp);
  const [i, d] = a.split('.');
  const grouped = i.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return `${neg ? '−' : ''}${grouped}${dp ? ',' + d : ''}`;
}
const pct = v => (isNum(v) ? `${(v).toFixed(1).replace('.', ',')}%` : '—');
const num = v => (isNum(v) ? (Number.isInteger(v) ? String(v) : money(v)) : v == null ? '—' : esc(v));
const pill = s => `<span class="pill ${s}">${s}</span>`;
function kv(rows) {
  return `<table class="kv"><tbody>${rows.map(([k, v, note]) => `<tr><th>${esc(k)}</th><td class="num">${v}</td>${note != null ? `<td class="muted">${note}</td>` : ''}</tr>`).join('')}</tbody></table>`;
}
function checksTable(list) {
  if (!list.length) return '<p class="muted">No checks on this page.</p>';
  return `<table class="checks"><thead><tr><th>Status</th><th>Check</th><th>Page value</th><th>Global value</th><th>Δ</th><th>Rule</th></tr></thead><tbody>${list.map(c => {
    const fmt = v => (c.kind === 'money' ? money(v) : c.kind === 'percent' ? pct(v) : c.kind === 'ratio' ? (isNum(v) ? v.toFixed(6) : '—') : num(v));
    const why = c.why && c.why.length ? `<div class="why">Δ equals: ${c.why.map(esc).join(' · ')}</div>` : '';
    return `<tr class="st-${c.status}"><td>${pill(c.status)}</td><td><b>${esc(c.name)}</b>${c.note ? `<div class="muted small">${esc(c.note)}</div>` : ''}${why}</td>
      <td class="num">${fmt(c.pageValue)}<div class="src">${esc(c.pageSource || '')}</div></td>
      <td class="num">${fmt(c.globalValue)}<div class="src">${esc(c.globalSource || '')}</div></td>
      <td class="num">${c.delta == null ? '' : fmt(c.delta)}</td><td class="muted small">${esc(c.formula || '')}</td></tr>`;
  }).join('')}</tbody></table>`;
}
function figuresTable(figs) {
  if (!figs.length) return '<p class="muted">Nothing numeric rendered.</p>';
  return `<table class="figs"><thead><tr><th>#</th><th>Kind</th><th>Shown</th><th>Raw</th><th>Around it</th><th>Address</th></tr></thead><tbody>${figs.map((f, i) =>
    `<tr data-kind="${f.kind}"><td class="muted">${i + 1}</td><td>${f.kind}</td><td class="num"><b>${esc(f.text)}</b></td><td class="num muted">${f.ambiguous ? '?' : f.raw == null ? '' : f.raw}</td><td class="ctx">${esc(f.context.parent || f.context.own)}</td><td class="addr">${esc(f.address)}</td></tr>`).join('')}</tbody></table>`;
}
function lensTable(L) {
  const names = Object.keys(L);
  const fields = ['count', 'kept', 'income', 'spend', 'net', 'setAside', 'inflow', 'outflow', 'uncategorised', 'uncatSpend', 'unknownCount', 'unknownSpend', 'foreignCount', 'fundedFromSavings', 'consumption', 'fixed', 'netIncome', 'spendByCatTotal'];
  const ints = new Set(['count', 'kept', 'uncategorised', 'unknownCount', 'foreignCount']);
  return `<table class="lens"><thead><tr><th>Field</th>${names.map(n => `<th>${n}</th>`).join('')}</tr></thead><tbody>${fields.map(f =>
    `<tr><th>${f}</th>${names.map(n => `<td class="num">${ints.has(f) ? L[n][f] : money(L[n][f])}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
}
function rowsTable(rows, limit = 400) {
  if (!rows.length) return '<p class="muted">None.</p>';
  return `<table class="rows"><thead><tr><th>Date</th><th>Account</th><th>Description</th><th>Category</th><th>Type</th><th>Amount</th><th>Stamps</th></tr></thead><tbody>${rows.slice(0, limit).map(r =>
    `<tr><td>${esc(r.date)}</td><td>${esc(r.label)}</td><td>${esc(r.desc)}</td><td>${esc(r.cat)}</td><td>${esc(r.type || '')}</td><td class="num">${money(r.amount)}</td><td class="muted small">${r.stamps.join(' ')}</td></tr>`).join('')}</tbody></table>${rows.length > limit ? `<p class="muted">… ${rows.length - limit} more</p>` : ''}`;
}

/* What each page reads, in words — the calculation beside the number. */
/* The converted total's working, for the Accounts section of the page: what
   the oracle read out of the rate file and what each holding came to. */
function fxCalcs(G) {
  const O = G.fx && G.fx.oracle;
  if (!O) return [];
  return [
    ['Converted total', money(O.total), `home ${money(O.home)} + Σ converted holdings, rates for ${O.date} (${O.age} days old${O.stale ? ', stale' : ''})`],
    ...O.converted.map(c => [`Converted: ${c.code}`, `${money(c.amount)} → ${money(c.inHome)}`, 'each live balance × rate, rounded to the cent, then summed']),
    ...O.unconvertible.map(u => [`Not converted: ${u.name}`, `${esc(u.symbol)} ${money(u.amount)}`, 'no currency code, or no rate for it — named, never counted']),
  ];
}

function pageCalcs(view, G) {
  const S = G.summary, U = G.used, B = G.budget, F = G.figures, W = G.worth, H = G.health.metrics;
  const period = [
    ['Income (so far)', money(S.income), 'BUDGET lens: income-typed rows, start..asOf'],
    ['Gross spend (so far)', money(S.spend), 'BUDGET lens: every outflow not income-typed, refunds NOT netted'],
    ['Set-aside spent', money(S.setAside), 'outflows under savings/investment-typed categories, inside gross spend'],
    ['Assume-spent provision', money(U.assumed), 'Σ max(budget, real) − real over assume-spent envelopes'],
    ['Budget used: spent', money(U.spent), 'max(0, spend − setAside) + assumed  (ADR-0005)'],
    ['Budget: spend envelopes', money(B.spend), 'budgetTotalsOf — income and set-aside types out'],
    ['Budget: set-aside envelopes', money(B.setAside), 'savings/investment-typed rows of the budget'],
    ['Budget: income', money(B.income), 'income-typed rows of the budget'],
    ['Whole plan', money(F.planTotal), 'spend + set-aside envelopes'],
    ['Budget used %', pct(U.used == null ? null : U.used * 100), 'spent / spend envelopes'],
    ['Allocated of income %', pct(F.allocated == null ? null : F.allocated * 100), 'whole plan / budget income'],
    ['Net (so far)', money(S.net), 'Σ kept amounts under BUDGET'],
    ['Deficit', money(G.deficit), '0 − net'],
    ['Donut total (Σ split)', money(F.split.reduce((t, r) => t + r.amount, 0)), 'named, non-income, non-transfer categories whose net is an outflow'],
    ['Gap: uncategorised', money(F.gap.uncat), 'gross outflows with no category'],
    ['Gap: netted refunds', money(F.gap.netted), 'gross spend − Σ split − uncategorised'],
    ['Funded from savings', money(F.fundedFromSavings.spend), `outflows from earmarked accounts, ${F.fundedFromSavings.count} rows, held out of spend`],
    ['Scheduled (rest of period)', `${money(F.scheduled.spend)} spend · ${money(F.scheduled.income)} income`, `${F.scheduled.count} rows dated after asOf`],
    ['Moved to funds', money(G.moved), 'movedToFunds(p)'],
    ['Monthly income', `${money(G.income.income)} over ${G.income.months} month(s)`, G.income.complete ? 'complete window' : 'partial — running period'],
  ];
  const balance = [
    ['Net worth', money(W.implied.net), 'worth(impliedAccounts, debts, assets, owed): positive balances + assets + owed − negative balances − active debts'],
    ['In accounts (implied)', money(W.implied.ownedAccounts - W.implied.fromAccounts), 'balances rolled forward from the stated balance by the rows after its date'],
    ['In accounts (stated)', money(W.naive.statedPositive - W.naive.statedNegative), 'the balance: line of each account file'],
    ['Reconcile drift', money(W.driftSum), 'Σ implied − stated over accounts in state "drift"'],
    ['Assets', money(W.implied.ownedAssets), 'Assets.md, home currency'],
    ['Owed to you', money(W.implied.ownedOwed), 'Owed Money.md, unsettled outstanding'],
    ['Debts', money(W.implied.fromDebts), 'Debts.md, active, home currency'],
    ['Savings-type accounts (stated / implied)', `${money(W.byTypeStated.savings || 0)} / ${money(W.byTypeImplied.savings || 0)}`, 'accountsOfType savings'],
    ['Investment-type accounts (stated / implied)', `${money(W.byTypeStated.investment || 0)} / ${money(W.byTypeImplied.investment || 0)}`, 'accountsOfType investment'],
  ];
  const health = Object.entries(H).filter(([, v]) => isNum(v)).map(([k, v]) => [k, Math.abs(v) < 5 && !Number.isInteger(v) ? v.toFixed(4) : money(v), 'healthSnapshot().metrics']);
  const household = [
    ['HOUSEHOLD consumption', money(G.lenses.soFar.HOUSEHOLD.consumption), 'net per category, excluded and non-budget rows KEPT, pass-throughs and split parents dropped'],
    ['HOUSEHOLD fixed', money(G.lenses.soFar.HOUSEHOLD.fixed), 'categories flagged fixed'],
    ['HOUSEHOLD net income', money(G.lenses.soFar.HOUSEHOLD.netIncome), 'income-typed categories netting positive'],
  ];
  const map = {
    dashboard: [...period, ...balance, ...health.slice(0, 8)],
    budgets: period,
    report: [...period, ...balance],
    score: [...period.slice(0, 11), ...household, ...balance.slice(0, 1), ...health],
    transactions: [
      ['Rows in period (all)', String(G.oracle.whole.all.rows), 'no veto applies on this page'],
      ['Σ amounts (all rows)', money(G.oracle.whole.all.sum), 'excluded and split parents included'],
      ['Σ without split parents', money(G.oracle.whole.all.sumNoParents), 'the money that moved'],
      ['Excluded rows', String(G.oracle.whole.all.excluded), ''], ['Split parents / parts', `${G.oracle.whole.all.splitParents} / ${G.oracle.whole.all.splitParts}`, ''],
    ],
    savings: balance,
    accounts: [...balance, ...fxCalcs(G), ...Object.entries(W.byTypeStated).map(([t, v]) => [`Σ stated: ${t}`, money(v), 'by account type']), ...Object.entries(W.byOwnerStated).map(([o, v]) => [`Σ stated: owner ${o}`, money(v), 'by owner'])],
    assets: [balance[4], ...G.assets.map(a => [a.name, money(a.value), `${a.type || ''}${a.foreign ? ' · foreign, held out' : ''}`])],
    owed: [balance[5], ['Total lent', money(G.owedTotals.lent), 'Σ amount'], ...G.owed.map(o => [o.who, `${money(o.amount)} → ${money(o.outstanding)} outstanding`, o.settled ? 'settled' : 'open'])],
    debts: [balance[6], ...G.debts.rows.map(d => [d.name, money(d.balance), `rate ${d.rate ?? '—'} · payment ${money(d.payment)}`])],
    services: [['Services on file', String(G.services.length), 'the page projects each onto a monthly and yearly figure']],
    plan: [['Standalone', '—', 'the Plan page reads its own Plans/ files; checks below are its internal identities']],
    loans: [['Standalone', '—', 'calculator over the form inputs; checks below are the table\'s internal identities']],
    tax: [['Standalone', '—', 'reads Tax/ files; percentages only on this vault']],
    notes: [], import: [],
  };
  return map[view] || [];
}

function html({ G, pages, checks, matrix, vaultLabel, version, generated, cmd }) {
  const counts = { pass: 0, fail: 0, info: 0, unverified: 0 };
  for (const c of checks) counts[c.status] = (counts[c.status] || 0) + 1;
  const fails = checks.filter(c => c.status === 'fail');
  const infos = checks.filter(c => c.status === 'info');
  const unv = checks.filter(c => c.status === 'unverified');
  const totalFigs = pages.reduce((t, p) => t + p.figures.length, 0);
  const byPage = view => checks.filter(c => c.page === view);

  const css = `
  :root{--bg:#0f1115;--panel:#171a21;--panel-2:#1d212b;--line:#2a2f3a;--ink:#e7eaf0;--muted:#9aa3b2;--muted-2:#6f81a3;--accent:#5b9dff;--accent-2:#7c5cff;--crit:#f06464;--warn:#f5a524;--ok:#3ecf8e;--info:#5bb8ff;--sans:ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;--mono:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;--radius:12px;--maxw:1280px}
  *{box-sizing:border-box} html{scroll-behavior:smooth}
  body{margin:0;background:linear-gradient(180deg,#0c0e12,var(--bg) 240px);color:var(--ink);font-family:var(--sans);line-height:1.5;font-size:15px;padding-bottom:4rem}
  main{max-width:var(--maxw);margin:0 auto;padding:40px 24px 96px} a{color:var(--accent)}
  header.hero{padding:8px 0 24px;border-bottom:1px solid var(--line);margin-bottom:28px}
  .eyebrow{font-size:12px;letter-spacing:.14em;text-transform:uppercase;color:var(--accent);font-weight:700}
  h1{font-size:30px;line-height:1.15;margin:10px 0 8px;letter-spacing:-.02em} h1 .accent{color:var(--accent-2)}
  .lede{color:var(--muted);font-size:16px;max-width:80ch;margin:0}
  h2{font-size:22px;margin:44px 0 12px;letter-spacing:-.01em;border-left:3px solid var(--accent);padding-left:.6rem}
  h3{font-size:16px;margin:22px 0 8px;color:var(--muted)}
  .toc{display:flex;flex-wrap:wrap;gap:8px;margin:14px 0 0;list-style:none;padding:0}
  .toc a{font-size:13px;color:var(--muted);text-decoration:none;border:1px solid var(--line);padding:5px 11px;border-radius:999px}
  .toc a:hover{color:var(--ink);border-color:var(--accent)}
  .panel{background:var(--panel);border:1px solid var(--line);border-radius:var(--radius);padding:18px 20px;margin:14px 0}
  .stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px;margin:18px 0}
  .stat{background:var(--panel);border:1px solid var(--line);border-radius:var(--radius);padding:14px 16px}
  .stat .v{font-size:28px;font-weight:700;letter-spacing:-.02em} .stat .l{color:var(--muted);font-size:12.5px;text-transform:uppercase;letter-spacing:.06em}
  .stat.fail .v{color:var(--crit)} .stat.pass .v{color:var(--ok)} .stat.unverified .v{color:var(--warn)}
  code,.addr,.src{font-family:var(--mono);font-size:.84em} .addr{color:var(--muted-2);word-break:break-all} .src{color:var(--muted-2);font-size:11.5px;word-break:break-all}
  table{width:100%;border-collapse:collapse;margin:10px 0;font-size:13.5px}
  th,td{text-align:left;padding:7px 10px;border-bottom:1px solid var(--line);vertical-align:top}
  th{color:var(--muted-2);font-weight:600;font-size:12px;letter-spacing:.04em;text-transform:uppercase}
  td.num,th.num{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}
  table.kv th{text-transform:none;letter-spacing:0;font-size:13.5px;color:var(--ink);font-weight:500;width:34%}
  table.kv td.num{text-align:left;font-weight:600}
  .pill{display:inline-block;padding:2px 9px;border-radius:999px;font-size:11.5px;font-weight:700;letter-spacing:.04em;text-transform:uppercase}
  .pill.pass{background:rgba(62,207,142,.15);color:var(--ok)} .pill.fail{background:rgba(240,100,100,.18);color:var(--crit)} .pill.unverified{background:rgba(245,165,36,.16);color:var(--warn)} .pill.info{background:rgba(91,184,255,.16);color:var(--info)}
  .stat.info .v{color:var(--info)}
  tr.st-fail td{background:rgba(240,100,100,.05)}
  .why{color:var(--info);font-size:12.5px;margin-top:3px} .muted{color:var(--muted)} .small{font-size:12.5px}
  details{border:1px solid var(--line);border-radius:var(--radius);padding:8px 14px;margin:10px 0;background:var(--panel-2)}
  summary{cursor:pointer;font-weight:600;color:var(--ink)} summary .muted{font-weight:400}
  a:focus-visible,button:focus-visible,summary:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
  .tools{display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin:12px 0}
  .tools input{background:#10131a;color:var(--ink);border:1px solid var(--line);border-radius:8px;padding:7px 10px;font-size:14px;min-width:280px}
  .tools button,.tools label{background:var(--panel-2);color:var(--ink);border:1px solid var(--line);border-radius:8px;padding:7px 12px;font-size:13px;cursor:pointer}
  .matrix td.hit{color:var(--ok);text-align:center} .matrix td.miss{color:#3a4050;text-align:center}
  .matrix th.rot{writing-mode:vertical-rl;transform:rotate(180deg);text-align:left;padding:8px 4px;font-size:11px}
  body.money-only tr[data-kind="number"],body.money-only tr[data-kind="percent"]{display:none}
  .ctx{color:var(--muted);max-width:420px;font-size:12.5px}
  .card-fail{border-left:3px solid var(--crit);padding-left:12px;margin:10px 0}
  footer{margin-top:60px;padding-top:20px;border-top:1px solid var(--line);color:var(--muted-2);font-size:13px}
  .scroll{overflow-x:auto}
  `;

  const pageSections = pages.map(p => {
    const calcs = pageCalcs(p.view, G);
    const list = byPage(p.view);
    const f = list.filter(c => c.status === 'fail').length;
    return `<section id="page-${p.view}" class="page">
      <h2>${esc(p.view)} <span class="muted small">· ${p.figures.length} figures rendered · ${list.length} checks${f ? ` · <span style="color:var(--crit)">${f} differ</span>` : ''}</span></h2>
      ${p.error ? `<p class="card-fail">The view threw while rendering: <code>${esc(p.error)}</code></p>` : ''}
      ${calcs.length ? `<h3>Calculations this page reads</h3><div class="scroll">${kv(calcs)}</div>` : ''}
      <h3>Checks against the global totals</h3><div class="scroll">${checksTable(list)}</div>
      <details><summary>Every figure rendered on this page <span class="muted">(${p.figures.length} — money ${p.figures.filter(x => x.kind === 'money').length}, percent ${p.figures.filter(x => x.kind === 'percent').length}, number ${p.figures.filter(x => x.kind === 'number').length})</span></summary>
        <div class="scroll">${figuresTable(p.figures)}</div></details>
    </section>`;
  }).join('\n');

  const L = G.lenses.soFar;
  const matrixHtml = `<div class="scroll"><table class="matrix"><thead><tr><th>Global figure</th><th class="num">Value</th>${pages.map(p => `<th class="rot">${esc(p.view)}</th>`).join('')}</tr></thead><tbody>${matrix.map(r =>
    `<tr><th>${esc(r.name)}</th><td class="num">${money(r.value)}</td>${r.pages.map(c => `<td class="${c.hit ? 'hit' : 'miss'}" title="${esc(c.address)}">${c.hit ? '●' : '·'}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Budget Vault — Page vs Global Reconciliation</title>
<style>${css}</style>
</head>
<body>
<main>
  <header class="hero">
    <div class="eyebrow">Budget Vault ${esc(version)} · numbers reconciliation · LOCAL ONLY, gitignored</div>
    <h1>Every page, <span class="accent">one set of totals</span></h1>
    <p class="lede">The real view modules were mounted over <b>${esc(vaultLabel)}</b> and rendered for <b>${esc(G.meta.periodTitle)}</b>
      (${esc(G.meta.start)} → ${esc(G.meta.end)}, figures close at <b>${esc(G.meta.asOf)}</b>, clock pinned to ${esc(G.meta.today)}).
      Each page's rendered figures are checked against the seams it reads and against an independent oracle that re-adds the raw rows without ledger.js.</p>
    <nav aria-label="Contents"><ul class="toc">
      <li><a href="#findings">Findings</a></li><li><a href="#global">Global totals</a></li><li><a href="#matrix">Where each figure appears</a></li>
      ${pages.map(p => `<li><a href="#page-${p.view}">${esc(p.view)}</a></li>`).join('')}
    </ul></nav>
  </header>

  <div class="stats">
    <div class="stat pass"><div class="v">${counts.pass}</div><div class="l">checks agree</div></div>
    <div class="stat fail"><div class="v">${counts.fail}</div><div class="l">checks differ</div></div>
    <div class="stat info"><div class="v">${counts.info}</div><div class="l">differ by documented rule</div></div>
    <div class="stat unverified"><div class="v">${counts.unverified}</div><div class="l">could not verify</div></div>
    <div class="stat"><div class="v">${totalFigs}</div><div class="l">figures rendered</div></div>
    <div class="stat"><div class="v">${pages.length}</div><div class="l">pages</div></div>
    <div class="stat"><div class="v">${G.oracle.whole.all.rows}</div><div class="l">rows in period</div></div>
  </div>

  <div class="tools">
    <input id="q" type="search" placeholder="Filter rows and checks (text, address, category)…" aria-label="Filter">
    <label><input type="checkbox" id="moneyOnly" checked> money figures only</label>
    <button type="button" id="openAll">Expand all</button><button type="button" id="closeAll">Collapse all</button>
  </div>

  <section id="findings">
    <h2>Findings <span class="muted small">· ${fails.length} differences, ${unv.length} unverified</span></h2>
    ${fails.length ? `<div class="scroll">${checksTable(fails)}</div>` : '<p class="muted">Every check that could be made agrees to the cent (or to the rounding the page prints).</p>'}
    ${infos.length ? `<h3>Differences by documented rule <span class="muted">(${infos.length}) — two bases or two windows, printed on purpose; the question is whether each page says so</span></h3><div class="scroll">${checksTable(infos)}</div>` : ''}
    ${unv.length ? `<details><summary>Could not verify <span class="muted">(${unv.length}) — a figure was not found at the address the check expects, or the seam returned null</span></summary><div class="scroll">${checksTable(unv)}</div></details>` : ''}
    <div class="panel small muted">A <b>fail</b> is a page figure that does not equal the global figure the check names. Where the difference equals one of the documented gaps
      (reconcile drift, set-aside, assume-spent, netted refunds, uncategorised spend, money funded from savings, scheduled rows), that gap is named beside the Δ —
      those are two rules printing two readings on purpose, and the question is whether the page says so. A difference with no named gap is the bug shape this repo keeps finding.</div>
  </section>

  <section id="global">
    <h2>Global totals</h2>
    <div class="panel"><h3 style="margin-top:0">Household</h3>
      ${kv([['Vault', esc(vaultLabel)], ['Currency', esc(G.meta.currency)], ['Period', `${esc(G.meta.period)} — ${esc(G.meta.start)} → ${esc(G.meta.end)}`, G.meta.running ? 'running' : 'finished'], ['Figures close at', esc(G.meta.asOf)],
        ['Month start day / cycle days', `${esc(G.settings.month_start_day)} / ${esc(G.settings.period_days ?? 0)}`], ['Owners', esc(G.settings.owners || '')],
        ['Files loaded', `${G.census.txFiles} transaction files · ${G.census.txRows} rows · ${G.census.accounts} accounts · ${G.census.categories} categories · ${G.census.budgets} budgets · ${G.census.assets} assets · ${G.census.owed} owed · ${G.census.services} services · ${G.census.debts} debts`]])}</div>

    <h3>The four lenses over the same rows (start → asOf)</h3>
    <div class="scroll">${lensTable(L)}</div>
    <details><summary>Whole period (start → end), the scheduled remainder included</summary><div class="scroll">${lensTable(G.lenses.whole)}</div></details>

    <h3>Independent oracle vs the ledger</h3>
    <div class="scroll">${kv([
      ['Oracle BUDGET income / spend / net', `${money(G.oracle.soFar.budget.income)} / ${money(G.oracle.soFar.budget.spend)} / ${money(G.oracle.soFar.budget.net)}`, 'this script\'s own loop: drop excluded, non-budget, foreign, earmarked outflow, transfer, returned contribution'],
      ['Ledger BUDGET income / spend / net', `${money(L.BUDGET.income)} / ${money(L.BUDGET.spend)} / ${money(L.BUDGET.net)}`, 'tally(ledger(start, asOf), BUDGET)'],
      ['Oracle set-aside spent', money(G.oracle.soFar.budget.setAside), 'outflows under savings/investment-typed categories'],
      ['All rows Σ / inflow / outflow', `${money(G.oracle.soFar.all.sum)} / ${money(G.oracle.soFar.all.inflow)} / ${money(G.oracle.soFar.all.outflow)}`, `${G.oracle.soFar.all.rows} rows, ${G.oracle.soFar.all.excluded} excluded, ${G.oracle.soFar.all.splitParents} split parents`],
    ])}</div>

    <h3>Period figures (what Dashboard, Budget and Report read)</h3>
    <div class="scroll">${kv(pageCalcs('report', G))}</div>

    <h3>Global checks</h3>
    <div class="scroll">${checksTable(byPage('global'))}</div>

    <details><summary>Rows BUDGET drops that HOUSEHOLD keeps <span class="muted">(${G.lensDiff ? G.lensDiff.HOUSEHOLD.length : 0}) — why the Score's pillars differ from the hero</span></summary>${rowsTable(G.lensDiff ? G.lensDiff.HOUSEHOLD : [])}</details>
    <details><summary>Rows HOUSEHOLD drops that BUDGET keeps <span class="muted">(${G.lensDiff ? G.lensDiff.BUDGET.length : 0})</span></summary>${rowsTable(G.lensDiff ? G.lensDiff.BUDGET : [])}</details>
    <details><summary>Every row the BUDGET lens holds out of the hero <span class="muted">(${G.droppedByBudget.length})</span></summary>${rowsTable(G.droppedByBudget)}</details>
    <details><summary>Budget vs actual rows (periodFigures.rows) <span class="muted">(${G.figures.rows.length})</span></summary><div class="scroll"><table><thead><tr><th>Category</th><th>Type</th><th class="num">Budget</th><th class="num">Actual</th><th class="num">Remaining</th><th>Flags</th></tr></thead><tbody>${G.figures.rows.map(r =>
      `<tr><td>${esc(r.cat)}</td><td>${esc(r.type)}</td><td class="num">${money(r.budget)}</td><td class="num">${money(r.actual)}</td><td class="num">${money(r.remaining)}</td><td class="muted small">${[r.assumed ? 'assumed' : '', r.unbudgeted ? 'unbudgeted' : '', r.over ? 'over' : '', r.near ? 'near' : ''].filter(Boolean).join(' ')}</td></tr>`).join('')}</tbody></table></div></details>
    <details><summary>Accounts: stated, implied, reconcile state and this period's activity <span class="muted">(${G.accounts.length})</span></summary><div class="scroll"><table><thead><tr><th>Account</th><th>Type</th><th>Owner</th><th>Flags</th><th class="num">Stated</th><th class="num">Implied</th><th class="num">Δ</th><th>State</th><th class="num">In</th><th class="num">Out</th><th class="num">Net</th><th class="num">Rows</th></tr></thead><tbody>${G.accounts.map(a =>
      `<tr><td>${esc(a.name)}</td><td>${esc(a.type)}</td><td>${esc(a.owner)}</td><td class="muted small">${[a.foreign ? a.symbol : '', a.inBudget ? '' : 'budget:false', a.pool ? 'pool' : '', a.earmarked ? 'earmarked' : ''].filter(Boolean).join(' ')}</td><td class="num">${a.statedRaw != null ? `<span class="muted">unreadable: ${esc(a.statedRaw)}</span>` : money(a.stated)}</td><td class="num">${money(a.implied)}</td><td class="num">${isNum(a.implied) && isNum(a.stated) ? money(a.implied - a.stated) : '—'}</td><td>${esc(a.rec.state || '')}</td><td class="num">${money(a.activity.inAmt)}</td><td class="num">${money(a.activity.outAmt)}</td><td class="num">${money(a.activity.net)}</td><td class="num">${a.activity.count}</td></tr>`).join('')}</tbody></table></div></details>
    <details><summary>Health snapshot (Score, Dashboard health card, Report)</summary><div class="scroll">${kv(Object.entries(G.health.metrics).map(([k, v]) => [k, isNum(v) ? (Math.abs(v) < 5 && !Number.isInteger(v) ? v.toFixed(4) : money(v)) : esc(String(v))]))}
      ${kv([['target months', String(G.health.target)], ['debt interest / month', money(G.health.debtInterest)], ['debts recorded', String(G.health.debtsRecorded)], ['earmarks', esc(JSON.stringify(G.health.earmarks))]])}</div></details>
  </section>

  <section id="matrix">
    <h2>Where each global figure appears</h2>
    <p class="muted small">A dot means a money figure on that page equals the global value (to the rounding the page prints). A figure that appears on no page is computed and never shown; a figure on many pages is one the reader can cross-check by eye.</p>
    ${matrixHtml}
  </section>

  ${pageSections}

  <footer>
    <p>Generated ${esc(generated)} by <code>${esc(cmd)}</code> · plugin ${esc(version)} · self-contained, no network at runtime.
      This file embeds real balances and transactions — it lives under <code>tests/figures/live/</code>, which is gitignored. Do not commit it.</p>
  </footer>
</main>
<script>
(function(){
  var q=document.getElementById('q'), body=document.body, mo=document.getElementById('moneyOnly');
  function apply(){
    var s=(q.value||'').trim().toLowerCase();
    body.classList.toggle('money-only', mo.checked);
    var rows=document.querySelectorAll('table.figs tbody tr, table.checks tbody tr, table.rows tbody tr, table.kv tbody tr, table.matrix tbody tr');
    for(var i=0;i<rows.length;i++){ var r=rows[i]; r.style.display = (!s || r.textContent.toLowerCase().indexOf(s)>=0) ? '' : 'none'; }
  }
  q.addEventListener('input', apply); mo.addEventListener('change', apply); apply();
  document.getElementById('openAll').addEventListener('click', function(){ document.querySelectorAll('details').forEach(function(d){ d.open=true; }); });
  document.getElementById('closeAll').addEventListener('click', function(){ document.querySelectorAll('details').forEach(function(d){ d.open=false; }); });
})();
</script>
</body>
</html>`;
}

/* ---- main --------------------------------------------------------------- */
/* Guarded so `require()`ing this file gives you reconcile() without running a
   whole reconciliation and writing a page — tests/reconcile-gate.test.cjs
   imports it. */
if (require.main === module) (async () => {
  /* --household runs over the committed fixture; everything else reads a real
     vault off disk. The fixture path writes its output beside the live one but
     under a different name, because only the live page holds real balances. */
  /* `--household` alone, or followed by another option, is the first household;
     `--household fx` names a variant. */
  const named = flag('household');
  const which = named && named !== true && !String(named).startsWith('--') ? String(named) : null;
  const useHousehold = !!named;
  const H = useHousehold ? householdVault(which) : null;
  const abs = useHousehold ? `${H.source} (synthetic)` : resolveBudgetFolder();
  if (!useHousehold && !fs.existsSync(abs)) { console.error(`No such budget folder: ${abs}`); process.exit(1); }
  const budgetFolder = useHousehold ? H.budgetFolder : path.basename(abs);
  let files;
  if (useHousehold) files = H.files;
  else {
    files = {};
    for (const [k, v] of Object.entries(readVault(abs))) files[`${budgetFolder}/${k}`] = v;
  }
  const today = String(flag('today') || (useHousehold ? H.today : localToday()));
  const defaultOut = !useHousehold ? 'reconcile.html'
    : which ? `reconcile-household-${which}.html` : 'reconcile-household.html';
  const out = path.resolve(String(flag('out') || path.join(__dirname, '..', 'tests', 'figures', 'live', defaultOut)));
  const version = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'manifest.json'), 'utf8')).version;

  {
    const t0 = Date.now();
    const wantPeriod = flag('period') || (useHousehold ? H.period : null);
    const { G, pages, checks, matrix, period } = await reconcile({ files, budgetFolder, today, period: wantPeriod });
    const generated = new Date().toISOString().replace('T', ' ').slice(0, 16) + ' (pinned clock)';
    const page = html({ G, pages, checks, matrix, vaultLabel: abs, version, generated, cmd: `node scripts/reconcile-page.cjs ${argv.join(' ')}` });
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, page);
    /* A machine-readable twin beside the page, for diffing two runs. */
    fs.writeFileSync(out.replace(/\.html$/, '.json'), JSON.stringify({ G, checks, matrix, pages: pages.map(p => ({ view: p.view, error: p.error, figures: p.figures })) }, null, 1));

    const c = { pass: 0, fail: 0, info: 0, unverified: 0 };
    for (const k of checks) c[k.status]++;
    console.log(`# ${abs}\n# period ${period} (${G.meta.start} → ${G.meta.end}), asOf ${G.meta.asOf}, today ${today}, ${Object.keys(files).length} files, ${Date.now() - t0}ms`);
    console.log(`# ${pages.reduce((t, p) => t + p.figures.length, 0)} figures across ${pages.length} pages; checks: ${c.pass} pass, ${c.fail} fail, ${c.info} differ by documented rule, ${c.unverified} unverified`);
    for (const k of checks.filter(x => x.status !== 'pass')) {
      console.log(`${k.status.toUpperCase().padEnd(10)} ${k.page.padEnd(12)} ${k.name}: page=${k.pageValue} global=${k.globalValue}${k.delta != null ? ` Δ=${k.delta}` : ''}${k.why && k.why.length ? `  [Δ = ${k.why.join(' | ')}]` : ''}`);
    }
    console.log(`\n→ ${out}`);
  }
})().catch(e => { console.error(e); process.exit(1); });

/* The reconciliation as a function, and the fixture it can run over without a
   real vault — see tests/reconcile-gate.test.cjs. runChecks and makeChecker are
   exported for tests/reconcile-checker-fixes.test.cjs, which needs to hand a
   check a TAMPERED page and see it fail: a check that has only ever been shown
   passing has not been shown to check anything. readVault is exported for
   tests/reconcile-reads-vault-tree.test.cjs, which reads a folder off disk the
   way --vault does. */
module.exports = { reconcile, householdVault, runChecks, makeChecker, readVault, fxOracle };
