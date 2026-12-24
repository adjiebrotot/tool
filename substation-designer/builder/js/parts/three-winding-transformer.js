/* Three-winding transformer (tx3): one component of the library, in a file of its own (library.js gathers
   them). A power transformer with a medium and a low voltage winding, each made to feed a switchyard. Its
   tank, cooling, bushings, tap changer and fittings are the two-winding unit's (power.js, tank.js,
   cooling.js, power-transformer.js); this file says how three windings share them.

   Where the windings come out (GOST 12965-85, three-winding units of 110 and 150 kV, drawing 3): the HV
   and its neutral on one long side, on the other the MV with its neutral at the tank's end and the LV
   beside it, all in one row; the conservator along the narrow side. Here the HV is at +x as on the
   two-winding unit, the MV and LV at -x, and the conservator lies across the +y end. A winding up to
   36 kV leaves by a cable box on that wall, a higher one by open bushings, unless set otherwise. The MV
   and LV are two systems, so their nearest phases stand the higher one's phase to phase clearance apart.

   How big it is. A two-winding unit of S holds two windings of S; so three of S1, S2 and S3 take the
   frame of a two-winding one of (S1 + S2 + S3) / 2 (frame3). 40/40/40 MVA at 110 kV: a frame of 60 MVA,
   23.7 t of oil and 83 t in all, against 23.2 and 83 t in GOST 12965-85, and 22.1 and 80.6 t of a
   maker's. 63/63/63 MVA: 32.5 and 114 t against 30.3 and 117.5 t. (A two-winding 40 MVA unit of the
   same standard: 17.6 and 68 t.)

   Impedances, one for each pair of windings on the HV rating (IEC 60076-1): with the LV innermost and
   the HV outermost, as a step-down unit is wound, the outer pair's is a little more than the sum of the
   other two. 110 kV units: HV-MV 10.5, HV-LV 17 to 18.5, MV-LV 6 to 7%; 220 kV: 12 to 14, 22 to 24, 7 to
   9%; 220 kV autotransformers: 8 to 11, 28 to 34, 18 to 24% (GOST 12965-85 and makers' tables).

   Neutrals: YNyn0d11 is the common group. The delta LV carries the third harmonics, and its network is
   earthed, if it is to be, by an earthing transformer on it; the MV's neutral goes to earth or to a
   resistor. A fourth group (YNyn0yn0+d11) is a buried delta, its corner out on the cover. */

import { place, Geo } from '../geo.js';
import { def, r2 } from './common.js';
import { COOLING, txDefaults, bushGap, hvGap, txOil, txZ, BUNDM, FILL, WATER, bundDepth, FW, FWTO, fwHParam, oilGeom, lvCable, hvCable, cableConn, boxUpTo, encDims, oilUnit, marshallingBox, bund, bushing, isAuto, ZP, bundOut, massOf, WT, railY } from './power.js';
import { tapPlan, fittings, zGrow, cabledEnd } from './power-transformer.js';
import { txTank, gelWidth, wallBays } from './tank.js';

/* ---- What the ratings say ------------------------------------------------------------------- */
/* The vector group's parts: HV, MV and LV, and a fourth for a buried delta. { n, mn, ln: whether each
   neutral comes out, auto: the MV is a tap on the HV winding, tert: a buried delta, pair: the HV and
   MV's part with that delta, the group its two-winding cousin would carry } */
export function groups3(v) {
  const t = String(v || '').match(/[A-Z]+|[a-z]+\d*/g) || [], out = k => /^[yz]n/i.test(t[k] || ''), tert = t.length > 3 && /^d/.test(t[3]);
  return { t, n: out(0), mn: out(1), ln: out(2), auto: isAuto(v), tert, delta: /^d/.test(t[2] || ''), pair: (t[0] || 'YN') + (t[1] || 'yn0') + (tert ? t[3] : '') };
}
// The two-winding rating with as much winding in it
export const frame3 = P => ((+P.mva || 0) + (+P.mvaM || 0) + (+P.mvaL || 0)) / 2;
const MASS = 3.5;                                               // times its oil's (3.6 in GOST 12965-85)
export const mass3 = P => massOf(P.oil, false, MASS);
// Its impedances by default: HV-MV, HV-LV, MV-LV
const z3 = P => { const z = txZ(P.mva, P.hv), a = isAuto(P.vector); return a ? [0.8 * z, 2.55 * z, 1.7 * z] : [1.05 * z, 1.8 * z, 0.65 * z]; };
const r1 = v => Math.round(v * 10) / 10;
/* The two-winding unit whose tank it has, for what they share (zGrow): the widest leakage channel, the
   HV to LV one, sets how far the outer winding stands out */
const like = P => ({ mva: frame3(P), hv: P.hv, lv: P.mv, vector: P.vector, z: txZ(frame3(P), P.hv) * (+P.zhl || z3(P)[1]) / z3(P)[1] });
const step = kv => Math.max(0.35 + kv / 140, bushGap(kv));      // the spacing of a winding's phases
const isCable = (P, w) => lvCable({ lvTerm: P[w + 'Term'], lv: P[w] });
const turret = kv => 0.2 + kv / 1500;
const neutKv = kv => Math.min(kv * 0.3, 36);
const hvNeut = P => (isAuto(P.vector) ? 36 : Math.min(P.hv * 0.3, 72.5));
/* The HV neutral stands beyond the last phase, its turret and that phase's a hand apart: how far beyond,
   and what the row needs past its last phase at that end */
const beyond = P => r2(Math.max(0.75, turret(P.hv) + turret(hvNeut(P)) + 0.2)), hvEnd = P => (groups3(P.vector).n && !hvCable(P) ? beyond(P) + 0.35 : 0.9);

/* ---- The -x side ----------------------------------------------------------------------------- */
/* The MV and LV along it, the one at the -y end first: { w (which), kv, mva, S, cable, neutral, side
   (which end is its outer one, where its neutral or its box's arresters go), out and inn (how far it
   reaches from its middle that way and towards the other), y (its middle) }, and need, the tank length
   that takes. A cable box keeps the end of the wall beyond it for the marshalling cabinet (-y) or the
   drain valve (+y). */
export function side3(P, S = P) {
  const G = groups3(P.vector), order = P.mvEnd === 'r' ? ['lv', 'mv'] : ['mv', 'lv'];
  const row = order.map((w, i) => {
    const kv = P[w], q = { w, kv, mva: P[w === 'mv' ? 'mvaM' : 'mvaL'], S: S[w + 'S'] || step(kv), cable: isCable(P, w), neutral: w === 'mv' ? G.mn : G.ln, side: i ? 1 : -1 };
    if (q.cable) { q.inn = q.S + (boxUpTo(kv) ? 0.5 : encDims(kv).r + 0.1); q.out = q.inn + (i ? 0.55 : frame3(P) < 25 ? 0.65 : 0.95); }
    else { q.inn = q.S + turret(kv) + 0.15; q.out = q.neutral ? q.S + 0.7 + turret(neutKv(kv)) + 0.15 : q.inn; }
    return q;
  });
  const [a, b] = row, c = !a.cable && !b.cable ? a.S + b.S + bushGap(Math.max(a.kv, b.kv)) : a.inn + b.inn + 0.12;
  const L = P.L || 0, free = L - a.out - c - b.out;
  a.y = r2(-L / 2 + a.out + free / 2); b.y = r2(a.y + c);
  return { row, need: a.out + c + b.out, mv: row.find(q => q.w === 'mv'), lv: row.find(q => q.w === 'lv') };
}
// The tank's length: the frame's, never less than the HV row or the two on the other side take
const length3 = P => r2(Math.max(txDefaults(frame3(P)).L + 3 * zGrow(like(P)), Math.ceil(2 * (hvGap(P.hv) + hvEnd(P)) * 20) / 20, Math.ceil(side3({ ...P, L: 0 }, {}).need * 20) / 20));
const oil3 = P => {
  const D = txDefaults(frame3(P)), k = zGrow(like(P));
  return Math.round(0.9 * txOil(frame3(P), P.hv, P.mv, P.vector) / 100) * 100 + (k ? Math.round(6 * D.H * (Math.min(4.2, D.W + k) * (D.L + 3 * k) - D.W * D.L)) * 100 : 0);
};
/* The spacing of a winding's phases on a tank shorter than it needs: all of them closer by the same */
const fit3 = (P, w) => { const { need, row } = side3({ ...P, L: 0 }, {}), room = 2 * (row[0].S + row[1].S); return r2(step(P[w]) * Math.max(0.4, Math.min(1, 1 - (need - P.L) / room))); };

export function tx3Dims(P) {
  const { row } = side3(P), open = row.filter(q => !q.cable), reach = q => q.S + 0.8 + (q.kv > 20 ? 1 : 0.7) + 0.17, air = q => q.cable && boxUpTo(q.kv);
  const terms = open.map(q => ({ x: -P.W / 2 + 0.45, y: q.y + q.S, kv: q.kv, mul: 1.2 }));
  if (!hvCable(P)) terms.push({ x: P.W / 2 - 0.5, y: P.hvS, kv: P.hv, mul: 1.12 });
  return { fit: true, across: true, single: P.oltc === 'detc', hv: hvCable(P) ? 0 : P.hv, hvS: P.hvS, hvX: P.W / 2 - 0.5, terms, mva: frame3(P), massK: MASS,
    boxY: air(row[0]) ? reach(row[0]) - row[0].y : 0, lvY: air(row[1]) ? reach(row[1]) + row[1].y : 0,
    L: P.L, W: P.W, H: P.H, radN: P.radN, cooler: P.cooling === 'OFAF' ? P.cooler : null, bundM: P.bundM, oil: P.oil, cooling: P.cooling, bundD: P.bundD, fill: P.fill, water: P.water, fw: P.fw, fwH: P.fwH };
}

const TERM = [['auto', 'Cable up to 36 kV, else open bushings'], ['cable', 'Cable connection'], ['bush', 'Open bushings']];
def({
  type: 'tx3', name: 'Three-winding transformer', short: 'Three-winding transformer', group: 'tx', desig: 'TR1', kind: 'item',
  grips: { rot: true },
  params: [
    { k: 'mva', label: 'HV rating', unit: 'MVA', min: 1, max: 2000, step: 1, def: () => 60 },
    { k: 'mvaM', label: 'MV rating', unit: 'MVA', min: 0.5, max: 2000, step: 1, def: (c, P) => P.mva },
    { k: 'mvaL', label: 'LV rating', unit: 'MVA', min: 0.2, max: 2000, step: 1, def: (c, P) => r1(P.mva / 3) },
    { k: 'hv', label: 'HV winding', unit: 'kV', min: 1, max: 800, step: 1, def: c => c.kv || 132 },
    { k: 'mv', label: 'MV winding', unit: 'kV', min: 0.4, max: 765, step: 0.1, def: (c, P) => P.hv >= 200 ? 132 : P.hv >= 120 ? 66 : P.hv > 36 ? 33 : 11 },
    { k: 'lv', label: 'LV winding', unit: 'kV', min: 0.4, max: 400, step: 0.1, def: (c, P) => P.hv >= 200 ? 33 : P.mv > 12 ? 11 : 0.4 },
    { k: 'vector', label: 'Vector group', text: true, eg: ['YNyn0d11', 'YNa0d11', 'YNd11d11', 'YNyn0yn0+d11'], def: (c, P) => P.hv >= 220 && P.mv >= 66 ? 'YNa0d11' : 'YNyn0d11' },
    { k: 'z', label: 'Impedance HV to MV', unit: '%', tip: 'All three impedances are on the HV rating.', min: 2, max: 60, step: 0.1, def: (c, P) => r1(z3(P)[0]) },
    { k: 'zhl', label: 'Impedance HV to LV', unit: '%', min: 2, max: 90, step: 0.1, def: (c, P) => r1(z3(P)[1]) },
    { k: 'zml', label: 'Impedance MV to LV', unit: '%', min: 1, max: 60, step: 0.1, def: (c, P) => r1(z3(P)[2]) },
    COOLING,
    { k: 'cooler', label: 'Coolers', opts: [['rad', 'Radiators'], ['unit', 'Unit coolers']], def: () => 'rad', when: P => P.cooling === 'OFAF' },
    { k: 'hvTerm', label: 'HV connection', opts: [['bush', 'Open bushings'], ['cable', 'Cable connection']], def: () => 'bush' },
    { k: 'mvTerm', label: 'MV connection', opts: TERM, def: () => 'auto' },
    { k: 'lvTerm', label: 'LV connection', opts: TERM, def: () => 'auto' },
    { k: 'mvEnd', label: 'MV stands at', opts: [['l', 'One end (−y)'], ['r', 'Other end (+y)']], def: () => 'l' },
    { k: 'L', label: 'Tank length', unit: 'm', min: 1, max: 20, step: 0.05, def: (c, P) => length3(P) },
    { k: 'W', label: 'Tank width', unit: 'm', min: 0.8, max: 8, step: 0.05, def: (c, P) => r2(Math.min(4.2, txDefaults(frame3(P)).W + zGrow(like(P)))) },
    { k: 'H', label: 'Tank height', unit: 'm', min: 0.8, max: 8, step: 0.05, def: (c, P) => txDefaults(frame3(P)).H },
    { k: 'hvS', label: 'HV bushing spacing', unit: 'm', min: 0.3, max: 6, step: 0.05, def: (c, P) => r2(Math.max(0.3, Math.min(P.L / 2 - hvEnd(P), hvGap(P.hv)))) },
    { k: 'mvS', label: 'MV bushing spacing', unit: 'm', min: 0.2, max: 6, step: 0.05, def: (c, P) => fit3(P, 'mv') },
    { k: 'lvS', label: 'LV bushing spacing', unit: 'm', min: 0.2, max: 4, step: 0.05, def: (c, P) => fit3(P, 'lv') },
    { k: 'oil', label: 'Oil volume', unit: 'L', min: 0, max: 300000, step: 100, def: (c, P) => oil3(P) },
    { k: 'radN', label: 'Radiator banks per end', min: 0, max: 6, step: 1, def: (c, P) => frame3(P) < 10 ? 1 : frame3(P) < 100 ? 2 : 3 },
    { k: 'oltc', label: 'Tap changer', opts: [['oltc', 'On-load tap changer'], ['detc', 'Off-circuit tap changer']], def: () => 'oltc' },
    { k: 'taps', label: 'Tap range', text: true, def: () => '+/-10 %, 17 positions', eg: ['+/-10 %, 17 positions', '+/-16 %, 33 positions', '+/-5 %, 5 positions'] },
    BUNDM, FILL, WATER,
    { k: 'bundD', label: 'Bund depth', unit: 'm', min: 0, max: 4, step: 0.05, def: (c, P) => bundDepth(tx3Dims(P)) },
    FW, FWTO, fwHParam(tx3Dims),
  ],
  build(P) {
    const g = new Geo(), D = tx3Dims(P), G = oilGeom(D), { L, W } = P, zc = G.zc, term = {}, V = groups3(P.vector);
    const hvc = hvCable(P), T = P.oltc === 'detc' ? null : tapPlan({ ...P, lv: P.mv }), { row } = side3(P);
    const wall = wall3(P, D, G, row);
    oilUnit(g, { ...D, shell: txTank, hvK: P.hv, oct: T ? Math.min(T.oct, G.clen * 0.3) : 0, hang: wall.hang }, G);
    bund(g, D, G);
    // HV and its neutral, as on a two-winding unit
    let hvBox = null;
    if (hvc) { hvBox = cableConn(g, P, G, 1, P.hv, P.hvS, false); term.hv = hvBox.term; term.hvCable = hvBox.entry; }
    else term.hv = [-1, 0, 1].map(i => bushing(g, W / 2 - 0.5, i * P.hvS, zc, P.hv, { mul: 1.12, dir: [1, 0], ct: true, foot: true }));
    const hn = V.n ? { x: W / 2 - 0.45, y: -Math.min(L / 2 - 0.35, P.hvS + (hvc ? 0.75 : beyond(P))), kv: hvNeut(P) } : null;
    if (hn) term.n = bushing(g, hn.x, hn.y, zc, hn.kv, { mul: 0.7, dir: [1, 0], ct: true, ctDir: [0, -1], foot: true });
    // MV and LV: open bushings with a neutral at the outer end, or a cable connection on the wall, an
    // air box's arresters on its outer side
    const lns = [], box = {};
    let ext = 0.6;
    for (const q of row) {
      const nk = q.w === 'mv' ? 'mn' : 'ln';
      if (q.cable) {
        const t = new Geo(), c = cableConn(t, { ...P, mva: q.mva }, G, -1, q.kv, q.S, { side: q.side, miss: wall.M.y + 0.355 * wall.M.w + 0.02 - q.y }, { keep: [-1, 1].map(k => [k * railY(L) - 0.28 - q.y, k * railY(L) + 0.28 - q.y]) }), at = l => l && l.map(p => [p[0], p[1] + q.y, p[2]]);
        g.p.push(...place(t.p, [0, q.y, 0], 0));
        term[q.w] = at(c.term); term[q.w + 'Cable'] = at(c.entry);
        box[q.w] = { ...c, lvc: at(c.lvc) };
        ext = Math.max(ext, c.ext);
        if (q.neutral) lns.push({ k: nk, y: q.y + q.side * (q.S + 0.3), air: c.air, term: term[nk] = [-W / 2 - 0.45, q.y + q.side * (q.S + 0.3), c.term[0][2]] });
      } else {
        term[q.w] = [-1, 0, 1].map(i => bushing(g, -W / 2 + 0.45, q.y + i * q.S, zc, q.kv, { mul: 1.2, dir: [-1, 0], ct: true, foot: true }));
        if (q.neutral) { const y = q.y + q.side * (q.S + 0.7), kv = neutKv(q.kv); lns.push({ k: nk, x: -W / 2 + 0.45, y, kv, open: true, term: term[nk] = bushing(g, -W / 2 + 0.45, y, zc, kv, { mul: 0.7, dir: [-1, 0], foot: true }) }); }
      }
    }
    const M = wall.M, mb = marshallingBox(g, W, L, M.z, M);
    const pipe = [0, 0.35, 0.7, 1.05].map(v => [-0.12 * W, L / 2 - 1.05 + v, 0.15]), ks = Math.max(0.2, Math.min(G.clen * 0.32, W / 2 - 0.55));
    // The tap changer's head between two phases, its drive shaft down the wall clear of the stiffeners
    const ribs = wallBays(L).ribs, free = y => ribs.every(b => Math.abs(b - y) > 0.2);
    let headY = P.hvS / 2;
    for (let k = 1; k < 10 && !free(headY); k++) headY = [P.hvS / 2 + k * 0.05, P.hvS / 2 - k * 0.05].find(free) ?? P.hvS / 2;
    fittings(g, { ...P, lv: P.mv, vector: V.pair, tv: 0 }, D, G, { hvBox, hvc, hn, T, term, M, lns, spans: wall.spans, headY: hvBox && hvBox.air ? null : headY,
      rows: row.filter(q => !q.cable), busy: [...pipe, [-ks, L / 2 - 0.2, 0.2], [ks, L / 2 - 0.2, 0.2]], wall: T ? [[wall.hang.tap.y, 0.16]] : [] });
    const tops = [...term.hv, ...term.mv, ...term.lv].map(t => t[2]);
    return {
      prims: g.p, term, mb, lowZ: Math.min(...tops) - 0.3,
      foot: { x: W / 2 + Math.max(ext, hvBox ? hvBox.ext : 0.6), y: Math.max(L / 2 + G.radD + 0.5, G.cy + G.cr + 0.1) },
      bund: bundOut(D, G), mass: mass3(P),
      cable: { mv: !!box.mv, lv: !!box.lv, mvc: box.mv ? box.mv.lvc : null, lvc: box.lv ? box.lv.lvc : null, hv: hvc }, consTop: G.consTop,
      route: { dir: [-1, 0], x: -(G.bx + WT), w: W + 0.6 },   // rolled out on its rails towards -x
    };
  },
});

/* What hangs on the -x wall beside the windings' own: the marshalling cabinet, towards the -y end where
   the wall is free; the breathers and the conservator's drain towards the +y end, under the arresters of
   a cable box there. Each looks for the first place that nothing else takes at its height.
   { M (the cabinet: y, w, h, z), hang (tank.js, conservatorAcross), spans (the boxes, for fittings) } */
function wall3(P, D, G, row) {
  const { L } = P, taken = [], spans = [];              // [from, to, its underside, whether pipes pass behind it]
  for (const q of row) {
    if (!q.cable) { if (q.neutral) { const y = q.y + q.side * (q.S + 0.7); taken.push([y - 0.2, y + 0.2, 0]); } continue; }
    const air = boxUpTo(q.kv), E = air ? null : encDims(q.kv), half = q.S + (air ? 0.5 : E.r + 0.1);
    const low = air ? G.zt - 0.13 - Math.min(G.zt - ZP - 0.52, 1.7, Math.max(1.1, P.H * 0.4)) : 0;
    taken.push([q.y - half, q.y + half, 0]);
    spans.push([q.y - half - 0.1, q.y + half + 0.1]);
    if (!air) continue;
    const at = v => q.y + q.side * v, pitch = q.kv > 20 ? 0.5 : 0.35, ends = [at(q.S + 0.63), at(q.S + 0.97 + 2 * pitch)].sort((a, b) => a - b);
    taken.push([...ends, low - 0.13, true], [at(q.S + 0.55) - 0.03, at(q.S + 0.55) + 0.03, 0, true]);
    if (q.neutral) taken.push([at(q.S + 0.3) - 0.15, at(q.S + 0.3) + 0.15, 0]);
  }
  const lowOver = (a, b, pipe) => taken.reduce((m, [c, e, z, by]) => (b > c && a < e && !(pipe && by) ? Math.min(m, z) : m), G.zt);
  // The cabinet: as wide as there is room for, from the -y end
  let M = null;
  // (on a small tank, nearer the corner and lower under the arresters)
  for (const [edge, foot, least] of [[0.15, 0.5, 0.6], [0.08, 0.5, 0.6], [0.08, 0.2, 0.45]]) for (let w = 0.9; w > 0.4 && !M; w -= 0.15) for (let y = -L / 2 + edge + w / 2; y + w / 2 < L / 2 - 0.4 && !M; y += 0.05) {
    const z0 = G.zb + foot, top = lowOver(y - w / 2 - 0.05, y + w / 2 + 0.05) - 0.2;
    if (top < z0 + least) continue;
    M = { y: r2(y), w: r2(w), z: z0, h: r2(Math.min(1.45, top - z0)) };
  }
  if (!M) M = { y: 0.3 - L / 2, w: 0.45, z: G.zb + 0.2, h: 0.45 };
  taken.push([M.y - M.w / 2 - 0.05, M.y + M.w / 2 + 0.05, 0]);
  /* The breathers from the +y end inwards, their pipe coming down past what overhangs them */
  const wide = gelWidth({ hvK: P.hv, oil: P.oil }), z1 = ZP + 0.12 + 1.6, hang = { tap: { y: L / 2 - 0.3 } };
  const clear = (a, b, z, pipe) => lowOver(a, b, pipe) > z;
  for (let y = L / 2 + 0.12 - wide / 2; y > -L / 2 + wide / 2 && !hang.main; y -= 0.05) {
    if (!clear(y - wide / 2, y + wide / 2, z1 + 0.2)) continue;
    const first = y - wide / 2;
    // straight down on the first, else beside the nearest gap
    let via = null;
    for (let k = 0; k < 40 && via == null; k++) for (const v of [first + 0.13 + k * 0.05, first + 0.13 - k * 0.05]) if (via == null && clear(v - 0.03, v + 0.03, G.zt - 0.01, true)) via = v;
    hang.main = { y, z: z1, via: via == null || Math.abs(via - first - 0.13) < 0.01 ? null : via };
  }
  if (!hang.main) hang.main = { y: L / 2 + 0.12 - wide / 2, z: z1 };
  taken.push([hang.main.y - wide / 2, hang.main.y + wide / 2, 0]);
  for (let y = L / 2 - 0.12; y > L / 2 - 1.8 && !hang.drain; y -= 0.05) if (clear(y - 0.1, y + 0.1, G.zt - 0.01, true)) hang.drain = { y };
  return { M, hang, spans };
}
