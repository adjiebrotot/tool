/* Line trap (lt): one component of the library, in a file of its own (library.js gathers them).
   What it shares with the other arresters, line traps, post insulators and sealing ends is in line.js.

   A line trap (wave trap) is an air-core coil in series with the line. At 50 or 60 Hz it is a
   fraction of an ohm; at the carrier's 30 to 500 kHz the coil, with the tuning device across it, is a
   high impedance that keeps the signal on the line (IEC 60353). The current goes in at one terminal,
   along the cross arm it is welded to, down the winding and out at the other end:

     winding   open style: bare aluminium bars of rectangular section wound with air between the turns,
               one or more in parallel, held apart by glass-fibre combs. Encapsulated: insulated
               aluminium cable wound in concentric cylinders of resin and glass, all in parallel, with
               sticks between them for the cooling ducts (GE Vernova GEA-N50059: OSD and MCD; ARTECHE).
     ends      an aluminium spider at each end, square tubes on an open coil and blades on edge on an
               encapsulated one, pulled together by a glass-fibre tie rod up the axis. A lifting lug is
               bolted to the rod's top end; a hung trap has a second one at its foot against sway.
     inside    the tuning device in clamps on the tie rod, and a metal-oxide arrester across it. The
               arrester must sit through a fault, so its rating follows the inductance and the fault
               current: 3.0 to 4.0 kV at 0.2 mH and 7.6 to 9.9 kV at 0.5 mH for 40 kA (IPTO SS-38/8),
               1.2 times the fault's drop across the coil.
     pedestal  aluminium legs that hold the coil off the insulator caps or the CVT, which its field would
               heat: 150 mm at 400 A, 380 mm from 2000 A (Ritz). They stand apart, with no closed loop.
     terminals flat pads 13 mm or more thick with four 14 mm holes, 100 or 127 mm wide, and six or nine
               holes at the highest currents (GE manual 11142).
     corona    a ring at each end, bigger than the coil, split so that it is not a shorted turn and with
               only one strap of each half in metal. Seldom needed to 245 kV (GE Vernova). Makers stand
               it clear past the cross arms; here it is level with their outer face.
     birds     a grid of glass-fibre across the bore under the cross arms, that no 16 mm ball passes
               (IPTO, IS 8792); drawn here with fewer bars. Many utilities want one at both ends.

   Judged, no source found: the combs' spacing, the ducts, the cross arms' section, the tuning
   device's size, the arrester's length and the currents at which the terminal pad steps up. */

import { Detail, bolts, placard } from './detail.js';
import { rrect, circle, plate, steel, upn, pad as palm } from './shapes.js';
import { def, SUPH, r2, interp, MAT, Geo, insR, clearanceN, pad, pedestal, legR } from './common.js';
import { LT_MOUNT, PHASE_SEL, LT_D, onPhase, tri } from './line.js';
import { cvtDims, cvtStack } from './instr.js';
import { ratingsOf } from '../classes.js';

/* The winding behind the outline. Turns follow from the inductance by Wheeler's long-coil
   formula, L (uH) = r^2 N^2 / (9 r + 10 l) with the radius r and length l in inches. The aluminium
   is sized at 1.3 A/mm2, which the makers' masses bear out (Tesmec BLT-1000: 150 kg at 1250 A,
   245 kg at 2000 A, 405 kg at 3150 A, all at 0.2 mH, come to 1.3 to 1.5). 0.5 mH at 2000 A on the
   1.39 m coil is 22 turns of one bar 26 by 58 mm.

     open  bars b high and a deep, about 2.2 times as deep as high, par of them one over the other in
           each turn, at least 6 mm of air between them; a second layer only past the makers' range
     enc   packs cylinders t thick: the same aluminium as cable filling 0.6 of its space, in at most
           18 mm to a cylinder, with 3 mm of glass and resin on each side
   wall is the winding's whole depth, duct the gap between layers or cylinders. */
export function ltWinding(P) {
  const r = P.coilD / 2 / 0.0254, l = P.coilH / 0.0254, R = P.coilD / 2, duct = 0.025;
  const turns = Math.max(6, Math.min(60, Math.round(Math.sqrt(P.mH * 1000 * (9 * r + 10 * l)) / r))), area = P.Ir / 1.3 * 1e-6;
  const room = R - Math.max(0.1, R * 0.3);   // the most the winding may take, for the tuning device in the bore
  if (P.wind === 'enc') {
    const al = turns * area / (P.coilH * 0.6);
    let packs = Math.max(1, Math.min(6, Math.ceil(al / 0.018)));
    const t = n => al / n + 0.006, wall = n => n * t(n) + (n - 1) * duct;
    while (packs > 1 && wall(packs) > room) packs--;
    return { turns, packs, t: Math.min(room, t(packs)), duct, wall: Math.min(room, wall(packs)) };
  }
  let W;
  search: for (let layers = 1; layers <= 3; layers++) for (let par = 1; par <= 5; par++) {
    const s = P.coilH / turns / par, b = Math.max(0.004, Math.min(Math.sqrt(area / layers / par / 2.2), s - Math.min(0.006, 0.35 * s)));
    const a = Math.max(0.006, area / (layers * par * b)), wall = layers * a + (layers - 1) * duct;
    if (wall > room) continue;
    W = { turns, par, layers, a, b, duct, wall };
    if (a <= 0.06) break search;
  }
  return W || { turns, par: 1, layers: 1, a: room, b: P.coilH / turns * 0.7, duct, wall: room };
}
// The arrester across the coil: its rated voltage (kV) for the drop a fault of Ik (kA) makes at 50 Hz
export const ltUr = (mH, Ik) => 1.2 * 2 * Math.PI * 50 * mH * 1e-3 * Ik;
// The terminal pad by rated current (A): width, thickness and pitch (m), and holes along and across
const PADS = [[1250, 0.1, 0.013, 0.0445, 2, 2], [3150, 0.127, 0.016, 0.055, 2, 2], [4000, 0.127, 0.02, 0.05, 3, 2], [1e9, 0.15, 0.025, 0.05, 3, 3]];

def({
  type: 'lt', name: 'Line trap', short: 'Line trap', group: 'protect', desig: 'L1', role: 'series', kind: 'bay',
  params: [{ ...SUPH, when: P => P.mount === 'post' },
    { k: 'mount', label: 'Mounting', opts: LT_MOUNT, def: () => 'post', tip: '', tipOpts: {
      post: 'the coil stands on three post insulators on its own pedestal.',
      cvt: 'set Along the bay to the same distance as the CVT. The mounting height then follows its top terminal.',
      hang: 'the coil hangs on an insulator string under its own beam, or under the line entry gantry\'s beam when placed there.' } },
    { k: 'phases', label: 'Coupled phases', opts: PHASE_SEL, def: () => 'L1L2', tip: 'Carrier couples one phase to earth or two phases to each other, and only those phases have a trap. The other phases run straight through.' },
    { k: 'beam', label: 'Hung from', opts: [['own', 'Its own beam on two columns'], ['gantry', 'The line entry gantry beam']], def: () => 'own', when: P => P.mount === 'hang', tip: 'The gantry beam only where the trap stands at the gantry; anywhere else it takes a beam of its own.' },
    { k: 'bird', label: 'Bird barrier', opts: [['no', 'None'], ['yes', 'Grid over the top'], ['both', 'Grid at both ends']], def: (c, P) => P.mount === 'hang' ? 'yes' : 'no', tip: 'A glass-fibre grid across the bore that keeps birds from nesting in the coil. Many utilities ask for one at both ends.' },
    { k: 'baseZ', label: 'Mounting height', when: P => P.mount === 'hang', unit: 'm', min: 2.5, max: 40, step: 0.05,
      def: (c, P) => r2(P.mount === 'hang' ? c.spanZ : cvtDims(c, { supH: c.sup, stackH: cvtStack(c) }).top + 0.31),
      tip: 'On a CVT, the top of its cap; hung, the underside of the gantry beam. Not used on its own posts.' },
    { k: 'Ir', label: 'Rated current', unit: 'A', min: 50, max: 12000, step: 50, def: c => c.Irf || 2000, tip: 'Continuous current the winding carries. A higher current means more aluminium, a bigger coil and a wider terminal pad.' },
    { k: 'mH', label: 'Inductance', unit: 'mH', min: 0.1, max: 2, step: 0.1, def: c => c.Um >= 245 ? 1.0 : 0.5, tip: 'Main coil inductance. 0.5 mH is usual to 170 kV, 1 mH above. More of it takes more turns, a bigger coil and a longer arrester across it.' },
    { k: 'wind', label: 'Winding', opts: [['open', 'Open, bare bars'], ['enc', 'Encapsulated']], def: () => 'open', tip: 'Open: bare aluminium bars with air between the turns. Encapsulated: cylinders of cable in resin and glass. One maker uses the second from 4000 A at 0.32 mH, 3150 A at 1 mH or 2500 A at 2 mH.' },
    { k: 'insH', label: 'Pedestal insulators', when: P => P.mount === 'post', unit: 'm', min: 0.3, max: 6, step: 0.05, def: c => r2(c.ins) },
    { k: 'coilD', label: 'Coil diameter', unit: 'm', min: 0.4, max: 3, step: 0.05, def: (c, P) => r2(interp(LT_D, P.Ir)[0] + 0.73 * (P.mH - 0.2)), tip: 'Follows current and inductance up to 4000 A. One maker lists 1.17 m at 2000 A and 1.48 m at 4000 A, both at 0.2 mH.' },
    { k: 'coilH', label: 'Coil height', unit: 'm', min: 0.3, max: 3, step: 0.05, def: (c, P) => r2(interp(LT_D, P.Ir)[1] + 0.86 * (P.mH - 0.2)) },
    { ...MAT, when: P => P.mount === 'post' }],
  len: P => P.coilD + 0.7,
  build(P, ctx) {
    const g = new Geo(), d = new Detail(g), c = ctx.c, z0 = P.supH, term = [], R = P.coilD / 2, ri = insR(P.insH);
    const only2d = q => { q.only2d = true; return q; };
    // Corona rings are an option the makers say is seldom needed to 245 kV
    const big = c.Um > 245, rr = r2(0.035 + 0.00004 * c.Um);
    const W = ltWinding(P), enc = P.wind === 'enc', Ri = R - W.wall;
    const arms = P.coilD < 1.5 ? 6 : 12, armW = P.coilD < 1.5 ? 0.07 : 0.09, at = i => i * 2 * Math.PI / arms;
    const Ik = c.Ik || ratingsOf(c.Um).Ik, Pd = PADS.find(q => P.Ir <= q[0]);
    // The height of the pedestal under the bottom cross arms, and the circle its legs stand on
    const ped = r2(Math.min(0.45, Math.max(0.15, 0.2 * P.coilD))), pedR = R * 0.55;
    // A spider's outline: n arms t wide out to r, meeting in a hub
    const star = (r, t) => Array.from({ length: arms }, (_, i) => { const a = at(i), C = Math.cos(a), S = Math.sin(a), h = t / 2, b = a + Math.PI / arms, q = h / Math.sin(Math.PI / arms); return [[r * C + h * S, r * S - h * C], [r * C - h * S, r * S + h * C], [q * Math.cos(b), q * Math.sin(b)]]; }).flat();
    const hub = Math.max(0.12, arms * armW / (2 * Math.PI) * (enc ? 0.7 : 1) + 0.02), ends = enc ? 0.014 : armW, tip = big ? R : R + 0.02;   // (short of a corona ring)

    // The coil on its bottom cross arms at zc: gives back the underside of the top ones and the terminals
    function coil(y, zc) {
      const bottom = zc + 0.06, zt = bottom + P.coilH, on = (r, a, z) => [r * Math.cos(a), y + r * Math.sin(a), z];
      only2d(g.cyl(0, y, bottom, R, P.coilH, 'coil'));
      if (enc) encapsulated(); else open();

      // The spiders, their hubs and the bolts through each
      for (const [z, s] of [[zc, -1], [zt, 1]]) {
        only2d(g.cyl(0, y, z, 0.12, 0.06, 'alu'));
        for (let i = 0; i < arms / 2; i++) only2d(g.box(0, y, z, 2 * R + 0.04, enc ? 0.02 : armW, 0.06, 'alu', at(i)));
        d.ext([0, y, z], [0, 0, 1], 0.06, star(tip, ends), 'alu', { u: [1, 0, 0] });
        // Blades reach down into the bore, deepest at the hub
        if (enc) d.ext([0, y, s > 0 ? zt : bottom], [0, 0, -s], Math.min(0.06, P.coilH * 0.15), star(Ri - 0.012, ends), 'alu', { u: [1, 0, 0], s2: [0.45, 0.45] });
        const zh = s > 0 ? z + 0.06 : z;
        d.cyl(0, y, s > 0 ? zh : zh - 0.01, hub, 0.01, 'alu');
        const n = Math.min(arms, 8);
        bolts(g, Array.from({ length: n }, (_, i) => on(hub - 0.025, (i + 0.5) * 2 * Math.PI / n, zh + s * 0.01)), [0, 0, s], 0.009);
      }
      inside();
      if (P.bird !== 'no') birds(zt, -1);
      if (P.bird === 'both') birds(bottom, 1);
      if (big) { corona(zt + 0.06, 1); corona(zc + rr, -1); }
      // The rating plate, on the end of a bottom arm, or over the corona ring on the coil's side
      const ap = 4 * Math.PI / 3;
      if (!big) d.box(...on(R + 0.0195, ap, zc + 0.005), 0.01, 0.05, 0.05, 'alu', ap);
      placard(g, big ? on(R + (enc ? 0.003 : 0.009), ap, bottom + 0.08) : on(R + 0.026, ap, zc + 0.03), [Math.cos(ap), Math.sin(ap), 0], 0.13, 0.073, 'np', { back: 'steelw' });
      const lower = P.mount === 'cvt' ? (ctx.lineSide || 1) : -1;   // on a CVT the lower spider connects to the line
      return { zt, term: [-1, 1].map(s => terminal(s, (s === lower ? zc : zt) + 0.03)) };

      /* Open style: each bar a helix of the same turns, started round the coil from the last. Glass-fibre
         combs through the wall hold the bars apart, one under every arm and others between */
      function open() {
        const seg = R > 0.5 ? 36 : 28, h = W.b / 2;
        for (let k = 0; k < W.layers; k++) for (let j = 0; j < W.par; j++) {
          const rl = R - k * (W.a + W.duct) - h, n = W.turns * seg, a0 = j * 2 * Math.PI / W.par;
          d.tube(Array.from({ length: n + 1 }, (_, i) => on(rl, a0 + 2 * Math.PI * i / seg, bottom + h + (P.coilH - W.b) * i / n)), h, 'enamel').bar = W.a;
        }
        const per = Math.max(1, Math.round(2 * Math.PI * R / arms / 0.3)), N = arms * per, rs = R - W.wall / 2, heads = [];
        for (let i = 0; i < N; i++) {
          const a = i * 2 * Math.PI / N;
          d.box(...on(rs, a, bottom), W.wall + 0.012, 0.026, P.coilH, 'paint', a);
          if (i % per === 0 && i % (N / 2)) heads.push(on(rs, a, zt + 0.06));
        }
        bolts(g, heads, [0, 0, 1], 0.01);
      }

      // Encapsulated: cylinders one inside the other, their ducts kept open by glass-fibre sticks
      function encapsulated() {
        const H = P.coilH, N = Math.max(12, 2 * Math.round(2 * Math.PI * R / 0.4));
        for (let k = 0; k < W.packs; k++) {
          const ro = R - k * (W.t + W.duct), rn = ro - W.t, e = Math.min(0.004, W.t * 0.2);
          d.rev([0, y, bottom], [0, 0, 1], [[0, rn + e], [0, ro - e], [e, ro], [H - e, ro], [H, ro - e], [H, rn + e], [H - e, rn], [e, rn], [0, rn + e]], 'enamel', 56);
          if (k === W.packs - 1) break;
          // Teeth on the next cylinder in, one across the duct for each stick: drawn at the two open ends, where
          // they are seen (behind the wall they showed through its facets' edges from afar)
          const rb = rn - W.duct - 0.003, gear = [], pt = (r, a) => gear.push([r * Math.cos(a), r * Math.sin(a)]);
          for (let i = 0; i < N; i++) {
            const a = (i + 0.25) * 2 * Math.PI / N, w = 0.007 / rn;
            pt(rb, a - w); pt(rn + 0.002, a - w); pt(rn + 0.002, a + w); pt(rb, a + w); pt(rb, a + Math.PI / N);
          }
          for (const z of [bottom - 0.002, bottom + H - 0.058]) d.ext([0, y, z], [0, 0, 1], 0.06, gear, 'enamel', { u: [1, 0, 0] });
        }
      }

      /* In the bore: the tie rod with its nuts, the tuning device in two clamps on it, the arrester on a
         bracket opposite, and the leads of both to the cross arms above and below them */
      function inside() {
        const rod = Math.min(0.022, Ri * 0.12), rT = Math.max(0.02, Math.min(0.1, (Ri - 2 * rod - 0.05) / 2)), oT = rod + 0.025 + rT;
        const LT = Math.min(0.75, P.coilH * 0.55), zT = bottom + (P.coilH - LT) * 0.42, a = Math.PI / 3, b = a + Math.PI, [X, Y] = on(oT, a, 0);
        d.cyl(0, y, zc, rod, P.coilH + 0.12, 'poly');
        // A big coil at a high fault level is tied together at three more points
        if (Ik >= 50 && Ri > 0.5) for (let i = 0; i < 3; i++) d.cyl(...on(Ri * 0.68, i * 2 * Math.PI / 3, zc), 0.016, P.coilH + 0.12, 'poly');
        d.rev([X, Y, zT], [0, 0, 1], [[0, 0], [0, rT - 0.012], [0.012, rT], [LT - 0.012, rT], [LT, rT - 0.012], [LT, 0.02], [LT + 0.035, 0.02], [LT + 0.035, 0]], 'enamel');
        // Clamps: a plate round the rod and the device
        const ra = rod + 0.014, rb = rT + 0.012, k = Math.acos((ra - rb) / oT), arc = (cx, r, t0, t1, n) => Array.from({ length: n + 1 }, (_, i) => { const t = t0 + (t1 - t0) * i / n; return [cx + r * Math.cos(t), r * Math.sin(t)]; });
        const belt = [...arc(oT, rb, k - Math.PI, Math.PI - k, 14), ...arc(0, ra, Math.PI - k, Math.PI + k, 6)];
        const clampZ = [zT + LT * 0.14, zT + LT * 0.8];
        for (const z of clampZ) d.ext([0, y, z], [0, 0, 1], 0.03, belt, 'paint', { u: [Math.cos(a), Math.sin(a), 0] });
        // The arrester: 10 kA distribution class, longer the higher its rated voltage
        const rA = Math.min(0.045, Math.max(0.018, Ri * 0.16)), LA = Math.min(P.coilH * 0.6, 0.09 + 0.0095 * ltUr(P.mH, Ik)), oA = rod + 0.04 + rA, zA = zT + LT * 0.14 + 0.03;
        d.box(...on((oA + rA * 0.6) / 2, b, zA - 0.012), oA + rA * 0.6, 0.036, 0.012, 'galv', b);
        d.insAx(on(oA, b, zA), on(oA, b, zA + LA), rA, rA * 0.55, 'poly').bare = true;
        d.cyl(...on(oA, b, zA + LA), 0.01, 0.03, 'steelw');
        for (const [o, z, end, t] of [[oT, zT + LT + 0.02, zt, a], [oT, zT + 0.01, bottom, a], [oA, zA + LA + 0.02, zt, b], [oA, zA - 0.006, bottom, b]]) {
          const h = end - z, r1 = Math.min(o + 0.09, Ri - 0.02);
          d.tube([on(o, t, z), on(o + (r1 - o) * 0.3, t, z + h * 0.45), on(r1, t, end - Math.sign(h) * 0.02), on(r1, t, end)], 0.007, 'cable');
        }
      }

      // The bird barrier across the bore at z, just inside the cross arms (s the way into the coil)
      function birds(z, s) {
        only2d(g.cyl(0, y, s < 0 ? z - 0.02 : z, R * 0.97, 0.02, 'fence'));
        const q = Ri - 0.004, step = Math.max(0.035, q / 18), n = Math.floor(q / step), h = 0.004;
        for (const [turn, dz] of [[0, 0.008], [Math.PI / 2, 0.016]]) {
          const path = [];
          for (let i = -n; i <= n; i++) { const o = i * step, w = Math.sqrt(Math.max(0, q * q - o * o)), e = (i + n) % 2 ? -1 : 1; for (const v of [-e * w, e * w]) path.push([v * Math.cos(turn) - o * Math.sin(turn), y + v * Math.sin(turn) + o * Math.cos(turn), z + s * dz]); }
          d.tube(path, h, 'poly').bar = 0.005;
        }
        d.tube(Array.from({ length: 41 }, (_, i) => on(q, i * Math.PI / 20, z + s * 0.012)), 0.012, 'poly').bar = 0.02;
      }

      /* A corona ring round the cross arms at z (s +1 up, -1 down): the upper level with the arms' outer face,
         the lower standing on it, so the trap's lowest live point is the arms'. It comes in two halves, open at the two terminals. Each half has one aluminium strap, which puts it at line voltage, and one
         of glass-fibre: two metal straps would close a loop through the hub for the coil's field to heat */
      function corona(z, s) {
        const Rr = R + 0.06, gap = 0.05 / Rr + rr / Rr, x0 = R - 0.12, heads = [];
        only2d(g.ring(0, y, z, Rr, rr));
        for (const a0 of [0, Math.PI]) {
          const pts = Array.from({ length: 25 }, (_, i) => on(Rr, a0 + gap + (Math.PI - 2 * gap) * i / 24, z));
          d.tube(pts, rr, 'alu');
          for (const p of [pts[0], pts[24]]) d.sph(...p, rr, 'alu');
        }
        for (const [i, m] of [[1, 'alu'], [2, 'paint'], [4, 'paint'], [5, 'alu']]) {
          const a = i * Math.PI / 3;
          const zs = s > 0 ? z : zc - 0.008;
          d.box(...on((x0 + Rr) / 2, a, zs), Rr - x0, 0.04, 0.008, m, a);
          heads.push(on(x0 + 0.025, a, s > 0 ? zs + 0.008 : zs));
        }
        bolts(g, heads, [0, 0, s], 0.01);
      }

      // A terminal at +x or -x: a flat pad on edge, welded in the end of its cross arm. It stands on edge because a
      // level one would turn its face to the coil's field and heat
      function terminal(s, z) {
        const [, w, t, p, nx, ny] = Pd, x0 = R - 0.03, x1 = R + 0.2;
        only2d(g.box(s * (x0 + x1) / 2, y, z - w / 2, x1 - x0, t, w, 'alu'));
        const holes = palm(d, [s * x0, y, z], [s, 0, 0], [0, -1, 0], x1 - x0, w, t, 'alu', { nx, ny, p, r: 0.007, back: 0.06 });
        bolts(g, holes, [0, -1, 0], 0.011);
        return [s * x1, y, z];
      }
    }

    // A forged eye nut on the tie rod's end at z (dir +1 up, -1 down)
    function eye(y, z, dir) {
      d.cyl(0, y, dir > 0 ? z : z - 0.022, 0.024, 0.022, 'galv').hex = true;
      d.ringAx([0, y, z + dir * 0.054], [0, 1, 0], 0.036, 0.011, 'galv', [8, 20]);
    }
    // A leg's welded flanges are stiffened by four ribs that run out up it: a cross drawn to a taper
    const cross = (r, t) => [0, 1, 2, 3].flatMap(i => { const a = i * Math.PI / 2, C = Math.cos(a), S = Math.sin(a); return [[r, -t], [r, t], [t, t]].map(([u, v]) => [u * C - v * S, u * S + v * C]); });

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

    // Under the coil: on the CVT cap a base plate and three splayed bars out to the bottom cross arms, all at
    // line voltage with the cap
    function onCvt(y, zc) {
      const zb = P.baseZ, rb = 0.12, rt = R * 0.45, w = Math.min(0.08, rt * 0.5), feet = [];
      only2d(g.cyl(0, y, zb, 0.18, 0.03, 'alu'));
      plate(d, [0, y, zb], [0, 0, 1], circle(0.18, 28), 0.02, 'alu', { holes: [[0, 0, 0.06]] });
      bolts(g, [0, 1, 2, 3, 4, 5].map(i => { const a = i * Math.PI / 3; return [0.15 * Math.cos(a), y + 0.15 * Math.sin(a), zb + 0.02]; }), [0, 0, 1], 0.012);
      for (const [dx, dy] of tri(1, Math.PI / 3)) {
        const a = [dx * rb, y + dy * rb, zb + 0.018], b = [dx * rt, y + dy * rt, zc - 0.01], L = Math.hypot(...b.map((v, i) => v - a[i])), yaw = Math.atan2(dy, dx);
        only2d(g.cylAx([a[0], a[1], zb + 0.03], b, 0.035, 'alu'));
        d.ext(a, b.map((v, i) => v - a[i]), L, rrect(w, 0.014, 0.004, 1), 'alu', { u: [-dy, dx, 0] });
        d.box(b[0], b[1], zc - 0.012, Math.min(0.12, rt * 0.7), w, 0.012, 'alu', yaw);
        for (const s of [-1, 1]) feet.push([b[0] + s * dx * Math.min(0.045, rt * 0.25), b[1] + s * dy * Math.min(0.045, rt * 0.25), zc - 0.012]);
      }
      bolts(g, feet, [0, 0, -1], 0.01);
    }

    /* Over the coil: the hanger on the beam, the suspension string, and a shackle through the eye on the
       tie rod. An eye under the bottom hub takes the line that ties it off */
    function hung(y, zc) {
      const zt = P.baseZ - 0.15, zs = zt - strL, ze = zs - 0.15 + 0.01 + 0.054;   // ze the top eye's middle
      // Two channels back to back, across the bottom chords of its own beam or out from the gantry's, with the
      // string's tongue pinned between them
      const own = P.beam !== 'gantry', x0 = own ? -0.28 : -0.125, x1 = own ? 0.28 : 0.725, zb0 = P.baseZ - (own ? 0.05 : 0.06), hc = own ? 0.08 : 0.12;
      if (!own) only2d(g.box(0.3, y, P.baseZ - 0.12, 0.85, 0.12, 0.12, 'steel'));
      only2d(g.box(0, y, zt, 0.25, 0.25, 0.15, 'steel'));
      for (const s of [-1, 1]) steel(d, [s < 0 ? x0 : x1, y - s * 0.022, zb0], [s < 0 ? x1 : x0, y - s * 0.022, zb0], upn(hc), [0, 0, 1], 'steel');
      d.cylAx([0, y - 0.06, zb0], [0, y + 0.06, zb0], 0.012, 'galv');
      d.box(0, y, zt - 0.02, 0.05, 0.03, zb0 - zt + 0.05, 'galv');
      g.insAx([0, y, zt], [0, y, zs], 0.13, 0.03, 'glass');
      only2d(g.box(0, y, zs - 0.15, 0.03, 0.09, 0.15, 'galv'));
      // The last disc's ball in its socket, its tongue in a shackle, the shackle's bow through the eye
      d.rev([0, y, zs + 0.012], [0, 0, -1], [[0, 0.018], [0, 0.033], [0.03, 0.033], [0.042, 0.014], [0.07, 0.014], [0.07, 0]], 'galv');
      const zp = zs - 0.046, zb = ze + 0.017;
      d.tube([[0, y - 0.022, zp], [0, y - 0.024, zb + 0.012], [0, y - 0.012, zb], [0, y + 0.012, zb], [0, y + 0.024, zb + 0.012], [0, y + 0.022, zp]], 0.008, 'galv');
      d.cylAx([0, y - 0.04, zp], [0, y + 0.04, zp], 0.01, 'galv');
      eye(y, zc - 0.01, -1);
    }

    /* Its own pedestal with a three-armed head, three post insulators bolted to it, and on the cap of each an
       aluminium leg up to a bottom cross arm */
    function onPosts(y, zc) {
      const zp = z0 + 0.04 + P.insH, at3 = tri(pedR, 0), rf = ri.rc * 1.2, rl = Math.min(0.04, rf * 0.6), rs = Math.min(rf - 0.018, rf * 0.8);
      const units = Math.max(1, Math.ceil(P.insH / 2.4 - 1e-9)), sq = (r, z) => at3.flatMap(([dx, dy]) => [0, 1, 2, 3].map(i => { const a = Math.PI / 4 + i * Math.PI / 2; return [dx + r * Math.cos(a), y + dy + r * Math.sin(a), z]; }));
      pedestal(g, 0, y, z0);
      only2d(g.cyl(0, y, z0, R * 0.62, 0.04, 'steel'));
      // The head: a plate with its corners round the posts' feet, on ribs down the column
      const corner = rf + 0.03, hull = [0, 1, 2].flatMap(i => Array.from({ length: 6 }, (_, j) => { const t = i * 2 * Math.PI / 3 + (j / 5 - 0.5) * 2 * Math.PI / 3; return [at3[i][0] + corner * Math.cos(t), at3[i][1] + corner * Math.sin(t)]; }));
      plate(d, [0, y, z0], [0, 0, 1], hull, 0.022, 'steel', { u: [1, 0, 0] });
      const rc = legR(z0) * 0.83, reach = pedR + corner * 0.8, deep = Math.min(0.34, z0 * 0.3);
      if (reach > rc + 0.05) for (const [dx, dy] of tri(1, 0)) d.ext([-dy * 0.007, y + dx * 0.007, z0], [dy, -dx, 0], 0.014, [[rc, 0], [rc, -deep], [rc + 0.03, -deep], [reach, -0.06], [reach, 0]].reverse(), 'steel', { u: [dx, dy, 0] });
      for (const [dx, dy] of at3) {
        for (let i = 0; i < units; i++) g.ins(dx, y + dy, z0 + 0.04 + i * P.insH / units, P.insH / units, ri.r * 0.8, ri.rc * 0.8, P.mat);
        d.cyl(dx, y + dy, z0 + 0.022, rf, 0.018, 'galv');
        // The leg: a tube between two flanges, ribbed at its foot
        only2d(g.cyl(dx, y + dy, zp + 0.03, 0.04, ped - 0.03, 'alu'));
        d.cyl(dx, y + dy, zp, rf, 0.014, 'alu');
        d.cyl(dx, y + dy, zp + 0.014, rl, ped - 0.026, 'alu');
        d.ext([dx, y + dy, zp + 0.014], [0, 0, 1], Math.min(0.12, ped * 0.5), cross(rf * 0.96, 0.005), 'alu', { u: [1, 0, 0], s2: [rl / rf, rl / rf] });
        d.cyl(dx, y + dy, zc - 0.012, rl * 1.7, 0.012, 'alu');
      }
      bolts(g, sq(rs, z0 + 0.04), [0, 0, 1], 0.012);
      bolts(g, sq(rs, zp + 0.014), [0, 0, 1], 0.012);
      bolts(g, at3.flatMap(([dx, dy]) => [-1, 1].map(s => [dx * (1 + s * rl * 1.35 / pedR), y + dy * (1 + s * rl * 1.35 / pedR), zc - 0.012])), [0, 0, -1], 0.009);
      return zp;
    }

    ctx.ph.forEach((y, k) => {
      const zc = zcOf();
      let insBase, lowZ = zc;
      if (!onPhase(P.phases || 'all', k)) {
        // An uncoupled phase runs straight through at the coil's terminal height
        const zr = P.mount === 'hang' ? zc + 0.06 + P.coilH / 2 - 0.14 : P.mount === 'cvt' ? zc + 0.05 : zc + 0.1;
        const t = [0, y, r2(zr)];
        term.push({ a: t, b: t });
        return;
      }
      if (P.mount === 'cvt') {
        onCvt(y, zc);
        lowZ = P.baseZ;
        insBase = Math.max(2.25, P.baseZ - r2(c.ins * 1.2) - 0.1);
      } else if (P.mount === 'hang') {
        hung(y, zc);
        insBase = P.baseZ - 0.15;
      } else {
        lowZ = onPosts(y, zc);
        insBase = z0;
      }
      const C = coil(y, zc);
      eye(y, C.zt + 0.07, 1);
      term.push({ a: C.term[0], b: C.term[1] });
      ctx.live.push({ k, lowZ, insBase, halfW: R + (big ? 0.1 : 0.04) });
    });
    return { prims: g.p, term };
  },
});
