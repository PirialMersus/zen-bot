// Merge tmp-master-pointers/out/*.js batch files into per-group + combined drafts.
// - reindexes numbers per file
// - drops exact-normalized duplicates (against data/pointers.ru.js and within the draft)
// - drops near-duplicates with token containment >= 0.85 (keeps first)
// Writes: pointers.master.short.<group>.js, pointers.master.short.all.js, merge-report.json
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const tmpDir = path.join(root, 'tmp-master-pointers');
const outDir = path.join(tmpDir, 'out');
const srcDir = path.join(tmpDir, 'src');

const norm = (s) => s.toLowerCase().replace(/ё/g, 'е').replace(/[^\p{L}\p{N}]+/gu, ' ').replace(/\s+/g, ' ').trim();
const tokens = (s) => new Set(norm(s).split(' ').filter(Boolean));

function esc(s) { return s.replace(/\\/g, '\\\\').replace(/`/g, '\\`').replace(/\$\{/g, '\\${'); }
function writePointers(filePath, arr) {
  const lines = ['export default ['];
  arr.forEach((p, i) => {
    lines.push('  {');
    lines.push(`    number: ${i + 1},`);
    lines.push('    text: `' + esc(p.text.trim()) + '`,');
    lines.push('    source: "Хочу Ясности",');
    lines.push(`    tags: ${JSON.stringify(p.tags)}`);
    lines.push('  }' + (i === arr.length - 1 ? '' : ','));
  });
  lines.push('];', '');
  fs.writeFileSync(filePath, lines.join('\n'), 'utf-8');
}

// expected batches from src files
const srcFiles = fs.readdirSync(srcDir).filter((f) => f.endsWith('.txt')).sort();
const missing = [];
const byGroup = { channel: [], bezkommentariev: [], grade1: [], media: [] };
for (const sf of srcFiles) {
  const base = sf.replace(/\.txt$/, '');
  const outPath = path.join(outDir, base + '.js');
  if (!fs.existsSync(outPath)) { missing.push(base); continue; }
  const key = base.startsWith('media-') ? 'media'
    : base.includes('bezkommentariev') ? 'bezkommentariev'
    : base.includes('grade1') ? 'grade1' : 'channel';
  byGroup[key].push({ base, outPath });
}
if (missing.length) {
  console.log('MISSING batches (' + missing.length + '): ' + missing.join(', '));
  process.exit(1);
}

const mainRu = (await import(pathToFileURL(path.join(root, 'data/pointers.ru.js')).href)).default;
const mainNorm = new Set(mainRu.map((p) => norm(p.text)));

// load in a stable order: channel text, channel media, bezk text, bezk media, grade1 text, grade1 media
function mediaGroup(base) {
  if (base.includes('bezkommentariev')) return 'bezkommentariev';
  if (base.includes('grade1')) return 'grade1';
  return 'channel';
}
const ordered = [];
for (const g of ['channel', 'bezkommentariev', 'grade1']) {
  ordered.push(...byGroup[g].map((x) => ({ ...x, group: g, kind: 'text' })));
  ordered.push(...byGroup.media.filter((x) => mediaGroup(x.base) === g).map((x) => ({ ...x, group: g, kind: 'media' })));
}

const seenNorm = new Map();
const kept = []; // {text, tags, group, kind, from}
const dropped = { exactMain: [], exactInternal: [], nearInternal: [] };
const tokenSets = [];
const tokenIndex = new Map(); // word -> [kept indices]

function nearDuplicate(tok, selfIdx) {
  const cand = new Map();
  for (const w of tok) {
    const lst = tokenIndex.get(w);
    if (lst) for (const idx of lst) if (idx !== selfIdx) cand.set(idx, (cand.get(idx) || 0) + 1);
  }
  let best = null;
  for (const [idx, inter] of cand) {
    const other = tokenSets[idx];
    const containment = inter / Math.min(tok.size, other.size);
    if (containment >= 0.85 && inter >= 8) { best = idx; break; }
  }
  return best;
}

for (const item of ordered) {
  const arr = (await import(pathToFileURL(item.outPath).href)).default;
  for (const p of arr) {
    const n = norm(p.text);
    if (mainNorm.has(n)) { dropped.exactMain.push(`${item.base}#${p.number}`); continue; }
    if (seenNorm.has(n)) { dropped.exactInternal.push(`${item.base}#${p.number} = ${seenNorm.get(n)}`); continue; }
    const tok = tokens(p.text);
    const dupIdx = nearDuplicate(tok, -1);
    if (dupIdx !== null) { dropped.nearInternal.push(`${item.base}#${p.number} ~ kept#${dupIdx + 1}`); continue; }
    const keptIdx = kept.length;
    seenNorm.set(n, `${item.base}#${p.number}`);
    tokenSets.push(tok);
    for (const w of tok) { if (!tokenIndex.has(w)) tokenIndex.set(w, []); tokenIndex.get(w).push(keptIdx); }
    kept.push({ text: p.text.trim(), tags: p.tags, group: item.group, kind: item.kind, from: `${item.base}#${p.number}` });
  }
}

// per-group files
const report = { groups: {}, droppedCounts: {}, totalKept: kept.length, totalDropped: dropped.exactMain.length + dropped.exactInternal.length + dropped.nearInternal.length };
for (const g of ['channel', 'bezkommentariev', 'grade1']) {
  const arr = kept.filter((k) => k.group === g);
  writePointers(path.join(tmpDir, `pointers.master.short.${g}.js`), arr);
  report.groups[g] = { total: arr.length, text: arr.filter((k) => k.kind === 'text').length, media: arr.filter((k) => k.kind === 'media').length };
}
const mediaArr = kept.filter((k) => k.kind === 'media');
writePointers(path.join(tmpDir, 'pointers.master.short.media.js'), mediaArr);
report.groups.mediaAll = { total: mediaArr.length };

writePointers(path.join(tmpDir, 'pointers.master.short.all.js'), kept);
report.droppedCounts = { exactMain: dropped.exactMain.length, exactInternal: dropped.exactInternal.length, nearInternal: dropped.nearInternal.length };
report.dropped = dropped;
fs.writeFileSync(path.join(tmpDir, 'merge-report.json'), JSON.stringify(report, null, 2), 'utf-8');

const lens = kept.map((k) => k.text.length).sort((a, b) => a - b);
console.log(JSON.stringify({ ...report.groups, totalKept: kept.length, medianChars: lens[Math.floor(lens.length / 2)], p90Chars: lens[Math.floor(lens.length * 0.9)], maxChars: lens[lens.length - 1], droppedCounts: report.droppedCounts }, null, 2));
