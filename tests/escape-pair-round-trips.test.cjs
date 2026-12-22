'use strict';
/* Every escaped cell is read back through the escape's inverse.

   table-schema.js's own contract says the escape pair (escMd/unescMd) lives in
   one declaration "so the escape pair and the number pair live side by side in
   one declaration and cannot drift apart". `verbatim()` carried only half of it
   until 2026-09-09: it wrote through escMd and read with a bare `.trim()`, so
   every save re-escaped a cell that was already escaped.

   The cost is not theoretical and not self-limiting. A date cell holds text a
   date parser rejected — that is what it is FOR, and reconcile-unreadable-dates
   exists because those cells are real — so "June | maybe" is exactly the kind of
   value that lands there. It gained one backslash per save:

     June \| maybe  ->  June \\| maybe  ->  June \\\| maybe  ->  …

   forever, turning a merely unparseable cell into an unreadable one. Five
   columns carried it (assets `valued`, owed `due`/`lent`, services `next`, debts
   `start`), and Plan's hand-rolled copy of the same shape carried it on two more
   (`sources[].date`, `envelopes[].tint`).

   Three claims:

     1. every column of every schema round-trips a pipe unchanged — asserted by
        WALKING the schemas, so a column added later is covered without anyone
        remembering this file exists,
     2. it is STABLE across repeated saves, which is the actual defect: one pass
        looked fine, and the drift only showed from the second save on,
     3. the two hand-rolled Plan columns round-trip too.

     node tests/escape-pair-round-trips.test.cjs
*/

const assert = require('assert');
const { SCHEMAS, rowLine, rowToObject, headerLines } = require('../src/table-schema');
const { parseMdTable } = require('../src/markdown');

let checks = 0;
const eq = (a, b, m) => { assert.deepStrictEqual(a, b, m); checks++; };

/* A value that exercises both halves of escMd: a pipe (which would shear the
   row unescaped) and nothing else clever. Newlines are deliberately NOT tested
   here — escMd turns them into `<br>` and unescMd turns them back, but a real
   date cell cannot hold one and asserting it would pin a shape no writer makes. */
const PIPED = 'June | maybe';

/* One representative row per schema, minimal but complete enough that every
   column's write is total. Money keys get numbers, vocab keys their default. */
const SEEDS = {
  assets: { name: 'Ring', type: 'other', value: 1200, valued: PIPED, owner: '', notes: '', currency: PIPED },
  debts: { name: 'Bond', lender: 'Bank', type: 'other', balance: 1000, original: 1000,
    rate: 9, payment: 100, extra: 0, start: PIPED, category: '', status: 'active', notes: '', currency: PIPED },
  owed: { person: 'Sam', amount: 500, note: '', due: PIPED, lent: PIPED, repaid: 0, currency: PIPED },
  services: { name: 'Netflix', amount: 199, cycle: 'monthly', next: PIPED, account: '', category: '', notes: '', currency: PIPED },
};

/* ---- 1 + 2: every schema column, over TWO saves --------------------------- */

const cellsOf = line => {
  const rows = parseMdTable(line);
  return rows[rows.length - 1];
};

for (const [name, seeded] of Object.entries(SEEDS)) {
  const schema = SCHEMAS[name];
  eq(!!schema, true, `${name} is a real schema in SCHEMAS`);
  /* Which columns actually carry the seeded value — found by reading the row
     back, not by a hardcoded list, so this survives a column being renamed. */
  const first = rowLine(schema, seeded);
  const back1 = rowToObject(schema, cellsOf(first));
  /* Intersected with the schema's real columns, so a seed key that no longer
     exists is dropped rather than asserted into a false failure — and a seeded
     key the schema DOES carry can never be silently skipped. `currency` was
     added to every seed after ISSUE 76 pointed out that currency() carries the
     same pair as verbatim() and had been missed. */
  const declared = new Set(schema.columns.map(c => c.key));
  const carriers = Object.keys(seeded).filter(k => seeded[k] === PIPED && declared.has(k));
  eq(carriers.length > 0, true, `${name}: the seed actually exercises a verbatim column`);

  for (const key of carriers) {
    eq(back1[key], PIPED, `${name}.${key}: a pipe survives one save unchanged`);
  }

  // The defect only showed from the SECOND save: pass one looked correct.
  const second = rowLine(schema, back1);
  const back2 = rowToObject(schema, cellsOf(second));
  for (const key of carriers) {
    eq(back2[key], PIPED, `${name}.${key}: and is STILL unchanged after a second save`);
  }

  /* Byte equality is asserted from the SECOND save on, not the first. These
     seeds are hand-built rows, so the first write legitimately normalises a
     default the seed omitted (an absent owed `status` reads back as
     `outstanding` and is then written) — that is a one-off, not drift. From
     here the file must be a fixed point, which is exactly what the escape bug
     broke: it added a backslash on every pass, forever. */
  const third = rowLine(schema, back2);
  eq(third, second, `${name}: the bytes are a fixed point — a second save changes nothing`);

  const fourth = rowLine(schema, rowToObject(schema, cellsOf(third)));
  eq(fourth, second, `${name}: and still nothing on the third`);
  for (const key of carriers) {
    eq(rowToObject(schema, cellsOf(fourth))[key], PIPED, `${name}.${key}: unchanged after three saves`);
  }
}

/* ---- 3: the hand-rolled Plan columns -------------------------------------- */

/* Plan does not go through table-schema — views/plan.js builds its rows and
   load.js maps them by index. That second spelling is exactly why this test
   walks BOTH: fixing one and not the other is this repo's recurring shape. */
const { escMd, unescMd } = require('../src/markdown');
for (const label of ['sources[].date', 'envelopes[].tint']) {
  // The pair as load.js now applies it: written escaped, read unescaped.
  eq(unescMd(escMd(PIPED)), PIPED, `plan ${label}: escMd's inverse restores the cell`);
  eq(escMd(unescMd(escMd(PIPED))), escMd(PIPED), `plan ${label}: and a second save writes the same bytes`);
}

/* A guard on the loader itself, since the assertion above only proves the pair
   is sound, not that load.js uses it. */
const fs = require('fs');
const path = require('path');
const loadSrc = fs.readFileSync(path.join(__dirname, '..', 'src', 'load.js'), 'utf8');
eq(/date: unescMd\(c\[3\] \|\| ''\)/.test(loadSrc), true,
  "plan sources[].date is read through unescMd, not a bare trim");
eq(/tint: unescMd\(c\[3\] \|\| ''\)/.test(loadSrc), true,
  "plan envelopes[].tint is read through unescMd, not a bare trim");

/* ---- 4: the two inputs that broke a row (2026-10-07 audit, L4A-06) ------ */

/* escMd escaped `|` and CRLF/LF and nothing else, which left two inputs that
   end a markdown table row early while this module's own reader saw nothing
   wrong:

     - a lone CR (`\r` with no `\n` after it). CommonMark ends a line on it,
       so `old mac\rline ending` cut its row in two and the table stopped
       there; parseMdTable splits on `\r?\n` and read it as one line.
     - a backslash right before a pipe. `a\|b` became `a\\|b` — and `\\` is
       an ESCAPED BACKSLASH, so the pipe after it is a bare cell boundary: one
       cell too many for every reader that counts backslashes the CommonMark
       way. splitBarePipes treats any backslash-before-pipe as an escape, so
       the app read one cell and never noticed. The vault's own month files,
       the Transactions export and the Report's detail table all went through
       it.

   So a lone CR becomes `<br>` like any other line ending, and every
   backslash in a run that ends at a pipe is doubled before the pipe is
   escaped: `a\|b` is written `a\\\|b`, an escaped backslash and an escaped
   pipe, which is ONE cell under either way of reading a table. unescMd
   decodes an odd run back exactly. An even run is what the old escMd wrote
   (`a\\|b` for a typed `a\|b`) and keeps its old reading, so a month file
   already on disk loads exactly as it did and heals on its next save.

   Two splitters, because the claim is "one cell under BOTH": this module's
   own (any backslash before a pipe escapes it) and the CommonMark one (only
   an odd run of backslashes does), written out here as the oracle. */
const commonMarkCells = row => {
  let t = row.trim();
  if (t.startsWith('|')) t = t.slice(1);
  const cells = [];
  let cur = '';
  for (let i = 0; i < t.length; i++) {
    if (t[i] === '\\') {
      let j = i;
      while (t[j] === '\\') j++;
      cur += t.slice(i, j);
      if (t[j] === '|' && (j - i) % 2 === 1) { cur += '|'; i = j; } else i = j - 1;
      continue;
    }
    if (t[i] === '|') { cells.push(cur.trim()); cur = ''; continue; }
    cur += t[i];
  }
  if (cur.trim() !== '') cells.push(cur.trim());
  return cells;
};

eq(escMd('old mac\rline ending'), 'old mac<br>line ending', 'a lone CR becomes <br>, like CRLF and LF');
eq(unescMd(escMd('old mac\rline ending')), 'old mac\nline ending', 'and reads back as a line break');
eq(escMd('path a\\|b'), 'path a\\\\\\|b', 'a backslash before a pipe is itself escaped: a\\|b is written a\\\\\\|b');
eq(unescMd(escMd('path a\\|b')), 'path a\\|b', 'and reads back as typed');
eq(escMd('a\\\\|b'), 'a\\\\\\\\\\|b', 'every backslash in the run is doubled (two typed, four written, then the escaped pipe)');
eq(unescMd(escMd('a\\\\|b')), 'a\\\\|b', 'and the run reads back at its own length');
eq(unescMd('path a\\\\|b'), 'path a\\|b', 'a cell the OLD escMd wrote for a\\|b (an even run) still reads as a\\|b');
eq(escMd(unescMd('path a\\\\|b')), 'path a\\\\\\|b', 'and its next save writes the form both readers agree on');
eq(cellsOf(`| x | ${escMd('path a\\|b')} | y |`).length, 3, 'this module\'s reader: one cell');
eq(commonMarkCells(`| x | ${escMd('path a\\|b')} | y |`).length, 3, 'the CommonMark reader: one cell too');
eq(commonMarkCells('| x | path a\\\\|b | y |').length, 4, 'and the old output really did split under the CommonMark reader');


/* ---- 5. `![` and `[[` in a month file (2026-12 audit) ------------------- */

/* escMd left both raw, so a Description of `EFT ![x](https://attacker.example/p.png)`
   made Obsidian FETCH that URL whenever the month file was opened, and
   `![[Settings]]` transcluded another note. The vault's own month files are
   read by Obsidian as well as by this app, so the live bracket is escaped, and
   unescMd reverses exactly that and nothing else. */
eq(escMd('EFT ![x](https://attacker.example/p.png)'), 'EFT !\\[x](https://attacker.example/p.png)', 'a remote image is written inert');
eq(escMd('![[Settings]]'), '!\\[\\[Settings]]', 'an embed is written inert');
eq(escMd('See [[Smart Budget]]'), 'See \\[\\[Smart Budget]]', 'a wikilink is written inert');
eq(escMd('[x] done, a [b] c, wow!'), '[x] done, a [b] c, wow!', 'a lone bracket, and a bang elsewhere, are left exactly as typed');
eq(unescMd(escMd('EFT ![x](https://attacker.example/p.png)')), 'EFT ![x](https://attacker.example/p.png)', 'and the image reads back as typed');
eq(unescMd(escMd('![[Settings]] and [[Smart Budget]]')), '![[Settings]] and [[Smart Budget]]', 'and so do the embed and the link');
// A file already on disk with the raw shapes loads to the same value, and heals on its next save.
eq(unescMd('EFT ![x](u) and [[Note]]'), 'EFT ![x](u) and [[Note]]', 'a raw ![ and [[ on disk still load as they always did');
eq(escMd(unescMd('![x] [[y]]')), '!\\[x] \\[\\[y]]', 'and their next save writes the inert form');
// A value that really holds a backslash before the bracket is not mistaken for the escape.
eq(unescMd(escMd('!\\[x]')), '!\\[x]', 'a typed !\\[ reads back as typed');
eq(escMd('!\\[x]') !== escMd('![x]'), true, 'and is written differently from ![');
eq(unescMd(escMd('[[\\[')), '[[\\[', 'a typed [[\\[ reads back as typed');
eq(escMd('C:\\[old]\\a'), 'C:\\[old]\\a', 'a backslash before a lone bracket (a Windows path) is untouched');
eq(cellsOf(`| x | ${escMd('![[a|b]]')} | y |`).length, 3, 'a pipe inside an embed is still one cell');
eq(unescMd(cellsOf(`| x | ${escMd('![[a|b]]')} | y |`)[1]), '![[a|b]]', 'and reads back');

/* Exhaustive over every string of up to five symbols drawn from the ones
   that matter here — a letter, a space, a pipe, a backslash, CR, LF, a
   literal <br>, a bang and an open bracket — so a run, a CRLF, a lone CR, a
   pipe at either end, `![`, `[[` and every adjacency between them are all
   covered.

   SHIPPED_* are escMd/unescMd exactly as 1.49.1 released them, frozen here as
   the reference for the byte-identity half of this claim. Never update them:
   their whole value is that they are the old bytes. */
const SHIPPED_ESC = s => (s ?? '').toString().replace(/\|/g, '\\|').replace(/\r?\n/g, '<br>').trim();
const SHIPPED_UNESC = s => (s ?? '').replace(/<br>/g, '\n').replace(/\\\|/g, '|').trim();
const ALPHABET = ['a', ' ', '|', '\\', '\r', '\n', '<br>', '!', '['];
const norm = s => s.replace(/\r\n|\r/g, '\n').replace(/<br>/g, '\n').trim();
/* A `[` the escape treats as live markup: one that follows a `!` or another
   `[`, or is followed by one, with nothing but backslashes between them
   (`![x](url)` is an image, `![[x]]` an embed, `[[x]]` a link). Written here
   as its own oracle rather than imported, so the pin is on the rule. */
const activeBracketAt = (s, at) => {
  let b = at; while (b > 0 && s[b - 1] === '\\') b--;
  let a = at + 1; while (a < s.length && s[a] === '\\') a++;
  return (b > 0 && (s[b - 1] === '!' || s[b - 1] === '[')) || s[a] === '[';
};
const hasActiveBracket = s => [...s].some((c, i) => c === '[' && activeBracketAt(s, i));
/* An odd run of backslashes right before a live `[`: what escMd now writes for
   `![` and `[[`, and the only on-disk shape whose reading changed. */
const oddRunBeforeActiveBracket = s => {
  for (let i = 0; i < s.length; i++) {
    if (s[i] !== '\\') continue;
    let j = i; while (s[j] === '\\') j++;
    if (s[j] === '[' && (j - i) % 2 === 1 && activeBracketAt(s, j)) return true;
    i = j - 1;
  }
  return false;
};
const touchedShape = s => /\r(?!\n)/.test(s) || /\\\|/.test(s) || hasActiveBracket(s);   // a lone CR, a backslash right before a pipe, or a live bracket
const runOfTwoBeforePipe = s => /\\\\\|/.test(s);
let corpus = [''];
let all = [''];
for (let len = 1; len <= 5; len++) {
  corpus = corpus.flatMap(p => ALPHABET.map(c => p + c));
  all = all.concat(corpus);
}
let rowsChecked = 0, unchanged = 0;
for (const s of all) {
  const e = escMd(s);
  assert.ok(!/[\r\n]/.test(e), `escMd output stays on one line — ${JSON.stringify(s)}`);
  const row = `| x | ${e} | y |`;
  assert.strictEqual(cellsOf(row).length, 3, `one cell for this module's reader — ${JSON.stringify(s)}`);
  assert.strictEqual(commonMarkCells(row).length, 3, `one cell for a CommonMark reader — ${JSON.stringify(s)}`);
  assert.strictEqual(unescMd(cellsOf(row)[1]), norm(s), `read back as typed (line endings normalised, trimmed) — ${JSON.stringify(s)}`);
  const e2 = escMd(unescMd(e));
  assert.strictEqual(escMd(unescMd(e2)), e2, `a fixed point from the second save — ${JSON.stringify(s)}`);
  if (!touchedShape(s)) {
    assert.strictEqual(e, SHIPPED_ESC(s), `byte-identical to the shipped escMd when neither shape is present — ${JSON.stringify(s)}`);
    unchanged++;
  }
  /* Nothing the output holds can open an image, an embed or a link: every
     live bracket has a backslash in front of it. */
  assert.ok(!/!\[|\[\[/.test(e), `no live ![ or [[ is left in the output — ${JSON.stringify(s)}`);
  if (!runOfTwoBeforePipe(s) && !oddRunBeforeActiveBracket(SHIPPED_ESC(s))) {
    const disk = SHIPPED_ESC(s);
    assert.strictEqual(unescMd(disk), SHIPPED_UNESC(disk), `a cell the shipped escMd wrote loads exactly as before (bar an odd backslash run before a live bracket) — ${JSON.stringify(s)}`);
  }
  rowsChecked++;
}
eq(rowsChecked, all.length, `every one of ${all.length} strings checked`);
eq(unchanged > 0 && unchanged === all.filter(s => !touchedShape(s)).length, true,
  `and every one holding neither shape (${unchanged}) was held to the shipped bytes, not skipped`);

/* ---- 6. an HTML tag in a month file (1.67.0 audit, O2) ------------------ */

/* Section 5 closed `![` and `[[`. A Description of
   `EFT <img src="https://attacker.example/p.png">` still reached the month
   note as a live tag, and an <iframe> the same way. The `<` that starts a tag
   is now written `&#60;`, which Obsidian shows as `<` and does not act on, and
   unescMd reverses exactly that. */
const IMG = 'EFT <img src="https://attacker.example/p.png">';
eq(escMd(IMG), 'EFT &#60;img src="https://attacker.example/p.png">', 'an image tag is written inert');
eq(unescMd(escMd(IMG)), IMG, 'and reads back as typed');
eq(escMd('<iframe src=x></iframe>'), '&#60;iframe src=x>&#60;/iframe>', 'an opening and a closing tag');
eq(escMd('<!-- a --> <?b?>'), '&#60;!-- a --> &#60;?b?>', 'a comment and a processing instruction');
eq(escMd('5 < 6, a <3 b, <- c, ends <'), '5 < 6, a <3 b, <- c, ends <', 'a < that starts no tag keeps the byte it had');
eq(escMd('one\ntwo'), 'one<br>two', 'the app\'s own <br> stays live');
eq(escMd('one<br>two'), 'one<br>two', 'and so does one already in the text');
eq(unescMd(IMG), IMG, 'a raw tag on disk still loads as it always did');
eq(escMd(unescMd(IMG)), escMd(IMG), 'and its next save writes the inert form');
eq(unescMd(escMd('&#60;img>')), '&#60;img>', 'a typed &#60; is not mistaken for the escape');
eq(escMd('&#60;img>') !== escMd('<img>'), true, 'and is written differently from <');
eq(unescMd('&lt;b> &#60; 5 &amp; &#38;'), '&lt;b> &#60; 5 &amp; &#38;', 'no other entity, and no &#60; short of a tag, is touched');
eq(cellsOf(`| x | ${escMd('<img src=a|b>')} | y |`).length, 3, 'a pipe inside a tag is still one cell');
eq(unescMd(cellsOf(`| x | ${escMd('<img src=a|b>')} | y |`)[1]), '<img src=a|b>', 'and reads back');

/* Exhaustive again, over the symbols that matter to a tag and to everything it
   can sit beside. escMd as section 5 left it is frozen here, for the two halves
   of "existing notes read back identically": a value with no tag is written
   byte for byte as before, and whatever the previous release wrote loads as
   the value it was. The one string that reads differently is a cell holding
   the characters `&#60;` right before a tag name, which Obsidian was already
   showing as `<`; it is not in what follows because nothing here writes it. */
const TAG_ALPHABET = ['<', 'b', '/', '>', '<br>', '&#60;', '&#38;', '\\', '|', '!', '[', '\n', ' '];
const TAG = /[A-Za-z/!?]/;
/* The oracle: a `<` a renderer would act on. A backslash before it (an odd
   run) makes it text already. */
const liveTagAt = (s, at) => {
  if (s[at] !== '<' || !TAG.test(s[at + 1] || '') || s.startsWith('<br>', at)) return false;
  let b = at; while (b > 0 && s[b - 1] === '\\') b--;
  return (at - b) % 2 === 0;
};
const hasLiveTag = s => [...s].some((c, i) => liveTagAt(s, i));
const PREV_ESC = s => {        // 1.67.0's escMd, frozen: never update it
  let out = '';
  for (let i = 0; i < s.length; i++) {
    if (s[i] === '\\') {
      let j = i; while (s[j] === '\\') j++;
      const run = s.slice(i, j);
      out += s[j] === '|' || (s[j] === '[' && activeBracketAt(s, j)) ? run + run : run;
      i = j - 1;
    } else if (s[i] === '|') out += '\\|';
    else if (s[i] === '[' && activeBracketAt(s, i)) out += '\\[';
    else if (s[i] === '\r') { if (s[i + 1] === '\n') i++; out += '<br>'; }
    else out += s[i] === '\n' ? '<br>' : s[i];
  }
  return out.trim();
};
const ENTITY_TAG = /&(?:#38;)*#60;(?!br>)[A-Za-z/!?]/;
let level = [''], tagRows = 0, tagSame = 0;
for (let len = 1; len <= 5; len++) {
  level = level.flatMap(p => TAG_ALPHABET.map(c => p + c));
  for (const s of level) {
    const e = escMd(s);
    const row = `| x | ${e} | y |`;
    assert.ok(!hasLiveTag(e), `no live tag is left in the output — ${JSON.stringify(s)} -> ${JSON.stringify(e)}`);
    assert.strictEqual(commonMarkCells(row).length, 3, `one cell — ${JSON.stringify(s)}`);
    assert.strictEqual(unescMd(cellsOf(row)[1]), norm(s), `read back as typed — ${JSON.stringify(s)}`);
    if (!ENTITY_TAG.test(s)) {
      const disk = PREV_ESC(s);
      if (!hasLiveTag(s)) { assert.strictEqual(e, disk, `no tag: the bytes 1.67.0 wrote — ${JSON.stringify(s)}`); tagSame++; }
      assert.strictEqual(unescMd(disk), norm(s), `a cell 1.67.0 wrote still loads as the value it was — ${JSON.stringify(s)}`);
    }
    tagRows++;
  }
}
eq(tagRows > 400000 && tagSame > 0, true, `${tagRows} strings swept, ${tagSame} of them held to 1.67.0's bytes`);

console.log(`PASS — every escaped cell reads back through the escape's inverse, and stays put across saves (${checks} checks, ${rowsChecked + tagRows} strings swept).`);
