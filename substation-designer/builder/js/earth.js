/* The earth grid's concept check: IEEE 80-2013, as AS 2067 Section 8 and ENA EG-0 take it at
   concept stage. A rectangular mesh of bare copper (120 mm², about 12.4 mm across) at depth h,
   rods on its perimeter, under 150 mm of crushed rock (3000 Ω·m wet) in a soil of uniform
   resistivity ρ. It gives the grid resistance, the ground potential rise, the mesh (touch) and
   step voltages and what a 50 kg person tolerates for a fault cleared in ts.

   The current into the grid: the reader's figure, or 60% of the highest switchgear short-circuit
   rating (the rest returns by earthwires and cable sheaths), with no decrement factor. A concept
   figure only: the design itself takes measured soil, the real fault split and a full study. */

const RHO_S = 3000, HS = 0.15, TS = 0.5, DIA = 0.0124;

// The fault current into the grid, A
export function gridCurrent(d, S) {
  if (d.site && d.site.If > 0) return d.site.If * 1000;
  const ik = Math.max(0, ...(S.yards || []).map(y => (y.c && y.c.Ik) || 0));
  return 0.6 * (ik || 25) * 1000;
}

// The grid's geometry for a mesh: conductors along x and y over the yard, the ring outside the fence
export function gridGeom(f, W, D, mesh) {
  const x0 = f + 0.5, x1 = W - f - 0.5, y0 = f + 0.5, y1 = D - f - 0.5;
  if (x1 - x0 < 2 || y1 - y0 < 2) return null;
  const ro = Math.min(1.0, f - 0.2), ring = ro > 0.3;
  const X0 = ring ? f - ro : x0, X1 = ring ? W - f + ro : x1, Y0 = ring ? f - ro : y0, Y1 = ring ? D - f + ro : y1;
  const nx = Math.max(1, Math.round((x1 - x0) / mesh)), ny = Math.max(1, Math.round((y1 - y0) / mesh));
  let len = (nx + 1) * (Y1 - Y0) + (ny + 1) * (X1 - X0), rods = 0;
  if (ring) {
    len += 2 * (X1 - X0) + 2 * (Y1 - Y0);
    for (const L of [X1 - X0, Y1 - Y0, X1 - X0, Y1 - Y0]) rods += Math.max(1, Math.round(L / 20));
  }
  return { x0, x1, y0, y1, X0, X1, Y0, Y1, ring, nx, ny, len, rods, rodL: 3.0, mesh, Lx: X1 - X0, Ly: Y1 - Y0, A: (X1 - X0) * (Y1 - Y0), depth: 0.6, D: Math.max((x1 - x0) / nx, (y1 - y0) / ny) };
}

// IEEE 80 for a grid g in soil rho with Ig into it
export function gridCalc(g, rho, Ig) {
  const h = g.depth, D = g.D, Lc = g.len, LR = g.rods * g.rodL, Lr = g.rodL, A = g.A, Lp = 2 * (g.Lx + g.Ly);
  const LT = Lc + LR;
  const Rg = rho * (1 / LT + 1 / Math.sqrt(20 * A) * (1 + 1 / (1 + h * Math.sqrt(20 / A))));
  const na = 2 * Lc / Lp, nb = Math.sqrt(Lp / (4 * Math.sqrt(A))), n = na * nb;
  const Kii = 1, Kh = Math.sqrt(1 + h / 1);
  const Km = (1 / (2 * Math.PI)) * (Math.log(D * D / (16 * h * DIA) + (D + 2 * h) ** 2 / (8 * D * DIA) - h / (4 * DIA)) + Kii / Kh * Math.log(8 / (Math.PI * (2 * n - 1))));
  const Ki = 0.644 + 0.148 * n;
  const LM = Lc + (1.55 + 1.22 * Lr / Math.sqrt(g.Lx * g.Lx + g.Ly * g.Ly)) * LR;
  const Em = rho * Ig * Km * Ki / LM;
  const Ks = (1 / Math.PI) * (1 / (2 * h) + 1 / (D + h) + (1 / D) * (1 - Math.pow(0.5, n - 2)));
  const Es = rho * Ig * Ks * Ki / (0.75 * Lc + 0.85 * LR);
  const Cs = 1 - 0.09 * (1 - rho / RHO_S) / (2 * HS + 0.09);
  const Et = (1000 + 1.5 * Cs * RHO_S) * 0.116 / Math.sqrt(TS), Est = (1000 + 6 * Cs * RHO_S) * 0.116 / Math.sqrt(TS);
  return { Rg, GPR: Ig * Rg, Em, Es, Et, Est, Ig, ok: Ig * Rg <= Et || (Em <= Et && Es <= Est), ts: TS };
}

/* The mesh to draw: the reader's, or with none set (0) the widest of 7 to 3 m that passes. */
export function pickMesh(d, S, f, W, D) {
  const s = d.site || {}, rho = s.rho || 100, Ig = gridCurrent(d, S);
  if (s.mesh > 0) return s.mesh;
  for (const m of [7, 6, 5, 4, 3]) {
    const g = gridGeom(f, W, D, m);
    if (!g) return 6;
    if (gridCalc(g, rho, Ig).ok) return m;
  }
  return 3;
}
