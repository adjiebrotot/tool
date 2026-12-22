/* Circuit breaker (live tank) (cb): one component of the library, in a file of its own (library.js gathers them).
   What it shares with the other circuit breakers is in breakers.js. */

import { Detail, boltCircle, stays } from './detail.js';
import { def, STATE, SUPH, r2, interp, SUPPORT, SUPSTYLE, MAT, Geo, insR, support, legW } from './common.js';
import { LT1, tee, lt, vacuum, palmW, colR, baseHousing, fl, nb, palm, mechCab, earthPad, rod } from './breakers.js';

/* A corona shield round a horizontal axis at x0 to x1 (x1 the outer end): a spun aluminium pot,
   its rim rolled round towards the chamber and its face domed outwards, as the makers' shields
   are (a flat disc would itself be a point of high stress). */
function shield(g, x0, x1, y, z, R) {
  const L = x1 - x0, at = f => [x0 + L * f, y, z];
  g.cylAx(at(0), at(0.3), R * 0.72, 'alu', R);
  g.cylAx(at(0.3), at(0.62), R, 'alu');
  g.cylAx(at(0.62), at(1), R, 'alu', R * 0.6);
}
/* SF6 piping (stainless tube, about 12 mm) along a list of points, with a clamp at every bend
   and every 0.8 m between them, hung from what carries it (hang metres above). Kept off the arrangement drawings like the other small fittings. */
function gasPipe(g, pts, hang = 0, r = 0.007) {
  const d = new Detail(g);
  d.tube(pts, r, 'alu');
  for (let i = 0; i + 1 < pts.length; i++) {
    const a = pts[i], b = pts[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), n = Math.floor(L / 0.8);
    for (let j = 0; j <= n; j++) {
      const f = n ? j / n : 0, p = a.map((v, k) => v + (b[k] - v) * f);
      d.box(p[0], p[1], p[2] - 0.012, 0.03, 0.03, 0.024, 'steelw');
      if (hang && Math.abs(b[2] - a[2]) < 1e-6) d.box(p[0], p[1], p[2] + 0.012, 0.008, 0.02, hang - 0.012, 'galv');   // hanger up to what carries it
    }
  }
}
/* The working face of a spring operating mechanism, on the door of a live tank breaker's cabinet
   (x the cabinet's centre, door looking along +x, w and d its size, z its floor, h its height):
   the operation counter and the spring charged / discharged flag in a window beside the position
   indicator, and the socket for the hand crank that charges the closing spring when the motor
   cannot. */
function mechFace(g, x, y, z, w, d, h) {
  const D = new Detail(g), xf = x + w / 2 + 0.024, dw = d * 0.88, yw = y + dw * 0.25;
  D.box(xf + 0.004, yw, z + h * 0.5, 0.008, 0.12, 0.07, 'steelw');            // window frame
  D.box(xf + 0.008, yw, z + h * 0.5 + 0.038, 0.004, 0.07, 0.022, 'sign');      // counter
  D.box(xf + 0.008, yw, z + h * 0.5 + 0.008, 0.004, 0.05, 0.022, 'warn');      // spring charged flag
  D.cylAx([xf, yw, z + h * 0.32], [xf + 0.03, yw, z + h * 0.32], 0.022, 'steelw');   // crank socket
  D.cylAx([xf + 0.03, yw, z + h * 0.32], [xf + 0.034, yw, z + h * 0.32], 0.012, 'rubber');
}
/* A lever on the drive shaft where a coupling rod meets a pole: a crank arm with a clevis and pin,
   the rod's adjustable end screwed into it. */
function crank(g, x, y, z) {
  const D = new Detail(g);
  D.box(x, y, z - 0.06, 0.05, 0.03, 0.12, 'steel');
  D.cylAx([x, y - 0.035, z], [x, y + 0.035, z], 0.014, 'galv');
  D.box(x, y, z - 0.02, 0.09, 0.05, 0.04, 'galv');
}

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
    { k: 'pir', label: 'Closing resistors', opts: [['no', 'None'], ['yes', 'Fitted']], def: () => 'no', when: P => tee(P), tip: 'Pre-insertion resistors that limit switching overvoltages when a long line is energised: an option from 362 to 550 kV (Siemens 3AP3, GE GL 317, Hitachi Energy HPL). Each sits in its own housing over its chamber, switched in a few milliseconds before the main contacts close.' },
    MAT,
    { k: 'Ir', label: 'Rated current', unit: 'A', min: 50, max: 12000, step: 50, def: c => c.Irf || 2000, tip: 'Normal current. IEC 62271-1 preferred values: 630, 800, 1000, 1250, 1600, 2000, 2500, 3150, 4000 A.' },
    { k: 'Isc', label: 'Short-circuit breaking current', unit: 'kA', min: 1, max: 125, step: 0.5, def: c => c.Ik || 40, tip: 'IEC 62271-100 preferred values: 16, 20, 25, 31.5, 40, 50, 63 kA.' },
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
              if (sr) shield(g, s * (xb + 0.03), s * (xb + 0.11), y, zh, sr * 0.8);   // shield at the joint
            }
            // A closing resistor in its own housing over the chamber, on arms from the chamber's
            // end castings: its contact closes a few milliseconds before the main contacts
            if (P.pir === 'yes') {
              const rR = Rc * 0.62, zr = zh + Rc + rR + 0.08;
              for (const xx of [xa + 0.06, xb - 0.06]) {
                g.box(s * xx, y, zh + Rc * 0.8, 0.09, rR * 1.3, zr - zh - Rc * 0.8, 'alu');
                g.cylAx([s * (xx - 0.04), y, zr], [s * (xx + 0.04), y, zr], rR * 1.12, 'alu');
              }
              g.insAx([s * (xa + 0.1), y, zr], [s * (xb - 0.1), y, zr], rR, rR * 0.62, P.mat);
              boltCircle(g, [s * (xa + 0.1), y, zr], rR * 0.9, 6, [s, 0, 0], 0.01);
              boltCircle(g, [s * (xb - 0.1), y, zr], rR * 0.9, 6, [-s, 0, 0], 0.01);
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
            shield(g, s * (e + 0.04), s * (e + 0.22), y, zh, sr);                    // outer corona shield
            if (c.Um >= 420) shield(g, s * 0.4, s * 0.29, y, zh, sr * 0.9);           // and at the head, domed inwards
          }
        }
        term.push({ a: [-(e + 0.53), y, zh], b: [e + 0.53, y, zh] });
        ctx.live.push({ k, lowZ: P.gcap !== 'no' ? Math.min(z2, zc - capR) : z2, insBase: z1, halfW: Math.max(0.3, Rc * 1.05, sr) });
      } else {
        // The lower terminal is the current path casting at the joint of column and chamber (on
        // the LTB D1/B the lower terminal height is the stand plus the column): a flanged casting
        // as wide as the chamber, a boss on its side carrying the palm. On top of the chamber the
        // upper terminal housing (the expansion volume over the fixed contact), its cover domed
        // and a lifting eye on it, the upper palm on its side. Both scale with the chamber, so a
        // 300 kV pole does not end in a 145 kV cap.
        const rr = insR(P.intH), Rc = rr.r * 1.18, hl = r2(0.07 + 0.0001 * c.Um), z3 = z2 + hl;
        const Rl = Math.max(0.16, Rc * 1.02), Rt = Math.max(0.17, Rc * 1.04), ht = r2(0.12 + 0.03 * P.intH);
        g.cyl(0, y, z2, Rl, hl, 'alu');
        boltCircle(g, [0, y, z2 + hl], Rl - 0.025, 8);
        g.box(Rl + 0.02, y, z2 + hl / 2 - 0.045, 0.06, pw * 0.9, 0.09, 'alu');          // palm boss
        // Palms reach the same 0.47 m from the pole axis as the conductor fittings expect, or further on a wide chamber
        const reach = R => Math.max(0.22, 0.47 - R - 0.05);
        palm(g, Rl + 0.05, y, z2 + hl / 2, reach(Rl), pw);
        g.ins(0, y, z3, P.intH, Rc, rr.rc * 1.8, P.mat);
        const z4 = z3 + P.intH;
        fl(g, 0, y, z4 - 0.035, Rc * 0.9);
        g.cyl(0, y, z4, Rt, ht, 'alu', Rt * 0.94);
        g.cyl(0, y, z4 + ht, Rt * 0.94, 0.05, 'alu', Rt * 0.55);                          // domed cover
        boltCircle(g, [0, y, z4 + ht], Rt * 0.84, 8, [0, 0, 1], 0.01);
        const D = new Detail(g);
        D.cylAx([0, y - 0.03, z4 + ht + 0.08], [0, y + 0.03, z4 + ht + 0.08], 0.03, 'alu');   // lifting eye
        D.box(0, y, z4 + ht + 0.045, 0.03, 0.06, 0.03, 'alu');
        g.box(-Rt - 0.02, y, z4 + ht * 0.55 - 0.045, 0.06, pw * 0.9, 0.09, 'alu');
        palm(g, -Rt - 0.05, y, z4 + ht * 0.55, -reach(Rt), pw);
        // Corona rings belong on the EHV multi-chamber poles: a single break pole has none up to 300 kV
        const ring = c.Um >= 362 ? Math.max(0.3 + 0.0002 * c.Um, Rt + 0.12) : 0;
        if (ring) stays(g, 0, y, z4 + ht * 0.8, z4 + ht * 0.3, ring);
        if (ring) g.ring(0, y, z4 + ht * 0.3, ring, 0.035);
        term.push({ a: [-(Rt + 0.05 + reach(Rt)), y, z4 + ht * 0.55], b: [Rl + 0.05 + reach(Rl), y, z2 + hl / 2] });
        ctx.live.push({ k, lowZ: z2, insBase: z1, halfW: Math.max(0.2, Rl, Rt, ring ? ring + 0.04 : 0) });
      }
      // A mechanism for each pole: bolted to the pole's own column, or under the common frame
      if (mech === 'pole') {
        if (indiv) cabs.push(y);
        else {
          const top = zf - sup.bd, h = Math.max(0.6, Math.min(1.2, top - 0.55)), zc = top - h;
          mechCab(g, 0, y, zc, 0.6, 0.55, h, [1, 0], P.state);
          mechFace(g, 0, y, zc, 0.6, 0.55, h);
        }
      }
    });
    // Mechanism cabinets on individual columns: on the line side, middle at 1.3 m, with brackets
    const cabOn = (y) => {
      const w = 0.5, d = 0.6, h = 0.9, z = 1.3 - h / 2, x = sw + 0.04 + w / 2;
      mechCab(g, x, y, z, w, d, h, [1, 0], P.state);
      mechFace(g, x, y, z, w, d, h);
      for (const zz of [z + 0.1, z + h - 0.18]) g.box(sw + 0.02, y, zz, 0.06, 0.4, 0.08, 'steel');
      earthPad(g, -sw - 0.02, y + sw * 0.5, 0.35);
      return x;
    };
    if (mech === 'pole' && indiv) for (const y of cabs) {
      const x = cabOn(y);
      crank(g, x, y, zf + hh * 0.5);
      rod(g, [x, y, 1.3 + 0.45], [x, y, zf + hh * 0.5 - 0.0], 0.025);
      rod(g, [0.15, y, zf + hh * 0.5], [x, y, zf + hh * 0.5], 0.025);
    }
    if (mech !== 'pole') {
      if (sup) {
        // Under the frame at the middle pole, linked through the pole beam
        const top = zf - sup.bd, h = Math.max(0.7, Math.min(1.3, top - 0.5)), zc = top - h;
        mechCab(g, 0, mid, zc, 0.7, 0.9, h, [1, 0], P.state);
        mechFace(g, 0, mid, zc, 0.7, 0.9, h);
        earthPad(g, sup.w / 2 + 0.02, sup.y0, 0.4);
      } else {
        // On the middle pole's column, with a coupling rod to the other poles' base housings
        const x = cabOn(mid), zr = zf + hh * 0.5;
        rod(g, [x, Math.min(...ctx.ph), zr], [x, Math.max(...ctx.ph), zr], 0.035);
        for (const y of ctx.ph) { rod(g, [0.15, y, zr], [x, y, zr], 0.03); crank(g, x, y, zr); }
        rod(g, [x, mid, 1.3 + 0.45], [x, mid, zr], 0.03);
      }
      /* One mechanism, one gas system: the three poles' gas spaces are piped together to the
         density monitor on the middle pole (LTB D1/B, 3AP1 FG), so a leak on any pole shows on
         the one gauge and the one alarm. The pipe runs from each outer pole's base housing along
         the pole beam, or clipped under the coupling rod where each pole has its own column. */
      const xp = sup ? -(hw / 2 + 0.06) : sw + 0.04 + 0.25, zp = sup ? zf - 0.05 : zf + 0.04;
      const ya = Math.min(...ctx.ph), yb = Math.max(...ctx.ph), xe = sup ? -hw / 2 : hw / 2;
      gasPipe(g, [[xe, ya, zf + 0.08], [xp, ya, zf + 0.08], [xp, ya, zp], [xp, yb, zp], [xp, yb, zf + 0.08], [xe, yb, zf + 0.08]], sup ? 0 : zf + hh * 0.5 - 0.035 - zp);
      gasPipe(g, [[xp, mid, zp], [xp, mid, zf + 0.08], [xe, mid, zf + 0.08]]);
      if (sup) {
        const bw = Math.max(0.2, sup.w * 0.7) / 2;   // half the pole beam's width (common.js support)
        for (const y of [ya, mid, yb]) new Detail(g).box((xp - bw) / 2, y + 0.15, zp - 0.02, Math.abs(xp + bw), 0.03, 0.006, 'steel');
      }
    }
    return { prims: g.p, term };
  },
});
