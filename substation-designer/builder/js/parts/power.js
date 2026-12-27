/* Transformers and reactive plant: power transformers, shunt reactors, capacitor banks,
   neutral earthing resistors, auxiliary transformers and fire walls.

   Oil-filled plant (a power transformer, a shunt reactor) is drawn as on a transformer bay
   general arrangement (IEC 60076 outline, IEC 61936-1 clause 8.7 containment and separation):

     local frame   x across the unit, +x towards the HV bay (HV bushings), -x towards the road
                   (LV side, and the way the unit is rolled out); y along the tank, radiators at
                   both ends, the conservator along the tank over the LV side
     levels        concrete plinth, rails at a standard gauge (2940 mm, 1435 mm for a short tank),
                   skid base, tank with its stiffeners and cover
     on the tank   bushing turrets and bushings (arcing horns up to 245 kV, grading rings from
                   220 kV), neutral bushing, tertiary bushings when the vector group has a delta
                   tertiary, LV bushings or a side-wall LV cable box with its cables going down
                   into a duct, conservator with the Buchholz relay pipe and breathers, the in-tank
                   tap changer's head on the cover with its drive shaft, bevel gear and motor drive
                   cabinet on the +x wall, marshalling cabinet, jacking pads, lugs
     around it     a bund: a pit that holds 110% of the oil and the fire water, with walls 0.3 m
                   over ground (a low roll-over kerb on the removal side), rail beams out to the
                   kerb, a sump and a drain to a valve pit outside, piped on to the site oil separator. Only the open
                   space holds oil: the stone layer on a grating over an open pit, or the voids
                   (about 40%) of a pit filled with stone (RUS 1724E-302)
     fire walls    at the bund ends where the oil separation G is not met: as long as the bund
                   plus 0.6 m each side, as high as the conservator (IEC 61936-1) plus 0.3 m

   oilGeom() sizes the outline; build(), the bund depth default and the generator's spacing all
   read it, so the drawing, the containment check and the layout agree.

   Each component is in a file of its own (power-transformer.js, shunt-reactor.js, fire-wall.js, capacitor-bank.js, earthing-resistor.js, auxiliary-transformer.js); this file
   holds the pieces they share. */

import { roundedRun, place } from '../geo.js';
import { Detail, boltCircle, bolt, dial, stays, hatch, gland, face, placard } from './detail.js';
import { Geo, insR, classOf, clearanceN, def, r2, pad, pedestal } from './common.js';
import { CLASSES } from '../classes.js';
import { bundleN, BUNDLE_SP } from './structures.js';
import { fireWallGeom } from './fire-wall.js';
import { coolers } from './cooling.js';

const RAD_D = 1.15;                     // depth of a radiator bank out from the tank end
export const ZP = 0.3, ZR = 0.12, ZS = 0.18;   // plinth top over FGL, rail height, skid base depth
export const WT = 0.25;                        // bund wall thickness

/* ---- Shared sizing ------------------------------------------------------------------------- */
// The vector group a unit takes by default: an autotransformer with a delta tertiary between two
// effectively earthed systems (220 kV and up, the LV 66 kV and up), as the yard generator draws it.
export function txVector(hv, lv) { return hv >= 220 && lv >= 66 ? 'YNa0d11' : 'YNd1'; }
export const isAuto = v => /^[YZ]N?a/i.test(String(v || '').trim());
// A third winding group in the vector that is a delta: a tertiary (YNa0d11, YNyn0d1)
export const hasTert = v => { const w = String(v || '').trim().match(/^[A-Z]+|[a-z]+\d*/g) || []; return w.length >= 3 && /^d/.test(w[w.length - 1]); };
/* Oil: about 1700 MVA^0.7 L at 132 kV, more for a higher HV (the insulation) and less for an
   autotransformer (only the co-ratio of its throughput is transformed). Utility tables give about
   14000 L for 20 MVA 66 kV, 30000 L for 60 MVA 132 kV, 30000 to 39000 L for 40 MVA 220 kV and
   about 125000 L for a 500 MVA 400/220 kV autotransformer. */
export function txOil(mva, hv, lv, vector) {
  const kHv = 1 + Math.max(0, Math.min(330, hv || 132) - 132) / 300;
  const kA = isAuto(vector) && hv > 0 ? Math.min(1, 1 - (lv || 0) / hv + 0.15) : 1;
  return Math.round(1700 * Math.pow(mva, 0.7) * kHv * kA / 100) * 100;
}
/* The tank's length follows the rating, but never so short that the three HV bushings along it
   lose their spacing: the default spacing (hvGap, the phase to phase clearance N plus the
   terminals, and from 300 kV, where the bay's conductors are bundles, half the bundle's spread
   as its sub-conductors close in on a terminal) and 0.9 m from the outer bushings to the tank
   ends. A small unit at a high voltage (15 MVA at 220 kV) is a long tank, not three bushings
   closer than N. Width and height stay with the rating. */
export const hvGap = hv => Math.max(0.45 + hv / 160, bushGap(hv) + (hv > 0 && bundleN(classOf(hv).Um) > 1 ? BUNDLE_SP / 2 : 0));
function txDefaults(mva, hv, lv, vector) {
  const L0 = 2.3 * Math.pow(mva, 0.25);
  const L = hv > 0 ? Math.max(r2(L0), Math.ceil(2 * (hvGap(hv) + 0.9) * 20) / 20) : r2(L0);
  // Tank width stays inside what road and rail transport take (about 4.2 m)
  return { L: r2(L), W: r2(Math.min(4.2, 0.3 * L0 + 1.0)), H: r2(1.5 + 0.36 * L0), oil: txOil(mva, hv, lv, vector) };
}
function reactorDims(P) {
  /* A gapped-core shunt reactor in a tank built to the railway profile: a 120 Mvar 420 kV unit is
     about 7 m long, 3.3 m wide and 4.6 m high with 51 t of oil (TenneT data). Radiators at one end
     up to about 60 Mvar, at both ends above. */
  const m = Math.max(1, P.mvar), k = reGrow(P), lean = reLean(P);
  let L = reLength(P);
  /* Never so short that the three HV bushings lose their spacing (hvGap, as on a transformer), nor
     that the neutral bushing, past the outer HV bushing, has its turret clear of the HV turret and
     0.35 m to the tank end: a small reactor at a high voltage is a long tank. */
  if (lean) L = lean.L;
  else if (P.hv > 0) L = Math.max(L, Math.ceil(2 * (hvGap(P.hv) + reNeutGap(P) + 0.35) * 20) / 20);
  return { L, W: Math.min(3.4, 1.5 + 0.4 * Math.pow(m, 0.3)) + 2 * k, H: 2.0 + 0.6 * Math.pow(m, 0.3), radN: m < 30 ? 1 : 2, radOne: m < 60, single: true };
}
// The length its rating alone asks for
const reLength = P => 2.0 + 1.05 * Math.pow(Math.max(1, P.mvar), 0.34) + 6 * reGrow(P);
/* What a variable reactor's range asks of its tank. Reactance goes with the square of the turns, so the
   lowest rating r (a share of the full one) needs 1 / sqrt(r) times the turns: 1.41 times at 50%, 2.24
   times at 20%. The extra turns are a regulating winding outside the main one (ABB Review special
   report, Variable shunt reactors), so its depth widens the tank by twice as much and lengthens it by
   that for each of three limbs. Here: the change in that depth from the usual 50% range, m. With 0.05 m
   at 50%, a 250 Mvar 400 kV unit that goes down to 20% weighs the 367 t of Siemens' for Amprion. */
// vwind is the lowest rating the tank is built for, where that is not the one in use (model.js, cleanP).
export const reGrow = P => {
  const r = P.vwind > 0 ? P.vwind : P.vmin;
  return P.reg === 'vsr' && r > 0 ? Math.round(500 * ((1 / Math.sqrt(r / 100) - 1) / (Math.SQRT2 - 1) - 1)) / 1e4 || 0 : 0;
};
// The oil that adds, L: about 0.6 of the volume the tank gains, as on a transformer
export const reOil = P => { const k = reGrow(P), D = reactorDims({ ...P, hv: 0 }); return k ? Math.round(600 * D.H * (D.W * D.L - (D.W - 2 * k) * (D.L - 6 * k)) / 100) * 100 : 0; };
/* Outer HV bushings that lean out (offered here from 110 kV, judged): the terminals stay as far
   apart, and the tank is only as long as its core (BHEL's 400 kV reactors for PGCIL, drawings 3 469 00
   01822 and 01831: 28 degrees on a 6.8 m tank of 125 Mvar, 30 degrees on one of 80 Mvar, terminals
   5.12 m apart). They lean as far as that takes, 12 to 30 degrees, and leave room for the neutral's
   turret between the middle phase and an outer one. a the angle, y where a turret stands, s the
   terminals' spacing, up how far along its axis a bushing stands clear of the cover. */
export function reLean(P) {
  if (P.bush !== 'lean' || !(P.hv >= 110)) return null;
  const tr = 0.2 + P.hv / 1500, up = 0.55 * tr, top = up + bushTop(P.hv, 1.12), s = Math.max(0.5 + P.hv / 160, hvGap(P.hv)), L0 = reLength(P);
  const least = 2 * tr + 2 * (0.2 + reNeutKv(P) / 1500) + 0.3;
  const y = Math.max(least, s - top * 0.5, Math.min(L0 / 2 - tr - 0.5, s - top * 0.208));
  return s - y < top * 0.05 ? null : { s, y, up, a: Math.asin((s - y) / top), L: Math.max(L0, Math.ceil(2 * (y + tr + 0.5) * 20) / 20) };
}
export const reactorOil = mvar => Math.round(2100 * Math.pow(Math.max(1, mvar), 0.7) / 100) * 100;
// Masses in t: oil at 0.88 kg/L; filled about 3.2 times the oil (3.7 for a reactor), shipped
// without oil, radiators or bushings at about 55% of that (PSE and TenneT data).
// (ratio: the mass over the oil's, for a unit with one of its own: massOf3)
export function massOf(oil, reactor, ratio) {
  const o = (oil || 0) * 0.88 / 1000, tot = o * (ratio || (reactor ? 3.7 : 3.2));
  return { oil: Math.round(o), total: Math.round(tot), ship: Math.round(tot * (reactor ? 0.65 : 0.55)) };
}
/* A cooler bank on its own feet beside the tank, joined to it by two oil pipes (D.bankGap: the clear
   way between them, m), as large units on 400 kV systems have it where the tank stands in an
   enclosure or its ends are taken. s the end it stands at, y0 and y1 where it starts and stops along
   the tank's axis, r how far its radiators reach either side of the pipes. Its radiators' reach goes
   up with the rating, D.radN sets of four along it. */
export function bankGeom(D) {
  if (!(D.bankGap > 0) || !D.radOne || !(D.radN > 0)) return null;
  const y0 = D.L / 2 + D.bankGap;
  return { s: D.radOne === 1 ? 1 : -1, y0, y1: r2(y0 + D.radN * 2.4 + 0.3), r: r2(Math.min(3.4, 1.3 + 0.008 * (D.mva || 60))) };
}
/* The outline of an oil-filled unit, from its tank (L, W, H), radiator banks, bund margin and oil.
   bx, by: half sizes of the inside of the bund; area: its free area (plinth and rail beams out). */
function oilGeom(D) {
  const bank = bankGeom(D), radD = D.radN > 0 && !bank ? RAD_D : 0;
  const zb = ZP + ZR + ZS, zt = zb + D.H, zc = zt + 0.1;
  const px = D.W / 2 + 0.4, py = D.L / 2 + radD + 0.3;
  const end = D.across ? acrossEnd(D, radD, zc) : null;
  let bx = D.W / 2 + 0.6 + D.bundM, by = Math.max(D.L / 2 + radD + 0.5 + D.bundM, D.byMin || 0, end ? end.cy + end.cr + 0.3 : 0), at = 0, plinths = 4 * px * py;
  // (a cooler bank standing apart takes the bund out round it at its end, so the bund's middle moves: at)
  if (bank) {
    const far = bank.y1 + 0.5 + D.bundM;
    at = bank.s * (far - by) / 2; by = (far + by) / 2; bx = Math.max(bx, bank.r + 0.2 + D.bundM); plinths += (2 * bank.r + 0.4) * (bank.y1 - bank.y0 + 0.4);
  }
  const area = Math.max(1, 4 * bx * by - plinths - 2 * 0.5 * Math.max(0, bx - px));
  /* Conservator: about 8.5% of the oil in a horizontal cylinder along the tank (most of its length),
     on brackets over the LV side. It keeps that volume; where it stands, not how long it is, keeps
     the bushing terminals N (phase to earth) from it. Open LV bushings put it between the two rows
     where there is room, else outboard of the LV row on a frame. */
  const pit = bank ? { bank, at } : {};
  if (end) return { radD, zb, zt, zc, px, py, bx, by, area, ...pit, ...end };
  const Vc = consVol(D);
  const fit = len => {
    let l = len, r = Math.sqrt(Vc / (Math.PI * l));
    if (r > 1.0) { r = 1.0; l = Math.min(D.L + 2 * radD - 0.2, Vc / Math.PI); }
    return [l, Math.max(0.28, r)];
  };
  let [clen, cr] = fit(Math.max(1.2, D.L * 0.85)), cy = 0;
  if (D.yMin != null) {
    // Tertiary bushings at the -y end: the conservator starts past them and may reach over the +y radiators
    const y1 = D.L / 2 + radD * 0.5;
    for (let i = 0; i < 3; i++) {
      const y0 = D.yMin + cr;
      cy = Math.max(0, y0 + clen / 2);
      if (cy + clen / 2 > y1) { [clen, cr] = fit(Math.max(1.2, y1 - y0)); cy = y0 + clen / 2; }
    }
  }
  const place = lift => {
    const cz = zc + lift + cr;
    const need = (kv, mul) => {
      const k = classOf(kv), N = clearanceN(k.Um, k.LI, k.SI).pe / 1000, tr = 0.2 + kv / 1500;
      const dz = Math.max(0, zc + bushTop(kv, mul) - (cz + cr));
      return Math.max(Math.sqrt(Math.max(0, N * N - dz * dz)) + cr, tr + 0.3 + cr);   // electrical, physical
    };
    const hi = D.hv ? Math.min(D.W / 2 - cr, D.hvX - need(D.hv, 1.12)) : D.W / 2 - cr;
    let cx = Math.min(-D.W / 2 + cr, hi), ok = true;
    if (D.lvX != null && D.lv) {
      const nl = need(D.lv, 1.2), lo = D.lvX + nl;
      if (Math.abs(cx - D.lvX) < nl) { ok = lo <= hi; cx = ok ? (lo + hi) / 2 : D.lvX - nl; }
    }
    return { cz, cx, ok };
  };
  // Lower saddles bring it under more of the bushing porcelain when that lets it stand between the rows
  let pl = place(1.0);
  for (const lift of [0.75, 0.55]) { if (pl.ok) break; const q = place(lift); if (q.ok) pl = q; }
  const { cz, cx } = pl;
  return { radD, zb, zt, zc, px, py, bx, by, area, ...pit, clen, cx, cr, cy, cz, consTop: cz + cr };
}
const consVol = D => Math.max(0.15, 0.085 * (D.oil || 0) / 1000);
/* A conservator across the +y end of the tank (D.across), over the radiators there, where both long
   sides of the cover carry bushings (a three-winding unit: GOST 12965-85 puts it along the narrow
   side). As long as the tank is wide and a little over, it stands as near as keeps N from every
   terminal (D.terms: { x, y, kv, mul }), on the lowest saddles that takes. */
function acrossEnd(D, radD, zc) {
  const Vc = consVol(D);
  let clen = r2(D.W + 0.3), cr = Math.sqrt(Vc / (Math.PI * clen));
  if (cr > 1) { cr = 1; clen = r2(Vc / Math.PI); }
  cr = Math.max(0.28, cr);
  if (Math.PI * cr * cr * clen > 1.3 * Vc) clen = Math.max(1.4, r2(Vc / (Math.PI * cr * cr)));      // a small unit's is short, not thin
  const near = D.L / 2 + Math.max(0.55, cr + 0.1 - 0.3 * radD);
  let best = null;
  for (const lift of [1, 0.75, 0.55]) {
    const top = lift + 2 * cr;
    const cy = (D.terms || []).reduce((m, t) => {
      const k = classOf(t.kv), N = clearanceN(k.Um, k.LI, k.SI).pe / 1000, dz = Math.max(0, bushTop(t.kv, t.mul) - top);
      return Math.max(m, t.y + cr + Math.max(Math.sqrt(Math.max(0, N * N - dz * dz)), 0.2 + t.kv / 1500 + 0.3));
    }, near);
    if (!best || cy < best.cy - 0.02) best = { cy: Math.ceil(cy * 100 - 1e-6) / 100, lift };
  }
  const cz = zc + best.lift + cr;
  return { clen, cx: 0, cr, cy: best.cy, cz, consTop: cz + cr, across: true };
}
/* What the bund holds: 110% of the oil plus the fire water (AS 2067: 20 minutes of a 10 L/s
   hydrant, 12 m3), in the open space only: under the grating, or the voids of a stone fill. */
const STONE = 0.3, VOIDS = 0.4;
function bundNeed(D) { return 1.1 * (D.oil || 0) / 1000 + Math.max(0, D.water == null ? 0 : +D.water); }
function bundHolds(D, area, depth) {
  const d = depth == null ? 0.9 : depth;
  return area * (D.fill === 'stone' ? VOIDS * d : D.fill === 'open' ? d : Math.max(0, d - STONE));
}
// Pit depth that makes the bund hold what bundNeed asks (at least 0.9 m), from the outline build() draws.
function bundDepth(D) {
  const G = oilGeom(D), h = bundNeed(D) / G.area;
  const d = D.fill === 'stone' ? h / VOIDS : D.fill === 'open' ? h : h + STONE;
  return r2(Math.min(4, Math.max(0.9, Math.ceil(d * 20) / 20)));
}
// Bushing spacing that keeps the phase to phase clearance between terminals.
export function bushGap(kv) { const k = classOf(kv), n = clearanceN(k.Um, k.LI, k.SI); return n.pp / 1000 + 0.3; }
function bushLen(kv, mul) { return classOf(kv).ins * mul + 0.25; }
function turretH(kv) { return kv >= 66 ? 0.45 : 0.15; }
// Height of a bushing's terminal over the cover it stands on.
function bushTop(kv, mul) { return turretH(kv) + 0.06 + bushLen(kv, mul) + 0.28; }
/* How each winding leaves the tank. Open bushings (IEC 60137, EN 50180 up to 52 kV) take a strung
   or tubular connection in air; a cable connection takes the cables down into a duct. The LV goes
   out by cable up to 36 kV unless set otherwise (a distribution LV usually runs to switchgear by
   cable, and a cable leaves the transformer road clear); the HV is open unless set to cable. */
function lvCable(P) { return P.lvTerm === 'cable' || (P.lvTerm !== 'bush' && P.lv <= 36); }
export function hvCable(P) { return P.hvTerm === 'cable'; }
/* A cable connection is an air-insulated cable box up to Um 52 kV (the cables' terminations on
   EN 50180 bushings inside an earthed box); above that, an oil-immersed cable connection
   assembly per phase to EN 50299 (Um 72.5 to 550 kV): the cable's termination in an oil-filled
   (or, EN 50299-2, dry-type plug-in) enclosure flanged to the tank, the cable entering from below. */
export const boxUpTo = kv => classOf(kv).Um <= 52;
// Enclosure of an EN 50299 assembly, by Um: about 0.55 m across and 1.4 m tall at 145 kV, 0.8 m
// and 2.4 m at 420 kV (order of size of the makers' outlines; the standard fixes the interface)
export function encDims(kv) { const Um = classOf(kv).Um; return { r: r2(0.25 + 0.0006 * Um), h: r2(0.95 + 0.0034 * Um) }; }

/* The cable connection of one winding on one long wall of the tank: s = +1 the HV (+x) wall, -1
   the LV (-x) wall; kv the winding, S the phase spacing along the tank. arr puts the winding's
   arresters on a bracket by an air cable box (the LV, whose bay then has none of its own); { side }
   puts them at that end of the box (1 or -1), clear of the wall so that pipes pass behind, the bracket's
   arms off { miss }, where one goes up it. duct: { keep },
   places along it, [from, to], where a cable box's cables may not go down (the rail beams).
   Gives { term (the terminals inside), entry (where each cable comes in, for the route below
   ground), box (the half length of what stands on the wall), ext (how far it stands off it),
   lvc (the cables an air box drops into its own duct) }. */
// Where the three phases' cables go down: each under its box, or beside what is in the way there (keep), hw
// a phase's half width and p the least from one phase to the next
function cableDrops(S, hw, p, keep) {
  const own = [-S, 0, S], ok = y => !keep.some(([a, b]) => y + hw > a + 1e-6 && y - hw < b - 1e-6);
  if (own.every(ok)) return own;
  const C = [...own, ...keep.flatMap(([a, b]) => [0, 1, 2].flatMap(n => [a - hw - n * p, b + hw + n * p]))].filter(ok).map(r2), gap = Math.min(p, S) - 0.01;
  let best = null, least = Infinity;
  for (const a of C) for (const b of C) if (b - a >= gap) for (const c of C) if (c - b >= gap) {
    const e = Math.abs(a + S) + Math.abs(b) + Math.abs(c - S);
    if (e < least - 1e-9) { least = e; best = [a, b, c]; }
  }
  return best || own;
}
export function cableConn(g, P, G, s, kv, S, arr, duct) {
  const W = P.W, X = v => s * (W / 2 + v);
  if (boxUpTo(kv)) {
    const hb = Math.min(G.zt - ZP - 0.52, 1.7, Math.max(1.1, P.H * 0.4)), wy = 2 * S + 1.0, d = 0.85, z1 = G.zt - 0.05, z0 = z1 - hb;
    g.box(X(d / 2), 0, z0, d, wy, hb, 'cab');
    g.box(X(d / 2), 0, z1, d + 0.08, wy + 0.08, 0.06, 'cab');
    g.box(X(d / 2), 0, z0 - 0.08, d - 0.1, wy - 0.1, 0.08, 'steel');        // gland plate
    const term = [-1, 0, 1].map(i => [X(0.45), i * S, r2(z0 + hb * 0.62)]);
    // Single-core cables, enough per phase for the rated current
    const I = P.mva * 1000 / (Math.sqrt(3) * Math.max(0.4, kv)), nc = Math.max(1, Math.min(4, Math.ceil(I / 700)));
    for (const i of [-1, 0, 1]) hatch(g, [X(d), i * wy / 3, z0 + 0.04], [s, 0, 0], wy / 3 - 0.038, hb - 0.08);
    const xc = X(0.45), lvc = [], keep = (duct && duct.keep) || [], hw = (nc - 1) / 2 * 0.13 + 0.1;
    const down = cableDrops(S, hw, nc * 0.13, keep);
    [-1, 0, 1].forEach(i => {
      const yu = down[i + 1];
      for (let j = 0; j < nc; j++) {
        const yc = i * S + (j - (nc - 1) / 2) * 0.13;
        g.cyl(xc, yc, z0 - 0.16, 0.041, 0.08, 'brass', 0.056);
        g.tube(roundedRun([[xc, yc, z0 - 0.08], [xc, yc, ZP + 0.3], [X(0.7), yc + (yu - i * S), ZP - 0.1], [X(0.7), yc + (yu - i * S), -0.9]], 0.24), 0.035, 'cable');
      }
      lvc.push([X(0.7), yu, -0.9]);
    });
    for (const k of [-1, 1]) g.box(X(0.35), k * (S + 0.35), ZP, 0.08, 0.08, z0 - ZP - 0.08, 'steel');
    for (let zz = (ZP + z0) / 2; zz < z0 - 0.3; zz += 9) g.box(X(0.35), 0, zz, 0.08, 2 * S + 0.78, 0.06, 'steel');
    if (!keep.length) g.box(X(0.7), 0, -0.9, 0.5, 2 * S + 0.8, 0.84, 'trench');                 // duct entry
    else {
      // (a pit each side of a rail beam)
      let from = Math.min(-S - 0.4, lvc[0][1] - 0.25);
      const end = Math.max(S + 0.4, lvc[2][1] + 0.25);
      for (const [a, b] of [...keep.filter(([a, b]) => b > from && a < end).sort((p, q) => p[0] - q[0]), [end, end]]) {
        if (lvc.some(p => p[1] > from && p[1] < a)) g.box(X(0.7), (from + a) / 2, -0.9, 0.5, a - from, 0.84, 'trench');
        from = Math.max(from, b);
      }
    }
    if (arr) {
      // Surge arresters on a bracket by the box, leads into it, earth leads down the tank
      const ha = 0.25 + classOf(kv).ins * 0.9, off = !!arr.side, k = arr.side || 1, ya0 = k * (S + 0.8);
      // Separate insulated entries into the side of the box. Keep the
      // arrester phases on distinct tracks all the way to their glands.
      const pitch = k * (kv > 20 ? 0.5 : 0.35);
      g.box(X(off ? 0.6 : 0.36), ya0 + pitch, z0 - 0.05, off ? 0.6 : 0.72, 2*Math.abs(pitch) + 0.34, 0.08, 'steel');
      // (its arms back to the wall, under the ends of the plate)
      if (off) for (let e of [-0.05, 2 * Math.abs(pitch) + 0.05]) {
        const m = arr.miss == null ? 9 : k * (arr.miss - ya0);
        if (Math.abs(e - m) < 0.16) e = m + (e < 0.2 ? 0.16 : -0.16);
        g.box(X(0.4), ya0 + k * e, z0 - 0.13, 0.8, 0.08, 0.08, 'steel');
      }
      for (let i = 0; i < 3; i++) {
        const ya = ya0 + i*pitch, x = X(off ? 0.42 + 0.16*i : 0.16 + 0.25*i), z = z0 + 0.03 + ha;
        g.ins(x, ya, z0 + 0.03, ha, 0.07, 0.045, 'poly');
        const port = [x, k * (S + 0.5), z0 + hb * 0.7];
        g.cylAx(port, [x, port[1]+k*0.08, port[2]], 0.05, 'poly');
        g.tube(roundedRun([[x,ya,z], [x,ya,z+0.12], port], 0.06), 0.015, 'cable');
      }
      g.tube(off ? [[X(0.33), ya0 - k * 0.16, z0 - 0.02], [X(0.33), ya0 - k * 0.25, z0 - 0.02], [X(0.33), ya0 - k * 0.25, ZP]] : [[X(0.1), ya0, z0 - 0.05], [X(0.1), ya0, ZP]], 0.01, 'cu').earthTail = true;
    }
    return { term, entry: lvc, box: S + 0.5, ext: d + 0.15, lvc, air: true };
  }
  /* One enclosure per phase: an oil-filled cylinder standing off the wall on a flanged adapter
     duct near the cover (the winding's lead comes out through it), on a cantilever bracket, its
     top cover with the filling valve and gauge, the cable entering through the gland and stress
     cone at its base. The enclosures and the duct are earthed to the tank. */
  const E = encDims(kv), r = E.r, top = G.zt + 0.15, h = Math.min(E.h, top - ZP - 1.0), bot = top - h, za = top - Math.min(0.45, h * 0.3);
  const xe = X(0.3 + r), term = [], entry = [], d = new Detail(g);
  [-1, 0, 1].forEach(i => {
    const y = i * S;
    g.cylAx([X(0), y, za], [X(0.3), y, za], 0.22 + 0.15 * r, 'tank');                      // adapter duct
    for (const v of [0.02, 0.28]) g.cylAx([X(v), y, za], [X(v + 0.04), y, za], 0.3 + 0.15 * r, 'tank');
    boltCircle(g, [X(0.3), y, za], 0.26 + 0.15 * r, 12, [s, 0, 0], 0.016);
    g.cyl(xe, y, bot, r, h, 'tank');
    for (const z of [bot - 0.03, top - 0.06]) g.cyl(xe, y, z, r + 0.05, 0.06, 'tank');   // flanges
    boltCircle(g, [xe, y, top], r + 0.02, 16, [0, 0, 1], 0.016);
    g.cyl(xe, y, top, r * 0.9, 0.05, 'tank');                                              // top cover
    g.cyl(xe + s * r * 0.4, y, top + 0.05, 0.035, 0.12, 'brass');                          // filling valve
    dial(g, [xe, y + r * 0.95, top - 0.35], [0, 1, 0], 0.07);
    // The cable's entry: gland plate, stress cone housing and the cable coming up into it
    g.cyl(xe, y, bot - 0.33, 0.07, 0.3, 'alu', r * 0.55);
    gland(g, xe, y, bot - 0.36, 0.05);
    // Cantilever bracket from the tank wall, and the earth bond
    g.box(X((0.3 + 2 * r + 0.15) / 2), y, bot - 0.15, 0.3 + 2 * r + 0.15, 0.14, 0.12, 'steel');
    g.cylAx([X(0), y, bot - 0.9], [X(0.3 + r), y, bot - 0.15], 0.03, 'steel');
    d.tube([[xe, y + r, bot + 0.1], [X(0.05), y + r, bot + 0.1]], 0.008, 'cu');
    term.push([xe, y, r2(top - 0.3)]);
    entry.push([xe, y, r2(bot - 0.36)]);
  });
  return { term, entry, box: S + r + 0.1, ext: 0.45 + 2 * r, lvc: null, air: false };
}
export const hvNeutral = v => /^(YN|ZN)/.test(String(v == null ? 'YN' : v).trim());
export const lvNeutral = v => /^[yz]n/.test(String(v || '').trim().replace(/^[A-Z]+/, ''));

/* A bushing on a turret (its CTs inside). Below 52 kV it is a hollow porcelain clamped to the turret,
   a brass stud through it with its nuts and a flag terminal (EN 50180); above that a condenser
   bushing (IEC 60137): a cast mounting flange with its lifting lugs and test tap, a tall porcelain
   that narrows towards the top, and the head with the oil level glass, its cap and the terminal
   stud with a clamp on it. Arcing horns (gap about half the insulation) from 33 to 245 kV, a
   grading ring from 220 kV. dir: which way the horns face, in the xy plane; foot: draw the turret's
   joint to the cover too (turretFoot). Gives the terminal point. */
export function bushing(g, x, y, z, kv, o = {}) {
  const mul = o.mul == null ? 1.1 : o.mul, mat = o.mat || 'porc', L = bushLen(kv, mul), ri = insR(L);
  const tr = 0.2 + kv / 1500, th = o.turret == null ? turretH(kv) : o.turret, big = kv >= 52, up = [0, 0, 1];
  const d = new Detail(g), z0 = z + th + 0.06, zt = z0 + L;
  g.cyl(x, y, z, tr, th, 'tank', tr * 0.9);
  g.cyl(x, y, z + th, tr + 0.05, 0.06, 'tank').only2d = true;
  d.rev([x, y, z + th], up, [[-0.012, tr * 0.9], [0, tr + 0.05], [0.026, tr + 0.05], [0.026, tr + 0.046]], 'tank');
  d.cyl(x, y, z + th + 0.026, tr + 0.046, 0.006, 'rubber');
  d.rev([x, y, z + th + 0.032], up, [[0, tr + 0.05], [0.028, tr + 0.05], [0.028, 0]], big ? 'alu' : 'tank');
  boltCircle(g, [x, y, z0], tr + 0.018, kv >= 220 ? 16 : 8, up, 0.015);
  if (o.foot) turretFoot(g, x, y, z, tr, th, kv, o.dir || [1, 0]);
  // The insulating body: r over the sheds, rc the core, wider at the foot of a tall one
  const R = ri.r * 1.05, rc = ri.rc * 1.5, tp = big ? [1.12, 0.86] : [1.04, 0.96];
  const hf = big ? Math.min(0.12 * L, 0.1 + 0.0005 * kv) : 0.05, hh = big ? Math.min(0.06 * L, 0.0005 * kv) : 0;
  const q = g.ins(x, y, z0 + hf, L - hf - hh, R, rc, mat);
  q.sh = 'slim'; q.tp = tp;
  const rf = rc * tp[0], rt = rc * tp[1];
  if (big) {
    const rn = rf * 1.24;
    g.cyl(x, y, z0, rn, hf, 'alu').only2d = true;
    d.rev([x, y, z0], up, [[0, Math.min(tr - 0.012, rn * 1.5)], [0.012, Math.min(tr - 0.02, rn * 1.42)], [0.04, rn * 1.1], [hf - 0.045, rn], [hf - 0.03, rn * 1.05], [hf - 0.006, rn * 1.05], [hf, rn * 0.98], [hf, rf * 0.9]], 'alu');
    for (const s of [-1, 1]) {   // lifting lugs on the casting, along the cover
      d.box(x, y + s * (rn + 0.018), z0 + hf * 0.5, 0.02, 0.05, 0.05, 'alu');
      d.cylAx([x - 0.012, y + s * (rn + 0.025), z0 + hf * 0.5 + 0.026], [x + 0.012, y + s * (rn + 0.025), z0 + hf * 0.5 + 0.026], 0.012, 'steelw');
    }
    if (o.ct) {
      /* The condenser bushing's test tap on its flange, and the terminal box of the bushing current
         transformers in the turret, on the side the horns face, its conduit down to the cover */
      const [dx, dy] = o.ctDir || o.dir || [1, 0], zf = z0 + hf * 0.55;
      d.cylAx([x + dx * rn * 0.95, y + dy * rn * 0.95, zf], [x + dx * (rn + 0.045), y + dy * (rn + 0.045), zf], 0.026, 'alu');
      d.cylAx([x + dx * (rn + 0.045), y + dy * (rn + 0.045), zf], [x + dx * (rn + 0.065), y + dy * (rn + 0.065), zf], 0.031, 'brass').hex = true;
    }
    // Head: the oil expansion space, its level glass and cap, the stud and the clamp on it
    const z1 = zt - hh, H = hh + 0.14, rb = rt * 1.55;
    g.cyl(x, y, zt, rc * 1.13, 0.14, 'alu').only2d = true;
    d.rev([x, y, z1], up, [[0, rt * 0.9], [0, rt * 1.22], [0.022, rt * 1.22], [0.03, rt * 1.16], [0.05, rb], [H - 0.045, rb], [H - 0.03, rb * 0.96], [H - 0.018, rb * 0.8], [H - 0.012, rb * 0.5], [H, 0.045], [H, 0]], 'alu');
    d.rev([x, y, zt + 0.095], up, [[0, rb], [0.002, rb + 0.012], [0.016, rb + 0.012], [0.018, rb]], 'alu');
    if (H > 0.17) for (const s of [-1, 1]) {
      const gz = z1 + H * 0.45;
      d.cylAx([x - rb * 0.94, y + s * rb * 0.34, gz], [x - rb * 1.0, y + s * rb * 0.36, gz], 0.03, 'steelw');
      d.cylAx([x - rb * 1.0, y + s * rb * 0.36, gz], [x - rb * 1.02, y + s * rb * 0.367, gz], 0.022, 'glass');
    }
    g.cyl(x, y, zt + 0.14, 0.03, 0.14, 'alu');
    d.cyl(x, y, zt + 0.14, 0.047, 0.03, 'brass').hex = true;
    d.box(x, y, zt + 0.19, 0.13, 0.085, 0.06, 'alu');
    for (const u of [-0.047, 0.047]) boltThrough(d, [x + u, y, zt + 0.22]);
  } else {
    // A clamp ring over the porcelain's foot, and at the top the cap, nuts and a flag terminal
    g.cyl(x, y, z0, rf * 1.3, hf, 'alu').only2d = true;
    d.rev([x, y, z0], up, [[0, rf * 1.42], [0.022, rf * 1.42], [0.032, rf * 1.2], [hf, rf * 1.12], [hf, 0]], 'galv');
    boltCircle(g, [x, y, z0 + 0.022], rf * 1.3, 6, up, 0.009);
    g.cyl(x, y, zt, rc * 0.8, 0.1, 'brass').only2d = true;
    d.rev([x, y, zt], up, [[0, rt * 1.05], [0.018, rt * 1.05], [0.032, rt * 0.7], [0.036, 0.034], [0.05, 0.034], [0.05, 0]], 'brass');
    g.cyl(x, y, zt + 0.05, 0.016, 0.23, 'brass');
    d.cyl(x, y, zt + 0.05, 0.032, 0.03, 'brass').hex = true;
    d.cyl(x, y, zt + 0.15, 0.03, 0.022, 'brass').hex = true;
    d.box(x, y, zt + 0.172, 0.07, 0.014, 0.085, 'brass');
    d.cyl(x, y, zt + 0.172, 0.026, 0.05, 'brass');
    for (const u of [-0.021, 0.021]) d.cylAx([x + u, y - 0.016, zt + 0.236], [x + u, y + 0.016, zt + 0.236], 0.009, 'galv').hex = true;
  }
  if (o.ct && kv >= 66) {
    const [dx, dy] = o.ctDir || o.dir || [1, 0], hb = Math.min(0.24, th * 0.6), cx = x + dx * (tr + 0.06), cy = y + dy * (tr + 0.06), zb = z + (th - hb) / 2;
    g.box(cx, cy, zb, Math.abs(dx) > 0.5 ? 0.12 : 0.26, Math.abs(dx) > 0.5 ? 0.26 : 0.12, hb, 'cab');
    d.box(cx + dx * 0.065, cy + dy * 0.065, zb + 0.02, Math.abs(dx) > 0.5 ? 0.01 : 0.22, Math.abs(dx) > 0.5 ? 0.22 : 0.01, hb - 0.04, 'paint');
    gland(g, cx, cy, zb, 0.016);
    d.tube([[cx, cy, zb - 0.04], [cx, cy, z + 0.02]], 0.016, 'galv');
  }
  if (kv >= 220) stays(g, x, y, zt + 0.085, zt - 0.05, 0.25 + kv / 2500);
  if (kv >= 220) g.ring(x, y, zt - 0.05, 0.25 + kv / 2500, 0.035);
  if (kv >= 33 && kv <= 245 && o.horns !== false) {
    const e = o.dir || [1, 0], h = R * tp[0] + 0.1, gp = 0.25 * L;
    g.tube([[x + e[0] * tr * 0.7, y + e[1] * tr * 0.7, z0 + 0.012], [x + e[0] * h, y + e[1] * h, z0 + 0.05], [x + e[0] * h, y + e[1] * h, z0 + gp]], 0.01, 'steel');
    g.tube([[x + e[0] * 0.02, y + e[1] * 0.02, zt + 0.065], [x + e[0] * h, y + e[1] * h, zt + 0.065], [x + e[0] * h, y + e[1] * h, zt - gp]], 0.01, 'steel');
    for (const zz of [z0 + gp, zt - gp]) d.sph(x + e[0] * h, y + e[1] * h, zz, 0.018, 'steel');
  }
  return [x, y, zt + 0.28];
}
/* A turret's joint to the cover, for one that is taken off to transport (o.foot): its lower flange and
   bolts, the copper link that earths it across the gasket, and from 220 kV the hand hole to the
   lead inside, on the side away from dir. */
function turretFoot(g, x, y, z, tr, th, kv, dir) {
  const d = new Detail(g), n = kv >= 220 ? 20 : kv >= 66 ? 14 : 8, e = Math.min(0.055, tr * 0.25);
  d.rev([x, y, z], [0, 0, 1], [[0, tr + e], [0.02, tr + e], [0.02, tr - 0.01]], 'tank');
  boltCircle(g, [x, y, z + 0.02], tr + e * 0.55, n, [0, 0, 1], 0.012);
  if (th < 0.3) return;
  const p = (r, h) => [x - dir[1] * r, y + dir[0] * r, z + h];
  d.tube([p(tr * 0.92 + 0.02, th - 0.05), p(tr + e + 0.02, th - 0.12), p(tr + e + 0.02, 0.05), p(tr + e + 0.02, 0.006)], 0.007, 'cu');
  if (kv < 220) return;
  const a = [-dir[0], -dir[1], 0], q = r => [x + a[0] * r, y + a[1] * r, z + th * 0.5];
  d.cylAx(q(tr * 0.8), q(tr + 0.05), 0.11, 'tank');
  d.cylAx(q(tr + 0.05), q(tr + 0.066), 0.15, 'tank');
  boltCircle(g, q(tr + 0.066), 0.13, 8, a, 0.011);
}
// A clamping bolt across a terminal clamp (along y), its head one side and its nut the other
function boltThrough(d, p) {
  d.cylAx([p[0], p[1] - 0.055, p[2]], [p[0], p[1] + 0.055, p[2]], 0.008, 'galv');
  for (const s of [-1, 1]) d.cylAx([p[0], p[1] + s * 0.0425, p[2]], [p[0], p[1] + s * 0.053, p[2]], 0.015, 'galv').hex = true;
}

/* ---- The oil-filled unit: plinth, tank, cooling, conservator ---------------------------------- */
/* The rating plate: the maker's plate (plates.js writes it from the piece's own ratings and draws
   it, with the winding diagram) on a stainless backing with a screw at each corner. c its middle,
   normal the way it faces. */
export function ratingPlate(g, c, normal, w, h) {
  const F = face(g, [c[0], c[1], c[2] - h / 2], normal);
  F.panel(0, -0.012, w + 0.024, h + 0.024, 0, 0.006, 'steelw');
  const p = F.at(0, h / 2, 0.0065);
  placard(g, p, normal, w, h, 'np');
  for (const u of [-1, 1]) for (const v of [0.014, h - 0.014]) bolt(g, F.at(u * (w / 2 - 0.014), v, 0.006), normal, 0.007);
}
// A valve's hand wheel, painted red: the rim, four spokes and the hub on its stem
export function handWheel(d, c, r) {
  d.ringAx(c, [0, 0, 1], r, r * 0.13, 'valve', [6, 20]);
  for (const t of [0.4, 0.4 + Math.PI / 2]) d.cylAx([c[0] - r * Math.cos(t), c[1] - r * Math.sin(t), c[2]], [c[0] + r * Math.cos(t), c[1] + r * Math.sin(t), c[2]], r * 0.09, 'valve');
  d.cyl(c[0], c[1], c[2] - r * 0.18, r * 0.24, r * 0.36, 'valve');
}
// The marshalling cabinet at the -y end of the LV wall, its bottom at z; o: { y, w, h } its middle,
// width and height where there is not the room for the usual 0.9 by 1.45 m
export function marshallingBox(g, W, L, z, o = {}) {
  const w = o.w || 0.9, h = o.h || 1.45, y = o.y == null ? 0.6 - L / 2 : o.y, x = -W / 2 - 0.3, d = new Detail(g);
  g.box(x, y, z, 0.45, w, h, 'cab');
  hatch(g, [x - 0.225, y, z + 0.045], [-1, 0, 0], r2(w - 0.07), r2(h - 0.11));
  d.box(x, y, z + h, 0.54, r2(w + 0.06), 0.033, 'paint');
  for (const v of [0.14, r2(h - 0.23)]) d.box(x + 0.25, y, z + v, 0.16, r2(w - 0.1), 0.06, 'steel');
  for (const f of [-0.28, -0.14, 0, 0.14, 0.28]) {
    const off = f * (w / 0.9);
    gland(g, x, y + off, z, 0.026);
    d.tube(roundedRun([[x, y + off, z], [x, y + off, ZP + 0.15], [x - 0.15, y + off, ZP]], 0.24), 0.024, 'cable');
  }
  return [x - 0.15, y, 0];   // where its cables come up
}

// Half the rail gauge under a tank of length L: 2940 mm, 1435 mm under a short tank
export const railY = L => L >= 3.6 ? 1.47 : 0.7175;
/* The Buchholz relay's pipe: up from the cover, then rising (at least 2%) to the conservator.
   D.fit marks a unit whose fittings (the relay, its valves, the pressure relief device, gauges,
   rating plate and base) power-transformer.js draws in full. D.pipeH: how high over the cover the
   pipe turns, where not at the usual height. D.byMin: the least half length of the bund. */
export function buchholzPipe(D, G) {
  if (G.across) {
    // Up from the cover's middle, short of the conservator's frame, out over the tank's end
    const x = -0.12 * D.W, y = D.L / 2 - 1.05;
    return { xp: x, yp: y, pB: [x, y, G.zc + 0.2], pC: [x, G.cy, G.cz - G.cr - 0.15], top: [x, G.cy, G.cz - G.cr + 0.02] };
  }
  const xp = Math.max(-D.W / 2 + 0.3, Math.min(D.W / 2 - 0.3, G.cx)), yp = G.cy - G.clen * 0.12;
  return { xp, yp, pB: [xp, yp, G.zc + (D.pipeH || (D.fit ? 0.2 : 0.35))], pC: [G.cx, yp + 0.5, G.cz - G.cr + 0.02] };
}

export function oilUnit(g, D, G) {
  const d = new Detail(g);
  const { L, W, H } = D, { radD, zb, zt, zc, px, py, bx } = G;
  const floor = -(D.bundD || 0.9) - 0.25;
  // Plinth from the pit floor, rail beams out to the removal side kerb, rails, skid base
  g.box(0, 0, floor, 2 * px, 2 * py, ZP - floor, 'conc');
  for (const s of [-1, 1]) {
    const ry = s * railY(L);   // rails at 2940 mm gauge (1435 mm under a short tank)
    g.box(-(px + bx) / 2, ry, floor, bx - px, 0.5, ZP - 0.2 - floor, 'conc');
    g.box(0, ry, ZP, 2 * px, 0.09, ZR, 'steel');
    g.box(-(px + bx + WT) / 2, ry, ZP - 0.2, bx + WT - px, 0.09, ZR, 'steel');
  }
  if (D.shell) return D.shell(g, D, G);      // the power transformer's own tank, cover and conservator (tank.js)
  if (!D.fit) g.box(0, 0, ZP + ZR, W + 0.1, L + 0.1, ZS, 'tank');
  // Tank, stiffeners, top belt, cover
  g.box(0, 0, zb, W, L, H, 'tank');
  const nr = Math.max(2, Math.floor(L / 1.1));
  for (const s of [-1, 1]) {
    for (let i = 0; i <= nr; i++) g.box(s * (W / 2 + 0.05), -L / 2 + 0.15 + i * (L - 0.3) / nr, zb + 0.1, 0.1, 0.12, H - 0.2, 'tank');
    g.box(s * (W / 2 + 0.06), 0, zt - 0.3, 0.12, L + 0.12, 0.16, 'tank');
    g.box(0, s * (L / 2 + 0.06), zt - 0.3, W, 0.12, 0.16, 'tank');
  }
  g.box(0, 0, zt, W + 0.16, L + 0.16, 0.1, 'tank');
  // Cover joint, closely spaced clamping studs and inspection cover.
  d.box(0, 0, zt + 0.043, W + 0.17, L + 0.17, 0.012, 'steelw');
  for (const s of [-1, 1]) {
    const ny = Math.ceil(L / 0.22), nx = Math.ceil(W / 0.22);
    for (let i = 0; i <= ny; i++) bolt(g, [s * (W / 2 + 0.038), L * (i / ny - 0.5), zc], undefined, 0.018);
    for (let i = 1; i < nx; i++) bolt(g, [W * (i / nx - 0.5), s * (L / 2 + 0.038), zc], undefined, 0.018);
  }
  d.cyl(0, -L * 0.29, zc, 0.29, 0.05, 'tank');
  boltCircle(g, [0, -L * 0.29, zc + 0.05], 0.248, 12);
  for (const side of [-1, 1]) {
    const x = side * 0.15;
    d.tube([[x, -L * 0.29 - 0.055, zc + 0.05], [x, -L * 0.29 - 0.055, zc + 0.11],
      [x, -L * 0.29 + 0.055, zc + 0.11], [x, -L * 0.29 + 0.055, zc + 0.05]], 0.012, 'galv');
  }
  // Jacking pads near the bottom corners (a plate on two gussets), and at the top the lifting lugs:
  // twin plates standing off the wall, drilled for the shackle pin
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
    const yj = sy * (L / 2 - 0.35), xj = sx * (W / 2 + 0.18);
    g.box(xj, yj, zb + 0.3, 0.36, 0.36, 0.14, 'steel').only2d = true;
    d.box(xj, yj, zb + 0.3, 0.36, 0.36, 0.03, 'tank');
    d.box(xj, yj, zb + 0.41, 0.36, 0.36, 0.03, 'tank');
    for (const k of [-1, 1]) d.box(xj, yj + k * 0.13, zb + 0.33, 0.34, 0.025, 0.08, 'tank');
    g.box(sx * (W / 2 + 0.07), yj, zt - 0.62, 0.14, 0.3, 0.3, 'steel').only2d = true;
    for (const k of [-1, 1]) {
      const yk = yj + k * 0.075, xo = sx * (W / 2 + 0.115);
      d.box(sx * (W / 2 + 0.075), yk, zt - 0.62, 0.15, 0.028, 0.3, 'tank');
      d.cylAx([xo, yk - 0.016, zt - 0.4], [xo, yk + 0.016, zt - 0.4], 0.065, 'tank');
      d.cylAx([xo, yk - 0.0165, zt - 0.4], [xo, yk + 0.0165, zt - 0.4], 0.036, 'steelw');
    }
  }
  // Pressure relief device on the cover
  if (!D.fit) {
    g.cyl(-W * 0.15, L * 0.1, zc, 0.16, 0.2, 'tank');
    g.box(-W * 0.15, L * 0.1 + 0.12, zc + 0.2, 0.36, 0.1, 0.25, 'tank');
  }

  // Fittings on the tank sides: rating plate, oil and winding temperature gauges, magnetic oil
  // level gauge, earthing pads at the base corners with their copper leads
  if (!D.fit) {
    ratingPlate(g, [W / 2 + 0.004, -L * 0.2, zb + 1.5], [1, 0, 0], 0.36, 0.5);
    if (zt - zb >= 2.15) placard(g, [W / 2 + 0.002, -L * 0.2, zb + 1.92], [1, 0, 0], 0.6, 0.2, 'label');   // its name and tag
    for (const dy of [0, 0.3]) g.box(-W / 2 - 0.08, L * 0.2 + dy, zt - 0.9, 0.16, 0.22, 0.26, 'cab');
    g.cylAx([W / 2 + 0.02, L * 0.32, zt - 0.7], [W / 2 + 0.12, L * 0.32, zt - 0.7], 0.12, 'glass');
  }
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
    g.box(sx * (W / 2 + 0.03), sy * (L / 2 - 0.12), zb + 0.05, 0.06, 0.1, 0.16, 'steel');
    g.tube([[sx * (W / 2 + 0.07), sy * (L / 2 - 0.12), zb + 0.1], [sx * (W / 2 + 0.2), sy * (L / 2 - 0.12), ZP - 0.1]], 0.008, 'cu').earthTail = true;
  }
  // Radiators at both ends, with their fans and pumps
  coolers(g, D, G);

  // Conservator along the tank: main tank and, at its +y end, the tap changer compartment
  const { clen, cx, cr, cy, cz } = G, ce0 = cy - clen / 2, ce1 = cy + clen / 2;
  const yo = ce1 - 0.55;
  for (const s of [-1, 1]) {
    const y = s < 0 ? ce0 : ce1;
    d.cylAx([cx, y - s * 0.02, cz], [cx, y + s * 0.026, cz], cr + 0.029, 'steel');
    boltCircle(g, [cx, y + s * 0.026, cz], cr - 0.012, 12, [0, s, 0], 0.019);
  }
  if (!D.single) d.cylAx([cx, yo - 0.05, cz], [cx, yo + 0.05, cz], cr * 1.03, 'steel');
  dial(g, [cx, ce0 - 0.06, cz], [0, -1, 0], cr * 0.36);
  if (D.single) g.cylAx([cx, ce0, cz], [cx, ce1, cz], cr, 'tank');       // no tap changer compartment
  else {
    g.cylAx([cx, ce0, cz], [cx, yo - 0.05, cz], cr, 'tank');
    g.cylAx([cx, yo + 0.05, cz], [cx, ce1, cz], cr, 'tank');
  }
  g.cylAx([cx, ce0, cz], [cx, ce0 - 0.06, cz], cr * 0.35, 'glass');      // oil level gauge
  // Saddles and legs: from the cover over the tank, from the plinth or the ground outboard of it
  const over = Math.abs(cx) + cr * 0.3 <= W / 2, zl = over ? zc : Math.abs(cx) <= G.px ? ZP : 0;
  for (const s of [-1, 1]) {
    const ys = cy + s * clen * 0.32;
    g.box(cx, ys, cz - cr * 0.9, cr * 1.5, 0.12, 0.1, 'steel');
    d.rev([cx, ys - 0.045, cz], [0, 1, 0], [[0, cr], [0, cr + 0.008], [0.09, cr + 0.008], [0.09, cr]], 'galv', 36);   // strap round the body
    for (const k of [-1, 1]) d.box(cx + k * cr * 0.62, ys, cz - cr * 0.83, cr * 0.18, 0.12, cr * 0.1, 'steel');
    if (cz - cr * 0.85 - zl > 0.45) {   // legs cross braced
      const za = zl + 0.05, ze = cz - cr * 0.95 - 0.02;
      for (const k of [-1, 1]) d.cylAx([cx + k * cr * 0.55, ys + k * 0.055, za], [cx - k * cr * 0.55, ys + k * 0.055, ze], 0.014, 'steel');
    }
    for (const sx of [-1, 1]) g.cyl(cx + sx * cr * 0.55, ys, zl, 0.05, cz - cr * 0.85 - zl, 'steel');
    if (!over) g.cylAx([cx, ys, cz - cr - 0.3], [Math.sign(cx) * (W / 2 + 0.05), ys, zt - 0.4], 0.04, 'steel');   // stay to the tank wall
  }
  // Buchholz relay in the pipe rising from the tank cover to the conservator
  const { xp, yp, pB, pC } = buchholzPipe(D, G);
  g.tube([[xp, yp, zc], pB, pC], 0.045, 'tank');
  if (!D.fit) g.box((pB[0] + pC[0]) / 2, (pB[1] + pC[1]) / 2, (pB[2] + pC[2]) / 2 - 0.15, 0.3, 0.28, 0.3, 'cab');
  // Silica gel breathers, one per compartment, down the -x side
  // (clear of the marshalling cabinet, and outboard of an LV cable box and its arresters)
  const yb = Math.min(ce1 - 0.12, Math.max(ce0 + 0.12, -(L / 2 - 1.45)));
  for (const yy of D.single ? [yb] : [yb, Math.min(ce1 - 0.12, L / 2 - 0.15)]) {
    const xd = D.boxY && Math.abs(yy) < D.boxY + 1.5 ? -W / 2 - (D.boxX || 1.05) : Math.min(cx, -W / 2) - 0.25;
    g.tube([[cx, yy, cz - cr], [xd, yy, cz - cr - 0.3], [xd, yy, 2.0]], 0.025, 'tank');
    breather(g, xd, yy, 2.0, 0.5, 0.09);                    // hangs to 1.5 m, within reach
  }
}

/* A silica gel breather hanging at the end of its pipe: orange gel (it goes pale when wet) behind a
   glass, clamped between two caps by tie rods, an oil cup under it. zt its top, h the glass's
   height, r its radius. */
export function breather(g, x, y, zt, h, r) {
  const d = new Detail(g), z = zt - h;
  for (const v of [z - 0.01, zt - 0.04]) d.cyl(x, y, v, r * 1.2, 0.05, 'galv');
  for (const s of [-1, 1]) d.cyl(x + s * r * 1.08, y, z, r * 0.1, h, 'steel');
  d.cyl(x, y, z - 0.1, r * 0.72, 0.09, 'brass', r * 0.97);
  g.cyl(x, y, z, r, h, 'glass').only2d = true;
  d.cyl(x, y, z, r * 0.94, h * 0.8, 'duct');
  d.cyl(x, y, z + h * 0.8, r * 0.955, h * 0.12, 'glass');
}

/* ---- The bund: pit with stone fill, walls, sump, drain to an oil separator; fire walls ------- */
export function bund(g, D, G) {
  // (a bund whose middle is not the unit's: drawn about its own, then moved there)
  if (G.at) { const own = new Geo(); bund(own, D, { ...G, at: 0 }); for (const q of place(own.p, [0, G.at, 0], 0)) g.p.push(q); return; }
  const { bx, by } = G, pit = -(D.bundD || 0.9), floor = pit - 0.25;
  g.box(0, 0, floor, 2 * bx, 2 * by, 0.25, 'conc');
  if (D.fill === 'stone') g.box(0, 0, pit, 2 * bx, 2 * by, -0.05 - pit, 'stone');
  else if (D.fill !== 'open') {
    // A layer of stone (a flame trap) on a galvanised grating over the open pit, on steel beams
    const zg = -0.05 - STONE;
    g.box(0, 0, zg, 2 * bx, 2 * by, STONE, 'stone');
    g.box(0, 0, zg - 0.05, 2 * bx, 2 * by, 0.05, 'steel');
    const nb = Math.max(1, Math.round(2 * by / 1.5));
    for (let i = 0; i <= nb; i++) g.box(0, -by + 0.1 + i * (2 * by - 0.2) / nb, zg - 0.25, 2 * bx, 0.12, 0.2, 'steel');
  }
  for (const s of [-1, 1]) g.box(0, s * (by + WT / 2), floor, 2 * bx + 2 * WT, WT, 0.3 - floor, 'conc');
  g.box(bx + WT / 2, 0, floor, WT, 2 * by, 0.3 - floor, 'conc');
  g.box(-bx - WT / 2, 0, floor, WT, 2 * by, 0.1 - floor, 'conc');   // roll-over kerb on the removal side
  // Sump in the corner on the removal side, its grating, and the drain to the valve pit (and on to the site oil separator)
  const sx = -bx + 0.5, sy = -by + 0.5, xs = -(bx + WT + 0.7);
  g.box(sx, sy, floor - 0.6, 0.8, 0.8, 0.6, 'conc');
  g.box(sx, sy, -0.06, 0.8, 0.8, 0.04, 'steel');
  g.tube([[sx, sy, floor - 0.4], [xs, sy, floor - 0.4]], 0.08, 'steelw');
  g.box(xs, sy, floor - 0.8, 1.0, 1.0, 0.85 - floor, 'conc');
  g.box(xs, sy, 0.05, 0.8, 0.8, 0.04, 'steel');
  // Fire walls at the ends that face a neighbour: precast panels between columns (fire-wall.js),
  // kept within the 0.5 m strip outside the bund wall that the layout leaves them
  const fws = D.fw === 'both' ? [-1, 1] : D.fw === 'l' ? [-1] : D.fw === 'r' ? [1] : [];
  const T = 0.3, len = 2 * (bx + WT) + 1.2;
  for (const s of fws) fireWallGeom(g, { L: len, H: D.fwH, T, span: 5, build: 'post', yc: s * (by + WT + 0.15 + T / 2), maxD: 0.5, side: s });
}

export const COOLING = { k: 'cooling', label: 'Cooling', opts: [['ONAN', 'ONAN'], ['ONAF', 'ONAN/ONAF'], ['OFAF', 'OFAF']], def: () => 'ONAF' };
export const FILL = { k: 'fill', label: 'Bund fill', opts: [['grating', 'Stone on a grating, open pit'], ['stone', 'Pit filled with stone'], ['open', 'Open pit']], def: () => 'grating', tipOpts: {
  stone: 'oil fills only the voids, about 40% of the pit.' } };
export const WATER = { k: 'water', label: 'Water allowance', unit: 'm³', min: 0, max: 200, step: 0.5, def: () => 12, tip: 'Held besides 110% of the oil. 12 m³ is 20 minutes of fire water at 10 L/s.' };
export const BUNDM = { k: 'bundM', label: 'Bund margin', unit: 'm', min: 0, max: 6, step: 0.1, def: () => 1.5, tip: 'From the radiators to the inside of the bund wall.' };
export const FW = { k: 'fw', label: 'Fire walls', opts: [['none', 'None'], ['l', 'One end (−y)'], ['r', 'Other end (+y)'], ['both', 'Both ends']], def: () => 'none', tip: 'Needed at an end closer to a neighbour than the separation G.' };
export const FWTO = { k: 'fwTo', label: 'Fire wall up to', opts: [['cons', 'Top of the conservator'], ['bush', 'Top of the bushings']], def: () => 'cons', when: P => P.fw !== 'none', tip: 'At least the top of the conservator. The default adds 0.3 m.' };
export const fwHParam = dims => ({ k: 'fwH', label: 'Fire wall height', unit: 'm', min: 1, max: 20, step: 0.1, def: (c, P) => {
  const G = oilGeom(dims(P));
  return r2((P.fwTo === 'bush' ? G.zc + bushTop(P.hv, 1.12) : G.consTop) + 0.3);
}, when: P => P.fw !== 'none' });

// Typical impedance: higher with the rating and with the HV system voltage
export function txZ(mva, hv) { return r2(Math.min(18, Math.max(6, (hv >= 400 ? 13 : hv >= 220 ? 12 : hv >= 110 ? 10 : 7) + 2 * Math.log10(Math.max(1, mva / 60))))); }

/* ---- Power transformer ---------------------------------------------------------------------- */
// Tertiary bushings: a row across the -y end of the cover, on the LV side
export function tertRow(P) {
  if (!hasTert(P.vector) || !(P.tv > 0)) return null;
  const sp = Math.max(0.4, bushGap(P.tv)), y = -(P.L / 2 - 0.35), x0 = -P.W / 2 + 0.45 + (lvNeutral(P.vector) ? 0.6 : 0);
  return { y, xs: [0, 1, 2].map(i => x0 + i * sp), sp };
}
// (closer than its valves and a way past them, it would hang on the tank)
export const bankGapOf = P => (P.coolAt === 'l' || P.coolAt === 'r') && P.coolGap > 0 ? Math.max(0.8, P.coolGap) : 0;
export function txDims(P) {
  const open = !lvCable(P), t = tertRow(P);
  return { fit: true, single: P.oltc === 'detc', hv: hvCable(P) ? 0 : P.hv, hvS: P.hvS, hvX: P.W / 2 - 0.5, lv: open ? P.lv : 0, lvX: open ? -P.W / 2 + 0.45 : null,
    boxY: open ? 0 : P.lvS + 0.55, boxX: open || boxUpTo(P.lv) ? 1.05 : r2(0.7 + 2 * encDims(P.lv).r), yMin: t ? t.y + 0.2 + P.tv / 1500 + 0.3 : null,
    mva: P.mva, lvY: open || !boxUpTo(P.lv) ? 0 : P.lvS + 0.8 + (P.lv > 20 ? 1.0 : 0.7) + 0.17,
    L: P.L, W: P.W, H: P.H, radN: P.radN, cooler: P.cooling === 'OFAF' ? P.cooler : null, radOne: P.coolAt === 'l' ? -1 : P.coolAt === 'r' ? 1 : 0, bankGap: bankGapOf(P), bundM: P.bundM, oil: P.oil, cooling: P.cooling, bundD: P.bundD, fill: P.fill, water: P.water, fw: P.fw, fwH: P.fwH };
}
export const bundOut = (D, G) => ({ bx: G.bx, by: G.by, ...(G.at ? { at: [0, G.at] } : {}), area: G.area, depth: D.bundD, gross: G.area * D.bundD, vol: bundHolds(D, G.area, D.bundD), need: bundNeed(D), fill: D.fill || 'grating' });

export const reS = (P, R) => reLean(P) ? reLean(P).s : Math.min(R.L / 2 - 0.8, Math.max(0.5 + P.hv / 160, hvGap(P.hv)));
/* ---- Shunt reactor -------------------------------------------------------------------------- */
// The neutral bushing's voltage: graded insulation, about 0.3 of the line voltage (at most 72.5 kV)
// when solidly earthed; higher behind a neutral earthing reactor, which lifts the neutral during
// single-pole dead time (at most 132 kV, the 145 kV class of 400 to 765 kV line reactors).
export const reNeutKv = P => P.neut === 'ngr' ? Math.min(P.hv * 0.4, 132) : Math.min(P.hv * 0.3, 72.5);
// From the outer HV bushing to the neutral bushing along the tank: their turrets apart by 0.25 m.
export const reNeutGap = P => Math.max(0.8, 0.4 + ((P.hv || 0) + reNeutKv(P)) / 1500 + 0.25);
/* A terminal that leans out over the end keeps its phase to earth clearance N to a fire wall there: the
   bund, and the wall on its edge, move out as far as that takes */
const reWall = (P, R) => { if (!reLean(P) || !P.fw || P.fw === 'none') return 0; const c = classOf(P.hv); return reS(P, R) + clearanceN(c.Um, c.LI, c.SI).pe / 1000 + 0.2 - WT - 0.15; };
export function reDims(P) { const R = reactorDims(P); return Object.assign(R, { hv: P.hv, hvS: reS(P, R), hvX: R.W / 2 - 0.55, single: true, radOne: R.radOne, byMin: reWall(P, R), bundM: P.bundM, oil: P.oil, cooling: 'ONAN', bundD: P.bundD, fill: P.fill, water: P.water, fw: P.fw, fwH: P.fwH }); }

/* ---- Capacitor bank -------------------------------------------------------------------------- */
/* The bank follows its rating: units (cans) of up to about 13.8 kV and 700 kvar, the fewest series
   groups that hold the phase voltage, at least two cans in parallel in each group (SEL, Principles
   of Shunt Capacitor Bank Application and Protection). Two series groups to a tier; the insulators
   between tiers hold the tier's share of the phase voltage. External fuses up to 35 kV, fuseless
   strings above (Hitachi Energy QBank ranges). */
export function capPlan(P) {
  const uph = P.kv / Math.sqrt(3), ns = Math.max(1, Math.ceil(uph / 13.8 - 1e-9));
  let np = Math.max(2, Math.ceil(P.mvar * 1000 / 3 / ns / 700));
  np = 2 * Math.ceil(np / 2);                         // two equal halves: two stars or the two legs of an H-bridge
  return { uph, ns, np, tiers: Math.ceil(ns / 2) };
}
// Insulator between tiers, for the voltage a tier carries
export function tierIns(ut) {
  const u = ut * Math.sqrt(3);
  if (u <= 15) return 0.2;
  if (u <= 24) return 0.3;
  const k = CLASSES.find(x => x.kv >= u - 1e-6) || CLASSES[CLASSES.length - 1];
  return k.ins;
}
export const capRw = () => 0.9;

/* ---- Neutral earthing resistor --------------------------------------------------------------- */
export const nerCable = P => P.entry === 'cable' || (P.entry !== 'bush' && P.un <= 11);

export { txDefaults, oilGeom, bundDepth, lvCable, RAD_D };
