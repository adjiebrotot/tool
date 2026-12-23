/* Current transformer (ct): one component of the library, in a file of its own (library.js gathers them).
   What it shares with the other instrument transformers is in instr.js.

   The shapes follow the makers' outdoor units (Pfiffner JOF, JOF-T and JGF, GE OSKF, Arteche CA, LB
   and CG, Hitachi Energy IMB, LB7, Trench), generalised:
   - Top core: the primary is a straight bar through a cast head at line voltage. The head is a pot, its
     bolted main flange above the terminals (lifted by two lugs there), and in an oil unit a wide cover
     over the steel bellows that take up the oil's expansion, with a window that shows where they stand.
     A sealed oil unit has no pressure to read, so there is no gauge.
   - P1 is insulated from the head by a flange with a small surge arrester across it, P2 is bolted
     straight to it, so the bar's current cannot return through the head round the cores.
   - An SF6 unit has a welded vessel with a domed lid, a rupture disc under a hood on top (JGF: 150 mm,
     bursts at 9 bar) and in the base a density monitor under a rain hood and the filling valve.
   - Hairpin: the cores sit on the legs of a U-shaped primary in an earthed tank, under a wide hollow
     insulator that narrows upwards. The small head on top has the terminals, the links and the bellows.

   What follows from the ratings:
   - The ratio's largest primary current sets the terminals: a 30 mm round stud below 800 A, then a flat
     pad with 4 holes to 2000 A, 6 to 3150 A and 8 above, 14 mm holes at 45 or 50 mm (the patterns are
     IEC TR 62271-301's, which gives no current for them: the steps are judged, but GE's flat pads start at
     800 A too). A pad's section is taken at 1.4 A/mm2.
   - Primary currents a factor of two apart (1:2, 1:2:4) are changed over by link plates, on the P1 face of
     a top-core head (Pfiffner: one plate on one side of the head), on the head's flank of a hairpin unit.
   - The cores set the room they need. A core's iron goes with its accuracy limit: 5P20 counts 1, a
     metering core 0.6, a TP class with an air gap or a long time constant 2.5 (judged). The top core's
     head grows in height with the cube root of their sum, as Arteche's CA-245 does on one insulator
     (four 5P20 cores of 45 VA: 590 kg, of 150 VA: 1050 kg); it grows as much in width, but the head's
     diameter is a parameter of its own, whose default stays the voltage's. The hairpin's tank grows in
     height (IMB: +210 or +420 mm). Each core has its own cable and gland, and widens the terminal box.
   - Base holes 450 mm to 170 kV and 600 mm above (between OSKF, which goes to 600 at 170 kV, and JOF,
     above 245 kV), 800 mm for SF6 above 300 kV (CG). */

import { Detail, bolt, bolts, boltCircle, dial, face, flangeDetail } from './detail.js';
import { rrect, circle, lug, strip, upn, steel, plate as sheet, pad } from './shapes.js';
import { def, SUPH, r2, SUPPORT, MAT, Geo, support, legR } from './common.js';
import { CREEP, ctInsH, ctTank, ctHead, flange, marshal, casting, housing, plate } from './instr.js';
import { roundedRun } from '../geo.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/* The primary currents in the ratio field, largest first: "2000-1000/1 A" gives [2000, 1000], and so do
   "1000x2000/1 A" and "2x1000/1 A" (a primary of two halves, in series or side by side). Empty where
   the field has none. */
export function ctPrimaries(ratio) {
  const head = String(ratio || '').split('/')[0], turns = head.match(/^\s*([24])\s*[x×]\s*([\d.]+)/i);
  if (turns) return (turns[1] === '4' ? [4, 2, 1] : [2, 1]).map(n => n * parseFloat(turns[2])).filter(v => v > 0);
  return head.split(/[-–:x×]/i).map(s => parseFloat(s.replace(/[^\d.]/g, ''))).filter(v => v > 0).sort((a, b) => b - a);
}
// A primary changeover: two or three primary currents, each half the one before (1:2, 1:2:4)
export const ctReconnect = ip => ip.length >= 2 && ip.length <= 3 && ip.every((v, i) => !i || Math.abs(ip[i - 1] / v - 2) < 0.02);
/* A primary terminal by its rated current: the bar's radius at 1.5 A/mm2 of aluminium, and either a
   round stud or a flat pad (nx holes along it by ny across, p apart, w wide, t thick). */
export function ctTerm(I) {
  const bar = Math.sqrt(I / 1.5 / Math.PI) / 1000;
  if (I < 800) return { bar, n: 0, stud: 0.015 };
  const [nx, ny, p] = I <= 2000 ? [2, 2, 0.05] : I <= 3150 ? [3, 2, 0.045] : [2, 4, 0.05], w = ny * p;
  return { bar, n: nx * ny, nx, ny, p, w, t: clamp(I / 1.4 / w / 1e6, 0.012, 0.03) };
}

/* The cores, as the field lists them ("5P20, 5P20, 0.5, 0.2S"), and the room each takes, in 5P20 cores. */
export const ctCores = text => { const l = String(text || '').split(',').map(v => v.trim()).filter(Boolean); return l.length ? l : ['5P20', '5P20', '0.5', '0.2S']; };
export function ctCoreSize(k) {
  if (/^TP/i.test(k)) return 2.5;
  const alf = k.match(/^\d+\s*P[RX]?\s*(\d+)/i), c = k.match(/^C\s*(\d+)/i);
  if (alf) return clamp(alf[1] / 20, 0.6, 2);
  if (/^P[RX]/i.test(k)) return 1.2;
  return c ? clamp(c[1] / 200, 0.6, 4) : 0.6;
}
const STD = 3.2;   // the default set: two of 5P20 and two for metering
export const ctCoreSum = text => ctCores(text).reduce((s, k) => s + ctCoreSize(k), 0) / STD;
// How the top core's head and the hairpin's tank grow with them, 1 at the default set
export const ctHeadK = text => clamp(Math.cbrt(0.2 + 0.8 * ctCoreSum(text)), 0.7, 1.6);
export const ctTankK = text => clamp(0.35 + 0.65 * ctCoreSum(text), 0.6, 2.4);

/* ---- The primary terminals ---- */
// The figures of P1 and P2 on their plates, 1 high
const MARK = { P: strip([[0, 0], [0, 1], [0.6, 1], [0.6, 0.48], [0.05, 0.48]], 0.18), 1: [[0.2, -0.09], [0.4, -0.09], [0.4, 1.09], [0.24, 1.09], [0, 0.88], [0, 0.68], [0.2, 0.84]], 2: strip([[0, 1], [0.6, 1], [0.6, 0.5], [0, 0.5], [0, 0], [0.65, 0]], 0.18) };
/* P1 (at -x) and P2 of a head of radius Rh, at height zm: on each side a port in the head, its cover and
   the terminal, then the conductor's connector, which ends at Rh + 0.33 whatever the size, so the
   conductors meet it as before. The port's radius goes with the bar (rmax what the head has room for). */
function terminals(g, y, zm, Rh, T, o) {
  const d = new Detail(g), rb = Math.min(0.055 + 1.6 * T.bar, o.rmax, Rh * 0.45) * (o.sf6 ? 1.12 : 1);
  for (const s of [-1, 1]) {
    const X = v => s * (Rh + v), at = (v, u = 0, z = 0) => [X(v), y + u, zm + z], out = [s, 0, 0], p1 = s < 0;
    const rp = p1 || o.sf6 ? rb : rb * 0.86, rf = rp + 0.022, x0 = p1 ? 0.05 : 0.034, xc = x0 + 0.018;
    // The port, its flange, the insulating flange of P1, and the cover the terminal is on
    g.cylAx([s * Rh * 0.86, y, zm], at(p1 ? 0.03 : 0.018), rp, o.m);
    g.cylAx(at(p1 ? 0.014 : 0.002), at(p1 ? 0.03 : 0.018), rf, o.m);
    if (p1) g.cylAx(at(0.03), at(x0), rf + 0.004, 'rubber');
    else d.cylAx(at(0.018), at(x0), rf - 0.006, 'rubber');
    g.cylAx(at(x0), at(xc), rf, 'alu');
    boltCircle(g, at(xc), rf - 0.011, 8, out, 0.0065);
    if (p1) {
      // The surge arrester across the insulating flange: a small disc between two tabs
      const a = -Math.PI * 0.3, r0 = rf + 0.022, V = v => at(v, -Math.cos(a) * r0, Math.sin(a) * r0);
      for (const v of [0.016, xc - 0.006]) d.cylAx(V(v), V(v + 0.004), 0.021, 'steelw');
      d.cylAx(V(0.02), V(xc - 0.006), 0.016, 'porc');
    }
    if (o.links && p1 && o.face) {
      // The changeover: the ends of the primary's halves on the cover, a link plate across them
      const n = o.links, sp = Math.min(0.05, rf * 1.1 / n), zl = Math.min(rf * 0.62, 0.075);
      d.cylAx(at(xc, 0, 0), at(xc + 0.004, 0, 0), rf * 0.8, 'rubber');
      const c = at(xc + 0.004, 0, zl);
      sheet(g, c, out, rrect(n * sp + 0.004, 0.034, 0.008, 2), 0.01, 'cu');
      bolts(g, Array.from({ length: n }, (_, i) => at(xc + 0.014, (i - (n - 1) / 2) * sp, zl)), out, 0.0085);
    }
    const br = clamp(0.026 + 0.4 * T.bar, 0.03, 0.042), u = o.links && p1 && o.face ? xc + 0.004 : xc;
    if (T.n) {
      const zone = T.nx * T.p, xe = u + 0.036 + zone, tt = 0.014, zp = -(tt + T.t) / 2;
      g.box(X((u + xe) / 2), y, zm + zp - T.t / 2, xe - u, T.w, T.t, 'alu').only2d = true;
      // An angle: its standing leg on the cover, its flat leg drilled for the connector
      const hv = Math.min(0.1, rf * 1.1);
      sheet(g, at(u, 0, zp + T.t / 2 - hv / 2), out, rrect(Math.min(T.w, rf * 1.7), hv, 0.008, 2), 0.014, 'alu');
      bolts(g, [-1, 1].map(v => at(u + 0.014, v * Math.min(T.w, rf * 1.7) * 0.3, zp - T.t / 2 - hv * 0.36)), out, 0.0085);
      pad(g, at(u, 0, zp), out, [0, 0, 1], xe - u, T.w, T.t, 'alu', { nx: T.nx, ny: T.ny, p: T.p });
      // The connector: a tongue bolted flat on it, and the barrel the conductor is pressed into
      const m = w => Math.max(0.018, (w - (T.ny - 1) * T.p) / 2), xb = xe + 0.022, wt = T.w - 0.008;
      const on = pad(g, at(xb), [-s, 0, 0], [0, 0, 1], xb - xe + m(T.w) + m(wt) + (T.nx - 1) * T.p, wt, tt, 'alu', { nx: T.nx, ny: T.ny, p: T.p });
      bolts(g, on, [0, 0, 1], 0.011);
      bolts(g, on.map(v => [v[0], v[1], zm + zp - T.t / 2]), [0, 0, -1], 0.011);
      g.cylAx(at(xe + 0.006), at(0.33), br, 'alu', br * 0.96);
    } else {
      // A round stud, 30 by 80 mm, and a clamp of two halves on it
      g.cylAx(at(xc), at(xc + 0.016), 0.028, 'alu');
      g.cylAx(at(xc + 0.016), at(xc + 0.1), T.stud, 'cu');
      const c = [xc + 0.034, 0.2];
      for (const h of [-1, 1]) sheet(g, at(c[0], 0, h > 0 ? 0.003 : -0.003), [0, 0, h], [[0, -0.034], [c[1] - c[0], -0.034], [c[1] - c[0], 0.034], [0, 0.034]], 0.026, 'alu', { u: out });
      bolts(g, [0.25, 0.75].flatMap(f => [-1, 1].map(v => at(c[0] + (c[1] - c[0]) * f, v * 0.025, 0.029))), [0, 0, 1], 0.0075);
      g.cylAx(at(0.17), at(0.33), br, 'alu', br * 0.96);
    }
    // The P1 or P2 plate on the head beside it
    const t = 0.62, n = [s * Math.cos(t), -Math.sin(t), 0];
    const F = face(g, [n[0] * Rh, y + n[1] * Rh, zm - 0.022], n), right = [-n[1], n[0], 0], e = Math.min(1, Rh / 0.21);
    F.panel(0, 0, 0.075 * e, 0.044 * e, -0.001, 0.004, 'sign');
    [MARK.P, p1 ? MARK[1] : MARK[2]].forEach((l, i) => g.ext(F.at((i * 0.03 - 0.025) * e, 0.008 * e, 0.003), n, 0.001, l.map(([a, b]) => [a * 0.028 * e, b * 0.028 * e]), 'rubber', { u: right }));
    // From 362 kV a ring round each connector keeps its bolts free of corona
    if (o.ring) {
      const R = 0.18, xr = 0.285;
      d.ringAx(at(xr), out, R, 0.018, 'alu', [8, 28]);
      for (const a of [Math.PI / 2, Math.PI * 1.5]) d.cylAx(at(0.31, 0, Math.sin(a) * br * 0.7), at(xr, 0, Math.sin(a) * R), 0.007, 'alu');
    }
  }
}
/* A hairpin unit's changeover: the ends of the primary's halves come out on an insulating panel on the
   flank of the head, across the bay from nothing live, with a link plate for each step. */
function flankLinks(g, y, zm, Rh, n, m) {
  const h = 0.15, w = Math.min(0.1 * n + 0.08, Rh * 1.5), dx = (w - 0.05) / n;
  g.box(0, y - Rh - 0.012, zm - h / 2 - 0.012, w + 0.02, 0.09, h + 0.024, m);
  const d = new Detail(g), f = y - Rh - 0.057;
  d.box(0, f - 0.004, zm - h / 2, w, 0.008, h, 'rubber');
  for (let i = 0; i < n; i++) {
    const x = (i - (n - 1) / 2) * dx;
    sheet(g, [x, f - 0.008, zm], [0, -1, 0], rrect(Math.min(0.06, dx * 0.72), h * 0.82, 0.01, 2), 0.01, 'alu');
    bolts(g, [-1, 1].map(v => [x, f - 0.018, zm + v * h * 0.27]), [0, -1, 0], 0.011);
  }
}

/* ---- What is on top ---- */
/* Oil level indicator in the bellows cover: a framed window on the +y face, the float marker
   between the min and max ticks. r is the cover's radius, z0 and h its foot and height. */
function oilWindow(g, y, z0, r, h) {
  const { panel } = face(g, [0, y + r, z0 + h * 0.16], [0, 1, 0]);
  const wh = h * 0.64, ww = Math.min(0.07, r * 0.35);
  panel(0, 0, ww + 0.024, wh + 0.024, -0.004, 0.012, 'steelw');
  panel(0, 0.012, ww, wh, 0.008, 0.004, 'glass');
  for (const f of [0.12, 0.88]) panel(ww * 0.62, 0.012 + wh * f, ww * 0.4, 0.006, 0.012, 0.003, 'sign');
  panel(0, 0.012 + wh * 0.5, ww * 0.8, Math.max(0.01, wh * 0.08), 0.009, 0.006, 'indC');
}
/* The pressed cover over the bellows, from z, radius r and H high in all: a lip at the foot, two beads,
   a rounded shoulder and a shallow crown. Gives back its top. */
export function bellowsCover(g, y, z, r, H) {
  const hs = H - r * 0.2, bead = f => [[hs * f - 0.014, r], [hs * f - 0.007, r + 0.006, 0.006], [hs * f + 0.007, r + 0.006, 0.006], [hs * f + 0.014, r]];
  casting(g, y, z, [[0, r * 0.5], [0, r + 0.01], [0.012, r + 0.01, 0.003], [0.014, r], ...bead(0.1 + 0.02 / hs), ...bead(0.94), [hs + r * 0.05, r, r * 0.12], [H - 0.012, r * 0.3], [H - 0.012, r * 0.16], [H, r * 0.15, 0.004], [H, 0]], 'paint',
    [[0, hs, r], [hs, H - hs, r, r * 0.3]]);
  oilWindow(g, y, z + hs * 0.14, r, hs * 0.78);
  return z + H;
}
/* The top of an SF6 unit's lid: the rupture disc's holder and over it a hood, open at the sides so a burst
   blows sideways. Its size is the disc's, not the head's. Gives back its top, 0.17 m up. */
function ruptureDisc(g, y, z, Rh) {
  const rd = Math.min(0.1, Rh * 0.42), d = new Detail(g);
  g.cyl(0, y, z, rd * 1.2, 0.035, 'alu');
  g.cyl(0, y, z + 0.035, rd * 1.2, 0.02, 'steelw');
  bolts(g, Array.from({ length: 12 }, (_, i) => { const a = (i + 0.5) * Math.PI / 6; return [Math.cos(a) * rd * 1.06, y + Math.sin(a) * rd * 1.06, z + 0.055]; }), [0, 0, 1], 0.008);
  d.cyl(0, y, z + 0.055, rd * 0.78, 0.004, 'brass');
  g.cyl(0, y, z + 0.055, rd * 0.9, 0.045, 'steelw').only2d = true;
  for (let i = 0; i < 4; i++) { const a = (i + 0.5) * Math.PI / 2; d.cylAx([Math.cos(a) * rd * 0.9, y + Math.sin(a) * rd * 0.9, z + 0.05], [Math.cos(a) * rd * 0.9, y + Math.sin(a) * rd * 0.9, z + 0.12], 0.007, 'steelw'); }
  casting(g, y, z + 0.1, [[0, rd * 1.32], [0, rd * 1.38], [0.03, rd * 1.36, 0.008], [0.066, rd * 0.5, 0.05], [0.07, 0]], 'alu', [[0, 0.03, rd * 1.38], [0.03, 0.04, rd * 1.36, rd * 0.4]]);
  return z + 0.17;
}
// Two lifting lugs standing on a flange of radius R whose top is at z, across the bay from the terminals
export function lugs(g, y, z, R, m) {
  const { pg, holes } = lug(0.04, 0.07, 0.0175);
  for (const s of [-1, 1]) g.ext([-0.01, y + s * (R - 0.006), z - 0.002], [1, 0, 0], 0.02, pg, m, { u: [0, 0, 1], holes });
}

/* ---- The earthed end ---- */
/* The secondary terminal box on the unit's flank, from x0 to x1, z its underside. A core's leads come to
   their own terminals, and its cable leaves through its own gland in the plate below, so the box is as wide
   as the number of cores asks for. The cables gather into the mouth of the conduit at x, zg. */
export function secondaryBox(g, y, x0, x1, x, z, h, n, zg) {
  const w = clamp(0.2 + 0.05 * n, 0.3, 0.6), xm = (x0 + x1) / 2, d = new Detail(g), { panel, at } = face(g, [x1, y, z], [1, 0, 0]);
  g.box(xm, y, z, x1 - x0, w, h, 'cab');
  // The door: a seal, the folded cover hung on one side, captive screws on the other, a lifting handle
  panel(0, 0.012, w - 0.024, h - 0.024, 0, 0.006, 'rubber');
  panel(0, 0.006, w - 0.012, h - 0.012, 0.006, 0.018, 'paint');
  for (const f of [0.2, 0.8]) d.cyl(...at(-w / 2 + 0.002, h * f - 0.03, 0.012), 0.008, 0.06, 'galv');
  bolts(g, [0.12, 0.5, 0.88].map(f => at(w / 2 - 0.024, h * f, 0.024)), [1, 0, 0], 0.008);
  // A roof that sheds the rain past the door
  d.box(xm + 0.02, y, z + h, x1 - x0 + 0.04, w + 0.03, 0.008, 'cab');
  plate(g, [xm, y - w / 2 - 0.001, z + h * 0.55], [0, -1, 0], 0.14, 0.095);
  // The gland plate, a gland a core and the cables
  const wp = w * 0.84, sp = Math.min(0.062, wp / n), ys = Array.from({ length: n }, (_, i) => y + (i - (n - 1) / 2) * sp), r = Math.min(0.013, sp * 0.28);
  d.box(x, y, z - 0.008, 0.075, wp, 0.008, 'steel');
  d.bolts(ys.map(v => [x, v, z - 0.008]), [0, 0, -1], r, 'brass');
  const zm = zg + (z - zg) * 0.42;
  ys.forEach((v, i) => { const a = i * 2.4, k = 0.009 * Math.sqrt(i + 0.4) / Math.sqrt(Math.max(4, n) / 4); d.tube(roundedRun([[x, v, z - 0.012], [x, v, zm + 0.028], [x + k * Math.cos(a), y + k * Math.sin(a), zm - 0.012], [x + k * Math.cos(a), y + k * Math.sin(a), zg - 0.03]], 0.03), 0.0065, 'cable'); });
  g.cyl(x, y, zg - 0.02, 0.026, z - zg + 0.02, 'cable').only2d = true;
}
/* The fittings on the flank (radius R) of a base or tank from z0 to z1: two earthing terminals, 50 by 100 mm
   with two 14 mm holes 50 mm apart, one bonded to the steel below by a copper strap (zp its top); on the
   side away from the box the oil valve and the tan delta tap, or the SF6 filling valve; and on an SF6 unit
   the density monitor. */
export function flankFittings(g, y, R, z0, z1, zp, sf6, m) {
  const d = new Detail(g), h = z1 - z0, ze = z0 + Math.max(0.055, h * 0.3), P = (a, r, z) => [Math.cos(a) * r, y + Math.sin(a) * r, z];
  for (const s of [-1, 1]) {
    sheet(g, [0, y + s * (R - 0.012), ze], [0, s, 0], rrect(0.05, 0.1, 0.006, 1), 0.024, m, { holes: [[0, 0.025, 0.007], [0, -0.025, 0.007]] });
    bolts(g, [-1, 1].map(v => [0, y + s * (R + (s < 0 ? 0.016 : 0.012)), ze + v * 0.025]), [0, s, 0], 0.0105);
  }
  const run = strip([[R + 0.014, ze + 0.045], [R + 0.014, zp + 0.012], [R + 0.024, zp + 0.002], [R + 0.085, zp + 0.002]], 0.004);
  g.ext([0.02, y, 0], [-1, 0, 0], 0.04, run, 'cu', { u: [0, -1, 0] });
  bolt(g, [0, y - R - 0.062, zp + 0.004], [0, 0, 1], 0.0105);
  const a = Math.PI - 0.3, b = Math.PI + 0.3, zv = z0 + Math.max(0.05, h * 0.22), na = [Math.cos(a), Math.sin(a), 0], nb = [Math.cos(b), Math.sin(b), 0];
  if (sf6) {
    // Dilo DN20 filling valve under its cap
    d.cylAx(P(b, R - 0.01, zv), P(b, R + 0.03, zv), 0.024, 'steelw').hex = true;
    d.cylAx(P(b, R + 0.03, zv), P(b, R + 0.062, zv), 0.026, 'alu');
    // The density monitor on its self-closing coupling, under a rain hood
    const zd = z0 + h * 0.62, p = P(a, R + 0.075, zd), F = face(g, P(a, R, zd), na);
    d.cylAx(P(a, R - 0.01, zd), P(a, R + 0.025, zd), 0.016, 'brass').hex = true;
    d.cylAx(P(a, R + 0.02, zd), p, 0.011, 'steelw');
    dial(g, p, na, 0.05);
    const hood = strip([[-0.066, -0.03], [-0.066, 0.045], [-0.045, 0.062], [0.045, 0.062], [0.066, 0.045], [0.066, -0.03]], 0.0025);
    g.ext(F.at(0, 0, 0.0), na, 0.11, hood, 'steelw', { u: [-na[1], na[0], 0] });
  } else {
    // The oil drain and sampling valve: body, spindle, blanking cap
    d.cylAx(P(a, R - 0.01, zv), P(a, R + 0.045, zv), 0.016, 'brass');
    d.cylAx(P(a, R + 0.018, zv), P(a, R + 0.04, zv), 0.023, 'brass').hex = true;
    d.cylAx(P(a, R + 0.045, zv), P(a, R + 0.07, zv), 0.021, 'steelw');
    const q = P(a, R + 0.029, zv);
    d.cylAx(q, [q[0], q[1], zv + 0.045], 0.008, 'brass');
    d.box(q[0], q[1], zv + 0.045, 0.045, 0.012, 0.008, 'valve', a + Math.PI / 2);
    // The tan delta tap: the insulation's outer screen brought out through a small bushing, earthed by its cap
    d.cylAx(P(b, R - 0.01, zv), P(b, R + 0.012, zv), 0.03, 'alu');
    d.cylAx(P(b, R + 0.012, zv), P(b, R + 0.045, zv), 0.019, 'steelw');
  }
}

/* The steel plate the feet bolt to on the support, s square and t thick from z. On a tube (its radius rt
   at the top, under a cap plate) four ribs carry the feet's load from the corners back to it. */
export function mountPlate(g, y, z, s, t, rt) {
  g.box(0, y, z, s, s, t, 'galv').only2d = true;
  sheet(g, [0, y, z], [0, 0, 1], rrect(s, s, 0.02, 2), t, 'galv');
  if (!rt) return;
  const cap = (rt / 0.82 + 0.06) * Math.SQRT2 + 0.004, e = s * Math.SQRT1_2 - 0.05, a = rt - 0.004;
  if (e < cap + 0.03) return;
  for (const [i, j] of [[1, 1], [-1, 1], [-1, -1], [1, -1]]) {
    const u = [i * Math.SQRT1_2, j * Math.SQRT1_2, 0], n = [u[1], -u[0], 0];
    g.ext([-n[0] * 0.006, y - n[1] * 0.006, z], n, 0.012, [[a, -0.031 - (e - a) * 0.45], [e, -0.03], [e, 0], [cap, 0], [cap, -0.031], [a, -0.031]], 'galv', { u });
  }
}

def({
  type: 'ct', name: 'Current transformer', short: 'Current transformer', group: 'instr', desig: 'T1', role: 'series', kind: 'bay',
  params: [
    { k: 'variant', label: 'Design', opts: [['head', 'Top core (head)'], ['tank', 'Hairpin (tank)']], def: () => 'head', tip: '' , tipOpts: {
      head: 'the cores sit in a head on top of the insulator, the primary terminals either side of it.',
      tank: 'the cores sit in a tank at the bottom; the primary runs down the insulator and back in a hairpin.' } },
    { k: 'medium', label: 'Insulation medium', opts: [['oil', 'Oil and paper'], ['sf6', 'SF6 gas']], def: () => 'oil', when: P => P.variant !== 'tank',
      tip: 'An oil unit has a bellows above the head and an oil level window. An SF6 unit has a rupture disc on the head and a gas density monitor at the base. Hairpin units are oil.' },
    SUPH, CREEP,
    { k: 'headD', label: 'Head diameter', unit: 'm', min: 0.2, max: 2, step: 0.05, def: (c, P) => r2(P.variant === 'tank' ? 0.4 + 0.0008 * c.Um : 0.45 + 0.001 * c.Um), tip: 'The default goes by the voltage alone. In a top core unit larger cores need a wider head: one maker\'s 245 kV head has a flange of 685 mm with smaller cores and 750 mm with larger ones.' },
    { k: 'insH', label: 'Insulator height', unit: 'm', min: 0.3, max: 7, step: 0.05, def: (c, P) => ctInsH(c, P), tip: 'Flange to flange. The default puts P1/P2 where the makers\' tables do at this voltage and creepage.' },
    { k: 'support', label: SUPPORT.label, opts: SUPPORT.opts, def: c => c.Um <= 170 ? 'common' : 'individual' },
    // SF6 units come with composite insulators as standard
    { ...MAT, def: (c, P) => P.medium === 'sf6' && P.variant !== 'tank' ? 'poly' : 'porc' },
    { k: 'ratio', label: 'Ratio', text: true, def: c => { const I = c.Irf || 1250; return `${I}-${Math.round(I / 2)}/1 A`; }, tip: 'Primary current (A) and the tapping, over the 1 A secondary. Taps of 1:2 or 1:2:4 (also written 2x1000) change the primary, with a link plate on the head; others are secondary taps. The largest primary current sizes the terminals: a round stud below 800 A, then a pad with 4, 6 or 8 holes.' },
    { k: 'cores', label: 'Cores', text: true, def: () => '5P20, 5P20, 0.5, 0.2S', tip: 'Class of each core: protection, then metering. More or larger cores make the head taller, or the tank on a hairpin unit, and each core has its own cable.' },
  ],
  len: P => P.headD + 0.9,
  build(P, ctx) {
    const g = new Geo(), c = ctx.c, z0 = P.supH, term = [], Rh = P.headD / 2, tank = P.variant === 'tank';
    const sf6 = P.medium === 'sf6' && !tank, n = Math.min(10, ctCores(P.cores).length);
    const ip = ctPrimaries(P.ratio), T = ctTerm(ip[0] || c.Irf || 1250), links = ctReconnect(ip) ? ip.length : 0;
    /* The insulator's core and shed radii. A top core's carries the secondary leads down in an earthed tube
       inside the main insulation (scaled off JOF's outlines: core 241 mm to 170 kV, 295 mm above); a hairpin's is wider,
       round both legs of the primary, and tapers. It never outgrows the head it carries. */
    const rc = Math.min(tank ? 0.14 + 0.012 * P.insH : (0.105 + 0.014 * P.insH) * (sf6 ? 1.15 : 1), Rh * 0.62), ri = { rc, r: rc + 0.05 }, tp = tank ? [1.12, 0.84] : [1.03, 0.97];
    const foot = rc * tp[0] * 1.33 + 0.046, neck = rc * tp[1] * 1.33, top = neck + 0.046;
    const sup = support(g, ctx, P, [0], z0), PL = 0.02;   // PL: the mounting plate under the feet
    const rt = P.support === 'individual' && P.supStyle !== 'lattice' ? legR(z0) * 0.82 : 0;
    const t0 = ctTank(c), Rt = t0.Rt, xi = tank ? Rt : 0.22 + 0.0004 * c.Um, zg = z0 - 0.04;
    ctx.ph.forEach((y, k) => {
      let zb, zc, zm, ztop;
      if (tank) {
        // Hairpin: the cores in an earthed tank on two channels, with the secondary terminal box; a small
        // head on top with P1 and P2, the links and the bellows.
        const { Hh, hbl } = t0, Ht = t0.Ht * ctTankK(P.cores), bs = 2 * Rt + 0.1, zt = z0 + 0.1, Hc = z0 + 0.04 + Ht - zt, hf = Hc - clamp(Hc * 0.26, 0.05, 0.14), fr = Rt + 0.03;
        mountPlate(g, y, z0, bs, PL, rt);
        const ry = Rt * 0.62, S = upn(0.08), L = 2 * Rt + 0.04;
        for (const s of [-1, 1]) {
          g.box(0, y + s * ry, z0 + PL, L, 0.045, 0.08, 'galv').only2d = true;
          steel(g, [-s * L / 2, y + s * (ry - 0.02), z0 + PL + 0.04], [s * L / 2, y + s * (ry - 0.02), z0 + PL + 0.04], S.map(v => [v[0], v[1]]), [0, 0, 1], 'galv');
        }
        bolts(g, [-1, 1].flatMap(a => [-1, 1].map(b => [a * (L / 2 - 0.04), y + b * (ry + 0.008), z0 + PL + 0.008])), [0, 0, 1], 0.014);
        casting(g, y, zt, [[0, 0], [0, Rt * 0.86], [0.03, Rt, 0.03], [hf, Rt], [hf, fr], [hf + 0.014, fr, 0.002], [hf + 0.014, fr - 0.001], [hf + 0.03, fr, 0.002], [hf + 0.03, Rt * 0.99], [hf + 0.036, Rt * 0.97], [Hc - 0.014, foot * 1.06, 0.03], [Hc, foot, 0.006], [Hc, 0]], 'tank',
          [[0, hf + 0.03, Rt], [hf, 0.03, fr], [hf + 0.03, Hc - hf - 0.03, Rt, foot]]);
        boltCircle(g, [0, y, zt + hf + 0.03], Rt + 0.013, Rt > 0.45 ? 24 : 20, [0, 0, 1], 0.009);
        lugs(g, y, zt + hf + 0.03, Rt, 'tank');
        flankFittings(g, y, Rt, zt, zt + hf, z0 + PL, false, 'steelw');
        const hBox = Math.min(0.42, t0.Ht * 0.8);
        // (the box stands clear of the cover flange, its leads through a short duct)
        const hd = Math.min(0.12, hf * 0.6);
        g.box(xi + 0.01, y, zt + Math.min(hf, hBox) * 0.5 - hd / 2, 0.08, 0.2, hd, 'tank');
        secondaryBox(g, y, xi + 0.045, xi + 0.26, xi + 0.13, z0 + 0.1, hBox, n, zg);
        zb = z0 + 0.04 + Ht;
        flange(g, y, zb, foot);
        housing(g, y, zb + 0.05, P.insH, ri, P.mat, tp); zc = zb + 0.05 + P.insH;
        flange(g, y, zc, top);
        const zh = zc + 0.05, HB = hbl + Rh * 0.315;
        casting(g, y, zh, [[0, neck], [Hh * 0.22, Rh, Math.min(0.05, Hh * 0.15)], [Hh * 0.9, Rh, Math.min(0.03, Hh * 0.08)], [Hh, Rh * 0.9, 0.01], [Hh, 0]], 'paint',
          [[0, Hh * 0.2, neck, Rh], [Hh * 0.2, Hh * 0.8, Rh]]);
        zm = zh + Hh * 0.5;
        ztop = bellowsCover(g, y, zh + Hh, Rh * 0.94, HB);
        if (links) flankLinks(g, y, zm, Rh, links, 'paint');
        terminals(g, y, zm, Rh, T, { rmax: Hh * 0.36, m: 'paint', links, ring: c.Um >= 362 });
      } else {
        // Top core: an earthed base with the secondary terminal box, the insulator carrying the secondary
        // leads down, the core head with P1 and P2 either side, and on top its bellows (oil) or its rupture
        // disc (SF6).
        const { Hb, Hh: H0 } = ctHead(c), Hh = H0 * ctHeadK(P.cores), Rb = xi;
        const s = c.Um <= 170 ? 0.45 : !sf6 || c.Um <= 300 ? 0.6 : 0.8, bs = s + 0.16, rb = Math.max(Math.min(Rb, s * 0.5), foot + 0.004), rf = s * Math.SQRT1_2;
        zb = z0 + 0.16 + Hb;
        mountPlate(g, y, z0, bs, PL, rt);
        // The base: a cast pan on four legs, the leads' duct to the terminal box on its side
        const zl = z0 + PL, hl = 0.1, H = zb - zl - hl, zs = H - Math.max(0.03, Math.min(0.12, (rb - foot) * 0.9 + 0.02));
        casting(g, y, zl + hl, [[0, 0], [0, rb * 0.8], [0.035, rb, 0.03], [zs, rb, 0.03], [H - 0.012, foot * 1.02, 0.02], [H, foot, 0.004], [H, 0]], 'paint', [[0, zs, rb], [zs, H - zs, rb, foot]]);
        for (let i = 0; i < 4; i++) {
          const a = Math.PI / 4 + i * Math.PI / 2, u = [Math.cos(a), Math.sin(a), 0], w = 0.085, e = rf + 0.045, zt = Math.min(zs, hl + zs * 0.75);
          g.ext([-u[1] * w / 2, y + u[0] * w / 2, zl], [u[1], -u[0], 0], w, [[rb * 0.55, hl + 0.004], [rf - 0.06, 0.02], [rf - 0.065, 0], [e, 0], [e, 0.018], [rf - 0.022, 0.026], [rb + 0.012, zt], [rb * 0.9, zt + 0.02]], 'paint', { u });
          g.box(u[0] * (rf - 0.01), y + u[1] * (rf - 0.01), zl, 0.08, 0.08, hl, 'paint', a).only2d = true;
        }
        bolts(g, [0, 1, 2, 3].map(i => { const a = Math.PI / 4 + i * Math.PI / 2; return [Math.cos(a) * (rf + 0.012), y + Math.sin(a) * (rf + 0.012), zl + 0.021]; }), [0, 0, 1], 0.014);
        const hBox = Math.min(0.42, Hb), zd = z0 + 0.1 + hBox * 0.55;
        g.box((rb * 0.9 + xi) / 2, y, zd - 0.06, xi - rb * 0.9 + 0.004, Math.min(0.2, rb), 0.12, 'paint');
        flankFittings(g, y, rb, zl + hl, zl + hl + zs, zl, sf6, 'alu');
        secondaryBox(g, y, xi, xi + 0.26, xi + 0.13, z0 + 0.1, hBox, n, zg);
        flange(g, y, zb, foot);
        housing(g, y, zb + 0.05, P.insH, ri, P.mat, tp); zc = zb + 0.05 + P.insH;
        flange(g, y, zc, top);
        /* The head, from the insulator's flange: the pot flares out to its full width under the terminals,
           its cover is bolted on above them. The terminals are at 0.65 of its height, as in the outlines. */
        const zn = zc + 0.05, zh = zn + Hh, fz = Hh * 0.87, ft = 0.036, fr = Rh + 0.026;
        const pot = [[0, neck], [0.02, neck * 0.98], [Hh * 0.27, Rh * 0.99, Math.min(0.1, Hh * 0.16)], [fz, Rh], [fz, fr], [fz + ft / 2 - 0.001, fr], [fz + ft / 2 + 0.001, fr], [fz + ft, fr, 0.003]];
        const lid = sf6 ? [[fz + ft, Rh * 0.955], [fz + ft + 0.015, Rh * 0.95], [Hh + 0.06, Rh * 0.7, 0.12], [Hh + 0.1, Rh * 0.4], [Hh + 0.1, 0]]
          : [[fz + ft, Rh * 0.93], [Hh + 0.03, Rh * 0.7, 0.04], [Hh + 0.066, Rh * 0.68], [Hh + 0.066, 0]];
        casting(g, y, zn, [...pot, ...lid], 'paint', [[0, Hh * 0.27, neck, Rh], [Hh * 0.27, fz + ft - Hh * 0.27, Rh], [fz, ft, fr], [fz + ft, sf6 ? Hh + 0.1 - fz - ft : Hh + 0.066 - fz - ft, Rh * (sf6 ? 0.98 : 0.93), Rh * (sf6 ? 0.4 : 0.68)]]);
        new Detail(g).rev([0, y, zn + fz + ft / 2 - 0.002], [0, 0, 1], [[0, fr], [0, fr + 0.0015], [0.004, fr + 0.0015], [0.004, fr]], 'rubber');
        const nb = 4 * Math.round(clamp(Rh * 2 * Math.PI / 0.09 / 4, 4, 9));
        boltCircle(g, [0, y, zn + fz + ft], Rh + 0.013, nb, [0, 0, 1], 0.009);
        lugs(g, y, zn + fz + ft, Rh + (sf6 ? 0.02 : 0.004), 'paint');
        zm = zn + Hh * 0.65;
        ztop = sf6 ? ruptureDisc(g, y, zh + 0.1, Rh) : bellowsCover(g, y, zh + 0.066, Rh * 0.9, 0.194 + 0.0004 * c.Um + Rh * 0.2475);
        terminals(g, y, zm, Rh, T, { rmax: Hh * 0.17, m: 'paint', links, face: true, sf6, ring: c.Um >= 362 });
      }
      term.push({ a: [-(Rh + 0.33), y, zm], b: [Rh + 0.33, y, zm] });
      ctx.live.push({ k, lowZ: zc, insBase: zb, halfW: Rh + 0.14 });
    });
    marshal(g, sup, ctx, xi + 0.13, zg, z0, { r: 0.022 * clamp(Math.sqrt(n / 4), 1, 1.5) });
    return { prims: g.p, term };
  },
});
