'use strict';
/* A Plan envelope's Tint cell cannot put CSS of its own on the page
   (2026-12 audit).

   load.js reads the Tint column as typed and plan.js interpolated it, bare,
   into four style attributes (`background:${tint}`, `--tint:${tint}`). A plan
   file that arrives from somewhere else — a shared vault, a template, a sync
   conflict — could carry `red;background-image:url(https://evil.example/x)`
   in that cell and the page would fetch the address the moment it rendered.

   Only what the app writes itself is a colour here: a `#hex` value or one of
   the palette's own `var(--color-…)` references (plan.js TINTS). Anything else
   renders as no tint — the dot falls back to the primary colour, the row to
   transparent — and the cell is NOT rewritten: the app argues, it does not
   correct, so a Save puts the user's text back exactly as it was.

   Synthetic plan; real loader, real renderer, real serializer.
     node tests/plan-tint-cannot-inject-css.test.cjs */

const assert = require('assert');
const { stubObsidian, makeCtx, loadInto } = require('./helpers/harness.cjs');
stubObsidian();
const { makeDom } = require('./helpers/dom-stub.cjs');

let checks = 0;
const eq = (a, b, m) => { assert.deepStrictEqual(a, b, m); checks++; };
const ok = (c, m) => { assert.ok(c, m); checks++; };

const B = 'Budget';
const EVIL = 'red;background-image:url(https://evil.example/x)';
const EVIL2 = 'var(--color-primary);background:url(//evil.example/y)';
const planText = rows => [
  '---', 'kind: plan', 'plan: "Tints"', 'started: "2026-08-01"', 'status: active', '---', '',
  '# Tints', '', '## Money in', '',
  '| Source | Kind | Amount | Date | Status | Notes |', '|--------|------|-------:|------|--------|-------|',
  '| Payout | Other | 10000.00 | 2026-08-03 | received |  |', '',
  '## Envelopes', '', '| Envelope | Amount | Note | Tint |', '|----------|-------:|------|------|',
  ...rows.map(([n, tint]) => `| ${n} | 1000.00 |  | ${tint} |`), '',
  '## Items', '', '| Item | Envelope | Amount | Spent | Status | Category | Notes |',
  '|------|----------|-------:|------:|--------|----------|-------|', '',
].join('\n');

const styles = node => [].concat(node.attrs && node.attrs.style != null ? [node.attrs.style] : [],
  ...(node.children || []).map(styles));

async function mount(rows) {
  const ctx = makeCtx({
    [`${B}/Settings.md`]: '---\nmonth_start_day: 1\ncurrency: "R"\ncountry: za\n---\n',
    [`${B}/Plans/Tints.md`]: planText(rows),
  }, { budgetFolder: B });
  await loadInto(ctx);
  const { $ } = makeDom();
  ctx.$ = $; ctx.$$ = () => [];
  ctx.root = $('#root');
  ctx.money = v => `R ${Number(v).toFixed(2)}`;
  require('../src/views/plan')(ctx);
  ctx.S.planName = 'Tints';
  ctx.renderPlan();
  return { ctx, $ };
}

(async () => {
  /* The first bucket is the open card, the rest are collapsed rows; the bar's
     labels and the free chips are the other two sites. All four see it. */
  const { ctx, $ } = await mount([['Hostile', EVIL], ['Mixed', EVIL2], ['Hex', '#0d9488'], ['Palette', 'var(--color-info)'], ['Blank', ''],
    ['Rgb', 'rgb(13, 148, 136)'], ['Hsl', 'hsl(174 84% 32% / 0.8)'], ['Named', 'Teal'],
    ['RgbEvil', 'rgb(1,2,3);background:url(//evil.example/z)'], ['Func', 'image-set(url(//evil.example/w))']]);
  const all = ['#planEnvelopes', '#planPot', '#planFree'].flatMap(id => styles($(id)));
  ok(all.length > 0, 'precondition: the page carries inline styles at all');
  ok(!all.some(s => /evil\.example|url\(/.test(s)), `no inline style may carry a url(): ${all.filter(s => /evil|url\(/.test(s)).join(' | ')}`);
  ok(all.some(s => s === '--tint:#0d9488'), 'a #hex tint still tints its row');
  ok(all.some(s => s === '--tint:var(--color-info)'), 'a palette var() tint still tints its row');
  /* Hand-typed colour forms a person writes in a table: rgb()/hsl() with
     numbers only, and a bare colour name. None can carry a second
     declaration or a url(), so refusing them only made a typed colour
     silently vanish. */
  ok(all.some(s => s === '--tint:rgb(13, 148, 136)'), 'a typed rgb() tint tints its row');
  ok(all.some(s => s === '--tint:hsl(174 84% 32% / 0.8)'), 'a typed hsl() tint tints its row');
  ok(all.some(s => s === '--tint:Teal'), 'a typed colour name tints its row');
  ok(!all.some(s => /image-set|;background/.test(s)), 'a function other than rgb()/hsl(), or a second declaration after one, is refused');
  ok(all.some(s => s === '--tint:transparent'), 'a refused or blank tint falls back to transparent, as an absent one always did');

  /* Write-back keeps the user's own text — only the rendered style is clean. */
  const out = ctx.serializePlan('Tints');
  ok(out.includes(EVIL.replace(/\|/g, '\\|')) || out.includes(EVIL), 'a Save writes the hostile cell back as typed (nothing is silently erased)');
  eq(ctx.S.plans.Tints.envelopes[0].tint, EVIL, 'the loaded record keeps the raw text');

  console.log(`PASS plan-tint-cannot-inject-css (${checks} checks)`);
})().catch(e => { console.error(e); process.exit(1); });
