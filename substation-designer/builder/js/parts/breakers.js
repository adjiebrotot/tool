/* Circuit breakers, live tank and dead tank, drawn as the makers' outline drawings show them
   (IEC 62271-100; Siemens Energy 3AP1/3AP2, Hitachi Energy LTB/HPL/PASS, GE Vernova GL/FK
   order of size): steel supports on plinths, the base of the insulation at the support height,
   spring operating mechanisms in cabinets about 1.2 to 1.5 m up where an operator can reach
   them (door on the access side, its swing marked in the plan), the SF6 density monitor on the
   housing, flat terminal palms, and corona shields where the field asks for them.

   Pole sizes come from the makers' tables, not from the yard's station post height: a breaker's
   column and interrupter are its own (ABB LTB D1/B and E1: column 1.22 m and interrupter 1.164 m
   at 145 kV, 1.955 m and 1.914 m at 245 kV). Below 52 kV an outdoor breaker is a vacuum breaker,
   three poles on one steel frame with the spring mechanism in the base cabinet (ABB OVB-VBF).

   Each component is in a file of its own (breaker-live-tank.js, breaker-dead-tank.js); this file
   holds the pieces they share. */

import { Detail, dial, face as facePanel, gland, placard } from './detail.js';
import { legR, legW, cabinet } from './common.js';

/* ---- Shared pieces ---------------------------------------------------------------------- */
// An earthing pad: a small bolted plate with a hole, on a frame or housing (drawn in 3D only).
export function earthPad(g, x, y, z) { g.box(x, y, z, 0.05, 0.08, 0.1, 'alu').only3d = 1; }
// A horizontal or vertical operating rod (an interpole coupling, a drive link, a shaft).
export function rod(g, p, q, r = 0.022) { g.cylAx(p, q, r, 'steel'); }
// The radius of a pole's own support column of height h.
export const colR = (h, c) => Math.max(legR(h), 0.1 + 0.00028 * c.Um);
// Terminal palm width by rated current (IEC 62271-1 preferred values): bigger current, wider pad.
export const palmW = Ir => Ir <= 1250 ? 0.1 : Ir <= 2500 ? 0.12 : 0.15;
/* Thickness of a terminal plate: 20 mm to 3150 A, 28 mm to 5000 A (LTB D, LTB E), and above that,
   where nobody lists an outdoor breaker, as much more as the current. */
export const termT = Ir => (Ir <= 3150 ? 0.02 : 0.028 * Math.max(1, Ir / 5000));
// The bracket of a corona ring round an axis a at c: two flat bars crossed, R long from the middle
export const cross4 = (g, c, a, R, w = 0.022) => g.ext(c, a, 0.008, [[w, w], [w, R], [-w, R], [-w, w], [-R, w], [-R, -w], [-w, -w], [-w, -R], [w, -R], [w, -w], [R, -w], [R, w]], 'alu', { u: [0, Math.SQRT1_2, Math.SQRT1_2] });
/* The SF6 density monitor and the filling valve beside it, on a gas block on the face at x (looking
   along dir): temperature compensated, so its dial reads density, green above the alarm and red
   below the lockout. */
export function gasMonitor(g, x, y, z, dir) {
  const at = d => [x + dir * d, y, z];
  g.cylAx(at(0), at(0.13), 0.06, 'alu').only2d = true;
  const D = new Detail(g);
  D.box(x + dir * 0.02, y + 0.05, z - 0.045, 0.04, 0.2, 0.09, 'alu');
  D.cylAx(at(0.04), at(0.09), 0.018, 'brass');
  dial(g, at(0.115), [dir, 0, 0], 0.055);
  // The filling coupling, its cap screwed on
  g.rev([x + dir * 0.04, y + 0.11, z], [dir, 0, 0], [[0, 0.03], [0.02, 0.03], [0.02, 0.022], [0.04, 0.022], [0.04, 0.032], [0.075, 0.032], [0.08, 0.026], [0.08, 0]], 'brass', 12);
}
/* A mechanism cabinet (w along x, d along y, from z up) with its door on the face looking along
   face = [fx, fy], its operating label, the maker's rating plate and a handle on the door, and the operator's door swing marked
   in the plan: a dashed square the open leaf sweeps, in front of the door. On the door, the
   position indicator (IEC 62271-1): red I when the breaker is closed, green O when open. A
   breaker looks the same either way, so this is how the 3D model shows its normal state (st);
   the plan and the sections mark an open one N.O. by its tag. */
export function mechCab(g, x, y, z, w, d, h, face, st) {
  const [fx, fy] = face, dw = (fx ? d : w) * 0.88, t = 0.024;
  cabinet(g, x, y, z, w, d, h, false);
  const { panel } = facePanel(g, [x + fx * w / 2, y + fy * d / 2, z], face);
  panel(0, h * 0.06, dw + 0.02, h * 0.88, 0, 0.009, 'steelw');
  for (let i = 0; i < 5; i++) {
    panel(0, h * 0.16 + i * 0.028, dw * 0.55, 0.015, t, 0.005, 'steelw');
    panel(0, h * 0.16 + i * 0.028 + 0.01, dw * 0.57, 0.009, t, 0.019, 'galv');
  }
  for (const offset of [-0.1, 0, 0.1]) gland(g, x - fy * offset, y + fx * offset, z, 0.021);
  const cx = x + fx * (w / 2 + t / 2), cy = y + fy * (d / 2 + t / 2);
  g.box(cx, cy, z + h * 0.07, fx ? t : dw, fx ? dw : t, h * 0.86, 'paint');   // door, same RAL 7035 grey as the cabinet
  const hx = x + fx * (w / 2 + t + 0.008), hy = y + fy * (d / 2 + t + 0.008);
  g.box(hx, hy, z + h * 0.45, fx ? 0.016 : 0.05, fx ? 0.05 : 0.016, 0.14, 'steel');
  // The operating label across the top of the door; the rating plate level with the indicator,
  // on the other half of the door. The drawings keep the plate they always showed.
  g.box(hx, hy + (fx ? dw * 0.3 : 0), z + h * 0.8, fx ? 0.006 : 0.12, fx ? 0.12 : 0.006, 0.07, 'sign').only2d = true;
  const dx = x + fx * (w / 2 + t + 0.001), dy = y + fy * (d / 2 + t + 0.001), n = [fx, fy, 0];
  if (h >= 0.8) placard(g, [dx, dy, z + h * 0.93 - 0.075], n, Math.min(0.3, dw * 0.9), 0.1, 'label');
  const pw = Math.min(0.18, dw * 0.42);
  placard(g, [dx - (fx ? 0 : dw * 0.25), dy + (fx ? dw * 0.25 : 0), z + h * 0.62 + 0.055], n, pw, pw * 0.7, 'np');
  // Recessed indicator bezel and a pair of door hinges on the latch's opposite edge.
  for (const f of [0.2, 0.76]) g.cyl(cx + fy * dw * 0.49, cy - fx * dw * 0.49, z + f * h, 0.014, h * 0.09, 'galv').noPlan = 1;
  if (st) g.box(hx - fx * 0.006 + (fx ? 0 : dw * 0.25), hy - fy * 0.006 - (fx ? dw * 0.25 : 0), z + h * 0.62 - 0.015,
    fx ? 0.008 : 0.14, fx ? 0.14 : 0.008, 0.14, 'rubber').noPlan = 1;
  if (st) {
    const ix = hx + (fx ? 0 : dw * 0.25), iy = hy - (fx ? dw * 0.25 : 0), iz = z + h * 0.62;
    g.box(ix, iy, iz, fx ? 0.008 : 0.11, fx ? 0.11 : 0.008, 0.11, st === 'open' ? 'indO' : 'indC').only3d = 1;
    // O and I remain legible in monochrome and on the printed elevation.
    const mark = (u, v) => [ix + fx * 0.007 - fy * u, iy + fy * 0.007 + fx * u, iz + 0.055 + v];
    const loop = Array.from({ length: 17 }, (_, i) => mark(0.033 * Math.cos(i * Math.PI / 8), 0.033 * Math.sin(i * Math.PI / 8)));
    g.tube(st === 'open' ? loop : [mark(0, -0.036), mark(0, 0.036)], 0.006, 'alu').noPlan = 1;
  }
  // The door swing, from the cabinet face outwards by one door width
  const xa = fx ? x + fx * w / 2 : x - dw / 2, xb = fx ? x + fx * (w / 2 + dw) : x + dw / 2;
  const ya = fx ? y - dw / 2 : y + fy * d / 2, yb = fx ? y + dw / 2 : y + fy * (d / 2 + dw);
  const s = g.tube([[xa, ya, 0.02], [xb, ya, 0.02], [xb, yb, 0.02], [xa, yb, 0.02], [xa, ya, 0.02]], 0.006, 'sym');
  s.planOnly = 1; s.hid = 1;
}
/* ---- Circuit breaker, live tank -----------------------------------------------------------
   The table and the widths the yard reads; the poles, the drive and the frame are in
   breaker-live-tank.js. I-type: one break in a chamber on the column, terminals at its top cap and
   at the joint between column and chamber. T-type (two breaks, from about 300 kV): a gear head on
   the column and a chamber out to either side, the terminals at their outer ends. */
export const nb = P => P.variant === 'quad' ? 2 : 1;   // interrupter units in line on each side of a T head
export const tee = P => P.variant === 'double' || P.variant === 'quad';
/* Single break pole by Um: support column and interrupter lengths (m), from the makers' tables
   (ABB LTB 72.5D1/B, 145D1/B, 170D1/B, 245E1; Siemens 3AP1 to 300 kV). The interrupter is set by
   the breaking duty and the chamber the maker shares across ratings, so it is longer than the
   column at 72.5 kV and shorter at 245 kV. */
export const LT1 = [[36, 0.45, 0.45], [72.5, 0.67, 1.164], [145, 1.22, 1.164], [170, 1.45, 1.475], [245, 1.955, 1.914], [300, 2.3, 2.15], [550, 3.5, 2.6]];
/* A vacuum pole (36 kV): a porcelain housing round the vacuum interrupter on a short support
   insulator, the three poles close together on one steel angle frame (ABB OVB-VBF: about
   0.9 m across). Its pole spacing is the breaker's own. */
export const VAC_PP = 0.6;
export const lt = {
  // the half width along the bay that the pole, its terminals and its cabinet need
  half(P, c) {
    const hw = P.support === 'individual' && P.supStyle === 'lattice' ? legW(P.supH) / 2 : colR(P.supH, c);
    if (tee(P)) return 0.38 + nb(P) * P.intH + (nb(P) - 1) * 0.14 + 0.28 + 0.25 + 0.25;
    if (P.variant === 'vac') return 0.55;
    return Math.max(0.55, hw + 0.6);
  },
};

/* ---- Circuit breaker, dead tank -------------------------------------------------------------
   The lengths and widths the yard reads; the tanks, the drive and the frame are in
   breaker-dead-tank.js. Each pole is an earthed tank with two bushings rising from it in a V. Up to
   245 kV the three tanks sit close together on one frame (they are earthed, so only the bushing
   tops need the phase to phase clearance) and the outer poles' bushings lean out across the
   phases. Above 245 kV each pole stands on a frame of its own at the yard's phase spacing. The
   bushing terminals are the live parts: their lowest point is the top of the insulator. */
/* Bushing length (m) by Um, from the makers' external strike distances (SPS2: 0.58 to 0.90 m
   at 72.5 kV, 1.17 to 1.35 m at 123 to 170 kV, 2.62 m at 362 kV) and the porcelain over it. */
export const DT_BUSH = [[36, 0.55], [72.5, 0.75], [145, 1.4], [170, 1.55], [245, 2.0], [362, 2.85], [420, 3.2], [550, 4.0]];
// Pole spacing on a common frame (m), by Um. Wider than today's makers' (SPS2 0.85 m from 123 to 245 kV)
export const DT_PP = [[36, 0.8], [72.5, 0.95], [145, 1.6], [170, 1.8], [245, 2.15]];
export const dt = {
  Lt: c => 1.9 + 0.0045 * c.Um,       // the length the bushings are set out on, 0.4 m in from each end
  rt: c => 0.3 + 0.0008 * c.Um,       // the height they are set out from: 0.8 of it over the tank's axis
  Lc: (P, c) => 0.15 + 0.42 + 0.0012 * c.Um + 0.06 + P.bushL + 0.18,   // tank to the tip of a terminal along the bushing
  reach: (P, c) => {            // x from the tank centre to the outer end of a terminal palm
    const t = P.tilt * Math.PI / 180;
    return dt.Lt(c) / 2 - 0.4 + Math.sin(t) * dt.Lc(P, c) + 0.24;
  },
};
