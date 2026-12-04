'use strict';
/* D1 (4 Dec 2026 audit): "Show more" added a flat 100 rows per press and
   re-rendered every row so far - 50 presses and ~11 s of CPU for 5,040 rows.
   Each press now adds what is already on screen (100, 200, 400 ...), so 5,000
   rows is six presses, and the button's label names that step, capped at what
   remains. Source pin (the view needs a DOM); D4 pin rides along: the date
   sort is a plain string comparison, not localeCompare.
     node tests/tx-show-more-geometric.test.cjs */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', 'src', 'views', 'transactions.js'), 'utf8');
let checks = 0;
const ok = (c, m) => { assert.ok(c, m); checks++; };

ok(/const step = Math\.max\(PAGE, shown\);/.test(src), 'the step is max(PAGE, shown)');
ok(/shown \+= step;/.test(src), 'a press grows by the step');
ok(!/shown \+= PAGE/.test(src), 'no flat PAGE growth is left');
ok(/remaining <= step/.test(src) && /i18n\.t\('tx\.showMore', \{ n: step,/.test(src), 'the label names the step, and "show the rest" fires when it fits one step');
ok(!/list\.sort\(\(a, b\) => b\.date\.localeCompare/.test(src), 'D4: the date sort no longer uses localeCompare');

/* the same arithmetic, run: presses to reveal 5,040 rows */
const PAGE = 100;
let shown = PAGE, presses = 0;
while (shown < 5040) { shown += Math.max(PAGE, shown); presses++; }
ok(presses === 6, `5,040 rows take 6 presses (${presses})`);

/* D4 sort: same order and the same tie behaviour as the localeCompare form for ISO dates */
const rows = ['2026-01-02', '2026-01-02', '2025-12-31', '2026-03-01', '2026-01-02'].map((date, i) => ({ date, i }));
const cmp = (a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0);
const mine = rows.slice().sort(cmp).map(r => r.i);
const old = rows.slice().sort((a, b) => b.date.localeCompare(a.date)).map(r => r.i);
assert.deepStrictEqual(mine, old); checks++;
console.log(`PASS tx-show-more-geometric (${checks} checks)`);
