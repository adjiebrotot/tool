/* Equipment that stands on its own, clear of the bays: a surge arrester by a transformer, a voltage
   transformer on a line, a whole feeder on a corner of land no column reaches. A group is a bay of
   kind 'free' kept in yard.free (model.js): its pieces stand along its own axis as a bay's do, and it
   stands where it was put, turned any way, in its switchyard's own axes. What it is connected to is
   run by hand (conductors.js). */
import { newEl, nextId, figs, findAny, isFree, freeAt, setFree, deg360, newYard } from './model.js';
import { DEFS } from './library.js';
import { bayAxis } from './spacing.js';
import { gap } from './generator.js';
import { copyWires } from './conductors.js';
import { gearOf } from './indoor.js';
import { classOf } from './classes.js';

const R2 = v => Math.round(v * 100) / 100, D2R = Math.PI / 180;
const free = (d, id) => { const f = findAny(d, id); return f && f.bay && isFree(f.bay) ? f : null; };

function group(d, y, p, deg, eq, name) {
  let n = 1;
  const taken = new Set((y.free || []).map(b => b.name));
  while (taken.has('Stand-alone ' + n)) n++;
  const b = { id: nextId(d, 'b'), name: name || 'Stand-alone ' + n, kind: 'free', col: 0, side: 1, eq };
  setFree(y, b, p, deg);
  (y.free = y.free || []).push(b);
  return b;
}

// One piece put down at place p of the site, its phases abreast along the busbars unless turned
export function addFree(d, yardId, type, p, o = {}) {
  let y = d.yards.find(v => v.id === yardId);
  if (y && y.indoor && DEFS[type]) y = openGround(d, y);
  if (!y || y.indoor || !DEFS[type] || DEFS[type].kind !== 'bay') return null;
  const el = newEl(d, type, 0, { P: o.P ? JSON.parse(JSON.stringify(o.P)) : {} });
  if (type === 'ds' && y.dsType === 'pg' && !el.P.variant) el.P.variant = 'cb';   // (no busbar over it to reach for)
  group(d, y, p, o.deg == null ? y.rot + 90 : o.deg, [el]);
  return el.id;
}

/* The open ground of a GIS: what stands outdoors between its gas-to-air bushings and the lines has the
   panels' voltage and no busbars. Its switchyard is made the first time something is put there (it
   lies where the hall does, turned as the hall is). null for gear nothing outdoors goes on from. */
export function openGround(d, gis) {
  const Um = gis.Um || classOf(gis.kv).Um, same = y => !y.indoor && Math.abs((y.Um || classOf(y.kv).Um) - Um) < 0.01;
  if (gearOf(gis) !== 'gis' || Um <= 40.5) return null;
  const has = d.yards.find(y => same(y) && !y.buses.length) || d.yards.find(same);
  if (has) return has;
  const y = newYard(d, gis.kv, { scheme: 'sbb', x: gis.x, y: gis.y, rot: gis.rot || 0, name: gis.kv + ' kV line entries' });
  for (const k of ['Um', 'LI', 'SI', 'clr']) if (gis[k] != null) y[k] = JSON.parse(JSON.stringify(gis[k]));
  d.yards.push(y);
  return y;
}

// Another piece in a group: after one of it, at a place along it, or at its end
export function joinFree(d, g, y, type, o = {}) {
  const c = figs(y), el = newEl(d, type, 0, { P: o.P ? JSON.parse(JSON.stringify(o.P)) : {} }), list = g.eq.slice().sort((a, b) => a.x - b.x);
  const a = (o.after && list.find(e => e.id === o.after)) || list[list.length - 1];
  let n = 1;
  while (list.some(e => e.desig === el.desig)) { const m = /^(\D*)(\d*)$/.exec(DEFS[type].desig); if (!m) break; el.desig = m[1] + (+(m[2] || 0) + n++); }
  if (o.rot === 180) el.rot = 180;
  el.x = o.x != null ? R2(o.x) : a ? R2(a.x + gap(c, a, el)) : 0;
  // (what stands past it moves out as far as the new piece asks)
  if (o.x == null && a) { let p = el; for (const e of list.filter(v => v.x > a.x + 0.005)) { const need = p.x + gap(c, p, e); if (e.x >= need - 0.005) break; e.x = R2(need); p = e; } }
  g.eq.push(el);
  return el.id;
}

/* A bay, or one piece out of one, taken out of the columns and left standing where it is. What the bay
   was tied to and fed comes off with it: the conductors run by hand stay on their terminals. */
export function standAlone(d, id, F = null) {
  const f = findAny(d, id);
  if (!f || !f.bay || f.yard.indoor || f.bay.inline || (isFree(f.bay) && (f.kind !== 'el' || f.bay.eq.length < 2))) return null;
  const y = f.yard, A = bayAxis(y, f.bay, F), mine = f.kind === 'el' ? [f.el] : f.bay.eq;
  if (!mine.length) return null;
  const x0 = Math.min(...mine.map(e => e.x)), one = f.kind === 'el', p = A.out(x0, one ? mine[0].dy || 0 : 0);
  const eq = mine.map(e => { const q = Object.assign({}, e, { x: R2(e.x - x0) }); for (const k of ['bus', 'link', 'diag']) delete q[k]; if (one) delete q.dy; return q; });
  if (one) {
    f.bay.eq = f.bay.eq.filter(e => e !== f.el);
    for (const e of f.bay.eq) if (e.link && e.link.from === id) delete e.link;
  } else y.bays = y.bays.filter(b => b !== f.bay);
  const b = group(d, y, p, A.deg, eq, one ? null : f.bay.name);
  for (const k of ['st', 'pin', 'W', 'p']) if (f.bay[k] != null) b[k] = f.bay[k];
  if (f.bay.feeds && f.bay.feeds.by) b.feeds = f.bay.feeds;
  if (!one) { d.items.forEach(it => { if (it.bays) it.bays = it.bays.map(v => v === f.bay.id ? b.id : v); }); if (f.bay.runs) b.runs = f.bay.runs; }
  return one ? id : b.id;
}

// A group moved over, turned about its middle, or put at a place facing a way
export function moveFree(d, id, dx, dy) {
  const f = free(d, id);
  if (!f || (!dx && !dy)) return false;
  const a = freeAt(f.yard, f.bay);
  setFree(f.yard, f.bay, [a.p[0] + dx, a.p[1] + dy], a.deg);
  return true;
}
// Halfway along its pieces, where it is taken hold of and turned
export function midFree(y, b) {
  const a = freeAt(y, b), xs = b.eq.map(e => e.x), m = xs.length ? (Math.min(...xs) + Math.max(...xs)) / 2 : 0, r = a.deg * D2R;
  return { p: [a.p[0] + m * Math.cos(r), a.p[1] + m * Math.sin(r)], m, deg: deg360(a.deg) };
}
export function placeFree(d, id, p, deg) {
  const f = free(d, id);
  if (!f) return false;
  const { m } = midFree(f.yard, f.bay), r = deg * D2R;
  setFree(f.yard, f.bay, [p[0] - m * Math.cos(r), p[1] - m * Math.sin(r)], deg);
  return true;
}
export function turnFree(d, id, by) { const f = free(d, id); if (!f) return false; const a = midFree(f.yard, f.bay); return placeFree(d, id, a.p, a.deg + by); }

// A copy beside it, the conductors inside it with it
export function copyFree(d, id) {
  const f = free(d, id);
  if (!f) return null;
  const map = {}, a = freeAt(f.yard, f.bay), r = (a.deg - 90) * D2R, off = 2.5 * figs(f.yard).p + 2;
  const eq = JSON.parse(JSON.stringify(f.bay.eq)).map(e => { const old = e.id; e.id = nextId(d, 'e'); map[old] = e.id; delete e.pin; return e; });
  const b = group(d, f.yard, [a.p[0] + off * Math.cos(r), a.p[1] + off * Math.sin(r)], a.deg, eq);
  for (const k of ['W', 'p', 'st']) if (f.bay[k] != null) b[k] = f.bay[k];
  if (f.bay.runs) b.runs = Object.fromEntries(Object.entries(f.bay.runs).map(([k, v]) => [k.replace(/\be\d+/g, q => map[q] || q), v]));
  copyWires(d, map);
  return b.id;
}
