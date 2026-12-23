/* Earthing switch (es): one component of the library, in a file of its own (library.js gathers them).
   What it shares with the other disconnectors and earthing switches is in disconnectors.js. */

import { def, STATE, SUPH, r2, interp, DS_CB, SUPPORT, SUPSTYLE, MAT, Geo, insR, support, pedestal, PLINTH } from './common.js';
import { Detail, bolts, boltCircle, stays, placard } from './detail.js';
import { rrect, strip } from './shapes.js';
import { colR, column, mechBox, rod, moving, sweep, UP, QUARTER,
  flat, clamp, hotR, girth, mechFittings, keyLock, CH, frame, seat, clampOf, flatEnd, termPadAt } from './disconnectors.js';

/* ---- Earthing switch ------------------------------------------------------------------------
   A free-standing line or cable earthing switch (IEC 62271-102), drawn after Coelme's ES 17.5 to
   800 kV, Hapam's TEC and Siemens Energy's TC and GTF. Each pole is a base frame of two galvanised
   channels on the support, one post insulator carrying the fixed contact and the line terminal,
   and an aluminium tube blade clamped on a horizontal operating shaft at the end of the frame.
   Open, the blade lies folded in a cradle beside the frame; closing, the shaft turns it up through
   90 degrees into the fixed contact.

   The current's way: terminal pad, cast arm, copper fingers, a flat copper bar bolted in the
   blade's pressed end, the tube, its clamp and the shaft, tinned braids from a collar on the shaft
   to the frame (they spare the bearings), and a copper earth conductor from the frame's pad down
   the support to the grid. What the ratings do:
   - short-time current: a contact finger for each 8.3 kA (Hapam TEC: six at 50 kA); a 16 mm contact
     bar to 40 kA and 31 mm above, one braid to 40 kA and two above (Hapam TEC); the tube, the
     braids and the earth conductor no smaller than its heat allows (hotR; copper 135 A/mm2 for a
     second from 70 to 200 degrees in a braid, 190 from 30 to 300 in a bare conductor, by its heat
     capacity); the girth of the post, as the disconnector's;
   - voltage: the post and so the blade's length; the terminal pad, 100 x 15 mm to 52 kV and 120 x 15
     to 300 kV with 4 holes of 14 mm, 160 x 15 with 6 above (Coelme ES); 4 frame bolts to 170 kV, 8
     from 245 kV; a corona shield round the contact and a ring on the post from 245 kV;
   - both: the blade's motion. Turning straight into the fingers does to 170 kV (Coelme's single
     motion, Siemens Energy TC at 31.5 kA). From 245 kV, and from 123 kV over 50 kA, a blade over
     1.2 m rises to vertical below the contact and then slides up its own axis into a ring of
     fingers, which hold it against the fault's push (Coelme's double motion, Siemens Energy GTF at
     63 kA from 145 kV).

   The shaft is the drive: on a common support one torque tube runs through the hinges of all
   three poles, on individual supports each pole has its own. A down-pipe from the mechanism turns it
   through two angle gearboxes. A torsion spring round the shaft balances the blade, with more
   turns for a longer one, so the motor and the hand crank lift little more than friction.

   A line earthing switch beside a live parallel circuit has to break the current induced in it
   when it opens (IEC 62271-102 Annex C, Table C.1: class A 50 to 80 A, class B 80 A to 245 kV and 160 A
   above). Class B has a spring-loaded arcing whip on the blade that slides along a horn on the
   fixed contact and snaps off it after the main contacts part, so the arc burns on the horn and
   not on the fingers. Coelme sells its free-standing switches as class E0: they carry a fault, they
   do not close onto one. */

// The blade's second motion: it rises to vertical first, then slides up this far (m)
const LIFT = 0.14;
// The line terminal's pad (Coelme ES): width and thickness, holes along and across, their spacing (m)
const padOf = Um => ({ w: Um <= 52 ? 0.1 : Um <= 300 ? 0.12 : 0.16, t: 0.015, nx: 2, ny: Um <= 300 ? 2 : 3, p: 0.05 });
// A channel on its back, web up: an outline w wide and h deep (y down from the web)
const chan = (w, h, t) => [[-w / 2, 0], [w / 2, 0], [w / 2, h], [w / 2 - t, h], [w / 2 - t, t], [-w / 2 + t, t], [-w / 2 + t, h], [-w / 2, h]];

def({
  type: 'es', name: 'Earthing switch', short: 'Earthing switch', group: 'switch', desig: 'Q8', role: 'shunt', kind: 'bay',
  params: [STATE('es'), SUPH, { k: 'insH', label: 'Insulator height', unit: 'm', min: 0.3, max: 6, step: 0.05, def: c => r2(interp(DS_CB, c.Um)[2] / 1000), tip: 'The same station post as a disconnector at this insulation level (IEC 60273).' },
    { k: 'Ik', label: 'Short-time current', unit: 'kA', min: 1, max: 125, step: 1, def: c => c.Ik || 40, tip: 'Sets the contact fingers, the blade tube, the braids past the bearings, the earth conductor and the strength of the post insulator. Over 50 kA a blade from 123 kV up slides into its contact after it has turned.' },
    { k: 'ic', label: 'Induced current', opts: [['A', 'Class A'], ['B', 'Class B, arcing whip']], def: c => c.Um >= 245 ? 'B' : 'A', tip: 'IEC 62271-102 Annex C. Class B breaks the larger current a long live line alongside induces, with an arcing whip on the blade and a horn on the fixed contact. Usual for line earthing from 245 kV.' },
    { k: 'support', label: SUPPORT.label, opts: SUPPORT.opts, def: c => c.Um >= 300 ? 'individual' : 'common', tip: 'From 300 kV each pole stands on its own post (EGP OZP 420), as the disconnectors do.' }, SUPSTYLE, MAT],
  len: P => 0.9 + P.insH * 0.85,
  build(P, ctx) {
    const g = new Geo(), d = new Detail(g), c = ctx.c, zi = P.supH, term = [], Ik = P.Ik || 40, tk = c.tk || 1;
    // The post's girth against what it has at the class's short-time current, a disconnector's column spacing of conductor on it
    const r0 = insR(P.insH), kr = girth(c, Ik, interp(DS_CB, c.Um)[0] / 1000), ri = { r: r0.r * kr, rc: r0.rc * kr }, rf = ri.rc * 1.7 + 0.03;
    const fh = r2(0.14 + 0.0002 * c.Um), bh = r2(0.1 + 0.0002 * c.Um), zf1 = zi - bh, zf0 = zf1 - fh;
    const half = (0.9 + P.insH * 0.85) / 2, Lb0 = Math.min(P.insH + bh - 0.22, 2 * half - 0.3);
    const xh = half - 0.1, xp = xh - 0.4, yo = ri.r + 0.14, x0 = xh - Lb0 - 0.1, x1 = xh + 0.1;
    const sup = P.support === 'individual' ? null : support(g, ctx, P, [xp], zf0);
    const zt = zi + P.insH, hv = c.Um >= 245, closed = P.state === 'closed';
    const classB = (P.ic || (hv ? 'B' : 'A')) === 'B', style = P.supStyle || 'tube';
    // The hinge (the shaft's axis) and the height where the blade's tip stands in the contact
    const zr = zf1 + 0.16, Lb = Math.min(Lb0, zt - 0.06 - zr), zc = zr + Lb;
    const rb = Math.ceil(Math.max((0.018 + 0.000045 * c.Um) * clamp(Math.sqrt(Ik / 40), 0.8, 1.25), hotR(Ik, tk)) * 1000 - 1e-6) / 1000;   // blade tube radius
    // The second motion and the tulip need a blade of some length (a 0.3 m post leaves 0.2 m)
    const two = Lb >= 1.2 && (hv || (c.Um >= 123 && Ik > 50));
    const nf = clamp(Math.ceil(Ik * 0.06 - 1e-9), 2, 8), heavy = Ik > 40;                 // fingers a side, 8.3 kA each
    const po = Math.max(0.09, rb + 0.05);                           // the hub's bearings, clear of its sleeve
    const rs = sup ? 0.03 : 0.025;                                                        // operating shaft
    const Ls = r2(0.12 + 0.05 * Lb), rsp = rs + 0.035 + 0.008 * Lb;                       // the balance spring round it
    const F = two ? tulip(rb, nf, Lb) : single(rb, nf, heavy, Lb);                            // the contact's sizes
    const sL = Math.min(0.12, 0.35 * Lb);                                                 // hub clamp
    const dw = two ? 0.24 : Math.max(Math.min(0.24, Lb - sL - 0.04), 0.075 + 0.05 * F.k);   // the whip's root below the tip, under the fingers
    const yW = two ? Math.max(0.09, F.ro + 0.03) : Math.max(0.095, 0.8 * rb + 0.08);          // the whip and horn: inside the shield, outside the fingers
    const Rsh = Math.max(0.14 + 0.00025 * (c.Um - 245), yW + 0.05), rsh = 0.028 + 0.00002 * c.Um;      // corona shield, from 245 kV
    // The earth's way down: braids on the shaft (60 mm wide, 60 % copper) and the conductor from the frame's pad
    const nb = heavy ? 2 : 1, tb = clamp(Ik * 1000 * Math.sqrt(tk) / 135 / nb / 0.6 / 60000, 0.004, 0.013);
    const re = clamp(Math.sqrt(Ik * 1000 * Math.sqrt(tk) / 190 / Math.PI) * 1.15 / 1000, 0.006, 0.02);
    const xe = x1 + 0.012, zp = zf0 + fh / 2;
    const ends = [], drops = [];

    ctx.ph.forEach((y, k) => {
      const yc = y + yo;
      let rcol = 0;
      if (!sup) rcol = pedestal(g, xp, y, zf0, style, colR(zf0, c));
      frame(g, y, x0, x1, zf0, fh, [xp], [[xp - 0.17, xp + 0.17], [xh - 0.092, xh + 0.092]], c);
      for (const x of [x0 + 0.006, x1 - 0.006]) flat(g.box(x, y, zf0, 0.012, CH.w, fh, 'galv'));
      placard(g, [(xp + xh) / 2, y - CH.w / 2, zp], [0, -1, 0], 0.14, Math.min(0.1, fh - 0.05), 'np');
      seat(g, xp, y, zf1, bh, rf, false);
      column(g, xp, y, zi, P.insH, ri, P.mat);

      // The head: a casting on the insulator's flange, with the line's pad on it and an arm out to the blade's line
      flat(g.cyl(xp, y, zt, 0.13, 0.12, 'alu'));
      d.rev([xp, y, zt], UP, [[0, rf], [0.02, rf], [0.026, 0.062], [0.05, 0.05], [0.085, 0.05], [0.085, 0]], 'alu');
      boltCircle(g, [xp, y, zt + 0.02], rf - 0.022, rf > 0.15 ? 8 : 4, UP, 0.0155);
      termPadAt(g, xp + 0.05, y, zt + 0.1, -0.4, padOf(c.Um));
      bolts(g, [-0.028, 0.028].map(v => [xp + 0.01, y + v, zt + 0.1]), UP, 0.011);
      term.push({ t: [xp - 0.35, y, zt + 0.1] });
      if (hv) { g.ring(xp, y, zt + 0.133, 0.293, 0.022); stays(g, xp, y, zt + 0.07, zt + 0.133, 0.293); }
      flat(g.box((xh + xp) / 2, y, zt, Math.abs(xh - xp) + 0.1, 0.1, 0.06, 'alu'));
      flat(g.box(xh, (y + yc) / 2, zt, 0.12, yc - y + 0.1, 0.06, 'alu'));
      const e = xh + 0.06;
      d.ext([0, 0, zt], UP, 0.02, [[xp, y - 0.05], [e - 0.03, y - 0.05], [e, y - 0.02], [e, yc + 0.05], [e - 0.12, yc + 0.05], [e - 0.12, y + 0.11], [e - 0.18, y + 0.05], [xp, y + 0.05]], 'alu', { u: [1, 0, 0] });
      d.box((xp + xh) / 2, y, zt + 0.02, xh - xp + 0.014, 0.014, 0.04, 'alu');
      d.box(xh, (y + yc) / 2 + 0.028, zt + 0.02, 0.014, yo + 0.04, 0.04, 'alu');

      // Brackets off the frame's side to the blade line: one under the hinge, one under the cradle
      const xr = xh - F.rest, yb1 = yc + po + 0.08;
      flat(g.box(xh, (y + yb1) / 2, zf1 - 0.08, 0.16, yb1 - y + 0.06, 0.1, 'galv'));
      flat(g.box(xr, (y + yc) / 2, zf1 - 0.08, 0.1, yc - y + 0.1, 0.1, 'galv'));
      const ys = y + CH.w / 2;
      for (const [x, w, y1, s] of [[xh, 0.16, yb1 + 0.03, 0.009], [xr, 0.07, yc + 0.05, 0.006]]) {
        d.ext([x, ys, zf1 + 0.02], [0, 1, 0], y1 - ys, chan(w, 0.075, s), 'galv', { u: [1, 0, 0] });
        d.box(x, ys + 0.005, zf1 - 0.095, w + 0.05, 0.01, 0.115, 'galv');                 // its flange, bolted to the channel's web
        bolts(g, [-1, 1].flatMap(a => [-0.07, -0.01].map(z => [x + a * (w / 2 + 0.012), ys + 0.01, zf1 + z])), [0, 1, 0], 0.01);
      }
      // The cradle the folded blade lies in, lined with rubber: under the tube, or a short blade's contact bar
      const zRest = zr - F.hr - 0.004, fy = F.hw + 0.012;
      flat(g.box(xr, yc, zf1 + 0.02, 0.06, 0.1, zRest - zf1 - 0.04, 'galv'));
      d.box(xr, yc, zf1 + 0.02, 0.05, 0.008, zRest - 0.012 - zf1 - 0.02, 'galv');
      d.box(xr, yc, zf1 + 0.02, 0.008, 0.05, zRest - 0.012 - zf1 - 0.02, 'galv');
      d.ext([xr - 0.03, yc, zRest], [1, 0, 0], 0.06, strip([[-fy - 0.006, 0.026], [-fy, -0.009], [fy, -0.009], [fy + 0.006, 0.026]], 0.006), 'galv', { u: [0, 1, 0] });
      d.box(xr, yc, zRest - 0.006, 0.05, 2 * fy - 0.014, 0.006, 'rubber');

      // The bearings: plate brackets with a bush, one on the frame and one each side of the blade's hub
      for (const [yy, zb] of [[y, zf1], [yc - po, zf1 + 0.02], [yc + po, zf1 + 0.02]]) {
        flat(g.box(xh, yy, zb, 0.13, 0.04, zr - rs - 0.025 - zb, 'galv'));
        const h = zr - zb, R = rs + 0.026;
        d.ext([xh, yy + 0.008, zb], [0, -1, 0], 0.016, [[-0.062, 0.01], [0.062, 0.01], ...Array.from({ length: 9 }, (_, i) => { const a = Math.PI * i / 8; return [R * Math.cos(a), h + R * Math.sin(a)]; })], 'galv', { u: [1, 0, 0] });
        d.box(xh, yy, zb, 0.13, 0.05, 0.01, 'galv');
        flat(g.cylAx([xh, yy - 0.025, zr], [xh, yy + 0.025, zr], rs + 0.028, 'galv'));
        d.cylAx([xh, yy - 0.025, zr], [xh, yy + 0.025, zr], rs + 0.013, 'steelw');
        bolts(g, [-1, 1].flatMap(a => [-0.016, 0.016].map(b => [xh + a * 0.045, yy + b, zb + 0.01])), UP, 0.007);
      }
      /* The fault current's way past the bearings: a copper collar clamped on the shaft and flat braids
         from it to the frame, with slack for the shaft's turn */
      const yb = (y + 0.02 + yc - po - 0.03) / 2, wb = Math.min(0.06, yc - po - y - 0.06), Rc = rs + 0.012;
      d.cylAx([xh, yb - wb / 2, zr], [xh, yb + wb / 2, zr], Rc, 'cu');
      d.box(xh, yb, zr + Rc + tb, 0.026, wb, 0.004, 'steelw');
      bolts(g, [-0.3, 0.3].map(v => [xh, yb + v * wb, zr + Rc + tb + 0.004]), UP, 0.008);
      for (let i = 0; i < nb; i++) {
        const s = i ? -1 : 1, X = tb / 2, zz = -0.16 + 0.004 + X, path = [[0.0005, Rc + X], [0.014, Rc + X], [0.04, 0.034], [0.062, 0.01], [0.074, -0.03], [0.075, -0.1], [0.066, zz + 0.012], [0.055, zz], [0.022, zz]];
        d.ext([xh, yb + s * wb / 2, zr], [0, -s, 0], wb, strip(path, tb), 'cu', { u: [s, 0, 0] });
        d.box(xh + s * 0.04, yb, zf1 + 0.004 + tb, 0.034, wb, 0.005, 'steelw');
        bolts(g, [-0.3, 0.3].map(v => [xh + s * 0.04, yb + v * wb, zf1 + 0.009 + tb]), UP, 0.008);
      }
      // The frame's earth pad on its end plate, and the conductor bolted to it that runs down the support
      flat(g.box(x1 + 0.006, y, zp - 0.05, 0.012, 0.1, 0.1, 'cu'));
      d.box(x1 + 0.006, y, zp - 0.04, 0.012, 0.09, 0.08, 'cu');
      d.box(xe + 0.004, y, zp - 0.034, 0.008, 0.04, 0.066, 'cu');                          // the conductor's lug
      bolts(g, [-0.018, 0.018].map(v => [xe + 0.008, y, zp + v]), [1, 0, 0], 0.01);
      const xl = xe + 0.004;
      if (sup) drops.push([[xl, y, zp - 0.02], [xl, y, zf0 - 0.03]]);
      else {
        const lat = style === 'lattice', xc = xp + rcol + 0.03, yq = lat ? y + rcol - 0.05 : y, ze = PLINTH + 0.32;
        d.tube([[xl, y, zp - 0.02], [xl, y, zf0 - 0.05], [xl - 0.06, (y + yq) / 2, zf0 - 0.09], [xc + 0.03, yq, zf0 - 0.1], [xc, yq, zf0 - 0.15], [xc, yq, ze]], re, 'cu');
        for (const f of [0.2, 0.5, 0.8]) d.box(xc - 0.008, yq, ze + (zf0 - 0.15 - ze) * f, 0.05, 0.03, 0.02, 'galv');
      }

      // The balance: a torsion spring round the shaft, one end on the bracket, wound up as the blade folds
      {
        const y0 = yc + po + 0.04, y1 = y0 + Ls, n = Math.round(Ls / 0.02), w = Ls / n, prof = [[0, rsp - 0.008]];
        flat(g.cylAx([xh, y0, zr], [xh, y1, zr], rsp, 'paint'));
        for (let i = 0; i < n; i++) prof.push([(i + 0.25) * w, rsp + 0.002], [(i + 0.75) * w, rsp + 0.002], [(i + 1) * w, rsp - 0.008]);
        d.rev([xh, y0, zr], [0, 1, 0], [[0, 0], ...prof, [Ls, 0]], 'steelw', 14);
        d.cylAx([xh, y0 - 0.008, zr], [xh, y0, zr], rsp + 0.004, 'galv');
        d.cylAx([xh, y1, zr], [xh, y1 + 0.012, zr], rsp + 0.004, 'galv');                 // its collar, clamped on the shaft
        d.box(xh, y0 + 0.012, zf1 + 0.02, 0.03, 0.012, zr - rsp - zf1 - 0.016, 'galv');   // its anchor
      }

      /* The fixed contact, under the arm at the blade's line, and what turns up into it. The hub is
         clamped on the shaft and carries the blade round; with the second motion the blade first
         slides down out of the fingers through the hub's sleeve, then turns. */
      const lowLive = (two ? fixedTulip : fixedJaw)(g, { xh, yc, zc, zt, F, hv, Rsh, rsh });
      if (classB) {
        // The arcing horn the whip slides along, above the swing of the blade
        const zh = zc + 0.075;
        g.box(xh + 0.02, yc + (yW + 0.045) / 2, zh - 0.01, 0.04, yW - 0.035, 0.02, 'alu');
        g.tube([[xh + 0.03, yc + yW, zh], [xh - 0.24, yc + yW, zh], [xh - 0.31, yc + yW, zh + 0.06]], 0.008, 'cu');
        d.sph(xh - 0.31, yc + yW, zh + 0.06, 0.014, 'cu');
      }
      const ROT = { p: [xh, yc, zr], a: [0, -1, 0], ang: QUARTER };
      const turn = two ? { k: 'seq', steps: [Object.assign({ t0: 0.25, t1: 1 }, ROT)] } : Object.assign({ k: 'rot' }, ROT);
      const blade = two ? { k: 'seq', steps: [turn.steps[0], { d: [0, 0, -LIFT], t0: 0, t1: 0.25 }] } : turn;
      moving(g, !closed, turn, q => {
        const D = new Detail(q), X = [1, 0, 0], Y = [0, 1, 0], y2 = yc + 0.05;
        q.cylAx([xh, yc - 0.05, zr], [xh, y2, zr], rs + 0.03, 'galv');                      // clamped on the shaft
        const sl = flat(q.cylAx([xh, yc, zr], [xh, yc, zr + (two ? 0.26 + LIFT : sL)], rb + 0.016, 'galv'));
        if (two) sl.pin = 1;
        D.ext([xh, yc - 0.035, zr], Y, 0.07, rrect(2 * rs + 0.1, 0.05, 0.01), 'galv', { u: X });
        bolts(q, [-1, 1].flatMap(a => [-0.018, 0.018].map(b => [xh + a * (rs + 0.038), yc + b, zr + 0.025])), UP, 0.008);
        if (!two) {
          // A two-part clamp round the blade's foot
          const z0 = Math.min(rs + 0.026, sL - 0.02), { pg, holes } = clampOf(rb, 0.012, 0.045), n = sL - z0 > 0.05 ? 2 : 1;
          D.ext([xh, yc, zr + z0], UP, sL - z0, pg, 'galv', { u: X, holes });
          bolts(q, [-1, 1].flatMap(a => Array.from({ length: n }, (_, i) => [xh + a * (rb + 0.03), yc + 0.014, zr + z0 + (sL - z0) * (i + 0.5) / n])), Y, 0.009);
        } else {
          // The sleeve the blade slides in: a guide bush at either end of a tube, on the hub
          const zs = zr + rs + 0.02, L = 0.26 + LIFT - rs - 0.02;
          Object.assign(D.rev([xh, yc, zs], UP, [[0, rb + 0.026], [0.03, rb + 0.026], [0.03, rb + 0.012], [L - 0.03, rb + 0.012], [L - 0.03, rb + 0.02], [L, rb + 0.02], [L, rb]], 'galv'), { pin: 1 });
        }
      });
      const zb0 = two ? zr + rs + rb + 0.04 + LIFT : zr;                                    // the tube's lower end, closed
      moving(g, !closed, blade, q => {
        const D = new Detail(q);
        if (two) {
          q.tube([[xh, yc, zb0], [xh, yc, zc - 0.079 - rb]], rb, 'alu');
          q.cylAx([xh, yc, zc - 0.109 - rb], [xh, yc, zc - 0.012], F.rr, 'cu');              // contact rod, in the tube's end
          D.rev([xh, yc, zc - 0.012], UP, [[0, F.rr], [0.006, F.rr * 0.8], [0.01, F.rr * 0.4], [0.011, 0]], 'cu');
          D.cylAx([xh, yc, zc - 0.14 - rb], [xh, yc, zc - 0.082 - rb * 0.7], rb + 0.006, 'alu', rb + 0.002);   // the socket that clamps it
        } else {
          const p0 = zr + F.p0, p1 = zr + F.p1, L = p1 - p0;
          q.tube([[xh, yc, zr], [xh, yc, p0]], rb, 'alu');
          flat(q.cylAx([xh, yc, p0 - 0.01], [xh, yc, zc - 0.012], rb * 0.8, 'cu'));
          flatEnd(D, [xh, yc, p0], UP, L, rb, [1, 0, 0], rb * 1.45, F.gap + 0.006);         // the tube's end, pressed flat
          // The contact bar in it, bolted through, shaped to the fingers' width
          const a = Math.min(rb * 0.95, F.wb / 2), b = F.wb / 2, T = zc - 0.012 - p0;
          D.ext([xh, yc + F.gap, p0], [0, -1, 0], 2 * F.gap, [[-a, L * 0.8], [a, L * 0.8], [a, L], [b, L + Math.min(0.02, (T - L) * 0.3)], [b, T - 0.012], [b - 0.012, T], [-b + 0.012, T], [-b, T - 0.012], [-b, L + Math.min(0.02, (T - L) * 0.3)], [-a, L]], 'cu', { u: [1, 0, 0] });
          for (const s of [-1, 1]) bolts(q, (rb > 0.02 ? [-1, 1] : [0]).map(v => [xh + v * rb * 0.6, yc + s * (F.gap + 0.006), p1 - 0.022]), [0, s, 0], 0.009);
        }
        if (classB) {
          // The arcing whip: a spring-loaded stainless rod off the blade near its tip
          const zw = zc - dw;
          q.cylAx([xh, yc + rb * 0.5, zw], [xh, yc + yW, zw], 0.012, 'galv');
          q.tube([[xh, yc + yW, zw], [xh, yc + yW, zc + 0.05]], 0.006, 'steel');
          D.cylAx([xh, yc, zw - 0.018], [xh, yc, zw + 0.018], rb + 0.008, 'galv');          // its clamp round the blade
          D.rev([xh, yc + yW, zw - 0.03], UP, [[0, 0], [0, 0.014], ...Array.from({ length: 10 }, (_, i) => [0.004 + i * 0.006, i % 2 ? 0.0165 : 0.0125]), [0.06, 0.012], [0.06, 0]], 'steelw', 10);
        }
      });
      // The path the tip takes (drawings only): round the hinge, then up its axis with the second motion
      const L1 = two ? Lb - LIFT : Lb, pts = [];
      for (let i = 0; i <= 8; i++) { const a = Math.PI / 2 * i / 8; pts.push([xh - L1 * Math.cos(a), yc, zr + L1 * Math.sin(a)]); }
      if (two) pts.push([xh, yc, zc]);
      sweep(g, pts);

      ctx.live.push({ k, lowZ: Math.min(zt - 0.1, lowLive), insBase: zi, halfW: Math.max(0.15, yo + 0.05, two && hv ? yo + Rsh + rsh : 0, classB ? yo + yW + 0.01 : 0) });
      ends.push({ y, y1: yc + po + 0.06 + Ls, rcol });
    });

    /* The drive: the mechanism on the support, its down-pipe up to an angle gearbox, a shaft with
       couplings across to a second gearbox on the hinge line, and the operating shaft along the
       hinges. The gearboxes stand on brackets off the frame or the beam's end (at yf). */
    const za = zf1 - 0.075, gearbox = (x, ym) => {
      flat(g.box(x, ym, zr - 0.07, 0.15, 0.15, 0.14, 'galv'));
      d.ext([x, ym, zr - 0.06], UP, 0.12, rrect(0.13, 0.13, 0.025), 'galv', { u: [1, 0, 0] });
      for (const z of [zr - 0.07, zr + 0.055]) d.ext([x, ym, z], UP, 0.015, rrect(0.15, 0.15, 0.02), 'galv', { u: [1, 0, 0] });
      bolts(g, [-1, 1].flatMap(a => [-1, 1].map(b => [x + a * 0.057, ym + b * 0.057, zr + 0.07])), UP, 0.008);
    };
    const drive = (ym, yLeg, yf, ya, yb) => {
      const m = mechBox(g, xp, ym, zr - 0.07, true, yLeg), s = Math.sign(ym - yLeg) || -1;
      mechFittings(g, xp, ym, m, za, !closed);
      keyLock(g, xp, ym, m, closed);
      gearbox(xp, ym); gearbox(xh, ym);
      rod(g, [xp + 0.06, ym, zr], [xh - 0.06, ym, zr], 0.022);
      for (const x of [xp + 0.1, xh - 0.1]) g.cylAx([x - 0.025, ym, zr], [x + 0.025, ym, zr], 0.036, 'galv');
      g.cylAx([xh, ya, zr], [xh, yb, zr], rs, 'galv').pin = 1;
      // The brackets: a channel out from yf, and cheeks up to the gearbox either side of the pipe
      const Lc = Math.abs(ym - yf) + 0.07, out = (x, w) => d.ext([x, yf, za + 0.05], [0, s, 0], Lc, chan(w, 0.05, 0.007), 'galv', { u: [s, 0, 0] });
      out(xp, 0.15);
      if (sup) d.box((xp + xh) / 2 + 0.075, ym, za + 0.018, xh - xp, 0.14, 0.032, 'galv'); else out(xh, 0.15);
      for (const x of [xp, xh]) for (const a of [-1, 1]) d.box(x + a * 0.071, ym, za + 0.05, 0.008, 0.12, zr - 0.07 - za - 0.05, 'galv');
      cabinetFace(xp, ym, m, s, closed, g);
    };
    if (sup) {
      // One drive on the end leg and one torque tube through the hinges of all three poles, its lengths joined by couplings
      const yL = sup.y1 + sup.w / 2, ye = yL + 0.2, ys = ends.map(e => e.y).sort((a, b) => a - b);
      drive(ye, yL, yL + 0.04, ys[0] - 0.06, ye - 0.06);
      for (let i = 0; i + 1 < ys.length; i++) {
        const y = (ys[i] + yo + po + Ls + ys[i + 1]) / 2;
        d.cylAx([xh, y - 0.07, zr], [xh, y + 0.07, zr], rs + 0.01, 'galv');
        bolts(g, [-0.04, 0.04].map(v => [xh, y + v, zr + rs + 0.009]), UP, 0.009);
      }
      // The post the gearbox bracket is bolted to, on the beam's end
      d.box(xp, yL + 0.02, zf0, 0.12, 0.04, za + 0.05 - zf0, 'galv');
      /* The earth: a conductor along the beam that every pole's pad drops to, down both legs to
         the grid's risers */
      const xb = xp + Math.max(0.1, sup.w * 0.35) + 0.012 + re, zb = zf0 - sup.bd / 2, xg = xp + sup.w / 2 + 0.03, ze = PLINTH + 0.32, zg = zf0 - sup.bd - 0.08;
      d.cylAx([xb, sup.y0 - 0.04, zb], [xb, sup.y1 + 0.04, zb], re, 'cu');
      for (const y of [sup.y0, sup.y1]) d.tube([[xg, y, ze], [xg, y, zg], [xb, y, zb]], re, 'cu');
      for (const y of [sup.y0, sup.y1]) for (const f of [0.25, 0.75]) d.box(xg - 0.008, y, ze + (zg - ze) * f, 0.05, 0.03, 0.02, 'galv');
      for (const [a, b] of drops) d.tube([a, b, [xb + 0.05, b[1], zb + 0.03], [xb, b[1], zb]], re, 'cu');
      for (const y of [sup.y0, ...ys, sup.y1]) d.cylAx([xb, y - 0.03, zb], [xb, y + 0.03, zb], re + 0.008, 'brass');   // the tees' clamps
    } else {
      for (const e of ends) drive(e.y - e.rcol - 0.2, e.y - e.rcol, e.y - CH.w / 2, e.y - e.rcol - 0.14, e.y1);
    }
    return { prims: g.p, term };
  },
});

/* ---- The contacts --------------------------------------------------------------------------- */
/* A single motion's contact, sized from the tip down: the blade's copper bar (wb wide, gap half its
   thickness) lies between two rows of nf fingers. p0 to p1 is the tube's pressed end, measured from
   the hinge; rest is where the cradle holds the folded blade and hr, hw the half height and width of
   what lies in it; ro how far the contact reaches out. A short blade's contact is drawn in. */
function single(rb, nf, heavy, Lb) {
  const k = clamp((Lb - 0.06) / 0.3, 0.4, 1), pitch = 0.024, gap = heavy ? 0.0155 : 0.008, wb = nf * pitch + 0.008;
  const p1 = Lb - 0.05 - 0.062 * k, p0 = p1 - 0.09 * k, at = Math.max(0.22, Lb - 0.3), short = at + 0.04 > p0;
  return { k, nf, pitch, gap, wb, p0, p1, rest: short ? Lb - 0.045 : at, hr: short ? wb / 2 : rb, hw: short ? gap : rb, ro: gap + 0.045 };
}
// The second motion's: a round contact rod (radius rr) and the ring of n fingers that closes on it
function tulip(rb, nf, Lb) {
  const n = Math.max(8, 2 * nf), rr = clamp(n * 0.0205 / 2 / Math.PI - 0.004, rb * 0.75, rb * 0.9);
  return { n, rr, rest: Math.max(0.22, Lb - LIFT - 0.3), hr: rb, hw: rb, ro: rr + 0.022 };
}
/* The jaw, hung from the arm: a block with a row of copper fingers on each side, every finger on its
   own stainless spring under a cheek plate, a stop for the bar and flared guides on the side it
   comes from (Coelme ES, Hapam TEC). Gives back its lowest point. */
function fixedJaw(g, { xh, yc, zc, zt, F }) {
  const d = new Detail(g), { k, nf, pitch, gap, wb } = F, t = 0.006, hs = nf * pitch, zO = zc - 0.05, y1 = gap + t, U = [0, 1, 0];
  const zb = zc + 0.006, zq = Math.min(zt, zb + 0.054), lo = -0.05 * k, along = (path, m, th, x0, L) => d.ext([xh + x0, yc, zO], [1, 0, 0], L, strip(path, th), m, { u: U });
  flat(g.box(xh, yc, zc + 0.04, 0.12, 0.12, zt - zc - 0.04, 'alu'));                               // (the drawings' jaw)
  for (const s of [-1, 1]) flat(g.box(xh, yc + s * 0.049, zc - 0.1, 0.12, 0.016, 0.14, 'alu'));
  d.box(xh, yc, zb, hs + 0.02, 2 * gap, zq - zb, 'alu');
  if (zt - zq > 0.001) d.box(xh, yc, zq, 0.08, 0.05, zt - zq, 'alu');                              // a hanger where the arm stands higher
  const b0 = zb - zO, b1 = zq - zO - 0.003;
  for (const s of [-1, 1]) {
    // Fingers: rooted on the block, pressing at the contact point, their mouths flared
    const f = [[gap + t / 2, b1], [gap + t / 2, 0], [gap + t / 2, lo * 0.4], [gap + t / 2 + 0.007, lo]].map(([y, z]) => [s * y, z]);
    for (let i = 0; i < nf; i++) along(f, 'cu', t, (i - nf / 2 + 0.08) * pitch, pitch * 0.84);
    // The cheek over them, bolted through the block with their roots, and a spring on each finger
    along([[y1 + 0.003, b1], [y1 + 0.003, b0 + 0.004], [y1 + 0.0132, b0 - 0.016], [y1 + 0.0132, 0.004]].map(([y, z]) => [s * y, z]), 'steelw', 0.005, -hs / 2 - 0.006, hs + 0.012);
    const xs = Array.from({ length: nf }, (_, i) => xh + (i - (nf - 1) / 2) * pitch);
    bolts(g, xs.filter((_, i) => nf < 4 || i % 2 === 0).map(x => [x, yc + s * (y1 + 0.0055), zO + (b0 + b1) / 2]), [0, s, 0], 0.009);
    d.bolts(xs.map(x => [x, yc + s * y1, zO + 0.018]), [0, s, 0], 0.0085, 'steel');
    // Guides
    d.ext([xh - hs / 2, yc, zO - 0.004], UP, 0.036, strip([[0.018, s * (y1 + 0.018)], [-0.012, s * (y1 + 0.018)], [-0.075, s * (gap + 0.043)]], 0.004), 'alu', { u: [1, 0, 0] });
  }
  d.box(xh + Math.max(hs / 2 + 0.01, wb / 2 + 0.003) + 0.004, yc, zO - 0.035, 0.008, 2 * y1 + 0.03, zq - zO + 0.035, 'alu');   // the stop
  return zc - 0.13;
}
/* The tulip: a ring of fingers round the rising contact rod, held in by garter springs, in a cup hung
   from the arm; from 245 kV inside a corona shield on three struts. */
function fixedTulip(g, { xh, yc, zc, zt, F, hv, Rsh, rsh }) {
  const d = new Detail(g), { n, rr } = F, t = 0.007, zs = zc - 0.02, zu = zc + 0.03, R = rr + t + 0.002;
  flat(g.cyl(xh, yc, zu, 0.06, zt - zu, 'alu'));
  d.rev([xh, yc, zc + 0.012], UP, [[0, 0], [0, R - t], [0.02, R - t], [0.02, R + 0.016], [zt - zc - 0.02, R + 0.016], [zt - zc - 0.012, Math.max(0.058, R + 0.016)], [zt - zc - 0.012, 0]], 'alu');
  const w = Math.min(0.02, 2 * Math.PI * (rr + 0.003) / n * 0.86);
  for (let i = 0; i < n; i++) {
    const a = (i + 0.5) * 2 * Math.PI / n, u = [Math.cos(a), Math.sin(a), 0], v = [u[1], -u[0], 0];   // (v x u is up)
    d.ext([xh - v[0] * w / 2, yc - v[1] * w / 2, zc], v, w, strip([[rr + 0.002 + t / 2, 0.034], [rr + 0.002 + t / 2, -0.03], [rr + 0.001 + t / 2, -0.05], [rr + 0.008 + t / 2, -0.078]], t), 'cu', { u });
  }
  for (const z of [zc - 0.04, zc - 0.005]) d.ring(xh, yc, z, rr + t + 0.005, 0.004, 'steelw');
  if (!hv) return zc - 0.13;
  g.ring(xh, yc, zs, Rsh, rsh);
  for (let i = 0; i < 3; i++) {
    const a = i * 2 * Math.PI / 3;
    g.cylAx([xh + 0.05 * Math.cos(a), yc + 0.05 * Math.sin(a), zc + 0.04], [xh + (Rsh - rsh) * Math.cos(a), yc + (Rsh - rsh) * Math.sin(a), zs], 0.012, 'alu');
  }
  return Math.min(zc - 0.075, zs - rsh);
}

/* What an earthing switch drive shows on its door besides the family's fittings (utility
   specifications such as IPTO's, and the makers' cabinets): the position indicator, red earthed,
   green open. s is the side the door faces. */
function cabinetFace(x, y, m, s, closed, g) {
  // The door (on the -y face, from cabinet() in common.js) stands 27 mm proud of the box
  const d = new Detail(g), yf = y + s * (m.d / 2 + (s < 0 ? 0.027 : 0)), xi = x - m.w * 0.22, z = m.z + m.h * 0.8, out = t => yf + s * t;
  d.cylAx([xi, yf, z], [xi, out(0.012), z], 0.035, 'steelw');
  d.cylAx([xi, out(0.012), z], [xi, out(0.016), z], 0.026, closed ? 'indC' : 'indO');
}
