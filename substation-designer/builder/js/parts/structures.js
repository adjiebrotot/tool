/* Steel structures: line entry gantries and lightning masts, and the pieces every steel structure
   in the yard is built from (layout.js builds its busbar portals and span portals from them).

   Practice followed (typical AIS steelwork, as utilities draw it):
   - Lattice columns are four angle chords with panel bracing, wider at the base along the line
     pull (the conductor tension), constant across it, so the face towards the phases is plumb
     and the phase to earth clearance N holds at every height. On a concrete pier about 0.3 m
     above finished ground level, with a base plate.
   - Girders are rectangular lattice girders, warren braced, spanning column face to column face.
   - Earthwire peaks: a tapered lattice extension of each column above the girder, carrying the
     overhead shield wire (IEEE 998).
   - Strain (tension) insulator strings: shackle and link at the steel, a string of cap and pin
     discs whose length follows Um, the line end fitting and a dead-end tension clamp; doubled
     with yoke plates from Um 300 kV, and on a strung busbar at every voltage (a failed busbar
     string drops a whole bus). Strings hang off the girder's bottom chord.
   - Climbing: one column of each structure carries step bolts from 2.7 m up with a fall-arrest
     rail beside them, and an anti-climb guard of barbed wire round it at 2.4 m.

   Each component is in a file of its own (line-gantry.js, lightning-mast.js); this file
   holds the pieces they share. */

import { Detail, bolt, boltCircle } from './detail.js';
import { outside, grip, yoke } from './leads.js';
import { Geo, clearanceN, def, r2, riser, anchors } from './common.js';

/* ---- Sizes ----------------------------------------------------------------------------------- */
// Line gantry column width across the bay (checks.js measures the phase to earth gap with it)
export function gantryCw(Um) { return Math.min(1.4, Math.max(0.6, 0.5 + 0.0016 * Um)); }
// Busbar and span portal column width (generator.js legOff spaces the busbars with it)
export function portalCw(Um) { return Math.min(1.2, 0.55 + 0.0014 * Um); }
// Lattice girder depth, about 1/12 to 1/16 of a bay width span
export function girderD(Um) { return r2(Math.min(1.8, Math.max(0.6, 0.4 + 0.0025 * Um))); }
// Column base width along the line pull: about one eighth of its height, never under 1.4 x the top
export function baseW(cw, h) { return r2(Math.max(cw * 1.4, h / 8.5)); }
// Up to 72.5 kV the steelwork is tubular poles with a box girder (lighter loads, shorter spans);
// from 110 kV it is lattice
export function tubularAt(Um) { return Um <= 72.5; }
/* Overall length of a strain string with its fittings (m), by Um (kV): discs at 146 mm pitch and
   about half a metre of fittings. 3 discs at 33 kV, 6 at 66 kV (1.07 m), 10 at 132 kV (1.82 m),
   15 at 220 kV (2.92 m), 23 at 400 kV (5.45 m) (CBIP practice; TasNetworks close to it). */
const STRAIN_L = [[36, 0.9], [72.5, 1.1], [145, 1.85], [245, 2.95], [300, 3.5], [362, 4.3], [420, 5.45], [550, 6.5]];
export function strainLen(Um) {
  const T = STRAIN_L, i = T.findIndex(r => r[0] >= Um);
  if (i <= 0) return T[i < 0 ? T.length - 1 : 0][1];
  const [a, b] = [T[i - 1], T[i]];
  return r2(a[1] + (b[1] - a[1]) * (Um - a[0]) / (b[0] - a[0]));
}

/* Step bolts up one column from 2.7 m with a fall-arrest rail beside them, and an anti-climb
   guard round it at 2.4 m: (x, y) the column's centre, wx and wy its size, the bolts on its
   -y face, from z0 to z1. */
export function climbing(g, x, y, wx, wy, z0, z1) {
  const ys = y - wy / 2 - 0.02;
  const d = new Detail(g);
  // A back rail for the step irons with stand-offs to the steelwork.
  if (z1 > 2.8) {
    d.box(x - 0.1, ys, 2.6, 0.045, 0.05, z1 - 2.6, 'galv');
    for (let z = 2.7; z < z1; z += 1.6) {
      d.box(x, ys, z, 0.26, 0.08, 0.055, 'steel');
      d.box(x, (ys + y) / 2, z, 0.04, y - ys, 0.05, 'steel');
    }
    for (const s of [-1, 1]) d.box(x, y + s * (wy / 2 + 0.25), 2.32, wx + 0.5, 0.035, 0.05, 'steel');
  }
  for (let z = Math.max(z0, 2.7); z < z1 - 0.2; z += 0.4) g.cylAx([x - 0.1, ys, z], [x - 0.1, ys - 0.16, z], 0.009, 'galv');
  g.box(x + 0.08, ys - 0.04, Math.max(z0, 2.6), 0.03, 0.03, Math.max(0.5, z1 - Math.max(z0, 2.6)), 'steel');
  if (z1 > 3) g.box(x, y, 2.3, wx + 0.5, wy + 0.5, 0.3, 'fence');
}

/* ---- Bundled conductors ---------------------------------------------------------------------
   From 300 kV a phase is a twin bundle (quad from 550 kV): sub-conductors 0.45 m apart, held by a
   spacer about every 6 m. The centre line of the bundle is what the checks and the schedule use. */
export function bundleN(Um) { return Um >= 500 ? 4 : Um >= 300 ? 2 : 1; }
export const BUNDLE_SP = 0.45;
// A transverse yoke binds the sub-conductors to the centre terminal.
// The bay x axis is transverse to a bus and parallel to an overhead span. w the way the bundle runs.
export function bundleClamp(g, p, c, transverse, w) {
  const k = BUNDLE_SP + 0.08, h = bundleN(c.Um) === 4 ? k : 0.1;
  g.box(p[0], p[1], p[2]-h/2, transverse ? k : 0.12, transverse ? 0.12 : k, h, 'alu').only2d = true;
  yoke(g, p, w, bundleN(c.Um), BUNDLE_SP, c.cond / 2);
}
/* The primitives of a bundle of n round about the centre line pts (r each): the sub-conductor
   tubes, offset square to the run in plan (and in height for a quad), and the spacers. A run that
   is plumb takes the direction of the last one that was not. Taper t0 / t1 (m) brings the bundle
   to a point over that length at the start / end, where it lands on one terminal; n0 / n1 set the
   level direction it spreads in there; spec the make, for its strands (leads.js). */
export function bundleParts(pts, n, r, o = {}) {
  const sp = o.sp || BUNDLE_SP, t0 = o.t0 || 0, t1 = o.t1 || 0, m = o.m || 'cond', st = m === 'cond' ? { st: outside(r, o.spec) } : null;
  if (n < 2 || pts.length < 2) return [{ k: 'tube', pts: pts.map(v => v.slice()), r, m, ...st }];
  // A straight drop has only two terminal points. Add shoulders so
  // tapering at both ends does not collapse the entire bundle.
  if (pts.length === 2 && (t0 || t1)) {
    const [a,b] = pts, L = Math.hypot(...a.map((v,i) => b[i]-v));
    const at = t => a.map((v,i) => v+t*(b[i]-v));
    if (L > 0.01) pts = [a, at(Math.min(t0/L, 0.45)), at(1-Math.min(t1/L, 0.45)), b]
      .filter((_,i) => (i !== 1 || t0) && (i !== 2 || t1));
  }
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2]));
  const tot = cum[cum.length - 1];
  let last = null;
  const nrm = pts.map((p, i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], h = Math.hypot(dx, dy);
    if (h > 0.2 * Math.hypot(dx, dy, b[2] - a[2]) && h > 1e-6) last = [-dy / h, dx / h];
    return last;
  });
  const first = nrm.find(v => v) || [0, 1];
  for (let i = 0; i < nrm.length; i++) if (!nrm[i]) nrm[i] = first;
  // (n0, n1: the way a clamp at the start or the end holds the bundle across, whatever way it leaves)
  for (const [i, v] of [[0, o.n0], [nrm.length - 1, o.n1]]) if (v) nrm[i] = v[0] * nrm[i][0] + v[1] * nrm[i][1] < 0 ? [-v[0], -v[1]] : v;
  const offs = n >= 4 ? [[1, 1], [-1, 1], [-1, -1], [1, -1]] : n === 3 ? [[0, 1], [-1, -1], [1, -1]] : [[1, 0], [-1, 0]];
  // On a plumb drop both bundle axes are horizontal.
  const vertical = !last;
  const offset = (p, nn, q, w) => [
    p[0] + nn[0]*q[0]*w + (vertical ? q[1]*w : 0),
    p[1] + nn[1]*q[0]*w,
    p[2] + (vertical ? 0 : q[1]*w)
  ];
  const at = (i, q) => {
    const f = Math.min(1, t0 > 0 ? cum[i] / t0 : 1, t1 > 0 ? (tot - cum[i]) / t1 : 1), w = sp / 2 * f;
    return offset(pts[i], nrm[i], q, w);
  };
  const out = offs.map(q => ({ k: 'tube', pts: pts.map((p, i) => at(i, q)), r, m, ...st })), hold = new Geo();
  const spacer = (a, b) => { const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(...d); if (L > 0.1) out.push({ k: 'cyl', p: a, a: d.map(v => v / L), len: L, r: 0.02, r2: 0.02, m: 'alu' }); };
  const every = o.every || 6;
  const place = d => { let i = 1; while (i < cum.length - 1 && cum[i] < d) i++; const t = (d - cum[i - 1]) / ((cum[i] - cum[i - 1]) || 1); return { d, i, t, P: [0, 1, 2].map(j => pts[i - 1][j] + (pts[i][j] - pts[i - 1][j]) * t) }; };
  for (let e = every / 2; e < tot - 1; e += every) {
    // (o.busy: where a clamp has the place, the spacer stands beside it)
    const S = [0, 0.6, -0.6, 1.2, -1.2].map(m => place(e + m)), { d, i, t, P } = (o.busy && S.find(q => !o.busy(q.P))) || S[0];
    const w = Math.min(1, t0 > 0 ? d / t0 : 1, t1 > 0 ? (tot - d) / t1 : 1) * sp / 2, nn = nrm[i];
    const ps = offs.map(q => { const a = at(i - 1, q), b = at(i, q); return a.map((v, j) => v + (b[j] - v) * t); });
    if (n >= 3) for (let j = 0; j < ps.length; j++) spacer(ps[j], ps[(j + 1) % ps.length]); else spacer(ps[0], ps[1]);
    // (its clamps, one round each conductor)
    if (w > 0.05) for (const p of ps) grip(hold, p, [0, 1, 2].map(j => pts[i][j] - pts[i - 1][j]), r);
  }
  return out.concat(hold.p);
}

/* ---- Pieces ---------------------------------------------------------------------------------- */
// A concrete pier (chimney) standing h above FGL, ax by ay, with the steel base plate on it.
export function pier(g, x, y, ax, ay, h = 0.3) {
  g.box(x, y, 0, ax, ay, h, 'conc');
  g.box(x, y, h, Math.max(0.2, ax - 0.25), Math.max(0.2, ay - 0.25), 0.03, 'steel');
  anchors(g, x, y, h + 0.03, Math.max(0.2, ax - 0.25), Math.max(0.2, ay - 0.25));
  riser(g, x + ax / 2 + 0.01, y, h + 0.15);   // bonded to the earth grid up the pier to the base plate
  return h + 0.03;
}
/* A lattice column at (x, y) from z0 to z1: wx0 wide along x at the base tapering to wx1, wy wide
   along y all the way up. */
export function latColumn(g, x, y, z0, z1, wx0, wx1, wy, br = 'z') {
  return g.lat([x, y, z0], [x, y, z1], wx0, 'steel', { w2: wx1, h: wy, h2: wy, br });
}
// A rectangular lattice girder from p to q, width w (horizontal) and depth d (vertical).
export function latGirder(g, p, q, w, d, br = 'z') { return g.lat(p, q, w, 'steel', { h: d, br }); }
/* An earthwire peak on top of a column: a lattice taper from the column head (wx by wy) to a
   0.3 m head h higher, a cap plate and the earthwire clamp. Returns the clamp point. */
export function earthPeak(g, x, y, z0, h, wx, wy) {
  if (h <= 0.05) return [x, y, z0];
  const top = z0 + h;
  g.lat([x, y, z0], [x, y, top], wx, 'steel', { w2: 0.3, h: wy, h2: 0.3, br: 'z' });
  g.box(x, y, top, 0.4, 0.4, 0.04, 'steel');
  g.cyl(x, y, top + 0.04, 0.03, 0.14, 'steel');
  return [x, y, top + 0.18];
}
/* A strain insulator string from a (on the steel) to b (the conductor end), for Um. Double
   strings, side by side with yoke plates, from Um 300 kV. A bundle's conductors each have a dead end
   of their own on the live yoke. */
export function strainString(g, a, b, Um, mat = 'glass', dbl = false) {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(d[0], d[1], d[2]);
  if (L < 0.3) return;
  const e = d.map(v => v / L), at = (p, k) => [p[0] + e[0] * k, p[1] + e[1] * k, p[2] + e[2] * k];
  const fs = Math.min(0.2, L * 0.1), fl = Math.min(0.32, L * 0.15);   // fittings at the steel and line ends
  const detail = new Detail(g);
  // Pinned clevis on the beam and compression sleeves on the line end.
  const pin = at(a, fs * 0.45);
  detail.cylAx([pin[0], pin[1], pin[2] - 0.065], [pin[0], pin[1], pin[2] + 0.065], 0.04, 'galv');
  bolt(g, [pin[0], pin[1], pin[2] + 0.065], [0, 0, 1], 0.023);
  const nb = bundleN(Um), hl = Math.hypot(e[0], e[1]) || 1, n = [-e[1] / hl * 0.225, e[0] / hl * 0.225], ways = nb >= 4 ? [[1, 1], [-1, 1], [-1, -1], [1, -1]] : nb > 1 ? [[1, 0], [-1, 0]] : [[0, 0]];
  const dead = ways.map(([s, t]) => k => { const p = at(b, k); return [p[0] + n[0] * s, p[1] + n[1] * s, p[2] + t * BUNDLE_SP / 2]; });
  for (const q of dead) for (const t of [-0.12, -0.055, 0.065]) detail.cylAx(q(t), q(t + 0.04), 0.047, 'steel');
  const pair = Um >= 300 || dbl, ya = at(a, fs * 0.6), yb = at(b, -fl * 0.6);
  if (pair) {
    const yaw = Math.atan2(e[1], e[0]);
    g.cylAx(a, ya, 0.022, 'steel');
    for (const s of [1, -1]) {
      const o = [n[0] * s, n[1] * s, 0];
      g.insAx([ya[0] + o[0] + e[0] * 0.028, ya[1] + o[1] + e[1] * 0.028, ya[2] + e[2] * 0.028], [yb[0] + o[0] - e[0] * 0.028, yb[1] + o[1] - e[1] * 0.028, yb[2] - e[2] * 0.028], 0.128, 0.03, mat);
    }
    g.box(ya[0], ya[1], ya[2] - 0.09, 0.06, 0.62, 0.18, 'steel', yaw);
    // (a quad's live yoke stands as high as the bundle)
    g.box(yb[0], yb[1], yb[2] - (nb >= 4 ? 0.31 : 0.09), 0.06, 0.62, nb >= 4 ? 0.62 : 0.18, 'steel', yaw);
    for (const q of dead) g.cylAx(q(-fl * 0.6), q(-0.15), 0.025, 'steel');
  } else {
    g.cylAx(a, at(a, fs), 0.02, 'steel');
    g.insAx(at(a, fs), at(b, -fl), 0.128, 0.03, mat);
    g.cylAx(at(b, -fl), at(b, -0.15), 0.022, 'steel');
  }
  // Dead-end tension clamp, in line with the conductor
  for (const q of dead) g.cylAx(q(-0.15), q(0.15), 0.035, 'alu');
  // Arcing horns from 170 kV: a rod down from each end fitting, its tip bent in over the string, so a
  // flashover strikes the horns and not the discs. From 330 kV (Um 362) the live end also carries
  // a grading ring, the corona control Australian practice asks for there.
  if (Um >= 170 && L > 1.2) {
    const hz = Math.min(0.32, 0.12 + 0.0007 * Um), bend = Math.min(0.18, L * 0.1);
    for (const [p, s] of pair ? [[ya, 1], [yb, -1]] : [[at(a, fs * 0.9), 1], [at(b, -fl * 0.9), -1]]) {
      const top = [p[0], p[1], p[2] - hz], tip = [top[0] + e[0] * s * bend, top[1] + e[1] * s * bend, top[2] + e[2] * s * bend];
      g.cylAx(p, top, 0.011, 'galv'); g.cylAx(top, tip, 0.011, 'galv');
    }
    if (Um >= 362) {
      // round both strings, on two arms off the live yoke
      const u = [-e[1] / hl, e[0] / hl, 0], R = 0.225 + 0.128 + (Um >= 500 ? 0.12 : 0.09), H = nb >= 4 ? 0.36 : 0.26, c0 = at(b, -fl * 0.9), pr = [];
      const on = t => [c0[0] + u[0] * Math.cos(t) * R, c0[1] + u[1] * Math.cos(t) * R, c0[2] + Math.sin(t) * H];
      for (let i = 0; i <= 20; i++) pr.push(on(i / 10 * Math.PI));
      g.tube(pr, 0.016, 'alu');
      for (const s of [1, -1]) g.cylAx([yb[0] + u[0] * s * 0.29, yb[1] + u[1] * s * 0.29, yb[2]], on(s > 0 ? 0 : Math.PI), 0.011, 'alu');
    }
  }
}
/* A portal: two lattice columns at (x, ya) and (x, yb) on piers, a lattice girder across them
   whose bottom chord is at zBot, and earthwire peaks when peak > 0. The columns taper along x
   (the line pull) from wb to cw, and are cw wide along y. Returns { zTop, tips }. */
export function portalFrame(g, x, ya, yb, o) {
  if (o.tube) return tubeFrame(g, x, ya, yb, o);
  const { zBot, gd, cw, wb } = o, zTop = zBot + gd, tips = [];
  for (const y of [ya, yb]) {
    if (o.leg && !o.leg(x, y, zTop, 'lattice', o.peak)) {
      if (o.peak > 0) tips.push([x, y, zTop + o.peak + 0.18]);
      continue;
    }
    const z0 = pier(g, x, y, wb + 0.45, cw + 0.45);
    latColumn(g, x, y, z0, zTop, wb, cw, cw, o.colBr || 'z');
    const d = new Detail(g);
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
      const X = x + sx * cw / 2, Y = y + sy * cw / 2;
      d.box(X, Y, zTop - 0.25, 0.075, 0.23, 0.25, 'galv');
      for (const z of [zTop - 0.06, zTop - 0.19]) bolt(g, [X + sx * 0.038, Y, z], [sx, 0, 0], 0.021);
    }
    if (o.peak > 0) tips.push(earthPeak(g, x, y, zTop, o.peak, cw, cw));
    if (y === ya && o.climb !== false) climbing(g, x, y, wb, cw, z0, zTop);
  }
  const s = Math.sign(yb - ya) || 1;
  latGirder(g, [x, ya + s * cw / 2, zBot + gd / 2], [x, yb - s * cw / 2, zBot + gd / 2], cw, gd, 'z');
  return { zTop, tips };
}
/* A tubular steel portal: tapered poles on piers, a box girder (rectangular hollow section) with
   its underside at zBot, and tapered pole peaks. Returns { zTop, tips }. */
export function tubeFrame(g, x, ya, yb, o) {
  const bd = r2(Math.max(0.45, o.gd * 0.7)), zTop = o.zBot + bd, tips = [];
  const rb = r2(0.17 + 0.006 * zTop), rt = r2(Math.max(0.12, rb * 0.65));
  for (const y of [ya, yb]) {
    if (o.leg && !o.leg(x, y, zTop, 'tubular', o.peak)) {
      if (o.peak > 0) tips.push([x, y, zTop + o.peak + 0.14]);
      continue;
    }
    const z0 = pier(g, x, y, 2 * rb + 0.6, 2 * rb + 0.6);
    g.box(x, y, z0, 2 * rb + 0.25, 2 * rb + 0.25, 0.04, 'steel');
    const d = new Detail(g);
    d.cyl(x, y, zTop - 0.06, rt + 0.08, 0.06, 'steel');
    boltCircle(g, [x, y, zTop], rt + 0.045, 8, [0, 0, 1], 0.02);
    g.cyl(x, y, z0 + 0.04, rb, zTop - z0 - 0.04, 'steel', rt);
    if (y === ya && o.climb !== false) climbing(g, x, y, 2 * rb, 2 * rb, z0, zTop);
    if (o.peak > 0) {
      g.cyl(x, y, zTop, Math.min(rt, 0.11), o.peak, 'steel', 0.05);
      g.cyl(x, y, zTop + o.peak, 0.03, 0.14, 'steel');
      tips.push([x, y, zTop + o.peak + 0.14]);
    }
  }
  g.box(x, (ya + yb) / 2, o.zBot, 0.4, Math.abs(yb - ya) - 2 * rt + 0.1, bd, 'steel');
  return { zTop, tips };
}

// A shield wire strung across a bay between two peaks, sagging about 1.5 % of the span
export function bundleSag(p, q, ratio = 0.015) {
  const L = Math.hypot(q[0] - p[0], q[1] - p[1]), out = [];
  for (let i = 0; i <= 10; i++) { const t = i / 10; out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t - 4 * L * ratio * t * (1 - t)]); }
  return out;
}

/* The first metres of the overhead line off a gantry, out towards the first tower: the slack
   span into a substation is a catenary about 120 m long that sags 4 % (less for the earthwire,
   k of that), so near the gantry it falls away on a curve. dy draws it in towards the tower's
   narrower crossarm. */
export function lineStub(p, len, k, dy) {
  // A user can show a full span up to 200 m. Never extrapolate up past its far support.
  const Ls = Math.max(120, len), d = 0.04 * Ls * k, n = Math.max(6, Math.round(len / 1.5)), out = [];
  for (let i = 0; i <= n; i++) {
    const x = len * i / n, u = x / Ls;
    out.push([p[0] + x, p[1] + dy * i / n, p[2] - 4 * d * u * (1 - u)]);
  }
  return out;
}

/* A support insulator under a long equipment-level run: a station post on a tubular pedestal,
   a clamp on top at the conductor's height p (bay coordinates). */
export function supportIns(g, p, c) {
  const ins = c.ins, zs = p[2] - 0.12 - ins, ir = { r: 0.095 + 0.028 * ins, rc: 0.045 + 0.013 * ins };
  g.box(p[0], p[1], 0, 0.7, 0.7, 0.15, 'conc');
  g.cyl(p[0], p[1], 0.15, 0.13, Math.max(0.3, zs - 0.15), 'steel', 0.09);
  g.box(p[0], p[1], zs - 0.03, 0.35, 0.35, 0.03, 'steel');
  g.ins(p[0], p[1], zs, ins, ir.r, ir.rc, 'porc');
  g.box(p[0], p[1], zs + ins, 0.22, 0.12, 0.1, 'alu');
}
