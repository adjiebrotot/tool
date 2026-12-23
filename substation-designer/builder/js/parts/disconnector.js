/* Disconnector (ds): one component of the library, in a file of its own (library.js gathers them).
   What it shares with the other disconnectors and earthing switches is in disconnectors.js.

   Drawn after the makers' instruction books and outline tables: Hapam SGF 72.5 to 145 kV (centre
   break), Coelme CBD, TCB, SLOB and VR2D (centre, double and vertical break, pantograph), Southern
   States EV-2 (vertical break), Siemens Energy BC, EVL and DAL, GE Vernova S3CD and SX, Hitachi
   Energy GW55. What the ratings do:
   - rated current: contact fingers, 4 at 1600 A, 6 at 2500 A, 10 at 3150 A, 12 at 4000 A (Hapam SGF);
     the blade tube; the foils round a turning head; the terminal pad, 80 x 20 mm with 4 holes to
     1600 A, 100 x 20 with 4 to 2500 A, 150 x 25 with 6 to 4000 A, 200 x 30 with 12 above (Coelme TCB, CBD);
   - short-time current: no fewer fingers than one for each 12.5 kA (Hapam: 4 fingers at 50 kA); the
     strength and so the girth of the post insulators, which carry 0.173 ip2 l / a
     besides the pull of the conductors (IEC 62271-102 Table 3; the force as Schneider CT 162 gives it); the earthing blade, its braids
     (one to 40 kA, two above) and the rain hood over its contact (Hapam TEC);
   - voltage: the column spacing and insulators (makers' tables), 4 frame bolts a foot to 170 kV and 8
     above, corona rings and shields from 245 kV and a second set from 300 kV. */

import { Detail, bolts, boltCircle, stays, gland } from './detail.js';
import { def, STATE, SUPH, r2, interp, DS_CB, DS_DB, SUPPORT, SUPSTYLE, MAT, Geo, insR, pedestal, support } from './common.js';
import { rrect, circle, strip, U, gusset, pad } from './shapes.js';
import { cross } from '../geo.js';
import { PG_REACH, colR, column, moving, mechBox, rod, ES_G, UP, QUARTER, sweep, arc, earthBlade, ringAx, loopOf, jaw } from './disconnectors.js';

/* ---- Disconnector --------------------------------------------------------------------------
   Each pole: a base frame on the support, the insulator columns on bearings in it, the current
   path on top. A motor mechanism on the support turns the poles through a drive shaft and
   interpole rods. */
/* How far an open blade swings out across the phases from a pole's centre line, and the half width
   of a pole's live head, as the phase to phase check reads them (a centre or double break blade
   turns flat across the bay, a vertical break one stands up). The generator picks a variant by
   the same figures. */
export function bladeReach(P, c) {
  const reach = P.variant === 'vb' ? 0.25 : P.variant === 'db' ? P.A / 2 + 0.05 : P.A / 2 + 0.1;
  return { reach, halfW: c.Um >= 300 ? 0.34 : 0.15 };
}

// A shape the arrangement drawings keep plain, its real form drawn beside it in 3D only
const flat = q => { q.only2d = true; return q; };
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/* ---- What the ratings size ------------------------------------------------------------------ */
/* Contact fingers on each side of a contact (or in each row of it), and the terminal pad (its width
   and thickness, its holes along and across at 44.5 mm). */
const fingersOf = (Ir, Ik) => Math.min(10, Math.max(Ir <= 1600 ? 2 : Ir <= 2500 ? 3 : Ir <= 3150 ? 5 : Math.ceil(Ir / 667), Math.ceil(Ik / 25 - 1e-9)));
const padOf = Ir => { const [, w, t, nx, ny] = [[1600, 0.08, 0.02, 2, 2], [2500, 0.1, 0.02, 2, 2], [4000, 0.15, 0.025, 2, 3], [Infinity, 0.2, 0.03, 3, 4]].find(r => Ir <= r[0]); return { w, t, nx, ny, p: 0.0445 }; };
/* The blade tube: its radius goes with the square root of the current it carries, and it is never
   thinner than the short-time current for its time allows (88 A/mm2 for a second takes aluminium
   from 70 to 200 degrees, by its heat capacity; the wall a quarter of the radius). */
function bladeR(c, Ir, Ik) {
  const hot = Math.sqrt(Ik * 1000 * Math.sqrt(c.tk || 1) / 88 / 1.374) / 1000;
  return Math.min(0.1, Math.max((0.035 + 0.00008 * c.Um) * clamp(Math.sqrt(Ir / (c.Irf || 2000)), 0.8, 1.8), hot));
}
/* The girth of the post insulators against what they have at the class's usual short-time current.
   The head carries the pull of the conductors and the force of the short-circuit peak (2.5 Ik) over
   the length l that hangs on it, a the phase spacing; a solid core's strength goes with the cube of
   its radius. */
const PULL = [[72.5, 400], [123, 500], [170, 600], [245, 800], [300, 1000], [420, 1600]];   // N, along the bay
function girth(c, Ik, l) {
  const F = I => interp(PULL, c.Um)[0] + 0.173 * (2.5 * I) ** 2 * l / c.p;
  return clamp(Math.cbrt(F(Ik) / F(c.Ik || 40)), 0.8, 1.35);
}

/* ---- The drive ------------------------------------------------------------------------------
   The makers' drives: the motor mechanism turns a vertical shaft; a lever on its top drives a
   rod (with adjustable rod ends) to a lever clamped on the turning part of a column's base
   bearing, just above the base frame, and on a common support one interpole tube carries every
   pole's lever round with it. The levers are equal and turn alike, so a rod between them goes
   round without turning (a parallel linkage): it is moved as a turn about one lever's pivot and
   the same turn back about its own pin, which keeps it on both pins all the way. Stop pins on the
   base plate meet a lever at the ends of its stroke. A centre break's second column is turned the
   other way by a tie rod that crosses the frame between a lever on either column's bearing, under
   the drive lever (Hapam SGF, Coelme CBD, Siemens Energy BC); those levers do not turn alike, so its
   rod is carried by its first lever's pin and turned to look at the other's (it reaches that pin
   at either end of the stroke, and comes within a centimetre or two of it in the middle). */
const LV = { t: 0.024, w: 0.06 };   // a lever arm's thickness and width (m)
const CH = { w: 0.24, t: 0.012 };   // the base frame's width and its seat plates' thickness (m)
// A lever arm's outline: h at the shaft it is clamped on, a round eye of radius e about its pin at r
const armOutline = (h, r, w, e) => [[h, -w / 2], ...Array.from({ length: 9 }, (_, i) => { const t = -Math.PI / 2 + Math.PI * i / 8; return [r + e * Math.cos(t), e * Math.sin(t)]; }), [h, w / 2]];
/* A lever on a turning shaft at (x, y), its arm at height z reaching r out at angle a0 (closed),
   turning by ang about the vertical as the switch opens. hubR is the shaft's radius under its
   clamp; o.t the arm's thickness, o.pin the pin's height, o.stop the height the stop pins stand on
   (none without it). Gives back the pin's position (closed). */
function lever(g, open, x, y, z, r, a0, ang, hubR, o = {}) {
  const t = o.t || LV.t, u = [Math.cos(a0), Math.sin(a0)], tip = [x + u[0] * r, y + u[1] * r], R = hubR + 0.018, w = o.w || LV.w;
  moving(g, open, { k: 'rot', p: [x, y, z], a: UP, ang }, q => {
    q.cyl(x, y, z - t / 2 - (o.t ? 0 : 0.006), R, t + (o.t ? 0 : 0.012), 'galv').pin = 1;         // clamp
    flat(q.box(x + u[0] * (R + r) / 2, y + u[1] * (R + r) / 2, z - t / 2, r - R, w, t, 'galv', a0));
    q.ext([tip[0], tip[1], z - t / 2], UP, t, armOutline(hubR + 0.003, r, w, 0.028).map(([a, b]) => [a - r, b]), 'galv', { u: [u[0], u[1], 0] });   // arm
    q.cyl(tip[0], tip[1], z - t / 2, 0.02, o.pin || 0.07, 'galv').pin = 1;                        // its pin
  });
  if (o.stop != null) {
    const rho = o.rho || hubR + 0.045, d = Math.asin(Math.min(0.95, (w / 2 + 0.017) / rho)), sg = Math.sign(ang);
    for (const th of [a0 - sg * d, a0 + ang + sg * d]) g.cyl(x + rho * Math.cos(th), y + rho * Math.sin(th), o.stop, 0.016, z + t / 2 - o.stop, 'galv');
  }
  return tip;
}
/* A rod from pin p0 to pin p1 (plan, closed), its middle at height ze, with a rod-end eye on each
   pin and a turnbuckle in the middle. mv says how it moves. */
function rodLink(g, open, p0, p1, ze, mv, r = 0.016) {
  moving(g, open, mv, q => {
    for (const p of [p0, p1]) q.cyl(p[0], p[1], ze - r, 0.03, 2 * r, 'galv').pin = 1;               // rod-end eyes
    q.cylAx([p0[0], p0[1], ze], [p1[0], p1[1], ze], r, 'galv');
    turnbuckle(q, p0, p1, ze, r);
  });
}
// The rod's adjuster, a hexagon with its lock nuts, a third of the way along where a hand reaches it
function turnbuckle(q, a, b, ze, r, f = 0.34) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (L < 0.3) return;
  const e = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], m = [a[0] + e[0] * L * f, a[1] + e[1] * L * f];
  new Detail(q).cylAx([m[0] - e[0] * 0.07, m[1] - e[1] * 0.07, ze], [m[0] + e[0] * 0.07, m[1] + e[1] * 0.07, ze], r * 1.25, 'galv').hex = true;
}
/* The drive train on a parallel linkage: the mechanism lever's pin m (on pivot mp), each pole
   lever's pin in pins, and one rigid run of tube joining them: from m out to y = ys, across to
   x = xr, along y past every pole, with a short stub to each pin. */
function driveTrain(g, open, mp, m, pins, xr, ys, z, ang) {
  moving(g, open, parallel(mp, m, z, ang), q => {
    const ze = z + 0.0425, r = 0.02, seg = (a, b) => { if (Math.hypot(b[0] - a[0], b[1] - a[1]) > 1e-6) q.cylAx([a[0], a[1], ze], [b[0], b[1], ze], r, 'galv'); };
    for (const p of [m, ...pins]) q.cyl(p[0], p[1], z + 0.02, 0.032, 0.035, 'galv').pin = 1;       // rod-end eyes
    const lo = Math.min(...pins.map(p => p[1]));
    seg(m, [m[0], ys]); seg([m[0], ys], [xr, ys]); seg([xr, ys], [xr, lo]);
    for (const p of pins) seg(p, [xr, p[1]]);
    const y0 = Math.min(ys, Math.max(...pins.map(p => p[1])));
    if (ys - y0 > 0.3) turnbuckle(q, [xr, y0], [xr, ys], ze, r, 0.5);
    // Between the poles the run is made up of lengths, joined by sleeves that take up the pole spacing
    const s = pins.map(p => p[1]).sort((a, b) => a - b);
    for (let i = 0; i + 1 < s.length; i++) turnbuckle(q, [xr, s[i]], [xr, s[i + 1]], ze, r);
  });
}
// A rod carried round by equal levers that turn alike: about the pivot, and back about its pin
const parallel = (pivot, pin, z, ang) => ({ k: 'seq', steps: [{ p: [pivot[0], pivot[1], z], a: UP, ang }, { p: [pin[0], pin[1], z], a: UP, ang: -ang }] });
/* The steps that carry a link between two pins that each go their own way: P(f) and Q(f) are where
   its ends stand at f of the stroke. It is shifted with P and turned to look at Q, in n straight
   steps, which hold both ends to a millimetre. */
function follow(P, Q, n = 10) {
  const at = f => { const p = P(f), q = Q(f), d = q.map((v, i) => v - p[i]); return { p, yaw: Math.atan2(d[1], d[0]), el: Math.atan2(d[2], Math.hypot(d[0], d[1])) }; };
  const S = Array.from({ length: n + 1 }, (_, i) => at(i / n)), p = S[0].p, h = [Math.sin(S[0].yaw), -Math.cos(S[0].yaw), 0], steps = [];
  const each = f => { for (let i = 0; i < n; i++) steps.push(Object.assign({ t0: i / n, t1: (i + 1) / n }, f(S[i], S[i + 1]))); };
  each((a, b) => ({ d: b.p.map((v, i) => v - a.p[i]) }));
  each((a, b) => ({ p, a: UP, ang: b.yaw - a.yaw }));
  each((a, b) => ({ p, a: h, ang: b.el - a.el }));
  return { k: 'seq', steps };
}
// A turn about a fixed axis that runs through the angles T(f), in n steps
const through = (p, a, T, n = 10) => Array.from({ length: n }, (_, i) => ({ p, a, ang: T((i + 1) / n) - T(i / n), t0: i / n, t1: (i + 1) / n }));

/* The mechanism's own fittings, on its cabinet (mechBox's): the output coupling under the drive
   shaft, the down-pipe with a universal joint at either end (they take up what the cabinet stands
   out of line), a pointer on it that says open or closed, the socket for the hand crank on the side
   with its padlockable shutter, the crank in its clips below, the position indicator window and
   the control cables in their conduit (Acrastyle, Siemens Energy 3DV8, Hapam: manual or motor
   operation, padlock, auxiliary switches). zb is the underside of the shaft's top bearing. */
function mechFittings(g, x, y, m, zb, open) {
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
  moving(g, open, { k: 'rot', p: [x, y, zt], a: UP, ang: QUARTER }, q => { new Detail(q).ext([x, y, zt + 0.106], UP, 0.005, [[0.03, -0.016], [0.1, -0.004], [0.1, 0.004], [0.03, 0.016]], 'warn', { u: [0, -1, 0] }); });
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
function keyLock(g, x, y, m, keyed) {
  const d = new Detail(g), xs = x + m.w / 2, zk = m.z + m.h * 0.25;          // under the crank socket's padlock
  d.box(xs + 0.004, y, zk - 0.05, 0.008, 0.075, 0.1, 'steelw');                                 // its mounting plate
  d.cylAx([xs + 0.008, y, zk], [xs + 0.036, y, zk], 0.017, 'brass');                            // lock barrel
  if (keyed) {
    d.cylAx([xs + 0.036, y, zk], [xs + 0.056, y, zk], 0.004, 'steelw');                         // the key's shank
    d.box(xs + 0.062, y, zk - 0.012, 0.012, 0.032, 0.024, 'brass');                             // its bow, stamped with its number
  }
}

/* ---- Pieces of a pole ----------------------------------------------------------------------- */
/* The base frame: two rolled channels back to back from x0 to x1 on the support at the feet xf,
   tied by end plates, and on them a seat plate under each bearing (from a to b in seats). The
   height is the drawings' frame's: fh from zf0. hw half its width; big feet take 8 bolts, others 4. */
function frame(g, y, x0, x1, zf0, fh, xf, seats, c, hw = CH.w / 2) {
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
function seat(g, x, y, zf1, bh, rp, turns, neck, zc = zf1 + 0.08) {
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
function clampOf(r, wall = 0.014, ear = 0.05) {
  const R = r + wall, h = 0.014, t0 = Math.asin(h / R), half = Array.from({ length: 9 }, (_, i) => { const t = t0 + (Math.PI - 2 * t0) * i / 8; return [R * Math.cos(t), R * Math.sin(t)]; });
  return { pg: [[r + ear, -h], [r + ear, h], ...half, [-r - ear, h], [-r - ear, -h], ...half.map(([x, y]) => [-x, -y])], holes: [circle(r, 14)] };
}
function tubeClamp(q, a, dir, len, r, n, side = [0, 1, 0]) {
  const { pg, holes } = clampOf(r), up = cross(dir, side), at = [];
  q.ext(a, dir, len, pg, 'alu', { u: side, holes });
  for (let i = 0; i < n; i++) for (const s of [-1, 1]) at.push(a.map((v, j) => v + dir[j] * len * (i + 0.5) / n + side[j] * s * (r + 0.034) + UP[j] * 0.014));
  bolts(q, at, Math.abs(up[2]) > 0.5 ? UP : up, 0.011);
}
/* The end of a blade tube pressed from round to flat: from p along dir, its half width along side
   going from r to a and the other half to b. */
const flatEnd = (q, p, dir, len, r, side, a, b, m = 'alu') => q.ext(p, dir, len, circle(r, 14), m, { u: side, s2: [a / r, b / r] });
/* A drilled terminal pad from x, its holes centred on the terminal, dx further on, where the line's
   clamp lands. */
function termPadAt(g, x, y, z, dx, R) {
  const s = Math.sign(dx), L = Math.abs(dx) + (R.nx - 1) * R.p / 2 + Math.max(0.018, (R.w - (R.ny - 1) * R.p) / 2);
  flat(g.box(x + s * L / 2, y, z - R.t / 2, L, R.w, R.t, 'alu'));
  const at = pad(g, [x, y, z], [s, 0, 0], UP, L, R.w, R.t, 'alu', { nx: R.nx, ny: R.ny, p: R.p });
  bolts(g, at, UP, 0.013);
  bolts(g, at.map(p => [p[0], p[1], p[2] - R.t]), [0, 0, -1], 0.013);
}
// A pole's own terminal, 0.34 m out from the outer column at xc, its pad from x0 out
const termPad = (g, xc, y, z, s, R, x0) => termPadAt(g, xc + s * x0, y, z, s * (0.34 - x0), R);
/* The current's way from a turning head to its fixed terminal: a bundle of tinned copper foils wound
   round the stem like a clock spring, which gives by a quarter turn (Siemens Energy BC; Coelme and
   Hapam use foils, straps or a ring of fingers there). More foils for more current. */
function foils(g, x, y, z, h, a0, sg, n, r1, r0) {
  const t = 0.004, dr = Math.min(0.0075, (r0 - r1) / (n + 1)), pts = [], N = 11;
  for (let k = 0; k < n; k++) for (let i = 0; i <= N; i++) { const j = k % 2 ? N - i : i, f = j / N, a = a0 + sg * f * 1.25 * Math.PI, R = r0 - dr * k - (r0 - dr * (n - 1) - r1) * f; pts.push([R * Math.cos(a), R * Math.sin(a)]); }
  new Detail(g).ext([x, y, z], UP, h, strip(pts, t), 'cond', { u: [1, 0, 0] });
}
/* A corona shield on the end of a contact arm: a dished disc with a rolled rim, its back to the
   column (Coelme CBD, Siemens Energy DAL). back is the way the arm goes. */
function dish(q, c, back, R, r, r0) {
  ringAx(q, c, [1, 0, 0], R, r);
  new Detail(q).cylAx([c[0] + back * 0.05, c[1], c[2]], c, r0, 'alu', R);
}

// A bus-transfer horn: a copper rod 24 mm thick, a ball on its tip
const horn = (q, pts) => { q.tube(pts, 0.012, 'cu'); new Detail(q).sph(...pts[pts.length - 1], 0.017, 'cu'); };

/* ---- Centre break -------------------------------------------------------------------------- */
/* How far the fingers' mouth has to open, x beyond the contact point, for the other arm's contact
   piece (round, half the gap) and the flat it stands on (half thickness hb) to turn out of it. The
   two arms are mirror images, so seen from the finger arm at an angle t the contact point has
   gone a = A (1 - cos t) cos t out and A (1 - cos t) sin t aside, and its arm leans by 2 t. */
function mouthOf(A, gap, hb, Lm, n = 6) {
  const need = x => {
    let w = 0;
    for (let i = 1; i <= 160; i++) {
      const t = i * 0.006, k = A * (1 - Math.cos(t)), a = k * Math.cos(t), l = k * Math.sin(t);
      if (Math.abs(x - a) < gap) w = Math.max(w, l + Math.sqrt(gap * gap - (x - a) ** 2));
      if (x > a) w = Math.max(w, l + (x - a) * Math.tan(2 * t) + hb / Math.cos(2 * t));
      if (a > Lm + gap) break;
    }
    return w + 0.002;
  };
  const out = [];
  for (let i = 1; i <= n; i++) { const x = Lm * i / n; out.push([x, Math.max(gap, need(x), i > 1 ? out[i - 2][1] : 0)]); }
  return out;
}
/* The sizes along the arms' line, from the middle of the pole: the Hapam SGF's contact, 56 mm between
   the fingers, 276 mm fingers whose contact point stands 191 mm from their holder, drawn in where
   the arms are short. x1 where the contact arm's tube ends, x2 the finger arm's. */
function cbContact(A, nf) {
  const k = Math.min(1, A / 1.2), gap = Math.max(0.018, 0.028 * k), Lm = 0.085 * k, Lr = 0.15 * k, hold = 0.09 * k, hs = nf * 0.026;
  return { k, gap, Lm, Lr, hold, hs, x1: Lm + 0.1 * k, x2: Lr + hold + 0.07 * k, mouth: mouthOf(A, gap, 0.015, Lm) };
}
/* Open: each column turns its head and arm 90 degrees, opposite ways, and the arms end parallel, at
   right angles to the frame on the same side of the pole. They part along their own line first, so
   the contact piece on the left arm draws straight out of the fingers on the right one before
   either has gone far aside, and the fingers' flared mouth clears it from then on. */
function centreBreak(g, y, o) {
  const { c, A, rb, nf, zt, zb, open, big, hv, horns, hLo, hHi, R, Ir } = o, C = cbContact(A, nf), { k, gap, Lm, Lr, hold, hs, x1, x2 } = C, kl = Math.min(0.34, A * 0.3);
  const zs = zb - rb - 0.014, h0 = zs - zt - 0.012, hf = clamp(zs - zt - 0.1, 0.03, big ? 0.036 : 0.055);
  for (const s of [-1, 1]) {
    const xc = s * A / 2, d = new Detail(g);
    // On the column's cap: the stem, the terminal's collar held still round it by the conductor, and
    // the foils between them. All of it is round, so it looks the same turned.
    flat(g.cyl(xc, y, zt, 0.16, 0.05, 'alu'));
    flat(g.cyl(xc, y, zt + 0.05, 0.13, zb - zt - 0.17, 'alu'));
    d.rev([xc, y, zt], UP, [[0, o.rf - 0.004], [0.012, o.rf - 0.004], [0.012, 0.058], [h0 - 0.04, 0.052], [h0 + 0.004, Math.min(0.1, rb + 0.045)], [h0 + 0.012, Math.min(0.1, rb + 0.045)], [h0 + 0.012, 0]], 'alu').pin = 1;
    d.cyl(xc, y, zt + 0.024, 0.09, 0.05, 'alu');
    boltCircle(g, [xc, y, zt + 0.074], 0.076, 6, UP, 0.007);
    termPad(g, xc, y, zt + 0.05, s, R, 0.07);
    const out = s > 0 ? 0 : Math.PI, xl = xc + s * 0.121;
    d.box(xl, y, zt + 0.05 + R.t / 2, 0.026, 0.05, hf + 0.037 - R.t / 2, 'alu');                 // the foils' clamp on the terminal
    foils(g, xc, y, zt + 0.084, hf, out, s, clamp(Math.round(Ir / 800), 2, 6), 0.06, 0.113);
    moving(g, open, { k: 'rot', p: [xc, y, zb], a: UP, ang: -s * QUARTER }, q => {
      const D = new Detail(q), xe = s < 0 ? -x1 : x2, L = Math.min(kl, Math.abs(xc - xe) + 0.12);
      flat(q.box(xc - s * (kl / 2 - 0.13), y, zb - 0.12, kl, 0.18, 0.12, 'alu'));
      tubeClamp(q, [xc + s * 0.12, y, zb], [-s, 0, 0], L, rb, L > 0.25 ? 3 : 2);
      gusset(D, [xc - s * 0.05, y, zs + 0.004], [-s * (L - 0.17), 0, 0], [0, 0, -clamp(zs - zt - 0.096 - hf, 0.012, 0.07)], 0.014, 'alu');
      q.tube([[xc + s * 0.13, y, zb], [xe, y, zb]], rb, 'alu');
      if (s < 0) {
        // The contact arm: its tube pressed flat, and round the end of it the contact piece, a copper
        // strip bent to an open ring that gives a little between the fingers
        const xf = -(Lm + 0.03 * k), t = 0.007, h = 0.0085 + t / 2, rr = gap - t / 2, a0 = Math.asin(Math.min(0.95, h / rr));
        flatEnd(q, [-x1, y, zb], [1, 0, 0], x1 + xf, rb, [0, 1, 0], 0.0085, hs / 2 + 0.006);
        q.box((xf - gap * 0.3) / 2, y, zb - hs / 2 - 0.006, -xf - gap * 0.3, 0.017, hs + 0.012, 'alu');
        const ring = Array.from({ length: 13 }, (_, i) => { const a = Math.PI - a0 - (2 * Math.PI - 2 * a0) * i / 12; return [rr * Math.cos(a), rr * Math.sin(a)]; });
        D.ext([0, y, zb - hs / 2 - 0.004], UP, hs + 0.008, strip([[-gap - 0.03 * k, h], ...ring, [-gap - 0.03 * k, -h]], t), 'cu', { u: [1, 0, 0] });
        flat(q.box(0, y, zb - hs / 2, 2 * gap, 2 * gap, hs, 'cu'));
      } else {
        flatEnd(q, [x2, y, zb], [-1, 0, 0], x2 - Lr - hold, rb, [0, 1, 0], gap, hs / 2 + 0.01);
        jaw(q, [0, y, zb], [1, 0, 0], UP, { nf, gap, Lr, hold, mouth: C.mouth });
        flat(q.box(Lr + hold / 2, y, zb - hs / 2 - 0.01, hold, 2 * gap, hs + 0.02, 'alu'));
        for (const sd of [-1, 1]) flat(q.box((Lr - Lm) / 2, y + sd * (gap + 0.006), zb - hs / 2, Lr + Lm, 0.012, hs, 'cu'));
        // The hood over the fingers keeps rain and ice off them: a folded sheet on two pillars
        const zh = Math.max(hs / 2 + 0.024, rb + 0.016), w = gap + 0.05;
        D.ext([-0.05 * k, y, zb], [1, 0, 0], Lr + hold * 0.45 + 0.05 * k, strip([[-w, zh - 0.04], [-w + 0.008, zh - 0.004], [0, zh + 0.006], [w - 0.008, zh - 0.004], [w, zh - 0.04]], 0.004), 'alu', { u: [0, 1, 0] });
        D.cyl(Lr + hold * 0.25, y, zb + hs / 2 + 0.01, 0.009, zh - hs / 2 - 0.007, 'alu');
      }
      if (hv) dish(q, [s < 0 ? -x1 - 0.04 : x2 + 0.04, y, zb], s, 0.17, 0.03, rb * 1.05);
      /* The horns: the contact arm's rises from its flattened end and reaches high across the
         meeting point; the finger arm's rises from the finger block and reaches lower the other
         way. The arms turn about their own columns, mirror images of each other, so the horns
         pass only where one is above the other. */
      if (horns) {
        const xh = s < 0 ? -Lm - 0.065 * k : Lr + hold * 0.75, z0 = zb + (s < 0 ? rb * 0.8 : hs / 2 + 0.01), zz = zb + (s < 0 ? hHi : hLo);
        horn(q, [[xh, y, z0], [xh, y, zz - 0.05], [xh - s * 0.05, y, zz], [s < 0 ? r2(0.12 + 0.0001 * c.Um) : -Math.min(0.08, Lm + 0.065 * k - 0.04), y, zz]]);
        D.box(xh, y, z0 - 0.012, 0.05, 0.04, 0.024, 'cu');                                         // its foot
      }
      if (big) { q.ring(xc, y, zt + 0.12, 0.3, 0.035); stays(q, xc, y, zs - 0.012, zt + 0.12, 0.28); }
    });
  }
  sweep(g, arc(-A / 2, y, zb, A / 2 + gap, 0, Math.PI / 2));
  sweep(g, arc(A / 2, y, zb, A / 2 + Lm, Math.PI, Math.PI / 2));
  return zb + (big ? 0.04 : 0) > zb + hHi + 0.012 || !horns ? zb + (big ? 0.04 : 0) : zb + hHi + 0.012;
}
/* The tie rod that turns the second column the other way, over the frame between a lever on either
   bearing and crossing from one side of it to the other. Its stop pins meet the first lever. */
function tieRod(g, open, y, A, zf1, T) {
  const z = zf1 + 0.02, ze = zf1 + 0.028 + T.r, o = { t: 0.012, w: 0.045, pin: 0.014 + 2 * T.r }, O1 = [-A / 2, y], O2 = [A / 2, y];
  const t1 = lever(g, open, O1[0], y, z, T.rt, QUARTER / 2, QUARTER, T.neck, { ...o, stop: zf1, rho: T.rt * 0.72 });
  const t2 = lever(g, open, O2[0], y, z, T.rt, -QUARTER / 2, -QUARTER, T.neck, o);
  const pin = (O, a0, ang) => f => [O[0] + T.rt * Math.cos(a0 + ang * f), O[1] + T.rt * Math.sin(a0 + ang * f), ze];
  rodLink(g, open, t1, t2, ze, follow(pin(O1, QUARTER / 2, QUARTER), pin(O2, -QUARTER / 2, -QUARTER)), T.r);
}
/* The tie rod's levers rt long, the rod's radius r and the bearing shaft's (neck), which the rod has
   to pass as it swings over its own column's head. */
function tieOf(A, bh, Um) {
  const r = Math.min(0.02, 0.01 + 0.003 * A, (bh - 0.087) / 2), rt = Math.min(A * 0.25, clamp(0.1 * A, 0.11, 0.22));
  return { r, rt, neck: clamp(rt * Math.SQRT1_2 * (1 - 1.42 * rt / A) - r - 0.022, 0.018, 0.05 + 0.00012 * Um) };
}

/* ---- Double break --------------------------------------------------------------------------- */
/* The centre column turns its head and the blade a quarter turn, flat across the bay. The blade's
   knives leave the fixed contacts on the outer columns sideways, from between an upper and a lower
   row of fingers; the contacts stand outside the circle the knife tips sweep (radius R), so the
   blade clears them, and nothing stands beside a knife. */
function doubleBreak(g, y, o) {
  const { c, A, rb, nf, zt, zb, open, hv, horns, hLo, hHi, R: P } = o;
  const tm = r2(0.016 + 0.00002 * c.Um), wm = Math.max(0.06, rb * 1.5, nf * 0.026), lf = r2(0.08 + 0.00016 * c.Um);
  const R = r2(A / 2 - 0.09 - 0.4 * lf), Lt = R - lf - 0.01, cl = Math.min(0.42, 2 * (R - lf - 0.1)), zs = zb - rb - 0.014, hh = zs - zt;
  flat(g.cyl(0, y, zt + 0.03, 0.15, zb - zt - 0.15, 'alu'));
  new Detail(g).rev([0, y, zt], UP, [[0, o.rf - 0.004], [0.014, o.rf - 0.004], [0.014, 0.1], [hh - 0.05, 0.075], [hh, rb + 0.05], [hh + 0.01, rb + 0.05], [hh + 0.01, 0]], 'alu').pin = 1;
  moving(g, open, { k: 'rot', p: [0, y, zb], a: UP, ang: QUARTER }, q => {
    const D = new Detail(q);
    flat(q.box(0, y, zb - 0.12, cl, 0.2, 0.12, 'alu'));                                           // blade clamp
    tubeClamp(q, [-cl / 2, y, zb], [1, 0, 0], cl, rb, Math.max(2, Math.round(cl / 0.13)));
    q.tube([[-Lt + 0.08, y, zb], [Lt - 0.08, y, zb]], rb, 'alu');
    for (const s of [-1, 1]) {
      gusset(D, [s * 0.06, y, zs + 0.004], [s * (cl / 2 - 0.07), 0, 0], [0, 0, -Math.min(0.08, hh - 0.02)], 0.014, 'alu');
      flatEnd(q, [s * (Lt - 0.08), y, zb], [s, 0, 0], 0.09, rb, [0, 1, 0], wm * 0.46, tm / 2 + 0.006);
      // The knife, its tip cut back inside the circle it sweeps
      flat(q.box(s * (R - (lf + 0.04) / 2), y, zb - tm / 2, lf + 0.04, wm, tm, 'cu'));
      const xe = Math.sqrt(R * R - wm * wm / 4) - 0.004;
      D.ext([0, y, zb - tm / 2], UP, tm, [[R - lf - 0.04, -wm / 2], [xe - 0.012, -wm / 2], [R, -wm / 4], [R, wm / 4], [xe - 0.012, wm / 2], [R - lf - 0.04, wm / 2]].map(([a, b]) => [s * a, b]), 'cu', { u: [1, 0, 0] });
      // The blade's horn at each end: up from the tube, then out over its fixed contact
      if (horns) {
        const xr = s * (Lt - 0.12);
        horn(q, [[xr, y, zb], [xr, y, zb + hLo - 0.05], [xr + s * 0.05, y, zb + hLo], [s * (R + 0.06), y, zb + hLo]]);
        D.box(xr, y, zb + rb * 0.7, 0.05, 0.04, rb * 0.3 + 0.014, 'cu');                          // its clamp on the tube
      }
    }
    if (hv) { q.ring(0, y, zt + 0.08, 0.3, 0.035); stays(q, 0, y, zt + 0.1, zt + 0.08, 0.28); }
  });
  for (const s of [-1, 1]) {
    const xc = s * A / 2, xF = R + 0.03, hold = A / 2 + 0.05 - xF, d = new Detail(g), h1 = zb - tm / 2 - zt;
    flat(g.cyl(xc, y, zt, 0.13, 0.12, 'alu'));
    flat(g.box(xc, y, zt + 0.12, 0.16, 0.14, zb - 0.06 - zt - 0.12, 'alu'));
    flat(g.box(s * (xF + hold / 2), y, zb - 0.06, hold, 0.13, 0.12, 'alu'));
    // The post on the column's cap, the finger block on it and the terminal from its side
    d.rev([xc, y, zt], UP, [[0, o.rf - 0.004], [0.014, o.rf - 0.004], [0.014, 0.075], [0.05, 0.055], [h1 - 0.03, 0.05], [h1 - 0.012, 0.075], [h1 + 0.001, 0.075], [h1 + 0.001, 0]], 'alu');
    termPad(g, xc, y, zt + 0.06, s, P, 0.045);
    jaw(g, [s * (R - 0.02), y, zb], [s, 0, 0], [0, 1, 0], { nf, gap: tm / 2, Lr: 0.05, hold, mouth: [[(lf - 0.05) * 0.4, tm / 2], [lf - 0.05, tm / 2 + 0.012]], xb: 0.036, pitch: wm / nf });
    for (const side of [-1, 1]) flat(g.box(s * (xF - lf / 2), y, zb + side * (tm / 2 + 0.011) - 0.011, lf, wm, 0.022, 'cu'));
    if (hv) dish(g, [s * (A / 2 + 0.06), y, zb], s, 0.2, 0.03, 0.05);
    // The fixed contact's horn: up from the finger block and back in, above the blade's horn
    if (horns) horn(g, [[xc, y, zb + tm / 2], [xc, y, zb + hHi - 0.05], [xc - s * 0.05, y, zb + hHi], [s * (R - 0.05), y, zb + hHi]]);
  }
  sweep(g, arc(0, y, zb, R, 0, Math.PI / 2)); sweep(g, arc(0, y, zb, R, Math.PI, 3 * Math.PI / 2));
  return zb + (horns ? hHi + 0.012 : 0.06);
}

/* ---- Vertical break ------------------------------------------------------------------------- */
/* Hinge end: a tray bridges the hinge column and the operating insulator beside it. The insulator
   turns a crank in the tray; a link from the crank pulls the lever under the blade's hub, and the
   blade turns on its shaft from lying in the jaw to standing upright, its weight carried by torsion
   springs in the barrels on the shaft (Southern States EV-2, Coelme SLOB, Siemens Energy EVL). Jaw
   end: fingers either side of the blade's contact rod, open at the top, with guide horns. */
function verticalBreak(g, y, o) {
  const { c, A, rb, nf, zt, open, big, horns, hLo, hHi, R, xo } = o, d = new Detail(g), hs = nf * 0.026;
  const xg0 = -A / 2 - 0.2, xg1 = xo + 0.18, zg = zt + r2(0.18 + 0.0002 * c.Um), rh = rb * 1.35;
  const xp = -A / 2 + 0.1, zp = zg + rh + 0.025, rc = Math.max(0.022, rb * 0.5), xc = A / 2 + Math.max(0.04, hs / 2), Lv = xc - xp, xt = A / 2 - Math.max(0.13, hs / 2 + 0.05);
  // The hub's lever r2h down to its pin and the crank's r1 out to its own: both go the same way along
  // the bay from closed to open, and the link stands as far above one end as below the other
  const r2h = Math.max(0.16, 2 * (rb + 0.036)), r1 = r2h * Math.SQRT1_2, zc = zp - r2h / 2, ww = Math.max(r2(0.25 + 0.00015 * c.Um), 2 * (rh + 0.055), 2 * (r1 + 0.045)), zw = Math.min(zt + 0.1, zc - 0.03);
  flat(g.box((xg0 + xg1) / 2, y, zt, xg1 - xg0, r2(0.25 + 0.00015 * c.Um), zg - zt, 'alu'));
  d.ext([xg0, y, zt + 0.004], [1, 0, 0], xg1 - xg0, U(ww, zw - zt - 0.004, 0.012, 0.011), 'alu', { u: UP });   // the tray
  for (const x of [xg0 + 0.005, xg1 - 0.005]) d.box(x, y, zt + 0.004, 0.01, ww - 0.02, zw - zt - 0.02, 'alu');
  const yk = ww / 2 - 0.02, cheek = [[-0.11, zt + 0.02 - zp], [0.11, zt + 0.02 - zp], [0.055, 0.01], [0.04, 0.04], [0, 0.056], [-0.04, 0.04], [-0.055, 0.01]];
  for (const s of [-1, 1]) {
    flat(g.box(xp, y + s * yk, zg, 0.16, 0.018, zp - zg + 0.056, 'alu'));
    d.ext([xp, y + s * yk - 0.009, zp], [0, 1, 0], 0.018, cheek.map(([x, z]) => [-x, z]), 'alu', { u: [-1, 0, 0] });   // hinge cheeks
    // The balance spring's barrel, its end cap turned on the shaft to set the spring
    g.cylAx([xp, y + s * (yk + 0.009), zp], [xp, y + s * (yk + 0.095), zp], 0.05, 'alu');
    d.cylAx([xp, y + s * (yk + 0.095), zp], [xp, y + s * (yk + 0.105), zp], 0.042, 'galv');
  }
  g.cylAx([xp, y - yk, zp], [xp, y + yk, zp], 0.028, 'steel').pin = 1;
  // The lift: the blade's angle goes with the stroke, the crank's as the link's length asks
  const P1 = f => [xp + r2h * Math.sin(f * QUARTER), y, zp - r2h * Math.cos(f * QUARTER)], crank = t => [xo + r1 * Math.cos(t), y + r1 * Math.sin(t), zc];
  const far = (a, b) => Math.hypot(...a.map((v, i) => v - b[i])), Ln = far(P1(0), crank(-1.5 * QUARTER)), T = Array.from({ length: 11 }, (_, i) => {
    const f = i / 10; if (i % 10 === 0) return QUARTER * (f - 1.5);
    let lo = QUARTER * (f - 1.5) - 0.7, hi = QUARTER * (f - 1.5) + 0.7;
    for (let k = 0; k < 40; k++) { const m = (lo + hi) / 2; if (far(P1(f), crank(m)) < Ln) lo = m; else hi = m; }
    return (lo + hi) / 2;
  }), turnAt = f => { const i = Math.min(9, Math.floor(f * 10 + 1e-9)); return T[i] + (T[i + 1] - T[i]) * (f * 10 - i); };
  d.cyl(xo, y, zt + 0.016, 0.034, zc - 0.04 - zt, 'galv');                                       // the operating insulator's shaft
  moving(g, open, { k: 'seq', steps: through([xo, y, zc], UP, f => turnAt(f)) }, q => {
    const a = -1.5 * QUARTER, D = new Detail(q), z = zc - 0.042, e = crank(a);
    D.cyl(e[0], e[1], z, 0.014, 0.062, 'steelw').pin = 1;
    D.cyl(xo, y, z - 0.006, 0.05, 0.026, 'galv').pin = 1;
    D.ext([xo, y, z], UP, 0.014, armOutline(0.036, r1, 0.05, 0.024), 'galv', { u: [Math.cos(a), Math.sin(a), 0] });
  });
  moving(g, open, follow(P1, f => crank(turnAt(f))), q => {
    const D = new Detail(q), a = P1(0), b = crank(-1.5 * QUARTER), u = b.map((v, i) => (v - a[i]) / Ln);
    D.cylAx(a.map((v, i) => v + u[i] * 0.042), b.map((v, i) => v - u[i] * 0.02), 0.011, 'galv');
    D.cylAx([a[0], y - 0.02, a[2]], [a[0], y + 0.02, a[2]], 0.022, 'galv').pin = 1;
    D.cyl(b[0], b[1], b[2] - 0.012, 0.022, 0.024, 'galv').pin = 1;
  });
  moving(g, open, { k: 'rot', p: [xp, y, zp], a: [0, -1, 0], ang: QUARTER }, q => {
    const D = new Detail(q), L = Math.min(0.26, (xt - xp) * 0.45);
    q.cylAx([xp, y - yk + 0.012, zp], [xp, y + yk - 0.012, zp], rh, 'alu');                       // blade hub
    D.ext([xp, y - 0.009, zp], [0, 1, 0], 0.018, armOutline(rh * 0.7, r2h, 0.055, 0.026), 'alu', { u: [0, 0, -1] });   // its lever
    tubeClamp(q, [xp + rh * 0.6, y, zp], [1, 0, 0], L, rb, 2);
    q.tube([[xp, y, zp], [xt - 0.04, y, zp]], rb, 'alu');
    flatEnd(q, [xt - 0.04, y, zp], [1, 0, 0], 0.07, rb, [0, 1, 0], rc * 1.1, rc * 1.5);
    q.cylAx([xt, y, zp], [xc, y, zp], rc, 'cu');                                                 // contact rod
    // The blade's horn: up from the contact rod between the fingers, its tip turned out
    if (horns) horn(q, [[xc - 0.03, y, zp + rc * 0.5], [xc - 0.03, y, zp + hLo - 0.04], [xc, y, zp + hLo]]);
  });
  // The jaw
  const zj = zp - rc - 0.11;
  flat(g.cyl(A / 2, y, zt, 0.13, 0.12, 'alu'));
  flat(g.box(A / 2 + 0.02, y, zt + 0.12, 0.26, 0.2, zp - rc - 0.06 - zt - 0.12, 'alu'));
  d.rev([A / 2, y, zt], UP, [[0, o.rf - 0.004], [0.014, o.rf - 0.004], [0.014, 0.08], [0.06, 0.06], [zj - zt - 0.04, 0.055], [zj - zt - 0.012, 0.08], [zj - zt, 0.08], [zj - zt, 0]], 'alu');
  jaw(g, [A / 2, y, zp], [0, 0, -1], [1, 0, 0], { nf, gap: rc, Lr: rc + 0.05, hold: 0.06, xb: rc + 0.014, mouth: [[rc * 0.6, rc + 0.002], [rc + 0.03, rc + 0.022]] });
  for (const s of [-1, 1]) {
    flat(g.box(A / 2, y + s * (rc + 0.008), zj, hs, 0.016, zp + 0.03 - zj, 'cu'));
    // Guide horns, off the ends of the finger block, that bring a blade blown aside into the jaw
    g.tube([[A / 2 - hs / 2 - 0.02, y + s * rc * 0.8, zj + 0.03], [A / 2 - hs / 2 - 0.024, y + s * (rc + 0.035), zp], [A / 2 - hs / 2 - 0.03, y + s * (rc + 0.15), zp + 0.24]], 0.011, 'alu');
    d.sph(A / 2 - hs / 2 - 0.03, y + s * (rc + 0.15), zp + 0.24, 0.015, 'alu');
  }
  const xs = Math.max(xc, A / 2 + hs / 2 + 0.012) + 0.012;
  g.box(xs + 0.008, y, zj + 0.01, 0.016, 0.09, zp + 0.05 - zj, 'alu');                            // end stop, its foot on the block
  d.box((A / 2 + hs / 2 + xs) / 2 + 0.004, y, zj + 0.01, xs - A / 2 - hs / 2 + 0.02, 0.05, 0.03, 'alu');
  // The jaw's horn: beside the blade's plane, up from the jaw's stop and back over the jaw, so the
  // blade's horn rises past it as the blade lifts
  if (horns) {
    const yh = y + 0.095, x = xs + 0.02;
    horn(g, [[x, yh, zj + 0.03], [x, yh, zp + hHi - 0.05], [x - 0.05, yh, zp + hHi], [A / 2 - 0.1, yh, zp + hHi]]);
    d.box(x, y + 0.06, zj + 0.012, 0.04, 0.1, 0.02, 'cu');                                        // its foot
  }
  termPad(g, -A / 2, y, zt + 0.06, -1, R, 0.19);
  termPad(g, A / 2, y, zt + 0.06, 1, R, 0.05);
  if (big) {
    g.ring(A / 2, y, zt + 0.05, 0.3, 0.035); stays(g, A / 2, y, zt + 0.09, zt + 0.05, 0.28);
    // Round the hinge tray, a ring drawn out to its length
    const hx = (xg1 - xg0) / 2 - 0.02, hy = ww / 2 + 0.11, xm = (xg0 + xg1) / 2, z = zt + 0.05, pts = [];
    for (const [cx, t0] of [[hx - hy * 0.5, -1], [-hx + hy * 0.5, 1]]) for (let i = 0; i <= 8; i++) { const t = t0 * Math.PI / 2 + Math.PI * i / 8; pts.push([xm + cx + hy * Math.cos(t), y + hy * Math.sin(t), z]); }
    g.tube(loopOf(pts), 0.035, 'alu');
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) d.cylAx([xm + sx * hx * 0.5, y + sy * ww / 2, z], [xm + sx * hx * 0.5, y + sy * hy, z], 0.012, 'alu');
  }
  const pts = [];
  for (let i = 0; i <= 6; i++) { const a = Math.PI / 2 * i / 6; pts.push([xp + Lv * Math.cos(a), y, zp + Lv * Math.sin(a)]); }   // coarse enough that the elevations keep its top point
  sweep(g, pts);
  return zp + Lv + rc;
}

/* ---- Pantograph ----------------------------------------------------------------------------- */
/* Two scissors side by side, braced to each other: on each, two lower arms geared together on
   shafts on the gearbox (pivots x +- b), and two upper arms pinned to them at the knees and to each other
   where they cross on the pole's centre line. The upper arms run on past that shaft to the contact jaws:
   as the knees come in and the arms stand up, the four arm ends close on the fixed contact, a copper
   tube hung from the busbar, from either side, and as they fold the ends let go and spread first
   (Coelme VR2D, GE Vernova SX). A shaft held on the centre line by its arms alone makes the upper
   arm's angle follow the lower's: m cos(up) = b + l cos(low).
   The arms are cut so that they grip a contact at their full reach with the lower arms at 72
   degrees, and fold to 8 and 12 degrees; under a lower busbar they stop at a flatter angle. */
const PG = { b: 0.1, hi: 1.257, lo: 8 * Math.PI / 180, up: 12 * Math.PI / 180, rw: 0.025, pad: 0.012 };
// The width over the arms, by Um (m): Coelme VR2D has 0.54 at 170 kV and 0.73 at 420 kV
const PG_W = [[72.5, 0.5], [123, 0.54], [170, 0.56], [245, 0.68], [550, 0.7]];
function scissor(Um, Ir, Ir0, reach, h) {
  // The arms' tubes, lower and upper, thicker for more current
  const j = clamp(Math.sqrt(Ir / Ir0), 0.8, 1.2), ra = r2(0.032 + 0.00003 * Um) * j, ru = r2(0.026 + 0.00002 * Um) * j, k = PG.rw + PG.pad + ru;
  const upper = l => (PG.b + l * Math.cos(PG.lo)) / Math.cos(PG.up);
  // The upper arms' angle and the height of the crossing and of the grip, for the lower arms at a
  const at = (a, l, m) => { const u = Math.acos(clamp((PG.b + l * Math.cos(a)) / m, 0, 1)), zx = l * Math.sin(a) + m * Math.sin(u); return { u, zx, grip: zx + k / Math.cos(u) }; };
  const solve = (f, lo, hi) => { for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2; if (f(m) < 0) lo = m; else hi = m; } return (lo + hi) / 2; };
  const l = solve(x => at(PG.hi, x, upper(x)).grip - reach, 0.1, 6), m = upper(l), ac = solve(a => at(a, l, m).grip - h, PG.lo + 0.1, 1.45), S = at(ac, l, m);
  const hold = v => k * Math.tan(v);                      // from the crossing to the contact, along the arm
  return { ra, ru, w: Math.max(interp(PG_W, Um)[0], 8 * ru + 4 * ra + 0.14), l, m, ac, uc: S.u, zx: S.zx, miss: Math.abs(S.grip - h), tip: Math.max(hold(at(PG.hi, l, m).u), hold(S.u)) + 0.08 + 0.0002 * Um, grip: hold(S.u), up: a => at(a, l, m).u };
}
function pantograph(g, x, y, o) {
  const { c, open, big, zh, zfx, reach, R, Ir, nf } = o, { b, rw, pad: tk } = PG, zb = zh + 0.38, z0 = zb + 0.09, S = scissor(c.Um, Ir, c.Irf || 2000, reach, zfx - z0), { ra, ru, l, m, ac, uc } = S, d = new Detail(g);
  // The gearbox on the support insulator and the operating insulator beside it, and the balance
  // springs in tubes along its sides
  flat(g.box(x - 0.15, y, zh, 0.8, 0.4, 0.38, 'alu'));
  d.box(x - 0.15, y, zh, 0.84, 0.42, 0.016, 'alu');
  d.ext([x - 0.15, y - 0.185, zh + 0.016], [0, 1, 0], 0.37, [[-0.4, 0], [0.4, 0], [0.4, 0.27], [0.33, 0.354], [-0.33, 0.354], [-0.4, 0.27]].map(([a, z]) => [-a, z]), 'alu', { u: [-1, 0, 0] });
  for (const s of [-1, 1]) {
    d.box(x - 0.15, y + s * 0.187, zh + 0.05, 0.56, 0.008, 0.07, 'alu');                          // cover plate, its bolts
    bolts(g, [-0.24, -0.08, 0.08, 0.24].map(a => [x - 0.15 + a, y + s * 0.191, zh + 0.085]), [0, s, 0], 0.012);
    g.cylAx([x - 0.5, y + s * 0.25, zh + 0.2], [x + 0.2, y + s * 0.25, zh + 0.2], 0.06, 'alu');
    d.cylAx([x + 0.2, y + s * 0.25, zh + 0.2], [x + 0.225, y + s * 0.25, zh + 0.2], 0.045, 'galv');
    for (const xx of [x - 0.42, x + 0.12]) d.box(xx, y + s * 0.2, zh + 0.18, 0.05, 0.04, 0.04, 'alu');
  }
  termPadAt(g, x + 0.25, y, zh + 0.19, 0.35, R);
  // Half way between the two scissors, and how far each arm stands off its scissor's middle: the
  // left arms on one side and the right arms on the other, so they pass where they cross
  const e = ru + 0.007, s0 = S.w / 2 - e - ru, dl = ra + ru + 0.008;
  const lower = f => ac + (PG.lo - ac) * f, zx = z0 + S.zx, N = 12, wc = 0.0115 + 0.0018 * nf;
  for (const s of [-1, 1]) {
    const kn = [x + s * (b + l * Math.cos(ac)), y, z0 + l * Math.sin(ac)], axis = [0, s, 0], turn = { p: [x + s * b, y, z0], a: axis, ang: ac - PG.lo };
    const own = side => y + side * (s0 + side * s * e), low = side => own(side) - side * dl;       // its upper arm's line, its lower arm's
    const knee = through(kn, axis, f => -(uc - S.up(lower(f))) - (ac - lower(f)), N), dir = [-s * Math.cos(uc), 0, Math.sin(uc)], inn = [s * Math.sin(uc), 0, Math.cos(uc)];
    const on = (t, yy, w = 0) => [kn[0] + dir[0] * t + inn[0] * w, yy, kn[2] + dir[2] * t + inn[2] * w];
    g.cylAx([x + s * b, low(-1) - ra, z0], [x + s * b, low(1) + ra, z0], 0.026, 'steel').pin = 1;   // its shaft
    for (const side of [-1, 1]) {
      const yl = low(side) - side * (ra + 0.022), W = [0, side, 0];
      flat(g.box(x + s * b, yl, zb, 0.12, 0.028, 0.125, 'alu'));                                   // bearing lugs
      d.ext([x + s * b, yl - 0.014, z0], [0, 1, 0], 0.028, [[-0.075, -0.1], [0.075, -0.1], ...Array.from({ length: 7 }, (_, i) => [0.046 * Math.cos(Math.PI * i / 6), 0.046 * Math.sin(Math.PI * i / 6)])].map(([a, z]) => [-a, z]), 'alu', { u: [-1, 0, 0] });
      d.cylAx([x + s * b, low(side) - ra - 0.003, z0], [x + s * b, low(side) + ra + 0.003, z0], ra + 0.014, 'alu').pin = 1;   // the arm's hub
      boltCircle(g, [x + s * b, low(side) + side * (ra + 0.003), z0], ra, 4, W, 0.008);
    }
    moving(g, open, { k: 'seq', steps: [turn] }, q => {
      const D = new Detail(q), mid = t => [x + s * (b + l * t * Math.cos(ac)), z0 + l * t * Math.sin(ac)], [xm, zm] = mid(0.55);
      for (const side of [-1, 1]) q.tube([[x + s * b, low(side), z0], [kn[0], low(side), kn[2]]], ra, 'alu');
      D.cylAx([xm, low(-1), zm], [xm, low(1), zm], ra * 0.6, 'alu');                              // tie between the pair
      // The toothed sectors on the two shafts mesh half way between them, so neither pair can lag
      const T = [[0.03, -0.6]], z1 = 11 * Math.PI / 180;
      for (let i = -2; i <= 6; i++) { const a = i * z1; T.push(...[[0.094, -0.3], [0.105, -0.16], [0.105, 0.16], [0.094, 0.3]].map(([r, w]) => [r, a + w * z1 + (s > 0 ? z1 / 2 : 0)])); }
      T.push([0.03, 7.6 * z1]);
      D.ext([x + s * b, y - 0.01, z0], [0, 1, 0], 0.02, T.map(([r, a]) => [-r * Math.cos(a), -r * Math.sin(a)]), 'steelw', { u: [s, 0, 0] }).pin = 1;
      q.cylAx([kn[0], low(-1) - ra, kn[2]], [kn[0], low(1) + ra, kn[2]], 0.02, 'steel').pin = 1;    // knee shaft
    });
    moving(g, open, { k: 'seq', steps: [turn, ...knee] }, q => {
      const D = new Detail(q), L = m + S.tip;
      for (const side of [-1, 1]) {
        const yy = own(side), t0 = m + S.grip;
        q.tube([on(0, yy), on(L, yy)], ru, 'alu');
        // The knee's housing, a ring of contact fingers inside it carries the current across the joint
        D.cylAx([kn[0], low(side) - ra, kn[2]], [kn[0], yy + side * (ru + 0.012), kn[2]], ra + 0.016, 'alu').pin = 1;
        if (!big) boltCircle(q, [kn[0], yy + side * (ru + 0.012), kn[2]], ra, 5, [0, side, 0], 0.008);
        // The contact strip on the arm's inner face, long enough for the contact's rise and fall
        const z1 = Math.min(S.grip * 0.45, 0.1), at = on(t0 - z1, yy, ru);
        D.ext(at, dir, L - t0 + z1 - 0.006, [[-wc, 0], [wc, 0], [wc - 0.005, tk], [0.005 - wc, tk]], 'cu', { u: [0, -s, 0] });
        if (big) { ringAx(D, [kn[0], yy + side * (ru + 0.03), kn[2]], [0, 1, 0], ra + 0.035, 0.02); D.cylAx([kn[0], yy + side * (ru + 0.012), kn[2]], [kn[0], yy + side * (ru + 0.036), kn[2]], ra + 0.035, 'alu'); }
        if (o.hv) { const p = on(L, yy); q.sph(p[0], p[1], p[2], ru + 0.014, 'alu'); }
      }
      if (s > 0) q.cylAx([x, y - s0 - e - ru - 0.02, zx], [x, y + s0 + e + ru + 0.02, zx], 0.02, 'steel').pin = 1;   // the shaft they cross on
    });
  }
  // The fixed contact: a copper tube hung from the busbar's clamps in loops of aluminium strip that
  // let the busbar grow, sag and swing without pulling on the arms
  g.cylAx([x, y - 0.5, zfx], [x, y + 0.5, zfx], rw, 'cu');
  for (const s of [-1, 1]) {
    const yy = y + s * 0.42;
    flat(g.cylAx([x, yy, zfx], [x, yy, zfx + 0.3], 0.018, 'alu'));
    d.ext([x, yy - 0.025, zfx + 0.16], [0, 1, 0], 0.05, circle(0.135, 28), 'cond', { u: [1, 0, 0], holes: [circle(0.128, 28)] });
    if (Ir > 2500) d.ext([x, yy - 0.025, zfx + 0.151], [0, 1, 0], 0.05, circle(0.119, 28), 'cond', { u: [1, 0, 0], holes: [circle(0.112, 28)] });
    d.box(x, yy, zfx - 0.04, 0.08, 0.06, 0.08, 'alu');
    // The busbar's clamp, two halves with a bolt through their ears on either side
    flat(g.box(x, yy, zfx + 0.29, 0.12, 0.08, 0.12, 'alu'));
    d.ext([x, yy - 0.04, zfx + 0.35], [0, 1, 0], 0.08, [[-0.06, -0.035], [-0.035, -0.06], [0.035, -0.06], [0.06, -0.035], [0.06, -0.013], [0.092, -0.013], [0.092, 0.013], [0.06, 0.013], [0.06, 0.035], [0.035, 0.06], [-0.035, 0.06], [-0.06, 0.035], [-0.06, 0.013], [-0.092, 0.013], [-0.092, -0.013], [-0.06, -0.013]], 'alu', { u: [1, 0, 0] });
    bolts(g, [-0.076, 0.076].map(e => [x + e, yy, zfx + 0.363]), UP, 0.012);
    if (o.hv) d.sph(x, y + s * 0.5, zfx, 0.045, 'alu');
  }
  if (big) { g.ring(x, y, zh - 0.12, 0.3, 0.035); stays(g, x, y, zh - 0.02, zh - 0.12, 0.28); }
  return S.miss < 1e-6 ? 0 : S.miss;
}

def({
  type: 'ds', name: 'Disconnector', short: 'Disconnector', group: 'switch', desig: 'Q1', role: 'series', kind: 'bay', reachesBus: P => P.variant === 'pg',
  params: [
    { k: 'variant', label: 'Type', opts: [['cb', 'Centre break'], ['db', 'Double break'], ['vb', 'Vertical break'], ['pg', 'Pantograph']], def: c => c.dsType || 'cb', tip: '', tipOpts: {
      cb: 'two rotating columns whose blades meet in the middle. The open blades swing across the bay, so it needs the widest phase spacing.',
      db: 'the centre of three columns turns a blade that opens at both ends. Open, it swings to either side of the pole, so give it the phase spacing.',
      vb: 'the blade lifts to open, so the phase spacing can be tight, but it needs height above it.',
      pg: 'a scissor arm reaches up to the busbar phase right above it, so the poles stand on a diagonal. Made from 72.5 kV.' } },
    STATE('ds'),
    SUPH,
    { k: 'insH', label: 'Insulator height', unit: 'm', min: 0.3, max: 6, step: 0.05, def: (c, P) => r2(interp(P.variant === 'db' ? DS_DB : DS_CB, c.Um)[2] / 1000) },
    { k: 'A', label: 'Column spacing', unit: 'm', min: 0.4, max: 9, step: 0.05, def: (c, P) => r2((P.variant === 'db' ? interp(DS_DB, c.Um)[0] : P.variant === 'pg' ? 600 : interp(DS_CB, c.Um)[0]) / 1000), when: P => P.variant !== 'pg', tip: 'Centre to centre of the outer insulator columns of one pole.' },
    { k: 'es', label: 'Earthing switch', when: P => P.variant !== 'pg', opts: [['none', 'None'], ['a', 'On the busbar side'], ['b', 'On the line side'], ['both', 'Both sides']], def: () => 'none' },
    ...['a', 'b'].map(side => ({
      k: 'earth' + side.toUpperCase(), label: side === 'a' ? 'Bus side earth' : 'Line side earth',
      opts: [['open', 'Open'], ['closed', 'Closed']], def: () => 'open',
      when: P => P.variant !== 'pg' && (P.es === side || P.es === 'both'),
      tip: 'Position of the integral blade. Its mechanical interlock requires the main blades to be open. Check isolation separately.'
    })),
    { k: 'horns', label: 'Arcing horns', when: P => P.variant !== 'pg', opts: [['none', 'None'], ['bt', 'Bus-transfer horns']], def: () => 'none',
      tip: 'A copper horn on each side of every break. When the disconnector opens on a bus-transfer current, or on the small charging or magnetising current of an unloaded busbar, line end or transformer, the arc runs out along the horns and breaks there, not on the contacts (IEC 62271-102 Annex B). An option the makers fit to order.' },
    { k: 'Ir', label: 'Rated current', unit: 'A', min: 50, max: 12000, step: 50, def: c => c.Irf || 2000, tip: 'Sizes the blade tube, the number of contact fingers and the terminal pads.' },
    { k: 'Ik', label: 'Short-time current', unit: 'kA', min: 1, max: 125, step: 1, def: c => c.Ik || 40, tip: 'Sizes the post insulators for the force between the phases, the contact fingers (none carries more than 12.5 kA) and the earthing blades.' },
    { k: 'support', label: SUPPORT.label, opts: SUPPORT.opts, def: (c, P) => P.variant === 'pg' || c.Um >= 300 ? 'individual' : 'common' },
    SUPSTYLE,
    MAT,
  ],
  len: P => P.variant === 'pg' ? 1.2 : P.A + 0.9,
  build(P, ctx) {
    const g = new Geo(), c = ctx.c, C = P.insH, A = P.A, term = [];
    const big = c.Um >= 300, hv = c.Um >= 245, zi = P.supH, open = P.state === 'open';
    const Ir = P.Ir || c.Irf || 2000, Ik = P.Ik || c.Ik || 40, nf = fingersOf(Ir, Ik), R = padOf(Ir), rb = bladeR(c, Ir, Ik);
    const kr = girth(c, Ik, P.variant === 'pg' ? 2 : A), r0 = insR(C), ri = { r: r0.r * kr, rc: r0.rc * kr }, rf = ri.rc * 1.7 + 0.03;   // rf the columns' flanges, as column() draws them
    const fh = r2(0.14 + 0.0002 * c.Um), bh = r2(0.1 + 0.0002 * c.Um);
    const zf1 = zi - bh, zf0 = zf1 - fh;                 // base frame top, and its bottom (the support top)
    const indiv = P.support === 'individual';
    /* Bus-transfer arcing horns: copper rods, one on each side of every break, that stand clear of
       each other where the contacts meet. The arc that forms as the contacts part runs up onto
       them and is drawn out until it goes out (Siemens Energy, Hitachi Energy, GE Vernova offer
       them for bus-transfer and small inductive or capacitive currents, IEC 62271-102 Annex B).
       On a turning blade they stand at two heights so that, closed, one crosses over the other. */
    const horns = P.horns === 'bt' && P.variant !== 'pg';
    const hLo = Math.max(r2(0.16 + 0.0001 * c.Um), P.variant === 'cb' ? nf * 0.013 + 0.07 : 0), hHi = r2(hLo + 0.08);
    const style = P.supStyle || (indiv ? 'tube' : 'lattice');

    if (P.variant === 'pg') {
      const dx = ctx.link ? ctx.link.dx : ctx.ph.map(() => 0);
      const reach = interp(PG_REACH, c.Um)[0], ro = { r: r0.r * 0.75, rc: r0.rc * 0.8 };
      // Under a busbar the pedestal rises (never the arms stretch) so the counter contact falls in reach
      ctx.ph.forEach((y, k) => {
        const x = dx[k], busZ = ctx.link ? (ctx.link.zs?.[k] ?? ctx.link.z) : null;
        const zfc = busZ == null ? null : busZ - 0.35;
        const zi2 = zfc != null ? Math.max(zi, zfc - 0.09 - reach - 0.38 - C) : zi;
        const zf1p = zi2 - bh, zf0p = zf1p - fh, neck = 0.05 + 0.00005 * c.Um;
        const rc = pedestal(g, x, y, zf0p, style, colR(zf0p, c));
        frame(g, y, x - 0.6, x + 0.3, zf0p, fh, [x], [[x - 0.59, x - 0.25], [x - 0.2, x + 0.2]], c, 0.15);
        seat(g, x, y, zf1p, bh, rf, false);
        seat(g, x - 0.45, y, zf1p, bh, ro.rc * 1.7 + 0.03, true, neck, zf1p + 0.068);
        column(g, x, y, zi2, C, ri, P.mat);
        column(g, x - 0.45, y, zi2, C, ro, P.mat);                                                // operating insulator
        const zh = zi2 + C, zfx = zfc != null ? zfc : zh + 0.47 + reach;
        const gap = pantograph(g, x, y, { c, open, big, hv, zh, zfx, reach, R, Ir, nf });
        // The motor mechanism on the pedestal: its shaft rises beside the bearing frame to a lever,
        // and a rod turns the lever on the operating insulator's bearing (both swing on the
        // mechanism's side, so the rod passes clear of the support insulator)
        const ym = y + rc + 0.22, zlp = zf1p + 0.05, a0 = QUARTER / 2;
        mechFittings(g, x, ym, mechBox(g, x, ym, zlp - 0.025, false, y + rc), zlp - 0.09, open);
        g.box(x, (y + 0.15 + ym + 0.05) / 2, zlp - 0.085, 0.08, ym + 0.05 - y - 0.15, 0.025, 'galv');
        g.cyl(x, ym, zlp - 0.09, 0.04, 0.035, 'galv');
        const mt = lever(g, open, x, ym, zlp, 0.2, a0, QUARTER, 0.024);
        const pt = lever(g, open, x - 0.45, y, zlp, 0.2, a0, QUARTER, neck, { stop: zf1p });
        rodLink(g, open, mt, pt, zlp + 0.0375, parallel([x, ym], mt, zlp, QUARTER), 0.02);
        term.push({ a: [x, y, zfx + 0.35], b: [x + 0.6, y, zh + 0.19] });
        ctx.live.push({ k, lowZ: zh, insBase: zi2, halfW: 0.35, reach: 0.5, contactGap: gap });
      });
      return { prims: g.p, term };
    }

    // A vertical break's operating insulator stands beside its hinge column, clear of its sheds. It
    // carries the drive's torque and no pull, so the short-time current leaves its girth alone
    const xo = -A / 2 + r2(r0.r + Math.max(r0.r, ri.r) + 0.08), slim = x => P.variant === 'vb' && x === xo, rfx = x => (slim(x) ? r0.rc * 1.7 + 0.03 : rf);
    const cols = P.variant === 'db' ? [-A / 2, 0, A / 2] : P.variant === 'vb' ? [-A / 2, xo, A / 2] : [-A / 2, A / 2];
    const rotating = P.variant === 'cb' ? cols : P.variant === 'db' ? [0] : [xo];
    const line = ctx.lineSide || 1;
    const esSides = P.es === 'both' ? [-1, 1] : P.es === 'a' ? [-line] : P.es === 'b' ? [line] : [];
    // Where the interlock key is: in the main mechanism's lock, unless the main blades are open and
    // an earthing switch is closed, whose drive then holds it (0 for the main mechanism)
    const keyAt = (open && esSides.find(s => P[s === line ? 'earthB' : 'earthA'] === 'closed')) || 0;
    const G = ES_G(c.Um), hinge = s => s * (A / 2 + G);
    const xL = -(A / 2 + (esSides.includes(-1) ? G + 0.1 : 0.25)), xR = A / 2 + (esSides.includes(1) ? G + 0.1 : 0.25);
    const yo = ri.r + 0.14;                              // the earthing blade lies this far off the column line
    const xd = P.variant === 'db' ? 0 : rotating[0];     // the column the mechanism drives
    const sup = indiv ? null : support(g, ctx, P, [-A / 2, A / 2], zf0);
    const zt = zi + C;                                   // the top flange of the insulator columns
    const zb = zt + Math.max(big ? 0.28 : 0.21, rb + 0.15);   // a turning head's current path, clear over its terminal
    const T = P.variant === 'cb' ? tieOf(A, bh, c.Um) : null, neck = T ? T.neck : 0.05 + 0.00005 * c.Um;
    // The drive: the levers' height, just above the base frame (over a centre break's tie rod) and
    // under a folded earthing blade
    const zl = zf1 + (T ? 0.042 + 2 * T.r : 0.05), rE = clamp(0.026 * Math.sqrt(Ik / 40), 0.02, 0.042);
    const zr = Math.max(zf1 + 0.16, zl + 0.118);          // the folded earthing blade's height, its contact clear over the rods
    const Lb = Math.min(C + bh - 0.22, A + 0.3, zt - 0.16 - zr);   // and length, its tip clear under the contact
    const zk = Math.min(zl - 0.085, zf1 - 0.02);         // the mechanism shaft's bearing bracket, under a tie rod's lever
    // The levers' length, as long as the room to the next column allows: the run of tube past the
    // driven column clears its insulator's flange (xoff out) and, carried round, the next column's
    const pins = [], level = zl + 0.0655 > zi - 0.031, hug = level ? rfx(xd) + 0.024 : 0.19, xmin = Math.max(0.19, hug), rn = level ? Math.max(0.13, rf + 0.005) : 0.13;
    const D = P.variant === 'cb' ? A - 0.16 : P.variant === 'db' ? A / 2 - rn : A / 2 - rn - xo;
    const rd0 = D - 0.025 >= 0.27 ? Math.min(0.3, D - 0.025) : Math.max(0.2, Math.min(0.27, (D - 0.215) / 0.293));   // at least the clamp's radius and an arm
    /* The drive's tubes cross the earthing blades' lines, where each folded blade's rest stands
       off the frame (as earthBlade places it). The lever is shortened, or the run moved past a
       rest, until nothing the drive carries round meets one; where the columns leave no room for
       that, the run hugs the driven column's flange on a shorter lever yet. */
    const rests = esSides.map(s => ({ x: hinge(s) - s * Math.max(0.16, Lb - 0.22), y: s * yo }));
    const meets = (r, xo2) => {
      const c2 = r * Math.SQRT1_2, sw = r - c2, x1 = xd + Math.max(c2, xo2) + sw + 0.025;
      return x1 > xd + D || rests.some(t => {
        if (t.y + 0.055 < -c2 - 0.03) return false;                                   // below everything
        // a rest beyond the stubs' reach meets only the run; nearer, the stubs too
        const x0 = xd + (Math.abs(t.y) - 0.055 > c2 + 0.03 ? xo2 : Math.min(c2, xo2)) - 0.025;
        const xr1 = xd + (Math.abs(t.y) - 0.055 > c2 + 0.03 ? xo2 : Math.max(c2, xo2)) + sw + 0.025;
        return x0 < t.x + 0.04 && xr1 > t.x - 0.04;
      });
    };
    let rd = r2(rd0), xoff = Math.max(rd * Math.SQRT1_2, xmin);
    search: for (const [x0, least] of [[xmin, 0.2], [hug, 0.16]]) for (let r = r2(rd0); r >= least; r = r2(r - 0.01)) {
      for (const xo2 of [Math.max(r * Math.SQRT1_2, x0), ...rests.flatMap(t => [t.x + 0.065 - xd, t.x - 0.065 - (r - r * Math.SQRT1_2) - xd])]) {
        if (xo2 >= x0 && !meets(r, xo2)) { rd = r; xoff = xo2; break search; }
      }
    }
    // The mechanism's cross tube runs beyond a rest on its own side
    const yAbove = rests.some(t => t.y > 0) ? yo + 0.08 : 0.21;
    // The seat plates on the frame, one under columns that stand close together
    const seats = P.variant === 'vb' ? [[-A / 2 - 0.2, xo + 0.2], [A / 2 - 0.2, A / 2 + 0.2]] : cols.map(x => [x - 0.2, x + 0.2]);
    const pole = { cb: centreBreak, db: doubleBreak, vb: verticalBreak }[P.variant];
    ctx.ph.forEach((y, k) => {
      let rcol = 0;
      if (indiv) for (const x of [-A / 2, A / 2]) rcol = pedestal(g, x, y, zf0, style, colR(zf0, c));
      frame(g, y, xL, xR, zf0, fh, [-A / 2, A / 2], seats, c);
      for (const x of cols) {
        seat(g, x, y, zf1, bh, rfx(x), rotating.includes(x), neck, zl + 0.018);
        column(g, x, y, zi, C, slim(x) ? r0 : ri, P.mat);
      }
      if (T) tieRod(g, open, y, A, zf1, T);
      const top = pole(g, y, { c, A, rb, nf, zt, zb, open, big, hv, horns, hLo, hHi, R, Ir, rf, xo });
      // Integral earthing switches: one per side, on opposite sides of the frame
      const zpad = zt + (P.variant === 'cb' ? 0.05 : 0.06);
      for (const s of esSides) earthBlade(g, { xh: hinge(s), s, y, yc: y + s * yo, zf1, zt, xs: s * (A / 2 + rf + 0.065), Lb, closed: P[s === line ? 'earthB' : 'earthA'] === 'closed', zr, r: rE, heavy: Ik > 40, zpad: zpad - R.t / 2 });
      term.push({ a: [-(A / 2 + 0.34), y, zpad], b: [A / 2 + 0.34, y, zpad] });
      ctx.live.push({ k, lowZ: zt, insBase: zi, halfW: bladeReach(P, c).halfW, reach: bladeReach(P, c).reach, top });
      // The drive lever on the driven column's bearing, with its stops
      pins.push(lever(g, open, xd, y, zl, rd, -QUARTER / 2, QUARTER, neck, T ? {} : { stop: zf1 }));
      // On individual supports each pole has its own mechanisms: the main one's shaft rises beside
      // the frame to a lever level with the column's, in a bearing on a bracket off the channel
      if (indiv) {
        const xm = -A / 2, ym = y + Math.max(rcol + 0.22, 0.43);   // clear of the pole lever
        const mb = mechBox(g, xm, ym, zl - 0.025, false, y + rcol);
        mechFittings(g, xm, ym, mb, zk - 0.005, open);
        if (esSides.length) keyLock(g, xm, ym, mb, keyAt === 0);
        g.box(xm, (y + CH.w / 2 + ym + 0.05) / 2, zk, 0.08, ym + 0.05 - y - CH.w / 2, 0.025, 'galv');
        g.cyl(xm, ym, zk - 0.005, 0.04, 0.035, 'galv');
        const mt = lever(g, open, xm, ym, zl, rd, -QUARTER / 2, QUARTER, 0.024);
        driveTrain(g, open, [xm, ym], mt, [pins[k]], xd + xoff, Math.max(mt[1], y + yAbove), zl, QUARTER);
        for (const s of esSides) {
          const ym = y - rcol - 0.2;
          keyLock(g, s * A / 2, ym, mechBox(g, s * A / 2, ym, zf0 - 0.08, true, y - rcol, s === line ? 'b' : 'a'), keyAt === s);
          rod(g, [s * A / 2, ym, zf0 - 0.08], [hinge(s), ym, zf0 - 0.08], 0.02);
          rod(g, [hinge(s), ym, zf0 - 0.08], [hinge(s), ym, zf1 + 0.06], 0.02);
          rod(g, [hinge(s), ym, zf1 + 0.06], [hinge(s), y + s * yo, zf1 + 0.06], 0.02);
        }
      }
    });
    if (sup) {
      // One motor mechanism on an end leg. Its shaft rises past the beam's end to a lever level
      // with the poles' levers, in a bearing on a post off the beam, and one interpole tube
      // carries every pole's lever round with it
      const ym = sup.y1 + sup.w / 2 + 0.22, xm = -A / 2, yb = sup.y1 + sup.w / 2;
      const mb = mechBox(g, xm, ym, zl - 0.025, false, sup.y1 + sup.w / 2);
      mechFittings(g, xm, ym, mb, zl - 0.09, open);
      if (esSides.length) keyLock(g, xm, ym, mb, keyAt === 0);
      g.box(xm, yb, zf0, 0.06, 0.06, zl - 0.085 - zf0, 'galv');                                  // bearing post
      g.box(xm, (yb + ym + 0.05) / 2, zl - 0.085, 0.08, ym + 0.05 - yb, 0.025, 'galv');
      g.cyl(xm, ym, zl - 0.09, 0.04, 0.035, 'galv');
      const mt = lever(g, open, xm, ym, zl, rd, -QUARTER / 2, QUARTER, 0.024);
      driveTrain(g, open, [xm, ym], mt, pins, xd + xoff, mt[1], zl, QUARTER);
      // The earthing switch drive on the other end leg, its shaft through the blade hinges
      for (const s of esSides) {
        const xe = s * A / 2, ye = sup.y0 - sup.w / 2 - 0.2;
        keyLock(g, xe, ye, mechBox(g, xe, ye, zf1 + 0.06, true, sup.y0 - sup.w / 2, s === line ? 'b' : 'a'), keyAt === s);
        rod(g, [xe, ye, zf1 + 0.06], [hinge(s), ye, zf1 + 0.06], 0.02);
        rod(g, [hinge(s), ye, zf1 + 0.06], [hinge(s), Math.max(...ctx.ph) + yo, zf1 + 0.06], 0.025);
      }
    }
    return { prims: g.p, term };
  },
});
