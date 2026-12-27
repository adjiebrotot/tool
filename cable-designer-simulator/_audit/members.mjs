/* The members of a support (rungs, brackets, cross-arms) solved another way than engine/support.js does:
   as sources on their own surface, in steps, by a system of complex equations. */
const MU0 = 4e-7 * Math.PI, mul = (a, b) => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]], div = (a, b) => { const m = b[0] ** 2 + b[1] ** 2; return [(a[0] * b[0] + a[1] * b[1]) / m, (a[1] * b[0] - a[0] * b[1]) / m]; };
function solve(A, b) {
  const n = b.length; for (let i = 0; i < n; i++) {
    let p = i; for (let r = i + 1; r < n; r++) if (Math.hypot(...A[r][i]) > Math.hypot(...A[p][i])) p = r; [A[i], A[p]] = [A[p], A[i]]; [b[i], b[p]] = [b[p], b[i]];
    for (let r = i + 1; r < n; r++) { const f = div(A[r][i], A[i][i]); if (!f[0] && !f[1]) continue; for (let c = i; c < n; c++) { const v = mul(f, A[i][c]); A[r][c] = [A[r][c][0] - v[0], A[r][c][1] - v[1]]; } const v = mul(f, b[i]); b[r] = [b[r][0] - v[0], b[r][1] - v[1]]; }
  }
  const x = new Array(n); for (let i = n - 1; i >= 0; i--) { let s = b[i]; for (let c = i + 1; c < n; c++) { const v = mul(A[i][c], x[c]); s = [s[0] - v[0], s[1] - v[1]]; } x[i] = div(s, A[i][i]); } return x;
}
/* tanh(z) / z with z = (1 + j) a, by its partial fractions */
export function slab(mu, rho, t, f) { const a2 = (t / 2) ** 2 * Math.PI * f * MU0 * mu / rho; let r = [0, 0]; for (let n = 0; n < 4000; n++) { const q = div([2, 0], [((n + 0.5) * Math.PI) ** 2, 2 * a2]); r = [r[0] + q[0], r[1] + q[1]]; } return [mu * r[0], -mu * r[1]]; }
/* The heat of a bar of radius a in a field H0 along it (A/m rms, [re, im] at even steps): its flux leaks out as rings of
   magnetic charge, which push back. m: its complex permeability [re, -im], A: its metal, w: angular frequency. W/m by step. */
export function bar({ L, a, A, m, w, H0 }) {
  const n = H0.length, h = L / n, M = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => [i === j ? 1 : 0, 0])), x = i => (i + 0.5) * h, back = (p, q) => (p - q) / (4 * Math.PI * Math.hypot(p - q, a) ** 3), c = [(m[0] - 1) * A, -m[1] * A];
  // the charge between two steps is the drop of the magnetisation there: ring n + 1 of them, ends included
  for (let i = 0; i < n; i++) for (let e = 0; e <= n; e++) { const g = back(x(i), e * h); for (const [j, s] of [[e - 1, 1], [e, -1]]) if (j >= 0 && j < n) { M[i][j][0] -= s * c[0] * g; M[i][j][1] -= s * c[1] * g; } }
  return solve(M, H0.map(v => [...v])).map(H => w * MU0 * m[1] * A * (H[0] ** 2 + H[1] ** 2));
}
/* The heat of a long strip of width b and sheet conductance s in an even field B through it (T rms), its own field
   counted, W/m */
export function strip({ b, s, w, B }) {
  const n = 160, h = b / n, y = i => -b / 2 + (i + 0.5) * h, M = Array.from({ length: n + 1 }, () => Array.from({ length: n + 1 }, () => [0, 0])), r = [];
  for (let i = 0; i < n; i++) { for (let j = 0; j < n; j++) { const d = Math.abs(y(i) - y(j)), g = d ? Math.log(d) : Math.log(h / 2) - 1; M[i][j] = [i === j ? 1 / s : 0, -w * MU0 / (2 * Math.PI) * g * h]; } M[i][n] = [-1, 0]; M[n][i] = [h, 0]; r.push([0, w * B * y(i)]); } r.push([0, 0]);   // the last line: no net current
  return solve(M, r).slice(0, n).reduce((q, K) => q + (K[0] ** 2 + K[1] ** 2) / s * h, 0);
}
