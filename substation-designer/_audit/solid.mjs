/* The primitives of a design as solid shapes, measured against each other: how far apart two of
   them are, how deep one stands in another, and what is joined to what. joints.mjs reads a whole
   yard with it.

   A primitive becomes convex pieces, each known by its support point in a direction (a box, a
   cone, a ball, a capsule, a prism, a hull of points). GJK gives the distance between two pieces
   (Gilbert, Johnson, Keerthi 1988), and the least overlap over the directions that can separate
   them how deep they meet: exact for boxes, a little over for round things. */

import { latMembers, latFit, insProfile, discProfile, norm, cross, dot, sub } from '../builder/js/geo.js';

const go = (p, d, k) => [p[0] + d[0] * k, p[1] + d[1] * k, p[2] + d[2] * k];
const frame = a => { const u = norm(cross(a, Math.abs(a[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1])); return [u, cross(a, u)]; };

/* ---- Convex pieces: { s(d) the support point, ax the axes to try, lo, hi } ---- */
const boxed = P => { const o = { s: P.s, ax: P.ax || [], thin: P.thin, soft: P.soft }; o.lo = [0, 1, 2].map(i => { const d = [0, 0, 0]; d[i] = -1; return P.s(d)[i]; }); o.hi = [0, 1, 2].map(i => { const d = [0, 0, 0]; d[i] = 1; return P.s(d)[i]; }); return o; };
const hull = (pts, ax) => boxed({ s: d => { let b = pts[0], m = -Infinity; for (const p of pts) { const k = p[0] * d[0] + p[1] * d[1] + p[2] * d[2]; if (k > m) { m = k; b = p; } } return b; }, ax });
const cone = (p, a, len, r, r2) => {
  const q = go(p, a, len);
  return boxed({ s: d => {
    const k = dot(d, a), e = [d[0] - a[0] * k, d[1] - a[1] * k, d[2] - a[2] * k], L = Math.hypot(e[0], e[1], e[2]);
    const at = (c, R) => (L > 1e-9 ? go(c, e, R / L) : c), x = at(p, r), y = at(q, r2);
    return dot(x, d) >= dot(y, d) ? x : y;
  }, ax: [a, ...frame(a)] });
};
const capsule = (a, b, r) => { const u = norm(sub(b, a)); return boxed({ s: d => { const L = Math.hypot(...d) || 1; return go(dot(a, d) >= dot(b, d) ? a : b, d, r / L); }, ax: [u, ...frame(u)] }); };
const ball = (c, r) => boxed({ s: d => go(c, d, r / (Math.hypot(...d) || 1)) });

// A simple outline cut into triangles (ear clipping), joined back into convex pieces where it was one already
function convexParts(pg) {
  const P = pg.filter((p, i) => { const q = pg[(i + 1) % pg.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-6; });
  if (P.length < 3) return [];
  const area = P.reduce((s, p, i) => { const q = P[(i + 1) % P.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0);
  const V = area > 0 ? P : P.slice().reverse(), turn = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  if (V.every((p, i) => turn(p, V[(i + 1) % V.length], V[(i + 2) % V.length]) >= -1e-7)) return [V];
  const L = V.slice(), out = [];
  let guard = 0;
  while (L.length > 3 && guard++ < 4000) {
    let cut = -1;
    for (let i = 0; i < L.length; i++) {
      const a = L[(i + L.length - 1) % L.length], b = L[i], c = L[(i + 1) % L.length];
      if (turn(a, b, c) <= 1e-12) continue;
      if (L.some(p => p !== a && p !== b && p !== c && turn(a, b, p) > 1e-12 && turn(b, c, p) > 1e-12 && turn(c, a, p) > 1e-12)) continue;
      cut = i; break;
    }
    if (cut < 0) break;
    out.push([L[(cut + L.length - 1) % L.length], L[cut], L[(cut + 1) % L.length]]);
    L.splice(cut, 1);
  }
  out.push(L);
  return out;
}
// A turned profile: solid cones where it is filled to the axis, else its skin in twelve sectors
function turned(p, a, prof, out) {
  const open = prof[0][1] > 1e-4 || prof.at(-1)[1] > 1e-4, back = prof.some((v, i) => i && v[0] < prof[i - 1][0] - 1e-6);
  if (!open && !back) { for (let i = 1; i < prof.length; i++) { const [z0, r0] = prof[i - 1], [z1, r1] = prof[i]; if (z1 - z0 > 1e-6) out.push(cone(go(p, a, z0), a, z1 - z0, r0, r1)); else if (i === 1) out.push(cone(go(p, a, z0), a, 1e-4, r1, r1)); } return; }
  const [u, v] = frame(a), at = ([z, r], t) => go(go(go(p, a, z), u, r * Math.cos(t)), v, r * Math.sin(t)), S = 12;
  for (let i = 1; i < prof.length; i++) { if (Math.hypot(prof[i][0] - prof[i - 1][0], prof[i][1] - prof[i - 1][1]) < 1e-6) continue; for (let j = 0; j < S; j++) { const t0 = j * 2 * Math.PI / S, t1 = (j + 1) * 2 * Math.PI / S, tm = (t0 + t1) / 2; const h = hull([t0, tm, t1].flatMap(t => [at(prof[i - 1], t), at(prof[i], t)])); h.skin = true; out.push(h); } }
}
// A conductor's path less what is inside its end fittings, as the 3D view draws it
function cut(pts, a, b) {
  const from = (P, s) => { for (let i = 1; i < P.length; i++) { const v = sub(P[i], P[i - 1]), L = Math.hypot(...v); if (L > s) return [go(P[i - 1], v, s / L), ...P.slice(i)]; s -= L; } return P; };
  return from(from(pts, a).slice().reverse(), b).reverse();
}
/* The convex pieces of a primitive as the 3D view draws it. skin marks a piece that is only a
   surface (a hollow casting, a ring of plate), which nothing can stand deep in. */
export function pieces(q) {
  const out = [];
  if (q.k === 'box') {
    const c = Math.cos(q.yaw || 0), s = Math.sin(q.yaw || 0), u = [c, s, 0], v = [-s, c, 0], [a, b, h] = q.s.map(x => x / 2);
    out.push(boxed({ s: d => { const x = dot(d, u) >= 0 ? a : -a, y = dot(d, v) >= 0 ? b : -b; return [q.c[0] + u[0] * x + v[0] * y, q.c[1] + u[1] * x + v[1] * y, q.c[2] + (d[2] >= 0 ? h : -h)]; }, ax: [u, v, [0, 0, 1]] }));
    if (q.bores) out[0].skin = true;
  } else if (q.k === 'cyl') {
    out.push(cone(q.p, q.a, q.len, q.r, q.r2 == null ? q.r : q.r2));
    if (q.bore) out[0].skin = true;
  } else if (q.k === 'ins') {
    if (q.m === 'glass' || q.disc) turned(q.p, q.a, discProfile(q), out);
    else out.push(cone(q.p, q.a, q.len, Math.min(q.r, q.rc * 1.22) * ((q.tp && q.tp[0]) || 1), Math.min(q.r, q.rc * 1.22) * ((q.tp && q.tp[1]) || 1)));
    if (out.length === 1) { const f = Math.min(0.06, q.len * 0.06), s = cone(go(q.p, q.a, f), q.a, Math.max(0.01, q.len - 2 * f), q.r * ((q.tp && q.tp[0]) || 1), q.r * ((q.tp && q.tp[1]) || 1)); s.sheds = true; out.push(s); }
  } else if (q.k === 'ring') {
    const a = q.a || [0, 0, 1], [u, v] = frame(a), at = t => go(go(q.c, u, q.R * Math.cos(t)), v, q.R * Math.sin(t));
    for (let i = 0; i < 20; i++) out.push(capsule(at(i * Math.PI / 10), at((i + 1) * Math.PI / 10), q.r));
  } else if (q.k === 'sph') out.push(ball(q.c, q.r));
  else if (q.k === 'lat') {
    const F = Array.isArray(q.leg) ? latFit(q) : null, M = F || latMembers(q);
    if (!M) return out;
    const big = Math.max(q.w, q.w2 || 0, q.h || 0, q.h2 || 0), leg = Array.isArray(q.leg) ? q.leg[0] : q.leg || Math.min(0.15, Math.max(0.045, 0.03 + 0.07 * big)), bl = Array.isArray(q.leg) ? (q.bl || q.leg)[0] : q.bar || Math.max(0.035, leg * 0.58);
    // (the angle's two flats lie inside the corner line, so a square bar of the angle's width set in from it)
    const mid = M.chords.reduce((s, [a, b]) => s.map((x, i) => x + (a[i] + b[i]) / 8), [0, 0, 0]);
    for (const [a, b] of M.chords) {
      const u = M.u, c = sub(go(mid, u, 0), a), in0 = c.map((x, i) => x - u[i] * dot(c, u)), [e, f] = frame(u);
      const pull = [e, f].map(x => { const k = dot(in0, x); return x.map(v => v * Math.sign(k) * leg / 2); });
      void pull; const L = Math.hypot(...in0) || 1, w = in0.map(x => x / L);
      const ca = go(a, w, leg * 0.7), cb = go(b, w, leg * 0.7), P = []; for (const p of [ca, cb]) for (const s of [-1, 1]) for (const t of [-1, 1]) P.push(go(go(p, w, s * leg * 0.7), cross(u, w), t * leg * 0.35)); out.push(hull(P, [u, w, cross(u, w)]));
    }
    for (const b of F ? F.br.map(b => [b.a, b.b]) : [...M.faces.flatMap(f => f.br), ...M.sec]) if (Math.hypot(...sub(b[1], b[0])) > 1e-3) out.push(capsule(b[0], b[1], bl * 0.35));
  } else if (q.k === 'tube') {
    const pts = q.trim ? cut(q.pts, ...q.trim) : q.pts;
    for (let i = 1; i < pts.length; i++) if (Math.hypot(...sub(pts[i], pts[i - 1])) > 1e-6) out.push(q.bar ? capsule(pts[i - 1], pts[i], q.r) : cone(pts[i - 1], norm(sub(pts[i], pts[i - 1])), Math.hypot(...sub(pts[i], pts[i - 1])), q.r, q.r));
  } else if (q.k === 'slab') {
    const top = q.pgt || q.pg;
    if (q.pgt) out.push(hull([...q.pg.map(v => [...v, q.z0]), ...top.map(v => [...v, q.z0 + q.h])], [[0, 0, 1]]));
    else for (const V of convexParts(q.pg)) out.push(hull([...V.map(v => [...v, q.z0]), ...V.map(v => [...v, q.z0 + q.h])], [[0, 0, 1]]));
  } else if (q.k === 'rev') turned(q.p, q.a, q.prof, out);
  else if (q.k === 'ext') {
    const v = cross(q.a, q.u), k = q.s2 || [1, 1], at = ([x, y], far) => go(go(go(q.p, q.u, far ? x * k[0] : x), v, far ? y * k[1] : y), q.a, far ? q.len : 0);
    const put = V => { const n = V.map((p, i) => { const r = V[(i + 1) % V.length]; return norm(q.u.map((_, j) => q.u[j] * (r[1] - p[1]) + v[j] * (p[0] - r[0]))); }); const h = hull([...V.map(p => at(p, false)), ...V.map(p => at(p, true))], [q.a, ...n.slice(0, 6)]); out.push(h); return h; };
    const hole = (q.holes || []).find(h => h.length === q.pg.length && h.length >= 12);
    if (hole) for (let i = 0; i < hole.length; i++) { const j = (i + 1) % hole.length; put([q.pg[i], q.pg[j], hole[j], hole[i]]).skin = true; }
    else for (const V of convexParts(q.pg)) put(V);
  } else if (q.k === 'bolts') for (const p of q.pts) out.push(cone(p, q.a, q.r * 1.2, q.r, q.r));
  else if (q.k === 'rotor') out.push(cone(go(q.c, q.a, -q.w / 2), q.a, q.w, q.r, q.r));
  return out;
}

/* ---- Distance ---- */
// The point of a simplex nearest the origin, and the part of the simplex it lies on
function nearest(S) {
  let best = null;
  const n = S.length;
  const tryIt = (idx, w) => { const p = [0, 0, 0]; idx.forEach((i, k) => { for (let j = 0; j < 3; j++) p[j] += S[i][j] * w[k]; }); const d = dot(p, p); if (!best || d < best.d - 1e-18) best = { d, p, S: idx.map(i => S[i]) }; };
  for (let m = 1; m < 1 << n; m++) {
    const idx = []; for (let i = 0; i < n; i++) if (m >> i & 1) idx.push(i);
    const a = S[idx[0]];
    if (idx.length === 1) { tryIt(idx, [1]); continue; }
    const e = idx.slice(1).map(i => sub(S[i], a)), b = e.map(v => -dot(v, a));
    if (idx.length === 2) { const L = dot(e[0], e[0]); if (L < 1e-18) continue; const t = b[0] / L; if (t > 0 && t < 1) tryIt(idx, [1 - t, t]); continue; }
    if (idx.length === 3) {
      const A = dot(e[0], e[0]), B = dot(e[0], e[1]), C = dot(e[1], e[1]), D = A * C - B * B; if (D < 1e-20) continue;
      const s = (b[0] * C - b[1] * B) / D, t = (A * b[1] - B * b[0]) / D; if (s > 0 && t > 0 && s + t < 1) tryIt(idx, [1 - s - t, s, t]); continue;
    }
    const det = dot(e[0], cross(e[1], e[2])); if (Math.abs(det) < 1e-20) continue;
    const o = a.map(x => -x), s = dot(o, cross(e[1], e[2])) / det, t = dot(e[0], cross(o, e[2])) / det, u = dot(e[0], cross(e[1], o)) / det;
    if (s >= 0 && t >= 0 && u >= 0 && s + t + u <= 1) return { d: 0, p: [0, 0, 0], S };
  }
  return best;
}
// How far apart two convex pieces are (0 where they meet), as soon as it is known to be over far
export function apart(A, B, far = Infinity) {
  let v = sub(A.s([1, 0, 0]), B.s([-1, 0, 0])), S = [v];
  for (let k = 0; k < 48; k++) {
    const vv = dot(v, v);
    if (vv < 1e-12) return 0;
    const d = v.map(x => -x), w = sub(A.s(d), B.s(v)), g = vv - dot(v, w);
    if (dot(v, w) > 0 && dot(v, w) / Math.sqrt(vv) > far) return dot(v, w) / Math.sqrt(vv);
    if (g <= 1e-7 * vv + 1e-12 || S.some(p => Math.abs(p[0] - w[0]) + Math.abs(p[1] - w[1]) + Math.abs(p[2] - w[2]) < 1e-10)) return Math.sqrt(vv);
    S.push(w);
    const n = nearest(S);
    if (!n || n.d <= 1e-14) return 0;
    v = n.p; S = n.S.slice();
    if (S.length > 3) return 0;
  }
  return Math.sqrt(dot(v, v));
}
// How deep two pieces stand in each other: the least shift, over the directions tried, that parts them (0 where they do not meet)
const WAYS = []; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let k = 0; k <= 1; k++) if ((i || j || k) && !(k === 0 && (j < 0 || (j === 0 && i < 0)))) WAYS.push(norm([i, j, k]));
export function deep(A, B) {
  let best = Infinity;
  const at = d => { const n = d.map(x => -x), a = dot(A.s(d), d) - dot(B.s(n), d), b = dot(B.s(d), d) - dot(A.s(n), d), m = Math.min(a, b); if (m < best) best = m; return best > 0; };
  for (const d of [...A.ax, ...B.ax, ...WAYS]) if (!at(d)) return 0;
  for (const a of A.ax) for (const b of B.ax) { const c = cross(a, b), L = Math.hypot(...c); if (L > 0.05 && !at(c.map(x => x / L))) return 0; }
  return best;
}

/* What is within tol of what: each(i, j, d, A, B) for every two pieces A and B, of primitives i < j, found
   within tol of each other, as they are found. pairs(i, j) says which are worth measuring, asked
   again for every two pieces, so a caller can stop once it knows enough of two primitives. */
export function meetings(P, tol, pairs, each) {
  const L = P.map(pieces), own = [], pc = [], lo = [], hi = [];
  L.forEach((ps, i) => ps.forEach(p => { own.push(i); pc.push(p); lo.push(p.lo); hi.push(p.hi); }));
  const G = 0.75, grid = new Map(), big = [];
  for (let n = 0; n < pc.length; n++) {
    const a = lo[n].map(v => Math.floor((v - tol) / G)), b = hi[n].map(v => Math.floor((v + tol) / G));
    if ((b[0] - a[0] + 1) * (b[1] - a[1] + 1) * (b[2] - a[2] + 1) > 600) { big.push(n); continue; }
    for (let x = a[0]; x <= b[0]; x++) for (let y = a[1]; y <= b[1]; y++) for (let z = a[2]; z <= b[2]; z++) { const k = (x + 4096) * 67108864 + (y + 4096) * 8192 + z + 4096, c = grid.get(k); if (c) c.push(n); else grid.set(k, [n]); }
  }
  const cellOf = (m, n) => (Math.floor((Math.max(lo[m][0], lo[n][0]) - tol) / G) + 4096) * 67108864 + (Math.floor((Math.max(lo[m][1], lo[n][1]) - tol) / G) + 4096) * 8192 + Math.floor((Math.max(lo[m][2], lo[n][2]) - tol) / G) + 4096;
  const test = (m, n, cell) => {
    if (own[m] === own[n]) return;
    const a = lo[m], b = hi[m], c = lo[n], d = hi[n];
    if (a[0] > d[0] + tol || c[0] > b[0] + tol || a[1] > d[1] + tol || c[1] > b[1] + tol || a[2] > d[2] + tol || c[2] > b[2] + tol) return;
    // (two pieces share many cells: measured in the first of them alone)
    if (cell != null && cellOf(m, n) !== cell) return;
    if (own[m] > own[n]) { const t = m; m = n; n = t; }
    if (!pairs(own[m], own[n])) return;
    const e = apart(pc[m], pc[n], tol);
    if (e <= tol) each(own[m], own[n], e, pc[m], pc[n]);
  };
  for (const [k, c] of grid) for (let a = 0; a < c.length; a++) for (let b = a + 1; b < c.length; b++) test(c[a], c[b], k);
  const isBig = new Set(big);
  for (const m of big) for (let n = 0; n < pc.length; n++) if (n !== m && !(isBig.has(n) && n < m)) test(m, n, null);
  return L;
}
