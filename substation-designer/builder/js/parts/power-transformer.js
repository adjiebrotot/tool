/* Power transformer (tx): one component of the library, in a file of its own (library.js gathers them).
   What it shares with the other transformers, reactors, capacitor banks and fire walls is in power.js. */

import { roundedRun } from '../geo.js';
import { Detail, boltCircle, bolt, hatch, dial, gland, placard, face } from './detail.js';
import { def, r2, Geo, classOf } from './common.js';
import { txVector, hasTert, COOLING, txDefaults, bushGap, hvGap, txOil, txZ, BUNDM, FILL, WATER, bundDepth, txDims, FW, FWTO, fwHParam, oilGeom, lvCable, hvCable, cableConn, boxUpTo, oilUnit, marshallingBox, bund, bushing, hvNeutral, isAuto, tertRow, ZP, lvNeutral, bundOut, massOf, WT, railY, buchholzPipe, ratingPlate, handWheel } from './power.js';

def({
  type: 'tx', name: 'Power transformer', short: 'Power transformer', group: 'tx', desig: 'TR1', kind: 'item',
  // What a drag on its handles may size or turn (grips.js)
  grips: { rot: true },
  params: [
    { k: 'mva', label: 'Rating', unit: 'MVA', min: 1, max: 2000, step: 1, def: () => 60 },
    { k: 'hv', label: 'HV winding', unit: 'kV', min: 1, max: 800, step: 1, def: c => c.kv || 132 },
    { k: 'lv', label: 'LV winding', unit: 'kV', min: 0.4, max: 765, step: 0.1, def: () => 33 },
    { k: 'vector', label: 'Vector group', text: true, def: (c, P) => txVector(P.hv, P.lv), tip: 'From 220 kV with an LV of 66 kV or more the default is an autotransformer, YNa0d11. A third group starting with d (a delta tertiary) draws its bushings.' },
    { k: 'tv', label: 'Tertiary winding', unit: 'kV', min: 0, max: 66, step: 0.05, def: (c, P) => P.hv >= 330 ? 15.75 : 11, when: P => hasTert(P.vector), tip: 'Brought out on three bushings at the -y end of the cover. 0 leaves a buried stabilising tertiary.' },
    COOLING,
    { k: 'L', label: 'Tank length', unit: 'm', min: 1, max: 20, step: 0.05, def: (c, P) => txDefaults(P.mva, P.hv).L, tip: 'Follows the rating, and is never so short that the HV bushings lose their phase to phase spacing.' },
    { k: 'W', label: 'Tank width', unit: 'm', min: 0.8, max: 8, step: 0.05, def: (c, P) => txDefaults(P.mva).W },
    { k: 'H', label: 'Tank height', unit: 'm', min: 0.8, max: 8, step: 0.05, def: (c, P) => txDefaults(P.mva).H },
    { k: 'hvS', label: 'HV bushing spacing', unit: 'm', min: 0.3, max: 6, step: 0.05, def: (c, P) => r2(Math.min(P.L / 2 - 0.9, hvGap(P.hv))), tip: 'Centre to centre of the HV bushings. The default keeps the phase to phase clearance N between their terminals.' },
    { k: 'lvS', label: 'LV bushing spacing', unit: 'm', min: 0.2, max: 4, step: 0.05, def: (c, P) => r2(Math.min(P.L / 2 - 0.7, Math.max(0.35 + P.lv / 140, bushGap(P.lv)))) },
    { k: 'hvTerm', label: 'HV connection', opts: [['bush', 'Open bushings'], ['cable', 'Cable connection']], def: () => 'bush', tip: '', tipOpts: {
      bush: 'outdoor air bushings (IEC 60137) taking a strung or tubular connection from the bay, its arresters beside them.',
      cable: 'the HV cables come up into the tank: a cable box to 52 kV, above that an oil-filled or plug-in cable connection per phase (EN 50299). The bay ends at a cable sealing end.' } },
    { k: 'lvTerm', label: 'LV connection', opts: [['auto', 'Cable up to 36 kV, else open bushings'], ['cable', 'Cable connection'], ['bush', 'Open bushings']], def: () => 'auto', tip: '', tipOpts: {
      auto: 'a distribution LV (11 to 33 kV) usually goes to its switchgear by cable, which also keeps the transformer road clear of live conductors; 66 kV and up is open.',
      cable: 'a cable box to 52 kV (EN 50180 bushings inside), its arresters on the tank; above that an oil-filled or plug-in cable connection per phase (EN 50299). The LV bay ends at a sealing end.',
      bush: 'outdoor air bushings taking a strung connection; the LV bay ends at its arresters and a landing gantry that carries the span over the road.' } },
    { k: 'oil', label: 'Oil volume', unit: 'L', min: 0, max: 300000, step: 100, def: (c, P) => txOil(P.mva, P.hv, P.lv, P.vector), tip: 'Sets the fire separation IEC 61936-1 asks for (3 m from 1000 L up to 15 m from 45000 L) and what the bund must hold.' },
    { k: 'radN', label: 'Radiator banks per end', min: 0, max: 6, step: 1, def: (c, P) => P.mva < 10 ? 1 : P.mva < 100 ? 2 : 3 },
    { k: 'z', label: 'Impedance', unit: '%', min: 2, max: 30, step: 0.1, def: (c, P) => txZ(P.mva, P.hv), tip: 'Short-circuit impedance on the ONAN rating. Typical: 8 to 12 % for a 132 kV unit, 12 to 16 % at 400 kV.' },
    { k: 'oltc', label: 'Tap changer', opts: [['oltc', 'On-load tap changer'], ['detc', 'Off-circuit tap changer']], def: () => 'oltc', tip: '', tipOpts: {
      oltc: 'in the tank, its head on the cover, with a drive shaft to the motor drive cabinet and its own conservator compartment.',
      detc: 'a hand wheel on the tank side, turned with the transformer off.' } },
    { k: 'taps', label: 'Tap range', text: true, def: () => '+/-10 %, 17 positions' },
    BUNDM, FILL, WATER,
    { k: 'bundD', label: 'Bund depth', unit: 'm', min: 0, max: 4, step: 0.05, def: (c, P) => bundDepth(txDims(P)), tip: 'Depth of the pit from ground. The default holds 110% of the oil and the water allowance in its open space, and is at least 0.9 m.' },
    FW, FWTO, fwHParam(txDims),
  ],
  build(P) {
    const g = new Geo(), D = txDims(P), G = oilGeom(D), { L, W } = P, zc = G.zc, term = {};
    const cable = lvCable(P), hvc = hvCable(P);
    oilUnit(g, D, G);
    bund(g, D, G);
    // HV: open bushings on the +x side, horns facing out over the bay, or a cable connection on
    // the +x wall; the neutral beside them
    let hvBox = null;
    if (hvc) {
      hvBox = cableConn(g, P, G, 1, P.hv, P.hvS, false);
      term.hv = hvBox.term;
      term.hvCable = hvBox.entry;
    } else term.hv = [-1, 0, 1].map(i => bushing(g, W / 2 - 0.5, i * P.hvS, zc, P.hv, { mul: 1.12, dir: [1, 0], ct: true }));
    // (an autotransformer's neutral is brought out on a 36 kV bushing)
    const hn = hvNeutral(P.vector) ? { x: W / 2 - 0.45, y: -Math.min(L / 2 - 0.35, P.hvS + 0.75), kv: isAuto(P.vector) ? 36 : Math.min(P.hv * 0.3, 72.5) } : null;
    if (hn) term.n = bushing(g, hn.x, hn.y, zc, hn.kv, { mul: 0.7, dir: [1, 0], ct: true, ctDir: [0, -1] });
    const tr = tertRow(P);
    if (tr) term.tv = tr.xs.map(x => bushing(g, x, tr.y, zc, Math.max(12, P.tv * 1.5), { mul: 1.0, horns: false }));
    // LV: a cable connection on the -x wall with its cables down into a duct (its arresters on the
    // tank by an air box), or open bushings
    let lvc = null, lvBox = null;
    if (cable) {
      lvBox = cableConn(g, P, G, -1, P.lv, P.lvS, true);
      term.lv = lvBox.term;
      term.lvCable = lvBox.entry;
      lvc = lvBox.lvc;
    } else {
      term.lv = [-1, 0, 1].map(i => bushing(g, -W / 2 + 0.45, i * P.lvS, zc, P.lv, { mul: 1.2, dir: [-1, 0], ct: true }));
    }
    const ln = lvNeutral(P.vector) && !cable ? { x: -W / 2 + 0.45, y: -Math.min(L / 2 - 0.35, P.lvS + 0.7), kv: Math.min(P.lv * 0.3, 36) } : null;
    if (lvNeutral(P.vector)) term.ln = cable ? [-W / 2 - 0.45, -(P.lvS + 0.3), term.lv[0][2]] : bushing(g, ln.x, ln.y, zc, ln.kv, { mul: 0.7, dir: [-1, 0] });
    let oltcAt = null;
    if (P.oltc === 'detc') {
      // Off-circuit changer: a hand wheel box on the +x wall, its cover on the tank
      g.box(W / 2 + 0.1, -L * 0.05, G.zb + 1.3, 0.2, 0.3, 0.3, 'cab');
    } else {
      /* In-tank on-load tap changer: its head on the cover (the diverter's oil compartment and the
         selector are inside the tank), a horizontal shaft to a bevel gear at the cover edge, a
         vertical shaft down the +x wall to the motor drive cabinet (its bottom about 1.2 m up),
         and its own pipe with the protective relay to the conservator's tap changer compartment. */
      // (beside an HV cable box on the +x wall rather than behind it)
      const hx = W / 2 - 1.5, hy = hvBox && hvBox.air ? -Math.min(L / 2 - 0.45, hvBox.box + 0.5) : P.hvS / 2;
      oltcAt = { hx, hy };
      boltCircle(g, [hx, hy, zc + 0.18], 0.277, 12);
      g.cyl(hx, hy, zc, 0.32, 0.18, 'tank');
      g.cyl(hx, hy, zc + 0.18, 0.22, 0.12, 'tank');
      g.cylAx([hx + 0.3, hy, zc + 0.12], [W / 2 + 0.06, hy, zc + 0.12], 0.025, 'steel');
      g.box(W / 2 + 0.12, hy, zc, 0.16, 0.16, 0.2, 'tank');                 // bevel gear
      g.cylAx([W / 2 + 0.12, hy, zc], [W / 2 + 0.12, hy, G.zb + 1.75], 0.025, 'steel');
      g.box(W / 2 + 0.3, hy, G.zb + 0.55, 0.45, 0.7, 1.2, 'cab');
      tapDrive(g, W, hx, hy, zc, G.zb);
      const yo = G.cy + G.clen / 2 - 0.3;
      const zr = Math.min(zc + 0.75, G.cz - G.cr - 0.12);
      g.tube([[hx, hy, zc + 0.3], [hx, hy, zr], [G.cx, yo, zr], [G.cx, yo, G.cz - G.cr + 0.02]], 0.03, 'tank');
      g.box(hx, hy, zc + 0.42, 0.2, 0.2, 0.18, 'cab');                       // its protective relay
    }
    // Marshalling (control) cabinet on the -x wall
    const mb = marshallingBox(g, W, L, G.zb + 0.5);
    fittings(g, P, D, G, { hvBox, lvBox, cable, hvc, hn, ln, tr, oltcAt });
    const tops = term.hv.concat(term.lv).map(t => t[2]);
    return {
      prims: g.p, term, mb, lowZ: Math.min(...tops) - 0.3,
      foot: { x: W / 2 + Math.max(lvBox ? lvBox.ext : 0.6, hvBox ? hvBox.ext : 0.6), y: L / 2 + G.radD + 0.5 },
      bund: bundOut(D, G), mass: massOf(P.oil, false),
      cable: { lv: cable, lvc, hv: hvc }, consTop: G.consTop,
      route: { dir: [-1, 0], x: -(G.bx + WT), w: W + 0.6 },   // rolled out on its rails towards -x
    };
  },
});

/* The tap changer's drive in close detail: the head's lifting eyes, universal couplings on both
   shafts and their guard over the cover, the bevel gear's casting, and the motor drive cabinet with its
   door, hood, tap position window and dial, hand crank socket and glands. */
function tapDrive(g, W, hx, hy, zc, zb) {
  const d = new Detail(g), xg = W / 2 + 0.12, up = [0, 0, 1], X = [1, 0, 0], zs = zc + 0.12, xf = W / 2 + 0.525;
  d.rev([hx, hy, zc + 0.18], up, [[0, 0.3], [0.03, 0.3], [0.03, 0.225], [0.09, 0.22], [0.125, 0.19], [0.14, 0.12], [0.14, 0]], 'tank');
  for (const s of [-1, 1]) d.box(hx, hy + s * 0.13, zc + 0.3, 0.05, 0.014, 0.07, 'steel');
  for (const x of [hx + 0.36, W / 2 - 0.02]) d.rev([x, hy, zs], X, [[0, 0], [0, 0.036], [0.05, 0.036], [0.055, 0.026], [0.07, 0.026], [0.075, 0.036], [0.1, 0.036], [0.1, 0]], 'brass', 16);
  for (const z of [zc - 0.14, zb + 1.8]) d.rev([xg, hy, z], up, [[0, 0], [0, 0.036], [0.05, 0.036], [0.055, 0.026], [0.07, 0.026], [0.075, 0.036], [0.1, 0.036], [0.1, 0]], 'brass', 16);
  d.rev([xg - 0.11, hy, zs], X, [[0, 0], [0, 0.07], [0.03, 0.075], [0.03, 0.09], [0.045, 0.09]], 'tank', 20);
  d.cyl(xg, hy, zc + 0.2, 0.05, 0.02, 'steelw');
  for (const z of [zc - 0.55, zb + 2.0]) if (z > zb + 1.95 && z < zc - 0.3) d.box(W / 2 + 0.07, hy, z, 0.14, 0.09, 0.03, 'steel');   // shaft bearings
  hatch(g, [xf, hy, zb + 0.6], X, 0.64, 1.08);
  d.box(W / 2 + 0.31, hy, zb + 1.75, 0.53, 0.78, 0.03, 'cab');
  d.box(W / 2 + 0.31, hy, zb + 1.78, 0.4, 0.6, 0.02, 'cab');
  const F = face(g, [xf + 0.027, hy, zb], X);
  F.panel(-0.04, 1.14, 0.3, 0.34, 0, 0.008, 'steelw');
  F.panel(-0.04, 1.155, 0.27, 0.31, 0.008, 0.004, 'glass');
  dial(g, [xf + 0.043, hy - 0.04, zb + 1.33], X, 0.1);
  F.panel(-0.04, 1.17, 0.12, 0.05, 0.012, 0.004, 'sign');                                  // operation counter
  d.cylAx([W / 2 + 0.3, hy + 0.35, zb + 1.2], [W / 2 + 0.3, hy + 0.375, zb + 1.2], 0.03, 'steelw');   // hand crank socket
  for (const v of [-0.18, -0.06, 0.06, 0.18]) gland(g, W / 2 + 0.3, hy + v, zb + 0.55, 0.02);
  for (const v of [-0.06, 0.06]) d.tube(roundedRun([[W / 2 + 0.3, hy + v, zb + 0.55], [W / 2 + 0.3, hy + v, ZP + 0.12], [W / 2 + 0.42, hy + v, ZP]], 0.2), 0.018, 'cable');
}

/* ---- The fittings of a power transformer (IEC 60076-22-7, makers' outline drawings) ---------
   What every maker's unit carries besides its tank, cooling and bushings, placed so that it
   clears what stands on the cover and walls at any rating and voltage:
     base        a skid base: two skid beams over the rails with end cross members, haulage eyes
                 at their ends and a rail clamp at each (the unit is skidded on its rails and
                 clamped there), under the tank's bottom plate
     cover       the Buchholz relay in its pipe with a shut-off valve each side and its gas
                 sampling pipe down to a sampling box at hand height, the pressure relief device
                 with its directional shield and a discharge pipe down the +x wall into the bund,
                 thermometer pockets for the oil and winding temperature indicators, the
                 conservator's filler cap, drain valve and lifting eyes
     walls       the drain valve with a sampling valve beside it and the bottom filter valve at
                 the +y end of the -x wall, an online gas in oil (DGA) monitor on its own valve
                 from 40 MVA, the top filter valve diagonally opposite, a fixed ladder to the
                 cover behind a lockable guard, the rating plate, conduits from the cover devices
                 to the marshalling cabinet, whose door has a window over the oil and winding
                 temperature indicators */
function fittings(g, P, D, G, o) {
  const d = new Detail(g), { W, L, H } = P, { zb, zt, zc } = G;
  const trR = kv => 0.2 + kv / 1500;          // a bushing turret's radius (bushing())
  // What stands on the cover, as circles in plan, for placing what still has to go there
  const obst = [[0, -L * 0.29, 0.3]];                                              // inspection cover
  if (!o.hvc) for (const i of [-1, 0, 1]) obst.push([W / 2 - 0.5, i * P.hvS, trR(P.hv) + 0.12]);
  if (o.hn) obst.push([o.hn.x, o.hn.y, trR(o.hn.kv) + 0.12]);
  if (!o.cable) for (const i of [-1, 0, 1]) obst.push([-W / 2 + 0.45, i * P.lvS, trR(P.lv) + 0.12]);
  if (o.ln) obst.push([o.ln.x, o.ln.y, trR(o.ln.kv) + 0.1]);
  if (o.tr) for (const x of o.tr.xs) obst.push([x, o.tr.y, trR(Math.max(12, P.tv * 1.5)) + 0.1]);
  if (o.oltcAt) obst.push([o.oltcAt.hx, o.oltcAt.hy, 0.42], [o.oltcAt.hx + 0.6, o.oltcAt.hy, 0.12]);
  const over = Math.abs(G.cx) + G.cr * 0.3 <= W / 2;
  if (over) for (const s of [-1, 1]) for (const sx of [-1, 1]) obst.push([G.cx + sx * G.cr * 0.55, G.cy + s * G.clen * 0.32, 0.1]);
  const bp = buchholzPipe(D, G);
  obst.push([bp.xp, bp.yp, 0.12]);
  // The free spot on the cover nearest a wanted one (r its radius), kept inside the cover's edge
  const spot = (x0, y0, r) => {
    let best = null;
    for (let dy = 0; dy <= L && !(best && dy >= best.e); dy += 0.05) for (const sy of dy ? [-1, 1] : [1]) for (let dx = 0; dx <= W; dx += 0.05) for (const sx of dx ? [-1, 1] : [1]) {
      const x = x0 + sx * dx, y = y0 + sy * dy, e = Math.hypot(dx, dy);
      if (best && e >= best.e) continue;
      if (Math.abs(x) > W / 2 - r - 0.05 || Math.abs(y) > L / 2 - r - 0.05) continue;
      if (obst.some(([ox, oy, or]) => Math.hypot(x - ox, y - oy) < or + r)) continue;
      best = { x, y, e };
    }
    if (best) obst.push([best.x, best.y, r]);
    return best;
  };

  // Skid base: bottom plate, skid beams over the rails, end cross members
  const ry = railY(L), zs = ZP + 0.12, hs = zb - 0.04 - zs;
  g.box(0, 0, zb - 0.04, W + 0.1, L + 0.1, 0.04, 'tank');
  for (const s of [-1, 1]) {
    g.box(0, s * ry, zs, W + 0.1, 0.3, hs, 'tank');
    g.box(s * (W / 2 - 0.05), 0, zs, 0.2, L + 0.1, hs, 'tank');
    for (const sx of [-1, 1]) {
      // Haulage eye at each end of the beam, and a rail clamp bolted down beside the beam
      const xe = sx * (W / 2 + 0.05);
      d.box(xe + sx * 0.06, s * ry, zs + 0.02, 0.12, 0.04, hs - 0.04, 'steel');
      d.cylAx([xe + sx * 0.08, s * ry - 0.03, zs + hs / 2], [xe + sx * 0.08, s * ry + 0.03, zs + hs / 2], 0.035, 'steelw');
      const xc = sx * (W / 2 - 0.45);
      g.box(xc, s * (ry + 0.2), ZP, 0.3, 0.1, 0.14, 'steel');
      d.box(xc, s * (ry + 0.12), ZP + 0.14, 0.3, 0.08, 0.02, 'steel');
      for (const u of [-0.1, 0.1]) bolt(g, [xc + u, s * (ry + 0.22), ZP + 0.14], undefined, 0.012);
    }
  }

  // The tank wall's bays between its stiffeners (oilUnit spaces them the same way)
  const nr = Math.max(2, Math.floor(L / 1.1)), sp = (L - 0.3) / nr;
  const bays = Array.from({ length: nr }, (_, i) => -L / 2 + 0.15 + (i + 0.5) * sp);
  const near = y => bays.reduce((a, b) => Math.abs(b - y) < Math.abs(a - y) ? b : a);
  // Rating plate on the +x wall, in the bay nearest where a reactor's stands: blue enamel, its
  // rows of figures and the connection diagram
  const rp = [W / 2 + 0.012, near(-L * 0.2), zb + 1.3];
  const zp = Math.min(zt - 0.4, zb + 1.55);
  ratingPlate(g, [W / 2 + 0.004, rp[1], zp], [1, 0, 0], 0.4, 0.54);
  // Over it, the transformer's name and tag, to be read from the road
  if (zt - zp >= 0.7) placard(g, [W / 2 + 0.002, rp[1], zp + 0.44], [1, 0, 0], 0.6, 0.2, 'label');

  // Buchholz relay in its pipe, as low as keeps it under the conservator: the cast housing with
  // a sight window each side and the terminal box on top, a shut-off valve on the riser from the
  // cover and one towards the conservator where the pipe has room, and the gas sampling pipe
  // down to a box at hand height beside the marshalling cabinet
  // Low on the -x wall: clear of conservator legs on the ground and of an LV cable connection
  // (its box, supports and arresters' earth lead, or its enclosures and their brackets)
  const legY = over ? [] : [-1, 1].map(s => G.cy + s * G.clen * 0.32);
  const lvSpan = o.lvBox ? (o.lvBox.air ? Math.max(o.lvBox.box, P.lvS + 0.8) : o.lvBox.box) + 0.25 : 0;
  const clearOfLegs = y => legY.every(v => Math.abs(y - v) > 0.35) && Math.abs(y) > lvSpan;
  {
    const { pB, pC, xp, yp } = bp, ax = pC.map((v, i) => v - pB[i]), len = Math.hypot(...ax), u = ax.map(v => v / len);
    const at = t => pB.map((v, i) => v + u[i] * t);
    const zTop = G.cz - G.cr - 0.2, tMax = u[2] > 1e-6 ? (zTop - pB[2]) / u[2] : len;
    const t = Math.max(0.16, Math.min(len * 0.45, tMax, len - 0.3)), m = at(t), yaw = Math.atan2(u[1], u[0]);
    g.box(m[0], m[1], m[2] - 0.1, 0.26, 0.17, 0.2, 'cab', yaw);
    d.cylAx(at(t - 0.15), at(t - 0.13), 0.1, 'steel');
    d.cylAx(at(t + 0.13), at(t + 0.15), 0.1, 'steel');
    g.box(m[0], m[1], m[2] + 0.1, 0.16, 0.13, 0.07, 'cab', yaw);                          // terminal box
    const nx = [-u[1], u[0]], nl = Math.hypot(...nx) || 1;
    for (const s of [-1, 1]) d.cylAx([m[0] + s * nx[0] / nl * 0.085, m[1] + s * nx[1] / nl * 0.085, m[2]], [m[0] + s * nx[0] / nl * 0.1, m[1] + s * nx[1] / nl * 0.1, m[2]], 0.045, 'glass');
    d.cyl(m[0], m[1], m[2] + 0.17, 0.012, 0.05, 'brass');                                  // gas release valve
    // Shut-off valves: a gate valve on the riser, a butterfly valve towards the conservator
    g.cyl(xp, yp, G.zc + 0.06, 0.07, 0.08, 'steel');
    d.cylAx([xp, yp, G.zc + 0.1], [xp + 0.12, yp, G.zc + 0.1], 0.01, 'steel');
    d.box(xp + 0.12, yp, G.zc + 0.08, 0.02, 0.16, 0.03, 'valve');
    const tv = t + 0.3, v = at(tv);
    if (tv < len - 0.12 && v[2] + 0.14 < G.cz - G.cr) {
      g.cylAx(at(tv - 0.03), at(tv + 0.03), 0.075, 'steel');
      d.cylAx([v[0], v[1], v[2] + 0.07], [v[0], v[1], v[2] + 0.12], 0.01, 'steel');
      d.box(v[0], v[1], v[2] + 0.12, 0.03, 0.16, 0.02, 'valve', yaw);
    }
    // Gas sampling pipe: along the cover to its -x edge, down the wall beside the cabinet
    let yg = -L / 2 + 1.18;
    while (!clearOfLegs(yg) && yg < L / 2 - 1) yg += 0.1;
    const xw = -W / 2 - 0.16, xs = Math.max(-W / 2 + 0.07, m[0] - 0.2);
    d.tube(roundedRun([[m[0], m[1], m[2] + 0.2], [xs, m[1], m[2] + 0.2], [xs, m[1], zc + 0.04], [-W / 2 + 0.07, m[1], zc + 0.04], [-W / 2 + 0.07, yg, zc + 0.04], [xw, yg, zc + 0.04], [xw, yg, 1.55]], 0.06), 0.008, 'cu');
    g.box(xw - 0.03, yg, 1.2, 0.12, 0.2, 0.3, 'cab');
    d.cyl(xw - 0.03, yg, 1.15, 0.012, 0.05, 'brass');
  }

  // Pressure relief device (a larger one on a large unit) with its shield and discharge pipe
  {
    const big = (P.oil || 0) > 40000, rr = big ? 0.15 : 0.11;
    const pr = spot(W / 2 - 0.2, L / 2 - 0.25, rr + 0.12) || spot(0, L / 2 - 0.4, rr + 0.12);
    if (pr) {
      const { x, y } = pr;
      g.cyl(x, y, zc, rr + 0.04, 0.05, 'tank');
      boltCircle(g, [x, y, zc + 0.05], rr + 0.015, big ? 12 : 8);
      g.cyl(x, y, zc + 0.05, rr, 0.12, 'paint');
      d.cyl(x, y, zc + 0.17, 0.02, 0.06, 'warn');                                         // operation indicator pin
      d.box(x - rr - 0.05, y, zc + 0.06, 0.1, 0.1, 0.08, 'cab');                         // alarm switch
      // The shield round it, opening to +x, and the pipe from it down the +x wall
      const zs1 = zc + 0.36, xo = W / 2 + 0.2, yo = L / 2 - 0.08;
      g.cyl(x, y, zc + 0.05, rr + 0.09, 0.31, 'tank').bore = rr + 0.07;
      g.cyl(x, y, zs1 - 0.02, rr + 0.09, 0.02, 'tank');
      // Out of the shield towards the +y end, or across to the +x edge, whichever passes clear
      const segClear = (a, b) => obst.every(([ox, oy, or]) => {
        if (Math.hypot(ox - x, oy - y) < 1e-6) return true;
        const vx = b[0] - a[0], vy = b[1] - a[1], l2 = vx * vx + vy * vy || 1, t = Math.max(0, Math.min(1, ((ox - a[0]) * vx + (oy - a[1]) * vy) / l2));
        return Math.hypot(a[0] + t * vx - ox, a[1] + t * vy - oy) > or - 0.05;
      });
      const alongY = segClear([x, y], [x, yo]) && segClear([x, yo], [xo, yo]);
      const run = alongY ? [[x, y + rr + 0.09, zc + 0.2], [x, yo, zc + 0.2], [xo, yo, zc + 0.2]] : [[x + rr + 0.09, y, zc + 0.2], [xo, y, zc + 0.2], [xo, yo, zc + 0.2]];
      g.tube(roundedRun(run.concat([[xo, yo, zc + 0.05], [xo, yo, zb + 0.35], [xo + 0.2, yo, zb + 0.2]]), 0.15), 0.045, 'tank');
      d.cylAx([xo + 0.2, yo, zb + 0.2], [xo + 0.25, yo, zb + 0.17], 0.055, 'galv');      // bird screen at its outlet
      for (const z of [zt - 0.6, (zb + zt) / 2, zb + 0.6]) d.box(W / 2 + 0.1, yo, z, 0.2, 0.04, 0.04, 'steel');
    }
  }

  // Thermometer pockets for the oil and winding temperature indicators, and the conduits from
  // the cover devices to the marshalling cabinet (at the -y end of the -x wall)
  const ycab = 0.6 - L / 2, xc = -W / 2 - 0.3, zcab = zb + 0.5;
  {
    const pk = [spot(-W / 2 + 0.35, -L / 2 + 0.6, 0.08), spot(-W / 2 + 0.35, -L / 2 + 0.95, 0.08)].filter(Boolean);
    const xr = -W / 2 + 0.04, yd = ycab + 0.32, zr = zc + 0.03;
    for (const q of pk) {
      g.cyl(q.x, q.y, zc, 0.05, 0.1, 'steel');
      d.cyl(q.x, q.y, zc + 0.1, 0.035, 0.05, 'brass').hex = true;
      d.tube([[q.x, q.y, zc + 0.15], [q.x, q.y, zr + 0.06], [xr + 0.03, q.y, zr + 0.06], [xr + 0.03, yd + 0.06, zr + 0.06]], 0.005, 'cu');
    }
    // The run along the -x edge of the cover from the Buchholz relay, over the edge and down
    const y1 = Math.max(yd + 0.2, bp.yp);
    d.tube(roundedRun([[bp.xp, y1, zr], [xr, y1, zr], [xr, yd, zr], [-W / 2 - 0.16, yd, zr], [-W / 2 - 0.16, yd, zcab + 1.48]], 0.1), 0.02, 'galv');
    for (const z of [zt - 0.5, zcab + 1.7]) if (z > zcab + 1.55) d.box(-W / 2 - 0.08, yd, z, 0.16, 0.05, 0.04, 'steel');
    // The cabinet's window over the temperature indicators
    const xf = xc - 0.254;
    d.box(xf - 0.004, ycab, zcab + 0.78, 0.008, 0.5, 0.3, 'steelw');
    d.box(xf - 0.009, ycab, zcab + 0.8, 0.004, 0.46, 0.26, 'glass');
    for (const s of [-1, 1]) dial(g, [xf - 0.001, ycab + s * 0.11, zcab + 0.93], [-1, 0, 0], 0.08);
  }

  let topValve = null;
  // Valves at the +y end of the -x wall: drain, sampling, bottom filter; a DGA monitor from 40 MVA
  {
    // In the wall's bays, clear of conservator legs on the ground
    const bay = (y, not = []) => bays.filter(b => clearOfLegs(b) && not.every(n => Math.abs(b - n) > 0.3)).sort((a, b) => Math.abs(a - y) - Math.abs(b - y))[0];
    const yv = bay(L / 2 - 0.75), x0 = -W / 2, zv = zb + 0.22;
    const valve = (y, z, r, len) => {
      g.cylAx([x0, y, z], [x0 - len, y, z], r, 'steel');
      d.cylAx([x0 - 0.03, y, z], [x0 - 0.05, y, z], r + 0.035, 'steel');
      boltCircle(g, [x0 - 0.05, y, z], r + 0.015, 4, [-1, 0, 0], 0.01);
      d.cylAx([x0 - len, y, z], [x0 - len - 0.03, y, z], r + 0.03, 'steelw');            // blanking plug
      d.cylAx([x0 - len * 0.55, y, z + r], [x0 - len * 0.55, y, z + r + 0.08], 0.01, 'steel');
      handWheel(d, [x0 - len * 0.55, y, z + r + 0.085], 0.075);
    };
    if (yv != null) {
      valve(yv, zv, 0.045, 0.24);
      d.cylAx([x0, yv - 0.16, zv - 0.06], [x0 - 0.12, yv - 0.16, zv - 0.06], 0.012, 'brass');   // sampling valve
      d.cylAx([x0 - 0.12, yv - 0.16, zv - 0.06], [x0 - 0.14, yv - 0.16, zv - 0.06], 0.02, 'steelw');
    }
    const yd = P.mva >= 40 && yv != null ? bay(yv - 0.6, [yv, -L / 2 + 0.6, -L / 2 + 1.18]) : null;
    if (yd != null) {
      valve(yd, zb + 0.4, 0.03, 0.12);
      g.box(x0 - 0.26, yd, zb + 0.28, 0.24, 0.26, 0.36, 'paint');
      d.box(x0 - 0.38, yd, zb + 0.48, 0.005, 0.12, 0.08, 'glass');                       // display
      d.tube(roundedRun([[x0 - 0.26, yd, zb + 0.64], [x0 - 0.26, yd, zb + 0.75], [x0 - 0.04, yd, zb + 0.75], [x0 - 0.04, yd, zt - 0.45]], 0.06), 0.01, 'galv');
    }
    // Top filter valve diagonally opposite, on the +x wall at the -y end
    const yt = bays[0], zf = zt - 0.48;
    topValve = !o.hvBox || Math.abs(yt) > o.hvBox.box + 0.25 ? yt : null;
    if (topValve != null) {
      g.cylAx([W / 2, yt, zf], [W / 2 + 0.2, yt, zf], 0.04, 'steel');
      d.cylAx([W / 2 + 0.2, yt, zf], [W / 2 + 0.23, yt, zf], 0.07, 'galv');
      d.cylAx([W / 2 + 0.11, yt, zf + 0.04], [W / 2 + 0.11, yt, zf + 0.1], 0.01, 'steel');
      handWheel(d, [W / 2 + 0.11, yt, zf + 0.105], 0.075);
    } else {
      // On the cover, near the -y end of the +x side
      const q = spot(W / 2 - 0.3, -(L / 2 - 0.3), 0.1);
      if (q) {
        g.cyl(q.x, q.y, zc, 0.045, 0.2, 'steel');
        d.cyl(q.x, q.y, zc + 0.2, 0.075, 0.03, 'galv');
        handWheel(d, [q.x, q.y, zc + 0.106], 0.07);
      }
    }
  }

  // Conservator: lifting eyes and filler cap on top, drain valve under its -y end
  {
    const { cx, cy, cz, cr, clen } = G, ce0 = cy - clen / 2;
    for (const s of [-1, 1]) {
      g.box(cx, cy + s * clen * 0.4, cz + cr - 0.02, 0.025, 0.16, 0.12, 'steel');
      d.cylAx([cx - 0.02, cy + s * clen * 0.4, cz + cr + 0.06], [cx + 0.02, cy + s * clen * 0.4, cz + cr + 0.06], 0.03, 'steelw');
    }
    g.cyl(cx, cy - clen * 0.15, cz + cr - 0.04, 0.06, 0.09, 'steel');
    d.cyl(cx, cy - clen * 0.15, cz + cr + 0.05, 0.075, 0.03, 'brass');
    d.tube([[cx, ce0 + 0.25, cz - cr], [cx, ce0 + 0.25, cz - cr - 0.14]], 0.022, 'steel');
    d.cylAx([cx - 0.07, ce0 + 0.25, cz - cr - 0.16], [cx + 0.07, ce0 + 0.25, cz - cr - 0.16], 0.03, 'steel');
  }

  // Fixed ladder to the cover on the +x wall, behind a lockable guard, where the wall has room:
  // clear of the tap changer's drive and cabinet, the rating plate, the top filter valve, the
  // lifting lugs and jacking pads, and with its top clear of the bushing turrets
  if (H >= 1.8 && !o.hvBox) {
    const busy = [[rp[1], 0.3]];
    if (topValve != null) busy.push([topValve, 0.15]);
    if (o.oltcAt) busy.push([o.oltcAt.hy, 0.4]);
    if (P.oltc === 'detc') busy.push([-L * 0.05, 0.2]);
    const turrets = [];
    for (const i of [-1, 0, 1]) turrets.push([W / 2 - 0.5, i * P.hvS, trR(P.hv)]);
    if (o.hn) turrets.push([o.hn.x, o.hn.y, trR(o.hn.kv)]);
    let yl = null;
    for (let y = L / 2 - 0.8; y >= -(L / 2 - 0.8); y -= 0.05) {
      if (busy.some(([b, w]) => Math.abs(y - b) < w + 0.25)) continue;
      if (turrets.some(([tx, ty, tr]) => Math.hypot(W / 2 + 0.2 - tx, y - ty) < tr + 0.45)) continue;
      yl = y; break;
    }
    if (yl != null) {
      const xl = W / 2 + 0.2, z0 = zb + 0.15, z1 = zc + 0.9;
      for (const s of [-1, 1]) {
        g.box(xl, yl + s * 0.2, z0, 0.06, 0.02, z1 - z0, 'galv');
        g.box(xl - 0.08, yl + s * 0.2, z0, 0.16, 0.02, 0.05, 'galv');
      }
      for (let z = z0 + 0.25; z < z1 - 0.95; z += 0.3) d.cylAx([xl, yl - 0.2, z], [xl, yl + 0.2, z], 0.012, 'galv');
      for (const z of [zt - 0.4, zb + 0.8]) for (const s of [-1, 1]) d.box(W / 2 + 0.08, yl + s * 0.2, z, 0.16, 0.04, 0.04, 'steel');
      // The guard: a hinged plate over the lower rungs, its padlock and its do-not-climb sign
      const zg = Math.min(z0 + 1.9, zt - 0.3);
      g.box(xl + 0.06, yl, z0 + 0.1, 0.02, 0.46, zg - z0 - 0.1, 'galv');
      d.box(xl + 0.075, yl + 0.18, z0 + (zg - z0) * 0.5, 0.02, 0.04, 0.08, 'brass');
      placard(g, [xl + 0.072, yl, z0 + (zg - z0) * 0.62], [1, 0, 0], 0.3, 0.45, 'climb');
    }
  }
}
