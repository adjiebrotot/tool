/* Synchronous condenser (syncon): one component of the library, in a file of its own (library.js gathers them).
   Its step-up transformer is the library's own (power-transformer.js), its fire wall is fire-wall.js, its
   doors and panels are buildings.js.

   The whole plant on its own ground, in the order the power goes: the step-up transformer in its bund at +x,
   where the bay is; the lane it is rolled out to; a fire wall; the generator breaker on a platform over the
   unit's auxiliary transformer; then the machine, its shaft along x with the flywheel at the transformer's
   end, in a hall or outdoors; and at -x the door the rotor comes out by. A three tube isolated phase bus
   runs over all of it. The electrical rooms lean on the hall's -y side and the dry coolers stand along +y.
   That is how Siemens Energy draws its standard plant (Grid Stability brochure, 2023) and how the plants at
   Robertstown, Puessi and Kiisa stand.

   What the ratings shape, and from which figures:
     machine    125 Mvar, four poles: 8 m long, over 5 m tall, over 170 t (ElectraNet, Davenport); 60 Mvar:
                111 t (SKM's machine data). The rest in proportion. Two poles make it longer and slimmer
                (cylindrical rotor), more poles shorter and wider. Hydrogen puts it in a round pressure hull.
     voltage    11 to 20 kV: 12 kV at 120 Mvar (Buronga), 15 kV at 210 (Bakersfield), 18 kV at 330 (Andritz)
     flywheel   E = m v2 / 4 for a solid disc. The rim runs at up to 300 m/s for a forging at 3000 rev/min and
                260 m/s for discs at 1500, near the discs of 3.5 m or so in Andritz's drawing. It turns in a
                vacuum or in air in a round steel casing between two bearings.
     cooling    about 1.3 % of the rating as heat, 70 kW to a dry cooler's fan, up to 2 x 9 fans to a V-type
                unit (Siemens). Open air cooling takes filters and ducts in their place.
     hall       Hurlie (SSEN Transmission): eaves 12.8 m, a 6 degree portal roof, a hall 18.8 m wide beside
                rooms on two floors; Wexford 450 m2 and 13.1 m; Kellistown 12.15 m; Kildare 540 m2 and 10 m.
     outdoors   Tucuma (Andritz, 165 MVA) and the solar farms at Finley and Darlington Point (ABB)
   The step-up transformer is star to delta (YNd1, ElectraNet's specification), its LV bushings inside the
   bus's enclosures. IEC 60034-1 and 60034-3, IEEE C50.12 and C50.13; the fire separation G of IEC 61936-1. */

import { place, roundedRun } from '../geo.js';
import { Detail, bolts, boltCircle, placard, dial, gland, hatch } from './detail.js';
import { steel, heb, ipe, upn, rrect, strip } from './shapes.js';
import { def, r2, Geo, riser, classOf, anchors, cabinet, DEFS } from './common.js';
import { oilClearance } from '../classes.js';
import { txDims, oilGeom, bushing, ratingPlate, handWheel, WT } from './power.js';
import { fireWallGeom } from './fire-wall.js';
import { TIP } from './cooling.js';
import { clamp, swing, circle, panel } from './buildings.js';
import './power-transformer.js';

const UP = [0, 0, 1], X = [1, 0, 0], Y = [0, 1, 0], PH = [-1, 0, 1];
const FL = 0.15;                 // the hall's floor over finished ground
const TW = 0.12;                 // a clad wall: sheet, insulation and liner
const LP = 5.2;                  // the breaker's platform, along the bus
const APRON = 1.2;
const PITCH = Math.tan(6 * Math.PI / 180);
const half = v => Math.ceil(v * 2 - 1e-9) / 2;
const flat = q => { if (q) q.only2d = true; return q; };                     // the drawings' plain shape
const lid = q => { if (q) { q.lid = 1; q.noPlan = 1; } return q; };        // goes with the roofs in 3D
const high = q => { if (q) q.noPlan = 1; return q; };                        // over the plan's cut
const lie = q => { if (q) q.noWalk = true; return q; };                      // (a broad shape a bar round its axis would misread)

/* ---- What the ratings set ---------------------------------------------------------------------- */
// Machines are wound for up to 27 kV: at a yard over that, the transformer is not a choice
const MACHINE_KV = 27;
export const ownTx = P => P.tr !== 'none' || P.hv > MACHINE_KV;
export const machineKv = P => ownTx(P) ? P.ug : P.hv;
const typicalKv = q => q <= 30 ? 11 : q <= 100 ? 13.8 : q <= 200 ? 15 : q <= 350 ? 18 : 20;
export const syAmps = P => P.mvar * 1000 / (Math.sqrt(3) * machineKv(P));
export const syRpm = (P, hz = 50) => 120 * hz / +P.poles;

/* The machine: L over its bearings, Lb the frame, W, Hf the frame and H the top of the coolers over its feet,
   hs the shaft over them, t its mass */
export function syMachine(P) {
  const q = P.mvar / 125, two = +P.poles === 2, h2 = P.cool === 'h2';
  const long = { 2: 1.25, 4: 1, 6: 0.88, 8: 0.8 }[P.poles], wide = { 2: 0.87, 4: 1, 6: 1.1, 8: 1.18 }[P.poles];
  const L = r2(8 * Math.pow(q, 0.33) * long * (h2 ? 0.95 : 1)), W = r2(3.9 * Math.pow(q, 0.22) * wide);
  const hood = !two && !h2, H = r2(h2 ? W + 0.15 : (two ? 3.9 : 5.1 * wide) * Math.pow(q, 0.22)), Hf = hood ? r2(H * 0.66) : H;
  return { L, Lb: r2(L * 0.66), W, H, Hf, hs: r2(h2 ? W / 2 + 0.15 : hood ? H * 0.33 : H * 0.46), hood, two, h2, t: Math.round(170 * Math.pow(q, 0.6) * (two ? 1.25 : 1) * (h2 ? 0.95 : 1)) };
}
/* The flywheel for its stored energy: r its radius and w its width (m), t its mass, rc and lc its casing's
   radius and length, L with its two bearings. Null for none. */
export function syFly(P) {
  if (!(P.mws > 0)) return null;
  const om = 2 * Math.PI * 50 / (P.poles / 2), r = Math.min(2, (+P.poles === 2 ? 300 : 260) / om);
  const w = Math.max(0.12, P.mws * 1e6 / (0.25 * 7850 * Math.PI * r ** 4 * om * om)), lc = r2(w + 0.5);
  return { r, w, t: Math.round(7850 * Math.PI * r * r * w / 1000), rc: r2(r + 0.18), lc, L: r2(lc + 1.3) };
}
// The three phase bus: each tube's diameter and how far apart they are
export function syBus(P) { const de = r2(clamp(0.34 + syAmps(P) * 0.00006, 0.5, 0.95)); return { de, S: r2(Math.max(de + 0.28, 0.8)) }; }
// The dry coolers: fans in all, and the units they make on a side `len` long, in rows
export function syCoolers(P, len) {
  if (P.cool === 'air') return { fans: 4, units: 1, n: 2, row: 1, rows: 1, len: 2.9 };     // (the lube oil's own)
  const want = Math.max(2, Math.ceil((13 * P.mvar + 0.1 * P.mws) * 1.15 / 140)), units = Math.ceil(want / Math.min(9, Math.max(2, Math.floor((len - 1.5) / 1.2)))), n = Math.ceil(want / units), l = r2(n * 1.2 + 0.5);
  const row = Math.max(1, Math.floor((len + 1) / (l + 1)));
  return { fans: 2 * n * units, units, n, row, rows: Math.ceil(units / row), len: l };
}

/* Its step-up transformer, as the library's own power transformer: every figure this part does not set is
   that component's default */
export function syTx(P) {
  const given = { mva: P.tmva, hv: P.hv, lv: P.ug, vector: 'YNd1', lvTerm: 'bush', lvS: syBus(P).S, oltc: 'detc', taps: '+/-5 %, 5 positions' }, c = classOf(P.hv), T = {};
  for (const p of DEFS.tx.params) T[p.k] = given[p.k] != null ? given[p.k] : typeof p.def === 'function' ? p.def(c, T) : p.def;
  return T;
}

// The shaft line's length, and the heights that follow from one another
const exciter = P => 1.7 + (P.start === 'pony' ? 2.3 : 0);
const line = P => { const F = syFly(P); return (F ? F.L + 0.7 : 0) + syMachine(P).L + exciter(P); };
const heights = P => {
  const B = syBus(P), M = syMachine(P), F = syFly(P), T = ownTx(P) ? syTx(P) : null, G = T ? oilGeom(txDims(T)) : null;
  const hb = r2(Math.max(0.35, F ? F.rc + 0.2 - M.hs : 0));                   // the block under the machine's feet
  const wall = G && P.fire !== 'gap' ? Math.ceil((G.consTop + 0.3) * 10) / 10 : 0;
  const top = FL + hb + M.Hf + 0.95;                                            // the terminal box on the frame
  return { B, M, F, T, G, hb, wall, zi: r2(Math.max(G ? G.consTop + 0.35 : 0, wall ? wall + 0.35 : 0, top + 0.6) + B.de / 2) };
};
const hallL = P => half(1.7 + line(P) + Math.max(4.5, syMachine(P).L * 0.7));
const hallW = P => half(syMachine(P).W + 8.4);
const hallH = P => { const h = heights(P); return Math.ceil(Math.max(h.zi + h.B.de / 2 + 2.5, FL + h.hb + h.M.H + 4) * 5) / 5; };

/* Where everything stands, in the item's own frame: x from the transformer's bund at the +x edge back to
   the apron outside the rotor's door, centred on the plant's middle, and the shaft at y = 0 */
export function syPlan(P) {
  const own = ownTx(P), h = heights(P), { B, M, G, T, F } = h, hall = P.house !== 'open';
  const L = hall ? Math.max(P.L, half(line(P) + 3.5)) : r2(line(P) + 3.2), W = hall ? Math.max(P.W, half(M.W + 5)) : r2(M.W + 5.6), H = hall ? Math.max(P.H, r2(h.zi + B.de / 2 + 1.9)) : 0;
  const K = syCoolers(P, L), a = hall ? (P.mvar > 100 ? 5.5 : 4.5) : 5.6, b = P.cool === 'air' ? 4.4 : r2(1.9 + K.rows * 2.4 + (K.rows - 1) * 1.2 + 0.4);
  const O = { own, hall, ...h, L, W, H, K, a, b };
  let x = 0;
  if (own) {
    O.bx = r2(G.bx + WT); O.by = r2(G.by + WT);
    O.xt = x - O.bx; x -= 2 * O.bx;
    // The lane the transformer comes out to, and with no fire wall the separation G to the hall
    let lane = Math.max(4.5, T.W + 1.8);
    if (!h.wall) lane = Math.max(lane, oilClearance(T.oil).other - (O.bx - T.W / 2 - 0.6) - LP - 0.6);
    O.lane = [x - lane, x]; x -= lane;
    if (h.wall) { O.xw = x - 0.35; x -= 0.7; }
    x -= 0.3;
  } else { O.xo = x - 1.1; x -= 2.2; }
  O.xp1 = x; O.xp0 = x - LP;
  O.x1 = O.xp0 - 0.3; O.x0 = O.x1 - L;
  const s = (APRON - O.x0) / 2;
  for (const k of ['xt', 'xw', 'xo', 'xp1', 'xp0', 'x1', 'x0']) if (O[k] != null) O[k] = r2(O[k] + s);
  if (O.lane) O.lane = O.lane.map(v => r2(v + s));
  // Across: the hall between the rooms and the coolers, as near the middle as the machine's aisles let it
  const lim = Math.max(0, W / 2 - M.W / 2 - 2.3);
  O.yc = r2(clamp((a - b) / 2, -lim, lim));
  O.ya = r2(O.yc - W / 2); O.yb = r2(O.yc + W / 2);                            // its long walls
  O.hx = r2(s); O.hy = r2(Math.max(a - O.ya, b + O.yb, (O.by || 0) + 0.3));
  // The shaft line, from the flywheel at +x to the slip rings at -x
  let u = O.x1 - 1.7;
  O.zs = r2(FL + h.hb + M.hs);
  if (F) { O.xf = r2(u - F.L / 2); u -= F.L + 0.7; }
  O.xm = r2(u - M.L / 2); u -= M.L; O.xe = r2(u); O.xEnd = r2(u - exciter(P));
  return O;
}

def({
  type: 'syncon', name: 'Synchronous condenser', short: 'Synchronous condenser', group: 'tx', desig: 'SC1', kind: 'item',
  // What a drag on its handles may size or turn (grips.js)
  grips: { rot: true },
  params: [
    { k: 'mvar', label: 'Rating, overexcited', unit: 'Mvar', min: 10, max: 500, step: 1, def: c => c.kv <= 40 ? 20 : c.kv <= 100 ? 40 : c.kv <= 170 ? 60 : c.kv <= 300 ? 125 : 250, tip: 'Underexcited it takes in about half of this.' },
    { k: 'hv', label: 'Connection voltage', unit: 'kV', min: 3, max: 800, step: 1, def: c => c.kv || 132 },
    { k: 'tr', label: 'Step-up transformer', opts: [['own', 'Its own'], ['none', 'None, at the machine voltage']], def: (c, P) => P.hv > MACHINE_KV ? 'own' : 'none', when: P => P.hv <= MACHINE_KV },
    { k: 'ug', label: 'Machine voltage', unit: 'kV', min: 3, max: MACHINE_KV, step: 0.1, def: (c, P) => typicalKv(P.mvar), when: P => ownTx(P) },
    { k: 'tmva', label: 'Transformer rating', unit: 'MVA', min: 10, max: 700, step: 1, def: (c, P) => Math.ceil(P.mvar * 1.15 / 5) * 5, when: P => ownTx(P), tip: 'At least the rating of the machine.' },
    { k: 'poles', label: 'Poles', opts: [['2', '2, cylindrical rotor'], ['4', '4, salient poles'], ['6', '6, salient poles'], ['8', '8, salient poles']], def: (c, P) => P.mvar > 350 ? '2' : '4', tip: P => syRpm(P) + ' rev/min at 50 Hz, ' + syRpm(P, 60) + ' at 60 Hz.' },
    { k: 'mws', label: 'Flywheel energy', unit: 'MWs', min: 0, max: 4000, step: 10, def: (c, P) => Math.round(P.mvar * 6 / 50) * 50, tip: 'At rated speed, besides the rotor of the machine. 0 leaves the flywheel out.' },
    { k: 'cool', label: 'Cooling', opts: [['water', 'Closed air, water to dry coolers'], ['air', 'Open air through filters'], ['h2', 'Hydrogen, water to dry coolers']], def: () => 'water', tipOpts: { h2: 'usual above 300 Mvar. The gas store makes a hazardous area round it.' } },
    { k: 'start', label: 'Starting', opts: [['sfc', 'Static frequency converter'], ['pony', 'Pony motor']], def: (c, P) => P.mvar > 100 ? 'sfc' : 'pony' },
    { k: 'house', label: 'Housing', opts: [['hall', 'Machine hall'], ['open', 'Outdoor machine, containers']], def: () => 'hall' },
    { k: 'L', label: 'Hall length', unit: 'm', min: 10, max: 70, step: 0.5, def: (c, P) => hallL(P), when: P => P.house !== 'open', tip: 'The default leaves room to draw the rotor out through the end door.' },
    { k: 'W', label: 'Hall width', unit: 'm', min: 7, max: 30, step: 0.5, def: (c, P) => hallW(P), when: P => P.house !== 'open', tip: 'Without the electrical rooms beside it.' },
    { k: 'H', label: 'Eaves height', unit: 'm', min: 5, max: 20, step: 0.1, def: (c, P) => hallH(P), when: P => P.house !== 'open', tip: 'The default lets the crane pass over the busduct.' },
    { k: 'fire', label: 'Transformer to hall', opts: [['wall', 'Fire wall'], ['gap', 'Separation G kept']], def: () => 'wall', when: P => ownTx(P) },
  ],
  build(P) {
    const g = new Geo(), O = syPlan(P), labels = [];
    let hv, bund, unit, oilAt;
    ground(g, O);
    if (O.own) {
      const t = DEFS.tx.build(O.T, { c: classOf(P.hv) });
      for (const q of place(t.prims, [O.xt, 0, 0], 0)) { if (q.pic) q.unit = 'tx'; g.add(q); }   // (its plate is the transformer's: plates.js)
      hv = t.term.hv.map(p => [p[0] + O.xt, p[1], p[2]]);
      bund = { ...t.bund, at: [O.xt, 0] };
      unit = { P: O.T, mass: t.mass };
      oilAt = [O.xt - t.foot.x, -t.foot.y, O.xt + t.foot.x, t.foot.y];
      if (O.wall) {
        const w = new Geo();
        fireWallGeom(w, { L: r2(2 * O.by + 0.4), H: O.wall, T: 0.3, span: 5, build: 'post', yc: 0, maxD: 0.5, side: 1 });
        for (const q of place(w.p, [O.xw, 0, 0], Math.PI / 2)) g.add(q);
      }
    } else hv = outdoorEnds(g, O, P);
    busduct(g, O);
    platform(g, O);
    machine(g, O, P);
    if (O.F) flywheel(g, O, P);
    auxiliaries(g, O, P);
    if (O.hall) hall(g, O, P, labels);
    const mb = O.hall ? rooms(g, O, labels) : containers(g, O);
    if (P.cool === 'air') filters(g, O); else coolers(g, O);
    if (O.M.h2) gasStore(g, O);
    return {
      prims: g.p, term: { hv }, mb, foot: { x: O.hx, y: O.hy }, labels, oil: O.own ? O.T.oil : 0, oilAt, bund, unit,
      lowZ: Math.min(...hv.map(p => p[2])) - 0.3, machine: { t: O.M.t, fly: O.F ? O.F.t : 0, amps: syAmps(P) },
    };
  },
});

/* ---- The ground: the hall's or the machine's slab, the foundation block, the lane --------------- */
function ground(g, O) {
  const d = new Detail(g), { x0, x1, ya, yb, M, F } = O;
  g.box((x0 + x1) / 2, (ya + yb) / 2, 0, x1 - x0, yb - ya, FL, 'conc').onSlab = true;
  // The apron outside the rotor's door, ramped up to the floor
  flat(g.box(x0 - APRON / 2, 0, 0, APRON, 6.4, 0.06, 'conc')).onSlab = true;
  lie(d.ext([x0, 3.2, 0], [0, -1, 0], 6.4, [[0, 0], [0, FL], [-APRON, 0.02], [-APRON, 0]], 'conc', { u: X }));
  // The blocks the machine and its flywheel stand on, cast apart from the floor, with the joint round them
  const block = (a, b, wd, z) => { g.box((a + b) / 2, 0, -1.8, b - a, wd, z + 1.8, 'conc'); d.box((a + b) / 2, 0, FL, b - a + 0.06, wd + 0.06, 0.004, 'rubber'); };
  block(O.xEnd - 0.1, O.xm + M.L / 2 + 0.3, M.W + 0.9, FL + O.hb);
  if (F) block(O.xm + M.L / 2 + 0.42, O.xf + F.L / 2 + 0.2, Math.max(2 * F.rc + 0.3, 1.6), FL + 0.1);
  if (O.lane) {
    // Concrete to take the transformer's transporter, sawn into bays
    const [a, b] = O.lane, n = Math.max(2, Math.round(2 * O.hy / 5));
    g.box((a + b) / 2, 0, 0, b - a - 0.1, 2 * O.hy, 0.04, 'conc').onSlab = true;
    for (let i = 1; i < n; i++) d.box((a + b) / 2, -O.hy + 2 * O.hy * i / n, 0.04, b - a - 0.1, 0.02, 0.002, 'rubber');
  }
}

/* ---- The bus: three tubes from the transformer's LV bushings (or the outdoor ends) to the machine --- */
const tubeR = O => O.B.de / 2;
// The box on the frame where the tubes come down to the machine's line terminals
const boxAt = O => ({ x: O.xm + O.M.Lb / 2 - 0.95, z: FL + O.hb + O.M.Hf, h: 0.95, l: 1.5, w: r2(2 * O.B.S + O.B.de + 0.36) });
function busduct(g, O) {
  const d = new Detail(g), { zi, B } = O, r = tubeR(O), tb = boxAt(O), hx = O.own ? O.xt - O.T.W / 2 + 0.45 : O.xo;
  for (const i of PH) {
    const y = i * B.S, a = [hx, y, zi], b = [tb.x, y, zi], ring = (p, ax, k, w) => d.cylAx(p.map((v, j) => v - ax[j] * w / 2), p.map((v, j) => v + ax[j] * w / 2), r + k, 'alu');
    g.cylAx(b, a, r, 'paint');
    for (const p of O.own ? [a, b] : [b]) d.sph(...p, r, 'paint');
    // Down onto the machine, through a rubber bellows
    g.cylAx([tb.x, y, tb.z + tb.h], b, r, 'paint');
    ring([tb.x, y, tb.z + tb.h + 0.02], UP, 0.05, 0.04);
    boltCircle(g, [tb.x, y, tb.z + tb.h + 0.04], r + 0.026, 12, UP, 0.01);
    bellows(d, [tb.x, y, tb.z + tb.h + 0.1], r);
    if (O.own) {
      // Over the transformer's LV bushing: a wider boot down to the cover, so the bushing can be reached
      const R = Math.max(r, 0.33), zb = O.G.zc + 0.03, zk = Math.min(zi - r - 0.2, O.G.zc + 0.95);
      g.cyl(hx, y, zb, R, zk - zb, 'paint');
      d.cyl(hx, y, zb, R + 0.05, 0.03, 'alu');
      boltCircle(g, [hx, y, zb + 0.03], R + 0.028, 14, UP, 0.01);
      d.rev([hx, y, zk], UP, [[0, R + 0.03], [0.03, R + 0.03], [0.03, R], [0.12, r], [0.12, 0]], 'paint');
      g.cyl(hx, y, zk + 0.1, r, zi - zk - 0.1, 'paint');
      bellows(d, [hx, y, zk + 0.16], r);
      d.box(hx + R + 0.005, y, zb + 0.35, 0.03, 0.26, 0.34, 'paintd');          // the hand hole's cover
    }
    // Joints in the run, clear of the gable, the breaker and the machine's end
    const n = Math.max(2, Math.ceil((hx - tb.x) / 3.2));
    for (let k = 1; k < n; k++) { const x = hx + (tb.x - hx) * k / n; if (Math.abs(x - O.x1) > 0.5 && Math.abs(x - (O.xp0 + 1.4)) > 1.6) ring([x, y, zi], X, 0.035, 0.09); }
    // The enclosures joined to one another at both ends of the run
    if (i < 1) for (const x of [hx - 0.75, tb.x + 0.75]) d.box(x, y + B.S / 2, zi - 0.03, 0.06, B.S - 2 * r + 0.04, 0.012, 'cu');
  }
  if (O.hall) {
    // Through the gable: a plate each side of the wall with a flange round each tube, sealed for fire
    const w = 2 * B.S + B.de + 0.5, h = B.de + 0.5;
    for (const x of [O.x1 + 0.012, O.x1 - TW - 0.012]) d.box(x, 0, zi - h / 2, 0.03, w, h, 'alu');
    for (const i of PH) { d.cylAx([O.x1 + 0.02, i * B.S, zi], [O.x1 + 0.09, i * B.S, zi], r + 0.07, 'steelw'); boltCircle(g, [O.x1 + 0.09, i * B.S, zi], r + 0.045, 12, X, 0.01); }
    // Inside, a trapeze from the roof's steel carries it between the gable and the machine
    if (O.x1 - tb.x > 3) {
      const xh = (O.x1 + tb.x) / 2, zt = zi - r - 0.05, yh = B.S + r + 0.22;
      steel(d, [xh, -yh - 0.1, zt - 0.07], [xh, yh + 0.1, zt - 0.07], upn(0.14), UP, 'galv');
      flat(g.box(xh, 0, zt - 0.14, 0.06, 2 * yh, 0.14, 'steel'));
      for (const s of [-1, 1]) high(g.cylAx([xh, s * yh, zt - 0.14], [xh, s * yh, O.H + (O.W / 2 - Math.abs(s * yh - O.yc)) * PITCH - 0.1], 0.016, 'galv'));
      for (const i of PH) saddle(d, xh, i * B.S, zt, r);
    }
  } else if (O.x1 - 0.4 - tb.x > 2) goalpost(g, d, O.x1 - 0.4, B.S + r + 0.2, zi - r - 0.05, O);
}
function bellows(d, p, r) {
  const prof = [[0, r + 0.02]]; for (let i = 0; i < 4; i++) prof.push([0.02 + i * 0.05, r + 0.02], [0.045 + i * 0.05, r + 0.055]);
  d.rev(p, UP, [...prof, [0.22, r + 0.02], [0.24, r + 0.02]], 'rubber', 28);
}
// The ring a tube rests in on its beam, z the beam's top, and the packer under it
function saddle(d, x, y, z, r) {
  d.rev([x - 0.05, y, z + 0.05 + r], X, [[0, r], [0, r + 0.02], [0.1, r + 0.02], [0.1, r]], 'galv', 28);
  d.box(x, y, z, 0.1, r * 1.1, 0.08, 'galv');
}
// A steel column on its plinth, up to z
function column(g, d, x, y, z, way = X) {
  g.box(x, y, 0, 0.6, 0.6, 0.25, 'conc');
  d.box(x, y, 0.25, 0.36, 0.36, 0.025, 'galv'); anchors(g, x, y, 0.275, 0.36);
  flat(g.box(x, y, 0.25, 0.2, 0.2, z - 0.25, 'steel'));
  steel(d, [x, y, 0.27], [x, y, z], heb(0.2), way, 'galv');
}
// Two columns and a beam across them, under the tubes
function goalpost(g, d, x, yh, z, O) {
  for (const s of [-1, 1]) column(g, d, x, s * (yh + 0.1), z - 0.2, Y);
  flat(g.box(x, 0, z - 0.2, 0.2, 2 * yh + 0.4, 0.2, 'steel'));
  steel(d, [x, -yh - 0.2, z - 0.1], [x, yh + 0.2, z - 0.1], heb(0.2), UP, 'galv');
  riser(g, x + 0.11, yh + 0.1, 0.7);
  for (const i of PH) saddle(d, x, i * O.B.S, z, tubeR(O));
}

/* With no transformer: each tube ends under an outdoor bushing over a steel frame at the +x edge */
function outdoorEnds(g, O, P) {
  const d = new Detail(g), r = tubeR(O), z = O.zi;
  goalpost(g, d, O.xo - 0.5, O.B.S + r + 0.2, z - r - 0.05, O);
  return PH.map(i => {
    const y = i * O.B.S;
    g.cylAx([O.xo, y, z], [O.xo + 0.36, y, z], r, 'paint');
    d.cylAx([O.xo + 0.36, y, z], [O.xo + 0.4, y, z], r + 0.04, 'alu');
    boltCircle(g, [O.xo + 0.4, y, z], r + 0.018, 12, X, 0.01);
    g.cyl(O.xo, y, z, 0.24, r + 0.05, 'paint');
    return bushing(g, O.xo, y, z + r + 0.05, P.hv, { mul: 1.2, dir: [1, 0], foot: true });
  });
}
