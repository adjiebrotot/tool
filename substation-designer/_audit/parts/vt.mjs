/* What each parameter of a voltage transformer does, in figures (parts.mjs runs it). */
import { make, solid, box, near, assert, CLASSES, classOf, DEFS } from './lib.mjs';
import { resolveParams } from '../../builder/js/library.js';
import { vtBuild, vtStd, vtSecondaries, vtClasses, vtNeed, vtWindings, vtSize } from '../../builder/js/parts/voltage-transformer.js';

const KV = [33, 132, 400, 500], ALL = [{}, { core: 'mid' }, { medium: 'sf6' }, { medium: 'resin' }];
// One phase at y = 0, so that everything in it is one unit's
const one = (P = {}, kv = 132) => make('vt', P, kv, { ph: [0] });
const of = (part, f) => solid(part).filter(f), ins = p => p.prims.filter(q => q.k === 'ins');
const glands = p => of(p, q => q.k === 'bolts' && q.m === 'brass').reduce((n, q) => Math.max(n, q.pts.length), 0);
const cables = p => of(p, q => q.k === 'tube' && q.m === 'cable' && Math.min(...q.pts.map(v => v[2])) > p.P.supH - 0.3).length;
// The unit's own metal below its insulator: the tank, vessel or cast body, not the support or the box
const tank = p => box(of(p, q => (q.k === 'ext' || q.k === 'rev') && Math.abs(q.p[0]) < 1e-9 && Math.abs(q.a[2]) > 0.99 && q.p[2] > p.P.supH + 0.02 && q.p[2] < p.live[0].lowZ && ['tank', 'paint'].includes(q.m))).size;
const builds = (p, kv) => vtBuild(classOf(kv), p.P);

/* ---- the ratio and class strings ---- */
assert.deepEqual(vtSecondaries('132/√3 : 0.11/√3 : 0.11/3 kV').map(s => s.da), [false, false].fill(true, 1));
assert.deepEqual(vtSecondaries('132000/√3 : 110/√3 : 110/√3 : 110/3').map(s => s.da), [false, false, true]);
assert.equal(vtSecondaries('').length, 0); assert.equal(vtSecondaries(undefined).length, 0); assert.equal(vtSecondaries('132/0.11').length, 0);
assert.deepEqual(vtClasses('0.2 100 VA/3P 50VA'), [{ cls: 0.2, VA: 100 }, { cls: 3, VA: 50 }]);
assert.deepEqual(vtClasses('100 VA 0.2/3P'), [{ cls: 0.2, VA: 100 }, { cls: 3, VA: 0 }]);
assert.deepEqual(vtClasses('0.3 WXYZ'), [{ cls: 0.3, VA: 200 }]); assert.deepEqual(vtClasses('0,5 25 VA'), [{ cls: 0.5, VA: 25 }]);
assert.deepEqual(vtClasses(''), []);
near(vtNeed('0.2 300 VA'), 5000, 1e-6, 'Pfiffner: 300 VA at class 0.2 from a unit of 5000 VA'); assert.equal(vtNeed('0.2/3P'), 0);

/* ---- medium and the windings' place ---- */
for (const kv of KV) {
  const Um = classOf(kv).Um, got = ALL.map(P => builds(one(P, kv), kv));
  assert.deepEqual(got, ['oil', Um >= 123 ? 'mid' : 'oil', 'sf6', Um <= 72.5 ? 'resin' : 'oil'], kv + ' kV');
}
for (const kv of [132, 400, 500]) {
  const foot = one({}, kv), mid = one({ core: 'mid' }, kv), c = classOf(kv);
  assert.equal(ins(foot).length, 1); assert.equal(ins(mid).length, 2, 'two insulators, the tank between them');
  const [a, b] = ins(mid).sort((p, q) => p.p[2] - q.p[2]); near(a.len, b.len, 1e-9, 'half the height each'); assert.ok(b.p[2] - a.p[2] - a.len > 0.35);
  assert.ok(mid.live[0].lowZ < foot.live[0].lowZ, 'the live tank is lower than the head'); assert.ok(mid.live[0].lowZ > a.p[2] + a.len, 'and above the lower insulator');
  assert.ok(tank(mid)[0] < tank(foot)[0], c.Um + ' kV: no wide tank at the foot');
}

/* ---- the thermal output and the class: the tank ---- */
for (const kv of KV) for (const P of ALL) {
  const c = classOf(kv), base = one(P, kv), b = builds(base, kv);
  if (b === 'resin') continue;
  near(vtSize(c, base.P).w, 1, 1e-9, 'the default output is the outline'); near(vtSize(c, base.P).h, 1, 1e-9);
  let was = 0;
  for (const VAth of [500, 1500, 5000, 20000, 100000, 333000]) {
    const p = one({ ...P, VAth }, kv), [w, , h] = tank(p), v = w * w * h;
    assert.ok(v >= was - 1e-6, `${kv} kV ${b}: ${VAth} VA is no smaller`); was = v;
    near(ins(p).reduce((s, q) => s + q.len, 0), ins(base).reduce((s, q) => s + q.len, 0), 1e-9, 'the insulator is the voltage\'s');
  }
  assert.ok(was > tank(base).reduce((s, v) => s * v, 1) * 2, 'a power voltage transformer is far larger');
  const cls = one({ ...P, cls: '0.1 300 VA/0.5 100 VA/3P 100 VA' }, kv);
  assert.ok(tank(cls)[0] > tank(base)[0], 'a finer class and larger burden: a larger core');
  assert.ok(DEFS.vt.len(cls.P, c) >= DEFS.vt.len(base.P, c));
}
// Arteche's 145 kV UTE of 10 kVA and UTP of 100 kVA: 2105 and 3100 mm high, on their holes 400 and 1100 mm
{
  const hi = VAth => one({ VAth }, 132).live[0].lowZ + 0.75 - one({ VAth }, 132).P.supH;
  assert.ok(hi(100000) - hi(10000) > 0.35 && hi(100000) - hi(10000) < 1.2, 'the height a rating adds');
}

/* ---- ratio: windings, glands and the damping resistor ---- */
const damped = p => of(p, q => q.k === 'box' && q.m === 'paint' && q.s[2] === 0.26).length;
for (const kv of KV) for (const P of ALL) {
  const r = n => one({ ...P, ratio: `${kv}/√3` + ' : 0.11/√3'.repeat(n) + ' kV', cls: '0.2' }, kv), S = [1, 2, 3, 5].map(r);
  S.forEach((p, i) => { const n = [1, 2, 3, 5][i]; assert.equal(vtWindings(p.P), n); assert.equal(cables(p), n, `${kv} kV ${builds(p, kv)}: a cable a winding`); assert.ok(glands(p) >= n, 'and a gland'); });
  assert.equal(damped(S[2]), 0); assert.equal(damped(one({ ...P, ratio: `${kv}/√3 : 0.11/√3 : 0.11/3 kV` }, kv)), 1, 'an open delta has its damping resistor');
}

/* ---- insulator, creepage, material, support ---- */
for (const kv of KV) for (const P of ALL) {
  const base = one(P, kv), H = base.P.insH;
  const tall = one({ ...P, insH: H + 0.3 }, kv);
  near(tall.term[0].t[2] - base.term[0].t[2], 0.3, 1e-6, 'the terminal rises with the insulator'); near(tall.live[0].insBase, base.live[0].insBase, 1e-9);
  assert.ok(one({ ...P, creep: 45 }, kv).P.insH > H, 'more creepage, a longer insulator');
  near(one({ ...P, supH: base.P.supH + 0.5 }, kv).term[0].t[2] - base.term[0].t[2], 0.5, 1e-6, 'and with the support');
  if (builds(base, kv) !== 'resin') { const m = one({ ...P, mat: base.P.mat === 'poly' ? 'porc' : 'poly' }, kv); assert.notEqual(ins(m)[0].m, ins(base)[0].m); }
}

/* ---- it holds together ---- */
const touch = (a, b, t = 0.004) => [0, 1, 2].every(i => a.lo[i] <= b.hi[i] + t && b.lo[i] <= a.hi[i] + t);
for (const c0 of Object.values(CLASSES)) for (const P of [...ALL, { VAth: 100000 }, { medium: 'sf6', VAth: 100000 }, { VAth: 500 }]) {
  const p = one(P, c0.kv), z = p.P.supH, S = solid(p), all = box(S), t = p.term[0].t;
  assert.ok(S.every(q => box([q]).lo.every(Number.isFinite)), 'every figure is a number');
  // The conductor lands on metal
  assert.ok(S.some(q => { const b = box([q]); return b.lo.every((v, i) => v <= t[i] + 0.03) && b.hi.every((v, i) => v >= t[i] - 0.03); }), `${c0.kv} kV ${JSON.stringify(P)}: something at the terminal`);
  assert.ok(p.live[0].lowZ > z && p.live[0].insBase >= z, 'the live part stands over the support');
  // Everything above the support is one piece: each part touches another, back to the mounting plate
  const up = S.map(q => box([q])).filter(b => b.hi[2] > z + 0.001), seen = new Set(), q = [up.findIndex(b => touch(b, { lo: [-0.05, -0.05, z], hi: [0.05, 0.05, z + 0.02] }))];
  while (q.length) { const i = q.pop(); if (seen.has(i)) continue; seen.add(i); up.forEach((b, j) => { if (!seen.has(j) && touch(up[i], b)) q.push(j); }); }
  assert.equal(seen.size, up.length, `${c0.kv} kV ${JSON.stringify(P)}: ${up.length - seen.size} pieces float`);
  assert.ok(all.hi[2] < z + p.P.insH + 6, 'no stray piece');
}
