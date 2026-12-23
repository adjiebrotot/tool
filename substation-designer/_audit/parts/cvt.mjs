/* What each parameter of a capacitor voltage transformer does, in figures (parts.mjs runs it). */
import { make, solid, box, near, assert, CLASSES, classOf, DEFS } from './lib.mjs';
import { cvtSize, cvtMass } from '../../builder/js/parts/capacitor-voltage-transformer.js';
import { cvtDims, cvtEmu } from '../../builder/js/parts/instr.js';

const KV = [66, 132, 220, 400, 500];
// One phase at y = 0, so that everything in it is one unit's
const one = (P = {}, kv = 132) => make('cvt', P, kv, { ph: [0] });
const of = (part, f) => solid(part).filter(f), stack = p => p.prims.filter(q => q.k === 'ins' && q.len > 0.08).sort((a, b) => a.p[2] - b.p[2]);
const cables = p => of(p, q => q.k === 'tube' && q.m === 'cable').length, size = (kv, P) => cvtSize(classOf(kv), one(P, kv).P);
// The electromagnetic unit's tank: the cast pan
const pan = p => box(of(p, q => q.k === 'ext' && q.m === 'tank' && q.s2)).size;

/* ---- against the makers ---- */
{ // GE CCV's shed diameters by capacitance, and its tanks by burden
  const D = (C, kv) => 2 * size(kv, { C }).rs, W = cls => 0.52 * cvtEmu(cls).w;
  near(D(8800, 110), 0.35, 0.03, 'model 12'); near(D(10500, 132), 0.4, 0.03, 'model 15'); near(D(17000, 132), 0.45, 0.03, 'model 20');
  near(W('0.2 50 VA'), 0.455, 0.02, 'tank Z'); near(W('0.2 125 VA'), 0.555, 0.02, 'tank A'); near(W('0.2 250 VA'), 0.61, 0.02, 'tank B');
  // GE OTCF's masses, standard and extra high capacitance
  for (const [kv, C, kg] of [[66, 12500, 185], [132, 6250, 229], [220, 3750, 334], [400, 2080, 459], [66, 20000, 238], [132, 18800, 322]]) { const p = one({ C }, kv); near(cvtMass(classOf(kv), p.P), kg, kg * 0.2, `${kv} kV, ${C} pF: the mass`); }
}

/* ---- the units ---- */
assert.deepEqual(KV.map(kv => stack(one({}, kv)).length), [1, 1, 2, 3, 3], 'units by voltage');
for (const kv of KV) {
  const base = one({}, kv), top = base.term[0].t[2], c = classOf(kv);
  for (const units of [1, 2, 4]) {
    const p = one({ units }, kv), I = stack(p), S = cvtSize(c, p.P);
    assert.equal(I.length, units); near(p.term[0].t[2], top, 1e-9, 'the same stack in more units');
    for (let i = 1; i < units; i++) near(I[i].p[2] - I[i - 1].p[2] - I[i - 1].len, S.J, 1e-9, 'a bellows housing between two');
    if (units > 1) assert.ok(S.J < 0.33 && (p.P.stackH / units < 0.9 || S.J > 0.19), 'OTCF: 287 or 327 mm; less on a short unit');
  }
  near(one({ stackH: base.P.stackH + 0.4 }, kv).term[0].t[2], top + 0.4, 1e-9, 'a taller stack');
  near(one({ supH: base.P.supH + 0.5 }, kv).term[0].t[2], top + 0.5, 1e-9, 'a taller support');
  assert.ok(one({ creep: 45 }, kv).P.stackH > base.P.stackH, 'more creepage, a longer stack');
  assert.ok(stack(one({ mat: 'poly' }, kv)).every(q => q.m === 'poly'));
  assert.equal(of(base, q => q.k === 'ring').length, c.Um >= 245 ? 1 : 0, 'a corona ring from 245 kV');

  /* ---- capacitance: the elements, the insulator and the housings ---- */
  let was = 0;
  for (const C of [4000, 8000, 12000]) { const p = one({ C }, kv), r = stack(p)[0].r; assert.ok(r > was, `${kv} kV, ${C} pF: stouter`); was = r; near(p.term[0].t[2], top, 1e-9, 'at the same height'); }
  assert.ok(one({ C: 20000 }, kv).live[0].halfW >= base.live[0].halfW);
  assert.ok(cvtMass(c, one({ C: 12000 }, kv).P) > cvtMass(c, one({ C: 4000 }, kv).P));

  /* ---- class: the tank. Ratio: the windings ---- */
  const T = ['0.2 25 VA/3P 25 VA', '0.2/3P', '0.2 200 VA/3P 50 VA', '0.1 200 VA/3P 100 VA'].map(cls => one({ cls }, kv));
  T.slice(1).forEach((p, i) => { for (const k of [0, 2]) assert.ok(pan(p)[k] >= pan(T[i])[k], 'a finer class or more burden, a larger tank'); });
  assert.ok(T[3].term[0].t[2] > top + 0.05 && T[0].term[0].t[2] < top, 'and it lifts the stack');
  near(cvtDims(c, T[3].P).top, T[3].live[0].insBase + 0.05 + T[3].P.stackH, 1e-9, 'where a line trap on it looks for the cap');
  for (const n of [1, 2, 3, 4]) assert.equal(cables(one({ ratio: `${kv}/√3` + ' : 0.11/√3'.repeat(n), cls: '0.2' }, kv)), n, 'a cable a winding');
}

/* ---- carrier: a box on the tank and a matching unit for each fitted phase ---- */
for (const support of ['common', 'individual']) {
  const n = hf => { const p = make('cvt', { hf, support }, 132); return [of(p, q => q.k === 'tube' && q.m === 'cu').length, of(p, q => q.k === 'tube' && q.m === 'rubber').length]; };
  for (const [hf, k] of [['no', 0], ['L1', 1], ['L2', 1], ['L1L3', 2], ['yes', 3]]) assert.deepEqual(n(hf), [k, k], `${support}, ${hf}: a lead into the box and one out of it`);
  // Within reach: every matching unit's box between knee and eye height
  const p = make('cvt', { hf: 'yes', support }, 132), low = of(p, q => q.k === 'box' && q.m === 'cab' && q.s[1] === 0.3);
  assert.equal(low.length, 3); assert.ok(low.every(q => q.c[2] > 0.6 && q.c[2] < 1.7));
}

/* ---- it holds together ---- */
const touch = (a, b, t = 0.004) => [0, 1, 2].every(i => a.lo[i] <= b.hi[i] + t && b.lo[i] <= a.hi[i] + t);
for (const c0 of Object.values(CLASSES)) for (const P of [{}, { hf: 'yes' }, { hf: 'yes', support: 'common' }, { C: 1000, cls: '0.5 25 VA', supH: 1, hf: 'yes' }, { C: 20000, cls: '0.1 300 VA/3P 100 VA', units: 5 }]) {
  const p = one(P, c0.kv), z = p.P.supH, all = solid(p), t = p.term[0].t, w = `${c0.kv} kV ${JSON.stringify(P)}`;
  assert.ok(all.every(q => box([q]).lo.every(Number.isFinite)), 'every figure is a number');
  assert.ok(all.some(q => { const b = box([q]); return b.lo.every((v, i) => v <= t[i] + 0.03) && b.hi.every((v, i) => v >= t[i] - 0.03); }), w + ': something at the terminal');
  assert.ok(p.live[0].lowZ > p.live[0].insBase && DEFS.cvt.len(p.P, c0) >= 1.2);
  // Everything above the support is one piece: each part touches another, back to the mounting plate
  const up = all.map(q => box([q])).filter(b => b.hi[2] > z + 0.001), seen = new Set(), q = [up.findIndex(b => touch(b, { lo: [-0.05, -0.05, z], hi: [0.05, 0.05, z + 0.02] }))];
  while (q.length) { const i = q.pop(); if (seen.has(i)) continue; seen.add(i); up.forEach((b, j) => { if (!seen.has(j) && touch(up[i], b)) q.push(j); }); }
  assert.equal(seen.size, up.length, `${w}: ${up.length - seen.size} pieces float`);
}
