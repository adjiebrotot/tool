/* The barrier fence: what each parameter does, in figures, and that it holds together. */
import { make, solid, box, near, assert } from './lib.mjs';
import { fenceSteel, FILL } from '../../builder/js/parts/barrier.js';
import { minHeight } from '../../builder/js/fencing.js';
import { walkGrid, canStand, floorAt } from '../../builder/js/walk.js';

const mk = (P = {}) => make('barrier', P), of = (o, f) => solid(o).filter(f), base = mk();
const tails = o => of(o, q => q.earthTail), signs = (o, pic) => of(o, q => q.pic === pic), brass = o => of(o, q => q.m === 'brass' && q.s[2] > 0.08).length;
// The upright posts: [x, y, half width], from the ground and as tall as the fence within 50 mm
const posts = o => o.prims.filter(q => !q.only2d && (q.m === 'galv') && box([q]).lo[2] < 0.001 && box([q]).hi[2] > o.P.H - 0.05).map(q => { const b = box([q]); return [(b.lo[0] + b.hi[0]) / 2, (b.lo[1] + b.hi[1]) / 2, b.size[0] / 2]; });
const KINDS = [{}, { mesh: 'weld' }, { mesh: 'fine' }, { kind: 'solid' }, { kind: 'rail' }];

/* H and the filling set the steel. A 1.8 m chain link fence takes Main Roads WA's DN32 line posts and
   DN50 end posts, a 60 mm square post carries a welded panel of that height, a full sheet asks for more */
assert.deepEqual([fenceSteel('mesh', 'chain', 1.8).line[0], fenceSteel('mesh', 'chain', 1.8).end[0]], [42.4, 60.3]);
assert.equal(fenceSteel('mesh', 'weld', 1.8).line[0], 60); assert.equal(fenceSteel('mesh', 'fine', 1.8).line[0], 60); assert.ok(fenceSteel('solid', '', 1.8).line[0] > 60);
for (const [kind, mesh] of [['mesh', 'chain'], ['mesh', 'weld'], ['mesh', 'fine'], ['solid', '']]) for (let H = 1, was = 0; H <= 6; H += 0.25) {
  const S = fenceSteel(kind, mesh, H), [d, t] = S.line, Z = S.round ? Math.PI * (d ** 4 - (d - 2 * t) ** 4) / (32 * d) : (d ** 4 - (d - 2 * t) ** 4) / (6 * d);
  assert.ok(Z >= S.z && d >= was, `${kind} ${mesh} ${H} m: ${d} x ${t}`); was = d;
}
// mesh: no 50 mm ball passes the first two and no 12.5 mm one the third (IP1XB, IP2X)
for (const f of ['chain', 'weld', 'fine']) assert.ok(FILL[f].open < (FILL[f].ip === 'IP2X' ? 12.5 : 50), f);
assert.equal(FILL.fine.ip, 'IP2X');
// Over 1.83 m a chain link end post is braced; line wires stay under 1 m apart
{ const rod = o => of(o, q => q.k === 'tube' && q.r === 0.005).length, wires = o => of(o, q => q.k === 'tube' && q.r === 0.0025 && Math.abs(q.pts[0][1] - 3) < 0.1).length;
  assert.equal(rod(base), 0); assert.ok(rod(mk({ H: 2.4 })) >= 8); assert.ok(wires(mk({ H: 6 })) > wires(mk({ H: 2.4 })) && wires(mk({ H: 2.4 })) > wires(base)); }
// A taller welded panel has more folds, a taller gate a third hinge
{ const folds = H => new Set(of(mk({ mesh: 'weld', H }), q => q.k === 'ext' && q.m === 'weld').map(q => q.p[2].toFixed(3))).size, eyes = H => of(mk({ H }), q => q.k === 'cyl' && q.r === 0.011 && q.a[2] === 1).length;
  assert.deepEqual([folds(1.2), folds(1.8), folds(2.4)], [2, 3, 4]); assert.deepEqual([eyes(1.8), eyes(3)], [2, 3]); }

// L and W: posts at most 2.5 m apart along every side, a plate at most every third panel, a corner every time
for (const P of KINDS) for (const [L, W] of [[1, 1], [8, 6], [23.4, 6], [40, 31]]) {
  const o = mk({ ...P, L, W }), at = posts(o), side = at.filter(p => Math.abs(p[1] - W / 2) < 0.08).map(p => p[0]).sort((a, b) => a - b);
  near(side[0], -L / 2, 0.08); near(side.at(-1), L / 2, 0.08); side.slice(1).forEach((x, i) => assert.ok(x - side[i] < 2.5 + 0.08, 'bay ' + (x - side[i])));
  const x = signs(o, 'hv').filter(q => q.c[1] > W / 2 - 0.01).map(q => q.c[0]).sort((a, b) => a - b); assert.ok(x.length && x[0] + L / 2 <= 6.3 && x.slice(1).every((v, i) => v - x[i] < 7.6), 'plates');
}
// kind: its height meets the clause it answers to; a sheet leaves nothing open; a rail is two rails
for (const kind of ['mesh', 'solid', 'rail']) assert.ok(mk({ kind }).P.H >= minHeight(kind));
assert.equal(of(mk({ kind: 'solid' }), q => ['chain', 'weld', 'weldf'].includes(q.m)).length, 0);
// Mesh and sheet stop 30 mm over the kerb, 50 mm at most
for (const P of KINDS.slice(0, 4)) { const o = mk(P), low = box(of(o, q => ['chain', 'weld', 'weldf', 'paint'].includes(q.m))).lo[2], kerb = box(of(o, q => q.m === 'conc')).hi[2]; near(low - kerb, 0.03, 1e-6, 'gap'); }

/* gate: 1 m from post to post in the side chosen, its leaf clear of both, a lock on it, a plate to keep
   out and a bond over the hinges; none has a panel on lugs instead */
for (const P of KINDS.slice(0, 4)) for (const [gate, i, v] of [['s', 1, -3], ['n', 1, 3], ['w', 0, -4], ['e', 0, 4]]) {
  const o = mk({ ...P, gate }), f = of(o, q => q.k === 'tube' && q.m === 'gate' && q.pts.length === 5)[0], b = box([f]), j = 1 - i;
  near((b.lo[i] + b.hi[i]) / 2, v, 1e-6, 'the leaf in its side');
  const g = posts(o).filter(p => Math.abs(p[i] - v) < 0.08 && Math.abs(p[j]) < 0.6).sort((a, c) => a[j] - c[j]);
  assert.equal(g.length, 2); near(g[1][j] - g[0][j], 1, 1e-6); assert.ok(b.lo[j] > g[0][j] + g[0][2] && b.hi[j] < g[1][j] - g[1][2], 'clear of the posts');
  assert.equal(brass(o), 1, 'the interlock'); assert.equal(signs(o, 'keepout').length, 1);
}
assert.equal(brass(mk({ gate: 'none' })), 0); assert.equal(signs(mk({ gate: 'none' }), 'keepout').length, 1);

// Bonded at the four corners and both gate posts, and at every sixth post of a long side
assert.equal(tails(base).length, 6); assert.equal(tails(mk({ L: 45 })).length, 6 + 2 + 2);
for (const q of tails(base)) near(q.pts.at(-1)[2], -0.6);

/* iso: one glass-fibre panel opposite the gate. The steel of the fence is then one piece with two ends, not a
   ring, and one tail is left. Pieces that touch (their bounds, to 4 mm) are one. */
const grown = q => (q.k === 'tube' ? q.pts.slice(1).map((p, i) => ({ ...q, pts: [q.pts[i], p] })) : q.k === 'bolts' ? q.pts.map(p => ({ ...q, pts: [p] })) : [q]);
function groups(all) {
  const it = all.flatMap((q, id) => grown(q).map((s, i) => ({ id: q.k === 'bolts' ? id + ':' + i : id, q, b: box([s]) }))).sort((a, b) => a.b.lo[0] - b.b.lo[0]);
  const up = it.map((_, i) => i), top = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }, seen = new Map();
  it.forEach((s, i) => { if (seen.has(s.id)) up[top(i)] = top(seen.get(s.id)); else seen.set(s.id, i); });
  for (let i = 0; i < it.length; i++) for (let j = i + 1; j < it.length && it[j].b.lo[0] <= it[i].b.hi[0] + 0.004; j++) if ([1, 2].every(k => it[j].b.lo[k] <= it[i].b.hi[k] + 0.004 && it[i].b.lo[k] <= it[j].b.hi[k] + 0.004)) up[top(j)] = top(i);
  return it.map((s, i) => ({ q: s.q, b: s.b, g: top(i) }));
}
for (const P of KINDS) for (const gate of ['s', 'e', 'none']) {
  const o = mk({ ...P, gate, iso: 'yes' }), [i, v] = { s: [1, 3], e: [0, -4], none: [1, 3] }[gate], grp = of(o, q => q.m === 'poly');
  assert.ok(grp.length && grp.every(q => Math.abs(box([q]).lo[i] - v) < 0.2), 'in the side opposite the gate'); assert.equal(tails(o).length, 1);
  // Cut the steel at the middle of the glass fibre: nothing metal crosses it
  const c = box(grp), j = 1 - i, m = (c.lo[j] + c.hi[j]) / 2;
  for (const q of of(o, q => !['poly', 'conc', 'sign'].includes(q.m) && !q.pic && q.k !== 'bolts')) for (const s of grown(q)) { const b = box([s]); assert.ok(!(Math.abs(b.lo[i] - v) < 0.2 && Math.abs(b.hi[i] - v) < 0.2 && b.lo[j] < m && b.hi[j] > m), 'steel across the panel'); }
}
// Nothing hangs in the air: every piece reaches the ground through pieces that touch
for (const P of [...KINDS, ...KINDS.map(p => ({ ...p, gate: 'none', iso: 'yes', H: p.kind === 'rail' ? 1.4 : 2.4 })), { H: 1, L: 1, W: 1 }, { H: 6 }, { H: 6, kind: 'solid' }]) {
  const it = groups(of(mk(P), q => !q.earthTail)), ground = new Set(it.filter(s => s.b.lo[2] < 0.031).map(s => s.g)), bad = it.filter(s => !ground.has(s.g));
  assert.equal(bad.length, 0, JSON.stringify(P) + ' floats: ' + JSON.stringify(bad.slice(0, 2).map(s => [s.q.k, s.q.m, s.b.lo.map(v => +v.toFixed(3))])));
}

// The walk stops at every barrier and at its shut gate: from the yard outside nobody gets in
for (const P of [...KINDS, { H: 6 }, { H: 6, mesh: 'weld' }, { iso: 'yes' }, { gate: 'none' }]) {
  const o = mk(P), prims = o.prims.map(q => ({ ...q, ...(q.c ? { c: [q.c[0] + 8, q.c[1] + 7, q.c[2]] } : {}), ...(q.p ? { p: [q.p[0] + 8, q.p[1] + 7, q.p[2]] } : {}), ...(q.pts ? { pts: q.pts.map(p => [p[0] + 8, p[1] + 7, p[2]]) } : {}) }));
  const G = walkGrid({ site: { W: 16, D: 14 }, prims, els: {}, items: {} }), S = 0.25, seen = new Set(['4,4']), todo = [[4, 4, 0]];
  while (todo.length) { const [i, j, f] = todo.pop(); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const k = i + a, l = j + b, key = k + ',' + l; if (k < 2 || l < 2 || k > 62 || l > 54 || seen.has(key)) continue; if (canStand(G, k * S, l * S, f)) { seen.add(key); todo.push([k, l, floorAt(G, k * S, l * S)]); } } }
  assert.ok(seen.size > 500 && !seen.has('32,28'), JSON.stringify(P) + ' the walk');
}
