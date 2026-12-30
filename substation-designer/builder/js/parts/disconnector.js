/* Disconnector (ds): one component of the library, in a file of its own (library.js gathers them).
   What it shares with the other disconnectors and earthing switches is in disconnectors.js.

   Drawn after the makers' instruction books and outline tables: Hapam SGF 72.5 to 145 kV (centre
   break), Coelme CBD, TCB, SLOB and VR2D (centre, double and vertical break, pantograph), Southern
   States EV-2 (vertical break), Siemens Energy BC, EVL and DAL, GE Vernova S3CD and SX, Hitachi
   Energy GW55; the knee type after Hapam VKSBIII, Coelme OH, GE Vernova SPO, GE GW11A and Hitachi
   Energy GW57 (its own notes below). What the ratings do:
   - rated current: contact fingers, 4 at 1600 A, 6 at 2500 A, 10 at 3150 A, 12 at 4000 A (Hapam SGF);
     the blade tube; the foils round a turning head; the terminal pad, 80 x 20 mm with 4 holes to
     1600 A, 100 x 20 with 4 to 2500 A, 150 x 25 with 6 to 4000 A, 200 x 30 with 12 above (Coelme TCB, CBD);
   - short-time current: no fewer fingers than one for each 12.5 kA (Hapam: 4 fingers at 50 kA); the
     strength and so the girth of the post insulators, which carry 0.173 ip2 l / a
     besides the pull of the conductors (IEC 62271-102 Table 3; the force as Schneider CT 162 gives it); the earthing blade, its braids
     (one to 40 kA, two above) and the rain hood over its contact (Hapam TEC);
   - voltage: the column spacing and insulators (makers' tables), 4 frame bolts a foot to 170 kV and 8
     above, corona rings and shields from 245 kV and a second set from 300 kV. */

import { Detail, bolts, boltCircle, stays } from './detail.js';
import { def, STATE, SUPH, upH, r2, interp, DS_CB, DS_DB, DS_KN, SUPPORT, SUPPORT_UP, SUPSTYLE, MAT, Geo, insR, pedestal, support } from './common.js';
import { supportPlates, columnPlates, NUMBER } from './number-plates.js';
import { circle, strip, U, gusset } from './shapes.js';
import { cross, norm, sub } from '../geo.js';
import { clearanceN } from '../classes.js';
import { BUNDLE_SP } from './structures.js';
import { PG_REACH, colR, column, moving, mechBox, rod, ES_G, UP, QUARTER, sweep, arc, earthBlade, ringAx, loopOf, jaw,
  flat, clamp, hotR, girth, mechFittings, keyLock, CH, frame, seat, tubeClamp, flatEnd, termPadAt } from './disconnectors.js';

/* ---- Disconnector --------------------------------------------------------------------------
   Each pole: a base frame on the support, the insulator columns on bearings in it, the current
   path on top. A motor mechanism on the support turns the poles through a drive shaft and
   interpole rods. */
/* How far an open blade swings out across the phases from a pole's centre line, and the half width
   of a pole's live head, as the phase to phase check reads them (a centre or double break blade
   turns flat across the bay, a vertical break one stands up, a knee type's folds up between its own
   shields). The generator picks a variant by the same figures. */
export function bladeReach(P, c) {
  if (P.variant === 'kn') { const w = loopY(P, c) + 0.03; return { reach: Math.max(0.175, w), halfW: Math.max(0.175, w) }; }
  const reach = P.variant === 'vb' ? 0.25 : P.variant === 'db' ? P.A / 2 + 0.05 : P.A / 2 + 0.1;
  return { reach, halfW: c.Um >= 300 ? 0.34 : 0.15 };
}

/* ---- What the ratings size ------------------------------------------------------------------ */
/* Contact fingers on each side of a contact (or in each row of it), and the terminal pad (its width
   and thickness, its holes along and across at 44.5 mm). */
const fingersOf = (Ir, Ik) => Math.min(10, Math.max(Ir <= 1600 ? 2 : Ir <= 2500 ? 3 : Ir <= 3150 ? 5 : Math.ceil(Ir / 667), Math.ceil(Ik / 25 - 1e-9)));
const padOf = Ir => { const [, w, t, nx, ny] = [[1600, 0.08, 0.02, 2, 2], [2500, 0.1, 0.02, 2, 2], [4000, 0.15, 0.025, 2, 3], [Infinity, 0.2, 0.03, 3, 4]].find(r => Ir <= r[0]); return { w, t, nx, ny, p: 0.0445 }; };
/* The blade tube: its radius goes with the square root of the current it carries, and it is never
   thinner than the short-time current for its time allows (hotR). */
const bladeR = (c, Ir, Ik) => Math.min(0.1, Math.max((0.035 + 0.00008 * c.Um) * clamp(Math.sqrt(Ir / (c.Irf || 2000)), 0.8, 1.8), hotR(Ik, c.tk)));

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


/* ---- Pieces of a pole ----------------------------------------------------------------------- */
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
    });
    // (round the column's cap, under the terminal, so the lead's lug has the pad to itself)
    if (big) { g.ring(xc, y, zt - 0.07, 0.3, 0.035); stays(g, xc, y, zt - 0.005, zt - 0.07, 0.28); }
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
    // (below the terminal and the earth contact's arm, so the lead's lugs have the pad to themselves)
    g.ring(A / 2, y, zt - 0.15, 0.3, 0.035); stays(g, A / 2, y, zt, zt - 0.15, 0.28);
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

/* ---- Knee type ------------------------------------------------------------------------------- */
/* Two half-arms and a knee, all in the plane of the insulators: every disconnector sold as a knee
   type folds its arm upright on the hinge column (Coelme OH, whose arm "moves on a vertical plane";
   GE Vernova SPO, "in a vertical plane"; the outlines of Hapam VKSBIII and GE GW11A; the pictures of
   Hitachi Energy GW57 and Yongde GW17). None folds it out across the phases: the one switch found
   that folds flat is a side break for line poles, 69 to 138 kV (Cleaveland/Price RL-C, US 9,899,166).
   They are made from 72.5 kV (Yongde GW17), in Europe from 245 kV. The operating insulator stands
   outside the hinge column and turns a pair of bevel gears in a box on its head; their crank pushes a
   rod to a lever on the lower half's hub, straight in line with it at either end of the stroke, so no
   pull on the arm can drive it back. A rack and pinion in the knee turns the upper half back about
   twice as far as the lower one turns, so the jaw leaves its contact almost level and the arm ends
   upright beside itself. The knee's pin is under the arm, by half of what sets the two tubes apart
   when folded.
   The jaw's fingers close on the fixed contact, an upright copper tube held in a frame on the far
   column, only once they are round it: they part first when it opens (Coelme OH).
   Folded, it stands over its terminals by 1.7 to 2.1 m at 245 kV, 2.0 to 2.6 m at 362 kV, 2.3 to
   2.9 m at 420 kV and 2.7 to 3.5 m at 550 kV (Hapam, Coelme, both GE), 0.56 to 0.68 of the way from
   its hinge column to the fixed contact. Hapam's vertical break of the same spacing rises 2.7, 3.3,
   3.8 and 4.5 m, so its knee type stands 0.59 to 0.63 as high. At 126 kV the GW11A's table gives
   1.19 m; the arm drawn at 123 kV stands 1.04 m, by the proportion of the others.
   Both halves are the same length, as on the Hapam and the Coelme. The horns and the sizes under
   123 kV are judged. */
// Between the hinge column and the operating insulator beside it, their sheds clear: 0.40 m at 245 kV
// and 0.52 m at 550 kV (425 and 600 mm on the GE SPO)
const besideOf = (P, c) => { const r = insR(P.insH).r; return r2(r + Math.max(r, r * girth(c, P.Ik || c.Ik || 40, P.A)) + 0.08); };
/* The least spacing its three columns and a pair of half-arms take; and where none is typed, also
   what keeps the isolating distance (1.15 times N to 245 kV, IEC 62271-1's levels across it) between
   the folded jaw, which stands out by its row of fingers and its horn, and the fixed contact's
   column, or from 245 kV between the shield loops at either end. */
export function kneeLeast(P, c, typed) {
  const least = besideOf(P, c) + 0.65; if (typed) return r2(least);
  const N = clearanceN(c.Um, c.LI, c.SI).pe / 1000, rf = insR(P.insH).rc * girth(c, P.Ik, P.A) * 1.7 + 0.03;
  const ends = c.Um < 245 ? 0.08 + (P.horns === 'bt' ? 0.14 : 0) + rf : 0.53;
  return r2(Math.max(least, besideOf(P, c) + bladeR(c, P.Ir, P.Ik) + fingersOf(P.Ir, P.Ik) * 0.026 + ends + N * (c.Um <= 245 ? 1.15 : 1)));
}
/* How far its live parts stand off the pole's centre line: from 245 kV a pair of shield loops either
   side of each end, 0.75 m over them at 245 kV and 0.89 m above (Coelme OH; the GE SPO's are 0.5 m,
   0.8 m from 362 kV and 1.0 m at 550 kV). With an earthing switch they stand wider, clear of its
   blade beside the columns (judged). */
const loopY = (P, c) => (c.Um < 245 ? 0 : Math.max(c.Um < 300 ? 0.345 : 0.415, insR(P.insH).r * girth(c, P.Ik || c.Ik || 40, P.A) + (P.es && P.es !== 'none' ? 0.26 : 0.09)));
// A shield loop on edge: a tube bent to a rectangle with round corners, in the plane of the arm
function shieldLoop(q, x0, x1, z0, z1, y, r = 0.03) {
  const e = Math.min(x1 - x0, z1 - z0) * 0.36, pts = [];
  for (const [cx, cz, t0] of [[x1 - e, z0 + e, -1], [x1 - e, z1 - e, 0], [x0 + e, z1 - e, 1], [x0 + e, z0 + e, 2]]) for (let i = 0; i <= 4; i++) { const t = (t0 + i / 4) * QUARTER; pts.push([cx + e * Math.cos(t), y, cz + e * Math.sin(t)]); }
  return q.tube(loopOf(pts), r, 'alu');
}
/* How the arm goes: the crank's angle runs evenly with the insulator's and the lower half's follows
   from the rod's length. xo, zo the crank's shaft, H = [xh, zp] the hinge, rl the lever's length. */
function kneeDrive(xo, zo, xh, zp, rl) {
  const al = 75 * Math.PI / 180, end = t => [xh + rl * Math.cos(al + t), zp + rl * Math.sin(al + t)], [a, b] = [end(0), end(QUARTER)];
  const da = Math.hypot(a[0] - xo, a[1] - zo), db = Math.hypot(b[0] - xo, b[1] - zo), r = (da - db) / 2, L = (da + db) / 2;
  const p0 = Math.atan2(a[1] - zo, a[0] - xo), p1 = Math.atan2(b[1] - zo, b[0] - xo) + Math.PI, phi = f => p0 + (p1 - p0) * f;
  const pin = f => [xo + r * Math.cos(phi(f)), zo + r * Math.sin(phi(f))];
  const turn = f => { const q = pin(f), v = [q[0] - xh, q[1] - zp], n = Math.hypot(...v); return clamp((Math.atan2(v[1], v[0]) + 2 * Math.PI) % (2 * Math.PI) - Math.acos(clamp((rl * rl + n * n - L * L) / (2 * rl * n), -1, 1)) - al, 0, QUARTER); };
  return { al, r, L, p0, swing: p1 - p0, pin, turn, end };
}
function kneeType(g, y, o) {
  const { c, A, rb, nf, zt, open, hv, horns, R, xo, xh, Ik, yw } = o, d = new Detail(g), BACK = [0, -1, 0], hs = nf * 0.026;
  const rc = clamp(rb * 0.5, 0.018, 0.03), ru = Math.min(rb, Math.max(rb * 0.85, hotR(Ik, c.tk))), h = (rb + ru) / 2 + 0.015, rh = rb * 1.3;
  const zp = zt + r2(0.16 + 0.0002 * c.Um) + rh + 0.02, zo = zp - 0.02, xc = A / 2 - 0.05, l = (xc - xh) / 2, k = clamp(2 * l / 1.5, 0.4, 1), xk = xh + l, zk = zp - h;
  // Folded, the jaw hangs beside the hinge, clear of the lower half's clamp
  const beside = rb + hs / 2 + 0.075, lean = Math.asin(clamp((beside - 2 * h) / l, 0, 0.6)), ratio = (Math.PI - lean) / QUARTER;
  const yl = Math.max(0.07, rb * 0.8), yr = yl + 0.027, yk = yr + 0.035, ww = 2 * (yk + 0.02), zw = zt + 0.1, xg0 = xo - 0.2, xg1 = xh + 0.15;
  const rl = rh + 0.06, M = kneeDrive(xo, zo, xh, zp, rl), N = 12, S3 = [-1, 1];
  // The tray over the two columns, the hinge's cheeks on it and the bevel gears' box
  flat(g.box((xg0 + xg1) / 2, y, zt, xg1 - xg0, ww, zw - zt, 'alu'));
  d.ext([xg0, y, zt + 0.004], [1, 0, 0], xg1 - xg0, U(ww, zw - zt - 0.004, 0.012, 0.011), 'alu', { u: UP });
  for (const x of [xg0 + 0.005, xg1 - 0.005]) d.box(x, y, zt + 0.004, 0.01, ww - 0.02, zw - zt - 0.02, 'alu');
  const cheek = [[-0.11, zt + 0.02 - zp], [0.11, zt + 0.02 - zp], [0.055, 0.01], [0.04, 0.04], [0, 0.056], [-0.04, 0.04], [-0.055, 0.01]];
  for (const s of S3) {
    flat(g.box(xh, y + s * yk, zw, 0.13, 0.018, zp - zw + 0.056, 'alu'));
    d.ext([xh, y + s * yk - 0.009, zp], [0, 1, 0], 0.018, cheek.map(([x, z]) => [-x, z]), 'alu', { u: [-1, 0, 0] });
    g.cylAx([xh, y + s * (yk + 0.009), zp], [xh, y + s * (yk + 0.026), zp], 0.045, 'alu');       // rotary contact's cover
    boltCircle(g, [xh, y + s * (yk + 0.026), zp], 0.032, 5, [0, s, 0], 0.007);
  }
  g.cylAx([xh, y - yk, zp], [xh, y + yk, zp], 0.026, 'steel').pin = 1;
  const gb = yl - 0.016, hg = zo + 0.07 - zt - 0.016;
  flat(g.box(xo, y, zw, 0.18, 2 * gb, zo + 0.07 - zw, 'alu'));
  d.ext([xo, y - gb, zt + 0.016], [0, 1, 0], 2 * gb, [[-0.095, 0], [0.095, 0], [0.095, 0.02], [0.08, 0.035], [0.08, hg - 0.045], [0.05, hg], [-0.05, hg], [-0.08, hg - 0.045], [-0.08, 0.035], [-0.095, 0.02]].map(([a, b]) => [-a, b]), 'alu', { u: [-1, 0, 0] });
  d.cylAx([xo, y - gb - 0.012, zo], [xo, y - gb, zo], 0.05, 'alu');
  boltCircle(g, [xo, y - gb - 0.012, zo], 0.038, 6, BACK, 0.007);
  d.cylAx([xo, y + gb, zo], [xo, y + yl - 0.012, zo], 0.03, 'alu').pin = 1;                       // the crank shaft's bearing
  termPad(g, xo, y, zt + 0.06, -1, R, 0.19);
  // The crank, its rod and the lower half of the arm
  const c0 = M.pin(0), e0 = M.end(0);
  const ax = (q, p, y0, y1, r, m = 'galv') => q.cylAx([p[0], y + y0, p[1]], [p[0], y + y1, p[1]], r, m);
  moving(g, open, { k: 'rot', p: [xo, y, zo], a: BACK, ang: M.swing }, q => {
    const D = new Detail(q);
    ax(D, [xo, zo], yl - 0.012, yl + 0.012, 0.036).pin = 1;
    D.ext([xo, y + yl - 0.007, zo], [0, 1, 0], 0.014, armOutline(0.03, M.r, 0.044, 0.023), 'galv', { u: [Math.cos(M.p0), 0, Math.sin(M.p0)] });
    ax(D, c0, yl - 0.007, yr + 0.015, 0.012, 'steelw').pin = 1;
  });
  moving(g, open, follow(f => { const p = M.pin(f); return [p[0], y + yr, p[1]]; }, f => { const p = M.end(M.turn(f)); return [p[0], y + yr, p[1]]; }, 16), q => {
    const D = new Detail(q), v = [(e0[0] - c0[0]) / M.L, (e0[1] - c0[1]) / M.L], on = t => [c0[0] + v[0] * t, y + yr, c0[1] + v[1] * t];
    for (const p of [c0, e0]) ax(D, p, yr - 0.011, yr + 0.011, 0.022).pin = 1;
    D.cylAx(on(0.018), on(M.L - 0.018), 0.011, 'galv');
    D.cylAx(on(M.L * 0.5 - 0.045), on(M.L * 0.5 + 0.045), 0.015, 'galv').hex = true;
  });
  const low = through([xh, y, zp], BACK, M.turn, N), up = [...low, ...through([xk, y, zk], BACK, f => -ratio * M.turn(f), N)];
  const a = h + 0.015, sl = 0.1 * k, wy = rb + 0.012, tk = 0.014, re = h * 0.95, rk = re * 0.62;
  moving(g, open, { k: 'seq', steps: low }, q => {
    const D = new Detail(q);
    ax(q, [xh, zp], -yk + 0.012, yl - 0.009, rh, 'alu');                                         // hub
    ax(q, [xh, zp], yl - 0.009, yk - 0.012, 0.042, 'alu');
    D.ext([xh, y + yl - 0.007, zp], [0, 1, 0], 0.014, armOutline(0.036, rl, 0.05, 0.024), 'galv', { u: [Math.cos(M.al), 0, Math.sin(M.al)] });   // its lever
    ax(D, e0, yl - 0.007, yr + 0.015, 0.012, 'steelw').pin = 1;
    tubeClamp(q, [xh + rh * 0.6, y, zp], [1, 0, 0], Math.min(0.24, l * 0.3), rb, 2);
    q.tube([[xh, y, zp], [xk - a, y, zp]], rb, 'alu');                                           // the balance spring lies in it
    // The knee: a socket on the tube's end, a plate either side down to the pin, a contact's cover on each
    D.cylAx([xk - a - sl, y, zp], [xk - a, y, zp], rb + 0.01, 'alu');
    const out = [[-a - sl * 0.9, h - rb * 0.6], ...Array.from({ length: 13 }, (_, i) => { const t = (-160 + i * 17.5) * Math.PI / 180; return [re * Math.cos(t), re * Math.sin(t)]; }), [re * 0.45, h + rb * 0.6], [-a - sl * 0.9, h + rb * 0.6]];
    for (const s of S3) {
      D.ext([xk, y + s * (wy + tk / 2) + tk / 2, zk], BACK, tk, out, 'alu', { u: [1, 0, 0] });
      ax(D, [xk, zk], s * (wy + tk), s * (wy + tk + 0.018), re * 0.74, 'alu');
      boltCircle(q, [xk, y + s * (wy + tk + 0.018), zk], re * 0.55, 5, [0, s, 0], 0.007);
    }
    ax(D, [xk, zk], -wy - tk, wy + tk, 0.02, 'steel').pin = 1;
    flat(ax(q, [xk, zk], -wy - tk, wy + tk, re, 'alu'));
    if (yw) for (const s of S3) {
      const yy = s * (wy + tk + 0.11), z0 = zk - re - 0.07, z1 = zp + rb + 0.09;
      shieldLoop(q, xk - 0.3, xk + 0.24, z0, z1, y + yy, 0.025);
      ax(D, [xk, zk], s * (wy + tk + 0.018), yy, 0.011, 'alu');
      D.cylAx([xk, y + yy, z0], [xk, y + yy, z1], 0.011, 'alu');
    }
  });
  // The upper half: the knee's eye between the plates, its tube and the block the fingers hang on
  const Lr = 0.11 * k, hold = 0.08 * k, xj = xc - Lr - hold, xt = xj - 0.07 * k, rp = rc + 0.003, xp = xj + hold * 0.3, tf = 0.006, xn = xc - 0.04;
  moving(g, open, { k: 'seq', steps: up }, q => {
    const D = new Detail(q), zh = hs / 2 + 0.006;
    ax(D, [xk, zk], -wy + 0.004, wy - 0.004, rk, 'alu');
    D.ext([xk, y + wy * 0.6, zk], BACK, wy * 1.2, [[0, -rk], [a + sl * 0.8, h - ru * 0.7], [a + sl * 0.8, h + ru * 0.7], [a * 0.35, h + ru * 0.7], [-rk * 0.7, rk * 0.7]], 'alu', { u: [1, 0, 0] });
    D.cylAx([xk + a, y, zp], [xk + a + sl, y, zp], ru + 0.01, 'alu');
    q.tube([[xk + a, y, zp], [xt, y, zp]], ru, 'alu');
    flatEnd(q, [xt, y, zp], [1, 0, 0], xj - xt, ru, [0, 1, 0], rc - 0.006, zh);
    D.ext([xj, y, zp], [1, 0, 0], hold * 0.75, [[-rc + 0.006, -zh], [rc - 0.006, -zh], [rc - 0.006, zh], [-rc + 0.006, zh]], 'alu', { u: [0, 1, 0] });
    // The fingers' pins, between a plate over the block and one under it
    for (const s of S3) {
      D.ext([xj, y, zp + s * (zh + 0.003) - 0.003], UP, 0.006, [[-0.006, -rc - 0.014], [hold * 0.6, -rc - 0.014], [hold * 0.6, rc + 0.014], [-0.006, rc + 0.014]], 'alu', { u: [1, 0, 0] });
      D.cylAx([xp, y + s * rp, zp - zh - 0.012], [xp, y + s * rp, zp + zh + 0.012], 0.006, 'steelw').pin = 1;
    }
    flat(q.tube([[xj, y, zp], [xc + rc, y, zp]], rc + 0.008, 'cu'));
    // The horn: up from the finger block and aside, so that it passes beside the fixed contact's
    // frame and horn as the jaw tilts
    if (horns) horn(q, [[xj + 0.006, y, zp + zh], [xj + 0.006, y, zp + zh + 0.02], [xj + 0.006, y + 0.056, zp + zh + 0.05], [xn, y + 0.056, zp + zh + 0.09]]);
  });
  for (const s of S3) moving(g, open, { k: 'seq', steps: [...up, { p: [xp, y + s * rp, zp], a: UP, ang: s * 0.13, t0: 0, t1: 0.16 }] }, q => {
    const D = new Detail(q), path = [[xj + hold * 0.1, rc + tf / 2], [xc - rc * 1.5, rc + tf / 2], [xc + rc * 0.8, rc + tf / 2], [xc + rc + 0.022 * k, rc + 0.012]].map(([x, v]) => [x, s * v]), F = strip(path, tf);
    for (let i = 0; i < nf; i++) D.ext([0, y, zp + (i - nf / 2 + 0.08) * 0.026], UP, 0.026 * 0.84, F, 'cu', { u: [1, 0, 0] });
    const slab = (x0, x1, v0, v1, m) => D.ext([(x0 + x1) / 2, y + s * (v0 + v1) / 2, zp - hs / 2], UP, hs, [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([p, r]) => [p * (x1 - x0) / 2, r * (v1 - v0) / 2]), m, { u: [1, 0, 0] });
    slab(xj + hold * 0.12, xj + hold * 0.95, rc + tf, rc + tf + 0.006, 'steel');                   // the clamp plate over their roots
    D.bolts(Array.from({ length: Math.max(1, Math.round(hs / 0.06)) }, (_, i, n = Math.max(1, Math.round(hs / 0.06))) => [xj + hold * 0.62, y + s * (rc + tf + 0.006), zp + hs * ((i + 0.5) / n - 0.5)]), [0, s, 0], 0.009);
    // A leaf spring that presses each finger on the tube
    slab(xc - rc * 1.5 - 0.02 * k, xc - rc * 1.5, rc + tf, rc + tf + 0.005, 'steelw');
  });
  // The fixed contact: the copper tube, the frame that holds it and the post on the column's cap
  const hb = hs / 2 + 0.055, xu = xc + rc + 0.09, zf = zp - hb - 0.025, lip = Math.min(0.035, rc + 0.01);
  g.cyl(xc, y, zp - hb - 0.004, rc, 2 * hb + 0.008, 'cu');
  flat(g.box((xc + xu) / 2, y, zf, xu - xc + 0.06, 0.06, 0.025, 'alu')); flat(g.box(xu, y, zp - hb, 0.03, 0.06, 2 * hb, 'alu')); flat(g.box((xc + xu) / 2, y, zp + hb, xu - xc + 0.06, 0.06, 0.022, 'alu'));
  d.ext([0, y + 0.03, zp], BACK, 0.06, [[xc - lip, -hb - 0.025], [xu + 0.018, -hb - 0.025], [xu + 0.018, hb + 0.01], [xu + 0.006, hb + 0.022], [xc - lip, hb + 0.022], [xc - lip, hb], [xu - 0.018, hb], [xu - 0.018, -hb], [xc - lip, -hb]], 'alu', { u: [1, 0, 0] });
  for (const z of [zp + hb + 0.022, zf]) { const s = z > zp ? 1 : -1; bolts(g, [[xc, y, z]], [0, 0, s], 0.012); }   // its end screws
  flat(g.cyl(A / 2, y, zt, 0.13, 0.1, 'alu'));
  d.rev([A / 2, y, zt], UP, [[0, o.rf - 0.004], [0.014, o.rf - 0.004], [0.014, 0.08], [0.05, 0.055], [zf - zt - 0.03, 0.05], [zf - zt - 0.01, 0.07], [zf - zt + 0.001, 0.07], [zf - zt + 0.001, 0]], 'alu');
  termPad(g, A / 2, y, zt + 0.06, 1, R, 0.05);
  // Its horn: up from the frame's back and over the arm's
  if (horns) { const z1 = zp + hb + 0.022, zz = zp + hs / 2 + 0.16; horn(g, [[xu, y, z1 - 0.004], [xu, y, zz - 0.04], [xu - 0.04, y, zz], [xn - 0.05, y, zz]]); d.box(xu, y, z1, 0.05, 0.04, 0.014, 'cu'); }
  /* The shield loops, on edge either side of the hinge and of the fixed contact, on bars off the tray
     and the frame: the folded arm stands between one pair and its jaw closes between the other */
  if (yw) for (const s of S3) {
    const yy = y + s * yw, za = zt - 0.1, xr = xh + beside + hs / 2 + 0.12;
    shieldLoop(g, xo - 0.24, xr, za, zp + 0.28, yy);
    for (const x of [xo, xh]) { d.cylAx([x, y + s * (ww / 2 - 0.01), zt + 0.05], [x, yy, zt + 0.05], 0.012, 'alu'); d.cylAx([x, yy, za], [x, yy, zp + 0.28], 0.012, 'alu'); }
    shieldLoop(g, A / 2 - 0.26, A / 2 + 0.24, za, zp + hb + 0.15, yy);
    for (const z of [zf + 0.012, zp + hb + 0.01]) d.cylAx([xu, y + s * 0.025, z], [xu, yy, z], 0.012, 'alu');
    d.cylAx([xu, yy, za], [xu, yy, zp + hb + 0.15], 0.012, 'alu');
  }
  // The ways the knee and the jaw go (coarse enough that the elevations keep the top point)
  const go = (f, x, z) => { const t = M.turn(f), T = -ratio * t, u = [x - xk, z - zk], v = [xk + u[0] * Math.cos(T) - u[1] * Math.sin(T) - xh, zk + u[0] * Math.sin(T) + u[1] * Math.cos(T) - zp]; return [xh + v[0] * Math.cos(t) - v[1] * Math.sin(t), y, zp + v[0] * Math.sin(t) + v[1] * Math.cos(t)]; };
  for (const [x, z] of [[xk, zk], [xc, zp]]) sweep(g, Array.from({ length: 9 }, (_, i) => go(i / 8, x, z)));
  return zp + l + (yw ? 0.265 : re + 0.01);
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
/* The fixed contact: a copper tube hung from the busbar in loops of aluminium strip that let the
   busbar grow, sag and swing without pulling on the arms (Coelme 353 DS). It hangs level, square to
   the arms, so under a busbar that falls away from its strings one hanger is cut longer than the
   other. hang { on: [[dx, dy, z], [dx, dy, z]], n, r }: where the busbar's conductor passes the two
   hangers (off each in plan, and its height), how many conductors it has and the radius of one. A
   bundle carries each hanger on a yoke across its (lower) conductors; a busbar that runs the way the
   arms open carries both on one yoke along the contact. */
export const HANGER = 0.42;
// From the busbar's conductors down to the contact: room for a loop under the clamp of a conductor of radius r
const dropOf = r => 0.35 + Math.max(0, r - 0.03), LOWER = n => (n >= 4 ? BUNDLE_SP / 2 : 0);
const contactZ = H => Math.min(H.on[0][2], H.on[1][2]) - LOWER(H.n) - dropOf(H.r);
function fixedContact(g, x, y, zfx, rw, { Ir, hv, hang }) {
  const H = hang || { on: [[0, 0, zfx + 0.35], [0, 0, zfx + 0.35]], n: 1, r: 0.015 }, d = new Detail(g), k = Math.max(1, (H.r + 0.03) / 0.06), hw = 0.06 * k;
  const at = H.on.map(([dx, dy, z], i) => [x + dx, y + (i ? 1 : -1) * HANGER + dy, z - LOWER(H.n)]), along = Math.abs(H.on[0][1]) > HANGER / 2;
  // The busbar's clamp at p, two halves round a conductor that runs along w, a bolt through their ears on either side
  const clamp2 = (p, w) => {
    flat(g.box(p[0], p[1], p[2] - hw, along ? 0.08 : 2 * hw, along ? 2 * hw : 0.08, 2 * hw, 'alu'));
    const u = norm([w[1], -w[0], 0]), v = cross(w, u);
    d.ext(p.map((q, i) => q - w[i] * 0.04), w, 0.08, [[-0.06, -0.035], [-0.035, -0.06], [0.035, -0.06], [0.06, -0.035], [0.06, -0.013], [0.092, -0.013], [0.092, 0.013], [0.06, 0.013], [0.06, 0.035], [0.035, 0.06], [-0.035, 0.06], [-0.06, 0.035], [-0.06, 0.013], [-0.092, 0.013], [-0.092, -0.013], [-0.06, -0.013]].map(q => q.map(m => m * k)), 'alu', { u });
    bolts(g, [-0.076, 0.076].map(e => p.map((q, i) => q + u[i] * e * k + v[i] * 0.013 * k)), v, 0.012);
  };
  const tops = at.map((p, i) => [x, y + (i ? 1 : -1) * HANGER, p[2]]);
  if (along) {
    const m = at[0].map((q, i) => (q + at[1][i]) / 2), side = H.n > 1 ? [-1, 1].map(s => s * BUNDLE_SP / 2) : [0], zy = m[2] - hw - 0.025;
    for (const s of side) clamp2([m[0], m[1] + s, m[2]], [1, 0, 0]);
    g.box(m[0], y, zy - 0.03, 0.02, 2 * HANGER + 0.08, 0.06, 'alu');
    tops.forEach(p => { p[2] = zy; });
  } else {
    const w = norm(sub(at[1], at[0]));
    for (const p of at) {
      for (const s of H.n > 1 ? [-1, 1] : [0]) clamp2([p[0] + s * BUNDLE_SP / 2, p[1], p[2]], w);
      if (H.n > 1) g.box(p[0], p[1], p[2] - 0.03, BUNDLE_SP - 2 * H.r, 0.02, 0.06, 'alu');
    }
  }
  g.cylAx([x, y - 0.5, zfx], [x, y + 0.5, zfx], rw, 'cu');
  tops.forEach((t, i) => {
    const yy = t[1], z1 = t[2] - (along || H.n > 1 ? 0.025 : hw - 0.005);
    flat(g.cylAx([x, yy, zfx], [x, yy, z1], 0.018, 'alu'));
    if (z1 > zfx + 0.3) d.cylAx([x, yy, zfx + 0.29], [x, yy, z1], 0.018, 'alu');                  // what is left of the hanger, cut to the sag there
    d.ext([x, yy - 0.025, zfx + 0.16], [0, 1, 0], 0.05, circle(0.135, 28), 'cond', { u: [1, 0, 0], holes: [circle(0.128, 28)] });
    if (Ir > 2500) d.ext([x, yy - 0.025, zfx + 0.151], [0, 1, 0], 0.05, circle(0.119, 28), 'cond', { u: [1, 0, 0], holes: [circle(0.112, 28)] });
    d.box(x, yy, zfx - 0.04, 0.08, 0.06, 0.08, 'alu');
    if (hv) d.sph(x, y + (i ? 0.5 : -0.5), zfx, 0.045, 'alu');
  });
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
  fixedContact(g, x, y, zfx, rw, { Ir, hv: o.hv, hang: o.hang });
  if (big) { g.ring(x, y, zh - 0.12, 0.3, 0.035); stays(g, x, y, zh - 0.02, zh - 0.12, 0.28); }
  return S.miss < 1e-6 ? 0 : S.miss;
}

def({
  type: 'ds', name: 'Disconnector', short: 'Disconnector', group: 'switch', desig: 'Q1', role: 'series', kind: 'bay', reachesBus: P => P.variant === 'pg',
  params: [
    { k: 'variant', label: 'Type', opts: [['cb', 'Centre break'], ['db', 'Double break'], ['vb', 'Vertical break'], ['pg', 'Pantograph'], ['kn', 'Knee type']], def: c => c.dsType || 'cb', tipOpts: {
      cb: 'the open blades swing across the bay, so it needs the widest phase spacing.',
      db: 'the blade opens at both ends and swings to either side of the pole.',
      vb: 'allows tight phase spacing, but needs height above it.',
      pg: 'reaches up to the busbar right above it, so the poles stand on a diagonal. Made from 72.5 kV.',
      kn: 'the arm folds up over its own insulators, about two thirds as high as a vertical break. Made from 72.5 kV.' } },
    STATE('ds'),
    { ...SUPH, def: upH },
    { k: 'insH', label: 'Insulator height', unit: 'm', min: 0.3, max: 6, step: 0.05, def: (c, P) => r2(interp(P.variant === 'db' ? DS_DB : DS_CB, c.Um)[2] / 1000) },
    { k: 'A', label: 'Column spacing', unit: 'm', min: 0.4, max: 9, step: 0.05, def: (c, P) => r2((P.variant === 'db' ? interp(DS_DB, c.Um)[0] : P.variant === 'pg' ? 600 : interp(P.variant === 'kn' ? DS_KN : DS_CB, c.Um)[0]) / 1000), when: P => P.variant !== 'pg', tip: 'Between the outer columns of one pole.' },
    { k: 'es', label: 'Earthing switch', when: P => P.variant !== 'pg', opts: [['none', 'None'], ['a', 'On the busbar side'], ['b', 'On the line side'], ['both', 'Both sides']], def: () => 'none' },
    ...['a', 'b'].map(side => ({
      k: 'earth' + side.toUpperCase(), label: side === 'a' ? 'Bus side earth' : 'Line side earth',
      opts: [['open', 'Open'], ['closed', 'Closed']], def: () => 'open',
      when: P => P.variant !== 'pg' && (P.es === side || P.es === 'both'),
      tip: 'Closes only with the main blades open.'
    })),
    { k: 'horns', label: 'Arcing horns', when: P => P.variant !== 'pg', opts: [['none', 'None'], ['bt', 'Bus-transfer horns']], def: () => 'none', tip: 'For opening bus-transfer, charging or magnetising currents (IEC 62271-102 Annex B).' },
    { k: 'Ir', label: 'Rated current', unit: 'A', min: 50, max: 12000, step: 50, def: c => c.Irf || 2000, tip: 'Sizes the blade and its contacts.' },
    { k: 'Ik', label: 'Short-time current', unit: 'kA', min: 1, max: 125, step: 1, def: c => c.Ik || 40, tip: 'Sizes the post insulators, the contacts and the earthing blades.' },
    { k: 'support', label: SUPPORT.label, opts: SUPPORT_UP.opts, tip: SUPPORT_UP.tip, def: (c, P) => P.variant === 'pg' || c.Um >= 300 ? 'individual' : c.busType === 'rack' ? 'beam' : 'common' },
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
        const hang = busZ == null ? null : ctx.link.on ? { on: ctx.link.on[k], n: ctx.link.n, r: ctx.link.r } : { on: [[0, 0, busZ], [0, 0, busZ]], n: 1, r: 0.015 };
        const zfc = hang && contactZ(hang);
        const zi2 = zfc != null ? Math.max(zi, zfc - 0.09 - reach - 0.38 - C) : zi;
        const zf1p = zi2 - bh, zf0p = zf1p - fh, neck = 0.05 + 0.00005 * c.Um;
        const rc = pedestal(g, x, y, zf0p, style, colR(zf0p, c));
        columnPlates(g, { x, y, h: zf0p, style, r: colR(zf0p, c) }, k, { under: k === 1 ? NUMBER : null });
        frame(g, y, x - 0.6, x + 0.3, zf0p, fh, [x], [[x - 0.59, x - 0.25], [x - 0.2, x + 0.2]], c, 0.15);
        seat(g, x, y, zf1p, bh, rf, false);
        seat(g, x - 0.45, y, zf1p, bh, ro.rc * 1.7 + 0.03, true, neck, zf1p + 0.068);
        column(g, x, y, zi2, C, ri, P.mat);
        column(g, x - 0.45, y, zi2, C, ro, P.mat);                                                // operating insulator
        const zh = zi2 + C, zfx = zfc != null ? zfc : zh + 0.47 + reach;
        const gap = pantograph(g, x, y, { c, open, big, hv, zh, zfx, reach, R, Ir, nf, hang });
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
        term.push({ a: [x, y, busZ ?? zfx + 0.35], b: [x + 0.6, y, zh + 0.19] });
        ctx.live.push({ k, lowZ: zh, insBase: zi2, halfW: 0.35, reach: 0.5, contactGap: gap });
      });
      return { prims: g.p, term, land: { h: R.t / 2 } };
    }

    // A vertical break's operating insulator stands beside its hinge column, clear of its sheds. It
    // carries the drive's torque and no pull, so the short-time current leaves its girth alone. A knee
    // type's stands outside its hinge column (at xh), which has a leg of the support under it
    const kn = P.variant === 'kn', xo = kn ? -A / 2 : -A / 2 + r2(r0.r + Math.max(r0.r, ri.r) + 0.08), slim = x => (kn || P.variant === 'vb') && x === xo, rfx = x => (slim(x) ? r0.rc * 1.7 + 0.03 : rf);
    const xh = kn ? xo + besideOf(P, c) : -A / 2, legs = [xh, A / 2], legAt = s => legs[s < 0 ? 0 : 1];
    const cols = P.variant === 'db' ? [-A / 2, 0, A / 2] : P.variant === 'vb' ? [-A / 2, xo, A / 2] : kn ? [xo, xh, A / 2] : [-A / 2, A / 2];
    const rotating = P.variant === 'cb' ? cols : P.variant === 'db' ? [0] : [xo];
    const line = ctx.lineSide || 1;
    const esSides = P.es === 'both' ? [-1, 1] : P.es === 'a' ? [-line] : P.es === 'b' ? [line] : [];
    // Where the interlock key is: in the main mechanism's lock, unless the main blades are open and
    // an earthing switch is closed, whose drive then holds it (0 for the main mechanism)
    const keyAt = (open && esSides.find(s => P[s === line ? 'earthB' : 'earthA'] === 'closed')) || 0;
    const G = ES_G(c.Um), Ga = kn ? Math.max(G, 0.5) : G, hinge = s => s * (A / 2 + (s < 0 ? Ga : G));   // (past a knee type's drive rods, which run on that side)
    const xL = -(A / 2 + (esSides.includes(-1) ? Ga + 0.1 : 0.25)), xR = A / 2 + (esSides.includes(1) ? G + 0.1 : 0.25);
    const yo = ri.r + 0.14;                              // the earthing blade lies this far off the column line
    const xd = P.variant === 'db' ? 0 : rotating[0];     // the column the mechanism drives
    const sup = indiv ? null : support(g, ctx, P, legs, zf0);
    supportPlates(g, ctx, { supStyle: style }, sup, legs, zf0, { r: colR(zf0, c) });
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
    /* A knee type's insulator is the outermost: its levers and their run stand outside it, the other
       way round, between its flange and the hinge of an earthing blade on that side, whose rest moves
       in beside the insulator where it would stand in their way. */
    const way = kn ? -1 : 1, a0 = kn ? Math.PI + QUARTER / 2 : -QUARTER / 2;
    let restA = null;
    if (kn) for (let r = 0.3; r >= 0.16; r = r2(r - 0.01)) {
      rd = r; xoff = Math.max(r * Math.SQRT1_2, hug); restA = Math.max(0.16, Lb - 0.22);
      const u0 = xoff - 0.07, u1 = xoff + r * (1 - Math.SQRT1_2) + 0.07, free = q => Ga - q < u0 || Ga - q > u1, near = Ga - u0 + 0.005;
      if (!esSides.includes(-1) || u1 < Ga - 0.07 && (free(restA) || (near < Lb - 0.15 && (restA = near)))) break;
    }
    // The mechanism's cross tube runs beyond a rest on its own side
    const yAbove = rests.some(t => t.y > 0) ? yo + 0.08 : 0.21;
    // The seat plates on the frame, one under columns that stand close together
    const seats = P.variant === 'vb' || kn ? [[-A / 2 - 0.2, (kn ? xh : xo) + 0.2], [A / 2 - 0.2, A / 2 + 0.2]] : cols.map(x => [x - 0.2, x + 0.2]);
    const pole = { cb: centreBreak, db: doubleBreak, vb: verticalBreak, kn: kneeType }[P.variant];
    ctx.ph.forEach((y, k) => {
      let rcol = 0;
      if (indiv) for (const x of legs) rcol = pedestal(g, x, y, zf0, style, colR(zf0, c));
      frame(g, y, xL, xR, zf0, fh, legs, seats, c);
      for (const x of cols) {
        seat(g, x, y, zf1, bh, rfx(x), rotating.includes(x), neck, zl + 0.018);
        column(g, x, y, zi, C, slim(x) ? r0 : ri, P.mat);
      }
      if (T) tieRod(g, open, y, A, zf1, T);
      const top = pole(g, y, { c, A, rb, nf, zt, zb, open, big, hv, horns, hLo, hHi, R, Ir, rf, xo, xh, Ik, yw: kn ? loopY(P, c) : 0 });
      // Integral earthing switches: one per side, on opposite sides of the frame
      const zpad = zt + (P.variant === 'cb' ? 0.05 : 0.06);
      for (const s of esSides) earthBlade(g, { xh: hinge(s), s, y, yc: y + s * yo, zf1, zt, xs: s * (A / 2 + rf + 0.065), Lb, closed: P[s === line ? 'earthB' : 'earthA'] === 'closed', zr, r: rE, heavy: Ik > 40, zpad: zpad - R.t / 2, rest: s < 0 ? restA : null });
      term.push({ a: [-(A / 2 + 0.34), y, zpad], b: [A / 2 + 0.34, y, zpad] });
      ctx.live.push({ k, lowZ: zt, insBase: zi, halfW: bladeReach(P, c).halfW, reach: bladeReach(P, c).reach, top });
      // The drive lever on the driven column's bearing, with its stops
      pins.push(lever(g, open, xd, y, zl, rd, a0, way * QUARTER, neck, T ? {} : { stop: zf1 }));
      // On individual supports each pole has its own mechanisms: the main one's shaft rises beside
      // the frame to a lever level with the column's, in a bearing on a bracket off the channel
      if (indiv) {
        const xm = legs[0], ym = y + Math.max(rcol + 0.22, 0.43);   // clear of the pole lever
        const mb = mechBox(g, xm, ym, zl - 0.025, false, y + rcol);
        mechFittings(g, xm, ym, mb, zk - 0.005, open, way);
        if (esSides.length) keyLock(g, xm, ym, mb, keyAt === 0);
        g.box(xm, (y + CH.w / 2 + ym + 0.05) / 2, zk, 0.08, ym + 0.05 - y - CH.w / 2, 0.025, 'galv');
        g.cyl(xm, ym, zk - 0.005, 0.04, 0.035, 'galv');
        const mt = lever(g, open, xm, ym, zl, rd, a0, way * QUARTER, 0.024);
        driveTrain(g, open, [xm, ym], mt, [pins[k]], xd + way * xoff, Math.max(mt[1], y + yAbove), zl, way * QUARTER);
        for (const s of esSides) {
          const ym = y - rcol - 0.2;
          keyLock(g, legAt(s), ym, mechBox(g, legAt(s), ym, zf0 - 0.08, true, y - rcol, s === line ? 'b' : 'a'), keyAt === s);
          rod(g, [legAt(s), ym, zf0 - 0.08], [hinge(s), ym, zf0 - 0.08], 0.02);
          rod(g, [hinge(s), ym, zf0 - 0.08], [hinge(s), ym, zf1 + 0.06], 0.02);
          rod(g, [hinge(s), ym, zf1 + 0.06], [hinge(s), y + s * yo, zf1 + 0.06], 0.02);
        }
      }
    });
    if (sup) {
      // One motor mechanism on an end leg. Its shaft rises past the beam's end to a lever level
      // with the poles' levers, in a bearing on a post off the beam, and one interpole tube
      // carries every pole's lever round with it
      // (under a beam across the bay, on the leg's inner face: the next bay's side is its own)
      const io = sup.in ? -1 : 1, ym = sup.y1 + io * sup.w / 2 + io * 0.22, xm = sup.in ? sup.x : legs[0], yb = sup.y1 + io * sup.w / 2;
      const mb = mechBox(g, xm, ym, zl - 0.025, false, yb);
      mechFittings(g, xm, ym, mb, zl - 0.09, open, way);
      if (esSides.length) keyLock(g, xm, ym, mb, keyAt === 0);
      g.box(xm, yb, zf0, 0.06, 0.06, zl - 0.085 - zf0, 'galv');                                  // bearing post
      g.box(xm, (yb + ym + io * 0.05) / 2, zl - 0.085, 0.08, io > 0 ? ym + 0.05 - yb : yb + 0.05 - ym, 0.025, 'galv');
      g.cyl(xm, ym, zl - 0.09, 0.04, 0.035, 'galv');
      const mt = lever(g, open, xm, ym, zl, rd, a0, way * QUARTER, 0.024);
      driveTrain(g, open, [xm, ym], mt, pins, xd + way * xoff, mt[1], zl, way * QUARTER);
      // The earthing switch drive on the other end leg, its shaft through the blade hinges
      for (const s of esSides) {
        const xe = sup.in ? sup.x + s * 0.28 : legAt(s), yf = sup.y0 - io * sup.w / 2, ye = yf - io * 0.2;
        keyLock(g, xe, ye, mechBox(g, xe, ye, zf1 + 0.06, true, yf, s === line ? 'b' : 'a'), keyAt === s);
        rod(g, [xe, ye, zf1 + 0.06], [hinge(s), ye, zf1 + 0.06], 0.02);
        rod(g, [hinge(s), ye, zf1 + 0.06], [hinge(s), Math.max(...ctx.ph) + yo, zf1 + 0.06], 0.025);
      }
    }
    return { prims: g.p, term, land: { h: R.t / 2 } };
  },
});
