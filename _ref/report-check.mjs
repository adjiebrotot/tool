// Download Report: the check for each tool that has one.
//
//   node _ref/report-check.mjs <tool> [...]          every tool in _ref/report-check/ when none is named
//   … --runs=grow,nz        those runs only
//   … --keep=<folder>       keep what it makes: <run>.pdf, its model as <run>.json, its words as <run>.txt
//   … --pages               with --keep: a picture of every page as well (<run>-01.png …)
//
// It opens the tool as a reader would, presses Download Report on every Quick Start and on the
// unusual runs that _ref/report-check/<tool>.mjs lists (pisahvsgabung/id is an Indonesian report,
// in pisahvsgabung-id.mjs), and holds the file to _ref/report-plan.md:
//
//   R1  NOTHING BEFORE THE CLICK. The page loads the button and nothing else of the report.
//   R2  THE BUTTON'S STATES. Off with the run button on once an input moves, on again (and the run
//       button off) when the input is put back, hidden while there is no answer.
//   R3  A FILE ARRIVES, named after the tool and the minute, and the page is as it was: same theme,
//       same zoom, no error. The Saved dialog is up from the click, its ad slot with it and its Close
//       off until the file has come, and then says Saved over the file's name.
//   R4  THE PAPER. Every page after the cover has its header, every page its footer with the right
//       page and total, and every section starts on a page of its own. (Needs pdftotext.)
//   R5  THE WORDS. Six sections, and the References before the last where a source is cited; no "you", no em dash, no engine, nothing unfilled; a sentence
//       opens with a capital; a source only while its own figures are in use (cites in the tool's file); every figure, table and equation is numbered in order.
//   R6  THE FIGURES ARE THE TOOL'S. What sections 1 and 5 say is worked out again here, from the
//       tool's results by code of its own, and has to be found in the text.
//   R7  EVERY PICTURE IS DRAWN. None is blank.
import pw from '/opt/node22/lib/node_modules/playwright/index.js';
import { createReadStream, existsSync, statSync, mkdtempSync, mkdirSync, readdirSync, rmSync, writeFileSync, copyFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join, extname, normalize } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

/* ---- The tools: one file each in _ref/report-check/ -------------------------------------------
   export default {
     before(),               in the page before it loads: a first visit without the tour, the inputs open
     net(page, context),     here, before it loads: answers for what the tool fetches (optional)
     ready(),                true once the result on screen is for the inputs on screen
     button, run,            the ids of Download Report and of the run button (default reportBtn, runBtn;
                             run: null where the tool answers live)
     move: { id, to },       an input that changes the result, by its id or a selector, and a value for it (a live tool: that it follows)
     runs: { name: { preset, set: { id: value }, code } },
     open(preset), go(),     in the page: open a Quick Start; run after set or code
     engine: /…/i,           words a report never says
     take(), facts(taken),   the result read in the page; then [section, what, 'text' | /regexp/], worked out
                             again by code of its own, not the report's
     cites: { run: 0 | [has, hasNot] },  the sources of a run: none, or what one of them must say and none may (null: no
                             such rule), optional
     allow: /…/              text the word checks leave alone (a name the reader gave), optional
   }
   A tool with several reports has a file for each: tool: 'its/folder#report', the report as it is attached
   and as its file is named. Such a report may differ from the six sections and the page above, by:
     sections: [...],        its own, the Disclaimer last (one ending in ? is there only for some designs)
     without: ['eq'],        what it numbers none of
     show(),                 in the page: brings its button into view (a menu it is in)
     none(), why,            in place of move: takes the answer away, and what the button then says
     wait,                   how long the file may take (ms, default 40000)
     ink,                    the dark dots a picture has at the least when it is made small (default 60: a chart of one thin line has fewer)
   Everything that runs in the page is self-contained: it sees the page, not this file. */
const SECTIONS = { en: ['Executive Summary', 'Methodology', 'Assumptions', 'Input Data', 'Results', 'Disclaimer'], id: ['Ringkasan Eksekutif', 'Metodologi', 'Asumsi', 'Data Input', 'Hasil', 'Penafian'] };

/* ---- What it runs on ------------------------------------------------------------------------- */
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.wasm': 'application/wasm', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.ttf': 'font/ttf', '.txt': 'text/plain' };
const server = createServer((req, res) => {
  const rel = normalize(decodeURIComponent(req.url.split('?')[0])).replace(/^(\.\.[/\\])+/, '');
  let file = join(ROOT, rel);
  if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
  if (!file.startsWith(ROOT) || !existsSync(file)) { res.writeHead(404); return res.end('not found'); }
  res.writeHead(200, { 'content-type': MIME[extname(file)] || 'application/octet-stream' });
  createReadStream(file).pipe(res);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const ORIGIN = 'http://127.0.0.1:' + server.address().port, TMP = mkdtempSync(join(tmpdir(), 'report-check-'));
let poppler = true; try { execFileSync('pdftotext', ['-v'], { stdio: 'ignore' }); } catch (e) { poppler = false; }
const browser = await pw.chromium.launch({ args: ['--ignore-certificate-errors'] });
const TOOLS = {}; let pass = 0; const bad = [];
const check = (who, name, ok, detail) => { if (ok) pass++; else bad.push('✗ FAIL  ' + who + '  ' + name + (detail ? '  · ' + detail : '')); };
const setField = ([id, v]) => { const e = document.getElementById(id) || document.querySelector(id); if (e.type === 'checkbox') e.checked = v; else e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); };
const buttons = ([rid, bid]) => { const r = document.getElementById(rid), b = bid && document.getElementById(bid); return { hidden: r.hidden, off: r.disabled, why: r.title, run: b ? !b.disabled : null }; };

// A report's words and tables as plain text, for reading and judging.
const words = m => [m.cover.title + ': ' + m.cover.subtitle].concat(...m.sections.map((s, i) => ['', '## ' + (i + 1) + ' ' + s.title].concat(...s.blocks.map(b =>
  b.t === 'h' || b.t === 'h3' ? ['', (b.t === 'h' ? '### ' : '#### ') + b.n + ' ' + b.text] : b.t === 'p' ? [b.text] : b.t === 'ul' ? b.items.map(t => '- ' + t) : b.t === 'metrics' ? b.items.map(q => '[key figure] ' + q.label + ': ' + q.value + (q.sub ? ' (' + q.sub + ')' : ''))
    : b.t === 'pairs' ? b.rows.map(r => '| ' + r.join(' | ')) : b.t === 'where' ? b.rows.map(r => '  [symbol] ' + r[1]) : b.t === 'eq' ? ['(equation ' + b.n + ')'] : b.t === 'fig' ? ['[figure ' + b.n + '] ' + b.text] : b.t === 'cards' ? b.items.map(c => '[picture' + (c.no ? ' ' + c.no : '') + '] ' + c.title + (c.sub ? ' (' + c.sub + ')' : '') + ': ' + (c.text || ''))
      : b.t === 'refs' ? b.items.map(r => '[' + r.n + '] ' + r.text + (r.url ? ' ' + r.url : ''))
      : ['[table ' + (b.n || '') + '] ' + b.text, '| ' + b.cols.map(c => c.head.replace(/\n/g, ' ')).join(' | ')].concat(b.rows.map(r => '| ' + r.join(' | ')), b.note ? ['  note: ' + b.note] : []))))).join('\n').replace(/\u00a0/g, ' ') + '\n';
const KEEP = (process.argv.find(a => a.startsWith('--keep=')) || '').slice(7);

async function one(key, name, run, first) {
  const T = TOOLS[key], [tool, rep] = key.split('#'), who = (rep || tool) + ' [' + name + ']', ids = [T.button || 'reportBtn', T.run === undefined ? 'runBtn' : T.run], lang = /\/id$/.test(tool) ? 'id' : 'en', home = tool.replace(/\/id$/, ''), slug = rep || home.replace(/\//g, '-'), all = T.sections || SECTIONS[lang], show = () => T.show && page.evaluate(T.show);
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, ignoreHTTPSErrors: true, acceptDownloads: true, timezoneId: 'Asia/Kolkata', colorScheme: 'dark' });
  if (T.before) await ctx.addInitScript(T.before);
  const page = await ctx.newPage(), errs = []; page.on('pageerror', e => errs.push(e.message));
  if (T.net) await T.net(page, ctx);
  try {
    await page.goto(ORIGIN + '/' + tool + '/', { waitUntil: 'load' }); await page.waitForFunction(T.ready, null, { timeout: 60000 });
    if (run.preset !== undefined) { await page.evaluate(T.open, run.preset); await page.waitForFunction(T.ready, null, { timeout: 60000 }); }
    if (run.set || run.code) {
      for (const f of Object.entries(run.set || {})) await page.evaluate(setField, f);
      if (run.code) await page.evaluate(run.code);
      if (T.go) await page.evaluate(T.go); await page.waitForFunction(T.ready, null, { timeout: 90000 });
    }
    if (first) {
      const early = await page.evaluate(() => performance.getEntriesByType('resource').map(r => r.name).filter(n => /\/report\/(compose|pdf|fonts)|\/report-[a-z]+\.js|\/report\.js|pdfmake/.test(n)));
      check(who, 'R1 nothing of the report is loaded before the click', !early.length, early.join(' '));
      if (T.none) {
        await show(); const s0 = await page.evaluate(buttons, ids); check(who, 'R2 an answer on screen: report on', !s0.hidden && !s0.off, JSON.stringify(s0));
        await page.evaluate(T.none); await show(); const s1 = await page.evaluate(buttons, ids); check(who, 'R2 none: report off and says why', s1.off && s1.why === T.why, JSON.stringify(s1));
        await page.evaluate(T.open, run.preset); await page.waitForFunction(T.ready, null, { timeout: 60000 }); if (run.code) await page.evaluate(run.code);
      } else {
      const was = await page.evaluate(id => { const e = document.getElementById(id) || document.querySelector(id); return e.type === 'checkbox' ? e.checked : e.value; }, T.move.id), s0 = await page.evaluate(buttons, ids);
      await page.evaluate(setField, [T.move.id, T.move.to]);
      if (ids[1]) {
        const s1 = await page.evaluate(buttons, ids);
        await page.evaluate(setField, [T.move.id, was]); const s2 = await page.evaluate(buttons, ids);
        check(who, 'R2 a fresh result: report on, run off', !s0.hidden && !s0.off && !s0.run, JSON.stringify(s0));
        check(who, 'R2 an input moved: report off and says why, run on', s1.off && !!s1.why && s1.run, JSON.stringify(s1));
        check(who, 'R2 the input put back: report on, run off', !s2.off && !s2.run, JSON.stringify(s2));
      } else {
        await page.waitForFunction(T.ready, null, { timeout: 60000 }); const s1 = await page.evaluate(buttons, ids);
        await page.evaluate(setField, [T.move.id, was]); await page.waitForFunction(T.ready, null, { timeout: 60000 });
        check(who, 'R2 an answer on screen: report on', !s0.hidden && !s0.off, JSON.stringify(s0));
        check(who, 'R2 an input moved: the answer follows and report stays on', !s1.hidden && !s1.off, JSON.stringify(s1));
      }
      }
    }
    await show();
    const look = () => ({ light: document.body.classList.contains('light'), dpr: devicePixelRatio, y: scrollY, w: document.documentElement.scrollWidth });
    // As the page stood when the click reached it, after Playwright has scrolled to the button.
    await page.evaluate(([src, id]) => { const look = eval(src); document.getElementById(id).addEventListener('click', () => { window.__was = look(); }, { capture: true, once: true });
      // And the dialog, once the click has been answered and as the file is handed over.
      const dlg = () => { const o = document.querySelector('.dl-note-overlay.is-open'), r = o && o.querySelector('.report-work'); return { up: !!r && r.getClientRects().length > 0, ad: !!o && !!o.querySelector('.dl-note-ad ins'), off: !!o && o.querySelector('.dl-note-close').disabled }; };
      document.addEventListener('click', e => { if (e.target.closest('#' + id)) window.__dlg0 = dlg(); else if (e.target.matches('a[download]')) window.__dlg1 = dlg(); }); }, ['(' + look + ')', ids[0]]);
    const wait = page.waitForEvent('download', { timeout: T.wait || 40000 }).catch(() => null); await page.click('#' + ids[0]); const dl = await wait;
    if (!dl) { check(who, 'R3 a file arrives', false, JSON.stringify(await page.evaluate(() => ToolReport.last))); return; }
    const pdf = join(TMP, slug + '-' + name.replace(/\W+/g, '-') + '.pdf'); await dl.saveAs(pdf);
    await page.waitForFunction(() => { const x = document.querySelector('.dl-note-overlay.is-open .dl-note-close'); return x && !x.disabled; }, null, { timeout: 5000 }).catch(() => {});
    const l0 = await page.evaluate(() => window.__was), l1 = await page.evaluate(look), m = await page.evaluate(() => ToolReport.last.model), pages = await page.evaluate(() => ToolReport.last.pages);
    if (KEEP) {
      const base = join(KEEP, (rep ? rep + '-' : '') + name.replace(/\W+/g, '-')); mkdirSync(KEEP, { recursive: true }); copyFileSync(pdf, base + '.pdf');
      writeFileSync(base + '.json', JSON.stringify(m, (k, v) => k === 'src' || k === 'svg' ? undefined : v, 1)); writeFileSync(base + '.txt', words(m));
      if (poppler && process.argv.includes('--pages')) execFileSync('pdftoppm', ['-r', '70', '-png', pdf, base]);
    }
    check(who, 'R3 the file is named after the tool and the minute', new RegExp('^' + slug + (rep ? '-' : lang === 'id' ? '-laporan-' : '-report-') + '\\d{8}-\\d{4}\\.pdf$').test(dl.suggestedFilename()), dl.suggestedFilename());
    check(who, 'R3 the page is as it was', JSON.stringify(l0) === JSON.stringify(l1), JSON.stringify([l0, l1]));
    const d = await page.evaluate(() => { const o = document.querySelector('.dl-note-overlay.is-open'), q = s => o && o.querySelector(s); return { at: window.__dlg0, saving: window.__dlg1, title: o && q('h2').textContent, file: o && q('.dl-note-files li').dataset.file, off: o && q('.dl-note-close').disabled, work: !!q('.report-work') }; });
    check(who, 'R3 the dialog is up from the click, with its ad slot and Close off', !!d.at && d.at.up && d.at.ad && d.at.off, JSON.stringify(d.at));
    check(who, 'R3 Close is off until the file is handed over', !!d.saving && d.saving.up && d.saving.off, JSON.stringify(d.saving));
    check(who, 'R3 then it says Saved, over the file, and closes', /^✓ (Saved|Tersimpan)$/.test(d.title) && d.file === dl.suggestedFilename() && d.off === false && !d.work, JSON.stringify(d));
    check(who, 'R3 no page errors', !errs.length, errs.join(' | '));

    /* The paper */
    const heads = m.sections.map(s => s.title);
    if (poppler) {
      const P = execFileSync('pdftotext', ['-layout', pdf, '-'], { encoding: 'utf8', maxBuffer: 1e8 }).split('\f').slice(0, -1);
      check(who, 'R4 the page count is the file’s', P.length === pages, P.length + ' against ' + pages);
      const url = 'tool.adjiebrotots.com/' + tool + '/';
      P.forEach((t, i) => {
        const lines = t.split('\n').filter(l => l.trim()), top = lines[0] || '', end = lines[lines.length - 1] || '';
        if (!(end.includes(url) && new RegExp((i + 1) + '\\s*/\\s*' + P.length + '\\s*$').test(end))) check(who, 'R4 page ' + (i + 1) + ' has its footer', false, end.trim());
        if (i && !(top.includes(m.cover.title) && /\d\d:\d\d:\d\d \(GMT/.test(top))) check(who, 'R4 page ' + (i + 1) + ' has its header', false, top.trim());
        if (i && lines.length < 4) check(who, 'R4 page ' + (i + 1) + ' has something on it', false);
      });
      const lost = m.sections.flatMap(s => s.blocks.filter(b => (b.t === 'table' || b.t === 'fig') && b.n && b.text)).filter(b => !P.some(t => new RegExp('^\\s*\\S+ ' + b.n + '\\. +' + b.text.trim().split(/\s/)[0].replace(/[^\p{L}\d]/gu, '.'), 'mu').test(t.replace(/\u00a0/g, ' ')))).map(b => b.t + ' ' + b.n);
      check(who, 'R4 every table and figure is on a page', !lost.length, lost.join(', '));
      const gone = m.sections.flatMap(s => s.blocks.filter(b => b.t === 'cards').flatMap(b => b.items)).filter(c => !P.some(t => t.replace(/\s+/g, ' ').includes(c.title.replace(/\u00a0/g, ' ').split(' ').slice(0, 2).join(' ')))).map(c => c.title);
      check(who, 'R4 every picture with words under it is on a page', !gone.length, gone.join(', '));
      const past = [...execFileSync('pdftotext', ['-bbox', pdf, '-'], { encoding: 'utf8', maxBuffer: 1e8 }).matchAll(/<word xMin="([\d.-]+)" yMin="[\d.-]+" xMax="([\d.-]+)"[^>]*>(.*?)<\/word>/g)].filter(w => +w[1] < 55.5 || +w[2] > 539.8).map(w => w[3]);
      check(who, 'R4 no text runs past the margins', !past.length, past.slice(0, 6).join(' '));
      check(who, 'R4 the contents stay on the cover', new RegExp('^\\s*1\\s+' + all[0] + '\\s*$', 'm').test(P[1] || ''));
      heads.forEach((h, i) => { const at = P.findIndex((t, k) => k && new RegExp('^\\s*' + (i + 1) + '\\s+' + h + '\\s*$', 'm').test(t)), second = at < 0 ? '' : P[at].split('\n').filter(l => l.trim())[1] || ''; check(who, 'R4 section ' + (i + 1) + ' starts its own page', second.includes(h), second.trim()); });
    }

    /* The words */
    const refs = m.sections.flatMap(s => s.blocks.filter(b => b.t === 'refs').flatMap(b => b.items)), REFS = lang === 'id' ? 'Referensi' : 'References';
    check(who, T.sections ? 'R5 its sections' : 'R5 the six sections', heads.join('|') === (refs.length ? all.toSpliced(-1, 0, REFS) : all).filter(h => !/\?$/.test(h) || heads.includes(h.slice(0, -1))).map(h => h.replace(/\?$/, '')).join('|'), heads.join('|'));
    const cites = [...JSON.stringify(m.sections.filter(s => s.title !== REFS)).matchAll(/\[(\d+(?:(?:, |–)\d+)*)\](?=[^\d])/g)].filter(q => !/"rows":$/.test(q.input.slice(0, q.index))).flatMap(q => q[1].split(', ').flatMap(s => { const [a, b = a] = s.split('–').map(Number); return Array.from({ length: b - a + 1 }, (_, i) => a + i); })), firsts = [...new Set(cites)];
    check(who, 'R5 every source is cited, in order', refs.every((r, i) => r.n === i + 1 && firsts[i] === i + 1) && refs.every(r => r.text.trim() && (!r.url || /^https?:\/\/\S+$/.test(r.url))), firsts.join(' ') + ' of ' + refs.length);
    // cites: { run: 0 (no references) or [a source it cites, one it must not] }
    const want = (T.cites || {})[name], said0 = refs.map(r => r.text).join('\n');
    if (want === 0) check(who, 'R5 no source is cited', !refs.length, said0); else if (want) check(who, 'R5 the sources are those of the figures in use', (!want[0] || new RegExp(want[0]).test(said0)) && !(want[1] && new RegExp(want[1]).test(said0)), said0.slice(0, 300));
    const flat = t => { t = String(t).replace(/\u00a0/g, ' '); return lang === 'id' ? t.replace(/\*([^*]+)\*/g, '$1') : t; };
    const text = i => m.sections[i].blocks.flatMap(b => b.t === 'ul' ? b.items : b.t === 'pairs' ? b.rows.map(r => r.join(' ')) : b.t === 'metrics' ? b.items.map(q => q.label + ' ' + q.value + ' ' + (q.sub || '')) : b.t === 'cards' ? b.items.flatMap(c => [c.title + (c.sub ? ' ' + c.sub : ''), c.text || '']) : b.text ? [b.text] : []).map(flat);
    const cells = m.sections.flatMap(s => s.blocks.filter(b => b.t === 'table').flatMap(b => b.rows.flat().concat(b.note || '')));
    const said = m.sections.flatMap((_, i) => text(i));
    for (const [what, rx, all] of [['unfilled', /undefined|NaN|Infinity|\bnull\b|\[object|[{}]|\.\.| ,| {2}/, 1], ['“you”', lang === 'id' ? /\b(kamu|anda|saya|kita)\b|\wmu\b(?<!\b(tamu|ilmu|bumu|jamu|semu|temu|bertemu|ketemu))/i : /\byou(r|rs)?\b/i], ['an em dash', /—/, 1], ['the engine', T.engine]]) {
      const hit = said.concat(all ? cells : []).filter(t => rx && rx.test(T.allow ? String(t).replace(T.allow, '') : t)); check(who, 'R5 no sentence is ' + (what === 'unfilled' ? 'unfilled' : 'written with ' + what), !hit.length, hit.slice(0, 2).join(' | ').slice(0, 260));
    }
    const low = said.filter(t => t.length > 60).flatMap(t => t.split(/(?<=[a-z\d%)₂])\. /)).filter(t => /^[a-z\d−]/.test(t)); check(who, 'R5 every sentence opens with a capital', !low.length, low.slice(0, 2).join(' | '));
    for (const kind of ['fig', 'table', 'eq']) { const n = m.sections.flatMap(s => s.blocks.filter(b => b.t === kind && b.n && !b.more).map(b => b.n)); check(who, 'R5 every ' + kind + ' is numbered in order', n.length > 0 === !(T.without || []).includes(kind) && n.every((v, i) => v === i + 1), n.join(' ')); }

    /* The figures */
    const facts = T.facts ? T.facts(await page.evaluate(T.take)) : [];
    for (const [sec, what, want] of facts) check(who, 'R6 section ' + sec + ' gives ' + what, want instanceof RegExp ? want.test(text(sec - 1).join(' ')) : text(sec - 1).join(' ').includes(want), 'wanted “' + want + '”');
    const blank = await page.evaluate(async least => { const out = []; for (const s of ToolReport.last.model.sections) for (const b of s.blocks.flatMap(b => b.t === 'cards' ? b.items.filter(c => c.pic).map(c => ({ t: 'fig', n: c.title, pic: c.pic })) : [b])) if (b.t === 'fig') { const im = new Image(); im.src = b.pic.src || 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(/^<svg[^>]* width=/.test(b.pic.svg) ? b.pic.svg : b.pic.svg.replace('<svg', '<svg width="' + b.pic.w + '" height="' + b.pic.h + '"')); await im.decode(); const c = document.createElement('canvas'); c.width = 60; c.height = 30; const g = c.getContext('2d'); g.drawImage(im, 0, 0, im.width, im.height * (b.pic.src ? 0.6 : 1), 0, 0, 60, 30); const d = g.getImageData(0, 0, 60, 30).data; let ink = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 40 && d[i] + d[i + 1] + d[i + 2] < 700) ink++; if (ink < least) out.push(b.n + ' (' + ink + ')'); } return out; }, T.ink || 60);
    check(who, 'R7 every picture is drawn', !blank.length, blank.join(', '));
  } catch (e) { check(who, 'finishes', false, String(e.message || e).split('\n')[0]); } finally { await ctx.close(); }
}

const args = process.argv.slice(2), opt = k => (args.find(a => a.startsWith('--' + k + '=')) || '').split('=')[1] || '';
const DIR = join(ROOT, '_ref', 'report-check'), want = args.filter(a => !a.startsWith('--')).map(t => t.replace(/\/+$/, '')), only = opt('runs').split(',').filter(Boolean);
for (const f of readdirSync(DIR).filter(f => /^[^_].*\.mjs$/.test(f))) { const m = (await import(pathToFileURL(join(DIR, f)).href)).default, t = m.tool || f.replace(/\.mjs$/, ''); if (!want.length || want.includes(t) || want.includes(t.split('#')[0])) TOOLS[t] = m; }
const names = Object.keys(TOOLS), jobs = [];
for (const t of want) if (!names.some(n => n === t || n.split('#')[0] === t)) { console.error('No report to check in ' + t); process.exit(2); }
for (const t of names) { Object.entries(TOOLS[t].runs).filter(([n]) => !only.length || only.includes(n)).forEach(([n, r], i) => jobs.push(() => one(t, n, r, !i))); }
await Promise.all([0, 1, 2].map(async () => { while (jobs.length) await jobs.shift()(); }));
await browser.close(); server.close(); rmSync(TMP, { recursive: true, force: true });
bad.forEach(l => console.log(l));
if (!poppler) console.log('pdftotext is not installed: R4 was skipped');
console.log('\nreport check: ' + pass + ' passed, ' + bad.length + ' failed');
process.exit(bad.length ? 1 : 0);
