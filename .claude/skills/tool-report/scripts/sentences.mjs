// Every distinct sentence of a set of reports, once, for a judge to read: two sentences that differ only in their
// figures or in a quoted name are one. Reads the .txt files that `_ref/report-check.mjs <tool> --keep=<folder>` leaves.
//   node .claude/skills/tool-report/scripts/sentences.mjs <folder> [--since=<folder of an earlier round>] [--skip=a.txt,b.txt]
// --since: only what is new since then.  --skip: files the judge reads whole.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const args = process.argv.slice(2), folder = args.find(a => !a.startsWith('--')), option = n => (args.find(a => a.startsWith('--' + n + '=')) || '').slice(n.length + 3);
if (!folder) { console.error('sentences.mjs <folder> [--since=<folder>] [--skip=a.txt,b.txt]'); process.exit(2); }
const texts = f => readdirSync(f).filter(n => n.endsWith('.txt')).sort();
const kind = s => s.replace(/[“"][^”"]*[”"]/g, '“”').replace(/\d[\d.,]*/g, '0');
// A table's row, an equation and an entry of the References are no sentences.
const sentences = file => readFileSync(file, 'utf8').split('\n').map(l => l.trim()).filter(l => l && !/^(\||\[\d+\] |\(equation )/.test(l)).flatMap(l => l.split(/(?<=[a-zA-Z0-9)\]%”*]\.) (?=[A-Z“*{])/));

const skip = option('skip').split(',').filter(Boolean), seen = new Set(), files = texts(folder);
if (!files.length) { console.error('No .txt in ' + folder + ': run the check with --keep=' + folder); process.exit(1); }
if (option('since')) for (const n of texts(option('since'))) sentences(join(option('since'), n)).forEach(s => seen.add(kind(s)));
for (const n of skip) sentences(join(folder, n)).forEach(s => seen.add(kind(s)));
for (const n of files) {
  const fresh = skip.includes(n) ? [] : sentences(join(folder, n)).filter(s => !seen.has(kind(s)) && seen.add(kind(s)));
  if (fresh.length) console.log('\n— ' + n.replace(/\.txt$/, '') + '\n' + fresh.join('\n'));
}
