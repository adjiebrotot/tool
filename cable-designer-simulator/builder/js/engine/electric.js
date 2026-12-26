/* The electric field inside the cables: electrostatic for alternating voltage, and for direct voltage
   the field that the leakage current sets up, where the insulation conducts more when it is hot and
   when it is stressed: sigma = s0 exp(a T + b |E|). */

import { Pattern } from './sparse.js';

export function electric(S, only = null) {
  const { F, C } = S, E = new Float32Array(F.nt * 3), V = new Float32Array(F.n).fill(NaN), out = [], g = new Float64Array(6), h = new Float64Array(6);
  C.P.forEach((k, ci) => {
    if (only !== null && ci !== only) return;
    const p = k.L.p, dc = k.c.sys === 'dc', cores = k.c.cores, own = ['is', 'wb', 'ms', 'sh', 'ij'], U = p.U0, phase = c => dc ? [cores > 1 ? (c ? -1 : 1) : k.ph ? -1 : 1, 0] : cores === 2 ? [c ? -0.866 : 0.866, 0] : cores === 1 ? [1, 0] : c > 2 ? [0, 0] : [Math.cos(2 * Math.PI * c / 3), -Math.sin(2 * Math.PI * c / 3)];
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
    if (!ground.some(r => r.part === 'is' || r.part === 'ms' || r.part === 'sh' || r.part === 'arm') && cores === 1) for (const r of ground) if (r.part !== 'air') void r;
    const use = new Uint8Array(F.n).fill(1); for (const n of fix.keys()) use[n] = 0; const P = new Pattern(F.n, F.T, 6, els, use), of = new Map(); for (const r of live) for (const e of r.els) of.set(e, eps.get(r));
    const two = !dc && cores > 2, solve = kOf => {
      const A = new Float64Array(P.nnz), b = new Float64Array(P.n), c = new Float64Array(P.n);
      for (const e of els) { const v = kOf(e); for (let q = 0; q < 36; q++) { const s = P.map[36 * e + q], z = v * F.K[36 * e + q]; if (s >= 0) A[s] += z; else { const a = P.inv[F.T[6 * e + (q / 6 | 0)]], n = F.T[6 * e + q % 6]; if (a >= 0 && P.inv[n] < 0) { const f = fix.get(n); b[a] -= z * f[0]; c[a] -= z * f[1]; } } } }
      const f = P.factor(A); f.solve(b); if (two) f.solve(c); const u = new Float64Array(F.n), w = new Float64Array(F.n); for (const [n, z] of fix) { u[n] = z[0]; w[n] = z[1]; } for (let i = 0; i < P.n; i++) { u[P.node[i]] = b[i]; w[P.node[i]] = c[i]; } return [u, w];
    };
    let [u, w] = P.n ? solve(e => of.get(e)) : [new Float64Array(F.n), new Float64Array(F.n)];
    if (dc && P.n) { const ln = new Map(els.map(e => [e, 0])); for (let it = 0; it < 40; it++) { let d = 0; for (const e of els) { F.gradCorners(e, u, g); const m = (Math.hypot(g[0], g[1]) + Math.hypot(g[2], g[3]) + Math.hypot(g[4], g[5])) / 3 / 1000, T = S.Tf ? (S.Tf[F.T[6 * e]] + S.Tf[F.T[6 * e + 1]] + S.Tf[F.T[6 * e + 2]]) / 3 : 20, v = p.sa * T + p.sb * m, o = ln.get(e), n = it ? o + 0.6 * (v - o) : v; d = Math.max(d, Math.abs(n - o)); ln.set(e, n); } const c0 = Math.min(...ln.values()); [u, w] = solve(e => Math.exp(Math.min(60, ln.get(e) - c0))); if (d < 1e-4) break; } }
    let mx = 0, at = null, lo = Infinity; const insE = new Set(live.filter(r => r.part === 'ins').flatMap(r => r.els));
    for (const e of els) { F.gradCorners(e, u, g); if (two) F.gradCorners(e, w, h); for (let v = 0; v < 3; v++) { const m = Math.sqrt(g[2 * v] ** 2 + g[2 * v + 1] ** 2 + (two ? h[2 * v] ** 2 + h[2 * v + 1] ** 2 : 0)) / 1000; E[3 * e + v] = m; if (insE.has(e)) { if (m > mx) { mx = m; at = F.T[6 * e + v]; } } } for (let i = 0; i < 6; i++) { const n = F.T[6 * e + i]; V[n] = two ? Math.hypot(u[n], w[n]) : u[n]; } }
    for (const [n, z] of fix) V[n] = dc || cores < 3 ? z[0] : Math.hypot(...z);
    // the field along a radius of the first core: inner and outer edge of the insulation
    const ins = k.regs.find(([, q]) => q.key === 'ins')[0], o = k.L.cores[0], cx = k.x + o.x / 1000, cy = -k.d + o.y / 1000, q = k.L.core.find(z => z.key === 'ins'); let ri = [0, 0], ro = [0, 0];
    if (!k.L.S) for (const e of C.regs[ins].els) for (let v = 0; v < 3; v++) { const n = F.T[6 * e + v], d = Math.hypot(F.X[2 * n] - cx, F.X[2 * n + 1] - cy) * 1000; if (d < q.r0 * 1.004) { ri[0] += E[3 * e + v]; ri[1]++; } else if (d > q.r1 * 0.997) { ro[0] += E[3 * e + v]; ro[1]++; } }
    out[ci] = { id: k.id, max: mx, inner: ri[1] ? ri[0] / ri[1] : null, outer: ro[1] ? ro[0] / ro[1] : null, at: at === null ? null : [F.X[2 * at], F.X[2 * at + 1]], inv: dc && ri[1] && ro[0] / ro[1] > ri[0] / ri[1] };
  });
  return { E, V, cables: out };
}
