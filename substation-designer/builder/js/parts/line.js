/* Surge arresters, line traps, post insulators and cable sealing ends.

   Outlines follow the usual maker drawings for metal-oxide arresters (IEC 60099-4, applied to
   IEC 60099-5), line traps (IEC 60353), station post insulators (IEC 60273 / IEC 62231) and
   outdoor cable terminations (IEC 60840 / IEC 62067). Sizes are typical orders by Um, there to
   be changed: the chosen maker's outline drawing replaces them at detailed design.

   Every build() gives back, per phase, its terminals and what the checks use: the lowest live part
   (lowZ), the base of its insulation (insBase, the earthed end) and how far live parts reach
   across the bay from the phase centre line (halfW). */

import { Geo, insR, def, r2, pad, pedestal, support, SUPPORT, SUPH, MAT } from './common.js';
import { cvtDims } from './instr.js';

/* ---- Shared details ---------------------------------------------------------------------- */
// A metal flange, a thin disc.
const flange = (g, y, z, r, m = 'alu') => g.cyl(0, y, z, r, 0.05, m);
// A flat terminal pad centred at x, at height z.
const tpad = (g, x, y, z, m = 'alu') => g.box(x, y, z - 0.015, 0.16, 0.12, 0.03, m);
// Secondary terminal box, with the cable gland plate under it.
function tbox(g, x, y, z, w = 0.28, d = 0.42, h = 0.42) {
  g.box(x, y, z, w, d, h, 'cab');
  g.box(x, y, z - 0.04, w * 0.8, d * 0.6, 0.04, 'steel');
}
// A metal-bellows oil expansion housing with its dome, from z, radius r. Gives back its top.
function bellows(g, y, z, r, h) {
  g.cyl(0, y, z, r, h, 'alu');
  for (let i = 1; i < 3; i++) g.ring(0, y, z + h * i / 3, r, 0.012);
  g.cyl(0, y, z + h, r, r * 0.45, 'alu', r * 0.35);
  return z + h + r * 0.45;
}
// A steel base plate the equipment bolts to on its support, from z.
const base = (g, y, z, s = 0.6) => g.box(0, y, z, s, s, 0.04, 'steel');

/* ---- Surge arrester ------------------------------------------------------------------------ */
def({
  type: 'sa', name: 'Surge arrester', short: 'Surge arrester', group: 'protect', desig: 'F1', role: 'shunt', kind: 'bay',
  params: [SUPH,
    { k: 'h', label: 'Arrester height', unit: 'm', min: 0.3, max: 9, step: 0.05, def: c => r2(c.ins * 1.15), tip: 'Grows with the rated voltage Ur the arrester is chosen for (about 0.8 Um on an earthed system).' },
    { k: 'units', label: 'Stacked units', min: 1, max: 6, step: 1, def: c => c.Um <= 145 ? 1 : c.Um <= 245 ? 2 : c.Um <= 420 ? 3 : 4, tip: 'Metal-oxide units stack in series: one up to about 145 kV, two to 245 kV, three to 420 kV.' },
    { k: 'support', label: SUPPORT.label, opts: SUPPORT.opts, def: c => c.Um <= 170 ? 'common' : 'individual' },
    { k: 'mat', label: 'Housing', opts: [['poly', 'Composite (silicone)'], ['porc', 'Porcelain']], def: () => 'poly' }],
  len: () => 1.0,
  build(P, ctx) {
    const g = new Geo(), c = ctx.c, z0 = P.supH, term = [], n = Math.max(1, Math.round(P.units));
    support(g, ctx, P, [0], z0);
    const uh = P.h / n, ri = insR(uh * 1.3), Rf = ri.rc * 1.9;
    // The surge counter where it can be read and reached from the ground
    const zc = Math.min(1.6, z0 - 0.6), xc = 0.3, bd = z0 > 4 ? 0.35 : 0.25;
    ctx.ph.forEach((y, k) => {
      // Insulating base: the arrester stands off on insulators so its current to earth passes
      // through the counter, not the structure
      base(g, y, z0, 0.42);
      for (let i = 0; i < 3; i++) {
        const a = Math.PI / 2 + i * 2 * Math.PI / 3;
        g.ins(Math.cos(a) * 0.12, y + Math.sin(a) * 0.12, z0 + 0.04, 0.1, 0.045, 0.025, 'poly');
      }
      g.cyl(0, y, z0 + 0.14, Rf * 1.1, 0.04, 'alu');
      const zb = z0 + 0.18;
      let z = zb;
      for (let i = 0; i < n; i++) {
        g.ins(0, y, z, uh - 0.05, ri.r, ri.rc * 1.5, P.mat);
        flange(g, y, z + uh - 0.05, Rf);
        z += uh;
      }
      g.cyl(0, y, z, Rf * 0.75, 0.08, 'alu');
      g.cyl(0, y, z + 0.08, 0.025, 0.12, 'alu');
      const Rg = 0.2 + 0.0009 * c.Um, big = c.Um >= 245;
      if (big) {
        const zr = z - Math.min(0.5, uh * 0.4);
        g.ring(0, y, zr, Rg, 0.035);
        for (let i = 0; i < 3; i++) { const a = i * 2 * Math.PI / 3 + 0.5; g.tube([[0, y, z + 0.02], [Math.cos(a) * Rg, y + Math.sin(a) * Rg, zr]], 0.015, 'alu'); }
      }
      // Counter on its bracket, the earth lead from the base down through it and into the ground
      if (P.support === 'individual') g.box(xc / 2, y, zc + 0.08, xc, 0.06, 0.05, 'steel');
      else {
        pad(g, xc - 0.07, y, 0.4);
        g.box(xc - 0.07, y, 0.15, 0.06, 0.06, z0 - bd - 0.15, 'steel');
        g.box((xc - 0.07) / 2, y, z0 - bd - 0.06, xc - 0.04, 0.06, 0.06, 'steel');
      }
      g.box(xc, y, zc, 0.1, 0.16, 0.2, 'cab');
      g.cylAx([xc + 0.05, y, zc + 0.1], [xc + 0.07, y, zc + 0.1], 0.05, 'alu');
      g.tube([[Rf * 1.1, y, z0 + 0.16], [xc, y, z0 + 0.1], [xc, y, zc + 0.2]], 0.012, 'cu');
      g.tube([[xc, y, zc], [xc, y, 0.15], [xc + 0.1, y, 0], [xc + 0.1, y, -0.4]], 0.012, 'cu');
      term.push({ t: [0, y, z + 0.2] });
      ctx.live.push({ k, lowZ: z, insBase: zb, halfW: big ? Rg + 0.04 : ri.r });
    });
    return { prims: g.p, term };
  },
});

/* ---- Line trap ----------------------------------------------------------------------------- */
const LT_MOUNT = [['post', 'On its own post insulators'], ['cvt', 'On top of the CVT'], ['hang', 'Hung from the gantry beam']];
def({
  type: 'lt', name: 'Line trap', short: 'Line trap', group: 'protect', desig: 'L1', role: 'series', kind: 'bay',
  params: [SUPH,
    { k: 'mount', label: 'Mounting', opts: LT_MOUNT, def: () => 'post', tip: '', tipOpts: {
      post: 'The coil stands on three post insulators on its own pedestal.',
      cvt: 'The coil sits on the top cap of the CVT, saving a structure. Place it at the CVT.',
      hang: 'The coil hangs on an insulator string from a bracket on the line entry gantry beam. Place it just on the bay side of the gantry.' } },
    { k: 'baseZ', label: 'Mounting height', unit: 'm', min: 2.5, max: 40, step: 0.05,
      def: (c, P) => r2(P.mount === 'hang' ? c.spanZ : cvtDims(c, { supH: c.sup, stackH: r2(c.ins * 1.2) }).top + 0.24),
      tip: 'On a CVT, the top of its cap; hung, the underside of the gantry beam. Not used on its own posts.' },
    { k: 'insH', label: 'Pedestal insulators', unit: 'm', min: 0.3, max: 6, step: 0.05, def: c => r2(c.ins) },
    { k: 'coilD', label: 'Coil diameter', unit: 'm', min: 0.4, max: 3, step: 0.05, def: c => r2(0.9 + 0.0024 * c.Um) },
    { k: 'coilH', label: 'Coil height', unit: 'm', min: 0.3, max: 3, step: 0.05, def: c => r2(0.9 + 0.003 * c.Um) },
    MAT],
  len: P => P.coilD + 0.7,
  build(P, ctx) {
    const g = new Geo(), c = ctx.c, z0 = P.supH, term = [], R = P.coilD / 2, ri = insR(P.insH);
    const big = c.Um >= 245, Rr = R;
    // The coil from zc: a spider top and bottom, the winding, corona rings at its ends, the
    // terminal pads (busbar side at the bottom, line side at the top, where the CVT and the
    // line come in)
    const coil = (y, zc) => {
      const zt = zc + 0.06 + P.coilH;
      for (const zz of [zc, zt]) {
        g.cyl(0, y, zz, 0.12, 0.06, 'alu');
        for (let i = 0; i < 4; i++) g.box(0, y, zz, 2 * R * 0.98, 0.07, 0.06, 'alu', i * Math.PI / 4);
      }
      g.cyl(0, y, zc + 0.06, R, P.coilH, 'coil');
      g.ring(0, y, zt + 0.03, Rr, 0.04);
      if (big) g.ring(0, y, zc + 0.03, Rr, 0.04);
      tpad(g, -(R + 0.12), y, zc + 0.03);
      tpad(g, R + 0.12, y, zt + 0.03);
      return [[-(R + 0.2), y, zc + 0.03], [R + 0.2, y, zt + 0.03]];
    };
    ctx.ph.forEach((y, k) => {
      let zc, insBase;
      if (P.mount === 'cvt') {
        // On the CVT cap: a short mounting base, at line potential with it
        g.cyl(0, y, P.baseZ, 0.16, 0.25, 'alu', 0.1);
        zc = P.baseZ + 0.25;
        insBase = Math.max(2.25, P.baseZ - r2(c.ins * 1.2) - 0.1);
      } else if (P.mount === 'hang') {
        // A bracket off the beam (towards +x), a clevis, the suspension string, a three-leg yoke to the top spider
        const strL = 0.9 + 0.006 * c.Um, zs = P.baseZ - 0.15 - strL;
        g.box(0.3, y, P.baseZ - 0.12, 0.85, 0.12, 0.12, 'steel');
        g.box(0, y, P.baseZ - 0.15, 0.25, 0.25, 0.15, 'steel');
        g.insAx([0, y, P.baseZ - 0.15], [0, y, zs], 0.13, 0.03, 'glass');
        const zy = zs - 0.35;
        for (let i = 0; i < 3; i++) { const a = Math.PI / 2 + i * 2 * Math.PI / 3; g.tube([[0, y, zs], [Math.cos(a) * R * 0.6, y + Math.sin(a) * R * 0.6, zy]], 0.02, 'alu'); }
        zc = zy - 0.12 - P.coilH;
        insBase = P.baseZ - 0.15;
      } else {
        // Its own pedestal with a tripod head, three post insulators to the bottom spider
        pedestal(g, 0, y, z0);
        g.cyl(0, y, z0, R * 0.62, 0.04, 'steel');
        for (let i = 0; i < 3; i++) {
          const a = Math.PI / 2 + i * 2 * Math.PI / 3;
          g.ins(Math.cos(a) * R * 0.55, y + Math.sin(a) * R * 0.55, z0 + 0.04, P.insH, ri.r * 0.8, ri.rc * 0.8, P.mat);
        }
        zc = z0 + 0.04 + P.insH;
        insBase = z0;
      }
      const [a, b] = coil(y, zc);
      term.push({ a, b });
      ctx.live.push({ k, lowZ: zc, insBase, halfW: Rr + 0.04 });
    });
    return { prims: g.p, term };
  },
});

/* ---- Post insulator support ---------------------------------------------------------------- */
def({
  type: 'pi', name: 'Post insulator support', short: 'Post insulator', group: 'bus', desig: 'P1', role: 'support', kind: 'bay',
  params: [SUPH, { k: 'insH', label: 'Insulator height', unit: 'm', min: 0.3, max: 6, step: 0.05, def: c => r2(c.ins) },
    { k: 'support', label: SUPPORT.label, opts: SUPPORT.opts, def: () => 'individual' }, MAT],
  len: () => 0.9,
  build(P, ctx) {
    const g = new Geo(), z0 = P.supH, ri = insR(P.insH), term = [];
    support(g, ctx, P, [0], z0);
    ctx.ph.forEach((y, k) => {
      // Station post: cast base flange, the post, its cap, a clamp fitting holding the conductor
      flange(g, y, z0, ri.rc * 1.9, 'steel');
      g.ins(0, y, z0 + 0.05, P.insH, ri.r, ri.rc, P.mat);
      const zt = z0 + 0.05 + P.insH;
      flange(g, y, zt, ri.rc * 1.6);
      g.box(0, y, zt + 0.05, 0.16, 0.16, 0.08, 'alu');
      g.box(0, y, zt + 0.13, 0.3, 0.18, 0.05, 'alu');
      g.cylAx([-0.15, y, zt + 0.25], [0.15, y, zt + 0.25], 0.065, 'alu');
      const t = [0, y, zt + 0.25];
      term.push({ a: t, b: t, t });
      ctx.live.push({ k, lowZ: zt, insBase: z0, halfW: Math.max(0.16, ri.r) });
    });
    return { prims: g.p, term };
  },
});

/* ---- Cable sealing end --------------------------------------------------------------------- */
def({
  type: 'cse', name: 'Cable sealing end', short: 'Cable sealing end', group: 'line', desig: 'X1', role: 'end', kind: 'bay',
  params: [SUPH, { k: 'insH', label: 'Termination height', unit: 'm', min: 0.3, max: 8, step: 0.05, def: c => r2(c.ins * 1.25) },
    { k: 'support', label: SUPPORT.label, opts: SUPPORT.opts, def: c => c.Um <= 170 ? 'common' : 'individual' }, MAT],
  len: () => 1.8,
  build(P, ctx) {
    const g = new Geo(), c = ctx.c, z0 = P.supH, ri = insR(P.insH), term = [], ph = ctx.ph;
    const yLo = Math.min(...ph), yHi = Math.max(...ph);
    // The structure: legs and beams carrying a working platform a jointer stands on, about
    // 1.3 m under the base plates of the terminations
    const zp = Math.max(0.6, z0 - 1.3), hx = 0.8;
    support(g, ctx, P, [-0.55, 0.55], zp);
    // A common platform over a wide phase spacing gets a leg pair under each phase too
    if (P.support !== 'individual' && yHi - yLo > 5) for (const y of ph.slice(1, -1)) for (const x of [-0.55, 0.55]) { pad(g, x, y); g.cyl(x, y, 0.15, 0.09, zp - 0.4, 'steel'); }
    const strips = P.support === 'individual' ? ph.map(y => [y - 0.6, y + 0.6]) : [[yLo - 0.75, yHi + 0.75]];
    for (const [ya, yb] of strips) {
      g.box(0, (ya + yb) / 2, zp, 2 * hx, yb - ya, 0.04, 'steelw');
      // Handrail on the outer edge and the ends; the bay side stays open to the terminations
      g.box(hx, (ya + yb) / 2, zp + 1.0, 0.05, yb - ya, 0.05, 'steel');
      g.box(hx, (ya + yb) / 2, zp + 0.5, 0.03, yb - ya, 0.03, 'steel');
      for (const yy of [ya, yb]) {
        g.box(0, yy, zp + 1.0, 2 * hx, 0.05, 0.05, 'steel');
        for (const xx of [-hx, hx]) g.box(xx, yy, zp, 0.05, 0.05, 1.0, 'steel');
      }
    }
    // Sheath link box at the foot of the structure, on a short stand
    const lb = [hx + 0.35, (yLo + yHi) / 2];
    pad(g, lb[0], lb[1], 0.5);
    g.box(lb[0], lb[1], 0.15, 0.08, 0.08, 0.35, 'steel');
    g.box(lb[0], lb[1], 0.5, 0.3, 0.6, 0.45, 'cab');
    const Rf = ri.rc * 1.9, rCab = 0.04 + 0.00008 * c.Um;
    ph.forEach((y, k) => {
      // A stool from the platform to the mounting plate; the termination base stands off it on
      // small insulators, so the cable sheath is bonded only through the link box
      g.box(0, y, zp + 0.04, 0.5, 0.5, 0.04, 'steel');
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) g.box(sx * 0.21, y + sy * 0.21, zp + 0.08, 0.06, 0.06, z0 - zp - 0.3, 'steel');
      g.box(0, y, z0 - 0.22, 0.5, 0.5, 0.04, 'steel');
      for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + i * Math.PI / 2; g.ins(Math.cos(a) * 0.16, y + Math.sin(a) * 0.16, z0 - 0.18, 0.13, 0.04, 0.022, 'poly'); }
      g.cyl(0, y, z0 - 0.05, Rf * 1.15, 0.05, 'alu');
      // Gland and stress cone housing under the base plate
      g.cyl(0, y, z0 - 0.6, 0.08, 0.55, 'alu', 0.12);
      // Termination: the insulator, the top fitting, the conductor stem and its pad, turned to
      // the bay conductor (towards the busbar, -x)
      g.ins(0, y, z0, P.insH, ri.r * 1.15, ri.rc * 1.6, P.mat);
      const zt = z0 + P.insH;
      g.cyl(0, y, zt, Rf, 0.1, 'alu', Rf * 0.7);
      g.cyl(0, y, zt + 0.1, 0.045, 0.16, 'alu');
      if (c.Um >= 245) g.ring(0, y, zt - 0.15, 0.3 + 0.0004 * c.Um, 0.035);
      const zs = zt + 0.2;
      g.box(-0.13, y, zs - 0.015, 0.2, 0.12, 0.03, 'alu');
      const t = [-0.25, y, zs];
      // The cable: down through the platform in cleats on its own channel, into the ground
      // below FGL and away under the yard
      g.tube([[0, y, z0 - 0.6], [0, y, 0], [0, y, -0.9], [0.25, y, -1.15], [1.6, y, -1.2]], rCab, 'cable');
      g.box(0.16, y, 0, 0.08, 0.08, zp, 'steel');
      for (let z = 0.5; z < zp - 0.1; z += 0.8) g.box(0.06, y, z, 0.2, 0.16, 0.07, 'alu');
      g.box(0.06, y, Math.min(zp + 0.25, z0 - 0.75), 0.2, 0.16, 0.07, 'alu');
      // Bonding lead from the base plate to the link box
      g.tube([[0.1, y, z0 - 0.15], [0.45, y, z0 - 0.15], [0.45, y, zp + 0.06], [lb[0] - 0.15, y, zp + 0.06], [lb[0] - 0.15, lb[1] + (y - lb[1]) * 0.3, 0.8]], 0.012, 'cu');
      term.push({ t, a: t, b: t });
      ctx.live.push({ k, lowZ: zt, insBase: z0, halfW: Math.max(ri.r * 1.2, c.Um >= 245 ? 0.34 + 0.0004 * c.Um : 0) });
    });
    return { prims: g.p, term };
  },
});
