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
    { k: 'c', label: 'Cover to the ducts', unit: 'm', min: 0.3, max: 2, step: 0.05, def: () => 0.75, tip: 'Finished ground level to the top of the upper ducts. HV cables want at least 0.75 m of cover (TransGrid), more under a heavy haul road.' }],
  build(P) {
    const g = new Geo(), L = P.L, n = Math.max(1, Math.round(P.n)), d = P.d, r = d / 2;
    const rows = n > 3 ? 2 : 1, per = Math.ceil(n / rows), pitch = d + 0.06;
    const bw = per * pitch + 0.15, bh = rows * pitch + 0.15, zt = -P.c + 0.075;
    g.box(0, 0, zt - bh, L, bw, bh, 'trench');
    let k = 0;
    for (let i = 0; i < rows; i++) for (let j = 0; j < per && k < n; j++, k++) {
      const y = -bw / 2 + 0.075 + pitch * (j + 0.5), z = zt - 0.075 - pitch * (i + 0.5);
      g.cylAx([-L / 2, y, z], [L / 2, y, z], r, 'duct');
    }
    // On the plan: the duct bank as hidden lines over whatever crosses it
    const m = g.box(0, 0, KERB_UP + 0.01, L, bw, 0.001, 'hid'); m.only2d = true;
    return { prims: g.p, term: {}, nolabel: true, foot: { x: L / 2, y: bw / 2 } };
  },
});
