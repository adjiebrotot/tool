/* Marshalling kiosk (kiosk): one component of the library, in a file of its own (library.js gathers them).
   What it shares with the other buildings is in buildings.js. */

import { Detail, bolt, placard } from './detail.js';
import { def, Geo, riser } from './common.js';
import { swing, louvres } from './buildings.js';

def({
  type: 'kiosk', name: 'Marshalling kiosk', short: 'Kiosk', group: 'site', desig: 'K1', kind: 'item',
  // What a drag on its handles may size or turn (grips.js)
  grips: { x: 'L', y: 'W', z: { k: 'H', base: P => P.base || 0.6 }, rot: true },
  params: [{ k: 'L', label: 'Width', unit: 'm', min: 0.4, max: 6, step: 0.05, def: () => 1.2 },
    { k: 'W', label: 'Depth', unit: 'm', min: 0.3, max: 3, step: 0.05, def: () => 0.6 },
    { k: 'H', label: 'Height', unit: 'm', min: 0.5, max: 3.5, step: 0.05, def: () => 1.5, tip: 'Height of the cabinet itself. On a 0.6 m plinth a 1.5 m cabinet keeps its switches, fuses and terminals 1.0 to 1.8 m above ground.' },
    { k: 'base', label: 'Plinth height', unit: 'm', min: 0.1, max: 1.2, step: 0.05, def: () => 0.6, tip: 'Ground to the base of the cabinet: at least 600 mm, clear of splash and flood water at the gland plate (TransGrid).' }],
  // Doors at the front (local -y); the cables come up into it from the trench behind (local +y).
  // A galvanised or stainless IP55 cabinet on a concrete plinth with an open base for the glands,
  // a sloping rain hood over double doors, a nameplate and a louvred vent on each side.
  build(P) {
    const g = new Geo(), L = P.L, W = P.W, H = P.H, pz = P.base || 0.6;
    g.box(0, 0, 0, L + 0.3, W + 0.3, pz, 'conc');
    riser(g, L / 2 + 0.16, 0, pz + 0.3);                             // earth cable from the kiosk's earth bar to a riser
    g.box(0, W / 2 - 0.15, pz - 0.01, Math.min(0.6, L - 0.2), 0.2, 0.02, 'trench');   // cable entry slot through the plinth
    g.box(0, 0, pz, L, W, H, 'cab');
    // Rain hood: a roof plate overhanging 40 mm, stepped down to the back so water runs off
    g.box(0, 0.03, pz + H, L + 0.08, W + 0.1, 0.03, 'cab').noPlan = 1;
    g.box(0, 0.06, pz + H + 0.03, L + 0.04, W + 0.04, 0.03, 'cab').noPlan = 1;
    const d = new Detail(g);
    d.box(0, 0, pz, L + 0.035, W + 0.035, 0.035, 'steelw');
    for (const s of [-1, 1]) {
      for (const y of [-1, 1]) bolt(g, [s * (L / 2 + 0.055), y * W * 0.41, pz], undefined, 0.021);
      d.box(0, s * (W / 2 + 0.018), pz + H - 0.025, L + 0.04, 0.014, 0.025, 'galv');
    }
    const n = L >= 0.9 ? 2 : 1, w = L / n;
    for (let i = 0; i < n; i++) {
      const u = -L / 2 + (i + 0.5) * w;
      const hinge = u + (i ? 1 : -1) * (w / 2 - 0.023);
      for (const f of [0.15, 0.73]) {
        d.cyl(hinge, -W / 2 - 0.019, pz + f * H, 0.016, 0.11 * H, 'galv');
        d.box(hinge, -W / 2 - 0.018, pz + f * H, 0.06, 0.012, 0.11 * H, 'steel');
      }
      d.box(u + (i ? -1 : 1) * (w / 2 - 0.08), -W / 2 - 0.023, pz + H * 0.5 - 0.017, 0.055, 0.009, 0.174, 'galv');
      for (let j = 0; j < 4; j++) d.box(u, -W / 2 - 0.032, pz + H * (0.13 + j * 0.04), w * 0.53, 0.024, 0.012, 'steel');
      g.box(u, -W / 2 - 0.01, pz + 0.05, w - 0.04, 0.02, H - 0.1, 'door').noPlan = 1;
      g.box(u + (i ? -1 : 1) * (w / 2 - 0.08), -W / 2 - 0.03, pz + H * 0.5, 0.02, 0.03, 0.14, 'steelw').noPlan = 1;   // door handle
    }
    placard(g, [(w - L) / 2, -W / 2 - 0.031, pz + H * 0.75 + 0.04], [0, -1, 0], Math.min(0.4, w - 0.2), 0.08, 'kioskSign');
    g.box((w - L) / 2, -W / 2 - 0.025, pz + H * 0.75, Math.min(0.4, w - 0.2), 0.01, 0.08, 'sign').noPlan = 1;
    for (const s of [-1, 1]) louvres(g, 'y', 0, s * (L / 2 + 0.02), pz + H - 0.45, W * 0.6, 0.25);   // nameplate
    swing(g, 'x', -W / 2, 0, { a: -L / 2, b: L / 2, leaves: n, side: -1 }, pz);
    for (const s of [-1, 1]) g.box(s * (L / 2 + 0.005), 0, pz + H - 0.45, 0.01, W * 0.6, 0.25, 'door').noPlan = 1;   // vent louvres
    return { prims: g.p, term: {}, foot: { x: L / 2 + 0.15, y: W / 2 + 0.15 } };
  },
});
