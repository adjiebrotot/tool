/* Duct crossing (duct): one component of the library, in a file of its own (library.js gathers them).
   What it shares with the other civil works is in civil.js. */

import { def, Geo } from './common.js';
import { KERB_UP } from './civil.js';

def({
  type: 'duct', name: 'Duct crossing', short: 'Duct crossing', group: 'site', desig: 'DC1', kind: 'item',
  // What a drag on its handles may size or turn (grips.js)
  grips: { x: 'L', rot: true },
  params: [{ k: 'L', label: 'Length', unit: 'm', min: 1, max: 60, step: 0.5, def: () => 8 },
    { k: 'n', label: 'Ducts', unit: '', min: 1, max: 24, step: 1, def: () => 4 },
    { k: 'd', label: 'Duct diameter', unit: 'm', min: 0.05, max: 0.3, step: 0.01, def: () => 0.15 },
    { k: 'gap', label: 'Clear gap', unit: 'm', min: 0.03, max: 0.3, step: 0.01, def: () => 0.06, tip: 'Space between the outer faces of adjacent ducts in both directions.' },
    { k: 'c', label: 'Cover to the ducts', unit: 'm', min: 0.3, max: 2, step: 0.05, def: () => 0.75, tip: 'Finished ground level to the top of the upper ducts. HV cables want at least 0.75 m of cover (TransGrid), more under a heavy haul road.' }],
  build(P) {
    const g = new Geo(), L = P.L, n = Math.max(1, Math.round(P.n)), d = P.d, r = d / 2;
    const rows = n > 3 ? 2 : 1, per = Math.ceil(n / rows), pitch = d + P.gap;
    const surround = 0.075;
    const bw = (per - 1) * pitch + d + 2 * surround, bh = (rows - 1) * pitch + d + 2 * surround;
    const zt = -P.c + surround;
    const bank = g.box(0, 0, zt - bh, L, bw, bh, 'trench');
    bank.bores = [];
    let k = 0;
    for (let i = 0; i < rows; i++) for (let j = 0; j < per && k < n; j++, k++) {
      const count = Math.min(per, n - i * per);
      const y = (j - (count - 1) / 2) * pitch, z = -P.c - r - pitch * i;
      g.cylAx([-L / 2, y, z], [L / 2, y, z], r, 'duct').bore = r * 0.9;
      bank.bores.push([y, z - bank.c[2], r]);
    }
    // On the plan: the duct bank as hidden lines over whatever crosses it
    const m = g.box(0, 0, KERB_UP + 0.01, L, bw, 0.001, 'hid'); m.only2d = true;
    return { prims: g.p, term: {}, nolabel: true, foot: { x: L / 2, y: bw / 2 } };
  },
});
