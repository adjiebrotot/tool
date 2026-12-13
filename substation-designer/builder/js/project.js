/* Primitives to 2D shapes, for the plan (seen from above) and for an elevation or a section
   (seen from the side, along a horizontal direction). The drawing is filled in the paper colour
   and drawn far to near, so what is in front hides what is behind it, the way a draughtsman
   leaves hidden lines out.

   A shape: { t: 'poly' | 'circle' | 'line' | 'ring', pts | c+r, d (depth: drawn from the
   largest), o (owner), cls (drawing class), w (line width in metres, for conductors) }. An
   elevation's shapes also carry dl and dh, the depth range the primitive spans, so a section
   can tell what its cutting plane passes through from what lies beyond it.

   A primitive may name its own drawing class in dc (a kerb, a cover slab, a hidden edge),
   which wins over its material's; hid: 1 draws it as a hidden outline (ISO 128-20 dashed). */

const MATCLS = {
  steel: 'st', conc: 'conc', gate: 'st', porc: 'ins', poly: 'ins', glass: 'ins',
  alu: 'eq', cab: 'eq', tank: 'eq', coil: 'eq', rad: 'eq',
  cond: 'cond', cable: 'cable', cu: 'thin', steelw: 'thin',
  fence: 'fence', road: 'road', trench: 'trench', bld: 'bld', roof: 'bld', door: 'bld', wall: 'wall', stone: 'stone',
};

/* view: { mode: 'plan' } or { mode: 'elev', o: [x, y], h: [hx, hy] (unit, to the right),
   dmin, dmax (depth window, metres from o along the depth direction) } */
export function project(prims, view) {
  const out = [];
  const plan = view.mode === 'plan';
  let H, Dp, keep;
  if (plan) {
    H = p => [p[0], p[1]];
    Dp = null;
  } else {
    const [hx, hy] = view.h, dx = -hy, dy = hx; // depth: to the left of h, away from the viewer
    const ox = view.o[0], oy = view.o[1];
    H = p => [(p[0] - ox) * hx + (p[1] - oy) * hy, p[2]];
    Dp = p => (p[0] - ox) * dx + (p[1] - oy) * dy;
    keep = (lo, hi) => !(hi < view.dmin || lo > view.dmax);
  }
  for (const q of prims) {
    if (q.only3d) continue;
    const cls = q.dc || MATCLS[q.m] || 'eq';
    const base = { o: q.o, cls, L: q.L };
    if (q.hid) base.hid = 1;
    if (plan) projPlan(q, base, out);
    else {
      const [lo, hi] = depthRange(q, Dp);
      if (!keep(lo, hi)) continue;
      base.dl = lo; base.dh = hi;
      projElev(q, base, out, H, Dp, (lo + hi) / 2, view);
    }
  }
  return out;
}

function depthRange(q, D) {
  const pts = corners(q);
  let lo = Infinity, hi = -Infinity;
  for (const p of pts) { const d = D(p); if (d < lo) lo = d; if (d > hi) hi = d; }
  const r = q.k === 'cyl' || q.k === 'ins' ? Math.max(q.r, q.r2 || 0) : q.k === 'ring' ? q.R + q.r : q.k === 'sph' ? q.r : q.k === 'lat' ? q.w / 2 : q.k === 'tube' ? q.r : 0;
  return [lo - r, hi + r];
}
function corners(q) {
  if (q.k === 'box') return boxCorners(q);
  if (q.k === 'cyl' || q.k === 'ins') return [q.p, [q.p[0] + q.a[0] * q.len, q.p[1] + q.a[1] * q.len, q.p[2] + q.a[2] * q.len]];
  if (q.k === 'ring' || q.k === 'sph') return [q.c];
  if (q.k === 'lat') return [q.p, q.q];
  if (q.k === 'tube') return q.pts;
  return [];
}
function boxCorners(q) {
  const c = Math.cos(q.yaw || 0), s = Math.sin(q.yaw || 0), [hx, hy, hz] = [q.s[0] / 2, q.s[1] / 2, q.s[2] / 2], out = [];
  for (const a of [-1, 1]) for (const b of [-1, 1]) for (const z of [-1, 1]) out.push([q.c[0] + a * hx * c - b * hy * s, q.c[1] + a * hx * s + b * hy * c, q.c[2] + z * hz]);
  return out;
}
function topOf(q) {
  if (q.k === 'box') return q.c[2] + q.s[2] / 2;
  if (q.k === 'cyl' || q.k === 'ins') return Math.max(q.p[2], q.p[2] + q.a[2] * q.len) + (Math.abs(q.a[2]) < 0.9 ? q.r : 0);
  if (q.k === 'ring' || q.k === 'sph') return q.c[2] + q.r;
  if (q.k === 'lat') return Math.max(q.p[2], q.q[2]) + (Math.abs(q.p[2] - q.q[2]) < 0.1 ? q.w / 2 : 0);
  if (q.k === 'tube') return Math.max(...q.pts.map(v => v[2]));
  return 0;
}

/* ---- Plan --------------------------------------------------------------------------------- */
function projPlan(q, b, out) {
  const d = -topOf(q);
  if (q.k === 'box') {
    const c = boxCorners(q).filter((v, i) => i % 2 === 0).map(v => [v[0], v[1]]);
    const pts = [c[0], c[2], c[3], c[1]];
    if (q.m === 'fence') out.push(Object.assign({ t: 'line', pts: [mid(pts[0], pts[3]), mid(pts[1], pts[2])], d }, b));
    else out.push(Object.assign({ t: 'poly', pts, d }, b));
    return;
  }
  if (q.k === 'cyl' || q.k === 'ins') {
    const e = [q.p[0] + q.a[0] * q.len, q.p[1] + q.a[1] * q.len];
    const L2 = Math.hypot(e[0] - q.p[0], e[1] - q.p[1]);
    if (L2 < 0.02) { out.push(Object.assign({ t: 'circle', c: [q.p[0], q.p[1]], r: Math.max(q.r, q.r2 || 0), d }, b)); return; }
    if (q.k === 'ins') { out.push(Object.assign({ t: 'poly', pts: insOutline([q.p[0], q.p[1]], e, q.r, q.rc, q.n), d }, b)); return; }
    out.push(Object.assign({ t: 'poly', pts: quad([q.p[0], q.p[1]], e, q.r, q.r2 == null ? q.r : q.r2), d }, b));
    return;
  }
  if (q.k === 'ring') { out.push(Object.assign({ t: 'ring', c: [q.c[0], q.c[1]], r: q.R + q.r, r0: Math.max(0.01, q.R - q.r), d }, b)); return; }
  if (q.k === 'sph') { out.push(Object.assign({ t: 'circle', c: [q.c[0], q.c[1]], r: q.r, d }, b)); return; }
  if (q.k === 'lat') {
    const p = [q.p[0], q.p[1]], e = [q.q[0], q.q[1]];
    if (Math.hypot(e[0] - p[0], e[1] - p[1]) < 0.05) {
      const c = Math.cos(q.yaw || 0), s = Math.sin(q.yaw || 0), h = q.w / 2;
      const pts = [[-h, -h], [h, -h], [h, h], [-h, h]].map(v => [p[0] + v[0] * c - v[1] * s, p[1] + v[0] * s + v[1] * c]);
      out.push(Object.assign({ t: 'poly', pts, d }, b));
      out.push(Object.assign({ t: 'line', pts: [pts[0], pts[2]], d, sub: 1 }, b));
      out.push(Object.assign({ t: 'line', pts: [pts[1], pts[3]], d, sub: 1 }, b));
    } else latBeam(p, e, q.w, d, b, out);
    return;
  }
  if (q.k === 'tube') {
    const pts = dedupe(q.pts.map(v => [v[0], v[1]]), 0.01);
    if (pts.length < 2) out.push(Object.assign({ t: 'circle', c: pts[0], r: Math.max(q.r, 0.02), d, dot: 1 }, b));
    else out.push(Object.assign({ t: 'line', pts, d, w: q.r * 2 }, b));
  }
}

/* ---- Elevation ---------------------------------------------------------------------------- */
function projElev(q, b, out, H, D, dmid, view) {
  const d = dmid;
  if (q.k === 'box') {
    const pts = hull(boxCorners(q).map(H));
    if (q.m === 'fence') { out.push(Object.assign({ t: 'poly', pts, d, open: 1 }, b)); return; }
    out.push(Object.assign({ t: 'poly', pts, d }, b));
    return;
  }
  if (q.k === 'cyl' || q.k === 'ins') {
    const p3 = q.p, e3 = [q.p[0] + q.a[0] * q.len, q.p[1] + q.a[1] * q.len, q.p[2] + q.a[2] * q.len];
    const P = H(p3), E = H(e3);
    if (Math.hypot(E[0] - P[0], E[1] - P[1]) < 0.02) { out.push(Object.assign({ t: 'circle', c: P, r: Math.max(q.r, q.r2 || 0), d }, b)); return; }
    if (q.k === 'ins') { out.push(Object.assign({ t: 'poly', pts: insOutline(P, E, q.r, q.rc, q.n), d }, b)); return; }
    out.push(Object.assign({ t: 'poly', pts: quad(P, E, q.r, q.r2 == null ? q.r : q.r2), d }, b));
    return;
  }
  if (q.k === 'ring') {
    const C = H(q.c), R = q.R + q.r, r = q.r, pts = [];
    for (let i = 0; i <= 8; i++) { const a = -Math.PI / 2 + Math.PI * i / 8; pts.push([C[0] + R - r + Math.cos(a) * r, C[1] + Math.sin(a) * r]); }
    for (let i = 0; i <= 8; i++) { const a = Math.PI / 2 + Math.PI * i / 8; pts.push([C[0] - R + r + Math.cos(a) * r, C[1] + Math.sin(a) * r]); }
    out.push(Object.assign({ t: 'poly', pts, d }, b));
    return;
  }
  if (q.k === 'sph') { out.push(Object.assign({ t: 'circle', c: H(q.c), r: q.r, d }, b)); return; }
  if (q.k === 'lat') {
    const P = H(q.p), E = H(q.q), L = Math.hypot(E[0] - P[0], E[1] - P[1]);
    // How wide the square section looks from this side
    const hv = view.h, yaw = q.yaw || 0, a = Math.atan2(hv[1], hv[0]) - yaw;
    const wv = q.w * (Math.abs(Math.cos(a)) + Math.abs(Math.sin(a)));
    if (L < 0.05) {
      const h = q.w / 2, pts = [[P[0] - h, P[1] - h], [P[0] + h, P[1] - h], [P[0] + h, P[1] + h], [P[0] - h, P[1] + h]];
      out.push(Object.assign({ t: 'poly', pts, d }, b));
      out.push(Object.assign({ t: 'line', pts: [pts[0], pts[2]], d, sub: 1 }, b));
      out.push(Object.assign({ t: 'line', pts: [pts[1], pts[3]], d, sub: 1 }, b));
      return;
    }
    const vertical = Math.abs(E[1] - P[1]) > Math.abs(E[0] - P[0]);
    latBeam(P, E, vertical ? Math.min(wv, q.w * 1.42) : q.w, d, b, out);
    return;
  }
  if (q.k === 'tube') {
    const pts = dedupe(q.pts.map(H), 0.01);
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const p of pts) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
    if (pts.length < 2 || Math.max(x1 - x0, y1 - y0) < Math.max(0.05, q.r * 3)) {
      out.push(Object.assign({ t: 'circle', c: [(x0 + x1) / 2, (y0 + y1) / 2], r: Math.max(q.r, 0.02), d, dot: 1 }, b));
    } else out.push(Object.assign({ t: 'line', pts, d, w: q.r * 2 }, b));
  }
}

/* ---- Shape helpers ------------------------------------------------------------------------ */
function mid(a, b) { return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; }
function dedupe(pts, eps) {
  const out = [];
  for (const p of pts) if (!out.length || Math.hypot(p[0] - out[out.length - 1][0], p[1] - out[out.length - 1][1]) > eps) out.push(p);
  return out;
}
function quad(P, E, r, r2) {
  const dx = E[0] - P[0], dy = E[1] - P[1], L = Math.hypot(dx, dy), nx = -dy / L, ny = dx / L;
  return [[P[0] + nx * r, P[1] + ny * r], [E[0] + nx * r2, E[1] + ny * r2], [E[0] - nx * r2, E[1] - ny * r2], [P[0] - nx * r, P[1] - ny * r]];
}
/* An insulator seen side on: metal flanges at both ends, the core between, and sheds that
   slope down outwards, alternating large and small. */
export function insOutline(P, E, R, rc, n) {
  const dx = E[0] - P[0], dy = E[1] - P[1], L = Math.hypot(dx, dy), ux = dx / L, uy = dy / L, nx = -uy, ny = ux;
  const f = Math.min(0.07, L * 0.06), fr = rc * 1.45, prof = [];
  prof.push([0, fr], [f, fr], [f, rc]);
  const span = L - 2 * f, m = Math.max(2, Math.round(n * Math.min(1, span / (n * 0.11) || 1)));
  const sp = span / m, th = Math.min(0.025, sp * 0.3);
  for (let i = 0; i < m; i++) {
    const u = f + sp * (i + 0.5), Ri = i % 2 ? rc + (R - rc) * 0.78 : R;
    prof.push([u - th * 1.4, rc], [u - th * 0.6, Ri], [u + th * 0.2, Ri], [u + th * 0.9, rc]);
  }
  prof.push([L - f, rc], [L - f, fr], [L, fr]);
  const side = s => prof.map(([u, v]) => [P[0] + ux * u + nx * v * s, P[1] + uy * u + ny * v * s]);
  return side(1).concat(side(-1).reverse());
}
function latBeam(P, E, w, d, b, out) {
  const dx = E[0] - P[0], dy = E[1] - P[1], L = Math.hypot(dx, dy), ux = dx / L, uy = dy / L, nx = -uy * w / 2, ny = ux * w / 2;
  const pts = [[P[0] + nx, P[1] + ny], [E[0] + nx, E[1] + ny], [E[0] - nx, E[1] - ny], [P[0] - nx, P[1] - ny]];
  out.push(Object.assign({ t: 'poly', pts, d }, b));
  const n = Math.max(1, Math.round(L / Math.max(0.4, w * 1.1))), zig = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, s = i % 2 ? 1 : -1;
    zig.push([P[0] + dx * t + nx * s, P[1] + dy * t + ny * s]);
  }
  out.push(Object.assign({ t: 'line', pts: zig, d, sub: 1 }, b));
}
function hull(pts) {
  const p = pts.map(v => [Math.round(v[0] * 1e4) / 1e4, Math.round(v[1] * 1e4) / 1e4]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [], up = [];
  for (const q of p) { while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
  for (const q of p.slice().reverse()) { while (up.length >= 2 && cross(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); }
  return lo.slice(0, -1).concat(up.slice(0, -1));
}

export function bboxOf(shapes) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const add = (x, y) => { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; };
  for (const s of shapes) {
    if (s.t === 'circle' || s.t === 'ring') { add(s.c[0] - s.r, s.c[1] - s.r); add(s.c[0] + s.r, s.c[1] + s.r); }
    else for (const p of s.pts) add(p[0], p[1]);
  }
  return { x0, y0, x1, y1 };
}
