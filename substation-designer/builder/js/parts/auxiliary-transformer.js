/* Auxiliary transformer (aux): one component of the library, in a file of its own (library.js gathers them).
   Its tank, cover and fittings, with the makers' tables they follow, are in small-tank.js, which the
   earthing transformer uses too. */

import { roundedRun, rounded } from '../geo.js';
import { Detail, bolts, boltCircle, dial, gland, hatch, placard } from './detail.js';
import { rrect, steel, upn } from './shapes.js';
import { def, Geo, classOf, r2 } from './common.js';
import { bushing, ratingPlate, breather, handWheel } from './power.js';
import { auxDims, auxMass, tank, dinBushing, lvPalm, tapChanger, reliefValve, protectionRelay, gasRelay, drainValve, underbase, cableBox, floorDuct } from './small-tank.js';

/* ---- Auxiliary (station service) transformer -------------------------------------------------- */
/* A distribution-class transformer, 10 kVA to 5 MVA, as the makers build them (Schneider Minera, Fuji,
   Elsewedy, Efacec; Ellevio's and ENWL's ES322 specifications for a utility's fittings):

   - Hermetically sealed up to about 3.15 MVA and 36 kV: the tank is filled to the cover and its
     corrugated walls (fins about 45-55 mm apart) flex to take up the oil's expansion, so there is no
     conservator and no breather. Larger units, and 66 kV ones, have a conservator across the LV end
     with a Buchholz relay and a silica gel breather, and bolted-on panel radiators.
   - On the cover: the HV bushings (or, dead front, plug-in bushings inside an air-filled cable box on
     the HV end wall), the off-circuit tap changer (5 positions, padlocked), a pressure relief device,
     the filling pipe carrying the integral protection relay (gas, pressure, oil temperature and level
     in one body, DGPT2 / DMCR type) on a sealed unit, a thermometer pocket with a pointer thermometer
     from about 630 kVA, four lifting lugs.
   - LV side-wall bushings inside a flange-mounted LV cable box with a non-magnetic (aluminium) gland
     plate for the single-core cables, or an LV cabinet in its place with the main breaker and the
     station's feeders; no fins on that wall.
   - An underbase of two channels with jacking toes and hauling eyes, wheels that turn either way from
     1 MVA, two earthing terminals, a drain and sampling valve, the rating plate on the top frame.
   - Or dry: coils cast in resin, no oil, in a ventilated sheet steel enclosure. */

def({
  type: 'aux', name: 'Auxiliary transformer', short: 'Aux transformer', group: 'tx', desig: 'AT1', kind: 'item',
  // What a drag on its handles may size or turn (grips.js)
  grips: { rot: true },
  params: [{ k: 'kva', label: 'Rating', unit: 'kVA', min: 10, max: 5000, step: 10, def: () => 500, tip: 'Sizes the tank, its fins, the oil and the LV cables. Wheels come from 1000 kVA, a pointer thermometer and a terminal box from 630 kVA, a protection relay from 250 kVA.' },
    { k: 'hv', label: 'HV winding', unit: 'kV', min: 1, max: 66, step: 0.1, def: () => 33, tip: 'Sets the bushings, the HV cable box and the clearances. Above 36 kV the unit has a conservator.' },
    { k: 'mount', label: 'Mounting', opts: [['pad', 'On a plinth'], ['pole', 'On a pole']], def: () => 'pad', tip: 'A pole mount suits up to about 500 kVA: drop-out fuses on the cross-arm, a surge arrester from each HV bushing to earth. Up to 315 kVA the tank hangs from a bracket on the pole; a larger one stands on a braced platform.' },
    { k: 'hvTerm', label: 'HV connection', opts: [['cable', 'Cable box (dead front)'], ['bush', 'Open bushings']], def: () => 'cable', when: P => P.mount !== 'pole' && P.tank !== 'dry', tip: 'On a plinth the HV bushings stand under 2.4 m, within reach. A cable box keeps them dead front; open bushings need a fence round the unit.' },
    { k: 'lvTerm', label: 'LV connection', opts: [['box', 'Cable box'], ['cab', 'LV cabinet']], def: () => 'box', when: P => P.tank !== 'dry' || P.mount === 'pole', tip: 'The LV cables go straight to the station board from a cable box. A cabinet holds the main breaker and the outgoing feeders at the transformer; on a pole it hangs at working height.' },
    { k: 'tank', label: 'Construction', opts: [['auto', 'By size'], ['sealed', 'Hermetically sealed'], ['cons', 'Conservator'], ['dry', 'Dry type in an enclosure']], def: () => 'auto', when: P => P.mount !== 'pole',
      tip: 'A sealed unit is filled to the cover and its corrugated walls flex as the oil expands; makers build them up to about 3.15 MVA and 36 kV. Larger and 66 kV units, and some utilities, use a conservator with a breather and panel radiators. By size picks the usual one. A dry type has cast resin coils and no oil; it is usual up to 36 kV.' },
    { k: 'bund', label: 'Oil containment', opts: [['none', 'None'], ['wall', 'Low walls round the plinth']], def: () => 'none', when: P => P.mount !== 'pole' && P.tank !== 'dry', tip: 'Walls that hold 110 % of the oil, with a locked drain valve outside.' }],
  build(P) {
    const g = new Geo(), D = auxDims(P);
    return P.mount === 'pole' ? pole(g, P, D) : P.tank === 'dry' ? dry(g, P, D) : pad(g, P, D);
  },
});

/* ---- On a plinth ------------------------------------------------------------------------------ */
const ZP = 0.3;                                                    // plinth top over finished ground
export function pad(g, P, D) {
  const roll = P.kva >= 1000, wr = 0.075, ch = 0.1;
  const zb = ZP + (roll ? 2 * wr + 0.02 : 0) + ch, zt = ZP + D.Hc;
  const { L, W, fd, sealed } = D, open = P.hvTerm === 'bush', gapLo = sealed ? 0.14 : 0.55;
  // The LV wall carries no fins; the HV end has them when no cable box covers it
  const { d } = tank(g, D, { xc: 0, yc: 0, zb, zt, fins: open ? ['+v', '-v', '+u'] : ['+v', '-v'], gapLo });
  underbase(g, d, D, zb, ZP, ch, roll, wr);
  // ---- HV: open bushings on the cover, or plug-in bushings in an air-filled cable box on the +x end
  let hv, hvCable, xMax = L / 2 + (open && sealed ? fd * 0.8 : 0) + 0.08, yHalf = W / 2 + (sealed ? fd : D.radD);
  // Bushings in a row across the +x end if it fits, else along the cover from that end
  const across = 2 * D.pitch + 2 * D.rs + 0.06 <= W, along = open && D.din && !across;
  if (open) {
    if (D.din) {
      hv = [-1, 0, 1].map(i => across
        ? dinBushing(g, L / 2 - 0.08 - D.rs, i * D.pitch, zt, P.hv, true)
        : dinBushing(g, L / 2 - 0.1 - D.rs - (i + 1) * D.pitch, W * 0.1, zt, P.hv, true));
    } else hv = [-1, 0, 1].map(i => bushing(g, L / 2 - 0.3 - (i + 1) * D.pitch, 0, zt, P.hv, { mul: 1.05, turret: 0.1, dir: [0, 1] }));
  } else {
    const dx = 0.3 + P.hv * 0.006, w = Math.max(0.42, 3 * (0.11 + P.hv * 0.0045) + 0.1);
    const z1 = zt - 0.06, z0 = Math.max(ZP + 0.2, z1 - (0.55 + P.hv * 0.007)), h = z1 - z0, sp = (w - 0.12) / 3;
    const xb = cableBox(g, d, L / 2, 1, { dx, w, z0, z1 });
    placard(g, [L / 2 + dx + 0.022, 0, z0 + h * 0.62 + 0.07], [1, 0, 0], 0.2, 0.1, 'hv');
    d.tube([[L / 2 + 0.05, w / 2 + 0.005, z0 + 0.06], [L / 2 + 0.02, W / 2 + 0.01, z0 + 0.06]], 0.006, 'cu');   // bond to the tank
    hv = [-1, 0, 1].map(i => [xb, i * sp, r2(z0 + h * 0.7)]);
    hvCable = [-1, 0, 1].map(i => [xb, i * sp, z0]);
    for (const t of hvCable) g.cyl(t[0], t[1], z0 - 0.08, 0.035, 0.065, 'brass', 0.055);
    for (const t of hvCable) g.tube(roundedRun([[t[0], t[1], z0], [t[0], t[1], ZP - 0.1], [t[0] + 0.3, t[1], -0.6]], 0.24), 0.025, 'cable');
    floorDuct(d, xb, 0, 0.14, 2 * sp + 0.14, ZP);
    xMax = L / 2 + dx + 0.04; yHalf = Math.max(yHalf, w / 2 + 0.03);
  }

  // ---- LV: side-wall bushings in a flange-mounted cable box on the -x end, gland plate underneath
  // (an earthing transformer with no station service winding has none: P.noLv)
  const nC = D.four ? 1 : 3 * D.n + Math.max(1, Math.ceil(D.n / 2)), rC = D.four ? 0.016 + D.I / 25000 : 0.016;
  const wyL = Math.max(0.4, Math.min(W + 2 * fd, W * 0.85 + 0.1)), cols = Math.max(1, Math.floor((wyL - 0.08) / 0.075)), rows = Math.ceil(nC / cols);
  const dxL = Math.max(0.3, rows * 0.08 + 0.18), zl0 = zb + 0.22, zl1 = zt - 0.07, cab = !P.noLv && P.lvTerm === 'cab';
  let xMin = -L / 2 - 0.15, lv;
  if (cab) {
    const C = lvCabinet(g, d, D, { xw: -L / 2, z0: ZP, z1: zl1, wy: wyL });
    lv = C.lv; xMin = C.xMin; yHalf = Math.max(yHalf, C.w / 2 + 0.03);
  } else if (!P.noLv) {
    const xl = cableBox(g, d, -L / 2, -1, { dx: dxL, w: wyL, z0: zl0, z1: zl1 }), ends = [];
    for (let i = 0; i < nC; i++) {
      const r = Math.floor(i / cols), c = i % cols, inRow = Math.min(cols, nC - r * cols);
      const x = xl + (rows > 1 ? (r / (rows - 1) - 0.5) * (dxL - 0.14) : 0), y = (c - (inRow - 1) / 2) * 0.075;
      gland(g, x, y, zl0 - 0.012, rC * 1.1);
      (i === 0 ? g : d).tube(roundedRun([[x, y, zl0 - 0.04], [x, y, ZP - 0.1], [x - 0.3, y, -0.6]], 0.24), rC, 'cable');
      ends.push([x, y]);
    }
    const ys = Math.max(...ends.map(e => Math.abs(e[1]))), xs = ends.map(e => e[0]);
    floorDuct(d, xl, 0, Math.max(...xs) - Math.min(...xs) + 2 * rC + 0.05, 2 * ys + 2 * rC + 0.05, ZP);
    lv = [[xl, 0, r2((zl0 + zl1) / 2)]];
    xMin = -L / 2 - dxL - 0.04; yHalf = Math.max(yHalf, wyL / 2 + 0.03);
  }

  // ---- Fittings on the cover and the tank
  // (an earthing transformer: its neutral on a bushing of its own on the cover, by the LV end, and
  // on a free-breathing unit between the legs that carry the conservator over it)
  const nAt = P.neutral ? [-L / 2 + (along ? 0.11 : 0.16), !sealed ? 0 : along ? 0.12 - W / 2 : -Math.min(W * 0.3, W / 2 - 0.12)] : null;
  const fit = cover(g, d, P, D, { zt, x0: -L / 2, x1: L / 2, along, nAt });
  // Drain and sampling valve low on the LV end beside the cable box or under it; round the corner on the
  // side wall where a cabinet stands there
  if (cab) drainValve(d, [-L / 2 + 0.085, -W / 2, zb + 0.09], [0, -1, 0]);
  else { const beside = wyL / 2 + 0.07 < W / 2; drainValve(d, [-L / 2, beside ? wyL / 2 + 0.05 : W * 0.3, zb + (beside ? 0.09 : 0.08)], [-1, 0, 0]); }
  // Earthing terminals on the underbase at opposite corners, each with its tail to the earth grid
  for (const s of [-1, 1]) {
    const x = s * (L / 2 + 0.085), y = s * (W / 2 - 0.08);
    d.box(x, y, zb - ch + 0.015, 0.01, 0.06, 0.07, 'cu');
    bolts(g, [[x + s * 0.006, y, zb - ch + 0.05]], [s, 0, 0], 0.008);
    g.tube([[x + s * 0.01, y, zb - ch + 0.05], [x + s * 0.06, y, ZP + 0.01], [x + s * 0.06, y, ZP]], 0.007, 'cu').earthTail = true;
  }
  // Plinth, centred on the tank and clear of everything on it
  const hx = Math.max(xMax, -xMin) + 0.25, hy = Math.max(yHalf, fit.yMax) + 0.25;
  g.box(0, 0, 0, 2 * hx, 2 * hy, ZP, 'conc');
  const foot = P.bund === 'wall' ? bund(g, d, P, hx, hy) : { x: hx, y: hy }, term = { hv };
  if (!P.noLv) term.lv = lv;
  if (nAt) term.n = dinBushing(g, ...nAt, zt, Math.min(P.hv, 24), true);
  if (hvCable) term.hvCable = hvCable;
  return { prims: g.p, term, foot: { x: r2(foot.x), y: r2(foot.y) } };
}

/* A small bund: a floor slab round the plinth and walls on it that hold 110 % of the oil and 50 mm
   over, a drain through the wall to a valve that is kept locked (the rain is let out by hand). The
   walls stand a working space of 0.45 m off the plinth. Gives its half sizes, with room outside for
   the neutral's cable and the valve. */
const BUND = { off: 0.45, t: 0.12 };
export function bundWall(P, hx, hy) {
  const bx = hx + BUND.off, by = hy + BUND.off;
  return { bx, by, h: Math.max(0.15, Math.ceil((1.1 * auxMass(P).oil / 1000 / (4 * (bx * by - hx * hy)) + 0.05) * 20 - 1e-6) / 20) };
}
function bund(g, d, P, hx, hy) {
  const { bx, by, h } = bundWall(P, hx, hy), t = BUND.t, z = 0.02;
  g.box(0, 0, -0.13, 2 * bx, 2 * by, 0.13 + z, 'conc');
  for (const s of [-1, 1]) {
    g.box(s * (bx + t / 2), 0, -0.13, t, 2 * by + 2 * t, 0.13 + z + h, 'conc');
    g.box(0, s * (by + t / 2), -0.13, 2 * bx, t, 0.13 + z + h, 'conc');
  }
  // The sump's grating in a corner, and the drain through the wall to its valve
  const x = -bx + 0.18, y = -by - t;
  d.ext([x, -by + 0.18, z], [0, 0, 1], 0.008, rrect(0.26, 0.26), 'galv', { u: [1, 0, 0], holes: [-0.09, -0.045, 0, 0.045, 0.09].map(u => [[u - 0.014, -0.1], [u + 0.014, -0.1], [u + 0.014, 0.1], [u - 0.014, 0.1]]) });
  drainValve(d, [x, y, z + 0.07], [0, -1, 0]);
  return { x: bx + t + 0.18, y: by + t + 0.12 };
}

/* The LV cabinet on the LV end: a sheet steel cabinet on a channel base, a throat from the tank's wall
   to it for the busbars, two doors that hinge outwards, a sloped roof with a drip edge. It is as wide and
   as deep as its main breaker asks: a moulded case one to about 1600 A, an air one beyond (the sizes
   are judged). o: { xw the tank's wall, z0 the plinth, z1 the top, wy the width kept for the LV }. */
function lvCabinet(g, d, D, o) {
  const dx = Math.min(0.8, 0.4 + D.I / 9000), w = Math.max(o.wy, Math.min(1.4, 0.6 + D.I / 4000)), xt = 0.1, z = o.z0 + 0.1, h = o.z1 - z - 0.05;
  const xc = o.xw - xt - dx / 2, xf = o.xw - xt - dx, zt = Math.min(0.5, h * 0.55), wt = Math.min(w, o.wy) - 0.12;
  g.box(o.xw - xt / 2, 0, o.z1 - 0.07 - zt, xt, wt, zt, 'tank');                               // throat round the LV bushings
  d.box(o.xw - 0.006, 0, o.z1 - 0.09 - zt, 0.012, wt + 0.05, zt + 0.04, 'tank');
  bolts(g, [-1, 1].flatMap(s => [0.1, 0.5, 0.9].map(f => [o.xw - 0.012, s * (wt / 2 + 0.013), o.z1 - 0.09 - zt + f * (zt + 0.04)])), [-1, 0, 0], 0.007);
  g.box(xc, 0, o.z0, dx - 0.04, w - 0.04, 0.1, 'steelw');
  g.box(xc, 0, z, dx, w, h, 'cab');
  d.ext([xf - 0.05, w / 2 + 0.03, z + h], [0, -1, 0], w + 0.06, [[0, 0], [dx + 0.07, 0], [dx + 0.07, 0.05], [0, 0.02]], 'cab', { u: [1, 0, 0] });
  g.box(xc - 0.015, 0, z + h, dx + 0.07, w + 0.06, 0.05, 'cab').only2d = true;
  for (const s of [-1, 1]) hatch(g, [xf, s * w / 4, z + 0.03], [-1, 0, 0], w / 2 - 0.02, h - 0.06);
  // The cables leave underground through its open base
  g.tube(roundedRun([[xc, 0, o.z0 - 0.05], [xc, 0, -0.3], [xc - 0.4, 0, -0.6]], 0.24), 0.03, 'cable');
  return { xMin: xf - 0.05, w, lv: [[xc, 0, r2(z + h * 0.6)]] };
}

/* The fittings on the cover: tap changer, pressure relief, filling pipe with its protection relay
   (sealed) or the conservator, Buchholz relay and breather (free breathing), thermometer, rating
   plate, terminal box; and by a neutral bushing (nAt) the terminals of the current transformer under
   it. x0..x1 is the cover along x; the HV end is +x, the LV end -x. */
function cover(g, d, P, D, o) {
  const { W, L, fd, sealed, cr } = D, { zt, x0, x1, nAt } = o, yr = W / 2 - 0.12, out = { yMax: 0 }, up = [0, 0, 1];
  // The conduits run along the cover's -y edge, outside the conservator's legs where there are any
  const ye = -W / 2 + (sealed ? 0.07 : 0.02);
  let relay = [];   // the way from the cover's edge to the protection relay's cable gland
  // Tap changer near the HV end (the taps are on the HV winding), on the -y half of the cover. An
  // earthing transformer has taps only where a second winding makes a voltage to adjust
  if (!P.noLv) tapChanger(d, x1 - Math.min(0.42, L * 0.3), -Math.min(yr, W * 0.28), zt);
  reliefValve(g, d, x0 + L * (sealed ? 0.42 : 0.55), -Math.min(yr, W * 0.22), zt);
  if (sealed) {
    // Filling pipe with the integral protection relay on it; on small units just the filling plug and
    // an oil presence float
    // (in the corner, clear of the third bushing, where the HV row runs along the cover)
    const x = o.along ? x0 + 0.11 : x0 + L * 0.2, y = o.along ? W / 2 - 0.1 : Math.min(yr, W * 0.2);
    if (P.kva >= 250) {
      protectionRelay(g, d, x, y, zt);
      relay = [[x + 0.12, ye, zt + 0.045], [x + 0.12, y, zt + 0.045], [x + 0.12, y, zt + 0.12], [x + 0.088, y, zt + 0.12]];
    } else {
      d.rev([x, y, zt], up, [[0, 0.04], [0.01, 0.04], [0.01, 0.022], [0.07, 0.022], [0.07, 0.03], [0.09, 0.03], [0.09, 0]], 'tank', 16);
      d.cyl(x, y, zt + 0.09, 0.018, 0.02, 'brass').hex = true;
      d.rev([x + 0.12, y, zt], up, [[0, 0.036], [0.01, 0.036], [0.01, 0.024], [0.02, 0.024], [0.02, 0]], 'steel', 16);
      d.cyl(x + 0.12, y, zt + 0.02, 0.017, 0.05, 'glass');
    }
  } else {
    // Conservator across the LV end on two saddles: magnetic oil level gauge on its +y end, the
    // Buchholz relay in the pipe from the cover, the breather pipe down to a silica gel breather
    const cx = x0 + cr + 0.06, clen = Math.max(0.5, W * 0.95), cz = zt + (P.neutral ? 0.7 : 0.35) + cr, sad = clen * (P.neutral ? 0.4 : 0.32);
    g.cylAx([cx, -clen / 2, cz], [cx, clen / 2, cz], cr, 'tank');
    for (const s of [-1, 1]) {
      d.rev([cx, s * clen / 2, cz], [0, s, 0], rounded([[-0.012, cr], [-0.012, cr + 0.022], [0.012, cr + 0.022, 0.004], [0.012, 0]]), 'tank', 32);
      boltCircle(g, [cx, s * (clen / 2 + 0.012), cz], cr + 0.004, 10, [0, s, 0], 0.009);
      d.rev([cx, s * (sad - 0.03), cz], [0, s, 0], [[0, cr], [0, cr + 0.005], [0.06, cr + 0.005], [0.06, cr]], 'galv', 32);   // strap on the saddle
      const ys = s * sad;
      g.box(cx, ys, cz - cr * 0.95, cr * 1.4, 0.08, 0.06, 'steel').only2d = true;
      // The saddle cut to the body, on its legs and their feet on the cover
      const S = [[-cr * 0.7, 0], [cr * 0.7, 0]];
      for (let i = 0; i <= 8; i++) { const x = cr * (0.68 - 0.17 * i); S.push([x, cr * 1.06 - Math.sqrt(cr * cr - x * x)]); }
      d.ext([cx, ys + 0.008, cz - cr * 1.06], [0, -1, 0], 0.016, S, 'steel', { u: [1, 0, 0] });
      d.box(cx, ys, cz - cr * 1.06 - 0.05, cr * 1.4, 0.08, 0.05, 'steel');
      for (const sx of [-1, 1]) {
        g.cyl(cx + sx * cr * 0.5, ys, zt, 0.03, cz - cr * 0.9 - zt, 'steel').only2d = true;
        d.cyl(cx + sx * cr * 0.5, ys, zt, 0.03, cz - cr * 1.06 - 0.05 - zt, 'steel');
        d.box(cx + sx * cr * 0.5, ys, zt, 0.1, 0.1, 0.01, 'steel');
      }
      bolts(g, [-1, 1].flatMap(a => [-1, 1].map(b => [cx + a * (cr * 0.5 + 0.036), ys + b * 0.036, zt + 0.01])), up, 0.008);
    }
    dial(g, [cx, clen / 2 + 0.015, cz], [0, 1, 0], cr * 0.4);
    d.cyl(cx, -clen * 0.3, cz + cr - 0.006, 0.03, 0.03, 'tank');                              // filling cap
    d.cyl(cx, -clen * 0.3, cz + cr + 0.024, 0.02, 0.016, 'brass').hex = true;
    // The pipe rises from the cover, level through the relay, then on up to the conservator
    const pB = [cx + cr + 0.18, -clen * 0.1, zt + 0.12], rp = 0.025;
    g.tube([[pB[0] + 0.12, pB[1], zt], [pB[0] + 0.12, pB[1], pB[2]], [cx + cr * 0.6, pB[1], cz - cr * 0.6]], 0.03, 'tank').only2d = true;
    g.box(pB[0] + 0.04, pB[1], pB[2] - 0.08, 0.2, 0.16, 0.18, 'cab').only2d = true;
    const zr = zt + 0.13, xr = pB[0] + 0.01, xe = cx + cr * 0.6;
    d.tube(roundedRun([[xr + 0.19, pB[1], zt], [xr + 0.19, pB[1], zr], [xr + 0.115, pB[1], zr]], 0.05), rp, 'tank');
    d.tube(roundedRun([[xr - 0.115, pB[1], zr], [xr - 0.15, pB[1], zr], [xe, pB[1], cz - cr * 0.6]], 0.04), rp, 'tank');
    d.cyl(xr + 0.19, pB[1], zt, 0.055, 0.012, 'steel');
    const gl = gasRelay(g, d, [xr, pB[1], zr], rp);
    relay = [[gl[0], ye, zt + 0.045], [gl[0], gl[1] - 0.03, zt + 0.045], [gl[0], gl[1] - 0.03, gl[2]], gl];
    const xd = x0 + 0.3, yd = W / 2 + 0.06;
    g.tube(roundedRun([[cx, clen * 0.3, cz - cr], [xd, yd, zt + 0.15], [xd, yd, 1.62]], 0.08), 0.016, 'tank');
    if (zt - 0.3 > 1.7) d.box(xd, yd - 0.03, zt - 0.12, 0.05, 0.07, 0.03, 'galv');              // clip to the tank's flange
    breather(g, xd, yd, 1.63, 0.33, 0.065);
    out.yMax = yd + 0.08;
  }
  // Thermometer: a pocket on every unit; a pointer thermometer from about 630 kVA (and on every
  // free-breathing unit) on a stem at the -y edge, its dial facing out
  {
    const x = x0 + L * 0.62, y = -W / 2 + 0.07;
    d.cyl(x, y, zt, 0.022, 0.05, 'brass');
    if (P.kva >= 630 || !sealed) {
      d.cyl(x, y, zt + 0.05, 0.01, 0.12, 'steel');
      d.cylAx([x, y + 0.02, zt + 0.2], [x, y - 0.03, zt + 0.2], 0.075, 'steelw');
      dial(g, [x, y - 0.03, zt + 0.2], [0, -1, 0], 0.065);
    }
  }
  // Rating plate on a bracket off the top frame on the +y side, over the fins (sealed) or in the
  // clear end beside the breather (free breathing)
  {
    const x = sealed ? x0 + L * 0.68 : x0 + 0.12, off = sealed ? fd : 0, y = W / 2 + off + 0.025, zp = zt - 0.38;
    for (const s of [-1, 1]) d.box(x + s * 0.1, (W / 2 + y) / 2, zt - 0.1, 0.02, y - W / 2, 0.02, 'steel');
    for (const s of [-1, 1]) d.box(x + s * 0.1, y - 0.004, zp + 0.06, 0.02, 0.008, 0.24, 'steel');
    ratingPlate(g, [x, y + 0.002, zp + 0.13], [0, 1, 0], 0.19, 0.26);
    out.yMax = Math.max(out.yMax, y + 0.01);
  }
  // The neutral's current transformer hangs under the cover round the bushing's lead; its secondary
  // terminals come up in a small box beside the bushing
  const ct = nAt && [nAt[0] + 0.15, nAt[1], zt];
  if (ct) {
    d.box(ct[0], ct[1], zt, 0.09, 0.075, 0.055, 'cab');
    d.box(ct[0], ct[1], zt + 0.055, 0.1, 0.085, 0.008, 'cab');
  }
  /* Terminal box for the relay, thermometer and neutral CT (from about 630 kVA, and on every
     free-breathing unit) on the -y side near the LV end, conduits up to the cover and down to the
     plinth. A small unit's CT has its own conduit over the cover's edge. */
  if (P.kva >= 630 || !sealed) {
    const off = sealed ? fd : 0.02, x = x0 + (sealed ? L * 0.2 : 0.3), y = -(W / 2 + off + 0.08), z = zt - 0.5;
    g.box(x, y, z, 0.26, 0.14, 0.3, 'cab');
    d.box(x, y - 0.072, z + 0.02, 0.24, 0.006, 0.26, 'paint');
    d.box(x + 0.095, y - 0.078, z + 0.12, 0.018, 0.012, 0.05, 'steelw');
    d.box(x, y, z + 0.3, 0.3, 0.17, 0.015, 'cab');
    for (const s of [-1, 1]) d.box(x + s * 0.09, -(W / 2 + (off + 0.02) / 2), z + 0.2, 0.02, off + 0.04, 0.02, 'steel');
    // (along the cover's edge to the thermometer's pocket, and across it to the relay's gland)
    const run = (x, z, ...to) => {
      const pts = [[x, y + 0.03, zt - 0.2], [x, y + 0.03, z], [x, ye, z], ...to];
      d.tube(roundedRun(pts.filter((p, i) => !i || Math.hypot(...p.map((v, k) => v - pts[i - 1][k])) > 1e-6), 0.03), 0.008, 'steelw');
    };
    const xt = x0 + L * 0.62;
    run(x + 0.05, zt + 0.02, ...(sealed ? [[xt - 0.02, ye, zt + 0.02]] : [[xt, ye, zt + 0.02], [xt, -W / 2 + 0.052, zt + 0.02]]));
    if (relay.length) run(x + 0.12, zt + 0.045, ...relay);
    // (to the neutral's box: between the conservator's legs and round the bushing)
    const xm = x0 + cr + 0.06;
    if (ct) run(sealed ? x - 0.05 : xm, zt + 0.02, ...(sealed ? [] : [[xm, ct[1] - 0.13, zt + 0.02]]), [ct[0], sealed ? ye : ct[1] - 0.13, zt + 0.02], [ct[0], ct[1] - 0.036, zt + 0.02]);
    d.tube(roundedRun([[x - 0.06, y, z], [x - 0.06, y, ZP]], 0.05), 0.012, 'steelw');
    out.yMax = Math.max(out.yMax, -y + 0.08);
  } else if (ct) {
    const x = x0 + 0.135, y = -W / 2 - 0.05;
    d.tube(roundedRun([[ct[0], ct[1] - 0.036, zt + 0.02], [ct[0], ye, zt + 0.02], [x, ye, zt + 0.02], [x, y, zt + 0.02], [x, y, ZP]], 0.03), 0.008, 'steelw');
  }
  return out;
}

/* ---- Dry type -------------------------------------------------------------------------------- */
/* Cast resin coils in air, in a ventilated sheet steel enclosure on the plinth: air comes in through
   louvres low on both long sides and leaves by the ones under the roof, whose eaves keep the rain
   out. Both ends' cables come up through the floor. Doors on the -y side to the links and the
   terminals, the coils' temperature relay on the LV one. The enclosure is as large as the oil unit
   and the air round live resin ask; I found no maker's table to check it against, so its size is judged. */
function dry(g, P, D) {
  const d = new Detail(g), L = r2(1.25 * D.Lo + 0.25 + 0.008 * P.hv), W = r2(0.9 * D.Wo + 0.3 + 0.006 * P.hv), H = r2(1.1 * D.Hc + 0.45 + 0.01 * P.hv);
  const z0 = ZP + 0.1, zt = z0 + H, X = L / 2, Y = W / 2;
  for (const s of [-1, 1]) { g.box(0, s * (Y - 0.06), ZP, L - 0.02, 0.1, 0.1, 'steel').only2d = true; steel(d, [s * (X - 0.01), s * (Y - 0.01), ZP + 0.05], [-s * (X - 0.01), s * (Y - 0.01), ZP + 0.05], upn(0.1), [0, 0, 1], 'steel'); }
  for (const s of [-1, 1]) steel(d, [s * (X - 0.01), -s * (Y - 0.02), ZP + 0.05], [s * (X - 0.01), s * (Y - 0.02), ZP + 0.05], upn(0.1), [0, 0, 1], 'steel');
  g.box(0, 0, z0, L, W, H, 'cab');
  // The roof: its fascia, a low ridge along it, and the lifting eyes
  g.box(0, 0, zt, L + 0.16, W + 0.16, 0.07, 'cab').only2d = true;
  d.ext([-X - 0.08, 0, zt], [1, 0, 0], L + 0.16, [[-Y - 0.08, 0], [Y + 0.08, 0], [Y + 0.08, 0.03], [0, 0.07], [-Y - 0.08, 0.03]], 'cab', { u: [0, 1, 0] });
  // Louvres, each band one pressed sheet of drooping blades, low and high
  const hl = Math.min(0.42, H * 0.2), nb = Math.round(hl / 0.05), band = [[0, 0]];
  for (let i = 0; i < nb; i++) band.push([0.028, i * hl / nb], [0.03, i * hl / nb + 0.006], [0.004, (i + 1) * hl / nb - 0.004]);
  band.push([0, hl]);
  const doors = Math.max(2, Math.round(L / 0.8)), wd = (L - 0.06) / doors;
  for (const s of [-1, 1]) for (const z of [z0 + 0.06, zt - hl - 0.06]) for (let i = 0; i < doors; i++) {
    const x = -L / 2 + 0.03 + (i + 0.5) * wd, w = wd - 0.12;
    d.ext([x - s * w / 2, s * (Y + (s < 0 ? 0.018 : 0.004)), z], [s, 0, 0], w, band, 'paint', { u: [0, s, 0] });
  }
  // Doors on the -y side between them, each with its hinges and handle; screwed panels on the others
  for (let i = 0; i < doors; i++) {
    const x = -L / 2 + 0.03 + (i + 0.5) * wd, xh = x + (i % 2 ? -1 : 1) * (wd / 2 - 0.06), xb = x - (i % 2 ? -1 : 1) * (wd / 2 - 0.012);
    d.box(x, -Y - 0.009, z0 + 0.02, wd - 0.012, 0.018, H - 0.04, 'cab');
    d.box(xh, -Y - 0.026, z0 + H * 0.45, 0.028, 0.016, 0.18, 'steelw');
    for (const f of [0.12, 0.5, 0.85]) d.cyl(xb, -Y - 0.018, z0 + H * f, 0.009, 0.09, 'galv');
    if (i === doors - 1) placard(g, [x, -Y - 0.019, z0 + H * 0.62], [0, -1, 0], 0.24, 0.16, 'hv');
    d.box(x, Y + 0.002, z0 + 0.02, wd - 0.012, 0.004, H - 0.04, 'cab');
    bolts(g, [-1, 1].flatMap(a => [0.05, 0.35, 0.65, 0.95].map(f => [x + a * (wd / 2 - 0.03), Y + 0.004, z0 + 0.02 + f * (H - 0.04)])), [0, 1, 0], 0.007);
  }
  for (const s of [-1, 1]) {
    d.box(s * (X + 0.002), 0, z0 + 0.02, 0.004, W - 0.06, H - 0.04, 'cab');
    bolts(g, [-1, 1].flatMap(a => [0.05, 0.35, 0.65, 0.95].map(f => [s * (X + 0.004), a * (W / 2 - 0.055), z0 + 0.02 + f * (H - 0.04)])), [s, 0, 0], 0.007);
  }
  // The temperature relay in the LV door, and the rating plate beside it
  const xr = -L / 2 + 0.03 + wd / 2, zr = z0 + H * 0.66;
  d.box(xr, -Y - 0.022, zr, 0.13, 0.012, 0.1, 'rubber');
  d.box(xr, -Y - 0.029, zr + 0.05, 0.08, 0.003, 0.03, 'indC');
  ratingPlate(g, [xr, -Y - 0.02, z0 + H * 0.5], [0, -1, 0], 0.19, 0.26);
  // HV and LV cables up through the floor under their terminals
  const sp = Math.min(0.32, 0.11 + P.hv * 0.0055, (W - 0.3) / 2), xh = X - 0.3, hv = [-1, 0, 1].map(i => [xh, i * sp, r2(z0 + H * 0.5)]), hvCable = hv.map(t => [t[0], t[1], z0]);
  for (const t of hvCable) g.tube(roundedRun([[...t.slice(0, 2), z0], [t[0], t[1], ZP - 0.1], [t[0] + 0.3, t[1], -0.6]], 0.24), 0.025, 'cable');
  g.tube(roundedRun([[-X + 0.3, 0, z0], [-X + 0.3, 0, ZP - 0.1], [-X, 0, -0.6]], 0.24), 0.03, 'cable');
  for (const s of [-1, 1]) {
    const x = s * (X + 0.005), y = s * (Y - 0.12);
    d.box(x, y, ZP + 0.02, 0.01, 0.06, 0.06, 'cu');
    bolts(g, [[x + s * 0.005, y, ZP + 0.055]], [s, 0, 0], 0.008);
    g.tube([[x + s * 0.01, y, ZP + 0.05], [x + s * 0.06, y, ZP + 0.01], [x + s * 0.06, y, ZP]], 0.007, 'cu').earthTail = true;
  }
  const hx = X + 0.33, hy = Y + 0.33;
  g.box(0, 0, 0, 2 * hx, 2 * hy, ZP, 'conc');
  return { prims: g.p, term: { hv, hvCable, lv: [[-X + 0.3, 0, r2(z0 + H * 0.5)]] }, foot: { x: r2(hx), y: r2(hy) } };
}

/* A drop-out (expulsion) fuse under the cross-arm at y: a sloping porcelain held at its middle by
   a bracket from the arm, a hooked contact on top, and the fuse tube standing in front of it,
   hinged at the bottom, so it swings down and hangs open when the link melts. */
function dropOut(g, d, y, za) {
  const top = [0.15, y, za - 0.1], a = [0.2425, 0, -0.9701], at = (t, out, dy = 0) => [top[0] + a[0] * t - a[2] * out, y + dy, top[2] + a[2] * t + a[0] * out];
  g.cylAx(top, [0.3, y, za - 0.7], 0.03, 'porc').only2d = true;
  g.box(0.3, y, za - 0.78, 0.08, 0.08, 0.1, 'steel').only2d = true;
  Object.assign(d.insAx(at(0.06, 0), at(0.56, 0), 0.056, 0.03), { sh: 'slim', n: 9 });
  d.cylAx(at(0.27, 0), at(0.35, 0), 0.046, 'galv');                                       // clamping band
  d.tube([[0.03, y, za + 0.01], [0.12, y, za - 0.02], at(0.31, -0.04)], 0.012, 'galv');   // bracket from the arm
  // Top contact: a sprung strap over the tube's cap with the pull ring and the two loadbreak hooks
  d.cylAx(at(0.02, 0), at(0.06, 0), 0.034, 'alu');
  d.tube([at(0.02, 0), at(-0.01, 0.05), at(0.0, 0.14)], 0.009, 'cu');
  for (const k of [-1, 1]) d.tube([at(0.02, 0.02, 0.03 * k), at(-0.035, 0.12, 0.035 * k), at(-0.01, 0.155, 0.035 * k)], 0.005, 'galv');
  // The tube with its caps, on the hinge
  d.cylAx(at(0.03, 0.115), at(0.6, 0.115), 0.013, 'paintd');
  d.cylAx(at(0.0, 0.115), at(0.06, 0.115), 0.018, 'brass');
  d.ringAx(at(0.03, 0.155), [0, 1, 0], 0.02, 0.004, 'brass', [5, 14]);
  d.cylAx(at(0.55, 0.115), at(0.6, 0.115), 0.018, 'brass');
  d.cylAx(at(0.56, 0), at(0.61, 0), 0.034, 'alu');
  d.box(0.33, y, za - 0.72, 0.13, 0.022, 0.03, 'cu');
  d.cylAx(at(0.6, 0.11, -0.035), at(0.6, 0.11, 0.035), 0.009, 'galv');
  d.box(0.3, y, za - 0.8, 0.045, 0.05, 0.085, 'brass');                                    // terminal for the lead to the tank
}

/* ---- On a pole -------------------------------------------------------------------------------- */
/* A concrete pole, a cross-arm with drop-out fuses (and HV pin insulators), a surge arrester from
   each HV bushing to earth. Up to 315 kVA the tank hangs from a hanger bracket bolted to the pole
   (two lugs on its back hook over it, a stand-off at the bottom); larger tanks stand on a braced
   platform. HV bushings on the cover's far side, LV bushings on the near side with their insulated
   tails gathered into a cable down the pole, or into a cabinet on it with the main and feeder fuses. */
function pole(g, P, D) {
  const hp = Math.max(9, 7 + classOf(P.hv).ins * 2), za = hp - 0.6;
  const { L, W, fd, Hc } = D, hang = P.kva <= 315, rp = z => 0.17 - 0.06 * z / hp;   // the pole's radius at z
  const zb = Math.max(4.2, za - 3.4 - Math.max(0, Hc - 0.8)), zt = zb + Hc;
  const back = hang ? 0.3 : 0.35, xc = back + W / 2, xf = xc + W / 2;   // the tank's back and front faces
  g.box(0, 0, -1.5, 0.9, 0.9, 1.5, 'conc');
  g.cyl(0, 0, 0, 0.17, hp, 'conc', 0.11);
  const d = new Detail(g);
  // A pole band: two half straps with a bolt through their ears each side
  const band = (z, h = 0.08) => {
    const r = rp(z);
    d.rev([0, 0, z], [0, 0, 1], [[0, r], [0, r + 0.008], [h, r + 0.008], [h, r]], 'galv', 24);
    for (const s of [-1, 1]) d.box(0, s * (r + 0.03), z, 0.03, 0.05, h, 'galv');
    bolts(g, [-1, 1].map(s => [0.015, s * (r + 0.035), z + h / 2]), [1, 0, 0], 0.01);
  };
  // The cross-arm: a channel on the pole's face, its flanges in, on a band and through bolt
  g.box(0, 0, za, 0.12, 2.4, 0.12, 'steel').only2d = true;
  const ra = rp(za);
  steel(d, [ra, 1.2, za + 0.06], [ra, -1.2, za + 0.06], upn(0.12), [0, 0, 1], 'galv');
  band(za + 0.02);
  d.cylAx([-ra - 0.03, 0, za + 0.06], [ra + 0.03, 0, za + 0.06], 0.009, 'galv').hex = true;
  for (const s of [-1, 1]) d.box((ra + 0.004) / 2 + 0.05, s * 0.55, za - 0.002, 0.05, 1.1, 0.006, 'galv');
  if (hang) {
    // Hanger bracket: two uprights joined by bars that bolt through the pole, the tank's lugs hooked over
    // them; a stand-off at the bottom keeps the tank upright. The LV cable comes down between the arms
    const zh = zt - 0.18, y0 = 0.13;
    g.box(0.21, 0, zh - 0.3, 0.06, 0.4, 0.32, 'galv').only2d = true;
    for (const s of [-1, 1]) d.box((rp(zh) + 0.244) / 2, s * y0, zh - 0.3, 0.244 - rp(zh), 0.05, 0.32, 'galv');
    for (const z of [zh - 0.26, zh - 0.09]) {
      const r = rp(z);
      d.box(r + 0.004, 0, z, 0.016, 2 * y0, 0.07, 'galv');
      d.box(-r - 0.002, 0, z, 0.012, 0.2, 0.07, 'galv');
      for (const s of [-1, 1]) d.cylAx([-r - 0.03, s * 0.065, z + 0.035], [r + 0.026, s * 0.065, z + 0.035], 0.008, 'galv');
      bolts(g, [-1, 1].map(s => [r + 0.012, s * 0.065, z + 0.035]), [1, 0, 0], 0.012);
      bolts(g, [-1, 1].map(s => [-r - 0.008, s * 0.065, z + 0.035]), [-1, 0, 0], 0.012);
    }
    // (each lug a hook cut from plate: its back on the tank, its jaw over the channel's edge)
    for (const sy of [-1, 1]) d.ext([0.3, sy * 0.13 - 0.01, zh], [0, 1, 0], 0.02, [[0, -0.14], [0, 0.06], [0.075, 0.06], [0.1, 0.04], [0.1, -0.05], [0.092, -0.05], [0.092, 0.02], [0.056, 0.02], [0.056, -0.14]].map(([x, y]) => [x, y]), 'tank', { u: [-1, 0, 0] });
    g.box(0.24, 0, zb + 0.12, 0.12, 0.3, 0.06, 'galv').only2d = true;
    band(zb + 0.1, 0.1);
    d.box(rp(zb) + 0.012, 0, zb + 0.12, 0.016, 0.3, 0.06, 'galv');
    for (const s of [-1, 1]) d.box((rp(zb) + 0.004 + 0.3) / 2, s * y0, zb + 0.12, 0.296 - rp(zb), 0.05, 0.06, 'galv');
  } else {
    // Braced platform with clamping bands around the pole: two channels out from it, a strut under each
    for (const sy of [-1, 1]) {
      d.cylAx([0.1, sy * 0.12, zb - 0.65], [back + W * 0.8, sy * 0.12, zb - 0.1], 0.03, 'galv');
      steel(d, sy > 0 ? [back + W * 0.95, sy * 0.15, zb - 0.15] : [-0.2, sy * 0.15, zb - 0.15], sy > 0 ? [-0.2, sy * 0.15, zb - 0.15] : [back + W * 0.95, sy * 0.15, zb - 0.15], upn(0.1), [0, 0, 1], 'galv');
    }
    band(zb - 0.69); band(zb - 0.19);
    g.box(xc, 0, zb - 0.1, W + 0.2, 0.25, 0.1, 'steel').only2d = true;
    for (const f of [-1, 1]) d.box(xc + f * W * 0.3, 0, zb - 0.1, 0.1, Math.min(L * 0.8, 1), 0.1, 'galv');
  }
  // The tank, its long side along the cross-arm, fins on both ends and the front
  tank(g, D, { xc, yc: 0, zb, zt, along: 'y', fins: ['+u', '-u', '-v'] });
  // Cross-arm: pin insulators and the drop-out fuses
  const hv = [];
  for (const y of [-0.9, 0, 0.9]) {
    g.ins(0, y, za + 0.12, 0.35, 0.07, 0.035);
    if (y) d.cyl(0, y, za - 0.02, 0.012, 0.16, 'galv');                                       // its spindle down to the arm
    if (y) d.box(ra / 2 + 0.01, y, za + 0.1, ra + 0.06, 0.05, 0.012, 'galv');
    hv.push([0, y, za + 0.6]);
    d.cyl(0, y, za + 0.47, 0.023, 0.13, 'alu');
    d.box(0, y, za + 0.56, 0.105, 0.064, 0.04, 'galv');
    dropOut(g, d, y, za);
    d.tube(roundedRun([[0, y, za + 0.57], [0.17, y, za + 0.42], [0.25, y, za + 0.1], [0.19, y, za - 0.06]], 0.12), 0.007, 'cu');
  }
  // HV bushings along the cover's far edge
  const spread = Math.min(Math.max(D.pitch, 0.25), (L - 0.2) / 2);
  const hvB = [-1, 0, 1].map(i => dinBushing(g, xf - 0.06 - D.rs, i * spread, zt, P.hv, false));
  // Surge arresters on a bracket off the tank front: line terminal to the bushing, earth end to a bar
  // and down the pole
  const xa = xf + fd + 0.2, zbr = zt - 0.3, la = 0.16 + P.hv * 0.009;   // arrester length by its rating
  g.box(xa, 0, zbr - 0.06, 0.1, 2 * spread + 0.3, 0.06, 'steel');
  for (const s of [-1, 1]) d.box((xf + xa) / 2, s * (spread + 0.1), zbr - 0.06, xa - xf, 0.04, 0.04, 'steel');
  hvB.forEach((t, i) => {   // each on its own disconnector, which hangs its earth lead off if it fails
    // The lead from the fuse, bowed a little, and the arrester's tail off the bushing's clamp
    const top = [0.3, [-0.9, 0, 0.9][i], za - 0.8], end = [t[0], t[1], t[2] - 0.01];
    g.tube([top, [t[0], t[1], t[2] + 0.05]], 0.01, 'cond').only2d = true;
    d.tube([0, 0.08, 0.25, 0.45, 0.65, 0.85, 1].map(f => [0, 1, 2].map(k => top[k] + (end[k] - top[k]) * f + (k === 0 ? 0.32 * f * (1 - f) : k === 2 ? -0.1 * f * (1 - f) : 0))), 0.008, 'cu');
    g.ins(xa, t[1], zbr, la, 0.05, 0.03, 'poly').sh = 'slim';
    d.cyl(xa, t[1], zbr - 0.11, 0.022, 0.05, 'rubber');
    d.cyl(xa, t[1], zbr + la - 0.004, 0.034, 0.012, 'alu');
    d.cyl(xa, t[1], zbr + la + 0.008, 0.009, 0.03, 'galv');
    g.tube([[xa, t[1], zbr + la], [t[0] + 0.03, t[1], t[2]]], 0.008, 'cond').only2d = true;
    d.tube(roundedRun([[xa, t[1], zbr + la + 0.03], [xa, t[1], t[2] + 0.06], [t[0] + 0.02, t[1], t[2] - 0.02]], 0.1), 0.006, 'cu');
  });
  g.box(xa - 0.12, 0, zbr - 0.1, 0.04, 2 * spread + 0.2, 0.04, 'cu');                  // earth bar
  g.tube([[xa - 0.12, -spread - 0.1, zbr - 0.08], [xf + fd + 0.05, -L / 2 - fd - 0.05, zb + 0.2], [0.2, -0.3, zb - 0.2], [0.2, -0.3, -0.5]], 0.008, 'cu').only2d = true;
  // (its real way: off the bar's end, down the tank's corner, then clipped to the pole)
  const eP = z => { const r = rp(z) + 0.01; return [r * 0.42, -r * 0.908, z]; }, yc = -L / 2 - 0.02;
  d.tube([[xa - 0.12, -spread - 0.1, zbr - 0.08], ...roundedRun([[xf + 0.03, -spread - 0.1, zbr - 0.08], [xf + 0.02, yc, zbr - 0.2], [xf + 0.02, yc, zb - 0.02], [xf - 0.1, yc, zb - 0.06], eP(zb - 0.45), eP(zb - 0.8), eP(0)], 0.06)], 0.008, 'cu');
  for (let z = zb - 0.9; z > 0.4; z -= 1.2) { const q = eP(z); d.box(q[0], q[1], z, 0.03, 0.03, 0.025, 'galv', Math.atan2(q[1], q[0])); }
  // LV bushings near the pole with their palms, the insulated tails gathered into one cable
  const xl = back + 0.1, lv = [], lp = Math.min(0.15, (L - 0.3) / 4), k = Math.min(1.5, Math.max(1, Math.sqrt(D.I / 500)));
  for (let i = 0; i < 4; i++) {
    const y = (i - 1.5) * lp;
    d.rev([xl, y, zt], [0, 0, 1], rounded([[0, 0.046], [0.01, 0.046, 0.004], [0.022, 0.03]]), 'galv', 16);
    Object.assign(g.ins(xl, y, zt + 0.015, 0.1, 0.035, 0.02), { sh: 'slim', n: 3 });
    g.cyl(xl, y, zt + 0.115, 0.014, 0.05, 'brass');
    d.cyl(xl, y, zt + 0.117, 0.021, 0.012, 'brass').hex = true;
    lvPalm(g, [xl + 0.012, y, zt + 0.155], [-1, 0, 0], [0, 0, 1], Math.min(P.kva, 630));
    d.tube(roundedRun([[xl - 0.05, y, zt + 0.165], [xl - 0.11, y, zt + 0.18], [0.2, y * 0.2, zt + 0.12], [0.2, 0, zt - 0.1]], 0.05), 0.011 * k, 'cable');
    lv.push([xl, y, zt + 0.17]);
  }
  const cab = P.lvTerm === 'cab', zc = 1.3, hc = 0.9, wc = Math.min(0.8, 0.5 + D.I / 4000);
  g.tube(roundedRun([[0.2, 0, zt - 0.1], [0.2, 0, zb - 0.5], ...(cab ? [[0.2, 0, zc + hc + 0.3], [0.32, 0, zc + hc + 0.14], [0.32, 0, zc + hc]] : [[0.2, 0, -0.6]])], cab ? 0.12 : 0.24), 0.03, 'cable');
  if (cab) gland(g, 0.32, 0, zc + hc + 0.08, 0.03);
  for (let z = zb - 0.4; z > (cab ? zc + hc + 0.35 : 0.6); z -= 1.2) d.box((rp(z) + 0.2) / 2, 0, z, 0.2 - rp(z) + 0.06, 0.08, 0.025, 'galv');       // cable saddles
  if (cab) {
    // The cabinet with the main and feeder fuses, on two bands at working height; its feeders go down in conduit
    g.box(0.36, 0, zc, 0.32, wc, hc, 'cab');
    d.ext([0.19, wc / 2 + 0.03, zc + hc], [0, -1, 0], wc + 0.06, [[0, 0], [0.37, 0], [0.37, 0.015], [0, 0.05]], 'cab', { u: [1, 0, 0] });
    hatch(g, [0.52, 0, zc + 0.03], [1, 0, 0], wc - 0.04, hc - 0.06);
    for (const z of [zc + 0.12, zc + hc - 0.2]) { band(z); d.box(0.185, 0, z + 0.015, 0.05, 0.3, 0.05, 'galv'); }
    for (const y of [-0.09, 0.09]) g.tube([[0.3, y, zc], [0.3, y, -0.5]], 0.03, 'duct');
  }
  // On the cover: tap changer, pressure relief, filling plug; the rating plate hangs off the top
  // frame in front of the fins
  tapChanger(d, xc - 0.02, L / 2 - 0.18, zt);
  reliefValve(g, d, xc, -L / 2 + 0.15, zt);
  d.rev([xc, -L * 0.12, zt], [0, 0, 1], [[0, 0.04], [0.01, 0.04], [0.01, 0.022], [0.05, 0.022], [0.05, 0]], 'tank', 16);
  d.cyl(xc, -L * 0.12, zt + 0.05, 0.022, 0.022, 'brass').hex = true;
  drainValve(d, [xf - 0.1, -L / 2, zb + 0.035], [0, -1, 0]);
  for (const s of [-1, 1]) d.box(xf + fd / 2 + 0.02, s * 0.1, zt - 0.1, fd + 0.04, 0.02, 0.02, 'steel');
  ratingPlate(g, [xf + fd + 0.043, 0, zt - 0.23], [1, 0, 0], 0.17, 0.23);
  return { prims: g.p, term: { hv, lv }, foot: { x: r2(xa + 0.3), y: 1.3 } };
}
