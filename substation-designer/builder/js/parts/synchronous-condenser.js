/* Synchronous condenser (syncon): one component of the library, in a file of its own (library.js gathers them).
   Its step-up transformer is the library's own (power-transformer.js), its fire wall is fire-wall.js, its
   doors and panels are buildings.js.

   The whole plant on its own ground, in the order the power goes: the step-up transformer in its bund at +x,
   where the bay is; the lane it is rolled out to; a fire wall; the generator breaker on a platform over the
   unit's auxiliary transformer; then the machine, its shaft along x with the flywheel at the transformer's
   end, in a hall or outdoors; and at -x the door the rotor comes out by. A three tube isolated phase bus
   runs over all of it. The electrical rooms lean on the hall's -y side and the dry coolers stand along +y.
   That is how Siemens Energy draws its standard plant (Grid Stabilization brochure, December 2023) and how
   the plants at Robertstown, Puessi and Kiisa stand.

   What the ratings shape, and from which figures:
     machine    two poles, about 300 Mvar: 13 x 4 x 4 m and 360 t at Hoheneck, 13 x 4.6 x 5.69 m and 268 t at
                Oberottmarshausen (Amprion); 125 Mvar: about 170 t (ElectraNet's four, ABC News 2021).
                Four poles, 60 MVA: 111 t (SKM, Synchronous Condenser Machine Data). Eight poles, 120 MVA at
                750 rev/min: the lower half 110 t, the rotor 85 t (Transgrid, Buronga); 250 MVA: two halves of
                150 t (Ararat); its square housing, higher than it is wide, after the drawing and the photo of
                Buronga in Andritz's brochure (2026). The rest in proportion; the length and width with four
                poles and all of a machine with six are judged between these.
     poles      four or six up to 100 Mvar, two above (GE's talk at ERCOT, 2013; ABB's four pole range ends at
                85 MVA). Eight at 120 to 250 MVA are Andritz's.
     voltage    13.8 kV from +25 to +175 Mvar and 18 kV at +332 (GE), 15.0 at 210 MVA and 18.0 at 330 (Andritz),
                up to 20 kV at +500 (Siemens Energy)
     flywheel   E = m v2 / 4 for a solid disc. Its rim at up to 325 m/s for a forging at 3000 rev/min gives
                Moneypoint's 130 t for about 3500 MWs and the length of Robertstown's, just under 6 m (Siemens
                Energy); 200 m/s for discs at 1500 and less gives Lister Drive's 40 t (ABB and Statkraft) and
                the 5 m or so of Andritz's drawing. In a vacuum at 3000 rev/min, in air below that.
     cooling    about 1.3 % of the rating as heat (0.7 to 1.1 % ABB, 1.6 % GE, 1 to 2 % with the auxiliaries in
                ARENA's report of 2023), up to 2 x 9 fans to a V-type unit (Siemens). 70 kW to a fan is judged.
                Room for the coolers' air: 1.5 m to a wall, 3 m between rows, 1.8 m from end to end (Evapco,
                eco-Air layout bulletin 320-E, V configuration); at Cilfynydd the rows are drawn as far apart.
                Hydrogen is made from about 200 Mvar (GE, NTPC), and air does up to 330 MVA (Andritz).
     screen     along the coolers' far side, solid and absorbing toward them, 0.5 to 0.7 m over their top
                (Cilfynydd: 4.3 to 4.5 m beside coolers of 3.8 m; Sweco, acoustic report C01, 2025). It stands
                2.5 m off, the least distance to a wall for units of 2 x 8 and 2 x 9 fans in Kaltra's Mistral-W
                manual, more than Evapco's 1.5 m because it is higher than the fans.
     bus        diameter and spacing by the current: AZZ Calvert's isolated phase bus, 3500 to 20 000 A
     hall       Hurlie (SSEN Transmission): eaves 12.8 m, a 6 degree portal roof, a hall 18.8 m wide beside
                rooms on two floors; Moffat: 30 x 20 m, 13 m to the ridge; Irish ones 450 to 504 m2 and 12 to
                14 m high (An Bord Pleanala's reports)
     fire       a wall between the transformer and the hall at Moffat, Cilfynydd (9 m) and Puessi; none at
                Hurlie, where it stands about 35 m off. So both are offered.
     outdoors   Tucuma (Andritz, 165 MVA, open air) and the solar farms at Finley and Darlington Point (ABB)
   Judged, with no figure found: the transformer 1.15 times the machine's rating (Buronga's are 1.0) and star
   to delta, the platform's and the auxiliary transformer's sizes, the crane's place, the aisles.
   IEC 60034-1 and 60034-3, IEEE C50.12 and C50.13; the fire separation G of IEC 61936-1. */

import { place, roundedRun } from '../geo.js';
import { Detail, bolts, boltCircle, placard, dial, gland, hatch } from './detail.js';
import { steel, heb, ipe, upn, rrect, strip } from './shapes.js';
import { def, r2, Geo, riser, classOf, anchors, cabinet, DEFS } from './common.js';
import { oilClearance, clearanceN } from '../classes.js';
import { txDims, oilGeom, bushing, ratingPlate, WT } from './power.js';
import { fireWallGeom } from './fire-wall.js';
import { TIP } from './cooling.js';
import { clamp, swing, circle, panel } from './buildings.js';
import './power-transformer.js';
import './noise-wall.js';

const UP = [0, 0, 1], X = [1, 0, 0], Y = [0, 1, 0], PH = [-1, 0, 1];
const FL = 0.15;                 // the hall's floor over finished ground
const TW = 0.12;                 // a clad wall: sheet, insulation and liner
const LP = 5.2;                  // the breaker's platform, along the bus
const APRON = 1.2;
const CW = 2.3, CH = 2.35;       // a dry cooler's width and height
const SIDE = 1.5, ROW = 3, END = 1.8;   // room for its air: to the hall's wall, to the next row, from end to end (Evapco)
const AIR = 2.5, OVER = 0.6;     // the noise screen: off the coolers (Kaltra, units of 2 x 8 and 2 x 9 fans) and over their top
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
const typicalKv = q => q <= 30 ? 11 : q <= 175 ? 13.8 : q <= 300 ? 15 : q <= 400 ? 18 : 20;
export const syAmps = P => P.mvar * 1000 / (Math.sqrt(3) * machineKv(P));
export const syRpm = (P, hz = 50) => 120 * hz / +P.poles;
// Its line in the equipment schedule
export function sySpec(P) {
  const T = ownTx(P) ? syTx(P) : null;
  return [P.mvar + ' Mvar', P.hv + ' kV', T ? 'machine ' + P.ug + ' kV' : '', P.poles + ' poles', { h2: 'hydrogen cooled', air: 'open air cooled' }[P.cool] || 'closed air cooled by water',
    P.mws > 0 ? 'flywheel ' + P.mws + ' MWs' : '', T ? 'transformer ' + T.mva + ' MVA ' + T.vector + ', ' + Math.round(T.oil).toLocaleString('en') + ' L oil' : ''].filter(Boolean).join(', ');
}

/* The machine: L over its bearings, Lb the frame, W, Hf the frame and H the top of the coolers over its feet,
   hs the shaft over them and rs its radius, t its mass. At 125 Mvar, by its poles: the length, width and
   height (m), the shaft's radius, the mass (t); `tall` for the frame and coolers of a slow one in one housing. */
const AT125 = { 2: [10, 3.4, 4.3, 0.17, 187], 4: [8, 3.9, 5.1, 0.17, 170], 6: [7, 4.7, 6.4, 0.25, 230], 8: [6.4, 5.5, 8.1, 0.33, 300] };
export function syMachine(P) {
  const q = P.mvar / 125, two = +P.poles === 2, tall = +P.poles > 4, h2 = P.cool === 'h2', [l, w, h, s, m] = AT125[P.poles];
  const L = r2(l * Math.pow(q, 0.33) * (h2 ? 0.95 : 1)), W = r2(w * Math.pow(q, 0.22));
  const hood = !two && !h2, H = r2(h2 ? W + 0.15 : h * Math.pow(q, 0.22)), Hf = hood ? r2(H * (tall ? 0.72 : 0.66)) : H;
  return { L, Lb: r2(L * 0.66), W, H, Hf, hs: r2(h2 ? W / 2 + 0.15 : hood ? H * 0.33 : H * 0.46), rs: r2(s * Math.pow(q, 0.25)), hood, two, tall: tall && !h2, h2, t: Math.round(m * Math.pow(q, 0.6) * (h2 ? 0.95 : 1)) };
}
/* The flywheel for its stored energy: r its radius and w its width (m), t its mass, rc and lc its casing's
   radius and length, xb its bearings from its middle, L all of it. Null for none. */
export function syFly(P) {
  if (!(P.mws > 0)) return null;
  const two = +P.poles === 2, om = 2 * Math.PI * 50 / (P.poles / 2), e = P.mws * 1e6 / (0.25 * 7850 * Math.PI * om * om);           // r4 w
  const r = r2(clamp(Math.pow(e / (two ? 1.8 : 0.3), 0.2), 0.5, (two ? 325 : 200) / om)), w = Math.max(0.1, e / r ** 4), lc = r2(w + 0.5), end = two ? 1.75 : 0.5 + 0.6 * r;
  return { r, w, t: Math.round(7850 * Math.PI * r * r * w / 1000), rc: r2(r + 0.18), lc, xb: r2(lc / 2 + end * 0.6), L: r2(lc + 2 * end) };
}
// The three phase bus: each tube's diameter and how far apart they are
export function syBus(P) { const de = r2(clamp(0.44 + syAmps(P) * 0.000035, 0.5, 1.2)); return { de, S: r2(Math.max(de * 1.5, 0.8)) }; }
// The dry coolers: fans in all, and the units they make on a side `len` long, in rows
export function syCoolers(P, len) {
  if (P.cool === 'air') return { fans: 4, units: 1, n: 2, row: 1, rows: 1, len: 2.9 };     // (the lube oil's own)
  const want = Math.max(2, Math.ceil((13 * P.mvar + 0.1 * P.mws) * 1.15 / 140)), units = Math.ceil(want / Math.min(9, Math.max(2, Math.floor((len - 1.5) / 1.2)))), n = Math.ceil(want / units), l = r2(n * 1.2 + 0.5);
  const rows = Math.ceil(units / Math.max(1, Math.floor((len + END) / (l + END))));
  return { fans: 2 * n * units, units, n, row: Math.ceil(units / rows), rows, len: l };
}

/* Its step-up transformer, as the library's own power transformer: every figure this part does not set is
   that component's default. The tank is as wide as it takes to keep the bus's earthed tubes, which rise at the
   LV side, the clearance N from the HV terminals and clear of the conservator, and a small one as long as it
   takes for the pipes of the breather and the drain to pass beside them. */
const BOOT = 0.33;               // the least radius of the enclosure round an LV bushing
export function syTx(P) {
  const B = syBus(P), c = classOf(P.hv), least = Math.min(P.hv > 300 ? 4.7 : 4.2, clearanceN(c.Um, c.LI, c.SI).pe / 1000 + B.de / 2 + 1);
  const given = { mva: P.tmva, hv: P.hv, lv: P.ug, vector: 'YNd1', lvTerm: 'bush', lvS: B.S, oltc: 'detc', taps: '+/-5 %, 5 positions' };
  let T;
  for (let W = least, k = 0; k < 12; k++, W = T.W + 0.1) {
    T = {};
    for (const p of DEFS.tx.params) {
      T[p.k] = given[p.k] != null ? given[p.k] : typeof p.def === 'function' ? p.def(c, T) : p.def;
      if (p.k === 'L') T.L = r2(Math.max(T.L, 2 * (B.S + Math.max(B.de / 2, BOOT) + 1.95)));
      if (p.k === 'W') T.W = r2(Math.max(T.W, W));
    }
    if (oilGeom(txDims(T)).cx > 0.45 - T.W / 2) break;      // (the conservator between the two rows of bushings)
  }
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
const hallW = P => half(syMachine(P).W + 8.4 + Math.min(5, P.mvar / 50));
const hallH = P => { const h = heights(P); return Math.ceil(Math.max(h.zi + h.B.de / 2 + 2.5, FL + h.hb + h.M.H + 4) * 5) / 5; };

/* Where everything stands, in the item's own frame: x from the transformer's bund at the +x edge back to
   the apron outside the rotor's door, centred on the plant's middle, and the shaft at y = 0 */
export function syPlan(P) {
  const own = ownTx(P), h = heights(P), { B, M, G, T, F } = h, hall = P.house !== 'open';
  const reach = r2(Math.max(M.W / 2 + 0.62, F ? F.rc + 0.36 : 0)), least = [reach + 2.0, M.W / 2 + 2.6];
  const L = hall ? Math.max(P.L, half(line(P) + 3.5)) : r2(line(P) + 3.2), W = hall ? Math.max(P.W, half(least[0] + least[1])) : r2(least[0] + least[1]), H = hall ? Math.max(P.H, r2(h.zi + B.de / 2 + 1.9)) : 0;
  const K = syCoolers(P, L), a = hall ? (P.mvar > 100 ? 5.5 : 4.5) : 5.6, quiet = P.noise === 'cool' && P.cool !== 'air';
  const past = SIDE + K.rows * CW + (K.rows - 1) * ROW, b = P.cool === 'air' ? 4.4 : r2(past + (quiet ? AIR + 0.6 : 0.9));       // past: the coolers' far side
  // Off the shaft line: the lube oil pipes run past the frame and the flywheel at `reach`, and past them on -y
  // stands the neutral's cubicle; on +y the pumps along the wall leave an aisle
  const O = { own, hall, ...h, L, W, H, K, a, b, reach };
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
  O.yc = r2(clamp((a - b) / 2, least[1] - W / 2, W / 2 - least[0]));
  O.ya = r2(O.yc - W / 2); O.yb = r2(O.yc + W / 2);                            // its long walls
  O.hx = r2(s); O.hy = r2(Math.max(a - O.ya, b + O.yb, (O.by || 0) + 0.3));
  // The screen's middle line, past the ends of the coolers as far as the hall goes
  if (quiet) { const l = Math.min(L / 2, (K.row * (K.len + END) - END) / 2 + AIR); O.screen = { x: r2((O.x0 + O.x1) / 2), y: r2(O.yb + past + AIR + 0.1), L: r2(2 * l), H: r2(CH + OVER) }; }
  // The shaft line, from the flywheel at +x to the slip rings at -x
  let u = O.x1 - 1.7;
  O.zs = r2(FL + h.hb + M.hs);
  if (F) { O.xf = r2(u - F.L / 2); u -= F.L + 0.7; }
  O.xm = r2(u - M.L / 2); u -= M.L; O.xe = r2(u); O.xEnd = r2(u - exciter(P));
  // The hall's columns, about 6 m apart
  const nb = Math.max(2, Math.round(L / 6));
  O.cols = hall ? Array.from({ length: nb + 1 }, (_, i) => r2(clamp(O.x0 + L * i / nb, O.x0 + TW + 0.17, O.x1 - TW - 0.17))) : [];
  if (P.cool === 'air') {
    // The air's two ducts out of the machine's +y side, [x, width]; a frame that would stand in one moves along
    const lo = O.xm - M.Lb / 2 + (M.hood ? 0.2 : 0.4), hi = O.xm + M.Lb / 2 - (M.hood ? 2.0 : 0.4), dw = clamp((hi - lo) / 2 - 0.25, 0.6, 2.2);
    O.ducts = [[r2(lo + dw / 2), r2(dw)], [r2(hi - dw / 2), r2(dw)]];
    O.cols = O.cols.map(c => c > lo - 0.35 && c < hi + 0.35 ? r2(c < (lo + hi) / 2 ? lo - 0.35 : hi + 0.35) : c);
  }
  return O;
}

def({
  type: 'syncon', name: 'Synchronous condenser', short: 'Synchronous condenser', group: 'tx', desig: 'SC1', kind: 'item',
  // What a drag on its handles may size or turn (grips.js)
  grips: { rot: true },
  params: [
    { k: 'hv', label: 'Connection voltage', unit: 'kV', min: 3, max: 800, step: 1, def: c => c.kv || 132 },
    { k: 'mvar', label: 'Rating, overexcited', unit: 'Mvar', min: 10, max: 500, step: 1, def: (c, P) => P.hv <= 40 ? 20 : P.hv <= 100 ? 40 : P.hv <= 170 ? 60 : P.hv <= 300 ? 125 : 250, tip: 'Underexcited it takes in about half of this.' },
    { k: 'tr', label: 'Step-up transformer', opts: [['own', 'Its own'], ['none', 'None, at the machine voltage']], def: (c, P) => P.hv > MACHINE_KV ? 'own' : 'none', when: P => P.hv <= MACHINE_KV },
    { k: 'ug', label: 'Machine voltage', unit: 'kV', min: 3, max: MACHINE_KV, step: 0.1, def: (c, P) => typicalKv(P.mvar), when: P => ownTx(P) },
    { k: 'tmva', label: 'Transformer rating', unit: 'MVA', min: 10, max: 700, step: 1, def: (c, P) => Math.ceil(P.mvar * 1.15 / 5) * 5, when: P => ownTx(P), tip: 'At least the rating of the machine.' },
    { k: 'poles', label: 'Poles', opts: [['2', '2, cylindrical rotor'], ['4', '4, salient poles'], ['6', '6, salient poles'], ['8', '8, salient poles']], def: (c, P) => P.mvar > 100 ? '2' : '4', tip: P => syRpm(P) + ' rev/min at 50 Hz, ' + syRpm(P, 60) + ' at 60 Hz.' },
    { k: 'mws', label: 'Flywheel energy', unit: 'MWs', min: 0, max: 4000, step: 10, def: (c, P) => Math.round(P.mvar * 6 / 50) * 50, tip: 'At rated speed, besides the rotor of the machine. 0 leaves the flywheel out.' },
    { k: 'cool', label: 'Cooling', opts: [['water', 'Closed air, water to dry coolers'], ['air', 'Open air through filters'], ['h2', 'Hydrogen, water to dry coolers']], def: () => 'water', tipOpts: { h2: 'made from about 200 Mvar. The gas store makes a hazardous area round it.' } },
    { k: 'start', label: 'Starting', opts: [['sfc', 'Static frequency converter'], ['pony', 'Pony motor']], def: (c, P) => P.mvar > 100 ? 'sfc' : 'pony' },
    { k: 'house', label: 'Housing', opts: [['hall', 'Machine hall'], ['open', 'Outdoor machine, containers']], def: () => 'hall' },
    { k: 'L', label: 'Hall length', unit: 'm', min: 10, max: 70, step: 0.5, def: (c, P) => hallL(P), when: P => P.house !== 'open', tip: 'The default leaves room to draw the rotor out through the end door.' },
    { k: 'W', label: 'Hall width', unit: 'm', min: 7, max: 30, step: 0.5, def: (c, P) => hallW(P), when: P => P.house !== 'open', tip: 'Without the electrical rooms beside it.' },
    { k: 'H', label: 'Eaves height', unit: 'm', min: 5, max: 20, step: 0.1, def: (c, P) => hallH(P), when: P => P.house !== 'open', tip: 'The default lets the crane pass over the busduct.' },
    { k: 'fire', label: 'Transformer to hall', opts: [['wall', 'Fire wall'], ['gap', 'Separation G kept']], def: () => 'wall', when: P => ownTx(P) },
    { k: 'noise', label: 'Noise screens', opts: [['none', 'None'], ['cool', 'Along the coolers']], def: () => 'none', when: P => P.cool !== 'air' },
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
      unit = { P: O.T, mass: t.mass, wall: O.wall ? O.xw : null, exit: 1 };   // (wall: its fire wall across the lane; exit: the lane goes out along +y)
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
    if (P.cool === 'air') filters(g, O, P); else coolers(g, O);
    if (O.screen) screen(g, O.screen);
    if (O.M.h2) gasStore(g, O);
    return {
      prims: g.p, term: { hv }, mb, foot: { x: O.hx, y: O.hy }, labels, wall: O.own && O.wall ? (2 * O.by + 0.4) * O.wall : 0, noise: O.screen ? O.screen.L * O.screen.H : 0,
      paved: 4 * O.hx * O.hy - (bund ? 4 * (bund.bx + 0.25) * (bund.by + 0.25) : 0), oil: O.own ? O.T.oil : 0, oilAt, bund, unit,
      lowZ: Math.min(...hv.map(p => p[2])) - 0.3, machine: { t: O.M.t, fly: O.F ? O.F.t : 0, amps: syAmps(P), reach: O.reach }, entry: entryOf(O),
    };
  },
});

/* Where a cable trench comes in, along the wall of the relay room, and what it goes round: the hall with
   all that leans on it, and the transformer's bund. [x0, y0, x1, y1] in the item's own frame. */
function entryOf(O) {
  // (before the rooms' container it ends clear of the landing at its door)
  const y = O.ya - O.a + 0.9, x = O.hall ? O.x1 - 0.4 : O.x1 + 0.7;
  return { at: [Math.min(x - 1, O.x1 - 0.24 * O.L), y - 1.0, x, y - 0.4], round: [[-O.hx, y + 0.35, O.xp1, O.hy], ...(O.own ? [[O.xt - O.bx, -O.by, O.xt + O.bx, O.by]] : [])] };
}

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
    // Concrete to take the transformer's transporter, sawn into bays: out past the coolers, and on the rooms'
    // side only as far as the bund, for the cable trench goes by there
    const [a, b] = O.lane, lo = r2(Math.max(-O.hy, -O.by - 0.3)), n = Math.max(2, Math.round((O.hy - lo) / 5));
    g.box((a + b) / 2, (lo + O.hy) / 2, 0, b - a - 0.1, O.hy - lo, 0.04, 'conc').onSlab = true;
    for (let i = 1; i < n; i++) d.box((a + b) / 2, lo + (O.hy - lo) * i / n, 0.04, b - a - 0.1, 0.02, 0.002, 'rubber');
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
      const R = Math.max(r, BOOT), zb = O.G.zc + 0.03, zk = Math.min(zi - r - 0.2, O.G.zc + 0.95);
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
    for (let k = 1; k < n; k++) { const x = hx + (tb.x - hx) * k / n; if (Math.abs(x - O.x1) > 0.5 && Math.abs(x - O.xp1 + 0.2) > 0.3 && Math.abs(x - (O.xp0 + 1.4)) > 1.6) ring([x, y, zi], X, 0.035, 0.09); }
    // The enclosures joined to one another at both ends of the run
    if (i < 1) for (const x of [hx - 0.75, tb.x + 0.75]) d.box(x, y + B.S / 2, zi - 0.03, 0.06, B.S - 2 * r + 0.04, 0.012, 'cu');
  }
  if (O.hall) {
    // Through the gable: a plate each side of the wall with a flange round each tube, sealed for fire
    const w = 2 * B.S + B.de + 0.5, h = B.de + 0.5;
    for (const x of [O.x1 + 0.012, O.x1 - TW - 0.012]) d.box(x, 0, zi - h / 2, 0.03, w, h, 'alu');
    for (const i of PH) { d.cylAx([O.x1 + 0.02, i * B.S, zi], [O.x1 + 0.09, i * B.S, zi], r + 0.07, 'steelw'); boltCircle(g, [O.x1 + 0.09, i * B.S, zi], r + 0.045, 12, X, 0.01); }
  }
  if (O.own) midway(g, d, O);
  // Held up between the flywheel and the machine, where the run is long
  if (O.F) goalpost(g, d, O.xm + O.M.L / 2 + 0.36, Math.max(B.S + r + 0.1, 0.9), zi - r - 0.05, O, FL + (B.S + r + 0.2 < O.M.W / 2 + 0.4 ? O.hb : 0));
}
// Between the transformer and the platform: carried on the fire wall, or on posts beyond the way out for the transformer
function midway(g, d, O) {
  const { B, zi } = O, r = tubeR(O), z = zi - r - 0.05;
  if (!O.wall) return goalpost(g, d, Math.max(O.lane[0] + 0.3, O.lane[1] - Math.max(4.5, O.T.W + 1.8) - 0.3), B.S + r + 0.2, z, O);
  high(flat(g.box(O.xw, 0, z - 0.12, 0.12, 2 * B.S + 0.4, 0.12, 'steel')));
  steel(d, [O.xw, -B.S - 0.2, z - 0.06], [O.xw, B.S + 0.2, z - 0.06], heb(0.12), UP, 'galv');
  for (const s of [-1, 1]) {
    d.box(O.xw, s * B.S * 0.5, O.wall - 0.03, 0.12, 0.12, z - 0.12 - O.wall + 0.04, 'galv'); d.box(O.xw, s * B.S * 0.5, O.wall - 0.03, 0.24, 0.3, 0.05, 'galv');
    bolts(g, [-1, 1].map(t => [O.xw, s * B.S * 0.5 + t * 0.11, O.wall + 0.02]), UP, 0.014);
  }
  for (const i of PH) saddle(d, O.xw, i * B.S, z, r);
}
function bellows(d, p, r) {
  const prof = [[0, r - 0.003], [0, r + 0.02]]; for (let i = 0; i < 4; i++) prof.push([0.02 + i * 0.05, r + 0.02], [0.045 + i * 0.05, r + 0.055]);
  d.rev(p, UP, [...prof, [0.22, r + 0.02], [0.24, r + 0.02], [0.24, r - 0.003]], 'rubber', 28);
}
// The ring a tube rests in on its beam, z the beam's top, and the packer under it
function saddle(d, x, y, z, r) {
  d.rev([x - 0.05, y, z + 0.05 + r], X, [[0, r], [0, r + 0.02], [0.1, r + 0.02], [0.1, r]], 'galv', 28);
  d.box(x, y, z, 0.1, r * 1.1, 0.08, 'galv');
}
// A steel column up to z, on its plinth, or on concrete that stands at zb
function column(g, d, x, y, z, way = X, zb = 0) {
  if (!zb) g.box(x, y, 0, 0.6, 0.6, 0.25, 'conc');
  const z0 = zb || 0.25;
  d.box(x, y, z0, 0.36, 0.36, 0.025, 'galv'); anchors(g, x, y, z0 + 0.025, 0.36);
  flat(g.box(x, y, z0, 0.2, 0.2, z - z0, 'steel'));
  steel(d, [x, y, z0 + 0.02], [x, y, z], heb(0.2), way, 'galv');
}
// Two columns and a beam across them, under the tubes
function goalpost(g, d, x, yh, z, O, zb = 0) {
  for (const s of [-1, 1]) column(g, d, x, s * (yh + 0.1), z - 0.2, Y, zb);
  flat(g.box(x, 0, z - 0.2, 0.2, 2 * yh + 0.4, 0.2, 'steel'));
  steel(d, [x, -yh - 0.2, z - 0.1], [x, yh + 0.2, z - 0.1], heb(0.2), UP, 'galv');
  if (!zb) riser(g, x + 0.11, yh + 0.1, 0.7);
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
// The place nearest x for something 2 hw wide on the hall's long wall that no column stands in front of
function clearOf(O, x, hw, lo = -Infinity, hi = Infinity) {
  const ok = v => v >= lo && v <= hi && O.cols.every(c => Math.abs(c - v) >= hw + 0.2);
  for (let k = 0; k < 60; k++) for (const s of [1, -1]) if (ok(x + s * k * 0.05)) return r2(x + s * k * 0.05);
  return x;
}
/* An outline (out of the face, up) drawn along a wall from a to b: ax the way the wall runs, s the way it
   looks across it, c its face */
function strake(d, ax, s, c, a, b, z, pg, m) {
  const x = ax === 'x', from = (x ? s > 0 : s < 0) ? a : b;
  return lie(d.ext(x ? [from, c, z] : [c, from, z], x ? [s, 0, 0] : [0, -s, 0], b - a, pg, m, { u: x ? [0, s, 0] : [s, 0, 0] }));
}
// Louvre blades over an opening h high
function louvre(d, ax, s, c, a, b, z, h, m = 'galv') {
  const n = Math.max(3, Math.round(h / 0.09)), p = h / n, pg = [[0, 0]];
  for (let i = 0; i < n; i++) pg.push([0.05, i * p], [0.012, (i + 0.92) * p]);
  return strake(d, ax, s, c, a, b, z, [...pg, [0, h]], m);
}

/* ---- The breaker's platform, over the unit's auxiliary transformer ------------------------------ */
function platform(g, O) {
  const d = new Detail(g), { zi, B, xp0, xp1 } = O, r = tubeR(O), yd = r2(B.S + r + 1.0), zp = r2(zi - r - 1.0), xd = xp1 - 1.9;   // xd: where the deck starts
  const cols = [xp0 + 0.2, xd - 0.1, xp1 - 0.2];
  for (const x of cols) for (const s of [-1, 1]) column(g, d, x, s * yd, zp - 0.05);
  riser(g, cols[0] + 0.11, yd, 0.7); riser(g, cols[2] + 0.11, -yd, 0.7);
  for (const s of [-1, 1]) {
    high(flat(g.box((xp0 + xp1) / 2, s * yd, zp - 0.25, xp1 - xp0, 0.1, 0.2, 'steel')));
    steel(d, [xp0 + 0.05, s * yd, zp - 0.15], [xp1 - 0.05, s * yd, zp - 0.15], ipe(0.2), UP, 'galv');
  }
  for (const f of [0, 1]) d.cylAx([cols[0], yd, f ? 0.6 : zp - 0.3], [cols[1], yd, f ? zp - 0.3 : 0.6], 0.02, 'galv');   // braced on the side away from the stairs
  for (const x of cols) steel(d, [x, -yd, zp - 0.15], [x, yd, zp - 0.15], ipe(0.2), UP, 'galv');
  // The tubes' own rests beside the wall, up off the end beam
  for (const i of PH) { d.box(cols[2], i * B.S, zp - 0.05, 0.12, 0.12, zi - r - zp, 'galv'); saddle(d, cols[2], i * B.S, zi - r - 0.05, r); }
  // Grating on the deck, a toe board and rails, open where the stairs come up and the tubes pass
  const dx0 = xp0 + 0.05, dl = xd - dx0, yo = yd + 0.1, sx = dx0 + 0.55, sw = 0.9, gapY = B.S + r + 0.12, e = 0.05;
  high(g.box((dx0 + xd) / 2, 0, zp - 0.05, dl, 2 * yo, 0.05, 'cheq'));
  const rail = (...pts) => {
    for (const h of [0.55, 1.1]) d.tube(pts.map(p => [p[0], p[1], zp + h]), 0.021, 'galv');
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i], v = Math.abs(b[0] - a[0]) > Math.abs(b[1] - a[1]), l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(l / 1.5));
      for (let k = i > 1 ? 1 : 0; k <= n; k++) d.cyl(a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n, zp, 0.021, 1.1, 'galv');
      d.box((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, zp, v ? l : 0.006, v ? 0.006 : l, 0.1, 'galv');
    }
  };
  const xa = dx0 + e, xb = xd - e;
  rail([xa, gapY], [xa, yo - e], [xb, yo - e], [xb, gapY]);
  rail([xb, -gapY], [xb, -yo + e], [sx + sw / 2 + 0.05, -yo + e]);
  rail([xa, -gapY], [xa, -yo + e]);
  for (const s of [-1, 1]) high(flat(g.box((dx0 + xd) / 2, s * (yo - e), zp + 1.08, dl, 0.03, 0.03, 'steel')));

  /* The generator circuit breaker: one enclosure a phase round the tube, on a common frame, its
     disconnector's windows on top and the drive's cubicle at the side (the kind of ABB's HECS) */
  const gl = 2.3, gx = dx0 + 0.25 + gl / 2, gw = r2(Math.min(B.S - 0.06, B.de + 0.24)), gh = r2(B.de + 0.5);
  for (const i of PH) {
    const y = i * B.S;
    flat(g.box(gx, y, zi - gh / 2, gl, gw, gh, 'cab'));
    lie(d.ext([gx - gl / 2, y, zi], X, gl, rrect(gw, gh, 0.08, 3), 'cab', { u: Y }));
    for (const f of [-0.5, 0.02, 0.5]) lie(d.ext([gx + f * (gl - 0.02) - 0.015, y, zi], X, 0.03, rrect(gw + 0.05, gh + 0.05, 0.09, 3), 'alu', { u: Y }));
    for (const f of [-0.26, 0.26]) { d.cyl(gx + f * gl, y, zi + gh / 2, 0.13, 0.03, 'steelw'); d.cyl(gx + f * gl, y, zi + gh / 2 + 0.03, 0.1, 0.008, 'glass'); }
    for (const f of [-0.4, 0.4]) d.box(gx + f * gl, y, zp, 0.12, gw - 0.05, zi - gh / 2 - zp, 'galv');
  }
  cabinet(g, gx, yo - 0.32, zp, 1.1, 0.35, 1.4, false);
  hatch(g, [gx, yo - 0.32 - 0.175, zp + 0.06], [0, -1, 0], 1.0, 1.26);
  d.tube([[gx + 0.5, yo - 0.4, zp + 0.2], [gx + 0.5, B.S + gw / 2 - 0.02, zp + 0.2], [gx + 0.5, B.S + gw / 2 - 0.02, zi - gh / 2]], 0.025, 'steelw');

  /* The stairs: two flights with a landing between them, the lower back beside the upper */
  const n = Math.max(6, Math.ceil(zp / 2 / 0.19)), run = n * 0.25, y0 = -yo, yl = y0 - run, lx = sx + sw + 0.12, z1 = zp / 2;
  const flight = (x, a, za, b, zb) => {
    const w = Math.sign(b - a), top = [0, -(zb - za) * w, (b - a) * w];
    for (const s of [-1, 1]) {
      steel(d, [x + s * sw / 2, a, za - 0.1], [x + s * sw / 2, b, zb - 0.1], rrect(0.012, 0.22), top, 'galv');
      for (const h of [0.55, 1.0]) d.tube([[x + s * sw / 2, a, za + h], [x + s * sw / 2, b, zb + h]], 0.019, 'galv');
      for (const f of [0.04, 0.5, 0.96]) d.cyl(x + s * sw / 2, a + (b - a) * f, za + (zb - za) * f - 0.05, 0.019, 1.05, 'galv');
    }
    for (let i = 1; i < n; i++) lie(d.box(x, a + (b - a) * i / n, za + (zb - za) * i / n - 0.03, sw - 0.01, 0.26, 0.03, 'galv'));
    high(flat(g.cylAx([x, a, za - 0.1], [x, b, zb - 0.1], 0.1, 'steel')));
  };
  flight(sx, y0, zp, yl, z1); flight(lx, yl, z1, y0, 0.12);
  const lm = (sx + lx) / 2, lw = lx - sx + sw, ly = yl - 0.5;
  for (let i = 0; i <= n; i++) g.box(lm, y0 - run * i / n, 0.01, lw, 0.01, 0.01, 'sym').planOnly = 1;       // the treads on the plan
  high(g.box(lm, ly, z1 - 0.05, lw, 1.0, 0.05, 'cheq'));
  for (const s of [-1, 1]) for (const t of [-1, 1]) {
    const x = lm + s * (lw / 2 - 0.05), y = ly + t * 0.45;
    g.box(x, y, 0, 0.4, 0.4, 0.12, 'conc');
    g.cyl(x, y, 0.12, 0.045, z1 - 0.17, 'steel');
    if (t < 0) d.cyl(x, y, z1, 0.021, 1.1, 'galv');
  }
  for (const h of [0.55, 1.1]) d.tube([[lm - lw / 2 + 0.05, ly + 0.45, z1 + h], [lm - lw / 2 + 0.05, ly - 0.45, z1 + h], [lm + lw / 2 - 0.05, ly - 0.45, z1 + h], [lm + lw / 2 - 0.05, ly + 0.45, z1 + h]], 0.021, 'galv');
  g.box(lx, y0 + 0.05, 0, sw + 0.3, 1.0, 0.12, 'conc');

  /* The unit's auxiliary transformer, cast resin in a ventilated housing, on taps from each phase on the
     transformer's side of the breaker, so the plant has its supply with the machine standing */
  const xt = (xd + xp1) / 2 - 0.05, al = r2(2 * B.S + 1.0), ah = 2.35, za = 0.15, rt = 0.14;
  g.box(xt, 0, 0, 1.7, al + 0.4, za, 'conc');
  flat(g.box(xt, 0, za, 1.3, al, ah, 'cab'));
  d.box(xt, 0, za, 1.36, al + 0.06, 0.1, 'steelw');
  d.box(xt, 0, za + 0.1, 1.3, al, ah - 0.16, 'cab');
  d.box(xt, 0, za + ah - 0.06, 1.42, al + 0.12, 0.06, 'paintd');
  for (const s of [-1, 1]) {
    for (const z of [0.25, ah - 0.75]) louvre(d, 'y', s, xt + s * 0.65, -al / 2 + 0.2, al / 2 - 0.2, za + z, 0.4);
    hatch(g, [xt, s * al / 2, za + 0.15], [0, s, 0], 1.0, ah - 0.4);
  }
  placard(g, [xt, -al / 2 - 0.03, za + ah * 0.72], [0, -1, 0], 0.3, 0.2, 'hv');
  riser(g, xt + 0.68, -al / 2 + 0.1, za + 0.09);
  for (const i of PH) {
    const y = i * B.S;
    g.cyl(xt, y, za + ah, rt, zi - r * 0.7 - za - ah, 'paint');
    d.cyl(xt, y, za + ah, rt + 0.05, 0.03, 'alu'); boltCircle(g, [xt, y, za + ah + 0.03], rt + 0.028, 8, UP, 0.009);
    d.cyl(xt, y, zi - r - 0.12, rt + 0.05, 0.05, 'alu');
    bellows(d, [xt, y, za + ah + 0.6], rt);
  }
}

/* ---- The machine -------------------------------------------------------------------------------- */
const neutralAt = O => ({ x: O.xm - O.M.Lb * 0.24, y: -(O.reach + 0.8), l: 1.7, d: 0.9, h: 2.1 });
function machine(g, O, P) {
  const d = new Detail(g), { M, xm, zs } = O, zf = FL + O.hb, w = M.W / 2, L2 = M.Lb / 2, rs = M.rs, tb = boxAt(O), pipes = [];
  const x0 = xm - L2, x1 = xm + L2, sec = (pg, x, l, m) => lie(d.ext([x, 0, zf], X, l, pg, m, { u: Y, flat: true }));
  /* The stator's frame: a ribbed welded box, chamfered over the shoulders; a slow machine's is square, one
     housing with the coolers over it, and a hydrogen cooled one's a round pressure hull on side feet */
  if (M.h2) {
    const R = w, zc = zf + M.hs, n = Math.max(4, Math.round(M.Lb / 0.8));
    flat(g.cylAx([x0, 0, zc], [x1, 0, zc], R, 'tank'));
    d.cylAx([x0, 0, zc], [x1, 0, zc], R - 0.05, 'paintd');
    for (let i = 0; i <= n; i++) { const x = x0 + M.Lb * i / n, e = i === 0 || i === n ? 0.05 : 0.02; d.cylAx([x - e, 0, zc], [x + e, 0, zc], R, 'paintd'); }
    // The end shields, bolted round, and the gas coolers' covers at the four corners
    for (const s of [-1, 1]) {
      const xe = xm + s * (L2 + 0.05);
      d.rev([xe, 0, zc], [s, 0, 0], [[0, R], [0.07, R], [0.07, R * 0.93], [0.3, R * 0.62], [0.36, R * 0.36], [0.5, R * 0.3], [0.5, 0]], 'paintd', 48);
      boltCircle(g, [xe + s * 0.07, 0, zc], R * 0.965, 40, [s, 0, 0], 0.022);
      // (short of the terminal box at the bus's end), each pair joined over the barrel
      const xk = s < 0 ? x0 + 0.5 : tb.x - tb.l / 2 - 0.55, zq = zc + R * 0.78, arc = Array.from({ length: 9 }, (_, i) => { const v = Math.PI * (0.71 - 0.42 * i / 8); return [(R + 0.12) * Math.cos(v), zc + (R + 0.12) * Math.sin(v)]; });
      for (const t of [-1, 1]) { const y = t * w * 0.62; g.cyl(xk, y, zq - 0.35, 0.3, 0.62, 'paint'); d.cyl(xk, y, zq + 0.27, 0.35, 0.05, 'paint'); boltCircle(g, [xk, y, zq + 0.32], 0.315, 12, UP, 0.013); }
      for (const v of [-0.1, 0.1]) d.tube(arc.map(q => [xk + v, ...q]), 0.045, 'galv');
      pipes.push([xk, w * 0.62 + 0.3, zq - 0.2]);
      g.box(xm, s * (w - 0.12), zf, M.Lb - 0.4, 0.5, M.hs - 0.35, 'paintd');
      d.box(xm, s * (w + 0.08), zf, M.Lb - 0.3, 0.34, 0.05, 'steelw');
      bolts(g, Array.from({ length: 8 }, (_, i) => [x0 + 0.5 + (M.Lb - 1) * i / 7, s * (w + 0.19), zf + 0.05]), UP, 0.03);
    }
  } else {
    const c = M.two ? Math.min(0.6, w * 0.32) : M.tall ? 0.03 : Math.min(0.35, w * 0.2);
    const shape = e => [[-w - e, 0], [w + e, 0], [w + e, M.Hf - c], [w - c, M.Hf + e], [-w + c, M.Hf + e], [-w - e, M.Hf - c]];
    const n = Math.max(3, Math.round(M.Lb / 0.95)), at = i => x0 + M.Lb * i / n;
    flat(g.box(xm, 0, zf, M.Lb, M.W, M.Hf, 'tank'));
    d.box(xm, 0, zf + 0.1, M.Lb - 0.1, M.W - 0.3, M.Hf - c - 0.05, 'paintd');           // (what stops the walk)
    sec(shape(0), x0, M.Lb, 'paintd');
    for (let i = 0; i <= n; i++) { const t = i === 0 || i === n ? 0.05 : 0.025; sec(shape(0.05), i === n ? x1 - t : i ? at(i) - t / 2 : x0, t, 'paintd'); }
    const R = Math.min(w * 0.86, M.hs - 0.06, M.Hf - M.hs - 0.02), k = Math.max(3, Math.round(M.Lb / 1.1));
    for (const s of [-1, 1]) {
      // The cover over the windings' ends, round the shaft
      d.rev([xm + s * L2, 0, zs], [s, 0, 0], M.hood && !M.tall ? [[0, R], [0.1, R], [0.26, R * 0.84], [0.32, R * 0.42], [0.32, 0]] : [[0, R], [0.1, R], [0.1, R * 0.52], [0.2, R * 0.46], [0.2, 0]], 'paintd', 44);
      boltCircle(g, [xm + s * (L2 + 0.1), 0, zs], R * 0.95, 24, [s, 0, 0], 0.016);
      // Its feet on the sole plates, held down to the block, and the inspection covers (the nameplate has the last bay on -y)
      d.box(xm, s * (w + 0.14), zf, M.Lb, 0.34, 0.06, 'steelw');
      bolts(g, Array.from({ length: k }, (_, i) => [x0 + 0.35 + (M.Lb - 0.7) * i / (k - 1), s * (w + 0.18), zf + 0.06]), UP, 0.035);
      if (!M.two || P.cool === 'air') for (let i = 0; i < n; i++) if (s > 0 || i < n - 1 && Math.abs((at(i) + at(i + 1)) / 2 - neutralAt(O).x) > 0.9) d.box((at(i) + at(i + 1)) / 2, s * (w + 0.012), zf + M.Hf * 0.28, M.Lb / n * 0.55, 0.025, M.Hf * 0.3, 'paint');
    }
  }
  /* Coolers. Over a salient pole machine a housing with the water boxes of its coolers on +y; inside a two
     pole one's frame, their covers on its +y side. Open air comes in and goes out by ducts (filters()). */
  if (M.hood) {
    const hx1 = tb.x - tb.l / 2 - 0.25, hx0 = x0 + (M.tall ? 0 : 0.12), hw = M.W * (M.tall ? 1 : 0.84), k = M.tall ? 0.03 : 0.2, z0 = zf + M.Hf, hh = M.H - M.Hf, hl = hx1 - hx0, hm = (hx0 + hx1) / 2;
    flat(g.box(hm, 0, z0, hl, hw, hh, 'cab'));
    lie(d.ext([hx0, 0, z0], X, hl, [[-hw / 2, 0], [hw / 2, 0], [hw / 2, hh - k], [hw / 2 - k, hh], [-hw / 2 + k, hh], [-hw / 2, hh - k]], M.tall ? 'paintd' : 'paint', { u: Y, flat: true }));
    const n = P.cool === 'air' ? 0 : hl > 3.2 ? 3 : 2;
    for (let i = 0; i < n; i++) {
      const x = hx0 + hl * (i + 0.5) / n, bw = hl / n * 0.72, bh = Math.max(0.4, hh - 0.5), zq = z0 + (hh - 0.2 - bh) * 0.6;
      d.box(x, hw / 2 + 0.11, zq, bw, 0.24, bh, M.tall ? 'paint' : 'paintd');                       // a cooler's water box
      bolts(g, [-1, 1].flatMap(s => [0.1, 0.5, 0.9].map(f => [x + s * (bw / 2 - 0.05), hw / 2 + 0.23, zq + bh * f])), Y, 0.013);
      pipes.push([x, hw / 2 + 0.23, zq + 0.12]);
    }
    hatch(g, [hm, -hw / 2, z0 + 0.12], [0, -1, 0], hl * 0.45, hh - 0.5);
    if (M.tall) ladder(d, hx0 - 0.3, -w * 0.66, zf, z0 + hh, hx0);
    for (const s of [-1, 1]) for (const f of [0.15, 0.85]) d.ext([hx0 + hl * f - 0.015, s * hw * 0.32, z0 + hh - 0.01], X, 0.03, [[-0.09, 0], [0.09, 0], [0.05, 0.16], [-0.05, 0.16]], 'galv', { u: Y });
  } else if (!M.h2 && P.cool !== 'air') {
    for (const f of [-0.3, 0.3]) {
      const x = xm + f * M.Lb, bw = M.Lb * 0.24, bh = M.Hf * 0.4;
      d.box(x, w + 0.11, zf + 0.3, bw, 0.2, bh, 'paint');
      bolts(g, [-1, 1].flatMap(s => [0.08, 0.5, 0.92].map(v => [x + s * (bw / 2 - 0.05), w + 0.21, zf + 0.3 + bh * v])), Y, 0.013);
      pipes.push([x, w + 0.21, zf + 0.45]);
    }
  }
  // The line terminals' box on the frame, under the bus
  const low = M.h2 ? 0.25 : 0;
  g.box(tb.x, 0, tb.z - low, tb.l, tb.w, tb.h + low, 'paint');
  if (low) for (const s of [-1, 1]) for (const t of [-1, 1]) { const y = t * Math.min(w * 0.85, tb.w / 2 - 0.1); steel(d, [tb.x + s * 0.6, y, zf + M.hs + w * 0.3], [tb.x + s * 0.6, y, tb.z - low], heb(0.1), X, 'paintd'); }
  for (const s of [-1, 1]) hatch(g, [tb.x, s * tb.w / 2, tb.z + 0.1], [0, s, 0], tb.l - 0.3, tb.h - 0.2);
  // The shaft, and its bearings on their pedestals outboard of the frame
  const pl = (M.L - M.Lb) / 2;
  g.cylAx([O.xe - 0.4, 0, zs], [xm + M.L / 2 + 0.05, 0, zs], rs, 'steelw');
  for (const s of [-1, 1]) bearing(g, d, xm + s * (L2 + pl * 0.66), zf, zs, pl * 0.42, Math.min(2, M.W * 0.4), rs);
  // The neutral's leads out of the frame's -y side to the star point's cubicle, its earthing transformer inside
  const nc = neutralAt(O), nz = Math.min(FL + nc.h - 0.75, zf + M.Hf * 0.5);
  g.box(nc.x, nc.y, FL, nc.l, nc.d, nc.h, 'cab');
  hatch(g, [nc.x, nc.y - nc.d / 2, FL + 0.08], [0, -1, 0], nc.l * 0.8, nc.h - 0.2);
  g.box(nc.x, (nc.y + nc.d / 2 - w) / 2, nz, 0.8, -nc.y - nc.d / 2 - w + 0.1, 0.55, 'paint');
  // The nameplate, and the frame earthed at two corners
  ratingPlate(g, [x1 - M.Lb / 8, -w - (M.h2 ? 0.132 : 0.002), zf + (M.h2 ? Math.max(0.55, Math.min(1.45, M.hs - 0.75)) : Math.min(1.45, M.Hf * 0.72))], [0, -1, 0], 0.4, 0.5);
  for (const [s, t] of [[-1, -1], [1, 1]]) {
    const x = xm + s * (L2 - 0.2), y = t * (w + 0.36);
    d.box(x, t * (w + 0.18), zf + 0.09, 0.05, 0.4, 0.03, 'brass');
    d.tube([[x, y, zf + 0.1], [x, t * (w + 0.47), zf + 0.02], [x, t * (w + 0.47), -0.5]], 0.012, 'cu').earthTail = true;
  }
  O.pipes = pipes;

  /* The other end: the slip rings and brushes in their housing, and past it the pony motor where there is one */
  const ex = O.xe - 0.75, eh = Math.max(1.0, rs * 5), ew = Math.max(1.0, M.W * 0.36);
  g.box(ex, 0, zf, 1.2, ew * 0.9, zs - eh / 2 - zf, 'conc');
  g.box(ex, 0, zs - eh / 2, 1.2, ew, eh, 'cab');
  for (const s of [-1, 1]) { hatch(g, [ex - 0.1, s * ew / 2, zs - eh / 2 + 0.08], [0, s, 0], 0.7, eh - 0.2); d.box(ex + 0.42, s * (ew / 2 + 0.01), zs - 0.1, 0.16, 0.02, 0.22, 'glass'); }
  for (const v of [0.34, 0.5]) d.tube([[ex + v, -ew / 2 - 0.07, zf], [ex + v, -ew / 2 - 0.07, zs - eh / 2 + 0.08], [ex + v, -ew / 2 + 0.02, zs - eh / 2 + 0.08]], 0.035, 'galv');   // the excitation's cables
  louvre(d, 'y', -1, ex - 0.6, -ew * 0.35, ew * 0.35, zs + eh * 0.12, eh * 0.3);
  if (P.start === 'pony') {
    const px = ex - 0.6 - 0.45 - 0.75, R = r2(clamp(0.3 * Math.pow(P.mvar / 50, 0.25), 0.26, 0.5)), fin = [];
    guard(d, ex - 0.6, px + 0.72, zs, Math.max(0.16, R * 0.5), zf);
    g.cylAx([px - 0.7, 0, zs], [ex - 0.55, 0, zs], 0.06, 'steelw');
    flat(g.cylAx([px - 0.62, 0, zs], [px + 0.62, 0, zs], R, 'tank'));
    d.cylAx([px - 0.62, 0, zs], [px + 0.62, 0, zs], R - 0.03, 'indO');
    for (let i = 0; i < 32; i++) { const t = i * Math.PI / 16; for (const [k, a] of [[R - 0.04, -0.07], [R, -0.03], [R, 0.03], [R - 0.04, 0.07]]) fin.push([k * Math.cos(t + a), k * Math.sin(t + a)]); }
    lie(d.ext([px - 0.5, 0, zs], X, 1.0, fin, 'indO', { u: Y, flat: true }));
    for (const s of [-1, 1]) d.rev([px + s * 0.6, 0, zs], [s, 0, 0], [[0, R + 0.01], [0.05, R + 0.01], [0.12, R * 0.7], [0.12, 0]], 'indO', 28);
    d.box(px, R + 0.08, zs - 0.12, 0.42, 0.24, 0.3, 'cab');
    g.box(px, 0, zf, 1.3, R * 2 + 0.2, zs - R - 0.02 - zf, 'steel');
    for (const s of [-1, 1]) d.box(px, s * (R - 0.03), zs - R - 0.02, 1.1, 0.12, 0.3, 'paintd');
  }
}
// A caged ladder up the end of a tall housing, xw its face, to the coolers on the roof
function ladder(d, x, y, z0, z1, xw) {
  for (const s of [-1, 1]) d.cylAx([x, y + s * 0.22, z0], [x, y + s * 0.22, z1 + 1.0], 0.022, 'galv');
  for (let z = z0 + 0.3; z <= z1; z += 0.3) d.cylAx([x, y - 0.22, z], [x, y + 0.22, z], 0.011, 'galv');
  for (let z = z0 + 0.6, n = Math.ceil((z1 - z0 - 0.8) / 2), k = 0; k <= n; k++) for (const s of [-1, 1]) d.box((x + xw) / 2, y + s * 0.22, z + (z1 - z0 - 0.8) * k / n, xw - x + 0.02, 0.04, 0.01, 'galv');
  const arc = Array.from({ length: 11 }, (_, i) => { const t = Math.PI * (0.5 + i / 10); return [x + 0.7 * Math.cos(t), y + 0.36 * Math.sin(t)]; }), hoops = Math.max(1, Math.round((z1 + 0.9 - z0 - 2.3) / 0.9));
  for (let i = 0; i <= hoops; i++) { const z = z0 + 2.3 + (z1 + 0.9 - z0 - 2.3) * i / hoops; d.tube([[x, y + 0.22, z], ...arc.map(p => [...p, z]), [x, y - 0.22, z]], 0.012, 'galv'); }
  for (const i of [2, 5, 8]) d.cylAx([...arc[i], z0 + 2.3], [...arc[i], z1 + 0.9], 0.01, 'galv');
}
// A bearing pedestal: a tapered steel box, the round housing across its top, split at the shaft, its thermometer
const seat = (zb, zs, rs) => zs - zb > 2.2 ? r2(zs - rs * 1.9 - 0.45) : zb;      // a high shaft's bearings stand on concrete
function bearing(g, d, x, zf, zs, l, w, rs) {
  const r = rs * 1.9, zb = seat(zf, zs, rs), h = zs - zb;
  if (zb > zf) g.box(x, 0, zf, l + 0.3, w + 0.5, zb - zf, 'conc');
  flat(g.box(x, 0, zb, l, w, h, 'tank'));
  d.box(x, 0, zb, l + 0.14, w + 0.2, 0.05, 'steelw');
  lie(d.ext([x - l / 2, 0, zb + 0.05], X, l, [[-w / 2, 0], [w / 2, 0], [r, h - 0.05], [-r, h - 0.05]], 'paintd', { u: Y, flat: true }));
  g.cylAx([x - l / 2 - 0.03, 0, zs], [x + l / 2 + 0.03, 0, zs], r, 'paintd');
  for (const s of [-1, 1]) { d.cylAx([x + s * (l / 2 + 0.03), 0, zs], [x + s * (l / 2 + 0.07), 0, zs], r * 0.8, 'steelw'); d.box(x, s * (r + 0.03), zs - 0.03, l * 0.8, 0.08, 0.06, 'paintd'); }
  bolts(g, [-1, 1].flatMap(s => [-1, 1].map(t => [x + t * l * 0.28, s * (r + 0.035), zs + 0.03])), UP, 0.02);
  bolts(g, [-1, 1].flatMap(s => [-1, 1].map(t => [x + t * l * 0.35, s * (w / 2 + 0.05), zb + 0.05])), UP, 0.024);
  d.cylAx([x, -r * 0.85, zs + r * 0.45], [x, -r, zs + r * 0.45], 0.03, 'steelw');
  dial(g, [x, -r - 0.005, zs + r * 0.45], [0, -1, 0], 0.05);
}
// The guard over a coupling between two shaft ends: a yellow half barrel on its two sides
function guard(d, a, b, zs, r, zf) {
  const l = Math.abs(a - b) - 0.04, x = Math.min(a, b) + 0.02, arc = k => Array.from({ length: 13 }, (_, i) => [k * Math.cos(Math.PI * i / 12), k * Math.sin(Math.PI * i / 12)]);
  lie(d.ext([x, 0, zs], X, l, [...arc(r), ...arc(r - 0.012).reverse()], 'warn', { u: Y }));
  for (const s of [-1, 1]) d.box(x + l / 2, s * (r - 0.006), zf, l, 0.012, zs - zf, 'warn');
}

/* ---- The flywheel: a round ribbed casing on its skid between two bearings, split at the shaft --- */
function flywheel(g, O, P) {
  const d = new Detail(g), { F, xf, zs } = O, two = O.M.two, zb = FL + 0.1, rs = O.M.rs, x0 = xf - F.lc / 2, x1 = xf + F.lc / 2, R = F.rc;
  flat(g.cylAx([x0, 0, zs], [x1, 0, zs], R, 'tank'));
  d.rev([x0, 0, zs], X, [[0, 0.3], [0, R * 0.96], [0.05, R], [F.lc - 0.05, R], [F.lc, R * 0.96], [F.lc, 0.3]], 'paint', 56);
  const ribs = Math.max(2, Math.round(F.lc / 0.55));
  for (let i = 0; i <= ribs; i++) d.rev([x0 + 0.04 + (F.lc - 0.12) * i / ribs, 0, zs], X, [[0, R - 0.02], [0, R + 0.06], [0.04, R + 0.06], [0.04, R - 0.02]], 'paint', 56);
  for (const s of [-1, 1]) {
    // Radial stiffeners and the bolted cover round the shaft on each end, the split flange along each side
    const x = s < 0 ? x0 : x1;
    for (let i = 0; i < 8; i++) { const t = (i + 0.5) * Math.PI / 4, c = Math.cos(t), k = Math.sin(t); d.ext([x, c * R * 0.3, zs + k * R * 0.3], [0, c, k], R * 0.63, [[0, -0.012], [0.06, -0.012], [0.06, 0.012], [0, 0.012]], 'paint', { u: [s, 0, 0] }); }
    d.rev([x, 0, zs], [s, 0, 0], [[-0.02, 0.42], [0.07, 0.42], [0.07, 0.22], [0.12, 0.22], [0.12, 0]], 'paintd', 32);
    boltCircle(g, [x + s * 0.07, 0, zs], 0.36, 16, [s, 0, 0], 0.016);
    d.box(xf, s * (R + 0.07), zs - 0.035, F.lc, 0.16, 0.07, 'paint');
    const n = Math.max(3, Math.round(F.lc / 0.22));
    bolts(g, Array.from({ length: n }, (_, i) => [x0 + 0.1 + (F.lc - 0.2) * i / (n - 1), s * (R + 0.11), zs + 0.035]), UP, 0.02);
  }
  const yb = R * 0.72;
  if (two) {
    // The deep box skid it is delivered on, with the casing let into it and the bearings on its two ends
    const zt = r2(zs - Math.max(0.55, R * 0.45)), sw = r2(2 * R * 0.94), hk = zt - zb, n = Math.max(2, Math.round((F.L - 1.8) / 0.85));
    g.box(xf, 0, zb, F.L, sw, hk, 'paint');
    d.box(xf, 0, zt - 0.05, F.L + 0.1, sw + 0.1, 0.05, 'paint'); d.box(xf, 0, zb, F.L + 0.1, sw + 0.16, 0.05, 'paint');
    for (const s of [-1, 1]) {
      const y = s * sw / 2;
      for (let i = 0; i < n; i++) d.box(xf + (F.L - 1.8) * ((i + 0.5) / n - 0.5), y, zb + 0.16, 0.5, 0.02, Math.min(0.26, hk * 0.3), 'rubber');
      for (const t of [-1, 1]) d.cylAx([xf + t * (F.L / 2 - 0.45), y - s * 0.02, zb + hk * 0.52], [xf + t * (F.L / 2 - 0.45), y + s * 0.03, zb + hk * 0.52], Math.min(0.32, hk * 0.32), 'paint');
      bolts(g, Array.from({ length: n + 1 }, (_, i) => [xf + (F.L - 0.4) * (i / n - 0.5), y + s * 0.05, zb + 0.05]), UP, 0.024);
      // The seal round the shaft at each end of the casing
      d.rev([s < 0 ? x0 : x1, 0, zs], [s, 0, 0], [[0.1, 0], [0.1, rs + 0.16], [0.42, rs + 0.1], [0.42, 0]], 'paint', 28);
      bearing(g, d, xf + s * F.xb, zt, zs, 0.55, Math.min(1.4, R), rs);
    }
  } else {
    // Two beams, and the plates on them that carry the casing
    const hb = zs - Math.sqrt(R * R - yb * yb) - zb;
    for (const s of [-1, 1]) {
      d.box(xf, s * yb, zb, F.L + 0.1, 0.26, 0.03, 'steelw');
      flat(g.box(xf, s * yb, zb, F.L, 0.2, 0.2, 'steel'));
      steel(d, [xf - F.L / 2, s * yb, zb + 0.1], [xf + F.L / 2, s * yb, zb + 0.1], heb(0.2), UP, 'paintd');
      for (const f of [-0.42, 0.42]) d.box(xf + f * F.lc, s * yb, zb + 0.18, 0.04, 0.5, hb - 0.08, 'paint');
      bolts(g, [-1, 1].map(t => [xf + t * F.L / 2, s * (yb + 0.115), zb + 0.03]), UP, 0.03);
      bearing(g, d, xf + s * F.xb, zb, zs, clamp((F.L - F.lc) * 0.18, 0.35, 0.7), Math.min(1.5, R * 0.9), rs);
    }
  }
  // Its shaft, and the coupling to the machine in its guard
  const m1 = O.xm + O.M.L / 2, a = xf - F.L / 2;
  const far = two ? xf + F.xb + 0.42 : xf + F.L / 2;
  g.cylAx([m1 - 0.1, 0, zs], [far, 0, zs], rs, 'steelw');
  d.cylAx([far - 0.1, 0, zs], [far + 0.06, 0, zs], rs + 0.05, 'paint');      // the free end's cover
  d.rev([(m1 + a) / 2 - 0.13, 0, zs], X, [[0, rs], [0, 0.3], [0.12, 0.3], [0.12, 0.27], [0.14, 0.27], [0.14, 0.3], [0.26, 0.3], [0.26, rs]], 'steelw', 28);
  guard(d, a + 0.04, m1 + 0.02, zs, 0.38, FL + O.hb);
  // At 3000 rev/min the pump that keeps the casing evacuated; slower ones turn in air, with vents
  if (two) {
    const y = R + 0.85, x = xf - 0.15;
    g.box(xf, y, FL, 0.95, 0.55, 0.12, 'steelw');
    g.box(x, y, FL + 0.12, 0.42, 0.34, 0.4, 'paintd'); d.cylAx([x + 0.21, y, FL + 0.32], [x + 0.6, y, FL + 0.32], 0.13, 'indO');
    d.tube(roundedRun([[x, y, FL + 0.5], [x, y, zs + 0.3], [x, R * 0.9, zs + 0.3]], 0.12), 0.04, 'galv');
    dial(g, [x, y - 0.175, FL + 0.38], [0, -1, 0], 0.05);
  } else for (const s of [-1, 1]) { d.cyl(xf, s * R * 0.4, zs + R * 0.88, 0.14, R * 0.12 + 0.2, 'paint'); d.cyl(xf, s * R * 0.4, zs + R + 0.18, 0.2, 0.05, 'paintd'); }
  const ye = -Math.max(R + 0.25, yb + 0.35);
  d.tube([[xf - F.L / 2 + 0.2, -yb - 0.1, zb + 0.14], [xf - F.L / 2 + 0.2, ye, zb + 0.04], [xf - F.L / 2 + 0.2, ye, -0.5]], 0.012, 'cu').earthTail = true;
}

/* ---- Lube oil, water pumps and their pipes ------------------------------------------------------ */
function auxiliaries(g, O, P) {
  const d = new Detail(g), { M, F, xm } = O, w = M.W / 2, k = clamp(Math.pow(P.mvar / 125, 0.3), 0.7, 1.4), zf = FL + O.hb;
  /* The lube and jacking oil skid on the rooms' side, in its drip tray: the tank with two pumps and the
     emergency one on it, twin filters and the plate cooler */
  const l = r2(2.6 * k), dp = r2(1.25 * k), h = r2(0.95 * k), nc = neutralAt(O), x = r2(Math.max(xm + M.Lb * 0.36, nc.x + nc.l / 2 + 0.4 + l / 2)), y = -(O.reach + 0.5 + dp / 2), zt = FL + 0.12 + h;
  g.box(x, y, FL, l + 0.3, dp + 0.3, 0.12, 'kerb');
  g.box(x, y, FL + 0.12, l, dp, h, 'tank');
  d.box(x, y, zt, l + 0.06, dp + 0.06, 0.02, 'steelw');
  for (let i = 0; i < 3; i++) {
    const px = x - l * 0.36 + i * l * 0.17, py = y - dp * 0.2, m = i < 2 ? 'indO' : 'paintd';
    d.cyl(px, py, zt + 0.02, 0.15, 0.04, 'steelw'); d.cyl(px, py, zt + 0.06, 0.06, 0.12, 'paintd');
    d.rev([px, py, zt + 0.18], UP, [[0, 0], [0, 0.13], [0.36, 0.13], [0.37, 0.14], [0.46, 0.12], [0.47, 0]], m, 20);
    d.box(px, py - 0.15, zt + 0.32, 0.12, 0.08, 0.12, 'cab');
    d.tube(roundedRun([[px, py + 0.04, zt + 0.1], [px, y + dp * 0.14, zt + 0.1], [px, y + dp * 0.14, zt + 0.3], [x + l * 0.2, y + dp * 0.14, zt + 0.3]], 0.05), 0.035, 'steelw');
  }
  for (const s of [-1, 1]) { const px = x + l * 0.2 + s * 0.13; d.cyl(px, y + dp * 0.1, zt + 0.02, 0.1, 0.55, 'paint'); d.cyl(px, y + dp * 0.1, zt + 0.57, 0.12, 0.05, 'steelw'); }
  d.box(x + l * 0.4, y - dp * 0.05, zt + 0.02, 0.24, 0.5 * k, 0.75, 'paintd');
  dial(g, [x + l * 0.05, y - dp / 2 - 0.01, FL + 0.12 + h * 0.6], [0, -1, 0], 0.06);
  d.box(x - l * 0.3, y - dp / 2 - 0.008, FL + 0.3, 0.05, 0.016, h * 0.6, 'glass');       // its level glass
  // Oil out to every bearing and back, along the block's edge
  const pl = (M.L - M.Lb) / 2, ends = [-1, 1].map(s => [xm + s * (M.Lb / 2 + pl * 0.66), seat(zf, O.zs, M.rs), Math.min(2, M.W * 0.4)]).concat(F ? [-1, 1].map(s => [O.xf + s * F.xb, M.two ? r2(O.zs - Math.max(0.55, F.rc * 0.45)) : seat(FL + 0.1, O.zs, M.rs), M.two ? Math.min(1.4, F.rc) : Math.min(1.5, F.rc * 0.9)]) : []);
  const a = Math.min(...ends.map(e => e[0]), x) - 0.2, b = Math.max(...ends.map(e => e[0]), x + l * 0.3) + 0.2;
  for (const [i, r] of [[0, 0.045], [1, 0.07]]) {
    const yp = -(O.reach + i * 0.2), zp = FL + 0.13, xs = x + l * 0.12 + i * 0.3, zs = zt - 0.15 - i * 0.2;
    d.cylAx([a, yp, zp], [b, yp, zp], r, 'steelw');
    for (let q = a + 0.4; q < b; q += 2) d.box(q, yp, FL, 0.06, r * 2.4, zp - r - FL + 0.01, 'galv');
    d.tube(roundedRun([[xs, yp, zp], [xs, yp, zs], [xs, y + dp / 2 - 0.02, zs]], 0.08), r, 'steelw');
    for (const [e, zb, wd] of ends) d.tube(roundedRun([[e + (i - 0.5) * 0.2, yp, zp], [e + (i - 0.5) * 0.2, yp, zb + 0.24 + i * 0.16], [e + (i - 0.5) * 0.2, -wd / 2 + 0.1, zb + 0.24 + i * 0.16]], 0.08), r * 0.7, 'steelw');
  }
  if (P.cool === 'air') return;
  /* The cooling water, along the coolers' wall: two pumps draw it in from the dry coolers and send it overhead
     to the machine's coolers; it comes back beside that and down the wall */
  const R = r2(0.09 * k), ye = O.yb + 0.3, top = O.pipes, zh = Math.min(...top.map(p => p[2])), xs = top.map(p => p[0]), low = zh < FL + 2.3;
  const wy = O.yb - TW - 0.62, wx = clearOf(O, xs.reduce((q, v) => q + v, 0) / xs.length - 0.2, 1.65) - 0.2, zs = FL + 0.44, zo = FL + 1.1, zr = FL + 0.9, up = wx + 1.05, xr = wx + 1.5;
  g.box(wx, wy, FL, 2.3, 0.8, 0.12, 'steelw');
  for (const px of [wx - 0.65, wx + 0.45]) {
    d.rev([px - 0.1, wy, zs], X, [[0, 0], [0, 0.17], [0.05, 0.2], [0.15, 0.2], [0.2, 0.17], [0.2, 0]], 'phB', 24);
    d.cylAx([px + 0.1, wy, zs], [px + 0.5, wy, zs], 0.13, 'phB');
    d.box(px + 0.12, wy, FL + 0.12, 0.72, 0.34, 0.2, 'steelw');
    d.cyl(px, wy, zs + 0.16, R * 0.8, zo - zs - 0.16, 'galv');
    d.tube(roundedRun([[px - 0.08, wy, zs], [px - 0.25, wy, zs], [px - 0.25, wy + 0.34, zs]], 0.1), R * 0.8, 'galv');
    d.cylAx([px, wy - R - 0.14, zo - 0.28], [px, wy, zo - 0.28], 0.015, 'steelw');
    d.ringAx([px, wy - R - 0.14, zo - 0.28], Y, 0.08, 0.011, 'valve', [6, 20]);
    for (const [u, v] of [[0.08, 0], [0, 0.08]]) d.cylAx([px - u, wy - R - 0.14, zo - 0.28 - v], [px + u, wy - R - 0.14, zo - 0.28 + v], 0.006, 'valve');
  }
  d.cylAx([wx - 0.95, wy + 0.34, zs], [wx + 0.25, wy + 0.34, zs], R, 'galv');
  d.cylAx([wx - 0.9, wy + 0.34, zs], [wx - 0.9, ye, zs], R, 'galv');
  d.rev([wx - 0.98, wy - 0.18, FL + 0.12], UP, [[0, 0], [0, 0.1], [0.1, 0.1], [0.14, 0.17], [0.6, 0.17], [0.68, 0.1], [0.69, 0]], 'valve', 24);   // the expansion vessel
  const yh = top[0][1] + 0.3;
  for (const [i, x] of [up, xr].entries()) {
    const z = zh + i * 0.32, y = yh + (low ? i * 0.3 : 0), zx = low ? FL + 2.4 + i * 0.32 : z;
    d.cylAx([Math.min(...xs, x) - 0.1, y, z], [Math.max(...xs, x) + 0.1, y, z], R, 'galv');
    for (const p of top) { d.cylAx([p[0], p[1] - 0.05, z], [p[0], y, z], R * 0.7, 'galv'); d.cylAx([p[0], p[1], z], [p[0], p[1] + 0.03, z], R * 0.7 + 0.05, 'galv'); }
    d.tube(roundedRun([[x, y, z], ...(low ? [[x, y, zx]] : []), [x, wy, zx], ...(i ? [[x, wy, zr], [x, ye, zr]] : [[x, wy, zo], [wx - 0.75, wy, zo]])], 0.12), R, 'galv');
  }
  O.water = { x: [xr, wx - 0.9], z: [zr, zs], R };
  if (O.hall) for (const i of [0, 1]) d.cylAx([O.water.x[i], O.yb - 0.02, O.water.z[i]], [O.water.x[i], O.yb + 0.03, O.water.z[i]], R + 0.07, 'alu');
}

/* ---- The machine hall --------------------------------------------------------------------------- */
/* A clad wall along ax: ribbed sheet outside, a flat liner inside, from z0 to z1, its outer face at c looking
   the way s says; ops the openings { a, b, sill, head }. The drawings keep plain pieces. */
function cladding(g, ax, c, s, a, b, z0, z1, ops = [], m = 'paintd') {
  const d = new Detail(g), x = ax === 'x', P = 0.3;
  const box = (G, u, v, z, l, t, h, mat) => x ? G.box(u, v, z, l, t, h, mat) : G.box(v, u, z, t, l, h, mat);
  const bit = (u0, u1, zA, zB, over) => {
    if (u1 - u0 < 0.02 || zB - zA < 0.02) return;
    const q = flat(box(g, (u0 + u1) / 2, c - s * TW / 2, zA, u1 - u0, TW, zB - zA, m)), low = c - s * 0.035, inn = c - s * 0.09, pg = [[u0, inn], [u0, low]];
    if (over) q.noPlan = 1;
    box(d, (u0 + u1) / 2, c - s * (TW - 0.015), zA, u1 - u0, 0.03, zB - zA, 'paint');
    // The sheet's outline in plan, its ribs outward, drawn up the wall (its y across the wall: up x u)
    for (let i = Math.ceil((u0 + 0.1 - a) / P); a + i * P + 0.1 < u1; i++) { const v = a + i * P; pg.push([v - 0.07, low], [v - 0.045, c], [v + 0.045, c], [v + 0.07, low]); }
    pg.push([u1, low], [u1, inn]);
    lie(d.ext([0, 0, zA], UP, zB - zA, x ? pg : pg.map(([p, q2]) => [p, -q2]), m, { u: x ? X : Y, flat: true }));
  };
  let u = a;
  for (const o of ops.slice().sort((p, q) => p.a - q.a)) {
    const lo = o.sill || z0;
    bit(u, o.a, z0, z1); bit(o.a, o.b, z0, lo); bit(o.a, o.b, o.head, z1, true);
    // Flashings round it
    for (const v of [o.a, o.b]) box(d, v, c - s * TW / 2, lo, 0.07, TW + 0.05, o.head - lo + 0.03, 'roof');
    box(d, (o.a + o.b) / 2, c - s * TW / 2, o.head - 0.02, o.b - o.a + 0.07, TW + 0.05, 0.07, 'roof');
    if (o.sill) box(d, (o.a + o.b) / 2, c - s * TW / 2, lo - 0.05, o.b - o.a + 0.07, TW + 0.09, 0.07, 'roof');
    fill(g, d, ax, c, s, o, box);
    u = o.b;
  }
  bit(u, b, z0, z1);
}
// What fills an opening: a personnel door, a roller door or a louvre
function fill(g, d, ax, c, s, o, box) {
  const w = o.b - o.a, m = (o.a + o.b) / 2, cc = c - s * TW / 2, z = o.sill || FL, h = o.head - z, N = ax === 'x' ? [0, s, 0] : [s, 0, 0];
  if (o.kind === 'louvre') {
    high(flat(box(g, m, cc, z, w, TW * 0.5, h, 'galv')));
    box(d, m, cc - s * 0.02, z, w, 0.03, h, 'fan');
    louvre(d, ax, s, c - s * 0.045, o.a + 0.03, o.b - 0.03, z + 0.03, h - 0.05);
    return;
  }
  if (o.kind === 'roller') {
    high(flat(box(g, m, cc, z, w, 0.05, h, 'door')));
    const n = Math.round(h / 0.12), pg = [[0, 0]];
    for (let i = 0; i < n; i++) pg.push([0.03, h * i / n], [0.045, h * (i + 0.4) / n], [0.03, h * (i + 0.9) / n]);
    strake(d, ax, s, cc, o.a, o.b, z, [...pg, [0.03, h], [0, h]], 'door');
    box(d, m, cc - s * 0.01, z, w, 0.03, h - 0.01, 'door');
    for (const v of [o.a + 0.06, o.b - 0.06]) box(d, v, cc - s * 0.02, z, 0.12, 0.1, h, 'galv');
    box(d, m, c - s * (TW + 0.32), o.head + 0.02, w + 0.3, 0.6, 0.6, 'galv');              // the drum's box, inside
    for (const v of [o.a - 0.25, o.b + 0.25]) box(d, v, c + s * 0.3, 0, 0.16, 0.16, 1.0, 'warn');
    return;
  }
  const n = o.leaves || 1, lw = w / n;
  for (let i = 0; i < n; i++) {
    const u = o.a + (i + 0.5) * lw, k = i || o.hinge === 'b' ? -1 : 1;
    box(g, u, cc, z, lw - 0.02, 0.05, h, 'door').noPlan = 1;
    box(d, u + k * (lw / 2 - 0.12), cc + s * 0.05, z + 1.0, 0.14, 0.05, 0.024, 'alu');
    box(d, u, cc + s * 0.03, z + 0.03, lw - 0.1, 0.012, 0.2, 'galv');
    for (const v of [0.22, h - 0.36]) box(d, u - k * (lw / 2 - 0.05), cc + s * 0.04, z + v, 0.05, 0.03, 0.14, 'galv');
  }
  swing(g, ax, cc, TW, { ...o, side: s }, FL);
  // A canopy and a lamp over it, what it says, and the threshold's slab
  box(d, m, c + s * 0.3, o.head + 0.14, w + 0.3, 0.64, 0.05, 'roof');
  box(d, m, c + s * 0.05, o.head + 0.3, 0.26, 0.12, 0.12, 'sign');
  const at = z + h * 0.78, u = o.a + lw / 2;
  placard(g, ax === 'x' ? [u, cc + s * 0.028, at] : [cc + s * 0.028, u, at], N, Math.min(0.45, lw - 0.25), 0.3, o.room ? 'room' : 'ear', o.room ? { room: o.room } : {});
  box(g, m, c + s * 0.35, 0, w + 0.4, 0.7, FL - 0.02, 'conc');
}
// A ribbed roof sheet l wide drawn down its slope from the point p at the ridge, `run` long
function sheeting(d, p, dir, u, run, l) {
  const n = Math.round(l / 0.33), pg = [];
  for (let i = 0; i < n; i++) { const x = -l / 2 + l * (i + 0.5) / n; pg.push([x - l / n / 2, 0], [x - 0.045, 0], [x - 0.02, 0.038], [x + 0.02, 0.038], [x + 0.045, 0]); }
  pg.push([l / 2, 0]);
  return lid(lie(d.ext(p, dir, run, [...pg, ...pg.slice().reverse().map(([a, b]) => [a, b - 0.06])], 'roof', { u, flat: true })));
}
const gutter = (d, xa, xb, y, z) => steel(d, [xa, y, z], [xb, y, z], strip([[-0.07, 0.07], [-0.07, -0.07], [0.07, -0.07], [0.07, 0.06]], 0.005), UP, 'paint');
const outlined = (g, pts) => Object.assign(g.tube(pts, 0.005, 'roof'), { only2d: true, noPlan: 1 });

function hall(g, O, P, labels) {
  const d = new Detail(g), { x0, x1, ya, yb, yc, H, W, L, zi, M } = O, r = tubeR(O), xm = (x0 + x1) / 2;
  // Openings: the rotor's roller door on the shaft line, a door out at both ends, louvres low on the coolers' side
  const rw = r2(clamp(M.W + 0.6, 3.6, W - 3.4)), rh = r2(Math.min(FL + O.hb + M.H + 0.3, H - 1.7)), ry = clamp(0, ya + rw / 2 + 0.7, yb - rw / 2 - 0.7);
  const dy = yb - (ry + rw / 2) > 2.2 ? ry + rw / 2 + 0.75 : ya + 0.35, dx = clearOf(O, x1 - 1.2, 0.5, x0 + 1, x1 - 0.7);
  const ends = [{ kind: 'roller', a: ry - rw / 2, b: ry + rw / 2, head: rh }, { kind: 'door', a: dy, b: dy + 1.0, head: FL + 2.1 }];
  const side = [{ kind: 'door', a: dx - 0.5, b: dx + 0.5, head: FL + 2.1, hinge: 'b' }];
  if (P.cool !== 'air') for (const f of [0.14, 0.3]) { const v = clearOf(O, x0 + L * f, 0.9); if (side.every(o => Math.abs((o.a + o.b) / 2 - v) > 2.2) && !(O.water.x[1] < v + 1.3 && O.water.x[0] > v - 1.3)) side.push({ kind: 'louvre', a: v - 0.9, b: v + 0.9, sill: FL + 1.0, head: FL + 2.6 }); }
  cladding(g, 'x', yb, 1, x0, x1, FL, H, side); cladding(g, 'x', ya, -1, x0, x1, ROOMH, H);
  // (under the rooms' roof the wall is plain)
  for (const [a, b] of [[x0, x0 + 0.3], [x1 - 0.3, x1]]) cladding(g, 'x', ya, -1, a, b, FL, ROOMH);
  g.box(xm, ya + TW / 2, FL, L - 0.6, TW, ROOMH - FL, 'paint');
  cladding(g, 'y', x0, -1, ya + TW, yb - TW, FL, H, ends); cladding(g, 'y', x1, 1, ya + TW, yb - TW, FL, H);
  for (const x of [x0, x1]) for (const y of [ya, yb]) d.box(x, y, FL, 0.16, 0.16, H - FL, 'roof');       // corner flashings

  /* The frames: columns and rafters, purlins between them, the gables over the eaves. The roof pitches 6
     degrees both ways from a ridge over the hall's middle. */
  const zr = y => H + (W / 2 - Math.abs(y - yc)) * PITCH, inn = TW + 0.17;
  for (const x of O.cols) for (const y of [ya + inn, yb - inn]) {
    flat(g.box(x, y, FL, 0.3, 0.3, H - FL, 'steel'));
    steel(d, [x, y, FL + 0.02], [x, y, H - 0.1], heb(0.3), Y, 'steel');
    d.box(x, y, FL, 0.46, 0.46, 0.03, 'steel'); anchors(g, x, y, FL + 0.03, 0.46);
    lid(steel(d, [x, y, zr(y) - 0.36], [x, yc, zr(yc) - 0.36], ipe(0.4), UP, 'steel'));
  }
  const og = 0.25, oh = 0.35, np = Math.max(2, Math.round(W / 2 / 1.7)), l = L + 2 * og, cos = Math.cos(Math.atan(PITCH)), sin = PITCH * cos;
  for (const s of [-1, 1]) for (let i = 0; i <= np; i++) { const y = yc + s * (0.15 + (W / 2 - 0.5) * i / np); lid(steel(d, [x0 + TW, y, zr(y) - 0.08], [x1 - TW, y, zr(y) - 0.08], upn(0.14), UP, 'galv')); }
  const ze = H - oh * PITCH;
  for (const s of [-1, 1]) {
    const yg = yc + s * (W / 2 + oh + 0.07), yw = s > 0 ? yb : ya;
    sheeting(d, [xm, yc, zr(yc) + 0.06], [0, s * cos, -sin], [-s, 0, 0], (W / 2 + oh) / cos, l);
    for (const x of [x0 - og, x1 + og]) lid(lie(steel(d, [x, yc, zr(yc) - 0.03], [x, yc + s * (W / 2 + oh), ze - 0.03], rrect(0.02, 0.24), UP, 'roof')));
    gutter(d, x0 - og, x1 + og, yg, ze - 0.08);
    lid(d.box(xm, yc + s * (W / 2 + oh / 2), ze - 0.05, l, oh, 0.015, 'paint'));
    // Downpipes at the corners: to the ground on the coolers' side, onto the rooms' roof on the other
    for (const x of [x0 + 0.4, x1 - 0.4]) d.tube(roundedRun([[x, yg, ze - 0.14], [x, yg, ze - 0.28], [x, yw + s * 0.07, ze - 0.7], [x, yw + s * 0.07, s > 0 ? 0.02 : ROOMH + 0.12]], 0.08), 0.05, 'paint');
  }
  lid(lie(d.ext([x0 - og, yc, zr(yc) + 0.11], X, l, strip([[-0.3, -0.3 * PITCH], [0, 0], [0.3, -0.3 * PITCH]], 0.004), 'roof', { u: Y })));
  for (const x of [x0, x1 - TW]) lie(d.ext([x, yc, H], X, TW, [[-W / 2, 0], [W / 2, 0], [0, W / 2 * PITCH]], 'paintd', { u: Y }));
  { // Its outline on the elevations
    const E = [[yc - W / 2 - oh, ze + 0.06], [yc, zr(yc) + 0.1], [yc + W / 2 + oh, ze + 0.06]];
    for (const x of [x0 - og, x1 + og]) outlined(g, E.map(p => [x, ...p]));
    for (const [y, z] of E) outlined(g, [[x0 - og, y, z - 0.02], [x1 + og, y, z - 0.02]]);   // (seen end on a line is a dot of 20 mm, which would stand up over the ridge)
  }
  for (const f of [0.22, 0.5, 0.78]) {   // extract cowls on the coolers' slope
    const x = x0 + L * f, y = yc + W * 0.14, z = zr(y) + 0.05;
    lid(g.box(x, y, z - 0.12, 0.95, 0.95, 0.42, 'paint')); lid(d.rev([x, y, z + 0.3], UP, [[0, 0], [0, 0.42], [0.26, 0.42], [0.26, 0.62], [0.3, 0.62], [0.44, 0.4], [0.5, 0]], 'galv', 28));
  }
  /* A travelling crane on brackets off the columns, parked at the rotor's end: runway beams and rails, two
     girders on their end carriages, the hoist */
  const zc = zi + r + 0.55, rail = [ya + inn + 0.45, yb - inn - 0.45], cx = x0 + 2.6, span = rail[1] - rail[0], ym = (rail[0] + rail[1]) / 2;
  for (const [i, y] of rail.entries()) {
    high(flat(g.box(xm, y, zc - 0.3, L - 0.5, 0.15, 0.3, 'steel')));
    steel(d, [x0 + TW + 0.05, y, zc - 0.15], [x1 - TW - 0.05, y, zc - 0.15], ipe(0.3), UP, 'warn');
    d.box(xm, y, zc, L - 0.5, 0.05, 0.05, 'steelw');
    for (const x of O.cols) d.box(x, y + (i ? 0.13 : -0.13), zc - 0.52, 0.16, 0.6, 0.22, 'steel');
    d.box(cx, y, zc + 0.05, 2.6, 0.2, 0.28, 'warn');
  }
  for (const s of [-1, 1]) { high(flat(g.box(cx + s * 0.75, ym, zc + 0.33, 0.3, span, 0.5, 'steel'))); lie(d.box(cx + s * 0.75, ym, zc + 0.33, 0.3, span, 0.5, 'warn')); }
  d.box(cx, ym + 1, zc + 0.83, 1.9, 1.1, 0.25, 'paintd'); d.cylAx([cx - 0.45, ym + 1, zc + 0.72], [cx + 0.45, ym + 1, zc + 0.72], 0.17, 'steelw');
  for (const s of [-1, 1]) d.cyl(cx + s * 0.12, ym + 1, zc - 0.7, 0.012, 1.4, 'steelw');
  d.box(cx, ym + 1, zc - 1.05, 0.4, 0.22, 0.38, 'warn'); d.ringAx([cx, ym + 1, zc - 1.18], X, 0.1, 0.028, 'steelw', [8, 20]);
  // Two of the frames' columns earthed to the grid outside
  riser(g, x0 - 0.01, ya + 0.6, 0.6, -1, 0); riser(g, x1 + 0.01, yb - 0.5, 0.6);
  labels.push({ text: 'Machine hall', at: [x0 + 2.6, ya + 1.6, FL] });
}

/* The electrical rooms along the hall's -y side under a lean-to roof: batteries, LV and DC, excitation with the
   starting converter, protection and control. Gives where its cables come in. */
const ROOMH = 4.3;
function rooms(g, O, labels) {
  const d = new Detail(g), { x0, x1, ya, a } = O, dp = a - 0.9, y0 = ya - dp, lo = r2(ROOMH - dp * 0.1), X0 = r2(x0 + 0.3), X1 = r2(x1 - 0.3), len = X1 - X0, xm = (X0 + X1) / 2;
  g.box(xm, (y0 + ya) / 2, 0, len, dp, FL, 'conc').onSlab = true;
  let x = X0;
  const cells = [['bat', 'Battery', 0.14], ['lv', 'LVAC and DC', 0.24], ['swgr', 'Excitation and starting', 0.38], ['relay', 'Relay and control', 0.24]].map(([id, text, f]) => { const w = len * f, c = { id, text, x0: x, x1: x + w, m: x + w / 2 }; x += w; return c; });
  const ops = cells.map(c => ({ kind: 'door', a: c.x0 + 0.55, b: c.x0 + (c.id === 'swgr' ? 2.35 : 1.55), leaves: c.id === 'swgr' ? 2 : 1, head: FL + 2.1, room: c.id })), big = cells[2];
  if (big.x1 - big.x0 > 4.8) ops.push({ kind: 'louvre', a: big.x1 - 2.0, b: big.x1 - 0.4, sill: FL + 0.5, head: FL + 1.7 });
  cladding(g, 'x', y0, -1, X0, X1, FL, lo, ops);
  cladding(g, 'y', X0, -1, y0 + TW, ya, FL, lo); cladding(g, 'y', X1, 1, y0 + TW, ya, FL, lo);
  for (const v of [X0, X1 - TW]) lie(d.ext([v, ya, lo], X, TW, [[0, 0], [0, ROOMH - lo], [-dp, 0]], 'paintd', { u: Y }));
  for (const c of cells.slice(1)) g.box(c.x0, (y0 + ya) / 2, FL, 0.12, dp - 2 * TW, lo - FL - 0.05, 'paint');
  // The roof falls 1 in 10 away from the hall into its own gutter
  const og = 0.2, oh = 0.25, sl = Math.hypot(1, 0.1), ze = lo - oh * 0.1, yg = y0 - oh - 0.07;
  sheeting(d, [xm, ya, ROOMH + 0.06], [0, -1, -0.1], X, (dp + oh) * sl, len + 2 * og);
  for (const v of [X0 - og, X1 + og]) lid(lie(steel(d, [v, ya, ROOMH - 0.02], [v, y0 - oh, ze - 0.02], rrect(0.02, 0.18), UP, 'roof')));
  gutter(d, X0 - og, X1 + og, yg, ze - 0.06);
  for (const v of [X0 + 0.25, X1 - 0.25]) d.tube(roundedRun([[v, yg, ze - 0.12], [v, yg, ze - 0.25], [v, y0 - 0.06, ze - 0.5], [v, y0 - 0.06, 0.02]], 0.07), 0.04, 'paint');
  const E = [[ya, ROOMH + 0.1], [y0 - oh, ze + 0.08]];
  for (const v of [X0 - og, X1 + og]) outlined(g, E.map(p => [v, ...p]));
  outlined(g, [[X0 - og, ...E[1]], [X1 + og, ...E[1]]]);
  // Panels in a row along the hall's wall, facing the aisle; the batteries on a rack of two tiers in their kerb
  for (const c of cells) {
    const w = c.x1 - c.x0 - 0.5, y = ya - 0.45;
    if (c.id === 'bat') {
      g.box(c.m, y, FL, w, 0.7, 0.1, 'kerb');
      flat(g.box(c.m, y, FL + 0.1, w - 0.1, 0.6, 1.0, 'batt'));
      for (const z of [0.15, 0.7]) { d.box(c.m, y, FL + z, w - 0.1, 0.6, 0.05, 'steelw'); d.box(c.m, y, FL + z + 0.05, w - 0.2, 0.5, 0.33, 'batt'); for (const s of [-1, 1]) d.box(c.m, y + s * 0.12, FL + z + 0.38, w - 0.3, 0.03, 0.012, 'cu'); }
      for (const s of [-1, 1]) for (const t of [-1, 1]) d.box(c.m + s * (w / 2 - 0.07), y + t * 0.28, FL + 0.1, 0.04, 0.04, 1.0, 'steelw');
    } else {
      const cw = c.id === 'swgr' ? 1.0 : 0.8, k = Math.max(1, Math.floor(w / cw));
      for (let i = 0; i < k; i++) panel(g, 'x', c.m + (i - (k - 1) / 2) * cw, y, cw, 0.6, c.id === 'swgr' ? 2.3 : 2.1, FL);
    }
    labels.push({ text: c.text, at: [c.m, y0 + 1.5, FL] });
  }
  return terminalBox(g, r2(X1 + 0.24), r2(y0 + dp * 0.35));
}
/* The terminal box for the yard's control cables and the station's LV supply: on a plinth against the wall,
   its door to +x, the cables up into its gland plate */
function terminalBox(g, x, y) {
  const d = new Detail(g);
  g.box(x + 0.04, y, 0, 0.6, 1.3, 0.2, 'conc');
  for (const s of [-1, 1]) d.box(x, y + s * 0.42, 0.2, 0.4, 0.06, 0.3, 'galv');
  g.box(x, y, 0.5, 0.42, 1.0, 1.4, 'cab');
  hatch(g, [x + 0.21, y, 0.55], X, 0.92, 1.28);
  d.box(x + 0.02, y, 1.9, 0.5, 1.08, 0.04, 'paint');
  placard(g, [x + 0.24, y, 1.55], X, 0.3, 0.1, 'label');
  for (let i = 0; i < 5; i++) { const v = y - 0.32 + i * 0.16; gland(g, x, v, 0.5, 0.024); d.cyl(x, v, 0.18, 0.022, 0.29, 'cable'); }
  riser(g, x + 0.1, y + 0.51, 0.75, 0, 1);
  return [r2(x + 0.55), y, 0];
}

/* ---- Outdoors: the electrical rooms in containers on piers -------------------------------------- */
function containers(g, O) {
  const len = O.x1 - O.x0, two = len > 14, L = r2(Math.min(12.19, two ? (len - 2) / 2 : len - 1)), y = O.ya - 2.4, x = O.x1 - 0.4 - L / 2;
  container(g, x, y, L, 3.0, 'relay');
  if (two) container(g, r2(x - L - 1.4), y, L, 3.0, 'lv');
  return terminalBox(g, r2(x + L / 2 + 0.24), y - 0.5);
}
function container(g, x, y, L, W, room) {
  const d = new Detail(g), z = 0.8, H = 3.1, n = Math.max(2, Math.round(L / 3)), xa = x - L / 2 + 0.1, xb = x + L / 2 - 0.1, zt = z - 0.15 + H;
  for (let i = 0; i <= n; i++) for (const s of [-1, 1]) { const px = x - L / 2 + 0.35 + (L - 0.7) * i / n, py = y + s * (W / 2 - 0.25); g.box(px, py, 0, 0.5, 0.5, 0.35, 'conc'); g.box(px, py, 0.35, 0.26, 0.26, z - 0.5, 'galv'); }
  flat(g.box(x, y, z - 0.15, L, W, H, 'cab'));
  d.box(x, y, z - 0.15, L, W, 0.16, 'steelw');
  d.box(x, y, z, L - 0.12, W - 0.12, H - 0.25, 'paint');
  // Its long sides corrugated, drawn round as one outline
  const k = Math.max(6, Math.round((L - 0.2) / 0.28)), p = (xb - xa) / k, side = s => {
    const q = [];
    for (let i = 0; i < k; i++) { const u = xa + i * p; q.push([u, s * (W / 2 - 0.005)], [u + p * 0.3, s * (W / 2 - 0.005)], [u + p * 0.42, s * (W / 2 - 0.04)], [u + p * 0.88, s * (W / 2 - 0.04)]); }
    return [...q, [xb, s * (W / 2 - 0.005)]];
  };
  lie(d.ext([0, y, z], UP, H - 0.25, [...side(-1), ...side(1).reverse()], 'paint', { u: X, flat: true }));
  for (const s of [-1, 1]) for (const t of [-1, 1]) d.box(x + s * (L / 2 - 0.08), y + t * (W / 2 - 0.08), z - 0.15, 0.16, 0.16, H - 0.05, 'paintd');
  d.box(x, y, zt - 0.12, L + 0.1, W + 0.1, 0.12, 'roof');
  // The door with its landing and steps on -y
  const dx = x + L / 2 - 1.2, yw = y - W / 2, zl = z - 0.05;
  d.box(dx, yw - 0.02, z + 0.02, 1.0, 0.05, 2.1, 'door'); d.box(dx - 0.38, yw - 0.07, z + 1.0, 0.14, 0.05, 0.024, 'alu');
  swing(g, 'x', yw, 0.02, { a: dx - 0.5, b: dx + 0.5, side: -1 }, z);
  placard(g, [dx, yw - 0.047, z + 1.65], [0, -1, 0], 0.45, 0.3, 'room', { room });
  g.box(dx, yw - 0.5, zl - 0.05, 1.4, 0.95, 0.05, 'cheq');
  for (const s of [-1, 1]) for (const v of [0.08, 0.92]) { d.box(dx + s * 0.65, yw - v, 0, 0.06, 0.06, zl - 0.05, 'galv'); if (v > 0.5 || s > 0) d.cyl(dx + s * 0.65, yw - v, zl, 0.021, 1.0, 'galv'); }
  flat(g.box(dx - 1.15, yw - 0.5, 0.05, 0.9, 0.95, zl - 0.2, 'steel'));
  for (let i = 1; i <= 3; i++) lie(d.box(dx - 0.7 - i * 0.27 + 0.13, yw - 0.5, zl - i * zl / 4 - 0.03, 0.27, 0.85, 0.03, 'galv'));
  for (const s of [-1, 1]) steel(d, [dx - 0.68, yw - 0.5 + s * 0.43, zl - 0.1], [dx - 1.62, yw - 0.5 + s * 0.43, 0.05], rrect(0.012, 0.2), UP, 'galv');
  d.tube([[dx + 0.65, yw - 0.08, zl + 0.99], [dx + 0.65, yw - 0.92, zl + 0.99], [dx - 0.65, yw - 0.92, zl + 0.99], [dx - 1.55, yw - 0.92, 0.95]], 0.021, 'galv'); d.cyl(dx - 1.55, yw - 0.92, 0, 0.021, 0.95, 'galv');
  // Two air conditioners on the end wall away from the bus
  for (const s of [-1, 1]) { d.box(x - L / 2 - 0.14, y + s * 0.7, z + 0.7, 0.42, 0.85, 1.7, 'cab'); louvre(d, 'y', -1, x - L / 2 - 0.35, y + s * 0.7 - 0.36, y + s * 0.7 + 0.36, z + 1.55, 0.7); louvre(d, 'y', -1, x - L / 2 - 0.35, y + s * 0.7 - 0.36, y + s * 0.7 + 0.36, z + 0.85, 0.4); }
  flat(g.box(x - L / 2 - 0.14, y, z + 0.7, 0.42, 2.25, 1.7, 'cab'));
  riser(g, x + L / 2 + 0.01, y + W / 2 - 0.3, 1.0);
}

/* ---- Dry coolers: V-type units along the +y side, their fans blowing up ------------------------- */
function coolers(g, O) {
  const d = new Detail(g), { K, yb, x0, x1, water: Q } = O, gap = END, R = Q.R;
  for (let r = 0, n = 0; r < K.rows; r++) {
    const y = yb + SIDE + CW / 2 + r * (CW + ROW), m = Math.min(K.row, K.units - n), tot = m * K.len + (m - 1) * gap, xs = (x0 + x1) / 2 - tot / 2, last = xs + (m - 1) * (K.len + gap);
    g.box((x0 + x1) / 2, y, 0, tot + 0.4, CW + 0.3, 0.12, 'conc').onSlab = true;
    for (let i = 0; i < m; i++, n++) vCooler(g, d, xs + i * (K.len + gap), y, K.len, K.n, n);
    /* Flow and return along the foot of the units on the hall's side, to a pair of branches at each unit's
       near end; a second row's come round the end of the first */
    for (const k of [0, 1]) {
      const z = k ? 0.32 : 0.62, yp = y - CW / 2 - 0.35 - k * 0.28, near = xs - 0.3, a = r ? near - 0.35 - k * 0.3 : Math.min(near, Q.x[k]), b = r ? last - 0.3 : Math.max(last - 0.3, Q.x[k]);
      d.cylAx([a, yp, z], [b, yp, z], R, 'galv');
      for (let u = a + 0.5; u < b; u += 2.4) d.box(u, yp, 0, 0.08, 0.16, z - R + 0.01, 'galv');
      if (!r) d.tube(roundedRun([[Q.x[k], yb + 0.3, Q.z[k]], [Q.x[k], yp, Q.z[k]], [Q.x[k], yp, z]], 0.1), R, 'galv');
      else d.tube(roundedRun([[near, yp - CW - ROW, z], [a, yp - CW - ROW, z], [a, yp, z], [a + 0.3, yp, z]], 0.15), R, 'galv');
      const v = y + (k ? 0.28 : -0.28);
      for (let i = 0; i < m; i++) { const u = xs + i * (K.len + gap) - 0.3 + k * 0.14; d.tube(roundedRun([[u, yp, z], [u, v, z], [u, v, 0.9], [u + 0.22, v, 0.9]], 0.08), R * 0.7, 'galv'); }
    }
  }
}
function vCooler(g, d, x0, y, L, n, no) {
  const w = CW, zb = 0.55, zt = CH - 0.18, xm = x0 + L / 2, rf = 0.45, ro = rf + TIP, k = Math.ceil(n / 3);
  flat(g.box(xm, y, zb, L, w, zt - zb + 0.06, 'cab'));
  // Two slanting fin blocks that meet at the foot, their tube sheets, legs, and the closed ends
  for (const s of [-1, 1]) {
    lie(d.ext([x0 + 0.06, y, 0], X, L - 0.12, [[s * 0.1, zb], [s * 0.26, zb], [s * (w / 2 - 0.02), zt], [s * (w / 2 - 0.18), zt]], 'rad', { u: Y, flat: true }));
    for (let i = 0; i <= k; i++) {
      const x = x0 + 0.1 + (L - 0.2) * i / k, yl = y + s * (w / 2 - 0.08);
      lie(d.ext([x - 0.015, y, 0], X, 0.03, [[s * 0.08, zb - 0.02], [s * 0.3, zb - 0.02], [s * (w / 2 + 0.01), zt], [s * (w / 2 - 0.2), zt]], 'paint', { u: Y, flat: true }));
      g.box(x, yl, 0.12, 0.08, 0.08, zt - 0.12, 'galv'); d.box(x, yl, 0.12, 0.2, 0.18, 0.012, 'galv'); d.box(x, y + s * w / 4, zb - 0.08, 0.06, w / 2, 0.08, 'galv');
    }
    d.cylAx([x0 - 0.05, y + s * 0.28, 0.72], [x0 - 0.05, y + s * (w / 2 - 0.2), zt - 0.08], 0.05, 'cu');                  // its header
    d.cylAx([x0 + 0.08, y + s * 0.28, 0.9], [x0 - 0.12, y + s * 0.28, 0.9], 0.055, 'cu');
  }
  for (const x of [x0 + 0.01, x0 + L - 0.05]) lie(d.ext([x, y, 0], X, 0.04, [[-0.12, zb], [0.12, zb], [w / 2 - 0.18, zt], [-w / 2 + 0.18, zt]], 'paint', { u: Y }));
  // The deck with a fan in each opening; a few pieces each, as a plant has dozens
  const at = Array.from({ length: 2 * n }, (_, i) => [x0 + 0.25 + 1.2 * ((i >> 1) + 0.5), y + (i % 2 ? 0.56 : -0.56)]), hole = c => Array.from({ length: 20 }, (_, i) => [c[0] - xm + ro * Math.cos(i * Math.PI / 10), c[1] - y + ro * Math.sin(i * Math.PI / 10)]);
  lie(d.ext([xm, y, zt], UP, 0.06, [[-L / 2, -w / 2], [L / 2, -w / 2], [L / 2, w / 2], [-L / 2, w / 2]], 'paint', { u: X, holes: at.map(hole) }));
  for (const [i, [cx, cy]] of at.entries()) {
    d.rev([cx, cy, zt], UP, [[0, ro + 0.03], [0.15, ro + 0.03], [0.165, ro + 0.06], [0.18, ro + 0.06], [0.17, ro], [0, ro], [0, ro + 0.03]], 'fan', 28);
    g.rotor([cx, cy, zt + 0.07], [0, 0, -1], { r: rf, rh: 0.13, n: 5, w: 0.1, ph: i * 0.7 + no });
    for (const R of [0.17, 0.32, 0.46]) d.ringAx([cx, cy, zt + 0.185], UP, R, 0.004, 'fan', [4, 24]);
    for (const t of [0.3, 0.3 + Math.PI / 2]) d.cylAx([cx - 0.49 * Math.cos(t), cy - 0.49 * Math.sin(t), zt + 0.18], [cx + 0.49 * Math.cos(t), cy + 0.49 * Math.sin(t), zt + 0.18], 0.008, 'fan');
    d.cyl(cx, cy, zt + 0.12, 0.09, 0.06, 'steelw');
    circle(g, cx, cy, CH + 0.02, rf);
  }
  d.box(x0 + L - 0.4, y - w / 2 - 0.05, 0.95, 0.5, 0.2, 0.7, 'cab');                       // its fans' control box, on a leg
}

/* The coolers' noise screen: one side of the library's noise wall (noise-wall.js), its absorbing face to them.
   Both its ends are open, for the air and for whoever is behind it. */
function screen(g, { x, y, L, H }) {
  const w = DEFS.nwall.build({ L, W: 4, H, sideW: 'open', sideE: 'open', sideS: 'open', sideN: 'wall', build: 'steel', T: 0.1, span: 3, lining: 'in', door: 'none', air: 'none', airH: 1, finish: 'grey' });
  for (const q of place(w.prims, [x, y - 2, 0], 0)) g.add(q);
}

/* ---- Open air cooling: the filter house and the exhaust on the +y side, ducted to the machine ---- */
function filters(g, O, P) {
  const d = new Detail(g), { M, yb, ducts } = O, zf = FL + O.hb, w = M.W / 2, z = zf + (M.hood ? M.Hf + 0.12 : M.Hf * 0.42), h = M.hood ? Math.max(0.7, (M.H - M.Hf) * 0.82) : M.Hf * 0.4;
  const [[xa, la], [xb, lb]] = ducts, y0 = M.hood ? M.W * 0.42 - 0.04 : w - 0.05, out = yb + (O.hall ? 0 : -0.25);
  const duct = (x, wd, y1) => {
    g.box(x, (y0 + y1) / 2, z, wd, y1 - y0, h, 'galv');
    for (let y = y0 + 0.5; y < y1 - 0.2; y += 1.1) d.box(x, y, z - 0.03, wd + 0.06, 0.05, h + 0.06, 'galv');
    if (O.hall) d.box(x, yb - TW / 2, z - 0.08, wd + 0.16, TW + 0.06, h + 0.16, 'roof');
  };
  const legs = (x, wd, ys, zt) => { for (const s of wd ? [-1, 1] : [0]) for (const v of ys) { const px = x + s * wd; g.box(px, v, 0, 0.45, 0.45, 0.2, 'conc'); g.box(px, v, 0.2, 0.14, 0.14, zt - 0.2, 'galv'); d.box(px, v, 0.2, 0.28, 0.28, 0.015, 'galv'); } };
  /* In: a house of filter cells, louvred on three sides, on legs at the wall. The machine's loss warms the air
     by 20 K or so, which takes about 0.55 m3/s for a Mvar, at 2.5 m/s through the cells. */
  const K = O.K, fh = r2(Math.max(2.6, h + 1.7)), fz = r2(Math.max(1.2, z + h / 2 - fh / 2)), fy = out + 1.4, right = xb + lb / 2 + 1.0, past = right + K.len + (O.hall ? 2.6 : 0) < O.x1;
  const f1 = xa + la / 2 + 0.15, f0 = r2(Math.max(O.x0 + (past ? 0.4 : K.len + 1.5), Math.min(xa - la / 2 - 0.15, f1 - (0.55 * P.mvar / 2.5 / (fh - 0.4) - 3.6)))), fw = r2(f1 - f0), fx = (f0 + f1) / 2;
  duct(xa, la, out + 0.5);
  flat(g.box(fx, fy, fz, fw, 2.0, fh, 'cab'));
  d.box(fx, fy, fz, fw, 1.9, fh, 'paint'); d.box(fx, fy, fz + fh, fw + 0.2, 2.2, 0.08, 'roof');
  const n = Math.max(1, Math.round(fw / 2));
  for (let i = 0; i < n; i++) louvre(d, 'x', 1, fy + 0.95, f0 + fw * i / n + 0.08, f0 + fw * (i + 1) / n - 0.08, fz + 0.25, fh - 0.4);
  for (const s of [-1, 1]) louvre(d, 'y', s, fx + s * fw / 2, fy - 0.8, fy + 0.85, fz + 0.25, fh - 0.4);
  legs(fx, fw / 2 - 0.12, [fy - 0.8, fy + 0.8], fz);
  if (fw > 4) legs(fx, 0, [fy - 0.8, fy + 0.8], fz);
  riser(g, f1 - 0.04, fy + 0.8, 0.8);
  // Out: a duct that turns up, a rain hood over its mouth
  const ye = out + 1.0, zt = z + h + 1.4;
  duct(xb, lb, ye + 0.55);
  g.box(xb, ye, z + h * 0.5, lb + 0.04, 1.14, zt - z - h * 0.5, 'galv');
  d.box(xb, ye, zt + 0.35, lb + 0.5, 1.6, 0.07, 'galv');
  for (const s of [-1, 1]) for (const t of [-1, 1]) d.box(xb + s * (lb / 2 - 0.05), ye + t * 0.5, zt, 0.05, 0.05, 0.36, 'galv');
  legs(xb, lb / 2 - 0.1, [ye + 0.4], z);
  // The lube oil's own small cooler, past the exhaust, or where that leaves no room towards the rotor's end
  const cx = past ? right : f0 - 1.0 - K.len, cy = out + 1.9;
  g.box(cx + K.len / 2, cy, 0, K.len + 0.4, 2.6, 0.12, 'conc').onSlab = true;
  vCooler(g, d, cx, cy, K.len, K.n, 0);
  const xs = O.xm + M.Lb * 0.36 - 0.6, ys = -(w + 1.0);
  for (const i of [0, 1]) {   // oil from the skid, under the floor, and up to it
    const v = cy + (i ? 0.28 : -0.28), u = cx - 0.3 - i * 0.18;
    d.tube(roundedRun([[cx - 0.1, v, 0.9], [u, v, 0.9], [u, v, -0.2]], 0.08), 0.04, 'steelw');
    d.tube([[xs + i * 0.2, ys, FL + 0.5], [xs + i * 0.2, ys, FL - 0.05]], 0.04, 'steelw');
  }
}

/* ---- Hydrogen: cylinders in a roofed, open sided store by the lane, and the machine's vent over the roof -- */
function gasStore(g, O) {
  const d = new Detail(g), x = (O.xp0 + O.xp1) / 2, y = r2(O.hy - 1.6 - (O.screen ? AIR : 0)), L = 3.6, W = 2.0;       // (clear of the way behind a screen)
  g.box(x, y, 0, L + 0.4, W + 0.4, 0.15, 'conc').onSlab = true;
  for (const s of [-1, 1]) for (const t of [-1, 1]) { g.box(x + s * L / 2, y + t * W / 2, 0.15, 0.08, 0.08, 2.35 + t * 0.12, 'galv'); d.box(x + s * L / 2, y + t * W / 2, 0.15, 0.18, 0.18, 0.012, 'galv'); }
  high(flat(g.box(x, y, 2.45, L + 0.4, W + 0.5, 0.08, 'roof')));
  lie(d.ext([x - L / 2 - 0.2, y, 2.45], X, L + 0.4, [[-W / 2 - 0.25, -0.05], [W / 2 + 0.25, 0.2], [W / 2 + 0.25, 0.24], [-W / 2 - 0.25, -0.01]], 'roof', { u: Y, flat: true }));
  for (const [u, v, a, b] of [[x, y + W / 2, L, 0.01], [x - L / 2, y, 0.01, W], [x + L / 2, y, 0.01, W]]) g.box(u, v, 0.25, a, b, 1.9, 'weld');
  // Two pallets of twelve, each cylinder to the manifold on the back
  for (const s of [-1, 1]) {
    const px = x + s * 0.85, py = y - 0.1;
    flat(g.box(px, py, 0.15, 1.3, 1.0, 1.8, 'cab'));
    d.box(px, py, 0.15, 1.3, 1.0, 0.12, 'steelw');
    for (const z of [0.7, 1.35]) for (const [u, v, a, b] of [[0, -0.5, 1.3, 0.03], [0, 0.5, 1.3, 0.03], [-0.65, 0, 0.03, 1.0], [0.65, 0, 0.03, 1.0]]) d.box(px + u, py + v, z, a, b, 0.05, 'galv');
    for (const u of [-0.63, 0.63]) for (const v of [-0.48, 0.48]) d.box(px + u, py + v, 0.27, 0.05, 0.05, 1.68, 'galv');
    for (let i = 0; i < 12; i++) d.rev([px + ((i % 4) - 1.5) * 0.31, py + ((i >> 2) - 1) * 0.31, 0.27], UP, [[0, 0], [0, 0.115], [1.35, 0.115], [1.45, 0.08], [1.5, 0.035], [1.56, 0.035], [1.56, 0.045], [1.66, 0.045], [1.66, 0]], 'valve', 14);
    for (const u of [-0.155, 0.155]) d.tube([[px + u, py + 0.31, 1.88], [px + u, py + 0.31, 1.98], [px + u, y + W / 2 - 0.1, 1.98]], 0.012, 'brass');
  }
  d.cylAx([x - 1.45, y + W / 2 - 0.1, 1.98], [x + 1.45, y + W / 2 - 0.1, 1.98], 0.02, 'brass');
  d.box(x, y + W / 2 - 0.08, 1.0, 0.5, 0.06, 0.7, 'paint'); dial(g, [x - 0.1, y + W / 2 - 0.11, 1.45], [0, -1, 0], 0.06); dial(g, [x + 0.1, y + W / 2 - 0.11, 1.45], [0, -1, 0], 0.06);
  d.tube([[x, y + W / 2 - 0.08, 1.7], [x, y + W / 2 - 0.1, 1.98]], 0.02, 'brass');
  riser(g, x - L / 2 - 0.05, y - W / 2, 0.6, -1, 0);
  // The feed goes to the hall below ground; the vent stands well over the roof, clear of the crane
  d.tube([[x + 0.15, y + W / 2 - 0.08, 1.0], [x + 0.15, y + W / 2 - 0.08, -0.3]], 0.02, 'brass');
  const zc = FL + O.hb + O.M.hs + O.M.W / 2, xv = clearOf(O, (O.xm - O.M.Lb / 2 + boxAt(O).x - 0.8) / 2, 0.2), top = O.hall ? O.H + O.W / 2 * PITCH + 2.0 : zc + 4;
  if (O.hall) {
    const yv = O.yb + 0.16;
    d.tube(roundedRun([[xv, O.M.W * 0.25, zc - O.M.W * 0.08], [xv, O.M.W * 0.25, zc + 0.3], [xv, yv, zc + 0.3], [xv, yv, top]], 0.15), 0.045, 'galv');
    for (let z = zc + 1; z < O.H - 0.6; z += 1.8) d.box(xv, O.yb + 0.08, z, 0.14, 0.18, 0.04, 'galv');
  } else d.tube([[xv, 0, zc - 0.1], [xv, 0, top]], 0.045, 'galv');
  d.rev([xv, O.hall ? O.yb + 0.16 : 0, top], UP, [[0, 0.045], [0.02, 0.1], [0.1, 0.1], [0.14, 0]], 'galv', 14);
}
