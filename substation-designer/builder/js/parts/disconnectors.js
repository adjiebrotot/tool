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
   the arms' reach (made from 72.5 kV).

   An integral earthing switch lies folded along the base frame, beside the column line, and
   rises to a fixed contact under the terminal it earths.

   Each switch stands in its normal state (its 'state' parameter, the same the single line
   diagram draws): its blades are solid in that position in the plan, the elevations and the 3D
   model, and dashed in the other, with the path they sweep (ISO 128-20 for the alternate
   position). A disconnector is normally closed, an earthing switch normally open.

   Each component is in a file of its own (disconnector.js, earthing-switch.js); this file
   holds the pieces they share. */

import { Detail, bolt, bolts, flangeDetail, placard } from './detail.js';
import { movePrim, cross } from '../geo.js';
import { rrect, strip } from './shapes.js';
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
   braids to the frame, not one (Hapam TEC). */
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
  const short = Lb < 0.38, xr = xh - s * Math.max(0.16, Lb - 0.22), za = zf1 - 0.045, hw = short ? gap + 0.03 : rE + 0.005, zc0 = zr - (short ? 0.049 : rE + 0.001);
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
  g.box(x0 + s * Lh / 2, y, zt - 0.1, Lh, 0.1, 0.03, 'alu');
  if (zpad) { g.box(xs, y, zt - 0.07, 0.03, 0.08, zpad - zt + 0.07, 'alu'); bolts(g, [-0.022, 0.022].map(v => [xs + s * 0.04, y + v, zt - 0.07]), [0, 0, 1], 0.01); }
  g.box(xh, (y + yc) / 2, zt - 0.1, 0.1, Math.abs(yc - y) + 0.1, 0.03, 'alu');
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
