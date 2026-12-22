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

import { Detail, dial, face as facePanel, flangeDetail, boltCircle, bolt, gland, placard } from './detail.js';
import { Geo, insR, def, r2, interp, clearanceN, legR, legW, pad, palm, support, cabinet, PLINTH, SUPPORT, SUPSTYLE, SUPH, MAT, STATE } from './common.js';

/* ---- Shared pieces ---------------------------------------------------------------------- */
// A gas density monitor: a dial on a short stem, on the face pointing along dir (+1 or -1 in x).
export function gdm(g, x, y, z, dir = -1, outline = false) {
  if (!outline) dial(g, [x + dir * 0.13, y, z], [dir, 0, 0], 0.067);
  const stem = g.cylAx([x, y, z], [x + dir * 0.08, y, z], 0.02, 'alu');
  const caseBody = g.cylAx([x + dir * 0.08, y, z], [x + dir * 0.13, y, z], 0.065, 'alu');
  if (outline) stem.only2d = caseBody.only2d = true;
}
export { palm };
// A horizontal flange disc (a ring of cast metal) round a vertical column at z.
export function fl(g, x, y, z, r, h = 0.035) { g.cyl(x, y, z, r, h, 'alu'); flangeDetail(g, x, y, z, r, h); }
// An earthing pad: a small bolted plate with a hole, on a frame or housing (drawn in 3D only).
export function earthPad(g, x, y, z) { g.box(x, y, z, 0.05, 0.08, 0.1, 'alu').only3d = 1; }
// A horizontal or vertical operating rod (an interpole coupling, a drive link, a shaft).
export function rod(g, p, q, r = 0.022) { g.cylAx(p, q, r, 'steel'); }
// The radius of a pole's own support column of height h.
export const colR = (h, c) => Math.max(legR(h), 0.1 + 0.00028 * c.Um);
// Terminal palm width by rated current (IEC 62271-1 preferred values): bigger current, wider pad.
export const palmW = Ir => Ir <= 1250 ? 0.1 : Ir <= 2500 ? 0.12 : 0.15;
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
/* The pole base housing (crank and drive): a casting under the column carrying the density
   monitor and its gas valve, earthing pads, with a base plate under it. */
export function baseHousing(g, y, zf, hh, hw, hd, monitor = true) {
  g.box(0, y, zf, hw + 0.08, hd + 0.08, 0.03, 'steel');
  g.box(0, y, zf + 0.03, hw, hd, hh - 0.03, 'alu');
  g.box(0, y, zf + hh - 0.03, hw + 0.06, hd + 0.06, 0.03, 'alu');          // cover plate
  const d = new Detail(g);
  for (const s of [-1, 1]) {
    for (const f of [-1, 0, 1]) bolt(g, [f * hw * 0.46, y + s * hd * 0.46, zf + hh]);
    for (const x of [-0.32, 0, 0.32]) d.box(hw * x, y + s * hd / 2, zf + 0.03, 0.028, 0.034, hh - 0.06, 'galv');
  }
  if (monitor) {
    gdm(g, -hw / 2, y, zf + hh * 0.5, -1);
    g.box(-hw / 2 - 0.03, y + hd * 0.28, zf + hh * 0.5, 0.06, 0.07, 0.08, 'brass');   // gas fill valve
  }
  g.cylAx([hw / 2, y - hd * 0.25, zf + hh * 0.5], [hw / 2 + 0.07, y - hd * 0.25, zf + hh * 0.5], 0.025, 'steel');   // drive shaft stub
  earthPad(g, hw / 2 + 0.02, y + hd * 0.4, zf + 0.05);
}

/* ---- Circuit breaker, live tank -----------------------------------------------------------
   Each pole: a base housing on the support (crank, SF6 density monitor), a support column
   insulator carrying the insulated drive rod, and the interrupter on top. I-type: one break in
   a chamber on the column, terminals at its top cap and at the current path between column and
   chamber. T-type (two breaks, from about 300 kV): a head on the column and a chamber out to
   either side, each with its grading capacitor hung under it, the terminals at their outer
   ends, corona shields from 300 kV. Up to 170 kV the three poles share one base frame at phase
   spacing; from 245 kV each pole stands on its own column with its spring mechanism cabinet
   bolted to it about 1.3 m up, door to the line side. */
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
const VAC_PP = 0.6;
export const lt = {
  // the half width along the bay that the pole, its terminals and its cabinet need
  half(P, c) {
    const hw = P.support === 'individual' && P.supStyle === 'lattice' ? legW(P.supH) / 2 : colR(P.supH, c);
    if (tee(P)) return 0.38 + nb(P) * P.intH + (nb(P) - 1) * 0.14 + 0.28 + 0.25 + 0.25;
    if (P.variant === 'vac') return 0.55;
    return Math.max(0.55, hw + 0.6);
  },
};

/* The vacuum breaker: three poles across the bay at the breaker's own spacing on one steel
   frame, the spring mechanism in the cabinet under it linked to all three. Each pole is a short
   support insulator and, on it, the porcelain housing of the vacuum interrupter, the lower
   terminal at the joint and the upper one on the top cap. */
export function vacuum(P, ctx) {
  const g = new Geo(), c = ctx.c, z0 = P.supH, term = [], pw = palmW(P.Ir);
  const Npp = clearanceN(c.Um, c.LI, c.SI, c.clr).pp / 1000, pp = r2(Math.max(VAC_PP, Npp + 0.3));
  const ph = ctx.ph.map(y => Math.sign(y) * pp), mid = 0;
  // The frame: four steel angle legs on one plinth, braced, with the pole plate across their tops
  const ya = pp + 0.2, xa = 0.3, zt = z0 - 0.05;
  pad(g, 0, 0, Math.max(0.9, 2 * xa + 0.5), PLINTH);
  g.box(0, 0, PLINTH, 2 * xa + 0.3, 2 * ya + 0.3, 0.02, 'steel');
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) g.box(sx * xa, sy * ya, PLINTH + 0.02, 0.07, 0.07, zt - PLINTH - 0.02, 'steel');
  for (const sx of [-1, 1]) {
    g.cylAx([sx * xa, -ya, PLINTH + 0.3], [sx * xa, ya, zt - 0.3], 0.015, 'steel');
    g.cylAx([sx * xa, ya, PLINTH + 0.3], [sx * xa, -ya, zt - 0.3], 0.015, 'steel');
  }
  g.box(0, 0, zt, 2 * xa + 0.1, 2 * ya + 0.1, 0.05, 'steel');                    // the pole plate across the frame
  const ri = insR(P.colH), rv = insR(P.intH);
  ph.forEach((y, k) => {
    boltCircle(g, [0, y, z0], 0.112, 4);
    g.ins(0, y, z0, P.colH, ri.r * 0.9, ri.rc * 1.1, P.mat);
    const z2 = z0 + P.colH;
    g.cyl(0, y, z2, Math.max(0.12, rv.rc * 1.9), 0.08, 'alu');                    // lower terminal casting
    palm(g, 0.12, y, z2 + 0.04, 0.22, pw);
    g.ins(0, y, z2 + 0.08, P.intH, rv.r * 1.05, rv.rc * 1.9, P.mat);
    const z4 = z2 + 0.08 + P.intH;
    g.cyl(0, y, z4, 0.12, 0.1, 'alu', 0.1);
    palm(g, -0.12, y, z4 + 0.05, -0.22, pw);
    term.push({ a: [-0.34, y, z4 + 0.05], b: [0.34, y, z2 + 0.04] });
    ctx.live.push({ k, lowZ: z2, insBase: z0, halfW: Math.max(0.12, rv.r * 1.05) });
  });
  // The mechanism cabinet in the base of the frame, its door to the access side, a drive rod up to the poles
  const h = Math.max(0.7, Math.min(1.0, zt - 1.2)), zc = Math.max(0.8, zt - 0.25 - h);
  mechCab(g, 0, mid, zc, 2 * xa - 0.08, Math.min(0.9, 2 * ya - 0.1), h, [1, 0], P.state);
  rod(g, [0, 0, zc + h], [0, 0, zt], 0.025);
  rod(g, [0, -pp, zt - 0.08], [0, pp, zt - 0.08], 0.022);
  earthPad(g, xa + 0.04, -ya, 0.4);
  return { prims: g.p, term };
}

/* ---- Circuit breaker, dead tank -------------------------------------------------------------
   Three earthed tanks (horizontal cylinders with dished ends, a manhole on top), each pole's two
   bushings rising in a V from its ends, the bushing current transformers in the housings at
   their feet. Up to 245 kV the three tanks sit close together on one common frame, at the
   breaker's own pole spacing (the tanks are earthed, so only the bushing tops need the phase
   to phase clearance: Siemens SPS2 0.95 m at 72.5 kV), linked under the tanks to one spring
   mechanism in a cabinet carried on the frame end (gang operation). The outer poles' bushings
   lean out across the phases to keep their terminals apart (GE DT1-145g: centre pole upright,
   side poles inclined). Above 245 kV each pole stands on its own frame at the yard's phase
   spacing with its own mechanism (independent pole operation). The bushing terminals are the
   live parts: their lowest point is the top of the porcelain. */
/* Bushing length (m) by Um, from the makers' external strike distances (SPS2: 0.58 to 0.90 m
   at 72.5 kV, 1.17 to 1.35 m at 123 to 170 kV, 2.62 m at 362 kV) and the porcelain over it. */
export const DT_BUSH = [[36, 0.55], [72.5, 0.75], [145, 1.4], [170, 1.55], [245, 2.0], [362, 2.85], [420, 3.2], [550, 4.0]];
// Pole spacing on a common frame (m), by Um (SPS2 37.4 in at 72.5 kV; 53 to 71 in at 123 to 170 kV; 85 in at 245 kV)
export const DT_PP = [[36, 0.8], [72.5, 0.95], [145, 1.6], [170, 1.8], [245, 2.15]];
export const dt = {
  Lt: c => 1.9 + 0.0045 * c.Um,
  rt: c => 0.3 + 0.0008 * c.Um,
  Lc: (P, c) => 0.15 + 0.42 + 0.0012 * c.Um + 0.06 + P.bushL + 0.18,   // tank to the tip of a terminal along the bushing
  reach: (P, c) => {            // x from the tank centre to the outer end of a terminal palm
    const t = P.tilt * Math.PI / 180;
    return dt.Lt(c) / 2 - 0.4 + Math.sin(t) * dt.Lc(P, c) + 0.24;
  },
};
