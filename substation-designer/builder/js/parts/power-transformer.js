/* Power transformer (tx): one component of the library, in a file of its own (library.js gathers them).
   What it shares with the other transformers, reactors, capacitor banks and fire walls is in power.js;
   its tank and conservator are in tank.js.

   How the ratings shape it. The vector group says which neutrals and whether a tertiary come out. The
   impedance sets the leakage channel between the windings, so the tank's width, copper and oil. The
   tap range sets the step voltage and current, so the tap changer's head, the number of them (one for
   three phases to 1300 A, else one to a phase: Reinhausen VACUTAP VR), its oil compartment, its drive
   and the plates on its dial. Heads, shafts and bevel gear are as in the VACUTAP VM's drawings (head
   flange 740 mm on 24 holes, shaft 25 mm).

   The rest is as utilities ask for (NamPower and OPTCL power transformer specifications, IEEMA's
   standardisation manual): core and clamp earths brought out to a box with links, a 150 mm vacuum
   valve, more than one manhole, a pressure relief device for each 40 000 L or so and a sudden pressure
   relay from 220 kV, neutral copper on porcelain posts not over 700 mm apart, down to two earth flats,
   a buried tertiary's corner on two bushings, joined and earthed. */

import { roundedRun } from '../geo.js';
import { Detail, bolts, boltCircle, hatch, dial, gland, placard, face } from './detail.js';
import { circle, lug, plate, steel } from './shapes.js';
import { def, r2, Geo } from './common.js';
import { txVector, hasTert, COOLING, txDefaults, bushGap, hvGap, txOil, txZ, BUNDM, FILL, WATER, bundDepth, txDims, FW, FWTO, fwHParam, oilGeom, lvCable, hvCable, cableConn, boxUpTo, encDims, oilUnit, marshallingBox, bund, bushing, hvNeutral, isAuto, tertRow, ZP, lvNeutral, bundOut, massOf, WT, railY, buchholzPipe, ratingPlate, handWheel } from './power.js';
import { txTank, wallBays, wheelX } from './tank.js';

// What a cabled winding ends on, by its voltage
export const cabledEnd = (kv, side) => (boxUpTo(kv) ? 'a cable box' : 'an oil-filled or plug-in termination per phase') + '. The ' + side + ' bay ends at a sealing end.';

def({
  type: 'tx', name: 'Power transformer', short: 'Power transformer', group: 'tx', desig: 'TR1', kind: 'item',
  // What a drag on its handles may size or turn (grips.js)
  grips: { rot: true },
  params: [
    { k: 'mva', label: 'Rating', unit: 'MVA', min: 1, max: 2000, step: 1, def: () => 60 },
    { k: 'hv', label: 'HV winding', unit: 'kV', min: 1, max: 800, step: 1, def: c => c.kv || 132 },
    { k: 'lv', label: 'LV winding', unit: 'kV', min: 0.4, max: 765, step: 0.1, def: () => 33 },
    { k: 'vector', label: 'Vector group', text: true, eg: ['YNd1', 'Dyn11', 'YNyn0', 'YNa0d11'], def: (c, P) => txVector(P.hv, P.lv), tip: 'From 220 kV the default is an autotransformer. A third group starting with d draws the tertiary bushings.' },
    { k: 'tv', label: 'Tertiary winding', unit: 'kV', min: 0, max: 66, step: 0.05, def: (c, P) => P.hv >= 330 ? 15.75 : 11, when: P => hasTert(P.vector), tip: '0 leaves a buried stabilising tertiary.' },
    { k: 'z', label: 'Impedance', unit: '%', min: 2, max: 30, step: 0.1, def: (c, P) => txZ(P.mva, P.hv), tip: 'On the ONAN rating. Typically 8 to 12% at 132 kV, 12 to 16% at 400 kV.' },
    COOLING,
    { k: 'cooler', label: 'Coolers', opts: [['rad', 'Radiators'], ['unit', 'Unit coolers']], def: () => 'rad', when: P => P.cooling === 'OFAF', tipOpts: { unit: 'finned tubes, each unit with its own fans and pump.' } },
    { k: 'L', label: 'Tank length', unit: 'm', min: 1, max: 20, step: 0.05, def: (c, P) => txLength(P) },
    { k: 'W', label: 'Tank width', unit: 'm', min: 0.8, max: 8, step: 0.05, def: (c, P) => r2(Math.min(4.2, txDefaults(P.mva).W + zGrow(P))) },
    { k: 'H', label: 'Tank height', unit: 'm', min: 0.8, max: 8, step: 0.05, def: (c, P) => txDefaults(P.mva).H },
    { k: 'hvS', label: 'HV bushing spacing', unit: 'm', min: 0.3, max: 6, step: 0.05, def: (c, P) => r2(Math.min(P.L / 2 - 0.9, hvGap(P.hv))), tip: 'Between centres. Keeps N between the terminals by default.' },
    { k: 'lvS', label: 'LV bushing spacing', unit: 'm', min: 0.2, max: 4, step: 0.05, def: (c, P) => r2(Math.min(P.L / 2 - 0.7, Math.max(0.35 + P.lv / 140, bushGap(P.lv)))) },
    { k: 'hvTerm', label: 'HV connection', opts: [['bush', 'Open bushings'], ['cable', 'Cable connection']], def: () => 'bush', tipOpts: P => ({ cable: cabledEnd(P.hv, 'HV') }) },
    { k: 'lvTerm', label: 'LV connection', opts: [['auto', 'Cable up to 36 kV, else open bushings'], ['cable', 'Cable connection'], ['bush', 'Open bushings']], def: () => 'auto', tipOpts: P => ({
      cable: cabledEnd(P.lv, 'LV'),
      bush: 'the LV bay ends at a gantry that carries the span over the road.' }) },
    { k: 'oil', label: 'Oil volume', unit: 'L', min: 0, max: 300000, step: 100, def: (c, P) => txOil(P.mva, P.hv, P.lv, P.vector) + zOil(P), tip: 'Sets the fire separation G and the bund.' },
    { k: 'radN', label: 'Radiator banks per end', min: 0, max: 6, step: 1, def: (c, P) => P.mva < 10 ? 1 : P.mva < 100 ? 2 : 3 },
    { k: 'coolAt', label: 'Coolers at', opts: [['both', 'Both ends'], ['l', 'One end (−y)'], ['r', 'Other end (+y)']], def: () => 'both', when: P => P.radN > 0, tip: 'One end leaves the other free for the tap changer or a fire wall.' },
    { k: 'coolGap', label: 'Cooler bank apart', unit: 'm', min: 0, max: 20, step: 0.1, def: () => 0, when: P => P.radN > 0 && P.coolAt !== 'both', tip: 'Clear way from the tank to a cooler bank on its own feet, joined by oil pipes. 0 hangs the coolers on the tank.' },
    { k: 'oltc', label: 'Tap changer', opts: [['oltc', 'On-load tap changer'], ['detc', 'Off-circuit tap changer']], def: () => 'oltc' },
    { k: 'taps', label: 'Tap range', text: true, def: () => '+/-10 %, 17 positions', eg: ['+/-10 %, 17 positions', '+/-16 %, 33 positions', '+/-5 %, 5 positions'], tip: 'Range and positions, e.g. +/-10 %, 17 positions.' },
    BUNDM, FILL, WATER,
    { k: 'bundD', label: 'Bund depth', unit: 'm', min: 0, max: 4, step: 0.05, def: (c, P) => bundDepth(txDims(P)), tip: 'Holds 110% of the oil and the water allowance by default.' },
    FW, FWTO, fwHParam(txDims),
  ],
  build(P) {
    const g = new Geo(), D = txDims(P), G = oilGeom(D), { L, W } = P, zc = G.zc, term = {};
    const cable = lvCable(P), hvc = hvCable(P), T = P.oltc === 'detc' ? null : tapPlan(P);
    const lv = lvWall(P, G);
    // The LV neutral, on the cover beside the LV bushings (in a cable box it comes out of its front)
    const ln = lvNeutral(P.vector) && !cable ? { x: -W / 2 + 0.45, y: -Math.min(L / 2 - 0.35, P.lvS + 0.7), kv: Math.min(P.lv * 0.3, 36) } : null;
    oilUnit(g, { ...D, shell: txTank, hvK: P.hv, oct: T ? Math.min(T.oct, G.clen * 0.3) : 0, lvHalf: lv.half, lvLow: lv.air ? lv.low - 0.05 : null, lvBar: ln ? ln.y : null }, G);
    bund(g, D, G);
    // HV: open bushings on the +x side, horns facing out over the bay, or a cable connection on
    // the +x wall; the neutral beside them
    let hvBox = null;
    if (hvc) {
      hvBox = cableConn(g, P, G, 1, P.hv, P.hvS, false);
      term.hv = hvBox.term;
      term.hvCable = hvBox.entry;
    } else term.hv = [-1, 0, 1].map(i => bushing(g, W / 2 - 0.5, i * P.hvS, zc, P.hv, { mul: 1.12, dir: [1, 0], ct: true, foot: true }));
    // (an autotransformer's neutral is brought out on a 36 kV bushing)
    const hn = hvNeutral(P.vector) ? { x: W / 2 - 0.45, y: -Math.min(L / 2 - 0.35, P.hvS + 0.75), kv: isAuto(P.vector) ? 36 : Math.min(P.hv * 0.3, 72.5) } : null;
    if (hn) term.n = bushing(g, hn.x, hn.y, zc, hn.kv, { mul: 0.7, dir: [1, 0], ct: true, ctDir: [0, -1], foot: true });
    const tr = tertRow(P);
    if (tr) term.tv = tr.xs.map(x => bushing(g, x, tr.y, zc, Math.max(12, P.tv * 1.5), { mul: 1.0, horns: false, foot: true }));
    // LV: a cable connection on the -x wall with its cables down into a duct (its arresters on the
    // tank by an air box), or open bushings
    let lvc = null, lvBox = null;
    if (cable) {
      lvBox = cableConn(g, P, G, -1, P.lv, P.lvS, true);
      term.lv = lvBox.term;
      term.lvCable = lvBox.entry;
      lvc = lvBox.lvc;
    } else {
      term.lv = [-1, 0, 1].map(i => bushing(g, -W / 2 + 0.45, i * P.lvS, zc, P.lv, { mul: 1.2, dir: [-1, 0], ct: true, foot: true }));
    }
    if (lvNeutral(P.vector)) term.ln = cable ? [-W / 2 - 0.45, -(P.lvS + 0.3), term.lv[0][2]] : bushing(g, ln.x, ln.y, zc, ln.kv, { mul: 0.7, dir: [-1, 0], foot: true });
    // Marshalling (control) cabinet on the -x wall
    const M = cabinet(P, G, lv);
    const mb = marshallingBox(g, W, L, M.z, M);
    fittings(g, P, D, G, { hvBox, lvBox, cable, hvc, hn, ln, tr, T, term, M, lv });
    const tops = term.hv.concat(term.lv).map(t => t[2]);
    return {
      prims: g.p, term, mb, lowZ: Math.min(...tops) - 0.3,
      foot: unitFoot(W / 2 + Math.max(lvBox ? lvBox.ext : 0.6, hvBox ? hvBox.ext : 0.6), L / 2 + G.radD + 0.5, G.bank),
      bund: bundOut(D, G), mass: massOf(P.oil, false),
      cable: { lv: cable, lvc, hv: hvc }, consTop: G.consTop,
      route: { dir: [-1, 0], x: -(G.bx + WT), w: W + 0.6 },   // rolled out on its rails towards -x
    };
  },
});

// What it stands on, from its middle; with a cooler bank apart, out to the bank's end (at: the middle of that)
const unitFoot = (x, y, B) => (B ? { x: Math.max(x, B.r + 0.2), y: (y + B.y1 + 0.2) / 2, at: [0, B.s * (B.y1 + 0.2 - y) / 2] } : { x, y });

const up = [0, 0, 1], X = [1, 0, 0], clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const flat = q => { q.only2d = true; return q; };          // the drawings' plain box or cylinder

/* What an LV cable connection takes of the -x wall: how far it reaches along it from the middle, its
   underside, and the leg nearest the tank's end (as cableConn draws them) */
function lvWall(P, G) {
  if (!lvCable(P)) return { half: 0, low: G.zt, leg: 0, air: false };
  if (boxUpTo(P.lv)) return { half: P.lvS + 0.5, low: G.zt - 0.05 - Math.min(G.zt - ZP - 0.52, 1.7, Math.max(1.1, P.H * 0.4)), leg: P.lvS + 0.39, air: true };
  const E = encDims(P.lv), top = G.zt + 0.15;
  return { half: P.lvS + E.r + 0.1, low: top - Math.min(E.h, top - ZP - 1) - 0.36, leg: P.lvS + E.r + 0.1, air: false };
}
/* The marshalling cabinet, 0.9 by 1.45 m at the -y end of that wall. On a small unit it is narrower,
   beside the leg of the cable box, and no taller than the room under the box. */
function cabinet(P, G, lv) {
  const M = { w: 0.9, h: 1.45, z: G.zb + 0.5, y: 0.6 - P.L / 2 }, e = -lv.leg - 0.05;
  if (!lv.half || M.y + M.w / 2 <= -lv.half - 0.05) return M;
  if (M.y + M.w / 2 > e) { M.w = clamp(Math.floor((e + P.L / 2 - 0.02) * 20) / 20, 0.45, 0.9); M.y = e - M.w / 2; }
  if (M.y + M.w / 2 > -lv.half - 0.05) { const top = lv.low - 0.22; M.z = clamp(top - M.h, ZP + 0.25, M.z); M.h = r2(Math.max(0.6, top - M.z)); }
  return M;
}

/* ---- What the impedance asks of the tank ------------------------------------------------------
   The leakage reactance of a core form unit goes with the leakage channel between its windings: the
   gap and a third of the two windings' depth. With the same core and turns, more impedance is a wider
   channel, and the outer winding, the tank round it and the spacing of the three legs grow by twice
   that. How wide the channel is to begin with (about 0.13 m at 132 kV, 0.18 m at 400 kV) is judged. */
export function zGrow(P) {
  const z0 = txZ(P.mva, P.hv), ch = 0.06 + 0.07 * Math.sqrt(Math.max(1, P.hv) / 132);
  return clamp(2 * ch * ((+P.z || z0) / z0 - 1), -0.12, 0.5);
}

// The tank's length: the rating's, longer by the three legs' share of that, never less than the HV bushings need
export const txLength = P => { const { L } = txDefaults(P.mva, P.hv), k = zGrow(P); return k ? r2(Math.max(Math.ceil(2 * (hvGap(P.hv) + 0.9) * 20) / 20, 2.3 * Math.pow(P.mva, 0.25) + 3 * k)) : L; };
// The oil that takes, L: about 0.6 of the tank's added volume, the rest of it winding and board
const zOil = P => { const k = zGrow(P), D = txDefaults(P.mva, P.hv); return k ? Math.round(600 * D.H * (Math.min(4.2, D.W + k) * txLength(P) - D.W * D.L) / 100) * 100 : 0; };

/* ---- What the tap range asks of the tap changer ------------------------------------------------
   The range and the number of positions are read from the text (+/-10 %, 17 positions; +5/-15 % in 16
   steps; +/-8 x 1.25 %). Current: the winding's at its lowest tap; step voltage: the range over the
   steps. With +/-10 % in 17 positions a 100 MVA 220 kV unit gives 292 A and 1588 V, as in the table of
   standard ratings of the IEEMA Power Transformer Standardisation Manual (annexure 2.2).
   Heads: one three-phase unit at the neutral end of a star winding, or in the middle of a delta
   winding up to 110 kV; three single-phase units where an autotransformer of a ratio under 2 taps the
   end of its common winding, in a delta above 110 kV, and above 1300 A (Reinhausen VACUTAP VR). The
   head is 740 mm across its flange (VACUTAP VM, drawing 893899) for about 280 kVA a step; how it grows
   and shrinks with the kVA it switches is judged. */
export function tapPlan(P) {
  const t = String(P.taps == null ? '' : P.taps).replace(/[−–]/g, '-'), detc = P.oltc === 'detc', num = r => { const m = t.match(r); return m ? +m[1] : null; };
  const by = t.match(/(\d+)\s*[x×*]\s*([\d.]+)\s*%/i), both = num(/(?:\+\s*\/\s*-|±)\s*(\d+(?:\.\d+)?)/);
  const steps = num(/(\d+)\s*(?:equal\s+)?steps?/i);
  const n = clamp(num(/(\d+)\s*(?:tap(?:ping)?\s*)?pos/i) || num(/(\d+)\s*taps?\b/i) || (steps ? steps + 1 : by ? 2 * by[1] + 1 : detc ? 5 : 17), 3, 35);
  const one = r => { const v = num(r); return v == null ? null : v; }, d0 = detc ? 5 : 10;
  let hi, lo;
  if (by) hi = lo = by[1] * by[2]; else if (both != null) hi = lo = both;
  else { hi = one(/\+\s*(\d+(?:\.\d+)?)/); lo = one(/-\s*(\d+(?:\.\d+)?)/); if (hi == null && lo == null) hi = lo = d0; }
  hi = clamp(hi || 0, 0, 40); lo = clamp(lo || 0, 0, 40);
  const delta = /^D/.test(String(P.vector || '')), line = isAuto(P.vector) && P.hv / P.lv < 2, kv = line ? P.lv : P.hv;
  const I = P.mva * 1000 / Math.sqrt(3) / kv / (1 - lo / 100) / (delta ? Math.sqrt(3) : 1);
  const step = (hi + lo) / 100 * kv * 1000 / (delta ? 1 : Math.sqrt(3)) / (n - 1), kva = I * step / 1000;
  const heads = line || (delta && kv > 110) || I > 1300 ? 3 : 1, k = clamp(Math.cbrt(kva / 278), 0.76, 1.2);
  // Its motor drive in a small, a standard or a large housing
  const drive = heads === 3 || k > 1.1 ? { w: 0.8, h: 1.35, d: 0.5 } : k < 0.85 ? { w: 0.6, h: 1.05, d: 0.4 } : { w: 0.7, h: 1.2, d: 0.45 };
  return { n, hi, lo, I, step, kva, heads, k, R: r2(0.37 * k), oct: r2(clamp(0.55 * k * (heads > 1 ? 1.6 : 1), 0.42, 1.1)), drive };
}

/* A dial with a mark for each of n positions, numbered round 300 degrees, its pointer and, beside it,
   the two red drag hands that stay where the range last reached */
function tapScale(g, p, normal, r, n) {
  const d = new Detail(g), at = t => p.map((v, i) => v + normal[i] * t), pg = [], a0 = Math.PI * 1.5 - Math.PI / 6, da = Math.PI * 5 / 3 / (n - 1), w = Math.min(da * 0.22, 0.035);
  d.cylAx(at(0), at(0.01), r, 'steelw');
  d.cylAx(at(0.01), at(0.012), r * 0.93, 'sign');
  for (let i = 0; i < n; i++) { const a = a0 - i * da; for (const [e, q] of [[w, 0.68], [w, 0.86], [-w, 0.86], [-w, 0.68]]) pg.push([r * q * Math.cos(a + e), r * q * Math.sin(a + e)]); }
  for (let i = 1; i < 6; i++) { const a = a0 - Math.PI * 5 / 3 + i * Math.PI * 5 / 18; pg.push([r * 0.64 * Math.cos(a), r * 0.64 * Math.sin(a)]); }
  d.ext(at(0.012), normal, 0.001, pg.reverse(), 'steelw', { u: [-normal[1], normal[0], 0] });
  const hand = (i, m, q, t) => { const a = a0 - i * da, o = at(t), F = [-normal[1] * Math.cos(a), normal[0] * Math.cos(a), Math.sin(a)]; d.cylAx(o, o.map((v, j) => v + F[j] * r * q), r * 0.03, m); };
  hand((n - 1) / 2, 'rubber', 0.66, 0.018);
  hand((n - 1) * 0.25, 'indC', 0.56, 0.015); hand((n - 1) * 0.7, 'indC', 0.56, 0.015);
  d.cylAx(at(0.012), at(0.022), r * 0.1, 'steelw');
}

/* ---- The on-load tap changer ------------------------------------------------------------------
   In the tank, with only its head on the cover (the diverter in its own oil, the selector under it).
   Each head: a flange on a ring welded to the cover, 24 bolts round it, the inner cover with its two
   windows, the gear unit on top, and three pipe bends 119 mm up: to the protective relay and on to the
   conservator's own compartment, the suction pipe brought down the wall to a valve, and the oil return,
   blanked off (VACUTAP VM, drawing 893899). The drive shaft runs from the gear unit to a bevel gear at
   the cover's edge and down the +x wall to the motor drive cabinet; with three heads they are coupled
   along the tank. */
function tapChanger(g, P, G, T, heads) {
  const d = new Detail(g), { W, L } = P, { zb, zc } = G, zs = zc + 0.17, R = T.R, q = R / 0.37, [hx, hy] = heads[0], S = T.drive;
  const xg = W / 2 + 0.12, xd = W / 2 + 0.075 + S.d / 2, xf = W / 2 + 0.075 + S.d, zd = zb + 0.55, zk = zd + S.h;
  const coupling = (p, a) => d.rev(p, a, [[0, 0], [0, 0.036], [0.05, 0.036], [0.055, 0.026], [0.07, 0.026], [0.075, 0.036], [0.1, 0.036], [0.1, 0]], 'brass', 16);
  /* (their pipes go out over the -x side to a conservator along the tank; to one across the +y end, over
     the +x side and between the phases, to the compartment at its +x end) */
  const oc = G.clen / 2 - Math.min(T.oct, G.clen * 0.3) / 2, sg = G.across ? 1 : -1, bend0 = G.across ? Math.PI * 0.25 : Math.PI * 0.75;
  const yo = G.across ? G.cy : G.cy + G.clen / 2 - Math.min(T.oct, G.clen * 0.3) / 2, zr = Math.min(zc + 0.62, G.cz - G.cr - (G.across ? 0.3 : 0.14)), last = heads.reduce((m, h) => Math.min(m, h[1]), hy), s45 = Math.SQRT1_2;
  const reach = R + 0.32, inside = W / 2 - 0.5 - 0.2 - P.hv / 1500 - (P.hv >= 220 ? 0.22 : 0.08), bx = G.across && !hvCable(P) ? Math.min(hx + reach * s45, inside) : hx + sg * reach * s45, slope = y => zs + 0.12 + (zr - zs - 0.12) * clamp((y - last - reach * s45) / Math.max(0.1, yo - last - reach * s45), 0, 1);
  heads.forEach(([x, y], i) => {
    flat(g.cyl(x, y, zc, 0.32 * q, 0.18, 'tank'));
    flat(g.cyl(x, y, zc + 0.18, 0.22 * q, 0.12, 'tank'));
    d.rev([x, y, zc], up, [[0, R + 0.03], [0.028, R + 0.03], [0.028, R], [0.052, R], [0.052, R * 0.88], [0.068, R * 0.88], [0.072, R * 0.84], [0.105, R * 0.74], [0.112, R * 0.66], [0.112, 0]], 'tank', 36);
    boltCircle(g, [x, y, zc + 0.052], R * 0.945, Math.round(24 * q), up, 0.011);
    boltCircle(g, [x, y, zc + 0.068], R * 0.86, Math.round(16 * q), up, 0.008);
    d.rev([x, y, zc + 0.112], up, [[0, 0.1], [0.018, 0.1], [0.018, 0.075], [0.085, 0.075], [0.098, 0.06], [0.098, 0]], 'cab', 24);
    d.cylAx([x, y, zs], [x + 0.12, y, zs], 0.045, 'cab');
    for (const a of [2.0, 4.6]) d.cylAx([x + R * 0.46 * Math.cos(a), y + R * 0.46 * Math.sin(a), zc + 0.112], [x + R * 0.46 * Math.cos(a), y + R * 0.46 * Math.sin(a), zc + 0.12], 0.05, 'glass');
    // Pipe bends: a flange at the end of each
    const bend = (a, len) => {
      const u = [Math.cos(a), Math.sin(a)], p = (t, z) => [x + u[0] * t, y + u[1] * t, z];
      d.tube(roundedRun([p(R * 0.62, zc + 0.09), p(R * 0.62, zs), p(len, zs)], 0.05), 0.024, 'tank');
      d.cylAx(p(len - 0.016, zs), p(len, zs), 0.05, 'steel');
      return u;
    };
    const u = bend(bend0, R + 0.05), p = t => [x + u[0] * t, y + u[1] * t, zs];
    // The protective relay on the first bend: its housing, terminal box and flanges
    g.box(...p(R + 0.16).slice(0, 2), zs - 0.085, 0.2, 0.15, 0.17, 'cab', bend0);
    d.box(...p(R + 0.16).slice(0, 2), zs + 0.085, 0.13, 0.11, 0.05, 'cab', bend0);
    d.cylAx(p(R + 0.05), p(R + 0.066), 0.05, 'steel');
    d.cylAx(p(R + 0.255), p(R + 0.27), 0.05, 'steel');
    const e = p(reach), y1 = e[1] + 0.12;
    if (i) g.tube([p(R + 0.26), e, [bx, y1, slope(y1)]], 0.024, 'tank');
    bend(-Math.PI * 0.55, R + 0.05);
    if (!i) {
      // The suction pipe beside the drive shaft, down the wall to its valve over the drive's cabinet
      bend(-0.36, R + 0.03);
      const ys = y + (R + 0.03) * Math.sin(-0.36), xs = W / 2 + 0.15, zv = Math.min(zk + 0.28, zc - 0.7);
      if (zv > zk + 0.1) {
        d.tube(roundedRun([[x + (R + 0.02) * Math.cos(-0.36), ys, zs], [xs, ys, zs], [xs, ys, zv]], 0.1), 0.02, 'tank');
        d.cyl(xs, ys, zv - 0.06, 0.045, 0.06, 'steel');
        d.cylAx([xs, ys, zv + 0.03], [xs + 0.08, ys, zv + 0.03], 0.01, 'steel');
        wheelX(d, [xs + 0.08, ys, zv + 0.03], 0.055);
      }
    }
  });
  // The pipe that gathers them, rising along the tank and up into the tap changer's compartment
  const low = heads.reduce((m, h) => h[1] < m[1] ? h : m, heads[0]), e0 = [low[0] + sg * reach * s45, low[1] + reach * s45, zs], f0 = [low[0] + sg * (R + 0.26) * s45, low[1] + (R + 0.26) * s45, zs];
  const into = G.across ? [[bx, L / 2 + 0.03, zr - 0.02], [G.cx + oc, L / 2 + 0.08, zr], [G.cx + oc, yo, zr + 0.02], [G.cx + oc, yo, G.cz - G.cr + 0.02]] : [[bx, yo, zr], [G.cx, yo, zr + 0.02], [G.cx, yo, G.cz - G.cr + 0.02]];
  g.tube([f0, ...roundedRun([e0, [bx, e0[1] + 0.12, zs + 0.12], ...into], 0.1)], 0.024, 'tank');
  // Shafts between the heads, and out over the cover to the bevel gear and down to the drive
  const ys = heads.map(h => h[1]).sort((a, b) => a - b);
  for (let i = 1; i < ys.length; i++) {
    g.cylAx([hx, ys[i - 1] + 0.12, zs], [hx, ys[i] - 0.12, zs], 0.0125, 'steel');
    for (const [y, a] of [[ys[i - 1] + 0.075, 1], [ys[i] - 0.075, -1]]) { d.cylAx([hx, y, zs], [hx, y + a * 0.05, zs], 0.04, 'cab'); coupling([hx, y + a * 0.05, zs], [0, a, 0]); }
  }
  g.cylAx([hx + 0.12, hy, zs], [W / 2 + 0.06, hy, zs], 0.0125, 'steel');
  coupling([hx + 0.12, hy, zs], X); coupling([W / 2 - 0.07, hy, zs], X);
  flat(g.box(xg, hy, zc, 0.16, 0.16, 0.2, 'tank'));
  // The bevel gear: its casing on a bracket off the cover, a boss for each shaft
  d.box(xg, hy, zs - 0.075, 0.15, 0.15, 0.15, 'cab');
  d.cylAx([xg - 0.11, hy, zs], [xg - 0.07, hy, zs], 0.05, 'cab');
  d.cyl(xg, hy, zs - 0.12, 0.05, 0.05, 'cab');
  bolts(g, [-1, 1].flatMap(a => [-1, 1].map(b => [xg + a * 0.055, hy + b * 0.055, zs + 0.075])), up, 0.009);
  d.box(W / 2 + 0.06, hy, zc, 0.12, 0.13, 0.012, 'steel');
  d.box(W / 2 + 0.03, hy + 0.068, zc, 0.1, 0.012, zs - zc - 0.02, 'steel');
  g.cylAx([xg, hy, zs - 0.12], [xg, hy, zk], 0.0125, 'steel');
  coupling([xg, hy, zs - 0.22], up); coupling([xg, hy, zk + 0.05], up);
  for (const z of [zc - 0.62, (zc + zk) / 2]) if (z > zk + 0.45 && z < zc - 0.3) {
    d.box(W / 2 + 0.075, hy, z, 0.15, 0.09, 0.012, 'steel');
    d.cyl(xg, hy, z + 0.012, 0.035, 0.04, 'cab');                                         // its bearing
  }
  /* The motor drive's cabinet, at a height to work the crank from the plinth: door, hood, the window over
     the tap position dial and the counter of operations, the socket of the hand crank, and its cables */
  g.box(xd, hy, zd, S.d, S.w, S.h, 'cab');
  hatch(g, [xf, hy, zd + 0.05], X, S.w - 0.06, S.h - 0.12);
  d.box(xd + 0.01, hy, zk, S.d + 0.08, S.w + 0.08, 0.03, 'cab');
  d.box(xd + 0.01, hy, zk + 0.03, S.d - 0.05, S.w - 0.1, 0.02, 'cab');
  for (const z of [zd + 0.14, zk - 0.2]) d.box(W / 2 + 0.04, hy, z, 0.08, S.w - 0.12, 0.06, 'steel');
  const F = face(g, [xf + 0.027, hy, zk - 0.59], X), e = Math.min(0.1, S.w * 0.14);
  F.panel(-0.04, 0, 0.3, 0.4, 0, 0.008, 'steelw');
  F.panel(-0.04, 0.01, 0.28, 0.38, 0.008, 0.002, 'glass');
  tapScale(g, [xf + 0.035, hy - 0.04, zk - 0.35], X, 0.13, T.n);
  F.panel(-0.04, 0.03, 0.13, 0.05, 0.01, 0.004, 'sign');                                 // operation counter
  d.cylAx([xd, hy + S.w / 2, zd + 0.6], [xd, hy + S.w / 2 + 0.025, zd + 0.6], 0.03, 'steelw');
  for (const v of [-1.8, -0.6, 0.6, 1.8]) gland(g, xd, hy + v * e, zd, 0.02);
  for (const v of [-0.6, 0.6]) d.tube(roundedRun([[xd, hy + v * e, zd], [xd, hy + v * e, ZP + 0.12], [xd + 0.12, hy + v * e, ZP]], 0.2), 0.018, 'cable');
}

/* The off-circuit changer's drive on the +x wall: a boss through the wall, the plate with a stop for
   each position, the hand wheel over it, and the bolt with its padlock that holds it on one */
function tapWheel(g, P, G, T) {
  const d = new Detail(g), y = -P.L * 0.05, z = Math.min(G.zb + 1.45, G.zt - 0.5), x = P.W / 2, r = 0.17, hole = [];
  flat(g.box(x + 0.1, y, z - 0.15, 0.2, 0.3, 0.3, 'cab'));
  d.rev([x, y, z], X, [[0, 0.12], [0.02, 0.12], [0.02, 0.07], [0.06, 0.07], [0.06, 0.12]], 'tank', 24);
  boltCircle(g, [x + 0.02, y, z], 0.098, 8, X, 0.01);
  for (let i = 0; i < T.n; i++) { const a = Math.PI * 1.35 - i * Math.PI * 1.7 / (T.n - 1); hole.push([r * 0.86 * Math.cos(a), r * 0.86 * Math.sin(a), Math.min(0.009, r * 0.36 / T.n * 1.6)]); }
  plate(d, [x + 0.06, y, z], X, circle(r, 28), 0.008, 'sign', { holes: hole });
  d.cylAx([x + 0.068, y, z], [x + 0.15, y, z], 0.02, 'steelw');
  wheelX(d, [x + 0.14, y, z], 0.15, 'rubber');
  const [hy, hz] = hole[(T.n - 1) >> 1];                       // locked on the principal tapping
  d.cylAx([x + 0.055, y + hy, z + hz], [x + 0.135, y + hy, z + hz], 0.007, 'steelw');
  d.box(x + 0.15, y + hy, z + hz - 0.05, 0.02, 0.045, 0.045, 'brass');
}

/* A neutral's bar down the tank to its earth: copper on porcelain post insulators, held by brackets
   off the wall at most 0.7 m apart (NamPower's spacing for neutral straps), a bar type current
   transformer round it for the restricted earth fault protection, and near the tank's bottom the
   bolted link from which two galvanised flats, 75 x 12 mm, go down to an earth pit each (OPTCL
   technical specification 2025). An LV neutral (s -1) may go to a resistor, so from its link it is two
   insulated cables. It takes the line the yard's own neutral lead takes. */
function neutralBar(g, G, W, s, n, xo, held) {
  const d = new Detail(g), x = s * xo, [x0, y, z0] = n, zl = 0.78, out = [s, 0, 0];
  d.tube(roundedRun([[x0, y, z0], [x, y, z0], [x, y, zl - 0.05]], 0.3), 0.02, 'cu');
  d.box(x, y, zl - 0.09, 0.014, 0.08, 0.16, 'cu');
  bolts(g, [[x + s * 0.007, y, zl - 0.05], [x + s * 0.007, y, zl + 0.02]], out, 0.012);
  for (const k of [-1, 1]) if (s > 0) d.box(x - 0.006, y + k * 0.052, -0.2, 0.012, 0.075, zl + 0.12, 'galv');
  else {
    d.box(x + 0.012, y + k * 0.024, zl - 0.14, 0.01, 0.04, 0.11, 'cu');                    // cable lugs
    d.tube(roundedRun([[x + 0.012, y + k * 0.024, zl - 0.12], [x + 0.012, y + k * 0.024, 0.45], [x + 0.012, y + k * 0.05, 0.3], [x + 0.012, y + k * 0.05, -0.2]], 0.08), 0.019, 'cable');
  }
  if (!held) return;
  // Bracket, post insulator and the clamp on the bar
  const at = [], top = G.zt - 0.72, bot = 1.15, k = Math.max(1, Math.ceil((top - bot) / 0.7));
  if (top > bot) for (let i = 0; i <= k; i++) at.push(top - (top - bot) * i / k); else at.push((G.zt + G.zb) / 2);
  const xi = xo - 0.2;
  for (const z of at) {
    d.box(s * (W / 2 + (xi - W / 2) / 2), y, z - 0.04, xi - W / 2, 0.06, 0.08, 'steel');
    d.cylAx([s * xi, y, z], [s * (xo - 0.04), y, z], 0.045, 'porc');
    d.cylAx([s * (xi + 0.05), y, z], [s * (xi + 0.09), y, z], 0.062, 'porc');
    d.box(s * (xo - 0.012), y, z - 0.025, 0.075, 0.07, 0.05, 'galv');
  }
  const zq = at.length > 2 ? (at[1] + at[2]) / 2 : null;
  if (zq != null) {
    d.rev([x, y, zq - 0.07], up, [[0, 0.045], [0, 0.12], [0.02, 0.135], [0.12, 0.135], [0.14, 0.12], [0.14, 0.045], [0, 0.045]], 'steelw', 28);
    d.box(s * (W / 2 + (xo - 0.13 - W / 2) / 2), y, zq - 0.03, xo - 0.13 - W / 2, 0.08, 0.06, 'steel');
    d.box(x, y + 0.16, zq - 0.045, 0.09, 0.06, 0.09, 'cab');                                // its terminal box
  }
}

/* ---- The fittings of a power transformer (IEC 60076-22-7, makers' outline drawings) ---------
   What every maker's unit carries besides its tank, cooling and bushings, placed so that it
   clears what stands on the cover and walls at any rating and voltage:
     base        a skid base: two skid beams over the rails with end cross members, haulage eyes
                 at their ends and a rail clamp at each (the unit is skidded on its rails and
                 clamped there), under the tank's bottom plate
     cover       the Buchholz relay in its pipe with a shut-off valve each side and its gas
                 sampling pipe down to a sampling box at hand height; pressure relief devices, each a
                 spring disc under a hood 290 mm across whose 90 mm outlet is piped down the wall into
                 the bund (Messko MPreC, LMPRD), one for every 40 000 L (IEEMA) and two at opposite
                 corners from 100 MVA or 220 kV (NamPower); the thermometer pockets, whose capillaries
                 run to the temperature indicators; two manholes, a valve of 150 mm to pull a vacuum
                 (NamPower), the links that earth the core and its clamps, brought out in a box so that
                 they can be opened for a test, four lugs to lift the cover, and from 220 kV a sudden
                 pressure relay (OPTCL)
     walls       the drain valve with a sampling valve beside it and the bottom filter valve at
                 the +y end of the -x wall, an online gas in oil (DGA) monitor on its own valve
                 from 40 MVA, the top filter valve diagonally opposite, a fixed ladder to the
                 cover behind a lockable guard, the rating plate, covered cable trays under the rim
                 from the bushing current transformers to the marshalling cabinet, whose door has a
                 window over the oil and winding temperature indicators, and the neutral's copper bar
   A shunt reactor carries the same ones (shunt-reactor.js), and says besides: o.plain (no taps at all),
   o.headY (where along the tank the tap changer's head goes), o.busy (more
   circles on the cover, [x, y, r], to keep clear of), o.wall (more places on the +x wall, [y, half width]), o.noBar (its neutral does not come down
   the tank) and o.walls (its own stiffeners: { p, m } for the +x and -x wall, each { ribs, bays } as
   wallBays gives them, hw half a stiffener's width and off how far one stands off the wall: its plates go
   on one, wide enough for them, not between two).
   A three-winding unit (three-winding-transformer.js) has two windings on the -x side, neither of them in
   its middle: o.rows (the open bushings there, { y, S, kv }), o.lns (their neutrals, { term, y, open: on
   the cover, else out of an air box's front }), and o.spans (what stands on that wall, [from, to]). */
/* What a transformer with one winding on the -x side gives for those three */
function oneSide(P, o) {
  const span = o.lvBox ? (o.lvBox.air ? Math.max(o.lvBox.box, P.lvS + 0.8) : o.lvBox.box) + 0.25 : 0;
  return { rows: o.cable ? [] : [{ y: 0, S: P.lvS, kv: P.lv }], spans: [[-span, span]],
    lns: o.ln ? [{ ...o.ln, term: o.term.ln, open: true }] : o.term.ln ? [{ term: o.term.ln, air: o.lvBox.air }] : [] };
}
/* The fittings themselves. o: { hvBox, hvc, hn, tr, T, term, M } from the build, and the above.
   Gives { spot (finds and takes a free place on the cover), heads, topValve }. */
export function fittings(g, P, D, G, o) {
  const d = new Detail(g), { W, L, H } = P, { zb, zt, zc } = G, T = o.T;
  const trR = kv => 0.2 + kv / 1500;          // a bushing turret's radius (bushing())
  const { rows, lns, spans } = o.rows ? o : oneSide(P, o);
  // What stands on the cover, as circles in plan, for placing what still has to go there
  const obst = [[0, -L * 0.29, 0.3]];                                              // manhole
  if (!o.hvc) for (const i of [-1, 0, 1]) obst.push([W / 2 - 0.5, i * P.hvS, trR(P.hv) + 0.12]);
  if (o.hn) obst.push([o.hn.x, o.hn.y, trR(o.hn.kv) + 0.12]);
  for (const R of rows) for (const i of [-1, 0, 1]) obst.push([-W / 2 + 0.45, R.y + i * R.S, trR(R.kv) + 0.12]);
  for (const n of lns) if (n.open) obst.push([n.x, n.y, trR(n.kv) + 0.1]);
  if (o.tr) for (const x of o.tr.xs) obst.push([x, o.tr.y, trR(Math.max(12, P.tv * 1.5)) + 0.1]);
  if (o.busy) obst.push(...o.busy);
  const over = G.across || Math.abs(G.cx) + G.cr * 0.3 <= W / 2;
  if (over && !G.across) for (const s of [-1, 1]) for (const sx of [-1, 1]) obst.push([G.cx + sx * G.cr * 0.55, G.cy + s * G.clen * 0.32, 0.12]);
  const bp = buchholzPipe(D, G);
  obst.push([bp.xp, bp.yp, 0.12]);
  const free = (x, y, r) => Math.abs(x) <= W / 2 - r - 0.05 && Math.abs(y) <= L / 2 - r - 0.05 && !obst.some(([ox, oy, or]) => Math.hypot(x - ox, y - oy) < or + r);
  /* The tap changer's heads: the first beside an HV cable box on the +x wall rather than behind it,
     else between two phases; the others along the tank where the cover has room */
  const heads = [];
  if (T) {
    const hx = Math.max(W / 2 - 1.5, Math.min(0, -W / 2 + T.R + 0.1)), hy = o.headY != null ? o.headY : o.hvBox && o.hvBox.air ? -Math.min(L / 2 - 0.45, o.hvBox.box + 0.5) : P.hvS / 2;
    const take = y => { heads.push([hx, y]); obst.push([hx, y, T.R + 0.08], [hx + (G.across ? 1 : -1) * (T.R + 0.16) * Math.SQRT1_2, y + (T.R + 0.16) * Math.SQRT1_2, 0.14]); };
    take(hy);
    obst.push([hx + 0.6, hy, 0.12]);
    const apart = 2 * T.R + 0.45;
    for (let i = 1; i < T.heads; i++) {
      const want = hy - i * Math.max(apart, P.hvS * 0.7);
      let best = null;
      for (let y = -L / 2 + T.R + 0.12; y <= L / 2 - T.R - 0.12; y += 0.05) if (free(hx, y, T.R + 0.06) && heads.every(h => Math.abs(h[1] - y) >= apart) && (best == null || Math.abs(y - want) < Math.abs(best - want))) best = y;
      if (best != null) take(best);
    }
    tapChanger(g, P, G, T, heads);
  } else if (!o.plain) tapWheel(g, P, G, tapPlan(P));
  // The free spot on the cover nearest a wanted one (r its radius), kept inside the cover's edge
  const spot = (x0, y0, r) => {
    let best = null;
    for (let dy = 0; dy <= L && !(best && dy >= best.e); dy += 0.05) for (const sy of dy ? [-1, 1] : [1]) for (let dx = 0; dx <= W; dx += 0.05) for (const sx of dx ? [-1, 1] : [1]) {
      const x = x0 + sx * dx, y = y0 + sy * dy, e = Math.hypot(dx, dy);
      if (best && e >= best.e || !free(x, y, r)) continue;
      best = { x, y, e };
    }
    if (best) obst.push([best.x, best.y, r]);
    return best;
  };

  // Skid base: bottom plate, skid beams over the rails, end cross members
  const ry = railY(L), zs = ZP + 0.12, hs = zb - 0.04 - zs;
  g.box(0, 0, zb - 0.04, W + 0.1, L + 0.1, 0.04, 'tank');
  for (const s of [-1, 1]) {
    g.box(0, s * ry, zs, W + 0.1, 0.3, hs, 'tank');
    g.box(s * (W / 2 - 0.05), 0, zs, 0.2, L + 0.1, hs, 'tank');
    for (const sx of [-1, 1]) {
      // Haulage eye at each end of the beam, a drilled plate, and a rail clamp bolted down beside it
      const S = lug(0.07, hs - 0.02, 0.028);
      d.ext([sx * (W / 2 + 0.05), s * ry + sx * 0.02, zs + hs / 2], [0, -sx, 0], 0.04, S.pg, 'steel', { u: [sx, 0, 0], holes: S.holes });
      const xc = sx * (W / 2 - 0.45);
      g.box(xc, s * (ry + 0.2), ZP, 0.3, 0.1, 0.14, 'steel');
      d.box(xc, s * (ry + 0.12), ZP + 0.14, 0.3, 0.08, 0.02, 'steel');
      bolts(g, [-0.1, 0.1].map(u => [xc + u, s * (ry + 0.22), ZP + 0.14]), undefined, 0.012);
    }
  }

  const { bays, ribs } = o.walls ? o.walls.p : wallBays(L), lvBays = o.walls ? o.walls.m.bays : bays, ribW = o.walls ? o.walls.hw + 0.09 : 0.15, off = o.walls ? o.walls.off : 0;
  const barH = o.hn && !o.hvc ? o.hn.y : null, near = y => {
    const all = o.walls && ribs.length ? ribs : bays, pick = l => l.reduce((a, b) => Math.abs(b - y) < Math.abs(a - y) ? b : a), v = pick(all);
    // (the next one along where the neutral's bar would run down over the plates)
    const past = barH != null && Math.abs(v - barH) < 0.4 ? all.filter(b => Math.abs(b - barH) >= 0.4 && heads.every(h => Math.abs(b - h[1]) >= 0.75) && (o.wall || []).every(([u, w]) => Math.abs(b - u) >= w + 0.32)) : [];
    return past.length ? pick(past) : v;
  };
  // Rating plate on the +x wall, in the bay nearest where a reactor's stands: blue enamel, its
  // rows of figures and the connection diagram
  const rp = [W / 2 + 0.012, near(-L * 0.2), zb + 1.3];
  const zp = Math.min(zt - 0.4, zb + 1.55);
  ratingPlate(g, [W / 2 + 0.004 + off, rp[1], zp], [1, 0, 0], 0.4, 0.54);
  // Over it, the transformer's name and tag, to be read from the road
  if (zt - zp >= 0.75) placard(g, [W / 2 + 0.002 + off, rp[1], zp + 0.42], [1, 0, 0], off ? 0.42 : 0.6, 0.2, 'label');
  // and where the wall is high enough, its number alone in characters to be read across the yard
  const numbered = zt - zp >= 1.05;
  if (numbered) placard(g, [W / 2 + 0.006 + off, rp[1], zp + 0.72], [1, 0, 0], off ? 0.42 : 0.6, 0.3, 'unit', { back: 'alu' });

  // The neutral's bar, on the line the yard's lead takes: held off the wall where it runs beside it
  if (o.hn && !o.noBar) neutralBar(g, G, W, 1, o.term.n, W / 2 + (o.hvc ? 1.2 : 0.45), !o.hvc);
  for (const n of lns) if (n.open) neutralBar(g, G, W, -1, n.term, W / 2 + 0.45, true);
  else {
    // Out of the LV cable box through a bushing in its front, then down clear of the cables
    const [x, y, z] = n.term, xb = -W / 2 - 0.85 - (n.air ? 0 : 0.05);
    if (n.air) d.rev([xb - 0.02, y, z], [-1, 0, 0], [[0, 0.09], [0.015, 0.09], [0.015, 0.06], [0.11, 0.05], [0.13, 0.035], [0.13, 0]], 'poly', 20);
    neutralBar(g, G, W, -1, [x, y, z], W / 2 + 1.2, false);
  }

  // Buchholz relay in its pipe, as low as keeps it under the conservator: the cast housing with
  // a sight window each side and the terminal box on top, a shut-off valve on the riser from the
  // cover and one towards the conservator where the pipe has room, and the gas sampling pipe
  // down to a box at hand height beside the marshalling cabinet
  // Low on the -x wall: clear of conservator legs on the ground and of an LV cable connection
  // (its box, supports and arresters' earth lead, or its enclosures and their brackets)
  const legY = over ? [] : [-1, 1].map(s => G.cy + s * G.clen * 0.32);
  // The relay's middle, and where its gas pipe and conduit cross the cover to the -x edge
  let relay = null, yq = 0;
  const clearOfLegs = y => legY.every(v => Math.abs(y - v) > 0.35) && spans.every(([a, b]) => y < a || y > b) && !lns.some(n => n.open && Math.abs(y - n.y) < 0.3);
  {
    const { pB, pC, xp, yp } = bp, ax = pC.map((v, i) => v - pB[i]), len = Math.hypot(...ax), u = ax.map(v => v / len);
    const at = t => pB.map((v, i) => v + u[i] * t);
    const zTop = G.cz - G.cr - 0.2, tMax = u[2] > 1e-6 ? (zTop - pB[2]) / u[2] : len;
    const t = Math.max(0.16, Math.min(len * 0.45, tMax, len - 0.3)), m = at(t), yaw = Math.atan2(u[1], u[0]);
    relay = m;
    yq = m[1];
    if (m[0] > -W / 2 + 0.45) for (const R of rows) for (const i of [1, 0, -1]) {          // clear of the LV turrets
      const e = trR(R.kv) + 0.13, yr = R.y + i * R.S;
      if (Math.abs(yq + 0.03 - yr) < e) yq = yr - e - 0.03;
    }
    g.box(m[0], m[1], m[2] - 0.1, 0.26, 0.17, 0.2, 'cab', yaw);
    d.cylAx(at(t - 0.15), at(t - 0.13), 0.1, 'steel');
    d.cylAx(at(t + 0.13), at(t + 0.15), 0.1, 'steel');
    d.box(m[0], m[1], m[2] + 0.1, 0.28, 0.19, 0.02, 'cab', yaw);                          // its cover, bolted on
    g.box(m[0], m[1], m[2] + 0.12, 0.16, 0.13, 0.06, 'cab', yaw);                         // terminal box
    const nx = [-u[1], u[0]], nl = Math.hypot(...nx) || 1;
    for (const s of [-1, 1]) d.cylAx([m[0] + s * nx[0] / nl * 0.085, m[1] + s * nx[1] / nl * 0.085, m[2]], [m[0] + s * nx[0] / nl * 0.1, m[1] + s * nx[1] / nl * 0.1, m[2]], 0.045, 'glass');
    d.cyl(m[0], m[1], m[2] + 0.18, 0.012, 0.04, 'brass');                                  // gas release valve
    // Shut-off valves: a gate valve on the riser, a butterfly valve towards the conservator
    g.cyl(xp, yp, zc + 0.06, 0.07, 0.08, 'steel');
    d.cylAx([xp, yp, zc + 0.1], [xp + 0.12, yp, zc + 0.1], 0.01, 'steel');
    wheelX(d, [xp + 0.12, yp, zc + 0.1], 0.07);
    const tv = t + 0.3, v = at(tv);
    if (tv < len - 0.12 && v[2] + 0.14 < G.cz - G.cr) {
      g.cylAx(at(tv - 0.03), at(tv + 0.03), 0.075, 'steel');
      d.cylAx([v[0], v[1], v[2] + 0.07], [v[0], v[1], v[2] + 0.12], 0.01, 'steel');
      d.box(v[0], v[1], v[2] + 0.12, 0.03, 0.16, 0.02, 'valve', yaw);
    }
    // Gas sampling pipe: along the cover to its -x edge, down the wall beside the cabinet. Where a
    // small unit's wall has no room for it, the gas is taken at the relay's own cock.
    let yg = o.M.y + o.M.w / 2 + 0.15;
    while (!clearOfLegs(yg) && yg < L / 2 - 0.7) yg += 0.1;
    if (clearOfLegs(yg)) {
      const xw = -W / 2 - 0.16, xs = Math.max(-W / 2 + 0.07, m[0] - 0.2);
      d.tube(roundedRun([[m[0], m[1], m[2] + 0.2], [xs, m[1], m[2] + 0.2], [xs, m[1], zc + 0.04], [xs, yq, zc + 0.04], [-W / 2 + 0.07, yq, zc + 0.04], [-W / 2 + 0.07, yg, zc + 0.04], [xw, yg, zc + 0.04], [xw, yg, 1.55]], 0.06), 0.008, 'cu');
      g.box(xw - 0.03, yg, 1.2, 0.12, 0.2, 0.3, 'cab');
      d.cyl(xw - 0.03, yg, 1.15, 0.012, 0.05, 'brass');
      d.box(xw + 0.06, yg, 1.3, 0.2, 0.06, 0.05, 'steel');                                   // its bracket
      d.box(xw + 0.08, yg, zt - 0.5, 0.16, 0.04, 0.03, 'steel');
    }
  }

  // Four lugs that lift the cover, at its ends
  for (const s of [-1, 1]) for (const sx of [-1, 1]) {
    const S = lug(0.075, 0.09, 0.022), x = sx * W * 0.26, y = s * (L / 2 - 0.02);
    d.ext([x, y + 0.01, zc], [0, -1, 0], 0.02, S.pg.map(([a, b]) => [-b, a]), 'tank', { u: X, holes: S.holes.map(h => h.map(([a, b]) => [-b, a])) });
    obst.push([x, y, 0.07]);
  }

  // Pressure relief devices, the first at the +x, +y corner
  const nP = Math.min(3, Math.max(P.mva >= 100 || P.hv >= 220 ? 2 : 1, Math.ceil((P.oil || 0) / 40000)));
  [[1, 1], [-1, -1], [1, -1]].slice(0, nP).forEach(([qx, qy], i) => {
    const big = (P.oil || 0) > 40000, rr = big ? 0.15 : 0.11, r = 0.145;
    const pr = i ? spot(qx * (W / 2 - 0.25), qy * (L / 2 - 0.3), r + 0.09) : spot(W / 2 - 0.2, L / 2 - 0.25, rr + 0.12) || spot(0, L / 2 - 0.4, rr + 0.12);
    if (!pr) return;
    const { x, y } = pr, zo = zc + 0.17, xo = qx * (W / 2 + 0.2), yo = qy * (L / 2 - (qx < 0 ? 0.04 : 0.08));
    flat(g.cyl(x, y, zc, rr + 0.09, 0.36, 'tank'));
    // Out of the hood towards the tank's end, or across to its long side, whichever passes clear
    const segClear = (a, b) => obst.every(([ox, oy, or]) => {
      if (Math.hypot(ox - x, oy - y) < 1e-6) return true;
      const vx = b[0] - a[0], vy = b[1] - a[1], l2 = vx * vx + vy * vy || 1, t = clamp(((ox - a[0]) * vx + (oy - a[1]) * vy) / l2, 0, 1);
      return Math.hypot(a[0] + t * vx - ox, a[1] + t * vy - oy) > or - 0.05;
    });
    const alongY = segClear([x, y], [x, yo]) && segClear([x, yo], [xo, yo]) && qy * (yo - y) > r + 0.1, dir = alongY ? [0, qy, 0] : [qx, 0, 0];
    const tip = k => [x + dir[0] * k, y + dir[1] * k, zo];
    // Its flange on the cover, the hood over the spring disc, the outlet, and on top the pin that
    // stands up once it has worked; its alarm switch on the side away from the outlet
    d.rev([x, y, zc], up, [[0, r - 0.005], [0.04, r - 0.005], [0.04, 0.125], [0.07, 0.125], [0.07, r], [0.2, r], [0.226, r - 0.02], [0.236, 0.05], [0.246, 0.05], [0.246, 0]], 'paintd', 32);
    boltCircle(g, [x, y, zc + 0.04], 0.1325, 6, up, 0.011);
    d.cyl(x, y, zc + 0.246, 0.012, 0.05, 'warn');
    d.box(x - dir[0] * (r + 0.03), y - dir[1] * (r + 0.03), zc + 0.09, 0.1, 0.09, 0.07, 'cab');
    d.cylAx(tip(r * 0.8), tip(r + 0.03), 0.055, 'paintd');
    d.cylAx(tip(r + 0.03), tip(r + 0.055), 0.075, 'steel');
    const run = alongY ? [tip(r + 0.055), [x, yo, zo], [xo, yo, zo]] : [tip(r + 0.055), [xo, y, zo], [xo, yo, zo]];
    g.tube(roundedRun(run.concat([[xo, yo, zc + 0.02], [xo, yo, zb + 0.35], [xo + qx * 0.2, yo, zb + 0.2]]), 0.15), 0.045, 'tank');
    d.cylAx([xo + qx * 0.2, yo, zb + 0.2], [xo + qx * 0.25, yo, zb + 0.17], 0.055, 'galv');      // bird screen at its outlet
    for (const z of [zt - 0.6, (zb + zt) / 2, zb + 0.6]) d.box(qx * (W / 2 + 0.1), yo, z, 0.2, 0.04, 0.04, 'steel');
  });

  // Thermometer pockets for the oil and winding temperature indicators, their capillaries and the
  // conduit from the relay to the marshalling cabinet (at the -y end of the -x wall)
  const { M } = o, ycab = M.y, xc = -W / 2 - 0.3, zcab = M.z, ztop = zcab + M.h + 0.03, yd = ycab + M.w * 0.355, xt = -W / 2 - 0.16;
  {
    const pk = [spot(-W / 2 + 0.35, -L / 2 + 0.6, 0.08), spot(-W / 2 + 0.35, -L / 2 + 0.95, 0.08)].filter(Boolean);
    const xr = -W / 2 + 0.04, zr = zc + 0.03;
    pk.forEach((q, i) => {
      g.cyl(q.x, q.y, zc, 0.05, 0.1, 'steel');
      d.cyl(q.x, q.y, zc + 0.1, 0.035, 0.05, 'brass').hex = true;
      const ye = yd + 0.06 + i * 0.02;
      d.tube(roundedRun([[q.x, q.y, zc + 0.15], [q.x, q.y, zr + 0.06], [xr + 0.03, q.y, zr + 0.06], [xr + 0.03, ye, zr + 0.06], [xt, ye, zr + 0.06], [xt, ye, zt - 0.1]], 0.05), 0.005, 'cu');
    });
    // The run along the -x edge of the cover from the relay and the LV turrets, over the edge
    const yb = relay[1] + 0.06, ye = yq + 0.06, y1 = Math.max(yd + 0.2, ye, ...rows.map(R => (R.kv >= 66 ? R.y + R.S : -9)));
    d.tube(roundedRun([[xr, y1, zr], [xr, yd, zr], [xt, yd, zr], [xt, yd, zt - 0.1]], 0.1), 0.02, 'galv');
    // ... and out of the relay's terminal box down to it
    const sg = relay[0] > xr ? -1 : 1, zq = relay[2] + 0.15, xk = Math.abs(relay[0] - xr) > 0.3 ? relay[0] + sg * 0.16 : xr;
    d.tube(roundedRun([[relay[0] + sg * 0.07, yb, zq], [xk, yb, zq], [xk, yb, zr], [xk, ye, zr], [xr, ye, zr]], 0.05), 0.012, 'galv');
    // The cabinet's window over the temperature indicators
    const xf = xc - 0.254;
    const ww = Math.min(0.5, M.w - 0.12), zw = zcab + M.h - 0.52;
    d.box(xf - 0.004, ycab, zw - ww * 0.3, 0.008, ww, ww * 0.6, 'steelw');
    d.box(xf - 0.009, ycab, zw - ww * 0.26, 0.004, ww * 0.92, ww * 0.52, 'glass');
    for (const s of [-1, 1]) dial(g, [xf - 0.011, ycab + s * ww * 0.22, zw], [-1, 0, 0], ww * 0.16);
  }
  /* Covered cable trays, folded from galvanised sheet: under the rim along the +x wall and round the
     -y end, where each HV turret's current transformers drop a conduit into it, and down to the
     cabinet's top */
  {
    const S = [[-0.036, -0.03], [0.036, -0.03], [0.036, 0.022], [0.041, 0.022], [0.041, 0.03], [-0.041, 0.03], [-0.041, 0.022], [-0.036, 0.022]], z = zt - 0.09, xh = W / 2 + 0.041, ye = -L / 2 - 0.041;
    const tray = (a, b, u) => steel(d, a, b, S, u);
    if (!o.hvc) {
      if (P.hv >= 66) {
        tray([xh, ye - 0.041, z], [xh, o.walls && o.hn ? Math.max(P.hvS + 0.2, o.hn.y) : P.hvS + 0.2, z]);
        const xb = Math.min(W / 2 + 0.05, W / 2 - 0.5 + trR(P.hv) + 0.06), xe = W / 2 + 0.105;
        for (const i of [-1, 0, 1]) d.tube(roundedRun([[xb, i * P.hvS, zc + 0.03], [xe, i * P.hvS, zc + 0.03], [xe, i * P.hvS, z], [xh + 0.03, i * P.hvS, z]], 0.04), 0.014, 'galv');
        if (o.hn && o.hn.kv >= 66) { const y = o.hn.y - trR(o.hn.kv) - 0.06; d.tube(roundedRun([[o.hn.x, y, zc + 0.03], [xe, y, zc + 0.03], [xe, y, z], [xh + 0.03, y, z]], 0.04), 0.014, 'galv'); }
        tray([-W / 2 - 0.082, ye, z], [W / 2 + 0.082, ye, z]);
      }
      tray([-xh, ye - 0.041, z], [-xh, yd + 0.041, z]);
    }
    d.box(-W / 2 - 0.1, yd + 0.02, z - 0.03, 0.2, 0.16, 0.06, 'galv');
    tray([xt, yd + 0.02, z - 0.03], [xt, yd + 0.02, ztop], X);
    for (const v of [zt - 0.55, ztop + 0.22]) if (v > ztop + 0.07 && v < zt - 0.35) d.box(-W / 2 - 0.065, yd + 0.02, v, 0.13, 0.05, 0.04, 'steel');
  }

  // The other manhole at the far end of the cover, a bolted plate with two handles as the first
  // (at least 400 mm clear and never one alone: NamPower)
  const hole = (x, y, r) => {
    d.rev([x, y, zc], up, [[0, r], [0.022, r], [0.022, r - 0.004], [0.028, r - 0.004], [0.028, r], [0.044, r], [0.044, 0]], 'tank', 32);
    boltCircle(g, [x, y, zc + 0.044], r - 0.035, Math.round(r * 55), up, 0.013);
    for (const s of [-1, 1]) d.tube([[x + s * r * 0.5, y - 0.055, zc + 0.044], [x + s * r * 0.5, y - 0.055, zc + 0.1], [x + s * r * 0.5, y + 0.055, zc + 0.1], [x + s * r * 0.5, y + 0.055, zc + 0.044]], 0.009, 'galv');
  };
  flat(g.cyl(0, -L * 0.29, zc, 0.29, 0.05, 'tank'));
  hole(0, -L * 0.29, 0.29);
  const m2 = spot(0, L * 0.29, 0.29) || spot(0, L * 0.29, 0.24);
  if (m2) hole(m2.x, m2.y, 0.27);
  /* The links that earth the core and its clamping frame, each brought through the cover on a small
     bushing to a box where it can be opened, the box on the cover beside the earth stud */
  const cb = spot(W * 0.1, -L / 2 + 0.35, 0.17);
  if (cb) {
    const { x, y } = cb;
    d.box(x, y, zc, 0.24, 0.16, 0.02, 'steel');
    d.box(x, y, zc + 0.02, 0.22, 0.14, 0.13, 'cab');
    d.box(x, y, zc + 0.15, 0.25, 0.17, 0.012, 'paint');
    bolts(g, [-0.1, 0.1].flatMap(a => [-0.065, 0.065].map(b => [x + a, y + b, zc + 0.162])), up, 0.008);
    d.box(x, y - 0.0712, zc + 0.06, 0.13, 0.002, 0.05, 'sign');
    d.tube(roundedRun([[x + 0.08, y, zc + 0.06], [x + 0.15, y, zc + 0.06], [x + 0.15, y, zc + 0.012]], 0.03), 0.007, 'cu');
    d.cyl(x + 0.15, y, zc, 0.02, 0.018, 'brass').hex = true;
  }
  // The buried tertiary's corner: two bushings, joined by a bar and earthed to the cover (IEEMA), clear
  // of the conservator over them; on a cover with no room for two, one
  if (hasTert(P.vector) && !(P.tv > 0)) {
    const shade = G.across ? [] : Array.from({ length: Math.ceil(G.clen / 0.4) + 1 }, (_, i) => [G.cx, G.cy - G.clen / 2 + Math.min(G.clen, i * 0.4), G.cr]);
    obst.push(...shade);
    let two = true, q = spot(-W / 2 + 0.6, -L / 2 + 0.6, 0.53);
    if (!q) { two = false; q = spot(-W / 2 + 0.6, -L / 2 + 0.4, 0.27); }
    for (const o of shade) obst.splice(obst.indexOf(o), 1);
    if (q) {
      const at = (two ? [-0.27, 0.27] : [0]).map(v => bushing(g, q.x + v, q.y, zc, 15, { mul: 0.8, horns: false, turret: 0.06 }));
      const z = at[0][2] - 0.06, v = two ? 0 : free(q.x + 0.32, q.y + 0.1, 0.05) ? 0.31 : -0.31;
      if (two) d.box(q.x, q.y + 0.014, z, 0.62, 0.01, 0.05, 'cu'); else d.box(q.x + v / 2, q.y + 0.014, z, 0.37, 0.01, 0.05, 'cu');
      d.tube(roundedRun([[q.x + v, q.y + 0.02, z + 0.02], [q.x + v, q.y + 0.1, z + 0.02], [q.x + v, q.y + 0.1, zc + 0.01]], 0.05), 0.01, 'cu');
      d.cyl(q.x + v, q.y + 0.1, zc, 0.024, 0.02, 'brass').hex = true;
    }
  }
  // The valve a vacuum is drawn through before filling, blanked off, on the cover
  const vv = spot(W * 0.12, L / 2 - 0.4, 0.17);
  if (vv) {
    const { x, y } = vv;
    d.rev([x, y, zc], up, [[0, 0.142], [0.022, 0.142], [0.022, 0.085], [0.06, 0.085], [0.06, 0.142], [0.082, 0.142], [0.082, 0.086], [0.16, 0.086], [0.16, 0.142], [0.182, 0.142], [0.186, 0.138], [0.204, 0.138], [0.204, 0]], 'steel', 28);
    boltCircle(g, [x, y, zc + 0.204], 0.12, 8, up, 0.012);
    d.cylAx([x, y - 0.08, zc + 0.12], [x, y - 0.2, zc + 0.12], 0.012, 'steelw');
    d.box(x, y - 0.2, zc + 0.05, 0.03, 0.012, 0.16, 'valve');
  }
  // From 220 kV a sudden pressure relay on its valve
  if (P.hv >= 220) {
    const q = spot(-W * 0.12, L * 0.36, 0.15);
    if (q) {
      d.rev([q.x, q.y, zc], up, [[0, 0.09], [0.018, 0.09], [0.018, 0.045], [0.08, 0.045], [0.08, 0.09], [0.098, 0.09], [0.098, 0.1], [0.19, 0.1], [0.205, 0.085], [0.205, 0]], 'cab', 24);
      boltCircle(g, [q.x, q.y, zc + 0.205], 0.07, 6, up, 0.007);
      d.box(q.x + 0.12, q.y, zc + 0.11, 0.07, 0.08, 0.07, 'cab');
      d.box(q.x, q.y - 0.07, zc + 0.045, 0.02, 0.1, 0.012, 'valve');
    }
  }

  let topValve = null, ladder = null;
  // Valves at the +y end of the -x wall: drain, sampling, bottom filter; a DGA monitor from 40 MVA
  {
    // In the wall's bays, clear of conservator legs on the ground
    const bay = (y, not = []) => lvBays.filter(b => clearOfLegs(b) && not.every(n => Math.abs(b - n) > 0.3)).sort((a, b) => Math.abs(a - y) - Math.abs(b - y))[0];
    // (two cable boxes leave little of the wall: then beside a stiffener, wherever there is a gap)
    const gap = () => { for (let y = L / 2 - 0.2; o.rows && y > 0; y -= 0.05) if (clearOfLegs(y) && [...ribs.map(b => [b, 0.15]), [L / 2 - 0.35, 0.22]].every(([b, w]) => Math.abs(b - y) > w)) return y; };
    const yv = bay(L / 2 - 0.75) ?? gap(), x0 = -W / 2, zv = zb + 0.22;
    const valve = (y, z, r, len) => {
      g.cylAx([x0, y, z], [x0 - len, y, z], r, 'steel');
      d.cylAx([x0 - 0.03, y, z], [x0 - 0.05, y, z], r + 0.035, 'steel');
      boltCircle(g, [x0 - 0.05, y, z], r + 0.015, 4, [-1, 0, 0], 0.01);
      d.cylAx([x0 - len, y, z], [x0 - len - 0.03, y, z], r + 0.03, 'steelw');            // blanking plug
      d.cylAx([x0 - len * 0.55, y, z + r], [x0 - len * 0.55, y, z + r + 0.08], 0.01, 'steel');
      handWheel(d, [x0 - len * 0.55, y, z + r + 0.085], 0.075);
    };
    if (yv != null) {
      valve(yv, zv, 0.045, 0.24);
      d.cylAx([x0, yv - 0.16, zv - 0.06], [x0 - 0.12, yv - 0.16, zv - 0.06], 0.012, 'brass');   // sampling valve
      d.cylAx([x0 - 0.12, yv - 0.16, zv - 0.06], [x0 - 0.14, yv - 0.16, zv - 0.06], 0.02, 'steelw');
    }
    const yg = P.mva >= 40 && yv != null ? bay(yv - 0.6, [yv, o.M.y, o.M.y + o.M.w / 2 + 0.15]) : null;
    if (yg != null) {
      valve(yg, zb + 0.4, 0.03, 0.12);
      g.box(x0 - 0.26, yg, zb + 0.28, 0.24, 0.26, 0.36, 'paint');
      d.box(x0 - 0.38, yg, zb + 0.48, 0.005, 0.12, 0.08, 'glass');                       // display
      d.tube(roundedRun([[x0 - 0.26, yg, zb + 0.64], [x0 - 0.26, yg, zb + 0.75], [x0 - 0.04, yg, zb + 0.75], [x0 - 0.04, yg, zt - 0.45]], 0.06), 0.01, 'galv');
    }
    // Top filter valve diagonally opposite, on the +x wall at the -y end: between two stiffeners,
    // clear of the lifting lug, the rating plate, the neutral's bar and the tap changer's drive
    const zf = zt - 0.48, inWay = [...ribs.map(y => [y, ribW]), [-(L / 2 - 0.35), 0.24], [rp[1], 0.42]];
    if (barH != null) inWay.push([barH, 0.28]);
    if (o.wall) for (const [y, w] of o.wall) inWay.push([y, w + 0.1]);
    if (heads.length) inWay.push([heads[0][1], 0.45]); else if (!o.plain) inWay.push([-L * 0.05, 0.3]);
    if (o.hvBox) inWay.push([0, o.hvBox.box + 0.25]);
    for (let y = -L / 2 + 0.2; y <= 0 && topValve == null; y += 0.025) if (inWay.every(([b, w]) => Math.abs(y - b) >= w)) topValve = y;
    if (topValve != null) {
      const yt = topValve;
      g.cylAx([W / 2, yt, zf], [W / 2 + 0.2, yt, zf], 0.04, 'steel');
      d.cylAx([W / 2 + 0.2, yt, zf], [W / 2 + 0.23, yt, zf], 0.07, 'galv');
      d.cylAx([W / 2 + 0.11, yt, zf + 0.04], [W / 2 + 0.11, yt, zf + 0.1], 0.01, 'steel');
      handWheel(d, [W / 2 + 0.11, yt, zf + 0.105], 0.075);
    } else {
      // On the cover, near the -y end of the +x side
      const q = spot(W / 2 - 0.3, -(L / 2 - 0.3), 0.1);
      if (q) {
        g.cyl(q.x, q.y, zc, 0.045, 0.2, 'steel');
        d.cyl(q.x, q.y, zc + 0.2, 0.075, 0.03, 'galv');
        handWheel(d, [q.x, q.y, zc + 0.106], 0.07);
      }
    }
  }

  // Conservator: lifting eyes and filler cap on top, drain valve under its -y end
  {
    const { cx, cy, cz, cr, clen } = G;
    for (const s of [-1, 1]) {
      const S = lug(0.09, 0.14, 0.026), y = cy + s * clen * 0.4;
      if (G.across) {
        const x = cx + s * clen * 0.4;
        flat(g.box(x, cy, cz + cr - 0.02, 0.16, 0.025, 0.12, 'steel'));
        d.ext([x, cy + 0.0125, cz + cr - 0.012], [0, -1, 0], 0.025, S.pg.map(([a, b]) => [-b, a]), 'tank', { u: X, holes: S.holes.map(h => h.map(([a, b]) => [-b, a])) });
        continue;
      }
      flat(g.box(cx, y, cz + cr - 0.02, 0.025, 0.16, 0.12, 'steel'));
      d.ext([cx - 0.0125, y, cz + cr - 0.012], X, 0.025, S.pg.map(([a, b]) => [-b, a]), 'tank', { u: [0, 1, 0], holes: S.holes.map(h => h.map(([a, b]) => [-b, a])) });
    }
    const [fx, fy] = G.across ? [cx - clen * 0.15, cy] : [cx, cy - clen * 0.15];
    g.cyl(fx, fy, cz + cr - 0.04, 0.06, 0.09, 'steel');
    d.cyl(fx, fy, cz + cr + 0.05, 0.075, 0.03, 'brass');
  }

  // Fixed ladder to the cover on the +x wall, behind a lockable guard, where the wall has room:
  // clear of the tap changer's drive and cabinet, the rating plate, the top filter valve, the
  // neutral's bar, the lifting lugs and jacking pads, and with its top clear of the bushing turrets
  if (H >= 1.8 && !o.hvBox) {
    const busy = [[rp[1], 0.3]];
    if (topValve != null) busy.push([topValve, 0.15]);
    if (barH != null) busy.push([barH, 0.2]);
    if (o.wall) busy.push(...o.wall);
    if (T) busy.push([heads[0][1], T.drive.w / 2 + 0.05]); else if (!o.plain) busy.push([-L * 0.05, 0.2]);
    if (o.walls) for (const y of ribs) busy.push([y, o.walls.hw - 0.03]);
    const turrets = [];
    for (const i of [-1, 0, 1]) turrets.push([W / 2 - 0.5, i * P.hvS, trR(P.hv)]);
    if (o.hn) turrets.push([o.hn.x, o.hn.y, trR(o.hn.kv)]);
    if (o.busy) turrets.push(...o.busy.map(([x, y, r]) => [x, y, r - 0.16]));
    let yl = null;
    for (let y = L / 2 - 0.8; y >= -(L / 2 - 0.8); y -= 0.05) {
      if (busy.some(([b, w]) => Math.abs(y - b) < w + 0.25)) continue;
      if (turrets.some(([tx, ty, tr]) => Math.hypot(W / 2 + 0.2 - tx, y - ty) < tr + 0.45)) continue;
      yl = y; break;
    }
    if (yl != null) {
      ladder = yl;
      const xl = W / 2 + 0.2, z0 = zb + 0.15, z1 = zc + 0.9;
      for (const s of [-1, 1]) {
        flat(g.box(xl, yl + s * 0.2, z0, 0.06, 0.02, z1 - z0, 'galv'));
        // The stiles, bent over at the top into the handholds, and the feet on the wall
        d.ext([xl, yl + s * 0.2, z0], up, z1 - z0, [[-0.03, -0.004], [0.03, -0.004], [0.03, 0.004], [-0.03, 0.004]], 'galv', { u: X });
        g.box(xl - 0.08, yl + s * 0.2, z0, 0.16, 0.02, 0.05, 'galv');
        d.tube(roundedRun([[xl, yl + s * 0.2, z1 - 0.01], [xl - 0.32, yl + s * 0.2, z1 - 0.01], [xl - 0.32, yl + s * 0.2, zc]], 0.12), 0.016, 'galv');
      }
      for (let z = z0 + 0.25; z < z1 - 0.8; z += 0.3) d.cylAx([xl, yl - 0.2, z], [xl, yl + 0.2, z], 0.012, 'galv');
      for (const z of [zt - 0.4, zb + 0.8]) for (const s of [-1, 1]) d.box(W / 2 + 0.08, yl + s * 0.2, z, 0.16, 0.04, 0.04, 'steel');
      // The guard: a hinged plate over the lower rungs, its hinges, padlock and do-not-climb sign
      const zg = Math.min(z0 + 1.9, zt - 0.3);
      g.box(xl + 0.042, yl, z0 + 0.1, 0.02, 0.46, zg - z0 - 0.1, 'galv');
      for (const f of [0.15, 0.85]) d.cyl(xl + 0.042, yl - 0.235, z0 + (zg - z0) * f, 0.012, 0.1, 'steelw');
      d.box(xl + 0.057, yl + 0.18, z0 + (zg - z0) * 0.5, 0.02, 0.04, 0.08, 'brass');
      placard(g, [xl + 0.054, yl, z0 + (zg - z0) * 0.62], [1, 0, 0], 0.3, 0.45, 'climb');
    }
  }
  /* The phases of the open bushings (TasNetworks: at the power transformer's own connections): a plate on
     the wall under each, below the belt under the rim, moved aside from what comes down there. w the
     winding it is of, so that it says the phase the yard lands on that bushing (plates.js). */
  const zm = zt - 0.46, hp = 0.1225, lugs = [-1, 1].map(k => [k * (L / 2 - 0.35), 0.2]);
  const phases = (s, ys, w, away) => {
    const used = [], x = W / 2 + 0.006 + (o.walls && s > 0 ? off : 0);
    const ok = v => Math.abs(v) < L / 2 - 0.3 && away.every(([b, r]) => Math.abs(v - b) >= r + hp) && used.every(b => Math.abs(v - b) > 0.3);
    for (const y of ys) {
      let v = null;
      if (o.walls && off) v = ribs.filter(b => Math.abs(b - y) < 0.6 && ok(b)).sort((a, b) => Math.abs(a - y) - Math.abs(b - y))[0];
      else for (let e = 0; e <= 0.45 && v == null; e += 0.01) v = [y - e, y + e].find(ok);
      if (v == null) return;   // (all three or none: two plates and a gap would read as a missing one)
      used.push(v);
    }
    used.forEach((v, i) => placard(g, [s * x, v, zm], [s, 0, 0], 0.225, 0.225, 'phase', { ph: i, wdg: w, back: 'alu' }));
  };
  // (what the unit's own pipes, breathers' too, bring down past the plates' height on that wall)
  const pipes = s => g.p.flatMap(q => q.k !== 'tube' ? [] : q.pts.flatMap((b, i) => {
    const a = q.pts[i - 1], over = (zm - (a ? a[2] : 0)) / ((a ? b[2] - a[2] : 0) || 1e-9), x = a && s * (a[0] + (b[0] - a[0]) * over) - W / 2;
    return a && over >= 0 && over <= 1 && x > 0 && x < 0.5 ? [[a[1] + (b[1] - a[1]) * over, q.r + 0.015]] : [];
  }));
  const stiff = o.walls ? [] : ribs.map(y => [y, ribW / 2 + 0.01]), three = (y, S) => [-1, 0, 1].map(i => y + i * S);
  if (!o.hvc && !o.bare) phases(1, three(0, P.hvS), 'hv', [...stiff, ...lugs, ...pipes(1), ...(zp + (numbered ? 0.87 : 0.52) > zm - 0.13 ? [[rp[1], 0.32]] : []), ...(o.wall || []), ...(barH != null ? [[barH, 0.1]] : []),
    ...(heads.length ? [[heads[0][1], 0.1]] : []), ...(topValve != null ? [[topValve, 0.1]] : []), ...(ladder != null ? [[ladder, 0.23]] : [])]);
  for (const R of rows) phases(-1, three(R.y, R.S), R.w || 'lv', [...stiff, ...lugs, ...pipes(-1), [yd + 0.03, 0.09], ...lns.filter(n => n.open).map(n => [n.y, 0.1]), ...legY.map(y => [y, 0.12]), ...spans.map(([a, b]) => [(a + b) / 2, (b - a) / 2])]);
  // Its number again on the other side, over the marshalling cabinet beside the conduit
  // (between two stiffeners, clear of the conduit and a neutral's bar down the wall)
  if (!o.walls && M.w >= 0.9 && zt - 0.68 - ztop >= 0.4) {
    const by = [...ribs.map(y => [y, ribW / 2 + 0.01]), [yd + 0.03, 0.09], ...lns.map(n => [n.y ?? n.term[1], 0.12])];
    const clear = w => {
      for (let e = 0; e <= 0.4; e += 0.02) for (const y of [-L / 2 + 0.53 - e, -L / 2 + 0.53 + e]) if (y - w / 2 > -L / 2 + 0.12 && by.every(([b, r]) => Math.abs(y - b) >= r + w / 2 + 0.02)) return y;
      return null;
    };
    const w = [0.6, 0.45].find(v => clear(v) != null);
    if (w) placard(g, [-W / 2 - 0.006, clear(w), ztop + 0.09 + w / 4], [-1, 0, 0], w, w / 2, 'unit', { back: 'alu' });
  }
  return { spot, heads, topValve };
}
