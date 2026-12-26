/* Noise wall (nwall): one component of the library, in a file of its own (library.js gathers them).

   Walls round a transformer or a reactor that hold back the hum of its core (100 or 120 Hz and its
   harmonics) and the noise of its fans. A screen works as far as it breaks the line of sight from the
   tank to who hears it; its inner face takes sound in, or the hum would only be thrown to the other
   side. A barrier takes off about 20 dB at most, 15 dB where it does not close all round (RUS
   1724E-300, 5.2.12.5). Sweco has 9 m fire walls on three sides of a step-up transformer and 7 m on the
   fourth, and 4.3 to 4.5 m beside coolers 3.8 m high (Cilfynydd Grid Stability, 2025, 5.2.7). It is a
   ring of up to four sides, no roof, each of them a wall, a wall that lifts out, or open:

     open      toward the HV bay as a rule: the conductors pass there and cooling air comes in. The
               usual arrangement is three sides (NIOSH, two 300 MVA autotransformers; Liander,
               Rozenburg-Zuid), a fourth where houses stand on that side too
     lift out  toward the road, the way the transformer leaves. Always steel panels between bolted
               posts, whatever the rest is built of

   Three ways of building the others are drawn:

     steel   sheet steel cassettes 500 mm high, 60 mm of mineral wool behind a perforated inner sheet
             (7 mm holes 10 mm apart), slid between the flanges of HEB posts and packed there
             (ALPHAfon HB.S: 2960 x 500 x 100 mm, 25 dB, HE 140 to 200 posts). It weighs 14 kg/m2:
             Sweco asks 10 at the coolers but 20 at the transformers, which the other two pass
     conc    precast panels between grooved concrete columns: dense concrete outside, a ribbed layer of
             wood fibre concrete inside (Durisol: bays of 4.56 m, to 13 m high; 7 in panels on
             concrete posts, absorbing on both faces, are ULC tested for 2 h). A side of it with no
             door and no louvre counts as a fire wall
     block   hollow blocks laid in courses, their slots open to the transformer (Soundblox, 200, 250
             or 300 mm), with reinforced piers outside. Plain hollow blocks of 150 mm give 2 h
             (Singapore Fire Code, annex 3A), and such slotted walls stand as the fire protection
             between NIOSH's two transformers: 200 mm counts in the same way

   All of it stands on a ground beam between bored piles, which keep out of the bund's walls where a
   pad would not. The beam is flush with the ground under a side that lifts out. A closed enclosure
   takes its cooling air through acoustic louvres along the foot. The doors open outwards on a panic
   bar, and two of them stand at opposite corners. Posts at the corners and the doors, and every third
   one between, are bonded to the earth grid.

   Judged, no source read: the masonry's piers and their spacing, the rating of blocks slotted in both
   faces, the louvres, the doors with their places, the bonding, and the piles, which hold the wind in
   clay of 50 kPa by Broms' method in bays of any width it takes.

   noiseWallPlan() says what stands where, for the drawing here, the checks and the placing
   (noisewalls.js). In 3D the posts, cassettes and columns have their real edges, round a core that
   stops whoever walks into it. */

import { def, Geo } from './common.js';
import { Detail, bolts, placard } from './detail.js';
import { rrect, I, U, HEB, rhs, lug } from './shapes.js';
import { fireWallSizes, fireWallColumn } from './fire-wall.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), r2 = v => Math.round(v * 100) / 100;
export const NW_SIDES = ['s', 'e', 'n', 'w'];
export const NW_KEY = { s: 'sideS', e: 'sideE', n: 'sideN', w: 'sideW' };
const DOOR = 1.12, DH = 2.1;      // the opening between two posts for a door, and its height
export const pileR = H => r2(clamp(0.17 + 0.018 * H, 0.2, 0.4));      // the bored piles under its posts
const CAP = 0.1;                  // coping on concrete and masonry
const PIER = 0.4;                 // a masonry pier's width
const LIFT_T = 0.1;               // the cassettes of a side that lifts out of a concrete or masonry wall
export const RATED_T = { conc: 0.18, block: 0.2 };   // the least thickness that gives 2 h

/* The steel post: the lightest HEB that takes the wind, with room between its flanges for the
   cassette. { h, b, tw, tf } in metres. */
export function noisePost(H, span, T) {
  const C = fireWallColumn(H, span);
  if (C.h - 2 * C.tf >= T + 0.012) return C;
  const r = HEB.map(v => v.map(x => x / 1000)).find(([h, , , tf]) => h >= C.h && h - 2 * tf >= T + 0.012);
  return r ? { h: r[0], b: r[1], tw: r[2], tf: r[3] } : C;
}

// The doors: [{ k: side, end: 0 at its start, 1 at its end }]. The sides run anticlockwise from the front left corner.
function doorsOf(P) {
  const shut = k => P[NW_KEY[k]] !== 'open';
  if (P.door === 'none') return [];
  if (P.door !== 'two') return shut(P.door) ? [{ k: P.door, end: 0 }] : [];
  return [shut('w') ? { k: 'w', end: 0 } : shut('n') ? { k: 'n', end: 1 } : null, shut('e') ? { k: 'e', end: 0 } : shut('s') ? { k: 's', end: 1 } : null].filter(Boolean);
}

/* What stands where, in the wall's own frame. sides: for each closed one { k, kind (wall or lift), st
   (steel, conc or block), a, b (its ends on the corners' middles), u (along it), o (outwards), L, half
   (how far it reaches from its middle, its ground beam with it), T, sup: supports [{ t, w }], seg: what
   fills it from face to face [{ t0, t1, door, end }], turn0 and turn1 (another side
   goes on round that corner), air (its louvres' height or 0), rated }. */
export function noiseWallPlan(P) {
  const hx = P.L / 2, hy = P.W / 2, at = [[-hx, -hy], [hx, -hy], [hx, hy], [-hx, hy]];
  const T = { steel: P.build === 'steel' ? P.T : LIFT_T, conc: P.T, block: P.T };
  const st = k => (P[NW_KEY[k]] === 'open' ? null : P[NW_KEY[k]] === 'lift' ? 'steel' : P.build);
  const C = noisePost(P.H, P.span, T.steel), F = fireWallSizes(P.H, P.T, 'post', Infinity, P.span);
  const pil = r2(clamp(0.04 * P.H, 0.1, 0.35)), S = { C, T, cw: Math.min(F.cw, 0.5), cd: F.cd, pil };
  const wide = { steel: C.b, conc: S.cw, block: PIER }, deep = { steel: C.h, conc: S.cd, block: P.T + 2 * pil };
  // A corner between two closed sides takes the heavier of their two supports; an end takes its own
  const corner = at.map((p, i) => {
    const a = st(NW_SIDES[(i + 3) % 4]), b = st(NW_SIDES[i]);
    if (!a && !b) return null;
    const s = ['conc', 'block', 'steel'].find(v => v === a || v === b), both = !!(a && b);
    return { p, i, st: s, both, before: a, after: b, half: both ? (s === 'block' ? P.T / 2 + pil : deep[s] / 2) : wide[s] / 2 };
  });
  const doors = doorsOf(P), sides = [];
  NW_SIDES.forEach((k, i) => {
    const s = st(k);
    if (!s) return;
    const a = at[i], b = at[(i + 1) % 4], L = Math.hypot(b[0] - a[0], b[1] - a[1]), u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
    const w = wide[s], h0 = corner[i].half, h1 = corner[(i + 1) % 4].half, D = doors.find(q => q.k === k), sup = [], seg = [];
    // (a side too short for a door between its posts has none)
    const td = D && L - h0 - h1 - DOOR - w > 0.4 ? (D.end ? L - h1 - DOOR - w / 2 : h0 + DOOR + w / 2) : null;
    const from = td != null && !D.end ? td : 0, to = td != null && D.end ? td : L, n = Math.max(1, Math.ceil((to - from) / P.span - 1e-9));
    for (let j = 1; j < n; j++) sup.push({ t: from + (to - from) * j / n, w });
    if (td != null) sup.push({ t: td, w, door: true });
    sup.sort((p, q) => p.t - q.t);
    const all = [{ t: 0, w: 2 * h0 }, ...sup, { t: L, w: 2 * h1 }];
    for (let j = 0; j < all.length - 1; j++) seg.push({ c0: all[j].t, c1: all[j + 1].t, t0: all[j].t + all[j].w / 2, t1: all[j + 1].t - all[j + 1].w / 2, door: td != null && (D.end ? j === all.length - 2 : j === 0), end: D ? D.end : 0 });
    const air = P.air === 'foot' ? Math.min(P.airH, P.H - 0.8) : 0;
    sides.push({ k, kind: P[NW_KEY[k]], st: s, a, b, u, o: [u[1], -u[0]], L, half: r2(deep[s] / 2 + 0.08), T: T[s], sup, seg, h0, h1, turn0: corner[i].both, turn1: corner[(i + 1) % 4].both, door: td != null, air, i,
      rated: s !== 'steel' && P.T >= RATED_T[s] - 1e-9 && td == null && !air });
  });
  return { sides, corner: corner.filter(Boolean), S };
}
// The area of its walls, m2, by what they are built of: { steel, conc, block }
export function noiseWallArea(P) {
  const m = { steel: 0, conc: 0, block: 0 };
  for (const s of noiseWallPlan(P).sides) m[s.st] += s.L * P.H;
  return m;
}

const WORDS = [['wall', 'Wall'], ['lift', 'Wall that lifts out'], ['open', 'Open']];
const side = (k, label, d) => ({ k, label, opts: WORDS, def: () => d, tipOpts: { lift: 'steel panels between bolted posts, for the way the transformer leaves.' } });
const shutAll = P => NW_SIDES.every(k => P[NW_KEY[k]] !== 'open');
def({
  type: 'nwall', name: 'Noise wall', short: 'Noise wall', group: 'site', desig: 'NW1', kind: 'item',
  // What a drag on its handles may size or turn (grips.js)
  grips: { x: 'L', y: 'W', z: { k: 'H' }, rot: true },
  params: [{ k: 'L', label: 'Length', unit: 'm', min: 3, max: 60, step: 0.1, def: () => 10, tip: 'Between the middles of the walls.' },
    { k: 'W', label: 'Width', unit: 'm', min: 3, max: 60, step: 0.1, def: () => 15, tip: 'Between the middles of the walls.' },
    { k: 'H', label: 'Height', unit: 'm', min: 2, max: 12, step: 0.1, def: () => 5, tip: 'Above the tank and its coolers, or the hum passes over it.' },
    side('sideW', 'Left side (−x)', 'lift'), side('sideE', 'Right side (+x)', 'open'), side('sideS', 'Front side (−y)', 'wall'), side('sideN', 'Back side (+y)', 'wall'),
    { k: 'build', label: 'Construction', opts: [['steel', 'Steel panels between posts'], ['conc', 'Precast concrete panels'], ['block', 'Slotted masonry blocks']], def: () => 'steel', tipOpts: {
      steel: 'about 25 dB through the panel. Not a fire wall.',
      conc: 'from 180 mm it gives 2 h, on a side with no door and no louvre.',
      block: 'from 200 mm it gives 2 h, on a side with no door and no louvre.' } },
    { k: 'T', label: 'Thickness', unit: 'm', min: 0.05, max: 0.4, step: 0.01, def: (c, P) => (P.build === 'conc' ? 0.18 : P.build === 'block' ? 0.2 : 0.1) },
    { k: 'span', label: 'Maximum post spacing', unit: 'm', min: 1.5, max: 6, step: 0.1, def: (c, P) => (P.build === 'conc' ? 4.5 : P.build === 'block' ? 4 : 3), tip: 'A taller wall or a wider spacing takes heavier posts.' },
    { k: 'lining', label: 'Sound absorbing face', opts: [['in', 'Inner face'], ['both', 'Both faces']], def: () => 'in', tipOpts: { both: 'for a wall between two transformers.' } },
    { k: 'door', label: 'Door', opts: [['w', 'In the left side'], ['e', 'In the right side'], ['s', 'In the front'], ['n', 'In the back'], ['two', 'Two, at opposite corners'], ['none', 'None']], def: (c, P) => (shutAll(P) ? 'two' : ['w', 's', 'n', 'e'].find(k => P[NW_KEY[k]] !== 'open') || 'none') },
    { k: 'air', label: 'Air inlets', opts: [['none', 'None'], ['foot', 'Acoustic louvres along the foot']], def: (c, P) => (shutAll(P) ? 'foot' : 'none') },
    { k: 'airH', label: 'Louvre height', unit: 'm', min: 0.4, max: 3, step: 0.1, def: () => 1, when: P => P.air === 'foot' },
    { k: 'finish', label: 'Colour of the steel', opts: [['grey', 'Light grey'], ['green', 'Grey green']], def: () => 'grey', when: P => P.build === 'steel' || NW_SIDES.some(k => P[NW_KEY[k]] === 'lift') }],
  build(P) {
    const g = new Geo(), d = new Detail(g), H = P.H, plan = noiseWallPlan(P), { S } = plan;
    for (const s of plan.sides) sideOf(g, d, P, S, s);
    for (const c of plan.corner) cornerOf(g, d, P, S, c, plan);
    // Bored piles under every support, drawn hidden
    const pr = pileR(H), pd = r2(1 + 0.35 * H + 0.1 * Math.max(0, P.span - 3));   // (deeper where the posts are further apart, for their share of the wind)
    const pile = p => { g.cyl(p[0], p[1], -pd, pr, pd - 0.3, 'conc').hid = 1; };
    for (const c of plan.corner) pile(c.p);
    for (const s of plan.sides) for (const q of s.sup) pile([s.a[0] + s.u[0] * q.t, s.a[1] + s.u[1] * q.t]);
    return { prims: g.p, term: {}, foot: { x: P.L / 2, y: P.W / 2 } };
  },
});

const flat2d = q => { q.only2d = true; return q; }, calm = q => { if (q) q.noWalk = true; return q; };
// Top of the ground beam: flush under a side that lifts out, else out of the splash (a whole course under masonry)
const beamTop = s => (s.kind === 'lift' ? 0.02 : s.st === 'block' ? 0.2 : 0.15);
// How far out from the wall's middle a steel cassette's own middle is: against the post's outer flange
const cassette = (C, T) => C.h / 2 - C.tf - 0.004 - T / 2;
// The frame of a side: a point t along it, out from its middle and z up; a box and sections in it
function frameOf(g, d, s) {
  const [ux, uy] = s.u, [ox, oy] = s.o, yaw = Math.atan2(uy, ux);
  const at = (t, out, z) => [s.a[0] + ux * t + ox * out, s.a[1] + uy * t + oy * out, z];
  const box = (t0, t1, out, th, z0, z1, m, to = d) => { const c = at((t0 + t1) / 2, out, 0); return to.box(c[0], c[1], z0, t1 - t0, th, z1 - z0, m, yaw); };
  return { at, box, yaw, out: [ox, oy, 0], in: [-ox, -oy, 0], along: [ux, uy, 0],
    // an outline of [z, out] points drawn along the side, and one of [along, in] points drawn up
    run: (t0, t1, pg, m) => calm(d.ext(at(t0, 0, 0), [ux, uy, 0], t1 - t0, pg, m, { u: [0, 0, 1], flat: true })),
    rise: (t, z0, z1, S, m, o = 0) => { const q = Array.isArray(S) ? { pg: S } : S; return calm(d.ext(at(t, o, z0), [0, 0, 1], z1 - z0, q.pg, m, { u: [ux, uy, 0], flat: true, ...(q.holes ? { holes: q.holes } : {}) })); } };
}

/* ---- One side ------------------------------------------------------------------------------- */
function sideOf(g, d, P, S, s) {
  const F = frameOf(g, d, s), H = P.H, zb = beamTop(s), { C } = S, lift = s.kind === 'lift', skin = P.finish === 'green' ? 'paintd' : 'paint';
  // The ground beam between the piles, a drain through it in every bay, and flush with the ground at a door
  const e0 = s.turn0 ? s.half : s.h0 + 0.08, e1 = s.turn1 ? s.half : s.h1 + 0.08;
  flat2d(F.box(-e0, s.L + e1, 0, 2 * s.half, -0.45, zb, 'conc', g));
  for (const q of s.seg) {
    F.box(q.c0 - (q.c0 ? 0 : e0), q.c1 + (q.c1 < s.L - 1e-6 ? 0 : e1), 0, 2 * s.half, -0.45, zb, 'conc');
    if (!lift && !q.door) for (const e of [-1, 1]) F.box((q.t0 + q.t1) / 2 - 0.1, (q.t0 + q.t1) / 2 + 0.1, e * s.half, 0.004, 0.03, 0.1, 'steelw');
  }
  // What it carries: posts and cassettes, columns and panels, or masonry
  const top = s.st === 'steel' ? H : H - CAP;
  for (const q of s.sup) {
    if (s.st === 'steel') post(g, d, F, C, q.t, zb, H, lift, cassette(C, s.T), s.T);
    else if (s.st === 'conc') column(g, d, F, S, q.t, zb, top, S.cw, S.cd, P.T, [1, 0, 1, 0]);
    else pier(g, d, F, P, S, q.t, zb, top);
  }
  for (const q of s.seg) {
    if (s.st === 'steel') steelBay(g, d, F, P, S, s, q, zb, H, lift, skin);
    else if (s.st === 'conc') concBay(g, d, F, P, S, s, q, zb, top, skin);
    else blockBay(g, d, F, P, S, s, q, zb, top, skin);
  }
  if (s.st !== 'steel') coping(g, d, F, P, S, s, top);
  // Bonds: both sides of a door, and every third support
  let i = 0;
  for (const q of s.sup) if (q.door || ++i % 3 === 0) bond(g, d, F, q.t, s, s.st === 'steel' ? C.h / 2 : s.st === 'conc' ? S.cd / 2 : pierIn(P, s), zb);
}

// A 70 mm2 cable from the grid, up past the ground beam to a lug on a support's inner face (or its outer one, e 1)
function bond(g, d, F, t, s, r, zb, e = -1) {
  const z = 0.45, x = t - 0.045;
  F.box(x - 0.02, x + 0.02, e * (r + 0.004), 0.008, z - 0.03, z + 0.05, 'brass').fine = true;
  bolts(g, [F.at(x, e * (r + 0.008), z + 0.03)], e < 0 ? F.in : F.out, 0.009);
  d.tube([F.at(x, e * (r + 0.012), z), F.at(x, e * (r + 0.014), zb + 0.12), F.at(x, e * (s.half + 0.02), zb + 0.02), F.at(x, e * (s.half + 0.02), -0.6)], 0.0055, 'cu').earthTail = true;
}

/* ---- Steel: posts, cassettes, their packing, a capping ---- */
function post(g, d, F, C, t, zb, H, lift, dp, T, ends = [1, 1]) {
  const zp = zb + 0.02, tp = r2(clamp(C.h / 9, 0.02, 0.04)), ph = C.h + 0.12;
  // On the drawings its flanges and web, in 3D the rolled section on its base plate
  for (const e of [-1, 1]) flat2d(F.box(t - C.b / 2, t + C.b / 2, e * (C.h - C.tf) / 2, C.tf, zb, H, 'rad', g));
  flat2d(F.box(t - C.tw / 2, t + C.tw / 2, 0, C.h - 2 * C.tf, zb, H, 'rad', g));
  const zt = lift ? H - 0.07 : H - 0.008;
  F.rise(t, zp + tp, zt, I(C.h, C.b, C.tw, C.tf), 'galv');
  F.box(t - C.b / 2 - 0.03, t + C.b / 2 + 0.03, 0, ph + 0.02, zb - 0.005, zp, 'conc');
  F.box(t - C.b / 2 - 0.02, t + C.b / 2 + 0.02, 0, ph, zp, zp + tp, 'galv');
  bolts(g, [-1, 1].flatMap(a => [-1, 1].map(b => F.at(t + a * C.b / 4, b * (C.h / 2 + 0.032), zp + tp))), [0, 0, 1], 0.016);
  F.box(t - C.b / 2 - 0.006, t + C.b / 2 + 0.006, 0, C.h + 0.012, zt, zt + 0.008, 'galv');
  // (one that lifts out is hung by a drilled lug on its top plate)
  if (lift) { const l = lug(0.031, 0.062, 0.016); d.ext(F.at(t, -0.006, zt + 0.008), F.out, 0.012, l.pg, 'galv', { u: [0, 0, 1], holes: l.holes, noWalk: true }); }
  // Packers between the cassettes and the inner flange, either side of the web
  const pk = dp - T / 2 + C.h / 2 - C.tf;
  if (pk > 0.012) for (const e of [-1, 1]) if (ends[e > 0 ? 1 : 0]) F.rise(t + e * (C.tw / 2 + 0.034), zp + tp, zt - 0.05, rrect(0.05, pk - 0.004, 0.004, 1), 'galv', -(C.h / 2 - C.tf) + pk / 2);
}
/* Cassettes from t0 to t1 and z0 to z1, about `dp` out: sheet steel outside, a perforated sheet inside,
   a groove at every joint between two of them */
function cassettes(g, d, F, P, t0, t1, z0, z1, dp, T, skin) {
  const n = Math.max(1, Math.round((z1 - z0) / 0.5)), hz = (z1 - z0) / n, a = dp - T / 2, b = dp + T / 2, both = P.lining === 'both', J = 0.012, e = 0.01;
  flat2d(F.box(t0, t1, dp, T, z0, z1, 'cab', g));
  const joints = Array.from({ length: n - 1 }, (_, i) => z0 + (i + 1) * hz);
  // (an outline runs up its inner line and down its outer one)
  const line = (v, dir, on) => (on ? joints.flatMap(z => [[z - J, v], [z, v + dir * e], [z + J, v]]) : []);
  const inA = a + e, outB = both ? b - e : b;
  F.run(t0, t1, [[z0, inA], [z1, inA], [z1, outB], ...line(outB, -1, !both).reverse(), [z0, outB]], skin);
  F.run(t0, t1, [[z0, a], ...line(a, 1, true), [z1, a], [z1, inA + 0.002], [z0, inA + 0.002]], 'perf');
  if (both) F.run(t0, t1, [[z0, outB - 0.002], [z1, outB - 0.002], [z1, b], ...line(b, -1, true).reverse(), [z0, b]], 'perf');
  F.box(t0 + 0.004, t1 - 0.004, dp, T - 0.026, z0 + 0.004, z1 - 0.004, 'rubber');
}
function steelBay(g, d, F, P, S, s, q, zb, H, lift, skin) {
  const { C } = S, T = s.T, dp = cassette(C, T), into = C.b / 2 - C.tw / 2 - 0.008;
  // (a cassette runs into the throat of an H post; at a corner post it stops in its guide)
  const t0 = q.t0 - (q.c0 || !s.turn0 ? into : -0.01), t1 = q.t1 + (q.c1 < s.L - 1e-6 || !s.turn1 ? into : -0.01);
  const z1 = lift ? H - 0.1 : H - 0.045;
  let z0 = zb + 0.03;
  F.box(t0, t1, dp, T - 0.02, zb, z0, 'rubber');                             // the seal under the bottom panel
  if (q.door) z0 = doorIn(g, d, F, P, q, zb, H, dp, T, skin);
  else if (s.air) z0 = louvre(g, d, F, s, t0, t1, z0, s.air, 0, C.h - 2 * C.tf - 0.01, skin);
  if (z1 - z0 > 0.1) cassettes(g, d, F, P, t0, t1, z0, z1, dp, T, skin);
  const w = T / 2 + 0.008;
  if (!lift) F.run(t0, t1, [[z1 - 0.05, dp - w], [z1, dp - w], [z1, dp + w - 0.002], [z1 - 0.05, dp + w - 0.002], [z1 - 0.05, dp + w], [z1 + 0.012, dp + w], [z1 + 0.034, dp], [z1 + 0.012, dp - w - 0.002], [z1 - 0.05, dp - w - 0.002]], skin);
  else {
    // The top rail of a stack that lifts out, and its two eyes
    F.box(t0, t1, dp, T + 0.006, z1 - 0.03, z1 + 0.006, 'tcov');
    for (const f of [0.22, 0.78]) { const p = F.at(t0 + (t1 - t0) * f, dp, z1 + 0.034); d.ringAx(p, F.along, 0.028, 0.008, 'galv', [8, 16]); }
  }
}

/* ---- Precast concrete ---- */
// A column with chamfered arrises, a groove for a panel's end in each face that has one ([+along, in, -along, out])
function column(g, d, F, S, t, zb, zt, w, h, T, grooves) {
  const c = 0.015, dp = Math.min(0.06, w / 4), k = T / 2 + 0.01, pg = [];
  flat2d(F.box(t - w / 2, t + w / 2, 0, h, zb - 0.6, zt, 'wall', g));
  // Each face in turn, anticlockwise, in its own frame: v runs along it and r is how far out it is
  [[w / 2, h / 2, (r, v) => [r, v]], [h / 2, w / 2, (r, v) => [-v, r]], [w / 2, h / 2, (r, v) => [-r, -v]], [h / 2, w / 2, (r, v) => [v, -r]]].forEach(([r, v, f], i) => {
    pg.push(f(r, -v + c));
    if (grooves[i]) pg.push(f(r, -k), f(r - dp, -k), f(r - dp, k), f(r, k));
    pg.push(f(r, v - c));
  });
  F.rise(t, zb - 0.6, zt, pg, 'wall');
  F.box(t - w / 4, t + w / 4, 0, h / 2, zb, zt - 0.01, 'wall');              // (a core, which stops a walker)
}
function concBay(g, d, F, P, S, s, q, zb, zt, skin) {
  const dp = Math.min(0.06, S.cw / 4) - 0.01, t0 = q.t0 - dp, t1 = q.t1 + dp, T = P.T, len = t1 - t0, both = P.lining === 'both';
  let z0 = zb;
  if (q.door) z0 = doorIn(g, d, F, P, q, zb, zt, 0, Math.min(T, 0.14), skin);
  else if (s.air) z0 = louvre(g, d, F, s, q.t0, q.t1, zb + 0.01, s.air, 0, T, skin);
  const run = zt - z0;
  if (run < 0.1) return;
  // The dense outer leaf and the ribbed absorbing layer inside it (or on both faces)
  const rib = Math.min(0.08, T * 0.4), v = both ? T / 2 - rib : T / 2, u = rib - T / 2, m = Math.max(1, Math.round(run / 1.2)), hz = run / m, J = 0.012;
  flat2d(F.box(t0, t1, 0, T, z0, zt, 'wall', g));
  F.box(t0 + 0.01, t1 - 0.01, (u + v) / 2, Math.max(0.01, v - u - 0.02), z0, zt, 'rubber');
  const nr = Math.max(2, Math.round((len - 0.16) / 0.16)), pitch = (len - 0.12) / nr, x0 = -(nr - 1) / 2 * pitch, r = Math.min(0.045, rib * 0.6);
  for (let j = 0; j < m; j++) {
    const lo = z0 + j * hz + (j ? J / 2 : 0), hi = z0 + (j + 1) * hz - (j < m - 1 ? J / 2 : 0);
    F.run(t0, t1, [[lo + 0.01, u], [hi - 0.01, u], [hi, u + 0.01], [hi, v - 0.01], [hi - 0.01, v], [lo + 0.01, v], [lo, v - 0.01], [lo, u + 0.01]], 'wall');
    for (const e of both ? [1, -1] : [1]) {
      const pg = [[-len / 2 + 0.05, 0], ...Array.from({ length: nr }, (_, i) => x0 + i * pitch).flatMap(x => [[x - 0.055, rib - r], [x - 0.03, rib], [x + 0.03, rib], [x + 0.055, rib - r]]), [len / 2 - 0.05, 0]];
      calm(d.ext(F.at((t0 + t1) / 2, e > 0 ? u : v, lo + 0.004), [0, 0, 1], hi - lo - 0.008, e > 0 ? pg.slice().reverse() : pg.map(([x, y]) => [x, -y]), 'fcr', { u: F.along, flat: true }));
    }
  }
}

/* ---- Slotted masonry ---- */
// How far in a pier's face is where a bond is made: the masonry's own, or beside a louvre the pier's
const pierIn = (P, s) => P.T / 2 - (s.air ? 0.012 : 0);
function pier(g, d, F, P, S, t, zb, zt) {
  const o = S.pil / 2, th = P.T + S.pil - 0.012;
  flat2d(F.box(t - PIER / 2, t + PIER / 2, o + 0.006, th, zb, zt, 'wall', g));
  F.box(t - PIER / 2, t + PIER / 2, o + 0.006, th, zb, zt, 'blk');
  // The movement joint beside it, sealed on both faces
  for (const [e, x] of [[1, P.T / 2], [-1, P.T / 2 + 0.004]]) F.box(t + PIER / 2 + 0.002, t + PIER / 2 + 0.014, e * (x + 0.001), 0.004, zb, zt, 'rubber');
}
function blockBay(g, d, F, P, S, s, q, zb, zt, skin) {
  const T = P.T, both = P.lining === 'both', m = both ? 'blks' : 'blk', a = q.c0, b = q.c1;
  let z0 = zb;
  // (over a door or a louvre the courses stand on a lintel that bears into the piers)
  if (q.door) z0 = doorIn(g, d, F, P, q, zb, zt, 0, Math.min(T, 0.14), skin);
  else if (s.air) z0 = louvre(g, d, F, s, q.t0, q.t1, zb + 0.01, s.air, 0, T, skin);
  if (z0 > zb && zt - z0 > 0.25) { F.box(q.t0 - 0.12, q.t1 + 0.12, 0, T + 0.01, z0, z0 + 0.19, 'conc'); z0 += 0.19; }
  if (zt - z0 < 0.05) return;
  flat2d(F.box(a, b, 0, T, z0, zt, 'wall', g));
  F.box(a, b, 0.002, T - 0.004, z0, zt, m);
  F.box(q.t0, q.t1, -T / 2, 0.006, z0, zt, 'blks');
}

/* ---- Coping on concrete and masonry: precast units, falling both ways, a drip under each edge ---- */
const copeOf = (P, S, st) => (st === 'conc' ? { w: S.cd + 0.1, o: 0, W: S.cd + 0.1 } : { w: P.T + S.pil + 0.1, o: S.pil / 2, W: P.T + 2 * S.pil + 0.1 });   // (W: over a corner)
function coping(g, d, F, P, S, s, z) {
  const { w, o, W } = copeOf(P, S, s.st), h = w / 2, t0 = s.turn0 ? W / 2 : -s.h0 - 0.03, t1 = s.turn1 ? s.L - W / 2 : s.L + s.h1 + 0.03, n = Math.max(1, Math.round((t1 - t0) / 2)), l = (t1 - t0) / n;
  const pg = [[0, -h], [0, 0.036 - h], [0.01, 0.036 - h], [0.01, 0.022 - h], [0, 0.022 - h]];
  flat2d(F.box(t0, t1, o, w, z, z + CAP, 'conc', g)).noPlan = true;
  const unit = [[0, -h], [CAP - 0.025, -h], [CAP, 0], [CAP - 0.025, h], [0, h], ...pg.slice(1).map(([a, b]) => [a, -b])].map(([a, b]) => [z + a, b + o]);
  for (let i = 0; i < n; i++) F.run(t0 + i * l + (i ? 0.005 : 0), t0 + (i + 1) * l - (i < n - 1 ? 0.005 : 0), unit, 'conc');
  if (n > 1) F.box(t0 + 0.05, t1 - 0.05, o, w - 0.04, z + 0.004, z + CAP - 0.035, 'rubber');
}

/* ---- Acoustic louvres: deep blades that fall outwards, a bird mesh behind them ---- */
function louvre(g, d, F, s, t0, t1, z0, h, o, depth, m) {
  const D = clamp(depth, 0.1, 0.3), z1 = z0 + h, n = Math.max(2, Math.round(h / 0.17)), p = (h - 0.06) / n, th = Math.min(0.05, p * 0.35), e = D / 2;
  flat2d(F.box(t0, t1, o, D, z0, z1, 'cab', g));
  for (const [a, b] of [[z0, z0 + 0.03], [z1 - 0.03, z1]]) F.box(t0, t1, o, D, a, b, m);
  for (const t of [t0 + 0.025, t1 - 0.025]) F.box(t - 0.025, t + 0.025, o, D - 0.004, z0 + 0.03, z1 - 0.03, m);
  for (let i = 0; i < n; i++) { const z = z0 + 0.03 + i * p; F.run(t0 + 0.05, t1 - 0.05, [[z + p * 0.75, o - e + 0.01], [z + p * 0.75 + th, o - e + 0.01], [z + th * 1.1, o + e - 0.005], [z + 0.004, o + e - 0.005]], m); }
  F.box(t0 + 0.03, t1 - 0.03, o - e + 0.004, 0.004, z0 + 0.03, z1 - 0.03, 'weldf');
  return z1;
}

/* ---- A door between two posts: an acoustic leaf in a steel frame, opening outwards ---- */
function doorIn(g, d, F, P, q, zb, zt, dp, T, skin) {
  const h = Math.min(DH, zt - zb - 0.12), z0 = zb + 0.012, z1 = z0 + h, J = 0.05, a = q.t0, b = q.t1, w = b - a - 2 * J - 0.008;
  // The frame, its threshold plate, and the seal the leaf shuts on
  for (const [x, y] of [[a, a + J], [b - J, b]]) F.box(x, y, dp, T, zb, z1 + J, 'tcov');
  F.box(a, b, dp, T, z1, z1 + J, 'tcov');
  F.box(a, b, dp, T + 0.1, zb, z0, 'cheq');
  const o = dp + T / 2 - 0.034, hs = q.end ? -1 : 1, th = hs > 0 ? a + J + 0.004 : b - J - 0.004, tl = th + hs * w;   // (hung on the corner's side)
  for (const [x, y, z] of [[a + J - 0.012, a + J + 0.03, z0], [b - J - 0.03, b - J + 0.012, z0], [a + J, b - J, z1 - 0.03]]) F.box(x, y, o - 0.034, 0.012, z, z1 + 0.01, 'rubber');
  flat2d(F.box(a, b, dp, T, zb, z1 + J, 'door', g));
  F.box(Math.min(th, tl), Math.max(th, tl), o, 0.058, z0 + 0.008, z1 - 0.004, 'door');
  const f = o + 0.029, bk = o - 0.029, T2 = (x, y) => [Math.min(x, y), Math.max(x, y)];
  // Outside: three hinges, a lever on its plate, a kick plate, the sign; inside: the panic bar
  for (const z of [z0 + 0.22, z0 + h * 0.52, z1 - 0.25]) { const p = F.at(th - hs * 0.004, f + 0.008, z); d.cyl(p[0], p[1], z, 0.012, 0.12, 'galv'); F.box(...T2(th, th + hs * 0.07), f + 0.002, 0.004, z + 0.01, z + 0.11, 'galv'); }
  F.box(...T2(tl - hs * 0.09, tl - hs * 0.045), f + 0.004, 0.008, z0 + 0.92, z0 + 1.14, 'steelw');
  d.tube([F.at(tl - hs * 0.067, f + 0.006, z0 + 1.07), F.at(tl - hs * 0.067, f + 0.05, z0 + 1.07), F.at(tl - hs * 0.19, f + 0.05, z0 + 1.07)], 0.009, 'steelw');
  F.box(...T2(th + hs * 0.02, tl - hs * 0.02), f + 0.0015, 0.003, z0 + 0.02, z0 + 0.22, 'inox');
  if (h > 1.8) placard(g, F.at((th + tl) / 2, f + 0.0045, z0 + 1.5), F.out, 0.45, 0.3, 'keepout', { back: 'sign' });
  d.tube([F.at(th + hs * 0.1, bk - 0.075, z0 + 1), F.at(tl - hs * 0.08, bk - 0.075, z0 + 1)], 0.014, 'warn');
  for (const x of [th + hs * 0.1, tl - hs * 0.09]) F.box(x - 0.025, x + 0.025, bk - 0.04, 0.08, z0 + 0.94, z0 + 1.06, 'steelw');
  // The arm that closes it, and the flexible bond over the hinges
  F.box(...T2(th + hs * 0.06, th + hs * 0.3), f + 0.028, 0.056, z1 - 0.09, z1 - 0.03, 'steelw');
  d.tube([F.at(th + hs * 0.26, f + 0.05, z1 - 0.026), F.at(th + hs * 0.1, f + 0.15, z1 - 0.012), F.at(th + hs * 0.02, f + 0.02, z1 + 0.02)], 0.007, 'steelw');
  d.tube([F.at(th - hs * 0.03, bk - 0.01, z0 + 0.42), F.at(th + hs * 0.01, bk - 0.05, z0 + 0.34), F.at(th + hs * 0.05, bk - 0.004, z0 + 0.42)], 0.0055, 'cu');
  // On the plan the leaf standing open and the arc of its free edge
  const arc = Array.from({ length: 11 }, (_, i) => { const v = i / 10 * Math.PI / 2; return F.at(th + hs * w * Math.cos(v), f + w * Math.sin(v), 0.01); });
  g.tube(arc, 0.01, 'sym').planOnly = true;
  g.tube([F.at(th, f, 0.01), arc[10]], 0.01, 'sym').planOnly = true;
  return z1 + J;
}

/* ---- Corners and ends ------------------------------------------------------------------------ */
function cornerOf(g, d, P, S, c, plan) {
  // The side that starts here, else the one that ends here: its frame, and t = 0 or L in it
  const after = plan.sides.find(s => s.i === c.i), before = plan.sides.find(s => s.i === (c.i + 3) % 4), s = after || before, F = frameOf(g, d, s), t = after ? 0 : s.L, { C } = S;
  const zb = Math.max(...[after, before].filter(Boolean).map(beamTop)), zt = P.H - CAP, H = P.H;
  if (c.st === 'steel') {
    const lift = [after, before].filter(Boolean).every(v => v.kind === 'lift'), dp = cassette(C, s.T);
    if (!c.both) post(g, d, F, C, t, zb, H, s.kind === 'lift', dp, s.T, after ? [0, 1] : [1, 0]);
    else {
      // A square hollow post, a channel on two of its faces for the panels to stand in
      const zp = zb + 0.02, tp = 0.025, h = C.h, zz = lift ? H - 0.07 : H - 0.008;
      flat2d(F.box(-h / 2, h / 2, 0, h, zb, H, 'rad', g));
      F.rise(0, zp + tp, zz, rhs(h, h, 0.01), 'galv');
      F.box(-h / 2 - 0.07, h / 2 + 0.07, 0, h + 0.14, zb - 0.005, zp, 'conc');
      F.box(-h / 2 - 0.06, h / 2 + 0.06, 0, h + 0.12, zp, zp + tp, 'galv');
      bolts(g, [-1, 1].flatMap(a => [-1, 1].map(b => F.at(a * (h / 2 + 0.032), b * (h / 2 + 0.032), zp + tp))), [0, 0, 1], 0.016);
      F.box(-h / 2 - 0.006, h / 2 + 0.006, 0, h + 0.012, zz, zz + 0.008, 'galv');
      if (lift) { const l = lug(0.031, 0.062, 0.016); d.ext(F.at(0, -0.006, zz + 0.008), F.out, 0.012, l.pg, 'galv', { u: [0, 0, 1], holes: l.holes, noWalk: true }); }
    }
  } else if (c.st === 'conc') {
    const own = v => (v && v.st === 'conc' ? 1 : 0);
    if (c.both) column(g, d, F, S, 0, zb, zt, S.cd, S.cd, P.T, [own(after), own(before), 0, 0]);
    else column(g, d, F, S, t, zb, zt, S.cw, S.cd, P.T, after ? [1, 0, 0, 0] : [0, 0, 1, 0]);
  } else if (c.both) {
    const w = P.T + 2 * S.pil;
    flat2d(F.box(-w / 2, w / 2, 0, w, zb, zt, 'wall', g)); F.box(-w / 2, w / 2, 0, w, zb, zt, 'blk');
  } else { const th = P.T + S.pil - 0.012; flat2d(F.box(t - PIER / 2, t + PIER / 2, S.pil / 2 + 0.006, th, zb, zt, 'wall', g)); F.box(t - PIER / 2, t + PIER / 2, S.pil / 2 + 0.006, th, zb, zt, 'blk'); }
  // Steel cassettes that end on a hollow post, a column or masonry stand in a channel fixed to its face
  if (c.both) for (const [v, e] of [[after, 1], [before, -1]]) {
    if (!v || v.st !== 'steel') continue;
    const G = frameOf(g, d, v), x = e > 0 ? v.h0 : v.L - v.h1, dp = cassette(C, v.T), z = beamTop(v) + 0.045;
    calm(d.ext(G.at(x, dp, z), [0, 0, 1], H - 0.1 - z, U(v.T + 0.028, 0.06, 0.006, 0.006).map(([p, q]) => (e > 0 ? [p, q] : [-p, -q])), 'galv', { u: G.along, flat: true }));
  }
  if (c.st !== 'steel' && c.both) {
    // The coping's corner unit: both copings' falls carried over it, mitred where they meet
    const { W } = copeOf(P, S, c.st), fall = [[H - 0.026, -W / 2], [H, 0], [H - 0.026, W / 2]];
    flat2d(F.box(-W / 2, W / 2, 0, W, zt, H, 'conc', g)).noPlan = true;
    F.box(-W / 2, W / 2, 0, W, zt, H - 0.025, 'conc');
    F.run(-W / 2, W / 2, fall, 'conc');
    calm(d.ext(F.at(0, -W / 2, 0), F.out, W, fall, 'conc', { u: [0, 0, 1], flat: true }));
  }
  // (the bond on the outside, where the other side is not in its way)
  bond(g, d, F, after ? 0.07 : s.L - 0.02, s, c.st === 'steel' ? C.h / 2 : c.st === 'conc' ? S.cd / 2 : c.both ? P.T / 2 + S.pil : pierIn(P, s), zb, c.both ? 1 : -1);
}
