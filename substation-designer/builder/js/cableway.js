/* What the site still needs, found a place in one step: kiosks for the bays without one, the cable
   trench that reaches what the trench network does not, and the masts over what lightning reaches.

   bareBays(S)              the bays with a breaker that no kiosk serves (rules.js)
   nearBay(S, p)            the bay a kiosk put down at p serves
   placeFor(d, ids)         a kiosk beside each of these bays, where the Quick Builder puts one
   trenchTo(d, S, ids, lay) a trench from the network to each of these (plant, a kiosk, an indoor
                            switchboard's building), the nearest first, each one laid carrying
                            the next. Gives the ids of the pieces drawn.

   trenchFor(d, S, a, b)    the trench a cable from one connection point to another needs: none where
                            the trenches lead there already, else the least that joins the two,
                            straight or by way of a trench that is there. Gives the ids.
   trenchWith(d, S, w)      the same for a cable as it is drawn (d.wires)
   wallAt(S, p, from, r)    where the end of a trench drawn at p meets the plant it goes to
   mastsFor(d, S)           masts on clear ground until the rolling sphere touches no conductor, each
                            where it shields the most of what is still open. Gives their ids.

   A trench's way is the shortest over a half-metre grid square to the nearest switchyard: clear of every
   foundation, building and mast, inside the fence, over a road only straight across (net.js puts
   the ducts under it), with as few corners as it can. */

import { nextId } from './model.js';
import { bareBays, trenchNet, itemFoot, groundOf, gapBetween } from './rules.js';
import { addRoute, endsOf, paramsOf, wallT } from './net.js';
import { network, served, reaches, FULL } from './cables.js';
import { fenceOf, sdist, edgeNear } from './plot.js';
import { placeKiosks } from './generator.js';
import { earthed, exposedAt, livePoints, packSegs } from './shield.js';
import { DEFS, resolveParams } from './library.js';
import { mastFoot } from './parts/lightning-mast.js';
import { classOf } from './classes.js';
import { pointOf, wireFigs } from './conductors.js';
import { inTrench } from './parts/connection.js';

const STEP = 0.5, W = 0.6, EDGE = 0.1, CORNER = 3, ROAD = 2;
const SECOND = 25;  // metres a branch goes out of its way before a second trench leaves the building
const REACH = 20;   // a kiosk put down serves a bay this near it
const R2 = v => Math.round(v * 100) / 100;

export { bareBays };
export function nearBay(S, p, all = bareBays(S)) {
  let best = null, bd = REACH;
  for (const b of all) { const g = -Math.min(0, sdist(p, b.strip)); if (g < bd) { bd = g; best = b; } }
  return best;
}
export function placeFor(d, ids) {
  const n = d.items.length;
  placeKiosks({ d, o: { kiosks: true }, only: new Set(ids) });
  return d.items.slice(n).map(i => i.id);
}

/* The wall a trench's end, drawn at p within r of it, runs into: a building's, a kiosk's, a
   transformer's bund. Straight on from where the piece started (from) where that hits it. */
export function wallAt(S, p, from, r) {
  let best = null;
  const try1 = (id, pg, deep, name) => { const e = edgeNear(p, pg), g = -sdist(p, pg); if (g < r && g > -2 && (!best || g < best.g)) best = { id, pg, deep, g, e, name }; };
  for (const R of Object.values(S.items)) if (['bld', 'kiosk', 'tx', 'tx3', 'pst', 'reactor', 'statcom', 'syncon'].includes(R.item.type)) try1(R.item.id, groundOf(R), R.item.type === 'bld' || R.item.type === 'kiosk' ? 0.3 : 0.05, R.item.desig);
  for (const y of S.yards) if (y.house) try1(y.id, y.house, 0.3, y.yard.name);
  if (!best) return null;
  let q = null;
  if (from) { const L = Math.hypot(p[0] - from[0], p[1] - from[1]), u = L > 0.5 && [(p[0] - from[0]) / L, (p[1] - from[1]) / L]; if (u) for (let t = 0; t < L + r + 1 && !q; t += 0.05) { const v = [from[0] + u[0] * t, from[1] + u[1] * t]; if (sdist(v, best.pg) >= best.deep) q = v; } }
  // (square into its nearest wall)
  if (!q) { const c = best.e.q, n = best.pg.length, a = best.pg[best.e.i], b = best.pg[(best.e.i + 1) % n], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; for (const s of [1, -1]) { const v = [c[0] - s * (b[1] - a[1]) / L * best.deep, c[1] + s * (b[0] - a[0]) / L * best.deep]; if (sdist(v, best.pg) > 0) q = v; } }
  return q && { p: [R2(q[0]), R2(q[1])], kind: 'wall', id: best.id, name: best.name };
}

// What stands on the ground of the site, each its outline
function standing(S) {
  const out = [];
  for (const p of S.prims) {
    if (!['eq', 'bus'].includes(p.L) || p.m !== 'conc') continue;
    if (p.k === 'box' && p.c[2] - p.s[2] / 2 <= 0.4) {
      const c = Math.cos(p.yaw || 0), s = Math.sin(p.yaw || 0), a = p.s[0] / 2, b = p.s[1] / 2;
      out.push({ pg: [[-a, -b], [a, -b], [a, b], [-a, b]].map(v => [p.c[0] + v[0] * c - v[1] * s, p.c[1] + v[0] * s + v[1] * c]) });
    } else if (p.k === 'cyl' && Math.min(p.p[2], p.p[2] + p.a[2] * p.len) <= 0.4) { const r = p.r; out.push({ pg: [[-r, -r], [r, -r], [r, r], [-r, r]].map(v => [p.p[0] + v[0], p.p[1] + v[1]]) }); }
  }
  for (const R of Object.values(S.items)) if (!['trench', 'duct', 'road', 'barrier', 'nwall', 'wire'].includes(R.item.type)) out.push({ pg: groundOf(R) });
  for (const y of S.yards) if (y.house) out.push({ pg: y.house });
  return out;
}

export function mastsFor(d, S) {
  const Rs = d.site.Rs || 24, live = livePoints(S), top = Math.max(...live.map(p => p[2])), h = Math.min(45, Math.round(top + 12)), out = [];
  const half = Math.max(1.1, mastFoot(resolveParams(DEFS.mast, { h }, classOf(132)))), fence = fenceOf(d.site).pg, N = Math.max(...S.yards.map(y => y.sf.N)) / 1000;
  const taken = standing(S).map(o => o.pg);
  for (const R of Object.values(S.items)) if (['trench', 'duct', 'road'].includes(R.item.type)) taken.push(itemFoot(R));
  for (const R of Object.values(S.items)) if (R.item.type === 'nwall') taken.push(itemFoot(R));   // (a trench may pass under it, a mast stands clear)
  // (its steel is narrow at the height of the conductors: N and half a metre from the live parts)
  const near = livePoints(S, 1).concat(S.bays.flatMap(b => b.placed.flatMap(R => (R.term || []).flatMap(t => Object.values(t).map(v => R.toWorld(v))))));
  const free = p => sdist(p, fence) > half + 0.3 && !taken.some(g => -sdist(p, g) < half + 0.2) && !near.some(q => Math.hypot(q[0] - p[0], q[1] - p[1]) < N + 1);
  const segs = earthed(S);
  let pk = packSegs(segs), todo = live.filter(p => exposedAt(p, Rs, pk));
  for (let n = 0; todo.length && n < 40; n++) {
    // The clear ground round the first point still open, and how much of what is open near it each shields
    const P = todo[0], some = todo.filter(q => Math.hypot(q[0] - P[0], q[1] - P[1]) < 2 * Rs), every = Math.max(1, Math.floor(some.length / 40)), probe = some.filter((q, i) => i % every === 0), cand = [];
    for (let r = 0; r <= Rs * 0.8 && cand.length < 40; r += 2) for (let k = 0, m = Math.max(1, Math.round(Math.PI * r)); k < m && cand.length < 40; k++) {
      const t = 2 * Math.PI * k / m, p = [R2(P[0] + r * Math.cos(t)), R2(P[1] + r * Math.sin(t))];
      if (free(p)) cand.push(p);
    }
    let best = null, most = 0;
    for (const p of cand) { const F = packSegs(segs.concat([[[p[0], p[1], 0], [p[0], p[1], h]]])), shut = probe.filter(q => !exposedAt(q, Rs, F)).length; if (shut > most) { most = shut; best = p; } }
    if (!best) { todo = todo.filter(q => Math.hypot(q[0] - P[0], q[1] - P[1]) > 3); continue; }
    const a = best, id = nextId(d, 'i');
    let k = 1; while (d.items.some(i => i.desig === 'LM' + k)) k++;
    d.items.push({ id, type: 'mast', x: a[0], y: a[1], rot: 0, desig: 'LM' + k, P: { h } });
    out.push(id);
    taken.push([[a[0] - half, a[1] - half], [a[0] + half, a[1] - half], [a[0] + half, a[1] + half], [a[0] - half, a[1] + half]]);
    segs.push([[a[0], a[1], 0], [a[0], a[1], h]]); pk = packSegs(segs);
    todo = todo.filter(q => exposedAt(q, Rs, pk));
  }
  return out;
}

class Heap {
  constructor() { this.a = []; }
  push(k, v) { const a = this.a; let i = a.length; a.push([k, v]); while (i) { const j = (i - 1) >> 1; if (a[j][0] <= a[i][0]) break; [a[i], a[j]] = [a[j], a[i]]; i = j; } }
  pop() {
    const a = this.a, top = a[0], end = a.pop();
    if (a.length) { a[0] = end; for (let i = 0; ;) { let j = 2 * i + 1; if (j >= a.length) break; if (j + 1 < a.length && a[j + 1][0] < a[j][0]) j++; if (a[i][0] <= a[j][0]) break; [a[i], a[j]] = [a[j], a[i]]; i = j; } }
    return top;
  }
  get size() { return this.a.length; }
}

export function trenchTo(d, S, ids, lay) {
  const out = [];
  let todo = ids.slice();
  for (let n = 0; todo.length && n < 60; n++) {
    const way = nearestWay(d, S, todo);
    if (!way) break;
    todo = todo.filter(id => id !== way.id);
    for (let i = 0; i + 1 < way.pts.length; i++) out.push(...addRoute(d, 'trench', way.pts[i], way.pts[i + 1], { P: { W: way.W, tag: 'off' } }));
    if (todo.length) S = lay(d);
  }
  return out;
}

/* ---- The trench a cable needs ------------------------------------------------------------------ */
// The outline a point is reached by, and where on it the cable goes: its plant's ground, its building,
// or the place itself; for what is off the site, the fence where it comes nearest
function reachOf(d, S, p) {
  const at = (p.lead ? p.lead.at(-1) : p.p).slice(0, 2), R = p.ext !== 'off' && S.items[p.o], y = S.yards.find(v => v.id === p.o), fence = fenceOf(d.site).pg;
  if (sdist(at, fence) < 1.5) {
    const e = edgeNear(at, fence), a = fence[e.i], b = fence[(e.i + 1) % fence.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, n = [-(b[1] - a[1]) / L, (b[0] - a[0]) / L];
    const q = [1, -1].map(s => [e.q[0] + n[0] * s * 1.6, e.q[1] + n[1] * s * 1.6]).find(v => sdist(v, fence) > 0) || e.q;
    return { foot: [q], p: q };
  }
  if (R) return { foot: groundOf(R), p: at, wall: true, deep: R.item.type === 'bld' || R.item.type === 'kiosk' ? 0.3 : 0.05 };
  if (y && y.house) return { foot: y.house, p: at, wall: true, deep: 0.3 };
  return { foot: [at], p: at };
}
// How wide a trench these cables ask for: the narrowest they leave room in
const WIDE = [0.6, 0.9, 1.2, 1.5];
function widthFor(n, D) {
  const P = resolveParams(DEFS.trench, {}, classOf(132)), dep = Math.max(0.1, P.D - 0.1 - P.coverT);
  return WIDE.find(w => n * D * D / ((w - 2 * wallT(w)) * dep) <= FULL) || WIDE.at(-1);
}
// Whether the trenches lead from one point to the other as they are
export function leads(d, S, a, b, N = network(d)) { return served(N, reachOf(d, S, a), reachOf(d, S, b)); }
export function trenchFor(d, S, a, b, { n = 1, D = 0.06 } = {}) {
  const A = reachOf(d, S, a), B = reachOf(d, S, b), N = network(d), W = widthFor(n, D);
  if (served(N, A, B) || Math.hypot(A.p[0] - B.p[0], A.p[1] - B.p[1]) < 1.5) return [];
  // The runs of trench there are, each in one piece, and which of them reach either end
  const run = N.nodes.map((_, i) => i), top = i => { while (run[i] !== i) i = run[i]; return i; };
  N.adj.forEach((l, i) => l.forEach(e => { run[top(i)] = top(e.n); }));
  const runs = new Map();
  for (const s of N.pieces) { const k = top(s.pts[0].n); if (!runs.has(k)) runs.set(k, []); runs.get(k).push(s); }
  const near = (E, l) => reaches({ pieces: l }, E), ends = E => { const l = [...runs.values()].filter(q => near(E, q)); return { E, pieces: l.flat().map(s => s.it.id), on: l }; };
  const a0 = ends(A), b0 = ends(B), used = new Set([...a0.on, ...b0.on]);
  const go = (x, y) => search(d, S, { p0: A.p, W, starts: spec(S, x), aims: [Object.assign({ id: 1, centre: true }, spec(S, y))] });
  const straight = go(a0, b0);
  let best = straight ? { cost: straight.cost, ways: [straight] } : null;
  const far = l => Math.min(...l.map(s => Math.min(...[s.a, s.b].map(p => Math.hypot(p[0] - A.p[0], p[1] - A.p[1]) + Math.hypot(p[0] - B.p[0], p[1] - B.p[1])))));
  for (const l of [...runs.values()].filter(q => !used.has(q)).sort((p, q) => far(p) - far(q)).slice(0, 3)) {
    const via = { pieces: l.map(s => s.it.id) }, u = go(a0, via), v = u && (!best || u.cost < best.cost) && go(b0, via);
    if (v && (!best || u.cost + v.cost < best.cost)) best = { cost: u.cost + v.cost, ways: [u, v] };
  }
  const out = [];
  for (const w of best ? best.ways : []) for (let i = 0; i + 1 < w.pts.length; i++) out.push(...addRoute(d, 'trench', w.pts[i], w.pts[i + 1], { P: { W, tag: 'off' } }));
  return out;
}
/* The same for a conductor as it is drawn (d.wires): the trench it needs, laid in the design. None for
   what is not laid in one, was bent by hand or is to be buried direct. */
export function trenchWith(d, S, w) {
  const a = pointOf(S, w.a), b = pointOf(S, w.b), P = resolveParams(DEFS.wire, w.P || {}, wireFigs(d, w));
  if (!a || !b || !inTrench(P.kind) || P.lay === 'direct' || (w.pts && w.pts.length)) return [];
  return trenchFor(d, S, a, b, { n: P.kind === 'cable' ? (P.ph === '1' ? 1 : 3) * P.n : 1, D: P.d / 1000 });
}
// One end of a search: the plant or place, and the trenches that reach it already
function spec(S, { E, pieces }) {
  const l = (pieces || []).map(id => S.items[id]).filter(Boolean);
  return { pieces: l, walls: E && E.wall ? [{ pg: E.foot, deep: E.deep, near: E.p, cost: 0 }] : [], spots: E && !E.wall ? [E.p] : [], lanes: l.map(R => ({ pg: itemFoot(R), R })) };
}

const DIR = [[1, 0], [0, 1], [-1, 0], [0, -1]];
// The shortest way from the network to the nearest of these: { id, pts, W }
function nearestWay(d, S, ids) {
  const N = trenchNet(S), at = id => { const R = S.items[id], y = S.yards.find(v => v.id === id); return R ? groundOf(R) : y && y.house; };
  const aim = ids.map(id => ({ id, pg: at(id) })).filter(a => a.pg && a.pg.length);
  if (!aim.length || !N.roots.length) return null;
  // Where it may start: along the trenches that are reached, and round the control building
  const roots = new Set(N.roots.map(R => R.item.id)), pieces = N.reached.filter(R => R.item.type === 'trench');
  const starts = { pieces, walls: N.reached.filter(R => roots.has(R.item.id)).map(R => ({ pg: itemFoot(R), deep: 0.3, cost: pieces.length ? SECOND : 0 })), spots: [] };
  // (a trench already drawn from one of them, not joined to the rest, is a way to it)
  const aims = aim.map(t => {
    const pgs = [t.pg], left = N.cutRoutes.slice();
    for (let more = true; more;) { more = false; for (let i = left.length; i--;) if (pgs.some(p => gapBetween(p, itemFoot(left[i])) < 0.5)) { pgs.push(itemFoot(left[i])); left.splice(i, 1); more = true; } }
    return { id: t.id, walls: [{ pg: t.pg, deep: S.items[t.id] && S.items[t.id].item.type !== 'kiosk' ? (S.items[t.id].item.type === 'syncon' ? 0 : 0.05) : 0.3 }], lanes: pgs.slice(1).map(pg => ({ pg })), spots: [] };
  });
  return search(d, S, { p0: aim[0].pg[0], W, starts, aims });
}
/* The shortest way over the grid from any of the starts (trenches, by their centre line; walls, from
   inside them; spots, from the clear ground nearest) to any of the aims, the same. */
function search(d, S, { p0, W, starts, aims }) {
  // The grid: square to the nearest yard to the first of them
  const yd = d.yards.slice().sort((a, b) => Math.hypot(a.x - p0[0], a.y - p0[1]) - Math.hypot(b.x - p0[0], b.y - p0[1]))[0];
  const th = (yd ? yd.rot || 0 : 0) * Math.PI / 180, c = Math.cos(th), s = Math.sin(th);
  const inG = p => [p[0] * c + p[1] * s, -p[0] * s + p[1] * c], outG = q => [q[0] * c - q[1] * s, q[0] * s + q[1] * c];
  const fence = fenceOf(d.site).pg.map(inG), fx = fence.map(p => p[0]), fy = fence.map(p => p[1]);
  const x0 = Math.min(...fx), y0 = Math.min(...fy), nx = Math.ceil((Math.max(...fx) - x0) / STEP) + 1, ny = Math.ceil((Math.max(...fy) - y0) / STEP) + 1;
  if (nx * ny > 1.5e6) return null;
  const XY = i => [x0 + (i % nx) * STEP, y0 + Math.floor(i / nx) * STEP];
  // Every cell within m of an outline, and how far in it stands
  const each = (pg, m, fn) => {
    const px = pg.map(p => p[0]), py = pg.map(p => p[1]);
    const a = Math.max(0, Math.floor((Math.min(...px) - m - x0) / STEP)), b = Math.min(nx - 1, Math.ceil((Math.max(...px) + m - x0) / STEP));
    const e = Math.max(0, Math.floor((Math.min(...py) - m - y0) / STEP)), f = Math.min(ny - 1, Math.ceil((Math.max(...py) + m - y0) / STEP));
    for (let j = e; j <= f; j++) for (let i = a; i <= b; i++) { const q = [x0 + i * STEP, y0 + j * STEP], g = sdist(q, pg); if (g > -m) fn(j * nx + i, g, q); }
  };
  const shut = new Uint8Array(nx * ny), skirt = new Uint8Array(nx * ny), road = new Uint8Array(nx * ny), goal = new Int16Array(nx * ny).fill(-1), lane = new Uint8Array(nx * ny), from = new Map();
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) if (sdist([x0 + i * STEP, y0 + j * STEP], fence) < W / 2 + 1) shut[j * nx + i] = 1;
  for (const o of standing(S)) each(o.pg.map(inG), W / 2 + EDGE, i => { shut[i] = 1; });
  for (const R of Object.values(S.items)) if (R.item.type === 'road') each(itemFoot(R).map(inG), 0.5, i => { road[i] = 1; });
  for (const R of starts.pieces) {
    const [a, b] = endsOf(R.item, paramsOf(R.item)).map(inG), L = Math.hypot(b[0] - a[0], b[1] - a[1]), u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
    each(itemFoot(R).map(inG), 0.4, (i, g, q) => {
      const far = (q[0] - a[0]) * u[0] + (q[1] - a[1]) * u[1], t = Math.max(0, Math.min(L, far)), on = [a[0] + u[0] * t, a[1] + u[1] * t], off = Math.hypot(q[0] - on[0], q[1] - on[1]);
      skirt[i] = 1;
      // (not from past its end, where a branch would leave beside it)
      if (Math.abs(far - t) < 0.01 && off <= STEP * 0.71 && (!from.has(i) || from.get(i).off > off)) from.set(i, { off, on, u });
    });
  }
  const M = W / 2 + EDGE, ring = (wall, fn) => each(wall, M + STEP, (i, g) => { if (g < -M && !shut[i]) fn(i); });
  // (the clear ground about a place that stands among foundations: the nearest of it, and a little more)
  const about = (p, fn) => {
    let dm = 6;
    const at = i => { const q = XY(i); return Math.hypot(q[0] - p[0], q[1] - p[1]); }, box = m => [[p[0] - m, p[1] - m], [p[0] + m, p[1] - m], [p[0] + m, p[1] + m], [p[0] - m, p[1] + m]];
    each(box(5), 0, i => { if (!shut[i] && !road[i]) dm = Math.min(dm, at(i)); });
    each(box(5.8), 0, i => { if (!shut[i] && !road[i] && at(i) <= dm + 0.75) fn(i, at(i)); });
  };
  const toward = (w, i) => { if (!w.near) return 0; const q = XY(i), n = inG(w.near); return 0.4 * Math.hypot(q[0] - n[0], q[1] - n[1]); };
  for (const w of starts.walls) { const wall = w.pg.map(inG); ring(wall, i => { if (!from.has(i)) from.set(i, { off: w.cost + toward(w, i), wall, deep: w.deep }); }); }
  for (const p of starts.spots) about(inG(p), (i, dd) => { if (!from.has(i)) from.set(i, { off: dd, spot: true }); });
  // lane: 0 a wall to run into, 1 a trench to join, 2 a place to stop at; more: what ending there costs
  const more = new Map(), walls = [], lanes = new Map();
  aims.forEach((t, k) => {
    for (const w of t.walls) { const wall = w.pg.map(inG), n = walls.push({ wall, deep: w.deep }) - 1; ring(wall, i => { if (goal[i] < 0 && !from.has(i)) { goal[i] = k; lane[i] = 0; lanes.set(i, n); more.set(i, toward(w, i)); } }); }
    for (const l of t.lanes) each(l.pg.map(inG), 0, i => { if (goal[i] < 0) { goal[i] = k; lane[i] = 1; lanes.set(i, l.R); } });
    for (const p of t.spots) about(inG(p), (i, dd) => { if (goal[i] < 0 && !from.has(i)) { goal[i] = k; lane[i] = 2; more.set(i, dd); } });
  });
  // The search: a cell, the way it was entered, and whether the run is a metre long yet. A branch
  // leaves its trench square, clear of the ground beside it.
  const best = new Float64Array(nx * ny * 8).fill(Infinity), prev = new Int32Array(nx * ny * 8).fill(-1), Q = new Heap();
  const step = (i, k, cost, was) => {
    const x = i % nx + DIR[k][0], y = Math.floor(i / nx) + DIR[k][1], j = y * nx + x;
    if (x < 0 || y < 0 || x >= nx || y >= ny || (shut[j] && goal[j] < 0) || skirt[j] || from.has(j)) return;
    const same = was >= 0 && (was >> 1 & 3) === k, v = j * 8 + k * 2 + (same || road[j] ? 1 : 0), w = cost + STEP * (road[j] ? 1 + ROAD : 1);
    if (w < best[v]) { best[v] = w; prev[v] = was >= 0 ? was : -2 - i; Q.push(w, v); }
  };
  for (const [i, f] of from) for (let k = 0; k < 4; k++) {
    if (!f.u) { if (f.spot || into(XY(i), [-DIR[k][0], -DIR[k][1]], f.wall, f.deep)) step(i, k, f.off, -1); continue; }
    if (Math.abs(f.u[0] * DIR[k][1] - f.u[1] * DIR[k][0]) < 0.5) continue;
    for (let x = i % nx + DIR[k][0], y = Math.floor(i / nx) + DIR[k][1], n = 1; x >= 0 && y >= 0 && x < nx && y < ny && n < 9; x += DIR[k][0], y += DIR[k][1], n++) {
      const j = y * nx + x;
      if (shut[j] && goal[j] < 0) break;
      if (skirt[j] && goal[j] < 0) continue;
      // (its length from the centre line it leaves, not from the cell beside that)
      const at = XY(i), run = n * STEP + (at[0] - f.on[0]) * DIR[k][0] + (at[1] - f.on[1]) * DIR[k][1];
      const v = j * 8 + k * 2 + (run > 0.999 ? 1 : 0), w = f.off + n * STEP;
      if (w < best[v]) { best[v] = w; prev[v] = -2 - i; Q.push(w, v); }
      break;
    }
  }
  let end = -1, cost = 0;
  const LAST = nx * ny * 8;   // (from here up, a way that has arrived, with what ending there costs)
  while (Q.size) {
    const [w, v] = Q.pop();
    if (v >= LAST) { end = v - LAST; cost = w; break; }
    if (w > best[v]) continue;
    const i = v >> 3, k = v >> 1 & 3;
    if (goal[i] >= 0 && !road[i] && (lane[i] || into(XY(i), DIR[k], walls[lanes.get(i)].wall, walls[lanes.get(i)].deep))) { const m = more.get(i) || 0; if (m) Q.push(w + m, v + LAST); else { end = v; cost = w; break; } }
    step(i, k, w, v);
    if ((v & 1) && !road[i]) for (const t of [(k + 1) % 4, (k + 3) % 4]) step(i, t, w + CORNER, v);
  }
  if (end < 0) return null;
  const cells = [];
  let v = end;
  for (; v >= 0; v = prev[v]) cells.push(v);
  const i0 = -2 - v, f0 = from.get(i0);
  cells.reverse();
  // Its corners, from the trench's centre line (or inside the building) to the wall of what it serves
  const pts = [XY(i0)];
  cells.forEach((q, n) => { const nxt = cells[n + 1]; if (nxt == null || (nxt >> 1 & 3) !== (q >> 1 & 3)) pts.push(XY(q >> 3)); });
  const k0 = DIR[cells[0] >> 1 & 3], k1 = DIR[end >> 1 & 3], iE = end >> 3, aim = aims[goal[iE]];
  if (f0.u) { const den = k0[0] * f0.u[1] - k0[1] * f0.u[0], t = ((f0.on[0] - pts[0][0]) * f0.u[1] - (f0.on[1] - pts[0][1]) * f0.u[0]) / den; pts[0] = [pts[0][0] + k0[0] * t, pts[0][1] + k0[1] * t]; }
  else if (f0.wall) pts[0] = into(pts[0], [-k0[0], -k0[1]], f0.wall, f0.deep) || pts[0];
  if (!lane[iE]) {
    // (and never too short a piece to be drawn: a little further in)
    const w = walls[lanes.get(iE)], p = into(pts.pop(), k1, w.wall, w.deep), b = pts.at(-1), more = 1.01 - Math.hypot(p[0] - b[0], p[1] - b[1]);
    pts.push(more > 0 ? [p[0] + k1[0] * more, p[1] + k1[1] * more] : p);
  }
  else if (lane[iE] === 1 && aim.centre) {
    // (on to the centre line of the trench it joins, straight ahead)
    const R = lanes.get(iE), [a, b] = endsOf(R.item, paramsOf(R.item)).map(inG), L = Math.hypot(b[0] - a[0], b[1] - a[1]), u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], p = pts.at(-1), den = k1[0] * u[1] - k1[1] * u[0];
    if (Math.abs(den) > 0.5) { const t = ((a[0] - p[0]) * u[1] - (a[1] - p[1]) * u[0]) / den; if (Math.abs(t) < 1.5) pts[pts.length - 1] = [p[0] + k1[0] * t, p[1] + k1[1] * t]; }
  }
  return { id: aim.id, pts: pts.map(outG).map(p => [R2(p[0]), R2(p[1])]), W, cost };
}
// An end run on, straight ahead, until it is this far inside a wall: null where it passes it by
function into(p, u, wall, deep) {
  for (let t = 0; t <= 2; t += 0.01) { const q = [p[0] + u[0] * t, p[1] + u[1] * t]; if (sdist(q, wall) >= deep) return q; }
  return null;
}
