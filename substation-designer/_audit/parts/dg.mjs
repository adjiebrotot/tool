/* The standby diesel generator: what each parameter does, in figures, and that it holds together. */
import { make, solid, box, near, assert } from './lib.mjs';
import { dgEngine, dgBurn, dgAir, dgAmps, dgCables, dgMass, dgBulk } from '../../builder/js/parts/diesel-generator.js';

const mk = (P = {}) => make('dg', P), of = (o, f) => solid(o).filter(f), open = P => mk({ encl: 'open', ...P });
const base = mk(), rises = (a, m) => a.slice(1).forEach((v, i) => assert.ok(v > a[i], m + ' ' + a.join(', ')));
const within = (v, w, f, m) => assert.ok(Math.abs(v / w - 1) <= f, `${m}: ${v} for ${w}`);

/* The curves against makers' sheets: fuel at full load, cooling air, mass, open and enclosed */
for (const [kva, l] of [[200, 45.8], [455, 94.3], [1000, 202], [1110, 224], [2068, 440.6], [2295, 500.2]]) within(dgBurn(kva), l, 0.08, 'L/h at ' + kva);
for (const [kva, q] of [[455, 8.1], [1000, 14.2]]) within(dgAir(kva), q, 0.01, 'air at ' + kva);
for (const [encl, kva, kg] of [['canopy', 30, 991], ['canopy', 100, 1600], ['canopy', 200, 2238], ['canopy', 455, 5177], ['open', 200, 1735], ['open', 455, 3988], ['open', 1000, 6934], ['container', 2068, 21583], ['container', 2000, 24800], ['container', 2295, 25780]]) within(dgMass({ encl, kva }), kg, 0.1, encl + ' kg at ' + kva);
for (const [kva, L, W, H] of [[30, 1.57, 0.76, 1.23], [200, 2.51, 1.01, 1.64], [455, 3.69, 1.16, 2.27], [1000, 4.42, 2, 2.39]]) { const { P } = open({ kva }); near(P.L, L, 0.01); near(P.W, W, 0.01); assert.ok(P.H >= H && P.H < H + 0.35, 'open set height, on its deeper tank: ' + P.H + ' for ' + H); }

// kva: cylinders and litres of the engine, and the bore they make (1106A 105 mm, QSZ13 130, QST30 140, S16R 170)
assert.deepEqual([30, 100, 200, 455, 1000, 1500, 2000].map(k => dgEngine(k).n), [3, 4, 6, 6, 12, 12, 16]);
for (const [kva, b] of [[200, 0.105], [455, 0.13], [1000, 0.14], [2000, 0.17]]) within(dgEngine(kva).bore, b, 0.05, 'bore at ' + kva);
{ const ports = o => of(o, q => q.k === 'cyl' && q.m === 'coil' && q.a[2] === 0 && Math.abs(q.a[0]) < 1e-9 || q.k === 'cyl' && q.m === 'coil' && Math.abs(q.a[0]) < 1e-9).length;
  for (const kva of [30, 100, 200, 455, 1000, 2500]) assert.equal(ports(open({ kva })), dgEngine(kva).n, 'an exhaust port for each cylinder at ' + kva);
  // The radiator's core grows with the air, the fan with it, and stays inside the frame
  const core = kva => of(open({ kva }), q => q.k === 'box' && q.m === 'fan' && q.s[0] === 0.07)[0].s; rises([30, 200, 455, 1000, 2000].map(k => core(k)[1] * core(k)[2]), 'radiator face');
  within(core(200)[1] * core(200)[2], dgAir(200) / 5, 0.02, 'face at 5 m/s');
  const stack = kva => Math.max(...of(mk({ kva }), q => q.k === 'cyl' && q.m === 'steel' && q.a[2] === 1).map(q => q.r)); rises([20, 200, 1000, 2000].map(stack), 'exhaust pipe'); }
// kva: the cables that leave, a gland for each and one for control
for (const kva of [20, 200, 500, 1000, 2500]) { const o = mk({ kva }); assert.equal(of(o, q => q.hex && q.m === 'brass').length, dgCables(kva) + 1, 'glands at ' + kva); near(dgAmps(kva), kva * 1000 / 692.82, 0.1); }
// ... and connectors for a load bank: five to a row, in the canopy and the container
for (const [kva, rows] of [[50, 0], [200, 1], [500, 2], [1000, 3], [2000, 3]]) assert.equal(of(mk({ kva }), q => q.k === 'cyl' && q.m === 'fan' && q.r === 0.034).length, rows * 5, 'connectors at ' + kva);
// ... and the lift: one eye on a small set, four on a long one
const eyes = o => of(o, q => q.k === 'ext' && q.m === 'galv' && q.holes && q.holes[0].length === 12).length;
assert.equal(eyes(base), 1); assert.equal(eyes(mk({ kva: 900 })), 4);

// encl: a corrugated box with its castings, or no enclosure at all; every one keeps its fan
{ const cor = o => of(o, q => q.k === 'ext' && q.m === 'cab' && q.a[2] === 1 && q.pg.length > 11).length, c = mk({ kva: 1250 }); assert.equal(base.P.encl, 'canopy'); assert.equal(c.P.encl, 'container'); assert.equal(cor(base), 0); assert.ok(cor(c) >= 5);
  for (const o of [base, c, open()]) assert.ok(of(o, q => q.k === 'rotor').length >= 1); assert.equal(open().P.kva, 200);
  assert.equal(of(open(), q => q.k === 'ext' && q.m === 'cab' && q.len > 1).length, 0, 'no enclosure round an open set'); }
// L, W, H: the body follows, and a longer canopy has more doors
{ const latches = L => of(mk({ L }), q => q.k === 'box' && q.m === 'galv' && Math.abs(q.s[0] - 0.024) < 1e-9).length; rises([2, 4, 7].map(latches), 'doors');
  for (const [k, i] of [['L', 0], ['W', 1]]) for (const v of [2, 3]) { const b = of(mk({ [k]: v }), q => q.k === 'box' && q.m === 'tank')[0]; near(b.s[i], v, 1e-9, k); }
  for (const H of [1.8, 2.6]) { const r = box(of(mk({ H }), q => q.k === 'ext' && q.m === 'cab' && q.a[0] === 1 && q.len > 3)); near(r.hi[2], 0.2 + H + 0.058, 1e-6, 'roof'); } }
// An open set takes less room on a shorter frame, and never leaves it
for (const P of [{}, { L: 1.6 }, { W: 0.8 }, { H: 1.2 }, { kva: 2500, L: 3 }]) { const o = open(P), e = box(of(o, q => q.m === 'paintd' || q.m === 'tank')); assert.ok(e.lo[0] >= -o.P.L / 2 - 0.02 && e.hi[0] <= o.P.L / 2 + 0.02 && e.size[1] <= o.P.W + 0.12, JSON.stringify(P)); }
// fuel: a deeper tank, and a kerb that holds 110 % of it over what the set covers
{ const tank = fuel => of(mk({ fuel }), q => q.k === 'box' && q.m === 'tank')[0].s[2]; rises([1000, 2000, 3000].map(tank), 'tank depth');
  for (const fuel of [1000, 2000, 3000]) { const o = mk({ fuel }), k = of(o, q => q.m === 'conc' && q.c[2] - q.s[2] / 2 > 0.19)[0].s[2], { L, W } = o.P; assert.ok(k * ((L + 0.9) * (W + 0.9) - L * W) >= 1.1 * fuel / 1000, 'bund for ' + fuel); } }
/* hours: nothing where the base tank lasts; past it a bulk tank for the rest, its slab in the ground the set takes,
   its supply and return ending on the set's two connections */
{ assert.equal(dgBulk(base.P), null); assert.equal(dgBulk(mk({ hours: 20 }).P), null); assert.equal(JSON.stringify(mk({ hours: 20 }).prims), JSON.stringify(base.prims));
  const o = mk({ hours: 72 }), b = dgBulk(o.P); near(b.litres, 72 * dgBurn(200) - 1000, 1); assert.ok(b.l * b.w * b.h * 0.9 >= b.litres / 1000 - 0.05); rises([24, 48, 72, 96].map(hours => dgBulk(mk({ hours }).P).litres), 'litres');
  assert.deepEqual([o.foot.x >= base.foot.x, o.foot.y > base.foot.y + b.w], [true, true]); const s = box(of(o, q => q.m === 'conc')); assert.ok(s.hi[1] <= o.foot.y + 1e-9 && s.lo[0] >= -o.foot.x - 1e-9);
  const pipes = of(o, q => q.k === 'tube' && q.m === 'steel' && q.r === 0.014), caps = of(o, q => q.hex && q.r === 0.026).map(q => q.p); assert.equal(pipes.length, 2);
  pipes.forEach((q, i) => { const e = q.pts[q.pts.length - 1]; near(e[1], caps[i][1], 1e-9); near(e[2], caps[i][2], 1e-9); assert.ok(Math.abs(e[0] - caps[i][0]) < 0.03); }); }
// The kerb never stands in a door's way at the default tank, and the fuel vent stays under the doors
for (const kva of [20, 100, 200, 500, 1000, 1400, 2000, 2500]) { const o = mk({ kva }), kerb = of(o, q => q.m === 'conc' && q.c[2] - q.s[2] / 2 > 0.19)[0], ht = of(o, q => q.k === 'box' && q.m === 'tank')[0]; assert.ok(kerb.c[2] + kerb.s[2] / 2 <= ht.c[2] + ht.s[2] / 2 + 0.101, 'kerb at ' + kva); }

// Nothing hangs in the air: every piece reaches the ground through pieces that touch (their bounds, to 4 mm)
function loose(all) {
  const it = all.flatMap((q, id) => (q.k === 'tube' ? q.pts.slice(1).map((p, i) => ({ ...q, pts: [q.pts[i], p] })) : q.k === 'bolts' ? q.pts.map(p => ({ ...q, pts: [p] })) : [q]).map((s, i) => ({ id: q.k === 'bolts' ? id + ':' + i : id, q, b: box([s]) }))).sort((a, b) => a.b.lo[0] - b.b.lo[0]);
  const up = it.map((_, i) => i), top = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }, seen = new Map();
  it.forEach((A, m) => {
    if (seen.has(A.id)) up[top(m)] = top(seen.get(A.id)); else seen.set(A.id, m);
    for (let n = m + 1; n < it.length && it[n].b.lo[0] <= A.b.hi[0] + 0.004; n++) if ([1, 2].every(c => A.b.lo[c] <= it[n].b.hi[c] + 0.004 && it[n].b.lo[c] <= A.b.hi[c] + 0.004)) up[top(m)] = top(n);
  });
  const down = new Set(it.map((A, i) => (A.b.lo[2] <= 0.05 ? top(i) : -1)));
  return it.filter((A, i) => !down.has(top(i))).map(A => A.q.k + ' ' + A.q.m + ' at ' + (A.q.c || A.q.p || A.q.pts[0]).map(v => +v.toFixed(2)));
}
for (const P of [{}, { kva: 20 }, { kva: 1000 }, { kva: 1250 }, { kva: 2500, hours: 48 }, { hours: 24, kva: 20 }, { L: 1.5 }, { H: 1 }, ...[20, 60, 100, 200, 455, 1000, 1500, 2000, 2500].map(kva => ({ encl: 'open', kva })), ...[{ L: 1.5 }, { L: 14 }, { W: 0.8 }, { W: 4 }, { H: 1 }, { H: 4 }, { fuel: 5000 }].flatMap(x => [20, 1000].map(kva => ({ encl: 'open', kva, ...x })))]) assert.deepEqual([...new Set(loose(solid(mk(P))))], [], 'hangs in the air ' + JSON.stringify(P));
