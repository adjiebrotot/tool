/* Cable sealing end (cse): one component of the library, in a file of its own (library.js gathers them).
   What it shares with the other arresters, line traps, post insulators and sealing ends is in line.js. */

import { roundedRun } from '../geo.js';
import { Detail, hatch, bolt, boltCircle, stays, placard } from './detail.js';
import { def, SUPH, r2, SUPPORT, MAT, Geo, insR, clearanceN, support, pad, riser, interp } from './common.js';
import { cableText } from './line.js';

def({
  type: 'cse', name: 'Cable sealing end', short: 'Cable sealing end', group: 'line', desig: 'X1', role: 'end', kind: 'bay',
  params: [SUPH, { k: 'insH', label: 'Termination height', unit: 'm', min: 0.3, max: 8, step: 0.05, def: c => r2(c.ins * 1.25) },
    { k: 'cable', label: 'Cable', text: true, def: c => cableText(c), tip: 'Cable per phase: number and conductor size, e.g. 1 × 1000 mm² Cu XLPE. Sets the cable drawn.' },
    { k: 'support', label: SUPPORT.label, opts: SUPPORT.opts, def: c => c.Um <= 170 ? 'common' : 'individual' },
    { k: 'guard', label: 'Anti-climb guard', opts: [['no', 'None'], ['mesh', 'Mesh guard round the structure']], def: () => 'no', tip: 'A mesh screen round the foot of the support, so no one climbs to the live terminations.' },
    { k: 'deck', label: 'Platform', opts: [['dead', 'Worked from with the circuit dead'], ['live', 'Reached while live']], def: () => 'dead', tip: '', tipOpts: {
      dead: 'it sits 1.3 m under the terminations, its ladder behind a locked gate opened under a permit.',
      live: 'it drops so the insulation base stays 2.25 m up and the live parts H above it (IEC 61936-1 7.2.4).' } },
    MAT],
  len: () => 1.8,
  build(P, ctx) {
    const g = new Geo(), c = ctx.c, z0 = P.supH, ri = insR(P.insH), term = [], ph = ctx.ph;
    const yLo = Math.min(...ph), yHi = Math.max(...ph);
    // The structure: legs and beams carrying a working platform a jointer stands on, about
    // 1.3 m under the base plates of the terminations, used with the circuit dead. If it is to
    // be reached live, it drops until the insulation base is 2.25 m and the live parts H over it.
    const N = clearanceN(c.Um, c.LI, c.SI, c.clr).pe, H = Math.max(N + 2250, 2500) / 1000;
    const zp = P.deck === 'live' ? Math.max(0.6, Math.min(z0 - 2.25, z0 + P.insH - H)) : Math.max(0.6, z0 - 1.3), hx = 0.8;
    support(g, ctx, P, [-0.55, 0.55], zp);
    // A common platform over a wide phase spacing gets a leg pair under each phase too
    if (P.support !== 'individual' && yHi - yLo > 5) for (const y of ph.slice(1, -1)) for (const x of [-0.55, 0.55]) { pad(g, x, y); g.cyl(x, y, 0.15, 0.09, zp - 0.4, 'steel'); }
    const strips = P.support === 'individual' ? ph.map(y => [y - 0.6, y + 0.6]) : [[yLo - 0.75, yHi + 0.75]];
    for (const [ya, yb] of strips) {
      g.box(0, (ya + yb) / 2, zp, 2 * hx, yb - ya, 0.04, 'steelw');
      // Handrail on the outer edge and the ends; the bay side stays open to the terminations
      g.box(hx, (ya + yb) / 2, zp + 1.0, 0.05, yb - ya, 0.05, 'steel');
      g.box(hx, (ya + yb) / 2, zp + 0.5, 0.03, yb - ya, 0.03, 'steel');
      for (const yy of [ya, yb]) {
        g.box(0, yy, zp + 1.0, 2 * hx, 0.05, 0.05, 'steel');
        for (const xx of [-hx, hx]) g.box(xx, yy, zp, 0.05, 0.05, 1.0, 'steel');
      }
    }
    // The ladder up to the platform at its end, a locked gate at its head when it is worked dead
    const yl = (P.support === 'individual' ? ph[0] - 0.6 : yLo - 0.75) - 0.25;
    for (const xx of [-0.22, 0.22]) g.box(xx, yl, 0, 0.05, 0.05, zp + 1.0, 'steel');
    for (let z = 0.3; z < zp; z += 0.3) g.box(0, yl, z, 0.44, 0.03, 0.03, 'steel');
    if (P.deck !== 'live') { g.box(0, yl + 0.05, zp + 0.05, 0.44, 0.03, 0.9, 'fence'); g.box(0.15, yl + 0.02, zp + 0.55, 0.12, 0.04, 0.1, 'warn'); }
    // Sheath link box at the foot of the structure, on a short stand
    const lb = [hx + 0.35, (yLo + yHi) / 2];
    pad(g, lb[0], lb[1], 0.5);
    g.box(lb[0], lb[1], 0.15, 0.08, 0.08, 0.35, 'steel');
    g.box(lb[0], lb[1], 0.5, 0.3, 0.6, 0.45, 'cab');
    // Mesh guard on the four sides, below the live terminations
    hatch(g, [lb[0] + 0.15, lb[1], 0.52], [1, 0, 0], 0.56, 0.4);
    const d = new Detail(g);
    for (const [ya, yb] of strips) {
      // Toe boards, intermediate rail standards and bearing bars.
      d.box(hx, (ya + yb) / 2, zp + 0.04, 0.015, yb - ya, 0.13, 'galv');
      for (let y = ya + 1.3; y < yb - 0.15; y += 1.3) d.box(hx, y, zp, 0.042, 0.042, 1, 'steel');
      for (let x = -hx + 0.03; x < hx; x += 0.052) d.box(x, (ya + yb) / 2, zp + 0.04, 0.009, yb - ya, 0.009, 'galv');
    }
    if (P.guard === 'mesh') {
      const gh = Math.min(2.4, z0 - 0.3), xa = -(hx + 0.4), xb = lb[0] + 0.55, ya = yLo - 1.1, yb = yHi + 1.1;
      g.box((xa + xb) / 2, ya, 0, xb - xa, 0.03, gh, 'fence');
      g.box((xa + xb) / 2, yb, 0, xb - xa, 0.03, gh, 'fence');
      g.box(xa, (ya + yb) / 2, 0, 0.03, yb - ya, gh, 'fence');
      g.box(xb, (ya + yb) / 2, 0, 0.03, yb - ya, gh, 'fence');
    }
    const Rf = ri.rc * 1.9, m = /(\d+)\s*[×x]\s*(\d+)/.exec(P.cable || ''), area = m ? +m[2] : 1000;
    // XLPE copper cable outside diameter: about 120 mm for 1000 mm² at 400 kV, 138 mm for 2500 mm²
    const rCab = Math.max(0.025, (70 + 0.12 * c.Um + 0.012 * (area - 1000)) / 2000);
    /* Two kinds of termination. Up to 52 kV a composite one is slip-on (or cold shrink): silicone
       sheds moulded onto the cable itself, a crimped lug at the top and the screen earthed under
       it. Otherwise it is fluid filled: a hollow porcelain or composite insulator over a stress
       cone at its base, the insulator's base plate standing off the steel on four small insulators
       so the sheath is bonded only through the link box (Südkabel, Prysmian, NKT, Pfisterer). The
       base plate and the spacing of the stand-offs grow with Um: 420 mm and 345 mm to 170 kV,
       600 and 500 mm at 245 to 300 kV, 700 and 600 mm from 362 kV. */
    const slip = c.Um <= 52 && P.mat === 'poly';
    const [BP, SO, soH] = interp([[36, 0.34, 0.26, 0.11], [170, 0.42, 0.345, 0.13], [245, 0.6, 0.5, 0.15], [300, 0.6, 0.5, 0.15], [362, 0.7, 0.6, 0.17]], c.Um);
    const soR = Math.max(0.04, (BP - SO) * 0.55), MP = Math.max(0.5, BP + 0.1);
    const zPl = slip ? z0 - 0.15 : z0 - 0.09 - soH;            // top of the mounting plate
    // The entrance body (end bell) under the base plate, the sealing sleeve below it onto the sheath
    const rb = Math.max(0.06, rCab * 1.35), LB = Math.max(0.26, 0.22 + 0.0006 * c.Um), LS = 0.25 + 0.0003 * c.Um;
    const zE = slip ? z0 - 0.07 : z0 - 0.09 - LB - LS;          // the lowest part of the termination
    const zb = slip ? z0 - 0.04 : zPl - 0.1;                    // screen (bonding) terminal
    const rs = slip ? 0.022 : c.Um <= 170 ? 0.03 : c.Um <= 300 ? 0.038 : 0.045;   // conductor stalk
    const xl = MP / 2 + 0.04, xr = lb[0] - 0.08, zg = -0.35;    // bonding lead: down at xl, buried at zg
    ph.forEach((y, k) => {
      // A stool from the platform to the mounting plate
      g.box(0, y, zp + 0.04, MP, MP, 0.04, 'steel');
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) g.box(sx * (MP / 2 - 0.04), y + sy * (MP / 2 - 0.04), zp + 0.08, 0.06, 0.06, Math.max(0.02, zPl - 0.04 - zp - 0.08), 'steel');
      g.box(0, y, zPl - 0.04, MP, MP, 0.04, 'steel');
      const zt = z0 + P.insH;
      if (slip) {
        // Cable cleat on the plate, the stress control tube, the shed body and its sealing cap
        g.cyl(0, y, zPl, rCab * 1.3, 0.08, 'alu');
        boltCircle(g, [0, y, zPl + 0.08], rCab * 1.15, 2, [0, 0, 1], 0.008);
        g.cyl(0, y, z0 - 0.07, rCab * 1.12, 0.12, 'poly');
        g.ins(0, y, z0 + 0.05, P.insH - 0.17, rCab + 0.045, rCab * 1.12, 'poly').bare = true;
        g.cyl(0, y, zt - 0.12, rCab * 1.12, 0.1, 'poly', rCab * 0.75);
        // The crimped lug: its barrel on the conductor, its palm standing up to the line clamp
        g.cyl(0, y, zt - 0.03, rCab * 0.6, 0.1, 'alu', rs);
        g.cyl(0, y, zt + 0.07, rs, 0.22, 'alu');
        // Constant force spring and braid on the screen, under the sheds
        new Detail(g).cyl(0, y, zb - 0.015, rCab * 1.05, 0.03, 'cu');
      } else {
        // The square base plate on its stand-offs, bolted through to the mounting plate
        for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
          g.ins(sx * SO / 2, y + sy * SO / 2, zPl, soH, soR, soR * 0.55, 'poly');
          bolt(g, [sx * SO / 2, y + sy * SO / 2, z0 - 0.06]);
        }
        g.box(0, y, z0 - 0.09, BP, BP, 0.03, 'alu');
        // The insulator's bottom flange (stress cone inside, at its base, sealing it), its filling plug
        g.cyl(0, y, z0 - 0.06, Rf * 1.15, 0.06, 'alu');
        boltCircle(g, [0, y, z0], Rf * 1.04, 6, [0, 0, 1], 0.009);
        new Detail(g).cylAx([0, y - Rf * 1.15 + 0.005, z0 - 0.03], [0, y - Rf * 1.15 - 0.022, z0 - 0.03], 0.014, 'brass').hex = true;
        // Entrance body, its screen terminal and the sleeve sealing it to the cable sheath
        g.cyl(0, y, z0 - 0.09 - LB, rb, LB, 'alu', rb * 1.25);
        g.cyl(0, y, zE, rCab * 1.08, LS + 0.03, 'rubber', rb * 0.98);
        g.cylAx([rb * 0.8, y, zb], [rb + 0.035, y, zb], 0.02, 'alu');
        bolt(g, [rb + 0.035, y, zb], [1, 0, 0], 0.01);
        g.ins(0, y, z0, P.insH, ri.r * 1.15, ri.rc * 1.6, P.mat);
        // Top fitting: the flange, the corona bell over the fluid's expansion space, the stalk
        g.cyl(0, y, zt, Rf, 0.04, 'alu');
        boltCircle(g, [0, y, zt + 0.04], Rf * 0.88, 6, [0, 0, 1], 0.009);
        g.cyl(0, y, zt + 0.04, Rf * 1.06, 0.08, 'alu', Rf * 0.6);
        new Detail(g).ring(0, y, zt + 0.045, Rf * 1.04, 0.016);
        g.cyl(0, y, zt + 0.12, rs, 0.17, 'alu');
        g.cyl(0, y, zt + 0.29, rs, 0.01, 'alu', rs * 0.8);
      }
      if (c.Um >= 245) stays(g, 0, y, zt + 0.08, zt - 0.15, 0.3 + 0.0004 * c.Um);
      if (c.Um >= 245) g.ring(0, y, zt - 0.15, 0.3 + 0.0004 * c.Um, 0.035 + 0.00004 * (c.Um - 245));
      // The line clamp on the stalk, turned to the bay conductor (towards the busbar, -x)
      const zs = zt + 0.2;
      g.box(0, y, zs - 0.04, rs * 2 + 0.05, rs * 2 + 0.05, 0.08, 'alu');
      g.box(-rs - 0.07, y, zs - 0.02, 0.1 + 0.02, 0.06, 0.04, 'alu');
      for (const sy of [-1, 1]) bolt(g, [0, y + sy * (rs + 0.025), zs], [0, sy, 0], 0.009);
      const t = [-0.25, y, zs];
      g.cylAx([-0.18, y, zs], t, 0.037, 'alu', 0.03);
      // The cable: down through the platform in cleats on its own channel, into the ground
      // below FGL and away under the yard; a duct mouth where it leaves the ground, a steel
      // guard over it to 2 m
      g.tube(roundedRun([[0, y, slip ? z0 + 0.1 : z0 - 0.1], [0, y, -1.2], [1.6, y, -1.2]], 0.85), rCab, 'cable');
      g.cyl(0, y, -0.3, rCab + 0.03, 0.36, 'duct', rCab * 1.6 + 0.03);
      g.box(0.16, y, 0, 0.08, 0.08, zp, 'steel');
      const gh = Math.min(2, zp - 0.15), gx = -rCab - 0.012, cx = 0.12 - rCab * 0.6;
      if (gh > 0.3) {
        g.box(gx, y, 0.06, 0.006, 2 * rCab + 0.07, gh - 0.06, 'galv');
        for (const sy of [-1, 1]) g.box((gx + 0.12) / 2, y + sy * (rCab + 0.035), 0.06, 0.12 - gx, 0.006, gh - 0.06, 'galv');
      }
      // Two-part cleats with rubber liners, bolted to the channel
      const dc = new Detail(g);
      const cleat = z => {
        g.box((0.12 + rCab * 0.6) / 2, y, z, cx, 0.16, 0.07, 'alu');
        dc.cyl(0, y, z + 0.005, rCab * 1.22, 0.06, 'alu');
        dc.cyl(0, y, z - 0.004, rCab * 1.06, 0.078, 'rubber');
        for (const sy of [-1, 1]) {
          dc.box(0, y + sy * (rCab * 1.22 + 0.018), z + 0.005, 0.05, 0.036, 0.06, 'alu');
          dc.cylAx([-0.03, y + sy * (rCab * 1.22 + 0.018), z + 0.035], [0.03, y + sy * (rCab * 1.22 + 0.018), z + 0.035], 0.008, 'galv').hex = true;
        }
      };
      for (let z = 0.5; z < zp - 0.1; z += 0.8) cleat(z);
      cleat(Math.max(zp + 0.1, Math.min(zp + 0.25, zE - 0.12)));
      // Bonding lead from the screen terminal down the structure, through a duct under the yard
      // and up into the bottom of the link box, whose sheath voltage limiters it is bonded through
      const port = lb[1] + (k - (ph.length - 1) / 2) * 0.38 / Math.max(1, ph.length - 1);
      const s0 = slip ? [rCab * 1.05, y, zb] : [rb + 0.035, y, zb];
      g.tube(roundedRun([s0, [xl, y, zb], [xl, y, zg], [xr, y, zg], [xr, (y + port) / 2, zg], [xr, port, zg], [xr, port, 0.52]], 0.08), 0.012, 'cu');
      g.cyl(xr, port, -0.05, 0.022, 0.5, 'galv');
      dc.cyl(xr, port, 0.45, 0.026, 0.05, 'brass').hex = true;
      for (let z = zg + 0.6; z < zb - 0.2; z += 0.9) dc.box(xl, y, z, 0.035, 0.05, 0.04, 'galv');
      term.push({ t, a: t, b: t });
      ctx.live.push({ k, lowZ: zt, insBase: z0, halfW: Math.max(ri.r * 1.2, c.Um >= 245 ? 0.34 + 0.0004 * c.Um : 0) });
    });
    // The link box's earth conductor up from the grid, its danger notice
    riser(g, lb[0] + 0.05, lb[1] + 0.06, 0.48);
    placard(g, [lb[0] + 0.18, lb[1] - 0.13, 0.86], [1, 0, 0], 0.11, 0.075, 'warn');
    // ends: where each phase's cable runs on below ground, away from the yard
    return { prims: g.p, term, ends: ph.map(y => [1.6, y, -1.2]) };
  },
});
