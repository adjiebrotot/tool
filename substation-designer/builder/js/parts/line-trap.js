/* Line trap (lt): one component of the library, in a file of its own (library.js gathers them).
   What it shares with the other arresters, line traps, post insulators and sealing ends is in line.js. */

import { Detail, bolt } from './detail.js';
import { def, SUPH, r2, interp, MAT, Geo, insR, clearanceN, pad, pedestal } from './common.js';
import { LT_MOUNT, PHASE_SEL, LT_D, vpad, onPhase, tri } from './line.js';
import { cvtDims, cvtStack } from './instr.js';

def({
  type: 'lt', name: 'Line trap', short: 'Line trap', group: 'protect', desig: 'L1', role: 'series', kind: 'bay',
  params: [{ ...SUPH, when: P => P.mount === 'post' },
    { k: 'mount', label: 'Mounting', opts: LT_MOUNT, def: () => 'post', tip: '', tipOpts: {
      post: 'the coil stands on three post insulators on its own pedestal.',
      cvt: 'set Along the bay to the same distance as the CVT. The mounting height then follows its top terminal.',
      hang: 'the coil hangs on an insulator string under its own beam, or under the line entry gantry\'s beam when placed there.' } },
    { k: 'phases', label: 'Coupled phases', opts: PHASE_SEL, def: () => 'L1L2', tip: 'Carrier couples one phase to earth or two phases to each other, and only those phases have a trap. The other phases run straight through.' },
    { k: 'beam', label: 'Hung from', opts: [['own', 'Its own beam on two columns'], ['gantry', 'The line entry gantry beam']], def: () => 'own', when: P => P.mount === 'hang', tip: 'The gantry beam only where the trap stands at the gantry; anywhere else it takes a beam of its own.' },
    { k: 'bird', label: 'Bird barrier', opts: [['no', 'None'], ['yes', 'Grid over the top']], def: (c, P) => P.mount === 'hang' ? 'yes' : 'no', tip: 'A flat glass-fibre grid across the top spider that keeps birds from nesting in the coil, mostly ordered for hung traps.' },
    { k: 'baseZ', label: 'Mounting height', when: P => P.mount === 'hang', unit: 'm', min: 2.5, max: 40, step: 0.05,
      def: (c, P) => r2(P.mount === 'hang' ? c.spanZ : cvtDims(c, { supH: c.sup, stackH: cvtStack(c) }).top + 0.31),
      tip: 'On a CVT, the top of its cap; hung, the underside of the gantry beam. Not used on its own posts.' },
    { k: 'Ir', label: 'Rated current', unit: 'A', min: 100, max: 6300, step: 50, def: c => c.Irf || 2000, tip: 'Continuous current the winding carries. A higher current means a thicker, taller coil.' },
    { k: 'mH', label: 'Inductance', unit: 'mH', min: 0.1, max: 2, step: 0.1, def: c => c.Um >= 245 ? 1.0 : 0.5, tip: 'Main coil inductance. 0.5 mH is usual to 170 kV, 1 mH above.' },
    { k: 'insH', label: 'Pedestal insulators', when: P => P.mount === 'post', unit: 'm', min: 0.3, max: 6, step: 0.05, def: c => r2(c.ins) },
    { k: 'coilD', label: 'Coil diameter', unit: 'm', min: 0.4, max: 3, step: 0.05, def: (c, P) => r2(interp(LT_D, P.Ir)[0] + 0.73 * (P.mH - 0.2)) },
    { k: 'coilH', label: 'Coil height', unit: 'm', min: 0.3, max: 3, step: 0.05, def: (c, P) => r2(interp(LT_D, P.Ir)[1] + 0.86 * (P.mH - 0.2)) },
    { ...MAT, when: P => P.mount === 'post' }],
  len: P => P.coilD + 0.7,
  build(P, ctx) {
    const g = new Geo(), c = ctx.c, z0 = P.supH, term = [], R = P.coilD / 2, ri = insR(P.insH);
    // Corona rings are an option the makers say is seldom needed to 245 kV
    const big = c.Um > 245;
    // The coil from zc: a spider top and bottom, the winding with its spacer bands, the bird
    // barrier grid where ordered, corona rings at its ends, the terminal pads standing on edge
    // to keep eddy currents down. On a CVT the lower spider connects to the line.
    const coil = (y, zc) => {
      const zt = zc + 0.06 + P.coilH;
      for (const zz of [zc, zt]) {
        g.cyl(0, y, zz, 0.12, 0.06, 'alu');
        for (let i = 0; i < 3; i++) g.box(0, y, zz, 2 * R * 0.98, 0.07, 0.06, 'alu', i * Math.PI / 3);
      }
      g.cyl(0, y, zc + 0.06, R, P.coilH, 'coil').only2d = true;
      const d = new Detail(g), bottom = zc + 0.06;
      // Open winding on six longitudinal spacers. Leave the tuning unit visible
      // through the bore and the gaps between turns.
      const n = Math.min(48, Math.ceil(P.coilH / 0.035)), pitch = P.coilH / n;
      const wire = pitch * 0.44, turns = [];
      for (let i = 0; i <= n * 32; i++) {
        const a = Math.PI * i / 16;
        turns.push([(R - wire) * Math.cos(a), y + (R - wire) * Math.sin(a), bottom + wire + (P.coilH - 2 * wire) * i / (n * 32)]);
      }
      d.tube(turns, wire, 'coil');
      for (let i = 0; i < 6; i++) {
        const a = Math.PI * i / 3, x = (R - 0.028) * Math.cos(a), dy = (R - 0.028) * Math.sin(a);
        d.box(x, y + dy, bottom, 0.052, 0.045, P.coilH, 'paint', a);
        bolt(g, [x, y + dy, zt + 0.06]);
      }
      d.cyl(0, y, bottom, 0.044, P.coilH, 'galv');
      d.cyl(0, y, bottom + P.coilH * 0.14, 0.103, P.coilH * 0.72, 'cab');
      for (const f of [1 / 3, 2 / 3]) g.ring(0, y, zc + 0.06 + P.coilH * f, R, 0.012);
      if (P.bird === 'yes') {
        g.cyl(0, y, zt + 0.06, R * 0.97, 0.02, 'fence').only2d = true;
        for (let offset = 0.05 - R; offset < R; offset += 0.075) {
          const half = Math.sqrt(R ** 2 - offset ** 2);
          d.box(offset, y, zt + 0.06, 0.01, 2 * half, 0.01, 'galv');
          d.box(0, y + offset, zt + 0.07, 2 * half, 0.01, 0.01, 'galv');
        }
        d.ring(0, y, zt + 0.07, R, 0.011, 'steel');
      }
      if (big) { g.ring(0, y, zt + 0.03, R + 0.06, 0.04); g.ring(0, y, zc + 0.03, R + 0.06, 0.04); }
      return [-1, 1].map(s => {
        const lower = P.mount === 'cvt' ? (ctx.lineSide || 1) : -1;
        const zz = (s === lower ? zc : zt) + 0.03;
        g.box(s * (R + 0.05), y, zz - 0.03, 0.12, 0.07, 0.06, 'alu');
        vpad(g, s * (R + 0.12), y, zz);
        const t = [s * (R + 0.2), y, zz];
        g.cylAx([s * (R + 0.12), y, zz], t, 0.04, 'alu', 0.03);
        return t;
      });
    };
    // A beam of its own for a hung trap: two lattice columns clear of the outer coils by N
    if (P.mount === 'hang' && P.beam !== 'gantry') {
      const N = clearanceN(c.Um, c.LI, c.SI).pe / 1000, ym = Math.max(...ctx.ph.map(Math.abs)) + R + N + 0.4;
      for (const yy of [-ym, ym]) {
        pad(g, 0, yy, 0.9);
        g.lat([0, yy, 0.15], [0, yy, P.baseZ + 0.35], 0.5);
      }
      g.lat([0, -ym, P.baseZ + 0.12], [0, ym, P.baseZ + 0.12], 0.45);
    }
    ctx.ph.forEach((y, k) => {
      let zc, insBase;
      if (!onPhase(P.phases || 'all', k)) {
        // An uncoupled phase runs straight through at the coil's terminal height
        const zr = P.mount === 'hang' ? P.baseZ - 1.6 - 0.006 * c.Um - P.coilH / 2 : P.mount === 'cvt' ? P.baseZ + 0.3 : z0 + P.insH + 0.1;
        const t = [0, y, r2(zr)];
        term.push({ a: t, b: t });
        return;
      }
      if (P.mount === 'cvt') {
        // On the CVT cap: a short mounting base, at line potential with it
        g.cyl(0, y, P.baseZ, 0.16, 0.25, 'alu', 0.1);
        zc = P.baseZ + 0.25;
        insBase = Math.max(2.25, P.baseZ - r2(c.ins * 1.2) - 0.1);
      } else if (P.mount === 'hang') {
        // A lifting lug under the beam, a clevis, the suspension string, a three-leg yoke to the
        // top spider (on the gantry, a bracket off its beam towards +x)
        const strL = 0.9 + 0.006 * c.Um, zs = P.baseZ - 0.15 - strL;
        if (P.beam === 'gantry') g.box(0.3, y, P.baseZ - 0.12, 0.85, 0.12, 0.12, 'steel');
        g.box(0, y, P.baseZ - 0.15, 0.25, 0.25, 0.15, 'steel');
        g.insAx([0, y, P.baseZ - 0.15], [0, y, zs], 0.13, 0.03, 'glass');
        const zy = zs - 0.35;
        for (const [dx, dy] of tri(R * 0.6)) g.tube([[0, y, zs], [dx, y + dy, zy]], 0.02, 'alu');
        zc = zy - 0.12 - P.coilH;
        insBase = P.baseZ - 0.15;
      } else {
        // Its own pedestal with a tripod head, three post insulators to the bottom spider
        pedestal(g, 0, y, z0);
        g.cyl(0, y, z0, R * 0.62, 0.04, 'steel');
        for (const [dx, dy] of tri(R * 0.55)) g.ins(dx, y + dy, z0 + 0.04, P.insH, ri.r * 0.8, ri.rc * 0.8, P.mat);
        zc = z0 + 0.04 + P.insH;
        // The three post centres fall between the six winding spacers.
        const d = new Detail(g);
        for (const [dx, dy] of tri(R * 0.55)) {
          d.cyl(dx, y + dy, zc, ri.rc * 1.2, 0.052, 'steel');
          d.box(dx / 2, y + dy / 2, zc, R * 0.55, 0.085, 0.05, 'alu', Math.atan2(dy, dx));
        }
        insBase = z0;
      }
      const [a, b] = coil(y, zc);
      term.push({ a, b });
      ctx.live.push({ k, lowZ: zc, insBase, halfW: R + (big ? 0.1 : 0.04) });
    });
    return { prims: g.p, term };
  },
});
