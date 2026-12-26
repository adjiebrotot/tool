/* Harmonic filter bank (hfilter): one component of the library, in a file of its own (library.js gathers them).
   Its racks, coil, neutral CT, earthing switch and fence are the capacitor bank's (capacitor-bank.js).

   A shunt filter gives a harmonic a short way to the star point and its reactive power at the power
   frequency. The capacitor stands on the line side, the air core reactor between it and the neutral,
   so the reactor and the resistor need less insulation (IEC/TR 62001; Lacerda et al. on 400 kV MSCDN):
     single-tuned  C1, L1
     double-tuned  C1, L1, then L2, C2 and R side by side
     high-pass     C1, then L1 and R side by side
     C-type        C1, then R beside C2 and L1 in series, tuned to the power frequency, so R loses
                   almost nothing there; C2 is the foot of the same racks, tapped where C1 begins
   The order of the pieces is that of ONE's 132 kV, 50 Mvar C-type filters (onegrid.com.au): racks, a tall
   coil on post insulators, and past it the resistor in louvred steel boxes under overhanging roofs,
   stacked on insulators. An arrester stands across the coil or the resistor, and an H-bridge CT in
   each phase's racks finds a failed can.

   Magnetic clearance (Trench E600, GE MIRPC-002, NEPSI): half a coil diameter from the winding to metal
   that forms no loop, a whole one to steel that does (racks, fences, boxes, pedestals), and one and a half
   between the axes of two coils. So each coil stands on aluminium columns, earthed one by one, and its
   leads leave it radially at opposite sides.

   Checked against published filters, whose coils and resistors filterOf gives back within 2%: the Quebec to
   New England C-type (315 kV, 49 Mvar, h 3, Q 2, 60 Hz: 1349 ohm, 671 mH, 10.48 and 1.31 uF; PSCAD help,
   Passive Filter Design) and four branches of a 34.5 kV rolling mill (Energies 2020, 13, 4540, table 2: a
   C-type at 2.6, a tuned one at 4.08, high-pass at 6 and 10 with Q 5 and 3). Its 7.23 mH, 230 A coil is 1.0 m across and 1.25 m tall
   (table 5); coilOf gives 0.96 and 1.16.
     Q       C-type 1 to 2.3, its order 3 in many HVDC filters (Akbari et al., arXiv 1911.07311); high-pass
             0.5 to 5 (Memon et al., arXiv 1605.06684). A fifth is tuned to about 4.7 (EasyPower).
     boxes   120 kW to a cubic metre: Frizlen FS 33432 takes 66 kW in 0.995 x 0.49 x 1.1 m, IP23. Widap's stacks
             take 50 to 95. Rated at twice the loss (NEPSI). Three boxes at their largest take 2.9 MW.
     volts   the capacitor's are the sum of all its harmonics, not their root mean square (ONE, IEC 60871-1)

   Judged, no source found. Harmonic currents of 0.3 of the rated current at each tuned order: a 34.5 kV filter
   was measured at 0.12 (METU thesis on SVCs), one in resonance at 0.37 (Keentel), and IEEE 18 lets a capacitor
   carry 1.35 of its rated current in all. A quarter of the line voltage for the class of the neutral side: a
   third harmonic C-type holds 0.24 there in service, and arresters limit what comes above that. Q 5 in a
   double-tuned filter. */

import { Detail, bolts, placard } from './detail.js';
import { def, r2, classOf, clearanceN, Geo, pad, insR, pedestal, riser, anchors } from './common.js';
import { place, sheds } from '../geo.js';
import { capPlan } from './power.js';
import { rrect, steel, upn, angle, plate, strip, L as LEG, pad as palm } from './shapes.js';
import { canOf, clamp, rackWidth, rackLength, stacksOf, capRacks, airCoil, postCT, bankSwitch, bankFence, wire, BLADE } from './capacitor-bank.js';
import { hotSign } from './earthing-resistor.js';

const S3 = Math.sqrt(3), KH = 0.3;   // KH: the harmonic current at each tuned order, of the rated current
export const FILTERS = [['single', 'Single-tuned'], ['double', 'Double-tuned'], ['hp', 'High-pass'], ['c', 'C-type']];

/* The filter's electrical figures at f Hz, from its Mvar at the rated voltage, its tuned orders and its
   quality factor. x are reactances at f, ohm: xc = X h2 / (h2 - 1) with X = V2 / Q, xl = xc / h2. A C-type has
   xc = X and xl = x2c = X / (h2 - 1). Two single-tuned arms of half the Mvar make a double-tuned one with
   the same impedance. R is q times what stands beside it at the tuned order: h xl in a high-pass, the coil
   less its capacitor, X / h, in a C-type, and the tank's own impedance in a double-tuned filter. */
export function filterOf(P, f = 50) {
  const V = P.hv, h = P.h, T = P.ftype, h2 = T === 'double' ? Math.max(P.h2 || 0, h + 0.5) : 0, X = V * V / P.mvar, I = P.mvar * 1000 / (S3 * V), w = 2 * Math.PI * f;
  const arm = (n, k = 1) => { const c = k * X * n * n / (n * n - 1); return [c, c / (n * n)]; };
  let xc, xl, x2c = 0, x2l = 0, R = 0;
  if (T === 'c') { xc = X; xl = x2c = X / (h * h - 1); R = P.q * X / h; }
  else if (T === 'double') {
    const [xa, La] = arm(h, 2), [xb, Lb] = arm(h2, 2), Ca = 1 / xa, Cb = 1 / xb, D = La * Ca - Lb * Cb, C = Ca + Cb, M = La + Lb;
    xc = 1 / C; xl = La * Lb / M; x2l = D * D / (C * C * M); x2c = D * D / (Ca * Cb * C * M * M); R = P.q * Math.sqrt(x2l * x2c);
  } else { [xc, xl] = arm(h); if (T === 'hp') R = P.q * h * xl; }
  // What stands beside the resistor at order n, ohm, and the watts it leaves in the resistor with amps through both
  const beside = n => (T === 'c' ? n * xl - x2c / n : T === 'double' ? 1 / (1 / (n * x2l) - n / x2c || 1e-9) : n * xl);
  const loss = (n, a) => { const b = beside(n); return a * a * R * b * b / (R * R + b * b); };
  const tank = n => { const b = Math.abs(beside(n)); return R * b / Math.hypot(R, b); };
  const orders = h2 ? [h, h2] : [h], add = 1 + KH / h, vl = xl * (1 + KH * (h + h2)), vt = T === 'double' ? tank(1) + KH * orders.reduce((a, n) => a + tank(n), 0) : 0;
  return { I, h, h2, xc, xl, x2c, x2l, R, X,
    Un: S3 * I * (vl + vt) / 1000,                                     // what the coils hold from the neutral, as a line voltage, kV
    C1: 1e6 / (w * xc), L1: 1e3 * xl / w, C2: x2c ? 1e6 / (w * x2c) : 0, L2: x2l ? 1e3 * x2l / w : 0,
    Uc: S3 * I * xc * add / 1000,                                      // the main capacitor's rated voltage, kV line to line
    Uc2: T === 'c' ? S3 * I * x2c * add / 1000 : T === 'double' ? S3 * I * (tank(1) + KH * Math.hypot(...orders.map(tank))) / 1000 : 0,
    kW: R ? 2 * (loss(1, I) + orders.reduce((a, n) => a + loss(n, KH * I), 0)) / 1000 : 0 };   // rated at twice its loss (NEPSI)
}
// The tuned order as it is written: 4.7, or 10.8/12.8
export const orderOf = P => { const F = P.ftype === 'double' ? [P.h, Math.max(P.h2 || 0, P.h + 0.5)] : [P.h]; return F.map(v => Math.round(v * 100) / 100).join('/'); };
// The filter in a few words, for the drawings: C-type, h = 3, Q = 2
export const filterName = P => (FILTERS.find(f => f[0] === P.ftype) || FILTERS[0])[1] + ', h = ' + orderOf(P) + (P.ftype === 'single' ? '' : ', Q = ' + P.q);

/* A coil for mh and amps: its diameter D and the height H of its winding. The energy it holds sets its size:
   L I2 = 533 a K D^5 joule, a = H / D and K Nagaoka's coefficient, the constant from ONE's 132 kV coils and
   three 34.5 kV shunt reactors. Coils stand taller as the voltage across them rises. */
function coilOf(mh, amps, kv) {
  const a = clamp(1.2 + 0.8 * (kv - 33) / 99, 1.2, 2), K = 1 / (1 + 0.45 / a);
  const D = clamp((mh / 1000 * amps * amps / (533 * a * K)) ** 0.2, 0.6, 3.6);
  return { D: r2(D), H: r2(a * D), np: D < 1 ? 4 : D < 1.9 ? 6 : 8 };
}
// The class of the neutral side: a quarter of the line's voltage, or what its coils hold in service where a low order asks for more
const lowSide = (kv, un) => classOf(Math.max(kv / 4, Math.min(kv, 33), un));
// How far a lead passes the side of a coil, by the impulse level (GE MIRPC-002: 285 mm at 150 kV, 665 at 350, 1045 at 550)
const beside = c => r2(0.0019 * c.LI);

/* Every size the build and the defaults share, from the ratings */
export function filterDims(P) {
  const F = filterOf(P), cv = classOf(P.hv), cn = lowSide(P.hv, F.Un), nv = clearanceN(cv.Um, cv.LI, cv.SI), nn = clearanceN(cn.Um, cn.LI, cn.SI);
  const N = nv.pe / 1000, Nn = nn.pe / 1000, s = beside(cn), T = P.ftype;
  // The racks: the main capacitor's cans, and under them in whole tiers a C-type's second one
  const own = (kv, x) => ({ kv, mvar: kv * kv / x }), rack = (Q, more = 0, even = false) => {
    const p = capPlan(Q); if (even && p.ns % 2) p.ns++;
    const ns = p.ns + more, plan = { uph: p.uph * ns / p.ns, ns, np: p.np, tiers: Math.ceil(ns / 2) };
    const R = { mvar: Q.mvar * ns / p.ns, kv: Q.kv, mount: P.mount, fuse: P.fuse, fuseOut: 0.18, tiers: plan.tiers };
    R.rw = rackWidth(R, plan); R.L = rackLength(plan); R.stacks = stacksOf(R.tiers);
    return { P: R, plan };
  };
  const Q1 = own(F.Uc, F.xc), aux = T === 'c' ? 2 * Math.max(1, Math.round(capPlan(Q1).ns / (F.h * F.h - 1) / 2)) : 0;
  const main = rack(Q1, aux), second = T === 'double' ? rack(own(F.Uc2, F.x2c), 0, true) : null;
  const coils = [coilOf(F.L1, F.I, P.hv)];
  if (T === 'double') coils.push(coilOf(F.L2, F.I * F.x2c / Math.abs(F.x2c - F.x2l) * (1 + KH), P.hv));
  // The resistor: louvred boxes one on another, a second and a third where one would be too tall; 120 kW to a cubic metre
  let res = null;
  if (F.R) {
    const v = Math.max(0.35, F.kW / 120), n = v > 5 ? 3 : v > 1.3 ? 2 : 1, k = clamp((v / n) ** (1 / 3), 0.7, 2);
    res = { n, l: r2(1.25 * k), w: r2(0.85 * k), h: r2(Math.max(0.95 * k, n > 1 ? 0 : Nn + 0.5)) };
  }
  // How far a phase reaches to the side of its middle, and the least that phases stand apart
  const half = q => q.rw / 2 + (P.fuse === 'ext' ? 0.24 : 0), wide = 2 * half(main.P) + (main.plan.uph >= 100 ? 0.26 : 0);
  const D = Math.max(...coils.map(c => c.D)), ya = T === 'c' ? r2(D / 2 + s + 0.12) : 0.45;
  const pitch = Math.ceil(20 * Math.max(wide + nv.pp / 1000 + 0.1, 1.5 * D, D + s + nn.pp / 1000 + 0.1, ya + D / 2 + nn.pp / 1000, (res ? res.w : 0) + nn.pp / 1000 + 0.2, second ? 2 * half(second.P) + nn.pp / 1000 + 0.3 : 0)) / 20;
  return { F, cv, cn, N, Nn, s, main, aux, second, coils, res, half, ya, pitch };
}

const MVAR = [[12, 3], [40, 10], [80, 15], [115, 25], [170, 50], [300, 100], [900, 200]];
const isC = P => P.ftype === 'c';

def({
  type: 'hfilter', name: 'Harmonic filter bank', short: 'Filter bank', group: 'tx', desig: 'Z1', kind: 'item',
  // What a drag on its handles may size or turn (grips.js)
  grips: { rot: true },
  params: [{ k: 'hv', label: 'Voltage', unit: 'kV', min: 1, max: 800, step: 1, def: c => c.kv || 33 },
    { k: 'mvar', label: 'Rating', unit: 'Mvar', min: 1, max: 400, step: 1, def: (c, P) => MVAR.find(r => P.hv <= r[0])[1], tip: 'At the power frequency, all three phases.' },
    { k: 'ftype', label: 'Filter type', opts: FILTERS, def: (c, P) => P.hv >= 110 ? 'c' : 'single', tipOpts: {
      single: 'one harmonic, with the least loss.', double: 'two harmonics on one HV capacitor.', hp: 'the tuned order and all above it, at a higher loss.', c: 'damps like a high-pass, with almost no loss at the power frequency.' } },
    { k: 'h', label: 'Tuned order', min: 1.8, max: 50, step: 0.1, def: (c, P) => ({ c: 3, hp: 10.8 })[P.ftype] || 4.7, tip: P => P.ftype === 'single' || P.ftype === 'double' ? 'A little under the harmonic, 4.7 for the fifth, so that drift never tunes it above.' : '' },
    { k: 'h2', label: 'Second tuned order', min: 2.3, max: 60, step: 0.1, def: (c, P) => Math.round((P.h + 2) * 10) / 10, when: P => P.ftype === 'double', tip: P => 'At least ' + Math.round((P.h + 0.5) * 10) / 10 + '.' },
    { k: 'q', label: 'Quality factor', min: 0.5, max: 30, step: 0.5, def: (c, P) => ({ c: 2, double: 5 })[P.ftype] || 3, when: P => P.ftype !== 'single', tip: P => P.ftype === 'double' ? 'The resistor over the impedance of the parallel circuit.' : 'The resistor over the ohms ' + (P.ftype === 'c' ? 'of the reactor and its capacitor' : 'of the reactor') + ' at the tuned order. Lower damps a wider band.' },
    { k: 'conn', label: 'Star point', opts: [['star', 'Unearthed'], ['estar', 'Earthed']], def: (c, P) => P.hv > 34.5 ? 'estar' : 'star' },
    { k: 'mount', label: 'Units mounted', opts: [['upright', 'Upright'], ['edge', 'On edge']], def: (c, P) => P.hv >= 110 ? 'edge' : 'upright' },
    { k: 'fuse', label: 'Unit protection', opts: [['fuseless', 'Fuseless strings'], ['int', 'Internally fused'], ['ext', 'External fuses']], def: (c, P) => P.hv <= 35 ? 'ext' : 'fuseless' },
    { k: 'pitch', label: 'Phase spacing', unit: 'm', min: 1.5, max: 20, step: 0.05, def: (c, P) => filterDims(P).pitch, tip: P => 'At least ' + filterDims(P).pitch + ' m, for the air gaps and the coils.' },
    { k: 'fenceM', label: 'Fence clearance', unit: 'm', min: 1.5, max: 10, step: 0.1, def: (c, P) => Math.ceil((filterDims(P).N + 1.5) * 10) / 10, tip: P => 'From the racks. At least ' + Math.ceil((filterDims(P).N + 1.5) * 10) / 10 + ' m.' }],
  build(P) {
    const g = new Geo(), d = new Detail(g), Z = filterDims(P), { F, cn, N, Nn, s, coils, res, ya } = Z, T = P.ftype;
    const pitch = Math.max(P.pitch, Z.pitch), ys = [-pitch, 0, pitch], term = { hv: [] };
    const rc = clamp(0.009 + F.I / 60000, 0.01, 0.022), rn = 0.025;   // flexible leads, and the neutral's tube
    const hang = (a, b, sag, n = 10) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n; return a.map((v, k) => v + (b[k] - v) * t - (k === 2 ? 4 * sag * t * (1 - t) : 0)); });
    const lead = pts => wire(g, d, pts, rc);
    const clampAt = (x, y, z, w = 0.09) => d.box(x, y, z - 0.03, w, 0.07, 0.06, 'alu');
    // A post insulator on a steel seat, a cap under what it holds at z1
    const post = (x, y, z0, z1) => { const r = insR(z1 - z0); d.box(x, y, z0, 0.18, 0.18, 0.012, 'galv'); g.ins(x, y, z0 + 0.012, z1 - z0 - 0.024, r.r * 0.8, r.rc * 0.8); d.box(x, y, z1 - 0.012, 0.13, 0.13, 0.012, 'galv'); };

    /* The racks. Each phase is an H-bridge with a CT across its middle; the line lands on the bus round the
       head of the last stack, on a pad facing the bay. */
    const base = clamp(classOf(P.hv).ins, 0.6, 2.2), B = capRacks(g, d, Object.assign(Z.main.P, { baseH: base, pitch, conn: 'hbridge' }), Z.main.plan, Z.aux);
    const zN = B.z0 - 0.3, xT = -B.Lt / 2, zh = B.topZ(B.S - 1) + 0.08, xh = B.xs[B.S - 1] + B.xe;
    for (const y of ys) {
      d.cylAx([xh, y - 0.08, zh], [xh, y + 0.08, zh], B.rt + 0.012, 'alu');
      bolts(g, palm(g, [xh + B.rt, y, zh], [1, 0, 0], [0, 0, 1], 0.17, 0.1, 0.02), [0, 0, 1], 0.011);
      term.hv.push([xh + B.rt + 0.11, y, zh + 0.012]);
    }

    /* Along a phase, from the racks to the gate: the coil or coils, the neutral bus across the phases, a
       double-tuned filter's second racks, the resistor. */
    const gap = Math.max(coils[0].D, N + s + 0.1);
    coils.forEach((c, i) => {
      const o = coils[i - 1];
      c.r = c.D / 2;
      c.x = i ? o.x - Math.max(0.75 * (o.D + c.D), o.r + c.r + 2 * s + 0.3) : xT - 0.16 - gap - c.r;
      c.ib = Math.max(0.1, r2(0.5 * c.D - cn.ins));                    // the bracket that lifts the winding over its insulators
      c.z = r2(0.2 + Math.max(c.D, 0.5 + cn.ins + c.ib + BLADE));      // a diameter over the reinforcement of its foundation
      c.zt = c.z + c.H + BLADE + 0.007; c.zb = c.z - BLADE - 0.007;    // its terminals, over and under the spiders
      c.reach = c.r + s + 0.06;                                        // the ends of their pads from the axis
    });
    const [c1, c2] = coils, last = c2 || c1, xn = last.x - last.r - last.D - 0.15, zB = Math.max(1.3, r2(cn.ins + (P.conn === 'estar' ? 0.6 : 0.85))), ha = Math.max(0.4, r2(cn.ins * 0.9)), zA = zB + 0.1 + ha;
    for (const y of ys) for (const c of coils) coil(c, y);

    // The foot of the racks, both halves of a phase, to a post insulator on the end of their base
    for (const [k, y] of ys.entries()) {
      for (const e of B.ends[k].neutral) {
        const yo = B.edge ? e.p[1] : y + e.side * B.yL;
        wire(g, d, [e.p, ...(B.edge ? [] : [[e.p[0], yo, e.p[2] - 0.03]]), [e.p[0], yo, zN], ...(e.sx > 0 ? [[xT, yo, zN], [xT, y, zN]] : [])], Math.max(B.rl, 0.012));
      }
      post(xT, y, 0.35, zN - 0.03);
      clampAt(xT, y, zN);
      // On to the coil: hung from its top terminal, or level to the foot of a double-tuned filter's first
      const p = [xT - 0.04, y, zN], q = c2 ? [c1.x + c1.reach - 0.04, y, c1.zb] : [c1.x + c1.reach - 0.04, y, c1.zt];
      lead(c2 ? hang(p, q, 0.05) : bow(q, p));
      if (c2) lead(hang([c1.x - c1.reach + 0.04, y, c1.zt], [c2.x + c2.reach - 0.04, y, c2.zt], 0.06));
      if (T === 'c') tapped(k, y);
    }

    /* The neutral bus, on post insulators under each arrester; the arrester stands on it, and the lead to
       its head comes from the coil's top terminal, or past the coil from a C-type's tap. */
    const yb1 = pitch + ya, ey = yb1 + Math.max(0.6, Nn), yct = -(pitch + Math.max(0.5, Z.second ? Z.half(Z.second.P) + 0.15 : 0, res ? res.w / 2 : 0) + Nn + 0.35);
    for (const y of ys) {
      const x = xn, y1 = y + ya, zp = zB - rn - 0.02 - cn.ins, r = insR(cn.ins);
      pedestal(g, x, y1, zp);
      g.ins(x, y1, zp, cn.ins, r.r * 0.8, r.rc * 0.8);
      d.box(x, y1, zB - rn - 0.02, 0.15, 0.15, 0.02, 'galv');
      d.box(x, y1, zB - rn, 0.1, 0.1, 2 * rn, 'alu');
      arrester(x, y1, zB + rn);
      if (T !== 'c') lead(hang([last.x - last.reach + 0.04, y, last.zt], [x, y1, zA], 0.12));
      lead(hang([last.x - last.reach + 0.04, y, last.zb], [x, y, zB], 0.05));
      clampAt(x, y, zB);
    }
    g.tube([[xn, yct, zB], [xn, yb1, zB]], rn, 'alu');

    // Its earthing switch, whose key frees the gate, and at the other end its CT to earth or its voltage transformer
    const zj = bankSwitch(g, d, xn, ey, zB, cn.ins, r2(Nn + 0.14));
    g.tube([[xn, yb1, zB], [xn, ey, zj + 0.012]], 0.016, 'alu');
    if (P.conn === 'estar') postCT(g, d, xn - 0.31, yct - 0.3, cn.ins, (sx, zc) => {
      if (sx > 0) g.tube([[xn, yct, zB], [xn, yct - 0.3, zc + 0.275]], rn, 'alu');
      else g.tube([[xn - 0.62, yct - 0.3, zc + 0.275], [xn - 0.67, yct - 0.3, zc + 0.1], [xn - 0.67, yct - 0.3, 0.25], [xn - 0.67, yct - 0.3, -0.3]], 0.014, 'cu');
    });
    else neutralVT(xn, yct - 0.3);

    let xE = xn - (P.conn === 'estar' ? 0.75 : 0.35), from = y => [xn, y + ya, zA], zf = zB, xr = xn;   // from: where the resistor's lead starts
    if (Z.second) {
      // A double-tuned filter's second capacitor: its head at the middle of the filter, its foot on the neutral bus
      const G = new Geo(), Q = capRacks(G, new Detail(G), Object.assign(Z.second.P, { baseH: r2(zB - 0.4), pitch, conn: '' }), Z.second.plan);
      const x2 = xn - Math.max(0.6, Nn + 0.3) - Q.Lt / 2, zq = Q.topZ(0) + 0.08, W = p => [p[0] + x2, p[1], p[2]];
      for (const q of G.p) if (q.pic === 'np') q.part = 'second';
      g.p.push(...place(G.p, [x2, 0, 0], 0));
      for (const [k, y] of ys.entries()) {
        for (const e of Q.ends[k].neutral) {
          const yo = Q.edge ? e.p[1] : y + e.side * Q.yL, p = W(e.p);
          wire(g, d, [p, ...(Q.edge ? [] : [[p[0], yo, p[2] - 0.03]]), [p[0], yo, zB], ...(e.sx < 0 ? [[xn, yo, zB]] : [])], Math.max(Q.rl, 0.012));
          if (e.sx < 0) clampAt(xn, yo, zB);
        }
        lead(hang([xn, y + ya, zA], [x2 + Q.xe, y + Math.min(ya, Q.yf), zq], 0.03));
        for (const e of [-1, 1]) { post(x2 + e * Q.Lt / 2, y, 0.35, zB - 0.03); clampAt(x2 + e * Q.Lt / 2, y, zB); }
        g.tube([[x2 - Q.Lt / 2, y, zB], [xn, y, zB]], 0.016, 'alu');   // the resistor's way to the neutral, under the racks
      }
      from = y => [x2 - Q.xe, y, zq]; xr = x2 - Q.Lt / 2; xE = xr - 0.2;
    }
    if (res) for (const y of ys) xE = resistor(y) - 0.1;

    /* The fence: the racks' own clearance to it (IEC 61936-1: N + 1.5 m to wire mesh), the neutral side's,
       and a coil's diameter; then the terminal box beside the gate, outside so it is reached with the filter
       live. The whole is then set on its middle. */
    const E = Nn + 1.5, m = Math.max(P.fenceM, N + 1.5), rk = Math.max(Z.half(Z.main.P), B.yL) + (Z.main.plan.uph >= 100 ? 0.16 : 0);
    const fy = r2(Math.max(pitch + rk + m, pitch + Math.max(...coils.map(c => c.r + Math.max(c.D, E))), ey + Math.max(E, Nn + 1.6), -yct + 0.3 + 0.25 + E));
    const fx0 = xE - E, fx1 = xh + 0.3 + m, xb = fx0 - 0.5, dx = -(xb + fx1) / 2, gw = 3;
    bankFence(g, d, fx0, fx1, fy, gw);
    placard(g, [fx0 - 0.02, -gw / 2 - 0.55, 1.55], [-1, 0, 0], 0.3, 0.2, 'np', { back: 'steelw', part: 'bank' });
    box(fx0 - 0.28, -fy * 0.6);

    // Sheds and end fittings on every insulator (common.js does it for the types with a shed pitch)
    for (const q of [...g.p]) if (q.k === 'ins' && q.len >= 0.2) {
      q.n = sheds(q.len, q.m === 'poly' ? 45 : 65);
      const at = v => q.p.map((x, i) => x + q.a[i] * v), h = Math.min(0.06, q.len * 0.06), r = Math.min(q.r, q.rc * 1.29);
      d.cylAx(at(0), at(h), r, 'galv'); d.cylAx(at(q.len - h), at(q.len), r, 'galv');
    }
    for (const t of term.hv) t[0] += dx;
    const pl = Z.main.plan, more = Z.second ? Z.second.plan : null, can = canOf(Z.main.P, pl, B.edge);
    return { prims: place(g.p, [dx, 0, 0], 0), term, foot: { x: (fx1 - xb) / 2, y: fy }, gate: { x: fx0 + dx, w: gw },
      coils: coils.map(c => ({ x: c.x + dx, r: c.r, z: c.z, h: c.H })), res,
      plan: { series: pl.ns, parallel: pl.np, cans: 3 * (pl.ns * pl.np + (more ? more.ns * more.np : 0)), kvar: Math.round(can.kvar), stacks: B.S, u: F.Uc / S3 / (pl.ns - Z.aux), aux: Z.aux,
        second: more && { series: more.ns, kvar: Math.round(canOf(Z.second.P, more).kvar), u: F.Uc2 / S3 / more.ns } } };

    // A cable that hangs down from a at a coil's terminal and swings in level to b
    function bow(a, b, n = 12) {
      const c = [a[0] + 0.03, a[1], b[2] - 0.06];
      return Array.from({ length: n + 1 }, (_, i) => { const t = i / n, u = 1 - t; return a.map((v, k) => u * u * v + 2 * u * t * c[k] + t * t * b[k]); });
    }

    /* One air core reactor: aluminium columns, each earthed by itself; insulators, and brackets that keep the
       winding half a diameter from their caps. A pad on the top and the bottom spider for each lead. */
    function coil(c, y) {
      const { x, r, np } = c, rp = r * 0.78, ri = insR(cn.ins), zi = c.z - BLADE - c.ib - cn.ins, seats = [], feet = [], caps = [];
      pad(g, x, y, 2 * rp + 0.6, 0.2);
      for (let i = 0; i < np; i++) {
        const a = (i + 0.5) * 2 * Math.PI / np, px = x + rp * Math.cos(a), py = y + rp * Math.sin(a), sx = Math.sign(Math.cos(a)) || 1;
        g.cyl(px, py, 0.2, 0.11, 0.016, 'alu'); g.cyl(px, py, 0.216, 0.06, zi - 0.232, 'alu', 0.05); g.cyl(px, py, zi - 0.016, 0.1, 0.016, 'alu');
        g.ins(px, py, zi, cn.ins, ri.r * 0.75, ri.rc * 0.75);
        g.cyl(px, py, c.z - BLADE - c.ib, 0.045, c.ib, 'alu'); d.cyl(px, py, c.z - BLADE - c.ib, 0.085, 0.012, 'alu'); d.cyl(px, py, c.z - BLADE - 0.012, 0.085, 0.012, 'alu');
        for (const t of [0.8, 2.37, 3.94, 5.51]) { feet.push([px + 0.088 * Math.cos(t), py + 0.088 * Math.sin(t), 0.216]); caps.push([px + 0.068 * Math.cos(t), py + 0.068 * Math.sin(t), c.z - BLADE - c.ib + 0.012]); }
        riser(g, px + sx * 0.064, py, 0.42, sx, 0);
      }
      bolts(g, feet, [0, 0, 1], 0.012); bolts(g, caps, [0, 0, 1], 0.009);
      airCoil(g, d, x, y, c.z, { r, h: c.H, packs: 2 + Math.round(c.D), arms: 2 * np, rings: P.hv >= 220, m: 'enamel' });
      const arm = (sx, z) => {
        bolts(g, palm(g, [x + sx * (r - 0.08), y, z], [sx, 0, 0], [0, 0, 1], c.reach - r + 0.08, 0.1, 0.014), [0, 0, 1], 0.011);
        g.box(x + sx * (r + c.reach) / 2, y, z, c.reach - r, 0.1, 0.014, 'alu').only2d = true;
      };
      if (c2 && c === c1) { arm(1, c.zb); arm(-1, c.zt); }
      else { arm(1, c.zt); arm(-1, c.zb); if (T !== 'c') arm(-1, c.zt); }
      placard(g, [x, y - r - 0.002, 1.7 > c.z + 0.1 ? 1.7 : c.z + 0.25], [0, -1, 0], 0.16, 0.1, 'np', { back: 'steelw', part: c === c2 ? 'coil2' : 'coil' });
    }

    /* A C-type's tap: the two halves of the second capacitor's head led to the corner of the racks, held off
       the corner post by a small insulator, then a cable past the coil to the arrester and the resistor. */
    function tapped(k, y) {
      const t = B.ends[k].tap, sd = t.R.side, x0 = B.xs[0] - B.xe, yo = Math.max(B.yL, ...[-1, 1].map(e => Math.abs(t[e][1] - y))), z = t[1][2] + (B.edge ? 0 : 0.02), Y = y + sd * yo;
      for (const e of [1, -1]) { const w = [t[e], ...(Math.abs(t[e][1] - Y) > 0.01 ? [[t[e][0], Y, z]] : []), ...(e > 0 ? [[x0 - 0.05, Y, z]] : [])]; if (w[1]) wire(g, d, w, Math.max(B.rl, 0.012)); }
      d.insAx([x0 + 0.035, y + sd * (B.yf + 0.07), z], [x0 + 0.035, Y - sd * 0.02, z], 0.04, 0.022, 'porc');
      d.box(x0 + 0.035, y + sd * (B.yf + 0.066), z - 0.05, 0.08, 0.012, 0.1, 'galv');
      clampAt(x0 + 0.02, Y, z);
      lead(hang([x0 - 0.04, Y, z], [xn, y + ya, zA], 0.02 * (x0 - xn)));
    }

    // An arrester, silicone, on the neutral bus: its foot at the neutral, its head on the other end of what it guards
    function arrester(x, y, z) {
      g.cyl(x, y, z, 0.075, 0.03, 'alu');
      g.ins(x, y, z + 0.03, ha - 0.04, 0.085, 0.045, 'poly');
      g.cyl(x, y, z + ha - 0.01, 0.06, 0.03, 'alu');
      d.cyl(x, y, z + ha + 0.02, 0.012, zA - z - ha, 'steelw');
      clampAt(x, y, zA, 0.1);
      bolts(g, [0.6, 2.7, 4.8].map(t => [x + 0.06 * Math.cos(t), y + 0.06 * Math.sin(t), z + 0.03]), [0, 0, 1], 0.008);
    }

    // The voltage transformer of an unearthed star point: its core in the tank at its foot, its terminal on top
    function neutralVT(x, y) {
      const r = insR(cn.ins), z = zB - 0.03 - cn.ins, zt = z - 0.42;
      pedestal(g, x, y, zt);
      g.box(x, y, zt, 0.42, 0.42, 0.42, 'tank').only2d = true;
      d.box(x, y, zt, 0.4, 0.4, 0.4, 'tank'); d.box(x, y, zt + 0.39, 0.45, 0.45, 0.03, 'tank');
      bolts(g, [-1, 1].flatMap(a => [-1, 0, 1].map(b => [x + a * 0.2, y + b * 0.17, zt + 0.42])), [0, 0, 1], 0.009);
      g.ins(x, y, z, cn.ins, r.r * 0.9, r.rc);
      g.cyl(x, y, zB - 0.03, 0.06, 0.03, 'alu');
      g.tube([[x, yct, zB], [x, y, zB]], rn, 'alu');
      d.box(x, y - 0.25, zt + 0.1, 0.2, 0.1, 0.22, 'cab');
      d.cyl(x, y - 0.25, -0.1, 0.014, zt + 0.2, 'steelw');
    }

    /* The resistor of a phase: stainless steel grids in louvred boxes, one on another on insulators, in series
       from the top one down to the neutral. Gives back how far it reaches. */
    function resistor(y) {
      const { n, l, w, h } = res, lb = Math.max(r2(Nn + 0.08), r2(cn.ins * 0.8)), xF = xr - lb - Math.max(0.35, 0.7 * Nn), X = xF - l / 2, hb = Math.max(0.25, r2(cn.ins * 0.6)), zs = 0.55, z0 = zs + 0.1 + cn.ins + 0.012;
      const lv = i => z0 + i * (h + 0.16 + hb), legs = [-1, 1].flatMap(a => [-1, 1].map(b => [X + a * (l / 2 - 0.09), y + b * (w / 2 - 0.07)])), ri = insR(cn.ins), rb = insR(hb);
      // Its stand: a footing, four legs and a frame of channels, earthed at two corners
      g.box(X, y, 0, l + 0.5, w + 0.5, 0.15, 'conc');
      for (const [x, v] of legs) { g.box(x, v, 0.15, 0.2, 0.2, 0.016, 'galv'); anchors(g, x, v, 0.166, 0.2); g.box(x, v, 0.166, 0.08, 0.08, zs - 0.166, 'galv'); }
      frame(X, y, zs, l, w);
      for (const e of [-1, 1]) riser(g, X + e * (l / 2 + 0.005), y - e * (w / 2 - 0.07), zs + 0.08, e, 0);
      for (let i = 0; i < n; i++) {
        const z = lv(i);
        for (const [x, v] of legs) i ? g.ins(x, v, z - hb - 0.012, hb, rb.r * 0.6, rb.rc * 0.6) : g.ins(x, v, zs + 0.1, cn.ins, ri.r * 0.7, ri.rc * 0.7);
        gridBox(X, y, z, l, w, h, i + 1 < n);
      }
      // The way through: in at the top box's near end, over by a link at the far end of each pair, out of the lowest
      const y1 = y + w * 0.2, y2 = y - w * 0.2, zu = lv(n - 1) + h - 0.2, zl = lv(0) + 0.2, bush = (e, yy, z, len) => { const x = X + e * l / 2; d.box(x + e * 0.006, yy, z - 0.08, 0.012, 0.16, 0.16, 'steelw'); g.insAx([x + e * 0.012, yy, z], [x + e * len, yy, z], 0.055, 0.03); d.cylAx([x + e * len, yy, z], [x + e * (len + 0.08), yy, z], 0.014, 'brass'); };
      bush(1, y1, zu, lb); bush(1, y2, zl, lb);
      for (let i = 0; i + 1 < n; i++) { const a = lv(i + 1) + 0.18, b = lv(i) + h - 0.18, x = X - l / 2 - 0.26; bush(-1, y, a, 0.22); bush(-1, y, b, 0.22); d.box(x, y, b - 0.03, 0.01, 0.05, a - b + 0.06, 'cu'); }
      const p = [xF + lb + 0.06, y1, zu], q = [xF + lb + 0.06, y2, zl];
      lead(hang(from(y), p, 0.04, 8));
      if (Z.second) lead([q, [xr, y, zB]]);
      else { lead(hang(q, [xn, y2, zB], 0.02, 6)); clampAt(xn, y2, zB); }
      return X - l / 2 - (n > 1 ? 0.3 : 0.05);
    }
    function frame(x, y, z, l, w) {
      for (const e of [-1, 1]) {
        g.box(x, y + e * (w / 2 - 0.04), z, l, 0.08, 0.1, 'galv').only2d = true;
        steel(d, [x - e * l / 2, y + e * (w / 2 - 0.02), z + 0.05], [x + e * l / 2, y + e * (w / 2 - 0.02), z + 0.05], upn(0.1).map(([a, b]) => [-a, b]).reverse());
        steel(d, [x + e * (l / 2 - 0.02), y - e * (w / 2 - 0.02), z + 0.05], [x + e * (l / 2 - 0.02), y + e * (w / 2 - 0.02), z + 0.05], upn(0.1));
      }
    }
    // One box: corner angles and rails, louvres on its four sides with mesh behind, the grids, and a canopy clear of its top
    function gridBox(x, y, z, l, w, h, seats) {
      const hl = l / 2, hw = w / 2, mt = 'galv', A = LEG(0.05, 0.05, 0.004);
      g.box(x, y, z, l, w, h, 'alu').only2d = true;
      g.box(x, y, z + h + 0.04, l + 0.24, w + 0.24, 0.05, 'alu').only2d = true;
      d.box(x, y, z, l - 0.01, w - 0.01, 0.012, 'fence');
      for (const a of [-1, 1]) for (const b of [-1, 1]) d.ext([x + a * hl, y + b * hw, z], [0, 0, 1], h, A, mt, { u: a === b ? [-a, 0, 0] : [0, -b, 0] });
      const k = Math.max(1, Math.round(l / 0.9)), rows = Math.max(4, Math.round((h - 0.24) / 0.085)), blade = strip([[-0.036, 0.034], [0.004, -0.004], [0.004, -0.026]], 0.002);
      for (const [nx, ny, len, c] of [[0, -1, l, hw], [0, 1, l, hw], [1, 0, w, hl], [-1, 0, w, hl]]) {
        const u = [-ny, nx, 0], at = (a, o, zz) => [x + nx * (c + o) + u[0] * a, y + ny * (c + o) + u[1] * a, zz], sheet = (z1, z2) => plate(d, at(0, 0.001, (z1 + z2) / 2), [nx, ny, 0], rrect(len - 0.012, z2 - z1), 0.003, mt, { u });
        sheet(z + 0.004, z + 0.12); sheet(z + h - 0.12, z + h - 0.004);
        for (let i = 1; i < (nx ? 1 : k); i++) d.box(...at((i / k - 0.5) * len, -0.012, z + 0.12), nx ? 0.03 : 0.05, nx ? 0.05 : 0.03, h - 0.24, mt);
        for (let i = 0; i < rows; i++) d.ext(at(len / 2 - 0.03, 0, z + 0.12 + (i + 0.45) * (h - 0.24) / rows), [-u[0], -u[1], 0], len - 0.06, blade, mt, { u: [nx, ny, 0] });
        d.box(...at(0, -0.05, z + 0.1), nx ? 0.004 : len - 0.06, nx ? len - 0.06 : 0.004, h - 0.2, 'fence');
        bolts(g, [z + 0.06, z + h - 0.06].flatMap(zz => [-0.5, 0, 0.5].map(a => at(a * (len - 0.09), 0.004, zz))), [nx, ny, 0], 0.008);
      }
      // The grids: tiers of stamped plates on rods between the end frames
      const tiers = Math.max(2, Math.round((h - 0.35) / 0.26)), tl = l - 0.24, tw = w - 0.24, th = 0.17, np = Math.min(18, Math.round(tl / 0.055)), comb = [[-tl / 2, 0]];
      for (let i = 0; i < np; i++) { const v = -tl / 2 + 0.03 + i * (tl - 0.06) / (np - 1); comb.push([v - 0.006, 0.01], [v - 0.006, th], [v + 0.006, th], [v + 0.006, 0.01]); }
      comb.push([tl / 2, 0]);
      for (let i = 0; i < tiers; i++) {
        const zt = z + 0.14 + i * (h - 0.35) / tiers;
        d.ext([x, y - tw / 2, zt + th], [0, 1, 0], tw, comb, 'steelw', { u: [1, 0, 0] });
        for (const a of [-1, 1]) d.box(x + a * (hl - 0.03), y, zt, 0.05, w - 0.03, 0.03, mt);
        for (const a of [-1, 1]) for (const b of [-1, 1]) d.cylAx([x + a * (hl - 0.05), y + b * tw * 0.35, zt + 0.03], [x + a * (tl / 2 - 0.045), y + b * tw * 0.35, zt + 0.03], 0.018, 'porc');
      }
      // The roof sheet, and over it the canopy on spacers, wide of the sides
      d.box(x, y, z + h, l, w, 0.012, mt);
      const ze = z + h + 0.055, zr = z + h + 0.095, wc = hw + 0.12;
      d.ext([x - hl - 0.12, 0, 0], [1, 0, 0], l + 0.24, strip([[y - wc, ze - 0.03], [y - wc, ze], [y, zr], [y + wc, ze], [y + wc, ze - 0.03]], 0.003), mt, { u: [0, 1, 0] });
      for (const a of [-1, 1]) for (const b of [-1, 1]) {
        d.box(x + a * (hl - 0.09), y + b * (hw - 0.07), z + h + 0.012, 0.1, 0.1, seats ? 0.136 : 0.05, mt);
      }
      for (const b of [-1, 1]) {
        const q = placard(g, [x - hl * 0.4, y + b * (hw + 0.005), z + h * 0.5], [0, b, 0], 0.3, 0.2, 'hv', { back: 'sign' });
        hotSign(g, [x - hl * 0.4 + q.w / 2 + 0.16, y + b * (hw + 0.005), z + h * 0.5 - 0.02], [0, b, 0], 0.18);
      }
      if (!seats) placard(g, [x + hl * 0.72, y - hw - 0.006, z + h * 0.5], [0, -1, 0], 0.15, 0.1, 'np', { back: 'steelw', part: 'res' });
    }

    // The filter's terminal box: the secondary wiring of its CTs meets here
    function box(x, y) {
      const z = 0.75, w = 0.6, t = 0.28, h = 0.8;
      for (const e of [-1, 1]) { pad(g, x, y + e * 0.22, 0.3, 0.1); d.box(x, y + e * 0.22, 0.1, 0.14, 0.14, 0.01, 'galv'); g.box(x, y + e * 0.22, 0.1, 0.05, 0.05, z - 0.1, 'galv'); }
      g.box(x, y, z, t, w, h, 'cab');
      d.box(x, y, z + h, t + 0.1, w + 0.08, 0.02, 'cab');
      plate(d, [x - t / 2, y, z + h / 2], [-1, 0, 0], rrect(w - 0.05, h - 0.06, 0.01), 0.012, 'paint');
      d.box(x - t / 2 - 0.02, y + w / 2 - 0.09, z + h / 2 - 0.06, 0.02, 0.03, 0.12, 'steelw');
      for (const q of [0.12, h - 0.2]) d.cyl(x - t / 2 - 0.008, y - w / 2 + 0.03, z + q, 0.009, 0.08, 'steel');
      for (const i of [-1, 0, 1]) { d.cyl(x, y + i * 0.13, -0.4, 0.024, z + 0.4, 'duct'); d.cyl(x, y + i * 0.13, z - 0.03, 0.034, 0.03, 'brass'); }
      riser(g, x, y + 0.22 + 0.029, 0.35, 0, 1);
    }
  },
});
