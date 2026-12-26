/* The disconnector's parameters, each doing what it does in life, and the piece holding together:
   nothing stands clear of what carries it. mechanisms.mjs tests that nothing meets in the stroke. */
import { assert, make, solid, box, near, CLASSES } from './lib.mjs';
import { clearanceN } from '../../builder/js/classes.js';
import { generate } from '../../builder/js/generator.js';
import { normalise, figs } from '../../builder/js/model.js';
import { layout } from '../../builder/js/layout.js';
import { runChecks } from '../../builder/js/checks.js';

const VARIANTS = ['cb', 'db', 'vb', 'pg', 'kn'], ONE = { ph: [0] };
const ds = (variant, P = {}, kv = 132, o = ONE) => { const p = make('ds', { variant, ...P }, kv, o); return { ...p, s: solid(p) }; };
const cu = p => p.s.filter(q => q.m === 'cu' && q.only3d), ins = p => p.s.filter(q => q.k === 'ins');
// Contact fingers: copper strips 21.8 mm wide (at the usual pitch), and the blade's or arm's tube
const fingers = p => cu(p).filter(q => q.k === 'ext' && q.len < 0.03 && q.pg.length >= 8).length;
const blade = p => Math.max(...p.s.filter(q => q.k === 'tube' && q.m === 'alu').map(q => q.r));
const high = p => box(p.s).hi[2], size = (q, i) => box([q]).size[i];

// Type: its columns, and a current path that joins its two terminals
for (const [v, n] of [['cb', 2], ['db', 3], ['vb', 3], ['pg', 2], ['kn', 3]]) assert.equal(ins(ds(v)).length, n, v + ' columns');

// Position: a centre or double break turns flat across the bay, a vertical break stands up, a pantograph folds down off its busbar, a knee type folds up beside itself
for (const v of ['cb', 'db']) {
  const shut = box(ds(v).s.filter(q => q.k === 'tube' && q.m === 'alu')), open = box(ds(v, { state: 'open' }).s.filter(q => q.k === 'tube' && q.m === 'alu'));
  assert.ok(shut.size[0] > 1 && shut.size[1] < 0.2 && open.size[1] > 0.6, v + ' turns across the bay');
  near(shut.hi[2], open.hi[2], 0.01, v + ' stays level');
}
near(high(ds('vb', { state: 'open' })) - high(ds('vb')), 1.5, 0.35, 'a vertical break stands its blade up');
/* A knee type's folded arm stands 0.55 to 0.85 of the way a vertical break's blade does (Coelme OH, GE
   GW11A), in its insulators' plane and on their side of the break, and the open gap holds the isolating
   distance at any rating: 1.15 times N to 245 kV, N above. */
for (const { kv } of CLASSES) {
  const over = v => { const p = ds(v, { state: 'open' }, kv); return p.live[0].top - p.live[0].lowZ; };
  assert.ok(over('kn') > 0.55 * over('vb') && over('kn') < 0.85 * over('vb'), kv + ' kV: a knee type folds lower than a vertical break');
  for (const P of [{}, { Ir: 4000, Ik: 63 }, { horns: 'bt' }]) {
    const p = ds('kn', { state: 'open', ...P }, kv), l = p.live[0], arm = box(p.s.filter(q => q.mv && q.mv.k === 'seq' && box([q]).lo[2] > l.lowZ));
    assert.ok(arm.hi[1] <= l.halfW + 1e-9 && arm.lo[1] >= -l.halfW - 1e-9 && arm.hi[2] <= l.top + 1e-6, kv + ' kV: the arm keeps within its reach');
    // (the far side: what stands still and live past the middle, its horn too)
    const far = box(p.s.filter(q => !q.mv && ['alu', 'cu'].includes(q.m) && box([q]).lo[2] > l.lowZ - 0.13 && box([q]).lo[0] > 0)).lo[0], N = clearanceN(p.c.Um, p.c.LI, p.c.SI).pe / 1000;
    assert.ok(far - arm.hi[0] >= N * (kv <= 220 ? 1.15 : 1) - 0.005, `${kv} kV ${JSON.stringify(P)}: an open gap of ${(far - arm.hi[0]).toFixed(2)} m`);
  }
}
/* The makers' tables of knee types, in mm, least and greatest: from the hinge column to the fixed
   contact's, the folded arm over the terminals, and across its shield loops. Hapam VKSBIII (2013),
   D and C - B: 2600, 3000, 3500, 4000, 4800 and 1700, 1950, 1990, 2255, 2685 at 245, 300, 362, 420
   and 550 kV. Coelme OH (01/2019), A, E - C1 and D: 3320, 4190, 4190, 4550, 5260; 2095, 2475, 2475,
   2652, 3015; 750, then 890. GE Vernova SPO (GEA-N50223, 2025), B, C and E: 3000, 3000, 3700, 4200,
   5350; 1700, 1700, 2500, 2700, 3500; 500, 500, 800, 800, 1000. GE GW11A at 252, 363, 420 and 550 kV,
   C - B: 1944, 2604, 2932, 3404. */
for (const [kv, a, h, w] of [[220, [2600, 3320], [1700, 2095], [500, 750]], [275, [3000, 4190], [1700, 2475], [500, 890]], [330, [3500, 4190], [1990, 2604], [800, 890]],
  [400, [4000, 4550], [2255, 2932], [800, 890]], [500, [4800, 5350], [2685, 3500], [890, 1000]]]) {
  const p = ds('kn', { state: 'open' }, kv), l = p.live[0], x = [...new Set(ins(p).map(q => q.p[0]))].sort((m, n) => m - n);
  for (const [name, v, [lo, hi]] of [['hinge column to fixed contact', x[2] - x[1], a], ['arm over the terminals', l.top - p.term[0].a[2], h], ['over the shields', 2 * l.halfW, w]])
    assert.ok(v * 1000 > lo - 5 && v * 1000 < hi + 5, `${kv} kV knee type, ${name}: ${(v * 1000).toFixed(0)} mm, makers ${lo} to ${hi}`);
}
// With an earthing switch the shields stand clear of its blade
assert.ok(ds('kn', { es: 'a' }, 400).live[0].halfW > ds('kn', {}, 400).live[0].halfW + 0.03, 'the shields clear an earthing blade');
{
  const top = p => box(p.s.filter(q => q.k === 'tube' && q.m === 'alu')).hi[2], bar = p => p.s.find(q => q.k === 'cyl' && q.m === 'cu').p[2];
  const a = ds('pg'), b = ds('pg', { state: 'open' });
  near(bar(a), bar(b), 1e-9, 'the fixed contact stays'); assert.ok(top(a) > bar(a) - 0.1 && top(b) < bar(b) - 1.5, 'a pantograph lets go of its busbar');
}

// Heights and spacing
for (const v of VARIANTS) {
  near(ds(v, { supH: 3.5 }).live[0].insBase, 3.5, 1e-9, v + ' support height');
  const p = ds(v, { insH: 2 }); near(p.live[0].lowZ - p.live[0].insBase, 2, 1e-9, v + ' insulator height');
  near(ins(p).filter(q => q.p[0] === ins(p)[0].p[0]).reduce((s, q) => s + q.len + 0.08, 0), 2, 1e-6, v + ' insulator column');
}
for (const v of ['cb', 'db', 'vb', 'kn']) { const x = ins(ds(v, { A: 2 })).map(q => q.p[0]); near(Math.max(...x) - Math.min(...x), 2, 1e-9, v + ' column spacing'); near(blade(ds(v, { A: 2 })), blade(ds(v, { A: 3 })), 1e-9); }

// Earthing switches: none, on the side asked for, or both; closed, the blade stands up under its terminal
for (const v of ['cb', 'db', 'vb', 'kn']) {
  const shafts = p => p.s.filter(q => q.k === 'tube' && q.m === 'cu').map(q => Math.sign(q.pts[0][0]));   // its braids
  assert.deepEqual(['none', 'a', 'b', 'both'].map(es => shafts(ds(v, { es })).join()), ['', '-1', '1', '-1,1'], v + ' earthing switch sides');
  const up = (P, s) => ds(v, { es: 'both', state: 'open', ...P }).s.some(q => q.k === 'tube' && q.m === 'alu' && q.pts[0][0] === q.pts[1][0] && Math.sign(q.pts[0][0]) === s && Math.abs(q.pts[0][2] - q.pts[1][2]) > 0.5 && Math.abs(q.pts[0][1]) > 0.15);
  assert.ok(!up({}, -1) && up({ earthA: 'closed' }, -1) && !up({ earthA: 'closed' }, 1) && up({ earthB: 'closed' }, 1), v + ' earthing blades');
}

// Arcing horns: a pair at every break, the closed pair crossing one over the other
for (const [v, n] of [['cb', 2], ['db', 4], ['vb', 2], ['kn', 2]]) {
  const horn = p => p.s.filter(q => q.k === 'tube' && q.m === 'cu' && q.r === 0.012);
  assert.equal(horn(ds(v)).length, 0); assert.equal(horn(ds(v, { horns: 'bt' })).length, n, v + ' horns');
}

/* Rated current: 4 fingers at 1600 A, 6 at 2500, 10 at 3150, 12 at 4000 (Hapam SGF), a thicker tube
   and a terminal pad with more bolts. */
for (const v of ['cb', 'vb', 'kn']) assert.deepEqual([1600, 2500, 3150, 4000].map(Ir => fingers(ds(v, { Ir }))), [4, 6, 10, 12], v + ' fingers by rated current');
assert.deepEqual([1600, 2500, 3150, 4000].map(Ir => fingers(ds('db', { Ir }))), [8, 12, 20, 24], 'two contacts on a double break');
for (const v of VARIANTS) {
  assert.ok(blade(ds(v, { Ir: 4000 })) > blade(ds(v)) && blade(ds(v)) > blade(ds(v, { Ir: 1250 })), v + ' tube by rated current');
  const holes = Ir => ds(v, { Ir }).s.filter(q => q.k === 'ext' && q.m === 'alu' && q.holes && q.holes.length >= 4).map(q => q.holes.length)[0];
  assert.deepEqual([1600, 2500, 4000, 5000].map(holes), [4, 4, 6, 12], v + ' terminal pad holes');
}

/* Short-time current: a finger for every 12.5 kA at least, stouter insulators for the force between
   the phases, and a stouter earthing blade with a second braid over 40 kA. */
assert.deepEqual([25, 50, 63, 80].map(Ik => fingers(ds('cb', { Ir: 1250, Ik }))), [4, 4, 6, 8], 'fingers by short-time current');
for (const v of VARIANTS) { const r = Ik => ins(ds(v, { Ik })).at(v === 'kn' ? -1 : 0).r;   // (a knee type's first only turns)
  assert.ok(r(25) < r(40) && r(40) < r(63), v + ' insulators by short-time current'); }
{
  const braid = Ik => ds('cb', { es: 'a', Ik }).s.filter(q => q.k === 'tube' && q.m === 'cu').length, r = Ik => Math.max(...ds('cb', { es: 'a', Ik }).s.filter(q => q.k === 'tube' && q.m === 'alu' && Math.abs(q.pts[0][1]) > 0.15).map(q => q.r));
  assert.deepEqual([40, 50, 63].map(braid), [1, 2, 2]); assert.ok(r(25) < r(63), 'the earthing blade by short-time current');
}
near(blade(ds('cb', { Ir: 1250, Ik: 125 }, 33)) ** 2 * Math.PI * 0.4375 * 88e6, 125e3, 1500, 'a thin blade is held up by the short-time current');

// Support: a common one is two legs and a beam with one mechanism, individual ones a pedestal and a mechanism each
{
  const three = { ph: [-3, 0, 3] }, doors = support => ds('cb', { support }, 132, three).s.filter(q => q.k === 'cyl' && q.m === 'brass').length;
  assert.ok(doors('individual') >= 3 * doors('common') - 2, 'a mechanism to each pole on individual supports');
  const legs = supStyle => ds('cb', { support: 'individual', supStyle }).s.filter(q => box([q]).lo[2] < 0.5 && box([q]).hi[2] > 1).map(q => q.k).sort().join();
  assert.equal(new Set(['tube', 'lattice'].map(legs)).size, 2, 'pedestal styles');
}
// Insulator material
for (const mat of ['porc', 'poly']) assert.ok(ins(ds('cb', { mat })).every(q => q.m === mat), mat + ' insulators');
assert.ok(box(ins(ds('cb', {}, 400))).size[2] > 2 * box(ins(ds('cb'))).size[2], 'taller insulators at 400 kV');

/* It holds together: every piece's bounding box meets another's, back to the ground, but for the
   pantograph's fixed contact, which hangs from the busbar. */
function groups(prims, tol = 0.004) {
  const B = prims.map(q => { const b = box([q]); if (q.k === 'lat') for (let i = 0; i < 3; i++) { b.lo[i] -= q.w / 2; b.hi[i] += q.w / 2; } return b; }), par = B.map((_, i) => i), f = i => (par[i] === i ? i : (par[i] = f(par[i])));
  const ord = B.map((_, i) => i).sort((a, b) => B[a].lo[0] - B[b].lo[0]);
  for (let u = 0; u < ord.length; u++) for (let v = u + 1; v < ord.length; v++) {
    const a = B[ord[u]], b = B[ord[v]]; if (b.lo[0] > a.hi[0] + tol) break;
    if ([1, 2].every(i => b.lo[i] <= a.hi[i] + tol && a.lo[i] <= b.hi[i] + tol)) par[f(ord[u])] = f(ord[v]);
  }
  const G = {}; prims.forEach((q, i) => (G[f(i)] ||= []).push(q)); return Object.values(G).sort((a, b) => b.length - a.length);
}
for (const v of VARIANTS) for (const kv of [33, 132, 400]) for (const state of ['open', 'closed']) for (const P of [{}, { Ir: 4000, Ik: 63 }, { Ir: 800, Ik: 20 }]) {
  const G = groups(ds(v, { state, es: 'both', horns: 'bt', support: 'individual', ...P }, kv).s), hung = v === 'pg' && state === 'open';
  assert.equal(G.length, hung ? 2 : 1, `${v} ${kv} kV ${state} ${JSON.stringify(P)}: something stands clear, ${G.slice(1).map(g => g[0].k + ' ' + g[0].m + ' at ' + box(g).lo.map(x => x.toFixed(2))).join('; ')}`);
  if (hung) assert.ok(box(G[1]).lo[2] > box(G[0]).hi[2] + 1, 'the open gap under the busbar');
}

/* Under a low busbar a vertical break's open blade comes too near another phase where a knee type's
   does not, and neither does under the height the Quick Builder gives it. */
for (const [kv, low] of [[132, 2], [220, 2], [400, 1.5]]) {
  const up = (variant, dz) => {
    const d = normalise(generate({ kv, scheme: 'sbb', busType: 'strung', dsType: variant, lines: 2, txs: 0, spares: 0, lvMode: 'none' })), y = d.yards[0];
    if (dz) y.fig.busZ = figs(y).busZ - dz;
    return runChecks(layout(d), d).filter(f => f.code === 'blade-up').length;
  };
  assert.deepEqual([up('vb', 0), up('kn', 0), up('kn', low)], [0, 0, 0], kv + ' kV: a knee type clears a low busbar'); assert.ok(up('vb', low) > 0, kv + ' kV: a vertical break does not');
}
/* A long strung busbar sags further: the Quick Builder hangs it higher over a knee type that is short
   of its room, and lays out the older types as it did before, a vertical break's blade reported. */
{
  const yard = dsType => {
    const g = generate({ kv: 220, scheme: 'dbb', busType: 'strung', dsType, mva: 160, lv: 66, lvMode: 'indoor', lines: 3, txs: 2, cables: 1, spares: 1 });
    assert.ok(g, '220 kV double busbar on ' + dsType + ' is not refused');
    const d = normalise(g); return { z: d.yards[0].fig.busZ, up: runChecks(layout(d), d).filter(f => f.code === 'blade-up').length };
  };
  const cb = yard('cb'), vb = yard('vb'), kn = yard('kn');
  assert.ok(kn.z > 11 && kn.up === 0, 'the busbar rises over a knee type');
  assert.ok(cb.z == null && cb.up === 0 && vb.z == null && vb.up > 0, 'and not for a centre break or a vertical break');
}
/* Knee types and pantographs are made from 72.5 kV (Yongde GW17: 72.5, 123, 145 and 245 kV): below
   it the Quick Builder refuses one, and one that a design holds stays, with a finding. */
for (const [kv, dsType, codes] of [[33, 'kn', ['kn-kv']], [66, 'kn', []], [33, 'pg', ['pg-kv']], [66, 'pg', []], [33, 'vb', []]]) {
  const yard = t => generate({ kv, scheme: 'sbb', busType: 'strung', dsType: t, lines: 1, txs: 0, spares: 0, lvMode: 'none' });
  assert.equal(!yard(dsType), codes.length > 0, kv + ' kV Quick Builder, ' + dsType);
  const d = yard('cb'), q = d.yards[0].bays[0].eq.find(e => e.type === 'ds'); q.P = { ...q.P, variant: dsType };
  const D = normalise(d), S = layout(D);
  assert.equal(S.els[q.id].P.variant, dsType, kv + ' kV keeps its ' + dsType);
  assert.deepEqual([...new Set(runChecks(S, D).map(f => f.code).filter(c => c === 'kn-kv' || c === 'pg-kv'))], codes, kv + ' kV ' + dsType);
}
