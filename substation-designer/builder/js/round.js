/* A phase-shifting transformer stands between two bays at one voltage: its source side takes the one,
   its load side the other. The two bays run out from their busbars alike, so what goes in at one and
   comes out at the other has turned about: the phases stand the other way round at the second.

   mirrors(d): the bays on a load side, whose phases are numbered the other way across, so L1 of the
   one bay is L1 of the other and no phase crosses another on the way.
   wayRound(): the middle of three cables from a bay's end to a side of the transformer that does not
   face it (the two bays of one yard, or a yard square to it): round the bunds, buildings and bays
   that stand between, in the fewest bends. lanes(): the three cables of it, side by side, each with
   the same ones on its left the whole way. */

import { isEnd, feedsOf } from './model.js';
import { twoEnded, isLow } from './windings.js';

export function mirrors(d) {
  const out = new Set();
  for (const it of d.items) {
    if (!twoEnded(it.type)) continue;
    const on = d.yards.flatMap(y => (y.bays || []).flatMap(b => feedsOf(b).filter(f => f.item === it.id && !f.by).map(f => ({ b, low: isLow(f.w), way: (isEnd(b) ? b.end : 1) * (f === b.feeds ? 1 : -1) }))));
    const src = on.find(v => !v.low);
    if (src) for (const v of on) if (v.low && v.b !== src.b && v.way === src.way) out.add(v.b.id);
  }
  // (two bays back to back in one column of a single busbar: the back one's phases stand where the
  // front one's do, each under its own busbar phase, so neither's droppers cross the other's)
  for (const y of d.yards) if (!y.indoor && y.buses.length && y.buses.every(u => Math.abs(u.s - y.buses[0].s) < 0.01)) for (const b of y.bays || []) {
    if (b.side < 0 && !b.inline && !isEnd(b) && y.bays.some(v => !v.inline && !isEnd(v) && v.col === b.col && v.side > 0 && v.eq.length)) out.add(b.id);
  }
  // (and those a reader turned: bay.flip, taken off the busbars the other way round)
  for (const y of d.yards) for (const b of y.bays || []) if (b.flip) { if (out.has(b.id)) out.delete(b.id); else out.add(b.id); }
  return out;
}

const EDGE = 0.9, BEND = 4;   // (what the middle cable keeps to an obstacle; a bend, as metres of cable)
/* from, dir: where it sets off and which way; to, into: where it arrives and which way it heads there.
   boxes: what stands between, each its corners on the site. Null where there is no way. */
export function wayRound({ from, dir, to, into }, boxes) {
  const ux = into, uy = [-into[1], into[0]], L = p => [p[0] * ux[0] + p[1] * ux[1], p[0] * uy[0] + p[1] * uy[1]], G = p => [p[0] * ux[0] + p[1] * uy[0], p[0] * ux[1] + p[1] * uy[1]];
  const A = L(from), B = L(to), h = L(dir), D = [[1, 0], [0, 1], [-1, 0], [0, -1]], d0 = D.reduce((b, v, i) => (v[0] * h[0] + v[1] * h[1] > D[b][0] * h[0] + D[b][1] * h[1] + 1e-6 ? i : b), 0);
  const inside = (p, r) => p[0] > r[0] + 1e-6 && p[0] < r[2] - 1e-6 && p[1] > r[1] + 1e-6 && p[1] < r[3] - 1e-6;
  const R = boxes.map(b => { const q = b.map(L), x = q.map(v => v[0]), y = q.map(v => v[1]); return [Math.min(...x) - EDGE, Math.min(...y) - EDGE, Math.max(...x) + EDGE, Math.max(...y) + EDGE]; })
    .filter(r => !inside(A, r) && !inside(B, r) && r[2] > Math.min(A[0], B[0]) - 80 && r[0] < Math.max(A[0], B[0]) + 80 && r[3] > Math.min(A[1], B[1]) - 80 && r[1] < Math.max(A[1], B[1]) + 80);
  const axis = i => [...new Set([A[i], B[i], ...R.flatMap(r => [r[i], r[i + 2]])].map(v => Math.round(v * 1000) / 1000))].sort((a, b) => a - b);
  const xs = axis(0), ys = axis(1), at = (v, l) => l.reduce((b, q, i) => (Math.abs(q - v) < Math.abs(l[b] - v) ? i : b), 0);
  const hit = (p, q) => R.some(r => Math.max(p[0], q[0]) > r[0] + 2e-3 && Math.min(p[0], q[0]) < r[2] - 2e-3 && Math.max(p[1], q[1]) > r[1] + 2e-3 && Math.min(p[1], q[1]) < r[3] - 2e-3);
  const key = (i, j, d) => (i * ys.length + j) * 4 + d, best = new Map(), was = new Map(), heap = [];
  const put = (c, s) => { let i = heap.push([c, s]) - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const take = () => { const t = heap[0], e = heap.pop(); if (heap.length) { heap[0] = e; let i = 0; for (;;) { let m = i; for (const c of [2 * i + 1, 2 * i + 2]) if (c < heap.length && heap[c][0] < heap[m][0]) m = c; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return t; };
  const a = [at(A[0], xs), at(A[1], ys)], b = [at(B[0], xs), at(B[1], ys)], k0 = key(a[0], a[1], d0);
  best.set(k0, 0); put(0, k0);
  while (heap.length) {
    const [c, s] = take();
    if (c > best.get(s) + 1e-9) continue;
    const d = s % 4, j = ((s - d) / 4) % ys.length, i = ((s - d) / 4 - j) / ys.length;
    if (i === b[0] && j === b[1] && d !== 2) {
      const pts = []; let v = s;
      while (v != null) { const e = v % 4, n = (v - e) / 4; pts.unshift([xs[(n - n % ys.length) / ys.length], ys[n % ys.length]]); v = was.get(v); }
      const line = pts.filter((p, q) => !q || Math.hypot(p[0] - pts[q - 1][0], p[1] - pts[q - 1][1]) > 1e-6);
      return line.filter((p, q) => !q || q === line.length - 1 || Math.abs((p[0] - line[q - 1][0]) * (line[q + 1][1] - p[1]) - (p[1] - line[q - 1][1]) * (line[q + 1][0] - p[0])) > 1e-6).map(G);
    }
    for (let e = 0; e < 4; e++) {
      if (e === (d + 2) % 4) continue;
      const ni = i + D[e][0], nj = j + D[e][1];
      if (ni < 0 || nj < 0 || ni >= xs.length || nj >= ys.length || hit([xs[i], ys[j]], [xs[ni], ys[nj]])) continue;
      const cost = c + Math.abs(xs[ni] - xs[i]) + Math.abs(ys[nj] - ys[j]) + (e === d ? 0 : BEND) + (ni === b[0] && nj === b[1] && e !== 0 ? BEND : 0), n = key(ni, nj, e);
      if (cost < (best.get(n) ?? Infinity) - 1e-9) { best.set(n, cost); was.set(n, s); put(cost, n); }
    }
  }
  return null;
}

/* line: the middle, from the first point heading dir to the last heading into. off: how far to its left */
export function beside(line, off, dir, into) {
  const h = [dir]; for (let i = 1; i < line.length; i++) { const x = line[i][0] - line[i - 1][0], y = line[i][1] - line[i - 1][1], l = Math.hypot(x, y) || 1; h.push([x / l, y / l]); } h.push(into);
  return line.map((p, i) => {
    const a = h[i], b = h[i + 1], c = a[0] * b[0] + a[1] * b[1], n = [-a[1] - b[1], a[0] + b[0]], f = c < -0.9 ? 0 : off / (1 + c);
    return [p[0] + n[0] * f, p[1] + n[1] * f];
  });
}
