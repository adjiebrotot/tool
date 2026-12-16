/* Circuit breaker (dead tank) (cbdt): one component of the library, in a file of its own (library.js gathers them).
   What it shares with the other circuit breakers is in breakers.js. */

import { Detail, boltCircle, stays } from './detail.js';
import { def, STATE, r2, interp, MAT, Geo, insR, PLINTH, pad, anchors } from './common.js';
import { DT_PP, DT_BUSH, dt, palmW, earthPad, mechCab, gdm, palm } from './breakers.js';

def({
  type: 'cbdt', name: 'Circuit breaker (dead tank)', short: 'Dead tank breaker', group: 'switch', desig: 'Q0', role: 'series', kind: 'bay',
  params: [
    STATE('cbdt'),
    { k: 'frame', label: 'Poles', opts: [['common', 'Common frame, one mechanism'], ['pole', 'A frame and a mechanism per pole']], def: c => c.Um <= 245 ? 'common' : 'pole', tip: 'Gang operated on one frame up to 245 kV. Above it each pole has its own frame and mechanism (GE DT, Siemens SPS2 362 kV).' },
    { k: 'pp', label: 'Pole spacing', unit: 'm', min: 0.5, max: 6, step: 0.05, def: c => r2(interp(DT_PP, c.Um)[0]), when: P => P.frame !== 'pole', tip: 'Centre to centre of the tanks on the common frame: the breaker\'s own, closer than the yard\'s phase spacing.' },
    { k: 'tankZ', label: 'Tank axis height', unit: 'm', min: 1, max: 6, step: 0.05, def: c => r2(1.75 + 0.0018 * c.Um) },
    { k: 'bushL', label: 'Bushing length', unit: 'm', min: 0.5, max: 8, step: 0.05, def: c => r2(interp(DT_BUSH, c.Um)[0]), tip: 'From the maker\'s outline: a little over the external strike distance to ground.' },
    { k: 'tilt', label: 'Bushing tilt', unit: '°', min: 0, max: 40, step: 1, def: () => 22, tip: 'How far each pole\'s two bushings lean apart along the pole, in a V.' },
    { k: 'lean', label: 'Outer pole lean', unit: '°', min: 0, max: 35, step: 1, def: (c, P) => {
      if (P.frame === 'pole') return 0;
      const s = ((c.p || P.pp) - P.pp) / dt.Lc(P, c);
      return s <= 0 ? 0 : Math.round(Math.min(30, Math.asin(Math.min(0.5, s)) * 180 / Math.PI));
    }, when: P => P.frame !== 'pole', tip: 'How far the outer poles\' bushings lean out across the phases, so their terminals keep the phase to phase clearance on a compact frame.' },
    MAT,
    { k: 'Ir', label: 'Rated current', unit: 'A', min: 400, max: 6300, step: 50, def: c => c.Irf || 2000, tip: 'Normal current. IEC 62271-1 preferred values: 630, 800, 1000, 1250, 1600, 2000, 2500, 3150, 4000 A.' },
    { k: 'Isc', label: 'Short-circuit breaking current', unit: 'kA', min: 8, max: 100, step: 0.5, def: c => c.Ik || 40, tip: 'IEC 62271-100 preferred values: 16, 20, 25, 31.5, 40, 50, 63 kA.' },
  ],
  len: (P, c) => 2 * dt.reach(P, c) + 0.2,
  build(P, ctx) {
    const g = new Geo(), c = ctx.c, Lt = dt.Lt(c), rt = dt.rt(c), zt = P.tankZ, term = [];
    const t = P.tilt * Math.PI / 180, ri = insR(P.bushL), pw = palmW(P.Ir);
    const perPole = P.frame === 'pole';
    // Where the tanks stand: the yard's phases for separate poles, else the breaker's own spacing
    const ph = perPole ? ctx.ph.slice() : ctx.ph.map(y => Math.sign(y) * P.pp);
    const lean = perPole ? 0 : (P.lean || 0) * Math.PI / 180;
    const zb = Math.max(PLINTH + 0.4, zt - rt - 0.12);  // top of the frame beams the tanks sit on
    const xl = Lt / 2 - 0.3;
    /* A frame from ya to yb: four H-section legs on plinths, a beam across at each tank end,
       diagonal bracing; a cabinet bracket on the frame end at yc carries the mechanism. */
    const frame = (ya, yb) => {
      for (const x of [-xl, xl]) {
        for (const y of [ya, yb]) {
          pad(g, x, y, 0.6, PLINTH);
          anchors(g, x, y, PLINTH + 0.025, 0.36);
          g.box(x, y, PLINTH, 0.36, 0.36, 0.025, 'steel');
          g.box(x, y, PLINTH + 0.025, 0.2, 0.2, zb - 0.25 - PLINTH - 0.025, 'steel');
        }
        g.box(x, (ya + yb) / 2, zb - 0.25, 0.22, yb - ya + 0.3, 0.25, 'steel');
        g.cylAx([x, ya + 0.1, PLINTH + 0.3], [x, (ya + yb) / 2, zb - 0.3], 0.03, 'steel');
        g.cylAx([x, yb - 0.1, PLINTH + 0.3], [x, (ya + yb) / 2, zb - 0.3], 0.03, 'steel');
        earthPad(g, x, ya - 0.12, 0.45);
      }
    };
    /* The mechanism cabinet carried on the frame end past yb (the frame supports it: Mitsubishi
       SFMT, GE DT1-145g), its middle about 1.3 m up, on two brackets off the end legs. */
    const mechOnFrame = (yb, dir) => {
      const d = 0.7, w = 1.0, zc = 0.6, hc = Math.max(1.1, Math.min(1.5, zb - 0.1 - zc)), yc = yb + dir * (0.1 + d / 2 + 0.05);
      for (const x of [-w / 2 + 0.1, w / 2 - 0.1]) {
        g.box(x, yb + dir * 0.18, zc - 0.1, 0.08, 0.36, 0.1, 'steel');
        g.box(x, yb + dir * 0.18, zc + hc - 0.3, 0.08, 0.36, 0.08, 'steel');
      }
      g.box(0, yb + dir * 0.1, zc - 0.1, w, 0.1, 0.1, 'steel');
      mechCab(g, 0, yc, zc, w, d, hc, [0, dir], P.state);
      return yc;
    };
    if (perPole) {
      for (const y of ph) {
        frame(y - 0.6, y + 0.6);
        g.cylAx([0, y, zb - 0.05], [0, y + 0.75, zb - 0.05], 0.07, 'tank');
        mechOnFrame(y + 0.6, 1);
      }
    } else {
      const y0 = Math.min(...ph) - 0.6, y1 = Math.max(...ph) + 0.6;
      frame(y0, y1);
      // Interpole linkage housing under the tanks, into the mechanism cabinet
      g.cylAx([0, y0 + 0.2, zb - 0.05], [0, y1 + 0.3, zb - 0.05], 0.07, 'tank');
      mechOnFrame(y1, 1);
    }
    ph.forEach((y, k) => {
      for (const x of [-xl, xl]) if (zt - zb - rt * 0.6 > 0.02) g.box(x, y, zb, 0.25, 0.5, zt - zb - rt * 0.6, 'steel');
      const detail = new Detail(g);
      boltCircle(g, [0, y, zt + rt + 0.05], 0.168, 8);
      for (const s of [-1, 1]) {
        boltCircle(g, [s * (Lt / 2 + 0.05), y, zt], rt + 0.024, 16, [s, 0, 0], 0.017);
        detail.cylAx([s * Lt / 2, y, zt], [s * (Lt / 2 + 0.01), y, zt], rt + 0.053, 'steelw');
        // Two saddles wrap the shell at the support beams.
        detail.cylAx([s * xl - 0.063, y, zt], [s * xl + 0.063, y, zt], rt + 0.018, 'steel');
      }
      g.cylAx([-Lt / 2, y, zt], [Lt / 2, y, zt], rt, 'tank');
      for (const s of [-1, 1]) {
        g.cylAx([s * (Lt / 2 - 0.04), y, zt], [s * (Lt / 2 + 0.05), y, zt], rt + 0.05, 'tank');      // end flange
        g.cylAx([s * (Lt / 2 + 0.05), y, zt], [s * (Lt / 2 + 0.16), y, zt], rt, 'tank', rt * 0.6);  // dished end
      }
      g.cyl(0, y, zt + rt - 0.03, 0.2, 0.08, 'tank');          // manhole cover
      g.cylAx([0, y, zb - 0.05], [0, y, zt - rt + 0.05], 0.1, 'tank');
      gdm(g, 0.25, y, zt - rt * 0.55, 1, true);
      // Bring the instrument out past the curved wall.
      detail.cylAx([0.25, y, zt - rt * 0.55], [0.25, y - rt, zt - rt * 0.55], 0.022, 'brass');
      gdm(detail, 0.25, y - rt, zt - rt * 0.55, -1);
      g.box(0.25, y - rt - 0.02, zt - 0.1, 0.1, 0.03, 0.14, 'sign').only3d = 1;   // nameplate on the tank
      const ends = [], sy = Math.sign(y), cl = Math.cos(lean);
      for (const s of [-1, 1]) {
        // Along the pole by the V tilt, and for an outer pole out across the phases by its lean
        const b = [s * (Lt / 2 - 0.4), y, zt + rt * 0.8], d = [s * Math.sin(t) * cl, sy * Math.sin(lean), Math.cos(t) * cl];
        const at = (p, L) => [p[0] + d[0] * L, p[1] + d[1] * L, p[2] + d[2] * L];
        const Rct = 0.26 + 0.0005 * c.Um, Lct = 0.42 + 0.0012 * c.Um;
        const p0 = at(b, 0.15);
        g.cylAx(b, p0, 0.22, 'tank');                       // turret
        const p1 = at(p0, Lct);
        g.cylAx(p0, p1, Rct, 'tank');                        // bushing CT housing
        detail.cylAx(p0, at(p0, 0.04), Rct + 0.018, 'steel');
        detail.cylAx(at(p1, -0.04), p1, Rct + 0.018, 'steel');
        boltCircle(g, p1, Rct * 0.92, 10, d);
        const pb = at(p1, 0.06);
        g.cylAx(p1, pb, Rct * 0.75, 'tank');                 // bushing flange
        const p2 = at(pb, P.bushL);
        g.insAx(pb, p2, ri.r * 1.05, ri.rc * 1.6, P.mat);
        const p3 = at(p2, 0.18);
        g.cylAx(p2, p3, 0.12, 'alu');
        if (c.Um >= 245) stays(g, p2[0], p2[1], p2[2] + 0.05, p2[2] - 0.05, 0.2 + 0.0004 * c.Um);
        if (c.Um >= 245) g.ring(p2[0], p2[1], p2[2] - 0.05, 0.2 + 0.0004 * c.Um, 0.035);
        palm(g, p3[0], p3[1], p3[2], s * 0.24, pw);
        ends.push([p3[0] + s * 0.12, p3[1], p3[2]]);
        if (s < 0) ctx.live.push({ k, lowZ: p2[2], insBase: pb[2], halfW: Math.max(ri.r * 1.1, c.Um >= 245 ? 0.2 + 0.0004 * c.Um + 0.04 : 0) });
      }
      term.push({ a: ends[0], b: ends[1] });
    });
    return { prims: g.p, term };
  },
});
