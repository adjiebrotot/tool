/* The conductors run by hand from one connection point to another. The points, and what may be run
   between two of them, are in connect.js; everything it gives is given on here.

   A drawn conductor (the design's wires[], S.wires once laid out):
     a, b    its two ends: { o, t, u? }, the point it is on, or { at: [dx, dy], z } a place of its own
     pts     the bends the designer gave it, [dx, dy, z?]; absent, the engine routes it
     x, y    what at and pts are measured from: moving the conductor moves this alone

   The engine's route (route): the ways a conductor could go, straight, with one bend or round what
   is in between, at the heights of its two ends, of the equipment and of the strung spans, are put
   in order of their length, bends and supports, and tried against everything around them; the first
   that keeps its clearances is taken, or failing any the least bad, and the checks say what is
   wrong with it. Cables take the trenches (cables.js). Each phase starts from its own terminal and
   keeps its place across the route; off a busbar the phases drop in a step, one off each of its
   conductors, so none passes under another. */

import { DEFS, resolveParams } from './library.js';
import { figs, findAny, PLANT, nextId, isDiam, ground, allBays, isFree, feedsOf } from './model.js';
import { isTx, twoEnded, sideName, windOf, resistorsOf } from './windings.js';
import { safety } from './classes.js';
import { isLive, overhead, inTrench } from './parts/connection.js';
import { Geo, hang, roundedRun, sub } from './geo.js';
import { bundleParts, supportIns } from './parts/structures.js';
import { dress, landOn, isTrefoil } from './parts/leads.js';
import { network, along } from './cables.js';
import { gantryClamp } from './lines.js';
import { landOf, sdist } from './plot.js';
import { busBehind } from './hybrid.js';
import { nearestOnBus, alongBus, points, pointOf, refOf, kindFor, accepts, forgetPoints, wiresAt, levelOf, mates, circuitsAt, takeOff, sameKv, kvWords, hasLevel, aKind, listed, LEVEL } from './connect.js';
export * from './connect.js';

const D2R = Math.PI / 180;
const hyp = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const dist3 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const r2 = v => Math.round(v * 100) / 100, r3 = v => Math.round(v * 1000) / 1000;
const midOf = l => l.reduce((a, p) => a.map((v, i) => v + p[i] / l.length), [0, 0, 0]);
const unit = v => { const L = Math.hypot(v[0], v[1]); return L > 1e-6 ? [v[0] / L, v[1] / L] : null; };

/* ---- The design's side of a conductor --------------------------------------------------------- */
export const wiresOf = d => d.wires || [];
export const kindOf = w => (w.P && w.P.kind) || 'cond';
export const wireParams = (d, it) => resolveParams(DEFS.wire, it.P, wireFigs(d, it));
export function wireYard(d, it) {
  for (const id of [it.yard, ...[it.a, it.b].map(e => { const f = e && e.o && findAny(d, e.o); return f ? (f.yard ? f.yard.id : f.item && f.item.yard) : null; })]) { const y = id && d.yards.find(v => v.id === id); if (y) return y; }
  return d.yards[0] || null;
}
export function wireFigs(d, it) { const y = wireYard(d, it); return y ? figs(y) : { kv: 132, Um: 145, p: 2.5, cond: 0.028, tube: 0.1, spanZ: 9, busZ: 7, sup: 2.5, ins: 1.5, pitch: 3.5 }; }

const WIND = ['hv', 'mv', 'lv', 'tv'];
const nextTag = d => { let n = 0; for (const i of wiresOf(d)) { const m = /^C(\d+)$/.exec(i.desig || ''); if (m) n = Math.max(n, +m[1]); } return 'C' + (n + 1); };
/* A conductor between two ends, each a connection point (points) or a place [x, y, z?]. Gives it. */
export function addWire(d, a, b, o = {}) {
  const at = p => Array.isArray(p) ? p : p.p, A = at(a), it = { id: nextId(d, 'w'), type: 'wire', x: r3(A[0]), y: r3(A[1]), desig: nextTag(d), P: {} };
  const end = p => Array.isArray(p) ? Object.assign({ at: [r3(p[0] - it.x), r3(p[1] - it.y)] }, p[2] != null ? { z: r2(p[2]) } : {}) : refOf(p);
  it.a = end(a); it.b = end(b);
  const on = [a, b].map(p => Array.isArray(p) ? null : p), kind = kindFor(on[0], on[1], o.kind);
  if (kind !== 'cond') it.P.kind = kind;
  // (the voltage level it is made at: its start's, or its far end's where the start has none)
  const kv = hasLevel(kind) ? [o.kv, ...on.map(p => p && p.kv)].find(v => v > 0) : null;
  if (kv) it.P.kv = kv;
  if (isLive(kind) && [a, b].some(p => !Array.isArray(p) && p.neutral)) it.P.ph = '1';
  if (o.P) Object.assign(it.P, o.P);
  if (o.pts && o.pts.length) it.pts = o.pts.map(p => [r3(p[0] - it.x), r3(p[1] - it.y), ...(p[2] != null ? [r2(p[2])] : [])]);
  // Sized as the switchyard of its own voltage is: a transformer's lower side as the yard it goes to
  const ys = [...on.map(p => p && p.yard), o.yard].filter(Boolean), near = id => { const v = d.yards.find(q => q.id === id); return v && kv && sameKv(v.kv, kv); };
  const y = ys.find(near) || ys[0];
  if (y) it.yard = y;
  (d.wires = d.wires || []).push(it);
  return it;
}

/* A live conductor between a winding and the end of a bay is what the bay feeds, so the single line
   diagram, Arrange and the checks know it (bay.feeds, by: the conductor); taken away, so is that.
   A neutral run to a resistor names that one as its own (item.ner, item.nerM), the same way.
   Run on every change (app.js). Gives the words for what it newly connected, or null. */
export function syncFeeds(d) {
  let said = null;
  for (const it of wiresOf(d)) for (const [w, e] of [[it.a, it.b], [it.b, it.a]]) {
    const R = w.o && d.items.find(i => i.id === w.o), k = R && (resistorsOf(R.type).find(n => n.t === w.t) || {}).k, N = k && e.o && d.items.find(i => i.id === e.o && i.type === 'ner');
    if (N && R[k] !== N.id) { R[k] = N.id; said = 'Earthed ' + (R.desig || 'the neutral') + ' through ' + (N.desig || 'the resistor'); }
  }
  const live = new Map();
  for (const it of wiresOf(d)) {
    if (!isLive(kindOf(it))) continue;
    for (const [w, e] of [[it.a, it.b], [it.b, it.a]]) {
      const plant = w.o && WIND.includes(w.t) && d.items.find(i => i.id === w.o && i.type !== 'gab' && PLANT.includes(i.type)), f = e.o && findAny(d, e.o);
      if (!plant || !f || f.kind !== 'el' || isFree(f.bay)) continue;
      const xs = f.bay.eq.filter(q => DEFS[q.type].role !== 'support').map(q => q.x), last = f.el.x >= Math.max(...xs) - 0.01, first = f.el.x <= Math.min(...xs) + 0.01;
      // (or the gantry its circuit leaves by over a span, wherever along the bay that stands)
      const out = !isDiam(f.yard) && f.el.link && !f.el.bus && DEFS[f.el.type].role === 'end' && !f.bay.eq.some(q => q !== f.el && q.link && !q.bus);
      const k = (last && !(e.t === 'a' && xs.length > 1)) || out ? 'feeds' : first && isDiam(f.yard) ? 'feedA' : null;
      if (k) live.set(f.bay.id + '/' + k, { bay: f.bay, k, plant, w: windOf(w.t), id: it.id });
    }
  }
  for (const y of d.yards) for (const b of y.bays) for (const k of ['feeds', 'feedA']) if (b[k] && b[k].by && !live.has(b.id + '/' + k)) delete b[k];
  for (const v of live.values()) {
    const cur = v.bay[v.k];
    if (cur && cur.item === v.plant.id && cur.w === v.w && cur.by === v.id) continue;
    if (cur && cur.by && cur.by !== v.id && wiresOf(d).some(i => i.id === cur.by)) continue;
    if (!cur) said = 'Connected ' + v.bay.name + ' to ' + (v.plant.desig || 'the plant') + (isTx(v.plant.type) || twoEnded(v.plant.type) ? '\u2019s ' + sideName(v.plant.type, v.w) : '');
    v.bay[v.k] = { item: v.plant.id, w: v.w, by: v.id };
  }
  return said;
}
/* The plant a bay's circuit goes on to by conductors drawn by hand, through equipment standing on its own */
export function reachesPlant(d, bay) {
  const of = new Map(d.yards.flatMap(allBays).flatMap(b => b.eq.map(e => [e.id, b]))), seen = new Set([bay]), next = [bay], live = wiresOf(d).filter(w => isLive(kindOf(w)) && w.a.o && w.b.o);
  while (next.length) {
    const b = next.pop();
    for (const w of live) for (const [p, q] of [[w.a, w.b], [w.b, w.a]]) {
      if (of.get(p.o) !== b) continue;
      if (WIND.includes(q.t) && d.items.some(i => i.id === q.o && PLANT.includes(i.type))) return true;
      const n = of.get(q.o);
      if (n && isFree(n) && !seen.has(n)) { seen.add(n); next.push(n); }
    }
  }
  return false;
}
/* The busbars a bay is joined to: its own disconnectors' ties, a conductor drawn from it to a
   busbar, or one to a bay beside it that is. far: those reached through other bays too. */
export function busesOf(d, bay, far = true) {
  const buses = new Set(d.yards.flatMap(y => y.buses.map(b => b.id))), bays = d.yards.flatMap(allBays), of = new Map(bays.flatMap(b => b.eq.map(e => [e.id, b])));
  const got = new Set(), seen = new Set([bay]), next = [bay], live = wiresOf(d).filter(w => isLive((w.P && w.P.kind) || 'cond') && w.a.o && w.b.o);
  while (next.length) {
    const b = next.pop();
    for (const e of b.eq) if (e.bus && buses.has(e.bus)) got.add(e.bus);
    for (const e of b.eq) { const u = busBehind(e, b, d.yards.find(y => y.bays.includes(b))); if (u) got.add(u.id); }
    for (const w of live) for (const [p, q] of [[w.a, w.b], [w.b, w.a]]) {
      if (of.get(p.o) !== b) continue;
      if (buses.has(q.o)) got.add(q.o);
      const n = far && of.get(q.o);
      if (n && !seen.has(n)) { seen.add(n); next.push(n); }
    }
  }
  return got;
}
/* Copies of the conductors that run between things copied (map: old id to new), between the copies */
export function copyWires(d, map) {
  for (const w of wiresOf(d).slice()) {
    if (![w.a, w.b].every(e => e.o && map[e.o])) continue;
    const c = JSON.parse(JSON.stringify(w));
    c.id = nextId(d, 'w'); c.desig = nextTag(d);
    c.a.o = map[w.a.o]; c.b.o = map[w.b.o];
    delete c.pin; delete c.pts;   // (routed afresh where they stand)
    d.wires.push(c);
  }
}
export function dropWires(d, which) { const l = wiresOf(d).filter(i => !which(i)); if (l.length) d.wires = l; else delete d.wires; }
/* Conductors whose ends were on something taken out of the design: an end left in the air stays
   where it was, loose; a conductor with nothing left at either end goes too. S: the layout before. */
// (after everything it is on was moved: the bends the designer gave it go with its ends where both
// went the same way; loose, one whose ends went different ways is routed again unless it is pinned)
export function carryWires(d, was, S0, S1, off, loose) {
  const before = new Map(wiresOf(was).map(w => [w.id, w])), out = [], o = off || [0, 0];
  for (const it of wiresOf(d)) {
    const w0 = before.get(it.id);
    if (!it.pts || !it.a.o || !it.b.o || !w0 || JSON.stringify(w0.pts) !== JSON.stringify(it.pts)) continue;
    const [a, b] = [it.a, it.b].map(e => { const p = pointOf(S0, e), q = pointOf(S1, e); return p && q ? [q.p[0] - p.p[0] - o[0], q.p[1] - p.p[1] - o[1]] : null; });
    if (!a || !b) continue;
    if (Math.hypot(a[0] - b[0], a[1] - b[1]) > 0.02) { if (loose && !it.pin) { delete it.pts; out.push(it.id); } continue; }
    if (Math.hypot(a[0], a[1]) < 0.006) continue;
    it.x = r2(it.x + a[0]); it.y = r2(it.y + a[1]); out.push(it.id);
  }
  return out;
}
export function letGoWires(d, S) {
  const gone = [];
  for (const it of wiresOf(d)) {
    let n = 0;
    for (const k of ['a', 'b']) {
      const e = it[k];
      if (!e.o) { n++; continue; }
      if (findAny(d, e.o)) continue;
      const p = pointOf(S, e);
      it[k] = p ? { at: [r3(p.p[0] - it.x), r3(p.p[1] - it.y)], z: r2(p.p[2]) } : { at: [0, 0] };
      n++;
    }
    if (n === 2 && (it.a.at && it.b.at) && S && S.wires[it.id] && S.wires[it.id].ends.some(Boolean)) gone.push(it.id);
  }
  if (gone.length) dropWires(d, i => gone.includes(i.id));
  // (what was set of a bay's own conductor between pieces no longer there)
  for (const y of d.yards) for (const b of allBays(y)) if (b.runs) {
    for (const k of Object.keys(b.runs)) if (!(k.match(/\b[a-z]+\d+(?=\.|>|$)/g) || []).every(id => findAny(d, id))) delete b.runs[k];
    if (!Object.keys(b.runs).length) delete b.runs;
  }
  return gone;
}

/* ---- Laying a conductor out ------------------------------------------------------------------- */
const memo = new Map();

/* What a route must keep clear of: the live parts, the steel and the insulators of the yards, the
   plant and the buildings, each a segment with a radius or a box. */
function obstacles(S) {
  if (S.obst) return S.obst;
  const out = [];
  for (const p of S.prims) addObst(S, out, p);
  return (S.obst = out);
}
function addObst(S, out, p) {
  if (p.only3d || p.planOnly || p.stub || p.jl || !['bus', 'eq', 'cond', 'item', 'bld'].includes(p.L)) return;
  const yard = p.yardId || (S.els[p.o] ? S.els[p.o].yard.id : (S.bays.find(b => b.id === p.o) || {}).yardId) || null;
  const live = p.k === 'tube' && p.phase != null && (p.m === 'cond' || p.m === 'alu'), base = { o: p.o, yard, live, ph: live ? p.phase : null, solid: p.m === 'conc' || p.m === 'steel' };
  const seg = (a, b, r) => out.push(Object.assign({ a, b, r, lo: [0, 1, 2].map(i => Math.min(a[i], b[i]) - r), hi: [0, 1, 2].map(i => Math.max(a[i], b[i]) + r) }, base));
  if (p.k === 'tube') { if (p.m === 'steelw' || p.m === 'cable' || p.m === 'cu' || p.m === 'sym') return; for (let i = 0; i < p.pts.length - 1; i++) seg(p.pts[i], p.pts[i + 1], p.r); }
  else if (p.k === 'cyl' || p.k === 'ins') seg(p.p, p.p.map((v, i) => v + p.a[i] * p.len), Math.max(p.r, p.r2 || 0));
  else if (p.k === 'lat') seg(p.p, p.q, Math.max(p.w, p.h || 0) / 2);
  else if (p.k === 'box') {
    const c = Math.abs(Math.cos(p.yaw || 0)), s = Math.abs(Math.sin(p.yaw || 0)), hx = (p.s[0] * c + p.s[1] * s) / 2, hy = (p.s[0] * s + p.s[1] * c) / 2;
    if (p.c[2] + p.s[2] / 2 > 0.3) out.push(Object.assign({ box: 1, lo: [p.c[0] - hx, p.c[1] - hy, p.c[2] - p.s[2] / 2], hi: [p.c[0] + hx, p.c[1] + hy, p.c[2] + p.s[2] / 2] }, base));
  } else if (p.k === 'slab' && p.h > 0.5) { const xs = p.pg.map(q => q[0]), ys = p.pg.map(q => q[1]); out.push(Object.assign({ box: 1, lo: [Math.min(...xs), Math.min(...ys), p.z0], hi: [Math.max(...xs), Math.max(...ys), p.z0 + p.h] }, base)); }
}
function gapTo(q, o) {
  if (o.box) return Math.hypot(...[0, 1, 2].map(i => Math.max(0, o.lo[i] - q[i], q[i] - o.hi[i])));
  const { a, b } = o, d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L2 = d[0] * d[0] + d[1] * d[1] + d[2] * d[2] || 1e-9;
  const t = Math.max(0, Math.min(1, ((q[0] - a[0]) * d[0] + (q[1] - a[1]) * d[1] + (q[2] - a[2]) * d[2]) / L2));
  return Math.hypot(q[0] - a[0] - d[0] * t, q[1] - a[1] - d[1] * t, q[2] - a[2] - d[2] * t) - o.r;
}

/* The phases of a route: C its centre line [[x, y, z, bend?]], between the points A and B (or
   places). Each phase leaves its own terminal and keeps its place across the way, mitred at the
   bends. sg: which side L1 is on. Gives { paths: [[x, y, z]...] a phase, to, flip }, to the place
   among B's each of A's comes to. */
function phasesOf(C, A, B, off, keep) {
  const n = off.length, V = C.slice();
  // The way along each piece of the centre line, a plumb one taking its neighbour's
  const pa = A ? A.p : null, pb = B ? B.p : null, all = [...(pa ? [pa] : []), ...V, ...(pb ? [pb] : [])];
  const way = all.slice(1).map((q, i) => unit([q[0] - all[i][0], q[1] - all[i][1]]));
  // (straight up or down throughout: square to the row its terminals stand in)
  const row = [A, B].map(E => E && E.t !== 'u' && E.ph.length > 1 ? unit([E.ph.at(-1)[0] - E.ph[0][0], E.ph.at(-1)[1] - E.ph[0][1]]) : null).find(Boolean);
  let last = way.find(Boolean) || (row ? [row[1], -row[0]] : null) || (A && A.dir) || [1, 0];
  for (let i = 0; i < way.length; i++) { if (way[i]) last = way[i]; else way[i] = last; }
  const at = (i, o) => {
    const p = all[i], w0 = way[Math.max(0, i - 1)], w1 = way[Math.min(way.length - 1, i)], dot = w0[0] * w1[0] + w0[1] * w1[1];
    const k = o / Math.max(0.25, 1 + dot);
    return [p[0] - (w0[1] + w1[1]) * k, p[1] + (w0[0] + w1[0]) * k, p[2]];
  };
  // A busbar gives each phase its own drop, set out across the way the conductor leaves it
  const endAt = (E, i, o, k) => E.t === 'u' ? nearestOnBus(E.bus, k, at(i, o)) : E.ph[Math.min(k, E.ph.length - 1)];
  const cost = (E, i, s) => { let c = 0; for (let k = 0; k < n; k++) c += hyp(E.ph[Math.min(k, E.ph.length - 1)], at(i, off[k] * s)); return c; };
  // (how much an end leans to L1 on one side: 1 or -1 wholly, near 0 where its terminals lie along
  // the way there and either side suits it; 0 where it leans to neither)
  const lean = (E, i) => !E || n < 2 || (E.t === 'u' && Math.abs((way[Math.min(way.length - 1, i)] || [1, 0])[0] * E.run[0] + (way[Math.min(way.length - 1, i)] || [1, 0])[1] * E.run[1]) < 0.5) || E.ph.length < 2 ? 0 : (cost(E, i, -1) - cost(E, i, 1)) / (cost(E, i, -1) + cost(E, i, 1) + 1e-9) || 1e-6;
  const iB = all.length - 1, la = lean(A, 0), lb = lean(B, iB), one = Math.min(Math.abs(la), Math.abs(lb)) < 0.3 ? Math.sign(Math.abs(la) >= Math.abs(lb) ? la : lb) : 0;
  const sa = la && (one || Math.sign(la)), sb = lb && (one || Math.sign(lb)), sg = sa || sb || 1, turned = !!(sa && sb && sa !== sb), flip = turned;
  const paths = [], to = [];
  for (let k = 0; k < n; k++) {
    const o = off[k] * sg, kb = flip && !keep ? n - 1 - k : k, path = [];
    to.push(kb);
    if (A) path.push(endAt(A, 0, o, k));
    for (let i = A ? 1 : 0; i < all.length - (B ? 1 : 0); i++) path.push(at(i, o));
    if (B) path.push(endAt(B, iB, o, kb));
    paths.push(path);
  }
  // (a winding's bushings are numbered to suit what is run to them, and a tower's arms by the first line)
  const plain = E => E && (E.wind || (E.ext === 'off' && !E.numbered));
  return { paths, to, flip: turned && !keep && !plain(A) && !plain(B), cross: turned && keep, sg };
}

/* What stands near a place in plan: the obstacles in cells of 3 m, each in every one it comes within
   m of. A route is tried at thousands of places, each with only a few of them about it. */
function cellsOf(list, m) {
  const G = 3, at = new Map(), none = [];
  for (const o of list) {
    for (let i = Math.floor((o.lo[0] - m) / G); i <= Math.floor((o.hi[0] + m) / G); i++) for (let j = Math.floor((o.lo[1] - m) / G); j <= Math.floor((o.hi[1] + m) / G); j++) {
      const k = i * 65536 + j, l = at.get(k);
      if (l) l.push(o); else at.set(k, [o]);
    }
  }
  return (x, y) => at.get(Math.floor(x / G) * 65536 + Math.floor(y / G)) || none;
}
/* How badly a set of paths fouls what is around it: 0 clear, else the sum of what is missing. */
function fouls(S, cells, paths, ends, clr, H, yard, max) {
  let bad = 0;
  for (let k = 0; k < paths.length; k++) {
    // (about its own two ends it is among the parts it joins: on a busbar each phase has its own place)
    const path = paths[k], own = [path[0], path.at(-1)], free = q => ends.some((e, i) => e && (dist3(own[i], q) < clr.N * 1.25 || e.ph.some(p => dist3(p, q) < clr.N * 1.25)));
    for (let i = 0; i < path.length - 1; i++) {
      const a = path[i], b = path[i + 1], L = dist3(a, b), n = Math.max(1, Math.ceil(L / 0.6));
      let worst = 0;
      for (let j = i ? 1 : 0; j <= n; j++) {
        const t = j / n, q = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
        const nearEnd = free(q);
        if (H && q[2] < H - 0.01 && !nearEnd) worst = Math.max(worst, 0.4 + (H - q[2]) / H);
        for (const o of cells(q[0], q[1])) {
          if (o.live && o.ph === k && o.yard === yard) continue;
          const need = o.live || !o.solid ? clr.Npp : clr.N;
          if (q[0] < o.lo[0] - need || q[0] > o.hi[0] + need || q[1] < o.lo[1] - need || q[1] > o.hi[1] + need || q[2] < o.lo[2] - need || q[2] > o.hi[2] + need) continue;
          if (nearEnd && (!o.live || ends.some(e => e && (e.o === o.o || e.t === 'u')))) continue;
          const g = gapTo(q, o);
          if (g < need - 0.01) worst = Math.max(worst, 0.3 + (need - g) / need);
        }
      }
      bad += worst;
      if (bad > max) return bad;
    }
    // The other phases of this conductor itself
    for (let m = 0; m < k; m++) for (let i = 0; i < path.length - 1; i++) for (let j = 0; j < paths[m].length - 1; j++) {
      const g = segGap(path[i], path[i + 1], paths[m][j], paths[m][j + 1]);
      if (g < clr.Npp - 0.02 && Math.min(...[path[i], path[i + 1]].flatMap(p => [paths[m][j], paths[m][j + 1]].map(q => dist3(p, q)))) > g + 0.05) bad += 0.3 + (clr.Npp - g) / clr.Npp;
    }
  }
  return bad;
}
function segGap(p1, q1, p2, q2) {
  let best = Infinity;
  for (let i = 0; i <= 6; i++) { const a = p1.map((v, k) => v + (q1[k] - v) * i / 6); best = Math.min(best, gapTo(a, { a: p2, b: q2, r: 0 })); }
  for (let i = 0; i <= 6; i++) { const a = p2.map((v, k) => v + (q2[k] - v) * i / 6); best = Math.min(best, gapTo(a, { a: p1, b: q1, r: 0 })); }
  return best;
}

/* The engine's route for an overhead conductor: its centre line between the points A and B, as
   [[x, y, z, 1 where it bends on a support]]. */
function route(S, A, B, P, c, sf, yaw, off) {
  const N = sf.N / 1000, Npp = sf.Npp / 1000, H = A.neutral || B.neutral ? 0 : sf.H / 1000, clr = { N, Npp }, half = Math.max(...off.map(Math.abs));
  const pa = A.p, pb = B.p, L = hyp(pa, pb);
  // (a shield wire and a line's span hang straight between their clamps, and so does what a tower's arms hold)
  if (P.kind === 'ew' || P.kind === 'line' || A.ext === 'off' || B.ext === 'off') return { C: [], bad: 0 };
  const yard = A.yard || B.yard;
  // What stands in the ground between, and round, the two ends
  const pad = Math.max(12, L * 0.4), lo = [Math.min(pa[0], pb[0]) - pad, Math.min(pa[1], pb[1]) - pad], hi = [Math.max(pa[0], pb[0]) + pad, Math.max(pa[1], pb[1]) + pad];
  const near = obstacles(S).filter(o => o.lo[0] < hi[0] && o.hi[0] > lo[0] && o.lo[1] < hi[1] && o.hi[1] > lo[1]);
  const key = JSON.stringify([A.ph, B.ph, A.t, B.t, P.z, P.ord, off, yaw, sf.N, sf.Npp, sf.H, near.length, Math.round(near.reduce((s, o) => s + o.lo[0] * 3 + o.hi[1] * 7 + o.lo[2] * 11 + o.hi[2] * 5, 0) * 100)]);
  if (memo.has(key)) return memo.get(key);
  // A frame along and across the yard: u, s
  const cs = Math.cos(yaw), sn = Math.sin(yaw), to = p => [p[0] * cs + p[1] * sn, -p[0] * sn + p[1] * cs], from = (u, s, z, m) => [u * cs - s * sn, u * sn + s * cs, z, m];
  const a = to(pa), b = to(pb);
  // Where each end lets a conductor leave: straight out from it, or up or down off a busbar
  const leave = (E, e) => {
    const p = E.t === 'u' || !E.dir ? [E.p[0], E.p[1]] : [E.p[0] + E.dir[0] * e, E.p[1] + E.dir[1] * e];
    return to(p);
  };
  const isBus = E => E.t === 'u', under = E => E.p[2] - Npp - 0.35;
  const low = Math.max(H + 0.3, (c.sup || 2.5) + (c.ins || 1.2) + 0.2), zs = new Set();
  if (P.z != null) zs.add(P.z);
  else {
    for (const E of [A, B]) zs.add(r2(isBus(E) ? Math.max(under(E), low) : Math.max(E.p[2], H + 0.1)));
    zs.add(r2(low)); if (c.spanZ) zs.add(r2(c.spanZ - 0.5));
    for (const E of [A, B]) if (isBus(E)) zs.add(r2(E.p[2] + Npp + 0.5));
  }
  const cands = [];
  const push = pts => {
    // (the same point twice is one; three in a line at one height are two)
    const C = [];
    for (const p of pts) { const q = C.at(-1); if (q && dist3(q, p) < 0.05) { if (p[3]) q[3] = p[3]; } else C.push(p.slice()); }
    for (let i = C.length - 2; i > 0; i--) { const [p, q, r] = [C[i - 1], C[i], C[i + 1]], u = unit([q[0] - p[0], q[1] - p[1]]), v = unit([r[0] - q[0], r[1] - q[1]]); if (u && v && u[0] * v[0] + u[1] * v[1] > 0.9995 && Math.abs(p[2] - q[2]) < 0.05 && Math.abs(q[2] - r[2]) < 0.05) C.splice(i, 1); }
    let cost = 0, prev = pa;
    for (const p of [...C, pb]) { cost += dist3(prev, p); prev = p; }
    let bends = 0;
    for (const p of C) if (p[3]) bends++;
    cands.push({ C, cost: cost + 3.5 * bends + 0.8 * C.length + Math.max(0, ...C.map(p => p[2] - low)) * 0.6 });
  };
  if (P.z == null) push([]);
  const reach = [0, half + 0.6, 2 * half + Npp + 0.8, 3 * half + 2 * Npp + 1.5];
  for (const z of zs) for (const ea of A.dir && !isBus(A) ? reach : [0]) for (const eb of B.dir && !isBus(B) ? reach : [0]) {
    const p = leave(A, ea), q = leave(B, eb);
    const s0 = ea ? 1 : 0, s1 = eb ? 1 : 0, P0 = from(p[0], p[1], z, s0), P1 = from(q[0], q[1], z, s1);
    push([P0, P1]);
    // (a dropper: slanting to a place under the busbar, then up to it)
    if (isBus(A) !== isBus(B)) push([isBus(A) ? P0 : P1]);
    if (Math.abs(p[0] - q[0]) > 0.05 && Math.abs(p[1] - q[1]) > 0.05) { push([P0, from(p[0], q[1], z, 1), P1]); push([P0, from(q[0], p[1], z, 1), P1]); }
    if (ea !== eb && ea && eb) continue;
    const step = 2 * half + Npp + 0.6;
    for (let j = 1; j <= 5; j++) for (const sg of [-1, 1]) {
      const us = sg > 0 ? Math.max(p[0], q[0]) + j * step : Math.min(p[0], q[0]) - j * step, ss = sg > 0 ? Math.max(p[1], q[1]) + j * step : Math.min(p[1], q[1]) - j * step;
      push([P0, from(us, p[1], z, 1), from(us, q[1], z, 1), P1]);
      push([P0, from(p[0], ss, z, 1), from(q[0], ss, z, 1), P1]);
    }
    for (const t of [0.5, 0.25, 0.75]) {
      push([P0, from(p[0] + (q[0] - p[0]) * t, p[1], z, 1), from(p[0] + (q[0] - p[0]) * t, q[1], z, 1), P1]);
      push([P0, from(p[0], p[1] + (q[1] - p[1]) * t, z, 1), from(q[0], p[1] + (q[1] - p[1]) * t, z, 1), P1]);
    }
  }
  cands.sort((x, y) => x.cost - y.cost);
  let best = null;
  const PEN = 30, cells = cellsOf(near, Math.max(N, Npp) + 0.6);
  for (const v of cands) {
    if (best && v.cost >= best.score) break;
    const F = phasesOf(v.C, A, B, off, P.ord === 'keep');
    let bad = fouls(S, cells, F.paths, [A, B], clr, H, yard, best ? (best.score - v.cost) / PEN : Infinity);
    // The posts at its bends, clear of what stands on the ground
    if (P.sup !== 'none') v.C.forEach((pt, i) => {
      if (pt[3]) for (const path of F.paths) {
        const q = path[i + 1], top = [q[0], q[1], Math.max(0.3, q[2] - c.ins - 0.1)], foot = [q[0], q[1], 0.1], m = N + 0.15;
        for (const n of cells(q[0], q[1])) {
          if (n.lo[0] > q[0] + m || n.hi[0] < q[0] - m || n.lo[1] > q[1] + m || n.hi[1] < q[1] - m) continue;
          if (n.live) { const g = segGap(foot, top, n.a, n.b) - n.r - 0.13; if (g < N) bad += 0.3 + (N - g) / N; }
          else if (n.lo[2] < 1.5 && q[0] > n.lo[0] - 0.55 && q[0] < n.hi[0] + 0.55 && q[1] > n.lo[1] - 0.55 && q[1] < n.hi[1] + 0.55) bad += 0.5;
        }
      }
    });
    const score = v.cost + bad * PEN;
    if (!best || score < best.score) best = { score, bad, C: v.C };
  }
  const out = best ? { C: best.C, bad: best.bad } : { C: [], bad: 0 };
  if (memo.size > 400) memo.clear();
  memo.set(key, out);
  return out;
}

/* One conductor laid out: { route, paths, term, prims, run, ... }, prims in site coordinates. again: laid
   out once more over a scene it already stands in (a drag's preview). */
/* What an end of a drawn conductor lands on, for its fitting (parts/leads.js): p its place (pointOf),
   at this phase's. Nothing on a post insulator or a gantry's string, whose own clamps hold it. */
function fitOn(S, it, p, at, P, c) {
  const same = v => v && dist3(v, at) < 0.002, w = p.run ? [p.run[0], p.run[1], 0] : [1, 0, 0];
  if (p.t === 'u') return { as: 'tap', w, R: p.bus && p.bus.type === 'tubular' ? c.tube / 2 : c.cond / 2 };
  const R = p.o && S.els[p.o], I = p.o && S.items[p.o];
  if (!R && !I) return { as: 'end' };
  if (P.kind === 'line' || ['pi', 'gantry', 'mast', 'tower'].includes(R ? R.el.type : I.item.type)) return null;
  // (the terminal's pad runs in towards its piece; what lands there already lies under this one)
  const T = R && Object.values(R.term).find(t => t && t.a && t.b && [t.a, t.b].some(v => same(R.toWorld(v)))), o = T && (same(R.toWorld(T.a)) ? [T.b, T.a] : [T.a, T.b]).map(v => R.toWorld(v));
  let lift = 0;
  for (const b of S.bays) for (const v of b.conds || []) if (same(v.pts[0]) || same(v.pts.at(-1))) lift++;
  for (const id in S.wires) if (id !== it.id && S.wires[id].paths) for (const v of S.wires[id].paths) if (same(v[0]) || same(v.at(-1))) lift++;
  const on = landOn(R || I, p.t), run = o && dist3(o[0], o[1]) > 1e-6 ? sub(o[0], o[1]) : R && on.stem ? sub(R.toWorld([1, 0, 0]), R.toWorld([0, 0, 0])) : null;
  return { as: 'term', dir: run, lift, many: lift > 0, on };
}
// A path moved s to its side between its ends, which stay where they are
function beside(path, s) {
  if (!s) return path;
  const way = path.slice(1).map((q, i) => unit([q[0] - path[i][0], q[1] - path[i][1]]));
  return path.map((p, i) => {
    if (!i || i === path.length - 1) return p;
    const a = way.slice(0, i).findLast(Boolean) || way.slice(i).find(Boolean), b = way.slice(i).find(Boolean) || a;
    if (!a) return [p[0], p[1] + s, p[2]];
    const k = s / Math.max(0.25, 1 + a[0] * b[0] + a[1] * b[1]);
    return [p[0] - (a[1] + b[1]) * k, p[1] + (a[0] + b[0]) * k, p[2]];
  });
}
/* A tower's arms hold whichever phases the line on them brings: S.arms has, for each of its circuits
   (armsOf, its name there), the phase on each arm once a line has numbered them. byPhase gives such a
   point with its arms in the order of their phases, as every other point has its own. */
const armsOf = p => (p && p.ext === 'off' && /^[cl]\d$/.test(p.t) ? p.o + ':' + p.t[1] : null);
function byPhase(S, p) {
  const arms = S.arms && S.arms.get(armsOf(p));
  return arms && arms.length === p.ph.length ? Object.assign({}, p, { ph: p.ph.map((_, k) => p.ph[Math.max(0, arms.indexOf(k))]), numbered: true }) : p;
}
export function layWire(S, d, it, again) {
  const y = wireYard(d, it), yi = y && S.yards.find(v => v.id === y.id), c = yi ? yi.c : wireFigs(d, it), sf = yi ? yi.sf : y ? safety(y) : { N: 1300, Npp: 1500, H: 3550 };
  const P = resolveParams(DEFS.wire, it.P, c), live = isLive(P.kind), over = overhead(P.kind);
  const ends = [it.a, it.b].map(e => byPhase(S, pointOf(S, e)));
  const place = e => [it.x + e.at[0], it.y + e.at[1], e.z != null ? e.z : over ? (P.z != null ? P.z : Math.max(sf.H / 1000 + 0.5, c.sup + c.ins)) : 0];
  const E = [it.a, it.b].map((e, i) => ends[i] || { p: e.at ? place(e) : [it.x, it.y, 5], ph: [e.at ? place(e) : [it.x, it.y, 5]], t: 'free', takes: [], also: [], o: null });
  // A cable leaves a terminal by its own lead (a neutral's down the tank): it is laid from the foot of that
  if (!over) E.forEach((p, i) => { if (p.lead && P.kind !== 'cable') { const q = p.lead.at(-1); E[i] = Object.assign({}, p, { p: q, ph: [q] }); } else if (!live && p.ph.length > 1) E[i] = Object.assign({}, p, { ph: [p.p] }); });
  const one = P.ph === '1' || !live || E.every(p => p.ph.length < 2 && p.t !== 'free');
  // (cables no further apart than they are thick lie in a triangle, touching)
  const tri = P.kind === 'cable' && !one && isTrefoil(P.p, P.d), off = one ? [0] : tri ? [-P.p / 2, 0, P.p / 2] : [-P.p, 0, P.p];
  // (a free end's phases stand abreast, square to the way there)
  E.forEach((p, i) => { if (p.t !== 'free' || one) return; const q = (it.pts && it.pts.length ? (i ? it.pts.at(-1) : it.pts[0]).map((v, k) => k < 2 ? v + (k ? it.y : it.x) : v) : E[1 - i].p), w = unit([q[0] - p.p[0], q[1] - p.p[1]]) || [1, 0], s = i ? -1 : 1; p.ph = off.map(o => [p.p[0] - w[1] * o * s, p.p[1] + w[0] * o * s, p.p[2]]); });
  const yG = y && y.bends ? ground(y) : null, yaw = yG ? yG.deg(yG.us(E[0].p[0], E[0].p[1])[2]) * D2R : y ? (y.rot || 0) * D2R : 0, prims = [], posts = [], neutral = ends.some(e => e && e.neutral);
  const kvs = ends.map(e => e && e.kv).filter(Boolean);
  const out = { item: it, defn: DEFS.wire, P, c, sf, ends, kv: hasLevel(P.kind) ? kvs[0] || P.kv || (P.kind === 'lv' ? 0.4 : null) : null, yaw: 0, auto: !(it.pts && it.pts.length), toWorld: v => v };
  const mat = P.kind === 'tube' ? 'alu' : P.kind === 'cond' || P.kind === 'line' ? 'cond' : P.kind === 'ew' ? 'steelw' : P.kind === 'earth' ? 'cu' : 'cable', r = P.d / 2000;
  const drawn = (it.pts || []).map(p => [it.x + p[0], it.y + p[1], p[2]]);
  // (from the arms of a tower nothing has numbered yet, each path carries the phase it comes to)
  const bare = p => armsOf(p) && !p.numbered, ph = k => (bare(ends[0]) && !bare(ends[1]) ? F.to[k] : k);
  let F, C;
  if (over) {
    if (drawn.length) {
      // As the designer drew it: at the height of each bend, or of the run
      const z0 = P.z != null ? P.z : r2(Math.max(sf.H / 1000 + 0.3, ...E.filter(p => p.t !== 'u').map(p => p.p[2]), E.every(p => p.t === 'u') ? E[0].p[2] - sf.Npp / 1000 - 0.35 : 0));
      // (a bend over an end is a rise there, and stands on it)
      C = drawn.map(p => [p[0], p[1], p[2] != null ? p[2] : z0, E.some(e => hyp(e.p, p) < 0.3) ? 0 : 1]);
      out.z = drawn.every(p => p[2] != null) ? r2(Math.max(...drawn.map(p => p[2]))) : z0;
      // (off a busbar, plumb under or over the place it leaves it, at the height of the run)
      if (E[0].t === 'u') C.unshift([E[0].p[0], E[0].p[1], C[0][2], 0]);
      if (E[1].t === 'u') C.push([E[1].p[0], E[1].p[1], C.at(-1)[2], 0]);
    } else { const A = route(again ? Object.assign({}, S, { obst: obstacles(S).filter(o => o.o !== it.id) }) : S, E[0], E[1], P, c, sf, yaw, off); C = A.C; out.bad = A.bad; out.z = C.length ? r2(Math.max(...C.map(p => p[2]))) : r2(Math.max(E[0].p[2], E[1].p[2])); }
    F = phasesOf(C, E[0], E[1], off, P.ord === 'keep');
    const g = new Geo();
    const sagK = P.kind === 'tube' ? 0 : P.sag / 100, first = E[0] ? 1 : 0;
    F.paths.forEach((path, k) => {
      if (P.sup !== 'none' && (P.kind === 'cond' || P.kind === 'tube')) C.forEach((v, i) => { if (v[3] && path[i + first][2] - c.ins > 0.6) { supportIns(g, path[i + first], c); posts.push(path[i + first]); } });
      const runs = [];
      if (P.kind === 'tube') {
        const pts = [path[0]];
        for (let i = 1; i < path.length; i++) {
          // (a tube is carried again wherever a clear length would pass what its stiffness allows)
          const a = path[i - 1], b = path[i], L = dist3(a, b), max = Math.max(4, Math.min(16, 60 * P.d / 1000)), m = Math.abs(a[2] - b[2]) < 0.5 ? Math.ceil(L / max - 1e-6) : 1;
          for (let j = 1; j < m; j++) { const q = a.map((v, x) => v + (b[x] - v) * j / m); if (P.sup !== 'none' && q[2] - c.ins > 0.6) { supportIns(g, q, c); posts.push(q); } }
          pts.push(b);
        }
        runs.push(roundedRun(pts, Math.max(0.15, 3 * r)));
      } else for (let i = 0; i < path.length - 1; i++) runs.push(dist3(path[i], path[i + 1]) < 0.02 ? null : hang([path[i], path[i + 1]], { slack: Math.max(0.0005, 8 / 3 * sagK * sagK), dmax: 12, n: 10 }));
      const f = new Geo(), n = P.kind === 'cond' || P.kind === 'line' ? P.n : 1, laid = runs.filter(Boolean);
      laid.forEach((pts, i) => {
        const l = bundleParts(pts, n, r, { m: mat, t0: 0.4, t1: 0.4, sp: P.bsp / 1000, spec: P.spec });
        for (const q of l) prims.push(Object.assign(q, q.only3d ? {} : { m: mat }, live && !neutral ? { phase: ph(k), yardId: y ? y.id : undefined } : {}));
        if (!S.drawingOnly && P.kind !== 'ew') dress(f, l.filter(q => q.k === 'tube'), i ? null : fitOn(S, it, E[0], path[0], P, c), i < laid.length - 1 ? null : fitOn(S, it, E[1], path.at(-1), P, c), { fit: P.fit === 'auto' ? '' : P.fit, A: c.Irf, Um: c.Um });
      });
      for (const q of f.p) prims.push(live && !neutral ? Object.assign(q, { phase: ph(k), yardId: y ? y.id : undefined }) : q);
      // The clamp on a busbar (a plain box on the drawings, and where a bundle or a tube is held)
      [E[0], E[1]].forEach((p, i) => { if (p.t !== 'u') return; const q = path.at(i ? -1 : 0), b = g.box(q[0], q[1], q[2] - 0.09, 0.16, 0.16, 0.18, 'alu'); if (P.kind === 'cond' && n === 1) b.only2d = true; });
    });
    for (const q of g.p) prims.push(q.k === 'box' ? Object.assign(q, { yaw }) : q);
  } else {
    const depth = P.kind === 'earth' ? -0.6 : -0.9, net = drawn.length || P.lay === 'direct' || !inTrench(P.kind) ? null : along(S.trenchNet || (S.trenchNet = network(d)), E[0].p, E[1].p, E.map(e => e.ext === 'off'));
    const a = E[0].p, b = E[1].p;
    let mid = drawn.map(p => [p[0], p[1], p[2] != null ? -Math.abs(p[2]) : depth]);
    if (net) { mid = net.pts.map(p => [p[0], p[1], -0.5]); out.via = net.ids; }
    else if (!drawn.length && Math.abs(a[0] - b[0]) > 0.3 && Math.abs(a[1] - b[1]) > 0.3) {
      const cs = Math.cos(yaw), sn = Math.sin(yaw), u = (b[0] - a[0]) * cs + (b[1] - a[1]) * sn;
      mid = [[a[0] + u * cs, a[1] + u * sn, depth]];
    }
    const down = p => [p[0], p[1], mid.length ? (p === a ? mid[0] : mid.at(-1))[2] : depth];
    C = [down(a), ...mid, down(b)].filter((p, i, l) => !i || dist3(p, l[i - 1]) > 0.05);
    F = phasesOf(C, E[0], E[1], off, P.ord === 'keep');
    // (in a triangle the middle core lies on the other two)
    if (tri) for (const p of F.paths[1].slice(1, -1)) p[2] += P.p * 0.866;
    // (past its riser each core lies beside the others)
    E.forEach((p, i) => { if (!p.lead || P.kind === 'cable') return; const l = p.lead.slice(0, -1); for (const path of F.paths) if (i) path.push(...l.reverse()); else path.unshift(...l); });
    // Each phase's cables side by side, a set of the three beside the next, together again at the ends
    const m = P.kind === 'cable' ? Math.max(1, P.n) : 1, gap = one ? 2 * P.d / 1000 : tri ? P.p + 2 * P.d / 1000 : 3 * P.p;
    for (const path of F.paths) for (let i = 0; i < m; i++) prims.push({ k: 'tube', pts: roundedRun(beside(path, (i - (m - 1) / 2) * gap), P.kind === 'earth' ? 0.15 : 0.6), r, m: mat, hid: 1 });
  }
  const mid = F.paths[Math.floor(F.paths.length / 2)];
  let run = 0;
  for (let i = 1; i < mid.length; i++) run += dist3(mid[i - 1], mid[i]);
  const lead = i => (!over && P.kind !== 'cable' && E[i].lead ? E[i].lead.slice(0, -1) : []);
  out.route = [...lead(0), E[0].p, ...C, E[1].p, ...lead(1).reverse()]; out.bends = C; out.paths = F.paths; out.to = F.to; out.phase = F.paths.map((_, k) => ph(k)); out.flip = F.flip; out.cross = F.cross; out.posts = posts;
  out.term = { a: out.route[0], b: out.route.at(-1) };
  out.out = { prims, term: out.term, nolabel: P.tag === 'off', run: r2(run), phases: off };
  P.L = r2(run);
  return out;
}

/* ---- A bay's own conductors --------------------------------------------------------------------
   Each is named by the two points it joins (layout.js), and is a component as a drawn one is: it can
   be looked at, given a size of its own, taken out, or handed over to be run by hand. */
const refOfEnd = (d, S, t) => {
  if (t === 'tee' || t === '?') return null;
  if (t.startsWith('bus:')) return { o: t.slice(4), t: 'u', u: 0 };
  const [o, k] = t.split('.'), f = findAny(d, o);
  if (!f) return null;
  if (k) return { o, t: k };
  // (a high-level span leaves and lands on the piece's line side, or its top)
  const p = points(S).filter(q => q.o === o && (q.t === 't' || q.side === 1 || q.t === 'b'));
  return p.length ? { o, t: p[0].t } : null;
};
const endWords = (d, t) => {
  if (t === 'tee') return 'the conductor over it';
  const id = t.startsWith('bus:') ? t.slice(4) : t.split('.')[0], f = findAny(d, id);
  return !f ? 'its bay' : f.kind === 'bus' ? f.bus.name : f.kind === 'el' ? f.el.desig || DEFS[f.el.type].short : f.kind === 'item' ? (f.item.desig || '') + (t.includes('.') ? ' ' + t.split('.')[1].toUpperCase() : '') : f.kind === 'yard' ? f.yard.name : id;
};
export const runWords = (d, key) => key.split('>').map(t => endWords(d, t)).join(' to ');
// (with the bays its ends are in, once where both are in one)
export function wireWords(d, w) {
  const f = [w.a, w.b].map(e => e.o ? findAny(d, e.o) : null), bay = f.map(q => q && q.kind === 'el' ? q.bay : null);
  return [w.a, w.b].map((e, i) => !f[i] ? 'a loose end' : (bay[i] && !(i && bay[0] === bay[1]) ? bay[i].name + ' ' : '') + endWords(d, f[i].kind === 'bus' ? 'bus:' + e.o : f[i].kind === 'item' && WIND.includes(e.t) ? e.o + '.' + e.t : e.o)).join(' to ');
}
// One thing on a connection point (connect.js heldBy), in words, and what of the design it is
export function heldWords(d, e) {
  const nm = id => { const f = findAny(d, id); return !f ? '' : f.kind === 'item' ? f.item.desig : f.kind === 'bay' ? f.bay.name : ''; };
  if (e.wire) { const w = wiresOf(d).find(v => v.id === e.wire); return w ? (w.desig || 'A conductor') + ', ' + wireWords(d, w) : 'a conductor'; }
  if (e.ner) return 'the lead from ' + nm(e.item) + ' to ' + nm(e.ner);
  if (e.feed) return nm(e.bay) + ' to ' + nm(e.feed.item) + ' ' + (e.feed.w || 'hv').toUpperCase();
  return nm(e.bay) + '\u2019s own conductor, ' + runWords(d, e.key);
}
export const heldRef = e => e.wire || (e.ner ? e.item : e.feed ? e.bay : e.bay + '~' + e.key);
// Takes it off, in d: a conductor run by hand goes, one of the bay's own is left out
export const takeAway = (d, e) => takeOff(d, e, dropWires);
/* The conductors of a bay as laid out: [{ key, len, kind, d, n, own, spec }], those taken out last */
export function runsOf(S, bayId) {
  const B = S.bays.find(b => b.id === bayId), out = new Map();
  if (!B) return [];
  const ov = B.bay.runs || {};
  for (const c of [...(B.conds || []), ...(B.cables || []).map(v => Object.assign({ kind: 'cable' }, v))]) {
    if (!c.ru) continue;
    let r = out.get(c.ru);
    if (!r) out.set(c.ru, r = { key: c.ru, len: 0, ks: new Set(), kind: c.kind === 'cable' ? 'cable' : c.rigid ? 'tube' : 'cond', own: ov[c.ru] || null, n: c.n || 1, d: c.d || null, d0: c.d0 || 90 });
    if (c.kind === 'cable') r.kind = 'cable'; else if (c.rigid && r.kind !== 'cable') r.kind = 'tube';
    r.ks.add(c.k);
    for (let i = 1; i < c.pts.length; i++) r.len += dist3(c.pts[i - 1], c.pts[i]);
  }
  for (const r of out.values()) { r.phases = r.ks.size; r.len = r2(r.len / r.phases); delete r.ks; }
  for (const [key, v] of Object.entries(ov)) if (v.off && !out.has(key)) out.set(key, { key, off: true, own: v });
  return [...out.values()];
}
/* One of a bay's own conductors run by hand from now on: a conductor between the same two points,
   the bay's left out. Gives the conductor, or null where an end of it is not a connection point. */
export function runByHand(d, S, bayId, key) {
  const f = findAny(d, bayId), [ta, tb] = key.split('>'), r = runsOf(S, bayId).find(q => q.key === key);
  if (!f || !r) return null;
  let a = pointOf(S, refOfEnd(d, S, ta)), b = pointOf(S, refOfEnd(d, S, tb));
  if (!a || !b) return null;
  // (on the busbar, over the piece it goes to)
  if (a.t === 'u') a = pointOf(S, { o: a.o, t: 'u', u: alongBus(a.bus, b.p).u });
  const own = r.own || {}, P = {};
  if (own.d) P.d = own.d;
  if (own.n) P.n = own.n;
  if (own.spec) P.spec = own.spec;
  const w = addWire(d, a, b, { kind: r.kind, P, yard: f.yard.id });
  f.bay.runs = Object.assign({}, f.bay.runs, { [key]: { off: true } });
  return w;
}

/* Every conductor of the design, once the bays and the plant are in place. A piece standing on its
   own has no phases of its own: the first conductor run to it from a bay, a busbar or a winding
   numbers them, so the outer two change places where they would land the other way round. */
export function buildWires(S, d, string) {
  settleGantries(S, d);
  strain(S, d, string);
  S.arms = new Map();
  const alone = e => { const R = e && e.o && S.els[e.o]; return R && isFree(R.bay) ? R.bay : null; }, known = new Set();
  const numbered = e => { const k = e && e.o && armsOf(pointOf(S, e)); return k ? S.arms.has(k) : !!(e && e.o) && (!alone(e) || known.has(alone(e).id)); }, left = wiresOf(d).slice();
  while (left.length) {
    const it = left.splice(Math.max(0, left.findIndex(w => isLive(kindOf(w)) && (numbered(w.a) || numbered(w.b)))), 1)[0];
    let R = layWire(S, d, it);
    if (isLive(R.P.kind)) for (const e of [it.b, it.a]) {
      const bay = alone(e);
      if (!bay || known.has(bay.id)) continue;
      if (R.flip) { swapPhases(S, bay); R = layWire(S, d, it); }
      known.add(bay.id);
    }
    // (the first line on a circuit of a tower says which arm holds which phase, on to the next span)
    if (isLive(R.P.kind) && R.paths.length > 1) [it.a, it.b].forEach((e, i) => {
      const key = armsOf(R.ends[i]), arms = [];
      if (!key || S.arms.has(key)) return;
      R.phase.forEach((v, k) => { arms[i ? R.to[k] : k] = v; });
      S.arms.set(key, arms);
    });
    S.wires[it.id] = R;
    for (const p of R.out.prims) {
      if (S.drawingOnly && p.only3d) continue;
      p.o = it.id; p.L = p.m === 'conc' || p.m === 'steel' || p.k === 'ins' ? 'eq' : 'cond';
      S.prims.push(p);
      if (S.obst) addObst(S, S.obst, p);
    }
    if (!R.out.nolabel) S.labels.push({ o: it.id, text: it.desig || 'C', sub: '', at: middle(R), route: R.route, kind: 'wire' });
  }
}
/* The phase order of the gantries standing on their own, before their strings are hung: each string is
   aimed at the phase its line goes to, so the order is settled first, in the turn buildWires takes. */
function settleGantries(S, d) {
  const bays = new Map(), gantry = b => b.eq.some(e => S.els[e.id] && S.els[e.id].byHand && e.type === 'gantry');
  const at = e => { const R = e && e.o && S.els[e.o]; return R && isFree(R.bay) ? R.bay : null; };
  const left = wiresOf(d).filter(w => { for (const e of [w.a, w.b]) { const b = at(e); if (b) bays.set(b.id, b); } return isLive(kindOf(w)); });
  if (![...bays.values()].some(gantry)) return;
  const known = new Set(), numbered = e => { const k = e && e.o && armsOf(pointOf(S, e)), b = at(e); return k ? known.has(k) : !!(e && e.o) && (!b || known.has(b.id)); };
  while (left.length) {
    const w = left.splice(Math.max(0, left.findIndex(q => numbered(q.a) || numbered(q.b))), 1)[0], A = pointOf(S, w.a), B = pointOf(S, w.b);
    // (one drawn with bends is left to buildWires, which has its route)
    const flip = A && B && !(w.pts && w.pts.length) && A.ph.length > 2 && B.ph.length > 2 && phasesOf([], A, B, [-1, 0, 1], w.P && w.P.ord === 'keep').flip;
    let turned = false;
    for (const e of [w.b, w.a]) { const b = at(e); if (!b || known.has(b.id)) continue; if (flip && !turned) { swapPhases(S, b); turned = true; } known.add(b.id); }
    for (const E of [A, B]) if (armsOf(E)) known.add(armsOf(E));
  }
}
/* How steeply the conductor from a set of gas-to-air bushings comes up to a gantry's jumpers, m a metre
   for each phase: the two hang as one there, with nothing under the joint. Null for any other. */
function riseOf(S, d, id) {
  for (const w of wiresOf(d)) for (const [e, far] of [[w.a, w.b], [w.b, w.a]]) {
    if (e.o !== id || e.t !== 't' || kindOf(w) !== 'cond' || (w.pts && w.pts.length) || !far.o || !S.items[far.o] || S.items[far.o].item.type !== 'gab') continue;
    const A = pointOf(S, far), B = pointOf(S, e), y = wireYard(d, w), yi = y && S.yards.find(v => v.id === y.id);
    if (!A || !B || A.ph.length !== B.ph.length) continue;
    const F = phasesOf([], A, B, [-1, 0, 1], w.P && w.P.ord === 'keep'), sag = resolveParams(DEFS.wire, w.P, yi ? yi.c : wireFigs(d, w)).sag / 100, out = [];
    F.paths.forEach((p, k) => { const q = p[0], t = p.at(-1); out[F.to[k]] = (t[2] - q[2]) / Math.max(0.5, hyp(q, t)) + 4 * sag; });
    return out;
  }
  return null;
}
/* A gantry whose line is run by hand: its strings pull towards where the span goes, each phase to its
   own, and its jumpers hang from them (lines.js draws the automatic ones the same way). The towers a
   line is on go first, so that the gantries pull towards their strings as they hang. */
function strain(S, d, string) {
  if (string && stringTowers(S, d, string)) forgetPoints(S);
  let done = false;
  for (const w of wiresOf(d)) for (const [e, far] of [[w.a, w.b], [w.b, w.a]]) {
    const R = e.t === 'end' && S.els[e.o];
    if (!R || !R.byHand || R.el.type !== 'gantry' || R.strained || !['line', 'cond'].includes(kindOf(w))) continue;
    const A = pointOf(S, e), B = pointOf(S, far), first = firstBend(w, e);
    if (!A) continue;
    R.strained = done = true;
    R.rise = riseOf(S, d, e.o);
    const c = R.c, F = { R, c, Um: c.Um, ends: [] }, out = A.dir || [1, 0];
    // (joined at this end alone, straight on out)
    const to = B && !first ? phasesOf([], A, B, [-c.p, 0, c.p], w.P.ord === 'keep').paths : null;
    A.ph.forEach((p, k) => gantryClamp(S, F, k, to && to[k] ? to[k].at(-1) : first ? besideOf(p, A, first) : [p[0] + out[0] * 25, p[1] + out[1] * 25, p[2] - 1]));
  }
  if (done) forgetPoints(S);
}
// The bend of a conductor nearest one of its ends, [x, y, z?]; and that place for one phase of the point there
const firstBend = (w, e) => { const q = w.pts && w.pts.length ? w.pts[e === w.a ? 0 : w.pts.length - 1] : null; return q && [w.x + q[0], w.y + q[1], q[2]]; };
const besideOf = (p, A, q) => [q[0] + p[0] - A.p[0], q[1] + p[1] - A.p[1], q[2] != null ? q[2] : p[2]];

/* The towers with a line, a conductor or a shield wire on them, built again now that the yards stand:
   their strings on each side pull towards where its span goes, and the stub of line they show of
   themselves is left out on a side that has one of its own (transmission-tower.js, ctx). A line that
   ends on a tower inside the land goes on out from its other side by itself where the lines outside the
   fence are drawn (lines.js), so that side shows none either. on: string(item, { approach, away, strung }). */
// Whether an item stands on the land of the site, not past its boundary
export const onLand = (d, it) => sdist([it.x, it.y], landOf(d.site)) > 0;
const LEAN = Math.cos(75 * D2R);   // a string turns no further than this from square to the arm
function stringTowers(S, d, string) {
  const by = new Map();
  for (const w of wiresOf(d)) {
    const kind = kindOf(w);
    if (!['line', 'cond', 'ew', 'cable'].includes(kind)) continue;
    [w.a, w.b].forEach((e, i) => {
      const T = e && e.o && S.items[e.o];
      if (!T || T.item.type !== 'tower') return;
      const A = pointOf(S, w.a), B = pointOf(S, w.b), E = i ? B : A, F = i ? A : B;
      if (!E) return;
      if (!by.has(e.o)) by.set(e.o, { T, approach: {}, away: {}, strung: {}, joined: {} });
      if (kind === 'cable') { if (e.t === 'cab') by.get(e.o).joined.c1 = true; return; }
      const O = by.get(e.o), c = Math.cos(T.yaw), s = Math.sin(T.yaw), own = q => { const x = q[0] - T.item.x, y = q[1] - T.item.y; return [r3(x * c + y * s), r3(-x * s + y * c), r3(q[2])]; };
      const first = firstBend(w, e), loose = i ? w.a : w.b, to = first || (F ? F.p : loose && loose.at ? [w.x + loose.at[0], w.y + loose.at[1], loose.z] : null);
      const out = to ? own([to[0], to[1], 0])[0] >= own([E.p[0], E.p[1], 0])[0] : e.t[0] === 'l';
      if (kind === 'ew') { O.strung[out ? 'ewLine' : 'ewSub'] = O.ew = true; return; }
      if (!armsOf(E)) return;
      // (a suspension clamp is one point, and the span is on the side it goes to)
      const line = E.slots > 1 ? out : E.t[0] === 'l', n = E.t[1], sg = line ? 1 : -1;
      O.strung[line ? 'line' : 'sub'] = true; O.joined[(line ? 'l' : 'c') + n] = true;
      if (E.slots > 1 || !to) return;
      let aim = E.ph.map(p => besideOf(p, E, [to[0], to[1], to[2]]));
      if (F && !first && F.ph.length === E.ph.length) { const G = phasesOf([], A, B, [-1, 0, 1], w.P && w.P.ord === 'keep'); G.paths.forEach((path, k) => { aim[i ? G.to[k] : k] = path.at(i ? 0 : -1); }); }
      aim = aim.map((q, k) => { const a = own(E.ph[k]), b = own(q), x = b[0] - a[0], y = b[1] - a[1]; return x * sg > LEAN * Math.hypot(x, y) ? b : null; });
      (line ? O.away : O.approach)['c' + n] = aim;
    });
  }
  for (const { T, approach, away, strung, joined, ew } of by.values()) {
    if (S.ewNone && !ew) strung.ewSub = strung.ewLine = true;   // (no shield wire but those run by hand)
    if (S.tl && onLand(d, T.item)) for (const n of ['1', '2']) {
      if (joined['c' + n] && !joined['l' + n]) strung.line = strung.ewLine = true;
      if (joined['l' + n] && !joined['c' + n]) strung.sub = strung.ewSub = true;
    }
    string(T.item, { approach, away, strung });
    Object.assign(S.items[T.item.id], { joined, shielded: !!ew });
  }
  return by.size > 0;
}
function swapPhases(S, bay) {
  for (const e of bay.eq) if (S.els[e.id] && S.els[e.id].term) S.els[e.id].term.reverse();
  // (a gantry's dead ends with its jumpers: the line past it keeps the order)
  for (const e of bay.eq) if (S.els[e.id] && S.els[e.id].ends) S.els[e.id].ends = S.els[e.id].ends.slice().reverse();
  for (const e of bay.eq) if (S.els[e.id] && S.els[e.id].pins) S.els[e.id].pins = S.els[e.id].pins.slice().reverse();
  // (a primitive is never written to once it is out: the same piece stands in other layouts, keep.js)
  S.prims.forEach((p, i) => { if (p.phase != null && (p.o === bay.id || (S.els[p.o] && S.els[p.o].bay === bay))) S.prims[i] = Object.assign({}, p, { phase: 2 - p.phase }); });
  forgetPoints(S);
}
// The middle of its longest run, for its name
function middle(R) {
  const l = R.route;
  let best = 0, at = l[0];
  for (let i = 1; i < l.length; i++) { const L = hyp(l[i - 1], l[i]); if (L > best) { best = L; at = l[i].slice(0, 3).map((v, k) => (v + l[i - 1][k]) / 2); } }
  return at;
}

// What each end of a conductor is on, [start, end], null where it is loose
export const endsOn = (S, it) => [it.a, it.b].map(e => pointOf(S, e));

/* ---- The checks on conductors (rules.js) -------------------------------------------------------
     conn-loose  a conductor or cable with an end on nothing
     conn-kv     a conductor between two voltages
     conn-type   a conductor on a point made for another kind (a cable box, an earthwire clamp)
     conn-mate   one that breaks another rule of what may be joined (connect.js mates)
     conn-full   more circuits on a point than it is made for (connect.js SLOTS)
     conn-phase  a conductor whose ends stand in opposite phase order, joined straight
     tower-free  a tower or pole with nothing on any of its circuits
     conn-open   one of a bay's own conductors taken out, and nothing run in its place
     ew-loose    a shield wire with an end on no earthed structure top                             */
export function linkRules(d, S, add) {
  const joined = new Set(wiresOf(d).flatMap(w => [w.a, w.b]).filter(e => e.o).map(e => e.o + '.' + e.t));
  for (const y of d.yards) for (const b of allBays(y)) for (const [key, v] of Object.entries(b.runs || {})) {
    if (!v.off) continue;
    const ends = key.split('>').filter(t => t !== 'tee' && !t.startsWith('bus:'));
    if (!ends.every(t => findAny(d, t.split('.')[0])) || ends.some(t => joined.has(t))) continue;
    add('warn', 'conn-open', [b.id], b.name + ' is open from ' + runWords(d, key), 'Nothing joins the two. Run a conductor, or put the bay\u2019s own back.');
  }
  // (a tower is there for the line or the cable on it)
  if (S) for (const it of d.items) if (it.type === 'tower' && !['c1', 'c2', 'l1', 'l2', 'cab'].some(t => joined.has(it.id + '.' + t)))
    add('warn', 'tower-free', [it.id], (it.desig || 'A tower') + ' carries no line', 'Run a span to it from a line gantry or another tower.');
  const there = S && wiresOf(d).length ? wiresAt(d, S) : null;
  // (two bays on one winding are told of by feed-twice)
  const fed = new Map();
  for (const y of d.yards) for (const b of y.bays) for (const f of feedsOf(b)) { const k = f.item + ':' + (f.w || 'hv'); fed.set(k, (fed.get(k) || 0) + 1); }
  for (const k of there ? there.keys() : []) {
    const i = k.lastIndexOf(':'), p = k.endsWith(':u') ? null : pointOf(S, { o: k.slice(0, i), t: k.slice(i + 1) });
    if (!p || !(p.slots || p.supply) || fed.get(k) > 1) continue;
    const c = circuitsAt(d, S, p, { on: there }), many = p.slots && c.n > p.slots, l = many ? c.on : c.in;
    if (!many && !(p.supply && c.in.length > p.supply)) continue;
    add('warn', 'conn-full', [p.o, ...l.map(e => e.wire).filter(Boolean)], p.label + ': ' + (many ? c.n + ' circuits on a point made for ' + p.slots : c.in.length + ' LV supplies on a board made for ' + p.supply),
      l.map(e => heldWords(d, e)).join('; ').replace(/^./, v => v.toUpperCase()) + '. ' + (many ? p.why : p.whyIn));
  }
  for (const it of wiresOf(d)) {
    const R = S && S.wires && S.wires[it.id], nm = it.desig || 'Conductor';
    if (!R || !R.ends) continue;
    const P = R.P, on = R.ends;
    let said = false;
    const say = (...a) => { said = true; add(...a); };
    if (P.kind !== 'ew') {
      const loose = on.map((t, i) => t ? null : i ? 'its far end' : 'its start').filter(Boolean);
      if (loose.length) say('warn', 'conn-loose', [it.id], nm + ' is not connected at ' + loose.join(' or '), 'Both ends need a connection point.');
    }
    if (hasLevel(P.kind)) {
      // (a neutral joined before its points had a voltage level is left as it was)
      const kv = on.filter(t => t && (!t.neutral || P.kind === 'neu' || P.kv)).map(t => levelOf(t, there, it.id)).filter(Boolean);
      if (kv.length === 2 && !sameKv(kv[0], kv[1])) say('error', 'conn-kv', [it.id], nm + ' joins ' + kvWords(kv[0]) + ' to ' + kvWords(kv[1]), 'Two voltages meet only through a transformer.');
    }
    if (isLive(P.kind) && R.flip) add('warn', 'conn-phase', [it.id], nm + ' joins L1 to L3', 'Its ends stand in opposite phase order. Set its phase order to L1 to L1, or turn one of the ends.');
    const wrong = on.filter(t => t && !accepts(t, P.kind));
    if (wrong.length && P.kind !== 'ew') say('warn', 'conn-type', [it.id], nm + ' is ' + aKind(P.kind) + ' on ' + wrong[0].label, 'That point takes ' + (listed((wrong[0].takes.length ? wrong[0].takes : wrong[0].also).map(aKind)) || 'none') + '.');
    if (P.kind === 'ew' && on.some(t => !t || !accepts(t, 'ew'))) say('warn', 'ew-loose', [it.id], nm + ' does not end on an earthed structure', 'A shield wire runs between earthed peaks, of masts, gantries or a tower.');
    if (!said && on.every(Boolean)) {
      const why = mates(d, S, P.kind, on[0], on[1], { on: there, own: it.id, kv: null, checked: true });
      if (why) add('warn', 'conn-mate', [it.id], nm + ' is not a connection the two ends make', why + '.');
    }
  }
}
