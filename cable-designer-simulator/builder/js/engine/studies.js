/* Studies in time, on the mesh of the steady answer: a daily load, an emergency overload, a short
   circuit. */

import { zsolve as zs } from './sparse.js';

const TAU = 2 * Math.PI;

/* A day whose peak is 1 and whose mean is the load factor: one smooth peak at 18:00. */
export function dayCurve(lf, n = 24) {
  lf = Math.max(0.05, Math.min(1, lf)); const c = i => (1 + Math.cos(TAU * ((i + 0.5) * 24 / n - 18) / 24)) / 2;
  if (lf >= 0.5) return Array.from({ length: n }, (_, i) => 1 - 2 * (1 - lf) * (1 - c(i)));
  let a = 1, b = 200; const mean = p => { let s = 0; for (let i = 0; i < 288; i++) s += ((1 + Math.cos(TAU * i / 288)) / 2) ** p; return s / 288; };
  for (let i = 0; i < 50; i++) { const m = (a + b) / 2; if (mean(m) > lf) a = m; else b = m; } return Array.from({ length: n }, (_, i) => c(i) ** a);
}
const cvOf = S => e => S.C.regs[S.F.r[e]].cv;

/* Daily load. The day repeats, so each harmonic of the losses is solved once as a complex system and
   the temperatures of a settled day come out directly. find[c]: scale circuit c so that its hottest
   moment touches its limit. Returns the day at each conductor and harmonics at every node. */
export function daily(S, find, NH = 10, NT = 96) {
  const { C, th, F, doc } = S, { P, amb, doms } = C, nc = doc.circuits.length, w = TAU / 86400, cv = cvOf(S);
  const y = doc.circuits.map(c => { const v = c.curve && c.curve.length === 24 ? c.curve.map(Number) : dayCurve(c.lf, 24), m = Math.max(...v) || 1; return Array.from({ length: NT }, (_, i) => { const t = i * 24 / NT - 0.5, a = Math.floor(t), f = t - a; return ((1 - f) * v[(a + 24) % 24] + f * v[(a + 1) % 24]) / m; }); });
  // unit responses per circuit: mean, then harmonics
  const loss = S.loss, { b0, bc } = S.loads(loss), S0 = th.solve(b0, true), mean = bc.map(b => th.solve(Float64Array.from(b), false).u), Hm = bc.map(() => []), Ar = th.A, Aj = new Float64Array(Ar.length);
  const M = new Float64Array(Ar.length); for (const e of th.els) { const c = cv(e); for (let q = 36 * e; q < 36 * e + 36; q++) if (th.P.map[q] >= 0) M[th.P.map[q]] += c * F.M[q]; }
  for (let h = 1; h <= NH; h++) {
    for (let i = 0; i < M.length; i++) Aj[i] = h * w * M[i]; const f = th.P.factor(Ar, Aj), air = closeZ(S, f);
    bc.forEach((b, c) => { const r = Float64Array.from(b), j = new Float64Array(b.length); f.solve(r, j); air(r, j); Hm[c].push([r, j]); });
  }
  const el = P.flatMap((k, i) => k.dom.con.map(d => ({ i, d, ci: k.ci, lim: k.L.p.lim.c, els: doms[d].els }))), base = el.map(q => amb + th.meanEls(q.els, S0.u, true)), g0 = el.map(q => mean.map(u => th.meanEls(q.els, u, false))), gh = el.map(q => Hm.map(l => l.map(([r, j]) => [th.meanEls(q.els, r, false), th.meanEls(q.els, j, false)])));
  let x = doc.circuits.map((_, c) => S.on[c] ? 1 : 0), T, spec;
  for (let it = 0; it < 40; it++) {
    // loss of each circuit over the day, with its resistance at the temperature of the hour
    const s = y.map((v, c) => { const hot = T && el.findIndex(q => q.ci === c), a = hot >= 0 ? doms[el[hot].d].al : 0, ref = hot >= 0 ? S.T[el[hot].d] : 0; return v.map((q, t) => q * q * (T && hot >= 0 ? (1 + a * (T[hot][t] - 20)) / (1 + a * (ref - 20)) : 1)); });
    spec = s.map(v => { const o = [v.reduce((a, b) => a + b, 0) / NT]; for (let h = 1; h <= NH; h++) { let r = 0, j = 0; for (let t = 0; t < NT; t++) { const q = TAU * h * t / NT; r += v[t] * Math.cos(q); j -= v[t] * Math.sin(q); } o.push([2 * r / NT, 2 * j / NT]); } return o; });
    const part = el.map((_, n) => spec.map((sp, c) => Array.from({ length: NT }, (_, t) => { let v = sp[0] * g0[n][c]; for (let h = 1; h <= NH; h++) { const [gr, gj] = gh[n][c][h - 1], [sr, sj] = sp[h], q = TAU * h * t / NT, re = gr * sr - gj * sj, im = gr * sj + gj * sr; v += re * Math.cos(q) - im * Math.sin(q); } return v; })));
    const nT = part.map((pc, n) => Array.from({ length: NT }, (_, t) => base[n] + pc.reduce((a, v, c) => a + x[c] * v[t], 0))); let d = T ? Math.max(...nT.map((v, n) => Math.max(...v.map((z, t) => Math.abs(z - T[n][t]))))) : 99; T = nT;
    let ch = 0; doc.circuits.forEach((_, c) => { if (!find[c] || !S.on[c]) return; let f = Infinity; el.forEach((q, n) => { if (q.ci !== c) return; for (let t = 0; t < NT; t++) { const own = x[c] * part[n][c][t]; if (own > 1e-6) f = Math.min(f, (q.lim - (T[n][t] - own)) / own); } }); f = Math.max(1e-6, Math.min(4, f)); x[c] *= f; ch = Math.max(ch, Math.abs(f - 1)); });
    if (d < 0.005 && ch < 1e-5) break;
  }
  const I = S.I.map((v, c) => v * Math.sqrt(x[c])), full = [[new Float32Array(F.n)]]; full[0][0].set(S0.u.length ? th.full(sumOf(S0.u, mean, spec.map((s, c) => x[c] * s[0])), amb) : []);
  for (let h = 1; h <= NH; h++) { const r = new Float32Array(F.n), j = new Float32Array(F.n); Hm.forEach((l, c) => { const [sr, sj] = spec[c][h], [a, b] = l[h - 1]; for (let i = 0; i < a.length; i++) { const n = th.P.node[i]; r[n] += x[c] * (a[i] * sr - b[i] * sj); j[n] += x[c] * (a[i] * sj + b[i] * sr); } }); full.push([r, j]); }
  return { kind: 'day', I, NT, load: y, T: el.map((q, n) => ({ i: q.i, ci: q.ci, lim: q.lim, T: T[n] })), M: I.map((v, c) => S.I[c] ? v / S.I[c] : 0), harm: full };
}
const sumOf = (a, list, f) => { const o = Float64Array.from(a); list.forEach((u, c) => { for (let i = 0; i < o.length; i++) o[i] += f[c] * u[i]; }); return o; };
/* Closed air spaces in the complex system. */
function closeZ(S, f) {
  const th = S.th, n = th.cav.length; if (!n) return () => {};
  const resp = th.cav.map((_, j) => { const b = new Float64Array(th.P.n), c = new Float64Array(th.P.n); for (const q of th.films) if (q.cav === j) for (const i of q.edges) { const nd = th.nodes(i), L = th.len(i) * q.h; [1 / 6, 1 / 6, 4 / 6].forEach((v, a) => { const p = th.P.inv[nd[a]]; if (p >= 0) b[p] += L * v; }); } f.solve(b, c); return [b, c]; });
  const H = th.cav.map((c, j) => th.films.reduce((s, q) => s + (q.cav === j ? q.edges.reduce((a, i) => a + th.len(i), 0) * q.h : 0), 0) + (c.C || 0)), A = th.cav.map((_, i) => th.cav.map((_, j) => [th.flow0(i, resp[j][0], false) - (i === j ? H[i] : 0), th.flow0(i, resp[j][1], false)]));
  return (r, j) => { const t = zs(A, th.cav.map((_, i) => [-th.flow0(i, r, false), -th.flow0(i, j, false)])); t.forEach(([a, b], k) => { const [u, v] = resp[k]; for (let i = 0; i < r.length; i++) { r[i] += a * u[i] - b * v[i]; j[i] += a * v[i] + b * u[i]; } }); };
}

/* The rise of each circuit's cables when its losses are switched on at t = 0 and held: a second-order
   L-stable step (TR-BDF2), the step growing as the change slows. Rises per unit of steady loss. */
export function step(S, horizon) {
  const { C, th, F } = S, { P, doms } = C, cv = cvOf(S), { bc } = S.loads(S.loss), el = P.flatMap((k, i) => k.dom.con.map(d => ({ i, d, ci: k.ci, els: doms[d].els }))), ga = 2 - Math.SQRT2;
  const M = new Float64Array(th.A.length), K = Float64Array.from(th.A); for (const e of th.els) { const c = cv(e); for (let q = 36 * e; q < 36 * e + 36; q++) if (th.P.map[q] >= 0) M[th.P.map[q]] += c * F.M[q]; }
  const mul = (A, u) => { const { Ap, Ai, n } = th.P, o = new Float64Array(n); for (let j = 0; j < n; j++) for (let p = Ap[j]; p < Ap[j + 1]; p++) { const i = Ai[p]; o[i] += A[p] * u[j]; if (i !== j) o[j] += A[p] * u[i]; } return o; };
  let u = bc.map(b => new Float64Array(b.length)), t = 0, dt = Math.min(60, horizon / 50); const out = { t: [0], g: el.map(() => bc.map(() => [0])) }, inf = bc.map(b => th.solve(Float64Array.from(b), false).u), keepK = th.F, keepA = [th.air, th.Acav];
  while (t < horizon * 0.99999) {
    // (M + ga/2 dt K) for both stages: with ga = 2 - sqrt2 they share one matrix
    const a = ga / 2 * dt, A = new Float64Array(M.length); for (let i = 0; i < M.length; i++) A[i] = M[i] / a + K[i]; const f = th.P.factor(A); th.F = f; th.closeCavities();
    for (let s = 0; s < 6 && t < horizon * 0.99999; s++) {
      u = u.map((v, c) => { const mv = mul(M, v), kv = mul(K, v), r = new Float64Array(v.length); if (th.cav.length) { const T = airOf(th, v); th.cav.forEach((_, j) => { const b = filmLoad(th, j); for (let i = 0; i < r.length; i++) kv[i] -= T[j] * b[i]; }); } for (let i = 0; i < r.length; i++) r[i] = mv[i] / a - kv[i] + 2 * bc[c][i]; const z = th.solve(r, false).u;
        const q = new Float64Array(v.length), c1 = 1 / (ga * (2 - ga)), c2 = (1 - ga) ** 2 / (ga * (2 - ga)); for (let i = 0; i < q.length; i++) q[i] = c1 * z[i] - c2 * v[i]; const mq = mul(M, q), al = (1 - ga) / (2 - ga); for (let i = 0; i < q.length; i++) q[i] = mq[i] / (al * dt) + bc[c][i]; return th.solve(q, false).u; });
      t += dt; out.t.push(t); el.forEach((q, n) => u.forEach((v, c) => out.g[n][c].push(th.meanEls(q.els, v, false))));
    }
    dt = Math.min(dt * 2, horizon - t || dt, horizon / 12);
  }
  th.F = keepK; [th.air, th.Acav] = keepA; out.inf = el.map(q => inf.map(v => th.meanEls(q.els, v, false))); out.el = el.map(({ i, d, ci }) => ({ i, d, ci })); return out;
}
const filmLoad = (th, j) => { const b = new Float64Array(th.P.n); for (const q of th.films) if (q.cav === j) for (const i of q.edges) { const nd = th.nodes(i), L = th.len(i) * q.h; [1 / 6, 1 / 6, 4 / 6].forEach((v, a) => { const p = th.P.inv[nd[a]]; if (p >= 0) b[p] += L * v; }); } return b; };
const airOf = (th, u) => th.cav.map((c, j) => { const H = th.films.reduce((s, q) => s + (q.cav === j ? q.edges.reduce((a, i) => a + th.len(i), 0) * q.h : 0), 0) + (c.C || 0); return th.flow0(j, u, false) / H; });

/* Emergency overload of every circuit in service, starting settled at lf0 times its rating. Loss at the
   overload is taken with the resistance at the emergency limit, as IEC 60853-2 does. */
export function emergency(S, { lf0, over, hours, find }) {
  const { C, doc } = S, { P, doms, amb } = C, horizon = find === 'time' ? 60 * 86400 : hours * 3600, st = step(S, horizon), n = st.el.length;
  const lim = st.el.map(q => P[q.i].L.p.lim.e), Tn = st.el.map(q => S.T[q.d]), rise = st.el.map((_, k) => st.inf[k].reduce((a, v) => a + v, 0)), T0 = st.el.map((_, k) => Tn[k] - rise[k]), al = st.el.map(q => doms[q.d].al), rr = (k, T) => (1 + al[k] * (T - 20)) / (1 + al[k] * (Tn[k] - 20));
  const settle = (k, f) => { let T = Tn[k]; for (let i = 0; i < 50; i++) T = T0[k] + rise[k] * f * f * rr(k, T); return T; };
  const Ti = st.el.map((_, k) => settle(k, lf0)), g = st.el.map((_, k) => st.t.map((_, t) => st.g[k].reduce((a, v) => a + v[t], 0))), curve = (k, f) => st.t.map((_, t) => Ti[k] + g[k][t] * (f * f * rr(k, lim[k]) - lf0 * lf0 * rr(k, Ti[k])));
  if (find === 'time') {
    let hit = Infinity, who = 0; const T = st.el.map((_, k) => curve(k, over)); T.forEach((v, k) => { for (let i = 1; i < v.length; i++) if (v[i] >= lim[k]) { const f = (lim[k] - v[i - 1]) / (v[i] - v[i - 1] || 1), t = st.t[i - 1] + Math.max(0, f) * (st.t[i] - st.t[i - 1]); if (t < hit) { hit = t; who = k; } break; } });
    return { kind: 'emer', find, over, hours: hit === Infinity ? null : hit / 3600, t: st.t, T: st.el.map((q, k) => ({ i: q.i, ci: q.ci, lim: lim[k], T: T[k] })), who: st.el[who].i };
  }
  let f = Infinity, who = 0; for (let k = 0; k < n; k++) { const v = (lim[k] - Ti[k]) / g[k][g[k].length - 1], q = Math.sqrt(Math.max(0, (v + lf0 * lf0 * rr(k, Ti[k])) / rr(k, lim[k]))); if (q < f) { f = q; who = k; } }
  return { kind: 'emer', find, over: f, hours, t: st.t, T: st.el.map((q, k) => ({ i: q.i, ci: q.ci, lim: lim[k], T: curve(k, f) })), who: st.el[who].i };
}

/* Short circuit by IEC 60949: adiabatic, then with the heat that leaves during the fault. */
const KB = { cu: [226, 234.5], al: [148, 228], pb: [41, 230], steel: [78, 202], ss: [57, 1000], bronze: [180, 313] };
const XY = { xlpe: { cu: [0.41, 0.12], al: [0.57, 0.16] }, pe: { cu: [0.41, 0.12], al: [0.57, 0.16] }, epr: { cu: [0.38, 0.10], al: [0.52, 0.14] }, pvc: { cu: [0.29, 0.06], al: [0.40, 0.08] } };
const metalKey = m => m.rho > 5e-7 ? 'ss' : m.rho > 2e-7 ? 'pb' : m.rho > 1e-7 ? 'steel' : m.rho > 3e-8 ? 'bronze' : m.rho > 2.5e-8 ? 'al' : 'cu';
export function shortCircuit(cab, L, { tsc, ti, tf, ts }) {
  const go = (key, A, T0, T1, eps) => { const [K, b] = KB[key], ad = K * A * Math.sqrt(Math.log((T1 + b) / (T0 + b)) / tsc); return { A, T0, T1, ad: ad / 1000, eps, I: ad * eps / 1000 }; };
  const c = cab.con, T0 = ti ?? L.p.lim.c, T1 = tf ?? L.p.lim.sc, [X, Y] = (XY[cab.ins.mat] || { cu: [0.45, 0.14], al: [0.62, 0.20] })[c.mat], r = tsc / c.area, out = { con: go(c.mat, c.area, T0, T1, Math.sqrt(1 + X * Math.sqrt(r) + Y * r)), sh: null };
  const sl = [...L.core, ...L.outer].filter(q => q.key === 'ms' || q.key === 'sh'), T0s = ts ?? T0 - 15, T1s = Math.min(L.p.lim.sc, sl.some(q => metalKey(q.metal) === 'pb') ? 210 : 250);
  if (sl.length) { out.sh = { ad: 0, I: 0, parts: sl.map(q => { const k = metalKey(q.metal), d = q.wires ? q.wires.d : q.t || q.r1 - q.r0, s1 = q.cv * 1e6, r2 = 3.5, s2 = 2.4e6, Mf = 2 * Math.sqrt(s2 / r2) / (2 * s1 * d * 1e-3) * 0.7, m = Mf * Math.sqrt(tsc), e = 1 + 0.61 * m - 0.069 * m * m + 0.0043 * m ** 3; return { name: q.name, ...go(k, q.A, T0s, T1s, e) }; }) }; out.sh.parts.forEach(p => { out.sh.ad += p.ad; out.sh.I += p.I; }); }
  return out;
}
