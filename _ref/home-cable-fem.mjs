// The heat map on the Cable Designer's home card, solved here and pasted into home-anim.js as paths,
// so the page draws a real finite element result and computes nothing.
//   node _ref/home-cable-fem.mjs        prints [mesh, [bands after 1st, 2nd, 3rd, 4th step]] for the card
// Linear triangles on an irregular mesh, graded to the cables; backfill, soil and cable each with its own
// thermal resistivity; the sides and the bottom hold the image-method temperature of the same sources.
// Units are the card's canvas, doubled and rounded (the card draws them at half scale).
const X0 = -20, X1 = 140, Y0 = 45, Y1 = 340;
const CABLES = [[41, 84, 11, 1], [30, 103.5, 11, 1], [52.5, 103.5, 11, 1], [94, 99, 8.5, 1.05]];   // x, y, radius, heat
const TRENCH = [[13, 45], [19, 121], [66, 121], [72, 45]];
const LEVELS = [27, 34, 42, 50, 58, 66, 74, 81];
let seed = 11;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const near = (x, y) => Math.min(...CABLES.map(c => Math.hypot(x - c[0], y - c[1]) - c[2]));
const size = (x, y) => 4.6 + 0.3 * Math.max(0, near(x, y));

// Points: fixed ones on the box, the trench and the cables, then free ones no closer than the local size
const P = [], fixed = [];
const add = (x, y, f) => { P.push([x, y]); fixed.push(f); };
for (const [a, b] of [[[X0, Y0], [X1, Y0]], [[X1, Y0], [X1, Y1]], [[X1, Y1], [X0, Y1]], [[X0, Y1], [X0, Y0]]]) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]); let s = 0;
  while (s < L - 4) { const x = a[0] + (b[0] - a[0]) * s / L, y = a[1] + (b[1] - a[1]) * s / L; add(x, y, 1); s += Math.min(size(x, y) * (0.85 + 0.3 * rnd()), 40); }
}
for (const [x, y, r] of CABLES) { add(x, y, 1); const n = Math.round(r * 1.1), f = rnd() * 6; for (let i = 0; i < n; i++) add(x + r * Math.cos(f + i * 2 * Math.PI / n), y + r * Math.sin(f + i * 2 * Math.PI / n), 1); }
for (let i = 0; i < 3; i++) for (let s = 1; s < 9; s++) {
  const [a, b] = [TRENCH[i], TRENCH[i + 1]], x = a[0] + (b[0] - a[0]) * s / 9, y = a[1] + (b[1] - a[1]) * s / 9;
  if (near(x, y) > 2.5 && P.every(q => Math.hypot(q[0] - x, q[1] - y) > 0.8 * size(x, y))) add(x, y, 1);
}
for (let k = 0; k < 60000; k++) {
  const x = X0 + (X1 - X0) * rnd(), y = Y0 + (Y1 - Y0) * rnd() ** 1.6, h = size(x, y);
  if (near(x, y) > 0.55 * h && x > X0 + h * .5 && x < X1 - h * .5 && y > Y0 + h * .5 && y < Y1 - h * .5 && P.every(q => Math.hypot(q[0] - x, q[1] - y) > 0.86 * h)) add(x, y, 0);
}

function delaunay() {
  const n = P.length, Q = P.concat([[-2000, -2000], [2400, -2000], [60, 3000]]);
  let T = [[n, n + 1, n + 2]];
  const inside = (t, p) => {
    const [a, b, c] = t.map(i => [Q[i][0] - p[0], Q[i][1] - p[1]]), q = v => v[0] * v[0] + v[1] * v[1];
    const d = q(a) * (b[0] * c[1] - c[0] * b[1]) - q(b) * (a[0] * c[1] - c[0] * a[1]) + q(c) * (a[0] * b[1] - b[0] * a[1]);
    const o = (Q[t[1]][0] - Q[t[0]][0]) * (Q[t[2]][1] - Q[t[0]][1]) - (Q[t[2]][0] - Q[t[0]][0]) * (Q[t[1]][1] - Q[t[0]][1]);
    return d * Math.sign(o) > 1e-9;
  };
  for (let i = 0; i < n; i++) {
    const bad = T.filter(t => inside(t, Q[i])), E = new Map();
    for (const t of bad) for (let k = 0; k < 3; k++) { const a = t[k], b = t[(k + 1) % 3], key = Math.min(a, b) + '_' + Math.max(a, b); E.has(key) ? E.delete(key) : E.set(key, [a, b]); }
    T = T.filter(t => !bad.includes(t)).concat([...E.values()].map(([a, b]) => [a, b, i]));
  }
  const area = t => (P[t[1]][0] - P[t[0]][0]) * (P[t[2]][1] - P[t[0]][1]) - (P[t[2]][0] - P[t[0]][0]) * (P[t[1]][1] - P[t[0]][1]);
  return T.filter(t => t.every(i => i < n)).map(t => area(t) < 0 ? [t[0], t[2], t[1]] : t).filter(t => area(t) > 0.5);
}
let T = delaunay();
for (let k = 0; k < 2; k++) {                       // one light smoothing a round: tidy, still irregular
  const sum = P.map(() => [0, 0, 0]);
  for (const t of T) for (const a of t) for (const b of t) if (a !== b) { sum[a][0] += P[b][0]; sum[a][1] += P[b][1]; sum[a][2]++; }
  P.forEach((q, i) => { if (!fixed[i]) { q[0] += 0.5 * (sum[i][0] / sum[i][2] - q[0]); q[1] += 0.5 * (sum[i][1] / sum[i][2] - q[1]); } });
  T = delaunay();
}

// Conductivity: cable, backfill, soil that dries towards the surface
const inTrench = (x, y) => y < 121 && x > 13 + (y - 44) * 6 / 77 && x < 72 - (y - 44) * 6 / 77;
const cond = (x, y) => near(x, y) < 0 ? 0.9 : inTrench(x, y) ? 1.5 : 0.8;
const n = P.length, K = P.map(() => new Map()), M = new Float64Array(n), F = new Float64Array(n);
const put = (i, j, v) => K[i].set(j, (K[i].get(j) || 0) + v);
for (const t of T) {
  const [a, b, c] = t.map(i => P[i]), A = ((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])) / 2;
  const B = [b[1] - c[1], c[1] - a[1], a[1] - b[1]], C = [c[0] - b[0], a[0] - c[0], b[0] - a[0]];
  const k = cond((a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3);
  for (let i = 0; i < 3; i++) { M[t[i]] += A / 3; for (let j = 0; j < 3; j++) put(t[i], t[j], k * (B[i] * B[j] + C[i] * C[j]) / (4 * A)); }
}
const Q = 58;
for (const c of CABLES) F[P.findIndex(p => p[0] === c[0] && p[1] === c[1])] = Q * c[3];
const image = (x, y) => CABLES.reduce((s, c) => s + Q * c[3] / (2 * Math.PI * 0.95) * Math.log(Math.hypot(x - c[0], y + c[1] - 2 * Y0) / Math.hypot(x - c[0], y - c[1])), 0);
const edge = P.map(([x, y]) => x < X0 + .01 || x > X1 - .01 || y < Y0 + .01 || y > Y1 - .01);
function solve(prev, dt, share) {                    // one backward Euler step, Gauss-Seidel
  const u = prev.slice();
  P.forEach(([x, y], i) => { if (edge[i]) u[i] = y < Y0 + .01 ? 0 : share ** (1 + Math.max(0, y - 90) / 45) * image(x, y); });   // heat reaches the deep edge later
  for (let it = 0; it < 3000; it++) for (let i = 0; i < n; i++) if (!edge[i]) {
    let s = F[i] + M[i] / dt * prev[i], d = M[i] / dt;
    for (const [j, v] of K[i]) j === i ? d += v : s -= v * u[j];
    u[i] = s / d;
  }
  return u;
}
// The conductor node of a point source peaks far above its cable: hold it at the cable's own surface mean
const cap = u => { const w = u.slice(); CABLES.forEach(c => { const i = P.findIndex(p => p[0] === c[0] && p[1] === c[1]); const ring = P.map((p, j) => [Math.abs(Math.hypot(p[0] - c[0], p[1] - c[1]) - c[2]), j]).filter(q => q[0] < .01); w[i] = Math.max(...ring.map(q => u[q[1]])) + 6; }); return w; };
let u = new Float64Array(n);
const shots = [];
for (const [dt, share] of [[90, .02], [420, .15], [2200, .5], [1e9, 1]]) { u = solve(u, dt, share); shots.push(cap(u)); }
const top = Math.max(...shots[3]), scale = 70 / top;

const R = v => Math.round(v * 2);
const rel = q => { let s = 'M' + q[0][0] + ' ' + q[0][1]; for (let i = 1; i < q.length; i++) { const x = q[i][0] - q[i - 1][0], y = q[i][1] - q[i - 1][1]; s += (i === 1 ? 'l' : x < 0 ? '' : ' ') + x + (y < 0 ? '' : ' ') + y; } return s; };
function band(w, L) {                                // the region hotter than L: clip each triangle, drop the shared edges
  const E = new Map(), k = p => R(p[0]) + ' ' + R(p[1]);
  for (const t of T) {
    const q = [];
    for (let i = 0; i < 3; i++) {
      const a = t[i], b = t[(i + 1) % 3], A = 20 + w[a] * scale, B = 20 + w[b] * scale;
      if (A >= L) q.push(P[a]);
      if (A >= L !== B >= L) { const f = a < b ? (L - A) / (B - A) : 1 - (L - B) / (A - B), s = f; q.push([P[a][0] + (P[b][0] - P[a][0]) * s, P[a][1] + (P[b][1] - P[a][1]) * s]); }
    }
    q.forEach((p, i) => { const a = k(p), b = k(q[(i + 1) % q.length]); if (a === b) return; const back = E.get(b + '|' + a); if (back) E.delete(b + '|' + a); else E.set(a + '|' + b, [a, b]); });
  }
  const next = new Map(); for (const [a, b] of E.values()) next.set(a, (next.get(a) || []).concat(b));
  let out = '';
  for (const start of [...next.keys()]) while (next.get(start)?.length) {
    const loop = [start]; let at = next.get(start).pop();
    while (at !== start && next.get(at)?.length) { loop.push(at); at = next.get(at).pop(); }
    let q = loop.map(s => s.split(' ').map(Number));
    const area = q.reduce((s, p, i) => { const r = q[(i + 1) % q.length]; return s + p[0] * r[1] - r[0] * p[1]; }, 0) / 2;
    if (Math.abs(area) < 30) continue;
    // A point almost on the line between its neighbours says nothing at this size
    for (let i = 0; i < q.length && q.length > 4;) { const a = q[(i + q.length - 1) % q.length], b = q[i], c = q[(i + 1) % q.length], L2 = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1; Math.abs((c[0] - a[0]) * (b[1] - a[1]) - (c[1] - a[1]) * (b[0] - a[0])) / L2 < 0.9 ? q.splice(i, 1) : i++; }
    out += rel(q) + 'z';
  }
  return out;
}
const bands = shots.map(w => LEVELS.map(L => band(w, L)).filter(Boolean));

// The mesh as a few long strokes, without the edges the cables hide
const adj = new Map(), link = (a, b) => adj.set(a, (adj.get(a) || new Set()).add(b));
for (const t of T) for (let i = 0; i < 3; i++) { const a = t[i], b = t[(i + 1) % 3]; if (near((P[a][0] + P[b][0]) / 2, (P[a][1] + P[b][1]) / 2) > -.3 && !(edge[a] && edge[b])) { link(a, b); link(b, a); } }
let mesh = '', edges = 0;
for (;;) {
  const odd = [...adj].filter(([, s]) => s.size), start = (odd.find(([, s]) => s.size % 2) || odd[0])?.[0];
  if (start === undefined) break;
  const q = [start]; let a = start;
  while (adj.get(a).size) { const b = [...adj.get(a)].sort((x, y) => adj.get(y).size - adj.get(x).size)[0]; adj.get(a).delete(b); adj.get(b).delete(a); q.push(b); a = b; edges++; }
  mesh += rel(q.map(i => P[i].map(R)));
}
console.error(n + ' nodes, ' + T.length + ' elements, ' + edges + ' edges drawn; mesh ' + mesh.length + ' B, bands ' + bands.map(b => b.length + ':' + b.join('').length).join(' ') + '; cables at ' + CABLES.map(c => (20 + scale * shots[3][P.findIndex(p => p[0] === c[0] && p[1] === c[1])]).toFixed(0)));
console.log(JSON.stringify([mesh, bands]));
