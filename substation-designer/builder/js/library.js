/* The component library. Each component is parametric: its parameters have defaults worked out
   from the yard it sits in (the voltage class figures in classes.js), and a value the reader
   types replaces the default for that one component only. build() turns the parameters into
   primitives (geo.js) in the component's own frame:

     x  along the bay, from the busbar side (a) to the line side (b)
     y  across the bay; the three phases sit at ctx.ph (offsets in metres)
     z  up from the finished ground level (FGL)

   and gives back, per phase, its terminals (a and b for equipment in series with the bay, t for
   equipment teed off it) and what the clearance checks need: the lowest live part (lowZ), the
   base of the lowest insulation (insBase), how far live parts reach across the bay from the
   phase centre line, closed (halfW) and with an open blade (reach).

   Dimensions of the disconnectors follow a manufacturer's published table (column spacing,
   insulator height and overall height by Um, interpolated); the rest are typical orders of size
   for outdoor air-insulated equipment, there to be changed. */

import { Geo, insR, span } from './geo.js';
import { classOf, clearanceN } from './classes.js';

const r2 = v => Math.round(v * 100) / 100;

// Linear interpolation of a [Um, ...values] table at Um.
function interp(rows, Um) {
  if (Um <= rows[0][0]) return rows[0].slice(1);
  for (let i = 1; i < rows.length; i++) {
    if (Um <= rows[i][0]) {
      const a = rows[i - 1], b = rows[i], t = (Um - a[0]) / (b[0] - a[0]);
      return a.slice(1).map((v, j) => v + (b[j + 1] - v) * t);
    }
  }
  return rows[rows.length - 1].slice(1);
}
// Disconnector column spacing A, overall height B and insulator height C (mm) by Um (kV).
const DS_CB = [[36, 700, 1000, 450], [72.5, 1000, 1400, 750], [123, 1500, 1813, 1250], [145, 1700, 2093, 1450], [170, 2000, 2261, 1700], [245, 2600, 3131, 2300], [300, 2600, 3281, 2300], [420, 4100, 4580, 3223], [550, 5200, 5800, 4200]];
const DS_DB = [[36, 950, 795, 500], [72.5, 1500, 1326, 1000], [123, 1800, 1744, 1150], [145, 2130, 1917, 1430], [170, 2450, 2417, 1800], [245, 3200, 2980, 2500], [300, 3200, 2980, 2500], [420, 5280, 4595, 3500], [550, 6600, 5700, 4400]];

/* ---- Structures ------------------------------------------------------------------------ */
function legR(h) { return 0.07 + 0.012 * h; }
function pad(g, x, y, w = 0.8) { g.box(x, y, 0, w, w, 0.15, 'conc'); }
function pedestal(g, x, y, h) {
  pad(g, x, y);
  g.cyl(x, y, 0.15, legR(h), h - 0.17, 'steel');
  g.box(x, y, h - 0.02, 0.42, 0.42, 0.02, 'steel');
}
/* A common three-phase support: two legs at the ends of the phase row, a beam across, at each
   x in xs. Individual: one pedestal per phase at each x. */
function support(g, ctx, P, xs, h, dx) {
  const ph = ctx.ph, off = dx || ph.map(() => 0);
  if (P.support === 'individual') {
    ph.forEach((y, k) => xs.forEach(x => pedestal(g, x + off[k], y, h)));
    return null;
  }
  const y0 = ph[0] - 0.6, y1 = ph[ph.length - 1] + 0.6, bd = h > 4 ? 0.35 : 0.25;
  for (const x of xs) {
    pad(g, x, y0); pad(g, x, y1);
    g.cyl(x, y0, 0.15, legR(h), h - bd - 0.15, 'steel');
    g.cyl(x, y1, 0.15, legR(h), h - bd - 0.15, 'steel');
    g.box(x, (y0 + y1) / 2, h - bd, 0.22, y1 - y0 + 0.3, bd, 'steel');
  }
  return { y0, y1 };
}
function cabinet(g, x, y, z = 0.9, w = 0.6, d = 0.45, h = 1.1) { g.box(x, y, z, w, d, h, 'cab'); }

/* ---- Parameter helpers ------------------------------------------------------------------- */
const SUPPORT = { k: 'support', label: 'Support structure', opts: [['common', 'Common, one for three phases'], ['individual', 'One per phase']] };
const SUPH = { k: 'supH', label: 'Support height', unit: 'm', min: 1.5, max: 12, step: 0.05, def: c => c.sup, tip: 'Ground to the base of the insulation. IEC 61936-1 asks the lowest insulation to be at least 2.25 m up where people walk.' };
const MAT = { k: 'mat', label: 'Insulation', opts: [['porc', 'Porcelain'], ['poly', 'Composite (silicone)']], def: () => 'porc' };

/* ---- Bay equipment ------------------------------------------------------------------------ */
export const DEFS = {};
function def(o) { DEFS[o.type] = o; return o; }

def({
  type: 'cb', name: 'Circuit breaker (live tank)', short: 'Circuit breaker', group: 'switch', desig: 'Q0', role: 'series', kind: 'bay',
  params: [
    { k: 'variant', label: 'Pole', opts: [['single', 'I-type, one break'], ['double', 'T-type, two breaks']], def: c => c.Um <= 245 ? 'single' : 'double', tip: 'Live tank SF6 poles: one interrupter on a column up to about 245 kV, two in a T above it from 300 kV.' },
    SUPH,
    { k: 'colH', label: 'Column insulator', unit: 'm', min: 0.3, max: 8, step: 0.05, def: c => r2(c.ins) },
    { k: 'intH', label: 'Interrupter length', unit: 'm', min: 0.3, max: 6, step: 0.05, def: (c, P) => r2(P.variant === 'double' ? c.ins * 0.62 : c.ins * 0.92) },
    { k: 'support', label: SUPPORT.label, opts: SUPPORT.opts, def: c => c.Um <= 170 ? 'common' : 'individual' },
    MAT,
  ],
  len: (P) => P.variant === 'double' ? 2 * (0.35 + P.intH + 0.45) : 1.3,
  build(P, ctx) {
    const g = new Geo(), z0 = P.supH, ri = insR(P.colH), term = [];
    const sup = support(g, ctx, P, [0], z0);
    let reach = 0.25;
    ctx.ph.forEach((y, k) => {
      g.box(0, y, z0, 0.45, 0.45, 0.3, 'cab');
      const z1 = z0 + 0.3, z2 = z1 + P.colH;
      g.ins(0, y, z1, P.colH, ri.r, ri.rc, P.mat);
      if (P.variant === 'double') {
        g.box(0, y, z2, 0.75, 0.55, 0.6, 'alu');
        const zh = z2 + 0.3, e = 0.38 + P.intH, rr = insR(P.intH * 1.4);
        for (const s of [-1, 1]) {
          g.insAx([s * 0.38, y, zh], [s * e, y, zh], rr.r * 1.15, rr.rc * 1.9, P.mat);
          g.cylAx([s * e, y, zh], [s * (e + 0.28), y, zh], 0.17, 'alu');
          g.box(s * (e + 0.42), y, zh - 0.015, 0.22, 0.12, 0.03, 'alu');
          if (ctx.c.Um >= 362) g.sph(s * (e + 0.28), y, zh, 0.2, 'alu');
        }
        term.push({ a: [-(e + 0.53), y, zh], b: [e + 0.53, y, zh] });
        reach = Math.max(reach, rr.r * 1.15);
        ctx.live.push({ k, lowZ: z2, insBase: z1, halfW: Math.max(0.3, rr.r * 1.2) });
      } else {
        g.cyl(0, y, z2, 0.18, 0.32, 'alu');
        const z3 = z2 + 0.32, rr = insR(P.intH);
        g.ins(0, y, z3, P.intH, rr.r * 1.18, rr.rc * 1.8, P.mat);
        const z4 = z3 + P.intH;
        g.cyl(0, y, z4, 0.17, 0.22, 'alu');
        g.box(-0.31, y, z4 + 0.06, 0.28, 0.12, 0.03, 'alu');
        g.box(0.31, y, z2 + 0.12, 0.28, 0.12, 0.03, 'alu');
        if (ctx.c.Um >= 220) g.ring(0, y, z4 + 0.05, 0.32, 0.035);
        term.push({ a: [-0.45, y, z4 + 0.075], b: [0.45, y, z2 + 0.135] });
        ctx.live.push({ k, lowZ: z2, insBase: z1, halfW: Math.max(0.2, rr.r * 1.2, ctx.c.Um >= 220 ? 0.36 : 0) });
      }
      if (P.support === 'individual') cabinet(g, 0.5, y, 0.8, 0.45, 0.4, 0.9);
    });
    if (sup) cabinet(g, 0, sup.y1 + 0.45, 0.7, 0.8, 0.55, 1.4);
    return { prims: g.p, term };
  },
});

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
    const y0 = ctx.ph[0] - 0.6, y1 = ctx.ph[ctx.ph.length - 1] + 0.6;
    for (const x of [-Lt / 2 + 0.25, Lt / 2 - 0.25]) {
      pad(g, x, y0); pad(g, x, y1);
      g.cyl(x, y0, 0.15, 0.1, zt - rt - 0.35, 'steel'); g.cyl(x, y1, 0.15, 0.1, zt - rt - 0.35, 'steel');
      g.box(x, (y0 + y1) / 2, zt - rt - 0.2, 0.2, y1 - y0 + 0.3, 0.2, 'steel');
    }
    ctx.ph.forEach((y, k) => {
      g.cylAx([-Lt / 2, y, zt], [Lt / 2, y, zt], rt, 'tank');
      const ends = [];
      for (const s of [-1, 1]) {
        const b = [s * (Lt / 2 - 0.35), y, zt + rt * 0.85], d = [s * Math.sin(t), 0, Math.cos(t)];
        const p1 = [b[0] + d[0] * 0.4, y, b[2] + d[2] * 0.4];
        g.cylAx(b, p1, 0.27, 'tank');
        const p2 = [p1[0] + d[0] * P.bushL, y, p1[2] + d[2] * P.bushL];
        g.insAx(p1, p2, ri.r * 1.05, ri.rc * 1.6, P.mat);
        const p3 = [p2[0] + d[0] * 0.18, y, p2[2] + d[2] * 0.18];
        g.cylAx(p2, p3, 0.12, 'alu');
        ends.push([p3[0] + s * 0.12, y, p3[2]]);
        if (s < 0) ctx.live.push({ k, lowZ: p2[2], insBase: p1[2], halfW: ri.r * 1.1 });
      }
      term.push({ a: ends[0], b: ends[1] });
    });
    cabinet(g, 0, y1 + 0.5, 0.6, 1.0, 0.6, 1.6);
    return { prims: g.p, term };
  },
});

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
    MAT,
  ],
  len: P => P.variant === 'pg' ? 1.2 : P.A + 0.9,
  build(P, ctx) {
    const g = new Geo(), c = ctx.c, z0 = P.supH, C = P.insH, A = P.A, ri = insR(C), term = [];
    const big = c.Um >= 300;
    if (P.variant === 'pg') {
      const dx = ctx.link ? ctx.link.dx : ctx.ph.map(() => 0);
      support(g, ctx, Object.assign({}, P, { support: 'individual' }), [0], z0, dx);
      ctx.ph.forEach((y, k) => {
        const x = dx[k];
        g.box(x, y, z0, 0.6, 0.6, 0.25, 'cab');
        g.ins(x, y, z0 + 0.25, C, ri.r, ri.rc, P.mat);
        const zh = z0 + 0.25 + C;
        g.box(x, y, zh, 0.65, 0.45, 0.42, 'alu');
        const zb = zh + 0.42, zc = ctx.link ? ctx.link.z - 0.1 : zb + 2.4;
        const zm = (zb + zc) / 2, w = Math.min(0.95, Math.max(0.3, (zc - zb) / 3));
        for (const s of [-1, 1]) g.tube([[x + s * 0.12, y, zb], [x + s * w, y, zm], [x + s * 0.12, y, zc - 0.1]], 0.04, 'alu');
        g.box(x, y, zc - 0.12, 1.0, 0.14, 0.08, 'alu');
        g.box(x + 0.45, y, zh + 0.15, 0.3, 0.12, 0.03, 'alu');
        term.push({ a: [x, y, zc], b: [x + 0.6, y, zh + 0.165] });
        ctx.live.push({ k, lowZ: zh, insBase: z0 + 0.25, halfW: 0.35, reach: 0.5 });
      });
      return { prims: g.p, term };
    }
    const cols = P.variant === 'db' ? [-A / 2, 0, A / 2] : [-A / 2, A / 2];
    const sup = P.support === 'individual' ? null : support(g, ctx, P, [-A / 2, A / 2], z0 - 0.05);
    ctx.ph.forEach((y, k) => {
      if (P.support === 'individual') {
        pedestal(g, 0, y, z0 - 0.25);
        g.box(0, y, z0 - 0.25, A + 0.3, 0.22, 0.2, 'steel');
      }
      g.box(0, y, z0, A + 0.5, 0.18, 0.18, 'steel');
      const zi = z0 + 0.32, zt = zi + C, zb = zt + 0.2;
      for (const x of cols) {
        g.cyl(x, y, z0 + 0.18, 0.13, 0.14, 'cab');
        g.ins(x, y, zi, C, ri.r, ri.rc, P.mat);
        g.cyl(x, y, zt, 0.11, 0.15, 'alu');
        if (big) g.ring(x, y, zb, 0.3, 0.035);
      }
      let reach = A / 2 + 0.1;
      if (P.variant === 'db') {
        g.tube([[-A / 2 + 0.08, y, zb], [A / 2 - 0.08, y, zb]], 0.04, 'alu');
        for (const s of [-1, 1]) g.box(s * A / 2, y, zb - 0.07, 0.2, 0.14, 0.14, 'alu');
        reach = A / 2;
      } else if (P.variant === 'vb') {
        g.box(-A / 2, y, zb - 0.08, 0.34, 0.24, 0.24, 'alu');
        g.tube([[-A / 2, y, zb], [A / 2 - 0.05, y, zb]], 0.04, 'alu');
        g.box(A / 2, y, zb - 0.07, 0.2, 0.14, 0.14, 'alu');
        reach = 0.2;
      } else {
        g.tube([[-A / 2, y, zb], [-0.07, y, zb]], 0.038, 'alu');
        g.tube([[0.07, y, zb], [A / 2, y, zb]], 0.038, 'alu');
        g.box(0, y, zb - 0.07, 0.24, 0.15, 0.14, 'alu');
      }
      for (const s of [-1, 1]) g.box(s * (A / 2 + 0.21), y, zt + 0.04, 0.26, 0.12, 0.03, 'alu');
      const esSides = P.es === 'both' ? [-1, 1] : P.es === 'a' ? [-1] : P.es === 'b' ? [1] : [];
      for (const s of esSides) {
        const xh = s * (A / 2 + 0.33);
        g.box(xh, y, z0 + 0.05, 0.22, 0.22, 0.22, 'cab');
        g.tube([[xh, y + 0.17, z0 + 0.3], [xh - s * Math.min(C * 0.9, A + 0.2), y + 0.17, z0 + 0.3]], 0.03, 'alu');
        g.box(s * (A / 2 + 0.05), y + 0.12, zt - 0.05, 0.12, 0.12, 0.12, 'alu');
      }
      term.push({ a: [-(A / 2 + 0.34), y, zt + 0.055], b: [A / 2 + 0.34, y, zt + 0.055] });
      ctx.live.push({ k, lowZ: zt, insBase: zi, halfW: big ? 0.34 : 0.15, reach, top: P.variant === 'vb' ? zt + A : zb });
    });
    if (sup) {
      cabinet(g, -A / 2, sup.y1 + 0.42, 0.8, 0.5, 0.4, 0.9);
      if (P.es !== 'none') cabinet(g, A / 2, sup.y1 + 0.42, 0.8, 0.5, 0.4, 0.9);
    }
    return { prims: g.p, term };
  },
});

def({
  type: 'es', name: 'Earthing switch', short: 'Earthing switch', group: 'switch', desig: 'Q8', role: 'shunt', kind: 'bay',
  params: [SUPH, { k: 'insH', label: 'Insulator height', unit: 'm', min: 0.3, max: 6, step: 0.05, def: c => r2(c.ins) },
    { k: 'support', label: SUPPORT.label, opts: SUPPORT.opts, def: () => 'common' }, MAT],
  len: P => 0.9 + P.insH * 0.85,
  build(P, ctx) {
    const g = new Geo(), z0 = P.supH, ri = insR(P.insH), term = [];
    support(g, ctx, P, [0], z0);
    ctx.ph.forEach((y, k) => {
      g.box(0.15, y, z0, 0.7, 0.18, 0.18, 'steel');
      g.ins(0, y, z0 + 0.18, P.insH, ri.r, ri.rc, P.mat);
      const zt = z0 + 0.18 + P.insH;
      g.box(0, y, zt, 0.24, 0.18, 0.16, 'alu');
      g.box(0.42, y, z0 + 0.05, 0.2, 0.2, 0.2, 'cab');
      g.tube([[0.42, y + 0.16, z0 + 0.3], [0.42 + P.insH * 0.85, y + 0.16, z0 + 0.3]], 0.03, 'alu');
      term.push({ t: [0, y, zt + 0.16] });
      ctx.live.push({ k, lowZ: zt, insBase: z0 + 0.18, halfW: 0.15 });
    });
    return { prims: g.p, term };
  },
});

def({
  type: 'ct', name: 'Current transformer', short: 'Current transformer', group: 'instr', desig: 'T1', role: 'series', kind: 'bay',
  params: [
    { k: 'variant', label: 'Design', opts: [['head', 'Top core (head)'], ['tank', 'Hairpin (tank)']], def: () => 'head', tip: '' , tipOpts: {
      head: 'The cores sit in a head on top of the insulator, with the primary terminals on either side of it.',
      tank: 'The cores sit in a tank at the bottom; the primary conductor runs down the insulator and back in a hairpin.' } },
    SUPH,
    { k: 'insH', label: 'Insulator height', unit: 'm', min: 0.3, max: 7, step: 0.05, def: c => r2(c.ins * 1.02) },
    { k: 'headD', label: 'Head diameter', unit: 'm', min: 0.2, max: 2, step: 0.05, def: (c, P) => r2(P.variant === 'tank' ? 0.44 : 0.5 + 0.0012 * c.Um) },
    { k: 'support', label: SUPPORT.label, opts: SUPPORT.opts, def: c => c.Um <= 170 ? 'common' : 'individual' },
    MAT,
  ],
  len: P => P.headD + 0.9,
  build(P, ctx) {
    const g = new Geo(), c = ctx.c, z0 = P.supH, ri = insR(P.insH), term = [], Rh = P.headD / 2;
    support(g, ctx, P, [0], z0);
    ctx.ph.forEach((y, k) => {
      let zb, zc;
      if (P.variant === 'tank') {
        g.cyl(0, y, z0, 0.42, 0.95, 'tank'); zb = z0 + 0.95;
        g.ins(0, y, zb, P.insH, ri.r, ri.rc, P.mat); zc = zb + P.insH;
        g.cyl(0, y, zc, Rh, 0.36, 'alu');
        const zm = zc + 0.2;
        for (const s of [-1, 1]) g.box(s * (Rh + 0.13), y, zm - 0.06, 0.26, 0.12, 0.12, 'alu');
        term.push({ a: [-(Rh + 0.27), y, zm], b: [Rh + 0.27, y, zm] });
      } else {
        g.box(0, y, z0, 0.55, 0.55, 0.45, 'tank'); zb = z0 + 0.45;
        g.ins(0, y, zb, P.insH, ri.r, ri.rc, P.mat); zc = zb + P.insH;
        const Hh = 0.5 + 0.0012 * c.Um;
        g.cyl(0, y, zc, Rh, Hh, 'tank');
        g.cyl(0, y, zc + Hh, Rh * 0.62, 0.22, 'alu');
        g.sph(0, y, zc + Hh + 0.22, Rh * 0.5, 'alu');
        const zm = zc + Hh * 0.55;
        for (const s of [-1, 1]) g.box(s * (Rh + 0.13), y, zm - 0.06, 0.26, 0.12, 0.12, 'alu');
        term.push({ a: [-(Rh + 0.27), y, zm], b: [Rh + 0.27, y, zm] });
      }
      ctx.live.push({ k, lowZ: zc, insBase: zb, halfW: Rh });
    });
    return { prims: g.p, term };
  },
});

def({
  type: 'vt', name: 'Voltage transformer (inductive)', short: 'Voltage transformer', group: 'instr', desig: 'T5', role: 'shunt', kind: 'bay',
  params: [SUPH, { k: 'insH', label: 'Insulator height', unit: 'm', min: 0.3, max: 7, step: 0.05, def: c => r2(c.ins * 1.02) },
    { k: 'support', label: SUPPORT.label, opts: SUPPORT.opts, def: c => c.Um <= 170 ? 'common' : 'individual' }, MAT],
  len: () => 1.1,
  build(P, ctx) {
    const g = new Geo(), z0 = P.supH, ri = insR(P.insH), term = [];
    support(g, ctx, P, [0], z0);
    ctx.ph.forEach((y, k) => {
      g.cyl(0, y, z0, 0.38, 0.65, 'tank');
      g.ins(0, y, z0 + 0.65, P.insH, ri.r, ri.rc, P.mat);
      const zt = z0 + 0.65 + P.insH;
      g.cyl(0, y, zt, 0.17, 0.25, 'alu');
      g.cyl(0, y, zt + 0.25, 0.03, 0.12, 'alu');
      term.push({ t: [0, y, zt + 0.37] });
      ctx.live.push({ k, lowZ: zt, insBase: z0 + 0.65, halfW: 0.2 });
    });
    return { prims: g.p, term };
  },
});

def({
  type: 'cvt', name: 'Capacitor voltage transformer', short: 'Capacitor VT', group: 'instr', desig: 'T5', role: 'shunt', kind: 'bay',
  params: [SUPH,
    { k: 'stackH', label: 'Capacitor stack height', unit: 'm', min: 0.4, max: 9, step: 0.05, def: c => r2(c.ins * 1.2) },
    { k: 'units', label: 'Capacitor units', min: 1, max: 5, step: 1, def: c => c.Um <= 170 ? 1 : c.Um <= 300 ? 2 : 3 },
    { k: 'support', label: SUPPORT.label, opts: SUPPORT.opts, def: c => c.Um <= 170 ? 'common' : 'individual' }, MAT],
  len: () => 1.2,
  build(P, ctx) {
    const g = new Geo(), c = ctx.c, z0 = P.supH, term = [], n = Math.max(1, Math.round(P.units));
    support(g, ctx, P, [0], z0);
    const uh = P.stackH / n, ri = insR(uh * 1.6);
    ctx.ph.forEach((y, k) => {
      g.box(0, y, z0, 0.75, 0.6, 0.75, 'tank');
      let z = z0 + 0.75;
      for (let i = 0; i < n; i++) {
        g.ins(0, y, z, uh - 0.07, ri.r, ri.rc * 1.4, P.mat);
        g.cyl(0, y, z + uh - 0.07, ri.rc * 1.9, 0.07, 'alu');
        z += uh;
      }
      g.cyl(0, y, z, 0.18, 0.2, 'alu');
      g.cyl(0, y, z + 0.2, 0.03, 0.12, 'alu');
      if (c.Um >= 300) g.ring(0, y, z - 0.2, 0.36, 0.035);
      term.push({ t: [0, y, z + 0.32] });
      ctx.live.push({ k, lowZ: z, insBase: z0 + 0.75, halfW: c.Um >= 300 ? 0.4 : 0.22 });
    });
    return { prims: g.p, term };
  },
});

def({
  type: 'sa', name: 'Surge arrester', short: 'Surge arrester', group: 'protect', desig: 'F1', role: 'shunt', kind: 'bay',
  params: [SUPH,
    { k: 'h', label: 'Arrester height', unit: 'm', min: 0.3, max: 9, step: 0.05, def: c => r2(c.ins * 1.15), tip: 'Grows with the rated voltage Ur the arrester is chosen for (about 0.8 Um on an earthed system).' },
    { k: 'units', label: 'Stacked units', min: 1, max: 6, step: 1, def: c => c.Um <= 72.5 ? 1 : c.Um <= 170 ? 2 : c.Um <= 300 ? 3 : 4 },
    { k: 'support', label: SUPPORT.label, opts: SUPPORT.opts, def: c => c.Um <= 170 ? 'common' : 'individual' },
    { k: 'mat', label: 'Housing', opts: [['poly', 'Composite (silicone)'], ['porc', 'Porcelain']], def: () => 'poly' }],
  len: () => 1.0,
  build(P, ctx) {
    const g = new Geo(), c = ctx.c, z0 = P.supH, term = [], n = Math.max(1, Math.round(P.units));
    support(g, ctx, P, [0], z0);
    const uh = P.h / n, ri = insR(uh * 1.3);
    ctx.ph.forEach((y, k) => {
      g.box(0, y, z0, 0.42, 0.42, 0.16, 'cab');
      let z = z0 + 0.16;
      for (let i = 0; i < n; i++) {
        g.ins(0, y, z, uh - 0.05, ri.r, ri.rc * 1.5, P.mat);
        g.cyl(0, y, z + uh - 0.05, ri.rc * 1.9, 0.05, 'alu');
        z += uh;
      }
      g.cyl(0, y, z, 0.14, 0.1, 'alu');
      g.cyl(0, y, z + 0.1, 0.025, 0.12, 'alu');
      const Rg = 0.2 + 0.0009 * c.Um;
      if (c.Um >= 220) g.ring(0, y, z - Math.min(0.5, uh * 0.5), Rg, 0.035);
      g.box(0.28, y, Math.min(1.7, z0 - 0.5), 0.16, 0.1, 0.22, 'cab');
      g.tube([[0.15, y, z0 + 0.05], [0.28, y, z0 - 0.1], [0.28, y, Math.min(1.7, z0 - 0.5) + 0.22]], 0.012, 'cu');
      term.push({ t: [0, y, z + 0.22] });
      ctx.live.push({ k, lowZ: z, insBase: z0 + 0.16, halfW: c.Um >= 220 ? Rg + 0.04 : ri.r });
    });
    return { prims: g.p, term };
  },
});

def({
  type: 'lt', name: 'Line trap', short: 'Line trap', group: 'protect', desig: 'L1', role: 'series', kind: 'bay',
  params: [SUPH,
    { k: 'insH', label: 'Pedestal insulators', unit: 'm', min: 0.3, max: 6, step: 0.05, def: c => r2(c.ins) },
    { k: 'coilD', label: 'Coil diameter', unit: 'm', min: 0.4, max: 3, step: 0.05, def: c => r2(0.9 + 0.0024 * c.Um) },
    { k: 'coilH', label: 'Coil height', unit: 'm', min: 0.3, max: 3, step: 0.05, def: c => r2(0.9 + 0.003 * c.Um) },
    MAT],
  len: P => P.coilD + 0.7,
  build(P, ctx) {
    const g = new Geo(), z0 = P.supH, term = [], R = P.coilD / 2, ri = insR(P.insH);
    ctx.ph.forEach((y, k) => {
      pedestal(g, 0, y, z0);
      for (let i = 0; i < 3; i++) {
        const a = Math.PI / 2 + i * 2 * Math.PI / 3;
        g.ins(Math.cos(a) * R * 0.55, y + Math.sin(a) * R * 0.55, z0, P.insH, ri.r * 0.8, ri.rc * 0.8, P.mat);
      }
      const zc = z0 + P.insH;
      g.cyl(0, y, zc, R * 0.9, 0.06, 'alu');
      g.cyl(0, y, zc + 0.06, R, P.coilH, 'coil');
      g.ring(0, y, zc + 0.06 + P.coilH, R, 0.035);
      g.box(-(R + 0.1), y, zc + P.coilH, 0.24, 0.12, 0.03, 'alu');
      g.box(R + 0.1, y, zc + 0.02, 0.24, 0.12, 0.03, 'alu');
      term.push({ a: [-(R + 0.22), y, zc + P.coilH + 0.015], b: [R + 0.22, y, zc + 0.035] });
      ctx.live.push({ k, lowZ: zc, insBase: z0, halfW: R + 0.04 });
    });
    return { prims: g.p, term };
  },
});

def({
  type: 'pi', name: 'Post insulator support', short: 'Post insulator', group: 'bus', desig: 'P1', role: 'support', kind: 'bay',
  params: [SUPH, { k: 'insH', label: 'Insulator height', unit: 'm', min: 0.3, max: 6, step: 0.05, def: c => r2(c.ins) },
    { k: 'support', label: SUPPORT.label, opts: SUPPORT.opts, def: () => 'individual' }, MAT],
  len: () => 0.9,
  build(P, ctx) {
    const g = new Geo(), z0 = P.supH, ri = insR(P.insH), term = [];
    support(g, ctx, P, [0], z0);
    ctx.ph.forEach((y, k) => {
      g.ins(0, y, z0, P.insH, ri.r, ri.rc, P.mat);
      const zt = z0 + P.insH;
      g.box(0, y, zt, 0.32, 0.16, 0.1, 'alu');
      const t = [0, y, zt + 0.1];
      term.push({ a: t, b: t, t });
      ctx.live.push({ k, lowZ: zt, insBase: z0, halfW: 0.16 });
    });
    return { prims: g.p, term };
  },
});

def({
  type: 'cse', name: 'Cable sealing end', short: 'Cable sealing end', group: 'line', desig: 'X1', role: 'end', kind: 'bay',
  params: [SUPH, { k: 'insH', label: 'Termination height', unit: 'm', min: 0.3, max: 8, step: 0.05, def: c => r2(c.ins * 1.25) },
    { k: 'support', label: SUPPORT.label, opts: SUPPORT.opts, def: () => 'common' }, MAT],
  len: () => 1.2,
  build(P, ctx) {
    const g = new Geo(), z0 = P.supH, ri = insR(P.insH), term = [];
    support(g, ctx, P, [0], z0);
    ctx.ph.forEach((y, k) => {
      g.cyl(0, y, z0, 0.26, 0.32, 'tank');
      g.ins(0, y, z0 + 0.32, P.insH, ri.r * 1.15, ri.rc * 1.6, P.mat);
      const zt = z0 + 0.32 + P.insH;
      g.cyl(0, y, zt, 0.15, 0.15, 'alu');
      g.cyl(0, y, zt + 0.15, 0.03, 0.12, 'alu');
      g.tube([[0, y, z0], [0.32, y, z0 - 0.4], [0.32, y, 0], [0.32, y, -0.6]], 0.05, 'cable');
      term.push({ t: [0, y, zt + 0.27], a: [0, y, zt + 0.27], b: [0, y, zt + 0.27] });
      ctx.live.push({ k, lowZ: zt, insBase: z0 + 0.32, halfW: ri.r * 1.2 });
    });
    return { prims: g.p, term };
  },
});

def({
  type: 'gantry', name: 'Line entry gantry', short: 'Line gantry', group: 'line', desig: 'G1', role: 'end', kind: 'bay',
  params: [
    { k: 'beamZ', label: 'Beam height', unit: 'm', min: 4, max: 40, step: 0.1, def: c => c.spanZ },
    { k: 'peak', label: 'Earthwire peak', unit: 'm', min: 0, max: 10, step: 0.1, def: c => r2(2 + c.Um / 200), tip: 'How far the columns rise above the beam to carry the overhead earthwire that shields the bay from lightning.' },
    { k: 'style', label: 'Structure', opts: [['lattice', 'Lattice steel'], ['tubular', 'Tubular steel']], def: () => 'lattice' },
    { k: 'strL', label: 'Tension string length', unit: 'm', min: 0.5, max: 8, step: 0.05, def: c => r2(1.2 + 0.0065 * c.Um) },
    { k: 'stub', label: 'Line shown beyond', unit: 'm', min: 0, max: 60, step: 1, def: () => 12, tip: 'Length of the incoming line drawn past the gantry, towards the first tower outside the drawing.' },
  ],
  len: () => 1.2,
  build(P, ctx) {
    const g = new Geo(), c = ctx.c, W = ctx.W, Z = P.beamZ, top = Z + P.peak, term = [];
    const cw = Math.min(1.4, Math.max(0.6, 0.5 + 0.0016 * c.Um));
    for (const yc of [-W / 2, W / 2]) {
      pad(g, 0, yc, cw + 0.6);
      if (P.style === 'tubular') g.cyl(0, yc, 0.15, 0.16 + 0.004 * Z, top - 0.15, 'steel', 0.12);
      else g.lat([0, yc, 0.15], [0, yc, top], cw);
    }
    if (P.style === 'tubular') g.cylAx([0, -W / 2, Z], [0, W / 2, Z], 0.14, 'steel');
    else g.lat([0, -W / 2, Z], [0, W / 2, Z], Math.max(0.6, cw * 0.8));
    const e = P.strL, zs = Z - 0.45;
    ctx.ph.forEach((y, k) => {
      g.insAx([0.3, y, zs], [0.3 + e, y, zs - 0.1], 0.14, 0.03, 'glass');
      const p0 = [0.3 + e, y, zs - 0.1];
      if (P.stub > 0) g.tube([p0, [p0[0] + P.stub * 0.5, y, p0[2] - Math.min(1.5, P.stub * 0.05)], [p0[0] + P.stub, y, p0[2] - Math.min(2.5, P.stub * 0.1)]], c.cond / 2);
      g.tube([[0.3, y, zs], [0.12, y, zs - 0.25]], c.cond / 2);
      term.push({ t: [0.12, y, zs - 0.25] });
      ctx.live.push({ k, lowZ: zs - 0.25, insBase: null, halfW: 0.2 });
    });
    if (P.peak > 0 && P.stub > 0) for (const yc of [-W / 2, W / 2]) g.tube([[0, yc, top], [P.stub, yc * 0.8, top - 0.6]], 0.006, 'steelw');
    return { prims: g.p, term };
  },
});

/* ---- Site items, placed anywhere on the site --------------------------------------------- */

// Depth that makes the bund hold 110% of the oil (at least 0.9 m), from the same outline build() draws.
function bundDepth(P) {
  const radD = P.radN > 0 ? 1.15 : 0, bx = P.W / 2 + 0.6 + P.bundM, by = P.L / 2 + radD + 0.5 + P.bundM;
  const area = 4 * bx * by - (P.W + 1.2) * (P.L + 2 * radD + 1.0);
  return r2(Math.min(3, Math.max(0.9, Math.ceil(1.1 * P.oil / 1000 / Math.max(area, 1) * 20) / 20)));
}
// Bushing spacing that keeps the phase to phase clearance between terminals.
function bushGap(kv) { const k = classOf(kv), n = clearanceN(k.Um, k.LI, k.SI); return n.pp / 1000 + 0.3; }
function txDefaults(mva) {
  const L = 2.3 * Math.pow(mva, 0.25);
  return { L: r2(L), W: r2(0.45 * L + 0.4), H: r2(1.5 + 0.36 * L), oil: Math.round(1400 * Math.pow(mva, 0.7) / 100) * 100 };
}
function bushing(g, x, y, z, kv, lenMul = 1.1, mat = 'porc') {
  const L = classOf(kv).ins * lenMul + 0.25, ri = insR(L);
  g.cyl(x, y, z, 0.2 + kv / 1500, 0.3, 'tank');
  g.ins(x, y, z + 0.3, L, ri.r * 1.05, ri.rc * 1.5, mat);
  const zt = z + 0.3 + L;
  g.cyl(x, y, zt, 0.1, 0.12, 'alu');
  g.cyl(x, y, zt + 0.12, 0.03, 0.12, 'alu');
  if (kv >= 220) g.ring(x, y, zt - 0.05, 0.3, 0.035);
  return [x, y, zt + 0.24];
}

def({
  type: 'tx', name: 'Power transformer', short: 'Power transformer', group: 'tx', desig: 'TR1', kind: 'item',
  params: [
    { k: 'mva', label: 'Rating', unit: 'MVA', min: 1, max: 2000, step: 1, def: () => 60 },
    { k: 'hv', label: 'HV winding', unit: 'kV', min: 6, max: 800, step: 1, def: c => c.kv || 132 },
    { k: 'lv', label: 'LV winding', unit: 'kV', min: 0.4, max: 500, step: 0.1, def: () => 33 },
    { k: 'vector', label: 'Vector group', text: true, def: () => 'YNd1' },
    { k: 'cooling', label: 'Cooling', opts: [['ONAN', 'ONAN'], ['ONAF', 'ONAN/ONAF'], ['OFAF', 'OFAF']], def: () => 'ONAF', tip: 'Oil natural, air natural (ONAN); fans added for the higher rating (ONAF); pumped oil and forced air (OFAF).' },
    { k: 'L', label: 'Tank length', unit: 'm', min: 1, max: 20, step: 0.05, def: (c, P) => txDefaults(P.mva).L },
    { k: 'W', label: 'Tank width', unit: 'm', min: 0.8, max: 8, step: 0.05, def: (c, P) => txDefaults(P.mva).W },
    { k: 'H', label: 'Tank height', unit: 'm', min: 0.8, max: 8, step: 0.05, def: (c, P) => txDefaults(P.mva).H },
    { k: 'hvS', label: 'HV bushing spacing', unit: 'm', min: 0.3, max: 6, step: 0.05, def: (c, P) => r2(Math.min(txDefaults(P.mva).L / 2 - 0.9, Math.max(0.45 + P.hv / 160, bushGap(P.hv)))), tip: 'Centre to centre of the HV bushings. The default keeps the phase to phase clearance N between their terminals.' },
    { k: 'lvS', label: 'LV bushing spacing', unit: 'm', min: 0.2, max: 4, step: 0.05, def: (c, P) => r2(Math.min(txDefaults(P.mva).L / 2 - 0.7, Math.max(0.35 + P.lv / 140, bushGap(P.lv)))) },
    { k: 'oil', label: 'Oil volume', unit: 'L', min: 0, max: 300000, step: 100, def: (c, P) => txDefaults(P.mva).oil, tip: 'Sets the fire separation IEC 61936-1 asks for (3 m from 1000 L up to 15 m from 45000 L) and the oil containment the bund must hold.' },
    { k: 'radN', label: 'Radiator banks per end', min: 0, max: 6, step: 1, def: (c, P) => P.mva < 10 ? 1 : P.mva < 100 ? 2 : 3 },
    { k: 'bundM', label: 'Bund margin', unit: 'm', min: 0, max: 6, step: 0.1, def: () => 1.5, tip: 'Distance from the transformer (radiators included) to the inside of the bund wall.' },
    { k: 'bundD', label: 'Bund depth', unit: 'm', min: 0, max: 3, step: 0.05, def: (c, P) => bundDepth(P), tip: 'Effective depth of the oil containment pit under the stone fill. The default holds 110% of the oil, and at least 0.9 m.' },
    { k: 'fw', label: 'Fire walls', opts: [['none', 'None'], ['l', 'One end (−y)'], ['r', 'Other end (+y)'], ['both', 'Both ends']], def: () => 'none' },
    { k: 'fwH', label: 'Fire wall height', unit: 'm', min: 1, max: 20, step: 0.1, def: (c, P) => r2(0.3 + P.H + 2.2), when: P => P.fw !== 'none' },
  ],
  build(P) {
    const g = new Geo(), L = P.L, W = P.W, H = P.H, zp = 0.35, zc = zp + H + 0.08, term = {};
    const radD = P.radN > 0 ? 1.15 : 0;
    g.box(0, 0, 0, W + 1.2, L + 2 * radD + 1.0, zp, 'conc');
    g.box(0, 0, zp, W, L, H, 'tank');
    g.box(0, 0, zp + H, W + 0.12, L + 0.12, 0.08, 'tank');
    term.hv = [-1, 0, 1].map(i => bushing(g, W / 2 - 0.45, i * P.hvS, zc, P.hv, 1.12));
    term.lv = [-1, 0, 1].map(i => bushing(g, -W / 2 + 0.4, i * P.lvS, zc, P.lv, 1.2));
    term.n = bushing(g, W / 2 - 0.45, -(P.hvS + 0.75), zc, Math.min(P.hv * 0.3, 72.5), 0.7);
    // Conservator over the +y end, its pipe and brackets
    const cd = 0.75 + P.mva / 900, cz = zc + 1.2 + cd / 2, cy = L / 2 - 0.35;
    g.cylAx([-W * 0.42, cy, cz], [W * 0.42, cy, cz], cd / 2, 'tank');
    for (const s of [-1, 1]) g.cyl(s * W * 0.3, cy, zc, 0.05, cz - zc - cd / 2 + 0.05, 'tank');
    g.tube([[0, cy, cz - cd / 2], [0, cy - 0.8, zc + 0.2], [0, cy - 1.1, zc]], 0.04, 'tank');
    // Radiator banks on both ends, fans under them when air is forced
    if (P.radN > 0) for (const s of [-1, 1]) {
      const bw = (W * 0.9) / P.radN;
      for (let b = 0; b < P.radN; b++) {
        const xb = -W * 0.45 + bw * (b + 0.5);
        g.cylAx([xb, s * L / 2, zp + H * 0.85], [xb, s * (L / 2 + 0.3), zp + H * 0.85], 0.06, 'tank');
        g.cylAx([xb, s * L / 2, zp + 0.35], [xb, s * (L / 2 + 0.3), zp + 0.35], 0.06, 'tank');
        const nf = Math.max(4, Math.round(bw / 0.07) - 1);
        for (let f = 0; f < nf; f++) g.box(xb - bw / 2 + 0.06 + f * (bw - 0.12) / Math.max(1, nf - 1), s * (L / 2 + 0.3 + radD / 2 - 0.1), zp + 0.2, 0.03, radD - 0.2, H * 0.78, 'rad');
        if (P.cooling !== 'ONAN') g.cyl(xb, s * (L / 2 + 0.3 + radD / 2 - 0.1), zp + 0.02, bw * 0.32, 0.16, 'cab');
      }
    }
    g.box(-W / 2 - 0.3, -L * 0.22, zp + 0.5, 0.5, 0.9, 1.4, 'cab');
    // Bund wall and stone fill
    const bx = W / 2 + 0.6 + P.bundM, by = L / 2 + radD + 0.5 + P.bundM, wt = 0.2, wh = 0.3;
    g.box(0, by + wt / 2, 0, 2 * bx + 2 * wt, wt, wh, 'conc'); g.box(0, -by - wt / 2, 0, 2 * bx + 2 * wt, wt, wh, 'conc');
    g.box(bx + wt / 2, 0, 0, wt, 2 * by, wh, 'conc'); g.box(-bx - wt / 2, 0, 0, wt, 2 * by, wh, 'conc');
    g.box(0, 0, 0, 2 * bx, 2 * by, 0.05, 'stone');
    const fws = P.fw === 'both' ? [-1, 1] : P.fw === 'l' ? [-1] : P.fw === 'r' ? [1] : [];
    for (const s of fws) g.box(0, s * (by + wt + 0.5), 0, 2 * bx + 1.2, 0.3, P.fwH, 'wall');
    const tops = term.hv.concat(term.lv).map(t => t[2]);
    return { prims: g.p, term, bund: { bx, by, area: 4 * bx * by - (W + 1.2) * (L + 2 * radD + 1.0) }, lowZ: Math.min(...tops) - 0.3, foot: { x: W / 2 + 0.6, y: L / 2 + radD + 0.5 } };
  },
});

def({
  type: 'reactor', name: 'Shunt reactor', short: 'Shunt reactor', group: 'tx', desig: 'R1', kind: 'item',
  params: [
    { k: 'mvar', label: 'Rating', unit: 'Mvar', min: 1, max: 500, step: 1, def: () => 50 },
    { k: 'hv', label: 'Voltage', unit: 'kV', min: 6, max: 800, step: 1, def: c => c.kv || 275 },
    { k: 'oil', label: 'Oil volume', unit: 'L', min: 0, max: 200000, step: 100, def: (c, P) => Math.round(1000 * Math.pow(P.mvar, 0.7) / 100) * 100 },
  ],
  build(P) {
    const g = new Geo(), L = 1.8 * Math.pow(P.mvar, 0.25) + 1, W = 0.5 * L + 0.4, H = 1.6 + 0.3 * L, zp = 0.35, zc = zp + H + 0.08;
    g.box(0, 0, 0, W + 1.2, L + 2.6, zp, 'conc');
    g.box(0, 0, zp, W, L, H, 'tank');
    g.box(0, 0, zp + H, W + 0.12, L + 0.12, 0.08, 'tank');
    const s = Math.min(L / 2 - 0.8, 0.5 + P.hv / 160);
    const hv = [-1, 0, 1].map(i => bushing(g, 0.2, i * s, zc, P.hv, 1.12));
    for (const sg of [-1, 1]) for (let f = 0; f < 12; f++) g.box(-W * 0.4 + f * W * 0.8 / 11, sg * (L / 2 + 0.6), zp + 0.2, 0.03, 0.9, H * 0.78, 'rad');
    const bx = W / 2 + 2.1, by = L / 2 + 2.6;
    g.box(0, 0, 0, 2 * bx, 2 * by, 0.05, 'stone');
    g.box(0, by + 0.1, 0, 2 * bx + 0.4, 0.2, 0.3, 'conc'); g.box(0, -by - 0.1, 0, 2 * bx + 0.4, 0.2, 0.3, 'conc');
    g.box(bx + 0.1, 0, 0, 0.2, 2 * by, 0.3, 'conc'); g.box(-bx - 0.1, 0, 0, 0.2, 2 * by, 0.3, 'conc');
    return { prims: g.p, term: { hv }, bund: { bx, by, area: 4 * bx * by - (W + 1.2) * (L + 2.6) }, lowZ: Math.min(...hv.map(t => t[2])) - 0.3, foot: { x: W / 2 + 0.6, y: L / 2 + 1.3 } };
  },
});

def({
  type: 'bld', name: 'Control building', short: 'Control building', group: 'site', desig: 'B1', kind: 'item',
  params: [
    { k: 'L', label: 'Length', unit: 'm', min: 3, max: 120, step: 0.5, def: () => 24 },
    { k: 'W', label: 'Width', unit: 'm', min: 2, max: 60, step: 0.5, def: () => 10 },
    { k: 'H', label: 'Height', unit: 'm', min: 2.5, max: 20, step: 0.1, def: () => 4.5 },
    { k: 'label', label: 'Name on the drawing', text: true, def: () => 'Control and relay building' },
  ],
  build(P) {
    const g = new Geo(), L = P.L, W = P.W, H = P.H;
    g.box(0, 0, 0, L + 0.6, W + 0.6, 0.3, 'conc');
    g.box(0, 0, 0.3, L, W, H - 0.3, 'bld');
    g.box(0, 0, H, L + 0.4, W + 0.4, 0.25, 'roof');
    for (const x of [-L / 2 + 2, L / 2 - 2]) g.box(x, -W / 2 - 0.03, 0.3, 1.8, 0.08, 2.4, 'door');
    for (let x = -L / 2 + 4.5; x < L / 2 - 3.5; x += 3.5) g.box(x, -W / 2 - 0.02, 1.3, 1.4, 0.05, 1.1, 'glass');
    g.box(L / 4, W / 4, H + 0.25, 1.4, 1.0, 0.6, 'cab');
    return { prims: g.p, term: {} };
  },
});

def({
  type: 'kiosk', name: 'Marshalling kiosk', short: 'Kiosk', group: 'site', desig: 'K1', kind: 'item',
  params: [{ k: 'L', label: 'Width', unit: 'm', min: 0.4, max: 6, step: 0.05, def: () => 1.2 },
    { k: 'W', label: 'Depth', unit: 'm', min: 0.3, max: 3, step: 0.05, def: () => 0.6 },
    { k: 'H', label: 'Height', unit: 'm', min: 0.5, max: 3.5, step: 0.05, def: () => 1.9 }],
  build(P) { const g = new Geo(); g.box(0, 0, 0, P.L + 0.4, P.W + 0.4, 0.2, 'conc'); g.box(0, 0, 0.2, P.L, P.W, P.H, 'cab'); return { prims: g.p, term: {} }; },
});

def({
  type: 'fw', name: 'Fire wall', short: 'Fire wall', group: 'site', desig: 'FW1', kind: 'item',
  params: [{ k: 'L', label: 'Length', unit: 'm', min: 1, max: 40, step: 0.1, def: () => 10 },
    { k: 'T', label: 'Thickness', unit: 'm', min: 0.1, max: 1, step: 0.05, def: () => 0.3 },
    { k: 'H', label: 'Height', unit: 'm', min: 1, max: 20, step: 0.1, def: () => 7 }],
  build(P) { const g = new Geo(); g.box(0, 0, 0, P.L + 0.6, P.T + 0.6, 0.2, 'conc'); g.box(0, 0, 0, P.L, P.T, P.H, 'wall'); return { prims: g.p, term: {} }; },
});

def({
  type: 'mast', name: 'Lightning mast', short: 'Lightning mast', group: 'site', desig: 'LM1', kind: 'item',
  params: [{ k: 'h', label: 'Height', unit: 'm', min: 5, max: 60, step: 0.5, def: c => Math.round((c.spanZ || 12) + 10) },
    { k: 'style', label: 'Structure', opts: [['lattice', 'Lattice steel'], ['tubular', 'Tubular steel']], def: () => 'lattice' }],
  build(P) {
    const g = new Geo(), h = P.h;
    g.box(0, 0, 0, 2.2, 2.2, 0.2, 'conc');
    if (P.style === 'tubular') g.cyl(0, 0, 0.2, 0.32, h - 2.2, 'steel', 0.12);
    else { const n = 4; for (let i = 0; i < n; i++) g.lat([0, 0, 0.2 + i * (h - 2.4) / n], [0, 0, 0.2 + (i + 1) * (h - 2.4) / n], 1.4 - i * 0.28); }
    g.cyl(0, 0, h - 2.2, 0.05, 2.2, 'steel', 0.01);
    return { prims: g.p, term: {}, mast: h };
  },
});

def({
  type: 'trench', name: 'Cable trench', short: 'Cable trench', group: 'site', desig: 'W1', kind: 'item',
  params: [{ k: 'L', label: 'Length', unit: 'm', min: 1, max: 400, step: 0.5, def: () => 20 },
    { k: 'W', label: 'Width', unit: 'm', min: 0.3, max: 3, step: 0.05, def: () => 0.9 }],
  build(P) { const g = new Geo(); g.box(0, 0, -0.02, P.L, P.W, 0.1, 'trench'); return { prims: g.p, term: {} }; },
});

def({
  type: 'road', name: 'Road', short: 'Road', group: 'site', desig: 'RD1', kind: 'item',
  params: [{ k: 'L', label: 'Length', unit: 'm', min: 2, max: 600, step: 0.5, def: () => 30 },
    { k: 'W', label: 'Width', unit: 'm', min: 2, max: 15, step: 0.1, def: () => 4.5 }],
  build(P) { const g = new Geo(); g.box(0, 0, -0.01, P.L, P.W, 0.06, 'road'); return { prims: g.p, term: {} }; },
});

def({
  type: 'capbank', name: 'Capacitor bank', short: 'Capacitor bank', group: 'tx', desig: 'C1', kind: 'item',
  params: [{ k: 'mvar', label: 'Rating', unit: 'Mvar', min: 1, max: 400, step: 1, def: () => 20 },
    { k: 'L', label: 'Rack length', unit: 'm', min: 2, max: 30, step: 0.1, def: () => 6 },
    { k: 'W', label: 'Rack width', unit: 'm', min: 1, max: 10, step: 0.1, def: () => 2.5 },
    { k: 'tiers', label: 'Tiers', min: 1, max: 6, step: 1, def: () => 2 }],
  build(P) {
    const g = new Geo(), L = P.L, W = P.W, n = Math.max(1, Math.round(P.tiers)), th = 1.1, z0 = 2.4;
    for (const x of [-L / 2, L / 2]) for (const y of [-W / 2, W / 2]) { pad(g, x, y, 0.5); g.cyl(x, y, 0.15, 0.08, z0 + n * th - 0.15, 'steel'); }
    for (let t = 0; t <= n; t++) g.box(0, 0, z0 + t * th, L, W, 0.08, 'steel');
    for (let t = 0; t < n; t++) for (let i = 0; i < Math.floor(L / 0.45); i++) for (const y of [-W / 4, W / 4])
      g.box(-L / 2 + 0.3 + i * 0.45, y, z0 + t * th + 0.25, 0.32, 0.16, 0.6, 'tank');
    const m = 1.5;
    for (const [x, y, dx, dy] of [[0, W / 2 + m, L + 2 * m, 0.04], [0, -W / 2 - m, L + 2 * m, 0.04], [L / 2 + m, 0, 0.04, W + 2 * m], [-L / 2 - m, 0, 0.04, W + 2 * m]]) g.box(x, y, 0, dx, dy, 2.4, 'fence');
    return { prims: g.p, term: {} };
  },
});

def({
  type: 'ner', name: 'Neutral earthing resistor', short: 'Earthing resistor', group: 'tx', desig: 'NER1', kind: 'item',
  params: [{ k: 'ohm', label: 'Resistance', unit: 'Ω', min: 0.1, max: 1000, step: 0.1, def: () => 20 }],
  build(P) {
    const g = new Geo(), z0 = 2.4;
    for (const x of [-0.7, 0.7]) for (const y of [-0.5, 0.5]) { pad(g, x, y, 0.5); g.cyl(x, y, 0.15, 0.08, z0 - 0.15, 'steel'); g.ins(x, y, z0, 0.35, 0.08, 0.04); }
    g.box(0, 0, z0 + 0.35, 1.8, 1.4, 1.6, 'cab');
    const t = bushing(g, 0.5, 0, z0 + 1.95, 33, 0.6);
    return { prims: g.p, term: { n: t } };
  },
});

def({
  type: 'aux', name: 'Auxiliary transformer', short: 'Aux transformer', group: 'tx', desig: 'AT1', kind: 'item',
  params: [{ k: 'kva', label: 'Rating', unit: 'kVA', min: 10, max: 5000, step: 10, def: () => 500 },
    { k: 'hv', label: 'HV winding', unit: 'kV', min: 1, max: 66, step: 0.1, def: () => 33 }],
  build(P) {
    const g = new Geo(), s = Math.pow(P.kva / 500, 0.2);
    g.box(0, 0, 0, 2.4 * s, 2.0 * s, 0.3, 'conc');
    g.box(0, 0, 0.3, 1.6 * s, 1.1 * s, 1.5 * s, 'tank');
    for (const sg of [-1, 1]) for (let f = 0; f < 8; f++) g.box(-0.6 * s + f * 1.2 * s / 7, sg * (0.55 * s + 0.2), 0.45, 0.025, 0.4, 1.1 * s, 'rad');
    const hv = [-1, 0, 1].map(i => bushing(g, 0.45 * s, i * 0.32, 0.3 + 1.5 * s, P.hv, 1.3));
    return { prims: g.p, term: { hv } };
  },
});

/* ---- Palette groups ------------------------------------------------------------------------ */
export const GROUPS = [
  { id: 'bays', name: 'Whole bays' },
  { id: 'switch', name: 'Switchgear' },
  { id: 'instr', name: 'Instrument transformers' },
  { id: 'protect', name: 'Protection and line' },
  { id: 'line', name: 'Line and cable' },
  { id: 'bus', name: 'Busbar' },
  { id: 'tx', name: 'Transformers and reactive plant' },
  { id: 'site', name: 'Site and buildings' },
];

// A whole bay, as the palette offers it: its kind and what it holds from the busbar outwards.
export const BAY_KINDS = {
  line: { name: 'Overhead line bay', short: 'Line bay' },
  cable: { name: 'Cable feeder bay', short: 'Cable bay' },
  tx: { name: 'Transformer bay', short: 'Transformer bay' },
  coupler: { name: 'Bus coupler bay', short: 'Bus coupler' },
  spare: { name: 'Future bay (space kept)', short: 'Future bay' },
};

/* Resolve a component's parameters: the reader's values over the defaults, in parameter order,
   so a default may use the parameters before it. */
export function resolveParams(defn, given, c) {
  const P = {};
  for (const p of defn.params) {
    const v = given ? given[p.k] : undefined;
    if (v !== undefined && v !== null && v !== '' && (!p.opts || p.opts.some(o => o[0] === v))) {
      P[p.k] = p.opts || p.text ? v : clampNum(+v, p);
    } else {
      P[p.k] = typeof p.def === 'function' ? p.def(c, P) : p.def;
      if (P[p.k] === undefined && p.opts) P[p.k] = p.opts[0][0];
    }
  }
  return P;
}
function clampNum(v, p) {
  if (!isFinite(v)) return typeof p.def === 'function' ? 0 : p.def;
  if (p.min != null && v < p.min) v = p.min;
  if (p.max != null && v > p.max) v = p.max;
  return v;
}
