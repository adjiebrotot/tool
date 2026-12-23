/* Neutral earthing resistor (ner): one component of the library, in a file of its own (library.js gathers them).
   What it shares with the other transformers, reactors, capacitor banks and fire walls is in power.js. */

import { roundedRun, insR } from '../geo.js';
import { Detail, hatch, gland, bolt, placard } from './detail.js';
import { def, Geo, anchors } from './common.js';
import { nerCable, bushing } from './power.js';

/* How big a resistor of this rating is. The elements take the whole fault energy as heat for the
   time rating (IEEE 32 and ENWL ES350: 10 s, stainless steel up to 760 °C), so the steel, and so
   the enclosure, grows with phase voltage × current × time. Makers build them from modules of
   element packs stacked in tiers about 170 mm apart, a module about 1.1 m wide, two to nine tiers
   high (Danotherm's one, two and three module enclosures, 1.19 to 2.38 m high); a module of nine
   tiers takes an 11 kV, 1000 A, 10 s duty (about 65 MJ), which ENWL fits in a 1.1 m wide body.
   More energy is more modules side by side, then a second row. Clearances inside, and the
   standoff insulators under the packs, grow with the phase voltage the elements rise to in a
   fault. Below 150 A the elements are edge-wound strip coils rather than stamped grids. */
const TIER = 0.17, MOD = 1.1, PACK = 0.55, MJ_TIER = 7.5, MAX_TIERS = 9, MAX_MODS = 10;
export function nerSize(P) {
  const uph = P.un / Math.sqrt(3), amps = uph * 1000 / P.ohm, sec = P.sec || 10, mj = uph * amps * sec / 1000;
  const tiers = Math.max(2, Math.ceil(mj / MJ_TIER));
  const n = Math.min(MAX_MODS, Math.ceil(tiers / MAX_TIERS)), rows = n > 4 ? 2 : 1, cols = Math.ceil(n / rows);
  const f = Math.min(MAX_TIERS, Math.max(2, Math.ceil(tiers / (rows * cols))));
  const clr = 0.08 + 0.005 * uph, insH = 0.12 + 0.004 * uph;
  return { uph, amps, mj, cols, rows, f, clr, insH, coil: amps < 150,
    L: cols * MOD + 2 * clr, W: rows * (PACK + 0.25) + 2 * clr, H: 0.55 + insH + f * TIER + clr };
}

def({
  type: 'ner', name: 'Neutral earthing resistor', short: 'Earthing resistor', group: 'tx', desig: 'NER1', kind: 'item',
  // What a drag on its handles may size or turn (grips.js)
  grips: { rot: true },
  params: [{ k: 'ohm', label: 'Resistance', unit: 'Ω', min: 0.1, max: 1000, step: 0.1, def: () => 20 },
    { k: 'un', label: 'System voltage', unit: 'kV', min: 0.4, max: 132, step: 0.1, def: () => 33, tip: 'Of the winding whose neutral it earths. Sets the entry bushing or cable box.' },
    { k: 'sec', label: 'Time rating', unit: 's', min: 1, max: 60, step: 1, def: () => 10, tip: 'How long it carries the full earth fault current. 10 s is usual (IEEE 32, ENWL ES350). The elements, and so the enclosure, grow with the phase voltage times the current times this time.' },
    { k: 'entry', label: 'Neutral entry', opts: [['auto', 'Cable box up to 11 kV, else a bushing'], ['cable', 'Cable box'], ['bush', 'Bushing on the roof']], def: () => 'auto', tip: '', tipOpts: {
      auto: 'up to 11 kV the neutral usually comes by cable, so a cable box; above it a bushing on the roof.',
      cable: 'a single-core cable comes in from below, its CTs slipped over the cable under the box.',
      bush: 'its earthed flange at least 2.9 m up (ENWL ES350), fed by a cable up a post to an outdoor termination.' } }],
  build(P) {
    /* Stainless steel grid packs (edge-wound strip coils for small currents) on stainless rods,
       stacked in tiers on porcelain standoffs, the tiers in series by copper links, inside a
       ventilated stainless enclosure (IP23): louvred sides with vermin mesh behind them, a
       screened bottom, bolted end covers that come off to reach the elements, and a canopy over
       the roof with an air gap so the sun does not heat it and the hot air leaves. The enclosure
       stands on a galvanised frame over a concrete pad, high enough to put the neutral bushing's
       earthed flange at least 2.9 m up; it is earthed by two studs at opposite corners. The
       neutral comes in through a bushing on a terminal box at one end, the cable rising up a post
       beside it to an outdoor termination, or by cable into a cable box with slip-over CTs on the
       cable under it (ENWL ES350). The earth end leaves by an insulated bushing at the other end,
       through a window CT and a removable test link, down to the grid. */
    const g = new Geo(), d = new Detail(g), cable = nerCable(P), Z = nerSize(P);
    const { L, W, H, clr, insH, cols, rows, f } = Z, hl = L / 2, hw = W / 2;
    const z0 = cable ? 0.4 : Math.max(0.45, 2.9 - H - 0.16), zt = z0 + H, fz = z0 - 0.1;
    const xE = hl + 0.225;                                             // the terminal end, +x
    const right = cable ? xE + 0.45 : xE + 0.95 + 0.004 * P.un;        // duct, or the riser post
    const padR = cable ? right + 0.3 : xE + 0.45;
    g.box((padR - hl - 0.6) / 2, 0, 0, padR + hl + 0.6, W + 0.6, 0.15, 'conc');
    // Stand: legs at the corners and module joints, a channel frame under the enclosure
    const legX = [];
    for (let i = 0; i <= cols; i++) legX.push(i === 0 ? -hl + 0.06 : i === cols ? hl - 0.06 : -hl + clr + i * MOD);
    for (const x of legX) for (const sy of [-1, 1]) {
      const y = sy * (hw - 0.06);
      g.box(x, y, 0.15, 0.22, 0.22, 0.02, 'steel');
      anchors(g, x, y, 0.17, 0.22);
      if (fz > 0.2) g.box(x, y, 0.17, 0.1, 0.1, fz - 0.17, 'galv');
    }
    for (const sy of [-1, 1]) g.box(0, sy * (hw - 0.06), fz, L, 0.1, 0.1, 'galv');
    for (const x of legX) g.box(x, 0, fz, 0.1, W - 0.12, 0.1, 'galv');
    if (fz > 0.9) {
      for (let i = 0; i < cols; i++) for (const sy of [-1, 1]) d.cylAx([legX[i], sy * (hw - 0.06), 0.25], [legX[i + 1], sy * (hw - 0.06), fz - 0.05], 0.019, 'steel');
      for (const x of [legX[0], legX[cols]]) d.cylAx([x, -hw + 0.06, 0.25], [x, hw - 0.06, fz - 0.05], 0.019, 'steel');
    }

    // The enclosure's outline for the drawings; its frame, louvres and covers in 3D
    g.box(0, 0, z0, L, W, H, 'alu').only2d = true;
    d.box(0, 0, z0, L - 0.02, W - 0.02, 0.012, 'fence');               // screened bottom
    const postX = [-hl, ...legX.slice(1, -1), hl];
    for (const x of postX) for (const sy of [-1, 1]) d.box(x - Math.sign(x) * 0.025, sy * (hw - 0.025), z0, 0.05, 0.05, H, 'alu');
    for (const sy of [-1, 1]) for (const z of [z0, zt - 0.06]) d.box(0, sy * (hw - 0.025), z, L, 0.05, 0.06, 'alu');
    for (const sx of [-1, 1]) for (const z of [z0, zt - 0.06]) d.box(sx * (hl - 0.025), 0, z, 0.05, W, 0.06, 'alu');
    // Louvred sides, a panel per module bay, the vermin mesh behind the slats
    const zl0 = z0 + 0.12, zl1 = zt - 0.12, nl = Math.max(4, Math.round((zl1 - zl0) / 0.075));
    for (let i = 0; i + 1 < postX.length; i++) {
      const a = postX[i] + (i ? 0.025 : 0.05), b = postX[i + 1] - (i + 2 < postX.length ? 0.025 : 0.05), cx = (a + b) / 2, w = b - a;
      for (const sy of [-1, 1]) {
        d.box(cx, sy * (hw - 0.05), z0 + 0.06, w, 0.006, H - 0.12, 'fence');
        for (let k = 0; k < nl; k++) d.box(cx, sy * (hw - 0.012), zl0 + k * (zl1 - zl0) / nl, w - 0.02, 0.05, 0.03, 'alu');
        for (const z of [zl0 - 0.04, zl1]) d.box(cx, sy * hw, z, w, 0.014, 0.04, 'alu');
      }
    }
    // Bolted end covers, lifted off by their handles to reach the elements
    for (const sx of [-1, 1]) {
      const x = sx * (hl + 0.012), zh = z0 + H * 0.5;
      d.box(sx * (hl + 0.006), 0, z0 + 0.06, 0.012, W - 0.1, H - 0.12, 'alu');
      for (const fy of [-0.4, 0, 0.4]) for (const dz of [0.09, H - 0.09]) bolt(g, [x, fy * (W - 0.1), z0 + dz], [sx, 0, 0], 0.01);
      for (const fy of [-0.47, 0.47]) for (const fh of [0.35, 0.65]) bolt(g, [x, fy * (W - 0.1), z0 + fh * H], [sx, 0, 0], 0.01);
      for (const fy of [-0.25, 0.25]) d.tube([[x, fy * W - 0.06, zh], [sx * (hl + 0.06), fy * W - 0.06, zh], [sx * (hl + 0.06), fy * W + 0.06, zh], [x, fy * W + 0.06, zh]], 0.008, 'steel');
    }
    // Roof, and a canopy over it on spacers with an air gap; lifting eyes on the canopy
    g.box(0, 0, zt, L + 0.02, W + 0.02, 0.03, 'alu');
    for (const x of postX) for (const sy of [-1, 1]) d.box(x - Math.sign(x) * 0.05, sy * (hw - 0.05), zt + 0.03, 0.06, 0.06, 0.06, 'galv');
    g.box(0, 0, zt + 0.09, L + 0.16, W + 0.16, 0.04, 'alu');
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
      const x = sx * (hl - 0.12), y = sy * (hw - 0.12);
      d.box(x, y, zt + 0.13, 0.1, 0.014, 0.06, 'galv');
      d.cylAx([x, y - 0.012, zt + 0.17], [x, y + 0.012, zt + 0.17], 0.035, 'galv').bore = 0.018;
    }

    // Elements: modules of tiers on standoffs, linked in series from the earth end (-x, bottom
    // tier of the first module) to the neutral end (top tier of the last module)
    const zb = z0 + 0.12, zp0 = zb + insH + 0.03, ph = 0.12, pl = MOD - 0.2, zMid = j => zp0 + j * TIER + ph / 2;
    const mods = [];
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) mods.push([-hl + clr + (c + 0.5) * MOD, rows > 1 ? (r - 0.5) * (PACK + 0.25) : 0]);
    const exit = f % 2 ? 1 : -1;                                       // the end the top tier leaves at
    mods.forEach(([mx, my], m) => {
      d.box(mx, my, z0 + 0.06, pl + 0.1, PACK + 0.12, 0.06, 'galv');    // channel base inside
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
        d.ins(mx + sx * (pl / 2 - 0.05), my + sy * (PACK / 2 - 0.04), zb, insH, 0.05, 0.03);
        d.box(mx + sx * (pl / 2 - 0.05), my + sy * (PACK / 2 - 0.04), zb + insH, 0.08, 0.08, 0.03, 'galv');
      }
      for (let j = 0; j < f; j++) {
        const z = zp0 + j * TIER;
        if (Z.coil) for (let k = 0; k < 4; k++) {
          const x = mx - pl / 2 + 0.12 + k * (pl - 0.24) / 3;
          d.cylAx([x, my - PACK / 2 + 0.05, z + ph / 2], [x, my + PACK / 2 - 0.05, z + ph / 2], 0.05, 'coil');   // edge-wound coil
        } else {
          d.box(mx, my, z, pl - 0.06, PACK - 0.06, ph, 'coil');            // stamped grid plates packed on the rods
          for (let k = 1; k < 4; k++) d.box(mx - pl / 2 + k * pl / 4, my, z - 0.005, 0.012, PACK - 0.04, ph + 0.01, 'steelw');   // spacers
        }
        for (const sy of [-1, 1]) {
          d.cylAx([mx - pl / 2 - 0.02, my + sy * PACK * 0.32, z + ph / 2], [mx + pl / 2 + 0.02, my + sy * PACK * 0.32, z + ph / 2], 0.012, 'steel');   // tie rods
          for (const sx of [-1, 1]) {
            d.box(mx + sx * (pl / 2 - 0.01), my + sy * (PACK / 2 - 0.02), z - 0.01, 0.03, 0.04, ph + 0.02, 'galv');   // frame end
            if (j) d.cyl(mx + sx * (pl / 2 - 0.01), my + sy * (PACK / 2 - 0.02), z - TIER + ph + 0.01, 0.018, TIER - ph - 0.02, 'porcg');   // insulator between tiers
          }
        }
        for (const sx of [-1, 1]) d.box(mx + sx * (pl / 2 + 0.01), my, z - 0.005, 0.018, 0.06, ph + 0.01, 'steel');   // terminal plates
        if (j) d.box(mx + (j % 2 ? 1 : -1) * (pl / 2 + 0.03), my, z - TIER + ph / 2, 0.012, 0.05, TIER, 'cu');   // series link
      }
      if (m + 1 < mods.length) {                                         // on to the next module
        const [nx, ny] = mods[m + 1], x = mx + exit * (pl / 2 + 0.03);
        d.tube([[x, my, zMid(f - 1)], [x, my, zMid(f - 1) + 0.14], [nx - pl / 2 - 0.03, ny, zMid(f - 1) + 0.14], [nx - pl / 2 - 0.03, ny, zMid(0)]], 0.012, 'cu');
      }
    });
    const [lx, ly] = mods[mods.length - 1], nIn = [lx + exit * (pl / 2 + 0.03), ly, zMid(f - 1)];   // the neutral end of the elements

    // Earthing studs at two opposite corners of the frame, copper leads to the grid
    for (const [sx, sy] of [[1, 1], [-1, -1]]) {
      g.box(sx * (hl - 0.06), sy * (hw + 0.01), fz + 0.02, 0.06, 0.03, 0.06, 'brass');
      g.tube([[sx * (hl - 0.06), sy * (hw + 0.03), fz + 0.05], [sx * (hl - 0.06), sy * (hw + 0.03), 0.2], [sx * (hl + 0.2), sy * (hw + 0.3), -0.4]], 0.01, 'cu').earthTail = true;
    }

    let t, entry;
    if (cable) {
      /* Cable box on the end, its gland plate 0.6 m up or more; the CTs on a plate under it round
         the cable, their wiring to a terminal box 1 to 1.5 m up (ENWL ES350, SEC 57-SDMS-01) */
      const xb = hl + 0.165, zc = Math.max(0.65, z0 + 0.1), hc = Math.min(0.8, zt - 0.05 - zc);
      g.box(xb, 0, zc, 0.33, 0.45, hc, 'cab');
      hatch(g, [xb + 0.165, 0, zc + 0.03], [1, 0, 0], 0.4, hc - 0.06);
      g.box(xb, 0, zc - 0.04, 0.31, 0.43, 0.04, 'steel');               // gland plate
      gland(g, xb, 0, zc - 0.04, 0.03);
      g.tube(roundedRun([[xb, 0, zc - 0.04], [xb, 0, 0.3], [xb + 0.3, 0, -0.2], [xb + 0.3, 0, -0.9]], 0.24), 0.03, 'cable');
      d.box(hl + 0.01, 0, zc - 0.46, 0.02, 0.3, 0.42, 'galv');           // CT mounting plate
      for (const k of [0, 1]) {
        g.cyl(xb, 0, zc - 0.2 - k * 0.17, 0.1, 0.12, 'tank');               // slip-over CTs
        d.box(hl + 0.04, 0, zc - 0.17 - k * 0.17, 0.05, 0.06, 0.06, 'galv');
      }
      const zk = Math.max(1.0, Math.min(1.3, zt - 0.4));
      const yk = -Math.min(0.37, hw - 0.13);
      g.box(hl + 0.08, yk, zk, 0.14, 0.2, 0.26, 'cab');                    // CT terminal box on the end cover
      d.tube([[xb, -0.1, zc - 0.25], [hl + 0.08, yk, zc - 0.25], [hl + 0.08, yk, zk]], 0.012, 'galv');
      g.box(xb + 0.3, 0, -0.9, 0.5, 0.5, 0.75, 'trench');               // duct entry
      d.tube([[hl - 0.02, 0, zc + 0.3], [nIn[0], 0, zc + 0.3], nIn], 0.012, 'cu');
      t = [xb, 0, zc + hc / 2]; entry = [xb + 0.3, 0, -0.9];
    } else {
      /* Terminal box on the end carrying the bushing, the neutral CT inside it and its wiring down
         to a terminal box 1 to 1.5 m up; the neutral cable rises up a post beside it to an outdoor
         termination and a short jumper over to the bushing */
      const hb = Math.min(0.75, H - 0.1);
      g.box(xE, 0, zt - hb, 0.45, 0.6, hb, 'alu');
      hatch(g, [xE + 0.225, 0, zt - hb + 0.05], [1, 0, 0], 0.5, hb - 0.1);
      g.box(xE, 0, zt, 0.47, 0.62, 0.03, 'alu');
      t = bushing(g, xE, 0, zt + 0.03, Math.max(12, P.un * 1.33), { mul: 0.6, turret: 0.1, horns: false });
      const zk = Math.max(1.0, Math.min(1.4, zt - hb - 0.3));
      g.box(xE, -0.42, zk, 0.24, 0.16, 0.28, 'cab');                       // CT terminal box on its own post
      g.box(xE, -0.42, 0.15, 0.16, 0.16, 0.02, 'steel');
      g.box(xE, -0.42 - 0.11, 0.17, 0.06, 0.06, zk + 0.2 - 0.17, 'galv');
      d.tube([[xE - 0.08, -0.25, zt - hb], [xE - 0.08, -0.25, zk + 0.36], [xE - 0.08, -0.42, zk + 0.36], [xE - 0.08, -0.42, zk + 0.28]], 0.012, 'galv');
      d.tube([[xE - 0.15, 0, zt - 0.2], [nIn[0], ly, zt - 0.2], nIn], 0.012, 'cu');
      // The riser post and outdoor termination
      const xr = right, Lt = 0.3 + 0.008 * P.un, ri = insR(Lt), zTop = t[2] - 0.05, zB = zTop - Lt - 0.14;
      g.box(xr + 0.06, 0, 0, 0.6, 0.6, 0.15, 'conc');
      g.box(xr + 0.12, 0, 0.15, 0.25, 0.25, 0.02, 'steel');
      anchors(g, xr + 0.12, 0, 0.17, 0.25);
      g.box(xr + 0.12, 0, 0.17, 0.12, 0.12, zB - 0.24, 'galv');
      g.box(xr + 0.04, 0, zB - 0.07, 0.3, 0.2, 0.02, 'galv');             // bracket
      g.tube([[xr, 0, -0.9], [xr, 0, zB - 0.05]], 0.025, 'cable');
      for (let z = 0.5; z < zB - 0.3; z += 0.6) d.box(xr + 0.03, 0, z, 0.1, 0.08, 0.05, 'steel');   // cable cleats
      g.cyl(xr, 0, zB - 0.05, 0.05, 0.14, 'rubber', 0.035);                 // stress cone and seal
      g.ins(xr, 0, zB + 0.09, Lt, ri.r * 0.9, ri.rc * 0.8, 'poly');
      g.cyl(xr, 0, zTop - 0.05, 0.04, 0.08, 'alu');
      g.box(xr, 0, zTop + 0.03, 0.04, 0.012, 0.07, 'alu');                // palm
      g.tube([[xr, 0, zTop + 0.08], [(xr + xE) / 2, 0, Math.max(zTop, t[2]) + 0.12], [xE, 0, t[2] - 0.02]], 0.012, 'cond');
      entry = [xr, 0, -0.9];
    }

    // Earth end: insulated bushing, window CT, removable test link, down to the grid
    const zE = Math.min(zt - 0.3, Math.max(z0 + 0.35, 1.25)), xe = -hl - 0.28, zL = Math.max(0.45, zE - 0.75);
    const [fx, fy] = mods[0];
    g.box(-hl - 0.01, 0, zE - 0.09, 0.02, 0.18, 0.18, 'alu');               // bushing plate
    g.insAx([-hl - 0.02, 0, zE], [-hl - 0.2, 0, zE], 0.045, 0.022);
    d.tube([[-hl + 0.02, 0, zE], [fx - pl / 2 - 0.08, fy, zE], [fx - pl / 2 - 0.08, fy, zMid(0)], [fx - pl / 2 - 0.01, fy, zMid(0)]], 0.01, 'cu');
    g.tube([[-hl - 0.2, 0, zE], [xe, 0, zE - 0.05], [xe, 0, zL + 0.2]], 0.012, 'cu');
    g.cyl(xe, 0, zE - 0.42, 0.09, 0.1, 'tank');                              // window CT round the bar
    d.box(-hl - 0.13, 0, zE - 0.4, 0.16, 0.04, 0.03, 'galv');
    g.box(-hl - 0.17, 0, zL - 0.1, 0.02, 0.2, 0.42, 'galv');                 // test link plate
    g.box(-hl - 0.17, 0, 0.15, 0.16, 0.16, 0.02, 'steel');                    // its post, which carries the CT too
    g.box(-hl - 0.17, 0, 0.17, 0.06, 0.06, zE - 0.55, 'galv');
    for (const z of [zL - 0.05, zL + 0.17]) {
      d.cylAx([-hl - 0.18, 0, z], [xe + 0.025, 0, z], 0.025, 'porcg');
      d.box(xe, 0, z - 0.025, 0.05, 0.05, 0.05, 'brass');
    }
    g.box(xe - 0.03, 0, zL - 0.04, 0.01, 0.04, 0.26, 'cu');                  // the removable link
    for (const z of [zL - 0.02, zL + 0.2]) bolt(g, [xe - 0.035, 0, z], [-1, 0, 0], 0.008);
    g.tube([[xe, 0, zL - 0.05], [xe, 0, 0.2], [xe - 0.25, 0.3, -0.4]], 0.012, 'cu').earthTail = true;

    // Danger sign and stainless rating plate on the front
    const zs = z0 + H * 0.55;
    g.box(0, -hw - 0.03, zs, 0.3, 0.03, 0.2, 'sign').only2d = true;
    d.box(0, -hw - 0.04, zs, 0.3, 0.02, 0.2, 'sign');
    placard(g, [0, -hw - 0.051, zs + 0.1], [0, -1, 0], 0.3, 0.2, 'hv');
    d.box(hl - 0.3, -hw - 0.035, z0 + 0.25, 0.2, 0.01, 0.13, 'steelw');
    placard(g, [hl - 0.3, -hw - 0.041, z0 + 0.315], [0, -1, 0], 0.19, 0.11, 'np');

    return { prims: g.p, term: { n: t }, entry, boxed: cable, foot: { x: Math.max(padR, hl + 0.6), y: hw + 0.3 } };
  },
});
