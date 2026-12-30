/* Circuit breaker (dead tank) (cbdt): one component of the library, in a file of its own (library.js gathers them).
   What it shares with the live tank breaker, and its lengths, is in breakers.js.

   The interrupter lies in an earthed tank of SF6. Current comes down one bushing, through the
   contacts and up the other. The force comes from a spring mechanism in the cabinet, by a shaft to a
   crank on the tank and an insulating rod inside it. The tank is earthed, so ring current
   transformers slip over the necks under the bushings.

     tank         cast aluminium, bolted covers. Its radius is the gas gap, which goes with the voltage,
                  and the interrupter, whose section is taken to go with the breaking current
                  (judged). Over the end flange at 145 kV 0.39 m at 40 kA (GE DT1-145), 0.56 m at 63 kA
                  (Siemens SPS2-145) and 0.64 m at either (3AV1); 0.80 m at 362 kV (SPS2-362), 1.1 m at
                  550 kV (SPS2-550, GE DT2-550)
     breaks       one to 362 kV and 63 kA (SPS2-362). Over that two in series in a longer tank of three
                  castings (DT2-550, sold for 420 kV as well). Grading capacitors and closing resistors
                  are inside the tank and cannot be seen
     drive        a crank on the end of the tank for one break, in a neck under its middle for two
     bushings     straight in silicone, tapered in porcelain; from 245 kV a corona shield round the top
     terminals    a stud and a flat pad drilled to NEMA CC 1, 14 mm on 44.5 mm: four holes, eight on the
                  5000 A pads of SPS2-362 and SPS2-550
     CT housing   0.52 to 0.74 m across at 145 kV (DT1, SPS2, 3AV1), 1.1 m at 550 kV
     frame        bolted galvanised angles, braced on every side, earthing pads on two opposite legs;
                  leaning legs under a pole of its own (SPS2-550, DT2-550)
     cabinet      0.93 m high at 40 kA (DT1-145), 1.19 at 63 (SPS2-145), 1.25 at 90 (SPS2-245), its floor
                  at most 1.36 m up. Mechanism and controls behind two doors on a common frame
     gas          one system and one density monitor for each mechanism. A rupture disc on every tank

   Diameters are scaled off the makers' outline drawings against a printed dimension. The bushings
   stand on longer necks and wider poles than theirs, where the yard's conductors land. */

import { Detail, face as facePanel, boltCircle, bolts, placard } from './detail.js';
import { def, STATE, r2, interp, MAT, Geo, insR, PLINTH, pad, anchors, cabinet, riser } from './common.js';
import { beamPlates, hangPlate, NUMBER } from './number-plates.js';
import { DT_PP, DT_BUSH, dt, palmW, termT, cross4, gasMonitor } from './breakers.js';
import { rounded, cross, norm } from '../geo.js';
import { rrect, lug, plate, steel, angle, ipe, U, pad as terminalPad } from './shapes.js';

const X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1];
const flat = q => { if (q) q.only2d = true; return q; };                     // for the arrangement drawings alone
const along = (p, d, L) => p.map((v, i) => v + d[i] * L);
// A hose through the points, its corners rounded off
const hose = (p, n = 2) => (n ? hose([p[0], ...p.slice(1).flatMap((b, i) => { const a = p[i], at = f => a.map((v, j) => v + (b[j] - v) * f); return [...(i ? [at(0.25)] : []), ...(i < p.length - 2 ? [at(0.75)] : [])]; }), p[p.length - 1]], n - 1) : p);

const depth = h => 2 * Math.max(...ipe(h).map(v => v[1]));                     // of the rolled section nearest to h

/* ---- What the ratings set ---------------------------------------------------------------------- */
export const breaks = (P, c) => (c.Um >= 420 || (c.Um >= 300 && P.Isc > 63) ? 2 : 1);
const kA = P => Math.max(12.5, P.Isc) / 40;                                    // breaking current against 40 kA
// The tank's radius: the gas gap for the voltage, and the interrupter's own radius, the root of its section
export const tankR = (P, c) => 0.06 + 0.0006 * c.Um + 0.11 * Math.sqrt(kA(P));
// The cabinet's height: more spring energy for more breaking current
export const cabH = P => Math.pow(kA(P), 0.3);
/* The bushing's top stud: a conductor's section goes as the current less a little for its surface.
   51 mm at 2000 A (judged) */
export const studR = Ir => 0.0255 * Math.pow(Ir / 2000, 0.6);

/* ---- The tank ----------------------------------------------------------------------------------- */
export const COVER = 0.032;                                                   // an end cover's thickness at its rim
/* One pole's tank along x, about (0, y, z): r its radius, L half its length to the end flanges. Two
   breaks take three castings, joined either side of the middle, and domed covers. */
export function tank(g, y, z, r, L, two) {
  const F = r + 0.038, dome = two ? r * 0.3 : 0.012, j = Math.min(0.75, L * 0.35), n = 2 * Math.round(4 + F * 13);
  flat(g.cylAx([-L, y, z], [L, y, z], r, 'tank'));
  for (const s of [-1, 1]) {
    flat(g.cylAx([s * (L - 0.05), y, z], [s * (L + COVER), y, z], F, 'tank'));
    if (two) flat(g.cylAx([s * (L + COVER), y, z], [s * (L + COVER + dome), y, z], r * 0.9, 'tank', r * 0.55));
    if (two) flat(g.cylAx([s * j - 0.03, y, z], [s * j + 0.03, y, z], F, 'tank'));
    boltCircle(g, [s * (L + COVER), y, z], r + 0.02, n, [s, 0, 0], 0.013);
  }
  // From the middle out to one end, then the same the other way: shell, joint, flange, seam, cover
  const half = [...(two ? [[j - 0.03, r + 0.006, 0.02], [j - 0.03, F], [j - 0.002, F], [j - 0.002, F - 0.008], [j + 0.002, F - 0.008], [j + 0.002, F], [j + 0.03, F], [j + 0.03, r + 0.006, 0.02]] : []),
    [L - 0.05, r, 0.02], [L - 0.05, F], [L - 0.002, F], [L - 0.002, F - 0.008], [L + 0.002, F - 0.008], [L + 0.002, F], [L + COVER, F], [L + COVER, r * 0.93], [L + COVER + dome * 0.75, r * 0.72, 0.05], [L + COVER + dome, r * 0.4], [L + COVER + dome, 0]];
  g.rev([0, y, z], X, rounded([...half.map(([u, q, f]) => [-u, q, f]).reverse(), ...half], 3), 'tank', two ? 40 : 32);
  /* The rupture disc on the end away from the drive (SPS2): its holder, and a plate stood off it that
     turns the gas aside, away from anyone near */
  const R = Math.min(0.11, r * 0.42), x0 = L + COVER + dome * (two ? 0.7 : 0.9);
  g.rev([x0, y, z + r * 0.36], X, [[0, R * 0.72], [0.035, R * 0.72], [0.035, R], [0.062, R], [0.062, R * 0.3], [0.092, R * 0.3], [0.092, R * 1.15], [0.1, R * 1.15], [0.1, 0]], 'alu', 20);
  if (two) {   // a hand hole over the middle, where the drive meets the contacts
    flat(g.cyl(0, y, z + r - 0.03, 0.2, 0.09, 'tank'));
    g.rev([0, y, z + r - 0.05], Z, [[0, 0.17], [0.045, 0.17], [0.045, 0.2], [0.09, 0.2], [0.095, 0.194], [0.095, 0]], 'tank', 24);
    boltCircle(g, [0, y, z + r + 0.045], 0.18, 10, Z, 0.011);
  }
  return { F, end: L + COVER + dome };
}
/* A cast foot under the tank on the beam at x: its top follows the shell, its flange is bolted down.
   zb the beam's top. */
function foot(g, x, y, z, r, zb) {
  const w = r * 0.72, h = z - zb, a = Math.acos(Math.min(0.98, w / (r + 0.004))), R = r + 0.004, m = 6, T = 0.1;
  const arc = Array.from({ length: m + 1 }, (_, i) => { const t = -a - (Math.PI - 2 * a) * i / m; return [R * Math.cos(t), Math.max(0.021, h + R * Math.sin(t))]; });
  flat(g.box(x, y, zb, T + 0.02, 2 * w + 0.12, Math.max(0.03, h - r * 0.6), 'steel'));
  g.ext([x - T / 2, y, zb], X, T, [[-w - 0.06, 0], [w + 0.06, 0], [w + 0.06, 0.02], [w, 0.02], ...arc, [-w, 0.02], [-w - 0.06, 0.02]], 'tank', { u: Y });
  return [-1, 1].flatMap(s => [-1, 1].map(q => [x + q * 0.03, y + s * (w + 0.034), zb + 0.02]));
}
/* Silicone heating blankets strapped under the tank between its feet and the neck of the drive, for
   sites colder than about -30 C, where the gas would turn liquid. Each has its lead to the trough. */
function heaters(g, y, z, r, L, two, xt, zt0) {
  const D = new Detail(g), m = 12, a0 = Math.PI * 1.08, a1 = Math.PI * 1.92, at = (R, i) => { const t = a0 + (a1 - a0) * i / m; return [R * Math.cos(t), R * Math.sin(t)]; };
  const pg = [...Array.from({ length: m + 1 }, (_, i) => at(r + 0.016, i)), ...Array.from({ length: m + 1 }, (_, i) => at(r - 0.004, m - i))];
  for (const [p, q] of two ? [[-L, -0.3], [0.3, L]] : [[-L, L]]) {
    g.ext([p, y, z], X, q - p, pg, 'rubber', { u: Y });
    for (const f of [0.12, 0.88]) g.rev([p + (q - p) * f - 0.012, y, z], X, [[0, r - 0.002], [0, r + 0.02], [0.024, r + 0.02], [0.024, r - 0.002]], 'steelw', 28);
    const s = p + q > 0 ? 1 : -1, x = s > 0 ? q - 0.06 : p + 0.06;
    D.tube([[x, y, z - r - 0.012], [x, y, z - r - 0.045], [s * xt, y, z - r - 0.045], [s * xt, y, zt0]], 0.011, 'cable');
  }
}

// A bushing's radii by its length, over its sheds and its body, and its taper: straight in silicone
export const bushR = P => { const ri = insR(P.bushL); return { ri, I: { r: ri.r * 1.05, rc: ri.rc * 1.6 }, tp: P.mat === 'poly' ? [0.98, 0.98] : [1.04, 0.84] }; };

/* ---- A bushing and the current transformers on its neck ------------------------------------------ */
/* b the point it is set out from, d the way it leans. Along d: the neck cast on the tank, the CT
   housing round it (Lct long, Rct its radius), the bushing's flange, its insulator, the cap and the
   terminal. s which end of the pole. v is shorter than 1 on the middle pole of a common frame whose
   outer poles lean: its bushings are that much shorter, so all the terminals are at one height. */
function bushing(g, P, c, b, v, s, r, Rct, Lc0) {
  const K = Math.hypot(...v), d = v.map(u => u / K), Lct = Lc0 * K, at = L => along(b, v, L), p0 = at(0.15), p1 = at(0.15 + Lc0), pb = at(0.21 + Lc0);
  const { I, tp } = bushR(P);
  const neck = Math.min(0.13 + 0.0002 * c.Um, r * 0.72), foot = Math.min(I.r, I.rc * 1.22) * tp[0];
  const top = 0.15 * K + Lct;
  // The neck starts where its foot is well inside the tank
  const down = -(0.8 * dt.rt(c) - r * 0.5) / Math.max(0.5, d[2]);
  flat(g.cylAx(at(down), p0, neck, 'tank'));
  g.rev(b, d, rounded([[down, neck * 1.2], [down + r * 0.42, neck * 1.12, 0.1], [Math.max(down + r * 0.75, 0), neck], [top, neck]], 4), 'tank', 24);
  // The CT housing: rolled sheet in two lengths, open to the air at its foot, a rounded shoulder on top
  flat(g.cylAx(p0, p1, Rct, 'tank'));
  g.rev(p0, d, rounded([[0.03, neck], [0.03, Rct - 0.012], [0, Rct - 0.012], [0, Rct], [Lct * 0.5, Rct], [Lct * 0.5, Rct + 0.004], [Lct * 0.5 + 0.03, Rct + 0.004], [Lct * 0.5 + 0.03, Rct], [Lct, Rct, 0.045], [Lct, foot]], 3), 'alu', 32);
  // The bushing's flange, bolted down on the neck through the housing's top
  const fb = Math.min(Rct - 0.03, foot + 0.05);
  flat(g.cylAx(p1, pb, Rct * 0.75, 'tank'));
  g.rev(p1, d, [[-0.01, fb], [0.028, fb], [0.028, foot + 0.018], [0.06, foot + 0.012], [0.118, foot + 0.012], [0.118, foot - 0.004]], 'alu', 28);
  boltCircle(g, along(p1, d, 0.028), (fb + foot + 0.018) / 2 + 0.004, 12, d, 0.012);
  return { p0, ...head(g, P, c, pb, v, s) };
}
/* The bushing itself from its base pb along v: the insulator, the cap, the stud and the terminal pad
   (the hybrid module's too). s which end of the pole its pad points to. */
export function head(g, P, c, pb, v, s) {
  const K = Math.hypot(...v), d = v.map(u => u / K), p2 = along(pb, v, P.bushL), p3 = along(p2, v, 0.18), { ri, I, tp } = bushR(P), rt = Math.min(I.r, I.rc * 1.22) * tp[1];
  const q = g.insAx(pb, p2, I.r, I.rc, P.mat);
  Object.assign(q, { bare: true, sh: 'slim', tp });
  // The cap: its flange on the insulator, the cover over it and the stud up through the cover
  const rs = studR(P.Ir), rh = rt + 0.012;
  flat(g.cylAx(p2, p3, 0.12, 'alu'));
  g.rev(p2, d, rounded([[-0.058, rt - 0.004], [-0.058, rh], [-0.012, rh], [-0.012, rh + 0.022], [0.034, rh + 0.022, 0.008], [0.046, rh - 0.006], [0.062, Math.max(rs + 0.03, rh * 0.6), 0.01], [0.092, rs + 0.02], [0.092, rs], [0.18 * K, rs], [0.18 * K, 0]], 2), 'alu', 24);
  /* The terminal pad on the stud, level where the yard's conductors land: its middle is the terminal.
     The drawings show the pad alone. */
  const w = palmW(P.Ir), t = termT(P.Ir), four = P.Ir > 3150, L0 = Math.min(0.05, rs + 0.012), o = [p3[0] - s * L0, p3[1], p3[2]];
  flat(g.box(p3[0] + s * 0.12, p3[1], p3[2] - 0.0125, 0.24, w, 0.025, 'alu'));
  const holes = terminalPad(g, o, [s, 0, 0], Z, 0.24 + L0, w, t, 'alu', { nx: four ? 4 : 2, ny: 2, p: 0.0445, r: 0.0072, back: L0 + rs });
  bolts(g, holes, Z, 0.012);
  bolts(g, holes.map(v => [v[0], v[1], v[2] - t]), [0, 0, -1], 0.012);
  // The corona shield: a wide tube round the cap, wider as the voltage goes up, on a cross of flat bar
  if (c.Um >= 245) {
    const R = 0.2 + 0.0004 * c.Um, rr = 0.04 + 0.0003 * (c.Um - 245), m = along(p2, d, 0.03);
    flat(g.ring(p2[0], p2[1], p2[2] - 0.05, R, 0.035));
    g.ringAx(m, d, R + 0.035 - rr, rr, 'alu', [12, 36]);
    cross4(g, along(p2, d, 0.03), d, R + 0.035 - rr);
  }
  return { p2, pb, term: [p3[0] + s * 0.12, p3[1], p3[2]], halfW: Math.max(ri.r * 1.1, c.Um >= 245 ? 0.2 + 0.0004 * c.Um + 0.04 : 0) };
}

/* ---- The drive ----------------------------------------------------------------------------------- */
/* The crank housing of a pole at (x, y), the shaft's line at zl. One break: a cast box on the end cover
   (x0 its face), the crank inside it works the contact rod along the tank. Two: a neck under the
   middle of the tank, and a cover under it. */
function crank(g, x, y, z, zl, r, two, x0) {
  if (two) {
    const k = Math.min(0.17, r * 0.45), h = z - r * 0.85 - zl;
    flat(g.cyl(x, y, zl - 0.14, k, z - r - zl + 0.17, 'tank'));
    g.rev([x, y, zl], Z, rounded([[-0.16, 0], [-0.16, k * 0.6], [-0.14, k + 0.03], [-0.095, k + 0.03], [-0.095, k], [h - 0.12, k, 0.09], [h, k * 1.6]], 3), 'tank', 24);
    boltCircle(g, [x, y, zl - 0.095], k + 0.016, 10, Z, 0.011);
    return k;
  }
  const H = Math.min(0.42, 1.5 * r + 0.04), w = 0.24, a = x0 + 0.02, L = Math.abs(x - x0) + 0.1, zm = zl + 0.03 + H / 8;
  flat(g.box(a - L / 2, y, zm - H / 2, L, w, H, 'tank'));
  g.ext([a, y, zm], [-1, 0, 0], L, rrect(w, H, 0.08, 4), 'tank', { u: Y });
  plate(g, [a - L, y, zm], [-1, 0, 0], rrect(w - 0.04, H - 0.05, 0.07, 3), 0.012, 'alu');     // its cover
  bolts(g, [-1, 1].flatMap(i => [-1, 0, 1].map(j => [a - L - 0.012, y + i * (w / 2 - 0.038), zm + j * (H / 2 - 0.075)])), [-1, 0, 0], 0.01);
  return w / 2;
}
// The shaft's tubular housing along y from ya to yb, clamped at each end
export function shaft(g, x, ya, yb, z) {
  if (Math.abs(yb - ya) < 0.02) return;
  const s = Math.sign(yb - ya), f = [[0, 0.075], [0.022, 0.075], [0.022, 0.046]], L = Math.abs(yb - ya);
  flat(g.cylAx([x, ya, z], [x, yb, z], 0.046, 'tank'));
  g.rev([x, ya, z], [0, s, 0], [...f, ...f.map(([u, r]) => [L - u, r]).reverse()], 'tank', 16);
}

/* ---- The frame ------------------------------------------------------------------------------------ */
/* Bolted angles on plinths, ya to yb across the poles, its beams' tops at zb. Legs at x = +-xl stand
   upright on a common frame; a pole's own lean in to their beam (top: how far each is out from the
   middle there). Gives leg(y side, z): how far out a leg stands at a height. */
function frame(g, xl, ya, yb, zb, hb, top) {
  const ym = (ya + yb) / 2, out = (yb - ya) / 2, z0 = PLINTH + 0.02, z1 = zb - hb, lean = top != null, tp = lean ? top : out;
  const leg = z => out + (tp - out) * (z - z0) / (z1 - z0 || 1), A = angle(0.15), a = angle(0.07), k = 0.075;
  const mid = !lean && yb - ya > 7 ? [ym] : [];                                // a wide frame has legs under its middle too
  for (const x of [-xl, xl]) {
    const sx = Math.sign(x);
    for (const y of [ya, ...mid, yb]) {
      const sy = Math.sign(y - ym) || 1, yt = mid.includes(y) ? ym : ym + sy * tp;
      pad(g, x, y, 0.6, PLINTH);
      g.box(x, y, PLINTH, 0.36, 0.36, 0.02, 'steel');
      anchors(g, x, y, z0, 0.36);
      flat(lean ? g.cylAx([x, y, z0], [x, yt, z1], k, 'steel') : g.box(x, y, z0, 0.15, 0.15, z1 - z0, 'steel'));
      const d = [0, yt - y, z1 - z0];
      g.ext([x + sx * k, y + sy * k, z0], d, Math.hypot(...d), A.map(([u, v]) => [-sx * u, -sy * v]), 'galv', { u: X });
    }
    // The beam the tanks stand on
    const Lb = 2 * tp + 0.3;
    flat(g.box(x, ym, z1, 0.12, Lb, hb, 'steel'));
    g.ext([x, ym - Lb / 2, zb - hb / 2], Y, Lb, ipe(hb), 'galv', { u: [-1, 0, 0] });
    // Its braces: up from each foot to the beam's middle, or crossed on a pole's own frame
    const h0 = z0 + 0.1, on = (y, z) => [x - sx * (k - 0.012), y, z];
    const brace = (p, q, o = 0) => { flat(g.cylAx(p, q, 0.03, 'steel')); steel(g, along(p, [-sx, 0, 0], o), along(q, [-sx, 0, 0], o), a.map(([u, v]) => [sx * u, v]), Z); };
    if (z1 - h0 > 0.35) {
      if (lean) for (const s of [-1, 1]) brace(on(ym + s * leg(h0), h0), on(ym - s * leg(z1 - 0.06), z1 - 0.06), s > 0 ? 0.075 : 0);
      else {
        const ys = [ya, ...mid, yb];
        for (let i = 0; i + 1 < ys.length; i++) { const m = (ys[i] + ys[i + 1]) / 2; for (const e of [ys[i], ys[i + 1]]) brace(on(e, h0), on(m + Math.sign(e - m) * 0.06, z1 + 0.01)); plate(g, [x - sx * 0.012, m, z1 - 0.09], [-sx, 0, 0], [[-0.16, 0], [0.16, 0], [0.2, 0.09], [-0.2, 0.09]], 0.01, 'galv'); }
      }
    }
  }
  // The two sides along the poles: a tie at the top and crossed angles, bolted where they cross
  for (const s of [-1, 1]) {
    const Yo = z => ym + s * leg(z), zt = z1 - 0.05, zf = z0 + 0.1;
    flat(g.box(0, Yo(zt), zt - 0.045, 2 * xl, 0.08, 0.09, 'steel'));
    steel(g, [-xl, Yo(zt) - s * 0.07, zt], [xl, Yo(zt) - s * 0.07, zt], angle(0.09).map(([u, v]) => [u * -s, v - 0.045]), Z);
    if (zt - zf < 0.4) continue;
    for (const o of [-1, 1]) {
      const p = [-o * (xl - 0.03), Yo(zf) - s * 0.052, zf], q = [o * (xl - 0.03), Yo(zt - 0.06) - s * 0.052, zt - 0.06], i = o > 0 ? 0 : 0.012;
      flat(g.cylAx(p, q, 0.025, 'steel'));
      steel(g, along(p, [0, -s, 0], i), along(q, [0, -s, 0], i), angle(0.06).map(([u, v]) => [u * -s, v]), Z);
    }
    bolts(g, [[0, (Yo(zf) + Yo(zt - 0.06)) / 2 - s * 0.045, (zf + zt - 0.06) / 2 + 0.02]], [0, s, 0], 0.014);
  }
  /* The earth: a pad with two holes at 44.5 mm on two opposite legs (IEEE C37.04), copper from the
     grid bolted to each. The frame's own lifting lugs stand on the beams' ends. */
  for (const s of [-1, 1]) {
    const x = s * (xl + k), z = Math.min(0.75, z1 - 0.15), y = ym + s * leg(z);
    plate(g, [x - s * 0.002, y, z], [s, 0, 0], rrect(0.06, 0.1, 0.004, 1), 0.012, 'galv', { holes: [[0, -0.0222, 0.007], [0, 0.0222, 0.007]] });
    riser(g, x + s * 0.014, y, z + 0.02, s, 0);
    for (const e of [-1, 1]) plate(g, [s * xl, ym + e * (tp + 0.115), zb - 0.01], X, lug(0.08, 0.09, 0.02), 0.014, 'galv', { u: Z });
  }
  return leg;
}

/* ---- The cabinet ----------------------------------------------------------------------------------- */
/* The mechanism and control cabinet, x0 to x1, its back at yk and its doors looking along y: one
   door a compartment, the mechanism's on the left as the drive comes in (x0), the controls' beside it.
   Through a window in the mechanism's door the operator reads the position (IEC 62271-1: red I
   closed, green O open), the spring (yellow: charged) and the counter that is never reset. */
function controlCabinet(g, x0, x1, yk, z, d, h, leaves, st) {
  const w = x1 - x0, xm = (x0 + x1) / 2, yc = yk + d / 2, yf = yk + d, t = 0.024, lw = 0.88, D = new Detail(g);
  cabinet(g, xm, yc, z, w, d, h, false);
  const { panel, at } = facePanel(g, [xm, yf, z], Y), gap = (w - leaves * lw) / (leaves + 1);
  for (let i = 0; i < leaves; i++) {
    const x = x0 + gap + lw / 2 + i * (lw + gap), u = xm - x, mech = i === 0, out = mech && leaves > 1 ? -1 : 1;   // out: the side of its hinges, seen from the front
    panel(u, h * 0.05, lw + 0.02, h * 0.9, 0, 0.009, 'rubber');
    g.box(x, yf + t / 2 + 0.006, z + h * 0.06, lw, t, h * 0.88, 'paint');
    const f = t + 0.006, hx = u + (mech && leaves > 1 ? 1 : -1) * lw * 0.42;
    g.box(xm - hx, yf + f + 0.002, z + h * 0.42, 0.045, 0.016, 0.15, 'steel').noPlan = 1;                      // latch
    panel(hx, h * 0.47, 0.024, 0.12, f + 0.016, 0.022, 'alu');
    for (const q of [0.16, 0.74]) { const p = at(u + (mech && leaves > 1 ? -1 : 1) * lw * 0.505, h * q, f - 0.008); D.cyl(p[0], p[1], p[2], 0.013, h * 0.09, 'galv'); }
    for (let j = 0; j < 4; j++) panel(u, h * 0.12 + j * 0.028, lw * 0.4, 0.011, f, 0.012, 'galv');                // louvres
    const on = (v, zz) => at(u + v, h * zz, f + 0.001);
    if (!mech || leaves === 1) placard(g, on(0, leaves === 1 ? 0.86 : 0.8), Y, 0.3, 0.1, 'label');
    if (!mech || leaves === 1) placard(g, on(-lw * 0.2, 0.62), Y, 0.18, 0.13, 'np');
    if (mech) {
      const v = lw * 0.18, W = 0.32, H = 0.2, b = h * 0.5;
      g.ext(at(u + v, b + H / 2, f), Y, 0.014, rrect(W + 0.05, H + 0.05, 0.05), 'rubber', { u: [-1, 0, 0], holes: [rrect(W, H, 0.035)] });
      panel(u + v, b, W, H, f, 0.003, 'steelw');
      const flag = (o, zz, a, e, m) => panel(u + v + o, b + zz, a, e, f + 0.003, 0.004, m);
      flag(-0.075, 0.045, 0.11, 0.11, st === 'open' ? 'indO' : 'indC');
      flag(0.075, 0.105, 0.1, 0.05, 'warn');
      flag(0.075, 0.035, 0.1, 0.04, 'rubber');
      panel(u + v + 0.075, b + 0.043, 0.075, 0.024, f + 0.007, 0.002, 'sign');
      const mark = (a, e) => at(u + v - 0.075 + a, b + 0.1 + e, f + 0.009);
      g.tube(st === 'open' ? Array.from({ length: 17 }, (_, k) => mark(0.033 * Math.cos(k * Math.PI / 8), 0.033 * Math.sin(k * Math.PI / 8))) : [mark(0, -0.036), mark(0, 0.036)], 0.006, 'alu').only3d = true;
    }
    // The leaf's swing, in the plan
    const sw = g.tube([[x - lw / 2, yf, 0.02], [x + lw / 2, yf, 0.02], [x + lw / 2, yf + lw, 0.02], [x - lw / 2, yf + lw, 0.02], [x - lw / 2, yf, 0.02]], 0.006, 'sym');
    sw.planOnly = 1; sw.hid = 1;
  }
  // The station's cables come up steel pipes to the floor of the cabinet
  for (const x of leaves > 1 ? [x1 - 0.45, x1 - 0.25] : [xm - 0.1, xm + 0.1]) {
    D.cyl(x, yc, -0.1, 0.045, z + 0.1, 'galv');
    D.cyl(x, yc, z - 0.05, 0.062, 0.05, 'galv');
  }
}

def({
  type: 'cbdt', name: 'Circuit breaker (dead tank)', short: 'Dead tank breaker', group: 'switch', desig: 'Q0', role: 'series', kind: 'bay',
  params: [
    STATE('cbdt'),
    { k: 'frame', label: 'Poles', opts: [['common', 'Common frame, one mechanism'], ['pole', 'A frame and a mechanism per pole']], def: c => c.Um <= 245 ? 'common' : 'pole', tip: 'Usually common up to 245 kV.' },
    { k: 'pp', label: 'Pole spacing', unit: 'm', min: 0.5, max: 6, step: 0.05, def: c => r2(interp(DT_PP, c.Um)[0]), when: P => P.frame !== 'pole', tip: 'The breaker\'s own, closer than the yard\'s phase spacing.' },
    { k: 'tankZ', label: 'Tank axis height', unit: 'm', min: 1, max: 6, step: 0.05, def: c => r2(1.75 + 0.0018 * c.Um) },
    { k: 'bushL', label: 'Bushing length', unit: 'm', min: 0.5, max: 8, step: 0.05, def: c => r2(interp(DT_BUSH, c.Um)[0]), tip: 'A little over the strike distance to ground.' },
    { k: 'tilt', label: 'Bushing tilt', unit: '°', min: 0, max: 40, step: 1, def: () => 22, tip: 'Of each bushing from vertical, along the pole.' },
    { k: 'lean', label: 'Outer pole lean', unit: '°', min: 0, max: 35, step: 1, def: (c, P) => {
      if (P.frame === 'pole') return 0;
      const s = ((c.p || P.pp) - P.pp) / dt.Lc(P, c);
      return s <= 0 ? 0 : Math.round(Math.min(30, Math.asin(Math.min(0.5, s)) * 180 / Math.PI));
    }, when: P => P.frame !== 'pole', tip: 'Across the phases, to keep their clearance at the terminals.' },
    MAT,
    { k: 'Ir', label: 'Rated current', unit: 'A', min: 50, max: 12000, step: 50, def: c => c.Irf || 2000, tip: 'Preferred: 630, 800, 1000, 1250, 1600, 2000, 2500, 3150, 4000 A.' },
    { k: 'Isc', label: 'Short-circuit breaking current', unit: 'kA', min: 1, max: 125, step: 0.5, def: c => c.Ik || 40, tip: 'Preferred: 16, 20, 25, 31.5, 40, 50, 63 kA.' },
    { k: 'heat', label: 'Tank heaters', opts: [['no', 'None'], ['yes', 'Fitted']], def: () => 'no', tip: 'For sites colder than about -30 °C, where SF6 would turn liquid.' },
  ],
  len: (P, c) => 2 * dt.reach(P, c) + 0.2,
  build(P, ctx) {
    const g = new Geo(), c = ctx.c, Lt = dt.Lt(c), zt = P.tankZ, term = [], two = breaks(P, c) === 2, r = tankR(P, c);
    const t = P.tilt * Math.PI / 180, perPole = P.frame === 'pole', D = new Detail(g);
    // Where the tanks stand: the yard's phases for separate poles, else the breaker's own spacing
    const ph = perPole ? ctx.ph.slice() : ctx.ph.map(y => Math.sign(y) * P.pp);
    const lean = perPole ? 0 : (P.lean || 0) * Math.PI / 180;
    // Half the tank to its end flanges: one with two breaks runs on past its bushings, but not past their terminals
    const L = two ? Math.min(Lt / 2 + 0.32, Math.max(Lt / 2, dt.reach(P, c) - 0.4)) : Lt / 2, F = r + 0.038;
    // The frame's beams: their tops, and their depth, more under the heavier tanks
    const xl = Lt / 2 - 0.3, zb = Math.max(PLINTH + 0.14, zt - r - 0.12), hb = depth(Math.min(0.24, 0.16 + 0.0003 * c.Um, zb - PLINTH - 0.06));
    // The shaft from the mechanism: on the drive end of the tanks, or under their middle for two breaks
    const xd = two ? 0 : -(L + COVER + 0.12), zl = two ? Math.max(0.45, zt - r - 0.26) : zt - Math.max(0.12, r * 0.45);
    const Rct = 0.26 + 0.0005 * c.Um, Lct = 0.42 + 0.0012 * c.Um;
    // The cabinet: in line with the shaft, hung from the frame below its beams (top1 the highest its channels go),
    // its floor where a hand still reaches the handles
    const h = cabH(P), dep = 0.7, leaves = perPole ? 1 : 2, w = perPole ? 1 : 1.84, top1 = zb - hb - 0.07, zc0 = Math.max(Math.min(0.46, zl - 0.14), Math.min(1.36, zl + 0.35 - h, Math.max(zl + 0.08 - h, top1 - 0.05)));
    // (a shaft level with the roof has it hung a little lower, to come in from above)
    const gapZ = zl - zc0 - h - 0.04, zc = gapZ >= -0.115 && gapZ < 0.16 ? zl - h - 0.2 : zc0;
    const x0 = two ? -w / 2 : Math.min(xd - 0.08, Math.max(xd - 0.18, 0.08 - dt.reach(P, c))), x1 = x0 + w, xt = xl + 0.115, zr = Math.max(0.12, zb - hb / 2);
    /* One mechanism and the poles it drives at ys, on a frame from ya to yb: the shaft from crank to
       crank and into the cabinet, the CTs' cables in a trough along each beam, and the gas pipes. */
    const unit = (ys, ya, yb, top) => {
      const leg = frame(g, xl, ya, yb, zb, hb, top), yk = yb + 0.15, ym = (ya + yb) / 2, yc = yk + dep / 2;
      controlCabinet(g, x0, x1, yk, zc, dep, h, leaves, P.state);
      /* It hangs on two channels bolted across the legs under the beams, on arms where the legs lean away
         from it. Under low tanks there is no room for them, and it stands on legs of its own. */
      const hung = top1 >= zc + 0.045, zu = Math.min(zc + h - 0.2, top1), Yc = z => ym + leg(z) + 0.075;
      if (hung) for (const z of zu > zc + 0.3 ? [zc + 0.08, zu] : [Math.min(zc + 0.08, zu)]) {
        const y = Yc(z), a = Math.min(-xl - 0.075, x0 + 0.06), b = Math.max(xl + 0.075, x1 - 0.06), reach = yk - y;
        flat(g.box((a + b) / 2, y + 0.03, z - 0.06, b - a, 0.06, 0.12, 'steel'));
        steel(g, [a, y, z], [b, y, z], U(0.12, 0.055, 0.007, 0.009), Z);
        for (const x of [x0 + 0.12, x1 - 0.12]) D.box(x, y + (reach + 0.05) / 2, z - 0.045, 0.07, reach - 0.04, 0.09, 'galv');
      }
      else for (const x of [x0 + 0.08, x1 - 0.08]) for (const y of [yk + 0.08, yk + dep - 0.08]) { D.box(x, y, 0, 0.07, 0.07, zc, 'galv'); D.box(x, y, 0, 0.18, 0.18, 0.015, 'galv'); }
      // The shaft, clear of the cabinet's roof if it stands too low to take it through its back
      const half = ys.map(y => crank(g, xd, y, zt, zl, r, two, -(L + COVER)));
      for (let i = 0; i + 1 < ys.length; i++) shaft(g, xd, ys[i] + half[i], ys[i + 1] - half[i], zl);
      const last = ys[ys.length - 1] + half[0], roof = zc + h + 0.04;
      if (zl < roof - 0.115) shaft(g, xd, last, yk, zl);
      else {
        shaft(g, xd, last, yc - 0.1, zl);
        const xg = two ? xd : Math.max(xd, x0 + 0.12);
        flat(g.box(xg, yc, zl - 0.1, 0.2, 0.2, 0.2, 'tank'));
        g.ext([xg, yc, zl - 0.1], Z, 0.2, rrect(0.2, 0.2, 0.03, 2), 'tank');                                  // the turn, a bevel gear
        flat(g.cyl(xg, yc, roof, 0.046, zl - 0.1 - roof, 'tank'));
        if (zl - 0.1 - roof > 0.05) g.rev([xg, yc, roof], Z, [[0, 0.075], [0.022, 0.075], [0.022, 0.046], [zl - 0.1 - roof, 0.046]], 'tank', 16);
      }
      /* Troughs of folded sheet on the outside of each beam take the CTs' cables. A pipe from the end of
         each lies on the upper channel and turns into the back of the cabinet */
      const over = perPole ? Math.max(top + 0.1, F + 0.12) : 0, yA = perPole ? ym - over : ys[0] - 0.3, yB = perPole ? ym + over : yb + 0.06;
      const zi = hung ? (zu > zc + 0.3 ? zu : Math.min(zc + 0.08, zu)) + 0.092 : Math.min(Math.max(zr, zc + 0.12), zc + h - 0.12), yi = hung ? Math.max(Yc(zi - 0.092) + 0.03, yB + 0.035) : yk - 0.04;
      for (const s of [-1, 1]) {
        const x = s * xt, xi = Math.min(x1 - 0.16, Math.max(x0 + 0.34, x));
        D.box(x, (yA + yB) / 2, zr, 0.1, yB - yA, 0.1, 'galv');
        const pts = [[x, yB - 0.02, zr], [x, yi, zr], [x, yi, zi], [xi, yi, zi], [xi, yk + 0.01, zi]];
        D.tube(pts.filter((p, i) => !i || Math.hypot(...p.map((v, j) => v - pts[i - 1][j])) > 0.02), 0.03, 'galv');
      }
      /* The gas: a pipe from the bottom of each tank through its valve to a header, and down to the
         density monitor and the filling valve on the cabinet's side, where they are read from the ground */
      const xg = x1 + 0.09, zg = Math.max(zb + 0.04, zt - r - 0.06), zm = zc + h * 0.6, ym2 = yc - 0.05, yp = ym2 + 0.05;
      D.tube([[xg, ys[0], zg], [xg, yp, zg], [xg, yp, zm - 0.12], [x1 + 0.02, yp, zm - 0.12], [x1 + 0.02, yp, zm - 0.03]].filter((p, i, a) => i !== 1 || Math.abs(zg - a[2][2]) > 0.02), 0.009, 'cu');
      for (const y of ys) { D.cylAx([xg, y, zt - r + 0.02], [xg, y, zg - 0.01], 0.012, 'cu'); D.cylAx([xg, y, zg - 0.012], [xg, y, zg + 0.03], 0.022, 'brass'); }
      gasMonitor(g, x1, ym2, zm, 1);
    };
    // (each pole's frame a little wider at its feet than the tank the bushings are set out on)
    const fw = Math.max(0.6, dt.rt(c) + 0.15);
    if (perPole) for (const y of ph) unit([y], y - fw, y + fw, Math.min(fw - 0.1, r * 0.72 + 0.1));
    else { const ys = ph.slice().sort((a, b) => a - b); const o = c.busType === 'rack' && ctx.W ? Math.max(0.3, Math.min(0.6, ctx.W / 2 - ys[ys.length - 1] - 0.4)) : 0.6; unit(ys, ys[0] - o, ys[ys.length - 1] + o); }   // (between a rack's columns)

    // The poles' plates on the cable troughs under the tanks' ends, and the breaker's number between two of them
    if (!perPole) beamPlates(g, [[-xt - 0.05, -1], [xt + 0.05, 1]], ph, zr + 0.05, 0.16);
    else ph.forEach((y, k) => { for (const s of [-1, 1]) {
      const x = s * (xt + 0.05), own = k === 1, v = own ? 0.32 : 0;
      hangPlate(g, x, x + s * 0.006, y - v, zr + 0.05, s, ['phase', 0.225, 0.225], { ph: k });
      if (own) hangPlate(g, x, x + s * 0.006, y + 0.1, zr + 0.05, s, NUMBER);
    } });
    ph.forEach((y, k) => {
      tank(g, y, zt, r, L, two);
      bolts(g, [-xl, xl].flatMap(x => foot(g, x, y, zt, r, zb)), Z, 0.013);
      if (P.heat === 'yes') heaters(g, y, zt, r, xl - 0.09, two, xt, zr + 0.05);
      D.box(0.25, y - r - 0.004, zt - 0.06, 0.13, 0.02, 0.1, 'tank');                                           // a boss for the pole's own plate
      placard(g, [0.25, y - r - 0.014, zt - 0.01], [0, -1, 0], 0.11, 0.08, 'np');
      const ends = [], sy = Math.sign(y), cl = Math.cos(lean);
      for (const s of [-1, 1]) {
        // Along the pole by the V tilt, and for an outer pole out across the phases by its lean
        const d = [s * Math.sin(t) * cl, sy * Math.sin(lean), Math.cos(t) * cl], b = [s * (Lt / 2 - 0.4), y, zt + dt.rt(c) * 0.8];
        const B = bushing(g, P, c, b, d, s, r, Rct, Lct);
        /* The CTs' secondary leads: a flexible conduit from the foot of the housing, round the tank and
           down into the trough */
        const i = perPole ? 1 : -(sy || 1), e = norm(cross(cross(d, [0, i, 0]), d)), q = B.p0.map((v, j) => v + e[j] * Rct * 0.78 + d[j] * 0.03), yo = y + i * (F + 0.05);
        const x = q[0], xe = s * xt, ends3 = zr + 0.08, bend = Math.max(zt, ends3 + 0.2);
        D.tube(hose([q, along(q, d, -0.08), [x, yo + i * Math.max(0, i * (q[1] - yo)) * 0.4, Math.max(bend + 0.12, Math.min(q[2] - 0.2, zt + r * 0.7))], [x + (xe - x) * 0.3, yo, bend - 0.05], [xe, yo, Math.max(ends3 + 0.1, zr + 0.24)], [xe, yo, ends3]]), 0.019, 'cable');
        D.cyl(xe, yo, zr + 0.095, 0.028, 0.035, 'brass');
        ends.push(B.term);
        if (s < 0) ctx.live.push({ k, lowZ: B.p2[2], insBase: B.pb[2], halfW: B.halfW });
      }
      term.push({ a: ends[0], b: ends[1] });
    });
    return { prims: g.p, term };
  },
});
