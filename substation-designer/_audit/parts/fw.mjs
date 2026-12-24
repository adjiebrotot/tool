/* The fire wall: what each parameter does in life, in figures (parts.mjs runs it), that a transformer's
   own walls keep to their strip, and that nothing on it floats or stands for a lightning mast. */
import { make, solid, box, near, assert } from './lib.mjs';
import { fireWallSizes, fireWallColumn, fireWallFrame } from '../../builder/js/parts/fire-wall.js';
import { gripFrame, planHandles } from '../../builder/js/grips.js';

const fw = (P = {}) => make('fw', P), BUILDS = ['post', 'cant', 'insitu', 'steel'];
const all = (p, k, m, f = () => true) => solid(p).filter(q => q.k === k && q.m === m && f(q));
const flat = (p, m, f = () => true) => p.prims.filter(q => q.only2d && q.m === m && f(q));
const cols = p => flat(p, 'wall', q => q.c[2] - q.s[2] / 2 < -0.5 && q.s[0] < 1);            // concrete columns and pilasters
const panels = p => all(p, 'ext', 'wall', q => Math.abs(q.a[0]) === 1);                      // horizontal panels
const pads = p => p.prims.filter(q => q.hid);
const seams = p => all(p, 'box', 'rubber', q => q.s[2] > 0.5 && q.s[1] > 0.05 && q.s[0] <= 0.02);   // movement joints
const uniq = v => [...new Set(v.map(x => +x.toFixed(4)))].sort((a, b) => a - b);

/* As it was: the default's footprint, its height, two bays of five courses, its columns and pads */
{ const p = fw(); assert.deepEqual(p.foot, { x: 5, y: 0.29 }); near(box(p.prims).hi[2], 7); assert.equal(cols(p).length, 3); assert.equal(panels(p).length, 10); near(cols(p)[0].s[1], 0.46); near(pads(p)[0].s[1], 2.09); }

/* H: whatever the build and size, topped at H and no part over it */
for (const build of BUILDS) for (const H of [1, 4, 7, 12, 20]) for (const L of [1, 5, 10, 40]) for (const T of [0.1, 0.3, 1]) {
  const p = fw({ build, H, L, T }), b = box(solid(p));
  near(b.hi[2], H, 1e-6, `${build} H ${H}`); near(p.foot.x, L / 2);
  // The drawings' outline and the 3D one are the same height and width, and the footprint covers what stands over 0.5 m
  near(box(p.prims.filter(q => !q.only3d)).hi[2], H, 1e-6);
  assert.ok(box(solid(p).filter(q => q.k !== 'tube' && q.k !== 'bolts' && box([q]).lo[2] > 0.5)).size[1] <= 2 * p.foot.y + 0.02, `${build} ${H} ${T}: wider than its footprint`);
  // Nothing floats: every piece touches another
  const bs = solid(p).map(q => box([q])), e = 0.004;
  if (L <= 10) bs.forEach((a, i) => assert.ok(bs.some((c, j) => j !== i && [0, 1, 2].every(k => a.lo[k] - e <= c.hi[k] && c.lo[k] - e <= a.hi[k])), `${build} H ${H} L ${L} T ${T}: ${solid(p)[i].k} ${solid(p)[i].m} floats`));
  // Shielding: no steel here that shield.js would take for a mast; and a wall that stops whoever walks into it
  assert.ok(!p.prims.some(q => q.k === 'box' && ['steel', 'galv'].includes(q.m) && Math.max(...q.s) >= 2));
  assert.ok(solid(p).filter(q => q.k === 'box' && q.s[2] > 0.5 && q.s[1] > 0.03).reduce((v, q) => v + q.s[0], 0) > 0.45 * L, `${build} H ${H} L ${L}: a hole to walk through`);
}
// Taller: deeper columns, wider and thicker footings, a panel deeper in its pocket (Kings Lynn: 1.05 m for 6.275 m, 0.70 m for 3.80 m)
const S = H => fireWallSizes(H, 0.3);
for (const [a, b] of [[4, 7], [7, 12]]) for (const k of ['cd', 'B', 'tf', 'emb']) assert.ok(k === 'cd' && b < 8 ? S(b)[k] >= S(a)[k] : S(b)[k] > S(a)[k], k);   // (to 7 m the panel sets the depth)
near(S(6.275).emb, 1.05, 0.1); near(S(3.8).emb, 0.7, 0.1);
near(-box(all(fw({ build: 'cant', H: 6.275 }), 'ext', 'wall')).lo[2], S(6.275).emb);

/* L and the span: equal bays no longer than the span; over 5 m each column is deeper and its pad wider */
for (const build of ['post', 'insitu']) for (const L of [6, 10, 24]) for (const panelSpan of [2, 5, 8]) {
  const x = uniq(cols(fw({ build, L, panelSpan })).map(q => q.c[0])), g = x.slice(1).map((v, i) => v - x[i]);
  assert.ok(Math.max(...g) <= panelSpan + 1e-6 && Math.max(...g) - Math.min(...g) < 1e-3, `${build} ${L} ${panelSpan}: ${g}`);
}
{ const a = fw({ L: 16.4, panelSpan: 5 }), b = fw({ L: 16.4, panelSpan: 8 }); near(cols(a)[0].s[1], 0.46); assert.ok(cols(b)[0].s[1] > 0.5 && pads(b)[0].s[1] > pads(a)[0].s[1]); }
// Panels: no course over 1.5 m or so, no panel much over 5.5 t unless it is at the least height, 0.6 m
for (const T of [0.1, 0.2, 0.3, 0.6]) for (const panelSpan of [3, 5, 8]) {
  const p = fw({ L: 24, T, panelSpan }), q = box([panels(p)[0]]);
  assert.ok(q.size[2] < 1.7 && (2.5 * q.size[0] * q.size[1] * q.size[2] < 6.3 || q.size[2] < 0.65), `T ${T}, bay ${panelSpan}: ${q.size}`);
}
// Vertical panels are kept to 3 m; movement joints about every 10 m, none in a short wall
assert.ok(box([all(fw({ build: 'cant', panelSpan: 8 }), 'ext', 'wall')[0]]).size[0] <= 3.05);
assert.equal(seams(fw({ build: 'insitu' })).length, 0);
for (const panelSpan of [2, 4, 8]) { const j = [-20, ...uniq(seams(fw({ build: 'insitu', L: 40, panelSpan })).map(q => q.c[0])), 20], g = j.slice(1).map((v, i) => v - j[i]); assert.ok(Math.max(...g) <= 10.5 && j.length <= 8, `movement joints ${g}`); }

/* T: the panels' thickness, a column with 80 mm outside the groove each side, and the panels' ends in the grooves */
for (const T of [0.1, 0.3, 0.6, 1]) {
  const p = fw({ T, H: 5 }), c = cols(p), q = panels(p).map(v => box([v]));
  near(q[0].size[1], T, 1e-9); assert.ok(c[0].s[1] >= T + 0.16 - 1e-9);
  for (const v of q) { const l = c.filter(k => k.c[0] < v.lo[0]).pop(), r = c.find(k => k.c[0] > v.hi[0]); near(l.c[0] + l.s[0] / 2 - v.lo[0], 0.05, 1e-6); near(v.hi[0] - (r.c[0] - r.s[0] / 2), 0.05, 1e-6); }
  near(box(all(fw({ T, build: 'cant' }), 'ext', 'wall')).size[1], T, 1e-9);
}

/* Steel: the frame's depth by height; a heavier column for a taller wall or a wider bay, the same family;
   boards' rails at most 2 m apart and studs 1.2 m; every column on its bolts and bonded to earth */
assert.deepEqual([4, 6, 8, 12, 15].map(fireWallFrame), [0.08, 0.08, 0.15, 0.15, 0.175]);
assert.deepEqual([[4, 5], [7, 5], [7, 8], [12, 5], [20, 8]].map(v => fireWallColumn(...v).h), [0.18, 0.26, 0.3, 0.45, 1]);
// (by hand: 12 m in 5 m bays is 6.5 kN/m, so I of 66 900 cm4 for H/100. HEB 400 has 57 680, HEB 450 79 890)
for (const H of [4, 7, 12]) for (const L of [4, 10, 24]) {
  const p = fw({ build: 'steel', H, L }), I = all(p, 'ext', 'rad', q => q.a[2] === 1 && q.pg.length === 12);
  const z = [0.3, ...uniq(all(p, 'box', 'tcov', q => Math.abs(q.s[2] - 0.1) < 1e-9).map(q => q.c[2])), H - 0.04], x = [-L / 2, ...uniq(all(p, 'box', 'steelw', q => q.s[0] === 0.004).map(q => q.c[0])), L / 2];
  assert.ok(z.every((v, i) => !i || v - z[i - 1] <= 2.001) && x.every((v, i) => !i || v - x[i - 1] <= 1.2001), `${H} x ${L}`);
  assert.equal(all(p, 'tube', 'cu').length, I.length); assert.equal(all(p, 'bolts', 'galv', q => q.a[2] === 1).length, I.length);
  // The boards stand in front of the columns, touching them, and the column on its plate
  const s = p.prims.find(q => q.k === 'box' && q.m === 'cab' && !q.only2d), c = box(I); near(s.c[1] + s.s[1] / 2, c.lo[1], 1e-6); assert.ok(c.lo[2] > 0.33 && c.lo[2] < 0.4);
}
// A thickness is the frame's own there: no field, no handle, no effect
const grip = P => planHandles(gripFrame({ item: { id: 'a', type: 'fw', x: 0, y: 0, rot: 0 }, P: fw(P).P, out: fw(P) })).map(h => h.k);
assert.deepEqual([{}, { build: 'steel' }].map(P => grip(P).includes('y+')), [true, false]);
assert.equal(JSON.stringify(fw({ build: 'steel', T: 0.1 }).prims), JSON.stringify(fw({ build: 'steel', T: 1 }).prims));

/* A transformer's own walls stay in the 0.5 m strip outside its bund, coping and its overhang apart */
{ const p = make('tx', { fw: 'both' }), c = p.prims.filter(q => q.only2d && q.m === 'wall' && q.s[0] < 1); assert.ok(c.length >= 6 && c.every(q => q.s[1] <= 0.5 + 1e-9)); }
