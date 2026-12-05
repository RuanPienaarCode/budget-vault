'use strict';
/* Receipts — the pure half of the Food page. The file contract, how a product
   is filed into a food category, which bank line a receipt belongs to, and
   what a period's receipts add up to. No DOM, no obsidian import; guarded by
   tests/receipt-file.test.cjs.

   WHAT A RECEIPT IS. One markdown file per till slip, under
   <budget>/Receipts/<YYYY-MM>/, holding one table row per product line. NOT a
   split of the bank transaction: a forty-line Checkers slip as forty split
   rows would bury the Transactions page and run every one of them through
   every total the app has. The bank line stays one Food row, its budget
   figures do not move, and the receipt sits beside it as the itemised
   account of where that one figure went.

   THE LINK TO THE BANK LINE IS DERIVED, NEVER STORED. A receipt is matched to
   a transaction on load by amount and date (matchReceipts below), so a slip
   saved before the statement is imported links itself the moment the
   statement arrives, and a statement re-imported with a corrected date
   cannot leave a stale pointer behind. The app argues, it does not correct:
   an unmatched receipt is shown as unmatched, never quietly attached to the
   nearest thing.

   HOW A PRODUCT IS FILED, in order:
     1. the receipt row's own Category cell — a hand edit always wins;
     2. Receipts/Food Items.md, keyed by barcode (or name) — the household's
        memory, written every time someone recategorises on the Food page;
     3. guessCategory's keyword rules below — a first guess for a product
        nobody has filed yet, which the review table shows before saving.
   `Healthy` is the slip's own (V) — Discovery Vitality HealthyFood — or the
   map's flag. It is a flag beside the category, not a category: a chicken is
   both Meat & fish and healthy. */

const { parseFrontmatter, parseMdTable, parseMdTableWithSeparator, findTable, yamlStr, isTableSeparator } = require('./markdown');
const {
  SCHEMAS, headerLines, rowLine, rowToObject,
  attachExtraCells, extraColsOf, headerLinesWithExtras, rowLineWithExtras,
} = require('./table-schema');
const { safeSeg } = require('./vault-path');
const { roundCents } = require('./amount');

const RECEIPTS_DIR = 'Receipts';
const FOOD_ITEMS_FILE = 'Receipts/Food Items.md';

/* The starter list. A reader adds a category by typing a new name in the
   picker; these are only what the picker offers before anyone has. */
const FOOD_CATEGORIES = [
  'Meat & fish', 'Dairy & eggs', 'Cheese', 'Fruit & veg', 'Bakery', 'Pantry',
  'Snacks & chocolate', 'Drinks', 'Wine & alcohol', 'Household', 'Other',
];
const OTHER = 'Other';

/* Keyword rules over the slip's abbreviated names (TASTC BRWN, CLOVR FCRM,
   SPKKO SAMAN). ORDER IS THE RULE: the first match wins, so the exceptions
   sit above the words they would otherwise fall into — tinned TOM ONION 410G
   is Pantry before ONION makes it veg, CHICKPEAS is Pantry before CHIC makes
   it meat, BUTTERNUT is veg because BUTTER\b does not match it. No lookbehind
   anywhere (iOS 15 WebKit parses the whole bundle as one; a lookbehind is a
   SyntaxError that takes every page down). */
/** @type {Array<[string, RegExp]>} */
const RULES = [
  ['Household', /CHECKOUT BAG|\bBAG CH\b|\b[12]PL\b|TOILET|TISSUE|SERVIETTE|CANDLE|PRICES \d|DETERG|DISHWASH|BLEACH|SPONGE|\bFOIL\b|SOAP\b|BATTER(Y|IES)/],
  ['Wine & alcohol', /WINE|MERLOT|SAUV|SHIRAZ|CABERNET|CHARDON|PINOT|PINOTAGE|\bROSE\b|\bBRUT\b|BEER|LAGER|CIDER|\bGIN\b|VODKA|WHISK|BRANDY|\bRUM\b|SPIRIT/],
  ['Pantry', /TOM ONION \d+ ?G|BNS TOM|\bTOM PST\b|TPSTE|TOMATO PASTE|CHICKPEA|PEANUT BUTTER|PNUTB|SAUCE/],
  /* Above Dairy, so CADBURY DAIRY MILK is chocolate and not milk. */
  ['Snacks & chocolate', /CHOC|CADBRY|CADBURY|LINDT|JUNGLE BAR|CHIPS|CRISPS|FLANAGAN|SANTA ANNA|TRIGZ|SALTCRX|BISCUIT|COOKIE|PNUT&RAISN|BUTTANUTT|DATE BALL|COCOA|SWEETS|POPCORN|\bNUTS\b/],
  ['Cheese', /CHEESE|\bCHS\b|CHED|GOUD|MOZZ|FETA|PARMES|BRIE|CAMEMB|HALLOUMI|PRSDNT|PRESIDENT/],
  ['Dairy & eggs', /\bEGGS?\b|MILK|FCRM|\bFC \d|BUTTR\b|BUTTER\b|YOG|CREAM|FRSCRM|CRYSTV/],
  ['Meat & fish', /CHIC|CHICKEN|BEEF|MINCE|PORK|LAMB|STEAK|WORS|SAUSAGE|BACON|\bHAM\b|HAKE|HADDOCK|SALMON|TUNA|SARDINE|MUSSL|PRAWN|FISH|ESPETADA|BILTONG|DROEWORS/],
  ['Bakery', /\bROLLS?\b|BREAD|CIABATTA|PITA|MUFFIN|SDGH|SOURDOUGH|BAGEL|TORTILLA|\bBUNS?\b|HAMBRGR|CROISS|RUSK/],
  ['Drinks', /RED BULL|COKE|COCA|FANTA|SPRITE|JUICE|LIQUI|\bTEA\b|TEABAG|ROOIBOS|FIVROS|FIVE ROSES|JOKO|COFFEE|NESCAFE|WATER|REHIDRAT|ENERGADE|POWERADE|CORDIAL|OROS/],
  ['Fruit & veg', /ONION|\bTOM\b|TOMATO|\bAVO\b|CUCUMB|LETTUCE|SWTPOT|SWEET ?POT|POTATO|BUTTERNUT|PUMPKN|PUMPKIN|CARROT|BROCCOLI|SPINACH|CABBAGE|SWEETCORN|MSHRM|MUSHROOM|GARLIC|GINGER|LEMON|\bLIME|BANANA|APPLE|\bAPL\b|PEARS?\b|MANDARIN|ORANGE|STRAWBERRY|BLUEBERRY|BERR(Y|IES)|GRAPE|MANGO\b|PEPPERS?\b|CELERY|TANGO|MCCAIN/],
  ['Pantry', /RICE|TASTI?C\b|SPKKO|SAMAN|LENTIL|WHLNTL|BEANS?\b|\bBNS\b|PASTA|MACARONI|SPAGH|OATS|CEREAL|PRONUTRO|SUGR|SUGAR|FLOUR|HONEY|\bHNY\b|PNUTB|PEANUT|SIMPLE TRTH|NOLA|MAYO|SAUCE|C&B|PASTE|MASALA|SPICE|ROBERTSON|STOCK|\bOIL\b|VINEGAR|\bSALT\b|\bJAM\b/],
];

/* Checkers' own fresh-produce barcodes start 600367; used only when no word
   matched, because the same prefix also carries the in-store bakery's pita
   and a coconut date ball. */
const FRESH_PREFIX = /^600367/;

function guessCategory(name, barcode) {
  const n = String(name || '').toUpperCase();
  for (const [cat, re] of RULES) if (re.test(n)) return cat;
  if (FRESH_PREFIX.test(String(barcode || ''))) return 'Fruit & veg';
  return OTHER;
}

/* Case- and space-folded, so "Clovr fcrm 2L" and "CLOVR  FCRM 2L" are one
   product to a reader typing it in by hand. */
const fold = s => String(s || '').toLowerCase().replace(/\s+/g, ' ').trim();

/* The key a product is remembered by: its barcode, or its folded name for a
   line typed without one. `#` cannot start a barcode, so the two never meet. */
const itemKey = it => (it.barcode ? String(it.barcode).trim() : '#' + fold(it.name));

/* Food Items.md as the ORDERED list of rows the household's file holds, plus
   the columns it carries past the schema's four ("My note", say).

   This used to read straight into a Map keyed by barcode, which is a lookup
   and not a file: two rows sharing a barcode collapsed to the last, a row with
   neither a barcode nor a name was dropped, and a column the schema does not
   model was never read, so every receipt save rewrote the file without them
   (2026-12 audit). A row here is whatever the table held, in the order it
   held it; a cell past the schema's columns rides along on `extraCells`
   (table-schema.js attachExtraCells, the same carrying the flat tables use)
   and `extraCols` has the header and separator cells those belong under, or
   is null for a file that has none. The row is only an object to look things
   up by; what is written back is these rows. */
function parseFoodItemsTable(text) {
  if (!text) return { rows: [], extraCols: null };
  const schema = SCHEMAS.foodItems;
  const known = schema.columns.length;
  const { header, sep, dataRows } = parseMdTableWithSeparator(parseFrontmatter(text).body, schema.columns[0].header);
  const rows = dataRows.map(c => attachExtraCells(rowToObject(schema, c), known, c));
  return { rows, extraCols: extraColsOf(known, header, sep, dataRows) };
}

/* Food Items.md -> Map(key -> { barcode, name, category, healthy }), the
   lookup the Food page files a fresh line with (suggestFiling).

   The FIRST row of a key wins. It was the last, by accident of Map.set, and
   that is the one thing this changes: mergeFoodItems below updates the first
   row of a key, so a lookup that answered with a later one would never show
   an update the household had just made. A row with neither a barcode nor a
   name is not a product and is not a key. */
function parseFoodItems(text) {
  const map = new Map();
  for (const r of parseFoodItemsTable(text).rows) {
    if (!r.barcode && !r.name) continue;
    const k = itemKey(r);
    if (!map.has(k)) map.set(k, r);
  }
  return map;
}

/* What follows a table: nothing, or ONE blank line and then the text. The
   blank line is content — a line straight under a table is another row of
   it in GFM and in Obsidian's reader, so a note the reader wrote under a
   receipt became a broken table row the first time a product was re-filed. */
function afterTable(trail) {
  const t = trail == null ? '' : String(trail).replace(/^\s+/, '');
  return t ? ['', t] : [''];
}

/* `rows` is parseFoodItemsTable's list, written in the order it holds and
   never sorted: the household may have ordered it, and a row that moved on
   every save would read as an edit in their sync history. (A Map is still
   accepted, in its insertion order.) A product the file has not met is
   appended by mergeFoodItems, so a new file lists products in the order they
   were first filed. `extraCols` puts the household's own columns back, header
   and cells, after the schema's. */
function serializeFoodItems(rows, { lead = null, trail = null, extraCols = null } = {}) {
  const list = rows instanceof Map ? [...rows.values()] : rows;
  const schema = SCHEMAS.foodItems;
  const [h, sep] = extraCols ? headerLinesWithExtras(schema, extraCols) : headerLines(schema);
  const head = lead != null ? lead.replace(/\s+$/, '') : [
    '---', 'kind: food-items', '---', '',
    '# Food items', '',
    'How each product on a receipt is filed. Change a category here or on the Food page;',
    'every receipt carrying that barcode follows it.', '',
  ].join('\n');
  return [head, ...(lead != null ? [''] : []), h, sep,
    ...list.map(r => (extraCols ? rowLineWithExtras(schema, r, extraCols) : rowLine(schema, r))),
    ...afterTable(trail)].join('\n').replace(/\n*$/, '\n');
}

/* The category and healthy flag a fresh line arrives with, before anyone
   has looked at it. */
function suggestFiling(it, map) {
  const k = map && map.get(itemKey(it));
  return {
    category: (k && k.category) || guessCategory(it.name, it.barcode),
    healthy: !!(it.healthy || (k && k.healthy)),
    known: !!(k && k.category),
  };
}

/* Fold newly filed lines into the household's memory: `rows` is
   parseFoodItemsTable's list, changed in place. Returns whether anything
   changed, so the caller writes Food Items.md only when it did. An entry keeps
   the NAME it was first remembered by (a later OCR misread must not rename a
   product the household already knows) and takes the newest category and
   healthy flag.

   A line matches the FIRST row carrying its key, and only that one. Two rows
   can legitimately share a barcode (a "Milk 1L" and a "Milk 1L full cream"
   under one code), and nothing in them says which the household meant, so the
   second is left exactly as written rather than rewritten on a guess. The
   first is the row parseFoodItems' lookup returns, so it is also the update
   the next receipt will see. A row is updated by assigning into it, which
   keeps the cells of a column the schema does not model. A product no row
   carries is appended; nothing is deleted and nothing moves. */
function mergeFoodItems(rows, items) {
  let changed = false;
  for (const it of items) {
    if (!it.barcode && !it.name) continue;
    const k = itemKey(it);
    const prev = rows.find(r => (r.barcode || r.name) && itemKey(r) === k);
    const next = { barcode: it.barcode || '', name: it.name, category: it.category, healthy: !!it.healthy };
    if (prev && prev.category === next.category && !!prev.healthy === next.healthy) continue;
    if (prev) Object.assign(prev, next, { name: prev.name || next.name });
    else rows.push(next);
    changed = true;
  }
  return changed;
}

/* Of a period's grocery spend on the bank, how much a matched slip accounts
   for. Grocery spend is every line the caller calls food PLUS every line a
   slip matched, whatever it is filed under: a Checkers charge split in two
   (its parent excluded, its parts not statement lines) or filed under
   Household is still shopping a receipt describes. Counted on one side only,
   this read 100% for a month holding a split Checkers charge (spec review,
   22 Oct 2026); as a union it cannot pass 100%.

   lines: [{ key, date, amount }] statement lines; matchedKeys: Set of keys;
   isFood(line) -> boolean, the budget's own reading of the line.
   -> { spend, covered } */
function coverage(lines, matchedKeys, start, end, isFood) {
  let spend = 0, covered = 0;
  for (const t of lines) {
    if (t.date < start || t.date > end || !(t.amount < 0)) continue;
    const matched = matchedKeys.has(t.key);
    if (matched || isFood(t)) spend += -t.amount;
    if (matched) covered += -t.amount;
  }
  return { spend: r2(spend), covered: r2(covered) };
}

/* Receipts/2026-10/2026-10-03 Checkers Sampletown 1633.md. The time is in
   the name because a household that shops twice on a Saturday has two slips
   that would otherwise collide; the store because "2026-10-03.md" says
   nothing in a file list. */
function receiptPath({ date, store, time }) {
  const month = String(date || '').slice(0, 7) || 'undated';
  const t = String(time || '').replace(':', '');
  const name = safeSeg([date || 'undated', store || 'Receipt', t].filter(Boolean).join(' '));
  return `${RECEIPTS_DIR}/${month}/${name}.md`;
}

const r2 = v => roundCents(Number(v) || 0);

function serializeReceipt(r, { lead = null, trail = null } = {}) {
  const [h, sep] = headerLines(SCHEMAS.receiptItems);
  const head = lead != null ? lead.replace(/\s+$/, '') : [
    '---', 'kind: receipt',
    `receipt_store: ${yamlStr(r.store || '')}`,
    `receipt_date: ${r.date || ''}`,
    `receipt_time: ${yamlStr(r.time || '')}`,
    `receipt_total: ${r2(r.total).toFixed(2)}`,
    '---', '',
    `# ${r.store || 'Receipt'} · ${r.date || ''}${r.time ? ' ' + r.time : ''}`, '',
  ].join('\n');
  const rows = r.items.map(it => rowLine(SCHEMAS.receiptItems, it));
  return [head, ...(lead != null ? [''] : []), h, sep, ...rows,
    ...afterTable(trail)].join('\n').replace(/\n*$/, '\n');
}

function parseReceiptFile(text, rel) {
  const { fm, body } = parseFrontmatter(text);
  const rows = parseMdTable(body, SCHEMAS.receiptItems.columns[0].header).slice(1);
  const items = rows.map(c => rowToObject(SCHEMAS.receiptItems, c)).filter(it => it.name || it.barcode);
  const total = Number(String(fm.receipt_total || '').replace(/[^0-9.-]/g, ''));
  const date = /^\d{4}-\d{2}-\d{2}$/.test(String(fm.receipt_date || '')) ? String(fm.receipt_date) : '';
  return {
    rel,
    store: String(fm.receipt_store || ''),
    date,
    time: String(fm.receipt_time || ''),
    total: Number.isFinite(total) && String(fm.receipt_total || '').trim() !== '' ? total : null,
    items,
  };
}

/* The cells of one table line, raw (untrimmed, still \|-escaped), with what
   surrounds them — leading space, trailing pipe, trailing space — so a line
   can be put back together to the byte. The same scan markdown.js's
   parseMdTable makes (a pipe preceded by a backslash is text, a trailing
   pipe is dropped only when unescaped), kept here because that module does
   not export it and a line this file patches must split exactly as the
   loader splits it. */
function lineCells(line) {
  const lead = line.match(/^\s*/)[0];
  const rest = line.slice(lead.length);
  const tailWs = rest.match(/\s*$/)[0];
  const core = rest.slice(1, rest.length - tailWs.length);       // rest starts with '|'
  const trailPipe = core.endsWith('|') && core[core.length - 2] !== '\\';
  const inner = trailPipe ? core.slice(0, -1) : core;
  const cells = [];
  let cur = '';
  for (let i = 0; i < inner.length; i++) {
    if (inner[i] === '|' && inner[i - 1] !== '\\') { cells.push(cur); cur = ''; }
    else cur += inner[i];
  }
  cells.push(cur);
  return { lead, cells, trailPipe, tailWs };
}

/* A cell's new text, keeping the space the reader (or the writer before
   them) padded it with. A cell that was blank or missing gets the plain
   " value " the serializer writes. */
function withCellText(raw, value) {
  if (!raw.trim()) return ` ${value} `;
  return raw.match(/^\s*/)[0] + value + raw.match(/\s*$/)[0];
}

/* Re-file every row of one receipt carrying `key`, leaving everything else in
   the file byte for byte: the frontmatter, the heading, a line the reader
   added, the header and divider rows, every row that does not carry the key,
   a hand-added column's cells, and a row with neither a name nor a barcode
   (which the loader skips but the reader can see, and whose money is part of
   the slip). The only bytes that change are the Category and/or Healthy cell
   of a matching row.

   This used to parse the receipt, edit the items and serialise the lot, which
   wrote back only what the schema's seven columns hold: an extra "Note"
   column and a hand-typed R20 bag-levy row vanished the first time an
   unrelated product was re-filed (audit, 16 Nov 2026). Patching the cells in
   place is the narrower write, so there is nothing else to lose.

   Returns null when nothing in this file changed, so the caller writes only
   the files that did. */
function refileReceiptText(text, key, { category, healthy }) {
  const schema = SCHEMAS.receiptItems;
  const catCol = schema.columns.findIndex(c => c.key === 'category');
  const healthCol = schema.columns.findIndex(c => c.key === 'healthy');
  const lines = String(text).split('\n');
  const run = findTable(lines, schema.columns[0].header);
  if (!run) return null;
  let changed = false;
  for (let i = run.start + 1; i < run.end; i++) {
    const t = lines[i].trim();
    if (isTableSeparator(t)) continue;                           // the divider row, with or without its trailing pipe
    const parts = lineCells(lines[i]);
    const it = rowToObject(schema, parts.cells.map(c => c.trim()));
    if (!(it.name || it.barcode) || itemKey(it) !== key) continue;
    let rowChanged = false;
    const put = (col, row) => {
      while (parts.cells.length <= col) parts.cells.push(' ');
      parts.cells[col] = withCellText(parts.cells[col], schema.columns[col].write(row));
      rowChanged = true;
    };
    if (category != null && it.category !== category) put(catCol, { category });
    if (healthy != null && !!it.healthy !== !!healthy) put(healthCol, { healthy: !!healthy });
    if (!rowChanged) continue;
    lines[i] = parts.lead + '|' + parts.cells.join('|') + (parts.trailPipe ? '|' : '') + parts.tailWs;
    changed = true;
  }
  return changed ? lines.join('\n') : null;
}

const paidOf = it => r2((it.amount || 0) + (it.discount || 0));
const receiptPaid = r => r2(r.items.reduce((a, it) => a + paidOf(it), 0));

/* Is this slip one already saved? Same shop (trimmed, case- and space-folded),
   same date, same total to the cent, and — only when BOTH carry a time — the
   same time. Two shops' slips can share a total and a day, and a household
   that shops twice on a Saturday has two slips of the same shop; the time is
   what tells those apart, so it decides whenever it can. A slip typed with no
   time cannot be told apart that way, so it is the same slip.

   A saved receipt with no total in its frontmatter is compared by what its
   lines add up to, which is the figure the Food page shows for it.
   Returns the saved receipt that matches, else null. The Food page asks the
   reader before it writes the second copy; this only decides whether to ask. */
function findDuplicateReceipt(saved, slip) {
  const cents = v => Math.round((Number(v) || 0) * 100);
  const totalOf = r => (r.total != null ? r.total : receiptPaid(r));
  const store = fold(slip.store);
  const time = String(slip.time || '').trim();
  for (const r of saved || []) {
    if (fold(r.store) !== store || r.date !== slip.date) continue;
    if (cents(totalOf(r)) !== cents(totalOf(slip))) continue;
    const rt = String(r.time || '').trim();
    if (rt && time && rt !== time) continue;
    return r;
  }
  return null;
}

/* Which bank line each receipt is the slip for.

   Same amount to the cent, and a bank date from the day before the slip to
   five days after — card lines post late, and a statement dated in the
   bank's timezone can land a late-evening slip on the previous day. Among
   candidates, one whose description names the store's first word wins, then
   the nearest date. One to one: a bank line claimed by one slip is not
   offered to the next, which is what keeps two R48.00 shops in one week
   from both claiming the first.

   txs: [{ key, date, amount, desc }] with amount negative for money out.
   -> Map(receipt.rel -> tx) */
function matchReceipts(receipts, txs) {
  const out = new Map();
  const used = new Set();
  const day = iso => Date.parse(iso + 'T00:00:00Z') / 86400000;
  const ordered = receipts.filter(r => r.date && r.total != null).slice()
    .sort((a, b) => a.date.localeCompare(b.date) || String(a.time).localeCompare(String(b.time)));
  for (const r of ordered) {
    const want = Math.round(r.total * 100);
    const word = fold(r.store).split(' ')[0] || '';
    let best = null;
    for (const t of txs) {
      if (used.has(t.key) || !t.date) continue;
      if (Math.round(-t.amount * 100) !== want) continue;
      const gap = day(t.date) - day(r.date);
      if (!(gap >= -1 && gap <= 5)) continue;
      const named = word && fold(t.desc).includes(word) ? 0 : 1;
      const score = named * 100 + Math.abs(gap);
      if (!best || score < best.score) best = { t, score };
    }
    if (best) { used.add(best.t.key); out.set(r.rel, best.t); }
  }
  return out;
}

/* The Items table's row for a line: its product NAME, folded — not its
   barcode. The same tin from two suppliers carries two barcodes, and two
   "TOM ONION 410G" rows read to a household as a duplicate (Ruan, 22 Oct
   2026). The barcodes are kept as the row's `members`, which is what
   re-filing the row writes to. Filing itself (Food Items.md, the receipt's
   Category cell) stays per barcode. */
const nameKey = it => '#' + fold(it.name);

/* Rows are joined both ways: one barcode under two spellings (an OCR
   misread, a renamed product) is still one product, and so are two
   barcodes under one name. Union-find over barcode and name keys; a row's
   key is whichever of its keys was seen first. */
function rowKeysFor(receipts) {
  const parent = new Map();
  const find = k => {
    if (!parent.has(k)) parent.set(k, k);
    let r = k;
    while (parent.get(r) !== r) r = parent.get(r);
    parent.set(k, r);
    return r;
  };
  for (const r of receipts) {
    for (const it of r.items) {
      const a = find(nameKey(it));
      const b = find(itemKey(it));
      if (a !== b) parent.set(b, a);
    }
  }
  return it => find(nameKey(it));
}

/* What the receipts dated inside [start, end] (ISO, inclusive) say was
   bought. Every figure is what was PAID — price plus its discount — so a
   category total agrees with the slip total it came from. */
function foodSummary(receipts, start, end) {
  /* Oldest first, so "the latest receipt names it" below is true — the
     loader hands receipts over newest first for the list, and walking that
     order let the OLDEST slip's name and category win the Items row. */
  const byDate = receipts.filter(r => r.date)
    .sort((a, b) => a.date.localeCompare(b.date) || String(a.time).localeCompare(String(b.time)));
  const inRange = byDate.filter(r => r.date >= start && r.date <= end);
  /* Price history runs back past the period: a product bought once a month
     has one price per month, and a history cut at the period edge could
     never show it moving. Up to `end`, never past it — a later slip is not
     history yet for the period being looked at. */
  const rowKey = rowKeysFor(byDate);
  const history = new Map();
  for (const r of byDate) {
    if (r.date > end) break;
    for (const it of r.items) {
      const k = rowKey(it);
      if (!history.has(k)) history.set(k, []);
      history.get(k).push({ date: r.date, amount: it.amount || 0 });
    }
  }
  const cats = new Map();
  const products = new Map();
  let spend = 0, saved = 0, healthy = 0, uncategorised = 0;
  for (const r of inRange) {
    for (const it of r.items) {
      const paid = paidOf(it);
      const cat = it.category || OTHER;
      spend += paid;
      /* Other is the bucket guessCategory drops a product into when no rule
         knows it, and a blank Category cell lands there too — both read to a
         household as "nobody has filed this yet", which is what the Food
         page's Categorised tile counts. */
      if (cat === OTHER) uncategorised += paid;
      saved -= (it.discount || 0);
      if (it.healthy) healthy += paid;
      const c = cats.get(cat) || { category: cat, amount: 0, lines: 0 };
      c.amount += paid; c.lines++;
      cats.set(cat, c);
      const k = rowKey(it);
      const p = products.get(k) || { key: k, barcode: it.barcode || '', name: it.name, category: cat, healthy: !!it.healthy, amount: 0, count: 0, prices: history.get(k) || [], members: new Map() };
      p.amount += paid; p.count++;
      p.members.set(itemKey(it), { barcode: it.barcode || '', name: it.name });
      /* The latest receipt names it — a slip that spelled it better wins. */
      p.name = it.name || p.name; p.category = cat; p.healthy = !!it.healthy;
      products.set(k, p);
    }
  }
  const byCategory = [...cats.values()].map(c => ({ ...c, amount: r2(c.amount) }))
    .sort((a, b) => b.amount - a.amount || a.category.localeCompare(b.category));
  const items = [...products.values()].map(p =>
    ({ ...p, members: [...p.members.values()], amount: r2(p.amount), lastPrice: p.prices.length ? p.prices[p.prices.length - 1].amount : 0 })).sort((a, b) => b.amount - a.amount || a.name.localeCompare(b.name));
  spend = r2(spend);
  uncategorised = r2(uncategorised);
  return {
    receipts: inRange.length,
    spend,
    /* Categorised is spend less the Other bucket, not a second running sum:
       two sums each rounded to the cent could leave the halves a cent apart
       from the total they split. */
    categorised: r2(spend - uncategorised),
    uncategorised,
    saved: r2(saved),
    healthy: r2(healthy),
    healthyShare: spend > 0 ? healthy / spend : 0,
    byCategory,
    items,
  };
}

/* Spend per food category per period, for the Food page's chart.

   `periods`: [{ key, start, end }] oldest first. A period holding no receipt
   at all is NOT covered and gets null everywhere — the receipts start when the
   household started saving them, and drawing the months before that as zero
   would chart a frugality that never happened (the Dashboard trend's rule).
   Inside a covered period a category with nothing bought is a real 0.
   Categories come biggest-first over the whole window, so the chart's legend
   and its colours are stable as the range changes.
   -> { covered[], totals[], categories[], series: { [category]: values[] } } */
function foodTrend(receipts, periods) {
  const covered = periods.map(() => false);
  const sums = periods.map(() => new Map());
  const overall = new Map();
  for (const r of receipts) {
    if (!r.date) continue;
    const i = periods.findIndex(p => r.date >= p.start && r.date <= p.end);
    if (i < 0) continue;
    covered[i] = true;
    for (const it of r.items) {
      const cat = it.category || OTHER;
      const paid = paidOf(it);
      sums[i].set(cat, (sums[i].get(cat) || 0) + paid);
      overall.set(cat, (overall.get(cat) || 0) + paid);
    }
  }
  const categories = [...overall.keys()]
    .sort((a, b) => overall.get(b) - overall.get(a) || a.localeCompare(b));
  const series = {};
  for (const cat of categories) series[cat] = sums.map((m, i) => (covered[i] ? r2(m.get(cat) || 0) : null));
  const totals = sums.map((m, i) => (covered[i] ? r2([...m.values()].reduce((a, v) => a + v, 0)) : null));
  return { covered, totals, categories, series };
}

/* How one product's shelf price moved inside a window: its first purchase on
   or after `start` against its latest. A purchase before the window is not
   its starting price — "up 20% over 3 months" has to mean those 3 months.
   Price, not paid: a discount is a deal, not the shelf price changing.
   -> { first, last, change, pct, n } or null when nothing was bought. */
function priceChange(prices, start) {
  const inWindow = (prices || []).filter(p => p.date >= start)
    .sort((a, b) => a.date.localeCompare(b.date));
  if (!inWindow.length) return null;
  const first = inWindow[0].amount;
  const last = inWindow[inWindow.length - 1].amount;
  const change = r2(last - first);
  return { first, last, change, pct: first ? Math.round((change / first) * 10000) / 10000 : 0, n: inWindow.length };
}

/* Each Items row of one period against the same product in the period
   before: what was spent on it then, at what price, and how this period
   differs. Rows are matched by the same key foodSummary gives them, which
   is stable across periods because rowKeysFor joins over every receipt.
   -> Map(row key -> { spent, price, spentChange, priceChange } | null when
   the product was not bought last period). */
function versusLastPeriod(current, previous) {
  const prev = new Map(previous.items.map(it => [it.key, it]));
  const out = new Map();
  for (const it of current.items) {
    const p = prev.get(it.key);
    if (!p) { out.set(it.key, null); continue; }
    /* The last price PAID in that period, not the history's latest — the
       history runs up to the period's end, which is where p sits already. */
    const price = p.lastPrice;
    out.set(it.key, {
      spent: p.amount, price,
      spentChange: r2(it.amount - p.amount),
      priceChange: r2(it.lastPrice - price),
    });
  }
  return out;
}

module.exports = {
  foodTrend, priceChange, versusLastPeriod,
  RECEIPTS_DIR, FOOD_ITEMS_FILE, FOOD_CATEGORIES, OTHER,
  guessCategory, fold, itemKey, suggestFiling, mergeFoodItems, coverage,
  parseFoodItems, parseFoodItemsTable, serializeFoodItems,
  receiptPath, serializeReceipt, parseReceiptFile, refileReceiptText,
  paidOf, receiptPaid, matchReceipts, foodSummary, findDuplicateReceipt,
};
