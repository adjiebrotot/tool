/* Surge arrester (sa): one component of the library, in a file of its own (library.js gathers them).
   What it shares with the other arresters, line traps, post insulators and sealing ends is in line.js.

   A station class metal-oxide arrester without gaps: a column of zinc oxide blocks in one or more
   housings bolted flange to flange, live at the top and earthed at the foot. It carries a
   milliampere or so at service voltage and thousands of amperes in a surge, and what stands round it
   is there for one or the other. The outlines are the makers' (Siemens 3EL and 3EP, Tridelta
   Meidensha SBKC and SB, Hitachi Energy PEXLIM, Hubbell Ohio Brass):

     class     IEC 60099-4 rates it by the energy and charge it takes. More of either needs a wider
               block: about 50 to 60 mm for SL and SM, 70 to 100 mm for SH (TDK, Hinrichsen's
               arrester handbook), and with it a thicker core, wider sheds and heavier castings.
               Each class is made up to a length, past which only the next one up is made (RANGE).
     height    follows the rated voltage: so many blocks a kilovolt. A long column is built of
               units, each no longer than its range is made in.
     housing   silicone moulded straight on the blocks and their glass-fibre rods is slim, and an
               internal arc burns out through it. A porcelain is hollow: it has aluminium flanges
               cemented on, and a vent at each end of each unit, the two hoods turned towards each
               other on one side, so that the arc is driven outside the housing.
     ring      from about 2 m the capacitance to earth crowds the voltage onto the top blocks. A
               grading ring hung below the top flange evens it: 0.6 m across at 2.3 m of housing to
               1.5 m at 4.4 m (Siemens 3EL), 2.1 to 2.3 m at 6.5 to 7.5 m (Siemens 3EP6, GE), with a
               second ring over it on the longest. From Ur 396 kV a small ring above the terminal
               keeps the clamp free of corona (PEXLIM for 550 kV, Tridelta from 349 kV).
     foot      three insulating feet on a 240 mm circle, or four at 200 to 240 mm centres under a
               heavy one, so that the current to earth leaves by the earth terminal alone.
     counter   that current goes down an insulated lead, held off the steel, through a surge counter
               with a leakage current meter at eye level, and on in copper to the support and the
               earth grid (Tridelta's counter manual: a green, an orange from 2 mA and a red from
               10 mA on its scale). */

import { roundedRun, rounded } from '../geo.js';
import { Detail, bolts, face, placard } from './detail.js';
import { rrect, strip, lug, plate, pad as palm } from './shapes.js';
import { def, SUPH, r2, interp, legR, legW, PLINTH, SUPPORT, Geo, support, pad } from './common.js';
import { saUr, SA_H, base } from './line.js';

/* The housings the makers build, class by class, lightest first (m): to the longest it is made,
   unit the longest single unit, rc and r the radius of the core and of the long sheds, f the end
   flange's half width (square on a moulded silicone unit, round with an ear at each bolt on a
   hollow one), feet on a circle of radius bc. vent, on a hollow one: how far out from the axis its
   hood reaches, how deep it is and how wide. Scaled from the outline drawings of Siemens 3EL1,
   3EL2, 3EL3 and 3EQ4 (silicone sheds on a hollow composite tube), and 3EP5, 3EP4 and 3EP6. */
const RANGE = {
  poly: [
    { to: 1.85, unit: 1.8, rc: 0.040, r: 0.071, f: 0.056, feet: 3, bc: 0.12 },
    { to: 3.75, unit: 1.3, rc: 0.0475, r: 0.086, f: 0.068, feet: 3, bc: 0.12 },
    { to: 4.45, unit: 1.3, rc: 0.0675, r: 0.1035, f: 0.093, feet: 4, bc: 0.1414 },
    { to: 99, unit: 2.46, rc: 0.102, r: 0.139, f: 0.142, feet: 4, bc: 0.17, vent: [0.2, 0.07, 0.15] }],
  porc: [
    { to: 0.9, unit: 0.9, rc: 0.052, r: 0.100, f: 0.074, feet: 3, bc: 0.12, vent: [0.115, 0.045, 0.08] },
    { to: 2.95, unit: 1.5, rc: 0.065, r: 0.1085, f: 0.09, feet: 4, bc: 0.1414, vent: [0.128, 0.06, 0.1] },
    { to: 99, unit: 2.2, rc: 0.103, r: 0.169, f: 0.135, feet: 4, bc: 0.17, vent: [0.195, 0.09, 0.15] }],
};
const CLASS = ['SL', 'SM', 'SH'];
const rangeOf = P => { const R = RANGE[P.mat === 'porc' ? 'porc' : 'poly']; return R.slice(CLASS.indexOf(P.cls)).find(q => P.h <= q.to + 1e-6) || R[R.length - 1]; };

// Grading ring diameter by housing height (m): Siemens 3EL2 and 3EL3 to 4.4 m, then Siemens 3EP6,
// Tridelta SB and GE Tranquell
const RING_D = [[2.1, 0.6], [2.3, 0.6], [2.5, 0.8], [2.85, 0.8], [3.2, 1.0], [3.72, 1.0], [3.85, 1.2], [4.4, 1.5], [5.6, 1.6], [6.5, 2.1], [7.5, 2.25], [9, 2.5]];
const RING_FROM = 2.1;   // a shorter housing has no ring
const RING_TWO = 5.2;    // from here a second ring stands over the first
const CORONA_UR = 396;   // kV: from here a small ring over the terminal

/* A plate with lobes: a disc of radius R, and at each angle t an ear w wide whose outline pg is
   given out along the ear, [out, across], from its right side round to its left. */
function lobed(R, ears, n = 24) {
  const out = [], half = e => Math.asin(Math.min(0.95, e.w / 2 / R)), E = [...ears].sort((a, b) => a.t - b.t);
  E.forEach((e, i) => {
    const c = Math.cos(e.t), s = Math.sin(e.t), q = E[(i + 1) % E.length], t0 = e.t + half(e), t1 = q.t - half(q) + (i === E.length - 1 ? 2 * Math.PI : 0), k = Math.max(1, Math.round((t1 - t0) / (2 * Math.PI) * n));
    for (const [x, y] of e.pg) out.push([x * c - y * s, x * s + y * c]);
    for (let j = 0; j <= k; j++) { const t = t0 + (t1 - t0) * j / k; out.push([R * Math.cos(t), R * Math.sin(t)]); }
  });
  return out;
}
// A round ear about a bolt b out from the axis, w wide; a square one with its corners cut, to b
const roundEar = (t, b, w) => ({ t, w, pg: Array.from({ length: 7 }, (_, i) => { const a = -Math.PI / 2 + Math.PI * i / 6; return [b + w / 2 * Math.cos(a), w / 2 * Math.sin(a)]; }) });
const squareEar = (t, b, w) => { const c = w * 0.16; return { t, w, pg: [[b - c, -w / 2], [b, -w / 2 + c], [b, w / 2 - c], [b - c, w / 2]] }; };

def({
  type: 'sa', name: 'Surge arrester', short: 'Surge arrester', group: 'protect', desig: 'F1', role: 'shunt', kind: 'bay',
  params: [SUPH,
    { k: 'Ur', label: 'Rated voltage Ur', unit: 'kV', min: 10, max: 700, step: 1, def: c => saUr(c), tip: 'About 0.8 Um with a solidly earthed neutral. Earthed through a resistor or reactor, at least 0.97 Um if faults clear within 10 s, 1.24 Um if slower.' },
    { k: 'cls', label: 'Class', opts: [['SL', 'Station, SL'], ['SM', 'Station, SM'], ['SH', 'Station, SH']], def: c => c.Um <= 72.5 ? 'SL' : c.Um <= 245 ? 'SM' : 'SH', tip: 'IEC 60099-4 station class, by thermal energy and charge transfer: SL low, SM medium (10 kA), SH high (20 kA, for long lines, cable ends, high Um). A higher class has wider blocks, so a thicker housing and heavier flanges.' },
    { k: 'mat', label: 'Housing', opts: [['poly', 'Composite (silicone)'], ['porc', 'Porcelain']], def: () => 'poly', tip: 'Silicone is moulded onto the blocks and is slim. Porcelain is wider and heavier, with cemented flanges and a pressure relief vent at each end of each unit.' },
    { k: 'h', label: 'Arrester height', unit: 'm', min: 0.3, max: 9, step: 0.05, def: (c, P) => r2(interp(SA_H, c.Um)[0] * (P.Ur || saUr(c)) / saUr(c)), tip: 'Housing height. Grows with the rated voltage Ur the arrester is chosen for. From about 2.1 m it carries a grading ring, sized by this height. A class is only made up to a length, so a longer one takes the next wider housing.' },
    { k: 'units', label: 'Stacked units', min: 1, max: 6, step: 1, def: (c, P) => Math.max(1, Math.ceil(P.h / rangeOf(P).unit - 1e-6)), tip: 'Metal-oxide units stack in series, flanged end to end. One unit is at most about 1.3 m in silicone, 1.5 m in porcelain and 2.2 m in class SH porcelain.' },
    { k: 'support', label: SUPPORT.label, opts: SUPPORT.opts, def: c => c.Um <= 170 ? 'common' : 'individual' }],
  len: () => 1.0,
  build(P, ctx) {
    const g = new Geo(), d = new Detail(g), z0 = P.supH, term = [], n = Math.max(1, Math.round(P.units));
    const indiv = P.support === 'individual', only2d = q => { q.only2d = true; return q; };
    const sup = support(g, ctx, P, [0], z0);
    const H = rangeOf(P), porc = P.mat === 'porc', uh = P.h / n, { r, rc, f: Rf } = H;
    // The flanges at a joint between two units, on necks of radius a. The silicone is moulded up to
    // a moulded unit's flange; a hollow one is cemented into a collar that reaches cup along it.
    // A unit shorter than its range makes them has them shorter in proportion
    const vent = H.vent, joint = Math.min(porc ? 0.09 : 0.06, uh * 0.25), cup = vent ? Math.min(0.03, (uh - joint) * 0.12) : 0, a = rc * 1.27;
    // Feet: three on their circle, or four at the corners of a square. Rb reaches just past them
    const square = [1, 3, 5, 7].map(k => k * Math.PI / 4), feet = H.feet === 4 ? square : [Math.PI / 2, Math.PI * 7 / 6, Math.PI * 11 / 6], Rb = H.bc + 0.033, on = (R, t) => [R * Math.cos(t), R * Math.sin(t)];
    // The end flanges' bolts and outline
    const corners = vent ? feet : square, qb = Math.min(0.012, Rf * 0.14), Bf = vent ? a + 1.25 * qb : 1.13 * Rf;
    const hood = vent && squareEar(Math.PI, vent[0], vent[2]), rim = vent ? lobed(Rf, [...corners.map(t => roundEar(t, Bf, 3 * qb)), hood]) : rrect(2 * Rf, 2 * Rf, 0.02);
    // The surge counter at eye height (its bottom at zc, 1.5 m at most), on a bracket off the
    // support, its face out along the bay (+x) where it can be read from the ground
    const zc = Math.min(1.5, z0 - 0.6), xc = indiv ? Math.max(0.3, legR(z0) + 0.1) : 0.3, bd = sup ? sup.bd : 0, zk = zc + 0.105;
    // What the counter and its lead are held off: the pedestal (individual) or a post of its own
    const px = indiv ? 0 : xc - 0.14, wall = z => indiv ? legR(z0) * (1 - 0.18 * Math.max(0, z - PLINTH) / z0) : px + 0.03;
    // The grading ring, by the housing height
    const ring = P.h >= RING_FROM, D = ring ? interp(RING_D, P.h)[0] : 0, Rg = D / 2, rr = 0.012 + 0.028 * D;
    const hang = 0.1 + 0.12 * P.h;
    ctx.ph.forEach((y, k) => {
      foot(y);
      // The stack: each unit's housing, then the bolted joint to the next
      const zb = z0 + 0.19;
      let z = zb;
      for (let i = 0; i < n; i++) {
        g.ins(0, y, z, uh - joint, r, rc, P.mat).bare = true;   // (the castings here cover its ends)
        z += uh;
        only2d(g.cyl(0, y, z - joint, Rf, joint, 'alu'));
        if (i < n - 1) between(y, z);
      }
      head(y, z);
      const low = ring ? grading(y, z) : z;
      if (P.Ur >= CORONA_UR) corona(y, z);
      earth(y);
      term.push({ t: [0, y, z + 0.17] });
      ctx.live.push({ k, lowZ: low, insBase: zb, halfW: ring ? Rg + rr : r });
    });
    return { prims: g.p, term };

    // A flange's neck from s along the housing (dir +1 up, -1 down), h of it before the housing begins
    function neck(y, z, dir, h, s = 0, wide = a) {
      d.rev([0, y, z], [0, 0, dir], rounded([[s, 0], [s, wide], [h * 0.6, a, 0.01], [h + cup * 0.75, a, 0.006], [h + cup, rc * 1.12, 0.004], [h + cup, rc * 0.9]], 3), 'alu');
    }

    /* The base plate on the support, the insulating feet and the bottom casting: a foot plate, a
       neck stiffened by a rib to each foot, and the collar the housing sits in */
    function foot(y) {
      only2d(base(g, y, z0, 0.42));
      // A top plate on two flat bars across the beam, or on the pedestal's cap
      for (const s of [-1, 1]) d.box(0, y + s * 0.17, z0, 0.42, 0.05, 0.028, 'galv');
      const w = Math.max(0.2, legW(z0) * 0.7), bx = indiv ? 0.165 : w / 2 - 0.036;
      plate(d, [0, y, z0 + 0.028], [0, 0, 1], rrect(0.42, 0.42, 0.02), 0.012);
      bolts(g, [-1, 1].flatMap(a => [-1, 1].map(b => [a * bx, y + b * 0.17, z0 + 0.04])), [0, 0, 1], 0.013);
      // Feet: cast resin, ribbed, a stud through each into the foot plate
      const at = feet.map(t => on(H.bc, t));
      for (const [dx, dy] of at) g.ins(dx, y + dy, z0 + 0.04, 0.1, 0.04, 0.029, 'porc');
      bolts(g, at.map(([dx, dy]) => [dx, y + dy, z0 + 0.156]), [0, 0, 1], 0.013);
      only2d(g.cyl(0, y, z0 + 0.14, Rb, 0.05, 'alu'));
      const zp = z0 + 0.14, R0 = Math.min(H.bc * 0.8, a * 1.35), ears = feet.map(t => roundEar(t, H.bc, 0.062));
      if (vent) ears.push(hood);
      plate(d, [0, y, zp], [0, 0, 1], lobed(R0, ears), 0.016, 'alu');
      const kr = a / (H.bc - 0.014);
      d.ext([0, y, zp + 0.014], [0, 0, 1], 0.034, lobed(rc * 0.9, feet.map(t => ({ t, w: 0.012, pg: [[H.bc - 0.014, -0.006], [H.bc - 0.014, 0.006]] })), 12), 'alu', { s2: [kr, kr] });
      neck(y, zp + 0.016, 1, 0.034, 0, a * 1.18);
      if (vent) relief(y, zp + 0.016, 1);
      // The arrester's rating plate, on a flat of the casting facing along the phases
      const b = R0 + 0.012;
      d.box(0, y - b + 0.012, zp + 0.002, 0.092, 0.024, 0.05, 'alu');
      placard(g, [0, y - b - 0.001, zp + 0.027], [0, -1, 0], 0.08, 0.042, 'np');
    }

    // The two flanges of a joint, face to face, each on its unit's neck. z is the top of the joint
    function between(y, z) {
      const m = z - joint / 2, t = Math.min(0.015, joint * 0.24);
      for (const s of [-1, 1]) neck(y, m, s, joint / 2, t * 0.5);
      for (const s of [-1, 1]) plate(d, [0, y, m + (s > 0 ? 0.001 : -t)], [0, 0, 1], rim, t - 0.001, 'alu');
      const c = corners.map(v => on(Bf, v));
      for (const s of [-1, 1]) bolts(g, c.map(([dx, dy]) => [dx, y + dy, m + s * t]), [0, 0, s], qb);
      if (vent) { relief(y, m + t, 1); relief(y, m - t, -1); }
      // Every unit carries its own plate
      d.box(0, y - a - 0.001, m + t + 0.003, 0.05, 0.004, Math.max(0.01, joint / 2 - t - 0.006 + cup * 0.5), 'steelw');
    }

    /* A porcelain unit's pressure relief: a hood on its end flange, on the side away from the bay's
       other plant (-x), opening along the housing (dir +1 up, -1 down). The red tab in its mouth
       is thrown out when the arrester has vented */
    function relief(y, z, dir) {
      const [reach, deep, w] = vent, L = Math.min(deep, uh * 0.2), x0 = a * 0.9, t = 0.007;
      const box = (a, b, h, c) => [[-b + c, -h], [-a, -h], [-a, h], [-b + c, h], [-b, h - c], [-b, -h + c]];
      d.ext([0, y, z], [0, 0, dir], L, box(x0, reach, w / 2, w * 0.16), 'alu', { u: [1, 0, 0], holes: [box(x0 + t, reach - t, w / 2 - t, w * 0.13)] });
      d.box(-(a + reach) / 2, y, z + dir * L * 0.82 - 0.002, (reach - a) * 0.6, w * 0.6, 0.004, 'indC');
    }

    /* The top casting under its bolted cover, the 30 mm stud, and a clamp on it carrying the
       drilled pad the conductor's palm bolts to */
    function head(y, z) {
      only2d(g.cyl(0, y, z, Rf * 0.8, 0.07, 'alu', Rf * 0.5));
      only2d(g.cyl(0, y, z + 0.07, 0.03, 0.12, 'alu'));
      only2d(g.box(-0.06, y, z + 0.155, 0.16, 0.12, 0.03, 'alu'));
      const t = Math.min(0.015, joint * 0.3), zc = z + 0.013;
      neck(y, z, -1, joint, t * 0.5);
      plate(d, [0, y, z - t], [0, 0, 1], rim, t - 0.001, 'alu');
      plate(d, [0, y, z], [0, 0, 1], rim, 0.013, 'alu');
      bolts(g, corners.map(v => on(Bf, v)).map(([dx, dy]) => [dx, y + dy, zc + (ring ? 0.008 : 0)]), [0, 0, 1], qb);
      if (vent) relief(y, z, -1);
      const b = Math.min(0.042, a * 0.75);
      d.rev([0, y, z + 0.01], [0, 0, 1], rounded([[0, b * 1.25], [0.02, b, 0.01], [0.055, b * 0.86, 0.008], [0.055, 0.015], [0.136, 0.015], [0.136, 0]], 3), 'alu', 16);
      d.ext([0, y, z + 0.092], [0, 0, 1], 0.052, lobed(0.031, [squareEar(0, 0.066, 0.036)], 14), 'alu');
      bolts(g, [0.106, 0.13].map(v => [0.051, y - 0.018, z + v]), [0, -1, 0], 0.0095);
      bolts(g, palm(d, [0.034, y, z + 0.159], [-1, 0, 0], [0, 0, 1], 0.175, 0.1, 0.022, 'alu', { p: 0.045, r: 0.007, back: 0.07 }), [0, 0, 1], 0.012);
    }

    // A bent flat strap at angle v, from x0 out from the axis at z0 to x1 at z1, its two ends level
    // for their bolts. Lies on z0 and z1
    function strap(y, v, x0, z0, x1, z1, w) {
      const ca = Math.cos(v), sa = Math.sin(v), t = 0.008, h = z1 - z0, e = Math.sign(h);
      d.ext([-sa * w / 2, y + ca * w / 2, z0 + t / 2], [sa, -ca, 0], w, strip([[x0 - 0.022, 0], [x0 + 0.03, 0], [x0 + 0.044, e * 0.012], [x1 - 0.045, h - e * 0.014], [x1 - 0.028, h], [x1 + 0.026, h]], t), 'alu', { u: [ca, sa, 0] });
      bolts(g, [[ca * x1, y + sa * x1, z1 + t]], [0, 0, 1], 0.01);
    }

    /* The grading ring: a tube on bent flat straps held by the cover's bolts, a second ring over it
       on the longest housings. Gives back its lowest point */
    function grading(y, z) {
      const zr = z - hang, two = P.h >= RING_TWO, up2 = Math.min(0.18, hang * 0.4), top = two ? zr + up2 : zr;
      g.ring(0, y, zr, Rg, rr);
      if (two) g.ring(0, y, zr + up2, Rg, rr);
      for (const v of corners) {
        const [ca, sa] = on(1, v), at = (x, h) => [ca * x, y + sa * x, h];
        only2d(g.cylAx(at(Rf, z - 0.02), at(Rg, zr), 0.017, 'alu'));
        strap(y, v, Bf, z + 0.013, Rg, top + rr, 0.05);
        if (two) d.cylAx(at(Rg, zr), at(Rg, zr + up2), 0.016, 'alu');
      }
      return Math.min(z, zr - rr);
    }

    // The corona ring over the terminal, on straps up from the cover between the others
    function corona(y, z) {
      const R = 0.35, zr = z + 0.46;
      g.ring(0, y, zr, R, 0.024);
      const at = [Math.PI / 2, Math.PI * 3 / 2].flatMap(v => [v - 0.32, v + 0.32]), x0 = Rf * 0.72;
      for (const v of at) {
        strap(y, v, x0, z + 0.013, R, zr + 0.024, 0.03);
        only2d(g.cylAx([x0 * Math.cos(v), y + x0 * Math.sin(v), z], [R * Math.cos(v), y + R * Math.sin(v), zr], 0.012, 'alu'));
      }
      bolts(g, at.map(v => [x0 * Math.cos(v), y + x0 * Math.sin(v), z + 0.021]), [0, 0, 1], 0.009);
    }

    /* The way to earth: the terminal on the bottom casting, the insulated lead on its stand-offs,
       the counter, and the copper down to the grid */
    function earth(y) {
      const zp = z0 + 0.14, xt = Rb + 0.012, ztab = zp + 0.026;
      bolts(g, palm(d, [a * 0.8, y, zp + 0.012], [1, 0, 0], [0, 0, 1], xt + 0.024 - a * 0.8, 0.044, 0.012, 'steelw', { ny: 1, p: 0.045, back: H.bc - a * 0.8 - 0.02 }).slice(0, 1).map(p => [p[0], p[1], ztab]), [0, 0, 1], 0.011);
      plate(d, [xt - 0.006, y, zp + 0.018], [0, 0, 1], lug(-0.001, 0.032), 0.007, 'brass');
      d.cylAx([xt - 0.012, y, ztab], [xt + 0.045, y, ztab], 0.012, 'brass');
      if (!indiv) {
        // The counter's own post, from a footing up to the support beam
        pad(g, px, y, 0.4);
        g.box(px, y, 0.15, 0.06, 0.06, z0 - bd - 0.15, 'steel');
        g.box(px / 2, y, z0 - bd - 0.06, px + 0.04, 0.06, 0.06, 'steel');
        d.box(px, y, 0.15, 0.18, 0.18, 0.012, 'steel');
        bolts(g, [-1, 1].flatMap(a => [-1, 1].map(b => [px + a * 0.065, y + b * 0.065, 0.162])), [0, 0, 1], 0.012);
      }
      counter(y);
      // The insulated lead, clamped to stand-off insulators on the steel every metre or so
      const zt = zk + 0.13, zTop = z0 - 0.12;
      g.tube(roundedRun([[xt + 0.02, y, ztab], [xc, y, ztab], [xc, y, zt]], 0.06), 0.011, 'cable');
      const nS = Math.max(1, Math.round((zTop - zt) / 0.9));
      for (let i = 0; i < nS; i++) {
        const zs = zt + (zTop - zt) * (i + 0.5) / nS, xs = wall(zs);
        d.insAx([xs, y, zs], [xc - 0.014, y, zs], 0.02, 0.012, 'porc');
        d.box(xc, y, zs - 0.015, 0.034, 0.03, 0.03, 'galv');
      }
      // From the counter's earth terminal, bare copper bonded to the support, then clipped down it
      // and over its footing to the grid. On a pedestal it runs beside the pedestal's own earth strap
      const yd = indiv ? y + 0.05 : y, xw = z => Math.sqrt(Math.max(0, wall(z) ** 2 - (indiv ? 0.0025 : 0))) + 0.012, xo = indiv ? Math.max(0.4, legR(z0) + 0.255) : px + 0.23, zg = indiv ? PLINTH : 0.15, z1 = Math.max(zk - 0.3, zg + 0.15);
      g.tube(roundedRun([[xc, y, zk - 0.07], [xc, y, zk - 0.16], [xw(z1), yd, z1], [xw(zg + 0.12), yd, zg + 0.12], [xo, yd, zg + 0.02], [xo, yd, -0.4]], 0.05), 0.009, 'cu').earthTail = true;
      for (const z of z1 - zg > 0.5 ? [z1 - 0.03, (z1 + zg) / 2 + 0.05] : [z1 - 0.015]) d.box(xw(z), yd, z - 0.012, 0.024, 0.05, 0.024, 'brass');
    }

    /* The surge counter: a die cast case on a bracket, 150 mm wide, the line terminal through a
       bushing in its top and the earth terminal under it. Its face has the count of discharges in a
       window and the leakage current on a scale, green, orange from 2 mA and red from 10 mA */
    function counter(y) {
      const xb = wall(zk - 0.06), zb = zk - 0.05, x1 = xc + 0.055, F = face(g, [x1, y, zk], [1, 0, 0]);
      g.box(xc, y, zb, 0.11, 0.15, 0.1, 'paint');
      d.box(xc, y, zb + 0.1, 0.122, 0.162, 0.005, 'cab');
      only2d(g.box((xb + x1 - 0.02) / 2, y, zb - 0.01, x1 - 0.02 - xb, 0.05, 0.01, 'steel'));
      d.ext([xb, y + 0.025, zb - 0.003], [0, -1, 0], 0.05, strip([[0.003, -0.1], [0.003, 0], [x1 - 0.02 - xb, 0]], 0.006), 'galv', { u: [1, 0, 0] });
      bolts(g, [-0.03, -0.08].map(v => [xb + 0.006, y, zb + v]), [1, 0, 0], 0.01);
      F.panel(0, -0.042, 0.134, 0.084, 0, 0.004, 'steelw');
      F.panel(-0.036, -0.002, 0.048, 0.018, 0.004, 0.002, 'sign');
      for (let i = -2; i <= 2; i++) F.panel(-0.036 + i * 0.0088, 0.001, 0.0062, 0.012, 0.006, 0.0006, 'rubber');
      const u = 0.031, w = -0.014, C = F.at(u, w, 0), arc = (a, b, r0, r1) => { const p = (q, t) => [q * Math.sin(t), q * Math.cos(t)], N = 5, T = i => a + (b - a) * i / N, I = [0, 1, 2, 3, 4, 5]; return [...I.map(i => p(r1, T(i))), ...I.map(i => p(r0, T(i))).reverse()].reverse(); };
      d.cylAx(F.at(u, w + 0.012, 0.003), F.at(u, w + 0.012, 0.0065), 0.031, 'sign');
      for (const [a, b, m] of [[-0.95, -0.1, 'indO'], [-0.1, 0.5, 'warn'], [0.5, 0.95, 'indC']]) plate(d, [C[0] + 0.0065, C[1], C[2]], [1, 0, 0], arc(a, b, 0.027, 0.035), 0.0008, m);
      const tip = -0.62;   // well inside the green, as a sound arrester reads
      d.cylAx(F.at(u, w, 0.009), F.at(u + 0.031 * Math.sin(tip), w + 0.031 * Math.cos(tip), 0.009), 0.0011, 'rubber');
      d.cylAx(F.at(u, w, 0.006), F.at(u, w, 0.0105), 0.005, 'steelw');
      g.ins(xc, y, zb + 0.105, 0.055, 0.023, 0.014, 'porc');
      d.cyl(xc, y, zb + 0.158, 0.009, 0.026, 'brass');
      d.cyl(xc, y, zb - 0.035, 0.009, 0.036, 'brass');
    }
  },
});
