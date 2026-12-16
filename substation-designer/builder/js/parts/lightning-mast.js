/* Lightning mast (mast): one component of the library, in a file of its own (library.js gathers them).
   What it shares with the other structures is in structures.js. */

import { Detail, bolt, boltCircle } from './detail.js';
import { def, Geo, r2, riser } from './common.js';
import { tubularAt, climbing } from './structures.js';

/* ---- Lightning mast ------------------------------------------------------------------------ */
def({
  type: 'mast', name: 'Lightning mast', short: 'Lightning mast', group: 'site', desig: 'LM1', kind: 'item',
  // What a drag on its handles may size or turn (grips.js)
  grips: { z: { k: 'h' } },
  params: [{ k: 'h', label: 'Height', unit: 'm', min: 5, max: 60, step: 0.5, def: c => Math.round((c.spanZ || 12) + 10) },
    { k: 'finial', label: 'Air terminal length', unit: 'm', min: 0.5, max: 3, step: 0.05, def: (c, P) => r2(Math.min(3, Math.max(1.5, 0.09 * P.h))), tip: 'Included in the overall mast height. The shielding study uses the tip elevation.' },
    { k: 'style', label: 'Structure', opts: [['lattice', 'Lattice steel'], ['tubular', 'Tubular steel']], def: c => tubularAt(c.Um || 145) ? 'tubular' : 'lattice' }],
  /* The mast stands on a concrete pier. The tubular mast's round base flange is held by a ring
     of holding-down bolts, 8 to 20 m and 12 above (an 18 m monopole takes 10 × M30); it is two
     tapered sections (a slip joint between them). The lattice mast is a tapered square tower,
     K braced, with a cap plate, each leg on its own anchor bolts. Step bolts and a fall-arrest
     rail go up one side from 2.7 m, above an anti-climb guard. Both end in a finial, a tapered air terminal with
     a ball tip about a tenth of the height long. The finial's tip is the height the protective
     angle or rolling sphere is struck from. */
  build(P) {
    const g = new Geo(), h = P.h;
    const fin = P.finial, detail = new Detail(g);
    g.box(0, 0, 0, 2.2, 2.2, 0.3, 'conc');
    const zb = 0.3, zt = Math.max(zb + 1, h - fin);
    if (P.style === 'tubular') {
      const rb = r2(Math.min(0.45, 0.15 + 0.009 * h)), zm = zb + 0.05 + (zt - zb) * 0.5, rm = rb * 0.68;
      const nb = h > 20 ? 12 : 8, Rf = rb + 0.2;
      g.cyl(0, 0, zb, Rf + 0.06, 0.05, 'steel');
      for (let i = 0; i < nb; i++) { const a = (i + 0.5) * 2 * Math.PI / nb; g.cyl(Math.cos(a) * Rf, Math.sin(a) * Rf, zb + 0.05, 0.022, 0.08, 'galv'); }
      g.cyl(0, 0, zb + 0.05, rb, zm - zb - 0.05, 'galv', rm);
      g.cyl(0, 0, zm, rm * 1.04, zt - zm, 'galv', Math.max(0.07, rb * 0.3));
      for (const z of [zm - 0.04, zm + 0.01]) detail.cyl(0, 0, z, rm + 0.1, 0.05, 'steel');
      boltCircle(g, [0, 0, zm + 0.06], rm + 0.055, nb, [0, 0, 1], 0.023);
      boltCircle(g, [0, 0, zb + 0.05], Rf, nb, [0, 0, 1], 0.036);
      for (let i = 0; i < nb; i++) {
        const a = 2 * Math.PI * i / nb;
        detail.cylAx([(rb + 0.15) * Math.cos(a), (rb + 0.15) * Math.sin(a), zb + 0.065],
          [(rb - 0.01) * Math.cos(a), (rb - 0.01) * Math.sin(a), zb + 0.35], 0.026, 'galv');
      }
      climbing(g, 0, 0, 2 * rb, 2 * rb, zb, zt);
    } else {
      const wb = r2(Math.min(2.0, Math.max(1.0, h / 12))), wt = 0.4;
      g.box(0, 0, zb, wb + 0.3, wb + 0.3, 0.04, 'steel');
      g.lat([0, 0, zb + 0.04], [0, 0, zt], wb, 'galv', { w2: wt, br: 'k' });
      g.box(0, 0, zt, wt + 0.1, wt + 0.1, 0.04, 'steel');
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const d of [-0.07, 0.07]) g.cyl(sx * wb / 2 + d, sy * wb / 2, zb + 0.04, 0.018, 0.07, 'galv');
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
        // Splice plates follow the taper of each leg.
        for (let z = zb + 4; z < zt - 0.5; z += 4) {
          const w = wb + (wt - wb) * (z - zb - 0.04) / (zt - zb - 0.04);
          detail.box(sx * w / 2, sy * w / 2, z - 0.18, 0.125, 0.085, 0.36, 'steel');
          for (const dz of [-0.11, 0.11]) bolt(g, [sx * w / 2, sy * (w / 2 + 0.043), z + dz], [0, sy, 0], 0.02);
        }
      }
      climbing(g, 0, 0, wb, wb, zb, zt);
    }
    for (const s of [-1, 1]) {
      riser(g, s * 1.11, 0, zb + 0.1, s);
      g.tube([[s * 1.11, 0, zb + 0.07], [s, 0, zb + 0.025], [s * 0.25, 0, zb + 0.025]], 0.012, 'cu');
    }
    detail.cyl(0, 0, zt, 0.075, 0.075, 'steel');
    detail.cyl(0, 0, zt + 0.075, 0.056, 0.055, 'brass').hex = true;
    g.cyl(0, 0, zt, 0.05, h - zt - 0.04, 'galv', 0.012);
    g.sph(0, 0, h - 0.035, 0.035, 'galv');
    return { prims: g.p, term: {}, mast: h };
  },
});
