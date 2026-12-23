/* What the parameter tests of the components share (parts.mjs runs them): build a piece, measure
   it, and compare it under two values of a parameter. No server or browser. */
import assert from 'node:assert/strict';
import { DEFS, resolveParams } from '../../builder/js/library.js';
import { CLASSES, classOf } from '../../builder/js/classes.js';
export { assert, DEFS, CLASSES, classOf };

// One piece in its own frame: { prims, term, P, ... }; ph the phases' offsets, for one pole on its own
export function make(type, params = {}, kv = 132, o = {}) {
  const d = DEFS[type], c = d.kind === 'bay' ? Object.assign({}, classOf(kv)) : Object.assign({}, classOf(132)), P = resolveParams(d, params, c);
  const ctx = d.kind === 'bay' ? { c, ph: o.ph || [-c.p, 0, c.p], W: c.W, live: [], link: o.link || null } : { c };
  return { ...d.build(P, ctx), P, c, live: ctx.live };
}
// What shows in 3D
export const solid = part => part.prims.filter(q => !q.only2d && !q.planOnly);
// The points that bound a primitive (an axial one by the square round each end)
export function points(q) {
  const at = (p, r) => [[r, r, r], [-r, -r, -r]].map(d => p.map((v, i) => v + d[i]));
  if (q.k === 'box') { const c = Math.cos(q.yaw || 0), s = Math.sin(q.yaw || 0), [x, y, z] = q.s.map(v => v / 2); return [-1, 1].flatMap(a => [-1, 1].flatMap(b => [-1, 1].map(e => [q.c[0] + a * x * c - b * y * s, q.c[1] + a * x * s + b * y * c, q.c[2] + e * z]))); }
  const end = (r, L = q.len) => q.p.map((v, i) => v + q.a[i] * L), rad = r => [0, 1, 2].map(i => r * Math.sqrt(Math.max(0, 1 - q.a[i] ** 2)));
  const disc = (p, r) => { const d = rad(r); return [p.map((v, i) => v + d[i]), p.map((v, i) => v - d[i])]; };
  if (q.k === 'cyl' || q.k === 'ins') return [...disc(q.p, q.r), ...disc(end(), q.r2 == null ? q.r : q.r2)];
  if (q.k === 'rev') return q.prof.flatMap(([z, r]) => disc(end(0, z), r));
  if (q.k === 'ext') { const v = [q.a[1] * q.u[2] - q.a[2] * q.u[1], q.a[2] * q.u[0] - q.a[0] * q.u[2], q.a[0] * q.u[1] - q.a[1] * q.u[0]], k = q.s2 || [1, 1]; return q.pg.flatMap(([x, y]) => [q.p.map((c, i) => c + q.u[i] * x + v[i] * y), q.p.map((c, i) => c + q.u[i] * x * k[0] + v[i] * y * k[1] + q.a[i] * q.len)]); }
  if (q.k === 'tube' || q.k === 'bolts') return q.pts.flatMap(p => at(p, q.r));
  if (q.k === 'sph') return at(q.c, q.r);
  if (q.k === 'ring') return at(q.c, q.R + q.r);
  if (q.k === 'rotor') return at(q.c, q.r);
  if (q.k === 'lat') return [q.p, q.q];
  if (q.k === 'slab') return q.pg.flatMap(v => [[...v, q.z0], [...v, q.z0 + q.h]]);
  return [];
}
// The box round some primitives: { lo, hi, size }
export function box(prims) {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const q of prims) for (const p of points(q)) for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], p[i]); hi[i] = Math.max(hi[i], p[i]); }
  return { lo, hi, size: hi.map((v, i) => v - lo[i]) };
}
export const near = (a, b, tol = 1e-6, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg || ''} ${a} is not ${b}`);
// What hangs in the air: the pieces that do not reach the ground through others they touch (by their bounds, to 4 mm)
export function loose(all) {
  const it = all.flatMap((q, id) => (q.k === 'tube' ? q.pts.slice(1).map((p, i) => ({ ...q, pts: [q.pts[i], p] })) : q.k === 'bolts' ? q.pts.map(p => ({ ...q, pts: [p] })) : [q]).map((s, i) => ({ id: q.k === 'bolts' ? id + ':' + i : id, q, b: box([s]) }))).sort((a, b) => a.b.lo[0] - b.b.lo[0]);
  const up = it.map((_, i) => i), top = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }, seen = new Map();
  it.forEach((A, m) => {
    if (seen.has(A.id)) up[top(m)] = top(seen.get(A.id)); else seen.set(A.id, m);
    for (let n = m + 1; n < it.length && it[n].b.lo[0] <= A.b.hi[0] + 0.004; n++) if ([1, 2].every(c => A.b.lo[c] <= it[n].b.hi[c] + 0.004 && it[n].b.lo[c] <= A.b.hi[c] + 0.004)) up[top(m)] = top(n);
  });
  const down = new Set(it.map((A, i) => (A.b.lo[2] <= 0.05 ? top(i) : -1)));
  return it.filter((A, i) => !down.has(top(i))).map(A => A.q.k + ' ' + A.q.m);
}
