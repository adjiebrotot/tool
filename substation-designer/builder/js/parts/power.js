/* Transformers and reactive plant: power transformers, shunt reactors, capacitor banks,
   neutral earthing resistors, auxiliary transformers and fire walls. */

import { Geo, insR, span, classOf, clearanceN, def, r2, interp, DS_CB, DS_DB, legR, pad, pedestal, support, cabinet, SUPPORT, SUPH, MAT } from './common.js';

// Depth that makes the bund hold 110% of the oil (at least 0.9 m), from the same outline build() draws.
function bundDepth(P) {
  const radD = P.radN > 0 ? 1.15 : 0, bx = P.W / 2 + 0.6 + P.bundM, by = P.L / 2 + radD + 0.5 + P.bundM;
  const area = 4 * bx * by - (P.W + 1.2) * (P.L + 2 * radD + 1.0);
  return r2(Math.min(3, Math.max(0.9, Math.ceil(1.1 * P.oil / 1000 / Math.max(area, 1) * 20) / 20)));
}
// Bushing spacing that keeps the phase to phase clearance between terminals.
function bushGap(kv) { const k = classOf(kv), n = clearanceN(k.Um, k.LI, k.SI); return n.pp / 1000 + 0.3; }
function txDefaults(mva) {
  const L = 2.3 * Math.pow(mva, 0.25);
  return { L: r2(L), W: r2(0.45 * L + 0.4), H: r2(1.5 + 0.36 * L), oil: Math.round(1400 * Math.pow(mva, 0.7) / 100) * 100 };
}
function bushing(g, x, y, z, kv, lenMul = 1.1, mat = 'porc') {
  const L = classOf(kv).ins * lenMul + 0.25, ri = insR(L);
  g.cyl(x, y, z, 0.2 + kv / 1500, 0.3, 'tank');
  g.ins(x, y, z + 0.3, L, ri.r * 1.05, ri.rc * 1.5, mat);
  const zt = z + 0.3 + L;
  g.cyl(x, y, zt, 0.1, 0.12, 'alu');
  g.cyl(x, y, zt + 0.12, 0.03, 0.12, 'alu');
  if (kv >= 220) g.ring(x, y, zt - 0.05, 0.3, 0.035);
  return [x, y, zt + 0.24];
}

def({
  type: 'tx', name: 'Power transformer', short: 'Power transformer', group: 'tx', desig: 'TR1', kind: 'item',
  params: [
    { k: 'mva', label: 'Rating', unit: 'MVA', min: 1, max: 2000, step: 1, def: () => 60 },
    { k: 'hv', label: 'HV winding', unit: 'kV', min: 6, max: 800, step: 1, def: c => c.kv || 132 },
    { k: 'lv', label: 'LV winding', unit: 'kV', min: 0.4, max: 500, step: 0.1, def: () => 33 },
    { k: 'vector', label: 'Vector group', text: true, def: () => 'YNd1' },
    { k: 'cooling', label: 'Cooling', opts: [['ONAN', 'ONAN'], ['ONAF', 'ONAN/ONAF'], ['OFAF', 'OFAF']], def: () => 'ONAF', tip: 'Oil natural, air natural (ONAN); fans added for the higher rating (ONAF); pumped oil and forced air (OFAF).' },
    { k: 'L', label: 'Tank length', unit: 'm', min: 1, max: 20, step: 0.05, def: (c, P) => txDefaults(P.mva).L },
    { k: 'W', label: 'Tank width', unit: 'm', min: 0.8, max: 8, step: 0.05, def: (c, P) => txDefaults(P.mva).W },
    { k: 'H', label: 'Tank height', unit: 'm', min: 0.8, max: 8, step: 0.05, def: (c, P) => txDefaults(P.mva).H },
    { k: 'hvS', label: 'HV bushing spacing', unit: 'm', min: 0.3, max: 6, step: 0.05, def: (c, P) => r2(Math.min(txDefaults(P.mva).L / 2 - 0.9, Math.max(0.45 + P.hv / 160, bushGap(P.hv)))), tip: 'Centre to centre of the HV bushings. The default keeps the phase to phase clearance N between their terminals.' },
    { k: 'lvS', label: 'LV bushing spacing', unit: 'm', min: 0.2, max: 4, step: 0.05, def: (c, P) => r2(Math.min(txDefaults(P.mva).L / 2 - 0.7, Math.max(0.35 + P.lv / 140, bushGap(P.lv)))) },
    { k: 'oil', label: 'Oil volume', unit: 'L', min: 0, max: 300000, step: 100, def: (c, P) => txDefaults(P.mva).oil, tip: 'Sets the fire separation IEC 61936-1 asks for (3 m from 1000 L up to 15 m from 45000 L) and the oil containment the bund must hold.' },
    { k: 'radN', label: 'Radiator banks per end', min: 0, max: 6, step: 1, def: (c, P) => P.mva < 10 ? 1 : P.mva < 100 ? 2 : 3 },
    { k: 'bundM', label: 'Bund margin', unit: 'm', min: 0, max: 6, step: 0.1, def: () => 1.5, tip: 'Distance from the transformer (radiators included) to the inside of the bund wall.' },
    { k: 'bundD', label: 'Bund depth', unit: 'm', min: 0, max: 3, step: 0.05, def: (c, P) => bundDepth(P), tip: 'Effective depth of the oil containment pit under the stone fill. The default holds 110% of the oil, and at least 0.9 m.' },
    { k: 'fw', label: 'Fire walls', opts: [['none', 'None'], ['l', 'One end (−y)'], ['r', 'Other end (+y)'], ['both', 'Both ends']], def: () => 'none' },
    { k: 'fwH', label: 'Fire wall height', unit: 'm', min: 1, max: 20, step: 0.1, def: (c, P) => r2(0.3 + P.H + 2.2), when: P => P.fw !== 'none' },
  ],
  build(P) {
    const g = new Geo(), L = P.L, W = P.W, H = P.H, zp = 0.35, zc = zp + H + 0.08, term = {};
    const radD = P.radN > 0 ? 1.15 : 0;
    g.box(0, 0, 0, W + 1.2, L + 2 * radD + 1.0, zp, 'conc');
    g.box(0, 0, zp, W, L, H, 'tank');
    g.box(0, 0, zp + H, W + 0.12, L + 0.12, 0.08, 'tank');
    term.hv = [-1, 0, 1].map(i => bushing(g, W / 2 - 0.45, i * P.hvS, zc, P.hv, 1.12));
    term.lv = [-1, 0, 1].map(i => bushing(g, -W / 2 + 0.4, i * P.lvS, zc, P.lv, 1.2));
    term.n = bushing(g, W / 2 - 0.45, -(P.hvS + 0.75), zc, Math.min(P.hv * 0.3, 72.5), 0.7);
    // Conservator over the +y end, its pipe and brackets
    const cd = 0.75 + P.mva / 900, cz = zc + 1.2 + cd / 2, cy = L / 2 - 0.35;
    g.cylAx([-W * 0.42, cy, cz], [W * 0.42, cy, cz], cd / 2, 'tank');
    for (const s of [-1, 1]) g.cyl(s * W * 0.3, cy, zc, 0.05, cz - zc - cd / 2 + 0.05, 'tank');
    g.tube([[0, cy, cz - cd / 2], [0, cy - 0.8, zc + 0.2], [0, cy - 1.1, zc]], 0.04, 'tank');
    // Radiator banks on both ends, fans under them when air is forced
    if (P.radN > 0) for (const s of [-1, 1]) {
      const bw = (W * 0.9) / P.radN;
      for (let b = 0; b < P.radN; b++) {
        const xb = -W * 0.45 + bw * (b + 0.5);
        g.cylAx([xb, s * L / 2, zp + H * 0.85], [xb, s * (L / 2 + 0.3), zp + H * 0.85], 0.06, 'tank');
        g.cylAx([xb, s * L / 2, zp + 0.35], [xb, s * (L / 2 + 0.3), zp + 0.35], 0.06, 'tank');
        const nf = Math.max(4, Math.round(bw / 0.07) - 1);
        for (let f = 0; f < nf; f++) g.box(xb - bw / 2 + 0.06 + f * (bw - 0.12) / Math.max(1, nf - 1), s * (L / 2 + 0.3 + radD / 2 - 0.1), zp + 0.2, 0.03, radD - 0.2, H * 0.78, 'rad');
        if (P.cooling !== 'ONAN') g.cyl(xb, s * (L / 2 + 0.3 + radD / 2 - 0.1), zp + 0.02, bw * 0.32, 0.16, 'cab');
      }
    }
    g.box(-W / 2 - 0.3, -L * 0.22, zp + 0.5, 0.5, 0.9, 1.4, 'cab');
    // Bund wall and stone fill
    const bx = W / 2 + 0.6 + P.bundM, by = L / 2 + radD + 0.5 + P.bundM, wt = 0.2, wh = 0.3;
    g.box(0, by + wt / 2, 0, 2 * bx + 2 * wt, wt, wh, 'conc'); g.box(0, -by - wt / 2, 0, 2 * bx + 2 * wt, wt, wh, 'conc');
    g.box(bx + wt / 2, 0, 0, wt, 2 * by, wh, 'conc'); g.box(-bx - wt / 2, 0, 0, wt, 2 * by, wh, 'conc');
    g.box(0, 0, 0, 2 * bx, 2 * by, 0.05, 'stone');
    const fws = P.fw === 'both' ? [-1, 1] : P.fw === 'l' ? [-1] : P.fw === 'r' ? [1] : [];
    for (const s of fws) g.box(0, s * (by + wt + 0.5), 0, 2 * bx + 1.2, 0.3, P.fwH, 'wall');
    const tops = term.hv.concat(term.lv).map(t => t[2]);
    return { prims: g.p, term, bund: { bx, by, area: 4 * bx * by - (W + 1.2) * (L + 2 * radD + 1.0) }, lowZ: Math.min(...tops) - 0.3, foot: { x: W / 2 + 0.6, y: L / 2 + radD + 0.5 } };
  },
});

def({
  type: 'reactor', name: 'Shunt reactor', short: 'Shunt reactor', group: 'tx', desig: 'R1', kind: 'item',
  params: [
    { k: 'mvar', label: 'Rating', unit: 'Mvar', min: 1, max: 500, step: 1, def: () => 50 },
    { k: 'hv', label: 'Voltage', unit: 'kV', min: 6, max: 800, step: 1, def: c => c.kv || 275 },
    { k: 'oil', label: 'Oil volume', unit: 'L', min: 0, max: 200000, step: 100, def: (c, P) => Math.round(1000 * Math.pow(P.mvar, 0.7) / 100) * 100 },
  ],
  build(P) {
    const g = new Geo(), L = 1.8 * Math.pow(P.mvar, 0.25) + 1, W = 0.5 * L + 0.4, H = 1.6 + 0.3 * L, zp = 0.35, zc = zp + H + 0.08;
    g.box(0, 0, 0, W + 1.2, L + 2.6, zp, 'conc');
    g.box(0, 0, zp, W, L, H, 'tank');
    g.box(0, 0, zp + H, W + 0.12, L + 0.12, 0.08, 'tank');
    const s = Math.min(L / 2 - 0.8, 0.5 + P.hv / 160);
    const hv = [-1, 0, 1].map(i => bushing(g, 0.2, i * s, zc, P.hv, 1.12));
    for (const sg of [-1, 1]) for (let f = 0; f < 12; f++) g.box(-W * 0.4 + f * W * 0.8 / 11, sg * (L / 2 + 0.6), zp + 0.2, 0.03, 0.9, H * 0.78, 'rad');
    const bx = W / 2 + 2.1, by = L / 2 + 2.6;
    g.box(0, 0, 0, 2 * bx, 2 * by, 0.05, 'stone');
    g.box(0, by + 0.1, 0, 2 * bx + 0.4, 0.2, 0.3, 'conc'); g.box(0, -by - 0.1, 0, 2 * bx + 0.4, 0.2, 0.3, 'conc');
    g.box(bx + 0.1, 0, 0, 0.2, 2 * by, 0.3, 'conc'); g.box(-bx - 0.1, 0, 0, 0.2, 2 * by, 0.3, 'conc');
    return { prims: g.p, term: { hv }, bund: { bx, by, area: 4 * bx * by - (W + 1.2) * (L + 2.6) }, lowZ: Math.min(...hv.map(t => t[2])) - 0.3, foot: { x: W / 2 + 0.6, y: L / 2 + 1.3 } };
  },
});

def({
  type: 'fw', name: 'Fire wall', short: 'Fire wall', group: 'site', desig: 'FW1', kind: 'item',
  params: [{ k: 'L', label: 'Length', unit: 'm', min: 1, max: 40, step: 0.1, def: () => 10 },
    { k: 'T', label: 'Thickness', unit: 'm', min: 0.1, max: 1, step: 0.05, def: () => 0.3 },
    { k: 'H', label: 'Height', unit: 'm', min: 1, max: 20, step: 0.1, def: () => 7 }],
  build(P) { const g = new Geo(); g.box(0, 0, 0, P.L + 0.6, P.T + 0.6, 0.2, 'conc'); g.box(0, 0, 0, P.L, P.T, P.H, 'wall'); return { prims: g.p, term: {} }; },
});

def({
  type: 'capbank', name: 'Capacitor bank', short: 'Capacitor bank', group: 'tx', desig: 'C1', kind: 'item',
  params: [{ k: 'mvar', label: 'Rating', unit: 'Mvar', min: 1, max: 400, step: 1, def: () => 20 },
    { k: 'L', label: 'Rack length', unit: 'm', min: 2, max: 30, step: 0.1, def: () => 6 },
    { k: 'W', label: 'Rack width', unit: 'm', min: 1, max: 10, step: 0.1, def: () => 2.5 },
    { k: 'tiers', label: 'Tiers', min: 1, max: 6, step: 1, def: () => 2 }],
  build(P) {
    const g = new Geo(), L = P.L, W = P.W, n = Math.max(1, Math.round(P.tiers)), th = 1.1, z0 = 2.4;
    for (const x of [-L / 2, L / 2]) for (const y of [-W / 2, W / 2]) { pad(g, x, y, 0.5); g.cyl(x, y, 0.15, 0.08, z0 + n * th - 0.15, 'steel'); }
    for (let t = 0; t <= n; t++) g.box(0, 0, z0 + t * th, L, W, 0.08, 'steel');
    for (let t = 0; t < n; t++) for (let i = 0; i < Math.floor(L / 0.45); i++) for (const y of [-W / 4, W / 4])
      g.box(-L / 2 + 0.3 + i * 0.45, y, z0 + t * th + 0.25, 0.32, 0.16, 0.6, 'tank');
    const m = 1.5;
    for (const [x, y, dx, dy] of [[0, W / 2 + m, L + 2 * m, 0.04], [0, -W / 2 - m, L + 2 * m, 0.04], [L / 2 + m, 0, 0.04, W + 2 * m], [-L / 2 - m, 0, 0.04, W + 2 * m]]) g.box(x, y, 0, dx, dy, 2.4, 'fence');
    return { prims: g.p, term: {} };
  },
});

def({
  type: 'ner', name: 'Neutral earthing resistor', short: 'Earthing resistor', group: 'tx', desig: 'NER1', kind: 'item',
  params: [{ k: 'ohm', label: 'Resistance', unit: 'Ω', min: 0.1, max: 1000, step: 0.1, def: () => 20 }],
  build(P) {
    const g = new Geo(), z0 = 2.4;
    for (const x of [-0.7, 0.7]) for (const y of [-0.5, 0.5]) { pad(g, x, y, 0.5); g.cyl(x, y, 0.15, 0.08, z0 - 0.15, 'steel'); g.ins(x, y, z0, 0.35, 0.08, 0.04); }
    g.box(0, 0, z0 + 0.35, 1.8, 1.4, 1.6, 'cab');
    const t = bushing(g, 0.5, 0, z0 + 1.95, 33, 0.6);
    return { prims: g.p, term: { n: t } };
  },
});

def({
  type: 'aux', name: 'Auxiliary transformer', short: 'Aux transformer', group: 'tx', desig: 'AT1', kind: 'item',
  params: [{ k: 'kva', label: 'Rating', unit: 'kVA', min: 10, max: 5000, step: 10, def: () => 500 },
    { k: 'hv', label: 'HV winding', unit: 'kV', min: 1, max: 66, step: 0.1, def: () => 33 }],
  build(P) {
    const g = new Geo(), s = Math.pow(P.kva / 500, 0.2);
    g.box(0, 0, 0, 2.4 * s, 2.0 * s, 0.3, 'conc');
    g.box(0, 0, 0.3, 1.6 * s, 1.1 * s, 1.5 * s, 'tank');
    for (const sg of [-1, 1]) for (let f = 0; f < 8; f++) g.box(-0.6 * s + f * 1.2 * s / 7, sg * (0.55 * s + 0.2), 0.45, 0.025, 0.4, 1.1 * s, 'rad');
    const hv = [-1, 0, 1].map(i => bushing(g, 0.45 * s, i * 0.32, 0.3 + 1.5 * s, P.hv, 1.3));
    return { prims: g.p, term: { hv } };
  },
});
