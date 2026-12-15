/* Shunt reactor (reactor): one component of the library, in a file of its own (library.js gathers them).
   What it shares with the other transformers, reactors, capacitor banks and fire walls is in power.js. */

import { def, Geo } from './common.js';
import { reactorOil, BUNDM, FILL, WATER, bundDepth, reDims, FW, FWTO, fwHParam, oilGeom, oilUnit, bund, reS, bushing, bundOut, massOf, WT } from './power.js';

def({
  type: 'reactor', name: 'Shunt reactor', short: 'Shunt reactor', group: 'tx', desig: 'R1', kind: 'item',
  // What a drag on its handles may size or turn (grips.js)
  grips: { rot: true },
  params: [
    { k: 'mvar', label: 'Rating', unit: 'Mvar', min: 1, max: 500, step: 1, def: () => 50 },
    { k: 'hv', label: 'Voltage', unit: 'kV', min: 6, max: 800, step: 1, def: c => c.kv || 275 },
    { k: 'oil', label: 'Oil volume', unit: 'L', min: 0, max: 200000, step: 100, def: (c, P) => reactorOil(P.mvar), tip: 'About 60000 L for a 120 Mvar 420 kV reactor. Sets the fire separation G and the bund.' },
    BUNDM, FILL, WATER,
    { k: 'bundD', label: 'Bund depth', unit: 'm', min: 0, max: 4, step: 0.05, def: (c, P) => bundDepth(reDims(P)), tip: 'Depth of the pit from ground. The default holds 110% of the oil and the water allowance in its open space, and is at least 0.9 m.' },
    FW, FWTO, fwHParam(reDims),
  ],
  build(P) {
    // A gapped-core reactor: the same tank, radiators, conservator and bund as a transformer,
    // three HV bushings and a neutral bushing, no tap changer.
    const g = new Geo(), D = reDims(P), G = oilGeom(D), { L, W } = D, zc = G.zc;
    oilUnit(g, D, G);
    bund(g, D, G);
    const s = reS(P, D);
    const hv = [-1, 0, 1].map(i => bushing(g, W / 2 - 0.55, i * s, zc, P.hv, { mul: 1.12, dir: [1, 0] }));
    const n = bushing(g, W / 2 - 0.5, -Math.min(L / 2 - 0.35, s + 0.8), zc, Math.min(P.hv * 0.3, 72.5), { mul: 0.7, dir: [1, 0] });
    g.box(-W / 2 - 0.3, -(L / 2 - 0.6), G.zb + 0.5, 0.45, 0.9, 1.45, 'cab');
    return {
      prims: g.p, term: { hv, n }, lowZ: Math.min(...hv.map(t => t[2])) - 0.3, foot: { x: W / 2 + 0.6, y: L / 2 + G.radD + 0.5 },
      bund: bundOut(D, G), mass: massOf(P.oil, true), consTop: G.consTop,
      route: { dir: [-1, 0], x: -(G.bx + WT), w: W + 0.6 },
    };
  },
});
