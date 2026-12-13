/* Switchgear: circuit breakers (live and dead tank), disconnectors and earthing switches, drawn
   as the makers' outline drawings show them (IEC 62271-100 breakers, IEC 62271-102 disconnectors
   and earthing switches): steel supports on plinths, the base of the insulation at the support
   height, operating mechanisms in cabinets about 1.2 m up where an operator can reach them, and
   the drive shafts and interpole rods that link them to the poles. */

import { Geo, insR, def, r2, interp, DS_CB, DS_DB, legR, pedestal, pad, support, cabinet, PLINTH, SUPPORT, SUPSTYLE, SUPH, MAT } from './common.js';

/* ---- Shared pieces ---------------------------------------------------------------------- */
// A gas density monitor: a dial on a short stem, on the face pointing along dir (+1 or -1 in x).
function gdm(g, x, y, z, dir = -1) {
  g.cylAx([x, y, z], [x + dir * 0.08, y, z], 0.02, 'alu');
  g.cylAx([x + dir * 0.08, y, z], [x + dir * 0.13, y, z], 0.065, 'alu');
}
// A flat terminal pad (a four hole palm) at height z, from x0 outwards by dx.
function palm(g, x0, y, z, dx, w = 0.12) {
  g.box(x0 + dx / 2, y, z - 0.0125, Math.abs(dx), w, 0.025, 'alu');
}
/* An operating mechanism on its support: a cabinet whose middle is about 1.2 m up (motor
   operated; small for a manual earthing switch drive), and a vertical drive shaft from its top
   to zTop. */
function mechBox(g, x, y, zTop, small) {
  const w = small ? 0.38 : 0.5, d = small ? 0.28 : 0.34, h = small ? 0.5 : 0.72, z = 1.2 - h / 2;
  cabinet(g, x, y, z, w, d, h);
  if (zTop > z + h + 0.2) {
    g.cyl(x, y, z + h + 0.04, 0.035, 0.08, 'steel');
    g.cyl(x, y, z + h + 0.12, 0.022, zTop - (z + h + 0.12), 'steel');
  }
  return { z, h, w, d };
}
// A horizontal or vertical operating rod (an interpole coupling, a drive link, a shaft).
function rod(g, p, q, r = 0.022) { g.cylAx(p, q, r, 'steel'); }
// The radius of a pole's own support column of height h.
const colR = (h, c) => Math.max(legR(h), 0.1 + 0.00028 * c.Um);

/* ---- Circuit breaker, live tank -----------------------------------------------------------
   Each pole: a crank housing on the support (with the pole's gas density monitor and the link
   to the mechanism), a support column insulator carrying the insulated drive rod, and the
   interrupter on top. I-type: one break in a chamber on the column, terminals at its top flange
   and at the current path between column and chamber. T-type (two breaks, from about 300 kV):
   a mechanism head on the column and a chamber out to either side, each with its grading
   capacitor hung under it, the terminals at their outer ends. */
def({
  type: 'cb', name: 'Circuit breaker (live tank)', short: 'Circuit breaker', group: 'switch', desig: 'Q0', role: 'series', kind: 'bay',
  params: [
    { k: 'variant', label: 'Pole', opts: [['single', 'I-type, one break'], ['double', 'T-type, two breaks']], def: c => c.Um <= 245 ? 'single' : 'double', tip: 'Live tank SF6 poles: one interrupter on a column up to about 245 kV, two in a T above it from 300 kV.' },
    SUPH,
    { k: 'colH', label: 'Column insulator', unit: 'm', min: 0.3, max: 8, step: 0.05, def: c => r2(c.ins) },
    { k: 'intH', label: 'Interrupter length', unit: 'm', min: 0.3, max: 6, step: 0.05, def: (c, P) => r2(P.variant === 'double' ? c.ins * 0.62 : c.ins * 0.92) },
    { k: 'support', label: SUPPORT.label, opts: SUPPORT.opts, def: c => c.Um <= 170 ? 'common' : 'individual' },
    SUPSTYLE,
    { k: 'mech', label: 'Operating mechanism', opts: [['common', 'One for three poles'], ['pole', 'One per pole']], def: c => c.Um >= 245 ? 'pole' : 'common', tip: 'One spring mechanism linked to all three poles, or one per pole where the line has single pole auto reclosing.' },
    MAT,
  ],
  len: (P) => P.variant === 'double' ? 2 * (0.35 + P.intH + 0.45) : 1.3,
  build(P, ctx) {
    const g = new Geo(), c = ctx.c, z0 = P.supH, ri = insR(P.colH), term = [];
    const hh = r2(0.3 + 0.0006 * c.Um), zf = z0 - hh;          // the crank housing under the column
    const indiv = P.support === 'individual';
    const cr = colR(zf, c), sup = support(g, ctx, P, [0], zf, null, cr), mid = ctx.ph[Math.floor(ctx.ph.length / 2)];
    ctx.ph.forEach((y, k) => {
      g.box(0, y, zf, 0.5, 0.42, hh, 'alu');
      gdm(g, -0.25, y, zf + hh * 0.5, -1);
      // Support column, in two parts at the higher voltages
      const z1 = z0, z2 = z1 + P.colH;
      if (P.colH > 3) {
        const hc = P.colH / 2, rh = insR(hc);
        g.ins(0, y, z1, hc, rh.r * 1.1, rh.rc * 1.2, P.mat);
        g.ins(0, y, z1 + hc, hc, rh.r * 1.1, rh.rc * 1.2, P.mat);
      } else g.ins(0, y, z1, P.colH, ri.r, ri.rc, P.mat);
      if (P.variant === 'double') {
        const hx = r2(0.5 + 0.0006 * c.Um), hz = r2(0.5 + 0.0004 * c.Um);
        g.box(0, y, z2, hx, 0.55, hz, 'alu');
        const zh = z2 + hz / 2, e = 0.38 + P.intH, rr = insR(P.intH * 1.4), Rc = rr.r * 1.15;
        const capR = 0.06 + 0.015 * P.intH, zc = zh - (Rc + capR + 0.12);
        for (const s of [-1, 1]) {
          g.cylAx([s * hx / 2, y, zh], [s * 0.38, y, zh], 0.2, 'alu');
          g.insAx([s * 0.38, y, zh], [s * e, y, zh], Rc, rr.rc * 1.9, P.mat);
          g.cylAx([s * e, y, zh], [s * (e + 0.28), y, zh], 0.17, 'alu');
          palm(g, s * (e + 0.28), y, zh, s * 0.25, 0.14);
          // Grading capacitor under the chamber, hung from its two flanges
          g.cylAx([s * 0.42, y, zh], [s * 0.42, y, zc], 0.03, 'alu');
          g.cylAx([s * (e + 0.1), y, zh], [s * (e + 0.1), y, zc], 0.03, 'alu');
          g.insAx([s * 0.42, y, zc], [s * (e + 0.1), y, zc], capR, capR * 0.6, P.mat);
          // Corona shield round the terminal flange
          if (c.Um >= 362) g.cylAx([s * (e + 0.06), y, zh], [s * (e + 0.2), y, zh], 0.24 + 0.0003 * c.Um, 'alu');
        }
        term.push({ a: [-(e + 0.53), y, zh], b: [e + 0.53, y, zh] });
        ctx.live.push({ k, lowZ: Math.min(z2, zc - capR), insBase: z1, halfW: Math.max(0.3, Rc * 1.05, c.Um >= 362 ? 0.24 + 0.0003 * c.Um : 0) });
      } else {
        // Current path (lower terminal) between column and chamber
        g.cyl(0, y, z2, 0.19, 0.3, 'alu');
        palm(g, 0.17, y, z2 + 0.15, 0.3);
        const z3 = z2 + 0.3, rr = insR(P.intH);
        g.ins(0, y, z3, P.intH, rr.r * 1.18, rr.rc * 1.8, P.mat);
        const z4 = z3 + P.intH;
        g.cyl(0, y, z4, 0.17, 0.2, 'alu');
        g.cyl(0, y, z4 + 0.2, 0.1, 0.06, 'alu');
        palm(g, -0.17, y, z4 + 0.1, -0.3);
        if (c.Um >= 220) g.ring(0, y, z4 + 0.04, 0.32, 0.035);
        term.push({ a: [-0.45, y, z4 + 0.1], b: [0.45, y, z2 + 0.15] });
        ctx.live.push({ k, lowZ: z2, insBase: z1, halfW: Math.max(0.2, rr.r * 1.2, c.Um >= 220 ? 0.36 : 0) });
      }
      // A mechanism for each pole: on the pole's own column, or under the common frame
      if (P.mech === 'pole') {
        if (indiv) {
          const m = mechBox(g, cr + 0.3, y, 0, false);
          g.box(cr + 0.05, y, m.z + m.h * 0.3, 0.12, 0.2, 0.08, 'steel');
          rod(g, [cr + 0.3, y, m.z + m.h], [cr + 0.3, y, zf - 0.1], 0.03);
          rod(g, [0.2, y, zf - 0.1], [cr + 0.3, y, zf - 0.1], 0.03);
        } else {
          const h = Math.max(0.4, Math.min(1.4, zf - sup.bd - 0.3 - 0.8)), zc = Math.max(0.25, Math.min(0.8, zf - sup.bd - 0.3 - h));
          cabinet(g, 0, y, zc, 0.6, 0.7, h);
          if (zf - sup.bd - (zc + h + 0.04) > 0.02) g.box(0, y, zc + h + 0.04, 0.12, 0.12, zf - sup.bd - (zc + h + 0.04), 'steel');
        }
      }
    });
    if (P.mech !== 'pole') {
      if (sup) {
        // Under the frame at the middle pole, linked through the pole beam
        const h = Math.max(0.4, Math.min(1.5, zf - sup.bd - 0.3 - 0.8)), zc = Math.max(0.25, Math.min(0.8, zf - sup.bd - 0.3 - h));
        cabinet(g, 0, mid, zc, 0.7, 0.9, h);
        if (zf - sup.bd - (zc + h + 0.04) > 0.02) g.box(0, mid, zc + h + 0.04, 0.14, 0.14, zf - sup.bd - (zc + h + 0.04), 'steel');
      } else {
        // On the middle pole's column, with a coupling rod to the other poles' crank housings
        const xm = cr + 0.38, m = mechBox(g, xm, mid, 0, false), zr = zf - 0.12;
        g.box(cr + 0.08, mid, m.z + m.h * 0.3, 0.16, 0.3, 0.08, 'steel');
        rod(g, [xm, mid, m.z + m.h], [xm, mid, zr], 0.035);
        rod(g, [xm, Math.min(...ctx.ph), zr], [xm, Math.max(...ctx.ph), zr], 0.035);
        for (const y of ctx.ph) rod(g, [0.2, y, zr], [xm, y, zr], 0.03);
      }
    }
    return { prims: g.p, term };
  },
});

/* ---- Circuit breaker, dead tank -------------------------------------------------------------
   Three earthed tanks on a common frame, each pole's two bushings rising in a V from its ends,
   the bushing current transformers in the housings at their feet, the poles linked under the
   tanks to one mechanism cabinet at the end of the frame. */
def({
  type: 'cbdt', name: 'Circuit breaker (dead tank)', short: 'Dead tank breaker', group: 'switch', desig: 'Q0', role: 'series', kind: 'bay',
  params: [
    { k: 'tankZ', label: 'Tank axis height', unit: 'm', min: 1, max: 6, step: 0.05, def: c => r2(1.75 + 0.0018 * c.Um) },
    { k: 'bushL', label: 'Bushing length', unit: 'm', min: 0.5, max: 8, step: 0.05, def: c => r2(c.ins * 1.15) },
    { k: 'tilt', label: 'Bushing tilt', unit: '°', min: 0, max: 40, step: 1, def: () => 22 },
    MAT,
  ],
  len: (P, c) => 1.6 + 0.004 * c.Um + 2 * Math.sin(P.tilt * Math.PI / 180) * P.bushL + 0.6,
  build(P, ctx) {
    const g = new Geo(), c = ctx.c, Lt = 1.6 + 0.004 * c.Um, rt = 0.3 + 0.0008 * c.Um, zt = P.tankZ, term = [];
    const t = P.tilt * Math.PI / 180, ri = insR(P.bushL);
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
    }
    // Interpole linkage housing under the tanks, into the mechanism cabinet
    g.cylAx([0, y0 + 0.2, zb - 0.05], [0, y1 + 0.2, zb - 0.05], 0.07, 'tank');
    ctx.ph.forEach((y, k) => {
      for (const x of [-xl, xl]) if (zt - zb - rt * 0.6 > 0.02) g.box(x, y, zb, 0.25, 0.5, zt - zb - rt * 0.6, 'steel');
      g.cylAx([-Lt / 2, y, zt], [Lt / 2, y, zt], rt, 'tank');
      for (const s of [-1, 1]) g.cylAx([s * (Lt / 2 - 0.04), y, zt], [s * (Lt / 2 + 0.05), y, zt], rt + 0.05, 'tank');
      g.cylAx([0, y, zb - 0.05], [0, y, zt - rt + 0.05], 0.1, 'tank');
      gdm(g, 0.25, y, zt - rt * 0.55, 1);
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
        if (c.Um >= 245) g.ring(p2[0], y, p2[2] - 0.05, 0.3, 0.035);
        palm(g, p3[0], y, p3[2], s * 0.24);
        ends.push([p3[0] + s * 0.12, y, p3[2]]);
        if (s < 0) ctx.live.push({ k, lowZ: p2[2], insBase: pb[2], halfW: Math.max(ri.r * 1.1, c.Um >= 245 ? 0.34 : 0) });
      }
      term.push({ a: ends[0], b: ends[1] });
    });
    // The mechanism cabinet at the end of the frame, its middle about 1.2 m up
    const hc = Math.max(0.5, Math.min(1.7, zb - 0.6));
    cabinet(g, 0, y1 + 0.55, Math.max(0.35, 1.25 - hc / 2), 1.0, 0.7, hc);
    return { prims: g.p, term };
  },
});

/* ---- Disconnector --------------------------------------------------------------------------
   Each pole: a steel base frame on the support, the insulator columns on bearings in it, the
   current path on top. Centre break: both columns turn and their blades meet in the middle.
   Double break: the centre column turns one blade that opens at both ends. Vertical break: an
   operating insulator beside the hinge column lifts the blade. Pantograph: a scissor rises from
   its column to a fixed contact hung from the busbar. A motor mechanism on the support turns
   the poles through a drive shaft and interpole rods; an integral earthing switch lies folded
   along the base frame, rises to a fixed contact under the terminal, and has its own drive. */
def({
  type: 'ds', name: 'Disconnector', short: 'Disconnector', group: 'switch', desig: 'Q1', role: 'series', kind: 'bay', reachesBus: P => P.variant === 'pg',
  params: [
    { k: 'variant', label: 'Type', opts: [['cb', 'Centre break'], ['db', 'Double break'], ['vb', 'Vertical break'], ['pg', 'Pantograph']], def: c => c.dsType || 'cb', tip: '', tipOpts: {
      cb: 'Two rotating columns whose blades meet in the middle. The open blades swing across the bay, so it needs the widest phase spacing.',
      db: 'Three columns: the centre one turns a blade that opens at both ends. Shorter blades swing across the bay than a centre break.',
      vb: 'The blade lifts upwards to open, so the phase spacing can be tight, but it needs height above it.',
      pg: 'A scissor arm reaches up to the busbar right above it. Each phase sits under its own busbar phase, so the three poles stand on a diagonal.' } },
    SUPH,
    { k: 'insH', label: 'Insulator height', unit: 'm', min: 0.3, max: 6, step: 0.05, def: c => r2(interp(DS_CB, c.Um)[2] / 1000) },
    { k: 'A', label: 'Column spacing', unit: 'm', min: 0.4, max: 9, step: 0.05, def: (c, P) => r2((P.variant === 'db' ? interp(DS_DB, c.Um)[0] : P.variant === 'pg' ? 0.6 : interp(DS_CB, c.Um)[0]) / 1000), when: P => P.variant !== 'pg', tip: 'Centre to centre of the outer insulator columns of one pole.' },
    { k: 'es', label: 'Earthing switch', opts: [['none', 'None'], ['a', 'On the busbar side'], ['b', 'On the line side'], ['both', 'Both sides']], def: () => 'none' },
    { k: 'support', label: SUPPORT.label, opts: SUPPORT.opts, def: (c, P) => P.variant === 'pg' || c.Um >= 300 ? 'individual' : 'common' },
    SUPSTYLE,
    MAT,
  ],
  len: P => P.variant === 'pg' ? 1.2 : P.A + 0.9,
  build(P, ctx) {
    const g = new Geo(), c = ctx.c, C = P.insH, A = P.A, ri = insR(C), term = [];
    const big = c.Um >= 300, zi = P.supH;
    const fh = r2(0.14 + 0.0002 * c.Um), bh = r2(0.1 + 0.0002 * c.Um);
    const zf1 = zi - bh, zf0 = zf1 - fh;                 // base frame top, and its bottom (the support top)
    const rb = 0.035 + 0.00008 * c.Um;                   // blade tube radius
    const indiv = P.support === 'individual';
    const style = P.supStyle || (indiv ? 'tube' : 'lattice');

    if (P.variant === 'pg') {
      const dx = ctx.link ? ctx.link.dx : ctx.ph.map(() => 0);
      ctx.ph.forEach((y, k) => {
        const x = dx[k];
        const rc = pedestal(g, x, y, zf0, style, colR(zf0, c));
        g.box(x - 0.15, y, zf0, 0.9, 0.3, fh, 'steel');
        g.cyl(x, y, zf1, 0.15, bh, 'steel');
        g.cyl(x - 0.45, y, zf1, 0.13, bh, 'alu');
        g.ins(x, y, zi, C, ri.r, ri.rc, P.mat);
        g.ins(x - 0.45, y, zi, C, ri.r * 0.75, ri.rc * 0.8, P.mat);   // operating insulator
        const zh = zi + C;
        g.box(x - 0.15, y, zh, 0.8, 0.4, 0.38, 'alu');                 // scissor gearbox
        palm(g, x + 0.25, y, zh + 0.19, 0.35);
        const zb = zh + 0.38;
        const zfc = ctx.link ? ctx.link.z - 0.35 : zb + 2.6;            // fixed contact under the busbar
        const zc = zfc - 0.08, zm = (zb + zc) / 2, w = Math.min(0.6, Math.max(0.25, (zc - zb) / 6));
        for (const sy of [-0.07, 0.07]) for (const s of [-1, 1]) g.tube([[x, y + sy, zb + 0.05], [x + s * w, y + sy, zm], [x, y + sy, zc - 0.05]], 0.035, 'alu');
        rod(g, [x - w, y, zm], [x + w, y, zm], 0.02);
        g.box(x, y, zc - 0.05, 0.25, 0.25, 0.08, 'alu');
        g.cylAx([x - 0.45, y, zc + 0.03], [x + 0.45, y, zc + 0.03], 0.03, 'alu');      // contact shoe
        if (ctx.link) {
          // The fixed contact: a bar along the bay hung from the busbar phase
          g.cylAx([x - 0.6, y, zfc], [x + 0.6, y, zfc], 0.025, 'alu');
          for (const s of [-1, 1]) g.cylAx([x + s * 0.55, y, zfc], [x + s * 0.15, y, ctx.link.z], 0.02, 'alu');
        }
        if (big) g.ring(x, y, zh + 0.45, 0.3, 0.035);
        mechBox(g, x - 0.45, y + rc + 0.22, zf0 - 0.05, false);
        rod(g, [x - 0.45, y + rc + 0.22, zf0 - 0.05], [x - 0.45, y, zf0 - 0.05], 0.025);
        term.push({ a: [x, y, zfc + 0.35], b: [x + 0.6, y, zh + 0.19] });
        ctx.live.push({ k, lowZ: zh, insBase: zi, halfW: 0.35, reach: 0.5 });
      });
      return { prims: g.p, term };
    }

    const cols = P.variant === 'db' ? [-A / 2, 0, A / 2] : [-A / 2, A / 2];
    const rotating = P.variant === 'cb' ? cols : P.variant === 'db' ? [0] : [-A / 2 + 0.45];
    const esSides = P.es === 'both' ? [-1, 1] : P.es === 'a' ? [-1] : P.es === 'b' ? [1] : [];
    const hinge = s => s * (A / 2 + 0.33);
    const xL = -(A / 2 + (esSides.includes(-1) ? 0.43 : 0.25)), xR = A / 2 + (esSides.includes(1) ? 0.43 : 0.25);
    const yo = ri.r + 0.14;                              // the earthing blade lies this far off the column line
    const xd = P.variant === 'db' ? 0 : rotating[0];     // the column the mechanism drives
    const sup = indiv ? null : support(g, ctx, P, [-A / 2, A / 2], zf0);
    const zt = zi + C, zh = zt + 0.12, zb = zh + 0.06 + rb;
    ctx.ph.forEach((y, k) => {
      let rcol = 0;
      if (indiv) for (const x of [-A / 2, A / 2]) rcol = pedestal(g, x, y, zf0, style, colR(zf0, c));
      g.box((xL + xR) / 2, y, zf0, xR - xL, 0.24, fh, 'steel');
      for (const x of cols) {
        const turns = rotating.includes(x);
        g.cyl(x, y, zf1, turns ? 0.16 : 0.13, bh, turns ? 'alu' : 'steel');
        g.ins(x, y, zi, C, ri.r, ri.rc, P.mat);
        g.cyl(x, y, zt, 0.13, 0.12, 'alu');
        if (big) g.ring(x, y, zb, 0.3, 0.035);
      }
      let reach = A / 2 + 0.1;
      if (P.variant === 'db') {
        g.box(0, y, zh, 0.36, 0.2, 0.12, 'alu');
        g.tube([[-A / 2 + 0.1, y, zb], [A / 2 - 0.1, y, zb]], rb, 'alu');
        for (const s of [-1, 1]) g.box(s * A / 2, y, zh, 0.26, 0.22, 0.12 + rb * 2, 'alu');
        reach = A / 2 + 0.05;
      } else if (P.variant === 'vb') {
        // Operating insulator beside the hinge column, its crank to the hinge gearbox
        const xo = rotating[0];
        g.cyl(xo, y, zf1, 0.14, bh, 'alu');
        g.ins(xo, y, zi, C * 0.96, ri.r * 0.8, ri.rc * 0.85, P.mat);
        rod(g, [xo, y, zi + C * 0.96], [-A / 2, y, zh + 0.1], 0.03);
        g.box(-A / 2 - 0.05, y, zh - 0.05, 0.42, 0.28, 0.3, 'alu');                 // hinge gearbox
        g.tube([[-A / 2 + 0.1, y, zb], [A / 2 - 0.02, y, zb]], rb, 'alu');
        g.box(A / 2, y, zh, 0.24, 0.24, 0.12 + rb * 2, 'alu');                        // jaw
        g.cylAx([-A / 2 - 0.3, y, zb], [-A / 2 - 0.3, y, zb - 0.35], 0.07, 'steel');  // counterweight
        reach = 0.25;
      } else {
        // Coupling between the two turning columns, under the frame
        rod(g, [-A / 2 + 0.2, y - 0.16, zf0 + fh / 2], [A / 2 - 0.2, y - 0.16, zf0 + fh / 2], 0.02);
        for (const s of [-1, 1]) {
          g.box(s * A / 2, y, zh, 0.3, 0.18, 0.1, 'alu');
          g.tube([[s * A / 2, y, zb], [s * 0.09, y, zb]], rb, 'alu');
        }
        g.box(0, y, zb - 0.1, 0.22, 0.2, 0.2, 'alu');                                // contacts
        if (big) g.ring(0, y, zb, 0.25, 0.03);
      }
      for (const s of [-1, 1]) palm(g, s * (A / 2 + 0.08), y, zt + 0.04, s * 0.26);
      // Integral earthing switch: the blade folded along the frame from its hinge at the frame
      // end, and a fixed contact under the terminal it earths
      for (const s of esSides) {
        const xh = hinge(s), Lb = Math.min(C + bh + 0.05, A + 0.5);
        g.box(xh, y + yo, zf1, 0.16, 0.16, 0.12, 'steel');
        g.tube([[xh, y + yo, zf1 + 0.08], [xh - s * Lb, y + yo, zf1 + 0.08]], 0.025, 'alu');
        g.box(xh - s * (Lb - 0.05), y + yo, zf1, 0.06, 0.06, 0.08, 'steel');           // blade rest
        g.box((s * A / 2 + xh) / 2, y + yo / 2, zt - 0.12, Math.abs(xh - s * A / 2) + 0.1, yo + 0.1, 0.06, 'alu');
      }
      term.push({ a: [-(A / 2 + 0.34), y, zt + 0.04], b: [A / 2 + 0.34, y, zt + 0.04] });
      ctx.live.push({ k, lowZ: zt, insBase: zi, halfW: big ? 0.34 : 0.15, reach, top: P.variant === 'vb' ? zb + A : zb + (big ? 0.04 : 0) });
      // On individual supports each pole has its own mechanisms
      if (indiv) {
        const xm = -A / 2;
        mechBox(g, xm, y + rcol + 0.22, zf0 - 0.08, false);
        rod(g, [xm, y + rcol + 0.22, zf0 - 0.08], [xm, y + 0.16, zf0 - 0.08], 0.025);
        rod(g, [xm, y + 0.16, zf0 - 0.08], [xd, y + 0.16, zf0 - 0.08], 0.025);
        for (const s of esSides) {
          mechBox(g, s * A / 2, y - rcol - 0.2, zf0 - 0.08, true);
          rod(g, [s * A / 2, y - rcol - 0.2, zf0 - 0.08], [hinge(s), y - rcol - 0.2, zf0 - 0.08], 0.02);
          rod(g, [hinge(s), y - rcol - 0.2, zf0 - 0.08], [hinge(s), y - rcol - 0.2, zf1 + 0.06], 0.02);
          rod(g, [hinge(s), y - rcol - 0.2, zf1 + 0.06], [hinge(s), y + yo, zf1 + 0.06], 0.02);
        }
      }
    });
    if (sup) {
      // One motor mechanism on an end leg, its shaft up to an interpole rod under the frames
      const ym = sup.y1 + sup.w / 2 + 0.22, xm = -A / 2, xr = xd === 0 ? -0.3 : xd + 0.3;
      const zr = zf0 - sup.bd - 0.1;
      mechBox(g, xm, ym, zr, false);
      rod(g, [xm, ym, zr], [xr, ym, zr], 0.025);
      rod(g, [xr, Math.min(...ctx.ph), zr], [xr, ym, zr], 0.03);
      for (const y of ctx.ph) rod(g, [xr, y, zr], [xr, y, zf0], 0.03);
      // The earthing switch drive on the other end leg, its shaft through the blade hinges
      for (const s of esSides) {
        const xe = s * A / 2, ye = sup.y0 - sup.w / 2 - 0.2;
        mechBox(g, xe, ye, zf1 + 0.06, true);
        rod(g, [xe, ye, zf1 + 0.06], [hinge(s), ye, zf1 + 0.06], 0.02);
        rod(g, [hinge(s), ye, zf1 + 0.06], [hinge(s), Math.max(...ctx.ph) + yo, zf1 + 0.06], 0.025);
      }
    }
    return { prims: g.p, term };
  },
});

/* ---- Earthing switch ------------------------------------------------------------------------
   A post insulator carrying the fixed contact, and an earthing blade hinged at the end of the
   base frame that lies folded along it when open and rises to the contact to close. */
def({
  type: 'es', name: 'Earthing switch', short: 'Earthing switch', group: 'switch', desig: 'Q8', role: 'shunt', kind: 'bay',
  params: [SUPH, { k: 'insH', label: 'Insulator height', unit: 'm', min: 0.3, max: 6, step: 0.05, def: c => r2(c.ins) },
    { k: 'support', label: SUPPORT.label, opts: SUPPORT.opts, def: () => 'common' }, SUPSTYLE, MAT],
  len: P => 0.9 + P.insH * 0.85,
  build(P, ctx) {
    const g = new Geo(), c = ctx.c, zi = P.supH, ri = insR(P.insH), term = [];
    const fh = r2(0.14 + 0.0002 * c.Um), bh = r2(0.1 + 0.0002 * c.Um), zf1 = zi - bh, zf0 = zf1 - fh;
    const half = (0.9 + P.insH * 0.85) / 2, Lb = Math.min(P.insH + bh + 0.05, 2 * half - 0.2);
    const xh = half - 0.1, xp = xh - 0.4, yo = ri.r + 0.14, x0 = xh - Lb - 0.05;
    const sup = support(g, ctx, P, [xp], zf0);
    const zt = zi + P.insH;
    ctx.ph.forEach((y, k) => {
      let rcol = 0;
      if (!sup) rcol = pedestal(g, xp, y, zf0, P.supStyle || 'tube', colR(zf0, c));
      g.box((x0 + xh + 0.1) / 2, y, zf0, xh + 0.1 - x0, 0.24, fh, 'steel');
      g.cyl(xp, y, zf1, 0.13, bh, 'steel');
      g.ins(xp, y, zi, P.insH, ri.r, ri.rc, P.mat);
      g.cyl(xp, y, zt, 0.13, 0.12, 'alu');
      g.box((xp + xh) / 2, y + yo / 2, zt - 0.1, xh - xp + 0.12, yo + 0.1, 0.07, 'alu');   // fixed contact
      g.box(xh, y + yo, zf1, 0.16, 0.16, 0.12, 'steel');
      g.tube([[xh, y + yo, zf1 + 0.08], [xh - Lb, y + yo, zf1 + 0.08]], 0.025, 'alu');
      term.push({ t: [xp, y, zt + 0.12] });
      ctx.live.push({ k, lowZ: zt - 0.1, insBase: zi, halfW: Math.max(0.15, yo + 0.05) });
      if (!sup) {
        mechBox(g, xp, y - rcol - 0.2, zf0 - 0.05, true);
        rod(g, [xp, y - rcol - 0.2, zf0 - 0.05], [xh, y - rcol - 0.2, zf0 - 0.05], 0.02);
        rod(g, [xh, y - rcol - 0.2, zf0 - 0.05], [xh, y - rcol - 0.2, zf1 + 0.06], 0.02);
        rod(g, [xh, y - rcol - 0.2, zf1 + 0.06], [xh, y + yo, zf1 + 0.06], 0.02);
      }
    });
    if (sup) {
      // One drive on the end leg and a shaft through the hinges of all three poles
      const ye = sup.y1 + sup.w / 2 + 0.2;
      mechBox(g, xp, ye, zf1 + 0.06, true);
      rod(g, [xp, ye, zf1 + 0.06], [xh, ye, zf1 + 0.06], 0.02);
      rod(g, [xh, Math.min(...ctx.ph) + yo, zf1 + 0.06], [xh, ye, zf1 + 0.06], 0.025);
    }
    return { prims: g.p, term };
  },
});
