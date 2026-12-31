/* Solar Farm Site Optimiser: the finished ground. Pads, slopes, roads and drains shaped by the reader or the
 * tool, their batters, and the soil dug and needed.
 *
 * The change from the old ground is one fine grid, D: above zero is fill, below is cut.
 * Every piece of work writes the ground it wants inside its outline; past the outline the
 * change runs out at the batter, 1 in 4 by default. Locked ground never changes. */
import { box, inside, toSegment, area, centroid, rect } from './sf-land.js';
import { heightAt } from './sf-heights.js';

export const TOOLS = {
  level:  { name: 'Level area', job: 'Digs or fills to one level' },
  slope:  { name: 'Even slope', job: 'Gives an area one even slope' },
  shift:  { name: 'Raise or lower', job: 'Moves the ground by a set height' },
  road:   { name: 'Road strip', job: 'Grades a road along a line' },
  drain:  { name: 'Drain or basin', job: 'Cuts a channel or a basin' },
  decide: { name: 'Let it decide here', job: 'Optimise may change this ground' },
  lock:   { name: 'Lock this ground', job: 'Optimise leaves this ground alone' }
};
/* The ground a piece of work wants at a point. w: { kind, r (outline on the plane) or line,
   level, auto, by, from, to, dir, fall, width, steepest, depth }. */
export function wants(w, h) {
  const z = (x, y) => heightAt(h, x, y);
  if (w.kind === 'level') { const v = w.auto || !isFinite(w.level) ? balanced(w.r, z, w.pack || 0.9) : +w.level; w.made = v; return () => v; }
  if (w.kind === 'shift') return (x, y) => z(x, y) + (+w.by || 0);
  if (w.kind === 'slope') { // two levels, along a direction (degrees from north), or a fall in per cent
    const a = (w.dir || 0) * Math.PI / 180, ux = Math.sin(a), uy = Math.cos(a), c = centroid(w.r); let lo = Infinity, hi = -Infinity; for (const p of w.r) { const t = (p[0] - c[0]) * ux + (p[1] - c[1]) * uy; lo = Math.min(lo, t); hi = Math.max(hi, t); }
    const len = hi - lo || 1; let l0, l1;
    if (w.levels) { l0 = +w.from; l1 = +w.to; } else { const f = (+w.fall || 0) / 100, m = balanced(w.r, (x, y) => z(x, y) - ((x - c[0]) * ux + (y - c[1]) * uy) * f, w.pack || 0.9); l0 = m + lo * f; l1 = m + hi * f; }
    w.made = [l0, l1]; return (x, y) => l0 + (l1 - l0) * (((x - c[0]) * ux + (y - c[1]) * uy) - lo) / len;
  }
  if (w.kind === 'road') { const p = profile(w, z); return (x, y) => along(w.line, x, y, p); }
  if (w.kind === 'drain') { if (w.line) { const d = +w.depth || 0.5, p = profile({ ...w, steepest: 100 }, z, -d); return (x, y) => along(w.line, x, y, p); } let low = Infinity; for (const p of w.r) low = Math.min(low, z(p[0], p[1])); const v = low - (+w.depth || 1); w.made = v; return () => v; }
  return z;
}
/* A road's own levels every 5 m: the ground, held within its steepest slope both ways. */
function profile(w, z, off = 0) {
  const out = [], step = 5, s = (w.steepest || 8) / 100; let run = 0;
  for (let i = 0; i + 1 < w.line.length; i++) { const [a, b] = [w.line[i], w.line[i + 1]], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(L / step)); for (let q = i ? 1 : 0; q <= n; q++) { const t = q / n; out.push({ d: run + L * t, z: z(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t) + off }); } run += L; }
  const v = out.map((p, i) => { let m = 0, k = 0; for (let j = Math.max(0, i - 4); j <= Math.min(out.length - 1, i + 4); j++) { m += out[j].z; k++; } return m / k; });
  // The middle of the highest and the lowest road that keep the slope.
  const top = v.slice(), low = v.slice(); for (let i = 1; i < v.length; i++) { const d = (out[i].d - out[i - 1].d) * s; top[i] = Math.min(top[i], top[i - 1] + d); low[i] = Math.max(low[i], low[i - 1] - d); } for (let i = v.length - 2; i >= 0; i--) { const d = (out[i + 1].d - out[i].d) * s; top[i] = Math.min(top[i], top[i + 1] + d); low[i] = Math.max(low[i], low[i + 1] - d); }
  return out.map((p, i) => ({ d: p.d, z: (top[i] + low[i]) / 2 }));
}
function along(line, x, y, p) {
  let m = Infinity, at = 0, run = 0; for (let i = 0; i + 1 < line.length; i++) { const a = line[i], b = line[i + 1], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1e-9, t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (L * L))), d = Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy); if (d < m) { m = d; at = run + t * L; } run += L; }
  let i = 0; while (i + 2 < p.length && p[i + 1].d < at) i++; const u = (at - p[i].d) / Math.max(1e-9, p[i + 1].d - p[i].d); return p[i].z + (p[i + 1].z - p[i].z) * Math.max(0, Math.min(1, u));
}
/* The level at which the soil dug, compacted, fills what is needed. */
export function balanced(r, z, pack = 0.9) {
  const b = box([r]), s = Math.max(1, Math.max(b[2] - b[0], b[3] - b[1]) / 40), h = []; for (let x = b[0] + s / 2; x < b[2]; x += s) for (let y = b[1] + s / 2; y < b[3]; y += s) if (inside(r, x, y)) h.push(z(x, y)); if (!h.length) return z(...centroid(r));
  let lo = Math.min(...h), hi = Math.max(...h); for (let k = 0; k < 40; k++) { const m = (lo + hi) / 2; let c = 0, f = 0; for (const v of h) if (v > m) c += v - m; else f += m - v; if (c * pack > f) lo = m; else hi = m; } return (lo + hi) / 2;
}
export const outline = w => w.r ? w.r : ribbon(w.line, (+w.width || 6) / 2);
function ribbon(line, h) { const L = [], R = []; for (let i = 0; i < line.length; i++) { const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, nx = -dy / l * h, ny = dx / l * h; L.push([line[i][0] + nx, line[i][1] + ny]); R.push([line[i][0] - nx, line[i][1] - ny]); } return [...L, ...R.reverse()]; }

/* ── The finished ground ──
   o: { h (heights), win [x0, y0, x1, y1], cell, works [pieces], locks [rings], under (x, y) →
   the change under the tables, or null, batter }. Edge cells count the share a shape covers. */
export function finished(o) {
  const cell = o.cell || 2, [a, b, c, d] = o.win, W = Math.max(2, Math.ceil((c - a) / cell)), H = Math.max(2, Math.ceil((d - b) / cell)), D = new Float32Array(W * H), hard = new Uint8Array(W * H), g = { x0: a, y0: b, cell, W, H, D };
  if (o.base) D.set(o.base); if (o.hard) hard.set(o.hard);
  const paint = (r, f) => {
    const q = box([r]), i0 = Math.max(0, Math.floor((q[0] - a) / cell)), i1 = Math.min(W - 1, Math.floor((q[2] - a) / cell)), j0 = Math.max(0, Math.floor((q[1] - b) / cell)), j1 = Math.min(H - 1, Math.floor((q[3] - b) / cell)), N = 8;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const x = a + i * cell, y = b + j * cell; let s = 0, k = 0; const near = r.some((p, m) => toSegment(x + cell / 2, y + cell / 2, p, r[(m + 1) % r.length]) < cell * 0.72);
      if (!near) { if (!inside(r, x + cell / 2, y + cell / 2)) continue; s = f(x + cell / 2, y + cell / 2) - heightAt(o.h, x + cell / 2, y + cell / 2); k = 1; }
      else { for (let u = 0; u < N; u++) for (let v = 0; v < N; v++) { const px = x + (u + 0.5) / N * cell, py = y + (v + 0.5) / N * cell; if (inside(r, px, py)) { s += f(px, py) - heightAt(o.h, px, py); k++; } } if (!k) continue; s /= N * N; k /= N * N; }
      const n = j * W + i; D[n] = k === 1 ? s : D[n] * (1 - k) + s; if (k >= 0.5) hard[n] = 1;
    }
  };
  for (const w of o.works || []) paint(outline(w), wants(w, o.h));
  const lock = new Uint8Array(W * H); for (const r of o.locks || []) { const q = box([r]); for (let j = Math.max(0, Math.floor((q[1] - b) / cell)); j <= Math.min(H - 1, Math.floor((q[3] - b) / cell)); j++) for (let i = Math.max(0, Math.floor((q[0] - a) / cell)); i <= Math.min(W - 1, Math.floor((q[2] - a) / cell)); i++) if (inside(r, a + (i + 0.5) * cell, b + (j + 0.5) * cell)) { lock[j * W + i] = 1; D[j * W + i] = 0; hard[j * W + i] = 0; } }
  if (o.batter !== 0) runOut(g, hard, lock, 1 / (o.batter || 4));
  g.hard = hard; g.lock = lock; return Object.assign(g, volumes(g));
}
/* The batters: from the edge of every worked cell the change dies away at the batter's slope,
   fill and cut apart, in two sweeps over the grid. */
function runOut(g, hard, lock, s) {
  const { W, H, D, cell } = g, F = new Float32Array(D.length), C = new Float32Array(D.length), st = cell * s, dg = st * Math.SQRT2; let any = false;
  for (let i = 0; i < D.length; i++) if (D[i] > 0) { F[i] = D[i]; any = true; } else if (D[i] < 0) { C[i] = -D[i]; any = true; } if (!any) return;
  const sweep = A => {
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const n = j * W + i; if (lock[n]) { A[n] = 0; continue; } let v = A[n]; if (i) v = Math.max(v, A[n - 1] - st); if (j) { v = Math.max(v, A[n - W] - st); if (i) v = Math.max(v, A[n - W - 1] - dg); if (i < W - 1) v = Math.max(v, A[n - W + 1] - dg); } A[n] = v; }
    for (let j = H - 1; j >= 0; j--) for (let i = W - 1; i >= 0; i--) { const n = j * W + i; if (lock[n]) { A[n] = 0; continue; } let v = A[n]; if (i < W - 1) v = Math.max(v, A[n + 1] - st); if (j < H - 1) { v = Math.max(v, A[n + W] - st); if (i < W - 1) v = Math.max(v, A[n + W + 1] - dg); if (i) v = Math.max(v, A[n + W - 1] - dg); } A[n] = v; }
  }; sweep(F); sweep(C);
  for (let i = 0; i < D.length; i++) if (!hard[i] && !lock[i]) D[i] = F[i] - C[i];
}
export function volumes(g) {
  const k = g.cell * g.cell; let cut = 0, fill = 0, deep = 0, high = 0, n = 0; for (let i = 0; i < g.D.length; i++) { const v = g.D[i]; if (v > 0) { fill += v; if (v > high) high = v; } else { cut -= v; if (-v > deep) deep = -v; } if (Math.abs(v) > 0.005) n++; }
  return { cut: cut * k, fill: fill * k, deep, high, worked: n * k };
}
export function changeAt(g, x, y) { const i = Math.floor((x - g.x0) / g.cell), j = Math.floor((y - g.y0) / g.cell); return i < 0 || j < 0 || i >= g.W || j >= g.H ? 0 : g.D[j * g.W + i]; }
/* The same change read between the cells' centres, for a line drawn over the ground: one value a cell would put a ripple on a flat pad. */
export function changeOn(g, x, y) {
  const u = (x - g.x0) / g.cell - 0.5, v = (y - g.y0) / g.cell - 0.5, i = Math.floor(u), j = Math.floor(v), at = (a, b) => a < 0 || b < 0 || a >= g.W || b >= g.H ? 0 : g.D[b * g.W + a], q = [at(i, j), at(i + 1, j), at(i, j + 1), at(i + 1, j + 1)], du = u - i, dv = v - j;
  return (q[0] * (1 - du) + q[1] * du) * (1 - dv) + (q[2] * (1 - du) + q[3] * du) * dv;
}
/* Soil brought in and taken away, and the bill (M5). */
export function soilBill(v, S) {
  const left = S.pack * v.cut - v.fill, away = left > 0 ? left / S.pack : 0, bring = left < 0 ? -left : 0;
  return { left, away, bring, dig: S.cut * v.cut, bringCost: S.bring * bring, awayCost: S.away * away, top: S.top * v.worked, total: S.cut * v.cut + S.bring * bring + S.away * away + S.top * v.worked };
}
/* Move every pad and the tables' ground together by one height until the soil balances (E6). */
export function settle(make, S, spread = 0.4) {
  let lo = -spread, hi = spread, r = null, best = null; for (let k = 0; k < 14; k++) { const m = k ? (lo + hi) / 2 : 0; r = make(m); const left = S.pack * r.cut - r.fill; if (!best || Math.abs(left) < Math.abs(best.left)) best = { m, r, left }; if (Math.abs(left) <= 0.004 * Math.max(r.fill, 1)) break; if (left > 0) lo = m; else hi = m; }
  return best;
}
export { rect, area };
