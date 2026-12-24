/* The tank, cover and conservator of a power transformer (power-transformer.js), from the plinth up.
   oilUnit (power.js) hands over to txTank when it is given it as D.shell; the other oil-filled units
   keep their plainer tank.

   Tank        a welded steel box with bent corners, vertical box stiffeners with sloped ends that shed
               water, a belt under the rim, the flange, its gasket and the cover plate over it. Up to
               100 MVA the cover is bolted down; above, the two flanges are welded together before the
               final test (NamPower power transformer specification, 4.10.14)
   To move it  jacking pads by the mass with oil: up to 60 t the pad 170 x 170 mm, its middle 115 mm
               off the tank and 495 mm over the base; above 60 t 210 x 210, 150 and 675 mm (NamPower
               table 7). Four lifting lugs, or on the heaviest units bollards on a doubler plate
               (outline drawings, IEEMA Power Transformer Standardisation Manual, annexure 2.1)
   Conservator the main compartment and the tap changer's own at the +y end, each with its magnetic
               oil level gauge (a dial of 250 mm at most, eight bolts on a 225 mm circle, IEEMA) and its
               breathers: in series for a dry unit, two below 220 kV and three from 220 kV, at 1.2 m over
               the rails (OPTCL technical specification 2025, 13.6). The Buchholz pipe is 50 mm up to
               10 000 L and 75 mm above (NamPower)
   A three-winding unit's stands across the tank's +y end instead (G.across), on a frame off the cover.
   Everything the drawings show stands as in oilUnit; what is added is 3D only. */

import { Geo, place, roundedRun } from '../geo.js';
import { Detail, bolts, boltCircle, dial } from './detail.js';
import { rrect, lug, plate, gusset, strip } from './shapes.js';
import { ZP, ZR, buchholzPipe, breather, massOf } from './power.js';
import { coolers } from './cooling.js';

const up = [0, 0, 1], X = [1, 0, 0];
const flat = q => { if (q) q.only2d = true; return q; };          // the drawings' plain box or cylinder
export const WELDED = 100;                                         // MVA from which the cover is welded on

/* The pitch of the wall's stiffeners, and the middle of each bay between them */
export function wallBays(L) {
  const n = Math.max(2, Math.floor(L / 1.1)), sp = (L - 0.3) / n;
  return { ribs: Array.from({ length: n + 1 }, (_, i) => -L / 2 + 0.15 + i * sp), bays: Array.from({ length: n }, (_, i) => -L / 2 + 0.15 + (i + 0.5) * sp) };
}
// Jacking pads for a mass with oil in t: h over the base, b off the tank to its middle, c the pad's side
export const jackPad = t => t <= 60 ? { h: 0.495, b: 0.115, c: 0.17 } : { h: 0.675, b: 0.15, c: 0.21 };
// How many breathers hang in series on the main conservator
export const breathers = hv => hv >= 220 ? 3 : hv >= 66 ? 2 : 1;

/* D: txDims and besides oct (the length of the tap changer's compartment), lvHalf (how far along the
   tank what stands on the LV wall reaches from the middle, 0 for open bushings), lvLow (the underside
   of the LV arresters' bracket, if there is one), lvBar (where an LV neutral's bar comes down the
   wall), hvK (the HV, kV). A shunt reactor also gives reactor (its masses), stiff (draws its own wall
   stiffeners, from 0.1 m over the tank's bottom up hs) and wallOut (how far off the wall its pipes run,
   to pass outside those) */
export function txTank(g, D, G) {
  const d = new Detail(g), { L, W, H } = D, { zb, zt, zc } = G, mass = massOf(D.oil, D.reactor, D.massK).total;
  // The shell, its corners bent from the plate
  flat(g.box(0, 0, zb, W, L, H, 'tank'));
  d.ext([0, 0, zb], up, H + 0.015, rrect(W, L, 0.07, 3), 'tank', { u: X });
  // Stiffeners up to the belt under the rim
  const { ribs } = wallBays(L), dp = Math.min(0.115, Math.max(0.07, 0.026 * H)), hs = H - 0.4;
  if (D.stiff) D.stiff(g, d, hs);
  for (const s of [-1, 1]) {
    for (const y of D.stiff ? [] : ribs) {
      flat(g.box(s * (W / 2 + 0.05), y, zb + 0.1, 0.1, 0.12, H - 0.2, 'tank'));
      if (hs > 0.25) d.ext([s * W / 2, y + s * 0.06, zb + 0.1], [0, -s, 0], 0.12, [[0, 0], [dp, 0.05], [dp, hs], [0, hs]], 'tank', { u: [s, 0, 0] });
    }
    flat(g.box(s * (W / 2 + 0.06), 0, zt - 0.3, 0.12, L + 0.12, 0.16, 'tank'));
    flat(g.box(0, s * (L / 2 + 0.06), zt - 0.3, W, 0.12, 0.16, 'tank'));
    const belt = [[0, 0], [0.12, 0], [0.12, 0.1], [0, 0.16]];
    d.ext([s * W / 2, s * (L / 2 + 0.12), zt - 0.3], [0, -s, 0], L + 0.24, belt, 'tank', { u: [s, 0, 0] });
    d.ext([-s * (W / 2 + 0.001), s * L / 2, zt - 0.3], [s, 0, 0], W + 0.002, belt, 'tank', { u: [0, s, 0] });
  }
  // Rim: the tank's flange, the gasket and the cover plate; bolted down, or welded round its edge
  flat(g.box(0, 0, zt, W + 0.16, L + 0.16, 0.1, 'tank'));
  const rim = (w, r = 0.05) => rrect(W + 2 * w, L + 2 * w, r, 3), welded = D.mva >= WELDED;
  d.ext([0, 0, zt + 0.015], up, 0.035, rim(0.08), 'tank', { u: X, holes: [rrect(W - 0.02, L - 0.02, 0.05, 1)] });
  d.ext([0, 0, zt + 0.05], up, 0.008, rim(welded ? 0.084 : 0.066), welded ? 'steel' : 'rubber', { u: X });
  d.ext([0, 0, zt + 0.058], up, 0.042, rim(0.08), 'tank', { u: X });
  if (!welded) {
    const ny = Math.ceil(L / 0.2), nx = Math.ceil(W / 0.2), pts = [];
    for (const s of [-1, 1]) {
      for (let i = 0; i <= ny; i++) pts.push([s * (W / 2 + 0.04), L * (i / ny - 0.5), zc]);
      for (let i = 1; i < nx; i++) pts.push([W * (i / nx - 0.5), s * (L / 2 + 0.04), zc]);
    }
    bolts(g, pts, up, 0.017);
    bolts(g, pts.map(p => [p[0], p[1], zt + 0.015]), [0, 0, -1], 0.017);
  }
  // Copper links across the joint, so the cover is earthed to the tank past the gasket
  const xo = W / 2 + 0.086, link = strip([[-0.055, zc + 0.003], [-0.004, zc + 0.003], [0.008, zc - 0.008], [0.008, zt + 0.004], [-0.004, zt - 0.006], [-0.075, zt - 0.006]].map(([x, z]) => [x, z - zt]), 0.004);
  for (const s of [-1, 1]) for (const y of [-L / 2 + 0.5, L / 2 - 0.5]) {
    d.ext([s * xo, y + s * 0.02, zt], [0, -s, 0], 0.04, link, 'cu', { u: [s, 0, 0] });
    bolts(g, [[s * (xo - 0.04), y, zc + 0.005]], up, 0.012);
  }

  // Jacking pads near the bottom corners, and the lifting lugs (or bollards) near the top
  const J = jackPad(mass), zj = Math.min(ZP + ZR + J.h, zt - 0.9), big = mass > 150, xz = J.b + J.c / 2;
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
    const yj = sy * (L / 2 - 0.35), xw = sx * W / 2, n = [sx, 0, 0];
    flat(g.box(sx * (W / 2 + 0.18), yj, zb + 0.3, 0.36, 0.36, 0.14, 'steel'));
    d.box(sx * (W / 2 + xz / 2), yj, zj, xz, J.c, 0.03, 'tank');
    d.box(sx * (W / 2 + 0.008), yj, zj + 0.03, 0.016, J.c + 0.16, 0.3, 'tank');
    for (const k of [-1, 1]) gusset(d, [xw, yj + k * J.c * 0.36, zj + 0.03], [sx * (xz - 0.01), 0, 0], [0, 0, 0.26], 0.02, 'tank');
    flat(g.box(sx * (W / 2 + 0.07), yj, zt - 0.62, 0.14, 0.3, 0.3, 'steel'));
    if (big) {
      // A bollard: a stub with a lip for the sling, on a plate that spreads its load down the wall
      plate(d, [xw, yj, zt - 0.5], n, [[0.09, -0.42], [0.17, 0.02], [0.13, 0.14], [-0.13, 0.14], [-0.17, 0.02], [-0.09, -0.42]], 0.025, 'tank');
      d.rev([xw + sx * 0.02, yj, zt - 0.5], n, [[0, 0.075], [0.09, 0.075], [0.095, 0.1], [0.12, 0.1], [0.12, 0]], 'tank', 20);
    } else for (const k of [-1, 1]) {
      // Twin plates drilled for the shackle's pin
      const S = lug(0.115, 0.13, 0.034);
      d.ext([xw, yj + k * 0.075 + sx * 0.014, zt - 0.4], [0, -sx, 0], 0.028, [[0, -0.22], [0.05, -0.2], ...S.pg.slice(1, -1), [0, 0.065]], 'tank', { u: n, holes: S.holes });
    }
  }
  // Earthing pads at the base corners with their copper leads
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
    g.box(sx * (W / 2 + 0.03), sy * (L / 2 - 0.12), zb + 0.05, 0.06, 0.1, 0.16, 'steel');
    g.tube([[sx * (W / 2 + 0.07), sy * (L / 2 - 0.12), zb + 0.1], [sx * (W / 2 + 0.2), sy * (L / 2 - 0.12), ZP - 0.1]], 0.008, 'cu').earthTail = true;
  }

  coolers(g, D, G);
  (G.across ? conservatorAcross : conservator)(g, D, G);
}

/* The conservator's bodies along y, the main one and the tap changer's at the +y end, with their end
   covers, gauges and sight glass */
function bodies(g, D, { clen, cx, cr, cy, cz }) {
  const d = new Detail(g), ce0 = cy - clen / 2, ce1 = cy + clen / 2, yo = ce1 - (D.oct || 0);
  // The bodies between their end flanges, the ends bolted on so they come off for cleaning
  const nb = Math.max(12, Math.round(2 * Math.PI * cr / 0.17));
  const ends = D.single ? [[ce0, ce1]] : [[ce0, yo - 0.03], [yo + 0.03, ce1]];
  for (const [a, b] of ends) g.cylAx([cx, a, cz], [cx, b, cz], cr, 'tank');
  if (!D.single) d.cylAx([cx, yo - 0.03, cz], [cx, yo + 0.03, cz], cr * 0.985, 'tank');
  for (const s of [-1, 1]) {
    const y = s < 0 ? ce0 : ce1;
    d.rev([cx, y, cz], [0, s, 0], [[-0.024, cr], [-0.024, cr + 0.045], [0.002, cr + 0.045], [0.002, cr + 0.04], [0.007, cr + 0.04], [0.007, cr + 0.045], [0.028, cr + 0.045], [0.028, 0]], 'tank', 40);
    boltCircle(g, [cx, y + s * 0.028, cz], cr + 0.024, nb, [0, s, 0], 0.014);
    if (s < 0 || !D.single) levelGauge(g, d, [cx, y + s * 0.028, cz], s, Math.min(0.125, cr * (s < 0 ? 0.36 : 0.26)));
  }
  flat(g.cylAx([cx, ce0, cz], [cx, ce0 - 0.06, cz], cr * 0.35, 'glass'));
  // Its sight glass, beside the gauge
  const hg = Math.min(0.5, cr * 1.1), xg = cx - cr * 0.6;
  d.box(xg, ce0 - 0.043, cz - hg / 2, 0.055, 0.03, hg, 'steelw');
  d.box(xg, ce0 - 0.06, cz - hg / 2 + 0.03, 0.022, 0.006, hg - 0.06, 'glass');
}
// A saddle under it at ys: the plate cut to the body, on a cross member, and the strap over it
function saddle(g, { cx, cr, cz }, ys) {
  const d = new Detail(g);
  flat(g.box(cx, ys, cz - cr * 0.9, cr * 1.5, 0.12, 0.1, 'steel'));
  const sad = [[-cr * 0.75, 0], [cr * 0.75, 0], [cr * 0.75, cr * 0.3]];
  for (let i = 0; i <= 8; i++) { const x = cr * (0.66 - 0.165 * i); sad.push([x, cr + 0.004 - Math.sqrt(cr * cr - x * x)]); }
  sad.push([-cr * 0.75, cr * 0.3]);
  d.ext([cx, ys + 0.01, cz - cr], [0, -1, 0], 0.02, sad, 'tank', { u: X });
  d.box(cx, ys, cz - cr - 0.064, cr * 1.5, 0.12, 0.06, 'steel');
  d.rev([cx, ys - 0.03, cz], [0, 1, 0], [[0, cr], [0, cr + 0.007], [0.06, cr + 0.007], [0.06, cr]], 'galv', 36);
}
// The Buchholz relay's pipe, flanged to the cover (the relay itself is in power-transformer.js)
function relayPipe(g, D, G) {
  const d = new Detail(g), { zc } = G, { xp, yp, pB, pC, top } = buchholzPipe(D, G), rp = D.oil > 10000 ? 0.045 : 0.03, e = top || pC;
  g.tube([[xp, yp, zc], ...roundedRun([[xp, yp, zc + 0.02], pB, pC, ...(top ? [top] : [])], 0.12).slice(1)], rp, 'tank');
  d.cyl(xp, yp, zc, rp + 0.045, 0.02, 'steel');
  d.rev([e[0], e[1], e[2] - 0.11], up, [[0, rp], [0, rp + 0.04], [0.018, rp + 0.04], [0.018, rp + 0.036], [0.022, rp + 0.036], [0.022, rp + 0.04], [0.04, rp + 0.04], [0.04, rp]], 'steel', 20);
}

// The breathers of a unit: n in series on the main conservator, r their radius, r2 the tap changer's
function gel(D) {
  const n = breathers(D.hvK || 0), oil = Math.max(500, D.oil || 0), r = Math.min(0.09, Math.max(0.055, 0.09 * Math.cbrt(oil / n / 30000)));
  return { n, r, r2: Math.max(0.055, r * 0.85) };
}
const Z1 = ZP + ZR + 1.2 + 0.4, pitch = q => 2.4 * q + 0.05;      // their tops, and how far apart they hang
// The width along the wall a unit's main breathers take
export const gelWidth = D => { const { n, r } = gel(D); return n * pitch(r); };
/* Breathers of radius q hung in a row at ys along the wall x stands off (y its middle), their tops at
   z, each one's air out of the one before; held: strapped to the wall */
function breatherRow(g, W, { x, y, ys, q, z, held }) {
  const d = new Detail(g), h = 5.5 * q, w = pitch(q), k = ys.length, s = x < 0 ? -1 : 1, zu = z - h - 0.075;
  for (let i = 1; i < k; i++) d.tube(roundedRun([[x, ys[i - 1], zu], [x, ys[i] - w / 2, zu], [x, ys[i] - w / 2, z + 0.06], [x, ys[i], z + 0.06], [x, ys[i], z]], 0.03), 0.013, 'tank');
  for (const u of ys) breather(g, x, u, z, h, q);
  if (!held || k < 2) return;
  const xb = x - s * 1.2 * q - s * 0.005;
  d.box(xb, y, z - 0.035, 0.01, (k - 1) * w + 2 * q, 0.04, 'steel');
  d.box((xb + s * W / 2) / 2, y, z - 0.03, s * (xb - s * W / 2), 0.05, 0.03, 'steel');
}

/* The conservator on its frame, the main tank's pipe up to it and the breathers down from it */
function conservator(g, D, G) {
  const d = new Detail(g), { L, W } = D, { zt, zc, clen, cx, cr, cy, cz } = G, ce0 = cy - clen / 2, ce1 = cy + clen / 2, oct = D.oct || 0, yo = ce1 - oct;
  bodies(g, D, G);
  // Saddles and legs: from the cover over the tank, from the plinth or the ground outboard of it
  const over = Math.abs(cx) + cr * 0.3 <= W / 2, zl = over ? zc : Math.abs(cx) <= G.px ? ZP : 0;
  for (const s of [-1, 1]) {
    const ys = cy + s * clen * 0.32, zs = cz - cr * 0.85;
    saddle(g, G, ys);
    if (zs - zl > 0.45) for (const k of [-1, 1]) d.cylAx([cx + k * cr * 0.55, ys + k * 0.055, zl + 0.05], [cx - k * cr * 0.55, ys + k * 0.055, cz - cr - 0.07], 0.014, 'steel');
    for (const sx of [-1, 1]) {
      g.cyl(cx + sx * cr * 0.55, ys, zl, 0.05, zs - zl, 'steel');
      d.box(cx + sx * cr * 0.55, ys, zl, 0.17, 0.17, 0.015, 'steel');
      bolts(g, [-0.06, 0.06].flatMap(u => [-0.06, 0.06].map(v => [cx + sx * cr * 0.55 + u, ys + v, zl + 0.015])), up, 0.011);
    }
    if (!over) {
      // Tied back to the tank: a strut from the rail between the two legs to a plate on the wall
      const w = Math.sign(cx) * W / 2;
      g.cylAx([cx, ys, cz - cr - 0.3], [w + Math.sign(cx) * 0.05, ys, zt - 0.4], 0.04, 'steel');
      d.box(cx, ys, cz - cr - 0.34, cr * 1.1, 0.06, 0.08, 'steel');
      d.box(w + Math.sign(cx) * 0.04, ys, zt - 0.5, 0.08, 0.16, 0.2, 'steel');
    }
  }
  relayPipe(g, D, G);

  /* Breathers and the drain, down the -x wall where it is free: the main tank's between the marshalling
     cabinet and what stands on the wall for the LV, the tap changer's at the +y end. A small unit has
     no such gap: both then drop between the LV cable box and its arresters and hang under these. */
  const z1 = Z1, { n, r, r2 } = gel(D);
  const xw = -W / 2 - (D.wallOut || 0.235), wall = (x, y, z) => d.box((x - W / 2) / 2, y, z, -(x + W / 2), 0.05, 0.05, 'steel');
  /* k breathers in series of radius q about y, their tops at z, on a pipe from the conservator over the edge of the
     cover and down the wall x; via: the level place it comes down at, if not over them; leg: the y of the
     conservator's leg it is clamped to, where that stands off the wall */
  const run = ({ y, x = xw, k = 1, q = r, z = z1, via, leg }) => {
    const w = pitch(q), ys = Array.from({ length: k }, (_, i) => y + (i - (k - 1) / 2) * w), v = via == null ? y : via, in0 = Math.min(ce1 - 0.12, Math.max(ce0 + 0.12, v)), near = Math.abs(x) < W / 2 + 0.4;
    const pts = [[cx, in0, cz - cr - 0.06], [x, in0, cz - cr - 0.32]];
    if (Math.abs(in0 - v) > 0.01) pts.push([x, v, cz - cr - 0.36]);
    if (v !== ys[0]) pts.push([x, v, z + 0.17], [x, ys[0], z + 0.13]);
    pts.push([x, ys[0], z]);
    g.tube([[cx, in0, cz - cr], ...roundedRun(pts, 0.08)], 0.02, 'tank');
    breatherRow(g, W, { x, y, ys, q, z, held: near });
    if (near) for (const u of [zt - 0.75, z + 0.24]) if (u > z + 0.2 && u < zt - 0.35) { wall(x, v, u); d.box(x, v, u - 0.005, 0.07, 0.08, 0.06, 'galv'); }
    if (leg != null) for (let u = z + 0.3; u < cz - cr - 0.6; u += 1.3) d.box(x, (v + leg) / 2, u, 0.05, Math.abs(v - leg) + 0.05, 0.03, 'galv');
  };
  // The conservator's drain, down to a valve within reach
  const drain = y => {
    const yd = Math.min(ce1 - 0.2, Math.max(ce0 + 0.22, y)), pts = [[cx, yd, cz - cr - 0.12], [xw, yd, cz - cr - 0.42]];
    if (Math.abs(yd - y) > 0.01) pts.push([xw, y, cz - cr - 0.46]);
    d.tube([[cx, yd, cz - cr + 0.01], ...roundedRun([...pts, [xw, y, 1.55]], 0.1)], 0.025, 'tank');
    d.cyl(xw, y, 1.5, 0.05, 0.05, 'steel');
    d.cylAx([xw, y, 1.6], [xw - 0.1, y, 1.6], 0.012, 'steel');
    wheelX(d, [xw - 0.1, y, 1.6], 0.06);
    for (const z of [zt - 0.75, 1.78]) if (z < zt - 0.35) wall(xw, y, z);
  };
  const lv = D.lvHalf || 0, bar = D.lvBar, lo = Math.max(-L / 2 + 1.32, bar == null ? -L : bar + 0.16), hi = -lv - 0.12, need = n * pitch(r), all = need + 0.18;
  // The way down between the cable box and its arresters, and the room under them
  const slot = lv + 0.085, zs = D.lvLow == null ? z1 : Math.min(z1, D.lvLow - 0.22);
  let from = lv + 0.1, drained = false;
  const under = (k, q, x) => { const w = k * pitch(q); if (!over || from + w > L / 2 - 0.02) return false; run({ y: from + w / 2, x, k, q, z: zs, via: slot }); from += w; return true; };
  if (over && hi - lo >= need) {
    drained = hi - lo >= all;
    const yc = lv ? (lo + hi) / 2 : lo + (drained ? all : need) / 2;
    run({ y: yc - (drained ? 0.09 : 0), k: n });
    if (drained) drain(yc + all / 2 - 0.07);
  } else if (!over && !D.boxY) {
    run({ y: cy - clen * 0.32 + need / 2 + 0.12, x: cx - cr * 0.55, k: n, leg: cy - clen * 0.32 });
  } else if (!under(n, r, xw)) {
    const xf = D.boxY ? -W / 2 - (D.boxX || 1.05) : Math.min(cx, -W / 2) - 0.25, yb = Math.min(ce1 - 0.12, Math.max(ce0 + 0.12, -(L / 2 - 1.45)));
    run({ y: over || Math.abs(yb - (cy - clen * 0.32)) > need / 2 + 0.1 ? yb : cy, x: xf, k: n });
  }
  if (!drained) {
    d.cyl(cx, ce0 + 0.25, cz - cr - 0.14, 0.022, 0.15, 'steel');
    d.cylAx([cx - 0.07, ce0 + 0.25, cz - cr - 0.16], [cx + 0.07, ce0 + 0.25, cz - cr - 0.16], 0.03, 'steel');
  }
  if (!D.single) {
    const y2 = L / 2 - 0.17, yo2 = Math.min(ce1 - 0.12, y2);
    if (over && y2 - 0.13 > Math.max(D.lvY || 0, lv)) run({ y: y2, q: r2 });
    else if (!over && !D.boxY) run({ y: Math.max(cy + clen * 0.32 + 0.2, yo + 0.08), x: cx - cr * 0.55, q: r2, leg: cy + clen * 0.32 });
    else if (!under(1, r2, xw - 0.065)) run({ y: yo2, x: D.boxY && yo2 <= D.boxY + 1.5 ? -W / 2 - (D.boxX || 1.05) : Math.min(cx, -W / 2) - 0.25, q: r2 });
  }
}

/* The conservator across the +y end (oilGeom, D.across), the tap changer's compartment at its +x end over
   the drive. It lies on two beams that reach out over the radiators from posts on the cover, each held
   up by a strut from the tank's end or, where the HV's clearance puts it past the radiators, by a column
   on its own pier, and the beams are tied together past it. D.hang says where its
   pipes come down the walls: { main: { y, via, z }, tap: { y }, drain: { y } }, a y the middle of what hangs
   there, via the place its pipe comes down at where that is not over it */
function conservatorAcross(g, D, G) {
  const d = new Detail(g), { L, W } = D, { zt, zc, clen, cx, cr, cy, cz } = G, H = D.hang || {}, own = { clen, cx: 0, cr, cy: 0, cz };
  const t = new Geo(), ks = Math.max(0.2, Math.min(clen * 0.32, W / 2 - 0.55)), square = v => v.map(c => (Math.abs(c) < 1e-9 ? 0 : c));
  bodies(t, D, own);
  for (const s of [-1, 1]) saddle(t, own, s * ks);
  for (const q of place(t.p, [cx, cy, 0], -Math.PI / 2)) { for (const k of ['a', 'u']) if (q[k]) q[k] = square(q[k]); g.p.push(q); }
  // Posts, beams and struts
  const zu = cz - cr - 0.064, zb = zu - 0.16, yp = L / 2 - 0.2, ye = cy + cr * 0.75 + 0.12, foot = [L / 2 + 0.175, zt - 0.25];
  // (columns once it hangs further out than the struts can carry)
  const far = cy - L / 2 > 1.35, out = far ? Math.max(cy, L / 2 + G.radD + 0.25) : Math.min(cy + cr * 0.3, L / 2 + 1.6 * (zb - foot[1])), pit = -(D.bundD || 0.9) - 0.25;
  for (const s of [-1, 1]) {
    const x = cx + s * ks;
    g.box(x, yp, zc, 0.12, 0.12, zb - zc, 'steel');
    d.box(x, yp, zc, 0.24, 0.24, 0.016, 'steel');
    bolts(g, [-0.09, 0.09].flatMap(u => [-0.09, 0.09].map(v => [x + u, yp + v, zc + 0.016])), up, 0.012);
    g.box(x, (yp - 0.1 + ye) / 2, zb, 0.12, ye - yp + 0.1, 0.16, 'steel');
    for (const k of [-1, 1]) gusset(d, [x + k * 0.05, yp + 0.06, zb], [0, 0.16, 0], [0, 0, -0.16], 0.01, 'steel');
    if (far) {
      const top = ZP - 0.02;
      if (out > G.py + 0.24) g.box(x, out, pit, 0.5, 0.5, top - pit, 'conc');
      g.box(x, out, top, 0.14, 0.14, zb - top, 'steel');
      d.box(x, out, top, 0.32, 0.32, 0.02, 'steel');
      bolts(g, [-0.12, 0.12].flatMap(u => [-0.12, 0.12].map(v => [x + u, out + v, top + 0.02])), up, 0.014);
      for (let z = top + 0.3; z < zb - 1.2; z += (zb - top - 0.4) / 2) d.cylAx([cx - s * ks, out + s * 0.08, z], [cx + s * ks, out + s * 0.08, Math.min(zb - 0.1, z + (zb - top - 0.4) / 2)], 0.02, 'steel');
    } else {
      g.cylAx([x, foot[0], foot[1]], [x, out, zb + 0.02], 0.045, 'steel');
      d.box(x, L / 2 + 0.135, foot[1] - 0.03, 0.2, 0.03, 0.08, 'steel');
    }
    d.box(x, out, zb - 0.012, 0.2, 0.26, 0.012, 'steel');
    // The saddle's cross member bolted down to the beam
    bolts(g, [-1, 1].map(k => [x + 0.04, cy + k * cr * 0.6, zu + 0.06]), up, 0.012);
  }
  g.box(cx, ye - 0.06, zb + 0.03, 2 * ks, 0.08, 0.1, 'steel');
  relayPipe(g, D, G);

  const { n, r, r2 } = gel(D), e = clen / 2 - 0.12, wallAt = (x, y, z) => d.box((x + Math.sign(x) * W / 2) / 2, y, z, Math.abs(x) - W / 2, 0.05, 0.05, 'steel');
  // From the body's end x0 out past the wall and along it to where it comes down
  const run = (x0, s, { y, via, z = Z1 }, k, q) => {
    const x = s * (W / 2 + 0.235), w = pitch(q), ys = Array.from({ length: k }, (_, i) => y + (i - (k - 1) / 2) * w), v = via == null ? ys[0] : via, zo = cz - cr;
    const pts = [[x0, cy, zo - 0.12], [x, cy, zo - 0.2], [x, v, zo - 0.3]];
    if (v !== ys[0]) pts.push([x, v, z + 0.17], [x, ys[0], z + 0.13]);
    pts.push([x, ys[0], z]);
    g.tube([[x0, cy, zo], ...roundedRun(pts, 0.1)], 0.02, 'tank');
    breatherRow(g, W, { x, y, ys, q, z, held: true });
    for (const u of [zt - 0.75, z + 0.24]) if (u > z + 0.2 && u < zt - 0.35) { wallAt(x, v, u); d.box(x, v, u - 0.005, 0.07, 0.08, 0.06, 'galv'); }
  };
  if (H.main) run(cx - e, -1, H.main, n, r);
  if (H.tap && !D.single) run(cx + e, 1, H.tap, 1, r2);
  const xd = cx - e + 0.28;
  if (H.drain) {
    const x = -W / 2 - 0.235, y = H.drain.y, zo = cz - cr;
    d.tube([[xd, cy + 0.02, zo + 0.01], ...roundedRun([[xd, cy + 0.02, zo - 0.2], [x, cy + 0.02, zo - 0.32], [x, y, zo - 0.42], [x, y, 1.55]], 0.1)], 0.025, 'tank');
    d.cyl(x, y, 1.5, 0.05, 0.05, 'steel');
    d.cylAx([x, y, 1.6], [x - 0.1, y, 1.6], 0.012, 'steel');
    wheelX(d, [x - 0.1, y, 1.6], 0.06);
    for (const z of [zt - 0.75, 1.78]) if (z < zt - 0.35) wallAt(x, y, z);
  } else {
    d.cyl(xd, cy, cz - cr - 0.14, 0.022, 0.15, 'steel');
    d.cylAx([xd, cy - 0.07, cz - cr - 0.16], [xd, cy + 0.07, cz - cr - 0.16], 0.03, 'steel');
  }
}

// A magnetic oil level gauge on the conservator's end: its cast body, the bolts and the dial
function levelGauge(g, d, c, s, r) {
  d.rev(c, [0, s, 0], [[0, r + 0.02], [0.014, r + 0.02], [0.02, r * 0.86], [0.045, r * 0.82], [0.05, r * 0.96], [0.06, r * 0.96]], 'cab', 24);
  boltCircle(g, [c[0], c[1] + s * 0.014, c[2]], r + 0.002, 8, [0, s, 0], 0.008);
  dial(g, [c[0], c[1] + s * (0.055 + r * 0.2), c[2]], [0, s, 0], r * 0.95);
}
// A small hand wheel on a stem along x
export function wheelX(d, c, r, m = 'valve') {
  d.ringAx(c, X, r, r * 0.13, m, [6, 20]);
  for (const t of [0.4, 0.4 + Math.PI / 2]) d.cylAx([c[0], c[1] - r * Math.cos(t), c[2] - r * Math.sin(t)], [c[0], c[1] + r * Math.cos(t), c[2] + r * Math.sin(t)], r * 0.09, m);
}
