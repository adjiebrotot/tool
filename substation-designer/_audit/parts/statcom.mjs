/* The STATCOM: what each parameter does, in figures, that its converter is a whole delta behind six
   bushings, and that nothing hangs in the air. */
import { make, solid, box, near, loose, assert, classOf, CLASSES } from './lib.mjs';
import { statcomIssues, cellsOf, busKv, ownTx, pitchMin } from '../../builder/js/parts/statcom.js';
import { oilClearance } from '../../builder/js/classes.js';

const mk = (P = {}) => make('statcom', P), of = (o, k, m) => solid(o).filter(q => q.k === k && q.m === m);
const cells = o => of(o, 'box', 'inox').length, fans = o => of(o, 'rotor', 'fan').length;
// The six halves of the phase reactors, by the axis and the foot of each
const coils = o => { const l = []; for (const q of of(o, 'cyl', 'enamel')) if (!l.some(v => Math.hypot(v[0] - q.p[0], v[1] - q.p[1], v[2] - q.p[2]) < 0.01)) l.push([...q.p]); return l; };
const base = mk();
const CASES = [{}, { house: 'cont' }, { react: 'side' }, { hv: 33, mvar: 20 }, { hv: 33, mvar: 20, house: 'hall' }, { hv: 33, tr: 'own' }, { hv: 66, tr: 'none' }, { hv: 66, tr: 'none', mvar: 200, hvTerm: 'cable' }, { hv: 220, hvTerm: 'cable' }, { hv: 220, mvar: 150, house: 'cont' }, { hv: 400, mvar: 300 }, { fire: 'wall', noise: 'all' }, { house: 'cont', fire: 'wall', react: 'side' }, { hv: 500, mvar: 500 }, { mvar: 5 }];

for (const P of CASES) {
  const o = mk(P), t = JSON.stringify(P);
  assert.equal(cells(o), 3 * cellsOf(o.P), 'the cells of three branches ' + t);
  assert.ok(cellsOf(o.P) * 2.1 >= 1.1 * Math.SQRT2 * busKv(o.P), 'they carry the peak of the bus voltage ' + t);
  assert.equal(coils(o).length, 6, 'half a reactor at each end of a branch ' + t);
  // (but what its breaker and its disconnector show on their own: a gauge and two braces, a few mm off their frames)
  const alone = new Set(['cb', 'ds'].flatMap(k => loose(solid(make(k, {}, busKv(o.P))))));
  assert.deepEqual(loose(solid(o)).filter(q => !alone.has(q)), [], 'nothing hangs in the air ' + t);
  assert.equal(o.term.hv.length, 3);
  // All of it on its own ground, but for the bund and what lies under the ground
  const up = box(solid(o).filter(q => q.k !== 'bolts' && box([q]).hi[2] > 0.35));
  assert.ok(up.hi[0] <= o.foot.x + 0.6 && -up.lo[0] <= o.foot.x + 0.05 && Math.max(up.hi[1], -up.lo[1]) <= o.foot.y + 0.05, 'inside its ground ' + t);
  // The coils of two branches 1.7 diameters apart
  const D = o.plan.coil.D, y = [...new Set(coils(o).map(q => q[1].toFixed(2)))].map(Number).sort((a, b) => a - b);
  assert.ok(Math.min(...y.slice(1).map((v, i) => v - y[i])) >= 1.7 * D - 0.02, 'coils apart ' + t);
  // The oil, the bund and G to the converter
  assert.equal(!!o.oil, ownTx(o.P), 'oil only with a transformer ' + t);
  if (o.oil) { assert.ok(o.bund && o.bund.at && o.bund.vol >= o.bund.need - 1e-6, 'its bund ' + t); assert.ok(o.P.fire === 'wall' ? o.works.wall > 0 : o.oilAt[0] - o.plan.wall >= oilClearance(o.oil).other, 'G or a fire wall ' + t); }
}
// As set for each voltage, nothing for the checks to say
for (const c of CLASSES) { const o = make('statcom', { hv: c.kv }); assert.deepEqual(statcomIssues(o.P, 'STC1'), [], c.kv + ' kV'); }

// mvar: more current, wider cells, more Mvar in the coils and more coolers; mv: more cells, less current
{ const a = mk({ mvar: 60 }), b = mk({ mvar: 200, mv: a.P.mv }), hi = mk({ mv: 33 });
  assert.ok(b.plan.amps > a.plan.amps && b.plan.coil.D > a.plan.coil.D && b.plan.coolers > a.plan.coolers);
  assert.ok(cells(hi) > cells(base) && hi.plan.amps < base.plan.amps); near(base.plan.amps, 100e3 / 22 / 3, 1, 'the current in a branch of the delta'); }
// hv, tr: the bushings of a transformer of that voltage, or the yard's own conductors with no transformer
{ const p = o => Math.abs(o.term.hv[1][1] - o.term.hv[0][1]);
  assert.ok(p(mk({ hv: 400 })) > p(base) + 1); const own = mk({ hv: 66 }), none = mk({ hv: 66, tr: 'none' });
  assert.ok(own.tx && !none.tx && own.foot.x > none.foot.x + 2); assert.deepEqual([33, 66, 132].map(hv => ownTx(mk({ hv }).P)), [false, true, true]);
  assert.equal(busKv(none.P), 66); assert.ok(ownTx(mk({ hv: 132, tr: 'none' }).P), 'over 72.5 kV it always has its transformer'); }
// hvTerm: into a cable box on its transformer, or up to sealing ends in its own yard, the cables coming from the front
{ const box1 = mk({ hvTerm: 'cable' }), up = mk({ hv: 33, mvar: 20, hvTerm: 'cable' }); assert.ok(!base.term.hvCable && box1.term.hvCable.length === 3 && box1.tx.hvTerm === 'cable');
  assert.ok(up.term.hvCable.every(p => p[2] < -0.6 && p[0] > up.foot.x - 1) && of(up, 'tube', 'cable').length > of(mk({ hv: 33, mvar: 20 }), 'tube', 'cable').length); }
// house: one container to 50 Mvar, one for each branch above, or a building
{ const tag = o => solid(o).filter(q => q.k === 'ext' && q.m === 'paint').length / 4;
  assert.deepEqual([mk({ hv: 33, mvar: 20 }), mk({ house: 'cont' }), base].map(tag), [2, 4, 0], 'containers'); }
// xr: larger coils; react: side by side, lower and further apart
{ assert.ok(mk({ xr: 25 }).plan.coil.D > base.plan.coil.D); const s = mk({ react: 'side' }), top = o => Math.max(...coils(o).map(q => q[2]));
  assert.ok(top(s) < top(base) - 1 && s.plan.S > base.plan.S); }
// coolers: each with its fans, beside those of the transformer; noise: screens round them, drums on the coils
{ const f = o => fans(o) - o.plan.coolers * o.plan.fans; assert.equal(f(mk({ coolers: 6 })), f(base)); assert.equal(fans(mk({ hv: 33, mvar: 20 })), 2 * 4);
  const n = ['none', 'cool', 'all'].map(noise => solid(mk({ noise })).length); assert.ok(n[0] < n[1] && n[1] < n[2]); }
// oil: a larger bund, and further from the converter once G steps up
{ const a = mk({ oil: 44000 }), b = mk({ oil: 46000 }); assert.ok(b.bund.vol > a.bund.vol); assert.ok(b.oilAt[0] - b.plan.wall >= 15 && b.foot.x >= a.foot.x); }
// fire: a wall higher than the roof and wider than the hall
{ const w = mk({ fire: 'wall' }), b = q => box(q).size; assert.ok(!base.works.wall && w.works.wall > (w.P.hallH + 1) * 3 * w.P.pitch * 0.9); assert.ok(b(solid(w))[2] > b(solid(base))[2]); }
// pitch, hallD, hallH: as given
{ const S = 6, o = mk({ pitch: S }), y = [...new Set(coils(o).map(q => +q[1].toFixed(2)))].sort((a, b) => a - b); near(y[1] - y[0], S, 0.011, 'branch spacing');
  near(2 * mk({ hallD: 14 }).foot.x - 2 * mk({ hallD: 11 }).foot.x, 3, 0.02, 'hall depth'); const top = o => Math.max(...of(o, 'box', 'roof').concat(of(o, 'ext', 'bld')).map(q => box([q]).hi[2])); near(top(mk({ hallH: 12 })) - top(mk({ hallH: 10 })), 2, 0.02, 'hall height'); }
// The rules
{ const r = P => statcomIssues(mk(P).P, 'STC1').map(i => i.rule + ' ' + i.level); assert.deepEqual(r({ pitch: pitchMin(base.P) - 0.5 }), ['stc-pitch error']); assert.deepEqual(r({ mvar: 300, coolers: 2 }), ['stc-cool warn']); assert.deepEqual(r({ hallD: 5 }), ['stc-hall warn']); }
