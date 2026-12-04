'use strict';
/* 2026-12-04 ponytail audit, C1 + C2 + C3, through the REAL loader/serialiser.

   C1  an iCloud conflict copy (`Transactions/Cheque/2026-07 2.md`,
       `Budgets/2026-07 2.md`) was skipped with no trace: its rows were in no
       figure and nothing said so. It is now named in S.unreadableFiles with
       why:'name' (the banner prints it under its generic "could not be read"
       wording). Never merged, never touched. A real month file, and files that
       live elsewhere by design, are not reported.
   C2  empty frontmatter (`---\n---\n`) is a block, so a patch writes ONE fence
       pair instead of two more.
   C3  only the first separator-shaped line under the header is the separator;
       a hand-typed `| - | - |` placeholder row is an ordinary row and survives
       a load -> serialise -> load cycle.
     node tests/stray-month-files-and-md-edges.test.cjs */
const assert = require('assert');
const { stubObsidian, makeCtx, loadInto } = require('./helpers/harness.cjs');
stubObsidian();
const { parseFrontmatter, parseMdTable, parseMdTableWithSeparator, patchFrontmatter } = require('../src/markdown');

let checks = 0;
const eq = (a, b, m) => { assert.deepStrictEqual(a, b, m); checks++; };
const ok = (c, m) => { assert.ok(c, m); checks++; };
const B = 'Budget';
const SETTINGS = '---\nmonth_start_day: 5\ncurrency: "R"\ncountry: za\n---\n';
const TX = '---\ntags: [t]\n---\n\n| Date | Description | Amount | Category | Account | Note |\n|---|---|---:|---|---|---|\n| 2026-07-03 | Shop | -10.00 | Food | Cheque | |\n';
const BUD = '---\nkind: budget\n---\n\n| Category | Type | Amount | Notes |\n|---|---|---:|---|\n| Food | expense | 100.00 | |\n';
const BASE = {
  [`${B}/Settings.md`]: SETTINGS,
  [`${B}/Accounts/Cheque.md`]: '---\ntype: checking\nbalance: 100.00\n---\n\n# Cheque\n',
  [`${B}/Transactions/Cheque/2026-07.md`]: TX,
  [`${B}/Budgets/2026-07.md`]: BUD,
};
const load = async files => loadInto(makeCtx(files, { budgetFolder: B }));

(async () => {
  /* ---- C1 ---- */
  {
    const S = await load(BASE);
    eq(S.unreadableFiles, [], 'C1 control: a clean vault reports nothing');
  }
  {
    const files = { ...BASE, [`${B}/Transactions/Cheque/2026-07 2.md`]: TX, [`${B}/Budgets/2026-07 2.md`]: BUD };
    const S = await load(files);
    const names = S.unreadableFiles.map(x => `${x.rel}|${x.why}`).sort();
    eq(names, ['Budgets/2026-07 2.md|name', 'Transactions/Cheque/2026-07 2.md|name'], 'C1: both conflict copies are named, why:name');
    eq(Object.keys(S.txFiles), ['Cheque/2026-07'], 'C1: nothing is merged — only the real month file is loaded');
    eq(Object.keys(S.budgets), ['2026-07'], 'C1: the conflict budget is not loaded either');
  }
  {
    const files = { ...BASE, [`${B}/Transactions/Cheque/2026-08.md`]: TX, [`${B}/Budgets/2026-07-15.md`]: BUD };
    const S = await load(files);
    eq(S.unreadableFiles, [], 'C1: a second month and an interval-period budget are not reported');
  }

  /* ---- C2 ---- */
  {
    const t = '---\n---\n# Wallet\nbody\n';
    const p = parseFrontmatter(t);
    eq(p.raw, '', 'C2: empty frontmatter parses as a block with no keys');
    eq(p.body, '\n# Wallet\nbody\n', 'C2: and the body starts after the closing fence');
    const fm = patchFrontmatter(p.raw, { balance: '9' });
    const out = `---\n${fm}\n---${p.body}`;
    eq(out, '---\nbalance: 9\n---\n# Wallet\nbody\n', 'C2: patching writes exactly one fence pair');
    eq((out.match(/^---$/gm) || []).length, 2, 'C2: two fence lines in total');
  }

  /* ---- C3 ---- */
  {
    const T = '| Item | Kind | Value |\n|---|---|---:|\n| - | - | - |\n| :-: | | |\n| Car | vehicle | 5 |\n';
    eq(parseMdTable(T).length, 4, 'C3: header + two placeholder rows + a real row (separator alone dropped)');
    const w = parseMdTableWithSeparator(T);
    eq(w.sep, ['---', '---', '---:'], 'C3: the first separator line is still THE separator');
    eq(w.dataRows.length, 3, 'C3: later separator-shaped lines are data rows');
    eq(parseMdTable('| A | B |\n|---|---|\n| 1 | 2 |\n').length, 2, 'C3 control: a normal table is unchanged');
  }
  {
    const ASSETS = '---\nkind: assets\n---\n\n# Assets\n\n| Item | Kind | Value | Valued | Notes |\n|------|------|------:|--------|-------|\n| - | - | - | - | - |\n| Car | vehicle | 90000.00 |  |  |\n';
    const S = await load({ ...BASE, [`${B}/Assets.md`]: ASSETS });
    const names = S.assets.map(a => a.name);
    ok(names.includes('Car'), 'C3: the real asset loads');
    /* DECISION: the placeholder is kept as a row named '-' (value 0, the raw
       '-' kept in valueRaw), not dropped. It is the household's own typing; a
       zero-value row changes no total, and the user can delete it on the
       page. Silently deleting it on the next save is the worse failure. */
    eq(names, ['-', 'Car'], 'C3: the placeholder row loads as an ordinary row');
    const ctx = makeCtx({ ...BASE, [`${B}/Assets.md`]: ASSETS }, { budgetFolder: B });
    await loadInto(ctx);
    require('../src/categories')(ctx);
    require('../src/views/dashboard')(ctx);
    require('../src/views/transactions')(ctx);
    require('../src/views/budgets')(ctx);
    require('../src/views/accounts')(ctx);
    require('../src/views/savings')(ctx);
    require('../src/views/assets')(ctx);
    const out = ctx.serializeAssets();
    ok(/^\| - \| - \| - \| - \| - \|$/m.test(out), 'C3: the placeholder row survives serialise (' + JSON.stringify(out.split('\n').filter(l => /^\| -/.test(l))) + ')');
    const S2 = await loadInto(makeCtx({ ...BASE, [`${B}/Assets.md`]: out }, { budgetFolder: B }));
    eq(S2.assets, ctx.S.assets, 'C3: and load -> serialise -> load is stable');
  }

  console.log(`PASS stray-month-files-and-md-edges (${checks} checks)`);
})().catch(e => { console.error(e); process.exit(1); });
