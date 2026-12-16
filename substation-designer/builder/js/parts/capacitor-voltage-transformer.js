/* Capacitor voltage transformer (cvt): one component of the library, in a file of its own (library.js gathers them).
   What it shares with the other instrument transformers is in instr.js. */

import { Detail, bolt, dial } from './detail.js';
import { def, SUPH, SUPPORT, MAT, Geo, support, insR } from './common.js';
import { CREEP, cvtStack, cvtC, cvtDims, base, tbox, flange, marshal } from './instr.js';

def({
  type: 'cvt', name: 'Capacitor voltage transformer', short: 'Capacitor VT', group: 'instr', desig: 'T5', role: 'shunt', kind: 'bay',
  params: [SUPH, CREEP,
    { k: 'stackH', label: 'Capacitor stack height', unit: 'm', min: 0.4, max: 9, step: 0.05, def: (c, P) => cvtStack(c, P), tip: 'Makers\' unit lengths at 25 mm/kV, longer for heavier pollution. CVTs are made from 72.5 kV (IEC 61869-5); below it use an inductive VT.' },
    { k: 'units', label: 'Capacitor units', min: 1, max: 5, step: 1, def: c => c.Um <= 170 ? 1 : c.Um <= 362 ? 2 : 3 },
    { k: 'support', label: SUPPORT.label, opts: SUPPORT.opts, def: c => c.Um <= 170 ? 'common' : 'individual' }, MAT,
    { k: 'hf', label: 'Carrier (HF) terminal', opts: [['no', 'None'], ['yes', 'Fitted on every phase'], ['L1L2', 'On L1 and L2'], ['L2L3', 'On L2 and L3'], ['L1L3', 'On L1 and L3'], ['L1', 'On L1'], ['L2', 'On L2'], ['L3', 'On L3']], def: () => 'no', tip: 'Couples power line carrier through the CVT\'s terminal box. Fit it on the phases with a line trap; a line bay drawn with a trap has it.' },
    { k: 'ratio', label: 'Ratio', text: true, def: c => `${c.kv}/√3 : 0.11/√3 : 0.11/√3 kV`, tip: 'Primary over the secondary windings, in kV.' },
    { k: 'cls', label: 'Class', text: true, def: () => '0.2/3P', tip: 'Metering class, then protection class.' },
    { k: 'C', label: 'Capacitance', unit: 'pF', min: 1000, max: 20000, step: 100, def: c => cvtC(c), tip: 'Of the whole divider. Sets the carrier coupling and the burden it can carry.' }],
  len: () => 1.2,
  build(P, ctx) {
    const g = new Geo(), c = ctx.c, term = [], n = Math.max(1, Math.round(P.units));
    const D = cvtDims(c, P), z0 = D.z0;
    const sup = support(g, ctx, P, [0], z0);
    // One housing size for the standard units, a little fuller on the higher systems
    const uh = P.stackH / n, ri = insR(1.4 + 0.002 * c.Um), Rc = ri.rc * 1.9;
    ctx.ph.forEach((y, k) => {
      // Electromagnetic unit (EMU): an oil tank with a lid, lifting lugs and an earthing pad,
      // and the terminal box on its front with the conduit to the trench
      base(g, y, z0, 0.78);
      g.box(0, y, z0 + 0.04, 0.7, 0.62, D.He - 0.05, 'tank');
      g.box(0, y, z0 + D.He - 0.01, 0.76, 0.68, 0.05, 'tank');
      for (const s of [-1, 1]) g.box(0, y + s * 0.33, z0 + D.He - 0.1, 0.1, 0.03, 0.1, 'steel');
      g.box(-0.36, y, z0 + 0.14, 0.04, 0.1, 0.14, 'steel');
      g.box(0, y + 0.32, z0 + D.He * 0.5, 0.06, 0.03, 0.16, 'glass');
      dial(g, [-0.38, y, z0 + 0.21], [-1, 0, 0], 0.065);
      for (const x of [-0.32, 0.32]) for (const dy of [-0.28, 0, 0.28]) bolt(g, [x, y + dy, D.zb]);
      const xb = 0.35 + 0.13, hb = Math.min(0.5, D.He - 0.12);
      const hf = P.hf !== 'no' && (P.hf === 'yes' || String(P.hf).includes('L' + (k + 1)));
      tbox(g, xb, y, z0 + 0.1, hf ? 0.3 : 0.26, hf ? 0.56 : 0.46, hb);
      if (hf) {
        // The carrier accessories live in the terminal box: the carrier earthing switch's
        // handle on its face, and the coaxial cable to the line matching unit out of its gland
        const zh = z0 + 0.1 + hb * 0.6;
        g.cylAx([xb + 0.15, y - 0.12, zh], [xb + 0.2, y - 0.12, zh], 0.02, 'steel');
        g.box(xb + 0.2, y - 0.12, zh - 0.08, 0.02, 0.03, 0.1, 'steel');
        g.tube([[xb + 0.06, y + 0.16, z0 + 0.06], [xb + 0.06, y + 0.16, 0.12], [xb + 0.2, y + 0.16, -0.1], [xb + 0.9, y + 0.16, -0.3]], 0.012, 'cab');
      }
      // Capacitor divider: stacked units, a flange at each joint, the expansion cap on top
      let z = D.zb;
      flange(g, y, z, Rc);
      z += 0.05;
      for (let i = 0; i < n; i++) {
        g.ins(0, y, z, uh - 0.06, ri.r, ri.rc * 1.4, P.mat);
        flange(g, y, z + uh - 0.06, Rc);
        // The 60 mm allowance includes a 10 mm gasket under the next section.
        new Detail(g).cyl(0, y, z + uh - 0.01, Rc * 0.89, 0.01, 'steelw');
        z += uh;
      }
      g.cyl(0, y, z, Rc, D.cap * 0.75, 'alu', Rc * 0.8);
      g.cyl(0, y, z + D.cap * 0.75, Rc * 0.8, D.cap * 0.25, 'alu', Rc * 0.3);
      g.cyl(0, y, z + D.cap, 0.035, 0.1, 'alu');
      g.box(0, y, z + D.cap + 0.1, 0.16, 0.12, 0.03, 'alu');
      // Grading ring from 245 kV, on stays down to the cap
      const Rg = 0.25 + 0.0004 * c.Um, rg = c.Um >= 245;
      if (rg) {
        g.ring(0, y, z - 0.25, Rg, 0.04);
        for (let i = 0; i < 3; i++) { const a = i * 2 * Math.PI / 3 + 0.5; g.tube([[0, y, z + 0.02], [Math.cos(a) * Rg, y + Math.sin(a) * Rg, z - 0.25]], 0.015, 'alu'); }
      }
      term.push({ t: [0, y, z + D.cap + 0.12] });
      ctx.live.push({ k, lowZ: rg ? z - 0.29 : z, insBase: D.zb, halfW: rg ? Rg + 0.04 : Math.max(0.22, ri.r) });
    });
    marshal(g, sup, ctx, 0.48, z0 + 0.06, z0);
    return { prims: g.p, term };
  },
});
