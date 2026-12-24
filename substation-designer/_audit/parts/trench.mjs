// The cable trench (parts/cable-trench.js): what each parameter does, in figures.
import { assert, make, solid, box, points, near } from './lib.mjs';
import { rackOf } from '../../builder/js/parts/cable-trench.js';

const T = P => make('trench', { L: 6, ...P }), boxes = (p, m) => p.prims.filter(q => q.k === 'box' && q.m === m);
const drawn = p => p.prims.filter(q => !q.only3d && !q.planOnly), covers = p => boxes(p, 'tcov');
const shapes = (p, m) => solid(p).filter(q => q.k === 'ext' && q.m === m), cables = p => solid(p).filter(q => q.k === 'cyl' && q.m === 'cable');

// W and D: the outside of the U, its covers 50 mm over the ground so water stays out
for (const [W, D] of [[0.3, 0.3], [0.9, 0.93], [3, 2.5]]) {
  const b = box(drawn(T({ W, D })));
  near(b.size[1], W); near(b.lo[2], -D); near(b.hi[2], 0.05);
}
// The racks: the tiers of OPTCL's four sections, by their inside sizes
for (const [wi, hi, tiers, sides] of [[1.4, 1.275, 4, 2], [0.9, 1.275, 4, 1], [0.9, 1.075, 3, 1], [0.25, 0.545, 2, 1]]) {
  const R = rackOf(wi, hi);
  assert.equal(R.tiers.length, tiers); assert.equal(R.sides.length, sides);
}
near(rackOf(0.9, 1.275).arm, 0.45); near(rackOf(1.4, 1.275).arm, 0.45);
assert.equal(rackOf(0.3, 0.2), null);                                    // a shallow trough has its cables on the floor
for (let wi = 0.2; wi < 2.9; wi += 0.1) for (let hi = 0.35; hi < 2.5; hi += 0.05) {
  const R = rackOf(wi, hi), step = R.tiers.slice(1).map((z, i) => z - R.tiers[i]);
  assert.ok(step.every(s => s > 0.199 && s < 0.301) && R.tiers.at(-1) < hi - 0.1 && R.arm * R.sides.length < wi);
}
// D: deeper, more tiers in the section and more cables
const tiers = P => boxes(T(P), 'galv').filter(q => q.only2d).length;
assert.ok(tiers({ D: 1.5 }) > tiers({ D: 0.93 }) && tiers({ D: 0.93 }) > tiers({ D: 0.5 }));
assert.equal(tiers({ W: 1.6, D: 1.2 }), 2 * tiers({ W: 1.1, D: 1.2 }));   // W: racks on both walls

// cv and coverT: the covers' length and thickness, laid end to end with a joint between
assert.equal(covers(T({ cv: 0.5 })).length, 12); assert.equal(covers(T({ cv: 1 })).length, 6);
for (const q of covers(T({ coverT: 0.12 }))) { near(q.s[2], 0.12); near(q.c[2] + q.s[2] / 2, 0.05); }
// A concrete cover over 90 kg has two sockets, over 300 kg four, and a light one in six has two
const sockets = P => { const q = solid(T(P)).find(q => q.k === 'bolts' && q.m === 'rubber'); return q ? q.pts.length : 0; };
assert.equal(sockets({ cv: 0.75 }), 8 * 2); assert.equal(sockets({ cv: 1.5, coverT: 0.1 }), 4 * 4); assert.equal(sockets({ cv: 0.5, coverT: 0.06 }), 2 * 2);
// One for vehicles, from 100 mm, has steel along both edges
const edges = P => boxes(T(P), 'galv').filter(q => !q.only2d).length;
assert.equal(edges({ coverT: 0.09 }), 0); assert.equal(edges({ coverT: 0.1 }), 16);

// cover: what the covers are made of; each lies where the drawings have it
for (const [cover, m] of [['conc', 'conc'], ['steel', 'cheq'], ['grp', 'grp']]) {
  const p = T({ cover }), a = shapes(p, m), b = covers(p);
  assert.equal(a.length, b.length);
  a.forEach((q, i) => { const s = box([q]), d = box([b[i]]); for (const k of [0, 1, 2]) { near(s.lo[k], d.lo[k], 1e-6); near(s.hi[k], d.hi[k], 1e-6); } });
}

// open: so many covers off the middle and stacked beside it, the drawings as they were
const shut = T({ open: 0 });
assert.equal(cables(shut).length, 0);
for (const cover of ['conc', 'steel', 'grp']) for (const open of [1, 3, 6]) {
  const p = T({ open, cover }), was = T({ cover }), m = { conc: 'conc', steel: 'cheq', grp: 'grp' }[cover], all = shapes(p, m), beside = all.filter(q => box([q]).lo[1] > 0.45);
  assert.equal(beside.length, open); assert.equal(all.length, shapes(was, m).length);
  assert.ok(cables(p).length > 6);
  const outline = q => JSON.stringify(points(q).map(v => v.map(x => +x.toFixed(4))));
  const d0 = drawn(was).map(outline).sort(), d1 = drawn(p).map(outline).sort();
  assert.deepEqual(d1, d0);
  // The stack stands on the ground and the next cover up on the one below
  const z = beside.map(q => box([q])).sort((a, b) => a.lo[2] - b.lo[2]);
  near(z[0].lo[2], 0.05); for (let i = 1; i < z.length; i++) near(z[i].lo[2] - z[i - 1].hi[2], 0.05);
  // The ground is opened over it, and nothing in the trench passes through its walls or floor
  const dig = p.prims.filter(q => q.dig); assert.equal(dig.length, 1);
  const { W, D } = p.P, t = Math.min(0.1, Math.max(0.06, W * 0.1));
  for (const q of solid(p)) if (['cable', 'alu', 'duct', 'sign'].includes(q.m) && q.k !== 'bolts') { const b = box([q]); assert.ok(b.lo[1] > -W / 2 + t - 1e-6 && b.hi[1] < W / 2 - t + 1e-6 && b.lo[2] > -D + 0.1 - 1e-6 && b.hi[2] < 0); }
}
// Each cable on a tier lies on an arm: power on the top one, control below
{
  const p = T({ open: 3, D: 1.3 }), arms = rackOf(0.72, 1.3 - 0.1 + 0.05 - 0.08).tiers.map(z => -1.2 + z);
  for (const q of cables(p)) if (q.r < 0.013) assert.ok(arms.some(z => Math.abs(q.p[2] - q.r - z) < 1e-6));
  assert.ok(Math.min(...cables(p).filter(q => q.r > 0.013).map(q => q.p[2] - q.r)) > Math.max(...cables(p).filter(q => q.r < 0.013).map(q => q.p[2])));
}
// tag: the name on the plan
assert.equal(T({ tag: 'off' }).nolabel, true); assert.equal(T({ tag: 'on' }).nolabel, false);
// The extremes build
for (const W of [0.3, 0.45, 3]) for (const D of [0.3, 2.5]) for (const L of [0.5, 40]) for (const cover of ['conc', 'steel', 'grp']) for (const coverT of [0.05, 0.18]) {
  const p = make('trench', { L, W, D, cover, coverT, open: 6 });
  assert.ok(p.prims.length && p.prims.every(q => points(q).every(v => v.every(Number.isFinite))));
}
