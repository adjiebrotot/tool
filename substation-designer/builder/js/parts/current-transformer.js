/* Current transformer (ct): one component of the library, in a file of its own (library.js gathers them).
   What it shares with the other instrument transformers is in instr.js. */

import { bolt, stays } from './detail.js';
import { def, SUPH, r2, SUPPORT, MAT, Geo, insR, support } from './common.js';
import { CREEP, ctInsH, ctTank, base, itBase, flange, bellows, ctHead, p12, marshal } from './instr.js';

def({
  type: 'ct', name: 'Current transformer', short: 'Current transformer', group: 'instr', desig: 'T1', role: 'series', kind: 'bay',
  params: [
    { k: 'variant', label: 'Design', opts: [['head', 'Top core (head)'], ['tank', 'Hairpin (tank)']], def: () => 'head', tip: '' , tipOpts: {
      head: 'the cores sit in a head on top of the insulator, the primary terminals either side of it.',
      tank: 'the cores sit in a tank at the bottom; the primary runs down the insulator and back in a hairpin.' } },
    SUPH, CREEP,
    { k: 'headD', label: 'Head diameter', unit: 'm', min: 0.2, max: 2, step: 0.05, def: (c, P) => r2(P.variant === 'tank' ? 0.4 + 0.0008 * c.Um : 0.45 + 0.001 * c.Um) },
    { k: 'insH', label: 'Insulator height', unit: 'm', min: 0.3, max: 7, step: 0.05, def: (c, P) => ctInsH(c, P), tip: 'Flange to flange. The default puts P1/P2 where the makers\' tables do at this voltage and creepage.' },
    { k: 'support', label: SUPPORT.label, opts: SUPPORT.opts, def: c => c.Um <= 170 ? 'common' : 'individual' },
    MAT,
    { k: 'ratio', label: 'Ratio', text: true, def: c => { const I = c.Irf || 1250; return `${I}-${Math.round(I / 2)}/1 A`; }, tip: 'Primary current (A) and the tapping, over the 1 A secondary.' },
    { k: 'cores', label: 'Cores', text: true, def: () => '5P20, 5P20, 0.5, 0.2S', tip: 'Class of each core: protection, then metering.' },
  ],
  len: P => P.headD + 0.9,
  build(P, ctx) {
    const g = new Geo(), c = ctx.c, z0 = P.supH, term = [], Rh = P.headD / 2;
    // The hairpin's insulator is a hollow bushing round both legs of the U-shaped primary, so it
    // has a far larger bore than the top-core type's, which only carries the secondary leads
    const ri0 = insR(P.insH), ri = P.variant === 'tank' ? { r: ri0.r * 1.2, rc: ri0.rc * 1.55 } : ri0;
    const sup = support(g, ctx, P, [0], z0);
    const xbs = P.variant === 'tank' ? ctTank(c).Rt + 0.13 : 0.22 + 0.0004 * c.Um + 0.13;
    ctx.ph.forEach((y, k) => {
      let zb, zc, zm, ztop;
      if (P.variant === 'tank') {
        // Hairpin: the cores in an earthed tank at the bottom with the secondary terminal box,
        // a small head on top with the expansion bellows and P1/P2 side by side.
        const { Rt, Ht, Hh, hbl } = ctTank(c);
        base(g, y, z0, 2 * Rt + 0.1);
        g.cyl(0, y, z0 + 0.04, Rt, Ht * 0.8, 'tank');
        g.ring(0, y, z0 + 0.04 + Ht * 0.4, Rt, 0.02, 'tank');
        g.cyl(0, y, z0 + 0.04 + Ht * 0.8, Rt, Ht * 0.2, 'tank', ri.rc * 2);
        itBase(g, y, z0 + 0.04, Rt, Rt + 0.13, Ht * 0.8);
        zb = z0 + 0.04 + Ht;
        flange(g, y, zb, ri.rc * 1.7);
        g.ins(0, y, zb + 0.05, P.insH, ri.r, ri.rc, P.mat); zc = zb + 0.05 + P.insH;
        flange(g, y, zc, ri.rc * 1.7);
        g.cyl(0, y, zc + 0.05, ri.rc * 1.7, Hh * 0.25, 'alu', Rh);
        g.cyl(0, y, zc + 0.05 + Hh * 0.25, Rh, Hh * 0.75, 'alu');
        zm = zc + 0.05 + Hh * 0.5;
        ztop = bellows(g, y, zc + 0.05 + Hh, Rh * 0.7, hbl);
        // the oil level indicator in the bellows cover
        g.box(0, y + Rh * 0.7, zc + 0.05 + Hh + hbl * 0.6, 0.06, 0.03, 0.12, 'glass');
      } else {
        // Top core: an earthed base with the secondary terminal box, the insulator carrying the
        // secondary leads down, the core head with P1/P2 either side and its bellows on top.
        const Rb = 0.22 + 0.0004 * c.Um, { Hb, Hh } = ctHead(c);
        base(g, y, z0, 0.6);
        g.cyl(0, y, z0 + 0.04, Rb, Hb, 'tank');
        g.ring(0, y, z0 + 0.04 + Hb * 0.5, Rb, 0.015, 'tank');
        itBase(g, y, z0 + 0.04, Rb, Rb + 0.13, Hb);
        g.cyl(0, y, z0 + 0.04 + Hb, Rb, 0.12, 'tank', ri.rc * 1.9);
        zb = z0 + 0.16 + Hb;
        flange(g, y, zb, ri.rc * 1.7);
        g.ins(0, y, zb + 0.05, P.insH, ri.r, ri.rc, P.mat); zc = zb + 0.05 + P.insH;
        flange(g, y, zc, ri.rc * 1.7);
        const hb = Hh * 0.3;
        g.cyl(0, y, zc + 0.05, ri.rc * 1.6, hb, 'tank', Rh);
        g.cyl(0, y, zc + 0.05 + hb, Rh, Hh - hb, 'tank');
        g.ring(0, y, zc + 0.05 + hb + (Hh - hb) * 0.5, Rh, 0.015, 'tank');
        g.cyl(0, y, zc + 0.05 + Hh, Rh, 0.1, 'tank', Rh * 0.55);
        zm = zc + 0.05 + hb + (Hh - hb) * 0.5;
        // the oil level window on the head, on the side
        g.box(0, y + Rh, zm, 0.06, 0.03, 0.16, 'glass');
        ztop = bellows(g, y, zc + 0.15 + Hh, Rh * 0.55, 0.16 + 0.0004 * c.Um);
      }
      p12(g, y, zm, Rh);
      for (const u of [-0.09, 0.09]) for (const v of [0.03, 0.09])
        bolt(g, [u, y - Rh - 0.106, zm + v], [0, -1, 0], 0.011);
      // Primary reconnection (series/parallel) housing on the head flank, its two link plates
      // bolted on the face
      g.box(0, y - Rh - 0.04, zm, 0.34, 0.1, 0.2, 'cab');
      for (const s of [-1, 1]) g.box(s * 0.09, y - Rh - 0.1, zm, 0.1, 0.012, 0.12, 'alu');
      // A ring on the head where the maker fits one: from 245 kV on the hairpin (small head,
      // field concentrates), from 362 kV on the top-core head
      const ringR = (P.variant === 'tank' ? c.Um >= 245 : c.Um >= 362) ? Rh * 0.85 : 0;
      if (ringR) stays(g, 0, y, ztop - 0.08, ztop - 0.1, ringR);
      if (ringR) g.ring(0, y, ztop - 0.1, ringR, 0.04);
      term.push({ a: [-(Rh + 0.33), y, zm], b: [Rh + 0.33, y, zm] });
      ctx.live.push({ k, lowZ: zc, insBase: zb, halfW: Math.max(Rh + 0.14, ringR ? ringR + 0.04 : 0) });
    });
    marshal(g, sup, ctx, xbs, z0 + 0.06, z0);
    return { prims: g.p, term };
  },
});
