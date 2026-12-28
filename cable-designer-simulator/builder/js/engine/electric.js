/* The electric field inside the cables: electrostatic for alternating voltage, and for direct voltage
   the field that the leakage current sets up, where the insulation conducts more when it is hot and
   when it is stressed: sigma = s0 exp(a T + b |E|). */

import { QP } from './fem.js';
import { Pattern, rsolve } from './sparse.js';

export function electric(S) {
  const { F, C } = S, E = new Float32Array(F.nt * 3), V = new Float32Array(F.n).fill(NaN), out = [], g = new Float64Array(6), h = new Float64Array(6);
  C.P.forEach((k, ci) => {
    const p = k.L.p, dc = k.c.sys === 'dc', cores = k.c.cores, own = ['is', 'wb', 'ms', 'wave', 'sh', 'ij'], U = p.U0, phase = c => dc ? [cores > 1 ? (c ? -1 : 1) : k.ph ? -1 : 1, 0] : cores === 2 ? [c ? -0.866 : 0.866, 0] : cores === 1 ? [1, 0] : c > 2 ? [0, 0] : [Math.cos(2 * Math.PI * c / 3), -Math.sin(2 * Math.PI * c / 3)];
    // which elements hold the field, which hold a voltage
    const hot = [], live = [], eps = new Map(), ground = []; const ring = k.L.outer.findIndex(q => q.metal);
    for (const [r, q] of k.regs) {
      const reg = C.regs[r], isOut = reg.core === null || (cores === 1 && k.L.outer.includes(q));
      if (q.key === 'con' || q.key === 'tape' || q.key === 'cs' || q.key === 'duct') hot.push([reg, phase(reg.core || 0)]);
      else if (q.key === 'ins' || q.key === 'belt') { live.push(reg); eps.set(reg, p.eps); }
      else if (own.includes(q.key) && (!isOut || q.metal)) ground.push(reg);
      else if (cores > 1 && !(k.L.core.some(z => z.key === 'is'))) { const i = k.L.outer.indexOf(q); if (ring >= 0 ? i < ring : true) { live.push(reg); eps.set(reg, q.key === 'jk' ? 3 : 3.5); } else ground.push(reg); }
      else ground.push(reg);
    }
    const fix = new Map(), els = live.flatMap(r => r.els); for (const r of ground) for (const e of r.els) for (let i = 0; i < 6; i++) fix.set(F.T[6 * e + i], [0, 0]); if (!ground.length) for (const i of S.surf[ci]) for (const n of [F.edge.a[i], F.edge.b[i], F.np + i]) fix.set(n, [0, 0]);
    for (const [r, z] of hot) for (const e of r.els) for (let i = 0; i < 6; i++) fix.set(F.T[6 * e + i], [z[0] * U, z[1] * U]);
    const use = new Uint8Array(F.n).fill(1); for (const n of fix.keys()) use[n] = 0; const P = new Pattern(F.n, F.T, 6, els, use), of = new Map(); for (const r of live) for (const e of r.els) of.set(e, eps.get(r));
    const two = !dc && cores > 2, solve = put => {   // put(e, q): entry q of the element's 6 by 6 matrix
      const A = new Float64Array(P.nnz), b = new Float64Array(P.n), c = new Float64Array(P.n);
      for (const e of els) { const m = put(e); for (let q = 0; q < 36; q++) { const s = P.map[36 * e + q]; if (s >= 0) A[s] += m[q]; else { const a = P.inv[F.T[6 * e + (q / 6 | 0)]], n = F.T[6 * e + q % 6]; if (a >= 0 && P.inv[n] < 0) { const f = fix.get(n); b[a] -= m[q] * f[0]; c[a] -= m[q] * f[1]; } } } }
      const f = P.factor(A); f.solve(b); if (two) f.solve(c); const u = new Float64Array(F.n), w = new Float64Array(F.n); for (const [n, z] of fix) { u[n] = z[0]; w[n] = z[1]; } for (let i = 0; i < P.n; i++) { u[P.node[i]] = b[i]; w[P.node[i]] = c[i]; } return [u, w];
    }, km = new Float64Array(36), plain = e => { const v = of.get(e); for (let q = 0; q < 36; q++) km[q] = v * F.K[36 * e + q]; return km; };
    let [u, w] = P.n ? solve(plain) : [new Float64Array(F.n), new Float64Array(F.n)];
    if (dc && P.n) {   // the conductivity at every integration point, until it and the field agree
      const nq = QP.length, ln = new Float64Array(els.length * nq), at = new Map(els.map((e, i) => [e, i * nq]));
      for (let it = 0; it < 60; it++) {
        let d = 0, lo = Infinity; els.forEach((e, i) => QP.forEach((s, j) => { let T = 0; if (S.Tf) for (let v = 0; v < 6; v++) T += s.N[v] * S.Tf[F.T[6 * e + v]]; else T = 20; const E = Math.hypot(...F.gradAt(e, s, u)) / 1000, v = p.sa * T + p.sb * E, o = ln[i * nq + j], n = it ? o + 0.6 * (v - o) : v; d = Math.max(d, Math.abs(n - o)); ln[i * nq + j] = n; lo = Math.min(lo, n); }));
        if (it && d < 1e-4) break;
        [u, w] = solve(e => { km.fill(0); const g = F.geo, q0 = 4 * e, i = at.get(e); QP.forEach((s, j) => { const v = s.w * F.area[e] * Math.exp(Math.min(60, ln[i + j] - lo)), ax = [], ay = []; for (let a = 0; a < 6; a++) { ax.push(s.dx[a] * g[q0] + s.dy[a] * g[q0 + 1]); ay.push(s.dx[a] * g[q0 + 2] + s.dy[a] * g[q0 + 3]); } for (let a = 0, q = 0; a < 6; a++) for (let b = 0; b < 6; b++, q++) km[q] += v * (ax[a] * ax[b] + ay[a] * ay[b]); }); return km; });
      }
    }
    let mx = 0, at = null; const insE = new Set(live.filter(r => r.part === 'ins').flatMap(r => r.els));
    for (const e of els) { F.gradCorners(e, u, g); if (two) F.gradCorners(e, w, h); for (let v = 0; v < 3; v++) { const m = Math.sqrt(g[2 * v] ** 2 + g[2 * v + 1] ** 2 + (two ? h[2 * v] ** 2 + h[2 * v + 1] ** 2 : 0)) / 1000; E[3 * e + v] = m; if (insE.has(e)) { if (m > mx) { mx = m; at = F.T[6 * e + v]; } } } for (let i = 0; i < 6; i++) { const n = F.T[6 * e + i]; V[n] = two ? Math.hypot(u[n], w[n]) : u[n]; } }
    for (const [n, z] of fix) V[n] = dc || cores < 3 ? z[0] : Math.hypot(...z);
    // along a radius of a round core: E r is smooth in r, so a cubic through the inner points of all
    // elements gives the edges far better than the corners of the drawn polygon do
    const q = k.L.core.find(z => z.key === 'ins'); let prof = null;
    if (!k.L.S) {
      const o = k.L.cores[0], cx = k.x + o.x / 1000, cy = -k.d + o.y / 1000, A = Array.from({ length: 4 }, () => [0, 0, 0, 0]), y = [0, 0, 0, 0], N = r => { const t = (2 * r - q.r0 - q.r1) / (q.r1 - q.r0); return [1, t, t * t, t * t * t]; };
      for (const e of C.regs[k.regs.find(([, z]) => z.key === 'ins')[0]].els) for (const s of QP) { let x = -cx, z = -cy; for (let i = 0; i < 6; i++) { const n = F.T[6 * e + i]; x += s.N[i] * F.X[2 * n]; z += s.N[i] * F.X[2 * n + 1]; } const r = Math.hypot(x, z) * 1000; if (r < q.r0 * 1.004 || r > q.r1 * 0.996) continue; const a = F.gradAt(e, s, u), m = Math.sqrt(a[0] ** 2 + a[1] ** 2 + (two ? F.gradAt(e, s, w).reduce((t, v) => t + v * v, 0) : 0)) / 1000 * r, v = N(r), g = s.w * F.area[e]; for (let i = 0; i < 4; i++) { y[i] += g * v[i] * m; for (let j = 0; j < 4; j++) A[i][j] += g * v[i] * v[j]; } }
      const c = rsolve(A, y); prof = Array.from({ length: 21 }, (_, i) => { const r = q.r0 + (q.r1 - q.r0) * i / 20; return [r, N(r).reduce((t, v, j) => t + v * c[j], 0) / r]; });
    }
    if (prof && (cores === 1 || k.L.core.some(z => z.key === 'is'))) mx = Math.max(...prof.map(z => z[1]));
    out[ci] = { id: k.id, max: mx, inner: prof ? prof[0][1] : null, outer: prof ? prof[20][1] : null, prof, at: at === null ? null : [F.X[2 * at], F.X[2 * at + 1]], inv: !!(dc && prof && prof[20][1] > prof[0][1]) };
  });
  return { E, V, cables: out };
}
