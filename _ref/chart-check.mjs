// Charts — site-wide check.
//
// Every tool that draws an interactive chart makes the reader the same four
// promises, and this drives the real pages in headless Chromium to hold them
// to all four:
//
//   1. THE EXPORT ROW IS ONE ROW. Every chart carries the same cluster, in the
//      same order — Share ⌄ (whose menu holds SVG, PNG, copy and embed, held
//      to its own promises by share-check.mjs), then ⟳ reset zoom — drawn at
//      the same size, pinned to the right edge of its title row on a desktop
//      and spread full width on a phone. A table's ⬇ CSV sits in the same
//      cluster beside the table it exports.
//   2. A GESTURE CANNOT LEAVE THE DATA. Panning and pinching stay inside what
//      the tool actually plotted, and a pinch cannot shrink the window below a
//      handful of points, where there is nothing left to read.
//   3. THE Y AXIS FOLLOWS THE X WINDOW. Zoom into a slice and the axis is
//      sized to that slice, so the shape under the reader's nose is the shape
//      they can read — not a flat smear against a scale built for the rest of
//      the series.
//   4. AXIS TEXT NEVER LANDS ON AXIS TEXT. No title or tick label overlaps
//      another, runs off the canvas, or spills out of the pane it names, on a
//      desktop, a phone and a small phone. Stacked panes are where it breaks.
//
// SHOT=<dir> saves each chart as the check saw it; ONLY=<name> runs one page.
//
// The real Chart.js and chartjs-plugin-zoom are used, not a stub, because the
// promises are about what those libraries do: the files are fetched once into
// _ref/.libcache/ and served from there afterwards, so later runs are offline.
// Market data is synthetic and served from a stubbed Worker, so the DCA tools
// run without touching the network either.
//
// Run: node _ref/chart-check.mjs
import pw from '/opt/node22/lib/node_modules/playwright/index.js';
import { createServer } from 'node:http';
import { createReadStream, existsSync, mkdirSync, readFileSync, writeFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, extname, normalize, basename } from 'node:path';

const { chromium } = pw;
const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..');
const LIBS = join(HERE, '.libcache');

let pass = 0, fail = 0;
const check = (name, ok, detail) => {
  console.log((ok ? '  PASS  ' : '✗ FAIL  ') + name + (detail ? '  — ' + detail : ''));
  ok ? pass++ : fail++;
};

/* ── The site, served the way it is served in production ─────────────────── */
const MIME = { '.html':'text/html', '.js':'text/javascript', '.mjs':'text/javascript', '.wasm':'application/wasm',
               '.css':'text/css', '.json':'application/json', '.svg':'image/svg+xml',
               '.png':'image/png', '.jpg':'image/jpeg', '.xml':'application/xml',
               '.txt':'text/plain', '.woff2':'font/woff2' };
const server = createServer((req, res) => {
  const rel = normalize(decodeURIComponent(req.url.split('?')[0])).replace(/^(\.\.[/\\])+/, '');
  let file = join(ROOT, rel);
  if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
  if (!file.startsWith(ROOT) || !existsSync(file)) { res.writeHead(404); return res.end('not found'); }
  res.writeHead(200, { 'content-type': MIME[extname(file)] || 'application/octet-stream' });
  createReadStream(file).pipe(res);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const ORIGIN = 'http://127.0.0.1:' + server.address().port;

/* ── The chart libraries, cached on first run ────────────────────────────── */
const CDN = [
  'https://cdnjs.cloudflare.com/ajax/libs/Chart.js/4.4.1/chart.umd.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/chartjs-plugin-zoom/2.0.1/chartjs-plugin-zoom.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/hammer.js/2.0.8/hammer.min.js',
  // The Graph Visualiser plots with Plotly, and keeps the same two promises by
  // hand, so its library is cached here too.
  'https://cdnjs.cloudflare.com/ajax/libs/plotly.js/2.27.1/plotly.min.js',
  // The embed viewer loads the smallest Plotly bundle that has a figure's traces.
  'https://cdnjs.cloudflare.com/ajax/libs/plotly.js/2.27.1/plotly-basic.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/plotly.js/2.27.1/plotly-cartesian.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/plotly.js/2.27.1/plotly-gl3d.min.js',
];
mkdirSync(LIBS, { recursive: true });
for (const url of CDN) {
  const file = join(LIBS, basename(url));
  if (existsSync(file)) continue;
  process.stdout.write('fetching ' + basename(url) + '… ');
  try {
    const body = await (await fetch(url)).text();
    writeFileSync(file, body);
    console.log('cached');
  } catch (e) {
    console.log('FAILED');
    console.error('\nThe chart libraries are not cached yet and could not be fetched:\n  ' +
                  e.message + '\nRun this once with network access; afterwards it runs offline.');
    process.exit(2);
  }
}
const libBody = url => readFileSync(join(LIBS, basename(url)), 'utf8');

/* ── Synthetic market data, so the DCA tools run offline ─────────────────── */
function synthSeries(days = 900, seed = 7) {
  const dates = [], prices = [];
  let p = 100, s = seed, d = new Date(Date.UTC(2020, 0, 1));
  for (let i = 0; i < days; i++) {
    s = (s * 1103515245 + 12345) % 2147483648;
    const r = s / 2147483648 - 0.5;
    p = Math.max(1, p * (1 + 0.0006 + r * 0.02));
    d.setUTCDate(d.getUTCDate() + 1);
    const dow = d.getUTCDay();
    if (dow === 0 || dow === 6) { i--; continue; }
    dates.push(d.toISOString().slice(0, 10));
    prices.push(+p.toFixed(4));
  }
  return { dates, prices };
}

/* A small, monotonically growing table, so the Graph Visualiser has something
   whose early years a whole-run y scale would flatten. */
const DEMO_CSV = join(LIBS, 'chart-check-demo.csv');
{
  const rows = ['x,series_a,series_b'];
  let a = 10, b = 5, s = 3;
  for (let i = 0; i < 120; i++) {
    s = (s * 1103515245 + 12345) % 2147483648;
    const r = s / 2147483648 - 0.5;
    a *= 1 + 0.015 + r * 0.03;
    b *= 1 + 0.008 + r * 0.02;
    rows.push(`${i},${a.toFixed(3)},${b.toFixed(3)}`);
  }
  writeFileSync(DEMO_CSV, rows.join('\n'));
}

const browser = await chromium.launch();

async function newPage(viewport) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 1 });
  // The control card opens folded (SharedCtrl); these checks drive its fields.
  await ctx.addInitScript(() => { try { localStorage.setItem('abt:ctrl:' + location.pathname.replace(/index\.html?$/, ''), '1'); } catch (e) {} });
  await ctx.route('**', async route => {
    const url = route.request().url();
    if (url.startsWith(ORIGIN)) return route.continue();
    const lib = CDN.find(c => url.startsWith(c.split('?')[0]) || url.endsWith(basename(c)));
    if (lib) return route.fulfill({ status: 200, contentType: 'text/javascript', body: libBody(lib) });
    if (url.includes('yfinance') || url.includes('workers.dev')) {
      const tickers = (new URL(url).searchParams.get('tickers') || 'TEST').split(',');
      const results = {};
      tickers.forEach((t, i) => {
        const s = synthSeries(900, 7 + i * 13);
        results[t] = { dates: s.dates, prices: s.prices, source: 'test', kind: 'adjusted' };
      });
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ results }) });
    }
    const type = route.request().resourceType();
    if (type === 'script') return route.fulfill({ status: 200, contentType: 'text/javascript', body: '' });
    if (type === 'stylesheet') return route.fulfill({ status: 200, contentType: 'text/css', body: '' });
    return route.abort();
  });
  /* The guided tour offers itself on a first visit and covers the page, so
     every tool is opened as a returning visitor would open it. */
  await ctx.addInitScript(() => {
    const get = Storage.prototype.getItem;
    Storage.prototype.getItem = function (k) {
      return /-seen$/.test(k) ? '1' : get.call(this, k);
    };
  });
  const page = await ctx.newPage();
  return { ctx, page };
}

/* ── In-page probes ──────────────────────────────────────────────────────── */

/* The export cluster, read off the rendered page: what each button says, how
   it is drawn, and where the cluster sits inside its own header row. */
const CLUSTER_PROBE = () => {
  const norm = s => (s || '').replace(/\s+/g, ' ').trim();
  return [...document.querySelectorAll('.btn-cluster')]
    .filter(c => c.offsetParent !== null)
    .map(cluster => {
      const head = cluster.parentElement;
      const hr = head.getBoundingClientRect(), cr = cluster.getBoundingClientRect();
      /* Measured against the header's CONTENT box, not its border box: a modal
         header reserves room on the right for the ✕ that sits in the corner,
         and the cluster is hard right of what it is allowed to use. */
      const hs = getComputedStyle(head);
      const padL = parseFloat(hs.paddingLeft) || 0, padR = parseFloat(hs.paddingRight) || 0;
      const card = cluster.closest('.card, .chart-modal') || head;
      const kr = card.getBoundingClientRect();
      return {
        where: (head.className || '') + ' | ' + norm((head.querySelector('h2,h3') || {}).textContent).slice(0, 40),
        // Only what the reader sees: the ⬇ SVG, ⬇ PNG and ⧉ the markup still
        // lists are folded out of sight into the Share menu.
        buttons: [...cluster.querySelectorAll('button')].filter(b => b.offsetParent !== null)
          // A split button's chevron (no words, a menu of its own) belongs to the button before it.
          .filter(b => !(b.getAttribute('aria-haspopup') && !norm(b.textContent) && b.previousElementSibling && b.previousElementSibling.tagName === 'BUTTON'))
          .map(b => {
          const cs = getComputedStyle(b), r = b.getBoundingClientRect();
          return {
            // The fold chevron (SharedFold) is a glyph with no text of its own.
            id: b.id || b.dataset.act || '', label: b.classList.contains('fold-btn') ? '▾' : norm(b.textContent), title: b.getAttribute('title') || '',
            cls: b.className, font: cs.fontSize, pad: cs.paddingTop + ' ' + cs.paddingLeft,
            radius: cs.borderTopLeftRadius, width: Math.round(r.width), right: Math.round(r.right),
          };
        }),
        clusterRight: Math.round(cr.right), headRight: Math.round(hr.right - padR),
        clusterWidth: Math.round(cr.width), headWidth: Math.round(hr.width - padL - padR),
        cardRight: Math.round(kr.right), cardLeft: Math.round(kr.left),
      };
    });
};

/* Everything the zoom promises depend on, per live chart: its limits, and what
   the y axis does when the x window is narrowed to the FIRST FIFTH of the
   data — the part of a compounding series that a whole-run scale flattens. */
const ZOOM_PROBE = (canvasIds) => {
  const out = [];
  for (const id of canvasIds) {
    const cv = document.getElementById(id) || document.querySelector(id);
    const chart = cv && window.Chart.getChart(cv);
    if (!chart) { out.push({ id, missing: true }); continue; }
    const z = (chart.options.plugins || {}).zoom || {};
    const lim = (z.limits || {}).x;
    const rec = {
      id, lim: lim ? { min: lim.min, max: lim.max, minRange: lim.minRange } : null,
      panMode: z.pan && z.pan.mode, zoomMode: z.zoom && z.zoom.mode,
      wheel: !!(z.zoom && z.zoom.wheel && z.zoom.wheel.enabled),
      pinch: !!(z.zoom && z.zoom.pinch && z.zoom.pinch.enabled),
      fitted: !!(chart.$fitY || chart.$autoFitY ||
                 ((chart.options.plugins || {}).sharedYFit)),
      plugged: (chart.config.plugins || []).some(p => p && p.id === 'sharedYFit') ||
               !!window.Chart.registry.plugins.get('sharedYFit'),
    };
    if (!lim) { out.push(rec); continue; }

    // The axis, zoomed all the way out.
    chart.resetZoom();
    const yIds = Object.keys(chart.scales).filter(k => chart.scales[k].axis === 'y');
    rec.full = {};
    yIds.forEach(k => { rec.full[k] = { min: chart.scales[k].min, max: chart.scales[k].max }; });

    /* Push past both ends of the data and past the pinch floor, through the
       same calls a wheel, a drag and a pinch make — chart.zoom/chart.pan —
       rather than the programmatic zoomScale, which is documented to ignore
       the limits. */
    const span = lim.max - lim.min;
    for (let i = 0; i < 12; i++) chart.zoom(0.5, 'none');          // pinch out, hard
    rec.pastEnds = { min: chart.scales.x.min, max: chart.scales.x.max };
    chart.resetZoom();
    chart.pan({ x: 100000 }, undefined, 'none');
    rec.pannedLeft = { min: chart.scales.x.min, max: chart.scales.x.max };
    chart.resetZoom();
    chart.pan({ x: -100000 }, undefined, 'none');
    rec.pannedRight = { min: chart.scales.x.min, max: chart.scales.x.max };
    chart.resetZoom();
    for (let i = 0; i < 40; i++) chart.zoom(1.6, 'none');          // pinch in, hard
    rec.pinchedIn = chart.scales.x.max - chart.scales.x.min;

    // Zoom to the first fifth and see what the y axes did.
    chart.resetZoom();
    const wMin = lim.min, wMax = lim.min + span / 5;
    chart.zoomScale('x', { min: wMin, max: wMax }, 'none');
    rec.window = { min: wMin, max: wMax };
    rec.zoomed = {};
    yIds.forEach(k => { rec.zoomed[k] = { min: chart.scales[k].min, max: chart.scales[k].max }; });

    // What is actually IN that window, per y axis, so the axis can be checked
    // against the data rather than against itself.
    rec.data = {};
    chart.data.datasets.forEach((ds, i) => {
      if (!chart.isDatasetVisible(i)) return;
      // A series marked noAutoFit is one the tool deliberately lets run off
      // the top — a simulated band's best decile, say — and says so in the
      // chart's own subtitle. It is not the axis's to hold.
      if (ds.noAutoFit) return;
      const ax = ds.yAxisID || 'y';
      const d = rec.data[ax] || (rec.data[ax] = { winMin: null, winMax: null, allMax: null, allMin: null });
      (ds.data || []).forEach((p, k) => {
        let x = k, y = p;
        if (p && typeof p === 'object') { x = typeof p.x === 'number' ? p.x : k; y = p.y; }
        if (typeof y !== 'number' || !isFinite(y)) return;
        if (d.allMax === null || y > d.allMax) d.allMax = y;
        if (d.allMin === null || y < d.allMin) d.allMin = y;
        if (x < wMin || x > wMax) return;
        if (d.winMax === null || y > d.winMax) d.winMax = y;
        if (d.winMin === null || y < d.winMin) d.winMin = y;
      });
    });
    rec.stacked = {};
    yIds.forEach(k => { rec.stacked[k] = !!chart.options.scales[k].stacked; });
    chart.resetZoom();
    out.push(rec);
  }
  return out;
};

/* Every piece of text an axis draws — its title and each tick label — as the
   box it actually occupies on the canvas, so two of them landing on each other
   can be caught by geometry rather than by eye. A chart of stacked panes
   (financialfreedom's flows over balance, dcasimulator's price over its
   oscillators) is where this goes wrong: Chart.js narrows every left axis to
   a share of the width, and centres each title on its own pane whatever the
   pane's height, so a long title runs into the pane beside it. */
const TEXT_PROBE = (canvasIds) => {
  const H = window.Chart.helpers;
  const out = [];
  const selectors = canvasIds.length ? canvasIds : [];
  for (const id of selectors) {
    const cv = document.getElementById(id) || document.querySelector(id);
    const chart = cv && window.Chart.getChart(cv);
    if (!chart || cv.offsetParent === null) continue;
    const ctx = chart.ctx;
    const boxes = [];
    const measure = (text, font) => { ctx.save(); ctx.font = font.string; const w = ctx.measureText(text).width; ctx.restore(); return w; };
    for (const sc of Object.values(chart.scales)) {
      const o = sc.options;
      if (!o || o.display === false || !sc.width && !sc.height) continue;
      const horiz = sc.isHorizontal();
      const pos = o.position;
      const t = o.title;
      if (t && t.display && t.text) {
        const font = H.toFont(t.font);
        const pad = H.toPadding(t.padding);
        const lines = Array.isArray(t.text) ? t.text : [t.text];
        const w = Math.max(...lines.map(l => measure(String(l), font)));
        const thick = font.lineHeight * lines.length;
        if (horiz) {
          const cx = (sc.left + sc.right) / 2;
          const bottom = pos === 'top' ? sc.top + pad.top + thick : sc.bottom - pad.bottom;
          boxes.push({ kind: 'title', scale: sc.id, text: lines.join(' '),
            x0: cx - w / 2, x1: cx + w / 2, y0: bottom - thick, y1: bottom,
            pane: { y0: sc.top, y1: sc.bottom, x0: sc.left, x1: sc.right } });
        } else {
          const cy = (sc.top + sc.bottom) / 2;
          const x0 = pos === 'right' ? sc.right - pad.top - thick : sc.left + pad.top;
          boxes.push({ kind: 'title', scale: sc.id, text: lines.join(' '),
            x0, x1: x0 + thick, y0: cy - w / 2, y1: cy + w / 2,
            pane: { y0: sc.top, y1: sc.bottom, x0: sc.left, x1: sc.right } });
        }
      }
      if (o.ticks && o.ticks.display !== false && sc.getLabelItems) {
        for (const it of sc.getLabelItems()) {
          const lo = it.options || {};
          if (lo.rotation) continue;               // rotated labels are Chart.js's own business
          const font = it.font;
          const lines = Array.isArray(it.label) ? it.label : [it.label];
          const w = Math.max(...lines.map(l => measure(String(l), font)));
          const h = font.size * lines.length;
          const [x, y] = lo.translation || [0, 0];
          const ty = y + (it.textOffset || 0);
          let x0 = lo.textAlign === 'right' ? x - w : lo.textAlign === 'center' ? x - w / 2 : x;
          let y0 = lo.textBaseline === 'top' ? ty : lo.textBaseline === 'bottom' ? ty - h : ty - h / 2;
          boxes.push({ kind: 'tick', scale: sc.id, text: lines.join(' '), x0, x1: x0 + w, y0, y1: y0 + h });
        }
      }
    }
    const hits = [];
    const tol = 0.5;
    for (let i = 0; i < boxes.length; i++) {
      const a = boxes[i];
      // A title has to fit the pane it names: longer than its axis, it spills
      // into the neighbouring pane or off the canvas.
      if (a.kind === 'title') {
        const horiz = a.y1 - a.y0 < a.x1 - a.x0 && a.pane.x1 - a.pane.x0 > a.pane.y1 - a.pane.y0;
        const p = a.pane;
        if (!horiz && (a.y0 < p.y0 - tol || a.y1 > p.y1 + tol))
          hits.push(`${a.scale} title "${a.text}" (${Math.round(a.y1 - a.y0)}px) is taller than its pane (${Math.round(p.y1 - p.y0)}px)`);
        if (horiz && (a.x0 < p.x0 - tol || a.x1 > p.x1 + tol))
          hits.push(`${a.scale} title "${a.text}" is wider than its axis`);
      }
      for (let j = i + 1; j < boxes.length; j++) {
        const b = boxes[j];
        if (a.kind === 'tick' && b.kind === 'tick' && a.scale === b.scale) continue; // Chart.js's autoSkip
        const ox = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0);
        const oy = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0);
        if (ox > tol && oy > tol)
          hits.push(`${a.scale} ${a.kind} "${a.text}" overlaps ${b.scale} ${b.kind} "${b.text}"`);
      }
      // Nothing an axis writes may leave the canvas.
      if (a.x0 < -tol || a.y0 < -tol || a.x1 > chart.width + tol || a.y1 > chart.height + tol)
        hits.push(`${a.scale} ${a.kind} "${a.text}" runs off the canvas`);
    }
    out.push({ id, width: chart.width, height: chart.height, count: boxes.length, hits,
               scales: Object.keys(chart.scales).filter(k => chart.scales[k].options.display !== false) });
  }
  return out;
};

/* ── What each page has to show before it can be checked ─────────────────── */
const PAGES = [
  {
    name: 'financialfreedom',
    url: '/financialfreedom/',
    charts: ['ffChart', 'ddChart'],
    async prep(page) {
      await page.click('#simBtn');
      await page.waitForFunction(() => !!window.Chart.getChart(document.getElementById('ffChart')));
    },
  },
  {
    name: 'borrowingcapacity',
    url: '/borrowingcapacity/',
    charts: ['chartCanvas'],
  },
  {
    name: 'global-income-tax-calculator',
    url: '/global-income-tax-calculator/',
    charts: ['chartCanvas'],
  },
  {
    name: 'financingvscash',
    url: '/financingvscash/',
    charts: ['chartCanvas'],
  },
  {
    name: 'pisahvsgabung',
    url: '/pisahvsgabung/',
    charts: ['chartCanvas', 'chartCanvas2'],
  },
  {
    name: 'rentvsownhouse',
    url: '/rentvsownhouse/',
    charts: ['chartCanvas'],
  },
  {
    name: 'dcasimulator',
    url: '/dcasimulator/',
    charts: ['priceCanvas', 'equityCanvas'],
    async prep(page) {
      // Load one ticker (the Worker is stubbed above), then run the default
      // scenarios the page seeds against it.
      await page.fill('#tickerPoolInput', 'TEST');
      await page.click('#loadTickersBtn');
      await page.waitForTimeout(1200);
      await page.click('.ctrl-tab[data-tab="securities"]');
      await page.click('#simBtn');
      await page.waitForFunction(
        () => !!window.Chart.getChart(document.getElementById('equityCanvas')), null, { timeout: 60000 });
    },
  },
  {
    // Optimise mode draws a sweep in its own card: one setting of the seeded
    // S&P500 scenario, its day of the month, over every day a month can have.
    name: 'dcasimulator (optimise)',
    url: '/dcasimulator/',
    charts: ['optCanvas'],
    async prep(page) {
      await page.click('.ctrl-tab[data-tab="securities"]');
      await page.click('.sc-tab:nth-child(1)');
      await page.click('.opt-btn[data-opt="dayOfMonth"]');
      await page.click('#optDoneBtn');
      await page.click('#simBtn');
      await page.waitForFunction(
        () => !document.getElementById('optCard').hidden && !!window.Chart.getChart(document.getElementById('optCanvas')), null, { timeout: 60000 });
    },
  },
  {
    name: 'dcasimulator/portfolio',
    url: '/dcasimulator/portfolio/',
    charts: ['valueCanvas', 'compCanvas', 'priceCanvas'],
    async prep(page) {
      await page.fill('#tickerPoolInput', 'TEST');
      await page.click('#loadTickersBtn');
      await page.waitForTimeout(1200);
      await page.click('.ctrl-tab[data-tab="portfolios"]');
      await page.click('#simBtn');
      await page.waitForFunction(
        () => !!window.Chart.getChart(document.getElementById('valueCanvas')), null, { timeout: 60000 });
      // The per-portfolio breakdown charts are drawn under the detail section.
      await page.waitForFunction(
        () => !!window.Chart.getChart(document.getElementById('compCanvas')), null, { timeout: 60000 });
    },
  },
  {
    name: 'graphvisualiser',
    url: '/graphvisualiser/',
    plotly: true,
    charts: [],
    async prep(page) {
      await page.setInputFiles('#fileInput', DEMO_CSV);
      await page.waitForTimeout(800);
      await page.click('#renderBtn');
      await page.waitForFunction(() => {
        const d = document.getElementById('plotDiv');
        return d && d.layout && d.layout.xaxis && d.layout.xaxis.range;
      }, null, { timeout: 20000 });
    },
  },
  {
    // An SVG single-line diagram, no Chart.js or Plotly: only its export rows
    // are held here (the diagram's cluster and the results table's ⬇ CSV).
    name: 'loadflow-simulator',
    url: '/loadflow-simulator/',
    charts: [],
    async prep(page) {
      await page.waitForFunction(() => /\S/.test(document.getElementById('sldStage').getAttribute('data-share-sig') || ''), null, { timeout: 20000 });
    },
  },
  {
    // The ED/UC Simulator: its SVG diagram's cluster, and four Chart.js charts
    // over a day of the solar and battery preset (the commitment chart is
    // floating bars on a linear hour axis).
    name: 'ed-uc-simulator',
    url: '/ed-uc-simulator/',
    charts: ['dispCanvas', 'priceCanvas', 'commitCanvas', 'storeCanvas'],
    async prep(page) {
      await page.click('.quick-start-btn[data-preset="solar"]');
      await page.waitForFunction(() => window.Chart && Chart.getChart('storeCanvas') && Chart.getChart('commitCanvas'), null, { timeout: 30000 });
      await page.waitForTimeout(400);
    },
  },
  {
    // Its Dispatch chart with the curtailment pane stacked under it: two
    // areas over three days, whose wind farms are curtailed at night.
    name: 'ed-uc-simulator/curtailment',
    url: '/ed-uc-simulator/',
    charts: ['dispCanvas'],
    async prep(page) {
      await page.click('.quick-start-btn[data-preset="areas"]');
      await page.waitForFunction(() => window.Chart && Chart.getChart('dispCanvas') && Chart.getChart('dispCanvas').scales.yCurt && !document.getElementById('runBtn').disabled, null, { timeout: 60000 });
      await page.waitForTimeout(400);
    },
  },
  {
    // The Capacity Expansion Planner: two stacked histograms and a stacked
    // area over every calendar year (the cost one with a second axis), and
    // the typical days' dispatch, hour by hour, opened from its fold, of the
    // coal exit preset, which retires plant and sheds a little demand.
    name: 'capacity-expansion-planner',
    url: '/capacity-expansion-planner/',
    charts: ['capCanvas', 'energyCanvas', 'dayCanvas', 'costCanvas'],
    async prep(page) {
      await page.click('.quick-start-btn[data-preset="coal"]');
      await page.waitForFunction(() => window.__cx && __cx.app.res && __cx.app.res.report.ok && __cx.app.res.report.opts.peak === 4000 && document.getElementById('runBtn').getAttribute('aria-busy') !== 'true' && Chart.getChart('dayCanvas'), null, { timeout: 60000 });
      await page.evaluate(() => window.__cx.unfold('day'));
      await page.waitForTimeout(400);
    },
  },
  {
    // Its typical days with the curtailment pane stacked under them: the
    // default plan's last decision year, whose sun and wind are curtailed at
    // midday.
    name: 'capacity-expansion-planner/curtailment',
    url: '/capacity-expansion-planner/',
    charts: ['dayCanvas'],
    async prep(page) {
      await page.waitForFunction(() => window.__cx && __cx.app.res && __cx.app.res.report.ok && document.getElementById('runBtn').getAttribute('aria-busy') !== 'true' && Chart.getChart('dayCanvas'), null, { timeout: 60000 });
      await page.evaluate(() => { window.__cx.unfold('day'); window.__cx.setYear(__cx.app.res.periods.length - 1); });
      await page.waitForFunction(() => Chart.getChart('dayCanvas').scales.yCurt, null, { timeout: 10000 });
      await page.waitForTimeout(400);
    },
  },
  {
    // The Dynamic Line Rating Simulator: a year of hourly ratings, the duration
    // curve, the conductor temperature and the weather, on Hunter Valley, whose
    // load draws the temperature chart. Its weather is baked in, so no network.
    name: 'dynamic-line-rating-simulator',
    url: '/dynamic-line-rating-simulator/',
    charts: ['ratingCanvas', 'durCanvas', 'tempCanvas', 'wxCanvas'],
    async prep(page) {
      await page.click('.quick-start-btn[data-preset="hunter"]');
      await page.waitForFunction(() => window.DLRApp && DLRApp.result && !DLRApp.running && !DLRApp.stale && Chart.getChart('tempCanvas'), null, { timeout: 30000 });
      await page.waitForTimeout(300);
    },
  },
  {
    // A Plotly plot like the Graph Visualiser's. The zoom promises are tested
    // on a series that climbs steeply, so the left of it sits well under the
    // whole run's top, which is what the y refit has to come down to.
    name: 'valuateeverything',
    url: '/valuateeverything/',
    plotly: true,
    charts: [],
    async prep(page) {
      await page.evaluate(() => {
        const sel = document.getElementById('entryMode');
        sel.value = 'text'; sel.dispatchEvent(new Event('change', { bubbles: true }));
        const t = document.getElementById('dataText');
        t.value = 'Price, Size\n' + [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(n => (1000 + 1000 * n * n / 10) + ', ' + n).join('\n');
        t.dispatchEvent(new Event('input', { bubbles: true }));
      });
      // The text box parses after a short pause and only marks the answer stale;
      // the plot redraws on Valuate. Wait for the listings to land, then press it,
      // or the probe measures the sample the page opened on.
      await page.waitForFunction(() => /10 listings/.test(document.getElementById('textStatus').textContent), null, { timeout: 20000 });
      await page.click('#valuateBtn');
      await page.waitForFunction(() => {
        const d = document.getElementById('plotDiv');
        return d && d.layout && d.layout.xaxis && d.layout.xaxis.range && d.data && d.data.length >= 2 &&
          d.data.some(t => (t.y || []).some(y => Math.abs(y - 11000) < 1));
      }, null, { timeout: 20000 });
      await page.waitForTimeout(400);
    },
  },
  {
    name: 'rentvsownhouse/sensitivity',
    url: '/rentvsownhouse/sensitivity/',
    charts: ['.cm-canvas'],
    async prep(page) {
      // This tool draws its chart in a popup, one scenario at a time.
      await page.waitForSelector('.show-chart', { timeout: 20000 });
      await page.click('.show-chart');
      await page.waitForFunction(
        () => !!window.Chart.getChart(document.querySelector('.cm-canvas')), null, { timeout: 20000 });
    },
  },
  {
    name: 'rentvsownhouse/sensitivity (all scenarios)',
    url: '/rentvsownhouse/sensitivity/',
    charts: ['.gc-canvas'],
    async prep(page) {
      await page.click('#compareAllBtn');
      await page.waitForFunction(
        () => !!window.Chart.getChart(document.querySelector('.gc-canvas')), null, { timeout: 20000 });
    },
  },
  /* The Indonesian pages are baked from the English ones, so they carry the
     same row and the same charts — and have to prove it. */
  { name: 'pisahvsgabung/id', url: '/pisahvsgabung/id/', charts: ['chartCanvas', 'chartCanvas2'] },
  /* The states the gesture checks above never reach but the axis-text check
     has to: an optimisation sweep, and the DCA price chart with its oscillator
     panes stacked under the price, which is the tallest stack on the site. */
  {
    name: 'financingvscash (optimise)',
    url: '/financingvscash/',
    charts: ['chartCanvas'],
    textOnly: true,
    async prep(page) {
      await page.click('.ctrl-tab[data-tab="scenarios"]');
      await page.click('.opt-btn[data-opt="financeRate"]');
      await page.click('#optDoneBtn');
      await page.click('#simBtn');
      await page.waitForFunction(
        () => { const c = window.Chart.getChart(document.getElementById('chartCanvas')); return !!c && /Finance Rate/.test(c.options.scales.x.title.text); }, null, { timeout: 20000 });
    },
  },
  {
    name: 'dcasimulator (indicators)',
    url: '/dcasimulator/',
    charts: ['priceCanvas'],
    textOnly: true,
    async prep(page) {
      await page.fill('#tickerPoolInput', 'TEST');
      await page.click('#loadTickersBtn');
      await page.waitForTimeout(1200);
      await page.click('.ctrl-tab[data-tab="securities"]');
      // One oscillator family per seeded security, so the stack is as tall
      // as the page lets it get.
      await page.evaluate(() => {
        const styles = ['tech-rsi', 'tech-macd-hist', 'tech-adx'];
        while (document.querySelectorAll('.sc-tab').length < 3) document.getElementById('addScenarioBtn').click();
        const n = document.querySelectorAll('.sc-tab').length;
        for (let i = 0; i < n; i++) {
          document.querySelectorAll('.sc-tab')[i].click();
          document.querySelector('#scenarioConfig .cat-pill[data-cat="tech"]').click();
          const r = document.querySelector(`#scenarioConfig input[type=radio][value="${styles[i % styles.length]}"]`);
          r.checked = true;
          r.dispatchEvent(new Event('change', { bubbles: true }));
        }
      });
      await page.click('#simBtn');
      await page.waitForFunction(
        () => !!window.Chart.getChart(document.getElementById('priceCanvas')), null, { timeout: 60000 });
      // The switch is a styled label over a hidden checkbox.
      await page.evaluate(() => {
        const t = document.getElementById('showTechToggle');
        t.checked = true;
        t.dispatchEvent(new Event('change', { bubbles: true }));
      });
      // The price chart opens on the first scenario alone; show them all, so
      // every oscillator family gets its pane. Each click rebuilds the key.
      for (let k = 0; k < 6; k++) {
        const hidden = await page.$('#priceLegend .legend-item.hidden');
        if (!hidden) break;
        await hidden.evaluate(el => el.click());
        await page.waitForTimeout(150);
      }
      await page.waitForTimeout(600);
    },
  },
  { name: 'rentvsownhouse/id', url: '/rentvsownhouse/id/', charts: ['chartCanvas'] },
];

/* The Graph Visualiser plots with Plotly, which has no zoom plugin to hand the
   two promises to, so the tool keeps them itself: this drives the same three
   gestures against it and reads the axis ranges back. */
const PLOTLY_PROBE = async () => {
  const div = document.getElementById('plotDiv');
  const ranges = () => ({ x: div.layout.xaxis.range.slice(), y: div.layout.yaxis.range.slice() });
  const settle = () => new Promise(r => setTimeout(r, 250));
  const opened = ranges();
  const span = opened.x[1] - opened.x[0];
  await Plotly.relayout(div, { 'xaxis.range': [opened.x[1] + span, opened.x[1] + span * 2] });
  await settle();
  const pannedPast = ranges();
  await Plotly.relayout(div, { 'xaxis.range': [opened.x[0] - span * 3, opened.x[1] + span * 3] });
  await settle();
  const zoomedOut = ranges();
  const wMin = opened.x[0], wMax = opened.x[0] + span / 5;
  await Plotly.relayout(div, { 'xaxis.range': [wMin, wMax] });
  await settle();
  const zoomedIn = ranges();
  // What is in that window, read off the traces the plot is drawing.
  let winMax = null, allMax = null;
  div.data.forEach(t => (t.y || []).forEach((y, i) => {
    const x = typeof t.x[i] === 'number' ? t.x[i] : i;
    if (typeof y !== 'number') return;
    if (allMax === null || y > allMax) allMax = y;
    if (x < wMin || x > wMax) return;
    if (winMax === null || y > winMax) winMax = y;
  }));
  await Plotly.relayout(div, { 'xaxis.range': opened.x.slice() });
  return { opened, pannedPast, zoomedOut, zoomedIn, winMax, allMax };
};

/* The order every export cluster reads in. A cluster may carry a subset (a
   table has only CSV), but never a different order. Share is Bagikan on an
   Indonesian page. A folded table's chevron comes last, after CSV. A network
   diagram that rearranges itself (the Project Scheduler) leads with Compact,
   whose own chevron is read as part of it. */
const ORDER = [['Compact'], ['Share', 'Bagikan'], ['⟳'], ['⬇ CSV'], ['▾']];
const rank = label => {
  const i = ORDER.findIndex(o => o.some(w => label.startsWith(w)));
  return i < 0 ? 99 : i;
};

/* ── 4. axis text never lands on axis text ── */
async function checkAxisText(page, spec, where) {
  if (!spec.charts.length) return;
  const res = await page.evaluate(TEXT_PROBE, spec.charts);
  // SHOT=<dir> saves each chart as the check saw it, for a look by eye.
  if (process.env.SHOT) {
    mkdirSync(process.env.SHOT, { recursive: true });
    for (const r of res) {
      const el = await page.$('#' + r.id).catch(() => null) || await page.$(r.id);
      if (el) await el.screenshot({ path: join(process.env.SHOT,
        (spec.name + '-' + r.id + '-' + where).replace(/[^a-z0-9]+/gi, '_') + '.png') }).catch(() => {});
    }
  }
  for (const r of res) {
    check(`${spec.name} [${r.id}] T1 ${where}: no axis title or tick label overlaps another, or leaves its pane`,
          r.hits.length === 0,
          r.hits.length ? r.hits.slice(0, 4).join('; ') + (r.hits.length > 4 ? ` (+${r.hits.length - 4} more)` : '')
                        : `${r.count} text boxes on ${r.width}×${r.height} (${r.scales.join(", ")})`);
  }
}

const styles = new Map();   // font/padding seen across the whole site

const ONLY = process.env.ONLY;   // e.g. ONLY=financialfreedom, to rerun one page
for (const spec of PAGES) {
  if (ONLY && !spec.name.includes(ONLY)) continue;
  console.log('\n── ' + spec.name + ' ──');
  const { ctx, page } = await newPage({ width: 1440, height: 1000 });
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.goto(ORIGIN + spec.url, { waitUntil: 'load' });
  await page.waitForTimeout(400);
  if (spec.prep) {
    try { await spec.prep(page); }
    catch (e) { check(spec.name + ': the page reaches a chart', false, e.message); await ctx.close(); continue; }
  }
  await page.waitForTimeout(500);

  if (spec.textOnly) {
    await checkAxisText(page, spec, 'on a desktop');
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(400);
    await checkAxisText(page, spec, 'on a phone');
    await page.setViewportSize({ width: 360, height: 740 });
    await page.waitForTimeout(400);
    await checkAxisText(page, spec, 'on a small phone');
    check(spec.name + ' E no page errors', errors.length === 0, errors.slice(0, 2).join(' | '));
    await ctx.close();
    continue;
  }

  /* ── 1. the export row ── */
  const clusters = await page.evaluate(CLUSTER_PROBE);
  check(spec.name + ' C1 every chart and table carries an export cluster', clusters.length > 0,
        clusters.length + ' cluster(s)');

  let orderOk = true, styleOk = true, titleOk = true, rightOk = true, insideOk = true;
  const problems = [];
  for (const c of clusters) {
    const ranks = c.buttons.map(b => rank(b.label));
    if (ranks.some(r => r === 99)) { orderOk = false; problems.push(c.where + ': unknown button ' + c.buttons.map(b => b.label).join('/')); }
    for (let i = 1; i < ranks.length; i++) if (ranks[i] < ranks[i - 1]) { orderOk = false; problems.push(c.where + ': out of order'); }
    for (const b of c.buttons) {
      if (!/btn-secondary/.test(b.cls) || !/btn-sm/.test(b.cls)) { styleOk = false; problems.push(c.where + '/' + b.label + ': ' + b.cls); }
      if (!b.title) { titleOk = false; problems.push(c.where + '/' + b.label + ': no title'); }
      styles.set(b.font + ' | ' + b.pad + ' | ' + b.radius, (styles.get(b.font + ' | ' + b.pad + ' | ' + b.radius) || 0) + 1);
      if (b.right > c.cardRight + 1) { insideOk = false; problems.push(c.where + '/' + b.label + ': overflows the card'); }
    }
    if (c.clusterRight < c.headRight - 2) { rightOk = false; problems.push(c.where + ': cluster not at the right edge (' + c.clusterRight + ' vs ' + c.headRight + ')'); }
  }
  check(spec.name + ' C2 the cluster reads Share, reset (CSV for a table)', orderOk, problems.filter(p => /order|unknown/.test(p)).join('; '));
  check(spec.name + ' C3 every button is drawn at the shared size', styleOk, problems.filter(p => /btn-/.test(p)).join('; '));
  check(spec.name + ' C4 and says what it does on hover', titleOk, problems.filter(p => /no title/.test(p)).join('; '));
  check(spec.name + ' C5 the cluster sits hard right of its title row', rightOk, problems.filter(p => /right edge/.test(p)).join('; '));
  check(spec.name + ' C6 and nothing overflows the card', insideOk, problems.filter(p => /overflows/.test(p)).join('; '));

  /* ── 2 and 3. the gestures ── */
  const charts = await page.evaluate(ZOOM_PROBE, spec.charts);
  for (const r of charts) {
    const tag = spec.name + ' [' + r.id + ']';
    if (r.missing) { check(tag + ' Z0 the chart exists', false, 'no Chart.js instance'); continue; }
    check(tag + ' Z1 pan and pinch are bounded by the data',
          !!r.lim && isFinite(r.lim.min) && isFinite(r.lim.max) && r.lim.max > r.lim.min && r.lim.minRange > 0,
          r.lim ? `${r.lim.min}..${r.lim.max}, floor ${Number(r.lim.minRange).toFixed(3)}` : 'no limits');
    if (!r.lim) continue;
    check(tag + ' Z2 the gestures are the shared ones',
          r.panMode === 'x' && r.zoomMode === 'x' && r.wheel && r.pinch,
          `pan ${r.panMode}, zoom ${r.zoomMode}, wheel ${r.wheel}, pinch ${r.pinch}`);
    const eps = 1e-6;
    check(tag + ' Z3 zooming out cannot pull past the data',
          r.pastEnds.min >= r.lim.min - eps && r.pastEnds.max <= r.lim.max + eps,
          `${r.pastEnds.min.toFixed(2)}..${r.pastEnds.max.toFixed(2)} inside ${r.lim.min}..${r.lim.max}`);
    check(tag + ' Z4 nor can panning either way',
          r.pannedLeft.min >= r.lim.min - eps && r.pannedRight.max <= r.lim.max + eps,
          `left ${r.pannedLeft.min.toFixed(2)}, right ${r.pannedRight.max.toFixed(2)}`);
    check(tag + ' Z5 a pinch stops at the floor, not at a sliver',
          r.pinchedIn >= r.lim.minRange - 1e-3,
          `${r.pinchedIn.toFixed(3)} vs floor ${Number(r.lim.minRange).toFixed(3)}`);
    check(tag + ' Z6 the chart carries the shared y-axis refit', r.fitted && r.plugged,
          r.fitted ? 'sharedYFit' : 'no fitter');

    // The refit itself, axis by axis: nothing in the window may be cut off,
    // and where the window is materially smaller than the whole series the
    // axis has to have come down to it.
    for (const ax of Object.keys(r.zoomed)) {
      const d = r.data[ax];
      if (!d || d.winMax === null) continue;                 // nothing on this axis in the window
      if (r.stacked[ax]) continue;                           // sized by sums, checked by eye
      const z = r.zoomed[ax], f = r.full[ax];
      const pad = Math.max((d.winMax - d.winMin) * 0.25, Math.abs(d.winMax) * 0.05, 1e-9);
      check(`${tag} Z7 ${ax}: the window's own data fits inside the axis`,
            z.max >= d.winMax - 1e-6 && z.min <= d.winMin + 1e-6,
            `axis ${z.min.toFixed(0)}..${z.max.toFixed(0)} holds data ${d.winMin.toFixed(0)}..${d.winMax.toFixed(0)}`);
      const worthIt = d.allMax !== null && d.winMax < d.allMax * 0.6;
      if (worthIt) {
        check(`${tag} Z8 ${ax}: and comes down to it instead of keeping the whole-run scale`,
              z.max < f.max - 1e-6 && z.max <= d.winMax + pad * 4,
              `zoomed max ${z.max.toFixed(0)} vs whole run ${f.max.toFixed(0)} (window data ${d.winMax.toFixed(0)})`);
      }
    }
  }

  await checkAxisText(page, spec, 'on a desktop');

  /* ── a Plotly plot keeps the same promises by hand ── */
  if (spec.plotly) {
    const r = await page.evaluate(PLOTLY_PROBE);
    const eps = 1e-6;
    const tag = spec.name + ' [plotDiv]';
    check(tag + ' Z3 zooming out cannot pull past the data',
          r.zoomedOut.x[0] >= r.opened.x[0] - eps && r.zoomedOut.x[1] <= r.opened.x[1] + eps,
          `${r.zoomedOut.x[0].toFixed(1)}..${r.zoomedOut.x[1].toFixed(1)} inside ${r.opened.x[0]}..${r.opened.x[1]}`);
    check(tag + ' Z4 nor can panning off the end',
          r.pannedPast.x[1] <= r.opened.x[1] + eps && r.pannedPast.x[0] >= r.opened.x[0] - eps,
          `${r.pannedPast.x[0].toFixed(1)}..${r.pannedPast.x[1].toFixed(1)}`);
    check(tag + ' Z7 the window\u2019s own data fits inside the axis',
          r.winMax !== null && r.zoomedIn.y[1] >= r.winMax - eps,
          `axis top ${r.zoomedIn.y[1].toFixed(2)} vs window data ${Number(r.winMax).toFixed(2)}`);
    check(tag + ' Z8 and comes down to it instead of keeping the whole-run scale',
          r.winMax !== null && r.allMax !== null && r.winMax < r.allMax * 0.6 &&
          r.zoomedIn.y[1] < r.opened.y[1] - eps,
          `zoomed top ${r.zoomedIn.y[1].toFixed(2)} vs whole run ${r.opened.y[1].toFixed(2)}`);
  }

  /* ── the phone ── */
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(400);
  const mob = await page.evaluate(CLUSTER_PROBE);
  let fullWidth = true, fits = true;
  const mProblems = [];
  for (const c of mob) {
    if (c.clusterWidth < c.headWidth - 4) { fullWidth = false; mProblems.push(c.where + ': ' + c.clusterWidth + '/' + c.headWidth); }
    for (const b of c.buttons) if (b.right > c.cardRight + 1) { fits = false; mProblems.push(c.where + '/' + b.label + ' overflows'); }
  }
  check(spec.name + ' M1 on a phone the cluster takes the full width', fullWidth, mProblems.filter(p => !/overflows/.test(p)).join('; '));
  check(spec.name + ' M2 and every button stays inside the card', fits, mProblems.filter(p => /overflows/.test(p)).join('; '));
  await checkAxisText(page, spec, 'on a phone');
  await page.setViewportSize({ width: 360, height: 740 });
  await page.waitForTimeout(400);
  await checkAxisText(page, spec, 'on a small phone');

  check(spec.name + ' E no page errors', errors.length === 0, errors.slice(0, 2).join(' | '));
  await ctx.close();
}

/* One size for the whole site: every export button on every page has to have
   come back with the same font, padding and corner. */
console.log('\n── across the site ──');
if (styles.size) check('S1 every export button is drawn identically everywhere', styles.size === 1,
      [...styles.entries()].map(([k, n]) => `${k} ×${n}`).join('  |  '));

await browser.close();
server.close();
console.log(`\nchart check: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
