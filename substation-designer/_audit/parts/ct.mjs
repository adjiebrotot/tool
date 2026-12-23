/* What each parameter of a current transformer does, in figures (parts.mjs runs it). */
import { make, solid, box, near, assert, CLASSES } from './lib.mjs';
import { ctPrimaries, ctReconnect, ctTerm, ctCoreSize, ctHeadK, ctTankK } from '../../builder/js/parts/current-transformer.js';

const KV = [33, 132, 400, 500], ALL = [{}, { variant: 'tank' }, { medium: 'sf6' }];
// One phase at y = 0, so that everything in it is one unit's
const one = (P = {}, kv = 132) => make('ct', P, kv, { ph: [0] });
const of = (part, f) => solid(part).filter(f), ins = p => p.prims.find(q => q.k === 'ins'), heads = p => p.live[0];
const pads = p => of(p, q => q.k === 'ext' && q.m === 'alu' && Math.abs(q.a[2]) > 0.99 && (q.holes || []).length > 2);
const glands = p => of(p, q => q.k === 'bolts' && q.m === 'brass');
const top = p => box(solid(p)).hi[2];

/* ---- ratio ---- */
assert.deepEqual(ctPrimaries('2000-1000/1 A'), [2000, 1000]);
assert.deepEqual(ctPrimaries('1000x2000/1 A'), [2000, 1000]);
assert.deepEqual(ctPrimaries('2x600/5 A'), [1200, 600]);
assert.deepEqual(ctPrimaries(''), []);
assert.ok(ctReconnect([2000, 1000]) && ctReconnect([1200, 600, 300]) && !ctReconnect([2000]) && !ctReconnect([2000, 1200]));
assert.deepEqual([400, 800, 2000, 2500, 3150, 4000].map(I => ctTerm(I).n), [0, 4, 4, 6, 6, 8]);
for (let I = 100, was = 0; I <= 6000; I += 100) { const b = ctTerm(I).bar; assert.ok(b > was); was = b; }
near(Math.PI * (ctTerm(3000).bar * 1000) ** 2, 2000, 1e-6, 'a bar of 3000 A at 1.5 A/mm2');
for (const V of ALL) for (const kv of KV) {
  // The drilled pads: the unit's own and the connector's, a side each, with their holes over one another
  for (const [ratio, n] of [['2000/1 A', 4], ['3150/1 A', 6], ['4000/1 A', 8]]) {
    const p = one({ ...V, ratio }, kv), L = pads(p);
    assert.equal(L.length, 4, ratio); assert.ok(L.every(q => q.holes.length === n), ratio);
    const at = q => q.holes.map(h => { const c = h.reduce((s, v) => [s[0] + v[0] / h.length, s[1] + v[1] / h.length], [0, 0]); return (q.p[0] + q.u[0] * c[0]).toFixed(4); }).sort();
    for (const s of [-1, 1]) { const [a, b] = L.filter(q => q.p[0] * s > 0); assert.deepEqual(at(a), at(b), 'holes in line'); }
  }
  assert.equal(pads(one({ ...V, ratio: '600/1 A' }, kv)).length, 0, 'a round stud below 800 A');
  // The conductor lands where it always has, on the end of the connector
  for (const ratio of ['300/1 A', '2000/1 A', '5000/1 A']) {
    const p = one({ ...V, ratio }, kv), R = p.P.headD / 2;
    for (const e of [p.term[0].a, p.term[0].b]) {
      near(Math.abs(e[0]), R + 0.33, 1e-9);
      assert.ok(of(p, q => q.k === 'cyl' && q.m === 'alu').some(q => q.p.every((v, i) => Math.abs(v + q.a[i] * q.len - e[i]) < 1e-9)), 'the connector ends at the terminal');
    }
  }
}
// The link plate: none on a single ratio or a secondary tap, one contact more at 1:2:4
const link = r => of(one({ ratio: r }), q => q.k === 'ext' && q.m === 'cu' && Math.abs(q.a[0]) > 0.99 && q.p[2] > 4);
assert.equal(link('2000/1 A').length, 0); assert.equal(link('2000-1200/1 A').length, 0); assert.equal(link('2000-1000/1 A').length, 1);
const wide = r => box(link(r)).size[1];
assert.ok(wide('2000-1000-500/1 A') > wide('2000-1000/1 A') * 1.2);
const panel = r => of(one({ variant: 'tank', ratio: r }), q => q.k === 'ext' && q.a[1] === -1 && q.m === 'alu').length;
assert.deepEqual(['2000/1 A', '2000-1000/1 A', '2000-1000-500/1 A'].map(panel), [0, 2, 3]);

/* ---- cores ---- */
near(ctHeadK('5P20, 5P20, 0.5, 0.2S'), 1, 1e-9); near(ctTankK('5P20, 5P20, 0.5, 0.2S'), 1, 1e-9);
assert.ok(ctCoreSize('0.2S') < ctCoreSize('5P20') && ctCoreSize('5P20') < ctCoreSize('5P30') && ctCoreSize('5P20') < ctCoreSize('TPY') && ctCoreSize('C100') < ctCoreSize('C800'));
const SETS = ['0.2S', '5P20, 5P20, 0.5, 0.2S', '5P20, 5P20, 5P20, 5P20, 0.5, 0.2S', '5P20, 5P20, TPY, TPY, 0.5, 0.2S'], N = [1, 4, 6, 6];
for (const kv of KV) for (const V of ALL) {
  const S = SETS.map(cores => one({ ...V, cores }, kv));
  S.forEach((p, i) => { assert.equal(glands(p)[0].pts.length, N[i], 'a gland a core'); assert.equal(of(p, q => q.k === 'tube' && q.m === 'cable').length, N[i], 'a cable a core'); });
  const boxes = S.map(p => p.prims.find(q => q.k === 'box' && q.m === 'cab').s[1]);
  assert.ok(boxes[0] < boxes[1] && boxes[1] < boxes[2]);
  for (let i = 1; i < S.length; i++) {
    const a = S[i - 1], b = S[i];
    near(ins(a).len, ins(b).len, 1e-9, 'the insulator is the voltage\'s');
    assert.ok(heads(b).lowZ >= heads(a).lowZ - 1e-9 && b.term[0].a[2] > a.term[0].a[2], 'the terminals rise');
    near(a.P.headD, b.P.headD, 1e-9, 'the diameter is the reader\'s');
    if (V.variant === 'tank') assert.ok(heads(b).insBase > heads(a).insBase + 0.02, 'a taller tank');
    else { near(heads(a).insBase, heads(b).insBase, 1e-9); assert.ok(top(b) - heads(b).lowZ > top(a) - heads(a).lowZ + 0.01, 'a taller head'); }
  }
}

/* ---- voltage, creepage, sizes ---- */
for (const V of ALL) {
  const L = CLASSES.map(c => one(V, c.kv));
  for (let i = 1; i < L.length; i++) assert.ok(L[i].P.insH >= L[i - 1].P.insH && L[i].P.headD > L[i - 1].P.headD && L[i].term[0].a[2] - L[i].P.supH > L[i - 1].term[0].a[2] - L[i - 1].P.supH);
  near(one({ ...V, creep: 31 }).P.insH / one(V).P.insH, 1.24, 0.01, 'creepage lengthens the housing');
  near(ins(one({ ...V, insH: 2.2 })).len, 2.2, 1e-9);
  near(top(one({ ...V, supH: 4 })) - top(one({ ...V, supH: 3 })), 1, 1e-6);
  const w = d => { const p = one({ ...V, headD: d }); return box(of(p, q => q.k === 'rev' && q.p[2] > heads(p).lowZ)).size[1]; };
  assert.ok(w(0.9) - w(0.6) > 0.28, 'the head is as wide as it says');
  assert.ok(ins(one({ ...V, shedPitch: 50 })).n > ins(one({ ...V, shedPitch: 90 })).n);
  assert.equal(ins(one({ ...V, mat: 'poly' })).m, 'poly');
}
assert.equal(one({ medium: 'sf6' }).P.mat, 'poly'); assert.equal(one().P.mat, 'porc');
// The hairpin's insulator holds both legs of the primary; the top core's only the secondary leads
for (const kv of KV) assert.ok(ins(one({ variant: 'tank' }, kv)).rc > ins(one({}, kv)).rc);
// From 362 kV a ring round each connector, none below
const rings = (V, kv) => of(one(V, kv), q => q.k === 'ring').length;
for (const V of ALL) assert.deepEqual([rings(V, 132), rings(V, 275), rings(V, 330), rings(V, 500)], [0, 0, 2, 2]);

/* ---- medium ---- */
const window = p => of(p, q => q.m === 'glass').length, disc = p => of(p, q => q.m === 'brass' && q.k === 'cyl' && q.a[2] === 1 && q.r > 0.05).length;
for (const kv of KV) {
  assert.ok(window(one({}, kv)) && window(one({ variant: 'tank' }, kv)) && !window(one({ medium: 'sf6' }, kv)), 'an oil level to read');
  assert.ok(disc(one({ medium: 'sf6' }, kv)) && !disc(one({}, kv)), 'a rupture disc');
}

/* ---- support, and how it holds together ---- */
assert.ok(make('ct', { support: 'individual' }).prims.filter(q => q.m === 'conc').length > make('ct', { support: 'common' }).prims.filter(q => q.m === 'conc').length);
for (const V of ALL) for (const kv of KV) for (const X of [{}, { headD: 0.2 }, { headD: 2 }, { cores: '0.5' }, { cores: 'TPY, TPY, TPY, TPY, 5P20, 5P20, 0.2S, 0.2S' }, { insH: 0.3 }, { insH: 7 }, { ratio: '5000-2500/1 A' }, { ratio: '100/1 A' }]) {
  const p = one({ ...V, ...X }, kv), i = ins(p), z = i.p[2], R = p.P.headD / 2, name = JSON.stringify([V, X, kv]);
  for (const q of p.prims) assert.ok(!JSON.stringify(q).includes('null'), 'a figure missing ' + name);
  // One stack from the support to the top: each casting starts where the last one ends
  const stack = of(p, q => (q.k === 'rev' || (q.k === 'cyl' && q.r > 0.05)) && Math.abs(q.p[0]) < 1e-6 && Math.abs(q.p[1]) < 1e-6 && Math.abs(q.a[2]) > 0.99 && q.p[2] > p.P.supH + 0.05).map(q => { const b = box([q]); return [b.lo[2], b.hi[2]]; }).concat([[z, z + i.len]]).sort((a, b) => a[0] - b[0]);
  for (let k = 1, h = stack[0][1]; k < stack.length; k++) { assert.ok(stack[k][0] <= h + 0.045, 'a gap at ' + h.toFixed(3) + ' ' + name); h = Math.max(h, stack[k][1]); }
  assert.ok(i.rc < R, 'the head is wider than the insulator ' + name);
  near(heads(p).insBase, z - 0.05, 1e-9); near(heads(p).lowZ, z + i.len, 1e-9);
  // Nothing live reaches past what the clearances are told, nor below the live end
  const live = box(of(p, q => q.k !== 'ins' && q.k !== 'ring' && box([q]).lo[2] > z + i.len / 2));
  assert.ok(Math.max(live.hi[1], -live.lo[1]) <= heads(p).halfW + 1e-6, 'halfW ' + name);
  assert.ok(live.hi[0] <= R + 0.33 + 1e-6, 'the terminals are the ends ' + name);
  // The feet are on the plate, the cables run from the glands into the conduit
  const g0 = glands(p)[0], run = p.prims.find(q => q.k === 'tube' && q.m === 'steel');
  near(g0.pts[0][0], run.pts[0][0], 1e-9); assert.ok(g0.pts[0][2] > run.pts[0][2] + 0.05);
}
