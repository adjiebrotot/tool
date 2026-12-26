/* The harmonic filter bank: its figures at the power frequency and at its tuned orders, what each parameter
   does, the room round its coils, its live parts apart from earthed steel, and that nothing hangs in the air. */
import { make, solid, points, box, near, assert, classOf, loose } from './lib.mjs';
import { filterOf, filterDims, orderOf, filterName } from '../../builder/js/parts/harmonic-filter.js';
import { clearanceN } from '../../builder/js/parts/common.js';

const mk = (P = {}) => make('hfilter', P), of = (o, f) => solid(o).filter(f);
const cans = o => of(o, q => q.k === 'ext' && q.m === 'paint' && q.len > 0.05), winding = o => of(o, q => q.m === 'enamel' && q.k === 'cyl');
const TYPES = ['single', 'double', 'hp', 'c'], CASES = [{}, { ftype: 'single' }, { ftype: 'hp' }, { ftype: 'double' }, { hv: 11 }, { hv: 33 }, { hv: 33, ftype: 'hp' }, { hv: 33, ftype: 'double' }, { hv: 33, ftype: 'double', mount: 'edge' }, { hv: 33, ftype: 'c', fuse: 'int' }, { hv: 220 }, { hv: 220, ftype: 'double' }, { hv: 400 }, { hv: 400, conn: 'star' }, { h: 1.8 }, { hv: 220, ftype: 'double', h: 1.8, h2: 2.3 }];

/* The filter's impedance at order n, ohm, worked out here from the parts it says it has */
const C = (re, im = 0) => ({ re, im }), add = (a, b) => C(a.re + b.re, a.im + b.im), inv = a => { const m = a.re ** 2 + a.im ** 2; return C(a.re / m, -a.im / m); }, par = (...l) => inv(l.map(inv).reduce(add)), mod = a => Math.hypot(a.re, a.im);
function Zof(P, n, f = 50) {
  const F = filterOf(P, f), w = 2 * Math.PI * f * n, ca = u => C(0, -1e6 / (w * u)), li = m => C(1e-9, w * m / 1000), R = C(F.R || 1e12);
  if (P.ftype === 'c') return add(ca(F.C1), par(R, add(ca(F.C2), li(F.L1))));
  if (P.ftype === 'double') return add(add(ca(F.C1), li(F.L1)), par(R, ca(F.C2), li(F.L2)));
  return add(ca(F.C1), par(R, li(F.L1)));
}
for (const f of [50, 60]) for (const hv of [11, 33, 132, 400]) for (const ftype of TYPES) {
  const P = { ...mk({ hv, ftype }).P }, z = Zof(P, 1, f), low = n => mod(Zof(P, n, f));
  near(-z.im * P.mvar / hv ** 2, 1, 0.02, ftype + ' ' + hv + ' kV gives its Mvar');
  if (ftype === 'single' || ftype === 'double') for (const h of [P.h, ...(ftype === 'double' ? [P.h2] : [])]) assert.ok(low(h) < Math.min(low(h - 0.3), low(h + 0.3)) && low(h) < 0.1 * hv ** 2 / P.mvar, 'its least impedance at ' + h);
  if (ftype === 'c') { near(filterOf(P, f).x2c, filterOf(P, f).xl, 1e-9, 'a C-type tuned to the power frequency'); assert.ok(z.re < 1e-6 * mod(z) * 1e3, 'no loss in its resistor there'); }
  if (ftype === 'hp') assert.ok(low(3 * P.h) < 3 * filterOf(P, f).R, 'low above its tuned order');
}
// ONE's 132 kV, 50 Mvar C-type at the third harmonic has 9.14 uF; two single-tuned arms of 5 Mvar are one double-tuned filter of 10
near(filterOf({ hv: 132, mvar: 50, ftype: 'c', h: 3, q: 2 }).C1, 9.135, 0.01);
/* Published filters at 60 Hz: the Quebec to New England C-type (PSCAD help, Passive Filter Design) and the
   34.5 kV rolling mill's four branches (Energies 2020, 13, 4540, table 2; its 27 and 22.5 uF at orders 4.08
   and 10 do not resonate there with the coils beside them, so those two are left out) */
{ const is = (P, want) => { const F = filterOf(P, 60); for (const k in want) near(F[k] / want[k], 1, 0.025, k + ' of ' + JSON.stringify(P)); };
  is({ hv: 315, mvar: 49, ftype: 'c', h: 3, q: 2 }, { R: 1349, L1: 671, C2: 10.48, C1: 1.31 });
  is({ hv: 34.5, mvar: 10, ftype: 'c', h: 2.6, q: 5.9 }, { R: 269, L1: 54.9, C2: 127.6, C1: 22.32 });
  is({ hv: 34.5, mvar: 10.8, ftype: 'single', h: 4.08 }, { L1: 18.7 });
  is({ hv: 34.5, mvar: 12.5, ftype: 'hp', h: 6, q: 5 }, { R: 81.6, L1: 7.23, C1: 27 });
  is({ hv: 34.5, mvar: 12.3, ftype: 'hp', h: 10, q: 3 }, { R: 28.9, L1: 2.6 });
  // Table 5: the coil of the high-pass at 6 is 0.995 m across and 1.255 m tall
  const c = filterDims({ ...mk({ hv: 34.5, mvar: 12.5, ftype: 'hp', h: 6, q: 5 }).P }).coils[0]; near(c.D / 0.995, 1, 0.12); near(c.H / 1.255, 1, 0.12); }
// Q: C-type 1 to 2.3 and its order 3 (arXiv 1911.07311), high-pass 0.5 to 5 (arXiv 1605.06684); a fifth tuned to 4.7 (EasyPower)
{ const c = mk().P, p = mk({ ftype: 'hp' }).P; assert.ok(c.h === 3 && c.q >= 1 && c.q <= 2.3 && p.q >= 0.5 && p.q <= 5 && mk({ hv: 33 }).P.h === 4.7); }
/* The resistor's boxes: no more than 123 kW to a cubic metre, a Frizlen FS 33432 (66 kW, 0.995 x 0.49 x 1.1 m),
   up to three of the largest box, at any voltage and rating */
for (const hv of [11, 33, 132, 400, 800]) for (const ftype of ['c', 'hp', 'double']) for (const mvar of [1, 10, 50, 200, 360]) {
  const P = mk({ hv, ftype, mvar }).P, { F, res: b } = filterDims(P); assert.ok(F.kW <= 123 * b.n * b.l * b.w * b.h, 'box for ' + F.kW + ' kW'); }
// The neutral side's class holds what the coils and the tank stand at in service, every harmonic added, at any order
for (const hv of [11, 66, 132, 220, 400, 765]) for (const [ftype, h, h2] of [['c', 1.8], ['c', 2.5], ['c', 3], ['single', 1.8], ['single', 4.7], ['hp', 1.8], ['double', 1.8, 2.3], ['double', 4.7, 6.7]]) {
  const P = mk({ hv, ftype, h, ...(h2 ? { h2 } : {}) }).P, F = filterOf(P), up = n => mod(add(Zof(P, n), C(0, F.xc / n))), v = Math.sqrt(3) * F.I * (up(1) + 0.3 * [h, h2].filter(Boolean).reduce((a, n) => a + up(n), 0)) / 1000;
  assert.ok(filterDims(P).cn.Um >= v - 1e-6, hv + ' kV ' + ftype + ' ' + h + ' holds ' + v.toFixed(0) + ' kV'); }
{ const D = { hv: 33, mvar: 10, ftype: 'double', h: 4.7, h2: 6.7, q: 1e6 }, a = h => ({ hv: 33, mvar: 5, ftype: 'single', h });
  for (const n of [1, 3, 5.5, 11]) near(mod(Zof(D, n)) / mod(par(Zof(a(4.7), n), Zof(a(6.7), n))), 1, 1e-3, 'double-tuned at ' + n); }
assert.equal(orderOf({ ftype: 'double', h: 4.7, h2: 3 }), '4.7/5.2'); assert.equal(filterName({ ftype: 'c', h: 3, q: 2 }), 'C-type, h = 3, Q = 2');

const base = mk(), b33 = mk({ hv: 33 });
assert.deepEqual([base.P.ftype, b33.P.ftype, base.P.conn, b33.P.conn, b33.P.fuse], ['c', 'single', 'estar', 'star', 'ext']);
for (const P of CASES) { const o = mk(P); assert.equal(cans(o).length, o.plan.cans, 'every can of the plan ' + JSON.stringify(P)); }

// mvar, hv: more and larger cans, higher racks
assert.ok(mk({ mvar: 100 }).plan.cans > base.plan.cans && mk({ hv: 220 }).plan.series > base.plan.series && base.plan.series > b33.plan.series);
// ftype: a coil a phase, two in a double-tuned one; a resistor in all but a single-tuned
for (const [ftype, n, r] of [['single', 1, 0], ['hp', 1, 1], ['c', 1, 1], ['double', 2, 1]]) { const o = mk({ hv: 33, ftype }); assert.equal(new Set(winding(o).map(q => q.p[0].toFixed(2) + q.p[1].toFixed(2))).size, 3 * n); assert.equal(!!o.res, !!r); }
// h, h2, q: a lower order wants a larger coil, a lower Q a larger resistor
assert.ok(mk({ hv: 33, h: 3 }).coils[0].r > mk({ hv: 33, h: 10.8 }).coils[0].r);
assert.ok(filterOf(mk({ ftype: 'double', h2: 12 }).P).L2 > filterOf(mk({ ftype: 'double', h2: 6.7 }).P).L2);
{ const v = o => o.res.n * o.res.l * o.res.w * o.res.h; assert.ok(v(mk({ ftype: 'hp', q: 1 })) !== v(mk({ ftype: 'hp', q: 10 }))); }
// conn: a star point's CT with its lead into the ground, or a voltage transformer
{ const down = o => of(o, q => q.k === 'tube' && q.m === 'cu' && q.pts.length === 4 && q.pts[0][2] > 1 && q.pts[3][2] < 0).length; assert.deepEqual([down(mk({ conn: 'estar' })), down(mk({ conn: 'star' }))], [1, 0]); }
// mount, fuse, pitch, fenceM; the last two no less than the clearances want
assert.ok(cans(mk({ mount: 'upright' })).every(q => q.a[2] === 1) && cans(base).every(q => Math.abs(q.a[1]) === 1));
assert.deepEqual([b33, mk({ hv: 33, fuse: 'int' })].map(o => of(o, q => q.k === 'cyl' && q.m === 'porcg').length), [b33.plan.cans, 0]);
{ const ys = o => o.term.hv.map(p => p[1]), D = filterDims(base.P).pitch;
  assert.deepEqual(ys(mk({ pitch: D + 1 })), [-D - 1, 0, D + 1]); assert.deepEqual(ys(mk({ pitch: 1.5 })), [-D, 0, D]);
  near(mk({ fenceM: 6 }).foot.y - mk({ fenceM: 5 }).foot.y, 1, 1e-6, 'fence'); assert.equal(mk({ fenceM: 1.5 }).foot.y, base.foot.y); }

/* Magnetic clearance (Trench E600, GE MIRPC-002): one and a half diameters between the axes of two coils, a
   diameter to steel that makes a loop: the racks, the fence, the boxes, the ground's reinforcement. And no
   steel shape goes round a coil or under it but the bolts of its own aluminium columns. */
for (const P of CASES) {
  const o = mk(P), tag = JSON.stringify(P), pitch = Math.abs(o.term.hv[0][1]), D = o.coils.map(c => 2 * c.r);
  assert.ok(pitch >= 1.5 * Math.max(...D) - 1e-6, 'phases ' + tag);
  if (o.coils[1]) assert.ok(o.coils[0].x - o.coils[1].x >= 0.75 * (D[0] + D[1]) - 1e-6, 'coils in line ' + tag);
  const steel = of(o, q => (q.m === 'steel' || q.m === 'galv' || q.m === 'steelw') && (q.k === 'ext' || q.k === 'box') && Math.max(...box([q]).size) > 0.5).map(q => box([q]));
  assert.ok(steel.length > 20);
  for (const c of o.coils) for (const y of [-pitch, 0, pitch]) {
    assert.ok(o.foot.y - Math.abs(y) - c.r >= 2 * c.r - 1e-6 && o.foot.x - Math.abs(c.x) - c.r >= 2 * c.r - 0.5, 'fence ' + tag);
    for (const b of steel) {
      const dx = Math.max(b.lo[0] - c.x, c.x - b.hi[0], 0), dy = Math.max(b.lo[1] - y, y - b.hi[1], 0), dz = Math.max(b.lo[2] - c.z - c.h, c.z - b.hi[2], 0), a = Math.max(Math.hypot(dx, dy) - c.r, 0);
      assert.ok(Math.hypot(a, dz) >= 0.95 * 2 * c.r, 'steel ' + Math.hypot(a, dz).toFixed(2) + ' m from a coil of ' + (2 * c.r) + ' m ' + tag);
    }
  }
}

/* The line's own metal, all that touches a terminal, keeps the air gap N from metal joined to earth, and the
   fence N + 1.5 m from it (IEC 61936-1); each terminal is on its pad */
for (const P of CASES) {
  const o = mk(P), all = solid(o), tag = JSON.stringify(P), c = classOf(o.P.hv), N = clearanceN(c.Um, c.LI, c.SI).pe / 1000;
  for (const t of o.term.hv) {
    assert.ok(all.some(q => q.k === 'ext' && q.m === 'alu' && points(q).some(p => Math.abs(p[2] - t[2]) < 0.012 && Math.hypot(p[0] - t[0], p[1] - t[1]) < 0.12)), 'terminal on its pad ' + tag);
    assert.ok(o.foot.x - t[0] >= N + 1.5 - 1e-6 && t[2] >= classOf(o.P.hv).ins + 0.5, 'fence and height ' + tag);
  }
  near(o.term.hv[1][1], 0); assert.ok(o.term.hv.every(t => t[0] === o.term.hv[0][0] && t[2] === o.term.hv[0][2]));
  assert.deepEqual([...new Set(loose(all))], [], 'hangs in the air ' + tag);
}

// One earth stud on every coil column and on each stand; the plates say which piece they are on
{ const n = o => of(o, q => q.pic === 'np').map(q => q.part || 'unit'), s = new Set(n(mk({ ftype: 'double' })));
  assert.deepEqual([...s].sort(), ['bank', 'coil', 'coil2', 'res', 'second', 'unit']); }
