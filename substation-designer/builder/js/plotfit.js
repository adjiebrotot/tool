/* The Quick Builder's design fitted into a plot of any shape (a plot drawn on the map).

   What real substations do with land that is not a rectangle (looked at over 209 outdoor
   substations of 4,000 m² or more mapped on OpenStreetMap in the Ruhr): half of them fill less
   than 85% of the smallest rectangle round the plot, and the outline has eight corners or so. The
   switchyard stays a rectangle anyway. Of those with a clear row of transformers, nearly nine in
   ten run within 10° of one of the plot's main straight sides (half within 1.5°), most square to
   the rectangle that fits the plot best, two in three along the longest side; the corners the
   yard leaves are where the building, the car park and the small plant go, and the drawings are
   set out square to the yard with a true north arrow.

   The generator can reorder bays, space them along the bus or relocate the switchroom.
   The fitter uses each bay strip and plant footprint separately. It tries quarter turns
   relative to the plot's main directions (mainDirs in plot.js) and slides each candidate
   across the plot. It looks for E plus 3 m to the fence for live equipment, and 3 m for
   roads and buildings. It favours a short entrance road that crosses the fence squarely
   and reaches the marked access side, with room around the yard. The land is then
   the plot turned the same way: the plan is drawn square to the yard and its north arrow turned
   to true north. The closest trial is returned for diagnosis. The generator validates the
   geometry and gate before it can load the design.                                             */

import { layout as buildLayout } from './layout.js';
import { project, bboxOf } from './project.js';
import { mainDirs, offset, rayHit, llToXY, bbox, settleLand, cleanPg, perimeter, edgeNear, sdist } from './plot.js';

const R2 = v => Math.round(v * 100) / 100;
const D2R = Math.PI / 180;
const LIVE = new Set(['tx', 'tx3', 'pst', 'reactor', 'capbank', 'hfilter', 'statcom', 'syncon', 'gab', 'ner', 'zig', 'aux']);
const CELL = 0.5;          // the raster the design is sampled on, m
const GRID = 1;            // the fence's distance field, m

// Every item's plan box (as generator.js itemBounds)
function boundsOf(S) {
  const groups = new Map(Object.keys(S.items).map(id => [id, []]));
  for (const p of S.prims) if (p.m !== 'stone' && !p.only2d) groups.get(p.o)?.push(p);
  const out = new Map();
  for (const [id, g] of groups) out.set(id, bboxOf(project(g, { mode: 'plan' })));
  return out;
}

/* The design as points to keep inside the fence, each with the room it needs: the edge of a
   raster of everything laid out (bays, busbars, items), each cell the most any piece on it asks. */
function samplesOf(d, E, skip, compact) {
  const S = buildLayout(d, { drawingOnly: true, includeSite: false });
  const rects = [];
  const ofPts = pts => [Math.min(...pts.map(p => p[0])), Math.min(...pts.map(p => p[1])), Math.max(...pts.map(p => p[0])), Math.max(...pts.map(p => p[1]))];
  for (const b of S.bays) if (b.strip?.length) {
    const margin = compact ? b.sf.E / 1000 + 3 : E + 3;
    rects.push(ofPts(b.strip).concat([margin]));
    // The tension strings project beyond the equipment strip. Keep the
    // live clamps inside the fence even when each line uses a different arm.
    if (compact) for (const R of b.placed) if (R.ends?.length)
      rects.push(ofPts(R.ends.map(v => R.toWorld(v))).concat([margin]));
  }
  for (const yi of S.yards) {
    if (compact && yi.house) rects.push(ofPts(yi.house).concat([3]));
    for (const bus of yi.buses) {
      const ph = bus.phases.flat();
      if (ph.length) rects.push(ofPts(ph).concat([compact ? yi.sf.E / 1000 + 3 : E + 3]));
    }
  }
  for (const [id, b] of boundsOf(S)) {
    if (skip.has(id) || !isFinite(b.x0)) continue;
    rects.push([b.x0, b.y0, b.x1, b.y1, LIVE.has(S.items[id].item.type) ? E + 3 : 3]);
  }
  if (!rects.length) return { coarse: [], mid: [], all: [] };
  const X0 = Math.min(...rects.map(r => r[0])) - CELL, Y0 = Math.min(...rects.map(r => r[1])) - CELL;
  const X1 = Math.max(...rects.map(r => r[2])) + CELL, Y1 = Math.max(...rects.map(r => r[3])) + CELL;
  const nx = Math.ceil((X1 - X0) / CELL) + 1, ny = Math.ceil((Y1 - Y0) / CELL) + 1, m = new Float32Array(nx * ny);
  for (const [x0, y0, x1, y1, mm] of rects) {
    const i0 = Math.max(0, Math.floor((x0 - X0) / CELL)), i1 = Math.min(nx - 1, Math.floor((x1 - X0) / CELL));
    const j0 = Math.max(0, Math.floor((y0 - Y0) / CELL)), j1 = Math.min(ny - 1, Math.floor((y1 - Y0) / CELL));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const k = j * nx + i; if (m[k] < mm) m[k] = mm; }
  }
  // How deep each cell lies in the works (a chamfer distance to the nearest empty cell, m). The
  // fence never comes inside the works, so a cell deeper than its own room less the least room
  // any edge asks (3 m) cannot be the one that binds.
  const dep = new Float32Array(nx * ny), BIG = 1e6, a1 = CELL, a2 = CELL * Math.SQRT2;
  for (let k = 0; k < nx * ny; k++) dep[k] = m[k] ? BIG : 0;
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const k = j * nx + i; if (!dep[k]) continue;
    let v = dep[k];
    v = Math.min(v, i > 0 ? dep[k - 1] + a1 : a1, j > 0 ? dep[k - nx] + a1 : a1, i > 0 && j > 0 ? dep[k - nx - 1] + a2 : a2, i < nx - 1 && j > 0 ? dep[k - nx + 1] + a2 : a2);
    dep[k] = v;
  }
  for (let j = ny - 1; j >= 0; j--) for (let i = nx - 1; i >= 0; i--) {
    const k = j * nx + i; if (!dep[k]) continue;
    dep[k] = Math.min(dep[k], i < nx - 1 ? dep[k + 1] + a1 : a1, j < ny - 1 ? dep[k + nx] + a1 : a1, i < nx - 1 && j < ny - 1 ? dep[k + nx + 1] + a2 : a2, i > 0 && j < ny - 1 ? dep[k + nx - 1] + a2 : a2);
  }
  // A cell counts where a neighbour asks less: inside a piece the edge of it binds first
  const all = [], half = CELL * 0.71;
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const k = j * nx + i, v = m[k];
    if (!v || dep[k] - CELL > v - 3 + 0.5) continue;
    const lower = (i2, j2) => i2 < 0 || j2 < 0 || i2 >= nx || j2 >= ny || m[j2 * nx + i2] < v;
    if (lower(i - 1, j) || lower(i + 1, j) || lower(i, j - 1) || lower(i, j + 1)) all.push([X0 + (i + 0.5) * CELL, Y0 + (j + 0.5) * CELL, v + half]);
  }
  // Thinned for the search, outermost first: a point within TH of one kept that asks as much is
  // left out (the fence's distance changes by no more than the distance moved); every point is
  // checked again at the end
  const c = [all.reduce((a, p) => a + p[0], 0) / all.length, all.reduce((a, p) => a + p[1], 0) / all.length];
  all.sort((a, b) => Math.hypot(b[0] - c[0], b[1] - c[1]) - Math.hypot(a[0] - c[0], a[1] - c[1]));
  return { coarse: thin(all, 3), mid: thin(all, 1.5), all };
}
function thin(all, TH) {
  const keep = [], cells = new Map();
  for (const p of all) {
    const ci = Math.floor(p[0] / TH), cj = Math.floor(p[1] / TH);
    let near = false;
    for (let a = -1; a <= 1 && !near; a++) for (let b = -1; b <= 1 && !near; b++) for (const q of cells.get((ci + a) + ',' + (cj + b)) || []) if (q[2] >= p[2] && Math.hypot(q[0] - p[0], q[1] - p[1]) < TH) { near = true; break; }
    if (near) continue;
    keep.push(p);
    const k = ci + ',' + cj; if (!cells.has(k)) cells.set(k, []); cells.get(k).push(p);
  }
  return keep;
}

// The fence's signed distance (positive inside), with no object made a call: the field asks it a
// few hundred thousand times
function sdOf(pg) {
  const n = pg.length, AX = new Float64Array(n), AY = new Float64Array(n), DX = new Float64Array(n), DY = new Float64Array(n), LL = new Float64Array(n);
  for (let i = 0; i < n; i++) { const a = pg[i], b = pg[(i + 1) % n]; AX[i] = a[0]; AY[i] = a[1]; DX[i] = b[0] - a[0]; DY[i] = b[1] - a[1]; LL[i] = DX[i] * DX[i] + DY[i] * DY[i] || 1e-12; }
  return (x, y) => {
    let best = Infinity, inside = false;
    for (let i = 0; i < n; i++) {
      const ax = AX[i], ay = AY[i], dx = DX[i], dy = DY[i];
      let t = ((x - ax) * dx + (y - ay) * dy) / LL[i];
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const ex = ax + dx * t - x, ey = ay + dy * t - y, dd = ex * ex + ey * ey;
      if (dd < best) best = dd;
      const by = ay + dy;
      if ((ay > y) !== (by > y) && x < ax + dx * (y - ay) / dy) inside = !inside;
    }
    return inside ? Math.sqrt(best) : -Math.sqrt(best);
  };
}
// ...on a grid, read between its nodes
function field(fence, pad, step) {
  const sd = sdOf(fence), b = bbox(fence), x0 = b.x0 - pad, y0 = b.y0 - pad;
  const nx = Math.ceil((b.x1 + pad - x0) / step) + 1, ny = Math.ceil((b.y1 + pad - y0) / step) + 1, v = new Float32Array(nx * ny);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) v[j * nx + i] = sd(x0 + i * step, y0 + j * step);
  const at = (x, y) => {
    const fx = (x - x0) / step, fy = (y - y0) / step;
    if (fx < 0 || fy < 0 || fx >= nx - 1 || fy >= ny - 1) return -1e3;
    const i = Math.floor(fx), j = Math.floor(fy), u = fx - i, w = fy - j, k = j * nx + i;
    return (v[k] * (1 - u) + v[k + 1] * u) * (1 - w) + (v[k + nx] * (1 - u) + v[k + nx + 1] * u) * w;
  };
  return { at, b, sd };
}

const rot = (p, q) => q === 0 ? [p[0], p[1]] : q === 1 ? [-p[1], p[0]] : q === 2 ? [-p[0], -p[1]] : [p[1], -p[0]];
const ACC_NEAR = 12;      // m: how near the marked road side the entrance must reach the boundary
const ALIGN = 25;        // m of road worth trading to keep the yard square to the plot's strongest sides
const segDist = (p, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2)); return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy); };
const turned = (pts, q) => pts.map(p => { const r = rot(p, q); return [r[0], r[1], p[2]]; });
const boxOf = P => { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const p of P) { if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0]; if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1]; } return { x0, y0, x1, y1 }; };

/* d: the design as the generator laid it out for a rectangle. plot: { ll, access, name }. Gives
   back { ok, short, note } and leaves d fitted to the plot (or the best it could do). */
/* face: where the lines must face, as (the incoming lines' model bearing, laid out) less (the true
   bearing they come from); each of the plot's directions then takes the one quarter turn that
   points them that way (generator.js, o.lineFrom), whatever turns says. */
export function fitPlot(d, plot, { E, Wr, f, compact, spurId = 'rd6', turns = null, face = null }) {
  const ll = plot.ll.map(p => [+p[0], +p[1]]);
  const lat0 = ll.reduce((a, p) => a + p[0], 0) / ll.length, lon0 = ll.reduce((a, p) => a + p[1], 0) / ll.length;
  const en = cleanPg(llToXY(ll, { lat: lat0, lon: lon0, a: 0 }));
  if (!en) return { ok: false, note: 'The plot is not an outline the builder can use: its sides cross, or it is too small.' };
  // The road side, as the two ends of the side marked on the map, to know it again once turned
  const enRaw = llToXY(ll, { lat: lat0, lon: lon0, a: 0 });
  const acc = plot.access >= 0 && plot.access < enRaw.length ? [enRaw[plot.access], enRaw[(plot.access + 1) % enRaw.length]] : null;
  const spur = d.items.find(i => i.id === spurId);
  // The entrance road: where it leaves the works (3 m past the car park, as generator.js lays it)
  // and which way it runs out
  let sp0 = null, spDir = null;
  if (spur) {
    const r = (spur.rot || 0) * D2R, ux = Math.round(Math.cos(r)), uy = Math.round(Math.sin(r));
    sp0 = [spur.x - ux * spur.P.L / 2, spur.y - uy * spur.P.L / 2]; spDir = [-ux, -uy];
  }
  // The ring road's legs, for an entrance branching off one of them: where along each a branch may
  // leave (clear of the bends at its ends and of every road already joining it), and which way is out
  const ring = ['rd1', 'rd2', 'rd3', 'rd4'].map(id => d.items.find(i => i.id === id && i.type === 'road')).filter(Boolean);
  const ringLegs = [];
  if (ring.length === 4) {
    const endsOf = it => { const r = (it.rot || 0) * D2R, c = Math.cos(r), sn = Math.sin(r), L = it.P.L; return [[it.x - c * L / 2, it.y - sn * L / 2], [it.x + c * L / 2, it.y + sn * L / 2]]; };
    const cx = ring.reduce((a, r) => a + r.x, 0) / 4, cy = ring.reduce((a, r) => a + r.y, 0) / 4;
    const others = d.items.filter(i => i.type === 'road' && !ring.includes(i)).map(endsOf).flat();
    for (const r of ring) {
      const [a, b] = endsOf(r), L = r.P.L, u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
      let n = [u[1], -u[0]];
      if (n[0] * (r.x - cx) + n[1] * (r.y - cy) < 0) n = [-n[0], -n[1]];
      const R = +r.P.R || 12, lo = R + Wr + R / 2 + 1, bans = [];
      for (const e of others) { const t = (e[0] - a[0]) * u[0] + (e[1] - a[1]) * u[1], off = Math.abs((e[0] - a[0]) * n[0] + (e[1] - a[1]) * n[1]); if (off <= Wr / 2 + 0.6 && t > -1 && t < L + 1) bans.push(t); }
      if (L - 2 * lo > 0) ringLegs.push({ a, u, n, L, lo, hi: L - lo, bans, gapB: Wr + R + 1 });
    }
  }
  const { coarse, mid, all } = samplesOf(d, E, new Set([spurId]), compact);
  if (!all.length) return { ok: false, note: 'Nothing to fit.' };

  // The plot's main directions (the three strongest, and north up), each within 45° of the plan's x
  const per = perimeter(en), b0 = bbox(en), step = (b0.x1 - b0.x0) * (b0.y1 - b0.y0) > 90000 ? 2 : 1;
  const dirs = mainDirs(en, 3).map(m => { let a = m.a; if (a > Math.PI / 4) a -= Math.PI / 2; return { a, w: Math.min(1, m.w / per) }; });
  if (!dirs.some(m => Math.abs(m.a) < 1e-3)) dirs.push({ a: 0, w: 0 });
  const candsOf = list => {
    const out = [];
    for (const m of list) {
      const aDeg = Math.round(m.a / D2R * 100) / 100, a = aDeg * D2R, c = Math.cos(a), s = Math.sin(a);
      const land = en.map(([x, y]) => [x * c + y * s, -x * s + y * c]);          // turned by -a
      const fence = f > 0 ? offset(land, -f).pg : land;
      if (!fence) continue;
      // (a turn the works cannot go into whichever way round, by the boxes, is not worth a field)
      const fb = bbox(fence), pb = boxOf(coarse), fw = fb.x1 - fb.x0, fh = fb.y1 - fb.y0, pw = pb.x1 - pb.x0, ph = pb.y1 - pb.y0;
      if (m.sweep && (pw > fw + 2 || ph > fh + 2) && (ph > fw + 2 || pw > fh + 2)) continue;
      const F = field(fence, 2, step), accS = acc ? acc.map(([x, y]) => [x * c + y * s, -x * s + y * c]) : null;
      // (only the reader's quarter, when they turned the works themselves)
      const qf = face == null ? null : ((Math.round((face - aDeg) / 90) % 4) + 4) % 4;
      for (let q = 0; q < 4; q++) if (qf != null ? q === qf : (turns == null || q === turns)) out.push({ aDeg, a, land, fence, F, q, accS, w: m.w, sweep: !!m.sweep, Pc: turned(coarse, q), Pm: turned(mid, q) });
    }
    return out;
  };
  const cands = candsOf(dirs);
  // The least room left (m) over points P with the works moved by (tx, ty); stops early below `stop`
  const slack = (C, P, tx, ty, stop) => {
    let s = Infinity;
    for (let i = 0; i < P.length; i++) { const p = P[i], v = C.F.at(p[0] + tx, p[1] + ty) - p[2]; if (v < s) { s = v; if (s < stop) return s; } }
    return s;
  };
  // ...and exactly, over every point
  const exactSlack = (C, tx, ty, stop) => {
    let s = Infinity;
    for (const p of all) { const r = rot(p, C.q), v = C.F.sd(r[0] + tx, r[1] + ty) - (p[2] - 0.71 * CELL); if (v < s) { s = v; if (s < stop) return s; } }
    return s;
  };

  // Score a place: the entrance first, then the room round the works (lower is better)
  const scoreOf = (F, soft) => {
    const { C } = F;
    let sc = -2 * Math.min(F.s, 10);
    F.gate = null;
    if (sp0) {
      const o = rot(sp0, C.q), u = rot(spDir, C.q), O = [o[0] + F.tx, o[1] + F.ty];
      const hf = rayHit(O, u, C.fence), hl = rayHit(O, u, C.land);
      if (!hf || !hl) return Infinity;
      const a = C.fence[hf.i], b = C.fence[(hf.i + 1) % C.fence.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const sinT = Math.abs((b[0] - a[0]) * u[1] - (b[1] - a[1]) * u[0]) / (L || 1);
      if (sinT < 0.35) return Infinity;                                         // too slanting for a gate
      const gw = (Wr + 1) / sinT, along = Math.hypot(hf.p[0] - a[0], hf.p[1] - a[1]);
      if (along < gw / 2 + 0.6 || L - along < gw / 2 + 0.6) { if (!soft) return Infinity; sc += 200; }   // the gate would not fit there
      // Both kerbs reach the same side of the fence: no corner of it in the way
      const n = [-u[1], u[0]], side = k => rayHit([O[0] + n[0] * k * (Wr / 2 + 0.5), O[1] + n[1] * k * (Wr / 2 + 0.5)], u, C.fence);
      const s1 = side(1), s2 = side(-1);
      if (!s1 || !s2 || s1.i !== hf.i || s2.i !== hf.i) { if (!soft) return Infinity; sc += 120; }
      sc += hf.t + 30 * (1 - sinT);
      // The road side: met where the road reaches the boundary on it or close by (a side marked on
      // the map may be a short jog of the outline, too short for a gate), the nearer the better
      const da = C.accS ? segDist(hl.p, C.accS[0], C.accS[1]) : 0, miss = da > ACC_NEAR;
      sc += miss ? 400 : da;
      F.gate = { O, u, hf, hl, sinT, gw, miss };
    }
    // A little toward the plot's strongest direction, and toward north up when all else is equal
    sc += ALIGN * (1 - C.w) + Math.abs(C.aDeg) * 0.01;
    return sc;
  };

  /* A dog-leg entrance, for a road side the straight road cannot reach: the road runs on past the
     car park, turns a quarter on its 12 m bend and runs beside the works to the boundary. Both legs
     keep clear of the works (by the reach of live parts where they pass plant) and of the fence. */
  const BEND = 12 + Wr / 2 + 1;
  // (the piece from a, where the road already is, to b: its width to each side and past b)
  const legClear = (C, P, tx, ty, a, b) => {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L, e = [b[0] + ux * Wr / 2, b[1] + uy * Wr / 2];
    const x0 = Math.min(a[0], e[0]) - Math.abs(uy) * Wr / 2, x1 = Math.max(a[0], e[0]) + Math.abs(uy) * Wr / 2, y0 = Math.min(a[1], e[1]) - Math.abs(ux) * Wr / 2, y1 = Math.max(a[1], e[1]) + Math.abs(ux) * Wr / 2;
    for (const p of P) {
      const x = p[0] + tx, y = p[1] + ty, m = Math.max(0.5, p[2] - 2.5);
      if (x > x0 - m && x < x1 + m && y > y0 - m && y < y1 + m) return false;
    }
    return true;
  };
  const inFence = (C, a, b, room, skipEnd) => {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil((L - skipEnd) / 2));
    for (let i = 0; i <= n; i++) { const t = Math.min(1, i * 2 / (L || 1)); if (t * L > L - skipEnd) break; if (C.F.sd(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t) < room) return false; }
    return true;
  };
  // The road from S running out along v to the fence: where it meets it, if a gate fits there square
  // enough, on the road side, with the road clear of the works and off the fence on its way
  const outOf = (C, P, F, S, v) => {
    const hf = rayHit(S, v, C.fence), hl = rayHit(S, v, C.land);
    if (!hf || !hl) return null;
    const a = C.fence[hf.i], b = C.fence[(hf.i + 1) % C.fence.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const sinT = Math.abs((b[0] - a[0]) * v[1] - (b[1] - a[1]) * v[0]) / (L || 1);
    if (sinT < 0.35) return null;
    const gw = (Wr + 1) / sinT, along = Math.hypot(hf.p[0] - a[0], hf.p[1] - a[1]);
    if (along < gw / 2 + 0.6 || L - along < gw / 2 + 0.6) return null;
    const nn = [-v[1], v[0]], side = j => rayHit([S[0] + nn[0] * j * (Wr / 2 + 0.5), S[1] + nn[1] * j * (Wr / 2 + 0.5)], v, C.fence);
    const s1 = side(1), s2 = side(-1);
    if (!s1 || !s2 || s1.i !== hf.i || s2.i !== hf.i) return null;
    const da = C.accS ? segDist(hl.p, C.accS[0], C.accS[1]) : 0;
    if (da > ACC_NEAR) return null;
    const end = [S[0] + v[0] * hf.t, S[1] + v[1] * hf.t];
    if (!inFence(C, S, end, Wr / 2 + 1, Wr / sinT + 1.5) || !legClear(C, P, F.tx, F.ty, S, end)) return null;
    return { hf, hl, sinT, gw, da };
  };
  const legOf = (F, P) => {
    const { C } = F, o = rot(sp0, C.q), u = rot(spDir, C.q), O = [o[0] + F.tx, o[1] + F.ty];
    let best = null;
    // A branch off the ring, square to its leg, aimed at the road side
    const M = C.accS ? [(C.accS[0][0] + C.accS[1][0]) / 2, (C.accS[0][1] + C.accS[1][1]) / 2] : null;
    for (const g of ringLegs) {
      const a0 = rot(g.a, C.q), A = [a0[0] + F.tx, a0[1] + F.ty], u2 = rot(g.u, C.q), n2 = rot(g.n, C.q);
      const tM = M ? (M[0] - A[0]) * u2[0] + (M[1] - A[1]) * u2[1] : g.L / 2;
      for (const dt of [0, -8, 8, -16, 16, -30, 30, -50, 50]) {
        const t = Math.max(g.lo, Math.min(g.hi, tM + dt));
        if (g.bans.some(b => Math.abs(b - t) < g.gapB)) continue;
        const S = [A[0] + u2[0] * t + n2[0] * Wr / 2, A[1] + u2[1] * t + n2[1] * Wr / 2], w = outOf(C, P, F, S, n2);
        if (!w) continue;
        const sc = -2 * Math.min(F.s, 10) + w.hf.t + 30 * (1 - w.sinT) + w.da + 10 + ALIGN * (1 - C.w) + Math.abs(C.aDeg) * 0.01;
        if (!best || sc < best.score) best = { score: sc, gate: { O: S, u: n2, hf: w.hf, hl: w.hl, sinT: w.sinT, gw: w.gw, miss: false, branch: { S } } };
      }
    }
    // The dog-leg: on past the car park, a quarter turn, then beside the works to the boundary
    for (const t1 of [BEND, BEND + 4, BEND + 10, BEND + 20, BEND + 35]) {
      const K = [O[0] + u[0] * t1, O[1] + u[1] * t1];
      if (C.F.sd(K[0], K[1]) < Wr / 2 + 2 || !inFence(C, O, K, Wr / 2 + 1, 0) || !legClear(C, P, F.tx, F.ty, O, K)) break;
      for (const k of [1, -1]) {
        const v = [-u[1] * k, u[0] * k], w = outOf(C, P, F, K, v);
        // net.js uses at most 48% of either piece for a quarter bend.
        // Keep a 9 m inside radius for delivery vehicles on the exit leg.
        if (!w || w.hf.t * 0.48 < 9 + Wr / 2) continue;
        const sc = -2 * Math.min(F.s, 10) + t1 + w.hf.t + 30 * (1 - w.sinT) + w.da + ALIGN * (1 - C.w) + Math.abs(C.aDeg) * 0.01;
        if (!best || sc < best.score) best = { score: sc, gate: { O, u: v, hf: w.hf, hl: w.hl, sinT: w.sinT, gw: w.gw, miss: false, leg: { t1, K, u } } };
      }
    }
    return best;
  };

  /* Stages 1 to 4 over a set of turns: the best place that fits with a way in, or null */
  const search = cs => {
    // 1. Every place on a coarse grid where the thinned points fit, allowing for the grid
    const tolC = -(Math.SQRT2 * step / 2 + 0.75 * step), coarseFits = [];
    for (const C of cs) {
      const pb = boxOf(C.Pc), fb = C.F.b;
      const tx0 = fb.x0 - pb.x0, tx1 = fb.x1 - pb.x1, ty0 = fb.y0 - pb.y0, ty1 = fb.y1 - pb.y1;
      if (tx1 < tx0 - 2 || ty1 < ty0 - 2) continue;
      for (let tx = tx0; tx <= tx1 + 1e-9; tx += step) for (let ty = ty0; ty <= ty1 + 1e-9; ty += step) {
        const s = slack(C, C.Pc, tx, ty, tolC);
        if (s >= tolC) coarseFits.push({ C, tx, ty, s });
      }
    }
    let best = null;
    if (coarseFits.length) {
      for (const F of coarseFits) F.score = scoreOf(F);
      coarseFits.sort((a, b) => a.score - b.score);
      // 2. The best of them slid to 0.5 m on the finer points, 3. then checked on every point
      const fine = [], seen = new Set();
      for (const F of coarseFits.slice(0, 60)) {
        if (!isFinite(F.score)) break;
        for (let dx = -step; dx <= step + 1e-9; dx += 0.5) for (let dy = -step; dy <= step + 1e-9; dy += 0.5) {
          const tx = Math.round((F.tx + dx) * 2) / 2, ty = Math.round((F.ty + dy) * 2) / 2, key = F.C.aDeg + ',' + F.C.q + ',' + tx + ',' + ty;
          if (seen.has(key)) continue;
          seen.add(key);
          const s = slack(F.C, F.C.Pm, tx, ty, -0.5);
          if (s < -0.5) continue;
          const G = { C: F.C, tx, ty, s };
          G.score = scoreOf(G);
          if (isFinite(G.score)) fine.push(G);
        }
      }
      fine.sort((a, b) => a.score - b.score);
      for (const G of fine.slice(0, 80)) {
        const s = exactSlack(G.C, G.tx, G.ty, 0);
        if (s >= 0) { G.s = s; G.score = scoreOf(G); best = G; break; }
      }
    }
    // 4. The road side out of the straight road's reach (or no straight way out at all): a dog-leg
    if (sp0 && coarseFits.length && (!best || (acc && best.gate && best.gate.miss))) {
      const legs = [];
      for (const F of coarseFits.slice().sort((a, b) => b.s - a.s).slice(0, 4000)) { const L = legOf(F, F.C.Pc); if (L) legs.push(Object.assign({}, F, L)); }
      legs.sort((a, b) => a.score - b.score);
      let got = null;
      for (const F of legs.slice(0, 30)) {
        for (let dx = -step; dx <= step + 1e-9 && !got; dx += 0.5) for (let dy = -step; dy <= step + 1e-9 && !got; dy += 0.5) {
          const tx = Math.round((F.tx + dx) * 2) / 2, ty = Math.round((F.ty + dy) * 2) / 2;
          if (slack(F.C, F.C.Pm, tx, ty, -0.5) < -0.5) continue;
          const s = exactSlack(F.C, tx, ty, 0);
          if (s < 0) continue;
          const G = { C: F.C, tx, ty, s }, L = legOf(G, F.C.Pm);
          if (L) got = Object.assign(G, L);
        }
        if (got) break;
      }
      if (got) best = got;
    }
    return best;
  };
  let best = search(cands);
  /* 6. Nothing fits square to the plot's own sides: the works turned to any angle, every 5° and then
     a degree either side of the best (the way nesting tools try each part at many turns). A plot
     often has the most room on its diagonal.                                                  */
  if (!best) {
    const tried = cands.map(C => C.aDeg), sweep = [];
    for (let k = -8; k <= 9; k++) { const a = k * 5; if (!tried.some(t => Math.abs(t - a) < 2)) sweep.push({ a: a * D2R, w: 0, sweep: true }); }
    const more = candsOf(sweep);
    best = search(more);
    if (best) {
      const a0 = best.C.aDeg, near = [];
      for (const da of [-3, -2, -1, 1, 2, 3]) if (!tried.some(t => Math.abs(t - a0 - da) < 0.5)) near.push({ a: (a0 + da) * D2R, w: 0, sweep: true });
      const b2 = search(candsOf(near));
      if (b2 && b2.score < best.score) best = b2;
    }
    cands.push(...more);
  }
  // A way in for place F: the straight road, else a dog-leg or a branch (to meet the road side)
  const wayIn = (F, P) => {
    F.score = scoreOf(F);
    if (isFinite(F.score) && !(F.gate && F.gate.miss)) return true;
    const straight = { score: F.score, gate: F.gate }, L = sp0 ? legOf(F, P) : null;
    if (L) { F.score = L.score; F.gate = L.gate; return true; }
    Object.assign(F, straight);
    return isFinite(F.score);
  };
  // Room first; a metre of it is worth 200 m of road, and missing the road side two metres
  const rank = F => F.s - 0.005 * F.score;
  let short = 0;
  if (!best) {
    // 5. Nothing fits, or nothing with a way in: of the places leaving the least outside (within a
    // metre of the best), one the road reaches, slid to 0.5 m
    const pool = [];
    let top = -Infinity;
    for (const C of cands) {
      const pb = boxOf(C.Pc), fb = C.F.b;
      const cx = (fb.x0 + fb.x1) / 2 - (pb.x0 + pb.x1) / 2, cy = (fb.y0 + fb.y1) / 2 - (pb.y0 + pb.y1) / 2;
      // On an L-shaped plot one axis may have almost no play while
      // the other needs to slide all the way into the longer arm.
      const reach = (land, plant) => Math.max(6, Math.min(60, Math.abs(land - plant) / 2 + 2));
      const sx = reach(fb.x1 - fb.x0, pb.x1 - pb.x0), sy = reach(fb.y1 - fb.y0, pb.y1 - pb.y0);
      for (let tx = cx - sx; tx <= cx + sx; tx += 2) for (let ty = cy - sy; ty <= cy + sy; ty += 2) {
        const s = slack(C, C.Pc, tx, ty, top - 1);
        if (s >= top - 1) { pool.push({ C, tx, ty, s }); if (s > top) top = s; }
      }
    }
    const near = pool.filter(F => F.s >= top - 1).sort((a, b) => b.s - a.s).slice(0, 300);
    let pick = null;
    for (const F of near) if (wayIn(F, F.C.Pc) && (!pick || rank(F) > rank(pick))) pick = F;
    const has = !!pick;
    if (!pick) pick = near[0];
    let got = null;
    for (let dx = -2; dx <= 2; dx += 0.5) for (let dy = -2; dy <= 2; dy += 0.5) {
      const G = { C: pick.C, tx: Math.round((pick.tx + dx) * 2) / 2, ty: Math.round((pick.ty + dy) * 2) / 2 };
      G.s = exactSlack(G.C, G.tx, G.ty, got ? got.s - 1 : -Infinity);
      if (got && G.s < got.s - 1) continue;
      if (has ? !wayIn(G, G.C.Pm) : !isFinite(G.score = scoreOf(G, true))) continue;
      if (!got || rank(G) > rank(got)) got = G;
    }
    best = got || Object.assign(pick, { score: scoreOf(pick, true) });
    short = Math.max(0, -best.s);
  }
  const map = apply(d, best, en, { lat0, lon0, Wr, f, spurId, acc });
  // No clean way in: the road meets the fence where its gate will not fit, or it never reaches it
  const g = best.gate, looseGate = !!sp0 && (!g || (!g.leg && !g.branch && !isFinite(scoreOf(Object.assign({}, best)))));
  return { ok: !short, short: R2(short), room: R2(best.s), angle: best.C.aDeg, turns: best.C.q, free: !!best.C.sweep, missAccess: !!(g && g.miss), looseGate, map };
}

/* The design turned q quarters and moved by (tx, ty), the land the plot turned by -a, the entrance
   road run out to the boundary through a gate where it crosses the fence. */
function apply(d, F, en, { lat0, lon0, Wr, f, spurId, acc }) {
  const { C, tx, ty } = F, q = C.q;
  const T = p => { const r = rot(p, q); return [R2(r[0] + tx), R2(r[1] + ty)]; };
  for (const y of d.yards) { const p = T([y.x, y.y]); y.x = p[0]; y.y = p[1]; y.rot = ((y.rot || 0) + 90 * q) % 360; }
  for (const it of d.items) { const p = T([it.x, it.y]); it.x = p[0]; it.y = p[1]; it.rot = (((it.rot || 0) + 90 * q) % 360 + 360) % 360; }
  for (const w of d.wires || []) { const p = T([w.x, w.y]), R = v => { const r = rot(v, q); return [R2(r[0]), R2(r[1]), ...v.slice(2)]; }; w.x = p[0]; w.y = p[1]; for (const e of [w.a, w.b]) if (e.at) e.at = R(e.at); if (w.pts) w.pts = w.pts.map(R); }
  const s = d.site;
  s.land = cleanPg(C.land);
  const land0 = s.land[0].slice();
  delete s.fenceLine;
  s.north = C.aDeg;
  s.geo = { lat: lat0, lon: lon0, a: C.aDeg };
  const spur = d.items.find(i => i.id === spurId);
  let leg2 = null;
  // A road from S along u for L: shortened until both corners of its end are on the land (where
  // the boundary jogs near the end, a corner can cross a side the road itself does not meet)
  const onLand = (S, u, L, min = 1) => {
    const n = [-u[1], u[0]];
    for (let k = 0; k < 80 && L > min; k++, L -= 0.25) {
      const E = [S[0] + u[0] * L, S[1] + u[1] * L];
      if ([1, -1].every(j => sdist([E[0] + n[0] * j * Wr / 2, E[1] + n[1] * j * Wr / 2], C.land) >= 0.02)) break;
    }
    return R2(L);
  };
  const outPiece = (S, u, g) => {
    // From S to the boundary, short of it by what keeps both its corners on the land on the slant
    const e = C.land[g.hl.i], e2 = C.land[(g.hl.i + 1) % C.land.length], le = Math.hypot(e2[0] - e[0], e2[1] - e[1]) || 1;
    const sinL = Math.max(0.2, Math.abs((e2[0] - e[0]) * u[1] - (e2[1] - e[1]) * u[0]) / le), cosL = Math.sqrt(Math.max(0, 1 - sinL * sinL));
    const reach = onLand(S, u, (g.hl.p[0] - S[0]) * u[0] + (g.hl.p[1] - S[1]) * u[1] - (Wr / 2) * cosL / sinL - 0.05);
    return { id: 'rd8', type: 'road', x: R2(S[0] + u[0] * reach / 2), y: R2(S[1] + u[1] * reach / 2), rot: ((Math.round(Math.atan2(u[1], u[0]) / D2R) % 360) + 360) % 360, desig: 'RD2', P: { L: reach, W: Wr, cl: 'on', tag: 'off' } };
  };
  if (spur && F.gate && F.gate.branch) {
    // A branch off the ring road's leg, square to it, out to the boundary; the first entrance road
    // stays as the way to the control building
    const S = F.gate.branch.S.map(R2);
    leg2 = outPiece(S, F.gate.u, F.gate);
    d.items.push(leg2);
    s.gateW = Math.min(20, Math.max(+s.gateW || 0, Math.ceil(F.gate.gw * 2) / 2));
  } else if (spur && F.gate && F.gate.leg) {
    // A dog-leg: the entrance road runs on to the bend; a second piece from there to the boundary
    const g = F.gate, { t1, u: u1 } = g.leg, L0 = spur.P.L, inner = [spur.x - u1[0] * L0 / 2, spur.y - u1[1] * L0 / 2];
    const L = R2(L0 + t1);
    spur.P.L = L; spur.x = R2(inner[0] + u1[0] * L / 2); spur.y = R2(inner[1] + u1[1] * L / 2);
    const K = [R2(inner[0] + u1[0] * L), R2(inner[1] + u1[1] * L)];
    leg2 = outPiece(K, g.u, g);
    d.items.push(leg2);
    s.gateW = Math.min(20, Math.max(+s.gateW || 0, Math.ceil(g.gw * 2) / 2));
  } else if (spur && F.gate) {
    const g = F.gate, u = g.u;
    // The road's inner end stays at the ring; its outer end at the boundary, short of it by what
    // keeps both its corners on the land where it meets the boundary on the slant
    const L0 = spur.P.L, inner = [spur.x - u[0] * L0 / 2, spur.y - u[1] * L0 / 2];
    const e = C.land[g.hl.i], e2 = C.land[(g.hl.i + 1) % C.land.length], le = Math.hypot(e2[0] - e[0], e2[1] - e[1]) || 1;
    const sinL = Math.max(0.2, Math.abs((e2[0] - e[0]) * u[1] - (e2[1] - e[1]) * u[0]) / le), cosL = Math.sqrt(Math.max(0, 1 - sinL * sinL));
    const reach = onLand(inner, u, (g.hl.p[0] - inner[0]) * u[0] + (g.hl.p[1] - inner[1]) * u[1] - (Wr / 2) * cosL / sinL - 0.05);
    const L = R2(Math.max(L0 / 2, reach));
    spur.P.L = L; spur.x = R2(inner[0] + u[0] * L / 2); spur.y = R2(inner[1] + u[1] * L / 2);
    s.gateW = Math.min(20, Math.max(+s.gateW || 0, Math.ceil(g.gw * 2) / 2));
  }
  // The entrance road ends on the land, short of the car park at most (it may stick out where no
  // gate fits, or where it reaches the boundary short of the place the gate was meant for)
  if (spur && !(leg2 && F.gate && F.gate.leg)) {
    const r = (spur.rot || 0) * D2R, u = [Math.cos(r), Math.sin(r)], L0 = spur.P.L, inner = [spur.x + u[0] * L0 / 2, spur.y + u[1] * L0 / 2];
    const L = onLand(inner, [-u[0], -u[1]], L0, d.items.some(i => i.id === 'rd7') ? L0 - 3 : 1);
    if (L < L0 - 0.01) { spur.P.L = L; spur.x = R2(inner[0] - u[0] * L / 2); spur.y = R2(inner[1] - u[1] * L / 2); }
  }
  const lb = bbox(s.land), sx = -lb.x0, sy = -lb.y0;
  settleLand(d);
  // With no entrance road, the gate on the fence nearest the road side, else the control building
  if (!(spur && F.gate)) {
    const fence = f > 0 ? offset(s.land, -f).pg : s.land, b = d.items.find(i => i.id === 'cb1');
    let m = b ? [b.x, b.y] : null;
    // the middle of the road side, moved with the land
    if (acc && C.accS) m = [(C.accS[0][0] + C.accS[1][0]) / 2 + s.land[0][0] - land0[0], (C.accS[0][1] + C.accS[1][1]) / 2 + s.land[0][1] - land0[1]];
    if (fence && m) {
      const e = edgeNear(m, fence), a = fence[e.i], b2 = fence[(e.i + 1) % fence.length];
      s.gateEdge = e.i; s.gatePos = Math.round(Math.hypot(e.q[0] - a[0], e.q[1] - a[1]) / (Math.hypot(b2[0] - a[0], b2[1] - a[1]) || 1) * 10000) / 10000;
    }
  }
  // The gate where the road crosses the fence: on the side it crosses, at that place along it
  if (spur && F.gate) {
    const fence = f > 0 ? offset(s.land, -f).pg : s.land;
    const way = leg2 || spur, r = (way.rot || 0) * D2R, u = [Math.round(Math.cos(r)), Math.round(Math.sin(r))];
    // the entrance runs out toward its start; the dog-leg's second piece, toward its end
    const out = leg2 ? u : [-u[0], -u[1]], inner = leg2 ? [leg2.x - u[0] * leg2.P.L / 2, leg2.y - u[1] * leg2.P.L / 2] : [spur.x + u[0] * spur.P.L / 2, spur.y + u[1] * spur.P.L / 2];
    const h = rayHit(inner, out, fence);
    if (h) {
      const a = fence[h.i], b = fence[(h.i + 1) % fence.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      s.gateEdge = h.i;
      s.gatePos = Math.round(Math.hypot(h.p[0] - a[0], h.p[1] - a[1]) / L * 10000) / 10000;
    }
  }
  const e = bbox(s.land);
  d.draw.sheet = Math.max(e.x1 - e.x0, e.y1 - e.y0) > 260 ? 'A0' : 'A1';
  // Where a point of the design as laid out has gone
  return p => { const r = rot(p, q); return [r[0] + tx + sx, r[1] + ty + sy]; };
}
