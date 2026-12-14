/* Disconnectors and earthing switches (IEC 62271-102), drawn as the makers' outline drawings
   show them: a galvanised base frame on the support, the insulator columns on bearing housings
   in it, the current path on top, and the operating mechanisms in cabinets about 1.2 m up.

   Centre break: two columns turn, each carries an aluminium tube arm; the arms meet in the
   middle (a male rod into a finger contact). A crossed coupling rod between the two rotary
   pedestals makes the columns turn opposite ways, so the arms open together through 90 degrees
   and end parallel, at right angles to the base frame on the same side of the pole (EGP SGF,
   Hitachi Energy GW55). Double break: the centre column turns one blade that opens at both
   ends. Vertical break: the blade is hinged on one column, an operating insulator as tall as
   the supports lifts it to the vertical. Pantograph: four arms on rotary joints rise from a
   spring housing on the support insulator to a horizontal counter contact bar hung from the
   busbar, and fold down onto the bearing frame to open; its pedestal is set so the busbar
   falls inside the arms' reach (made from 72.5 kV).

   An integral earthing switch lies folded along the base frame, beside the column line, and
   rises to a fixed contact under the terminal it earths.

   Each switch stands in its normal state (its 'state' parameter, the same the single line
   diagram draws): its blades are solid in that position in the plan, the elevations and the 3D
   model, and dashed in the other, with the path they sweep (ISO 128-20 for the alternate
   position). A disconnector is normally closed, an earthing switch normally open. */

import { movePrim } from '../geo.js';
import { Geo, insR, def, r2, interp, DS_CB, DS_DB, legR, pedestal, support, cabinet, SUPPORT, SUPSTYLE, SUPH, MAT, STATE } from './common.js';

/* ---- Shared pieces ---------------------------------------------------------------------- */
// A flat terminal pad (a four hole palm) at height z, from x0 outwards by dx.
function palm(g, x0, y, z, dx, w = 0.12) {
  g.box(x0 + dx / 2, y, z - 0.0125, Math.abs(dx), w, 0.025, 'alu');
}
/* An operating mechanism on its support: a cabinet whose middle is about 1.2 m up (motor
   operated; small for a manual earthing switch drive), bolted to the support leg whose face is
   at yLeg by two channel brackets, and a vertical drive shaft from its top to zTop. */
function mechBox(g, x, y, zTop, small, yLeg) {
  const w = small ? 0.38 : 0.5, d = small ? 0.28 : 0.34, h = small ? 0.5 : 0.72, z = 1.2 - h / 2;
  cabinet(g, x, y, z, w, d, h);
  if (yLeg != null) {
    const s = Math.sign(y - yLeg) || 1, yb = y - s * d / 2, L = Math.abs(yb - yLeg) + 0.08;
    for (const zz of [z + 0.08, z + h - 0.14]) g.box(x, (yb + yLeg) / 2, zz, 0.06, L, 0.06, 'galv');
  }
  if (zTop > z + h + 0.2) {
    g.cyl(x, y, z + h + 0.04, 0.035, 0.08, 'galv');
    g.cyl(x, y, z + h + 0.12, 0.022, zTop - (z + h + 0.12), 'galv');
  }
  return { z, h, w, d };
}
// A horizontal or vertical operating rod (an interpole coupling, a drive link, a shaft).
function rod(g, p, q, r = 0.022) { g.cylAx(p, q, r, 'galv'); }
// The radius of a pole's own support column of height h.
const colR = (h, c) => Math.max(legR(h), 0.1 + 0.00028 * c.Um);
/* A post insulator column from z0 up by h: one unit to about 2 m, two stacked units to about
   3.9 m, three above, each with its cast flange top and bottom. */
function column(g, x, y, z0, h, ri, mat) {
  const n = h > 3.9 ? 3 : h > 1.95 ? 2 : 1, u = h / n, rf = ri.rc * 1.7 + 0.03;
  for (let i = 0; i < n; i++) g.ins(x, y, z0 + i * u + 0.04, u - 0.08, ri.r, ri.rc, mat);
  for (let i = 0; i <= n; i++) g.cyl(x, y, z0 + i * u - (i === 0 ? 0 : 0.04), rf, i === 0 || i === n ? 0.04 : 0.08, 'galv');
}
// Points on an arc of radius r about (cx, cy) at height z, from angle a0 to a1 (radians).
function arc(cx, cy, z, r, a0, a1, n = 9) {
  const out = [];
  for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; out.push([cx + r * Math.cos(a), cy + r * Math.sin(a), z]); }
  return out;
}
// Drawing-only helper: the path a blade tip sweeps (thin line).
function sweep(g, pts) { g.tube(pts, 0.008, 'sym').only2d = 1; }
// A blade in its normal position (solid, and in 3D) and its other position (dashed, drawings only)
/* The parts that move when the switch operates: draw(sub) draws them closed, mv says how they go
   to open (movePrim, geo.js), and they are placed in the pose open says. Each carries mv and the
   pose it stands in, so the 3D view can swing it from one pose to the other; their tubes are drawn
   again dashed in the other pose, for the drawings. tag false leaves mv off (a part that does not
   move with this switch, such as a disconnector's own earthing blade). */
function moving(g, open, mv, draw, tag = true) {
  const sub = new Geo(), at = open ? 1 : 0;
  draw(sub);
  for (const q of sub.p) {
    const n = movePrim(q, mv, 0, at);
    if (tag) n.mv = Object.assign({ at }, mv);
    g.p.push(n);
    if (q.k === 'tube') { const alt = movePrim(q, mv, 0, 1 - at); alt.only2d = 1; alt.hid = 1; g.p.push(alt); }
  }
}
const UP = [0, 0, 1], QUARTER = Math.PI / 2;
/* A pantograph's arms have a fixed length: the closed scissor, gearbox to contact, by Um (m),
   from the makers' overall heights less the insulator (Hitachi Energy GW54, Hapam GSSB, SERW
   1SPJ, ZWAE TFP: about 2.3 m at 145 kV, 3.45 m at 245 kV, 4.5 m at 420 kV). */
const PG_REACH = [[72.5, 1.8], [145, 2.3], [245, 3.45], [420, 4.5], [550, 5.2]];
/* How far an integral earthing switch's hinge stands out past the outer column (m), by Um (EGP
   SGF row G: 300 mm to 90 kV, 450 mm to 300 kV, 940 mm at 420 kV, 1100 mm at 550 kV). */
const ES_G = Um => Um <= 90 ? 0.3 : Um <= 300 ? 0.45 : Um <= 420 ? 0.94 : 1.1;

/* An earthing blade on the base frame: hinged on a bracket at x = xh, lying folded along the
   frame toward -s (inward) at height zr when open, and standing vertical at xh to its fixed
   contact under the live part at height zt when closed. y is the pole line, yc the blade line
   (off to one side of the columns), xs the x of the live part the contact hangs from; closed
   draws it standing in the contact, the folded position dashed. */
function earthBlade(g, o) {
  const { xh, s, y, yc, zf1, zt, xs, Lb, closed } = o, zr = zf1 + 0.16, zc = zr + Lb;
  const sy = Math.sign(yc - y) || 1;
  g.box(xh, (y + yc) / 2, zf1 - 0.08, 0.16, Math.abs(yc - y) + 0.12, 0.1, 'galv');            // bracket off the frame
  g.box(xh, yc, zf1, 0.18, 0.14, 0.16, 'galv');                                                // hinge block
  g.cyl(xh, yc, zr - 0.07, 0.05, 0.14, 'alu');                                                 // pivot
  g.box(xh - s * (Lb + 0.02), yc, zf1 + 0.03, 0.06, 0.1, 0.14, 'galv');                        // rest clamp
  g.tube([[xh, yc - sy * 0.03, zr - 0.05], [xh, y, zf1 + 0.02]], 0.014, 'cu');                // earth braid to the frame
  // The fixed contact: a bracket from the live part and a jaw the blade tip enters
  if (Math.abs(xh - xs) > 0.05) g.box((xh + xs) / 2, y, zt - 0.1, Math.abs(xh - xs) + 0.1, 0.1, 0.06, 'alu');
  g.box(xh, (y + yc) / 2, zt - 0.1, 0.12, Math.abs(yc - y) + 0.1, 0.06, 'alu');
  g.box(xh, yc, zc + 0.05, 0.1, 0.1, Math.max(0.05, zt - 0.1 - zc - 0.02), 'alu');
  // The blade, folded along the frame (open) or standing in the jaw (closed), and the path the tip sweeps
  moving(g, !closed, { k: 'rot', p: [xh, yc, zr], a: [0, -s, 0], ang: QUARTER }, q => q.tube([[xh, yc, zr], [xh, yc, zc]], 0.026, 'alu'), !!o.tag);
  const pts = [];
  for (let i = 0; i <= 8; i++) { const a = Math.PI / 2 * i / 8; pts.push([xh - s * Lb * Math.cos(a), yc, zr + Lb * Math.sin(a)]); }
  sweep(g, pts);
}

/* ---- Disconnector --------------------------------------------------------------------------
   Each pole: a base frame on the support, the insulator columns on bearings in it, the current
   path on top. A motor mechanism on the support turns the poles through a drive shaft and
   interpole rods. */
def({
  type: 'ds', name: 'Disconnector', short: 'Disconnector', group: 'switch', desig: 'Q1', role: 'series', kind: 'bay', reachesBus: P => P.variant === 'pg',
  params: [
    { k: 'variant', label: 'Type', opts: [['cb', 'Centre break'], ['db', 'Double break'], ['vb', 'Vertical break'], ['pg', 'Pantograph']], def: c => c.dsType || 'cb', tip: '', tipOpts: {
      cb: 'Two rotating columns whose blades meet in the middle. The open blades swing across the bay, so it needs the widest phase spacing.',
      db: 'Three columns: the centre one turns a blade that opens at both ends, two breaks in series. Open, the blade swings half its length to either side of the pole, more than a centre break\'s arms, so give it the phase spacing for that.',
      vb: 'The blade lifts upwards to open, so the phase spacing can be tight, but it needs height above it.',
      pg: 'A scissor arm reaches up to the busbar right above it. Each phase sits under its own busbar phase, so the three poles stand on a diagonal. Made from 72.5 kV; below it use a centre or vertical break.' } },
    STATE('ds'),
    SUPH,
    { k: 'insH', label: 'Insulator height', unit: 'm', min: 0.3, max: 6, step: 0.05, def: c => r2(interp(DS_CB, c.Um)[2] / 1000) },
    { k: 'A', label: 'Column spacing', unit: 'm', min: 0.4, max: 9, step: 0.05, def: (c, P) => r2((P.variant === 'db' ? interp(DS_DB, c.Um)[0] : P.variant === 'pg' ? 0.6 : interp(DS_CB, c.Um)[0]) / 1000), when: P => P.variant !== 'pg', tip: 'Centre to centre of the outer insulator columns of one pole.' },
    { k: 'es', label: 'Earthing switch', opts: [['none', 'None'], ['a', 'On the busbar side'], ['b', 'On the line side'], ['both', 'Both sides']], def: () => 'none' },
    { k: 'Ir', label: 'Rated current', unit: 'A', min: 400, max: 8000, step: 50, def: c => c.Irf || 2000, tip: 'Sizes the blade tube.' },
    { k: 'Ik', label: 'Short-time current', unit: 'kA', min: 5, max: 100, step: 1, def: c => c.Ik || 40 },
    { k: 'support', label: SUPPORT.label, opts: SUPPORT.opts, def: (c, P) => P.variant === 'pg' || c.Um >= 300 ? 'individual' : 'common' },
    SUPSTYLE,
    MAT,
  ],
  len: P => P.variant === 'pg' ? 1.2 : P.A + 0.9,
  build(P, ctx) {
    const g = new Geo(), c = ctx.c, C = P.insH, A = P.A, ri = insR(C), term = [];
    const big = c.Um >= 300, hv = c.Um >= 245, zi = P.supH, open = P.state === 'open';
    const fh = r2(0.14 + 0.0002 * c.Um), bh = r2(0.1 + 0.0002 * c.Um);
    const zf1 = zi - bh, zf0 = zf1 - fh;                 // base frame top, and its bottom (the support top)
    const k0 = Math.min(1.25, Math.max(0.9, Math.sqrt((P.Ir || c.Irf || 2000) / (c.Irf || 2000))));
    const rb = (0.035 + 0.00008 * c.Um) * k0;            // blade tube radius, a little larger for a heavier rating
    const indiv = P.support === 'individual';
    const style = P.supStyle || (indiv ? 'tube' : 'lattice');

    if (P.variant === 'pg') {
      const dx = ctx.link ? ctx.link.dx : ctx.ph.map(() => 0);
      const reach = interp(PG_REACH, c.Um)[0];
      // Under a busbar the pedestal rises (never the arms stretch) so the counter contact falls in reach
      const zfc = ctx.link ? ctx.link.z - 0.35 : null;
      const zi2 = zfc != null ? Math.max(zi, zfc - 0.08 - reach - 0.38 - C) : zi;
      const zf1p = zi2 - bh, zf0p = zf1p - fh;
      ctx.ph.forEach((y, k) => {
        const x = dx[k];
        const rc = pedestal(g, x, y, zf0p, style, colR(zf0p, c));
        g.box(x - 0.15, y, zf0p, 0.9, 0.3, fh, 'galv');                 // bearing frame
        g.cyl(x, y, zf1p, 0.15, bh, 'galv');
        g.cyl(x - 0.45, y, zf1p, 0.13, bh, 'galv');
        column(g, x, y, zi2, C, ri, P.mat);
        column(g, x - 0.45, y, zi2, C, { r: ri.r * 0.75, rc: ri.rc * 0.8 }, P.mat);   // rotating insulator
        const zh = zi2 + C;
        // The drive housing on the support insulator, the weight-compensating springs inside it
        g.box(x - 0.15, y, zh, 0.8, 0.4, 0.38, 'alu');
        g.cyl(x + 0.12, y, zh + 0.38, 0.09, 0.08, 'alu');
        palm(g, x + 0.25, y, zh + 0.19, 0.35);
        const zb = zh + 0.38;
        const zfx = zfc != null ? zfc : zb + 0.08 + reach;
        // Four arms on current-carrying rotary joints: risen to grip the counter contact when
        // closed, folded down onto the housing when open (their knees out along the bay)
        const zc = zfx - 0.08, H = Math.max(0.6, zc - zb), zm = zb + H / 2, w = Math.min(0.6, Math.max(0.25, H / 6));
        const La = Math.hypot(w, H / 2);
        moving(g, open, { k: 'scale', p: [x, y, zb], s: [Math.min(La * 0.9, 1.6) / w, 1, 0.35 / H] }, q => {
          for (const sy of [-0.07, 0.07]) for (const s of [-1, 1]) q.tube([[x, y + sy, zb + 0.05], [x + s * w, y + sy, zm], [x, y + sy, zc - 0.05]], 0.035, 'alu');
          for (const p of [[x, zb + 0.05], [x - w, zm], [x + w, zm], [x, zc - 0.05]]) q.cylAx([p[0], y - 0.12, p[1]], [p[0], y + 0.12, p[1]], 0.045, 'alu');   // rotary joints
          q.box(x, y, zc - 0.05, 0.25, 0.25, 0.06, 'alu');
          // The contact head: parallel contact bars across the counter contact bar
          for (const s of [-1, 1]) q.cylAx([x + s * 0.06, y - 0.2, zc + 0.03], [x + s * 0.06, y + 0.2, zc + 0.03], 0.02, 'alu');
        });
        if (ctx.link) {
          // The counter contact: a horizontal bar along the bay hung from the busbar phase
          g.cylAx([x - 0.6, y, zfx], [x + 0.6, y, zfx], 0.025, 'alu');
          for (const s of [-1, 1]) g.cylAx([x + s * 0.55, y, zfx], [x + s * 0.15, y, ctx.link.z], 0.02, 'alu');
        }
        if (big) g.ring(x, y, zh + 0.45, 0.3, 0.035);
        // The motor mechanism on the pedestal, a drive rod across to the rotating insulator
        mechBox(g, x, y + rc + 0.22, zf0p - 0.05, false, y + rc);
        rod(g, [x, y + rc + 0.22, zf0p - 0.05], [x - 0.45, y + rc + 0.22, zf0p - 0.05], 0.025);
        rod(g, [x - 0.45, y + rc + 0.22, zf0p - 0.05], [x - 0.45, y, zf0p - 0.05], 0.025);
        term.push({ a: [x, y, zfx + 0.35], b: [x + 0.6, y, zh + 0.19] });
        ctx.live.push({ k, lowZ: zh, insBase: zi2, halfW: 0.35, reach: 0.5 });
      });
      return { prims: g.p, term };
    }

    const cols = P.variant === 'db' ? [-A / 2, 0, A / 2] : [-A / 2, A / 2];
    const rotating = P.variant === 'cb' ? cols : P.variant === 'db' ? [0] : [-A / 2 + 0.45];
    const esSides = P.es === 'both' ? [-1, 1] : P.es === 'a' ? [-1] : P.es === 'b' ? [1] : [];
    const G = ES_G(c.Um), hinge = s => s * (A / 2 + G);
    const xL = -(A / 2 + (esSides.includes(-1) ? G + 0.1 : 0.25)), xR = A / 2 + (esSides.includes(1) ? G + 0.1 : 0.25);
    const yo = ri.r + 0.14;                              // the earthing blade lies this far off the column line
    const xd = P.variant === 'db' ? 0 : rotating[0];     // the column the mechanism drives
    const sup = indiv ? null : support(g, ctx, P, [-A / 2, A / 2], zf0);
    const zt = zi + C, zh = zt + 0.12, zb = zh + 0.06 + rb;
    const Lb = Math.min(C + bh - 0.22, A + 0.3);         // earthing blade length
    ctx.ph.forEach((y, k) => {
      let rcol = 0;
      if (indiv) for (const x of [-A / 2, A / 2]) rcol = pedestal(g, x, y, zf0, style, colR(zf0, c));
      g.box((xL + xR) / 2, y, zf0, xR - xL, 0.24, fh, 'galv');                                  // base frame (a channel)
      for (const x of cols) {
        const turns = rotating.includes(x);
        g.cyl(x, y, zf1, turns ? 0.16 : 0.13, bh, 'galv');                                      // bearing housing
        column(g, x, y, zi, C, ri, P.mat);
        g.cyl(x, y, zt, 0.13, 0.12, 'alu');                                                      // head casting
        if (big) g.ring(x, y, zb, 0.3, 0.035);
      }
      let reach = A / 2 + 0.1;
      if (P.variant === 'db') {
        // The blade on the centre column, its contacts at both ends entering jaws on the outer columns
        // The centre column turns the blade and its head a quarter, across the bay, to open
        const Lr = A / 2 - 0.1;
        moving(g, open, { k: 'rot', p: [0, y, zb], a: UP, ang: QUARTER }, q => {
          q.box(0, y, zh, 0.36, 0.2, 0.12, 'alu');
          q.tube([[-A / 2 + 0.1, y, zb], [A / 2 - 0.1, y, zb]], rb, 'alu');
        });
        for (const s of [-1, 1]) {
          g.box(s * A / 2, y, zh, 0.26, 0.22, 0.12 + rb * 2, 'alu');
          g.cylAx([s * (A / 2 - 0.08), y, zb], [s * (A / 2 - 0.2), y, zb], rb * 1.5, 'alu');
        }
        if (hv) g.ring(0, y, zb, 0.28, 0.035);
        for (const s of [-1, 1]) sweep(g, arc(0, y, zb, Lr, s > 0 ? 0 : Math.PI, s > 0 ? Math.PI / 2 : 3 * Math.PI / 2));
        reach = A / 2 + 0.05;
      } else if (P.variant === 'vb') {
        // Operating insulator beside the hinge column, its crank to the hinge gearbox
        const xo = rotating[0], Lv = A - 0.12;
        g.cyl(xo, y, zf1, 0.14, bh, 'galv');
        // The rotating insulator is rated as the supports: the same post, full phase to earth at its top
        column(g, xo, y, zi, C, ri, P.mat);
        rod(g, [xo, y, zi + C], [-A / 2, y, zh + 0.1], 0.03);
        g.box(-A / 2 - 0.05, y, zh - 0.05, 0.42, 0.28, 0.3, 'alu');                 // hinge gearbox
        // The blade lifts on its hinge to stand upright when open
        moving(g, open, { k: 'rot', p: [-A / 2 + 0.1, y, zb], a: [0, -1, 0], ang: QUARTER }, q => q.tube([[-A / 2 + 0.1, y, zb], [A / 2 - 0.02, y, zb]], rb, 'alu'));
        g.box(A / 2, y, zh, 0.24, 0.24, 0.12 + rb * 2, 'alu');                        // jaw
        g.cylAx([-A / 2 + 0.1, y + 0.1, zh - 0.1], [-A / 2 + A * 0.3, y + 0.1, zb - 0.05], 0.035, 'galv');   // balance spring
        g.cylAx([-A / 2 - 0.3, y, zb], [-A / 2 - 0.3, y, zb - 0.35], 0.07, 'galv');  // counterweight
        const pts = [];
        for (let i = 0; i <= 9; i++) { const a = Math.PI / 2 * i / 9; pts.push([-A / 2 + 0.1 + (Lv - 0.1) * Math.cos(a), y, zb + (Lv - 0.1) * Math.sin(a)]); }
        sweep(g, pts);
        reach = 0.25;
      } else {
        // Crossed coupling rod between the two rotary pedestals' levers, under the frame: it turns
        // the columns opposite ways
        rod(g, [-A / 2 + 0.2, y - 0.16, zf0 + fh / 2], [A / 2 - 0.2, y + 0.16, zf0 + fh / 2], 0.02);
        // Open: the arms turn 90 degrees opposite ways and end parallel, at right angles to the
        // frame on the same side of the pole, each sweeping a quarter circle. Each column turns its
        // head and arm: the male rod on the left arm, the finger contact (and its corona ring) on
        // the right one
        const Lr = A / 2 - 0.09;
        for (const s of [-1, 1]) {
          moving(g, open, { k: 'rot', p: [s * A / 2, y, zb], a: UP, ang: -s * QUARTER }, q => {
            q.box(s * A / 2, y, zh, 0.3, 0.18, 0.1, 'alu');
            q.tube([[s * A / 2, y, zb], [s * 0.09, y, zb]], rb, 'alu');
            if (s < 0) q.cylAx([-0.09, y, zb], [0.05, y, zb], rb * 0.55, 'alu');
            else {
              q.cylAx([0.2, y, zb], [0.06, y, zb], rb * 1.6, 'alu');
              if (hv) q.ring(0.04, y, zb, 0.28, 0.035);
            }
          });
        }
        sweep(g, arc(-A / 2, y, zb, Lr, 0, Math.PI / 2));
        sweep(g, arc(A / 2, y, zb, Lr, Math.PI, Math.PI / 2));
      }
      for (const s of [-1, 1]) {
        palm(g, s * (A / 2 + 0.08), y, zt + 0.04, s * 0.26);                                  // terminal pad
        g.tube([[s * (A / 2 + 0.1), y, zt + 0.04], [s * (A / 2 + 0.02), y, zh + 0.05]], 0.018, 'alu');   // flexible connector to the head
      }
      // Integral earthing switches: one per side, on opposite sides of the frame
      for (const s of esSides) earthBlade(g, { xh: hinge(s), s, y, yc: y + s * yo, zf1, zt, xs: s * (A / 2 + 0.1), Lb });
      term.push({ a: [-(A / 2 + 0.34), y, zt + 0.04], b: [A / 2 + 0.34, y, zt + 0.04] });
      ctx.live.push({ k, lowZ: zt, insBase: zi, halfW: big ? 0.34 : 0.15, reach, top: P.variant === 'vb' ? zb + A : zb + (big ? 0.04 : 0) });
      // On individual supports each pole has its own mechanisms
      if (indiv) {
        const xm = -A / 2;
        mechBox(g, xm, y + rcol + 0.22, zf0 - 0.08, false, y + rcol);
        rod(g, [xm, y + rcol + 0.22, zf0 - 0.08], [xm, y + 0.16, zf0 - 0.08], 0.025);
        rod(g, [xm, y + 0.16, zf0 - 0.08], [xd, y + 0.16, zf0 - 0.08], 0.025);
        for (const s of esSides) {
          const ym = y - rcol - 0.2;
          mechBox(g, s * A / 2, ym, zf0 - 0.08, true, y - rcol);
          rod(g, [s * A / 2, ym, zf0 - 0.08], [hinge(s), ym, zf0 - 0.08], 0.02);
          rod(g, [hinge(s), ym, zf0 - 0.08], [hinge(s), ym, zf1 + 0.06], 0.02);
          rod(g, [hinge(s), ym, zf1 + 0.06], [hinge(s), y + s * yo, zf1 + 0.06], 0.02);
        }
      }
    });
    if (sup) {
      // One motor mechanism on an end leg, its shaft up to an interpole rod under the frames
      const ym = sup.y1 + sup.w / 2 + 0.22, xm = -A / 2, xr = xd === 0 ? -0.3 : xd + 0.3;
      const zr = zf0 - sup.bd - 0.1;
      mechBox(g, xm, ym, zr, false, sup.y1 + sup.w / 2);
      rod(g, [xm, ym, zr], [xr, ym, zr], 0.025);
      rod(g, [xr, Math.min(...ctx.ph), zr], [xr, ym, zr], 0.03);
      for (const y of ctx.ph) rod(g, [xr, y, zr], [xr, y, zf0], 0.03);
      // The earthing switch drive on the other end leg, its shaft through the blade hinges
      for (const s of esSides) {
        const xe = s * A / 2, ye = sup.y0 - sup.w / 2 - 0.2;
        mechBox(g, xe, ye, zf1 + 0.06, true, sup.y0 - sup.w / 2);
        rod(g, [xe, ye, zf1 + 0.06], [hinge(s), ye, zf1 + 0.06], 0.02);
        rod(g, [hinge(s), ye, zf1 + 0.06], [hinge(s), Math.max(...ctx.ph) + yo, zf1 + 0.06], 0.025);
      }
    }
    return { prims: g.p, term };
  },
});

/* ---- Earthing switch ------------------------------------------------------------------------
   A post insulator carrying the fixed contact, and an earthing blade hinged at the end of the
   base frame that lies folded along it when open and rises to the contact to close (a line or
   busbar earthing switch). */
def({
  type: 'es', name: 'Earthing switch', short: 'Earthing switch', group: 'switch', desig: 'Q8', role: 'shunt', kind: 'bay',
  params: [STATE('es'), SUPH, { k: 'insH', label: 'Insulator height', unit: 'm', min: 0.3, max: 6, step: 0.05, def: c => r2(interp(DS_CB, c.Um)[2] / 1000), tip: 'The same station post as a disconnector at this insulation level (IEC 60273).' },
    { k: 'Ik', label: 'Short-time current', unit: 'kA', min: 5, max: 100, step: 1, def: c => c.Ik || 40 },
    { k: 'support', label: SUPPORT.label, opts: SUPPORT.opts, def: c => c.Um >= 300 ? 'individual' : 'common', tip: 'From 300 kV each pole stands on its own post (EGP OZP 420), as the disconnectors do.' }, SUPSTYLE, MAT],
  len: P => 0.9 + P.insH * 0.85,
  build(P, ctx) {
    const g = new Geo(), c = ctx.c, zi = P.supH, ri = insR(P.insH), term = [];
    const fh = r2(0.14 + 0.0002 * c.Um), bh = r2(0.1 + 0.0002 * c.Um), zf1 = zi - bh, zf0 = zf1 - fh;
    const half = (0.9 + P.insH * 0.85) / 2, Lb = Math.min(P.insH + bh - 0.22, 2 * half - 0.3);
    const xh = half - 0.1, xp = xh - 0.4, yo = ri.r + 0.14, x0 = xh - Lb - 0.1;
    const sup = support(g, ctx, P, [xp], zf0);
    const zt = zi + P.insH, hv = c.Um >= 245;
    ctx.ph.forEach((y, k) => {
      let rcol = 0;
      if (!sup) rcol = pedestal(g, xp, y, zf0, P.supStyle || 'tube', colR(zf0, c));
      g.box((x0 + xh + 0.1) / 2, y, zf0, xh + 0.1 - x0, 0.24, fh, 'galv');
      g.cyl(xp, y, zf1, 0.13, bh, 'galv');
      column(g, xp, y, zi, P.insH, ri, P.mat);
      g.cyl(xp, y, zt, 0.13, 0.12, 'alu');
      palm(g, xp - 0.05, y, zt + 0.1, -0.3);                                           // line terminal pad
      if (hv) g.ring(xp, y, zt + 0.12, 0.28, 0.035);
      earthBlade(g, { xh, s: 1, y, yc: y + yo, zf1, zt: zt + 0.1, xs: xp, Lb, closed: P.state === 'closed', tag: true });
      term.push({ t: [xp, y, zt + 0.12] });
      ctx.live.push({ k, lowZ: zt - 0.1, insBase: zi, halfW: Math.max(0.15, yo + 0.05) });
      if (!sup) {
        mechBox(g, xp, y - rcol - 0.2, zf0 - 0.05, true, y - rcol);
        rod(g, [xp, y - rcol - 0.2, zf0 - 0.05], [xh, y - rcol - 0.2, zf0 - 0.05], 0.02);
        rod(g, [xh, y - rcol - 0.2, zf0 - 0.05], [xh, y - rcol - 0.2, zf1 + 0.06], 0.02);
        rod(g, [xh, y - rcol - 0.2, zf1 + 0.06], [xh, y + yo, zf1 + 0.06], 0.02);
      }
    });
    if (sup) {
      // One drive on the end leg and a shaft through the hinges of all three poles
      const ye = sup.y1 + sup.w / 2 + 0.2;
      mechBox(g, xp, ye, zf1 + 0.06, true, sup.y1 + sup.w / 2);
      rod(g, [xp, ye, zf1 + 0.06], [xh, ye, zf1 + 0.06], 0.02);
      rod(g, [xh, Math.min(...ctx.ph) + yo, zf1 + 0.06], [xh, ye, zf1 + 0.06], 0.025);
    }
    return { prims: g.p, term };
  },
});
