/* Neutral earthing resistor (ner): one component of the library, in a file of its own (library.js gathers them).
   What it shares with the other transformers, reactors, capacitor banks and fire walls is in power.js. */

import { roundedRun } from '../geo.js';
import { Detail, hatch, gland, bolt, placard } from './detail.js';
import { def, Geo, anchors } from './common.js';
import { nerCable, bushing } from './power.js';

def({
  type: 'ner', name: 'Neutral earthing resistor', short: 'Earthing resistor', group: 'tx', desig: 'NER1', kind: 'item',
  // What a drag on its handles may size or turn (grips.js)
  grips: { rot: true },
  params: [{ k: 'ohm', label: 'Resistance', unit: 'Ω', min: 0.1, max: 1000, step: 0.1, def: () => 20 },
    { k: 'un', label: 'System voltage', unit: 'kV', min: 0.4, max: 132, step: 0.1, def: () => 33, tip: 'Of the winding whose neutral it earths. Sets the entry bushing or cable box.' },
    { k: 'entry', label: 'Neutral entry', opts: [['auto', 'Cable box up to 11 kV, else a bushing'], ['cable', 'Cable box'], ['bush', 'Bushing on the roof']], def: () => 'auto', tip: '', tipOpts: {
      auto: 'up to 11 kV the neutral usually comes by cable, so a cable box; above it a bushing on the roof.',
      cable: 'a single-core cable comes in from below, its CT slipped over the cable under the box.',
      bush: 'its earthed flange at least 2.9 m up (ENWL ES350).' } }],
  build(P) {
    /* The elements stand on ceramic insulators inside a ventilated stainless steel enclosure; the
       enclosure is earthed (two studs at opposite corners) and stands on galvanised steel legs over
       a concrete pad, so nothing at ground level is live. The neutral comes in through a bushing on
       the roof under a rain hood (its flange at least 2.9 m up), or by cable into a cable box on the
       side with a slip-over CT on the cable under it. The earth side leaves by a copper bar through
       a window CT to the earth terminal, then down to the grid. */
    const g = new Geo(), cable = nerCable(P), z0 = 1.3;
    g.box(0, 0, 0, 2.4, 2.0, 0.15, 'conc');
    for (const x of [-0.75, 0.75]) for (const y of [-0.55, 0.55]) {
      g.box(x, y, 0.15, 0.22, 0.22, 0.02, 'steel');                     // base plate, anchor bolts
      anchors(g, x, y, 0.17, 0.22);
      g.box(x, y, 0.17, 0.1, 0.1, z0 - 0.47, 'galv');                  // stand leg
    }
    for (const x of [-0.75, 0.75]) g.box(x, 0, z0 - 0.3, 0.08, 1.2, 0.08, 'galv');
    for (const y of [-0.55, 0.55]) g.box(0, y, z0 - 0.3, 1.6, 0.08, 0.08, 'galv');
    g.box(0, 0, z0 - 0.22, 1.9, 1.4, 0.1, 'galv');                    // base plate under the box
    g.box(0, 0, z0 - 0.12, 1.8, 1.3, 1.5, 'alu');                     // stainless steel enclosure
    const d = new Detail(g);
    for (const s of [-1, 1]) {
      d.box(0, s * 0.652, z0 + 0.1, 1.45, 0.012, 1.17, 'steelw');
      for (const x of [-0.75, 0, 0.75]) {
        d.box(x, s * 0.68, z0 + 0.04, 0.05, 0.064, 1.29, 'galv');
        for (const dz of [0.09, 0.65, 1.28]) bolt(g, [x, s * 0.712, z0 + dz], [0, s, 0]);
      }
      for (let i = 0; i < 6; i++) d.box(0, s * 0.684, z0 + 0.22 + i * 0.2, 1.46, 0.047, 0.022, 'alu');
      d.cylAx([-0.75, s * 0.55, z0 - 0.32], [0.75, s * 0.55, 0.21], 0.019, 'steel');
    }
    hatch(g, [-0.9, 0, z0 + 0.02], [-1, 0, 0], 1.1, 1.25);
    for (let i = 0; i < 6; i++) for (const sg of [-1, 1]) g.box(0, sg * 0.66, z0 + 0.15 + i * 0.2, 1.4, 0.03, 0.09, 'steel');   // louvres
    g.box(0, 0, z0 + 1.38, 1.9, 1.4, 0.07, 'alu');                    // roof with an overhang
    // Earthing studs at two opposite corners, copper leads to the grid
    for (const [sx, sy] of [[1, 1], [-1, -1]]) {
      g.box(sx * 0.92, sy * 0.6, z0 - 0.05, 0.06, 0.06, 0.08, 'brass');
      g.tube([[sx * 0.95, sy * 0.6, z0 - 0.01], [sx * 0.95, sy * 0.6, 0.2], [sx * 1.15, sy * 0.85, -0.4]], 0.01, 'cu').earthTail = true;
    }
    let t;
    if (cable) {
      // Cable box on the +x side, its gland plate 0.6 m up or more, the cable up from a duct with
      // the slip-over CTs round it under the box
      const xb = 0.9 + 0.2, zb = Math.max(0.6, z0 - 0.1);
      g.box(xb, 0, zb, 0.4, 0.5, 0.6, 'cab');
      hatch(g, [xb + 0.2, 0, zb + 0.03], [1, 0, 0], 0.44, 0.54);
      gland(g, xb, 0, zb - 0.04, 0.03);
      g.box(xb, 0, zb - 0.04, 0.36, 0.46, 0.04, 'steel');               // gland plate
      g.tube(roundedRun([[xb, 0, zb - 0.04], [xb, 0, 0.3], [xb + 0.3, 0, -0.2], [xb + 0.3, 0, -0.9]], 0.24), 0.03, 'cable');
      g.cyl(xb, 0, zb - 0.45, 0.1, 0.25, 'tank');                       // slip-over CT on the cable
      g.box(xb + 0.3, 0, -0.9, 0.5, 0.5, 0.75, 'trench');               // duct entry
      t = [xb, 0, zb + 0.3];
    } else {
      g.box(0.5, 0, z0 + 1.45, 0.7, 0.5, 0.18, 'alu');                  // rain hood over the entry
      t = bushing(g, 0.5, 0, z0 + 1.63, Math.max(12, P.un * 1.33), { mul: 0.6, turret: 0.1, horns: false });
    }
    // Earth side: bar down the stand through a window CT to the earth terminal
    g.box(-0.6, 0.62, z0 + 0.5, 0.2, 0.1, 0.12, 'cu');
    g.tube([[-0.6, 0.67, z0 + 0.5], [-0.95, 0.67, z0 + 0.5], [-0.95, 0.67, 0.45]], 0.015, 'cu');
    g.cyl(-0.95, 0.67, 0.85, 0.12, 0.3, 'tank');                      // window CT round the bar
    g.box(-0.97, 0.67, 0.3, 0.14, 0.04, 0.14, 'brass');               // earth terminal
    g.tube([[-0.95, 0.67, 0.45], [-0.95, 1.0, 0.2], [-0.95, 1.0, -0.4]], 0.012, 'cu').earthTail = true;
    g.box(0, -0.69, z0 + 1.0, 0.3, 0.03, 0.2, 'sign').only2d = true;
    d.box(0, -0.72, z0 + 1, 0.3, 0.02, 0.2, 'sign');
    placard(g, [0, -0.731, z0 + 1.1], [0, -1, 0], 0.3, 0.2, 'voltageSign');
    return { prims: g.p, term: { n: t }, entry: cable ? [1.4, 0, -0.9] : t, foot: { x: cable ? 1.5 : 1.2, y: 1.1 } };
  },
});
