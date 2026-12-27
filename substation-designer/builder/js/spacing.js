/* What keeps a bay's arrangement: how its pieces stand to its busbars, to each other and to the
   plant at its end, as the Quick Builder sets them (generator.js run, busClear, gap, endRun,
   sectionRun, diameterEq). Adding a piece (edit.js), Arrange (arrange.js) and the refit after a
   change made midway (refit.js) all space a bay by the same rules here.

   Along a bay, from its busbars out:
     a bus disconnector stands on the diagonal under its busbar, its middle pole half a pole past
     the busbar's centre line, toward the circuit (dsHalf; a pantograph right under it);
     the first piece past it stands clear of its poles and of the busbar's steel (busClear);
     each next piece a working clearance on (gap);
     plant at the end of the bay: on its column, turned to it, its near side 2.5 m on. */

import { DEFS, resolveParams } from './library.js';
import { figs, isEnd, isFree, ground, bayDeg, freeAt, isDiam, isPast, diamBay, breakersOf } from './model.js';
import { safety } from './classes.js';
import { isIndoor } from './indoor.js';
import { itemFoot } from './rules.js';
import { layoutItem } from './layout.js';
import { gap, dsHalf, busClear, endGap, lenOf, sectionRun, diameterGeom } from './generator.js';
import { isTx, twoEnded, outlineOf } from './windings.js';
import { HYB, busBehind } from './hybrid.js';

const R2 = v => Math.round(v * 100) / 100;
const D2R = Math.PI / 180;
const isBrk = t => t === 'cb' || t === 'cbdt';
export const lastX = bay => bay.eq.reduce((m, e) => Math.max(m, e.x), 0);
// The breaker most of a yard's bays use (edit.js yardBreaker has it for the app)
export function breakerOf(y) {
  let live = 0, dead = 0;
  for (const b of y.bays) for (const e of b.eq) { if (e.type === 'cb') live++; else if (e.type === 'cbdt') dead++; }
  return dead > live ? 'cbdt' : live > dead ? 'cb' : y.cbType === 'cbdt' ? 'cbdt' : 'cb';
}

/* A bay across its busbars, read as the builder lays one out:
     ties    pieces tied to a busbar, each with where that busbar is along the bay (at) and which
             way the circuit runs from it (dir, as layout.js feederDir has it)
     head    the last tie the circuit runs out from; front, that busbar's line
     tail    the tie the circuit runs into (a coupler's or a diameter's far busbar), or null
     run     the pieces in the run from head on; past, those past the tail; back, those behind the
             first busbar (a diameter's circuit past bus 1) */
export function readBay(y, bay, eq = bay.eq) {
  const at = e => { const u = e.bus && y.buses.find(b => b.id === e.bus); return u ? bay.side * u.s : null; };
  const free = eq.filter(e => at(e) == null && DEFS[e.type]), ser = free.filter(e => DEFS[e.type].role === 'series'), pool = ser.length ? ser : free;
  const mean = pool.length ? pool.reduce((s, e) => s + e.x, 0) / pool.length : null;
  const ties = eq.filter(e => at(e) != null && !e.link).map(e => { const b = at(e); return { e, at: b, dir: mean != null && Math.abs(mean - b) > 0.3 ? Math.sign(mean - b) : e.x >= b ? 1 : -1 }; }).sort((a, b) => a.e.x - b.e.x);
  const heads = ties.filter(t => t.dir > 0), tails = ties.filter(t => t.dir < 0);
  const head = heads[heads.length - 1] || null, front = head ? Math.max(0, ...heads.map(t => t.at)) : 0;
  const first = heads.length ? Math.min(...heads.map(t => t.at)) : null;
  const tail = head ? tails.filter(t => t.at > front).sort((a, b) => a.at - b.at)[0] || null : null;
  const main = free.slice().sort((a, b) => a.x - b.x);
  const back = first == null ? [] : main.filter(e => e.x < Math.min(0, first) - 0.01).reverse();
  const past = tail ? main.filter(e => e.x > tail.at + 0.01) : [];
  return { at, ties, spans: eq.filter(e => at(e) != null && e.link), head, front, tail, run: main.filter(e => !back.includes(e) && !past.includes(e)), past, back };
}
const len = (c, e) => lenOf(c, e.type, e.P);
// How far past its busbar's line a piece tied to it stands: a hybrid module's terminals are right under the busbar
const under = (c, e) => { const f = DEFS[e.type] && DEFS[e.type].tieHalf; return e.type === 'ds' ? dsHalf(c, e.P) : f ? f(resolveParams(DEFS[e.type], e.P || {}, c), c) : 0; };
// The least place of the first piece past a bus disconnector: off its poles and the busbar's steel
function firstAt(c, B, e) {
  if (!B.head) return null;
  if (B.head.e.type === 'hyb') return Math.max(B.head.at + under(c, B.head.e) + gap(c, B.head.e, e), B.front + busClear(c, len(c, e), { variant: 'pg' }));
  return B.head.e.type === 'ds' ? B.front + busClear(c, len(c, e), B.head.e.P) : B.head.at + gap(c, B.head.e, e);
}
// (between a diameter's breakers its circuits tee off: 1.5 m more past the piece the span leaves)
const tee = (eq, e) => eq.some(q => q.link && !q.bus && q.link.from === e.id) ? 1.5 : 0;

/* Where the builder would stand each piece of a bay (Map piece -> x), in the order they stand now.
   Pieces with nothing to stand by keep their own x. */
export function standard(y, bay, eq = bay.eq) {
  const out = new Map(), c = figs(y);
  if (isEnd(bay)) {
    const sf = safety(y), u = y.buses.find(v => v.id === bay.bus) || y.buses[0];
    let x = 0, prev = null;
    for (const e of endOrder(eq)) { x = prev ? x + gap(c, prev, e) : len(c, e) / 2 + endGap(c, sf, (u && u.type) || y.busType || 'strung'); out.set(e, x); prev = e; }
    return out;
  }
  const B = readBay(y, bay, eq);
  for (const t of B.ties) out.set(t.e, t.at + t.dir * under(c, t.e));
  for (const e of B.spans) out.set(e, B.at(e) + (c.busType === 'stacked' && e.type === 'ds' ? dsHalf(c, e.P) : 0));
  let x = 0;
  B.run.forEach((e, i) => { x = i ? x + gap(c, B.run[i - 1], e) + (isDiam(y) || isPast(y) ? tee(eq, B.run[i - 1]) : 0) : firstAt(c, B, e) ?? 0; out.set(e, x); });
  return out;
}
const endOrder = eq => eq.filter(e => !e.link).sort((a, b) => (a.bus ? 0 : 1) - (b.bus ? 0 : 1) || a.x - b.x);

/* A bay whose figures or pieces changed, its pieces moved as the builder's own would be: each keeps
   what the reader gave it over the builder's place (a piece set 1 m further out stays 1 m further
   out). y0, bay0: the yard and the bay before; a piece put in since is left where it was put. Gives
   whether a piece moved. */
export function respread(y0, bay0, y, bay) {
  if (isIndoor(y) || !bay.eq.length) return false;
  const had = new Map(bay0.eq.map(e => [e.id, e])), now = bay.eq.filter(e => had.has(e.id) && (had.get(e.id).bus || '') === (e.bus || '') && !had.get(e.id).link === !e.link);
  if (!now.length) return false;
  if (bay.inline) return respanSection(y0, bay0, y, bay, now, had);
  // (the pieces as they were, standing in the order they stand in now; a line end changed between
  // a gantry and sealing ends keeps its place)
  const lineEnd = t => t === 'gantry' || t === 'cse';
  const was = now.map(e => { const q = had.get(e.id); return lineEnd(q.type) && lineEnd(e.type) ? Object.assign({}, e) : Object.assign({}, q, { x: e.x }); });
  const s0 = standard(y0, bay, was), s1 = standard(y, bay, now);
  let moved = false;
  const set = (e, x) => { x = R2(x); if (Math.abs(e.x - x) > 0.004) { e.x = x; moved = true; } };
  const outer = !isEnd(bay) && diamBay(y, bay) ? outerOf(y0, bay, was, y, now) : null;
  now.forEach((e, i) => {
    if (outer && outer.has(e)) { set(e, outer.get(e)); return; }
    const a = s0.get(was[i]), b = s1.get(e);
    if (a == null || b == null || Math.abs(a - b) < 0.004) return;
    set(e, Math.abs(e.x - a) < 0.011 ? b : e.x + b - a);
  });
  return moved;
}
// A diameter's two circuits stand past its busbars by the busbars' steel, a pitch apart (diameterEq)
function outerOf(y0, bay, was, y, now) {
  const G = v => diameterGeom(figs(v), safety(v), { dsType: v.dsType || 'cb', cbType: breakerOf(v), nb: breakersOf(v), scheme: v.scheme }), g0 = G(y0), g1 = G(y);
  const B0 = readBay(y0, bay, was), B1 = readBay(y, bay, now), out = new Map();
  const go = (e0, a0, a1, sg) => { const k = (sg * (e0.x - a0) - g0.out1) / g0.sh; return a1 + sg * (g1.out1 + k * g1.sh); };
  was.forEach((e0, i) => {
    if (B0.back.includes(e0)) out.set(now[i], go(e0, 0, 0, -1));
    else if (B0.tail && B1.tail && B0.past.includes(e0)) out.set(now[i], go(e0, B0.tail.at, B1.tail.at, 1));
  });
  return out;
}
/* A bus section: its disconnectors stand in from its two ends, the breaker midway. It takes the
   columns the builder's would (bay.span; the caller moves the bays past it along), or, given a length
   of its own (bay.W), keeps its columns and that length. */
export function sectionOf(y, bay) {
  const SR = sectionRun(figs(y), safety(y), y.dsType || 'cb', y.busType, (bay.eq.find(e => isBrk(e.type)) || { type: breakerOf(y) }).type, true);
  return { SR, W: figs(y).W, in1: SR.list[0].x, variant: SR.list[0].P.variant || null };
}
function respanSection(y0, bay0, y, bay, now, had) {
  const a = sectionOf(y0, bay0), b = sectionOf(y, bay), n0 = bay0.span || 1, c = figs(y);
  const ds = now.filter(e => e.type === 'ds' || (e.type === 'hyb' && e.bus)).sort((p, q) => p.x - q.x), first = ds[0], end = ds.length > 1 ? ds[ds.length - 1] : null;
  // (a blade that would swing within N of the next phase opens upward: the builder's own choice of
  // type follows the figures, one the reader picked stays)
  for (const e of ds) if (e.type === 'ds' && ((e.P && e.P.variant) || null) === a.variant && a.variant !== b.variant) { e.P = Object.assign({}, e.P); if (b.variant) e.P.variant = b.variant; else delete e.P.variant; }
  const mid = bay.eq.filter(e => e !== first && e !== end).sort((p, q) => p.x - q.x);
  const seq = [first, ...mid, end].filter(Boolean);
  // (a longer one at an end stands as much further in)
  const std = v => lenOf(figs(v), 'ds', { variant: v.dsType || 'cb' }), more = (v, e) => e ? Math.max(0, lenOf(figs(v), e.type, e.P) - std(v)) / 2 : 0;
  const in0 = e => a.in1 + (e ? more(y0, had.get(e.id)) : 0), in1 = e => b.in1 + more(y, e);
  let need = in1(first) + in1(end);
  for (let i = 1; i < seq.length; i++) need += gap(c, seq[i - 1], seq[i]);
  let span = n0 === a.SR.span ? b.SR.span : Math.max(n0, b.SR.span);
  span = bay.W > 0 ? n0 : Math.max(span, Math.ceil(need / b.W - 1e-6));
  const L0 = bay0.W > 0 ? bay0.W : n0 * a.W, L1 = bay.W > 0 ? bay.W : span * b.W;
  // (nothing of it changed: it stands as it stood)
  const same = span === n0 && Math.abs(L0 - L1) < 1e-9 && Math.abs(a.in1 - b.in1) < 1e-9 && bay.eq.length === bay0.eq.length && bay.eq.every(e => had.has(e.id) && Math.abs(len(c, e) - lenOf(figs(y0), had.get(e.id).type, had.get(e.id).P)) < 0.005);
  if (same) return false;
  let moved = false;
  const set = (e, x) => { x = R2(x); if (Math.abs(e.x - x) > 0.004) { e.x = x; moved = true; } };
  if (first) set(first, first.x + in1(first) - in0(first));
  if (end) set(end, L1 - (L0 - end.x) - (in1(end) - in0(end)));
  const brk = mid.find(e => isBrk(e.type));
  if (mid.length === 1 || !first || !end) for (const e of mid) set(e, e.x + (L1 - L0) / 2);
  else {
    // The pieces between them a working clearance apart, the room left over shared either side
    let w = 0; for (let i = 1; i < seq.length; i++) w += gap(c, seq[i - 1], seq[i]);
    let x = first.x + Math.max(0, (end.x - first.x - w) / 2);
    const tight = brk && bay.eq.every(e => had.has(e.id));
    if (tight) for (const e of mid) set(e, e.x + (L1 - L0) / 2);
    else for (let i = 1; i < seq.length - 1; i++) { x += gap(c, seq[i - 1], seq[i]); set(seq[i], x); }
  }
  if (span !== n0) { bay.span = span; moved = true; }
  return moved;
}

/* A bay put on the other side of its busbars, its pieces still the same way out from them: each bus
   disconnector under its busbar, the run past the one furthest out. A coupler between two busbars
   stays between them, read from its other end. */
export function flipSide(y, bay, side) {
  if (bay.side === side) return;
  if (isIndoor(y) || bay.inline || isEnd(bay)) { bay.side = side; return; }
  const B = readBay(y, bay);
  if (B.tail || (!B.head && B.ties.length)) {
    for (const e of bay.eq) { e.x = R2(-e.x); e.rot = e.rot === 180 ? 0 : 180; }
    bay.side = side;
    return;
  }
  // (a hybrid module with a bushing to each of two busbars: the one behind it is the one it now stands
  // under, and each keeps the switch that was closed on it)
  const far = new Map(B.ties.map(t => [t, busBehind(t.e, bay, y)])), to = t => far.get(t) ? side * far.get(t).s : (side / bay.side) * t.at;
  const step = Math.max(0, ...B.ties.map(to)) - Math.max(0, ...B.ties.map(t => t.at));
  for (const t of B.ties) {
    t.e.x = R2(t.e.x - t.at + to(t));
    if (far.get(t)) { t.e.bus = far.get(t).id; t.e.P = Object.assign({}, t.e.P, { swA: (t.e.P && t.e.P.swC) || HYB.swC, swC: (t.e.P && t.e.P.swA) || HYB.swA }); }
  }
  for (const e of B.spans) e.x = R2(e.x - B.at(e) + (side / bay.side) * B.at(e));
  for (const e of [...B.run, ...B.past]) e.x = R2(e.x + step);
  bay.side = side;
}

/* How far each piece stands over the least clearance from the one before it (Map id -> { prev,
   over }): negative, closer than the clearance. */
export function slacks(y, bay) {
  const out = new Map();
  if (isIndoor(y) || bay.inline || !bay.eq.length) return out;
  const c = figs(y);
  const chain = (list, sg, at0) => list.forEach((e, i) => {
    const need = i ? list[i - 1].x + sg * gap(c, list[i - 1], e) : at0(e);
    out.set(e.id, { prev: i ? list[i - 1].id : '', over: need == null ? Infinity : sg * (e.x - need), need });
  });
  if (isEnd(bay)) { const st = standard(y, bay); chain(endOrder(bay.eq), 1, e => st.get(e)); return out; }
  const B = readBay(y, bay);
  chain(B.run, 1, e => firstAt(c, B, e));
  // (a diameter's circuits past its busbars: the first piece of each clear of the busbar)
  const G = isDiam(y) && (B.past.length || B.back.length) ? diameterGeom(c, safety(y), { dsType: y.dsType || 'cb', cbType: breakerOf(y), nb: breakersOf(y), scheme: y.scheme }) : null;
  const off = e => G.out1 + Math.max(0, len(c, e) - lenOf(c, 'sa', {})) / 2;
  chain(B.past, 1, e => G ? B.tail.at + off(e) : null);
  chain(B.back, -1, e => G ? (B.ties.length ? Math.min(...B.ties.map(t => t.at)) : 0) - off(e) : null);
  return out;
}
/* Push the pieces of a bay out where one stands closer to the one before it than the working
   clearance, each only as far as it must go. was: the slacks before the change (slacks): a pair the
   reader had set closer stays as close. held: pieces left where they are. Gives whether one moved. */
export function pushOut(y, bay, was = null, held = null) {
  let moved = false;
  for (let guard = 0; guard < 60; guard++) {
    let did = false;
    for (const [id, s] of slacks(y, bay)) {
      if (s.need == null || (held && held.has(id))) continue;
      const w = was && was.get(id), keep = w && w.prev === s.prev ? Math.min(0, w.over) : 0;
      if (s.over >= keep - 0.011) continue;
      const e = bay.eq.find(q => q.id === id), sg = s.over < 0 && e.x < 0 && readBay(y, bay).back.includes(e) ? -1 : 1;
      e.x = R2(s.need + sg * keep); moved = did = true;
      break;
    }
    if (!did) break;
  }
  return moved;
}
/* How far a coupler's or a diameter's run overruns the busbar it runs into (metres, negative: room
   to spare), its last piece clear of that busbar's disconnector and steel; null where none does. */
export function overrun(y, bay) {
  if (isIndoor(y) || bay.inline || isEnd(bay)) return null;
  const B = readBay(y, bay);
  if (!B.tail || !B.run.length) return null;
  const c = figs(y), e = B.run[B.run.length - 1];
  return { over: e.x + len(c, e) / 2 + busClear(c, 0, B.tail.e.P) - B.tail.at, bus: B.tail.e.bus };
}

/* ---- Where a bay stands on the plan, and plant at its end ----------------------------------- */
// A bay's own frame: x out along it from its yard's axis (a bay at a busbar's end: from that end,
// F the frame it was laid out with), y across it. to: site to bay; out: bay to site.
export function bayAxis(y, bay, F = null) {
  let o, deg;
  if (F) { o = [F.origin[0], F.origin[1]]; deg = F.yaw / D2R; } else if (isFree(bay)) { const f = freeAt(y, bay); o = f.p; deg = f.deg; } else {
    const G = ground(y);
    o = G.at(G.gr.mid(bay.col), 0, G.legOf(bay.col)); deg = bayDeg(y, bay, G);
  }
  const c = Math.cos(deg * D2R), s = Math.sin(deg * D2R);
  return { deg, o, to: (x, z) => [(x - o[0]) * c + (z - o[1]) * s, -(x - o[0]) * s + (z - o[1]) * c], out: (x, v) => [o[0] + x * c - v * s, o[1] + x * s + v * c] };
}
/* The room plant takes at the end of a bay, turned `turn` degrees from the way the bay runs (180:
   facing it): half its width across the bay (hu), from its centre to its near side (near) and to
   its far one (far). A transformer by its bund and walls, as the builder spaces them; other plant
   by its own outline. */
export function plantRoom(d, y, it, turn = 180) {
  if (isTx(it.type) || twoEnded(it.type)) {
    const iy = (it.yard && d.yards.find(v => v.id === it.yard)) || y;
    const P = resolveParams(DEFS[it.type], it.P || {}, figs(iy)), G = outlineOf(it.type, P);
    const c = Math.abs(Math.cos(turn * D2R)), s = Math.abs(Math.sin(turn * D2R)), bx = G.bx + 0.25, by = G.by + 0.25;
    return { hu: by * c + bx * s, near: bx * c + by * s, far: bx * c + by * s };
  }
  let hu = 1.5, near = 1.5, far = 1.5;
  try {
    const R = layoutItem(d, Object.assign({}, it, { x: 0, y: 0, rot: turn })).items[it.id];
    if (R) { const pts = itemFoot(R); hu = Math.max(0.5, ...pts.map(p => Math.abs(p[1]))); near = Math.max(0.5, ...pts.map(p => -p[0])); far = Math.max(0.5, ...pts.map(p => p[0])); }
  } catch (e) { /* a plain allowance */ }
  return { hu, near, far };
}
