/* Disconnectors and earthing switches (IEC 62271-102), drawn as the makers' outline drawings
   show them: a galvanised base frame on the support, the insulator columns on bearing housings
   in it, the current path on top, and the operating mechanisms in cabinets about 1.2 m up.

   Centre break: two columns turn, each carries an aluminium tube arm; the arms meet in the
   middle, a flat copper knife on one sliding between an upper and a lower row of spring-loaded
   fingers on the other. A crossed coupling rod between the two rotary pedestals makes the columns
   turn opposite ways, so the arms open together through 90 degrees and end parallel, at right
   angles to the base frame on the same side of the pole (EGP SGF, Hitachi Energy GW55). While
   they turn the knife moves sideways out of the fingers, so nothing may stand beside it.
   Double break: the centre column turns one blade with a knife at each end; the fixed contacts
   on the outer columns stand outside the circle the knives sweep, their fingers above and below
   the knife. Vertical break: the blade is hinged on a gearbox that bridges the hinge column and
   the operating insulator beside it, which turns a crank to lift the blade upright; its contact
   rod lies between fingers either side, open at the top, with guide horns. Pantograph: two lower
   arms on bearings on the gearbox (on the support insulator and the operating insulator), two
   upper arms pinned to them at the knees and to a head at the top; each upper arm turns back as
   far as its lower arm turns (seq in geo.js), so the head rises and falls straight and level. On
   the head two jaws close round a contact tube hung from the busbar: opening, they let go first
   and then the arms fold nearly flat. Its pedestal is set so the busbar falls inside the arms'
   reach (made from 72.5 kV).

   An integral earthing switch lies folded along the base frame, beside the column line, and
   rises to a fixed contact under the terminal it earths.

   Each switch stands in its normal state (its 'state' parameter, the same the single line
   diagram draws): its blades are solid in that position in the plan, the elevations and the 3D
   model, and dashed in the other, with the path they sweep (ISO 128-20 for the alternate
   position). A disconnector is normally closed, an earthing switch normally open.

   Each component is in a file of its own (disconnector.js, earthing-switch.js); this file
   holds the pieces they share. */

import { Detail, bolt, flangeDetail, placard } from './detail.js';
import { movePrim } from '../geo.js';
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
/* A corona shield ring whose axis is not vertical (round an arm or a contact), drawn as a closed
   tube so that it turns with the part it is on. */
export function ringAx(g, c, a, R, r, m = 'alu') {
  const u = Math.abs(a[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1];
  const v = [a[1] * u[2] - a[2] * u[1], a[2] * u[0] - a[0] * u[2], a[0] * u[1] - a[1] * u[0]];
  const pts = [];
  for (let i = 0; i <= 24; i++) { const t = 2 * Math.PI * i / 24; pts.push([0, 1, 2].map(j => c[j] + R * (u[j] * Math.cos(t) + v[j] * Math.sin(t)))); }
  return g.tube(pts, r, m);
}
/* A pantograph's arms have a fixed length: the closed scissor, gearbox to contact, by Um (m),
   from the makers' overall heights less the insulator (Hitachi Energy GW54, Hapam GSSB, SERW
   1SPJ, ZWAE TFP: about 2.3 m at 145 kV, 3.45 m at 245 kV, 4.5 m at 420 kV). */
export const PG_REACH = [[72.5, 1.8], [145, 2.3], [245, 3.45], [420, 4.5], [550, 5.2]];
/* How far an integral earthing switch's hinge stands out past the outer column (m), by Um (EGP
   SGF row G: 300 mm to 90 kV, 450 mm to 300 kV, 940 mm at 420 kV, 1100 mm at 550 kV). */
export const ES_G = Um => Um <= 90 ? 0.3 : Um <= 300 ? 0.45 : Um <= 420 ? 0.94 : 1.1;

/* An earthing blade on the base frame: hinged on a bracket at x = xh, lying folded along the
   frame toward -s (inward) at height zr when open, and standing vertical at xh to its fixed
   contact under the live part at height zt when closed. y is the pole line, yc the blade line
   (off to one side of the columns), xs the x of the live part the contact hangs from; closed
   draws it standing in the contact, the folded position dashed. */
export function earthBlade(g, o) {
  const { xh, s, y, yc, zf1, zt, xs, closed } = o, zr = zf1 + 0.16;
  // The tip stops clear under the jaw's top block and the bracket it hangs from
  const Lb = Math.min(o.Lb, zt - 0.16 - zr), zc = zr + Lb;
  const sy = Math.sign(yc - y) || 1;
  g.box(xh, (y + yc) / 2, zf1 - 0.08, 0.16, Math.abs(yc - y) + 0.12, 0.1, 'galv');            // bracket off the frame
  // The hinge: a block under the blade, two cheeks either side of its collar and the shaft through them
  g.box(xh, yc, zf1, 0.18, 0.14, zr - 0.051 - zf1, 'galv');
  for (const side of [-1, 1]) g.box(xh, yc + side * 0.055, zf1, 0.16, 0.02, zr + 0.06 - zf1, 'galv');
  g.cylAx([xh, yc - 0.075, zr], [xh, yc + 0.075, zr], 0.05, 'alu').pin = 1;                     // hinge shaft
  // The rest, a cradle that holds the folded blade
  const xr = xh - s * Math.max(0.19, Lb - 0.22);
  g.box(xr, yc, zf1 + 0.03, 0.06, 0.1, zr - 0.03 - zf1 - 0.03, 'galv');
  for (const side of [-1, 1]) g.box(xr, yc + side * 0.04, zr - 0.035, 0.06, 0.012, 0.045, 'galv');
  g.tube([[xh, yc - sy * 0.03, zr - 0.06], [xh, y, zf1 + 0.02]], 0.014, 'cu');                // earth braid to the frame
  const d = new Detail(g);
  for (const side of [-1, 1]) {
    bolt(g, [xh, yc + side * 0.075, zr], [0, side, 0], 0.024);
    bolt(g, [xh, yc + side * 0.046, zc + 0.02], [0, side, 0], 0.012);
    d.cylAx([xh, yc + side * 0.036, zc - 0.06], [xh, yc + side * 0.059, zc - 0.094], 0.009, 'cu');
  }
  // The fixed contact: a bracket from the live part and a jaw the blade tip enters
  if (Math.abs(xh - xs) > 0.05) g.box((xh + xs) / 2, y, zt - 0.1, Math.abs(xh - xs) + 0.1, 0.1, 0.06, 'alu');
  g.box(xh, (y + yc) / 2, zt - 0.1, 0.12, Math.abs(yc - y) + 0.1, 0.06, 'alu');
  g.box(xh, yc, zc + 0.04, 0.1, 0.1, Math.max(0.04, zt - 0.10 - zc), 'alu');
  for (const dy of [-0.036, 0.036]) g.box(xh, yc + dy, zc - 0.065, 0.09, 0.02, 0.115, 'cu');
  // The blade, folded along the frame (open) or standing in the jaw (closed), and the path the tip sweeps
  moving(g, !closed, { k: 'rot', p: [xh, yc, zr], a: [0, -s, 0], ang: QUARTER }, q => {
    q.tube([[xh, yc, zr], [xh, yc, zc]], 0.026, 'alu');
    const blade = new Detail(q);
    blade.cyl(xh, yc, zr, 0.039, 0.12, 'galv');
    blade.cyl(xh, yc, zc - 0.12, 0.028, 0.12, 'cu');
  }, !!o.tag);
  const pts = [];
  for (let i = 0; i <= 8; i++) { const a = Math.PI / 2 * i / 8; pts.push([xh - s * Lb * Math.cos(a), yc, zr + Lb * Math.sin(a)]); }
  sweep(g, pts);
}
