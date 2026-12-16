/* Power transformer (tx): one component of the library, in a file of its own (library.js gathers them).
   What it shares with the other transformers, reactors, capacitor banks and fire walls is in power.js. */

import { roundedRun } from '../geo.js';
import { boltCircle, hatch, dial } from './detail.js';
import { def, r2, Geo, classOf } from './common.js';
import { txVector, hasTert, COOLING, txDefaults, bushGap, txOil, txZ, BUNDM, FILL, WATER, bundDepth, txDims, FW, FWTO, fwHParam, oilGeom, lvCable, oilUnit, marshallingBox, bund, bushing, hvNeutral, isAuto, tertRow, ZP, lvNeutral, bundOut, massOf, WT } from './power.js';

def({
  type: 'tx', name: 'Power transformer', short: 'Power transformer', group: 'tx', desig: 'TR1', kind: 'item',
  // What a drag on its handles may size or turn (grips.js)
  grips: { rot: true },
  params: [
    { k: 'mva', label: 'Rating', unit: 'MVA', min: 1, max: 2000, step: 1, def: () => 60 },
    { k: 'hv', label: 'HV winding', unit: 'kV', min: 6, max: 800, step: 1, def: c => c.kv || 132 },
    { k: 'lv', label: 'LV winding', unit: 'kV', min: 0.4, max: 500, step: 0.1, def: () => 33 },
    { k: 'vector', label: 'Vector group', text: true, def: (c, P) => txVector(P.hv, P.lv), tip: 'From 220 kV with an LV of 66 kV or more the default is an autotransformer, YNa0d11. A third group starting with d (a delta tertiary) draws its bushings.' },
    { k: 'tv', label: 'Tertiary winding', unit: 'kV', min: 0, max: 66, step: 0.05, def: (c, P) => P.hv >= 330 ? 15.75 : 11, when: P => hasTert(P.vector), tip: 'Brought out on three bushings at the -y end of the cover. 0 leaves a buried stabilising tertiary.' },
    COOLING,
    { k: 'L', label: 'Tank length', unit: 'm', min: 1, max: 20, step: 0.05, def: (c, P) => txDefaults(P.mva).L },
    { k: 'W', label: 'Tank width', unit: 'm', min: 0.8, max: 8, step: 0.05, def: (c, P) => txDefaults(P.mva).W },
    { k: 'H', label: 'Tank height', unit: 'm', min: 0.8, max: 8, step: 0.05, def: (c, P) => txDefaults(P.mva).H },
    { k: 'hvS', label: 'HV bushing spacing', unit: 'm', min: 0.3, max: 6, step: 0.05, def: (c, P) => r2(Math.min(P.L / 2 - 0.9, Math.max(0.45 + P.hv / 160, bushGap(P.hv)))), tip: 'Centre to centre of the HV bushings. The default keeps the phase to phase clearance N between their terminals.' },
    { k: 'lvS', label: 'LV bushing spacing', unit: 'm', min: 0.2, max: 4, step: 0.05, def: (c, P) => r2(Math.min(P.L / 2 - 0.7, Math.max(0.35 + P.lv / 140, bushGap(P.lv)))) },
    { k: 'lvTerm', label: 'LV connection', opts: [['auto', 'Cable box up to 36 kV, else bushings'], ['cable', 'Cable box'], ['bush', 'Open bushings']], def: () => 'auto', tip: 'A cable box takes the LV cables down into a duct. Open bushings take a strung or tubular connection.' },
    { k: 'oil', label: 'Oil volume', unit: 'L', min: 0, max: 300000, step: 100, def: (c, P) => txOil(P.mva, P.hv, P.lv, P.vector), tip: 'Sets the fire separation IEC 61936-1 asks for (3 m from 1000 L up to 15 m from 45000 L) and what the bund must hold.' },
    { k: 'radN', label: 'Radiator banks per end', min: 0, max: 6, step: 1, def: (c, P) => P.mva < 10 ? 1 : P.mva < 100 ? 2 : 3 },
    { k: 'z', label: 'Impedance', unit: '%', min: 2, max: 30, step: 0.1, def: (c, P) => txZ(P.mva, P.hv), tip: 'Short-circuit impedance on the ONAN rating. Typical: 8 to 12 % for a 132 kV unit, 12 to 16 % at 400 kV.' },
    { k: 'oltc', label: 'Tap changer', opts: [['oltc', 'On-load tap changer'], ['detc', 'Off-circuit tap changer']], def: () => 'oltc', tip: '', tipOpts: {
      oltc: 'in the tank, its head on the cover, with a drive shaft to the motor drive cabinet and its own conservator compartment.',
      detc: 'a hand wheel on the tank side, turned with the transformer off.' } },
    { k: 'taps', label: 'Tap range', text: true, def: () => '+/-10 %, 17 positions' },
    BUNDM, FILL, WATER,
    { k: 'bundD', label: 'Bund depth', unit: 'm', min: 0, max: 4, step: 0.05, def: (c, P) => bundDepth(txDims(P)), tip: 'Depth of the pit from ground. The default holds 110% of the oil and the water allowance in its open space, and is at least 0.9 m.' },
    FW, FWTO, fwHParam(txDims),
  ],
  build(P) {
    const g = new Geo(), D = txDims(P), G = oilGeom(D), { L, W } = P, zc = G.zc, term = {};
    const cable = lvCable(P);
    oilUnit(g, D, G);
    bund(g, D, G);
    // HV bushings on the +x side, horns facing out over the bay; the neutral beside them
    term.hv = [-1, 0, 1].map(i => bushing(g, W / 2 - 0.5, i * P.hvS, zc, P.hv, { mul: 1.12, dir: [1, 0] }));
    // (an autotransformer's neutral is brought out on a 36 kV bushing)
    if (hvNeutral(P.vector)) term.n = bushing(g, W / 2 - 0.45, -Math.min(L / 2 - 0.35, P.hvS + 0.75), zc, isAuto(P.vector) ? 36 : Math.min(P.hv * 0.3, 72.5), { mul: 0.7, dir: [1, 0] });
    const tr = tertRow(P);
    if (tr) term.tv = tr.xs.map(x => bushing(g, x, tr.y, zc, Math.max(12, P.tv * 1.5), { mul: 1.0, horns: false }));
    // LV: a cable box on the -x wall with its cables down into a duct, or open bushings
    let lvc = null;
    if (cable) {
      const hb = Math.min(G.zt - ZP - 0.52, 1.7, Math.max(1.1, P.H * 0.4)), wy = 2 * P.lvS + 1.0, d = 0.85, z1 = G.zt - 0.05, z0 = z1 - hb;
      g.box(-W / 2 - d / 2, 0, z0, d, wy, hb, 'cab');
      g.box(-W / 2 - d / 2, 0, z1, d + 0.08, wy + 0.08, 0.06, 'cab');
      g.box(-W / 2 - d / 2, 0, z0 - 0.08, d - 0.1, wy - 0.1, 0.08, 'steel');        // gland plate
      term.lv = [-1, 0, 1].map(i => [-W / 2 - 0.45, i * P.lvS, r2(z0 + hb * 0.62)]);
      // Single-core cables, enough per phase for the rated current
      const I = P.mva * 1000 / (Math.sqrt(3) * Math.max(0.4, P.lv)), nc = Math.max(1, Math.min(4, Math.ceil(I / 700)));
      for (const i of [-1, 0, 1]) hatch(g, [-W / 2 - d, i * wy / 3, z0 + 0.04], [-1, 0, 0], wy / 3 - 0.038, hb - 0.08);
      const xc = -W / 2 - 0.45;
      lvc = [];
      [-1, 0, 1].forEach(i => {
        for (let j = 0; j < nc; j++) {
          const yc = i * P.lvS + (j - (nc - 1) / 2) * 0.13;
          g.cyl(xc, yc, z0 - 0.16, 0.041, 0.08, 'brass', 0.056);
          g.tube(roundedRun([[xc, yc, z0 - 0.08], [xc, yc, ZP + 0.3], [xc - 0.25, yc, ZP - 0.1], [xc - 0.25, yc, -0.9]], 0.24), 0.035, 'cable');
        }
        lvc.push([xc - 0.25, i * P.lvS, -0.9]);
      });
      for (const s of [-1, 1]) g.box(xc + 0.1, s * (P.lvS + 0.35), ZP, 0.08, 0.08, z0 - ZP - 0.08, 'steel');
      for (let zz = (ZP + z0) / 2; zz < z0 - 0.3; zz += 9) g.box(xc + 0.1, 0, zz, 0.08, 2 * P.lvS + 0.78, 0.06, 'steel');
      g.box(xc - 0.25, 0, -0.9, 0.5, 2 * P.lvS + 0.8, 0.84, 'trench');                 // duct entry
      // LV surge arresters on a bracket by the box, leads into it, earth leads down the tank
      const ha = 0.25 + classOf(P.lv).ins * 0.9, ya0 = P.lvS + 0.8;
      g.box(-W / 2 - 0.3, ya0 + 0.32, z0 - 0.05, 0.6, 1.0, 0.08, 'steel');
      for (let i = 0; i < 3; i++) {
        const ya = ya0 + i * 0.32;
        g.ins(-W / 2 - 0.4, ya, z0 + 0.03, ha, 0.07, 0.045, 'poly');
        g.tube([[-W / 2 - 0.4, ya, z0 + 0.03 + ha], [-W / 2 - 0.4, P.lvS + 0.5, z0 + hb * 0.7]], 0.01, 'cond');
      }
      g.tube([[-W / 2 - 0.1, ya0, z0 - 0.05], [-W / 2 - 0.1, ya0, ZP]], 0.01, 'cu');
    } else {
      term.lv = [-1, 0, 1].map(i => bushing(g, -W / 2 + 0.45, i * P.lvS, zc, P.lv, { mul: 1.2, dir: [-1, 0] }));
    }
    if (lvNeutral(P.vector)) term.ln = cable ? [-W / 2 - 0.45, -(P.lvS + 0.3), term.lv[0][2]] : bushing(g, -W / 2 + 0.45, -Math.min(L / 2 - 0.35, P.lvS + 0.7), zc, Math.min(P.lv * 0.3, 36), { mul: 0.7, dir: [-1, 0] });
    if (P.oltc === 'detc') {
      // Off-circuit changer: a hand wheel box on the +x wall, its cover on the tank
      g.box(W / 2 + 0.1, -L * 0.05, G.zb + 1.3, 0.2, 0.3, 0.3, 'cab');
    } else {
      /* In-tank on-load tap changer: its head on the cover (the diverter's oil compartment and the
         selector are inside the tank), a horizontal shaft to a bevel gear at the cover edge, a
         vertical shaft down the +x wall to the motor drive cabinet (its bottom about 1.2 m up),
         and its own pipe with the protective relay to the conservator's tap changer compartment. */
      const hx = W / 2 - 1.5, hy = P.hvS / 2;
      boltCircle(g, [hx, hy, zc + 0.18], 0.277, 12);
      dial(g, [W / 2 + 0.543, hy, G.zb + 1.2], [1, 0, 0], 0.156);
      g.cyl(hx, hy, zc, 0.32, 0.18, 'tank');
      g.cyl(hx, hy, zc + 0.18, 0.22, 0.12, 'tank');
      g.cylAx([hx + 0.3, hy, zc + 0.12], [W / 2 + 0.06, hy, zc + 0.12], 0.025, 'steel');
      g.box(W / 2 + 0.12, hy, zc, 0.16, 0.16, 0.2, 'tank');                 // bevel gear
      g.cylAx([W / 2 + 0.12, hy, zc], [W / 2 + 0.12, hy, G.zb + 1.75], 0.025, 'steel');
      g.box(W / 2 + 0.3, hy, G.zb + 0.55, 0.45, 0.7, 1.2, 'cab');
      g.box(W / 2 + 0.53, hy, G.zb + 1.0, 0.02, 0.4, 0.4, 'glass');          // position indicator window
      const yo = G.cy + G.clen / 2 - 0.3;
      const zr = Math.min(zc + 0.75, G.cz - G.cr - 0.12);
      g.tube([[hx, hy, zc + 0.3], [hx, hy, zr], [G.cx, yo, zr], [G.cx, yo, G.cz - G.cr + 0.02]], 0.03, 'tank');
      g.box(hx, hy, zc + 0.42, 0.2, 0.2, 0.18, 'cab');                       // its protective relay
    }
    // Marshalling (control) cabinet on the -x wall
    marshallingBox(g, W, L, G.zb + 0.5);
    const tops = term.hv.concat(term.lv).map(t => t[2]);
    return {
      prims: g.p, term, lowZ: Math.min(...tops) - 0.3,
      foot: { x: W / 2 + (cable ? 1.0 : 0.6), y: L / 2 + G.radD + 0.5 },
      bund: bundOut(D, G), mass: massOf(P.oil, false),
      cable: { lv: cable, lvc }, consTop: G.consTop,
      route: { dir: [-1, 0], x: -(G.bx + WT), w: W + 0.6 },   // rolled out on its rails towards -x
    };
  },
});
