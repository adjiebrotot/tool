/* Surge arrester (sa): one component of the library, in a file of its own (library.js gathers them).
   What it shares with the other arresters, line traps, post insulators and sealing ends is in line.js. */

import { Detail, dial, gland, stays } from './detail.js';
import { def, SUPH, r2, interp, SUPPORT, Geo, support, pad } from './common.js';
import { saUr, SA_H, base, tri, flange, tpad } from './line.js';

def({
  type: 'sa', name: 'Surge arrester', short: 'Surge arrester', group: 'protect', desig: 'F1', role: 'shunt', kind: 'bay',
  params: [SUPH,
    { k: 'Ur', label: 'Rated voltage Ur', unit: 'kV', min: 10, max: 700, step: 1, def: c => saUr(c), tip: 'About 0.8 Um with a solidly earthed neutral. Earthed through a resistor or reactor, at least 0.97 Um if faults clear within 10 s, 1.24 Um if slower.' },
    { k: 'cls', label: 'Class', opts: [['SL', 'Station, SL'], ['SM', 'Station, SM'], ['SH', 'Station, SH']], def: c => c.Um <= 72.5 ? 'SL' : c.Um <= 245 ? 'SM' : 'SH', tip: 'IEC 60099-4 station class, by thermal energy and charge transfer: SL low, SM medium (10 kA), SH high (20 kA, for long lines, cable ends, high Um).' },
    { k: 'h', label: 'Arrester height', unit: 'm', min: 0.3, max: 9, step: 0.05, def: (c, P) => r2(interp(SA_H, c.Um)[0] * (P.Ur || saUr(c)) / saUr(c)), tip: 'Housing height. Grows with the rated voltage Ur the arrester is chosen for.' },
    { k: 'units', label: 'Stacked units', min: 1, max: 6, step: 1, def: (c, P) => Math.max(1, Math.ceil(P.h / 1.7)), tip: 'Metal-oxide units stack in series, each about 1.7 m at most, flanged end to end.' },
    { k: 'support', label: SUPPORT.label, opts: SUPPORT.opts, def: c => c.Um <= 170 ? 'common' : 'individual' },
    { k: 'mat', label: 'Housing', opts: [['poly', 'Composite (silicone)'], ['porc', 'Porcelain']], def: () => 'poly' }],
  len: () => 1.0,
  build(P, ctx) {
    const g = new Geo(), c = ctx.c, z0 = P.supH, term = [], n = Math.max(1, Math.round(P.units));
    support(g, ctx, P, [0], z0);
    // Housing: a composite one is slimmer than porcelain (shed radius r, core rc)
    const uh = P.h / n, kp = P.mat === 'porc' ? 1.3 : 1, r = (0.075 + 0.00013 * c.Um) * kp, rc = r * 0.55, Rf = r * 0.85;
    // The surge counter where it can be read and reached from the ground (eye height, 1.5 m)
    const zc = Math.min(1.5, z0 - 0.6), xc = 0.3, bd = z0 > 4 ? 0.35 : 0.25;
    ctx.ph.forEach((y, k) => {
      // Insulating base: the arrester stands off on three insulators so that its current to
      // earth passes through the counter, not the structure
      base(g, y, z0, 0.42);
      for (const [dx, dy] of tri(0.12)) g.ins(dx, y + dy, z0 + 0.04, 0.1, 0.05, 0.028, 'poly');
      g.cyl(0, y, z0 + 0.14, Rf * 1.25, 0.05, 'alu');
      const zb = z0 + 0.19;
      let z = zb;
      const joint = Math.min(0.06, uh * 0.25);
      for (let i = 0; i < n; i++) {
        g.ins(0, y, z, uh - joint, r, rc, P.mat);
        // Each unit ends in a cast flange; the joint between units is bolted
        flange(g, y, z + uh - joint, Rf, 'alu', joint);
        z += uh;
      }
      // Top cap, the terminal stem and its flat pad (towards the busbar)
      g.cyl(0, y, z, Rf * 0.8, 0.07, 'alu', Rf * 0.5);
      g.cyl(0, y, z + 0.07, 0.03, 0.12, 'alu');
      tpad(g, -0.06, y, z + 0.17);
      const big = c.Um >= 245, Rg = 0.15 + 0.0009 * c.Um;
      if (big) {
        // Grading ring at the top; from 362 kV a second, smaller, at the joint under it
        const zr = z - 0.1;
        g.ring(0, y, zr, Rg, 0.02);
        for (const a of [0.5, 0.5 + 2.1, 0.5 + 4.2]) g.tube([[Math.cos(a) * 0.03, y + Math.sin(a) * 0.03, z + 0.1], [Math.cos(a) * Rg, y + Math.sin(a) * Rg, zr]], 0.012, 'alu');
        if (c.Um >= 362 && n >= 3) g.ring(0, y, z - uh - 0.1, Rg * 0.8, 0.02);
      }
      // Counter on its bracket, the earth lead from the base down through it and into the ground
      if (P.support === 'individual') g.box(xc / 2, y, zc + 0.08, xc, 0.06, 0.05, 'steel');
      else {
        pad(g, xc - 0.07, y, 0.4);
        g.box(xc - 0.07, y, 0.15, 0.06, 0.06, z0 - bd - 0.15, 'steel');
        g.box((xc - 0.07) / 2, y, z0 - bd - 0.06, xc - 0.04, 0.06, 0.06, 'steel');
      }
      g.box(xc, y, zc, 0.12, 0.2, 0.22, 'cab');
      g.box(xc + 0.065, y, zc + 0.06, 0.012, 0.13, 0.1, 'glass');
      const d = new Detail(g);
      dial(g, [xc + 0.072, y, zc + 0.11], [1, 0, 0], 0.057);
      gland(g, xc, y, zc, 0.012);
      // Seat all three little isolators under a common spreader plate.
      d.cyl(0, y, z0 + 0.14, 0.16, 0.017, 'galv');
      if (c.Um >= 362 && n >= 3) stays(g, 0, y, z - uh - joint / 2, z - uh - 0.1, Rg * 0.8);
      g.tube([[Rf * 1.25, y, z0 + 0.16], [xc, y, z0 + 0.1], [xc, y, zc + 0.22]], 0.012, 'cu');
      g.tube([[xc, y, zc], [xc, y, 0.15], [xc + 0.1, y, 0], [xc + 0.1, y, -0.4]], 0.012, 'cu').earthTail = true;
      term.push({ t: [0, y, z + 0.17] });
      ctx.live.push({ k, lowZ: z, insBase: zb, halfW: big ? Rg + 0.04 : r });
    });
    return { prims: g.p, term };
  },
});
