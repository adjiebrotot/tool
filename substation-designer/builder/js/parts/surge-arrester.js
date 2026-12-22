/* Surge arrester (sa): one component of the library, in a file of its own (library.js gathers them).
   What it shares with the other arresters, line traps, post insulators and sealing ends is in line.js.

   A station-class metal-oxide arrester as the makers build it (Hitachi Energy PEXLIM and EXLIM,
   Siemens Energy 3EL and 3EP, GE Vernova Tranquell, Tridelta, Toshiba): a column of zinc oxide
   blocks in one or more housings stacked flange to flange, each unit no longer than about 1.3 m
   (Siemens 3EL2 M 1.24 m, 3EL3 M 1.28 m). The bottom flange stands on an insulating base (three
   cast epoxy insulators on a 240 mm bolt circle, PEXLIM Q), so the current to earth leaves by the
   earth terminal on that flange and goes down an insulated lead, held off the steel on stand-off
   insulators, through the surge counter (discharge counter and leakage current meter, EXCOUNT
   or 3EX5 type) to the earth grid. A long housing needs a grading ring at the top to even the
   voltage along it: none up to about 2 m of housing, then the Siemens 3EL ring diameters, 0.6 m
   at 2.3 m, 0.8 m at 2.5 to 2.8 m, 1.0 m at 3.2 to 3.7 m, 1.2 m at 3.85 m, 1.5 m at 4.4 m, hung
   below the top flange on three arms. A porcelain unit carries a pressure relief vent at each
   end, the two pointing at each other on one side, so an internal arc is blown outside the
   housing; a silicone housing moulded straight onto the blocks needs none (the arc burns
   through it). */

import { Detail, dial, bolt, placard } from './detail.js';
import { def, SUPH, r2, interp, legR, PLINTH, SUPPORT, Geo, support, pad } from './common.js';
import { saUr, SA_H, base, tri, flange, tpad } from './line.js';

// Grading ring diameter by housing height (m), from the Siemens 3EL2 and 3EL3 tables
const RING_D = [[2.1, 0.6], [2.3, 0.6], [2.5, 0.8], [2.85, 0.8], [3.2, 1.0], [3.72, 1.0], [3.85, 1.2], [4.4, 1.5], [6, 1.8]];
const RING_FROM = 2.1;   // a shorter housing has no ring
const UNIT_MAX = 1.3;    // the longest unit the makers stack

def({
  type: 'sa', name: 'Surge arrester', short: 'Surge arrester', group: 'protect', desig: 'F1', role: 'shunt', kind: 'bay',
  params: [SUPH,
    { k: 'Ur', label: 'Rated voltage Ur', unit: 'kV', min: 10, max: 700, step: 1, def: c => saUr(c), tip: 'About 0.8 Um with a solidly earthed neutral. Earthed through a resistor or reactor, at least 0.97 Um if faults clear within 10 s, 1.24 Um if slower.' },
    { k: 'cls', label: 'Class', opts: [['SL', 'Station, SL'], ['SM', 'Station, SM'], ['SH', 'Station, SH']], def: c => c.Um <= 72.5 ? 'SL' : c.Um <= 245 ? 'SM' : 'SH', tip: 'IEC 60099-4 station class, by thermal energy and charge transfer: SL low, SM medium (10 kA), SH high (20 kA, for long lines, cable ends, high Um).' },
    { k: 'h', label: 'Arrester height', unit: 'm', min: 0.3, max: 9, step: 0.05, def: (c, P) => r2(interp(SA_H, c.Um)[0] * (P.Ur || saUr(c)) / saUr(c)), tip: 'Housing height. Grows with the rated voltage Ur the arrester is chosen for. From about 2.1 m it carries a grading ring, sized by this height.' },
    { k: 'units', label: 'Stacked units', min: 1, max: 6, step: 1, def: (c, P) => Math.max(1, Math.ceil(P.h / UNIT_MAX)), tip: 'Metal-oxide units stack in series, each about 1.3 m at most, flanged end to end.' },
    { k: 'support', label: SUPPORT.label, opts: SUPPORT.opts, def: c => c.Um <= 170 ? 'common' : 'individual' },
    { k: 'mat', label: 'Housing', opts: [['poly', 'Composite (silicone)'], ['porc', 'Porcelain']], def: () => 'poly' }],
  len: () => 1.0,
  build(P, ctx) {
    const g = new Geo(), d = new Detail(g), c = ctx.c, z0 = P.supH, term = [], n = Math.max(1, Math.round(P.units));
    const indiv = P.support === 'individual';
    support(g, ctx, P, [0], z0);
    // Housing: a composite one is slimmer than porcelain (shed radius r, core rc). Rf is the end
    // flange, Rb the bottom flange, which reaches over the base insulators' bolt circle.
    const porc = P.mat === 'porc', uh = P.h / n, kp = porc ? 1.3 : 1, r = (0.075 + 0.00013 * c.Um) * kp, rc = r * 0.55, Rf = r * 0.85;
    const Rb = Math.max(Rf * 1.25, 0.155), BC = 0.12;
    // A porcelain unit ends in taller cemented caps than a moulded silicone one
    const joint = Math.min(porc ? 0.09 : 0.06, uh * 0.25);
    // The surge counter at eye height (its bottom at zc, 1.5 m at most), on a bracket off the
    // support, its face out along the bay (+x) where it can be read from the ground
    const zc = Math.min(1.5, z0 - 0.6), xc = indiv ? Math.max(0.3, legR(z0) + 0.06) : 0.3, bd = z0 > 4 ? 0.35 : 0.25, Rk = 0.075, zk = zc + Rk + 0.03;
    // What the counter and its lead are held off: the pedestal (individual) or a post of its own
    const px = indiv ? 0 : xc - 0.14, face = z => indiv ? legR(z0) * (1 - 0.18 * Math.max(0, z - PLINTH) / z0) : px + 0.03;
    // The grading ring, by the housing height
    const ring = P.h >= RING_FROM, D = ring ? interp(RING_D, P.h)[0] : 0, Rg = D / 2, rr = 0.012 + 0.028 * D;
    const hang = 0.1 + 0.12 * P.h;
    ctx.ph.forEach((y, k) => {
      // Insulating base: the arrester stands off on three cast epoxy insulators, bolted on a
      // 240 mm circle, so that its current to earth passes through the counter, not the structure
      base(g, y, z0, 0.42);
      for (const [dx, dy] of tri(BC)) {
        g.ins(dx, y + dy, z0 + 0.04, 0.1, 0.042, 0.03, 'poly');
        bolt(g, [dx, y + dy, z0 + 0.19], [0, 0, 1], 0.012);
      }
      // Bottom flange (cast aluminium) on the three insulators
      g.cyl(0, y, z0 + 0.14, Rb, 0.05, 'alu');
      d.cyl(0, y, z0 + 0.138, Rb + 0.004, 0.012, 'steelw');
      const zb = z0 + 0.19;
      let z = zb;
      for (let i = 0; i < n; i++) {
        g.ins(0, y, z, uh - joint, r, rc, P.mat);
        // Each unit ends in a cast flange; the joint between units is bolted
        flange(g, y, z + uh - joint, Rf, 'alu', joint);
        if (porc) {
          // Pressure relief: a vent at each end of the unit, out on the side away from the bay's
          // other phases (-x), the two spouts turned towards each other along the housing
          vent(d, y, z + 0.025, Rf, r, 1);
          vent(d, y, z + uh - joint / 2, Rf, r, -1);
        }
        z += uh;
      }
      // Top cap, the terminal stem and its flat pad (towards the busbar)
      g.cyl(0, y, z, Rf * 0.8, 0.07, 'alu', Rf * 0.5);
      g.cyl(0, y, z + 0.07, 0.03, 0.12, 'alu');
      tpad(g, -0.06, y, z + 0.17);
      let low = z;
      if (ring) {
        // Grading ring hung under the top flange: a cast clamp collar round the flange and three
        // tubular arms sloping out and down to the ring
        const zr = z - hang, zt = z - joint;
        d.cyl(0, y, zt - 0.05, Rf + 0.02, 0.05, 'alu');
        g.ring(0, y, zr, Rg, rr);
        for (const a of [Math.PI / 2, Math.PI / 2 + 2.094, Math.PI / 2 + 4.189]) {
          const ca = Math.cos(a), sa = Math.sin(a);
          g.cylAx([ca * (Rf + 0.02), y + sa * (Rf + 0.02), zt - 0.025], [ca * (Rg - rr * 0.6), y + sa * (Rg - rr * 0.6), zr + rr * 0.3], 0.017, 'alu');
          d.sph(ca * (Rg - rr * 0.6), y + sa * (Rg - rr * 0.6), zr, rr * 1.15, 'alu');
        }
        low = Math.min(low, zr - rr);
        // A very long housing (over 4.5 m, 765 kV class) carries a second, smaller ring at the
        // joint under the top unit
        if (P.h > 4.5 && n >= 3) {
          const zj = z - uh - joint / 2, zr2 = zj - 0.25, R2 = Rg * 0.6;
          g.ring(0, y, zr2, R2, rr * 0.8);
          for (const a of [Math.PI / 6, Math.PI / 6 + 2.094, Math.PI / 6 + 4.189])
            g.cylAx([Math.cos(a) * (Rf + 0.01), y + Math.sin(a) * (Rf + 0.01), zj], [Math.cos(a) * R2, y + Math.sin(a) * R2, zr2], 0.014, 'alu');
          low = Math.min(low, zr2 - rr * 0.8);
        }
      }
      // Rating plate on the bottom flange, facing out along the bay, turned clear of the earth flag
      placard(g, [(Rb + 0.003) * Math.SQRT1_2, y - (Rb + 0.003) * Math.SQRT1_2, z0 + 0.165], [Math.SQRT1_2, -Math.SQRT1_2, 0], 0.08, 0.045, 'np');
      // Earth terminal: a stainless flag off the bottom flange towards the counter
      const xf = Rb + 0.045;
      d.box(Rb + 0.03, y, z0 + 0.15, 0.08, 0.05, 0.012, 'steel');
      bolt(g, [xf, y, z0 + 0.162], [0, 0, 1], 0.01);
      // The counter: a round weatherproof housing with the discharge count in a window and the
      // leakage current meter (mA) above it, an insulated line terminal on top and the earth
      // terminal under it
      if (!indiv) {
        // Its own post, from a footing up to the support beam
        pad(g, px, y, 0.4);
        g.box(px, y, 0.15, 0.06, 0.06, z0 - bd - 0.15, 'steel');
        g.box(px / 2, y, z0 - bd - 0.06, px + 0.04, 0.06, 0.06, 'steel');
      }
      const xb = face(zk);
      g.box((xb + xc - 0.04) / 2, y, zk - 0.025, xc - 0.04 - xb, 0.05, 0.05, 'steel');
      g.cylAx([xc - 0.045, y, zk], [xc + 0.045, y, zk], Rk, 'paint');
      d.cylAx([xc + 0.045, y, zk], [xc + 0.052, y, zk], Rk * 0.88, 'steelw');
      dial(g, [xc + 0.053, y, zk + 0.022], [1, 0, 0], 0.036);
      d.box(xc + 0.054, y, zk - 0.048, 0.004, 0.07, 0.024, 'steelw');
      d.box(xc + 0.057, y, zk - 0.044, 0.003, 0.058, 0.016, 'sign');
      g.ins(xc, y, zk + Rk - 0.01, 0.05, 0.02, 0.013, 'poly');
      d.cyl(xc, y, zk + Rk + 0.04, 0.008, 0.03, 'brass');
      d.cyl(xc, y, zk - Rk - 0.03, 0.009, 0.04, 'brass');
      // The insulated lead from the earth flag down to the counter's top terminal, clamped to
      // stand-off insulators on the steel every metre or so
      const zt = zk + Rk + 0.06, zTop = z0 - 0.12;
      g.tube([[xf, y, z0 + 0.15], [xc, y, z0 + 0.06], [xc, y, zt]], 0.011, 'cable');
      const nS = Math.max(1, Math.round((zTop - zt) / 0.9));
      for (let i = 0; i < nS; i++) {
        const zs = zt + (zTop - zt) * (i + 0.5) / nS, xs = face(zs);
        d.insAx([xs, y, zs], [xc - 0.016, y, zs], 0.018, 0.011, 'poly');
        d.box(xc, y, zs - 0.02, 0.036, 0.03, 0.04, 'galv');
      }
      // From the counter's earth terminal, bare copper to the grid
      g.tube([[xc, y, zk - Rk - 0.03], [xc, y, 0.15], [xc + 0.1, y, 0], [xc + 0.1, y, -0.4]], 0.012, 'cu').earthTail = true;
      term.push({ t: [0, y, z + 0.17] });
      ctx.live.push({ k, lowZ: low, insBase: zb, halfW: ring ? Rg + rr : r });
    });
    return { prims: g.p, term };
  },
});

// A porcelain unit's pressure relief vent on its end flange at height z: a short duct out of the
// flange on the -x side, past the sheds (radius r), and a spout turned along the housing (dir +1
// up, -1 down)
function vent(d, y, z, Rf, r, dir) {
  const x1 = -Math.max(Rf + 0.055, r + 0.035);
  d.cylAx([-Rf * 0.9, y, z], [x1, y, z], 0.026, 'alu');
  d.cylAx([x1, y, z - dir * 0.02], [x1, y, z + dir * 0.06], 0.03, 'alu');
}
