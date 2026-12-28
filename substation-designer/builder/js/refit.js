/* What an edit leaves behind it, put right: the arrangement a design had before a change, kept
   through it.

   The builder lays a substation out as one arrangement: each bus disconnector on the diagonal
   under its busbar, each piece of a bay a working clearance past the one before, a transformer
   2.5 m past the last of them and turned to its bay, its earthing resistor beside it, a kiosk by
   each breaker, the road past the transformers and the lower voltage yard past that, its incomers
   in line with them. An edit changes one thing: a piece put into a bay, a phase spacing, a
   transformer's rating, a busbar's place. refit() then moves what stood in a relation to that thing
   by as much as keeps the relation, and nothing else:

     busbars    a second busbar at the builder's spacing keeps to it as the figures change, and
                moves out where a coupler's run or a diameter's needs more room
     bays       each piece moves as the builder's own would (spacing.js respread), a piece put in
                pushes out what it stands too close to (pushOut); a piece the reader set
                further out stays that much further out, and one just dragged stays where it was put
     plant      at the end of a bay: on its column, turned to it, as far past the last piece as it
                was; its earthing resistor and fire walls with it; neighbours that would touch,
                moved apart along the busbars
     kiosks     by their breaker
     barriers   round the equipment they fence off
     noise      round its transformer, as far off its bund on every side as it was
     walls
     the site   what stood past a yard that grew (a road, a building, another yard) moves out by as
                much; a lower voltage yard keeps its incomers in line with their transformers; the
                fence goes to the land's new line, its gates, lights and cameras with it

   What is pinned, or marked as existing, stays where it stands whatever the rest does (pins.js),
   and with stay (d.nb 'never', or 'ask' until the reader says so) nothing moves but what the edit
   itself moved: only drawn connections keep to their terminals, and the land takes what was added.

   The app runs it inside every change (app.js commit), never as a design is opened, undone or
   arranged: a design saved before opens as it was saved. */

import { DEFS } from './library.js';
import { figs, isEnd, clone, findAny, beside, besideIds, besideOf, colGrid, ground, bendsOf, carryOver, bayFigs, isDiam } from './model.js';
import { safety } from './classes.js';
import { isIndoor } from './indoor.js';
import { itemFoot, overlapArea, gapBetween, NEAR_NER } from './rules.js';
import { layoutItem } from './layout.js';
import { yardFigures, lvFigures, sizeSwitchgear, layoutPlant, extent, lenOf, busClear } from './generator.js';
import { standard, respread, readBay, slacks, pushOut, overrun, lastX, bayAxis, plantRoom } from './spacing.js';
import { feedMap, ownerOf, spreadRow, clearRoutes, hasLines } from './arrange.js';
import { carryWires, wiresOf } from './conductors.js';
import { endsOf, setEnds } from './net.js';
import { baseW, portalCw, girderD } from './parts/structures.js';
import { behind, livePts } from './fencing.js';
import { isTx, isLow, twoEnded, lowFeed } from './windings.js';
import * as E from './edit.js';
import { heldIds, holdFast, keepBays } from './pins.js';
import { ofLine, lineToLand, clearWatch, gatesOf, PERIMETER, WATCH } from './perimeter.js';
import { liftRings, setRings } from './noisewalls.js';
import { twoBars } from './hybrid.js';

const R2 = v => Math.round(v * 100) / 100;
const D2R = Math.PI / 180;
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const near0 = (a, b, t = 0.004) => Math.abs(a - b) <= t;
const isRoute = it => !!(DEFS[it.type] && DEFS[it.type].route);
const deg360 = a => ((a % 360) + 360) % 360;
const isBrk = e => e.type === 'cb' || e.type === 'cbdt' || e.type === 'hyb';
const placeOf = it => it.x + ',' + it.y + ',' + (it.rot || 0);

// A yard's own frame: u along its busbars, s across them
function frame(y) { const G = ground(y); return { G, w: G.at, us: G.us, on: G.on, d: G.step, deg: G.deg, leg: (x, z) => G.us(x, z)[2] }; }
const put = (it, p) => { it.x = R2(p[0]); it.y = R2(p[1]); };

/* d: the design after the edit, changed in place; was: the design before it; S0: its layout.
   grow: the land grows round what the edit added whatever else moved. Gives the ids of what it
   moved (a Set; its land: whether the land was fitted). */
export function refit(d, was, S0, grow = false, { stay = false } = {}) {
  const none = new Set(), asWas = was;
  if (!d.yards.length || !was.yards.length || (same(d.yards, was.yards) && same(d.items, was.items))) return none;
  // (the whole design moved over as the land grew round what was added: from where it stood then)
  const off = movedOver(d, was);
  if (off) { was = clone(was); for (const v of [...was.yards, ...was.items]) { v.x = R2(v.x + off[0]); v.y = R2(v.y + off[1]); } }
  const X = context(d, was, S0, off || [0, 0]), ends0 = new Map(d.items.filter(it => it.type === 'road').map(it => [it.id, endsOf(it)]));
  const edited = new Map(d.items.map(it => [it.id, placeOf(it)])), yards = JSON.stringify(d.yards);
  const rings = stay ? null : liftRings(d, was);   // (noise walls: put back round their transformers once those stand)
  keepBays(was, d);
  const hold = X.hold = heldIds(d), back = holdFast(d, hold);
  for (const it of d.items) if (hold.has(it.id)) X.held.add(it.id);
  for (const p of X.pairs) turnWith(X, p);
  if (!stay) {
    figures(X);
    for (const p of X.pairs) { newBusbar(p); busbars(p); }
    for (const p of X.pairs) bays(p);
    for (const p of X.pairs) heights(p);
    plant(X);
    companions(X);
    row(X);
    site(X);
    clearOf(X);
    enclosures(X);
  }
  back(d);
  setRings(d, rings);
  // What moved past what the edit itself moved
  const out = new Set(), sig = y => new Map(y.bays.map(b => [b.id, JSON.stringify([b.col, b.side, b.span, y.x, y.y, y.rot, b.eq.map(e => [e.id, e.x])])]));
  for (const it of d.items) if (edited.has(it.id) && edited.get(it.id) !== placeOf(it)) out.add(it.id);
  if (JSON.stringify(d.yards) !== yards) for (const y0 of JSON.parse(yards)) {
    const y = d.yards.find(v => v.id === y0.id), a = sig(y0), b = y && sig(y);
    if (!y) continue;
    if (y.x !== y0.x || y.y !== y0.y) out.add(y.id);
    for (const [id, s] of b) if (a.get(id) !== s) out.add(id);
    if (!same(y.buses, y0.buses)) for (const u of y.buses) out.add(u.id);
  }
  /* The site round what moved: roads and trenches off it, drawn connections on the terminals they
     were on, the land out to it */
  const grew = X.pairs.some(p => p.grew) || d.yards.some(y => { const o = isIndoor(y) && was.yards.find(v => v.id === y.id); return o && o.rot !== y.rot; });
  wires(X, out);
  if (out.size || grew || grow) {
    out.land = true;
    const ids = new Set(out), fresh = new Set();
    // (a bay put in or given another place, with the plant at its end)
    for (const { y0, y } of X.pairs) for (const b of y.bays) {
      const o = y0.bays.find(q => q.id === b.id);
      if (o && o.col === b.col && o.side === b.side && (o.end || 0) === (b.end || 0)) continue;
      fresh.add(b.id);
      if (o || grew || grow) ids.add(b.id);
      const it = b.feeds && d.items.find(i => i.id === b.feeds.item);
      if (it && X.yardOf.get(it.id) === y.id) { ids.add(it.id); for (const o of besideIds(d, it)) ids.add(o); }
    }
    if (!stay && fresh.size) for (const id of E.clearKiosks(d, fresh, X.held)) { out.add(id); ids.add(id); }
    const S = !stay && clearRoutes(d, ids, S0 ? { d: asWas, S: S0 } : null, hold) || layoutPlant(d);
    // (a road that ran out over the edge of the land still does, unless the edit itself moved it)
    // (the land turned with its yards: on the edge that edge turned to)
    const edges = E.roadEdges(asWas), ring = ['s', 'e', 'n', 'w'];
    if (X.turned) for (const [id, v] of edges) edges.set(id, v.map(k => k && ring[(ring.indexOf(k) + X.turned) % 4]));
    for (const it of d.items) if (it.type === 'road') { const o = asWas.items.find(i => i.id === it.id); if (!o || !same(endsOf(o), ends0.get(it.id)) && !off) edges.delete(it.id); }
    if (!X.turned) for (const id of gatesAlong(d, was, ends0, edges, hold)) out.add(id);
    for (const id of clearWatch(d, S, asWas, S0)) out.add(id);
    // (the lights and cameras once more where the land went out and took its fence along, as Arrange does)
    const land = () => JSON.stringify([d.site.W, d.site.D, d.site.e0, d.site.n0]), l0 = land();
    if (E.fitLand(d, S, extent(d, S), false, edges) && land() !== l0) for (const id of clearWatch(d, layoutPlant(d), asWas, S0)) out.add(id);
  }
  return out;
}

/* A road that leaves by a gate and was moved over takes the gate along its fence with it, and the gates
   beside that one, post to post. ends0: where the roads ended before, edges: the edges of the land
   their ends are on. Gives the ids of the gates it moved. */
function gatesAlong(d, was, ends0, edges, hold) {
  const G = gatesOf(d), stood = new Map(gatesOf(was).map(g => [g.id, g.p])), out = [];
  const still = g => stood.has(g.id) && Math.hypot(g.p[0] - stood.get(g.id)[0], g.p[1] - stood.get(g.id)[1]) < 0.01;
  for (const it of d.items) {
    if (it.type !== 'road' || !edges.has(it.id) || !ends0.has(it.id)) continue;
    const e1 = endsOf(it), e0 = ends0.get(it.id);
    edges.get(it.id).forEach((side, k) => {
      if (!side) return;
      const off = (g, p) => (p[0] - g.p[0]) * g.u[0] + (p[1] - g.p[1]) * g.u[1];
      const g = G.find(v => !v.ped && still(v) && !out.includes(v.id) && Math.abs(v.u[0]) < 0.1 === (side === 'w' || side === 'e') && Math.hypot(e0[k][0] - v.p[0], e0[k][1] - v.p[1]) < 12 && Math.abs(off(v, e0[k])) < v.W / 2);
      const m = g ? R2(off(g, e1[k]) - off(g, e0[k])) : 0;
      if (Math.abs(m) < 0.05) return;
      const set = [g];
      for (let i = 0; i < set.length; i++) for (const v of G) if (!set.includes(v) && still(v) && [v.a, v.b].some(p => [set[i].a, set[i].b].some(q => Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.5))) set.push(v);
      if (set.some(v => hold.has(v.id))) return;
      for (const v of set) { v.it.x = R2(v.it.x + g.u[0] * m); v.it.y = R2(v.it.y + g.u[1] * m); out.push(v.id); }
    });
  }
  return out;
}

/* The disconnectors that stood on the diagonal under their busbar before an edit and would not after
   it, the next piece set too close to their poles: they stay on it (el.diag, which layout.js
   reads), the checks saying what stands too close. S: the layout after. Gives whether one was
   marked, for the design to be laid out again. */
export function keepDiagonal(d, S0, S) {
  let n = 0;
  if (!S0 || !S) return false;
  for (const [id, R0] of Object.entries(S0.els)) {
    const R = R0.stag && S.els[id];
    if (!R || R.stag || R.el.diag || !R.el.bus || R.el.type !== 'ds' || R.el.link || isEnd(R.bay) || R.bay.inline) continue;
    // (back to back with another bay: it stands out from under the busbar, clear of that one's)
    if (R.yard.bays.some(b => b !== R.bay && b.col === R.bay.col && E.backToBack(R.yard, b, R.bay.side))) continue;
    const f = findAny(d, id);
    if (f && f.el && !(R.defn.reachesBus && R.defn.reachesBus(R.P))) { f.el.diag = true; n++; }
  }
  return n > 0;
}

// The width of a bay's column
const wide = (y, b) => b.inline ? (b.W > 0 ? b.W / (b.span || 1) : figs(y).W) : isEnd(b) ? bayFigs(y, b).W : colGrid(y).w(b.col);

/* ---- What stands where ---------------------------------------------------------------------- */
function movedOver(d, was) {
  const by = (a, b) => a && b ? [R2(b.x - a.x), R2(b.y - a.y)] : null, ys = d.yards.map(y => by(was.yards.find(v => v.id === y.id), y)).filter(Boolean);
  const off = ys[0];
  if (!off || (near0(off[0], 0) && near0(off[1], 0)) || ys.some(v => !near0(v[0], off[0], 0.011) || !near0(v[1], off[1], 0.011))) return null;
  const at = new Map(was.items.map(i => [i.id, i])), it = d.items.map(i => by(at.get(i.id), i)).filter(Boolean);
  return it.filter(v => near0(v[0], off[0], 0.011) && near0(v[1], off[1], 0.011)).length > it.length / 2 ? off : null;
}
function context(d, was, S0, off) {
  const X = { d, was, S0, off, was0: new Map(was.items.map(i => [i.id, i])), feeds0: feedMap(was), feeds: feedMap(d), pairs: [] };
  for (const y of d.yards) {
    const y0 = was.yards.find(v => v.id === y.id);
    if (!y0 || isIndoor(y) || isIndoor(y0)) continue;
    // (e: the yard as the edit left it, its own figures and pieces to be told from what follows)
    X.pairs.push({ X, y0, y, e: clone(y), reach0: reach(was, y0, X.feeds0) });
  }
  // (a transformer whose own bay was taken away stands where it stood, not with the lower voltage
  // yard it still feeds)
  for (const it of d.items) {
    const o0 = X.was0.has(it.id) && ownerOf(X.feeds0, it), o1 = o0 && ownerOf(X.feeds, it);
    if (o1 && o1.bay.id !== o0.bay.id && !d.yards.some(y => y.bays.some(b => b.id === o0.bay.id))) X.feeds.set(it.id, X.feeds.get(it.id).filter(f => isIndoor(f.y)));
  }
  X.line = ofLine(was);   // (what goes where the fence goes, by the land: perimeter.js)
  // The items the edit itself put somewhere: they stay there
  X.held = new Set(d.items.filter(it => { const o = X.was0.get(it.id); return o && placeOf(o) !== placeOf(it); }).map(it => it.id));
  // What belongs to a yard and goes where it goes: the plant its bays stand at the end of, with its
  // earthing resistor, and the kiosks of its bays
  X.yardOf = new Map();
  for (const y of d.yards) for (const b of y.bays) for (const it of d.items) if (it.type === 'kiosk' && it.bays && it.bays[0] === b.id) X.yardOf.set(it.id, y.id);
  for (const it of d.items) { const own = ownerOf(X.feeds, it); if (own) { X.yardOf.set(it.id, own.y.id); for (const o of besideIds(d, it)) X.yardOf.set(o, own.y.id); } }
  return X;
}
const belongs = (X, y) => X.d.items.filter(it => X.yardOf.get(it.id) === y.id);
// A yard that keeps its place: pinned or existing itself, or with a bay or a busbar that is
const stands = (X, y) => X.hold.has(y.id) || y.bays.some(b => X.hold.has(b.id) || b.eq.some(e => X.hold.has(e.id))) || y.buses.some(u => X.hold.has(u.id));
function carry(X, y, dx, dy) {
  y.x = R2(y.x + dx); y.y = R2(y.y + dy);
  if (!isIndoor(y)) for (const it of belongs(X, y)) { it.x = R2(it.x + dx); it.y = R2(it.y + dy); }
}

/* ---- A yard turned or moved by its origin ----------------------------------------------------
   Its plant, their resistors and its kiosks go with it. Turned, the lower voltage yards that take
   power from its transformers turn with it too, and where that is every yard of the site, the
   roads, the buildings and the gate do as well: the whole arrangement turns, as the builder turns
   its own. */
function turnWith(X, p) {
  const { d, was } = X, { y0, y, e } = p;
  const turn = deg360(y.rot - y0.rot);
  const bent = !same(bendsOf(y0), bendsOf(y));
  p.rigid = turn !== 0 || bent || !near0(e.x, y0.x) || !near0(e.y, y0.y);   // (e: keepBays sets the origin back on its own)
  if (!p.rigid) return;
  const A = frame(y0).G, B = frame(y).G;
  const go = o => B.at(...A.us(o.x, o.y).slice(0, 2));
  // (on the leg its bay stands on, before and after, or the leg it is nearest)
  const bayOf = o => { const w = ownerOf(X.feeds, o), id = w && w.y === y ? w.bay.id : o.bays && o.bays[0], b0 = id && y0.bays.find(b => b.id === id), b = id && y.bays.find(b => b.id === id); return b0 && b ? [b0, b] : null; };
  const move = (o, o0) => {
    const t = o.buses ? null : bayOf(o) || bayOf(besideOf(d, o.id) || o), k0 = t ? A.legOf(t[0].col) : A.us(o0.x, o0.y)[2];
    const q = { x: o0.x, y: o0.y, rot: 0 };
    carryOver(q, A, k0, B, t ? B.legOf(t[1].col) : B.legAt(A.us(o0.x, o0.y)[0]));
    put(o, [q.x, q.y]); if (q.rot) o.rot = deg360((o.rot || 0) + q.rot);
  };
  const take = new Set([y.id]);
  if (turn) for (const q of X.pairs) if (q !== p && same([q.y0.x, q.y0.y, q.y0.rot], [q.y.x, q.y.y, q.y.rot]) && q.y0.bays.some(b => b.feeds && isLow(b.feeds.w) && X.yardOf.get(b.feeds.item) === y.id)) { move(q.y, q.y0); q.rigid = true; take.add(q.y.id); }
  // (a yard the edit itself turned with it)
  if (turn) for (const q of X.pairs) { const at = go(q.y0); if (q !== p && deg360(q.y.rot - q.y0.rot) === turn && near0(q.y.x, at[0], 0.05) && near0(q.y.y, at[1], 0.05)) take.add(q.y.id); }
  for (const it of d.items) if (take.has(X.yardOf.get(it.id)) && !X.held.has(it.id) && X.was0.has(it.id)) { move(it, X.was0.get(it.id)); X.held.add(it.id); }
  if (!turn || turn % 90 || X.turned || d.yards.some(v => !take.has(v.id) && !isIndoor(v)) || d.site.land || d.site.fenceLine) return;
  X.turned = Math.round(turn / 90);
  // (indoor boards and everything loose with them)
  for (const v of d.yards) if (isIndoor(v)) { const o = was.yards.find(q => q.id === v.id); if (o && same([o.x, o.y, o.rot], [v.x, v.y, v.rot])) move(v, o); }
  for (const it of d.items) if (!X.yardOf.has(it.id) && !X.held.has(it.id) && X.was0.has(it.id)) { move(it, X.was0.get(it.id)); X.held.add(it.id); }
  const q = Math.round(turn / 90), sides = ['s', 'e', 'n', 'w'];
  // (the gate on its own side, as far along it: each side is measured anticlockwise about the site)
  const g0 = sides.indexOf(d.site.gateSide), g1 = (Math.max(0, g0) + q) % 4;
  d.site.gateSide = sides[g1];
  if (q % 2) { const { W, D } = d.site; d.site.W = D; d.site.D = W; }
  // (back onto the land: the middle of the works on the middle of it)
  const mid = (w, W0, D0) => { const S = layoutPlant(w), b = extent(w, S); return [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, W0, D0]; };
  const m = mid(d), m0 = mid(was), off = [m0[0] - was.site.W / 2, m0[1] - was.site.D / 2];
  const r = turn * D2R, o1 = [off[0] * Math.cos(r) - off[1] * Math.sin(r), off[0] * Math.sin(r) + off[1] * Math.cos(r)];
  const dx = R2(d.site.W / 2 + o1[0] - m[0]), dy = R2(d.site.D / 2 + o1[1] - m[1]);
  for (const v of [...d.yards, ...d.items]) { v.x = R2(v.x + dx); v.y = R2(v.y + dy); }
  lineToLand(d);
}

/* ---- A yard's figures ------------------------------------------------------------------------
   Those the builder sized (generator.js yardFigures, lvFigures: a double busbar's phase spacing, a
   lower voltage yard's bays a whole fraction of the bays above) follow what they were sized from;
   one the reader set stays. */
// (a bay that went along the busbars by the width of another, or the origin set back for one that stays)
const slid = p => { const a = colGrid(p.y0), b = colGrid(p.y); return !near0(p.e.x, p.y.x) || !near0(p.e.y, p.y.y) || !(a.even && b.even) && p.y.bays.some(q => { const o = p.y0.bays.find(v => v.id === q.id); return o && !isEnd(q) && !near0(a.mid(o.col), b.mid(q.col), 0.004); }); };
function figures(X) {
  const hvOf = (d, feeds, y) => { const b = y.bays.find(v => lowFeed(d, v.feeds)), it = b && d.items.find(i => i.id === b.feeds.item), own = it && ownerOf(feeds, it); return own && own.y !== y ? own.y : null; };
  const sized = (d, feeds, y) => {
    const q = Object.assign({}, y, { fig: {} }), up = hvOf(d, feeds, y);
    if (up) lvFigures(q, figs(up).W);
    else {
      const txs = d.items.filter(it => isTx(it.type) && (ownerOf(feeds, it) || {}).y === y).map(it => it.id);
      const low = d.yards.find(v => v !== y && !isIndoor(v) && v.kv < y.kv && v.bays.some(b => b.feeds && isLow(b.feeds.w) && txs.includes(b.feeds.item)));
      yardFigures(q, { scheme: y.scheme, lines: hasLines(d, y) ? 1 : 0, txs: txs.length, lvMode: low ? 'outdoor' : 'none', lv: low ? low.kv : 0 });
    }
    return q.fig;
  };
  for (const p of X.pairs.slice().sort((a, b) => b.y.kv - a.y.kv)) {
    if (stands(X, p.y)) { p.figs = !same(figs(p.y0), figs(p.y)) || !same(p.y0.clr, p.y.clr); p.slid = slid(p); continue; }
    const { y0, y } = p, F0 = sized(X.was, X.feeds0, y0), F1 = sized(X.d, X.feeds, y);
    // (only as the yard's own figures or class change, or the yard's above: a bay added or a feed
    // drawn sizes nothing by itself)
    const by = v => JSON.stringify([v.kv, v.Um, v.LI, v.SI, v.clr, v.busType]), up0 = hvOf(X.was, X.feeds0, y0), up = hvOf(X.d, X.feeds, y);
    const moved = by(y0) !== by(y) || (up0 && up && !near0(figs(up0).W, figs(up).W));
    if (moved) for (const k of Object.keys(Object.assign({}, F0, y0.fig))) {
      if (F0[k] == null || y0.fig[k] == null || !near0(F0[k], y0.fig[k]) || y.fig[k] !== y0.fig[k]) continue;
      if (F1[k] == null) delete y.fig[k]; else y.fig[k] = F1[k];
    }
    if (moved && y.kv !== y0.kv) for (const [k, v] of Object.entries(F1)) if (y.fig[k] == null) y.fig[k] = v;
    // (a figure put back to its default: the builder's own for this yard, where its voltage's would
    // not hold the arrangement)
    for (const [k, v] of Object.entries(F1)) if (y0.fig[k] != null && y.fig[k] == null) y.fig[k] = v;
    p.figs = !same(figs(y0), figs(y)) || !same(y0.clr, y.clr) || y0.busType !== y.busType || y0.dsType !== y.dsType;
    p.slid = slid(p);
  }
}

/* ---- Busbars --------------------------------------------------------------------------------- */
function busbars(p) {
  const { y0, y, e } = p;
  if (y.scheme !== y0.scheme || y.buses.length < 2 || stands(p.X, y)) return;
  const c0 = figs(y0), c1 = figs(y), row0 = y0.buses[0], row = row0 && y.buses.find(u => u.id === row0.id);
  if (!row) return;
  const side = (v, c) => E.busStep(c, safety(v));
  for (const u of y.buses) {
    const u0 = y0.buses.find(v => v.id === u.id);
    if (u === row || !u0 || near0(u0.s, row0.s, 0.01) || !near0(u0.s, u.s) || !near0(row0.s, row.s)) continue;
    const at0 = u0.s - row0.s, sg = Math.sign(at0);
    const own = y0.buses.indexOf(u0) === 1, was = own ? [E.secondBus(y0, 'cb'), E.secondBus(y0, 'cbdt')] : [];
    const now = own ? E.secondBus(y) : null;
    if (now != null && was[0] != null && Math.sign(now) === sg) {
      const std0 = E.secondBus(y0);
      // (where the builder has it, it goes where the builder would; set wider, it stays as wide as
      // it was over that)
      if (was.some(s => near0(s, at0, 0.02))) u.s = R2(row.s + (near0(E.secondBus(y0), at0, 0.02) || !near0(now, at0, 0.02) ? now : at0));
      else if (Math.abs(at0) > Math.abs(std0) && Math.abs(at0) < Math.abs(now)) u.s = R2(row.s + now);
      continue;
    }
    // Any other busbar beside it: no closer than their steel asks, if it was clear before
    const a = side(y0, c0), b = side(y, c1);
    if (!own && b > a + 0.005) for (const v of y.buses) {
      const v0 = y0.buses.find(q => q.id === v.id);
      if (!v0 || v === u || Math.sign(v0.s - u0.s) !== -sg || Math.abs(v0.s - u0.s) < a - 0.02 || Math.abs(v.s - u.s) >= b) continue;
      u.s = R2(v.s + sg * b);
    }
  }
  p.busMoved = y.buses.some(u => { const v = e.buses.find(q => q.id === u.id); return v && !near0(v.s, u.s); });
}

/* ---- Bays ------------------------------------------------------------------------------------ */
function bays(p) {
  const { y0, y } = p;
  const slack0 = new Map(), over0 = new Map();
  p.dx = new Map();   // bay -> how far its last piece went, as the builder's own would have
  p.changed = new Set(); p.made = new Set();
  for (const bay of y.bays) {
    const bay0 = y0.bays.find(b => b.id === bay.id);
    if (!bay0 || p.X.hold.has(bay.id)) continue;
    slack0.set(bay.id, slacks(y0, bay0));
    over0.set(bay.id, overrun(y0, bay0));
    const x0 = new Map(bay.eq.map(e => [e.id, e.x])), span0 = bay.span || 1, col = bay.col;
    retied(y0, bay0, y, bay);
    // (an edit that spaced the bay itself as it changed what it is made of, setBreakers: only what
    // moved since)
    pantographs(y0, y, bay);
    const made = bay.eq.some(e => { const q = bay0.eq.find(v => v.id === e.id); return !q || q.type !== e.type || !same(q.P, e.P); }) || bay.eq.length !== bay0.eq.length;
    const own = made && bay.eq.some(e => { const q = bay0.eq.find(v => v.id === e.id); return q && !near0(q.x, e.x); }), from = own ? p.e : y0, bayF = own ? p.e.bays.find(b => b.id === bay.id) : bay0;
    if (respread(from, bayF, y, bay) && bay.inline && bay.span !== span0) E.shiftCols(p.X.d, y, col + span0 - 0.5, bay.span - span0);
    // A pair is pushed apart where a piece came in, changed its size or its place in the order; a
    // piece only dragged is left where the reader put it
    const order = b => b.eq.slice().sort((a, q) => a.x - q.x).map(e => [e.id, e.type, e.bus || '', e.P]);
    const known = bay.eq.every(e => bay0.eq.some(q => q.id === e.id)), sameSet = known && bay.eq.length <= bay0.eq.length && bay.eq.every(e => { const q = bay0.eq.find(v => v.id === e.id); return q.type === e.type && same(q.P, e.P) && (q.bus || '') === (e.bus || ''); });
    const swapped = sameSet && bay.eq.length === bay0.eq.length && !same(order(bay0).map(v => v[0]), order(bay).map(v => v[0])) && bay.eq.filter(e => !near0(e.x, bay0.eq.find(v => v.id === e.id).x)).length > 1;
    if (bay0.side !== bay.side) offBusbars(y, bay);
    if (!sameSet || swapped || p.figs || p.busMoved) pushOut(y, bay, slack0.get(bay.id));
    if (made || swapped || bay0.side !== bay.side) p.made.add(bay.id);
    p.dx.set(bay.id, shiftOf(bay0, bay, x0));
    if (!same(bay0.eq, bay.eq)) p.changed.add(bay.id);
  }
  p.stepped = new Set();
  p.over0 = over0;
  inRow(p);
  widen(p);
  for (let k = 0; k < 4 && footings(p); k++) widen(p);
}
/* A coupler's or a diameter's run past the busbar it runs into: that busbar, and those beyond it,
   move out, and every bay with them */
function widen(p) {
  const { y } = p;
  for (let k = 0; k < 3; k++) {
    let most = null;
    for (const bay of y.bays) {
      const o = overrun(y, bay), o0 = p.over0.get(bay.id);
      if (!o || o.over <= Math.max(0, o0 ? o0.over : 0) + 0.011) continue;
      if (!most || o.over > most.over) most = { over: o.over, bus: o.bus, side: bay.side };
    }
    if (!most) break;
    const from = clone(y), b = y.buses.find(u => u.id === most.bus), s = b.s;
    for (const u of y.buses) if (most.side * (u.s - s) >= -0.01) u.s = R2(u.s + most.side * Math.ceil(most.over * 100) / 100);
    for (const bay of y.bays) {
      const x0 = new Map(bay.eq.map(e => [e.id, e.x])), b1 = from.bays.find(v => v.id === bay.id);
      if (respread(from, b1, y, bay)) { p.changed.add(bay.id); p.dx.set(bay.id, (p.dx.get(bay.id) || 0) + shiftOf(b1, bay, x0)); }
    }
  }
}
/* A bay put across to the side a busbar stands on that its run is not tied to (a transfer busbar):
   the pieces that would stand under its steel go on past it, and those after them. */
function offBusbars(y, bay) {
  if (bay.inline || isEnd(bay) || isDiam(y)) return;
  const c = figs(y), B = readBay(y, bay), tied = new Set(B.ties.map(t => t.e.bus));
  for (const u of y.buses.filter(v => !tied.has(v.id) && bay.side * v.s > 0.5).sort((a, b) => bay.side * (a.s - b.s))) {
    const at = bay.side * u.s, q = B.spans.find(e => e.bus === u.id), d = e => busClear(c, lenOf(c, e.type, e.P), q && q.P);
    const from = B.run.find(e => Math.abs(e.x - at) < d(e) - 0.005);
    if (!from) continue;
    const by = at + d(from) - from.x;
    for (const e of B.run.slice(B.run.indexOf(from))) e.x = R2(e.x + by);
  }
}
/* Neighbouring bays whose gantries stood in one row share their legs. Where a
   piece of another size left one of them a step out of the row, too little for legs of its own, the
   others step out to it. */
function inRow(p) {
  const { y0, y } = p, c = figs(y), STEP = Math.max(2, baseW(portalCw(c.Um), c.spanZ + girderD(c.Um)) + 0.65);
  if (!p.made.size) return;
  const legs = b => b.eq.filter(e => e.type === 'gantry');
  for (let guard = 0; guard < 40; guard++) {
    let did = false;
    for (const b of y.bays) for (const a of y.bays) {
      if (did || a === b || a.inline || b.inline || isEnd(a) || isEnd(b) || a.side !== b.side || Math.abs(a.col - b.col) !== 1 || !(p.made.has(a.id) || p.stepped.has(a.id))) continue;
      const a0 = y0.bays.find(v => v.id === a.id), b0 = y0.bays.find(v => v.id === b.id);
      if (!a0 || !b0) continue;
      for (const e of legs(a)) {
        const f = legs(b).find(v => v.type === e.type && v.desig === e.desig), e0 = f && a0.eq.find(v => v.id === e.id), f0 = f && b0.eq.find(v => v.id === f.id);
        if (!e0 || !f0 || !same(e.P, f.P) || !near0(e0.x, f0.x, 0.02) || near0(e.x, f.x, 0.02) || Math.abs(e.x - f.x) >= STEP) continue;
        // (out from the busbars, whichever of the two fell short)
        const back = e.x < 0, [bay, q, by] = Math.abs(e.x) > Math.abs(f.x) ? [b, f, Math.abs(e.x - f.x)] : [a, e, Math.abs(e.x - f.x)], at = q.x;
        for (const v of bay.eq) if (!v.bus && (back ? v.x <= at + 0.001 : v.x >= at - 0.001)) v.x = R2(v.x + (back ? -by : by));
        p.stepped.add(bay.id); p.changed.add(bay.id); if (!back) p.dx.set(bay.id, (p.dx.get(bay.id) || 0) + by);
        did = true;
        break;
      }
    }
    if (!did) break;
  }
}
// The footings of a yard laid out alone, in its own frame (o: whose; a along s and b along u, a bay's
// way and the busbars' way, for a bay across them)
function basesOf(d, y) {
  const F = frame(y), S = layoutPlant(Object.assign({}, d, { items: [], yards: [y] }));
  return S.prims.filter(q => q.k === 'box' && q.m === 'conc' && q.c[2] - q.s[2] / 2 < 0.4).map(q => { const [u, s] = F.us(q.c[0], q.c[1]); return { o: q.o, u, s, a: q.s[0], b: q.s[1] }; });
}
/* A busbar put in over a row of equipment: along a little from where it was put, to where its steel
   comes down clear of the footings under it, if there is such a place near. */
function newBusbar(p) {
  const { y, y0 } = p, fresh = y.buses.filter(u => !y0.buses.some(v => v.id === u.id));
  if (fresh.length !== 1 || !y0.buses.length || isDiam(y)) return;
  const u = fresh[0], s0 = u.s, sg = Math.sign(u.s - y0.buses[0].s) || 1, rest = basesOf(p.X.d, Object.assign({}, y, { buses: y0.buses, bays: y.bays }));
  const mine = basesOf(p.X.d, Object.assign({}, y, { bays: y.bays.map(b => b.inline ? b : Object.assign({}, b, { eq: [] })) })).filter(q => q.o === u.id);
  const clear = ds => mine.every(m => rest.every(q => Math.abs(m.u - q.u) >= (m.a + q.b) / 2 + 0.2 || Math.abs(m.s + ds - q.s) >= (m.b + q.a) / 2 + 0.2));
  if (clear(0)) return;
  const least = E.busStep(figs(y), safety(y), true) - 0.005, room = s => y0.buses.every(v => Math.abs(s - v.s) >= least);
  for (let k = 1; k <= 24; k++) for (const ds of [k * 0.25, -k * 0.25]) if (room(s0 + sg * ds) && clear(sg * ds)) { u.s = R2(s0 + sg * ds); return; }
}
/* A footing of a bay that changed, landing on one of the bay beside it (a gantry's leg, a span
   portal's, a wide piece's): what stands on it, and all past it, go on out until it is clear, or
   until two legs of a row are one. Only the row in front of the busbars, or a diameter's outer
   circuit behind them. Gives whether anything moved. */
function footings(p) {
  const { y } = p, X = p.X, G = colGrid(y);
  const mine = y.bays.filter(b => (p.made.has(b.id) || p.stepped.has(b.id)) && !b.inline && !isEnd(b));
  if (!mine.length) return false;
  const own = new Map(), at = new Map();
  for (const b of y.bays) if (!b.inline && !isEnd(b)) { at.set(b.id, []); own.set(b.id, [b, null]); for (const e of b.eq) own.set(e.id, [b, e]); }
  for (const q of basesOf(X.d, y)) {
    const o = own.get(q.o);
    if (o) at.get(o[0].id).push({ e: o[1], x: o[0].side * q.s, u: q.u, s: q.s, hs: q.a / 2, hu: q.b / 2, leg: Math.abs(Math.abs(q.u - G.mid(o[0].col)) - G.w(o[0].col) / 2) < 0.05 });
  }
  let any = false;
  for (const b of mine) {
    const near = y.bays.filter(o => o !== b && at.has(o.id) && Math.abs(o.col - b.col) <= 1 && o.side === b.side).flatMap(o => at.get(o.id));
    // (and the bay's own: a piece past a portal of its high level span)
    const legs = at.get(b.id).filter(o => !o.e && o.leg);
    let go = null;
    for (const f of at.get(b.id)) for (const o of f.e ? near.concat(legs.filter(q => Math.sign(q.x) === Math.sign(f.x) && Math.abs(q.x) < Math.abs(f.x))) : near) {
      if (Math.abs(f.u - o.u) >= f.hu + o.hu + 0.199 || Math.abs(f.x - o.x) >= f.hs + o.hs + 0.199) continue;
      // (a portal of a high level span: with the piece the span leaves; one behind the busbars, for the
      // row there, stays)
      const spans = b.eq.filter(q => q.link).map(q => b.eq.find(v => v.id === q.link.from)).filter(Boolean);
      const e = f.e || spans.sort((a, q) => Math.abs(a.x - f.x) - Math.abs(q.x - f.x))[0], sg = Math.sign(f.x) || 1;
      if (!e || e.bus || (e.x < 0 && !isDiam(y)) || Math.sign(e.x) !== sg || Math.abs(f.x - e.x) > 12) continue;
      const row = f.leg && o.leg && Math.abs(f.hs - o.hs) < 0.06 && Math.abs(f.u - o.u) < 0.01, past = sg * (o.x - f.x);
      const by = row && past > 0.004 ? past : past + f.hs + o.hs + 0.21;
      if (!go || sg * e.x < sg * go.e.x || (e === go.e && by > go.by)) go = { e, by, sg };
    }
    if (!go) continue;
    // (as far as the busbar it runs into, which widen() moves out if need be)
    const from = go.e.x, x0 = lastX(b), stop = Math.min(...b.eq.filter(v => v.bus && !v.link && go.sg * v.x > go.sg * from).map(v => go.sg * v.x), 1e9);
    for (const v of b.eq) if (!v.bus && go.sg * v.x >= go.sg * from - 0.001 && go.sg * v.x < stop) v.x = R2(v.x + go.sg * go.by);
    if (go.sg > 0) p.dx.set(b.id, (p.dx.get(b.id) || 0) + (lastX(b) - x0));
    p.changed.add(b.id);
    any = true;
  }
  return any;
}
/* Disconnectors changed to pantographs, or back: one off the busbars keeps the type it had, with
   nothing over it to reach for, and one the circuit runs into turns to face it, as the builder's. */
function pantographs(y0, y, bay) {
  const pg0 = y0.dsType === 'pg', pg = y.dsType === 'pg';
  if (pg0 === pg) return;
  for (const e of bay.eq) if (pg && e.type === 'ds' && !e.bus && !(e.P && e.P.variant)) e.P = Object.assign({}, e.P, { variant: y0.dsType || 'cb' });
  if (bay.inline || isEnd(bay)) return;
  const t = readBay(y, bay).tail;
  if (t && !(t.e.P && t.e.P.variant)) t.e.rot = pg ? 180 : 0;
}
// How far the last piece the bay kept went
function shiftOf(bay0, bay, x0) {
  const kept = bay0.eq.filter(e => x0.has(e.id)).sort((a, b) => b.x - a.x)[0];
  const e = kept && bay.eq.find(v => v.id === kept.id);
  return e ? e.x - x0.get(e.id) : 0;
}
/* A disconnector tied to another busbar goes under it, where the builder would stand it; two that
   change busbars change places, and one whose place is taken stays where it is until it is free. */
function retied(y0, bay0, y, bay) {
  if (bay.inline || isEnd(bay)) return;
  const ties = bay.eq.filter(e => (e.type === 'ds' || e.type === 'hyb') && e.bus && !e.link);
  if (!ties.some(e => { const q = bay0.eq.find(v => v.id === e.id); return q && near0(q.x, e.x) && (q.bus || '') !== e.bus; })) return;
  const s0 = standard(y0, bay0), s1 = standard(y, bay), spots = ties.map(e => R2(s1.get(e)));
  const under = e => { const q = bay0.eq.find(v => v.id === e.id); return !q || !q.bus || near0(s0.get(q) ?? 1e9, q.x, 0.6) || [...s0].some(([v, x]) => (v.type === 'ds' || v.type === 'hyb') && v.bus && near0(x, q.x, 0.6)); };
  ties.forEach((e, i) => {
    if (!under(e) || spots.some((s, k) => k !== i && Math.abs(s - spots[i]) < 0.5)) return;
    e.x = spots[i];
  });
}

/* ---- Heights: the high level spans over the busbars, the arresters under their conductors ---- */
function heights(p) {
  const { y0, y, e } = p;
  if (!p.figs && !p.busMoved) return;
  if (e.fig.spanZ == null && y0.fig.spanZ != null) E.raiseSpans(y);
  else if (e.fig.spanZ === y0.fig.spanZ) { const q = clone(y0); E.raiseSpans(q); if (figs(q).spanZ === figs(y0).spanZ) E.raiseSpans(y); }
  const q0 = clone(y0), q = clone(y);
  sizeSwitchgear(q0); sizeSwitchgear(q);
  for (const bay of y.bays) for (const el of bay.eq) {
    if (el.type !== 'sa') continue;
    const at = v => { const b = v.bays.find(k => k.id === bay.id); return b && b.eq.find(k => k.id === el.id); };
    const a = at(y0), a1 = at(q0), b = at(q);
    if (a && a1 && b && same(a.P, a1.P) && !same(b.P, el.P)) el.P = Object.assign({}, el.P, { h: b.P.h });
  }
}

/* ---- Plant at the ends of its bays ----------------------------------------------------------- */
// The frame a bay was laid out with (S0: before the edit), where it stands on the plan
const frameOf = (S, id, off = [0, 0]) => { const B = S && S.bays.find(b => b.id === id); return B ? { origin: [B.F.origin[0] + off[0], B.F.origin[1] + off[1]], yaw: B.F.yaw } : null; };
function plant(X) {
  const { d, was, S0 } = X;
  let S1 = null;
  X.grown = new Set();
  for (const p of X.pairs) for (const bay of p.y.bays) {
    const it = bay.feeds && d.items.find(i => i.id === bay.feeds.item), it0 = it && X.was0.get(it.id);
    if (it && !it0) X.grown.add(it.id);   // (new with its bay: clear of its neighbours, see row)
    // (plant on a diameter's circuit A: as far before the bay's first piece as it stood)
    const ia = bay.feedA && d.items.find(i => i.id === bay.feedA.item), ia0 = ia && X.was0.get(ia.id), b0 = ia0 && p.y0.bays.find(b => b.id === bay.id);
    if (b0 && !X.held.has(ia.id) && (p.rigid || p.figs || p.slid || p.busMoved || !same(b0, bay))) {
      const A0 = bayAxis(p.y0, b0), A1 = bayAxis(p.y, bay), [x, v] = A0.to(ia0.x, ia0.y), first = b => b.eq.reduce((m, e) => Math.min(m, e.x), 0);
      put(ia, A1.out(x + first(bay) - first(b0), v));
      if (!near0(A0.deg, A1.deg)) ia.rot = deg360(R2((ia0.rot || 0) + A1.deg - A0.deg));
    }
    const own = it0 && ownerOf(X.feeds, it), own0 = it0 && ownerOf(X.feeds0, it0);
    if (!own || own.bay !== bay || !own0 || own0.bay.id !== bay.id) continue;
    const bay0 = own0.bay, end = isEnd(bay), end0 = isEnd(bay0);
    if (bay0.col !== bay.col || bay0.side !== bay.side) X.grown.add(it.id);
    if (!p.rigid && !p.figs && !p.slid && !p.busMoved && same(bay0, bay) && same(it0.P, it.P)) continue;
    const F0 = end0 ? frameOf(S0, bay.id, X.off) : null;
    if (end0 && !F0) continue;
    const a0 = bayAxis(p.y0, bay0, F0), [x0, v0] = a0.to(it0.x, it0.y), last0 = lastX(bay0);
    if (Math.abs(v0) > wide(p.y0, bay0) / 2 || x0 <= last0 || x0 > last0 + 60) continue;   // (it stands elsewhere, its cables going round)
    const turn = deg360((it0.rot || 0) - a0.deg), g0 = plantRoom(was, p.y0, it0, turn), g1 = plantRoom(d, p.y, it, turn);
    if (g1.hu > g0.hu + 0.01 || g1.near > g0.near + 0.01) X.grown.add(it.id);
    if (end && !S1) S1 = layoutPlant(d);
    const a1 = bayAxis(p.y, bay, end ? frameOf(S1, bay.id) : null), room = Math.min(x0 - g0.near - last0, 2.5), least = lastX(bay) + room + g1.near;
    if (X.held.has(it.id)) {
      // (moved by the edit: it only keeps clear of what now stands before it)
      const [x, v] = a1.to(it.x, it.y);
      if (p.changed.has(bay.id) && Math.abs(v) <= wide(p.y, bay) / 2 && x > 0 && x < least - 0.01) put(it, a1.out(least, v));
      continue;
    }
    const x = Math.max(x0 - g0.near + g1.near + (p.dx.get(bay.id) || 0), least);
    if (near0(x, x0) && near0(a0.deg, a1.deg) && near0(a0.o[0], a1.o[0]) && near0(a0.o[1], a1.o[1])) continue;
    put(it, a1.out(x, v0));
    if (!near0(a0.deg, a1.deg)) it.rot = deg360(R2(a1.deg + turn));
  }
}

// A barrier fence goes with the bay equipment inside it, by as much as that moved on the whole
function enclosures(X) {
  const { d, S0 } = X, list = S0 ? d.items.filter(it => it.type === 'barrier' && S0.items[it.id] && X.was0.has(it.id) && placeOf(X.was0.get(it.id)) === placeOf(it) && same(X.was0.get(it.id).P, it.P)) : [];
  if (!list.length) return;
  // (a scene's own piece may be the one the edit moved: where it stood is the design before's)
  const S1 = layoutPlant(d), at = (R, x) => R.F.toWorld([x, 0, 0]);
  for (const it of list) {
    const only = { items: { [it.id]: S0.items[it.id] } }, move = [0, 0]; let n = 0;
    for (const [id, R] of Object.entries(S0.els)) {
      const N = S1.els[id], e0 = N && findAny(X.was, id);
      if (!e0 || !behind(only, livePts(R))) continue;
      const a = at(R, e0.el.x), b = at(N, N.el.x); move[0] += b[0] - a[0] - X.off[0]; move[1] += b[1] - a[1] - X.off[1]; n++;
    }
    if (n && Math.hypot(...move) / n > 0.02) put(it, [it.x + move[0] / n, it.y + move[1] / n]);
  }
}
/* What stands beside plant and goes where it goes: a transformer's earthing resistor, a fire wall
   by it; and a bay's kiosk, by its breaker. */
function companions(X) {
  const { d, was, S0 } = X;
  const foot = (w, it) => { try { return itemFoot(layoutItem(w, it).items[it.id]); } catch (e) { return null; } };
  const txs = d.items.filter(it => (isTx(it.type) || twoEnded(it.type)) && X.was0.has(it.id) && (placeOf(X.was0.get(it.id)) !== placeOf(it) || !same(X.was0.get(it.id).P, it.P)));
  let S1 = null;
  const walls = txs.length ? d.items.filter(it => it.type === 'fw' && X.was0.has(it.id) && !X.held.has(it.id)) : [];
  for (const tx of txs) {
    const tx0 = X.was0.get(tx.id), with0 = new Set(besideIds(d, tx).filter(id => besideIds(was, tx0).includes(id)));
    if (walls.length) { const f = foot(was, tx0); for (const w of walls) { const g = f && foot(was, X.was0.get(w.id)); if (g && gapBetween(f, g) < 1.5) with0.add(w.id); } }
    if (!with0.size) continue;
    const yv = d.yards.find(v => v.id === (tx.yard || (d.yards[0] || {}).id)) || d.yards[0], g0 = plantRoom(was, yv, tx0, 0), g1 = plantRoom(d, yv, tx, 0);
    const r0 = (tx0.rot || 0) * D2R, r1 = (tx.rot || 0) * D2R;
    for (const it of d.items) {
      if (!with0.has(it.id) || X.held.has(it.id) || !X.was0.has(it.id)) continue;
      const o = X.was0.get(it.id), dx = o.x - tx0.x, dy = o.y - tx0.y;
      let a = dx * Math.cos(r0) + dy * Math.sin(r0), b = -dx * Math.sin(r0) + dy * Math.cos(r0);
      // (past one of its ends or its sides, it stays as far past as they grow)
      const oa = Math.abs(a) - g0.near, ob = Math.abs(b) - g0.hu;
      if (ob >= oa) b += Math.sign(b) * (g1.hu - g0.hu); else a += Math.sign(a) * (g1.near - g0.near);
      const turn = deg360((tx.rot || 0) - (tx0.rot || 0)), at = (p, q, r) => { put(it, [tx.x + p * Math.cos(r1) - q * Math.sin(r1), tx.y + p * Math.sin(r1) + q * Math.cos(r1)]); it.rot = deg360((o.rot || 0) + turn + r); };
      at(a, b, 0);
      // (turned where it stands: the resistor by the side of it that has room)
      if (turn && X.held.has(tx.id) && (it.type === 'ner' || it.type === 'zig')) {
        const S = S1 || (S1 = layoutPlant(d)), away = [...S.bays.map(q => q.strip), ...d.items.filter(q => q !== it && q !== tx && !isRoute(q) && !PERIMETER.has(q.type) && S.items[q.id]).map(q => itemFoot(S.items[q.id])), ...S.yards.map(q => q.house).filter(Boolean)];
        const clear = () => { const f = foot(d, it); return !f || away.every(q => overlapArea(f, q) < 0.05); };
        if (!clear()) {
          const ea = Math.abs(a) - g1.near, eb = Math.abs(b) - g1.hu, past = Math.max(ea, eb), spots = [[a, -b, 0], [-a, b, 0], [-a, -b, 0], [g1.near + past, 0, 90], [-g1.near - past, 0, 90], [0, g1.hu + past, 0], [0, -g1.hu - past, 0]];
          const ok = spots.some(q => { at(...q); return clear(); });
          if (!ok) at(a, b, 0);
        }
      }
    }
  }
  S1 = null;
  const moved = [];
  for (const it of d.items) {
    if (it.type !== 'kiosk' || !it.bays || !it.bays.length || X.held.has(it.id) || !X.was0.has(it.id)) continue;
    const p = X.pairs.find(q => q.y.bays.some(b => b.id === it.bays[0])), bay = p && p.y.bays.find(b => b.id === it.bays[0]), bay0 = p && p.y0.bays.find(b => b.id === it.bays[0]);
    if (!bay0 || (same(bay0, bay) && !p.rigid && !p.figs && !p.slid)) continue;
    let F0 = null, F1 = null;
    if (bay.inline || isEnd(bay) || isEnd(bay0)) {
      if (!S1) S1 = layoutPlant(d);
      F0 = frameOf(S0, bay.id, X.off); F1 = frameOf(S1, bay.id);
      if (!F0 || !F1) continue;
    }
    const o = X.was0.get(it.id), a0 = bayAxis(p.y0, bay0, F0), a1 = bayAxis(p.y, bay, F1), [x, v] = a0.to(o.x, o.y);
    // (by the breaker nearest it, or, that gone, the piece nearest it)
    const kept = bay0.eq.filter(e => bay.eq.some(q => q.id === e.id)), pool = kept.filter(isBrk).length ? kept.filter(isBrk) : kept;
    const by = pool.sort((a, b) => Math.abs(a.x - x) - Math.abs(b.x - x))[0], on = by && bay.eq.find(q => q.id === by.id);
    // (where a breaker became a hybrid module the kiosks stay by their cable trench: the module has a cabinet of its own)
    const now = bay.eq.some(e => e.type === 'hyb' && bay0.eq.some(v => v.id === e.id && (v.type !== 'hyb' || twoBars(v.P) !== twoBars(e.P)))) ? null : on;
    const w0 = wide(p.y0, bay0), k = wide(p.y, bay) / w0, edge = Math.abs(v) + 0.8 > w0 / 2;   // (between two columns, it stays between them)
    const q = a1.out(x + (now ? now.x - by.x : 0), edge && !bay.inline ? v * k : v);
    if (Math.hypot(q[0] - o.x, q[1] - o.y) < 0.006 && near0(a0.deg, a1.deg)) continue;
    put(it, q);
    if (!near0(a0.deg, a1.deg)) it.rot = deg360(R2((o.rot || 0) + a1.deg - a0.deg));
    moved.push([it, a1, x + (now ? now.x - by.x : 0), edge && !bay.inline ? v * k : v]);
  }
  // (one that came down on another's place, a bay beside it having its own there: along the bay from
  // it, or by the bay's other edge)
  for (const [it, a, x, v] of moved) {
    const others = d.items.filter(o => o !== it && !isRoute(o) && !PERIMETER.has(o.type)).map(o => [o, foot(d, o)]).filter(o => o[1]);
    const clear = () => { const f = foot(d, it); return !f || others.every(o => overlapArea(f, o[1]) < 0.01); };
    if (clear()) continue;
    if (![1.6, -1.6, 3.2, -3.2].some(dx => { put(it, a.out(x + dx, v)); return clear(); }) && ![0, 1.6, -1.6].some(dx => { put(it, a.out(x + dx, -v)); return clear(); })) put(it, a.out(x, v));
  }
}
// Transformers that grew, or stand closer in narrower bays, moved apart along the busbars
function row(X) {
  for (const p of X.pairs) {
    const narrower = p.y.bays.some(b => { const o = p.y0.bays.find(v => v.id === b.id); return o && !b.inline && !isEnd(b) && wide(p.y, b) < wide(p.y0, o) - 0.005; });
    if (!narrower && !X.grown.size) continue;
    const at = new Map(p.y.bays.map(b => [b.id, b.col]));
    p.spread = spreadRow(X.d, p.y, X.feeds, A => narrower || X.grown.has(A.it.id));
    if (p.spread) for (const b of p.y.bays) if (at.get(b.id) !== b.col) p.changed.add(b.id);
  }
}

/* ---- The site round the yards ---------------------------------------------------------------- */
/* What a yard takes up in its own frame: its bays, with the plant at their ends. lo, hi: [u, s]. */
function reach(d, y, feeds) {
  const c = figs(y), G = colGrid(y, c), F = frame(y), lo = [Infinity, 0], hi = [-Infinity, 0];
  const take = (u0, u1, s0, s1) => { lo[0] = Math.min(lo[0], u0); hi[0] = Math.max(hi[0], u1); lo[1] = Math.min(lo[1], s0); hi[1] = Math.max(hi[1], s1); };
  const cols = y.bays.filter(b => !isEnd(b)).flatMap(b => [b.col, b.col + (b.inline ? b.span || 1 : 1)]), c0 = cols.length ? Math.min(...cols) : 0, c1 = cols.length ? Math.max(...cols) : 0;
  for (const b of y.bays) {
    if (b.inline) { take(G.edge(b.col), G.edge(b.col + (b.span || 1)), 0, 0); continue; }
    const xs = b.eq.flatMap(e => { const l = Math.max(1, lenOf(c, e.type, e.P)) / 2; return [e.x - l, e.x + l]; }), x0 = Math.min(0, ...xs), x1 = Math.max(0, ...xs);
    if (isEnd(b)) { if (b.end < 0) take(G.edge(c0) - x1, G.edge(c0), 0, 0); else take(G.edge(c1), G.edge(c1) + x1, 0, 0); }
    else take(G.edge(b.col), G.edge(b.col + 1), b.side > 0 ? x0 : -x1, b.side > 0 ? x1 : -x0);
    const it = b.feeds && d.items.find(i => i.id === b.feeds.item), own = it && ownerOf(feeds, it);
    if (!own || own.bay !== b) continue;
    const k = F.G.legOf(b.col), [u, s] = F.on(k, it.x, it.y), g = plantRoom(d, y, it, deg360((it.rot || 0) - F.deg(k)));
    if (Math.abs(u - G.mid(b.col)) < 3 * c.W || isEnd(b)) take(u - g.far, u + g.far, s - g.hu, s + g.hu);
  }
  return isFinite(lo[0]) ? { lo, hi } : null;
}
// The outline of a thing on the site that is not of this yard, as points
function outline(X, o) {
  if (o.buses) {
    if (!isIndoor(o)) { const r = reach(X.d, o, X.feeds), F = frame(o); return r ? [[0, 0], [1, 0], [1, 1], [0, 1]].map(([i, j]) => F.w(i ? r.hi[0] : r.lo[0], j ? r.hi[1] : r.lo[1])) : null; }
    const yi = X.S0 && X.S0.yards.find(v => v.id === o.id), y0 = X.was.yards.find(v => v.id === o.id);
    return yi && yi.house && y0 ? yi.house.map(v => [v[0] + X.off[0] - y0.x + o.x, v[1] + X.off[1] - y0.y + o.y]) : null;
  }
  try { return itemFoot(layoutItem(X.d, o).items[o.id]); } catch (e) { return null; }
}
const PAST = 4;   // what stands nearer than this past a yard keeps its distance as the yard grows
function site(X) {
  const { d } = X, top = X.pairs.slice().sort((a, b) => b.y.kv - a.y.kv);
  if (!top.length) return;
  const hv = top[0], at = [hv.y.x, hv.y.y];
  for (const p of top) {
    const r0 = p.reach0, r1 = reach(d, p.y, X.feeds);
    if (r0 && r1) sheet(X, p, r0, r1);
    else if (r1) p.grew = true;
    if (p !== hv || !p.rigid) for (const q of top) if (q !== p && q.y.kv < p.y.kv && !stands(X, q.y)) inLine(X, p, q);
  }
  // (the highest voltage yard stays where it was, the rest moving about it, but for the fence and what
  // goes with it: the yard did not push that out)
  const dx = at[0] - hv.y.x, dy = at[1] - hv.y.y;
  if (Math.abs(dx) > 0.004 || Math.abs(dy) > 0.004) for (const v of [...d.yards, ...d.items.filter(i => !X.line.has(i.id))]) { v.x = R2(v.x + dx); v.y = R2(v.y + dy); }
}
/* The ground round a yard, stretched as it grew: what stood past it on a side that grew moves out as
   far (less the room there was to spare), a road's end past it with it, so a road across the edge
   gets longer; between its columns, as the columns went. */
function sheet(X, p, r0, r1) {
  const { d } = X, y = p.y, F = frame(y);
  const map = columns(p);
  const grow = [[0, 1, r1.hi[0] - r0.hi[0]], [0, -1, r0.lo[0] - r1.lo[0]], [1, 1, r1.hi[1] - r0.hi[1]], [1, -1, r0.lo[1] - r1.lo[1]]];
  if (!map && grow.every(g => g[2] < 0.01)) return;
  p.grew = grow.some(g => g[2] >= 0.01);
  const loose = d.items.filter(it => !X.yardOf.has(it.id) && X.was0.has(it.id) && !X.held.has(it.id) && !X.line.has(it.id));
  const things = [];
  for (const o of [...d.yards.filter(v => v !== y && !stands(X, v) && X.was.yards.some(q => q.id === v.id)), ...loose.filter(it => !isRoute(it))]) {
    const at = outline(X, o) || [], leg = at.length ? F.leg(at.reduce((a, v) => a + v[0], 0) / at.length, at.reduce((a, v) => a + v[1], 0) / at.length) : 0, pts = at.map(v => F.on(leg, v[0], v[1]));
    if (!pts.length) continue;
    things.push({ o, leg, lo: [0, 1].map(k => Math.min(...pts.map(v => v[k]))), hi: [0, 1].map(k => Math.max(...pts.map(v => v[k]))), go: [0, 0] });
  }
  // (a resistor past the side that grew, its transformer in a bay that did not: across the road from
  // it, and it goes with the road)
  for (const tx of d.items) if (isTx(tx.type) && X.yardOf.get(tx.id) === y.id) for (const it of beside(d, tx)) {
    const o = X.was0.get(it.id), t0 = X.was0.get(tx.id);
    if (!o || !t0 || placeOf(o) !== placeOf(it) || placeOf(t0) !== placeOf(tx) || !same(t0.P, tx.P)) continue;
    const leg = F.leg(it.x, it.y), pts = (outline(X, it) || []).map(v => F.on(leg, v[0], v[1]));
    if (pts.length) things.push({ o: it, by: tx, leg, lo: [0, 1].map(k => Math.min(...pts.map(v => v[k]))), hi: [0, 1].map(k => Math.max(...pts.map(v => v[k]))), go: [0, 0] });
  }
  for (const it of loose.filter(isRoute)) things.push({ o: it, route: endsOf(it).map(v => F.us(v[0], v[1])), hw: ((it.P && +it.P.W) || (it.type === 'road' ? 4.5 : 0.9)) / 2, go: [[0, 0], [0, 0]] });
  const box = t => t.route ? { lo: [0, 1].map(k => Math.min(t.route[0][k], t.route[1][k]) - t.hw), hi: [0, 1].map(k => Math.max(t.route[0][k], t.route[1][k]) + t.hw) } : t;
  for (const [k, sg, dg] of grow) {
    if (dg < 0.01) continue;
    const e0 = sg > 0 ? r0.hi[k] : -r0.lo[k], j = 1 - k;
    // How near the nearest thing past that side stands, along the yard
    let room = Infinity;
    for (const t of things) {
      const b = box(t), a = sg > 0 ? b.lo[k] : -b.hi[k];
      if (t.by || WATCH.has(t.o.type) || a < e0 - 0.3 || b.hi[j] < r1.lo[j] - 1 || b.lo[j] > r1.hi[j] + 1) continue;
      room = Math.min(room, Math.max(0, a - e0));
    }
    if (room === Infinity) continue;
    const edge = sg > 0 ? r0.hi[0] : r0.lo[0], cols = k === 0 && map ? Math.max(0, sg * (map(edge) - edge)) : 0;   // (as far as the columns went)
    const by = cols + Math.max(0, dg - cols - Math.max(0, room - PAST));
    if (by < 0.01) continue;
    for (const t of things) {
      if (t.by && k === 0) continue;
      if (t.route) t.route.forEach((v, i) => { if (sg * v[k] > e0 - 0.05) t.go[i][k] = sg * by; });
      else if (sg * (t.lo[k] + t.hi[k]) / 2 > e0) t.go[k] = sg * by;
    }
  }
  if (map) for (const t of things) {
    if (t.route) t.route.forEach((v, i) => { if (v[0] > r0.lo[0] && v[0] < r0.hi[0]) t.go[i][0] = map(v[0]) - v[0]; });
    else if (!t.o.buses && !t.by) { const u = (t.lo[0] + t.hi[0]) / 2; if (u > r0.lo[0] && u < r0.hi[0]) t.go[0] = map(u) - u; }
  }
  // (but never out of reach of the transformer it earths, while there is clear ground where it stood or
  // a step along from it)
  const stay = t => {
    const g = F.d(t.go[0], t.go[1], t.leg), f = outline(X, t.o), T = outline(X, t.by);
    if (!f || !T || gapBetween(f.map(v => [v[0] + g[0], v[1] + g[1]]), T) <= NEAR_NER) return null;
    return [0, 0.5, -0.5, 1, -1, 1.5, -1.5, 2, -2, 3, -3].find(du => !things.some(q => {
      if (q === t || q.by && !du) return false;
      const a = q.route ? q.route.map((v, i) => [v[0] + q.go[i][0], v[1] + q.go[i][1]]) : null;
      return [0, 1].every(k => {
        const lo = a ? Math.min(a[0][k], a[1][k]) - q.hw : q.lo[k] + (q.by ? 0 : q.go[k]), hi = a ? Math.max(a[0][k], a[1][k]) + q.hw : q.hi[k] + (q.by ? 0 : q.go[k]), u = k ? 0 : du;
        return lo < t.hi[k] + u + 0.3 && hi > t.lo[k] + u - 0.3;
      });
    }));
  };
  for (const t of things) if (t.by && !near0(t.go[1], 0)) { const u = stay(t); if (u != null) t.go = [u, 0]; }
  for (const t of things) {
    if (t.route) {
      if (t.go.every(g => near0(g[0], 0) && near0(g[1], 0))) continue;
      const [a, b] = t.route.map((v, i) => F.w(v[0] + t.go[i][0], v[1] + t.go[i][1]));
      if (Math.hypot(a[0] - b[0], a[1] - b[1]) > 0.5) setEnds(t.o, a, b);
      continue;
    }
    if (near0(t.go[0], 0) && near0(t.go[1], 0)) continue;
    const g = F.d(t.go[0], t.go[1], t.leg);
    if (t.o.buses) carry(X, t.o, g[0], g[1]); else { t.o.x = R2(t.o.x + g[0]); t.o.y = R2(t.o.y + g[1]); }
  }
}
// Where a place along the busbars went as the bays got wider or moved along, their order the same
function columns(p) {
  const pts = [], G0 = colGrid(p.y0), G1 = colGrid(p.y);
  for (const b0 of p.y0.bays) {
    const b = p.y.bays.find(v => v.id === b0.id);
    if (!b || isEnd(b) || isEnd(b0)) continue;
    pts.push([G0.edge(b0.col), G1.edge(b.col)], [G0.edge(b0.col + (b0.inline ? b0.span || 1 : 1)), G1.edge(b.col + (b.inline ? b.span || 1 : 1))]);
  }
  pts.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (!pts.length || pts.every(([a, b]) => near0(a, b, 0.01)) || pts.some((v, i) => i && v[1] < pts[i - 1][1] - 0.01)) return null;
  return u => {
    if (u <= pts[0][0]) return u + pts[0][1] - pts[0][0];
    for (let i = 1; i < pts.length; i++) if (u <= pts[i][0]) { const [a, b] = [pts[i - 1], pts[i]]; return b[0] - a[0] < 1e-6 ? b[1] : a[1] + (b[1] - a[1]) * (u - a[0]) / (b[0] - a[0]); }
    const z = pts[pts.length - 1];
    return u + z[1] - z[0];
  };
}
/* A lower voltage yard's incomers in line with their transformers (q: the yard, p: the one the
   transformers stand by), as far off them as they were: the yard moves along with the first,
   columns go in before the next where it moved further, and an incomer whose transformer took
   another place takes the column in line with it. */
function inLine(X, p, q) {
  const { d } = X, y = q.y, y0 = q.y0;
  if (((y.rot - p.y.rot) % 180 + 180) % 180 !== 0 || deg360(y.rot - p.y.rot) !== deg360(y0.rot - p.y0.rot)) return;
  const F0 = frame(y0), G0 = colGrid(y0), W = () => figs(y).W, list = [];
  for (const b of y.bays) {
    const b0 = y0.bays.find(v => v.id === b.id), it = b0 && b.feeds && isLow(b.feeds.w) && X.yardOf.get(b.feeds.item) === p.y.id && d.items.find(i => i.id === b.feeds.item), it0 = it && X.was0.get(it.id);
    if (!it0 || !same(b0.feeds, b.feeds) || isEnd(b) || isEnd(b0) || b.inline) continue;
    const off0 = F0.us(it0.x, it0.y)[0] - G0.mid(b0.col);
    if (Math.abs(off0) <= G0.w(b0.col)) list.push({ b, b0, it, off0 });
  }
  if (!list.length) return;
  const off = v => frame(y).us(v.it.x, v.it.y)[0] - colGrid(y).mid(v.b.col) - v.off0;
  if (list.every(v => Math.abs(off(v)) < 0.03)) return;
  // (an incomer the edit itself moved along its own yard is the reader's)
  if (list.some(v => v.b.col !== v.b0.col) && near0(figs(p.y0).W, figs(p.y).W)) return;
  list.sort((a, b) => a.b.col - b.b.col);
  if (list.every(v => Math.abs(off(v)) >= 0.03)) { const g = frame(y).d(off(list[0]), 0); carry(X, y, g[0], g[1]); }
  for (const v of list) {
    const k = Math.round(off(v) / W());
    if (!k) continue;
    const kept = list.every((a, i) => !i || a.b.col + Math.round(off(a) / W()) > list[i - 1].b.col + Math.round(off(list[i - 1]) / W()));
    const before = new Map(d.items.map(i => [i.id, placeOf(i)]));
    if (kept && k > 0) E.shiftCols(d, y, v.b.col, k);
    else if (v.b.col + k >= 0) { E.moveBay(d, v.b.id, v.b.col + k, v.b.side); }
    q.shifted = true;
    follow(X, q, before);
  }
}
// After columns moved by this pass: the kiosks and resistors of the bays that went go with them
function follow(X, q, before) {
  for (const it of X.d.items) if (before.has(it.id) && before.get(it.id) !== placeOf(it)) X.held.add(it.id);
  companions(X);
}

/* Plant moved onto something loose on the site (a mast, a building): that moves on past it. */
function clearOf(X) {
  const { d, was } = X;
  const foot = (w, it) => { try { return itemFoot(layoutItem(w, it).items[it.id]); } catch (e) { return null; } };
  const moved = d.items.filter(it => X.yardOf.has(it.id) && it.type !== 'kiosk' && X.was0.has(it.id) && (placeOf(X.was0.get(it.id)) !== placeOf(it) || !same(X.was0.get(it.id).P, it.P)));
  if (!moved.length) return;
  const loose = d.items.filter(it => !X.yardOf.has(it.id) && !isRoute(it) && !X.line.has(it.id) && !WATCH.has(it.type) && it.type !== 'duct' && it.type !== 'fw' && X.was0.has(it.id) && !X.held.has(it.id));
  for (const a of moved) {
    const fa = foot(d, a), own = ownerOf(X.feeds, a);
    if (!fa || !own) continue;
    const r = (own.y.rot + (own.bay.side > 0 ? 90 : -90)) * D2R, ax = [Math.cos(r), Math.sin(r)], along = f => f.map(v => v[0] * ax[0] + v[1] * ax[1]);
    for (const b of loose) {
      let fb = foot(d, b);
      if (!fb || overlapArea(fa, fb) <= 0.05 || overlapArea(foot(was, X.was0.get(a.id)), foot(was, X.was0.get(b.id))) > 0.05) continue;
      const k = Math.max(...along(fa)) - Math.min(...along(fb)) + 1;
      b.x = R2(b.x + ax[0] * k); b.y = R2(b.y + ax[1] * k);
    }
  }
}

/* A conductor's ends are on their connection points wherever those went: its bends go with them. */
function wires(X, out) {
  if (wiresOf(X.d).some(w => w.pts) && X.S0) for (const id of carryWires(X.d, X.was, X.S0, layoutPlant(X.d), X.off)) out.add(id);
}
