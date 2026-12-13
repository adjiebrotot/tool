/* Transformers and reactive plant: power transformers, shunt reactors, capacitor banks,
   neutral earthing resistors, auxiliary transformers and fire walls.

   Oil-filled plant (a power transformer, a shunt reactor) is drawn as on a transformer bay
   general arrangement (IEC 60076 outline, IEC 61936-1 clause 8.7 containment and separation):

     local frame   x across the unit, +x towards the HV bay (HV bushings), -x towards the road
                   (LV side, and the way the unit is rolled out); y along the tank, radiators at
                   both ends, the conservator over the +y end, the on-load tap changer at -y
     levels        concrete plinth, rails, skid base, tank with its stiffeners and cover
     on the tank   bushing turrets and bushings (arcing horns up to 245 kV, grading rings from
                   220 kV), neutral bushing, LV bushings or a side-wall LV cable box with its cables
                   going down into a duct, conservator with the Buchholz relay pipe and breathers,
                   OLTC head and its motor drive cabinet, marshalling cabinet, jacking pads, lugs
     around it     a bund: a pit of the depth that holds 110% of the oil under crushed rock, with
                   walls 0.3 m over ground (a low roll-over kerb on the removal side), rail beams
                   out to the kerb, a sump and a drain to an oil separator chamber outside
     fire walls    at the bund ends where the oil separation G is not met: as long as the bund
                   plus 0.6 m each side, as high as the conservator (IEC 61936-1) plus 0.3 m

   oilGeom() sizes the outline; build(), the bund depth default and the generator's spacing all
   read it, so the drawing, the containment check and the layout agree.                       */

import { Geo, insR, classOf, clearanceN, def, r2, pad, pedestal } from './common.js';

const RAD_D = 1.15;                     // depth of a radiator bank out from the tank end
const ZP = 0.3, ZR = 0.12, ZS = 0.18;   // plinth top over FGL, rail height, skid base depth
const WT = 0.25;                        // bund wall thickness

/* ---- Shared sizing ------------------------------------------------------------------------- */
function txDefaults(mva) {
  const L = 2.3 * Math.pow(mva, 0.25);
  // Tank width stays inside what road and rail transport take (about 4.2 m)
  return { L: r2(L), W: r2(Math.min(4.2, 0.3 * L + 1.0)), H: r2(1.5 + 0.36 * L), oil: Math.round(1400 * Math.pow(mva, 0.7) / 100) * 100 };
}
function reactorDims(P) {
  // A gapped-core shunt reactor is a squat, nearly square tank (a three-limb core in one tank), far
  // lower than a transformer of the same Mvar, with radiators on one side up to about 60 Mvar.
  const L = 1.35 * Math.pow(P.mvar, 0.25) + 1.2;
  return { L, W: Math.min(3.8, 0.8 * L), H: 1.7 + 0.18 * L, radN: P.mvar < 30 ? 1 : 2, radOne: P.mvar < 60, single: true };
}
/* The outline of an oil-filled unit, from its tank (L, W, H), radiator banks, bund margin and oil.
   bx, by: half sizes of the inside of the bund; area: its free area (plinth and rail beams out). */
function oilGeom(D) {
  const radD = D.radN > 0 ? RAD_D : 0;
  const zb = ZP + ZR + ZS, zt = zb + D.H, zc = zt + 0.1;
  const px = D.W / 2 + 0.4, py = D.L / 2 + radD + 0.3;
  const bx = D.W / 2 + 0.6 + D.bundM, by = D.L / 2 + radD + 0.5 + D.bundM;
  const area = Math.max(1, 4 * bx * by - 4 * px * py - 2 * 0.5 * Math.max(0, bx - px));
  /* Conservator: about 8.5% of the oil, across the tank over its +y end. Its +x end stops short
     of the nearest HV bushing, so the bushing's terminal keeps N to it (phase to earth). */
  const Vc = Math.max(0.15, 0.085 * (D.oil || 0) / 1000), cy = D.L / 2 + 0.1, x0 = -(D.W / 2 + 0.4);
  let x1 = D.W / 2 + 0.4, cr = 0.28;
  for (let i = 0; i < 3; i++) {
    const clen = x1 - x0;
    cr = Math.min(0.85, Math.max(0.28, Math.sqrt(Vc / (Math.PI * clen))));
    if (D.hv && D.hvS != null) {
      const k = classOf(D.hv), N = clearanceN(k.Um, k.LI, k.SI).pe / 1000;
      const xb = D.hvX, dy = Math.abs(cy - D.hvS), tr = 0.2 + D.hv / 1500;
      const dz = Math.max(0, zc + bushTop(D.hv, 1.12) - (zc + 1.0 + 2 * cr));
      const h = Math.sqrt(Math.max(0, N * N - dz * dz)) + cr, hp = tr + 0.3 + cr;   // electrical, physical
      const need = Math.max(h, hp);
      x1 = dy >= need ? D.W / 2 + 0.4 : Math.min(D.W / 2 + 0.4, xb - Math.sqrt(need * need - dy * dy));
      x1 = Math.max(x1, x0 + 1.2);
    }
  }
  // Short of the bushings, it may overhang the LV side on its brackets to keep its volume
  const xa = Math.max(-(D.W / 2 + 1.4), Math.min(x0, x1 - (D.W + 0.8)));
  if (xa < x0) cr = Math.min(0.85, Math.max(0.28, Math.sqrt(Vc / (Math.PI * (x1 - xa)))));
  const clen = x1 - xa, cx = (xa + x1) / 2, cz = zc + 1.0 + cr;
  return { radD, zb, zt, zc, px, py, bx, by, area, clen, cx, cr, cy, cz, consTop: cz + cr };
}
// Depth that makes the bund hold 110% of the oil (at least 0.9 m), from the outline build() draws.
function bundDepth(D) {
  const G = oilGeom(D);
  return r2(Math.min(3, Math.max(0.9, Math.ceil(1.1 * (D.oil || 0) / 1000 / G.area * 20) / 20)));
}
// Bushing spacing that keeps the phase to phase clearance between terminals.
function bushGap(kv) { const k = classOf(kv), n = clearanceN(k.Um, k.LI, k.SI); return n.pp / 1000 + 0.3; }
function bushLen(kv, mul) { return classOf(kv).ins * mul + 0.25; }
function turretH(kv) { return kv >= 66 ? 0.45 : 0.15; }
// Height of a bushing's terminal over the cover it stands on.
function bushTop(kv, mul) { return turretH(kv) + 0.06 + bushLen(kv, mul) + 0.28; }
// The LV goes out by cable through a cable box (up to 36 kV unless set otherwise).
function lvCable(P) { return P.lvTerm === 'cable' || (P.lvTerm !== 'bush' && P.lv <= 36); }
const hvNeutral = v => /^(YN|ZN)/.test(String(v == null ? 'YN' : v).trim());
const lvNeutral = v => /^[yz]n/.test(String(v || '').trim().replace(/^[A-Z]+/, ''));

/* A bushing on a turret (its CTs inside): flange, porcelain or composite with sheds, oil head and
   terminal stud. Arcing horns (gap about half the insulation) from 33 to 245 kV, a grading ring
   from 220 kV. dir: which way the horns face, in the xy plane. Gives the terminal point. */
function bushing(g, x, y, z, kv, o = {}) {
  const mul = o.mul == null ? 1.1 : o.mul, mat = o.mat || 'porc', L = bushLen(kv, mul), ri = insR(L);
  const tr = 0.2 + kv / 1500, th = o.turret == null ? turretH(kv) : o.turret;
  g.cyl(x, y, z, tr, th, 'tank', tr * 0.9);
  g.cyl(x, y, z + th, tr + 0.05, 0.06, 'tank');
  const z0 = z + th + 0.06;
  g.ins(x, y, z0, L, ri.r * 1.05, ri.rc * 1.5, mat);
  if (kv >= 33) g.cyl(x, y, z0 + L * 0.12, ri.r * 1.6, 0.05, 'alu');      // mounting flange between the oil end and the air end
  const zt = z0 + L;
  g.cyl(x, y, zt, ri.rc * 1.7, 0.14, 'alu');
  g.cyl(x, y, zt + 0.14, 0.03, 0.14, 'alu');
  if (kv >= 220) g.ring(x, y, zt - 0.05, 0.25 + kv / 2500, 0.035);
  if (kv >= 33 && kv <= 245 && o.horns !== false) {
    const d = o.dir || [1, 0], h = ri.r + 0.22, gp = 0.25 * L;
    g.tube([[x + d[0] * tr * 0.7, y + d[1] * tr * 0.7, z0 - 0.02], [x + d[0] * h, y + d[1] * h, z0 + 0.05], [x + d[0] * h, y + d[1] * h, z0 + gp]], 0.012, 'steel');
    g.tube([[x + d[0] * 0.06, y + d[1] * 0.06, zt + 0.1], [x + d[0] * h, y + d[1] * h, zt + 0.06], [x + d[0] * h, y + d[1] * h, zt - gp]], 0.012, 'steel');
  }
  return [x, y, zt + 0.28];
}

/* ---- The oil-filled unit: plinth, tank, cooling, conservator ---------------------------------- */
function oilUnit(g, D, G) {
  const { L, W, H } = D, { radD, zb, zt, zc, px, py, bx } = G;
  const floor = -(D.bundD || 0.9) - 0.25;
  // Plinth from the pit floor, rail beams out to the removal side kerb, rails, skid base
  g.box(0, 0, floor, 2 * px, 2 * py, ZP - floor, 'conc');
  for (const s of [-1, 1]) {
    const ry = s * L * 0.3;
    g.box(-(px + bx) / 2, ry, floor, bx - px, 0.5, ZP - 0.2 - floor, 'conc');
    g.box(0, ry, ZP, 2 * px, 0.09, ZR, 'steel');
    g.box(-(px + bx + WT) / 2, ry, ZP - 0.2, bx + WT - px, 0.09, ZR, 'steel');
  }
  g.box(0, 0, ZP + ZR, W + 0.1, L + 0.1, ZS, 'tank');
  // Tank, stiffeners, top belt, cover
  g.box(0, 0, zb, W, L, H, 'tank');
  const nr = Math.max(2, Math.floor(L / 1.1));
  for (const s of [-1, 1]) {
    for (let i = 0; i <= nr; i++) g.box(s * (W / 2 + 0.05), -L / 2 + 0.15 + i * (L - 0.3) / nr, zb + 0.1, 0.1, 0.12, H - 0.2, 'tank');
    g.box(s * (W / 2 + 0.06), 0, zt - 0.3, 0.12, L + 0.12, 0.16, 'tank');
    g.box(0, s * (L / 2 + 0.06), zt - 0.3, W, 0.12, 0.16, 'tank');
  }
  g.box(0, 0, zt, W + 0.16, L + 0.16, 0.1, 'tank');
  // Jacking pads near the bottom corners, lifting lugs at the top
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
    g.box(sx * (W / 2 + 0.18), sy * (L / 2 - 0.35), zb + 0.3, 0.36, 0.36, 0.14, 'steel');
    g.box(sx * (W / 2 + 0.07), sy * (L / 2 - 0.35), zt - 0.55, 0.14, 0.3, 0.3, 'steel');
  }
  // Pressure relief device on the cover
  g.cyl(-W * 0.15, L * 0.1, zc, 0.16, 0.2, 'tank');
  g.box(-W * 0.15, L * 0.1 + 0.12, zc + 0.2, 0.36, 0.1, 0.25, 'tank');

  // Fittings on the tank sides: rating plate, oil and winding temperature gauges, magnetic oil
  // level gauge, earthing pads at the base corners with their copper leads
  g.box(W / 2 + 0.01, -L * 0.2, zb + 1.3, 0.02, 0.5, 0.35, 'sign');
  for (const dy of [0, 0.3]) g.box(-W / 2 - 0.08, L * 0.2 + dy, zt - 0.9, 0.16, 0.22, 0.26, 'cab');
  g.cylAx([W / 2 + 0.02, L * 0.32, zt - 0.7], [W / 2 + 0.12, L * 0.32, zt - 0.7], 0.12, 'glass');
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
    g.box(sx * (W / 2 + 0.03), sy * (L / 2 - 0.12), zb + 0.05, 0.06, 0.1, 0.16, 'steel');
    g.tube([[sx * (W / 2 + 0.07), sy * (L / 2 - 0.12), zb + 0.1], [sx * (W / 2 + 0.2), sy * (L / 2 - 0.12), ZP - 0.1]], 0.008, 'cu');
  }
  // Radiators at both ends: each a stack of panels on top and bottom headers, in banks
  if (D.radN > 0) {
    const fans = D.cooling === 'ONAF' || D.cooling === 'OFAF', zr0 = zb + (fans ? 0.95 : 0.35), zr1 = zt - 0.3, hr = zr1 - zr0;
    const bw = W * 0.92 / D.radN, nRad = Math.max(1, Math.floor((bw - 0.06) / 0.58));
    const np = Math.max(6, Math.round((radD - 0.35) / 0.085));
    for (const s of (D.radOne ? [-1] : [-1, 1])) for (let b = 0; b < D.radN; b++) {
      const xb = -W * 0.46 + bw * (b + 0.5);
      for (let r = 0; r < nRad; r++) {
        const xr = xb + (r - (nRad - 1) / 2) * 0.58;
        // Top and bottom headers, each with its butterfly valve at the tank and a blanking flange at the far end
        for (const zh of [zr1 - 0.08, zr0 + 0.08]) {
          g.cylAx([xr, s * L / 2, zh], [xr, s * (L / 2 + radD - 0.02), zh], 0.05, 'tank');
          g.cylAx([xr, s * (L / 2 + 0.06), zh], [xr, s * (L / 2 + 0.16), zh], 0.09, 'steel');
          g.cylAx([xr, s * (L / 2 + radD - 0.06), zh], [xr, s * (L / 2 + radD), zh], 0.1, 'steel');
          g.box(xr, s * (L / 2 + 0.11), zh + 0.13, 0.2, 0.03, 0.03, 'steel');   // valve lever
        }
        for (let f = 0; f < np; f++) g.box(xr, s * (L / 2 + 0.3 + f * (radD - 0.4) / (np - 1)), zr0, 0.52, 0.025, hr, 'rad');
      }
      if (fans) {
        // Fans under the bank, on a frame from the plinth
        const ym = s * (L / 2 + 0.3 + (radD - 0.4) / 2), nf = Math.max(1, Math.round(nRad / 2));
        for (let r = 0; r < nf; r++) {
          const xf = xb + (r - (nf - 1) / 2) * 1.16;
          g.cyl(xf, ym, zr0 - 0.45, 0.36, 0.3, 'cab');
          g.cyl(xf, ym, zr0 - 0.5, 0.1, 0.05, 'steel');
        }
        for (const sx of [-1, 1]) g.cyl(xb + sx * bw * 0.45, s * (L / 2 + radD - 0.1), ZP, 0.04, zr0 - ZP, 'steel');
        if (D.cooling === 'OFAF') g.cylAx([xb, s * (L / 2 + 0.05), zr0 - 0.1], [xb, s * (L / 2 + 0.5), zr0 - 0.1], 0.14, 'cab');
      }
    }
  }

  // Conservator over the +y end: main tank and a separate tap changer compartment
  const { clen, cx, cr, cy, cz } = G, ce0 = cx - clen / 2, ce1 = cx + clen / 2;
  const xo = ce1 - 0.55;                 // the tap changer compartment is the short +x end, over its housing
  if (D.single) g.cylAx([ce1, cy, cz], [ce0, cy, cz], cr, 'tank');       // no tap changer compartment
  else {
    g.cylAx([ce1, cy, cz], [xo + 0.05, cy, cz], cr, 'tank');
    g.cylAx([xo - 0.05, cy, cz], [ce0, cy, cz], cr, 'tank');
  }
  g.cylAx([ce1, cy, cz], [ce1 + 0.06, cy, cz], cr * 0.35, 'glass');      // oil level gauge
  for (const s of [-1, 1]) {
    const xs = cx + s * clen * 0.3;
    g.cyl(xs, L / 2 - 0.15, zc, 0.06, cz - cr * 0.6 - zc, 'steel');
    g.box(xs, cy - 0.1, cz - cr * 0.9, 0.12, cr * 1.5, 0.1, 'steel');
    g.cylAx([xs, L / 2 - 0.15, zc + 0.1], [xs, L / 2 - 0.9, zc], 0.035, 'steel');
  }
  // Buchholz relay in the pipe rising from the tank cover to the conservator
  const xbp = cx + clen * 0.08, yb0 = L / 2 - 0.7;
  const pB = [xbp, yb0, zc + 0.35], pC = [xbp, cy, cz - cr + 0.02];
  g.tube([[xbp, yb0, zc], pB, pC], 0.045, 'tank');
  g.box(xbp, (pB[1] + pC[1]) / 2, (pB[2] + pC[2]) / 2 - 0.15, 0.28, 0.3, 0.3, 'cab');
  // Silica gel breathers, one per compartment, off the -x end
  for (const [xx, o] of D.single ? [[ce0 + 0.12, 0]] : [[ce0 + 0.12, 0], [xo + 0.3, 0]]) {
    const xd = xx - 0.25 - o;
    g.tube([[xx, cy, cz - cr], [xd, cy + 0.25, cz - cr - 0.3], [xd, cy + 0.25, 2.0]], 0.025, 'tank');
    g.cyl(xd, cy + 0.25, 1.5, 0.09, 0.5, 'glass');   // breather hangs to 1.5 m
  }
}

/* ---- The bund: pit with stone fill, walls, sump, drain to an oil separator; fire walls ------- */
function bund(g, D, G) {
  const { bx, by } = G, pit = -(D.bundD || 0.9), floor = pit - 0.25;
  g.box(0, 0, floor, 2 * bx, 2 * by, 0.25, 'conc');
  g.box(0, 0, pit, 2 * bx, 2 * by, -0.05 - pit, 'stone');
  for (const s of [-1, 1]) g.box(0, s * (by + WT / 2), floor, 2 * bx + 2 * WT, WT, 0.3 - floor, 'conc');
  g.box(bx + WT / 2, 0, floor, WT, 2 * by, 0.3 - floor, 'conc');
  g.box(-bx - WT / 2, 0, floor, WT, 2 * by, 0.1 - floor, 'conc');   // roll-over kerb on the removal side
  // Sump in the corner on the removal side, its grating, and the drain to the separator chamber
  const sx = -bx + 0.5, sy = -by + 0.5, xs = -(bx + WT + 0.7);
  g.box(sx, sy, floor - 0.6, 0.8, 0.8, 0.6, 'conc');
  g.box(sx, sy, -0.06, 0.8, 0.8, 0.04, 'steel');
  g.tube([[sx, sy, floor - 0.4], [xs, sy, floor - 0.4]], 0.08, 'steelw');
  g.box(xs, sy, floor - 0.8, 1.0, 1.0, 0.85 - floor, 'conc');
  g.box(xs, sy, 0.05, 0.8, 0.8, 0.04, 'steel');
  // Fire walls at the ends that face a neighbour: panels between columns, footing, coping
  const fws = D.fw === 'both' ? [-1, 1] : D.fw === 'l' ? [-1] : D.fw === 'r' ? [1] : [];
  const T = 0.3, len = 2 * (bx + WT) + 1.2;
  for (const s of fws) {
    const yw = s * (by + WT + 0.15 + T / 2);
    g.box(0, yw, -0.6, len + 0.4, T + 0.5, 0.45, 'conc');
    g.box(0, yw, -0.15, len, T, D.fwH + 0.15, 'wall');
    const np = Math.max(1, Math.round(len / 4));
    for (let i = 0; i <= np; i++) g.box(-len / 2 + 0.25 + i * (len - 0.5) / np, yw, -0.15, 0.5, T + 0.2, D.fwH + 0.15, 'wall');
    g.box(0, yw, D.fwH - 0.1, len + 0.1, T + 0.1, 0.1, 'conc');
  }
}

const COOLING = { k: 'cooling', label: 'Cooling', opts: [['ONAN', 'ONAN'], ['ONAF', 'ONAN/ONAF'], ['OFAF', 'OFAF']], def: () => 'ONAF', tip: 'Oil natural, air natural (ONAN); fans added for the higher rating (ONAF); pumped oil and forced air (OFAF).' };
const BUNDM = { k: 'bundM', label: 'Bund margin', unit: 'm', min: 0, max: 6, step: 0.1, def: () => 1.5, tip: 'Distance from the transformer (radiators included) to the inside of the bund wall.' };
const FW = { k: 'fw', label: 'Fire walls', opts: [['none', 'None'], ['l', 'One end (−y)'], ['r', 'Other end (+y)'], ['both', 'Both ends']], def: () => 'none', tip: 'A wall at an end that faces a neighbour closer than the oil separation G. It runs the length of the bund plus 0.6 m each side.' };
const FWTO = { k: 'fwTo', label: 'Fire wall up to', opts: [['cons', 'Top of the conservator'], ['bush', 'Top of the bushings']], def: () => 'cons', when: P => P.fw !== 'none', tip: 'IEC 61936-1 asks the wall to reach the top of the conservator. Some utilities take it to the top of the bushings. The default adds 0.3 m.' };
const fwHParam = dims => ({ k: 'fwH', label: 'Fire wall height', unit: 'm', min: 1, max: 20, step: 0.1, def: (c, P) => {
  const G = oilGeom(dims(P));
  return r2((P.fwTo === 'bush' ? G.zc + bushTop(P.hv, 1.12) : G.consTop) + 0.3);
}, when: P => P.fw !== 'none' });

// Typical impedance: higher with the rating and with the HV system voltage
function txZ(mva, hv) { return r2(Math.min(18, Math.max(6, (hv >= 400 ? 13 : hv >= 220 ? 12 : hv >= 110 ? 10 : 7) + 2 * Math.log10(Math.max(1, mva / 60))))); }

/* ---- Power transformer ---------------------------------------------------------------------- */
function txDims(P) { return { single: P.oltc === 'detc', hv: P.hv, hvS: P.hvS, hvX: P.W / 2 - 0.5, L: P.L, W: P.W, H: P.H, radN: P.radN, bundM: P.bundM, oil: P.oil, cooling: P.cooling, bundD: P.bundD, fw: P.fw, fwH: P.fwH }; }

def({
  type: 'tx', name: 'Power transformer', short: 'Power transformer', group: 'tx', desig: 'TR1', kind: 'item',
  params: [
    { k: 'mva', label: 'Rating', unit: 'MVA', min: 1, max: 2000, step: 1, def: () => 60 },
    { k: 'hv', label: 'HV winding', unit: 'kV', min: 6, max: 800, step: 1, def: c => c.kv || 132 },
    { k: 'lv', label: 'LV winding', unit: 'kV', min: 0.4, max: 500, step: 0.1, def: () => 33 },
    { k: 'vector', label: 'Vector group', text: true, def: () => 'YNd1' },
    COOLING,
    { k: 'L', label: 'Tank length', unit: 'm', min: 1, max: 20, step: 0.05, def: (c, P) => txDefaults(P.mva).L },
    { k: 'W', label: 'Tank width', unit: 'm', min: 0.8, max: 8, step: 0.05, def: (c, P) => txDefaults(P.mva).W },
    { k: 'H', label: 'Tank height', unit: 'm', min: 0.8, max: 8, step: 0.05, def: (c, P) => txDefaults(P.mva).H },
    { k: 'hvS', label: 'HV bushing spacing', unit: 'm', min: 0.3, max: 6, step: 0.05, def: (c, P) => r2(Math.min(P.L / 2 - 0.9, Math.max(0.45 + P.hv / 160, bushGap(P.hv)))), tip: 'Centre to centre of the HV bushings. The default keeps the phase to phase clearance N between their terminals.' },
    { k: 'lvS', label: 'LV bushing spacing', unit: 'm', min: 0.2, max: 4, step: 0.05, def: (c, P) => r2(Math.min(P.L / 2 - 0.7, Math.max(0.35 + P.lv / 140, bushGap(P.lv)))) },
    { k: 'lvTerm', label: 'LV connection', opts: [['auto', 'Cable box up to 36 kV, else bushings'], ['cable', 'Cable box'], ['bush', 'Open bushings']], def: () => 'auto', tip: 'A cable box on the tank side takes the LV cables down into a duct, to the LV yard or the switchgear building. Open bushings take a strung or tubular connection.' },
    { k: 'oil', label: 'Oil volume', unit: 'L', min: 0, max: 300000, step: 100, def: (c, P) => txDefaults(P.mva).oil, tip: 'Sets the fire separation IEC 61936-1 asks for (3 m from 1000 L up to 15 m from 45000 L) and the oil containment the bund must hold.' },
    { k: 'radN', label: 'Radiator banks per end', min: 0, max: 6, step: 1, def: (c, P) => P.mva < 10 ? 1 : P.mva < 100 ? 2 : 3 },
    { k: 'z', label: 'Impedance', unit: '%', min: 2, max: 30, step: 0.1, def: (c, P) => txZ(P.mva, P.hv), tip: 'Short-circuit impedance on the ONAN rating. Typical: 8 to 12 % for a 132 kV unit, 12 to 16 % at 400 kV.' },
    { k: 'oltc', label: 'Tap changer', opts: [['oltc', 'On-load tap changer'], ['detc', 'Off-circuit tap changer']], def: () => 'oltc', tip: 'An on-load changer adds its own head, drive cabinet and oil compartment. An off-circuit changer is a hand wheel on the tank side.' },
    { k: 'taps', label: 'Tap range', text: true, def: () => '+/-10 %, 17 positions' },
    BUNDM,
    { k: 'bundD', label: 'Bund depth', unit: 'm', min: 0, max: 3, step: 0.05, def: (c, P) => bundDepth(txDims(P)), tip: 'Effective depth of the oil containment pit under the stone fill. The default holds 110% of the oil, and at least 0.9 m.' },
    FW, FWTO, fwHParam(txDims),
  ],
  build(P) {
    const g = new Geo(), D = txDims(P), G = oilGeom(D), { L, W } = P, zc = G.zc, term = {};
    const cable = lvCable(P);
    oilUnit(g, D, G);
    bund(g, D, G);
    // HV bushings on the +x side, horns facing out over the bay; the neutral beside them
    term.hv = [-1, 0, 1].map(i => bushing(g, W / 2 - 0.5, i * P.hvS, zc, P.hv, { mul: 1.12, dir: [1, 0] }));
    if (hvNeutral(P.vector)) term.n = bushing(g, W / 2 - 0.45, -Math.min(L / 2 - 0.35, P.hvS + 0.75), zc, Math.min(P.hv * 0.3, 72.5), { mul: 0.7, dir: [1, 0] });
    // LV: a cable box on the -x wall with its cables down into a duct, or open bushings
    let lvc = null;
    if (cable) {
      const hb = Math.min(1.7, Math.max(1.1, P.H * 0.4)), wy = 2 * P.lvS + 1.0, d = 0.85, z1 = G.zt - 0.05, z0 = z1 - hb;
      g.box(-W / 2 - d / 2, 0, z0, d, wy, hb, 'cab');
      g.box(-W / 2 - d / 2, 0, z1, d + 0.08, wy + 0.08, 0.06, 'cab');
      g.box(-W / 2 - d / 2, 0, z0 - 0.08, d - 0.1, wy - 0.1, 0.08, 'steel');        // gland plate
      term.lv = [-1, 0, 1].map(i => [-W / 2 - 0.45, i * P.lvS, r2(z0 + hb * 0.62)]);
      // Single-core cables, enough per phase for the rated current
      const I = P.mva * 1000 / (Math.sqrt(3) * Math.max(0.4, P.lv)), nc = Math.max(1, Math.min(4, Math.ceil(I / 700)));
      const xc = -W / 2 - 0.45;
      lvc = [];
      [-1, 0, 1].forEach(i => {
        for (let j = 0; j < nc; j++) {
          const yc = i * P.lvS + (j - (nc - 1) / 2) * 0.13;
          g.tube([[xc, yc, z0 - 0.08], [xc, yc, ZP + 0.3], [xc - 0.25, yc, ZP - 0.1], [xc - 0.25, yc, -0.9]], 0.035, 'cable');
        }
        lvc.push([xc - 0.25, i * P.lvS, -0.9]);
      });
      for (const s of [-1, 1]) g.box(xc + 0.1, s * (P.lvS + 0.35), ZP, 0.08, 0.08, z0 - ZP - 0.08, 'steel');
      for (let zz = (ZP + z0) / 2; zz < z0 - 0.3; zz += 9) g.box(xc + 0.1, 0, zz, 0.08, 2 * P.lvS + 0.78, 0.06, 'steel');
      g.box(xc - 0.25, 0, -0.9, 0.5, 2 * P.lvS + 0.8, 0.84, 'trench');                 // duct entry
      // LV surge arresters on a bracket by the box, leads into it, earth leads down the tank
      const ha = 0.25 + classOf(P.lv).ins * 0.9, ya0 = P.lvS + 0.8;
      g.box(-W / 2 - 0.3, ya0 + 0.32, z0 - 0.05, 0.6, 1.0, 0.08, 'steel');
      for (let i = 0; i < 3; i++) {
        const ya = ya0 + i * 0.32;
        g.ins(-W / 2 - 0.4, ya, z0 + 0.03, ha, 0.07, 0.045, 'poly');
        g.tube([[-W / 2 - 0.4, ya, z0 + 0.03 + ha], [-W / 2 - 0.4, P.lvS + 0.5, z0 + hb * 0.7]], 0.01, 'cond');
      }
      g.tube([[-W / 2 - 0.1, ya0, z0 - 0.05], [-W / 2 - 0.1, ya0, ZP]], 0.01, 'cu');
    } else {
      term.lv = [-1, 0, 1].map(i => bushing(g, -W / 2 + 0.45, i * P.lvS, zc, P.lv, { mul: 1.2, dir: [-1, 0] }));
    }
    if (lvNeutral(P.vector)) term.ln = cable ? [-W / 2 - 0.45, -(P.lvS + 0.3), term.lv[0][2]] : bushing(g, -W / 2 + 0.45, -Math.min(L / 2 - 0.35, P.lvS + 0.7), zc, Math.min(P.lv * 0.3, 36), { mul: 0.7, dir: [-1, 0] });
    if (P.oltc === 'detc') {
      // Off-circuit changer: a hand wheel box on the +x wall, its cover on the tank
      g.box(W / 2 + 0.1, -L * 0.05, G.zb + 1.3, 0.2, 0.3, 0.3, 'cab');
    } else {
      // On-load tap changer head at the -y end, its drive shaft and motor drive cabinet on the +x wall
      const oy = Math.min(L / 2 - 1.1, P.hvS + 0.95), ox = -W * 0.15;
      // Diverter housing on the +x wall (its head rises over the cover), the motor drive cabinet
      // below it with its bottom at about 1.2 m and its top at about 2.3 m, a shaft between them
      const hx = W / 2 + 0.28, zh0 = G.zb + 2.0;
      g.box(hx, oy, zh0, 0.5, 0.8, G.zt + 0.12 - zh0, 'tank');
      g.cyl(hx - 0.05, oy, G.zt + 0.12, 0.3, 0.16, 'tank');
      g.cyl(hx - 0.05, oy, G.zt + 0.28, 0.18, 0.1, 'tank');
      g.box(hx + 0.05, oy, G.zb + 0.55, 0.45, 0.7, 1.2, 'cab');
      g.cylAx([hx, oy, G.zb + 1.78], [hx, oy, zh0], 0.03, 'steel');
      g.box(hx + 0.28, oy, G.zb + 1.0, 0.02, 0.4, 0.4, 'glass');          // position indicator window
      // Its own oil pipe and protective relay, to the tap changer compartment of the conservator
      const xo = G.cx + G.clen / 2 - 0.3;
      g.tube([[hx - 0.05, oy, G.zt + 0.38], [hx - 0.05, oy, zc + 0.75], [xo, oy + 0.3, zc + 0.75], [xo, G.cy, G.cz - G.cr + 0.02]], 0.03, 'tank');
      g.box(hx - 0.3, oy + 0.1, zc + 0.8, 0.2, 0.2, 0.18, 'cab');   // its protective relay
    }
    // Marshalling (control) cabinet on the -x wall
    g.box(-W / 2 - 0.3, -(L / 2 - 0.6), G.zb + 0.5, 0.45, 0.9, 1.45, 'cab');
    const tops = term.hv.concat(term.lv).map(t => t[2]);
    return {
      prims: g.p, term, lowZ: Math.min(...tops) - 0.3,
      foot: { x: W / 2 + (cable ? 1.0 : 0.6), y: L / 2 + G.radD + 0.5 },
      bund: { bx: G.bx, by: G.by, area: G.area, depth: P.bundD, vol: G.area * P.bundD },
      cable: { lv: cable, lvc }, consTop: G.consTop,
      route: { dir: [-1, 0], x: -(G.bx + WT), w: W + 0.6 },   // rolled out on its rails towards -x
    };
  },
});

const reS = (P, R) => Math.min(R.L / 2 - 0.8, Math.max(0.5 + P.hv / 160, bushGap(P.hv)));
/* ---- Shunt reactor -------------------------------------------------------------------------- */
function reDims(P) { const R = reactorDims(P); return Object.assign(R, { hv: P.hv, hvS: reS(P, R), hvX: R.W / 2 - 0.55, single: true, radOne: R.radOne, bundM: P.bundM, oil: P.oil, cooling: 'ONAN', bundD: P.bundD, fw: P.fw, fwH: P.fwH }); }
def({
  type: 'reactor', name: 'Shunt reactor', short: 'Shunt reactor', group: 'tx', desig: 'R1', kind: 'item',
  params: [
    { k: 'mvar', label: 'Rating', unit: 'Mvar', min: 1, max: 500, step: 1, def: () => 50 },
    { k: 'hv', label: 'Voltage', unit: 'kV', min: 6, max: 800, step: 1, def: c => c.kv || 275 },
    { k: 'oil', label: 'Oil volume', unit: 'L', min: 0, max: 200000, step: 100, def: (c, P) => Math.round(1000 * Math.pow(P.mvar, 0.7) / 100) * 100 },
    BUNDM,
    { k: 'bundD', label: 'Bund depth', unit: 'm', min: 0, max: 3, step: 0.05, def: (c, P) => bundDepth(reDims(P)), tip: 'Effective depth of the oil containment pit under the stone fill. The default holds 110% of the oil, and at least 0.9 m.' },
    FW, FWTO, fwHParam(reDims),
  ],
  build(P) {
    // A gapped-core reactor: the same tank, radiators, conservator and bund as a transformer,
    // three HV bushings and a neutral bushing, no tap changer.
    const g = new Geo(), D = reDims(P), G = oilGeom(D), { L, W } = D, zc = G.zc;
    oilUnit(g, D, G);
    bund(g, D, G);
    const s = reS(P, D);
    const hv = [-1, 0, 1].map(i => bushing(g, W / 2 - 0.55, i * s, zc, P.hv, { mul: 1.12, dir: [1, 0] }));
    const n = bushing(g, W / 2 - 0.5, -Math.min(L / 2 - 0.35, s + 0.8), zc, Math.min(P.hv * 0.3, 72.5), { mul: 0.7, dir: [1, 0] });
    g.box(-W / 2 - 0.3, -(L / 2 - 0.6), G.zb + 0.5, 0.45, 0.9, 1.45, 'cab');
    return {
      prims: g.p, term: { hv, n }, lowZ: Math.min(...hv.map(t => t[2])) - 0.3, foot: { x: W / 2 + 0.6, y: L / 2 + G.radD + 0.5 },
      bund: { bx: G.bx, by: G.by, area: G.area, depth: P.bundD, vol: G.area * P.bundD }, consTop: G.consTop,
      route: { dir: [-1, 0], x: -(G.bx + WT), w: W + 0.6 },
    };
  },
});

/* ---- Fire wall (free standing) --------------------------------------------------------------- */
def({
  type: 'fw', name: 'Fire wall', short: 'Fire wall', group: 'site', desig: 'FW1', kind: 'item',
  params: [{ k: 'L', label: 'Length', unit: 'm', min: 1, max: 40, step: 0.1, def: () => 10 },
    { k: 'T', label: 'Thickness', unit: 'm', min: 0.1, max: 1, step: 0.05, def: () => 0.3 },
    { k: 'H', label: 'Height', unit: 'm', min: 1, max: 20, step: 0.1, def: () => 7, tip: 'IEC 61936-1 asks for the top of the conservator at least, and the length of the unit plus 1 m each end. A wall between transformers is usually rated EI 60.' }],
  build(P) {
    // Reinforced concrete panels between columns on a stepped strip footing, with a projecting cap
    // and a visible joint (a 20 mm gap, filled with fire sealant) between panels. Panels of about
    // 5 m; a column at every joint. IEC 61936-1 clause 8.7: as long as the unit plus 1 m each
    // end, as high as the conservator top (or the bushing turrets).
    const g = new Geo();
    g.box(0, 0, -0.9, P.L + 0.8, P.T + 0.8, 0.3, 'conc');
    g.box(0, 0, -0.6, P.L + 0.4, P.T + 0.4, 0.45, 'conc');
    const n = Math.max(1, Math.round(P.L / 5)), pw = (P.L - 0.4) / n;
    for (let i = 0; i < n; i++) g.box(-P.L / 2 + 0.2 + (i + 0.5) * pw, 0, -0.15, pw - 0.04, P.T, P.H + 0.15 - 0.15, 'wall');
    for (let i = 0; i <= n; i++) g.box(-P.L / 2 + 0.2 + i * pw, 0, -0.15, 0.5, P.T + 0.16, P.H, 'wall');
    g.box(0, 0, P.H - 0.15, P.L + 0.2, P.T + 0.2, 0.1, 'conc');
    g.box(0, 0, P.H - 0.05, P.L + 0.3, P.T + 0.3, 0.08, 'conc');
    return { prims: g.p, term: {}, foot: { x: P.L / 2, y: P.T / 2 } };
  },
});

/* ---- Capacitor bank -------------------------------------------------------------------------- */
def({
  type: 'capbank', name: 'Capacitor bank', short: 'Capacitor bank', group: 'tx', desig: 'C1', kind: 'item',
  params: [{ k: 'mvar', label: 'Rating', unit: 'Mvar', min: 1, max: 400, step: 1, def: () => 20 },
    { k: 'kv', label: 'Voltage', unit: 'kV', min: 6, max: 500, step: 1, def: c => c.kv || 33, tip: 'Sets the insulators under the racks and the reactors at the entry.' },
    { k: 'L', label: 'Rack length', unit: 'm', min: 2, max: 30, step: 0.1, def: () => 6 },
    { k: 'W', label: 'Rack width', unit: 'm', min: 1, max: 10, step: 0.1, def: () => 2.5 },
    { k: 'fuse', label: 'Unit protection', opts: [['fuseless', 'Fuseless strings'], ['ext', 'External fuses']], def: () => 'fuseless', tip: 'External fuses: one expulsion fuse on each can. Fuseless: cans in series strings, watched by the unbalance CT.' },
    { k: 'tiers', label: 'Tiers', min: 1, max: 6, step: 1, def: () => 2 },
    { k: 'fenceM', label: 'Fence clearance', unit: 'm', min: 0.5, max: 6, step: 0.1, def: (c, P) => r2(Math.max(1.5, classOf(P.kv).ins + 0.8)), tip: 'From the racks to the fence round the bank. The bank stays charged after it is switched off, so its gate is interlocked with the earthing switch.' }],
  build(P) {
    // Three phase stacks across y. Each stack: steel racks of capacitor units on tier insulators,
    // the whole on station post insulators over a steel base frame. A damping reactor per phase
    // at the +x end takes the connection in; a fence with its own gate goes round it all.
    const g = new Geo(), L = P.L, W = P.W, n = Math.max(1, Math.round(P.tiers)), cl = classOf(P.kv);
    const hi = Math.max(0.45, Math.min(2.2, cl.ins)), z0 = 0.6 + hi + 0.1, th = 1.05;
    const wp = W / 3, ys = [-wp, 0, wp];
    for (const x of [-L / 2, L / 2]) for (const y of [-W / 2 - 0.1, W / 2 + 0.1]) pad(g, x, y, 0.6);
    for (const s of [-1, 1]) g.box(0, s * (W / 2 + 0.1), 0.15, L + 0.2, 0.14, 0.2, 'steel');
    for (const x of [-L / 2, L / 2]) g.box(x, 0, 0.15, 0.14, W + 0.3, 0.2, 'steel');
    const nk = Math.max(1, Math.round(L / 2.5)), rp = insR(hi);
    for (const y of ys) for (let i = 0; i <= nk; i++) {
      const x = -L / 2 + 0.2 + i * (L - 0.4) / nk;
      g.cyl(x, y, 0.35, 0.12, 0.25, 'steel');
      g.ins(x, y, 0.6, hi, rp.r, rp.rc);
    }
    const nc = Math.max(2, Math.min(28, Math.floor((L - 0.3) / 0.42)));   // a long rack draws a representative row
    for (const y of ys) {
      for (let t = 0; t <= n; t++) {
        const z = z0 + t * th;
        for (const sy of [-1, 1]) g.box(0, y + sy * wp * 0.38, z, L, 0.08, 0.08, 'steel');
        for (const sx of [-1, 1]) g.box(sx * (L / 2 - 0.04), y, z, 0.08, wp * 0.84, 0.08, 'steel');
        if (t < n) for (const yy of [-wp * 0.2, wp * 0.2]) g.box(0, y + yy, z + 0.04, L - 0.1, 0.05, 0.05, 'steel');
        if (t < n) for (const sx of [-1, 1]) for (const sy of [-1, 1]) g.ins(sx * (L / 2 - 0.1), y + sy * wp * 0.38, z + 0.08, 0.2, 0.07, 0.04);
      }
      for (let t = 0; t < n; t++) for (let i = 0; i < nc; i++) for (const yy of [-wp * 0.2, wp * 0.2]) {
        const x = -L / 2 + 0.3 + i * (L - 0.6) / Math.max(1, nc - 1), z = z0 + t * th + 0.1;
        g.box(x, y + yy, z, 0.34, 0.15, 0.55, 'tank');
        g.cyl(x, y + yy, z + 0.55, 0.035, 0.14, 'porc');
        if (P.fuse === 'ext') g.cylAx([x + 0.02, y + yy, z + 0.72], [x + 0.2, y + yy, z + 0.6], 0.012, 'porc');   // expulsion fuse tube
      }
    }
    const top = z0 + n * th + 0.08;
    // Damping reactors (air core) on post insulators, one per phase: the connection comes in here
    const xr = L / 2 + 1.3, ri = insR(cl.ins), term = { hv: [] };
    for (const y of ys) {
      pedestal(g, xr, y, 1.8);
      g.ins(xr, y, 1.8, cl.ins, ri.r, ri.rc);
      const zr = 1.8 + cl.ins;
      g.cyl(xr, y, zr, 0.45, 0.55, 'coil');
      g.cyl(xr, y, zr + 0.55, 0.1, 0.12, 'alu');
      g.tube([[xr, y, zr], [L / 2, y, top]], 0.02, 'cond');
      term.hv.push([xr, y, zr + 0.67]);
    }
    // Neutral: an unbalance CT between the star points, at the -x end
    g.cyl(-L / 2 - 0.6, 0, 0.15, 0.25, 0.9, 'tank'); g.ins(-L / 2 - 0.6, 0, 1.05, 0.5, 0.12, 0.06);
    // Earthing switch by the gate: its post insulator, hinged blade and earth lead
    g.box(-L / 2 - 1.2, -W / 2 - 0.4, 0, 0.3, 0.3, 0.15, 'conc'); g.ins(-L / 2 - 1.2, -W / 2 - 0.4, 0.15, 0.9, 0.07, 0.04, 'porc');
    g.tube([[-L / 2 - 1.2, -W / 2 - 0.4, 1.1], [-L / 2 - 1.2, -W / 2 + 0.5, 1.1]], 0.02, 'steel');
    // Fence with posts, and a double gate on the -x side
    const m = P.fenceM, fx0 = -L / 2 - m - 0.6, fx1 = xr + m * 0.8, fy = W / 2 + m, fh = 2.4, gw = Math.min(2 * fy - 1, 3.0);
    const sides = [[[fx0, -fy], [fx1, -fy]], [[fx1, -fy], [fx1, fy]], [[fx1, fy], [fx0, fy]], [[fx0, fy], [fx0, gw / 2]], [[fx0, -gw / 2], [fx0, -fy]]];
    for (const [a, b] of sides) {
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (len < 0.1) continue;
      const k = Math.max(1, Math.round(len / 2.5));
      for (let i = 0; i <= k; i++) g.cyl(a[0] + (b[0] - a[0]) * i / k, a[1] + (b[1] - a[1]) * i / k, 0, 0.04, fh, 'steel');
      g.box((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0.05, Math.abs(b[0] - a[0]) || 0.03, Math.abs(b[1] - a[1]) || 0.03, fh - 0.1, 'fence');
    }
    for (const s of [-1, 1]) g.box(fx0 - 0.02, s * gw / 4, 0.1, 0.05, gw / 2 - 0.08, fh - 0.2, 'gate');
    return { prims: g.p, term, foot: { x: Math.max(-fx0, fx1), y: fy }, gate: { x: fx0, w: gw } };
  },
});

/* ---- Neutral earthing resistor --------------------------------------------------------------- */
def({
  type: 'ner', name: 'Neutral earthing resistor', short: 'Earthing resistor', group: 'tx', desig: 'NER1', kind: 'item',
  params: [{ k: 'ohm', label: 'Resistance', unit: 'Ω', min: 0.1, max: 1000, step: 0.1, def: () => 20 },
    { k: 'un', label: 'System voltage', unit: 'kV', min: 0.4, max: 132, step: 0.1, def: () => 33, tip: 'Of the winding whose neutral it earths. Sets the entry bushing and the insulators under the enclosure.' }],
  build(P) {
    // A stainless steel ventilated box on a galvanised steel stand over a concrete pad, the stand
    // on post insulators when the system voltage asks for them. The neutral enters through a
    // bushing on the roof under a rain hood; the earth side leaves by a copper bar through a
    // window CT to an earth terminal on the stand, then down to the grid.
    const g = new Geo(), cl = classOf(P.un), hi = P.un > 11 ? Math.max(0.35, Math.min(1.2, cl.ins * 0.6)) : 0, z0 = 1.3 + hi;
    g.box(0, 0, 0, 2.4, 2.0, 0.15, 'conc');
    for (const x of [-0.75, 0.75]) for (const y of [-0.55, 0.55]) {
      g.box(x, y, 0.15, 0.18, 0.18, 0.05, 'steel');
      if (hi) { const ri = insR(hi); g.ins(x, y, 0.2, hi, ri.r * 0.8, ri.rc); }
      g.box(x, y, 0.2 + hi, 0.1, 0.1, z0 - 0.3 - hi, 'galv');          // stand leg
    }
    for (const x of [-0.75, 0.75]) g.box(x, 0, z0 - 0.3, 0.08, 1.2, 0.08, 'galv');
    for (const y of [-0.55, 0.55]) g.box(0, y, z0 - 0.3, 1.6, 0.08, 0.08, 'galv');
    g.box(0, 0, z0 - 0.22, 1.9, 1.4, 0.1, 'galv');                    // base plate under the box
    g.box(0, 0, z0 - 0.12, 1.8, 1.3, 1.5, 'alu');                     // stainless steel enclosure
    for (let i = 0; i < 6; i++) for (const sg of [-1, 1]) g.box(0, sg * 0.66, z0 + 0.15 + i * 0.2, 1.4, 0.03, 0.09, 'steel');   // louvres
    g.box(0, 0, z0 + 1.38, 1.9, 1.4, 0.07, 'alu');                    // roof with an overhang
    g.box(0.5, 0, z0 + 1.45, 0.7, 0.5, 0.18, 'alu');                  // rain hood over the entry
    const t = bushing(g, 0.5, 0, z0 + 1.63, Math.max(12, P.un / Math.sqrt(3)), { mul: 0.6, turret: 0.1, horns: false });
    // Earth side: bar down the stand through a window CT to the earth terminal
    g.box(-0.6, 0.62, z0 + 0.5, 0.2, 0.1, 0.12, 'cu');
    g.tube([[-0.6, 0.67, z0 + 0.5], [-0.95, 0.67, z0 + 0.5], [-0.95, 0.67, 0.45]], 0.015, 'cu');
    g.cyl(-0.95, 0.67, 0.85, 0.12, 0.3, 'tank');                      // window CT round the bar
    g.box(-0.97, 0.67, 0.3, 0.14, 0.04, 0.14, 'brass');               // earth terminal
    g.tube([[-0.95, 0.67, 0.45], [-0.95, 1.0, 0.2], [-0.95, 1.0, -0.4]], 0.012, 'cu');
    g.box(0, -0.66, z0 + 1.0, 0.02, 0.3, 0.2, 'sign');
    return { prims: g.p, term: { n: t }, foot: { x: 1.2, y: 1.1 } };
  },
});

/* ---- Auxiliary (station service) transformer -------------------------------------------------- */
def({
  type: 'aux', name: 'Auxiliary transformer', short: 'Aux transformer', group: 'tx', desig: 'AT1', kind: 'item',
  params: [{ k: 'kva', label: 'Rating', unit: 'kVA', min: 10, max: 5000, step: 10, def: () => 500 },
    { k: 'hv', label: 'HV winding', unit: 'kV', min: 1, max: 66, step: 0.1, def: () => 33 },
    { k: 'mount', label: 'Mounting', opts: [['pad', 'On a plinth'], ['pole', 'On a pole']], def: () => 'pad', tip: 'A pole mount suits up to about 315 kVA, with drop-out fuses and arresters on the cross-arm.' }],
  build(P) {
    const g = new Geo(), s = Math.pow(P.kva / 500, 0.2);
    if (P.mount === 'pole') {
      // Concrete pole, cross-arm with drop-out fuses and arresters, the transformer on a hanger
      const hp = Math.max(9, 7 + classOf(P.hv).ins * 2), za = hp - 0.6, zt = Math.max(4.2, za - 3.2), w = 0.75 * s;
      g.box(0, 0, -1.5, 0.9, 0.9, 1.5, 'conc');
      g.cyl(0, 0, 0, 0.17, hp, 'conc', 0.11);
      g.box(0, 0, za, 0.12, 2.4, 0.12, 'steel');
      const hv = [];
      for (const y of [-0.9, 0, 0.9]) {
        g.ins(0, y, za + 0.12, 0.35, 0.07, 0.035);
        hv.push([0, y, za + 0.6]);
        g.cylAx([0.15, y, za - 0.1], [0.3, y, za - 0.6], 0.03, 'porc');
        g.cylAx([0.3, y, za - 0.6], [0.3, y, za - 1.0], 0.06, 'poly');
      }
      g.box(0.35 + w / 2, 0, zt - 0.1, w + 0.2, 0.25, 0.1, 'steel');
      g.box(0.35 + w / 2, 0, zt, w, 0.9 * s, 1.0 * s, 'tank');
      for (const sg of [-1, 1]) for (let f = 0; f < 6; f++) g.box(0.43 + f * (w - 0.16) / 5, sg * (0.45 * s + 0.1), zt + 0.1, 0.02, 0.2, 0.8 * s, 'rad');
      for (const y of [-0.25, 0, 0.25]) { g.ins(0.35 + w * 0.7, y, zt + s, 0.25, 0.05, 0.025); g.tube([[0.3, y * 3.6, za - 1.0], [0.35 + w * 0.7, y, zt + s + 0.25]], 0.01, 'cond'); }
      g.tube([[0.35 + w * 0.2, 0, zt], [0.2, 0, zt - 0.5], [0.2, 0, -0.6]], 0.03, 'cable');
      return { prims: g.p, term: { hv }, foot: { x: 0.6 + w, y: 1.3 } };
    }
    // On a plinth: hermetic corrugated tank, HV bushings on one side, an LV cable box on the other
    g.box(0, 0, 0, 2.4 * s, 2.0 * s, 0.3, 'conc');
    g.box(0, 0, 0.3, 1.6 * s, 1.1 * s, 0.1, 'steel');
    g.box(0, 0, 0.4, 1.6 * s, 1.1 * s, 1.4 * s, 'tank');
    g.box(0, 0, 0.4 + 1.4 * s, 1.7 * s, 1.2 * s, 0.06, 'tank');
    for (const sg of [-1, 1]) for (let f = 0; f < 9; f++) g.box(-0.7 * s + f * 1.4 * s / 8, sg * (0.55 * s + 0.12), 0.5, 0.02, 0.24, 1.15 * s, 'rad');
    const zc = 0.46 + 1.4 * s;
    if (P.kva >= 630) { g.cylAx([-0.2 * s, 0, zc + 0.5], [-0.2 * s + 0.7, 0, zc + 0.5], 0.12, 'tank'); g.tube([[-0.2 * s + 0.35, 0, zc + 0.5], [-0.2 * s + 0.35, 0, zc + 0.06]], 0.02, 'tank'); }
    const hv = [-1, 0, 1].map(i => bushing(g, 0.5 * s, i * 0.32 * s, zc, P.hv, { mul: 1.2, turret: 0.05, horns: false }));
    for (const i of [-1, 0, 1, 2]) g.cyl(-0.5 * s, (i - 0.5) * 0.18, zc, 0.04, 0.22, 'porc');
    g.box(-0.95 * s, 0, 0.4 + 0.5 * s, 0.35, 0.8 * s, 0.7 * s, 'cab');
    g.tube([[-0.95 * s, 0, 0.4 + 0.5 * s], [-0.95 * s, 0, 0.3], [-0.95 * s - 0.3, 0, -0.6]], 0.03, 'cable');
    return { prims: g.p, term: { hv, lv: [[-0.95 * s, 0, 0.4 + 0.85 * s]] }, foot: { x: 1.2 * s + 0.1, y: 1.0 * s } };
  },
});

export { txDefaults, oilGeom, bundDepth, lvCable, RAD_D };
