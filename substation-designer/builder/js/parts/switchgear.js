/* Switchgear: circuit breakers (live and dead tank), disconnectors and earthing switches. */

import { Geo, insR, span, classOf, clearanceN, def, r2, interp, DS_CB, DS_DB, legR, pad, pedestal, support, cabinet, SUPPORT, SUPH, MAT } from './common.js';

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
