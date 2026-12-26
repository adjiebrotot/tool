/* Disconnectors and earthing switches (IEC 62271-102), drawn as the makers' outline drawings
   show them: a galvanised base frame on the support, the insulator columns on bearing housings
   in it, the current path on top, and the operating mechanisms in cabinets about 1.2 m up.

   Centre break: two columns turn, each carries an aluminium tube arm; the arms meet in the
   middle, a copper contact piece on one lying between two rows of spring-loaded fingers on the
   other. A crossed tie rod between the two base bearings makes the columns turn opposite ways, so
   the arms open together through 90 degrees and end parallel, at right angles to the base frame on
   the same side of the pole (Hapam SGF, Coelme CBD, Hitachi Energy GW55). While they turn the
   contact piece moves sideways out of the fingers, so nothing may stand beside it.
   Double break: the centre column turns one blade with a contact at each end; the fixed contacts
   on the outer columns stand outside the circle the ends sweep, their fingers above and below
   the blade. Vertical break: the blade is hinged on a tray that bridges the hinge column and the
   operating insulator beside it, whose crank and link lift the blade upright against a balance
   spring; its contact end lies between fingers either side, open at the top. Pantograph: two lower
   arms on shafts on the gearbox, geared together by toothed sectors, two upper arms pinned to
   them at the knees that cross at a pin near the top and end in the contact strips. Every arm
   turns back as far as the one below it turns (seq in geo.js), so the scissor rises and falls
   straight; its strips close on a copper tube hung in loops from the busbar, and opening they
   part first and then the arms fold nearly flat. Its pedestal is set so the busbar falls inside
   the arms' reach (made from 72.5 kV). Knee type: a level arm of two halves joined by a knee. The
   lower half stands up on its hinge and the other folds down beside it, both in the plane of the
   insulators, so the jaw at its end draws straight back off the fixed contact and the switch rises
   by about six tenths of its arm (Hapam VKSBIII, Coelme OH, GE Vernova SPO).

   An integral earthing switch lies folded along the base frame, beside the column line, and
   rises to a fixed contact under the terminal it earths.

   Each switch stands in its normal state (its 'state' parameter, the same the single line
   diagram draws): its blades are solid in that position in the plan, the elevations and the 3D
   model, and dashed in the other, with the path they sweep (ISO 128-20 for the alternate
   position). A disconnector is normally closed, an earthing switch normally open.

   Each component is in a file of its own (disconnector.js, earthing-switch.js); this file
   holds the pieces they share. */

import { Detail, bolt, bolts, boltCircle, gland, flangeDetail, placard } from './detail.js';
import { movePrim, cross } from '../geo.js';
import { rrect, circle, strip, U, pad } from './shapes.js';
import { Geo, insR, def, r2, interp, DS_CB, DS_DB, legR, pedestal, support, cabinet, SUPPORT, SUPSTYLE, SUPH, MAT, STATE } from './common.js';

/* ---- Shared pieces ---------------------------------------------------------------------- */
export { palm } from './common.js';
/* An operating mechanism on its support: a cabinet whose middle is about 1.2 m up (motor
   operated; small for a manual earthing switch drive), bolted to the support leg whose face is
   at yLeg by two channel brackets, and a vertical drive shaft from its top to zTop. */
export function mechBox(g, x, y, zTop, small, yLeg, es) {
  const w = small ? 0.38 : 0.5, d = small ? 0.28 : 0.34, h = small ? 0.5 : 0.72, z = 1.2 - h / 2;
  cabinet(g, x, y, z, w, d, h);
  if (yLeg != null) {
    const s = Math.sign(y - yLeg) || 1, yb = y - s * d / 2, L = Math.abs(yb - yLeg) + 0.08;
    for (const zz of [z + 0.08, z + h - 0.14]) g.box(x, (yb + yLeg) / 2, zz, 0.06, L, 0.06, 'galv');
    /* On the face away from the leg (the door, 27 mm proud, when that is the -y face): the
       operating label with the bay, what the switch is and its tag, and on a main mechanism the
       maker's rating plate under it, clear of the door handle. A drive of an earthing switch
       carries its label beside the position indicator (earthing-switch.js cabinetFace); es says
       which side's earthing switch a disconnector's own drive works ('a' busbar, 'b' line). */
    const n = [0, s, 0], yf = y + s * (d / 2 + (s < 0 ? 0.028 : 0.001));
    if (small) placard(g, [x + 0.065, yf, z + h * 0.88], n, 0.225, 0.075, 'label', es ? { es } : {});
    else {
      placard(g, [x, yf, z + h - 0.09], n, 0.3, 0.1, 'label');
      placard(g, [x - 0.06, yf, z + h * 0.66], n, 0.14, 0.1, 'np');
    }
  }
  if (zTop > z + h + 0.2) {
    g.cyl(x, y, z + h + 0.04, 0.035, 0.08, 'galv');
    g.cyl(x, y, z + h + 0.12, 0.022, zTop - (z + h + 0.12), 'galv');
  }
  return { z, h, w, d };
}
// A horizontal or vertical operating rod (an interpole coupling, a drive link, a shaft).
export function rod(g, p, q, r = 0.022) { g.cylAx(p, q, r, 'galv'); }
// The radius of a pole's own support column of height h.
export const colR = (h, c) => Math.max(legR(h), 0.1 + 0.00028 * c.Um);
/* A post insulator column from z0 up by h: one unit to about 2 m, two stacked units to about
   3.9 m, three above, each with its cast flange top and bottom. */
export function column(g, x, y, z0, h, ri, mat) {
  const n = h > 3.9 ? 3 : h > 1.95 ? 2 : 1, u = h / n, rf = ri.rc * 1.7 + 0.03;
  for (let i = 0; i < n; i++) g.ins(x, y, z0 + i * u + 0.04, u - 0.08, ri.r, ri.rc, mat);
  for (let i = 0; i <= n; i++) {
    const z = z0 + i * u - (i === 0 ? 0 : 0.04), h = i === 0 || i === n ? 0.04 : 0.08;
    g.cyl(x, y, z, rf, h, 'galv');
    flangeDetail(g, x, y, z, rf, h);
  }
}
// Points on an arc of radius r about (cx, cy) at height z, from angle a0 to a1 (radians).
export function arc(cx, cy, z, r, a0, a1, n = 9) {
  const out = [];
  for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; out.push([cx + r * Math.cos(a), cy + r * Math.sin(a), z]); }
  return out;
}
// Drawing-only helper: the path a blade tip sweeps (thin line).
export function sweep(g, pts) { g.tube(pts, 0.008, 'sym').only2d = 1; }
// A blade in its normal position (solid, and in 3D) and its other position (dashed, drawings only)
/* The parts that move when the switch operates: draw(sub) draws them closed, mv says how they go
   to open (movePrim, geo.js), and they are placed in the pose open says. Each carries mv and the
   pose it stands in, so the 3D view can swing it from one pose to the other; their tubes are drawn
   again dashed in the other pose, for the drawings. tag false leaves mv off (a part that does not
   move with this switch, such as a disconnector's own earthing blade). */
export function moving(g, open, mv, draw, tag = true) {
  const sub = new Geo(), at = open ? 1 : 0;
  draw(sub);
  for (const q of sub.p) {
    const n = movePrim(q, mv, 0, at);
    if (tag) n.mv = Object.assign({ at }, mv);
    g.p.push(n);
    if (q.k === 'tube') { const alt = movePrim(q, mv, 0, 1 - at); alt.only2d = 1; alt.hid = 1; g.p.push(alt); }
  }
}
export const UP = [0, 0, 1], QUARTER = Math.PI / 2;
// A ring's points closed on themselves half way along a side, where the tube's two ends meet flush
export const loopOf = pts => { const m = pts[0].map((v, i) => (v + pts[pts.length - 1][i]) / 2); return [m, ...pts, m]; };
/* A corona shield ring whose axis is not vertical (round an arm or a contact), drawn as a closed
   tube so that it turns with the part it is on. */
export function ringAx(g, c, a, R, r, m = 'alu') {
  const u = Math.abs(a[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1];
  const v = [a[1] * u[2] - a[2] * u[1], a[2] * u[0] - a[0] * u[2], a[0] * u[1] - a[1] * u[0]];
  const pts = [];
  for (let i = 0; i < 24; i++) { const t = 2 * Math.PI * i / 24; pts.push([0, 1, 2].map(j => c[j] + R * (u[j] * Math.cos(t) + v[j] * Math.sin(t)))); }
  return g.tube(loopOf(pts), r, m);
}
/* A pantograph's arms have a fixed length: the closed scissor, gearbox to contact, by Um (m),
   from the makers' overall heights less the insulator (Hitachi Energy GW54, Hapam GSSB, SERW
   1SPJ, ZWAE TFP: about 2.3 m at 145 kV, 3.45 m at 245 kV, 4.5 m at 420 kV). */
export const PG_REACH = [[72.5, 1.8], [145, 2.3], [245, 3.45], [420, 4.5], [550, 5.2]];
/* How far an integral earthing switch's hinge stands out past the outer column (m), by Um (EGP
   SGF row G: 300 mm to 90 kV, 450 mm to 300 kV, 940 mm at 420 kV, 1100 mm at 550 kV). */
export const ES_G = Um => Um <= 90 ? 0.3 : Um <= 300 ? 0.45 : Um <= 420 ? 0.94 : 1.1;

/* A finger contact. The two rows of copper fingers press on what lies between them from either
   side, each finger on its own spring, so the current shares itself among them and the more current
   there is the more fingers. O the contact point, e the way to the block that holds them, s the way
   they are stacked; n = s x e the way they press. o: nf a side, gap (half what they hold), Lr (the
   contact point to the block), hold (the block's length), mouth ([[x, half opening], ...] beyond the
   contact point, against e), xb (how far back the spring bar stands), pitch, block (its material). */
export function jaw(q, O, e, s, o) {
  const n = cross(s, e), { nf, gap, Lr, hold, mouth, xb = Lr * 0.42, pitch = 0.026, t = 0.006, block = 'alu', springs = true } = o, hs = nf * pitch, d = new Detail(q);
  const at = (x, y, z) => O.map((v, i) => v + e[i] * x + n[i] * y + s[i] * z);
  const slab = (x0, x1, y0, y1, z0, z1, m) => d.ext(at((x0 + x1) / 2, (y0 + y1) / 2, z0), s, z1 - z0, rrect(x1 - x0, y1 - y0, 0), m, { u: e });
  const path = [[Lr + hold * 0.85, gap + t / 2], [0, gap + t / 2], ...mouth.map(([x, w]) => [-x, w + t / 2])];
  slab(Lr, Lr + hold, -gap, gap, -hs / 2 - 0.01, hs / 2 + 0.01, block);
  for (const sd of [-1, 1]) {
    const F = strip(path.map(([x, y]) => [x, sd * y]), t), y1 = gap + t;
    for (let i = 0; i < nf; i++) d.ext(at(0, 0, (i - nf / 2 + 0.08) * pitch), s, pitch * 0.84, F, 'cu', { u: e });
    // The clamp plate over their roots, its bolts through the block
    const [p0, p1] = [y1, y1 + 0.006].map(v => sd * v), rows = Math.max(1, Math.round(hs / 0.06)), N = n.map(v => v * sd);
    slab(Lr + hold * 0.12, Lr + hold * 0.88, Math.min(p0, p1), Math.max(p0, p1), -hs / 2, hs / 2, 'steel');
    d.bolts(Array.from({ length: rows }, (_, i) => at(Lr + hold / 2, p1, hs * ((i + 0.5) / rows - 0.5))), N, 0.01);
    if (!springs) continue;
    // A spring on each finger, held down by a bar on two studs
    d.bolts(Array.from({ length: nf }, (_, i) => at(xb, sd * y1, (i - (nf - 1) / 2) * pitch)), N, 0.0085, 'steel');
    slab(xb - 0.009, xb + 0.009, Math.min(sd * (y1 + 0.0102), sd * (y1 + 0.0162)), Math.max(sd * (y1 + 0.0102), sd * (y1 + 0.0162)), -hs / 2 - 0.012, hs / 2 + 0.012, 'steel');
  }
  if (springs) for (const z of [-hs / 2 - 0.006, hs / 2 + 0.006]) d.cylAx(at(xb, -gap - t - 0.022, z), at(xb, gap + t + 0.022, z), 0.0045, 'steelw');
}
/* An earthing blade on the base frame: hinged on a bracket at x = xh, lying folded along the
   frame toward -s (inward) at height zr when open, and standing vertical at xh to its fixed
   contact under the live part at height zt when closed. y is the pole line, yc the blade line
   (off to one side of the columns), xs the x of the riser the contact hangs from, under the
   terminal pad (its underside zpad); closed draws it standing in the contact, the folded position
   dashed. The blade (a tube, radius r) carries six contact fingers that slide onto a copper bar
   as it comes upright, up to a stop; a spring in a barrel on its shaft balances its weight. Over
   40 kA (heavy) the bar is 31 mm thick, not 16, with a hood over the contact, and there are two
   braids to the frame, not one (Hapam TEC). rest: how far in from the hinge the folded blade's rest
   stands, where that is not 0.22 m from its end. */
export function earthBlade(g, o) {
  const { xh, s, y, yc, zf1, zt, xs, closed, heavy, zpad } = o, zr = o.zr || zf1 + 0.16, rE = o.r || 0.026, only2 = q => { q.only2d = true; return q; };
  // The tip stops clear under the bracket its contact hangs from
  const Lb = Math.min(o.Lb, zt - 0.16 - zr), zc = zr + Lb, gap = heavy ? 0.0155 : 0.008;
  const sy = Math.sign(yc - y) || 1, d = new Detail(g);
  g.box(xh, (y + yc) / 2, zf1 - 0.08, 0.16, Math.abs(yc - y) + 0.12, 0.1, 'galv');            // bracket off the frame
  // The hinge: a block under the blade, two cheeks either side of its collar and the shaft through them
  g.box(xh, yc, zf1, 0.18, 0.14, zr - 0.051 - zf1, 'galv');
  for (const side of [-1, 1]) g.box(xh, yc + side * 0.055, zf1, 0.16, 0.02, zr + 0.06 - zf1, 'galv');
  g.cylAx([xh, yc - 0.075, zr], [xh, yc + 0.075, zr], 0.05, 'alu').pin = 1;                     // hinge shaft
  d.cylAx([xh, yc - sy * 0.075, zr], [xh, yc - sy * 0.16, zr], 0.042, 'galv');                  // balance spring in its barrel
  bolts(g, [[xh, yc - sy * 0.16, zr]], [0, -sy, 0], 0.024);
  bolts(g, [[xh, yc + sy * 0.075, zr]], [0, sy, 0], 0.024);
  // The rest, a cradle that holds the folded blade (a short one by its contact block), on an arm off
  // the side of the frame
  const short = Lb < 0.38, xr = xh - s * (o.rest || Math.max(0.16, Lb - 0.22)), za = zf1 - 0.045, hw = short ? gap + 0.03 : rE + 0.005, zc0 = zr - (short ? 0.049 : rE + 0.001);
  only2(g.box(xr, yc, zf1 + 0.03, 0.06, 0.1, zc0 - 0.003 - zf1 - 0.03, 'galv'));
  d.box(xr, (y + yc) / 2 + sy * 0.06, za, 0.05, Math.abs(yc - y) - 0.1, 0.008, 'galv');
  d.box(xr, yc, za, 0.05, 0.03, zc0 - 0.008 - za, 'galv');
  d.box(xr, yc, zc0 - 0.008, 0.06, 2 * hw + 0.02, 0.008, 'galv');
  for (const side of [-1, 1]) g.box(xr, yc + side * (hw + 0.005), zc0 - 0.008, 0.06, 0.01, 0.045, 'galv');
  // Copper braids from the hinge to the frame, clear of the shaft's bearings
  for (const e of heavy ? [s, -s] : [s]) {
    const x = xh + e * 0.084;
    g.tube([[x, yc, zr - 0.07], [x + e * 0.012, (y + yc) / 2 + sy * 0.05, zr - 0.05], [x, y + sy * 0.09, zf1 + 0.012]], 0.014, 'cu');
  }
  // The fixed contact: a riser from the terminal pad, a bracket out to the blade's line and the bar
  // under it that the blade's fingers slide onto
  const x0 = xs - s * 0.025, Lh = Math.abs(xh - x0) + 0.05;
  // The arm: across to the blade's own line behind the terminal, then out along it, so the lead that
  // leaves the terminal has the way in front of it
  g.box(x0 + s * Lh / 2, yc, zt - 0.1, Lh, 0.1, 0.03, 'alu');
  if (zpad) { g.box(xs, y, zt - 0.07, 0.03, 0.08, zpad - zt + 0.07, 'alu'); bolts(g, [-0.022, 0.022].map(v => [xs + s * 0.04, y + v, zt - 0.07]), [0, 0, 1], 0.01); }
  g.box(xs + s * 0.012, (y + yc) / 2, zt - 0.1, 0.1, Math.abs(yc - y) + 0.1, 0.03, 'alu');
  only2(g.box(xh, yc, zc + 0.04, 0.1, 0.1, Math.max(0.04, zt - 0.10 - zc), 'alu'));
  const O = [xh, yc, zc - 0.035], zb = zc - 0.07, zh = zt - 0.1;                                // where the fingers press; the bar's foot
  d.ext([xh, yc - gap, zb], [0, 1, 0], 2 * gap, [[-0.028, 0], [0.028, 0], [0.042, 0.03], [0.042, zh - zb], [-0.042, zh - zb], [-0.042, 0.03]], 'cu', { u: [-1, 0, 0] });
  d.box(xh, yc, zh - 0.012, 0.09, 0.07, 0.012, 'cu');                                           // its foot on the bracket
  d.box(xh + s * 0.048, yc, zc - 0.075, 0.008, 0.05, zh - zc + 0.075, 'alu');                   // the stop
  if (heavy) d.ext([xh - 0.06, yc, zc + 0.012], [1, 0, 0], 0.12, strip([[-gap - 0.05, -0.034], [-gap - 0.03, 0.012], [gap + 0.03, 0.012], [gap + 0.05, -0.034]], 0.004), 'alu', { u: [0, 1, 0] });
  // The blade, folded along the frame (open) or standing in the contact (closed), and the path the tip sweeps
  moving(g, !closed, { k: 'rot', p: [xh, yc, zr], a: [0, -s, 0], ang: QUARTER }, q => {
    q.tube([[xh, yc, zr], [xh, yc, zc - 0.115]], rE, 'alu');
    new Detail(q).cyl(xh, yc, zr, Math.min(0.0435, rE + 0.012), 0.12, 'galv');                                     // the clamp on the shaft
    jaw(q, O, [0, 0, -1], [1, 0, 0], { nf: 3, gap, Lr: 0.045, hold: 0.055, mouth: [[0.018, gap], [0.035, gap + 0.008]], pitch: 0.024, springs: false });
  }, !!o.tag);
  const pts = [];
  for (let i = 0; i <= 8; i++) { const a = Math.PI / 2 * i / 8; pts.push([xh - s * Lb * Math.cos(a), yc, zr + Lb * Math.sin(a)]); }
  sweep(g, pts);
}

/* ---- What the disconnector and the earthing switch are both built with ------------------------- */
// A shape the arrangement drawings keep plain, its real form drawn beside it in 3D only
export const flat = q => { q.only2d = true; return q; };
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
/* The least radius of an aluminium blade tube for a short-time current (kA) over tk seconds: 88 A/mm2
   for a second takes aluminium from 70 to 200 degrees, by its heat capacity; the wall is a quarter of
   the radius. */
export const hotR = (Ik, tk = 1) => Math.sqrt(Ik * 1000 * Math.sqrt(tk || 1) / 88 / 1.374) / 1000;
/* The girth of the post insulators against what they have at the class's usual short-time current.
   The head carries the pull of the conductors and the force of the short-circuit peak (2.5 Ik) over
   the length l that hangs on it, a the phase spacing; a solid core's strength goes with the cube of
   its radius. */
const PULL = [[72.5, 400], [123, 500], [170, 600], [245, 800], [300, 1000], [420, 1600]];   // N, along the bay
export function girth(c, Ik, l) {
  const F = I => interp(PULL, c.Um)[0] + 0.173 * (2.5 * I) ** 2 * l / c.p;
  return clamp(Math.cbrt(F(Ik) / F(c.Ik || 40)), 0.8, 1.35);
}
/* The mechanism's own fittings, on its cabinet (mechBox's): the output coupling under the drive
   shaft, the down-pipe with a universal joint at either end (they take up what the cabinet stands
   out of line), a pointer on it that says open or closed, the socket for the hand crank on the side
   with its padlockable shutter, the crank in its clips below, the position indicator window and
   the control cables in their conduit (Acrastyle, Siemens Energy 3DV8, Hapam: manual or motor
   operation, padlock, auxiliary switches). zb is the underside of the shaft's top bearing; turn -1
   where the shaft opens the other way round. */
export function mechFittings(g, x, y, m, zb, open, turn = 1) {
  const d = new Detail(g), zt = m.z + m.h + 0.04, xs = x + m.w / 2;
  d.cyl(x, y, zt + 0.075, 0.045, 0.03, 'galv');                                                  // shaft coupling
  boltCircle(g, [x, y, zt + 0.105], 0.032, 4, UP, 0.007);
  const z0 = zt + 0.2, z1 = zb - 0.12;
  if (z1 - z0 > 0.2) {
    d.cyl(x, y, z0, 0.03, z1 - z0, 'galv');                                                      // down-pipe
    // A universal joint: a fork on the pipe and one on the shaft, crossed on a spider
    for (const [z, up] of [[z0, -1], [z1, 1]]) {
      const zc = z + up * 0.035;
      d.ext([x, y - 0.014, zc - up * 0.05], [0, 1, 0], 0.028, rrect(0.07, 0.07, 0.012), 'galv', { u: [1, 0, 0] });
      d.cylAx([x - 0.045, y, zc], [x + 0.045, y, zc], 0.011, 'steelw');
      d.cylAx([x, y - 0.045, zc], [x, y + 0.045, zc], 0.011, 'steelw');
    }
  }
  // The pointer, turning with the shaft over its two marks
  d.box(x, y, zt + 0.001, 0.2, 0.2, 0.003, 'steelw');
  moving(g, open, { k: 'rot', p: [x, y, zt], a: UP, ang: turn * QUARTER }, q => { new Detail(q).ext([x, y, zt + 0.106], UP, 0.005, [[0.03, -0.016], [0.1, -0.004], [0.1, 0.004], [0.03, 0.016]], 'warn', { u: [0, -1, 0] }); });
  const zc = m.z + m.h * 0.62;
  d.cylAx([xs, y, zc], [xs + 0.035, y, zc], 0.03, 'steelw');                                    // hand crank socket
  d.box(xs + 0.006, y, zc - 0.1, 0.012, 0.07, 0.05, 'steelw');                                  // its shutter, padlocked
  d.cylAx([xs + 0.012, y, zc - 0.086], [xs + 0.04, y, zc - 0.086], 0.012, 'brass');
  d.box(xs + 0.004, y, m.z + m.h * 0.82, 0.008, 0.09, 0.05, 'sign');                            // position indicator
  // The crank, hung in two clips on the cabinet's side
  const yk = y + 0.115, xk = xs + 0.022;
  d.tube([[xk, yk, zc + 0.1], [xk, yk, zc - 0.22], [xk + 0.09, yk, zc - 0.22], [xk + 0.09, yk, zc - 0.34]], 0.009, 'steelw');
  for (const z of [zc + 0.03, zc - 0.17]) d.box(xs + 0.013, yk, z, 0.026, 0.034, 0.016, 'galv');
  const xg = x - m.w * 0.25;
  gland(g, xg, y, m.z, 0.016);
  d.cyl(xg, y, 0, 0.022, m.z - 0.03, 'galv');
}
/* The main to earth interlock's trapped key (Castell, Fortress; makers fit it beside the
   mechanical and electrical interlocks): a lock on the main mechanism and one on each earthing
   switch drive. The key is held in the main lock while the main blades are closed; once they are
   open it can be turned out and carried to an earthing drive, whose lock then holds it while the
   earthing blades are closed. keyed says whether the key is in this lock. */
export function keyLock(g, x, y, m, keyed) {
  const d = new Detail(g), xs = x + m.w / 2, zk = m.z + m.h * 0.25;          // under the crank socket's padlock
  d.box(xs + 0.004, y, zk - 0.05, 0.008, 0.075, 0.1, 'steelw');                                 // its mounting plate
  d.cylAx([xs + 0.008, y, zk], [xs + 0.036, y, zk], 0.017, 'brass');                            // lock barrel
  if (keyed) {
    d.cylAx([xs + 0.036, y, zk], [xs + 0.056, y, zk], 0.004, 'steelw');                         // the key's shank
    d.box(xs + 0.062, y, zk - 0.012, 0.012, 0.032, 0.024, 'brass');                             // its bow, stamped with its number
  }
}
export const CH = { w: 0.24, t: 0.012 };   // the base frame's width and its seat plates' thickness (m)
/* The base frame: two rolled channels back to back from x0 to x1 on the support at the feet xf,
   tied by end plates, and on them a seat plate under each bearing (from a to b in seats). The
   height is the drawings' frame's: fh from zf0. hw half its width; big feet take 8 bolts, others 4. */
export function frame(g, y, x0, x1, zf0, fh, xf, seats, c, hw = CH.w / 2) {
  const d = new Detail(g), zf1 = zf0 + fh, h = fh - CH.t, S = U(h, 0.025 + 0.25 * h, 0.0075, 0.011);
  flat(g.box((x0 + x1) / 2, y, zf1 - CH.t, x1 - x0, 2 * hw, CH.t, 'galv'));
  for (const s of [-1, 1]) {
    flat(g.box((x0 + x1) / 2, y + s * (hw - CH.t / 2), zf0, x1 - x0, CH.t, fh - CH.t, 'galv'));
    d.ext([x0, y + s * hw, zf0 + h / 2], [1, 0, 0], x1 - x0, S, 'galv', { u: [0, -s, 0] });
  }
  for (const [x, s] of [[x0, 1], [x1, -1]]) d.box(x + s * 0.005, y, zf0 + 0.012, 0.01, 2 * hw - 0.016, h - 0.024, 'galv');
  const at = [];
  for (const [a, b] of seats) {
    d.box((a + b) / 2, y, zf1 - CH.t, b - a, 2 * hw, CH.t, 'galv');
    for (const x of [a + 0.025, b - 0.025]) for (const s of [-1, 1]) at.push([x, y + s * (hw - 0.03), zf1]);
  }
  bolts(g, at, UP, 0.011);
  const e = c.Um >= 245 ? 0.135 : 0.075, n = c.Um >= 245 ? [-1, -0.33, 0.33, 1] : [-1, 1], fb = [];
  for (const x of xf) {
    d.box(x, y, zf0, 2 * e + 0.06, 2 * hw + 0.12, 0.012, 'galv');
    for (const i of n) for (const s of [-1, 1]) fb.push([x + i * e, y + s * (hw + 0.032), zf0 + 0.012]);
  }
  bolts(g, fb, UP, 0.015);
}
/* What a column stands on, bh high between the frame's seat and the insulator's flange (radius rp).
   A turning column: the bearing's flange, its shaft (radius neck; the levers are clamped on it) and
   the plate on its head. A fixed one: a stool. Either way the insulator stands off the plate on
   the nuts of its studs, which set it plumb and bring the contacts into line (M16 in the Hapam
   SGF; jack screws in the Southern States EV-2). */
const NUT = 0.0155;
export function seat(g, x, y, zf1, bh, rp, turns, neck, zc = zf1 + 0.08) {
  const d = new Detail(g), zp = zf1 + bh - 1.2 * NUT - 0.012;
  flat(g.cyl(x, y, zf1, turns ? 0.16 : 0.13, bh, 'galv'));
  if (turns) {
    d.cyl(x, y, zf1, neck + 0.02, 0.01, 'galv');
    d.cyl(x, y, zf1 + 0.01, neck, (zp - zc > 0.012 ? zc : zp) - zf1 - 0.01, 'galv');
    if (zp - zc > 0.012) d.cyl(x, y, zc, neck, zp - zc, 'galv', Math.min(rp - 0.045, neck + (zp - zc)));
    d.cyl(x, y, zp, rp, 0.012, 'galv');
  } else d.rev([x, y, zf1], UP, [[0, Math.max(0.12, rp * 0.9)], [0.012, Math.max(0.12, rp * 0.9)], [0.012, 0.085], [bh - 1.2 * NUT - 0.03, 0.08], [bh - 1.2 * NUT - 0.012, rp], [bh - 1.2 * NUT, rp], [bh - 1.2 * NUT, 0]], 'galv');
  boltCircle(g, [x, y, zf1 + bh - 1.2 * NUT], rp - 0.022, rp > 0.15 ? 8 : 4, UP, NUT);
}
/* A two-part clamp round a tube of radius r, drawn along it: a saddle and a cap with an ear on
   either side for its bolts. */
export function clampOf(r, wall = 0.014, ear = 0.05) {
  const R = r + wall, h = 0.014, t0 = Math.asin(h / R), half = Array.from({ length: 9 }, (_, i) => { const t = t0 + (Math.PI - 2 * t0) * i / 8; return [R * Math.cos(t), R * Math.sin(t)]; });
  return { pg: [[r + ear, -h], [r + ear, h], ...half, [-r - ear, h], [-r - ear, -h], ...half.map(([x, y]) => [-x, -y])], holes: [circle(r, 14)] };
}
export function tubeClamp(q, a, dir, len, r, n, side = [0, 1, 0]) {
  const { pg, holes } = clampOf(r), up = cross(dir, side), at = [];
  q.ext(a, dir, len, pg, 'alu', { u: side, holes });
  for (let i = 0; i < n; i++) for (const s of [-1, 1]) at.push(a.map((v, j) => v + dir[j] * len * (i + 0.5) / n + side[j] * s * (r + 0.034) + UP[j] * 0.014));
  bolts(q, at, Math.abs(up[2]) > 0.5 ? UP : up, 0.011);
}
/* The end of a blade tube pressed from round to flat: from p along dir, its half width along side
   going from r to a and the other half to b. */
export const flatEnd = (q, p, dir, len, r, side, a, b, m = 'alu') => q.ext(p, dir, len, circle(r, 14), m, { u: side, s2: [a / r, b / r] });
/* A drilled terminal pad from x, its holes centred on the terminal, dx further on, where the line's
   clamp lands. */
export function termPadAt(g, x, y, z, dx, R) {
  const s = Math.sign(dx), L = Math.abs(dx) + (R.nx - 1) * R.p / 2 + Math.max(0.018, (R.w - (R.ny - 1) * R.p) / 2);
  flat(g.box(x + s * L / 2, y, z - R.t / 2, L, R.w, R.t, 'alu'));
  const at = pad(g, [x, y, z], [s, 0, 0], UP, L, R.w, R.t, 'alu', { nx: R.nx, ny: R.ny, p: R.p });
  bolts(g, at, UP, 0.013);
  bolts(g, at.map(p => [p[0], p[1], p[2] - R.t]), [0, 0, -1], 0.013);
}
