/* Fire wall (fw): one component of the library, in a file of its own (library.js gathers them).
   What it shares with the other transformers, reactors, capacitor banks and fire walls is in power.js. */

import { Detail } from './detail.js';
import { def, Geo } from './common.js';

/* ---- Fire wall (free standing) --------------------------------------------------------------- */
def({
  type: 'fw', name: 'Fire wall', short: 'Fire wall', group: 'site', desig: 'FW1', kind: 'item',
  // What a drag on its handles may size or turn (grips.js)
  grips: { x: 'L', y: 'T', z: { k: 'H' }, rot: true },
  params: [{ k: 'L', label: 'Length', unit: 'm', min: 1, max: 40, step: 0.1, def: () => 10, tip: 'As long as the bund it screens: a 60 MVA unit\'s bund is about 13 m long and 7 m wide.' },
    { k: 'panelSpan', label: 'Maximum panel span', unit: 'm', min: 1, max: 8, step: 0.1, def: () => 5, tip: 'Maximum distance between column centres. Equal bays fit the wall length.' },
    { k: 'T', label: 'Thickness', unit: 'm', min: 0.1, max: 1, step: 0.05, def: () => 0.3 },
    { k: 'H', label: 'Height', unit: 'm', min: 1, max: 20, step: 0.1, def: () => 7, tip: 'IEC 61936-1 asks for a wall as long as the bund it screens and as high as the conservator top, or the tank top where there is none.' }],
  build(P) {
    // Reinforced concrete panels between columns on a stepped strip footing, with a projecting cap
    // and a visible joint (a 20 mm gap, filled with fire sealant) between panels. Panels of about
    // 5 m; a column at every joint. IEC 61936-1 clause 8.7.2.1: as long as the oil sump it
    // screens, as high as the conservator top (or the tank top where there is no conservator).
    const g = new Geo();
    g.box(0, 0, -0.9, P.L + 0.8, P.T + 0.8, 0.3, 'conc');
    g.box(0, 0, -0.6, P.L + 0.4, P.T + 0.4, 0.45, 'conc');
    const n = Math.max(1, Math.ceil((P.L - 0.4) / P.panelSpan)), pw = (P.L - 0.4) / n;
    const detail = new Detail(g);
    for (let i = 0; i < n; i++) {
      const x = -P.L / 2 + 0.2 + (i + 0.5) * pw;
      // Sealed horizontal joints and recessed shutter tie plugs on both faces.
      const courses = Math.ceil(P.H / 1.5);
      for (const s of [-1, 1]) for (let j = 0; j < courses; j++) {
        const z = j * P.H / courses, y = s * P.T / 2;
        if (j) detail.box(x, y, z - 0.01, pw - 0.54, 0.006, 0.02, 'steelw');
        if (pw > 1) for (const end of [-1, 1]) {
          const u = x + end * (pw / 2 - 0.46);
          detail.cylAx([u, y, z + 0.23], [u, y + s * 0.004, z + 0.23], 0.037, 'trench');
        }
      }
      g.box(x, 0, -0.15, pw - 0.54, P.T, P.H, 'wall');
      for (const s of [-1, 1]) g.box(x + s * (pw / 2 - 0.26), 0, -0.15, 0.02, P.T - 0.02, P.H, 'conc');
    }
    for (let i = 0; i <= n; i++) g.box(-P.L / 2 + 0.2 + i * pw, 0, -0.15, 0.5, P.T + 0.16, P.H, 'wall');
    g.box(0, 0, P.H - 0.15, P.L + 0.2, P.T + 0.2, 0.1, 'conc');
    g.box(0, 0, P.H - 0.05, P.L + 0.3, P.T + 0.3, 0.05, 'conc');
    return { prims: g.p, term: {}, foot: { x: P.L / 2, y: P.T / 2 } };
  },
});
