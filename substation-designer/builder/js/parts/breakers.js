/* Circuit breakers, live tank and dead tank, drawn as the makers' outline drawings show them
   (IEC 62271-100; Siemens Energy 3AP1/3AP2, Hitachi Energy LTB/HPL/PASS, GE Vernova GL/FK
   order of size): steel supports on plinths, the base of the insulation at the support height,
   spring operating mechanisms in cabinets about 1.2 to 1.5 m up where an operator can reach
   them (door on the access side, its swing marked in the plan), the SF6 density monitor on the
   housing, flat terminal palms, and corona shields where the field asks for them. */

import { Geo, insR, def, r2, legR, legW, pad, support, cabinet, PLINTH, SUPPORT, SUPSTYLE, SUPH, MAT, STATE } from './common.js';

/* ---- Shared pieces ---------------------------------------------------------------------- */
// A gas density monitor: a dial on a short stem, on the face pointing along dir (+1 or -1 in x).
function gdm(g, x, y, z, dir = -1) {
  g.cylAx([x, y, z], [x + dir * 0.08, y, z], 0.02, 'alu');
  g.cylAx([x + dir * 0.08, y, z], [x + dir * 0.13, y, z], 0.065, 'alu');
}
// A flat terminal pad (a four hole palm) at height z, from x0 outwards by dx, w wide.
function palm(g, x0, y, z, dx, w = 0.12) {
  g.box(x0 + dx / 2, y, z - 0.0125, Math.abs(dx), w, 0.025, 'alu');
}
// A horizontal flange disc (a ring of cast metal) round a vertical column at z.
function fl(g, x, y, z, r, h = 0.035) { g.cyl(x, y, z, r, h, 'alu'); }
// An earthing pad: a small bolted plate with a hole, on a frame or housing (drawn in 3D only).
function earthPad(g, x, y, z) { g.box(x, y, z, 0.05, 0.08, 0.1, 'alu').only3d = 1; }
// A horizontal or vertical operating rod (an interpole coupling, a drive link, a shaft).
function rod(g, p, q, r = 0.022) { g.cylAx(p, q, r, 'steel'); }
// The radius of a pole's own support column of height h.
const colR = (h, c) => Math.max(legR(h), 0.1 + 0.00028 * c.Um);
// Terminal palm width by rated current (IEC 62271-1 preferred values): bigger current, wider pad.
const palmW = Ir => Ir <= 1250 ? 0.1 : Ir <= 2500 ? 0.12 : 0.15;
/* A mechanism cabinet (w along x, d along y, from z up) with its door on the face looking along
   face = [fx, fy], a nameplate and a handle on the door, and the operator's door swing marked
   in the plan: a dashed square the open leaf sweeps, in front of the door. On the door, the
   position indicator (IEC 62271-1): red I when the breaker is closed, green O when open. A
   breaker looks the same either way, so this is how the 3D model shows its normal state (st);
   the plan and the sections mark an open one N.O. by its tag. */
function mechCab(g, x, y, z, w, d, h, face, st) {
  const [fx, fy] = face, dw = (fx ? d : w) * 0.88, t = 0.024;
  cabinet(g, x, y, z, w, d, h);
  const cx = x + fx * (w / 2 + t / 2), cy = y + fy * (d / 2 + t / 2);
  g.box(cx, cy, z + h * 0.07, fx ? t : dw, fx ? dw : t, h * 0.86, 'paint');   // door, same RAL 7035 grey as the cabinet
  const hx = x + fx * (w / 2 + t + 0.008), hy = y + fy * (d / 2 + t + 0.008);
  g.box(hx, hy, z + h * 0.45, fx ? 0.016 : 0.05, fx ? 0.05 : 0.016, 0.14, 'steel');
  g.box(hx, hy + (fx ? dw * 0.3 : 0), z + h * 0.8, fx ? 0.006 : 0.12, fx ? 0.12 : 0.006, 0.07, 'sign');
  if (st) g.box(hx + (fx ? 0 : dw * 0.25), hy - (fx ? dw * 0.25 : 0), z + h * 0.62, fx ? 0.008 : 0.11, fx ? 0.11 : 0.008, 0.11, st === 'open' ? 'indO' : 'indC').only3d = 1;
  // The door swing, from the cabinet face outwards by one door width
  const xa = fx ? x + fx * w / 2 : x - dw / 2, xb = fx ? x + fx * (w / 2 + dw) : x + dw / 2;
  const ya = fx ? y - dw / 2 : y + fy * d / 2, yb = fx ? y + dw / 2 : y + fy * (d / 2 + dw);
  const s = g.tube([[xa, ya, 0.02], [xb, ya, 0.02], [xb, yb, 0.02], [xa, yb, 0.02], [xa, ya, 0.02]], 0.006, 'sym');
  s.planOnly = 1; s.hid = 1;
}
// The plinth and steel base a cabinet stands on when it is not on a support column.
function cabBase(g, x, y, w, d, zc) {
  pad(g, x, y, Math.max(w, d) + 0.3, PLINTH);
  if (zc > PLINTH + 0.02) g.box(x, y, PLINTH, w - 0.08, d - 0.08, zc - PLINTH, 'steel');
}
/* The pole base housing (crank and drive): a casting under the column carrying the density
   monitor and its gas valve, earthing pads, with a base plate under it. */
function baseHousing(g, y, zf, hh, hw, hd) {
  g.box(0, y, zf, hw + 0.08, hd + 0.08, 0.03, 'steel');
  g.box(0, y, zf + 0.03, hw, hd, hh - 0.03, 'alu');
  g.box(0, y, zf + hh - 0.03, hw + 0.06, hd + 0.06, 0.03, 'alu');          // cover plate
  gdm(g, -hw / 2, y, zf + hh * 0.5, -1);
  g.box(-hw / 2 - 0.03, y + hd * 0.28, zf + hh * 0.5, 0.06, 0.07, 0.08, 'brass');   // gas fill valve
  g.cylAx([hw / 2, y - hd * 0.25, zf + hh * 0.5], [hw / 2 + 0.07, y - hd * 0.25, zf + hh * 0.5], 0.025, 'steel');   // drive shaft stub
  earthPad(g, hw / 2 + 0.02, y + hd * 0.4, zf + 0.05);
}

/* ---- Circuit breaker, live tank -----------------------------------------------------------
   Each pole: a base housing on the support (crank, SF6 density monitor), a support column
   insulator carrying the insulated drive rod, and the interrupter on top. I-type: one break in
   a chamber on the column, terminals at its top cap and at the current path between column and
   chamber. T-type (two breaks, from about 300 kV): a head on the column and a chamber out to
   either side, each with its grading capacitor hung under it, the terminals at their outer
   ends, corona shields from 300 kV. Up to 170 kV the three poles share one base frame at phase
   spacing; from 245 kV each pole stands on its own column with its spring mechanism cabinet
   bolted to it about 1.3 m up, door to the line side. */
const nb = P => P.variant === 'quad' ? 2 : 1;   // interrupter units in line on each side of a T head
const lt = {
  // the half width along the bay that the pole, its terminals and its cabinet need
  half(P, c) {
    const hw = P.support === 'individual' && P.supStyle === 'lattice' ? legW(P.supH) / 2 : colR(P.supH, c);
    if (P.variant === 'double' || P.variant === 'quad') return 0.38 + nb(P) * P.intH + (nb(P) - 1) * 0.14 + 0.28 + 0.25 + 0.25;
    return Math.max(0.55, hw + 0.6);
  },
};
def({
  type: 'cb', name: 'Circuit breaker (live tank)', short: 'Circuit breaker', group: 'switch', desig: 'Q0', role: 'series', kind: 'bay',
  params: [
    { k: 'variant', label: 'Pole', opts: [['single', 'I-type, one break'], ['double', 'T-type, two breaks'], ['quad', 'T-type, four breaks']], def: c => c.Um <= 245 ? 'single' : 'double', tip: 'Live tank SF6 poles: one interrupter on a column up to about 245 kV, two in a T above it from 300 kV, four (two units each side) for 550 kV and above.' },
    STATE('cb'),
    SUPH,
    { k: 'colH', label: 'Column insulator', unit: 'm', min: 0.3, max: 8, step: 0.05, def: (c, P) => r2(P.variant === 'quad' ? c.ins * 1.1 : P.variant === 'double' ? c.ins * 1.05 : c.ins) },
    { k: 'intH', label: 'Interrupter length', unit: 'm', min: 0.3, max: 6, step: 0.05, def: (c, P) => r2(P.variant === 'quad' ? c.ins * 0.36 : P.variant === 'double' ? c.ins * 0.62 : c.ins * 0.92) },
    { k: 'support', label: SUPPORT.label, opts: SUPPORT.opts, def: c => c.Um <= 170 ? 'common' : 'individual' },
    SUPSTYLE,
    { k: 'mech', label: 'Operating mechanism', opts: [['common', 'One for three poles'], ['pole', 'One per pole']], def: c => c.Um >= 245 ? 'pole' : 'common', tip: 'One spring mechanism linked to all three poles, or one per pole where the line has single pole auto reclosing.' },
    MAT,
    { k: 'Ir', label: 'Rated current', unit: 'A', min: 400, max: 6300, step: 50, def: c => c.Irf || 2000, tip: 'Normal current. IEC 62271-1 preferred values: 630, 800, 1000, 1250, 1600, 2000, 2500, 3150, 4000 A.' },
    { k: 'Isc', label: 'Short-circuit breaking current', unit: 'kA', min: 8, max: 100, step: 0.5, def: c => c.Ik || 40, tip: 'IEC 62271-100 preferred values: 16, 20, 25, 31.5, 40, 50, 63 kA.' },
  ],
  len: (P, c) => 2 * lt.half(P, c) + 0.1,
  build(P, ctx) {
    const g = new Geo(), c = ctx.c, z0 = P.supH, ri = insR(P.colH), term = [];
    const hh = r2(0.3 + 0.0006 * c.Um), zf = z0 - hh;          // the base housing under the column
    const hw = r2(0.45 + 0.0006 * c.Um), hd = r2(0.4 + 0.0004 * c.Um), pw = palmW(P.Ir);
    const indiv = P.support === 'individual';
    const cr = colR(zf, c), sup = support(g, ctx, P, [0], zf, null, cr), mid = ctx.ph[Math.floor(ctx.ph.length / 2)];
    // Half width of one support column across the bay, whichever way it is built
    const sw = indiv ? (P.supStyle === 'lattice' ? legW(zf) / 2 : cr) : cr;
    const cabs = [];
    ctx.ph.forEach((y, k) => {
      baseHousing(g, y, zf, hh, hw, hd);
      // Support column, in two parts at the higher voltages, flanged at every joint
      const z1 = z0, z2 = z1 + P.colH, fr = Math.min(ri.r * 0.95, ri.rc * 2.2) * 0.9;
      const parts = P.colH > 3 ? 2 : 1, hc = P.colH / parts, rh = insR(hc);
      for (let i = 0; i < parts; i++) {
        if (parts > 1) g.ins(0, y, z1 + i * hc, hc, rh.r * 1.1, rh.rc * 1.2, P.mat);
        else g.ins(0, y, z1, hc, ri.r * 0.92, ri.rc * 1.1, P.mat);
        fl(g, 0, y, z1 + i * hc, fr);
      }
      fl(g, 0, y, z2 - 0.035, fr);
      if (P.variant === 'double' || P.variant === 'quad') {
        const n = nb(P), hx = r2(0.5 + 0.0006 * c.Um), hz = r2(0.5 + 0.0004 * c.Um);
        g.box(0, y, z2, 0.5, 0.5, hz * 0.55, 'alu');                       // drive head on the column
        const zh = z2 + hz / 2, e = 0.38 + n * P.intH + (n - 1) * 0.14, rr = insR(P.intH * 1.4), Rc = rr.r * 1.15;
        g.cylAx([-hx / 2, y, zh], [hx / 2, y, zh], hz * 0.4, 'alu');        // the horizontal head casting
        const capR = 0.08 + 0.02 * P.intH, zc = zh - (Rc + capR + 0.12);
        const sr = c.Um >= 300 ? 0.18 + 0.0004 * c.Um : 0;                  // corona shield radius
        for (const s of [-1, 1]) {
          g.cylAx([s * hx / 2, y, zh], [s * 0.38, y, zh], 0.2, 'alu');
          g.cylAx([s * 0.36, y, zh], [s * 0.4, y, zh], Rc * 0.95, 'alu');   // chamber end flange
          // One interrupter unit, or two in line (four breaks a pole), each with its grading capacitor
          for (let i = 0; i < n; i++) {
            const xa = 0.4 + i * (P.intH + 0.14), xb = xa + P.intH;
            g.insAx([s * xa, y, zh], [s * xb, y, zh], Rc, rr.rc * 1.9, P.mat);
            g.cylAx([s * (xb - 0.02), y, zh], [s * (xb + 0.02), y, zh], Rc * 0.95, 'alu');
            if (i < n - 1) {
              g.cylAx([s * (xb + 0.02), y, zh], [s * (xb + 0.12), y, zh], 0.17, 'alu');
              if (sr) g.cylAx([s * (xb + 0.04), y, zh], [s * (xb + 0.1), y, zh], sr * 0.8, 'alu');   // shield at the joint
            }
            g.cylAx([s * (xa + 0.04), y, zh - Rc * 0.9], [s * (xa + 0.04), y, zc], 0.03, 'alu');
            g.cylAx([s * (xb - 0.06), y, zh - Rc * 0.9], [s * (xb - 0.06), y, zc], 0.03, 'alu');
            g.insAx([s * (xa + 0.06), y, zc], [s * (xb - 0.08), y, zc], capR, capR * 0.6, P.mat);
            g.cylAx([s * (xa + 0.04), y, zc], [s * (xa + 0.06), y, zc], capR * 0.9, 'alu');
            g.cylAx([s * (xb - 0.08), y, zc], [s * (xb - 0.06), y, zc], capR * 0.9, 'alu');
          }
          g.cylAx([s * e, y, zh], [s * (e + 0.28), y, zh], 0.17, 'alu');
          palm(g, s * (e + 0.28), y, zh, s * 0.25, pw + 0.02);
          if (sr) {
            g.cylAx([s * (e + 0.06), y, zh], [s * (e + 0.2), y, zh], sr, 'alu');     // outer corona shield
            if (c.Um >= 420) g.cylAx([s * 0.3, y, zh], [s * 0.4, y, zh], sr * 0.9, 'alu');   // and at the head
          }
        }
        term.push({ a: [-(e + 0.53), y, zh], b: [e + 0.53, y, zh] });
        ctx.live.push({ k, lowZ: Math.min(z2, zc - capR), insBase: z1, halfW: Math.max(0.3, Rc * 1.05, sr) });
      } else {
        // Current path (lower terminal) between column and chamber
        const rr = insR(P.intH), Rc = rr.r * 1.18, z3 = z2 + 0.3;
        g.cyl(0, y, z2, Math.max(0.19, Rc * 0.85), 0.3, 'alu');
        palm(g, 0.17, y, z2 + 0.15, 0.3, pw);
        fl(g, 0, y, z3 - 0.035, Rc * 0.9);
        g.ins(0, y, z3, P.intH, Rc, rr.rc * 1.8, P.mat);
        const z4 = z3 + P.intH;
        fl(g, 0, y, z4 - 0.035, Rc * 0.9);
        g.cyl(0, y, z4, 0.17, 0.2, 'alu', 0.15);
        g.cyl(0, y, z4 + 0.2, 0.1, 0.06, 'alu');
        palm(g, -0.17, y, z4 + 0.1, -0.3, pw);
        const ring = c.Um >= 220 ? 0.3 + 0.0002 * c.Um : 0;
        if (ring) g.ring(0, y, z4 + 0.04, ring, 0.035);
        term.push({ a: [-0.47, y, z4 + 0.1], b: [0.47, y, z2 + 0.15] });
        ctx.live.push({ k, lowZ: z2, insBase: z1, halfW: Math.max(0.2, Rc * 1.02, ring ? ring + 0.04 : 0) });
      }
      // A mechanism for each pole: bolted to the pole's own column, or under the common frame
      if (P.mech === 'pole') {
        if (indiv) cabs.push(y);
        else {
          const top = zf - sup.bd, h = Math.max(0.6, Math.min(1.2, top - 0.55)), zc = top - h;
          mechCab(g, 0, y, zc, 0.6, 0.55, h, [1, 0], P.state);
        }
      }
    });
    // Mechanism cabinets on individual columns: on the line side, middle at 1.3 m, with brackets
    const cabOn = (y) => {
      const w = 0.5, d = 0.6, h = 0.9, z = 1.3 - h / 2, x = sw + 0.04 + w / 2;
      mechCab(g, x, y, z, w, d, h, [1, 0], P.state);
      for (const zz of [z + 0.1, z + h - 0.18]) g.box(sw + 0.02, y, zz, 0.06, 0.4, 0.08, 'steel');
      earthPad(g, -sw - 0.02, y + sw * 0.5, 0.35);
      return x;
    };
    if (P.mech === 'pole' && indiv) for (const y of cabs) {
      const x = cabOn(y);
      rod(g, [x, y, 1.3 + 0.45], [x, y, zf + hh * 0.5 - 0.0], 0.025);
      rod(g, [0.15, y, zf + hh * 0.5], [x, y, zf + hh * 0.5], 0.025);
    }
    if (P.mech !== 'pole') {
      if (sup) {
        // Under the frame at the middle pole, linked through the pole beam
        const top = zf - sup.bd, h = Math.max(0.7, Math.min(1.3, top - 0.5)), zc = top - h;
        mechCab(g, 0, mid, zc, 0.7, 0.9, h, [1, 0], P.state);
        earthPad(g, sup.w / 2 + 0.02, sup.y0, 0.4);
      } else {
        // On the middle pole's column, with a coupling rod to the other poles' base housings
        const x = cabOn(mid), zr = zf + hh * 0.5;
        rod(g, [x, Math.min(...ctx.ph), zr], [x, Math.max(...ctx.ph), zr], 0.035);
        for (const y of ctx.ph) rod(g, [0.15, y, zr], [x, y, zr], 0.03);
        rod(g, [x, mid, 1.3 + 0.45], [x, mid, zr], 0.03);
      }
    }
    return { prims: g.p, term };
  },
});

/* ---- Circuit breaker, dead tank -------------------------------------------------------------
   Three earthed tanks (horizontal cylinders with dished ends, a manhole on top) on a common
   frame, each pole's two bushings rising in a V from its ends, the bushing current
   transformers in the housings at their feet, the poles linked under the tanks to one
   mechanism cabinet at the end of the frame, its door facing out along the frame. The bushing
   terminals are the live parts: their lowest point is the top of the porcelain. */
const dt = {
  Lt: c => 1.9 + 0.0045 * c.Um,
  rt: c => 0.3 + 0.0008 * c.Um,
  reach: (P, c) => {            // x from the tank centre to the outer end of a terminal palm
    const t = P.tilt * Math.PI / 180, Lc = 0.15 + 0.42 + 0.0012 * c.Um + 0.06 + P.bushL + 0.18;
    return dt.Lt(c) / 2 - 0.4 + Math.sin(t) * Lc + 0.24;
  },
};
def({
  type: 'cbdt', name: 'Circuit breaker (dead tank)', short: 'Dead tank breaker', group: 'switch', desig: 'Q0', role: 'series', kind: 'bay',
  params: [
    STATE('cbdt'),
    { k: 'tankZ', label: 'Tank axis height', unit: 'm', min: 1, max: 6, step: 0.05, def: c => r2(1.75 + 0.0018 * c.Um) },
    { k: 'bushL', label: 'Bushing length', unit: 'm', min: 0.5, max: 8, step: 0.05, def: c => r2(c.ins * 1.25) },
    { k: 'tilt', label: 'Bushing tilt', unit: '°', min: 0, max: 40, step: 1, def: () => 22 },
    MAT,
    { k: 'Ir', label: 'Rated current', unit: 'A', min: 400, max: 6300, step: 50, def: c => c.Irf || 2000, tip: 'Normal current. IEC 62271-1 preferred values: 630, 800, 1000, 1250, 1600, 2000, 2500, 3150, 4000 A.' },
    { k: 'Isc', label: 'Short-circuit breaking current', unit: 'kA', min: 8, max: 100, step: 0.5, def: c => c.Ik || 40, tip: 'IEC 62271-100 preferred values: 16, 20, 25, 31.5, 40, 50, 63 kA.' },
  ],
  len: (P, c) => 2 * dt.reach(P, c) + 0.2,
  build(P, ctx) {
    const g = new Geo(), c = ctx.c, Lt = dt.Lt(c), rt = dt.rt(c), zt = P.tankZ, term = [];
    const t = P.tilt * Math.PI / 180, ri = insR(P.bushL), pw = palmW(P.Ir);
    const y0 = Math.min(...ctx.ph) - 0.6, y1 = Math.max(...ctx.ph) + 0.6;
    const zb = Math.max(PLINTH + 0.4, zt - rt - 0.12);  // top of the frame beams the tanks sit on
    // Frame: four H-section legs on plinths, a beam across the poles at each tank end
    const xl = Lt / 2 - 0.3;
    for (const x of [-xl, xl]) {
      for (const y of [y0, y1]) {
        pad(g, x, y, 0.6, PLINTH);
        g.box(x, y, PLINTH, 0.36, 0.36, 0.025, 'steel');
        g.box(x, y, PLINTH + 0.025, 0.2, 0.2, zb - 0.25 - PLINTH - 0.025, 'steel');
      }
      g.box(x, (y0 + y1) / 2, zb - 0.25, 0.22, y1 - y0 + 0.3, 0.25, 'steel');
      // Diagonal bracing between the legs
      g.cylAx([x, y0 + 0.1, PLINTH + 0.3], [x, (y0 + y1) / 2, zb - 0.3], 0.03, 'steel');
      g.cylAx([x, y1 - 0.1, PLINTH + 0.3], [x, (y0 + y1) / 2, zb - 0.3], 0.03, 'steel');
      earthPad(g, x, y0 - 0.12, 0.45);
    }
    // Interpole linkage housing under the tanks, into the mechanism cabinet
    g.cylAx([0, y0 + 0.2, zb - 0.05], [0, y1 + 0.3, zb - 0.05], 0.07, 'tank');
    ctx.ph.forEach((y, k) => {
      for (const x of [-xl, xl]) if (zt - zb - rt * 0.6 > 0.02) g.box(x, y, zb, 0.25, 0.5, zt - zb - rt * 0.6, 'steel');
      g.cylAx([-Lt / 2, y, zt], [Lt / 2, y, zt], rt, 'tank');
      for (const s of [-1, 1]) {
        g.cylAx([s * (Lt / 2 - 0.04), y, zt], [s * (Lt / 2 + 0.05), y, zt], rt + 0.05, 'tank');      // end flange
        g.cylAx([s * (Lt / 2 + 0.05), y, zt], [s * (Lt / 2 + 0.16), y, zt], rt, 'tank', rt * 0.6);  // dished end
      }
      g.cyl(0, y, zt + rt - 0.03, 0.2, 0.08, 'tank');          // manhole cover
      g.cylAx([0, y, zb - 0.05], [0, y, zt - rt + 0.05], 0.1, 'tank');
      gdm(g, 0.25, y, zt - rt * 0.55, 1);
      g.box(0.25, y - rt - 0.02, zt - 0.1, 0.1, 0.03, 0.14, 'sign').only3d = 1;   // nameplate on the tank
      const ends = [];
      for (const s of [-1, 1]) {
        const b = [s * (Lt / 2 - 0.4), y, zt + rt * 0.8], d = [s * Math.sin(t), 0, Math.cos(t)];
        const at = (p, L) => [p[0] + d[0] * L, y, p[2] + d[2] * L];
        const Rct = 0.26 + 0.0005 * c.Um, Lct = 0.42 + 0.0012 * c.Um;
        const p0 = at(b, 0.15);
        g.cylAx(b, p0, 0.22, 'tank');                       // turret
        const p1 = at(p0, Lct);
        g.cylAx(p0, p1, Rct, 'tank');                        // bushing CT housing
        const pb = at(p1, 0.06);
        g.cylAx(p1, pb, Rct * 0.75, 'tank');                 // bushing flange
        const p2 = at(pb, P.bushL);
        g.insAx(pb, p2, ri.r * 1.05, ri.rc * 1.6, P.mat);
        const p3 = at(p2, 0.18);
        g.cylAx(p2, p3, 0.12, 'alu');
        if (c.Um >= 245) g.ring(p2[0], y, p2[2] - 0.05, 0.2 + 0.0004 * c.Um, 0.035);
        palm(g, p3[0], y, p3[2], s * 0.24, pw);
        ends.push([p3[0] + s * 0.12, y, p3[2]]);
        if (s < 0) ctx.live.push({ k, lowZ: p2[2], insBase: pb[2], halfW: Math.max(ri.r * 1.1, c.Um >= 245 ? 0.2 + 0.0004 * c.Um + 0.04 : 0) });
      }
      term.push({ a: ends[0], b: ends[1] });
    });
    // The mechanism cabinet at the end of the frame on its own base, its middle about 1.2 to 1.5 m up
    const top = Math.max(1.7, zb + 0.15), zc = 0.3, hc = top - zc, yc = y1 + 0.55;
    cabBase(g, 0, yc, 1.0, 0.7, zc);
    mechCab(g, 0, yc, zc, 1.0, 0.7, hc, [0, 1], P.state);
    return { prims: g.p, term };
  },
});
