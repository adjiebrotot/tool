/* Hybrid switchgear module (hyb): one component of the library, in a file of its own (library.js gathers them).
   What it counts as in a bay is in hybrid.js.

   A dead tank breaker with the bay's disconnectors, earthing switches and current transformers built
   on to it in SF6 housings, and air bushings for its only live parts (IEC 62271-205). Its poles stand
   on a frame of their own and it takes the ground of a breaker alone.

   Each end of a pole, from the tank up: a cast neck with ring current transformers round it, the
   housing of a three-position disconnector and earthing switch, the bushing. An end without a
   disconnector has its bushing on the neck (3AP1 DTC, in the maker's section).
   With two bushings to busbars (PASS M0 DBB, Enel's form Y1) a third neck stands at the busbar's end:
   the middle bushing upright, the end ones leaning out, a switch under each, and the drives at the
   line's end. The middle one goes to the busbar over the module, the end one to the busbar behind.

     ratings      PASS M00 72.5 kV 2000 A 31.5 kA, M0 145 and 170 kV 3150 A 40 kA, M0S 245 kV 4000 A
                  50 kA, 420 kV 5000 A 63 kA. 3AP1 DTC 145 kV 3150 A 40 kA, 245 kV 4000 A 63 kA.
                  HYpact 72.5 to 170 kV 2500 A 40 kA. None found under 72.5 kV or over 420 kV
     tank         the dead tank breaker's radius. Necks 0.73 m apart at 145 kV, bushings 14 to 16
                  degrees off upright, terminals 2.3 m apart and 2.7 m over the tank's axis (DTC)
     poles        on a common frame the outer poles are turned out round their tanks, 30 degrees at
                  most (PASS M0 manual: 13 in transport, 30 in service), so that they stand close and
                  their terminals keep the phase spacing. Alike, so the middle one's stand higher
     bushings     1.30 m of arcing distance at 145 kV and 1.63 m at 170 kV (PASS M0 manual)
     CTs          up to five ring cores an end (PASS M0 manual)
     switches     a motor drive on one pole, rods to the levers of the others, an indicator on the
                  drive and a view port in each housing. The fast-acting earthing switch on the
                  circuit's side is a pin in an insulated housing, strapped to earth
     breaker      a spring drive on the tank's end, one for three poles (M0) or one each (M0S)
     frame        a crossbeam on two columns with crossed ties (M0), two beams on four columns from
                  245 kV (M0S), two columns under each pole on its own. Saddle plates bolted on the
                  beam's sides hold each tank
     mass         PASS M0 145 to 170 kV 2.27 t, M0S 245 kV 10.7 t (makers' declarations). Judged at 72.5 kV
                  and at 420 kV, where no maker's figure was found; one mass for one or two busbar bushings

   Sources: PASS M0 operation manual (ABB, 2013) with its drawings 2GJA708357 (fig. 6: the end bushings
   lean 26 to 27 degrees, the middle one stands upright) and 2GJA700338; ABB PASS brochure (ratings);
   environmental declarations of the PASS M0 (ABB, ANPA 2) and the M0S 245 kV (Hitachi Energy, EPDItaly);
   ABB Review 3/2015, pp. 42 to 47 (M0S 420 kV: insulators 3.6 m long, 350 kg, p. 46; fig. 6, three
   bushings on a common frame) and 4/2005, pp. 36 to 38 (M0 DBB); Siemens 3AP1 DTC brochure; GE HYpact
   brochure L3-0124, 2017 (p. 9, under two busbars); GSCH002 Hybrid Modules ed. 08 (Enel group, 2026),
   Annex C, the limits _audit/parts/hyb.mjs holds the defaults to: feet of the bushings, height and
   spacing of the terminals at 72.5, 145 and 245 kV.
   Judged: the housings' sizes (scaled off the makers' sections against a printed dimension), the tank's
   height, and a frame for each pole over 245 kV (the M0S 420 kV has a common one, on offer in the panel:
   with this yard's phase spacing its tanks stand 4.7 m apart, so it brings nothing closer). */

import { Detail, bolts, boltCircle, placard } from './detail.js';
import { def, STATE, r2, interp, MAT, Geo, PLINTH, pad, anchors, riser, cabinet } from './common.js';
import { beamPlates, hangPlate, NUMBER } from './number-plates.js';
import { gasMonitor, mechCab } from './breakers.js';
import { tank, tankR, shaft, head, bushR, cabH } from './breaker-dead-tank.js';
import { rounded, cross, place } from '../geo.js';
import { rrect, lug, plate, steel, gusset, upn, heb } from './shapes.js';
import { HYB, hasSw, hasCt, hasEs, twoBars } from '../hybrid.js';

const X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1], RAD = Math.PI / 180;
const flat = q => { if (q) q.only2d = true; return q; };                     // for the arrangement drawings alone
const along = (p, d, L) => p.map((v, i) => v + d[i] * L);
// A hose through the points, its corners rounded off
const hose = (p, n = 2) => (n ? hose([p[0], ...p.slice(1).flatMap((b, i) => { const a = p[i], at = f => a.map((v, j) => v + (b[j] - v) * f); return [...(i ? [at(0.25)] : []), ...(i < p.length - 2 ? [at(0.75)] : [])]; }), p[p.length - 1]], n - 1) : p);

/* ---- Its sizes ----------------------------------------------------------------------------------- */
// By Um, m: a bushing (its insulator a little over the arcing distance), a switch's housing, the tank's axis over ground
const BUSH = [[36, 0.55], [72.5, 0.75], [145, 1.4], [170, 1.65], [245, 2.0], [362, 2.95], [420, 3.6], [550, 4.0]];
const HOUSE = [[72.5, 0.34], [145, 0.42], [170, 0.42], [245, 0.7], [420, 0.95], [550, 1.2]];
/* Between the terminals of neighbouring bushings along a pole with three. At least 0.89, 1.725 and 2.475 m
   at 72.5, 145 and 245 kV (GSCH002); 1.8 to 2.0 m up to 170 kV (HYpact). Above, as the clearances grow */
const APART = [[72.5, 1.2], [145, 1.95], [170, 2.05], [245, 2.95], [420, 4.5], [550, 5.5]];
const AXIS = [[170, 1.7], [245, 2.1], [420, 2.45], [550, 2.75]];
// Ring cores on a neck, as the list of them says
export const coresIn = P => Math.max(1, Math.min(5, String(P.cores || '').split(',').filter(s => s.trim()).length));
const two = c => c.Um > 420;                                                 // breaks in series, in a longer tank
/* The module's figures: r the tank's radius, F its flange's, L half its length, sep between its necks,
   u0 to ub along a neck from the tank's axis (foot of the CTs, of the switch, the bushing's flange,
   its base), x and w of a terminal from the pole's middle, along the bay and up the pole. */
export function geom(P, c) {
  const t = P.tilt * RAD, r = tankR(P, c), F = r + 0.038, any = hasCt(P, 'a') || hasCt(P, 'b');
  const Rn = Math.min(0.13 + 0.0002 * c.Um, r * 0.72), Rct = any ? 0.24 + 0.0005 * c.Um : Rn + 0.07, Rds = 0.15 + 0.0006 * c.Um;
  const Lct = any ? 0.14 + 0.08 * coresIn(P) : 0.12, Lds = interp(HOUSE, c.Um)[0], foot = bushR(P).I, Rb = Math.min(foot.r, foot.rc * 1.22) * bushR(P).tp[0];
  // (the housings' lower rims clear the tank's end flange however far they lean)
  const u0 = Math.max(r + 0.1, (F + 0.03 + Rct * Math.sin(t)) / Math.cos(t));
  const out = (u0 + Lct + Lds + 0.24 + P.bushL) * Math.sin(t), wide = Math.max(Rct, Rds, Rb + 0.05), both = twoBars(P);
  /* With two bushings to busbars the middle one stands upright: the necks are as far apart as keeps its
     terminal clear of the ones either side, which are on other conductors */
  const clear = both ? Math.max(2 * wide + 0.1, interp(APART, c.Um)[0] - out) : 0;
  const sep = Math.max(0.35 + 0.0026 * c.Um, 2 * (wide * Math.cos(t) - u0 * Math.sin(t)) + 0.1, clear), sepC = both ? Math.max(2 * wide + 0.1, 0.92 * sep) : 0;
  const L = sep / 2 + 0.3 + 0.001 * c.Um + (two(c) ? 0.3 : 0);
  const end = k => {
    const up = both && k === 'a', q = up ? 0 : t, ds = hasSw(P, k), es = k === 'b' && hasEs(P);
    // (its neck shorter by what the others lose in height as they lean)
    const u1 = u0 + (up ? Math.max(0.12, Lct - (u0 + Lct + Lds + 0.24 + P.bushL) * (1 - Math.cos(t))) : Lct), H = ds ? Lds : es ? 0.3 : 0, u2 = u1 + H, ub = u2 + 0.06, Lc = ub + P.bushL + 0.18;
    return { ds, es, ct: hasCt(P, k), t: q, at: sep / 2 + (k === 'c' ? sepC : 0), u1, u2, H, ub, Lc, x: sep / 2 + (k === 'c' ? sepC : 0) + Lc * Math.sin(q) + 0.12, w: Lc * Math.cos(q) };
  };
  return { t, r, F, Rn, Rct, Rds, Rb, Lct, Lds, u0, sep, sepC, L, a: end('a'), b: end('b'), c: both ? end('c') : null, ppMin: 2 * Math.max(Rct, Rds) + 0.25 };
}
// Poles as the module sets them: their spacing and how far the outer ones are turned out
export function poles(P, c) {
  const G = geom(P, c), own = P.frame === 'pole';
  return { G, own, pp: own ? c.p : Math.max(P.pp, G.ppMin), lean: own ? 0 : (P.lean || 0) * RAD };
}
// The breaker's drive on the tank's end: how far it reaches past the end flange, and its size
const DRV = P => ({ w: 0.5, d: 0.56, h: Math.max(0.52, 0.6 * cabH(P)) });
const driveEnd = (P, c, G) => G.L + 0.032 + (two(c) ? G.r * 0.3 : 0.012) + 0.24 + DRV(P).w + 0.03;
/* How far a pole goes either side of the middle of its tank, along the bay: [towards the line, towards
   the busbar]. The drive is at the busbar's end; with two bushings to busbars, at the line's */
const spanOf = (P, c, G) => G.c ? [Math.max(G.b.x + 0.12, driveEnd(P, c, G)), G.c.x + 0.12] : Array(2).fill(Math.max(G.a.x + 0.12, G.b.x + 0.12, driveEnd(P, c, G)));
const reach = (P, c) => { const [p, q] = spanOf(P, c, geom(P, c)); return (p + q) / 2; };
// How far the terminals to the busbar it stands under are from its middle, along the bay
export const tieHalf = (P, c) => { const G = geom(P, c), [p, q] = spanOf(P, c, G); return G.a.x - (q - p) / 2; };

/* ---- A pole's own frame -------------------------------------------------------------------------- */
/* Points and directions of the pole at y, turned lean about its tank's axis (at height zt): x along the
   bay, v across it and w up, before it is turned. */
const poleFrame = (y, zt, lean) => {
  const C = Math.cos(lean), S = Math.sin(lean), dir = (x, v, w) => [x, v * C + w * S, w * C - v * S];
  return { dir, at: (x, v, w) => { const d = dir(x, v, w); return [d[0], y + d[1], zt + d[2]]; } };
};

/* ---- One end of a pole --------------------------------------------------------------------------- */
/* s its end along x, E its figures (geom), sg the side its CT box is on. Gives p(u, o, q): the point u
   along the neck, o outwards from it along the bay and q across. */
function endFrame(fr, s, E) {
  const d = fr.dir(s * Math.sin(E.t), 0, Math.cos(E.t)), e = fr.dir(s * Math.cos(E.t), 0, -Math.sin(E.t)), v = fr.dir(0, 1, 0), b = fr.at(s * E.at, 0, 0);
  return { s, d, e, v, p: (u, o = 0, q = 0) => b.map((k, i) => k + u * d[i] + o * e[i] + q * v[i]) };
}
function housings(g, P, c, G, E, f, sg) {
  const { d, e, v, p } = f, { r, Rn, Rct, Rds, Rb, u0, Lct } = G, fb = Rb + 0.05;
  // The neck, cast on the tank: its foot well inside the shell
  const down = r * 0.55;
  flat(g.cylAx(p(down), p(u0), Rn, 'tank'));
  g.rev(p(0), d, rounded([[down, Rn * 1.2], [r + 0.02, Rn * 1.12, 0.04], [r + 0.07, Rn], [E.u1, Rn]], 4), 'tank', 24);
  if (E.ct) {
    // The ring cores under a rolled sheet cover, open to the air at its foot
    flat(g.cylAx(p(u0), p(E.u1), Rct, 'tank'));
    g.rev(p(u0), d, rounded([[0.03, Rn], [0.03, Rct - 0.012], [0, Rct - 0.012], [0, Rct], [Lct * 0.5, Rct], [Lct * 0.5, Rct + 0.004], [Lct * 0.5 + 0.03, Rct + 0.004], [Lct * 0.5 + 0.03, Rct], [Lct - 0.006, Rct, 0.03], [Lct - 0.006, Rn]], 3), 'alu', 32);
    // Its secondary terminal box, on the side away from the next pole
    const u = u0 + Lct / 2, w = 0.2, h = Math.min(0.24, Lct - 0.03);
    g.ext(p(u, 0, sg * (Rct - 0.03)), v.map(k => k * sg), 0.12, rrect(h, w, 0.02, 2), 'paint', { u: d });
    plate(g, p(u, 0, sg * (Rct + 0.09)), v.map(k => k * sg), rrect(h - 0.02, w - 0.02, 0.015, 2), 0.006, 'alu', { u: d });
    bolts(g, [-1, 1].flatMap(i => [-1, 1].map(j => p(u + i * (h / 2 - 0.028), j * (w / 2 - 0.028), sg * (Rct + 0.096)))), v.map(k => k * sg), 0.007);
  }
  else {
    // (no cores: the neck bare, a flange on its top)
    flat(g.cylAx(p(u0), p(E.u1), Rn, 'tank'));
    g.rev(p(E.u1 - 0.04), d, [[0, Rn - 0.01], [0, Rn + 0.05], [0.034, Rn + 0.05], [0.034, Rn - 0.01]], 'tank', 24);
  }
  if (E.H) {
    // The switch's casting, or a short one for the earthing switch alone: a flange each end, the body between
    const H = E.H, R = E.ds ? Rds : Rb + 0.045, Rf = Math.max(Rn + 0.05, R * 0.86);
    flat(g.cylAx(p(E.u1), p(E.u2), R, 'tank'));
    g.rev(p(E.u1), d, rounded(E.ds
      ? [[-0.006, 0], [-0.006, Rf], [0.028, Rf], [0.028, Rf - 0.045, 0.02], [H * 0.2, R, 0.06], [H * 0.74, R, 0.06], [H * 0.9, Math.min(R, Rb + 0.012), 0.03], [H - 0.03, Math.min(R, Rb + 0.012)], [H - 0.03, fb], [H - 0.001, fb], [H - 0.001, 0]]
      : [[-0.006, 0], [-0.006, fb], [0.028, fb], [0.028, Rb + 0.005, 0.02], [H - 0.03, Rb + 0.005], [H - 0.03, fb], [H - 0.001, fb], [H - 0.001, 0]], 4), 'tank', 28);
    boltCircle(g, p(E.u1 + 0.028), (E.ds ? Rf : fb) - 0.02, 12, d, 0.011);
    if (E.ds) {
      // A view port on each side away from the next pole, to see the contacts by
      const n = v.map(k => k * sg), o = p(E.u1 + H * 0.47, 0, sg * (R - 0.03));
      g.rev(o, n, [[0, 0.07], [0.055, 0.07], [0.055, 0.082], [0.075, 0.082], [0.075, 0.052], [0.062, 0.052], [0.062, 0]], 'alu', 20);
      new Detail(g).cylAx(along(o, n, 0.06), along(o, n, 0.066), 0.052, 'glass');
    }
  }
  // The bushing's flange on top
  flat(g.cylAx(p(E.u2), p(E.ub), fb, 'tank'));
  g.rev(p(E.u2), d, [[0, 0], [0, fb], [0.028, fb], [0.028, Rb + 0.018], [0.06, Rb + 0.012], [0.118, Rb + 0.012], [0.118, Rb - 0.004]], 'alu', 28);
  boltCircle(g, p(E.u2 + 0.028), (fb + Rb + 0.018) / 2 + 0.004, 12, d, 0.012);
  return head(g, P, c, p(E.ub), d, f.s);
}

/* ---- The switches' levers, rods and drives -------------------------------------------------------- */
const TURN = { closed: 40, open: 0, earthed: -40 };                           // of a lever from its middle position, in degrees
/* A row of like switches, one a pole, worked together: fs the ends' frames, u where the shafts stand
   along the necks, o0 where they leave the housings and o the levers' plane; up 1 or -1, the way the
   levers point; ang how far they are turned. drives: which poles have a drive (the rest take their
   turn from it by rods). at(i, u, o, q) gives the drive's cable its start. */
function linkage(g, fs, { u, o0, o, up, ang, drives, st, hB, fast }) {
  const D = new Detail(g), R = Math.min(0.13, hB * 0.55), tip = (f, a) => f.p(u + up * R * Math.cos(a), o + 0.02, R * Math.sin(a));
  const far = (a, b) => Math.hypot(...a.map((k, i) => k - b[i])), mid = drives[0];
  /* A rod keeps its length, so an outer pole's lever, turned out with its pole, takes its own angle:
     the one that leaves the rod as long as it is with both levers at their middle */
  const turn = fs.map((f, i) => {
    if (drives.includes(i)) return ang;
    const from = i < mid ? i + 1 : i - 1, L0 = far(tip(fs[from], 0), tip(f, 0)), q = tip(fs[from], ang);
    let a = ang;
    for (let n = 0; n < 12; n++) { const h = 1e-4, e = far(q, tip(f, a)) - L0, k = (far(q, tip(f, a + h)) - far(q, tip(f, a - h))) / (2 * h); if (Math.abs(k) < 1e-6) break; a -= Math.max(-0.2, Math.min(0.2, e / k)); }
    return Math.abs(a) < 1.2 ? a : ang;
  });
  fs.forEach((f, i) => {
    const { e, d, v } = f, a = turn[i], dir = d.map((k, j) => up * Math.cos(a) * k + Math.sin(a) * v[j]);
    if (fast) {
      /* The pin's housing on an insulating ring, so that the circuit can be tested through it: a copper
         strap over the ring earths it */
      flat(g.cylAx(f.p(u, o0), f.p(u, o - 0.02), 0.08, 'tank'));
      g.rev(f.p(u, o0 - 0.03), e, [[0, 0.07], [0.045, 0.07], [0.045, 0.088], [0.06, 0.088], [0.06, 0]], 'tank', 20);
      g.rev(f.p(u, o0 + 0.03), e, [[0, 0], [0, 0.084], [0.022, 0.084], [0.022, 0]], 'porcg', 20);
      const m = Math.max(0.06, o - o0 - 0.052);
      g.rev(f.p(u, o0 + 0.052), e, [[0, 0], [0, 0.088], [0.014, 0.088], [0.014, 0.066], [m - 0.012, 0.066], [m, 0.054], [m, 0]], 'tank', 20);
      const q = i ? 0.092 : -0.092;
      g.ext(f.p(u, o0 + 0.012, q), v.map(k => k * Math.sign(q)), 0.004, rrect(0.075, 0.03, 0.004, 1), 'cu', { u: e });
    }
    else {
      flat(g.cylAx(f.p(u, o0 - 0.02), f.p(u, o - 0.02), 0.06, 'tank'));
      g.rev(f.p(u, o0 - 0.05), e, [[0, 0.075], [0.06, 0.075], [0.06, 0.06], [o - o0 + 0.03, 0.06], [o - o0 + 0.03, 0]], 'tank', 18);
    }
    D.cylAx(f.p(u, o - 0.03), f.p(u, o + 0.03), 0.02, 'steelw');
    plate(g, f.p(u, o), e, lug(R + 0.02, 0.05, 0.02), 0.014, 'galv', { u: dir });
    plate(g, f.p(u, o + 0.002), e, rrect(0.075, 0.075, 0.03, 3), 0.012, 'galv', { u: dir });
    D.cylAx(along(tip(f, a), e, -0.03), along(tip(f, a), e, 0.012), 0.011, 'steelw');
    if (!drives.includes(i)) {
      // The rod, threaded into an eye at each end, a nut on each for its length
      const from = i < mid ? i + 1 : i - 1, A = tip(fs[from], turn[from]), B = tip(f, a), k = B.map((w, j) => (w - A[j]) / far(A, B));
      g.cylAx(along(A, k, 0.05), along(B, k, -0.05), 0.014, 'galv');
      for (const [q, n] of [[A, 1], [B, -1]]) { D.cylAx(along(q, e, -0.012), along(q, e, 0.012), 0.024, 'steelw'); D.cylAx(q, along(q, k, n * 0.12), 0.011, 'steelw'); D.cylAx(along(q, k, n * 0.055), along(q, k, n * 0.075), 0.02, 'steelw'); }
    }
  });
  // A motor drive in front of its lever, bolted to the housing by four studs, with the position in its window
  const w = 0.28, dep = 0.18, o1 = o + 0.045;
  for (const i of drives) {
    const f = fs[i], { e, d, v } = f, up1 = cross(e, v), sq = Math.sign(up1.reduce((q, k, j) => q + k * d[j], 0));   // (the outline's y, along the neck)
    flat(g.cylAx(f.p(u, o1), f.p(u, o1 + dep), Math.min(w, hB) / 2, 'cab'));
    g.ext(f.p(u, o1), e, dep, rrect(w, hB, 0.02, 2), 'cab', { u: v });
    plate(g, f.p(u, o1 + dep), e, rrect(w + 0.012, hB + 0.012, 0.024, 2), 0.01, 'paint', { u: v });
    for (const a of [-1, 1]) for (const b of [-1, 1]) D.cylAx(f.p(u + a * (hB / 2 - 0.025), 0.05, b * 0.115), f.p(u + a * (hB / 2 - 0.025), o1, b * 0.115), 0.011, 'galv');
    const on = (a, b, k = 0) => f.p(u + b, o1 + dep + 0.01 + k, a), W = Math.min(0.11, hB * 0.55), up2 = sq * 1;
    g.ext(on(0.04, 0), e, 0.008, rrect(W + 0.03, W + 0.03, 0.03, 3), 'rubber', { u: v });
    g.ext(on(0.04, 0, 0.008), e, 0.003, rrect(W, W, 0.02, 2), st === 'closed' ? 'indC' : st === 'earthed' ? 'warn' : 'indO', { u: v });
    const m = W * 0.32, mark = (a, b) => on(0.04 + a, b, 0.014);
    const sym = st === 'open' ? [Array.from({ length: 17 }, (_, k) => mark(m * Math.cos(k * Math.PI / 8), m * Math.sin(k * Math.PI / 8)))]
      : st === 'closed' ? [[mark(0, -m), mark(0, m)]] : [[mark(0, m), mark(0, 0)], [mark(-m, 0), mark(m, 0)], [mark(-m * 0.6, -m * 0.4), mark(m * 0.6, -m * 0.4)], [mark(-m * 0.25, -m * 0.8), mark(m * 0.25, -m * 0.8)]];
    for (const q of sym) g.tube(q, W * 0.05, st === 'earthed' ? 'rubber' : 'alu').only3d = true;
    void up2;
    // The hand crank's socket beside the window
    D.cylAx(on(-0.085, 0), on(-0.085, 0, 0.02), 0.022, 'steelw');
    D.cylAx(f.p(u - hB / 2 - 0.03, o1 + dep / 2), f.p(u - hB / 2, o1 + dep / 2), 0.02, 'brass');
  }
  return { gland: i => fs[i].p(u - hB / 2 - 0.03, o1 + dep / 2), hB, w };
}

/* ---- The frame ------------------------------------------------------------------------------------ */
// A column on its plinth, tubular or an H section, with a head plate at z1; r half its width
function column(g, x, y, z1, r, H) {
  const z0 = PLINTH + 0.025;
  pad(g, x, y, 2 * r + 0.5, PLINTH);
  g.box(x, y, PLINTH, 2 * r + 0.26, 2 * r + 0.26, 0.025, 'steel');
  anchors(g, x, y, z0, 2 * r + 0.26);
  if (H) {
    flat(g.box(x, y, z0, 2 * r, 2 * r, z1 - z0 - 0.02, 'steel'));
    g.ext([x, y, z0], Z, z1 - z0 - 0.02, heb(2 * r), 'galv', { u: X });
    for (const s of [-1, 1]) gusset(g, [x, y + s * r, z0], [0, s * 0.11, 0], [0, 0, 0.2], 0.012);
  } else {
    g.cyl(x, y, z0, r, z1 - z0 - 0.02, 'galv');
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) gusset(g, [x + a * (r - 0.004), y + b * (r - 0.004), z0], [a * 0.12, b * 0.12, 0], [0, 0, 0.26], 0.012);
  }
  g.box(x, y, z1 - 0.02, 2 * r + 0.1, 2 * r + 0.1, 0.02, 'steel');
}
// Crossed ties between two columns at a and b (plan points), from z0 to z1, an ear plate at each end
function ties(g, a, b, r, z0, z1) {
  if (z1 - z0 < 0.35) return;
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]), u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L, 0], n = [-u[1], u[0], 0], D = new Detail(g);
  for (const s of [-1, 1]) {
    const o = s * 0.018, P = (q, k, z) => [q[0] + u[0] * k + n[0] * o, q[1] + u[1] * k + n[1] * o, z];
    const p = P(s > 0 ? a : b, s * (r + 0.05), z0), q = P(s > 0 ? b : a, -s * (r + 0.05), z1);
    g.cylAx(p, q, 0.017, 'galv');
    for (const [c, k] of [[p, s], [q, -s]]) { D.ext(along(along(c, u, -k * 0.06), n, -Math.sign(o) * 0.006 - 0.005), n, 0.01, [[0, -0.06], [k * 0.11, -0.035], [k * 0.11, 0.035], [0, 0.06]], 'galv', { u }); D.cylAx(along(c, n, -0.03), along(c, n, 0.03), 0.012, 'steelw'); }
  }
}
// Two channels back to back along y at x, ya to yb, their top at zb: the beam the tanks' saddles are bolted to
function beam(g, x, ya, yb, zb, bh, bw) {
  const S = upn(bh), gap = Math.max(0.02, bw / 2 - S[1][0]), D = new Detail(g);
  flat(g.box(x, (ya + yb) / 2, zb - bh, bw, yb - ya, bh, 'steel'));
  for (const s of [-1, 1]) steel(g, [x + s * gap, s > 0 ? ya : yb, zb - bh / 2], [x + s * gap, s > 0 ? yb : ya, zb - bh / 2], S.map(v => [-v[0], v[1]]).reverse(), Z, 'steel');
  return y => D.box(x, y, zb - bh + 0.01, 2 * gap, 0.012, bh - 0.02, 'steel');                                  // a batten between them
}
/* A tank's saddle on the beam at x: a plate each side of the beam, cut to the shell and turned out with
   the pole, bolted through the channels' webs. */
function saddle(g, x, y, zt, r, zb, bh, bw, lean) {
  const S = Math.sin(lean), C = Math.cos(lean), h = zt - zb + bh * 0.5, w0 = h / C, m = 8, a = 0.72, R = r + 0.003, D = new Detail(g);
  const top = Array.from({ length: m + 1 }, (_, i) => { const k = -Math.PI / 2 + a - 2 * a * i / m; return [R * Math.cos(k), R * Math.sin(k)]; }), wt = R * Math.cos(-Math.PI / 2 + a);
  const low = Math.max(0.13, wt * 0.62), pg = [[-low, -w0 - 0.06], [low, -w0 - 0.06], [low, -w0 + 0.05], ...top, [-low, -w0 + 0.05]];
  const u = [0, C, -S], yb = y - h * S / C;
  for (const s of [-1, 1]) {
    const at = [x + s * (bw / 2 + 0.001), y, zt];
    g.ext(s > 0 ? at : along(at, X, -0.014), X, 0.014, pg, 'galv', { u });
    bolts(g, [-1, 1].map(k => [x + s * (bw / 2 + 0.015), yb + k * 0.075, zt - h - k * 0.075 * S / C * 0.5]), [s, 0, 0], 0.013);
    // A welded strip along the shell, turned over the plate's edge
    const arc = f => top.map(([v, w]) => [v * f, w * f]);
    g.ext(s > 0 ? at : along(at, X, -0.05), X, 0.05, [...arc(1), ...arc(1.05).reverse()], 'tank', { u });
  }
  flat(g.box(x, (y + yb) / 2, zb - 0.02, bw + 0.03, 2 * wt * 0.8, Math.max(0.05, zt - r * 0.8 - zb + 0.02), 'steel'));
  void D;
}

// Its mass, three poles on their frame, kg: 2270 for the 145 to 170 kV module, 10 689 at 245 kV (makers' declarations). At 72.5 and 420 kV judged
export const hybMass = Um => Math.round(interp([[72.5, 1700], [145, 2270], [170, 2270], [245, 10690], [420, 17000]], Um)[0] / 100) * 100;

def({
  type: 'hyb', name: 'Hybrid switchgear module', short: 'Hybrid module', group: 'switch', desig: 'Q0', role: 'series', kind: 'bay', oneFrame: true, tieHalf,
  params: [
    Object.assign({}, STATE('hyb'), { label: 'Breaker, normally' }),
    { k: 'Ir', label: 'Rated current', unit: 'A', min: 50, max: 12000, step: 50, def: c => c.Irf || 2000, tip: 'Of the breaker, the switches and the bushings alike. Makers go to 5000 A.' },
    { k: 'Isc', label: 'Short-circuit breaking current', unit: 'kA', min: 1, max: 125, step: 0.5, def: c => c.Ik || 40, tip: 'Also what its switches carry for a short time. Preferred: 31.5, 40, 50, 63 kA.' },
    { k: 'sides', label: 'Disconnectors', opts: [['both', 'Both sides'], ['a', 'Busbar side'], ['b', 'Line side']], def: () => HYB.sides, tip: 'Each is combined with an earthing switch for the breaker\'s side of it.',
      tipOpts: P => ({ a: 'the line side needs a disconnector of its own in the bay.', b: P.bars === 'two' ? 'the two to the busbars stay.' : 'the busbar side needs disconnectors of its own in the bay, one for each busbar.' }) },
    { k: 'bars', label: 'Busbar bushings', opts: [['one', 'One'], ['two', 'Two, for a double busbar']], def: () => HYB.bars, tip: 'Two have a disconnector each, and choose the busbar in place of the bay\'s own two.' },
    { k: 'swA', label: 'Busbar side, normally', opts: [['closed', 'Closed'], ['open', 'Open'], ['earthed', 'Earthed']], def: () => HYB.swA, when: P => P.sides !== 'b' || P.bars === 'two' },
    { k: 'swC', label: 'Rear busbar, normally', opts: [['closed', 'Closed'], ['open', 'Open'], ['earthed', 'Earthed']], def: () => HYB.swC, when: P => P.bars === 'two', tip: 'Its disconnector to the busbar behind the one it stands under.' },
    { k: 'swB', label: 'Line side, normally', opts: [['closed', 'Closed'], ['open', 'Open'], ['earthed', 'Earthed']], def: () => HYB.swB, when: P => P.sides !== 'a' },
    { k: 'es', label: 'Line earthing switch', opts: [['b', 'Fast acting'], ['none', 'None']], def: () => HYB.es, tip: 'Earths the circuit. It can close onto a live one without damage.' },
    { k: 'earthB', label: 'Line earthing, normally', opts: [['open', 'Open'], ['closed', 'Closed']], def: () => HYB.earthB, when: P => P.es === 'b' },
    { k: 'cts', label: 'Current transformers', opts: [['b', 'Line side'], ['a', 'Busbar side'], ['both', 'Both sides'], ['none', 'None']], def: () => HYB.cts,
      tipOpts: P => P.bars === 'two' ? { a: 'with two busbar bushings they stay on the line side.', both: 'with two busbar bushings they stay on the line side.' } : { both: 'the zones of the busbar and the line overlap across the breaker.' } },
    { k: 'ratio', label: 'CT ratio', text: true, def: c => { const I = c.Irf || 1250; return `${I}-${Math.round(I / 2)}/1 A`; }, when: P => P.cts !== 'none' },
    { k: 'cores', label: 'CT cores', text: true, def: () => '5P20, 5P20, 0.5, 0.2S', eg: ['0.2S', '5P20, 5P20, TPY, 0.5, 0.2S'], when: P => P.cts !== 'none', tip: 'Class of each, on each side that has them. Five fit at most.' },
    { k: 'frame', label: 'Poles', opts: [['common', 'Common frame'], ['pole', 'A frame per pole']], def: c => c.Um <= 245 ? 'common' : 'pole', tip: 'Makers build both at 245 kV.' },
    { k: 'mech', label: 'Breaker drive', opts: [['common', 'One for three poles'], ['pole', 'One per pole']], def: c => c.Um <= 170 ? 'common' : 'pole', when: P => P.frame !== 'pole', tipOpts: { pole: 'needed for single-pole reclosing.' } },
    MAT,
    { k: 'bushL', label: 'Bushing length', unit: 'm', min: 0.5, max: 8, step: 0.05, def: c => r2(interp(BUSH, c.Um)[0]), tip: 'A little over the strike distance to ground.' },
    { k: 'tilt', label: 'Bushing tilt', unit: '°', min: 12, max: 35, step: 1, def: () => 18, tip: 'Of each bushing from the pole\'s upright, along the bay.' },
    { k: 'pp', label: 'Pole spacing', unit: 'm', min: 0.75, max: 6, step: 0.05, def: (c, P) => { const G = geom(P, c); return r2(Math.ceil(Math.max(G.ppMin, c.p - (G.a.w + G.b.w) / 4) * 20 - 1e-6) / 20); }, when: P => P.frame !== 'pole', tip: 'Of the tanks, closer than the yard\'s phase spacing.' },
    { k: 'lean', label: 'Outer pole lean', unit: '°', min: 0, max: 35, step: 0.5, def: (c, P) => {
      if (P.frame === 'pole') return 0;
      const G = geom(P, c), k = ((c.p || P.pp) - Math.max(P.pp, G.ppMin)) / ((G.a.w + G.b.w) / 2);
      return k <= 0 ? 0 : Math.min(35, Math.round(Math.asin(Math.min(0.57, k)) / RAD * 2) / 2);
    }, when: P => P.frame !== 'pole', tip: 'Of the whole pole, to bring its terminals to the yard\'s phase spacing.' },
    { k: 'tankZ', label: 'Tank axis height', unit: 'm', min: 1.7, max: 6, step: 0.05, def: c => r2(Math.round(interp(AXIS, c.Um)[0] * 20) / 20) },
  ],
  len: (P, c) => 2 * reach(P, c) + 0.1,
  build(P, ctx) {
    const g = new Geo(), D = new Detail(g), c = ctx.c, { G, own, pp, lean } = poles(P, c), { r, F, L } = G, zt = P.tankZ, term = [];
    /* With two bushings to busbars it is built with its line at -x, where its drives are, and turned
       about at the end where the line is the other way */
    const both = !!G.c, turn = both && (ctx.lineSide || 1) > 0, ph = turn ? ctx.ph.map(y => -y) : ctx.ph;
    const ys = own ? ph.slice() : ph.map(y => Math.sign(y) * pp), line = both ? -1 : ctx.lineSide || 1, big = c.Um > 170;
    const drv = DRV(P), solo = own || P.mech === 'pole', order = ys.map((_, i) => i).sort((a, b) => ys[a] - ys[b]), mid = order[1];
    // The frame's figures: the beams' tops, depth and width, where they stand along the bay
    const bh = Math.min(0.28, 0.18 + 0.0002 * c.Um), bw = big ? 0.18 : 0.2, zb = zt - r - 0.05, zh = zb - bh, rc = 0.075 + 0.00025 * c.Um;
    const xl = own || big ? Math.max(0.42, L - 0.4) : 0, xs = [...(xl ? [-xl, xl] : [0]), ...(both ? [G.c.at] : [])], zr = zb - bh / 2, tw = 0.09;
    const x0 = xs[0], x1 = xs[xs.length - 1], xm = (x0 + x1) / 2, tx = [x0 - bw / 2 - 0.11, x1 + bw / 2 + 0.11];   // (the cable troughs, outside the beams)
    const re = both ? r * 0.92 : r, xe = both ? G.c.at + G.Rn + 0.2 : L;                       // the housing of the third bushing in line with the tank: its radius, where it ends

    /* ---- The poles ---- */
    const F3 = { a: [], b: [], c: [] }, cond = [];
    const fr = ys.map(y => poleFrame(y, zt, Math.sign(y) * lean));
    let end = 0;
    ys.forEach((y, i) => {
      end = tank(g, y, zt, r, L, two(c)).end;
      const sg = y < 0 ? -1 : 1, T = {};
      let lowZ = Infinity, insBase = Infinity, halfW = 0;
      for (const [s, k] of [[-1, line > 0 ? 'a' : 'b'], [1, line > 0 ? 'b' : 'a'], ...(both ? [[1, 'c']] : [])]) {
        const E = G[k], f = endFrame(fr[i], s, E);
        F3[k][i] = f;
        const B = housings(g, P, c, G, E, f, sg);
        T[k === 'c' ? k : s < 0 ? 'a' : 'b'] = B.term;
        lowZ = Math.min(lowZ, B.p2[2]); insBase = Math.min(insBase, B.pb[2]); halfW = Math.max(halfW, B.halfW);
        if (E.ct) cond.push({ i, s, q: f.p(G.u0 + G.Lct / 2 - Math.min(0.24, G.Lct - 0.03) / 2, 0, sg * (G.Rct + 0.03)), d: f.d, sg });
      }
      term.push(T);
      ctx.live.push({ k: i, lowZ, insBase, halfW });
      for (const x of xs) saddle(g, x, y, zt, both && x === x1 ? re : r, zb, bh, bw, Math.sign(y) * lean);
      if (both) {
        // Past the breaker, behind a barrier insulator between two flanges: the housing the third bushing stands on
        const p0 = L + 0.032, n = 2 * Math.round(4 + F * 13), at = x => [x, y, zt];
        flat(g.cylAx(at(p0), at(xe), re, 'tank')); flat(g.cylAx(at(xe - 0.05), at(xe + 0.03), F, 'tank'));
        g.rev(at(p0), X, rounded([[0, 0], [0, F - 0.006], [0.03, F - 0.006], [0.03, F], [0.07, F], [0.07, re, 0.03], [xe - p0 - 0.05, re, 0.02], [xe - p0 - 0.05, F], [xe - p0 + 0.03, F], [xe - p0 + 0.03, re * 0.9], [xe - p0 + 0.042, re * 0.7], [xe - p0 + 0.042, 0]], 3), 'tank', 32);
        boltCircle(g, at(p0 + 0.07), r + 0.02, n, X, 0.012); boltCircle(g, at(xe + 0.03), r + 0.02, n, X, 0.013);
      }
      // The gas: one compartment a pole, its density monitor on the end away from the drive
      gasMonitor(g, both ? xe + 0.03 : L + 0.032, y - 0.05, zt - r * 0.47, 1);
      for (const x of [-1, 1]) plate(g, [x * 0.09 - 0.007, y, zt + r - 0.012], X, lug(0.09, 0.09, 0.022), 0.014, 'tank', { u: Z });
    });

    /* ---- The switches ---- */
    const drives = own ? [0, 1, 2] : [mid];
    for (const k of both ? ['a', 'b', 'c'] : ['a', 'b']) {
      const E = G[k], f = F3[k], list = own ? [[0], [1], [2]] : [order], s = f[0].s;
      const pull = (gland, i) => cond.push({ i, s, q: gland, d: f[i].d, sg: ys[i] < 0 ? 1 : -1, round: true, f: f[i] });
      const row = o => { for (const l of list) { const fs = l.map(i => f[i]), at = own ? [0] : [1], K = linkage(g, fs, Object.assign({ drives: at }, o)); for (const j of at) pull(K.gland(j), l[j]); } };
      const oL = Math.max(G.Rds + 0.13, G.Rct + 0.05), uS = E.u1 + E.H * (E.es ? 0.29 : 0.46), hB = Math.min(0.3, E.H * 0.36);
      if (E.ds) { const st = k === 'a' ? P.swA : k === 'b' ? P.swB : P.swC; row({ u: uS, o0: G.Rds, o: oL, up: -1, ang: TURN[st] * RAD, st, hB }); }
      if (E.es) row({ u: E.ds ? E.u1 + E.H * 0.7 : E.u1 + E.H * 0.5, o0: E.ds ? G.Rds : G.Rb + 0.005, o: Math.max(oL, (E.ds ? G.Rds : G.Rb) + 0.16), up: 1, ang: (P.earthB === 'closed' ? 40 : 0) * RAD, st: P.earthB === 'closed' ? 'earthed' : 'open', hB: E.ds ? hB : 0.2, fast: true });
    }
    void drives;

    /* ---- The breaker's drive ---- */
    const xd = -(end + 0.12), H0 = Math.min(0.36, 1.35 * r);
    ys.forEach((y, i) => {
      const has = solo || i === mid;
      flat(g.box(-(end + 0.11), y, zt - H0 / 2, 0.26, 0.28, H0, 'tank'));
      g.ext([-end + 0.02, y, zt], [-1, 0, 0], 0.26, rrect(0.28, H0, 0.06, 4), 'tank', { u: Y });
      if (!has) { plate(g, [-(end + 0.24), y, zt], [-1, 0, 0], rrect(0.24, H0 - 0.05, 0.05, 3), 0.012, 'alu'); bolts(g, [-1, 1].flatMap(a => [-1, 0, 1].map(b => [-(end + 0.252), y + a * 0.095, zt + b * (H0 / 2 - 0.06)])), [-1, 0, 0], 0.01); return; }
      // The spring drive in its cabinet, the breaker's position in the window of its door
      const x = -(end + 0.24) - drv.w / 2, z = zt - drv.h * 0.5;
      mechCab(g, x, y, z, drv.w, drv.d, drv.h, [-1, 0], P.state);
      g.p.pop();                                                              // (its door swings over head height)
      cond.push({ i, s: -1, q: [x + drv.w * 0.3, y - drv.d * 0.3, z - 0.02], d: Z, sg: -1, flat: true });
    });
    if (!solo) for (const i of [0, 1]) shaft(g, xd, ys[order[i]] + 0.14, ys[order[i + 1]] - 0.14, zt);

    /* ---- The frame, the cable troughs and the cabinets ---- */
    const post = (x, y) => column(g, x, y, zh, rc, big && !own);
    const pipes = (x, y, zc) => { for (const q of [-0.09, 0.09]) { D.cyl(x + q, y, -0.1, 0.04, zc + 0.1, 'galv'); D.cyl(x + q, y, zc - 0.05, 0.056, 0.05, 'galv'); } };
    const half = pp + F + 0.16, yT = i => (own ? [ys[i] - F - 0.14, ys[i] + F + 0.14] : [-half, half]);
    const trough = (x, y0, y1) => {
      D.box(x, (y0 + y1) / 2, zr - tw / 2, tw, y1 - y0, tw, 'galv');
      const bx = x + (x < xm ? 0.11 : -0.11), n = own ? [y0 + 0.04, y1 - 0.04] : [y0 + 0.1, -pp / 2, pp / 2, y1 - 0.1];   // (carried on brackets off the beam)
      for (const y of n) D.box((x + bx) / 2, y, zr - tw / 2 - 0.012, 0.13, 0.05, 0.012, 'galv');
    };
    const lcc = (x, y, w, d, h, zc, back) => {
      mechCab(g, x, y, zc, w, d, h, [0, 1], null);
      for (const z of [zc + h * 0.16, zc + h * 0.84]) for (const q of back.xs) D.box(q, (back.y + y - d / 2) / 2, z - 0.04, 0.12, y - d / 2 - back.y + 0.004, 0.08, 'galv');
      pipes(x, y, zc);
    };
    const hc = Math.min(1.15, zh - 0.25 - 0.42), zc = Math.min(0.8, Math.max(0.42, zh - 0.25 - hc));
    // The poles' plates on the cable troughs under them, and the module's number between two of them
    const faces = [-1, 1].map(s => [tx[s < 0 ? 0 : 1] + s * tw / 2, s]);
    if (!own) beamPlates(g, faces, ys, zr, 0.16);
    else ys.forEach((y, k) => { for (const [x, s] of faces) {
      hangPlate(g, x, x + s * 0.006, y - (k === mid ? 0.32 : 0), zr, s, ['phase', 0.225, 0.225], { ph: k });
      if (k === mid) hangPlate(g, x, x + s * 0.006, y + 0.1, zr, s, NUMBER);
    } });
    if (own) order.forEach((i, n) => {
      const y = ys[i], last = n === 2;
      for (const x of xs) { post(x, y); const bat = beam(g, x, y - F - 0.12, y + F + 0.12, zb, bh, bw); for (const q of [-1, 1]) bat(y + q * (F + 0.1)); }
      xs.slice(1).forEach((x, j) => ties(g, [xs[j], y], [x, y], rc, PLINTH + 0.4, zh - 0.12));
      riser(g, x1 + rc + 0.01, y, 0.7);
      // The pole's own box for its cables, the module's control cabinet at the last one
      const w = last ? Math.max(0.8, 2 * xl - 0.3) : 0.5, d = last ? 0.45 : 0.28, h = last ? hc : 0.6, z = last ? zc : 0.9, yk = y + rc + 0.07;
      for (const zz of [z + h * 0.16, z + h * 0.84]) D.box(xm, y + rc + 0.03, zz - 0.04, x1 - x0 + 0.1, 0.06, 0.08, 'galv');
      if (last) lcc(xm, yk + d / 2, w, d, h, z, { y: yk - 0.02, xs: [xm - w / 2 + 0.1, xm + w / 2 - 0.1] });
      else { cabinet(g, xm, yk + d / 2, z, w, d, h, false); placard(g, [xm, yk + d, z + h * 0.6], Y, 0.14, 0.1, 'np'); pipes(xm, yk + d / 2, z); }
      for (const s of [-1, 1]) {
        const [y0, y1] = yT(i), xt = tx[s < 0 ? 0 : 1]; trough(xt, y0, y1);
        const xi = xm + s * (w / 2 - 0.12), ye = yk + d / 2, zt1 = z + h + 0.16;
        D.tube(hose([[xt, Math.min(ye, y1 - 0.05), zr - tw / 2], [xt, ye, zt1], [xi, ye, zt1], [xi, ye, z + h]], 1), 0.026, 'galv');
      }
    });
    else {
      const yc = Math.max(0.36, Math.min(0.66 * pp, pp + F - 0.45));
      for (const x of xs) {
        for (const q of [-yc, yc]) post(x, q);
        const bat = beam(g, x, -half, half, zb, bh, bw);
        for (const q of [-half + 0.02, -pp / 2, -yc, yc, pp / 2, half - 0.02]) bat(q);
        ties(g, [x, -yc], [x, yc], rc, PLINTH + 0.4, zh - 0.12);
      }
      for (const q of [-yc, yc]) xs.slice(1).forEach((x, j) => ties(g, [xs[j], q], [x, q], rc, PLINTH + 0.4, zh - 0.12));
      riser(g, x1 + rc + 0.01, yc, 0.7); riser(g, x0 - rc - 0.01, -yc, 0.7, -1);
      /* The control cabinet stands past the end of the beam, clear of the outer tank over it: on two legs
         of its own, tied to the beam by a bracket */
      const w = xl ? 2 * xl + 0.3 : 0.85, d = 0.45, h = Math.min(1.15, zr + 0.5 - 0.45), z = 0.45, yk = half + 0.16, ye = yk + d / 2, zi = zr - tw / 2;
      for (const x of xs.slice(0, xl ? 2 : 1)) D.box(x, (half + yk) / 2 - 0.03, zb - bh, bw * 0.7, yk - half + 0.1, 0.06, 'galv');
      for (const s of [-1, 1]) { pad(g, s * (w / 2 - 0.06), ye, 0.34, PLINTH); D.box(s * (w / 2 - 0.06), ye, PLINTH, 0.18, 0.18, 0.015, 'steel'); D.box(s * (w / 2 - 0.06), ye, PLINTH + 0.015, 0.07, 0.07, z - PLINTH - 0.015, 'galv'); }
      mechCab(g, 0, ye, z, w, d, h, [0, 1], null);
      pipes(0, ye, z);
      for (const s of [-1, 1]) {
        const xt = tx[s < 0 ? 0 : 1], xi = s * Math.min(Math.abs(tx[0]), w / 2 - 0.1);
        trough(xt, -half, half);
        // (the far one's cables come along the beams' ends in a trough of their own)
        if (both && s > 0) { const xb = xi - 0.04; D.box((xb + xt) / 2, half + tw / 2, zr - tw / 2, xt - xb + tw, tw, tw, 'galv'); D.tube([[xi, half + tw - 0.02, zi], [xi, yk + 0.02, zi]], 0.026, 'galv'); continue; }
        D.tube(Math.abs(xi - xt) < 0.02 ? [[xi, half - 0.03, zi], [xi, yk + 0.02, zi]] : hose([[xt, half - 0.03, zi], [xt, half + 0.07, zi], [xi, half + 0.09, zi], [xi, yk + 0.02, zi]], 1), 0.026, 'galv');
      }
    }
    /* The conduits: from each CT box, each switch's drive and the breaker's, round the outside of the
       tank and down into the trough */
    for (const { i, s, q, d, sg, round, f } of cond) {
      const y = ys[i] + sg * (F + 0.06), x = tx[s < 0 ? 0 : 1], R = G.Rct + 0.06, a = along(q, d, -0.09);
      const pts = !round ? [q, a, [a[0] + (x - a[0]) * 0.35, y, zt + r * 0.25], [x, y, zr + 0.22], [x, y, zr + tw / 2]]
        : [q, a, f.p(G.u0 + G.Lct * 0.45, R * 0.72, sg * R * 0.72), f.p(G.u0 - 0.03, R * 0.25, sg * R), [x + s * 0.12, y, zt], [x, y, zr + 0.22], [x, y, zr + tw / 2]];
      D.tube(hose(pts), 0.016, 'cable');
      D.cyl(x, y, zr + tw / 2, 0.024, 0.03, 'brass');
    }
    if (both) {
      const [p, q] = spanOf(P, c, G), dx = (p - q) / 2, w = v => (turn ? [-v[0] - dx, -v[1], v[2]] : [v[0] + dx, v[1], v[2]]);
      const T3 = term.map(t => (turn ? { a: w(t.b), b: w(t.a), c: w(t.c) } : { a: w(t.a), b: w(t.b), c: w(t.c) }));
      return { prims: place(g.p, [turn ? -dx : dx, 0, 0], turn ? Math.PI : 0), term: T3, land: { reach: 0.12 } };
    }
    return { prims: g.p, term, land: { reach: 0.12 } };
  },
});
