/* Circuit breaker (live tank) (cb): one component of the library, in a file of its own (library.js gathers them).
   What it shares with the dead tank breaker, and its pole table, is in breakers.js.

   The interrupter stands at line voltage on top of a hollow support insulator. Current goes in at
   one terminal plate, through the chamber and out at the other; the force comes the other way, from
   a spring mechanism in an earthed cabinet, by a rod to a lever on the pole's shaft and up an
   insulating rod inside the column. SF6 fills column and chamber alike.

     terminals    aluminium plates clamped in the joints under and over the chamber, 20 mm thick to
                  3150 A and 28 mm above (ABB LTB D and E), drilled 14 mm on 40 mm (ABB drawing
                  1HSBDG00007-368)
     chamber      its width follows the breaking current: over the sheds 0.26 m at 31.5 kA (GE
                  GL 309), 0.33 to 0.385 m at 40 kA (GL 312, LTB 145D1/B), 0.44 m at 50 kA (LTB
                  245E1). Straight to 145 kV, a barrel from 170 kV (GE GL 313 to GL 318)
     column       0.305 m over the sheds at 145 kV to 0.335 m at 550 kV (LTB), one length to about
                  2.4 m, then in two or three (LTB 420E2, GL 317)
     two breaks   from 362 kV: a gear head on the column, a chamber either side, grading capacitors
                  under them, a corona ring on edge at each end, one level under the head from 420 kV
     four breaks  two such columns in series on each pole (GE GL 318, Siemens 3AP4, LTB E4)
     common frame one closed beam with the levers, rods and gas pipes inside it and a bolted cover
                  at each pole (GL 310 to 312, 3AP1 FG); the cabinet hangs under its middle
     one column   a cast crank housing under each pole, lever and rods outside it. One mechanism for
     a pole       three poles drives the middle one, a coupling rod the others, and their gas is
                  piped to one density monitor; a mechanism for each pole has a monitor each
     to 52 kV     three vacuum poles on a pole duct over a frame of angles (ABB OVB-VBF)

   The ears of the terminal plates reach further than the makers' (0.47 m from the pole's axis, not
   0.255 m), where the yard's conductors land. Lever, rod and casting sizes are judged from
   photographs. */

import { Detail, boltCircle, bolts, stays, dial } from './detail.js';
import { def, STATE, SUPH, r2, interp, clearanceN, SUPPORT, SUPSTYLE, MAT, Geo, support, legW, legR, pad, anchors, riser, PLINTH } from './common.js';
import { LT1, tee, lt, VAC_PP, palmW, colR, mechCab, earthPad, rod } from './breakers.js';
import { rounded, cross } from '../geo.js';
import { rrect, lug, plate, gusset, steel, angle, upn, pad as palmPad } from './shapes.js';

const Z = [0, 0, 1], X = [1, 0, 0];

/* ---- Insulators and the castings on their ends ---------------------------------------------
   An insulator here is { r, rc, tp }: the radius over its sheds, its core's, and how it widens
   along its length (geo.js tp). A cast flange is cemented on each end: S the sleeve round the
   porcelain's foot, F the flange the bolts go through. */
const SHED = 0.07;
const SL = 0.062;                                                  // how far a flange's sleeve reaches along the porcelain
const ends = I => { const S = Math.min(I.r, I.rc * 1.22) * (I.tp ? I.tp[0] : 1) + 0.009; return { S, F: S + 0.027 }; };
// The interrupter's housing: r0 its radius at 40 kA. The gas path through it takes the current, so its width goes as the root of it
const chamber = (r0, Isc, Um) => {
  const rc = Math.max(0.045, (r0 - SHED) * Math.sqrt(Isc / 40));
  return { r: rc + SHED, rc, tp: Um > 145 ? [0.8, 0.8, 1] : null };
};
const column = H => { const r = 0.1465 + 0.005 * H; return { r, rc: r - 0.055 }; };
// An insulator from p along a, L long, bare of the ferrules def() puts on the others: its ends are cast here
function housing(g, p, a, L, I, mat) {
  const q = g.insAx(p, p.map((v, i) => v + a[i] * L), I.r, I.rc, mat);
  q.bare = true;
  if (I.tp) q.tp = I.tp;
  return q;
}
/* What the ends of two insulators are bolted to, turned about one axis: the profile of a flange with
   its sleeve, facing along the axis (out) or back (in), at z */
const flangeOut = (z, E) => [[z - SL, E.S - 0.012], [z - SL, E.S], [z - 0.022, E.S], [z - 0.022, E.F], [z, E.F]];
const flangeIn = (z, E) => flangeOut(-z, E).map(([u, r]) => [-u, r]).reverse();
// The bolts of a cast flange at p, their heads on the side a points to
const flangeBolts = (g, p, a, E, n = 8) => boltCircle(g, p, (E.S + E.F) / 2 + 0.002, n, a, 0.012);

/* A support column from z0 up, H long, in as many lengths as the makers ship it, a pair of bolted
   flanges at each joint. */
function supportColumn(g, x, y, z0, H, I, mat) {
  const n = Math.max(1, Math.ceil(H / 2.4 - 1e-6)), h = H / n, E = ends(I);
  for (let i = 0; i < n; i++) {
    housing(g, [x, y, z0 + i * h], Z, h, I, mat);
    if (!i) continue;
    const z = z0 + i * h;
    g.cyl(x, y, z - 0.022, E.F, 0.044, 'alu').only2d = true;
    g.rev([x, y, z], Z, [...flangeOut(0, E), ...flangeIn(0, E)], 'alu');
    flangeBolts(g, [x, y, z + 0.022], Z, E);
  }
  return E;
}

/* ---- Terminals ------------------------------------------------------------------------------ */
/* Thickness of a terminal plate: 20 mm to 3150 A, 28 mm to 5000 A (LTB D, LTB E), and above that,
   where nobody lists an outdoor breaker, as much more as the current. */
export const termT = Ir => (Ir <= 3150 ? 0.02 : 0.028 * Math.max(1, Ir / 5000));
// Its holes: 14 mm on 40 mm centres, 50 mm on the widest
const drilling = w => (w < 0.11 ? { n: 2, p: 0.05 } : { n: 3, p: w < 0.14 ? 0.04 : 0.05 });
/* A terminal plate at height z, clamped between the flanges of a joint: a disc round the pole's axis
   and an ear out to x = s L, w wide at its end and drilled for the connector. The drawings show
   the ear alone. */
function terminal(g, x, y, z, s, R, L, Ir) {
  const w = palmW(Ir), t = termT(Ir), { n, p } = drilling(w), al = Math.min(1.2, Math.max(0.75, Math.asin(Math.min(0.95, w * 0.56 / R)))), k = 14;
  g.box(x + s * (R * 0.9 + L) / 2, y, z - t / 2, L - R * 0.9, w, t, 'alu').only2d = true;
  const disc = Array.from({ length: k + 1 }, (_, i) => { const a = al + (2 * Math.PI - 2 * al) * i / k; return [R * Math.cos(a), R * Math.sin(a)]; }), at = [];
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) at.push([L - 0.024 - i * p, (j - (n - 1) / 2) * p]);
  plate(g, [x, y, z - t / 2], Z, [...disc, [L - 0.02, -w / 2], [L, -w / 2 + 0.02], [L, w / 2 - 0.02], [L - 0.02, w / 2]], t, 'alu', { u: [s, 0, 0], holes: at.map(v => [...v, 0.007]) });
  // The connector's bolts, in the four corner holes
  const far = at.filter((_, i) => (Math.floor(i / n) % (n - 1)) === 0 && ((i % n) % (n - 1)) === 0).map(v => [x + s * v[0], y + v[1]]);
  bolts(g, far.map(v => [...v, z + t / 2]), Z, 0.012);
  bolts(g, far.map(v => [...v, z - t / 2]), [0, 0, -1], 0.012);
}

/* ---- The drive ------------------------------------------------------------------------------ */
// The forked end of a rod that runs from pin P along d, its cheeks either side of a lever that turns in the y-z plane
function fork(g, P, d, o = 0) {
  const a = cross(d, X), t = 0.044, i = 0.011 + o, e = i + 0.011;
  g.ext(P.map((v, j) => v - a[j] * t / 2), a, t, [[-0.022, -e], [0.085, -e], [0.085, e], [-0.022, e], [-0.022, i], [0.045, i], [0.045, -i], [-0.022, -i]], 'galv', { u: d });
}
/* The pole's shaft out of its crank housing at (x0, y, z), and on its end at x1 a lever for each of
   arms: { d, L, rods: [direction, ...], o }, d the way it points (y, z), with a pin and a forked rod end
   for every rod that takes hold of it, o how far back along the shaft it sits. Gives the pins. */
function shaft(g, x0, x1, y, z, arms) {
  const D = new Detail(g);
  g.rev([x0 - Math.sign(x1 - x0) * 0.02, y, z], [Math.sign(x1 - x0), 0, 0], [[0, 0.075], [0.022, 0.075], [0.022, 0.05], [0.05, 0.042], [0.05, 0]], 'alu', 16);   // bearing
  g.cylAx([x0, y, z], [x1 + Math.sign(x1 - x0) * 0.025, y, z], 0.02, 'steelw');
  return arms.map(({ d, L, rods, o = 0 }) => {
    const x = x1 - Math.sign(x1 - x0) * o, u = [0, d[0], d[1]], P = [x, y + d[0] * L, z + d[1] * L];
    D.cylAx([x - 0.022, y, z], [x + 0.022, y, z], 0.036, 'galv');   // its hub on the shaft
    plate(g, [x - 0.009, y, z], X, lug(L, 0.05), 0.018, 'galv', { u });
    D.cylAx([x - 0.042, P[1], P[2]], [x + 0.042, P[1], P[2]], 0.011, 'steelw');
    rods.forEach((r, i) => fork(g, P, r, i * 0.012));
    return P;
  });
}
/* Radius of a coupling rod L long: it pushes one pole as it pulls the other, so it is a tube, wider as it
   is longer or it would buckle (L/150, judged) */
const pushR = L => Math.max(0.02, Math.min(0.045, L / 150));

/* The crank housing at the foot of a pole on a column of its own: a casting bolted to the support's
   cap plate, square below and drawn in to the column's flange, with a cover over the lever on each
   face in covers (+1, -1 along y). */
function crankHousing(g, x, y, zf, hh, hw, hd, E, covers) {
  for (const q of [g.box(x, y, zf, hw + 0.08, hd + 0.08, 0.03, 'steel'), g.box(x, y, zf + 0.03, hw, hd, hh - 0.03, 'alu')]) q.only2d = true;
  const hs = Math.min(0.09, hh * 0.24), top = zf + hh - 0.022, A = [hw - 0.02, hd - 0.02], n2 = E.F + 0.012;
  g.ext([x, y, zf], Z, 0.026, rrect(hw + 0.08, hd + 0.08, 0.05), 'galv');
  g.ext([x, y, zf + 0.026], Z, hh - 0.048 - hs, rrect(...A, 0.09, 4), 'galv');
  g.ext([x, y, top - hs], Z, hs, rrect(...A, 0.09, 4), 'galv', { s2: [2 * n2 / A[0], 2 * n2 / A[1]] });
  const at = [];
  for (const s of [-1, 1]) for (const f of [-1, 0, 1]) { at.push([x + f * (hw / 2 - 0.02), y + s * (hd / 2 + 0.018), zf + 0.026]); if (!f) at.push([x + s * (hw / 2 + 0.018), y, zf + 0.026]); }
  bolts(g, at, Z, 0.014);
  // The column's foot flange, down on the housing's
  g.cyl(x, y, zf + hh - 0.022, E.F, 0.044, 'alu').only2d = true;
  g.rev([x, y, zf + hh], Z, [[-0.022, n2], [-0.002, n2], ...flangeIn(0, E)], 'alu');
  flangeBolts(g, [x, y, zf + hh + 0.022], Z, E);
  const r = Math.min(0.1, hh * 0.24), zc = zf + 0.03 + r + 0.015;
  for (const s of covers) {
    g.rev([x, y + s * (hd / 2 - 0.02), zc], [0, s, 0], rounded([[0, r], [0.028, r], [0.028, r * 0.72], [0.04, r * 0.66, 0.01], [0.04, 0]]), 'alu', 20);
    boltCircle(g, [x, y + s * (hd / 2 + 0.008), zc], r * 0.86, 6, [0, s, 0], 0.009);
  }
}
/* The SF6 density monitor and the filling valve beside it, on a gas block on the face at x (looking
   along dir): temperature compensated, so its dial reads density, green above the alarm and red
   below the lockout. */
function gasMonitor(g, x, y, z, dir) {
  const at = d => [x + dir * d, y, z];
  g.cylAx(at(0), at(0.13), 0.06, 'alu').only2d = true;
  const D = new Detail(g);
  D.box(x + dir * 0.02, y + 0.05, z - 0.045, 0.04, 0.2, 0.09, 'alu');
  D.cylAx(at(0.04), at(0.09), 0.018, 'brass');
  dial(g, at(0.115), [dir, 0, 0], 0.055);
  // The filling coupling, its cap screwed on
  g.rev([x + dir * 0.04, y + 0.11, z], [dir, 0, 0], [[0, 0.03], [0.02, 0.03], [0.02, 0.022], [0.04, 0.022], [0.04, 0.032], [0.075, 0.032], [0.08, 0.026], [0.08, 0]], 'brass', 12);
}
/* What the operator finds on the door beside the indicator and the plate that every breaker's cabinet
   has (breakers.js mechCab): a window on the operation counter and the closing spring's charged flag,
   the close and trip buttons under it, and the plugged socket for the hand crank that charges the
   spring when the motor cannot. x the middle of the cabinet, s the way its door looks along x. */
function mechFace(g, x, y, z, w, d, h, s) {
  const D = new Detail(g), xf = x + s * (w / 2 + 0.024), yw = y + s * d * 0.22, zw = z + h * 0.49;
  const on = (dy, zz, t, a, b, m) => D.box(xf + s * t / 2, yw + s * dy, zz, t, a, b, m);
  on(0, zw, 0.007, 0.15, 0.075, 'rubber');
  on(-0.03, zw + 0.024, 0.01, 0.062, 0.026, 'sign');
  on(0.04, zw + 0.024, 0.01, 0.04, 0.026, 'warn');
  for (const [dy, m] of [[-0.035, 'indO'], [0.035, 'indC']]) D.cylAx([xf, yw + s * dy, zw - 0.045], [xf + s * 0.018, yw + s * dy, zw - 0.045], 0.014, m);
  D.cylAx([xf, yw, zw - 0.11], [xf + s * 0.012, yw, zw - 0.11], 0.02, 'steelw').hex = true;
}
/* A cabinet's cables: from its glands into a steel pipe that stands on the ground under it, held to
   the column at xs (no column: it stands on its own under a frame). */
function cableEntry(g, x, y, z, xs) {
  const D = new Detail(g), top = z - Math.min(0.28, (z - 0.1) * 0.35);
  for (const o of [-0.1, 0, 0.1]) D.tube([[x, y + o, z - 0.04], [x, y + o * 0.7, (z + top) / 2 - 0.02], [x, y + o * 0.16, top - 0.02]], 0.014, 'cable');
  D.cyl(x, y, -0.1, 0.04, top + 0.1, 'galv');
  D.cyl(x, y, top - 0.03, 0.05, 0.035, 'galv');
  if (xs != null) D.box((x + xs) / 2, y, 0.62, Math.abs(x - xs) + 0.06, 0.05, 0.05, 'galv');
}
/* A mechanism cabinet on a pole's own column, its door along s: hung between two brackets with its
   floor no more than 1.3 m up, so a hand reaches the buttons (ABB 1.05 m, GE 1.47 m). Its drive
   rod comes out of the roof through a gaiter to the lever over it; on a support too low for that,
   the cabinet stands beside the crank housing and the pole's shaft runs straight into its back. */
function hungCabinet(g, col, s, sw, y, zf, zs, hw, k, st) {
  const w = 0.5, d = 0.6, h = 0.9 * k, low = zf - 0.12 - h < 0.3;
  const back = low ? Math.max(sw + 0.04, hw / 2 + 0.12) : sw + 0.04, x = col + s * (back + w / 2);
  const hc = low ? Math.max(0.55, Math.min(h, zs + 0.2 - 0.25)) : h, z = low ? 0.25 : Math.min(zf - 0.12 - h, 1.3);
  mechCab(g, x, y, z, w, d, hc, [s, 0], st);
  mechFace(g, x, y, z, w, d, hc, s);
  // Brackets: from the column to the cabinet's back, or from the crank housing where they stand side by side
  if (low) for (const f of [-1, 1]) g.box(col + s * (hw / 2 + back) / 2, y + f * d * 0.32, zf - 0.03, back - hw / 2 + 0.04, 0.06, 0.055, 'steel');
  else for (const zz of [z + 0.1, z + hc - 0.18]) g.box(col + s * (sw + back) / 2, y, zz, back - sw + 0.04, 0.4, 0.08, 'steel');
  cableEntry(g, x, y, z, z > 0.5 ? col + s * sw : null);
  return { x, low, back: col + s * back, roof: z + hc + 0.04 };
}
// The rod out of a cabinet's roof to a lever's pin
function driveRod(g, P, roof, xs) {
  g.rev([P[0], P[1], roof], Z, [[0, 0.05], [0.03, 0.05], [0.036, 0.034], [0.046, 0.045], [0.056, 0.034], [0.066, 0.045], [0.076, 0.03], [0.09, 0.026]], 'rubber', 12);
  const L = P[2] - 0.06 - roof, n = Math.floor(L / 2.5), D = new Detail(g);
  if (L > 0) rod(g, [P[0], P[1], roof - 0.02], [P[0], P[1], P[2] - 0.06], 0.02);
  // On a tall support the rod runs in guides off the column at xs, so it cannot bow
  for (let i = 1; i <= n; i++) D.box((P[0] + xs) / 2, P[1], roof + L * i / (n + 1), Math.abs(P[0] - xs) + 0.07, 0.07, 0.04, 'galv');
}
/* A cabinet under the pole beam at zl (the middle of the frame for three poles, 3AP1 FG; under each
   pole where each has its own, GL 310 F3), hung on two straps; on a frame too low for it, on the
   front of the beam (LTB 145D1/B, GL 310 to 312). */
function beamCabinet(g, x, s, y, zl, w, d, k, st) {
  const top = zl - 0.08, h = 1.1 * k, under = top - 0.3 >= 0.6, X0 = under ? x : x + s * (BEAM / 2 + 0.04 + w / 2);
  const hc = under ? Math.min(h, top - 0.3) : 0.7, z = under ? top - hc : 0.25;
  mechCab(g, X0, y, z, w, d, hc, [s, 0], st);
  mechFace(g, X0, y, z, w, d, hc, s);
  const D = new Detail(g);
  for (const f of [-1, 1]) under ? D.box(x, y + f * d * 0.3, z + hc + 0.04, w * 0.6, 0.05, 0.04, 'galv') : D.box(x + s * (BEAM / 2 + 0.02), y + f * d * 0.3, zl + 0.06, 0.04, 0.06, 0.16, 'galv');
  if (under) D.cyl(x, y, z + hc + 0.04, 0.05, 0.04, 'rubber');                         // the rod's seal into the beam
  cableEntry(g, X0, y, z, null);
}
/* The levers stand 25 degrees either side of the middle of their throw, so the rods sit a little
   to one side when the breaker is closed and to the other when it is open. */
const THROW = 25 * Math.PI / 180, STEP = 0.085;                       // STEP: from one lever on a shaft to the next

/* ---- The common frame ----------------------------------------------------------------------- */
/* Three poles on one closed beam of folded plate, w0 wide and D deep over the leg tops at zl (GE
   GL 310 to 312: 343 mm wide), at each x in xs. The levers, the coupling rods and the gas pipes
   run inside it: a cover each side of every pole, bolted on, opens on them. Two legs stand just
   outside the outer phases, and more between the phases where the beam would span over 7 m. */
const BEAM = 0.34;
function frame(g, ctx, xs, zl, D, style, E, z0) {
  const ph = ctx.ph, w = style === 'lattice' ? legW(zl + 0.22) : 2 * legR(zl + 0.22), lo = Math.min(...ph), hi = Math.max(...ph);
  const y0 = lo - 0.45 - w / 2, y1 = hi + 0.45 + w / 2, ys = [y0, y1], L = y1 - y0 + w + 0.1, Y = (y0 + y1) / 2;
  if (y1 - y0 > 7) for (let i = 1; i < ph.length; i++) ys.push((ph[i - 1] + ph[i]) / 2);
  for (const x of xs) {
    for (const y of ys) {
      const lat = style === 'lattice', b = w + (lat ? 0.14 : 0.22);
      pad(g, x, y, w + (lat ? 0.5 : 0.45), PLINTH);
      g.box(x, y, PLINTH, b, b, 0.03, 'steel');
      anchors(g, x, y, PLINTH + 0.03, b);
      if (lat) g.lat([x, y, PLINTH + 0.03], [x, y, zl - 0.02], w);
      else {
        for (const [ux, uy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) gusset(g, [x + ux * (w / 2 - 0.004), y + uy * (w / 2 - 0.004), PLINTH + 0.03], [ux * 0.1, uy * 0.1, 0], [0, 0, 0.18], 0.012);
        g.cyl(x, y, PLINTH + 0.03, w / 2, zl - PLINTH - 0.05, 'steel', w * 0.41);
      }
      g.box(x, y, zl - 0.02, w + 0.06, w + 0.06, 0.02, 'steel');
      riser(g, x + w / 2 + 0.01, y, PLINTH + 0.35);   // each leg bonded to the grid
    }
    g.box(x, Y, zl, BEAM, L, D, 'steel').only2d = true;
    g.ext([x, Y - L / 2 + 0.006, zl], [0, 1, 0], L - 0.012, rrect(D, BEAM).map(v => [v[0] + D / 2, v[1]]), 'galv', { u: Z });
    for (const s of [-1, 1]) {
      const yc = Y + s * L / 2, c = s < 0 ? yc : yc - 0.006;
      g.ext([x, c, zl - 0.008], [0, 1, 0], 0.006, rrect(D + 0.016, BEAM + 0.016).map(v => [v[0] + D / 2 + 0.008, v[1]]), 'galv', { u: Z });   // end cover
    }
    for (const y of ph) {
      const cw = 0.34, ch = D - 0.08;
      for (const s of [-1, 1]) {
        plate(g, [x + s * BEAM / 2, y, zl + D / 2], [s, 0, 0], rrect(cw, ch, 0.03, 2), 0.005, 'galv');
        bolts(g, [-1, 0, 1].flatMap(a => [-1, 1].map(b => [x + s * (BEAM / 2 + 0.005), y + a * (cw / 2 - 0.022), zl + D / 2 + b * (ch / 2 - 0.022)])), [s, 0, 0], 0.009);
      }
      // The column stands on a cast foot, bolted down through the beam's top
      const zb = zl + D, hf = z0 - zb, rb = Math.max(E.F + 0.012, BEAM / 2 - 0.012);
      g.cyl(x, y, zb, rb, hf, 'alu', E.F).only2d = true;
      g.rev([x, y, z0], Z, [[-hf, rb], [-hf + 0.022, rb], [-hf + 0.022, rb - 0.034], [Math.min(-0.03, -hf * 0.45), E.S + 0.004], [-0.022, E.S + 0.004], [-0.022, E.F], ...flangeIn(0, E)], 'alu');
      boltCircle(g, [x, y, zb + 0.022], rb - 0.017, 8, Z, 0.013);
      flangeBolts(g, [x, y, z0 + 0.022], Z, E);
    }
  }
  if (xs.length > 1) for (const y of ys) g.cylAx([Math.min(...xs) + w * 0.4, y, zl * 0.7], [Math.max(...xs) - w * 0.4, y, zl * 0.7], 0.05, 'steel');
  return { y0, y1, w };
}

/* ---- Corona rings ---------------------------------------------------------------------------- */
/* A corona ring R to the middle of its tube, on edge at (x, y, z) round an axis along x, on a cross
   of flat bar bolted to the casting inside it. The drawings show it as a disc's edge. */
function edgeRing(g, x, y, z, R, r = 0.03) {
  g.cylAx([x - r, y, z], [x + r, y, z], R + r, 'alu').only2d = true;
  g.ringAx([x, y, z], X, R, r, 'alu', [8, 32]);
  cross4(g, [x - 0.004, y, z], X, R);
}
// Its bracket: two flat bars crossed, R long from the middle
const cross4 = (g, c, a, R, w = 0.022) => g.ext(c, a, 0.008, [[w, w], [w, R], [-w, R], [-w, w], [-R, w], [-R, -w], [-w, -w], [-w, -R], [w, -R], [w, -w], [R, -w], [R, w]], 'alu', { u: [0, Math.SQRT1_2, Math.SQRT1_2] });

/* ---- Poles ------------------------------------------------------------------------------------ */
/* One break: the chamber stands on the column. z2 the top of the column. */
function singlePole(g, P, c, k, y, z1, z2, E, live) {
  const I = chamber(0.155 + 0.021 * P.intH, P.Isc, c.Um), C = ends(I), hl = r2(0.07 + 0.0001 * c.Um), z3 = z2 + hl, z4 = z3 + P.intH, ht = r2(0.12 + 0.03 * P.intH);
  const t = termT(P.Ir), zb = z2 + hl / 2, zt = z4 + ht * 0.55, R = Math.max(C.F, E.F) + 0.012;
  // The ears reach 0.47 m from the axis, where the conductor fittings expect them, or further off a wide chamber
  const reach = Math.max(0.47, 0.27 + I.r * 0.982);
  // The joint: the column's top flange, the lower terminal, the chamber's foot flange
  g.cyl(0, y, z2 - 0.022, C.F, hl + 0.044, 'alu').only2d = true;
  g.rev([0, y, z2], Z, [...flangeOut(0, E), [0, C.F - 0.02], [hl, C.F - 0.02], ...flangeIn(hl, C)], 'alu');
  flangeBolts(g, [0, y, z2 - 0.022], [0, 0, -1], E);
  flangeBolts(g, [0, y, z3 + 0.022], Z, C);
  terminal(g, 0, y, zb, 1, R, reach, P.Ir);
  housing(g, [0, y, z3], Z, P.intH, I, P.mat);
  // The top casting over the fixed contact, the upper terminal clamped under its cover
  g.cyl(0, y, z4 - 0.022, C.F, ht + 0.022, 'alu').only2d = true;
  g.cyl(0, y, z4 + ht, C.F, 0.05, 'alu', C.F * 0.55).only2d = true;
  g.rev([0, y, z4], Z, rounded([...flangeOut(0, C), [0.022, C.F], [0.022, C.S - 0.004, 0.012], [ht * 0.55 - t / 2 - 0.018, C.S - 0.004, 0.012], [ht * 0.55 - t / 2 - 0.018, C.F], [ht * 0.55 + t / 2 + 0.02, C.F, 0.006], [ht * 0.55 + t / 2 + 0.02, C.F * 0.76], [ht + 0.02, C.F * 0.7, 0.05], [ht + 0.05, C.F * 0.3, 0.03], [ht + 0.05, 0]], 3), 'alu');
  flangeBolts(g, [0, y, z4 - 0.022], [0, 0, -1], C);
  boltCircle(g, [0, y, zt + t / 2 + 0.02], C.F * 0.87, 8, Z, 0.011);
  terminal(g, 0, y, zt, -1, R, reach, P.Ir);
  g.ringAx([0, y, z4 + ht + 0.085], [0, 1, 0], 0.03, 0.009, 'galv', [6, 14]);   // lifting eye
  new Detail(g).cyl(0, y, z4 + ht + 0.045, 0.018, 0.014, 'galv');
  // A single break pole wants a ring only past the voltages it is sold for
  const ring = c.Um >= 362 ? Math.max(0.3 + 0.0002 * c.Um, C.F + 0.12) : 0;
  if (ring) { stays(g, 0, y, z4 + ht * 0.8, z4 + ht * 0.3, ring); g.ring(0, y, z4 + ht * 0.3, ring, 0.035); }
  live.push({ k, lowZ: z2, insBase: z1, halfW: Math.max(0.2, I.r, ring ? ring + 0.04 : 0) });
  return { a: [-reach, y, zt], b: [reach, y, zb] };
}
/* Two breaks, or four: a gear head on each column, chambers out to both sides of it. The pole
   ends at x = +-(e + 0.53), its terminals along the line the current takes. */
function teePole(g, P, c, k, y, z1, z2, E, live, cols) {
  const four = P.variant === 'quad', I = chamber((0.095 + 0.0392 * P.intH) * 1.15, P.Isc, c.Um), C = ends(I);
  const hz = r2(0.5 + 0.0004 * c.Um), zh = z2 + hz / 2, a0 = four ? 0.21 : 0.4, xo = cols.x + a0 + P.intH, e = xo - 0.02, t = termT(P.Ir), w = palmW(P.Ir);
  const capR = 0.08 + 0.02 * P.intH, zc = zh - I.r - capR - 0.12;
  const sr = c.Um >= 300 ? 0.18 + 0.0004 * c.Um : 0, rn = C.S - 0.012, rb = Math.min(hz * 0.4, (a0 - 0.03) / 0.7);
  for (const m of cols.at) {
    // The gear head: the insulating rod comes up the neck, and links either side of it push the moving contacts apart
    g.cylAx([m - a0, y, zh], [m + a0, y, zh], rb, 'alu').only2d = true;
    g.cyl(m, y, z2, E.F, hz / 2 - rb * 0.7, 'alu').only2d = true;
    const half = [...flangeOut(0, C), [0.022, C.F], [0.022, rn], ...(four ? [] : [[a0 - rb * 1.05, rn, 0.03]]), [a0 - rb * 0.7, rb, 0.05]];
    g.rev([m - a0, y, zh], X, rounded([...half, ...half.map(([u, r, f]) => [2 * a0 - u, r, f]).reverse()], 3), 'alu');
    g.rev([m, y, z2], Z, rounded([...flangeOut(0, E), [0.022, E.F], [0.022, E.S, 0.02], [hz / 2 - rb * 0.95, E.S + 0.01, 0.03], [hz / 2 - rb * 0.5, rb * 0.93]], 3), 'alu');
    flangeBolts(g, [m, y, z2 - 0.022], [0, 0, -1], E);
    g.rev([m, y - rb - 0.03, zh], [0, 1, 0], [[0, 0], [0, rb * 0.6], [0.022, rb * 0.6], [0.022, rb * 0.5], [2 * rb + 0.038, rb * 0.5], [2 * rb + 0.038, rb * 0.6], [2 * rb + 0.06, rb * 0.6], [2 * rb + 0.06, 0]], 'alu', 20);
    for (const s of [-1, 1]) boltCircle(g, [m, y + s * (rb + 0.03), zh], rb * 0.5, 6, [0, s, 0], 0.011);
    if (c.Um >= 420) {   // the ring under the head
      g.ring(m, y, z2 + 0.03, sr * 0.9, 0.03);
      cross4(g, [m, y, z2 + 0.026], Z, sr * 0.9);
    }
    for (const s of [-1, 1]) {
      const xa = m + s * a0, xb = xa + s * P.intH, dir = [s, 0, 0], outer = !four || s === Math.sign(m), at = d => [xb + s * d, y, zh];
      housing(g, [xa, y, zh], dir, P.intH, I, P.mat);
      flangeBolts(g, [xa + s * 0.022, y, zh], dir, C);
      flangeBolts(g, [xb - s * 0.022, y, zh], [-s, 0, 0], C);
      for (const [x, d] of [[xa, -1], [xb, 1]]) g.cylAx([x - s * 0.022, y, zh], [x + s * 0.022, y, zh], C.F, 'alu').only2d = true;
      if (outer) {
        // The end casting, the fixed contact behind it, and the terminal pad on its nose
        g.cylAx([s * e, y, zh], [s * (e + 0.26), y, zh], rn, 'alu').only2d = true;
        g.rev([xb, y, zh], dir, rounded([...flangeOut(0, C), [0.022, C.F], [0.022, rn, 0.02], [0.1, rn, 0.05], [0.17, 0.085, 0.03], [0.225, 0.085], [0.225, 0]], 3), 'alu');
        g.box(s * (e + 0.39), y, zh - t / 2, 0.28, w, t, 'alu').only2d = true;
        const { n, p } = drilling(w), pads = palmPad(g, [s * (e + 0.22), y, zh], dir, Z, 0.31, w, t, 'alu', { nx: n, ny: n, p, r: 0.007 });
        const ear = pads.filter((_, i) => (Math.floor(i / n) % (n - 1)) === 0 && ((i % n) % (n - 1)) === 0);
        bolts(g, ear, Z, 0.012);
        bolts(g, ear.map(v => [v[0], v[1], v[2] - t]), [0, 0, -1], 0.012);
        if (sr) edgeRing(g, s * (e + 0.1), y, zh, sr - 0.03);
      } else {
        // The inner ends of the two columns' chambers, face to face across the middle of the pole
        g.rev([xb, y, zh], dir, [...flangeOut(0, C), [0.022, C.F], [0.022, 0.07], [0.055, 0.07], [0.055, 0]], 'alu');
        if (sr) edgeRing(g, xb + s * 0.045, y, zh, sr * 0.8 - 0.025, 0.025);
      }
      // What stands in parallel with the chamber is bolted to its two end flanges by flat arms
      const arms = (zq, rq, up) => {
        for (const x of [xa + s * 0.028, xb - s * 0.028]) {
          const L = Math.abs(zq - zh);
          g.box(x, y, Math.min(zq, zh + up * C.S * 0.9), 0.012, 0.07, L - C.S * 0.9, 'alu').only2d = true;
          plate(g, [x - 0.006, y, zh + up * C.S * 0.9], X, lug(L - C.S * 0.9, 0.08), 0.012, 'alu', { u: [0, 0, up] });
        }
        const x0 = xa + s * 0.034, Lq = P.intH - 0.068, cap = [[0, 0.03], [0.02, 0.03], [0.02, rq * 0.9], [0.075, rq * 0.9], [0.075, rq * 0.5]];
        g.rev([x0, y, zq], dir, [[0, 0], ...cap, ...cap.map(([u, r]) => [Lq - u, r]).reverse(), [Lq, 0]], 'alu', 16);
        const q = g.insAx([x0 + s * 0.05, y, zq], [x0 + s * (Lq - 0.05), y, zq], rq, rq * 0.62, P.mat);
        q.bare = true;
        for (const u of [0, Lq - 0.05]) g.cylAx([x0 + s * u, y, zq], [x0 + s * (u + 0.05), y, zq], rq * 0.9, 'alu').only2d = true;
      };
      if (P.gcap !== 'no') arms(zc, capR, -1);
      // A closing resistor over the chamber: its contact closes a few milliseconds before the main ones
      if (P.pir === 'yes') arms(zh + I.r * 1.694 + 0.08, I.r * 0.62, 1);
    }
  }
  // Two columns in series: flexible straps between their inner ends
  if (four) {
    const x = cols.x - a0 - P.intH - 0.05;
    for (const o of [-0.045, 0, 0.045]) new Detail(g).tube([[-x, y + o, zh + 0.05], [-x * 0.5, y + o, zh + 0.085], [x * 0.5, y + o, zh + 0.085], [x, y + o, zh + 0.05]], 0.014, 'alu');
  }
  live.push({ k, lowZ: P.gcap !== 'no' ? Math.min(z2, zc - capR) : z2, insBase: z1, halfW: Math.max(0.3, I.r * 1.05, sr) });
  return { a: [-(e + 0.53), y, zh], b: [e + 0.53, y, zh] };
}

/* ---- To 52 kV ------------------------------------------------------------------------------------ */
/* The vacuum breaker (ABB OVB-VBF, 24 to 40.5 kV): three poles at the breaker's own spacing on a pole
   duct 0.2 m deep with the crank linkage inside it, on a frame of steel angles, the mechanism's
   cabinet hung under the duct between its legs. Each pole is two porcelains: the upper one round
   the vacuum interrupter, the lower one round the insulating rod, the lower terminal between them. */
function vacuum(P, ctx) {
  const g = new Geo(), c = ctx.c, z0 = P.supH, term = [];
  const Npp = clearanceN(c.Um, c.LI, c.SI, c.clr).pp / 1000, pp = r2(Math.max(VAC_PP, Npp + 0.3)), ph = ctx.ph.map(y => Math.sign(y) * pp);
  // The frame: a plinth at either end, four angle legs leaning in to the duct, tied round their tops and across the back
  const zd = z0 - 0.2, zt = zd - 0.06, xa = 0.3, foot = pp + 0.12, head = pp - 0.04, A = angle(0.08), slope = z => foot + (head - foot) * (z - PLINTH) / (zt - PLINTH);
  for (const sy of [-1, 1]) g.box(0, sy * (pp - 0.05), 0, 2 * xa + 0.5, 0.5, PLINTH, 'conc');
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
    const a = [sx * (xa + 0.04), sy * foot, PLINTH + 0.015], b = [sx * (xa + 0.04), sy * head, zt], d = b.map((v, i) => v - a[i]);
    g.cylAx(a, b, 0.04, 'steel').only2d = true;
    g.ext(a, d, Math.hypot(...d), A.map(([u, v]) => [-sx * u, -sy * v]), 'galv', { u: X });
    g.box(sx * xa, sy * (foot - 0.04), PLINTH, 0.2, 0.2, 0.015, 'steel');
    const at = [-1, 1].flatMap(p => [-1, 1].map(q => [sx * xa + p * 0.072, sy * (foot - 0.04) + q * 0.072, PLINTH + 0.015]));
    bolts(g, at, Z, 0.016);
  }
  const tie = (p, q, up) => steel(g, p, q, angle(0.06), up);
  for (const sy of [-1, 1]) {
    g.box(0, sy * head, zt, 2 * xa + 0.08, 0.06, 0.06, 'steel').only2d = true;
    steel(g, [-xa - 0.04, sy * head, zt], [xa + 0.04, sy * head, zt], angle(0.06).map(([u, v]) => [-sy * u, v]).reverse());   // under the duct
    const z = PLINTH + (zt - PLINTH) * 0.3;
    tie([-xa - 0.04, sy * (slope(z) - 0.012), z], [xa + 0.04, sy * (slope(z) - 0.012), z]);
  }
  const zb = [PLINTH + 0.25, zt - 0.1], D = new Detail(g);
  for (const s of [-1, 1]) {   // crossed flats on the back: the door side stays open
    const a = [-xa - 0.045 - s * 0.004, -s * slope(zb[0]), zb[0]], b = [-xa - 0.045 - s * 0.004, s * slope(zb[1]), zb[1]];
    g.cylAx(a, b, 0.015, 'steel').only2d = true;
    steel(g, a, b, rrect(0.05, 0.006), X);
  }
  // The pole duct: folded plate, closed at the ends, a lifting eye at each
  const Lp = 2 * pp + 0.7, dw = 0.36;
  g.box(0, 0, zd, dw, Lp, 0.2, 'steel').only2d = true;
  g.ext([0, -Lp / 2 + 0.005, zd + 0.1], [0, 1, 0], Lp - 0.01, rrect(0.2, dw), 'galv', { u: Z });
  for (const s of [-1, 1]) {
    plate(g, [0, s * (Lp / 2 - 0.005), zd + 0.1], [0, s, 0], rrect(dw + 0.012, 0.212), 0.005, 'galv');
    bolts(g, [-1, 1].flatMap(a => [-1, 1].map(b => [a * dw * 0.42, s * Lp / 2, zd + 0.1 + b * 0.07])), [0, s, 0], 0.01);
    g.ringAx([0, s * (Lp / 2 - 0.09), z0 + 0.035], X, 0.028, 0.009, 'galv', [6, 14]);
  }
  // A pole: its sheds are short and its core narrow, as 36 kV asks; the bottle in it widens with the current it breaks
  const I = { r: 0.105, rc: 0.06 }, rc = Math.max(0.04, 0.07 * Math.sqrt(P.Isc / 40)), V = { r: rc + 0.045, rc }, E = ends(I), F = ends(V), R = Math.max(E.F, F.F) + 0.012, t = termT(P.Ir);
  ph.forEach((y, k) => {
    const z2 = z0 + P.colH, z3 = z2 + 0.08, z4 = z3 + P.intH, zu = z4 + 0.05;
    housing(g, [0, y, z0], Z, P.colH, I, P.mat);
    g.rev([0, y, z0], Z, [[0, E.F + 0.03], [0.014, E.F + 0.03], [0.014, E.F], ...flangeIn(0.014, E).slice(1)], 'alu');
    boltCircle(g, [0, y, z0 + 0.014], E.F + 0.012, 6, Z, 0.012);
    g.cyl(0, y, z2, F.F, 0.08, 'alu').only2d = true;
    g.rev([0, y, z2], Z, [...flangeOut(0, E), [0, F.F - 0.02], [0.08, F.F - 0.02], ...flangeIn(0.08, F)], 'alu');
    flangeBolts(g, [0, y, z2 - 0.022], [0, 0, -1], E, 6);
    flangeBolts(g, [0, y, z3 + 0.022], Z, F, 6);
    terminal(g, 0, y, z2 + 0.04, 1, R, 0.34, P.Ir);
    housing(g, [0, y, z3], Z, P.intH, V, P.mat);
    g.cyl(0, y, z4, F.F, 0.1, 'alu', F.S).only2d = true;
    g.rev([0, y, z4], Z, rounded([...flangeOut(0, F), [0.018, F.F], [0.018, F.S], [0.05 - t / 2, F.S], [0.05 - t / 2, F.F], [0.05 + t / 2 + 0.014, F.F, 0.004], [0.05 + t / 2 + 0.014, F.S], [0.1, F.S * 0.8, 0.02], [0.1, 0]], 3), 'alu');
    flangeBolts(g, [0, y, z4 - 0.022], [0, 0, -1], F, 6);
    terminal(g, 0, y, zu, -1, R, 0.34, P.Ir);
    term.push({ a: [-0.34, y, zu], b: [0.34, y, z2 + 0.04] });
    ctx.live.push({ k, lowZ: z2, insBase: z0, halfW: Math.max(0.12, V.r * 1.04) });
  });
  // The mechanism's cabinet, up against the duct, its door to the access side
  const w = 2 * xa - 0.08, d = Math.min(0.9, 2 * pp + 0.3), h = Math.max(0.42, Math.min(Math.max(0.85, Math.min(1.35, Math.sqrt(P.Isc / 40))), zt - 0.04 - PLINTH - 0.15)), zc = zt - 0.04 - h;
  mechCab(g, 0, 0, zc, w, d, h, [1, 0], P.state);
  mechFace(g, 0, 0, zc, w, d, h, 1);
  for (const s of [-1, 1]) D.box(0, s * d * 0.3, zt, dw, 0.05, 0.06, 'galv');
  D.cyl(0, 0, zt, 0.05, 0.06, 'rubber');
  cableEntry(g, 0, 0, zc, null);
  earthPad(g, xa + 0.065, -slope(0.45) + 0.04, 0.4);
  return { prims: g.p, term };
}

def({
  type: 'cb', name: 'Circuit breaker (live tank)', short: 'Circuit breaker', group: 'switch', desig: 'Q0', role: 'series', kind: 'bay',
  params: [
    { k: 'variant', label: 'Pole', opts: [['single', 'I-type, one break'], ['double', 'T-type, two breaks'], ['quad', 'T-type, four breaks'], ['vac', 'Vacuum, three poles on one frame']], def: c => c.Um <= 52 ? 'vac' : c.Um <= 300 ? 'single' : 'double', tip: '', tipOpts: {
      single: 'one SF6 interrupter on a column, up to 300 kV (Siemens 3AP1, ABB LTB E1).',
      double: 'two SF6 interrupters in a T, 362 to 550 kV (Siemens 3AP2, ABB LTB E2, GE GL 317).',
      quad: 'four SF6 interrupters, in two Ts joined in series, for 800 kV (Siemens 3AP4, GE GL 318).',
      vac: 'the outdoor breaker below 52 kV.' } },
    STATE('cb'),
    SUPH,
    { k: 'colH', label: 'Column insulator', unit: 'm', min: 0.3, max: 8, step: 0.05, def: (c, P) => r2(P.variant === 'quad' ? c.ins * 1.1 : P.variant === 'double' ? c.ins * 1.05 : P.variant === 'vac' ? 0.4 : interp(LT1, c.Um)[0]), tip: 'The pole\'s own support column, from the maker\'s table: not the station post insulator.' },
    { k: 'intH', label: 'Interrupter length', unit: 'm', min: 0.3, max: 6, step: 0.05, def: (c, P) => r2(P.variant === 'quad' ? c.ins * 0.36 : P.variant === 'double' ? c.ins * 0.62 : P.variant === 'vac' ? 0.5 : interp(LT1, c.Um)[1]), tip: 'Set by the breaking duty and the chamber the maker uses, so it does not follow the voltage in step.' },
    { k: 'support', label: SUPPORT.label, opts: SUPPORT.opts, def: (c, P) => P.variant === 'vac' || (c.Um <= 170 && (c.p || 0) <= 2.5) ? 'common' : 'individual', tip: 'A common pole beam on two columns suits a phase spacing up to about 2.5 m (ABB LTB D1/B). Wider spacing takes one support per pole.' },
    SUPSTYLE,
    { k: 'mech', label: 'Operating mechanism', opts: [['common', 'One for three poles'], ['pole', 'One per pole']], def: (c, P) => tee(P) || c.Um >= 245 ? 'pole' : 'common', tip: 'One per pole where the line has single pole auto reclosing. A two- or four-chamber pole always has one per pole.' },
    { k: 'gcap', label: 'Grading capacitors', opts: [['yes', 'Fitted'], ['no', 'None']], def: () => 'yes', when: P => tee(P), tip: 'Across the chambers of a two- or four-break pole, where the specification asks for them. Many 420 and 550 kV poles have none.' },
    { k: 'pir', label: 'Closing resistors', opts: [['no', 'None'], ['yes', 'Fitted']], def: () => 'no', when: P => tee(P), tip: 'Pre-insertion resistors that limit switching overvoltages when a long line is energised: an option from 362 to 550 kV (Siemens 3AP3, GE GL 317, Hitachi Energy HPL). Each sits in its own housing over its chamber, switched in a few milliseconds before the main contacts close.' },
    MAT,
    { k: 'Ir', label: 'Rated current', unit: 'A', min: 50, max: 12000, step: 50, def: c => c.Irf || 2000, tip: 'Normal current. IEC 62271-1 preferred values: 630, 800, 1000, 1250, 1600, 2000, 2500, 3150, 4000 A. It sizes the terminal plates: 20 mm thick to 3150 A, 28 mm above.' },
    { k: 'Isc', label: 'Short-circuit breaking current', unit: 'kA', min: 1, max: 125, step: 0.5, def: c => c.Ik || 40, tip: 'IEC 62271-100 preferred values: 16, 20, 25, 31.5, 40, 50, 63 kA. More of it takes a wider chamber and a larger spring mechanism.' },
  ],
  len: (P, c) => 2 * lt.half(P, c) + 0.1,
  build(P, ctx) {
    if (P.variant === 'vac') return vacuum(P, ctx);
    const g = new Geo(), c = ctx.c, z0 = P.supH, y3 = [...ctx.ph].sort((a, b) => a - b), mid = ctx.ph[Math.floor(ctx.ph.length / 2)];
    const hh = r2(0.3 + 0.0006 * c.Um), zf = z0 - hh, hw = r2(0.45 + 0.0006 * c.Um), hd = r2(0.4 + 0.0004 * c.Um);   // the crank housing under a column
    const indiv = P.support === 'individual', I = column(P.colH), E = ends(I);
    // Four breaks: two gear heads 0.21 m to a side, 0.24 m between the ends that face each other
    const xc = P.variant === 'quad' ? 0.12 + P.intH + 0.21 : 0, cols = { x: xc, at: xc ? [-xc, xc] : [0] };
    // A two- or four-chamber pole is operated pole by pole: no maker links them to one mechanism
    const mech = tee(P) ? 'pole' : P.mech, open = P.state === 'open' ? 1 : -1;
    // More current to break takes a longer stroke against more gas pressure: more spring, a bigger cabinet
    const k = Math.max(0.85, Math.min(1.35, Math.sqrt(P.Isc / 40)));
    // The poles, on their columns
    const poles = () => {
      const term = [];
      ctx.ph.forEach((y, i) => {
        for (const x of cols.at) supportColumn(g, x, y, z0, P.colH, I, P.mat);
        term.push((tee(P) ? teePole : singlePole)(g, P, c, i, y, z0, z0 + P.colH, E, ctx.live, cols));
      });
      return term;
    };
    if (!indiv) {
      const zl = Math.max(PLINTH + 0.15, zf - (zf > 4 ? 0.3 : 0.22)), D = 0.62 * (z0 - zl), f = frame(g, ctx, cols.at, zl, D, P.supStyle, E, z0);
      for (const x of cols.at) for (const y of mech === 'pole' ? y3 : [mid]) {
        beamCabinet(g, x, x < 0 ? -1 : 1, y, zl, ...(mech === 'pole' ? [0.6, 0.55] : [0.7, 0.9]), k, P.state);
        gasMonitor(g, x - (x < 0 ? -1 : 1) * BEAM / 2, y + Math.min(0.4, Math.abs(y3[1] - y3[0] || 1) * 0.36), zl + D * 0.55, x < 0 ? 1 : -1);
      }
      for (const x of cols.at) for (const y of [f.y0, f.y1]) earthPad(g, x + BEAM / 2 + 0.025, y, zl + D * 0.3);
      return { prims: g.p, term: poles() };
    }
    const cr = colR(zf, c), sw = P.supStyle === 'lattice' ? legW(zf) / 2 : cr;   // half a support column's width
    support(g, ctx, P, cols.at, zf, null, cr);
    const zs = zf + hh * 0.55, L = Math.min(0.14, hh * 0.34), S = Math.sin(THROW), C = Math.cos(THROW), last = y3.length - 1;
    y3.forEach((y, i) => cols.at.forEach(x => crankHousing(g, x, y, zf, hh, hw, hd, E, mech === 'pole' ? [-1, 1] : [...(i ? [] : [-1]), ...(i < last ? [] : [1])])));
    const term = poles();
    const drive = (y, x, arms) => {   // the cabinet on the column at x, and the lever over it
      const s = x < 0 ? -1 : 1, q = hungCabinet(g, x, s, sw, y, zf, zs, hw, k, P.state), x0 = x + s * hw / 2;
      earthPad(g, x0 + s * 0.02, y - hd * 0.3, zf + 0.04);
      gasMonitor(g, x - s * (hw / 2 - 0.01), y, zf + hh * 0.5, -s);
      if (q.low) { const p = shaft(g, x0, x0 + s * 0.075, y, zs, arms(0)); rod(g, [x0, y, zs], [q.back + s * 0.02, y, zs], 0.02); return { p, x: x0 + s * 0.075 }; }
      // The cabinet's rod takes the outermost lever, clear of the coupling rods' own
      const p = shaft(g, x0, q.x, y, zs, [...arms(STEP), { d: [C, open * S], L, rods: [[0, 0, -1]] }]);
      driveRod(g, p[p.length - 1], q.roof, x + s * sw * 0.7);
      return { p, x: q.x - s * STEP };
    };
    if (mech === 'pole') { for (const y of y3) for (const x of cols.at) drive(y, x, () => []); return { prims: g.p, term }; }
    // One mechanism: it turns the middle pole's shaft, and rods from a second lever there turn the others'
    const m = y3.indexOf(mid), arm = (i, o) => ({ o, d: [open * S, -C], L, rods: [...(i < last ? [[0, 1, 0]] : []), ...(i ? [[0, -1, 0]] : [])] }), D = drive(mid, 0, o => [arm(m, o)]), pins = [];
    y3.forEach((y, i) => { pins[i] = i === m ? D.p[0] : shaft(g, hw / 2, D.x, y, zs, [arm(i)])[0]; });
    for (let i = 0; i < last; i++) {
      rod(g, [D.x, pins[i][1] + 0.08, pins[i][2]], [D.x, pins[i + 1][1] - 0.08, pins[i][2]], pushR(y3[i + 1] - y3[i]));
      /* One mechanism, one gas system: the poles' gas spaces are piped together to the one density
         monitor (LTB D1/B), so a leak on any pole shows on the one gauge and the one alarm. The pipe
         lies in a channel bolted between the crank housings, clear of the moving rods. */
      const a = y3[i] + hd / 2 - 0.012, b = y3[i + 1] - hd / 2 + 0.012, x = -hw * 0.2, z = zf + 0.1, U = upn(Math.max(0.08, (b - a) / 40)), uw = -U[0][1];
      steel(g, [x, a, z], [x, b, z], U, X);
      for (const [y, n] of [[a, 1], [b, -1]]) {
        plate(g, [x, y, z + 0.01], [0, n, 0], rrect(2 * uw + 0.08, 0.11, 0.015, 2), 0.01, 'galv');
        bolts(g, [-1, 1].map(s => [x + s * (uw + 0.022), y + n * 0.01, z + 0.02]), [0, n, 0], 0.012);
      }
      const G = new Detail(g);
      G.tube([[x, a, z + 0.03], [x, b, z + 0.03]], 0.008, 'alu');
      G.tube([[x + 0.022, a, z + 0.024], [x + 0.022, b, z + 0.024]], 0.007, 'cable');   // and the heaters' supply
    }
    return { prims: g.p, term };
  },
});
