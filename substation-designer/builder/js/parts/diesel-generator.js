/* Standby diesel generator (dg): one component of the library, in a file of its own (library.js gathers them).
   What it shares with the other buildings is in buildings.js. */

import { Detail, face, boltCircle, placard } from './detail.js';
import { def, r2, Geo, riser } from './common.js';
import { clamp, swing, circle, louvres } from './buildings.js';

def({
  type: 'dg', name: 'Standby diesel generator', short: 'Diesel generator', group: 'site', desig: 'DG1', kind: 'item',
  // What a drag on its handles may size or turn (grips.js)
  grips: { x: 'L', y: 'W', z: { k: 'H', base: () => 0.2 }, rot: true },
  params: [{ k: 'kva', label: 'Rating', unit: 'kVA', min: 20, max: 2500, step: 10, def: () => 200, tip: 'Backs up the LVAC supply when both station service transformers are out.' },
    { k: 'L', label: 'Length', unit: 'm', min: 1.5, max: 14, step: 0.1, def: (c, P) => r2(clamp(2.9 + P.kva / 200, 3, 12)), tip: 'Of the canopy. Makers give about 4.0 m at 200 kVA and 5.2 m at 500 kVA.' },
    { k: 'W', label: 'Width', unit: 'm', min: 0.8, max: 4, step: 0.05, def: (c, P) => r2(clamp(0.73 + P.kva / 430, 1.1, 3.0)), tip: 'Of the canopy, about 1.2 m at 200 kVA and 1.9 m at 500 kVA.' },
    { k: 'H', label: 'Height', unit: 'm', min: 1, max: 4, step: 0.05, def: (c, P) => r2(clamp(2.27 + P.kva / 1430, 2.2, 3.4)), tip: 'Overall, base tank and canopy: about 2.5 m at 200 kVA and 2.6 m at 500 kVA.' },
    { k: 'fuel', label: 'Base tank', unit: 'L', min: 100, max: 20000, step: 10, def: (c, P) => Math.round((730 + 1.33 * P.kva) / 10) * 10, tip: 'Fuel in the base tank: about 1000 L at 200 kVA and 1400 L at 500 kVA. The bund kerb is set to hold 110% of it.' }],
  /* A sound-attenuated canopy on a base fuel tank (skid), inside a bunded slab whose kerb is as
     high as holding 110 % of the tank takes (AS 1940, at least 0.15 m). The alternator is at
     local -x, the radiator and its fan at local +x, the engine between them; the residential
     silencer lies on the roof over the engine, its exhaust going up through a rain cap at the
     radiator end. Access doors on the -y side, louvres on the +y side and at the radiator. */
  build(P) {
    const g = new Geo(), L = P.L, W = P.W, H = P.H, bL = L + 1.2, bW = W + 1.2;
    const V = (P.fuel || 0) / 1000, net = Math.max(0.5, (bL - 0.3) * (bW - 0.3) - L * W);
    const hk = r2(clamp(Math.ceil(1.1 * V / net * 20) / 20 + 0.05, 0.15, 0.8));   // kerb: 110 % of the tank plus 50 mm freeboard
    const ht = r2(clamp(V / (L * W * 0.85), 0.3, 0.9));                       // base tank depth
    g.box(0, 0, 0, bL, bW, 0.2, 'conc');
    for (const [u, v, dx, dy] of [[0, -bW / 2 + 0.075, bL, 0.15], [0, bW / 2 - 0.075, bL, 0.15], [-bL / 2 + 0.075, 0, 0.15, bW - 0.3], [bL / 2 - 0.075, 0, 0.15, bW - 0.3]]) g.box(u, v, 0.2, dx, dy, hk, 'conc');
    g.box(-bL / 2 + 0.4, bW / 2 - 0.4, 0.19, 0.4, 0.4, 0.02, 'trench');   // sump in the bund
    riser(g, bL / 2 - 0.2, -bW / 2 + 0.3, 0.6); riser(g, -bL / 2 + 0.2, bW / 2 - 0.3, 0.6, -1, 0);   // frame bonded at two corners
    // Skid and base tank, the canopy above it
    g.box(0, 0, 0.2, L, W, ht, 'tank');
    g.box(0, 0, 0.2 + ht, L, W, H - ht, 'cab');
    g.box(0, 0, 0.2 + H, L + 0.06, W + 0.06, 0.04, 'cab').noPlan = 1;   // canopy roof overhang
    g.box(L / 2 + 0.01, 0, 0.9, 0.02, W * 0.8, H - 0.8, 'door').noPlan = 1;   // radiator louvres
    louvres(g, 'y', 0, L / 2 + 0.03, 0.9, W * 0.8, H - 0.8);
    const detail = new Detail(g);
    // Intake grille and recessed controller on the service end.
    const { panel } = face(g, [-L / 2, 0, 0.2], [-1, 0, 0]);
    const h = H - ht;
    panel(0, ht + h * 0.1, W * 0.8, h * 0.47, 0, 0.022, 'steelw');
    for (let i = 0; i < 9; i++) panel(0, ht + (0.12 + 0.05 * i) * h, W * 0.78, h * 0.023, 0.022, 0.032, 'galv');
    panel(0, ht + h * 0.65, W * 0.56, h * 0.25, 0, 0.035, 'door');
    panel(0.075 * W, ht + h * 0.695, W * 0.29, h * 0.16, 0.035, 0.011, 'glass');
    panel(-0.15 * W, ht + h * 0.73, W * 0.08, h * 0.08, 0.035, 0.035, 'warn');
    const dn = Math.max(1, Math.round(L / 1.6));
    for (let i = 0; i < dn; i++) {
      const u = -L / 2 + (i + 0.5) * L / dn, dw = Math.min(1.0, L / dn - 0.2);
      for (const f of [0.2, 0.73]) detail.cyl(u - dw * 0.46, -W / 2 - 0.022, 0.75 + f * (H - 0.7), 0.019, (H - 0.7) * 0.1, 'galv');
      placard(g, [u, -W / 2 - 0.031, 0.7825 + (H - 0.7) * 0.8], [0, -1, 0], dw * 0.38, 0.065, 'accessSign');
      detail.box(u, -W / 2 - 0.024, 0.75 + (H - 0.7) * 0.8, dw * 0.38, 0.012, 0.065, 'sign');
      g.box(u, -W / 2 - 0.01, 0.75, dw, 0.02, H - 0.7, 'door').noPlan = 1;   // doors, -y side
      g.box(u, W / 2 + 0.01, 0.9, dw, 0.02, H - 0.9, 'door').noPlan = 1;   // louvres, +y side
      louvres(g, 'x', u, W / 2 + 0.03, 0.9, dw, H - 0.9);
      g.box(u + dw * 0.35, -W / 2 - 0.04, H * 0.5 + 0.28, 0.035, 0.04, 0.15, 'steel').noPlan = 1;
      swing(g, 'x', -W / 2, 0, { a: u - dw / 2, b: u + dw / 2, side: -1 }, 0.75);
    }
    // Exhaust: from the engine (the middle of the set) up through the roof, the silencer lying on
    // the roof towards the radiator, its stack and rain cap
    const zr = 0.2 + H + 0.04, xs0 = -0.1 * L, xs1 = xs0 + Math.min(1.4, L * 0.3);
    g.cylAx([xs0, 0, zr + 0.16], [xs1, 0, zr + 0.16], 0.16, 'steel');
    g.cyl(xs0, 0, zr, 0.04, 0.16, 'steel');
    for (const f of [0.16, 0.84]) {
      const x = xs0 + f * (xs1 - xs0);
      detail.cylAx([x - 0.025, 0, zr + 0.16], [x + 0.025, 0, zr + 0.16], 0.17, 'steelw');
      detail.box(x, 0, zr, 0.08, 0.35, 0.055, 'galv');
    }
    detail.cyl(xs1, 0, zr + 0.34, 0.09, 0.032, 'galv');
    boltCircle(g, [xs1, 0, zr + 0.372], 0.071, 4, [0, 0, 1], 0.009);
    g.cyl(xs1, 0, zr + 0.16, 0.05, 0.9, 'steel');
    g.cyl(xs1, 0, zr + 1.06, 0.1, 0.03, 'steel');   // rain cap
    circle(g, L / 2 - 0.45, 0, H + 0.74, 0.4);   // radiator fan
    g.box(-L / 2 + 0.1, W / 2 + 0.08, 0.9, 0.2, 0.12, 0.3, 'sign').noPlan = 1;   // control panel window
    return { prims: g.p, term: {}, foot: { x: bL / 2, y: bW / 2 } };
  },
});
