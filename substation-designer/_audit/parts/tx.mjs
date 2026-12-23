/* The power transformer: what each of its ratings and choices does to it, in figures, and that what
   hangs on the tank touches it. Run by parts.mjs. */
import { make, solid, box, points, near, assert } from './lib.mjs';
import { tapPlan, zGrow } from '../../builder/js/parts/power-transformer.js';
import { breathers, jackPad, wallBays } from '../../builder/js/parts/tank.js';

const tx = (P = {}) => { const m = make('tx', P); return { ...m, s: solid(m) }; };
const zt = P => 0.6 + P.H, zc = P => zt(P) + 0.1;
const of = (m, mat, k) => m.s.filter(q => q.m === mat && (!k || q.k === k));
const ok = assert.ok, eq = assert.equal;
// The main and tap changer breathers: glass cylinders standing on end
const breath = m => of(m, 'glass', 'cyl').filter(q => q.a[2] === 1 && q.r > 0.05);
// The tap changer's heads: the plain cylinder the drawings show of each
const heads = m => m.prims.filter(q => q.only2d && q.k === 'cyl' && q.len === 0.18 && Math.abs(q.p[2] - zc(m.P)) < 1e-6);
const cells = m => m.s.filter(q => q.k === 'ins');

const d = tx(), big = tx({ mva: 500, hv: 400, lv: 220 }), small = tx({ mva: 5, hv: 33, lv: 11 });

// mva, hv, lv: a bigger rating is a bigger tank; a higher voltage taller porcelain, wider apart
ok(big.P.L > d.P.L && d.P.L > small.P.L && big.P.oil > d.P.oil);
const reach = (m, k) => m.term[k][1][2] - zc(m.P);
ok(reach(big, 'hv') > 1.8 * reach(d, 'hv') && reach(d, 'hv') > 1.8 * reach(small, 'hv'));
ok(reach(tx({ lv: 132 }), 'lv') > 1.4 * reach(tx({ lv: 66 }), 'lv'));
ok(big.P.hvS > d.P.hvS);
// ... more breathers in series from 66 and from 220 kV, one more for the tap changer
for (const [hv, n] of [[33, 1], [132, 2], [400, 3]]) { eq(breathers(hv), n); eq(breath(tx({ hv, mva: 60, lv: 11 })).length, n + 1, `breathers at ${hv} kV`); }
// ... the cover bolted to 100 MVA, welded from there; heavier jacking pads over 60 t
const rim = m => m.s.filter(q => q.k === 'bolts' && Math.abs(q.pts[0][2] - zc(m.P)) < 0.06 && q.pts.length > 40).length;
ok(rim(d) > 0 && rim(big) === 0);
ok(jackPad(100).c > jackPad(40).c);
// ... stiffeners no further apart than 1.55 m, whatever the length
for (const L of [2, 6.4, 12, 20]) { const { ribs, bays } = wallBays(L); eq(bays.length, ribs.length - 1); ok(ribs[1] - ribs[0] < 1.55); }

// vector: a neutral only where the star or auto has one, a tertiary only where there is one
const D = tx({ vector: 'Dyn11' }), YY = tx({ vector: 'YNyn0' }), YD = tx({ vector: 'YNd1' });
ok(!D.term.n && D.term.ln && YY.term.n && YY.term.ln && YD.term.n && !YD.term.ln);
const bar = (m, s) => m.s.filter(q => q.k === 'tube' && q.m === 'cu' && q.r === 0.02 && Math.sign(q.pts[q.pts.length - 1][0]) === s).length;
eq(bar(D, 1), 0); eq(bar(D, -1), 1); eq(bar(YY, 1), 1); eq(bar(YY, -1), 1);
// ... the bar runs from the neutral's terminal down to a link within reach
{ const b = YD.s.find(q => q.k === 'tube' && q.m === 'cu' && q.r === 0.02), e = b.pts[b.pts.length - 1]; near(b.pts[0][1], YD.term.n[1]); near(b.pts[0][2], YD.term.n[2], 1e-6); ok(e[2] > 0.6 && e[2] < 0.9 && e[0] > YD.P.W / 2 + 0.3); }

// tv: a loaded tertiary brings out three bushings, taller for more kV; a buried one, two joined and
// earthed, or one where the cover has no room for two
const T11 = tx({ vector: 'YNyn0d1', lv: 66, tv: 11 }), T33 = tx({ vector: 'YNyn0d1', lv: 66, tv: 33 }), T0 = tx({ vector: 'YNyn0d1', lv: 66, tv: 0 });
eq(T11.term.tv.length, 3); ok(!T0.term.tv);
ok(reach(T33, 'tv') > 1.1 * reach(T11, 'tv'));
eq(cells(big).length - cells(tx({ mva: 500, hv: 400, lv: 220, tv: 0 })).length, 1); eq(cells(T11).length - cells(T0).length, 2);

// z: the default leaves the tank as it was; more impedance is a wider, longer tank with more oil, as
// the leakage channel grows with it
eq(zGrow(d.P), 0);
const zh = tx({ z: d.P.z * 1.5 }), zl = tx({ z: d.P.z * 0.7 });
near(zh.P.W - d.P.W, 2 * 0.13 * 0.5, 0.011, 'width gained'); ok(zh.P.L > d.P.L && zh.P.oil > d.P.oil);
ok(zl.P.W < d.P.W && zl.P.oil < d.P.oil);

// taps: the table of the IEEMA manual, and what it asks of the head and the dial
{ const t = tapPlan({ mva: 100, hv: 220, lv: 66, vector: 'YNyn0', taps: '+/-10 %, 17 positions', oltc: 'oltc' }); near(t.I, 291.6, 1); near(t.step, 1588, 2); eq(t.heads, 1); }
for (const [taps, n, hi, lo] of [['+/-10 %, 17 positions', 17, 10, 10], ['+/-8 x 1.25 %', 17, 10, 10], ['+5/-15 % in 16 steps', 17, 5, 15], ['±5 %, 5 positions', 5, 5, 5], ['whatever', 17, 10, 10], ['', 17, 10, 10]]) { const t = tapPlan({ mva: 60, hv: 132, lv: 33, vector: 'YNd1', oltc: 'oltc', taps }); assert.deepEqual([t.n, t.hi, t.lo], [n, hi, lo], taps); }
const wide = tapPlan({ ...d.P, taps: '+/-20 %, 17 positions' }), fine = tapPlan({ ...d.P, taps: '+/-5 %, 33 positions' }), mid = tapPlan(d.P);
ok(wide.R > mid.R && mid.R > fine.R && wide.oct > fine.oct);
near(mid.R, 0.37 * mid.k, 0.006);                                  // 740 mm at 278 kVA a step
eq(heads(d).length, 1); eq(heads(big).length, 3); eq(tapPlan(big.P).heads, 3);
// ... all heads on the cover, and the shaft from the first to the drive on the wall
{ const c = heads(big).map(q => box([q])); for (const b of c) ok(b.lo[0] > -big.P.W / 2 && b.hi[0] < big.P.W / 2 && Math.max(-b.lo[1], b.hi[1]) < big.P.L / 2); }

// oltc: off circuit there is no head, only a hand wheel with a stop for each position
const off = tx({ oltc: 'detc', taps: '+/-5 %, 5 positions' });
eq(heads(off).length, 0);
eq(off.s.filter(q => q.k === 'ext' && q.holes && q.holes.length === 5 && q.m === 'sign').length, 1);
eq(breath(off).length, breathers(132));

// cooling and cooler: fans from ONAF, pumps from OFAF, unit coolers with their own fans and pump
const fans = m => m.s.filter(q => q.k === 'rotor'), rad = m => m.s.filter(q => q.m === 'rad').length;
const on = tx({ cooling: 'ONAN' }), of1 = tx({ cooling: 'OFAF' }), un = tx({ cooling: 'OFAF', cooler: 'unit' });
eq(fans(on).length, 0); ok(fans(d).length > 0 && fans(of1).length > 0);
ok(rad(un) < rad(of1)); ok(fans(un).length % (2 * un.P.radN) === 0 && fans(un).length / (2 * un.P.radN) >= 2);
for (const m of [of1, un]) ok(box(m.s.filter(q => /rad|fan/.test(q.m))).hi[1] <= m.P.L / 2 + 1.2, 'coolers within the length kept for them');
eq(tx({ cooler: 'unit' }).s.length, d.s.length, 'unit coolers only with pumped oil');
const pumps = m => m.s.filter(q => q.k === 'cyl' && q.m === 'cab' && q.len === 0.4 && !q.only3d).length;
for (const [n, k] of [[1, 2], [2, 4], [3, 6], [6, 6]]) eq(pumps(tx({ cooling: 'OFAF', cooler: 'unit', radN: n })), k, 'a pump to each unit cooler, as many as fit');

// radN, L, W, H: as set
eq(tx({ radN: 0 }).s.filter(q => q.m === 'rad').length, 0);
const cover = m => box(m.s.filter(q => q.k === 'ext' && q.m === 'tank' && q.a[2] === 1 && q.p[2] < 0.7));
for (const P of [{}, { L: 8 }, { W: 3.5 }, { H: 4.5 }]) { const m = tx(P), b = cover(m); near(b.size[0], m.P.W, 0.01); near(b.size[1], m.P.L, 0.01); near(b.hi[2], zt(m.P), 0.03); }
// hvS, lvS: the phases stand at them
near(tx({ hvS: 1.9 }).term.hv[2][1], 1.9); near(tx({ lvS: 0.9 }).term.lv[2][1], 0.9);
// hvTerm, lvTerm: a cable connection has no open bushing
ok(cells(tx({ hvTerm: 'cable' })).length < cells(d).length && cells(tx({ lvTerm: 'bush' })).length > 0 && tx({ hvTerm: 'cable' }).term.hvCable);
// oil: a fatter conservator, a second relief device over 40 000 L
const cons = m => Math.max(...m.s.filter(q => q.k === 'cyl' && q.m === 'tank' && q.a[1] === 1).map(q => q.r));
ok(cons(tx({ oil: 60000 })) > cons(d));

/* It holds together, small and large, whatever is chosen: every breather, valve and box on the tank's
   walls is over the plinth, and nothing of the tank is under it or off the plinth's ends */
for (const P of [{}, { mva: 2, hv: 33, lv: 11 }, { mva: 500, hv: 400, lv: 220 }, { mva: 40, lv: 66, vector: 'YNyn0d1', oltc: 'detc' }, { vector: 'Dyn11', hvTerm: 'cable' }]) {
  const m = tx(P), top = m.consTop;
  for (const q of m.s) for (const p of points(q)) ok(p.every(Number.isFinite), 'a figure missing in ' + q.k);
  for (const b of breath(m)) { const z0 = b.p[2]; ok(z0 > 0.9 && z0 < zt(m.P), 'breather at a height to be read'); ok(m.s.some(q => q.k === 'tube' && q.pts.some(p => Math.hypot(p[0] - b.p[0], p[1] - b.p[1]) < 0.02 && Math.abs(p[2] - (z0 + b.len)) < 0.1)), 'breather on its pipe'); }
  ok(m.term.hv.every(t => t[2] > zc(m.P) || m.term.hvCable) && top > zc(m.P));
}

/* A design saved before version 3 with its impedance set by hand keeps the tank and oil it was drawn
   with; one saved since follows the impedance */
{
  const { normalise } = await import('../../builder/js/model.js'), { DEFS, resolveParams } = await import('../../builder/js/library.js');
  const at = (v, P) => resolveParams(DEFS.tx, normalise({ v, items: [{ id: 'i1', type: 'tx', x: 0, y: 0, P }] }).items[0].P, {});
  const pick = q => [q.L, q.W, q.oil], plain = pick(at(3, { mva: 60 }));
  assert.deepEqual(pick(at(2, { mva: 60, z: 14 })), plain);
  assert.notDeepEqual(pick(at(3, { mva: 60, z: 14 })), plain);
  assert.deepEqual(pick(at(2, { mva: 60, z: 14, L: 7, W: 3.3, oil: 40000 })), [7, 3.3, 40000]);
  assert.deepEqual(normalise({ v: 2, items: [{ id: 'i1', type: 'tx', x: 0, y: 0, P: { mva: 60 } }] }).items[0].P, { mva: 60 });
}
