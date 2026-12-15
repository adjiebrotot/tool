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
     rail beside them, and an anti-climb guard of barbed wire round it at 2.4 m.           */

import { Geo, clearanceN, def, r2, riser } from './common.js';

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
  for (let z = Math.max(z0, 2.7); z < z1 - 0.2; z += 0.4) g.cylAx([x - 0.1, ys, z], [x - 0.1, ys - 0.16, z], 0.009, 'galv');
  g.box(x + 0.08, ys - 0.04, Math.max(z0, 2.6), 0.03, 0.03, Math.max(0.5, z1 - Math.max(z0, 2.6)), 'steel');
  if (z1 > 3) g.box(x, y, 2.3, wx + 0.5, wy + 0.5, 0.3, 'fence');
}

/* ---- Bundled conductors ---------------------------------------------------------------------
   From 300 kV a phase is a twin bundle (quad from 550 kV): sub-conductors 0.45 m apart, held by a
   spacer about every 6 m. The centre line of the bundle is what the checks and the schedule use. */
export function bundleN(Um) { return Um >= 500 ? 4 : Um >= 300 ? 2 : 1; }
export const BUNDLE_SP = 0.45;
/* The primitives of a bundle of n round about the centre line pts (r each): the sub-conductor
   tubes, offset square to the run in plan (and in height for a quad), and the spacers. A run that
   is plumb takes the direction of the last one that was not. Taper t0 / t1 (m) brings the bundle
   to a point over that length at the start / end, where it lands on one terminal. */
export function bundleParts(pts, n, r, o = {}) {
  const sp = o.sp || BUNDLE_SP, t0 = o.t0 || 0, t1 = o.t1 || 0, m = o.m || 'cond';
  if (n < 2 || pts.length < 2) return [{ k: 'tube', pts: pts.map(v => v.slice()), r, m }];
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
  const offs = n >= 4 ? [[1, 1], [-1, 1], [-1, -1], [1, -1]] : [[1, 0], [-1, 0]];
  const at = (i, q) => {
    const f = Math.min(1, t0 > 0 ? cum[i] / t0 : 1, t1 > 0 ? (tot - cum[i]) / t1 : 1), w = sp / 2 * f;
    return [pts[i][0] + nrm[i][0] * q[0] * w, pts[i][1] + nrm[i][1] * q[0] * w, pts[i][2] + q[1] * w];
  };
  const out = offs.map(q => ({ k: 'tube', pts: pts.map((p, i) => at(i, q)), r, m }));
  const spacer = (a, b) => { const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(...d); if (L > 0.1) out.push({ k: 'cyl', p: a, a: d.map(v => v / L), len: L, r: 0.02, r2: 0.02, m: 'alu' }); };
  const every = o.every || 6;
  for (let d = every / 2; d < tot - 1; d += every) {
    let i = 1; while (i < cum.length - 1 && cum[i] < d) i++;
    const t = (d - cum[i - 1]) / ((cum[i] - cum[i - 1]) || 1), P = [0, 1, 2].map(j => pts[i - 1][j] + (pts[i][j] - pts[i - 1][j]) * t);
    const w = Math.min(1, t0 > 0 ? d / t0 : 1, t1 > 0 ? (tot - d) / t1 : 1) * sp / 2, nn = nrm[i];
    const ps = offs.map(q => [P[0] + nn[0] * q[0] * w, P[1] + nn[1] * q[0] * w, P[2] + q[1] * w]);
    if (n >= 4) for (let j = 0; j < 4; j++) spacer(ps[j], ps[(j + 1) % 4]); else spacer(ps[0], ps[1]);
  }
  return out;
}

/* ---- Pieces ---------------------------------------------------------------------------------- */
// A concrete pier (chimney) standing h above FGL, ax by ay, with the steel base plate on it.
export function pier(g, x, y, ax, ay, h = 0.3) {
  g.box(x, y, 0, ax, ay, h, 'conc');
  g.box(x, y, h, Math.max(0.2, ax - 0.25), Math.max(0.2, ay - 0.25), 0.03, 'steel');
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
   strings, side by side with yoke plates, from Um 300 kV. */
export function strainString(g, a, b, Um, mat = 'glass', dbl = false) {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(d[0], d[1], d[2]);
  if (L < 0.3) return;
  const e = d.map(v => v / L), at = (p, k) => [p[0] + e[0] * k, p[1] + e[1] * k, p[2] + e[2] * k];
  const fs = Math.min(0.2, L * 0.1), fl = Math.min(0.32, L * 0.15);   // fittings at the steel and line ends
  if (Um >= 300 || dbl) {
    const hl = Math.hypot(e[0], e[1]) || 1, n = [-e[1] / hl * 0.225, e[0] / hl * 0.225], yaw = Math.atan2(e[1], e[0]);
    const ya = at(a, fs * 0.6), yb = at(b, -fl * 0.6);
    g.cylAx(a, ya, 0.022, 'steel');
    for (const s of [1, -1]) {
      const o = [n[0] * s, n[1] * s, 0];
      g.insAx([ya[0] + o[0] + e[0] * 0.05, ya[1] + o[1] + e[1] * 0.05, ya[2] + e[2] * 0.05], [yb[0] + o[0] - e[0] * 0.05, yb[1] + o[1] - e[1] * 0.05, yb[2] - e[2] * 0.05], 0.128, 0.03, mat);
    }
    for (const p of [ya, yb]) g.box(p[0], p[1], p[2] - 0.09, 0.06, 0.62, 0.18, 'steel', yaw);
    g.cylAx(yb, at(b, -0.15), 0.025, 'steel');
  } else {
    g.cylAx(a, at(a, fs), 0.02, 'steel');
    g.insAx(at(a, fs), at(b, -fl), 0.128, 0.03, mat);
    g.cylAx(at(b, -fl), at(b, -0.15), 0.022, 'steel');
  }
  // Dead-end tension clamp, in line with the conductor
  g.cylAx(at(b, -0.15), at(b, 0.15), 0.035, 'alu');
  // Arcing horns from 170 kV: a rod down from each end fitting, its tip bent in over the string, so a
  // flashover strikes the horns and not the discs. From 330 kV (Um 362) the live end also carries
  // a grading ring, the corona control Australian practice asks for there.
  if (Um >= 170 && L > 1.2) {
    const hz = Math.min(0.32, 0.12 + 0.0007 * Um), bend = Math.min(0.18, L * 0.1);
    for (const [p, s] of [[at(a, fs + 0.04), 1], [at(b, -fl - 0.02), -1]]) {
      const top = [p[0], p[1], p[2] - hz], tip = [top[0] + e[0] * s * bend, top[1] + e[1] * s * bend, top[2] + e[2] * s * bend];
      g.cylAx(p, top, 0.011, 'galv'); g.cylAx(top, tip, 0.011, 'galv');
    }
    if (Um >= 362) {
      const hl = Math.hypot(e[0], e[1]) || 1, u = [-e[1] / hl, e[0] / hl, 0], w = [0, 0, 1], R = Um >= 500 ? 0.34 : 0.3, c0 = at(b, -fl * 0.9), pr = [];
      for (let i = 0; i <= 16; i++) { const t = i / 16 * 2 * Math.PI; pr.push([c0[0] + (u[0] * Math.cos(t)) * R, c0[1] + (u[1] * Math.cos(t)) * R, c0[2] + Math.sin(t) * R * w[2]]); }
      g.tube(pr, 0.016, 'alu');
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
    const z0 = pier(g, x, y, wb + 0.45, cw + 0.45);
    latColumn(g, x, y, z0, zTop, wb, cw, cw, o.colBr || 'z');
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
    const z0 = pier(g, x, y, 2 * rb + 0.6, 2 * rb + 0.6);
    g.box(x, y, z0, 2 * rb + 0.25, 2 * rb + 0.25, 0.04, 'steel');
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

/* ---- Line entry gantry --------------------------------------------------------------------- */
def({
  type: 'gantry', name: 'Line entry gantry', short: 'Line gantry', group: 'line', desig: 'G1', role: 'end', kind: 'bay',
  params: [
    { k: 'beamZ', label: 'Beam height', unit: 'm', min: 4, max: 40, step: 0.1, def: c => c.spanZ, tip: 'Height of the girder centre line, where the line is strained off.' },
    { k: 'peak', label: 'Earthwire peak', unit: 'm', min: 0, max: 10, step: 0.1, def: c => r2(2 + c.Um / 200), tip: 'How far the columns rise above the beam to carry the overhead earthwire that shields the bay from lightning.' },
    { k: 'style', label: 'Structure', opts: [['lattice', 'Lattice steel'], ['tubular', 'Tubular steel']], def: c => tubularAt(c.Um) ? 'tubular' : 'lattice' },
    { k: 'strL', label: 'Tension string length', unit: 'm', min: 0.5, max: 8, step: 0.05, def: c => strainLen(c.Um), tip: 'Overall length of each tension insulator string with its fittings. Double strings from 300 kV.' },
    { k: 'stub', label: 'Line shown beyond', unit: 'm', min: 0, max: 60, step: 1, def: () => 12, tip: 'Length of the incoming line drawn past the gantry, towards the first tower outside the drawing.' },
  ],
  len: (P, c) => baseW(gantryCw(c.Um), P.beamZ),
  build(P, ctx) {
    const g = new Geo(), c = ctx.c, W = ctx.W, Z = P.beamZ, term = [];
    const cw = gantryCw(c.Um), gd = girderD(c.Um), wb = baseW(cw, Z);
    const tube = P.style === 'tubular';
    // The girder's centre line at beamZ; the strings hang from its bottom chord
    const zBot = tube ? Z - Math.max(0.45, gd * 0.7) / 2 : Z - gd / 2;
    const fr = tube ? tubeFrame(g, 0, -W / 2, W / 2, { zBot, gd, peak: P.peak })
      : portalFrame(g, 0, -W / 2, W / 2, { zBot, gd, cw, wb, peak: P.peak, colBr: c.Um >= 245 ? 'x' : 'z' });
    const face = tube ? 0.2 : cw / 2, e = Math.max(0.5, P.strL);
    const N = clearanceN(c.Um, c.LI, c.SI).pe / 1000;
    // Strings fall away from the beam at about 17 degrees, as line strings on a gantry do (the line
    // itself drops to the first tower). The gantry is a terminal support: the line is strained on
    // its side only, and the bay's downlead leaves the dead-end clamp, looping under the girder
    // N + 0.1 m clear of its faces before it drops to the equipment (no tension set on the
    // station side, where nothing pulls)
    const drop = Math.min(1.4, 0.3 * e), h = 2 * (face + e), tf = e / h;
    const D = r2(Math.max(0.3, 0.15 + N + 0.1 - drop) / (4 * tf * (1 - tf)));
    const nb = bundleN(c.Um), rc = c.cond / 2;
    const put = (pts, tp) => { for (const q of bundleParts(pts, nb, rc, tp)) g.add(q); };
    ctx.ph.forEach((y, k) => {
      // The tension string off the bottom chord towards the line, and the line out of its clamp
      const zc = zBot - 0.1 - drop, b = [face + e, y, zc];
      strainString(g, [face, y, zBot + 0.05], b, c.Um);
      if (P.stub > 0) put(lineStub(b, P.stub, 1, 0));
      // The downlead from the dead-end clamp under the girder, N + 0.1 m below its faces, to
      // the low point under its centre, where the bay's conductor takes over
      const jp = [];
      for (let j = 0; j <= 6; j++) { const u = j / 12; jp.push([b[0] - h * u, y, r2(zc - 4 * D * u * (1 - u))]); }
      put(jp);
      const t = jp[jp.length - 1];
      // d: where the bay's downlead lands
      term.push({ t, d: t });
      ctx.live.push({ k, lowZ: r2(zc - D), insBase: null, halfW: 0.2 });
    });
    // Shield wires from the peaks out to the first tower
    // The earthwire across the gantry from peak to peak, and out to the first tower
    if (P.peak > 0 && fr.tips.length > 1) g.tube(bundleSag(fr.tips[0], fr.tips[1]), 0.006, 'steelw');
    if (P.peak > 0 && P.stub > 0) for (const tp of fr.tips) g.tube(lineStub(tp, P.stub - tp[0], 0.85, tp[1] * -0.2), 0.006, 'steelw');
    return { prims: g.p, term };
  },
});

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
function lineStub(p, len, k, dy) {
  const Ls = 120, d = 0.04 * Ls * k, n = Math.max(6, Math.round(len / 1.5)), out = [];
  for (let i = 0; i <= n; i++) {
    const x = len * i / n, u = x / Ls;
    out.push([p[0] + x, p[1] + dy * i / n, p[2] - 4 * d * u * (1 - u)]);
  }
  return out;
}

/* ---- Lightning mast ------------------------------------------------------------------------ */
def({
  type: 'mast', name: 'Lightning mast', short: 'Lightning mast', group: 'site', desig: 'LM1', kind: 'item',
  params: [{ k: 'h', label: 'Height', unit: 'm', min: 5, max: 60, step: 0.5, def: c => Math.round((c.spanZ || 12) + 10) },
    { k: 'style', label: 'Structure', opts: [['lattice', 'Lattice steel'], ['tubular', 'Tubular steel']], def: c => tubularAt(c.Um || 145) ? 'tubular' : 'lattice' }],
  /* The mast stands on a concrete pier. The tubular mast's round base flange is held by a ring
     of holding-down bolts, 8 to 20 m and 12 above (an 18 m monopole takes 10 × M30); it is two
     tapered sections (a slip joint between them). The lattice mast is a tapered square tower,
     K braced, with a cap plate, each leg on its own anchor bolts. Step bolts and a fall-arrest
     rail go up one side from 2.7 m, above an anti-climb guard. Both end in a finial, a tapered air terminal with
     a ball tip about a tenth of the height long. The finial's tip is the height the protective
     angle or rolling sphere is struck from. */
  build(P) {
    const g = new Geo(), h = P.h;
    const fin = r2(Math.min(3, Math.max(1.5, 0.09 * h)));
    g.box(0, 0, 0, 2.2, 2.2, 0.3, 'conc');
    const zb = 0.3, zt = Math.max(zb + 1, h - fin);
    if (P.style === 'tubular') {
      const rb = r2(Math.min(0.45, 0.15 + 0.009 * h)), zm = zb + 0.05 + (zt - zb) * 0.5, rm = rb * 0.68;
      const nb = h > 20 ? 12 : 8, Rf = rb + 0.2;
      g.cyl(0, 0, zb, Rf + 0.06, 0.05, 'steel');
      for (let i = 0; i < nb; i++) { const a = (i + 0.5) * 2 * Math.PI / nb; g.cyl(Math.cos(a) * Rf, Math.sin(a) * Rf, zb + 0.05, 0.022, 0.08, 'galv'); }
      g.cyl(0, 0, zb + 0.05, rb, zm - zb - 0.05, 'galv', rm);
      g.cyl(0, 0, zm, rm * 1.04, zt - zm, 'galv', Math.max(0.07, rb * 0.3));
      climbing(g, 0, 0, 2 * rb, 2 * rb, zb, zt);
    } else {
      const wb = r2(Math.min(2.0, Math.max(1.0, h / 12))), wt = 0.4;
      g.box(0, 0, zb, wb + 0.3, wb + 0.3, 0.04, 'steel');
      g.lat([0, 0, zb + 0.04], [0, 0, zt], wb, 'galv', { w2: wt, br: 'k' });
      g.box(0, 0, zt, wt + 0.1, wt + 0.1, 0.04, 'steel');
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const d of [-0.07, 0.07]) g.cyl(sx * wb / 2 + d, sy * wb / 2, zb + 0.04, 0.018, 0.07, 'galv');
      climbing(g, 0, 0, wb, wb, zb, zt);
    }
    g.cyl(0, 0, zt, 0.05, h - zt - 0.04, 'galv', 0.012);
    g.sph(0, 0, h - 0.03, 0.035, 'galv');
    return { prims: g.p, term: {}, mast: h };
  },
});
