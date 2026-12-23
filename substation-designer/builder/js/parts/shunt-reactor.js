/* Shunt reactor (reactor): one component of the library, in a file of its own (library.js gathers them).
   What it shares with the other transformers, reactors, capacitor banks and fire walls is in power.js.

   An oil-immersed shunt reactor as the makers build it (Hitachi Energy, Siemens Energy, GE Vernova,
   Toshiba and others; IEC 60076-6): a gapped core, three-phase on five limbs, in a tank like a
   transformer's but with one winding per phase, star connected, the neutral brought out. It hums
   at twice the supply frequency the whole time it is in service, so the tank carries more
   stiffening and stands on anti-vibration pads, and it runs at full load continuously, cooled
   ONAN on its radiators. Outside the tank:

     HV            three bushings on turrets (their CTs inside), spaced for the phase to phase
                   clearance; the tank is as long as that spacing needs (power.js, reactorDims)
     neutral       a bushing of graded insulation past the outer HV bushing. Solidly earthed: its
                   lead down the tank on standoff insulators through a neutral CT to the earth grid.
                   Through a neutral earthing reactor (line reactors on lines that reclose one pole
                   at a time, to quench the secondary arc): the small reactor in its own bund past
                   the end away from a fire wall, the neutral strung to it over a post insulator
                   (by cable under the wall when both ends have fire walls), its earth end through
                   a CT to the grid
     regulation    fixed, or a variable shunt reactor: an on-load tap changer in the tank (head on
                   the cover, drive shafts, motor drive cabinet, its own conservator compartment
                   and protective relay) steps the rating down to about half
     fittings      terminal boxes on the turrets with conduits and a tray to the marshalling
                   cabinet, oil and winding temperature dials, drain, filter and sampling valves,
                   the pressure relief device's discharge pipe down into the bund, a core and frame
                   earthing box, a ladder with a lockable anti-climb guard */

import { def, Geo, insR } from './common.js';
import { Detail, boltCircle, dial, gland } from './detail.js';
import { reactorOil, BUNDM, FILL, WATER, bundDepth, reDims, FW, FWTO, fwHParam, oilGeom, oilUnit, marshallingBox, bund, reS, bushing, bundOut, massOf, WT, ZP, ZR, reNeutKv, reNeutGap, handWheel, ratingPlate, breather } from './power.js';
import { radiator, bracing } from './cooling.js';
import { classOf } from '../classes.js';
import { roundedRun } from '../geo.js';

const trOf = kv => 0.2 + kv / 1500;                // bushing turret radius (as power.js draws it)
const thOf = kv => kv >= 66 ? 0.45 : 0.15;         // and its height

// Is the span [y - h, y + h] clear of every [a, b] in a list?
const clear = (y, h, used) => used.every(([a, b]) => y + h < a || y - h > b);

/* The neutral earthing reactor: a small single-phase oil-immersed reactor of a few hundred ohms in
   a shallow bund of its own, a bushing for the neutral (or a cable box, cable) and a low voltage
   bushing at its earth end, a few radiator panels, a small conservator with its breather.
   (xc, yc) its centre, s the side it stands on (+1 past the +y end, -1 past the -y end). Gives
   its neutral terminal (or cable entry) and its outline in y. */
function neutralReactor(g, d, xc, yc, s, kv, cable) {
  const Wn = 1.0, Ln = 1.2, Hn = 1.35 + kv / 500, zb = ZP + 0.12, zt = zb + Hn, zc = zt + 0.06;
  const bxn = Wn / 2 + 0.55, byn = Ln / 2 + 0.75;
  // Its bund: a shallow pit filled with stone, with walls, and the plinth standing in it
  g.box(xc, yc, -0.85, 2 * bxn + 2 * WT, 2 * byn + 2 * WT, 0.25, 'conc');
  g.box(xc, yc, -0.6, 2 * bxn, 2 * byn, 0.55, 'stone');
  for (const k of [-1, 1]) {
    g.box(xc, yc + k * (byn + WT / 2), -0.6, 2 * bxn + 2 * WT, WT, 0.9, 'conc');
    g.box(xc + k * (bxn + WT / 2), yc, -0.6, WT, 2 * byn, 0.9, 'conc');
  }
  g.box(xc, yc, -0.6, Wn + 0.4, Ln + 0.4, ZP + 0.6, 'conc');
  g.box(xc, yc, ZP, Wn + 0.06, Ln + 0.06, 0.12, 'steel');
  // Tank, stiffeners, cover
  g.box(xc, yc, zb, Wn, Ln, Hn, 'tank');
  for (const k of [-1, 1]) for (const f of [-0.3, 0.3]) g.box(xc + k * (Wn / 2 + 0.03), yc + f * Ln, zb + 0.08, 0.06, 0.08, Hn - 0.16, 'tank');
  g.box(xc, yc, zt, Wn + 0.1, Ln + 0.1, 0.06, 'tank');
  // A radiator on the far end
  const rad = { x: xc, yo: yc, s, wall: Ln / 2, y0: Ln / 2 + 0.15, y1: Ln / 2 + 0.5, np: 8, z0: zb + 0.25, z1: zt - 0.2, w: 0.52, k: 0.6 };
  radiator(g, rad);
  bracing(g, rad, [xc]);
  // Small conservator over the -x half on two legs, its breather down the -x wall
  const cxn = xc - Wn / 2 + 0.16, czn = zc + 0.55, crn = 0.14, yb = yc - s * Ln * 0.2;
  g.cylAx([cxn, yc - Ln * 0.4, czn], [cxn, yc + Ln * 0.4, czn], crn, 'tank');
  for (const f of [-0.25, 0.25]) g.cyl(cxn, yc + f * Ln, zc, 0.03, czn - crn - zc + 0.02, 'steel');
  g.tube([[cxn, yb, czn - crn], [xc - Wn / 2 - 0.15, yb, czn - 0.3], [xc - Wn / 2 - 0.15, yb, 1.6]], 0.018, 'tank');
  breather(g, xc - Wn / 2 - 0.15, yb, 1.6, 0.4, 0.06);
  for (const k of [-1, 1]) d.rev([cxn, yc + k * Ln * 0.4, czn], [0, k, 0], [[-0.012, crn], [-0.012, crn + 0.02], [0.012, crn + 0.02], [0.012, 0]], 'tank', 24);
  dial(g, [cxn, yc - Ln * 0.4 - 0.014, czn], [0, -1, 0], crn * 0.55);
  ratingPlate(g, [xc + Wn / 2 + 0.002, yc, zb + 0.95], [1, 0, 0], 0.2, 0.28);
  // The neutral comes in on a bushing, or by cable into a box on the +x wall
  let tN;
  if (cable) {
    const yq = yc - s * Ln * 0.2, xq = xc + Wn / 2 + 0.15;
    g.box(xq, yq, zb + 0.35, 0.3, 0.4, 0.6, 'cab');
    gland(g, xq, yq, zb + 0.35, 0.04);
    tN = [xq, yq, zb + 0.3];
  } else tN = bushing(g, xc + 0.15, yc - s * Ln * 0.2, zc, kv, { mul: 0.7, dir: [1, 0] });
  // The earth end's bushing, its lead through a ring CT to the grid
  const tE = bushing(g, xc + 0.2, yc + s * Ln * 0.25, zc, 12, { mul: 1.0, horns: false });
  const xe = xc + Wn / 2 + 0.22, ye2 = yc + s * Ln * 0.25;
  d.tube([tE, [xe, ye2, tE[2]], [xe, ye2, zb + 0.85]], 0.012, 'cu');
  g.box(xe - 0.13, ye2, zb + 0.55, 0.26, 0.1, 0.06, 'steel');                     // CT bracket
  g.cyl(xe, ye2, zb + 0.61, 0.1, 0.22, 'cab').bore = 0.04;                        // neutral CT
  g.box(xe + 0.12, ye2, zb + 0.63, 0.08, 0.12, 0.12, 'cab');                       // its terminal box
  g.tube([[xe, ye2, zb + 0.61], [xe, ye2, ZP + 0.1], [xe + 0.2, ye2, -0.4]], 0.01, 'cu').earthTail = true;
  return { tN, y0: yc - byn - WT, y1: yc + byn + WT };
}

def({
  type: 'reactor', name: 'Shunt reactor', short: 'Shunt reactor', group: 'tx', desig: 'R1', kind: 'item',
  // What a drag on its handles may size or turn (grips.js)
  grips: { rot: true },
  params: [
    { k: 'mvar', label: 'Rating', unit: 'Mvar', min: 1, max: 500, step: 1, def: () => 50 },
    { k: 'hv', label: 'Voltage', unit: 'kV', min: 1, max: 800, step: 1, def: c => c.kv || 275 },
    { k: 'neut', label: 'Neutral', opts: [['solid', 'Solidly earthed'], ['ngr', 'Through a neutral earthing reactor']], def: () => 'solid', tip: '', tipOpts: {
      solid: 'the neutral lead runs down the tank through a neutral CT to the earth grid.',
      ngr: 'a small reactor in its own bund past the end of the tank. Line reactors have one where the line recloses one pole at a time: it quenches the arc that the healthy phases keep alive. The neutral bushing is then insulated higher.' } },
    { k: 'reg', label: 'Regulation', opts: [['fixed', 'Fixed'], ['vsr', 'Variable (on-load tap changer)']], def: () => 'fixed', tip: '', tipOpts: {
      fixed: 'one rating, switched in and out by its breaker.',
      vsr: 'a variable shunt reactor: an on-load tap changer in the tank steps the rating between the full Mvar and the lowest rating below.' } },
    { k: 'vmin', label: 'Lowest rating', unit: '%', min: 20, max: 95, step: 5, def: () => 50, when: P => P.reg === 'vsr', tip: 'The rating on the tap with the most turns, as a share of the full rating. Makers build down to about 50%, some to 20%.' },
    { k: 'oil', label: 'Oil volume', unit: 'L', min: 0, max: 200000, step: 100, def: (c, P) => reactorOil(P.mvar), tip: 'About 60000 L for a 120 Mvar 420 kV reactor. Sets the fire separation G and the bund.' },
    BUNDM, FILL, WATER,
    { k: 'bundD', label: 'Bund depth', unit: 'm', min: 0, max: 4, step: 0.05, def: (c, P) => bundDepth(reDims(P)), tip: 'Depth of the pit from ground. The default holds 110% of the oil and the water allowance in its open space, and is at least 0.9 m.' },
    FW, FWTO, fwHParam(reDims),
  ],
  build(P) {
    // A gapped-core reactor: the same tank, radiators, conservator and bund as a transformer,
    // three HV bushings and a neutral bushing; a tap changer only on a variable reactor.
    const g = new Geo(), d = new Detail(g), D = reDims(P), vsr = P.reg === 'vsr', ngr = P.neut === 'ngr';
    if (vsr) D.single = false;                 // the tap changer's own conservator compartment
    const G = oilGeom(D), { L, W, H } = D, { zb, zt, zc } = G;
    oilUnit(g, D, G);
    bund(g, D, G);
    const s = reS(P, D), hx = W / 2 - 0.55;
    const hv = [-1, 0, 1].map(i => bushing(g, hx, i * s, zc, P.hv, { mul: 1.12, dir: [1, 0] }));

    /* The neutral bushing: past the outer HV bushing, its turret clear of the HV turret, at the end
       the neutral reactor stands at (the end without a fire wall). */
    const fwAt = k => P.fw === 'both' || P.fw === (k < 0 ? 'l' : 'r');
    const sn = ngr && fwAt(-1) && !fwAt(1) ? 1 : -1, ngrCable = ngr && fwAt(sn);
    const kn = reNeutKv(P), xn = W / 2 - 0.5, yn = sn * (s + reNeutGap(P));
    const n = bushing(g, xn, yn, zc, kn, { mul: 0.7, dir: [1, 0] });

    // What stands on the +x wall, so later fittings keep clear of it: rating plate, oil level gauge
    const wallX = [[-0.2 * L - 0.27, -0.2 * L + 0.27], [0.32 * L - 0.14, 0.32 * L + 0.14]];

    /* Neutral lead: from the terminal out to a standoff insulator on a bracket off the top belt,
       down the +x wall past a second standoff. Solidly earthed, through the neutral CT (a ring CT
       on its bracket) and its disconnecting link to the earth grid; to a neutral reactor beyond a
       fire wall, into a cable down under the bund to it. */
    const xd = W / 2 + 0.45;
    if (!ngr || ngrCable) {
      const zi = zt - 0.14, zm = zb + Math.max(1.4, H * 0.55);
      g.box(W / 2 + 0.2, yn, zi - 0.08, 0.3, 0.1, 0.08, 'steel');
      g.ins(xd - 0.12, yn, zi, 0.25, 0.05, 0.03, 'porc');
      g.tube(roundedRun([n, [n[0] + 0.25, yn, n[2] - 0.05], [xd - 0.12, yn, zi + 0.27], [xd, yn, zi + 0.27], [xd, yn, zb + 1.05]], 0.12), 0.014, 'cu');
      g.box(W / 2 + 0.06, yn, zm - 0.04, 0.12, 0.08, 0.08, 'steel');
      g.insAx([W / 2 + 0.12, yn, zm], [xd - 0.02, yn, zm], 0.035, 0.022, 'porc');
      wallX.push([yn - 0.25, yn + 0.25]);
    }
    if (!ngr) {
      g.box(W / 2 + 0.25, yn, zb + 0.72, 0.5, 0.12, 0.08, 'steel');                  // CT bracket
      g.cyl(xd, yn, zb + 0.8, 0.12, 0.25, 'cab').bore = 0.05;                         // neutral CT
      g.box(xd + 0.15, yn, zb + 0.84, 0.1, 0.14, 0.14, 'cab');                         // its secondary box
      d.box(xd, yn, zb + 0.62, 0.08, 0.05, 0.14, 'cu');                                // disconnecting link
      g.tube([[xd, yn, zb + 0.8], [xd, yn, ZP + 0.1], [xd + 0.25, yn, -0.4]], 0.012, 'cu').earthTail = true;
    }

    /* Bushing turrets: each has its CTs inside and a terminal box on its -x side, a conduit from
       the box to a cable tray along the -x edge of the cover, and the tray's conduit down the -x
       wall into the marshalling cabinet. Conduits keep off the conservator's saddle legs and the
       Buchholz pipe. */
    const legsY = [G.cy - G.clen * 0.32, G.cy + G.clen * 0.32, G.cy - G.clen * 0.12];
    const xT = -W / 2 + 0.035, ym = -L / 2 + 0.85;
    const ctBox = (t, kv) => {
      const tr = trOf(kv), hb = Math.max(0.22, thOf(kv) * 0.75), xb = t[0] - tr - 0.08;
      let yc = t[1];
      for (const y0 of legsY) if (Math.abs(yc - y0) < 0.12) yc = y0 + (yc >= y0 ? 0.15 : -0.15);
      g.box(xb, t[1], zc, 0.14, 0.26, hb, 'cab');
      d.box(xb - 0.075, t[1], zc + 0.04, 0.012, 0.2, hb - 0.08, 'paint');
      const zq = zc + hb + 0.06;
      d.tube(roundedRun([[xb, t[1], zc + hb], [xb, t[1], zq], [xb - 0.1, yc, zq], [xT, yc, zq], [xT, yc, zc + 0.06]], 0.06), 0.017, 'galv');
      return yc;
    };
    const ys = hv.map(t => ctBox(t, P.hv)).concat([ctBox(n, kn)]);
    const ty0 = Math.min(ym, ...ys) - 0.05, ty1 = Math.max(ym, ...ys) + 0.05;
    d.box(xT, (ty0 + ty1) / 2, zc, 0.06, ty1 - ty0, 0.07, 'galv');                    // tray on the cover edge
    const zMb = zb + 0.5 + 1.47;                                                       // marshalling cabinet roof
    d.tube(roundedRun([[xT, ym, zc + 0.04], [-W / 2 - 0.17, ym, zc + 0.04], [-W / 2 - 0.17, ym, zMb]], 0.08), 0.03, 'galv');

    // Oil and winding temperature indicators: dials on the two gauge boxes on the -x wall
    for (const dy of [0, 0.3]) dial(g, [-W / 2 - 0.16, L * 0.2 + dy, zt - 0.77], [-1, 0, 0], 0.085);

    /* Pressure relief device: its shroud turns a release into a pipe off the cover and down the -x
       wall to just over the bund's stone, so the oil goes into the bund and not over the tank. */
    {
      const y = L * 0.1 + 0.12, x0 = -W * 0.15 - 0.18, z = zc + 0.33, xo = -W / 2 - 0.22;
      g.tube(roundedRun([[x0, y, z], [xo, y, z], [xo, y, ZP + 0.35], [xo - 0.25, y, ZP + 0.12]], 0.15), 0.045, 'tank');
      g.cylAx([xo - 0.25, y, ZP + 0.12], [xo - 0.3, y, ZP + 0.1], 0.06, 'steel');
      for (const zz of [zt - 0.6, zb + 0.9]) d.box((xo - W / 2) / 2, y, zz, -W / 2 - xo, 0.06, 0.05, 'steel');
    }

    /* Valves: drain and lower filter valve near the bottom of the +x wall at one end, the sampling
       valve beside it, and the upper filter valve high on the -x wall at the other end (diagonally
       opposite, so filtering turns over the whole tank). Gate valves with blanking flanges and
       their handwheels. */
    const valve = (x, y, z, sx, r) => {
      g.cylAx([x, y, z], [x + sx * 0.12, y, z], r * 0.75, 'tank');
      g.cylAx([x + sx * 0.12, y, z], [x + sx * 0.26, y, z], r, 'steel');
      d.cyl(x + sx * 0.19, y, z + r * 0.8, 0.015, 0.14, 'steel');
      handWheel(d, [x + sx * 0.19, y, z + r * 0.8 + 0.145], 0.09);
      g.cylAx([x + sx * 0.26, y, z], [x + sx * 0.3, y, z], r * 1.15, 'steel');
      boltCircle(g, [x + sx * 0.3, y, z], r * 0.9, 4, [sx, 0, 0]);
    };
    const yv = -sn * (L / 2 - 0.75), ysv = yv + sn * 0.25;
    valve(W / 2, yv, zb + 0.25, 1, 0.085);
    d.cylAx([W / 2, ysv, zb + 0.25], [W / 2 + 0.14, ysv, zb + 0.25], 0.022, 'brass');       // sampling valve
    d.cyl(W / 2 + 0.14, ysv, zb + 0.18, 0.03, 0.06, 'brass');
    valve(-W / 2, sn * (L / 2 - 0.6), zt - 0.45, -1, 0.07);
    wallX.push([Math.min(yv, ysv) - 0.15, Math.max(yv, ysv) + 0.15]);

    /* Core and frame earthing: the core and the clamping frame each brought out through a small
       bushing into a box on the cover and linked there, so the core's insulation can be tested;
       the earth lead down the +x corner to the tank's earthing pad. */
    {
      const ye = -sn * (L / 2 - 0.27), yl = -sn * (L / 2 - 0.12);
      g.box(W / 2 - 0.3, ye, zc, 0.3, 0.2, 0.16, 'cab');
      for (const dx of [-0.07, 0.07]) d.cyl(W / 2 - 0.3 + dx, ye, zc + 0.16, 0.025, 0.08, 'porc');
      d.box(W / 2 - 0.3, ye, zc + 0.22, 0.2, 0.03, 0.015, 'cu');
      g.tube(roundedRun([[W / 2 - 0.15, ye, zc + 0.08], [W / 2 - 0.1, yl, zc + 0.08], [W / 2 + 0.16, yl, zc + 0.08], [W / 2 + 0.16, yl, zb + 0.25], [W / 2 + 0.06, yl, zb + 0.16]], 0.06), 0.01, 'cu');
      wallX.push([Math.min(yl, -sn * L / 2) - 0.05, Math.max(yl, -sn * L / 2) + 0.05]);
    }

    /* Variable reactor: the on-load tap changer in the tank, its head on the cover beside the HV
       bushings, a shaft to the bevel gear at the cover edge, down the +x wall to the motor drive
       cabinet, and its own pipe with the protective relay to the conservator's tap changer
       compartment. The head goes between two bushings, its cabinet where the +x wall is free,
       away from the pressure relief device. */
    if (vsr) {
      const xh = Math.min(W / 2 - 0.95, hx - trOf(P.hv) - 0.49), far = y => Math.hypot(-W * 0.15 - xh, L * 0.1 - y);
      const hy = [s / 2, -s / 2, s * 0.75, -s * 0.75].filter(y => clear(y, 0.42, wallX)).sort((a, b) => far(b) - far(a))[0];
      if (hy != null) {
        boltCircle(g, [xh, hy, zc + 0.18], 0.277, 12);
        g.cyl(xh, hy, zc, 0.32, 0.18, 'tank');
        g.cyl(xh, hy, zc + 0.18, 0.22, 0.12, 'tank');
        g.cylAx([xh + 0.3, hy, zc + 0.12], [W / 2 + 0.06, hy, zc + 0.12], 0.025, 'steel');
        g.box(W / 2 + 0.12, hy, zc, 0.16, 0.16, 0.2, 'tank');                 // bevel gear
        g.cylAx([W / 2 + 0.12, hy, zc], [W / 2 + 0.12, hy, zb + 1.75], 0.025, 'steel');
        g.box(W / 2 + 0.3, hy, zb + 0.55, 0.45, 0.7, 1.2, 'cab');            // motor drive cabinet
        dial(g, [W / 2 + 0.525, hy, zb + 1.3], [1, 0, 0], 0.12);             // tap position indicator
        g.box(W / 2 + 0.53, hy, zb + 0.8, 0.02, 0.3, 0.25, 'glass');
        for (const off of [-0.15, 0, 0.15]) gland(g, W / 2 + 0.3, hy + off, zb + 0.55, 0.022);
        const yo = G.cy + G.clen / 2 - 0.3, zr = Math.min(zc + 0.75, G.cz - G.cr - 0.12);
        g.tube([[xh, hy, zc + 0.3], [xh, hy, zr], [G.cx, yo, zr], [G.cx, yo, G.cz - G.cr + 0.02]], 0.03, 'tank');
        g.box(xh, hy, zc + 0.42, 0.2, 0.2, 0.18, 'cab');                     // its protective relay
        wallX.push([hy - 0.4, hy + 0.4]);
      }
    }

    /* Ladder up the +x wall where it is free, with a lockable anti-climb guard over its lower
       rungs; it stands off the wall on brackets and its stiles carry on over the cover edge as
       handholds. */
    {
      const yl = [0.1 * L, -0.05 * L, 0.2 * L, 0, -0.35 * L, 0.38 * L].find(y => Math.abs(y) < L / 2 - 0.9 && clear(y, 0.3, wallX));
      if (yl != null) {
        const xl = W / 2 + 0.26, z1 = zc + 0.9;
        for (const k of [-1, 1]) {
          g.box(xl, yl + k * 0.21, ZP, 0.07, 0.025, z1 - ZP, 'galv');
          for (const zz of [zb + 0.6, zt - 0.45]) d.box((W / 2 + xl) / 2, yl + k * 0.21, zz, xl - W / 2, 0.025, 0.06, 'galv');
        }
        for (let zz = ZP + 0.3; zz < zc + 0.1; zz += 0.3) d.cylAx([xl, yl - 0.21, zz], [xl, yl + 0.21, zz], 0.014, 'galv');
        g.box(xl + 0.08, yl, 0.4, 0.025, 0.5, 1.8, 'steel');                      // guard door
        d.box(xl + 0.1, yl + 0.2, 1.3, 0.04, 0.05, 0.07, 'brass');               // its padlock
        wallX.push([yl - 0.3, yl + 0.3]);
      }
    }

    /* More stiffening than a transformer's tank, which is not shaken at twice the supply frequency
       the whole time it is energised: a belt round the tank about a third of the way up, stopped
       short of what is fixed on the walls. */
    {
      const zs = zb + Math.min(1.0, 0.38 * H), hs = 0.13;
      const run = (x, cut) => {
        let y = -L / 2;
        for (const [a, b] of cut.slice().sort((p, q) => p[0] - q[0])) {
          if (b < y || a > L / 2) continue;
          if (a > y) g.box(x, (y + a) / 2, zs, 0.12, a - y, hs, 'tank');
          y = Math.max(y, b);
        }
        if (L / 2 > y) g.box(x, (y + L / 2) / 2, zs, 0.12, L / 2 - y, hs, 'tank');
      };
      run(W / 2 + 0.06, wallX);
      run(-W / 2 - 0.06, [[-L / 2 + 0.1, -L / 2 + 1.1]]);                              // marshalling cabinet
      for (const k of [-1, 1]) g.box(0, k * (L / 2 + 0.06), zs, W, 0.12, hs, 'tank');
    }

    /* Anti-vibration pads: elastomer bearings between the tank's skid and the plinth, clear of the
       rails, so the hum is not carried into the foundation. */
    {
      const rail = L >= 3.6 ? 1.47 : 0.7175, ny = Math.max(2, Math.round(L / 1.4));
      for (const kx of [-1, 1]) for (let i = 0; i <= ny; i++) {
        const y = -L / 2 + 0.3 + i * (L - 0.6) / ny;
        if (Math.abs(Math.abs(y) - rail) < 0.3) continue;
        g.box(kx * (W / 2 - 0.25), y, ZP, 0.3, 0.3, ZR, 'rubber');
      }
    }

    const mb = marshallingBox(g, W, L, zb + 0.5);

    /* The neutral earthing reactor past the end: the neutral strung to it over a post insulator on
       a steel column between the two bunds, its top about level with the line; or, past a fire
       wall, a cable from the foot of the neutral lead in a duct under the bund to its cable box. */
    let fy = L / 2 + G.radD + 0.5;
    if (ngr) {
      const gap = fwAt(sn) ? 1.3 : 0.9, yc = sn * (G.by + 2 * WT + gap + 1.35);
      const nr = neutralReactor(g, d, xn, yc, sn, kn, ngrCable);
      if (ngrCable) {
        const zd = -(P.bundD || 0.9) - 0.6;
        g.cyl(xd, yn, zb + 0.75, 0.06, 0.3, 'alu', 0.035);                          // cable termination
        gland(g, xd, yn, zb + 0.75, 0.04);
        g.tube(roundedRun([[xd, yn, zb + 0.75], [xd, yn, zd], [xd, nr.tN[1], zd], [nr.tN[0], nr.tN[1], zd], nr.tN], 0.4), 0.03, 'cable');
      } else {
        const yp = sn * (G.by + WT + gap / 2), ins = classOf(kn).ins, r = insR(ins);
        const zTop = (n[2] + nr.tN[2]) / 2, hPed = Math.max(2.4, zTop - ins - 0.1);
        g.box(xn, yp, -0.5, 0.6, 0.6, 0.65, 'conc');
        g.box(xn, yp, 0.15, 0.4, 0.4, 0.03, 'steel');
        g.cyl(xn, yp, 0.18, 0.11, hPed - 0.18, 'steel', 0.09);
        g.box(xn, yp, hPed, 0.32, 0.32, 0.03, 'steel');
        g.ins(xn, yp, hPed + 0.03, ins, r.r, r.rc, 'porc');
        const zp = hPed + 0.03 + ins;
        g.cyl(xn, yp, zp, r.rc * 1.6, 0.06, 'alu');
        g.tube([n, [xn, yp, zp + 0.08], nr.tN], 0.02, 'cond');
      }
      fy = Math.max(fy, Math.abs(sn > 0 ? nr.y1 : nr.y0));
    }

    return {
      prims: g.p, term: { hv, n }, mb, ngr: !!ngr, lowZ: Math.min(...hv.map(t => t[2])) - 0.3, foot: { x: W / 2 + 0.6, y: fy },
      bund: bundOut(D, G), mass: massOf(P.oil, true), consTop: G.consTop,
      route: { dir: [-1, 0], x: -(G.bx + WT), w: W + 0.6 },
    };
  },
});
