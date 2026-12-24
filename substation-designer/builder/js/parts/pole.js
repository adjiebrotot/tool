/* A steel pole on its foundation, and the floodlight that stands on one: what the lighting pole, the
   CCTV pole and a lightning mast's lamps share.

   The pole is folded from plate and tapers, eight-sided, welded to a base plate that four or six bolts
   hold down on a concrete pier, with ribs between them. It is earthed to the grid by a strip on a boss.
   What it carries comes down to the ground one of three ways:

     hinge   the pole parts at a bolted flange a metre up and lies down on a hinge
     winch   a carriage with the lamps on it runs down the outside on a rope, from a winch behind a
             door in the foot
     fixed   it does not: somebody goes up to it */

import { Detail, bolts } from './detail.js';
import { riser } from './common.js';
import { circle, gusset, plate, rrect, strip } from './shapes.js';

export const poleSize = H => {
  const rb = Math.round((0.035 + 0.0075 * H) * 1000) / 1000;
  return { rb, rt: Math.max(0.035, Math.round(rb * 500) / 1000), side: Math.round((0.5 + 0.02 * H) * 100) / 100, pier: H < 5 ? 0.1 : 0.2 };
};
/* The pole from the ground to H at the origin. +x is the way what it carries looks; the door is on -x.
   Gives { r (its radius at a height), z0 (the top of its base plate), side } */
export function pole(g, H, down = 'fixed') {
  const d = new Detail(g), { rb, rt, side, pier } = poleSize(H), N = 8, kN = 1 / Math.cos(Math.PI / N);
  const zp = pier + 0.025, r = z => rb + (rt - rb) * (z - zp) / (H - zp), Rp = rb + 0.1, hinge = down === 'hinge', winch = down === 'winch';
  g.box(0, 0, 0, side, side, pier, 'conc');
  d.box(0, 0, -0.4, side, side, 0.4, 'conc');
  // The base plate, its bolts with a nut and washer each, and the ribs between them
  const nb = H > 12 ? 6 : 4, at = [];
  d.ext([0, 0, pier], [0, 0, 1], 0.025, rrect(2 * Rp, 2 * Rp, 0.03, 2), 'steel', { u: [1, 0, 0] });
  for (let i = 0; i < nb; i++) { const a = (i + 0.5) * 2 * Math.PI / nb, R = nb === 4 ? (Rp - 0.04) * Math.SQRT2 : Rp - 0.04; at.push([Math.cos(a) * R, Math.sin(a) * R, zp]); }
  bolts(g, at, [0, 0, 1], 0.021);
  for (const p of at) d.cyl(p[0], p[1], zp + 0.024, 0.012, 0.03, 'galv');
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2, c = Math.cos(a), s = Math.sin(a); gusset(g, [c * (rb - 0.004), s * (rb - 0.004), zp], [c * 0.08, s * 0.08, 0], [0, 0, 0.14], 0.01); }

  // The shaft, faceted, and the round outline that stands for it on the drawings
  const poly = R => circle(R * kN, N).map(([x, y]) => { const c = Math.cos(Math.PI / N), s = Math.sin(Math.PI / N); return [x * c - y * s, x * s + y * c]; });
  const shaft = (a, b) => { g.cyl(0, 0, a, r(a), b - a, 'galv', r(b)).only2d = true; const k = r(b) / r(a); d.ext([0, 0, a], [0, 0, 1], b - a, poly(r(a)), 'galv', { u: [1, 0, 0], s2: [k, k], flat: true }); };
  const zh = zp + 1.1;
  if (hinge) {
    shaft(zp, zh - 0.025); shaft(zh + 0.025, H);
    const rf = r(zh) + 0.06;
    d.cyl(0, 0, zh - 0.025, rf, 0.025, 'steel'); d.cyl(0, 0, zh, rf, 0.025, 'steel');
    bolts(g, [1, 2, 3, 4, 5].map(i => [Math.cos(i * Math.PI / 3) * (rf - 0.025), Math.sin(i * Math.PI / 3) * (rf - 0.025), zh + 0.025]), [0, 0, 1], 0.012);
    // The hinge on +x: two cheeks off the foot, one off the pole, and the pin
    for (const y of [-0.05, 0.05]) d.ext([0, y - 0.008, 0], [0, 1, 0], 0.016, [[r(zh) - 0.004, -zh + 0.2], [rf + 0.09, -zh + 0.035], [rf + 0.09, -zh - 0.035], [rf + 0.012, -zh - 0.035], [rf + 0.012, -zh + 0.03], [r(zh) - 0.004, -zh + 0.03]], 'steel', { u: [1, 0, 0] });
    d.ext([0, -0.012, 0], [0, 1, 0], 0.024, [[r(zh) - 0.004, -zh - 0.2], [rf + 0.09, -zh - 0.035], [rf + 0.09, -zh + 0.035], [rf + 0.012, -zh + 0.035], [rf + 0.012, -zh - 0.03], [r(zh) - 0.004, -zh - 0.03]], 'steel', { u: [1, 0, 0] });
    d.cylAx([rf + 0.055, -0.075, zh], [rf + 0.055, 0.075, zh], 0.016, 'steelw');
  } else shaft(zp, H);
  d.cyl(0, 0, H, rt * kN + 0.006, 0.012, 'galv');

  // The door: a hand's opening to the cable, or the tall one to the winch
  if (!hinge) {
    const hh = winch ? 0.9 : 0.4, hw = Math.min(winch ? 0.2 : 0.12, 1.1 * rb), z = zp + (winch ? 0.35 : 0.45), rm = r(z), up = { u: [0, -1, 0] };
    plate(g, [-(rm - 0.04), 0, z + hh / 2], [-1, 0, 0], rrect(hw + 0.03, hh + 0.03, 0.03, 2), 0.058, 'galv', up);
    plate(g, [-(rm + 0.018), 0, z + hh / 2], [-1, 0, 0], rrect(hw, hh, 0.02, 2), 0.005, 'galv', up);
    bolts(g, [0.08, 0.92].map(f => [-(rm + 0.023), 0, z + hh * f]), [-1, 0, 0], 0.008);
  }
  // The earth: a strip up the pier to a boss on the foot
  riser(g, 0, -(rb + 0.02), zp + 0.3, 0, -1);
  d.box(0, -(rb + 0.004), zp + 0.24, 0.05, 0.03, 0.06, 'galv');
  return { r, zp, side, pier, rt, rb, kN };
}

/* An LED floodlight on its stirrup, hung or stood at (x, y, z) and facing out along yaw, dipped (radians
   below level) to the yard: a flat cast body finned down its back, the lenses on its face. */
export function lamp(g, x, y, z, yaw, stand = 1, dip = 0.7) {
  const c = Math.cos(yaw), s = Math.sin(yaw), W = 0.4, u = [c, s, 0], along = [-s, c, 0];
  const at = (a, o, v) => [x + u[0] * o + along[0] * a, y + u[1] * o + along[1] * a, z + v];
  g.box(x + c * 0.08, y + s * 0.08, z, 0.16, 0.42, 0.34, 'paintd', yaw).only2d = true;
  // The body's side, drawn out across its width: front face dipped, fins on the back
  const co = Math.cos(dip), si = Math.sin(dip), P = (f, v) => [0.09 + f * co + v * si, 0.17 - f * si + v * co];
  const back = [-0.05, -0.012], pg = [P(0.05, -0.16), P(0.05, 0.16)];
  for (let i = 0; i < 16; i++) pg.push(P(back[(i + 1 >> 1) % 2], 0.155 - (i >> 1) * 0.04 - (i % 2) * 0.03));
  g.ext(at(-W / 2, 0, 0), along, W, pg.map(([a, b]) => [a, -b]), 'paintd', { u });
  const n = [u[0] * co, u[1] * co, -si], f = P(0.05, 0);
  plate(g, at(0, f[0], f[1]), n, rrect(W - 0.05, 0.27, 0.02, 1), 0.006, 'sign', { u: along });
  // The stirrup: up both ends from the bracket, a pivot bolt each side
  const h = W / 2 + 0.018, d = new Detail(g);
  for (const e of [-1, 1]) d.cylAx(at(e * (W / 2 - 0.004), 0.09, 0.17), at(e * (h + 0.012), 0.09, 0.17), 0.011, 'galv');
  g.ext(at(0, 0.09 - 0.02, 0), u, 0.04, strip(stand > 0 ? [[-h, 0.21], [-h, 0], [h, 0], [h, 0.21]] : [[-h, 0.13], [-h, 0.42], [h, 0.42], [h, 0.13]], 0.006), 'galv', { u: along });
}
