/* Where each component stands: for every component page, an elevation of it in its typical
   place (a section through a bay of one of the Designer's own templates, or an elevation across
   the plant round an item), the piece filled in the accent colour and its neighbours named, and
   the symbol the single line diagram draws it with.

     node substation-designer/_build/components-place.mjs [slug ...]

   Writes components/<slug>/img/<slug>-in-place.svg (the elevation, on white) and
   _build/components-place.json (per slug: the template and bay it was cut from, the names
   called out, the SLD symbol as SVG markup or null). Needs a static server over the repo root
   (PORT, default 8765). Re-run after changing a part, a template or the SLD symbols, then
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

// Which template a piece is shown in: the first that has one, in this order. A dead tank
// breaker is only in the dead tank template, a post insulator only under tubular busbars.
const PREFER = { cbdt: ['dbb220'], pi: ['dbb275', 'bh400', 'dbb220'], reactor: [], capbank: [] };
const ORDER = ['zone132', 'sec132', 'dbb150', 'mtb220', 'dbb220', 'dbb275', 'bh400', 'dist66', 'ren132'];
// The SLD key symbol each type is drawn with (sld.js KEY), where it has one
const SLD = { cb: 'cb', cbdt: 'cb', ds: 'dso', es: 'es', ct: 'ct', vt: 'vt', cvt: 'cvt', sa: 'sa', lt: 'lt', cse: 'cse', gantry: 'line',
  tx: 'tx', reactor: 'reactor', capbank: 'capbank', ner: 'ner', aux: 'aux' };
// What a callout calls each neighbour
const NAME = { cb: 'Circuit breaker', cbdt: 'Dead tank breaker', ds: 'Disconnector', es: 'Earthing switch', ct: 'Current transformer',
  vt: 'Voltage transformer', cvt: 'CVT', sa: 'Surge arrester', lt: 'Line trap', pi: 'Post insulator', cse: 'Cable sealing end',
  gantry: 'Gantry', tx: 'Power transformer', reactor: 'Shunt reactor', capbank: 'Capacitor bank', ner: 'Neutral earthing resistor',
  aux: 'Auxiliary transformer', bld: 'Control building', kiosk: 'Marshalling kiosk', fw: 'Fire wall', mast: 'Lightning mast', dg: 'Diesel generator' };

const browser = await pw.chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 900 } });
const errs = [];
page.on('pageerror', e => errs.push(String(e)));
await page.goto(`http://127.0.0.1:${PORT}/substation-designer/builder/`, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.SDB && window.SDB.S);

for (const C of list) {
  const tpls = (PREFER[C.type] || []).concat(ORDER.filter(t => !(PREFER[C.type] || []).includes(t)));
  const r = await page.evaluate(async ({ type, tpls, NAME, sldKey, name }) => {
    const [{ TEMPLATES, generate }, { layout }, { viewShapes }, { project, bboxOf }, { DEFS }, sld] = await Promise.all([
      import('./js/generator.js'), import('./js/layout.js'), import('./js/sheet.js'), import('./js/project.js'), import('./js/library.js'), import('./js/sld.js')]);
    const nameOf = (S, o) => {
      if (S.els[o]) return NAME[S.els[o].el.type] || DEFS[S.els[o].el.type].short || DEFS[S.els[o].el.type].name;
      if (S.items[o]) return NAME[S.items[o].item.type] || DEFS[S.items[o].item.type].name;
      if (S.yards.some(y => y.buses.some(b => b.id === o))) return 'Busbar';
      return null;
    };
    const kind = DEFS[type].kind;
    // Several missing components search all nine templates. Generate each
    // once and copy the design before adding anything to the example.
    const cache = window.componentTemplates ||= new Map();
    const design = t => {
      if (!cache.has(t.id)) cache.set(t.id, generate(t.o));
      return structuredClone(cache.get(t.id));
    };
    function search(d, t) {
      const S = layout(d);
      if (kind === 'bay') {
        const recs = Object.values(S.els).filter(R => R.el.type === type && R.bay);
        recs.sort((a, b) => (a.bay.kind === 'line' ? 0 : 1) - (b.bay.kind === 'line' ? 0 : 1));
        if (!recs.length) return null;
        const R = recs[0], v = viewShapes(S, 'sec:' + R.bay.id);
        return { t, d, S, own: R.el.id, shapes: v.shapes, where: R.bay.name + ' of the ' + t.name + ' template' };
      }
      const it = d.items.find(i => i.type === type);
      if (!it) return null;
      const bb = bboxOf(project(S.prims.filter(q => q.o === it.id), { mode: 'plan' }));
      const cy = (bb.y0 + bb.y1) / 2, hd = (bb.y1 - bb.y0) / 2 + 4;
      // Looking north across the plant, a slab a few metres either side of the item
      const shapes = project(S.prims.filter(q => q.L !== 'site' || q.o === it.id), { mode: 'elev', o: [0, cy], h: [1, 0], dmin: -hd, dmax: hd });
      return { t, d, S, own: it.id, shapes, where: 'the ' + t.name + ' template' };
    }
    let found = null;
    for (const id of tpls) {
      const t = TEMPLATES.find(x => x.id === id);
      if (t && (found = search(design(t), t))) break;
    }
    // In none of them: added to the 132/33 kV zone substation where it would go, a bay's piece
    // into the first bay that takes it (a line bay first), plant beside the first transformer
    // (a fire wall between the two)
    if (!found) {
      const E = await import('./js/edit.js');
      const t = TEMPLATES.find(x => x.id === 'zone132'), d = design(t);
      if (kind === 'bay') {
        const bays = d.yards.flatMap(y => y.bays).sort((a, b) => (a.kind === 'line' ? 0 : 1) - (b.kind === 'line' ? 0 : 1));
        for (const b of bays) { try { if (E.addEquipment(d, b.id, type)) break; } catch (e) { /* not in this bay */ } }
      } else {
        const txs = d.items.filter(i => i.type === 'tx');
        const at = type === 'fw' && txs.length > 1 ? [(txs[0].x + txs[1].x) / 2, (txs[0].y + txs[1].y) / 2] : [txs[0].x + 16, txs[0].y];
        if (type === 'fw') {
          // TR1 and TR2 are side by side. Run the barrier along the bund,
          // allowing for the lightning mast near the mid-point.
          const { ruleIssues, itemFits } = await import('./js/rules.js');
          const S = layout(d);
          let placed = false;
          for (const dx of [0, -1, 1, -2, 2, -3, 3, -4, 4, -5, 5]) {
            if (itemFits(d, S, type, [at[0] + dx, at[1]])?.level === 'block') continue;
            const id = E.addItem(d, type, at[0] + dx, at[1], { rot: 90 });
            if (!ruleIssues(d, layout(d)).some(f => f.level === 'block' && f.ids.includes(id))) {
              placed = true;
              break;
            }
            d.items = d.items.filter(i => i.id !== id);
          }
          if (!placed) throw new Error('No clear position for the fire wall between the transformers');
        } else E.addItem(d, type, at[0], at[1]);
      }
      found = search(d, { name: t.name });
      if (found) found.where = found.where.replace(' template', ' template, with one added');
    }
    if (!found) return null;
    const { S, own } = found;
    // A lightning mast towers over everything round it: left out unless it is the piece itself
    const mastOf = o => (S.items[o] && S.items[o].item.type === 'mast');
    let shapes = found.shapes.filter(s => !s.hid && !s.fdn && (type === 'mast' || !mastOf(s.o)));
    const mine = bboxOf(shapes.filter(s => s.o === own));
    // A window round the piece: wide enough for its neighbours, never the whole yard
    const cx = (mine.x0 + mine.x1) / 2, half = Math.max(13, (mine.x1 - mine.x0) / 2 + 9);
    const x0 = cx - half, x1 = cx + half;
    const clipLine = pts => { const out = []; for (const p of pts) if (p[0] >= x0 - 0.5 && p[0] <= x1 + 0.5) out.push(p); return out; };
    shapes = shapes.map(s => s.t === 'line' ? Object.assign({}, s, { pts: clipLine(s.pts) }) : s)
      .filter(s => { if (s.t === 'line' && s.pts.length < 2) return false; const b = bboxOf([s]); return b.x1 >= x0 && b.x0 <= x1 && b.y1 > 0.02; });
    // The neighbours named: each owner with a body in the window, nearest first
    const by = new Map();
    for (const s of shapes) { if (!s.o || s.o === own) continue; const n = nameOf(S, s.o); if (!n) continue; (by.get(s.o) || by.set(s.o, { n, list: [] }).get(s.o)).list.push(s); }
    const calls = [];
    for (const [o, { n, list }] of by) {
      const b = bboxOf(list.filter(s => s.t !== 'line' || n === 'Busbar'));
      if (!isFinite(b.x0) || b.y1 - Math.max(0, b.y0) < 0.4) continue;
      const ax = Math.min(x1 - 0.3, Math.max(x0 + 0.3, (b.x0 + b.x1) / 2));
      calls.push({ o, n, x: ax, y: b.y1, dist: Math.abs(ax - cx) });
    }
    calls.sort((a, b) => a.dist - b.dist);
    const named = [], seenAt = [];
    for (const c of calls) {
      // Two of a kind side by side (three phases of a post, two disconnectors) are named once
      if (seenAt.some(q => q.n === c.n && Math.abs(q.x - c.x) < 3)) continue;
      seenAt.push(c); named.push(c);
      if (named.length >= 7) break;
    }
    // The SLD symbol, on its own
    let sym = null;
    if (sldKey) {
      const k = sld.sldKey([sldKey], 0, 0, 40, 10, true, 8, 2.4);
      sym = k.svg.replace(/<text[^>]*>[^<]*<\/text>/g, '').replace(/ stroke-width="[^"]*"/g, '');
    }
    return { shapes: shapes.map(s => ({ t: s.t, pts: s.pts, c: s.c, r: s.r, r0: s.r0, cls: s.cls, d: s.d || 0, me: s.o === own, open: !!s.open, w: s.w, sub: !!s.sub })),
      x0, x1, me: { x: cx, y: mine.y1, n: name }, named: named.map(c => ({ n: c.n, x: c.x, y: c.y })), where: found.where, sym };
  }, { type: C.type, tpls, NAME, sldKey: SLD[C.type] || null, name: C.name });
  if (!r) { console.log(C.slug, 'not in any template'); data[C.slug] = { where: null, named: [], sym: null }; continue; }
  fs.writeFileSync(path.join(TOOL, 'components', C.slug, 'img', C.slug + '-in-place.svg'), svgOf(r));
  data[C.slug] = { where: r.where, named: [...new Set(r.named.map(c => c.n))], sym: r.sym };
  console.log(C.slug, '·', r.where, '·', r.named.map(c => c.n).join(', '));
}
fs.writeFileSync(JSON_OUT, JSON.stringify(data, null, 1) + '\n');
if (errs.length) console.log('page errors:\n' + errs.join('\n'));
await browser.close();

/* The elevation, on white: the neighbours in grey line, the piece filled in the accent colour,
   a ground line, and the names in a band above with leaders down to each. */
function svgOf(r) {
  const k = 24, f = v => v.toFixed(1);
  const top = Math.max(...r.shapes.map(s => (s.pts ? Math.max(...s.pts.map(p => p[1])) : s.c[1] + (s.r || 0))));
  const H0 = Math.min(top, 28);
  const labs = r.named.map(c => ({ ...c, me: false })).concat([{ ...r.me, me: true }]).sort((a, b) => a.x - b.x);
  // Names in rows so none overlaps the next: each takes about 6.4 px a character at 13 px
  const rows = [];
  for (const L of labs) {
    const w = L.n.length * (L.me ? 7.4 : 6.6) + 14, WW = (r.x1 - r.x0) * k;
    // A name near an edge moves in so all of it shows; its leader then slants to the piece
    const px = L.px = Math.min(WW - w / 2 - 4, Math.max(w / 2 + 4, (L.x - r.x0) * k));
    let row = 0;
    while ((rows[row] || []).some(q => !(px + w / 2 < q.a || px - w / 2 > q.b))) row++;
    (rows[row] = rows[row] || []).push({ a: px - w / 2, b: px + w / 2 });
    L.row = row;
  }
  const band = 26 + rows.length * 22, W = (r.x1 - r.x0) * k, Hd = (H0 + 0.6) * k, SH = band + Hd + 14;
  const X = x => f((x - r.x0) * k), Y = y => f(band + (H0 + 0.3 - y) * k), P = p => X(p[0]) + ',' + Y(p[1]);
  let g = '';
  for (const s of r.shapes.slice().sort((a, b) => b.d - a.d)) {
    const cls = (s.me ? 'm ' : '') + (s.cls === 'cond' || s.cls === 'bus' ? 'c' : s.cls === 'ins' ? 'i' : s.cls === 'conc' ? 'f' : s.sub || s.cls === 'thin' ? 't' : 'e');
    if (s.t === 'circle') g += `<circle class="${cls}" cx="${X(s.c[0])}" cy="${Y(s.c[1])}" r="${f(Math.max(0.6, s.r * k))}"/>`;
    else if (s.t === 'ring') g += `<circle class="${cls} o" cx="${X(s.c[0])}" cy="${Y(s.c[1])}" r="${f(s.r * k)}"/>`;
    else if (s.pts && s.pts.length > 1) g += `<${s.t === 'line' || s.open ? 'polyline' : 'polygon'} class="${cls}${s.t === 'line' || s.open ? ' o' : ''}" points="${s.pts.map(P).join(' ')}"/>`;
  }
  g += `<line class="gl" x1="0" y1="${Y(0)}" x2="${f(W)}" y2="${Y(0)}"/>`;
  for (const L of labs) {
    const ly = 18 + L.row * 22, ax = X(L.x), ay = Math.max(+Y(Math.min(L.y, H0)) - 3, ly + 6);
    g += `<line class="ld${L.me ? ' lm' : ''}" x1="${f(L.px)}" y1="${ly + 5}" x2="${ax}" y2="${f(ay)}"/><circle class="dt${L.me ? ' lm' : ''}" cx="${ax}" cy="${f(ay)}" r="2.2"/>`;
    g += `<text class="${L.me ? 'tm' : 'tn'}" x="${f(L.px)}" y="${ly}">${L.n.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</text>`;
  }
  const css = 'polygon,circle{fill:#fff;stroke:#5b6470;stroke-width:.8;stroke-linejoin:round}polyline,.o{fill:none;stroke:#5b6470;stroke-width:.8;stroke-linejoin:round}'
    + '.c{stroke:#3a6fc4}.i{stroke:#9a5a44}.f{stroke:#9097a0}.t{stroke-width:.45}'
    + '.m{stroke:#1f7f63;stroke-width:1.5}polygon.m,circle.m:not(.o){fill:#cfe9df}.m.c{stroke:#1f7f63}'
    + '.gl{stroke:#1d2430;stroke-width:1.4}.ld{stroke:#7b828c;stroke-width:.8}.dt{fill:#7b828c;stroke:none}.lm{stroke:#1f7f63;fill:#1f7f63}'
    + 'text{font:600 12.5px Arial,Helvetica,sans-serif;fill:#3b4350;text-anchor:middle}.tm{font-weight:700;font-size:13.5px;fill:#1f7f63}';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${f(W)} ${f(SH)}" width="${Math.round(W)}" height="${Math.round(SH)}"><style>${css}</style><rect width="100%" height="100%" fill="#fff"/>${g}</svg>`;
}
