/* Earthing switch (es): one component of the library, in a file of its own (library.js gathers them).
   What it shares with the other disconnectors and earthing switches is in disconnectors.js. */

import { def, STATE, SUPH, r2, interp, DS_CB, SUPPORT, SUPSTYLE, MAT, Geo, insR, support, pedestal } from './common.js';
import { Detail, bolt } from './detail.js';
import { colR, column, palm, mechBox, rod, moving, sweep, QUARTER } from './disconnectors.js';

/* ---- Earthing switch ------------------------------------------------------------------------
   A free-standing line or cable earthing switch (IEC 62271-102), drawn after the makers' outline
   drawings and catalogues (Siemens Energy GTF and TC, GE Vernova, Coelme, Koncar) and utility
   specifications (IPTO). Each pole is a base frame of two galvanised channels on the support,
   one post insulator carrying the fixed contact under the line terminal, and an aluminium tube
   blade clamped on a horizontal operating shaft at the end of the frame. Open, the blade lies
   folded on a rest beside the frame; closing, the shaft turns it up through 90 degrees into the
   fixed contact.

   The shaft runs in pillow block bearings and is the drive: on a common support one torque tube
   runs through the hinges of all three poles (gang operated, as makers offer to 245 kV), on
   individual supports each pole has its own. A vertical shaft from the mechanism cabinet turns
   it through two angle gearboxes. The blade is balanced by a torsion spring in a barrel on the
   shaft, longer for a longer blade, so the motor and the hand crank lift little more than
   friction (the makers set it at the factory). A laminated copper shunt from a collar on the
   shaft to the bracket carries the fault current past the bearings (more of them for a higher
   short-time current), and the frame has a tinned pad at its end for the earth grid conductor.

   Below 245 kV the blade swings straight into a jaw of spring-loaded copper fingers with guide
   horns. From 245 kV, where blades are 2 to 4.5 m long (any blade over 1.2 m), the blade moves twice (Siemens Energy's
   double kinematics): it rises to vertical below the contact, then slides up its own axis into
   a ring of fingers inside a corona shield, which holds it there and keeps the swing clear of
   the contact. A line earthing switch beside a live parallel circuit has to break the current
   induced in it when it opens (class B, IEC 62271-102 Annex C, usual from 245 kV): a
   spring-loaded arcing whip on the blade slides along a horn on the fixed contact and snaps off
   it after the main contacts part, so the arc burns on the horn and not on the fingers. */

// The blade's second motion from 245 kV: it rises to vertical first, then slides up this far (m)
const LIFT = 0.14;

def({
  type: 'es', name: 'Earthing switch', short: 'Earthing switch', group: 'switch', desig: 'Q8', role: 'shunt', kind: 'bay',
  params: [STATE('es'), SUPH, { k: 'insH', label: 'Insulator height', unit: 'm', min: 0.3, max: 6, step: 0.05, def: c => r2(interp(DS_CB, c.Um)[2] / 1000), tip: 'The same station post as a disconnector at this insulation level (IEC 60273).' },
    { k: 'Ik', label: 'Short-time current', unit: 'kA', min: 1, max: 125, step: 1, def: c => c.Ik || 40, tip: 'Sizes the blade tube and the flexible copper shunts that carry the fault current past the bearings.' },
    { k: 'ic', label: 'Induced current', opts: [['A', 'Class A'], ['B', 'Class B, arcing whip']], def: c => c.Um >= 245 ? 'B' : 'A', tip: 'IEC 62271-102 Annex C. Class B breaks the larger current a long live line alongside induces, with an arcing whip on the blade and a horn on the fixed contact. Usual for line earthing from 245 kV.' },
    { k: 'support', label: SUPPORT.label, opts: SUPPORT.opts, def: c => c.Um >= 300 ? 'individual' : 'common', tip: 'From 300 kV each pole stands on its own post (EGP OZP 420), as the disconnectors do.' }, SUPSTYLE, MAT],
  len: P => 0.9 + P.insH * 0.85,
  build(P, ctx) {
    const g = new Geo(), d = new Detail(g), c = ctx.c, zi = P.supH, ri = insR(P.insH), term = [];
    const fh = r2(0.14 + 0.0002 * c.Um), bh = r2(0.1 + 0.0002 * c.Um), zf1 = zi - bh, zf0 = zf1 - fh;
    const half = (0.9 + P.insH * 0.85) / 2, Lb0 = Math.min(P.insH + bh - 0.22, 2 * half - 0.3);
    const xh = half - 0.1, xp = xh - 0.4, yo = ri.r + 0.14, x0 = xh - Lb0 - 0.1;
    const sup = P.support === 'individual' ? null : support(g, ctx, P, [xp], zf0);
    const zt = zi + P.insH, hv = c.Um >= 245, closed = P.state === 'closed';
    const classB = (P.ic || (hv ? 'B' : 'A')) === 'B', Ik = P.Ik || 40;
    // The hinge (the shaft's axis) and the height where the blade's tip stands in the contact
    const zr = zf1 + 0.16, Lb = Math.min(Lb0, zt - 0.06 - zr), zc = zr + Lb;
    const ik = Math.min(1.25, Math.max(0.8, Math.sqrt(Ik / 40)));
    const rb = Math.round(Math.max(0.022, 0.018 + 0.000045 * c.Um) * ik * 1000) / 1000;   // blade tube radius
    // The second motion and the tulip need a blade of some length (a 0.3 m post leaves 0.2 m)
    const two = hv && Lb >= 1.2, rr = rb * (two ? 0.75 : 0.8);                           // its contact rod
    const sL = Math.min(0.12, 0.35 * Lb), hj = Math.min(0.13, Math.max(0.05, Lb - sL - 0.07));  // hub sleeve, jaw depth
    const dw = Math.min(0.24, Lb - sL - 0.04);                       // the whip's root below the tip, under the jaw
    const yk = Math.max(0.045, rr + 0.03);                          // the jaw's cheeks, off the blade line
    const yW = two ? 0.09 : Math.max(0.09, yk + 0.05);              // the whip and horn: inside the shield, outside the jaw
    const po = Math.max(0.09, rb + 0.05);                           // the hub's bearings, clear of its sleeve
    const rs = sup ? 0.03 : 0.025;                                                        // operating shaft
    const Ls = r2(0.12 + 0.05 * Lb), rsp = rs + 0.035 + 0.008 * Lb;                       // the balance spring's barrel
    const shunts = Ik <= 31.5 ? 1 : Ik <= 50 ? 2 : 3, wsh = 0.005 + 0.0015 * shunts;
    const Rsh = 0.14 + 0.00025 * (c.Um - 245), rsh = 0.028 + 0.00002 * c.Um;             // corona shield, from 245 kV
    const tw = 0.012, fw = 0.07, Lf = xh + 0.1 - x0, xf = (x0 + xh + 0.1) / 2;           // channel web, flange
    const ends = [];

    ctx.ph.forEach((y, k) => {
      const yc = y + yo;
      let rcol = 0;
      if (!sup) rcol = pedestal(g, xp, y, zf0, P.supStyle || 'tube', colR(zf0, c));
      // The base frame: two channels, webs out, with end plates and a seat plate under the insulator
      for (const s of [-1, 1]) {
        g.box(xf, y + s * (0.12 - tw / 2), zf0, Lf, tw, fh, 'galv');
        for (const z of [zf0, zf1 - tw]) g.box(xf, y + s * (0.12 - fw / 2), z, Lf, fw, tw, 'galv');
      }
      for (const x of [x0 + tw / 2, xh + 0.1 - tw / 2]) g.box(x, y, zf0, tw, 0.24, fh, 'galv');
      g.box(xp, y, zf1 - tw, 0.34, 0.24, tw, 'galv');
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) bolt(g, [xp + sx * 0.15, y + sy * 0.085, zf1], [0, 0, 1], 0.011);
      // The insulator on its seat, the cap, the line terminal and (from 245 kV) its grading ring
      g.cyl(xp, y, zf1, 0.13, bh, 'galv');
      column(g, xp, y, zi, P.insH, ri, P.mat);
      g.cyl(xp, y, zt, 0.13, 0.12, 'alu');
      palm(g, xp - 0.05, y, zt + 0.1, -0.3);
      if (hv) g.ring(xp, y, zt + 0.12, 0.28, 0.035);
      term.push({ t: [xp - 0.35, y, zt + 0.1] });

      // Brackets off the frame to the blade line: one under the hinge, one under the rest
      const xr = xh - Math.max(0.22, (two ? Lb - LIFT : Lb) - 0.3);
      const yb1 = yc + po + 0.08;
      g.box(xh, (y + yb1) / 2, zf1 - 0.08, 0.16, yb1 - y + 0.06, 0.1, 'galv');
      g.box(xr, (y + yc) / 2, zf1 - 0.08, 0.1, yc - y + 0.1, 0.1, 'galv');
      // The rest: a post and a fork, lined with rubber, the folded blade lies in
      const zRest = zr - rb - 0.004, fy = rb + 0.012;
      g.box(xr, yc, zf1 + 0.02, 0.06, 0.1, zRest - zf1 - 0.04, 'galv');
      for (const s of [-1, 1]) g.box(xr, yc + s * fy, zRest - 0.03, 0.06, 0.012, 0.05, 'galv');
      d.box(xr, yc, zRest - 0.006, 0.05, 2 * fy - 0.014, 0.006, 'rubber');

      // The bearings: a pillow block on the frame and one each side of the blade's hub
      const pillow = (yy, zb) => {
        g.box(xh, yy, zb, 0.13, 0.04, zr - rs - 0.025 - zb, 'galv');
        g.cylAx([xh, yy - 0.025, zr], [xh, yy + 0.025, zr], rs + 0.028, 'galv');
        for (const sx of [-1, 1]) bolt(g, [xh + sx * 0.05, yy, zb], [0, 0, 1], 0.009);
      };
      pillow(y, zf1);
      for (const s of [-1, 1]) pillow(yc + s * po, zf1 + 0.02);
      // The fault current's path: a copper collar on the shaft, laminated shunts down to the bracket
      const ysh = yc - po - 0.05;
      g.cylAx([xh, ysh - 0.016, zr], [xh, ysh + 0.016, zr], rs + 0.018, 'cu');
      for (let i = 0; i < shunts; i++) {
        const yy = ysh + (i - (shunts - 1) / 2) * 0.012;
        g.tube([[xh, yy, zr - rs - 0.016], [xh + 0.06, yy, zr - 0.07], [xh + 0.075, yy, zf1 + 0.08], [xh + 0.05, yy, zf1 + 0.028]], wsh, 'cu');
      }
      d.box(xh + 0.05, ysh, zf1 + 0.02, 0.05, 0.02 + 0.012 * shunts, 0.01, 'cu');
      // The earth pad on the frame's end plate, for the grid conductor
      const xe = xh + 0.1 + 0.006;
      g.box(xe, y, zf0 + fh / 2 - 0.05, 0.012, 0.1, 0.1, 'cu');
      for (const dz of [-0.022, 0.022]) bolt(g, [xe + 0.006, y, zf0 + fh / 2 + dz], [1, 0, 0], 0.01);

      /* The balance: a torsion spring in a barrel on the shaft, anchored to the bracket, wound up
         as the blade folds so it carries most of the blade's weight (larger for a longer blade) */
      {
        const y0 = yc + po + 0.04, y1 = y0 + Ls, n = Math.round(Ls / 0.025);
        g.cylAx([xh, y0, zr], [xh, y1, zr], rsp, 'paint');
        for (let i = 1; i < n; i++) d.cylAx([xh, y0 + i * Ls / n - 0.003, zr], [xh, y0 + i * Ls / n + 0.003, zr], rsp + 0.003, 'steelw');
        g.box(xh, y0 + 0.02, zf1 + 0.02, 0.05, 0.03, zr - rsp - zf1 - 0.02, 'galv');
      }

      // The fixed contact: a cast arm from the cap out to the blade line
      g.box((xh + xp) / 2, y, zt, Math.abs(xh - xp) + 0.1, 0.1, 0.06, 'alu');
      g.box(xh, (y + yc) / 2, zt, 0.12, yc - y + 0.1, 0.06, 'alu');
      for (const s of [-1, 1]) bolt(g, [xp + 0.17, y + s * 0.03, zt + 0.06], [0, 0, 1], 0.01);
      let lowLive;
      if (!two) {
        /* A jaw: two cheeks hung from the arm, four spring-loaded fingers each side of the blade's
           contact rod, a stop at the far end, and guide horns flared toward the coming blade */
        const zj = zc - hj;
        g.box(xh, yc, zc + 0.04, 0.12, 2 * yk + 0.016, zt - zc - 0.04, 'alu');
        for (const s of [-1, 1]) g.box(xh, yc + s * yk, zj, 0.12, 0.016, zc + 0.04 - zj, 'alu');
        g.box(xh + 0.064, yc, zj + 0.02, 0.012, 2 * yk + 0.016, hj, 'alu');
        for (const s of [-1, 1]) for (let i = 0; i < 4; i++) {
          const x = xh - 0.042 + i * 0.026, yi = yc + s * (rr + 0.006);
          d.box(x, yi, zj + 0.012, 0.02, 0.01, hj - 0.025, 'cu');
          d.cylAx([x, yi + s * 0.005, zc - hj * 0.54], [x, yc + s * (yk - 0.008), zc - hj * 0.54], 0.006, 'steelw');
        }
        for (const s of [-1, 1]) g.tube([[xh - 0.06, yc + s * (rr + 0.014), zc - hj * 0.46], [xh - 0.1, yc + s * (rr + 0.03), zc - hj * 0.54], [xh - 0.13, yc + s * (yk + 0.03), zc - hj * 0.54]], 0.006, 'cu');
        lowLive = zj;
      } else {
        /* A tulip: a ring of fingers round the rising contact rod, held in by garter springs, in a
           body hung from the arm, inside a corona shield on three struts */
        const rf = rr + 0.012, zs = zc - 0.02;
        g.cyl(xh, yc, zc + 0.03, 0.06, zt - zc - 0.03, 'alu');
        for (let i = 0; i < 8; i++) {
          const a = (i + 0.5) * Math.PI / 4;
          d.box(xh + rf * Math.cos(a), yc + rf * Math.sin(a), zc - 0.075, 0.012, 0.022, 0.11, 'cu', a);
        }
        for (const z of [zc - 0.05, zc - 0.005]) d.ring(xh, yc, z, rf + 0.01, 0.005, 'steelw');
        g.ring(xh, yc, zs, Rsh, rsh);
        for (let i = 0; i < 3; i++) {
          const a = i * 2 * Math.PI / 3;
          g.cylAx([xh + 0.05 * Math.cos(a), yc + 0.05 * Math.sin(a), zc + 0.035], [xh + (Rsh - rsh) * Math.cos(a), yc + (Rsh - rsh) * Math.sin(a), zs], 0.012, 'alu');
        }
        lowLive = Math.min(zc - 0.075, zs - rsh);
      }
      if (classB) {
        // The arcing horn the whip slides along, above the swing of the blade
        const zh = zc + 0.075;
        g.box(xh + 0.02, yc + (yW + 0.045) / 2, zh - 0.01, 0.04, yW - 0.035, 0.02, 'alu');
        g.tube([[xh + 0.03, yc + yW, zh], [xh - 0.24, yc + yW, zh], [xh - 0.31, yc + yW, zh + 0.06]], 0.008, 'cu');
      }

      /* The moving parts. The hub, clamped on the shaft, carries the blade round through 90
         degrees. From 245 kV the blade first slides down out of
         the fingers through the hub's sleeve, then turns. */
      const ROT = { p: [xh, yc, zr], a: [0, -1, 0], ang: QUARTER };
      const turn = two ? { k: 'seq', steps: [Object.assign({ t0: 0.25, t1: 1 }, ROT)] } : Object.assign({ k: 'rot' }, ROT);
      const blade = two ? { k: 'seq', steps: [turn.steps[0], { d: [0, 0, -LIFT], t0: 0, t1: 0.25 }] } : turn;
      const zb0 = two ? zr + rs + rb + 0.04 + LIFT : zr;                                    // the tube's lower end, closed
      const zb1 = (two ? zc - 0.075 : zc - hj - 0.004) - rb - 0.004;                               // its upper end, under the fingers
      moving(g, !closed, turn, q => {
        q.cylAx([xh, yc - 0.05, zr], [xh, yc + 0.05, zr], rs + 0.03, 'galv');
        const sl = q.cylAx([xh, yc, zr], [xh, yc, zr + (two ? 0.26 + LIFT : sL)], rb + 0.016, 'galv');
        if (two) sl.pin = 1;                                                                 // the tube slides in it
        for (const s of [-1, 1]) bolt(q, [xh + s * (rb + 0.016), yc, zr + (two ? 0.08 : sL * 0.65)], [s, 0, 0], 0.01);
        new Detail(q).cylAx([xh, yc - 0.052, zr], [xh, yc + 0.052, zr], rs + 0.006, 'steelw');
      });
      moving(g, !closed, blade, q => {
        q.tube([[xh, yc, zb0], [xh, yc, zb1]], rb, 'alu');
        q.cylAx([xh, yc, zb1 - 0.03], [xh, yc, zc - 0.012], rr, 'cu');                       // contact rod, in the tube's end
        new Detail(q).sph(xh, yc, zc - 0.012, rr, 'cu');
        if (classB) {
          // The arcing whip: a spring-loaded stainless rod off the blade near its tip
          const zw = zc - (two ? 0.24 : dw);
          q.cylAx([xh, yc + rb * 0.5, zw], [xh, yc + yW, zw], 0.012, 'galv');
          q.tube([[xh, yc + yW, zw], [xh, yc + yW, zc + 0.05]], 0.006, 'steel');
          new Detail(q).cyl(xh, yc + yW, zw - 0.035, 0.014, 0.06, 'steelw');
        }
      });
      // The path the tip takes (drawings only): round the hinge, then from 245 kV up its axis
      const L1 = two ? Lb - LIFT : Lb, pts = [];
      for (let i = 0; i <= 8; i++) { const a = Math.PI / 2 * i / 8; pts.push([xh - L1 * Math.cos(a), yc, zr + L1 * Math.sin(a)]); }
      if (two) pts.push([xh, yc, zc]);
      sweep(g, pts);

      ctx.live.push({ k, lowZ: Math.min(zt - 0.1, lowLive), insBase: zi, halfW: Math.max(0.15, yo + 0.05, two ? yo + Rsh + rsh : 0, classB ? yo + yW + 0.01 : 0) });
      ends.push({ y, y1: yc + po + 0.06 + Ls, rcol });
    });

    /* The drive: the mechanism cabinet on the support, a vertical shaft up to an angle gearbox,
       a shaft with couplings across to a second gearbox on the hinge line, and the operating
       shaft along the hinges */
    const gearbox = (x, y) => {
      g.box(x, y, zr - 0.07, 0.15, 0.15, 0.14, 'galv');
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) bolt(g, [x + sx * 0.055, y + sy * 0.055, zr + 0.07], [0, 0, 1], 0.008);
    };
    const drive = (ym, yLeg, ya, yb) => {
      const m = mechBox(g, xp, ym, zr - 0.07, true, yLeg);
      gearbox(xp, ym);
      gearbox(xh, ym);
      rod(g, [xp + 0.075, ym, zr], [xh - 0.075, ym, zr], 0.022);
      for (const x of [xp + 0.1, xh - 0.1]) g.cylAx([x - 0.025, ym, zr], [x + 0.025, ym, zr], 0.036, 'galv');
      g.cylAx([xh, ya, zr], [xh, yb, zr], rs, 'galv').pin = 1;
      cabinetFace(xp, ym, m, Math.sign(ym - yLeg) || -1, closed, g);
    };
    if (sup) {
      // One drive on the end leg and one torque tube through the hinges of all three poles
      const ye = sup.y1 + sup.w / 2 + 0.2;
      drive(ye, sup.y1 + sup.w / 2, Math.min(...ends.map(e => e.y)) - 0.06, ye - 0.075);
    } else {
      for (const e of ends) drive(e.y - e.rcol - 0.2, e.y - e.rcol, e.y - e.rcol - 0.125, e.y1);
    }
    return { prims: g.p, term };
  },
});

/* What an earthing switch drive shows on its door (utility specifications such as IPTO's, and
   the makers' cabinets): the position indicator (red earthed, green open), the socket for the
   hand crank (putting the crank in cuts the motor circuit), a padlock on its cover, the key of
   the interlock with the disconnector, and the cable glands underneath. s is the side the door
   faces. */
function cabinetFace(x, y, m, s, closed, g) {
  // The door (on the -y face, from cabinet() in common.js) stands 27 mm proud of the box
  const d = new Detail(g), yf = y + s * (m.d / 2 + (s < 0 ? 0.027 : 0)), z = m.z, h = m.h, w = m.w, out = t => yf + s * t;
  d.cylAx([x - w * 0.22, yf, z + h * 0.8], [x - w * 0.22, out(0.012), z + h * 0.8], 0.035, 'steelw');
  d.cylAx([x - w * 0.22, out(0.012), z + h * 0.8], [x - w * 0.22, out(0.016), z + h * 0.8], 0.026, closed ? 'indC' : 'indO');
  d.cylAx([x - w * 0.22, yf, z + h * 0.6], [x - w * 0.22, out(0.04), z + h * 0.6], 0.022, 'brass');
  // The crank socket on the side, its cover hinged down, padlocked
  const xs = x + w / 2;
  d.cylAx([xs, y, z + h * 0.62], [xs + 0.03, y, z + h * 0.62], 0.03, 'steelw');
  d.cylAx([xs + 0.03, y, z + h * 0.62], [xs + 0.036, y, z + h * 0.62], 0.034, 'galv');
  d.box(xs + 0.01, y, z + h * 0.45, 0.02, 0.03, 0.012, 'galv');
  d.box(xs + 0.022, y, z + h * 0.37, 0.014, 0.036, 0.05, 'brass');
  for (const dx of [-0.08, 0.08]) d.cyl(x + dx, y, z - 0.05, 0.014, 0.05, 'steelw');
}
