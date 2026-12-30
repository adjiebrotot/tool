/* Gas-insulated busduct: the pieces a run of it is put together from, for the gas-to-air bushings of a
   GIS (gas-air-bushing.js) and the duct between them and the panel (gasduct.js).

     one a phase   the outside diameter, the flanges and the spacing of the enclosures by class (AZZ CGIT
                   data sheet: 241, 343 and 368 mm at 145 and 172 kV, 307, 406 and 457 at 242 and 300, 375,
                   483 and 559 at 362, 508, 648 and 711 at 420 and 550). Siemens draws the same: 309 mm at
                   245 kV (8DN9, brochure of 2014), 522 mm over flanges of 640 at 420 (8DQ1, 2014).
                   At 72.5 kV judged. They run one above another, so a run takes the width of one and
                   neighbours' runs stay apart; POWERGRID asks for them side by side, one above another
                   where the employer agrees (GIS specification, layout of the GIB)
     one for three to 245 kV: 515 mm over flanges of 560 at 145 kV (Siemens 8DN8, E50001-G620-A122, line
                   bay, scaled off its 3370 mm). The others go with it, judged
     dry air       a quarter wider: a 145 kV bay in clean air is 1000 mm wide (Siemens Energy 8VN1), the
                   SF6 one 800 (8DN8). At 420 kV the phases stand 1200 mm apart (8VQ3, flyer of 2024)
     turns         a square angle housing, its far end closed by a bolted cover (Passoni & Villa, PABS)
     bellows       stainless steel, its tie rods across it, copper across it (POWERGRID GIS specification)
     supports      a steel portal with a beam and a cradle under each enclosure. How far apart is judged
                   (gasduct.js, at most 12 m): the 145 kV tube of the AZZ sheet, 26 kg/m and 7.6 mm of wall,
                   then sags 27 mm, 1/440 of the span, and carries 15 MPa

   Lengths in metres. A run is drawn along a line of corner points, square at each. */

import { interp, pedestal, Geo } from './common.js';
import { Detail, bolts, boltCircle } from './detail.js';
import { rrect, plate, steel, ipe, strip } from './shapes.js';
import { cross, norm, sub, len, place } from '../geo.js';

const Z = [0, 0, 1], flat = q => { if (q) q.only2d = true; return q; };
const SH = 'paint';   // the enclosures' light grey, inside and out of doors
export const go = (p, u, d) => p.map((v, i) => v + u[i] * d);

// Outside diameter of the enclosure, of its flanges, and the spacing between two
const ONE = [[72.5, 0.2, 0.3, 0.36], [145, 0.241, 0.343, 0.368], [172, 0.241, 0.343, 0.368], [242, 0.307, 0.406, 0.457], [300, 0.307, 0.406, 0.457], [362, 0.375, 0.483, 0.559], [420, 0.508, 0.648, 0.711], [550, 0.508, 0.648, 0.711], [800, 0.676, 0.775, 1.0]];
const THREE = [[72.5, 0.4, 0.46], [145, 0.52, 0.58], [170, 0.52, 0.58], [245, 0.65, 0.71]];
const AIRF = [[145, 1.25], [420, 1.2 / 0.711]];   // how much further apart in dry air
/* The enclosure for a class: r and R the radius of the shell and of its flanges, f the spacing of
   three, e from a turn's middle to its flanges, n how many enclosures a circuit has */
export function ductOf(Um, three, gas) {
  const k = gas === 'air' ? 1.25 : 1, [od, fl, f] = interp(three ? THREE : ONE, Um), r = od / 2 * k;
  return { r, R: r + (fl - od) / 2, f: three ? 0 : f * (gas === 'air' ? interp(AIRF, Um)[0] : 1), e: r + 0.1, n: three ? 1 : 3, Um };
}
// The heights of a circuit's enclosures, the lowest at z
export const levels = (D, z) => Array.from({ length: D.n }, (_, i) => z + i * D.f);
/* Where a duct leaves a GIS hall: over the switchgear and the equipment door's head (indoor.js: the
   gear's height and 0.4 m, on a floor of 0.3), the wall plate clear of the lintel. H the gear's height. */
export const gearH = Um => (Um <= 72.5 ? 2.9 : Um <= 170 ? 3.6 : 4.5);
export const exitZ = (D, H) => Math.ceil((0.3 + Math.max(2.7, H + 0.4) + 0.15 + D.R + 0.1) * 20) / 20;

/* The head of a bushing (gas-air-bushing.js says from where): the radius of the shield round it, and from
   420 kV of the corona ring over that. Its live parts reach no further to the sides, which is what the
   checks go by (gasduct.js). */
export const AIRB = 1.25;   // dry air: the insulator a size up
const HEAD = [[36, 0.1], [72.5, 0.12], [100, 0.145], [170, 0.145], [245, 0.155], [300, 0.155], [362, 0.21], [420, 0.228], [550, 0.305], [800, 0.305]];
export const headR = (Um, gas) => interp(HEAD, Um)[0] * (gas === 'air' ? AIRB : 1);
export const ringR = Um => (Um < 400 ? 0 : interp([[550, 0.375], [800, 0.55]], Um)[0]);
export const liveR = (Um, gas) => Math.max(ringR(Um), headR(Um, gas));

/* ---- Pieces ---------------------------------------------------------------------------------- */
// Two flanges bolted up on c, the enclosure running along u
export function joint(g, c, u, D, R = D.R, r = D.r) {
  const t = 0.03, n = 2 * Math.round(3 + R * 13), rb = (R + r) / 2 + 0.004;
  flat(g.cylAx(go(c, u, -t), go(c, u, t), R, SH));
  g.rev(c, u, [[-t, r - 0.004], [-t, R], [-0.004, R], [-0.004, R - 0.008], [0.004, R - 0.008], [0.004, R], [t, R], [t, r - 0.004]], SH, 28);
  for (const s of [-1, 1]) { const q = boltCircle(g, go(c, u, s * t), rb, n, u.map(v => v * s), 0.011); if (q) q.fine = true; }
}
// A flange at c closed by a blank cover, looking out along u; vent, with the rupture disc on it
export function cover(g, c, u, D, vent = false) {
  const R = D.R, r = D.r, n = 2 * Math.round(3 + R * 13);
  flat(g.cylAx(go(c, u, -0.03), go(c, u, 0.035), R, SH));
  g.rev(c, u, [[-0.03, r - 0.004], [-0.03, R], [-0.003, R], [-0.003, R - 0.008], [0.003, R - 0.008], [0.003, R], [0.03, R], [0.034, R - 0.006], [0.034, r * 0.8], [0.026, r * 0.74], [0.026, 0]], SH, 28);
  const q = boltCircle(g, go(c, u, 0.034), (R + r) / 2 + 0.004, n, u, 0.012);
  if (q) q.fine = true;
  if (vent) {   // (a plate stood off the disc turns the gas aside)
    const a = r * 0.45;
    g.rev(go(c, u, 0.026), u, [[0, a], [0.03, a], [0.03, a * 0.8], [0.05, a * 0.4], [0.075, a * 0.4], [0.075, a * 1.1], [0.083, a * 1.1], [0.083, 0]], 'steelw', 20);
  }
}
// A straight length from a to b, flanged where one shipping length meets the next (up to 6 m)
export function pipe(g, a, b, D) {
  const d = sub(b, a), L = len(d);
  if (L < 0.01) return;
  const u = norm(d), n = Math.max(1, Math.ceil(L / 6 - 0.05));
  g.cylAx(a, b, D.r, SH);
  for (let i = 1; i < n; i++) joint(g, go(a, u, L * i / n), u, D);
}
/* A square turn about p: in along u, out along v. The housing runs through along the leg it stands
   on (through: 'u' or 'v') and is closed by a cover past the turn; a flange on each opening. */
export function turn(g, p, u, v, D, { through = 'u', vent = false, bare = '' } = {}) {
  const { e, r } = D, a = through === 'u' ? u : v.map(q => -q), b = through === 'u' ? v : u.map(q => -q);
  g.cylAx(go(p, a, -e), go(p, a, e), r, SH);
  g.cylAx(p, go(p, b, e), r, SH);
  cover(g, go(p, a, e), a, D, vent);
  if (bare !== 'u') joint(g, go(p, u, -e), u, D);
  if (bare !== 'v') joint(g, go(p, v, e), v, D);
}
// An expansion joint from a along u, 2h long over its flanges: the bellows, tie rods and an earth strap across it
export const BELLOWS = 0.42;
export function bellows(g, a, u, D) {
  const L = BELLOWS, b = go(a, u, L), n = 7, t = (L - 0.12) / n, r = D.r, R = D.R - 0.02, prof = [[0.02, r], [0.05, r], [0.05, r - 0.01]];
  for (let i = 0; i < n; i++) prof.push([0.06 + t * i, r - 0.01], [0.06 + t * (i + 0.3), R - 0.02], [0.06 + t * (i + 0.7), R - 0.02], [0.06 + t * (i + 1), r - 0.01]);
  prof.push([L - 0.05, r - 0.01], [L - 0.05, r], [L - 0.02, r]);   // (its necks welded into the flanges)
  flat(g.cylAx(go(a, u, 0.05), go(a, u, L - 0.05), R - 0.02, 'galv'));
  g.rev(a, u, prof, 'galv', 28);
  joint(g, a, u, D, D.R + 0.03);
  joint(g, b, u, D, D.R + 0.03);
  const d = new Detail(g), w = norm(Math.abs(u[2]) > 0.9 ? [1, 0, 0] : cross(Z, u)), h = cross(u, w), rr = D.R + 0.014;
  for (let i = 0; i < 4; i++) {
    const q = Math.PI / 4 + i * Math.PI / 2, m = k => go(go(go(a, u, k), w, rr * Math.cos(q)), h, rr * Math.sin(q));
    d.cylAx(m(-0.08), m(L + 0.08), 0.009, 'galv');
    for (const k of [-0.05, L + 0.03]) d.cylAx(m(k), m(k + 0.02), 0.018, 'galv').hex = true;
  }
  const s = k => go(go(a, u, k), h, D.R + 0.034);
  d.tube([s(-0.01), go(s(L * 0.3), h, 0.05), go(s(L * 0.7), h, 0.05), s(L + 0.01)], 0.012, 'cu');
}
/* A run through the corner points pts: flanges at both ends, a turn at each corner. swell: how far
   along a leg its bellows stands, null for none (POWERGRID: where the ground or the heat moves the
   parts apart); as a rule one on each leg over 7 m. */
export const swells = (i, L) => (L > 7 ? 1.1 : null);
export function run(g, pts, D, { a = true, b = true, swell = swells } = {}) {
  const U = pts.slice(1).map((p, i) => norm(sub(p, pts[i])));
  pts.slice(1).forEach((q, i) => {
    const p = pts[i], u = U[i], s0 = i ? D.e : 0, L = len(sub(q, p)), s1 = L - (i < U.length - 1 ? D.e : 0);
    const m = Math.abs(u[2]) < 0.1 ? swell(i, s1 - s0) : null;
    if (m != null && m > s0 + 0.05 && m + BELLOWS < s1 - 0.05) {
      pipe(g, go(p, u, s0), go(p, u, m), D); bellows(g, go(p, u, m), u, D); pipe(g, go(p, u, m + BELLOWS), go(p, u, s1), D);
    } else pipe(g, go(p, u, s0), go(p, u, s1), D);
    if (i) turn(g, p, U[i - 1], u, D, { through: Math.abs(u[2]) > 0.9 && u[2] > 0 ? 'v' : 'u', vent: u[2] < -0.9 });
  });
  if (a) joint(g, pts[0], U[0], D);
  if (b) joint(g, pts[pts.length - 1], U[U.length - 1], D);
}

/* ---- What carries it --------------------------------------------------------------------------- */
const BEAM = 0.12, SEAT = 0.05, FOOT = 0.5;   // the beams' depth; the least of a cradle under the shell
/* A cradle on a beam under an enclosure along x at [x, y, z]: a cast saddle to the shell, its strap over */
function cradle(g, x, y, z, D) {
  const zb = z - D.r - SEAT, w = D.r * 0.8, m = 6, a0 = Math.acos(w / D.r), d = new Detail(g);
  flat(g.box(x, y, zb, 0.1, 2 * w + 0.1, SEAT + D.r * 0.3, 'steel'));
  const arc = Array.from({ length: m + 1 }, (_, i) => { const t = -a0 - (Math.PI - 2 * a0) * i / m; return [D.r * Math.cos(t), z - zb + D.r * Math.sin(t)]; });
  g.ext([x - 0.05, y, zb], [1, 0, 0], 0.1, [[-w - 0.05, 0], [w + 0.05, 0], [w + 0.05, 0.02], [w, 0.03], ...arc, [-w, 0.03], [-w - 0.05, 0.02]], 'steel', { u: [0, 1, 0] });
  g.rev([x - 0.03, y, z], [1, 0, 0], [[0, D.r - 0.002], [0, D.r + 0.008], [0.06, D.r + 0.008], [0.06, D.r - 0.002]], 'galv', 28);
  bolts(d, [-1, 1].map(s => [x, y + s * (w + 0.028), zb + 0.02]), Z, 0.011);
}
// How low the middle of the lowest enclosure may come over its radius: on beams on the shortest posts
export const LOWEST = SEAT + BEAM + FOOT;
// A single column under an enclosure along x at height z, its copper up to the shell
export function column(g, z, D, { style = 'tube' } = {}) {
  const w = pedestal(g, 0, 0, z - D.r - SEAT, style);
  cradle(g, 0, 0, z, D);
  const d = new Detail(g), y = style === 'lattice' ? w - 0.05 : 0, x = w + 0.07;
  d.box(x, y, 0.5, 0.008, 0.04, z - D.r * 0.6 - 0.5, 'cu');
  d.box(w + 0.04, y, 0.5, 0.06, 0.04, 0.008, 'cu');
  d.ext([x + 0.004, y, z - D.r * 0.6 - 0.02], [0, -1, 0], Math.max(0.02, y - D.r * 0.75), strip([[0, 0], [0, 0.03]], 0.008), 'cu', { u: [1, 0, 0] });
}
// Copper across the enclosures of a circuit, one to the next (IEC 62271-203: currents run back in them)
export function bond(g, x, zs, D) {
  new Detail(g).ext([x - 0.02, -D.r, zs[0]], [1, 0, 0], 0.04, strip([[0, 0], [-0.03, 0], [-0.03, zs[zs.length - 1] - zs[0]], [0, zs[zs.length - 1] - zs[0]]], 0.008), 'cu', { u: [0, 1, 0] });
  if (zs.length > 2) new Detail(g).box(x, -D.r - 0.013, zs[1] - 0.02, 0.04, 0.03, 0.04, 'cu');
}
/* A portal across a run along x, at x = 0 of its own frame: two posts, a beam under each enclosure at
   the heights zs. o: { style 'lattice' or 'tube', earth, no: heights with no cradle } */
export const portalHalf = (D, zs, style) => D.R + 0.08 + (style === 'lattice' ? Math.min(0.5, Math.max(0.3, 0.22 + 0.045 * zs[zs.length - 1])) / 2 : 0.09 + 0.014 * zs[zs.length - 1]);
export const portalTop = (D, zs) => zs[zs.length - 1] - D.r - SEAT - BEAM;   // how high its posts are
export function portal(g, x, zs, D, { style = 'tube' } = {}) {
  const top = portalTop(D, zs), y0 = portalHalf(D, zs, style), S = ipe(BEAM), d = new Detail(g);
  let w = 0.1;
  for (const s of [-1, 1]) w = pedestal(g, x, s * y0, top, style);
  zs.forEach((z, i) => {
    const zb = z - D.r - SEAT - BEAM / 2, last = i === zs.length - 1, L = last ? y0 + w + 0.06 : y0 - w + 0.01;
    flat(g.box(x, 0, zb - BEAM / 2, 0.066, 2 * L, BEAM, 'steel'));
    steel(g, [x, -L, zb], [x, L, zb], S, Z, 'steel');
    if (!last) for (const s of [-1, 1]) d.box(x, s * (L - 0.008), zb - 0.08, 0.14, 0.012, 0.16, 'steel');   // (its end plates on the posts)
    cradle(g, x, 0, z, D);
  });
  // Crossed ties between the posts, below the lowest beam
  const z1 = zs[0] - D.r - SEAT - BEAM - 0.15, zf = 0.55;
  if (z1 - zf > 0.9) for (const s of [-1, 1]) g.cylAx([x + s * 0.02, -s * (y0 - w * 0.9), zf], [x + s * 0.02, s * (y0 - w * 0.9), z1], 0.018, 'steel');
  // The enclosure's own copper to the earth grid, down one post (at every support, IEC 62271-203)
  const yb = y0 + w * (style === 'lattice' ? 1 : 0) - (style === 'lattice' ? 0.05 : 0), xc = x + w + 0.07;   // (clear of the cap plate)
  d.box(xc, yb, 0.5, 0.008, 0.04, zs[0] - D.r * 0.6 - 0.5, 'cu');
  d.box(x + w + 0.04, yb, 0.5, 0.06, 0.04, 0.008, 'cu');
  d.ext([xc + 0.004, yb, zs[0] - D.r * 0.6 - 0.02], [0, -1, 0], Math.max(0.02, yb - D.r * 0.75), strip([[0, 0], [0, 0.03]], 0.008), 'cu', { u: [1, 0, 0] });
  return { y0, w, top };
}
// Pieces drawn in a frame of their own along x, set down at [x, y] with x turned to the bearing u
export function setDown(g, x, y, u, draw) {
  const one = new Geo();
  draw(one);
  for (const q of place(one.p, [x, y, 0], Math.atan2(u[1], u[0]))) { delete q.o; delete q.L; g.p.push(q); }
}
/* The plate that closes the opening in a wall round a run along x, on each face of the wall (its faces at
   x = 0 and x = -t): the rubber boot to the enclosure, and outdoors a hood over it. */
export function wallSeal(g, zs, D, t) {
  const h = D.R + 0.1, z0 = zs[0] - h, z1 = zs[zs.length - 1] + h, d = new Detail(g), zm = (z0 + z1) / 2;
  for (const [x, s] of [[0, 1], [-t, -1]]) {
    flat(g.box(x + s * 0.008, 0, z0, 0.016, 2 * h, z1 - z0, 'galv'));
    plate(d, [x, 0, zm], [s, 0, 0], rrect(2 * h, z1 - z0, 0.02, 2), 0.012, 'galv', { u: [0, 1, 0], holes: zs.map(z => [0, z - zm, D.r + 0.02]) });
    for (const z of zs) g.rev([x + s * 0.01, 0, z], [s, 0, 0], [[0, D.r + 0.07], [0.02, D.r + 0.07], [0.03, D.r + 0.045], [0.06, D.r + 0.012], [0.12, D.r + 0.012], [0.12, D.r - 0.002]], 'rubber', 28);
    const at = [];
    for (const y of [-1, 1]) for (let i = 0, n = Math.max(2, Math.round((z1 - z0) / 0.3)); i <= n; i++) at.push([x + s * 0.012, y * (h - 0.035), z0 + 0.035 + (z1 - z0 - 0.07) * i / n]);
    bolts(g, at, [s, 0, 0], 0.01);
  }
  const hood = strip([[0, 0.1], [0.02, 0.06], [0.3, 0], [0.3, -0.04]], 0.004);
  flat(g.box(0.15, 0, z1 + 0.02, 0.3, 2 * h + 0.1, 0.05, 'galv'));
  d.ext([0.002, h + 0.05, z1 + 0.02], [0, -1, 0], 2 * h + 0.1, hood, 'galv', { u: [1, 0, 0] });
}
