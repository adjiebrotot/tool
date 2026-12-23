/* Lightning mast (mast): one component of the library, in a file of its own (library.js gathers them).
   What it shares with the other structures is in structures.js.

   How real substation shield masts are built, and where the figures come from:
   - Lattice: a square tower of four angle legs, tapered over its body and parallel for the last
     few metres under the spike. The base is about a twelfth of the height (makers'
     tables: 1.2 to 1.5 m at 15 m, 2.2 to 2.8 m at 30 m, 3.8 to 4.5 m at 50 m). It is bolted
     up from sections of about 6 m (the length of a galvanised angle), the legs spliced with
     cover plates and a plan bracing across each joint. K bracing low down, on gusset plates, and
     cross bracing in the narrow top. Each leg stands on its own ribbed base plate with four anchor
     bolts; a big mast stands on four chimneys, a small one on one block.
   - Tubular: a tapered polygonal steel pole in sections of 11.5 m or less (the galvanising bath),
     each slipped over the one below by one and a half diameters (FDOT Index 17502, GRDA), with
     jacking lugs either side to pull the joint home. Its size is the wind's: FDOT's table for 175 to
     240 km/h is 406 to 457 mm across the flats at the foot of a 24 m pole, 495 to 533 mm at 30 m and
     559 to 711 mm at 37 m, tapering 11.7 mm a metre in 4.5 to 9.5 mm plate. poleBase follows the
     middle of it (a light head; DEHN's 25 m mast is only 284 mm). A base plate on grout, a ring of
     holding-down bolts (an 18 m pole takes 10 x M30, ESB) with ribs between them on a pole of more
     than one section (Bajaj), and a handhole at the foot.
   - The steel is its own down conductor. Each leg carries two holes for an earthing lug about 300 mm
     up (EirGrid OFS-SSS-421); two opposite legs (two bosses on a pole) are bonded to the earth grid,
     each through a test clamp that opens to measure the earth (POWERGRID asks for a test link).
   - Air terminal: a spike on a bolted base flange ending in a multi-prong head (Western Power fits
     them to every mast, 0.6 m long, or 1.5 m over floodlights; BHEL asks for 1.2 m). Up to 1 m it is a
     solid rod; a longer one is a rod in a wider tube, as the wind on it asks. The tip is the height
     the rolling sphere or the protective angle is struck from, and the overall height.
   - Climbing: step bolts up one leg (two staggered lines up a pole) from 2.7 m, following the
     steel, with a fall-arrest rail beside them, above a barbed-wire anti-climb guard at 2.4 m.
     A short mast (head under 5 m) is worked from a ladder and has none.
   - Floodlights, where asked for: a lattice mast carries a lamp platform with a handrail at the
     top of its taper; a pole becomes a tilt-down mast (Western Power), hinged at the base with an
     earth braid across the hinge and a lamp head under the spike, so the lamps are serviced at
     ground level, or a high mast (BHEL: 20, 25 and 30 m), whose lamps come down on a ring by a winch
     behind the door at its foot. Either is fed from a box within reach.
   - Aircraft warning (ICAO Annex 14, chapter 6): a red light as near the top as can be, low intensity
     under 45 m and medium from there with low ones halfway up; and bands a seventh of the height
     wide across it, red at both ends. */

import { Detail, bolt, bolts, boltCircle, placard } from './detail.js';
import { def, Geo, r2, riser, anchors } from './common.js';
import { tubularAt } from './structures.js';
import { plate, gusset, steel, strip, rrect, angle, circle, I } from './shapes.js';
import { stepBolt } from './tower-steel.js';
import { latMembers } from '../geo.js';

/* ---- Sizes (m) ------------------------------------------------------------------------------- */
// Lattice base width (heel to heel of the legs), about h/11 with a floor for short masts
export function latBase(h) { return r2(Math.min(4.6, Math.max(1.0, 0.065 * h + 0.35))); }
// Lattice top width, under the spike
export function latTop(h) { return r2(Math.min(0.9, Math.max(0.4, 0.25 + 0.012 * h))); }
// Pole radius (to the flats) at the base and under the spike, L the length between
export function poleBase(h) { return Math.round((0.07 + 0.0025 * h + 0.000115 * h * h) * 1000) / 1000; }
export function poleTop(h, L = 0.9 * h) { return Math.round(Math.max(0.055, Math.min(0.15, poleBase(h) - 0.00585 * L)) * 1000) / 1000; }
/* Half the side of the mast's foundation on plan (the square it takes on the ground), from its
   resolved parameters, without building it: the Quick Builder spaces masts with it. */
export function mastFoot(P) {
  if (P.style === 'tubular') return poleBolts(P.h).side / 2;
  const wb = latBase(P.h);
  return wb >= 1.8 ? wb / 2 + 0.3 : (wb + 0.6) / 2;
}
/* A pole's holding-down bolts (count and radius), their circle, the base plate and the pier. The pier
   widens with the height, as the overturning moment does: 1.7 m square at 24 m, where FDOT bores a
   shaft 1.2 to 1.4 m across and 4 to 4.6 m deep. */
function poleBolts(h) {
  const rb = poleBase(h), nb = h > 35 ? 16 : h > 22 ? 12 : h >= 15 ? 10 : 8, rbolt = h > 50 ? 0.024 : h > 35 ? 0.021 : h > 22 ? 0.018 : 0.015;
  const Rf = rb + 0.11 + rbolt * 2, Rp = Rf + 0.07;
  return { nb, rbolt, Rf, Rp, side: r2(Math.max(1.6, 2 * r2(Math.min(0.85, Math.max(0.15, 0.08 + 0.012 * h))) + 0.96 + 4 * Math.min(rbolt, 0.021))) };
}
const PIER = 0.3;            // the pier stands 0.3 m above finished ground level
const SEC_LAT = 6;           // lattice section, about one angle length
const SEC_POLE = 11.5;       // pole section, under a galvanising bath's length
const STEP0 = 2.7, GUARD = 2.4, PITCH = 0.4;
const CLIMB = 5;             // a mast whose head is lower than this is worked from a ladder: no climbing fittings
const CORNERS = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
const FACES = [[0, -1], [1, 0], [0, 1], [-1, 0]];
// A leg angle's size on a body w wide, L45 to L150
const legOf = w => Math.min(0.15, Math.max(0.045, 0.03 + 0.07 * w));
const PAINT = m => (m === 'galv' ? {} : { dc: 'st' });   // painted steel is still steel on a drawing

/* The warning bands: a seventh of the steel's height zt each (the spike is not painted), red at both
   ends. Gives the colour at a height and the heights where it changes. */
const BANDS = 7;
const bandAt = (zt, z) => (Math.min(BANDS - 1, Math.floor(z / zt * BANDS + 1e-6)) % 2 ? 'sign' : 'indC');
const bandEdges = (P, z0, zt) => (P.mark === 'bands' ? Array.from({ length: BANDS - 1 }, (_, i) => zt * (i + 1) / BANDS).filter(z => z > z0 + 0.05) : []);

/* An earth bond: copper tape up from the grid at the pier's face xr, across the pier top to xu
   (clear of the base plate) and up, through the test clamp, in to the steel at xl, where two bolts
   hold it at zl; s is the side (-1 or +1) along x. */
function bond(g, xr, xu, xl, y, zl, s) {
  const d = new Detail(g), T = 0.005, z0 = PIER + T / 2, x0 = xl + s * T / 2, zc = zl - 0.17;
  riser(g, xr, y, PIER + 0.01, s, 0);
  const path = [[xr, z0], [xu, z0], [xu, zc], [x0, zl - 0.06], [x0, zl + 0.05]];
  g.ext([0, y - 0.02, 0], [0, 1, 0], 0.04, strip(path.map(([x, z]) => [x, -z]), T), 'cu', { u: [1, 0, 0] });
  d.box(xu, y, zc - 0.09, 0.026, 0.056, 0.07, 'brass');
  bolts(g, [-0.018, 0.018].map(e => [xu + s * 0.013, y, zc - 0.055 + e]), [s, 0, 0], 0.007);
  bolts(g, [-0.025, 0.025].map(e => [xl + s * T, y, zl + e]), [s, 0, 0], 0.01);
}

/* ---- Air terminal ---------------------------------------------------------------------------- */
// From the mast head at z0 to the tip at h: base flange, rod (in a tube when it is long) and a
// four-point head. The wind's moment on it grows with its length squared, so its foot thickens.
function airTerminal(g, z0, h, room) {
  const d = new Detail(g), L = h - z0, rf = Math.min(0.09, room), zt = z0 + 0.02, zh = h - 0.16;
  const rr = L > 1 ? 0.012 + 0.0027 * L : 0.0105, rt = L > 1 ? 0.018 + 0.0085 * L : 0, zr = rt ? zt + 0.45 * (L - 0.2) : zt;
  d.cyl(0, 0, z0, rf, 0.02, 'steel');
  boltCircle(g, [0, 0, z0 + 0.02], rf * 0.76, 4, [0, 0, 1], 0.011);
  if (rt) {
    g.cyl(0, 0, zt, rt, zr - zt, 'galv', rt * 0.8);
    d.cyl(0, 0, zr - 0.04, rt * 0.95, 0.06, 'galv');
    for (const [ux, uy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (rf - rt > 0.03) gusset(g, [ux * (rt - 0.003), uy * (rt - 0.003), zt], [ux * (rf - rt - 0.006), uy * (rf - rt - 0.006), 0], [0, 0, 0.08], 0.006);
  }
  g.cyl(0, 0, zr, rr, Math.max(0.02, zh - zr), 'galv', rr * 0.85);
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
  const h = P.h, d = new Detail(g), flood = P.lights === 'flood', mark = P.mark !== 'none';
  const wb = latBase(h), wt = Math.min(latTop(h), wb * 0.8);
  const z0 = PIER + 0.03, zt = Math.max(z0 + 1.5, h - P.finial);
  const zs = Math.max(z0 + 0.6, zt - Math.min(4, Math.max(1.2, 0.12 * (zt - z0))));
  const w = z => z >= zs ? wt : wb + (wt - wb) * (z - z0) / (zs - z0), lean = z => (z >= zs ? 0 : (wb - wt) / 2 / (zs - z0));

  // Foundations: four chimneys under a wide base, one block under a narrow one
  const ch = 0.6, four = wb >= 1.8;
  if (four) for (const [sx, sy] of CORNERS) g.box(sx * wb / 2, sy * wb / 2, 0, ch, ch, PIER, 'conc');
  else g.box(0, 0, 0, wb + ch, wb + ch, PIER, 'conc');

  /* The body in sections, K braced while wide, cross braced as it narrows; then the parallel top. The
     colours of a banded mast change at a cut too; one close to a joint moves to it. */
  const n = Math.max(1, Math.round((zs - z0) / SEC_LAT)), joints = [];
  for (let i = 1; i < n; i++) joints.push(z0 + (zs - z0) * i / n);
  joints.push(zs);
  const cuts = [...joints, ...bandEdges(P, z0, zt).filter(z => joints.every(j => Math.abs(j - z) > Math.min(0.7, h / 25)))].sort((a, b) => a - b);
  const parts = [z0, ...cuts].map((za, i, A) => {
    const zb = A[i + 1] || zt, W = w(za), leg = legOf(W), m = P.mark === 'bands' ? bandAt(zt, (za + zb) / 2) : 'galv';
    const q = g.lat([0, 0, za], [0, 0, zb], W, m, { ...(za < zs - 1e-6 ? { w2: w(zb) } : {}), br: za < zs - 1e-6 && W > 1.6 ? 'k' : 'x', leg, trim: true, ...PAINT(m) });
    return { za, zb, q, m, leg };
  });
  const legAt = z => (parts.find(p => z < p.zb) || parts[parts.length - 1]).leg;
  const mAt = z => (parts.find(p => z < p.zb) || parts[parts.length - 1]).m;
  /* A plate t thick on the outer face (0 across y, 1 across x) of a leg at height z: its outline in
     [in from the heel, up], leaning with the leg. at gives a point on that face, o proud of it. */
  const at = (sx, sy, f, z, x, o = 0) => { const hw = w(z) / 2; return f ? [sx * (hw + o), sy * (hw - x), z] : [sx * (hw - x), sy * (hw + o), z]; };
  const onLeg = (sx, sy, f, z, pg, t, m, o = {}) => {
    const s = lean(z), nn = f ? [sx, 0, s] : [0, sy, s], up = f ? -sx * sy : sx * sy;
    return plate(g, at(sx, sy, f, z, 0), nn, pg.map(([x, y]) => [x + s * y, up * y]), t, m, { u: f ? [0, -sy, 0] : [-sx, 0, 0], ...o });
  };

  // A base plate to each leg on its four anchor bolts, a rib on each outer face of the angle
  const bp = r2(Math.min(0.48, 0.3 + 0.0045 * h)), l0 = parts[0].leg;
  for (const [sx, sy] of CORNERS) {
    const X = sx * wb / 2, Y = sy * wb / 2;
    g.box(X, Y, PIER, bp, bp, 0.03, 'steel');
    anchors(g, X, Y, z0, bp);
    const rib = Math.min(0.13, bp / 2 - 0.03);
    gusset(g, [X - sx * l0 / 2, Y - sy * 0.004, z0], [0, sy * rib, 0], [0, 0, 0.2], 0.012);
    gusset(g, [X - sx * 0.004, Y - sy * l0 / 2, z0], [sx * rib, 0, 0], [0, 0, 0.2], 0.012);
  }

  // Gusset plates where a K brace meets the middle of its horizontal, and the bolts through the
  // bracing as high as anyone stands to see them
  for (const p of parts) {
    const M = latMembers(p.q), k = p.q.br === 'k', t = Math.max(0.005, p.leg * 0.1), bl = Math.max(0.035, p.leg * 0.58), s = lean(p.za);
    if (!M || p.za > 7 && !k) continue;
    FACES.forEach(([nx, ny]) => {
      const nn = [nx, ny, s], heads = [];
      M.ks.forEach((kz, i) => {
        const z = p.za + kz, hw = w(z) / 2;
        if (k && i) {
          plate(g, [nx * (hw - t), ny * (hw - t), z], nn, [[-2.1 * bl, 0.55 * bl], [-2.1 * bl, -0.7 * bl], [-1.3 * bl, -2.6 * bl], [1.3 * bl, -2.6 * bl], [2.1 * bl, -0.7 * bl], [2.1 * bl, 0.55 * bl]], 0.008, p.m, PAINT(p.m));
          if (z < 7) for (const [a, b] of [[-0.8, -1.75], [0.8, -1.75], [-1.6, 0], [1.6, 0]]) { const o = hw - t + 0.008; heads.push([nx * o - ny * a * bl, ny * o + nx * a * bl, z + b * bl]); }
        }
        if (z < 7 && joints.every(j => Math.abs(j - z) > 0.1)) for (const e of [-1, 1]) for (const v of [i ? -0.45 : null, i < M.ks.length - 1 ? 0.45 : null]) if (v !== null) {
          const zz = z + v * p.leg, H = w(zz) / 2, a = e * (H - p.leg * 0.55);
          heads.push([nx * H - ny * a, ny * H + nx * a, zz]);
        }
      });
      if (heads.length) bolts(g, heads, nn.map(v => v / Math.hypot(1, s)), Math.max(0.011, p.leg * 0.12));
    });
  }

  /* Leg splices: a cover plate over each outer flange, bolted either side of the joint; across the
     body a plan bracing of two angles, one under the other */
  for (const z of joints) {
    const hw = w(z) / 2, leg = legAt(z + 0.01), hl = 2.6 * leg, rows = [-1.95, -0.75, 0.75, 1.95].map(v => v * leg), e = leg * 0.35;
    for (const f of [0, 1]) for (const s of [-1, 1]) {
      const pts = [];
      for (const [sx, sy] of CORNERS) if ((f ? sx : sy) === s) {
        onLeg(sx, sy, f, z - 0.001, [[0.04 * leg, -hl], [0.94 * leg, -hl], [0.94 * leg, hl], [0.04 * leg, hl]], 0.01, 'steel');
        for (const v of rows) pts.push(at(sx, sy, f, z + v, leg * 0.52, 0.01));
      }
      bolts(g, pts, f ? [s, 0, 0] : [0, s, 0], Math.max(0.011, leg * 0.14));
    }
    for (const s of [-1, 1]) {
      g.cylAx([-hw, -s * hw, z], [hw, s * hw, z], 0.022, 'galv').only2d = true;
      const zz = z - (s > 0 ? 0 : 0.055);
      steel(g, [-hw + e, -s * (hw - e), zz], [hw - e, s * (hw - e), zz], angle(0.05), [0, 0, -1], mAt(z - 0.01), PAINT(mAt(z - 0.01)));
    }
  }
  g.box(0, 0, zt, wt + 0.12, wt + 0.12, 0.025, 'steel');

  // Two earthing holes on every leg, bolted up where they are spare; two opposite legs bonded down
  // the pier to the grid
  const zl = z0 + 0.3;
  for (const [sx, sy] of CORNERS) {
    const [X, Y] = at(sx, sy, 1, zl, l0 * 0.5);
    if (sx === sy) bond(g, sx * (wb / 2 + ch / 2 + 0.005), sx * (wb / 2 + bp / 2 + 0.03), X, Y, zl, sx);
    else bolts(g, [-0.025, 0.025].map(e => [X, Y, zl + e]), [sx, 0, 0], 0.01);
  }

  // Climbing up leg (-, -): step bolts through its two flanges in turn, a fall-arrest rail off its heel
  const climb = zt >= CLIMB;
  for (let z = STEP0, k = 0; climb && z < zt - 0.3; z += PITCH, k++) {
    const f = k % 2 ? 0 : 1, x = legAt(z) * 0.55;
    stepBolt(d, at(-1, -1, f, z, x), f ? [-1, 0, 0] : [0, -1, 0]);
  }
  const rail = (z, o = 0.13) => { const v = -w(z) / 2 - o; return [v, v, z]; };
  const ra = GUARD + 0.2, RAIL = I(0.03, 0.044, 0.008, 0.007), out = [-1, -1, 0];
  if (climb) {
    steel(g, rail(ra), rail(zs), RAIL, out, 'steel');
    steel(g, rail(zs), rail(zt + 0.2), RAIL, out, 'steel');
    for (let z = ra + 0.2; z < zt; z += 1.6) d.cylAx(rail(z, -0.004), rail(z, 0.12), 0.009, 'steel');
    guard(g, d, w(GUARD) / 2);
    // A do-not-climb board bolted by its edge to the climbing leg, under the guard
    const x = 0.17, zb = 1.565, [X, Y] = at(-1, -1, 0, zb, x);
    d.box(X, Y - 0.007, zb, 0.32, 0.012, 0.47, 'sign');
    placard(g, [X, Y - 0.013, zb + 0.235], [0, -1, 0], 0.3, 0.45, 'climb');
  }

  // Lamps and warning lights are fed up the leg opposite the climb, from a box on that face
  if (flood || mark) latticeFeed(g, { w, legAt, at, zTop: mark ? zt : zs - 1.1, l0 });

  const foot = four ? wb / 2 + ch / 2 : (wb + ch) / 2;
  // Half the steel's plan width at a height, with what stands off it
  const env = z => z < PIER ? foot : z < z0 + 0.45 ? wb / 2 + 0.25 + (flood ? 0.15 : 0) : z > zt + 0.2 && !(mark && z < zt + 0.45) ? 0.1 : Math.max(w(z) / 2 + 0.06,
    climb && z >= GUARD - 0.05 && z <= GUARD + 0.4 ? w(z) / 2 + 0.36 : 0, climb && z >= 2.6 ? w(z) / 2 + 0.21 : 0,
    flood && z >= zs - 1.6 && z <= zs + 1.6 ? w(zs) / 2 + 1.0 : 0, flood || mark ? w(z) / 2 + (z < BOX_Z + BOX_H + 0.3 ? 0.26 : 0.1) : 0);
  return { zt, foot, zs, w, env, half: wt / 2, legAt };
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

/* The supply box: a small cabinet with its door, latch and hinges, its back on c facing n (level), and
   the glands under it */
const BOX_Z = 1.15, BOX_H = 0.55;
function supplyBox(g, c, n, bw = 0.36, bd = 0.17) {
  const d = new Detail(g), u = [-n[1], n[0], 0], p = (a, o, z) => [c[0] + u[0] * a + n[0] * o, c[1] + u[1] * a + n[1] * o, c[2] + z];
  g.ext(p(0, bd / 2, 0), [0, 0, 1], BOX_H, rrect(bw, bd, 0.012, 1), 'cab', { u });
  plate(g, p(0, bd, BOX_H / 2), n, rrect(bw - 0.03, BOX_H - 0.04, 0.012, 1), 0.012, 'cab');
  plate(g, p(0, bd * 0.56, BOX_H), [0, 0, 1], rrect(bw + 0.03, bd * 1.2, 0.01, 1), 0.012, 'cab', { u });
  d.box(...p(bw * 0.4, bd + 0.017, BOX_H * 0.44).slice(0, 2), c[2] + BOX_H * 0.44, n[0] ? 0.012 : 0.03, n[0] ? 0.03 : 0.012, 0.09, 'steelw');
}
// The feed on a lattice mast: the box on two bars across the face, conduit in from the ground and up the leg
function latticeFeed(g, { w, legAt, at, zTop, l0 }) {
  const d = new Detail(g), z = BOX_Z, bw = 0.36, off = 0.14 + l0 + bw / 2;
  for (const e of [0.1, BOX_H - 0.1]) {
    const a = at(1, 1, 1, z + e, 0.01, 0.006), b = at(1, -1, 1, z + e, 0.01, 0.006);
    d.box(a[0], 0, z + e - 0.02, 0.012, a[1] - b[1], 0.04, 'galv');
  }
  const [X, Y] = at(1, 1, 1, z, off, 0.012), xc = X + 0.085, up = (zz, o = 0.03) => at(1, 1, 1, zz, legAt(zz) * 0.5, o);
  supplyBox(g, [X, Y, z], [1, 0, 0], bw);
  for (const e of [-0.09, 0.09]) d.cyl(xc, Y + e, z - 0.04, 0.022, 0.04, 'brass');
  Object.assign(g.tube([[xc, Y - 0.09, z - 0.03], [xc, Y - 0.09, -0.3]], 0.016, 'galv'), { only3d: true });
  // The way out: under the box, a bend to the leg, up it on saddles
  const zu = z + 0.1, L = up(zu, 0.04);
  Object.assign(g.tube([[xc, Y + 0.09, z - 0.03], [xc, Y + 0.09, z - 0.1], [L[0], L[1], z - 0.06], up(zu, 0.04), up(zTop, 0.04)], 0.014, 'galv'), { only3d: true });
  for (let zz = zu + 0.4; zz < zTop; zz += 2) { const p = up(zz, 0.028); d.box(p[0], p[1], zz, 0.056, 0.05, 0.025, 'galv'); }
}

/* ---- Tubular --------------------------------------------------------------------------------- */
function tubular(g, P) {
  const h = P.h, d = new Detail(g), flood = P.lights === 'flood', mark = P.mark !== 'none', ring = flood && P.lower === 'ring', tilt = flood && !ring;
  const { nb, rbolt, Rf, Rp, side } = poleBolts(h), rb = poleBase(h);
  g.box(0, 0, 0, side, side, PIER, 'conc');
  // Grout under the base plate, washer and two nuts above it (the levelling nuts are in the grout)
  g.cyl(0, 0, PIER, Rp - 0.02, 0.04, 'conc');
  const zp0 = PIER + 0.04, zp = zp0 + 0.06, studs = [];
  g.cyl(0, 0, zp0, Rp, 0.06, 'steel');
  for (let i = 0; i < nb; i++) {
    const a = (i + 0.5) * 2 * Math.PI / nb, x = Math.cos(a) * Rf, y = Math.sin(a) * Rf;
    g.cyl(x, y, zp, rbolt, 0.1, 'galv');
    studs.push([x, y]);
  }
  bolts(g, studs.map(p => [...p, zp]), [0, 0, 1], rbolt * 1.6);
  bolts(g, studs.map(p => [...p, zp + rbolt * 1.9]), [0, 0, 1], rbolt * 1.5);

  const zt = Math.max(zp + 1.5, h - P.finial), L = zt - zp, rt = poleTop(h, L);
  const r = z => rb + (rt - rb) * (z - zp) / L;
  /* The shaft is folded from plate: eight sides on a short pole, twelve, then sixteen (FDOT), a flat
     facing each way. The round outline stands for it on the drawings. */
  const N = h > 25 ? 16 : h > 12 ? 12 : 8, edges = bandEdges(P, zp, zt), kN = 1 / Math.cos(Math.PI / N);
  const poly = R => circle(R * kN, N).map(([x, y]) => { const c = Math.cos(Math.PI / N), s = Math.sin(Math.PI / N); return [x * c - y * s, x * s + y * c]; });
  const shaft = (za, zb, grow) => {
    g.cyl(0, 0, za, r(za) + grow, zb - za, 'galv', r(zb) + grow).only2d = true;
    [za, ...edges.filter(z => z > za + 0.02 && z < zb - 0.02), zb].forEach((a, i, A) => {
      if (i === A.length - 1) return;
      const b = A[i + 1], R = r(a) + grow, k = (r(b) + grow) / R, m = P.mark === 'bands' ? bandAt(zt, (a + b) / 2) : 'galv';
      g.ext([0, 0, a], [0, 0, 1], b - a, poly(R), m, { u: [1, 0, 0], s2: [k, k], flat: true, ...PAINT(m) });
    });
  };
  // A tilt-down mast: a short base stub, the hinge and its bolted flange; the pole above it
  let zs0 = zp;
  const zh = zp + 1.1;
  if (tilt) {
    const rf = r(zh) + 0.08;
    shaft(zp, zh - 0.03, 0);
    d.cyl(0, 0, zh - 0.03, rf, 0.03, 'steel');
    d.cyl(0, 0, zh, rf, 0.03, 'steel');
    // The flange bolted all round but at the hinge
    bolts(g, [1, 2, 3, 4, 5, 6, 7].map(i => [Math.cos(i * Math.PI / 4) * (rf - 0.03), Math.sin(i * Math.PI / 4) * (rf - 0.03), zh + 0.03]), [0, 0, 1], 0.014);
    // Hinge on +x: two cheeks welded up the stub and one between them off the pole, a pin through all
    const xh = rf + 0.06, cheek = (y, s) => g.ext([0, y - 0.01, 0], [0, 1, 0], 0.02, [[r(zh) - 0.004, -zh + s * 0.26], [xh + 0.045, -zh + s * 0.05], [xh + 0.045, -zh - s * 0.045], [xh - 0.045, -zh - s * 0.045], [xh - 0.05, -zh + s * 0.03], [r(zh) - 0.004, -zh + s * 0.03]], 'steel', { u: [1, 0, 0] });
    for (const s of [-1, 1]) cheek(s * 0.055, 1);
    for (const s of [-1, 1]) cheek(s * 0.03, -1);
    d.cylAx([xh, -0.085, zh], [xh, 0.085, zh], 0.022, 'steelw');
    // An earth braid across the hinge, slack enough to turn with it, and the gin pole's socket above
    Object.assign(g.tube([[r(zh - 0.3) + 0.006, 0.1, zh - 0.3], [xh + 0.02, 0.13, zh - 0.12], [xh + 0.06, 0.135, zh], [xh + 0.02, 0.13, zh + 0.12], [r(zh + 0.3) + 0.006, 0.1, zh + 0.3]], 0.01, 'cu'), { only3d: true });
    for (const z of [zh - 0.3, zh + 0.3]) d.box(r(z) - 0.005, 0.1, z - 0.03, 0.04, 0.05, 0.06, 'galv');
    d.box(r(zp + 2.2) + 0.05, 0, zp + 2.05, 0.12, 0.14, 0.3, 'steel');
    zs0 = zh + 0.03;
  }
  // The pole in sections, each slipped over the one below, jacking lugs either side of a joint
  const n = Math.max(1, Math.ceil((zt - zs0) / SEC_POLE)), cuts = [];
  for (let i = 1; i < n; i++) cuts.push(zs0 + (zt - zs0) * i / n);
  const bot = [zs0, ...cuts.map(z => z - 1.55 * r(z))], top = [...cuts.map(z => z + 1.55 * r(z)), zt];
  for (let i = 0; i < n; i++) {
    const za = bot[i], zb = top[i];
    shaft(za, zb, i ? 0.009 : 0);
    if (i) for (const s of [-1, 1]) {
      d.box(s * (r(za - 0.25) + 0.02), 0, za - 0.33, 0.05, 0.03, 0.1, 'steel');
      d.box(s * (r(za + 0.3) + 0.029), 0, za + 0.25, 0.05, 0.03, 0.1, 'steel');
    }
  }
  d.cyl(0, 0, zt, rt + 0.04, 0.025, 'steel');
  // Ribs between the bolts where the pole is more than one section
  if (n > 1) for (let i = 0; i < nb; i++) {
    const a = i * 2 * Math.PI / nb, c = Math.cos(a), s = Math.sin(a);
    gusset(g, [c * (rb - 0.004), s * (rb - 0.004), zp], [c * (Rp - rb - 0.02), s * (Rp - rb - 0.02), 0], [0, 0, 0.2], 0.012);
  }

  /* The opening at the foot, on the side away from the climb: a frame welded into the shaft and a
     bolted cover, a hand's size, or the tall door to a lowering ring's winch */
  const zhh = zp + (ring ? 0.45 : 0.42), hh = ring ? 1.2 : 0.45, hw = Math.min(ring ? 0.25 : 0.2, 1.05 * r(zhh)), rh = r(zhh);
  if (!tilt) {
    const y0 = rh - 0.05, o = 0.022, up = { u: [-1, 0, 0] };
    plate(g, [0, y0, zhh + hh / 2], [0, 1, 0], { pg: rrect(hw + 0.04, hh + 0.04, 0.04, 2) }, 0.05 + o, 'galv', up);
    plate(g, [0, y0 + 0.05 + o, zhh + hh / 2], [0, 1, 0], rrect(hw, hh, 0.03, 2), 0.006, 'galv', up);
    bolts(g, (ring ? [0.08, 0.5, 0.92] : [0.1, 0.9]).map(f => [ring ? -hw * 0.36 : 0, y0 + 0.056 + o, zhh + hh * f]), [0, 1, 0], 0.009);
    if (ring) for (const f of [0.15, 0.85]) d.cyl(hw / 2 + 0.008, y0 + 0.054 + o, zhh + hh * f - 0.05, 0.01, 0.1, 'galv');
  }
  // Earthing bosses either side, bonded down the pier to the grid
  const ze = zp + 0.35;
  for (const s of [-1, 1]) {
    const xb = s * (r(ze) + 0.03);
    d.box(s * (r(ze) + 0.012), 0, ze - 0.06, 0.036, 0.06, 0.12, 'galv');
    bond(g, s * (side / 2 + 0.005), s * (Rp + 0.04), xb, 0, ze, s);
  }

  // Climbing up -y: step bolts in two staggered lines, a fall-arrest rail between them. A mast whose
  // lamps come down to the ground is not climbed.
  const climb = !flood && zt >= CLIMB, face = (z, x) => -Math.sqrt(Math.max(0, r(z) ** 2 - x * x));
  if (climb) {
    for (let z = STEP0, k = 0; z < zt - 0.4; z += PITCH, k++) {
      const x = (k % 2 ? 1 : -1) * Math.min(0.09, 0.8 * r(z));
      stepBolt(d, [x, face(z, x) + 0.004, z], [0, -1, 0]);
    }
    // A do-not-climb plate under the first step, its flat back on two bands round the pole
    for (const z of [1.62, 1.95]) d.cyl(0, 0, z, r(z) * kN + 0.003, 0.025, 'alu');
    d.box(0, -(r(1.6) * kN + 0.011), 1.565, 0.32, 0.012, 0.47, 'sign');
    placard(g, [0, -(r(1.6) * kN + 0.017), 1.8], [0, -1, 0], 0.3, 0.45, 'climb');
    const ra = GUARD + 0.2, rail = z => [0, -(r(z) + 0.11), z];
    steel(g, rail(ra), rail(zt + 0.2), I(0.03, 0.044, 0.008, 0.007), [0, -1, 0], 'steel');
    for (let z = ra + 0.2; z < zt; z += 1.6) d.box(0, -(r(z) + 0.045), z, 0.03, 0.1, 0.04, 'steel');
    // Anti-climb guard: brackets round the pole and barbed wire rings on them
    const R = r(GUARD), out = 0.32;
    for (let i = 0; i < 6; i++) {
      const a = i * Math.PI / 3, c = Math.cos(a), s = Math.sin(a);
      d.cylAx([c * R, s * R, GUARD], [c * (R + out), s * (R + out), GUARD + out], 0.01, 'galv');
    }
    for (const f of [0.35, 0.68, 1]) d.ring(0, 0, GUARD + out * f, R + out * f, 0.0045, 'galv').sg = [5, 30];
  }
  // The lamps' supply: a box on the fixed foot, its cable in the shaft
  const zb = tilt ? zp + 0.36 : zp + 0.75;
  if (flood || mark) supplyBox(g, [0, -(r(zb) + 0.004), zb], [0, -1, 0], Math.min(0.3, 1.7 * rb));
  const zl = zt - 0.7;
  const env = z => z < PIER ? side / 2 : z < zp + 0.1 ? Rp + 0.03 : z > zt + 0.2 && !(mark && z < zt + 0.45) ? 0.1 : Math.max(r(z) + 0.08, z <= ze + 0.06 ? Rp + 0.05 : 0,
    climb && z >= 2.6 ? r(z) + 0.19 : 0, climb && z >= GUARD - 0.05 && z <= GUARD + 0.4 ? r(GUARD) + 0.34 : 0,
    flood && z <= zp + 2.4 ? r(zp + 1.1) + 0.3 : 0, mark && z <= zb + BOX_H + 0.05 ? r(zb) + 0.22 : 0, mark && z > zt - 0.1 ? 0.38 : 0, mark && h >= 45 && Math.abs(z - h / 2) < 0.3 ? r(h / 2) + 0.19 : 0,
    flood && z >= zl - 0.6 && z <= zl + 0.2 ? r(zl) + 1.03 : 0, ring && z >= zl ? r(zl) + 0.4 : 0);
  return { zt, foot: side / 2, r, env, half: 0.27 };
}

/* ---- Floodlights ----------------------------------------------------------------------------- */
/* An LED floodlight on its stirrup, hung or stood at (x, y, z) and facing out along yaw, dipped to the
   yard: a flat cast body finned down its back, the lenses on its face. */
function lamp(g, x, y, z, yaw, stand = 1) {
  const c = Math.cos(yaw), s = Math.sin(yaw), dip = 0.7, W = 0.4, u = [c, s, 0], along = [-s, c, 0];
  const at = (a, o, v) => [x + u[0] * o + along[0] * a, y + u[1] * o + along[1] * a, z + v];
  g.box(x + c * 0.08, y + s * 0.08, z, 0.16, 0.42, 0.34, 'paintd', yaw).only2d = true;
  // The body's side, drawn out across its width: front face dipped, fins on the back
  const co = Math.cos(dip), si = Math.sin(dip), P = (f, v) => [0.09 + f * co + v * si, 0.17 - f * si + v * co];
  const back = [-0.05, -0.012], pg = [P(0.05, -0.16), P(0.05, 0.16)];
  for (let i = 0; i < 16; i++) pg.push(P(back[(i + 1 >> 1) % 2], 0.155 - (i >> 1) * 0.04 - (i % 2) * 0.03));
  g.ext(at(-W / 2, 0, 0), along, W, pg.map(([a, b]) => [a, -b]), 'paintd', { u });
  const n = [u[0] * co, u[1] * co, -si], f = P(0.05, 0);
  plate(g, at(0, f[0], f[1]), n, rrect(W - 0.05, 0.27, 0.02, 1), 0.006, 'sign', { u: along });
  // The stirrup: up both ends from the bracket, a pivot bolt each side
  const h = W / 2 + 0.018;
  g.ext(at(0, 0.09 - 0.02, 0), u, 0.04, strip(stand > 0 ? [[-h, 0.21], [-h, 0], [h, 0], [h, 0.21]] : [[-h, 0.13], [-h, 0.42], [h, 0.42], [h, 0.13]], 0.006), 'galv', { u: along });
}
function latticeLamps(g, L) {
  const d = new Detail(g), z = L.zs, hw = L.w(z) / 2, o = hw + 0.7, i = hw + 0.03;
  /* A grating platform at the top of the taper on knee braces, toe boards and a handrail round it. It
     goes round the tower, open at the corner the climb comes up through. */
  g.box(0, 0, z - 0.05, 2 * o, 2 * o, 0.05, 'fence').only2d = true;
  const c = -hw + L.legAt(z) + 0.05, zk = z - 0.75, k = L.w(zk) / 2, foot = z - 0.055;
  for (const [x0, x1, y0, y1] of [[-o, o, i, o], [c, o, -o, -i], [i, o, -i, i], [-o, -i, c, i]]) d.box((x0 + x1) / 2, (y0 + y1) / 2, z - 0.03, x1 - x0, y1 - y0, 0.03, 'fence');
  const arm = (p, q) => { steel(g, [...p.map(v => v * k), zk], [...q, foot], angle(0.05), [0, 0, 1], 'galv'); steel(g, [...p.map(v => v * hw), foot], [...q, foot], angle(0.05), [0, 0, 1], 'galv'); };
  for (const [sx, sy] of CORNERS) {
    if (sx + sy < 0) { arm([sx, sy], [c, -o]); arm([sx, sy], [-o, c]); } else arm([sx, sy], [sx * o, sy * o]);
    g.cylAx([sx * o, sy * o, z - 0.05], [sx * o, sy * o, z + 1.1], 0.022, 'galv');
  }
  for (const [nx, ny] of FACES) {
    const a = [nx * o - ny * o, ny * o + nx * o], b = [nx * o + ny * o, ny * o - nx * o];
    for (const zz of [0.55, 1.1]) g.cylAx([a[0], a[1], z + zz], [b[0], b[1], z + zz], 0.02, 'galv');
    d.box(nx * o, ny * o, z - 0.05, nx ? 0.01 : 2 * o, ny ? 0.01 : 2 * o, 0.15, 'galv');
    // A post at the middle of each rail carries a lamp over it
    d.cylAx([nx * o, ny * o, z], [nx * o, ny * o, z + 1.348], 0.022, 'galv');
    lamp(g, nx * (o - 0.09), ny * (o - 0.09), z + 1.35, Math.atan2(ny, nx));
  }
  // The lamps' junction box on the feed's leg, under the platform
  const zj = z - 1.35, p = L.w(zj) / 2;
  d.box(p + 0.06, p - L.legAt(zj) / 2, zj, 0.1, 0.22, 0.28, 'cab');
}
function poleLamps(g, T) {
  const d = new Detail(g), z = T.zt - 0.7, R = T.r(z);
  // A head frame under the spike: an arm each side, a lantern on each end
  d.cyl(0, 0, z - 0.1, R + 0.03, 0.2, 'galv');
  g.cylAx([-(R + 0.75), 0, z], [R + 0.75, 0, z], 0.03, 'galv');
  for (const s of [-1, 1]) {
    d.box(s * (R + 0.72), 0, z + 0.024, 0.1, 0.36, 0.008, 'galv');
    lamp(g, s * (R + 0.63), 0, z + 0.035, s > 0 ? 0 : Math.PI);
  }
  d.box(0, R + 0.08, z - 0.3, 0.18, 0.12, 0.28, 'cab');
}
/* A high mast's lamps: the ring up in its dock under the head hood (the pulleys are inside it), hung on
   three wire ropes that run down the shaft to the winch, lamps slung under it all round. */
function ringLamps(g, T, h) {
  const d = new Detail(g), zt = T.zt, z = zt - 0.62, n = h > 25 ? 8 : 6, Ri = T.r(z), R = Ri + (n > 6 ? 0.36 : 0.3), rh = T.r(zt);
  g.cyl(0, 0, z - 0.03, R, 0.06, 'galv').only2d = true;
  g.rev([0, 0, zt], [0, 0, 1], [[-0.26, rh + 0.27], [-0.1, rh + 0.27], [-0.03, rh + 0.2], [0.02, rh + 0.05], [0.024, 0]], 'galv');
  // The ring, a channel rolled round, with rubber-faced guides that keep it off the shaft
  g.rev([0, 0, z], [0, 0, 1], [[-0.05, R - 0.045], [-0.05, R], [0.05, R], [0.05, R - 0.045], [0.044, R - 0.045], [0.044, R - 0.006], [-0.044, R - 0.006], [-0.044, R - 0.045], [-0.05, R - 0.045]], 'galv');
  for (let i = 0; i < 3; i++) {
    const a = i * 2 * Math.PI / 3 + Math.PI / 6, c = Math.cos(a), s = Math.sin(a), Rr = Math.min(R - 0.02, rh + 0.24);
    d.cylAx([c * Rr, s * Rr, zt - 0.2], [c * (R - 0.02), s * (R - 0.02), z + 0.04], 0.005, 'steelw');
    d.cylAx([c * (Ri + 0.02), s * (Ri + 0.02), z], [c * (R - 0.01), s * (R - 0.01), z], 0.014, 'galv');
    d.box(c * (Ri + 0.022), s * (Ri + 0.022), z - 0.05, 0.03, 0.07, 0.1, 'rubber', a);
  }
  for (let i = 0; i < n; i++) {
    const a = (i + 0.5) * 2 * Math.PI / n, c = Math.cos(a), s = Math.sin(a);
    d.box(c * (R + 0.09), s * (R + 0.09), z - 0.02, 0.24, 0.05, 0.05, 'galv', a);
    lamp(g, c * (R + 0.08), s * (R + 0.08), z - 0.445, a, -1);
  }
  // The junction box the lamps are wired from
  d.box(0, R + 0.05, z - 0.13, 0.22, 0.1, 0.2, 'cab');
}

/* ---- Aircraft warning lights ------------------------------------------------------------------- */
// A light standing on (x, y, z): its base and a red dome, low intensity or medium (big)
function beacon(g, x, y, z, big) {
  const d = new Detail(g), R = big ? 0.095 : 0.055, H = big ? 0.24 : 0.15;
  d.cyl(x, y, z, R * 0.95, 0.05, 'steelw');
  g.rev([x, y, z + 0.05], [0, 0, 1], [[0, R * 0.86], [H * 0.62, R * 0.86], [H * 0.86, R * 0.62], [H, 0]], 'valve');
}
/* Two at the head, one a standby, either side of the spike; and from 45 m two low ones halfway up,
   on brackets off the steel (gives their point at a height). */
function warningLights(g, M, h, side) {
  const d = new Detail(g), z = M.zt + 0.025, e = M.half, big = h >= 45;
  if (side) {   // off the head of a pole on a flat bar
    d.box(0, 0, z, 0.1, 2 * e + 0.12, 0.012, 'galv');
    for (const s of [-1, 1]) beacon(g, 0, s * e, z + 0.012, big);
  } else for (const s of [-1, 1]) beacon(g, s * (e - 0.05), -s * (e - 0.05), z, big);
  if (!big) return;
  const zm = h / 2, R = side ? M.r(zm) : M.w(zm) / 2;
  for (const s of [-1, 1]) {
    const x = s * (R + 0.1), y = side ? 0 : -s * (R - 0.03);
    d.box(s * (R + 0.075), y, zm, 0.17, 0.05, 0.012, 'galv');
    beacon(g, x, y, zm + 0.012, false);
  }
}

/* ---- Lightning mast ------------------------------------------------------------------------ */
def({
  type: 'mast', name: 'Lightning mast', short: 'Lightning mast', group: 'site', desig: 'LM1', kind: 'item',
  // What a drag on its handles may size or turn (grips.js)
  grips: { z: { k: 'h' } },
  params: [{ k: 'h', label: 'Height', unit: 'm', min: 5, max: 60, step: 0.5, def: c => Math.round((c.spanZ || 12) + 10), tip: 'Ground to the tip of the air terminal. A taller mast has a wider foot, more sections and more holding-down bolts, for the wind.' },
    { k: 'finial', label: 'Air terminal length', unit: 'm', min: 0.5, max: 3, step: 0.05, def: (c, P) => r2(Math.min(3, Math.max(1.5, 0.09 * P.h))), tip: 'Included in the overall mast height. The shielding study uses the tip elevation. Up to 1 m it is a single rod; a longer one stands in a tube.' },
    { k: 'style', label: 'Structure', opts: [['lattice', 'Lattice steel'], ['tubular', 'Tubular steel']], def: c => tubularAt(c.Um || 145) ? 'tubular' : 'lattice', tip: 'Lattice is a square tower of bolted angles. Tubular is a tapered pole folded from plate, its sections slipped one over the other.' },
    { k: 'lights', label: 'Floodlights', opts: [['none', 'None'], ['flood', 'Floodlights']], def: () => 'none', tip: 'Yard floodlights carried on the mast. A lattice mast takes a lamp platform with a handrail. A tubular mast lowers its lamps to the ground, by tilting or on a ring.' },
    { k: 'lower', label: 'Lamps come down', opts: [['tilt', 'By tilting the mast'], ['ring', 'On a winched ring']], def: () => 'tilt', when: P => P.style === 'tubular' && P.lights === 'flood', tip: 'A tilt-down mast is hinged near its base and needs clear ground to lie on. A high mast, usually 20 m or more, lowers a ring of lamps from its head with a winch behind the door at its foot.' },
    { k: 'mark', label: 'Aircraft warning', opts: [['none', 'None'], ['light', 'Red lights'], ['bands', 'Red lights and painted bands']], def: () => 'none', tip: 'For a mast that stands near an airfield. ICAO Annex 14: low intensity lights at the top under 45 m, medium intensity from there with low ones halfway up; seven bands of red and white, red at both ends.' }],
  build(P) {
    const g = new Geo(), h = P.h, flood = P.lights === 'flood', pole = P.style === 'tubular';
    const M = pole ? tubular(g, P) : lattice(g, P);
    if (flood) pole ? (P.lower === 'ring' ? ringLamps(g, M, h) : poleLamps(g, M)) : latticeLamps(g, M);
    if (P.mark !== 'none') warningLights(g, M, h, pole);
    airTerminal(g, M.zt + 0.025 + (pole && P.mark !== 'none' ? 0.012 : 0), h, pole ? M.r(M.zt) + 0.035 : 0.09);
    /* prof: the steel's plan half-width by height in 0.5 m steps (the widest in each step), so
       the clearance check measures a live part against the mast at its own height, not against
       the foundation (rules.js) */
    const prof = [];
    for (let z = 0; z < h; z += 0.5) {
      let m = 0;
      for (let k = 0; k <= 10; k++) m = Math.max(m, M.env(Math.min(h, z + k * 0.05)));
      prof.push([z, r2(m + 0.005)]);
    }
    return { prims: g.p, term: {}, mast: h, foot: { x: M.foot, y: M.foot }, prof };
  },
});
