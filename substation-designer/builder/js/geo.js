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
}

export function sheds(h) { return Math.max(3, Math.round(h / 0.11)); }
export function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
export function add(a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }
export function len(d) { return Math.hypot(d[0], d[1], d[2]); }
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

/* A slack conductor under its own weight, leg by leg along a route of points. Each leg with a
   horizontal reach h hangs in a parabola (a short catenary) whose sag at mid span is
   h² / 8c, c being the conductor's tension over its weight per metre, capped at rmax x h and
   at dmax. A near vertical leg barely sags and stays straight, as a dropper does; an inclined
   one may dip below its lower end, as a real jumper does. No point comes below zMin (the
   least height of live parts), unless an end already sits there. */
export function hang(pts, o = {}) {
  const c = o.c || 8, rmax = o.rmax == null ? 0.08 : o.rmax, dmax = o.dmax == null ? 0.9 : o.dmax;
  const zMin = o.zMin == null ? -Infinity : o.zMin, n = o.n || 8;
  const out = [pts[0]];
  for (let i = 0; i < pts.length - 1; i++) {
    const p = pts[i], q = pts[i + 1], h = Math.hypot(q[0] - p[0], q[1] - p[1]);
    let d = Math.min(h * h / (8 * c), h * rmax, dmax);
    if (h < 1 || d < 0.02) { out.push(q); continue; }
    // The low point of z(t) = p + (q - p) t - 4 d t (1 - t), kept at or over zMin
    const floor = Math.min(zMin, p[2], q[2]);
    const low = dd => {
      const t = Math.min(1, Math.max(0, 0.5 - (q[2] - p[2]) / (8 * dd)));
      return p[2] + (q[2] - p[2]) * t - 4 * dd * t * (1 - t);
    };
    if (low(d) < floor) { let a = 0, b = d; for (let k = 0; k < 24; k++) { const m = (a + b) / 2; if (low(m) < floor) b = m; else a = m; } d = a; }
    if (d < 0.02) { out.push(q); continue; }
    const m = Math.max(n, Math.min(16, Math.round(h / 0.6)));
    for (let j = 1; j <= m; j++) {
      const t = j / m, pt = lerp(p, q, t);
      pt[2] -= 4 * d * t * (1 - t);
      out.push(pt);
    }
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
    if (q.c) n.c = P(q.c);
    if (q.p && q.k !== 'lat') n.p = P(q.p);
    if (q.a) n.a = A(q.a);
    if (q.k === 'box') n.yaw = (q.yaw || 0) + yaw;
    if (q.k === 'lat') { n.p = P(q.p); n.q = P(q.q); n.yaw = (q.yaw || 0) + yaw; }
    if (q.k === 'tube') n.pts = q.pts.map(P);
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
