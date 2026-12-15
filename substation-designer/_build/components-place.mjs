/* Where each component stands: for every component page, a simplified drawing of it in its
   usual place, the piece in the accent colour and its neighbours named. It is not cut from a
   template: each scene is laid out here by hand so it reads at a glance, a bay in section
   (busbar on the left, the line or the plant on the right, as a textbook draws it) or, for what
   serves the whole yard, a small site plan. Every piece in it is the builder's own outline at
   132 kV, so the shapes are the ones the Designer draws; only the layout is simplified.

     node substation-designer/_build/components-place.mjs [slug ...]

   Writes components/<slug>/img/<slug>-in-place.svg (the drawing, on white) and
   _build/components-place.json (per slug: the scene it stands in, the names called out, its
   view, section or plan, and the SLD symbol as SVG markup or null). Needs a static server over
   the repo root (PORT, default 8765). Re-run after changing a part or the SLD symbols, then
   components-pages.mjs. */

import pw from '/opt/node22/lib/node_modules/playwright/index.js';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { COMPONENTS } from './components-list.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const TOOL = path.join(HERE, '..');
const PORT = process.env.PORT || 8765;
const only = process.argv.slice(2);
const list = only.length ? COMPONENTS.filter(c => only.includes(c.slug)) : COMPONENTS;
const JSON_OUT = path.join(HERE, 'components-place.json');
const data = fs.existsSync(JSON_OUT) ? JSON.parse(fs.readFileSync(JSON_OUT, 'utf8')) : {};

// The SLD key symbol each type is drawn with (sld.js KEY), where it has one
const SLD = { cb: 'cb', cbdt: 'cb', ds: 'dso', es: 'es', ct: 'ct', vt: 'vt', cvt: 'cvt', sa: 'sa', lt: 'lt', cse: 'cse', gantry: 'line',
  tx: 'tx', reactor: 'reactor', capbank: 'capbank', ner: 'ner', aux: 'aux' };
// What a callout calls each piece
const NAME = { cb: 'Circuit breaker', cbdt: 'Dead tank breaker', ds: 'Disconnector', es: 'Earthing switch', ct: 'Current transformer',
  vt: 'Voltage transformer', cvt: 'CVT', sa: 'Surge arrester', lt: 'Line trap', pi: 'Post insulator', cse: 'Cable sealing end',
  gantry: 'Gantry', tx: 'Power transformer', reactor: 'Shunt reactor', capbank: 'Capacitor bank', ner: 'Neutral earthing resistor',
  aux: 'Auxiliary transformer', bld: 'Control building', kiosk: 'Marshalling kiosk', fw: 'Fire wall', mast: 'Lightning mast', dg: 'Diesel generator' };

/* ---- The scenes ----------------------------------------------------------------------------
   A section is a row of pieces along the bay, x in metres from the busbar post; chain says which
   pieces the conductor runs through, in order (bus is the busbar on its post). A piece's label
   is its NAME unless it carries n. */
const LINE_BAY = [
  { t: 'pi', x: 0, bus: true }, { t: 'ds', x: 5.5, n: 'Busbar disconnector' }, { t: 'cb', x: 11.5 }, { t: 'kiosk', x: 14.3, off: true },
  { t: 'ct', x: 17 }, { t: 'ds', x: 22.5, n: 'Line disconnector' }, { t: 'es', x: 27 }, { t: 'cvt', x: 30.5 }, { t: 'sa', x: 33.5 },
  { t: 'lt', x: 36.5 }, { t: 'gantry', x: 40.5 },
];
const swap = (bay, from, to) => bay.map(p => (p.t === from ? Object.assign({}, p, { t: to }) : p));
const TX_BAY = [
  { t: 'pi', x: 0, bus: true }, { t: 'ds', x: 5.5 }, { t: 'cb', x: 11.5 }, { t: 'kiosk', x: 14.3, off: true }, { t: 'ct', x: 17 },
  { t: 'sa', x: 22 }, { t: 'tx', x: 30 }, { t: 'ner', x: 37.6, tail: true },
];
const SCENES = {
  line: { where: 'a 132 kV overhead line bay', view: 'section', out: 'To the overhead line', pieces: LINE_BAY },
  lineVt: { where: 'a 132 kV overhead line bay', view: 'section', out: 'To the overhead line', pieces: swap(LINE_BAY, 'cvt', 'vt') },
  lineDt: { where: 'a 132 kV overhead line bay', view: 'section', out: 'To the overhead line',
    pieces: LINE_BAY.filter(p => p.t !== 'ct').map(p => (p.t === 'cb' ? Object.assign({}, p, { t: 'cbdt', x: 12 }) : p.t === 'kiosk' ? Object.assign({}, p, { x: 16.5 }) : p)) },
  cable: { where: 'a 132 kV cable feeder bay', view: 'section', out: 'Cable to the feeder', down: true,
    pieces: LINE_BAY.filter(p => !['lt', 'gantry', 'cvt'].includes(p.t)).concat([{ t: 'cse', x: 34.5 }]).map(p => (p.t === 'sa' ? Object.assign({}, p, { x: 30.5 }) : p)) },
  tx: { where: 'a 132/33 kV transformer bay', view: 'section', pieces: TX_BAY },
  reactor: { where: 'a 132 kV shunt reactor bay', view: 'section', pieces: TX_BAY.filter(p => p.t !== 'ner').map(p => (p.t === 'tx' ? Object.assign({}, p, { t: 'reactor' }) : p)) },
  capbank: { where: 'a 132 kV capacitor bank bay', view: 'section', pieces: TX_BAY.filter(p => !['ner', 'tx', 'sa'].includes(p.t)).concat([{ t: 'capbank', x: 26 }]) },
  plan: { where: 'a small 132/33 kV substation', view: 'plan' },
};
const SCENE_OF = { cb: 'line', ds: 'line', es: 'line', ct: 'line', cvt: 'line', sa: 'line', lt: 'line', gantry: 'line', pi: 'line', kiosk: 'line',
  vt: 'lineVt', cbdt: 'lineDt', cse: 'cable', tx: 'tx', ner: 'tx', reactor: 'reactor', capbank: 'capbank',
  bld: 'plan', fw: 'plan', mast: 'plan', dg: 'plan', aux: 'plan' };

/* The site plan, x east and y north in metres: the 132 kV yard to the north, its busbar running
   east to west, three line bays going north to their gantries and two transformer bays coming
   south to TR1 and TR2, a fire wall between them; the control building in the south-west with
   its diesel generator and auxiliary transformer, a mast at each corner of the yard. A piece's
   rot turns its own x (along its bay) to the bearing given, in degrees from east. */
const BAY_W = 12;
const lineBay = x => [{ t: 'ds', x, y: 47, rot: 90 }, { t: 'cb', x, y: 52.5, rot: 90 }, { t: 'ct', x, y: 57, rot: 90 },
  { t: 'ds', x, y: 62, rot: 90 }, { t: 'cvt', x, y: 66.5, rot: 90 }, { t: 'gantry', x, y: 70.5, rot: 90, clip: 5 }, { t: 'kiosk', x: x + 5.2, y: 54, rot: 90 }];
const txBay = x => [{ t: 'ds', x, y: 37, rot: -90 }, { t: 'cb', x, y: 31.5, rot: -90 }, { t: 'ct', x, y: 27, rot: -90 }, { t: 'kiosk', x: x + 5.2, y: 30, rot: 90 },
  { t: 'tx', x, y: 16, rot: -90 }];
const PLAN = {
  fence: [2, 2, 98, 80],
  bus: { x0: 10, x1: 92, y: 42 },
  pieces: [
    ...lineBay(18), ...lineBay(18 + BAY_W), ...lineBay(18 + 2 * BAY_W),
    ...txBay(66), ...txBay(66 + 18),
    { t: 'fw', x: 75, y: 15, rot: 90 },
    { t: 'bld', x: 21, y: 13, rot: 0 }, { t: 'dg', x: 41.5, y: 9, rot: 0 }, { t: 'aux', x: 41.5, y: 16.5, rot: 0 },
    { t: 'mast', x: 7, y: 75 }, { t: 'mast', x: 93, y: 75 }, { t: 'mast', x: 7, y: 37 }, { t: 'mast', x: 93, y: 37 },
  ],
  // Each name, at a point in metres; lead draws a leader to the nearest piece of the kind,
  // and a name of the page's own piece is said in green, in the singular
  labels: [
    { t: 'bld', n: 'Control building', at: [21, 21.5], lead: true },
    { t: 'dg', n: 'Diesel generator', at: [41.5, 4.2] },
    { t: 'aux', n: 'Auxiliary transformer', at: [48, 24], lead: true },
    { t: 'fw', n: 'Fire wall', at: [83, 5.5], lead: true },
    { t: 'tx', n: 'Power transformers', at: [64, 5.5], lead: true, n1: 'Power transformer' },
    { t: 'mast', n: 'Lightning mast', at: [26, 78], lead: true },
    { t: 'gantry', n: 'Line bays, out to their gantries', at: [70, 66] },
    { t: 'kiosk', n: 'Marshalling kiosk', at: [70, 56], lead: true },
    { bus: true, n: '132 kV busbar', at: [59, 43.8] },
  ],
};

/* ---- Outlines from the builder ------------------------------------------------------------- */
const want = new Map();
const key = (t, P) => t + JSON.stringify(P || {});
const mainP = C => Object.assign({}, (C.sizes.find(z => z.id === C.main) || {}).P || {}, C.variants[0].P);
for (const C of list) {
  const S = SCENES[SCENE_OF[C.type]];
  const ps = S.view === 'plan' ? PLAN.pieces : S.pieces;
  for (const p of ps) want.set(key(p.t, p.t === C.type ? mainP(C) : {}), { t: p.t, P: p.t === C.type ? mainP(C) : {} });
}

const browser = await pw.chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 900 } });
const errs = [];
page.on('pageerror', e => errs.push(String(e)));
await page.goto(`http://127.0.0.1:${PORT}/substation-designer/builder/`, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.SDB && window.SDB.S);
const OUT = {};
for (const [k, { t, P }] of want) {
  OUT[k] = await page.evaluate(async ({ t, P }) => {
    const { outline } = await import('../components/cad.js');
    const o = await outline(t, 132, P);
    const keep = v => v.sh.filter(s => !s.hid).map(s => ({ t: s.t, pts: s.pts, c: s.c, r: s.r, cls: s.cls, open: s.open, sub: s.sub, d: s.d }));
    return { plan: keep(o.views[0]), front: keep(o.views[1]) };
  }, { t, P });
}
const SYM = {};
for (const C of list) {
  const sk = SLD[C.type];
  SYM[C.slug] = sk ? await page.evaluate(async sk => {
    const sld = await import('./js/sld.js');
    const k = sld.sldKey([sk], 0, 0, 40, 10, true, 8, 2.4);
    return k.svg.replace(/<text[^>]*>[^<]*<\/text>/g, '').replace(/ stroke-width="[^"]*"/g, '');
  }, sk) : null;
}
if (errs.length) console.log('page errors:\n' + errs.join('\n'));
await browser.close();

/* ---- Drawing ------------------------------------------------------------------------------- */
const f = v => (+v).toFixed(1);
const bbox = shapes => {
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const s of shapes) {
    const pts = s.pts || [[s.c[0] - (s.r || 0), s.c[1] - (s.r || 0)], [s.c[0] + (s.r || 0), s.c[1] + (s.r || 0)]];
    for (const p of pts) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
  }
  return { x0, x1, y0, y1 };
};
const clsOf = (s, me) => (me ? 'm ' : '') + (s.cls === 'cond' || s.cls === 'bus' || s.cls === 'cable' ? 'c' : s.cls === 'ins' ? 'i' : s.cls === 'conc' || s.cls === 'stone' || s.cls === 'trench' ? 'f' : s.sub || s.cls === 'thin' || s.cls === 'fence' ? 't' : 'e');
function shapeSvg(s, me, P) {
  const cls = clsOf(s, me);
  if (s.t === 'circle') return `<circle class="${cls}" cx="${P([s.c[0], s.c[1]])[0]}" cy="${P([s.c[0], s.c[1]])[1]}" r="${f(Math.max(0.6, s.r * P.k))}"/>`;
  if (s.t === 'ring') return `<circle class="${cls} o" cx="${P([s.c[0], s.c[1]])[0]}" cy="${P([s.c[0], s.c[1]])[1]}" r="${f(s.r * P.k)}"/>`;
  if (!s.pts || s.pts.length < 2) return '';
  const open = s.t === 'line' || s.open;
  return `<${open ? 'polyline' : 'polygon'} class="${cls}${open ? ' o' : ''}" points="${s.pts.map(p => P(p).join(',')).join(' ')}"/>`;
}
const CSS = 'polygon,circle{fill:#fff;stroke:#5b6470;stroke-width:.8;stroke-linejoin:round}polyline,path,.o{fill:none;stroke:#5b6470;stroke-width:.8;stroke-linejoin:round}'
  + '.c{stroke:#3a6fc4}.i{stroke:#9a5a44}.f{stroke:#9097a0}.t{stroke-width:.45}.w{stroke:#3a6fc4;stroke-width:1.3}'
  + '.m{stroke:#1f7f63;stroke-width:1.4}polygon.m,circle.m:not(.o){fill:#cfe9df}.m.c,.m.i,.m.f{stroke:#1f7f63}'
  + '.gl{stroke:#1d2430;stroke-width:1.4}.ld{stroke:#7b828c;stroke-width:.8}.dt{fill:#7b828c;stroke:none}.lm{stroke:#1f7f63;fill:#1f7f63}'
  + '.fe{stroke:#9097a0;stroke-width:1;stroke-dasharray:6 4}.ar{fill:#3a6fc4;stroke:none}'
  + 'text{font:600 12.5px Arial,Helvetica,sans-serif;fill:#3b4350;text-anchor:middle}.tm{font-weight:700;font-size:13.5px;fill:#1f7f63}.tq{font-weight:400;font-style:italic;fill:#5b6470}';
const svgDoc = (W, H, g, css = '') => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${f(W)} ${f(H)}" width="${Math.round(W)}" height="${Math.round(H)}"><style>${CSS}${css}</style><rect width="100%" height="100%" fill="#fff"/>${g}</svg>`;
const escX = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');

// Where the conductor meets a piece in section: the left and right ends of its highest live part
function terminals(t, sh) {
  if (t === 'gantry') {
    // The drop leaves the beam at the inner end of the tension string
    const pts = sh.filter(s => s.cls === 'ins' && s.pts).flatMap(s => s.pts).filter(p => p[1] > 6);
    const p = pts.reduce((a, b) => (b[0] > a[0] ? b : a), pts[0]);
    return { L: p, R: p };
  }
  const live = sh.filter(s => ['eq', 'ins', 'cond', 'bus'].includes(s.cls) && !s.sub);
  const pts = live.flatMap(s => s.pts || [[s.c[0], s.c[1] + (s.r || 0)]]);
  let top = Math.max(...pts.map(p => p[1]));
  if (t === 'tx' || t === 'reactor') {
    // The HV bushings: the tallest insulators, the line side of the tank
    const ins = sh.filter(s => s.cls === 'ins' && s.pts).flatMap(s => s.pts);
    top = Math.max(...ins.map(p => p[1]));
    const hi = ins.filter(p => p[1] > top - 0.3);
    const x = Math.min(...hi.map(p => p[0]));
    return { L: [x, top], R: [Math.max(...hi.map(p => p[0])), top] };
  }
  const hi = pts.filter(p => p[1] > top - 0.45);
  const xs = hi.map(p => p[0]);
  return { L: [Math.min(...xs), top], R: [Math.max(...xs), top] };
}

function section(S, C) {
  const k = 22, own = C.type;
  const pcs = S.pieces.map(p => {
    const o = OUT[key(p.t, p.t === own ? mainP(C) : {})];
    let sh = o.front.map(s => ({ ...s, pts: s.pts && s.pts.map(q => [q[0] + p.x, q[1]]), c: s.c && [s.c[0] + p.x, s.c[1]] }));
    // Nothing below ground, and the gantry without the span it holds beyond the bay
    sh = sh.filter(s => bbox([s]).y1 > 0.02);
    // (its conductor stub and earth wire run on out of the picture; the line is drawn here)
    if (p.t === 'gantry') sh = sh.filter(s => s.cls !== 'cond' && bbox([s]).x1 < p.x + 5);
    // Cables and conduits below ground are left out
    sh = sh.filter(s => bbox([s]).y0 > -0.05 || s.cls === 'conc' || s.cls === 'stone');
    // A transformer turns its HV bushings to the bay
    if (p.t === 'tx' || p.t === 'reactor') {
      const t0 = terminals(p.t, sh), b0 = bbox(sh);
      if (t0.L[0] > (b0.x0 + b0.x1) / 2) sh = sh.map(s => ({ ...s, pts: s.pts && s.pts.map(q => [2 * p.x - q[0], q[1]]), c: s.c && [2 * p.x - s.c[0], s.c[1]] }));
    }
    return { ...p, sh, me: p.t === own, bb: bbox(sh), term: terminals(p.t, sh) };
  });
  // The busbar: a tube seen end on, on top of its post
  const busP = pcs.find(p => p.bus);
  const busC = [busP.x, busP.bb.y1 + 0.28];
  busP.term = { L: busC, R: busC };
  const all = pcs.flatMap(p => p.sh);
  const B = bbox(all);
  const x0 = Math.min(B.x0, -2.5) - 1.2, x1 = B.x1 + (S.out ? 7.5 : 1.5), top = Math.max(B.y1, busC[1]) + 0.6;
  // Each name right above its piece, lifted a row at a time until it clears the names before it
  // (a piece too small to carry its name above, off the conductor, has it under the ground line)
  const labs = pcs.filter(p => !p.off).map(p => ({ n: p.n || NAME[p.t], x: (p.bb.x0 + p.bb.x1) / 2, y: p.bb.y1, me: p.me }));
  const under = pcs.filter(p => p.off).map(p => ({ n: p.n || NAME[p.t], x: (p.bb.x0 + p.bb.x1) / 2, me: p.me }));
  labs.sort((a, b) => a.y - b.y);
  // Pieces are in the way too: a name never sits on another piece's outline
  const W = (x1 - x0) * k, placed = pcs.map(p => ({ a: (p.bb.x0 - x0) * k, b: (p.bb.x1 - x0) * k, t: (top - p.bb.y1) * k, u: (top - Math.max(0, p.bb.y0)) * k, x: (p.bb.x0 + p.bb.x1) / 2 }));
  for (const L of labs) {
    const w = L.n.length * (L.me ? 7.6 : 6.8) + 10;
    L.px = Math.min(W - w / 2 - 4, Math.max(w / 2 + 4, (L.x - x0) * k));
    L.ay = (top - L.y) * k;
    let ly = L.ay - 12;
    const hit = y => placed.some(q => q.x !== L.x && L.px + w / 2 > q.a && L.px - w / 2 < q.b && y + 4 > q.t && y - 13 < q.u);
    while (hit(ly)) ly -= 17;
    L.ly = ly;
    placed.push({ a: L.px - w / 2, b: L.px + w / 2, t: ly - 13, u: ly + 4 });
    // and its leader, so no later name is written across it
    if (L.ay - ly > 15) placed.push({ a: (L.x - x0) * k - 3, b: (L.x - x0) * k + 3, t: ly + 4, u: L.ay });
  }
  const band = Math.max(8, 22 - Math.min(...labs.map(L => L.ly))), H = band + (top + 0.4) * k + (under.length ? 26 : 12);
  const P = p => [f((p[0] - x0) * k), f(band + (top - p[1]) * k)];
  P.k = k;
  let g = '';
  // Neighbours first, the piece last, so its green is never under a grey line
  for (const p of pcs.filter(p => !p.me)) for (const s of p.sh.slice().sort((a, b) => b.d - a.d)) g += shapeSvg(s, false, P);
  // The conductor through the bay: a slack span from each piece to the next
  const chain = pcs.filter(p => !p.off && !p.tail);
  const span = (a, b) => {
    const [ax, ay] = P(a), [bx, by] = P(b), sag = Math.min(18, Math.abs(b[0] - a[0]) * k * 0.05 + 3);
    return `<path class="w" d="M${ax},${ay} Q${f((+ax + +bx) / 2)},${f(Math.max(+ay, +by) + sag * 2)} ${bx},${by}"/>`;
  };
  for (let i = 1; i < chain.length; i++) g += span(chain[i - 1].term.R, chain[i].term.L);
  for (const p of pcs.filter(p => p.me)) for (const s of p.sh.slice().sort((a, b) => b.d - a.d)) g += shapeSvg(s, true, P);
  g += `<circle class="c" cx="${P(busC)[0]}" cy="${P(busC)[1]}" r="${f(0.28 * k)}" style="fill:#dbe6f6"/>`;
  // Where the bay goes on: the line leaves the gantry, the cable goes into the ground
  if (S.out) {
    const end = chain[chain.length - 1];
    if (S.down) {
      const [gx, gy] = P([end.bb.x1 + 0.6, 0.5]);
      g += `<text class="tq" x="${gx}" y="${gy}" style="text-anchor:start">${escX(S.out)}</text>`;
    } else {
      const a = end.term.L, b = [x1 - 0.8, a[1] + 0.6];
      const [ax, ay] = P(a), [bx, by] = P(b);
      g += `<path class="w" d="M${ax},${ay} L${bx},${by}"/><polygon class="ar" points="${bx},${f(+by - 5)} ${f(+bx + 9)},${by} ${bx},${f(+by + 5)}"/>`;
      g += `<text class="tq" x="${f(+bx - 70)}" y="${f(+by - 10)}">${escX(S.out)}</text>`;
    }
  }
  g += `<rect x="0" y="${P([0, 0])[1]}" width="${f(W)}" height="${f(H)}" fill="#fff"/><line class="gl" x1="0" y1="${P([0, 0])[1]}" x2="${f(W)}" y2="${P([0, 0])[1]}"/>`;
  for (const L of labs) {
    const ly = band + L.ly, [ax, ayR] = P([L.x, L.y]), ay = +ayR - 3;
    if (ay - ly > 12) g += `<line class="ld${L.me ? ' lm' : ''}" x1="${f(L.px)}" y1="${ly + 5}" x2="${ax}" y2="${f(ay)}"/><circle class="dt${L.me ? ' lm' : ''}" cx="${ax}" cy="${f(ay)}" r="2.2"/>`;
    g += `<text class="${L.me ? 'tm' : 'tn'}" x="${f(L.px)}" y="${f(ly)}" style="paint-order:stroke;stroke:#fff;stroke-width:4">${escX(L.n)}</text>`;
  }
  // The busbar's name beside the tube, clear of the post's name above
  g += `<text class="tn" x="${f(+P(busC)[0] - 10)}" y="${f(+P(busC)[1] + 4)}" style="text-anchor:end">Busbar</text>`;
  for (const L of under) g += `<text class="${L.me ? 'tm' : 'tn'}" x="${P([L.x, 0])[0]}" y="${f(+P([L.x, 0])[1] + 18)}">${escX(L.n)}</text>`;
  return { svg: svgDoc(W, H, g), named: [...new Set(labs.concat(under, [{ n: 'Busbar' }]).filter(l => !l.me).map(l => l.n))] };
}

function plan(C) {
  const k = 8.5, own = C.type, [fx0, fy0, fx1, fy1] = PLAN.fence;
  const x0 = fx0 - 3, x1 = fx1 + 3, y0 = fy0 - 3, y1 = fy1 + 3;
  const W = (x1 - x0) * k, H = (y1 - y0) * k;
  const P = p => [f((p[0] - x0) * k), f((y1 - p[1]) * k)];
  P.k = k;
  const pcs = PLAN.pieces.map(p => {
    const o = OUT[key(p.t, p.t === own ? mainP(C) : {})];
    const a = (p.rot || 0) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
    const tr = q => [p.x + q[0] * c - q[1] * s, p.y + q[0] * s + q[1] * c];
    let sh = o.plan;
    if (p.clip) sh = sh.filter(z => z.cls !== 'cond' && bbox([z]).x1 < p.clip);
    sh = sh.map(z => ({ ...z, pts: z.pts && z.pts.map(tr), c: z.c && tr(z.c) }));
    return { ...p, sh, me: p.t === own, bb: bbox(sh) };
  });
  let g = `<rect class="fe" x="${P([fx0, fy1])[0]}" y="${P([fx0, fy1])[1]}" width="${f((fx1 - fx0) * k)}" height="${f((fy1 - fy0) * k)}" style="fill:none"/>`;
  for (const p of pcs.filter(p => !p.me)) for (const s of p.sh) g += shapeSvg(s, false, P);
  // The busbar, and each bay's conductor to it
  const B = PLAN.bus;
  g += `<polyline class="w" points="${P([B.x0, B.y]).join(',')} ${P([B.x1, B.y]).join(',')}"/>`;
  for (const p of pcs.filter(p => p.t === 'ds' && Math.abs(p.y - B.y) < 7)) g += `<polyline class="w" points="${P([p.x, B.y]).join(',')} ${P([p.x, p.y + (p.y > B.y ? -1.3 : 1.3)]).join(',')}"/>`;
  for (const p of pcs.filter(p => p.me)) {
    for (const s of p.sh) g += shapeSvg(s, true, P);
    // A piece a few metres across is ringed, so the eye finds it in the yard
    const r = Math.hypot(p.bb.x1 - p.bb.x0, p.bb.y1 - p.bb.y0) / 2;
    if (r < 2) g += `<circle class="ring" cx="${P([(p.bb.x0 + p.bb.x1) / 2, (p.bb.y0 + p.bb.y1) / 2]).join('" cy="')}" r="${f((r + 1.6) * k)}"/>`;
  }
  // Names: the page's own piece in green
  const named = [];
  for (const L of PLAN.labels) {
    const me = !L.bus && L.t === own, n = me ? NAME[own] : L.n;
    if (!me) named.push(L.n1 || (L.bus ? 'Busbar' : L.t === 'gantry' ? 'Gantry' : L.n));
    const [tx, ty] = P(L.at);
    if (L.lead) {
      const d = q => Math.hypot((q.bb.x0 + q.bb.x1) / 2 - L.at[0], (q.bb.y0 + q.bb.y1) / 2 - L.at[1]);
      const q = pcs.filter(p => p.t === L.t).sort((a, b) => d(a) - d(b))[0];
      const qx = (q.bb.x0 + q.bb.x1) / 2, qy = (q.bb.y0 + q.bb.y1) / 2;
      // The leader stops at the edge of the piece's box, not in its middle
      const dx = L.at[0] - qx, dy = L.at[1] - qy, hw = (q.bb.x1 - q.bb.x0) / 2 + 0.3, hh = (q.bb.y1 - q.bb.y0) / 2 + 0.3;
      const tt = Math.min(dx ? hw / Math.abs(dx) : Infinity, dy ? hh / Math.abs(dy) : Infinity, 1);
      const [ex, ey] = P([qx + dx * tt, qy + dy * tt]);
      g += `<line class="ld${me ? ' lm' : ''}" x1="${tx}" y1="${f(+ty + (dy > 0 ? 4 : -13))}" x2="${ex}" y2="${ey}"/><circle class="dt${me ? ' lm' : ''}" cx="${ex}" cy="${ey}" r="2.2"/>`;
    }
    g += `<text class="${me ? 'tm' : 'tn'}" x="${tx}" y="${ty}" style="paint-order:stroke;stroke:#fff;stroke-width:4">${escX(n)}</text>`;
  }
  // The plan is shown smaller than it is drawn, so its names are drawn larger
  return { svg: svgDoc(W, H, g, 'text{font-size:19px}.tm{font-size:20px}.ring{fill:none;stroke:#1f7f63;stroke-width:1.6;stroke-dasharray:5 4}'), named };
}

for (const C of list) {
  const S = SCENES[SCENE_OF[C.type]];
  const r = S.view === 'plan' ? plan(C) : section(S, C);
  fs.writeFileSync(path.join(TOOL, 'components', C.slug, 'img', C.slug + '-in-place.svg'), r.svg);
  data[C.slug] = { where: S.where, view: S.view, named: r.named.filter(n => n !== NAME[C.type]), sym: SYM[C.slug] };
  console.log(C.slug, '·', S.where, '·', data[C.slug].named.join(', '));
}
fs.writeFileSync(JSON_OUT, JSON.stringify(data, null, 1) + '\n');
