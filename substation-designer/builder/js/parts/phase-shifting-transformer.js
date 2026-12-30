/* Phase-shifting transformer (pst): one component of the library, in a file of its own (library.js gathers
   them). In series with a line or between two bays of one voltage, it adds a voltage across the line's own
   and so turns the angle between its two sides, which sets how much power the line takes. IEC/IEEE
   60076-57-1202 names the sides: S the source, L the load.

   What it is wound for. The voltage it adds is 2 sin(a / 2) of the phase voltage at a full angle a where both
   sides keep one length (symmetrical), or tan a where the voltage is added square to the source's (a
   quadrature booster). So much of the throughput is what its series winding carries, and its exciting
   winding as much again: each has the frame of a two-winding transformer of that rating (share, frame).
   Against built ones: 1630 MVA 400 kV, 18 degrees, 780 t each of its two tanks (Terna, Rondissone; here 640);
   2500 MVA 400 kV, 20 degrees, 905 t each (Amprion, Hanekenfaehr; here 910); a 230 kV pair in California with
   a range of 111 degrees, 264 and 283 t each without oil (Siemens Energy; here about 270).

   One tank or two. Two cores share a tank in the smaller ones (300 MVA 138 kV at 25 degrees), and from about
   200 kV, or some 150 MVA wound, they stand in two tanks: the series unit, with the S bushings along one long
   side and the L bushings along the other, and the exciting unit, with the neutral and the tap changers.
   They are joined by ducts with bellows that carry the leads between them under oil, four as a rule
   (Siemens, Phase Shifting Transformers, PJM 2015; CIGRE USNC 2022). A single core
   (delta-hexagonal) has a tank of its own and no neutral: 150 MVA 138 kV at 32.9 degrees.
   On photographs of 345 to 525 kV pairs the tanks stand side by side in one pit, the two rows of bushings
   lean out from each other, and the L conductors run over the exciting unit to post insulators past it.

   Impedance at the full angle, on the throughput: 13.0% at 24 degrees, 17.4 at 32, 17.6 at 35, 17.9 at 37.8,
   about 30% times 2 sin(a / 2); 5% on the single core one (Siemens, as above).
   Tap changers: 16 or 32 steps each way, with an advance-retard switch that turns the regulating winding
   round so that both ways use the same steps. One three-phase changer on a small unit; one to a phase and
   the switch, four heads, above about 3500 kVA a step.

   Frame: +x the S side, towards the bay; the exciting unit and the L posts at -x. */

import { roundedRun, place } from '../geo.js';
import { Detail, bolts, boltCircle } from './detail.js';
import { rrect } from './shapes.js';
import { def, r2, Geo, MAT, insR, pedestal } from './common.js';
import { classOf, clearanceN } from '../classes.js';
import { bundleN, BUNDLE_SP } from './structures.js';
import { COOLING, txDefaults, hvGap, txOil, BUNDM, FILL, WATER, FW, FWTO, fwHParam, oilGeom, oilUnit, marshallingBox, bund, bushing, ZP, ZR, bundOut, massOf, WT, railY } from './power.js';
import { txTank, wallBays, gelWidth } from './tank.js';
import { fittings } from './power-transformer.js';

const up = [0, 0, 1], X = [1, 0, 0], clamp = (v, a, b) => Math.min(b, Math.max(a, v)), rad = a => a * Math.PI / 180;
const flat = q => { q.only2d = true; return q; };
const POST = 1.9;                         // from the exciting unit's wall to the L post insulators, m
const NK = 36;                            // the neutral's bushing: solidly earthed, as an autotransformer's

/* ---- Its size -------------------------------------------------------------------------------- */
export const share = P => (P.kind === 'quad' ? Math.tan(rad(P.ang)) : 2 * Math.sin(rad(P.ang) / 2));
export const frame = P => Math.max(1, P.mva * share(P));
export const twoTanks = P => P.kind !== 'hex' && P.tanks === 'two';
const zOf = P => Math.round((P.kind === 'hex' ? 9 : 30) * 2 * Math.sin(rad(P.ang) / 2) * 10) / 10;
// What more impedance asks: a wider channel between the windings (as power-transformer.js, zGrow)
const grow = P => clamp(2 * (0.06 + 0.07 * Math.sqrt(Math.max(1, P.hv) / 132)) * ((+P.z || zOf(P)) / Math.max(0.5, zOf(P)) - 1), -0.12, 0.5);
// Two cores in one tank stand in line along it and share its ends
const ALONG = P => (P.kind === 'hex' ? 1.1 : twoTanks(P) ? 1 : 1.45);
const OIL = P => (P.kind === 'hex' ? 1.1 : twoTanks(P) ? 2 : 1.7);
// Between the phases: the transformer's spacing, never under the clearance
const apart = kv => { const c = classOf(kv); return Math.max(hvGap(kv), clearanceN(c.Um, c.LI, c.SI).pp / 1000 + 0.1); };
const base = P => txDefaults(frame(P), P.hv);
const lengthOf = P => r2(Math.max(Math.ceil(2 * (apart(P.hv) + 0.9) * 20) / 20, 2.3 * Math.pow(frame(P), 0.25) * ALONG(P) + 3 * grow(P), twoTanks(P) ? 6 : 0));
const oilOf = P => {
  const D = base(P), k = grow(P);
  return Math.round(OIL(P) * (txOil(frame(P), P.hv) + 600 * D.H * k * (D.L + 3 * D.W)) / 100) * 100;
};
/* The tap changers: n marks on the dial (both ways and the middle), the heads on the cover, and each one's
   size as tapPlan has it (power-transformer.js) */
export function shiftTaps(P) {
  const kva = frame(P) * 1000 / 3 / P.steps, k = clamp(Math.cbrt(kva / 278), 0.76, 1.2), heads = P.kind === 'hex' ? 3 : kva > 3500 ? 4 : 1;
  const drive = heads > 1 || k > 1.1 ? { w: 0.8, h: 1.35, d: 0.5 } : k < 0.85 ? { w: 0.6, h: 1.05, d: 0.4 } : { w: 0.7, h: 1.2, d: 0.45 };
  return { n: 2 * P.steps + 1, kva, heads, k, R: r2(0.37 * k), oct: r2(clamp(0.55 * k * (heads > 1 ? 1.6 : 1), 0.42, 1.1)), drive };
}

/* ---- The two rows of bushings ------------------------------------------------------------------
   Upright on a tank of 4 m the terminals of one phase would stand some 3 m apart, less than the clearance
   at 400 kV; they lean out as far as that takes, and 6 degrees at least. in: how far in from the wall each
   stands, so its collar keeps to the cover. */
const trOf = kv => 0.2 + kv / 1500, thOf = kv => (kv >= 66 ? 0.45 : 0.15), topOf = kv => thOf(kv) + 0.06 + classOf(kv).ins * 1.12 + 0.25 + 0.28;
export function rowsOf(P) {
  const c = classOf(P.hv), N = clearanceN(c.Um, c.LI, c.SI).pe / 1000, inn = Math.max(0.5, trOf(P.hv) + 0.21), rise = 0.55 * trOf(P.hv), h = rise + topOf(P.hv);
  return { inn, rise, a: clamp(Math.asin(clamp((N + 0.4 - (P.W - 2 * inn)) / (2 * h), 0, 0.5)), rad(6), rad(30)), N };
}

// Between its phases as they stand: the outer ones keep to the cover
const spaceOf = P => Math.min(P.hvS, P.L / 2 - trOf(P.hv) - 0.2);

/* ---- Outlines ---------------------------------------------------------------------------------- */
// One tank (the only one, or either of two), as oilGeom and tank.js take it
export function pstDims(P) {
  // (over the exciting unit its conductors hang a little lower and wider than the bushings' tops stand)
  const two = twoTanks(P), row = x => ({ x, y: spaceOf(P) + (two ? 0.25 : 0), kv: P.hv, mul: two ? 1.08 : 1.12 });
  return { fit: true, across: true, single: false, hv: P.hv, hvS: spaceOf(P), hvX: P.W / 2 - 0.5, terms: [row(P.W / 2 - 0.5), row(0.5 - P.W / 2)], mva: frame(P), hvK: P.hv,
    L: P.L, W: P.W, H: P.H, radN: P.radN, cooler: P.cooling === 'OFAF' ? P.cooler : null, bundM: P.bundM, oil: P.oil / (two ? 2 : 1), cooling: P.cooling,
    bundD: P.bundD, fill: P.fill, water: P.water, fw: P.fw, fwH: P.fwH };
}
/* Where all of it stands: xs and xe the middles of the series and exciting tanks, xp the L posts, and the
   pit round both, whose middle is the item's */
export function pstGeom(P) {
  const D = pstDims(P), G = oilGeom(D), over = G.clen / 2 + 0.4 - P.W / 2;   // (a long conservator, past the walls)
  if (!twoTanks(P)) { const more = Math.max(0, P.W / 2 + over - G.bx); return { D, G: { ...G, bx: G.bx + more }, xs: 0, xe: null, xp: null, bx: G.bx + more, by: G.by, area: G.area + 4 * more * G.by }; }
  const right = Math.max(over, 0.6 + P.bundM), left = Math.max(right, POST + 0.55), bx = r2((2 * P.W + P.gap + right + left) / 2), by = G.by;
  const xs = bx - right - P.W / 2, xe = xs - P.W - P.gap, xp = xe - P.W / 2 - POST, px = P.W / 2 + 0.4, py = P.L / 2 + 0.4;
  const beams = Math.max(0, P.gap - 0.8) + Math.max(0, bx + xe - px);
  return { D, G: { ...G, px, py }, xs, xe, xp, bx, by, area: Math.max(1, 4 * bx * by - 8 * px * py - beams - 3 * 0.55), px, py };
}
// The pit's depth, for 110% of all the oil and the water allowance (as bundDepth in power.js)
function depthOf(P, most = 4) {
  const h = (1.1 * P.oil / 1000 + Math.max(0, +P.water || 0)) / pstGeom({ ...P, bundD: 0.9, fw: 'none' }).area;
  const d = P.fill === 'stone' ? h / 0.4 : P.fill === 'open' ? h : h + 0.3;
  return Math.min(most, Math.max(0.9, Math.ceil(d * 20) / 20));
}
// The margin round it: wider where the oil would ask for a pit over 2.5 m deep
function marginOf(P) {
  let m = 1.5;
  while (m < 6 && depthOf({ ...P, fill: 'grating', water: 12, bundM: m }, 99) > 2.5) m += 0.25;
  return r2(m);
}
/* For its fire separation and its place in a row (windings.js, outlineOf) */
export const pstOutline = P => { const { D, G, bx, by, area } = pstGeom(P); return { ...G, bx, by, area, foot: Math.max(D.L + 2 * G.radD + 1, 2 * (G.cy + G.cr + 0.1)) }; };

def({
  type: 'pst', name: 'Phase-shifting transformer', short: 'Phase-shifting transformer', group: 'tx', desig: 'PST1', kind: 'item',
  grips: { rot: true },
  params: [
    { k: 'mva', label: 'Rating', unit: 'MVA', min: 10, max: 3000, step: 10, def: c => (c.kv >= 330 ? 1000 : c.kv >= 200 ? 500 : c.kv >= 100 || !c.kv ? 200 : c.kv >= 50 ? 100 : c.kv >= 15 ? 40 : 20) },
    { k: 'hv', label: 'Voltage', unit: 'kV', min: 10, max: 800, step: 1, def: c => c.kv || 220 },
    // (both its sides are at one voltage: the load side's is kept for what reads a winding's)
    { k: 'lv', label: 'Load side', unit: 'kV', min: 10, max: 800, step: 1, def: (c, P) => P.hv, hide: true },
    { k: 'ang', label: 'Phase shift, each way', unit: '°', min: 5, max: 60, step: 1, def: () => 30 },
    { k: 'kind', label: 'Type', opts: [['sym', 'Symmetrical, two cores'], ['quad', 'Quadrature booster, two cores'], ['hex', 'Symmetrical, single core']], def: () => 'sym' },
    { k: 'tanks', label: 'Tanks', opts: [['one', 'Both cores in one'], ['two', 'Series and exciting units apart']], def: (c, P) => (P.hv >= 200 || frame(P) > 150 ? 'two' : 'one'), when: P => P.kind !== 'hex' },
    { k: 'z', label: 'Impedance at full shift', unit: '%', min: 1, max: 60, step: 0.1, def: (c, P) => zOf(P) },
    { k: 'steps', label: 'Tap steps, each way', min: 4, max: 35, step: 1, def: (c, P) => (frame(P) > 400 ? 32 : 16) },
    COOLING,
    { k: 'cooler', label: 'Coolers', opts: [['rad', 'Radiators'], ['unit', 'Unit coolers']], def: () => 'rad', when: P => P.cooling === 'OFAF' },
    { ...MAT, label: 'Bushings and posts' },
    { k: 'L', label: 'Tank length', unit: 'm', min: 3, max: 20, step: 0.05, def: (c, P) => lengthOf(P) },
    { k: 'W', label: 'Tank width', unit: 'm', min: 1.6, max: 8, step: 0.05, def: (c, P) => r2(Math.min(4.2, base(P).W + (twoTanks(P) ? 0 : 0.2)) + Math.max(0, grow(P)) * 0.5 + Math.min(0, grow(P))) },
    { k: 'H', label: 'Tank height', unit: 'm', min: 1.6, max: 8, step: 0.05, def: (c, P) => Math.max(2.2, base(P).H) },
    { k: 'gap', label: 'Between the tanks', unit: 'm', min: 2, max: 8, step: 0.1, def: () => 2.6, when: twoTanks },
    { k: 'hvS', label: 'Bushing spacing', unit: 'm', min: 0.4, max: 11, step: 0.05, def: (c, P) => r2(Math.max(0.4, Math.min(P.L / 2 - 0.9, apart(P.hv)))) },
    { k: 'oil', label: 'Oil volume', unit: 'L', min: 0, max: 1200000, step: 100, def: (c, P) => oilOf(P) },
    { k: 'radN', label: 'Radiator banks per end', min: 0, max: 6, step: 1, def: (c, P) => (frame(P) < 10 ? 1 : frame(P) < 100 ? 2 : 3) },
    { ...BUNDM, def: (c, P) => marginOf(P) }, FILL, WATER,
    { k: 'bundD', label: 'Bund depth', unit: 'm', min: 0, max: 4, step: 0.05, def: (c, P) => r2(depthOf(P)) },
    FW, FWTO, fwHParam(pstDims),
  ],
  build(P) {
    const g = new Geo(), Q = pstGeom(P), { D, G } = Q, two = twoTanks(P), T = shiftTaps(P), R = rowsOf(P), term = {};
    if (!two) {
      const U = unit(P, D, G, { T, S: R, hn: P.kind !== 'hex' });
      g.p.push(...U.prims);
      term.hv = U.S; term.lv = U.L; if (U.n) term.n = U.n;
      bund(g, D, G);
      return finish(P, Q, g, term, U.mb, null);
    }
    ground(g, P, Q);
    const ducts = ductsOf(P, G), A = unit(P, { ...D, single: true, stiff: stiffen(P, G, ducts) }, G, { S: R, ducts }), B = unit(P, { ...D, stiff: stiffen(P, G, ducts) }, G, { T, ducts, hn: true });
    /* The exciting unit is turned round, its tap changers' drives, ladder and neutral on the open side; the
       two marshalling cabinets stand in the way between the tanks, at opposite ends of it */
    const at = (p, x, turn) => (turn ? [x - p[0], -p[1], p[2]] : [x + p[0], p[1], p[2]]), tidy = v => v.map(c => (Math.abs(c) < 1e-9 ? 0 : c));
    g.p.push(...place(A.prims, [Q.xs, 0, 0], 0));
    for (const q of place(B.prims, [Q.xe, 0, 0], Math.PI)) { for (const k of ['a', 'u']) if (q[k]) q[k] = tidy(q[k]); g.p.push(q); }
    throat(g, P, Q, ducts);
    term.hv = A.S.map(p => at(p, Q.xs)); term.n = at(B.n, Q.xe, true);
    term.lv = loadPosts(g, P, Q, A.L.map(p => at(p, Q.xs)));
    bund(g, D, { ...G, bx: Q.bx, by: Q.by });
    return finish(P, Q, g, term, at(A.mb, Q.xs), at(B.mb, Q.xe, true));
  },
});
// What the rest of the tool asks of it (n the neutral, earthed straight: the unit's own bar goes down to it)
function finish(P, Q, g, term, mb, mb2) {
  const two = twoTanks(P), m = massOf(P.oil, false), tops = [...term.hv, ...term.lv].map(t => t[2]);
  return {
    prims: g.p, term, ...(two && { land: { h: 0, d: 0, at: { lv: { h: 0, d: 0, reach: postReach(P) } } } }), mb, mb2, leadX: two ? Q.xe - P.W / 2 - 0.45 : P.W / 2 + 0.45, lowZ: Math.min(...tops) - 0.3, foot: { x: Q.bx - P.bundM, y: Math.max(P.L / 2 + Q.G.radD + 0.5, Q.G.cy + Q.G.cr + 0.1) },
    bund: bundOut({ ...Q.D, oil: P.oil }, Q), mass: two ? { ...m, ship: Math.round(m.ship / 2) } : m, consTop: Q.G.consTop, twoTanks: two,
    route: { dir: [-1, 0], x: -(Q.bx + WT), w: P.W + 0.6 },   // rolled out on its rails towards -x, the posts taken down first
  };
}

/* ---- One tank with what stands on it --------------------------------------------------------------
   o: S (its two rows of bushings lean by it), T (its tap changers), hn (its neutral comes out), ducts (those
   on its -x wall). Gives its prims, the S and L terminals, the neutral's and where the cabinet's cables rise. */
function unit(P, D, G, o) {
  const g = new Geo(), { L, W } = P, zc = G.zc, T = o.T || null, S = o.S, one = !o.ducts;
  const M = { w: 0.9, h: Math.min(1.45, P.H - 0.9), z: G.zb + 0.5, y: 0.6 - L / 2 };
  const wide = gelWidth({ hvK: P.hv, oil: D.oil }), hang = { main: { y: L / 2 + 0.12 - wide / 2, z: ZP + 0.12 + 1.6 }, tap: { y: L / 2 - 0.3 }, drain: { y: L / 2 + 0.02 - wide } };
  const DD = { ...D, shell: txTank, oct: T ? Math.min(T.oct, G.clen * 0.3) : 0, single: !T, hang };
  if (one) oilUnit(g, DD, G); else txTank(g, DD, G);
  const out = {}, row = s => [-1, 0, 1].map(i => leaning(g, s * (W / 2 - S.inn), i * spaceOf(P), zc, P.hv, s, S, P.mat));
  if (S) { out.S = row(1); out.L = row(-1); }
  const hn = o.hn ? { x: W / 2 - 0.45, y: -(S ? Math.min(L / 2 - 0.35, spaceOf(P) + Math.max(0.75, trOf(P.hv) + 0.55)) : L / 2 - 0.55), kv: NK } : null;
  if (hn) out.n = bushing(g, hn.x, hn.y, zc, hn.kv, { mul: 0.7, mat: P.mat, dir: X, ct: true, ctDir: [0, -1], foot: true });
  out.mb = marshallingBox(g, W, L, M.z, M);
  // What the pipe to the relay and the conservator's posts take of the cover, and the turrets where they lean
  const ks = Math.max(0.2, Math.min(G.clen * 0.32, W / 2 - 0.55)), busy = [0, 0.35, 0.7, 1.05].map(v => [-0.12 * W, L / 2 - 1.05 + v, 0.15]);
  busy.push([-ks, L / 2 - 0.2, 0.2], [ks, L / 2 - 0.2, 0.2]);
  if (S) for (const s of [-1, 1]) for (const i of [-1, 0, 1]) busy.push([s * (W / 2 - S.inn), i * spaceOf(P), trOf(P.hv) + 0.2]);
  // The first tap changer's head, its shaft down the wall clear of the stiffeners
  const ribs = wallBays(L).ribs, free = y => ribs.every(b => Math.abs(b - y) > 0.2), pitch = T ? Math.max(2 * T.R + 0.45, Math.min(2.2, (L - 3) / T.heads)) : 0;
  let headY = T ? (S ? spaceOf(P) / 2 : Math.min(L / 2 - 1.5, pitch * (T.heads - 1) / 2 + 0.3)) : null;
  for (let k = 1; T && k < 10 && !free(headY); k++) headY = [headY - k * 0.05, headY + k * 0.05].find(free) ?? headY;
  /* The fittings every unit carries. The exciting one has no bushings but its neutral: it is given a low
     voltage's, spaced to set its heads apart */
  const Pf = { ...P, mva: frame(P), oil: D.oil, vector: '', tv: null, hvS: spaceOf(P), lvS: spaceOf(P), lv: P.hv };
  if (!S) { Pf.hv = 20; Pf.hvS = pitch / 0.7; }
  fittings(g, Pf, DD, G, { cable: true, bare: !S, hn, T, term: { n: out.n }, M, headY, plain: !T, busy, lns: [], rows: S ? [{ y: 0, S: spaceOf(P), kv: P.hv }] : [],
    spans: one ? [] : [[Math.min(...o.ducts.ys) - o.ducts.r - 0.25, Math.max(...o.ducts.ys) + o.ducts.r + 0.25]], wall: T ? [[hang.tap.y, 0.16]] : [] });
  out.prims = g.p;
  return out;
}

/* A bushing that leans out towards s (1 the +x side, -1 the -x) by S.a: the upright one turned about a point
   on its axis just over the cover, its turret rising out of a flanged collar. The arcing horns face the middle
   of the tank, clear of the conductor that comes in from outside */
function leaning(g, x, y, z, kv, s, S, mat) {
  const own = new Geo(), t = bushing(own, 0, 0, 0, kv, { mul: 1.12, mat, dir: [-s, 0], ctDir: [s, 0], ct: true }), d = new Detail(g), tr = trOf(kv), box = kv >= 66;
  // (the bracket its current transformers' terminal box is held off the turret by)
  if (box) own.box(s * tr * 0.95, 0, thOf(kv) / 2 - 0.05, 0.16, 0.16, 0.1, 'cab');
  const c = Math.cos(S.a), k = Math.sin(S.a) * s, turn = v => [v[0] * c + v[2] * k, v[1], v[2] * c - v[0] * k];
  const at = v => { const q = turn([v[0], v[1], v[2] + S.rise]); return [x + q[0], y + q[1], z + q[2]]; };
  for (const q of own.p) {
    if (q.k === 'box') {
      // (a box only turns about the vertical: drawn out as a section it can lean)
      const { c: m, s: [a, b, h], yaw = 0, m: mt } = q;
      if (!q.only2d) d.ext(at([m[0], m[1], m[2] - h / 2]), turn(up), h, rrect(a, b), mt, { u: turn([Math.cos(yaw), Math.sin(yaw), 0]) });
      continue;
    }
    const n = { ...q };
    if (q.p) n.p = at(q.p);
    if (q.c) n.c = at(q.c);
    if (q.pts) n.pts = q.pts.map(at);
    if (q.u) n.u = turn(q.u);
    if (q.a) n.a = turn(q.a);
    if (q.k === 'ring' && !q.a) { g.add({ ...n, only2d: true }); n.a = turn(up); n.only3d = true; }
    g.add(n);
  }
  // The conduit from that box, on down to the cover
  if (box) { const a = at([s * (tr + 0.06), 0, 0.03]); d.tube(roundedRun([a, [a[0] + s * 0.03, y, a[2] - 0.05], [a[0] + s * 0.03, y, z + 0.02]], 0.03), 0.016, 'galv'); }
  g.cylAx(at([0, 0, -S.rise - 0.1]), at([0, 0, 0.01]), tr, 'tank');
  d.rev([x, y, z], up, [[0, tr + 0.13], [0.025, tr + 0.13], [0.025, tr + 0.07], [0.11, tr + 0.02], [0.11, tr - 0.05]], 'tank', 36);
  boltCircle(g, [x, y, z + 0.025], tr + 0.1, kv >= 220 ? 20 : 14, up, 0.013);
  return at(t);
}

/* ---- Between the two tanks -------------------------------------------------------------------------- */
// The ducts: their radius, the height of their axes and their places along the wall, four where it has room
function ductsOf(P, G) {
  const r = Math.min(r2(0.28 + P.hv / 1500), (P.H - 1.4) / 2), half = Math.max(r, P.L / 2 - 1.75);
  let n = 4;
  while (n > 1 && (2 * half - 2 * r) / (n - 1) < 2 * r + 0.3) n--;
  const p = n > 1 ? Math.min((2 * half - 2 * r) / (n - 1), 2 * r + 1.1) : 0;
  return { r, z: r2(G.zt - 0.62 - r), ys: Array.from({ length: n }, (_, i) => (i - (n - 1) / 2) * p) };
}
// A tank's wall stiffeners (tank.js), those on the side of the ducts stopped above and below each
function stiffen(P, G, ducts) {
  return (g, d, hs) => {
    const { W, L, H } = P, { zb } = G, dp = Math.min(0.115, Math.max(0.07, 0.026 * H)), z0 = zb + 0.1, rib = (s, y, a, b) => {
      if (b - a < 0.2) return;
      flat(g.box(s * (W / 2 + 0.05), y, a, 0.1, 0.12, b - a, 'tank'));
      d.ext([s * W / 2, y + s * 0.06, a], [0, -s, 0], 0.12, [[0, 0], [dp, 0.05], [dp, b - a], [0, b - a]], 'tank', { u: [s, 0, 0] });
    };
    for (const y of wallBays(L).ribs) {
      rib(1, y, z0, z0 + hs);
      const R = ducts.r + 0.19, q = ducts.ys.find(v => Math.abs(v - y) < R + 0.08);
      if (q == null) { rib(-1, y, z0, z0 + hs); continue; }
      rib(-1, y, z0, ducts.z - R); rib(-1, y, ducts.z + R, z0 + hs);
    }
  };
}
/* A duct: a flanged nozzle on each tank, welded to a ring on its wall, and between them a pipe with a steel
   bellows that takes up what the two foundations settle and what the tanks grow by, held by tie rods, with a
   copper strap across it. The leads inside pass from one tank's oil to the other's by oil to oil bushings. */
function throat(g, P, Q, { r, z, ys }) {
  const d = new Detail(g), x0 = Q.xs - P.W / 2, x1 = Q.xe + P.W / 2, len = x0 - x1, lb = Math.min(0.5, len * 0.25), ln = (len - lb) / 2 - 0.12, xm = (x0 + x1) / 2;
  for (const y of ys) {
    for (const [x, s] of [[x0, -1], [x1, 1]]) {
      const n = [s, 0, 0], p = v => [x + s * v, y, z];
      g.cylAx(p(0), p(ln), r, 'tank');
      d.rev(p(0), n, [[0, r + 0.14], [0.03, r + 0.14], [0.03, r]], 'tank', 40);
      for (const v of [ln - 0.03, ln + 0.002]) d.rev(p(v), n, [[0, r], [0, r + 0.09], [0.028, r + 0.09], [0.028, r]], 'tank', 40);
      boltCircle(g, p(ln + 0.03), r + 0.055, Math.round(r * 44), n, 0.013);
      g.cylAx(p(ln), p(ln + 0.12), r, 'tank');
      // The ring its tie rods are held by, and the copper strap's foot
      d.rev(p(ln + 0.085), n, [[0, r], [0, r + 0.12], [0.03, r + 0.12], [0.03, r]], 'steel', 40);
    }
    // The bellows between them
    const m = Math.max(5, Math.round(lb / 0.06)), prof = [];
    for (let i = 0; i <= 2 * m; i++) prof.push([lb * i / (2 * m), i % 2 ? r + 0.045 : r - 0.004]);
    d.rev([xm - lb / 2, y, z], X, prof, 'steelw', 40);
    flat(g.cylAx([xm - lb / 2, y, z], [xm + lb / 2, y, z], r + 0.04, 'steelw'));
    const e = lb / 2 + 0.045;
    for (const a of [0.5, 1.5, 2.5, 3.5].map(v => v * Math.PI / 2)) {
      const [c, s] = [Math.cos(a) * (r + 0.09), Math.sin(a) * (r + 0.09)];
      d.cylAx([xm - e, y + c, z + s], [xm + e, y + c, z + s], 0.011, 'galv');
      for (const k of [-1, 1]) d.cylAx([xm + k * (lb / 2 + 0.064), y + c, z + s], [xm + k * (lb / 2 + 0.09), y + c, z + s], 0.02, 'galv').hex = true;
    }
    d.tube(roundedRun([[xm - lb / 2 - 0.06, y, z - r - 0.115], [xm - lb / 2 - 0.02, y, z - r - 0.16], [xm + lb / 2 + 0.02, y, z - r - 0.16], [xm + lb / 2 + 0.06, y, z - r - 0.115]], 0.03), 0.008, 'cu');
  }
}

/* ---- The ground under two tanks ------------------------------------------------------------------------
   A plinth under each, rail beams between them and out to the kerb both are rolled out over */
function ground(g, P, { xs, xe, bx, px, py }) {
  const floor = -(P.bundD || 0.9) - 0.25;
  for (const x of [xs, xe]) {
    g.box(x, 0, floor, 2 * px, 2 * py, ZP - floor, 'conc');
    for (const s of [-1, 1]) g.box(x, s * railY(P.L), ZP, 2 * px, 0.09, ZR, 'steel');
  }
  for (const s of [-1, 1]) for (const [a, b, over] of [[xe + px, xs - px, 0], [-bx, xe - px, WT]]) {
    if (b - a < 0.05) continue;
    g.box((a + b) / 2, s * railY(P.L), floor, b - a, 0.5, ZP - 0.2 - floor, 'conc');
    g.box((a - over + b) / 2, s * railY(P.L), ZP - 0.2, b - a + over, 0.09, ZR, 'steel');
  }
}

/* ---- The load side's conductors ------------------------------------------------------------------------
   From each L bushing over the exciting unit to a post insulator on a steel column past it, level with the
   bushings' terminals so that they keep their clearance to all that stands on the cover below. The columns
   stand on piers in the pit, clear of the rails. */
// How far a lead that dips runs out level first, over the cap of the post and the clamp on it
const postReach = P => { const c = classOf(P.hv); return r2(Math.max(insR(c.ins).rc * 1.7 + 0.04, bundleN(c.Um) > 1 ? BUNDLE_SP / 2 + 0.1 : 0)); };
function loadPosts(g, P, Q, from) {
  const c = classOf(P.hv), d = new Detail(g), ins = c.ins, ir = insR(ins), nb = bundleN(c.Um), z = from[0][2], S = Math.max(spaceOf(P), 2.25), floor = -(P.bundD || 0.9) - 0.25, zb = z - 0.16 - ins;
  return from.map((p, i) => {
    const y = Math.sign(Math.round(p[1] * 1e6)) * S, x = Q.xp, top = [x, y, z];
    g.box(x, y, floor, 0.7, 0.7, -floor, 'conc');
    pedestal(g, x, y, zb, 'tube');
    g.ins(x, y, zb, ins, ir.r, ir.rc, P.mat);
    g.cyl(x, y, zb + ins, ir.rc * 1.7, 0.06, 'alu');
    d.box(x, y, zb + ins + 0.06, 0.2, nb > 1 ? BUNDLE_SP + 0.14 : 0.14, 0.05, 'alu');
    // Its clamps hold the conductor's halves, and between them stands the pad the lead lands on
    for (const off of nb > 1 ? [-BUNDLE_SP / 2, 0, BUNDLE_SP / 2] : [0]) d.box(x, y + off, z - 0.05, 0.12, off ? 0.07 : 0.1, 0.05, 'alu');
    if (P.hv >= 220) { g.ring(x, y, zb + ins - 0.2, ir.r + 0.16, 0.03); for (const k of [-1, 1]) d.cylAx([x, y + k * ir.rc, zb + ins + 0.02], [x, y + k * (ir.r + 0.16), zb + ins - 0.2], 0.012, 'alu'); }
    // The conductor, hung a little slack, its two halves apart from 300 kV
    const len = Math.hypot(x - p[0], y - p[1]), sag = 0.012 * len, lay = off => Array.from({ length: 13 }, (_, j) => {
      const t = j / 12, w = off * Math.min(1, t * 6, 1);
      return [p[0] + (x - p[0]) * t, p[1] + (y - p[1]) * t + w, p[2] + (z - p[2]) * t - sag * 4 * t * (1 - t) - (1 - t) * 0.03];
    });
    for (const off of nb > 1 ? [-BUNDLE_SP / 2, BUNDLE_SP / 2] : [0]) g.tube(lay(off), c.cond ? c.cond / 2 : 0.016, 'cond').phase = i;
    if (nb > 1) for (const f of [0.3, 0.55, 0.8]) { const q = lay(0)[Math.round(f * 12)]; d.box(q[0], q[1], q[2] - 0.02, 0.05, BUNDLE_SP + 0.06, 0.04, 'alu'); }
    return top;
  });
}
