/* The heat a long round pipe gives to the seabed, worked out without the tool: the soil between the
   pipe and the seabed is mapped onto a strip (bipolar coordinates), where Laplace's equation is solved
   by finite differences. Lengths in radii of the pipe, conductivity of the soil 1.

   HR: depth of the pipe's centre over its radius.  Bp = Uw R / k of the wall.  Bg = h R / k of the film
   on the seabed (Infinity: held at the temperature of the sea).  Returns q / (k dT) per metre. */

function strip(J0, J1, dx, W, ny, Bp, Bg) {
  const nx = J1.length, m = ny + 1, n = nx * m, dy = W / ny, A = Array.from({ length: m + 1 }, () => new Float64Array(n)), b = new Float64Array(n);   // A[k][i]: entry (i, i - k)
  const link = (p, q, g) => { A[0][p] += g; A[0][q] += g; A[q - p][q] -= g; };
  for (let i = 0; i < nx; i++) {
    const ex = i === 0 || i === nx - 1 ? 0.5 : 1;
    for (let j = 0; j < m; j++) { if (j < ny) link(i * m + j, i * m + j + 1, ex * dx / dy); if (i < nx - 1) link(i * m + j, (i + 1) * m + j, (j === 0 || j === ny ? 0.5 : 1) * dy / dx); }
    const s = ex * dx * J1[i] * Bp; A[0][i * m + ny] += s; b[i * m + ny] += s; A[0][i * m] += Math.min(1e12, ex * dx * J0[i] * Math.min(Bg, 1e12));
  }
  for (let i = 0; i < n; i++) for (let k = Math.min(m, i); k >= 0; k--) { let s = A[k][i]; const j = i - k; for (let q = Math.min(m - k, j); q > 0; q--) s -= A[k + q][i] * A[q][j]; A[k][i] = k ? s / A[0][j] : Math.sqrt(s); }
  for (let i = 0; i < n; i++) { let s = b[i]; for (let k = 1; k <= Math.min(m, i); k++) s -= A[k][i] * b[i - k]; b[i] = s / A[0][i]; }
  for (let i = n - 1; i >= 0; i--) { let s = b[i]; for (let k = 1; k <= Math.min(m, n - 1 - i); k++) s -= A[k][i + k] * b[i + k]; b[i] = s / A[0][i]; }
  let q = 0; for (let i = 0; i < nx; i++) q += (i === 0 || i === nx - 1 ? 0.5 : 1) * dx * J1[i] * Bp * (1 - b[i * m + ny]); return 2 * q;   // the other half is its mirror image
}
export function soilHeat(HR, Bp, Bg = Infinity, nx = 500, ny = 40) {
  if (HR > 1) { const al = Math.acosh(HR), a = Math.sinh(al), dx = Math.PI / nx, t = Array.from({ length: nx + 1 }, (_, i) => i * dx); return strip(t.map(v => a / Math.max(1e-12, 1 - Math.cos(v))), t.map(v => a / (Math.cosh(al) - Math.cos(v))), dx, al, ny, Bp, Bg); }
  const tb = Math.acos(HR), a = Math.sin(tb), L = 16, dx = L / nx, t = Array.from({ length: nx + 1 }, (_, i) => i * dx); return strip(t.map(v => a / Math.max(1e-12, Math.cosh(v) - 1)), t.map(v => a / (Math.cosh(v) - Math.cos(tb))), dx, tb, ny, Bp, Bg);
}
