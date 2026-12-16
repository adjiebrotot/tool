/* Auxiliary transformer (aux): one component of the library, in a file of its own (library.js gathers them).
   What it shares with the other transformers, reactors, capacitor banks and fire walls is in power.js. */

import { roundedRun } from '../geo.js';
import { Detail, hatch, bolt, dial, gland } from './detail.js';
import { def, Geo, classOf, r2 } from './common.js';
import { bushing } from './power.js';

/* ---- Auxiliary (station service) transformer -------------------------------------------------- */
def({
  type: 'aux', name: 'Auxiliary transformer', short: 'Aux transformer', group: 'tx', desig: 'AT1', kind: 'item',
  // What a drag on its handles may size or turn (grips.js)
  grips: { rot: true },
  params: [{ k: 'kva', label: 'Rating', unit: 'kVA', min: 10, max: 5000, step: 10, def: () => 500 },
    { k: 'hv', label: 'HV winding', unit: 'kV', min: 1, max: 66, step: 0.1, def: () => 33 },
    { k: 'mount', label: 'Mounting', opts: [['pad', 'On a plinth'], ['pole', 'On a pole']], def: () => 'pad', tip: 'A pole mount suits up to about 500 kVA: drop-out fuses on the cross-arm, a surge arrester from each HV bushing to earth.' },
    { k: 'hvTerm', label: 'HV connection', opts: [['cable', 'Cable box (dead front)'], ['bush', 'Open bushings']], def: () => 'cable', when: P => P.mount !== 'pole', tip: 'On a plinth the HV bushings stand under 2.4 m, within reach. A cable box keeps them dead front; open bushings need a fence round the unit.' }],
  build(P) {
    const g = new Geo(), s = Math.pow(P.kva / 500, 0.2);
    if (P.mount === 'pole') {
      // Concrete pole, cross-arm with drop-out fuses and arresters, the transformer on a hanger
      const hp = Math.max(9, 7 + classOf(P.hv).ins * 2), za = hp - 0.6, zt = Math.max(4.2, za - 3.2), w = 0.75 * s;
      g.box(0, 0, -1.5, 0.9, 0.9, 1.5, 'conc');
      g.cyl(0, 0, 0, 0.17, hp, 'conc', 0.11);
      g.box(0, 0, za, 0.12, 2.4, 0.12, 'steel');
      const d = new Detail(g);
      // Braced platform with clamping bands around the pole.
      for (const sy of [-1, 1]) {
        d.cylAx([0, sy * 0.08, zt - 0.65], [0.35 + w * 0.8, sy * 0.08, zt - 0.1], 0.035, 'steel');
        d.box(0.14, sy * 0.08, zt - 0.1, 0.5, 0.06, 0.1, 'galv');
      }
      for (const h of [zt - 0.69, zt - 0.1, za]) d.cyl(0, 0, h, 0.162, 0.08, 'steelw');
      d.box(0.35 + w / 2, 0, zt + s, w + 0.06, 0.9 * s + 0.06, 0.024, 'galv');
      const hv = [], xbu = 0.35 + w * 0.7, zbu = zt + s, xa = 0.35 + w + 0.2;
      for (const y of [-0.9, 0, 0.9]) {
        g.ins(0, y, za + 0.12, 0.35, 0.07, 0.035);
        hv.push([0, y, za + 0.6]);
        d.cyl(0, y, za + 0.47, 0.023, 0.13, 'alu');
        d.box(0, y, za + 0.56, 0.105, 0.064, 0.04, 'galv');
        d.insAx([0, y, za], [0.15, y, za - 0.1], 0.053, 0.024);
        d.tube([[0, y, za + 0.57], [0.2, y, za + 0.38], [0.15, y, za - 0.1]], 0.012, 'cu');
        g.cylAx([0.15, y, za - 0.1], [0.3, y, za - 0.7], 0.03, 'porc');      // drop-out fuse
        g.box(0.3, y, za - 0.78, 0.08, 0.08, 0.1, 'steel');                  // its lower contact
      }
      g.box(0.35 + w / 2, 0, zt - 0.1, w + 0.2, 0.25, 0.1, 'steel');
      g.box(0.35 + w / 2, 0, zt, w, 0.9 * s, 1.0 * s, 'tank');
      for (const sg of [-1, 1]) for (let f = 0; f < 6; f++) g.box(0.43 + f * (w - 0.16) / 5, sg * (0.45 * s + 0.1), zt + 0.1, 0.02, 0.2, 0.8 * s, 'rad');
      // HV bushings, each with its surge arrester beside it, phase to earth: the line terminal to the
      // bushing, the bottom terminal by a short straight lead to an earth bar and down the pole
      g.box(xa - 0.05, 0, zbu - 0.25, 0.3, 0.75, 0.06, 'steel');           // arrester bracket off the tank
      for (const y of [-0.25, 0, 0.25]) {
        g.ins(xbu, y, zbu, 0.25, 0.05, 0.025);
        g.tube([[0.3, y * 3.6, za - 0.8], [xbu, y, zbu + 0.25]], 0.01, 'cond');
        g.ins(xa, y, zbu - 0.19, 0.38, 0.05, 0.03, 'poly');
        g.tube([[xa, y, zbu + 0.19], [xbu + 0.03, y, zbu + 0.24]], 0.008, 'cond');
      }
      g.box(xa - 0.12, 0, zbu - 0.32, 0.04, 0.7, 0.04, 'cu');               // earth bar
      g.tube([[xa - 0.12, -0.35, zbu - 0.3], [0.35 + w + 0.02, -0.4, zt - 0.2], [0.2, -0.3, zt - 0.4], [0.2, -0.3, -0.5]], 0.008, 'cu');
      g.tube(roundedRun([[0.35 + w * 0.2, 0, zt], [0.2, 0, zt - 0.5], [0.2, 0, -0.6]], 0.24), 0.03, 'cable');
      return { prims: g.p, term: { hv }, foot: { x: 0.75 + w, y: 1.3 } };
    }
    // On a plinth: hermetic corrugated tank, HV bushings on one side, an LV cable box on the other
    g.box(0, 0, 0, 2.4 * s, 2.0 * s, 0.3, 'conc');
    g.box(0, 0, 0.3, 1.6 * s, 1.1 * s, 0.1, 'steel');
    g.box(0, 0, 0.4, 1.6 * s, 1.1 * s, 1.4 * s, 'tank');
    g.box(0, 0, 0.4 + 1.4 * s, 1.7 * s, 1.2 * s, 0.06, 'tank');
    for (const sg of [-1, 1]) for (let f = 0; f < 9; f++) g.box(-0.7 * s + f * 1.4 * s / 8, sg * (0.55 * s + 0.12), 0.5, 0.02, 0.24, 1.15 * s, 'rad');
    const zc = 0.46 + 1.4 * s;
    if (P.kva >= 630) { g.cylAx([-0.2 * s, 0, zc + 0.5], [-0.2 * s + 0.7, 0, zc + 0.5], 0.12, 'tank'); g.tube([[-0.2 * s + 0.35, 0, zc + 0.5], [-0.2 * s + 0.35, 0, zc + 0.06]], 0.02, 'tank'); }
    let hv, hvCable;
    if (P.hvTerm === 'bush') hv = [-1, 0, 1].map(i => bushing(g, 0.5 * s, i * 0.32 * s, zc, P.hv, { mul: 1.2, turret: 0.05, horns: false }));
    else {
      // Dead-front HV cable box on the +x side: the cables come up from a duct into its gland plate
      const xb = 0.8 * s + 0.2, z0 = 0.45, hb = Math.max(0.7, 1.2 * s), wy = Math.max(0.9, 1.0 * s);
      g.box(xb, 0, z0, 0.4, wy, hb, 'cab');
      hatch(g, [xb + 0.2, 0, z0 + 0.04], [1, 0, 0], wy - 0.08, hb - 0.08);
      g.box(xb, 0, z0 + hb, 0.46, wy + 0.06, 0.04, 'cab');
      hv = [-1, 0, 1].map(i => [xb, i * wy * 0.3, r2(z0 + hb * 0.7)]);
      hvCable = [-1, 0, 1].map(i => [xb, i * wy * 0.3, z0]);
      g.box(xb, 0, z0 - 0.015, 0.36, wy - 0.04, 0.015, 'steel');
      for (const t of hvCable) g.cyl(t[0], t[1], z0 - 0.08, 0.035, 0.065, 'brass', 0.055);
      for (const t of hvCable) g.tube(roundedRun([[t[0], t[1], z0], [t[0], t[1], 0.3], [t[0] + 0.3, t[1], -0.6]], 0.24), 0.025, 'cable');
    }
    const d = new Detail(g);
    for (const i of [-1, 0, 1, 2]) {
      const y = (i - 0.5) * 0.18;
      g.cyl(-0.5 * s, y, zc, 0.04, 0.22, 'porc').only2d = true;
      d.ins(-0.5 * s, y, zc, 0.18, 0.054, 0.03);
      d.cyl(-0.5 * s, y, zc + 0.18, 0.019, 0.04, 'brass');
    }
    for (const sx of [-1, 1]) for (let i = -3; i <= 3; i++) bolt(g, [i * 0.25 * s, sx * 0.565 * s, zc]);
    hatch(g, [-0.95 * s - 0.175, 0, 0.4 + 0.54 * s], [-1, 0, 0], 0.72 * s, 0.62 * s);
    gland(g, -0.95 * s, 0, 0.4 + 0.5 * s, 0.03);
    if (P.kva >= 630) dial(g, [-0.2 * s, 0, zc + 0.5], [-1, 0, 0], 0.07);
    g.box(-0.95 * s, 0, 0.4 + 0.5 * s, 0.35, 0.8 * s, 0.7 * s, 'cab');
    g.tube(roundedRun([[-0.95 * s, 0, 0.4 + 0.5 * s], [-0.95 * s, 0, 0.3], [-0.95 * s - 0.3, 0, -0.6]], 0.24), 0.03, 'cable');
    const term = { hv, lv: [[-0.95 * s, 0, 0.4 + 0.85 * s]] };
    if (hvCable) term.hvCable = hvCable;
    return { prims: g.p, term, foot: { x: 1.2 * s + 0.1, y: 1.0 * s } };
  },
});
