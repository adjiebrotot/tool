/* Voltage transformer (inductive) (vt): one component of the library, in a file of its own (library.js gathers them).
   What it shares with the other instrument transformers is in instr.js.

   The active part (iron core, secondary windings on it, the primary winding outside them) sits in
   an earthed housing at the foot. The primary winding's line end comes up through a graded
   bushing inside the insulator to the primary terminal on top; its other end, N, is earthed in the
   secondary terminal box beside the secondaries (IEC 61869-3). Two insulating media are made:

   - Oil-paper (GE OTEF, Pfiffner EOF, Hitachi Energy EMF, Arteche UTE, Trench VEOT): a bolted
     tank, and a head on the insulator where the oil expands into a metal bellows under a cover,
     with the oil level shown behind a window in the cover and a pressure relief plate on top.
   - SF6 gas (Pfiffner EGF, Trench SVS, Hitachi Energy TVI): a cast aluminium pressure housing at
     the foot with a temperature compensated density monitor under a sun cover, its test
     connection and a filling valve, a composite insulator, and a rupture disc under a metal
     cover on top, beside the primary terminal (B only some 25 mm under the overall height A).

   Both carry lifting lugs, two earthing pads, a sealable drain or filling valve and the rating
   plate, and stand on a base plate bolted down at its corners. */

import { Detail, bolt, boltCircle, dial, face } from './detail.js';
import { def, SUPH, SUPPORT, MAT, Geo, insR, support, interp, r2 } from './common.js';
import { CREEP, vtInsH, vtTank, VT_AB, base, flange, tpad, tbox, topRing, marshal, casting, housing, plate } from './instr.js';

/* Base of the housing, square across, by Um (m): Pfiffner EOF 360 to 72.5 kV, 520 to 170 kV,
   660 at 245 kV; GE OTEF 484 to 145 kV, 550 to 245 kV, 912 at 420 kV. Taken between the two.
   The SF6 foot housing is bigger (Pfiffner EGF 730 to 300 kV, 1075 from 330 kV). */
const VT_W = [[36, 0.42], [72.5, 0.44], [145, 0.52], [170, 0.54], [245, 0.64], [362, 0.86], [420, 0.9], [550, 0.98]];
const VT_WG = [[72.5, 0.6], [145, 0.64], [245, 0.73], [300, 0.73], [330, 1.07], [550, 1.07]];
// Overall height of the SF6 type at 25 mm/kV (EGF A: 3930 to 300 kV, 4993 at 330 and 362, 5353
// at 420, 6183 at 550 kV; below 245 kV, about the oil type's).
const VT_AG = [[36, 1.2], [72.5, 1.55], [145, 2.25], [245, 3.93], [300, 3.93], [330, 4.99], [362, 4.99], [420, 5.35], [550, 6.18]];
const creepK = P => Math.min(1.8, Math.max(0.75, (P.creep || 25) / 25));
const gasFoot = c => ({ W: interp(VT_WG, c.Um)[0], H: 0.5 + 0.0007 * c.Um });
const GAS_TOP = 0.16;   // head casting and rupture disc cover above the insulator's top flange
const gasInsH = (c, P) => r2(Math.max(0.0017 * (c.LI || 650) * 0.9,
  interp(VT_AG, c.Um)[0] - 0.04 - gasFoot(c).H - 0.1 - GAS_TOP) * creepK(P));

def({
  type: 'vt', name: 'Voltage transformer (inductive)', short: 'Voltage transformer', group: 'instr', desig: 'T5', role: 'shunt', kind: 'bay',
  params: [
    { k: 'medium', label: 'Insulation medium', opts: [['oil', 'Oil-paper'], ['sf6', 'SF6 gas']], def: () => 'oil', tip: '', tipOpts: {
      oil: 'a bolted tank at the foot, and a head with the oil expansion bellows, its level window and a pressure relief plate.',
      sf6: 'a cast pressure housing at the foot with a density monitor and filling valve, a composite insulator and a rupture disc on top.' } },
    SUPH, CREEP,
    { k: 'insH', label: 'Insulator height', unit: 'm', min: 0.3, max: 7, step: 0.05, def: (c, P) => P.medium === 'sf6' ? gasInsH(c, P) : vtInsH(c, P), tip: 'Flange to flange. The default gives the makers\' overall height at this voltage and creepage.' },
    { k: 'support', label: SUPPORT.label, opts: SUPPORT.opts, def: c => c.Um <= 170 ? 'common' : 'individual' },
    Object.assign({}, MAT, { def: (c, P) => P.medium === 'sf6' ? 'poly' : 'porc' }),
    { k: 'ratio', label: 'Ratio', text: true, def: c => `${c.kv}/√3 : 0.11/√3 : 0.11/√3 kV`, tip: 'Primary over the secondary windings, in kV.' },
    { k: 'cls', label: 'Class', text: true, def: () => '0.2/3P', tip: 'Metering class, then protection class.' }],
  // The bay keeps the length it always had, so yards laid out before keep their spacing
  len: (P, c) => Math.max(1.1, 2 * (vtTank(c || { Um: 145 }).Rt + 0.3)),
  build(P, ctx) {
    const g = new Geo(), c = ctx.c, z0 = P.supH, ri = insR(P.insH), term = [], gas = P.medium === 'sf6';
    const W = gas ? gasFoot(c).W : interp(VT_W, c.Um)[0], Hf = gas ? gasFoot(c).H : vtTank(c).Ht;
    const xb = W / 2 + 0.13;
    const sup = support(g, ctx, P, [0], z0);
    ctx.ph.forEach((y, k) => {
      const zb = foot(g, y, z0, W, Hf, ri, gas);
      flange(g, y, zb, ri.rc * 1.7);
      housing(g, y, zb + 0.05, P.insH, ri, P.mat, gas ? [1, 1] : [1.06, 0.94]);
      const zt = zb + 0.05 + P.insH;
      flange(g, y, zt, ri.rc * 1.7);
      const h = gas ? gasHead(g, y, zt + 0.05, ri, c) : oilHead(g, y, zt + 0.05, c);
      topRing(g, y, h.ztop - 0.15, c, h.Re + 0.2);
      term.push({ t: h.t });
      ctx.live.push({ k, lowZ: zt, insBase: zb, halfW: Math.max(h.Re + 0.32, ri.r, c.Um >= 362 ? h.Re + 0.24 : 0) });
      // Secondary terminal box: the secondaries, the primary's earthed end N with its link, the
      // fuses or MCBs; a side-opening cover on captive screws, the rating plate on its flank
      const hb = Math.min(0.42, Hf * 0.72), db = Math.min(0.4, W * 0.8), zx = z0 + 0.1;
      tbox(g, xb, y, zx, 0.26, db, hb);
      const d = new Detail(g);
      for (const v of [-1, 1]) for (const u of [0.08, 0.92]) bolt(g, [xb + 0.13, y + v * (db / 2 - 0.025), zx + hb * u], [1, 0, 0], 0.008);
      const ph = Math.min(0.11, hb * 0.32);
      plate(g, [xb, y - db / 2 - 0.001, zx + hb * 0.5], [0, -1, 0], ph * 1.5, ph);
    });
    marshal(g, sup, ctx, xb, z0 + 0.1, z0);
    return { prims: g.p, term };
  },
});

/* The foot: base plate bolted down at its corners, the housing, its lifting lugs, earthing pads
   and drain or filling valve, and the drainage collar the insulator flange stands on (rain runs
   off the sealing faces). Gives back the level of the insulator's bottom flange. */
function foot(g, y, z0, W, Hf, ri, gas) {
  const d = new Detail(g), a = W / 2 + 0.035, zh = z0 + 0.04;
  base(g, y, z0, W + 0.14);
  for (const u of [-1, 1]) for (const v of [-1, 1]) {
    d.cyl(u * a, y + v * a, z0 + 0.04, 0.026, 0.006, 'steelw');
    bolt(g, [u * a, y + v * a, z0 + 0.046], [0, 0, 1], 0.012);
  }
  if (gas) {
    // Cast aluminium pressure housing: a drum with a ribbed foot flange and a bolted top flange
    const R = W / 2;
    casting(g, y, zh, [[0, R + 0.02], [0.04, R + 0.02, 0.008], [0.05, R], [Hf * 0.4, R], [Hf - 0.15, R, 0.02], [Hf - 0.12, R + 0.02]], 'alu', [[0, 0.05, R + 0.02], [0.05, Hf - 0.17, R]]);
    for (let i = 0; i < 8; i++) {
      const t = (i + 0.5) * Math.PI / 4;
      d.box(Math.cos(t) * (R + 0.008), y + Math.sin(t) * (R + 0.008), zh + 0.05, 0.016, 0.06, 0.12, 'alu', t);
    }
    g.cyl(0, y, zh + Hf - 0.12, R + 0.025, 0.04, 'alu');
    boltCircle(g, [0, y, zh + Hf - 0.08], R + 0.005, 16, [0, 0, 1], 0.01);
    casting(g, y, zh + Hf - 0.08, [[0, R * 0.92], [0.035, R * 0.8, 0.04], [0.08, ri.rc * 1.9, 0.02], [0.08, 0]], 'alu', [[0, 0.08, R * 0.92, ri.rc * 2.1]]);
    // Density monitor on the face along the bay, under its solid sun cover, the test connection
    // under it and the sealable filling valve beside it
    const xm = -R - 0.05, zm = zh + Hf * 0.52;
    d.cylAx([-R + 0.02, y, zm], [xm + 0.012, y, zm], 0.022, 'steel');
    dial(g, [xm, y, zm], [-1, 0, 0], 0.05);
    const F = face(g, [-R - 0.02, y, zm - 0.09], [-1, 0, 0]);
    F.panel(0, 0.19, 0.17, 0.012, 0, 0.11, 'alu');
    for (const u of [-1, 1]) F.panel(u * 0.079, 0, 0.012, 0.19, 0, 0.11, 'alu');
    d.cylAx([-R + 0.02, y, zm - 0.12], [-R - 0.06, y, zm - 0.12], 0.012, 'brass');
    d.cylAx([-R - 0.06, y, zm - 0.12], [-R - 0.08, y, zm - 0.12], 0.018, 'brass').hex = true;
    d.cylAx([-R + 0.02, y + 0.15, zm - 0.04], [-R - 0.05, y + 0.15, zm - 0.04], 0.016, 'brass');
    d.cylAx([-R - 0.05, y + 0.15, zm - 0.04], [-R - 0.085, y + 0.15, zm - 0.04], 0.022, 'steelw');
    // Lifting lugs on the top flange, either side across the bay
    for (const v of [-1, 1]) lug(g, 0, y + v * (R + 0.02), zh + Hf - 0.2, [0, v, 0]);
    // Earthing pads, diagonally opposite at the foot
    for (const v of [-1, 1]) earthPad(g, v * 0.3 * R, y + v * R * 0.95, zh + 0.1, [0, v, 0]);
    return zh + Hf;
  }
  // Welded steel tank with rounded corners, a gasketed cover bolted all round
  const Ht = Hf * 0.85, rc = Math.min(0.06, W * 0.12);
  g.box(0, y, zh, W, W - 2 * rc, Ht, 'tank');
  g.box(0, y, zh, W - 2 * rc, W, Ht, 'tank');
  for (const u of [-1, 1]) for (const v of [-1, 1]) g.cyl(u * (W / 2 - rc), y + v * (W / 2 - rc), zh, rc, Ht, 'tank');
  d.box(0, y, zh + 0.03, W + 0.012, W - 2 * rc + 0.012, 0.025, 'tank');
  d.box(0, y, zh + 0.03, W - 2 * rc + 0.012, W + 0.012, 0.025, 'tank');
  g.box(0, y, zh + Ht, W + 0.05, W + 0.05, 0.03, 'tank');
  d.box(0, y, zh + Ht - 0.006, W + 0.03, W + 0.03, 0.006, 'rubber');
  const nb = Math.max(2, Math.round(W / 0.17));
  for (let i = 0; i <= nb; i++) {
    const t = -1 + 2 * i / nb;
    for (const s of [-1, 1]) {
      bolt(g, [t * (W / 2 + 0.008), y + s * (W / 2 + 0.008), zh + Ht + 0.03], [0, 0, 1], 0.009);
      if (i > 0 && i < nb) bolt(g, [s * (W / 2 + 0.008), y + t * (W / 2 + 0.008), zh + Ht + 0.03], [0, 0, 1], 0.009);
    }
  }
  // Drainage collar: a raised, sloping boss the insulator flange sits on
  const zc = zh + Ht + 0.03, hc = Hf - Ht - 0.03;
  casting(g, y, zc, [[0, ri.rc * 2.6], [hc * 0.12, ri.rc * 2.5, 0.01], [hc * 0.45, ri.rc * 1.75, 0.04], [hc * 0.85, ri.rc * 1.75], [hc, ri.rc * 1.8, 0.01], [hc, 0]], 'tank', [[0, hc * 0.35, ri.rc * 2.6, ri.rc * 2.0], [hc * 0.35, hc * 0.65, ri.rc * 1.85]]);
  // Lifting lugs at the cover's corners, across the bay
  for (const u of [-1, 1]) for (const v of [-1, 1]) lug(g, u * (W / 2 - 0.07), y + v * W / 2, zh + Ht - 0.1, [0, v, 0]);
  // Sealable oil drain valve low on the face along the bay, its cap wired shut
  const zv = zh + 0.07, xv = -W / 2, yv = y + W * 0.22;
  d.cylAx([xv, yv, zv], [xv - 0.05, yv, zv], 0.022, 'steel');
  d.cylAx([xv - 0.05, yv, zv], [xv - 0.075, yv, zv], 0.03, 'steel').hex = true;
  d.cylAx([xv - 0.075, yv, zv], [xv - 0.1, yv, zv], 0.022, 'brass');
  // Earthing pads, diagonally opposite at the foot
  earthPad(g, xv, y - W * 0.25, zh + 0.08, [-1, 0, 0]);
  earthPad(g, -xv, y + W * 0.3, zh + 0.08, [1, 0, 0]);
  return zc + hc;
}
// A lifting lug: a plate standing out from the side, with its eye.
function lug(g, x, y, z, n) {
  const d = new Detail(g), t = [-n[1], n[0], 0];
  g.box(x + n[0] * 0.025, y + n[1] * 0.025, z, 0.012 + 0.038 * Math.abs(n[0]), 0.012 + 0.038 * Math.abs(n[1]), 0.09, 'steel');
  const e = [x + n[0] * 0.03, y + n[1] * 0.03, z + 0.055];
  d.cylAx([e[0] - t[0] * 0.008, e[1] - t[1] * 0.008, e[2]], [e[0] + t[0] * 0.008, e[1] + t[1] * 0.008, e[2]], 0.014, 'steelw');
}
// An earthing pad: a flat plate standing off the side, drilled for two bolts, with its sign.
function earthPad(g, x, y, z, n) {
  const d = new Detail(g), t = [-n[1], n[0], 0];
  g.box(x + n[0] * 0.02, y + n[1] * 0.02, z, Math.abs(n[0]) ? 0.04 : 0.1, Math.abs(n[1]) ? 0.04 : 0.1, 0.06, 'steel');
  for (const s of [-1, 1]) bolt(g, [x + n[0] * 0.04 + t[0] * s * 0.025, y + n[1] * 0.04 + t[1] * s * 0.025, z + 0.03], n, 0.009);
  d.box(x + n[0] * 0.003 + t[0] * 0.075, y + n[1] * 0.003 + t[1] * 0.075, z + 0.02, Math.abs(n[0]) ? 0.004 : 0.03, Math.abs(n[1]) ? 0.004 : 0.03, 0.03, 'sign');
}

/* Oil head: a cast head on the insulator's top flange with the primary terminal out of its
   side; above it the cover over the metal bellows (Viton membrane to 72.5 kV, a stainless cell
   above). The window in the cover shows a float marker between MIN and MAX; the pressure relief
   plate is bolted on the top. */
function oilHead(g, y, zh, c) {
  const d = new Detail(g), Re = 0.17 + 0.0003 * c.Um, AB = interp(VT_AB, c.Um)[0];
  const zp = zh + 0.1;
  casting(g, y, zh, [[0, Re + 0.005], [0.03, Re + 0.03, 0.02], [0.16, Re + 0.022, 0.015], [0.175, Re + 0.035, 0.005], [0.2, Re + 0.035, 0.006], [0.2, Re * 0.9]], 'alu', [[0, 0.2, Re + 0.03, Re + 0.01]]);
  boltCircle(g, [0, y, zh + 0.2], Re + 0.02, 12, [0, 0, 1], 0.007);
  for (const v of [-1, 1]) lug(g, 0, y + v * (Re + 0.01), zh + 0.06, [0, v, 0]);
  g.cylAx([Re, y, zp], [Re + 0.16, y, zp], 0.035, 'alu');
  d.cylAx([Re + 0.005, y, zp], [Re + 0.03, y, zp], 0.055, 'alu');
  tpad(g, Re + 0.24, y, zp);
  // The bellows cover, with its window and scale on the side away from the terminal
  const zc = zh + 0.2, hc = Math.max(0.1, AB - 0.1 - Re * 0.45);
  const zd = zc + hc, hd = Re * 0.3;
  casting(g, y, zc, [[0, Re * 1.0], [hc - 0.03, Re * 1.0], [hc - 0.018, Re + 0.008, 0.006], [hc - 0.004, Re + 0.008, 0.006], [hc + 0.008, Re], [hc + hd * 0.3, Re, Re * 0.2], [hc + hd, Re * 0.5, Re * 0.15], [hc + hd, 0]], 'alu', [[0, hc, Re], [hc, hd, Re, Re * 0.42]]);
  const F = face(g, [-Re + 0.004, y, zc + hc * 0.12], [-1, 0, 0]), wh = hc * 0.72;
  F.panel(0, 0, 0.07, wh + 0.02, 0, 0.012, 'steelw');
  F.panel(0, 0.01, 0.045, wh, 0.006, 0.01, 'glass');
  F.panel(0, 0.01 + wh * 0.6, 0.04, 0.018, 0.012, 0.008, 'indC');
  for (const f of [0.15, 0.85]) F.panel(0.042, 0.01 + wh * f, 0.018, 0.006, 0.006, 0.004, 'steelw');
  // Dome, the pressure relief plate on top
  g.cyl(0, y, zd + hd, Re * 0.42, 0.025, 'alu');
  boltCircle(g, [0, y, zd + hd + 0.025], Re * 0.34, 6, [0, 0, 1], 0.008);
  d.cyl(0, y, zd + hd + 0.025, Re * 0.24, 0.012, 'steelw');
  return { Re, t: [Re + 0.24, y, zp], ztop: zd + hd + 0.025 };
}

/* SF6 head: a short casting on the top flange carrying the primary terminal and, under a vented
   metal cover, the rupture disc. */
function gasHead(g, y, zh, ri, c) {
  const d = new Detail(g), Re = Math.max(ri.rc * 1.7, 0.15 + 0.0002 * c.Um), zp = zh + 0.06;
  casting(g, y, zh, [[0, Re], [0.085, Re * 0.97, 0.03], [0.1, Re * 0.75], [0.1, 0]], 'alu', [[0, 0.1, Re, Re * 0.95]]);
  g.cylAx([Re * 0.9, y, zp], [Re + 0.14, y, zp], 0.035, 'alu');
  tpad(g, Re + 0.22, y, zp);
  g.cyl(0, y, zh + 0.1, Re * 0.7, 0.02, 'alu');
  casting(g, y, zh + 0.12, [[0, Re * 0.6], [(GAS_TOP - 0.12) * 0.8, Re * 0.57, 0.02], [GAS_TOP - 0.12, Re * 0.4], [GAS_TOP - 0.12, 0]], 'alu', [[0, GAS_TOP - 0.12, Re * 0.6, Re * 0.5]]);
  for (let i = 0; i < 6; i++) {
    const t = i * Math.PI / 3;
    d.box(Math.cos(t) * Re * 0.57, y + Math.sin(t) * Re * 0.57, zh + 0.125, 0.006, 0.025, 0.012, 'steelw', t);
  }
  boltCircle(g, [0, y, zh + 0.12], Re * 0.65, 6, [0, 0, 1], 0.008);
  return { Re, t: [Re + 0.22, y, zp], ztop: zh + GAS_TOP };
}
