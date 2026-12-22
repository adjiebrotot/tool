/* Marshalling kiosk (kiosk): one component of the library, in a file of its own (library.js gathers them).
   What it shares with the other buildings is in buildings.js.

   A bay marshalling kiosk is drawn the way utilities buy it (EirGrid OFS-SSS-402, Indian and
   Australian bay kiosk specifications) and makers build it (Acrastyle, Del Valle Box, KDM, IP
   Enclosures): a welded stainless or galvanised steel cabinet, IP55, standing on a galvanised
   channel base frame that is bolted down to a concrete plinth over its cable pit. The cables come
   up from below through the gland plate, from the trench behind it (local +y).
     - Doors at the front (local -y), and at the back too for front and rear access. A wide kiosk
       is built as sections no wider than 1.6 m, each with a single leaf (under 0.9 m) or a pair,
       a fixed post between sections. Lift-off hinges outside; the opening leaf of each section
       carries the three-point lock: a swing handle that folds into its housing, a lock cylinder
       and a padlock hasp, about 1.1 m above ground where the door allows. A small kiosk takes a
       quarter-turn lock instead.
     - A rain canopy on spacers over the roof (an air gap that shades the roof and lets the warm
       air out), overhanging most at the front, folded down at its edges as a drip edge. Lifting
       eyes at its corners on a cabinet tall enough to need a crane.
     - Natural ventilation against condensation (the thermostat-controlled heater is inside):
       inlet louvres low on the doors, outlet louvres high on the sides, insect mesh behind both.
     - Outside fittings: the kiosk nameplate and the maker's rating plate on the door, a
       weatherproof IEC 60309 socket box on its right-hand side for test kit and tools (110 V
       yellow, 400 V three-phase red), and an earth strap from the earth grid up the plinth to
       the earth stud on the base frame. */

import { Detail, bolt, placard } from './detail.js';
import { def, Geo, riser } from './common.js';
import { swing } from './buildings.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

def({
  type: 'kiosk', name: 'Marshalling kiosk', short: 'Kiosk', group: 'site', desig: 'K1', kind: 'item',
  // What a drag on its handles may size or turn (grips.js)
  grips: { x: 'L', y: 'W', z: { k: 'H', base: P => P.base || 0.6 }, rot: true },
  params: [{ k: 'L', label: 'Width', unit: 'm', min: 0.4, max: 6, step: 0.05, def: () => 1.2, tip: 'A kiosk wider than 1.6 m is built as sections side by side, each with its own doors.' },
    { k: 'W', label: 'Depth', unit: 'm', min: 0.3, max: 3, step: 0.05, def: () => 0.6 },
    { k: 'H', label: 'Height', unit: 'm', min: 0.5, max: 3.5, step: 0.05, def: () => 1.5, tip: 'Height of the cabinet itself, under its rain canopy. On a 0.6 m plinth a 1.5 m cabinet keeps its switches, fuses and terminals 1.0 to 1.8 m above ground.' },
    { k: 'base', label: 'Plinth height', unit: 'm', min: 0.1, max: 1.2, step: 0.05, def: () => 0.6, tip: 'Ground to the base of the cabinet, its base frame included: at least 600 mm, clear of splash and flood water at the gland plate (TransGrid).' },
    { k: 'access', label: 'Doors', opts: [['front', 'Front only'], ['both', 'Front and rear']], def: () => 'front', tip: 'Front only where the kiosk backs onto the cable trench or space is tight. Front and rear where the terminal rails are worked from both sides (EirGrid bay kiosks).' }],
  build(P) {
    const g = new Geo(), d = new Detail(g), L = P.L, W = P.W, H = P.H, pz = P.base || 0.6;
    const fb = Math.min(0.1, pz * 0.5), zc = pz - fb;   // the base frame's height, the plinth's top
    // Plinth over the cable pit, and the slot through it under the gland plate
    g.box(0, 0, 0, L + 0.3, W + 0.3, zc, 'conc');
    g.box(0, Math.max(0, W / 2 - 0.15), zc - 0.01, Math.max(0.15, Math.min(0.6, L - 0.2)), Math.min(0.2, W - 0.1), 0.02, 'trench');
    // Base frame: galvanised channels round the foot of the cabinet, bolted down at its corners
    const cw = Math.min(0.05, L / 8, W / 8);
    for (const s of [-1, 1]) {
      g.box(0, s * (W / 2 - cw / 2), zc, L, cw, fb, 'galv').noPlan = 1;
      g.box(s * (L / 2 - cw / 2), 0, zc, cw, W - 2 * cw, fb, 'galv').noPlan = 1;
      for (const t of [-1, 1]) {
        const y = t * Math.max(0.04, W / 2 - 0.07);
        d.box(s * (L / 2 + 0.03), y, zc, 0.06, 0.08, 0.008, 'galv');                      // fixing foot
        d.box(s * (L / 2 + 0.003), y, zc, 0.006, 0.08, Math.min(fb, 0.06), 'galv');
        bolt(g, [s * (L / 2 + 0.035), y, zc + 0.008], undefined, 0.011);                  // anchor bolt
      }
    }
    // Earth: a strap from the grid up the plinth, over its edge to the stud on the base frame
    const ye = W * 0.25;
    riser(g, L / 2 + 0.154, ye, zc);
    d.box(L / 2 + 0.077, ye, zc, 0.154, 0.04, 0.006, 'cu');
    d.box(L / 2 + 0.008, ye, zc + fb * 0.5 - 0.014, 0.016, 0.028, 0.028, 'brass');
    bolt(g, [L / 2 + 0.016, ye, zc + fb * 0.5], [1, 0, 0], 0.008);

    // The cabinet
    g.box(0, 0, pz, L, W, H, 'cab');

    // Rain canopy on spacers, overhanging 60 mm at the front, 40 mm at the sides, 30 mm at the back
    const ga = 0.025, oF = 0.06, oS = 0.04, oB = 0.03, zr = pz + H + ga, cy = (oB - oF) / 2;
    g.box(0, cy, zr, L + 2 * oS, W + oF + oB, 0.006, 'cab').noPlan = 1;
    g.box(0, -W / 2 - oF + 0.002, zr - 0.044, L + 2 * oS, 0.004, 0.05, 'cab').noPlan = 1;   // drip edge, deepest at the front
    g.box(0, W / 2 + oB - 0.002, zr - 0.024, L + 2 * oS, 0.004, 0.03, 'cab').noPlan = 1;
    for (const s of [-1, 1]) g.box(s * (L / 2 + oS - 0.002), cy, zr - 0.034, 0.004, W + oF + oB, 0.04, 'cab').noPlan = 1;
    for (const f of L > 1.7 ? [-1, 0, 1] : [-1, 1]) for (const t of [-1, 1]) d.box(f * (L / 2 - 0.06), t * (W / 2 - 0.06), pz + H, 0.04, 0.04, ga, 'steelw');
    if (H >= 0.8) for (const s of [-1, 1]) for (const t of [-1, 1]) {
      const x = s * (L / 2 - 0.07), y = t * (W / 2 - 0.07), z = zr + 0.006, r = 0.016;
      d.cyl(x, y, z, 0.011, 0.005, 'galv');
      d.cyl(x, y, z, 0.0055, 0.014, 'galv');
      const pts = [];
      for (let i = 0; i <= 12; i++) { const a = Math.PI * 2 * i / 12; pts.push([x + r * Math.sin(a), y, z + 0.014 + r - r * Math.cos(a)]); }
      d.tube(pts, 0.0045, 'galv');                                                         // lifting eye
    }

    // Doors, in sections no wider than 1.6 m
    const nS = Math.max(1, Math.ceil((L - 0.02) / 1.6)), sw = L / nS, nl = sw >= 0.9 ? 2 : 1, mg = 0.02, gap = 0.01;
    const dz0 = pz + Math.min(0.05, H * 0.06), dz1 = pz + H - Math.min(0.05, H * 0.06), dh = dz1 - dz0;
    const lw = (sw - 2 * mg - (nl - 1) * gap) / nl;
    for (const fy of P.access === 'both' ? [-1, 1] : [-1]) {
      const yo = v => fy * (W / 2 + v);   // a depth out from this face
      for (let i = 0; i < nS; i++) {
        const a = -L / 2 + i * sw, b = a + sw;
        if (i) d.box(a, yo(0.01), pz, 0.03, 0.02, H, 'cab');   // the fixed post between sections
        for (let j = 0; j < nl; j++) {
          const x0 = a + mg + j * (lw + gap), x1 = x0 + lw, u = (x0 + x1) / 2;
          g.box(u, yo(0.01), dz0, lw, 0.02, dh, 'door').noPlan = 1;
          if (j) d.box(x0 - gap / 2, yo(0.009), dz0 + 0.01, gap * 0.6, 0.018, dh - 0.02, 'rubber');   // door seal between the pair
          // Lift-off hinges on the outer edge of each leaf (a single leaf hangs on its left)
          const xh = j === 0 ? x0 - 0.004 : x1 + 0.004, side = j === 0 ? 1 : -1;
          const hl = Math.min(0.08, dh * 0.12);
          for (const f of dh > 1.3 ? [0.1, 0.5, 0.9] : [0.12, 0.88]) {
            const z = dz0 + f * dh - hl / 2;
            d.cyl(xh, yo(0.024), z, 0.009, hl, 'galv');
            d.box(xh + side * 0.017, yo(0.0215), z + hl * 0.1, 0.028, 0.003, hl * 0.8, 'galv');
          }
          // Inlet louvres low on the leaf, insect mesh behind the blades
          if (dh >= 0.8 && lw >= 0.3) {
            const vw = lw * 0.62, vh = Math.min(0.2, dh * 0.14), vz = dz0 + 0.07, n = Math.max(3, Math.round(vh / 0.028));
            d.box(u, yo(0.021), vz, vw, 0.002, vh, 'rubber');
            for (let k = 0; k < n; k++) d.box(u, yo(0.026), vz + (k + 0.3) * vh / n, vw, 0.009, vh / n * 0.5, 'door');
            for (const e of [-1, 1]) d.box(u + e * (vw / 2 + 0.006), yo(0.025), vz - 0.006, 0.012, 0.01, vh + 0.012, 'door');
          }
          // The opening leaf (the second of a pair, or a single leaf) carries the lock
          if (j === nl - 1) {
            const ux = nl === 2 ? x0 + 0.055 : x1 - 0.055;
            if (dh >= 0.6 && lw >= 0.25) {
              const zh = clamp(1.1, dz0 + 0.16, dz1 - 0.16);
              g.box(ux, yo(0.024), zh - 0.095, 0.046, 0.008, 0.19, 'steelw').noPlan = 1;       // handle housing
              d.box(ux, yo(0.031), zh - 0.08, 0.024, 0.008, 0.14, 'alu');                     // swing handle, folded down
              d.box(ux, yo(0.037), zh - 0.03, 0.03, 0.006, 0.03, 'alu');                      // its grip
              d.cylAx([ux, yo(0.028), zh + 0.065], [ux, yo(0.034), zh + 0.065], 0.009, 'brass');   // lock cylinder
              d.box(ux, yo(0.037), zh - 0.1, 0.005, 0.018, 0.02, 'galv');                     // padlock hasp
            } else {
              const zh = dz0 + dh * 0.5;
              d.cylAx([ux, yo(0.02), zh], [ux, yo(0.03), zh], 0.012, 'steelw');              // quarter-turn lock
              d.box(ux, yo(0.033), zh - 0.009, 0.006, 0.006, 0.018, 'alu');
            }
          }
          // Front, first leaf: the kiosk nameplate, the maker's rating plate under it
          if (fy < 0 && i === 0 && j === 0) {
            const pw = Math.min(0.3, lw * 0.7), ph = Math.min(0.075, dh * 0.15), zn = dz1 - Math.min(0.1, dh * 0.15);
            const S = placard(g, [u, -W / 2 - 0.031, zn], [0, -1, 0], pw, ph, 'kiosk');
            g.box(u, -W / 2 - 0.025, zn - S.h / 2, S.w, 0.01, S.h, 'sign').noPlan = 1;
            if (dh >= 0.9 && lw >= 0.25) placard(g, [u, -W / 2 - 0.0215, zn - S.h / 2 - 0.08], [0, -1, 0], 0.13, 0.09, 'np');
          }
        }
        swing(g, 'x', fy * W / 2, 0, { a, b, leaves: nl, side: fy }, pz);
      }
    }

    // Outlet louvres high on both sides, mesh behind, a hood over them
    const vh2 = Math.min(0.25, H * 0.17), vw2 = W * 0.6, vz2 = pz + H - 0.08 - vh2;
    if (H >= 0.7) for (const s of [-1, 1]) {
      g.box(s * (L / 2 + 0.005), 0, vz2, 0.01, vw2, vh2, 'door').noPlan = 1;
      d.box(s * (L / 2 + 0.011), 0, vz2 + 0.01, 0.002, vw2 - 0.03, vh2 - 0.02, 'rubber');
      const n = Math.max(2, Math.round(vh2 / 0.03));
      for (let k = 0; k < n; k++) d.box(s * (L / 2 + 0.016), 0, vz2 + 0.01 + (k + 0.3) * (vh2 - 0.02) / n, 0.009, vw2 - 0.03, (vh2 - 0.02) / n * 0.5, 'cab');
      d.box(s * (L / 2 + 0.022), 0, vz2 + vh2, 0.024, vw2 + 0.02, 0.008, 'cab');
    }
    // Socket outlet box on the right-hand side, about 1 m above ground: 110 V and 400 V, IEC 60309
    const zs = clamp(1.0, pz + 0.14, pz + H - 0.2);
    if (W >= 0.4 && H >= 0.9 && zs + 0.09 < (H >= 0.7 ? vz2 : pz + H) - 0.04) {
      const yb = -W * 0.12, x0 = L / 2, bw = Math.min(0.26, W * 0.6);
      d.box(x0 + 0.05, yb, zs - 0.09, 0.1, bw, 0.18, 'paint');
      for (const [k, m] of [[-1, 'warn'], [1, 'indC']]) {
        const y = yb + k * bw * 0.24;
        d.cylAx([x0 + 0.1, y, zs - 0.01], [x0 + 0.135, y, zs - 0.018], Math.min(0.032, bw * 0.2), m);
        d.box(x0 + 0.14, y, zs + 0.006, 0.01, Math.min(0.06, bw * 0.36), 0.045, m);   // spring lid
      }
    }
    return { prims: g.p, term: {}, foot: { x: L / 2 + 0.15, y: W / 2 + 0.15 } };
  },
});
