/* Shunt reactor (reactor): one component of the library, in a file of its own (library.js gathers them).
   What it shares with the other transformers, reactors, capacitor banks and fire walls is in power.js.
   Its tank, cover and conservator are the transformer's (tank.js), its bushings, radiators and small
   fittings too (power.js, cooling.js, fittings() in power-transformer.js): the makers build the two in
   one shop and they look it.

   An oil-immersed shunt reactor (Hitachi Energy, Siemens Energy, GE Vernova, BHEL and others; IEC
   60076-6): a gapped core, three-phase on five limbs, with one winding per phase, star connected, the
   neutral brought out. The gaps pull together at twice the supply frequency the whole time it is in
   service, tens of tonnes between the core's segments (ABB Review), and it runs at full load all of
   that time. What tells it from a transformer, and how its ratings shape it:

     bushings      three HV and a neutral, no LV. Upright, spaced for the phase to phase clearance, the
                   tank as long as that needs; or the outer two leaning out (power.js, reLean)
     tank          box stiffeners about 0.5 m wide and 0.2 m deep, a metre apart, on the ends as well
                   (BHEL drawings 3 469 00 01822 and 01831, a 125 and an 80 Mvar 400 kV unit), where a
                   transformer has ribs: a specification holds the shake to 200 microns and the plate to
                   2 kg/mm2 (OPTCL, 2025). It stands on elastomer pads. Lined with sound panels between
                   the stiffeners where the hum matters (known from transformers; their size is judged). The cover is bolted at any rating
     neutral       graded insulation. Solidly earthed: a copper bar on porcelain posts down the tank,
                   through a neutral CT, to two flats. Through a neutral earthing reactor (line reactors
                   on lines that reclose one pole at a time, to quench the secondary arc): the small
                   reactor in its own bund past the end away from a fire wall, the neutral strung to it
                   over a post insulator with the neutral's surge arrester beside it (by cable where a
                   fire wall or a leaning bushing is in the way), its earth end through a CT to the grid
     regulation    fixed, or variable: a regulating winding outside the main one, its taps led to an
                   on-load tap changer. The lowest rating sets the turns it adds, so the tank's width,
                   length and oil (reGrow), and the volts on a step, so the number of positions, the
                   head, its oil compartment and its drive (reTaps)
     cooling       ONAN: radiators only. 125 Mvar loses about 160 kW, 80 Mvar 115 kW (OPTCL) */

import { def, Geo, insR, r2 } from './common.js';
import { Detail, bolts, boltCircle, dial, gland } from './detail.js';
import { rrect, lug, plate, steel, upn } from './shapes.js';
import { reactorOil, BUNDM, FILL, WATER, bundDepth, reDims, FW, FWTO, fwHParam, oilGeom, oilUnit, marshallingBox, bund, reS, bushing, bundOut, massOf, WT, ZP, ZR, railY, reNeutKv, reNeutGap, reLean, reOil, ratingPlate, breather, buchholzPipe } from './power.js';
import { radiator, bracing } from './cooling.js';
import { txTank } from './tank.js';
import { fittings } from './power-transformer.js';
import { classOf } from '../classes.js';
import { roundedRun } from '../geo.js';

const trOf = kv => 0.2 + kv / 1500;                // bushing turret radius (as power.js draws it)
const thOf = kv => kv >= 66 ? 0.45 : 0.15;         // and its height
const up = [0, 0, 1], X = [1, 0, 0], clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const flat = q => { if (q) q.only2d = true; return q; };          // the drawings' plain box or cylinder

/* ---- What the range asks of the tap changer ---------------------------------------------------
   The regulating winding carries the part of the phase voltage the main one gives up on the tap with
   the most turns, 1 - sqrt(r) of it, over the steps. 33 positions down to 20% at 400 kV (Siemens for
   Amprion) is 4.0 kV a step, inside the 4500 V of Reinhausen's VACUTAP VR; 17 positions are kept while
   a step stays under 3 kV (judged). The head, compartment and drive then go by the kVA a step switches,
   and three single-phase heads above 1300 A, as on a transformer (power-transformer.js, tapPlan). */
export function reTaps(P) {
  const r = clamp((+P.vmin || 50) / 100, 0.05, 0.99), kv = Math.max(1, P.hv), I = P.mvar * 1000 / Math.sqrt(3) / kv;
  const reg = kv * 1000 / Math.sqrt(3) * (1 - Math.sqrt(r)), n = reg / 16 > 3000 ? 33 : 17, step = reg / (n - 1), kva = I * step / 1000;
  const heads = I > 1300 ? 3 : 1, k = clamp(Math.cbrt(kva / 278), 0.76, 1.3);
  const drive = heads === 3 || k > 1.1 ? { w: 0.8, h: 1.35, d: 0.5 } : k < 0.85 ? { w: 0.6, h: 1.05, d: 0.4 } : { w: 0.7, h: 1.2, d: 0.45 };
  return { n, I, step, kva, heads, k, R: r2(0.37 * k), oct: r2(clamp(0.55 * k * (heads > 1 ? 1.6 : 1), 0.42, 1.1)), drive };
}

/* ---- The tank's walls ------------------------------------------------------------------------- */
// A stiffener's width and how far it stands off the wall, on a tank H high
export const boxOf = H => ({ w: Math.min(0.45, 0.12 * H), dp: Math.min(0.2, 0.05 * H) });
/* Where the stiffeners of a wall L long go: clear of both ends by e0 and e1 (jacking pads, lifting lugs,
   the marshalling cabinet) and of what has to stand on the bare wall (keep, [from, to] along it), about
   a metre apart. bays: the middle of each space between them that a fitting can still use. */
export function boxWall(L, w, e0, e1, keep = []) {
  const ends = [-L / 2 + e0, L / 2 - e1], cut = keep.map(k => [Math.min(...k), Math.max(...k)]).sort((a, b) => a[0] - b[0]), ribs = [];
  let y = ends[0];
  for (const [a, b] of [...cut, [ends[1], ends[1]]]) {
    const l = Math.min(a, ends[1]) - y;
    if (l >= w) {
      const n = Math.max(1, Math.floor((l - w) / 0.98) + 1);
      for (let i = 0; i < n; i++) ribs.push(n === 1 ? y + l / 2 : y + w / 2 + (l - w) * i / (n - 1));
    }
    y = Math.max(y, b);
  }
  const edge = [-L / 2 + 0.1, ...ribs.flatMap(v => [v - w / 2, v + w / 2]), L / 2 - 0.1], bays = [];
  for (let i = 0; i < edge.length; i += 2) {
    const b = clamp((edge[i] + edge[i + 1]) / 2, -L / 2 + 0.72, L / 2 - 0.72);
    if (edge[i + 1] - edge[i] >= 0.46 && b > edge[i] + 0.12 && b < edge[i + 1] - 0.12 && cut.every(([a, c]) => b < a - 0.2 || b > c + 0.2)) bays.push(b);
  }
  return { ribs, bays: bays.length ? bays : [0] };
}
/* The stiffeners: channels of folded plate welded on by both edges, sloped at the ends so water runs
   off, from the bottom plate to the belt under the rim, on the long walls and on the ends, there between
   the radiators' headers; and with panels, steel cassettes of mineral wool over the bare wall between
   them, on rubber, to take the hum down. */
function walls(g, D, G, R, panels) {
  const d = new Detail(g), { L, W } = D, { zb, zt } = G, { w, dp } = R.box, z0 = zb + 0.1, hs = D.H - 0.4;
  const box = (x, y, n, wd) => {
    const u = [-n[1], n[0], 0];                                   // along the wall
    d.ext([x + u[0] * wd / 2, y + u[1] * wd / 2, z0], [-u[0], -u[1], 0], wd, [[0, 0], [dp, 0.09], [dp, hs - 0.08], [0.11, hs], [0, hs]], 'tank', { u: n });
  };
  // A cassette on the wall, its edges folded, held by a bolt at each corner
  const lined = (x, y, n, a, b, z1, z2) => {
    const m = (a + b) / 2, l = b - a - 0.03, on = (s, o) => n[0] ? [x + n[0] * o, y + s, 0] : [x + s, y + n[1] * o, 0];
    if (l < 0.18 || z2 - z1 < 0.4) return;
    const k = Math.max(1, Math.round((z2 - z1) / 1.2)), pts = [];
    for (let i = 0; i < k; i++) {
      const za = z1 + (z2 - z1) * i / k + 0.008, h = (z2 - z1) / k - 0.016, c = on(m, 0.034), f = on(m, 0.066);
      d.box(c[0], c[1], za, n[0] ? 0.064 : l, n[0] ? l : 0.064, h, 'tank');
      d.box(f[0], f[1], za + 0.05, n[0] ? 0.004 : l - 0.1, n[0] ? l - 0.1 : 0.004, h - 0.1, 'rad');
      for (const s of [-1, 1]) for (const v of [0.025, h - 0.025]) { const p = on(m + s * (l / 2 - 0.025), 0.066); pts.push([p[0], p[1], za + v]); }
    }
    bolts(g, pts, n, 0.01);
  };
  for (const s of [-1, 1]) {
    const n = [s, 0, 0], { ribs } = s > 0 ? R.p : R.m;
    for (const y of ribs) { flat(g.box(s * (W / 2 + dp / 2), y, z0, dp, w, hs, 'tank')); box(s * W / 2, y, n, w); }
    if (panels) {
      const e = [-L / 2 + 0.06, ...ribs.flatMap(v => [v - w / 2, v + w / 2]), L / 2 - 0.06];
      // At the corners only between the jacking pads and the lifting lugs
      for (let i = 0; i < e.length; i += 2) { const end = !i || i === e.length - 2; lined(s * W / 2, 0, n, e[i], e[i + 1], end ? zb + 1.1 : z0 + 0.02, end ? zt - 0.78 : zt - 0.32); }
    }
  }
  for (const s of [-1, 1]) {
    const n = [0, s, 0], bare = D.radOne && s > 0, xs = [];
    if (bare) {
      const k = Math.max(1, Math.round((W - 0.5) / 1.0));
      for (let i = 0; i < k; i++) xs.push([k === 1 ? 0 : (W - 0.5 - w) * (i / (k - 1) - 0.5), w]);
    } else {
      // Between the headers of the radiators, as coolers() sets them out
      const bw = W * 0.92 / D.radN, k = Math.max(1, Math.floor((bw - 0.02) / 0.56)), at = [];
      for (let b = 0; b < D.radN; b++) for (let i = 0; i < k; i++) at.push(-W * 0.46 + bw * (b + 0.5) + (i - (k - 1) / 2) * 0.56);
      for (let i = 1; i < at.length; i++) { const wd = Math.min(w, at[i] - at[i - 1] - 0.24); if (wd > 0.12) xs.push([(at[i] + at[i - 1]) / 2, wd]); }
    }
    for (const [x, wd] of xs) { if (bare) flat(g.box(x, s * (L / 2 + dp / 2), z0, wd, dp, hs, 'tank')); box(x, s * L / 2, n, wd); }
    if (panels && bare) {
      const e = [-W / 2 + 0.06, ...xs.flatMap(([x, wd]) => [x - wd / 2, x + wd / 2]), W / 2 - 0.06];
      for (let i = 0; i < e.length; i += 2) lined(0, s * L / 2, n, e[i], e[i + 1], z0 + 0.02, zt - 0.32);
    }
  }
}

/* ---- A leaning bushing ------------------------------------------------------------------------
   The same bushing, turned about the cover by lean.a towards s (+1 or -1 along the tank). Its turret
   comes up out of a flanged collar on the cover. y where it stands. Gives its terminal, and the point on
   the turret that gas would collect at. */
function leaning(g, x, y, z, kv, s, lean) {
  const own = new Geo(), t = bushing(own, 0, 0, 0, kv, { mul: 1.12, dir: X, ct: true }), d = new Detail(g);
  const c = Math.cos(lean.a), k = Math.sin(lean.a) * s, turn = v => [v[0], v[1] * c + v[2] * k, v[2] * c - v[1] * k];
  const at = v => { const q = turn([v[0], v[1], v[2] + lean.up]); return [x + q[0], y + q[1], z + q[2]]; };
  for (const q of own.p) {
    if (q.k === 'box') {
      // A box only turns about the vertical: drawn out as a section it can lean
      const { c: m, s: [a, b, h], yaw = 0, m: mat } = q, u = turn([Math.cos(yaw), Math.sin(yaw), 0]);
      if (!q.only2d) d.ext(at([m[0], m[1], m[2] - h / 2]), turn(up), h, rrect(a, b), mat, { u });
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
  const tr = trOf(kv);
  g.cylAx(at([0, 0, -lean.up - 0.12]), at([0, 0, 0.01]), tr, 'tank');
  d.rev([x, y, z], up, [[0, tr + 0.13], [0.025, tr + 0.13], [0.025, tr + 0.07], [0.11, tr + 0.02], [0.11, tr - 0.05]], 'tank', 36);
  boltCircle(g, [x, y, z + 0.025], tr + 0.1, kv >= 220 ? 20 : 14, up, 0.013);
  return { t: at(t), vent: at([0, -s * tr * 0.93, thOf(kv) - 0.05]) };
}

/* The neutral earthing reactor: a small single-phase oil-immersed reactor of a few hundred ohms in
   a shallow bund of its own, a bushing for the neutral (or a cable box, cable) and a low voltage
   bushing at its earth end, a few radiator panels, a small conservator with its breather.
   (xc, yc) its centre, s the side it stands on (+1 past the +y end, -1 past the -y end). Gives
   its neutral terminal (or cable entry) and its outline in y. */
function neutralReactor(g, d, xc, yc, s, kv, cable) {
  const Wn = 1.0, Ln = 1.2, Hn = 1.35 + kv / 500, zb = ZP + 0.12, zt = zb + Hn, zc = zt + 0.06;
  const bxn = Wn / 2 + 0.55, byn = Ln / 2 + 0.75;
  // Its bund: a shallow pit filled with stone, with walls, and the plinth standing in it
  g.box(xc, yc, -0.85, 2 * bxn + 2 * WT, 2 * byn + 2 * WT, 0.25, 'conc');
  g.box(xc, yc, -0.6, 2 * bxn, 2 * byn, 0.55, 'stone');
  for (const k of [-1, 1]) {
    g.box(xc, yc + k * (byn + WT / 2), -0.6, 2 * bxn + 2 * WT, WT, 0.9, 'conc');
    g.box(xc + k * (bxn + WT / 2), yc, -0.6, WT, 2 * byn, 0.9, 'conc');
  }
  g.box(xc, yc, -0.6, Wn + 0.4, Ln + 0.4, ZP + 0.6, 'conc');
  g.box(xc, yc, ZP, Wn + 0.06, Ln + 0.06, 0.12, 'steel');
  // Tank, stiffeners, cover
  flat(g.box(xc, yc, zb, Wn, Ln, Hn, 'tank'));
  d.ext([xc, yc, zb], up, Hn + 0.01, rrect(Wn, Ln, 0.05, 3), 'tank', { u: X });
  for (const k of [-1, 1]) for (const f of [-0.3, 0.3]) {
    flat(g.box(xc + k * (Wn / 2 + 0.03), yc + f * Ln, zb + 0.08, 0.06, 0.08, Hn - 0.16, 'tank'));
    d.ext([xc + k * Wn / 2, yc + f * Ln + k * 0.04, zb + 0.08], [0, -k, 0], 0.08, [[0, 0], [0.06, 0.04], [0.06, Hn - 0.22], [0, Hn - 0.18]], 'tank', { u: [k, 0, 0] });
  }
  // The tank's flange, its gasket and the bolted cover, with a lug at each end to lift it all by
  flat(g.box(xc, yc, zt, Wn + 0.1, Ln + 0.1, 0.06, 'tank'));
  const rim = (o, h, w, m) => d.ext([xc, yc, zt + o], up, h, rrect(Wn + w, Ln + w, 0.05, 3), m, { u: X }), pts = [];
  rim(-0.018, 0.024, 0.12, 'tank'); rim(0.006, 0.006, 0.09, 'rubber'); rim(0.012, 0.048, 0.12, 'tank');
  for (const k of [-1, 1]) {
    for (let i = 0; i <= 6; i++) pts.push([xc + k * (Wn / 2 + 0.032), yc + (i / 6 - 0.5) * Ln, zc]);
    for (let i = 1; i < 6; i++) pts.push([xc + (i / 6 - 0.5) * Wn, yc + k * (Ln / 2 + 0.032), zc]);
    const S = lug(0.09, 0.1, 0.022);
    d.ext([xc + k * Wn / 2, yc + 0.01, zt - 0.14], [0, -1, 0], 0.02, k > 0 ? S.pg : S.pg.map(([a, b]) => [-a, -b]), 'tank', { u: X, holes: S.holes.map(h => k > 0 ? h : h.map(([a, b]) => [-a, -b])) });
  }
  bolts(g, pts, up, 0.012);
  bolts(g, pts.map(p => [p[0], p[1], zt - 0.018]), [0, 0, -1], 0.012);
  // A radiator on the far end
  const rad = { x: xc, yo: yc, s, wall: Ln / 2, y0: Ln / 2 + 0.15, y1: Ln / 2 + 0.5, np: 8, z0: zb + 0.25, z1: zt - 0.2, w: 0.52, k: 0.6 };
  radiator(g, rad);
  bracing(g, rad, [xc]);
  // Small conservator over the -x half on two legs, its breather down the -x wall
  const cxn = xc - Wn / 2 + 0.16, czn = zc + 0.55, crn = 0.14, yb = yc - s * Ln * 0.2;
  g.cylAx([cxn, yc - Ln * 0.4, czn], [cxn, yc + Ln * 0.4, czn], crn, 'tank');
  for (const f of [-0.25, 0.25]) g.cyl(cxn, yc + f * Ln, zc, 0.03, czn - crn - zc + 0.02, 'steel');
  g.tube([[cxn, yb, czn - crn], [xc - Wn / 2 - 0.15, yb, czn - 0.3], [xc - Wn / 2 - 0.15, yb, 1.6]], 0.018, 'tank');
  breather(g, xc - Wn / 2 - 0.15, yb, 1.6, 0.4, 0.06);
  for (const k of [-1, 1]) d.rev([cxn, yc + k * Ln * 0.4, czn], [0, k, 0], [[-0.012, crn], [-0.012, crn + 0.02], [0.012, crn + 0.02], [0.012, 0]], 'tank', 24);
  dial(g, [cxn, yc - Ln * 0.4 - 0.014, czn], [0, -1, 0], crn * 0.55);
  // The pipe up to it from the cover, with its own small Buchholz relay
  const yr = yc + s * Ln * 0.02;
  d.tube(roundedRun([[xc - 0.05, yr, zc], [xc - 0.05, yr, zc + 0.2], [cxn, yr, zc + 0.3], [cxn, yr, czn - crn + 0.01]], 0.05), 0.02, 'tank');
  d.box((xc - 0.05 + cxn) / 2, yr, zc + 0.19, 0.13, 0.12, 0.13, 'cab');
  // Its tank to the grid at two corners
  for (const k of [-1, 1]) {
    d.box(xc + k * (Wn / 2 + 0.02), yc - k * (Ln / 2 - 0.1), zb + 0.06, 0.04, 0.09, 0.12, 'steel');
    g.tube([[xc + k * (Wn / 2 + 0.045), yc - k * (Ln / 2 - 0.1), zb + 0.1], [xc + k * (Wn / 2 + 0.14), yc - k * (Ln / 2 - 0.1), ZP - 0.1]], 0.008, 'cu').earthTail = true;
  }
  ratingPlate(g, [xc + Wn / 2 + 0.002, yc, zb + 0.95], [1, 0, 0], 0.2, 0.28);
  // The neutral comes in on a bushing, or by cable into a box on the +x wall
  let tN;
  if (cable) {
    const yq = yc - s * Ln * 0.2, xq = xc + Wn / 2 + 0.15;
    g.box(xq, yq, zb + 0.35, 0.3, 0.4, 0.6, 'cab');
    gland(g, xq, yq, zb + 0.35, 0.04);
    tN = [xq, yq, zb + 0.3];
  } else tN = bushing(g, xc + 0.15, yc - s * Ln * 0.2, zc, kv, { mul: 0.7, dir: [1, 0] });
  // The earth end's bushing, its lead through a ring CT to the grid
  const tE = bushing(g, xc + 0.2, yc + s * Ln * 0.25, zc, 12, { mul: 1.0, horns: false });
  const xe = xc + Wn / 2 + 0.22, ye2 = yc + s * Ln * 0.25;
  d.tube([tE, [xe, ye2, tE[2]], [xe, ye2, zb + 0.85]], 0.012, 'cu');
  g.box(xe - 0.13, ye2, zb + 0.55, 0.26, 0.1, 0.06, 'steel');                     // CT bracket
  g.cyl(xe, ye2, zb + 0.61, 0.1, 0.22, 'cab').bore = 0.04;                        // neutral CT
  g.box(xe + 0.12, ye2, zb + 0.63, 0.08, 0.12, 0.12, 'cab');                       // its terminal box
  g.tube([[xe, ye2, zb + 0.61], [xe, ye2, ZP + 0.1], [xe + 0.2, ye2, -0.4]], 0.01, 'cu').earthTail = true;
  return { tN, y0: yc - byn - WT, y1: yc + byn + WT };
}

/* The surge arrester that holds down the neutral behind a neutral earthing reactor, a polymer unit
   about as tall as the neutral's insulation, foot at [x, y, z] on what carries it. dir: the side its
   earth lead leaves by; run: the way the lead then goes, through the surge counter at height zm. Gives its top. */
function neutralArrester(g, d, x, y, z, kv, dir, run, zm) {
  const h = classOf(kv).ins * 0.9, r = insR(h);
  d.box(x, y, z, 0.2, 0.2, 0.012, 'galv');
  d.cyl(x, y, z + 0.012, 0.045, 0.05, 'poly');                                            // insulated base, so its current goes by the counter
  g.cyl(x, y, z + 0.062, 0.075, 0.04, 'alu');
  g.ins(x, y, z + 0.102, h, 0.085, 0.052, 'poly');
  g.cyl(x, y, z + 0.102 + h, 0.06, 0.05, 'alu');
  d.cyl(x, y, z + 0.152 + h, 0.014, 0.05, 'alu');
  const [dx, dy] = dir, q = (o, zz) => [x + dx * o, y + dy * o, zz];
  d.tube(roundedRun([q(0.07, z + 0.08), q(0.16, z + 0.08), ...run], 0.04), 0.009, 'cu');
  const m = run.find((p, i) => p[2] < zm || i === run.length - 1);
  d.box(m[0], m[1], zm - 0.08, 0.11, 0.11, 0.16, 'cab');
  dial(g, [m[0] + 0.06, m[1], zm + 0.01], [1, 0, 0], 0.036);
  return [x, y, z + 0.18 + h];
}

def({
  type: 'reactor', name: 'Shunt reactor', short: 'Shunt reactor', group: 'tx', desig: 'R1', kind: 'item',
  // What a drag on its handles may size or turn (grips.js)
  grips: { rot: true },
  params: [
    { k: 'mvar', label: 'Rating', unit: 'Mvar', min: 1, max: 500, step: 1, def: () => 50, tip: 'Sizes the core and winding, so the tank, the oil and the radiators. The losses run the whole time: about 160 kW at 125 Mvar.' },
    { k: 'hv', label: 'Voltage', unit: 'kV', min: 1, max: 800, step: 1, def: c => c.kv || 275 },
    { k: 'bush', label: 'HV bushings', opts: [['up', 'Upright'], ['lean', 'Outer two leaning out']], def: () => 'up', when: P => P.hv >= 110, tip: '', tipOpts: {
      up: 'the tank is as long as the spacing of the three terminals needs.',
      lean: 'the terminals stay as far apart but the turrets close in, so the tank is only as long as its core. Built so at 400 kV, at up to 30 degrees.' } },
    { k: 'neut', label: 'Neutral', opts: [['solid', 'Solidly earthed'], ['ngr', 'Through a neutral earthing reactor']], def: () => 'solid', tip: '', tipOpts: {
      solid: 'the neutral lead runs down the tank through a neutral CT to the earth grid.',
      ngr: 'a small reactor in its own bund past the end of the tank. Line reactors have one where the line recloses one pole at a time: it quenches the arc that the healthy phases keep alive. The neutral bushing is then insulated higher, with an arrester on it.' } },
    { k: 'reg', label: 'Regulation', opts: [['fixed', 'Fixed'], ['vsr', 'Variable (on-load tap changer)']], def: () => 'fixed', tip: '', tipOpts: {
      fixed: 'one rating, switched in and out by its breaker.',
      vsr: 'a variable shunt reactor: an on-load tap changer in the tank steps the rating between the full Mvar and the lowest rating below.' } },
    { k: 'vmin', label: 'Lowest rating', unit: '%', min: 20, max: 95, step: 5, def: () => 50, when: P => P.reg === 'vsr', tip: 'The rating on the tap with the most turns, as a share of the full rating. Makers build down to about 50%, some to 20%. A lower one needs a bigger regulating winding, so a wider and longer tank, more oil and a bigger tap changer.' },
    // Shown only where it differs: a design saved before the lowest rating sized the tank (model.js, cleanP)
    { k: 'vwind', label: 'Tank built for', unit: '%', min: 20, max: 95, step: 5, def: (c, P) => P.vmin, when: P => P.reg === 'vsr' && P.vwind !== P.vmin, tip: 'The lowest rating the regulating winding, and so the tank and its oil, is built for. Set it to the lowest rating above to size the tank for that.' },
    { k: 'sound', label: 'Sound panels', opts: [['none', 'None'], ['panels', 'On the tank walls']], def: () => 'none', tip: '', tipOpts: {
      none: 'the bare tank between its stiffeners.',
      panels: 'lined steel panels between the stiffeners, where the hum would reach a neighbour. A specification may hold a reactor to 80 dB.' } },
    { k: 'oil', label: 'Oil volume', unit: 'L', min: 0, max: 200000, step: 100, def: (c, P) => reactorOil(P.mvar) + reOil(P), tip: 'About 60000 L for a 120 Mvar 420 kV reactor. Sets the fire separation G and the bund.' },
    BUNDM, FILL, WATER,
    { k: 'bundD', label: 'Bund depth', unit: 'm', min: 0, max: 4, step: 0.05, def: (c, P) => bundDepth(reDims(P)), tip: 'Depth of the pit from ground. The default holds 110% of the oil and the water allowance in its open space, and is at least 0.9 m.' },
    FW, FWTO, fwHParam(reDims),
  ],
  build(P) {
    const g = new Geo(), d = new Detail(g), vsr = P.reg === 'vsr', ngr = P.neut === 'ngr', lean = reLean(P);
    const D = reDims(P), T = vsr ? reTaps(P) : null;
    D.fit = D.reactor = true;                  // the fittings, and the masses, of its kind
    D.wallOut = 0.32;                          // pipes down the walls pass outside the stiffeners
    if (vsr) D.single = false;                 // the tap changer's own conservator compartment
    const G = oilGeom(D), { L, W } = D, { zb, zt, zc } = G, s = reS(P, D), hx = W / 2 - 0.55, yb = lean ? lean.y : s;
    // The pipe to the relay turns above the turrets' tops where the conservator stands high enough for it
    D.pipeH = clamp(G.cz - G.cr - zc - 0.42, 0.2, 0.6);

    /* The neutral bushing: past the outer HV bushing, its turret clear of the HV turret, at the end
       the neutral reactor stands at (the end without a fire wall); between that bushing and the middle
       one where the outer ones lean. */
    const fwAt = k => P.fw === 'both' || P.fw === (k < 0 ? 'l' : 'r');
    const sn = ngr && fwAt(-1) && !fwAt(1) ? 1 : -1, ngrCable = ngr && (!!lean || fwAt(sn));
    const kn = reNeutKv(P), xn = W / 2 - 0.5, yn = sn * (lean ? yb / 2 : s + reNeutGap(P)), xd = W / 2 + 0.45;
    // The tap changer's head: between two phases on the side away from the neutral
    const hy = vsr ? -sn * yb / 2 : null;

    /* Stiffeners, clear on the +x wall of the neutral's lead and the tap changer's drive, on the -x wall
       of the marshalling cabinet and the gas sampling box beside it */
    const box = boxOf(D.H), panels = P.sound === 'panels', keep = [];
    if (!ngr) keep.push([yn - 0.2, yn + 0.2]);
    // By cable, its arrester goes further out than it where the wall is long enough, else further in
    const da = sn * (lean || Math.abs(yn) + 0.72 < L / 2 ? 1 : -1), ya = yn + da * 0.55;
    if (ngrCable) keep.push([yn - 0.2, yn + 0.2]);
    if (vsr) for (let i = 0; i < T.heads; i++) keep.push([hy - T.drive.w / 2 - 0.05, hy + T.drive.w / 2 + 0.05]);
    // The ladder wants a space of its own between two stiffeners, clear of the turrets: where a tap
    // changer's drive and the neutral take up the wall, one stiffener makes way for it
    const turrets = [...[-1, 0, 1].map(i => [i * (i && lean ? yb + Math.sin(lean.a) * (lean.up + thOf(P.hv)) : yb), trOf(P.hv)]), [yn, trOf(kn)]];
    const clear = (y, ribs) => turrets.every(([ty, tr]) => Math.hypot(0.72, y - ty) >= tr + 0.46) && keep.every(([a, b]) => y + 0.27 < a || y - 0.27 > b) && ribs.every(v => Math.abs(v - y) > box.w / 2 + 0.24);
    const slots = []; for (let y = L / 2 - 0.8; y >= 0.8 - L / 2; y -= 0.05) slots.push(y);
    if (!slots.some(y => clear(y, boxWall(L, box.w, 0.6, 0.6, keep).ribs))) { const y = slots.find(v => clear(v, [])); if (y != null) keep.push([y - 0.26, y + 0.26]); }
    const w3 = { p: boxWall(L, box.w, 0.6, 0.6, keep), m: boxWall(L, box.w, 1.35, 0.6), hw: box.w / 2, off: 0, box };
    if (w3.p.ribs.length) w3.off = box.dp;

    oilUnit(g, { ...D, shell: txTank, stiff: () => walls(g, D, G, w3, panels), hvK: P.hv, oct: T ? Math.min(T.oct, G.clen * 0.3) : 0 }, G);
    bund(g, D, G);

    // Bushings, each with its current transformers in the turret
    const vents = [], hv = [-1, 0, 1].map(i => {
      if (i && lean) { const b = leaning(g, hx, i * yb, zc, P.hv, i, lean); vents.push(b.vent); return b.t; }
      vents.push([hx - trOf(P.hv) * 0.93, i * yb, zc + thOf(P.hv) - 0.04]);
      return bushing(g, hx, i * yb, zc, P.hv, { mul: 1.12, dir: X, ct: true, foot: true });
    });
    const n = bushing(g, xn, yn, zc, kn, { mul: 0.7, dir: X, ct: true, ctDir: [0, sn], foot: true });

    // The marshalling cabinet, and the fittings a transformer has too
    const M = { w: 0.9, h: 1.45, z: zb + 0.5, y: 0.6 - L / 2 };
    marshallingBox(g, W, L, M.z, M);
    const F = fittings(g, { ...P, L, W, H: D.H, mva: P.mvar, hvS: yb, lv: 0, lvS: 0, vector: '', tv: null }, D, G, {
      cable: true, hn: { x: xn, y: yn, kv: kn }, term: { n }, T, M, lv: { half: 0, low: zt, leg: 0 }, plain: !vsr, headY: hy, noBar: ngr, walls: w3, wall: ngrCable ? [[ya, 0.3]] : null,
      busy: lean ? [-1, 1].flatMap(i => [[hx, i * yb, trOf(P.hv) + 0.16], [hx, i * (yb + Math.sin(lean.a) * (lean.up + thOf(P.hv))), trOf(P.hv) + 0.16]]) : null });
    // A second pair of inspection covers over the outer limbs, to reach the gaps' clamping and the leads
    for (const f of [-1, 1]) {
      const q = F.spot(-W * 0.02, f * L * 0.13, 0.27);
      if (!q) continue;
      flat(g.cyl(q.x, q.y, zc, 0.24, 0.044, 'tank'));
      d.rev([q.x, q.y, zc], up, [[0, 0.24], [0.022, 0.24], [0.022, 0.236], [0.028, 0.236], [0.028, 0.24], [0.044, 0.24], [0.044, 0]], 'tank', 32);
      boltCircle(g, [q.x, q.y, zc + 0.044], 0.208, 14, up, 0.012);
    }

    if (thOf(P.hv) > 0.3) ventPipe(d, D, G, vents, hx - trOf(P.hv) - 0.14);

    /* The neutral to its earthing reactor by cable: a sealing end on a shelf off the tank wall under the
       belt, as tall as the neutral's insulation, its arrester beside it, and the cable down the bare
       wall on cleats and out over the plinth's edge */
    const xo = Math.max(xd, G.px + 0.1);
    if (ngrCable) {
      const zs = zt - 0.5, ha = classOf(kn).ins, near = Math.abs(yn) > L / 2 - 0.65, xc = W / 2 + (near ? 0.36 : 0.14), xl = W / 2 + box.dp + 0.05;      // outside a jacking pad
      for (const y of [yn - 0.12, yn + 0.12, ya - 0.1, ya + 0.1]) steel(d, [W / 2, y, zs - 0.05], [xd + 0.12, y, zs - 0.05], upn(0.1));
      flat(g.box(W / 2 + 0.28, (yn + ya) / 2, zs - 0.1, 0.56, 0.9, 0.11, 'steel'));
      d.box(xd, (yn + ya) / 2, zs, 0.24, 0.9, 0.012, 'galv');
      g.cyl(xd, yn, zs + 0.012, 0.075, 0.12, 'alu');
      g.ins(xd, yn, zs + 0.132, ha, 0.1, 0.06, 'poly');
      g.cyl(xd, yn, zs + 0.132 + ha, 0.055, 0.1, 'alu', 0.04);
      gland(g, xd, yn, zs, 0.04);
      const te = [xd, yn, zs + 0.25 + ha], ta = neutralArrester(g, d, xd, ya, zs + 0.012, kn, [0, da], [[xl, ya + da * 0.16, zs - 0.35], [xl, ya + da * 0.16, zb + 0.14], [xo, ya + da * 0.16, zb - 0.05], [xo, ya + da * 0.16, 0.1]], zb + 0.9);
      g.tube([n, [n[0] + 0.12, yn, n[2] + 0.02], te], 0.014, 'cond');
      d.tube([ta, te], 0.012, 'cond');
      g.tube(roundedRun([[xd, yn, zs - 0.05], [xd, yn, zs - 0.35], [xc, yn, zs - 0.75], [xc, yn, zb + 0.2], [xo, yn, zb - 0.02], [xo, yn, 0.1]], 0.2), 0.03, 'cable');
      for (let z = zb + (near ? 0.95 : 0.45); z < zs - 0.9; z += 0.8) { d.box((W / 2 + xc) / 2 - 0.015, yn, z, xc - W / 2 - 0.03, 0.05, 0.05, 'steel'); d.box(xc, yn, z - 0.005, 0.08, 0.1, 0.06, 'cab'); }
      for (let z = zb + 0.45; z < zs - 0.5; z += 1.1) d.box((W / 2 + xl) / 2, ya + da * 0.16, z, xl - W / 2, 0.03, 0.03, 'steel');
      d.tube([[xo, ya + da * 0.16, 0.12], [xo, ya + da * 0.16, -0.4]], 0.009, 'cu').earthTail = true;
    } else if (!ngr) {
      // From the bar's link into the ground between its two flats
      g.tube([[xd, yn, 0.66], [xd, yn, -0.4]], 0.01, 'cu').earthTail = true;
    }

    /* Anti-vibration pads: elastomer bearings between the skid base and the plinth, clear of the rails
       and their clamps, so the hum is not carried into the foundation. */
    {
      const rail = railY(L), ny = Math.max(2, Math.round(L / 1.1));
      for (const kx of [-1, 1]) for (let i = 0; i <= ny; i++) {
        const y = -L / 2 + 0.2 + i * (L - 0.4) / ny;
        if (Math.abs(Math.abs(y) - rail) < 0.34) continue;
        g.box(kx * (W / 2 - 0.05), y, ZP, 0.22, 0.26, ZR - 0.02, 'rubber');
        d.box(kx * (W / 2 - 0.05), y, ZP + ZR - 0.02, 0.24, 0.28, 0.02, 'steel');
      }
    }

    /* The neutral earthing reactor past the end: the neutral strung to it over a post insulator on
       a steel column between the two bunds, its top about level with the line, the neutral's arrester on
       the same column's head; or a cable from the foot of the neutral lead in a duct under the bund to its
       cable box. */
    let fy = L / 2 + G.radD + 0.5;
    if (ngr) {
      const gap = fwAt(sn) ? 1.3 : 0.9, yc = sn * (G.by + 2 * WT + gap + 1.35);
      const nr = neutralReactor(g, d, xn, yc, sn, kn, ngrCable);
      if (ngrCable) {
        const zd = -(P.bundD || 0.9) - 0.6;
        g.tube(roundedRun([[xo, yn, 0.1], [xo, yn, zd], [xo, nr.tN[1], zd], [nr.tN[0], nr.tN[1], zd], nr.tN], 0.4), 0.03, 'cable');
      } else {
        const yp = sn * (G.by + WT + gap / 2), ins = classOf(kn).ins, r = insR(ins);
        const zTop = (n[2] + nr.tN[2]) / 2, hPed = Math.max(2.4, zTop - ins - 0.1), xa = xn + 0.42;
        g.box(xn, yp, -0.5, 0.6, 0.6, 0.65, 'conc');
        g.box(xn, yp, 0.15, 0.4, 0.4, 0.03, 'steel');
        bolts(g, [-0.15, 0.15].flatMap(a => [-0.15, 0.15].map(b => [xn + a, yp + b, 0.18])), up, 0.014);
        for (const [a, b] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) plate(d, [xn + a * 0.1 - b * 0.006, yp + b * 0.1 + a * 0.006, 0.18], [b, -a, 0], b ? [[0, 0], [b * 0.09, 0], [0, 0.16]].sort((p, q) => b * (p[0] - q[0]) || p[1] - q[1]) : [[0, 0], [a * 0.09, 0], [0, 0.16]], 0.012, 'steel');
        g.cyl(xn, yp, 0.18, 0.11, hPed - 0.18, 'steel', 0.09);
        flat(g.box(xn, yp, hPed, 0.32, 0.32, 0.03, 'steel'));
        // The head: a plate on a channel each side that reaches out to the arrester
        d.box((xn + xa) / 2, yp, hPed, xa - xn + 0.3, 0.3, 0.03, 'galv');
        for (const k of [-1, 1]) steel(d, [xn - 0.14, yp + k * 0.12, hPed - 0.05], [xa + 0.14, yp + k * 0.12, hPed - 0.05], upn(0.1));
        g.ins(xn, yp, hPed + 0.03, ins, r.r, r.rc, 'porc');
        const zp = hPed + 0.03 + ins;
        g.cyl(xn, yp, zp, r.rc * 1.6, 0.06, 'alu');
        g.tube([n, [xn, yp, zp + 0.08], nr.tN], 0.02, 'cond');
        const ta = neutralArrester(g, d, xa, yp, hPed + 0.03, kn, [1, 0], [[xa + 0.16, yp, 0.1]], 1.6);
        d.tube([ta, [xa, yp, zp + 0.06], [xn, yp, zp + 0.07]], 0.012, 'cond');
        d.tube([[xa + 0.16, yp, 0.12], [xa + 0.16, yp, -0.4]], 0.009, 'cu').earthTail = true;
        for (const z of [hPed * 0.35, hPed * 0.65]) d.box((xn + xa + 0.16) / 2 + 0.05, yp, z, xa + 0.16 - xn - 0.08, 0.03, 0.03, 'galv');
      }
      fy = Math.max(fy, Math.abs(sn > 0 ? nr.y1 : nr.y0));
    }

    return {
      prims: g.p, term: { hv, n }, lowZ: Math.min(...hv.map(t => t[2])) - 0.3, foot: { x: W / 2 + 0.6, y: fy },
      bund: bundOut(D, G), mass: massOf(P.oil, true), consTop: G.consTop,
      route: { dir: [-1, 0], x: -(G.bx + WT), w: W + 0.6 },
    };
  },
});

/* The gas collecting pipe: gas that gathers in a turret, the tank's highest point, is led by a small pipe
   from each one along the cover, rising to the pipe ahead of the Buchholz relay, so that it trips on it
   (OPTCL's clause on bushings, item 163 on BHEL's drawings) */
function ventPipe(d, D, G, vents, xh) {
  const { xp, yp, pB } = buchholzPipe(D, G), ys = vents.map(v => v[1]), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const far = Math.max(yp - y0, y1 - yp, 0.1), z1 = pB[2] - 0.05, zAt = y => z1 - 0.1 * Math.abs(y - yp) / far;
  if (z1 - 0.1 < G.zc + 0.35) return;
  for (const v of vents) d.tube(roundedRun([v, [xh, v[1], v[2] + 0.01], [xh, v[1], zAt(v[1])]], 0.03), 0.013, 'tank');
  d.tube([[xh, y0, zAt(y0)], [xh, yp, z1], [xh, y1, zAt(y1)]], 0.016, 'tank');
  d.tube([[xh, yp, z1], [xp, yp, z1 + 0.02]], 0.016, 'tank');
  for (const y of [y0, y1]) { d.box(xh, y * 0.55 + yp * 0.45, G.zc, 0.03, 0.03, zAt(y * 0.55 + yp * 0.45) - G.zc - 0.016, 'steel'); }
}
