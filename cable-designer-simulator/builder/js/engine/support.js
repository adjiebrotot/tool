/* What holds the cables up in open air, and what it does to them.

   Three things reach the cables. Metal beside them (the rails of a ladder, the sheet of a tray) draws eddy
   currents: it goes into the section and is solved with the rest. A sheet with no openings under them stops
   the air: they cool as on a wall, and the sheet's own heat comes back to them. And the members that cross
   under or over them (rungs, brackets, cross-arms) magnetise along their length, which a flat section cannot
   hold: their loss is worked out here from the field where they stand.

   y up, metres. The ground is at y = 0. */

import { ducts, eccD, partPolys } from './build.js';
import { METAL } from './materials.js';

const TAU = 2 * Math.PI, MU0 = 4e-7 * Math.PI;
export const MOUNTS = ['free', 'perf', 'tray', 'wall', 'bracket', 'pole', 'tower'], MATS = ['grp', 'al', 'ss', 'steel'];
export const SPAN = { bracket: 1, pole: 50, tower: 150 };
export const armed = m => m === 'bracket' || m === 'pole' || m === 'tower', sheet = m => m === 'perf' || m === 'tray';
/* A tray counts as perforated from 30% of openings up (BS 7671, the UK wiring rules). In a sheet with round holes over that share,
   current and flux find (1 - f) / (1 + f) of the way they have in a whole one. */
export const HOLES = 0.3; const OPEN = (1 - HOLES) / (1 + HOLES);
const RUNG = { b: 0.041, d: 0.021 }, EASE = 0.05, SEAT = 0.03, CLEAR = 0.004;

/* ---- What has to be carried, and on what ---- */
const box = pts => [Math.min(...pts.map(q => q[0])), Math.max(...pts.map(q => q[0])), Math.min(...pts.map(q => q[1])), Math.max(...pts.map(q => q[1]))];
const strip = p => { const c = Math.cos(p.ang * Math.PI / 180) * p.w / 2, s = Math.sin(p.ang * Math.PI / 180) * p.w / 2; return [[p.x - c, -p.d + s], [p.x + c, -p.d - s]]; };
const shapeOf = p => p.type === 'plate' && p.shape === 'plate' ? strip(p) : partPolys(p)[0]?.pts;
/* Round things that stand free, and whatever encloses cables. */
function things(doc, P) {
  const R = [...P.filter(k => !k.duct).map(k => ({ x: k.x, y: -k.d, r: k.De / 2, cable: true })), ...ducts(doc).filter(q => !q.parent).map(q => ({ x: q.x, y: -q.d, r: q.do / 2000 })), ...doc.parts.flatMap(p => p.type === 'heat' ? [{ x: p.x, y: -p.d, r: p.dia / 2000 + p.ins / 1000 }] : p.type === 'ecc' ? [{ x: p.x, y: -p.d, r: eccD(p) / 2000 }] : [])].map(q => ({ ...q, b: [q.x - q.r, q.x + q.r, q.y - q.r, q.y + q.r] }));
  const B = doc.parts.filter(p => ['fill', 'bank', 'trough'].includes(p.type) || p.type === 'plate' && p.shape !== 'plate').map(p => ({ b: box(shapeOf(p)) })); return [...R, ...B];
}
/* { tiers: [{ x0, x1, y0, y1, on: groups that touch }], x0, x1, y0, y1 }, from the lowest up, or null where nothing is laid. */
export function fit(doc, P) {
  if (doc.scene.type !== 'air' || !P.length) return null; const T = things(doc, P), seen = new Set(), G = [];
  const meet = (a, b) => a.r && b.r ? Math.hypot(a.x - b.x, a.y - b.y) < a.r + b.r + 0.005 : a.b[0] < b.b[1] + 0.005 && b.b[0] < a.b[1] + 0.005 && a.b[2] < b.b[3] + 0.005 && b.b[2] < a.b[3] + 0.005;
  T.forEach((t, i) => { if (seen.has(i)) return; seen.add(i); const q = [i], on = []; while (q.length) { const j = q.pop(); on.push(T[j]); T.forEach((z, n) => { if (!seen.has(n) && meet(T[j], z)) { seen.add(n); q.push(n); } }); } G.push({ on, x0: Math.min(...on.map(z => z.b[0])), x1: Math.max(...on.map(z => z.b[1])), y0: Math.min(...on.map(z => z.b[2])), y1: Math.max(...on.map(z => z.b[3])) }); });
  // a plate laid just under them is carried with them
  for (const p of doc.parts) if (p.type === 'plate' && p.shape === 'plate') { const b = box(strip(p)); for (const g of G) if (b[0] < g.x1 && b[1] > g.x0 && b[3] <= g.y0 + 0.001 && b[3] > g.y0 - 0.15) { g.y0 = Math.min(g.y0, b[2] - p.t / 2000); g.x0 = Math.min(g.x0, b[0]); g.x1 = Math.max(g.x1, b[1]); } }
  const tiers = []; G.sort((a, b) => a.y0 - b.y0);
  for (const g of G) {
    const t = tiers.find(z => g.y0 - z.y0 < 0.03 || g.x0 < z.x1 + 0.15 && g.x1 > z.x0 - 0.15 && g.y0 < z.y1 + 0.06);
    if (t) { t.on.push(g); t.x0 = Math.min(t.x0, g.x0); t.x1 = Math.max(t.x1, g.x1); t.y1 = Math.max(t.y1, g.y1); } else tiers.push({ on: [g], x0: g.x0, x1: g.x1, y0: g.y0, y1: g.y1 });
  }
  tiers.sort((a, b) => a.y0 - b.y0); return { tiers, x0: Math.min(...tiers.map(t => t.x0)), x1: Math.max(...tiers.map(t => t.x1)), y0: tiers[0].y0, y1: Math.max(...tiers.map(t => t.y1)) };
}
const over = (a, b) => a.x0 < b.x1 + 0.1 && a.x1 > b.x0 - 0.1;
/* The ladders or trays of a fit: one for things that lie within 0.6 m of each other. h: how tall their sides
   can be below the next one up. */
export function runs(F, H) {
  const out = []; for (const t of F.tiers) { const l = [...t.on].sort((a, b) => a.x0 - b.x0); let c = null; for (const g of l) { if (c && g.x0 - c.x1 < 0.6) { c.x1 = Math.max(c.x1, g.x1); c.y1 = Math.max(c.y1, g.y1); c.on.push(g); } else out.push(c = { x0: g.x0, x1: g.x1, y0: t.y0, y1: g.y1, on: [g] }); } }
  for (const c of out) { c.x0 -= EASE; c.x1 += EASE; } for (const c of out) { const up = Math.min(...out.filter(z => z !== c && z.y0 > c.y0 && over(z, c)).map(z => z.y0)); c.h = Math.max(0.02, Math.min(H, up - c.y0 - 0.02)); } return out;
}
/* The brackets or cross-arms: { x0, x1, y: middle of the arm, a: its leg, t: the tier }. Brackets run under the
   cables from a wall on their left, cross-arms over them, with the cables hung below. */
export const wallAt = F => F.x0 - 0.25;
export function arms(F, mount, a) {
  if (mount === 'bracket') return F.tiers.map(t => ({ x0: wallAt(F), x1: t.x1 + EASE, y: t.y0 - a / 2, a, t }));
  const c = (F.x0 + F.x1) / 2; return F.tiers.map(t => { const up = Math.min(...F.tiers.filter(z => z.y0 > t.y0).map(z => z.y0)), hang = Math.max(0.02, Math.min(0.15, (up - t.y1 - a) / 2)), w = Math.max(0.3, c - t.x0 + 0.1, t.x1 - c + 0.1); return { x0: c - w, x1: c + w, y: t.y1 + hang + a / 2, a, hang, t }; });
}

/* ---- The metal that runs along the cables ---- as the plates and channels of build.js, and what keeps it out */
const sdist = (x, y, a, b) => { const ux = b[0] - a[0], uy = b[1] - a[1], L = ux * ux + uy * uy, t = L ? Math.max(0, Math.min(1, ((x - a[0]) * ux + (y - a[1]) * uy) / L)) : 0; return Math.hypot(x - a[0] - t * ux, y - a[1] - t * uy); };
const sides = l => l.length === 2 ? [l] : l.map((a, i) => [a, l[(i + 1) % l.length]]), cut = ([a, b], [c, d]) => { const z = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]); return z(a, b, c) * z(a, b, d) < 0 && z(c, d, a) * z(c, d, b) < 0 || [[a, [c, d]], [b, [c, d]], [c, [a, b]], [d, [a, b]]].some(([p, [u, v]]) => sdist(p[0], p[1], u, v) < CLEAR); };
export const railName = m => m === 'free' ? 'Side rails' : 'Tray';
export function metal(doc, P) {
  const s = doc.scene, u = s.sup, none = { parts: [], shut: null }; if (s.type !== 'air' || u.mat === 'grp' || !(s.mount === 'free' || sheet(s.mount))) return none; const F = fit(doc, P); if (!F) return none;
  const t = u.t / 1000, M = METAL[u.mat], pf = s.mount === 'perf', own = { type: 'plate', id: 'sup', name: railName(s.mount), t: u.t, mat: u.mat, mu: pf ? 1 + (u.mu - 1) * OPEN : u.mu, rho: pf ? M.rho / OPEN : null }, parts = runs(F, u.h / 1000).flatMap((c, i) => s.mount === 'free' ? [c.x0, c.x1].map(x => ({ ...own, tie: i, shape: 'plate', x, d: -(c.y0 - SEAT + c.h / 2), w: c.h, h: c.h, ang: 90 })) : [{ ...own, tie: i, shape: 'channel', x: (c.x0 + c.x1) / 2, d: -(c.y0 - CLEAR - t + c.h / 2), w: c.x1 - c.x0, h: c.h, ang: 0 }]);
  const round = things(doc, P).filter(q => q.r), solid = doc.parts.map(p => shapeOf(p)).filter(Boolean);
  const bad = (p, i) => { const l = shapeOf(p), S = sides(l), w = p.shape === 'plate' ? t / 2 : 0; return round.some(q => S.some(([a, b]) => sdist(q.x, q.y, a, b) < q.r + w + 0.002)) || solid.some(z => sides(z).some(a => S.some(b => cut(a, b)))) || parts.some((z, j) => j !== i && sides(shapeOf(z)).some(a => S.some(b => cut(a, b)))); };
  return parts.some(bad) ? { parts: [], shut: s.mount } : { parts, shut: null };
}

/* ---- How it cools ---- */
/* A sheet of width w in air with both faces free, W/m2K: natural convection (McAdams: above and below a level one,
   beside an upright one) or the wind along it, whichever is the more, and the radiation of bare metal. */
const BARE = 0.3, rad = (T, Ta) => 5.67e-8 * BARE * ((T + 273.15) ** 2 + (Ta + 273.15) ** 2) * (T + Ta + 546.3);
const blown = (w, v) => v > 0 ? 0.664 * Math.sqrt(v * w / 1.7e-5) * 0.89 * 0.027 / w : 0;
export const sheetFilm = ({ w, up, open }, T, Ta, v = 0) => (open ? 1 - HOLES : 1) * (Math.max((up ? 1.42 : 0.955) * (Math.max(0.2, Math.abs(T - Ta)) / w) ** 0.25, blown(w, v)) + rad(T, Ta));

/* ---- The members that cross ---- */
/* The permeability an open steel section shows along its length, with the eddy currents in its sheet: mu tanh(z) / z. */
export function sheetMu(mu, rho, t, f) { const a = t / 2 * Math.sqrt(Math.PI * f * MU0 * mu / rho); if (a < 1e-3) return [mu, mu * 2 * a * a / 3]; const c = Math.cosh(2 * a) + Math.cos(2 * a), r = Math.sinh(2 * a) / c, j = Math.sin(2 * a) / c; return [mu * (r + j) / (2 * a), mu * (r - j) / (2 * a)]; }
/* How the magnetism of a bar of length L pushes back on itself: its poles, as the cosines of n modes along it, each on
   every other. a: the radius of the round bar that stands for its section. */
function poles(L, a, m, n) {
  const h = L / m, G = Array.from({ length: m }, (_, i) => (Math.asinh((i + 0.5) * h / a) - Math.asinh((i - 0.5) * h / a)) / (4 * Math.PI)), C = Array.from({ length: n }, (_, q) => Array.from({ length: m }, (_, i) => Math.cos(Math.PI * (q + 1) * (i + 0.5) / m) * Math.PI * (q + 1) / L));
  const D = C.map(c => c.map((_, i) => { let s = 0; for (let j = 0; j < m; j++) s += G[Math.abs(i - j)] * c[j]; return s; })); return C.map(c => D.map(d => { let s = 0; for (let i = 0; i < m; i++) s += c[i] * d[i]; return s * h; }));
}
/* (M + jN) x = r, by elimination; the matrix is symmetric and its diagonal leads */
function unmix(M, N, r) {
  const n = r.length, x = r.map(v => [...v]); for (let i = 0; i < n; i++) { const d = M[i][i] ** 2 + N[i][i] ** 2; for (let k = i + 1; k < n; k++) { const u = (M[k][i] * M[i][i] + N[k][i] * N[i][i]) / d, v = (N[k][i] * M[i][i] - M[k][i] * N[i][i]) / d; for (let c = i; c < n; c++) { const a = M[i][c], b = N[i][c]; M[k][c] -= u * a - v * b; N[k][c] -= u * b + v * a; } const [a, b] = x[i]; x[k][0] -= u * a - v * b; x[k][1] -= u * b + v * a; } }
  for (let i = n - 1; i >= 0; i--) { let [a, b] = x[i]; for (let c = i + 1; c < n; c++) { a -= M[i][c] * x[c][0] - N[i][c] * x[c][1]; b -= M[i][c] * x[c][1] + N[i][c] * x[c][0]; } const d = M[i][i] ** 2 + N[i][i] ** 2; x[i] = [(a * M[i][i] + b * N[i][i]) / d, (b * M[i][i] - a * N[i][i]) / d]; } return x;
}
/* The eddy currents of a strip in a field through it hold themselves back as it gets wide: its share of the loss without
   that. q = w mu0 (sheet conductance) (half its width). The ways
   they can flow, from the slowest: [time, share]. */
const MODES = [[0.2492, 0.9367], [0.0975, 0.0449], [0.0605, 0.01], ...Array.from({ length: 30 }, (_, i) => [1 / (TAU * (i + 4) - 2.3), 0.17 / (i + 3.63) ** 3])], held = q => MODES.reduce((s, [t, c]) => s + c / (1 + (q * t) ** 2), 0);
/* One member in the field it stands in. Hx: along it, B: into its flat side, both [re, im] rms at even steps over its
   length L. b: its flat side, t: the sheet, A: metal, a: the radius that stands for it. Returns the heat in each step, W/m. */
export function member({ L, b, t, A, a, mu, rho, f, Hx, By }) {
  const m = Hx.length, w = TAU * f, [m1, m2] = sheetMu(mu, rho, t, f), H = Hx.map(v => [...v]);
  if (mu > 1) {   // the flux along it is nothing at its ends: a sine series
    const n = Math.min(40, m >> 1), K = poles(L, a, m, n), S = Array.from({ length: n }, (_, q) => Array.from({ length: m }, (_, i) => Math.sin(Math.PI * (q + 1) * (i + 0.5) / m))), r = S.map(s => s.reduce(([x, y], v, i) => [x + Hx[i][0] * v * 2 / m, y + Hx[i][1] * v * 2 / m], [0, 0]));
    const x = unmix(K.map((k, p) => k.map((v, q) => (p === q ? 1 : 0) + (m1 - 1) * A * v * 2 / L)), K.map(k => k.map(v => -m2 * A * v * 2 / L)), r); for (let i = 0; i < m; i++) { H[i] = [0, 0]; for (let q = 0; q < n; q++) { H[i][0] += x[q][0] * S[q][i]; H[i][1] += x[q][1] * S[q][i]; } }
  }
  const e = w * w * b ** 3 * t / rho / 12 * held(w * MU0 * t / rho * b / 2);
  return H.map((h, i) => w * MU0 * m2 * A * (h[0] ** 2 + h[1] ** 2) + e * (By[i][0] ** 2 + By[i][1] ** 2));
}
/* Its temperature along its length: heat made in each step, led along the metal, given to still air. */
export function warm(p, { L, A, S, b, k }, Ta, v = 0) {
  const n = p.length, dx = L / n, g = k * A / (dx * dx); let T = p.map(() => Ta + 10);
  for (let it = 0; it < 40; it++) {
    const h = T.map(t => Math.max(1.32 * (Math.max(0.05, t - Ta) / b) ** 0.25, blown(b, v)) + rad(t, Ta)), c = [], r = []; for (let i = 0; i < n; i++) { const lo = i ? g : 0, hi = i < n - 1 ? g : 0, m = lo + hi + h[i] * S - (i ? lo * c[i - 1] : 0); c.push(hi / m); r.push((p[i] + (i ? lo * r[i - 1] : 0)) / m); }
    const N = new Array(n); for (let i = n - 1; i >= 0; i--) N[i] = r[i] + (i < n - 1 ? c[i] * N[i + 1] : 0); const d = Math.max(...N.map((v, i) => Math.abs(v + Ta - T[i]))); T = T.map((t, i) => t + 0.7 * (N[i] + Ta - t)); if (d < 0.01) break;
  }
  return T;
}
/* The members of a support in a solved section (Section of rating.js, after a run):
   [{ name, x0, x1, y, W: heat of one, Wm: per metre of route, T: its hottest place, span }] */
export function crossing(S, mount = S.doc.scene.mount, sup = S.doc.scene.sup) {
  if (sup.mat === 'grp' || !(mount === 'free' || armed(mount)) || !S.fields) return []; const doc = S.doc, F = fit(doc, S.C.P); if (!F) return [];
  const M = METAL[sup.mat], mu = sup.mat === 'steel' ? sup.mu : 1, a = sup.arm / 1000, t = mount === 'free' ? sup.t / 1000 : a / 12, span = mount === 'free' ? sup.p / 1000 : sup.span ?? SPAN[mount];
  const list = mount === 'free' ? runs(F, sup.h / 1000).map(c => ({ x0: c.x0, x1: c.x1, y: c.y0 - RUNG.d / 2 })) : arms(F, mount, a), g = mount === 'free' ? { b: RUNG.b, a: 0.295 * (RUNG.b + RUNG.d), A: (RUNG.b + 2 * RUNG.d) * t, S: 2 * (RUNG.b + 2 * RUNG.d) } : { b: a, a: 0.4 * a, A: 2 * a * t, S: 4 * a };   // a: that of a box, and of an angle, in the tables for antennas
  return list.map((c, i) => {
    const L = c.x1 - c.x0, n = Math.max(60, Math.min(240, Math.round(L / 0.008))), X = Array.from({ length: n }, (_, j) => c.x0 + (j + 0.5) * L / n), o = { L, ...g, t, mu, rho: M.rho, f: S.f }, p = new Array(n).fill(0), at = X.map(x => find(S.F, x, c.y));
    S.fields.forEach((q, s) => { const G = at.map(z => z ? [q.ar, q.aj].map(u => slope(S.F, z, u)) : [[0, 0], [0, 0]]); member({ ...o, Hx: G.map(([r, j]) => [r[1] / MU0, j[1] / MU0]), By: G.map(([r, j]) => [-r[0], -j[0]]) }).forEach((v, j) => { p[j] += S.sols[s].weight * v; }); });
    const W = p.reduce((s, v) => s + v, 0) * L / n, T = warm(p, { ...o, k: M.k }, S.C.amb, doc.scene.wind); return { name: (mount === 'free' ? 'Rungs' : mount === 'bracket' ? 'Brackets' : 'Cross-arm') + (list.length > 1 ? ' ' + (i + 1) : ''), x0: c.x0, x1: c.x1, y: c.y, W, Wm: W / span, T: Math.max(...T), span };
  });
}
function find(F, x, y) {
  const { X, T, geo: g, nt } = F; for (let e = 0; e < nt; e++) { const a = 2 * T[6 * e], u = x - X[a], v = y - X[a + 1], q = 4 * e, l = g[q] * u + g[q + 2] * v; if (l < -1e-9 || l > 1 + 1e-9) continue; const m = g[q + 1] * u + g[q + 3] * v; if (m >= -1e-9 && l + m <= 1 + 1e-9) return { e, l, m }; } return null;
}
function slope(F, { e, l: x, m: y }, u) { const l = 1 - x - y, dx = [1 - 4 * l, 4 * x - 1, 0, 4 * (l - x), 4 * y, -4 * y], dy = [1 - 4 * l, 0, 4 * y - 1, -4 * x, 4 * x, 4 * (l - y)]; return F.gradAt(e, { dx, dy }, u); }

const hottest = S => { let m = -Infinity; for (const d of S.C.doms) if (d.obj === 'sup') for (const e of d.els) for (let i = 0; i < 6; i++) m = Math.max(m, S.Tf[S.F.T[6 * e + i]]); return m; };
/* Everything the support takes, for the results: { mount, mat, shut, parts: [{ name, Wm, T, W?, span? }], W, T }.
   mount, sup: of another support whose cables stand in this same solution. */
export function supportOf(S, mount = S.doc.scene.mount, sup = S.doc.scene.sup) {
  const parts = [], own = S.C.doms.map((d, i) => d.obj === 'sup' ? S.loss[i] : -1).filter(v => v >= 0); if (own.length) parts.push({ name: railName(mount), Wm: own.reduce((s, v) => s + v, 0), T: hottest(S) }); parts.push(...crossing(S, mount, sup));
  return { mount, mat: mount === 'wall' ? null : sup.mat, shut: !!S.C.sup.shut, parts, W: parts.reduce((s, p) => s + p.Wm, 0), T: parts.length ? Math.max(...parts.map(p => p.T)) : null };
}
