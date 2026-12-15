/* Transformers and reactive plant: power transformers, shunt reactors, capacitor banks,
   neutral earthing resistors, auxiliary transformers and fire walls.

   Oil-filled plant (a power transformer, a shunt reactor) is drawn as on a transformer bay
   general arrangement (IEC 60076 outline, IEC 61936-1 clause 8.7 containment and separation):

     local frame   x across the unit, +x towards the HV bay (HV bushings), -x towards the road
                   (LV side, and the way the unit is rolled out); y along the tank, radiators at
                   both ends, the conservator along the tank over the LV side
     levels        concrete plinth, rails at a standard gauge (2940 mm, 1435 mm for a short tank),
                   skid base, tank with its stiffeners and cover
     on the tank   bushing turrets and bushings (arcing horns up to 245 kV, grading rings from
                   220 kV), neutral bushing, tertiary bushings when the vector group has a delta
                   tertiary, LV bushings or a side-wall LV cable box with its cables going down
                   into a duct, conservator with the Buchholz relay pipe and breathers, the in-tank
                   tap changer's head on the cover with its drive shaft, bevel gear and motor drive
                   cabinet on the +x wall, marshalling cabinet, jacking pads, lugs
     around it     a bund: a pit that holds 110% of the oil and the fire water, with walls 0.3 m
                   over ground (a low roll-over kerb on the removal side), rail beams out to the
                   kerb, a sump and a drain to a valve pit outside, piped on to the site oil separator. Only the open
                   space holds oil: the stone layer on a grating over an open pit, or the voids
                   (about 40%) of a pit filled with stone (RUS 1724E-302)
     fire walls    at the bund ends where the oil separation G is not met: as long as the bund
                   plus 0.6 m each side, as high as the conservator (IEC 61936-1) plus 0.3 m

   oilGeom() sizes the outline; build(), the bund depth default and the generator's spacing all
   read it, so the drawing, the containment check and the layout agree.                       */

import { Geo, insR, classOf, clearanceN, def, r2, pad, pedestal } from './common.js';
import { CLASSES } from '../classes.js';

const RAD_D = 1.15;                     // depth of a radiator bank out from the tank end
const ZP = 0.3, ZR = 0.12, ZS = 0.18;   // plinth top over FGL, rail height, skid base depth
const WT = 0.25;                        // bund wall thickness

/* ---- Shared sizing ------------------------------------------------------------------------- */
// The vector group a unit takes by default: an autotransformer with a delta tertiary between two
// effectively earthed systems (220 kV and up, the LV 66 kV and up), as the yard generator draws it.
function txVector(hv, lv) { return hv >= 220 && lv >= 66 ? 'YNa0d11' : 'YNd1'; }
const isAuto = v => /^[YZ]N?a/i.test(String(v || '').trim());
// A third winding group in the vector that is a delta: a tertiary (YNa0d11, YNyn0d1)
const hasTert = v => { const w = String(v || '').trim().match(/^[A-Z]+|[a-z]+\d*/g) || []; return w.length >= 3 && /^d/.test(w[w.length - 1]); };
/* Oil: about 1700 MVA^0.7 L at 132 kV, more for a higher HV (the insulation) and less for an
   autotransformer (only the co-ratio of its throughput is transformed). Utility tables give about
   14000 L for 20 MVA 66 kV, 30000 L for 60 MVA 132 kV, 30000 to 39000 L for 40 MVA 220 kV and
   about 125000 L for a 500 MVA 400/220 kV autotransformer. */
function txOil(mva, hv, lv, vector) {
  const kHv = 1 + Math.max(0, Math.min(330, hv || 132) - 132) / 300;
  const kA = isAuto(vector) && hv > 0 ? Math.min(1, 1 - (lv || 0) / hv + 0.15) : 1;
  return Math.round(1700 * Math.pow(mva, 0.7) * kHv * kA / 100) * 100;
}
function txDefaults(mva, hv, lv, vector) {
  const L = 2.3 * Math.pow(mva, 0.25);
  // Tank width stays inside what road and rail transport take (about 4.2 m)
  return { L: r2(L), W: r2(Math.min(4.2, 0.3 * L + 1.0)), H: r2(1.5 + 0.36 * L), oil: txOil(mva, hv, lv, vector) };
}
function reactorDims(P) {
  /* A gapped-core shunt reactor in a tank built to the railway profile: a 120 Mvar 420 kV unit is
     about 7 m long, 3.3 m wide and 4.6 m high with 51 t of oil (TenneT data). Radiators at one end
     up to about 60 Mvar, at both ends above. */
  const m = Math.max(1, P.mvar);
  const L = 2.0 + 1.05 * Math.pow(m, 0.34);
  return { L, W: Math.min(3.4, 1.5 + 0.4 * Math.pow(m, 0.3)), H: 2.0 + 0.6 * Math.pow(m, 0.3), radN: m < 30 ? 1 : 2, radOne: m < 60, single: true };
}
const reactorOil = mvar => Math.round(2100 * Math.pow(Math.max(1, mvar), 0.7) / 100) * 100;
// Masses in t: oil at 0.88 kg/L; filled about 3.2 times the oil (3.7 for a reactor), shipped
// without oil, radiators or bushings at about 55% of that (PSE and TenneT data).
function massOf(oil, reactor) {
  const o = (oil || 0) * 0.88 / 1000, tot = o * (reactor ? 3.7 : 3.2);
  return { oil: Math.round(o), total: Math.round(tot), ship: Math.round(tot * (reactor ? 0.65 : 0.55)) };
}
/* The outline of an oil-filled unit, from its tank (L, W, H), radiator banks, bund margin and oil.
   bx, by: half sizes of the inside of the bund; area: its free area (plinth and rail beams out). */
function oilGeom(D) {
  const radD = D.radN > 0 ? RAD_D : 0;
  const zb = ZP + ZR + ZS, zt = zb + D.H, zc = zt + 0.1;
  const px = D.W / 2 + 0.4, py = D.L / 2 + radD + 0.3;
  const bx = D.W / 2 + 0.6 + D.bundM, by = D.L / 2 + radD + 0.5 + D.bundM;
  const area = Math.max(1, 4 * bx * by - 4 * px * py - 2 * 0.5 * Math.max(0, bx - px));
  /* Conservator: about 8.5% of the oil in a horizontal cylinder along the tank (most of its length),
     on brackets over the LV side. It keeps that volume; where it stands, not how long it is, keeps
     the bushing terminals N (phase to earth) from it. Open LV bushings put it between the two rows
     where there is room, else outboard of the LV row on a frame. */
  const Vc = Math.max(0.15, 0.085 * (D.oil || 0) / 1000);
  const fit = len => {
    let l = len, r = Math.sqrt(Vc / (Math.PI * l));
    if (r > 1.0) { r = 1.0; l = Math.min(D.L + 2 * radD - 0.2, Vc / Math.PI); }
    return [l, Math.max(0.28, r)];
  };
  let [clen, cr] = fit(Math.max(1.2, D.L * 0.85)), cy = 0;
  if (D.yMin != null) {
    // Tertiary bushings at the -y end: the conservator starts past them and may reach over the +y radiators
    const y1 = D.L / 2 + radD * 0.5;
    for (let i = 0; i < 3; i++) {
      const y0 = D.yMin + cr;
      cy = Math.max(0, y0 + clen / 2);
      if (cy + clen / 2 > y1) { [clen, cr] = fit(Math.max(1.2, y1 - y0)); cy = y0 + clen / 2; }
    }
  }
  const place = lift => {
    const cz = zc + lift + cr;
    const need = (kv, mul) => {
      const k = classOf(kv), N = clearanceN(k.Um, k.LI, k.SI).pe / 1000, tr = 0.2 + kv / 1500;
      const dz = Math.max(0, zc + bushTop(kv, mul) - (cz + cr));
      return Math.max(Math.sqrt(Math.max(0, N * N - dz * dz)) + cr, tr + 0.3 + cr);   // electrical, physical
    };
    const hi = D.hv ? Math.min(D.W / 2 - cr, D.hvX - need(D.hv, 1.12)) : D.W / 2 - cr;
    let cx = Math.min(-D.W / 2 + cr, hi), ok = true;
    if (D.lvX != null && D.lv) {
      const nl = need(D.lv, 1.2), lo = D.lvX + nl;
      if (Math.abs(cx - D.lvX) < nl) { ok = lo <= hi; cx = ok ? (lo + hi) / 2 : D.lvX - nl; }
    }
    return { cz, cx, ok };
  };
  // Lower saddles bring it under more of the bushing porcelain when that lets it stand between the rows
  let pl = place(1.0);
  for (const lift of [0.75, 0.55]) { if (pl.ok) break; const q = place(lift); if (q.ok) pl = q; }
  const { cz, cx } = pl;
  return { radD, zb, zt, zc, px, py, bx, by, area, clen, cx, cr, cy, cz, consTop: cz + cr };
}
/* What the bund holds: 110% of the oil plus the fire water (AS 2067: 20 minutes of a 10 L/s
   hydrant, 12 m3), in the open space only: under the grating, or the voids of a stone fill. */
const STONE = 0.3, VOIDS = 0.4;
function bundNeed(D) { return 1.1 * (D.oil || 0) / 1000 + Math.max(0, D.water == null ? 0 : +D.water); }
function bundHolds(D, area, depth) {
  const d = depth == null ? 0.9 : depth;
  return area * (D.fill === 'stone' ? VOIDS * d : D.fill === 'open' ? d : Math.max(0, d - STONE));
}
// Pit depth that makes the bund hold what bundNeed asks (at least 0.9 m), from the outline build() draws.
function bundDepth(D) {
  const G = oilGeom(D), h = bundNeed(D) / G.area;
  const d = D.fill === 'stone' ? h / VOIDS : D.fill === 'open' ? h : h + STONE;
  return r2(Math.min(4, Math.max(0.9, Math.ceil(d * 20) / 20)));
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
    const ry = s * (L >= 3.6 ? 1.47 : 0.7175);   // rails at 2940 mm gauge (1435 mm under a short tank)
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

  // Conservator along the tank: main tank and, at its +y end, the tap changer compartment
  const { clen, cx, cr, cy, cz } = G, ce0 = cy - clen / 2, ce1 = cy + clen / 2;
  const yo = ce1 - 0.55;
  if (D.single) g.cylAx([cx, ce0, cz], [cx, ce1, cz], cr, 'tank');       // no tap changer compartment
  else {
    g.cylAx([cx, ce0, cz], [cx, yo - 0.05, cz], cr, 'tank');
    g.cylAx([cx, yo + 0.05, cz], [cx, ce1, cz], cr, 'tank');
  }
  g.cylAx([cx, ce0, cz], [cx, ce0 - 0.06, cz], cr * 0.35, 'glass');      // oil level gauge
  // Saddles and legs: from the cover over the tank, from the plinth or the ground outboard of it
  const over = Math.abs(cx) + cr * 0.3 <= W / 2, zl = over ? zc : Math.abs(cx) <= G.px ? ZP : 0;
  for (const s of [-1, 1]) {
    const ys = cy + s * clen * 0.32;
    g.box(cx, ys, cz - cr * 0.9, cr * 1.5, 0.12, 0.1, 'steel');
    for (const sx of [-1, 1]) g.cyl(cx + sx * cr * 0.55, ys, zl, 0.05, cz - cr * 0.85 - zl, 'steel');
    if (!over) g.cylAx([cx, ys, cz - cr - 0.3], [Math.sign(cx) * (W / 2 + 0.05), ys, zt - 0.4], 0.04, 'steel');   // stay to the tank wall
  }
  // Buchholz relay in the pipe rising from the tank cover to the conservator
  const xp = Math.max(-W / 2 + 0.3, Math.min(W / 2 - 0.3, cx)), yp = cy - clen * 0.12;
  const pB = [xp, yp, zc + 0.35], pC = [cx, yp + 0.5, cz - cr + 0.02];
  g.tube([[xp, yp, zc], pB, pC], 0.045, 'tank');
  g.box((pB[0] + pC[0]) / 2, (pB[1] + pC[1]) / 2, (pB[2] + pC[2]) / 2 - 0.15, 0.3, 0.28, 0.3, 'cab');
  // Silica gel breathers, one per compartment, down the -x side
  // (clear of the marshalling cabinet, and outboard of an LV cable box and its arresters)
  const yb = Math.min(ce1 - 0.12, Math.max(ce0 + 0.12, -(L / 2 - 1.45)));
  for (const yy of D.single ? [yb] : [yb, ce1 - 0.12]) {
    const xd = D.boxY && Math.abs(yy) < D.boxY + 1.5 ? -W / 2 - 1.05 : Math.min(cx, -W / 2) - 0.25;
    g.tube([[cx, yy, cz - cr], [xd, yy, cz - cr - 0.3], [xd, yy, 2.0]], 0.025, 'tank');
    g.cyl(xd, yy, 1.5, 0.09, 0.5, 'glass');   // breather hangs to 1.5 m
  }
}

/* ---- The bund: pit with stone fill, walls, sump, drain to an oil separator; fire walls ------- */
function bund(g, D, G) {
  const { bx, by } = G, pit = -(D.bundD || 0.9), floor = pit - 0.25;
  g.box(0, 0, floor, 2 * bx, 2 * by, 0.25, 'conc');
  if (D.fill === 'stone') g.box(0, 0, pit, 2 * bx, 2 * by, -0.05 - pit, 'stone');
  else if (D.fill !== 'open') {
    // A layer of stone (a flame trap) on a galvanised grating over the open pit, on steel beams
    const zg = -0.05 - STONE;
    g.box(0, 0, zg, 2 * bx, 2 * by, STONE, 'stone');
    g.box(0, 0, zg - 0.05, 2 * bx, 2 * by, 0.05, 'steel');
    const nb = Math.max(1, Math.round(2 * by / 1.5));
    for (let i = 0; i <= nb; i++) g.box(0, -by + 0.1 + i * (2 * by - 0.2) / nb, zg - 0.25, 2 * bx, 0.12, 0.2, 'steel');
  }
  for (const s of [-1, 1]) g.box(0, s * (by + WT / 2), floor, 2 * bx + 2 * WT, WT, 0.3 - floor, 'conc');
  g.box(bx + WT / 2, 0, floor, WT, 2 * by, 0.3 - floor, 'conc');
  g.box(-bx - WT / 2, 0, floor, WT, 2 * by, 0.1 - floor, 'conc');   // roll-over kerb on the removal side
  // Sump in the corner on the removal side, its grating, and the drain to the valve pit (and on to the site oil separator)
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
const FILL = { k: 'fill', label: 'Bund fill', opts: [['grating', 'Stone on a grating, open pit'], ['stone', 'Pit filled with stone'], ['open', 'Open pit']], def: () => 'grating', tip: 'Only open space holds oil. Stone on a grating leaves the pit under it open. A pit full of stone holds oil only in its voids, about 40% (RUS 1724E-302). Some utilities allow no stone in the bund at all.' };
const WATER = { k: 'water', label: 'Water allowance', unit: 'm³', min: 0, max: 200, step: 0.5, def: () => 12, tip: 'Held besides 110% of the oil: 20 minutes of fire fighting water at 10 L/s (AS 2067), or the rain of a 5% AEP storm over the bund where that is more.' };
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
// Tertiary bushings: a row across the -y end of the cover, on the LV side
function tertRow(P) {
  if (!hasTert(P.vector) || !(P.tv > 0)) return null;
  const sp = Math.max(0.4, bushGap(P.tv)), y = -(P.L / 2 - 0.35), x0 = -P.W / 2 + 0.45 + (lvNeutral(P.vector) ? 0.6 : 0);
  return { y, xs: [0, 1, 2].map(i => x0 + i * sp), sp };
}
function txDims(P) {
  const open = !lvCable(P), t = tertRow(P);
  return { single: P.oltc === 'detc', hv: P.hv, hvS: P.hvS, hvX: P.W / 2 - 0.5, lv: open ? P.lv : 0, lvX: open ? -P.W / 2 + 0.45 : null,
    boxY: open ? 0 : P.lvS + 0.55, yMin: t ? t.y + 0.2 + P.tv / 1500 + 0.3 : null,
    L: P.L, W: P.W, H: P.H, radN: P.radN, bundM: P.bundM, oil: P.oil, cooling: P.cooling, bundD: P.bundD, fill: P.fill, water: P.water, fw: P.fw, fwH: P.fwH };
}
const bundOut = (D, G) => ({ bx: G.bx, by: G.by, area: G.area, depth: D.bundD, gross: G.area * D.bundD, vol: bundHolds(D, G.area, D.bundD), need: bundNeed(D), fill: D.fill || 'grating' });

def({
  type: 'tx', name: 'Power transformer', short: 'Power transformer', group: 'tx', desig: 'TR1', kind: 'item',
  params: [
    { k: 'mva', label: 'Rating', unit: 'MVA', min: 1, max: 2000, step: 1, def: () => 60 },
    { k: 'hv', label: 'HV winding', unit: 'kV', min: 6, max: 800, step: 1, def: c => c.kv || 132 },
    { k: 'lv', label: 'LV winding', unit: 'kV', min: 0.4, max: 500, step: 0.1, def: () => 33 },
    { k: 'vector', label: 'Vector group', text: true, def: (c, P) => txVector(P.hv, P.lv), tip: 'From 220 kV with an LV of 66 kV or more the default is an autotransformer with a delta tertiary (YNa0d11). A delta tertiary (a third group starting with d) draws its bushings.' },
    { k: 'tv', label: 'Tertiary winding', unit: 'kV', min: 0, max: 66, step: 0.05, def: (c, P) => P.hv >= 330 ? 15.75 : 11, when: P => hasTert(P.vector), tip: 'Brought out on three bushings at the -y end of the cover. 0 leaves a buried stabilising tertiary.' },
    COOLING,
    { k: 'L', label: 'Tank length', unit: 'm', min: 1, max: 20, step: 0.05, def: (c, P) => txDefaults(P.mva).L },
    { k: 'W', label: 'Tank width', unit: 'm', min: 0.8, max: 8, step: 0.05, def: (c, P) => txDefaults(P.mva).W },
    { k: 'H', label: 'Tank height', unit: 'm', min: 0.8, max: 8, step: 0.05, def: (c, P) => txDefaults(P.mva).H },
    { k: 'hvS', label: 'HV bushing spacing', unit: 'm', min: 0.3, max: 6, step: 0.05, def: (c, P) => r2(Math.min(P.L / 2 - 0.9, Math.max(0.45 + P.hv / 160, bushGap(P.hv)))), tip: 'Centre to centre of the HV bushings. The default keeps the phase to phase clearance N between their terminals.' },
    { k: 'lvS', label: 'LV bushing spacing', unit: 'm', min: 0.2, max: 4, step: 0.05, def: (c, P) => r2(Math.min(P.L / 2 - 0.7, Math.max(0.35 + P.lv / 140, bushGap(P.lv)))) },
    { k: 'lvTerm', label: 'LV connection', opts: [['auto', 'Cable box up to 36 kV, else bushings'], ['cable', 'Cable box'], ['bush', 'Open bushings']], def: () => 'auto', tip: 'A cable box on the tank side takes the LV cables down into a duct, to the LV yard or the switchgear building. Open bushings take a strung or tubular connection.' },
    { k: 'oil', label: 'Oil volume', unit: 'L', min: 0, max: 300000, step: 100, def: (c, P) => txOil(P.mva, P.hv, P.lv, P.vector), tip: 'Sets the fire separation IEC 61936-1 asks for (3 m from 1000 L up to 15 m from 45000 L) and the oil containment the bund must hold. The default grows with the HV and is lower for an autotransformer.' },
    { k: 'radN', label: 'Radiator banks per end', min: 0, max: 6, step: 1, def: (c, P) => P.mva < 10 ? 1 : P.mva < 100 ? 2 : 3 },
    { k: 'z', label: 'Impedance', unit: '%', min: 2, max: 30, step: 0.1, def: (c, P) => txZ(P.mva, P.hv), tip: 'Short-circuit impedance on the ONAN rating. Typical: 8 to 12 % for a 132 kV unit, 12 to 16 % at 400 kV.' },
    { k: 'oltc', label: 'Tap changer', opts: [['oltc', 'On-load tap changer'], ['detc', 'Off-circuit tap changer']], def: () => 'oltc', tip: 'An on-load changer sits in the tank: its head shows on the cover, with a drive shaft to the motor drive cabinet and its own conservator compartment. An off-circuit changer is a hand wheel on the tank side.' },
    { k: 'taps', label: 'Tap range', text: true, def: () => '+/-10 %, 17 positions' },
    BUNDM, FILL, WATER,
    { k: 'bundD', label: 'Bund depth', unit: 'm', min: 0, max: 4, step: 0.05, def: (c, P) => bundDepth(txDims(P)), tip: 'Depth of the pit from ground. The default holds 110% of the oil and the water allowance in its open space, and is at least 0.9 m.' },
    FW, FWTO, fwHParam(txDims),
  ],
  build(P) {
    const g = new Geo(), D = txDims(P), G = oilGeom(D), { L, W } = P, zc = G.zc, term = {};
    const cable = lvCable(P);
    oilUnit(g, D, G);
    bund(g, D, G);
    // HV bushings on the +x side, horns facing out over the bay; the neutral beside them
    term.hv = [-1, 0, 1].map(i => bushing(g, W / 2 - 0.5, i * P.hvS, zc, P.hv, { mul: 1.12, dir: [1, 0] }));
    // (an autotransformer's neutral is brought out on a 36 kV bushing)
    if (hvNeutral(P.vector)) term.n = bushing(g, W / 2 - 0.45, -Math.min(L / 2 - 0.35, P.hvS + 0.75), zc, isAuto(P.vector) ? 36 : Math.min(P.hv * 0.3, 72.5), { mul: 0.7, dir: [1, 0] });
    const tr = tertRow(P);
    if (tr) term.tv = tr.xs.map(x => bushing(g, x, tr.y, zc, Math.max(12, P.tv * 1.5), { mul: 1.0, horns: false }));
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
      /* In-tank on-load tap changer: its head on the cover (the diverter's oil compartment and the
         selector are inside the tank), a horizontal shaft to a bevel gear at the cover edge, a
         vertical shaft down the +x wall to the motor drive cabinet (its bottom about 1.2 m up),
         and its own pipe with the protective relay to the conservator's tap changer compartment. */
      const hx = W / 2 - 1.5, hy = P.hvS / 2;
      g.cyl(hx, hy, zc, 0.32, 0.18, 'tank');
      g.cyl(hx, hy, zc + 0.18, 0.22, 0.12, 'tank');
      g.cylAx([hx + 0.3, hy, zc + 0.12], [W / 2 + 0.06, hy, zc + 0.12], 0.025, 'steel');
      g.box(W / 2 + 0.12, hy, zc, 0.16, 0.16, 0.2, 'tank');                 // bevel gear
      g.cylAx([W / 2 + 0.12, hy, zc], [W / 2 + 0.12, hy, G.zb + 1.75], 0.025, 'steel');
      g.box(W / 2 + 0.3, hy, G.zb + 0.55, 0.45, 0.7, 1.2, 'cab');
      g.box(W / 2 + 0.53, hy, G.zb + 1.0, 0.02, 0.4, 0.4, 'glass');          // position indicator window
      const yo = G.cy + G.clen / 2 - 0.3;
      const zr = Math.min(zc + 0.75, G.cz - G.cr - 0.12);
      g.tube([[hx, hy, zc + 0.3], [hx, hy, zr], [G.cx, yo, zr], [G.cx, yo, G.cz - G.cr + 0.02]], 0.03, 'tank');
      g.box(hx, hy, zc + 0.42, 0.2, 0.2, 0.18, 'cab');                       // its protective relay
    }
    // Marshalling (control) cabinet on the -x wall
    g.box(-W / 2 - 0.3, -(L / 2 - 0.6), G.zb + 0.5, 0.45, 0.9, 1.45, 'cab');
    const tops = term.hv.concat(term.lv).map(t => t[2]);
    return {
      prims: g.p, term, lowZ: Math.min(...tops) - 0.3,
      foot: { x: W / 2 + (cable ? 1.0 : 0.6), y: L / 2 + G.radD + 0.5 },
      bund: bundOut(D, G), mass: massOf(P.oil, false),
      cable: { lv: cable, lvc }, consTop: G.consTop,
      route: { dir: [-1, 0], x: -(G.bx + WT), w: W + 0.6 },   // rolled out on its rails towards -x
    };
  },
});

const reS = (P, R) => Math.min(R.L / 2 - 0.8, Math.max(0.5 + P.hv / 160, bushGap(P.hv)));
/* ---- Shunt reactor -------------------------------------------------------------------------- */
function reDims(P) { const R = reactorDims(P); return Object.assign(R, { hv: P.hv, hvS: reS(P, R), hvX: R.W / 2 - 0.55, single: true, radOne: R.radOne, bundM: P.bundM, oil: P.oil, cooling: 'ONAN', bundD: P.bundD, fill: P.fill, water: P.water, fw: P.fw, fwH: P.fwH }); }
def({
  type: 'reactor', name: 'Shunt reactor', short: 'Shunt reactor', group: 'tx', desig: 'R1', kind: 'item',
  params: [
    { k: 'mvar', label: 'Rating', unit: 'Mvar', min: 1, max: 500, step: 1, def: () => 50 },
    { k: 'hv', label: 'Voltage', unit: 'kV', min: 6, max: 800, step: 1, def: c => c.kv || 275 },
    { k: 'oil', label: 'Oil volume', unit: 'L', min: 0, max: 200000, step: 100, def: (c, P) => reactorOil(P.mvar), tip: 'About 60000 L for a 120 Mvar 420 kV reactor. Sets the fire separation G and the bund.' },
    BUNDM, FILL, WATER,
    { k: 'bundD', label: 'Bund depth', unit: 'm', min: 0, max: 4, step: 0.05, def: (c, P) => bundDepth(reDims(P)), tip: 'Depth of the pit from ground. The default holds 110% of the oil and the water allowance in its open space, and is at least 0.9 m.' },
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
      bund: bundOut(D, G), mass: massOf(P.oil, true), consTop: G.consTop,
      route: { dir: [-1, 0], x: -(G.bx + WT), w: W + 0.6 },
    };
  },
});

/* ---- Fire wall (free standing) --------------------------------------------------------------- */
def({
  type: 'fw', name: 'Fire wall', short: 'Fire wall', group: 'site', desig: 'FW1', kind: 'item',
  params: [{ k: 'L', label: 'Length', unit: 'm', min: 1, max: 40, step: 0.1, def: () => 10, tip: 'As long as the bund it screens: a 60 MVA unit\'s bund is about 13 m long and 7 m wide.' },
    { k: 'T', label: 'Thickness', unit: 'm', min: 0.1, max: 1, step: 0.05, def: () => 0.3 },
    { k: 'H', label: 'Height', unit: 'm', min: 1, max: 20, step: 0.1, def: () => 7, tip: 'IEC 61936-1 asks for a wall as long as the oil sump (the bund) it screens and as high as the top of the conservator, or of the tank where there is none. IEC gives EI 60 as an example; AS 2067 practice is FRL 120/120/120, with at least 1 m from the wall to the plant.' }],
  build(P) {
    // Reinforced concrete panels between columns on a stepped strip footing, with a projecting cap
    // and a visible joint (a 20 mm gap, filled with fire sealant) between panels. Panels of about
    // 5 m; a column at every joint. IEC 61936-1 clause 8.7.2.1: as long as the oil sump it
    // screens, as high as the conservator top (or the tank top where there is no conservator).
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
/* The bank follows its rating: units (cans) of up to about 13.8 kV and 700 kvar, the fewest series
   groups that hold the phase voltage, at least two cans in parallel in each group (SEL, Principles
   of Shunt Capacitor Bank Application and Protection). Two series groups to a tier; the insulators
   between tiers hold the tier's share of the phase voltage. External fuses up to 35 kV, fuseless
   strings above (Hitachi Energy QBank ranges). */
function capPlan(P) {
  const uph = P.kv / Math.sqrt(3), ns = Math.max(1, Math.ceil(uph / 13.8 - 1e-9));
  let np = Math.max(2, Math.ceil(P.mvar * 1000 / 3 / ns / 700));
  np = 2 * Math.ceil(np / 2);                         // two equal halves: two stars or the two legs of an H-bridge
  return { uph, ns, np, tiers: Math.ceil(ns / 2) };
}
// Insulator between tiers, for the voltage a tier carries
function tierIns(ut) {
  const u = ut * Math.sqrt(3);
  if (u <= 15) return 0.2;
  if (u <= 24) return 0.3;
  const k = CLASSES.find(x => x.kv >= u - 1e-6) || CLASSES[CLASSES.length - 1];
  return k.ins;
}
const capRw = () => 0.9;
def({
  type: 'capbank', name: 'Capacitor bank', short: 'Capacitor bank', group: 'tx', desig: 'C1', kind: 'item',
  params: [{ k: 'mvar', label: 'Rating', unit: 'Mvar', min: 1, max: 400, step: 1, def: () => 20 },
    { k: 'kv', label: 'Voltage', unit: 'kV', min: 6, max: 500, step: 1, def: c => c.kv || 33, tip: 'Sets the series groups of cans, the insulators under the racks and between tiers, and the reactors at the entry.' },
    { k: 'conn', label: 'Connection', opts: [['dstar', 'Double star'], ['hbridge', 'H-bridge']], def: () => 'dstar', tip: 'Double star: two equal star sections, an unbalance CT between their neutrals. H-bridge: each phase in two equal strings, a CT across their midpoints, one per phase.' },
    { k: 'L', label: 'Rack length', unit: 'm', min: 1.2, max: 30, step: 0.1, def: (c, P) => r2(Math.max(1.6, capPlan(P).np * 0.42 + 1.1)), tip: 'The default fits the cans in parallel in a series group, in two halves.' },
    { k: 'rw', label: 'Rack width (each phase)', unit: 'm', min: 0.5, max: 3, step: 0.05, def: capRw },
    { k: 'fuse', label: 'Unit protection', opts: [['fuseless', 'Fuseless strings'], ['ext', 'External fuses']], def: (c, P) => P.kv <= 35 ? 'ext' : 'fuseless', tip: 'External fuses: one expulsion fuse on each can, usual up to 35 kV. Fuseless: cans in series strings, watched by the unbalance CT, usual above 35 kV.' },
    { k: 'tiers', label: 'Tiers', min: 1, max: 12, step: 1, def: (c, P) => capPlan(P).tiers, tip: 'Two series groups to a tier. The default holds the phase voltage on cans of up to 13.8 kV.' },
    { k: 'pitch', label: 'Phase spacing', unit: 'm', min: 0.8, max: 12, step: 0.05, def: (c, P) => { const k = classOf(P.kv); return r2(P.rw + clearanceN(k.Um, k.LI, k.SI).pp / 1000 + 0.1 + (P.fuse === 'ext' ? 0.25 : 0)); }, tip: 'Centre to centre of the phase racks. The default keeps the phase to phase clearance N between the racks, fuses included.' },
    { k: 'fenceM', label: 'Fence clearance', unit: 'm', min: 0.5, max: 6, step: 0.1, def: (c, P) => r2(Math.max(1.5, classOf(P.kv).ins + 0.8)), tip: 'From the racks to the fence round the bank. The bank stays charged after it is switched off, so its gate is interlocked with the earthing switch.' }],
  build(P) {
    // Three phase racks across y, at the phase spacing. Each rack: tiers of capacitor units on
    // tier insulators, in two halves along x, the whole on station post insulators over a steel
    // base frame. A damping reactor per phase at the +x end takes the connection in to the top
    // tier; the neutral ends are at the bottom tier. A fence with its own gate goes round it all.
    const g = new Geo(), L = P.L, rw = P.rw, n = Math.max(1, Math.round(P.tiers)), cl = classOf(P.kv), plan = capPlan(P);
    const pitch = P.pitch, Wt = 2 * pitch + rw, ys = [-pitch, 0, pitch];
    const ut = plan.uph / n, hti = tierIns(ut), th = Math.max(1.05, 0.9 + hti);
    const hi = Math.max(0.45, Math.min(2.2, cl.ins)), z0 = 0.6 + hi + 0.1;
    for (const x of [-L / 2, L / 2]) for (const y of [-Wt / 2 - 0.1, Wt / 2 + 0.1]) pad(g, x, y, 0.6);
    for (const s of [-1, 1]) g.box(0, s * (Wt / 2 + 0.1), 0.15, L + 0.2, 0.14, 0.2, 'steel');
    for (const x of [-L / 2, L / 2]) g.box(x, 0, 0.15, 0.14, Wt + 0.3, 0.2, 'steel');
    for (const y of ys) g.box(0, y, 0.15, L + 0.2, 0.14, 0.2, 'steel');
    const nk = Math.max(1, Math.round(L / 2.5)), rp = insR(hi);
    for (const y of ys) for (let i = 0; i <= nk; i++) {
      const x = -L / 2 + 0.2 + i * (L - 0.4) / nk;
      g.cyl(x, y, 0.35, 0.12, 0.25, 'steel');
      g.ins(x, y, 0.6, hi, rp.r, rp.rc);
    }
    const half = Math.max(1, Math.min(14, Math.floor((L / 2 - 0.55) / 0.42) + 1, plan.np / 2));   // cans in each half of a row
    const rt = insR(hti), top = z0 + n * th + 0.08;
    for (const y of ys) {
      for (let t = 0; t <= n; t++) {
        const z = z0 + t * th;
        for (const sy of [-1, 1]) g.box(0, y + sy * rw * 0.45, z, L, 0.08, 0.08, 'steel');
        for (const sx of [-1, 0, 1]) g.box(sx * (L / 2 - 0.04), y, z, 0.08, rw * 0.98, 0.08, 'steel');
        if (t < n) for (const sx of [-1, 1]) for (const sy of [-1, 1]) g.ins(sx * (L / 2 - 0.1), y + sy * rw * 0.45, z + 0.08, hti, rt.r * 0.8, rt.rc);
      }
      // Series groups: two rows a tier, the cans of each row in two halves either side of x = 0
      for (let r = 0; r < Math.min(plan.ns, 2 * n); r++) {
        const t = Math.floor(r / 2), yy = y + (r % 2 ? 1 : -1) * rw * 0.22, z = z0 + t * th + 0.1;
        g.box(0, yy, z - 0.02, L - 0.1, 0.05, 0.05, 'steel');
        for (const sx of [-1, 1]) for (let i = 0; i < half; i++) {
          const x = sx * (0.35 + i * 0.42);
          g.box(x, yy, z, 0.34, 0.15, 0.55, 'tank');
          g.cyl(x, yy, z + 0.55, 0.035, 0.14, 'porc');
          if (P.fuse === 'ext') g.cylAx([x + 0.02, yy, z + 0.72], [x + 0.2, yy + Math.sign(yy - y) * 0.12, z + 0.6], 0.012, 'porc');   // expulsion fuse tube
        }
      }
      if (P.conn === 'hbridge') {
        // H-bridge: the CT across the midpoints of the two strings of this phase, in the gap at mid height
        const zm = z0 + (Math.floor(n / 2) + 0.5) * th;
        g.ins(0, y, zm - 0.42, 0.3, 0.06, 0.035);
        g.cyl(0, y, zm - 0.12, 0.14, 0.3, 'tank');
        for (const sx of [-1, 1]) g.tube([[sx * 0.14, y, zm], [sx * 0.33, y, zm]], 0.012, 'cond');
      }
    }
    // Damping reactors (air core) on post insulators, one per phase: the connection comes in here
    const xr = L / 2 + 1.3, ri = insR(cl.ins), term = { hv: [] };
    for (const y of ys) {
      pedestal(g, xr, y, 1.8);
      g.ins(xr, y, 1.8, cl.ins, ri.r, ri.rc);
      const zr = 1.8 + cl.ins;
      g.cyl(xr, y, zr, 0.45, 0.55, 'coil');
      g.cyl(xr, y, zr + 0.55, 0.1, 0.12, 'alu');
      g.tube([[xr, y, zr], [L / 2, y, top], [-L / 2 + 0.1, y, top]], 0.02, 'cond');
      term.hv.push([xr, y, zr + 0.67]);
    }
    if (P.conn === 'hbridge') {
      // One star: a neutral bus along the -x end of the bottom tier
      g.tube([[-L / 2 - 0.15, -pitch, z0 + 0.12], [-L / 2 - 0.15, pitch, z0 + 0.12]], 0.02, 'cond');
    } else {
      // Two stars: a neutral bus for each half, joined through the unbalance CT on its own post
      const yc = -(pitch + rw / 2 + 1.0);
      pedestal(g, 0, yc, 0.6); g.ins(0, yc, 0.6, hi, rp.r, rp.rc);
      g.cyl(0, yc, 0.6 + hi, 0.22, 0.45, 'tank');
      for (const sx of [-1, 1]) g.tube([[sx * 0.12, pitch, z0 + 0.12], [sx * 0.12, -pitch, z0 + 0.12], [sx * 0.12, yc + 0.3, z0 + 0.12], [sx * 0.22, yc, 0.6 + hi + 0.3]], 0.02, 'cond');
    }
    // Earthing switch by the gate: its post insulator, hinged blade and earth lead
    g.box(-L / 2 - 1.2, -Wt / 2 - 0.4, 0, 0.3, 0.3, 0.15, 'conc'); g.ins(-L / 2 - 1.2, -Wt / 2 - 0.4, 0.15, 0.9, 0.07, 0.04, 'porc');
    g.tube([[-L / 2 - 1.2, -Wt / 2 - 0.4, 1.1], [-L / 2 - 1.2, -Wt / 2 + 0.5, 1.1]], 0.02, 'steel');
    // Fence with posts, and a double gate on the -x side
    const m = P.fenceM, fx0 = -L / 2 - m - 0.6, fx1 = xr + m * 0.8, fy = Wt / 2 + m + (P.conn === 'hbridge' ? 0 : 1.3), fh = 2.4, gw = Math.min(2 * fy - 1, 3.0);
    const sides = [[[fx0, -fy], [fx1, -fy]], [[fx1, -fy], [fx1, fy]], [[fx1, fy], [fx0, fy]], [[fx0, fy], [fx0, gw / 2]], [[fx0, -gw / 2], [fx0, -fy]]];
    for (const [a, b] of sides) {
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (len < 0.1) continue;
      const k = Math.max(1, Math.round(len / 2.5));
      for (let i = 0; i <= k; i++) g.cyl(a[0] + (b[0] - a[0]) * i / k, a[1] + (b[1] - a[1]) * i / k, 0, 0.04, fh, 'steel');
      g.box((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0.05, Math.abs(b[0] - a[0]) || 0.03, Math.abs(b[1] - a[1]) || 0.03, fh - 0.1, 'fence');
    }
    for (const s of [-1, 1]) g.box(fx0 - 0.02, s * gw / 4, 0.1, 0.05, gw / 2 - 0.08, fh - 0.2, 'gate');
    return { prims: g.p, term, foot: { x: Math.max(-fx0, fx1), y: fy }, gate: { x: fx0, w: gw }, plan: { series: plan.ns, parallel: plan.np, cans: 3 * plan.ns * plan.np, kvar: Math.round(P.mvar * 1000 / (3 * plan.ns * plan.np)) } };
  },
});

/* ---- Neutral earthing resistor --------------------------------------------------------------- */
const nerCable = P => P.entry === 'cable' || (P.entry !== 'bush' && P.un <= 11);
def({
  type: 'ner', name: 'Neutral earthing resistor', short: 'Earthing resistor', group: 'tx', desig: 'NER1', kind: 'item',
  params: [{ k: 'ohm', label: 'Resistance', unit: 'Ω', min: 0.1, max: 1000, step: 0.1, def: () => 20 },
    { k: 'un', label: 'System voltage', unit: 'kV', min: 0.4, max: 132, step: 0.1, def: () => 33, tip: 'Of the winding whose neutral it earths. Sets the entry bushing or cable box.' },
    { k: 'entry', label: 'Neutral entry', opts: [['auto', 'Cable box up to 11 kV, else a bushing'], ['cable', 'Cable box'], ['bush', 'Bushing on the roof']], def: () => 'auto', tip: 'Up to 11 kV the neutral usually comes by a single-core cable into a cable box, its CT slipped over the cable under the box. Above, a bushing on the roof with its earthed flange at least 2.9 m up (ENWL ES350).' }],
  build(P) {
    /* The elements stand on ceramic insulators inside a ventilated stainless steel enclosure; the
       enclosure is earthed (two studs at opposite corners) and stands on galvanised steel legs over
       a concrete pad, so nothing at ground level is live. The neutral comes in through a bushing on
       the roof under a rain hood (its flange at least 2.9 m up), or by cable into a cable box on the
       side with a slip-over CT on the cable under it. The earth side leaves by a copper bar through
       a window CT to the earth terminal, then down to the grid. */
    const g = new Geo(), cable = nerCable(P), z0 = 1.3;
    g.box(0, 0, 0, 2.4, 2.0, 0.15, 'conc');
    for (const x of [-0.75, 0.75]) for (const y of [-0.55, 0.55]) {
      g.box(x, y, 0.15, 0.22, 0.22, 0.02, 'steel');                     // base plate, anchor bolts
      g.box(x, y, 0.17, 0.1, 0.1, z0 - 0.47, 'galv');                  // stand leg
    }
    for (const x of [-0.75, 0.75]) g.box(x, 0, z0 - 0.3, 0.08, 1.2, 0.08, 'galv');
    for (const y of [-0.55, 0.55]) g.box(0, y, z0 - 0.3, 1.6, 0.08, 0.08, 'galv');
    g.box(0, 0, z0 - 0.22, 1.9, 1.4, 0.1, 'galv');                    // base plate under the box
    g.box(0, 0, z0 - 0.12, 1.8, 1.3, 1.5, 'alu');                     // stainless steel enclosure
    for (let i = 0; i < 6; i++) for (const sg of [-1, 1]) g.box(0, sg * 0.66, z0 + 0.15 + i * 0.2, 1.4, 0.03, 0.09, 'steel');   // louvres
    g.box(0, 0, z0 + 1.38, 1.9, 1.4, 0.07, 'alu');                    // roof with an overhang
    // Earthing studs at two opposite corners, copper leads to the grid
    for (const [sx, sy] of [[1, 1], [-1, -1]]) {
      g.box(sx * 0.92, sy * 0.6, z0 - 0.05, 0.06, 0.06, 0.08, 'brass');
      g.tube([[sx * 0.95, sy * 0.6, z0 - 0.01], [sx * 0.95, sy * 0.6, 0.2], [sx * 1.15, sy * 0.85, -0.4]], 0.01, 'cu');
    }
    let t;
    if (cable) {
      // Cable box on the +x side, its gland plate 0.6 m up or more, the cable up from a duct with
      // the slip-over CTs round it under the box
      const xb = 0.9 + 0.2, zb = Math.max(0.6, z0 - 0.1);
      g.box(xb, 0, zb, 0.4, 0.5, 0.6, 'cab');
      g.box(xb, 0, zb - 0.04, 0.36, 0.46, 0.04, 'steel');               // gland plate
      g.tube([[xb, 0, zb - 0.04], [xb, 0, 0.3], [xb + 0.3, 0, -0.2], [xb + 0.3, 0, -0.9]], 0.03, 'cable');
      g.cyl(xb, 0, zb - 0.45, 0.1, 0.25, 'tank');                       // slip-over CT on the cable
      g.box(xb + 0.3, 0, -0.9, 0.5, 0.5, 0.75, 'trench');               // duct entry
      t = [xb, 0, zb + 0.3];
    } else {
      g.box(0.5, 0, z0 + 1.45, 0.7, 0.5, 0.18, 'alu');                  // rain hood over the entry
      t = bushing(g, 0.5, 0, z0 + 1.63, Math.max(12, P.un * 1.33), { mul: 0.6, turret: 0.1, horns: false });
    }
    // Earth side: bar down the stand through a window CT to the earth terminal
    g.box(-0.6, 0.62, z0 + 0.5, 0.2, 0.1, 0.12, 'cu');
    g.tube([[-0.6, 0.67, z0 + 0.5], [-0.95, 0.67, z0 + 0.5], [-0.95, 0.67, 0.45]], 0.015, 'cu');
    g.cyl(-0.95, 0.67, 0.85, 0.12, 0.3, 'tank');                      // window CT round the bar
    g.box(-0.97, 0.67, 0.3, 0.14, 0.04, 0.14, 'brass');               // earth terminal
    g.tube([[-0.95, 0.67, 0.45], [-0.95, 1.0, 0.2], [-0.95, 1.0, -0.4]], 0.012, 'cu');
    g.box(0, -0.66, z0 + 1.0, 0.02, 0.3, 0.2, 'sign');
    return { prims: g.p, term: { n: t }, foot: { x: cable ? 1.5 : 1.2, y: 1.1 } };
  },
});

/* ---- Auxiliary (station service) transformer -------------------------------------------------- */
def({
  type: 'aux', name: 'Auxiliary transformer', short: 'Aux transformer', group: 'tx', desig: 'AT1', kind: 'item',
  params: [{ k: 'kva', label: 'Rating', unit: 'kVA', min: 10, max: 5000, step: 10, def: () => 500 },
    { k: 'hv', label: 'HV winding', unit: 'kV', min: 1, max: 66, step: 0.1, def: () => 33 },
    { k: 'mount', label: 'Mounting', opts: [['pad', 'On a plinth'], ['pole', 'On a pole']], def: () => 'pad', tip: 'A pole mount suits up to about 500 kVA: drop-out fuses on the cross-arm, a surge arrester from each HV bushing to earth.' },
    { k: 'hvTerm', label: 'HV connection', opts: [['cable', 'Cable box (dead front)'], ['bush', 'Open bushings']], def: () => 'cable', when: P => P.mount !== 'pole', tip: 'On a plinth the HV bushings stand under 2.4 m, within reach. A cable box keeps them dead front; open bushings need a fence round the unit.' }],
  build(P) {
    const g = new Geo(), s = Math.pow(P.kva / 500, 0.2);
    if (P.mount === 'pole') {
      // Concrete pole, cross-arm with drop-out fuses and arresters, the transformer on a hanger
      const hp = Math.max(9, 7 + classOf(P.hv).ins * 2), za = hp - 0.6, zt = Math.max(4.2, za - 3.2), w = 0.75 * s;
      g.box(0, 0, -1.5, 0.9, 0.9, 1.5, 'conc');
      g.cyl(0, 0, 0, 0.17, hp, 'conc', 0.11);
      g.box(0, 0, za, 0.12, 2.4, 0.12, 'steel');
      const hv = [], xbu = 0.35 + w * 0.7, zbu = zt + s, xa = 0.35 + w + 0.2;
      for (const y of [-0.9, 0, 0.9]) {
        g.ins(0, y, za + 0.12, 0.35, 0.07, 0.035);
        hv.push([0, y, za + 0.6]);
        g.cylAx([0.15, y, za - 0.1], [0.3, y, za - 0.7], 0.03, 'porc');      // drop-out fuse
        g.box(0.3, y, za - 0.78, 0.08, 0.08, 0.1, 'steel');                  // its lower contact
      }
      g.box(0.35 + w / 2, 0, zt - 0.1, w + 0.2, 0.25, 0.1, 'steel');
      g.box(0.35 + w / 2, 0, zt, w, 0.9 * s, 1.0 * s, 'tank');
      for (const sg of [-1, 1]) for (let f = 0; f < 6; f++) g.box(0.43 + f * (w - 0.16) / 5, sg * (0.45 * s + 0.1), zt + 0.1, 0.02, 0.2, 0.8 * s, 'rad');
      // HV bushings, each with its surge arrester beside it, phase to earth: the line terminal to the
      // bushing, the bottom terminal by a short straight lead to an earth bar and down the pole
      g.box(xa - 0.05, 0, zbu - 0.25, 0.3, 0.75, 0.06, 'steel');           // arrester bracket off the tank
      for (const y of [-0.25, 0, 0.25]) {
        g.ins(xbu, y, zbu, 0.25, 0.05, 0.025);
        g.tube([[0.3, y * 3.6, za - 0.8], [xbu, y, zbu + 0.25]], 0.01, 'cond');
        g.ins(xa, y, zbu - 0.19, 0.38, 0.05, 0.03, 'poly');
        g.tube([[xa, y, zbu + 0.19], [xbu + 0.03, y, zbu + 0.24]], 0.008, 'cond');
      }
      g.box(xa - 0.12, 0, zbu - 0.32, 0.04, 0.7, 0.04, 'cu');               // earth bar
      g.tube([[xa - 0.12, -0.35, zbu - 0.3], [0.35 + w + 0.02, -0.4, zt - 0.2], [0.2, -0.3, zt - 0.4], [0.2, -0.3, -0.5]], 0.008, 'cu');
      g.tube([[0.35 + w * 0.2, 0, zt], [0.2, 0, zt - 0.5], [0.2, 0, -0.6]], 0.03, 'cable');
      return { prims: g.p, term: { hv }, foot: { x: 0.75 + w, y: 1.3 } };
    }
    // On a plinth: hermetic corrugated tank, HV bushings on one side, an LV cable box on the other
    g.box(0, 0, 0, 2.4 * s, 2.0 * s, 0.3, 'conc');
    g.box(0, 0, 0.3, 1.6 * s, 1.1 * s, 0.1, 'steel');
    g.box(0, 0, 0.4, 1.6 * s, 1.1 * s, 1.4 * s, 'tank');
    g.box(0, 0, 0.4 + 1.4 * s, 1.7 * s, 1.2 * s, 0.06, 'tank');
    for (const sg of [-1, 1]) for (let f = 0; f < 9; f++) g.box(-0.7 * s + f * 1.4 * s / 8, sg * (0.55 * s + 0.12), 0.5, 0.02, 0.24, 1.15 * s, 'rad');
    const zc = 0.46 + 1.4 * s;
    if (P.kva >= 630) { g.cylAx([-0.2 * s, 0, zc + 0.5], [-0.2 * s + 0.7, 0, zc + 0.5], 0.12, 'tank'); g.tube([[-0.2 * s + 0.35, 0, zc + 0.5], [-0.2 * s + 0.35, 0, zc + 0.06]], 0.02, 'tank'); }
    let hv, hvCable;
    if (P.hvTerm === 'bush') hv = [-1, 0, 1].map(i => bushing(g, 0.5 * s, i * 0.32 * s, zc, P.hv, { mul: 1.2, turret: 0.05, horns: false }));
    else {
      // Dead-front HV cable box on the +x side: the cables come up from a duct into its gland plate
      const xb = 0.8 * s + 0.2, z0 = 0.45, hb = Math.max(0.7, 1.2 * s), wy = Math.max(0.9, 1.0 * s);
      g.box(xb, 0, z0, 0.4, wy, hb, 'cab');
      g.box(xb, 0, z0 + hb, 0.46, wy + 0.06, 0.04, 'cab');
      hv = [-1, 0, 1].map(i => [xb, i * wy * 0.3, r2(z0 + hb * 0.7)]);
      hvCable = [-1, 0, 1].map(i => [xb, i * wy * 0.3, z0]);
      for (const t of hvCable) g.tube([[t[0], t[1], z0], [t[0], t[1], 0.3], [t[0] + 0.3, t[1], -0.6]], 0.025, 'cable');
    }
    for (const i of [-1, 0, 1, 2]) g.cyl(-0.5 * s, (i - 0.5) * 0.18, zc, 0.04, 0.22, 'porc');
    g.box(-0.95 * s, 0, 0.4 + 0.5 * s, 0.35, 0.8 * s, 0.7 * s, 'cab');
    g.tube([[-0.95 * s, 0, 0.4 + 0.5 * s], [-0.95 * s, 0, 0.3], [-0.95 * s - 0.3, 0, -0.6]], 0.03, 'cable');
    const term = { hv, lv: [[-0.95 * s, 0, 0.4 + 0.85 * s]] };
    if (hvCable) term.hvCable = hvCable;
    return { prims: g.p, term, foot: { x: 1.2 * s + 0.1, y: 1.0 * s } };
  },
});

export { txDefaults, oilGeom, bundDepth, lvCable, RAD_D };
