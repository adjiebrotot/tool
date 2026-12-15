/* Earthing switch (es): one component of the library, in a file of its own (library.js gathers them).
   What it shares with the other disconnectors and earthing switches is in disconnectors.js. */

import { def, STATE, SUPH, r2, interp, DS_CB, SUPPORT, SUPSTYLE, MAT, Geo, insR, support, pedestal } from './common.js';
import { colR, column, palm, earthBlade, mechBox, rod } from './disconnectors.js';

/* ---- Earthing switch ------------------------------------------------------------------------
   A post insulator carrying the fixed contact, and an earthing blade hinged at the end of the
   base frame that lies folded along it when open and rises to the contact to close (a line or
   busbar earthing switch). */
def({
  type: 'es', name: 'Earthing switch', short: 'Earthing switch', group: 'switch', desig: 'Q8', role: 'shunt', kind: 'bay',
  params: [STATE('es'), SUPH, { k: 'insH', label: 'Insulator height', unit: 'm', min: 0.3, max: 6, step: 0.05, def: c => r2(interp(DS_CB, c.Um)[2] / 1000), tip: 'The same station post as a disconnector at this insulation level (IEC 60273).' },
    { k: 'Ik', label: 'Short-time current', unit: 'kA', min: 5, max: 100, step: 1, def: c => c.Ik || 40 },
    { k: 'support', label: SUPPORT.label, opts: SUPPORT.opts, def: c => c.Um >= 300 ? 'individual' : 'common', tip: 'From 300 kV each pole stands on its own post (EGP OZP 420), as the disconnectors do.' }, SUPSTYLE, MAT],
  len: P => 0.9 + P.insH * 0.85,
  build(P, ctx) {
    const g = new Geo(), c = ctx.c, zi = P.supH, ri = insR(P.insH), term = [];
    const fh = r2(0.14 + 0.0002 * c.Um), bh = r2(0.1 + 0.0002 * c.Um), zf1 = zi - bh, zf0 = zf1 - fh;
    const half = (0.9 + P.insH * 0.85) / 2, Lb = Math.min(P.insH + bh - 0.22, 2 * half - 0.3);
    const xh = half - 0.1, xp = xh - 0.4, yo = ri.r + 0.14, x0 = xh - Lb - 0.1;
    const sup = P.support === 'individual' ? null : support(g, ctx, P, [xp], zf0);
    const zt = zi + P.insH, hv = c.Um >= 245;
    ctx.ph.forEach((y, k) => {
      let rcol = 0;
      if (!sup) rcol = pedestal(g, xp, y, zf0, P.supStyle || 'tube', colR(zf0, c));
      g.box((x0 + xh + 0.1) / 2, y, zf0, xh + 0.1 - x0, 0.24, fh, 'galv');
      g.cyl(xp, y, zf1, 0.13, bh, 'galv');
      column(g, xp, y, zi, P.insH, ri, P.mat);
      g.cyl(xp, y, zt, 0.13, 0.12, 'alu');
      palm(g, xp - 0.05, y, zt + 0.1, -0.3);                                           // line terminal pad
      if (hv) g.ring(xp, y, zt + 0.12, 0.28, 0.035);
      earthBlade(g, { xh, s: 1, y, yc: y + yo, zf1, zt: zt + 0.1, xs: xp, Lb, closed: P.state === 'closed', tag: true });
      term.push({ t: [xp - 0.35, y, zt + 0.1] });
      ctx.live.push({ k, lowZ: zt - 0.1, insBase: zi, halfW: Math.max(0.15, yo + 0.05) });
      if (!sup) {
        mechBox(g, xp, y - rcol - 0.2, zf0 - 0.05, true, y - rcol);
        rod(g, [xp, y - rcol - 0.2, zf0 - 0.05], [xh, y - rcol - 0.2, zf0 - 0.05], 0.02);
        rod(g, [xh, y - rcol - 0.2, zf0 - 0.05], [xh, y - rcol - 0.2, zf1 + 0.06], 0.02);
        rod(g, [xh, y - rcol - 0.2, zf1 + 0.06], [xh, y + yo, zf1 + 0.06], 0.02);
      }
    });
    if (sup) {
      // One drive on the end leg and a shaft through the hinges of all three poles
      const ye = sup.y1 + sup.w / 2 + 0.2;
      mechBox(g, xp, ye, zf1 + 0.06, true, sup.y1 + sup.w / 2);
      rod(g, [xp, ye, zf1 + 0.06], [xh, ye, zf1 + 0.06], 0.02);
      rod(g, [xh, Math.min(...ctx.ph) + yo, zf1 + 0.06], [xh, ye, zf1 + 0.06], 0.025);
    }
    return { prims: g.p, term };
  },
});
