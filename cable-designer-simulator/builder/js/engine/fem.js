/* Six-node triangles: numbering, element matrices, edges and fields read back at the nodes. */

const G = [[0.445948490915965, 0.223381589678011], [0.091576213509771, 0.109951743655322]], Q = [];
for (const [a, w] of G) Q.push([a, a, w], [1 - 2 * a, a, w], [a, 1 - 2 * a, w]);
const shape = (x, y, w) => { const l = 1 - x - y; return { w, N: [l * (2 * l - 1), x * (2 * x - 1), y * (2 * y - 1), 4 * l * x, 4 * x * y, 4 * l * y], dx: [1 - 4 * l, 4 * x - 1, 0, 4 * (l - x), 4 * y, -4 * y], dy: [1 - 4 * l, 0, 4 * y - 1, -4 * x, 4 * x, 4 * (l - y)] }; };
export const QP = Q.map(([x, y, w]) => shape(x, y, w));
const VX = [shape(0, 0, 0), shape(1, 0, 0), shape(0, 1, 0)];

export class Fem {
  constructor(mesh) {
    const nt = this.nt = mesh.r.length, np = mesh.p.length / 2, T = this.T = new Int32Array(nt * 6), E = new Map(); let n = np;
    const mx = [], my = [], ea = [], eb = [], el = [], er = [];
    for (let e = 0; e < nt; e++) {
      const v = [mesh.t[3 * e], mesh.t[3 * e + 1], mesh.t[3 * e + 2]]; T.set(v, 6 * e);
      for (let k = 0; k < 3; k++) {
        const i = v[k], j = v[(k + 1) % 3], key = i < j ? i * np + j : j * np + i; let q = E.get(key);
        if (q === undefined) { q = n - np; E.set(key, q); n++; ea.push(i); eb.push(j); el.push(e); er.push(-1); mx.push((mesh.p[2 * i] + mesh.p[2 * j]) / 2); my.push((mesh.p[2 * i + 1] + mesh.p[2 * j + 1]) / 2); } else er[q] = e;
        T[6 * e + 3 + k] = np + q;
      }
    }
    this.np = np; this.n = n; this.r = mesh.r; this.t = mesh.t; this.minAngle = mesh.minAngle;
    const X = this.X = new Float64Array(2 * n); X.set(mesh.p); for (let i = 0; i < mx.length; i++) { X[2 * (np + i)] = mx[i]; X[2 * (np + i) + 1] = my[i]; }
    this.edge = { a: Int32Array.from(ea), b: Int32Array.from(eb), el: Int32Array.from(el), er: Int32Array.from(er) };   // node np+i is the middle of edge i
    const K = this.K = new Float64Array(nt * 36), M = this.M = new Float64Array(nt * 36), b = this.b = new Float64Array(nt * 6), ar = this.area = new Float64Array(nt), geo = this.geo = new Float64Array(nt * 4), gx = new Float64Array(6), gy = new Float64Array(6);
    for (let e = 0; e < nt; e++) {
      const a = T[6 * e], c = T[6 * e + 1], d = T[6 * e + 2], x1 = X[2 * c] - X[2 * a], y1 = X[2 * c + 1] - X[2 * a + 1], x2 = X[2 * d] - X[2 * a], y2 = X[2 * d + 1] - X[2 * a + 1], D = x1 * y2 - x2 * y1;
      ar[e] = D / 2; geo[4 * e] = y2 / D; geo[4 * e + 1] = -y1 / D; geo[4 * e + 2] = -x2 / D; geo[4 * e + 3] = x1 / D;
      for (const s of QP) {
        const w = s.w * D / 2; for (let i = 0; i < 6; i++) { gx[i] = (s.dx[i] * y2 - s.dy[i] * y1) / D; gy[i] = (-s.dx[i] * x2 + s.dy[i] * x1) / D; b[6 * e + i] += w * s.N[i]; }
        for (let i = 0, q = 36 * e; i < 6; i++) for (let j = 0; j < 6; j++, q++) { K[q] += w * (gx[i] * gx[j] + gy[i] * gy[j]); M[q] += w * s.N[i] * s.N[j]; }
      }
    }
  }
  /* The stiffness of one element with a tensor [xx, xy, yy] in place of a number, added to out[at..]. */
  tensor(e, xx, xy, yy, out, at = 0) {
    const g = this.geo, q0 = 4 * e, A = this.area[e];
    for (const s of QP) for (let i = 0, q = at; i < 6; i++) {
      const ax = s.dx[i] * g[q0] + s.dy[i] * g[q0 + 1], ay = s.dx[i] * g[q0 + 2] + s.dy[i] * g[q0 + 3];
      for (let j = 0; j < 6; j++, q++) { const bx = s.dx[j] * g[q0] + s.dy[j] * g[q0 + 1], by = s.dx[j] * g[q0 + 2] + s.dy[j] * g[q0 + 3]; out[q] += s.w * A * (xx * ax * bx + xy * (ax * by + ay * bx) + yy * ay * by); }
    }
  }
  centre(e) { const T = this.T, X = this.X, a = T[6 * e], b = T[6 * e + 1], c = T[6 * e + 2]; return [(X[2 * a] + X[2 * b] + X[2 * c]) / 3, (X[2 * a + 1] + X[2 * b + 1] + X[2 * c + 1]) / 3]; }
  /* Gradient of a nodal field at the three corners of element e: [x0,y0,x1,y1,x2,y2]. */
  gradCorners(e, u, out) {
    const g = this.geo, q = 4 * e, T = this.T;
    for (let k = 0; k < 3; k++) { let a = 0, b = 0; const s = VX[k]; for (let i = 0; i < 6; i++) { const v = u[T[6 * e + i]]; a += s.dx[i] * v; b += s.dy[i] * v; } out[2 * k] = a * g[q] + b * g[q + 1]; out[2 * k + 1] = a * g[q + 2] + b * g[q + 3]; }
    return out;
  }
  gradAt(e, s, u) { const g = this.geo, q = 4 * e, T = this.T; let a = 0, b = 0; for (let i = 0; i < 6; i++) { const v = u[T[6 * e + i]]; a += s.dx[i] * v; b += s.dy[i] * v; } return [a * g[q] + b * g[q + 1], a * g[q + 2] + b * g[q + 3]]; }
  mean(els, u) { let s = 0, a = 0; for (const e of els) { a += this.area[e]; for (let i = 0; i < 6; i++) s += this.b[6 * e + i] * u[this.T[6 * e + i]]; } return s / a; }
}
/* An edge of three nodes: mass and load, times its length. Order: end, end, middle. */
export const EM = [4, -1, 2, -1, 4, 2, 2, 2, 16].map(v => v / 30), EB = [1 / 6, 1 / 6, 4 / 6];
