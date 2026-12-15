/* Circuit breakers, live tank and dead tank, drawn as the makers' outline drawings show them
   (IEC 62271-100; Siemens Energy 3AP1/3AP2, Hitachi Energy LTB/HPL/PASS, GE Vernova GL/FK
   order of size): steel supports on plinths, the base of the insulation at the support height,
   spring operating mechanisms in cabinets about 1.2 to 1.5 m up where an operator can reach
   them (door on the access side, its swing marked in the plan), the SF6 density monitor on the
   housing, flat terminal palms, and corona shields where the field asks for them.

   Pole sizes come from the makers' tables, not from the yard's station post height: a breaker's
   column and interrupter are its own (ABB LTB D1/B and E1: column 1.22 m and interrupter 1.164 m
   at 145 kV, 1.955 m and 1.914 m at 245 kV). Below 52 kV an outdoor breaker is a vacuum breaker,
   three poles on one steel frame with the spring mechanism in the base cabinet (ABB OVB-VBF). */

import { Geo, insR, def, r2, interp, clearanceN, legR, legW, pad, support, cabinet, PLINTH, SUPPORT, SUPSTYLE, SUPH, MAT, STATE } from './common.js';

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
/* The pole base housing (crank and drive): a casting under the column carrying the density
   monitor and its gas valve, earthing pads, with a base plate under it. */
function baseHousing(g, y, zf, hh, hw, hd, monitor = true) {
  g.box(0, y, zf, hw + 0.08, hd + 0.08, 0.03, 'steel');
  g.box(0, y, zf + 0.03, hw, hd, hh - 0.03, 'alu');
  g.box(0, y, zf + hh - 0.03, hw + 0.06, hd + 0.06, 0.03, 'alu');          // cover plate
  if (monitor) {
    gdm(g, -hw / 2, y, zf + hh * 0.5, -1);
    g.box(-hw / 2 - 0.03, y + hd * 0.28, zf + hh * 0.5, 0.06, 0.07, 0.08, 'brass');   // gas fill valve
  }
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
const tee = P => P.variant === 'double' || P.variant === 'quad';
/* Single break pole by Um: support column and interrupter lengths (m), from the makers' tables
   (ABB LTB 72.5D1/B, 145D1/B, 170D1/B, 245E1; Siemens 3AP1 to 300 kV). The interrupter is set by
   the breaking duty and the chamber the maker shares across ratings, so it is longer than the
   column at 72.5 kV and shorter at 245 kV. */
const LT1 = [[36, 0.45, 0.45], [72.5, 0.67, 1.164], [145, 1.22, 1.164], [170, 1.45, 1.475], [245, 1.955, 1.914], [300, 2.3, 2.15], [550, 3.5, 2.6]];
/* A vacuum pole (36 kV): a porcelain housing round the vacuum interrupter on a short support
   insulator, the three poles close together on one steel angle frame (ABB OVB-VBF: about
   0.9 m across). Its pole spacing is the breaker's own. */
const VAC_PP = 0.6;
const lt = {
  // the half width along the bay that the pole, its terminals and its cabinet need
  half(P, c) {
    const hw = P.support === 'individual' && P.supStyle === 'lattice' ? legW(P.supH) / 2 : colR(P.supH, c);
    if (tee(P)) return 0.38 + nb(P) * P.intH + (nb(P) - 1) * 0.14 + 0.28 + 0.25 + 0.25;
    if (P.variant === 'vac') return 0.55;
    return Math.max(0.55, hw + 0.6);
  },
};
def({
  type: 'cb', name: 'Circuit breaker (live tank)', short: 'Circuit breaker', group: 'switch', desig: 'Q0', role: 'series', kind: 'bay',
  params: [
    { k: 'variant', label: 'Pole', opts: [['single', 'I-type, one break'], ['double', 'T-type, two breaks'], ['quad', 'T-type, four breaks'], ['vac', 'Vacuum, three poles on one frame']], def: c => c.Um <= 52 ? 'vac' : c.Um <= 300 ? 'single' : 'double', tip: 'Live tank SF6 poles: one interrupter on a column up to 300 kV (Siemens 3AP1, ABB LTB E1), two in a T from 362 to 550 kV (3AP2, LTB E2, GE GL 317), four for 800 kV. Below 52 kV the outdoor breaker is a vacuum breaker.' },
    STATE('cb'),
    SUPH,
    { k: 'colH', label: 'Column insulator', unit: 'm', min: 0.3, max: 8, step: 0.05, def: (c, P) => r2(P.variant === 'quad' ? c.ins * 1.1 : P.variant === 'double' ? c.ins * 1.05 : P.variant === 'vac' ? 0.4 : interp(LT1, c.Um)[0]), tip: 'The pole\'s own support column, from the maker\'s table: not the station post insulator.' },
    { k: 'intH', label: 'Interrupter length', unit: 'm', min: 0.3, max: 6, step: 0.05, def: (c, P) => r2(P.variant === 'quad' ? c.ins * 0.36 : P.variant === 'double' ? c.ins * 0.62 : P.variant === 'vac' ? 0.5 : interp(LT1, c.Um)[1]), tip: 'Set by the breaking duty and the chamber the maker uses, so it does not follow the voltage in step.' },
    { k: 'support', label: SUPPORT.label, opts: SUPPORT.opts, def: (c, P) => P.variant === 'vac' || (c.Um <= 170 && (c.p || 0) <= 2.5) ? 'common' : 'individual', tip: 'A common pole beam on two columns is built for a phase spacing up to about 2.5 m (ABB LTB D1/B: 1.05 to 2.5 m). Wider yard spacing takes one support per pole.' },
    SUPSTYLE,
    { k: 'mech', label: 'Operating mechanism', opts: [['common', 'One for three poles'], ['pole', 'One per pole']], def: (c, P) => tee(P) || c.Um >= 245 ? 'pole' : 'common', tip: 'One spring mechanism linked to all three poles, or one per pole where the line has single pole auto reclosing. A two- or four-chamber pole is always operated pole by pole.' },
    { k: 'gcap', label: 'Grading capacitors', opts: [['yes', 'Fitted'], ['no', 'None']], def: () => 'yes', when: P => tee(P), tip: 'Across the chambers of a two- or four-break pole, where the specification asks for them. Many 420 and 550 kV poles have none.' },
    MAT,
    { k: 'Ir', label: 'Rated current', unit: 'A', min: 400, max: 6300, step: 50, def: c => c.Irf || 2000, tip: 'Normal current. IEC 62271-1 preferred values: 630, 800, 1000, 1250, 1600, 2000, 2500, 3150, 4000 A.' },
    { k: 'Isc', label: 'Short-circuit breaking current', unit: 'kA', min: 8, max: 100, step: 0.5, def: c => c.Ik || 40, tip: 'IEC 62271-100 preferred values: 16, 20, 25, 31.5, 40, 50, 63 kA.' },
  ],
  len: (P, c) => 2 * lt.half(P, c) + 0.1,
  build(P, ctx) {
    if (P.variant === 'vac') return vacuum(P, ctx);
    const g = new Geo(), c = ctx.c, z0 = P.supH, ri = insR(P.colH), term = [];
    const hh = r2(0.3 + 0.0006 * c.Um), zf = z0 - hh;          // the base housing under the column
    const hw = r2(0.45 + 0.0006 * c.Um), hd = r2(0.4 + 0.0004 * c.Um), pw = palmW(P.Ir);
    const indiv = P.support === 'individual';
    // A two- or four-chamber pole is operated pole by pole: no maker links them to one mechanism
    const mech = tee(P) ? 'pole' : P.mech;
    const cr = colR(zf, c), sup = support(g, ctx, P, [0], zf, null, cr), mid = ctx.ph[Math.floor(ctx.ph.length / 2)];
    // Half width of one support column across the bay, whichever way it is built
    const sw = indiv ? (P.supStyle === 'lattice' ? legW(zf) / 2 : cr) : cr;
    const cabs = [];
    ctx.ph.forEach((y, k) => {
      // One density monitor for all three poles of a three-pole operated breaker (LTB D1/B
      // standard), on the middle pole; one per pole where each pole has its own mechanism
      baseHousing(g, y, zf, hh, hw, hd, mech === 'pole' || y === mid);
      // Support column, in two parts at the higher voltages, flanged at every joint
      const z1 = z0, z2 = z1 + P.colH, fr = Math.min(ri.r * 0.95, ri.rc * 2.2) * 0.9;
      const parts = P.colH > 3 ? 2 : 1, hc = P.colH / parts, rh = insR(hc);
      for (let i = 0; i < parts; i++) {
        if (parts > 1) g.ins(0, y, z1 + i * hc, hc, rh.r * 1.1, rh.rc * 1.2, P.mat);
        else g.ins(0, y, z1, hc, ri.r * 0.92, ri.rc * 1.1, P.mat);
        fl(g, 0, y, z1 + i * hc, fr);
      }
      fl(g, 0, y, z2 - 0.035, fr);
      if (tee(P)) {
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
            if (P.gcap !== 'no') {
              g.cylAx([s * (xa + 0.04), y, zh - Rc * 0.9], [s * (xa + 0.04), y, zc], 0.03, 'alu');
              g.cylAx([s * (xb - 0.06), y, zh - Rc * 0.9], [s * (xb - 0.06), y, zc], 0.03, 'alu');
              g.insAx([s * (xa + 0.06), y, zc], [s * (xb - 0.08), y, zc], capR, capR * 0.6, P.mat);
              g.cylAx([s * (xa + 0.04), y, zc], [s * (xa + 0.06), y, zc], capR * 0.9, 'alu');
              g.cylAx([s * (xb - 0.08), y, zc], [s * (xb - 0.06), y, zc], capR * 0.9, 'alu');
            }
          }
          g.cylAx([s * e, y, zh], [s * (e + 0.28), y, zh], 0.17, 'alu');
          palm(g, s * (e + 0.28), y, zh, s * 0.25, pw + 0.02);
          if (sr) {
            g.cylAx([s * (e + 0.06), y, zh], [s * (e + 0.2), y, zh], sr, 'alu');     // outer corona shield
            if (c.Um >= 420) g.cylAx([s * 0.3, y, zh], [s * 0.4, y, zh], sr * 0.9, 'alu');   // and at the head
          }
        }
        term.push({ a: [-(e + 0.53), y, zh], b: [e + 0.53, y, zh] });
        ctx.live.push({ k, lowZ: P.gcap !== 'no' ? Math.min(z2, zc - capR) : z2, insBase: z1, halfW: Math.max(0.3, Rc * 1.05, sr) });
      } else {
        // The lower terminal is a flange casting at the joint of column and chamber (on the LTB
        // D1/B the lower terminal height is the stand plus the column), its palm bolted to it
        const rr = insR(P.intH), Rc = rr.r * 1.18, z3 = z2 + 0.06;
        g.cyl(0, y, z2, Math.max(0.16, Rc * 0.95), 0.06, 'alu');
        palm(g, 0.17, y, z2 + 0.03, 0.3, pw);
        g.ins(0, y, z3, P.intH, Rc, rr.rc * 1.8, P.mat);
        const z4 = z3 + P.intH;
        fl(g, 0, y, z4 - 0.035, Rc * 0.9);
        g.cyl(0, y, z4, 0.17, 0.14, 'alu', 0.15);
        g.cyl(0, y, z4 + 0.14, 0.1, 0.06, 'alu');
        palm(g, -0.17, y, z4 + 0.08, -0.3, pw);
        // Corona rings belong on the EHV multi-chamber poles: a single break pole has none up to 300 kV
        const ring = c.Um >= 362 ? 0.3 + 0.0002 * c.Um : 0;
        if (ring) g.ring(0, y, z4 + 0.04, ring, 0.035);
        term.push({ a: [-0.47, y, z4 + 0.08], b: [0.47, y, z2 + 0.03] });
        ctx.live.push({ k, lowZ: z2, insBase: z1, halfW: Math.max(0.2, Rc * 1.02, ring ? ring + 0.04 : 0) });
      }
      // A mechanism for each pole: bolted to the pole's own column, or under the common frame
      if (mech === 'pole') {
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
    if (mech === 'pole' && indiv) for (const y of cabs) {
      const x = cabOn(y);
      rod(g, [x, y, 1.3 + 0.45], [x, y, zf + hh * 0.5 - 0.0], 0.025);
      rod(g, [0.15, y, zf + hh * 0.5], [x, y, zf + hh * 0.5], 0.025);
    }
    if (mech !== 'pole') {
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

/* The vacuum breaker: three poles across the bay at the breaker's own spacing on one steel
   frame, the spring mechanism in the cabinet under it linked to all three. Each pole is a short
   support insulator and, on it, the porcelain housing of the vacuum interrupter, the lower
   terminal at the joint and the upper one on the top cap. */
function vacuum(P, ctx) {
  const g = new Geo(), c = ctx.c, z0 = P.supH, term = [], pw = palmW(P.Ir);
  const Npp = clearanceN(c.Um, c.LI, c.SI).pp / 1000, pp = r2(Math.max(VAC_PP, Npp + 0.3));
  const ph = ctx.ph.map(y => Math.sign(y) * pp), mid = 0;
  // The frame: four steel angle legs on one plinth, braced, with the pole plate across their tops
  const ya = pp + 0.2, xa = 0.3, zt = z0 - 0.05;
  pad(g, 0, 0, Math.max(0.9, 2 * xa + 0.5), PLINTH);
  g.box(0, 0, PLINTH, 2 * xa + 0.3, 2 * ya + 0.3, 0.02, 'steel');
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) g.box(sx * xa, sy * ya, PLINTH + 0.02, 0.07, 0.07, zt - PLINTH - 0.02, 'steel');
  for (const sx of [-1, 1]) {
    g.cylAx([sx * xa, -ya, PLINTH + 0.3], [sx * xa, ya, zt - 0.3], 0.015, 'steel');
    g.cylAx([sx * xa, ya, PLINTH + 0.3], [sx * xa, -ya, zt - 0.3], 0.015, 'steel');
  }
  g.box(0, 0, zt, 2 * xa + 0.1, 2 * ya + 0.1, 0.05, 'steel');                    // the pole plate across the frame
  const ri = insR(P.colH), rv = insR(P.intH);
  ph.forEach((y, k) => {
    g.ins(0, y, z0, P.colH, ri.r * 0.9, ri.rc * 1.1, P.mat);
    const z2 = z0 + P.colH;
    g.cyl(0, y, z2, Math.max(0.12, rv.rc * 1.9), 0.08, 'alu');                    // lower terminal casting
    palm(g, 0.12, y, z2 + 0.04, 0.22, pw);
    g.ins(0, y, z2 + 0.08, P.intH, rv.r * 1.05, rv.rc * 1.9, P.mat);
    const z4 = z2 + 0.08 + P.intH;
    g.cyl(0, y, z4, 0.12, 0.1, 'alu', 0.1);
    palm(g, -0.12, y, z4 + 0.05, -0.22, pw);
    term.push({ a: [-0.34, y, z4 + 0.05], b: [0.34, y, z2 + 0.04] });
    ctx.live.push({ k, lowZ: z2, insBase: z0, halfW: Math.max(0.12, rv.r * 1.05) });
  });
  // The mechanism cabinet in the base of the frame, its door to the access side, a drive rod up to the poles
  const h = Math.max(0.7, Math.min(1.0, zt - 1.2)), zc = Math.max(0.8, zt - 0.25 - h);
  mechCab(g, 0, mid, zc, 2 * xa - 0.08, Math.min(0.9, 2 * ya - 0.1), h, [1, 0], P.state);
  rod(g, [0, 0, zc + h], [0, 0, zt], 0.025);
  rod(g, [0, -pp, zt - 0.08], [0, pp, zt - 0.08], 0.022);
  earthPad(g, xa + 0.04, -ya, 0.4);
  return { prims: g.p, term };
}

/* ---- Circuit breaker, dead tank -------------------------------------------------------------
   Three earthed tanks (horizontal cylinders with dished ends, a manhole on top), each pole's two
   bushings rising in a V from its ends, the bushing current transformers in the housings at
   their feet. Up to 245 kV the three tanks sit close together on one common frame, at the
   breaker's own pole spacing (the tanks are earthed, so only the bushing tops need the phase
   to phase clearance: Siemens SPS2 0.95 m at 72.5 kV), linked under the tanks to one spring
   mechanism in a cabinet carried on the frame end (gang operation). The outer poles' bushings
   lean out across the phases to keep their terminals apart (GE DT1-145g: centre pole upright,
   side poles inclined). Above 245 kV each pole stands on its own frame at the yard's phase
   spacing with its own mechanism (independent pole operation). The bushing terminals are the
   live parts: their lowest point is the top of the porcelain. */
/* Bushing length (m) by Um, from the makers' external strike distances (SPS2: 0.58 to 0.90 m
   at 72.5 kV, 1.17 to 1.35 m at 123 to 170 kV, 2.62 m at 362 kV) and the porcelain over it. */
const DT_BUSH = [[36, 0.55], [72.5, 0.75], [145, 1.4], [170, 1.55], [245, 2.0], [362, 2.85], [420, 3.2], [550, 4.0]];
// Pole spacing on a common frame (m), by Um (SPS2 37.4 in at 72.5 kV; 53 to 71 in at 123 to 170 kV; 85 in at 245 kV)
const DT_PP = [[36, 0.8], [72.5, 0.95], [145, 1.6], [170, 1.8], [245, 2.15]];
const dt = {
  Lt: c => 1.9 + 0.0045 * c.Um,
  rt: c => 0.3 + 0.0008 * c.Um,
  Lc: (P, c) => 0.15 + 0.42 + 0.0012 * c.Um + 0.06 + P.bushL + 0.18,   // tank to the tip of a terminal along the bushing
  reach: (P, c) => {            // x from the tank centre to the outer end of a terminal palm
    const t = P.tilt * Math.PI / 180;
    return dt.Lt(c) / 2 - 0.4 + Math.sin(t) * dt.Lc(P, c) + 0.24;
  },
};
def({
  type: 'cbdt', name: 'Circuit breaker (dead tank)', short: 'Dead tank breaker', group: 'switch', desig: 'Q0', role: 'series', kind: 'bay',
  params: [
    STATE('cbdt'),
    { k: 'frame', label: 'Poles', opts: [['common', 'Common frame, one mechanism'], ['pole', 'A frame and a mechanism per pole']], def: c => c.Um <= 245 ? 'common' : 'pole', tip: 'Gang operated on one frame up to 245 kV; above it each pole stands on its own frame with its own mechanism (independent pole operation, GE DT, Siemens SPS2 362 kV).' },
    { k: 'pp', label: 'Pole spacing', unit: 'm', min: 0.5, max: 6, step: 0.05, def: c => r2(interp(DT_PP, c.Um)[0]), when: P => P.frame !== 'pole', tip: 'Centre to centre of the tanks on the common frame: the breaker\'s own, closer than the yard\'s phase spacing.' },
    { k: 'tankZ', label: 'Tank axis height', unit: 'm', min: 1, max: 6, step: 0.05, def: c => r2(1.75 + 0.0018 * c.Um) },
    { k: 'bushL', label: 'Bushing length', unit: 'm', min: 0.5, max: 8, step: 0.05, def: c => r2(interp(DT_BUSH, c.Um)[0]), tip: 'From the maker\'s outline: a little over the external strike distance to ground.' },
    { k: 'tilt', label: 'Bushing tilt', unit: '°', min: 0, max: 40, step: 1, def: () => 22, tip: 'How far each pole\'s two bushings lean apart along the pole, in a V.' },
    { k: 'lean', label: 'Outer pole lean', unit: '°', min: 0, max: 35, step: 1, def: (c, P) => {
      if (P.frame === 'pole') return 0;
      const s = ((c.p || P.pp) - P.pp) / dt.Lc(P, c);
      return s <= 0 ? 0 : Math.round(Math.min(30, Math.asin(Math.min(0.5, s)) * 180 / Math.PI));
    }, when: P => P.frame !== 'pole', tip: 'How far the outer poles\' bushings lean out across the phases, so their terminals keep the phase to phase clearance on a compact frame.' },
    MAT,
    { k: 'Ir', label: 'Rated current', unit: 'A', min: 400, max: 6300, step: 50, def: c => c.Irf || 2000, tip: 'Normal current. IEC 62271-1 preferred values: 630, 800, 1000, 1250, 1600, 2000, 2500, 3150, 4000 A.' },
    { k: 'Isc', label: 'Short-circuit breaking current', unit: 'kA', min: 8, max: 100, step: 0.5, def: c => c.Ik || 40, tip: 'IEC 62271-100 preferred values: 16, 20, 25, 31.5, 40, 50, 63 kA.' },
  ],
  len: (P, c) => 2 * dt.reach(P, c) + 0.2,
  build(P, ctx) {
    const g = new Geo(), c = ctx.c, Lt = dt.Lt(c), rt = dt.rt(c), zt = P.tankZ, term = [];
    const t = P.tilt * Math.PI / 180, ri = insR(P.bushL), pw = palmW(P.Ir);
    const perPole = P.frame === 'pole';
    // Where the tanks stand: the yard's phases for separate poles, else the breaker's own spacing
    const ph = perPole ? ctx.ph.slice() : ctx.ph.map(y => Math.sign(y) * P.pp);
    const lean = perPole ? 0 : (P.lean || 0) * Math.PI / 180;
    const zb = Math.max(PLINTH + 0.4, zt - rt - 0.12);  // top of the frame beams the tanks sit on
    const xl = Lt / 2 - 0.3;
    /* A frame from ya to yb: four H-section legs on plinths, a beam across at each tank end,
       diagonal bracing; a cabinet bracket on the frame end at yc carries the mechanism. */
    const frame = (ya, yb) => {
      for (const x of [-xl, xl]) {
        for (const y of [ya, yb]) {
          pad(g, x, y, 0.6, PLINTH);
          g.box(x, y, PLINTH, 0.36, 0.36, 0.025, 'steel');
          g.box(x, y, PLINTH + 0.025, 0.2, 0.2, zb - 0.25 - PLINTH - 0.025, 'steel');
        }
        g.box(x, (ya + yb) / 2, zb - 0.25, 0.22, yb - ya + 0.3, 0.25, 'steel');
        g.cylAx([x, ya + 0.1, PLINTH + 0.3], [x, (ya + yb) / 2, zb - 0.3], 0.03, 'steel');
        g.cylAx([x, yb - 0.1, PLINTH + 0.3], [x, (ya + yb) / 2, zb - 0.3], 0.03, 'steel');
        earthPad(g, x, ya - 0.12, 0.45);
      }
    };
    /* The mechanism cabinet carried on the frame end past yb (the frame supports it: Mitsubishi
       SFMT, GE DT1-145g), its middle about 1.3 m up, on two brackets off the end legs. */
    const mechOnFrame = (yb, dir) => {
      const d = 0.7, w = 1.0, zc = 0.6, hc = Math.max(1.1, Math.min(1.5, zb - 0.1 - zc)), yc = yb + dir * (0.1 + d / 2 + 0.05);
      for (const x of [-w / 2 + 0.1, w / 2 - 0.1]) {
        g.box(x, yb + dir * 0.18, zc - 0.1, 0.08, 0.36, 0.1, 'steel');
        g.box(x, yb + dir * 0.18, zc + hc - 0.3, 0.08, 0.36, 0.08, 'steel');
      }
      g.box(0, yb + dir * 0.1, zc - 0.1, w, 0.1, 0.1, 'steel');
      mechCab(g, 0, yc, zc, w, d, hc, [0, dir], P.state);
      return yc;
    };
    if (perPole) {
      for (const y of ph) {
        frame(y - 0.6, y + 0.6);
        g.cylAx([0, y, zb - 0.05], [0, y + 0.75, zb - 0.05], 0.07, 'tank');
        mechOnFrame(y + 0.6, 1);
      }
    } else {
      const y0 = Math.min(...ph) - 0.6, y1 = Math.max(...ph) + 0.6;
      frame(y0, y1);
      // Interpole linkage housing under the tanks, into the mechanism cabinet
      g.cylAx([0, y0 + 0.2, zb - 0.05], [0, y1 + 0.3, zb - 0.05], 0.07, 'tank');
      mechOnFrame(y1, 1);
    }
    ph.forEach((y, k) => {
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
      const ends = [], sy = Math.sign(y), cl = Math.cos(lean);
      for (const s of [-1, 1]) {
        // Along the pole by the V tilt, and for an outer pole out across the phases by its lean
        const b = [s * (Lt / 2 - 0.4), y, zt + rt * 0.8], d = [s * Math.sin(t) * cl, sy * Math.sin(lean), Math.cos(t) * cl];
        const at = (p, L) => [p[0] + d[0] * L, p[1] + d[1] * L, p[2] + d[2] * L];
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
        if (c.Um >= 245) g.ring(p2[0], p2[1], p2[2] - 0.05, 0.2 + 0.0004 * c.Um, 0.035);
        palm(g, p3[0], p3[1], p3[2], s * 0.24, pw);
        ends.push([p3[0] + s * 0.12, p3[1], p3[2]]);
        if (s < 0) ctx.live.push({ k, lowZ: p2[2], insBase: pb[2], halfW: Math.max(ri.r * 1.1, c.Um >= 245 ? 0.2 + 0.0004 * c.Um + 0.04 : 0) });
      }
      term.push({ a: ends[0], b: ends[1] });
    });
    return { prims: g.p, term };
  },
});
