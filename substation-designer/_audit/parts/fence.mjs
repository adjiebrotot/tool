/* The security fence: what each parameter does, in figures, and that a run of it holds together. */
import { make, solid, box, near, assert, loose, DEFS } from './lib.mjs';
import { PITCH, ARM, STRANDS, FILLS } from '../../builder/js/parts/fence.js';

const mk = (P = {}) => make('fence', P), of = (o, f) => solid(o).filter(f), base = mk();
const run = (P, net) => { const d = DEFS.fence, o = mk(P); return net ? { ...d.build(o.P, { c: o.c, net }), P: o.P } : o; };
const KINDS = FILLS.map(f => ({ fill: f[0] })), IS = { chain: q => q.m === 'chain', weld: q => q.m === 'weld' && q.k === 'box', fine: q => q.m === 'weldf', pal: q => q.k === 'ext' && q.len === 0.003, wall: q => q.m === 'conc' && q.k === 'box' && Math.abs(q.s[1] - 0.05) < 1e-9 };
// (each post stands on a footing of its own, or in the ground)
const posts = o => [...new Set(of(o, q => (q.k === 'box' || q.k === 'cyl' || q.k === 'ext' || q.k === 'rev') && ['galv', 'conc'].includes(q.m) && box([q]).lo[2] < 0.001 && box([q]).hi[2] > o.P.H - 0.05 && box([q]).size[0] < 0.25).map(q => { const b = box([q]); return +((b.lo[0] + b.hi[0]) / 2).toFixed(3); }))].sort((a, b) => a - b);

for (const P of KINDS) for (const L of [0.5, 2.4, 10, 24, 61]) {
  const o = run({ ...P, L }), at = posts(o), is = IS[P.fill];
  // L: a post at each end, none further apart than its panels are long
  near(at[0], -L / 2, 0.02, P.fill); near(at.at(-1), L / 2, 0.02, P.fill);
  at.slice(1).forEach((x, i) => assert.ok(x - at[i] <= PITCH[P.fill] * 1.1 + 0.01, `${P.fill} ${L} m: a bay of ${x - at[i]}`));
  near(o.len, L);
  // fill: its own stuff and nobody else's, from end to end, and closed down to the ground or the plinth
  assert.ok(of(o, is).length, P.fill); for (const k in IS) if (k !== P.fill) assert.equal(of(o, IS[k]).length, 0, P.fill + ' has ' + k);
  const b = box(of(o, is)); assert.ok(b.size[0] > L - 0.3 && b.lo[2] < 0.13 && b.hi[2] <= o.P.H + 0.08, P.fill + ' covers the run');
}
/* H: the posts, the fill and the wire all go up with it, and a taller fence stands on stouter posts */
for (const P of KINDS) {
  const top = H => box(of(run({ ...P, H }), IS[P.fill])).hi[2];
  near(top(4) - top(2.5), 1.5, 0.02, P.fill); if (P.fill !== 'wall' && P.fill !== 'pal') { const w = H => box(of(run({ ...P, H, top: 'none' }), q => q.m === 'galv' && !q.earthTail && box([q]).lo[2] < 0.001 && box([q]).size[0] < 0.3)).size[1]; assert.ok(w(5) > w(1.8), P.fill + ' posts'); }
}
/* top: five strands out at 45 degrees, five each way, a coil over the top, or nothing over the fence */
{ const wire = o => of(o, q => q.m === 'steelw' && box([q]).lo[2] > o.P.H - 0.05), out = wire(run({ top: 'out' })), y = wire(run({ top: 'y' }));
  assert.equal(out.length, STRANDS); assert.equal(y.length, 2 * STRANDS); assert.equal(wire(run({ top: 'none' })).length, 0);
  assert.ok(out.every(q => q.pts[0][1] < 0), 'they lean out'); near(Math.min(...out.map(q => q.pts[0][1])), -ARM, 1e-9); near(Math.max(...y.map(q => q.pts[0][1])), ARM, 1e-9);
  const c = wire(run({ top: 'coil' })); assert.ok(c.some(q => q.pts.length > 200), 'the coil'); assert.ok(box(c).size[1] > 0.4);
  // out: the net says which side the land is on
  assert.ok(wire(run({ top: 'out' }, { out: -1 })).every(q => q.pts[0][1] > 0), 'they lean out the other way'); }
// plinth: under the mesh for the whole run, into the ground; a wall never has one
{ const pl = o => of(o, q => q.m === 'conc' && q.k === 'box' && q.s[1] === 0.2 && q.c[2] < 0.3); assert.equal(pl(base).length, 1); assert.ok(box(pl(base)).lo[2] <= -0.3 + 1e-9); near(box(pl(base)).size[0], 24, 0.21); assert.equal(pl(run({ plinth: 'no' })).length, 0); assert.equal(pl(run({ fill: 'wall', plinth: 'yes' })).length, 0); }
// signs: one for each 40 m, never none on 20 m, at eye height and outside
{ const sg = o => of(o, q => q.pic === 'keepout'); assert.deepEqual([12, 24, 80, 200].map(L => sg(run({ L })).length), [0, 1, 2, 5]); assert.equal(sg(run({ L: 200, signs: 'no' })).length, 0); assert.ok(box(sg(base)).hi[1] < 0 && box(sg(base)).hi[2] < 1.7); }
// Bonded at both ends and at every fifth post
assert.equal(of(run({ L: 30 }), q => q.earthTail).length, 3); assert.equal(of(run({ L: 60 }), q => q.earthTail).length, 5);

/* A gate in it: the fence stops at the gate's posts, nothing of it is left across the opening, and its length goes down */
for (const P of KINDS) for (const top of ['out', 'coil']) {
  const o = run({ ...P, L: 40, top }, { gaps: [[-3, 3]] }); near(o.len, 34);
  for (const q of of(o, q => q.k !== 'bolts' && q.k !== 'tube')) { const b = box([q]); assert.ok(b.hi[0] < -2.7 || b.lo[0] > 2.7, `${P.fill}: ${q.k} ${q.m} in the gate`); }
  assert.ok(!posts(o).some(x => Math.abs(Math.abs(x) - 3) < 0.05), "the gate's posts are the gate's");
}
// Ends: a corner another piece owns has no second post, and a straight joint is one line post
assert.equal(posts(run({ L: 12 }, { ends: [{ kind: 'corner', own: false, mit: 0 }, { kind: 'dead', own: true, mit: 0 }] })).length, posts(run({ L: 12 })).length - 1);

// Nothing hangs in the air, short or tall, whatever fills it and stands on it
for (const P of KINDS) for (const Q of [{}, { H: 1.2, L: 2 }, { H: 5, L: 9, top: 'y' }, { top: 'coil', plinth: 'no' }]) assert.deepEqual(loose(of(run({ L: 12, ...P, ...Q }), q => !q.earthTail)), [], JSON.stringify({ ...P, ...Q }));
