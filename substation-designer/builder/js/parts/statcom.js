/* STATCOM (statcom): one component of the library, in a file of its own (library.js gathers them).

   The whole plant on its own ground, in the order the makers set it out, from the bay back (Siemens
   Energy SVC PLUS and Hitachi Energy SVC Light presentations; the MV STATCOM specification for Bikaner
   400 kV, CTU of India; EirGrid OFS-SSS-416): the coupling transformer in its bund, the MV yard behind
   its fence, the converter in a hall or in containers, the dry coolers at the back.

   The way of the current: grid, coupling transformer, arresters, voltage transformers, disconnector
   with its earthing switch, the charging resistors with the breaker that bypasses them, and the MV bus.
   Between each two phases of that bus hangs one branch of the converter (the delta: AB, BC, CA):
   half a phase reactor, a wall bushing, the string of cells, a wall bushing, the other half of the
   reactor. So six ends go through the wall, two to a branch. The cells are H-bridges in series, each
   with its own capacitor, two to a tier of a rack on insulators (modular multilevel converter).

   Where the figures are from:
     ratings    containers to 50 Mvar with all three branches in one, 50 to 175 Mvar with one to a
                branch, a building above and at any rating (Siemens Energy); 40 to 425 Mvar, to 69 kV
                with no transformer (Hitachi Energy)
     delta      the usual form of an MMC STATCOM, with a reactor to each branch, a resistor and a
                switch to charge it (EP 3888218 B1); half reactors one on the other, outdoors, resistors
                with a bypass breaker (Bikaner). Siemens Energy and the drawings of Dublin Array have
                one whole reactor to a branch instead
     filter     none: "harmonically self-compensated, no filters required" (Siemens Energy, 2024),
                "lower order harmonic filters not needed" (Hitachi Energy, 2023), able to run without
                one, a small high pass at the most (Bikaner)
     bus        20 kV at 100 MVA (IPST 2023, 23IPST012), 33 kV at 120 MVA (Behrouzian, Chalmers), 35 kV
                at 100 Mvar (Dongguan, China Southern Power Grid: T&D World, 2013), 38.4 kV at 167 Mvar
                (Tewksbury, ISO New England), 51.8 kV at 300 Mvar (PJM proposal 2025 W1-241)
     cells      26 in a branch at 35 kV with two spare (Dongguan), 9 at 10.3 kV (Spudic and Geyer,
                2017): 2.3 kV of the peak to a cell gives both. Spare: two or 5 %, whichever is more
                (Bikaner)
     losses     1.05 % of the rating at full output (Dongguan), about 1 % (arXiv 2608.07174), under
                0.8 % for the converter alone (FGI, Sinopak)
     reactors   0.10 to 0.15 pu is typical (Appl. Sci. 2020, 10, 2490); air core, outdoors. Diameter
                and height by Mvar from Shanghai Zhiyue's table (BKGKL, 1 to 10 Mvar at 10 kV); about
                2 m across in EP 3888218 B1. No piece of metal within half a diameter of the coil, no
                closed loop of steel (fence, portal, reinforcement) within one diameter, 1.7 diameters
                between the middles of two phases (makers' installation manuals). So the fence has
                links of glass fibre
     hall       10 x 15 m (EP 3888218 B1); 11.9 m deep and 7.25 m high with 8.3 m of service rooms
                behind it (Dublin Array, planning drawing of 2024); 13.2 m, 6.7 to 7.6 m and 7.5 m
                (Sceirde Rocks, 2024); foundation 21 x 26 m for +/-264.5 Mvar (Fern Road, California,
                2023); about 10 m high for +/-300 Mvar (Siemens Energy, Kusenhorst). Two racks to a
                branch, as at Dublin Array. A rack 1.35 m deep (Sinopak's 35 kV valve tower, 3.82 x
                1.35 x 2.55 m for 42 modules) to 1.65 m (Dublin Array)
     container  12.2 x 3.2 m (Dongguan), 14 x 2.7 x 2.9 m for 35 kV to 50 Mvar (FGI)
     cooling    deionised water in a closed loop, two pumps each able to carry it all, outdoor water to
                air coolers with at least one more than the losses need (Bikaner, EirGrid); 60 to 90 kW
                for a 0.91 m fan, one every 2.1 m (Alfa Laval AlfaBlue BDMS 904, EN 1048); two rows of
                five fans in 11.6 x 2.3 m (Dublin Array)
     fire       the hall stands G from the transformer's oil (IEC 61936-1), or its wall on that side is a
                fire wall, higher than the roof and wider than the hall
     noise      sound shields on the reactors, barriers at the coolers (EirGrid)
   Standards: IEC 62927 and IEEE 1052 (STATCOM), IEC 62477-2 (converter safety), IEC 60137 (wall
   bushings), IEC 60076-6 (reactors).

   Judged, no source found: how wide a cell is for its current, its height and the height from tier to
   tier (0.68 m in a container, 0.95 m in a hall; Sinopak's 42 modules in a tower 2.55 m high give
   the order), and the bus voltage at 25 to 75 Mvar, which keeps a branch between 1 and 1.5 kA. */

import { Detail, bolts, boltCircle, face, hatch, placard } from './detail.js';
import { def, DEFS, r2, classOf, clearanceN, Geo, insR, pad, riser, cabinet } from './common.js';
import { place, xf } from '../geo.js';
import { oilClearance } from '../classes.js';
import { txOil, FW } from './power.js';
import { angle, heb, pad as palm, steel, strip } from './shapes.js';
import { clamp, wallRun, louvres, panel, circle } from './buildings.js';

const X = [1, 0, 0], Y = [0, 1, 0], UP = [0, 0, 1];
const FLOOR = { hall: 0.3, cont: 0.6 };
const CELL = { hall: { d: 1.35, h: 0.5, tier: 0.95 }, cont: { d: 0.75, h: 0.44, tier: 0.68 } };   // a cell: deep, high, and from tier to tier
const UCELL = 2.3;                        // the peak voltage a cell gives, kV
const CLEN = 12.2, CW = 3.0, CH = 2.9;    // a converter container
const FAN = 0.91, FANX = 2.1;             // a cooler's fan, and from fan to fan along it

/* ---- What the ratings ask --------------------------------------------------------------------- */
export const ownTx = P => P.tr !== 'none' || P.hv > 72.5;
// The converter's bus voltage: its own transformer's LV, or the yard's
export const busKv = P => (ownTx(P) ? P.mv : P.hv);
// Losses at full output, kW, and what one dry cooler carries off: 80 kW a fan, four fans to ten
export const lossOf = mvar => 9 * mvar;
const fansOf = mvar => (mvar <= 25 ? 4 : mvar <= 120 ? 6 : 10);
export const coolersFor = mvar => Math.max(1, Math.ceil(lossOf(mvar) / (80 * fansOf(mvar)))) + 1;
// Bus voltages converters are built at, for a branch current of 1 to 2.4 kA
const mvFor = q => (q <= 25 ? 8 : q <= 35 ? 11 : q <= 50 ? 13.8 : q <= 75 ? 17.5 : q <= 100 ? 22 : q <= 150 ? 33 : q <= 200 ? 38.5 : q <= 300 ? 52 : 69);
export const branchAmps = P => P.mvar * 1000 / (3 * busKv(P));
// Cells in a branch: its peak voltage with a tenth in hand, and two spare or 5 %, whichever is more
export const cellsOf = P => { const n = Math.ceil(busKv(P) * Math.SQRT2 * 1.1 / UCELL); return n + Math.max(2, Math.ceil(n * 0.05)); };
// From cell to cell along a row: the module is as wide as its current asks
const cellW = P => r2(clamp(0.26 + branchAmps(P) / 2700, 0.34, 0.72));
/* One container holds all three branches to 50 Mvar, where their cells fit in three rows end to end:
   at the voltage of a yard with no transformer there can be too many */
export const oneBox = P => P.mvar <= 50 && Math.ceil(cellsOf(P) / 3) * cellW(P) <= 3.3;
/* A half reactor: its share of the reactors' Mvar sets its size, a line through a maker's table of dry
   air core reactors from 1 to 10 Mvar */
export function coilOf(P) {
  const q = P.mvar * P.xr / 100 / 6, D = r2(1.35 * Math.pow(q, 0.2)), I = branchAmps(P);
  return { D, H: r2(0.5 * D + 0.6), packs: I < 600 ? 2 : I < 1200 ? 3 : 4 };
}
const mvClass = kv => { const c = classOf(kv), n = clearanceN(c.Um, c.LI, c.SI); return { c, N: n.pe / 1000, Npp: n.pp / 1000 }; };
const phaseOf = kv => r2(mvClass(kv).Npp + 0.6);       // between the phases of the MV yard

/* The spacing of the branches: the coils apart by 1.7 diameters, the bus supports between the leads,
   and room between two containers or two rows of cells */
export function pitchMin(P) {
  const { D } = coilOf(P), { N, Npp } = mvClass(busKv(P)), s = 1.72 * D, pm = phaseOf(busKv(P));
  const lead = P.react === 'side' ? s / 2 : (Npp + 0.55) / 2, sup = pm + 2 * (N + 0.4);
  return Math.max(P.react === 'side' ? 2 * s : s, lead + sup, P.house === 'cont' ? (oneBox(P) ? 3.6 : CW + 1.4) : 2 * CELL.hall.d + 2.3);
}
const tiersOf = H => clamp(Math.floor((H - FLOOR.hall - 2.6) / CELL.hall.tier), 2, 5);
/* The tiers and columns of a row of n cells in a hall of T tiers at the most and room for fit columns:
   three tiers or more, and as few places left empty as can be */
const rackOf = (n, T, fit) => {
  let best = null;
  for (let t = Math.min(3, T); t <= T; t++) { const cols = Math.ceil(n / t), left = cols * t - n; if (cols <= fit && (!best || left < best.left)) best = { T: t, cols, left }; }
  return best || { T, cols: Math.max(1, Math.min(Math.ceil(n / T), fit)) };
};
const hallMin = P => { const n = cellsOf(P), T = tiersOf(P.hallH), cols = Math.ceil(n / 2 / T); return 2.4 + mvClass(busKv(P)).c.ins + cols * cellW(P) + 1.8; };

/* The transformer: a power transformer (parts/power-transformer.js) of the rating, its bushings open on
   both sides and its taps off circuit, the converter doing the regulating */
const vals = (type, given, c) => {
  const P = {};
  for (const p of DEFS[type].params) {
    P[p.k] = given[p.k] != null ? given[p.k] : typeof p.def === 'function' ? p.def(c, P) : p.def;
    if (P[p.k] === undefined && p.opts) P[p.k] = p.opts[0][0];
  }
  return P;
};
export const txOf = P => vals('tx', { mva: P.mvar, hv: P.hv, lv: P.mv, vector: 'YNd1', oltc: 'detc', taps: '+/-5 %, 5 positions', hvTerm: P.hvTerm, lvTerm: 'bush', lvS: Math.max(0.62, phaseOf(P.mv) - 0.2), oil: P.oil, fw: P.fw }, classOf(P.hv));

def({
  type: 'statcom', name: 'STATCOM', short: 'STATCOM', group: 'tx', desig: 'STC1', kind: 'item',
  // What a drag on its handles may size or turn (grips.js)
  grips: { rot: true },
  params: [
    { k: 'mvar', label: 'Rating (±)', unit: 'Mvar', min: 5, max: 500, step: 5, def: c => { const kv = (c && c.kv) || 132; return kv <= 36 ? 20 : kv <= 72.5 ? 50 : kv <= 170 ? 100 : kv <= 245 ? 150 : 300; }, tip: 'It gives and takes the same Mvar.' },
    { k: 'hv', label: 'Grid voltage', unit: 'kV', min: 6, max: 800, step: 1, def: c => (c && c.kv) || 132 },
    { k: 'tr', label: 'Coupling transformer', opts: [['own', 'Its own'], ['none', 'None']], def: (c, P) => (P.hv <= 36 ? 'none' : 'own'), when: P => P.hv <= 72.5, tipOpts: { none: 'the converter works at the yard\'s voltage, up to about 69 kV.' } },
    { k: 'hvTerm', label: 'HV connection', opts: [['bush', 'Open'], ['cable', 'Cable']], def: () => 'bush', tipOpts: P => ({ cable: ownTx(P) ? 'into a cable box on its transformer.' : 'up to sealing ends in its own yard.' }) },
    { k: 'mv', label: 'Converter bus voltage', unit: 'kV', min: 6, max: 69, step: 0.1, def: (c, P) => mvFor(P.mvar), when: ownTx, tip: 'Sets the cells in series and the MV clearances. 8 to 60 kV is usual.' },
    { k: 'house', label: 'Converter in', opts: [['hall', 'Building'], ['cont', 'Containers']], def: (c, P) => (P.mvar <= 50 ? 'cont' : 'hall'), tipOpts: P => ({ cont: oneBox(P) ? 'one for all three branches, usual to 50 Mvar.' : 'one for each branch of the delta.' }) },
    { k: 'xr', label: 'Phase reactors', unit: '%', min: 5, max: 30, step: 1, def: () => 15, tip: 'On the converter\'s rating. Sets the size of the coils.' },
    { k: 'react', label: 'Reactor halves', opts: [['stack', 'One on the other'], ['side', 'Side by side']], def: () => 'stack', tip: 'Each branch has half its reactor at either end.' },
    { k: 'coolers', label: 'Dry coolers', min: 2, max: 10, step: 1, def: (c, P) => coolersFor(P.mvar), tip: 'One more than the losses need by default.' },
    { k: 'noise', label: 'Noise screens', opts: [['none', 'None'], ['cool', 'Round the coolers'], ['all', 'Coolers and reactors']], def: () => 'none' },
    { k: 'oil', label: 'Transformer oil', unit: 'L', min: 1000, max: 300000, step: 100, def: (c, P) => txOil(P.mvar, P.hv, P.mv, 'YNd1'), when: ownTx, tip: 'Sets the fire separation G and the bund.' },
    { k: 'fire', label: 'Transformer to converter', opts: [['gap', 'Fire separation G'], ['wall', 'Fire wall']], def: () => 'gap', when: ownTx, tipOpts: (P, c) => ({ gap: 'G is ' + oilClearance(P.oil).other + ' m for its oil (' + (c && c.basis === 'au' ? 'AS 2067' : 'IEC 61936-1') + ').', wall: 'the wall with the bushings, higher than the roof and wider than the hall.' }) },
    { ...FW, when: ownTx },
    { k: 'pitch', label: 'Branch spacing', unit: 'm', min: 2.5, max: 14, step: 0.1, def: (c, P) => Math.ceil(pitchMin(P) * 10 - 1e-6) / 10, tip: 'Keeps the coils 1.7 diameters apart by default.' },
    { k: 'hallH', label: 'Hall height', unit: 'm', min: 5, max: 16, step: 0.1, def: (c, P) => r2(Math.max(7, heights(P).zw + 2.6)), when: P => P.house === 'hall' },
    { k: 'hallD', label: 'Valve hall depth', unit: 'm', min: 5, max: 30, step: 0.5, def: (c, P) => Math.max(10, Math.ceil(hallMin(P) * 2) / 2), when: P => P.house === 'hall', tip: 'From the wall with the bushings to the service rooms.' },
  ],
  build(P) { return plant(P); },
});

/* The heights of the MV yard: Z1 the leads, Z2 the bus over them, z0 the foot of the coils, zw the
   bushings in the wall */
function heights(P) {
  const { c, N, Npp } = mvClass(busKv(P)), K = coilOf(P), side = P.react === 'side';
  const Z1 = r2(Math.max(3.5, 2.5 + c.ins + 0.5)), Z2 = r2(Z1 + Math.max(0.6, Npp + 0.25));
  const z0 = r2(Math.max(2.5 + N, 0.55 * K.D + 1)), hi = r2(Math.max(c.ins, Npp + 0.2));
  const zTop = z0 + K.H, zUp = zTop + 0.18 + hi;                       // the lower coil's head, the upper one's foot
  const zw = P.house === 'cont' ? FLOOR.cont + 2.35 : side ? r2(zTop + 0.05) : r2((zTop + zUp) / 2);
  return { c, N, Npp, K, side, Z1, Z2, z0, hi, zTop, zUp, zw };
}

/* ---- Small shared pieces ---------------------------------------------------------------------- */
/* What is wrong with a STATCOM as it is set, for the checks (checks.js): [{ rule, level, title, text }] */
export function statcomIssues(P, tag) {
  const out = [], S = Math.ceil(pitchMin(P) * 10 - 1e-6) / 10, need = coolersFor(P.mvar) - 1, H = heights(P), hall = P.house === 'hall', D = Math.max(6, Math.ceil(hallMin(P) * 2) / 2), Hh = r2(H.zw + 1.6);
  if (P.pitch < S - 0.01) out.push({ rule: 'stc-pitch', level: 'error', title: tag + '\u2019s branches too close together', text: r2(P.pitch) + ' m apart; its reactors and MV clearances need ' + S + ' m.' });
  if (P.coolers < need) out.push({ rule: 'stc-cool', level: 'warn', title: tag + ' has too few dry coolers', text: P.coolers + ' for losses of about ' + lossOf(P.mvar) + ' kW, which need ' + need + ' and one spare.' });
  else if (P.coolers < need + 1) out.push({ rule: 'stc-cool', level: 'warn', title: tag + ' has no spare dry cooler', text: 'Its losses of about ' + lossOf(P.mvar) + ' kW need all ' + P.coolers + '.' });
  if (hall && (P.hallD < D - 0.01 || P.hallH < Hh)) out.push({ rule: 'stc-hall', level: 'warn', title: tag + '\u2019s valve hall too small', text: P.hallD < D - 0.01 ? r2(P.hallD) + ' m deep; ' + cellsOf(P) + ' cells to a branch need ' + D + ' m.' : r2(P.hallH) + ' m high; its wall bushings at ' + H.zw + ' m need ' + Hh + ' m.' });
  return out;
}

// Its line in the equipment schedule, and what it adds to the civil works: fire walls and paving, m2
export function statcomSpec(P, out) {
  const own = ownTx(P), n = v => Math.round(v).toLocaleString('en');
  return '±' + P.mvar + ' Mvar, ' + P.hv + ' kV, ' + (own ? 'converter at ' + P.mv + ' kV' : 'no transformer') + ', in ' + (P.house === 'hall' ? 'a building' : 'containers') + ', ' + (out && out.plan ? out.plan.cells : cellsOf(P)) + ' cells a branch, ' + P.coolers + ' dry coolers' + (own ? ', ' + n(P.oil) + ' L oil' : '');
}
export const statcomWorks = (P, out) => ({ wall: (out.works && out.works.wall) || 0, paved: (out.works && out.works.paved) || 0 });

const flat = q => { q.only2d = true; return q; };
// A conductor of n tubes side by side, 0.1 m apart across the way it runs
function lead(g, pts, r, n = 1) {
  if (n < 2) return g.tube(pts, r, 'cond');
  const a = pts[0], b = pts[pts.length - 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, u = [-(b[1] - a[1]) / L, (b[0] - a[0]) / L];
  for (const s of [-1, 1]) g.tube(pts.map(p => [p[0] + u[0] * s * 0.05, p[1] + u[1] * s * 0.05, p[2]]), r, 'cond');
}
// A flexible lead from p to q that hangs a little off the straight line
const sagged = (p, q, k = 0.06, n = 8) => {
  const L = Math.hypot(...p.map((v, i) => q[i] - v));
  return Array.from({ length: n + 1 }, (_, i) => { const t = i / n; return p.map((v, j) => v + (q[j] - v) * t - (j === 2 ? 4 * k * L * t * (1 - t) : 0)); });
};
// A T connector where two tubes meet, clamped on both; a tube's closed end; a bend's clamp
const tee = (g, p, r) => {
  const d = new Detail(g);
  d.cylAx([p[0], p[1] - 0.09, p[2]], [p[0], p[1] + 0.09, p[2]], r + 0.016, 'alu'); d.cyl(p[0], p[1], p[2] - r - 0.07, r + 0.014, 0.08, 'alu');
  bolts(g, [-1, 1].flatMap(s => [-1, 1].map(e => [p[0] + s * (r + 0.02), p[1] + e * 0.06, p[2] + 0.004])), UP, 0.009);
};
function cap(g, p, r, a = UP) { new Detail(g).rev(p, a, [[-0.02, r + 0.004], [0.004, r + 0.004], [0.012, r * 0.7], [0.012, 0]], 'alu', 14); }
function elbow(g, p, r) { new Detail(g).sph(p[0], p[1], p[2], r + 0.012, 'alu'); }

// What says a piece's own number or its phases: these are the plant's, whose number is on its container
const OWN = new Set(['label', 'tag', 'unit', 'phase']);
/* A piece of bay equipment as the library draws it, set down in this yard. Its x runs back to the
   converter (-1) or out to the bay (1). Its rating plate stays its own (plates.js reads it from `as`).
   Gives its terminals here, in the order of ys. */
function gear(g, type, given, c, ys, x, y = 0, yaw = 0) {
  const P = vals(type, given, c), out = DEFS[type].build(P, { c, ph: ys, W: c.W, live: [] }), W = xf([x, y, 0], yaw), as = { type, P, c };
  for (const q of place(out.prims, [x, y, 0], yaw)) { delete q.mv; if (q.pic === 'np') q.as = as; if (!OWN.has(q.pic)) g.p.push(q); }
  const T = out.term.map(t => Object.fromEntries(Object.entries(t).filter(([, v]) => Array.isArray(v)).map(([k, v]) => [k, W(v)])));
  if (out.ends) T.ends = out.ends.map(W);
  return T;
}

/* ---- The plant --------------------------------------------------------------------------------- */
/* Drawn from the converter's wall: x = 0 is the face the bushings go through, the MV yard and the
   transformer on +x, the converter and its coolers on -x. Then all of it is moved so its ground is
   centred on the origin. */
function plant(P) {
  const g = new Geo(), Z = heights(P), { c, N, Npp, K, side } = Z, own = ownTx(P), dug = !own && P.hvTerm === 'cable', S = P.pitch, kv = busKv(P), pm = phaseOf(kv);
  const Ib = branchAmps(P), Il = Ib * Math.sqrt(3), hall = P.house === 'hall', wall = own && P.fire === 'wall', labels = [];
  const rt = clamp(0.03 + Il / 90000, 0.035, 0.065), rb = clamp(0.028 + Ib / 90000, 0.03, 0.05), nb = Ib > 900 ? 2 : 1;      // the bus and leads, tubes
  const ct = { ...c, busType: 'tubular', tube: 2 * rt / 0.8 }, cb = { ...c, busType: 'tubular', tube: 2 * rb / 0.8 };

  // Along the branch: the coils, the posts of their leads, the bus on its portals, the chain of switchgear
  const s2 = side ? S / 4 : (Npp + 0.55) / 2, reach = c.ins + 0.32;                  // half between the two leads of a branch; a bushing out of the wall
  const xr = r2(Math.max(1.55 * K.D, K.D / 2 + reach + 0.75)), xp = r2(xr + Math.max(1.1 * K.D, K.D / 2 + 0.95));
  const pb = r2(Npp + 0.55), xL = r2(Math.max(xr + 1.55 * K.D, xp + 0.6)), xC = xL + 0.68, xb = [xC + 2 * pb, xC + pb, xC], x2 = r2(xb[0] + 1.05);
  const xq = r2(x2 + 1.0), x1 = r2(xq + 1.0), xd = r2(x1 + 1.45), xv = r2(xd + 1.5), xa = r2(xv + 1.15), ys = [-pm, 0, pm];
  const xf0 = r2(xa + (own ? 1.5 : dug ? 2.7 : 2.2));                                     // the fence across the front
  const branch = [[-S, 0, 1], [0, 1, 2], [S, 2, 0]];                                 // the delta: AB, BC, CA
  const yLead = branch.flatMap(([y, a, b]) => [[y - s2, a], [y + s2, b]]);

  // ---- The converter, its hall or containers, and the coolers behind
  const B = hall ? building(g, P, Z, { S, wall, labels }) : containers(g, P, Z, { S, s2, wall, labels });
  const C = coolerRow(g, P, B, labels);

  // ---- The posts of the leads: what they hold sets the height of the leads
  const rowP = gear(g, 'pi', { supH: Z.Z1 - c.ins - 0.09 - rb, support: 'individual', clamp: 'fixed' }, cb, yLead.map(v => v[0]), xp), z1 = rowP[0].t[2];

  // ---- The wall bushings, and the coils in front of them
  const inner = [];
  for (const [i, [y0, a, b]] of branch.entries()) {
    const e = !hall && !oneBox(P) ? Math.min(s2, CW / 2 - 0.55) : s2;
    for (const [j, k] of [[-1, a], [1, b]]) inner.push({ i, j, k, y: y0 + j * e, out: wallBushing(g, y0 + j * e, Z.zw, B.wt, c, Ib) });
    const coils = side ? [[y0 - s2, Z.z0, -1], [y0 + s2, Z.z0, 1]] : [[y0, Z.zUp, -1], [y0, Z.z0, 1]];
    for (const [y, z, j] of coils) {
      const up = !side && j < 0, t = coil(g, [xr, y, z], K, P.noise === 'all', side ? 0 : j);
      if (up) stackPosts(g, [xr, y], z, K, Z); else coilPosts(g, [xr, y], z, K, c);
      // To the wall: from the foot of the upper half, the head of the lower one. A lead that drops to a
      // container's bushing starts from a tube on the arm, clear of the lower half
      const w = inner[inner.length - (j < 0 ? 2 : 1)].out;
      let p = [...t.in, up ? t.zb : t.zt];
      if (up && !hall) { const e = Npp + 0.12, a = t.dir, h = [p[0] + a[0] * e, p[1] + a[1] * e, p[2]]; g.tube([[p[0] - a[0] * 0.1, p[1] - a[1] * 0.1, p[2] + rb], [h[0], h[1], h[2] + rb]], rb, 'cond'); cap(g, [h[0], h[1], h[2] + rb], rb, [...a, 0]); p = h; }
      lead(g, sagged(p, w, 0.05), rb * 0.55, nb);
      // To the bus: a flexible lead from its post, up a tube first to the head of an upper half
      const yl = y0 + j * s2, q = up ? [t.xo, y, t.zt] : [t.xo, y, t.zb];
      if (up) { const h = [xp, yl, t.zt + 0.12]; lead(g, [[xp, yl, z1], h], rb); lead(g, sagged(h, q, 0.05), rb * 0.55, nb); cap(g, h, rb); }
      else lead(g, sagged([xp, yl, z1], q, 0.05), rb * 0.55, nb);
    }
  }

  // ---- The bus: a tube to each phase, on portals between the leads
  const yEnd = r2(S + s2 + N + 0.75), yMid = Math.max(S / 2, pm + N + 0.4), rows = [-yEnd, -yMid, yMid, yEnd];
  let z2 = Z.Z2;
  for (const y of rows) z2 = gear(g, 'pi', { supH: Z.Z2 - c.ins - 0.09 - rt, support: 'common', supStyle: 'tube', clamp: y === -yMid ? 'fixed' : 'slide' }, ct, [-pb, 0, pb], xC + pb, y, Math.PI / 2)[0].t[2];
  for (const x of xb) { g.tube([[x, -yEnd - 0.3, z2], [x, yEnd + 0.3, z2]], rt, 'cond'); for (const s of [-1, 1]) cap(g, [x, s * (yEnd + 0.3), z2], rt, [0, s, 0]); }
  // Down from each phase to the leads of its two branches, and under the bus to their posts
  for (const [y, k] of yLead) { g.tube([[xb[k], y, z2], [xb[k], y, z1], [xp, y, z1]], rb, 'cond'); tee(g, [xb[k], y, z2], rt); elbow(g, [xb[k], y, z1], rb); }

  // ---- The chain: posts, bypass breaker with the charging resistors across it, posts, disconnector, VTs, arresters
  const post = x => gear(g, 'pi', { supH: z1 - c.ins - 0.09 - rt, support: 'common', supStyle: 'tube', clamp: 'fixed' }, ct, ys, x);
  const p2 = post(x2), zc = p2[0].t[2]; post(x1);
  // The stand that brings a piece's terminal k to the height of the chain
  const stand = (type, k, given = {}) => c.sup + zc - DEFS[type].build(vals(type, given, c), { c, ph: ys, W: c.W, live: [] }).term[0][k][2];
  const ir = { Ir: Math.max(630, Math.ceil(Il / 250) * 250) }, ck = { ...c, kv };
  const qb = gear(g, 'cb', { ...ir, supH: stand('cb', 'a') }, c, ys, xq, 0, Math.PI), ds = gear(g, 'ds', { ...ir, es: 'a', supH: stand('ds', 'a') }, c, ys, xd);
  const vt = gear(g, 'vt', { supH: stand('vt', 't') - 0.12 }, ck, ys, xv), sa = gear(g, 'sa', { supH: stand('sa', 't') - 0.12 }, ck, ys, xa);
  // With no transformer: the sealing ends of its cables, or the posts the bay's conductors come to
  const cse = dug && gear(g, 'cse', { supH: stand('cse', 't') - 0.12 }, ck, ys, xa + 1.5), start = own || dug ? null : post(xa + 1.1);
  const by = (l, y) => l.reduce((a, t) => (Math.abs(Object.values(t)[0][1] - y) < Math.abs(Object.values(a)[0][1] - y) ? t : a));
  ys.forEach((y, k) => {
    const q = by(qb, y), D = by(ds, y), V = by(vt, y), A = by(sa, y), E = cse && by(cse, y), hi = q.a[0] > q.b[0] ? [q.a, q.b] : [q.b, q.a];
    // From the posts on the converter's side to the phase's own tube, under the others
    g.tube([[x2 + 0.16, y, zc], [xb[k], y, zc], [xb[k], y, z2]], rt, 'cond'); elbow(g, [xb[k], y, zc], rt); tee(g, [xb[k], y, z2], rt);
    lead(g, sagged([x2 + 0.14, y, zc], hi[1], 0.05), rt * 0.5, 2); lead(g, sagged(hi[0], [x1 - 0.14, y, zc], 0.05), rt * 0.5, 2);
    resistor(g, [x2, y, zc], [x1, y, zc], rt);
    g.tube([[x1 - 0.16, y, zc], [D.a[0] - 0.02, y, zc]], rt, 'cond');
    // On to the arresters, with a drop to the VT and to the arrester under it
    const xe = own ? A.t[0] : E ? E.t[0] : start[k].t[0] + 0.2;
    g.tube([[D.b[0] + 0.02, y, zc], [xe + 0.12, y, zc]], rt, 'cond'); cap(g, [xe + 0.12, y, zc], rt, X);
    // (a flat palm on the end of the tube for the bay's own conductors)
    if (start) palm(g, [xe + 0.1, y, zc], X, UP, 0.17, 0.1, 0.014);
    for (const T of E ? [V, A, E] : [V, A]) { g.tube([[T.t[0], y, zc], [T.t[0], T.t[1], T.t[2]]], 0.018, 'cond'); tee(g, [T.t[0], y, zc], rt); }
  });

  // ---- The coupling transformer in its bund
  let xT = 0, T = null, tP = null, hvT, hvC = null;
  if (own) {
    tP = txOf(P); T = DEFS.tx.build(tP);
    xT = xf0 + T.bund.bx + 1.75;                                                      // (the valve pit of the bund stands between it and the fence)
    if (!wall) xT = Math.max(xT, oilClearance(P.oil).other + 0.1 + tP.W / 2 + 0.6);
    const as = { type: 'tx', P: tP, c: classOf(P.hv), mass: T.mass }, move = xf([xT, 0, 0], 0);
    for (const q of place(T.prims, [xT, 0, 0], 0)) { if (q.pic === 'np') q.as = as; g.p.push(q); }
    hvT = T.term.hv.map(move); hvC = T.term.hvCable && T.term.hvCable.map(move);
    const lv = T.term.lv.map(move);
    ys.forEach((y, k) => lead(g, sagged(lv[k], [xa + 0.12, y, zc], 0.045, 14), rt * 0.55, Il > 1600 ? 2 : 1));
    labels.push({ text: 'Coupling transformer', at: [xT, T.foot.y * 0.55, 0.3] });
  } else if (cse) { hvT = cse.map(t => t.t); hvC = cse.ends; }
  else hvT = start.map(t => [t.t[0] + 0.41, t.t[1], t.t[2] + 0.007]);

  // ---- The fence round the MV yard, from one end of the wall to the other, on crushed rock
  const yF = r2(Math.max(S + (side ? s2 : 0) + 1.55 * K.D, yEnd + 0.3 + N + 0.9, pm + 2.6));
  yard(g, { x0: B.wall ? B.wall.x : 0, x1: xf0, yF, yb: B.wall ? B.wall.y : B.front, gate: (x2 + xq) / 2, gaps: B.wall ? [] : B.gaps });
  labels.push({ text: 'MV yard', at: [xq, (yF + pm) / 2 + 0.4, 0] }, { text: 'Phase reactors', at: [xr, S + K.D * 0.5 + 0.75, 0] });
  g.box(xf0 / 2, 0, 0, xf0, 2 * yF, 0.03, 'stone');

  // ---- Inside: from each bushing to its end of the string of cells
  B.join(inner);

  // ---- All of it centred on its ground
  // (the bund's kerb reaches 1.3 m past it at the most: a gantry's footing may stand 2.5 m off)
  const x9 = own ? xT + Math.max(T.foot.x, T.bund.bx - 1.05) : xf0 + 0.35, x8 = C.x0, Yf = Math.max(yF + 0.1, B.half, C.half, own ? T.foot.y : 0), m = (x9 + x8) / 2, back = v => [v[0] - m, v[1], v[2]];
  const out = {
    prims: place(g.p, [-m, 0, 0], 0), term: { hv: hvT.map(back), ...(hvC && { hvCable: hvC.map(back) }) }, foot: { x: r2((x9 - x8) / 2), y: r2(Yf) }, mb: back(B.mb),
    labels: labels.map(l => ({ text: l.text, at: back(l.at) })), oil: own ? P.oil : 0,
    plan: { cells: cellsOf(P), coil: K, loss: lossOf(P.mvar), fans: fansOf(P.mvar), kv, amps: Ib, coolers: C.n, S, wall: -m, zw: Z.zw },
    // (the building's slab, containers stand over the rock; the bund's own paving is counted with it)
    works: { paved: hall ? r2(2 * B.front * -B.back) : 0, wall: r2((B.wall ? 2 * B.wall.y * B.wall.h : 0) + (own && P.fw !== 'none' ? (P.fw === 'both' ? 2 : 1) * (2 * T.bund.bx + 1.2) * tP.fwH : 0)) },
  };
  if (own) {
    const h = tP.W / 2 + 0.6;
    out.oilAt = [xT - m - h, -T.foot.y, xT - m + h, T.foot.y];
    out.bund = Object.assign({}, T.bund, { at: [xT - m, 0] });
    out.mass = T.mass; out.tx = tP; out.consTop = T.consTop;
  }
  return out;
}

/* A charging resistor over the bypass breaker, from the posts one side of it to the posts the other: a
   porcelain tube with the element wound in it. It limits the inrush while the cells' capacitors fill;
   then the breaker closes across it. */
function resistor(g, a, b, r) {
  const d = new Detail(g), h = 0.72, z = a[2] + h, L = b[0] - a[0], e = Math.max(0.12, L / 2 - 0.62);
  for (const [p, s] of [[a, 1], [b, -1]]) { g.tube([p, [p[0], p[1], z], [p[0] + s * e, p[1], z]], 0.02, 'cond'); tee(g, p, r); }
  flat(g.cylAx([a[0] + e, a[1], z], [b[0] - e, b[1], z], 0.09, 'porcg'));
  const len = L - 2 * e, n = Math.round(len / 0.05), prof = [[0, 0.07]];
  for (let i = 0; i < n; i++) prof.push([len * (i + 0.15) / n, 0.074], [len * (i + 0.5) / n, 0.09], [len * (i + 0.85) / n, 0.074]);
  d.rev([a[0] + e, a[1], z], X, [...prof, [len, 0.07]], 'porcg', 16);
  for (const [x, s] of [[a[0] + e, 1], [b[0] - e, -1]]) d.rev([x, a[1], z], [s, 0, 0], [[-0.035, 0], [-0.035, 0.08], [0.03, 0.095], [0.045, 0.095], [0.045, 0.07]], 'alu', 16);
}

/* A wall bushing (IEC 60137) through the wall at y, z: silicone on both sides, its flange on an
   aluminium plate over the opening. Gives its outer end; its inner end is a little shorter. */
function wallBushing(g, y, z, wt, c, I) {
  const d = new Detail(g), L = c.ins, R = insR(L), r = clamp(0.024 + I / 80000, 0.03, 0.055), rc = Math.max(R.rc * 1.5, r + 0.03);
  for (const [x, s, k] of [[0, 1, 1], [-wt, -1, 0.85]]) {
    const at = v => [x + s * v, y, z];
    d.box(x + s * 0.008, y, z - 0.31, 0.016, 0.62, 0.62, 'alu');
    bolts(g, [-1, 1].flatMap(a => [-1, 0, 1].map(b => [x + s * 0.016, y + a * 0.27, z + b * 0.25])), [s, 0, 0], 0.012);
    d.rev(at(0.016), [s, 0, 0], [[0, rc + 0.1], [0.022, rc + 0.1], [0.03, rc + 0.04], [0.09, rc + 0.02], [0.09, 0]], 'alu', 24);
    boltCircle(g, at(0.038), rc + 0.07, 8, [s, 0, 0], 0.011);
    g.insAx(at(0.1), at(0.1 + L * k), rc + 0.055, rc, 'poly');
    d.rev(at(0.1 + L * k), [s, 0, 0], [[-0.02, rc + 0.01], [0.03, rc + 0.01], [0.045, r + 0.01], [0.045, 0]], 'alu', 20);
    g.cylAx(at(0.12 + L * k), at(0.27 + L * k), r, 'alu');
  }
  flat(g.box(-wt / 2, y, z - 0.31, wt - 0.01, 0.6, 0.62, 'alu'));
  return [0.24 + L, y, z];
}

/* ---- The phase reactors ------------------------------------------------------------------------- */
/* An air core coil: aluminium wound in resin, in concentric packages with cooling ducts between them,
   between two spiders of blades on edge that carry the current in and out. p the middle of its foot.
   turn: the arm to the wall is the next one to the side (-1, 1) from the middle. xo and in: where its leads
   land on the arms to the bus and to the wall, dir the way that arm points; zb, zt: the pads at foot and head. */
function coil(g, p, K, hood, turn = 0) {
  const d = new Detail(g), [x, y, z] = p, R = K.D / 2, H = K.H, wind = 0.034, duct = 0.03, arms = 12, bl = 0.09, a0 = i => i * 2 * Math.PI / arms;
  flat(g.cyl(x, y, z, R, H, 'coil')).bore = R - wind;
  for (let i = 0; i < K.packs; i++) d.cyl(x, y, z, R - i * (wind + duct), H, 'enamel').bore = R - i * (wind + duct) - wind;
  // The spiders, at the coil's head and foot
  const star = Array.from({ length: arms }, (_, i) => {
    const a = a0(i), C = Math.cos(a), S = Math.sin(a), r = R + 0.02, t = 0.007, b = a + Math.PI / arms, q = t / Math.sin(Math.PI / arms);
    return [[r * C + t * S, r * S - t * C], [r * C - t * S, r * S + t * C], [q * Math.cos(b), q * Math.sin(b)]];
  }).flat();
  for (const v of [z - bl, z + H]) { d.ext([x, y, v], UP, bl, star, 'alu', { u: X }); d.cyl(x, y, v, 0.07, bl, 'alu'); flat(g.cyl(x, y, v, R * 0.96, bl, 'alu')); }
  // Glass fibre sticks keep the ducts open; ties hold the two spiders together
  for (let i = 0; i < arms; i++) {
    const a = a0(i + 0.5), q = R - wind - duct / 2, b = a0(i);
    d.box(x + q * Math.cos(a), y + q * Math.sin(a), z + 0.004, duct, 0.014, H - 0.004, 'sign', a);
    if (!(i % 2)) d.box(x + (R + 0.006) * Math.cos(b), y + (R + 0.006) * Math.sin(b), z, 0.008, 0.05, H, 'sign', b);
  }
  const tz = [z - bl / 2, z + H + bl / 2], ai = Math.PI - turn * Math.PI / 6, dir = [Math.cos(ai), Math.sin(ai)];
  for (const v of tz) for (const a of [[1, 0], dir]) bolts(g, palm(g, [x + a[0] * (R + 0.01), y + a[1] * (R + 0.01), v], [...a, 0], UP, 0.15, 0.12, 0.014), UP, 0.012);
  // A sound shield: a glass fibre drum round it, open at foot and head for the air, held off the coil on brackets
  if (hood) {
    const r = R + 0.16, h0 = z - 0.02, h = H + 0.1;
    d.cyl(x, y, h0, r + 0.03, h, 'sign').bore = r;
    for (const v of [h0 + 0.1, h0 + h - 0.16]) d.cyl(x, y, v, r + 0.045, 0.06, 'paint').bore = r + 0.028;
    for (let i = 0; i < 6; i++) { const a = a0(2 * i + 1); for (const v of [z + 0.1, z + H - 0.1]) d.box(x + (R + 0.085) * Math.cos(a), y + (R + 0.085) * Math.sin(a), v, 0.17, 0.05, 0.03, 'sign', a); }
    flat(g.cyl(x, y, h0, r + 0.03, h, 'paint'));
  }
  return { xo: x + R + 0.11, in: [x + dir[0] * (R + 0.11), y + dir[1] * (R + 0.11)], dir, zb: tz[0] + 0.012, zt: tz[1] + 0.012 };
}
const around = (K, n, f) => { for (let i = 0; i < n; i++) { const a = (i + 0.5) * 2 * Math.PI / n; f(K.D * 0.36 * Math.cos(a), K.D * 0.36 * Math.sin(a), a); } };
const postsOf = K => (K.D > 1.6 ? 8 : 6);
/* What a coil stands on: post insulators on aluminium columns, each earthed on its own, so no closed
   loop of metal lies under the coil */
function coilPosts(g, [x, y], z, K, c) {
  const R = insR(c.ins), feet = [], heads = [], zi = z - 0.09 - c.ins - 0.02;
  g.slab(Array.from({ length: 24 }, (_, i) => { const a = i * Math.PI / 12, r = K.D / 2 + 0.45; return [x + r * Math.cos(a), y + r * Math.sin(a)]; }), 0, 0.2, 'conc');
  around(K, postsOf(K), (dx, dy, a) => {
    const X0 = x + dx, Y0 = y + dy, s0 = Math.sign(Math.cos(a));
    g.box(X0, Y0, 0.2, 0.22, 0.22, 0.02, 'alu'); g.cyl(X0, Y0, 0.22, 0.07, zi - 0.24, 'alu', 0.055); g.box(X0, Y0, zi - 0.02, 0.17, 0.17, 0.02, 'alu');
    g.ins(X0, Y0, zi, c.ins, R.r * 0.78, R.rc * 0.8);
    g.box(X0, Y0, zi + c.ins, 0.13, 0.13, 0.02, 'alu');
    for (const s of [-1, 1]) for (const e of [-1, 1]) feet.push([X0 + s * 0.085, Y0 + e * 0.085, 0.22]);
    for (const s of [-1, 1]) heads.push([X0 + s * 0.065, Y0 - s * 0.065, zi]);
    riser(g, X0 + 0.075 * s0, Y0, 0.5, s0, 0);
  });
  bolts(g, feet, UP, 0.014); bolts(g, heads, UP, 0.012);
}
// Between the halves of a stacked pair: post insulators from spider to spider
function stackPosts(g, [x, y], z, K, Z) {
  const h = Z.hi, R = insR(h), z0 = z - 0.09 - h;
  around(K, postsOf(K), (dx, dy) => { g.box(x + dx, y + dy, z0 - 0.02, 0.12, 0.12, 0.03, 'alu'); g.ins(x + dx, y + dy, z0, h, R.r * 0.72, R.rc * 0.75); });
}

/* ---- The fence round the MV yard ------------------------------------------------------------------ */
/* Chain link 2.4 m high from the wall round the reactors and the switchgear, a double gate for the lorry
   that brings a coil, its lock on the earthing switch's key, and links of glass fibre so the steel
   makes no closed turn round the reactors. gaps: openings in the converter's own front to be closed. */
function yard(g, { x0, x1, yF, yb, gate, gaps }) {
  const d = new Detail(g), fh = 2.4, gw = 4, runs = [];
  const turn = yF > yb + 0.12, xs = turn ? Math.max(x0, 0) + 0.06 : x0;
  if (turn) for (const s of [-1, 1]) runs.push([[xs, s * yb], [xs, s * yF], [0, 0]]);
  runs.push([[xs, -yF], [x1, -yF], [0, -1]], [[xs, yF], [gate - gw / 2, yF], [0, 1]], [[gate + gw / 2, yF], [x1, yF], [0, 1]], [[x1, -yF], [x1, yF], [1, 0]]);
  for (const [a, b] of gaps || []) runs.push([[0.06, a], [0.06, b], [0, 0]]);
  for (const [a, b, out] of runs) {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]), k = Math.max(1, Math.round(L / 2.6)), al = Math.abs(b[0] - a[0]) > 0.01, on = t => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    if (L < 0.12) continue;
    for (let i = 0; i <= k; i++) { const p = on(i / k); g.cyl(p[0], p[1], 0, 0.035, fh, 'steel'); d.cyl(p[0], p[1], fh, 0.04, 0.02, 'galv'); d.cyl(p[0], p[1], -0.02, 0.13, 0.06, 'conc'); }
    for (let i = 0; i < k; i++) {
      // (the panels at the front corners are glass fibre)
      const p = on((i + 0.5) / k), w = L / k - 0.08, grp = out[0] && k > 2 && (i === 0 || i === k - 1), S = (u, v) => (al ? [u, v] : [v, u]);
      if (grp) { g.box(p[0], p[1], 0.08, ...S(w + 0.02, 0.03), fh - 0.12, 'sign').only3d = true; flat(g.box(p[0], p[1], 0.08, ...S(w + 0.02, 0.03), fh - 0.12, 'fence')); for (const v of [0.35, 1.2, 2.05]) d.box(p[0], p[1], v, ...S(w + 0.02, 0.05), 0.05, 'paint'); }
      else { g.box(p[0], p[1], 0.05, ...S(w + 0.08, 0.03), fh - 0.1, 'fence'); d.cylAx([...on(i / k), fh - 0.05], [...on((i + 1) / k), fh - 0.05], 0.02, 'galv'); }
    }
    if (out[0] || out[1]) { const p = on((Math.floor(k / 2) + 0.5) / k); placard(g, [p[0] + out[0] * 0.02, p[1] + out[1] * 0.02, 1.6], [...out, 0], 0.45, 0.3, 'hv', { back: 'sign' }); }
  }
  for (const s of [-1, 1]) riser(g, x1 - 0.045, s * yF, 0.3, -1, 0);
  // The gate, its two leaves shut
  for (const s of [-1, 1]) {
    const w = gw / 2 - 0.1, x = gate + s * gw / 4, y = yF + 0.02;
    riser(g, gate + s * (gw / 2 + 0.045), yF, 0.3, s, 0);
    flat(g.box(x, y, 0.1, w, 0.05, fh - 0.2, 'gate')); d.box(x, y, 0.1, w, 0.018, fh - 0.2, 'fence');
    for (const z of [0.1, fh / 2, fh - 0.15]) d.box(x, y, z, w, 0.05, 0.05, 'gate');
    for (const e of [-1, 1]) d.box(x + e * (w / 2 - 0.022), y, 0.1, 0.044, 0.05, fh - 0.2, 'gate');
    d.cylAx([x + s * w / 2, y, 0.15], [x - s * w / 2, y, fh - 0.15], 0.018, 'gate');
    for (const z of [0.3, fh - 0.45]) d.cyl(gate + s * (gw / 2 - 0.03), y, z, 0.042, 0.12, 'steelw');
  }
  d.box(gate, yF + 0.06, 1.12, 0.26, 0.036, 0.1, 'steelw'); d.box(gate + 0.09, yF + 0.09, 1.04, 0.09, 0.04, 0.12, 'brass');   // the key lock
  placard(g, [gate - gw / 4, yF + 0.044, 1.42], [0, 1, 0], 0.45, 0.3, 'hv', { back: 'sign' });
}

/* ---- The cells ----------------------------------------------------------------------------------- */
/* A row of cells along ax from u0 towards dir, cols long and T tiers high, on post insulators; front the
   way their covers face across the row. The string runs up and down the columns from the first. n: how
   many cells it has. Gives the ends of its string. */
function cellRow(g, { ax, u0, dir, v, front, cols, T, n, z0, ins, C }) {
  const d = new Detail(g), at = (u, w, z) => (ax === 'x' ? [u0 + dir * u, v + front * w, z] : [v + front * w, u0 + dir * u, z]);
  const L = cols * C.p, w = C.p - 0.08, D = C.d / 2, zi = z0 + 0.12, zb = zi + ins, R = insR(ins), nn = ax === 'x' ? [0, front, 0] : [front, 0, 0];
  const box = (u, w, z, a, b, h, m, to = d) => { const p = at(u, w, z); return to.box(p[0], p[1], z, ...(ax === 'x' ? [a, b] : [b, a]), h, m); };
  // Its feet and the frame they carry; posts of glass fibre up through the tiers
  const k = Math.max(1, Math.ceil(L / 2.4)), ends = [];
  for (let i = 0; i <= k; i++) for (const s of [-1, 1]) {
    const u = 0.08 + (L - 0.16) * i / k, p = at(u, s * (D - 0.115), 0);
    d.box(p[0], p[1], z0, 0.2, 0.2, 0.12, 'galv'); g.ins(p[0], p[1], zi, ins, R.r * 0.72, R.rc * 0.8).only3d = true;
    box(u, s * (D - 0.035), zb, 0.07, 0.05, T * C.tier - 0.12, 'sign');
    if (s < 0) box(u, -D - 0.05, zb + 0.06, 0.05, 0.22, 0.03, 'sign');        // the clip that holds the coolant headers to it
  }
  flat(box(L / 2, 0, z0, L, C.d, ins + 0.2 + T * C.tier, 'cab', g));
  for (let t = 0; t < T; t++) for (const s of [-1, 1]) box(L / 2, s * (D - 0.145), zb + t * C.tier, L, 0.06, 0.1, 'sign');
  let m = 0;
  for (let i = 0; i < cols; i++) for (let t = 0; t < T; t++) {
    if (m++ >= n) break;
    const z = zb + (i % 2 ? T - 1 - t : t) * C.tier + 0.1, u = (i + 0.5) * C.p;
    box(u, -0.06, z, w, C.d - 0.2, C.h, 'inox');                          // the capacitor's case
    box(u, D - 0.135, z + 0.02, w - 0.04, 0.2, C.h - 0.06, 'cab');        // the bridge in front of it
    const f = face(g, at(u, D - 0.035, z), nn);
    f.panel(0, 0.1, w * 0.42, 0.17, 0, 0.012, 'steelw'); f.panel(w * 0.33, 0.12, w * 0.12, 0.12, 0, 0.014, 'indO');
    for (const s of [-1, 1]) f.panel(s * w * 0.33, C.h - 0.15, w * 0.13, 0.05, 0, 0.03, 'cu');
    ends.push(at(u, D - 0.005, z + C.h - 0.13));
  }
  // The string from cell to cell: copper up the column, over to the next at its head or foot
  for (let i = 1; i < ends.length; i++) d.tube([ends[i - 1], ends[i]], 0.018, 'cu');
  // Cooling: a header each way along the foot, plastic risers at the row's back
  for (const s of [0.045, 0.12]) d.cylAx(at(0, -D - s, zb + 0.05), at(L, -D - s, zb + 0.05), 0.032, 'poly');
  for (let i = 0; i < cols; i++) { const p = at((i + 0.5) * C.p, -D - 0.025, 0); d.cyl(p[0], p[1], zb, 0.016, (T - 1) * C.tier + 0.4, 'poly'); }
  return { first: ends[0], last: ends[ends.length - 1], back: at(L, -D - 0.12, zb + 0.05), z: zb + 0.05 };
}

/* ---- The converter in a building ----------------------------------------------------------------- */
/* The valve hall behind the wall with the bushings, as wide as the three branches, and a lower annexe
   across its back: the cooling plant, LV and batteries, and control. */
function building(g, P, Z, { S, wall, labels }) {
  const d = new Detail(g), c = Z.c, F = FLOOR.hall, t = 0.25, wt = wall ? 0.35 : t, W = r2(3 * S + 1.4), D = P.hallD, H = Math.max(P.hallH, Z.zw + 1.2), Ha = 4.2, A = 7.5;
  const xb = -D, xe = -D - A, y0 = -W / 2, y1 = W / 2, yi = W / 2 - t, up = 0.6, ti = 0.2, skin = { skin: true };
  g.box((xe - 1) / 2, 0, 0, -(xe - 1), W + 2, 0.1, 'conc');
  g.box(xe / 2, 0, 0, -xe + 0.05, W + 0.1, F, 'conc');
  riser(g, -0.6, y1 + 0.06, F + 0.4, 0, 1); riser(g, xe - 0.06, y0 + 0.5, F + 0.4, -1, 0);
  // Openings: the doors a cell's trolley goes through, the escape, one to each room of the annexe
  const third = (W - 2 * t) / 3, big = Math.min(3, D - 3), hd = Math.min(H - 1, F + 3);
  const sideOp = { a: -D + 1.1, b: -D + 1.1 + big, type: 'door', leaves: 2, side: 1, head: hd, hinges: 3, room: 'valve' }, esc = { a: -D + 1.4, b: -D + 2.4, type: 'door', side: -1, head: F + 2.1, hinges: 3 };
  const cool = { a: xe + 1.4, b: xe + 3.4, type: 'door', leaves: 2, side: -1, head: F + 2.5, hinges: 3, room: 'cool' }, ctl = { a: xe + 1.9, b: xe + 2.9, type: 'door', side: 1, head: F + 2.1, hinges: 3, room: 'relay', main: 1 };
  const lv = { a: -0.5, b: 0.5, type: 'door', side: -1, head: F + 2.1, hinges: 3, room: 'lv' }, win = { a: yi - third / 2 - 0.6, b: yi - third / 2 + 0.6, type: 'win', sill: F + 1, head: F + 2.2, side: -1 };
  // The wall with the bushings, a fire wall where it is asked to be one, then the others up to the parapets
  const ov = wall ? 1.0 : 0, Hf = H + up + 0.9;
  if (wall) fireWall(g, d, -wt / 2, wt, W + 2 * ov, Hf);
  else wallRun(g, 'y', -wt / 2, y0, y1, wt, F, H + up, [], F, skin);
  wallRun(g, 'x', y1 - t / 2, xb, -wt, t, F, H + up, [sideOp], F, skin);
  wallRun(g, 'x', y0 + t / 2, xb, -wt, t, F, H + up, [esc], F, skin);
  wallRun(g, 'y', xb - t / 2, y0, y1, t, F, H + up, [{ a: yi - 1.6, b: yi - 0.6, type: 'door', side: -1, head: F + 2.1 }], F, skin);
  wallRun(g, 'x', y1 - t / 2, xe, xb - t, t, F, Ha + 0.4, [ctl], F, skin);
  wallRun(g, 'x', y0 + t / 2, xe, xb - t, t, F, Ha + 0.4, [cool], F, skin);
  wallRun(g, 'y', xe + t / 2, y0 + t, y1 - t, t, F, Ha + 0.4, [lv, win], F, skin);
  const yp = [y0 + t + third, y1 - t - third], doors = [{ a: xb - t - 1.4, b: xb - t - 0.4, type: 'door', side: 1, head: F + 2.1 }];
  for (const y of yp) wallRun(g, 'x', y, xe + t, xb - t, 0.15, F, Ha - 0.2, doors, F);
  // Roofs, lifted off in the 3D view with the others
  const lid = q => Object.assign(q, { noPlan: 1, lid: 1 }), n = Math.ceil(W / 6);
  for (let i = 0; i < n; i++) {
    const y = y0 + t + (W - 2 * t) * (i + 0.5) / n, w = (W - 2 * t) / n;
    lid(g.box((xb - wt) / 2, y, H - ti, D - wt, w, ti, 'roof')); lid(g.box(xb - t - (A - 2 * t) / 2, y, Ha - ti, A - 2 * t, w, ti, 'roof'));
  }
  // Steel beams under the hall's roof
  for (let i = 1, k = Math.max(3, Math.round(W / 4)); i < k; i++) { const y = y0 + W * i / k; lid(steel(d, [xb, y, H - ti - 0.18], [-wt, y, H - ti - 0.18], heb(0.3), UP, 'steel')); }
  // Copings on the parapets
  const cope = (x, y, dx, dy, z) => { g.box(x, y, z, dx, dy, 0.05, 'conc').noPlan = 1; };
  for (const s of [-1, 1]) { cope((xb - wt) / 2, s * (y1 - t / 2), D - wt, t + 0.06, H + up); cope(xe + (A - t) / 2, s * (y1 - t / 2), A - t, t + 0.06, Ha + 0.4); }
  cope(xb - t / 2, 0, t + 0.06, W, H + up); cope(xe + t / 2, 0, t + 0.06, W, Ha + 0.4); if (!wall) cope(-t / 2, 0, t + 0.06, W, H + up);
  // Joints between the panels of the long walls
  for (const s of [-1, 1]) for (let i = 1, k = Math.ceil(D / 3.5); i < k; i++) { const x = -D * i / k, o = s > 0 ? sideOp : esc; if (x < o.a - 0.1 || x > o.b + 0.1) d.box(x, s * W / 2, F, 0.018, 0.004, H + up - F, 'porcg'); }
  if (!wall) for (const y of [-S / 2, S / 2]) d.box(0, y, F, 0.004, 0.018, H + up - F, 'porcg');
  // Rainwater: a hopper and a downpipe at each corner
  for (const [x, y, z] of [[-0.45, y1, H], [-0.45, y0, H], [xe + 0.25, y1, Ha], [xe + 0.25, y0, Ha]]) {
    const s = Math.sign(y);
    d.cyl(x, y + s * 0.1, 0.1, 0.05, z - 0.12, 'paint'); d.box(x, y + s * 0.09, z - 0.05, 0.24, 0.18, 0.24, 'paint');
    for (let v = 1; v < z - 0.3; v += 1.6) d.box(x, y + s * 0.05, v, 0.14, 0.1, 0.035, 'galv');
  }
  // Steps and signs at the outside doors, a lamp over each
  step(g, d, 'x', y1, 1, sideOp, F, 'ramp'); step(g, d, 'x', y0, -1, esc, F); step(g, d, 'x', y0, -1, cool, F, 'ramp'); step(g, d, 'x', y1, 1, ctl, F); step(g, d, 'y', xe, -1, lv, F);
  const sign = (p, n1, room) => placard(g, p, n1, 0.45, 0.225, 'room', { room });
  sign([sideOp.b + 0.45, y1 + 0.001, F + 1.6], Y, 'valve'); sign([cool.b + 0.45, y0 - 0.001, F + 1.6], [0, -1, 0], 'cool'); sign([ctl.b + 0.45, y1 + 0.001, F + 1.6], Y, 'relay'); sign([xe - 0.001, lv.b + 0.45, F + 1.6], [-1, 0, 0], 'lv');
  placard(g, [sideOp.b + 0.45, y1 + 0.001, F + 2.05], Y, 0.45, 0.3, 'hv', { back: 'sign' });
  placard(g, [ctl.b + 0.5, y1 + 0.004, F + 1.15], Y, 0.42, 0.3, 'np', { back: 'steelw' });
  // Air for the hall: a handling unit on its slab at the side, its duct through the wall, an outlet the other side
  ahu(g, d, clamp((sideOp.b + 0.9 - wt) / 2, sideOp.b + 1.75, -1.4), y1, H, F);
  louvres(g, 'x', -D / 2 + 0.6, y0 - 0.012, H - 1.2, 1.4, 0.7); d.box(-D / 2 + 0.6, y0 - 0.005, H - 1.24, 1.5, 0.02, 0.78, 'steelw');

  // ---- The cells: each branch two rows, out along one and back along the other
  const nc = cellsOf(P), CC = { ...CELL.hall, p: cellW(P) }, xh = -wt - 1.25 - c.ins, { T, cols } = rackOf(Math.ceil(nc / 2), tiersOf(H), Math.floor((D + xh - 1.0) / CC.p));
  const ends = [-S, 0, S].map(y => [-1, 1].map(s => cellRow(g, { ax: 'x', u0: xh, dir: -1, v: y + s * S / 4, front: -s, cols, T, n: Math.min(cols * T, s < 0 ? Math.ceil(nc / 2) : Math.floor(nc / 2)), z0: F, ins: c.ins, C: CC })));
  const xm = (xe + xb) / 2;
  labels.push({ text: 'Valve hall', at: [xb + 1.1, 0, F] }, { text: 'Cooling plant', at: [xm - 0.2, y0 + t + third / 2, F] }, { text: 'LVAC and DC', at: [xm, 0, F] }, { text: 'Control', at: [xm + 0.3, y1 - t - third / 2, F] });
  // The rows' two far ends joined, and their coolant led back to the plant through the wall behind
  for (const [a, b] of ends) {
    const p = a.last, q = b.last; d.tube([p, [p[0] - 0.05, p[1], p[2] + 0.25], [q[0] - 0.05, q[1], q[2] + 0.25], q], 0.025, 'cu');
    for (const r of [a, b]) d.cylAx(r.back, [xb + 0.35, r.back[1], r.back[2]], 0.035, 'poly');
  }
  const zm = ends[0][0].back[2], ym = [ends[0][0].back[1], ends[2][1].back[1]], ypl = y0 + t + 1.1;
  for (const [x, z] of [[xb + 0.35, zm], [xb + 0.2, zm - 0.18]]) { d.cylAx([x, Math.min(ypl, ym[0]), z], [x, ym[1], z], 0.05, 'poly'); d.cylAx([x, ypl, z], [xb - t - 0.6, ypl, z], 0.05, 'inox'); }

  // ---- The annexe: pumps and the water plant; boards and batteries; control
  plantRoom(g, d, xe + t, y0 + t, yp[0], F, [xe, ypl]);
  for (let i = 0; i < 4; i++) panel(g, 'x', xm - 1.2 + i * 0.8, yp[0] + 0.45, 0.8, 0.6, 2.1, F, 'cab', 1);
  for (let i = 0; i < 2; i++) battery(g, d, xm - 1.0 + i * 1.7, yp[1] - 0.5, F);
  for (let i = 0; i < 5; i++) panel(g, 'x', xm - 1.5 + i * 0.8, yp[1] + 0.9, 0.8, 0.8, 2.1, F, 'cab', 1);
  // The operator's desk under the window
  const xk = xe + t + 0.45, yk = y1 - t - third / 2;
  g.box(xk, yk, F, 0.8, 1.6, 0.75, 'cab');
  for (const s of [-1, 1]) { const y = yk + s * 0.36; d.box(xk - 0.15, y, F + 0.75, 0.16, 0.2, 0.12, 'steelw'); d.box(xk - 0.15, y, F + 0.85, 0.04, 0.6, 0.36, 'steelw'); d.box(xk - 0.125, y, F + 0.87, 0.012, 0.55, 0.31, 'glass'); }

  // Its terminal box, on the wall by the control room, where the station's cables come in
  const mb = [Math.min(xb - 0.55, ctl.b + 1.6), y1 + 0.32, 0];
  cabinet(g, mb[0], mb[1], F + 0.3, 0.7, 0.4, 1.2, false); hatch(g, [mb[0], mb[1] + 0.2, F + 0.35], Y, 0.65, 1.1);
  for (const s of [-1, 1]) d.box(mb[0] + s * 0.28, mb[1], 0.1, 0.06, 0.3, F + 0.2, 'galv');
  d.cyl(mb[0], mb[1], -0.05, 0.05, F + 0.36, 'steelw');

  return {
    half: r2(W / 2 + 1.85), front: W / 2, back: xe, wt, wall: wall ? { x: -wt / 2, y: W / 2 + ov, h: Hf } : null, gaps: [], mb: [mb[0], mb[1] + 0.2, 0], pipes: [xe, ypl], pz: F, width: W,
    // From a bushing's inner end to the first cell of its row, by a corner over the aisle
    join(inner) { for (const q of inner) { const p = [-wt - 0.24 - 0.85 * c.ins, q.y, Z.zw], e = ends[q.i][q.j < 0 ? 0 : 1].first, x = e[0] + CC.p / 2 + 0.12; d.tube([p, [x, p[1], p[2]], [x, e[1], Math.max(e[2] + 0.2, p[2] - 0.6)], e], 0.035, 'alu'); } },
  };
}
// A fire wall of precast panels, its middle plane at x: w long, h high under its coping
function fireWall(g, d, x, t, w, h) {
  g.box(x, 0, 0, t, w, h, 'wall'); g.box(x, 0, h, t + 0.12, w + 0.12, 0.1, 'conc').noPlan = 1;
  for (let i = 1, n = Math.round(w / 3); i < n; i++) d.box(x + t / 2, -w / 2 + w * i / n, 0, 0.004, 0.02, h, 'porcg');
  for (let z = 1.2; z < h - 0.4; z += 1.2) d.box(x + t / 2, 0, z, 0.004, w, 0.016, 'porcg');
}
// Batteries on a rack of two tiers
function battery(g, d, x, y, F) {
  g.box(x, y, F, 1.5, 0.6, 1.5, 'batt').planOnly = 1;
  for (const z of [0.12, 0.72]) { d.box(x, y, F + z, 1.5, 0.6, 0.05, 'steelw'); for (let j = 0; j < 7; j++) d.box(x - 0.63 + j * 0.21, y, F + z + 0.05, 0.19, 0.5, 0.36, 'batt'); }
  for (const a of [-1, 1]) for (const b of [-1, 1]) d.box(x + a * 0.73, y + b * 0.28, F, 0.04, 0.04, 1.2, 'steelw');
}

// Steps or a ramp from an outside door's landing, a lamp and a hood on the wall over it
function step(g, d, ax, c, s, o, F, kind) {
  const u = (o.a + o.b) / 2, w = o.b - o.a + 0.5, put = (v, dv, z, h, m, to = g) => (ax === 'x' ? to.box(u, c + s * v, z, w, dv, h, m) : to.box(c + s * v, u, z, dv, w, h, m));
  const h = F - 0.1;
  if (kind === 'ramp') {
    put(0.15, 0.3, 0.1, h, 'conc');
    const run = 1.2, base = ax === 'x' ? [u - w / 2, c + s * 0.3, 0.1] : [c + s * 0.3, u - w / 2, 0.1];
    Object.assign(d.ext(base, ax === 'x' ? X : Y, w, s > 0 ? [[0, 0], [run, 0], [run, 0.004], [0, h]] : [[0, 0], [0, h], [-run, 0.004], [-run, 0]], 'conc', { u: ax === 'x' ? Y : X }), { noWalk: true });
    flat(put(0.3 + run / 2, run, 0.1, h / 2, 'conc'));
  } else { put(0.4, 0.8, 0.1, h, 'conc'); put(0.95, 0.3, 0.1, h / 2, 'conc'); }
  put(0.05, 0.1, o.head + 0.12, 0.14, 'alu', d); put(0.3, 0.6, o.head + 0.3, 0.05, 'roof', d);
}
// The hall's air handling unit against its side wall: filters, fan and coil in one casing, the duct turned into the wall
function ahu(g, d, x, y, H, F) {
  const w = 1.7, dp = 1.2, h = 1.6, y0 = y + 0.35, yc = y0 + dp / 2, zd = Math.min(H - 1.4, F + 3.4), run = 0.35 + dp / 2 + 0.3;
  g.box(x, yc, 0.1, w + 0.2, dp + 0.2, 0.12, 'conc'); g.box(x, yc, 0.3, w, dp, h, 'cab');
  for (const s of [-1, 1]) d.box(x + s * (w / 2 - 0.1), yc, 0.22, 0.08, dp, 0.08, 'galv');
  for (const u of [-0.42, 0.42]) hatch(g, [x + u, y0 + dp, 0.38], Y, 0.74, 1.4);
  for (let i = 0; i < 9; i++) d.box(x + w / 2 + 0.01, yc, 0.55 + i * 0.12, 0.03, dp * 0.75, 0.04, 'steelw');
  g.box(x, yc, 0.3 + h, 0.7, 0.6, zd - 0.3 - h + 0.3, 'galv'); g.box(x, y + run / 2 - 0.05, zd - 0.3, 0.7, run, 0.6, 'galv');
  for (let z = 0.3 + h + 0.4; z < zd - 0.35; z += 0.8) d.box(x, yc, z, 0.76, 0.66, 0.03, 'galv');
}
/* The water plant: two pumps on a skid, one in use, the deioniser and the expansion vessel, the three
   way valve, the mains out to the coolers. x0 the inner face of the wall they leave by, out that wall's
   outer face and where along it. */
function plantRoom(g, d, x0, y0, y1, F, out, slim) {
  const xm = x0 + (slim ? 1.3 : 1.75), y = (y0 + y1) / 2 + 0.35, zp = F + 0.62, z = zp - 0.1;
  g.box(xm, y, F, 2.4, 1.5, 0.14, 'galv');
  for (const s of [-1, 1]) {
    const v = y + s * 0.42;
    d.box(xm - 0.1, v, F + 0.14, 1.1, 0.4, z - F - 0.3, 'steel'); g.cylAx([xm - 0.62, v, z], [xm - 0.02, v, z], 0.17, 'cab');
    for (let i = 0; i < 6; i++) d.cylAx([xm - 0.56 + i * 0.09, v, z], [xm - 0.545 + i * 0.09, v, z], 0.19, 'cab');
    d.cylAx([xm - 0.02, v, z], [xm + 0.18, v, z], 0.05, 'steelw'); d.rev([xm + 0.16, v, z], X, [[0, 0.06], [0, 0.17], [0.05, 0.2], [0.16, 0.2], [0.2, 0.1], [0.3, 0.075], [0.3, 0]], 'inox', 24);
    d.cyl(xm + 0.26, v, z + 0.15, 0.05, 0.83, 'inox'); d.cylAx([xm + 0.45, v, z], [xm + 0.95, v, z], 0.055, 'inox');
    for (const e of [0.42, 0.52]) d.cyl(xm + 0.26, v, z + e, 0.09, 0.02, 'steel'); d.box(xm + 0.26, v + 0.12, z + 0.46, 0.03, 0.18, 0.02, 'valve');
  }
  d.cylAx([xm + 0.26, y - 0.5, zp + 0.88], [xm + 0.26, y + 0.5, zp + 0.88], 0.06, 'inox'); d.cylAx([xm + 0.95, y - 0.5, z], [xm + 0.95, y + 0.5, z], 0.06, 'inox');
  // The deioniser and the expansion vessel, on their feet
  // (behind the skid in a room, past its end in a container)
  for (const [a, b, r, h, m] of slim ? [[0.86, 1.15, 0.22, 1.4, 'inox'], [0.2, 1.15, 0.18, 1.2, 'tank']] : [[1.45, 0.42, 0.22, 1.4, 'inox'], [1.45, -0.35, 0.18, 1.2, 'tank']]) {
    const u = xm + a, v = y + b;
    g.cyl(u, v, F + 0.15, r, h, m).only3d = true; d.sph(u, v, F + 0.15 + h, r * 0.98, m); flat(g.cyl(u, v, F, r, h + 0.2, 'cab'));
    for (const a of [0.5, 2.6, 4.7]) d.cyl(u + r * 0.8 * Math.cos(a), v + r * 0.8 * Math.sin(a), F, 0.02, 0.2, 'steel');
    if (slim) d.tube([[xm + 0.95, y + 0.45, z], [xm + 0.95, y + 0.78, z], [u, y + 0.78, z], [u, v, z]], 0.03, 'inox'); else d.cylAx([xm + 0.95, v, z], [u, v, z], 0.03, 'inox');
  }
  // The mains to the coolers, through the back wall
  for (const [k, e] of [[0, 0.88], [0.32, 0.6]]) d.tube([[xm + 0.26, y - 0.5, zp + e], [xm + 0.26, out[1] + k, zp + e], [out[0] - 0.02, out[1] + k, zp + e]], 0.06, 'inox');
  d.cyl(xm + 0.26, y - 0.5, zp + 0.55, 0.06, 0.36, 'inox'); d.box(xm + 0.26, y - 0.5, zp + 0.68, 0.2, 0.2, 0.16, 'valve');
}

/* ---- The converter in containers ------------------------------------------------------------------ */
/* To 50 Mvar one container across the ends of the three reactors holds all the cells; above that each
   branch has its own, end on to its reactor. Behind them the one with the cooling plant and control. */
function containers(g, P, Z, { S, s2, wall, labels }) {
  const d = new Detail(g), c = Z.c, F = FLOOR.cont, one = oneBox(P), wt = wall ? 0.42 : 0.08, nc = cellsOf(P), CC = { ...CELL.cont, p: cellW(P) }, vr = 1.22 - CC.d / 2, ends = [];
  const L1 = r2(Math.max(CLEN, 2 * S + 2 * s2 + 1.6)), half = one ? L1 / 2 : S + CW / 2, x0 = wall ? -0.36 : 0, depth = one ? CW : CLEN, row = { z0: F + 0.12, ins: 0.35, C: CC };
  // Set against a fire wall where there is one: past the containers each way and over them
  if (wall) fireWall(g, d, -0.15, 0.3, 2 * half + 2, F + CH + 1.0);
  if (one) {
    container(g, d, { cx: x0 - CW / 2, cy: 0, L: L1, W: CW, H: CH, F, ax: 'y', door: 1, end: 1, ac: [0.6, L1 / 4 + 0.8], tag: true });
    // One row to a branch along the back of it, the string up and down its tiers
    const fit = Math.max(1, Math.floor((S - Z.Npp - 0.05) / CC.p)), T = Math.ceil(nc / 2) <= fit ? 2 : 3, cols = Math.min(fit, Math.ceil(nc / T)), v = x0 - CW / 2 - vr;
    for (const y of [-S, 0, S]) ends.push(cellRow(g, { ax: 'y', u0: y - cols * CC.p / 2, dir: 1, v, front: 1, cols, T, n: Math.min(nc, T * cols), ...row }));
    labels.push({ text: 'Converter', at: [x0 - 0.6, S / 2, F] });
  } else {
    // Two rows to a branch along the sides of its own, out and back as in a hall
    const fit = Math.floor((CLEN - 2.4 - c.ins) / CC.p), T = Math.ceil(nc / 4) <= fit ? 2 : 3, cols = Math.min(fit, Math.ceil(nc / 2 / T));
    [-S, 0, S].forEach((y, i) => {
      container(g, d, { cx: x0 - CLEN / 2, cy: y, L: CLEN, W: CW, H: CH, F, ax: 'x', door: 1, end: -1, roofAc: true, tag: i === 0 });
      const two = [-1, 1].map(s => cellRow(g, { ax: 'x', u0: x0 - 1.2 - c.ins, dir: -1, v: y + s * vr, front: -s, cols, T, n: Math.min(T * cols, s < 0 ? Math.ceil(nc / 2) : Math.floor(nc / 2)), ...row })), [p, q] = two.map(e => e.last);
      ends.push(two); d.tube([p, [p[0], p[1], p[2] + 0.2], [q[0], q[1], q[2] + 0.2], q], 0.025, 'cu');
    });
    labels.push({ text: 'Converter', at: [x0 - CLEN / 2, S / 2, 0.1] });
  }
  // The service container, with a way between them that the pipes and cables cross on a bridge
  const xk = x0 - depth, way = one ? 2.2 : 3.4, xs = xk - way - 1.45, Ls = CLEN, xBack = xs - 1.45, yb = -Ls / 2 + 2.6, zb = F + 2.35;
  container(g, d, { cx: xs, cy: 0, L: Ls, W: 2.9, H: 2.9, F, ax: 'y', door: 2, end: 1, ac: [Ls / 4], plate: true });
  const xh = one ? xk + 0.02 : xk - way + 0.75;                                       // the mains end at the container, or at a header across the three
  for (const k of [0, 0.22]) d.cylAx([xh - (one ? 0 : k), yb + k, zb], [xs + 1.43, yb + k, zb], 0.055, 'inox');
  d.box(xk - way / 2, yb + 0.55, zb - 0.06, way, 0.3, 0.05, 'galv'); for (const s of [-1, 1]) d.box(xk - way / 2, yb + 0.55 + s * 0.15, zb - 0.06, way, 0.012, 0.1, 'galv');
  if (!one) for (const k of [0, 0.22]) {
    const x = xh - k, ye = S + 0.95;
    d.cylAx([x, -ye, zb], [x, ye, zb], 0.055, 'inox');
    for (const y of [-S, 0, S]) d.tube([[x, y + 0.75 + k * 0.8, zb], [xk + 0.02, y + 0.75 + k * 0.8, zb]], 0.04, 'inox');
    // In by the end wall, down and along to the rows
    for (const [i, y] of [-S, 0, S].entries()) for (const [j, e] of ends[i].entries()) if (!!j === !!k) d.tube([[xk - 0.02, y + 0.75 + k * 0.8, zb], [xk + 0.25, y + 0.75 + k * 0.8, zb], [xk + 0.25, e.back[1], zb], [xk + 0.25, e.back[1], e.z], e.back], 0.032, 'poly');
  }
  else for (const [i, k] of [0.12, 0.045].entries()) {
    const x = x0 - CW / 2 - vr - CC.d / 2 - k, z = ends[0].z;
    d.cylAx([x, ends[0].back[1] - 1, z], [x, ends[2].back[1], z], 0.032, 'poly'); d.tube([[xk - 0.02, yb + i * 0.22, zb], [x, yb + i * 0.22, zb], [x, yb + i * 0.22, z]], 0.032, 'poly');
  }
  if (!one) for (const y of [-S - 0.8, -S / 2, S / 2, S + 0.8]) { d.cyl(xh - 0.11, y, 0, 0.05, zb - 0.06, 'galv'); d.box(xh - 0.11, y, zb - 0.1, 0.45, 0.08, 0.045, 'galv'); d.box(xh - 0.11, y, 0, 0.3, 0.3, 0.1, 'conc'); }
  g.box(xs, 0, 0, 3.6, Ls + 0.8, 0.08, 'conc');
  // Inside it: the pumps at one end, the boards along the back at the other
  plantRoom(g, d, xs - 1.4, -Ls / 2 + 1.3, -Ls / 2 + 4.6, F + 0.12, [xBack, yb], true);
  for (let i = 0; i < 6; i++) panel(g, 'y', 0.4 + i * 0.8, xs - 1.05, 0.8, 0.6, 2.05, F + 0.12, 'cab', 1);
  labels.push({ text: 'Cooling plant', at: [xs, -Ls / 2 + 2.9, F] }, { text: 'Control', at: [xs + 0.3, 2.4, F] });
  // Its terminal box, on a stand at the end of the service container
  const mb = [xs + 0.95, Ls / 2 + 0.6, 0];
  pad(g, mb[0], mb[1], 0.9, 0.1); cabinet(g, mb[0], mb[1], 0.55, 0.8, 0.45, 1.2, false); hatch(g, [mb[0], mb[1] + 0.225, 0.6], Y, 0.74, 1.08);
  for (const s of [-1, 1]) d.box(mb[0] + s * 0.33, mb[1], 0.1, 0.06, 0.35, 0.45, 'galv');
  d.cyl(mb[0], mb[1], -0.05, 0.05, 0.62, 'steelw');
  return {
    half: r2(Math.max(half + (one ? 2.0 : 0.6), Ls / 2 + 2.0)), front: half, back: xBack, wt, wall: wall ? { x: -0.15, y: half + 1, h: F + CH + 1 } : null,
    gaps: one || wall ? [] : [[-S + CW / 2, -CW / 2], [CW / 2, S - CW / 2]], mb: [mb[0], mb[1] + 0.25, 0], pipes: [xBack, yb], pz: F + 0.12, width: Math.max(2 * half, Ls),
    join(inner) {
      for (const q of inner) {
        const a = [-wt - 0.24 - 0.85 * c.ins, q.y, Z.zw], R = ends[q.i], e = one ? (q.j < 0 ? R.first : R.last) : R[q.j < 0 ? 0 : 1].first, x = e[0] + CC.p / 2 + 0.1;
        d.tube(one ? [a, [a[0], e[1], a[2]], [a[0] - 0.05, e[1], e[2]], e] : [a, [x, a[1], a[2]], [x, e[1], e[2]], e], 0.03, 'alu');
      }
    },
  };
}
/* One container: a welded steel box on a frame, its long sides corrugated, painted white, standing on
   concrete strips. cx, cy its middle, L along ax. door: how many on its end or side; end: the end they
   are at. */
function container(g, d, { cx, cy, L, W, H, F, ax, door, end, ac = [], roofAc, tag, plate }) {
  const P = (u, v) => (ax === 'x' ? [cx + u, cy + v] : [cx + v, cy + u]), box = (u, v, z, a, b, h, m, to = d) => to.box(...P(u, v), z, ...(ax === 'x' ? [a, b] : [b, a]), h, m);
  const uDir = ax === 'x' ? X : Y, vDir = ax === 'x' ? Y : X;
  for (const u of [-L / 2 + 0.3, 0, L / 2 - 0.3]) { box(u, 0, 0, 0.5, W + 0.4, F - 0.15, 'conc', g); box(u, 0, F - 0.15, 0.3, W + 0.1, 0.03, 'galv'); }
  riser(g, ...P(-L / 2 + 0.05, W / 2 + 0.01), F + 0.1, ...vDir.slice(0, 2));
  // Floor, roof, the frame's rails and corner posts with their castings
  box(0, 0, F - 0.12, L - 0.04, W - 0.04, 0.24, 'paintd', g).noPlan = 1;
  flat(box(0, 0, F - 0.12, L, W, H + 0.12, 'bld', g)).noPlan = 1;
  Object.assign(box(0, 0, F + H - 0.09, L - 0.1, W - 0.1, 0.07, 'paint'), { lid: 1 });
  for (const s of [-1, 1]) {
    for (const z of [F - 0.12, F + H - 0.12]) { box(0, s * (W / 2 - 0.04), z, L, 0.08, 0.14, 'paint'); box(s * (L / 2 - 0.04), 0, z, 0.08, W, 0.14, 'paint'); }
    for (const e of [-1, 1]) { box(s * (L / 2 - 0.08), e * (W / 2 - 0.08), F, 0.16, 0.16, H - 0.05, 'paint'); for (const z of [F - 0.14, F + H - 0.1]) box(s * (L / 2 - 0.09), e * (W / 2 - 0.08), z, 0.19, 0.17, 0.13, 'steelw'); }
  }
  // The sides, trapezoid corrugations 36 mm deep every 278 mm; plain sheet on the drawings
  const wave = l => { const n = Math.round((l - 0.3) / 0.278), w = (l - 0.3) / n, pts = []; for (let i = 0; i < n; i++) { const a = -l / 2 + 0.15 + i * w; pts.push([a, 0], [a + w * 0.26, 0], [a + w * 0.5, -0.036], [a + w * 0.76, -0.036]); } return [...pts, [l / 2 - 0.15, 0]]; };
  const sheet = (path, p, s, u) => d.ext([...p, F + 0.02], UP, H - 0.12, strip(s > 0 ? path : path.map(([a, b]) => [a, -b]), 0.004), 'paint', { u });
  for (const s of [-1, 1]) {
    const sg = ax === 'x' ? 1 : -1;
    sheet(wave(L), P(0, s * (W / 2 - 0.004)), s * sg, uDir); sheet(wave(W), P(s * (L / 2 - 0.004), 0), -s * sg, vDir);
    flat(box(0, s * (W / 2 - 0.03), F, L - 0.1, 0.04, H, 'bld', g)); flat(box(s * (L / 2 - 0.03), 0, F, 0.04, W - 0.1, H, 'bld', g));
    box(0, s * (W / 2 - 0.05), F + 0.05, L - 0.2, 0.012, H - 0.25, 'paint');          // (the lining, which stops the walk)
  }
  // Doors with their landings and steps, on the end or the long side
  for (let i = 0; i < door; i++) {
    const wd = 1.0, hd = 2.1, onEnd = ax === 'x' || i === 0, nrm = onEnd ? uDir.map(v => v * end || 0) : vDir.map(v => -v || 0), o = onEnd ? P(end * L / 2, 0) : P(-L / 2 + 1.2, -W / 2);
    const f = face(g, [o[0], o[1], F + 0.05], nrm), out = (k, a) => [o[0] + nrm[0] * k - nrm[1] * a, o[1] + nrm[1] * k + nrm[0] * a];
    f.panel(0, 0, wd + 0.14, hd + 0.08, 0, 0.03, 'paintd'); f.panel(0, 0.02, wd, hd, 0.03, 0.03, 'door'); f.panel(wd * 0.38, 0.95, 0.05, 0.22, 0.06, 0.03, 'steelw'); f.panel(0, 0.25, 0.5, 0.3, 0.06, 0.006, 'galv');
    placard(g, [...out(0.062, -0.1), F + 1.75], nrm, 0.3, 0.2, 'hv', { back: 'sign' });
    const al = Math.abs(nrm[0]) > 0.5, bx = (k, a, z, dk, da, h, m, to = d) => to.box(...out(k, a), z, ...(al ? [dk, da] : [da, dk]), h, m);
    bx(0.62, 0, F - 0.06, 1.1, 1.4, 0.05, 'cheq', g); for (const a of [-0.62, 0.62]) for (const k of [0.15, 1.1]) bx(k, a, 0, 0.06, 0.06, F - 0.06, 'galv');
    const ns = Math.max(1, Math.round(F / 0.2) - 1), low = out(1.25 + ns * 0.27, 0.47);
    for (let j = 1; j <= ns; j++) bx(1.17 + (j - 0.5) * 0.27, 0, F - j * F / (ns + 1) - 0.03, 0.27, 0.9, 0.03, 'cheq', g);
    for (const a of [-0.47, 0.47]) d.tube([[...out(1.17, a), F - 0.05], [...out(1.17 + ns * 0.27, a), 0.02]], 0.03, 'galv');
    for (const a of [-0.67, 0.67]) { d.tube([[...out(0.1, a), F - 0.02], [...out(0.1, a), F + 1.05], [...out(1.14, a), F + 1.05], [...out(1.14, a), F - 0.02]], 0.021, 'galv'); d.cylAx([...out(0.1, a), F + 0.55], [...out(1.14, a), F + 0.55], 0.017, 'galv'); }
    d.tube([[...out(1.14, 0.67), F + 1.05], [...out(1.18, 0.47), F + 1.02], [...low, 1.05], [...low, 0]], 0.021, 'galv');
  }
  if (plate) placard(g, [...P(end * (L / 2 + 0.002), -W / 2 + 0.42), F + 1.6], uDir.map(v => v * end || 0), 0.42, 0.3, 'np', { back: 'steelw' });
  if (tag) placard(g, [...P(L / 2 - (ax === 'x' ? 0.8 : 1.2), W / 2), F + H - 0.55], vDir, 0.9, 0.3, 'label', { back: 'sign' });
  // Air conditioners on the long side away from the reactors, or on the roof
  for (const u of ac) {
    const o = P(u, -W / 2), nn = vDir.map(v => -v || 0), f = face(g, [o[0], o[1], F + 0.6], nn), on = k => [o[0] + nn[0] * k, o[1] + nn[1] * k, F + 1.9];
    box(u, -W / 2 - 0.2, F + 0.6, 0.85, 0.4, 1.75, 'cab', g);
    for (let i = 0; i < 9; i++) f.panel(0, 0.12 + i * 0.06, 0.66, 0.025, 0.4, 0.008, 'steelw');
    d.rev(on(0.4), nn, [[0.002, 0], [0.002, 0.25], [0.02, 0.27], [0.02, 0.28], [0, 0.28]], 'fan', 24);
    for (const r of [0.1, 0.18, 0.25]) d.ringAx(on(0.42), nn, r, 0.004, 'steelw');
    { const [x, y, z] = on(0.416), u = nn[0] ? [0, 0.275] : [0.275, 0]; d.cylAx([x, y, z - 0.275], [x, y, z + 0.275], 0.004, 'steelw'); d.cylAx([x - u[0], y - u[1], z], [x + u[0], y + u[1], z], 0.004, 'steelw'); }
  }
  if (roofAc) for (const u of [L * 0.18, -L * 0.2]) {
    const p = P(u, 0);
    box(u, 0, F + H - 0.02, 1.5, 1.2, 0.55, 'cab', g).noPlan = 1; circle(g, ...p, F + H + 0.6, 0.42);
    d.rev([...p, F + H + 0.53], UP, [[0.002, 0], [0.002, 0.38], [0.05, 0.42], [0.05, 0.44], [0, 0.44]], 'fan', 24); for (const r of [0.14, 0.27, 0.4]) d.ringAx([...p, F + H + 0.575], UP, r, 0.005, 'steelw');
    for (const [a, e] of [[0.43, 0], [0, 0.43]]) d.cylAx([p[0] - a, p[1] - e, F + H + 0.57], [p[0] + a, p[1] + e, F + H + 0.57], 0.005, 'steelw');
  }
}

/* ---- The dry coolers ------------------------------------------------------------------------------- */
/* A row of table coolers behind the converter: a finned coil lying flat on legs, two rows of fans over
   it drawing the air up through, the water in and out at the end near the plant. One stands by. */
function coolerRow(g, P, B, labels) {
  const d = new Detail(g), nF = fansOf(P.mvar) / 2, N = Math.round(P.coolers), pf = FAN + 0.22, L = nF * FANX + 0.4, W = 2 * pf + 0.1, gap = 1.0, zc = 1.05, R = FAN / 2;
  const per = Math.max(2, Math.floor((B.width + gap + 1.5) / (W + gap))), rows = Math.ceil(N / per), scr = P.noise !== 'none', x9 = B.back - (scr ? 3.0 : 2.4);
  let half = 0, no = 0;
  for (let r = 0; r < rows; r++) {
    const m = Math.min(per, N - r * per), x1 = x9 - r * (L + 1.6), xc = x1 - L / 2, span = m * (W + gap) - gap, yp = B.pipes[1], xh = x1 + 0.62;
    half = Math.max(half, span / 2);
    // Its mains along the end: out and back, on stools
    const ya = Math.min(yp - 0.15, -span / 2 + W / 2 - 0.45), yz = Math.max(yp + 0.5, span / 2 - W / 2 + 0.5);
    for (const k of [0, 0.26]) { g.cylAx([xh + k, ya, 0.5], [xh + k, yz, 0.5], 0.07, 'inox'); for (const y of [ya, yz]) d.cylAx([xh + k, y - 0.012, 0.5], [xh + k, y + 0.012, 0.5], 0.12, 'steel'); }
    for (let i = 0, n = Math.max(1, Math.round((yz - ya) / 2.5)); i <= n; i++) { const y = ya + 0.3 + (yz - ya - 0.6) * i / n; g.box(xh + 0.13, y, 0, 0.6, 0.3, 0.12, 'conc'); d.box(xh + 0.13, y, 0.12, 0.45, 0.1, 0.31, 'galv'); }
    if (!r) for (const [k, z, u] of [[0, 1.5, 0], [0.26, 1.22, 0.32]]) d.tube([[B.back + 0.05, yp + u, z + B.pz], [xh + k, yp + u, z + B.pz], [xh + k, yp + u, 0.5]], 0.06, 'inox');
    else for (const k of [0, 0.26]) { const y = yz - 0.1 - k * 0.6; d.cylAx([xh + k, y, 0.5], [xh + k + L + 1.6, y, 0.5], 0.06, 'inox'); }
    for (let j = 0; j < m; j++) {
      const y = -span / 2 + W / 2 + j * (W + gap), nl = Math.max(2, Math.round(L / 1.8));
      no++;
      for (const s of [-1, 1]) g.box(xc, y + s * (W / 2 - 0.12), 0, L + 0.4, 0.4, 0.12, 'conc');
      // Legs and the frame; the coil between its end plates; the plenum the fans stand on
      for (let i = 0; i < nl; i++) for (const s of [-1, 1]) {
        const xx = xc - L / 2 + 0.08 + (L - 0.16) * i / (nl - 1);
        flat(g.box(xx, y + s * (W / 2 - 0.08), 0.12, 0.08, 0.08, zc - 0.12, 'steel')); d.ext([xx, y + s * (W / 2 - 0.04), 0.12], UP, zc - 0.12, s > 0 ? angle(0.08).map(([a, b]) => [a, -b]).reverse() : angle(0.08), 'galv');
        d.box(xx + 0.03, y + s * (W / 2 - 0.08), 0.12, 0.18, 0.16, 0.012, 'galv');
      }
      riser(g, xc - L / 2, y - W / 2 + 0.08, 0.4, -1, 0);
      g.box(xc, y, zc, L - 0.06, W - 0.08, 0.34, 'rad');
      for (let i = 0, k = Math.round(L / 0.16); i < k; i++) d.box(xc - L / 2 + 0.06 + (L - 0.12) * (i + 0.5) / k, y, zc - 0.006, 0.012, W - 0.1, 0.012, 'galv');
      g.box(xc, y, zc + 0.34, L, W, 0.62, 'cab'); for (const s of [-1, 1]) d.box(xc, y + s * (W / 2 + 0.004), zc - 0.02, L, 0.02, 0.38, 'galv');
      for (let i = 1; i < nF; i++) for (const s of [-1, 1]) d.box(xc - L / 2 + 0.2 + i * FANX, y + s * (W / 2 + 0.003), zc + 0.36, 0.02, 0.012, 0.58, 'paintd');
      for (let i = 0; i < nF; i++) for (const s of [-1, 1]) fan(g, d, xc - L / 2 + 0.2 + (i + 0.5) * FANX, y + s * pf / 2, zc + 0.96, R, no * 0.7 + i + (s > 0 ? 0.5 : 0));
      // Headers up the end, their stubs with a valve each down to the mains; the fans' switch box
      for (const [k, v, zz] of [[0, -0.3, zc + 0.08], [0.26, 0.35, zc + 0.26]]) {
        d.cylAx([x1 + 0.09, y - W / 2 + 0.15, zz], [x1 + 0.09, y + W / 2 - 0.15, zz], 0.045, 'inox'); d.tube([[x1 + 0.09, y + v, zz], [xh + k, y + v, zz], [xh + k, y + v, 0.5]], 0.04, 'inox');
        for (const z of [0.68, 0.78]) d.cyl(xh + k, y + v, z, 0.075, 0.018, 'steel'); d.box(xh + k + 0.1, y + v, 0.735, 0.22, 0.02, 0.012, 'valve');
        for (let i = 0; i < 6; i++) { const w = y - W / 2 + 0.25 + (W - 0.5) * i / 5; d.cylAx([x1 - 0.04, w, zz], [x1 + 0.07, w, zz], 0.014, 'cu'); }
      }
      const xsw = xc - L / 2 - 0.1;
      d.box(xsw, y + 0.3, zc + 0.36, 0.2, 0.5, 0.55, 'cab'); d.box(xsw - 0.105, y + 0.3, zc + 0.7, 0.012, 0.1, 0.1, 'valve'); d.tube([[xsw, y + 0.3, zc + 0.37], [xsw, y + 0.3, -0.05]], 0.02, 'cable');
    }
  }
  let x0 = x9 - rows * (L + 1.6) + 1.6 - 0.35;
  labels.push({ text: 'Dry coolers', at: [x9 - L / 2, 0, 2.35] });
  if (scr) { x0 -= 1.35; half += 1.5; screen(g, d, x9 + 0.95, x0 + 0.2, half); }
  g.box((B.back + x0) / 2, 0, 0, B.back - x0, 2 * half, 0.04, 'stone');
  return { x0: r2(x0 - 0.1), half: r2(half + 0.3), n: N };
}
// A fan on the plenum: its ring, the blades, the motor on the guard over it
function fan(g, d, x, y, z, R, ph) {
  flat(g.cyl(x, y, z, R + 0.05, 0.2, 'cab')); circle(g, x, y, z + 0.24, R);
  d.rev([x, y, z], UP, [[0, R + 0.1], [0.03, R + 0.04], [0.16, R + 0.012], [0.2, R + 0.03], [0.2, R + 0.05], [0.15, R + 0.03], [0.02, R + 0.07], [0, R + 0.1]], 'fan', 26);
  d.cyl(x, y, z + 0.002, R, 0.004, 'rubber');
  g.rotor([x, y, z + 0.1], UP, { r: R, rh: R * 0.28, n: 7, w: 0.09, ph });
  for (const r of [0.38, 0.62, 0.86, 1.06]) d.ringAx([x, y, z + 0.2245], UP, R * r, 0.0045, 'steelw', [4, 26]);
  for (const a of [0, Math.PI / 2]) { const u = R * 1.07; d.cylAx([x - u * Math.cos(a), y - u * Math.sin(a), z + 0.215], [x + u * Math.cos(a), y + u * Math.sin(a), z + 0.215], 0.006, 'steelw'); }
  d.cyl(x, y, z + 0.13, R * 0.2, 0.13, 'steelw');
}
/* A noise barrier round three sides of the coolers: absorbing panels between steel posts, an air gap at
   the foot, the side to the converter open */
function screen(g, d, x1, x0, half) {
  const h = 3.4, z0 = 0.35, runs = [[[x1, -half], [x0, -half], [0, 1]], [[x0, -half], [x0, half], [1, 0]], [[x0, half], [x1, half], [0, -1]]];
  for (const [r, [a, b, inn]] of runs.entries()) {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]), k = Math.max(1, Math.round(L / 2.8)), al = Math.abs(b[0] - a[0]) > 0.01, on = t => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], S = (u, v) => (al ? [u, v] : [v, u]);
    for (let i = r ? 1 : 0; i <= k; i++) { const p = on(i / k); flat(g.box(...p, 0.1, 0.16, 0.16, h, 'steel')); d.ext([...p, 0.1], UP, h, heb(0.16), 'galv', { u: al ? Y : X }); g.box(...p, 0, 0.45, 0.45, 0.1, 'conc'); }
    for (let i = 0; i < k; i++) {
      const p = on((i + 0.5) / k), w = L / k - 0.05;
      g.box(...p, z0, ...S(w, 0.1), h - z0 + 0.05, 'paintd');
      for (let z = z0 + 0.5; z < h; z += 0.5) d.box(...p, z, ...S(w, 0.108), 0.012, 'steelw');
      d.box(p[0] + inn[0] * 0.054, p[1] + inn[1] * 0.054, z0 + 0.04, ...S(w - 0.1, 0.006), h - z0 - 0.05, 'galv');
    }
  }
}
