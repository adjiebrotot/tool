/* The lighting pole: what each parameter does, in figures, and that it holds together. */
import { make, solid, box, near, assert, loose } from './lib.mjs';
import { poleSize } from '../../builder/js/parts/pole.js';

const mk = (P = {}) => make('light', P), of = (o, f) => solid(o).filter(f);
// A floodlight: its lens, a white plate facing out and down
const lens = o => of(o, q => q.k === 'ext' && q.m === 'sign'), way = q => Math.atan2(q.a[1], q.a[0]);

// H: the top of the pole, and what a pole that high carries and how it comes down
for (const H of [3, 4, 8, 10, 25, 35]) { const o = mk({ H }), b = box(of(o, q => q.k === 'ext' && q.flat)); near(b.hi[2], H, 1e-6); assert.ok(lens(o).every(q => Math.abs(q.p[2] - H) < 0.6), 'at the top'); const s = poleSize(H); near(o.foot.x, s.side / 2); }
assert.deepEqual([4, 6, 10, 25].map(H => { const P = mk({ H }).P; return [P.n, P.aim, P.watt, P.low]; }), [[1, 'one', 60, 'fixed'], [1, 'one', 60, 'hinge'], [2, 'one', 200, 'winch'], [6, 'all', 500, 'winch']]);
{ const w = H => poleSize(H).rb; assert.ok(w(4) < w(10) && w(10) < w(30)); assert.equal(of(mk({ H: 30 }), q => q.k === 'bolts')[0].pts.length > of(mk({ H: 6 }), q => q.k === 'bolts')[0].pts.length, true); }
// n: as many floodlights as asked; aim: one way, both ways or all round
for (const aim of ['one', 'two', 'all']) for (let n = 1; n <= 8; n++) {
  const l = lens(mk({ aim, n })), a = l.map(way); assert.equal(l.length, n, aim);
  if (aim === 'one') assert.ok(a.every(v => Math.abs(v) < 1e-6));
  if (aim === 'two') assert.equal(a.filter(v => Math.abs(v) < 1e-6).length, Math.ceil(n / 2));
  if (aim === 'all' && n > 2) { const s = a.map(v => (v + 2 * Math.PI) % (2 * Math.PI)).sort((x, y) => x - y); s.slice(1).forEach((v, i) => near(v - s[i], 2 * Math.PI / n, 1e-6)); }
}
// dip: how far below level each looks
for (const dip of [15, 40, 85]) for (const q of lens(mk({ dip, n: 3, aim: 'all' }))) near(Math.asin(-q.a[2]) * 180 / Math.PI, dip, 1e-6);
// low: a winch has its carriage, rope and tall door; a hinge its flanges and pin; a fixed pole neither
{ const rope = o => of(o, q => q.k === 'tube' && q.m === 'steelw' && q.r === 0.004).length, flange = o => of(o, q => q.k === 'cyl' && q.m === 'steel' && q.len === 0.025).length; assert.deepEqual(['winch', 'hinge', 'fixed'].map(low => [rope(mk({ low })), flange(mk({ low }))]), [[2, 0], [0, 2], [0, 0]]); }
// Earthed once, and nothing hangs in the air
for (const P of [{}, { H: 3 }, { H: 6 }, { H: 35, n: 8 }, { n: 5, aim: 'two' }, { n: 2, aim: 'all' }, { low: 'hinge' }, { low: 'fixed' }]) { const o = mk(P); assert.equal(of(o, q => q.earthTail).length, 1); assert.deepEqual(loose(of(o, q => !q.earthTail)), [], JSON.stringify(P)); }
