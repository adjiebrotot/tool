/* Lightning mast (mast): one component of the library, in a file of its own (library.js gathers them).
   What it shares with the other structures is in structures.js.

   How real substation shield masts are built (the model follows a typical one, generalised over
   utility standards and makers' ranges):
   - Lattice: a square tower of four angle legs, tapered over its body and parallel for the last
     few metres under the spike. The base is about a twelfth of the height (makers'
     tables: 1.2 to 1.5 m at 15 m, 2.2 to 2.8 m at 30 m, 3.8 to 4.5 m at 50 m). It is bolted
     up from sections of about 6 m (the length of a galvanised angle), the legs spliced with
     cover plates and a plan bracing across each joint. K bracing low down, cross bracing in the
     narrow top. Each leg stands on its own base plate with four anchor bolts and cleats; a big
     mast stands on four chimneys, a small one on one block.
   - Tubular: a tapered steel pole in sections of 11.5 m or less (the galvanising bath), each
     slipped over the one below by about one and a half diameters, with jacking lugs either side
     to pull the joint home. A base plate on levelling nuts and grout, a ring of holding-down bolts
     (an 18 m pole takes 10 × M30, ESB), and a handhole at the foot.
   - The steel is its own down conductor. Each leg carries an earthing lug about 300 mm up
     (EirGrid OFS-SSS-421: two holes on every leg); two opposite legs (two bosses on a pole) are
     bonded to the earth grid.
   - Air terminal: a spike on a bolted base flange, a stepped tube and rod ending in a multi-prong
     head (Western Power fits multi-prong interceptor spikes to every mast). The tip is the
     height the rolling sphere or the protective angle is struck from, and the overall height.
   - Climbing: step bolts up one leg (two staggered lines up a pole) from 2.7 m, following the
     steel, with a fall-arrest rail beside them, above a barbed-wire anti-climb guard at 2.4 m.
     A short mast (head under 5 m) is worked from a ladder and has none.
   - Floodlights, where asked for: a lattice mast carries a lamp platform with a handrail at the
     top of its taper; a pole becomes a tilt-down mast (Western Power), hinged at the base with an
     earth braid across the hinge and a lamp head under the spike, so the lamps are serviced at
     ground level. */

import { Detail, bolt, boltCircle, placard } from './detail.js';
import { def, Geo, r2, riser, anchors } from './common.js';
import { tubularAt } from './structures.js';

/* ---- Sizes (m) ------------------------------------------------------------------------------- */
// Lattice base width (centre of the legs), about h/11 with a floor for short masts
export function latBase(h) { return r2(Math.min(4.6, Math.max(1.0, 0.065 * h + 0.35))); }
// Lattice top width, under the spike
export function latTop(h) { return r2(Math.min(0.9, Math.max(0.4, 0.25 + 0.012 * h))); }
// Pole radius at the base and under the spike
export function poleBase(h) { return r2(Math.min(0.85, Math.max(0.15, 0.08 + 0.012 * h))); }
export function poleTop(h) { return r2(Math.max(0.08, Math.min(0.16, poleBase(h) * 0.3))); }
/* Half the side of the mast's foundation on plan (the square it takes on the ground), from its
   resolved parameters, without building it: the Quick Builder spaces masts with it. */
export function mastFoot(P) {
  if (P.style === 'tubular') return poleBolts(P.h).side / 2;
  const wb = latBase(P.h);
  return wb >= 1.8 ? wb / 2 + 0.3 : (wb + 0.6) / 2;
}
// A pole's holding-down bolts (count and radius), their circle, the base plate and the pier side
function poleBolts(h) {
  const rb = poleBase(h), nb = h > 35 ? 16 : h > 22 ? 12 : h >= 15 ? 10 : 8, rbolt = h > 35 ? 0.021 : h > 22 ? 0.018 : 0.015;
  const Rf = rb + 0.11 + rbolt * 2, Rp = Rf + 0.07;
  return { nb, rbolt, Rf, Rp, side: r2(Math.max(1.6, 2 * Rp + 0.6)) };
}
const PIER = 0.3;            // the pier stands 0.3 m above finished ground level
const SEC_LAT = 6;           // lattice section, about one angle length
const SEC_POLE = 11.5;       // pole section, under a galvanising bath's length
const STEP0 = 2.7, GUARD = 2.4, PITCH = 0.4;
const CLIMB = 5;             // a mast whose head is lower than this is worked from a ladder: no climbing fittings
const CORNERS = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
const FACES = [[0, -1], [1, 0], [0, 1], [-1, 0]];

/* An earth bond: copper tape up from the grid at the pier's face xr, across the pier top to xu
   (clear of the base plate), up to the lug's height zl and in to the lug at (xl, y); s is the side
   (-1 or +1) along x. */
function bond(g, xr, xu, xl, y, zl, s) {
  riser(g, xr, y, PIER + 0.01, s, 0);
  const tape = [[xr - s * 0.01, y, PIER + 0.006], [xu, y, PIER + 0.006], [xu, y, zl], [xl, y, zl]];
  Object.assign(g.tube(tape, 0.006, 'cu'), { only3d: true });
}

/* ---- Air terminal ---------------------------------------------------------------------------- */
// From the mast head at z0 to the tip at h: base flange, tube, rod and a four-point head.
function airTerminal(g, z0, h) {
  const d = new Detail(g), L = h - z0;
  d.cyl(0, 0, z0, 0.09, 0.02, 'steel');
  boltCircle(g, [0, 0, z0 + 0.02], 0.068, 4, [0, 0, 1], 0.012);
  const zt = z0 + 0.02, L1 = Math.max(0.1, 0.45 * (L - 0.2)), zr = zt + L1, zh = h - 0.16;
  g.cyl(0, 0, zt, 0.045, L1, 'galv', 0.034);
  d.cyl(0, 0, zr - 0.04, 0.04, 0.06, 'galv');
  g.cyl(0, 0, zr, 0.02, Math.max(0.02, zh - zr), 'galv', 0.016);
  d.cyl(0, 0, zh, 0.026, 0.04, 'galv');
  // The centre point to the tip, three prongs splayed round it
  g.cylAx([0, 0, zh + 0.04], [0, 0, h], 0.012, 'galv', 0.002);
  for (let i = 0; i < 3; i++) {
    const a = i * 2 * Math.PI / 3 + Math.PI / 6, c = Math.cos(a), s = Math.sin(a);
    d.cylAx([0.018 * c, 0.018 * s, zh + 0.03], [0.075 * c, 0.075 * s, h - 0.035], 0.007, 'galv', 0.002);
  }
}

/* ---- Lattice --------------------------------------------------------------------------------- */
function lattice(g, P) {
  const h = P.h, d = new Detail(g);
  const wb = latBase(h), wt = Math.min(latTop(h), wb * 0.8);
  const z0 = PIER + 0.03, zt = Math.max(z0 + 1.5, h - P.finial);
  const zs = Math.max(z0 + 0.6, zt - Math.min(4, Math.max(1.2, 0.12 * (zt - z0))));
  const w = z => z >= zs ? wt : wb + (wt - wb) * (z - z0) / (zs - z0);

  // Foundations: four chimneys under a wide base, one block under a narrow one
  const ch = 0.6, four = wb >= 1.8;
  if (four) for (const [sx, sy] of CORNERS) g.box(sx * wb / 2, sy * wb / 2, 0, ch, ch, PIER, 'conc');
  else g.box(0, 0, 0, wb + ch, wb + ch, PIER, 'conc');
  // A base plate to each leg on its four anchor bolts, cleats up the leg's two flanges
  for (const [sx, sy] of CORNERS) {
    const X = sx * wb / 2, Y = sy * wb / 2;
    g.box(X, Y, PIER, 0.4, 0.4, 0.03, 'steel');
    anchors(g, X, Y, z0, 0.4);
    d.box(X, Y + sy * 0.03, z0, 0.012, 0.16, 0.24, 'steel');
    d.box(X + sx * 0.03, Y, z0, 0.16, 0.012, 0.24, 'steel');
  }

  // The body in sections, K braced while wide, cross braced as it narrows; then the parallel top
  const n = Math.max(1, Math.round((zs - z0) / SEC_LAT)), joints = [];
  for (let i = 0; i < n; i++) {
    const za = z0 + (zs - z0) * i / n, zb = z0 + (zs - z0) * (i + 1) / n;
    g.lat([0, 0, za], [0, 0, zb], w(za), 'galv', { w2: w(zb), br: w(za) > 1.6 ? 'k' : 'x' });
    if (i) joints.push(za);
  }
  g.lat([0, 0, zs], [0, 0, zt], wt, 'galv', { br: 'x' });
  joints.push(zs);
  g.box(0, 0, zt, wt + 0.12, wt + 0.12, 0.025, 'steel');

  // Leg splices: a cover plate on each outer flange with its bolts; a plan bracing across
  for (const z of joints) {
    const hw = w(z) / 2;
    for (const [sx, sy] of CORNERS) {
      const X = sx * hw, Y = sy * hw;
      d.box(X, Y + sy * 0.045, z - 0.25, 0.13, 0.012, 0.5, 'steel');
      d.box(X + sx * 0.045, Y, z - 0.25, 0.012, 0.13, 0.5, 'steel');
      for (const dz of [-0.17, 0, 0.17]) {
        bolt(g, [X, Y + sy * 0.051, z + dz], [0, sy, 0], 0.012);
        bolt(g, [X + sx * 0.051, Y, z + dz], [sx, 0, 0], 0.012);
      }
    }
    for (const s of [-1, 1]) g.cylAx([-hw, -s * hw, z], [hw, s * hw, z], 0.022, 'galv');
  }

  // Earthing lugs on every leg; two opposite legs bonded down the pier to the grid
  const zl = z0 + 0.3;
  for (const [sx, sy] of CORNERS) {
    const X = sx * w(zl) / 2, Y = sy * w(zl) / 2;
    d.box(X + sx * 0.05, Y, zl - 0.05, 0.012, 0.07, 0.1, 'galv');
    bolt(g, [X + sx * 0.056, Y, zl], [sx, 0, 0], 0.008);
    if (sx === sy) bond(g, sx * (wb / 2 + ch / 2 + 0.005), sx * wb / 2 + sx * 0.23, X + sx * 0.062, Y, zl, sx);
  }

  // Climbing up leg (-, -): step bolts on its two flanges in turn, a fall-arrest rail beside
  const leg = z => [-w(z) / 2, -w(z) / 2, z], climb = zt >= CLIMB;
  for (let z = STEP0, k = 0; climb && z < zt - 0.3; z += PITCH, k++) {
    const p = leg(z), a = k % 2 ? [0, -1] : [-1, 0], at = o => [p[0] + a[0] * o, p[1] + a[1] * o, z];
    d.cylAx(at(0.04), at(0.2), 0.008, 'galv');
    d.cylAx(at(0.19), [...at(0.19).slice(0, 2), z + 0.05], 0.008, 'galv');
  }
  const rail = z => { const p = leg(z); return [p[0] - 0.13, p[1] - 0.13, z]; };
  const ra = GUARD + 0.2;
  if (climb) {
    g.cylAx(rail(ra), rail(Math.min(zs, zt)), 0.013, 'steel');
    if (zt > zs + 0.1) g.cylAx(rail(zs), rail(zt + 0.2), 0.013, 'steel');
    for (let z = ra + 0.2; z < zt; z += 1.6) { const p = leg(z); d.cylAx([p[0] - 0.03, p[1] - 0.03, z], rail(z), 0.007, 'steel'); }
  }

  // Anti-climb guard: brackets off each leg, out and up, carrying barbed wire across every face
  if (climb) guard(g, d, w(GUARD) / 2);
  // A do-not-climb plate on the face beside the climbing leg, under the guard
  if (climb) {
    const yf = -w(1.8) / 2 - 0.05;
    d.box(0, yf - 0.006, 1.565, 0.32, 0.012, 0.47, 'sign');
    placard(g, [0, yf - 0.012, 1.8], [0, -1, 0], 0.3, 0.45, 'climb');
  }
  const foot = four ? wb / 2 + ch / 2 : (wb + ch) / 2, flood = P.lights === 'flood';
  // Half the steel's plan width at a height, with what stands off it
  const env = z => z < PIER ? foot : z < z0 + 0.45 ? wb / 2 + 0.25 + (flood ? 0.15 : 0) : z > zt + 0.2 ? 0.1 : Math.max(w(z) / 2 + 0.06,
    climb && z >= GUARD - 0.05 && z <= GUARD + 0.4 ? w(z) / 2 + 0.36 : 0, climb && z >= 2.6 ? w(z) / 2 + 0.21 : 0,
    flood && z >= zs - 1.6 && z <= zs + 1.6 ? w(zs) / 2 + 1.0 : 0, flood ? w(z) / 2 + 0.1 : 0);
  return { zt, foot, zs, w, env };
}
function guard(g, d, hw) {
  const z = GUARD, out = 0.32;
  for (const [sx, sy] of CORNERS) for (const [ax, ay] of [[sx, 0], [0, sy]]) {
    d.cylAx([sx * hw, sy * hw, z], [sx * hw + ax * out, sy * hw + ay * out, z + out], 0.01, 'galv');
  }
  // Three strands on each face, along its brackets
  for (const [nx, ny] of FACES) for (const f of [0.35, 0.68, 1]) {
    const o = hw + out * f;
    d.cylAx([nx * o - ny * hw, ny * o + nx * hw, z + out * f], [nx * o + ny * hw, ny * o - nx * hw, z + out * f], 0.0045, 'galv');
  }
}

/* ---- Tubular --------------------------------------------------------------------------------- */
function tubular(g, P, tilt) {
  const h = P.h, d = new Detail(g);
  const rb = poleBase(h), rt = poleTop(h), { nb, rbolt, Rf, Rp, side } = poleBolts(h);
  g.box(0, 0, 0, side, side, PIER, 'conc');
  // Grout under the base plate, levelling nuts below it, washer and two nuts above. The plate is
  // thick enough (60 mm) to carry the moment without stiffeners, as most utility poles are.
  g.cyl(0, 0, PIER, Rp - 0.02, 0.04, 'conc');
  const zp0 = PIER + 0.04, zp = zp0 + 0.06;
  g.cyl(0, 0, zp0, Rp, 0.06, 'steel');
  for (let i = 0; i < nb; i++) {
    const a = (i + 0.5) * 2 * Math.PI / nb, x = Math.cos(a) * Rf, y = Math.sin(a) * Rf;
    g.cyl(x, y, PIER, rbolt, zp + 0.1 - PIER, 'galv');
    Object.assign(d.cyl(x, y, PIER + 0.005, rbolt * 1.6, 0.03, 'galv'), { hex: true });
    d.cyl(x, y, zp, rbolt * 1.9, 0.006, 'galv');
    Object.assign(d.cyl(x, y, zp + 0.006, rbolt * 1.6, 0.03, 'galv'), { hex: true });
    Object.assign(d.cyl(x, y, zp + 0.038, rbolt * 1.6, 0.025, 'galv'), { hex: true });
  }

  const zt = Math.max(zp + 1.5, h - P.finial), L = zt - zp;
  const r = z => rb + (rt - rb) * (z - zp) / L;
  // A tilt-down mast: a short base stub, the hinge and its bolted flange; the pole above it
  let zs0 = zp;
  if (tilt) {
    const zh = zp + 1.1, rf = r(zh) + 0.08;
    g.cyl(0, 0, zp, rb, zh - zp, 'galv', r(zh));
    d.cyl(0, 0, zh - 0.03, rf, 0.03, 'steel');
    d.cyl(0, 0, zh, rf, 0.03, 'steel');
    // The flange bolted all round but at the hinge
    for (let i = 1; i < 8; i++) { const a = i * Math.PI / 4; bolt(g, [Math.cos(a) * (rf - 0.03), Math.sin(a) * (rf - 0.03), zh + 0.03], [0, 0, 1], 0.014); }
    // Hinge on +x: a lug off each half, a pin through them
    const xh = rf + 0.08;
    for (const s of [-1, 1]) d.box(xh - 0.06, s * 0.07, zh - 0.18, 0.2, 0.02, 0.36, 'steel');
    d.cylAx([xh, -0.11, zh], [xh, 0.11, zh], 0.03, 'galv');
    // An earth braid across the hinge, and the gin pole's socket on the hinge side
    Object.assign(g.tube([[r(zh - 0.3) + 0.01, 0.12, zh - 0.3], [xh + 0.07, 0.13, zh], [r(zh + 0.3) + 0.01, 0.12, zh + 0.3]], 0.012, 'cu'), { only3d: true });
    d.box(r(zp + 2.2) + 0.06, 0, zp + 2.05, 0.12, 0.14, 0.3, 'steel');
    zs0 = zh + 0.03;
  }
  // The pole in sections, each slipped over the one below, jacking lugs either side of a joint
  const n = Math.max(1, Math.ceil((zt - zs0) / SEC_POLE)), cuts = [];
  for (let i = 1; i < n; i++) cuts.push(zs0 + (zt - zs0) * i / n);
  const bot = [zs0, ...cuts.map(z => z - 1.5 * r(z))], top = [...cuts.map(z => z + 1.5 * r(z)), zt];
  for (let i = 0; i < n; i++) {
    const za = bot[i], zb = top[i], grow = i ? 0.012 : 0;
    g.cyl(0, 0, za, r(za) + grow, zb - za, 'galv', r(zb) + grow);
    if (i) for (const s of [-1, 1]) {
      d.box(s * (r(za - 0.25) + 0.03), 0, za - 0.33, 0.05, 0.03, 0.1, 'steel');
      d.box(s * (r(za + 0.3) + 0.045), 0, za + 0.25, 0.05, 0.03, 0.1, 'steel');
    }
  }
  d.cyl(0, 0, zt, rt + 0.04, 0.025, 'steel');

  // The handhole at the foot, on the side away from the climb
  const zhh = zp + 0.55, rh = r(zhh + 0.25);
  d.box(0, rh + 0.005, zhh, 0.26, 0.02, 0.5, 'steel');
  d.box(0, rh + 0.02, zhh + 0.03, 0.2, 0.012, 0.44, 'galv');
  for (const dz of [0.06, 0.44]) bolt(g, [0, rh + 0.026, zhh + dz], [0, 1, 0], 0.008);
  // Earthing bosses either side, bonded down the pier to the grid
  const ze = zp + 0.35;
  for (const s of [-1, 1]) {
    const xb = s * (r(ze) + 0.02);
    d.box(xb, 0, ze - 0.05, 0.04, 0.07, 0.1, 'galv');
    bolt(g, [xb + s * 0.02, 0, ze], [s, 0, 0], 0.008);
    bond(g, s * (side / 2 + 0.005), s * (Rp + 0.04), xb + s * 0.02, 0.05, ze, s);
  }

  // Climbing up -y: step bolts in two staggered lines, a fall-arrest rail between them. A
  // tilt-down mast is lowered, not climbed.
  if (!tilt && zt >= CLIMB) {
    for (let z = STEP0, k = 0; z < zt - 0.4; z += PITCH, k++) {
      const R = r(z), a = -Math.PI / 2 + (k % 2 ? 1 : -1) * 0.1 / R, c = Math.cos(a), s = Math.sin(a);
      d.cylAx([c * R, s * R, z], [c * (R + 0.17), s * (R + 0.17), z], 0.008, 'galv');
      d.cylAx([c * (R + 0.16), s * (R + 0.16), z], [c * (R + 0.16), s * (R + 0.16), z + 0.05], 0.008, 'galv');
    }
    // A do-not-climb plate under the first step, its flat back on the pole
    d.box(0, -(r(1.8) + 0.008), 1.565, 0.32, 0.012, 0.47, 'sign');
    placard(g, [0, -(r(1.8) + 0.014), 1.8], [0, -1, 0], 0.3, 0.45, 'climb');
    const ra = GUARD + 0.2, rail = z => [0, -(r(z) + 0.11), z];
    {
      g.cylAx(rail(ra), rail(zt + 0.2), 0.013, 'steel');
      for (let z = ra + 0.2; z < zt; z += 1.6) d.box(0, -(r(z) + 0.055), z, 0.04, 0.11, 0.05, 'steel');
    }
    // Anti-climb guard: brackets round the pole and barbed wire rings on them
    {
      const R = r(GUARD), out = 0.32;
      for (let i = 0; i < 6; i++) {
        const a = i * Math.PI / 3, c = Math.cos(a), s = Math.sin(a);
        d.cylAx([c * R, s * R, GUARD], [c * (R + out), s * (R + out), GUARD + out], 0.01, 'galv');
      }
      for (const f of [0.35, 0.68, 1]) d.ring(0, 0, GUARD + out * f, R + out * f, 0.0045, 'galv');
    }
  }
  const zl = zt - 0.7;
  const env = z => z < PIER ? side / 2 : z < zp + 0.1 ? Rp + 0.03 : z > zt + 0.2 ? 0.1 : Math.max(r(z) + 0.08, z <= ze ? Rp + 0.05 : 0,
    !tilt && zt >= CLIMB && z >= 2.6 ? r(z) + 0.19 : 0, !tilt && zt >= CLIMB && z >= GUARD - 0.05 && z <= GUARD + 0.4 ? r(GUARD) + 0.34 : 0,
    tilt && z <= zp + 2.4 ? r(zp + 1.1) + 0.3 : 0, tilt && z >= zl - 0.6 && z <= zl + 0.2 ? r(zl) + 1.03 : 0);
  return { zt, foot: side / 2, r, env };
}

/* ---- Floodlights ----------------------------------------------------------------------------- */
// A flood lantern on its yoke, its glass facing out along yaw
function lamp(g, d, x, y, z, yaw) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  d.box(x - c * 0.06, y - s * 0.06, z - 0.05, 0.04, 0.3, 0.05, 'galv', yaw);
  g.box(x + c * 0.08, y + s * 0.08, z, 0.16, 0.42, 0.34, 'paintd', yaw);
  d.box(x + c * 0.165, y + s * 0.165, z + 0.02, 0.012, 0.36, 0.28, 'glass', yaw);
}
function latticeLamps(g, L) {
  const d = new Detail(g), z = L.zs, hw = L.w(z) / 2, o = hw + 0.7;
  // A grating platform at the top of the taper on knee braces, toe boards and a handrail round it
  g.box(0, 0, z - 0.05, 2 * o, 2 * o, 0.05, 'fence');
  for (const [sx, sy] of CORNERS) {
    d.cylAx([sx * L.w(z - 0.7) / 2, sy * L.w(z - 0.7) / 2, z - 0.7], [sx * o, sy * o, z - 0.06], 0.02, 'galv');
    g.cylAx([sx * o, sy * o, z], [sx * o, sy * o, z + 1.1], 0.022, 'galv');
  }
  for (const [nx, ny] of FACES) {
    const a = [nx * o - ny * o, ny * o + nx * o], b = [nx * o + ny * o, ny * o - nx * o];
    for (const zz of [0.55, 1.1]) g.cylAx([a[0], a[1], z + zz], [b[0], b[1], z + zz], 0.02, 'galv');
    d.box(nx * o, ny * o, z, nx ? 0.01 : 2 * o, ny ? 0.01 : 2 * o, 0.1, 'galv');
    lamp(g, d, nx * (o + 0.04), ny * (o + 0.04), z + 1.35, Math.atan2(ny, nx));
  }
  // The lamps' junction box under the platform, its conduit down the leg opposite the climb
  const at = zz => [L.w(zz) / 2 + 0.07, L.w(zz) / 2 - 0.09, zz];
  d.box(...at(z - 1.4).slice(0, 2), z - 1.4, 0.12, 0.25, 0.35, 'cab');
  g.cylAx(at(z - 1.4), at(PIER + 0.45), 0.016, 'galv');
  g.cylAx(at(PIER + 0.45), [at(PIER)[0] + 0.3, at(PIER)[1], -0.3], 0.016, 'galv');
}
function poleLamps(g, T) {
  const d = new Detail(g), z = T.zt - 0.7, R = T.r(z);
  // A head frame under the spike: an arm each side, a lantern on each end
  d.cyl(0, 0, z - 0.1, R + 0.05, 0.2, 'galv');
  g.cylAx([-(R + 0.75), 0, z], [R + 0.75, 0, z], 0.03, 'galv');
  for (const s of [-1, 1]) lamp(g, d, s * (R + 0.78), 0, z - 0.25, s > 0 ? 0 : Math.PI);
  d.box(0, R + 0.08, z - 0.6, 0.18, 0.12, 0.28, 'cab');
}

/* ---- Lightning mast ------------------------------------------------------------------------ */
def({
  type: 'mast', name: 'Lightning mast', short: 'Lightning mast', group: 'site', desig: 'LM1', kind: 'item',
  // What a drag on its handles may size or turn (grips.js)
  grips: { z: { k: 'h' } },
  params: [{ k: 'h', label: 'Height', unit: 'm', min: 5, max: 60, step: 0.5, def: c => Math.round((c.spanZ || 12) + 10) },
    { k: 'finial', label: 'Air terminal length', unit: 'm', min: 0.5, max: 3, step: 0.05, def: (c, P) => r2(Math.min(3, Math.max(1.5, 0.09 * P.h))), tip: 'Included in the overall mast height. The shielding study uses the tip elevation.' },
    { k: 'style', label: 'Structure', opts: [['lattice', 'Lattice steel'], ['tubular', 'Tubular steel']], def: c => tubularAt(c.Um || 145) ? 'tubular' : 'lattice' },
    { k: 'lights', label: 'Floodlights', opts: [['none', 'None'], ['flood', 'Floodlights']], def: () => 'none', tip: 'Yard floodlights carried on the mast. A lattice mast takes a lamp platform with a handrail. A tubular mast becomes a tilt-down mast, hinged at its base, so its lamps are serviced from the ground.' }],
  build(P) {
    const g = new Geo(), h = P.h, flood = P.lights === 'flood';
    let top, foot, env;
    if (P.style === 'tubular') {
      const T = tubular(g, P, flood);
      if (flood) poleLamps(g, T);
      top = T.zt; foot = T.foot; env = T.env;
    } else {
      const L = lattice(g, P);
      if (flood) latticeLamps(g, L);
      top = L.zt; foot = L.foot; env = L.env;
    }
    airTerminal(g, top + 0.025, h);
    /* prof: the steel's plan half-width by height in 0.5 m steps (the widest in each step), so
       the clearance check measures a live part against the mast at its own height, not against
       the foundation (rules.js) */
    const prof = [];
    for (let z = 0; z < h; z += 0.5) {
      let m = 0;
      for (let k = 0; k <= 10; k++) m = Math.max(m, env(Math.min(h, z + k * 0.05)));
      prof.push([z, r2(m + 0.005)]);
    }
    return { prims: g.p, term: {}, mast: h, foot: { x: foot, y: foot }, prof };
  },
});
