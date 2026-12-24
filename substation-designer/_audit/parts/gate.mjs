/* The gate: what each parameter does, in figures, and that it closes the opening it stands in. */
import { make, solid, box, near, assert, loose } from './lib.mjs';
import { postOf, GATE_FILLS } from '../../builder/js/parts/gate.js';

const mk = (P = {}) => make('gate', P), of = (o, f) => solid(o).filter(f), plan = o => o.prims.filter(q => q.planOnly);
const KINDS = ['swing2', 'swing', 'slide', 'ped'], leaf = (o, i) => of(o, q => q.leaf === i), still = o => of(o, q => q.leaf == null);
const posts = o => still(o).filter(q => q.k === 'box' && q.m === 'galv' && Math.abs(q.c[1]) < 1e-9 && q.c[2] - q.s[2] / 2 < 0.001 && q.s[2] > o.P.H).sort((a, b) => a.c[0] - b.c[0]);

for (const kind of KINDS) for (const W of [undefined, 1.3, 9]) {
  const o = mk({ kind, W }), X = o.P.W / 2, p = posts(o), n = kind === 'swing2' ? 2 : 1;
  // W: from post to post; its leaves fill it but for the gaps they swing in
  assert.equal(p.length, 2, kind); near(p[0].c[0], -X); near(p[1].c[0], X); near(p[0].s[0], postOf(o.P));
  assert.equal(o.leaves.length, n); const b = box(of(o, q => q.leaf != null && q.k === 'tube' && q.m === 'gate'));
  assert.ok(b.lo[0] < -X + 0.2 && b.hi[0] > X - 0.2 && b.lo[2] < 0.21, `${kind} ${o.P.W} m closes`);
  if (kind !== 'slide') assert.ok(b.lo[0] > -X + postOf(o.P) / 2 && b.hi[0] < X - postOf(o.P) / 2, 'clear of the posts');
}
// kind sets the width a gate starts with, and the lock of a door on a person's
assert.deepEqual(KINDS.map(kind => mk({ kind }).P.W), [6, 4, 6, 1.3]); assert.ok(postOf(mk({ kind: 'ped' }).P) < postOf(mk().P));
// H: its posts and leaves go up with it
for (const kind of KINDS) { const top = H => box(of(mk({ kind, H, barb: 'no' }), q => q.leaf != null && q.m === 'gate')).hi[2]; near(top(3.5) - top(2.5), 1, 1e-6, kind); }
// fill: one thing each
for (const [fill] of GATE_FILLS) for (const kind of KINDS) { const o = mk({ fill, kind }), is = { chain: q => q.m === 'chain', weld: q => q.m === 'weld', fine: q => q.m === 'weldf', pal: q => q.k === 'ext' && q.len === 0.003, sheet: q => q.k === 'box' && q.m === 'paint' && q.s[1] === 0.003 }; assert.deepEqual(Object.keys(is).filter(k => of(o, q => q.leaf != null && is[k](q)).length), [fill], kind); }
/* open: a leaf swings into the site (+y) or out over the road; hand: the side it is hung on, from outside (-y) */
for (const kind of ['swing2', 'swing', 'ped']) {
  for (const [open, s] of [['in', 1], ['out', -1]]) { const o = mk({ kind, open }); assert.ok(o.leaves.every(l => l.i[1] === s && !l.slide)); const b = box(plan(o)); near(s > 0 ? b.hi[1] : -b.lo[1], o.leaves[0].len, 0.02, 'its arc'); }
  if (kind !== 'swing2') for (const [hand, s] of [['l', -1], ['r', 1]]) assert.equal(Math.sign(mk({ kind, hand }).leaves[0].h[0]), s, 'hung on the ' + hand);
}
// A sliding leaf goes to its side behind the fence, far enough to clear the opening, on a rail as long as that
for (const [hand, s] of [['l', -1], ['r', 1]]) for (const W of [4, 6, 10]) {
  const o = mk({ kind: 'slide', hand, W }), L = o.leaves[0], b = box(leaf(o, 0)), near0 = s > 0 ? b.lo[0] : -b.hi[0];
  assert.ok(near0 + L.slide > W / 2 - postOf(o.P) / 2 - 0.1, 'clears the opening'); assert.ok(b.lo[1] > postOf(o.P) / 2, 'behind the posts');
  const r = box(still(o).filter(q => q.k === 'box' && q.s[2] === 0.006 && q.m === 'steelw')); assert.ok(r.size[0] > 2 * W - 0.2, 'the rail'); assert.ok((s > 0 ? r.hi[0] : -r.lo[0]) >= W * 1.5, 'to its side');
}
// drive: a cabinet and a lamp by a sliding gate, a ram on each swinging leaf
{ const has = (P, f) => of(mk(P), f).length; assert.equal(mk({ kind: 'slide' }).P.drive, 'mot'); assert.equal(mk().P.drive, 'man');
  assert.equal(has({ kind: 'slide' }, q => q.k === 'cyl' && q.m === 'warn'), 1); assert.equal(has({ kind: 'slide', drive: 'man' }, q => q.k === 'cyl' && q.m === 'warn'), 0);
  const ram = q => q.k === 'cyl' && q.m === 'paint' && q.r === 0.05; assert.deepEqual([has({}, ram), has({ drive: 'mot' }, ram), has({ kind: 'swing', drive: 'mot' }, ram)], [0, 2, 1]); }
// acc: nothing, a reader, or a reader with an intercom; on the latch post of a person's gate, on a stand outside a vehicle's
{ const eye = o => of(o, q => q.m === 'glass'); assert.equal(mk({ kind: 'ped' }).P.acc, 'card'); assert.equal(eye(mk()).length, 0); for (const kind of KINDS) { const a = eye(mk({ kind, acc: 'card' })), b = eye(mk({ kind, acc: 'com' })); assert.equal(a.length, 1); assert.equal(b.length, 2); assert.ok(box(a).hi[1] < 0 && box(a).hi[2] < 1.4, 'in reach, outside'); } }
// barb: four strands on each leaf; board: a name on two posts on its side, outside
{ const w = P => of(mk(P), q => q.leaf != null && q.m === 'steelw' && q.k === 'tube' && q.r === 0.004).length; assert.deepEqual([w({}), w({ kind: 'slide' }), w({ barb: 'no' })], [8, 4, 0]); }
for (const [board, s] of [['l', -1], ['r', 1]]) { const b = of(mk({ board }), q => q.pic === 'name'); assert.equal(b.length, 1); assert.ok(s * box(b).lo[0] > 3 || s * box(b).hi[0] > 3); assert.ok(box(b).hi[1] < -1); } assert.equal(of(mk(), q => q.pic === 'name').length, 0);
// A bond over the hinges of each swinging leaf, and both posts to the grid
for (const [kind, n] of [['swing2', 2], ['swing', 1], ['ped', 1], ['slide', 0]]) { const o = mk({ kind }); assert.equal(of(o, q => q.leaf != null && q.m === 'cu').length, n, kind); assert.equal(of(o, q => q.earthTail).length, 2, kind); }
// Nothing hangs in the air
for (const kind of KINDS) for (const Q of [{}, { H: 1.5 }, { H: 4, fill: 'pal', acc: 'com' }, { drive: 'mot', fill: 'weld', board: 'r', hand: 'r' }]) assert.deepEqual(loose(of(mk({ kind, ...Q }), q => !q.earthTail)), [], JSON.stringify({ kind, ...Q }));
