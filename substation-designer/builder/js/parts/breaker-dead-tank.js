/* Circuit breaker (dead tank) (cbdt): one component of the library, in a file of its own (library.js gathers them).
   What it shares with the other circuit breakers is in breakers.js. */

import { Detail, boltCircle, stays, gland, placard } from './detail.js';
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
    { k: 'Ir', label: 'Rated current', unit: 'A', min: 50, max: 12000, step: 50, def: c => c.Irf || 2000, tip: 'Normal current. IEC 62271-1 preferred values: 630, 800, 1000, 1250, 1600, 2000, 2500, 3150, 4000 A.' },
    { k: 'Isc', label: 'Short-circuit breaking current', unit: 'kA', min: 1, max: 125, step: 0.5, def: c => c.Ik || 40, tip: 'IEC 62271-100 preferred values: 16, 20, 25, 31.5, 40, 50, 63 kA.' },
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
       SFMT, GE DT1-145g), its middle about 1.3 m up, on two brackets off the end legs. Beside the
       position indicator on its door, the spring charge indicator (yellow: charged) and the
       non-resetting operations counter the makers fit as standard (Siemens SPS2 and CPV2 FA
       mechanisms). */
    const cabW = 1.0, cabD = 0.7, zc = 0.6;
    const mechOnFrame = (yb, dir) => {
      const d = cabD, w = cabW, hc = Math.max(1.1, Math.min(1.5, zb - 0.1 - zc)), yc = yb + dir * (0.1 + d / 2 + 0.05);
      for (const x of [-w / 2 + 0.1, w / 2 - 0.1]) {
        g.box(x, yb + dir * 0.18, zc - 0.1, 0.08, 0.36, 0.1, 'steel');
        g.box(x, yb + dir * 0.18, zc + hc - 0.3, 0.08, 0.36, 0.08, 'steel');
      }
      g.box(0, yb + dir * 0.1, zc - 0.1, w, 0.1, 0.1, 'steel');
      mechCab(g, 0, yc, zc, w, d, hc, [0, dir], P.state);
      // On the door face, left of the position indicator (mechCab puts that at +0.25 of the door)
      const dw = w * 0.88, fy = yc + dir * (d / 2 + 0.024 + 0.008), xi = -dw * 0.25, zi = zc + hc * 0.62;
      const det = new Detail(g);
      det.box(xi, fy, zi, 0.11, 0.008, 0.06, 'warn');                  // spring charged flag
      det.box(xi, fy, zi - 0.09, 0.1, 0.008, 0.035, 'rubber');          // operations counter window
      det.box(xi, fy + dir * 0.004, zi - 0.083, 0.07, 0.004, 0.02, 'sign');
      return { yc, hc, back: yc - dir * d / 2 };
    };
    // A height at which a pipe or conduit at z can enter the cabinet: z, kept within its sides
    const cabZ = (z, cab) => Math.min(Math.max(z, zc + 0.15), zc + cab.hc - 0.15);
    /* The interpole linkage (gang operation): under the middle of each tank a crank housing
       carries the lever on the contact drive's shaft; tubular housings carry the coupling rods
       from one crank housing to the next and on into the mechanism cabinet (Hitachi PM, SPS2,
       Mitsubishi SFMT). With a mechanism per pole the drive runs from the pole's own crank
       housing to its own cabinet. zL is the shaft line under the tanks. */
    const zL = zt - rt - 0.16;
    const crank = y => {
      g.box(0, y, zL - 0.14, 0.34, 0.3, zt - rt + 0.03 - (zL - 0.14), 'tank');
      boltCircle(g, [0.17, y, zL], 0.1, 6, [1, 0, 0], 0.012);
    };
    const drive = (ya, cab) => {
      // From a crank housing (ya) along y to the cabinet's back face, turning down (or up, on a
      // low frame) to enter it within its height
      const zIn = cabZ(zL, cab), yd = cab.back - Math.sign(cab.back - ya) * 0.12;
      const pts = [[0, ya, zL], [0, yd, zL]];
      if (Math.abs(zIn - zL) > 1e-3) pts.push([0, yd, zIn]);
      pts.push([0, cab.back, zIn]);
      g.tube(pts, 0.055, 'tank');
    };
    const coupling = (ya, yb) => {
      g.cylAx([0, ya, zL], [0, yb, zL], 0.055, 'tank');
      const det = new Detail(g);
      for (const [yy, s] of [[ya, 1], [yb, -1]]) det.cylAx([0, yy, zL], [0, yy + s * 0.03, zL], 0.08, 'tank');
    };
    /* Secondary wiring of the bushing CTs: each CT housing has its terminal box, and a conduit
       from it drops straight down to a raceway carried on brackets off the frame beam, past the
       tank ends, which runs to the cabinet (the CT shorting blocks and the wiring end there).
       Drawn in 3D only. Rct and Lct are the bushing CT housing's radius and length. */
    const Rct = 0.26 + 0.0005 * c.Um, Lct = 0.42 + 0.0012 * c.Um;
    const xRace = Math.max(Lt / 2 + 0.26, Lt / 2 - 0.4 + Math.sin(t) * (0.15 + Lct / 2) + Math.cos(t) * (Rct + 0.06) + 0.04);
    const raceway = (ya, yb, cab) => {
      const det = new Detail(g), zr = zb - 0.18;
      for (const s of [-1, 1]) {
        const xr = s * xRace;
        det.box(xr, (ya + yb) / 2, zr, 0.1, yb - ya, 0.1, 'galv');
        for (const yy of [ya + 0.1, (ya + yb) / 2, yb - 0.1]) det.box((xr + s * (xl + 0.11)) / 2, yy, zr + 0.02, Math.abs(xr) - xl - 0.11, 0.05, 0.05, 'steel');
        const zIn = cabZ(zr + 0.05, cab);
        det.tube([[xr, yb, zr + 0.05], [xr, cab.yc, zr + 0.05], [xr, cab.yc, zIn], [s * (cabW / 2 + 0.005), cab.yc, zIn]], 0.025, 'galv');
      }
    };
    /* The SF6 system. A gang-operated breaker on one frame has one gas system for its three tanks
       (Hitachi PM, SPS2 with the common gas option): a pipe from the bottom of each tank, through
       its isolating valve, to a header under the tanks and on to a panel on the cabinet side with
       the one temperature-compensated density monitor and the fill valve (CPV2: a manifold with
       fill valve, gauge and rupture disc). With a frame per pole each tank has its own. */
    const gx = -0.35;
    const gasCommon = (ya, cab) => {
      const det = new Detail(g), zG = zt - rt - 0.24, xp = -(cabW / 2 + 0.08), zp = zc + cab.hc * 0.55;
      for (const y of ph) {
        det.cylAx([gx, y, zt - rt + 0.02], [gx, y, zG], 0.012, 'alu');
        det.box(gx, y, zt - rt - 0.12, 0.05, 0.05, 0.06, 'brass');      // isolating valve
      }
      det.tube([[gx, ya, zG], [gx, cab.back - 0.1, zG], [xp, cab.back - 0.1, zG], [xp, cab.yc, zG], [xp, cab.yc, zp]], 0.012, 'alu');
      det.box(-(cabW / 2 + 0.015), cab.yc, zp - 0.2, 0.03, 0.3, 0.4, 'steel');     // gauge panel
      gdm(g, -(cabW / 2 + 0.03), cab.yc, zp, -1);
      det.box(-(cabW / 2 + 0.06), cab.yc + 0.09, zp - 0.13, 0.06, 0.07, 0.08, 'brass');   // fill valve
    };
    if (perPole) {
      // Each pole's frame a little wider than its tank, which reaches 1.5 m across at 550 kV
      const fw = Math.max(0.6, rt + 0.15);
      for (const y of ph) {
        frame(y - fw, y + fw);
        const cab = mechOnFrame(y + fw, 1);
        crank(y);
        drive(y + 0.15, cab);
        raceway(y - fw, y + fw, cab);
      }
    } else {
      const y0 = Math.min(...ph) - 0.6, y1 = Math.max(...ph) + 0.6;
      frame(y0, y1);
      const cab = mechOnFrame(y1, 1), ys = ph.slice().sort((a, b) => a - b);
      ys.forEach(crank);
      for (let i = 0; i + 1 < ys.length; i++) coupling(ys[i] + 0.15, ys[i + 1] - 0.15);
      drive(ys[ys.length - 1] + 0.15, cab);
      raceway(y0, y1, cab);
      gasCommon(ys[0], cab);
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
      if (perPole) {
        // Its own gas system: the density monitor brought out past the curved wall, and the fill valve
        gdm(g, 0.25, y, zt - rt * 0.55, 1, true);
        detail.cylAx([0.25, y, zt - rt * 0.55], [0.25, y - rt, zt - rt * 0.55], 0.022, 'brass');
        gdm(detail, 0.25, y - rt, zt - rt * 0.55, -1);
        detail.box(0.25, y - rt - 0.02, zt - rt * 0.55 - 0.16, 0.06, 0.06, 0.08, 'brass');
      }
      /* The rupture disc (one for each interrupter, SPS2): under the tank by its end, past the
         saddle, its holder and a deflector that turns the gas out and down, away from anyone at
         the cabinet. */
      {
        const xe = -(Lt / 2 - 0.07), zb0 = zt - rt * 0.97;
        detail.cylAx([xe, y, zb0 + 0.04], [xe, y, zb0 - 0.1], 0.05, 'tank');
        detail.cylAx([xe, y, zb0 - 0.1], [xe, y, zb0 - 0.13], 0.075, 'steel');
        detail.cylAx([xe, y, zb0 - 0.13], [xe, y, zb0 - 0.2], 0.07, 'tank');
        detail.cylAx([xe, y, zb0 - 0.17], [xe - 0.14, y, zb0 - 0.22], 0.06, 'tank', 0.07);
      }
      // Lifting lugs on the crown, between the bushing turrets and the cover
      const xLug = 0.2 + Math.max(0.06, (Lt / 2 - 0.62 - 0.2) / 2);
      for (const s of [-1, 1]) detail.box(s * xLug, y, zt + rt - 0.03, 0.14, 0.025, 0.12, 'tank');
      g.box(0.25, y - rt - 0.02, zt - 0.1, 0.1, 0.03, 0.14, 'steelw').only3d = 1;   // the pole's own plate on the tank
      placard(g, [0.25, y - rt - 0.035, zt - 0.03], [0, -1, 0], 0.09, 0.13, 'np');
      const ends = [], sy = Math.sign(y), cl = Math.cos(lean);
      for (const s of [-1, 1]) {
        // Along the pole by the V tilt, and for an outer pole out across the phases by its lean
        const b = [s * (Lt / 2 - 0.4), y, zt + rt * 0.8], d = [s * Math.sin(t) * cl, sy * Math.sin(lean), Math.cos(t) * cl];
        const at = (p, L) => [p[0] + d[0] * L, p[1] + d[1] * L, p[2] + d[2] * L];
        const p0 = at(b, 0.15);
        g.cylAx(b, p0, 0.22, 'tank');                       // turret
        const p1 = at(p0, Lct);
        g.cylAx(p0, p1, Rct, 'tank');                        // bushing CT housing
        detail.cylAx(p0, at(p0, 0.04), Rct + 0.018, 'steel');
        detail.cylAx(at(p1, -0.04), p1, Rct + 0.018, 'steel');
        boltCircle(g, p1, Rct * 0.92, 10, d);
        {
          // The CT terminal box on the outer face of the housing, and its conduit to the raceway
          const ox = s - d[0] * d[0] * s, oz = -d[2] * d[0] * s, ol = Math.hypot(ox, oz) || 1;
          const m = at(p0, Lct / 2), bx = m[0] + ox / ol * (Rct + 0.06), bz = m[2] + oz / ol * (Rct + 0.06);
          detail.box(bx, m[1], bz - 0.13, 0.13, 0.22, 0.26, 'cab');
          gland(g, bx, m[1], bz - 0.13, 0.016);
          const xr = s * xRace, z1 = bz - 0.2;
          detail.tube([[bx, m[1], bz - 0.15], [bx, m[1], z1], [xr, m[1], z1], [xr, m[1], zb - 0.08]], 0.016, 'galv');
        }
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
