// Remove pointers from pointers.master.short.*.js that duplicate data/pointers.ru.js.
// Rule: content-word containment >= 0.70 (distinct words of the pointer, minus the 9 most
// generic ones occurring in >15% of main pointers, that also occur in the best-matching
// main pointer). Pointers with <4 content words are kept (too short to judge).
// Outputs: *.clean.js files, pointers.master.short.all.removed-vs-main.js, clean-report.json
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const THRESHOLD = 0.70;
const dir = path.dirname(new URL(import.meta.url).pathname);
const root = path.resolve(dir, '..');

const normToks = (s) => new Set(s.toLowerCase().replace(/ё/g, 'е').replace(/[^\p{L}\p{N}]+/gu, ' ').split(/\s+/).filter(Boolean));
const main = (await import(pathToFileURL(path.join(root, 'data/pointers.ru.js')).href)).default;
const mainToks = main.map((p) => normToks(p.text));
const df = new Map();
for (const ts of mainToks) for (const w of ts) df.set(w, (df.get(w) || 0) + 1);
const generic = new Set([...df.entries()].filter(([, c]) => c > 0.15 * main.length).map(([w]) => w));
const content = (ts) => new Set([...ts].filter((w) => !generic.has(w)));
const mainContent = mainToks.map(content);
const index = new Map();
mainContent.forEach((ts, i) => { for (const w of ts) { if (!index.has(w)) index.set(w, []); index.get(w).push(i); } });

function bestMatch(text) {
  const ts = content(normToks(text));
  if (ts.size < 4) return { cont: 0, jac: 0, mainIdx: -1, inter: 0, ntok: ts.size };
  const cand = new Map();
  for (const w of ts) for (const mi of index.get(w) || []) cand.set(mi, (cand.get(mi) || 0) + 1);
  let best = { cont: 0, jac: 0, mainIdx: -1, inter: 0, ntok: ts.size };
  for (const [mi, inter] of cand) {
    const cont = inter / ts.size;
    if (cont > best.cont) best = { cont, jac: inter / (ts.size + mainContent[mi].size - inter), mainIdx: mi, inter, ntok: ts.size };
  }
  return best;
}

function esc(s) { return s.replace(/\\/g, '\\\\').replace(/`/g, '\\`').replace(/\$\{/g, '\\${'); }
function writePointers(filePath, arr) {
  const lines = ['export default ['];
  arr.forEach((p, i) => {
    lines.push('  {', `    number: ${i + 1},`, '    text: `' + esc(p.text.trim()) + '`,', '    source: "Хочу Ясности",', `    tags: ${JSON.stringify(p.tags)}`, '  }' + (i === arr.length - 1 ? '' : ','));
  });
  lines.push('];', '');
  fs.writeFileSync(filePath, lines.join('\n'), 'utf-8');
}

const inputs = {
  all: 'pointers.master.short.all.js',
  channel: 'pointers.master.short.channel.js',
  bezkommentariev: 'pointers.master.short.bezkommentariev.js',
  grade1: 'pointers.master.short.grade1.js',
  media: 'pointers.master.short.media.js',
};
const report = { threshold: THRESHOLD, genericWords: [...generic], files: {}, removed: [] };
const removedAll = [];

for (const [key, fname] of Object.entries(inputs)) {
  const arr = (await import(pathToFileURL(path.join(dir, fname)).href)).default;
  const kept = [];
  let removed = 0;
  for (const p of arr) {
    const m = bestMatch(p.text);
    if (m.cont >= THRESHOLD) {
      removed++;
      if (key === 'all') {
        removedAll.push(p);
        report.removed.push({ text: p.text, tags: p.tags, mainNumber: m.mainIdx + 1, containment: +m.cont.toFixed(3), jaccard: +m.jac.toFixed(3), sharedWords: m.inter, pointerWords: m.ntok });
      }
    } else kept.push(p);
  }
  const outName = fname.replace('.js', '.clean.js');
  writePointers(path.join(dir, outName), kept);
  // verify clean file: sequential numbers + max remaining containment
  const chk = (await import(pathToFileURL(path.join(dir, outName)).href)).default;
  let maxCont = 0;
  for (const p of chk) { const mm = bestMatch(p.text); if (mm.cont > maxCont) maxCont = mm.cont; }
  report.files[key] = { before: arr.length, removed, after: chk.length, sequential: chk.every((p, i) => p.number === i + 1), maxRemainingContainment: +maxCont.toFixed(3) };
  console.log(`${outName}: ${arr.length} -> ${chk.length} (removed ${removed}, maxRemainingCont=${maxCont.toFixed(2)})`);
}
writePointers(path.join(dir, 'pointers.master.short.all.removed-vs-main.js'), removedAll);
fs.writeFileSync(path.join(dir, 'clean-report.json'), JSON.stringify(report, null, 2), 'utf-8');
console.log('removed file:', removedAll.length, 'pointers');
