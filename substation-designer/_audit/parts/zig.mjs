/* The earthing transformer: what each parameter does, in figures, and that it holds together. */
import { make, solid, box, near, assert, loose } from './lib.mjs';
import { zigKva, zigMass } from '../../builder/js/parts/earthing-transformer.js';

const mk = (P = {}) => make('zig', P), of = (o, f) => solid(o).filter(f), full = P => mk(P).P, kva = P => zigKva(full(P)), M = P => zigMass(full(P));
const fins = o => of(o, q => q.k === 'ext' && q.m === 'rad' && q.pg.length > 20), bush = o => of(o, q => q.k === 'ins'), tank = o => box(of(o, q => q.k === 'ext' && q.m === 'tank' && q.a[2] === 1 && q.len > 0.4)).size;
const handles = o => of(o, q => q.k === 'ext' && q.m === 'sign').length, base = mk();

/* Against a real one: Tianan, 34.5 kV, 3600 A for 10 s with a 300 kVA winding, conservator: 1750 kg of oil
   (1989 L at 0.88), 7000 kg, 2.28 m long over the cooling. And IEEE 32: 3 % of the short-time current for
   good after a 10 s rating, 7 % after 1 min, which the frame's rating covers in between */
{ const P = { hv: 34.5, amps: 3600, sec: 10, aux: 300, tank: 'cons' }; near(M(P).oil * 0.88, 1750, 180, 'oil'); near(M(P).kg, 7000, 900, 'mass'); near(tank(mk(P))[0], 2.28, 0.25, 'length'); }
assert.equal(kva(), 790, 'the default stays the tank it was');
for (const P of [{}, { sec: 60 }, { amps: 1000, sec: 30 }]) { const p = full(P), cont = p.sec >= 60 ? 0.07 : 0.03; assert.ok(kva(P) >= p.hv * p.amps / Math.sqrt(3) * cont, 'its continuous current'); }

// amps, sec and hv: each more is a larger tank, more oil and more mass, without a step
for (const [k, vs] of [['amps', [100, 400, 1000, 3000]], ['sec', [1, 10, 30, 60]], ['hv', [11, 22, 33, 66]]]) for (let i = 1; i < vs.length; i++) {
  const a = { [k]: vs[i - 1] }, b = { [k]: vs[i] }; assert.ok(kva(b) > kva(a) && M(b).kg > M(a).kg && M(b).oil > M(a).oil, k + ' ' + vs[i]); const [A, B] = [a, b].map(P => tank(mk(P))); assert.ok(B[0] * B[1] > A[0] * A[1], k); }
near(kva({ hv: 20, amps: 400, sec: 30 }) / kva({ hv: 20, amps: 400 }), 1.5, 0.02, '30 s against 10 s');
{ let was = 0; for (let a = 50; a <= 5000; a += 50) { const v = kva({ amps: a }); assert.ok(v >= was && v - was < 200); was = v; } }
// hv: the neutral's bushing is of a lower class than the lines' on 33 kV and above, the same below
{ const l = o => { const b = bush(o), n = b.find(q => Math.abs(q.p[0] - o.term.n[0]) < 1e-6 && Math.abs(q.p[1] - o.term.n[1]) < 1e-6); return [n.len, Math.max(...b.filter(q => q !== n).map(q => q.len))]; };
  const [n, h] = l(mk({ hvTerm: 'bush' })); near(n, 0.13 + 24 * 0.0085, 1e-9); assert.ok(h > n); const [a, b] = l(mk({ hv: 11, hvTerm: 'bush' })); near(a, b, 1e-9); }
// aux: its LV cable box, its cables and the tap changer come with the winding, and a larger tank
{ const o = mk({ aux: 200 }), big = mk({ aux: 1600 }), cab = o => of(o, q => q.k === 'tube' && q.m === 'cable').length; assert.equal(kva({ aux: 200 }), 990); assert.ok(!base.term.lv && o.term.lv); assert.equal(handles(base), 0); assert.equal(handles(o), 1);
  assert.equal(cab(base), 3); assert.equal(cab(o), 3 + 4); assert.ok(cab(big) > cab(o) + 10); }
// hvTerm: three more bushings on the cover in place of the cable box
assert.equal(bush(base).length, 1); assert.equal(bush(mk({ hvTerm: 'bush' })).length, 4); assert.ok(base.term.hvCable && !mk({ hvTerm: 'bush' }).term.hvCable);
// tank: fins, or a conservator with its gas relay that stands clear over the neutral's bushing
{ const c = mk({ tank: 'cons' }), v = of(c, q => q.k === 'cyl' && q.m === 'tank' && Math.abs(q.a[1]) === 1 && q.r > 0.14 && q.r < 0.32 && q.len > 0.45)[0]; assert.ok(fins(base).length && !fins(c).length && fins(mk({ amps: 5000, sec: 30, tank: 'sealed' })).length); assert.ok(v.p[2] - v.r > c.term.n[2] + 0.12, 'clear of the terminal'); assert.ok(!fins(mk({ hv: 66 })).length, '66 kV has a conservator'); }
// bund: outside the plinth, with room left inside its foot for the neutral's cable to come down past the wall (earth.js: 0.12 in from the foot)
for (const P of [{}, { amps: 5000, sec: 60 }]) { const b = mk({ ...P, bund: 'wall' }), w = box(of(b, q => q.k === 'box' && q.m === 'conc' && q.s[0] === 0.12)); assert.ok(b.foot.x - 0.12 > w.hi[0] + 0.02 && b.foot.x > mk(P).foot.x + 0.4); assert.deepEqual(b.term, mk(P).term); }
// shedPitch
if ('shedPitch' in mk({ hvTerm: 'bush' }).P) { const n = P => bush(mk({ hvTerm: 'bush', ...P })).reduce((a, q) => a + q.n, 0); assert.ok(n({ shedPitch: 40 }) > n({ shedPitch: 120 })); }
assert.deepEqual([base.P.tank, base.P.bund], ['auto', 'none'], 'a design saved before opens as it was');

const bad = [];
for (const P of [{}, { hvTerm: 'bush' }, { aux: 200 }, { tank: 'cons' }, { tank: 'cons', hvTerm: 'bush', aux: 500 }, { hv: 66 }, { hv: 66, hvTerm: 'bush', aux: 100 }, { hv: 1, amps: 50, sec: 1 }, { hv: 6.6, amps: 200, hvTerm: 'bush' }, { amps: 5000, sec: 60, aux: 1600, bund: 'wall' }, { hv: 11, amps: 300, aux: 25, tank: 'cons' }]) {
  const o = mk(P), b = box(solid(o).filter(q => q.m !== 'conc' && q.m !== 'cable')), l = [...new Set(loose(solid(o)))], n = JSON.stringify(P);
  if (!(b.hi[0] <= o.foot.x && -b.lo[0] <= o.foot.x && b.hi[1] <= o.foot.y && -b.lo[1] <= o.foot.y)) bad.push('past the plinth ' + n);
  if (l.length) bad.push('hangs in the air ' + n + l);
}
assert.equal(bad.length, 0, bad.join(' | '));
