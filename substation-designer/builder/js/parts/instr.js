/* Instrument transformers: current transformers, inductive voltage transformers and capacitor
   voltage transformers.

   Outlines follow the usual maker drawings for outdoor oil-paper equipment (IEC 61869-2/-3/-5).
   Heights follow the makers' outline tables at 25 mm/kV creepage: GE OSKF and Pfiffner JOF for
   the top-core CT, Pfiffner JOF-T for the hairpin CT, GE OTEF and Pfiffner EOF for the inductive
   VT, GE OTCF for the CVT. A heavier pollution class lengthens the housing. They are there to be
   changed: the chosen maker's outline drawing replaces them at detailed design.

   The secondary leads of the three phases run in conduit to a marshalling box on the support
   (or on its own post beside individual supports), where the CT links and the VT's secondary
   fuses or MCBs sit, and one conduit takes them on to the cable trench.

   Every build() gives back, per phase, its terminals and what the checks use: the lowest live part
   (lowZ), the base of its insulation (insBase, the earthed end) and how far live parts reach
   across the bay from the phase centre line (halfW). */

import { Geo, insR, def, r2, interp, pad, pedestal, support, cabinet, SUPPORT, SUPH, MAT } from './common.js';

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

/* Specific creepage: the pollution class sets how long the housing is (IEC TS 60815). The
   heights below are at 25 mm/kV; a heavier class stretches the insulator in proportion. */
const CREEP = { k: 'creep', label: 'Specific creepage', unit: 'mm/kV', min: 16, max: 53.7, step: 0.1, def: () => 25,
  tip: 'Creepage over Um, chosen for the site\'s pollution (IEC TS 60815-1): 16 light, 20 medium, 25 heavy, 31 very heavy. A coastal or industrial site needs the heavier classes, and the housing grows with it. Sets the insulator height\'s default.' };
const creepK = P => Math.min(1.8, Math.max(0.75, (P.creep || 25) / 25));
// The shortest insulator the lightning impulse level allows, as an arcing distance (m)
const arcMin = c => 0.0017 * (c.LI || 650);

/* CVT outline by Um and its parameters (a line trap mounted on it uses this too). The
   electromagnetic unit works at the divider's intermediate voltage, about 22/√3 kV whatever
   the line, so its tank keeps one size (GE OTCF: 485 mm base at every Um). */
export function cvtDims(c, P) {
  const He = 0.4, z0 = P.supH, zb = z0 + 0.04 + He;
  const top = zb + 0.05 + P.stackH;
  return { He, z0, zb, top, cap: 0.18 };
}
/* The capacitor stack: standard units of 580 to 1383 mm stacked, one to 170 kV, two to 362 kV,
   three above (GE OTCF dimension B). */
const CVT_STACK = [[72.5, 0.58], [123, 0.945], [145, 1.153], [170, 1.383], [245, 2.1], [362, 2.766], [420, 3.46], [550, 4.15]];
export const cvtStack = (c, P) => r2(interp(CVT_STACK, c.Um)[0] * creepK(P || {}));

/* ---- Current transformer ------------------------------------------------------------------ */
/* Details common to the three instrument transformers (outdoor oil-paper units, IEC 61869-1):
   the earthed base with its bolted plate, two lifting lugs, an earthing pad, an oil level
   window, and the secondary terminal box with its conduit going down to the cable trench. */
function itBase(g, y, z0, R, xb, hb = 0.4) {
  // Lifting lugs either side, earthing pad on the side away from the box. The oil level window
  // is up in the head or the bellows cover, where the makers put it (on the CVT, on its EMU).
  for (const s of [-1, 1]) g.box(0, y + s * R, z0 + hb * 0.85, 0.1, 0.03, 0.1, 'steel');
  g.box(-R - 0.01, y, z0 + 0.12, 0.04, 0.1, 0.14, 'steel');
  // Secondary box on the tank flank, gland plate under it
  tbox(g, xb, y, z0 + 0.1, 0.26, 0.4, Math.min(0.42, hb));
}
/* The marshalling box and the secondary conduits. Each phase's conduit leaves its terminal box
   at (xb, y, zg); on a common support they run under the beam to a box bolted to its outer leg,
   on individual supports down each pedestal and under the ground to a box on its own post
   beside the middle phase. One conduit takes the cores on to the cable trench. */
function marshal(g, sup, ctx, xb, zg, z0) {
  const ph = ctx.ph, xm = xb + (sup ? 0 : 0.75);
  const ym = sup ? sup.y0 - sup.w / 2 - 0.22 : 0, zmb = 1.0, hmb = 0.6;
  if (sup) {
    const zr = z0 - sup.bd - 0.12;
    for (const y of ph) g.tube([[xb, y, zg], [xb, y, zr], [xb, ym, zr], [xm, ym, zmb + hmb + 0.04]], 0.022, 'steel');
    for (const zz of [zmb + 0.1, zmb + hmb - 0.1]) g.box(xm, (ym + sup.y0) / 2, zz, 0.06, Math.abs(ym - sup.y0) + 0.05, 0.05, 'galv');
  } else {
    g.cyl(xm, ym, 0, 0.05, zmb, 'galv');
    pad(g, xm, ym, 0.4, 0.15);
    for (const y of ph) g.tube([[xb, y, zg], [xb, y, 0.12], [xb + 0.1, y, -0.25], [xm, ym, -0.25], [xm, ym, 0.2]], 0.022, 'steel');
  }
  cabinet(g, xm, ym, zmb, 0.4, 0.26, hmb);
  g.tube([[xm, ym, zmb], [xm, ym, 0.12], [xm + 0.15, ym, -0.1], [xm + 0.9, ym, -0.35]], 0.03, 'steel');
}
// A ring either side of the primary head or top fitting, for the higher systems
const topRing = (g, y, z, c, R) => c.Um >= 362 && g.ring(0, y, z, R, 0.04);
// Primary terminal: a stem and a flat four-hole pad each side of the head, P1 and P2
function p12(g, y, zm, Rh) {
  g.cylAx([-(Rh + 0.14), y, zm], [Rh + 0.14, y, zm], 0.05, 'alu');
  for (const s of [-1, 1]) {
    g.cylAx([s * Rh, y, zm], [s * (Rh + 0.12), y, zm], 0.07, 'alu');
    tpad(g, s * (Rh + 0.2), y, zm);
    g.box(s * (Rh + 0.2), y, zm - 0.07, 0.16, 0.12, 0.012, 'steel');
  }
}

/* Top-core CT: P1/P2 centre above the base plate by Um (GE OSKF dimension B, Pfiffner JOF),
   and the base and head sizes; the insulator takes what is left. Hairpin CT: the overall height
   (Pfiffner JOF-T 1386 mm to 36 kV and 1580 mm at 72.5 kV, then about a top-core CT's) with a
   squat core tank, a small head and a fat hollow insulator round the U-shaped primary. */
const CT_B = [[36, 1.15], [72.5, 1.46], [145, 2.0], [245, 2.86], [362, 3.63], [420, 3.87], [550, 4.58]];
const CT_T = [[36, 1.386], [72.5, 1.58], [145, 2.45], [245, 3.4], [362, 4.4], [420, 4.8], [550, 5.6]];
const ctHead = c => ({ Hb: 0.25 + 0.0005 * c.Um, Hh: 0.38 + 0.0011 * c.Um });
const ctTank = c => ({ Rt: Math.min(0.6, 0.3 + 0.0005 * c.Um), Ht: 0.3 + 0.0007 * c.Um, Hh: 0.2 + 0.0006 * c.Um, hbl: 0.12 + 0.0004 * c.Um });
function ctInsH(c, P) {
  let h;
  if (P.variant === 'tank') {
    const t = ctTank(c), Rh = (P.headD || 0.4 + 0.0008 * c.Um) / 2;
    h = interp(CT_T, c.Um)[0] - (0.04 + t.Ht + 0.1 + t.Hh + t.hbl + Rh * 0.7 * 0.45);
  } else {
    const t = ctHead(c);
    h = interp(CT_B, c.Um)[0] - (0.26 + t.Hb + 0.65 * t.Hh);
  }
  return r2(Math.max(arcMin(c), h) * creepK(P));
}

def({
  type: 'ct', name: 'Current transformer', short: 'Current transformer', group: 'instr', desig: 'T1', role: 'series', kind: 'bay',
  params: [
    { k: 'variant', label: 'Design', opts: [['head', 'Top core (head)'], ['tank', 'Hairpin (tank)']], def: () => 'head', tip: '' , tipOpts: {
      head: 'The cores sit in a head on top of the insulator, with the primary terminals on either side of it.',
      tank: 'The cores sit in a tank at the bottom; the primary conductor runs down the insulator and back in a hairpin.' } },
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
      // Primary reconnection (series/parallel) housing on the head flank, its two link plates
      // bolted on the face
      g.box(0, y - Rh - 0.04, zm, 0.34, 0.1, 0.2, 'cab');
      for (const s of [-1, 1]) g.box(s * 0.09, y - Rh - 0.1, zm, 0.1, 0.012, 0.12, 'alu');
      // A ring on the head where the maker fits one: from 245 kV on the hairpin (small head,
      // field concentrates), from 362 kV on the top-core head
      const ringR = (P.variant === 'tank' ? c.Um >= 245 : c.Um >= 362) ? Rh * 0.85 : 0;
      if (ringR) g.ring(0, y, ztop - 0.1, ringR, 0.04);
      term.push({ a: [-(Rh + 0.33), y, zm], b: [Rh + 0.33, y, zm] });
      ctx.live.push({ k, lowZ: zc, insBase: zb, halfW: Math.max(Rh + 0.14, ringR ? ringR + 0.04 : 0) });
    });
    marshal(g, sup, ctx, xbs, z0 + 0.06, z0);
    return { prims: g.p, term };
  },
});

/* ---- Inductive voltage transformer --------------------------------------------------------- */
/* Inductive VT: overall height A by Um (GE OTEF, Pfiffner EOF) and the primary terminal on the
   head under the bellows cover, A less 120 mm to 170 kV, 300 mm at 245 kV, 500 mm at 420 kV. */
const VT_A = [[36, 1.15], [72.5, 1.49], [145, 2.2], [245, 3.4], [362, 4.79], [420, 5.29], [550, 6.0]];
const VT_AB = [[170, 0.12], [245, 0.3], [420, 0.5], [550, 0.55]];
const vtTank = c => ({ Rt: Math.min(0.55, 0.3 + 0.0004 * c.Um), Ht: 0.4 + 0.0008 * c.Um });
const vtInsH = (c, P) => r2(Math.max(arcMin(c) * 0.9, interp(VT_A, c.Um)[0] - interp(VT_AB, c.Um)[0] - 0.24 - vtTank(c).Ht) * creepK(P));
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

/* ---- Capacitor voltage transformer ------------------------------------------------------- */
// Capacitance of the divider in pF: higher on the lower systems, where the stack is shorter.
const cvtC = c => c.Um <= 72.5 ? 10000 : c.Um <= 170 ? 8800 : c.Um <= 245 ? 6600 : c.Um <= 362 ? 5500 : 4400;
def({
  type: 'cvt', name: 'Capacitor voltage transformer', short: 'Capacitor VT', group: 'instr', desig: 'T5', role: 'shunt', kind: 'bay',
  params: [SUPH, CREEP,
    { k: 'stackH', label: 'Capacitor stack height', unit: 'm', min: 0.4, max: 9, step: 0.05, def: (c, P) => cvtStack(c, P), tip: 'Standard capacitor units stacked: the makers\' unit lengths at 25 mm/kV, longer for a heavier pollution class. CVTs are made from 72.5 kV (IEC 61869-5); below it use an inductive VT.' },
    { k: 'units', label: 'Capacitor units', min: 1, max: 5, step: 1, def: c => c.Um <= 170 ? 1 : c.Um <= 362 ? 2 : 3 },
    { k: 'support', label: SUPPORT.label, opts: SUPPORT.opts, def: c => c.Um <= 170 ? 'common' : 'individual' }, MAT,
    { k: 'hf', label: 'Carrier (HF) terminal', opts: [['no', 'None'], ['yes', 'Fitted on every phase'], ['L1L2', 'On L1 and L2'], ['L2L3', 'On L2 and L3'], ['L1L3', 'On L1 and L3'], ['L1', 'On L1'], ['L2', 'On L2'], ['L3', 'On L3']], def: () => 'no', tip: 'Power line carrier is coupled through the CVT: the carrier entrance bushing, its earthing switch, the drain coil and spark gap sit in the terminal box, and a coaxial cable leaves through its gland plate. Fit it where the line has a line trap; a line bay drawn with a trap has it.' },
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
