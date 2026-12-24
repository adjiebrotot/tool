/* What must not move, and what happens to the neighbours of a change.

   pin: true on an item (a road included), a piece of equipment, a busbar, a bay or a switchyard
   keeps it where it stands: no change of the design moves, turns or deletes it until the pin is
   taken off (app.js commit asks pinBreaks). A pinned bay keeps its equipment, a pinned switchyard
   its busbars and its bays.

   Plant marked as existing (status.js) stands on the ground already, so the tool never moves it on
   its own as it moves the neighbours of a change (refit.js) or arranges the plan (arrange.js): only
   the designer does.

   d.nb: what the neighbours of a change do, 'always' (they move to keep their clearances), 'ask' or
   'never'. */

import { statusMap } from './status.js';
import { figs, bayFigs, colGrid, isEnd, allBays, ground, freeAt, setFree } from './model.js';
import { endsOf } from './net.js';

const R2 = v => Math.round(v * 100) / 100;
export const NEIGHBOURS = { always: 'Always move', ask: 'Ask first', never: 'Never move' };

// Every thing of the design with the switchyard and the bay it belongs to
function* things(d) {
  for (const y of d.yards) {
    yield { id: y.id, kind: 'yard', o: y, yard: y };
    for (const u of y.buses) yield { id: u.id, kind: 'bus', o: u, yard: y };
    for (const b of allBays(y)) { yield { id: b.id, kind: 'bay', o: b, yard: y, bay: b }; for (const e of b.eq) yield { id: e.id, kind: 'el', o: e, yard: y, bay: b }; }
  }
  for (const it of d.items) yield { id: it.id, kind: ['road', 'trench', 'fence'].includes(it.type) ? 'route' : 'item', o: it };
  for (const w of d.wires || []) yield { id: w.id, kind: 'wire', o: w };
}
// The pin a thing is held by: its own, or its bay's or switchyard's
export function pinOf(d, id) {
  for (const t of things(d)) if (t.id === id) return t.o.pin ? 'own' : t.bay && t.bay !== t.o && t.bay.pin ? 'bay' : t.yard && t.yard !== t.o && t.yard.pin ? 'yard' : '';
  return '';
}
export function pinnedIds(d) {
  const s = new Set();
  for (const t of things(d)) if (t.o.pin || (t.yard && t.yard.pin) || (t.bay && t.bay.pin)) s.add(t.id);
  return s;
}
// What the tool itself never moves: the pinned and what stands there already
export function heldIds(d) {
  const s = pinnedIds(d);
  for (const [id, st] of statusMap(d)) if (st === 'ex' || st === 'rm') s.add(id);
  return s;
}

/* Where the held things stand, to put them back after something moved them: an item with its size,
   a piece of equipment along its bay, a bay in its column, a busbar, and the switchyard any of them
   belongs to. */
export function holdFast(d, ids) {
  const at = new Map(), keep = (id, f) => { if (!at.has(id)) at.set(id, f); };
  if (!ids.size) return () => {};
  const J = v => v === undefined ? undefined : JSON.parse(JSON.stringify(v));
  const pick = (o, ks) => { const v = {}; for (const k of ks) v[k] = J(o[k]); return v; };
  for (const t of things(d)) {
    if (!ids.has(t.id)) continue;
    keep(t.id, pick(t.o, t.kind === 'item' || t.kind === 'route' ? ['x', 'y', 'rot', 'P'] : t.kind === 'wire' ? ['x', 'y', 'a', 'b', 'pts'] : t.kind === 'el' ? ['x', 'rot', 'P', 'diag'] : t.kind === 'bay' ? ['col', 'side', 'end', 'span'] : t.kind === 'bus' ? ['s', 'z'] : ['x', 'y', 'rot', 'fig']));
    if (t.kind !== 'yard' && t.yard) keep(t.yard.id, pick(t.yard, ['x', 'y', 'rot', 'fig']));
    if (t.kind === 'el') keep(t.bay.id, pick(t.bay, ['col', 'side', 'end', 'span']));
  }
  return e => {
    let n = 0;
    for (const t of things(e)) {
      const v = at.get(t.id);
      if (v) for (const [k, w] of Object.entries(v)) if (JSON.stringify(t.o[k]) !== JSON.stringify(w)) { if (w === undefined) delete t.o[k]; else t.o[k] = J(w); n++; }
    }
    return n;
  };
}

/* A pinned or an existing bay is as wide as it is built. As its switchyard's figures change, it keeps
   the width and the phase spacing it had, as its own; as columns before it get wider or go in, the
   switchyard's origin goes back by as much, so the bay stays where it stands and the others move
   about it. (A switchyard that exists as a whole takes the figures given to it: they are what stands
   there.) */
export function keepBays(was, d) {
  const st = statusMap(d);
  for (const y of d.yards) {
    const y0 = was.yards.find(v => v.id === y.id);
    if (!y0 || y.indoor || y0.indoor) continue;
    const plain = y.bays.filter(b => !b.inline && !isEnd(b)), stood = b => st.get(b.id) === 'ex' || st.get(b.id) === 'rm', all = plain.every(stood);
    const keep = plain.filter(b => (b.pin || (stood(b) && !all)) && y0.bays.some(o => o.id === b.id && !o.inline && !isEnd(o)));
    if (!keep.length) continue;
    const G0 = colGrid(y0), c0 = figs(y0), c1 = figs(y);
    for (const b of keep) {
      const o = y0.bays.find(v => v.id === b.id), f0 = bayFigs(y0, o, c0), f1 = bayFigs(y, b, c1);
      for (const k of ['W', 'p']) if (Math.abs(f0[k] - f1[k]) > 1e-6 && o[k] === b[k]) b[k] = f0[k];
    }
    if (y.pin || R2(y.x - y0.x) || R2(y.y - y0.y) || y.rot !== y0.rot) continue;   // (the edit gave the yard its place)
    // (columns put in before it, not the bay itself taken to another place)
    const b = keep[0], o = y0.bays.find(v => v.id === b.id), left = (v, q) => v.bays.filter(w => w.col < q.col && y.bays.some(z => z.id === w.id) && y0.bays.some(z => z.id === w.id)).map(w => w.id).sort().join();
    if (o.col !== b.col && (left(y0, o) !== left(y, b) || y.bays.every(w => w === b || y0.bays.some(z => z.id === w.id && z.col === w.col)))) continue;
    // (where the bay's centre line meets the busbars, before and after)
    const apart = (y.free || []).map(v => [v, freeAt(y, v)]);
    const g0 = ground(y0, G0), g1 = ground(y), p = g0.at(G0.mid(o.col), 0, g0.legOf(o.col)), q = g1.at(g1.gr.mid(b.col), 0, g1.legOf(b.col));
    if (Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-6) { y.x = R2(y.x + p[0] - q[0]); y.y = R2(y.y + p[1] - q[1]); }
    // (what stands on its own stays where it is)
    for (const [v, a] of apart) setFree(y, v, a.p, a.deg);
  }
}

/* The pinned things a change moved or took away: [{ id, name, by }] (by: metres, or null where it
   is gone or turned). was, S0: the design before and its scene; d, S: after. Places are measured on
   the designer's grid, so land that grew to the west or the south moves nothing. */
export function pinBreaks(was, S0, d, S) {
  const out = [], ids = pinnedIds(was);
  if (!ids.size) return out;
  const now = new Map([...things(d)].map(t => [t.id, t])), g0 = [was.site.e0 || 0, was.site.n0 || 0], g1 = [d.site.e0 || 0, d.site.n0 || 0];
  const seat = (w, sc, t, g) => {
    const f = p => [p[0] + g[0], p[1] + g[1]];
    if (t.kind === 'route') return endsOf(t.o).flatMap(f);
    if (t.kind === 'wire') return (t.o.pts || []).concat([t.o.a, t.o.b].map(e => e.at).filter(Boolean)).flatMap(p => f([t.o.x + p[0], t.o.y + p[1]]));
    if (t.kind === 'item') return [...f([t.o.x, t.o.y]), 0.05 * ((((t.o.rot || 0) % 360) + 360) % 360)];
    if (t.kind === 'yard') return [...f([t.o.x, t.o.y]), 0.05 * ((((t.o.rot || 0) % 360) + 360) % 360)];
    if (t.kind === 'bus') return [t.o.s, t.o.z || 0];
    const B = sc.bays.find(b => b.id === t.bay.id);
    if (!B) return null;
    return f(B.F.toWorld([t.kind === 'el' ? t.o.x : 0, 0, 0]));
  };
  for (const t of things(was)) {
    if (!ids.has(t.id)) continue;
    const n = now.get(t.id);
    if (n && !(n.o.pin || (n.yard && n.yard.pin) || (n.bay && n.bay.pin))) continue;   // (the change took the pin off)
    const own = t.o.pin ? t : t.bay && t.bay.pin ? { id: t.bay.id, kind: 'bay' } : { id: t.yard.id, kind: 'yard' };
    if (!n) { out.push({ id: own.id, by: null }); continue; }
    const a = seat(was, S0, t, g0), b = seat(d, S, n, g1);
    if (!a || !b) continue;
    const by = Math.hypot(...a.map((v, i) => v - b[i]));
    if (by > 0.011) out.push({ id: own.id, by: R2(by) });
  }
  return out.filter((v, i) => out.findIndex(w => w.id === v.id) === i);
}
