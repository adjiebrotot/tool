/* Cable sealing end (cse): one component of the library, in a file of its own (library.js gathers them).
   What it shares with the other arresters, line traps, post insulators and sealing ends is in line.js. */

import { hang, roundedRun } from '../geo.js';
import { Detail, hatch, boltCircle, gland, stays } from './detail.js';
import { def, SUPH, r2, SUPPORT, MAT, Geo, insR, clearanceN, support, pad } from './common.js';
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
    const N = clearanceN(c.Um, c.LI, c.SI).pe, H = Math.max(N + 2250, 2500) / 1000;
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
    ph.forEach((y, k) => {
      // A stool from the platform to the mounting plate; the termination base stands off it on
      // small insulators, so the cable sheath is bonded only through the link box
      g.box(0, y, zp + 0.04, 0.5, 0.5, 0.04, 'steel');
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) g.box(sx * 0.21, y + sy * 0.21, zp + 0.08, 0.06, 0.06, z0 - zp - 0.3, 'steel');
      g.box(0, y, z0 - 0.22, 0.5, 0.5, 0.04, 'steel');
      for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + i * Math.PI / 2; g.ins(Math.cos(a) * 0.16, y + Math.sin(a) * 0.16, z0 - 0.18, 0.13, 0.04, 0.022, 'poly'); }
      g.cyl(0, y, z0 - 0.05, Rf * 1.15, 0.05, 'alu');
      // The cable entry fitting under the base plate, with its gland and the sheath connection
      // (the stress cone is inside the insulator, at its base, sealing it)
      g.cyl(0, y, z0 - 0.33, Math.max(0.08, rCab * 1.2), 0.28, 'alu', Math.max(0.12, rCab * 1.5));
      g.cyl(0, y, z0 - 0.39, rCab * 1.3, 0.06, 'alu');
      // Termination: the insulator, the top fitting, the conductor stem and its pad, turned to
      // the bay conductor (towards the busbar, -x)
      gland(g, 0, y, z0 - 0.39, rCab);
      boltCircle(g, [0, y, z0], Rf * 1.04, 6, [0, 0, 1], 0.009);
      g.ins(0, y, z0, P.insH, ri.r * 1.15, ri.rc * 1.6, P.mat);
      const zt = z0 + P.insH;
      g.cyl(0, y, zt, Rf, 0.1, 'alu', Rf * 0.7);
      g.cyl(0, y, zt + 0.1, 0.045, 0.16, 'alu');
      if (c.Um >= 245) stays(g, 0, y, zt + 0.08, zt - 0.15, 0.3 + 0.0004 * c.Um);
      if (c.Um >= 245) g.ring(0, y, zt - 0.15, 0.3 + 0.0004 * c.Um, 0.035);
      const zs = zt + 0.2;
      g.box(-0.13, y, zs - 0.015, 0.2, 0.12, 0.03, 'alu');
      const t = [-0.25, y, zs];
      g.cylAx([-0.18, y, zs], t, 0.037, 'alu', 0.03);
      // The cable: down through the platform in cleats on its own channel, into the ground
      // below FGL and away under the yard
      g.tube(roundedRun([[0, y, z0 - 0.39], [0, y, -1.2], [1.6, y, -1.2]], 0.85), rCab, 'cable');
      g.box(0.16, y, 0, 0.08, 0.08, zp, 'steel');
      for (let z = 0.5; z < zp - 0.1; z += 0.8) g.box(0.06, y, z, 0.2, 0.16, 0.07, 'alu');
      g.box(0.06, y, Math.min(zp + 0.25, z0 - 0.75), 0.2, 0.16, 0.07, 'alu');
      // Bonding lead from the base plate to the link box
      // Separate compression glands across the back face, independent of phase spacing.
      const port = lb[1] + (k - (ph.length - 1) / 2) * 0.38 / Math.max(1, ph.length - 1);
      const face = lb[0] - 0.15, z = 0.8;
      g.cylAx([face - 0.045, port, z], [face, port, z], 0.026, 'brass');
      const drop = hang([[hx + 0.08, y, zp + 0.09], [face - 0.09, port, z]],
        { slack: 0.018, dmax: 0.24, zMin: 0.55 });
      g.tube(roundedRun([[0.075, y, z0 - 0.15], [0.45, y, z0 - 0.15],
        [0.45, y, zp + 0.09], ...drop, [face + 0.01, port, z]], 0.08), 0.012, 'cu');
      term.push({ t, a: t, b: t });
      ctx.live.push({ k, lowZ: zt, insBase: z0, halfW: Math.max(ri.r * 1.2, c.Um >= 245 ? 0.34 + 0.0004 * c.Um : 0) });
    });
    // ends: where each phase's cable runs on below ground, away from the yard
    return { prims: g.p, term, ends: ph.map(y => [1.6, y, -1.2]) };
  },
});
