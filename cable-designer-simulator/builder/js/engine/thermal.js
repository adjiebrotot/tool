/* Heat in the section. Unknown: temperature above the ambient. Conduction in everything solid; films
   where a surface meets air or water; closed air spaces (a trough, a tunnel) as one temperature each. */

import { QP, EM, EB } from './fem.js';
import { Pattern, rsolve } from './sparse.js';

export class Thermal {
  /* regs[r]: { th, k | [kr, kt, c] }.  fixed: Map(node -> rise) for held temperatures.
     edges: [{ i: edge index, film, ... }] surfaces with a film; far: { x, y, R } outer circle, where
     the heat of a source and its image dies as a dipole, so dT/dn = -T/R. */
  constructor(fem, regs, { fixed, far, films, cav }) {
    this.fem = fem; this.regs = regs; this.films = films; this.cav = cav || []; this.fixed = fixed;
    const els = this.els = []; for (let e = 0; e < fem.nt; e++) if (regs[fem.r[e]].th) els.push(e);
    const use = new Uint8Array(fem.n).fill(1); for (const i of fixed.keys()) use[i] = 0;
    this.P = new Pattern(fem.n, fem.T, 6, els, use); this.far = far; this.anis = new Map();
    for (const e of els) { const k = regs[fem.r[e]].k; if (Array.isArray(k)) { const [x, y] = fem.centre(e), a = Math.atan2(y - k[2][1], x - k[2][0]), c = Math.cos(a), s = Math.sin(a), b = new Float64Array(36); fem.tensor(e, k[0] * c * c + k[1] * s * s, (k[0] - k[1]) * c * s, k[0] * s * s + k[1] * c * c, b); this.anis.set(e, b); } }
  }
  nodes(i) { const E = this.fem.edge; return [E.a[i], E.b[i], this.fem.np + i]; }
  len(i) { const { X, edge: E } = this.fem; return Math.hypot(X[2 * E.a[i]] - X[2 * E.b[i]], X[2 * E.a[i] + 1] - X[2 * E.b[i] + 1]); }

  /* kOf(e): conductivity of an isotropic element now. h on each film is film.h. mass: extra capacity
     per element over the time step, for transients. */
  factor(kOf, mass) {
    const { fem, P } = this, A = new Float64Array(P.nnz), b0 = new Float64Array(P.n), T = fem.T, tf = this.fixed;
    const put = (a, c, v) => { const p = P.inv[a], q = P.inv[c]; if (p >= 0 && q >= 0) { if (q <= p) A[P.slot(p, q)] += v; } else if (p >= 0) b0[p] -= v * (tf.get(c) || 0); };
    this.kNow = new Float64Array(fem.nt);
    for (const e of this.els) {
      const an = this.anis.get(e), k = an ? 1 : kOf(e), m = mass ? mass(e) : 0, q0 = 36 * e; this.kNow[e] = an ? 0 : k;
      for (let q = 0; q < 36; q++) { const v = (an ? an[q] : k * fem.K[q0 + q]) + (m ? m * fem.M[q0 + q] : 0), s = P.map[q0 + q]; if (s >= 0) A[s] += v; else { const a = T[6 * e + (q / 6 | 0)], c = T[6 * e + q % 6]; if (P.inv[a] >= 0 && P.inv[c] < 0) b0[P.inv[a]] -= (an ? an[q] : k * fem.K[q0 + q]) * (tf.get(c) || 0); } }
    }
    for (const f of this.films) for (const i of f.edges) { const nd = this.nodes(i), L = this.len(i) * f.h; for (let a = 0; a < 3; a++) for (let c = 0; c < 3; c++) put(nd[a], nd[c], L * EM[3 * a + c]); }
    if (this.far) for (const i of this.far.edges) { const nd = this.nodes(i), k = kOf(fem.edge.el[i]), L = this.len(i) * k / this.far.R; for (let a = 0; a < 3; a++) for (let c = 0; c < 3; c++) put(nd[a], nd[c], L * EM[3 * a + c]); }
    this.F = P.factor(A); this.b0 = b0; this.A = A; this.closeCavities();
    return this;
  }
  /* The response of each closed air space to a degree of its own air, and what couples them. */
  closeCavities() {
    const { cav, films } = this; this.air = []; if (!cav.length) return;
    this.air = cav.map((_, j) => { const b = new Float64Array(this.P.n); for (const f of films) if (f.cav === j) for (const i of f.edges) { const nd = this.nodes(i), L = this.len(i) * f.h; for (let a = 0; a < 3; a++) if (this.P.inv[nd[a]] >= 0) b[this.P.inv[nd[a]]] += L * EB[a]; } return this.F.solve(b); });
    const H = cav.map((_, j) => films.reduce((s, f) => s + (f.cav === j ? f.edges.reduce((a, i) => a + this.len(i), 0) * f.h : 0), 0));
    this.Acav = cav.map((c, i) => cav.map((_, j) => this.flow0(i, this.air[j], false) - (i === j ? H[i] : 0)));
    cav.forEach((c, i) => { const g = -this.Acav[i][i]; c.C = c.Cav > 0 ? g / (Math.exp(Math.min(700, g * c.L / c.Cav)) - 1) : 0; this.Acav[i][i] -= c.C; });
  }
  zero() { return new Float64Array(this.P.n); }
  /* Heat of density q (W/m3), a number or a function of place, over elements. */
  heat(b, els, q) {
    const { fem, P } = this, T = fem.T, X = fem.X;
    if (typeof q === 'number') { for (const e of els) for (let i = 0; i < 6; i++) { const p = P.inv[T[6 * e + i]]; if (p >= 0) b[p] += q * fem.b[6 * e + i]; } return b; }
    for (const e of els) for (const s of QP) { let x = 0, y = 0; for (let i = 0; i < 6; i++) { x += s.N[i] * X[2 * T[6 * e + i]]; y += s.N[i] * X[2 * T[6 * e + i] + 1]; } const v = q(x, y) * s.w * fem.area[e]; for (let i = 0; i < 6; i++) { const p = P.inv[T[6 * e + i]]; if (p >= 0) b[p] += v * s.N[i]; } }
    return b;
  }
  /* The constant part: films to surroundings that are not at the ambient, sunshine, held nodes. */
  constant(b) {
    for (let i = 0; i < b.length; i++) b[i] += this.b0[i];
    for (const f of this.films) if (f.cav === undefined || f.sun) for (const i of f.edges) { const nd = this.nodes(i), L = this.len(i) * ((f.cav === undefined ? f.h * (f.rise || 0) : 0) + (f.sun || 0)); for (let a = 0; a < 3; a++) { const p = this.P.inv[nd[a]]; if (p >= 0) b[p] += L * EB[a]; } }
    return b;
  }
  /* Solve, closing the air spaces: their air settles where what they gain they also lose. isConst adds
     the inlet air of a ventilated one. Returns { u, air: [rise of each space] }. */
  solve(b, isConst) {
    const u = this.F.solve(b); if (!this.cav.length) return { u, air: [] };
    const t = rsolve(this.Acav, this.cav.map((c, i) => -this.flow0(i, u, isConst) - (isConst ? c.C * (c.rise || 0) : 0)));
    t.forEach((v, j) => { if (v) for (let i = 0; i < u.length; i++) u[i] += v * this.air[j][i]; });
    return { u, air: t };
  }
  /* Heat given to air space j by its surfaces at rise u, with its air at the ambient. */
  flow0(j, u, isConst) { let s = 0; for (const f of this.films) if (f.cav === j) for (const i of f.edges) { const nd = this.nodes(i), L = this.len(i) * f.h; for (let a = 0; a < 3; a++) { const p = this.P.inv[nd[a]]; s += L * EB[a] * (p >= 0 ? u[p] : isConst ? this.fixed.get(nd[a]) || 0 : 0); } } return s; }
  meanEls(els, u, isConst) { const { fem, P } = this; let s = 0, a = 0; for (const e of els) { a += fem.area[e]; for (let i = 0; i < 6; i++) { const n = fem.T[6 * e + i], p = P.inv[n]; s += fem.b[6 * e + i] * (p >= 0 ? u[p] : isConst ? this.fixed.get(n) || 0 : 0); } } return s / a; }
  meanEdges(edges, u, isConst) { let s = 0, L = 0; for (const i of edges) { const nd = this.nodes(i), l = this.len(i); L += l; for (let a = 0; a < 3; a++) { const p = this.P.inv[nd[a]]; s += l * EB[a] * (p >= 0 ? u[p] : isConst ? this.fixed.get(nd[a]) || 0 : 0); } } return s / L; }
  full(u, amb) { const { fem, P } = this, o = new Float64Array(fem.n).fill(NaN); for (const e of this.els) for (let i = 0; i < 6; i++) { const n = fem.T[6 * e + i], p = P.inv[n]; o[n] = amb + (p >= 0 ? u[p] : this.fixed.get(n) || 0); } return o; }
}

/* IEC 60287-2-1, Table 2: h = Z / De^g + E for cables in still air. h2t and h3t, two and three side by side on a
   sheet with no openings, are not in it: they take the 0.8 that a wall leaves one cable of the same table. */
const AIR = { one: [0.21, 3.94, 0.60], h2: [0.21, 2.35, 0.50], tre: [0.96, 1.25, 0.20], h3: [0.62, 1.95, 0.25], v2: [1.42, 0.86, 0.25], v2s: [0.75, 2.80, 0.30], v3: [1.61, 0.42, 0.20], v3s: [1.31, 2.00, 0.20], wall1: [1.69, 0.63, 0.25], wallt: [0.94, 0.79, 0.20], h2t: [0.17, 1.88, 0.50], h3t: [0.50, 1.56, 0.25] };
/* How a cable stands among the others in the same air: which row of the table it takes. mount: what holds them
   ('wall', or 'tray' for a sheet with no openings; anything else leaves the air free). */
export function airRow(list, k, mount) {
  const tray = mount === 'tray', wall = tray || mount === 'wall', a = list[k], D = a.De, seen = new Set([k]), q = [k];
  while (q.length) { const i = q.pop(); list.forEach((b, j) => { if (!seen.has(j) && Math.hypot(b.x - list[i].x, b.y - list[i].y) < (b.De + list[i].De) / 2 + 0.1 * D) { seen.add(j); q.push(j); } }); }
  const g = [...seen].map(i => list[i]), xs = Math.max(...g.map(c => c.x)) - Math.min(...g.map(c => c.x)), ys = Math.max(...g.map(c => c.y)) - Math.min(...g.map(c => c.y));
  if (g.length === 1) {
    if (wall) return 'wall1';
    const above = list.filter((b, j) => j !== k && Math.abs(b.x - a.x) < 0.5 * D && Math.abs(b.y - a.y) < 4.5 * D).length;
    return above >= 2 ? 'v3s' : above === 1 ? 'v2s' : 'one';
  }
  if (xs < 0.3 * D * g.length && ys > xs) return g.length === 2 ? 'v2' : 'v3';
  if (ys < 0.3 * D) return (g.length === 2 ? 'h2' : 'h3') + (tray ? 't' : '');
  return wall ? 'wallt' : 'tre';
}
/* The film on a cable in air, W/m2K at this surface rise. Wind: Churchill and Bernstein across the
   cable, with radiation; the better of still and moving air is taken. */
export function airFilm({ row, De, dT, wind, emis, Ts, Ta }) {
  const [Z, E, g] = AIR[row], still = (Z / De ** g + E) * Math.max(0.5, Math.abs(dT)) ** 0.25;
  if (!(wind > 0)) return still;
  const Tm = (Ts + Ta) / 2 + 273.15, k = 0.0242 + 7.2e-5 * (Tm - 273.15), nu = 1.32e-5 + 9.5e-8 * (Tm - 273.15), Re = wind * De / nu, Pr = 0.71;
  const Nu = 0.3 + 0.62 * Math.sqrt(Re) * Math.cbrt(Pr) / (1 + (0.4 / Pr) ** (2 / 3)) ** 0.25 * (1 + (Re / 282000) ** 0.625) ** 0.8;
  const hr = 5.67e-8 * emis * ((Ts + 273.15) ** 2 + (Ta + 273.15) ** 2) * (Ts + Ta + 546.3);
  return Math.max(still, Nu * k / De + hr);
}
/* The same in water at speed v, W/m2K: Churchill and Bernstein across the cable, or in slow water what
   its own warmth sets moving (Churchill and Chu, round a level cylinder), whichever is the more. Sea
   water near 10 °C. */
export function waterFilm(De, v, dT = 5) {
  const k = 0.58, nu = 1.3e-6, Pr = 9.4, al = nu / Pr, be = 1.6e-4, Re = Math.max(0, v || 0) * De / nu, Ra = 9.81 * be * Math.max(0.1, Math.abs(dT)) * De ** 3 / (nu * al);
  const moved = (0.3 + 0.62 * Math.sqrt(Re) * Math.cbrt(Pr) / (1 + (0.4 / Pr) ** (2 / 3)) ** 0.25 * (1 + (Re / 282000) ** 0.625) ** 0.8), still = (0.6 + 0.387 * Ra ** (1 / 6) / (1 + (0.559 / Pr) ** (9 / 16)) ** (8 / 27)) ** 2;
  return Math.max(moved, still) * k / De;
}
