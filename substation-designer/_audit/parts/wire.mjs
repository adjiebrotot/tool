/* What each parameter of a conductor does, in figures (parts.mjs runs it): in the library's sample of
   it, and in a yard, where conductors.js runs it from terminal to terminal. */
import { make, solid, box, near, assert } from './lib.mjs';
import { normalise } from '../../builder/js/model.js';
import { layout } from '../../builder/js/layout.js';
import { schedule } from '../../builder/js/schedule.js';
import * as CN from '../../builder/js/conductors.js';
import { strandOf, amps, cableOf, wallOf, lugOf, gradient, makeWords } from '../../builder/js/parts/leads.js';

const drawn = p => p.prims.filter(q => q.k === 'tube' && !q.only3d), fit = p => solid(p).filter(q => q.only3d);
const M = { cond: 'cond', tube: 'alu', cable: 'cable', ctrl: 'cable', ew: 'steelw', earth: 'cu' };

/* ---- the tables, against the makers' (Prysmian Australia 2022, APAR, ABB rev 5, AFL) ---- */
// AAC: mm, wires, mm2, kg/km, A in summer noon sun
for (const [d, n, A, kg, I] of [[11.3, 7, 77.3, 212, 309], [18.8, 19, 210, 576, 568], [22.8, 37, 307, 845, 715], [26.3, 37, 409, 1120, 851], [29.3, 61, 506, 1400, 967], [33.8, 61, 674, 1860, 1150], [49.5, 91, 1450, 4010, 1828]]) {
  const S = strandOf(d, 'AAC'), own = amps(d, 28.3e-9 / S.al * 1e6 * 1.02);
  assert.equal(S.nAl, n, `AAC ${d} mm`); near(S.al / A, 1, 0.02, `AAC ${d} mm, mm2`); near(S.kg * 1000 / kg, 1, 0.02, `AAC ${d} mm, kg/km`); near(own / I, 1, 0.08, `AAC ${d} mm, A`);
}
// ACSR: mm, aluminium and steel wires, kg/km
for (const [d, al, st, kg] of [[9, 6, 1, 171], [21, 30, 7, 973], [24.5, 30, 7, 1320], [27, 54, 7, 1440], [31.5, 54, 7, 1960], [42.8, 54, 19, 3600]]) {
  const S = strandOf(d, 'ACSR'); assert.deepEqual([S.nAl, S.nSt], [al, st], `ACSR ${d} mm`); near(S.kg * 1000 / kg, 1, 0.04, `ACSR ${d} mm, kg/km`);
}
{ const S = strandOf(28.11, 'ACSR 26/7'); assert.deepEqual([S.nAl, S.nSt], [26, 7], 'Drake'); near(S.kg, 1.627, 0.05, 'Drake kg/m'); }
{ const S = strandOf(28.2, 'ACCC'); assert.equal(S.nAl, 18, 'ACCC Drake'); near(S.dc, 9.5, 0.2, 'its core'); near(S.kg, 1.566, 0.06, 'its kg/m'); }
near(cableOf(86, 145).mm2, 1000, 0, 'a 132 kV cable'); near(cableOf(133, 420).t, 27, 0, 'a 400 kV cable'); near(cableOf(63, 72.5).t, 9, 0, 'a 66 kV cable'); near(cableOf(57, 36).t, 8, 0, 'a 33 kV cable'); near(wallOf(89), 5.5, 0.01, '89 mm pipe'); near(wallOf(219), 8.2, 0.01, '219 mm pipe');
assert.equal(lugOf(21).ny * 2, 2, 'two holes to 24 mm'); assert.equal(lugOf(28).ny * 2, 4, 'four from there');
{ const one = gradient(420, 1.4, 1, 45, 6), two = gradient(420, 1.6, 2, 45, 6); assert.ok(one.E > one.most && two.E < one.E, 'one thin conductor at 400 kV glows'); }

/* ---- the sample ---- */
for (const kind in M) { const p = make('wire', { kind }); assert.ok(drawn(p).every(q => q.m === M[kind]) && drawn(p).length === (['cond', 'tube', 'cable'].includes(kind) ? 3 : 1), kind); assert.ok(p.prims.every(q => JSON.stringify(q).indexOf('null') < 0), kind + ' is in numbers'); }
for (const kind of ['cond', 'tube', 'cable']) assert.equal(drawn(make('wire', { kind, ph: '1' })).length, 1, kind + ', one conductor');
for (const d of [12, 28, 60]) { const p = make('wire', { d }); near(drawn(p)[0].r, d / 2000, 1e-9, 'diameter'); assert.equal(drawn(p)[0].st[0], strandOf(d, '').layers.at(-1), 'its outside strands'); }
for (const n of [1, 2, 3, 4]) assert.equal(drawn(make('wire', { n })).length, 3 * n, n + ' a phase');
assert.equal(drawn(make('wire', { kind: 'cable', n: 2 })).length, 6, 'two cables a phase');
for (const bsp of [150, 300, 450]) { const [a, b] = drawn(make('wire', { n: 2, bsp, ph: '1' })); near(Math.hypot(...a.pts[8].map((v, i) => v - b.pts[8][i])), bsp / 1000, 1e-6, 'spacing in the bundle'); }
assert.ok(fit(make('wire', { n: 2 })).length > fit(make('wire', { n: 1 })).length, 'a bundle has spacers and their clamps');
for (const p of [1.5, 4]) near(drawn(make('wire', { p }))[2].pts[0][1], p, 1e-9, 'phase spacing');
{ // cables: flat, and touching in a triangle
  const at = P => drawn(make('wire', { kind: 'cable', d: 90, ...P })).map(q => q.pts[4]), gap = (a, b) => Math.hypot(a[1] - b[1], a[2] - b[2]), flat = at({ p: 0.2 }), tri = at({ p: 0.09 });
  near(gap(flat[0], flat[1]), 0.2, 1e-9, 'flat'); near(flat[1][2], flat[0][2], 1e-9, 'flat');
  for (const [i, j] of [[0, 1], [1, 2], [0, 2]]) near(gap(tri[i], tri[j]), 0.09, 1e-4, 'trefoil');
}
for (const z of [6, 15]) near(make('wire', { z }).height, z, 1e-9, 'height');
for (const sag of [0, 3, 10]) { const q = drawn(make('wire', { sag, ph: '1' }))[0].pts; near(q[0][2] - q[8][2], 10 * sag / 100, 1e-6, 'sag'); }
assert.ok(solid(make('wire', { kind: 'tube' })).some(q => q.k === 'ins') && !solid(make('wire', { kind: 'tube', sup: 'none' })).some(q => q.k === 'ins'), 'a tube carried between its ends');
{ // end fittings: a hexagon pressed on, two halves bolted, a copper braid; braids at a tube, or a plate
  const f = (fit, kind = 'cond') => solid(make('wire', { kind, fit, ph: '1' })).filter(q => q.only3d && box([q]).lo[0] < -4), hex = l => l.some(q => q.flat), cu = l => l.some(q => q.m === 'cu');
  assert.ok(hex(f('auto')) && hex(f('comp')) && !hex(f('bolt')) && cu(f('flex')) && !cu(f('comp')), 'on a conductor');
  const two = fit => solid(make('wire', { n: 2, fit, ph: '1' })).filter(q => q.only3d && box([q]).lo[0] < -4);
  assert.ok(hex(two('auto')) && !hex(two('bolt')) && cu(two('flex')) && !cu(two('comp')), 'on a bundle');
  const braids = l => l.filter(q => q.k === 'tube').length;
  assert.ok(braids(f('auto', 'tube')) >= 2 && !braids(f('comp', 'tube')) && f('bolt', 'tube').length > f('comp', 'tube').length, 'on a tube');
}
near(make('wire', { kind: 'cable' }).height, -0.5, 1e-9, 'in a trench'); near(make('wire', { kind: 'cable', lay: 'direct' }).height, -0.9, 1e-9, 'buried');
{ // make: the metals of the end cut back
  const m = spec => new Set(solid(make('wire', { spec, ph: '1' })).filter(q => q.only3d && q.k === 'tube').map(q => q.m));
  assert.ok(!m('AAC').has('steelw') && m('ACSR 54/7').has('steelw') && m('ACCC').has('rubber') && m('Cu').has('cu'), 'its make');
}

/* ---- in a yard ---- */
{
  const T = JSON.parse((await import('node:fs')).readFileSync(new URL('../../builder/templates.json', import.meta.url), 'utf8')), d = normalise(T.sec132.design), S = layout(d);
  const bay = n => d.yards.flatMap(y => y.bays).find(b => b.name === n), b1 = bay('Line 1'), b2 = bay('Line 2'), el = (b, n) => b.eq.find(e => e.desig === n).id, at = (o, t) => CN.pointOf(S, { o, t }), bld = d.items.find(i => i.type === 'bld');
  const key = CN.runsOf(S, b1.id).find(r => r.key === el(b1, 'Q0') + '.b>' + el(b1, 'T1') + '.a').key, w = CN.runByHand(d, S, b1.id, key); w.pts = [[2, 1.5, 6.2]];
  const rev = CN.addWire(d, at(el(b1, 'G1'), 't'), at(el(b2, 'G1'), 't')), cab = CN.addWire(d, at(el(b1, 'Q0'), 'base'), CN.pointOf(S, { o: bld.id, t: 'base' }), { kind: 'ctrl' });
  const of = (it, P = {}) => { const was = it.P; it.P = { ...was, ...P }; const R = CN.layWire(S, d, it); it.P = was; return R; }, tubes = R => R.out.prims.filter(q => q.k === 'tube' && !q.only3d);
  assert.ok(of(w).posts.length === 3 && of(w, { sup: 'none' }).posts.length === 0, 'posts at its bends');
  near(of(w, { sag: 10 }).out.prims[0].pts.length, of(w).out.prims[0].pts.length, 0, 'sag');
  w.pts = [[2, 1.5]]; near(of(w, { z: 7.5 }).z, 7.5, 1e-9, 'height of its run'); near(of(w, { z: 7.5 }).bends[0][2], 7.5, 1e-9, 'height of its run');
  const far = R => R.paths.map(p => R.ends[1].ph.findIndex(q => Math.hypot(...q.map((v, i) => v - p.at(-1)[i])) < 0.01));
  assert.deepEqual([far(of(rev)), far(of(rev, { ord: 'keep' }))], [[2, 1, 0], [0, 1, 2]], 'phase order');
  assert.ok(of(cab).via.length > 0 && !of(cab, { lay: 'direct' }).via && Math.min(...of(cab, { lay: 'direct' }).route.map(p => p[2])) === -0.9, 'in the trenches, or buried');
  assert.equal(tubes(of(cab, { kind: 'cable', ph: '1', n: 3 })).length, 3, 'three cables a phase, side by side');
  near(tubes(of(rev, { n: 2, bsp: 200 })).length, 2 * tubes(of(rev, { n: 1 })).length, 0, 'two a phase');
  w.P = { ...w.P, spec: 'ACSR 54/7', tag: 'off' }; rev.P = { ...rev.P, n: 2 };
  const L = layout(d), q = L.prims.find(q => q.o === w.id && q.st);
  assert.ok(!L.labels.some(l => l.o === w.id) && L.labels.some(l => l.o === rev.id), 'its label on the plan');
  const row = schedule(L, d).find(r => /ACSR 54\/7/.test(r.spec)), len = L.wires[w.id].paths.reduce((a, p) => a + p.slice(1).reduce((s, v, i) => s + Math.hypot(...v.map((x, k) => x - p[i][k])), 0), 0);
  assert.ok(row && q && q.st[0] === strandOf(w.P.d || 28, 'ACSR 54/7').layers.at(-1), 'its make in the schedule and its strands'); near(row.qty, len, 0.06, 'metres');
  // At the ends: a pad bolted on at the breaker's terminals (the current transformer has a barrel of its
  // own that the conductor runs into), nothing on a gantry's string, none of it on the drawings
  const ends = L.prims.filter(q => q.o === w.id && q.only3d);
  assert.ok(ends.filter(q => q.k === 'bolts').length === 3 && !L.prims.some(q => q.o === rev.id && q.only3d && q.k === 'bolts'), 'fittings where it lands on equipment');
  assert.ok(!layout(d, { drawingOnly: true }).prims.some(q => q.only3d && q.L === 'cond'), 'and none while a design is being laid out');
}
for (const [P, re] of [[{ kind: 'cond', d: 27, spec: '' }, /61 wires|37 wires/], [{ kind: 'tube', d: 114 }, /6\.0 mm wall/], [{ kind: 'cable', d: 86 }, /1000 mm/]]) assert.match(makeWords(P, { Um: 145, kv: 132, p: 2.5 }), re, 'its words');
