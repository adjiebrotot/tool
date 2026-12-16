/* Circuit breaker (live tank) (cb): one component of the library, in a file of its own (library.js gathers them).
   What it shares with the other circuit breakers is in breakers.js. */

import { boltCircle, stays } from './detail.js';
import { def, STATE, SUPH, r2, interp, SUPPORT, SUPSTYLE, MAT, Geo, insR, support, legW } from './common.js';
import { LT1, tee, lt, vacuum, palmW, colR, baseHousing, fl, nb, palm, mechCab, earthPad, rod } from './breakers.js';

def({
  type: 'cb', name: 'Circuit breaker (live tank)', short: 'Circuit breaker', group: 'switch', desig: 'Q0', role: 'series', kind: 'bay',
  params: [
    { k: 'variant', label: 'Pole', opts: [['single', 'I-type, one break'], ['double', 'T-type, two breaks'], ['quad', 'T-type, four breaks'], ['vac', 'Vacuum, three poles on one frame']], def: c => c.Um <= 52 ? 'vac' : c.Um <= 300 ? 'single' : 'double', tip: '', tipOpts: {
      single: 'one SF6 interrupter on a column, up to 300 kV (Siemens 3AP1, ABB LTB E1).',
      double: 'two SF6 interrupters in a T, 362 to 550 kV (Siemens 3AP2, ABB LTB E2, GE GL 317).',
      quad: 'four SF6 interrupters in a T, for 800 kV.',
      vac: 'the outdoor breaker below 52 kV.' } },
    STATE('cb'),
    SUPH,
    { k: 'colH', label: 'Column insulator', unit: 'm', min: 0.3, max: 8, step: 0.05, def: (c, P) => r2(P.variant === 'quad' ? c.ins * 1.1 : P.variant === 'double' ? c.ins * 1.05 : P.variant === 'vac' ? 0.4 : interp(LT1, c.Um)[0]), tip: 'The pole\'s own support column, from the maker\'s table: not the station post insulator.' },
    { k: 'intH', label: 'Interrupter length', unit: 'm', min: 0.3, max: 6, step: 0.05, def: (c, P) => r2(P.variant === 'quad' ? c.ins * 0.36 : P.variant === 'double' ? c.ins * 0.62 : P.variant === 'vac' ? 0.5 : interp(LT1, c.Um)[1]), tip: 'Set by the breaking duty and the chamber the maker uses, so it does not follow the voltage in step.' },
    { k: 'support', label: SUPPORT.label, opts: SUPPORT.opts, def: (c, P) => P.variant === 'vac' || (c.Um <= 170 && (c.p || 0) <= 2.5) ? 'common' : 'individual', tip: 'A common pole beam on two columns suits a phase spacing up to about 2.5 m (ABB LTB D1/B). Wider spacing takes one support per pole.' },
    SUPSTYLE,
    { k: 'mech', label: 'Operating mechanism', opts: [['common', 'One for three poles'], ['pole', 'One per pole']], def: (c, P) => tee(P) || c.Um >= 245 ? 'pole' : 'common', tip: 'One per pole where the line has single pole auto reclosing. A two- or four-chamber pole always has one per pole.' },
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
            boltCircle(g, [s * (xb - 0.02), y, zh], Rc * 0.83, 8, [-s, 0, 0]);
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
        boltCircle(g, [0, y, z4 + 0.14], 0.128);
        if (ring) stays(g, 0, y, z4 + 0.12, z4 + 0.04, ring);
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
