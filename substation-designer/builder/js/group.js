/* A selection set on the plan: several things picked together (Shift+click, or a window dragged
   with Shift held) and moved, turned, copied or deleted as one, the way a CAD editor works on its
   selection. What can be in a set: plant and site items (moved where they stand), road, trench and
   connection pieces (their ends move, and the pieces they meet outside the set stretch to follow)
   and whole switchyards (with the plant their bays feed). Bay equipment and bays keep their own
   moves (along the bay, to another column), so they are not taken into a set.

   Every function here works on the design and changes it in place; app.js wraps each in one
   commit, so Undo takes a whole set's move back at once. */

import { DEFS } from './library.js';
import { findAny } from './model.js';
import { isIndoor } from './indoor.js';
import { endsOf, moveNode, ROUTE_TYPES } from './net.js';
import { duplicateItem, removeAny } from './edit.js';

const R2 = v => Math.round(v * 100) / 100;
const isRoute = it => it && DEFS[it.type] && DEFS[it.type].route;

/* What a picked owner stands for in a set: an item's own id, or for a busbar its yard's. Bay
   equipment, a bay, the site and the gate stand for nothing. */
export function memberOf(d, id) {
  if (!id || id === 'site' || id === 'gate') return null;
  const f = findAny(d, id);
  if (!f) return null;
  if (f.kind === 'item') return f.item.id;
  if (f.kind === 'yard' || f.kind === 'bus') return f.yard.id;
  return null;
}

// The plant a yard's bays feed, which moves with it (a switchboard's stays where it stands)
function fedBy(d, y) {
  if (isIndoor(y)) return [];
  return d.items.filter(it => it.yard === y.id && y.bays.some(b => b.feeds && b.feeds.item === it.id));
}

// Where a member stands: an item's centre, a yard's origin
function at(d, id) {
  const f = findAny(d, id);
  if (!f) return null;
  if (f.kind === 'item') return [f.item.x, f.item.y];
  if (f.kind === 'yard') return [f.yard.x, f.yard.y];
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
  }
  return [...out];
}

/* Move every member by dx, dy (metres). Road, trench and connection pieces move by their ends, so
   a piece outside the set that met one stretches to follow, as a single piece's drag does. */
export function moveGroup(d, ids, dx, dy) {
  if (!dx && !dy) return;
  const all = expand(d, ids);
  const routes = new Map();   // type -> the end points to carry, once each
  for (const id of all) {
    const f = findAny(d, id);
    if (!f) continue;
    if (f.kind === 'yard') { f.yard.x = R2(f.yard.x + dx); f.yard.y = R2(f.yard.y + dy); continue; }
    const it = f.item;
    if (isRoute(it)) {
      const list = routes.get(it.type) || [];
      for (const p of endsOf(it)) if (!list.some(q => Math.hypot(q[0] - p[0], q[1] - p[1]) < 0.05)) list.push(p);
      routes.set(it.type, list);
      continue;
    }
    it.x = R2(it.x + dx); it.y = R2(it.y + dy);
  }
  for (const [type, pts] of routes) for (const p of pts) moveNode(d, type, p, [R2(p[0] + dx), R2(p[1] + dy)]);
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
    const o = f.kind === 'yard' ? f.yard : f.item;
    [o.x, o.y] = q([o.x, o.y]);
    o.rot = (((o.rot || 0) + s * 90) % 360 + 360) % 360;
  }
}

/* Copies of the set's items beside them (6 m east, as a single copy goes); gives their ids. A
   switchyard is copied one at a time (a bay at a time), so it is left out. */
export function duplicateGroup(d, ids) {
  const made = [];
  for (const id of ids) {
    const it = d.items.find(i => i.id === id);
    if (!it) continue;
    const c = duplicateItem(d, id);
    if (c) made.push(c);
  }
  return made;
}

/* Delete every member; gives how many went. */
export function removeGroup(d, ids) {
  let n = 0;
  for (const id of ids) if (removeAny(d, id)) n++;
  return n;
}

/* The words for a set: "3 pieces of plant and a switchyard" */
export function groupWords(d, ids) {
  let items = 0, yards = 0, pieces = 0;
  for (const id of ids) {
    const f = findAny(d, id);
    if (!f) continue;
    if (f.kind === 'yard') yards++;
    else if (isRoute(f.item)) pieces++;
    else items++;
  }
  const w = (n, one, many) => n ? (n === 1 ? 'a ' + one : n + ' ' + many) : '';
  const parts = [w(items, 'piece of plant', 'pieces of plant'), w(pieces, 'road, trench or connection piece', 'road, trench or connection pieces'), w(yards, 'switchyard', 'switchyards')].filter(Boolean);
  return parts.length > 1 ? parts.slice(0, -1).join(', ') + ' and ' + parts[parts.length - 1] : parts[0] || 'nothing';
}

export { ROUTE_TYPES };
