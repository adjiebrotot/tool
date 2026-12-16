/* Post insulator support (pi): one component of the library, in a file of its own (library.js gathers them).
   What it shares with the other arresters, line traps, post insulators and sealing ends is in line.js. */

import { Detail, bolt, stays } from './detail.js';
import { def, SUPH, r2, SUPPORT, MAT, Geo, insR, support } from './common.js';
import { flange } from './line.js';

/* ---- Post insulator support ----------------------------------------------------------------
   Station post insulators stack in units of about 2.4 m (IEC 60273), flanged end to end. */
def({
  type: 'pi', name: 'Post insulator support', short: 'Post insulator', group: 'bus', desig: 'P1', role: 'support', kind: 'bay',
  params: [SUPH, { k: 'insH', label: 'Insulator height', unit: 'm', min: 0.3, max: 6, step: 0.05, def: c => r2(c.ins) },
    { k: 'support', label: SUPPORT.label, opts: SUPPORT.opts, def: () => 'individual' }, MAT],
  len: () => 0.9,
  build(P, ctx) {
    const g = new Geo(), c = ctx.c, z0 = P.supH, term = [];
    const n = Math.max(1, Math.ceil(P.insH / 2.4 - 1e-6)), uh = (P.insH - (n - 1) * 0.05) / n, ri = insR(uh);
    // The standard bottom fitting (IEC 60273): 4 × M16 on a 127 mm pitch circle to 650 kV BIL,
    // 8 × Ø18 on 254 to 325 mm from 950 kV, so the base flange is 0.36 to 0.40 m across at 400 kV
    const LI = c.LI || 650, nb = LI <= 650 ? 4 : 8, pcd = LI <= 650 ? 0.127 : LI <= 1050 ? 0.275 : 0.31;
    const Rb = Math.max(ri.rc * 1.3, pcd / 2 + 0.04);
    support(g, ctx, P, [0], z0);
    ctx.ph.forEach((y, k) => {
      // Station post: cast base flange with its bolt heads, the post units, the cap, a clamp fitting
      g.cyl(0, y, z0, Rb, 0.05, 'steel');
      for (let i = 0; i < nb; i++) { const a = (i + 0.5) * 2 * Math.PI / nb; g.cyl(Math.cos(a) * pcd / 2, y + Math.sin(a) * pcd / 2, z0 + 0.05, 0.015, 0.02, 'steel'); }
      let z = z0 + 0.05;
      for (let i = 0; i < n; i++) {
        g.ins(0, y, z, uh, ri.r, ri.rc, P.mat);
        z += uh;
        if (i < n - 1) { flange(g, y, z, ri.rc * 1.7, 'galv'); z += 0.05; }
      }
      flange(g, y, z, ri.rc * 1.6);
      const zt = z;
      g.box(0, y, zt + 0.05, 0.16, 0.16, 0.08, 'alu');
      g.box(0, y, zt + 0.13, 0.3, 0.18, 0.05, 'alu');
      g.cylAx([-0.15, y, zt + 0.25], [0.15, y, zt + 0.25], 0.065, 'alu');
      g.box(0, y, zt + 0.3, 0.3, 0.12, 0.04, 'alu');
      const d = new Detail(g);
      for (const x of [-0.096, 0.096]) {
        d.box(x, y, zt + 0.34, 0.05, 0.2, 0.018, 'galv');
        for (const side of [-1, 1]) {
          d.cyl(x, y + side * 0.077, zt + 0.13, 0.011, 0.228, 'steel');
          bolt(g, [x, y + side * 0.077, zt + 0.358]);
        }
      }
      const big = c.Um >= 245, Rr = 0.28 + 0.0004 * c.Um;
      if (big) stays(g, 0, y, zt + 0.1, zt + 0.08, Rr);
      if (big) g.ring(0, y, zt + 0.08, Rr, 0.02);
      const t = [0, y, zt + 0.25];
      term.push({ a: t, b: t, t });
      ctx.live.push({ k, lowZ: zt, insBase: z0, halfW: Math.max(0.16, ri.r, big ? Rr + 0.03 : 0) });
    });
    return { prims: g.p, term };
  },
});
