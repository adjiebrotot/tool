/* The magnetic field of the section, at one frequency or steady (f = 0).

   Unknown: the vector potential A along the cables, in rms phasors.
     div(nu grad A) = -J,   J = sigma (E - j w A) in solid metal,   J = I / area in fine wires,
   where E is the voltage drop per metre of that piece of metal. Pieces are then joined by circuits:
   what current a conductor carries, which sheaths are bonded together. */

import { QP } from './fem.js';
import { Pattern, zsolve } from './sparse.js';

const MU0 = 4e-7 * Math.PI, ONE = [1, 0], NIL = [0, 0];
const mul = (a, b) => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];

export class Magnetic {
  /* nu(e) -> null for air, a real number, or { rr, tt, c:[x,y] } complex tensor in radial and
     tangential directions about c (wire armour). centre, R: the outer circle. */
  constructor(fem, doms, mu, R) {
    this.fem = fem; this.doms = doms; const els = Array.from({ length: fem.nt }, (_, i) => i);
    this.P = new Pattern(fem.n, fem.T, 6, els, new Uint8Array(fem.n).fill(1)); this.R = R;
    const P = this.P, Kr = this.Kr = new Float64Array(P.nnz), Kj = this.Kj = new Float64Array(P.nnz); this.lossy = [];
    for (let e = 0; e < fem.nt; e++) {
      const m = mu(e), q0 = 36 * e;
      if (m === null || typeof m === 'number') { const v = 1 / (m || 1); for (let q = q0; q < q0 + 36; q++) if (P.map[q] >= 0) Kr[P.map[q]] += v * fem.K[q]; continue; }
      // B radial = dA/ds along the ring, so nu_r weighs the tangential gradient and nu_t the radial one
      const [x, y] = fem.centre(e), a = Math.atan2(y - m.c[1], x - m.c[0]), c = Math.cos(a), s = Math.sin(a), ten = k => [m.tt[k] * c * c + m.rr[k] * s * s, (m.tt[k] - m.rr[k]) * c * s, m.tt[k] * s * s + m.rr[k] * c * c];
      for (const [k, out] of [[0, Kr], [1, Kj]]) { const t = ten(k), b = new Float64Array(36); fem.tensor(e, ...t, b); for (let q = 0; q < 36; q++) if (P.map[q0 + q] >= 0) out[P.map[q0 + q]] += b[q]; }
      this.lossy.push([e, ten(1)]);
    }
    // the field of a balanced set of currents dies as 1/r, so on the outer circle dA/dn = -A/R
    const E = fem.edge, X = fem.X, n0 = fem.np;
    for (let i = 0; i < E.a.length; i++) if (E.er[i] < 0) { const nd = [E.a[i], E.b[i], n0 + i], L = Math.hypot(X[2 * nd[0]] - X[2 * nd[1]], X[2 * nd[0] + 1] - X[2 * nd[1] + 1]); for (let a = 0; a < 3; a++) for (let b = 0; b <= a; b++) { const p = P.slot(P.inv[nd[a]], P.inv[nd[b]]); Kr[p] += L / R / 30 * [4, -1, 4, 2, 2, 16][a * (a + 1) / 2 + b]; } }
    for (const d of doms) { d.Aφ = d.els.reduce((s, e) => s + fem.area[e], 0); const b = d.b = new Float64Array(P.n); for (const e of d.els) for (let i = 0; i < 6; i++) b[P.inv[fem.T[6 * e + i]]] += fem.b[6 * e + i]; d.nz = []; for (let i = 0; i < P.n; i++) if (b[i]) d.nz.push(i); }
  }

  /* sig[k]: the conductivity of piece k spread over its meshed area. Returns the responses to a unit
     of each piece's own unknown: E for solid metal, I for fine wires. */
  respond(f, sig) {
    const { fem, P, doms } = this, w = 2 * Math.PI * f, Ar = Float64Array.from(this.Kr), Aj = Float64Array.from(this.Kj);
    if (f > 0) doms.forEach((d, k) => { if (d.str) return; const s = w * MU0 * sig[k]; for (const e of d.els) for (let q = 36 * e; q < 36 * e + 36; q++) if (P.map[q] >= 0) Aj[P.map[q]] += s * fem.M[q]; });
    const F = P.factor(Ar, Aj), n = doms.length;
    const U = doms.map((d, k) => { const r = new Float64Array(P.n), j = new Float64Array(P.n), s = MU0 * (d.str ? 1 / d.Aφ : sig[k]); for (const i of d.nz) r[i] = s * d.b[i]; F.solve(r, j); return { r, j }; });
    // for each piece, E and I as sums over the unknowns
    const E = [], I = [];
    for (let k = 0; k < n; k++) {
      const d = doms[k], Er = [], Ir = [];
      for (let m = 0; m < n; m++) {
        let r = 0, j = 0; for (const i of d.nz) { r += d.b[i] * U[m].r[i]; j += d.b[i] * U[m].j[i]; }   // integral of A over the piece
        if (d.str) { const own = k === m ? 1 / (sig[k] * d.Aφ) : 0; Er.push([own - w * j / d.Aφ, w * r / d.Aφ]); Ir.push(k === m ? ONE : NIL); }
        else { Er.push(k === m ? ONE : NIL); Ir.push([(k === m ? sig[k] * d.Aφ : 0) + w * sig[k] * j, -w * sig[k] * r]); }
      }
      E.push(Er); I.push(Ir);
    }
    return { f, w, sig, U, E, I };
  }

  /* groups: [{ k: [pieces], I: [re, im] }]: the pieces share one voltage drop and carry I between
     them. cross: [{ sets: [[a],[b],[c]], L: [l1,l2,l3] }]: three sheaths transposed over three
     sections. Returns one solution per section, each with its weight. */
  circuit(R, groups, cross = []) {
    const n = this.doms.length, S = cross.length ? 3 : 1, N = n * S + (cross.length ? cross.reduce((a, c) => a + c.sets.length * 3, 0) : 0), A = [], b = [];
    const row = () => { const r = Array.from({ length: N }, () => [0, 0]); A.push(r); return r; };
    const put = (r, s, src, f) => { for (let m = 0; m < n; m++) { r[s * n + m][0] += f * src[m][0]; r[s * n + m][1] += f * src[m][1]; } };
    for (let s = 0; s < S; s++) for (const g of groups) {
      for (let i = 1; i < g.k.length; i++) { const r = row(); put(r, s, R.E[g.k[i]], 1); put(r, s, R.E[g.k[0]], -1); b.push(NIL); }
      const r = row(); for (const k of g.k) put(r, s, R.I[k], 1); b.push(g.I);
    }
    let at = n * S;   // unknowns v: the voltage drop of each position in each section
    for (const c of cross) {
      const id = (p, s) => at + s * 3 + p, tot = c.L[0] + c.L[1] + c.L[2];
      for (let s = 0; s < 3; s++) for (let p = 0; p < 3; p++) for (const k of c.sets[p]) { const r = row(); put(r, s, R.E[k], 1); r[id(p, s)][0] = -1; b.push(NIL); }
      // sheath q is at position (q+s)%3 in section s: its current is one and the same all the way
      for (let q = 0; q < 3; q++) for (let s = 1; s < 3; s++) { const r = row(); for (const k of c.sets[(q + s) % 3]) put(r, s, R.I[k], 1); for (const k of c.sets[q]) put(r, 0, R.I[k], -1); b.push(NIL); }
      // the ends are joined: the drops over the whole length agree, and the currents sum to nothing
      for (let q = 1; q < 3; q++) { const r = row(); for (let s = 0; s < 3; s++) { r[id((q + s) % 3, s)][0] += c.L[s] / tot; r[id(s, s)][0] -= c.L[s] / tot; } b.push(NIL); }
      { const r = row(); for (let q = 0; q < 3; q++) for (const k of c.sets[q]) put(r, 0, R.I[k], 1); b.push(NIL); }
      at += 9;
    }
    const x = zsolve(A, b), out = [];
    for (let s = 0; s < S; s++) out.push({ x: x.slice(s * n, s * n + n), weight: S === 1 ? 1 : cross.reduce((a, c) => a + c.L[s] / (c.L[0] + c.L[1] + c.L[2]), 0) / cross.length });
    return out;
  }

  /* Field and losses of one solution. */
  field(R, sol) {
    const { fem, P, doms } = this, ar = new Float64Array(fem.n), aj = new Float64Array(fem.n), n = doms.length;
    for (let m = 0; m < n; m++) { const [xr, xj] = sol.x[m], u = R.U[m]; if (!xr && !xj) continue; for (let i = 0; i < P.n; i++) { const q = P.node[i]; ar[q] += u.r[i] * xr - u.j[i] * xj; aj[q] += u.r[i] * xj + u.j[i] * xr; } }
    const E = R.E.map(r => r.reduce((s, z, m) => { const t = mul(z, sol.x[m]); return [s[0] + t[0], s[1] + t[1]]; }, [0, 0])), I = R.I.map(r => r.reduce((s, z, m) => { const t = mul(z, sol.x[m]); return [s[0] + t[0], s[1] + t[1]]; }, [0, 0]));
    const loss = doms.map((d, k) => {
      if (d.str || R.f === 0) return (I[k][0] ** 2 + I[k][1] ** 2) / (R.sig[k] * d.Aφ);
      let p = 0; const [er, ej] = E[k];
      for (const e of d.els) for (const s of QP) { let r = er, j = ej; for (let i = 0; i < 6; i++) { const q = fem.T[6 * e + i]; r += R.w * aj[q] * s.N[i]; j -= R.w * ar[q] * s.N[i]; } p += s.w * fem.area[e] * R.sig[k] * (r * r + j * j); }
      return p;
    });
    // hysteresis: w * Im(nu) * |B|^2, where the reluctivity is complex
    const hyst = new Map(); if (R.f > 0) for (const [e, t] of this.lossy) { let p = 0; for (const s of QP) for (const u of [ar, aj]) { const [x, y] = fem.gradAt(e, s, u); p += s.w * fem.area[e] * (t[0] * x * x + 2 * t[1] * x * y + t[2] * y * y); } hyst.set(fem.r[e], (hyst.get(fem.r[e]) || 0) + R.w / MU0 * p); }
    return { ar, aj, E, I, loss, hyst };
  }
  /* |B| (T, rms) at the three corners of every element. */
  B(ar, aj) {
    const { fem } = this, out = new Float32Array(fem.nt * 3), g = new Float64Array(6), h = new Float64Array(6);
    for (let e = 0; e < fem.nt; e++) { fem.gradCorners(e, ar, g); if (aj) fem.gradCorners(e, aj, h); for (let k = 0; k < 3; k++) out[3 * e + k] = Math.sqrt(g[2 * k] ** 2 + g[2 * k + 1] ** 2 + h[2 * k] ** 2 + h[2 * k + 1] ** 2); }
    return out;
  }
}
/* Reluctivity of a ring of round steel wires: steel and gap in series round the ring, side by side
   across it. mur is the steel's permeability, ang its loss angle, p the share of the ring that is steel. */
export function wireNu(mur, ang, p) {
  const a = ang * Math.PI / 180, inv = [Math.cos(a) / mur, Math.sin(a) / mur];         // 1/mu = (1/mur) e^{+j ang}
  const mr = [p * mur * Math.cos(a) + 1 - p, -p * mur * Math.sin(a)], d = mr[0] ** 2 + mr[1] ** 2;
  return { tt: [p * inv[0] + 1 - p, p * inv[1]], rr: [mr[0] / d, -mr[1] / d] };
}
