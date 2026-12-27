/* The mesh: triangles that follow every layer of every cable, duct and trench, small at the metal and
   growing into the soil. Round things are stacks of concentric rings of nodes; the space between them
   is filled from a quadtree and joined by a constrained Delaunay triangulation.

   Lengths in metres, y up, ground (or seabed) at y = 0.

   A stack: { s: samples [[px,py,nx,ny]...], r: [outer .. inner offsets], reg: [region inside each],
              m: [sublayers of each], inner: 'solid' | 'free', kids: [stacks], round: true | false }
   Ring j is the set of points p + n * r[j]. For a round thing p is its centre; for a sector-shaped
   core p runs along a skeleton, so every layer is a true offset of the one inside it. */

import { Delaunator, Constrainautor } from './vendor/cdt.js';

const TAU = 2 * Math.PI;

export function circle(x, y, N, phase = 0.5) {
  const s = [];
  for (let i = 0; i < N; i++) { const t = TAU * (i + phase) / N; s.push([x, y, Math.cos(t), Math.sin(t)]); }
  return s;
}
/* The same area as the circle, on a polygon of N sides. */
export const areaFix = N => Math.sqrt((TAU / N) / Math.sin(TAU / N));
/* The same for a circle that a level line cuts h above its centre, the radius being r: a sample falls on
   each of the two cuts (s.cut holds their places in the list), with even steps over the arc above and
   even steps over the arc below. s.fix is the factor for its area. */
export function cutCircle(x, y, N, h, r) {
  const t = Math.acos(Math.max(-1, Math.min(1, h / r))), n = Math.max(2, Math.min(N - 2, Math.round(N * t / Math.PI))), s = [], a = 2 * t / n, b = (TAU - 2 * t) / (N - n);
  for (let i = 0; i < N; i++) { const u = Math.PI / 2 - t + (i <= n ? i * a : n * a + (i - n) * b); s.push([x, y, Math.cos(u), Math.sin(u)]); }
  s.cut = [0, n]; s.step = Math.max(a, b); s.fix = Math.sqrt(TAU / (n * Math.sin(a) + (N - n) * Math.sin(b))); return s;
}

const ringOf = (k, j) => k.s.map(([px, py, nx, ny]) => [px + nx * k.r[j], py + ny * k.r[j]]);
const area2 = P => { let a = 0; for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length]; a += p[0] * q[1] - p[1] * q[0]; } return Math.abs(a); };
export const polyArea = P => area2(P) / 2;
export function inPoly(P, x, y) {
  let c = false;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
    const [xi, yi] = P[i], [xj, yj] = P[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c;
  }
  return c;
}
const segDist = (x, y, a, b, c, d) => {
  const ux = c - a, uy = d - b, L = ux * ux + uy * uy, t = L ? Math.max(0, Math.min(1, ((x - a) * ux + (y - b) * uy) / L)) : 0;
  return Math.hypot(x - a - t * ux, y - b - t * uy);
};

/* Split a set of segments where they cross, touch or overlap, so that no two share more than an end. */
function planar(segs, tol) {
  const V = [], id = (x, y) => { for (let i = 0; i < V.length; i++) if (Math.abs(V[i][0] - x) < tol && Math.abs(V[i][1] - y) < tol) return i; V.push([x, y]); return V.length - 1; };
  const S = segs.map(([a, b, c, d]) => [id(a, b), id(c, d)]).filter(([p, q]) => p !== q);
  for (let i = 0; i < S.length; i++) for (let j = i + 1; j < S.length; j++) {
    const [a, b] = [V[S[i][0]], V[S[i][1]]], [c, d] = [V[S[j][0]], V[S[j][1]]];
    const rx = b[0] - a[0], ry = b[1] - a[1], sx = d[0] - c[0], sy = d[1] - c[1], den = rx * sy - ry * sx;
    if (Math.abs(den) < 1e-14) continue;
    const t = ((c[0] - a[0]) * sy - (c[1] - a[1]) * sx) / den, u = ((c[0] - a[0]) * ry - (c[1] - a[1]) * rx) / den;
    if (t > -1e-9 && t < 1 + 1e-9 && u > -1e-9 && u < 1 + 1e-9) id(a[0] + t * rx, a[1] + t * ry);
  }
  const out = new Map();
  for (const [p, q] of S) {
    const a = V[p], b = V[q], L = Math.hypot(b[0] - a[0], b[1] - a[1]), on = [];
    V.forEach((v, i) => { const t = ((v[0] - a[0]) * (b[0] - a[0]) + (v[1] - a[1]) * (b[1] - a[1])) / (L * L); if (t > -1e-9 && t < 1 + 1e-9 && segDist(v[0], v[1], a[0], a[1], b[0], b[1]) < tol) on.push([t, i]); });
    on.sort((x, y) => x[0] - y[0]);
    for (let i = 1; i < on.length; i++) { const u = on[i - 1][1], v = on[i][1]; if (u !== v) out.set(Math.min(u, v) + ',' + Math.max(u, v), [V[u], V[v]]); }
  }
  return [...out.values()];
}

/* G: { cx, cy, R, stacks, polys: [{pts, reg, h}], segs: [[x1,y1,x2,y2]], strips: [{x,y,w,t,a,reg,m}],
        bg(x,y) -> region }.  o: { g: growth, hmax }.  Returns { p, t, r }: points, triangles, regions. */
export function makeMesh(G, o = {}) {
  const g = o.g || 0.22, P = [], C = [], R = G.R, hmax = o.hmax || R / 7, key = new Map(), kk = (x, y) => Math.round(x * 1e6) + ',' + Math.round(y * 1e6), cuts = [];
  const add = (x, y) => { P.push(x, y); return P.length / 2 - 1; };
  const chain = (ids, closed) => { for (let i = 1; i < ids.length; i++) C.push([ids[i - 1], ids[i]]); if (closed) C.push([ids[ids.length - 1], ids[0]]); };

  // the size wanted at a point, from the things around it
  const pitch = (k, j) => { const a = ringOf(k, j); let L = 0; for (let i = 0; i < a.length; i++) L += Math.hypot(a[i][0] - a[(i + 1) % a.length][0], a[i][1] - a[(i + 1) % a.length][1]); return L / a.length; };
  const source = (k, j, inside) => {
    const h = pitch(k, j);
    if (k.round) { const [x, y] = k.s[0], r = k.r[j]; return { h, d: (a, b) => { const q = Math.hypot(a - x, b - y); return inside ? r - q : q - r; } }; }
    const ring = ringOf(k, j);
    return { h, d: (a, b) => { let m = Infinity; for (let i = 0; i < ring.length; i++) { const u = ring[i], v = ring[(i + 1) % ring.length]; m = Math.min(m, segDist(a, b, u[0], u[1], v[0], v[1])); } return inPoly(ring, a, b) !== !!inside ? -m : m; } };
  };
  const free0 = [];   // the nodes of free regions, which smoothing may move
  const fill = (src, segs, cx, cy, half, cap, ok) => {
    const size = (x, y) => { let h = cap; for (const s of src) h = Math.min(h, s.h + g * Math.max(0, s.d(x, y))); return h; };
    const hmin = src.reduce((m, s) => Math.min(m, s.h), cap);
    const near = (x, y) => { let m = Infinity; for (const s of src) m = Math.min(m, Math.abs(s.d(x, y))); return m; };
    const rec = (x, y, s) => {
      const h = size(x, y);
      if (s > h * 1.15 || (s > hmin * 2 && near(x, y) < s * 0.71)) { const q = s / 2; for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) rec(x + a * q / 2, y + b * q / 2, q); return; }
      for (const z of src) if (z.d(x, y) < 0.55 * Math.min(h, z.h * 1.6 + g * Math.abs(z.d(x, y)))) return;
      for (const z of segs) if (segDist(x, y, z[0], z[1], z[2], z[3]) < 0.5 * h) return;
      if (ok(x, y, h)) free0.push(add(x, y));
    };
    const n = 4, s = 2 * half / n;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) rec(cx - half + (i + 0.5) * s, cy - half + (j + 0.5) * s, s);
    return size;
  };

  // stacks, with whatever they contain
  const lay = k => {
    const n = k.s.length;
    for (let j = 0; j < k.r.length; j++) {
      const ids = ringOf(k, j).map(q => add(q[0], q[1])); chain(ids, true);
      if (!j && k.s.cut) { const [b, a] = k.s.cut.map(i => { const v = ids[i], q = [P[2 * v], P[2 * v + 1]]; key.set(kk(...q), v); return q; }); cuts.push([a, b]); }
      if (j < k.r.length - 1) { const m = k.m && k.m[j] || 1; for (let q = 1; q < m; q++) { const u = q / m, r = k.r[j] + (k.r[j + 1] - k.r[j]) * u; for (const [px, py, nx, ny] of k.s) add(px + nx * r, py + ny * r); } }
    }
    const last = k.r.length - 1;
    if (k.inner === 'solid') {
      const ring = ringOf(k, last), c = ring.reduce((a, q) => [a[0] + q[0] / n, a[1] + q[1] / n], [0, 0]);
      for (const [q, step] of n >= 32 ? [[0.92, 1], [0.8, 1], [0.64, 2], [0.45, 2], [0.24, 4]] : [[0.85, 1], [0.6, 2], [0.3, 4]]) for (let i = 0; i < n; i += step) add(c[0] + (ring[i][0] - c[0]) * q, c[1] + (ring[i][1] - c[1]) * q);
      add(c[0], c[1]);
    } else if (k.inner === 'free') {
      for (const q of k.kids || []) lay(q);
      const src = [source(k, last, true), ...(k.kids || []).map(q => source(q, 0))], ring = ringOf(k, last);
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (const [x, y] of ring) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
      const half = Math.max(x1 - x0, y1 - y0) / 2;
      fill(src, [], (x0 + x1) / 2, (y0 + y1) / 2, half, half / 2, () => true);
    }
  };
  for (const k of G.stacks) lay(k);

  // straight edges: trenches, layers of soil, the ground, plates
  const src = G.stacks.map(k => source(k, 0)), pseg = [];
  for (const q of G.polys || []) { const n = q.pts.length; let s = Infinity; for (let i = 0; i < n; i++) { const a = q.pts[i], b = q.pts[(i + 1) % n], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L > 1e-9) s = Math.min(s, L); pseg.push([a[0], a[1], b[0], b[1]]); } for (let i = 0; i < n; i++) { const a = q.pts[i], b = q.pts[(i + 1) % n]; src.push({ h: q.h || s / 4, d: (x, y) => segDist(x, y, a[0], a[1], b[0], b[1]) }); } }
  const node = (x, y) => { const k = kk(x, y); let i = key.get(k); if (i === undefined) key.set(k, i = add(x, y)); return i; };
  let lines = [...pseg, ...(G.segs || [])];
  // the seabed stops at what lies half in it, on the two nodes made for that
  for (const [a, b] of cuts) lines = lines.flatMap(q => Math.abs(q[1] - a[1]) < 1e-9 && Math.abs(q[3] - a[1]) < 1e-9 && q[0] < a[0] && q[2] > b[0] ? [[q[0], q[1], ...a], [...b, q[2], q[3]]] : [q]);
  for (const s of G.strips || []) {
    const c = Math.cos(s.a || 0), t = Math.sin(s.a || 0), n = Math.max(6, Math.round(s.w / s.h)), at = (u, v) => [s.x + c * u - t * v, s.y + t * u + c * v], rows = [], W = s.w / 2, V = s.t / 2;
    const us = Array.from({ length: n + 1 }, (_, i) => -W + s.w * i / n), vs = Array.from({ length: s.m + 1 }, (_, j) => -V * Math.cos(Math.PI * j / s.m)), pin = (l, v) => { let b = 0; l.forEach((q, i) => { if (Math.abs(q - v) < Math.abs(l[b] - v)) b = i; }); if (Math.abs(l[b] - v) < 1e-7) return l[b]; if (b > 0 && b < l.length - 1 && !l.held?.has(l[b])) l[b] = v; else l.push(v); (l.held ||= new Set()).add(v); l.sort((p, q) => p - q); return v; };
    // a line that runs into the plate stops at its face, where the plate gets a node
    lines = lines.flatMap(q => {
      const lo = (x, y) => [c * (x - s.x) + t * (y - s.y), -t * (x - s.x) + c * (y - s.y)], a = lo(q[0], q[1]), b = lo(q[2], q[3]), d = [b[0] - a[0], b[1] - a[1]]; let t0 = 0, t1 = 1;
      for (const [p, v] of [[-d[0], a[0] + W], [d[0], W - a[0]], [-d[1], a[1] + V], [d[1], V - a[1]]]) { if (Math.abs(p) < 1e-15) { if (v < 0) return [q]; continue; } const r = v / p; if (p < 0) t0 = Math.max(t0, r); else t1 = Math.min(t1, r); }
      if (t1 - t0 < 1e-12) return [q]; const out = [], cut = z => { let u = a[0] + d[0] * z, v = a[1] + d[1] * z; if (V - Math.abs(v) < 1e-9) { v = Math.sign(v) * V; u = pin(us, u); } else { u = Math.sign(u) * W; v = pin(vs, v); } return at(u, v); };
      if (t0 > 1e-12) out.push([q[0], q[1], ...cut(t0)]); if (t1 < 1 - 1e-12) out.push([...cut(t1), q[2], q[3]]); return out;
    });
    s.n = us.length - 1; s.k = vs.length - 1; for (const v of vs) rows.push(us.map(u => node(...at(u, v))));
    chain([...rows[0], ...rows.slice(1, -1).map(r => r[s.n]), ...[...rows[s.k]].reverse(), ...rows.slice(1, -1).reverse().map(r => r[0])], true);
    const a = at(-s.w / 2, 0), b = at(s.w / 2, 0), h = s.w / n; src.push({ h, d: (x, y) => segDist(x, y, a[0], a[1], b[0], b[1]) - s.t / 2 }); s.box = { c, t };
  }
  const sizeAt = (x, y) => { let h = hmax; for (const s of src) h = Math.min(h, s.h + g * Math.max(0, s.d(x, y))); return h; };
  const segs = planar(lines, 1e-6);
  // the outer circle, with a node wherever a line meets it
  const ang = []; for (const [a, b] of segs) for (const [x, y] of [a, b]) if (Math.abs(Math.hypot(x - G.cx, y - G.cy) - R) < 1e-6) ang.push((Math.atan2(y - G.cy, x - G.cx) + TAU) % TAU);
  const na = Math.max(32, Math.ceil(TAU * R / hmax)), marks = [...ang]; for (let i = 0; i < na; i++) { const t = TAU * i / na; if (!marks.some(q => { const d = Math.abs(q - t); return Math.min(d, TAU - d) < 0.4 * TAU / na; })) marks.push(t); }
  marks.sort((a, b) => a - b); chain(marks.map(t => node(G.cx + R * Math.cos(t), G.cy + R * Math.sin(t))), true);
  for (const [a, b] of segs) {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]), ts = [0]; let t = 0;
    while (t < L) { const h = sizeAt(a[0] + (b[0] - a[0]) * t / L, a[1] + (b[1] - a[1]) * t / L); t += Math.min(h, Math.max(h * 0.3, sizeAt(a[0] + (b[0] - a[0]) * Math.min(1, (t + h) / L), a[1] + (b[1] - a[1]) * Math.min(1, (t + h) / L)))); ts.push(t); }
    const f = L / ts[ts.length - 1]; chain(ts.map(q => q === 0 ? node(...a) : q === ts[ts.length - 1] ? node(...b) : node(a[0] + (b[0] - a[0]) * q * f / L, a[1] + (b[1] - a[1]) * q * f / L)));
  }
  const flat = segs.map(([a, b]) => [a[0], a[1], b[0], b[1]]);
  fill(src, flat, G.cx, G.cy, R, hmax, (x, y, h) => Math.hypot(x - G.cx, y - G.cy) < R - 0.5 * h);

  // join, then let the free nodes settle to the middle of their neighbours
  let D; const X = Float64Array.from(P);
  const join = () => { D = new Delaunator(X); const c = new Constrainautor(D); for (const [a, b] of C) c.constrainOne(a, b); c.delaunify(true); };
  join();
  const mv = new Uint8Array(X.length / 2); for (const i of free0) mv[i] = 1;
  for (let it = 0; it < 3; it++) {
    const sx = new Float64Array(mv.length), sy = new Float64Array(mv.length), n = new Float64Array(mv.length), T = D.triangles;
    for (let i = 0; i < T.length; i++) { const a = T[i], b = T[i % 3 === 2 ? i - 2 : i + 1]; sx[a] += X[2 * b]; sy[a] += X[2 * b + 1]; n[a]++; }
    for (let i = 0; i < mv.length; i++) if (mv[i] && n[i]) { X[2 * i] = sx[i] / n[i]; X[2 * i + 1] = sy[i] / n[i]; }
    join();
  }

  // which region each triangle is in
  const rings = new Map(), ringPts = (k, j) => { let m = rings.get(k); if (!m) rings.set(k, m = []); return m[j] || (m[j] = ringOf(k, j)); };
  const inside = (k, j, x, y) => {
    if (!k.round) return inPoly(ringPts(k, j), x, y);
    const [cx, cy, nx, ny] = k.s[0], n = k.s.length, dx = x - cx, dy = y - cy, d = Math.hypot(dx, dy), r = k.r[j];
    if (d >= r) return false; if (k.s.cut) return d <= r * Math.cos(k.s.step / 2) || inPoly(ringPts(k, j), x, y); if (d <= r * Math.cos(Math.PI / n)) return true;
    const st = TAU / n, u = Math.atan2(dy, dx) - Math.atan2(ny, nx), m = (Math.floor(u / st) + 0.5) * st;
    return d * Math.cos(u - m) < r * Math.cos(Math.PI / n);
  };
  const locate = (k, x, y) => {
    if (!inside(k, 0, x, y)) return -1;
    let j = 0; while (j + 1 < k.r.length && inside(k, j + 1, x, y)) j++;
    if (j === k.r.length - 1 && k.kids) for (const q of k.kids) { const r = locate(q, x, y); if (r >= 0) return r; }
    return k.reg[j];
  };
  const T = D.triangles, t = [], r = []; let worst = 180;
  for (let i = 0; i < T.length; i += 3) {
    const a = T[i], b = T[i + 1], c = T[i + 2], ax = X[2 * a], ay = X[2 * a + 1], bx = X[2 * b], by = X[2 * b + 1], qx = X[2 * c], qy = X[2 * c + 1];
    const ar = (bx - ax) * (qy - ay) - (qx - ax) * (by - ay); if (Math.abs(ar) < 1e-16) continue;
    if (ar > 0) t.push(a, b, c); else t.push(a, c, b);
    const x = (ax + bx + qx) / 3, y = (ay + by + qy) / 3; let z = -1;
    for (const k of G.stacks) { z = locate(k, x, y); if (z >= 0) break; }
    if (z < 0) for (const s of G.strips || []) { const u = s.box.c * (x - s.x) + s.box.t * (y - s.y), v = -s.box.t * (x - s.x) + s.box.c * (y - s.y); if (Math.abs(u) < s.w / 2 && Math.abs(v) < s.t / 2) { z = s.reg; break; } }
    if (z < 0) { for (let q = (G.polys || []).length - 1; q >= 0; q--) if (inPoly(G.polys[q].pts, x, y)) { z = G.polys[q].reg; break; } if (z < 0) { z = G.bg(x, y);
      const e = [Math.hypot(bx - qx, by - qy), Math.hypot(ax - qx, ay - qy), Math.hypot(ax - bx, ay - by)].sort((p, q) => p - q); worst = Math.min(worst, Math.asin(Math.min(1, Math.abs(ar) / (e[1] * e[2]))) * 180 / Math.PI); } }
    r.push(z);
  }
  let M = { p: X, t: Int32Array.from(t), r: Int32Array.from(r), minAngle: worst };
  for (let i = 0; i < (o.refine || 0); i++) M = refine(M);
  return M;
}

/* Each triangle cut into four. */
export function refine(M) {
  const E = new Map(), p = Array.from(M.p), t = [], r = [], n0 = p.length / 2, mid = (a, b) => { const k = a < b ? a * n0 + b : b * n0 + a; let i = E.get(k); if (i === undefined) { i = p.length / 2; E.set(k, i); p.push((p[2 * a] + p[2 * b]) / 2, (p[2 * a + 1] + p[2 * b + 1]) / 2); } return i; };
  for (let e = 0; e < M.r.length; e++) { const a = M.t[3 * e], b = M.t[3 * e + 1], c = M.t[3 * e + 2], d = mid(a, b), f = mid(b, c), g = mid(c, a); t.push(a, d, g, d, b, f, g, f, c, d, f, g); for (let i = 0; i < 4; i++) r.push(M.r[e]); }
  return { p: Float64Array.from(p), t: Int32Array.from(t), r: Int32Array.from(r), minAngle: M.minAngle };
}
