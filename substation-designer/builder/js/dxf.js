/* DXF for CAD: a view as layered outlines in model units (metres, $INSUNITS 6), plan in x-y and a
   section in x-z, written as R12 entities (POLYLINE, CIRCLE, TEXT, LINE) that every CAD program
   reads. Outlines only: the hidden parts of a section are drawn too, on their own layers, so a
   drafter can freeze what is behind. The single line diagram is written as it stands on the
   sheet, in paper millimetres ($INSUNITS 4). */

import { viewShapes, sldLaid } from './sheet.js';

// Layers named the way utility CAD standards do: discipline-type (E electrical, S structural,
// C civil, A architectural, G general annotation)
const LAYER = {
  eq: ['E-EQPT', 7], ins: ['E-EQPT-INSL', 30], st: ['S-STRC', 8], conc: ['S-FDN', 9], cond: ['E-COND', 5],
  cable: ['E-CABL', 34], thin: ['E-DETL', 252], fence: ['C-FENCE', 3], road: ['C-ROAD', 253], trench: ['C-TRNCH', 41],
  bld: ['A-BLDG', 2], wall: ['S-WALL', 1], stone: ['C-GRVL', 254], bus: ['E-BUS', 4], egrid: ['E-GRND', 3],
};
const caps = s => String(s).toUpperCase().replace(/(\d\s?)(KV|MM|KA|M)(?![A-Z0-9])/g, (m, a, u) => a + u.toLowerCase());

export function dxf(S, d, view) {
  if (view === 'sld') return sldDxf(S, d);
  const V = viewShapes(S, view, d);
  const out = [];
  const g = (c, v) => out.push(String(c), String(v));
  const layers = new Set(['G-ANNO-TEXT', 'C-SITE', 'G-ANNO-CLRN']);
  for (const s of V.shapes) layers.add(layerOf(s)[0]);
  // Header
  g(0, 'SECTION'); g(2, 'HEADER');
  g(9, '$ACADVER'); g(1, 'AC1009');
  g(9, '$INSUNITS'); g(70, 6);
  g(9, '$MEASUREMENT'); g(70, 1);
  g(0, 'ENDSEC');
  // Layers
  g(0, 'SECTION'); g(2, 'TABLES');
  g(0, 'TABLE'); g(2, 'LTYPE'); g(70, 1);
  g(0, 'LTYPE'); g(2, 'CONTINUOUS'); g(70, 0); g(3, 'Solid line'); g(72, 65); g(73, 0); g(40, 0);
  g(0, 'ENDTAB');
  g(0, 'TABLE'); g(2, 'LAYER'); g(70, layers.size);
  const col = { 'G-ANNO-TEXT': 7, 'C-SITE': 6, 'G-ANNO-CLRN': 30, 'S-FDN-HIDD': 9 };
  for (const L of layers) {
    const c = col[L] || (Object.values(LAYER).find(v => v[0] === L) || [L, 7])[1];
    g(0, 'LAYER'); g(2, L); g(70, 0); g(62, c); g(6, 'CONTINUOUS');
  }
  g(0, 'ENDTAB');
  g(0, 'ENDSEC');
  // Entities
  g(0, 'SECTION'); g(2, 'ENTITIES');
  const n = v => (Math.round(v * 10000) / 10000).toString();
  const poly = (pts, closed, layer) => {
    if (pts.length < 2) return;
    g(0, 'POLYLINE'); g(8, layer); g(66, 1); g(10, 0); g(20, 0); g(30, 0); g(70, closed ? 1 : 0);
    for (const p of pts) { g(0, 'VERTEX'); g(8, layer); g(10, n(p[0])); g(20, n(p[1])); g(30, 0); }
    g(0, 'SEQEND'); g(8, layer);
  };
  const circle = (c, r, layer) => { g(0, 'CIRCLE'); g(8, layer); g(10, n(c[0])); g(20, n(c[1])); g(30, 0); g(40, n(r)); };
  const text = (p, h, s, layer, rot = 0) => { g(0, 'TEXT'); g(8, layer); g(10, n(p[0])); g(20, n(p[1])); g(30, 0); g(40, n(h)); g(1, caps(s).replace(/[\r\n]+/g, ' ')); if (rot) g(50, n(rot)); };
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
    const xs = V.shapes.flatMap(s => s.pts ? s.pts.map(p => p[0]) : s.c ? [s.c[0]] : []);
    const x0 = Math.min(...xs) - 3, x1 = Math.max(...xs) + 3;
    g(0, 'LINE'); g(8, 'C-SITE'); g(10, n(x0)); g(20, 0); g(30, 0); g(11, n(x1)); g(21, 0); g(31, 0);
    if (V.kind === 'sec' && d.draw.clear !== false) {
      const H = V.bay.sf.H / 1000;
      g(0, 'LINE'); g(8, 'G-ANNO-CLRN'); g(10, n(x0)); g(20, n(H)); g(30, 0); g(11, n(x1)); g(21, n(H)); g(31, 0);
      text([x0, H + 0.15], 0.35, 'H = ' + H.toFixed(2) + ' m, minimum height of live parts', 'G-ANNO-CLRN');
      for (const R of V.bay.placed) text([R.el.x, 0.3 + Math.max(...R.term.flatMap(t => Object.values(t).map(v => v[2])), 1) + 0.8], 0.4, R.el.desig || R.defn.desig, 'G-ANNO-TEXT');
    }
  }
  g(0, 'ENDSEC');
  g(0, 'EOF');
  return out.join('\r\n') + '\r\n';
}

/* The single line diagram: its lines, circles and words, as on the sheet (y up from the sheet's
   bottom edge), on layers for busbars, conductors, cables, symbols and text. */
function sldDxf(S, d) {
  const L = sldLaid(S, d), k = L.k;
  const X = x => L.ox + x * k, Y = y => L.SH - (L.oy + y * k);
  const layerOfCls = c => /sd-bus/.test(c) ? 'E-BUS' : /sd-cond|sd-dot/.test(c) ? 'E-COND' : /sd-cable/.test(c) ? 'E-CABL' : /sd-future/.test(c) ? 'E-FUTR' : 'E-SYMB';
  const COL = { 'E-BUS': 5, 'E-COND': 5, 'E-CABL': 34, 'E-FUTR': 8, 'E-SYMB': 7, 'G-ANNO-TEXT': 7 };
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
      const layer = p.t === 'pg' ? 'E-SYMB' : layerOfCls(p.cls);
      g(0, 'POLYLINE'); g(8, layer); g(66, 1); g(10, 0); g(20, 0); g(30, 0); g(70, p.t === 'pg' ? 1 : 0);
      for (const q of p.pts) { g(0, 'VERTEX'); g(8, layer); g(10, n(X(q[0]))); g(20, n(Y(q[1]))); g(30, 0); }
      g(0, 'SEQEND'); g(8, layer);
    } else if (p.t === 'c') {
      g(0, 'CIRCLE'); g(8, layerOfCls(p.cls)); g(10, n(X(p.c[0]))); g(20, n(Y(p.c[1]))); g(30, 0); g(40, n(p.r * k));
    } else if (p.t === 'tx') {
      const h = p.size * k * 0.72, just = p.anchor === 'middle' ? 1 : p.anchor === 'end' ? 2 : 0;
      g(0, 'TEXT'); g(8, 'G-ANNO-TEXT'); g(10, n(X(p.x))); g(20, n(Y(p.y))); g(30, 0); g(40, n(h)); g(1, caps(p.s).replace(/[\r\n]+/g, ' '));
      if (just) { g(72, just); g(11, n(X(p.x))); g(21, n(Y(p.y))); g(31, 0); }
    }
  }
  g(0, 'ENDSEC'); g(0, 'EOF');
  return out.join('\r\n') + '\r\n';
}

function layerOf(s) {
  if (s.fdn) return ['S-FDN-HIDD', 9];
  if (s.L === 'bus' && s.cls === 'cond') return LAYER.bus;
  return LAYER[s.cls] || LAYER.eq;
}
