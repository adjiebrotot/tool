/* The steelwork of the line entry gantry (line-gantry.js): its columns, girder, peaks, feet and what
   is bolted to them, sized from the pull of the line. The arrangement drawings keep the simple
   members (only2d); the angles, plates, shoes and bolts are 3D only.

   Loads. Each phase pulls P.pull along the line and each earthwire 6 kN (less on a light line), as
   Indian utilities' switchyard specifications set them (AEGCL: 8 to 10 kN a conductor and 6 kN a
   shield wire; PGCIL: 10 kN a phase at 132 kV, 20 to 40 at 220, 40 at 400). A column takes half the
   phases and one earthwire, times 1.5 for wind and the short-circuit pull (PGCIL's is 1.2 to 2 times
   the everyday one). This picks a likely size, it does not check a structure.

   Lattice. Four corner angles from the EN 10056 table: enough steel for the column's bending, no
   more slender than 120 between nodes; bracing no more slender than 200 (IS 802, ASCE 10). Legs are
   6 mm thick or more, the rest 5 mm, bolts M16 or more. A leg stands in a shoe of its own: a base
   plate, a cover angle and four anchor bolts with two nuts. A member is no longer than about 7 m, so
   a longer column or girder is spliced with cover angles, between nodes.

   Poles and H sections stand on one base plate. The pole's sits on levelling nuts clear of the
   concrete. The beam is a rectangular hollow section between end plates (tubular), or a rolled H
   bolted between the columns' flanges. An H column is the smallest EN 10365 HEB that carries the
   bending. */

import { sub, norm, cross, dot, latFit, latMembers } from '../geo.js';
import { r2 } from './common.js';
import { Detail, bolts, placard } from './detail.js';
import { ANGLE, HEB, I, L, circle, gusset, lug, plate, rhs, rrect, steel, strip } from './shapes.js';

const go = (p, d, k) => p.map((x, i) => x + (d[i] || 0) * k);
const Z = [0, 0, 1];
const M16 = 0.0135;       // half the width of an M16 head or nut, across its corners
const CONC = 0.3, Z0 = 0.33;   // the pier's top, and the top of the base plate on it

/* ---- Sizes ---- */
// Everyday pull of one phase (kN) by Um: PGCIL's and AEGCL's figures, in between by proportion
const PULL = [[36, 8], [72.5, 8], [145, 10], [245, 20], [420, 40], [800, 90]];
export function linePull(Um) {
  const i = PULL.findIndex(r => r[0] >= Um);
  if (i <= 0) return PULL[i < 0 ? PULL.length - 1 : 0][1];
  const [a, b] = [PULL[i - 1], PULL[i]];
  return Math.round(a[1] + (b[1] - a[1]) * (Um - a[0]) / (b[0] - a[0]));
}
/* The lightest equal angle for N kN over a free length of l metres, at a slenderness of lam or under
   and w0 metres wide or more: [w, t] */
const ANGLES = [...ANGLE, [130, 12], [180, 18]].sort((a, b) => a[0] - b[0]);
export function angleFor(N, l, lam, w0 = 0.045) {
  for (const [w, t] of ANGLES) {
    const s = l * 1000 / (0.195 * w);
    if (w >= w0 * 1000 - 0.1 && s <= lam && (2 * w - t) * t * 0.15 / (1 + (s / 120) ** 2) >= N) return [w / 1000, t / 1000];
  }
  return ANGLES[ANGLES.length - 1].map(v => v / 1000);
}
// An anchor or bolt for N kN of tension, by its stress area at sig MPa: its diameter in metres
const THREADS = [[20, 245], [24, 353], [30, 561], [36, 817], [42, 1121], [48, 1473], [56, 2030], [64, 2676]];
export const anchorFor = (N, sig = 150) => (THREADS.find(([, a]) => a * sig / 1000 >= N) || THREADS[THREADS.length - 1])[0] / 1000;
// Wide flange columns past the 300 mm of the shared table (EN 10365 HEB)
const WIDE = [...HEB, [320, 300, 11.5, 20.5], [340, 300, 12, 21.5], [360, 300, 12.5, 22.5], [400, 300, 13.5, 24], [450, 300, 14, 26], [500, 300, 14.5, 28], [600, 300, 15.5, 30], [700, 300, 17, 32], [800, 300, 17.5, 33], [900, 300, 18.5, 35], [1000, 300, 19, 36]];
// The lightest one for M kNm: [h, b, web, flange]
export const wideFor = M => (WIDE.find(([h, b, w, f]) => (b * f * (h - f) + w * h * h / 6) / 1e6 * 165 >= M) || WIDE[WIDE.length - 1]).map(v => v / 1000);

/* What the pull asks of the steel: E an earthwire (kN), M the bending at a column's foot (kNm), V its
   shear, Mg the girder's bending along the line, k how the size of a pole moves with it */
export function gantryLoads(P, c, W, zTop) {
  const T = P.pull, E = P.peak > 0 ? Math.min(6, 0.6 * T) : 0;
  return { T, E, M: 1.5 * (1.5 * T * P.beamZ + E * (zTop + P.peak)), V: 1.5 * (1.5 * T + E), Mg: 1.5 * T * W / 2, k: Math.cbrt(T / linePull(c.Um)) };
}

/* ---- Pieces ---- */
// Bolts gathered by the way they face, so a column's are a handful of pieces
class Bolts {
  constructor(g) { this.g = g; this.sets = new Map(); }
  put(a, pts, r = M16, plain = true) {
    const k = [...a.map(v => Math.round(v * 12)), r.toFixed(4), plain].join();
    if (!this.sets.has(k)) this.sets.set(k, { a, r, plain, pts: [] });
    this.sets.get(k).pts.push(...pts);
  }
  // An anchor's nut, the lock nut over it and the end of the thread
  anchors(pts, d) {
    const r = 0.83 * d, up = (h) => pts.map(p => [p[0], p[1], p[2] + h]);
    this.put(Z, pts, r); this.put(Z, up(0.95 * r), r * 0.98); this.put(Z, up(1.85 * r), 0.55 * d);
  }
  done() { for (const s of this.sets.values()) { const q = bolts(this.g, s.pts, s.a, s.r); if (q && s.plain) q.plain = true; } }
}
// A lattice member of the given steel, 3D only, with its node bolts
function member(g, B, p, q, w, o) {
  const m = new Detail(g).lat(p, q, w, 'galv', o), F = latFit(m);
  // (none on the girder's top face, which nobody sees from the yard)
  if (F) for (const b of F.bolts) if (Math.abs(q[2] - p[2]) > 0.1 || b.a[2] < 0.5) B.put(b.a, b.pts);
  return m;
}
/* A cover angle over a corner angle from a to b on its heel line, its legs w wide running along e and
   f (into the member), t thick: a splice, or the shoe's upright. rows bolts along each leg. */
function cover(g, B, a, b, e, f, w, t, rows) {
  const ax = norm(sub(b, a)), sq = v => norm(go(v, ax, -dot(v, ax))), u = sq(e), h = sq(f), H = Math.hypot(...sub(b, a));
  let pg = [[-t, -t], [w, -t], [w, 0], [0, 0], [0, w], [-t, w]];
  if (dot(cross(ax, u), h) < 0) pg = pg.map(([x, y]) => [x, -y]).reverse();
  g.ext(a, ax, H, pg, 'galv', { u });
  const at = Array.from({ length: rows }, (_, i) => (i + 0.5) * H / rows);
  B.put(h.map(v => -v), at.map(k => go(go(go(a, ax, k), u, w * 0.55), h, -t)));
  B.put(u.map(v => -v), at.map(k => go(go(go(a, ax, k), h, w * 0.55), u, -t)));
}
// The middle of the panel nearest z that keeps clear of the places in away (0.45 m off)
function between(ks, z, away = []) {
  const mid = ks.slice(1).map((k, i) => (k + ks[i]) / 2), cost = k => Math.abs(k - z) + (away.some(a => Math.abs(a - k) < 0.45) ? 5 : 0);
  return mid.reduce((a, k) => cost(k) < cost(a) ? k : a);
}
const pieces = (len, max = 7) => Math.max(1, Math.ceil(len / max - 0.02));

/* ---- Lattice ---- */
/* Two columns, tapered along the line up to the girder and plumb beside it, a peak on each, and the
   girder between them. Gives back what the fittings below need to know of a column. */
export function latticeGantry(g, o) {
  const { ya, yb, zBot, gd, cw, wb, peak, br, loads: F, phases } = o, zTop = zBot + gd, d = new Detail(g), B0 = new Bolts(g), tips = [], built = [];
  const H = zBot - Z0, ks = br === 'x' ? 1.25 : 1, pan = Math.max(wb, cw) * ks;
  const leg = angleFor(F.M / (2 * wb), pan, 120, 0.06);
  // A brace takes its share of the shear on two faces; a crossed one is held at its middle
  const slant = Math.hypot(pan, wb), bl = angleFor(F.V / 2 * slant / wb / (br === 'x' ? 2 : 1), slant * (br === 'x' ? 0.5 : 1), 200);
  const chord = angleFor(F.Mg / cw / 2, Math.max(cw, gd), 120, 0.06), gbl = angleFor(F.T * 1.1, Math.hypot(cw, gd), 200);
  const crown = angleFor(1.5 * F.E * peak / (2 * cw), cw, 120, 0.05), cbl = angleFor(F.E, cw * 1.3, 200);
  const hx = z => (z < zBot ? wb + (cw - wb) * Math.max(0, z - Z0) / H : z > zTop && peak > 0 ? cw + (0.3 - cw) * (z - zTop) / peak : cw) / 2;
  const hy = z => (z > zTop && peak > 0 ? cw + (0.3 - cw) * (z - zTop) / peak : cw) / 2;
  const foot = 0.24, S = { kind: 'lattice', hx, hy, zTop, lw: leg[0], proud: br === 'x' ? bl[0] + 0.012 : 0, legs: true, edge: (wb + 0.45) / 2 };
  for (const y of [ya, yb]) {
    if (o.leg && !o.leg(0, y, zTop, 'lattice', peak)) { if (peak > 0) tips.push([0, y, zTop + peak + 0.18]); continue; }
    built.push(y);
    const B = new Bolts(g);
    g.box(0, y, 0, wb + 0.45, cw + 0.45, CONC, 'conc');
    g.box(0, y, CONC, Math.max(0.2, wb + 0.2), Math.max(0.2, cw + 0.2), 0.03, 'steel').only2d = true;
    // The drawings' column, one taper from the pier to the top; the steel's, plumb beside the girder
    g.lat([0, y, Z0], [0, y, zTop], wb, 'steel', { w2: cw, h: cw, h2: cw, br }).only2d = true;
    const col = member(g, B, [0, y, Z0], [0, y, zBot], wb, { w2: cw, h: cw, h2: cw, br, leg, bl, e: [foot, 0], open: [true] });
    member(g, B, [0, y, zBot], [0, y, zTop], cw, { h: cw, br: 'z', leg, bl, open: [true] });
    // A shoe under each leg: its plate on the pier, four anchors, a cover angle up the leg
    const N = F.M / (2 * wb), dia = anchorFor(N / 4), s = Math.min(0.4 + 0.6 * leg[0], Math.max(0.24, 2 * leg[0] + 5 * dia + 0.05)), at = [];
    const joints = Array.from({ length: pieces(zTop - Z0) - 1 }, (_, i) => Z0 + between(latMembers(col).ks, (zTop - Z0) * (i + 1) / pieces(zTop - Z0)));
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
      const heel = z => [sx * hx(z), y + sy * hy(z), z], e = [-sx, 0, 0], f = [0, -sy, 0], t = Math.max(0.008, leg[1]);
      const X = sx * (wb / 2 - 0.3 * leg[0]), Y = y + sy * (cw / 2 - 0.3 * leg[0]), k = s * 0.12;
      plate(d, [X, Y, CONC], Z, [[-s / 2 + k, -s / 2], [s / 2 - k, -s / 2], [s / 2, -s / 2 + k], [s / 2, s / 2 - k], [s / 2 - k, s / 2], [-s / 2 + k, s / 2], [-s / 2, s / 2 - k], [-s / 2, -s / 2 + k]], Z0 - CONC, 'galv');
      for (const i of [-1, 1]) for (const j of [-1, 1]) at.push([X + i * (s / 2 - 1.5 * dia - 0.012), Y + j * (s / 2 - 1.5 * dia - 0.012), Z0]);
      cover(d, B, heel(Z0), heel(Z0 + foot - 0.02), e, f, leg[0], t, 2);
      for (const z of joints) cover(d, B, heel(z - 0.22), heel(z + 0.22), e, f, leg[0] * 0.95, t, 3);
      // The peak's corner angles start in the column's
      if (peak > 0.4) cover(d, B, heel(zTop - 0.15), heel(zTop), e, f, leg[0] * 0.95, 0.006, 1);
    }
    B.anchors(at, dia);
    S.anchor = dia; S.shoe = s;
    if (peak > 0) {
      const top = zTop + peak;
      g.lat([0, y, zTop], [0, y, top], cw, 'steel', { w2: 0.3, h: cw, h2: 0.3, br: 'z' }).only2d = true;
      member(g, B, [0, y, zTop], [0, y, top], cw, { w2: 0.3, h: cw, h2: 0.3, br: 'z', leg: crown, bl: cbl, open: [true], pan: Math.max(0.5, cw * 1.1) });
      g.box(0, y, top, 0.4, 0.4, 0.04, 'steel').only2d = true;
      plate(d, [0, y, top], Z, rrect(0.36, 0.36, 0.03), 0.012, 'galv');
      g.cyl(0, y, top + 0.04, 0.03, 0.14, 'steel').only2d = true;
      tips.push([0, y, top + 0.18]);
    }
    B.done();
  }
  // The girder, face to face, with a gusset at each end of each chord
  const s = Math.sign(yb - ya) || 1, a = ya + s * cw / 2, b = yb - s * cw / 2, zm = zBot + gd / 2;
  g.lat([0, a, zm], [0, b, zm], cw, 'steel', { h: gd, br: 'z' }).only2d = true;
  const beam = member(g, B0, [0, a, zm], [0, b, zm], cw, { h: gd, br: 'z', leg: chord, bl: gbl, e: [0.02, 0.02] });
  const n = pieces(Math.abs(b - a)), cuts = Array.from({ length: n - 1 }, (_, i) => between(latMembers(beam).ks, Math.abs(b - a) * (i + 1) / n, phases.map(p => s * (p - a))));
  const w = Math.min(0.2, gd * 0.4), r = Math.min(0.26, 2 * chord[0] + 0.12);
  for (const sx of [-1, 1]) {
    for (const [y, q] of [[a, s], [b, -s]]) for (const up of [1, -1]) {
      const zc = up > 0 ? zBot : zTop, l = leg[0], X = sx * cw / 2;
      const S2 = [[-l, 0], [r, 0], [r, chord[0] * up], [r * 0.5, w * up], [-l, w * up]].map(([u, v]) => [u * q * sx, v]);
      plate(d, [X, y, zc], [sx, 0, 0], S2.reduce((A, p, i) => { const m = S2[(i + 1) % S2.length]; return A + p[0] * m[1] - m[0] * p[1]; }, 0) > 0 ? S2 : S2.slice().reverse(), 0.01, 'galv', { u: [0, sx, 0] });
      B0.put([sx, 0, 0], [[-l * 0.5, 0.25], [-l * 0.5, 0.75]].map(([u, v]) => [X + sx * 0.01, y + q * u, zc + up * w * v]));
      B0.put([sx, 0, 0], [0.3, 0.6, 0.9].map(u => [X + sx * 0.01, y + q * r * u, zc + up * chord[0] * 0.55]));
    }
    for (const k of cuts) for (const up of [1, -1]) {
      const zc = up > 0 ? zBot : zTop, y = a + s * k;
      cover(d, B0, [sx * cw / 2, y - 0.2, zc], [sx * cw / 2, y + 0.2, zc], [-sx, 0, 0], [0, 0, up], chord[0] * 0.95, Math.max(0.006, chord[1]), 3);
    }
  }
  B0.done();
  return { ...S, tips, built, chord, leg, bl, z0: Z0 };
}

/* ---- Tubular poles, and H sections ---- */
export function postGantry(g, o) {
  const { ya, yb, zBot, gd, peak, loads: F, h: hsec } = o, bd = r2(Math.max(0.45, gd * 0.7)), zTop = zBot + bd, tips = [], built = [], d = new Detail(g);
  const rb = r2((0.17 + 0.006 * zTop) * F.k), rt = Math.min(0.3, r2(Math.max(0.12, rb * 0.65)));
  const [h, b, tw, tf] = hsec ? wideFor(F.M) : [2 * rb, 2 * rb, 0, 0];
  const rAt = z => rb + (rt - rb) * Math.max(0, z - 0.37) / (zTop - 0.37);
  // The peak: a pipe on the pole's top flange, stout enough for the earthwire's pull
  const pr = hsec ? Math.min(0.14, Math.max(0.05, Math.sqrt(1.5 * F.E * peak / 165e3 / (Math.PI * 0.008)))) : Math.min(rt, 0.11), prAt = z => pr + (0.05 - pr) * (z - zTop) / Math.max(0.01, peak);
  const hx = z => z > zTop ? prAt(z) : hsec ? h / 2 : rAt(z), hy = z => z > zTop ? prAt(z) : hsec ? b / 2 : rAt(z);
  const ax = h + (hsec ? 0.7 : 0.6), ay = b + 0.6, S = { kind: hsec ? 'hsec' : 'tubular', hx, hy, zTop, lw: tf || 0.05, proud: 0, legs: hsec, edge: ax / 2, h, b };
  // The beam bolts to end plates on stubs off the columns
  const end = hsec ? b / 2 + 0.02 : rt + 0.12, pw = hsec ? Math.max(0.34, h) : 0.56, yo = [Math.min(ya, yb), Math.max(ya, yb)];
  for (const y of o.one ? [(ya + yb) / 2] : [ya, yb]) {
    if (o.leg && !o.leg(0, y, zTop, S.kind, peak)) { if (peak > 0) tips.push([0, y, zTop + peak + 0.14]); continue; }
    built.push(y);
    const B = new Bolts(g);
    g.box(0, y, 0, ax, ay, CONC, 'conc');
    if (hsec) {
      g.box(0, y, CONC, h + 0.3, b + 0.2, 0.03, 'steel').only2d = true;
      Object.assign(g.box(0, y, Z0, h, b, zTop - Z0, 'steel'), { only2d: true, column: true });
      steel(d, [0, y, Z0], [0, y, zTop], I(h, b, tw, tf), [1, 0, 0], 'galv');
      const arm = h / 2 + 0.085, nb = F.M / (2 * arm) > 350 ? 4 : 2, rib = nb > 2 ? (b + 0.12) / 4 : b / 2 - 0.01, dia = anchorFor(F.M / (2 * arm) / nb, 300), pts = [];
      plate(d, [0, y, CONC], Z, rrect(h + 0.32, b + 0.2, 0.02), 0.03, 'galv');
      for (const sx of [-1, 1]) {
        for (let i = 0; i < nb; i++) pts.push([sx * arm, y + ((i + 0.5) / nb - 0.5) * (b + 0.12), Z0]);
        // Ribs from the flanges out to the plate's edge, clear of the bolts and of the earth strip
        for (const j of [-1, 1]) gusset(d, [sx * h / 2, y + j * rib, Z0], [sx * 0.14, 0, 0], [0, 0, 0.24], 0.012);
      }
      B.anchors(pts, dia); S.anchor = dia;
      // A rolled length is 12 m: a longer column is spliced with plates on its flanges
      const n = pieces(zTop - Z0, 12);
      for (let i = 1; i < n; i++) for (const sx of [-1, 1]) {
        const z = Z0 + (zTop - Z0) * i / n;
        d.box(sx * (h / 2 + 0.006), y, z - 0.3, 0.012, b * 0.94, 0.6, 'galv');
        B.put([sx, 0, 0], [-0.24, -0.16, -0.08, 0.08, 0.16, 0.24].flatMap(k => [-1, 1].map(j => [sx * (h / 2 + 0.012), y + j * b * 0.32, z + k])), 0.02);
      }
      plate(d, [0, y, zTop], Z, rrect(h + 0.04, b + 0.04, 0.01), 0.014, 'galv');
      if (peak > 0) { plate(d, [0, y, zTop + 0.014], Z, rrect(2 * pr + 0.16, 2 * pr + 0.16, 0.015), 0.012, 'galv'); B.put(Z, [-1, 1].flatMap(i => [-1, 1].map(j => [i * (pr + 0.05), y + j * (pr + 0.05), zTop + 0.026]))); }
    } else {
      const w = 2 * rb + 0.3, ra = rb + 0.085, k = w * 0.16;
      for (const [z, s, t] of [[CONC, 2 * rb + 0.35, 0.03], [Z0, 2 * rb + 0.25, 0.04]]) g.box(0, y, z, s, s, t, 'steel').only2d = true;
      // The base plate, on levelling nuts clear of the concrete, and its ring of anchors
      const nb = [8, 12, 16].find(n => 2 * F.M / (n * ra) <= 1121 * 0.3) || 16, dia = anchorFor(2 * F.M / (nb * ra), 300), ring = z => circle(ra, nb).map(([x, v]) => { const t = Math.PI / nb, C = Math.cos(t), D = Math.sin(t); return [x * C - v * D, y + x * D + v * C, z]; });
      plate(d, [0, y, Z0], Z, [[-w / 2 + k, -w / 2], [w / 2 - k, -w / 2], [w / 2, -w / 2 + k], [w / 2, w / 2 - k], [w / 2 - k, w / 2], [-w / 2 + k, w / 2], [-w / 2, w / 2 - k], [-w / 2, -w / 2 + k]], 0.04, 'steel');
      B.put(Z, ring(CONC), Math.min(0.83 * dia, 0.031)); B.anchors(ring(0.37), dia); S.anchor = dia; S.anchors = nb;
      g.cyl(0, y, 0.37, rb, zTop - 0.37, 'steel', rt);
      // Bolted flanges where a pole is longer than a transported length
      const n = Math.floor((zTop - Z0) / 7);
      for (let i = 1; i <= n; i++) {
        const z = Z0 + (zTop - Z0) * i / (n + 1), r = rAt(z);
        for (const s of [0, 1]) d.cyl(0, y, z - 0.025 + s * 0.026, r + 0.065, 0.024, 'steel');
        for (const s of [1, -1]) B.put([0, 0, s], circle(r + 0.035, 12).map(([x, v]) => [x, y + v, z + s * 0.025]), 0.018);
      }
      if (peak > 0) d.cyl(0, y, zTop - 0.022, rt + 0.06, 0.022, 'steel'), d.cyl(0, y, zTop, rt + 0.06, 0.022, 'steel'), B.put(Z, circle(rt + 0.033, 8).map(([x, v]) => [x, y + v, zTop + 0.022]), 0.016);
      else d.cyl(0, y, zTop, rt + 0.01, 0.01, 'steel');
      // Handhole with its cover, and an earth boss under it
      const r9 = rAt(0.9);
      d.box(-r9 + 0.01, y, 0.72, 0.05, 0.19, 0.38, 'steel');
      plate(d, [-r9 - 0.015, y, 0.91], [-1, 0, 0], rrect(0.17, 0.36, 0.05), 0.006, 'steel');
      B.put([-1, 0, 0], [-1, 1].map(s => [-r9 - 0.021, y, 0.91 + s * 0.14]), 0.01);
      const zc = zBot - 0.08, rr = rAt(zc + bd / 2) + 0.03;
      g.cyl(0, y, zc, rr, bd + 0.16, 'steel').only2d = true;
    }
    if (peak > 0) {
      g.cyl(0, y, zTop + (hsec ? 0.026 : 0), pr, peak - (hsec ? 0.026 : 0), 'steel', 0.05);
      d.cyl(0, y, zTop + peak, 0.055, 0.008, 'steel');
      g.cyl(0, y, zTop + peak, 0.03, 0.14, 'steel').only2d = true;
      tips.push([0, y, zTop + peak + 0.14]);
    }
    B.done();
  }
  // One column: the beam is a crossarm, an arm bolted to the column's stub each side
  if (o.one) {
    const B = new Bolts(g), zm = zBot + bd / 2, y0 = (ya + yb) / 2, m = hsec ? 'galv' : 'steel';
    g.box(0, y0, zBot, 0.4, yo[1] - yo[0], bd, 'steel').only2d = true;
    for (const s of [-1, 1]) {
      const y1 = y0 + s * end, y2 = s > 0 ? yo[1] : yo[0], face = rrect(pw, bd, 0.02);
      if (hsec) steel(d, [0, y1, zm], [0, y2, zm], I(bd, 0.3, 0.012, 0.022), Z, m); else steel(d, [0, y1, zm], [0, y2, zm], rhs(bd, 0.4, 0.012), Z, m);
      for (const k of [0, -1]) plate(d, [0, y1 + s * k * 0.02, zm], [0, s, 0], face, 0.019, m);
      plate(d, [0, y2, zm], [0, s, 0], rrect(0.4, bd, 0.02), 0.01, m);
      B.put([0, s, 0], [-1, 1].flatMap(i => [-0.36, 0, 0.36].map(v => [i * (pw / 2 - 0.05), y1 + s * 0.02, zm + v * bd])), 0.018);
    }
    B.done();
    return { ...S, tips, built, z0: Z0, rb, rt, bd };
  }
  // The beam and its two bolted joints
  const B = new Bolts(g), a = yo[0] + end, q = yo[1] - end, zm = zBot + bd / 2;
  g.box(0, (ya + yb) / 2, zBot, 0.4, Math.abs(yb - ya) - (hsec ? b : 2 * rt - 0.1), bd, 'steel').only2d = true;
  if (hsec) steel(d, [0, a + 0.016, zm], [0, q - 0.016, zm], I(bd, 0.3, 0.012, 0.022), Z, 'galv');
  else steel(d, [0, a + 0.02, zm], [0, q - 0.02, zm], rhs(bd, 0.4, 0.012), Z, 'steel');
  for (const [y, s] of [[a, 1], [q, -1]]) {
    const t = hsec ? 0.016 : 0.02, m = hsec ? 'galv' : 'steel', face = rrect(pw, bd, 0.02);
    for (const k of [0, -1]) plate(d, [0, y + s * k * t, zm], [0, s, 0], face, t * 0.96, m);
    if (!hsec) d.box(0, y - s * (t + 0.05 + rt / 4), zm - bd / 2 + 0.03, 0.3, 0.1 + rt / 2, bd - 0.06, m);
    const xs = hsec && pw < 0.4 ? 0.07 : pw / 2 - 0.04, row = [-0.36, 0, 0.36];
    B.put([0, s, 0], [-1, 1].flatMap(i => row.map(v => [i * xs, y + s * t, zm + v * bd])), 0.018);
  }
  B.done();
  return { ...S, tips, built, z0: Z0, rb, rt, bd };
}

/* ---- What is fixed to a column ---- */
/* A bar across the column's face on the side s of the axis ax ('x' or 'y') at height z, its outer
   face `back` from the column's centre: flat on the legs, on packers clear of the braces that stand
   proud of them, or a bracket on a band round a pole. Its bolts are left out behind a sign, whose half
   width is hid. */
function mount(d, B, S, y, ax, s, z, back, hid = 0) {
  const across = ax === 'x', d0 = across ? S.hx(z) : S.hy(z), gap = back - d0, half = (across ? S.hy(z) : S.hx(z)) - S.lw / 2;
  const box = (off, side, deep, wide, high) => across ? d.box(s * (off + deep / 2), y + side, z - high / 2, deep, wide, high, 'galv') : d.box(side, y + s * (off + deep / 2), z - high / 2, wide, deep, high, 'galv');
  const n = across ? [s, 0, 0] : [0, s, 0], at = v => across ? [s * back, y + v, z] : [v, y + s * back, z];
  if (!S.legs) { d.cyl(0, y, z - 0.018, d0 + 0.004, 0.036, 'galv', d0 + 0.004); box(d0 - 0.02, 0, gap + 0.02, 0.09, 0.05); return; }
  if (gap > 0.05 && S.kind === 'lattice') { box(back - 0.008, 0, 0.008, 2 * half + S.lw, 0.05); for (const i of [-1, 1]) box(d0, i * half, gap - 0.008, 0.05, 0.05); } else box(d0, 0, gap, 2 * half + S.lw, 0.045);
  if (half > hid) B.put(n, [-1, 1].map(i => at(i * half)), 0.011);
}
/* The fittings of the column at y: so the side away from the bay, climb whether the step bolts are on
   it, board whether the bay's name is, opgw whether an optical earthwire comes down it. */
export function columnFittings(g, S, y, { climb, board, opgw, peak }) {
  const d = new Detail(g), B = new Bolts(g), so = Math.sign(y) || 1, { hx, hy, zTop } = S, top = zTop + peak, lat = S.kind === 'lattice';
  /* Copper earth strips from the grid, up either side of the pier, over the base plate and bolted to
     a leg above it (a strip a side: two at the least, on a vertical face clear of the ground) */
  for (const s of [-1, 1]) {
    const yl = lat ? y + s * so * (hy(1) - S.lw / 2) : y, e = S.edge + 0.006;
    d.box(s * e, yl, -0.6, 0.006, 0.04, 0.6 + CONC, 'cu').earthTail = true;
    const low = S.kind === 'tubular' ? 0.1 : 0, base = low ? S.rb + 0.16 : lat ? hx(Z0) + S.shoe / 2 - 0.3 * S.lw + 0.008 : S.h / 2 + 0.168, zp = low ? 0.375 : Z0 + 0.005, off = lat ? Math.max(0.008, S.leg[1]) + 0.004 : 0.004;
    const path = [[e, 0.27], [e, CONC + 0.005], [base, CONC + 0.005], [base, zp], [hx(zp) + off, zp], [hx(0.58) + off, 0.58 - low], [hx(0.63) + 0.004, 0.63 - low], [hx(0.78) + 0.004, 0.78 - low]];
    d.ext([0, yl - s * 0.02, 0], [0, s, 0], 0.04, strip(path.map(([x, z]) => [x, -z]), 0.005), 'cu', { u: [s, 0, 0] });
    B.put([s, 0, 0], [0.67, 0.74].map(z => [s * (hx(z) + 0.006), yl, z - low]), 0.012);
  }
  /* Step bolts from 2.5 m to the top, 0.4 m apart, turn about on the two legs of one corner angle
     (two sides of a pole, or of a flange), and a safety line clear of them */
  if (climb && zTop > 3) {
    const nuts = [[], []], heads = [[], []];
    const dirs = lat ? [[-1, 0, 0], [0, -1, 0]] : S.kind === 'hsec' ? [[-1, 0, 0], [-1, 0, 0]] : [norm([-0.5, -1, 0]), norm([0.5, -1, 0])];
    for (let z = 2.5, i = 0; z < top - 0.25; z += 0.4, i++) {
      const j = i % 2, X = hx(z), Y = hy(z), a = dirs[j], w = lat ? 0.025 + S.lw * 0.2 : 0;
      const p = lat ? (j ? [-X + w, y - Y, z] : [-X, y - Y + w, z]) : S.kind === 'hsec' && z < zTop ? [-X, y + (j ? 1 : -1) * Y * 0.62, z] : go([0, y, z], a, X);
      g.cylAx(p, go(p, a, 0.15), 0.008, 'galv');
      nuts[j].push(p); heads[j].push(go(p, a, 0.142));
    }
    dirs.forEach((a, j) => { B.put(a, nuts[j], 0.0135); B.put(a, heads[j], 0.012); });
    const c = lat ? [-1, -1] : S.kind === 'hsec' ? [-1, 0] : [0, -1], P = z => [c[0] * (hx(z) + 0.05), y + c[1] * (hy(z) + 0.05), z], zs = [2.6, S.zKink || zTop - 0.1, zTop - 0.1];
    for (let i = 0; i < 2; i++) if (zs[i + 1] - zs[i] > 0.01) d.cylAx(P(zs[i]), P(zs[i + 1]), 0.005, 'steelw');
    const nb = Math.max(2, Math.round((zTop - 2.7) / 5) + 1);
    for (let i = 0; i < nb; i++) { const z = 2.6 + (zTop - 2.7) * i / (nb - 1), p = P(z); d.box(p[0] - c[0] * 0.027, p[1] - c[1] * 0.027, z - 0.006, c[0] ? 0.09 : 0.03, c[1] ? 0.09 : 0.03, 0.012, 'galv'); }
  }
  // The anti-climb guard: raked arms at the corners with four strands of barbed wire
  if (zTop > 3) {
    const z0 = 2.33, z1 = 2.6, X = hx(climb ? 0 : 2.45) + 0.25, Y = hy(climb ? 0 : 2.45) + 0.25, x0 = lat || S.legs ? hx(z0) - 0.01 : hx(z0) * 0.7, y0 = lat || S.legs ? hy(z0) - 0.01 : hy(z0) * 0.7, barbs = [];
    g.box(0, y, 2.3, 2 * X, 2 * Y, 0.3, 'fence').only2d = true;
    const at = (k, sx, sy) => [sx * (x0 + (X - x0) * k), y + sy * (y0 + (Y - y0) * k), z0 + (z1 - z0) * k + 0.012];
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
      const p = at(0, sx, sy), q = at(1, sx, sy);
      steel(d, go(p, Z, -0.012), go(q, Z, -0.012), L(0.035, 0.035, 0.005), Z, 'galv');
    }
    if (!S.legs) d.cyl(0, y, z0 - 0.04, hx(z0) + 0.005, 0.07, 'galv');
    for (const k of [0.4, 0.6, 0.8, 0.98]) {
      const c = [at(k, -1, -1), at(k, 1, -1), at(k, 1, 1), at(k, -1, 1)];
      d.tube([...c, c[0]], 0.0028, 'galv');
      if (k === 0.98 || k === 0.6) for (let i = 0; i < 4; i++) { const p = c[i], q = c[(i + 1) % 4], n = Math.round(Math.hypot(...sub(q, p)) / 0.8); for (let j = 1; j < n; j++) barbs.push(p.map((v, m) => v + (q[m] - v) * j / n - (m === 2 ? 0.006 : 0))); }
    }
    B.put(Z, barbs, 0.012);
  }
  // Signs on the bay side: do not climb on every column, and the bay's name under it on one
  const sign = (z, w, h, kind, bars) => {
    const back = S.hx(z - h / 2) + S.proud + 0.008;
    for (const zb of bars) mount(d, B, S, y, 'x', -1, zb, back, w / 2);
    placard(g, [-back - 0.004, y, z], [-1, 0, 0], w, h, kind, { back: 'alu' });
  };
  sign(2.0, 0.3, 0.45, 'climb', [1.86, 2.14]);
  if (board) sign(1.44, 0.6, 0.2, 'bay', [1.44]);
  /* The optical earthwire down the outer face: over the peak, down a corner in clamps 1.5 m apart, to
     its splice box, with the spare coiled above it and the fibre cable on down in a guard pipe */
  if (opgw) {
    const zb = 3.2, ox = z => lat ? hx(z) - 0.03 : S.kind === 'hsec' && z < zTop ? S.h / 2 - S.lw / 2 : 0, back = Math.max(0.04, S.proud), W = 0.2 - back, P = z => [ox(z), y + so * (hy(z) + 0.032), z];
    const pts = [[0.3, y, top + 0.12], [0.33, y + so * 0.12, top - 0.05]], bx = ox(zb), by = y + so * (hy(zb) + back + W / 2);
    for (let z = top - Math.min(0.5, peak * 0.4); z > zb + 1.6; z -= 1.5) { const p = P(z); pts.push(p); d.box(p[0], y + so * (hy(z) + 0.022), z - 0.025, 0.04, 0.046, 0.05, 'galv'); }
    // (it leaves the last clamp for the coil, and the coil for the box)
    const cz = zb + 1.05, R = 0.33, cy = y + so * (hy(cz) + back + 0.03);
    pts.push([bx + R * 0.9, cy, cz + 0.2], [bx + R, cy, cz]);
    g.tube(pts, 0.009, 'alu');   // (aluminium-clad: not one of the yard's earthwire spans)
    d.add({ k: 'ring', c: [bx, cy, cz], R, r: 0.024, a: [0, 1, 0], sg: [6, 24], m: 'alu' });
    for (const z of [cz + R - 0.01, cz - R + 0.01]) mount(d, B, S, y, 'y', so, z, hy(z) + back);
    d.box(bx, y + so * (hy(cz) + back + 0.004), cz - R - 0.03, 0.05, 0.008, 2 * R + 0.06, 'galv');
    g.box(bx, by, zb, 0.4, W, 0.55, 'cab');
    d.box(bx, by, zb + 0.55, 0.44, W + 0.05, 0.012, 'cab');
    for (const z of [zb + 0.1, zb + 0.45]) mount(d, B, S, y, 'y', so, z, hy(z) + back);
    d.cylAx([bx - 0.1, cy, zb + 0.55], [bx - 0.1, cy, cz - R * 0.94], 0.009, 'alu');
    const px = S.legs ? bx + 0.1 : bx;
    g.cylAx([px, by, zb], [px, by, CONC], 0.03, 'galv');
    for (const z of [1.2, 2.15]) mount(d, B, S, y, 'y', so, z, Math.abs(by - y) - 0.03);
    d.cylAx([px, by, CONC], [px, by, -0.3], 0.05, 'duct');
  }
  B.done();
}

/* The plate a phase's string shackles to. Lattice: flat under the bottom chord, bolted up through it,
   its tongue out past the face with an upright pin. A beam: a vang square to it, the pin level. Gives
   { from, up }: the pin's centre and whether it stands upright. pin is the string's end in the layout. */
export const HOLE = 0.075;
export function strainHole(style, pin) {
  return style === 'lattice' ? { from: [pin[0] + HOLE, pin[1], pin[2] - 0.05 - 0.008], up: true } : { from: [pin[0] + HOLE, pin[1], pin[2]], up: false };
}
export function strainPlate(g, S, style, pin, k) {
  const { from } = strainHole(style, pin), d = new Detail(g), y = pin[1], face = pin[0], r = 0.05 * k, t = 0.016 * k, hole = [circle(0.014 * k, 10, HOLE, 0)];
  const tongue = lug(HOLE, 2 * r).pg.slice(1, -1);
  if (style === 'lattice') {
    const l = S.chord[0], w = 0.13 + r;
    g.box(face + 0.02 - 0.03, y, from[2] - 0.008, 0.2, 0.14, 0.016, 'galv').only2d = true;
    plate(d, [face, y, pin[2] - 0.05 - t], Z, { pg: [[-l - 0.02, -w], [-0.005, -w], ...tongue, [-0.005, w], [-l - 0.02, w]], holes: hole }, t, 'galv', { u: [1, 0, 0] });
    const q = bolts(g, [-0.85, -0.45, 0.45, 0.85].map(v => [face - l * 0.55, y + v * w, pin[2] - 0.05 - t]), [0, 0, -1], M16 * 1.1);
    if (q) q.plain = true;
    return;
  }
  // (an H beam's vang fills the space between its flanges, a box beam's is welded to its side)
  const h = style === 'hsec', x0 = h ? -face + 0.006 : -0.004, e = h ? -face + 0.15 : 0.001, lo = h ? -0.028 : -0.04, hi = h ? S.bd - 0.072 : 0.14;
  g.box(face + 0.02, y, pin[2] - 0.07, 0.2, 0.022, 0.17, 'galv').only2d = true;
  plate(d, [face, y + t / 2, pin[2]], [0, -1, 0], { pg: [[x0, lo], [e, lo], ...tongue, [e, hi], [x0, hi]], holes: hole }, t, h ? 'galv' : 'steel', { u: [1, 0, 0] });
}
/* The head of a peak: a plate up from its cap towards the line and one towards the other peak, each
   with a shackle to its tension clamp. tip is the clamps' point, cap the height of the cap plate. */
export function peakHead(g, tip, cap, sy, wire = 0.012) {
  const d = new Detail(g), z = tip[2] - 0.05, h = z + 0.04 - cap;
  g.box(tip[0] + 0.05, tip[1], z - 0.06, 0.34, 0.016, 0.12, 'galv').only2d = true;
  for (const [u, fall] of [[[1, 0, 0], 0.136], [[0, sy, 0], 0.06]]) {
    const n = cross(u, Z), on = k => go(go(tip, u, k), Z, -fall * k), c = [tip[0], tip[1], cap];
    plate(d, go(c, n, -0.006), n, { pg: [[-0.1, 0], [0.1, 0], [0.16, h - 0.07], [0.16, h], [0.08, h], [-0.1, h * 0.5]], holes: [circle(0.012, 10, 0.13, h - 0.04)] }, 0.012, 'galv', { u });
    const p0 = [tip[0] + u[0] * 0.13, tip[1] + u[1] * 0.13, z], p1 = on(0.26), p2 = on(0.6), e = norm(sub(p1, p0));
    shackle(g, p0, e, n, 0.02, 0.11, 0.009);
    d.cylAx(go(p0, e, 0.1), go(p1, e, 0.04), 0.012, 'galv');
    g.cylAx(p1, p2, 0.022, 'galv', wire);
    // The clamp's keeper on two bolts
    const m = p1.map((v, i) => v + (p2[i] - v) * 0.35), q = d.box(m[0], m[1], m[2] + 0.012, u[0] ? 0.13 : 0.04, u[0] ? 0.04 : 0.13, 0.022, 'galv');
    if (q) bolts(g, [-0.035, 0.035].map(k => go([m[0], m[1], m[2] + 0.034], u, k)), Z, 0.009);
  }
}
/* A dee shackle: its pin at p along n, the bow reaching L along e, half its gap w, of r round bar */
export function shackle(g, p, e, n, w, L, r) {
  const d = new Detail(g), at = (k, s) => go(go(p, e, k), n, s), R = Math.min(w + r, L * 0.5), k0 = L - R, S = w + r;
  d.tube([at(-r, -S), at(k0 * 0.6, -S), ...Array.from({ length: 5 }, (_, i) => { const t = -Math.PI / 2 + i * Math.PI / 4; return at(k0 + R * Math.cos(t), S * Math.sin(t)); }), at(k0 * 0.6, S), at(-r, S)], r, 'galv');
  d.cylAx(at(0, -S - r * 2.2), at(0, S + r * 1.2), r * 1.15, 'galv');
  const q = bolts(g, [at(0, S + r)], n, r * 1.7);
  if (q) q.plain = true;
}
