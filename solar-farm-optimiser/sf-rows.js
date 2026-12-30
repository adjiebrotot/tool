/* Solar Farm Site Optimiser: every table's height and climb, with or without cut and fill.
 *
 * A table's shade depends only on the rows beside it, so each line of tables across the rows
 * is a chain, and a chain is solved exactly by dynamic programming: every state is a height c
 * (steps of 5 cm) and a climb a (steps of 0.5%), a table alone has a cost, and so has each
 * pair of neighbours. Soil ties the chains together through one price for a cubic metre,
 * moved until the soil dug matches the soil needed (section 7.7). */
import { CROSS, CLIMB, onCurve, D2R } from './sf-core.js';

export const POSTS = { n: 5, gap: 9, usual: 1.70, lo: 1.40, hi: 2.00, price: 30, climb: 0.15 };
export const SOIL = { cut: 11.90, bring: 52, away: 17.90, top: 0.62, strip: 0.10, pack: 0.90, batter: 4 };
const DC = 0.05, DA = 0.005;

/* The chains: tables of one line in order, west to east (towards the equator for fixed rows).
   A gap of a whole row or more ends a chain. */
export function chains(list, pitch, alongX, south) {
  const by = new Map(), sgn = alongX && !south ? -1 : 1;
  list.forEach((t, i) => { const k = t.s; if (!by.has(k)) by.set(k, []); by.get(k).push(i); });
  const out = [];
  for (const ids of by.values()) {
    const at = i => sgn * (alongX ? list[i].y : list[i].x); ids.sort((a, b) => at(a) - at(b));
    let run = [ids[0]], gaps = [];
    for (let q = 1; q < ids.length; q++) { const d = at(ids[q]) - at(ids[q - 1]); if (d < pitch * 1.95 + 0.01 && d < pitch + 12) { run.push(ids[q]); gaps.push(d); } else { out.push({ ids: run, gaps }); run = [ids[q]]; gaps = []; } }
    out.push({ ids: run, gaps });
  }
  return out;
}
/* The pair term as a table of height and climb steps between two neighbours, in the money a
   table earns (US$ today for a whole flat year's energy, V). */
const ND = 80, NA = 60;
function pairTable(cv, V, d, P) {
  const t = new Float32Array((2 * ND + 1) * (2 * NA + 1)), mid = (P.n - 1) / 2;
  for (let i = -ND; i <= ND; i++) for (let j = -NA; j <= NA; j++) {
    let s = 0;
    for (let q = 0; q < P.n; q++) { const u = i * DC + j * DA * (q - mid) * P.gap; s += onCurve(CROSS, cv.up, u / d) + onCurve(CROSS, cv.down, -u / d); }
    // More than 1 in 4 across the spacing is not allowed.
    const worst = Math.abs(i * DC) + Math.abs(j * DA) * mid * P.gap;
    t[(i + ND) * (2 * NA + 1) + j + NA] = worst > d / 4 + 1e-9 ? 1e9 : -V * s / P.n;
  }
  return t;
}

/* o: { list, chains, g (Float32Array, n posts a table: the ground), cv (slope curves), V (US$ a
   table's year is worth), P (posts), S (soil) or null, soil (US$ a compacted m³), area (m² a
   post stands for), a table's still (one bit a post whose ground is not to change), last ({ c, a } to look beside), wide }.
   Returns c and a (steps), the ground each post ends on, energy changes and money. */
export function solve(o) {
  const { list, g, cv, V, P, S, area, last } = o, n = list.length, np = P.n, mid = (np - 1) / 2, lam = o.soil || 0; let dig = !!S;
  const c = new Int32Array(n), a = new Int16Array(n), up = new Uint8Array(n), fin = new Float32Array(g), dE = new Float32Array(n), tabs = new Map(); let cost = 0;
  const pair = d => { const k = Math.round(d * 100); if (!tabs.has(k)) tabs.set(k, pairTable(cv, V, d, P)); return tabs.get(k); };
  const costCut = dig ? S.cut - S.pack * lam : 0, topping = dig ? S.top * area : 0, maxA = Math.round(P.climb / DA);
  const climbV = new Float64Array(2 * maxA + 1); for (let j = -maxA; j <= maxA; j++) climbV[j + maxA] = -V * onCurve(CLIMB, cv.climb, j * DA);
  // One post: what its length costs, and the ground moved to bring it into range.
  const post = (h, z, held) => {
    let l = h - z; if (l >= P.lo - 1e-6 && l <= P.hi + 1e-6) return P.price * (l - P.usual);
    if (!dig || held) return 1e9;
    if (l < P.lo) return P.price * (P.lo - P.usual) + (P.lo - l) * area * costCut + topping; // dig down
    return P.price * (P.hi - P.usual) + (l - P.hi) * area * lam + topping; // fill up
  };
  const states = i => {
    const still = list[i].still || 0; dig = !!S && still !== (1 << np) - 1;
    const lock = list[i].fix, base = i * np; if (lock) { const v = 0; let s = climbV[lock.a + maxA] || 0; for (let q = 0; q < np; q++) s += Math.min(1e6, post(lock.c * DC + lock.a * DA * (q - mid) * P.gap, g[base + q], still >> q & 1)); return { C: [lock.c], A: [lock.a], K: [s + v] }; }
    let sy = 0, sz = 0, sq = 0; for (let q = 0; q < np; q++) { const y = (q - mid) * P.gap; sz += g[base + q]; sy += y * g[base + q]; sq += y * y; }
    const a0 = last ? last.a[i] : Math.round(sy / sq / DA), m = sz / np, C = [], A = [], K = [], wa = last ? o.full ? 5 : 1 : o.full ? 6 : dig ? 3 : 5;
    for (let j = Math.max(-maxA, a0 - wa); j <= Math.min(maxA, a0 + wa); j++) {
      let lo = -Infinity, hi = Infinity;
      for (let q = 0; q < np; q++) { const w = j * DA * (q - mid) * P.gap; lo = Math.max(lo, g[base + q] + P.lo - w); hi = Math.min(hi, g[base + q] + P.hi - w); }
      let x0, x1;
      if (last) { const w = o.full ? 9 : 4; x0 = last.c[i] - w; x1 = last.c[i] + w; } else if (dig) { x0 = Math.floor((m + P.usual - (o.full ? 0.7 : 0.4)) / DC); x1 = Math.ceil((m + P.usual + (o.full ? 0.7 : 0.4)) / DC); }
      else { x0 = Math.ceil(lo / DC - 1e-6); x1 = Math.floor(hi / DC + 1e-6); }
      for (let x = x0; x <= x1; x++) {
        let s = climbV[j + maxA]; for (let q = 0; q < np && s < 1e8; q++) s += post(x * DC + j * DA * (q - mid) * P.gap, g[base + q], still >> q & 1);
        if (s < 1e8) { C.push(x); A.push(j); K.push(s); }
      }
    }
    return { C, A, K };
  };
  const W = 2 * NA + 1;
  for (const ch of o.chains) {
    let from = 0;
    while (from < ch.ids.length) {
      // Forward along the chain; a table with no way to stand breaks it.
      const st = [], back = []; let q = from;
      for (; q < ch.ids.length; q++) {
        const s = states(ch.ids[q]); if (!s.C.length) break;
        const v = new Float64Array(s.C.length), b = new Int16Array(s.C.length);
        if (q === from) v.set(s.K);
        else {
          const T = pair(ch.gaps[q - 1]), pr = st[st.length - 1];
          for (let x = 0; x < v.length; x++) {
            const cx = s.C[x], ax = s.A[x]; let m = Infinity, w = 0;
            for (let y = 0; y < pr.v.length; y++) {
              const i = cx - pr.C[y], j = ax - pr.A[y]; if (i > ND || i < -ND || j > NA || j < -NA) continue;
              const t = pr.v[y] + T[(i + ND) * W + j + NA]; if (t < m) { m = t; w = y; }
            }
            v[x] = m + s.K[x]; b[x] = w;
          }
        }
        st.push({ ...s, v }); back.push(b);
      }
      if (st.length) {
        const end = st[st.length - 1]; let w = 0; for (let x = 1; x < end.v.length; x++) if (end.v[x] < end.v[w]) w = x;
        cost += Math.min(end.v[w], 1e7);
        for (let r = st.length - 1; r >= 0; r--) { const i = ch.ids[from + r]; c[i] = st[r].C[w]; a[i] = st[r].A[w]; up[i] = 1; w = back[r][w]; }
      }
      from = q + 1;
    }
  }
  return finish({ ...o, c, a, up, fin, dE, cost });
}
/* The posts, the ground and the energy change that a set of heights gives. */
export function finish(o) {
  const { list, g, cv, P, S, c, a, up, fin, dE, area } = o, np = P.n, mid = (np - 1) / 2; let cut = 0, fil = 0, worked = 0, posts = 0, metres = 0, built = 0, sumE = 0;
  for (let i = 0; i < list.length; i++) {
    dE[i] = up[i] ? onCurve(CLIMB, cv.climb, a[i] * DA) : 0; if (!up[i]) continue; built++;
    for (let q = 0; q < np; q++) {
      const h = c[i] * DC + a[i] * DA * (q - mid) * P.gap, z = g[i * np + q]; let f = z;
      if (S && !(list[i].still >> q & 1)) { if (h - z < P.lo - 1e-6) f = h - P.lo; else if (h - z > P.hi + 1e-6) f = h - P.hi; }
      fin[i * np + q] = f; const d = (z - f) * area; if (d > 0) cut += d; else fil -= d; if (Math.abs(z - f) > 0.005) worked += area;
      posts += P.price * (h - f - P.usual); metres += h - f;
    }
  }
  for (const ch of o.chains) for (let q = 1; q < ch.ids.length; q++) {
    const w = ch.ids[q - 1], e = ch.ids[q], d = ch.gaps[q - 1]; if (!up[w] || !up[e]) continue; let s = 0, t = 0;
    for (let r = 0; r < np; r++) { const u = (c[e] - c[w]) * DC + (a[e] - a[w]) * DA * (r - mid) * P.gap; s += onCurve(CROSS, cv.up, u / d); t += onCurve(CROSS, cv.down, -u / d); }
    dE[w] += s / np; dE[e] += t / np;
  }
  for (let i = 0; i < list.length; i++) if (up[i]) sumE += dE[i];
  return { c, a, up, ground: fin, dE, cut, fill: fil, worked, posts, metres, built, slope: built ? sumE / built : 0, cost: o.cost, soil: o.soil || 0 };
}
export const levelOf = (r, i, y = 0) => r.c[i] * DC + r.a[i] * DA * y, climbOf = (r, i) => r.a[i] * DA;

/* With cut and fill, best for cost: the soil price is moved until the soil dug, compacted, is
   the soil needed; past the price of soil brought in or taken away, some is. */
export async function digBest(o, tick = async () => {}) {
  const S = o.S, warm = o.last && o.soil != null, tol = r => 0.004 * Math.max(200, r.fill + Math.abs(o.extra || 0)), net = r => S.pack * r.cut - r.fill + (o.extra || 0);
  let lo = -S.away / S.pack, hi = S.bring, soil = warm ? o.soil : S.cut * 0.5, last = o.last, r = null;
  for (let k = 0; k < 10; k++) {
    r = solve({ ...o, soil, last }); last = { c: r.c, a: r.a }; await tick(0.25 + 0.05 * k);
    if (Math.abs(net(r)) < tol(r) || hi - lo < 0.02) break;
    if (net(r) > 0) hi = soil; else lo = soil;
    // From a close start the price moves in small steps first.
    soil = warm && k < 3 ? soil + (net(r) > 0 ? -1 : 1) * 0.4 * 2 ** k : (lo + hi) / 2; if (soil <= lo || soil >= hi) soil = (lo + hi) / 2;
  }
  return r;
}

/* Even blocks: every block of rows between roads gets one slope. All the planes are fitted
   together by least squares, and a seam wider than 0.3 m across a road is pulled closer until
   none is left (E8). blocks: [{ x0, y0, x1, y1, key: [i, j] }]. */
export function evenBlocks(o) {
  const { blocks, height, leave = 0.1 } = o, n = blocks.length, mid = blocks.map(b => [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2]), S = 100, rows = [];
  blocks.forEach((b, q) => { for (let i = 0; i < 9; i++) for (let j = 0; j < 7; j++) { const x = b.x0 + (b.x1 - b.x0) * i / 8, y = b.y0 + (b.y1 - b.y0) * j / 6; rows.push({ i: q, u: (x - mid[q][0]) / S, v: (y - mid[q][1]) / S, z: height(x, y), w: 1 }); } });
  // Seams: where two blocks face each other across one road.
  const key = new Map(blocks.map((b, i) => [b.key.join(), i])), seams = [], seam = (i, j, xa, ya, xb, yb) => seams.push({ i, j, a: [(xa - mid[i][0]) / S, (ya - mid[i][1]) / S], b: [(xb - mid[j][0]) / S, (yb - mid[j][1]) / S], w: 0 });
  blocks.forEach((b, i) => {
    const e = key.get([b.key[0] + 1, b.key[1]].join()), u = key.get([b.key[0], b.key[1] + 1].join());
    if (e != null) { const c = blocks[e], lo = Math.max(b.y0, c.y0), hi = Math.min(b.y1, c.y1); if (hi > lo && c.x0 - b.x1 < 25) for (const t of [0, 0.5, 1]) seam(i, e, b.x1, lo + (hi - lo) * t, c.x0, lo + (hi - lo) * t); }
    if (u != null) { const c = blocks[u], lo = Math.max(b.x0, c.x0), hi = Math.min(b.x1, c.x1); if (hi > lo && c.y0 - b.y1 < 25) for (const t of [0, 0.5, 1]) seam(i, u, lo + (hi - lo) * t, b.y1, lo + (hi - lo) * t, c.y0); }
  });
  const x = new Float64Array(3 * n), rhs = new Float64Array(3 * n), N = 3 * n; for (const r of rows) { rhs[3 * r.i] += r.z; rhs[3 * r.i + 1] += r.u * r.z; rhs[3 * r.i + 2] += r.v * r.z; } for (let i = 0; i < n; i++) x[3 * i] = rhs[3 * i] / 63;
  const mul = p => { const q = new Float64Array(N); for (const r of rows) { const k = 3 * r.i, t = p[k] + p[k + 1] * r.u + p[k + 2] * r.v; q[k] += t; q[k + 1] += t * r.u; q[k + 2] += t * r.v; } for (const s of seams) if (s.w) { const a = 3 * s.i, b = 3 * s.j, t = s.w * (p[a] + p[a + 1] * s.a[0] + p[a + 2] * s.a[1] - p[b] - p[b + 1] * s.b[0] - p[b + 2] * s.b[1]); q[a] += t; q[a + 1] += t * s.a[0]; q[a + 2] += t * s.a[1]; q[b] -= t; q[b + 1] -= t * s.b[0]; q[b + 2] -= t * s.b[1]; } return q; };
  const step = s => { const a = 3 * s.i, b = 3 * s.j; return Math.abs(x[a] + x[a + 1] * s.a[0] + x[a + 2] * s.a[1] - x[b] - x[b + 1] * s.b[0] - x[b + 2] * s.b[1]); }, gap = () => seams.reduce((m, s) => Math.max(m, step(s)), 0);
  for (let pass = 0; pass < 40; pass++) {
    // Conjugate gradients, from the last answer.
    const q = mul(x), r = rhs.map((v, i) => v - q[i]), p = r.slice(); let rr = r.reduce((a, v) => a + v * v, 0); const stop = 1e-10 * rhs.reduce((a, v) => a + v * v, 0) / 1e4;
    for (let i = 0; i < 400 && rr > stop; i++) { const Ap = mul(p), al = rr / p.reduce((a, v, j) => a + v * Ap[j], 0); let r2 = 0; for (let j = 0; j < N; j++) { x[j] += al * p[j]; r[j] -= al * Ap[j]; r2 += r[j] * r[j]; } const be = r2 / rr; rr = r2; for (let j = 0; j < N; j++) p[j] = r[j] + be * p[j]; }
    if (gap() <= 0.295) break; for (const s of seams) { const d = step(s); if (d > 0.24) s.w = Math.max(2, s.w * (1 + Math.min(1.5, d / 0.24 - 0.7))); }
  }
  return { planes: blocks.map((b, i) => ({ at: (X, Y) => x[3 * i] + x[3 * i + 1] * (X - mid[i][0]) / S + x[3 * i + 2] * (Y - mid[i][1]) / S, ax: x[3 * i + 1] / S, ay: x[3 * i + 2] / S })), gap: gap(), leave };
}
