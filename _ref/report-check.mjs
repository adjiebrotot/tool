// Download Report: the check for each tool that has one.
//
//   node _ref/report-check.mjs <tool> [...]          every tool below when none is named
//
// It opens the tool as a reader would, presses Download Report on every Quick Start and on the
// unusual runs listed here, and holds the file to _ref/report-plan.md:
//
//   R1  NOTHING BEFORE THE CLICK. The page loads the button and nothing else of the report.
//   R2  THE BUTTON'S STATES. Off with the run button on once an input moves, on again (and the run
//       button off) when the input is put back, hidden while there is no answer.
//   R3  A FILE ARRIVES, named after the tool and the minute, and the page is as it was: same theme,
//       same zoom, no error, the loading card at "ready".
//   R4  THE PAPER. Every page after the cover has its header, every page its footer with the right
//       page and total, and every section starts on a page of its own. (Needs pdftotext.)
//   R5  THE WORDS. Six sections; no "you", no em dash, no engine, nothing unfilled; a sentence
//       opens with a capital; every figure, table and equation is numbered in order.
//   R6  THE FIGURES ARE THE TOOL'S. What sections 1 and 5 say is worked out again here, from the
//       tool's results by code of its own, and has to be found in the text.
//   R7  EVERY PICTURE IS DRAWN. None is blank.
import pw from '/opt/node22/lib/node_modules/playwright/index.js';
import { readFileSync, createReadStream, existsSync, statSync, mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { dirname, join, extname, normalize } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

/* ---- The tools ------------------------------------------------------------------------------- */
const grp = (n, d = 0) => n.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
const sum = a => a.reduce((p, q) => p + q, 0);
const TOOLS = {
  'capacity-expansion-planner': {
    ready: () => window.__cx && __cx.app.res && __cx.app.solvedKey === __cx.solveKey() && document.getElementById('runBtn').getAttribute('aria-busy') !== 'true',
    // A first visit without the tour, with the inputs open.
    before: () => { localStorage.setItem('capacityexpansion-planner-tour-v4-seen', '1'); localStorage.setItem('abt:ctrl:/capacity-expansion-planner/', '1'); },
    engine: /PyPSA|PSA\.js|HiGHS|solver|optimi[sz]er|browser|GPU|time limit|GitHub/i,
    move: { id: 'cxPeak', to: '1100' },
    runs: {
      grow: { preset: 'grow' }, nz: { preset: 'nz' }, coal: { preset: 'coal' }, island: { preset: 'island' },
      'one year': { preset: 'grow', set: { cxEnd: '2026' } },
      'nothing to build': { preset: 'grow', set: { cxPeak: '500', cxGrowth: '0' }, code: () => __cx.app.model.tech.forEach(t => { t.build = 0; if (t.id === 1) t.retire = 0; }) },
      'left unserved': { preset: 'grow', set: { cxVoll: '70' }, code: () => __cx.app.model.tech.forEach(t => { if (t.id > 3) t.build = 0; }) },
      'falling, a long name': { preset: 'coal', set: { cxGrowth: '-1', cxCarbon: '0' }, code: () => __cx.app.model.tech.forEach(t => { if (t.id === 6) t.name = 'Solar PV with single-axis trackers, Goulburn Valley'; }) }
    },
    open: k => __cx.applyPreset(k), go: () => { __cx.run(); },
    // The plan's own numbers, read here and added up here.
    take: () => { const r = __cx.app.res, T = r.totals; return { P: r.periods, end: r.report.opts.end, disc: r.disc, cost: T.cost, peak: T.peak, served: T.served, gen: T.gen, clean: T.cleanGen, emis: T.emis,
      tech: __cx.app.model.tech.filter(t => r.tech[t.id]).map(t => ({ name: t.name, kind: t.kind, vom: t.vom, avail: t.avail, co2: t.co2, built: r.tech[t.id].built, cap: r.tech[t.id].cap, gen: r.tech[t.id].gen, p: r.tech[t.id].p })), load: r.load }; },
    facts: d => {
      const L = d.P.length - 1, by = d.P.map((_, k) => sum(d.tech.map(t => t.built[k]))), built = sum(by), big = by.indexOf(Math.max(...by)), out = [];
      const mw = v => v >= 100 ? grp(Math.round(v)) : null, cap = k => sum(d.tech.map(t => t.cap[k])), npv = sum(d.cost.map((c, k) => c * d.disc[k])), mwh = sum(d.served.map((e, k) => e * d.disc[k]));
      const near = v => grp(Math.round(v / (v >= 1000 ? 100 : 10)) * (v >= 1000 ? 100 : 10));
      // The writer keeps one decimal in a small system, so a whole number of MW is looked for only in a large one.
      const small = Math.max(...d.P.map((_, k) => sum(d.tech.map(t => t.cap[k])))) < 500; if (small) return out;
      if (built >= 1) out.push([1, 'the capacity built', near(built) + ' MW'], [5, 'the capacity built', grp(Math.round(built)) + ' MW']);
      if (built >= 1 && L && by[big] >= 100) out.push([5, 'the largest step and its year', new RegExp('largest step is in ' + d.P[big] + '\\b[^]{0,120}?\\badds ' + mw(by[big]) + ' MW')],
        [1, 'the largest step and its year', new RegExp(big ? 'largest step, about ' + near(by[big]) + ' MW, comes in ' + d.P[big] : 'about ' + near(by[0]) + ' MW[^.]* in ' + d.P[0])]);
      out.push([1, 'the levelised cost', grp(npv / mwh) + ' '], [5, 'the levelised cost', grp(npv / mwh, 2)]);
      out.push([5, 'capacity in service at the end', mw(cap(L)) + ' MW']);
      // Plants alike in running cost, availability and CO₂ are one source, so the leader is looked for among those.
      const lead = k => { const g = {}; d.tech.filter(t => t.kind !== 'store').forEach(t => { const q = t.kind === 'firm' ? [t.vom, t.avail, t.co2].join() : t.name; (g[q] = g[q] || { names: [], gen: 0 }).names.push(t.name); g[q].gen += t.gen[k]; }); return Object.values(g).sort((a, b) => b.gen - a.gen)[0]; };
      const l0 = lead(0), lL = lead(L), stem = l0.names.length > 1 ? l0.names[0].split(/[,(]/)[0].trim() : l0.names[0];
      out.push([5, 'who leads at the start', stem], [5, 'and with how much', grp(Math.round(l0.gen / 1000)) + ' GWh']);
      // Where solar and wind are curtailed in the same hour, which of them is cut is arbitrary, so the report may give the two as one.
      const pct = v => Math.round(100 * v / d.gen[L]), sky = d.tech.filter(t => /pv|wind|solar/i.test(t.kind)), both = sum(sky.map(t => t.gen[L]));
      if (L) out.push([1, 'who leads at the end', lL.names[0].split(/[,(]/)[0].trim()], [1, 'with what share', lL.gen > 0.9995 * d.gen[L] ? /all of the energy|gives all/ : lL.gen > 0.99 * d.gen[L] ? /almost all/ : new RegExp('\\b' + pct(lL.gen) + '%' + (sky.length > 1 && sky.some(t => lL.names.includes(t.name)) ? '|together[^.]* ' + pct(both) + '%' : ''))]);
      const chg = d.emis[L] / d.emis[0] - 1;
      if (L && d.emis[L] > 0.5 && Math.abs(chg) >= 0.01) out.push([1, 'the change in emissions', Math.round(100 * Math.abs(chg)) + '%'], [5, 'emissions at the end', d.emis[L] >= 1e6 || Math.max(...d.emis) >= 1e6 ? (d.emis[L] / 1e6).toFixed(2) + ' million tonnes' : (d.emis[L] / 1e3).toFixed(1) + ' thousand tonnes']);
      const t = d.load[0].indexOf(Math.max(...d.load[0]));
      out.push([5, 'the peak hour of the first year', grp(Math.round(d.load[0][t])) + ' MW']);
      return out;
    }
  }
};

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
let pass = 0; const bad = [];
const check = (who, name, ok, detail) => { if (ok) pass++; else bad.push('✗ FAIL  ' + who + '  ' + name + (detail ? '  · ' + detail : '')); };
const setField = ([id, v]) => { const e = document.getElementById(id); if (e.type === 'checkbox') e.checked = v; else e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); };
const buttons = () => { const r = document.getElementById('reportBtn'), b = document.getElementById('runBtn'); return { hidden: r.hidden, off: r.disabled, why: r.title, run: b ? !b.disabled : null }; };

async function one(tool, name, run, first) {
  const T = TOOLS[tool], who = tool + ' [' + name + ']';
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, ignoreHTTPSErrors: true, acceptDownloads: true, timezoneId: 'Asia/Kolkata', colorScheme: 'dark' });
  await ctx.addInitScript(T.before);
  const page = await ctx.newPage(), errs = []; page.on('pageerror', e => errs.push(e.message));
  try {
    await page.goto(ORIGIN + '/' + tool + '/', { waitUntil: 'load' }); await page.waitForFunction(T.ready, null, { timeout: 60000 });
    await page.evaluate(T.open, run.preset); await page.waitForFunction(T.ready, null, { timeout: 60000 });
    if (run.set || run.code) {
      for (const f of Object.entries(run.set || {})) await page.evaluate(setField, f);
      if (run.code) await page.evaluate(run.code);
      await page.evaluate(T.go); await page.waitForFunction(T.ready, null, { timeout: 90000 });
    }
    if (first) {
      const early = await page.evaluate(() => performance.getEntriesByType('resource').map(r => r.name).filter(n => /\/report\/(compose|pdf|fonts)|report-eq|\/report\.js|pdfmake/.test(n)));
      check(who, 'R1 nothing of the report is loaded before the click', !early.length, early.join(' '));
      const was = await page.evaluate(id => document.getElementById(id).value, T.move.id), s0 = await page.evaluate(buttons);
      await page.evaluate(setField, [T.move.id, T.move.to]); const s1 = await page.evaluate(buttons);
      await page.evaluate(setField, [T.move.id, was]); const s2 = await page.evaluate(buttons);
      check(who, 'R2 a fresh result: report on, run off', !s0.hidden && !s0.off && !s0.run, JSON.stringify(s0));
      check(who, 'R2 an input moved: report off and says why, run on', s1.off && !!s1.why && s1.run, JSON.stringify(s1));
      check(who, 'R2 the input put back: report on, run off', !s2.off && !s2.run, JSON.stringify(s2));
    }
    const look = () => ({ light: document.body.classList.contains('light'), dpr: devicePixelRatio, y: scrollY, w: document.documentElement.scrollWidth });
    // As the page stood when the click reached it, after Playwright has scrolled to the button.
    await page.evaluate(src => { const look = eval(src); document.getElementById('reportBtn').addEventListener('click', () => { window.__was = look(); }, { capture: true, once: true }); }, '(' + look + ')');
    const wait = page.waitForEvent('download', { timeout: 40000 }).catch(() => null); await page.click('#reportBtn'); const dl = await wait;
    if (!dl) { check(who, 'R3 a file arrives', false, JSON.stringify(await page.evaluate(() => ToolReport.last))); return; }
    const pdf = join(TMP, tool + '-' + name.replace(/\W+/g, '-') + '.pdf'); await dl.saveAs(pdf);
    await page.waitForFunction(() => /ready/i.test((document.querySelector('.report-card') || {}).innerText || ''), null, { timeout: 5000 }).catch(() => {});
    const l0 = await page.evaluate(() => window.__was), l1 = await page.evaluate(look), m = await page.evaluate(() => ToolReport.last.model), pages = await page.evaluate(() => ToolReport.last.pages);
    check(who, 'R3 the file is named after the tool and the minute', new RegExp('^' + tool + '-report-\\d{8}-\\d{4}\\.pdf$').test(dl.suggestedFilename()), dl.suggestedFilename());
    check(who, 'R3 the page is as it was', JSON.stringify(l0) === JSON.stringify(l1), JSON.stringify([l0, l1]));
    check(who, 'R3 the card says it is ready', await page.evaluate(() => /ready/i.test((document.querySelector('.report-card') || {}).innerText || '')));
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
      check(who, 'R4 the contents stay on the cover', /^\s*1\s+Executive Summary\s*$/m.test(P[1] || ''));
      heads.forEach((h, i) => { const at = P.findIndex((t, k) => k && new RegExp('^\\s*' + (i + 1) + '\\s+' + h + '\\s*$', 'm').test(t)), second = at < 0 ? '' : P[at].split('\n').filter(l => l.trim())[1] || ''; check(who, 'R4 section ' + (i + 1) + ' starts its own page', second.includes(h), second.trim()); });
    }

    /* The words */
    check(who, 'R5 the six sections', heads.join('|') === 'Executive Summary|Methodology|Assumptions|Input Data|Results|Disclaimer', heads.join('|'));
    const flat = t => String(t).replace(/\u00a0/g, ' ');
    const text = i => m.sections[i].blocks.flatMap(b => b.t === 'ul' ? b.items : b.t === 'pairs' ? b.rows.map(r => r.join(' ')) : b.t === 'metrics' ? b.items.map(q => q.label + ' ' + q.value + ' ' + (q.sub || '')) : b.text ? [b.text] : []).map(flat);
    const cells = m.sections.flatMap(s => s.blocks.filter(b => b.t === 'table').flatMap(b => b.rows.flat().concat(b.note || '')));
    const said = m.sections.flatMap((_, i) => text(i));
    for (const [what, rx, all] of [['unfilled', /undefined|NaN|Infinity|\bnull\b|\[object|[{}]|\.\.| ,| {2}/, 1], ['“you”', /\byou(r|rs)?\b/i], ['an em dash', /—/, 1], ['the engine', T.engine]]) {
      const hit = said.concat(all ? cells : []).filter(t => rx.test(t)); check(who, 'R5 no sentence is ' + (what === 'unfilled' ? 'unfilled' : 'written with ' + what), !hit.length, hit.slice(0, 2).join(' | ').slice(0, 260));
    }
    const low = said.filter(t => t.length > 60).flatMap(t => t.split(/(?<=[a-z\d%)₂])\. /)).filter(t => /^[a-z\d−]/.test(t)); check(who, 'R5 every sentence opens with a capital', !low.length, low.slice(0, 2).join(' | '));
    for (const kind of ['fig', 'table', 'eq']) { const n = m.sections.flatMap(s => s.blocks.filter(b => b.t === kind && b.n && !b.more).map(b => b.n)); check(who, 'R5 every ' + kind + ' is numbered in order', n.length > 0 && n.every((v, i) => v === i + 1), n.join(' ')); }

    /* The figures */
    const facts = T.facts(await page.evaluate(T.take));
    for (const [sec, what, want] of facts) check(who, 'R6 section ' + sec + ' gives ' + what, want instanceof RegExp ? want.test(text(sec - 1).join(' ')) : text(sec - 1).join(' ').includes(want), 'wanted “' + want + '”');
    const blank = await page.evaluate(async () => { const out = []; for (const s of ToolReport.last.model.sections) for (const b of s.blocks) if (b.t === 'fig' && b.src) { const im = new Image(); im.src = b.src; await im.decode(); const c = document.createElement('canvas'); c.width = 60; c.height = 30; const g = c.getContext('2d'); g.drawImage(im, 0, 0, im.width, im.height * 0.6, 0, 0, 60, 30); const d = g.getImageData(0, 0, 60, 30).data; let ink = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 40 && d[i] + d[i + 1] + d[i + 2] < 700) ink++; if (ink < 60) out.push(b.n + ' (' + ink + ')'); } return out; });
    check(who, 'R7 every picture is drawn', !blank.length, blank.join(', '));
  } catch (e) { check(who, 'finishes', false, String(e.message || e).split('\n')[0]); } finally { await ctx.close(); }
}

const want = process.argv.slice(2).map(t => t.replace(/\/+$/, '')), names = want.length ? want : Object.keys(TOOLS);
const jobs = [];
for (const t of names) { if (!TOOLS[t]) { console.error('No report to check in ' + t); process.exit(2); } Object.entries(TOOLS[t].runs).forEach(([n, r], i) => jobs.push(() => one(t, n, r, !i))); }
await Promise.all([0, 1, 2].map(async () => { while (jobs.length) await jobs.shift()(); }));
await browser.close(); server.close(); rmSync(TMP, { recursive: true, force: true });
bad.forEach(l => console.log(l));
if (!poppler) console.log('pdftotext is not installed: R4 was skipped');
console.log('\nreport check: ' + pass + ' passed, ' + bad.length + ' failed');
process.exit(bad.length ? 1 : 0);
