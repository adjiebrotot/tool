/* Where each component stands: for a component page whose piece has a set place in a bay, a
   simplified section through that bay with the piece in the accent colour and its neighbours
   named, the busbar on the left and the line or the plant on the right, as a textbook draws it.
   The layout is laid out here by hand so it reads at a glance; every piece in it is the
   builder's own outline at 132 kV, and the conductor runs between each piece's own terminals,
   the points the builder connects it at. A piece that can stand anywhere in the yard (the
   building, a kiosk, a mast, a fire wall, the diesel generator, an auxiliary transformer) has
   no such drawing.

     node substation-designer/_build/components-place.mjs [slug ...]

   Writes components/<slug>/img/<slug>-in-place.svg (the drawing, on white) and
   _build/components-place.json (per slug: the bay it stands in or null, the names called out,
   and the SLD symbol as SVG markup or null). Needs a static server over the repo root (PORT,
   default 8765). Re-run after changing a part or the SLD symbols, then components-pages.mjs. */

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
const SLD = { cb: 'cb', cbdt: 'cb', hyb: 'hyb', ds: 'dso', es: 'es', ct: 'ct', vt: 'vt', cvt: 'cvt', sa: 'sa', lt: 'lt', cse: 'cse', gab: 'gab', gantry: 'line',
  hfilter: 'hfilter',
  statcom: 'statcom',
  syncon: 'syncon',
  pst: 'pst',
  tx: 'tx', tx3: 'tx3', reactor: 'reactor', capbank: 'capbank', ner: 'ner', aux: 'aux' };
// What a callout calls each piece
const NAME = { cb: 'Circuit breaker', cbdt: 'Dead tank breaker', hyb: 'Hybrid module', ds: 'Disconnector', es: 'Earthing switch', ct: 'Current transformer',
  vt: 'Voltage transformer', cvt: 'CVT', sa: 'Surge arrester', lt: 'Line trap', pi: 'Post insulator', cse: 'Cable sealing end',
  hfilter: 'Harmonic filter bank',
  statcom: 'STATCOM',
  syncon: 'Synchronous condenser',
  pst: 'Phase-shifting transformer', gab: 'Gas-to-air bushings',
  gantry: 'Gantry', tx: 'Power transformer', tx3: 'Three-winding transformer', reactor: 'Shunt reactor', capbank: 'Capacitor bank', ner: 'Neutral earthing resistor' };

/* ---- The bays -------------------------------------------------------------------------------
   A row of pieces along the bay, x in metres from the busbar post, in the order a bay has them
   from the busbar out: the conductor runs through each in turn. A piece's label is its NAME
   unless it carries n; side marks the one off the run: the resistor, on the ground beside the
   transformer's neutral bushing, under the HV conductor. */
const LINE_BAY = [
  { t: 'pi', x: 0, bus: true }, { t: 'ds', x: 5.5, n: 'Busbar disconnector' }, { t: 'cb', x: 11.5 }, { t: 'ct', x: 16.5 },
  { t: 'ds', x: 22, n: 'Line disconnector' }, { t: 'es', x: 26.5 }, { t: 'cvt', x: 30 }, { t: 'sa', x: 33.3 }, { t: 'lt', x: 36.6 },
  { t: 'gantry', x: 41 },
];
const TX_BAY = [
  { t: 'pi', x: 0, bus: true }, { t: 'ds', x: 5.5 }, { t: 'cb', x: 11.5 }, { t: 'ct', x: 16.5 }, { t: 'sa', x: 20.8 },
  { t: 'ner', x: 25.3, side: true }, { t: 'tx', x: 32.8 },
];
const swap = (bay, from, to, x) => bay.map(p => (p.t === from ? Object.assign({}, p, { t: to }, x == null ? {} : { x }) : p));
const SCENES = {
  line: { where: 'a 132 kV overhead line bay', out: 'To the overhead line', pieces: LINE_BAY },
  lineVt: { where: 'a 132 kV overhead line bay', out: 'To the overhead line', pieces: swap(LINE_BAY, 'cvt', 'vt') },
  // A dead tank breaker carries its current transformers on its bushings
  lineDt: { where: 'a 132 kV overhead line bay', out: 'To the overhead line', pieces: swap(LINE_BAY.filter(p => p.t !== 'ct'), 'cb', 'cbdt', 12.5) },
  // A hybrid module holds the breaker, both disconnectors, the earthing switches and the CTs
  lineHyb: { where: 'a 132 kV overhead line bay', out: 'To the overhead line',
    pieces: [{ t: 'pi', x: 0, bus: true }, { t: 'hyb', x: 5.5 }, { t: 'cvt', x: 11 }, { t: 'sa', x: 14.3 }, { t: 'lt', x: 17.6 }, { t: 'gantry', x: 22 }] },
  cable: { where: 'a 132 kV cable feeder bay', out: 'Cable to the feeder', down: true,
    pieces: LINE_BAY.filter(p => !['lt', 'gantry', 'cvt'].includes(p.t)).map(p => (p.t === 'sa' ? Object.assign({}, p, { x: 30 }) : p)).concat([{ t: 'cse', x: 33.8 }]) },
  // (no busbar out here: the busduct comes through the wall of the hall)
  gab: { where: 'a 132 kV GIS line feeder, outside the switchgear building', out: 'To the overhead line', hall: true,
    pieces: [{ t: 'gab', x: 0, turn: true }, { t: 'sa', x: 4.6, up: 44 }, { t: 'gantry', x: 10.5 }] },
  tx: { where: 'a 132/33 kV transformer bay', pieces: TX_BAY },
  // (its resistor would stand on the far side, by the MV neutral)
  tx3: { where: 'a 132/33/11 kV transformer bay', pieces: swap(TX_BAY.filter(p => p.t !== 'ner'), 'tx', 'tx3', 28.5) },
  // (in series: the line leaves from its load side)
  pst: { where: 'a 132 kV line with a phase-shifting transformer in it', out: 'To the overhead line', pieces: swap(TX_BAY.filter(p => p.t !== 'ner'), 'tx', 'pst', 28.5).concat([{ t: 'gantry', x: 40 }]) },
  reactor: { where: 'a 132 kV shunt reactor bay', pieces: swap(TX_BAY.filter(p => p.t !== 'ner'), 'tx', 'reactor') },
  capbank: { where: 'a 132 kV capacitor bank bay', pieces: TX_BAY.filter(p => !['ner', 'tx', 'sa'].includes(p.t)).concat([{ t: 'capbank', x: 25 }]) },
  hfilter: { where: 'a 132 kV harmonic filter bay', pieces: TX_BAY.filter(p => !['ner', 'tx', 'sa'].includes(p.t)).concat([{ t: 'hfilter', x: 29 }]) },
  statcom: { where: 'a 132 kV STATCOM bay', pieces: swap(TX_BAY.filter(p => p.t !== 'ner'), 'tx', 'statcom', 51.3) },
  syncon: { where: 'a 132 kV synchronous condenser bay', pieces: TX_BAY.filter(p => !['ner', 'tx'].includes(p.t)).concat([{ t: 'syncon', x: 43.5 }]) },
};
const SCENE_OF = { cb: 'line', ds: 'line', es: 'line', ct: 'line', cvt: 'line', sa: 'line', lt: 'line', gantry: 'line', pi: 'line',
  hfilter: 'hfilter',
  statcom: 'statcom',
  syncon: 'syncon',
  pst: 'pst',
  vt: 'lineVt', cbdt: 'lineDt', hyb: 'lineHyb', cse: 'cable', gab: 'gab', tx: 'tx', tx3: 'tx3', ner: 'tx', reactor: 'reactor', capbank: 'capbank' };

/* ---- Outlines and terminals from the builder ------------------------------------------------ */
const want = new Map();
const key = (t, P) => t + JSON.stringify(P || {});
const mainP = C => Object.assign({}, (C.sizes.find(z => z.id === C.main) || {}).P || {}, C.variants[0].P);
for (const C of list) {
  const S = SCENES[SCENE_OF[C.type]];
  if (S) for (const p of S.pieces) want.set(key(p.t, p.t === C.type ? mainP(C) : {}), { t: p.t, P: p.t === C.type ? mainP(C) : {} });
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
    const [{ outline }, { DEFS, resolveParams }, { classOf }] = await Promise.all([import('../components/cad.js'), import('./js/library.js'), import('./js/classes.js')]);
    const o = await outline(t, 132, P);
    // The terminals, as cad.js builds the piece: in its own frame, x along the bay, z up
    const defn = DEFS[t];
    let c;
    if (defn.kind === 'bay') { c = Object.assign({}, classOf(132)); c.dsType = 'cb'; c.busType = 'strung'; }
    else c = Object.assign({ kv: 132, Um: 145, spanZ: 11.5 }, classOf(132));
    const R = resolveParams(defn, P, c);
    const b = defn.build(R, defn.kind === 'bay' ? { c, ph: [-c.p, 0, c.p], W: c.W, live: [], link: null } : { c });
    const tm = Array.isArray(b.term) ? b.term[1] : b.term;
    const xz = p => [p[0], p[2]];
    const term = {};
    for (const [n, v] of Object.entries(tm)) term[n] = xz(Array.isArray(v[0]) ? v[1] || v[0] : v);
    const keep = v => v.sh.filter(s => !s.hid).map(s => ({ t: s.t, pts: s.pts, c: s.c, r: s.r, cls: s.cls, open: s.open, sub: s.sub, d: s.d }));
    return { front: keep(o.views[1]), term, ...(b.duct ? { duct: { x: b.duct.x, z: b.duct.zs, r: b.duct.D.r } } : {}) };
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
  + '.ar,.cl{fill:#3a6fc4;stroke:none}'
  + 'text{font:600 12.5px Arial,Helvetica,sans-serif;fill:#3b4350;text-anchor:middle}.tm{font-weight:700;font-size:13.5px;fill:#1f7f63}.tq{font-weight:400;font-style:italic;fill:#5b6470}';
const svgDoc = (W, H, g) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${f(W)} ${f(H)}" width="${Math.round(W)}" height="${Math.round(H)}"><style>${CSS}</style><rect width="100%" height="100%" fill="#fff"/>${g}</svg>`;
const escX = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');

// Where the conductor meets a piece: in at L, out at R, from the builder's own terminals
function ends(t, term) {
  if (t === 'pst') return { L: term.hv, R: term.lv };
  if (term.a && term.b) return term.a[0] <= term.b[0] ? { L: term.a, R: term.b } : { L: term.b, R: term.a };
  const p = term.hv || term.t || term.d || term.n || term.a;
  return { L: p, R: p };
}

// The end of a switchgear hall at the drawing's left edge, and the busduct through its wall to the first piece
function hallWall(p, x0, P) {
  const xw = x0 + 1.6, at = pts => pts.map(q => P(q).join(',')).join(' '), H = 7.8, { x, z, r } = p.duct;
  return `<polygon class="f" points="${at([[xw - 0.25, 0], [xw, 0], [xw, H + 0.6], [xw - 0.25, H + 0.6]])}"/><polygon class="f" points="${at([[x0, H - 0.25], [xw - 0.25, H - 0.25], [xw - 0.25, H], [x0, H]])}"/>`
    + z.map(v => `<polygon class="e" points="${at([[x0, v - r], [x, v - r], [x, v + r], [x0, v + r]])}"/>`).join('')
    + `<text class="tq" x="${P([x0 + 0.1, 0])[0]}" y="${f(+P([0, H + 0.6])[1] - 8)}" style="text-anchor:start">GIS building</text>`;
}

function section(S, C) {
  const k = 22, own = C.type;
  const pcs = S.pieces.map(p => {
    const o = OUT[key(p.t, p.t === own ? mainP(C) : {})];
    // A piece fed at one end turns that end to the bay (a transformer's HV bushings, a bank's entry)
    const flip = !!(o.term.hv && o.term.hv[0] > 0) !== !!p.turn ? -1 : 1;
    const X = x => p.x + flip * x;
    let sh = o.front.map(s => ({ ...s, pts: s.pts && s.pts.map(q => [X(q[0]), q[1]]), c: s.c && [X(s.c[0]), s.c[1]] }));
    // Nothing below ground (cables, conduits), and the gantry without the span it holds beyond
    // the bay: the line is drawn here
    sh = sh.filter(s => bbox([s]).y1 > 0.02 && (bbox([s]).y0 > -0.05 || s.cls === 'conc' || s.cls === 'stone'));
    if (p.t === 'gantry') sh = sh.filter(s => s.cls !== 'cond' && bbox([s]).x1 < p.x + 5);
    const tw = {};
    for (const [n, v] of Object.entries(o.term)) tw[n] = [X(v[0]), v[1]];
    let e = ends(p.t, tw);
    if (p.t === 'gantry') {
      // The line is dead-ended on the tension string; the drop into the bay hangs from its clamp
      const pts = sh.filter(s => s.cls === 'ins' && s.pts).flatMap(s => s.pts).filter(q => q[1] > 6);
      const q = pts.reduce((a, b) => (b[0] > a[0] ? b : a), pts[0]);
      e = { L: q, R: q };
    }
    return { ...p, sh, me: p.t === own, bb: bbox(sh), tw, term: e, ...(o.duct ? { duct: { ...o.duct, x: X(o.duct.x) } } : {}) };
  });
  // The busbar: a tube seen end on, on top of its post
  const busP = pcs.find(p => p.bus) || pcs[0];   // (outside a hall the first piece starts the run)
  const busR = 0.28, busC = [busP.term.L[0], busP.term.L[1] + busR];
  if (!S.hall) busP.term = { L: busC, R: [busC[0] + busR, busC[1]] };
  const B = bbox(pcs.flatMap(p => p.sh));
  const x0 = Math.min(B.x0, -2.5) - (S.hall ? 4 : 1.2), x1 = B.x1 + (S.out ? 7.5 : 1.5), top = Math.max(B.y1, busC[1]) + 0.6;
  // Each name right above its piece, lifted a row at a time until it clears the pieces and the
  // names and leaders placed before it
  // (a piece turned to the line is named over its bushings, where it is tallest)
  const mid = p => (p.turn ? p.term.L[0] : (p.bb.x0 + p.bb.x1) / 2);
  const labs = pcs.map(p => ({ n: p.n || NAME[p.t], x: mid(p), y: p.bb.y1, me: p.me, up: p.up || 0 }));
  labs.sort((a, b) => a.y - b.y);
  const W = (x1 - x0) * k, placed = pcs.map(p => ({ a: (p.bb.x0 - x0) * k, b: (p.bb.x1 - x0) * k, t: (top - p.bb.y1) * k, u: (top - Math.max(0, p.bb.y0)) * k, x: mid(p) }));
  for (const L of labs) {
    const w = L.n.length * (L.me ? 7.6 : 6.8) + 10;
    L.px = Math.min(W - w / 2 - 4, Math.max(w / 2 + 4, (L.x - x0) * k));
    L.ay = (top - L.y) * k;
    let ly = L.ay - 12 - L.up;   // (up: clear of a conductor that comes down to it)
    const hit = y => placed.some(q => q.x !== L.x && L.px + w / 2 > q.a && L.px - w / 2 < q.b && y + 4 > q.t && y - 13 < q.u);
    while (hit(ly)) ly -= 17;
    L.ly = ly;
    placed.push({ a: L.px - w / 2, b: L.px + w / 2, t: ly - 13, u: ly + 4 });
    if (L.ay - ly > 15) placed.push({ a: (L.x - x0) * k - 3, b: (L.x - x0) * k + 3, t: ly + 4, u: L.ay });
  }
  const band = Math.max(8, 22 - Math.min(...labs.map(L => L.ly))), H = band + (top + 0.4) * k + 12;
  const P = p => [f((p[0] - x0) * k), f(band + (top - p[1]) * k)];
  P.k = k;
  let g = '';
  // Neighbours first, the piece last, so its green is never under a grey line
  for (const p of pcs.filter(p => !p.me)) for (const s of p.sh.slice().sort((a, b) => b.d - a.d)) g += shapeSvg(s, false, P);
  // The conductor: a slack span from each piece's out terminal to the next one's in terminal,
  // with a dot where it is clamped
  const span = (a, b) => {
    const [ax, ay] = P(a), [bx, by] = P(b), sag = Math.min(16, Math.abs(+bx - +ax) * 0.06 + 2);
    return `<path class="w" d="M${ax},${ay} Q${f((+ax + +bx) / 2)},${f(Math.max(+ay, +by) + sag * 2)} ${bx},${by}"/>`;
  };
  const run = pcs.filter(p => !p.side);
  for (let i = 1; i < run.length; i++) g += span(run[i - 1].term.R, run[i].term.L);
  // The resistor hangs off the transformer's neutral bushing
  for (const p of pcs.filter(p => p.side)) {
    const tx = pcs.find(q => q.tw.n && q !== p);
    if (tx) g += span(tx.tw.n, p.term.L);
  }
  for (const p of pcs.filter(p => p.me)) for (const s of p.sh.slice().sort((a, b) => b.d - a.d)) g += shapeSvg(s, true, P);
  if (S.hall) g += hallWall(pcs[0], x0, P);
  else g += `<circle class="c" cx="${P(busC)[0]}" cy="${P(busC)[1]}" r="${f(busR * k)}" style="fill:#dbe6f6"/>`;
  const clamps = run.flatMap(p => (p.bus ? [] : [p.term.L, p.term.R])).concat(pcs.filter(p => p.side).flatMap(p => [p.term.L, pcs.find(q => q.tw.n && q !== p).tw.n]));
  for (const c of clamps) g += `<circle class="cl" cx="${P(c)[0]}" cy="${P(c)[1]}" r="2"/>`;
  // Where the bay goes on: the line leaves the gantry, the cable goes into the ground
  if (S.out) {
    const end = run[run.length - 1];
    if (S.down) {
      const [gx, gy] = P([end.bb.x1 + 0.6, 0.5]);
      g += `<text class="tq" x="${gx}" y="${gy}" style="text-anchor:start">${escX(S.out)}</text>`;
    } else {
      const a = end.term.R, b = [x1 - 0.8, a[1] + 1];
      const [ax, ay] = P(a), [bx, by] = P(b);
      g += `<path class="w" d="M${ax},${ay} Q${f((+ax + +bx) / 2)},${f(Math.max(+ay, +by) + 10)} ${bx},${by}"/><polygon class="ar" points="${bx},${f(+by - 5)} ${f(+bx + 9)},${by} ${bx},${f(+by + 5)}"/>`;
      g += `<text class="tq" x="${f(+bx - 70)}" y="${f(+by - 12)}">${escX(S.out)}</text>`;
    }
  }
  g += `<rect x="0" y="${P([0, 0])[1]}" width="${f(W)}" height="${f(H)}" fill="#fff"/><line class="gl" x1="0" y1="${P([0, 0])[1]}" x2="${f(W)}" y2="${P([0, 0])[1]}"/>`;
  for (const L of labs) {
    const ly = band + L.ly, [ax, ayR] = P([L.x, L.y]), ay = +ayR - 3;
    if (ay - ly > 12) g += `<line class="ld${L.me ? ' lm' : ''}" x1="${f(L.px)}" y1="${ly + 5}" x2="${ax}" y2="${f(ay)}"/><circle class="dt${L.me ? ' lm' : ''}" cx="${ax}" cy="${f(ay)}" r="2.2"/>`;
    g += `<text class="${L.me ? 'tm' : 'tn'}" x="${f(L.px)}" y="${f(ly)}" style="paint-order:stroke;stroke:#fff;stroke-width:4">${escX(L.n)}</text>`;
  }
  // The busbar's name beside the tube, clear of the post's name above
  if (!S.hall) g += `<text class="tn" x="${f(+P(busC)[0] - 10)}" y="${f(+P(busC)[1] + 4)}" style="text-anchor:end">Busbar</text>`;
  return { svg: svgDoc(W, H, g), named: [...new Set(labs.concat(S.hall ? [] : [{ n: 'Busbar' }]).filter(l => !l.me).map(l => l.n))] };
}

for (const C of list) {
  const S = SCENES[SCENE_OF[C.type]];
  const file = path.join(TOOL, 'components', C.slug, 'img', C.slug + '-in-place.svg');
  if (!S) {
    // Stands wherever the yard has room: no drawing
    if (fs.existsSync(file)) fs.unlinkSync(file);
    data[C.slug] = { where: null, named: [], sym: SYM[C.slug] };
    console.log(C.slug, '· no set place');
    continue;
  }
  const r = section(S, C);
  fs.writeFileSync(file, r.svg);
  data[C.slug] = { where: S.where, named: r.named.filter(n => n !== NAME[C.type]), sym: SYM[C.slug] };
  console.log(C.slug, '·', S.where, '·', data[C.slug].named.join(', '));
}
fs.writeFileSync(JSON_OUT, JSON.stringify(data, null, 1) + '\n');
