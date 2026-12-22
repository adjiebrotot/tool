/* DXF for CAD: a view as layered outlines in model units (metres, $INSUNITS 6; feet, $INSUNITS 2,
   when the drawing style is imperial), plan in x-y and a section in x-z, written as R12 entities
   (POLYLINE, CIRCLE, TEXT, LINE) that every CAD program reads. Outlines only: the hidden parts of
   a section are drawn too, on their own layers, so a drafter can freeze what is behind. The single
   line diagram is written as it stands on the sheet, in paper millimetres ($INSUNITS 4). Every
   text is in the style's words, units and lettering (drawstyle.js). */

import { lineTypes, layerRecord, hiddenLayer, dxfText } from './dxf-lines.js';
import { viewShapes, sldLaid, draw, cutHeights, cutThings } from './sheet.js';
import { marksOn } from './marks.js';
import { markLayers, writeMarks } from './dxf-marks.js';
import { rsGeom, rsRuns } from './rolling.js';
import { styleOf, say } from './drawstyle.js';
import { statusMap } from './status.js';

// Layers named the way utility CAD standards do: discipline-type (E electrical, S structural,
// C civil, A architectural, G general annotation)
const LAYER = {
  eq: ['E-EQPT', 7], ins: ['E-EQPT-INSL', 30], st: ['S-STRC', 8], conc: ['S-FDN', 9], cond: ['E-COND', 5],
  cable: ['E-CABL', 34], thin: ['E-DETL', 252], fence: ['C-FENCE', 3], road: ['C-ROAD', 253], trench: ['C-TRNCH', 41],
  bld: ['A-BLDG', 2], wall: ['S-WALL', 1], stone: ['C-GRVL', 254], bus: ['E-BUS', 4], egrid: ['E-GRND', 3],
  tl: ['E-OHL', 6],
};

// opts.rs: the rolling sphere too (rolling.js), on layers of its own: the shielded zone's lines
// (the plan's at each switchyard's height, an elevation's lowest reach of the sphere) and the
// stretches the sphere reaches
export function dxf(S, d, view, opts = {}) {
  if (view === 'sld') return sldDxf(S, d);
  if (view === 'dev') return registerDxf(S, d);
  const st = styleOf(d), imp = st.units === 'imperial', caps = s => say(s, st);
  const V = viewShapes(S, view, d);
  stat = statusMap(d);
  const RS = opts.rs ? rsGeom(S, d, V) : null;
  const out = [];
  const g = (c, v) => out.push(String(c), String(v));
  const layers = new Map([['G-ANNO-TEXT', 7], ['C-SITE', 6], ['G-ANNO-CLRN', 30]]);
  for (const [name, colour] of markLayers(d, view)) layers.set(name, colour);
  if (RS) { layers.set('G-LPS-ZONE', 3); layers.set('G-LPS-EXPD', 1); }
  for (const s of V.shapes) {
    const [name, colour] = layerOf(s);
    layers.set(name, colour);
  }
  // Header
  g(0, 'SECTION'); g(2, 'HEADER');
  g(9, '$ACADVER'); g(1, 'AC1009');
  g(9, '$INSUNITS'); g(70, imp ? 2 : 6);
  g(9, '$MEASUREMENT'); g(70, imp ? 0 : 1);
  g(0, 'ENDSEC');
  // Layers
  g(0, 'SECTION'); g(2, 'TABLES');
  lineTypes(g);
  g(0, 'TABLE'); g(2, 'LAYER'); g(70, layers.size);
  for (const [name, colour] of layers) layerRecord(g, name, colour);
  g(0, 'ENDTAB');
  g(0, 'ENDSEC');
  // Entities
  g(0, 'SECTION'); g(2, 'ENTITIES');
  const n = imp ? v => (Math.round(v / 0.3048 * 10000) / 10000).toString() : v => (Math.round(v * 10000) / 10000).toString();
  const poly = (pts, closed, layer) => {
    if (pts.length < 2) return;
    g(0, 'POLYLINE'); g(8, layer); g(66, 1); g(10, 0); g(20, 0); g(30, 0); g(70, closed ? 1 : 0);
    for (const p of pts) { g(0, 'VERTEX'); g(8, layer); g(10, n(p[0])); g(20, n(p[1])); g(30, 0); }
    g(0, 'SEQEND'); g(8, layer);
  };
  const circle = (c, r, layer) => { g(0, 'CIRCLE'); g(8, layer); g(10, n(c[0])); g(20, n(c[1])); g(30, 0); g(40, n(r)); };
  const text = (p, h, s, layer, rot = 0) => { g(0, 'TEXT'); g(8, layer); g(10, n(p[0])); g(20, n(p[1])); g(30, 0); g(40, n(h)); g(1, dxfText(caps(s))); if (rot) g(50, n(rot)); };
  for (const s of V.shapes) {
    const L = layerOf(s)[0];
    if (s.t === 'circle') circle(s.c, Math.max(s.r, 0.005), L);
    else if (s.t === 'ring') { circle(s.c, s.r, L); circle(s.c, s.r0, L); }
    else poly(s.pts, s.t === 'poly' && !s.open, L);
  }
  if (V.kind === 'plan') {
    const st = S.site;
    poly(st.boundary, true, 'C-SITE');
    for (const Lb of S.labels) {
      const h = Lb.kind === 'yard' ? 1.6 : Lb.kind === 'item' || Lb.kind === 'bay' ? 1.0 : 0.6;
      text([Lb.at[0], Lb.at[1]], h, Lb.text, 'G-ANNO-TEXT', Lb.kind === 'bay' ? (Lb.yaw || 0) * 180 / Math.PI : 0);
    }
  } else {
    // (a loop, not Math.min(...xs): a big switchyard's elevation has more points than a call takes)
    let x0 = Infinity, x1 = -Infinity;
    for (const s of V.shapes) for (const p of s.pts || (s.c ? [s.c] : [])) { if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0]; }
    x0 -= 3; x1 += 3;
    g(0, 'LINE'); g(8, 'C-SITE'); g(10, n(x0)); g(20, 0); g(30, 0); g(11, n(x1)); g(21, 0); g(31, 0);
    const hLine = (a, b, H, name) => {
      g(0, 'LINE'); g(8, 'G-ANNO-CLRN'); g(10, n(a)); g(20, n(H)); g(30, 0); g(11, n(b)); g(21, n(H)); g(31, 0);
      text([a, H + 0.15], 0.35, 'H = ' + H.toFixed(2) + ' m' + (name || ', minimum height of live parts'), 'G-ANNO-CLRN');
    };
    const top = id => { let z = 1; for (const s of V.shapes) if (s.o === id) for (const p of s.pts || (s.c ? [s.c] : [])) if (p[1] > z) z = p[1]; return z; };
    if (V.kind === 'sec') {
      if (d.draw.clear !== false) hLine(x0, x1, V.bay.sf.H / 1000);
      for (const R of V.bay.placed) text([R.el.x, top(R.el.id) + 0.5], 0.4, R.el.desig || R.defn.desig, 'G-ANNO-TEXT');
    } else if (V.kind === 'cut') {
      if (d.draw.clear !== false) for (const c of cutHeights(S, V)) hLine(c.x0 - 1, c.x1 + 1, c.yi.sf.H / 1000, ', ' + c.yi.yard.name);
      for (const [x, id, tag] of cutThings(S, d, V)) text([x, top(id) + 0.5], 0.4, tag, 'G-ANNO-TEXT');
    }
  }
  if (RS) {
    if (RS.kind === 'plan') for (const z of RS.zones) for (const r of z.rings) {
      poly(r.slice(0, -1), true, 'G-LPS-ZONE');
      const top = r.reduce((a, b) => b[1] > a[1] ? b : a);
      text([top[0], top[1] + 0.3], 0.6, 'Shielded to ' + z.level.toFixed(1) + ' m, sphere R ' + RS.Rs + ' m', 'G-LPS-ZONE');
    }
    else for (const r of rsRuns(RS.profile || [])) poly(r, false, 'G-LPS-ZONE');
    for (const l of RS.hits || []) poly(l.length > 1 ? l : [l[0], [l[0][0] + 0.05, l[0][1]]], false, 'G-LPS-EXPD');
  }
  // What the designer drew stands on paper: laid back on the drawing at the sheet's scale
  const map = marksOn(d, view).length ? draw(S, d, view, { print: true }).map : null, across = map && map.dModel(1, 0);
  writeMarks(g, { S, d, view, sheet: map && map.marks, X: p => map.toModel(p[0], p[1]), k: { paper: map ? 1 / map.k : 1, site: 1 }, turn: map ? Math.atan2(across[1], across[0]) * 180 / Math.PI : 0, n, st, site: p => p });
  g(0, 'ENDSEC');
  g(0, 'EOF');
  return out.join('\r\n') + '\r\n';
}

/* The single line diagram: its lines, circles and words, as on the sheet (y up from the sheet's
   bottom edge), on layers for busbars, conductors, cables, symbols and text. */
function sldDxf(S, d) {
  const st = styleOf(d), caps = s => say(s, st);
  const L = sldLaid(S, d), k = L.k;
  const X = x => L.ox + x * k, Y = y => L.SH - (L.oy + y * k);
  stat = statusMap(d);
  const layerOfCls = (c, o) => withStatus([clsLayer(c)], o)[0];
  const clsLayer = c => /sd-bus/.test(c) ? 'E-BUS' : /sd-cond|sd-dot/.test(c) ? 'E-COND' : /sd-cable/.test(c) ? 'E-CABL' : /sd-future/.test(c) ? 'E-FUTR' : 'E-SYMB';
  const COL = { 'E-BUS': 5, 'E-COND': 5, 'E-CABL': 34, 'E-FUTR': 8, 'E-SYMB': 7, 'G-ANNO-TEXT': 7 };
  if (stat.any) for (const s of new Set(stat.values())) if (FIELD[s]) for (const k of ['E-BUS', 'E-COND', 'E-CABL', 'E-SYMB']) COL[k + FIELD[s][0]] = FIELD[s][1];
  for (const [name, c] of markLayers(d, 'sld')) COL[name] = c;
  const out = [];
  const g = (c, v) => out.push(String(c), String(v));
  const n = v => (Math.round(v * 1000) / 1000).toString();
  g(0, 'SECTION'); g(2, 'HEADER'); g(9, '$ACADVER'); g(1, 'AC1009'); g(9, '$INSUNITS'); g(70, 4); g(9, '$MEASUREMENT'); g(70, 1); g(0, 'ENDSEC');
  g(0, 'SECTION'); g(2, 'TABLES');
  g(0, 'TABLE'); g(2, 'LTYPE'); g(70, 1); g(0, 'LTYPE'); g(2, 'CONTINUOUS'); g(70, 0); g(3, 'Solid line'); g(72, 65); g(73, 0); g(40, 0); g(0, 'ENDTAB');
  g(0, 'TABLE'); g(2, 'LAYER'); g(70, Object.keys(COL).length);
  for (const [name, c] of Object.entries(COL)) { g(0, 'LAYER'); g(2, name); g(70, 0); g(62, c); g(6, 'CONTINUOUS'); }
  g(0, 'ENDTAB'); g(0, 'ENDSEC');
  g(0, 'SECTION'); g(2, 'ENTITIES');
  for (const p of L.scn.prims) {
    if (p.t === 'pl' || p.t === 'pg') {
      const layer = p.t === 'pg' ? withStatus(['E-SYMB'], p.o)[0] : layerOfCls(p.cls, p.o);
      g(0, 'POLYLINE'); g(8, layer); g(66, 1); g(10, 0); g(20, 0); g(30, 0); g(70, p.t === 'pg' ? 1 : 0);
      for (const q of p.pts) { g(0, 'VERTEX'); g(8, layer); g(10, n(X(q[0]))); g(20, n(Y(q[1]))); g(30, 0); }
      g(0, 'SEQEND'); g(8, layer);
    } else if (p.t === 'c') {
      g(0, 'CIRCLE'); g(8, layerOfCls(p.cls, p.o)); g(10, n(X(p.c[0]))); g(20, n(Y(p.c[1]))); g(30, 0); g(40, n(p.r * k));
    } else if (p.t === 'tx') {
      const h = p.size * k * 0.72, just = p.anchor === 'middle' ? 1 : p.anchor === 'end' ? 2 : 0;
      g(0, 'TEXT'); g(8, 'G-ANNO-TEXT'); g(10, n(X(p.x))); g(20, n(Y(p.y))); g(30, 0); g(40, n(h)); g(1, dxfText(caps(p.s)));
      // (a bay in line at a busbar's end: its words turned with it, reading up)
      if (p.rot) g(50, n(-p.rot));
      if (just) { g(72, just); g(11, n(X(p.x))); g(21, n(Y(p.y))); g(31, 0); }
    }
  }
  const map = marksOn(d, 'sld').length ? draw(S, d, 'sld', { print: true }).map : null;
  if (map) writeMarks(g, { S, d, view: 'sld', sheet: map.marks, X: p => [p[0], map.SH - p[1]], k: { paper: 1, site: 1 }, turn: 0, n, st });
  g(0, 'ENDSEC'); g(0, 'EOF');
  return out.join('\r\n') + '\r\n';
}

/* The deviation register: its table, in paper millimetres */
function registerDxf(S, d) {
  const st = styleOf(d), R = draw(S, d, 'dev', { print: true }), T = R.table, SH = R.map.SH, out = [];
  const g = (c, v) => out.push(String(c), String(v)), n = v => (Math.round(v * 1000) / 1000).toString(), Y = y => SH - y;
  const layers = [['G-ANNO-TABL', 7], ['G-ANNO-TEXT', 7], ...markLayers(d, 'dev')];
  g(0, 'SECTION'); g(2, 'HEADER'); g(9, '$ACADVER'); g(1, 'AC1009'); g(9, '$INSUNITS'); g(70, 4); g(9, '$MEASUREMENT'); g(70, 1); g(0, 'ENDSEC');
  g(0, 'SECTION'); g(2, 'TABLES'); lineTypes(g);
  g(0, 'TABLE'); g(2, 'LAYER'); g(70, layers.length); for (const [name, c] of layers) layerRecord(g, name, c); g(0, 'ENDTAB'); g(0, 'ENDSEC');
  g(0, 'SECTION'); g(2, 'ENTITIES');
  for (const [x, y, w, h] of T.rects) {
    g(0, 'POLYLINE'); g(8, 'G-ANNO-TABL'); g(66, 1); g(10, 0); g(20, 0); g(30, 0); g(70, 1);
    for (const [a, b] of [[x, y], [x + w, y], [x + w, y + h], [x, y + h]]) { g(0, 'VERTEX'); g(8, 'G-ANNO-TABL'); g(10, n(a)); g(20, n(Y(b))); g(30, 0); }
    g(0, 'SEQEND'); g(8, 'G-ANNO-TABL');
  }
  for (const [x, y, s, size] of T.texts) { g(0, 'TEXT'); g(8, 'G-ANNO-TEXT'); g(10, n(x)); g(20, n(Y(y))); g(30, 0); g(40, n(size * 0.72)); g(1, dxfText(say(s, st))); }
  if (marksOn(d, 'dev').length) writeMarks(g, { S, d, view: 'dev', sheet: R.map.marks, X: p => [p[0], Y(p[1])], k: { paper: 1, site: 1 }, turn: 0, n, st });
  g(0, 'ENDSEC'); g(0, 'EOF');
  return out.join('\r\n') + '\r\n';
}

/* A layer's status at its end, as the US National CAD Standard writes it (E existing to remain,
   D existing to demolish, F future; new work takes none), so a drafter can freeze each */
let stat = null;
const FIELD = { ex: ['-E', 8], fu: ['-F', 5], rm: ['-D', 1] };
const withStatus = (l, o) => { const s = stat && stat.any && o ? FIELD[stat.get(o)] : null; return s ? [l[0] + s[0], s[1]] : l; };
const layerOf = s => withStatus(baseLayer(s), s.o);
function baseLayer(s) {
  const hidden = hiddenLayer(s);
  if (hidden) return hidden;
  if (s.L === 'bus' && s.cls === 'cond') return LAYER.bus;
  if (s.L === 'tl') return s.cls === 'cable' ? LAYER.cable : LAYER.tl;   // the line and towers outside the fence
  return LAYER[s.cls] || LAYER.eq;
}
