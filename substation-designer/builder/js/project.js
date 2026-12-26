/* Primitives to 2D shapes, for the plan (seen from above) and for an elevation or a section
   (seen from the side, along a horizontal direction). The drawing is filled in the paper colour
   and drawn far to near, so what is in front hides what is behind it, the way a draughtsman
   leaves hidden lines out.

   A shape: { t: 'poly' | 'circle' | 'line' | 'ring', pts | c+r, d (depth: drawn from the
   largest), o (owner), cls (drawing class), w (line width in metres, for conductors) }. An
   elevation's shapes also carry dl and dh, the depth range the primitive spans, so a section
   can tell what its cutting plane passes through from what lies beyond it.

   A primitive may name its own drawing class in dc (a kerb, a cover slab, a hidden edge),
   which wins over its material's; hid: 1 draws it as a hidden outline (ISO 128-20 dashed).

   A primitive is the same object from one layout to the next while nothing about it changed
   (keep.js), so what it projects to is worked out once and kept by it: its shapes on the plan,
   and in each of the last few directions a section or an elevation was looked at from. The plan's
   shapes are shared, never written to; an elevation's are handed out as copies, which sheet.js
   layers and trims. */

import { latMembers, insProfile } from './geo.js';

const MATCLS = {
  steel: 'st', conc: 'conc', gate: 'st', porc: 'ins', poly: 'ins', glass: 'ins',
  alu: 'eq', cab: 'eq', tank: 'eq', coil: 'eq', rad: 'eq',
  cond: 'cond', cable: 'cable', cu: 'thin', steelw: 'thin',
  fence: 'fence', road: 'road', trench: 'trench', bld: 'bld', roof: 'bld', door: 'bld', wall: 'wall', stone: 'stone', batt: 'eq',
  asph: 'rsf', base: 'stone', kerb: 'conc', tcov: 'conc', duct: 'cable', hdpe: 'cable', sand: 'stone', rdcl: 'cl', hid: 'future', sym: 'thin', egrid: 'egrid',
  galv: 'st', porcg: 'ins', paint: 'eq', paintd: 'eq', rubber: 'thin', warn: 'thin', gravel: 'stone', brass: 'thin', sign: 'thin',
};

/* view: { mode: 'plan' } or { mode: 'elev', o: [x, y], h: [hx, hy] (unit, to the right),
   dmin, dmax (depth window, metres from o along the depth direction) } */
export function project(prims, view) {
  const out = [];
  const plan = view.mode === 'plan';
  let H, Dp, keep;
  if (plan) {
    H = p => [p[0], p[1]];
    Dp = null;
  } else {
    const [hx, hy] = view.h, dx = -hy, dy = hx; // depth: to the left of h, away from the viewer
    const ox = view.o[0], oy = view.o[1];
    H = p => [(p[0] - ox) * hx + (p[1] - oy) * hy, p[2]];
    Dp = p => (p[0] - ox) * dx + (p[1] - oy) * dy;
    keep = (lo, hi) => !(hi < view.dmin || lo > view.dmax);
  }
  const seen = plan ? PLAN : fromHere(view);
  for (const q of prims) {
    if (q.only3d || (plan ? q.noPlan : q.planOnly)) continue;   // noPlan: above the plan's cut; planOnly: a plan symbol
    let e = seen.get(q);
    if (plan) {
      if (!e) seen.set(q, e = []), projPlan(q, baseOf(q), e);
      for (const s of e) out.push(s);
      continue;
    }
    if (!e) seen.set(q, e = { at: depthRange(q, Dp), sh: null });
    const [lo, hi] = e.at;
    if (!keep(lo, hi)) continue;
    if (!e.sh) {
      const base = baseOf(q), sh = e.sh = [];
      base.dl = lo; base.dh = hi;
      projElev(q, base, sh, H, Dp, (lo + hi) / 2, view);
      // A plinth standing on the ground has a pad under it, typical and drawn hidden (ISO 128-20),
      // in sections and elevations only
      const f = fdnOf(q);
      if (f) projElev(f, Object.assign({}, base, { hid: 1, fdn: 1 }), sh, H, Dp, (lo + hi) / 2, view);
    }
    for (const s of e.sh) out.push(Object.assign({}, s));
  }
  return out;
}
const PLAN = new WeakMap(), ELEV = new Map();
function baseOf(q) {
  const base = { o: q.o, cls: q.dc || MATCLS[q.m] || 'eq', L: q.L };
  if (q.ru) base.ru = q.ru;
  if (q.hid) base.hid = 1;
  return base;
}
// What was seen from there before, for the last few places looked from
function fromHere(view) {
  const k = view.o[0] + '|' + view.o[1] + '|' + view.h[0] + '|' + view.h[1], m = ELEV.get(k) || new WeakMap();
  ELEV.delete(k); ELEV.set(k, m);
  if (ELEV.size > 4) ELEV.delete(ELEV.keys().next().value);
  return m;
}

/* The pad under a concrete plinth that stands on finished ground: 0.15 m wider each side, 1.0 m
   deep (1.2 m under a base over 1.5 m), a typical foundation for a preliminary drawing. Slabs of
   buildings, bunds and anything already below ground are left alone. */
function fdnOf(q) {
  if (q.m !== 'conc' || q.k !== 'box' || q.onSlab) return null;   // (a ramp stands on the slab)
  const z0 = q.c[2] - q.s[2] / 2, w = Math.max(q.s[0], q.s[1]);
  if (z0 < -0.02 || z0 > 0.1 || q.s[2] > 0.6 || w > 5 || Math.min(q.s[0], q.s[1]) < 0.2) return null;
  const D = w > 1.5 ? 1.2 : 1.0;
  return { k: 'box', c: [q.c[0], q.c[1], z0 - D / 2], s: [q.s[0] + 0.3, q.s[1] + 0.3, D], yaw: q.yaw || 0, m: 'conc' };
}

function depthRange(q, D) {
  const pts = corners(q);
  let lo = Infinity, hi = -Infinity;
  for (const p of pts) { const d = D(p); if (d < lo) lo = d; if (d > hi) hi = d; }
  const r = q.k === 'cyl' || q.k === 'ins' ? Math.max(q.r, q.r2 || 0) : q.k === 'ring' ? q.R + q.r : q.k === 'sph' ? q.r : q.k === 'lat' ? latR(q) : q.k === 'tube' ? q.r : 0;
  return [lo - r, hi + r];
}
function corners(q) {
  if (q.k === 'box') return boxCorners(q);
  if (q.k === 'cyl' || q.k === 'ins') return [q.p, [q.p[0] + q.a[0] * q.len, q.p[1] + q.a[1] * q.len, q.p[2] + q.a[2] * q.len]];
  if (q.k === 'ring' || q.k === 'sph') return [q.c];
  if (q.k === 'lat') return [q.p, q.q];
  if (q.k === 'tube') return q.pts;
  if (q.k === 'slab') return q.pg.flatMap(v => [[v[0], v[1], q.z0], [v[0], v[1], q.z0 + q.h]]);
  return [];
}
function boxCorners(q) {
  const c = Math.cos(q.yaw || 0), s = Math.sin(q.yaw || 0), [hx, hy, hz] = [q.s[0] / 2, q.s[1] / 2, q.s[2] / 2], out = [];
  for (const a of [-1, 1]) for (const b of [-1, 1]) for (const z of [-1, 1]) out.push([q.c[0] + a * hx * c - b * hy * s, q.c[1] + a * hx * s + b * hy * c, q.c[2] + z * hz]);
  return out;
}
function topOf(q) {
  if (q.k === 'box') return q.c[2] + q.s[2] / 2;
  if (q.k === 'cyl' || q.k === 'ins') return Math.max(q.p[2], q.p[2] + q.a[2] * q.len) + (Math.abs(q.a[2]) < 0.9 ? q.r : 0);
  if (q.k === 'ring' || q.k === 'sph') return q.c[2] + q.r;
  if (q.k === 'lat') return Math.max(q.p[2], q.q[2]) + (Math.abs(q.p[2] - q.q[2]) < 0.1 ? (q.h == null ? q.w : q.h) / 2 : 0);
  if (q.k === 'tube') return Math.max(...q.pts.map(v => v[2]));
  if (q.k === 'slab') return q.z0 + q.h;
  return 0;
}
// Half the largest section of a lattice member, corner to corner
function latR(q) { return Math.max(q.w, q.w2 || 0, q.h || 0, q.h2 || 0) * 0.71; }

/* ---- Plan --------------------------------------------------------------------------------- */
function projPlan(q, b, out) {
  const d = -topOf(q);
  if (q.k === 'box') {
    const c = boxCorners(q).filter((v, i) => i % 2 === 0).map(v => [v[0], v[1]]);
    const pts = [c[0], c[2], c[3], c[1]];
    if (q.m === 'fence') {   // a mesh panel's line, along its long side
      const len = (a, c) => Math.hypot(a[0] - c[0], a[1] - c[1]), on = 4 * len(pts[0], pts[1]) >= len(pts[1], pts[2]) ? [mid(pts[0], pts[3]), mid(pts[1], pts[2])] : [mid(pts[0], pts[1]), mid(pts[3], pts[2])];
      out.push(Object.assign({ t: 'line', pts: on, d }, b));
    }
    else out.push(Object.assign({ t: 'poly', pts, d }, b));
    return;
  }
  if (q.k === 'cyl' || q.k === 'ins') {
    const e = [q.p[0] + q.a[0] * q.len, q.p[1] + q.a[1] * q.len];
    out.push(Object.assign(axialShape(q, [q.p[0], q.p[1]], e), { d }, b));
    return;
  }
  if (q.k === 'ring') { out.push(Object.assign({ t: 'ring', c: [q.c[0], q.c[1]], r: q.R + q.r, r0: Math.max(0.01, q.R - q.r), d }, b)); return; }
  if (q.k === 'sph') { out.push(Object.assign({ t: 'circle', c: [q.c[0], q.c[1]], r: q.r, d }, b)); return; }
  if (q.k === 'lat') { latBeam(q, v => [v[0], v[1]], [0, 0, 1], d, b, out); return; }
  if (q.k === 'slab') { out.push(Object.assign({ t: 'poly', pts: q.pg.map(v => [v[0], v[1]]), d }, b)); return; }
  if (q.k === 'tube') {
    const pts = dedupe(q.pts.map(v => [v[0], v[1]]), 0.01);
    if (pts.length < 2) out.push(Object.assign({ t: 'circle', c: pts[0], r: Math.max(q.r, 0.02), d, dot: 1 }, b));
    else out.push(Object.assign({ t: 'line', pts, d, w: q.r * 2 }, b));
  }
}

/* ---- Elevation ---------------------------------------------------------------------------- */
function projElev(q, b, out, H, D, dmid, view) {
  const d = dmid;
  if (q.k === 'box') {
    const pts = hull(boxCorners(q).map(H));
    if (q.m === 'fence') { out.push(Object.assign({ t: 'poly', pts, d, open: 1 }, b)); return; }
    out.push(Object.assign({ t: 'poly', pts, d }, b));
    return;
  }
  if (q.k === 'cyl' || q.k === 'ins') {
    const p3 = q.p, e3 = [q.p[0] + q.a[0] * q.len, q.p[1] + q.a[1] * q.len, q.p[2] + q.a[2] * q.len];
    const P = H(p3), E = H(e3);
    out.push(Object.assign(axialShape(q, P, E), { d }, b));
    return;
  }
  if (q.k === 'ring') {
    const C = H(q.c), R = q.R + q.r, r = q.r, pts = [];
    for (let i = 0; i <= 8; i++) { const a = -Math.PI / 2 + Math.PI * i / 8; pts.push([C[0] + R - r + Math.cos(a) * r, C[1] + Math.sin(a) * r]); }
    for (let i = 0; i <= 8; i++) { const a = Math.PI / 2 + Math.PI * i / 8; pts.push([C[0] - R + r + Math.cos(a) * r, C[1] + Math.sin(a) * r]); }
    out.push(Object.assign({ t: 'poly', pts, d }, b));
    return;
  }
  if (q.k === 'sph') { out.push(Object.assign({ t: 'circle', c: H(q.c), r: q.r, d }, b)); return; }
  // A slab seen from the side: the band its outline spans, as thick as it is
  if (q.k === 'slab') { out.push(Object.assign({ t: 'poly', pts: hull(corners(q).map(H)), d }, b)); return; }
  if (q.k === 'lat') {
    // Towards the viewer: against the depth direction
    const [hx, hy] = view.h;
    latBeam(q, H, [hy, -hx, 0], d, b, out);
    return;
  }
  if (q.k === 'tube') {
    const all = q.pts.map(H), pts = dedupe(all, 0.01);
    if (pts.length > 1 && pts.length < all.length) keepReach(pts, all);
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const p of pts) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
    if (pts.length < 2 || Math.max(x1 - x0, y1 - y0) < Math.max(0.05, q.r * 3)) {
      out.push(Object.assign({ t: 'circle', c: [(x0 + x1) / 2, (y0 + y1) / 2], r: Math.max(q.r, 0.02), d, dot: 1 }, b));
    } else out.push(Object.assign({ t: 'line', pts, d, w: q.r * 2 }, b));
  }
}

/* ---- Shape helpers ------------------------------------------------------------------------ */
function mid(a, b) { return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; }
/* Which points of a small bend are dropped depends on where it is seen from: its highest and its
   lowest stay, so a piece is as tall from the front as from the side. */
function keepReach(pts, all) {
  let lo = Infinity, hi = -Infinity;
  for (const p of all) { if (p[1] < lo) lo = p[1]; if (p[1] > hi) hi = p[1]; }
  let a = 0, b = 0;
  for (let i = 1; i < pts.length; i++) { if (pts[i][1] < pts[a][1]) a = i; if (pts[i][1] > pts[b][1]) b = i; }
  pts[a][1] = lo; pts[b][1] = hi;
}
function dedupe(pts, eps) {
  const out = [];
  for (const p of pts) if (!out.length || Math.hypot(p[0] - out[out.length - 1][0], p[1] - out[out.length - 1][1]) > eps) out.push(p);
  return out;
}
// An inclined cylinder projects to the convex hull of two ellipses.
// Include the exact x and y extrema so a bushing cap has the same height
// in front and side elevations, independent of the number of chords.
function axialShape(q, P, E) {
  const dx = E[0] - P[0], dy = E[1] - P[1], L = Math.hypot(dx, dy), r2 = q.r2 ?? q.r;
  if (L < 1e-7 * q.len) return { t: 'circle', c: P, r: Math.max(q.r, r2) };
  if (q.k === 'ins') return { t: 'poly', pts: insOutline(P, E, q.r, q.rc, q.n, q.len, q.m, q) };
  const depth = Math.sqrt(Math.max(0, 1 - (L / q.len) ** 2));
  if (depth < 1e-6) return { t: 'poly', pts: quad(P, E, q.r, r2) };
  const u = dx / L, v = dy / L;
  const angles = Array.from({ length: 20 }, (_, i) => i * Math.PI / 10);
  for (const a of [Math.atan2(u * depth, -v), Math.atan2(v * depth, u)]) angles.push(a, a + Math.PI);
  const pts = [];
  for (const a of angles) {
    const x = -v * Math.cos(a) + u * depth * Math.sin(a);
    const y = u * Math.cos(a) + v * depth * Math.sin(a);
    pts.push([P[0] + q.r * x, P[1] + q.r * y], [E[0] + r2 * x, E[1] + r2 * y]);
  }
  return { t: 'poly', pts: hull(pts, false) };
}
function quad(P, E, r, r2) {
  const dx = E[0] - P[0], dy = E[1] - P[1], L = Math.hypot(dx, dy), nx = -dy / L, ny = dx / L;
  return [[P[0] + nx * r, P[1] + ny * r], [E[0] + nx * r2, E[1] + ny * r2], [E[0] - nx * r2, E[1] - ny * r2], [P[0] - nx * r, P[1] - ny * r]];
}
/* An insulator seen side on: metal flanges at both ends, the core between, and sheds that
   slope down outwards, alternating large and small. */
export function insOutline(P, E, R, rc, n, length, material, shape) {
  const dx = E[0] - P[0], dy = E[1] - P[1], L = Math.hypot(dx, dy);
  const axial = length || L, prof = insProfile(axial, R, rc, n, material, shape);
  const side = s => prof.map(([u, v]) => [P[0] + dx * u / axial - dy / L * v * s,
    P[1] + dy * u / axial + dx / L * v * s]);
  return side(1).concat(side(-1).reverse());
}
/* A lattice member as a draughtsman draws steelwork: the chords (the corner angles) as lines,
   and the bracing of the face turned to the viewer as thin lines, with no fill, so what stands
   behind shows through the panels as it does on site. A member seen end on (a column in plan)
   is its base and top frames, with the hip lines between them, or crossed if it does not taper. */
function latBeam(q, H, toward, d, b, out) {
  const M = latMembers(q);
  if (!M) return;
  const line = (a, e, sub) => out.push(Object.assign({ t: 'line', pts: [H(a), H(e)], d, sub }, b));
  const ln2 = (a, e) => { const A = H(a), E = H(e); return Math.hypot(E[0] - A[0], E[1] - A[1]); };
  const P = H(q.p), E = H(q.q);
  if (Math.hypot(E[0] - P[0], E[1] - P[1]) < 0.05) {
    // End on: both end frames, the hips between them, and a cross where they coincide
    const big = M.ends.map(f => f.reduce((s, v, i) => s + ln2(v, f[(i + 1) % 4]), 0));
    const near = big[0] >= big[1] ? 0 : 1;
    M.ends.forEach((f, i) => {
      if (i !== near && Math.abs(big[0] - big[1]) < 0.04) return;
      out.push(Object.assign({ t: 'line', pts: f.concat([f[0]]).map(H), d, sub: i === near ? 0 : 1 }, b));
    });
    let hips = 0;
    for (const [a, e] of M.chords) if (ln2(a, e) > 0.02) { line(a, e, 1); hips++; }
    if (!hips) { const f = M.ends[near]; line(f[0], f[2], 1); line(f[1], f[3], 1); }
    return;
  }
  for (const [a, e] of M.chords) if (ln2(a, e) > 0.01) line(a, e, 0);
  let best = M.faces[0], bd = -Infinity;
  for (const F of M.faces) { const v = F.n[0] * toward[0] + F.n[1] * toward[1] + F.n[2] * toward[2]; if (v > bd + 1e-6) { bd = v; best = F; } }
  for (const [a, e] of best.br) if (ln2(a, e) > 0.01) line(a, e, 1);
}
function hull(pts, round = true) {
  const p = (round ? pts.map(v => [Math.round(v[0] * 1e4) / 1e4, Math.round(v[1] * 1e4) / 1e4]) : pts).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [], up = [];
  for (const q of p) { while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
  for (const q of p.slice().reverse()) { while (up.length >= 2 && cross(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); }
  return lo.slice(0, -1).concat(up.slice(0, -1));
}

// A fully buried elevation outline is hidden below finished ground.
export function below(s) {
  if (s.t === 'circle' || s.t === 'ring') return s.c[1] + s.r < -0.02;
  return s.pts.every(p => p[1] < -0.02);
}

export function bboxOf(shapes) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const add = (x, y) => { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; };
  for (const s of shapes) {
    if (s.t === 'circle' || s.t === 'ring') { add(s.c[0] - s.r, s.c[1] - s.r); add(s.c[0] + s.r, s.c[1] + s.r); }
    else for (const p of s.pts) add(p[0], p[1]);
  }
  return { x0, y0, x1, y1 };
}
