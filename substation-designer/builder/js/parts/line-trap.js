/* Line trap (lt): one component of the library, in a file of its own (library.js gathers them).
   What it shares with the other arresters, line traps, post insulators and sealing ends is in line.js. */

import { Detail, bolt, boltCircle, placard } from './detail.js';
import { def, SUPH, r2, interp, MAT, Geo, insR, clearanceN, pad, pedestal } from './common.js';
import { LT_MOUNT, PHASE_SEL, LT_D, vpad, onPhase, tri } from './line.js';
import { cvtDims, cvtStack } from './instr.js';

/* The winding behind the outline. Turns follow from the inductance by Wheeler's long-coil
   formula, L (uH) = r^2 N^2 / (9 r + 10 l) with the radius r and length l in inches. The
   aluminium is sized at about 1.3 A/mm2, the density a naturally cooled dry-type air-core
   winding runs at; one profile (up to about 48 mm across) per layer per turn, and more layers
   in parallel, each a cylinder of its own with a glass-fibre cooling duct between them, as the
   current rises (GE Vernova OSD and MCD, Trench). 0.5 mH at 2000 A on the 1.39 m coil comes to
   22 turns in two layers; 0.1 mH at 400 A to 19 turns in one. */
export function ltWinding(P) {
  const r = P.coilD / 2 / 0.0254, l = P.coilH / 0.0254;
  const turns = Math.max(6, Math.min(60, Math.round(Math.sqrt(P.mH * 1000 * (9 * r + 10 * l)) / r)));
  const wire = Math.min(0.024, 0.4 * P.coilH / turns), area = Math.PI * (wire * 1000) ** 2;
  const duct = 0.025, free = P.coilD / 2 - 0.16;   // leave room in the bore for the tuning device
  let layers = Math.max(1, Math.min(4, Math.ceil(P.Ir / 1.3 / area)));
  while (layers > 1 && layers * 2 * wire + (layers - 1) * duct > free) layers--;
  return { turns, wire, layers, duct, wall: layers * 2 * wire + (layers - 1) * duct };
}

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
    { k: 'Ir', label: 'Rated current', unit: 'A', min: 50, max: 12000, step: 50, def: c => c.Irf || 2000, tip: 'Continuous current the winding carries. A higher current means a thicker, taller coil.' },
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
    const W = ltWinding(P), arms = P.coilD < 1.5 ? 6 : 12, armW = P.coilD < 1.5 ? 0.07 : 0.09;
    // The aluminium pedestal under the bottom cross arms keeps the coil's field off the post
    // caps or the CVT cap, which it would otherwise heat. Its legs stand apart: a ring or a
    // brace joining them round the axis would be a shorted turn.
    const ped = r2(Math.min(0.45, Math.max(0.15, 0.2 * P.coilD)));
    const pedR = R * 0.55;
    // The coil from zc: a cross arm spider top and bottom held together by a glass-fibre tie rod
    // up the axis; the winding, its turns from the inductance and its parallel layers from the
    // current, combed by glass-fibre spacers; inside, the tuning device on the tie rod and the
    // metal-oxide arrester across it; the bird barrier grid where ordered; split corona rings
    // above 245 kV; the terminals, flat bars welded to two cross arms and standing on edge to
    // keep eddy currents down. On a CVT the lower spider connects to the line.
    const coil = (y, zc) => {
      const zt = zc + 0.06 + P.coilH, bottom = zc + 0.06, d = new Detail(g);
      for (const zz of [zc, zt]) {
        g.cyl(0, y, zz, 0.12, 0.06, 'alu');
        for (let i = 0; i < arms; i++) {
          const a = i * 2 * Math.PI / arms, rm = (R + 0.1) / 2 + 0.01;
          g.box(rm * Math.cos(a), y + rm * Math.sin(a), zz, R - 0.08, armW, 0.06, 'alu', a);
        }
      }
      g.cyl(0, y, bottom, R, P.coilH, 'coil').only2d = true;
      // Each layer is a helix of the same turns; the outer one fills the envelope.
      for (let k = 0; k < W.layers; k++) {
        const rl = R - W.wire - k * (2 * W.wire + W.duct), seg = k ? 16 : 24, pts = [];
        for (let i = 0; i <= W.turns * seg; i++) {
          const a = 2 * Math.PI * i / seg;
          pts.push([rl * Math.cos(a), y + rl * Math.sin(a), bottom + W.wire + (P.coilH - 2 * W.wire) * i / (W.turns * seg)]);
        }
        d.tube(pts, W.wire, 'coil');
      }
      // A spacer comb through the whole wall under every cross arm, bolted to the arm ends
      for (let i = 0; i < arms; i++) {
        const a = i * 2 * Math.PI / arms, rs = R - W.wall / 2 + 0.005, x = rs * Math.cos(a), dy = rs * Math.sin(a);
        d.box(x, y + dy, bottom, W.wall + 0.01, 0.045, P.coilH, 'paint', a);
        bolt(g, [(R - 0.03) * Math.cos(a), y + (R - 0.03) * Math.sin(a), zt + 0.06]);
      }
      // The tie rod, the tuning device clamped on it (its cone towards the top arms) and its leads
      const rT = Math.min(0.11, R * 0.3), LT = Math.min(0.65, P.coilH * 0.55), zT = bottom + (P.coilH - LT) * 0.45;
      d.cyl(0, y, zc + 0.06, 0.04, P.coilH, 'poly');
      d.cyl(0, y, zT, rT, LT, 'cab');
      d.cyl(0, y, zT + LT, rT, 0.09, 'cab', rT * 0.4);
      for (const zz of [zT + 0.04, zT + LT - 0.06]) d.cyl(0, y, zz, rT + 0.006, 0.025, 'poly');
      d.tube([[rT * 0.5, y, zT + LT + 0.04], [rT * 0.5, y, zt]], 0.007, 'cond');
      d.tube([[rT * 0.5, y, zT], [rT * 0.5, y, bottom]], 0.007, 'cond');
      // The arrester in parallel, on two brackets off the tie rod
      const ra = Math.min(0.045, R * 0.12), LA = Math.min(0.45, LT * 0.8), ya = y + rT + 0.03 + ra, za = zT + (LT - LA) / 2;
      d.ins(0, ya, za, LA, ra, ra * 0.62, 'poly');
      for (const zz of [za + 0.01, za + LA - 0.03]) d.box(0, y + (rT + 0.03 + ra) / 2, zz, 0.03, rT + 0.03 + ra, 0.02, 'poly');
      d.tube([[0, ya, za + LA], [0, ya, zt - 0.05], [0, y + 0.1, zt]], 0.006, 'cond');
      d.tube([[0, ya, za], [0, ya, bottom + 0.05], [0, y + 0.1, zc + 0.06]], 0.006, 'cond');
      // The rating plate on the bottom hub
      placard(g, [0, y - 0.127, zc + 0.03], [0, -1, 0], 0.09, 0.05, 'np');
      if (P.bird === 'yes') {
        // A glass-fibre grid, not metal: a metal rim round the coil would be a shorted turn
        g.cyl(0, y, zt + 0.06, R * 0.97, 0.02, 'fence').only2d = true;
        for (let offset = 0.05 - R; offset < R; offset += 0.075) {
          const half = Math.sqrt(R ** 2 - offset ** 2);
          d.box(offset, y, zt + 0.06, 0.01, 2 * half, 0.01, 'poly');
          d.box(0, y + offset, zt + 0.07, 2 * half, 0.01, 0.01, 'poly');
        }
        d.ring(0, y, zt + 0.07, R, 0.011, 'poly');
        for (let i = 0; i < arms; i += arms / 6) {
          const a = i * 2 * Math.PI / arms;
          d.box((R - 0.05) * Math.cos(a), y + (R - 0.05) * Math.sin(a), zt + 0.06, 0.05, 0.05, 0.03, 'alu', a);
        }
      }
      if (big) {
        // Split, so that no current circulates in them
        const rr = r2(0.035 + 0.00004 * c.Um);
        for (const zz of [zt + 0.03, zc + 0.03]) {
          g.ring(0, y, zz, R + 0.06, rr).only2d = true;
          // Two half rings, the gaps where the terminals leave at 0 and 180 degrees
          for (const a0 of [0, Math.PI]) {
            const pts = [];
            for (let i = 0; i <= 32; i++) { const a = a0 + 0.12 + (Math.PI - 0.24) * i / 32; pts.push([(R + 0.06) * Math.cos(a), y + (R + 0.06) * Math.sin(a), zz]); }
            d.tube(pts, rr, 'alu');
            for (const p of [pts[0], pts[32]]) d.sph(p[0], p[1], p[2], rr, 'alu');
          }
          // On stand-offs from the arm ends
          for (let i = 0; i < arms; i += arms / 6) {
            if (i === 0 || i === arms / 2) continue;
            const a = i * 2 * Math.PI / arms;
            d.box((R + 0.04) * Math.cos(a), y + (R + 0.04) * Math.sin(a), zz - 0.015, 0.06, 0.03, 0.03, 'alu', a);
          }
        }
      }
      return { zt, term: [-1, 1].map(s => {
        const lower = P.mount === 'cvt' ? (ctx.lineSide || 1) : -1;
        const zz = (s === lower ? zc : zt) + 0.03;
        g.box(s * (R + 0.05), y, zz - 0.03, 0.12, 0.07, 0.06, 'alu');
        vpad(g, s * (R + 0.12), y, zz);
        for (const [dy, dz] of [[-0.022, -0.022], [0.022, -0.022], [-0.022, 0.022], [0.022, 0.022]]) bolt(g, [s * (R + 0.135), y + dy, zz + dz], [s, 0, 0], 0.008);
        const t = [s * (R + 0.2), y, zz];
        g.cylAx([s * (R + 0.12), y, zz], t, 0.04, 'alu', 0.03);
        return t;
      }) };
    };
    // A lifting eye standing on the top hub, or hanging under an arm (to tie a hung trap off
    // against sway), a steel ring on a short shank
    const eye = (x, y, z, dir) => {
      const d = new Detail(g), r = 0.035, zr = z + dir * (0.03 + r), pts = [];
      d.cyl(x, y, dir > 0 ? z : z - 0.03, 0.012, 0.03, 'galv');
      for (let i = 0; i <= 16; i++) { const a = i * Math.PI / 8; pts.push([x + r * Math.sin(a), y, zr - dir * r * Math.cos(a)]); }
      d.tube(pts, 0.01, 'galv');
    };
    // A beam of its own for a hung trap: two lattice columns clear of the outer coils by N
    if (P.mount === 'hang' && P.beam !== 'gantry') {
      const N = clearanceN(c.Um, c.LI, c.SI, c.clr).pe / 1000, ym = Math.max(...ctx.ph.map(Math.abs)) + R + N + 0.4;
      for (const yy of [-ym, ym]) {
        pad(g, 0, yy, 0.9);
        g.lat([0, yy, 0.15], [0, yy, P.baseZ + 0.35], 0.5);
      }
      g.lat([0, -ym, P.baseZ + 0.12], [0, ym, P.baseZ + 0.12], 0.45);
    }
    // Where the bottom spider sits, per mount
    const strL = 0.9 + 0.006 * c.Um;
    const zcOf = () => P.mount === 'cvt' ? P.baseZ + 0.03 + ped
      : P.mount === 'hang' ? P.baseZ - 0.15 - strL - 0.21 - 0.06 - P.coilH
      : z0 + 0.04 + P.insH + ped;
    ctx.ph.forEach((y, k) => {
      let zc = zcOf(), insBase, lowZ = zc;
      if (!onPhase(P.phases || 'all', k)) {
        // An uncoupled phase runs straight through at the coil's terminal height
        const zr = P.mount === 'hang' ? zc + 0.06 + P.coilH / 2 - 0.14 : P.mount === 'cvt' ? zc + 0.05 : zc + 0.1;
        const t = [0, y, r2(zr)];
        term.push({ a: t, b: t });
        return;
      }
      if (P.mount === 'cvt') {
        // On the CVT cap: a flange and three aluminium legs out to the bottom cross arms,
        // all at line potential with the cap
        g.cyl(0, y, P.baseZ, 0.18, 0.03, 'alu');
        boltCircle(g, [0, y, P.baseZ + 0.03], 0.15, 6, [0, 0, 1], 0.01);
        for (const [dx, dy] of tri(R * 0.45, Math.PI / 3)) g.cylAx([dx * 0.25, y + dy * 0.25, P.baseZ + 0.03], [dx, y + dy, zc], 0.035, 'alu');
        lowZ = P.baseZ;
        insBase = Math.max(2.25, P.baseZ - r2(c.ins * 1.2) - 0.1);
      } else if (P.mount === 'hang') {
        // A lifting lug on the tie rod at the top hub, a clevis, the suspension string; on the
        // gantry, a bracket off its beam towards +x. An eye under a bottom arm ties it off.
        const zs = P.baseZ - 0.15 - strL;
        if (P.beam === 'gantry') g.box(0.3, y, P.baseZ - 0.12, 0.85, 0.12, 0.12, 'steel');
        g.box(0, y, P.baseZ - 0.15, 0.25, 0.25, 0.15, 'steel');
        g.insAx([0, y, P.baseZ - 0.15], [0, y, zs], 0.13, 0.03, 'glass');
        g.box(0, y, zs - 0.15, 0.03, 0.09, 0.15, 'galv');
        new Detail(g).cylAx([0, y - 0.05, zs - 0.03], [0, y + 0.05, zs - 0.03], 0.012, 'galv');
        eye(-(R * 0.6), y, zc, -1);
        insBase = P.baseZ - 0.15;
      } else {
        // Its own pedestal with a tripod head, three post insulators, and on each an aluminium
        // pedestal leg up to a bottom cross arm
        const zp = z0 + 0.04 + P.insH;
        pedestal(g, 0, y, z0);
        g.cyl(0, y, z0, R * 0.62, 0.04, 'steel');
        for (const [dx, dy] of tri(pedR, 0)) g.ins(dx, y + dy, z0 + 0.04, P.insH, ri.r * 0.8, ri.rc * 0.8, P.mat);
        const d = new Detail(g);
        for (const [dx, dy] of tri(pedR, 0)) {
          d.cyl(dx, y + dy, zp, ri.rc * 1.2, 0.03, 'alu');
          boltCircle(g, [dx, y + dy, zp + 0.03], ri.rc * 0.9, 4, [0, 0, 1], 0.01);
          g.cyl(dx, y + dy, zp + 0.03, 0.04, ped - 0.03, 'alu');
        }
        lowZ = zp;
        insBase = z0;
      }
      const C = coil(y, zc);
      if (P.mount !== 'hang') eye(0, y, C.zt + 0.06, 1);
      term.push({ a: C.term[0], b: C.term[1] });
      ctx.live.push({ k, lowZ, insBase, halfW: R + (big ? 0.1 : 0.04) });
    });
    return { prims: g.p, term };
  },
});
