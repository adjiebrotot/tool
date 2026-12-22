/* What the site still needs, found a place in one step: kiosks for the bays without one, the cable
   trench that reaches what the trench network does not, and the masts over what lightning reaches.

   bareBays(S)              the bays with a breaker that no kiosk serves (rules.js)
   nearBay(S, p)            the bay a kiosk put down at p serves
   placeFor(d, ids)         a kiosk beside each of these bays, where the Quick Builder puts one
   trenchTo(d, S, ids, lay) a trench from the network to each of these (plant, a kiosk, an indoor
                            switchboard's building), the nearest first, each one laid carrying
                            the next. Gives the ids of the pieces drawn.

   wallAt(S, p, from, r)    where the end of a trench drawn at p meets the plant it goes to
   mastsFor(d, S)           masts on clear ground until the rolling sphere touches no conductor, each
                            where it shields the most of what is still open. Gives their ids.

   A trench's way is the shortest over a half-metre grid square to the nearest switchyard: clear of every
   foundation, building and mast, inside the fence, over a road only straight across (net.js puts
   the ducts under it), with as few corners as it can. */

import { nextId } from './model.js';
import { bareBays, trenchNet, itemFoot, groundOf, gapBetween } from './rules.js';
import { addRoute, endsOf, paramsOf } from './net.js';
import { fenceOf, sdist, edgeNear } from './plot.js';
import { placeKiosks } from './generator.js';
import { earthed, exposedAt, livePoints, packSegs } from './shield.js';
import { DEFS, resolveParams } from './library.js';
import { mastFoot } from './parts/lightning-mast.js';
import { classOf } from './classes.js';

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
  for (const R of Object.values(S.items)) if (['bld', 'kiosk', 'tx', 'reactor'].includes(R.item.type)) try1(R.item.id, groundOf(R), R.item.type === 'bld' || R.item.type === 'kiosk' ? 0.3 : 0.05, R.item.desig);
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
  for (const R of Object.values(S.items)) if (!['trench', 'duct', 'road', 'barrier', 'wire'].includes(R.item.type)) out.push({ pg: groundOf(R) });
  for (const y of S.yards) if (y.house) out.push({ pg: y.house });
  return out;
}

export function mastsFor(d, S) {
  const Rs = d.site.Rs || 24, live = livePoints(S), top = Math.max(...live.map(p => p[2])), h = Math.min(45, Math.round(top + 12)), out = [];
  const half = Math.max(1.1, mastFoot(resolveParams(DEFS.mast, { h }, classOf(132)))), fence = fenceOf(d.site).pg, N = Math.max(...S.yards.map(y => y.sf.N)) / 1000;
  const taken = standing(S).map(o => o.pg);
  for (const R of Object.values(S.items)) if (['trench', 'duct', 'road'].includes(R.item.type)) taken.push(itemFoot(R));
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

const DIR = [[1, 0], [0, 1], [-1, 0], [0, -1]];
// The shortest way from the network to the nearest of these: { id, pts, W }
function nearestWay(d, S, ids) {
  const N = trenchNet(S), at = id => { const R = S.items[id], y = S.yards.find(v => v.id === id); return R ? groundOf(R) : y && y.house; };
  const aim = ids.map(id => ({ id, pg: at(id) })).filter(a => a.pg && a.pg.length);
  if (!aim.length || !N.roots.length) return null;
  // The grid: square to the nearest yard to the first of them
  const p0 = aim[0].pg[0], yd = d.yards.slice().sort((a, b) => Math.hypot(a.x - p0[0], a.y - p0[1]) - Math.hypot(b.x - p0[0], b.y - p0[1]))[0];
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
  // Where it may start: along the trenches that are reached, and round the control building
  const roots = new Set(N.roots.map(R => R.item.id));
  for (const R of N.reached) {
    if (R.item.type === 'trench') {
      const [a, b] = endsOf(R.item, paramsOf(R.item)).map(inG), L = Math.hypot(b[0] - a[0], b[1] - a[1]), u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
      each(itemFoot(R).map(inG), 0.4, (i, g, q) => {
        const t = Math.max(0, Math.min(L, (q[0] - a[0]) * u[0] + (q[1] - a[1]) * u[1])), on = [a[0] + u[0] * t, a[1] + u[1] * t], off = Math.hypot(q[0] - on[0], q[1] - on[1]);
        skirt[i] = 1;
        if (off <= STEP * 0.71 && (!from.has(i) || from.get(i).off > off)) from.set(i, { off, on, u });
      });
    } else if (roots.has(R.item.id)) { const wall = itemFoot(R).map(inG); each(wall, W / 2 + EDGE + STEP, (i, g, q) => { if (g < -(W / 2 + EDGE) && !shut[i] && !from.has(i)) from.set(i, { off: 0, wall }); }); }
  }
  // (a trench already drawn from one of them, not joined to the rest, is a way to it)
  aim.forEach((t, k) => {
    const pgs = [t.pg], left = N.cutRoutes.slice();
    for (let more = true; more;) { more = false; for (let i = left.length; i--;) if (pgs.some(p => gapBetween(p, itemFoot(left[i])) < 0.5)) { pgs.push(itemFoot(left[i])); left.splice(i, 1); more = true; } }
    pgs.forEach((p, n) => each(p.map(inG), n ? 0 : W / 2 + EDGE + STEP, (i, g) => { if (n ? goal[i] < 0 : g < -(W / 2 + EDGE) && !shut[i] && goal[i] < 0) { goal[i] = k; lane[i] = n ? 1 : 0; } }));
  });
  const walls = aim.map(t => t.pg.map(inG)), deep = n => (S.items[aim[n].id] && S.items[aim[n].id].item.type !== 'kiosk' ? 0.05 : 0.3);
  // The search: a cell, the way it was entered, and whether the run is a metre long yet. A branch
  // leaves its trench square, clear of the ground beside it.
  const best = new Float64Array(nx * ny * 8).fill(Infinity), prev = new Int32Array(nx * ny * 8).fill(-1), Q = new Heap();
  const step = (i, k, cost, was) => {
    const x = i % nx + DIR[k][0], y = Math.floor(i / nx) + DIR[k][1], j = y * nx + x;
    if (x < 0 || y < 0 || x >= nx || y >= ny || (shut[j] && goal[j] < 0) || skirt[j] || from.has(j)) return;
    const same = was >= 0 && (was >> 1 & 3) === k, v = j * 8 + k * 2 + (same || road[j] ? 1 : 0), w = cost + STEP * (road[j] ? 1 + ROAD : 1);
    if (w < best[v]) { best[v] = w; prev[v] = was >= 0 ? was : -2 - i; Q.push(w, v); }
  };
  const trenched = N.reached.some(R => R.item.type === 'trench');
  for (const [i, f] of from) for (let k = 0; k < 4; k++) {
    if (!f.u) { if (into(XY(i), [-DIR[k][0], -DIR[k][1]], f.wall, 0.3)) step(i, k, trenched ? SECOND : 0, -1); continue; }
    if (Math.abs(f.u[0] * DIR[k][1] - f.u[1] * DIR[k][0]) < 0.5) continue;
    for (let x = i % nx + DIR[k][0], y = Math.floor(i / nx) + DIR[k][1], n = 1; x >= 0 && y >= 0 && x < nx && y < ny && n < 9; x += DIR[k][0], y += DIR[k][1], n++) {
      const j = y * nx + x;
      if (shut[j] && goal[j] < 0) break;
      if (skirt[j] && goal[j] < 0) continue;
      const v = j * 8 + k * 2 + (n > 1 ? 1 : 0), w = f.off + n * STEP;
      if (w < best[v]) { best[v] = w; prev[v] = -2 - i; Q.push(w, v); }
      break;
    }
  }
  let end = -1;
  while (Q.size) {
    const [w, v] = Q.pop();
    if (w > best[v]) continue;
    const i = v >> 3, k = v >> 1 & 3;
    if (goal[i] >= 0 && !road[i] && (lane[i] || into(XY(i), DIR[k], walls[goal[i]], deep(goal[i])))) { end = v; break; }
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
  const k0 = DIR[cells[0] >> 1 & 3], k1 = DIR[end >> 1 & 3], n1 = goal[end >> 3];
  if (f0.u) { const den = k0[0] * f0.u[1] - k0[1] * f0.u[0], t = ((f0.on[0] - pts[0][0]) * f0.u[1] - (f0.on[1] - pts[0][1]) * f0.u[0]) / den; pts[0] = [pts[0][0] + k0[0] * t, pts[0][1] + k0[1] * t]; }
  else pts[0] = into(pts[0], [-k0[0], -k0[1]], f0.wall, 0.3) || pts[0];
  if (!lane[end >> 3]) pts.push(into(pts.pop(), k1, walls[n1], deep(n1)));
  return { id: aim[n1].id, pts: pts.map(outG).map(p => [R2(p[0]), R2(p[1])]), W };
}
// An end run on, straight ahead, until it is this far inside a wall: null where it passes it by
function into(p, u, wall, deep) {
  for (let t = 0; t <= 2; t += 0.05) { const q = [p[0] + u[0] * t, p[1] + u[1] * t]; if (sdist(q, wall) >= deep) return q; }
  return null;
}
