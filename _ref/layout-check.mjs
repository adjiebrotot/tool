// Lines and edges: site-wide check of the small layout faults a reader sees at once.
//
// The Substation Designer's Add row had a stray line over two of its three fields: a field drew
// its own hairline, right under another field and wrong beside one. The numbers on the diagram
// above it were cut in half by the drawing's edge. No check looked at either. This opens every page
// in headless Chromium, at a desk's width and a phone's, shows its folded panels, and holds what is
// on screen to "Fields on one line" and "The hairline belongs to the stack" in
// _ref/design-reference.md:
//
//   L1. A FIELD NEVER RULES ITSELF. No tool's stylesheet puts a line on a bare .field-row,
//       .field-cols or .slider-block; the stack they are in does (shared.css).
//   L2. NO LINE OVER PART OF A ROW. Nothing with a hairline on top, and no box round it, stands
//       beside a sibling: a row of fields has one line, over all of it.
//   L3. NO DOUBLED LINE. Two hairlines never run one just under the other.
//   L4. NOTHING CUT AT A DRAWING'S EDGE. The words of an inline SVG stay inside it.
//   L5. A BUTTON BESIDE FIELDS ENDS THE ROW, on the line of their boxes.
//   L6. THE GROUPS OF A FORM OPEN ALIKE. In a form named in EVEN below, every group's heading has
//       its hairline under it, one that opens on a drawing or on switches too.
//
// A form that only shows after a click (a dialog, an inspector) is opened in STATES below: a tool
// that adds one adds its state there.
//
// Run: node _ref/layout-check.mjs [tool ...]     (or ONLY=<path fragment>)
import pw from '/opt/node22/lib/node_modules/playwright/index.js';
import { readdirSync, statSync, readFileSync, createReadStream, existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { dirname, join, relative, extname, normalize } from 'node:path';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..');
const ONLY = process.env.ONLY || '';
const TOOLS = process.argv.slice(2).map(t => t.replace(/\/+$/, ''));
const SKIP = new Set(['node_modules', 'logos', 'assets', 'audit', 'embed', 'legacy']);
const WIDTHS = [[1440, 1000], [412, 915]];

const files = (dir, ok, out = []) => {
  for (const name of readdirSync(dir)) {
    if (/^[._]/.test(name) || SKIP.has(name)) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) files(p, ok, out);
    else if (ok(name)) out.push(p);
  }
  return out;
};
const rel = f => relative(ROOT, f).split('\\').join('/');
const wanted = r => (!TOOLS.length || TOOLS.some(t => r.startsWith(t + '/'))) && (!ONLY || r.includes(ONLY));

/* What a page shows only after a click: [name, async page => …], run in order on one page */
const pickOption = (page, k, v) => page.evaluate(([k, v]) => {
  const s = document.querySelector('.sdb-start-left [data-k="' + k + '"] select');
  s.value = v; s.dispatchEvent(new Event('change', { bubbles: true }));
}, [k, v]);
const PLOT = [[51.4588375, 6.7310152], [51.4604398, 6.7315542], [51.4602448, 6.7330831], [51.4593129, 6.7327542], [51.459248, 6.7333045], [51.4584534, 6.7334636]];
const STATES = {
  'substation-designer/builder/': [
    ['Quick Builder', async p => { await p.waitForFunction(() => window.SDB?.S); await p.evaluate(() => document.querySelector('#sdbStartMode [data-val="qb"]').click()); }],
    ['Quick Builder, a plot by its size', p => pickOption(p, 'siteMode', 'fixed')],
    ['Quick Builder, indoor', p => pickOption(p, 'hvMode', 'indoor')],
    ['Quick Builder, a traced plot', p => p.evaluate(ll => {
      document.getElementById('sdbStartClose').click();
      window.SDB.qb = { siteMode: 'fixed', plot: { ll, access: 0, name: 'Plot' }, circuits: [0, 1, 2, 3, 4, 5].map(edge => ({ v: edge % 2 ? 'lv' : 'hv', type: edge % 2 ? 'cable' : 'ohl', edge, at: 0.5 })) };
      document.getElementById('sdbQsBtn').click();
    }, PLOT)],
    // One of every component in a design, then each selected in turn, its folds open
    ['Properties', async p => {
      const ids = await p.evaluate(async () => {
        const { blankDesign, newYard, newEl } = await import('./js/model.js'), { DEFS } = await import('./js/library.js');
        const app = window.SDB, d = blankDesign(), y = newYard(d, 132), bay = { id: 'b1', name: 'Line', kind: 'line', side: 1, col: 0, eq: [] };
        d.yards.push(y); y.bays.push(bay);
        for (const def of Object.values(DEFS)) {
          if (def.kind === 'bay') bay.eq.push(newEl(d, def.type, 5 * (bay.eq.length + 1)));
          else if (def.type !== 'wire') d.items.push({ id: 'i' + def.type, type: def.type, x: 60 + d.items.length % 3 * 20, y: 8 + Math.floor(d.items.length / 3) * 15, P: {} });
        }
        app.load(d, 'Layout');
        document.getElementById('sdbStart').hidden = true;
        document.body.classList.remove('sdb-modal-open');
        document.querySelector('.sdb-side')?.classList.remove('is-folded');
        return [null, y.id, 'b1', ...[...Object.values(app.S.items), ...Object.values(app.S.els)].map(R => (R.item || R.el).id)];
      });
      return ids.map(id => ['Properties of ' + (id || 'the site'), q => q.evaluate(id => window.SDB.select(id), id), 0]);
    }],
    ['Sheets', p => p.evaluate(() => { window.SDB.select(null); document.querySelector('.ctrl-tab[data-tab="sheets"]').click(); })],
    ['Drawing style', p => p.evaluate(() => window.SDB.openDrawStyle())]
  ],
  'capacity-expansion-planner/': [['Technologies open', p => p.evaluate(() => { document.querySelector('.ctrl-tab[data-tab="tech"]').click(); for (const b of document.querySelectorAll('.tech-toggle')) b.click(); })]]
};
// A drawing the reader pans and zooms is a window on it: what runs past its edge is not cut
const WINDOWS = '.sdb-stage, .sdb-ds-whole, .sdb-ds-detail, [data-pan]';

// The forms whose groups all have the line under their heading (L6)
const EVEN = '.sdb-qb';

let pass = 0;
const bad = new Map();
const fault = (what, where) => { if (!bad.has(what)) bad.set(what, []); bad.get(what).push(where); };

/* L1, from the stylesheets */
for (const f of files(ROOT, n => n.endsWith('.css'))) {
  const r = rel(f);
  if (r === 'shared.css' || !wanted(r)) continue;
  const css = readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  let clean = true;
  for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (!/border(-top|-bottom)?\s*:\s*(?!0|none)/.test(m[2])) continue;
    const s = m[1].split(',').map(x => x.trim()).find(x => /^\.(field-row|field-cols|slider-block)(:[\w-]+)?$/.test(x));
    if (s) { clean = false; fault('L1 ' + s + ' rules itself: put the line on the stack it is in', r); }
  }
  if (clean) pass++;
}

/* L2 to L6, on screen */
const MEASURE = ([WINDOWS, EVEN]) => {
  for (const d of document.querySelectorAll('details:not([open])')) d.open = true;
  const out = [], box = e => e.getBoundingClientRect();
  const seen = c => { const m = /rgba?\(([^)]+)\)/.exec(c); if (!m) return true; const v = m[1].split(/[,/]/); return v.length < 4 || +v[3] > 0.02; };
  const line = (s, side) => parseFloat(s['border' + side + 'Width']) > 0 && !/none|hidden/.test(s['border' + side + 'Style']) && seen(s['border' + side + 'Color']);
  const name = e => (e.tagName.toLowerCase() + '.' + [...e.classList].slice(0, 3).join('.')).replace(/\.$/, '') + (e.id && !/\d/.test(e.id) ? '#' + e.id : '');
  // The surface a line is on: a dialog, a dock, a scrolling panel. One over another is no doubled line
  const layer = e => { for (let x = e; x && x !== document.body; x = x.parentElement) { const s = getComputedStyle(x); if (/fixed|absolute|sticky/.test(s.position) || (x !== e && /auto|scroll/.test(s.overflowY))) return x; } return null; };
  const lines = [];
  for (const e of document.body.querySelectorAll('*')) {
    if (e.closest('table, svg, .katex')) continue;
    const s = getComputedStyle(e), top = line(s, 'Top'), foot = line(s, 'Bottom');
    if ((!top && !foot) || line(s, 'Left') || line(s, 'Right') || s.visibility === 'hidden') continue;
    const r = box(e);
    if (r.width < 24 || r.height < 8) continue;
    if (top) lines.push([e, r.top, r.left, r.right]);
    if (foot) lines.push([e, r.bottom, r.left, r.right]);
    if (!top) continue;
    const beside = [...e.parentElement.children].find(x => {
      if (x === e) return false;
      const q = box(x);
      return q.width > 8 && q.height > 8 && (q.left >= r.right - 1 || q.right <= r.left + 1) &&
        Math.min(q.bottom, r.bottom) - Math.max(q.top, r.top) > Math.min(q.height, r.height) / 2;
    });
    if (beside) out.push('L2 a line over part of a row: ' + name(e) + ' in ' + name(e.parentElement));
  }
  lines.sort((a, b) => a[1] - b[1]);
  for (let i = 0; i < lines.length; i++) for (let j = i + 1; j < lines.length && lines[j][1] - lines[i][1] <= 8; j++) {
    const [a, ya, al, ar] = lines[i], [b, yb, bl, br] = lines[j], over = Math.min(ar, br) - Math.max(al, bl);
    if (yb - ya > 1.5 && over > Math.min(ar - al, br - bl) / 2 && layer(a) === layer(b)) out.push('L3 a doubled line: ' + name(a) + ' and ' + name(b));
  }
  for (const t of document.querySelectorAll('svg text')) {
    let v = t.ownerSVGElement;
    while (v && v.parentElement && v.parentElement.closest('svg')) v = v.parentElement.closest('svg');
    if (!v || getComputedStyle(v).overflow === 'visible' || v.closest(WINDOWS)) continue;
    const r = box(t), q = box(v);
    if (r.width < 2 || q.width < 24) continue;
    // (a line of text stands taller than its letters: about a fifth of it, top and bottom, is air)
    if (Math.max(q.top - r.top, r.bottom - q.bottom) > r.height * 0.22 || Math.max(q.left - r.left, r.right - q.right) > 1.5)
      out.push('L4 "' + t.textContent.trim().slice(0, 24) + '" is cut at the edge of ' + name(v));
  }
  for (const b of document.querySelectorAll('.field-cols > button')) {
    const r = box(b), F = [...b.parentElement.querySelectorAll(':scope > .field-row')];
    if (!r.width || !F.length) continue;
    const c = F.map(f => box(f.children[1] || f)), beside = c.some(q => Math.min(q.bottom, r.bottom) - Math.max(q.top, r.top) > r.height / 2);
    const under = r.top >= Math.max(...c.map(q => q.bottom)) - 1;
    if (!under && !(beside && r.left >= Math.max(...c.map(q => q.right)) - 1)) out.push('L5 the button is not at the end of its row: ' + name(b.parentElement));
  }
  for (const t of document.querySelectorAll(EVEN.split(',').map(f => f + ' .field-group > .group-title').join(','))) {
    const w = box(t.parentElement), y = box(t).bottom;
    if (w.width && !lines.some(([e, ly, l, r]) => t.parentElement.contains(e) && Math.abs(ly - y) < 8 && r - l > w.width * 0.8)) out.push('L6 no line under the heading "' + t.textContent.trim() + '"');
  }
  return [...new Set(out)];
};

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.wasm': 'application/wasm',
               '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp' };
const server = createServer((req, res) => {
  const r = normalize(decodeURIComponent(req.url.split('?')[0].split('#')[0])).replace(/^(\.\.[/\\])+/, '');
  let file = join(ROOT, r);
  if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
  if (!file.startsWith(ROOT) || !existsSync(file)) { res.writeHead(404); return res.end('not found'); }
  res.writeHead(200, { 'content-type': MIME[extname(file)] || 'application/octet-stream' });
  createReadStream(file).pipe(res);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const ORIGIN = 'http://127.0.0.1:' + server.address().port;
const browser = await pw.chromium.launch();

async function one(file, [width, height]) {
  const page = '/' + rel(file).replace(/index\.html$/, ''), at = page + ' (' + width + ' px)';
  const ctx = await browser.newContext({ viewport: { width, height }, serviceWorkers: 'block' });
  ctx.setDefaultTimeout(15000);
  await ctx.route('**', r => r.request().url().startsWith(ORIGIN) ? r.continue() : r.abort());
  await ctx.addInitScript(() => {
    // No tour and no consent banner over the page; the control card open
    const get = Storage.prototype.getItem;
    Storage.prototype.getItem = function (k) { return /-seen$/.test(k) ? '1' : get.call(this, k); };
    try { localStorage.setItem('abt-consent', 'denied'); localStorage.setItem('abt:ctrl:' + location.pathname.replace(/index\.html?$/, ''), '1'); } catch (e) {}
  });
  const p = await ctx.newPage();
  const look = async name => {
    const found = await p.evaluate(MEASURE, [WINDOWS, EVEN]);
    if (!found.length) pass++;
    for (const f of found) fault(f, at + (name ? ', ' + name : ''));
  };
  try {
    await p.goto(ORIGIN + page, { waitUntil: 'load' });
    await p.waitForTimeout(350);
    await look('');
    // Every tab of a control card, not only the one it opens on
    if (await p.evaluate(() => {
      const n = document.querySelectorAll('.ctrl-panel').length;
      if (n > 1) document.head.appendChild(Object.assign(document.createElement('style'), { id: 'allTabs', textContent: '.ctrl-scroll > .ctrl-panel { display: block !important; }' }));
      return n > 1;
    })) { await look('every tab'); await p.evaluate(() => document.getElementById('allTabs').remove()); }
    const run = async (name, go, wait = 250) => {
      const more = await go(p);
      if (wait) await p.waitForTimeout(wait);
      if (Array.isArray(more)) for (const m of more) await run(...m); else await look(name);
    };
    for (const s of STATES[page.slice(1)] || []) await run(...s);
  } catch (e) { fault('the page did not open: ' + e.message.split('\n')[0], at); }
  await ctx.close();
}

const queue = files(ROOT, n => n === 'index.html').filter(f => wanted(rel(f)) && /shared\.css/.test(readFileSync(f, 'utf8')))
  .flatMap(f => WIDTHS.map(w => [f, w])).sort((a, b) => !!STATES[rel(b[0]).replace(/index\.html$/, '')] - !!STATES[rel(a[0]).replace(/index\.html$/, '')]);
await Promise.all([...Array(6)].map(async () => { while (queue.length) await one(...queue.shift()); }));
await browser.close();
server.close();

for (const [what, where] of bad) console.log('✗ FAIL  ' + what + '\n          ' + where.slice(0, 4).join('\n          ') + (where.length > 4 ? '\n          and ' + (where.length - 4) + ' more' : ''));
console.log((bad.size ? '\n' : '') + pass + ' passed, ' + bad.size + ' failed');
process.exit(bad.size ? 1 : 0);
