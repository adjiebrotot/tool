/* Voltage transformer (inductive) (vt): one component of the library, in a file of its own (library.js gathers them).
   What it shares with the other instrument transformers is in instr.js. */

import { Detail, bolt } from './detail.js';
import { def, SUPH, SUPPORT, MAT, Geo, insR, support, interp } from './common.js';
import { CREEP, vtInsH, vtTank, VT_AB, base, itBase, flange, tpad, bellows, topRing, marshal } from './instr.js';

def({
  type: 'vt', name: 'Voltage transformer (inductive)', short: 'Voltage transformer', group: 'instr', desig: 'T5', role: 'shunt', kind: 'bay',
  params: [SUPH, CREEP, { k: 'insH', label: 'Insulator height', unit: 'm', min: 0.3, max: 7, step: 0.05, def: (c, P) => vtInsH(c, P), tip: 'Flange to flange. The default gives the makers\' overall height at this voltage and creepage.' },
    { k: 'support', label: SUPPORT.label, opts: SUPPORT.opts, def: c => c.Um <= 170 ? 'common' : 'individual' }, MAT,
    { k: 'ratio', label: 'Ratio', text: true, def: c => `${c.kv}/√3 : 0.11/√3 : 0.11/√3 kV`, tip: 'Primary over the secondary windings, in kV.' },
    { k: 'cls', label: 'Class', text: true, def: () => '0.2/3P', tip: 'Metering class, then protection class.' }],
  len: (P, c) => Math.max(1.1, 2 * (vtTank(c || { Um: 145 }).Rt + 0.3)),
  build(P, ctx) {
    const g = new Geo(), c = ctx.c, z0 = P.supH, ri = insR(P.insH), term = [], { Rt, Ht } = vtTank(c);
    const sup = support(g, ctx, P, [0], z0), AB = interp(VT_AB, c.Um)[0];
    ctx.ph.forEach((y, k) => {
      // The earthed tank holds the active part (core and windings); one insulator carries the
      // HV lead down to it; the expansion dome on top takes the oil movement
      base(g, y, z0, 2 * Rt + 0.1);
      // A welded rectangular tank with a bolted lid and a drain valve, unlike the round CT base
      g.box(0, y, z0 + 0.04, 2 * Rt * 0.92, 2 * Rt * 0.92, Ht * 0.85, 'tank');
      g.box(0, y, z0 + 0.04 + Ht * 0.85, 2 * Rt, 2 * Rt, 0.04, 'tank');
      g.cyl(0, y, z0 + 0.04 + Ht * 0.89, Rt * 0.7, Ht * 0.11, 'tank', ri.rc * 2);
      g.cylAx([Rt * 0.92, y - 0.12, z0 + 0.14], [Rt * 0.92 + 0.1, y - 0.12, z0 + 0.14], 0.025, 'steel');
      itBase(g, y, z0 + 0.04, Rt * 0.92, Rt * 0.92 + 0.13, Ht * 0.85);
      const d = new Detail(g);
      for (const s of [-1, 1]) {
        for (const x of [-0.85, 0, 0.85]) bolt(g, [x * Rt, y + s * 0.88 * Rt, z0 + 0.08 + Ht * 0.85]);
        for (const x of [-0.65, -0.4, 0.4, 0.65]) d.box(x * Rt, y + s * 0.93 * Rt, z0 + 0.04, 0.018, 0.045, Ht * 0.85, 'tank');
      }
      const zb = z0 + 0.04 + Ht;
      flange(g, y, zb, ri.rc * 1.7);
      g.ins(0, y, zb + 0.05, P.insH, ri.r, ri.rc, P.mat);
      const zt = zb + 0.05 + P.insH, Re = 0.17 + 0.0003 * c.Um;
      flange(g, y, zt, ri.rc * 1.7);
      // The head: a cast housing with the primary terminal on its side, under the bellows cover
      // that stays the top of the unit and carries the oil level window
      const zh = zt + 0.05, zp = zh + 0.1;
      g.cyl(0, y, zh, Re + 0.03, 0.2, 'alu');
      g.cylAx([Re, y, zp], [Re + 0.16, y, zp], 0.035, 'alu');
      tpad(g, Re + 0.24, y, zp);
      const ztop = bellows(g, y, zh + 0.2, Re, Math.max(0.06, AB - 0.1 - Re * 0.45));
      g.box(0, y + Re + 0.01, zh + 0.2 + Math.max(0.06, AB - 0.1 - Re * 0.45) * 0.5, 0.06, 0.03, 0.1, 'glass');
      topRing(g, y, ztop - 0.15, c, Re + 0.2);
      term.push({ t: [Re + 0.24, y, zp] });
      ctx.live.push({ k, lowZ: zt, insBase: zb, halfW: Math.max(Re + 0.32, ri.r, c.Um >= 362 ? Re + 0.24 : 0) });
    });
    marshal(g, sup, ctx, Rt * 0.92 + 0.13, z0 + 0.06, z0);
    return { prims: g.p, term };
  },
});
