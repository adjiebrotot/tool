/* The noise wall (parts/noise-wall.js) on the site: which transformer it stands round, how it is
   fitted on one, what it may not run into, and how it goes with its transformer.

   wallsOf(R)                 its closed sides on the ground, each its outline
   inside(items, R)           the plant inside it, the one it is centred on first
   fitRound(S, d, T)          the wall that fits round plant T: { x, y, rot, P }
   roundOne(S, d, at, m)      the plant to put a wall round at a point, if any (byPlant: with no point)
   liftRings, setRings        the walls taken out of a design while the rest of it is laid out
                              anew, and put back round their transformers
   noiseWallRules             the findings (rules.js)
   ratedWalls                 the sides that stand as fire walls (checks.js)
   noiseWallFixes             what puts a finding right (fixes.js)

   The fit: outside the bund, clear of its walls and of the oil valve pit on the side the
   transformer leaves by, so 0.95 m from the bund at its ends and 1.4 m on that side. The side
   toward the HV bay is open, the one the transformer leaves by lifts out, and the two ends are
   walls, but where a fire wall, a neighbour or a conductor is in the way.

   A STATCOM and a synchronous condenser come with a transformer of their own, and the wall goes round
   that. Their machines and coolers have housings and screens of their own. The bay is on one side of
   it and the plant on the other, so the two ends are the walls, and the one toward a road lifts out.
   At a condenser they reach back past its fire wall, which shuts the third side (Cilfynydd Grid
   Stability, acoustic report, 2025: fire walls on three sides, a 7 m noise barrier to the fourth). */

import { DEFS, resolveParams } from './library.js';
import { figs, insulationAt } from './model.js';
import { classOf, safety } from './classes.js';
import { layout, layoutItem } from './layout.js';
import { itemFoot, groundOf, overlapArea } from './rules.js';
import { heldIds } from './pins.js';
import { bendsOf } from './net.js';
import { noiseWallPlan, NW_KEY, NW_SIDES, pileR } from './parts/noise-wall.js';
import { WT } from './parts/power.js';

const D2R = Math.PI / 180, R2 = v => Math.round(v * 100) / 100, deg360 = a => ((a % 360) + 360) % 360;
const up = (v, s) => R2(Math.ceil(v / s - 1e-6) * s);
const num = v => String(R2(v));
const nm = R => R.item.desig || R.defn.desig;
const list = a => (a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]);
// What hums, and what may stand in the way of a wall
export const HUMS = new Set(['tx', 'tx3', 'pst', 'reactor', 'zig', 'aux', 'statcom', 'syncon']);
const AWAY = new Set(['trench', 'duct', 'wire', 'fence', 'gate', 'barrier']);
export const SIDE_NAME = { s: 'front side', e: 'right side', n: 'back side', w: 'left side' };
const AISLE = 0.8;               // the least passage beside plant (IEC 61936-1, 7.5.4)
const isWall = R => R.item.type === 'nwall';

/* ---- Geometry ------------------------------------------------------------------------------- */
const rect = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const boxOf = pg => [Math.min(...pg.map(p => p[0])), Math.min(...pg.map(p => p[1])), Math.max(...pg.map(p => p[0])), Math.max(...pg.map(p => p[1]))];
const apart = (a, b, m = 0) => a[2] + m < b[0] || b[2] + m < a[0] || a[3] + m < b[1] || b[3] + m < a[1];
// A point in an item's own frame
const into = R => { const o = R.toWorld([0, 0, 0]), c = Math.cos(R.yaw || 0), s = Math.sin(R.yaw || 0); return p => { const x = p[0] - o[0], y = p[1] - o[1]; return [x * c + y * s, -x * s + y * c, p[2] || 0]; }; };
// Its closed sides, in its own frame: { k, box: [x0, y0, x1, y1], ... } with the sides of noiseWallPlan
const sidesOf = P => noiseWallPlan(P).sides.map(s => {
  const a = [s.a[0] - s.u[0] * s.h0, s.a[1] - s.u[1] * s.h0], b = [s.b[0] + s.u[0] * s.h1, s.b[1] + s.u[1] * s.h1], w = [Math.abs(s.o[0]) * s.half, Math.abs(s.o[1]) * s.half];
  return Object.assign(s, { box: [Math.min(a[0], b[0]) - w[0], Math.min(a[1], b[1]) - w[1], Math.max(a[0], b[0]) + w[0], Math.max(a[1], b[1]) + w[1]] });
});
export function wallsOf(R) { return sidesOf(R.P).map(s => Object.assign(s, { pg: rect(...s.box).map(p => R.toWorld([p[0], p[1], 0])) })); }
export function inside(items, R) {
  const out = [];
  for (const T of items) {
    if (!HUMS.has(T.item.type)) continue;
    const [, x, y] = [T.toWorld([0, 0, 0]), midOf(T)].map(p => into(R)(p)).map(p => [Math.hypot(p[0], p[1]), p[0], p[1]]).sort((a, b) => a[0] - b[0])[0];
    if (Math.abs(x) < R.P.L / 2 && Math.abs(y) < R.P.W / 2) out.push([Math.hypot(x, y), T]);
  }
  return out.sort((a, b) => a[0] - b[0]).map(v => v[1]);
}
// The ground plant takes with its bund's walls, half sizes and middle, in its own frame
const OWN = new Set(['statcom', 'syncon']);          // (plant that brings its own transformer, in a corner of its ground)
const ownTx = R => (OWN.has(R.item.type) && R.out.bund && R.out.bund.bx ? R.out.tx || (R.out.unit && R.out.unit.P) || null : null);
// The middle of what a wall goes round, in the world
const midOf = R => R.toWorld([...(ownTx(R) ? R.out.bund.at : [0, 0]), 0]);
const groundIn = R => { const B = R.out.bund, at = (B && B.at) || [0, 0], F = R.out.foot || { x: 1.5, y: 1.5 }; return B && B.bx ? { x: B.bx + WT, y: B.by + WT, at } : { x: F.x, y: F.y, at: [0, 0] }; };
// How high what hums reaches: the coolers and the tank under its cover, not the conservator or the bushings
export function humTop(R) {
  const T = ownTx(R), B = R.out.bund;
  let rad = 0, all = 0;
  for (const p of R.out.prims || []) {
    const z = topOf(p), at = p.c || p.p;
    if (p.only3d || z == null || (T && (Math.abs(at[0] - B.at[0]) > B.bx || Math.abs(at[1] - B.at[1]) > B.by))) continue;
    if (p.m === 'rad' || p.m === 'fan') rad = Math.max(rad, z); else if (p.m === 'tank' || p.m === 'paint' || p.m === 'cab') all = Math.max(all, z);
  }
  const cover = T ? +T.H || 0 : ['tx', 'tx3', 'pst'].includes(R.item.type) ? +R.P.H || 0 : 0;
  return Math.max(rad, cover) || all;
}
const topOf = p => (p.k === 'box' ? p.c[2] + p.s[2] / 2 : p.k === 'cyl' ? Math.max(p.p[2], p.p[2] + p.a[2] * p.len) : null);
const PIECES = new WeakMap();
// The pieces of plant itself that stand above the ground, as boxes in its own frame: [x0, y0, x1, y1, bottom, top, part of a wall]
function piecesOf(R) {
  if (PIECES.has(R.out)) return PIECES.get(R.out);
  const v = [];
  for (const p of R.out.prims || []) {
    if (p.only3d || p.planOnly || p.hid || ['cond', 'cable', 'cu', 'alu', 'stone', 'sym'].includes(p.m)) continue;
    let b = null, z0 = 0, z1 = 0;
    if (p.k === 'box') { const c = Math.abs(Math.cos(p.yaw || 0)), s = Math.abs(Math.sin(p.yaw || 0)), x = (p.s[0] * c + p.s[1] * s) / 2, y = (p.s[0] * s + p.s[1] * c) / 2; b = [p.c[0] - x, p.c[1] - y, p.c[0] + x, p.c[1] + y]; z0 = p.c[2] - p.s[2] / 2; z1 = p.c[2] + p.s[2] / 2; }
    else if (p.k === 'cyl') { const q = p.a.map((a, i) => p.p[i] + a * p.len), r = p.r; b = [Math.min(p.p[0], q[0]) - r, Math.min(p.p[1], q[1]) - r, Math.max(p.p[0], q[0]) + r, Math.max(p.p[1], q[1]) + r]; z0 = Math.min(p.p[2], q[2]); z1 = Math.max(p.p[2], q[2]); }
    if (b && z1 > 0.045) v.push([...b, z0, z1, p.m === 'conc' || p.m === 'wall' || p.m === 'kerb']);
  }
  PIECES.set(R.out, v);
  return v;
}
/* How a side (its box in frame `from`, its height) stands to the plant inside: cut: it stands where
   a part of it does; gap: the passage left between them, m */
function toPlant(T, from, box, H) {
  const to = into(T), b = boxOf(rect(...box).map(p => to(from.toWorld([p[0], p[1], 0]))));
  let cut = false, gap = Infinity;
  for (const p of piecesOf(T)) {
    if (p[4] > H) continue;
    const dx = Math.max(p[0] - b[2], b[0] - p[2]), dy = Math.max(p[1] - b[3], b[1] - p[3]);
    if (dx < -0.02 && dy < -0.02) cut = true;
    else if (!p[6] && p[5] > 0.5 && p[4] < 2) gap = Math.min(gap, Math.hypot(Math.max(0, dx), Math.max(0, dy)));
  }
  return { cut, gap };
}

/* ---- Live parts ------------------------------------------------------------------------------ */
// Every bare conductor and open terminal: { a, b, r, N (m), o }
function liveOf(S, d) {
  const yards = new Map((S.yards || []).map(y => [y.id, y])), bays = new Map((S.bays || []).map(b => [b.id, b])), out = [];
  for (const p of S.prims || []) {
    if (p.k !== 'tube' || !p.pts || p.only2d || p.planOnly || p.stub || !(p.m === 'cond' || ((p.L === 'cond' || p.L === 'bus') && p.m === 'alu'))) continue;
    const sf = (bays.get(p.o) || (S.els || {})[p.o] || yards.get(p.yardId || ((S.buses || {})[p.o] || {}).yardId) || {}).sf;
    if (sf) for (let i = 1; i < p.pts.length; i++) out.push({ a: p.pts[i - 1], b: p.pts[i], r: p.r || 0, N: sf.N / 1000, o: p.o });
  }
  for (const R of Object.values(S.items || {})) for (const w of ['hv', 'mv', 'lv', 'tv']) {
    const t = R.out && R.out.term && R.out.term[w], kv = +R.P[w];
    if (!Array.isArray(t) || !(kv > 0)) continue;
    const N = safety(insulationAt(d, kv)).N / 1000;
    for (const q of t) if (Array.isArray(q)) { const p = R.toWorld(q); out.push({ a: p, b: p, r: 0, N, o: R.item.id }); }
  }
  return out;
}
/* The nearest live part comes to a side H high: { gap, N, o }, the worst against its N, or null when
   all keep it. (Along a straight conductor the distance to a box has one least place.) */
function liveBy(L, from, box, H) {
  const to = into(from);
  let worst = null;
  for (const v of L) {
    const a = to(v.a), b = to(v.b), m = v.N + v.r;
    if (Math.min(a[2], b[2]) > H + m || apart([Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])], box, m)) continue;
    const at = t => { const p = a.map((x, i) => x + (b[i] - x) * t); return Math.hypot(Math.max(0, box[0] - p[0], p[0] - box[2]), Math.max(0, box[1] - p[1], p[1] - box[3]), Math.max(0, p[2] - H)); };
    let u = 0, w = 1;
    for (let i = 0; i < 40; i++) { const p = u + (w - u) / 3, q = w - (w - u) / 3; if (at(p) <= at(q)) w = q; else u = p; }
    const gap = at((u + w) / 2) - v.r;
    if (gap < v.N - 0.005 && (!worst || gap - v.N < worst.gap - worst.N)) worst = { gap: Math.max(0, gap), N: v.N, o: v.o };
  }
  return worst;
}

/* ---- What a side runs into --------------------------------------------------------------------- */
const strips = S => (S.bays || []).filter(b => b.placed && b.placed.length && b.strip);
// The foundations of the bays' equipment: a gantry's column stands on the edge of its bay, and half its foot outside
const FEET = new WeakMap();
const feetOf = S => {
  const of = o => (S.els[o] || (S.bays || []).find(b => b.id === o) || {}).bay;   // (a column two bays share is the bay's own)
  if (!FEET.has(S)) FEET.set(S, S.prims.filter(p => p.k === 'box' && p.m === 'conc' && p.c[2] - p.s[2] / 2 < 0.1 && of(p.o)).map(p => {
    const c = Math.cos(p.yaw || 0), s = Math.sin(p.yaw || 0);
    return { bay: of(p.o), pg: rect(-p.s[0] / 2, -p.s[1] / 2, p.s[0] / 2, p.s[1] / 2).map(v => [p.c[0] + v[0] * c - v[1] * s, p.c[1] + v[0] * s + v[1] * c]) };
  }));
  return FEET.get(S);
};
// (a side that lifts out may stand across a paved road, which ends there for the transformer to leave by)
// (a road's paving and kerb reach past its own rectangle where it bends or another turns in)
const onBend = (S, Q, pg) => { const n = (S.net || {})[Q.item.id], b = boxOf(pg); return !!n && !!n.fil && bendsOf(Q.item, n).some(t => !apart(b, boxOf(t)) && overlapArea(pg, t) > 0.001); };
// The road a plant leaves by ends under the side that lifts out: its open end by the middle of that side
function endsUnder(S, Q, pg) {
  const n = (S.net || {})[Q.item.id], m = [0, 1].map(i => pg.reduce((t, p) => t + p[i] / pg.length, 0)), L = +Q.P.L / 2;
  return [-1, 1].some((k, i) => { const e = Q.toWorld([k * L, 0, 0]); return (!n || !n.ends || n.ends[i].kind === 'dead') && Math.hypot(e[0] - m[0], e[1] - m[1]) < +Q.P.W / 2 + 3; });
}
// Whether a road runs straight through a side, which can then lift out to let it by. One that goes along it cannot
const through = (S, R, Q, s, wide) => Math.abs(Math.cos((Q.yaw || 0) - (R.yaw || 0))) > 0.8 === (s.k === 'w' || s.k === 'e') && !onBend(S, Q, wide || widened(R, s));
const widened = (R, s) => { const [x0, y0, x1, y1] = s.box; return rect(x0 - 0.3, y0 - 0.3, x1 + 0.3, y1 + 0.3).map(p => R.toWorld([p[0], p[1], 0])); };   // (with its footings, off a road and its kerb)
// A trench passes under a side and never along it: how much of the side has one beneath, where that is more than one crossing it
const along = (R, Q, s) => overlapArea(widened(R, s), itemFoot(Q)) / (Math.min(s.box[2] - s.box[0], s.box[3] - s.box[1]) + 0.6) > (+Q.P.W || 0.6) * 1.5 + 0.3;
// (its piles stand clear of the ones that cross)
const piled = (S, R, s) => {
  const q = noiseWallPlan(R.P).sides.find(v => v.k === s.k), T = Object.values(S.items || {}).filter(Q => Q.item.type === 'trench');
  const r = Math.max(0.25, pileR(R.P.H));
  return !!q && [0, ...q.sup.map(v => v.t), q.L].some(t => {
    const c = R.toWorld([q.a[0] + q.u[0] * t, q.a[1] + q.u[1] * t, 0]), pg = rect(c[0] - r, c[1] - r, c[0] + r, c[1] + r);
    return T.some(Q => overlapArea(pg, itemFoot(Q)) > 0.002);
  });
};
// What plant has of concrete under the ground, footings and the valve pit of its bund, as boxes in its own frame
const PADS = new WeakMap();
function padsOf(R) {
  if (!PADS.has(R.out)) PADS.set(R.out, (R.out.prims || []).filter(p => p.m === 'conc' && (p.k === 'box' ? p.c[2] - p.s[2] / 2 : p.k === 'cyl' ? Math.min(p.p[2], p.p[2] + p.a[2] * p.len) : 0) < -0.4).map(p => {
    if (p.k !== 'box') return [p.p[0] - p.r, p.p[1] - p.r, p.p[0] + p.r, p.p[1] + p.r];
    const c = Math.abs(Math.cos(p.yaw || 0)), s = Math.abs(Math.sin(p.yaw || 0)), x = (p.s[0] * c + p.s[1] * s) / 2, y = (p.s[0] * s + p.s[1] * c) / 2;
    return [p.c[0] - x, p.c[1] - y, p.c[0] + x, p.c[1] + y];
  }));
  return PADS.get(R.out);
}
// How many of a wall's piles would be bored through one: a fire wall's footing reaches out past the wall
function bored(S, R) {
  const N = noiseWallPlan(R.P), at = [...N.corner.map(c => c.p), ...N.sides.flatMap(s => s.sup.map(q => [s.a[0] + s.u[0] * q.t, s.a[1] + s.u[1] * q.t]))].map(p => R.toWorld([p[0], p[1], 0]));
  const hit = Object.values(S.items || {}).filter(Q => Q !== R && !isWall(Q) && !AWAY.has(Q.item.type) && Q.item.type !== 'road' && padsOf(Q).length);
  return at.filter(p => hit.some(Q => { const q = into(Q)(p); return padsOf(Q).some(b => Math.hypot(Math.max(0, b[0] - q[0], q[0] - b[2]), Math.max(0, b[1] - q[1], q[1] - b[3])) < pileR(R.P.H) + 0.02); })).length;
}
// (fit: where one is to stand, which no road runs through)
function hits(S, R, own, s, pg, fit = false) {
  const out = [], b = boxOf(pg), wide = widened(R, s);
  for (const Q of Object.values(S.items || {})) {
    if (Q === R || own.includes(Q)) continue;
    if (Q.item.type === 'trench' && along(R, Q, s)) { out.push(Q); continue; }
    if (AWAY.has(Q.item.type)) continue;
    if (Q.item.type === 'road') { if (!(s.kind === 'lift' && (endsUnder(S, Q, pg) || (!fit && through(S, R, Q, s, wide)))) && (overlapArea(wide, groundOf(Q)) > 0.02 || onBend(S, Q, wide))) out.push(Q); continue; }
    if (isWall(Q)) { if (wallsOf(Q).some(q => overlapArea(pg, q.pg) > 0.02)) out.push(Q); continue; }
    const g = groundOf(Q);
    if (!apart(b, boxOf(g)) && overlapArea(pg, g) > 0.02) out.push(Q);
  }
  for (const y of S.yards || []) if (y.house && overlapArea(pg, y.house) > 0.02) out.push({ item: { id: y.id, type: 'bld', desig: 'the ' + y.yard.name + ' building' } });
  return out;
}

/* ---- Fitting one ------------------------------------------------------------------------------ */
// The plant a wall let go at a point is for: the nearest with none yet, within m of it
export function roundOne(S, d, at, m = 8, sel = null) {
  const items = Object.values(S.items || {}), rings = items.filter(isWall), taken = new Set(rings.flatMap(R => inside(items, R))), far = R => { const p = into(R)([at[0], at[1], 0]), g = groundIn(R); return Math.hypot(Math.max(0, Math.abs(p[0] - g.at[0]) - g.x), Math.max(0, Math.abs(p[1] - g.at[1]) - g.y)); };
  const free = items.filter(R => (['tx', 'tx3', 'pst', 'reactor'].includes(R.item.type) || ownTx(R)) && !taken.has(R));
  return free.find(R => R.item.id === sel) || free.map(R => [far(R), R]).filter(v => v[0] <= m).sort((a, b) => a[0] - b[0]).map(v => v[1])[0] || null;
}
// Picked from the list, with no place given: by the plant selected, else the nearest to p that has none yet
export function byPlant(S, d, p, sel) {
  const T = roundOne(S, d, p, Infinity, sel);
  return T ? (ownTx(T) ? midOf(T).slice(0, 2) : [T.item.x, T.item.y]) : p;
}
/* The two ends of a transformer that stands before its own plant: how far back they reach, past the fire
   wall across the lane at a condenser, and the end it leaves by: where that lane goes, else toward the nearer road */
const backOf = T => { const w = T.out.unit && T.out.unit.wall, g = groundIn(T); return w == null ? 0.1 : Math.max(0.1, g.at[0] - g.x - w + 0.5); };
function endOut(S, T) {
  if (T.out.unit && T.out.unit.exit) return T.out.unit.exit > 0 ? 'n' : 's';
  const g = groundIn(T), roads = Object.values(S.items || {}).filter(R => R.item.type === 'road');
  const far = s => { const p = T.toWorld([g.at[0], g.at[1] + s * (g.y + 4), 0]); return Math.min(1e6, ...roads.map(R => { const q = into(R)(p); return Math.hypot(Math.max(0, Math.abs(q[0]) - R.P.L / 2), Math.max(0, Math.abs(q[1]) - R.P.W / 2)); })); };
  return far(1) < far(-1) - 0.5 ? 'n' : 's';
}
export function fitRound(S, d, T) {
  const g = groundIn(T), top = humTop(T), mine = ownTx(T), exit = mine ? endOut(S, T) : null, fw = T.P.fw, own = { s: fw === 'both' || fw === 'l', n: fw === 'both' || fw === 'r' };
  const L = liveOf(S, d).filter(v => { const b = boxOf(rect(-g.x - 5, -g.y - 5, g.x + 5, g.y + 5).map(p => T.toWorld([p[0] + g.at[0], p[1] + g.at[1], 0]))); return !apart(b, [Math.min(v.a[0], v.b[0]), Math.min(v.a[1], v.b[1]), Math.max(v.a[0], v.b[0]), Math.max(v.a[1], v.b[1])], v.N); });
  const base = resolveParams(DEFS.nwall, {}, classOf(132));
  // One arrangement: how far each side is from the bund, which are closed, how high
  const make = (o, shut, H, span = base.span) => {
    const x0 = g.at[0] - g.x - o.w, x1 = g.at[0] + g.x + o.e, y0 = g.at[1] - g.y - o.s, y1 = g.at[1] + g.y + o.n;
    const W = up(y1 - y0, 0.1), l = up(x1 - x0, 0.1), p = [x0 + l / 2, (y0 + y1) / 2], P = Object.assign({}, base, { L: l, W, H, span, sideW: shut.w || 'open', sideE: shut.e || 'open', sideS: shut.s || 'open', sideN: shut.n || 'open' });
    const at = T.toWorld([p[0], p[1], 0]), R = { item: { type: 'nwall', id: null }, defn: DEFS.nwall, P, yaw: T.yaw || 0, toWorld: q => T.toWorld([q[0] + p[0], q[1] + p[1], q[2] || 0]) };
    return { P, at, R };
  };
  const line = ((S.site && S.site.runs) || []).map(r => { const l = Math.hypot(r.b[0] - r.a[0], r.b[1] - r.a[1]) || 1, x = -(r.b[1] - r.a[1]) / l * 0.3, y = (r.b[0] - r.a[0]) / l * 0.3; return [[r.a[0] - x, r.a[1] - y], [r.b[0] - x, r.b[1] - y], [r.b[0] + x, r.b[1] + y], [r.a[0] + x, r.a[1] + y]]; });
  let under = false;   // (under: a side was held up by a conductor alone: a lower wall may pass under it)
  const clear = (M, k) => {
    const s = wallsOf(M.R).find(v => v.k === k);
    if (!s || hits(S, M.R, [T], s, s.pg, true).length || toPlant(T, M.R, s.box, M.P.H).cut || [...strips(S).map(b => b.strip), ...line, ...feetOf(S).map(f => f.pg)].some(q => overlapArea(s.pg, q) > 0.02)) return false;
    if (!liveBy(L, M.R, s.box, M.P.H)) return true;
    under = true;
    return false;
  };
  const OUT = { w: [1.42, 1.6, 1.8, 2.1, 2.5, 3], s: [0.95, 0.85, 1.1, 1.3, 1.6, 2, 2.5], n: [0.95, 0.85, 1.1, 1.3, 1.6, 2, 2.5], e: own.s || own.n ? [1.05, 1.3, 0.9, 0.7, 0.5] : [0.5, 0.7, 0.9, 1.2] };   // (off the foundations of its own fire walls where there is room)
  let best = null;
  const want = mine ? 2 : 3;
  const h1 = Math.min(12, up(top + 0.5, 0.5)), h0 = Math.min(h1, up(top + 0.1, 0.1));
  for (let H = h1; H > h0 - 0.05 && !(best && (best.n === want || !under)); H = R2(H - 0.1)) for (const e of [0.4, 0.1, -0.3, -0.8]) {
    const o = { w: mine ? backOf(T) : 1.42, e, s: own.s ? -WT + 0.55 : 0.1, n: own.n ? -WT + 0.55 : 0.1 }, shut = {};
    const wide = { s: own.s ? null : 0.95, n: own.n ? null : 0.95 };
    const close = (k, kind, rest) => { for (const v of OUT[k]) { const M = make(Object.assign({}, o, rest, { [k]: v }), Object.assign({}, shut, { [k]: kind }), H); if (clear(M, k)) { o[k] = v; shut[k] = kind; return true; } } return false; };
    // The ends first (as long as they will be), then the side it leaves by between them
    for (const k of ['s', 'n']) if (wide[k]) close(k, k === exit ? 'lift' : 'wall');
    if (!mine && !close('w', 'lift')) close('e', 'wall');
    // (a side found further out may bring an end that was clear into something: then it is left open)
    const M = make(o, shut, H);
    for (const k of Object.keys(shut)) if (!clear(M, k)) delete shut[k];
    const n = Object.keys(shut).length + (own.s ? 1 : 0) + (own.n ? 1 : 0);
    if (!best || n > best.n) best = { n, M: make(o, shut, H), o, shut, H };
    if (n === want) break;
  }
  // Its piles beside a trench that crosses under it, not in it: the posts closer, or a side a little further out
  // Nor in a footing: a side that ends at a fire wall then stops a little short of it
  const foul = M => wallsOf(M.R).filter(s => piled(S, M.R, s)).length + bored(S, M.R), near = [];
  let least = foul(best.M);
  if (least) {
    for (const w of [0, 0.2, 0.4, 0.6]) for (const n of own.n ? [0, -0.3, -0.6, -0.9, -1.2, -1.5] : [0, 0.3, 0.6]) for (const s of own.s ? [0, -0.3, -0.6, -0.9, -1.2, -1.5] : [0, 0.3, 0.6]) for (const less of [0, 0.3, 0.6, 0.9]) near.push([w + Math.abs(n) + Math.abs(s) + less / 3, { w: best.o.w + (mine ? 0 : w), s: best.o.s + s, n: best.o.n + n }, base.span - less]);
    for (const [, o, span] of near.sort((p, q) => p[0] - q[0])) {
      const M = make(Object.assign({}, best.o, o), best.shut, best.H, span), n = foul(M);
      if (n < least && Object.keys(best.shut).every(k => clear(M, k))) { best.M = M; least = n; if (!n) break; }
    }
  }
  const { P, at } = best.M, out = { L: P.L, W: P.W, H: P.H };
  if (!NW_SIDES.some(k => P[NW_KEY[k]] !== 'open')) { P.sideS = P.sideN = 'wall'; P.sideW = mine ? 'open' : 'lift'; if (mine) P[NW_KEY[exit]] = 'lift'; }   // (nothing fits: as it comes, for the checks to say what is in the way)
  for (const k of NW_SIDES) if (P[NW_KEY[k]] !== base[NW_KEY[k]]) out[NW_KEY[k]] = P[NW_KEY[k]];
  if (P.span !== base.span) out.span = R2(P.span);
  return { x: R2(at[0]), y: R2(at[1]), rot: deg360(R2((T.yaw || 0) / D2R)), P: out };
}

/* ---- Going with its transformer ---------------------------------------------------------------- */
const paramsOf = (d, it) => { const y = (it.yard && d.yards.find(v => v.id === it.yard)) || d.yards[0]; return resolveParams(DEFS[it.type], it.P || {}, y ? figs(y) : classOf(132)); };
// The plant a wall in a design stands round, by its middle
function ownerIn(d, it) {
  const P = paramsOf(d, it), r = (it.rot || 0) * D2R;
  let best = null;
  for (const t of d.items) {
    if (!HUMS.has(t.type)) continue;
    const R = OWN.has(t.type) ? plantOf(d, t) : null;
    for (const p of [[t.x, t.y], ...(R ? [midOf(R)] : [])]) {
      const dx = p[0] - it.x, dy = p[1] - it.y, x = dx * Math.cos(r) + dy * Math.sin(r), y = -dx * Math.sin(r) + dy * Math.cos(r), m = Math.hypot(x, y);
      if (Math.abs(x) < P.L / 2 && Math.abs(y) < P.W / 2 && (!best || m < best.m)) best = { t, m };
    }
  }
  return best && best.t;
}
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b), poseOf = it => it.x + ',' + it.y + ',' + (it.rot || 0);
/* The walls round plant that is still there taken out of d, for the rest of it to be laid out as if
   they were not there. was: the design before (d itself, before it is laid out). One pinned, or that
   the edit itself changed, stays. fit: one that comes to stand on something as the rest is laid out
   is fitted anew (Arrange). Gives what setRings needs. */
export function liftRings(d, was = d, fit = false) {
  if (!d.items.some(i => i.type === 'nwall')) return null;
  const held = heldIds(d), out = [], wrong = fit ? wrongs(d) : null;
  d.items.forEach((it, i) => {
    const it0 = it.type === 'nwall' && !held.has(it.id) && was.items.find(v => v.id === it.id);
    if (!it0 || (it0 !== it && (poseOf(it0) !== poseOf(it) || !same(it0.P, it.P)))) return;
    const t0 = ownerIn(was, it0), t = t0 && d.items.find(v => v.id === t0.id);
    if (t) out.push({ it, i, id: t.id, it0: JSON.parse(JSON.stringify(it0)), t0: JSON.parse(JSON.stringify(t0)), R0: plantOf(was, t0), fit: fit && !wrong.has(it.id) });
  });
  if (!out.length) return null;
  const gone = new Set(out.map(v => v.it));
  d.items = d.items.filter(it => !gone.has(it));
  return out;
}
const plantOf = (d, t) => { try { return layoutItem(d, t).items[t.id]; } catch (e) { return null; } };
/* Put back, each where it stood to its transformer: as far past every side of its bund as it was, and
   over its coolers if it was over them. */
export function setRings(d, rings) {
  if (!rings) return;
  for (const { it, i, id, it0, t0, R0 } of rings) {
    d.items.splice(Math.min(i, d.items.length), 0, it);
    const t = d.items.find(v => v.id === id);
    if (!t || (poseOf(t) === poseOf(t0) && same(t.P, t0.P))) continue;
    const r0 = (t0.rot || 0) * D2R, r1 = (t.rot || 0) * D2R, dx = it0.x - t0.x, dy = it0.y - t0.y, rel = deg360((it0.rot || 0) - (t0.rot || 0));
    let a = dx * Math.cos(r0) + dy * Math.sin(r0), b = -dx * Math.sin(r0) + dy * Math.cos(r0);
    const R1 = same(t.P, t0.P) ? null : plantOf(d, t);
    if (R0 && R1 && Math.abs(rel % 90) < 0.01) {
      const P = paramsOf(d, it), turned = Math.round(rel / 90) % 2, hx = (turned ? P.W : P.L) / 2, hy = (turned ? P.L : P.W) / 2, g0 = groundIn(R0), g1 = groundIn(R1);
      const x0 = a - hx - (g0.at[0] - g0.x) + (g1.at[0] - g1.x), x1 = a + hx - (g0.at[0] + g0.x) + (g1.at[0] + g1.x), y0 = b - hy - (g0.at[1] - g0.y) + (g1.at[1] - g1.y), y1 = b + hy - (g0.at[1] + g0.y) + (g1.at[1] + g1.y);
      const lim = (k, v) => { const p = DEFS.nwall.params.find(q => q.k === k); return Math.max(p.min, Math.min(p.max, R2(v))); };
      const L = lim('L', turned ? y1 - y0 : x1 - x0), W = lim('W', turned ? x1 - x0 : y1 - y0), h0 = humTop(R0), h1 = humTop(R1), Q = {};
      if (Math.abs(L - P.L) > 0.02) Q.L = L;
      if (Math.abs(W - P.W) > 0.02) Q.W = W;
      if (P.H >= h0 && P.H < h1 + 0.1) Q.H = lim('H', up(h1 + Math.min(0.5, P.H - h0), 0.1));
      if (Object.keys(Q).length) { it.P = Object.assign({}, it.P, Q); a = (x0 + x1) / 2; b = (y0 + y1) / 2; }
    }
    it.x = R2(t.x + a * Math.cos(r1) - b * Math.sin(r1)); it.y = R2(t.y + a * Math.sin(r1) + b * Math.cos(r1)); it.rot = deg360(R2((t.rot || 0) + rel));
  }
  if (rings.some(v => v.fit)) for (const { it, id, fit } of rings) {
    const S = fit && layout(d);
    if (S && S.items[id] && wrongs(d, S).has(it.id)) fitTo(it, S, d, S.items[id]);
  }
}
// The walls that stand on something or too near live parts
function wrongs(d, S = layout(d)) {
  const out = new Set();
  noiseWallRules(d, S, Object.values(S.items), (level, rule, ids) => { if (level === 'error') out.add(ids[0]); });
  return out;
}
// A wall there is, fitted to plant T: its place and its sides, the rest of what it is kept
function fitTo(it, S, d, T) {
  const F = fitRound(Object.assign({}, S, { items: Object.fromEntries(Object.entries(S.items).filter(([k]) => k !== it.id)) }), d, T), P = Object.assign({}, it.P);
  for (const k of ['L', 'W', 'H', ...Object.values(NW_KEY)]) delete P[k];
  Object.assign(it, { x: F.x, y: F.y, rot: F.rot, P: Object.assign(P, F.P) });
}

/* ---- The findings ------------------------------------------------------------------------------- */
// Which way plant leaves, as a side of the wall round it: the side its removal route points at. The
// transformer of a condenser or a STATCOM leaves by either end that is not shut
function leavesBy(R, T, S) {
  let r = T.out.route;
  if (ownTx(T)) {
    const W = wallsOf(R), k = v => leavesBy(R, { toWorld: T.toWorld, item: { type: '' }, out: { route: { dir: [0, v] } } });
    if ([1, -1].some(v => !W.some(s => s.k === k(v) && s.kind === 'wall'))) return null;
    r = { dir: [0, endOut(S, T) === 'n' ? 1 : -1] };
  }
  if (!r || !r.dir) return null;
  const o = into(R)(T.toWorld([0, 0, 0])), p = into(R)(T.toWorld([r.dir[0], r.dir[1], 0])), x = p[0] - o[0], y = p[1] - o[1];
  return Math.abs(x) >= Math.abs(y) ? (x > 0 ? 'e' : 'w') : y > 0 ? 'n' : 's';
}
// The ways out: a door, or an open side. One is enough where no place is 10 m from it
function waysOut(R, W) {
  const P = R.P, open = NW_SIDES.filter(k => P[NW_KEY[k]] === 'open'), doors = W.filter(s => s.door).length;
  const deep = open.length ? Math.min(...open.map(k => (k === 'e' || k === 'w' ? P.L : P.W))) : Math.max(P.L, P.W);
  return { n: open.length + doors, need: deep > 10 ? 2 : 1 };
}
export function noiseWallRules(d, S, items, add) {
  const rings = items.filter(isWall);
  if (!rings.length) return;
  const live = liveOf(S, d);
  for (const R of rings) {
    const P = R.P, W = wallsOf(R), own = inside(items, R), T = own[0], id = R.item.id, me = nm(R);
    if (!W.length) { add('warn', 'nwall-open', [id], me + ' has no wall', 'All four of its sides are open.'); continue; }
    if (!T) add('warn', 'nwall-alone', [id], me + ' stands round nothing', 'A noise wall stands round a transformer or a reactor.');
    // What its sides stand on
    const on = new Map();
    for (const s of W) for (const Q of hits(S, R, own, s, s.pg)) { if (!on.has(Q)) on.set(Q, []); on.get(Q).push(s); }
    for (const [Q, ss] of on) {
      const road = Q.item.type === 'road', name = Q.item.desig || Q.defn.desig;
      if (road) add('warn', 'nwall-road', [id, Q.item.id], me + ' stands across ' + name, ss.some(s => s.kind === 'lift' || !through(S, R, Q, s)) ? 'Move it off the road, or make it smaller.' : 'Set its ' + list(ss.map(s => SIDE_NAME[s.k])) + ' to a wall that lifts out, or move it off the road.');
      else add('error', 'nwall-over', [id, Q.item.id], me + ' runs into ' + name, 'Its ' + list(ss.map(s => SIDE_NAME[s.k])) + (ss.length > 1 ? ' stand' : ' stands') + ' where ' + name + ' does.');
    }
    for (const b of strips(S)) if (W.some(s => overlapArea(s.pg, b.strip) > 0.25 || feetOf(S).some(f => f.bay === b.bay && overlapArea(s.pg, f.pg) > 0.02))) { add('error', 'in-bay', [id, b.id], me + ' is inside ' + b.bay.name, 'A noise wall stands on the bay\'s equipment area. Move it clear of the bay.'); break; }
    for (const Q of own) {
      const by = W.map(s => Object.assign({ s }, toPlant(Q, R, s.box, P.H))), cut = by.filter(v => v.cut), near = by.filter(v => !v.cut && v.gap < AISLE - 0.005).sort((a, b) => a.gap - b.gap);
      if (cut.length) add('error', 'nwall-cut', [id, Q.item.id], me + ' cuts into ' + nm(Q), 'Its ' + list(cut.map(v => SIDE_NAME[v.s.k])) + (cut.length > 1 ? ' stand' : ' stands') + ' on the bund or on what belongs to ' + nm(Q) + '. Make the wall larger.');
      else if (near.length) add('warn', 'nwall-near', [id, Q.item.id], me + ' is ' + num(near[0].gap) + ' m from ' + nm(Q), 'Keep ' + num(AISLE) + ' m to walk past and for the coolers\' air (IEC 61936-1). Make the wall larger.', [near[0].gap, AISLE, 'm']);
    }
    // Live parts beside it and over it
    let bad = null;
    for (const s of W) { const v = liveBy(live, R, s.box, P.H); if (v && (!bad || v.gap - v.N < bad.gap - bad.N)) bad = Object.assign(v, { s }); }
    if (bad) add('error', 'nwall-live', [id, bad.o], me + ' is ' + num(bad.gap) + ' m from live parts', 'Its ' + SIDE_NAME[bad.s.k] + ' is earthed and keeps N = ' + num(bad.N) + ' m from them. Lower it, or open that side.', [bad.gap, bad.N, 'm', 'N']);
    if (!T) continue;
    const top = humTop(T), shut = W.length === 4;
    if (P.H < top - 0.005) add('warn', 'nwall-low', [id, T.item.id], me + ' is lower than ' + nm(T), 'The tank and its coolers reach ' + num(top) + ' m: the noise passes over the wall.', [P.H, top, 'm']);
    // The way the transformer leaves
    const k = leavesBy(R, T, S), s = k && W.find(v => v.k === k);
    if (s && s.kind === 'wall') add('warn', 'nwall-shut', [id, T.item.id], me + ' shuts ' + nm(T) + ' in', nm(T) + ' leaves by the ' + SIDE_NAME[k] + ' of the wall. Set it to a wall that lifts out.');
    const E = waysOut(R, W);
    if (E.n < E.need) add('warn', 'nwall-exit', [id], me + (E.n ? ' has one way out' : ' has no way out'), E.need > 1 ? 'Over 10 m long it needs a way out at both ends (IEC 61936-1).' : 'Give it a door.');
    if (shut && P.air !== 'foot') add('warn', 'nwall-air', [id, T.item.id], me + ' lets no cooling air in', 'Closed on all four sides, it needs louvres along its foot.');
  }
}

/* ---- As a fire wall ------------------------------------------------------------------------------ */
// The sides that part plant from its neighbours like a fire wall: of concrete or masonry thick enough,
// with no door and no louvre, and as high as the conservator of what they stand round. As checks.js takes a wall
export function ratedWalls(S) {
  const items = Object.values(S.items || {}), out = [];
  for (const R of items.filter(isWall)) {
    const own = inside(items, R), top = Math.max(0, ...own.map(T => T.out.consTop || humTop(T)));
    if (!own.length || R.P.H < top - 0.05) continue;
    for (const s of sidesOf(R.P)) if (s.rated) {
      const [x0, y0, x1, y1] = s.box, c = [(x0 + x1) / 2, (y0 + y1) / 2];
      out.push({ item: R.item, P: {}, out: { foot: { x: (x1 - x0) / 2, y: (y1 - y0) / 2 } }, toWorld: p => R.toWorld([p[0] + c[0], p[1] + c[1], p[2] || 0]) });
    }
  }
  return out;
}

/* ---- What puts a finding right --------------------------------------------------------------------- */
export function noiseWallFixes(S, d, c, fix) {
  const id = c.o, R = S.items[id];
  if (!R || !isWall(R)) return;
  const items = Object.values(S.items), T = inside(items, R)[0], W = wallsOf(R);
  const set = Q => D => { const it = D.items.find(i => i.id === id); it.P = Object.assign({}, it.P, Q); return id; };
  const refit = (to, label) => fix(label, '', D => { fitTo(D.items.find(i => i.id === id), S, d, to); return id; });
  const doors = () => { if (R.P.door !== 'two') fix('Put a door at both ends', '', set({ door: 'two' })); };
  if (c.code === 'nwall-alone') { const to = roundOne(S, d, [R.item.x, R.item.y], 60); if (to) refit(to, 'Set it round ' + nm(to)); }
  else if (['nwall-over', 'nwall-cut', 'nwall-near', 'nwall-live'].includes(c.code) && T) refit(T, 'Fit it to ' + nm(T));
  else if (c.code === 'nwall-road') { const Q = {}; const road = S.items[c.ids[1]], on = W.filter(s => hits(S, R, inside(items, R), s, s.pg).includes(road)); if (on.every(s => s.kind === 'wall' && through(S, R, road, s))) for (const s of on) Q[NW_KEY[s.k]] = 'lift'; if (Object.keys(Q).length) fix('Make that side lift out', '', set(Q)); else if (T) refit(T, 'Fit it to ' + nm(T)); }
  else if (c.code === 'nwall-low' && T) { const h = up(humTop(T) + 0.1, 0.1); if (h <= 12) fix('Raise it to ' + num(h) + ' m', '', set({ H: h })); }
  else if (c.code === 'nwall-shut' && T) fix('Make that side lift out', '', set({ [NW_KEY[leavesBy(R, T, S)]]: 'lift' }));
  else if (c.code === 'nwall-exit') doors();
  else if (c.code === 'nwall-air') fix('Put louvres along its foot', '', set({ air: 'foot' }));
}
