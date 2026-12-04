'use strict';
/* A request that never settles must come back as the failed-fetch null, and
   must not leave the timer alive (audit A4). node tests/fx-fetch-timeout.test.cjs */
const assert = require('assert');
const { stubObsidian } = require('./helpers/harness.cjs');
stubObsidian();
const ff = require('../src/fx-fetch');
(async () => {
  global.__requestUrl = () => new Promise(() => {});
  const io = { async writeFile() { throw new Error('must not write'); }, async readFile() { return null; } };
  const t0 = Date.now();
  assert.strictEqual(await ff.fetchRates(io, 'IDR', { timeoutMs: 50 }), null);
  assert.ok(Date.now() - t0 < 2000, 'returned promptly');
  assert.strictEqual(typeof ff.readCachedRates, 'undefined', 'dead readCachedRates is gone');
  delete global.__requestUrl;
  console.log('PASS - fx fetch timeout');
})().catch(e => { console.error(e); process.exit(1); });
