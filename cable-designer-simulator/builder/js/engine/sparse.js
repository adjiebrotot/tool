/* Sparse symmetric systems for the finite element matrices: the pattern of the factor and an LDL'
   factorisation with real or complex values (complex symmetric, not Hermitian, which is what a
   time-harmonic field gives). The factorisation is up-looking, along the elimination tree. */

import { amd } from './vendor/amd.js';

/* The pattern of a finite element system: element e joins the nodes conn[e*k .. e*k+k-1], and
   use[node] says which nodes are unknowns. Elements not in `els` are left out. The entry of
   element matrix (e,i,j) goes to value slot map[e*k*k + i*k + j], or -1. Extra pairs of nodes
   (edges with a film on them) are always inside an element, so they need no slot of their own. */
export class Pattern {
  constructor(nn, conn, k, els, use) {
    const inv = this.inv = new Int32Array(nn).fill(-1);
    let n = 0; const id = [];
    for (const e of els) for (let i = 0; i < k; i++) { const a = conn[e * k + i]; if (use[a] && inv[a] < 0) { inv[a] = n++; id.push(a); } }
    // adjacency, by counting then a marker sweep
    const cnt = new Int32Array(n + 1);
    for (const e of els) for (let i = 0; i < k; i++) { const a = inv[conn[e * k + i]]; if (a >= 0) cnt[a + 1]++; }
    for (let i = 0; i < n; i++) cnt[i + 1] += cnt[i];
    const inc = new Int32Array(cnt[n]), at = cnt.slice();
    for (const e of els) for (let i = 0; i < k; i++) { const a = inv[conn[e * k + i]]; if (a >= 0) inc[at[a]++] = e; }
    const Cp = new Int32Array(n + 1); let Ci = new Int32Array(Math.max(64, n * 16)), nz = 0; const mk = new Int32Array(n).fill(-1);
    for (let a = 0; a < n; a++) {
      Cp[a] = nz; mk[a] = a;
      for (let p = cnt[a]; p < cnt[a + 1]; p++) for (let j = 0, e = inc[p]; j < k; j++) {
        const b = inv[conn[e * k + j]];
        if (b >= 0 && mk[b] !== a) { mk[b] = a; if (nz === Ci.length) { const t = new Int32Array(nz * 2); t.set(Ci); Ci = t; } Ci[nz++] = b; }
      }
    }
    Cp[n] = nz;
    const perm = n > 2 ? amd(n, Cp, Ci) : Int32Array.from({ length: n }, (_, i) => i), pinv = new Int32Array(n);
    for (let i = 0; i < n; i++) pinv[perm[i]] = i;
    // upper part of the permuted matrix, by columns: rows i <= column j
    const Ap = new Int32Array(n + 1);
    for (let a = 0; a < n; a++) { const r = pinv[a]; let c = 1; for (let p = Cp[a]; p < Cp[a + 1]; p++) if (pinv[Ci[p]] < r) c++; Ap[r + 1] = c; }
    for (let i = 0; i < n; i++) Ap[i + 1] += Ap[i];
    const Ai = new Int32Array(Ap[n]);
    for (let a = 0; a < n; a++) { const r = pinv[a]; let q = Ap[r]; Ai[q++] = r; for (let p = Cp[a]; p < Cp[a + 1]; p++) { const s = pinv[Ci[p]]; if (s < r) Ai[q++] = s; } Ai.subarray(Ap[r], Ap[r + 1]).sort(); }
    this.n = n; this.Ap = Ap; this.Ai = Ai;
    this.node = Int32Array.from(perm, p => id[p]);           // unknown -> mesh node
    for (let i = 0; i < nn; i++) if (inv[i] >= 0) inv[i] = pinv[inv[i]];   // mesh node -> unknown
    const kk = k * k, map = this.map = new Int32Array((conn.length / k) * kk).fill(-1);
    for (const e of els) for (let i = 0; i < k; i++) { const a = inv[conn[e * k + i]]; if (a < 0) continue; for (let j = 0; j < k; j++) { const b = inv[conn[e * k + j]]; if (b >= 0 && b <= a) map[e * kk + i * k + j] = this.slot(b, a); } }
    // elimination tree and column counts of L
    const par = this.par = new Int32Array(n).fill(-1), fl = new Int32Array(n), Ln = new Int32Array(n);
    for (let c = 0; c < n; c++) { fl[c] = c; for (let p = Ap[c]; p < Ap[c + 1]; p++) { let i = Ai[p]; while (i !== c && fl[i] !== c) { if (par[i] === -1) par[i] = c; Ln[i]++; fl[i] = c; i = par[i]; } } }
    const Lp = this.Lp = new Int32Array(n + 1); for (let i = 0; i < n; i++) Lp[i + 1] = Lp[i] + Ln[i];
  }
  get nnz() { return this.Ap[this.n]; }
  slot(i, j) { if (i > j) [i, j] = [j, i]; let l = this.Ap[j], h = this.Ap[j + 1]; while (l < h) { const m = (l + h) >> 1; if (this.Ai[m] < i) l = m + 1; else h = m; } return l; }

  /* Numeric LDL'. Ar (and Aj for a complex matrix) hold the values by slot. */
  factor(Ar, Aj) { return Aj ? this.zfactor(Ar, Aj) : this.rfactor(Ar); }
  rfactor(Ar) {
    const { n, Ap, Ai, par, Lp } = this, Li = new Int32Array(Lp[n]), Lx = new Float64Array(Lp[n]), D = new Float64Array(n), Y = new Float64Array(n),
      nz = new Int32Array(n), fl = new Int32Array(n).fill(-1), st = new Int32Array(n), pt = new Int32Array(n);
    for (let k = 0; k < n; k++) {
      let top = n; fl[k] = k;
      for (let p = Ap[k]; p < Ap[k + 1]; p++) { let i = Ai[p], m = 0; Y[i] = Ar[p]; for (; i !== k && fl[i] !== k; i = par[i]) { pt[m++] = i; fl[i] = k; } while (m > 0) st[--top] = pt[--m]; }
      let d = Y[k]; Y[k] = 0;
      for (; top < n; top++) {
        const i = st[top], y = Y[i]; Y[i] = 0; const b = Lp[i], e = b + nz[i];
        for (let p = b; p < e; p++) Y[Li[p]] -= Lx[p] * y;
        const l = y / D[i]; d -= l * y; Li[e] = k; Lx[e] = l; nz[i]++;
      }
      if (!(Math.abs(d) > 0)) throw new Error('singular'); D[k] = d;
    }
    return { real: true, solve(b) {
      for (let j = 0; j < n; j++) { const v = b[j]; if (v !== 0) for (let p = Lp[j]; p < Lp[j + 1]; p++) b[Li[p]] -= Lx[p] * v; }
      for (let j = 0; j < n; j++) b[j] /= D[j];
      for (let j = n - 1; j >= 0; j--) { let s = b[j]; for (let p = Lp[j]; p < Lp[j + 1]; p++) s -= Lx[p] * b[Li[p]]; b[j] = s; }
      return b;
    } };
  }
  zfactor(Ar, Aj) {
    const { n, Ap, Ai, par, Lp } = this, z = Lp[n], Li = new Int32Array(z), Lr = new Float64Array(z), Lj = new Float64Array(z),
      Dr = new Float64Array(n), Dj = new Float64Array(n), Yr = new Float64Array(n), Yj = new Float64Array(n),
      nz = new Int32Array(n), fl = new Int32Array(n).fill(-1), st = new Int32Array(n), pt = new Int32Array(n);
    for (let k = 0; k < n; k++) {
      let top = n; fl[k] = k;
      for (let p = Ap[k]; p < Ap[k + 1]; p++) { let i = Ai[p], m = 0; Yr[i] = Ar[p]; Yj[i] = Aj[p]; for (; i !== k && fl[i] !== k; i = par[i]) { pt[m++] = i; fl[i] = k; } while (m > 0) st[--top] = pt[--m]; }
      let dr = Yr[k], dj = Yj[k]; Yr[k] = 0; Yj[k] = 0;
      for (; top < n; top++) {
        const i = st[top], yr = Yr[i], yj = Yj[i]; Yr[i] = 0; Yj[i] = 0; const b = Lp[i], e = b + nz[i];
        for (let p = b; p < e; p++) { const q = Li[p], a = Lr[p], c = Lj[p]; Yr[q] -= a * yr - c * yj; Yj[q] -= a * yj + c * yr; }
        const g = Dr[i], h = Dj[i], d = g * g + h * h, lr = (yr * g + yj * h) / d, lj = (yj * g - yr * h) / d;
        dr -= lr * yr - lj * yj; dj -= lr * yj + lj * yr; Li[e] = k; Lr[e] = lr; Lj[e] = lj; nz[i]++;
      }
      if (!(Math.abs(dr) + Math.abs(dj) > 0)) throw new Error('singular'); Dr[k] = dr; Dj[k] = dj;
    }
    return { real: false, solve(br, bj) {
      for (let j = 0; j < n; j++) { const vr = br[j], vj = bj[j]; if (vr !== 0 || vj !== 0) for (let p = Lp[j]; p < Lp[j + 1]; p++) { const i = Li[p], a = Lr[p], c = Lj[p]; br[i] -= a * vr - c * vj; bj[i] -= a * vj + c * vr; } }
      for (let j = 0; j < n; j++) { const g = Dr[j], h = Dj[j], d = g * g + h * h, a = br[j], c = bj[j]; br[j] = (a * g + c * h) / d; bj[j] = (c * g - a * h) / d; }
      for (let j = n - 1; j >= 0; j--) { let r = br[j], q = bj[j]; for (let p = Lp[j]; p < Lp[j + 1]; p++) { const i = Li[p], a = Lr[p], c = Lj[p], x = br[i], y = bj[i]; r -= a * x - c * y; q -= a * y + c * x; } br[j] = r; bj[j] = q; }
    } };
  }
}

/* Small dense complex system A x = b by elimination with row exchange. A[i][j] = [re, im]. */
export function zsolve(A, b) {
  const n = b.length, M = A.map((r, i) => [...r.map(z => [z[0], z[1]]), [b[i][0], b[i][1]]]);
  for (let c = 0; c < n; c++) {
    let p = c; for (let r = c + 1; r < n; r++) if (Math.hypot(...M[r][c]) > Math.hypot(...M[p][c])) p = r;
    [M[c], M[p]] = [M[p], M[c]];
    const [g, h] = M[c][c], d = g * g + h * h;
    if (!(d > 0)) throw new Error('singular circuit');
    for (let r = c + 1; r < n; r++) {
      const [x, y] = M[r][c]; if (x === 0 && y === 0) continue;
      const fr = (x * g + y * h) / d, fj = (y * g - x * h) / d;
      for (let k = c; k <= n; k++) { const [u, v] = M[c][k]; M[r][k][0] -= fr * u - fj * v; M[r][k][1] -= fr * v + fj * u; }
    }
  }
  const x = Array.from({ length: n }, () => [0, 0]);
  for (let r = n - 1; r >= 0; r--) {
    let [s, t] = M[r][n];
    for (let k = r + 1; k < n; k++) { s -= M[r][k][0] * x[k][0] - M[r][k][1] * x[k][1]; t -= M[r][k][0] * x[k][1] + M[r][k][1] * x[k][0]; }
    const [g, h] = M[r][r], d = g * g + h * h; x[r] = [(s * g + t * h) / d, (t * g - s * h) / d];
  }
  return x;
}
export function rsolve(A, b) { return zsolve(A.map(r => r.map(v => [v, 0])), b.map(v => [v, 0])).map(z => z[0]); }
