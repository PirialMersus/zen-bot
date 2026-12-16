// Append tmp-master-pointers/pointers.selected-first1000.js to data/pointers.ru.js.
// Existing content is preserved byte-for-byte except the final "];" is moved after
// the appended pointers. New numbers continue from the current last number.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const dir = path.dirname(new URL(import.meta.url).pathname);
const root = path.resolve(dir, '..');
const ruPath = path.join(root, 'data/pointers.ru.js');
const selPath = path.join(dir, 'pointers.selected-first1000.js');

const mainBefore = (await import(pathToFileURL(ruPath).href)).default;
const selected = (await import(pathToFileURL(selPath).href)).default;
if (!mainBefore.every((p, i) => p.number === i + 1)) throw new Error('main numbering not sequential');
console.log(`main before: ${mainBefore.length}, selected: ${selected.length}`);

const esc = (s) => s.replace(/\\/g, '\\\\').replace(/`/g, '\\`').replace(/\$\{/g, '\\${');
const raw = fs.readFileSync(ruPath, 'utf-8');
const trimmed = raw.trimEnd();
if (!trimmed.endsWith('];')) throw new Error('unexpected file ending');
let body = trimmed.slice(0, -2); // drop "];"
const needsComma = !body.trimEnd().endsWith(',');
if (needsComma) body = body.trimEnd() + ',';

const startNumber = mainBefore.length + 1;
const chunks = selected.map((p, i) => {
  const lines = [
    '  {',
    `    number: ${startNumber + i},`,
    '    text: `' + esc(p.text) + '`,',
    `    source: "${p.source}",`,
    `    tags: ${JSON.stringify(p.tags)}`,
    '  }',
  ];
  return lines.join('\n');
});
const out = body + '\n' + chunks.join(',\n') + '\n];\n';
fs.writeFileSync(ruPath, out, 'utf-8');

// verify from disk (fresh import)
const mainAfter = (await import(pathToFileURL(ruPath).href + '?check=' + Date.now())).default;
const problems = [];
if (mainAfter.length !== mainBefore.length + selected.length) problems.push('count mismatch');
if (!mainAfter.every((p, i) => p.number === i + 1)) problems.push('numbering not sequential');
mainBefore.forEach((p, i) => { if (mainAfter[i].text !== p.text || mainAfter[i].source !== p.source) problems.push(`existing #${i + 1} changed`); });
selected.forEach((p, i) => {
  const a = mainAfter[mainBefore.length + i];
  if (a.text !== p.text || a.source !== p.source || JSON.stringify(a.tags) !== JSON.stringify(p.tags)) problems.push(`appended #${a.number} mismatch`);
});
console.log(`main after: ${mainAfter.length}, appended ${startNumber}..${startNumber + selected.length - 1}`);
console.log(problems.length ? 'PROBLEMS: ' + problems.join('; ') : 'OK: existing pointers unchanged, appended match selected file exactly');
if (problems.length) process.exit(1);
