/* Connection points and the conductors run between them.

   A connection point is somewhere a conductor, a cable, an earthwire or an earth lead can end:
     { key, o, t, label, ph: [[x, y, z] a phase], p (their middle), dir, kv, takes, yard, bay, u? }
     o, t    what it belongs to and which of its points it is
               a, b     a series piece's two sides          t       a piece's top terminal
               end      a sealing end's cable, a gantry's dead ends
               u        a place along a busbar (u, metres along it)
               hv, lv, tv, n   a winding's bushings or cable box, a neutral
               peak0, peak1, tip   an earthwire clamp, a mast's tip       c1, c2  a tower's circuits
               base     where plant is bonded to earth and its control cables enter
     dir     the way a conductor leaves it, in plan, where it has one
     takes   the kinds of conductor it is made for (connection.js), the usual one first
   Everything a conductor may be joined to is one of these, so the plan, the single line diagram,
   the checks and the schedule all speak of the same points (points, pointOf, pointAt).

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
import { figs, findAny, PLANT, nextId, isDiam, ground, allBays, isFree } from './model.js';
import { safety } from './classes.js';
import { isLive, overhead } from './parts/connection.js';
import { Geo, hang, roundedRun, sub } from './geo.js';
import { bundleParts, supportIns } from './parts/structures.js';
import { dress, isTrefoil } from './parts/leads.js';
import { network, along } from './cables.js';

const D2R = Math.PI / 180;
const hyp = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const dist3 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const r2 = v => Math.round(v * 100) / 100, r3 = v => Math.round(v * 1000) / 1000;
const midOf = l => l.reduce((a, p) => a.map((v, i) => v + p[i] / l.length), [0, 0, 0]);
const unit = v => { const L = Math.hypot(v[0], v[1]); return L > 1e-6 ? [v[0] / L, v[1] / L] : null; };

/* ---- Busbars --------------------------------------------------------------------------------- */
// The nearest point (in plan) on a busbar's phase to world point P
export function nearestOnBus(bus, k, P) {
  const pts = bus.phases[k] || bus.phases[0];
  let best = null, bd = Infinity;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1], dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy;
    let t = L2 ? ((P[0] - a[0]) * dx + (P[1] - a[1]) * dy) / L2 : 0;
    t = Math.max(0, Math.min(1, t));
    const q = [a[0] + dx * t, a[1] + dy * t, a[2] + (b[2] - a[2]) * t], dd = Math.hypot(q[0] - P[0], q[1] - P[1]);
    if (dd < bd) { bd = dd; best = q; }
  }
  return best;
}
// How far along a busbar, and how far off it, a plan point is
export function alongBus(B, p) {
  const m = B.phases[Math.floor(B.phases.length / 2)];
  let best = { dd: Infinity, u: 0, q: m[0] }, run = 0;
  for (let i = 0; i < m.length - 1; i++) {
    const a = m[i], b = m[i + 1], L = hyp(a, b) || 1e-9, t = Math.max(0, Math.min(1, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / (L * L)));
    const q = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t], dd = hyp(p, q);
    if (dd < best.dd) best = { dd, u: run + L * t, q, w: [(b[0] - a[0]) / L, (b[1] - a[1]) / L] };
    run += L;
  }
  return Object.assign(best, { L: run });
}
// (a switchboard's busbars run inside its panels: nothing is joined to them outside)
const bare = B => !!(B.phases && B.phases.length && B.phases[0].length > 1);
function onBus(B, u) {
  const m = B.phases[Math.floor(B.phases.length / 2)];
  let run = 0;
  for (let i = 0; i < m.length - 1; i++) {
    const a = m[i], b = m[i + 1], L = hyp(a, b);
    if (u <= run + L + 1e-6 || i === m.length - 2) {
      const t = Math.max(0, Math.min(1, (u - run) / (L || 1)));
      return { p: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t], w: unit([b[0] - a[0], b[1] - a[1]]) || [1, 0] };
    }
    run += L;
  }
  return { p: m[0], w: [1, 0] };
}

/* ---- Connection points ----------------------------------------------------------------------- */
const BARE = ['cond', 'tube'], CABLES = ['cable'], EARTHED = ['ctrl', 'earth'];
const cache = new WeakMap();

export function points(S) {
  if (!S) return [];
  const n = Object.keys(S.items || {}).length + Object.keys(S.els || {}).length;
  const was = cache.get(S);
  if (was && was.n === n) return was.list;
  const list = [];
  const add = (o, t, ph, more) => { const pts = ph.filter(Boolean); if (pts.length) list.push(Object.assign({ key: o + ':' + t, o, t, ph: pts, p: midOf(pts) }, more)); };
  for (const R of Object.values(S.els || {})) {
    const el = R.el, id = el.id, nm = (R.bay ? R.bay.name + ' ' : '') + (el.desig || DEFS[el.type].desig), W = R.toWorld, y = { yard: R.yard.id, bay: R.bay.id, kv: R.c.kv };
    const T = R.term || [], role = R.defn.role, free = R.bay.kind === 'free';
    const has = T.filter(t => t && t.a && t.b);
    if (has.length && !(R.defn.reachesBus && R.defn.reachesBus(R.P))) {
      const xa = has.reduce((s, t) => s + t.a[0], 0) / has.length, xb = has.reduce((s, t) => s + t.b[0], 0) / has.length;
      for (const k of ['a', 'b']) {
        const ph = has.map(t => W(t[k])), far = has.map(t => W(t[k === 'a' ? 'b' : 'a'])), m = midOf(ph), f = midOf(far);
        const first = (k === 'a') === (xa <= xb);
        add(id, k, ph, { ...y, label: nm + (free ? (first ? ', first side' : ', second side') : first ? ', busbar side' : ', line side'), dir: unit([m[0] - f[0], m[1] - f[1]]), takes: BARE, side: first ? -1 : 1 });
      }
    } else if (has.length) add(id, 'b', has.map(t => W(t.b)), { ...y, label: nm + ', circuit side', takes: BARE });
    const top = T.filter(t => t && t.t);
    if (top.length && role !== 'support') add(id, 't', top.map(t => W(t.t)), { ...y, label: nm + (el.type === 'gantry' ? ', jumpers' : ''), takes: BARE });
    else if (top.length) add(id, 't', top.map(t => W(t.t)), { ...y, label: nm + ', clamps', takes: ['tube', 'cond'] });
    if (R.ends && R.ends.length) {
      const m = midOf(R.ends.map(W)), c = W([el.x, 0, 0]);
      if (el.type === 'cse') add(id, 'end', R.ends.map(W), { ...y, label: nm + ', cable', takes: CABLES });
      else add(id, 'end', R.ends.map(W), { ...y, label: nm + ', dead ends', takes: ['cond'], dir: unit([m[0] - c[0], m[1] - c[1]]) });
    }
    (R.tips || []).forEach((t, i) => add(id, 'peak' + i, [W(t)], { ...y, kv: null, label: nm + ' peak ' + (i + 1), takes: ['ew'] }));
    if (!R.indoor) { const c = W([el.x, el.dy || 0, 0]); add(id, 'base', [c], { ...y, kv: null, label: nm + ', base', takes: EARTHED }); }
  }
  for (const R of Object.values(S.items || {})) {
    const it = R.item, id = it.id, nm = it.desig || R.defn.desig, T = R.term || {};
    if (it.type === 'road' || it.type === 'trench' || it.type === 'duct') continue;
    const y = { yard: it.yard || null };
    if (it.type === 'mast') { add(id, 'tip', [[it.x, it.y, R.P.h]], { ...y, label: nm + ' tip', takes: ['ew'] }); add(id, 'base', [[it.x, it.y, 0]], { ...y, label: nm + ', base', takes: ['earth'] }); continue; }
    if (it.type === 'tower') {
      for (const k of ['c1', 'c2']) if (T[k]) add(id, k, T[k], { ...y, label: nm + ' circuit ' + k[1], takes: ['cond'], kv: null });
      if (T.ew) add(id, 'tip', T.ew.slice(0, 1), { ...y, label: nm + ' earthwire', takes: ['ew'] });
      continue;
    }
    for (const w of ['hv', 'lv', 'tv']) {
      const box = T[w + 'Cable'], ph = box || T[w];
      if (!ph || !ph.length) continue;
      const kv = +R.P[w] || (w === 'hv' ? +R.P.hv || +R.P.kv : 0) || null, m = midOf(ph);
      // (out from its row of bushings, away from the tank)
      const row = ph.length > 1 ? unit([ph.at(-1)[0] - ph[0][0], ph.at(-1)[1] - ph[0][1]]) : null, off = [m[0] - it.x, m[1] - it.y];
      const s = row ? off[0] * -row[1] + off[1] * row[0] : 0, dir = row && Math.abs(s) > 0.05 ? [-row[1] * Math.sign(s), row[0] * Math.sign(s)] : unit(off);
      add(id, w, ph, { ...y, kv, dir, label: nm + ' ' + w.toUpperCase() + (box ? ' cable box' : ' bushings'), takes: box ? CABLES : BARE, wind: w });
    }
    if (T.n) add(id, 'n', [Array.isArray(T.n[0]) ? T.n[0] : T.n], { ...y, kv: null, label: nm + ' neutral', takes: ['cond', 'tube', 'cable'], neutral: true });
    add(id, 'base', [[it.x, it.y, 0]], { ...y, kv: null, label: nm + (it.type === 'bld' || it.type === 'kiosk' ? ', cable entry' : ', base'), takes: ['bld', 'kiosk', 'dg', 'aux'].includes(it.type) ? ['cable', 'ctrl', 'earth'] : EARTHED });
  }
  cache.set(S, { n, list, by: new Map(list.map(p => [p.key, p])) });
  return list;
}

// The connection point an end names, laid out as it stands now; null when what it was on is gone
export function pointOf(S, ref) {
  if (!S || !ref || !ref.o) return null;
  const B = S.buses && S.buses[ref.o];
  if (B && !bare(B)) return null;
  if (B) {
    const q = onBus(B, ref.u || 0);
    return { key: ref.o + ':u', o: ref.o, t: 'u', u: ref.u || 0, bus: B, label: B.bus.name, ph: B.phases.map((_, k) => nearestOnBus(B, k, q.p)), p: q.p, run: q.w, kv: (S.yards.find(y => y.id === B.yardId) || { yard: {} }).yard.kv, yard: B.yardId, takes: BARE };
  }
  points(S);
  return cache.get(S).by.get(ref.o + ':' + ref.t) || null;
}

/* The connection point at a plan place within r (metres): the nearest that takes the kind asked
   for, before the nearest of any other kind; a busbar where no terminal is as near. */
export function pointAt(S, m, r, kind = null) {
  let best = null;
  for (const p of points(S)) {
    const fits = !kind || p.takes.includes(kind), dd = Math.min(hyp(p.p, m), ...p.ph.map(q => hyp(q, m) + 0.02));
    if (dd > r) continue;
    const s = dd + (fits ? 0 : 1000);
    if (!best || s < best.s) best = Object.assign({ s, dd, fits }, p);
  }
  if ((!best || !best.fits) && (!kind || BARE.includes(kind))) for (const B of Object.values((S && S.buses) || {})) {
    if (!bare(B)) continue;
    const h = alongBus(B, m), half = B.phases.length > 1 ? hyp(nearestOnBus(B, 0, h.q), h.q) : 0;
    if (h.dd > half + r) continue;
    const s = Math.max(0, h.dd - half);
    if (!best || !best.fits || s < best.s) best = Object.assign({ s, dd: h.dd, fits: true }, pointOf(S, { o: B.id, t: 'u', u: r2(h.u) }));
  }
  return best;
}
export const refOf = p => p.t === 'u' ? { o: p.o, t: 'u', u: r2(p.u) } : { o: p.o, t: p.t };
export const refIs = (a, b) => !!a && !!b && a.o === b.o && a.t === b.t;
// The kind of conductor two points are joined by: the one asked for where both take it, else one both do
export function kindFor(a, b, want) {
  const ok = k => (!a || a.takes.includes(k)) && (!b || b.takes.includes(k));
  return want && ok(want) ? want : ['cond', 'tube', 'cable', 'ew', 'ctrl', 'earth'].find(ok) || want || 'cond';
}

/* ---- The design's side of a conductor --------------------------------------------------------- */
export const wiresOf = d => d.wires || [];
export const kindOf = w => (w.P && w.P.kind) || 'cond';
export const wireParams = (d, it) => resolveParams(DEFS.wire, it.P, wireFigs(d, it));
export function wireYard(d, it) {
  for (const id of [it.yard, ...[it.a, it.b].map(e => { const f = e && e.o && findAny(d, e.o); return f ? (f.yard ? f.yard.id : f.item && f.item.yard) : null; })]) { const y = id && d.yards.find(v => v.id === id); if (y) return y; }
  return d.yards[0] || null;
}
function wireFigs(d, it) { const y = wireYard(d, it); return y ? figs(y) : { kv: 132, Um: 145, p: 2.5, cond: 0.028, tube: 0.1, spanZ: 9, busZ: 7, sup: 2.5, ins: 1.5, pitch: 3.5 }; }

const nextTag = d => { let n = 0; for (const i of wiresOf(d)) { const m = /^C(\d+)$/.exec(i.desig || ''); if (m) n = Math.max(n, +m[1]); } return 'C' + (n + 1); };
/* A conductor between two ends, each a connection point (points) or a place [x, y, z?]. Gives it. */
export function addWire(d, a, b, o = {}) {
  const at = p => Array.isArray(p) ? p : p.p, A = at(a), it = { id: nextId(d, 'w'), type: 'wire', x: r3(A[0]), y: r3(A[1]), desig: nextTag(d), P: {} };
  const end = p => Array.isArray(p) ? Object.assign({ at: [r3(p[0] - it.x), r3(p[1] - it.y)] }, p[2] != null ? { z: r2(p[2]) } : {}) : refOf(p);
  it.a = end(a); it.b = end(b);
  const kind = kindFor(Array.isArray(a) ? null : a, Array.isArray(b) ? null : b, o.kind);
  if (kind !== 'cond') it.P.kind = kind;
  if (isLive(kind) && [a, b].some(p => !Array.isArray(p) && p.neutral)) it.P.ph = '1';
  if (o.P) Object.assign(it.P, o.P);
  if (o.pts && o.pts.length) it.pts = o.pts.map(p => [r3(p[0] - it.x), r3(p[1] - it.y), ...(p[2] != null ? [r2(p[2])] : [])]);
  const y = [a, b].map(p => !Array.isArray(p) && p.yard).find(Boolean) || o.yard;
  if (y) it.yard = y;
  (d.wires = d.wires || []).push(it);
  return it;
}

/* A live conductor between a winding and the end of a bay is what the bay feeds, so the single line
   diagram, Arrange and the checks know it (bay.feeds, by: the conductor); taken away, so is that.
   Run on every change (app.js). Gives the words for what it newly connected, or null. */
export function syncFeeds(d) {
  let said = null;
  const live = new Map();
  for (const it of wiresOf(d)) {
    if (!isLive(kindOf(it))) continue;
    for (const [w, e] of [[it.a, it.b], [it.b, it.a]]) {
      const plant = w.o && ['hv', 'lv', 'tv'].includes(w.t) && d.items.find(i => i.id === w.o && PLANT.includes(i.type)), f = e.o && findAny(d, e.o);
      if (!plant || !f || f.kind !== 'el' || isFree(f.bay)) continue;
      const xs = f.bay.eq.filter(q => DEFS[q.type].role !== 'support').map(q => q.x), last = f.el.x >= Math.max(...xs) - 0.01, first = f.el.x <= Math.min(...xs) + 0.01;
      const k = last && !(e.t === 'a' && xs.length > 1) ? 'feeds' : first && isDiam(f.yard) ? 'feedA' : null;
      if (k) live.set(f.bay.id + '/' + k, { bay: f.bay, k, plant, w: w.t === 'lv' ? 'lv' : 'hv', id: it.id });
    }
  }
  for (const y of d.yards) for (const b of y.bays) for (const k of ['feeds', 'feedA']) if (b[k] && b[k].by && !live.has(b.id + '/' + k)) delete b[k];
  for (const v of live.values()) {
    const cur = v.bay[v.k];
    if (cur && cur.item === v.plant.id && cur.w === v.w && cur.by === v.id) continue;
    if (cur && cur.by && cur.by !== v.id && wiresOf(d).some(i => i.id === cur.by)) continue;
    if (!cur) said = 'Connected ' + v.bay.name + ' to ' + (v.plant.desig || 'the plant') + (v.plant.type === 'tx' ? '\u2019s ' + v.w.toUpperCase() + ' side' : '');
    v.bay[v.k] = { item: v.plant.id, w: v.w, by: v.id };
  }
  return said;
}
/* The busbars a bay is joined to: its own disconnectors' ties, a conductor drawn from it to a
   busbar, or one to a bay beside it that is. far: those reached through other bays too. */
export function busesOf(d, bay, far = true) {
  const buses = new Set(d.yards.flatMap(y => y.buses.map(b => b.id))), bays = d.yards.flatMap(allBays), of = new Map(bays.flatMap(b => b.eq.map(e => [e.id, b])));
  const got = new Set(), seen = new Set([bay]), next = [bay], live = wiresOf(d).filter(w => isLive((w.P && w.P.kind) || 'cond') && w.a.o && w.b.o);
  while (next.length) {
    const b = next.pop();
    for (const e of b.eq) if (e.bus && buses.has(e.bus)) got.add(e.bus);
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
   bends. sg: which side L1 is on. Gives { paths: [[x, y, z]...] a phase, flip }. */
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
  const paths = [];
  for (let k = 0; k < n; k++) {
    const o = off[k] * sg, kb = flip && !keep ? n - 1 - k : k, path = [];
    if (A) path.push(endAt(A, 0, o, k));
    for (let i = A ? 1 : 0; i < all.length - (B ? 1 : 0); i++) path.push(at(i, o));
    if (B) path.push(endAt(B, iB, o, kb));
    paths.push(path);
  }
  // (a winding's bushings are numbered to suit what is run to them)
  return { paths, flip: turned && !keep && !A.wind && !B.wind, cross: turned && keep, sg };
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
  const N = sf.N / 1000, Npp = sf.Npp / 1000, H = A.neutral || B.neutral ? 0 : sf.H / 1000, clr = { N, Npp }, half = Math.max(...off.map(Math.abs)), ew = P.kind === 'ew';
  const pa = A.p, pb = B.p, L = hyp(pa, pb);
  if (ew) return { C: [], bad: 0 };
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
  if (R && ['pi', 'gantry', 'mast'].includes(R.el.type)) return null;
  // (the terminal's pad runs in towards its piece; what lands there already lies under this one)
  const T = R && Object.values(R.term).find(t => t && t.a && t.b && [t.a, t.b].some(v => same(R.toWorld(v)))), o = T && (same(R.toWorld(T.a)) ? [T.b, T.a] : [T.a, T.b]).map(v => R.toWorld(v));
  let lift = 0;
  for (const b of S.bays) for (const v of b.conds || []) if (same(v.pts[0]) || same(v.pts.at(-1))) lift++;
  for (const id in S.wires) if (id !== it.id && S.wires[id].paths) for (const v of S.wires[id].paths) if (same(v[0]) || same(v.at(-1))) lift++;
  return { as: 'term', dir: o ? sub(o[0], o[1]) : null, lift, many: lift > 0 };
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
export function layWire(S, d, it, again) {
  const y = wireYard(d, it), yi = y && S.yards.find(v => v.id === y.id), c = yi ? yi.c : wireFigs(d, it), sf = yi ? yi.sf : y ? safety(y) : { N: 1300, Npp: 1500, H: 3550 };
  const P = resolveParams(DEFS.wire, it.P, c), live = isLive(P.kind), over = overhead(P.kind);
  const ends = [it.a, it.b].map(e => pointOf(S, e));
  const place = e => [it.x + e.at[0], it.y + e.at[1], e.z != null ? e.z : over ? (P.z != null ? P.z : Math.max(sf.H / 1000 + 0.5, c.sup + c.ins)) : 0];
  const E = [it.a, it.b].map((e, i) => ends[i] || { p: e.at ? place(e) : [it.x, it.y, 5], ph: [e.at ? place(e) : [it.x, it.y, 5]], t: 'free', takes: [], o: null });
  const one = P.ph === '1' || !live || E.every(p => p.ph.length < 2 && p.t !== 'free');
  // (cables no further apart than they are thick lie in a triangle, touching)
  const tri = P.kind === 'cable' && !one && isTrefoil(P.p, P.d), off = one ? [0] : tri ? [-P.p / 2, 0, P.p / 2] : [-P.p, 0, P.p];
  // (a free end's phases stand abreast, square to the way there)
  E.forEach((p, i) => { if (p.t !== 'free' || one) return; const q = (it.pts && it.pts.length ? (i ? it.pts.at(-1) : it.pts[0]).map((v, k) => k < 2 ? v + (k ? it.y : it.x) : v) : E[1 - i].p), w = unit([q[0] - p.p[0], q[1] - p.p[1]]) || [1, 0], s = i ? -1 : 1; p.ph = off.map(o => [p.p[0] - w[1] * o * s, p.p[1] + w[0] * o * s, p.p[2]]); });
  const yG = y && y.bends ? ground(y) : null, yaw = yG ? yG.deg(yG.us(E[0].p[0], E[0].p[1])[2]) * D2R : y ? (y.rot || 0) * D2R : 0, prims = [], posts = [], neutral = ends.some(e => e && e.neutral);
  const out = { item: it, defn: DEFS.wire, P, c, sf, ends, yaw: 0, auto: !(it.pts && it.pts.length), toWorld: v => v };
  const mat = P.kind === 'tube' ? 'alu' : P.kind === 'cond' ? 'cond' : P.kind === 'ew' ? 'steelw' : P.kind === 'earth' ? 'cu' : 'cable', r = P.d / 2000;
  const drawn = (it.pts || []).map(p => [it.x + p[0], it.y + p[1], p[2]]);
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
      if (P.sup !== 'none' && P.kind !== 'ew') C.forEach((v, i) => { if (v[3] && path[i + first][2] - c.ins > 0.6) { supportIns(g, path[i + first], c); posts.push(path[i + first]); } });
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
      const f = new Geo(), n = P.kind === 'cond' ? P.n : 1, laid = runs.filter(Boolean);
      laid.forEach((pts, i) => {
        const l = bundleParts(pts, n, r, { m: mat, t0: 0.4, t1: 0.4, sp: P.bsp / 1000, spec: P.spec });
        for (const q of l) prims.push(Object.assign(q, q.only3d ? {} : { m: mat }, live && !neutral ? { phase: k, yardId: y ? y.id : undefined } : {}));
        if (!S.drawingOnly && P.kind !== 'ew') dress(f, l.filter(q => q.k === 'tube'), i ? null : fitOn(S, it, E[0], path[0], P, c), i < laid.length - 1 ? null : fitOn(S, it, E[1], path.at(-1), P, c), { fit: P.fit === 'auto' ? '' : P.fit, A: c.Irf, Um: c.Um });
      });
      for (const q of f.p) prims.push(live && !neutral ? Object.assign(q, { phase: k, yardId: y ? y.id : undefined }) : q);
      // The clamp on a busbar (a plain box on the drawings, and where a bundle or a tube is held)
      [E[0], E[1]].forEach((p, i) => { if (p.t !== 'u') return; const q = path.at(i ? -1 : 0), b = g.box(q[0], q[1], q[2] - 0.09, 0.16, 0.16, 0.18, 'alu'); if (P.kind === 'cond' && n === 1) b.only2d = true; });
    });
    for (const q of g.p) prims.push(q.k === 'box' ? Object.assign(q, { yaw }) : q);
  } else {
    const depth = P.kind === 'earth' ? -0.6 : -0.9, net = drawn.length || P.lay === 'direct' || P.kind === 'earth' ? null : along(S.trenchNet || (S.trenchNet = network(d)), E[0].p, E[1].p);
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
    // Each phase's cables side by side, a set of the three beside the next, together again at the ends
    const m = P.kind === 'cable' ? Math.max(1, P.n) : 1, gap = one ? 2 * P.d / 1000 : tri ? P.p + 2 * P.d / 1000 : 3 * P.p;
    for (const path of F.paths) for (let i = 0; i < m; i++) prims.push({ k: 'tube', pts: roundedRun(beside(path, (i - (m - 1) / 2) * gap), P.kind === 'earth' ? 0.15 : 0.6), r, m: mat, hid: 1 });
  }
  const mid = F.paths[Math.floor(F.paths.length / 2)];
  let run = 0;
  for (let i = 1; i < mid.length; i++) run += dist3(mid[i - 1], mid[i]);
  out.route = [E[0].p, ...C, E[1].p]; out.bends = C; out.paths = F.paths; out.flip = F.flip; out.cross = F.cross; out.posts = posts;
  out.term = { a: E[0].p, b: E[1].p };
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
  return [w.a, w.b].map((e, i) => !f[i] ? 'a loose end' : (bay[i] && !(i && bay[0] === bay[1]) ? bay[i].name + ' ' : '') + endWords(d, f[i].kind === 'bus' ? 'bus:' + e.o : f[i].kind === 'item' && ['hv', 'lv', 'tv'].includes(e.t) ? e.o + '.' + e.t : e.o)).join(' to ');
}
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
export function buildWires(S, d) {
  const alone = e => { const R = e && e.o && S.els[e.o]; return R && isFree(R.bay) ? R.bay : null; }, known = new Set();
  const numbered = e => !!(e && e.o) && (!alone(e) || known.has(alone(e).id)), left = wiresOf(d).slice();
  while (left.length) {
    const it = left.splice(Math.max(0, left.findIndex(w => isLive(kindOf(w)) && (numbered(w.a) || numbered(w.b)))), 1)[0];
    let R = layWire(S, d, it);
    if (isLive(R.P.kind)) for (const e of [it.b, it.a]) {
      const bay = alone(e);
      if (!bay || known.has(bay.id)) continue;
      if (R.flip) { swapPhases(S, bay); R = layWire(S, d, it); }
      known.add(bay.id);
    }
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
function swapPhases(S, bay) {
  for (const e of bay.eq) if (S.els[e.id] && S.els[e.id].term) S.els[e.id].term.reverse();
  // (a primitive is never written to once it is out: the same piece stands in other layouts, keep.js)
  S.prims.forEach((p, i) => { if (p.phase != null && (p.o === bay.id || (S.els[p.o] && S.els[p.o].bay === bay))) S.prims[i] = Object.assign({}, p, { phase: 2 - p.phase }); });
  cache.delete(S);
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
     conn-loose  a live conductor with an end on nothing
     conn-kv     a live conductor between two voltages
     conn-type   a conductor on a point made for another kind (a cable box, an earthwire clamp)
     conn-phase  a conductor whose ends stand in opposite phase order, joined straight
     conn-open   one of a bay's own conductors taken out, and nothing run in its place
     ew-loose    an earthwire with an end on no earthed structure top                             */
const KIND = { cond: 'a conductor', tube: 'a tubular conductor', cable: 'a power cable', ctrl: 'a control cable', ew: 'an earthwire', earth: 'an earth conductor' };
export function linkRules(d, S, add) {
  const joined = new Set(wiresOf(d).flatMap(w => [w.a, w.b]).filter(e => e.o).map(e => e.o + '.' + e.t));
  for (const y of d.yards) for (const b of allBays(y)) for (const [key, v] of Object.entries(b.runs || {})) {
    if (!v.off) continue;
    const ends = key.split('>').filter(t => t !== 'tee' && !t.startsWith('bus:'));
    if (!ends.every(t => findAny(d, t.split('.')[0])) || ends.some(t => joined.has(t))) continue;
    add('warn', 'conn-open', [b.id], b.name + ' is open from ' + runWords(d, key), 'The conductor there was taken out and nothing joins the two. Run one by hand, or put it back in the bay\u2019s conductors.');
  }
  for (const it of wiresOf(d)) {
    const R = S && S.wires && S.wires[it.id], nm = it.desig || 'Conductor';
    if (!R || !R.ends) continue;
    const P = R.P, on = R.ends;
    if (isLive(P.kind)) {
      const loose = on.map((t, i) => t ? null : i ? 'its far end' : 'its start').filter(Boolean);
      if (loose.length) add('warn', 'conn-loose', [it.id], nm + ' is not connected at ' + loose.join(' or '), 'A live conductor ends on a connection point at both ends: equipment, a busbar or a winding. Drag the loose end onto one, or delete it.');
      const kv = on.filter(t => t && t.kv).map(t => t.kv);
      if (kv.length === 2 && Math.abs(kv[0] - kv[1]) > 0.15 * Math.max(kv[0], kv[1])) add('error', 'conn-kv', [it.id], nm + ' joins ' + kv[0] + ' kV to ' + kv[1] + ' kV', 'Two voltages meet only through a transformer. Land both ends on points of one voltage.');
      if (R.flip) add('warn', 'conn-phase', [it.id], nm + ' joins L1 to L3', 'Its two ends stand in opposite phase order, so joined straight across the outer phases change places. Set its phase order to L1 to L1, crossing over, or turn one of the ends.');
    }
    const wrong = on.filter(t => t && t.takes.length && !t.takes.includes(P.kind));
    if (wrong.length && P.kind !== 'ew') add('warn', 'conn-type', [it.id], nm + ' is ' + KIND[P.kind] + ' on ' + wrong[0].label, 'That point takes ' + wrong[0].takes.map(k => KIND[k]).join(' or ') + '. Change what the conductor is, or land it elsewhere.');
    if (P.kind === 'ew' && on.some(t => !t || !t.takes.includes('ew'))) add('warn', 'ew-loose', [it.id], nm + ' does not end on an earthed structure', 'An earthwire is strung between earthed tops (a mast\u2019s tip, a gantry\u2019s peak), so a stroke it takes goes to the grid. Drag its end onto one.');
  }
}
