/* The capacitor bank: what each parameter does, in figures, and that nothing hangs in the air. */
import { make, solid, points, box, near, assert, classOf } from './lib.mjs';

const mk = (P = {}) => make('capbank', P), of = (o, f) => solid(o).filter(f), dims = q => box([q]).size;
const cans = o => of(o, q => q.k === 'ext' && q.m === 'paint' && q.len > 0.05);
const ins = o => of(o, q => q.k === 'ins'), frames = o => of(o, q => q.k === 'ext' && q.m === 'steel');
const tops = l => Math.max(...l.map(q => box([q]).hi[2])), levels = l => [...new Set(l.map(q => q.p[2].toFixed(2)))].length;
const base = mk(), b33 = mk({ kv: 33 });

// As drawn as planned: every can of the plan, in every arrangement
for (const P of [{}, { kv: 33 }, { kv: 11 }, { kv: 66 }, { kv: 220, mvar: 50 }, { kv: 400, mvar: 100 }, { kv: 132, mount: 'edge' }, { kv: 33, mount: 'edge' }]) for (const fuse of ['fuseless', 'int', 'ext']) {
  const o = mk({ ...P, fuse });
  assert.equal(cans(o).length, o.plan.cans, 'cans ' + JSON.stringify(P));
  assert.equal(of(o, q => q.k === 'rev' && q.m === 'porc').length >= 2 * o.plan.cans, true, 'two bushings a can');
}

// mvar: more units in parallel, taller cans, a larger reactor
{ const a = mk({ mvar: 10 }), b = mk({ mvar: 100 }), coil = o => of(o, q => q.k === 'cyl' && q.m === 'coil');
  assert.ok(b.plan.parallel > a.plan.parallel && b.P.L > a.P.L);
  assert.ok(cans(mk({ mvar: 25 }))[0].len > cans(mk({ mvar: 15 }))[0].len, 'more kvar, a taller can');
  assert.ok(Math.max(...coil(b).map(q => q.r)) > Math.max(...coil(a).map(q => q.r)) && coil(b).length > coil(a).length); }
// Cases as makers stock them, between the heights Vishay lists at 13.85 kV (ESTA 13045: 435 mm at 200 kvar, 590 at 400, 770 at 550, 950 at 700)
for (const [mvar, kvar, h] of [[1, 167, 0.385], [2, 333, 0.58], [3, 500, 0.71], [4, 667, 0.91]]) { const o = mk({ kv: 11, mvar }); assert.equal(o.plan.kvar, kvar); near(cans(o)[0].len, h, 0.05, 'can height at ' + kvar); near(Math.max(...dims(cans(o)[0]).slice(0, 2)), 0.35, 0.02, 'can width'); }

// kv: a series group for each 13.8 kV of the phase voltage, two groups to a tier; taller insulators, a wider line bus
for (const [kv, ns] of [[33, 2], [132, 6], [220, 10], [400, 17]]) { const o = mk({ kv, mvar: 60 }); assert.equal(o.plan.series, ns); assert.equal(o.P.tiers, Math.ceil(ns / 2)); near(o.P.baseH, Math.min(2.2, classOf(kv).ins), 1e-9, 'base insulators'); }
{ const bus = o => { const zt = o.P.baseH + 0.7; return Math.max(...of(o, q => q.k === 'tube' && q.m === 'alu' && q.pts.length === 5 && q.pts[0][2] > zt && q.pts[0][2] === q.pts[2][2]).map(q => q.r)); };
  assert.ok(bus(base) > bus(b33) && bus(mk({ kv: 400, mvar: 100 })) > bus(base), 'line bus'); }

// conn: one CT between two stars, one on each phase of a bridge, or one with its far side to earth
{ const heads = o => of(o, q => q.k === 'rev' && q.m === 'tank'), hb = mk({ conn: 'hbridge' }), es = mk({ conn: 'estar' });
  assert.deepEqual([base, hb, es].map(o => heads(o).length), [1, 3, 1]);
  const h = heads(hb)[1], mid = hb.P.baseH + 0.7;
  assert.ok(h.p[2] > mid + 0.5 && h.p[2] < tops(cans(hb)), 'the bridge CT stands among the middle groups');
  const down = o => of(o, q => q.k === 'tube' && q.m === 'cu' && q.pts.length === 4 && q.pts[0][2] > 1 && q.pts[3][2] < 0);
  assert.deepEqual([base, es].map(o => down(o).length), [0, 1], 'only an earthed star has its CT to earth'); }

// mount: bushings up, or out to the sides with lower tiers and a wider rack
{ const e = mk({ mount: 'edge' });
  assert.ok(cans(base).every(q => q.a[2] === 1) && cans(e).every(q => Math.abs(q.a[1]) === 1));
  assert.ok(e.P.rw > base.P.rw && tops(cans(e)) < tops(cans(base)) - 0.5); }

// L: the cans spread to fill a longer rack and close up in a shorter one, never under 203 mm; then fewer fit
{ const pitch = o => { const x = [...new Set(cans(o).map(q => +q.p[0].toFixed(4)))].filter(v => v > 0).sort((a, b) => a - b); return x[1] - x[0]; };
  const [s, d, l] = [2.4, undefined, 4].map(L => mk({ kv: 33, ...(L && { L }) }));
  assert.ok(pitch(s) < pitch(d) && pitch(d) < pitch(l)); near(pitch(d), 0.3, 1e-6, 'pitch');
  const t = mk({ kv: 33, L: 1.6 }); assert.ok(cans(t).length < cans(d).length && pitch(t) >= 0.2029); }
// rw: the two rows apart, and narrower cans in a narrow rack
{ const gap = o => { const y = cans(o).map(q => Math.abs(q.p[1])); return Math.min(...y); }, w = o => dims(cans(o)[0])[1];
  assert.ok(gap(mk({ rw: 2 })) > gap(base) + 0.4 && w(mk({ rw: 0.6 })) < w(base) - 0.1); }

// fuse: an expulsion fuse to each can with its open end at the ejector spring, or none to be seen
{ const f = o => of(o, q => q.k === 'cyl' && q.m === 'porcg').length;
  assert.deepEqual([b33.P.fuse, base.P.fuse], ['ext', 'fuseless']);
  assert.deepEqual([b33, base, mk({ fuse: 'int' })].map(f), [b33.plan.cans, 0, 0]);
  assert.equal(of(b33, q => q.k === 'tube' && q.m === 'steelw').length, b33.plan.cans); }

// tiers, stacks: frames one above the other, or side by side
{ assert.equal(levels(cans(base)), 3); assert.equal(levels(cans(mk({ tiers: 5 }))), 5); assert.equal(cans(mk({ tiers: 5 })).length, base.plan.cans);
  assert.equal(levels(cans(mk({ tiers: 12, stacks: 1 }))), 6, 'no tier without a series group');
  const s = mk({ stacks: 3 }); assert.equal(levels(cans(s)), 1); assert.equal(cans(s).length, base.plan.cans); assert.ok(box(solid(s)).size[0] > box(solid(base)).size[0] + 2 * base.P.L); }

// baseH, shedPitch, pitch, fenceM
{ const lo = o => Math.min(...cans(o).map(q => box([q]).lo[2]));
  near(lo(mk({ baseH: 3.6 })) - lo(base), 3.6 - base.P.baseH, 1e-6, 'base insulators lift the racks');
  const shed = o => ins(o).reduce((a, q) => a + (q.n || 0), 0);
  assert.ok(shed(mk({ shedPitch: 100 })) < shed(mk({ shedPitch: 45 })), 'sheds');
  const ys = o => [...new Set(o.term.hv.map(p => p[1]))]; assert.deepEqual(ys(mk({ pitch: 4 })), [-4, 0, 4]);
  near(mk({ fenceM: 4 }).foot.y - mk({ fenceM: 2 }).foot.y, 2, 1e-6, 'fence'); }

// The line lands on the top pad of each reactor, and goes on to the bus at the head of the last stack
for (const P of [{}, { kv: 33 }, { kv: 400, mvar: 100 }, { kv: 400, mvar: 100, stacks: 3, mount: 'edge' }]) {
  const o = mk(P), all = solid(o);
  for (const t of o.term.hv) assert.ok(all.some(q => q.k === 'ext' && q.m === 'alu' && points(q).some(p => Math.abs(p[2] - t[2]) < 0.012 && Math.hypot(p[0] - t[0], p[1] - t[1]) < 0.12)), 'terminal on its pad');
}

// Nothing hangs in the air: every piece reaches the ground through pieces that touch (their bounds, to 4 mm)
function loose(all) {
  const it = all.flatMap((q, id) => (q.k === 'tube' ? q.pts.slice(1).map((p, i) => ({ ...q, pts: [q.pts[i], p] })) : q.k === 'bolts' ? q.pts.map(p => ({ ...q, pts: [p] })) : [q]).map((s, i) => ({ id: q.k === 'bolts' ? id + ':' + i : id, q, b: box([s]) }))).sort((a, b) => a.b.lo[0] - b.b.lo[0]);
  const up = it.map((_, i) => i), top = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }, seen = new Map();
  it.forEach((A, m) => {
    if (seen.has(A.id)) up[top(m)] = top(seen.get(A.id)); else seen.set(A.id, m);
    for (let n = m + 1; n < it.length && it[n].b.lo[0] <= A.b.hi[0] + 0.004; n++) if ([1, 2].every(c => A.b.lo[c] <= it[n].b.hi[c] + 0.004 && it[n].b.lo[c] <= A.b.hi[c] + 0.004)) up[top(m)] = top(n);
  });
  const down = new Set(it.map((A, i) => (A.b.lo[2] <= 0.05 ? top(i) : -1)));
  return it.filter((A, i) => !down.has(top(i))).map(A => A.q.k + ' ' + A.q.m);
}
for (const P of [{}, { kv: 33 }, { kv: 11, mvar: 5 }, { mount: 'edge', conn: 'hbridge' }, { kv: 33, mount: 'edge', conn: 'estar' }, { kv: 220, mvar: 50, conn: 'hbridge', fuse: 'int' }, { tiers: 5, stacks: 2, fuse: 'ext' }]) assert.deepEqual([...new Set(loose(solid(mk(P))))], [], 'hangs in the air ' + JSON.stringify(P));
