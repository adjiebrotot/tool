/* Capacitor voltage transformer (cvt): one component of the library, in a file of its own (library.js gathers them).
   What it shares with the other instrument transformers is in instr.js, and the terminal box, the mounting plate
   and the way the ratio is read are the current and voltage transformers', so the three look alike side by side.

   How it works, and so what is drawn (GE Vernova OTCF and CCV, Arteche DDB and DFK, Trench):
   - The capacitor divider stands on top: hundreds of flat elements in series in oil. It comes in sealed units, one
     to 170 kV, two to 362 kV, three above. Every unit has its own steel bellows for the oil's expansion, in a ribbed
     cast aluminium housing at its upper end, so a joint between two units is a housing 287 to 327 mm high (OTCF
     dimension E), not a pair of flanges. The topmost housing has the lid with the line terminal, or a line trap.
   - The divider's tap, at about 22/√3 kV, goes down into the electromagnetic unit: an oil-filled cast tank with the
     intermediate transformer, the compensating reactor and the ferroresonance damping, a sight glass at the rear, a
     drain valve and the handle of the potential earthing switch, which earths the tap for work in the box.
   - The secondary terminal box is on the tank's flank, warmed by its oil. The damping is inside the tank, so a
     residual winding (x/3 V) brings no resistor to the marshalling box, as it does on an inductive unit.
   - Power line carrier leaves by the divider's low voltage end: a small bushing on the bottom flange, a copper lead
     to the carrier box (drain coil, spark gap, earthing switch) on the rear of the tank (Arteche), and from there an
     insulated lead to the line matching unit at working height on the support, which sends it on by coaxial cable.

   What follows from the ratings:
   - Capacitance times Um is the size of the elements, since every element takes the same voltage. GE's CCV has shed
     diameters of 350, 400 and 450 mm at about 1.07, 1.5 and 2.5 million pF kV, which the shed radius
     0.08 + 0.092 sqrt(C Um / 10^6) m fits. OTCF's standard units are at 0.9 million, its extra high capacitance ones
     at 2.7, Arteche's largest at 3.7. The housings are as wide as the sheds (356 and 446 mm in OTCF).
   - The burden over the class sizes the tank (cvtEmu in instr.js), and the voltage does not.
   - Each secondary winding has its cable and gland, and widens the terminal box. Makers fit up to four. */

import { Detail, bolt, bolts, boltCircle, face, gland, hatch } from './detail.js';
import { rrect, lug, strip, plate as sheet } from './shapes.js';
import { def, SUPH, SUPPORT, MAT, Geo, support, legR, riser, pad as pier } from './common.js';
import { CREEP, cvtStack, cvtC, cvtDims, cvtEmu, flange, marshal, casting, housing } from './instr.js';
import { secondaryBox, mountPlate } from './current-transformer.js';
import { vtWindings } from './voltage-transformer.js';
import { roundedRun } from '../geo.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/* ---- What the ratings ask for ---- */
/* The sizes that follow from them (m): rs and rc the insulator's shed and core radii, foot its bottom flange, J the
   height of the housing between two units, Li one unit's insulator, W the tank's width. */
export function cvtSize(c, P) {
  const n = Math.max(1, Math.round(P.units || 1)), s = clamp(Math.sqrt((P.C || cvtC(c)) * c.Um / 1e6), 0.75, 2.2);
  const rs = 0.08 + 0.092 * s, rc = rs - 0.058, foot = rc * 1.27 + 0.038;
  const J = n > 1 ? Math.min(0.233 + 0.057 * s, 0.22 * P.stackH / n) : 0;
  return { n, rs, rc, foot, J, Li: (P.stackH - (n - 1) * J) / n, W: Math.max(0.52 * cvtEmu(P.cls).w, 2 * foot + 0.02) };
}
/* One phase's mass (kg), for the rating plate: the electromagnetic unit, the insulators with their elements by
   their length and section, and the housings between them. Fitted to OTCF (185 kg at 72.5 kV to 1130 at 765). */
export function cvtMass(c, P) {
  const S = cvtSize(c, P);
  return 141 * cvtEmu(P.cls).k ** 0.55 + 2900 * S.rs * S.rs * S.n * S.Li + 45 * (S.n - 1);
}
const onCarrier = (hf, k) => hf === 'yes' || String(hf).includes('L' + (k + 1));

def({
  type: 'cvt', name: 'Capacitor voltage transformer', short: 'Capacitor VT', group: 'instr', desig: 'T5', role: 'shunt', kind: 'bay',
  params: [SUPH, CREEP,
    { k: 'stackH', label: 'Capacitor stack height', unit: 'm', min: 0.4, max: 9, step: 0.05, def: (c, P) => cvtStack(c, P), tip: 'Flange to flange, with the housings between the units. The default is the makers\' unit lengths at 25 mm/kV, longer for heavier pollution; one maker\'s stacks with their housings come to 2.2 m at 245 kV, 3.1 m at 362 kV and 4.0 m at 420 kV. CVTs are made from 72.5 kV (IEC 61869-5); below it use an inductive VT.' },
    { k: 'units', label: 'Capacitor units', min: 1, max: 5, step: 1, def: (c, P) => Math.max(1, Math.min(5, Math.ceil(P.stackH / 1.45 - 0.02))), tip: 'Sealed divider sections, each with its own oil bellows in the cast housing at its top. Makers build them up to about 1.4 m long, so the stack length sets how many: one to 170 kV, two to 362 kV, three above, one more on a long creepage stack.' },
    { k: 'support', label: SUPPORT.label, opts: SUPPORT.opts, def: c => c.Um <= 170 ? 'common' : 'individual' }, MAT,
    { k: 'hf', label: 'Carrier (HF) terminal', opts: [['no', 'None'], ['yes', 'Fitted on every phase'], ['L1L2', 'On L1 and L2'], ['L2L3', 'On L2 and L3'], ['L1L3', 'On L1 and L3'], ['L1', 'On L1'], ['L2', 'On L2'], ['L3', 'On L3']], def: () => 'no', tip: 'Couples power line carrier through the CVT: a carrier box on the tank with the drain coil, spark gap and earthing switch, and a line matching unit on the support. Fit it on the phases with a line trap; a line bay drawn with a trap has it.' },
    { k: 'ratio', label: 'Ratio', text: true, def: c => `${c.kv}/√3 : 0.11/√3 : 0.11/√3 kV`, tip: 'Primary over the secondary windings, in kV. Each secondary, up to about four, has its own fuse or MCB, cable and gland.' },
    { k: 'cls', label: 'Class', text: true, def: () => '0.2/3P', tip: 'Metering class, then protection class, each with its burden if known: 0.2 100 VA/3P 50 VA. A finer class or a larger burden needs a larger transformer in the tank, and the taller tank lifts the stack.' },
    { k: 'C', label: 'Capacitance', unit: 'pF', min: 1000, max: 20000, step: 100, def: c => cvtC(c), tip: 'Of the whole divider. Sets the carrier coupling and the burden it can carry. More needs larger capacitor elements, so a stouter insulator. At 145 kV makers offer about 6000 pF as standard and 19000 pF as extra high capacitance, and less in proportion at a higher voltage.' }],
  // The bay keeps the length it always had, so yards laid out before keep their spacing; a larger tank adds to it
  len: (P, c) => 1.2 + Math.max(0, cvtSize(c || { Um: 145 }, P).W - 0.52),
  build(P, ctx) {
    const g = new Geo(), c = ctx.c, term = [], D = cvtDims(c, P), S = cvtSize(c, P), z0 = D.z0, a = S.W / 2, n = vtWindings(P);
    const sup = support(g, ctx, P, [0], z0), rt = P.support === 'individual' ? legR(z0) * 0.82 : 0;
    const xb = a + 0.14, zg = z0 - 0.04, ri = { r: S.rs, rc: S.rc }, Rh = S.rs + 0.003, lo = Math.min(...ctx.ph), hi = Math.max(...ctx.ph);
    // A corona ring from 245 kV (GE fits an electrode from 245 kV, Pfiffner from 420 kV), a heavier tube from 420 kV
    const Rg = 0.25 + 0.0004 * c.Um, rg = c.Um >= 245, rt2 = c.Um >= 420 ? 0.05 : 0.04, zr = D.top - 0.06;
    ctx.ph.forEach((y, k) => {
      mountPlate(g, y, z0, S.W + 0.08, 0.02, rt);
      const hBox = Math.min(0.42, D.He * 0.72);
      const T = emuTank(g, y, z0, D.zb, S.W, S.foot, hBox);
      secondaryBox(g, y, a + 0.045, a + 0.28, xb, z0 + 0.1, hBox, n, zg);
      if (onCarrier(P.hf, k)) {
        const q = carrierBox(g, y, T, D.zb, S.foot);
        // The matching unit: on the column below, on a common frame on the leg beside an outer phase, on a post of its own under the middle one
        const leg = sup && (y === lo ? sup.y0 : y === hi ? sup.y1 : null);
        matchingUnit(g, q, z0, sup ? { y: leg, w: sup.w / 2, bd: sup.bd } : { y, w: legR(z0) }, a + 1.04);
      }
      // The divider: its bottom flange on the cover, then the units, each insulator with its bellows housing over it
      flange(g, y, D.zb, S.foot);
      let z = D.zb + 0.05;
      for (let i = 0; i < S.n; i++) {
        housing(g, y, z, S.Li, ri, P.mat, [1, 1]);
        z += S.Li;
        if (i < S.n - 1) { drum(g, y, z, S.J, Rh, S.rc); z += S.J; }
      }
      topHousing(g, y, D.top, Rh, S.rc);
      if (rg) {
        g.ring(0, y, zr, Rg, rt2);
        // Four flat arms from the lid's bolts down to it
        const zl = D.top + 0.156, e = strip([[Rh - 0.03, zl], [Rh + 0.02, zl], [Rg - rt2 * 0.55, zr + rt2 * 0.8]], 0.008), q = [0, 1, 2, 3].map(i => Math.PI / 4 + i * Math.PI / 2);
        for (const t of q) g.ext([-Math.sin(t) * 0.02, y + Math.cos(t) * 0.02, 0], [Math.sin(t), -Math.cos(t), 0], 0.04, e, 'alu', { u: [Math.cos(t), Math.sin(t), 0] });
        bolts(g, q.map(t => [Math.cos(t) * (Rh - 0.012), y + Math.sin(t) * (Rh - 0.012), zl + 0.004]), [0, 0, 1], 0.0095);
      }
      term.push({ t: [0, y, D.top + D.cap + 0.12] });
      ctx.live.push({ k, lowZ: rg ? zr - rt2 : D.top, insBase: D.zb, halfW: rg ? Rg + rt2 : Math.max(0.22, S.rs + 0.004) });
    });
    marshal(g, sup, ctx, xb, zg, z0, { r: 0.022 * clamp(Math.sqrt(n / 3), 1, 1.4) });
    return { prims: g.p, term };
  },
});

/* ---- The electromagnetic unit ---- */
/* An earthing switch's handle on a face that looks along n, its pivot at p: a boss, the hooked lever and the plate
   with its two positions, open above and closed below. s: which way the lever hangs. */
function lever(g, p, n, s) {
  const d = new Detail(g), P = (u, v, w) => [p[0] - n[1] * s * u, p[1] + n[1] * w, p[2] + v];
  d.cylAx(P(0, 0, -0.03), P(0, 0, 0.022), 0.019, 'steelw');
  g.ext(P(0, 0, 0.012), n, 0.007, strip([[0.012, 0.012], [-0.045, -0.045], [-0.072, -0.052], [-0.09, -0.036], [-0.088, -0.014]].map(([x, z]) => [x * s, z]), 0.014), 'warn', { u: [-n[1], 0, 0] });
  bolt(g, P(0, 0, 0.022), n, 0.009);
  const F = face(g, P(0.066, -0.06, 0), n);
  F.panel(0, 0, 0.055, 0.08, -0.012, 0.014, 'sign');
  for (const v of [0.012, 0.052]) F.panel(0, v, 0.036, 0.016, 0.002, 0.001, v > 0.03 ? 'indO' : 'indC');
}
/* The tank, from the support's top z0 to the insulator's bottom flange at zb: a cast pan W wide that narrows to its
   foot, four legs on holes 450 mm apart, a cover bolted all round and raised to the insulator, so rain runs off
   the seal. Gives { half(z), zf, zc, a } for what is fixed to it. */
function emuTank(g, y, z0, zb, W, foot, hBox) {
  const d = new Detail(g), a = W / 2, zp = z0 + 0.02, zf = zp + 0.04, zc = zb - 0.075, H = zc - zf, b = 0.8, rr = Math.min(0.06, W * 0.12);
  const half = z => a * (b + (1 - b) * clamp((z - zf) / H, 0, 1)), diag = z => (half(z) - rr * half(z) / (a * b) * (1 - Math.SQRT1_2)) * Math.SQRT2;
  g.box(0, y, zp, W, W, zc - zp, 'tank').only2d = true;
  g.box(0, y, zc, W + 0.05, W + 0.05, 0.03, 'tank').only2d = true;
  g.ext([0, y, zf], [0, 0, 1], H, rrect(2 * a * b, 2 * a * b, rr, 3), 'tank', { s2: [1 / b, 1 / b] });
  // The legs, each a rib up the pan's corner with a foot
  const rf = 0.225 * W / 0.52 * Math.SQRT2, hl = H * 0.62, q = [0, 1, 2, 3].map(i => Math.PI / 4 + i * Math.PI / 2);
  for (const t of q) {
    const u = [Math.cos(t), Math.sin(t), 0], w = 0.055, z = zp + hl;
    g.ext([-u[1] * w / 2, y + u[0] * w / 2, zp], [u[1], -u[0], 0], w, [[diag(zf) - 0.05, 0.045], [rf - 0.07, 0], [rf + 0.045, 0], [rf + 0.045, 0.016], [rf - 0.02, 0.02], [rf - 0.022, 0.06], [diag(z) + 0.004, hl], [diag(z) - 0.05, hl]], 'tank', { u });
  }
  bolts(g, q.map(t => [Math.cos(t) * (rf + 0.012), y + Math.sin(t) * (rf + 0.012), zp + 0.017]), [0, 0, 1], 0.013);
  // The pan's flange, the gasket and the cover, bolted together all round
  const e = a + 0.028, rF = rr / b + 0.028, F = rrect(2 * e, 2 * e, rF, 3), rb = clamp(foot + 0.06, foot + 0.002, a - 0.004);
  g.ext([0, y, zc], [0, 0, 1], 0.013, F, 'tank');
  g.ext([0, y, zc + 0.013], [0, 0, 1], 0.003, rrect(2 * e - 0.004, 2 * e - 0.004, rF - 0.002, 3), 'rubber');
  g.ext([0, y, zc + 0.016], [0, 0, 1], 0.014, F, 'tank');
  const nb = Math.max(3, Math.round(W / 0.095)), t = Array.from({ length: nb }, (_, i) => (-1 + 2 * i / (nb - 1)) * (a - rr * 0.75)), r = a + 0.013;
  bolts(g, t.flatMap(v => [[v, y - r, zc + 0.03], [v, y + r, zc + 0.03], [-r, y + v, zc + 0.03], [r, y + v, zc + 0.03]]), [0, 0, 1], 0.009);
  casting(g, y, zc + 0.03, [[0, rb + 0.008], [0.006, rb + 0.006], [0.012, rb - 0.004, 0.006], [0.037, foot, 0.008], [0.045, foot], [0.045, 0]], 'tank', [[0, 0.045, rb, foot]]);
  // Four lifting eyes at its corners (OTCF is lifted by the tank, never by the terminal)
  const eye = lug(0.032, 0.05, 0.014), rl = (e - rF * (1 - Math.SQRT1_2)) * Math.SQRT2 - 0.036;
  for (const v of q) g.ext([Math.cos(v) * rl + Math.sin(v) * 0.007, y + Math.sin(v) * rl - Math.cos(v) * 0.007, zc + 0.028], [-Math.sin(v), Math.cos(v), 0], 0.014, eye.pg, 'tank', { u: [0, 0, 1], holes: eye.holes });
  // The secondary leads' duct into the terminal box, which stands clear of the cover's flange
  const hd = Math.min(0.13, H * 0.5), zd = Math.min(zf + H * 0.45, z0 + 0.1 + hBox / 2);
  g.box((half(zd - hd / 2) + a + 0.04) / 2, y, zd - hd / 2, a + 0.05 - half(zd - hd / 2), 0.2, hd, 'tank');
  // Two earthing terminals, 50 by 100 mm with two 14 mm holes, one bonded to the steel by a copper strap
  const ze = zp + 0.105, he = half(ze);
  for (const s of [-1, 1]) {
    sheet(g, [0, y + s * (he - 0.012), ze], [0, s, 0], rrect(0.05, 0.1, 0.006, 1), 0.026, 'steelw', { holes: [[0, 0.025, 0.007], [0, -0.025, 0.007]] });
    bolts(g, [-1, 1].map(v => [0, y + s * (he + (s < 0 ? 0.018 : 0.014)), ze + v * 0.025]), [0, s, 0], 0.0105);
  }
  g.ext([0.02, y, 0], [-1, 0, 0], 0.04, [[he + 0.014, ze + 0.045], [he + 0.014, zp + 0.004], [he + 0.06, zp], [he + 0.06, zp + 0.004], [he + 0.018, zp + 0.008], [he + 0.018, ze + 0.045]], 'cu', { u: [0, -1, 0] });
  bolt(g, [0, y - he - 0.046, zp + 0.005], [0, 0, 1], 0.0105);
  // At the rear, away from the terminal box: the oil sight glass, and the drain and sampling valve below it
  const ys = y - a * 0.52, zs = zf + H * 0.68, zv = zp + 0.075, X = (z, v) => -half(z) - v;
  d.cylAx([X(zs, -0.02), ys, zs], [X(zs, 0.014), ys, zs], 0.05, 'steelw');
  d.cylAx([X(zs, 0.014), ys, zs], [X(zs, 0.018), ys, zs], 0.031, 'glass');
  d.box(X(zs, 0.019), ys, zs - 0.004, 0.003, 0.045, 0.006, 'warn');
  bolts(g, [0, 1, 2, 3, 4, 5].map(i => [X(zs, 0.014), ys + Math.cos(i * Math.PI / 3) * 0.041, zs + Math.sin(i * Math.PI / 3) * 0.041]), [-1, 0, 0], 0.006);
  d.cylAx([X(zv, -0.015), ys, zv], [X(zv, 0.045), ys, zv], 0.016, 'brass');
  d.cylAx([X(zv, 0.014), ys, zv], [X(zv, 0.036), ys, zv], 0.023, 'brass').hex = true;
  d.cylAx([X(zv, 0.045), ys, zv], [X(zv, 0.07), ys, zv], 0.021, 'steelw');
  d.cylAx([X(zv, 0.025), ys, zv], [X(zv, 0.025), ys, zv + 0.045], 0.008, 'brass');
  d.box(X(zv, 0.025), ys, zv + 0.045, 0.012, 0.05, 0.008, 'valve');
  // On its flank beside the box, the potential earthing switch
  const zl = zf + H * 0.74;
  lever(g, [a * 0.42, y - half(zl) - 0.006, zl], [0, -1, 0], 1);
  return { half, zf, zc, a, H };
}

/* ---- Power line carrier ---- */
/* The carrier box at the rear of the tank: the drain coil, which takes the power frequency current to earth and stops the
   carrier, the gap across it, and the earthing switch. Gives where its lead leaves, below. */
function carrierBox(g, y, T, zb, foot) {
  const d = new Detail(g), z = T.zf + 0.02, h = Math.min(0.2, T.H * 0.62), x = -(T.a + 0.085), yc = y + 0.07, w = 0.22, dp = 0.15, x0 = -T.half(z) + 0.01;
  g.box((x0 + x + dp / 2) / 2 - 0.005, yc, z + 0.03, x0 - x - dp / 2 + 0.01, 0.14, h - 0.06, 'tank');
  g.box(x, yc, z, dp, w, h, 'cab');
  const F = face(g, [x - dp / 2, yc, z], [-1, 0, 0]);
  F.panel(0, 0.008, w - 0.016, h - 0.016, 0, 0.004, 'rubber');
  F.panel(0, 0.004, w - 0.008, h - 0.008, 0.004, 0.01, 'paint');
  bolts(g, [-1, 1].flatMap(u => [0.02, h - 0.02].map(v => F.at(u * (w / 2 - 0.018), v, 0.014))), [-1, 0, 0], 0.006);
  d.box(x, yc, z + h, dp + 0.03, w + 0.024, 0.006, 'cab');
  lever(g, [x + 0.022, yc + w / 2, z + h * 0.62], [0, 1, 0], -1);
  // From the divider's low voltage end, through its bushing on the bottom flange, past the cover, down into the box
  const zh = zb + 0.024, xe = -foot - 0.062, top = z + h + 0.006;
  g.insAx([-foot + 0.004, y, zh], [xe, y, zh], 0.024, 0.014, 'poly');
  g.insAx([x, yc, top], [x, yc, top + 0.045], 0.024, 0.014, 'poly');
  bolts(g, [[xe, y, zh]], [-1, 0, 0], 0.009, 'brass');
  g.tube(roundedRun([[xe - 0.008, y, zh], [Math.min(x, xe - 0.05), y, zh], [x, yc, zh - 0.02], [x, yc, top + 0.04]], 0.03), 0.006, 'cu');
  // The lead out, through an insulated entry in the floor
  d.cylAx([x, yc, z], [x, yc, z - 0.035], 0.022, 'rubber', 0.014);
  return { x, y: yc, z: z - 0.03 };
}
/* The line matching unit (transformer, filter and arrester in one weatherproof box) within reach of the ground. at:
   { y, w } the column it is on, w half its width, y null for a post of its own under the phase. The insulated lead comes
   down clear of the steel to its bushing; its coaxial cable goes in conduit to the trench, at x = xt. */
function matchingUnit(g, q, z0, at, xt) {
  const d = new Detail(g), post = at.y == null, W = 0.3, H = 0.38, dp = 0.18, top = Math.min(1.62, z0 - 0.5), z = Math.max(0.24, top - H), h = Math.max(0.26, top - z);
  const w = post ? 0.045 : at.w, xc = post ? q.x + 0.18 : 0, y = post ? q.y : at.y, x = xc - w - 0.05 - dp / 2;   // (clear of the column's base plate)
  if (post) { pier(g, xc, y, 0.4, 0.15); g.cyl(xc, y, 0.15, w, z + h - 0.15, 'galv'); }
  // Two rails clamp it to the column
  for (const f of [0.16, 0.8]) g.box(xc - w - 0.02, y, z + h * f, 0.065, Math.max(W * 0.8, 2 * w + 0.06), 0.045, 'galv');
  g.box(x, y, z, dp, W, h, 'cab');
  hatch(g, [x - dp / 2, y, z + 0.012], [-1, 0, 0], W - 0.03, h - 0.03);
  d.box(x - 0.01, y, z + h, dp + 0.05, W + 0.04, 0.008, 'cab');
  // Its line side bushing, the lead, and the lead's stand-offs under a common beam
  const zt = z + h + 0.008, xl = x, zr = at.bd ? z0 - at.bd - 0.09 : z0 - 0.3;
  g.insAx([xl, y, zt], [xl, y, zt + 0.06], 0.03, 0.016, 'poly');
  g.tube(roundedRun([[q.x, q.y, q.z], [q.x, q.y, zr], [xl, y, Math.min(zr, zr - Math.abs(xl - q.x))], [xl, y, zt + 0.055]], 0.06), 0.008, 'rubber');
  // The coaxial cable's conduit and the earth
  const yc = y + W * 0.28;
  gland(g, x, yc, z, 0.014);
  g.tube(roundedRun([[x, yc, z - 0.02], [x, yc, -0.45], [xt, yc, -0.45]], 0.25), 0.014, 'steel');
  riser(g, x, y - W * 0.3, z + 0.03, -1, 0);
}

/* ---- The divider ---- */
/* The cast housing round a unit's bellows, from z, h high and R in radius: two flanges with ribs between them, and
   the bolts to the insulator below and, between two units, to the one above. */
function drum(g, y, z, h, R, rc, lid = false) {
  const t = Math.min(0.016, h * 0.2), rn = rc * 1.27, Rb = R - 0.024, m = 12;
  casting(g, y, z, [[0, rn - 0.01], [0, R], [t, R, 0.003], [t, Rb], [h - t, Rb], [h - t, R], [h, R, 0.003], [h, 0]], 'paint', [[0, h, R]]);
  if (h > 4 * t) {
    const pg = Array.from({ length: m }, (_, i) => { const a = (i + 0.5) * 2 * Math.PI / m, b = 0.007; return [[-b / Rb, Rb - 0.004], [-b / R, R - 0.004], [b / R, R - 0.004], [b / Rb, Rb - 0.004]].map(([o, r]) => [r * Math.cos(a + o), r * Math.sin(a + o)]); }).flat();
    g.ext([0, y, z + t], [0, 0, 1], h - 2 * t, pg, 'paint', { u: [1, 0, 0] });
  }
  const rb = (rn + R) / 2 + 0.002, sz = Math.min(0.0085, (R - rn) * 0.36), c = lid ? [-1] : [-1, 1];
  for (const s of c) boltCircle(g, [0, y, s < 0 ? z : z + h], rb, R > 0.21 ? 12 : 8, [0, 0, s], sz);
}
/* The top of the stack: the uppermost unit's housing with an oil level glass (CCV), its lid, and on the lid's neck the
   terminal, a flat pad 120 mm square with four 14 mm holes, where a line trap's adapter goes too. */
function topHousing(g, y, z, R, rc) {
  const d = new Detail(g), h = 0.14, zl = z + h;
  drum(g, y, z, h, R, rc, true);
  casting(g, y, zl, [[0, 0], [0, R], [0.012, R, 0.003], [0.013, R - 0.024], [0.03, R - 0.034, 0.012], [0.052, R * 0.45, 0.05], [0.07, 0.062, 0.03], [0.142, 0.056], [0.142, 0]], 'paint',
    [[0, 0.012, R], [0.012, 0.05, R - 0.024, 0.062], [0.062, 0.08, 0.06]]);
  boltCircle(g, [0, y, zl + 0.012], R - 0.012, R > 0.21 ? 12 : 8, [0, 0, 1], 0.0085);
  d.cylAx([R - 0.03, y, z + 0.07], [R + 0.002, y, z + 0.07], 0.03, 'steelw');
  d.cylAx([R + 0.002, y, z + 0.07], [R + 0.005, y, z + 0.07], 0.021, 'glass');
  const zt = z + 0.28;
  g.box(0, y, zt, 0.12, 0.12, 0.03, 'alu').only2d = true;
  const at = [-1, 1].flatMap(i => [-1, 1].map(j => [i * 0.035, j * 0.035]));
  sheet(g, [0, y, zt], [0, 0, 1], rrect(0.12, 0.12, 0.008, 2), 0.03, 'alu', { holes: at.map(v => [...v, 0.007]) });
  bolts(g, at.map(([i, j]) => [i, y + j, zt + 0.03]), [0, 0, 1], 0.0105);
}
