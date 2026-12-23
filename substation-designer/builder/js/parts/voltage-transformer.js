/* Voltage transformer (inductive) (vt): one component of the library, in a file of its own (library.js gathers them).
   What it shares with the other instrument transformers is in instr.js, and the terminal box, the bellows
   cover, the earthing and gas fittings and the mounting plate are the current transformer's, so the two
   look alike side by side.

   The secondary windings are on an earthed iron core and the primary winding outside them. The primary's
   line end comes up through a graded bushing inside the insulator to the terminal on the head; its other
   end, N, is earthed in the secondary terminal box (IEC 61869-3). Four builds, after the makers' outlines:
   - Oil and paper, windings at the foot (Pfiffner EOF, GE OTEF, Arteche UTE, Hitachi Energy EMF): a square
     tank on legs, its cover bolted all round and drawn up into a bell to the insulator, a slim insulator,
     and a wide head over the steel bellows, with the oil level window and the terminal out of its side.
   - Oil and paper, windings at mid height (Trench VEOS, Arteche UTF from 362 kV): two insulators with a live
     tank between them at half the line voltage, on four raked legs. From 123 kV here; below, as the first.
   - SF6 (Pfiffner EGF, Arteche UG): a round pressure vessel on a cross of channels, a composite insulator,
     the density monitor and filling valve on the vessel, the rupture disc under a low cover on top.
   - Cast resin, to 72.5 kV (ABB VOL-40.5, Arteche UR): core and windings cast in one shedded body, no oil,
     no tank, a stud on top.

   What follows from the ratings:
   - The thermal limiting output S sets the core and so the tank. Against the size the outlines below are for
     (S0: 3000 VA to 72.5 kV and 5000 VA above for oil, 3000 VA for SF6, 800 VA for resin) its width goes with
     (S/S0)^0.2 and its height with (S/S0)^0.3, fitted to Arteche's UTE and UTP: 145 kV, 400 mm between holes
     and 2105 mm high at 10 kVA, 1100 x 776 mm and 3100 mm at 100 kVA; 245 kV, 4590 mm at 333 kVA. From
     20 kVA it is a power voltage transformer: it stands on two channels and its cover has ribs.
   - The class with its burden asks for a core too: burden over class, summed over the windings, at the rate of
     Pfiffner's 300 VA at class 0.2 from a unit of 5000 VA. (Arteche rates 100 VA at 0.2 the same as 250 VA at
     0.5, ABB 50 VA at 0.2 as 100 VA at 0.5 and 200 VA at 1.) The larger of the two decides.
   - Each secondary winding has its own fuse or MCB, cable and gland, and widens the terminal box. A residual
     winding (x/3 V) makes an open delta over the three phases: the damping resistor across it, which keeps
     ferroresonance down, hangs beside the marshalling box, where the three meet.
   - The primary current is a few milliamperes, so the terminal is one size: 100 mm wide, 20 mm thick, four
     14 mm holes (EMF). It carries the conductor's pull, not current. */

import { Detail, bolt, bolts, boltCircle, face } from './detail.js';
import { rrect, lug, upn, steel, plate as sheet, pad, gusset } from './shapes.js';
import { def, SUPH, SUPPORT, MAT, Geo, insR, support, interp, r2, legR } from './common.js';
import { CREEP, vtInsH, vtTank, VT_AB, flange, marshal, casting, housing } from './instr.js';
import { bellowsCover, lugs, secondaryBox, flankFittings, mountPlate } from './current-transformer.js';
import { clearanceN } from '../classes.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/* Base of the housing, square across, by Um (m): Pfiffner EOF 360 to 72.5 kV, 520 to 170 kV,
   660 at 245 kV; GE OTEF 484 to 145 kV, 550 to 245 kV, 912 at 420 kV. Taken between the two.
   The SF6 foot housing is bigger (Pfiffner EGF 730 to 300 kV, 1075 from 330 kV). */
const VT_W = [[36, 0.42], [72.5, 0.44], [145, 0.52], [170, 0.54], [245, 0.64], [362, 0.86], [420, 0.9], [550, 0.98]];
const VT_WG = [[72.5, 0.6], [145, 0.64], [245, 0.73], [300, 0.73], [330, 1.07], [550, 1.07]];
// Overall height of the SF6 type at 25 mm/kV (EGF A: 3930 to 300 kV, 4993 at 330 and 362, 5353
// at 420, 6183 at 550 kV; below 245 kV, about the oil type's).
const VT_AG = [[36, 1.2], [72.5, 1.55], [145, 2.25], [245, 3.93], [300, 3.93], [330, 4.99], [362, 4.99], [420, 5.35], [550, 6.18]];
// Two insulators together with the windings between them: Trench's sparking distances (VEOT to 300 kV, VEOS above)
const VT_MID = [[123, 1.2], [145, 1.2], [170, 1.4], [245, 2.2], [362, 2.65], [420, 3.2], [550, 3.8]];
const creepK = P => Math.min(1.8, Math.max(0.75, (P.creep || 25) / 25));
const gasFoot = c => ({ W: interp(VT_WG, c.Um)[0], H: 0.5 + 0.0007 * c.Um });
const GAS_TOP = 0.16;   // head casting and rupture disc cover above the insulator's top flange
const gasInsH = (c, P) => r2(Math.max(0.0017 * (c.LI || 650) * 0.9,
  interp(VT_AG, c.Um)[0] - 0.04 - gasFoot(c).H - 0.1 - GAS_TOP) * creepK(P));
// Resin: 626 mm from the base to the stud at 40.5 kV, with 33 mm/kV of creepage (VOL-40.5); 72.5 kV in proportion
const resinInsH = (c, P) => r2(interp([[40.5, 0.6], [72.5, 1.05]], c.Um)[0] * Math.max(1, (P.creep || 25) / 33));

/* ---- What the ratings ask for ---- */
// The build that is drawn: resin only to 72.5 kV, windings at mid height only from 123 kV
export const vtBuild = (c, P) => P.medium === 'sf6' ? 'sf6' : P.medium === 'resin' && c.Um <= 72.5 ? 'resin' : P.medium !== 'resin' && P.core === 'mid' && c.Um >= 123 ? 'mid' : 'oil';
// The thermal limiting output the outlines above are for (EOF, OTEF, EGF, VOL)
export const vtStd = (c, P) => ({ sf6: 3000, resin: 800 })[vtBuild(c, P)] || (c.Um <= 72.5 ? 3000 : 5000);
/* The secondary windings the ratio lists, after the primary: "132000/√3 : 110/√3 : 110/3" has two, the
   second a residual one. Empty where there is no ":". */
export const vtSecondaries = ratio => String(ratio || '').split(':').slice(1).map(s => s.trim()).filter(Boolean).map(s => ({ s, da: /\/\s*3(?![\d.])/.test(s) }));
// The classes with their burdens: "0.2 100 VA/3P 50 VA", "100 VA 0.2/3P", IEEE's "0.3 WXYZ" too
const IEEE = { W: 12.5, X: 25, M: 35, Y: 75, Z: 200 };
export const vtClasses = text => String(text || '').replace(/(\d),(\d)/g, '$1.$2').split('/').map(s => s.trim()).filter(Boolean).map(s => {
  const va = s.match(/([\d.]+)\s*VA/i), k = s.replace(/[\d.]+\s*VA/i, '').match(/\d*\.?\d+/), w = s.match(/[WXMYZ]+/);
  return { cls: k ? +k[0] : 0, VA: va ? +va[1] : w ? w[0] === 'ZZ' ? 400 : Math.max(...[...w[0]].map(l => IEEE[l])) : 0 };
});
// The output a core must be made for to hold those classes at those burdens
export const vtNeed = text => 5000 / 1500 * vtClasses(text).reduce((s, w) => s + (w.cls > 0 ? w.VA / w.cls : 0), 0);
export const vtWindings = P => clamp(Math.max(vtSecondaries(P.ratio).length, vtClasses(P.cls).length), 1, 6);
// How much larger than the outline the tank is: { S, w, h } with w its width and h its height
export function vtSize(c, P) {
  const S = Math.max(P.VAth || 0, vtNeed(P.cls)) || vtStd(c, P), k = S / vtStd(c, P);
  return { S, w: clamp(Math.pow(k, 0.2), 0.65, 2.6), h: clamp(Math.pow(k, 0.3), 0.6, 3.6) };
}
// The width of the foot (m), before and after the rating
const footW = (c, P) => ({ sf6: gasFoot(c).W, mid: c.Um < 245 ? 0.45 : 0.6, resin: 0.3 })[vtBuild(c, P)] || interp(VT_W, c.Um)[0];

def({
  type: 'vt', name: 'Voltage transformer (inductive)', short: 'Voltage transformer', group: 'instr', desig: 'T5', role: 'shunt', kind: 'bay',
  params: [
    { k: 'medium', label: 'Insulation medium', opts: [['oil', 'Oil-paper'], ['sf6', 'SF6 gas'], ['resin', 'Cast resin']], def: () => 'oil', tip: '', tipOpts: {
      oil: 'a bolted tank at the foot, and a head with the oil expansion bellows and its level window.',
      sf6: 'a pressure vessel at the foot with a density monitor and filling valve, a composite insulator and a rupture disc on top.',
      resin: 'core and windings cast in one shedded body, with no oil to leak or burn. Made to 72.5 kV; above that an oil unit is drawn.' } },
    { k: 'core', label: 'Windings', opts: [['foot', 'In a tank at the foot'], ['mid', 'At mid height, between two insulators']], def: () => 'foot', when: P => P.medium === 'oil',
      tip: 'Above 300 kV some makers put the windings half way up in a live tank, so each insulator holds half the voltage. Drawn from 123 kV.' },
    SUPH, CREEP,
    { k: 'insH', label: 'Insulator height', unit: 'm', min: 0.3, max: 7, step: 0.05, def: (c, P) => ({ sf6: gasInsH, resin: resinInsH, mid: () => r2(interp(VT_MID, c.Um)[0] * creepK(P)), oil: vtInsH })[vtBuild(c, P)](c, P), tip: 'Flange to flange, both insulators together where the windings are between them. The default gives the makers\' overall height at this voltage and creepage.' },
    { k: 'support', label: SUPPORT.label, opts: SUPPORT.opts, def: c => c.Um <= 170 ? 'common' : 'individual' },
    { ...MAT, when: P => P.medium !== 'resin', def: (c, P) => vtBuild(c, P) === 'sf6' || vtBuild(c, P) === 'resin' ? 'poly' : 'porc' },
    { k: 'ratio', label: 'Ratio', text: true, def: c => `${c.kv}/√3 : 0.11/√3 : 0.11/√3 kV`, tip: 'Primary over the secondary windings, in kV. Each secondary has its own fuse or MCB, cable and gland. One written as 0.11/3 is the residual winding of an open delta, which adds its damping resistor beside the marshalling box.' },
    { k: 'cls', label: 'Class', text: true, def: () => '0.2/3P', tip: 'Metering class, then protection class, each with its burden if known: 0.2 100 VA/3P 50 VA. A finer class or a larger burden needs a larger core, and so a larger tank.' },
    { k: 'VAth', label: 'Thermal limiting output', unit: 'VA', min: 500, max: 333000, step: 500, def: (c, P) => Math.max(vtStd(c, P), Math.ceil(vtNeed(P.cls) / 500) * 500), tip: 'The most it can supply without overheating, accuracy aside. It sets the core and so the tank: 1500 to 5000 VA for metering and protection, 50 to 333 kVA for a power voltage transformer that supplies the station itself.' }],
  // The bay keeps the length it always had, so yards laid out before keep their spacing; a larger tank adds to it
  len: (P, c) => { const u = c || { Um: 145 }; return Math.max(1.1, 2 * (vtTank(u).Rt + 0.3)) + Math.max(0, footW(u, P) * (vtSize(u, P).w - 1)); },
  build(P, ctx) {
    const g = new Geo(), c = ctx.c, z0 = P.supH, term = [], kind = vtBuild(c, P), K = vtSize(c, P), n = vtWindings(P), gas = kind === 'sf6';
    const h1 = kind === 'mid' ? (P.insH - 0.1) / 2 : P.insH;   // one insulator
    /* The insulator's core and shed radii. It holds only the line lead in its graded bushing, so it is slimmer
       than a current transformer's (UTE 145: about 200 mm on 1.2 m, scaled off its picture); SF6 needs more room
       (EGF 245: about 330 mm on 2.9 m, scaled off its outline). */
    const rc = (0.075 + 0.014 * P.insH) * (gas ? 1.35 : 1), ri = { rc, r: rc + 0.05 }, tp = gas ? [1.02, 0.98] : [1.06, 0.94];
    const cup = rc * tp[0] * 1.33, neck = rc * tp[1] * 1.33, foot = cup + 0.036, top = neck + 0.036;
    const W0 = footW(c, P), W = kind === 'oil' ? Math.max(W0 * K.w, Math.min(W0, 2 * foot)) : kind === 'mid' ? W0 : W0 * K.w;
    const sup = support(g, ctx, P, [0], z0), rt = P.support === 'individual' && P.supStyle !== 'lattice' ? legR(z0) * 0.82 : 0;
    const xi = W / 2, xb = xi + 0.13, PL = 0.02, zp = z0 + PL, zg = z0 - 0.04;
    ctx.ph.forEach((y, k) => {
      mountPlate(g, y, z0, W + 0.14, PL, rt);
      const box = (x0, h) => secondaryBox(g, y, x0, xi + 0.26, xb, z0 + 0.1, h, n, zg);
      if (kind === 'resin') {
        const zt = resinUnit(g, y, zp, W, P.insH, P.mat, n, xb, zg);
        term.push({ t: [0, y, zt + 0.05] });
        ctx.live.push({ k, lowZ: zt, insBase: zp + 0.06, halfW: 0.12 });
        return;
      }
      let zb, zm = Infinity;
      if (kind === 'mid') {
        zb = midFoot(g, y, zp, W, 0.2 + 0.0002 * c.Um, foot);
        box(xi - 0.02, 0.24);
        // The lower insulator, the live tank with the windings, then the upper insulator
        flange(g, y, zb, foot);
        housing(g, y, zb + 0.05, h1, ri, P.mat, tp);
        zm = zb + 0.05 + h1;
        zb = zm;
        const zu = midTank(g, y, zm, (0.16 + 0.00025 * c.Um) * K.w, (0.35 + 0.0022 * c.Um) * K.h, top, foot);
        flange(g, y, zu, foot);
        housing(g, y, zu + 0.05, h1, ri, P.mat, tp);
        zb = zu;
      } else {
        const H = (gas ? gasFoot(c).H : vtTank(c).Ht) * K.h, hBox = Math.min(K.S >= 20000 ? 0.6 : 0.42, H * 0.72);   // a power unit's box holds larger fuses and cables
        zb = gas ? gasVessel(g, y, z0, W, H, foot, hBox) : oilTank(g, y, z0, W, H, foot, hBox, K);
        box(gas ? xi : xi + 0.045, hBox);
        flange(g, y, zb, foot);
        housing(g, y, zb + 0.05, h1, ri, P.mat, tp);
      }
      const zt = zb + 0.05 + h1, Re = (gas ? Math.max(insR(P.insH).rc * 1.7, 0.15 + 0.0002 * c.Um) : 0.17 + 0.0003 * c.Um) * Math.sqrt(K.w);
      flange(g, y, zt, top);
      const h = gas ? gasHead(g, y, zt + 0.05, Re, top, c) : oilHead(g, y, zt + 0.05, Re, neck, c);
      term.push({ t: h.t });
      /* The tank between the insulators is at half the line voltage, so it asks for half the clearance: it counts
         as a live part at the height that leaves the same margin */
      const low = Math.min(zt, zm + clearanceN(c.Um, c.LI, c.SI).pe / 2000);
      ctx.live.push({ k, lowZ: low, insBase: kind === 'mid' ? zp + 0.2 + 0.0002 * c.Um : zb, halfW: Math.max(Re + 0.32, ri.r) });
    });
    const m = marshal(g, sup, ctx, xb, zg, z0, { r: 0.022 * clamp(Math.sqrt(n / 3), 1, 1.4) });
    if (vtSecondaries(P.ratio).some(s => s.da)) damping(g, m);
    return { prims: g.p, term };
  },
});

/* ---- The earthed end ---- */
/* An oil unit's tank: welded, on two skirts cut out into legs (two channels under a power voltage
   transformer), a gasketed cover bolted all round, and on it the bell that carries the insulator, so rain runs
   off the seals. Gives back the level of the insulator's bottom flange. */
function oilTank(g, y, z0, W, H, foot, hBox, K) {
  const d = new Detail(g), zp = z0 + 0.02, zb = z0 + 0.04 + H, big = K.S >= 20000, a = W / 2, rr = Math.min(0.05, W * 0.1);
  const hf = clamp(0.13 * H, 0.05, 0.1), hb = clamp(0.3 * H, 0.09, 0.2), zt = zp + hf, zc = zb - hb - 0.03, rb = Math.min(a * 0.94, foot + hb * 1.1), e = a + 0.028;
  g.box(0, y, zp, W, W, zc - zp, 'tank').only2d = true;
  g.box(0, y, zc, W + 0.05, W + 0.05, 0.03, 'tank').only2d = true;
  g.ext([0, y, zt], [0, 0, 1], zc - zt, rrect(W, W, rr, 3), 'tank');
  if (big) {
    const S = upn(hf), L = W + 0.12;
    for (const s of [-1, 1]) steel(g, [s * (a * 0.72), y - s * L / 2, zp + hf / 2], [s * (a * 0.72), y + s * L / 2, zp + hf / 2], S, [0, 0, 1], 'tank');
    bolts(g, [-1, 1].flatMap(u => [-1, 1].map(v => [u * (a * 0.72 - 0.025), y + v * (L / 2 - 0.035), zp + hf])), [0, 0, 1], 0.016);
  } else {
    const l = Math.min(0.11, W * 0.24), q = a - rr;
    for (const s of [-1, 1]) sheet(g, [0, y + s * (a - 0.007), zp], [0, s, 0], [[-q, 0], [-q + l, 0], [-q + l + hf * 0.8, hf], [q - l - hf * 0.8, hf], [q - l, 0], [q, 0], [q, hf + 0.03], [-q, hf + 0.03]], 0.008, 'tank');
    for (const s of [-1, 1]) for (const u of [-1, 1]) d.box(u * (q - l / 2), y + s * (a + 0.026), zp, l, 0.052, 0.01, 'tank');
    bolts(g, [-1, 1].flatMap(s => [-1, 1].map(u => [u * (q - l / 2), y + s * (a + 0.032), zp + 0.01])), [0, 0, 1], 0.014);
  }
  // The tank's flange, the gasket and the cover, bolted together all round
  const F = rrect(2 * e, 2 * e, rr + 0.028, 3);
  g.ext([0, y, zc], [0, 0, 1], 0.013, F, 'tank');
  g.ext([0, y, zc + 0.013], [0, 0, 1], 0.003, rrect(2 * e - 0.004, 2 * e - 0.004, rr + 0.026, 3), 'rubber');
  g.ext([0, y, zc + 0.016], [0, 0, 1], 0.014, F, 'tank');
  const nb = Math.max(3, Math.round(W / 0.095)), t = Array.from({ length: nb }, (_, i) => (-1 + 2 * i / (nb - 1)) * (a - rr * 0.6)), r = a + 0.013;
  bolts(g, t.flatMap(v => [[v, y - r, zc + 0.03], [v, y + r, zc + 0.03], [-r, y + v, zc + 0.03], [r, y + v, zc + 0.03]]), [0, 0, 1], 0.009);
  casting(g, y, zc + 0.03, [[0, rb + 0.01], [0.006, rb + 0.008], [0.012, rb * 0.985, 0.006], [hb * 0.32, rb - (rb - foot) * 0.62, hb * 0.2], [hb * 0.82, foot * 0.93, hb * 0.2], [hb - 0.012, foot * 0.97], [hb, foot, 0.003], [hb, 0]], 'tank', [[0, hb, rb, foot]]);
  // Lifting lugs either side of the bell; a wide cover is stiffened by ribs out to its corners
  lugs(g, y, zc + 0.03, a - 0.024, 'tank');
  if (big) for (const u of [-1, 1]) for (const v of [-1, 1]) { const k = foot * 0.66, L = a - rr - k; if (L > 0.12) gusset(g, [u * k, y + v * k, zc + 0.03], [u * L, v * L, 0], [0, 0, hb * 0.85], 0.012, 'tank'); }
  // The secondary leads' duct into the terminal box, which stands clear of the cover's flange
  const hd = Math.min(0.13, (zc - zt) * 0.6), zd = Math.min(zt + (zc - zt) / 2, z0 + 0.1 + hBox / 2);
  g.box(a + 0.025, y, zd - hd / 2, 0.07, 0.2, hd, 'tank');
  // Two earthing terminals, 50 by 100 mm with two 14 mm holes, one bonded to the steel by a copper strap
  const ze = zt + Math.max(0.06, (zc - zt) * 0.28);
  for (const s of [-1, 1]) {
    sheet(g, [0, y + s * (a - 0.004), ze], [0, s, 0], rrect(0.05, 0.1, 0.006, 1), 0.016, 'steelw', { holes: [[0, 0.025, 0.007], [0, -0.025, 0.007]] });
    bolts(g, [-1, 1].map(v => [0, y + s * (a + (s < 0 ? 0.016 : 0.012)), ze + v * 0.025]), [0, s, 0], 0.0105);
  }
  g.ext([0.02, y, 0], [-1, 0, 0], 0.04, [[a + 0.012, ze + 0.045], [a + 0.012, zp + 0.004], [a + 0.055, zp], [a + 0.055, zp + 0.004], [a + 0.016, zp + 0.008], [a + 0.016, ze + 0.045]], 'cu', { u: [0, -1, 0] });
  bolt(g, [0, y - a - 0.042, zp + 0.005], [0, 0, 1], 0.0105);
  // On the face away from the box: the oil drain and sampling valve, and the tan delta tap, its cap earthing it
  const kv = big ? 1.5 : 1, zv = zt + 0.05 * kv, yv = y + a * 0.45, yt = y - a * 0.45;
  d.cylAx([-a + 0.005, yv, zv], [-a - 0.045 * kv, yv, zv], 0.016 * kv, 'brass');
  d.cylAx([-a - 0.014 * kv, yv, zv], [-a - 0.036 * kv, yv, zv], 0.023 * kv, 'brass').hex = true;
  d.cylAx([-a - 0.045 * kv, yv, zv], [-a - 0.07 * kv, yv, zv], 0.021 * kv, 'steelw');
  d.cylAx([-a - 0.025 * kv, yv, zv], [-a - 0.025 * kv, yv, zv + 0.045 * kv], 0.008, 'brass');
  d.box(-a - 0.025 * kv, yv, zv + 0.045 * kv, 0.012, 0.05 * kv, 0.008, 'valve');
  d.cylAx([-a + 0.005, yt, zv + 0.02], [-a - 0.012, yt, zv + 0.02], 0.032, 'alu');
  d.cylAx([-a - 0.012, yt, zv + 0.02], [-a - 0.045, yt, zv + 0.02], 0.02, 'steelw');
  return zb;
}
/* An SF6 unit's pressure vessel: a dished bottom on four studs over a cross of channels, a bolted flange and a
   domed cover up to the insulator. */
function gasVessel(g, y, z0, W, H, foot, hBox) {
  const zp = z0 + 0.02, zb = z0 + 0.04 + H, hc = clamp(H * 0.14, 0.08, 0.16), R = Math.max(W * 0.425, foot - 0.02), zv = zp + hc + 0.025, h = zb - zv, d = new Detail(g);
  const L = (W / 2 - 0.02) * 2 * Math.SQRT2 - 0.1, S = upn(hc), q = Math.SQRT1_2, w = S[1][0];
  g.box(0, y, zp, W, W, hc, 'galv').only2d = true;
  const arm = (a, s0, s1) => steel(g, [a[0] * s0 + a[1] * w / 2, y + a[1] * s0 - a[0] * w / 2, zp + hc / 2], [a[0] * s1 + a[1] * w / 2, y + a[1] * s1 - a[0] * w / 2, zp + hc / 2], S, [0, 0, 1], 'galv');
  arm([q, q], -L / 2, L / 2);
  for (const s of [-1, 1]) arm([s * q, -s * q], w / 2 + 0.004, L / 2);
  bolts(g, [[q, q], [-q, -q], [q, -q], [-q, q]].map(([u, v]) => [u * (L / 2 - 0.05), y + v * (L / 2 - 0.05), zp + S[2][1] - S[1][1]]), [0, 0, 1], 0.015);
  const rs = R * 0.62;
  for (const [u, v] of [[q, q], [-q, -q], [q, -q], [-q, q]]) d.cyl(u * rs, y + v * rs, zp + hc, 0.03, 0.06, 'paint');
  const hd = R * 0.24, hf = h * 0.74, fr = R + 0.032;
  casting(g, y, zv, [[0, 0], [0, R * 0.45], [hd * 0.35, R * 0.84, 0.05], [hd, R, 0.05], [hf, R], [hf, fr], [hf + 0.02, fr, 0.003], [hf + 0.02, fr - 0.001], [hf + 0.042, fr, 0.004], [hf + 0.05, R * 0.96, 0.01], [h * 0.92, foot * 1.12, 0.05], [h - 0.012, foot * 1.03], [h, foot, 0.004], [h, 0]], 'paint',
    [[0, hd, R * 0.6, R], [hd, hf - hd, R], [hf, 0.042, fr], [hf + 0.042, h - hf - 0.042, R, foot]]);
  boltCircle(g, [0, y, zv + hf + 0.042], R + 0.018, 4 * Math.round(clamp(2 * Math.PI * R / 0.09 / 4, 4, 10)), [0, 0, 1], 0.009);
  lugs(g, y, zv + hf + 0.042, R - 0.002, 'paint');
  flankFittings(g, y, R, zv + hd, zv + hf, zp, true, 'alu');
  // The secondary leads come through the vessel's gas-tight bushing into the box
  g.box((R * 0.95 + W / 2) / 2, y, Math.min(zv + hd + (hf - hd) * 0.3, z0 + hBox - 0.06), W / 2 - R * 0.95 + 0.006, 0.2, Math.min(0.14, (hf - hd) * 0.5), 'paint');
  return zb;
}
/* The foot of a unit with its windings at mid height: a short casting on four raked legs, the secondary leads
   down through it. Gives back its top. */
function midFoot(g, y, zp, W, H, foot) {
  const rf = W * Math.SQRT1_2, r = foot * 0.92;
  casting(g, y, zp + 0.05, [[0, 0], [0, r * 0.72], [0.03, r * 0.8, 0.02], [H - 0.09, r * 0.86, 0.02], [H - 0.062, foot, 0.006], [H - 0.05, foot], [H - 0.05, 0]], 'paint', [[0, H - 0.05, r * 0.8, foot]]);
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + i * Math.PI / 2, u = [Math.cos(a), Math.sin(a), 0], w = 0.07, e = rf + 0.05;
    g.ext([-u[1] * w / 2, y + u[0] * w / 2, zp], [u[1], -u[0], 0], w, [[r * 0.5, 0.07], [rf - 0.09, 0.016], [rf - 0.095, 0], [e, 0], [e, 0.016], [rf - 0.03, 0.03], [r * 0.88, H - 0.075], [r * 0.5, H - 0.07]], 'paint', { u });
    g.cylAx([u[0] * r * 0.7, y + u[1] * r * 0.7, zp + H * 0.6], [u[0] * rf, y + u[1] * rf, zp + 0.02], 0.035, 'paint').only2d = true;
  }
  bolts(g, [0, 1, 2, 3].map(i => { const a = Math.PI / 4 + i * Math.PI / 2; return [Math.cos(a) * (rf + 0.012), y + Math.sin(a) * (rf + 0.012), zp + 0.02]; }), [0, 0, 1], 0.014);
  // The earth strap from the casting to the steel
  g.ext([0.02, y, 0], [-1, 0, 0], 0.04, [[r * 0.8, zp + 0.11], [W / 2 - 0.03, zp], [W / 2 + 0.05, zp], [W / 2 + 0.05, zp + 0.004], [W / 2 - 0.028, zp + 0.004], [r * 0.8 + 0.004, zp + 0.114]], 'cu', { u: [0, -1, 0] });
  bolt(g, [0, y - W / 2 - 0.03, zp + 0.004], [0, 0, 1], 0.0105);
  new Detail(g).cylAx([-r * 0.7, y, zp + 0.11], [-r * 0.8 - 0.05, y, zp + 0.11], 0.02, 'brass').hex = true;
  return zp + H;
}
/* The tank between the two insulators: core and windings at half the line voltage, in two bolted halves, with
   a neck either end. From z, R across and H high; gives back its top. */
function midTank(g, y, z, R0, H, top, foot) {
  const R = Math.max(R0, foot + 0.03), n = Math.min(0.17, H * 0.2), fr = R + 0.03;
  flange(g, y, z, top);
  const z1 = z + 0.05, h = H - 0.05, m = h * 0.52;
  casting(g, y, z1, [[0, 0], [0, top], [0.012, top, 0.004], [0.02, top * 0.94], [n * 0.5, top * 1.02, 0.03], [n, R * 0.94, 0.04], [n + 0.05, R, 0.03], [m - 0.016, R], [m - 0.016, fr], [m - 0.001, fr], [m + 0.001, fr], [m + 0.016, fr, 0.003], [m + 0.016, R], [h - n - 0.05, R, 0.03], [h - n, R * 0.94, 0.04], [h - n * 0.5, foot * 1.0, 0.03], [h - 0.02, foot * 0.95], [h - 0.012, foot, 0.004], [h, foot], [h, 0]], 'tank',
    [[0, n, top, R], [n, h - 2 * n, R], [m - 0.016, 0.032, fr], [h - n, n, R, foot]]);
  boltCircle(g, [0, y, z1 + m + 0.016], R + 0.016, 4 * Math.round(clamp(2 * Math.PI * R / 0.09 / 4, 4, 9)), [0, 0, 1], 0.009);
  lugs(g, y, z1 + m + 0.016, R + 0.002, 'tank');
  return z + H;
}

/* A cast resin unit, from the mounting plate's top at zp: core and windings in an oval shedded body on an
   aluminium base, one bushing up from it with an M12 stud (VOL-40.5: 135 mm radius, 363 mm of its 626 mm
   the body), and a small terminal box at one end with a gland for each cable. Gives back the resin's top. */
function resinUnit(g, y, zp, W, h, mat, n, xb, zg) {
  const d = new Detail(g), zb = zp + 0.06, a = W * 0.62, b = W * 0.45, hb = h * 0.56, ns = Math.max(4, Math.round(hb / 0.055)), sp = (hb - 0.075) / ns;
  const oval = (x, w) => rrect(2 * x, 2 * w, w * 0.96, 7);
  g.box(0, y, zp, 2 * a, 2 * b, zb - zp + hb, mat).only2d = true;
  // The base, its flanges bolted down either side
  sheet(g, [0, y, zp], [0, 0, 1], rrect(2 * a, W + 0.1, 0.012, 1), 0.008, 'alu');
  bolts(g, [-1, 1].flatMap(u => [-1, 1].map(v => [u * a * 0.75, y + v * (W / 2 + 0.028), zp + 0.008])), [0, 0, 1], 0.012);
  g.ext([0, y, zp + 0.008], [0, 0, 1], zb - zp + 0.012, oval(a * 0.9, b * 0.88), mat);
  g.ext([0, y, zb], [0, 0, 1], hb - 0.01, oval(a * 0.84, b * 0.8), mat);
  for (let i = 0; i < ns; i++) { const k = i % 2 ? 0.93 : 1; g.ext([0, y, zb + 0.055 + sp * (i + 0.2)], [0, 0, 1], sp * 0.42, oval(a * k, b * k), mat, { s2: [0.9, 0.88] }); }
  d.rev([0, y, zb + hb - 0.012], [0, 0, 1], [[0, b * 0.8], [0.02, b * 0.62], [0.05, 0.062], [0.05, 0]], mat);
  const r0 = 0.045 + 0.012 * h, zi = zb + hb + 0.03, hi = zb + h - zi;
  Object.assign(g.ins(0, y, zi, hi, r0 + 0.038, r0, mat), { sh: 'slim', tp: [1.18, 0.86], n: Math.max(4, Math.round(hi / 0.042)) });
  const zt = zb + h;
  // The stud in its cast-in insert, and the clamp the conductor is held in
  g.cyl(0, y, zt, r0 * 0.7, 0.012, 'alu');
  d.cyl(0, y, zt + 0.012, 0.006, 0.075, 'brass');
  d.cyl(0, y, zt + 0.012, 0.012, 0.01, 'steelw').hex = true;
  g.cyl(0, y, zt + 0.024, 0.021, 0.05, 'alu');
  bolts(g, [0.036, 0.062].map(v => [0.02, y, zt + v]), [1, 0, 0], 0.0065);
  // The terminal box on the end of the body, where the secondary leads and the primary's N come out
  const x0 = a * 0.88, bx = xb + 0.045, bw = clamp(0.1 + 0.035 * n, 0.14, 0.26), z = zp + 0.02, F = face(g, [bx, y, z], [1, 0, 0]);
  g.box((x0 + bx) / 2, y, z, bx - x0, bw, 0.09, 'alu');
  F.panel(0, 0.003, bw - 0.004, 0.084, 0, 0.004, 'rubber');
  F.panel(0, 0, bw, 0.09, 0.004, 0.009, 'paint');
  bolts(g, [-1, 1].flatMap(u => [0.012, 0.078].map(v => F.at(u * (bw / 2 - 0.012), v, 0.013))), [1, 0, 0], 0.006);
  const ys = Array.from({ length: n }, (_, i) => y + (i - (n - 1) / 2) * 0.032);
  d.bolts(ys.map(v => [xb, v, z]), [0, 0, -1], 0.012, 'brass');
  ys.forEach((v, i) => d.tube([[xb, v, z - 0.008], [xb, v, z - 0.03], [xb + 0.007 * Math.cos(i * 2.4), y + 0.007 * Math.sin(i * 2.4), zg - 0.01]], 0.0065, 'cable'));
  bolt(g, [-a * 0.6, y - W / 2 - 0.028, zp + 0.008], [0, 0, 1], 0.009);
  return zt;
}

/* ---- The line end ---- */
/* The primary terminal: a bar out of the head, flat and drilled with four 14 mm holes (EMF: 100 mm wide, 20 mm
   thick), from x0 to Re + 0.3. The drawings keep the plain pad about Re + 0.24, where the conductor lands.
   From 362 kV a level ring round it keeps its bolts free of corona (an option at Trench; the voltage is judged). */
function primary(g, y, zp, x0, Re, ring) {
  const x = Re + 0.24, d = new Detail(g);
  g.box(x, y, zp - 0.015, 0.16, 0.12, 0.03, 'alu').only2d = true;
  g.box((x0 + x - 0.08) / 2, y, zp - 0.014, x - 0.08 - x0, 0.1, 0.02, 'alu').only2d = true;
  const on = pad(g, [x0, y, zp - 0.004], [1, 0, 0], [0, 0, 1], Re + 0.3 - x0, 0.1, 0.02, 'alu', { p: 0.045 });
  bolts(g, on, [0, 0, 1], 0.011);
  bolts(g, on.map(v => [v[0], v[1], v[2] - 0.02]), [0, 0, -1], 0.011);
  if (!ring) return;
  const R = 0.15, z = zp + 0.06, xr = x + 0.02;
  g.ring(xr, y, z, R, 0.016).only3d = true;
  for (const s of [-1, 1]) d.cylAx([xr - 0.02, y + s * 0.045, zp], [xr, y + s * R, z], 0.006, 'alu');
}
/* Oil head: a pot flaring out from the insulator's flange with the primary terminal out of its side, and
   over it the cover of the steel bellows (a rubber membrane to 72.5 kV) that take up the oil's expansion. */
function oilHead(g, y, zh, Re, neck, c) {
  const AB = interp(VT_AB, c.Um)[0], z1 = zh + 0.1, hc = Math.max(0.1, AB - 0.1 - Re * 0.45) + Re * 0.3 + 0.025;
  casting(g, y, zh, [[0, neck], [0.01, neck * 0.98], [0.045, Re * 0.99, 0.03], [0.178, Re], [0.178, Re + 0.02], [0.188, Re + 0.02], [0.19, Re + 0.02], [0.2, Re + 0.02, 0.003], [0.2, 0]], 'paint', [[0, 0.05, neck, Re], [0.05, 0.15, Re]]);
  boltCircle(g, [0, y, zh + 0.2], Re + 0.011, 12, [0, 0, 1], 0.0065);
  // The bushing's line end comes out through a boss with a bolted flange
  g.cylAx([Re * 0.9, y, z1], [Re + 0.03, y, z1], 0.05, 'paint');
  g.cylAx([Re + 0.03, y, z1], [Re + 0.045, y, z1], 0.065, 'alu');
  bolts(g, [0, 1, 2, 3, 4, 5].map(i => { const t = i * Math.PI / 3; return [Re + 0.045, y + Math.cos(t) * 0.056, z1 + Math.sin(t) * 0.056]; }), [1, 0, 0], 0.006);
  primary(g, y, z1, Re + 0.04, Re, c.Um >= 362);
  return { t: [Re + 0.24, y, z1], ztop: bellowsCover(g, y, zh + 0.2, Re * 0.94, hc) };
}
/* SF6 head: a short casting on the top flange with the primary terminal flat on its side, the rupture disc in
   its holder and a low cover over it, open round the edge so a burst blows sideways. From 245 kV a ring
   goes round the casting (EGF). */
function gasHead(g, y, zh, Re, top, c) {
  const d = new Detail(g), z1 = zh + 0.06, R = Math.max(top, Re * 0.9), rd = Math.min(0.11, R * 0.6);
  casting(g, y, zh, [[0, R], [0.03, R, 0.006], [0.036, R * 0.93, 0.006], [0.085, R * 0.88, 0.02], [0.1, R * 0.7], [0.1, 0]], 'paint', [[0, 0.1, R, R * 0.88]]);
  g.box(Math.max(R * 0.8, 0.1), y, z1 - 0.03, 0.09, 0.13, 0.04, 'paint');
  primary(g, y, z1, R * 0.8, Re, false);
  g.cyl(0, y, zh + 0.1, rd * 1.25, 0.016, 'steelw');
  boltCircle(g, [0, y, zh + 0.116], rd * 1.13, 12, [0, 0, 1], 0.007);
  d.cyl(0, y, zh + 0.116, rd * 0.8, 0.003, 'brass');
  for (let i = 0; i < 4; i++) { const t = (i + 0.5) * Math.PI / 2; d.cyl(Math.cos(t) * rd * 0.93, y + Math.sin(t) * rd * 0.93, zh + 0.116, 0.007, 0.026, 'steelw'); }
  casting(g, y, zh + 0.138, [[0, 0], [0, rd * 1.3], [0.008, rd * 1.3, 0.003], [GAS_TOP - 0.138, rd * 0.7, 0.03], [GAS_TOP - 0.138, 0]], 'alu', [[0, GAS_TOP - 0.138, rd * 1.3, rd * 0.7]]);
  if (c.Um >= 245) {
    const Rr = c.Um >= 362 ? Re + 0.2 : R + 0.09, tr = c.Um >= 362 ? 0.04 : 0.03, z = zh;
    g.ring(0, y, z, Rr, tr);
    for (let i = 0; i < 4; i++) { const t = (i + 0.5) * Math.PI / 2; d.cylAx([Math.cos(t) * R * 0.94, y + Math.sin(t) * R * 0.94, zh + 0.015], [Math.cos(t) * Rr, y + Math.sin(t) * Rr, z], 0.01, 'alu'); }
  }
  return { t: [Re + 0.22, y, z1], ztop: zh + GAS_TOP };
}

/* The damping resistor across the open delta of the residual windings, in a louvred case hung on the side of
   the marshalling box (m, from marshal()), where the three phases' leads meet. */
function damping(g, m) {
  const w = 0.12, h = 0.26, z = m.z0 + (m.z1 - m.z0) * 0.3, x = m.x - m.w / 2 - w / 2 - 0.012, d = new Detail(g);
  d.box(m.x - m.w / 2 - 0.006, m.y, z + 0.05, 0.012, 0.1, 0.12, 'steel');
  g.box(x, m.y, z, w, 0.18, h, 'paint');
  for (const s of [-1, 1]) { const F = face(g, [x, m.y + s * 0.09, z], [0, s, 0]); for (let i = 0; i < 5; i++) F.panel(0, 0.05 + i * 0.034, w * 0.7, 0.012, 0, 0.007, 'steelw'); }
  d.box(x, m.y, z + h, w + 0.03, 0.21, 0.008, 'steelw');
}
