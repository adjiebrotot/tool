// Day and night: site-wide check.
//
// The sun and moon button is in every page's header, and a reader expects it to work the same
// everywhere. It broke twice in ways no other check saw: a page with no click handler of its own
// (AI pages, reading pages, tools that only re-draw on the class change) had a button that did
// nothing, and a guide's demo frame stayed light under a dark page. A cell a page coloured
// itself (a white heading on green) went see-through under the mouse because shared.css's row
// hover outranked it. This loads every shipped page that has the toggle in headless Chromium
// (CDN libraries stubbed, so it runs offline) and holds it to "Day and night" in
// _ref/design-reference.md:
//
//   T1. THE TOGGLE IS THE SHARED ONE. The page loads theme.js, and its toggle is #themeToggle
//       (or #themeBtn), so theme.js draws it and flips the page when nothing else does.
//   T2. A READER'S CLICK FLIPS THE PAGE, and the next click flips it back.
//   T3. A CLICK FROM CODE FLIPS IT TOO. A guide syncs its demo frame, and an embed takes its
//       theme, by clicking the tool's toggle from code: the page has to follow that as well.
//   T4. EVERY FRAME ON THE PAGE CAN FOLLOW. Each same-origin iframe (a guide's demo) with a
//       toggle flips on a click from code, which is how the page syncs it.
//   T5. THE ROW HOVER NEVER TAKES A CELL'S OWN COLOUR. In both themes, a table cell with a
//       background of its own keeps it while the mouse is on its row.
//
// Run: node _ref/theme-check.mjs [tool ...]     (or ONLY=<path fragment>)
import pw from '/opt/node22/lib/node_modules/playwright/index.js';
import { readdirSync, statSync, readFileSync, createReadStream, existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { dirname, join, relative, extname, normalize } from 'node:path';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..');
const ONLY = process.env.ONLY || '';
const TOOLS = process.argv.slice(2).map(t => t.replace(/\/+$/, ''));
const SKIP = new Set(['node_modules', '_ref', 'logos', 'assets', '_audit', 'audit', 'embed', 'legacy']);

function pages(dir, out = []) {
  for (const name of readdirSync(dir)) {
    if (name.startsWith('.') || name.startsWith('_') || SKIP.has(name)) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) pages(p, out);
    else if (name === 'index.html') out.push(p);
  }
  return out;
}
const TOGGLE = /id="(?:themeToggle|themeBtn)"/;
const list = pages(ROOT).filter(f => {
  const rel = relative(ROOT, f).split('\\').join('/');
  if (TOOLS.length && !TOOLS.some(t => rel === t + '/index.html' || rel.startsWith(t + '/'))) return false;
  if (ONLY && !rel.includes(ONLY)) return false;
  return TOGGLE.test(readFileSync(f, 'utf8'));
}).sort();

let pass = 0, fail = 0;
const lines = [];
const check = (page, name, ok, detail) => {
  if (!ok) lines.push('✗ FAIL  ' + page + '  ' + name + (detail ? '  · ' + detail : ''));
  ok ? pass++ : fail++;
};

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.wasm': 'application/wasm',
               '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml',
               '.png': 'image/png', '.jpg': 'image/jpeg', '.xml': 'application/xml', '.txt': 'text/plain' };
const server = createServer((req, res) => {
  const rel = normalize(decodeURIComponent(req.url.split('?')[0].split('#')[0])).replace(/^(\.\.[/\\])+/, '');
  let file = join(ROOT, rel);
  if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
  if (!file.startsWith(ROOT) || !existsSync(file)) { res.writeHead(404); return res.end('not found'); }
  res.writeHead(200, { 'content-type': MIME[extname(file)] || 'application/octet-stream' });
  createReadStream(file).pipe(res);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const ORIGIN = 'http://127.0.0.1:' + server.address().port;

const browser = await pw.chromium.launch();
async function newContext() {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1 });
  await ctx.route('**', route => {
    const url = route.request().url();
    if (url.startsWith(ORIGIN)) return route.continue();
    const type = route.request().resourceType();
    if (type === 'script') return route.fulfill({ status: 200, contentType: 'text/javascript', body: '' });
    if (type === 'stylesheet') return route.fulfill({ status: 200, contentType: 'text/css', body: '' });
    return route.abort();
  });
  await ctx.addInitScript(() => {
    const stub = () => {
      let p;
      const f = function () { return p; };
      p = new Proxy(f, {
        get(t, k) {
          if (k === Symbol.toPrimitive) return () => 0;
          if (k === 'then' || k === Symbol.iterator || k === Symbol.asyncIterator) return undefined;
          if (k === 'length') return 0;
          return p;
        },
        apply() { return p; }, construct() { return p; }, set() { return true; }, has() { return false; }
      });
      return p;
    };
    for (const n of ['Chart', 'd3', 'Plotly', 'XLSX', 'marked', 'DOMPurify', 'hljs', 'mermaid', 'katex',
                     'renderMathInElement', 'html2canvas', 'Papa', 'THREE', 'ace', 'Hammer', 'ChartZoom', 'gtag'])
      if (!(n in window)) window[n] = stub();
    // No tour, no consent banner over the header; start in day.
    const get = Storage.prototype.getItem;
    Storage.prototype.getItem = function (k) { return /-seen$/.test(k) ? '1' : get.call(this, k); };
    try { localStorage.setItem('abt-consent', 'denied'); localStorage.setItem('abt-theme', 'light'); } catch (e) {}
  });
  return ctx;
}

// The theme as theme.js reads it (the JSON Visualiser is body.dark over a light default).
const THEME = `(() => { const b = document.body, dc = b.getAttribute('data-dark-class');
  return dc ? (b.classList.contains(dc) ? 'dark' : 'light') : (b.classList.contains('light') ? 'light' : 'dark'); })()`;
const settle = p => p.waitForTimeout(250);

// Up to 4 rows in each of the first 12 visible tables: the cells with a colour of their own.
const COLOURED = () => {
  const alpha = c => { const m = /rgba?\(([^)]+)\)/.exec(c); if (!m) return 0; const v = m[1].split(','); return v.length > 3 ? +v[3] : 1; };
  const out = [];
  [...document.querySelectorAll('table')].filter(t => t.offsetParent && !t.closest('[aria-hidden="true"]')).slice(0, 12).forEach((t, ti) => {
    t.setAttribute('data-tc', ti);
    [...t.rows].slice(0, 4).forEach((r, ri) => {
      const cells = [...r.cells].map((c, ci) => ({ ci, bg: getComputedStyle(c).backgroundColor }))
        .filter(c => alpha(c.bg) >= 0.3);
      if (cells.length) out.push({ ti, ri, cells });
    });
  });
  return out;
};

async function hoverCheck(page, p, theme) {
  const rows = await p.evaluate(COLOURED);
  const bad = [];
  for (const row of rows) {
    const cell = p.locator(`table[data-tc="${row.ti}"]`).first();
    const tr = cell.locator('tr').nth(row.ri);
    try { await tr.hover({ timeout: 800, force: true }); } catch (e) { continue; }
    const now = await p.evaluate(({ ti, ri }) => [...document.querySelector(`table[data-tc="${ti}"]`).rows[ri].cells]
      .map(c => getComputedStyle(c).backgroundColor), row);
    row.cells.forEach(c => { if (now[c.ci] !== c.bg) bad.push(`table ${row.ti + 1} row ${row.ri + 1} cell ${c.ci + 1}: ${c.bg} → ${now[c.ci]}`); });
  }
  await p.mouse.move(0, 0);
  check(page, `T5 row hover keeps cell colours (${theme})`, !bad.length, bad.slice(0, 3).join('; ') + (bad.length > 3 ? ` (+${bad.length - 3})` : ''));
}

async function one(file) {
  const page = '/' + relative(ROOT, file).split('\\').join('/').replace(/index\.html$/, '');
  const ctx = await newContext();
  const p = await ctx.newPage();
  try {
    await p.goto(ORIGIN + page, { waitUntil: 'load', timeout: 45000 });
    await p.waitForTimeout(500);

    const t1 = await p.evaluate(() => {
      const b = document.querySelector('#themeToggle, #themeBtn');
      return { theme: [...document.scripts].some(s => /(^|\/)theme\.js(\?|$)/.test(s.getAttribute('src') || '')),
               drawn: !!(b && b.classList.contains('btn-theme') && b.querySelector('.ico-sun')) };
    });
    check(page, 'T1 loads theme.js', t1.theme);
    check(page, 'T1 toggle is drawn by theme.js', t1.drawn);

    const btn = p.locator('#themeToggle, #themeBtn').first();
    const start = await p.evaluate(THEME);
    let clicked = true;
    try { await btn.click({ timeout: 3000 }); } catch (e) { clicked = false; check(page, 'T2 toggle can be clicked', false, e.message.split('\n')[0]); }
    if (clicked) {
      await settle(p);
      const once = await p.evaluate(THEME);
      check(page, 'T2 a click flips the page', once !== start, `stayed ${start}`);
      await btn.click({ timeout: 3000 }).catch(() => {});
      await settle(p);
      check(page, 'T2 the next click flips it back', await p.evaluate(THEME) === start);
    }

    const before = await p.evaluate(THEME);
    await p.evaluate(() => document.querySelector('#themeToggle, #themeBtn').click());
    await settle(p);
    check(page, 'T3 a click from code flips the page', await p.evaluate(THEME) !== before, `stayed ${before}`);
    await p.evaluate(() => document.querySelector('#themeToggle, #themeBtn').click());
    await settle(p);

    // Guides load their demo frames as they come into view.
    if (await p.locator('[data-demo]').count()) {
      const H = await p.evaluate(() => document.body.scrollHeight);
      for (let y = 0; y < H; y += 800) { await p.evaluate(y => scrollTo(0, y), y); await p.waitForTimeout(100); }
      await p.evaluate(() => scrollTo(0, 0));
      await p.waitForTimeout(2500);
    }
    for (const f of p.frames()) {
      if (f === p.mainFrame() || !f.url().startsWith(ORIGIN)) continue;
      const r = await f.evaluate(async THEME => {
        const t = document.querySelector('#themeToggle, #themeBtn');
        if (!t) return null;
        const read = () => (0, eval)(THEME);
        const a = read(); t.click();
        await new Promise(r => setTimeout(r, 200));
        const b = read(); t.click();
        return a !== b;
      }, THEME).catch(() => null);
      if (r !== null) check(page, 'T4 frame follows a click from code', r, f.url().replace(ORIGIN, ''));
    }

    for (const theme of ['light', 'dark']) {
      if (await p.evaluate(THEME) !== theme) { await p.evaluate(() => document.querySelector('#themeToggle, #themeBtn').click()); await settle(p); }
      await hoverCheck(page, p, theme);
    }
  } catch (e) {
    check(page, 'loads', false, e.message.split('\n')[0]);
  }
  await ctx.close();
}

let i = 0;
await Promise.all(Array.from({ length: 4 }, async () => { while (i < list.length) await one(list[i++]); }));
lines.sort().forEach(l => console.log(l));
console.log(`\n${list.length} pages · ${pass} passed, ${fail} failed`);
await browser.close(); server.close();
process.exit(fail ? 1 : 0);
