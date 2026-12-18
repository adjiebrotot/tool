/* Power transformer (tx): one component of the library, in a file of its own (library.js gathers them).
   What it shares with the other transformers, reactors, capacitor banks and fire walls is in power.js. */

import { roundedRun } from '../geo.js';
import { boltCircle, hatch, dial } from './detail.js';
import { def, r2, Geo, classOf } from './common.js';
import { txVector, hasTert, COOLING, txDefaults, bushGap, hvGap, txOil, txZ, BUNDM, FILL, WATER, bundDepth, txDims, FW, FWTO, fwHParam, oilGeom, lvCable, hvCable, cableConn, boxUpTo, oilUnit, marshallingBox, bund, bushing, hvNeutral, isAuto, tertRow, ZP, lvNeutral, bundOut, massOf, WT } from './power.js';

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
    { k: 'L', label: 'Tank length', unit: 'm', min: 1, max: 20, step: 0.05, def: (c, P) => txDefaults(P.mva, P.hv).L, tip: 'Follows the rating, and is never so short that the HV bushings lose their phase to phase spacing.' },
    { k: 'W', label: 'Tank width', unit: 'm', min: 0.8, max: 8, step: 0.05, def: (c, P) => txDefaults(P.mva).W },
    { k: 'H', label: 'Tank height', unit: 'm', min: 0.8, max: 8, step: 0.05, def: (c, P) => txDefaults(P.mva).H },
    { k: 'hvS', label: 'HV bushing spacing', unit: 'm', min: 0.3, max: 6, step: 0.05, def: (c, P) => r2(Math.min(P.L / 2 - 0.9, hvGap(P.hv))), tip: 'Centre to centre of the HV bushings. The default keeps the phase to phase clearance N between their terminals.' },
    { k: 'lvS', label: 'LV bushing spacing', unit: 'm', min: 0.2, max: 4, step: 0.05, def: (c, P) => r2(Math.min(P.L / 2 - 0.7, Math.max(0.35 + P.lv / 140, bushGap(P.lv)))) },
    { k: 'hvTerm', label: 'HV connection', opts: [['bush', 'Open bushings'], ['cable', 'Cable connection']], def: () => 'bush', tip: '', tipOpts: {
      bush: 'outdoor air bushings (IEC 60137) taking a strung or tubular connection from the bay, its arresters beside them.',
      cable: 'the HV cables come up into the tank: a cable box to 52 kV, above that an oil-filled or plug-in cable connection per phase (EN 50299). The bay ends at a cable sealing end.' } },
    { k: 'lvTerm', label: 'LV connection', opts: [['auto', 'Cable up to 36 kV, else open bushings'], ['cable', 'Cable connection'], ['bush', 'Open bushings']], def: () => 'auto', tip: '', tipOpts: {
      auto: 'a distribution LV (11 to 33 kV) usually goes to its switchgear by cable, which also keeps the transformer road clear of live conductors; 66 kV and up is open.',
      cable: 'a cable box to 52 kV (EN 50180 bushings inside), its arresters on the tank; above that an oil-filled or plug-in cable connection per phase (EN 50299). The LV bay ends at a sealing end.',
      bush: 'outdoor air bushings taking a strung connection; the LV bay ends at its arresters and a landing gantry that carries the span over the road.' } },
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
    const cable = lvCable(P), hvc = hvCable(P);
    oilUnit(g, D, G);
    bund(g, D, G);
    // HV: open bushings on the +x side, horns facing out over the bay, or a cable connection on
    // the +x wall; the neutral beside them
    let hvBox = null;
    if (hvc) {
      hvBox = cableConn(g, P, G, 1, P.hv, P.hvS, false);
      term.hv = hvBox.term;
      term.hvCable = hvBox.entry;
    } else term.hv = [-1, 0, 1].map(i => bushing(g, W / 2 - 0.5, i * P.hvS, zc, P.hv, { mul: 1.12, dir: [1, 0] }));
    // (an autotransformer's neutral is brought out on a 36 kV bushing)
    if (hvNeutral(P.vector)) term.n = bushing(g, W / 2 - 0.45, -Math.min(L / 2 - 0.35, P.hvS + 0.75), zc, isAuto(P.vector) ? 36 : Math.min(P.hv * 0.3, 72.5), { mul: 0.7, dir: [1, 0] });
    const tr = tertRow(P);
    if (tr) term.tv = tr.xs.map(x => bushing(g, x, tr.y, zc, Math.max(12, P.tv * 1.5), { mul: 1.0, horns: false }));
    // LV: a cable connection on the -x wall with its cables down into a duct (its arresters on the
    // tank by an air box), or open bushings
    let lvc = null, lvBox = null;
    if (cable) {
      lvBox = cableConn(g, P, G, -1, P.lv, P.lvS, true);
      term.lv = lvBox.term;
      term.lvCable = lvBox.entry;
      lvc = lvBox.lvc;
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
      // (beside an HV cable box on the +x wall rather than behind it)
      const hx = W / 2 - 1.5, hy = hvBox && hvBox.air ? -Math.min(L / 2 - 0.45, hvBox.box + 0.5) : P.hvS / 2;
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
      foot: { x: W / 2 + Math.max(lvBox ? lvBox.ext : 0.6, hvBox ? hvBox.ext : 0.6), y: L / 2 + G.radD + 0.5 },
      bund: bundOut(D, G), mass: massOf(P.oil, false),
      cable: { lv: cable, lvc, hv: hvc }, consTop: G.consTop,
      route: { dir: [-1, 0], x: -(G.bx + WT), w: W + 0.6 },   // rolled out on its rails towards -x
    };
  },
});
