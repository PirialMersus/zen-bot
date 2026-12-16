// Append translated pointers 2849-2973 to data/pointers.{en,uk,es}.js surgically:
// existing bytes untouched, only the trailing "];" moves after the appended pointers.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const dir = path.dirname(new URL(import.meta.url).pathname);
const root = path.resolve(dir, '..');
const esc = (s) => s.replace(/\\/g, '\\\\').replace(/`/g, '\\`').replace(/\$\{/g, '\\${');

const LANGS = [
  { code: 'en', tag: 'silence', aliceSource: 'Lewis Carroll' },
  { code: 'uk', tag: 'тиша', aliceSource: 'Льюїс Керролл' },
  { code: 'es', tag: 'silencio', aliceSource: 'Lewis Carroll' },
];

for (const { code, tag, aliceSource } of LANGS) {
  const dataPath = path.join(root, `data/pointers.${code}.js`);
  const fragPath = path.join(dir, `translations/pointers.2849-2973.${code}.js`);
  const before = (await import(pathToFileURL(dataPath).href)).default;
  const frag = (await import(pathToFileURL(fragPath).href)).default;
  if (before.length !== 2848) throw new Error(`${code}: expected 2848 before, got ${before.length}`);
  if (frag.length !== 125 || frag[0].number !== 2849 || frag[frag.length - 1].number !== 2973) throw new Error(`${code}: bad fragment`);
  const alice = frag.find((p) => p.number === 2912);
  if (!alice || alice.source !== aliceSource) throw new Error(`${code}: alice source mismatch`);

  const raw = fs.readFileSync(dataPath, 'utf-8');
  const trimmed = raw.trimEnd();
  if (!trimmed.endsWith('];')) throw new Error(`${code}: unexpected ending`);
  let body = trimmed.slice(0, -2);
  if (!body.trimEnd().endsWith(',')) body = body.trimEnd() + ',';
  const chunks = frag.map((p) => [
    '  {',
    `    number: ${p.number},`,
    '    text: `' + esc(p.text) + '`,',
    `    source: "${p.source}",`,
    `    tags: ['${tag}']`,
    '  }',
  ].join('\n'));
  fs.writeFileSync(dataPath, body + '\n' + chunks.join(',\n') + '\n];\n', 'utf-8');

  const after = (await import(pathToFileURL(dataPath).href + '?check=' + Date.now())).default;
  const problems = [];
  if (after.length !== 2973) problems.push('count=' + after.length);
  if (!after.every((p, i) => p.number === i + 1)) problems.push('numbering');
  before.forEach((p, i) => { if (after[i].text !== p.text || after[i].source !== p.source) problems.push(`existing #${i + 1} changed`); });
  frag.forEach((p, i) => {
    const a = after[2848 + i];
    if (a.text !== p.text || a.source !== p.source || a.tags[0] !== tag || a.tags.length !== 1) problems.push(`appended #${p.number} mismatch`);
  });
  console.log(`${code}: 2848 -> ${after.length}` + (problems.length ? ' PROBLEMS ' + problems.join(';') : ' OK'));
  if (problems.length) process.exit(1);
}
