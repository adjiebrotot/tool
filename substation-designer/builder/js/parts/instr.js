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
   across the bay from the phase centre line (halfW).

   Each component is in a file of its own (current-transformer.js, voltage-transformer.js, capacitor-voltage-transformer.js); this file
   holds the pieces they share. */

import { roundedRun, rounded } from '../geo.js';
import { Detail, hatch, gland, bolt, flangeDetail, stays, dial, face, placard } from './detail.js';
import { Geo, insR, def, r2, interp, pad, pedestal, support, cabinet, SUPPORT, SUPH, MAT } from './common.js';

/* ---- Shared details ---------------------------------------------------------------------- */
/* A turned casting on the axis at y, from z: prof as in rounded() (geo.js). The drawings show the
   plain cylinders and cones it stands for (each [z0, height, r, r2], r2 the top radius). */
export function casting(g, y, z, prof, m, plain = []) {
  for (const [z0, h, r, r2] of plain) g.cyl(0, y, z + z0, r, h, m, r2).only2d = true;
  return new Detail(g).rev([0, y, z], [0, 0, 1], rounded(prof), m);
}
/* The hollow insulator between two flanges: thin drooping sheds, a long and a short one in turn,
   on a body that narrows a little towards the top, and at each end the cast collar the housing is
   cemented into. tp: [foot, top] times the core's radius. */
export function housing(g, y, z, h, ri, mat, tp = [1.05, 0.95]) {
  const q = Object.assign(g.ins(0, y, z, h, ri.r, ri.rc, mat), { sh: 'slim', tp }), d = new Detail(g), k = Math.min(0.075, h * 0.09);
  q.n = Math.max(3, Math.round((h - 2 * Math.min(0.06, h * 0.06)) / (mat === 'poly' ? 0.05 : 0.062)));
  const cup = r => rounded([[0, r * 1.27], [k * 0.45, r * 1.27, 0.008], [k * 0.6, r * 1.235, 0.006], [k, r * 1.235, 0.006], [k, r * 0.9]]);
  d.rev([0, y, z], [0, 0, 1], cup(ri.rc * tp[0]), 'alu', 24);
  d.rev([0, y, z + h], [0, 0, -1], cup(ri.rc * tp[1]), 'alu', 24);
  return q;
}
/* The rating plate: stainless, etched with the piece's ratings (plates.js), a screw at each corner.
   c its middle, normal the way it faces. */
export function plate(g, c, normal, w, h) {
  const F = face(g, [c[0], c[1], c[2] - h / 2], normal);
  F.panel(0, -0.004, w + 0.008, h + 0.008, 0, 0.003, 'steelw');
  placard(g, F.at(0, h / 2, 0.0035), normal, w, h, 'np');
  for (const u of [-1, 1]) for (const v of [0.008, h - 0.008]) bolt(g, F.at(u * (w / 2 - 0.008), v, 0.003), normal, 0.0035);
}
// A metal flange, a thin disc.
export function flange(g, y, z, r, m = 'alu', h = 0.05) {
  g.cyl(0, y, z, r, h, m);
  flangeDetail(g, 0, y, z, r, h);
}
export function tpad(g, x, y, z, m = 'alu') {
  g.box(x, y, z - 0.015, 0.16, 0.12, 0.03, m);
  for (const u of [-0.05, 0.05]) for (const v of [-0.036, 0.036]) bolt(g, [x + u, y + v, z + 0.015]);
}
// Secondary terminal box, with the cable gland plate under it.
export function tbox(g, x, y, z, w = 0.28, d = 0.42, h = 0.42) {
  g.box(x, y, z, w, d, h, 'cab');
  hatch(g, [x + w / 2, y, z + 0.015], [1, 0, 0], d - 0.03, h - 0.03);
  gland(g, x, y, z - 0.04, 0.022);
  g.box(x, y, z - 0.04, w * 0.8, d * 0.6, 0.04, 'steel');
}
// A metal-bellows oil expansion housing with its dome, from z, radius r. Gives back its top.
export function bellows(g, y, z, r, h) {
  // A pressed cover: bead at the foot, two swaged beads, a rounded shoulder and a shallow dome
  const bead = f => [[h * f - 0.014, r], [h * f - 0.007, r + 0.007, 0.006], [h * f + 0.007, r + 0.007, 0.006], [h * f + 0.014, r]], top = h + r * 0.45;
  casting(g, y, z, [[0, r + 0.012], [0.014, r + 0.012, 0.004], [0.016, r], ...bead(1 / 3), ...bead(2 / 3), [h + r * 0.08, r, r * 0.3], [h + r * 0.38, r * 0.42, r * 0.3], [h + r * 0.38, r * 0.36], [top, r * 0.35, 0.006], [top, 0]], 'alu',
    [[0, h, r], [h, r * 0.45, r, r * 0.35]]);
  const d = new Detail(g);
  d.cyl(0, y, z + h + r * 0.36, r * 0.39, r * 0.04, 'steelw');
  return z + top;
}
// A steel base plate the equipment bolts to on its support, from z.
export const base = (g, y, z, s = 0.6) => g.box(0, y, z, s, s, 0.04, 'steel');

/* Specific creepage: the pollution class sets how long the housing is (IEC TS 60815). The
   heights below are at 25 mm/kV; a heavier class stretches the insulator in proportion. */
export const CREEP = { k: 'creep', label: 'Specific creepage', unit: 'mm/kV', min: 16, max: 53.7, step: 0.1, def: () => 25,
  tip: 'Creepage over Um for the site\'s pollution (IEC TS 60815-1): 16 light, 20 medium, 25 heavy, 31 very heavy. Sets the insulator height\'s default.' };
const creepK = P => Math.min(1.8, Math.max(0.75, (P.creep || 25) / 25));
// The classes with their burdens: "0.2 100 VA/3P 50 VA", "100 VA 0.2/3P", IEEE's "0.3 WXYZ" too
const IEEE = { W: 12.5, X: 25, M: 35, Y: 75, Z: 200 };
export const vtClasses = text => String(text || '').replace(/(\d),(\d)/g, '$1.$2').split('/').map(s => s.trim()).filter(Boolean).map(s => {
  const va = s.match(/([\d.]+)\s*VA/i), k = s.replace(/[\d.]+\s*VA/i, '').match(/\d*\.?\d+/), w = s.match(/[WXMYZ]+/);
  return { cls: k ? +k[0] : 0, VA: va ? +va[1] : w ? w[0] === 'ZZ' ? 400 : Math.max(...[...w[0]].map(l => IEEE[l])) : 0 };
});
// The shortest insulator the lightning impulse level allows, as an arcing distance (m)
const arcMin = c => 0.0017 * (c.LI || 650);

/* CVT outline by Um and its parameters (a line trap mounted on it uses this too). The electromagnetic
   unit works at the divider's intermediate voltage, about 22/√3 kV whatever the line, so its tank keeps
   one size at every Um (GE OTCF: 485 mm to the insulator from 72.5 to 550 kV). What it grows with is the
   output: cvtEmu gives its width w and height h against the size for 100 VA at class 0.2 (or no burden
   written), by burden over class summed over the windings. Its width goes with that to the power 0.18, as GE CCV's
   tanks do (455, 555 and 610 mm for 50, 125 and 250 VA at class 0.2), its height to the power 0.15
   (OTCF 36 mm more for 200 VA than for 100, CCV 60 mm more from 125 to 250). */
export function cvtEmu(cls) {
  const need = vtClasses(cls).reduce((s, w) => s + (w.cls > 0 ? w.VA / w.cls : 0), 0), k = need ? need / 500 : 1;
  return { k, w: Math.min(1.45, Math.max(0.875, k ** 0.18)), h: Math.min(1.4, Math.max(0.88, k ** 0.15)) };
}
export function cvtDims(c, P) {
  const He = 0.4 * cvtEmu(P.cls).h, z0 = P.supH, zb = z0 + 0.04 + He;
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
export function itBase(g, y, z0, R, xb, hb = 0.4) {
  // Lifting lugs either side, earthing pad on the side away from the box. The oil level window
  // is up in the head or the bellows cover, where the makers put it (on the CVT, on its EMU).
  for (const s of [-1, 1]) g.box(0, y + s * R, z0 + hb * 0.85, 0.1, 0.03, 0.1, 'steel');
  g.box(-R - 0.01, y, z0 + 0.12, 0.04, 0.1, 0.14, 'steel');
  // Secondary box on the tank flank, gland plate under it
  dial(g, [-R - 0.034, y, z0 + 0.19], [-1, 0, 0], 0.062);
  for (const side of [-1, 1]) bolt(g, [0, y + side * (R + 0.015), z0 + hb * 0.85 + 0.05], [0, side, 0]);
  tbox(g, xb, y, z0 + 0.1, 0.26, 0.4, Math.min(0.42, hb));
}
/* The marshalling box and the secondary conduits. Each phase's conduit leaves its terminal box
   at (xb, y, zg); on a common support they run under the beam to a box bolted to its outer leg,
   on individual supports down each pedestal and under the ground to a box on its own post
   beside the middle phase. One conduit takes the cores on to the cable trench. r: a phase's conduit,
   wider where it holds more cables. Gives back where the box is. */
export function marshal(g, sup, ctx, xb, zg, z0, { r = 0.022 } = {}) {
  const ph = ctx.ph, xm = xb + (sup ? 0 : 0.75);
  const ym = sup ? sup.y0 - sup.w / 2 - 0.22 : 0, zmb = 1.0;
  const zr = sup ? z0 - sup.bd - 0.12 : -0.32;
  // Lower the cabinet on short supports to leave room for the entry bends.
  const top = sup ? Math.min(zmb + 0.6, zr - 0.24) : zmb + 0.6;
  const bottom = Math.min(zmb, top - 0.48);
  if (sup) {
    for (const zz of [bottom + 0.1, top - 0.1]) g.box(xm, (ym + sup.y0) / 2, zz, 0.06, Math.abs(ym - sup.y0) + 0.05, 0.05, 'galv');
  } else {
    g.cyl(xm, ym, 0, 0.05, bottom, 'galv');
    pad(g, xm, ym, 0.4, 0.15);
  }
  cabinet(g, xm, ym, bottom, 0.4, 0.26, top - bottom);
  ph.forEach((y, i) => {
    const x = xm + (i - (ph.length - 1) / 2) * 0.105;
    const path = sup
      ? [[xb, y, zg], [xb, y, zr + 0.12], [x, y, zr], [x, ym, zr], [x, ym, top]]
      : [[xb, y, zg], [xb, y, zr], [x, y, zr], [x, ym + 0.08, zr], [x, ym + 0.08, bottom]];
    if (sup) g.cyl(x, ym, top + 0.04, r + 0.012, 0.045, 'brass');
    else gland(g, x, ym + 0.08, bottom, r);
    g.tube(roundedRun(path), r, 'steel');
  });
  const yo = ym - 0.08;
  gland(g, xm, yo, bottom, 0.03);
  g.tube(roundedRun([[xm, yo, bottom], [xm, yo, -0.45], [xm + 0.9, yo, -0.45]], 0.35), 0.03, 'steel');
  return { x: xm, y: ym, z0: bottom, z1: top, w: 0.4, d: 0.26 };
}
// A ring either side of the primary head or top fitting, for the higher systems
export function topRing(g, y, z, c, R) {
  if (c.Um < 362) return;
  stays(g, 0, y, z + 0.06, z, R);
  g.ring(0, y, z, R, 0.04);
}
/* Top-core CT: P1/P2 centre above the base plate by Um (GE OSKF dimension B, Pfiffner JOF),
   and the base and head sizes; the insulator takes what is left. Hairpin CT: the overall height
   (Pfiffner JOF-T 1386 mm to 36 kV and 1580 mm at 72.5 kV, then about a top-core CT's) with a
   squat core tank, a small head and a fat hollow insulator round the U-shaped primary. */
const CT_B = [[36, 1.15], [72.5, 1.46], [145, 2.0], [245, 2.86], [362, 3.63], [420, 3.87], [550, 4.58]];
const CT_T = [[36, 1.386], [72.5, 1.58], [145, 2.45], [245, 3.4], [362, 4.4], [420, 4.8], [550, 5.6]];
export const ctHead = c => ({ Hb: 0.25 + 0.0005 * c.Um, Hh: 0.38 + 0.0011 * c.Um });
export const ctTank = c => ({ Rt: Math.min(0.6, 0.3 + 0.0005 * c.Um), Ht: 0.3 + 0.0007 * c.Um, Hh: 0.2 + 0.0006 * c.Um, hbl: 0.12 + 0.0004 * c.Um });
export function ctInsH(c, P) {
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

/* ---- Inductive voltage transformer --------------------------------------------------------- */
/* Inductive VT: overall height A by Um (GE OTEF, Pfiffner EOF) and the primary terminal on the
   head under the bellows cover, A less 120 mm to 170 kV, 300 mm at 245 kV, 500 mm at 420 kV. */
const VT_A = [[36, 1.15], [72.5, 1.49], [145, 2.2], [245, 3.4], [362, 4.79], [420, 5.29], [550, 6.0]];
export const VT_AB = [[170, 0.12], [245, 0.3], [420, 0.5], [550, 0.55]];
export const vtTank = c => ({ Rt: Math.min(0.55, 0.3 + 0.0004 * c.Um), Ht: 0.4 + 0.0008 * c.Um });
export const vtInsH = (c, P) => r2(Math.max(arcMin(c) * 0.9, interp(VT_A, c.Um)[0] - interp(VT_AB, c.Um)[0] - 0.24 - vtTank(c).Ht) * creepK(P));

/* ---- Capacitor voltage transformer ------------------------------------------------------- */
// Capacitance of the divider in pF: higher on the lower systems, where the stack is shorter.
export const cvtC = c => c.Um <= 72.5 ? 10000 : c.Um <= 170 ? 8800 : c.Um <= 245 ? 6600 : c.Um <= 362 ? 5500 : 4400;
