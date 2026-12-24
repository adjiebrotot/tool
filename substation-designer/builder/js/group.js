/* A selection set on the plan: several things picked together (Shift+click, or a window dragged
   with Shift held) and moved, turned, copied or deleted as one, the way a CAD editor works on its
   selection. What can be in a set: plant and site items (moved where they stand), road, trench, fence and
   connection pieces (their ends move, and the pieces they meet outside the set stretch to follow)
   whole switchyards (with the plant their bays feed) and equipment that stands on its own. Bay
   equipment and bays keep their own moves (along the bay, to another column), so they are not
   taken into a set.

   Every function here works on the design and changes it in place; app.js wraps each in one
   commit, so Undo takes a whole set's move back at once. */

import { DEFS } from './library.js';
import { findAny, feedsItem, besideIds, isFree } from './model.js';
import { midFree, moveFree, placeFree, copyFree } from './standalone.js';
import { isIndoor } from './indoor.js';
import { endsOf, moveNodes, ROUTE_TYPES } from './net.js';
import { gatesOf, hostOf } from './perimeter.js';
import { duplicateItem, removeAny } from './edit.js';

const R2 = v => Math.round(v * 100) / 100;
const isRoute = it => it && DEFS[it.type] && DEFS[it.type].route;

/* What a picked owner stands for in a set: an item's own id, or for a busbar its yard's. Bay
   equipment, a bay and the site stand for nothing. */
export function memberOf(d, id) {
  if (!id || id === 'site') return null;
  const f = findAny(d, id);
  if (!f) return null;
  if (f.kind === 'item') return f.item.id;
  if (f.kind === 'yard' || f.kind === 'bus') return f.yard.id;
  if (f.bay && isFree(f.bay)) return f.bay.id;
  return null;
}

// The plant a yard's bays feed, which moves with it (a switchboard's stays where it stands)
function fedBy(d, y) {
  if (isIndoor(y)) return [];
  return d.items.filter(it => it.yard === y.id && y.bays.some(b => feedsItem(b, it.id)));
}

// Where a member stands: an item's centre, a yard's origin
function at(d, id) {
  const f = findAny(d, id);
  if (!f) return null;
  if (f.kind === 'item') return [f.item.x, f.item.y];
  if (f.kind === 'yard') return [f.yard.x, f.yard.y];
  if (f.kind === 'bay') return midFree(f.yard, f.bay).p;
  return null;
}

/* The members to move for a set: its items and yards, a yard's fed plant with it (once). */
function expand(d, ids) {
  const out = new Set();
  for (const id of ids) {
    const f = findAny(d, id);
    if (!f) continue;
    if (f.kind === 'yard') { out.add(f.yard.id); for (const it of fedBy(d, f.yard)) out.add(it.id); }
    else if (f.kind === 'item') out.add(f.item.id);
    // (what stands on its own goes with its switchyard)
    else if (f.kind === 'bay' && !ids.includes(f.yard.id)) out.add(f.bay.id);
  }
  // (a transformer's earthing stands beside it and goes where it goes)
  for (const id of [...out]) { const it = d.items.find(i => i.id === id); if (it) for (const o of besideIds(d, it)) out.add(o); }
  return [...out];
}

/* Move every member by dx, dy (metres). Road, trench and connection pieces move by their ends, so
   a piece outside the set that met one stretches to follow, as a single piece's drag does. */
export function moveGroup(d, ids, dx, dy) {
  if (!dx && !dy) return;
  const all = expand(d, ids);
  const routes = new Map();   // type -> the end points to carry, once each
  // (a gate goes with the fence it stands on)
  const ride = new Set(gatesOf(d).filter(g => { const h = hostOf(d, g); return h && all.includes(h.s.id); }).map(g => g.id));
  for (const id of all) {
    const f = findAny(d, id);
    if (!f) continue;
    if (f.kind === 'yard') { f.yard.x = R2(f.yard.x + dx); f.yard.y = R2(f.yard.y + dy); continue; }
    if (f.kind === 'bay') { moveFree(d, id, dx, dy); continue; }
    const it = f.item;
    if (isRoute(it)) {
      const list = routes.get(it.type) || [];
      for (const p of endsOf(it)) if (!list.some(q => Math.hypot(q[0] - p[0], q[1] - p[1]) < 0.05)) list.push(p);
      routes.set(it.type, list);
      continue;
    }
    if (ride.has(it.id)) continue;
    it.x = R2(it.x + dx); it.y = R2(it.y + dy);
  }
  for (const [type, pts] of routes) moveNodes(d, type, pts, dx, dy);
}

/* Turn every member a quarter (back: clockwise) about the set's centre: items and yards turn
   where they stand and their positions swing round the centre with them. */
export function turnGroup(d, ids, back = false) {
  const all = expand(d, ids), pts = all.map(id => at(d, id)).filter(Boolean);
  const routes = all.map(id => d.items.find(i => i.id === id)).filter(isRoute);
  for (const it of routes) for (const p of endsOf(it)) pts.push(p);
  if (!pts.length) return;
  const cx = (Math.min(...pts.map(p => p[0])) + Math.max(...pts.map(p => p[0]))) / 2;
  const cy = (Math.min(...pts.map(p => p[1])) + Math.max(...pts.map(p => p[1]))) / 2;
  const s = back ? -1 : 1, q = ([x, y]) => [R2(cx - s * (y - cy)), R2(cy + s * (x - cx))];
  for (const id of all) {
    const f = findAny(d, id);
    if (!f) continue;
    if (f.kind === 'bay') { const m = midFree(f.yard, f.bay); placeFree(d, id, q(m.p), m.deg + s * 90); continue; }
    const o = f.kind === 'yard' ? f.yard : f.item;
    [o.x, o.y] = q([o.x, o.y]);
    o.rot = (((o.rot || 0) + s * 90) % 360 + 360) % 360;
  }
}

/* Copies of the set's items, moved by off (metres east, north) from where they stand; a
   transformer's earthing resistor is copied with it and earths the copy. Gives the copies' ids. A
   switchyard is copied one at a time (a bay at a time), so it is left out. */
export function duplicateGroup(d, ids, off = [6, 0]) {
  const map = {}, made = [];
  for (const id of expand(d, ids)) {
    const g = findAny(d, id);
    if (g && g.kind === 'bay') { const c = copyFree(d, id), a = midFree(g.yard, g.bay); if (c) { placeFree(d, c, [a.p[0] + off[0], a.p[1] + off[1]], a.deg); made.push(c); } continue; }
    const it = d.items.find(i => i.id === id);
    if (!it) continue;
    const c = duplicateItem(d, id);
    if (!c) continue;
    const ci = d.items.find(i => i.id === c);
    ci.x = R2(it.x + off[0]); ci.y = R2(it.y + off[1]);
    map[id] = c; made.push(c);
  }
  for (const [id, c] of Object.entries(map)) {
    const it = d.items.find(i => i.id === id), ci = d.items.find(i => i.id === c);
    for (const k of ['ner', 'et']) if (it[k] && map[it[k]]) ci[k] = map[it[k]];
  }
  return made;
}

// Where a copy of the set can go: beside it, east, west, north or south, clear of the set
export function copyOffsets(d, ids) {
  const pts = expand(d, ids).map(id => at(d, id)).filter(Boolean);
  if (!pts.length) return [[6, 0]];
  const w = Math.max(...pts.map(p => p[0])) - Math.min(...pts.map(p => p[0])) + 14;
  const h = Math.max(...pts.map(p => p[1])) - Math.min(...pts.map(p => p[1])) + 14;
  return [[R2(w), 0], [R2(-w), 0], [0, R2(-h)], [0, R2(h)], [6, 0]];
}

/* Delete every member; gives how many went. */
export function removeGroup(d, ids) {
  let n = 0;
  // (with a transformer goes its earthing)
  const all = new Set(ids);
  for (const id of ids) { const it = d.items.find(i => i.id === id); if (it) for (const o of besideIds(d, it)) all.add(o); }
  for (const id of all) if (removeAny(d, id)) n++;
  return n;
}

/* The words for a set: "3 pieces of plant and a switchyard" */
export function groupWords(d, ids) {
  let items = 0, yards = 0, pieces = 0, free = 0;
  for (const id of ids) {
    const f = findAny(d, id);
    if (!f) continue;
    if (f.kind === 'yard') yards++;
    else if (f.kind === 'bay') free++;
    else if (isRoute(f.item)) pieces++;
    else items++;
  }
  const w = (n, one, many) => n ? (n === 1 ? 'a ' + one : n + ' ' + many) : '';
  const parts = [w(items, 'piece of plant', 'pieces of plant'), w(free, 'stand-alone piece of equipment', 'stand-alone pieces of equipment'), w(pieces, 'road, trench or fence piece', 'road, trench or fence pieces'), w(yards, 'switchyard', 'switchyards')].filter(Boolean);
  return parts.length > 1 ? parts.slice(0, -1).join(', ') + ' and ' + parts[parts.length - 1] : parts[0] || 'nothing';
}

export { ROUTE_TYPES };
