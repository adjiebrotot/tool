// A document or a drawing as a PDF (page-pdf/): the check for each tool that saves one.
//
//   node _ref/pdf-check.mjs [mdtopdf] [epub-to-pdf-md] [gantt-chart-maker] [substation-designer] [solar-farm-optimiser]     all of them when none is named
//   … --keep=<folder>       keep the files it makes
//
// It opens the tool as a reader would, presses ⬇ PDF and holds what comes to these:
//
//   P1  NOTHING BEFORE THE CLICK. page-pdf/ is not loaded until a PDF is asked for.
//   P2  THE FILE ARRIVES, with no print window, under its own name; the Saved dialog says so, the
//       page throws no error and nothing of the PDF is left standing on it.
//   P3  IT IS TEXT. The words can be read back in order, every typeface is embedded with its
//       letters named, and no page is a picture. (Needs poppler: pdftotext, pdffonts, pdfimages.)
//   P4  THE PAPER. The size and the number of pages, and no word past the edge.
//   P5  IT IS LINKED. A document has its links and its bookmarks.
import pw from '/opt/node22/lib/node_modules/playwright/index.js';
import { createReadStream, existsSync, statSync, mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync, copyFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { dirname, join, extname, normalize } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..'), TMP = mkdtempSync(join(tmpdir(), 'pdf-check-'));
const KEEP = (process.argv.find(a => a.startsWith('--keep=')) || '').slice(7);
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.wasm': 'application/wasm', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.ttf': 'font/ttf', '.woff2': 'font/woff2' };
const server = createServer((req, res) => {
  let file = join(ROOT, normalize(decodeURIComponent(req.url.split('?')[0])).replace(/^(\.\.[/\\])+/, ''));
  if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
  if (!file.startsWith(ROOT) || !existsSync(file)) { res.writeHead(404); return res.end('not found'); }
  res.writeHead(200, { 'content-type': MIME[extname(file)] || 'application/octet-stream' });
  createReadStream(file).pipe(res);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const ORIGIN = 'http://127.0.0.1:' + server.address().port;
let poppler = true; try { execFileSync('pdftotext', ['-v'], { stdio: 'ignore' }); } catch (e) { poppler = false; }

/* A document with something of everything, longer than a page in each. */
const row = i => '| part ' + i + ' | the ' + i + 'th thing that this table has to say about itself | ' + i * 7 + ' |';
const MD = ['# Every kind of block', '', 'A paragraph with **bold**, *italic*, `code` and [a link](https://example.com/page). Ελληνικά, Русский, 日本語 and $E = mc^2$.', '', '## A long table', '', '| Part | Says | Number |', '|:--|:--|--:|', ...Array.from({ length: 60 }, (_, i) => row(i + 1)), '',
  '## Long code', '', '```js', ...Array.from({ length: 70 }, (_, i) => 'const value' + (i + 1) + ' = ' + i + ';'), '```', '', '## Maths and a diagram', '', '$$\\int_0^1 x^2\\,dx = \\frac{1}{3}$$', '', '```mermaid', 'flowchart LR', '  A[First box] --> B[Second box]', '```', '',
  '## A long list', '', ...Array.from({ length: 50 }, (_, i) => (i + 1) + '. Item number ' + (i + 1) + ' of the list'), '', 'See [the table](#a-long-table).', ''].join('\n');
writeFileSync(join(TMP, 'every-kind.md'), MD);
const inOrder = words => t => { let at = 0; for (const w of words) { const k = t.indexOf(w, at); if (k < 0) return w; at = k + w.length; } return ''; };

const TOOLS = {
  'mdtopdf': [{
    open: async p => { await p.setInputFiles('#fileInput', join(TMP, 'every-kind.md')); await p.waitForFunction(() => document.querySelector('#mdBody .mermaid svg') && document.querySelector('#mdBody .katex')); },
    press: '#downloadBtn', stage: '#pdfStage', file: /^every-kind\.pdf$/, size: [595.28, 841.89], pages: n => n >= 5 && n <= 12, links: 3, marks: 5,
    text: inOrder(['Table of Contents', 'Every kind of block', 'Ελληνικά, Русский, 日本語', 'A long table', 'part 1 ', 'part 30', 'part 60', 'Long code', 'const value1 = 0;', 'const value70 = 69;', 'First box', 'Item number 1 ', 'Item number 50 '])
  }],
  'epub-to-pdf-md': [['a4', 595.28, 841.89], ['a5', 419.53, 595.28]].map(([paper, w, h]) => ({
    name: paper,
    open: async p => { await p.click('#sampleBtn'); await p.waitForSelector('#workspace.active'); await p.selectOption('#pageSel', paper); },
    press: '#downloadBtn', stage: '#pdfStage', file: /^Alice.s Adventures.*\.pdf$|^download$/, size: [w, h], pages: n => n >= (paper === 'a5' ? 24 : 14), links: 4, marks: 4, pictures: true,   // "download": Chromium's name for it where the system has no UTF-8
    text: inOrder(['Table of Contents', 'Down the Rabbit-Hole', 'The Pool of Tears', 'Alice was beginning to get very tired'])
  })),
  'gantt-chart-maker': [{
    open: async p => { await p.evaluate(() => document.querySelector('[data-preset=house]').click()); await p.waitForTimeout(600); },     // the first visit's tour lies over it
    press: '#ganttPdfBtn', file: /-gantt\.pdf$/, size: [841.89, 595.28], pages: n => n >= 1, text: t => ['Gantt chart', 'Foundations', 'Handover'].find(w => !t.includes(w)) || ''
  }],
  'substation-designer': ['plan', 'sld'].map(view => ({
    name: view, path: 'substation-designer/builder',
    open: async p => { await p.waitForSelector('.sdb-tpl', { state: 'attached' }); await p.evaluate(() => document.querySelector('.sdb-tpl').click()); await p.waitForTimeout(800); await p.evaluate(v => document.querySelector('[data-view="' + v + '"]').click(), view); await p.waitForTimeout(600); },
    press: '[data-export=pdf]', file: /\.pdf$/, size: [2383.94, 1683.78], pages: n => n === 1, text: t => ['NOTES', view === 'plan' ? 'GENERAL ARRANGEMENT PLAN' : 'IEC 60617'].find(w => !t.includes(w)) || ''
  })),
  'solar-farm-optimiser': [['plan', 'plan-pdf', /-plan\.pdf$/, [3370.39, 2383.94], 1, ['NOTES', 'Scale 1:5000', 'Merredin']], ['cut and fill', 'cut-pdf', /-cut-and-fill\.pdf$/, [3370.39, 2383.94], 1, ['NOTES', 'CUT AND FILL PLAN', 'Merredin']], ['yield report', 'yield-pdf', /-energy-yield\.pdf$/, [595.28, 841.89], 0, ['Energy yield report', 'P50', 'P90']]].map(([name, job, file, size, pages, words]) => ({
    name, path: 'solar-farm-optimiser/builder',
    open: async p => { await p.waitForFunction(() => window.SFApp); await p.evaluate(() => { document.querySelector('#fkStart [data-close]')?.click(); return window.SFApp.quick('merredin'); }); await p.waitForFunction(j => window.SFApp.S.fig?.pdc && !window.SFApp.S.busy && !document.querySelector('[data-export=' + j + ']').disabled, job); },
    press: '[data-export=' + job + ']', file, size, pages: n => pages ? n === pages : n > 3, pictures: job === 'yield-pdf', text: t => words.find(w => !t.includes(w)) || ''
  }))
};

const browser = await pw.chromium.launch({ args: ['--ignore-certificate-errors'] });
let pass = 0; const bad = [];
async function one(tool, T) {
  const who = tool + (T.name ? ' [' + T.name + ']' : ''), check = (name, ok, detail) => { if (ok) pass++; else bad.push('✗ FAIL  ' + who + '  ' + name + (detail ? '  · ' + detail : '')); };
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, ignoreHTTPSErrors: true, acceptDownloads: true, serviceWorkers: 'block' });
  ctx.setDefaultTimeout(12000);
  await ctx.addInitScript(() => { window.__printed = 0; window.print = () => { window.__printed++; }; });
  const page = await ctx.newPage(), errs = []; page.on('pageerror', e => errs.push(e.message));
  try {
    await page.goto(ORIGIN + '/' + (T.path || tool) + '/', { waitUntil: 'load' });
    await T.open(page);
    const early = await page.evaluate(() => performance.getEntriesByType('resource').map(r => r.name).filter(n => /page-pdf\/.*\.(js|ttf)/.test(n)));
    check('P1 nothing of the PDF is loaded before the click', !early.length, early.join(' '));
    const wait = page.waitForEvent('download', { timeout: 30000 }).catch(() => null);
    await page.evaluate(s => document.querySelector(s).click(), T.press);      // it may stand in a menu
    const dl = await wait;
    if (!dl) { check('P2 a file arrives', false, JSON.stringify(await page.evaluate(() => window.ToolReport && ToolReport.last))); return; }
    const pdf = join(TMP, who.replace(/\W+/g, '-') + '.pdf'); await dl.saveAs(pdf);
    if (KEEP) { mkdirSync(KEEP, { recursive: true }); copyFileSync(pdf, join(KEEP, who.replace(/\W+/g, '-').replace(/-$/, '') + '.pdf')); }
    await page.waitForFunction(() => { const x = document.querySelector('.dl-note-overlay.is-open .dl-note-close'); return x && !x.disabled && /Saved/.test(document.querySelector('.dl-note-overlay.is-open h2').textContent); }, null, { timeout: 5000 }).then(() => pass++, () => check('P2 the dialog says Saved', false));
    check('P2 it has its own name', T.file.test(dl.suggestedFilename()), dl.suggestedFilename());
    check('P2 no print window', !await page.evaluate(() => window.__printed));
    check('P2 no page errors', !errs.length, errs.join(' | '));
    if (T.stage) check('P2 the stage is empty again', await page.evaluate(s => !document.querySelector(s).childElementCount, T.stage));
    const n = await page.evaluate(() => ToolReport.last.pages), raw = readFileSync(pdf, 'latin1');
    check('P4 the number of pages', T.pages(n), String(n));
    if (T.links) check('P5 links', (raw.match(/\/Subtype\/Link/g) || []).length >= T.links);
    if (T.marks) check('P5 bookmarks', (raw.match(/<<\/Title /g) || []).length >= T.marks);
    if (!poppler) return;
    const run = (c, a) => execFileSync(c, a, { encoding: 'utf8', maxBuffer: 1e8, stdio: ['ignore', 'pipe', 'pipe'] });
    const words = run('pdftotext', ['-layout', pdf, '-']).normalize('NFKC'), lost = T.text(words.replace(/[ \u00a0]+/g, ' '));
    check('P3 the words are there, in order', !lost, 'not found: ' + lost);
    const fonts = run('pdffonts', [pdf]).split('\n').slice(2).filter(Boolean);
    check('P3 every typeface is embedded, its letters named', fonts.length > 0 && fonts.every(l => /\s+yes yes yes\s+\d+\s+\d+\s*$/.test(l)), fonts.filter(l => !/\s+yes yes yes\s+\d+\s+\d+\s*$/.test(l)).join(' | '));
    if (!T.pictures) check('P3 nothing on it is a picture', run('pdfimages', ['-list', pdf]).trim().split('\n').slice(2).filter(l => +l.trim().split(/\s+/)[3] > 200).length === 0);
    const info = run('pdfinfo', [pdf]), size = /Page size:\s+([\d.]+) x ([\d.]+)/.exec(info);
    check('P4 the page count is the file’s', +/Pages:\s+(\d+)/.exec(info)[1] === n);
    check('P4 the paper', Math.abs(size[1] - T.size[0]) < 1 && Math.abs(size[2] - T.size[1]) < 1, size[0]);
    const past = [...run('pdftotext', ['-bbox', pdf, '-']).matchAll(/<word xMin="([\d.-]+)" yMin="([\d.-]+)" xMax="([\d.-]+)" yMax="([\d.-]+)">(.*?)<\/word>/g)].filter(w => +w[1] < 0 || +w[3] > T.size[0] || +w[4] > T.size[1] + 2).map(w => w[5]);
    check('P4 no word past the edge', !past.length, past.slice(0, 6).join(' '));
  } catch (e) { check('runs', false, e.message.split('\n')[0]); } finally { await ctx.close(); }
}

const ask = process.argv.slice(2).filter(a => !a.startsWith('--')), wrong = ask.filter(a => !TOOLS[a]);
if (wrong.length) { console.error('No such tool here: ' + wrong.join(', ') + '. There is ' + Object.keys(TOOLS).join(', ') + '.'); process.exit(2); }
await Promise.all((ask.length ? ask : Object.keys(TOOLS)).flatMap(t => TOOLS[t].map(T => one(t, T))));
await browser.close(); server.close(); rmSync(TMP, { recursive: true, force: true });
bad.forEach(l => console.log(l));
console.log((bad.length ? '✗ ' + bad.length + ' failed, ' : '✓ ') + pass + ' passed' + (poppler ? '' : ' (no poppler here: P3 and half of P4 not checked)'));
process.exit(bad.length ? 1 : 0);
