'use strict';
/* Guard: rewriting a file that already exists goes through vault.process (the
   Obsidian guideline: one atomic read-modify-write, never a bare vault.modify).

   Both whole-file writers are held to it — io.writeVaultFile (Settings.md and
   anything outside the budget folder) and io.writeFile (every budget file). A
   file that does NOT exist yet is still made with vault.create, and the bytes
   that land are exactly the bytes asked for.

   Negative control (proves the test is load-bearing):
     tests/../src/io.js  s/vault.process(f, () => content)/vault.modify(f, content)/
   — either occurrence turns this red. */
const H = require('./helpers/harness.cjs');
H.stubObsidian();
const { makeIo } = require('../src/io');

let n = 0;
const eq = (a, b, m) => { n++; if (JSON.stringify(a) !== JSON.stringify(b)) { console.error(`FAIL ${m}\n  got  ${JSON.stringify(a)}\n  want ${JSON.stringify(b)}`); process.exit(1); } };

(async () => {
  const vault = H.makeVault({ 'Budget/Settings.md': 'old', 'Budget/Data/Rules.csv': 'old', 'Notes/export.md': 'old' });
  const plugin = H.bookSeam({ settings: { budgetFolder: 'Budget' }, _lastWrite: 0 });
  const io = makeIo({ vault, plugin }, { view: true });
  const calls = [];
  const rawProcess = vault.process.bind(vault), rawCreate = vault.create.bind(vault), rawModify = vault.modify.bind(vault);
  vault.process = async (f, fn) => { calls.push(['process', f.path]); return rawProcess(f, fn); };
  vault.create = async (p, x) => { calls.push(['create', p]); return rawCreate(p, x); };
  /* modify may only be reached THROUGH process (the harness routes it so) —
     a direct call from src would arrive with no process entry before it. */
  vault.modify = async (f, x) => { calls.push(['modify', f.path]); return rawModify(f, x); };

  await io.writeVaultFile('Notes/export.md', 'new export');
  eq(calls, [['process', 'Notes/export.md'], ['modify', 'Notes/export.md']], 'writeVaultFile over an existing file: process first');
  eq(vault._store.get('Notes/export.md'), 'new export', 'writeVaultFile: the content landed');

  calls.length = 0;
  await io.writeVaultFile('Notes/fresh.md', 'made');
  eq(calls.map(c => c[0]), ['create'], 'writeVaultFile of a new file is a create, not a process');

  calls.length = 0;
  await io.readFile('Data/Rules.csv');
  await io.writeFile('Data/Rules.csv', 'a,b\n1,2\n');
  eq(calls[0], ['process', 'Budget/Data/Rules.csv'], 'writeFile over an existing file: process first');
  eq(vault._store.get('Budget/Data/Rules.csv'), 'a,b\n1,2\n', 'writeFile: the content landed');

  console.log(`PASS writes-go-through-vault-process (${n} checks)`);
})().catch(e => { console.error(e); process.exit(1); });
