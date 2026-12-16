// Rewrap long lines in pointers 2849..2973 of data/pointers.ru.js only.
// Breaks at sentence ends / colons (already present) and, for long lines, at dashes,
// semicolons, commas (rightmost boundary within the window). Words are not changed:
// only whitespace/newlines differ. Everything before pointer 2849 is preserved byte-for-byte.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const LIMIT = 115;
const WINDOW = 128;
const dir = path.dirname(new URL(import.meta.url).pathname);
const root = path.resolve(dir, '..');
const ruPath = path.join(root, 'data/pointers.ru.js');
const START = 2849;

function wrapLine(line) {
  const out = [];
  let s = line;
  while (s.length > LIMIT) {
    const win = s.slice(0, WINDOW);
    const candidates = [];
    const dash = win.lastIndexOf(' - ');
    if (dash >= 2) candidates.push({ pos: dash + 1, cut: dash + 1 }); // next line starts with "- "
    const colon = win.lastIndexOf(': ');
    if (colon >= 40) candidates.push({ pos: colon + 1, cut: colon + 2 });
    const semi = win.lastIndexOf('; ');
    if (semi >= 40) candidates.push({ pos: semi + 1, cut: semi + 2 });
    const comma = win.lastIndexOf(', ');
    if (comma >= 40) candidates.push({ pos: comma + 1, cut: comma + 2 });
    let chosen = null;
    for (const c of candidates) if (!chosen || c.pos > chosen.pos) chosen = c;
    if (!chosen || chosen.pos < 40) {
      const sp = s.lastIndexOf(' ', LIMIT);
      if (sp < 30) break;
      chosen = { pos: sp, cut: sp + 1 };
    }
    out.push(s.slice(0, chosen.pos).trimEnd());
    s = s.slice(chosen.cut).trimStart();
  }
  if (s) out.push(s);
  return out;
}
function rewrap(text) {
  return text.split('\n\n').map((para) => para.split('\n').flatMap(wrapLine).join('\n')).join('\n\n');
}
const esc = (s) => s.replace(/\\/g, '\\\\').replace(/`/g, '\\`').replace(/\$\{/g, '\\${');

const rawBefore = fs.readFileSync(ruPath, 'utf-8');
const marker = `\n  {\n    number: ${START},`;
const idx = rawBefore.indexOf(marker);
if (idx < 0) throw new Error('appended segment start not found');
const prefix = rawBefore.slice(0, idx + 1);
const mainBefore = (await import(pathToFileURL(ruPath).href)).default;
const appendedBefore = mainBefore.filter((p) => p.number >= START);
if (appendedBefore.length !== 125) throw new Error('expected 125 appended, got ' + appendedBefore.length);

const chunks = appendedBefore.map((p) => {
  const lines = [
    '  {',
    `    number: ${p.number},`,
    '    text: `' + esc(rewrap(p.text)) + '`,',
    `    source: "${p.source}",`,
    `    tags: ${JSON.stringify(p.tags)}`,
    '  }',
  ];
  return lines.join('\n');
});
fs.writeFileSync(ruPath, prefix + chunks.join(',\n') + '\n];\n', 'utf-8');

// verify
const rawAfter = fs.readFileSync(ruPath, 'utf-8');
const mainAfter = (await import(pathToFileURL(ruPath).href + '?check=' + Date.now())).default;
const problems = [];
if (!rawAfter.startsWith(prefix)) problems.push('prefix before 2849 changed');
if (mainAfter.length !== mainBefore.length) problems.push('count changed');
if (!mainAfter.every((p, i) => p.number === i + 1)) problems.push('numbering broken');
mainBefore.forEach((p, i) => {
  const a = mainAfter[i];
  if (i < START - 1 && a.text !== p.text) problems.push(`existing #${i + 1} text changed`);
  if (a.source !== p.source || JSON.stringify(a.tags) !== JSON.stringify(p.tags)) problems.push(`#${i + 1} source/tags changed`);
  const norm = (s) => s.replace(/\s+/g, ' ').trim();
  if (norm(a.text) !== norm(p.text)) problems.push(`#${i + 1} words changed`);
});
const lines = mainAfter.filter((p) => p.number >= START).flatMap((p) => p.text.split('\n'));
const lens = lines.map((l) => l.length).sort((x, y) => x - y);
console.log(`appended lines: ${lines.length}, >115: ${lines.filter((l) => l.length > 115).length}, >100: ${lines.filter((l) => l.length > 100).length}`);
console.log(`line chars: median ${lens[Math.floor(lens.length / 2)]}, p90 ${lens[Math.floor(lens.length * 0.9)]}, max ${lens[lens.length - 1]}`);
console.log(problems.length ? 'PROBLEMS: ' + problems.slice(0, 10).join('; ') : 'OK: words unchanged, prefix untouched');
if (problems.length) process.exit(1);
