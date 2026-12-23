/* The tank, cover and fittings of a small oil transformer: the auxiliary transformer
   (auxiliary-transformer.js) and the earthing transformer (earthing-transformer.js) are built from them.

   Sizes and masses follow the makers' tables:
   - length and width over the cooling and height to the top of the cover: Schneider Minera, a little
     larger at 33 kV (Fuji);
   - total mass and oil, sealed and with a conservator: Fuji Electric's 33 kV tables, 50 to 2500 kVA
     (500 kVA sealed is 1900 kg with 500 L). Its 22 kV ones are about 150 kg and 50 L less.
   Fittings: wheels, a marshalling box and a contact thermometer are standard from 1000 kVA there and an
   option below; Ellevio's specification of 2022 gives the taps (5 positions, worked on the cover), the
   LV palms (one hole to 200 kVA, two to 500, four on 60 mm centres from 800) and wheels that turn
   either way. */

import { rounded } from '../geo.js';
import { Detail, bolts, boltCircle } from './detail.js';
import { rrect, circle, lug, strip, steel, upn, pad as palm } from './shapes.js';
import { handWheel } from './power.js';
import { radiator, bracing } from './cooling.js';

const up = [0, 0, 1];
const flat = q => { q.only2d = true; return q; };      // the plain shape the drawings show of a real one

const SIZES = [   // kVA, overall length and width over the cooling, height to the top of the cover (m)
  [10, 0.72, 0.56, 0.62], [50, 0.95, 0.70, 0.70], [100, 1.08, 0.74, 0.775], [250, 1.21, 0.78, 0.855],
  [400, 1.25, 0.80, 1.005], [630, 1.35, 0.93, 1.275], [1000, 1.58, 1.08, 1.445], [1600, 2.01, 1.18, 1.595],
  [2500, 2.39, 1.35, 1.967], [5000, 2.9, 1.6, 2.3]];
const FIN = [[10, 0.07], [100, 0.11], [400, 0.15], [1000, 0.2], [2500, 0.27], [5000, 0.3]];   // corrugation depth
const MASS = [    // kVA at 33 kV: total kg and oil L sealed, the same with a conservator
  [50, 550, 165, 700, 200], [100, 800, 230, 800, 250], [160, 990, 280, 1000, 300], [250, 1450, 350, 1250, 350], [400, 1700, 450, 1650, 450],
  [500, 1900, 500, 1900, 500], [630, 2300, 550, 2200, 650], [800, 2650, 700, 2750, 700], [1000, 3350, 750, 3500, 750],
  [1250, 4150, 900, 4500, 950], [1500, 4300, 1200, 4800, 1150], [2000, 5800, 1450, 6200, 1250], [2500, 6600, 1750, 7200, 1850]];
// Interpolate a table on log kVA, held at its ends
function onKva(tab, kva, col = 1) {
  const k = Math.max(tab[0][0], Math.min(tab[tab.length - 1][0], kva));
  for (let i = 1; i < tab.length; i++) if (k <= tab[i][0]) {
    const a = tab[i - 1], b = tab[i], t = Math.log(k / a[0]) / Math.log(b[0] / a[0]);
    return a[col] + t * (b[col] - a[col]);
  }
  return tab[tab.length - 1][col];
}
// IEC 61936-1 minimum phase-to-earth clearance N for the HV winding's rated lightning impulse
const clearN = hv => hv <= 12 ? 0.12 : hv <= 24 ? 0.22 : hv <= 36 ? 0.32 : 0.63;
export const sealedOf = P => P.mount === 'pole' || P.tank === 'sealed' || (P.tank !== 'cons' && P.kva <= 3150 && P.hv <= 36);
// Cast resin coils in air: only on the ground, in an enclosure
export const dryOf = P => P.tank === 'dry' && P.mount !== 'pole';

export function auxDims(P) {
  const kva = P.kva, hv = P.hv, more = Math.max(0, hv - 24), sealed = sealedOf(P);
  const Lo = onKva(SIZES, kva, 1) + more * 0.004, Wo = onKva(SIZES, kva, 2) + more * 0.004;
  const Hc = Math.max(onKva(SIZES, kva, 3) + more * 0.01, 0.75 + hv * 0.008);
  const fd = onKva(FIN, kva);
  // A distribution bushing (DIN 42531 / EN 50180 order of size) up to 36 kV; a power bushing above
  const din = hv <= 36, rs = 0.045 + hv * 0.0012;
  const pitch = din ? clearN(hv) + 2 * rs + 0.03 : clearN(hv) + 0.3;
  // Free-breathing: panel radiators stacked out from the long sides, the conservator across the LV end
  const radD = sealed ? 0 : Math.max(0.25, Math.min(0.6, 0.3 + 0.12 * Math.log10(Math.max(1, kva / 100))));
  const cr = sealed ? 0 : Math.max(0.15, Math.min(0.3, 0.12 + 0.05 * Math.log10(Math.max(1, kva / 100)) + (hv > 36 ? 0.04 : 0)));
  let L = Lo - 0.1;
  const W = Wo - 2 * fd;
  if (P.hvTerm === 'bush' && P.mount !== 'pole') L = Math.max(L, 2 * pitch + 0.55 + (din ? 0 : 0.3) + 2 * cr);
  // LV current at 415 V, in single-core cables of up to about 420 A each, or one four-core cable
  const I = (P.lvKva || kva) * 1000 / (Math.sqrt(3) * 415), four = I <= 250, n = four ? 1 : Math.min(6, Math.ceil(I / 420));
  return { L, W, Lo, Wo, Hc, fd, sealed, din, rs, pitch, radD, cr, I, four, n };
}
/* Total mass (kg) and oil (L), as the rating plate gives them. Past the table's ends mass goes as the
   rating to the 0.75, the usual growth law; the voltage terms fit Fuji's 22 and 33 kV tables. */
export function auxMass(P) {
  const c = sealedOf(P) ? 1 : 3, k = Math.pow(P.kva / Math.max(50, Math.min(2500, P.kva)), 0.75), dv = Math.max(-25, P.hv - 33);
  const kg = onKva(MASS, P.kva, c) * k * (1 + 0.006 * dv), oil = dryOf(P) ? 0 : onKva(MASS, P.kva, c + 1) * k * (1 + 0.01 * dv);
  return { kg: Math.round(kg / 10) * 10, oil: Math.round(oil / 10) * 10 };
}

/* A distribution transformer bushing on the cover (EN 50180): porcelain with thin drooping sheds
   held down by a clamping ring with four ears on a gasket, the brass stem through it with its cap,
   nuts and a clamp terminal, arcing horns on the HV ones. Returns the terminal. */
export function dinBushing(g, x, y, z, hv, horns) {
  const stem = 0.012;
  const d = new Detail(g), L = 0.13 + hv * 0.0085, rs = 0.045 + hv * 0.0012, rc = 0.024 + hv * 0.0005;
  const zt = z + 0.018 + L, rf = rc * 1.5, e = rs * 1.28, w = 0.013, ears = [], at = [];
  for (let i = 0; i < 4; i++) {
    const t = i * Math.PI / 2 + Math.PI / 4, c = Math.cos(t), s = Math.sin(t), h = Math.asin(w / (rs * 1.05));
    ears.push([rs * 1.05 * Math.cos(t - h), rs * 1.05 * Math.sin(t - h)], [e * c + w * s, e * s - w * c], [e * c - w * s, e * s + w * c], [rs * 1.05 * Math.cos(t + h), rs * 1.05 * Math.sin(t + h)]);
    at.push([x + rs * 1.16 * c, y + rs * 1.16 * s, z + 0.03]);
  }
  d.cyl(x, y, z, rs * 1.08, 0.006, 'rubber');
  d.rev([x, y, z + 0.006], up, rounded([[0, rs * 1.0], [0.014, rs * 1.0], [0.02, rf * 1.12, 0.004], [0.04, rf], [0.04, 0]]), 'galv', 20);
  d.ext([x, y, z + 0.006], up, 0.024, ears, 'galv', { u: [1, 0, 0] });
  bolts(g, at, up, 0.008);
  Object.assign(g.ins(x, y, z + 0.018, L, rs, rc), { sh: 'slim', tp: [1.12, 0.96], n: Math.max(3, Math.round(L / 0.045)) });
  g.cyl(x, y, zt, stem, 0.07, 'brass');
  d.rev([x, y, zt - 0.004], up, rounded([[0, rc * 1.12], [0.008, rc * 1.12, 0.003], [0.018, 0.02], [0.018, 0]]), 'brass', 16);
  d.cyl(x, y, zt + 0.014, stem * 1.6, 0.014, 'brass').hex = true;
  d.box(x, y, zt + 0.035, 0.026 + 2 * stem, 0.03, 0.03, 'brass');
  for (const u of [-1, 1]) d.cylAx([x + u * (stem + 0.004), y - 0.02, zt + 0.05], [x + u * (stem + 0.004), y + 0.02, zt + 0.05], 0.0055, 'galv').hex = true;
  if (horns) {
    const h = rs + 0.05, gap = Math.max(0.07, L * 0.45), arm = (L - gap) / 2;
    d.tube([[x + 0.02, y, z + 0.02], [x + h, y, z + 0.05], [x + h, y, z + 0.05 + arm]], 0.006, 'galv');
    d.tube([[x, y, zt + 0.06], [x + h, y, zt + 0.04], [x + h, y, zt + 0.04 - arm]], 0.006, 'galv');
  }
  return [x, y, zt + 0.07];
}
/* The palm on an LV bushing's stem at the point p, reaching along dir with its face to n: one hole to
   200 kVA, two to 500, four on 60 mm centres in 120 x 120 mm from 800 (Ellevio, 20). Its bolts. */
export function lvPalm(g, p, dir, n, kva, m = 'brass') {
  const [nx, ny, L, w] = kva <= 200 ? [1, 1, 0.055, 0.03] : kva <= 630 ? [2, 1, 0.1, 0.04] : [2, 2, 0.12, 0.12];
  const at = palm(new Detail(g), p, dir, n, L, w, 0.01, m, { nx, ny, p: nx * ny === 4 ? 0.06 : 0.04, r: nx * ny === 4 ? 0.009 : 0.007 });
  bolts(g, at, n, 0.01);
  return at;
}

/* A corrugated wall: one sheet folded into deep fins with round noses, their ends pinched and welded
   shut. a: the fins' places along the wall, dep how deep they stand off it, t their thickness. */
function folded(a, dep, t) {
  const r = t * 0.62, pg = [[a[0] - 0.015, 0], [a[0] - 0.015, 0.012]];
  for (const c of a) pg.push([c - t / 2, 0.012], [c - t / 2, dep - r * 0.8], [c - r, dep], [c - r * 0.6, dep + r * 0.8], [c, dep + r], [c + r * 0.6, dep + r * 0.8], [c + r, dep], [c + t / 2, dep - r * 0.8], [c + t / 2, 0.012]);
  pg.push([a[a.length - 1] + 0.015, 0.012], [a[a.length - 1] + 0.015, 0]);
  return pg.reverse();
}

/* The tank, its cooling, the cover with its bolts and the lifting lugs. The long axis (u) runs along
   x, or along y for the pole mount (along: 'y'); v runs across. fins: the faces ('+u', '-u', '+v',
   '-v') that carry the corrugated wall. gapLo keeps the -u end of the long sides clear of cooling
   (for the valve, the terminal box and the breather). */
export function tank(g, D, o) {
  const d = new Detail(g), { L, W, fd, sealed } = D, zb = o.zb, zt = o.zt, ax = o.along === 'y', U = ax ? [0, 1, 0] : [1, 0, 0], V = ax ? [-1, 0, 0] : [0, 1, 0];
  const P = (u, v) => ax ? [o.xc - v, o.yc + u] : [o.xc + u, o.yc + v];
  const B = (u, v, z, su, sv, sz, m, to = g) => { const [x, y] = P(u, v); return to.box(x, y, z, ax ? sv : su, ax ? su : sv, sz, m); };
  const zf = zt - 0.035;                                          // underside of the tank's flange
  flat(B(0, 0, zb, L, W, zf - zb, 'tank'));
  flat(B(0, 0, zb, L + 0.02, W + 0.02, 0.05, 'tank'));
  flat(B(0, 0, zf - 0.06, L + 0.04, W + 0.04, 0.06, 'tank'));
  flat(B(0, 0, zf, L + 0.06, W + 0.06, 0.035, 'tank'));
  // The shell with its corners bent from the plate, the base plate, the flange, gasket and cover
  const layer = (z, h, w, m, r = 0.04) => d.ext([o.xc, o.yc, z], up, h, rrect(L + 2 * w, W + 2 * w, r), m, { u: U });
  layer(zb, zf - zb, 0, 'tank');
  layer(zb, 0.012, 0.01, 'tank');
  layer(zf - 0.002, 0.015, 0.03, 'tank', 0.03);
  layer(zf + 0.013, 0.007, 0.024, 'rubber', 0.03);
  layer(zf + 0.02, 0.015, 0.03, 'tank', 0.03);
  const nu = Math.max(3, Math.ceil(L / 0.15)), nv = Math.max(2, Math.ceil(W / 0.15)), rim = [];
  for (const s of [-1, 1]) {
    for (let i = 0; i <= nu; i++) rim.push([...P(-L / 2 + 0.012 + i * (L - 0.024) / nu, s * (W / 2 + 0.013)), zt]);
    for (let i = 1; i < nv; i++) rim.push([...P(s * (L / 2 + 0.013), -W / 2 + i * W / nv), zt]);
  }
  bolts(g, rim, up, 0.01);
  bolts(g, rim.map(p => [p[0], p[1], zf - 0.002]), [0, 0, -1], 0.01);
  // A copper link over the gasket at each end, so the cover is earthed with the tank
  for (const s of [-1, 1]) {
    const [x, y] = P(s * (L / 2 - 0.03), -s * (W / 2 + 0.034));
    d.ext([x - U[0] * 0.012, y - U[1] * 0.012, zf], U, 0.024, strip([[-0.028, -0.008], [0, -0.008], [0.007, 0], [0.007, 0.035], [0, 0.041], [-0.028, 0.041]], 0.004), 'cu', { u: V.map(q => -q * s) });
  }
  const gap = o.gapLo || 0, uA = -L / 2 + 0.04 + gap, uB = L / 2 - 0.04;
  if (sealed) {
    const pitch = D.Hc > 1.8 ? 0.055 : 0.048, t = 0.012, z0 = zb + 0.06, fh = zf - 0.1 - z0;
    for (const f of o.fins) {
      const side = f[1] === 'v', s = f[0] === '+' ? 1 : -1;
      const a0 = side ? uA : -W / 2 + 0.04, a1 = side ? uB : W / 2 - 0.04, dep = side ? fd : fd * 0.8, mid = (a0 + a1) / 2;
      const n = Math.max(2, Math.floor((a1 - a0) / pitch)), at = Array.from({ length: n + 1 }, (_, i) => a0 + i * (a1 - a0) / n);
      const c = side ? P(mid, s * W / 2) : P(s * L / 2, mid), out = (side ? V : U).map(q => q * s);
      d.ext([...c, z0], up, fh, folded(at.map(a => a - mid), dep, t), 'rad', { u: [out[1], -out[0], 0] });
      // On the drawings every second or third fin stands for them all
      const k = n > 8 ? Math.max(1, Math.round(n / Math.round(n / 2.5))) : 1;
      at.forEach((a, i) => { if (i % k && i < n) return; flat(side ? B(a, s * (W / 2 + dep / 2), z0, t, dep, fh, 'rad') : B(s * (L / 2 + dep / 2), a, z0, dep, t, fh, 'rad')); });
      // Steel bars welded across the noses hold the tall fins apart
      for (const f of fh > 1.2 ? [0.2, 0.5, 0.8] : fh > 0.6 ? [0.28, 0.72] : [0.5]) {
        const q = (a, v) => [...(side ? P(a, s * (W / 2 + dep + v)) : P(s * (L / 2 + dep + v), a)), z0 + f * fh];
        d.cylAx(q(a0 - 0.008, 0.009), q(a1 + 0.008, 0.009), 0.0055, 'rad');
      }
    }
  } else {
    // Detachable radiators off both long sides (cooling.js; only the plinth unit has them)
    const radD = D.radD, nr = Math.max(1, Math.floor((uB - uA) / 0.6)), pw = Math.min(0.52, (uB - uA) / nr - 0.06);
    const zr0 = zb + 0.15, zr1 = zf - 0.15, np = Math.max(5, 2 * Math.round((radD - 0.17) / 0.1) + 1);   // an odd number, its lifting eye on the middle one
    for (const s of [-1, 1]) {
      const at = { yo: o.yc, s, wall: W / 2, y0: W / 2 + 0.12, y1: W / 2 + radD - 0.02, np, z0: zr0, z1: zr1, w: pw, k: 0.45 };
      const xs = Array.from({ length: nr }, (_, r) => o.xc + uA + (r + 0.5) * (uB - uA) / nr);
      for (const x of xs) radiator(g, { ...at, x });
      bracing(g, at, xs);
    }
  }
  // Lifting lugs at the cover's corners, each a plate drilled for a shackle
  const lw = Math.min(0.14, 0.07 + D.Hc * 0.03), S = lug(lw * 0.62, lw * 0.8, lw * 0.18);
  for (const su of [-1, 1]) for (const sv of [-1, 1]) {
    const [x, y] = P(su * (L / 2 - lw * 0.7), sv * (W / 2 - 0.02));
    d.ext([x - V[0] * 0.008, y - V[1] * 0.008, zt - 0.002], V, 0.016, S.pg, 'tank', { u: up, holes: S.holes });
  }
  return { P, B, d, zf };
}

/* The off-circuit tap changer on the cover: a boss, the position plate with a stop for each of its
   five positions, the handle on its shaft and the padlock that holds it on one */
export function tapChanger(d, x, y, z) {
  const stop = i => (i - 2) * 0.42;
  d.rev([x, y, z], up, [[0, 0.07], [0.012, 0.07], [0.018, 0.064], [0.025, 0.064], [0.025, 0]], 'tank', 20);
  d.ext([x, y, z + 0.025], up, 0.004, circle(0.062, 20), 'sign', { u: [1, 0, 0], holes: [0, 1, 2, 3, 4].map(i => circle(0.006, 6, 0.045 * Math.cos(stop(i)), 0.045 * Math.sin(stop(i)))) });
  d.cyl(x, y, z + 0.025, 0.014, 0.075, 'galv');
  d.ext([x, y, z + 0.085], up, 0.01, [[-0.03, -0.014], [0.04, -0.014], [0.125, -0.009], [0.125, 0.009], [0.04, 0.014], [-0.03, 0.014]], 'galv', { u: [1, 0, 0] });
  d.cyl(x + 0.115, y, z + 0.095, 0.012, 0.05, 'rubber');
  d.cyl(x + 0.045, y, z + 0.02, 0.005, 0.07, 'steelw');            // the pin that drops into the stop
  d.box(x + 0.045, y + 0.024, z + 0.055, 0.026, 0.012, 0.03, 'brass');   // the padlock on it
}
// The pressure relief device: a sprung lid on its flange with the pin that stands up when it has lifted
export function reliefValve(g, d, x, y, z) {
  d.rev([x, y, z], up, rounded([[0, 0.055], [0.014, 0.055], [0.014, 0.036], [0.04, 0.036], [0.044, 0.05], [0.07, 0.05, 0.008], [0.082, 0.02], [0.082, 0]]), 'cab', 20);
  boltCircle(g, [x, y, z + 0.014], 0.046, 4, up, 0.006);
  d.cyl(x, y, z + 0.082, 0.007, 0.028, 'warn');
}
/* The integral protection relay on a sealed tank's filling pipe (DGPT2 / DMCR kind): one body with a
   clear chamber whose float falls when gas gathers, a pressure switch and a thermostat with their
   scales, the filling cap on top and a cable gland on its side */
export function protectionRelay(g, d, x, y, z) {
  d.rev([x, y, z], up, [[0, 0.05], [0.012, 0.05], [0.012, 0.028], [0.06, 0.028], [0.06, 0.05], [0.078, 0.05], [0.078, 0]], 'steel', 16);
  boltCircle(g, [x, y, z + 0.012], 0.04, 4, up, 0.006);
  d.ext([x, y, z + 0.078], up, 0.11, rrect(0.13, 0.12, 0.018), 'cab', { u: [1, 0, 0] });
  d.cyl(x, y, z + 0.188, 0.04, 0.055, 'glass');
  d.cyl(x, y, z + 0.196, 0.022, 0.022, 'valve');
  d.rev([x, y, z + 0.243], up, [[0, 0.046], [0.02, 0.046], [0.024, 0.02], [0.05, 0.02], [0.05, 0]], 'steelw', 16);
  for (const u of [-0.032, 0.032]) {
    d.cylAx([x + u, y - 0.058, z + 0.135], [x + u, y - 0.07, z + 0.135], 0.026, 'steelw');
    d.cylAx([x + u, y - 0.069, z + 0.135], [x + u, y - 0.0715, z + 0.135], 0.021, 'sign');
  }
  d.cylAx([x + 0.064, y, z + 0.2 - 0.08], [x + 0.09, y, z + 0.2 - 0.08], 0.014, 'brass').hex = true;
}
/* The gas relay (Buchholz) in the conservator's pipe, along x from p: a cast body between flanges with
   an isolating valve each side, its window, test cock and cable gland */
export function gasRelay(g, d, p, r) {
  const [x, y, z] = p, X = [1, 0, 0];
  d.rev(p, X, [[-0.12, r], [-0.12, r + 0.03], [-0.104, r + 0.03], [-0.104, r + 0.018], [-0.076, r + 0.018], [-0.076, r + 0.03], [-0.058, r + 0.03], [-0.058, 0.055], [0.058, 0.055], [0.058, r + 0.03], [0.076, r + 0.03], [0.076, r + 0.018], [0.104, r + 0.018], [0.104, r + 0.03], [0.12, r + 0.03], [0.12, r]], 'cab', 18);
  d.box(x, y, z + 0.02, 0.095, 0.095, 0.06, 'cab');
  for (const s of [-1, 1]) {
    d.box(x, y + s * 0.056, z - 0.022, 0.05, 0.006, 0.05, 'glass');
    d.cyl(x + s * 0.09, y, z + r + 0.01, 0.006, 0.05, 'steel');
    d.box(x + s * 0.09, y + 0.03, z + r + 0.055, 0.016, 0.08, 0.006, 'valve');
  }
  d.cyl(x + 0.025, y, z + 0.08, 0.008, 0.035, 'brass').hex = true;
  d.cylAx([x - 0.02, y - 0.047, z + 0.05], [x - 0.02, y - 0.07, z + 0.05], 0.013, 'brass').hex = true;
  return [x - 0.02, y - 0.07, z + 0.05];
}
// The drain and sampling valve on a wall at p, facing n (level): its flange, body, wheel and plug
export function drainValve(d, p, n) {
  d.rev(p, n, [[0, 0.044], [0.012, 0.044], [0.012, 0.022], [0.036, 0.022], [0.04, 0.032], [0.072, 0.032], [0.076, 0.022], [0.092, 0.022], [0.092, 0]], 'steel', 14);
  const at = t => p.map((v, i) => v + n[i] * t), [x, y, z] = at(0.056);
  d.cylAx(at(0.09), at(0.112), 0.02, 'brass').hex = true;
  d.cyl(x, y, z + 0.025, 0.007, 0.045, 'steelw');
  handWheel(d, [x, y, z + 0.068], 0.032);
}

/* The underbase of a unit on its plinth: two channels, legs in, with jacking toes and hauling eyes at
   the ends; from 1000 kVA on four plain wheels, each in a fork that bolts on either way round, so the
   unit rolls along or across, chocked where it stands. zb the tank's bottom, zp the plinth's top. */
export function underbase(g, d, { L, W }, zb, zp, ch, roll, wr) {
  for (const sy of [-1, 1]) {
    const y = sy * (W / 2 - 0.08), len = L + 0.16, e = len / 2, zc = zb - ch;
    flat(g.box(0, y, zc, len, 0.08, ch, 'steel'));
    steel(d, [sy * e, y + sy * 0.04, zc + ch / 2], [-sy * e, y + sy * 0.04, zc + ch / 2], upn(ch), up, 'steel');
    for (const sx of [-1, 1]) {
      const xt = sx * (L / 2 + 0.05);
      d.ext([xt, y + sy * 0.034, zc], up, 0.012, sy > 0 ? [[-0.06, 0], [0.06, 0], [0.045, 0.062], [-0.045, 0.062]] : [[-0.06, 0], [-0.045, -0.062], [0.045, -0.062], [0.06, 0]], 'steel', { u: [1, 0, 0] });
      const S = lug(0.05, 0.06, 0.016);
      d.ext([sx * (L / 2 + 0.05), y - 0.006, zc + ch / 2], [0, 1, 0], 0.012, S.pg, 'steel', { u: [sx, 0, 0], holes: S.holes });
      if (!roll) { bolts(g, [[xt, y + sy * 0.066, zc + 0.012]], up, 0.012); continue; }
      const x = sx * (L / 2 - 0.22), za = zp + wr;
      flat(g.box(x, y, zc - 0.06, 0.18, 0.1, 0.06, 'steel'));
      // (its fork: a plate under the channel, bent down each side of the wheel)
      const q = [[-0.044, za - zc - 0.02], [-0.044, -0.006], [0.044, -0.006], [0.044, za - zc - 0.02]];
      d.ext([x - 0.036, y, zc], [1, 0, 0], 0.072, strip(q, 0.01), 'steel', { u: [0, 1, 0] });
      d.box(x, y, zc - 0.012, 0.16, 0.1, 0.012, 'steel');
      bolts(g, [-0.06, 0.06].flatMap(a => [-0.034, 0.034].map(b => [x + a, y + b, zc - 0.012])), [0, 0, -1], 0.008);
      flat(g.cylAx([x, y - 0.03, za], [x, y + 0.03, za], wr, 'steelw'));
      d.rev([x, y, za], [0, 1, 0], [[-0.03, 0.02], [-0.03, 0.03], [-0.014, 0.034], [-0.014, wr - 0.016], [-0.028, wr - 0.012], [-0.028, wr], [0.028, wr], [0.028, wr - 0.012], [0.014, wr - 0.016], [0.014, 0.034], [0.03, 0.03], [0.03, 0.02]], 'steelw', 24);
      d.cylAx([x, y - 0.056, za], [x, y + 0.056, za], 0.013, 'galv').hex = true;
      for (const k of [-1, 1]) d.ext([x + k * wr * 0.62, y - 0.03, zp], [0, 1, 0], 0.06, k > 0 ? [[0, 0], [0.06, 0], [0.045, 0.035]] : [[0, 0], [-0.045, 0.035], [-0.06, 0]], 'steel', { u: [1, 0, 0] });
    }
  }
}

/* A cable box flanged to an end wall at x = xw, facing s along x: its flange pair, body, lid with a drip
   edge, bolted front (no hinge: the terminations are behind it) and the plate its cable glands go in.
   b: { dx deep, w wide, z0, z1 }. Gives the middle of the box along x. */
export function cableBox(g, d, xw, s, b) {
  const { dx, w, z0, z1 } = b, h = z1 - z0, xc = xw + s * (dx / 2 + 0.01), xf = xw + s * (0.01 + dx), nb = Math.max(3, Math.round(h / 0.15)), nw = Math.max(2, Math.round(w / 0.15)), pts = [], fl = [];
  g.box(xw + s * 0.005, 0, z0 - 0.02, 0.01, w + 0.06, h + 0.04, 'tank');
  g.box(xc, 0, z0, dx, w, h, 'tank');
  g.box(xc + s * 0.01, 0, z1, dx + 0.06, w + 0.06, 0.03, 'tank');
  for (const v of [-1, 1]) {
    d.box(xw + s * 0.016, v * (w / 2 + 0.014), z0 - 0.01, 0.012, 0.03, h, 'tank');
    for (let i = 0; i <= nb; i++) { fl.push([xw + s * 0.022, v * (w / 2 + 0.017), z0 + 0.04 + i * (h - 0.1) / nb]); pts.push([xf + s * 0.012, v * (w / 2 - 0.035), z0 + 0.045 + i * (h - 0.09) / nb]); }
    for (let i = 1; i < nw; i++) pts.push([xf + s * 0.012, -w / 2 + 0.035 + i * (w - 0.07) / nw, v < 0 ? z0 + 0.045 : z1 - 0.045]);
  }
  bolts(g, fl, [s, 0, 0], 0.007);
  d.box(xf + s * 0.002, 0, z0 + 0.012, 0.006, w - 0.02, h - 0.03, 'rubber');
  d.box(xf + s * 0.008, 0, z0 + 0.016, 0.008, w - 0.026, h - 0.038, 'tank');
  bolts(g, pts, [s, 0, 0], 0.008);
  for (const k of [-1, 1]) { const y = k * w * 0.2, z = z0 + h * 0.5; d.tube([[xf + s * 0.012, y - 0.05, z], [xf + s * 0.05, y - 0.05, z], [xf + s * 0.05, y + 0.05, z], [xf + s * 0.012, y + 0.05, z]], 0.006, 'galv'); }
  d.box(xc, 0, z0 - 0.012, dx - 0.04, w - 0.04, 0.012, 'alu');                             // the gland plate, aluminium round single cores
  return xc;
}
// Where cables go down through the plinth: a steel frame cast in its top, sealed round them
export function floorDuct(d, x, y, dx, dy, z) {
  d.ext([x, y, z], up, 0.01, rrect(dx + 0.06, dy + 0.06, 0.01, 1), 'galv', { u: [1, 0, 0], holes: [rrect(dx, dy, 0.005, 1)] });
  d.box(x, y, z, dx, dy, 0.004, 'rubber');
}
