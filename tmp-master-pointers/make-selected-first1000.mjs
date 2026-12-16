// Selected pointers from pointers.master.short.all.clean.js (first 1000 reviewed by user).
// Source file is NOT modified. Output: pointers.selected-first1000.js
// Rules from user: source "Хочу Ясности" (except Alice quote -> "Льюис Кэрролл"),
// tags always ["тишина"], em dashes -> short "-", line breaks at periods/colons,
// dialogues as separate lines, clean #898+#899+#900 merged into one pointer.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const dir = path.dirname(new URL(import.meta.url).pathname);
const clean = (await import(pathToFileURL(path.join(dir, 'pointers.master.short.all.clean.js')).href)).default;
const byNumber = new Map(clean.map((p) => [p.number, p]));

const KEEP = [6,7,12,15,19,20,21,23,35,45,46,47,57,67,94,99,128,131,132,138,219,221,222,225,244,249,254,255,304,409,419,420,425,436,448,454,466,483,506,507,515,527,528,534,543,544,557,563,564,567,568,577,580,581,584,586,589,590,591,612,613,622,626,627,628,630,636,642,654,673,674,678,680,681,685,691,693,705,707,713,718,722,731,732,734,737,740,748,752,753,771,773,780,791,792,826,836,838,868,877,888,896,898,899,900,905,906,917,925,931,934,938,943,946,953,956,958,959,963,966,969,973,983,984,987,989,994];
const MERGE = [898, 899, 900];
const ALICE = 627;

const ovText = (t) => t.replace(/\s+/g, ' ').trim();
function splitSentences(s) {
  const parts = [];
  let start = 0;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    // colon break: ": " (digit:digit has no space, safe)
    if (ch === ':' && s[i + 1] === ' ') { parts.push(s.slice(start, i + 1)); start = i + 2; continue; }
    if ('.!?…'.includes(ch)) {
      // ellipsis: skip until after last dot
      let j = i;
      if (ch === '.') { while (s[j + 1] === '.') j++; }
      const next = s[j + 1];
      if (next === ' ') {
        const after = s[j + 2] || '';
        if (/[А-ЯЁA-Z«"“\-]/.test(after)) { parts.push(s.slice(start, j + 1)); start = j + 2; i = j + 1; }
      }
    }
  }
  if (start < s.length) parts.push(s.slice(start));
  return parts.map((x) => x.trim()).filter(Boolean);
}
function formatText(raw) {
  // User rule: break lines ONLY at periods and colons (no comma breaks).
  const replaced = ovText(raw).replace(/—/g, '-');
  return splitSentences(replaced).join('\n');
}
// Manual dialogue formatting (replica per line)
const DIALOGUES = {
  138: `- У тебя есть душа?
- Нет. Если бы у меня была душа, то кто такой Я, у которого она есть?
Вопрос «кто Я» - главный, не разменивай его на какой-то ответ.
И он перевернёт всю вселенную.`,
  584: `- Как долго нужно медитировать?
- Пока вы не забудете, что медитируете.`,
  628: `- Кто вы по сути?
- Я не знаю.
- Отлично. Но как узнать?
- Всё испортили: «я не знаю» и был верный ответ, в нём течёт жизнь.
А дальше пойдут методы и годы практики - лишь для того, чтобы ум успокоился и вы снова пришли к «я не знаю».`,
};

function esc(s) { return s.replace(/\\/g, '\\\\').replace(/`/g, '\\`').replace(/\$\{/g, '\\${'); }
function writePointers(filePath, arr) {
  const lines = ['export default ['];
  arr.forEach((p, i) => {
    lines.push('  {', `    number: ${i + 1},`, '    text: `' + esc(p.text) + '`,', `    source: "${p.source}",`, '    tags: ["тишина"]', '  }' + (i === arr.length - 1 ? '' : ','));
  });
  lines.push('];', '');
  fs.writeFileSync(filePath, lines.join('\n'), 'utf-8');
}

const out = [];
const mapping = [];
for (const n of KEEP) {
  if (MERGE.includes(n)) {
    if (n !== MERGE[0]) continue;
    const joined = MERGE.map((m) => ovText(byNumber.get(m).text)).join('\n\n');
    const text = joined.split('\n\n').map((para) => formatText(para)).join('\n\n');
    out.push({ text, source: 'Хочу Ясности' });
    mapping.push({ outNumber: out.length, cleanNumbers: MERGE });
    continue;
  }
  const src = byNumber.get(n);
  if (!src) throw new Error('missing clean #' + n);
  const text = DIALOGUES[n] || formatText(src.text);
  out.push({ text, source: n === ALICE ? 'Льюис Кэрролл' : 'Хочу Ясности' });
  mapping.push({ outNumber: out.length, cleanNumbers: [n] });
}

const outPath = path.join(dir, 'pointers.selected-first1000.js');
writePointers(outPath, out);
fs.writeFileSync(path.join(dir, 'selected-first1000.mapping.json'), JSON.stringify(mapping, null, 2), 'utf-8');

// verify
const chk = (await import(pathToFileURL(outPath).href)).default;
const problems = [];
chk.forEach((p, i) => {
  if (p.number !== i + 1) problems.push(`#${i + 1} number`);
  if (JSON.stringify(p.tags) !== '["тишина"]') problems.push(`#${i + 1} tags ${JSON.stringify(p.tags)}`);
  if (p.text.includes('—')) problems.push(`#${i + 1} em-dash left`);
  if (p.text.includes('`') || p.text.includes('${')) problems.push(`#${i + 1} bad chars`);
});
const srcs = {};
for (const p of chk) srcs[p.source] = (srcs[p.source] || 0) + 1;
const lineLens = chk.flatMap((p) => p.text.split('\n')).map((l) => l.length).sort((a, b) => a - b);
console.log(`out=${chk.length} problems=${problems.length ? problems.join('; ') : 'none'}`);
console.log('sources:', srcs);
console.log('line chars: median', lineLens[Math.floor(lineLens.length / 2)], 'p90', lineLens[Math.floor(lineLens.length * 0.9)], 'max', lineLens[lineLens.length - 1]);
