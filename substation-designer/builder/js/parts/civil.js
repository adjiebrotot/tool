/* Civil works: roads and cable trenches. */

import { Geo, insR, span, classOf, clearanceN, def, r2, interp, DS_CB, DS_DB, legR, pad, pedestal, support, cabinet, SUPPORT, SUPH, MAT } from './common.js';

def({
  type: 'trench', name: 'Cable trench', short: 'Cable trench', group: 'site', desig: 'W1', kind: 'item',
  params: [{ k: 'L', label: 'Length', unit: 'm', min: 1, max: 400, step: 0.5, def: () => 20 },
    { k: 'W', label: 'Width', unit: 'm', min: 0.3, max: 3, step: 0.05, def: () => 0.9 }],
  build(P) { const g = new Geo(); g.box(0, 0, -0.02, P.L, P.W, 0.1, 'trench'); return { prims: g.p, term: {} }; },
});

def({
  type: 'road', name: 'Road', short: 'Road', group: 'site', desig: 'RD1', kind: 'item',
  params: [{ k: 'L', label: 'Length', unit: 'm', min: 2, max: 600, step: 0.5, def: () => 30 },
    { k: 'W', label: 'Width', unit: 'm', min: 2, max: 15, step: 0.1, def: () => 4.5 }],
  build(P) { const g = new Geo(); g.box(0, 0, -0.01, P.L, P.W, 0.06, 'road'); return { prims: g.p, term: {} }; },
});
