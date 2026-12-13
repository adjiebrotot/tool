/* Instrument transformers: current transformers, inductive voltage transformers and capacitor
   voltage transformers.

   Outlines follow the usual maker drawings for outdoor oil-paper equipment (IEC 61869-2/-3/-5).
   Sizes are typical orders by Um, there to be changed: the chosen maker's outline drawing
   replaces them at detailed design.

   Every build() gives back, per phase, its terminals and what the checks use: the lowest live part
   (lowZ), the base of its insulation (insBase, the earthed end) and how far live parts reach
   across the bay from the phase centre line (halfW). */

import { Geo, insR, def, r2, pad, pedestal, support, SUPPORT, SUPH, MAT } from './common.js';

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

/* CVT outline by Um and its parameters (a line trap mounted on it uses this too). */
export function cvtDims(c, P) {
  const He = 0.55 + 0.0006 * c.Um, z0 = P.supH, zb = z0 + 0.04 + He;
  const top = zb + 0.05 + P.stackH;
  return { He, z0, zb, top, cap: 0.24 };
}

/* ---- Current transformer ------------------------------------------------------------------ */
def({
  type: 'ct', name: 'Current transformer', short: 'Current transformer', group: 'instr', desig: 'T1', role: 'series', kind: 'bay',
  params: [
    { k: 'variant', label: 'Design', opts: [['head', 'Top core (head)'], ['tank', 'Hairpin (tank)']], def: () => 'head', tip: '' , tipOpts: {
      head: 'The cores sit in a head on top of the insulator, with the primary terminals on either side of it.',
      tank: 'The cores sit in a tank at the bottom; the primary conductor runs down the insulator and back in a hairpin.' } },
    SUPH,
    { k: 'insH', label: 'Insulator height', unit: 'm', min: 0.3, max: 7, step: 0.05, def: c => r2(c.ins * 1.02) },
    { k: 'headD', label: 'Head diameter', unit: 'm', min: 0.2, max: 2, step: 0.05, def: (c, P) => r2(P.variant === 'tank' ? 0.4 + 0.0008 * c.Um : 0.5 + 0.0012 * c.Um) },
    { k: 'support', label: SUPPORT.label, opts: SUPPORT.opts, def: c => c.Um <= 170 ? 'common' : 'individual' },
    MAT,
  ],
  len: P => P.headD + 0.9,
  build(P, ctx) {
    const g = new Geo(), c = ctx.c, z0 = P.supH, ri = insR(P.insH), term = [], Rh = P.headD / 2;
    support(g, ctx, P, [0], z0);
    ctx.ph.forEach((y, k) => {
      let zb, zc, zm;
      if (P.variant === 'tank') {
        // Hairpin: the cores in an earthed tank at the bottom with the secondary terminal box,
        // a small head on top with the expansion bellows and P1/P2.
        const Rt = Math.min(0.6, 0.3 + 0.0005 * c.Um), Ht = 0.55 + 0.0009 * c.Um;
        base(g, y, z0, 2 * Rt + 0.1);
        g.cyl(0, y, z0 + 0.04, Rt, Ht, 'tank');
        g.ring(0, y, z0 + 0.04 + Ht, Rt, 0.025, 'tank');
        tbox(g, Rt + 0.14, y, z0 + 0.12, 0.28, 0.45, 0.45);
        zb = z0 + 0.04 + Ht;
        flange(g, y, zb, ri.rc * 1.7);
        g.ins(0, y, zb + 0.05, P.insH, ri.r, ri.rc, P.mat); zc = zb + 0.05 + P.insH;
        flange(g, y, zc, ri.rc * 1.7);
        const Hh = 0.32 + 0.0006 * c.Um;
        g.cyl(0, y, zc + 0.05, Rh, Hh, 'alu');
        zm = zc + 0.05 + Hh * 0.45;
        bellows(g, y, zc + 0.05 + Hh, Rh * 0.72, 0.16 + 0.0004 * c.Um);
      } else {
        // Top core: an earthed base with the secondary terminal box, the insulator carrying the
        // secondary leads down, the core head with P1/P2 either side and its bellows on top.
        base(g, y, z0, 0.6);
        g.cyl(0, y, z0 + 0.04, 0.27, 0.32, 'tank');
        tbox(g, 0.27 + 0.14, y, z0 + 0.06, 0.28, 0.42, 0.4);
        zb = z0 + 0.36;
        flange(g, y, zb, ri.rc * 1.7);
        g.ins(0, y, zb + 0.05, P.insH, ri.r, ri.rc, P.mat); zc = zb + 0.05 + P.insH;
        flange(g, y, zc, ri.rc * 1.7);
        const Hh = 0.5 + 0.0012 * c.Um, hb = Hh * 0.3;
        g.cyl(0, y, zc + 0.05, ri.rc * 1.6, hb, 'tank', Rh);
        g.cyl(0, y, zc + 0.05 + hb, Rh, Hh - hb, 'tank');
        g.ring(0, y, zc + 0.05 + Hh, Rh, 0.02, 'tank');
        zm = zc + 0.05 + hb + (Hh - hb) * 0.5;
        bellows(g, y, zc + 0.05 + Hh, Rh * 0.6, 0.16 + 0.0004 * c.Um);
      }
      // P1 and P2: the primary bar through the head, a flat pad each side
      g.cylAx([-(Rh + 0.18), y, zm], [Rh + 0.18, y, zm], 0.045, 'alu');
      for (const s of [-1, 1]) tpad(g, s * (Rh + 0.25), y, zm);
      term.push({ a: [-(Rh + 0.33), y, zm], b: [Rh + 0.33, y, zm] });
      ctx.live.push({ k, lowZ: zc, insBase: zb, halfW: Rh });
    });
    return { prims: g.p, term };
  },
});

/* ---- Inductive voltage transformer --------------------------------------------------------- */
const vtTank = c => ({ Rt: Math.min(0.55, 0.3 + 0.0004 * c.Um), Ht: 0.55 + 0.0012 * c.Um });
def({
  type: 'vt', name: 'Voltage transformer (inductive)', short: 'Voltage transformer', group: 'instr', desig: 'T5', role: 'shunt', kind: 'bay',
  params: [SUPH, { k: 'insH', label: 'Insulator height', unit: 'm', min: 0.3, max: 7, step: 0.05, def: c => r2(c.ins * 1.02) },
    { k: 'support', label: SUPPORT.label, opts: SUPPORT.opts, def: c => c.Um <= 170 ? 'common' : 'individual' }, MAT],
  len: (P, c) => Math.max(1.1, 2 * (vtTank(c || { Um: 145 }).Rt + 0.3)),
  build(P, ctx) {
    const g = new Geo(), c = ctx.c, z0 = P.supH, ri = insR(P.insH), term = [], { Rt, Ht } = vtTank(c);
    support(g, ctx, P, [0], z0);
    ctx.ph.forEach((y, k) => {
      // The earthed tank holds the active part; one bushing carries the HV lead down to it
      base(g, y, z0, 2 * Rt + 0.1);
      g.cyl(0, y, z0 + 0.04, Rt, Ht, 'tank');
      g.ring(0, y, z0 + 0.04 + Ht, Rt, 0.025, 'tank');
      tbox(g, Rt + 0.14, y, z0 + 0.12, 0.28, 0.42, 0.4);
      const zb = z0 + 0.04 + Ht;
      flange(g, y, zb, ri.rc * 1.7);
      g.ins(0, y, zb + 0.05, P.insH, ri.r, ri.rc, P.mat);
      const zt = zb + 0.05 + P.insH, Re = 0.17 + 0.0003 * c.Um;
      flange(g, y, zt, ri.rc * 1.7);
      const ztop = bellows(g, y, zt + 0.05, Re, 0.2 + 0.0004 * c.Um);
      g.cyl(0, y, ztop - 0.02, 0.03, 0.12, 'alu');
      term.push({ t: [0, y, ztop + 0.1] });
      ctx.live.push({ k, lowZ: zt, insBase: zb, halfW: Math.max(Re, ri.r) });
    });
    return { prims: g.p, term };
  },
});

/* ---- Capacitor voltage transformer ------------------------------------------------------- */
def({
  type: 'cvt', name: 'Capacitor voltage transformer', short: 'Capacitor VT', group: 'instr', desig: 'T5', role: 'shunt', kind: 'bay',
  params: [SUPH,
    { k: 'stackH', label: 'Capacitor stack height', unit: 'm', min: 0.4, max: 9, step: 0.05, def: c => r2(c.ins * 1.2) },
    { k: 'units', label: 'Capacitor units', min: 1, max: 5, step: 1, def: c => c.Um <= 170 ? 1 : c.Um <= 300 ? 2 : 3 },
    { k: 'support', label: SUPPORT.label, opts: SUPPORT.opts, def: c => c.Um <= 170 ? 'common' : 'individual' }, MAT,
    { k: 'hf', label: 'Carrier (HF) terminal', opts: [['no', 'None'], ['yes', 'Fitted, for a line trap']], def: () => 'no', tip: 'Power line carrier is coupled through the CVT: its HF terminal and earthing switch sit on the terminal box. Fit it where the line has a line trap.' }],
  len: () => 1.2,
  build(P, ctx) {
    const g = new Geo(), c = ctx.c, term = [], n = Math.max(1, Math.round(P.units));
    const D = cvtDims(c, P), z0 = D.z0;
    support(g, ctx, P, [0], z0);
    const uh = P.stackH / n, ri = insR(uh * 1.6), Rc = ri.rc * 1.9;
    ctx.ph.forEach((y, k) => {
      // Electromagnetic unit: an oil tank with the terminal box on its front
      base(g, y, z0, 0.78);
      g.box(0, y, z0 + 0.04, 0.7, 0.62, D.He - 0.05, 'tank');
      g.box(0, y, z0 + D.He - 0.01, 0.76, 0.68, 0.05, 'tank');
      const xb = 0.35 + 0.13, hb = Math.min(0.5, D.He - 0.12);
      tbox(g, xb, y, z0 + 0.1, 0.26, 0.46, hb);
      if (P.hf === 'yes') {
        // The carrier lead-out bushing and its earthing switch on the side of the terminal box
        const zh = z0 + 0.1 + hb * 0.6;
        g.insAx([xb + 0.13, y + 0.12, zh], [xb + 0.34, y + 0.12, zh], 0.05, 0.022, 'porc');
        g.box(xb + 0.19, y - 0.1, zh - 0.12, 0.1, 0.08, 0.16, 'cab');
      }
      // Capacitor divider: stacked units, a flange at each joint, the expansion cap on top
      let z = D.zb;
      flange(g, y, z, Rc);
      z += 0.05;
      for (let i = 0; i < n; i++) {
        g.ins(0, y, z, uh - 0.06, ri.r, ri.rc * 1.4, P.mat);
        flange(g, y, z + uh - 0.06, Rc);
        z += uh;
      }
      g.cyl(0, y, z, Rc, D.cap * 0.75, 'alu', Rc * 0.8);
      g.cyl(0, y, z + D.cap * 0.75, Rc * 0.8, D.cap * 0.25, 'alu', Rc * 0.3);
      g.cyl(0, y, z + D.cap, 0.03, 0.12, 'alu');
      const Rg = 0.3 + 0.0004 * c.Um;
      if (c.Um >= 300) {
        g.ring(0, y, z - 0.25, Rg, 0.04);
        for (let i = 0; i < 3; i++) { const a = i * 2 * Math.PI / 3 + 0.5; g.tube([[0, y, z + 0.02], [Math.cos(a) * Rg, y + Math.sin(a) * Rg, z - 0.25]], 0.015, 'alu'); }
      }
      term.push({ t: [0, y, z + D.cap + 0.12] });
      ctx.live.push({ k, lowZ: z, insBase: D.zb, halfW: c.Um >= 300 ? Rg + 0.04 : Math.max(0.22, ri.r) });
    });
    return { prims: g.p, term };
  },
});
