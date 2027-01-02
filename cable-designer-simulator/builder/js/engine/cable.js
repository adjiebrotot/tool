/* One cable, from the numbers typed to the layers drawn and meshed. Millimetres here.

   A cable design:
   { id, name, cores, sys: 'ac'|'dc', U (kV, line to line; to ground for DC),
     con:  { mat, area, shape: 'solid'|'stranded'|'compact'|'milliken'|'sector'|'hollow', d, di, r20, a, ks, kp },
     tape: { t, rho }                conductor tape
     cs:   { t, rho }                conductor screen
     ins:  { mat, t, eps, tan, rho, cv, sig, sa, sb }
     is:   { t, rho }                insulation screen
     wb:   { t, rho }                swelling tape under the metal
     ms:   { type: 'none'|'wire'|'tape'|'foil', mat, n, d, lay, t }
     sh:   { type: 'none'|'pb'|'al'|'cal'|'cu'|'ss', t, cor, pitch, rho, a }
     ij:   { mat, t, rho }           jacket over the sheath, under the armour
     lay:  { sep: true|false, gap, fill, belt }      cores: own metal or a common one
     bed:  { t, rho },
     arm:  { type: 'none'|'steel'|'ss'|'al'|'cu'|'tape', two, flat, n, d, w, lay, mu, ang, loss: 'iec'|'fem' },
     jk:   { mat, t, rho },
     lim:  { c, e, sc, s, E } }
   A null means "by the standard". */

import { CONDUCTOR, METAL, INSULATION, JACKET, r20, ksKp } from './materials.js';

const TAU = 2 * Math.PI, or = (v, d) => v === null || v === undefined || v === '' || !Number.isFinite(+v) ? d : +v;

export const u0 = c => c.sys === 'dc' ? c.U : c.U / Math.sqrt(3);
export const impregnated = c => ['oil', 'ppl', 'mi'].includes(c.ins.mat);

/* Every value the standard fills in where the reader typed none. */
export function resolve(c) {
  const U0 = u0(c), I = INSULATION[c.ins.mat] || INSULATION.xlpe, J = JACKET[c.jk.mat] || JACKET.pe, K = JACKET[c.ij?.mat] || JACKET.pe, cm = CONDUCTOR[c.con.mat], [ks, kp] = ksKp(c.con.mat, c.con.shape, impregnated(c), c.con);
  const sm = { pb: METAL.pb, al: METAL.al, cal: METAL.al, cu: METAL.cu, ss: METAL.ss }[c.sh.type], am = { steel: METAL.steel, tape: METAL.steel, ss: METAL.ss, al: METAL.al, cu: METAL.cu }[c.arm.type];
  return {
    U0, r20: or(c.con.r20, r20(c.con.mat, c.con.area)), a: or(c.con.a, cm.a), ks: or(c.con.ks, ks), kp: or(c.con.kp, kp),
    eps: or(c.ins.eps, I.eps(U0)), tan: c.sys === 'dc' ? 0 : or(c.ins.tan, I.tan(U0)), rhoI: or(c.ins.rho, I.rho(U0)), cvI: or(c.ins.cv, I.cv), sig: or(c.ins.sig, I.sig), sa: or(c.ins.sa, I.sa), sb: or(c.ins.sb, I.sb),
    rhoT: or(c.tape?.rho, 6), rhoC: or(c.cs.rho, 2.5), rhoS: or(c.is.rho, 2.5), rhoW: or(c.wb?.rho, 6), rhoK: or(c.ij?.rho, K.rho(U0)), cvK: K.cv, rhoB: or(c.bed?.rho, 6), rhoF: or(c.lay?.fill, 6), rhoJ: or(c.jk.rho, J.rho(U0)), cvJ: or(c.jk.cv, J.cv),
    sm: sm && { ...sm, rho: or(c.sh.rho, sm.rho), a: or(c.sh.a, sm.a) }, mm: METAL[c.ms.mat] || METAL.cu, am: am && { ...am, mu: c.arm.type === 'steel' || c.arm.type === 'tape' ? or(c.arm.mu, 400) : 1 },
    lim: { c: or(c.lim?.c, I.lim), e: or(c.lim?.e, I.em), sc: or(c.lim?.sc, I.sc), s: or(c.lim?.s, null), E: or(c.lim?.E, null) }
  };
}

/* Metal layers over one core (own sheath) or over the whole cable (common sheath). */
function metalLayers(c, p, r, out) {
  const push = (key, name, t, q) => { if (t > 0) { out.push({ key, name, r0: r, r1: r + t, ...q }); r += t; } };
  push('wb', 'Swelling tape', or(c.wb?.t, 0), { rho: p.rhoW, cv: 2 });
  const ms = c.ms, lf = (Dm, lay) => lay > 0 ? Math.sqrt(1 + (Math.PI * Dm / lay) ** 2) : 1;
  if (ms.type !== 'none') {
    const t = ms.type === 'wire' ? ms.d : ms.t, Dm = 2 * r + t;
    const A = ms.type === 'wire' ? ms.n * Math.PI * ms.d ** 2 / 4 : Math.PI * Dm * t;   // mm2 of metal
    push('ms', ms.type === 'wire' ? 'Screen wires' : ms.type === 'tape' ? 'Metal tape' : 'Metal foil', t, {
      metal: p.mm, A, lay: ms.type === 'foil' ? 1 : lf(Dm, ms.lay), str: ms.type === 'wire', wires: ms.type === 'wire' ? { n: ms.n, d: ms.d, lay: ms.lay } : null, cv: p.mm.cv });
  }
  if (c.sh.type !== 'none') {
    const t = c.sh.t, cor = c.sh.type === 'cal' ? or(c.sh.cor, 0) : 0;
    push('sh', { pb: 'Lead sheath', al: 'Aluminium sheath', cal: 'Corrugated aluminium sheath', cu: 'Copper sheath', ss: 'Stainless steel sheath' }[c.sh.type], t + cor, {
      metal: p.sm, A: Math.PI * (2 * r + t + cor) * t, lay: cor ? Math.sqrt(1 + (Math.PI * cor / or(c.sh.pitch, 25)) ** 2 / 2) : 1, cor, t, cv: p.sm.cv });
  }
  push('ij', 'Inner jacket', or(c.ij?.t, 0), { rho: p.rhoK, cv: p.cvK });
  return r;
}

/* A sector-shaped conductor: a skeleton that every layer is an offset of. */
function sector(c, ti) {
  const n = c.cores, al = Math.PI / n, A = c.con.area / 0.9, ro = Math.max(0.4, 0.12 * Math.sqrt(c.con.area));
  const b = ti + Math.max(0.2, or(c.lay?.gap, 0)) / 2 + ro;
  const skel = R => {
    const out = [[b / Math.sin(al), 0]], m = Math.max(0, al - Math.asin(Math.min(1, b / R)));
    for (let i = 0; i <= 12; i++) { const f = -m + 2 * m * i / 12; out.push([R * Math.cos(f), R * Math.sin(f)]); }
    return out;
  };
  const areaOf = S => { let a = 0, L = 0; for (let i = 0; i < S.length; i++) { const p = S[i], q = S[(i + 1) % S.length]; a += p[0] * q[1] - p[1] * q[0]; L += Math.hypot(q[0] - p[0], q[1] - p[1]); } return Math.abs(a) / 2 + L * ro + Math.PI * ro * ro; };
  let lo = b / Math.sin(al) * 1.0001, hi = lo + 6 * Math.sqrt(A); for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2; if (areaOf(skel(m)) < A) lo = m; else hi = m; }
  return { S: skel(lo), ro, R: lo + ro };
}
/* N samples [px, py, nx, ny] round a skeleton, evenly spaced on the outline at offset r. */
export function samples(S, r, N, rot = 0, ox = 0, oy = 0) {
  if (S.length === 1) { const o = []; for (let i = 0; i < N; i++) { const t = TAU * (i + 0.5) / N; o.push([ox + S[0][0], oy + S[0][1], Math.cos(t), Math.sin(t)]); } return o; }
  const n = S.length, parts = [];
  for (let i = 0; i < n; i++) {
    const p = S[i], q = S[(i + 1) % n], o = S[(i + n - 1) % n], a0 = Math.atan2(-(p[0] - o[0]), p[1] - o[1]), a1 = Math.atan2(-(q[0] - p[0]), q[1] - p[1]);
    let d = a1 - a0; while (d < -1e-9) d += TAU; while (d > TAU) d -= TAU;
    parts.push({ L: r * d, f: u => [p[0], p[1], Math.cos(a0 + d * u), Math.sin(a0 + d * u)] });
    parts.push({ L: Math.hypot(q[0] - p[0], q[1] - p[1]), f: u => [p[0] + (q[0] - p[0]) * u, p[1] + (q[1] - p[1]) * u, Math.cos(a1), Math.sin(a1)] });
  }
  const T = parts.reduce((a, p) => a + p.L, 0), out = [], cr = Math.cos(rot), sr = Math.sin(rot); let k = 0, s = 0;
  for (let i = 0; i < N; i++) { const at = T * (i + 0.5) / N; while (k < parts.length - 1 && s + parts[k].L < at) s += parts[k++].L; const [a, b, c, d] = parts[k].f(parts[k].L ? (at - s) / parts[k].L : 0); out.push([ox + a * cr - b * sr, oy + a * sr + b * cr, c * cr - d * sr, c * sr + d * cr]); }
  return out;
}

/* The whole cable: { p (resolved), core: layers from the centre, cores: [{x,y,rot}], outer: layers,
   De, rCore (radius over a core), Rf (radius over the laid-up cores), S (skeleton of a sector core) }. */
export function layers(c) {
  const p = resolve(c), one = c.cores === 1, sep = one || c.lay?.sep, core = [], hollow = c.con.shape === 'hollow' && c.con.di > 0;
  const ti = or(c.tape?.t, 0) + or(c.cs.t, 0) + c.ins.t + or(c.is.t, 0);
  const sec = c.con.shape === 'sector' && c.cores > 1 ? sector(c, ti) : null;
  let r = 0;
  const push = (key, name, t, q) => { if (t > 0) { core.push({ key, name, r0: r, r1: r + t, ...q }); r += t; } };
  if (hollow) push('duct', 'Oil duct', c.con.di / 2, { rho: 6, cv: 1.8 });
  const rc = sec ? sec.ro : c.con.d / 2; push('con', 'Conductor', rc - r, { metal: { ...CONDUCTOR[c.con.mat], a: p.a }, cv: CONDUCTOR[c.con.mat].cv });
  push('tape', 'Conductor tape', or(c.tape?.t, 0), { rho: p.rhoT, cv: 2 });
  push('cs', 'Conductor screen', or(c.cs.t, 0), { rho: p.rhoC, cv: 2.4 });
  push('ins', 'Insulation', c.ins.t, { rho: p.rhoI, cv: p.cvI });
  push('is', 'Insulation screen', or(c.is.t, 0), { rho: p.rhoS, cv: 2.4 });
  if (sep && !sec) r = metalLayers(c, p, r, core);
  const rCore = r, outer = []; let cores, Rf;
  if (one) { cores = [{ x: 0, y: 0, rot: 0 }]; Rf = r; }
  else {
    const gap = or(c.lay?.gap, 0), Rp = sec ? 0 : (rCore + gap / 2) / Math.sin(Math.PI / c.cores);
    cores = Array.from({ length: c.cores }, (_, i) => { const t = Math.PI / 2 + TAU * i / c.cores; return { x: Rp * Math.cos(t), y: Rp * Math.sin(t), rot: sec ? t : 0 }; });
    Rf = sec ? sec.S.reduce((m, q) => Math.max(m, Math.hypot(q[0], q[1])), 0) + rCore : Rp + rCore;
    if (gap && !sec) Rf += gap / 2;
    Rf *= 1.002; outer.push({ key: 'fill', name: 'Filler', r0: 0, r1: Rf, rho: p.rhoF, cv: 2 }); r = Rf;
  }
  const po = (key, name, t, q) => { if (t > 0) { outer.push({ key, name, r0: r, r1: r + t, ...q }); r += t; } };
  if (!one) po('belt', 'Belt insulation', or(c.lay?.belt, 0), { rho: p.rhoI, cv: p.cvI });
  if (!one && (!sep || sec)) r = metalLayers(c, p, r, outer);
  po('bed', 'Bedding', or(c.bed?.t, 0), { rho: p.rhoB, cv: 2 });
  const a = c.arm;
  if (a.type !== 'none') {
    const t = a.d * (a.two ? 2 : 1), Dm = 2 * r + t, tape = a.type === 'tape', n = tape ? 0 : a.n * (a.two ? 2 : 1), w = a.flat ? a.w : a.d;
    const A = tape ? Math.PI * Dm * t : n * (a.flat ? a.w * a.d : Math.PI * a.d ** 2 / 4), lay = a.lay > 0 ? Math.sqrt(1 + (Math.PI * Dm / a.lay) ** 2) : 1;
    po('arm', tape ? 'Steel tape armour' : { steel: 'Steel wire armour', ss: 'Stainless steel wire armour', al: 'Aluminium wire armour', cu: 'Copper wire armour' }[a.type], t, {
      metal: p.am, A, lay, str: !tape, cover: tape ? 1 : Math.min(1, (a.n * w * lay) / (Math.PI * Dm)), ang: or(a.ang, 45), wires: tape ? null : { n: a.n, d: a.d, w: a.flat ? a.w : null, two: a.two, lay: a.lay }, cv: p.am.cv });
  }
  po('jk', 'Jacket', c.jk.t, { rho: p.rhoJ, cv: p.cvJ });
  return { p, core, cores, outer, De: 2 * r, rCore, Rf, S: sec?.S || null, ro: sec?.ro };
}
/* Resistance of a metal layer at 20 C, ohm/m, along the cable. */
export const layerR20 = q => q.metal.rho * q.lay / (q.A * 1e-6);
/* Which metal layers carry sheath current: screen wires, tape and sheath in parallel. */
export const sheathLayers = L => [...L.core, ...L.outer].filter(q => q.key === 'ms' || q.key === 'sh');

/* A cable with every field present, so that an older save or a short template still opens. */
export function fillCable(c) {
  const d = { name: 'Cable', cores: 1, sys: 'ac', U: 132,
    con: { mat: 'cu', area: 630, shape: 'stranded', d: 30.3, di: 0, r20: null, a: null, ks: null, kp: null }, tape: { t: 0, rho: null }, cs: { t: 1.5, rho: null },
    ins: { mat: 'xlpe', t: 15.5, eps: null, tan: null, rho: null, cv: null, sig: null, sa: null, sb: null }, is: { t: 1.3, rho: null }, wb: { t: 0, rho: null },
    ms: { type: 'none', mat: 'cu', n: 60, d: 1, lay: 600, t: 0.1 }, sh: { type: 'al', t: 0.8, cor: 5, pitch: 25, rho: null, a: null }, ij: { mat: 'pe', t: 0, rho: null },
    lay: { sep: true, gap: 0, fill: null, belt: 0 }, bed: { t: 0, rho: null }, arm: { type: 'none', two: false, flat: false, n: 60, d: 5, w: 7.5, lay: 1500, mu: null, ang: null, loss: 'iec' },
    jk: { mat: 'pe', t: 3.5, rho: null, cv: null }, lim: { c: null, e: null, sc: null, s: null, E: null } };
  const o = {}; for (const k in d) o[k] = d[k] && typeof d[k] === 'object' ? { ...d[k], ...(c && c[k] || {}) } : c && c[k] !== undefined ? c[k] : d[k];
  if (c?.id) o.id = c.id; if (c?.tpl) o.tpl = c.tpl; if (c?.opt) o.opt = c.opt; return o;
}
/* The diameter a conductor of this area and shape usually has, mm. */
export function usualD(c) { const f = { solid: 1, stranded: 0.872, compact: 0.92, milliken: 0.88, sector: 0.9, hollow: 0.8 }[c.con.shape] || 0.88; return Math.round(Math.sqrt(4 * c.con.area / (Math.PI * f) + (c.con.shape === 'hollow' ? c.con.di ** 2 : 0)) * 10) / 10; }
