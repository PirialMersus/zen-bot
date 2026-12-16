import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const outDir = process.argv[2] || 'tmp-master-pointers/out';
const allowedTags = new Set(['тишина', 'мудрость', 'рекомендации', 'наблюдения']);
const files = fs.readdirSync(outDir).filter((f) => f.endsWith('.js')).sort();
if (!files.length) { console.log('no outputs in', outDir); process.exit(0); }

let total = 0;
const seen = new Map();
for (const file of files) {
  const full = path.join(outDir, file);
  let arr;
  try { arr = (await import(pathToFileURL(path.resolve(full)).href)).default; }
  catch (e) { console.log(`FAIL(import) ${file}: ${e.message}`); continue; }
  if (!Array.isArray(arr)) { console.log(`FAIL(not-array) ${file}`); continue; }
  const problems = [];
  arr.forEach((p, i) => {
    if (p.number !== i + 1) problems.push(`number ${p.number} != ${i + 1}`);
    if (!p.text || !p.text.trim()) problems.push(`#${i + 1} empty text`);
    if (p.text && p.text.length > 450) problems.push(`#${i + 1} too long ${p.text.length} chars`);
    if (p.text && /`|\$\{/.test(p.text)) problems.push(`#${i + 1} contains backtick/\${`);
    if (!Array.isArray(p.tags) || !p.tags.length || p.tags.some((t) => !allowedTags.has(t))) problems.push(`#${i + 1} bad tags ${JSON.stringify(p.tags)}`);
    if (p.source !== 'Хочу Ясности') problems.push(`#${i + 1} bad source ${JSON.stringify(p.source)}`);
    const key = p.text ? p.text.trim().toLowerCase().replace(/\s+/g, ' ') : '';
    if (key) { if (seen.has(key)) problems.push(`#${i + 1} duplicate of ${seen.get(key)}`); else seen.set(key, `${file}#${i + 1}`); }
  });
  const lens = arr.map((p) => (p.text || '').length).sort((a, b) => a - b);
  const median = lens.length ? lens[Math.floor(lens.length / 2)] : 0;
  console.log(`${file}: ${arr.length} pointers, median ${median} chars${problems.length ? '\n  ' + problems.slice(0, 12).join('\n  ') : ''}`);
  total += arr.length;
}
console.log(`TOTAL files=${files.length} pointers=${total}`);
