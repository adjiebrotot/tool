/* Handles on a selected piece of plant: what a reader can size or turn by dragging it in the
   drawing, worked out the same way for the plan, an elevation and the 3D view.

   A component offers handles only for what is plainly a size of its own (its def's `grips`):
     x, y   the parameter that is its length along its own x, and its width along its own y
     z      { k, base }: the parameter that is its height, standing on base(P) metres
     rot    it may be turned about the vertical
   so a control building has all four, a lightning mast only its height, a transformer only its
   turn (its outline is the tank, radiators, conservator and bund, sized from its rating), and
   switchgear in a bay none: its heights come from its support and its insulators.

   Where a handle shows: on the plan the box of x and y (or, turn only, the outline it takes up)
   with a handle on each edge and corner it can stretch and one to turn it by; in an elevation
   the height only; in 3D all of them. A drag keeps the opposite edge where it was (Alt: the
   middle), steps by the parameter's own step, and turns by 15° (Alt: 1°). */

import { DEFS } from './library.js';
import { isPoly, fenceOf, gateEdgeOf, GATE_SIDES, compass } from './plot.js';

export const ROT_STEP = 15;
const r2 = v => Math.round(v * 100) / 100;

// The grips a placed item offers, or null
export function gripsOf(it) {
  const defn = it && DEFS[it.type];
  return defn && defn.kind === 'item' && !defn.route && defn.grips ? defn.grips : null;
}
const paramOf = (defn, k) => defn.params.find(p => p.k === k);

// The extent of a component's own primitives in its own frame (metres), for an outline
export function localExtent(prims) {
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, z1 = 0;
  const at = (x, y, r = 0) => { x0 = Math.min(x0, x - r); x1 = Math.max(x1, x + r); y0 = Math.min(y0, y - r); y1 = Math.max(y1, y + r); };
  for (const q of prims || []) {
    if (q.m === 'cu' || q.m === 'brass') continue;   // earth risers and their lugs, outside the outline
    if (q.k === 'box') {
      const c = Math.cos(q.yaw || 0), s = Math.sin(q.yaw || 0), hx = q.s[0] / 2, hy = q.s[1] / 2;
      for (const [u, v] of [[hx, hy], [-hx, hy], [hx, -hy], [-hx, -hy]]) at(q.c[0] + u * c - v * s, q.c[1] + u * s + v * c);
      z1 = Math.max(z1, q.c[2] + q.s[2] / 2);
    } else if (q.k === 'cyl' || q.k === 'ins') {
      const a = q.a || [0, 0, 1], L = q.len || 0, r = Math.max(q.r || 0, q.r2 || 0);
      at(q.p[0], q.p[1], r); at(q.p[0] + a[0] * L, q.p[1] + a[1] * L, r);
      z1 = Math.max(z1, q.p[2], q.p[2] + a[2] * L);
    } else if (q.k === 'tube') {
      for (const p of q.pts) { at(p[0], p[1], q.r || 0); z1 = Math.max(z1, p[2]); }
    } else if (q.k === 'slab') {
      for (const p of q.pg) at(p[0], p[1]);
      z1 = Math.max(z1, q.z0 + q.h);
    } else if (q.k === 'lat') {
      at(q.p[0], q.p[1], (q.w || 0) / 2); at(q.q[0], q.q[1], (q.w || 0) / 2);
      z1 = Math.max(z1, q.p[2], q.q[2]);
    } else if ((q.k === 'ring' || q.k === 'sph') && q.c) {
      at(q.c[0], q.c[1], (q.R || 0) + (q.r || 0)); z1 = Math.max(z1, q.c[2] + (q.r || 0));
    }
  }
  if (!isFinite(x0)) return { x0: -0.5, x1: 0.5, y0: -0.5, y1: 0.5, z1: 1 };
  return { x0, x1, y0, y1, z1 };
}

/* The frame the handles are drawn in, from the laid out item R (S.items[id]): its centre and turn,
   the box the plan handles sit on (local x0..x1, y0..y1), the height handle's level and what each
   handle may do. */
export function gripFrame(R) {
  const it = R.item;
  let G = gripsOf(it);
  if (!G) return null;
  const P = R.P, ext = localExtent(R.out && R.out.prims);
  // (a size with no meaning for this build of it has no handle: a steel fire wall's thickness)
  const y = G.y && paramOf(DEFS[it.type], G.y);
  if (y && y.when && !y.when(P)) G = Object.assign({}, G, { y: null });
  const box = {
    x0: G.x ? -P[G.x] / 2 : ext.x0, x1: G.x ? P[G.x] / 2 : ext.x1,
    y0: G.y ? -P[G.y] / 2 : ext.y0, y1: G.y ? P[G.y] / 2 : ext.y1,
  };
  const base = G.z ? (G.z.base ? G.z.base(P) : 0) : 0;
  const top = G.z ? base + P[G.z.k] : ext.z1;
  return { id: it.id, it, G, P, c: [it.x, it.y], yaw: (it.rot || 0) * Math.PI / 180, rot: it.rot || 0, box, base, top };
}

// Local (item frame) to model, and back
export function toWorld(F, u, v) { const c = Math.cos(F.yaw), s = Math.sin(F.yaw); return [F.c[0] + u * c - v * s, F.c[1] + u * s + v * c]; }
export function toLocal(F, m) { const c = Math.cos(F.yaw), s = Math.sin(F.yaw), dx = m[0] - F.c[0], dy = m[1] - F.c[1]; return [dx * c + dy * s, -dx * s + dy * c]; }

/* The handles on the plan: each with its key, its place in the item's own frame and what it does.
   'x+', 'x-', 'y+', 'y-' stretch one edge, 'x+y-' and the like a corner, 'r' turns. */
export function planHandles(F) {
  const { G, box } = F, out = [];
  const xm = (box.x0 + box.x1) / 2, ym = (box.y0 + box.y1) / 2;
  if (G.x) { out.push({ k: 'x+', at: [box.x1, ym] }, { k: 'x-', at: [box.x0, ym] }); }
  if (G.y) { out.push({ k: 'y+', at: [xm, box.y1] }, { k: 'y-', at: [xm, box.y0] }); }
  if (G.x && G.y) for (const sx of ['+', '-']) for (const sy of ['+', '-']) out.push({ k: 'x' + sx + 'y' + sy, at: [sx === '+' ? box.x1 : box.x0, sy === '+' ? box.y1 : box.y0] });
  return out;
}
// Where the turning handle stands: past the middle of the +y side, by `gap` metres
export function rotHandle(F, gap) { return [(F.box.x0 + F.box.x1) / 2, F.box.y1 + gap]; }

function stepOf(p) { return p && p.step > 0 ? p.step : 0.05; }
function fitTo(p, v) {
  const st = stepOf(p);
  v = Math.round(v / st) * st;
  if (p && p.min != null) v = Math.max(p.min, v);
  if (p && p.max != null) v = Math.min(p.max, v);
  return Math.round(v * 1000) / 1000;
}

/* What dragging handle k to the model point m does: the new parameters, centre and turn, and a
   line saying so. mid: stretch both ways about the middle (Alt). */
export function dragPlan(F, k, m, opts = {}) {
  const defn = DEFS[F.it.type], q = toLocal(F, m), res = { P: {}, c: F.c.slice(), rot: F.rot };
  if (k === 'r') {
    const a = Math.atan2(m[1] - F.c[1], m[0] - F.c[0]) * 180 / Math.PI - 90;
    const st = opts.free ? 1 : ROT_STEP;
    res.rot = ((Math.round(a / st) * st) % 360 + 360) % 360;
    res.label = 'Turned ' + res.rot + '°';
    return res;
  }
  let du = 0, dv = 0;
  const words = [];
  for (const ax of ['x', 'y']) {
    const i = k.indexOf(ax);
    if (i < 0) continue;
    const sg = k[i + 1] === '+' ? 1 : -1, key = F.G[ax], p = paramOf(defn, key), old = F.P[key];
    const lo = ax === 'x' ? F.box.x0 : F.box.y0, hi = ax === 'x' ? F.box.x1 : F.box.y1, qq = ax === 'x' ? q[0] : q[1];
    const fixed = sg > 0 ? lo : hi;
    const v = fitTo(p, opts.mid ? 2 * Math.abs(qq - (lo + hi) / 2) : sg * (qq - fixed));
    res.P[key] = v;
    const shift = opts.mid ? 0 : sg * (v - old) / 2;
    if (ax === 'x') du = shift; else dv = shift;
    words.push((p ? p.label : key) + ' ' + v.toFixed(2) + ' m');
  }
  const c = Math.cos(F.yaw), s = Math.sin(F.yaw);
  res.c = [r2(F.c[0] + du * c - dv * s), r2(F.c[1] + du * s + dv * c)];
  res.label = words.join(', ');
  return res;
}

// A new height from a drag of dz metres from where it started (the height it had then)
export function dragHeight(F, h0, dz) {
  const defn = DEFS[F.it.type], key = F.G.z.k, p = paramOf(defn, key);
  const v = fitTo(p, h0 + dz);
  return { P: { [key]: v }, c: F.c.slice(), rot: F.rot, label: (p ? p.label : key) + ' ' + v.toFixed(2) + ' m' };
}

// Apply a drag's result to the item in a design (inside app.commit)
export function applyGrip(d, id, res) {
  const it = d.items.find(i => i.id === id);
  if (!it) return;
  if (res.P && Object.keys(res.P).length) it.P = Object.assign({}, it.P, res.P);
  if (res.c) { it.x = res.c[0]; it.y = res.c[1]; }
  if (res.rot != null) it.rot = res.rot;
}
// The item as the drag would leave it, for a preview
export function grippedItem(it, res) {
  const n = JSON.parse(JSON.stringify(it));
  if (res.P) n.P = Object.assign({}, n.P, res.P);
  if (res.c) { n.x = res.c[0]; n.y = res.c[1]; }
  if (res.rot != null) n.rot = res.rot;
  return n;
}
// Did the drag change anything?
export function gripChanged(F, res) {
  if (!res) return false;
  if (res.rot != null && res.rot !== F.rot) return true;
  if (res.c && (Math.abs(res.c[0] - F.c[0]) > 1e-6 || Math.abs(res.c[1] - F.c[1]) > 1e-6)) return true;
  return Object.keys(res.P || {}).some(k => Math.abs(res.P[k] - F.P[k]) > 1e-9);
}

/* ---- The gate: anywhere on the fence ----
   The fence's sides run anticlockwise. On a rectangle they are its four sides from the
   south-west corner, as the site lays them out (layout.js): south west to east, east south to
   north, north east to west, west north to south. On an outline (plot.js) they are its sides in
   order, numbered from 1 for the reader. A point is taken to the side nearest it and to the
   gate's place along that side, kept where the whole gate fits between the corners. */
export { GATE_SIDES };
const SIDE_WORD = { s: ['south', 'west'], e: ['east', 'south'], n: ['north', 'east'], w: ['west', 'north'] };
export function fenceSides(site) {
  const f = site.fence, W = site.W, D = site.D;
  const c = [[f, f], [W - f, f], [W - f, D - f], [f, D - f]];
  return { s: [c[0], c[1]], e: [c[1], c[2]], n: [c[2], c[3]], w: [c[3], c[0]] };
}
// Every side of the fence: { key ('s', 'e', 'n', 'w' on a rectangle, else null), i, a, b }
export function fenceEdges(site) {
  if (!isPoly(site)) { const S = fenceSides(site); return GATE_SIDES.map((k, i) => ({ key: k, i, a: S[k][0], b: S[k][1] })); }
  const pg = fenceOf(site).pg;
  return pg.map((a, i) => ({ key: null, i, a, b: pg[(i + 1) % pg.length] }));
}
// How a side is named to the reader: "the south fence", or on an outline "side 3 of the fence (north-east)"
export function sideWords(site, e) {
  if (e.key) return { name: 'the ' + SIDE_WORD[e.key][0] + ' fence', from: 'its ' + SIDE_WORD[e.key][1] + ' end' };
  const dx = e.b[0] - e.a[0], dy = e.b[1] - e.a[1];
  return { name: 'side ' + (e.i + 1) + ' of the fence (' + compass(dy, -dx, site.north || 0) + ')', from: 'its corner ' + (e.i + 1) };
}
const edgeOfGate = (site, g) => { const E = fenceEdges(site); return E[g.edge != null ? Math.min(E.length - 1, g.edge) : Math.max(0, GATE_SIDES.indexOf(g.side))]; };
/* The gate stretched from one end: the end `keep` ('a' or 'b') stays where it is and the other
   follows m along the same fence side. Width snaps to 0.5 m, at least 3 m (or the width it has, if
   less) and at most 20 m, and the opening stays 0.5 m clear of the corners, as gateAt keeps it. */
export function gateSpan(site, g, keep, m) {
  const E = edgeOfGate(site, g), a = E.a, b = E.b, L = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (L < 4) return null;
  const ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L, along = q => (q[0] - a[0]) * ux + (q[1] - a[1]) * uy;
  const tf = along(keep === 'a' ? g.a : g.b), dir = keep === 'a' ? 1 : -1;
  const room = dir > 0 ? L - 0.5 - tf : tf - 0.5;
  const lo = Math.min(3, g.gw), hi = Math.min(20, L - 1, room);
  let gw = Math.round(dir * (along(m) - tf) * 2) / 2;
  gw = Math.max(lo, Math.min(hi, gw));
  if (!(gw > 0)) return null;
  const t = tf + dir * gw / 2, at = s => [a[0] + ux * s, a[1] + uy * s], w = sideWords(site, E);
  return {
    side: E.key, edge: E.i, pos: Math.round(t / L * 1e6) / 1e6, a: at(t - gw / 2), b: at(t + gw / 2), in: [-uy, ux], gw,
    label: 'Gate ' + gw.toFixed(1) + ' m wide on ' + w.name,
  };
}
// The gate where a road just drawn (its pieces) goes out through the fence, unless a road has it already
export function gateFor(d, ids) {
  const E = fenceEdges(d.site), g = gateNow(d.site, E);
  const out = it => { const r = (it.rot || 0) * Math.PI / 180, h = (it.P && it.P.L || 0) / 2, u = [Math.cos(r) * h, Math.sin(r) * h]; return E.map(e => meet([it.x - u[0], it.y - u[1]], [it.x + u[0], it.y + u[1]], e.a, e.b)).find(Boolean); };
  const at = d.items.filter(i => i.type === 'road').map(it => ({ it, p: out(it) })).filter(v => v.p);
  if (!g || at.some(v => !ids.includes(v.it.id) && dist(v.p, g.p) < g.gw / 2)) return null;
  const mine = at.find(v => ids.includes(v.it.id));
  return mine && dist(mine.p, g.p) > 0.3 ? gateAt(d.site, mine.p) : null;
}
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
// Where a-b crosses c-e
export function meet(a, b, c, e) {
  const r = [b[0] - a[0], b[1] - a[1]], s = [e[0] - c[0], e[1] - c[1]], den = r[0] * s[1] - r[1] * s[0];
  if (Math.abs(den) < 1e-9) return null;
  const t = ((c[0] - a[0]) * s[1] - (c[1] - a[1]) * s[0]) / den, u = ((c[0] - a[0]) * r[1] - (c[1] - a[1]) * r[0]) / den;
  return t >= -1e-6 && t <= 1 + 1e-6 && u >= 0 && u <= 1 ? [a[0] + r[0] * t, a[1] + r[1] * t] : null;
}
function gateNow(site, E) {
  const e = E[gateEdgeOf(site, E.length)] || E[0], gw = Math.min(+site.gateW || 0, 1e3);
  if (!e || !gw) return null;
  return { gw, p: [e.a[0] + (e.b[0] - e.a[0]) * site.gatePos, e.a[1] + (e.b[1] - e.a[1]) * site.gatePos] };
}
export function setGate(site, g) {
  if (g.side) site.gateSide = g.side; else site.gateEdge = g.edge;
  site.gatePos = g.pos;
}
export function gateAt(site, m) {
  let best = null;
  for (const E of fenceEdges(site)) {
    const a = E.a, b = E.b, L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (L < 1) continue;
    const ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L;
    const t = Math.max(0, Math.min(L, (m[0] - a[0]) * ux + (m[1] - a[1]) * uy));
    const dist = Math.hypot(m[0] - (a[0] + ux * t), m[1] - (a[1] + uy * t));
    if (!best || dist < best.dist) best = { E, a, ux, uy, L, t, dist };
  }
  if (!best) return null;
  const gw = Math.max(0, Math.min(site.gateW, best.L - 1));
  const lo = gw / 2 + 0.5, hi = best.L - gw / 2 - 0.5;
  let t = Math.round(best.t * 2) / 2;
  t = hi >= lo ? Math.max(lo, Math.min(hi, t)) : best.L / 2;
  const at = s => [best.a[0] + best.ux * s, best.a[1] + best.uy * s];
  const w = sideWords(site, best.E);
  return {
    side: best.E.key, edge: best.E.i, pos: Math.round(t / best.L * 10000) / 10000, a: at(t - gw / 2), b: at(t + gw / 2), in: [-best.uy, best.ux], gw,
    label: 'Gate on ' + w.name + ', ' + t.toFixed(1) + ' m from ' + w.from,
  };
}
