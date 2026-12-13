/* Buildings and secondary equipment: control and relay building, marshalling kiosks. */

import { Geo, insR, span, classOf, clearanceN, def, r2, interp, DS_CB, DS_DB, legR, pad, pedestal, support, cabinet, SUPPORT, SUPH, MAT } from './common.js';

def({
  type: 'bld', name: 'Control building', short: 'Control building', group: 'site', desig: 'B1', kind: 'item',
  params: [
    { k: 'L', label: 'Length', unit: 'm', min: 3, max: 120, step: 0.5, def: () => 24 },
    { k: 'W', label: 'Width', unit: 'm', min: 2, max: 60, step: 0.5, def: () => 10 },
    { k: 'H', label: 'Height', unit: 'm', min: 2.5, max: 20, step: 0.1, def: () => 4.5 },
    { k: 'label', label: 'Name on the drawing', text: true, def: () => 'Control and relay building' },
  ],
  build(P) {
    const g = new Geo(), L = P.L, W = P.W, H = P.H;
    g.box(0, 0, 0, L + 0.6, W + 0.6, 0.3, 'conc');
    g.box(0, 0, 0.3, L, W, H - 0.3, 'bld');
    g.box(0, 0, H, L + 0.4, W + 0.4, 0.25, 'roof');
    for (const x of [-L / 2 + 2, L / 2 - 2]) g.box(x, -W / 2 - 0.03, 0.3, 1.8, 0.08, 2.4, 'door');
    for (let x = -L / 2 + 4.5; x < L / 2 - 3.5; x += 3.5) g.box(x, -W / 2 - 0.02, 1.3, 1.4, 0.05, 1.1, 'glass');
    g.box(L / 4, W / 4, H + 0.25, 1.4, 1.0, 0.6, 'cab');
    return { prims: g.p, term: {} };
  },
});

def({
  type: 'kiosk', name: 'Marshalling kiosk', short: 'Kiosk', group: 'site', desig: 'K1', kind: 'item',
  params: [{ k: 'L', label: 'Width', unit: 'm', min: 0.4, max: 6, step: 0.05, def: () => 1.2 },
    { k: 'W', label: 'Depth', unit: 'm', min: 0.3, max: 3, step: 0.05, def: () => 0.6 },
    { k: 'H', label: 'Height', unit: 'm', min: 0.5, max: 3.5, step: 0.05, def: () => 1.9 }],
  build(P) { const g = new Geo(); g.box(0, 0, 0, P.L + 0.4, P.W + 0.4, 0.2, 'conc'); g.box(0, 0, 0.2, P.L, P.W, P.H, 'cab'); return { prims: g.p, term: {} }; },
});
