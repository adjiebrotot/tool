/* Writes the diagrams on the learn pages (swimlane-diagram/, cross-functional-flowchart/,
   rummler-brache-diagram/, deployment-flowchart/) and the guide (guides/) with the tool's own
   drawing (shapes.js, draw.js, presets.js), so a page shows exactly what the tool draws.
   They are drawn in headless Chromium, where text is measured in DM Sans as the editor measures
   it, and each is written twice, on the light sheet and the dark one: learn.css shows the one
   that matches the page's theme. The symbols are drawn in the theme's own colours.
     node swimlane-diagram-maker/_learn/diagrams.mjs                 # rewrites every diagram block
     node swimlane-diagram-maker/_learn/diagrams.mjs --print sd-order # one diagram's light SVG
   A block runs from <!--diagram:NAME--> to <!--/diagram--> in a page's index.html. Run it after
   changing the drawing, a Quick Start or the examples below. */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createRequire } from 'module';
import pw from '/opt/node22/lib/node_modules/playwright/index.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const TOOL = path.resolve(HERE, '..');
const ROOT = path.resolve(TOOL, '..');
const PAGES = ['swimlane-diagram', 'cross-functional-flowchart', 'rummler-brache-diagram', 'deployment-flowchart', 'guides'];
const require = createRequire(import.meta.url);
require(path.join(TOOL, 'shapes.js'));
const S = globalThis.SLShapes;

/* Colours of the Quick Starts (presets.js), for the examples written here. */
const C = { blue: '#3A71C8', teal: '#1F7F63', gold: '#B45309', purple: '#7B5EA7', rose: '#C46A7E', slate: '#64748B', green: '#5E8C31', cyan: '#0E7490' };
const F = { blue: '#DCE8FB', teal: '#D5F0E6', gold: '#FDEBD0', purple: '#E8E0F5', rose: '#F8DDE4', green: '#E3F1D4', yellow: '#FFF1A8', grey: '#E9EDF3' };

/* A small leave request, drawn both ways round. */
function leave(V) {
  return {
    title: 'Leave request', orient: V ? 'v' : 'h', laneSize: V ? 150 : 104, pitch: V ? 96 : 150, start: V ? 12 : 16,
    lanes: [['Employee', C.blue], ['Manager', C.teal], ['HR', C.rose]],
    shapes: [
      ['a', 'terminator', 0, 0, 'Needs time off', { fill: F.blue, w: V ? 124 : 120 }],
      ['b', 'process', 0, 1, 'Submit request', { w: V ? 124 : 120 }],
      ['c', 'decision', 1, 2, 'Approve?', { fill: F.gold, w: 128, h: 64 }],
      ['d', 'process', 0, 3, 'Pick other dates', { w: V ? 124 : 120 }],
      ['e', 'process', 2, 3, 'Record the leave', { w: V ? 124 : 120 }],
      ['f', 'terminator', 0, 4, 'Leave booked', { fill: F.teal, w: V ? 124 : 120 }]
    ],
    links: [['a', 'b'], ['b', 'c'], ['c', 'e', { label: 'Yes' }], ['c', 'd', { label: 'No' }],
      ['d', 'b', V ? { dash: 'dashed', fs: 'l', ts: 'l' } : { dash: 'dashed', fs: 't', ts: 't' }], ['e', 'f']]
  };
}

/* Rummler-Brache: the company as a system of departments, between its market and its suppliers. */
const RELATIONSHIP = {
  title: 'Relationship map: a small manufacturer', laneSize: 120, pitch: 230, start: 10, hdr: 150,
  lanes: [['Market and customers', C.blue], ['The organization', C.teal, 300], ['Suppliers', C.slate]],
  shapes: [
    ['cu', 'process', 0, 2, 'Customers', { fill: F.blue, w: 300 }],
    ['sa', 'process', 1, 0, 'Sales and marketing', { off: -80 }],
    ['en', 'process', 1, 1, 'Engineering', { off: -80 }],
    ['pr', 'process', 1, 2, 'Production', { off: 60 }],
    ['di', 'process', 1, 3, 'Distribution', { off: -80 }],
    ['fi', 'process', 1, 4, 'Finance', { off: 60 }],
    ['su', 'process', 2, 2, 'Suppliers', { fill: F.grey, w: 300 }]
  ],
  links: [
    ['cu', 'sa', { label: 'Orders', fs: 'l', ts: 't' }],
    ['sa', 'en', { label: 'Needs' }],
    ['en', 'pr', { label: 'Specifications', fs: 'b', ts: 't' }],
    ['sa', 'pr', { label: 'Forecasts', fs: 'b', ts: 'l', dash: 'dashed' }],
    ['su', 'pr', { label: 'Materials', fs: 't', ts: 'b' }],
    ['pr', 'di', { label: 'Products', fs: 'r', ts: 'b' }],
    ['di', 'cu', { label: 'Deliveries', fs: 't', ts: 'b' }],
    ['fi', 'cu', { label: 'Invoices', fs: 't', ts: 'r', dash: 'dashed' }],
    ['fi', 'su', { label: 'Payments', fs: 'b', ts: 'r', dash: 'dashed' }]
  ]
};

/* A quote, as it is done today and as it should be. */
const QUOTE_LANES = [['Customer', C.blue], ['Sales', C.teal], ['Engineering', C.gold], ['Finance', C.purple]];
const QUOTE_IS = {
  title: 'Quote a price: the is map', laneSize: 110, pitch: 150, start: 10,
  lanes: QUOTE_LANES,
  shapes: [
    ['a', 'terminator', 0, 0, 'Ask for a quote', { fill: F.blue, w: 120 }],
    ['b', 'process', 1, 1, 'Log the request', { w: 120 }],
    ['c', 'process', 2, 2, 'Estimate the cost', { w: 120 }],
    ['d', 'decision', 1, 3, 'Estimate complete?', { fill: F.gold, w: 130, h: 70 }],
    ['e', 'process', 3, 4, 'Set the price', { w: 120 }],
    ['f', 'process', 1, 5, 'Write the quote', { w: 120 }],
    ['g', 'process', 3, 6, 'Approve the discount', { w: 120 }],
    ['h', 'document', 1, 7, 'Send the quote', { fill: F.teal, w: 120 }],
    ['i', 'terminator', 0, 8, 'Quote received', { fill: F.teal, w: 120 }]
  ],
  links: [['a', 'b'], ['b', 'c'], ['c', 'd'], ['d', 'c', { label: 'No', dash: 'dashed', fs: 'b', ts: 'b' }], ['d', 'e', { label: 'Yes' }],
    ['e', 'f'], ['f', 'g'], ['g', 'h'], ['h', 'i']]
};
const QUOTE_SHOULD = {
  title: 'Quote a price: the should map', laneSize: 110, pitch: 150, start: 10,
  lanes: QUOTE_LANES,
  shapes: [
    ['a', 'terminator', 0, 0, 'Ask for a quote', { fill: F.blue, w: 120 }],
    ['b', 'process', 1, 1, 'Price it from the price book', { w: 124 }],
    ['c', 'decision', 1, 2, 'Standard terms?', { fill: F.gold, w: 130, h: 70 }],
    ['e', 'process', 2, 3, 'Review the special terms together', { w: 124, h: 150, off: 55, fill: F.yellow }],
    ['d', 'document', 1, 4, 'Send the quote', { fill: F.teal, w: 120 }],
    ['f', 'terminator', 0, 5, 'Quote received', { fill: F.teal, w: 120 }]
  ],
  links: [['a', 'b'], ['b', 'c'], ['c', 'd', { label: 'Yes' }], ['c', 'e', { label: 'No', fs: 'b', ts: 'l' }], ['e', 'd', { fs: 'r', ts: 'b' }], ['d', 'f']]
};

/* A deployment flowchart: a complaint, a column per person, time running down. */
const COMPLAINT_LANES = [['Customer', C.blue], ['Service agent', C.teal], ['Team leader', C.gold], ['Quality team', C.purple]];
const COMPLAINT = {
  title: 'Handle a customer complaint', orient: 'v', laneSize: 160, pitch: 92, start: 12,
  lanes: COMPLAINT_LANES,
  shapes: [
    ['a', 'terminator', 0, 0, 'Make a complaint', { fill: F.blue, w: 132 }],
    ['b', 'process', 1, 1, 'Log the complaint', { w: 132 }],
    ['c', 'decision', 1, 2, 'Can I fix it now?', { fill: F.gold, w: 136, h: 70 }],
    ['d', 'process', 1, 3, 'Fix it and explain', { w: 132 }],
    ['e', 'process', 2, 3, 'Look into the cause', { w: 132 }],
    ['f', 'process', 2, 4, 'Meet: agree the fix and stop it happening again', { w: 290, h: 58, off: 80, fill: F.yellow }],
    ['g', 'process', 3, 5, 'Update the procedure', { w: 132 }],
    ['h', 'process', 1, 6, 'Reply to the customer', { w: 132 }],
    ['j', 'document', 3, 6, 'Train the team', { fill: F.purple, w: 132 }],
    ['i', 'terminator', 0, 7, 'Complaint closed', { fill: F.teal, w: 132 }]
  ],
  links: [['a', 'b'], ['b', 'c'], ['c', 'd', { label: 'Yes' }], ['c', 'e', { label: 'No', fs: 'r', ts: 't' }], ['e', 'f'],
    ['f', 'g'], ['f', 'h', { fs: 'b', ts: 'r' }], ['d', 'h'], ['g', 'j'], ['h', 'i']]
};
/* The same steps as a plain top-down flowchart: one column, nobody named. */
const COMPLAINT_PLAIN = {
  title: 'The same complaint as a plain flowchart', orient: 'v', laneSize: 330, pitch: 92, start: 12,
  lanes: [['Steps', C.slate]],
  shapes: [
    ['a', 'terminator', 0, 0, 'Make a complaint', { fill: F.blue, w: 132 }],
    ['b', 'process', 0, 1, 'Log the complaint', { w: 132 }],
    ['c', 'decision', 0, 2, 'Can it be fixed now?', { fill: F.gold, w: 136, h: 70 }],
    ['d', 'process', 0, 3, 'Fix it and explain', { w: 132, off: -80 }],
    ['e', 'process', 0, 3, 'Look into the cause', { w: 132, off: 80 }],
    ['f', 'process', 0, 4, 'Agree the fix', { w: 132, off: 80 }],
    ['g', 'process', 0, 5, 'Update the procedure', { w: 132, off: 80 }],
    ['h', 'process', 0, 6, 'Reply to the customer', { w: 132, off: -80 }],
    ['j', 'document', 0, 6, 'Train the team', { fill: F.purple, w: 132, off: 80 }],
    ['i', 'terminator', 0, 7, 'Complaint closed', { fill: F.teal, w: 132, off: -80 }]
  ],
  links: [['a', 'b'], ['b', 'c'], ['c', 'd', { label: 'Yes', fs: 'l', ts: 't' }], ['c', 'e', { label: 'No', fs: 'r', ts: 't' }], ['e', 'f'],
    ['f', 'g'], ['f', 'h', { fs: 'l', ts: 'r' }], ['d', 'h'], ['g', 'j'], ['h', 'i']]
};

/* Every diagram on the pages: its name, what it draws and its words for a screen reader.
   handoffs: connectors that cross a lane drawn in gold and thick, the rest pale. */
const DIAGRAMS = [
  { name: 'sd-order', preset: 'order-to-cash', label: 'Swimlane diagram of order to cash: lanes for the customer, sales, the warehouse and finance, in three phases, Order, Deliver, and Bill and get paid' },
  { name: 'sd-leave-h', spec: leave(false), label: 'A leave request in horizontal swimlanes: Employee, Manager and HR as rows, the steps running left to right' },
  { name: 'sd-leave-v', spec: leave(true), label: 'The same leave request in vertical swimlanes: Employee, Manager and HR as columns, the steps running down' },
  { name: 'sd-onboarding', preset: 'onboarding', label: 'Swimlane diagram of employee onboarding: lanes for the new hire, the hiring manager, HR and IT, from offer accepted to onboarding complete' },
  { name: 'sd-incident', preset: 'it-incident', label: 'BPMN swimlane diagram of IT incident management: lanes for the user, the service desk and the support team, with events, tasks and exclusive gateways' },
  { name: 'cf-purchase', preset: 'purchase-approval', label: 'Vertical cross-functional flowchart of purchase approval: columns for the requester, line manager, procurement, accounts payable and the supplier' },
  { name: 'cf-handoffs', preset: 'order-to-cash', handoffs: true, label: 'Order to cash with its handoffs lit: the seven connectors that cross from one lane to another in gold, the three inside a lane pale' },
  { name: 'rb-relationship', spec: RELATIONSHIP, label: 'Rummler-Brache relationship map: the departments of a small manufacturer and what each passes to the others, to its customers and to its suppliers' },
  { name: 'rb-is', spec: QUOTE_IS, handoffs: true, label: 'Is map of quoting a price: nine steps and nine handoffs between the customer, sales, engineering and finance, with a rework loop' },
  { name: 'rb-should', spec: QUOTE_SHOULD, handoffs: true, label: 'Should map of quoting a price: six steps and four handoffs, engineering and finance reviewing special terms together' },
  { name: 'df-complaint', spec: COMPLAINT, label: 'Deployment flowchart of a customer complaint: a column each for the customer, the service agent, the team leader and the quality team, time running down' },
  { name: 'df-plain', spec: COMPLAINT_PLAIN, label: 'The same complaint as a plain top-down flowchart in one column, which no longer says who does each step' }
];

/* The flowchart symbols, drawn in the theme's colours, beside what each one means. */
const SYMBOLS = ['terminator', 'process', 'decision', 'data', 'document', 'multi-document', 'predefined', 'manual-input', 'database', 'delay', 'connector', 'off-page',
  'start-event', 'task', 'gateway-x', 'end-event'];
function symbolSvg(id) {
  const def = S.get(id), BW = 92, BH = 56, pad = 4;
  const k = Math.min((BW - 2 * pad) / def.w, (BH - 2 * pad) / def.h);
  const w = def.w * k, h = def.h * k, x = (BW - w) / 2, y = (BH - h) / 2;
  const sw = def.sw && def.sw > 2 ? 2.6 : 1.6;
  const out = [];
  (def.body ? def.body(x, y, w, h) : []).forEach(d => out.push('<path d="' + d + '" style="fill:' + (def.noFill ? 'none' : 'var(--panel)') + ';stroke:var(--chart-text)" stroke-width="' + sw + '"/>'));
  (def.marks ? def.marks(x, y, w, h) : []).forEach(mk => out.push(mk.fill
    ? '<path d="' + mk.d + '" style="fill:var(--chart-text)"/>'
    : '<path d="' + mk.d + '" style="fill:none;stroke:var(--chart-text)" stroke-width="1.4"/>'));
  return '<svg viewBox="0 0 ' + BW + ' ' + BH + '" aria-hidden="true">' + out.join('') + '</svg>';
}

function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;'); }

async function render(list) {
  const browser = await pw.chromium.launch();
  const page = await browser.newPage();
  page.on('console', msg => { if (/^handoffs/.test(msg.text())) console.log(msg.text()); });
  // The site's own files, read from disk; nothing else is fetched.
  await page.route('**/*', route => {
    const u = new URL(route.request().url());
    if (u.hostname !== 'sl.test') return route.abort();
    const f = path.join(ROOT, decodeURIComponent(u.pathname));
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return route.fulfill({ status: 404, body: '' });
    const ext = path.extname(f), type = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2' }[ext] || 'application/octet-stream';
    route.fulfill({ status: 200, body: fs.readFileSync(f), contentType: type });
  });
  await page.goto('http://sl.test/swimlane-diagram-maker/_learn/blank.html');
  const out = await page.evaluate(async list => {
    await Promise.all(['400', '500', '700'].map(w => document.fonts.load(w + ' 14px "DM Sans"')));
    await document.fonts.ready;
    SLDraw.clearMeasure();
    const D = SLDraw, P = SLPresets;
    return list.map(d => {
      const m = d.preset ? P.PRESETS[d.preset]() : P.build(d.spec);
      // A page shows the diagram smaller than the editor does: its words a size up.
      m.grid = false; m.laneFs = 15;
      m.shapes.forEach(s => { if (!s.fs) s.fs = 14; });
      if (d.handoffs) {
        // A connector is a handoff when its two shapes sit in different lanes.
        const L = D.layout(m), V = m.orient === 'v', laneOf = {};
        m.shapes.forEach(s => {
          const c = V ? s.x + s.w / 2 : s.y + s.h / 2, ln = L.lanes.find(l => c >= l.a0 && c < l.a1);
          laneOf[s.id] = ln ? ln.i : -1;
        });
        let n = 0;
        m.links.forEach(k => {
          if (laneOf[k.from] !== laneOf[k.to]) { k.color = '#D97706'; k.sw = 3; n++; }
          else { k.color = '#9AA6B8'; }
        });
        console.log('handoffs ' + n + ' of ' + m.links.length + ' connectors, ' + m.shapes.length + ' shapes');
      }
      const res = {};
      ['light', 'dark'].forEach(sheet => {
        m.sheet = sheet;
        const sc = D.scene(m, {});
        res[sheet] = { svg: D.toSvg(sc, {}), W: sc.W, H: sc.H };
      });
      return res;
    });
  }, list);
  await browser.close();
  return out;
}

function pageSvg(r, d, sheet) {
  // Never wider than the editor draws it, and its words never much smaller than 8px: a wide
  // diagram scrolls sideways instead.
  const W = Math.round(r.W), minW = Math.round(Math.min(r.W, 1000, Math.max(300, r.W * 0.6)));
  const out = r.svg.replace(/^<svg xmlns="http:\/\/www.w3.org\/2000\/svg" viewBox="([^"]+)" width="[^"]*" height="[^"]*">/,
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="$1" class="lx-svg lx-sheet-' + sheet + '" style="min-width:' + minW + 'px;max-width:' + W + 'px" role="img" aria-label="' + esc(d.label) + '">');
  if (out === r.svg) throw new Error('Unexpected SVG head in ' + d.name);
  return out;
}

const args = process.argv.slice(2);
const blank = path.join(HERE, 'blank.html');
fs.writeFileSync(blank, '<!DOCTYPE html><html><head><meta charset="UTF-8"><link rel="stylesheet" href="../../fonts.css"></head><body>' +
  '<p style="font-family:\'DM Sans\'">Aa <b>Bb</b> <span style="font-weight:500">Cc</span></p>' +
  '<script src="../shapes.js"></script><script src="../draw.js"></script><script src="../presets.js"></script></body></html>');
try {
  const want = args[0] === '--print' ? DIAGRAMS.filter(d => d.name === args[1]) : DIAGRAMS;
  if (!want.length) { console.error('No diagram named ' + args[1]); process.exit(1); }
  const res = await render(want.map(d => ({ preset: d.preset, spec: d.spec, handoffs: d.handoffs })));
  if (args[0] === '--print') { console.log(pageSvg(res[0].light, want[0], 'light')); process.exit(0); }
  if (args[0] === '--preview') {
    // Every diagram on one page, light then dark, to look at before writing them in.
    fs.writeFileSync(args[1], '<!DOCTYPE html><html><head><meta charset="UTF-8"><link rel="stylesheet" href="http://localhost:8412/fonts.css"><style>body{margin:0;background:#888}h2{font:600 14px sans-serif;margin:16px}.f{margin:8px 16px;background:#fff}</style></head><body>' +
      want.map((d, i) => '<h2>' + d.name + ' (' + Math.round(res[i].light.W) + ' x ' + Math.round(res[i].light.H) + ')</h2><div class="f">' + res[i].light.svg + '</div><div class="f">' + res[i].dark.svg + '</div>').join('') + '</body></html>');
    process.exit(0);
  }
  const html = {};
  want.forEach((d, i) => { html[d.name] = pageSvg(res[i].light, d, 'light') + pageSvg(res[i].dark, d, 'dark'); });
  SYMBOLS.forEach(id => { html['sym-' + id] = symbolSvg(id); });
  const used = new Set();
  PAGES.forEach(p => {
    const f = path.join(TOOL, p, 'index.html');
    if (!fs.existsSync(f)) return;
    const src = fs.readFileSync(f, 'utf8');
    const next = src.replace(/<!--diagram:([\w-]+)-->[\s\S]*?<!--\/diagram-->/g, (m, name) => {
      if (html[name] == null) { console.error(p + ': no diagram named ' + name); return m; }
      used.add(name);
      return '<!--diagram:' + name + '-->' + html[name] + '<!--/diagram-->';
    });
    if (next !== src) { fs.writeFileSync(f, next); console.log('wrote ' + p + '/index.html'); }
  });
  DIAGRAMS.forEach(d => { if (!used.has(d.name)) console.log('not on any page: ' + d.name); });
} finally {
  fs.rmSync(blank, { force: true });
}
