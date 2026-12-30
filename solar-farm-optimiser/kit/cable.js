/* Farm kit: stations and the medium voltage circuits that join them to the grid point.
 *
 * Tables are shared evenly between stations, then stations are joined by circuits that keep
 * a cable's MW limit. Cables run on a net of lines laid in the gaps between the rows, inside
 * the boundary, and cross it only when the grid point is outside. */
import { WHY, NOGO } from './land.js';

/* A small repeatable random number, so the same site gives the same circuits. */
export function rng(seed) { let s = seed >>> 0 || 1; return () => { s = Math.imul(s ^ s >>> 15, 0x2c1b3c6d); s = Math.imul(s ^ s >>> 12, 0x297a2d39); s ^= s >>> 15; return (s >>> 0) / 4294967296; }; }

/* ── Sharing (D13) ── points [{x, y}] split into groups of the sizes asked for, each as
   compact as swaps can make it. fixed: the places of stations that may not move. */
export function share(pts, sizes, fixed = []) {
  const n = pts.length, k = sizes.length, own = new Int32Array(n), cx = new Float64Array(k), cy = new Float64Array(k);
  if (k < 2) { return { own, cx: [mean(pts, 'x')], cy: [mean(pts, 'y')] }; }
  const cut = (ids, from, to) => {
    if (to - from === 1) { for (const i of ids) own[i] = from; return; }
    const mid = from + Math.floor((to - from) / 2); let want = 0; for (let q = from; q < mid; q++) want += sizes[q];
    let a = Infinity, b = -Infinity, c = Infinity, d = -Infinity; for (const i of ids) { const p = pts[i]; a = Math.min(a, p.x); b = Math.max(b, p.x); c = Math.min(c, p.y); d = Math.max(d, p.y); }
    const ax = b - a > d - c ? 'x' : 'y', o = ax === 'x' ? 'y' : 'x'; ids.sort((i, j) => pts[i][ax] - pts[j][ax] || pts[i][o] - pts[j][o]);
    cut(ids.slice(0, want), from, mid); cut(ids.slice(want), mid, to);
  };
  cut(pts.map((_, i) => i), 0, k);
  if (fixed.some(Boolean)) { // the groups nearest the fixed stations take them
    const g = groupMeans(pts, own, k), used = new Set(), map = new Int32Array(k).fill(-1);
    fixed.forEach((f, q) => { if (!f) return; let b = -1, m = Infinity; for (let r = 0; r < k; r++) if (!used.has(r) && sizes[r] === sizes[q]) { const d = (g.x[r] - f.x) ** 2 + (g.y[r] - f.y) ** 2; if (d < m) { m = d; b = r; } } if (b < 0) b = q; used.add(b); map[b] = q; });
    const free = []; for (let q = 0; q < k; q++) if (!fixed[q]) free.push(q); for (let r = 0; r < k; r++) if (map[r] < 0) map[r] = free.shift(); for (let i = 0; i < n; i++) own[i] = map[own[i]];
  }
  for (let round = 0; round < 14; round++) {
    const g = groupMeans(pts, own, k); for (let q = 0; q < k; q++) { cx[q] = fixed[q] ? fixed[q].x : g.x[q]; cy[q] = fixed[q] ? fixed[q].y : g.y[q]; }
    const D = (i, q) => (pts[i].x - cx[q]) ** 2 + (pts[i].y - cy[q]) ** 2, wish = new Map(); let swaps = 0;
    for (let i = 0; i < n; i++) { const a = own[i], d0 = D(i, a); for (let q = 0; q < k; q++) if (q !== a) { const gain = d0 - D(i, q); if (gain > -40000) { const key = a * k + q; if (!wish.has(key)) wish.set(key, []); wish.get(key).push([gain, i]); } } }
    for (let a = 0; a < k; a++) for (let b = a + 1; b < k; b++) {
      const p = wish.get(a * k + b), q = wish.get(b * k + a); if (!p || !q) continue; p.sort((x, y) => y[0] - x[0]); q.sort((x, y) => y[0] - x[0]);
      let u = 0, v = 0; while (u < p.length && v < q.length) { if (own[p[u][1]] !== a) { u++; continue; } if (own[q[v][1]] !== b) { v++; continue; } if (p[u][0] + q[v][0] <= 1) break; own[p[u][1]] = b; own[q[v][1]] = a; u++; v++; swaps++; }
    }
    if (!swaps) break;
  }
  const g = groupMeans(pts, own, k); return { own, cx: g.x, cy: g.y };
}
const mean = (p, a) => p.reduce((s, q) => s + q[a], 0) / Math.max(1, p.length);
function groupMeans(pts, own, k) { const x = new Float64Array(k), y = new Float64Array(k), c = new Float64Array(k); for (let i = 0; i < pts.length; i++) { const q = own[i]; x[q] += pts[i].x; y[q] += pts[i].y; c[q]++; } for (let q = 0; q < k; q++) if (c[q]) { x[q] /= c[q]; y[q] /= c[q]; } return { x, y, c }; }

/* ── The net ── lines xs and ys (metres, in the gaps between rows) over the land and the grid
   point. Each step between neighbours costs its length times what it crosses. */
export function net(g, xs, ys, busy, outside) {
  const nx = xs.length, ny = ys.length, right = new Float32Array(nx * ny).fill(Infinity), up = new Float32Array(nx * ny).fill(Infinity), d1 = new Float32Array(nx * ny).fill(Infinity), d2 = new Float32Array(nx * ny).fill(Infinity);
  const hard = new Set(NOGO.map((t, i) => ['water', 'building', 'reserve', 'built'].includes(t.key) ? WHY.first + i : -1));
  const at = (x, y) => { const i = Math.floor((x - g.x0) / g.cell), j = Math.floor((y - g.y0) / g.cell); return i < 0 || j < 0 || i >= g.W || j >= g.H ? 0 : g.why[j * g.W + i]; };
  const rate = w => w === 0 ? (outside ? 2 : 12) : hard.has(w) ? 8 : w === WHY.hand ? 1.05 : w >= WHY.first ? 1.2 : 1;
  const cost = (x0, y0, x1, y1) => { const L = Math.hypot(x1 - x0, y1 - y0), m = Math.max(2, Math.ceil(L / 8)); let s = 0; for (let q = 0; q < m; q++) { const t = (q + 0.5) / m; s += rate(at(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t)); } return s / m * L; };
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const k = j * nx + i; if (i + 1 < nx) right[k] = cost(xs[i], ys[j], xs[i + 1], ys[j]); if (j + 1 < ny) up[k] = cost(xs[i], ys[j], xs[i], ys[j + 1]);
    if (i + 1 < nx && j + 1 < ny && !busy(xs[i], ys[j], xs[i + 1], ys[j + 1])) { d1[k] = cost(xs[i], ys[j], xs[i + 1], ys[j + 1]); d2[k] = cost(xs[i + 1], ys[j], xs[i], ys[j + 1]); }
  }
  return { xs, ys, nx, ny, right, up, d1, d2, cost };
}
/* Least-cost ways from one point to every node, a turn costing a few metres. */
export function ways(N, p) {
  const { xs, ys, nx, ny, right, up, d1, d2 } = N, n = nx * ny, best = new Float64Array(n * 9).fill(Infinity), from = new Int32Array(n * 9).fill(-1), heap = [], TURN = 12;
  const DX = [1, 0, -1, 0, 1, -1, -1, 1], DY = [0, 1, 0, -1, 1, 1, -1, -1];
  const push = (d, s) => { let i = heap.length; heap.push([d, s]); while (i) { const q = (i - 1) >> 1; if (heap[q][0] <= heap[i][0]) break; const t = heap[q]; heap[q] = heap[i]; heap[i] = t; i = q; } };
  const pop = () => { const r = heap[0], l = heap.pop(); if (heap.length) { heap[0] = l; let i = 0; for (;;) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[c][0] >= heap[i][0]) break; const t = heap[c]; heap[c] = heap[i]; heap[i] = t; i = c; } } return r; };
  for (const [k, d] of near(N, p)) { best[k * 9 + 8] = d; push(d, k * 9 + 8); }
  const edge = (k, i, j, d) => d === 0 ? right[k] : d === 1 ? up[k] : d === 2 ? (i ? right[k - 1] : Infinity) : d === 3 ? (j ? up[k - nx] : Infinity) : d === 4 ? d1[k] : d === 5 ? (i ? d2[k - 1] : Infinity) : d === 6 ? (i && j ? d1[k - nx - 1] : Infinity) : (j ? d2[k - nx] : Infinity);
  while (heap.length) {
    const [d, s] = pop(); if (d > best[s] + 1e-9) continue; const k = s / 9 | 0, a = s % 9, i = k % nx, j = k / nx | 0;
    for (let q = 0; q < 8; q++) { const x = i + DX[q], y = j + DY[q]; if (x < 0 || y < 0 || x >= nx || y >= ny) continue; const e = edge(k, i, j, q); if (!(e < Infinity)) continue; const v = d + e + (a === 8 || a === q ? 0 : TURN), r = (y * nx + x) * 9 + q; if (v < best[r] - 1e-9) { best[r] = v; from[r] = s; push(v, r); } }
  }
  return { best, from, p };
}
function near(N, p) {
  const pick = (a, v) => { let i = 0; while (i < a.length - 1 && a[i + 1] <= v) i++; return [i, Math.min(a.length - 1, i + 1)]; }, out = [];
  for (const i of new Set(pick(N.xs, p.x))) for (const j of new Set(pick(N.ys, p.y))) out.push([j * N.nx + i, Math.max(N.cost(p.x, p.y, N.xs[i], N.ys[j]), Math.abs(p.x - N.xs[i]) + Math.abs(p.y - N.ys[j]))]);
  return out;
}
/* The way from w's point to q: its cost and its corners. */
export function trace(N, w, q) {
  let m = Infinity, s = -1; for (const [k, d] of near(N, q)) for (let a = 0; a < 9; a++) if (w.best[k * 9 + a] + d < m) { m = w.best[k * 9 + a] + d; s = k * 9 + a; }
  if (s < 0) return { cost: Math.hypot(q.x - w.p.x, q.y - w.p.y) * 12, pts: [[w.p.x, w.p.y], [q.x, q.y]] };
  const pts = []; for (let r = s; r >= 0; r = w.from[r]) { const k = r / 9 | 0; pts.push([N.xs[k % N.nx], N.ys[k / N.nx | 0]]); } pts.reverse();
  // Square corners where the cable leaves the net for each end, straight where the end is off the land.
  const lead = (e, a, b) => { if (e.straight) return [[e.x, e.y]]; const along = b && Math.abs(b[1] - a[1]) < 0.01; return [[e.x, e.y], along ? [e.x, a[1]] : [a[0], e.y]]; };
  const head = lead(w.p, pts[0], pts[1]), tail = lead(q, pts[pts.length - 1], pts[pts.length - 2]).reverse();
  return { cost: m, pts: tidy([...head, ...pts, ...tail]) };
}
export function tidy(p) {
  const out = []; for (const q of p) { const n = out.length; if (n && Math.hypot(q[0] - out[n - 1][0], q[1] - out[n - 1][1]) < 0.5) continue; out.push(q); }
  for (let changed = true; changed;) { changed = false; for (let i = 1; i + 1 < out.length; i++) { const [a, b, c] = [out[i - 1], out[i], out[i + 1]], u = [b[0] - a[0], b[1] - a[1]], v = [c[0] - b[0], c[1] - b[1]], cr = Math.abs(u[0] * v[1] - u[1] * v[0]) / (Math.hypot(...u) * Math.hypot(...v)); if (cr < 0.002) { out.splice(i, 1); changed = true; i--; } } }
  return out;
}
export const pathLength = p => { let s = 0; for (let i = 1; i < p.length; i++) s += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); return s; };

/* ── Circuits (D7) ──
   Esau and Williams' savings rule for trees with a load limit, from several starts with the
   distances shaken a little, then priced with the cable size each length really needs.
   o: { N (the net), stations [{x, y, mw}], grid {x, y}, limit (MW a circuit), sizes
   [{ mw, price }], starts, links [[i, j, pts]] (cables the reader drew; j = -1 is the grid) } */
export const CABLES = [{ mm2: 95, mw: 11, price: 70 }, { mm2: 240, mw: 19, price: 100 }, { mm2: 500, mw: 30, price: 145 }];
export function circuits(o) {
  const { N, stations: S, grid, limit, sizes = CABLES, starts = 8, links = [] } = o, n = S.length; if (!n) return { list: [], length: 0, cost: 0, over: [] };
  const all = [grid, ...S], w = all.map(p => ways(N, p)), D = all.map(() => new Float64Array(n + 1)), paths = new Map();
  const path = (i, j) => { const a = Math.min(i, j), b = Math.max(i, j), k = a * (n + 1) + b; if (!paths.has(k)) paths.set(k, trace(N, w[a], all[b])); return paths.get(k); };
  for (let i = 0; i <= n; i++) for (let j = i + 1; j <= n; j++) D[i][j] = D[j][i] = path(i, j).cost;
  for (const [i, j, pts] of links) { const a = Math.min(i, j) + 1, b = Math.max(i, j) + 1; paths.set(a * (n + 1) + b, { cost: 0, pts, drawn: true }); }
  const priceAt = mw => (sizes.find(s => s.mw >= mw - 1e-6) || sizes[sizes.length - 1]), rnd = rng(7 + n);
  let best = null;
  for (let q = 0; q < starts; q++) {
    const shake = q ? 0.05 + 0.25 * rnd() : 0, C = D.map(r => Float64Array.from(r, v => v * (1 + shake * (2 * rnd() - 1)))); for (let i = 0; i <= n; i++) for (let j = 0; j < i; j++) C[i][j] = C[j][i];
    const root = Array.from({ length: n + 1 }, (_, i) => i), load = [0, ...S.map(s => s.mw)], gate = Float64Array.from({ length: n + 1 }, (_, i) => C[0][i]), gateAt = Array.from({ length: n + 1 }, (_, i) => i), edges = [], find = i => { while (root[i] !== i) i = root[i] = root[root[i]]; return i; }, fixedGate = new Set();
    const merge = (a, b, i, j) => { root[b] = a; load[a] += load[b]; edges.push([i, j]); };
    for (const [i, j] of links) { if (j < 0) { const r = find(i + 1); gate[r] = 0; gateAt[r] = i + 1; fixedGate.add(r); continue; } const a = find(i + 1), b = find(j + 1); if (a !== b) { merge(a, b, i + 1, j + 1); if (gate[b] < gate[a]) { gate[a] = gate[b]; gateAt[a] = gateAt[b]; } } }
    for (;;) {
      let m = 1e-6, bi = 0, bj = 0;
      for (let i = 1; i <= n; i++) { const a = find(i); if (fixedGate.has(a)) continue; for (let j = 1; j <= n; j++) { const b = find(j); if (a === b || load[a] + load[b] > limit + 1e-6) continue; const s = gate[a] - C[i][j]; if (s > m) { m = s; bi = i; bj = j; } } }
      if (!bi) break; const a = find(bi), b = find(bj); merge(b, a, bi, bj);
    }
    const tree = [], groups = new Map(); for (let i = 1; i <= n; i++) { const r = find(i); if (!groups.has(r)) groups.set(r, { root: r, ids: [], gate: gateAt[r] }); groups.get(r).ids.push(i); }
    let cost = 0, length = 0;
    for (const gr of groups.values()) {
      const adj = new Map(gr.ids.map(i => [i, []])); edges.forEach(([i, j]) => { if (adj.has(i)) { adj.get(i).push(j); adj.get(j).push(i); } });
      const segs = [], walk = (i, up) => { let mw = S[i - 1].mw; for (const j of adj.get(i)) if (j !== up) mw += walk(j, i); segs.push({ from: i - 1, to: up - 1, mw }); return mw; }; const mw = walk(gr.gate, 0);
      for (const s of segs) { const p = path(s.from + 1, s.to + 1), z = priceAt(s.mw); s.size = z; s.length = pathLength(p.pts); s.pts = p.pts; s.drawn = !!p.drawn; cost += s.length * z.price; length += s.length; }
      tree.push({ stations: gr.ids.map(i => i - 1), segs, mw, length: segs.reduce((a, s) => a + s.length, 0), over: mw > limit + 1e-6 });
    }
    if (!best || cost < best.cost - 1e-6) best = { list: tree, cost, length };
  }
  best.list.sort((a, b) => b.mw - a.mw || b.length - a.length); return best;
}
