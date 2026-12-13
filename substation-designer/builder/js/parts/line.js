/* Surge arresters, line traps, post insulators and cable sealing ends.

   Outlines follow the makers' outline drawings: station-class metal-oxide arresters (IEC 60099-4,
   applied to IEC 60099-5; the Siemens 3EL and Hitachi Energy PEXLIM families), air-core line traps
   (IEC 60353; Trench), station post insulators (IEC 60273) and outdoor cable terminations
   (IEC 60840 / IEC 62067). Sizes are typical orders by Um, there to be changed: the chosen maker's
   outline drawing replaces them at detailed design.

   Every build() gives back, per phase, its terminals and what the checks use: the lowest live part
   (lowZ), the base of its insulation (insBase, the earthed end) and how far live parts reach
   across the bay from the phase centre line (halfW). These four types are also defined in
   instr.js; this file is loaded after it and takes their place. */

import { Geo, insR, def, r2, interp, pad, pedestal, support, SUPPORT, SUPH, MAT } from './common.js';
import { cvtDims } from './instr.js';

// A metal flange, a thin disc, at height z.
const flange = (g, y, z, r, m = 'alu', h = 0.05) => g.cyl(0, y, z, r, h, m);
// A flat terminal pad centred at x, at height z.
const tpad = (g, x, y, z, m = 'alu') => g.box(x, y, z - 0.015, 0.16, 0.12, 0.03, m);
// A steel base plate the equipment bolts to on its support, from z.
const base = (g, y, z, s = 0.6) => g.box(0, y, z, s, s, 0.04, 'steel');
// Three points spaced evenly on a circle of radius R (a tripod), from angle a0.
const tri = (R, a0 = Math.PI / 2) => [0, 1, 2].map(i => [Math.cos(a0 + i * 2 * Math.PI / 3) * R, Math.sin(a0 + i * 2 * Math.PI / 3) * R]);

/* ---- Surge arrester ------------------------------------------------------------------------
   Rated voltage Ur by Um (earthed neutral systems, about 0.8 Um) and the housing height of a
   station arrester of that Ur (a higher Ur is taller in proportion). Class SL, SM or SH is the
   line discharge class of IEC 60099-4:2014. */
const SA_UR = [[36, 30], [72.5, 60], [123, 108], [145, 120], [170, 144], [245, 198], [300, 240], [362, 288], [420, 336], [550, 420]];
const SA_H = [[36, 0.55], [72.5, 0.9], [123, 1.3], [145, 1.5], [170, 1.75], [245, 2.35], [300, 2.85], [362, 3.3], [420, 3.85], [550, 4.9]];
const saUr = c => Math.round(interp(SA_UR, c.Um)[0]);
def({
  type: 'sa', name: 'Surge arrester', short: 'Surge arrester', group: 'protect', desig: 'F1', role: 'shunt', kind: 'bay',
  params: [SUPH,
    { k: 'Ur', label: 'Rated voltage Ur', unit: 'kV', min: 10, max: 700, step: 1, def: c => saUr(c), tip: 'Rated voltage of the arrester, about 0.8 Um on an earthed system. A higher Ur gives a taller arrester.' },
    { k: 'cls', label: 'Class', opts: [['SL', 'Station, SL'], ['SM', 'Station, SM'], ['SH', 'Station, SH']], def: c => c.Um <= 72.5 ? 'SL' : c.Um <= 245 ? 'SM' : 'SH', tip: 'Line discharge class of IEC 60099-4:2014: the energy it takes in one discharge. SL light, SM medium, SH heavy (long lines, cable ends, high Um).' },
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
      for (let i = 0; i < n; i++) {
        g.ins(0, y, z, uh - 0.06, r, rc, P.mat);
        // Each unit ends in a cast flange; the joint between units is bolted
        flange(g, y, z + uh - 0.06, Rf, 'alu', 0.06);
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
      g.tube([[Rf * 1.25, y, z0 + 0.16], [xc, y, z0 + 0.1], [xc, y, zc + 0.22]], 0.012, 'cu');
      g.tube([[xc, y, zc], [xc, y, 0.15], [xc + 0.1, y, 0], [xc + 0.1, y, -0.4]], 0.012, 'cu');
      term.push({ t: [0, y, z + 0.17] });
      ctx.live.push({ k, lowZ: z, insBase: zb, halfW: big ? Rg + 0.04 : r });
    });
    return { prims: g.p, term };
  },
});

/* ---- Line trap -----------------------------------------------------------------------------
   An air-core coil (IEC 60353): an open aluminium winding between a top and a bottom spider, a
   bird barrier over the top, the tuning device inside. The size follows the rated current Ir and
   the inductance (0.5 mH, or 1 mH on the higher voltages). */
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
    { k: 'Ir', label: 'Rated current', unit: 'A', min: 100, max: 6300, step: 50, def: c => c.Irf || 2000, tip: 'Continuous current the winding carries. A higher current means a thicker, taller coil.' },
    { k: 'mH', label: 'Inductance', unit: 'mH', min: 0.1, max: 2, step: 0.1, def: c => c.Um >= 245 ? 1.0 : 0.5, tip: 'Main coil inductance. 0.5 mH is usual to 170 kV, 1 mH above.' },
    { k: 'insH', label: 'Pedestal insulators', unit: 'm', min: 0.3, max: 6, step: 0.05, def: c => r2(c.ins) },
    { k: 'coilD', label: 'Coil diameter', unit: 'm', min: 0.4, max: 3, step: 0.05, def: (c, P) => r2(0.45 + 0.00025 * P.Ir + 0.1 * P.mH) },
    { k: 'coilH', label: 'Coil height', unit: 'm', min: 0.3, max: 3, step: 0.05, def: (c, P) => r2(0.45 + 0.18 * P.mH + 0.00012 * P.Ir) },
    MAT],
  len: P => P.coilD + 0.7,
  build(P, ctx) {
    const g = new Geo(), c = ctx.c, z0 = P.supH, term = [], R = P.coilD / 2, ri = insR(P.insH);
    const big = c.Um >= 245;
    // The coil from zc: a spider top and bottom, the winding with its spacer bands, a bird barrier
    // cone over the top, corona rings at its ends, the terminal pads (busbar side at the bottom,
    // line side at the top, where the CVT and the line come in)
    const coil = (y, zc) => {
      const zt = zc + 0.06 + P.coilH;
      for (const zz of [zc, zt]) {
        g.cyl(0, y, zz, 0.12, 0.06, 'alu');
        for (let i = 0; i < 3; i++) g.box(0, y, zz, 2 * R * 0.98, 0.07, 0.06, 'alu', i * Math.PI / 3);
      }
      g.cyl(0, y, zc + 0.06, R, P.coilH, 'coil');
      for (const f of [1 / 3, 2 / 3]) g.ring(0, y, zc + 0.06 + P.coilH * f, R, 0.012);
      g.cyl(0, y, zt + 0.06, R * 0.97, 0.12, 'alu', R * 0.25);
      if (big) { g.ring(0, y, zt + 0.03, R + 0.06, 0.04); g.ring(0, y, zc + 0.03, R + 0.06, 0.04); }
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
        for (const [dx, dy] of tri(R * 0.6)) g.tube([[0, y, zs], [dx, y + dy, zy]], 0.02, 'alu');
        zc = zy - 0.12 - P.coilH;
        insBase = P.baseZ - 0.15;
      } else {
        // Its own pedestal with a tripod head, three post insulators to the bottom spider
        pedestal(g, 0, y, z0);
        g.cyl(0, y, z0, R * 0.62, 0.04, 'steel');
        for (const [dx, dy] of tri(R * 0.55)) g.ins(dx, y + dy, z0 + 0.04, P.insH, ri.r * 0.8, ri.rc * 0.8, P.mat);
        zc = z0 + 0.04 + P.insH;
        insBase = z0;
      }
      const [a, b] = coil(y, zc);
      term.push({ a, b });
      ctx.live.push({ k, lowZ: zc, insBase, halfW: R + (big ? 0.1 : 0.04) });
    });
    return { prims: g.p, term };
  },
});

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
    support(g, ctx, P, [0], z0);
    ctx.ph.forEach((y, k) => {
      // Station post: cast base flange with its bolt heads, the post units, the cap, a clamp fitting
      flange(g, y, z0, ri.rc * 2, 'steel');
      for (const [dx, dy] of tri(ri.rc * 1.6)) g.cyl(dx, y + dy, z0 + 0.05, 0.015, 0.02, 'steel');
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
      const big = c.Um >= 245, Rr = 0.28 + 0.0004 * c.Um;
      if (big) g.ring(0, y, zt + 0.08, Rr, 0.02);
      const t = [0, y, zt + 0.25];
      term.push({ a: t, b: t, t });
      ctx.live.push({ k, lowZ: zt, insBase: z0, halfW: Math.max(0.16, ri.r, big ? Rr + 0.03 : 0) });
    });
    return { prims: g.p, term };
  },
});

/* ---- Cable sealing end ---------------------------------------------------------------------
   The cable size follows the feeder current: one copper XLPE cable per phase up to about 1.4 kA
   (conductor sizes from IEC 60228), more cables in parallel above that. */
/* A cable is sized for the circuit it carries, not for the switchgear rating: about half the
   feeder bay's rated current, single-core copper XLPE laid in trefoil. */
function cableText(c) {
  const I = c.Irf ? Math.max(400, c.Irf * 0.5) : 800, A = [[450, 240], [600, 400], [800, 630], [900, 800], [1000, 1000], [1100, 1200], [1250, 1600], [1400, 2000], [1600, 2500]];
  const n = Math.max(1, Math.ceil(I / 1600)), per = I / n, a = (A.find(r => per <= r[0]) || A[A.length - 1])[1];
  return n + ' × ' + a + ' mm² Cu XLPE';
}
def({
  type: 'cse', name: 'Cable sealing end', short: 'Cable sealing end', group: 'line', desig: 'X1', role: 'end', kind: 'bay',
  params: [SUPH, { k: 'insH', label: 'Termination height', unit: 'm', min: 0.3, max: 8, step: 0.05, def: c => r2(c.ins * 1.25) },
    { k: 'cable', label: 'Cable', text: true, def: c => cableText(c), tip: 'Cable per phase: number and conductor size, e.g. 1 × 1000 mm² Cu XLPE. Sets the cable drawn.' },
    { k: 'support', label: SUPPORT.label, opts: SUPPORT.opts, def: c => c.Um <= 170 ? 'common' : 'individual' },
    { k: 'guard', label: 'Anti-climb guard', opts: [['no', 'None'], ['mesh', 'Mesh guard round the structure']], def: () => 'no', tip: 'A mesh screen round the foot of the support, so no one climbs to the live terminations.' },
    MAT],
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
    // Mesh guard on the four sides, below the live terminations
    if (P.guard === 'mesh') {
      const gh = Math.min(2.4, z0 - 0.3), xa = -(hx + 0.4), xb = lb[0] + 0.55, ya = yLo - 1.1, yb = yHi + 1.1;
      g.box((xa + xb) / 2, ya, 0, xb - xa, 0.03, gh, 'fence');
      g.box((xa + xb) / 2, yb, 0, xb - xa, 0.03, gh, 'fence');
      g.box(xa, (ya + yb) / 2, 0, 0.03, yb - ya, gh, 'fence');
      g.box(xb, (ya + yb) / 2, 0, 0.03, yb - ya, gh, 'fence');
    }
    const Rf = ri.rc * 1.9, m = /(\d+)\s*[×x]\s*(\d+)/.exec(P.cable || ''), area = m ? +m[2] : 1000;
    const rCab = Math.max(0.025, 0.036 + 0.00009 * c.Um + 0.00002 * (area - 1000));
    ph.forEach((y, k) => {
      // A stool from the platform to the mounting plate; the termination base stands off it on
      // small insulators, so the cable sheath is bonded only through the link box
      g.box(0, y, zp + 0.04, 0.5, 0.5, 0.04, 'steel');
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) g.box(sx * 0.21, y + sy * 0.21, zp + 0.08, 0.06, 0.06, z0 - zp - 0.3, 'steel');
      g.box(0, y, z0 - 0.22, 0.5, 0.5, 0.04, 'steel');
      for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + i * Math.PI / 2; g.ins(Math.cos(a) * 0.16, y + Math.sin(a) * 0.16, z0 - 0.18, 0.13, 0.04, 0.022, 'poly'); }
      g.cyl(0, y, z0 - 0.05, Rf * 1.15, 0.05, 'alu');
      // Gland and stress cone housing under the base plate, the cable sheath above its gland
      g.cyl(0, y, z0 - 0.6, 0.08, 0.55, 'alu', 0.12);
      g.cyl(0, y, z0 - 0.66, rCab * 1.3, 0.06, 'alu');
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
      g.tube([[0, y, z0 - 0.66], [0, y, 0], [0, y, -0.9], [0.25, y, -1.15], [1.6, y, -1.2]], rCab, 'cable');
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
