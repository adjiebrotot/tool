/* Instrument transformers, surge arresters, line traps, post insulators and cable sealing ends. */

import { Geo, insR, span, classOf, clearanceN, def, r2, interp, DS_CB, DS_DB, legR, pad, pedestal, support, cabinet, SUPPORT, SUPH, MAT } from './common.js';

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
