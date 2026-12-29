/* What the designer draws on the sheets over the design itself: dimensions, levels, coordinates and
   leader notes, and free drafting (lines, shapes, symbols, text) that is no part of the design.

   A mark { id, v, k, p, … } belongs to one sheet (v: 'plan', 'sld', 'sec:b3', 'side:y1', 'cut:c2',
   'dev') and stands on points of what that sheet draws: the plan's in the site's own grid (E, N), a
   section's along it and up, the single line diagram's in the diagram's units, the register's in
   paper millimetres. Nothing here is a number that can disagree with the drawing: a dimension, an
   angle, a level or a coordinate holds only the points it is taken between, and its figure is
   measured from them each time the sheet is drawn.

   A point is [x, y], or, picked on something the design holds, [x, y, owner, ax, dx, ay, dy]: ax and
   ay say which side of the owner's outline it goes by (0 the low one, 0.5 the middle, 1 the high one)
   and dx, dy how far off that side it is, in the owner's own directions. So a dimension follows the
   plant it was taken to as that moves, turns or grows. x and y are where it last stood, for the
   point to keep once its owner is gone. */

export const isModelView = v => v === 'plan' || /^(sec|side|cut):/.test(v);
export const isElevView = v => /^(sec|side|cut):/.test(v);

/* n: how many points a click each sets (Infinity: until the reader ends it); off: a last click that
   says where the figure or the words stand, in paper mm from the last point */
export const MARKS = {
  dim: { name: 'Dimension', grp: 'dim', n: 2, off: 1, on: isModelView, tip: 'Follows the plant it is taken to.' },
  ang: { name: 'Angle', grp: 'dim', n: 3, off: 1, on: isModelView },
  lvl: { name: 'Level', grp: 'dim', n: 1, off: 1, on: isElevView, tip: 'Above finished ground level.' },
  xy: { name: 'Coordinates', grp: 'dim', n: 1, off: 1, on: v => v === 'plan', tip: 'On the site grid.' },
  lead: { name: 'Leader note', grp: 'dim', n: 1, off: 1, words: true, on: () => true },
  text: { name: 'Text', grp: 'draw', n: 1, words: true, on: () => true },
  line: { name: 'Line', grp: 'draw', n: Infinity, min: 2, on: () => true },
  rect: { name: 'Rectangle', grp: 'draw', n: 2, on: () => true },
  circ: { name: 'Circle', grp: 'draw', n: 2, on: () => true },
  arc: { name: 'Arc', grp: 'draw', n: 3, on: () => true },
  cloud: { name: 'Revision cloud', grp: 'draw', n: 2, on: () => true },
  sym: { name: 'Symbol', grp: 'draw', n: 1, on: () => true },
};
export const PENS = [[0.18, 'Fine, 0.18 mm'], [0.25, 'Thin, 0.25 mm'], [0.35, 'Medium, 0.35 mm'], [0.5, 'Thick, 0.5 mm'], [0.7, 'Extra thick, 0.7 mm']];
export const DASHES = { solid: null, dash: [3, 1.2], chain: [8, 1.5, 1.5, 1.5], dot: [0.5, 1.1] };
export const DASH_NAMES = [['solid', 'Solid'], ['dash', 'Dashed'], ['chain', 'Chain'], ['dot', 'Dotted']];
export const INKS = { ink: ['Black', '#111111', 7], grey: ['Grey', '#7a7a7a', 8], red: ['Red', '#c6382f', 1], blue: ['Blue', '#1d4fa3', 5], green: ['Green', '#1f7f63', 3], amber: ['Amber', '#b45309', 30] };
export const FILLS = [['', 'None'], ['paper', 'Blank, hides what is under it'], ['shade', 'Shaded'], ['hatch', 'Hatched']];

/* The symbols, drawn in a unit square about their insertion point, x right and y up: 'l' a line
   through its points (closed by a 1 at the end), 'c' a circle [x, y, r], 'f' and 'cf' the same filled.
   m: its real width in metres, drawn to the sheet's scale; mm: its width on paper, whatever the scale;
   icon: how many of its pieces its button shows, for one too fine to read there whole. */
const PI = Math.PI, spokes = (n, r0, r1, a0 = 0) => Array.from({ length: n }, (_, i) => { const a = a0 + i * 2 * PI / n; return ['l', [r0 * Math.cos(a), r0 * Math.sin(a), r1 * Math.cos(a), r1 * Math.sin(a)]]; });
const ngon = (n, r, a0 = 0) => Array.from({ length: n }, (_, i) => { const a = a0 + i * 2 * PI / n; return [r * Math.cos(a), r * Math.sin(a)]; }).flat();
export const SYMBOLS = {
  flag: { name: 'Note flag', mm: 8, words: '1', d: [['l', ngon(6, 0.5), 1]] },
  rev: { name: 'Revision mark', mm: 8, words: 'A', d: [['l', [-0.5, -0.36, 0.5, -0.36, 0, 0.5], 1]], ty: -0.1 },
  detail: { name: 'Detail bubble', mm: 12, words: '1', d: [['c', [0, 0, 0.5]], ['l', [-0.5, 0, 0.5, 0]]], ty: 0.23 },
  arrow: { name: 'Direction arrow', mm: 14, d: [['l', [-0.5, 0, 0.3, 0]], ['f', [0.5, 0, 0.24, 0.1, 0.24, -0.1]]] },
  fall: { name: 'Fall of the ground', mm: 14, d: [['l', [-0.5, 0, 0.5, 0]], ['l', [0.3, 0.1, 0.5, 0, 0.3, -0.1]], ['l', [-0.5, -0.09, -0.5, 0.09]]] },
  centre: { name: 'Centre mark', mm: 8, d: [['l', [-0.5, 0, 0.5, 0]], ['l', [0, -0.5, 0, 0.5]]] },
  brk: { name: 'Break line', mm: 16, d: [['l', [-0.5, 0, -0.12, 0, -0.05, 0.16, 0.05, -0.16, 0.12, 0, 0.5, 0]]] },
  bm: { name: 'Survey mark', mm: 5, plan: 1, d: [['l', [-0.5, -0.29, 0.5, -0.29, 0, 0.58], 1], ['cf', [0, 0, 0.09]]] },
  bore: { name: 'Borehole', mm: 6, plan: 1, d: [['c', [0, 0, 0.5]], ['f', [0, 0, ...Array.from({ length: 7 }, (_, i) => [0.5 * Math.cos(i * PI / 12), 0.5 * Math.sin(i * PI / 12)]).flat()]], ['f', [0, 0, ...Array.from({ length: 7 }, (_, i) => [-0.5 * Math.cos(i * PI / 12), -0.5 * Math.sin(i * PI / 12)]).flat()]]] },
  pit: { name: 'Test pit', mm: 6, plan: 1, d: [['l', [-0.5, -0.3, 0.5, -0.3, 0.5, 0.3, -0.5, 0.3], 1], ['f', [-0.5, -0.3, 0.5, 0.3, -0.5, 0.3]]] },
  pole: { name: 'Pole by others', mm: 4, plan: 1, d: [['c', [0, 0, 0.5]], ['cf', [0, 0, 0.16]]] },
  pit2: { name: 'Manhole', m: 1.2, d: [['c', [0, 0, 0.5]], ['c', [0, 0, 0.36]]] },
  tree: { name: 'Tree', m: 6, plan: true, d: [['c', [0, 0, 0.5]], ['cf', [0, 0, 0.03]], ...spokes(9, 0.12, 0.44, 0.2)] },
  car: { name: 'Car', m: 4.7, plan: true, d: [['l', [-0.5, -0.17, -0.47, -0.2, 0.44, -0.2, 0.5, -0.14, 0.5, 0.14, 0.44, 0.2, -0.47, 0.2, -0.5, 0.17], 1], ['l', [0.17, -0.17, 0.24, -0.14, 0.24, 0.14, 0.17, 0.17], 1], ['l', [-0.3, -0.15, -0.36, -0.13, -0.36, 0.13, -0.3, 0.15], 1]] },
  truck: { name: 'Truck', m: 12, plan: true, d: [['l', [-0.5, -0.104, 0.3, -0.104, 0.3, 0.104, -0.5, 0.104], 1], ['l', [0.33, -0.1, 0.5, -0.1, 0.5, 0.1, 0.33, 0.1], 1], ['l', [0.45, -0.09, 0.45, 0.09]]] },
  // (a tractor and its skeletal 40 ft trailer, nothing on it: rails, cross members and the bolsters a container locks to)
  ctruck: { name: 'Container truck', m: 16.1, plan: true, icon: 5, d: [['l', [0.37, -0.078, 0.5, -0.078, 0.5, 0.078, 0.37, 0.078], 1], ['l', [0.466, -0.07, 0.466, 0.07]], ['l', [0.37, -0.029, 0.258, -0.029]], ['l', [0.37, 0.029, 0.258, 0.029]], ['l', [-0.5, -0.078, 0.258, -0.078, 0.258, 0.078, -0.5, 0.078], 1], ['l', [0.258, -0.029, -0.5, -0.029]], ['l', [0.258, 0.029, -0.5, 0.029]], ['l', [0.244, -0.078, 0.244, 0.078]], ['l', [-0.122, -0.078, -0.122, 0.078]], ['l', [-0.486, -0.078, -0.486, 0.078]], ['l', [0.112, -0.029, 0.112, 0.029]], ['l', [-0.012, -0.029, -0.012, 0.029]], ['l', [-0.242, -0.029, -0.242, 0.029]], ['l', [-0.366, -0.029, -0.366, 0.029]]] },
  man: { name: 'Person', m: 1.75, elev: true, d: [['c', [0, 0.93, 0.07]], ['l', [0, 0.86, 0, 0.48]], ['l', [-0.12, 0, 0, 0.48, 0.12, 0]], ['l', [-0.17, 0.5, -0.1, 0.8, 0.1, 0.8, 0.17, 0.5]]] },
};
export const symbolsFor = v => Object.keys(SYMBOLS).filter(k => (!SYMBOLS[k].plan || v === 'plan') && (!SYMBOLS[k].elev || isElevView(v)) && (!SYMBOLS[k].m || isModelView(v)));

/* ---- Reading and keeping -------------------------------------------------------------------- */
const R3 = v => Math.round(v * 1000) / 1000;
const fin = v => v !== null && v !== '' && isFinite(+v);
function cleanPt(q) {
  if (!Array.isArray(q) || !fin(q[0]) || !fin(q[1])) return null;
  const p = [R3(+q[0]), R3(+q[1])];
  if (typeof q[2] === 'string' && [3, 4, 5, 6].every(i => fin(q[i]))) p.push(q[2], [0, 0.5, 1].includes(+q[3]) ? +q[3] : 0, R3(+q[4]), [0, 0.5, 1].includes(+q[5]) ? +q[5] : 0, R3(+q[6]));
  return p;
}
const HEIGHTS = ['note', 'head', 'title'];
export function cleanMark(m) {
  const K = m && MARKS[m.k];
  if (!K || typeof m.v !== 'string' || !Array.isArray(m.p)) return null;
  const p = m.p.map(cleanPt);
  if (p.some(q => !q) || p.length < (K.min || K.n) || (K.n !== Infinity && p.length !== K.n)) return null;
  const o = { id: String(m.id || ''), v: m.v, k: m.k, p: p.slice(0, 500) };
  if (K.off) {
    if (m.k === 'dim' || m.k === 'ang') o.off = fin(m.off) ? Math.max(-400, Math.min(400, R3(+m.off))) : 10;
    else o.off = Array.isArray(m.off) && fin(m.off[0]) && fin(m.off[1]) ? [R3(+m.off[0]), R3(+m.off[1])] : [10, -8];
  }
  if (m.k === 'dim' && (m.m === 'h' || m.m === 'v')) o.m = m.m;
  if (typeof m.s === 'string') o.s = m.s.slice(0, 2000);
  if (K.words && !o.s) o.s = 'Text';
  if (HEIGHTS.includes(m.h) && m.h !== 'note') o.h = m.h;
  if (['middle', 'end'].includes(m.al)) o.al = m.al;
  if (fin(m.rot) && +m.rot % 360) o.rot = R3(((+m.rot % 360) + 360) % 360);
  if (m.box === true) o.box = true;
  if (m.k === 'line' && m.close === true && p.length > 2) o.close = true;
  if (m.ar === 1 || m.ar === 2) o.ar = m.ar;
  if (FILLS.some(f => f[0] && f[0] === m.fill)) o.fill = m.fill;
  if (PENS.some(w => w[0] === +m.w)) o.w = +m.w;
  if (m.t && DASHES[m.t]) o.t = m.t;
  if (INKS[m.c] && m.c !== 'ink') o.c = m.c;
  if (m.k === 'sym') { o.sym = SYMBOLS[m.sym] ? m.sym : 'flag'; if (fin(m.size) && +m.size > 0) o.size = Math.min(200, +m.size); }
  return o;
}
// The marks of a design read back; those of a sheet that is gone go with it
export function cleanMarks(list, views) {
  return (Array.isArray(list) ? list : []).map(cleanMark).filter(m => m && m.id && (!views || views(m.v)));
}
export const marksOn = (d, v) => (d.marks || []).filter(m => m.v === v);

/* ---- Where a point stands ------------------------------------------------------------------- */
const gridOf = (d, v) => v === 'plan' ? [d.site.e0 || 0, d.site.n0 || 0] : [0, 0];
const yawOf = (S, v, id) => {
  if (v !== 'plan') return 0;
  const e = S.els[id] || S.bays.find(b => b.id === id);
  if (e) return e.F.yaw;
  if (S.items[id]) return S.items[id].yaw || 0;
  const y = S.yards.find(q => q.id === id || q.buses.some(b => b.id === id));
  return y ? y.yard.rot * PI / 180 : 0;
};
// The outline of each owner's shapes on a sheet, in the owner's own directions: worked out once a drawing
const IX = new WeakMap();
function ownerBox(S, shapes, v, id) {
  let ix = IX.get(shapes);
  if (!ix) {
    IX.set(shapes, ix = { by: new Map(), box: new Map() });
    for (const s of shapes) if (s.o && !s.hid) { let l = ix.by.get(s.o); if (!l) ix.by.set(s.o, l = []); l.push(s); }
  }
  if (ix.box.has(id)) return ix.box.get(id);
  const L = ix.by.get(id);
  let B = null;
  if (L) {
    const a = yawOf(S, v, id), cs = Math.cos(a), sn = Math.sin(a);
    B = { cs, sn, x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
    const add = (p, r) => { const x = p[0] * cs + p[1] * sn, y = p[1] * cs - p[0] * sn; if (x - r < B.x0) B.x0 = x - r; if (y - r < B.y0) B.y0 = y - r; if (x + r > B.x1) B.x1 = x + r; if (y + r > B.y1) B.y1 = y + r; };
    for (const s of L) { if (s.pts) for (const p of s.pts) add(p, 0); else if (s.c) add(s.c, s.r || 0); }
    if (!isFinite(B.x0)) B = null;
  }
  ix.box.set(id, B);
  return B;
}
const ref = (lo, hi, a) => lo + (hi - lo) * a;
// A mark's point on the sheet it belongs to (site metres on the plan, not the grid's)
export function placeOf(S, d, shapes, v, q) {
  if (q[2]) {
    const B = ownerBox(S, shapes, v, q[2]);
    if (B) { const x = ref(B.x0, B.x1, q[3]) + q[4], y = ref(B.y0, B.y1, q[5]) + q[6]; return [x * B.cs - y * B.sn, x * B.sn + y * B.cs]; }
  }
  const g = gridOf(d, v);
  return [q[0] - g[0], q[1] - g[1]];
}
// A point made of a place on the sheet, tied to owner id where it is on one
export function pointAt(S, d, shapes, v, p, id) {
  const g = gridOf(d, v), q = [R3(p[0] + g[0]), R3(p[1] + g[1])], B = id ? ownerBox(S, shapes, v, id) : null;
  if (!B) return q;
  const x = p[0] * B.cs + p[1] * B.sn, y = p[1] * B.cs - p[0] * B.sn;
  const side = (lo, hi, t) => { const c = [0, 0.5, 1].map(a => [Math.abs(t - ref(lo, hi, a)), a]).sort((m, n) => m[0] - n[0] || (m[1] === 0.5 ? -1 : 1))[0][1]; return [c, R3(t - ref(lo, hi, c))]; };
  return q.concat([id], side(B.x0, B.x1, x), side(B.y0, B.y1, y));
}
/* The nearest thing to take a point to: a corner or an end first, then a centre, then the middle of a
   side, within tol of m. { p, o, kind } */
export function snapAt(shapes, m, tol, extra = []) {
  let best = null;
  const at = (p, o, kind, w) => { const e = Math.hypot(p[0] - m[0], p[1] - m[1]); if (e <= tol && (!best || e * w < best.e)) best = { e: e * w, p: [p[0], p[1]], o, kind }; };
  for (const s of shapes.concat(extra)) {
    if (s.hid || s.t === 'tx' || s.t === 'pk') continue;
    if (s.pts) {
      const n = s.pts.length, shut = s.t === 'poly' && !s.open || s.t === 'pg';
      for (let i = 0; i < n; i++) {
        const a = s.pts[i];
        at(a, s.o, 'corner', 1);
        if (i + 1 < n || shut) { const b = s.pts[(i + 1) % n]; at([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], s.o, 'middle', 1.6); }
      }
    } else if (s.c) { at(s.c, s.o, 'centre', 1); if (s.r > tol / 3) for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) at([s.c[0] + x * s.r, s.c[1] + y * s.r], s.o, 'edge', 1.3); }
  }
  return best;
}
// The points of marks whose owners a change takes away are set down where they last stood
// S0, d0: the design before and its layout; has(id): whether the changed design d holds it still
export function letGo(S0, d0, d, has, shapesOf) {
  let n = 0;
  for (const m of d.marks || []) {
    const m0 = (d0.marks || []).find(q => q.id === m.id);
    if (!m0) continue;
    for (let i = 0; i < m.p.length; i++) {
      const q = m.p[i];
      if (!q[2] || !m0.p[i] || q[2] !== m0.p[i][2]) continue;
      if (q[2] === 'site' || has(q[2])) continue;
      const sh = shapesOf(m.v);
      if (sh) { const p = placeOf(S0, d0, sh, m.v, m0.p[i]), g = gridOf(d0, m.v); q[0] = R3(p[0] + g[0]); q[1] = R3(p[1] + g[1]); }
      q.length = 2; n++;
    }
  }
  return n;
}

/* ---- What a mark measures ------------------------------------------------------------------- */
// The figure of a dimension (m), an angle (degrees), a level (m above FGL) or a coordinate ([E, N])
export function measure(S, d, shapes, m) {
  const P = m.p.map(q => placeOf(S, d, shapes, m.v, q));
  if (m.k === 'dim') { const dx = P[1][0] - P[0][0], dy = P[1][1] - P[0][1]; return m.m === 'h' ? Math.abs(dx) : m.m === 'v' ? Math.abs(dy) : Math.hypot(dx, dy); }
  if (m.k === 'ang') { const a = Math.atan2(P[0][1] - P[1][1], P[0][0] - P[1][0]), b = Math.atan2(P[2][1] - P[1][1], P[2][0] - P[1][0]); const t = Math.abs(a - b) * 180 / PI; return t > 180 ? 360 - t : t; }
  if (m.k === 'lvl') return P[0][1];
  if (m.k === 'xy') { const g = gridOf(d, m.v); return [P[0][0] + g[0], P[0][1] + g[1]]; }
  if (m.k === 'line') { let L = 0; for (let i = 0; i + 1 < P.length; i++) L += Math.hypot(P[i + 1][0] - P[i][0], P[i + 1][1] - P[i][1]); return L; }
  return null;
}

/* ---- Drawing --------------------------------------------------------------------------------
   Each mark as pieces on paper (mm, y down): { t: 'pl', pts, shut, fill } a line, { t: 'c', c, r } a
   circle, { t: 'ar', p, u } an arrowhead at p pointing into the line along u, { t: 'tx', x, y, s, fs,
   an, rot, b } words, { t: 'dim', … } a dimension and { t: 'lvl', … } a level mark, which the sheet
   draws the way it draws its own. The screen, the printed sheet and the DXF all draw from these. */
function circle3(a, b, c) {
  const D = 2 * (a[0] * (b[1] - c[1]) + b[0] * (c[1] - a[1]) + c[0] * (a[1] - b[1]));
  if (Math.abs(D) < 1e-6) return null;
  const q = p => p[0] * p[0] + p[1] * p[1];
  const o = [(q(a) * (b[1] - c[1]) + q(b) * (c[1] - a[1]) + q(c) * (a[1] - b[1])) / D, (q(a) * (c[0] - b[0]) + q(b) * (a[0] - c[0]) + q(c) * (b[0] - a[0])) / D];
  return { o, r: Math.hypot(a[0] - o[0], a[1] - o[1]) };
}
function arcPts(o, r, a0, a1) { const n = Math.max(6, Math.ceil(Math.abs(a1 - a0) / 0.09)), out = []; for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; out.push([o[0] + r * Math.cos(a), o[1] + r * Math.sin(a)]); } return out; }
const TAU = 2 * PI, norm = a => ((a % TAU) + TAU) % TAU;
// The loops of a revision cloud round a box, each about 7 mm across, bulging outwards
function cloudPts(a, b) {
  const x0 = Math.min(a[0], b[0]), x1 = Math.max(a[0], b[0]), y0 = Math.min(a[1], b[1]), y1 = Math.max(a[1], b[1]), out = [];
  const c = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  for (let i = 0; i < 4; i++) {
    const p = c[i], q = c[(i + 1) % 4], L = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.max(1, Math.round(L / 7)), u = [(q[0] - p[0]) / (L || 1), (q[1] - p[1]) / (L || 1)], r = L / n / 2;
    for (let j = 0; j < n; j++) { const m = [p[0] + u[0] * r * (2 * j + 1), p[1] + u[1] * r * (2 * j + 1)], a0 = Math.atan2(-u[1], -u[0]); for (let s = 0; s < 8; s++) { const t = a0 + PI * s / 8; out.push([m[0] + r * Math.cos(t), m[1] + r * Math.sin(t)]); } }
  }
  return out;
}
const wordsOf = s => String(s || '').split('\n');
/* K: the sheet's own figures and lettering { T, tw, len, en } */
export function piecesOf(S, d, shapes, map, m, K) {
  const P = m.p.map(q => { const p = placeOf(S, d, shapes, m.v, q); return map.toPaper(p[0], p[1]); }), T = K.T, out = [], fs = T[m.h || 'note'], hc = T.h[m.h || 'note'];
  if (P.some(p => !isFinite(p[0]) || !isFinite(p[1]))) return out;
  const block = (x, y, an, rot = 0) => wordsOf(m.s).forEach((s, i) => { const o = { t: 'tx', x, y: y + i * 1.6 * hc, s, fs, an, b: m.h === 'head' || m.h === 'title' }; if (rot) { o.rot = rot; o.ax = x; o.ay = y; } out.push(o); });
  const frame = (x, y, an) => { const L = wordsOf(m.s), w = Math.max(...L.map(s => K.tw(s, fs, m.h === 'head' || m.h === 'title'))) + 3, h = L.length * 1.6 * hc - 0.6 * hc + 3, x0 = an === 'middle' ? x - w / 2 : an === 'end' ? x - w + 1.5 : x - 1.5; return { x0, y0: y - hc - 1.5, w, h }; };
  if (m.k === 'dim') {
    const v = measure(S, d, shapes, m), dir = map.dPaper(m.m === 'v' ? 0 : 1, m.m === 'v' ? 1 : 0);
    let a = P[0], b = P[1], u = m.m ? dir : [b[0] - a[0], b[1] - a[1]];
    const L = Math.hypot(u[0], u[1]);
    if (L < 1e-9) return out;
    u = [u[0] / L, u[1] / L];
    if ((b[0] - a[0]) * u[0] + (b[1] - a[1]) * u[1] < 0) { [a, b] = [b, a]; }
    const n = [u[1], -u[0]], A = [a[0] + n[0] * m.off, a[1] + n[1] * m.off], t = (b[0] - a[0]) * u[0] + (b[1] - a[1]) * u[1], B = [A[0] + u[0] * t, A[1] + u[1] * t];
    out.push({ t: 'dim', a, b, A, B, v, s: K.len(v) + (m.s ? ' ' + m.s : '') });
  } else if (m.k === 'ang') {
    const o = P[1], r = Math.max(4, Math.abs(m.off)), a0 = Math.atan2(P[0][1] - o[1], P[0][0] - o[0]), a1 = Math.atan2(P[2][1] - o[1], P[2][0] - o[0]);
    let sw = norm(a1 - a0); if (sw > PI) sw -= TAU;
    const reach = (p, a) => { const L = Math.hypot(p[0] - o[0], p[1] - o[1]); if (L < r + 1.5) out.push({ t: 'pl', pts: [[o[0] + (L + 1) * Math.cos(a), o[1] + (L + 1) * Math.sin(a)], [o[0] + (r + 1.5) * Math.cos(a), o[1] + (r + 1.5) * Math.sin(a)]], thin: true }); };
    reach(P[0], a0); reach(P[2], a0 + sw);
    out.push({ t: 'pl', pts: arcPts(o, r, a0, a0 + sw), thin: true });
    const g = Math.sign(sw) || 1, end = (a, s) => ({ t: 'ar', p: [o[0] + r * Math.cos(a), o[1] + r * Math.sin(a)], u: [-Math.sin(a) * s, Math.cos(a) * s], thin: true });
    out.push(end(a0, g), end(a0 + sw, -g));
    const am = a0 + sw / 2, rt = r + 1 + 0.6 * hc + Math.abs(Math.cos(am)) * hc;
    out.push({ t: 'tx', x: o[0] + rt * Math.cos(am), y: o[1] + rt * Math.sin(am) + hc / 2, s: measure(S, d, shapes, m).toFixed(1) + '°' + (m.s ? ' ' + m.s : ''), fs, an: Math.cos(am) > 0.3 ? 'start' : Math.cos(am) < -0.3 ? 'end' : 'middle' });
  } else if (m.k === 'lvl') {
    const p = P[0], x = p[0] + m.off[0], g = Math.sign(m.off[0]) || 1;
    out.push({ t: 'pl', pts: [[p[0] + g, p[1]], [x - g * (0.65 * hc + 1), p[1]]], thin: true }, { t: 'lvl', x, y: p[1], v: measure(S, d, shapes, m), s: m.s || '' });
  } else if (m.k === 'xy') {
    const [e, n] = measure(S, d, shapes, m), p = P[0], q = [p[0] + m.off[0], p[1] + m.off[1]], g = m.off[0] < 0 ? -1 : 1, L = ['E ' + e.toFixed(3), 'N ' + n.toFixed(3)].concat(m.s ? [m.s] : []), w = Math.max(...L.map(s => K.tw(s, fs)));
    out.push({ t: 'pl', pts: [[p[0] - 1.6, p[1]], [p[0] + 1.6, p[1]]], thin: true }, { t: 'pl', pts: [[p[0], p[1] - 1.6], [p[0], p[1] + 1.6]], thin: true }, { t: 'pl', pts: [p, q, [q[0] + g * (w + 1), q[1]]], thin: true });
    L.forEach((s, i) => out.push({ t: 'tx', x: q[0] + g * 0.8, y: i ? q[1] + i * 1.6 * hc - 0.2 * hc : q[1] - 0.8, s, fs, an: g < 0 ? 'end' : 'start', fig: true }));
  } else if (m.k === 'lead') {
    const p = P[0], q = [p[0] + m.off[0], p[1] + m.off[1]], g = m.off[0] < 0 ? -1 : 1, e = [q[0] + g * 3, q[1]], an = g < 0 ? 'end' : 'start', L = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (L > 1) out.push({ t: 'pl', pts: [p, q, e], thin: true }, { t: 'ar', p, u: [(q[0] - p[0]) / L, (q[1] - p[1]) / L], thin: true });
    const y = e[1] + hc / 2, x = e[0] + g * (m.box ? 1.5 : 0.8);
    if (m.box) { const f = frame(x, y, an); out.push({ t: 'pl', pts: [[f.x0, f.y0], [f.x0 + f.w, f.y0], [f.x0 + f.w, f.y0 + f.h], [f.x0, f.y0 + f.h]], shut: true, fill: 'paper' }); }
    block(x, y, an);
  } else if (m.k === 'text') {
    const an = m.al || 'start';
    if (m.box) { const f = frame(P[0][0], P[0][1], an); out.push({ t: 'pl', pts: turned([[f.x0, f.y0], [f.x0 + f.w, f.y0], [f.x0 + f.w, f.y0 + f.h], [f.x0, f.y0 + f.h]], P[0], -(m.rot || 0)), shut: true, fill: 'paper' }); }
    block(P[0][0], P[0][1], an, -(m.rot || 0));
  } else if (m.k === 'line') {
    out.push({ t: 'pl', pts: P, shut: !!m.close, fill: m.close ? m.fill : '' });
    const end = (p, q) => { const L = Math.hypot(q[0] - p[0], q[1] - p[1]); if (L > 0.5) out.push({ t: 'ar', p, u: [(q[0] - p[0]) / L, (q[1] - p[1]) / L] }); };
    if (m.ar && !m.close) { end(P[P.length - 1], P[P.length - 2]); if (m.ar === 2) end(P[0], P[1]); }
  } else if (m.k === 'rect') out.push({ t: 'pl', pts: [P[0], [P[1][0], P[0][1]], P[1], [P[0][0], P[1][1]]], shut: true, fill: m.fill });
  else if (m.k === 'circ') out.push({ t: 'c', c: P[0], r: Math.hypot(P[1][0] - P[0][0], P[1][1] - P[0][1]), fill: m.fill });
  else if (m.k === 'arc') {
    const C = circle3(P[0], P[1], P[2]);
    if (!C || C.r > 1e5) out.push({ t: 'pl', pts: [P[0], P[2]] });
    else {
      const a = P.map(p => Math.atan2(p[1] - C.o[1], p[0] - C.o[0])), fwd = norm(a[2] - a[0]), mid = norm(a[1] - a[0]);
      out.push({ t: 'pl', pts: arcPts(C.o, C.r, a[0], a[0] + (mid <= fwd ? fwd : fwd - TAU)) });
    }
  } else if (m.k === 'cloud') {
    out.push({ t: 'pl', pts: cloudPts(P[0], P[1]), shut: true, fill: m.fill });
    if (m.s) block(Math.max(P[0][0], P[1][0]) + 5, Math.min(P[0][1], P[1][1]) + hc, 'start');
  } else if (m.k === 'sym') {
    const Y = SYMBOLS[m.sym], w = Y.m ? (m.size || Y.m) * map.k : m.size || Y.mm, a = (m.rot || 0) * PI / 180 + (map.rot && Y.m ? PI / 2 : 0), cs = Math.cos(a), sn = Math.sin(a);
    const at = (x, y) => [P[0][0] + w * (x * cs - y * sn), P[0][1] - w * (x * sn + y * cs)], pts = l => { const o = []; for (let i = 0; i < l.length; i += 2) o.push(at(l[i], l[i + 1])); return o; };
    for (const [k, l, shut] of Y.d) {
      if (k === 'l') out.push({ t: 'pl', pts: pts(l), shut: !!shut, fill: shut ? 'paper' : '' });
      else if (k === 'f') out.push({ t: 'pl', pts: pts(l), shut: true, fill: 'full' });
      else out.push({ t: 'c', c: at(l[0], l[1]), r: l[2] * w, fill: k === 'cf' ? 'full' : 'paper' });
    }
    if (Y.words) { const s = m.s || Y.words, f = Math.min(T.note, w * 0.5), c = at(0, Y.ty || 0); out.push({ t: 'tx', x: c[0], y: c[1] + f * 0.35, s, fs: f, an: 'middle', b: true }); }
  }
  return out;
}
function turned(pts, o, deg) { if (!deg) return pts; const a = deg * PI / 180, cs = Math.cos(a), sn = Math.sin(a); return pts.map(p => { const x = p[0] - o[0], y = p[1] - o[1]; return [o[0] + x * cs - y * sn, o[1] + x * sn + y * cs]; }); }

const f2 = v => (Math.round(v * 100) / 100).toString();
/* The marks of a sheet as SVG. K also has the sheet's drawing of words, dimensions, arrowheads and
   levels: { text, dim, terminator, level, pen }. */
export function marksSvg(S, d, shapes, map, view, K) {
  const out = [];
  for (const m of marksOn(d, view)) out.push(markSvg(S, d, shapes, map, m, K));
  return out.length ? '<g class="sd-marks">' + out.join('') + '</g>' : '';
}
export function markSvg(S, d, shapes, map, m, K) {
  let L;
  try { L = piecesOf(S, d, shapes, map, m, K); } catch (e) { return ''; }
  const o = [], hit = [], heavy = m.k === 'cloud' ? 0.5 : 0.25, da = DASHES[m.t || 'solid'];
  const sty = q => { const w = q.thin && !m.w ? 0.18 : m.w || heavy, dash = da && !q.thin ? da : null; return K.print ? ' stroke-width="' + K.pen(w) + '"' + (dash ? ' stroke-dasharray="' + dash.join(' ') + '"' : '') : ' style="stroke-width:' + f2(w * 2.9) + 'px' + (dash ? ';stroke-dasharray:' + dash.map(v => f2(v * 2.9)).join(' ') : '') + '"'; };
  const fill = f => f === 'full' ? ' sd-mk-full' : f === 'paper' ? ' sd-mk-paper' : f === 'shade' ? ' sd-mk-shade' : f === 'hatch' ? ' sd-mk-hatch' : '';
  for (const q of L) {
    if (q.t === 'pl') {
      const D = 'M' + q.pts.map(p => f2(p[0]) + ' ' + f2(p[1])).join('L') + (q.shut ? 'Z' : '');
      o.push('<path class="sd-mk' + fill(q.fill) + '"' + sty(q) + ' d="' + D + '"/>'); hit.push(D);
    } else if (q.t === 'c') { o.push('<circle class="sd-mk' + fill(q.fill) + '"' + sty(q) + ' cx="' + f2(q.c[0]) + '" cy="' + f2(q.c[1]) + '" r="' + f2(q.r) + '"/>'); hit.push('M' + f2(q.c[0] - q.r) + ' ' + f2(q.c[1]) + 'a' + f2(q.r) + ' ' + f2(q.r) + ' 0 1 0 ' + f2(2 * q.r) + ' 0a' + f2(q.r) + ' ' + f2(q.r) + ' 0 1 0 ' + f2(-2 * q.r) + ' 0'); }
    else if (q.t === 'ar') o.push(K.terminator(q.p, q.u[0], q.u[1], Math.max(2.5, K.T.h.note)));
    else if (q.t === 'dim') { o.push(K.dim(q)); hit.push('M' + f2(q.A[0]) + ' ' + f2(q.A[1]) + 'L' + f2(q.B[0]) + ' ' + f2(q.B[1])); }
    else if (q.t === 'lvl') o.push(K.level(q.x, q.y, q.v, q.s));
    else if (q.s) { const t = K.text(q.x, q.y, q.s, 'sd-t sd-mkt' + (q.b ? ' sd-b' : ''), q.an, q.fs, q.fig); o.push(q.rot ? '<g transform="rotate(' + f2(q.rot) + ' ' + f2(q.ax) + ' ' + f2(q.ay) + ')">' + t + '</g>' : t); }
  }
  // (a thin line is picked up by a wide band over it that is not drawn)
  const band = K.print || !hit.length ? '' : '<path class="sd-mkhit" d="' + hit.join('') + '"/>';
  return '<g class="sd-mkg' + (m.c ? ' sd-mk-' + m.c : '') + '"' + (K.print ? '' : ' data-o="' + m.id + '"') + '>' + band + o.join('') + '</g>';
}
