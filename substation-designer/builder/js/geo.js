/* A small builder for the primitives every component is drawn from. One list of primitives
   feeds all three views: the plan and the elevation project it (project.js), the 3D view
   meshes it (view3d.js). Coordinates are metres, z up.

   box   { c: centre, s: size [dx, dy, dz], yaw }
   cyl   { p: base centre, a: unit axis, len, r, r2 (top radius) }
   ins   { p, a, len, r (shed radius), rc (core radius), n (sheds) }    an insulator
   ring  { c, R, r }                                                    a horizontal torus
   sph   { c, r }
   lat   { p, q, w, w2, h, h2, br, pan, hz }                            a lattice member (see latMembers)
   tube  { pts, r }                                                     a conductor or a pipe
   slab  { pg: [[x, y], ...], z0, h }                                   a flat slab of any outline
                                                                        (a road surface), z0 its underside
   Every primitive carries m (material) and, once placed, o (the owner's id) and L (layer). */

export class Geo {
  constructor() { this.p = []; }
  add(o) { this.p.push(o); return o; }
  box(cx, cy, z0, dx, dy, dz, m, yaw = 0) { return this.add({ k: 'box', c: [cx, cy, z0 + dz / 2], s: [dx, dy, dz], yaw, m }); }
  cyl(x, y, z0, r, h, m, r2) { return this.add({ k: 'cyl', p: [x, y, z0], a: [0, 0, 1], len: h, r, r2: r2 == null ? r : r2, m }); }
  cylAx(p, q, r, m, r2) {
    const d = sub(q, p), L = len(d);
    if (L < 1e-6) return null;
    return this.add({ k: 'cyl', p: p.slice(), a: d.map(v => v / L), len: L, r, r2: r2 == null ? r : r2, m });
  }
  ins(x, y, z0, h, r, rc, m = 'porc') { return this.add({ k: 'ins', p: [x, y, z0], a: [0, 0, 1], len: h, r, rc, n: sheds(h), m }); }
  insAx(p, q, r, rc, m = 'porc') {
    const d = sub(q, p), L = len(d);
    if (L < 1e-6) return null;
    return this.add({ k: 'ins', p: p.slice(), a: d.map(v => v / L), len: L, r, rc, n: sheds(L), m });
  }
  ring(x, y, z, R, r, m = 'alu') { return this.add({ k: 'ring', c: [x, y, z], R, r, m }); }
  sph(x, y, z, r, m) { return this.add({ k: 'sph', c: [x, y, z], r, m }); }
  /* A lattice member from p to q: four angle chords with bracing between them. w is the width
     across one pair of faces at p, h across the other (default w); w2 and h2 the same at q, for
     a member that tapers (default: no taper). br is the bracing pattern on every face: 'z' a
     single warren of alternate diagonals (the default), 'n' single diagonals with horizontals,
     'x' cross bracing, 'k' K bracing (diagonals meeting at the middle of each horizontal). pan
     is the panel length (default: about the local width, so diagonals run near 45 degrees); hz
     adds horizontals at every panel point. o may also carry yaw, which turns a vertical member. */
  lat(p, q, w, m = 'steel', o) { return this.add(Object.assign({ k: 'lat', p: p.slice(), q: q.slice(), w, m }, o || {})); }
  tube(pts, r, m = 'cond') { return this.add({ k: 'tube', pts: pts.map(v => v.slice()), r, m }); }
  slab(pg, z0, h, m) { return this.add({ k: 'slab', pg: pg.map(v => [v[0], v[1]]), z0, h, m }); }
}

export function sheds(h) { return Math.max(3, Math.round(h / 0.11)); }
export function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
export function add(a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }
export function len(d) { return Math.hypot(d[0], d[1], d[2]); }
export function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
export function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
export function norm(a) { const L = len(a) || 1; return a.map(x => x / L); }
export function lerp(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }

// Shed and core radii a station post insulator of height h (m) has, roughly.
export function insR(h) { return { r: 0.095 + 0.028 * h, rc: 0.045 + 0.013 * h }; }

/* A flexible span from p to q that sags by ratio x its horizontal length: points on a parabola.
   Short or steep connections come back straight. */
export function span(p, q, ratio = 0.03, n = 10) {
  const dh = Math.hypot(q[0] - p[0], q[1] - p[1]);
  if (dh < 4 || ratio <= 0) return [p, q];
  const sag = dh * ratio, out = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, pt = lerp(p, q, t);
    pt[2] -= 4 * sag * t * (1 - t);
    out.push(pt);
  }
  return out;
}

/* A slack conductor under its own weight, leg by leg along a route of points. A flexible
   connection is cut a little longer than the straight line between its clamps (slack, as a
   fraction of that length) and hangs in a true catenary of that length, so an inclined or
   steep jumper or downlead bows under its chord as it does in the yard, not only a level one.
   The deepest it may hang off its chord is dmax. No point comes below zMin (the least height of
   live parts) unless an end already sits there: the slack is then let out less. A leg that is
   all but vertical (a dropper) stays straight. */
export function catenary(p, q, s, n = 12) {
  const h = Math.hypot(q[0] - p[0], q[1] - p[1]), v = q[2] - p[2], L = Math.hypot(h, v);
  if (h < 0.3 || L < 1 || s <= 0) return null;
  const S = L * (1 + s), T = Math.sqrt(S * S - v * v), r = T / h;
  // sinh(u)/u = r, for u = h / 2a
  let lo = 1e-6, hi = 1;
  while (Math.sinh(hi) / hi < r && hi < 60) hi *= 2;
  for (let k = 0; k < 60; k++) { const m = (lo + hi) / 2; if (Math.sinh(m) / m < r) lo = m; else hi = m; }
  const u = (lo + hi) / 2, a = h / (2 * u), x1 = h / 2 - a * Math.atanh(v / S);
  const z0 = a * Math.cosh(x1 / a), out = [];
  for (let j = 0; j <= n; j++) {
    const t = j / n, x = h * t, pt = lerp(p, q, t);
    pt[2] = p[2] + a * Math.cosh((x - x1) / a) - z0;
    out.push(pt);
  }
  return out;
}
export function hang(pts, o = {}) {
  const s0 = o.slack == null ? 0.015 : o.slack, dmax = o.dmax == null ? 0.9 : o.dmax;
  const zMin = o.zMin == null ? -Infinity : o.zMin, n0 = o.n || 8;
  const out = [pts[0]];
  for (let i = 0; i < pts.length - 1; i++) {
    const p = pts[i], q = pts[i + 1], h = Math.hypot(q[0] - p[0], q[1] - p[1]), L = Math.hypot(h, q[2] - p[2]);
    const n = Math.max(n0, Math.min(24, Math.round(L / 0.4)));
    const floor = Math.min(zMin, p[2], q[2]);
    // How deep a shape hangs off its chord (square to it), and its lowest point
    const fit = s => {
      const c = catenary(p, q, s, n);
      if (!c) return null;
      let dev = 0, low = Infinity;
      for (let j = 0; j <= n; j++) { const t = j / n; dev = Math.max(dev, (p[2] + (q[2] - p[2]) * t - c[j][2]) * h / L); low = Math.min(low, c[j][2]); }
      return { c, ok: dev <= dmax + 1e-9 && low >= floor - 1e-9 };
    };
    let f = fit(s0);
    if (f && !f.ok) {
      let a = 0, b = s0, best = null;
      for (let k = 0; k < 30; k++) { const m = (a + b) / 2, g = fit(m); if (g && g.ok) { a = m; best = g; } else b = m; }
      f = best;
    }
    if (!f) { out.push(q); continue; }
    out.push(...f.c.slice(1));
  }
  return out;
}

/* Place: apply a frame (origin o, yaw in radians, optional mirror of local y) to a primitive
   list, giving a new list. Every primitive is copied; the source is left alone. */
export function place(prims, o, yaw, owner, layer) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const P = v => [o[0] + v[0] * c - v[1] * s, o[1] + v[0] * s + v[1] * c, o[2] + v[2]];
  const A = v => [v[0] * c - v[1] * s, v[0] * s + v[1] * c, v[2]];
  const out = [];
  for (const q of prims) {
    const n = Object.assign({}, q);
    if (q.mv) n.mv = Object.assign({}, q.mv, q.mv.p ? { p: P(q.mv.p) } : {}, q.mv.a ? { a: A(q.mv.a) } : {}, q.mv.ax ? { ax: q.mv.ax.map(A) } : {});
    if (q.c) n.c = P(q.c);
    if (q.p && q.k !== 'lat') n.p = P(q.p);
    if (q.a) n.a = A(q.a);
    if (q.k === 'box') n.yaw = (q.yaw || 0) + yaw;
    if (q.k === 'lat') { n.p = P(q.p); n.q = P(q.q); n.yaw = (q.yaw || 0) + yaw; }
    if (q.k === 'tube') n.pts = q.pts.map(P);
    if (q.k === 'slab') { n.pg = q.pg.map(v => P([v[0], v[1], 0]).slice(0, 2)); n.z0 = q.z0 + o[2]; }
    if (owner != null && n.o == null) n.o = owner;
    if (layer != null && n.L == null) n.L = layer;
    out.push(n);
  }
  return out;
}

export function xf(o, yaw) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  return v => [o[0] + v[0] * c - v[1] * s, o[1] + v[0] * s + v[1] * c, o[2] + (v[2] || 0)];
}

/* The members of a lattice primitive (chords, bracing, end frames) are worked out in view3d.js,
   beside the 3D lattice that meshes them, so that file stays whole on its own; the drawings take
   them from here. */
export { latMembers } from './view3d.js';

/* ---- A switch's moving parts --------------------------------------------------------------
   A prim that moves when its switch operates carries mv: how it goes from the closed pose
   (f = 0) to the open one (f = 1), and at, the pose it was built in. Either a turn about the
   axis a through p by ang radians (a blade on its column or hinge), or a stretch from p by the
   factors s along the axes ax (a pantograph's scissor folding). movePrim(q, mv, from, to) gives
   the prim moved from pose from to pose to; the 3D view eases between them to animate the
   switch, and the parts build their open pose from the closed one with it. */
export function movePrim(q, mv, from, to) {
  const n = Object.assign({}, q);
  if (from === to) return n;
  let F, D;
  if (mv.k === 'rot') {
    const th = (to - from) * mv.ang, k = norm(mv.a), co = Math.cos(th), si = Math.sin(th);
    D = v => { const kv = dot(k, v), kx = cross(k, v); return [0, 1, 2].map(i => v[i] * co + kx[i] * si + k[i] * kv * (1 - co)); };
    F = v => add(mv.p, D(sub(v, mv.p)));
    // A box turns with a turn about the vertical only (its yaw); a horizontal ring keeps level the same way
    if (q.k === 'box' && Math.abs(k[2]) > 0.999) n.yaw = (q.yaw || 0) + th * Math.sign(k[2]);
  } else {
    const ax = mv.ax || [[1, 0, 0], [0, 1, 0], [0, 0, 1]], fac = i => (1 + (mv.s[i] - 1) * to) / (1 + (mv.s[i] - 1) * from);
    F = v => { const d = sub(v, mv.p); let r = mv.p.slice(); for (let i = 0; i < 3; i++) r = add(r, ax[i].map(x => x * dot(d, ax[i]) * fac(i))); return r; };
  }
  if (q.pts) n.pts = q.pts.map(F);
  if (q.c) n.c = F(q.c);
  if (q.q) n.q = F(q.q);
  if (q.p && q.a && q.len != null) {
    // A cylinder or insulator: move both its ends, so a stretched rod keeps reaching its pivots
    const e = F(add(q.p, q.a.map(x => x * q.len))), p0 = F(q.p), d = sub(e, p0), L = len(d);
    n.p = p0;
    if (L > 1e-9) { n.a = d.map(x => x / L); n.len = L; }
  } else if (q.p) n.p = F(q.p);
  return n;
}
