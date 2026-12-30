/* From the design (plain JSON) to the scene every view draws: primitives in site coordinates
   (x east, y north, z up, metres), each owned by the element, bay, bus or item it belongs to,
   plus the conductors the bays route between their equipment and what the checks need.

   Frames. A yard has its own (u along the busbars, s across them), turned by rot about its
   origin. A bay sits at a column of the yard (centre u = (col + 0.5) W) and runs out from the
   busbars along s, on side +1 or -1; inside it, x is the distance along the bay and y the offset
   across it, where the phases are. An inline bay (a bus section) runs along u instead, at its
   busbar, with the busbar's phases. A bay at an end of its busbar (bay.end, 1 past its last column
   or -1 before its first) runs on along u from that end, in line with the busbar: its phases line
   up with the busbar's, and its first disconnector takes the busbar's end as a bus section does.

   Routing, phase by phase, walking a bay's equipment in order of x:
     series (breaker, CT, disconnector, line trap)  the run enters at the terminal nearer the
                                                     busbar and leaves at the other
     tied to a busbar (el.bus)                       on the diagonal under its busbar, each pole
                                                     with a plumb dropper from its own phase;
                                                     two such in a row are in parallel (a double
                                                     busbar bay's two bus disconnectors)
     linked (el.link.from)                           a high-level span from the line side of
                                                     another element: a breaker-and-a-half tee, a
                                                     coupler's return, a transfer bypass
     shunt (VT, CVT, arrester, earthing switch)     looped in on its top terminal when the run
                                                     passes it, else teed up to the span over it
     end (gantry, cable sealing end)                 where the run leaves the bay: a downlead to
                                                     the line's dead end on the gantry
     bay.feeds                                       on to a transformer's bushings (HV), or by
                                                     cable below ground (LV, or a cable box)     */

import { DEFS, resolveParams, stateTag } from './library.js';
import { analyse } from './net.js';
import { figs, isEnd, isFree, feedsOf, colGrid, bayFigs, ground, allBays, freeAt } from './model.js';
import { isTx, isOily, isLow, twoEnded, ratio, ratings } from './windings.js';
import { safety, ratingsOf } from './classes.js';
import { Geo, place, xf, span, strained, arch, hang, roundedRun, roundPole, downleadPath, mapMv, sub, len } from './geo.js';
import { supportIns, portalFrame, gantryCw, portalCw, girderD, baseW, strainLen, strainString, pier, latColumn, bundleN, BUNDLE_SP, bundleParts, tubularAt, bundleSag, bundleClamp } from './parts/structures.js';
import { dress, landOn, outside } from './parts/leads.js';
import { columnPlates, beamPlates, girderPlates, hangPlate } from './parts/number-plates.js';
import { cvtDims } from './parts/instr.js';
import { HANGER } from './parts/disconnector.js';
import { onPhase } from './parts/line.js';
import { pickMesh, gridGeom, connectEarth } from './earth.js';
import { isPoly, landOf, fenceOf, offset, sdist, edgeNear, centroid } from './plot.js';
import { fenceLoop, segsOf, gatesOf, mainGate, rawGate, groundWays, paving, drainOf, isSecurity } from './perimeter.js';
import { buildLines, lineRoutes } from './lines.js';
import { buildWires, nearestOnBus } from './conductors.js';
import { busAt } from './connect.js';
import { fitGround, pitSize } from './ground.js';
import { isIndoor, buildIndoor, hallOf } from './indoor.js';
import { built, placed as put, nameOf, again, kept } from './keep.js';
import { mirrors } from './round.js';
import { sealingEnds, cableWays } from './cableends.js';
import { stringFall } from './parts/line-gantry.js';
import { busBehind } from './hybrid.js';

const D2R = Math.PI / 180, r3 = v => Math.round(v * 1000) / 1000;

// During automatic placement only the arrangement geometry is needed.
export function layout(d, { drawingOnly = false, includeSite = true, pins = null } = {}) {
  const S = { drawingOnly, prims: [], labels: [], bays: [], yards: [], els: {}, items: {}, wires: {}, conds: [], buses: {}, spans: {}, site: null, portals: [], legs: new Set(), ewTips: [], earthwires: [], pins, spanAt: [], ends: [] };
  S.net = analyse(d);   // how the road and trench pieces join (net.js)
  S.peaks = !(d.site && d.site.peaks === false);   // the portals carry earthwire peaks
  S.ewLink = !!(d.site && d.site.ewLink);     // earthwires strung from structure to structure
  S.ewNone = !S.ewLink && !!(d.site && d.site.ew === 'none');   // none but those run by hand
  S.strung = strungOn(d);
  S.tl = includeSite && !!(d.draw && d.draw.tl);  // the lines and cables outside the fence drawn
  // ...and how they, the bunds, the buildings and the gate meet (ground.js)
  S.fit = fitGround(d, S.net, it => resolveParams(DEFS[it.type], it.P, itemCtx(d, it)), it => madeOf(S, d, it).b.out);
  // (the fence, its gates, the lights and the cameras go with the site, not with the plant)
  for (const it of d.items) if (includeSite || !isSecurity(it)) buildItem(S, d, it);
  S.mirrors = mirrors(d);   // (the bays on the load side of a phase-shifting transformer: round.js)
  for (const y of d.yards) buildYard(S, d, y);
  const rows = pins ? null : portalRows(S);
  if (rows) return layout(d, { drawingOnly, includeSite, pins: rows });
  buildWires(S, d, (it, on) => buildItem(S, d, it, on));   // the conductors run by hand, from connection point to connection point
  bondEarthwires(S);
  if (drawingOnly) S.plantCount = S.prims.length;   // the preview stops before the fence and earth grid
  if (includeSite) { buildSite(S, d); connectEarth(S); }
  if (S.tl) buildLines(S);
  // Where each line goes, for the bays that say where their line comes from (bay.entry)
  S.routes = includeSite ? lineRoutes(S, d) : [];
  if (!drawingOnly) again(S.prims);   // what came out as it was is the same object (keep.js)
  return S;
}

/* What is run by hand to the points where a circuit leaves the site: line, the gantries and towers with
   an overhead span on them, cable the sealing ends with a cable, ew the pieces with a shield wire.
   What each would show of it by itself (a stub of line, a string aimed at no tower) is left out. A
   tower among them is strung once the yards stand (conductors.js stringTowers, through buildItem). */
function strungOn(d) {
  const out = { line: new Set(), cable: new Set(), ew: new Set() };
  for (const w of d.wires || []) for (const e of [w.a, w.b]) if (e && e.o) {
    const k = (w.P && w.P.kind) || 'cond';
    if (k === 'ew') out.ew.add(e.o);
    else if (['end', 'c1', 'c2', 'l1', 'l2'].includes(e.t) && (k === 'line' || k === 'cond')) out.line.add(e.o);
    else if ((e.t === 'end' || e.t === 'cab') && k === 'cable') out.cable.add(e.o);
  }
  return out;
}

// A yard's own place [u, s, z] on the site, round the bends of its busbars
const yardXf = G => p => [...G.at(p[0], p[1]), p[2] || 0];

/* ---- Items ------------------------------------------------------------------------------- */
function itemCtx(d, it) {
  const y = (it.yard && d.yards.find(v => v.id === it.yard)) || d.yards[0];
  return y ? figs(y) : Object.assign({ kv: 132, Um: 145, spanZ: 11.5 }, ratingsOf(145));
}
// Use the original trench coordinates for every exposed section so that
// side-wall openings and corner trims stay registered with adjoining routes.
function crossedTrench(P, net) {
  const prims = [], half = P.L / 2;
  const bank = resolveParams(DEFS.duct, { n: P.W >= 1.1 ? 6 : 4 }, {});
  // (a road that only touches the route's end takes no ducts)
  const ducts = net.ducts.filter(([a, b]) => b - a >= 0.05);
  // Covers lifted off are lifted in the longest section only
  const cuts = [-half, ...ducts.flat(), half], most = P.open ? Math.max(...cuts.map((x, i) => (i % 2 ? x - cuts[i - 1] : 0))) : 0;
  let run = 0, start = -half;
  function section(stop) {
    if (stop - start < 0.05) return;
    const ends = [
      start === -half ? net.ends[0] : { kind: 'duct', trim: start + half },
      stop === half ? net.ends[1] : { kind: 'duct', trim: half - stop },
    ];
    const part = DEFS.trench.build(stop - start < most ? { ...P, open: 0 } : P, { net: { ends, gaps: net.gaps } });
    prims.push(...part.prims);
    run += part.run;
  }
  for (const [a, b] of ducts) {
    section(a);
    const duct = DEFS.duct.build({ ...bank, L: b - a });
    prims.push(...place(duct.prims, [(a + b) / 2, 0, 0], 0));
    start = b;
  }
  section(half);
  return { prims, term: {}, nolabel: !run || P.tag === 'off', run };
}

// What a component built, and the same without what only the 3D view shows, for a layout made to measure
const whole = (out, live) => ({ out, live });
const flat = b => b.flat || (b.flat = Object.assign({}, b.out, { prims: b.out.prims.filter(q => !q.only3d) }));

// on: how the lines on a tower bear on it, { approach, away, strung }
function madeOf(S, d, it, on) {
  const defn = DEFS[it.type], c = itemCtx(d, it);
  const P = resolveParams(defn, it.P, c);
  const net = S.net && S.net[it.id], fit = S.fit && S.fit[it.id];
  const b = built('i|' + it.type + '|' + JSON.stringify(P) + '|' + nameOf(c) + '|' + (net ? JSON.stringify(net) : '') + (fit ? JSON.stringify(fit) : '') + (on ? JSON.stringify(on) : ''),
    () => whole(net?.ducts?.length ? crossedTrench(P, net) : defn.build(P, { c, net, ...fit, ...on })));
  return { defn, c, P, b };
}
const BARE = { strung: { sub: true, line: true } };
function buildItem(S, d, it, on) {
  // (a tower with a line on it: where its points are for now, and drawn once they are strung)
  const later = !on && it.type === 'tower' && S.strung && ['line', 'cable', 'ew'].some(k => S.strung[k].has(it.id));
  const { defn, c, P, b } = madeOf(S, d, it, later ? BARE : on);
  const out = S.drawingOnly ? flat(b) : b.out;
  const yaw = (it.rot || 0) * D2R, W = xf([it.x, it.y, 0], yaw);
  const layer = it.type === 'road' || it.type === 'trench' || it.type === 'duct' || isSecurity(it) ? 'site' : it.type === 'bld' || it.type === 'kiosk' ? 'bld' : 'item';
  if (!later) for (const p of put(b, (S.drawingOnly ? '|d|' : '|') + it.id + '|' + it.x + '|' + it.y + '|' + yaw, () => place(out.prims, [it.x, it.y, 0], yaw, it.id, layer))) S.prims.push(p);
  const term = {};
  for (const k of Object.keys(out.term || {})) if (out.term[k].length) term[k] = Array.isArray(out.term[k][0]) ? out.term[k].map(W) : W(out.term[k]);
  S.items[it.id] = { item: it, defn, P, c, term, out, toWorld: W, yaw };
  if (later) return;
  const tk = S.drawingOnly ? 'top0' : 'top', top = b[tk] == null ? b[tk] = out.prims.length ? Math.max(...out.prims.map(topZ)) : 0 : b[tk];
  if (!out.nolabel) S.labels.push({ o: it.id, text: it.desig || defn.desig, sub: itemSub(it, defn, P), at: [it.x, it.y, top], kind: 'item' });
  for (const l of out.labels || []) S.labels.push({ o: it.id, text: l.text, at: W(l.at), kind: 'el' });   // room names in a building
}
/* One item laid out on its own, as it would be: a drag's preview of a size or a turn draws it
   without laying out the whole design again. A placement pass can also append
   a standalone item to its trial scene before any roads or trenches are laid. */
export function layoutItem(d, it, S = { prims: [], labels: [], items: {}, net: null }) {
  buildItem(S, d, it);
  return S;
}
/* Some of the road and trench pieces laid out as they join the rest of the network, the network
   worked out afresh: the live preview while a piece is drawn or an end dragged shows the real
   bends, fillets and kerbs it would make, not a plain band. */
export function layoutRoutes(d, ids, net) {
  const S = { prims: [], labels: [], items: {}, net: net || analyse(d) }, want = new Set(ids);
  for (const it of d.items) if (want.has(it.id)) buildItem(S, d, it);
  return S;
}
function itemSub(it, defn, P) {
  if (isTx(it.type)) return ratings(it.type, P) + ' MVA ' + ratio(it.type, P) + ' kV';
  if (it.type === 'pst') return P.mva + ' MVA ' + P.hv + ' kV ±' + P.ang + '°';
  if (it.type === 'reactor') return P.mvar + ' Mvar ' + P.hv + ' kV';
  if (it.type === 'capbank') return P.mvar + ' Mvar';
  if (it.type === 'syncon') return P.mvar + ' Mvar ' + P.hv + ' kV';
  if (it.type === 'hfilter') return P.mvar + ' Mvar ' + P.hv + ' kV';
  if (it.type === 'statcom') return '±' + P.mvar + ' Mvar ' + P.hv + ' kV';
  if (it.type === 'bld') return P.label;
  if (it.type === 'mast') return P.h + ' m';
  if (it.type === 'nwall') return P.H + ' m';
  if (isSecurity(it)) return P.H + ' m';
  if (it.type === 'gab') return P.hv + ' kV';
  if (it.type === 'kiosk') return '';   // its designation says enough on a crowded yard
  return defn.short;
}
export function topZ(p) {
  if (p.k === 'box') return p.c[2] + p.s[2] / 2;
  if (p.k === 'cyl' || p.k === 'ins') return Math.max(p.p[2], p.p[2] + p.a[2] * p.len) + (Math.abs(p.a[2]) < 0.9 ? p.r : 0);
  if (p.k === 'ring') return p.c[2] + p.r + (p.a ? p.R * Math.sqrt(Math.max(0, 1 - p.a[2] ** 2)) : 0);
  if (p.k === 'sph') return p.c[2] + p.r;
  if (p.k === 'lat') return Math.max(p.p[2], p.q[2]) + (Math.abs(p.p[2] - p.q[2]) < 0.1 ? p.w / 2 : 0);
  if (p.k === 'tube') return Math.max(...p.pts.map(v => v[2])) + p.r;
  if (p.k === 'slab') return p.z0 + p.h;
  return 0;
}

/* ---- Yards ------------------------------------------------------------------------------- */
function bayFrame(yard, c, bay, busMap, G) {
  const gr = G.gr, buses = Object.values(busMap).map(b => b.bus);
  let O, phi, ph, W, k = 0;
  const own = bayFigs(yard, bay, c);
  // (at an end of its busbar, as it is laid out: phase k in line with the busbar's phase k)
  const B = isEnd(bay) ? busMap[bay.bus] || Object.values(busMap)[0] : null;
  if (isFree(bay)) {
    // On its own: where it was put, in the yard's own axes
    const f = freeAt(yard, bay), o = [f.p[0], f.p[1], 0], yaw = f.deg * D2R;
    return { O: [bay.free.u, bay.free.s], phi: bay.free.rot * D2R, ph: [-own.p, 0, own.p], W: own.W, origin: o, yaw, toWorld: xf(o, yaw), inline: false, end: 0, free: true };
  }
  if (bay.inline) {
    const bus = buses.find(b => b.id === bay.bus) || buses[0] || { s: 0 };
    k = G.legOf(bay.col); O = [gr.edge(bay.col), bus.s]; phi = 0; { const v = c.busType === 'stacked' ? c.p : c.bp; ph = [-v, 0, v]; W = 2 * v + 3; }
  } else if (B) {
    k = bay.end > 0 ? B.k1 : B.k0; O = [bay.end > 0 ? B.u1 : B.u0, B.s]; phi = bay.end > 0 ? 0 : Math.PI; ph = [-own.p, 0, own.p].map(v => v * bay.end); W = own.W;
  } else {
    k = G.legOf(bay.col); O = [gr.mid(bay.col), 0]; phi = bay.side > 0 ? Math.PI / 2 : -Math.PI / 2; ph = [-own.p, 0, own.p]; W = gr.w(bay.col);
  }
  const o = [...G.at(O[0], O[1], k), 0];
  const yaw = G.deg(k) * D2R + phi;
  return { O, phi, ph, W, origin: o, yaw, toWorld: xf(o, yaw), inline: !!bay.inline, end: B ? bay.end : 0, leg: k };
}

// What a cable goes round: the plant and the buildings, and the bays of every yard
function between(S, d) {
  const out = [];
  for (const R of Object.values(S.items)) {
    const b = R.out.bund || R.out.foot;
    const h = ['statcom', 'syncon'].includes(R.item.type) ? [R.out.foot.x, R.out.foot.y] : R.out.bund ? [b.bx, b.by] : ['bld', 'capbank', 'hfilter'].includes(R.item.type) ? (b ? [b.x, b.y] : [R.P.L / 2, R.P.W / 2]) : null;
    const [ax, ay] = R.item.type !== 'syncon' && b && b.at || [0, 0];   // (a condenser's outline has its transformer's bund in it)
    if (h && h.every(v => v > 0)) out.push([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(s => R.toWorld([ax + s[0] * h[0], ay + s[1] * h[1], 0])));
  }
  for (const y of d.yards) {
    if (isIndoor(y)) { out.push(hallOf(d, y)); continue; }
    const cy = figs(y), Gy = ground(y), map = Object.fromEntries(y.buses.map(b => [b.id, { bus: b, k0: 0, k1: 0, u0: 0, u1: 0, s: b.s }]));
    for (const b of allBays(y)) {
      if (b.inline || isEnd(b) || !b.eq.length) continue;
      const f = bayFrame(y, cy, b, map, Gy), xs = [0, ...b.eq.map(q => q.x)], x0 = Math.min(...xs) - 1, x1 = Math.max(...xs) + 1;
      out.push([[x0, -1], [x1, -1], [x1, 1], [x0, 1]].map(p => f.toWorld([p[0], p[1] * f.W / 2, 0])));
    }
  }
  return out;
}

function busZ(c, bus) { return bus.z != null ? bus.z : c.busZ; }
function busType(yard, bus) { return yard.busType === 'stacked' ? 'stacked' : yard.busType === 'rack' ? 'tubular' : bus.type || yard.busType || 'strung'; }

function buildYard(S, d, yard) {
  if (isIndoor(yard)) return buildIndoor(S, d, yard, { between: () => between(S, d) });   // a switchboard in its building (indoor.js)
  const c = figs(yard), sf = safety(yard);
  const cols = yard.bays.filter(b => !b.inline && !isEnd(b)).map(b => b.col);
  const inl = yard.bays.filter(b => b.inline);
  const minC = cols.length ? Math.min(...cols) : 0, maxC = cols.length ? Math.max(...cols) : 0;
  const gr = colGrid(yard, c), G = ground(yard, gr), yx = yardXf(G), yinfo = { id: yard.id, yard, c, sf, gr, G, buses: [], minC, maxC };
  S.yards.push(yinfo);

  // Busbars first: the bays drop onto them.
  for (const bus of yard.buses) {
    // (the columns at its two ends, whose bays its end supports stand clear of)
    const i0 = bus.from != null ? bus.from : minC, i1 = bus.to != null ? bus.to : maxC, cE = [gr.c(i0), gr.c(i1)];
    let u0 = gr.edge(i0), u1 = gr.edge(i1 + 1);
    // A section bay's ends meet the busbars either side of it: a strung busbar ends at its portal
    // short of the section, a tube runs into the section's column (tubeEnd)
    const tEnd = k => tubeEnd(cE[k], sf, busZ(c, bus) - c.tube / 2 - 0.15 - c.ins).end;
    for (const b of inl) {
      const a = gr.edge(b.col), e = gr.edge(b.col + (b.span || 1));
      // (past the boundary where the last bay hangs a pantograph's contact from the busbar, so the
      // section's lead has the conductor beside the dead end to itself)
      const past = u => { const n = yard.bays.filter(v => !v.inline && !isEnd(v)).sort((p, q) => Math.abs(gr.edge(p.col) + gr.c(p.col).W / 2 - u) - Math.abs(gr.edge(q.col) + gr.c(q.col).W / 2 - u))[0]; return n && n.eq.some(v => v.type === 'ds' && v.bus === bus.id && v.P && v.P.variant === 'pg') ? 0.2 : -0.4; };
      if (Math.abs(u1 - a) < c.W) u1 = a + (busType(yard, bus) === 'tubular' ? tEnd(1) : past(a));
      if (Math.abs(u0 - e) < c.W) u0 = e - (busType(yard, bus) === 'tubular' ? tEnd(0) : past(e));
    }
    // (the bus section between two of them taken out: a tube's end stands as it did beside it)
    if (busType(yard, bus) === 'tubular') {
      if (bus.to != null && Math.abs(u1 - gr.edge(bus.to + 1)) < 1e-6 && yard.buses.some(b => b !== bus && b.from > bus.to && Math.abs(b.s - bus.s) < 0.01)) u1 += tEnd(1);
      if (bus.from != null && Math.abs(u0 - gr.edge(bus.from)) < 1e-6 && yard.buses.some(b => b !== bus && b.to < bus.from && Math.abs(b.s - bus.s) < 0.01)) u0 -= tEnd(0);
    }
    if (u1 - u0 < 2) u1 = u0 + 2;
    // (the ends of it a bay takes, in line with it: a tube runs on into them as into a bus section)
    const taken = yard.bays.filter(b => isEnd(b) && (b.bus === bus.id || (bus === yard.buses[0] && !yard.buses.some(v => v.id === b.bus)))).map(b => b.end);
    if (busType(yard, bus) === 'tubular') {
      const e = k => tubeFreeEnd(cE[k], sf, busZ(c, bus) - c.tube / 2 - 0.15 - c.ins).end;
      if (taken.includes(-1) && bus.from == null) u0 -= e(0);
      if (taken.includes(1) && bus.to == null) u1 += e(1);
    }
    yinfo.buses.push(buildBus(S, yard, c, sf, bus, u0, u1, taken, G, cE, [G.legOf(i0), G.legOf(i1)]));
  }
  const busMap = {};
  for (const b of yinfo.buses) busMap[b.id] = b;
  S.tops = gantryTops(yard, c, busMap, G);
  for (const bay of allBays(yard)) buildBay(S, d, yard, bayFigs(yard, bay, c), sf, bay, busMap, G);
  if (yard.busType === 'rack') buildRack(S, yard, c, yinfo, G);
  shareLegs(S, yard);
  stringEarthwires(S, yard);
  // Yard title over its first busbar end, or else beside the busbars' ends: the drawing takes
  // the first of these spots that is clear of bays and plant.
  const b0 = yinfo.buses[0];
  const at = b0 ? yx([b0.u0 - 2, b0.s + 3 * c.bp, 0]) : yx([0, 0, 0]);
  const alts = [];
  if (b0) {
    const ss = yinfo.buses.map(b => b.s), sMax = Math.max(...ss), sMin = Math.min(...ss), uEnd = Math.max(...yinfo.buses.map(b => b.u1));
    alts.push({ at: yx([b0.u0 - 3, sMax + 4, 0]), anchor: 'end' }, { at: yx([b0.u0 - 3, sMin - 3, 0]), anchor: 'end' },
      { at: yx([uEnd + 3, sMax + 4, 0]), anchor: 'start' }, { at: yx([uEnd + 3, sMin - 3, 0]), anchor: 'start' });
  }
  S.labels.push({ o: yard.id, text: yard.name, at, kind: 'yard', alts });
}

const OFF = c => c.busType === 'stacked' ? [0, 0, 0] : [-c.bp, 0, c.bp];

/* A tubular busbar's supports: a tapered lattice pedestal when the insulator's foot stands above
   6.5 m, else a steel tube; hw is its half width as the clearance sweep reads it. An end support
   stands tubeInset in from the tube's end. Where the busbar stops at a bus section the tube runs
   0.65 m into the section's column, or further where that would bring its end support within N of
   the last bay's outer phase (the outer conductor of a bundle, from 300 kV), the support with it:
   tubeEnd gives, from the column's edge, the support (sup, negative back in the bay's column) and
   the tube's end. The Quick Builder stands the section's disconnectors past both. */
const tubeSupportW = zs => Math.max(0.9, Math.round(zs / 9 * 20) / 20);
const tubeInset = (c, sf) => Math.min(0.15 * c.W, sf.N / 1000 + 0.55);
export function tubeEnd(c, sf, zs = c.busZ - c.tube / 2 - 0.15 - c.ins) {
  const N = sf.N / 1000, hw = zs > 6.5 ? tubeSupportW(zs) / 2 : 0.09 + 0.012 * zs, inset = tubeInset(c, sf);
  const bh = bundleN(c.Um) > 1 ? BUNDLE_SP / 2 : 0;
  const sup = Math.round((c.p + bh - c.W / 2 + N + hw + 0.1) * 1000) / 1000;
  if (sup <= 0.65 - inset) return { hw, sup: 0.65 - inset, end: 0.65 };
  // Moved: the tube runs far enough past it that the riser off its end (a bundle too) drops N
  // clear of the steel
  return { hw, sup, end: Math.round((sup + Math.max(inset, hw + N + bh + 0.15)) * 1000) / 1000 };
}

/* A tube's end that a bay takes, in line with the busbar (bay.end): as at a bus section, the tube
   runs on past its last column (tubeEnd's end) and its last support stands where a section's would
   (tubeEnd's sup), so the riser down to the bay's disconnector keeps N from the support's steel.
   end: past the column's edge; sup: from the tube's end, negative (inward). */
export function tubeFreeEnd(c, sf, zs = c.busZ - c.tube / 2 - 0.15 - c.ins) {
  const t = tubeEnd(c, sf, zs);
  return { hw: t.hw, end: t.end, sup: Math.round((t.sup - t.end) * 1000) / 1000 };
}

/* A busbar: its conductors and the steel that carries them.
   Strung: lattice portals (A-frame columns on piers, a lattice girder) at both ends and at bay
   boundaries no more than about two bays apart. Each span is strained between portals on strain
   strings off the girder's bottom chord; at an intermediate portal a jumper loops under the
   girder, N clear of it. Unless the masts are to cover the
   busbars alone (site.peaks false), the columns carry earthwire peaks and shield wires run the
   length of the busbar (IEEE 998).
   Tubular: the tube on station post insulators with clamps, one support per phase on a steel
   pedestal (tubular, or lattice when tall), at the ends and at bay boundaries. */
function buildBus(S, yard, c, sf, bus, U0, U1, taken, G, cW, [k0, k1]) {
  const gr = G.gr, z = busZ(c, bus), type = busType(yard, bus), off = OFF(c), yx = yardXf(G);
  const phases = off.map(() => []), N = sf.N / 1000, legs = [];
  // Straight, one leg; where the yard bends, a leg each side, joined phase by phase across the corner
  for (let k = k0; k <= k1; k++) legs.push({ k, g: new Geo(), u0: k === k0 ? U0 : G.legs[k].u0, u1: k === k1 ? U1 : G.legs[k].u1, first: k === k0, last: k === k1,
    cE: [k === k0 ? cW[0] : gr.c(G.legs[k].col), k === k1 ? cW[1] : gr.c(G.legs[k + 1].col - 1)] });
  const at = (k, p) => [...G.at(p[0], p[1], k), p[2]], put = q => S.prims.push(Object.assign(q, { o: bus.id, L: 'bus', yardId: yard.id }));
  let legOff = 0.7, legGap = c.ins + 0.15;
  // Stations: the two ends, and bay boundaries so no gap exceeds gmax (every one with no gmax)
  const stations = ({ u0, u1, cE }, gmax) => {
    const cand = [];
    for (let j = gr.at(u0); gr.edge(j) <= u1 - 0.6 * cE[1].W + 1e-6; j++) if (gr.edge(j) >= u0 + 0.6 * cE[0].W - 1e-6) cand.push(gr.edge(j));
    if (!gmax) return [u0, ...cand, u1];
    // As few stations as keep every gap within gmax, each the boundary nearest an even split
    const n = Math.max(1, Math.ceil((u1 - u0) / gmax - 1e-6)), xs = [u0];
    for (let i = 1; i < n && cand.length; i++) {
      const tgt = u0 + (u1 - u0) * i / n;
      const best = cand.filter(u => u > xs[xs.length - 1] + 1e-6).sort((a, b) => Math.abs(a - tgt) - Math.abs(b - tgt))[0];
      if (best != null) xs.push(best);
    }
    xs.push(u1);
    return xs;
  };
  if (type === 'tubular') {
    const r = c.tube / 2, hc = 0.15, zs = z - r - hc - c.ins, ir = { r: 0.095 + 0.028 * c.ins, rc: 0.045 + 0.013 * c.ins };
    // Where along leg k a place s across the busbars meets the next leg's
    const mitre = (k, s) => G.legs[k].u1 + G.legs[k].run - s * Math.tan((G.deg(k + 1) - G.deg(k)) / 2 * D2R);
    // One phase's support: its footing and steel, its insulator and the clamp that holds the tube
    const rack = yard.busType === 'rack', post = (g, u, s, fixed) => {
      if (rack) { /* on the rack's cross beam (buildRack) */ } else if (zs > 6.5) {
        // A tall support: a tapered lattice pedestal
        const wb = tubeSupportW(zs), z0 = pier(g, u, s, wb + 0.4, wb + 0.4);
        latColumn(g, u, s, z0, zs - 0.03, wb, 0.5, wb, 'z');
      } else {
        const rp = 0.09 + 0.012 * zs, z0 = pier(g, u, s, 0.75, 0.75);
        g.cyl(u, s, z0, rp, zs - z0 - 0.03, 'steel', Math.max(0.08, rp * 0.7));
      }
      g.box(u, s, zs - 0.03, 0.45, 0.45, 0.03, 'steel');
      g.ins(u, s, zs, c.ins, ir.r, ir.rc);
      // Tube clamp: a base on the insulator's top fitting and a saddle round the tube
      g.box(u, s, zs + c.ins, 0.26, 0.2, 0.05, 'alu');
      g.box(u, s, zs + c.ins + 0.05, Math.max(0.2, c.tube * 1.6), Math.max(0.12, c.tube + 0.06), hc - 0.05 + r * 0.6, 'alu');
      // The support nearest the middle holds the tube (a fixed clamp, bolted down); the others let
      // it slide along as it warms (a longer clamp on a slotted base plate)
      if (fixed) {
        for (const dy of [-1, 1]) g.cyl(u + 0.07, s + dy * (c.tube / 2 + 0.03), zs + c.ins + 0.05 + hc - 0.05 + r * 0.6, 0.012, 0.03, 'steel');
      } else g.box(u, s, zs + c.ins + 0.03, Math.max(0.4, c.tube * 3), Math.max(0.2, c.tube + 0.1), 0.03, 'alu');
    };
    // (round a corner the tube is mitred, a bend of its own to each phase)
    // (an end a bay takes: the tube runs on past the lead that meets it, so the clamp is on the tube
    // and the shield or cap is past it)
    const ball = c.Um >= 245 ? Math.max(0.15, c.tube * 0.9) : 0, over = [bus.from != null || taken.includes(-1), bus.to != null || taken.includes(1)].map(v => (v ? ball + 0.15 : 0));
    if (legs.length === 1) off.forEach((o, i) => { const s = bus.s + o; legs[0].g.tube([[U0 - over[0], s, z], [U1 + over[1], s, z]], r, 'alu').phase = i; });
    off.forEach((o, i) => {
      const s = bus.s + o;
      for (const { k, u0, u1, last } of legs) {
        phases[i].push(at(k, [u0, s, z]), at(k, [u1, s, z]));
        if (!last) phases[i].push(at(k, [mitre(k, s), s, z]));
      }
      if (legs.length > 1) put({ k: 'tube', pts: [at(k0, [U0 - over[0], s, z]), ...phases[i].slice(1, -1), at(k1, [U1 + over[1], s, z])], r, m: 'alu', phase: i });
    });
    for (const leg of legs) {
      const { k, g, u0, u1, cE, first, last } = leg;
      // Keep standards on bay boundaries, outside the diagonal disconnectors.
      // The tube projects past the end clamps. Long spans need a mechanical check. Beside a bus
      // section the end support keeps N from the last bay's outer phase (tubeEnd).
      const endInset = cE.map(v => tubeInset(v, sf)), te = cE.map(v => tubeEnd(v, sf, zs));
      // (an end a bay takes, in line with the busbar: its last support set in, clear of the riser)
      const fe = cE.map(v => tubeFreeEnd(v, sf, zs)), t0 = first && taken.includes(-1) && bus.from == null ? -fe[0].sup : 0.15, t1 = last && taken.includes(1) && bus.to == null ? -fe[1].sup : 0.15;
      const us = stations(leg).map((u, i, a) => rack ? u : (i === 0 && !first) || (i === a.length - 1 && !last) ? u : i === 0 ? (bus.from != null ? Math.max(u + endInset[0], gr.edge(bus.from) - te[0].sup) : u + t0)
        : i === a.length - 1 ? (bus.to != null ? Math.min(u - endInset[1], gr.edge(bus.to + 1) + te[1].sup) : u - t1) : u);
      const fixedGap = us.length > 1 ? Math.min(...us.slice(1).map((v, i) => Math.abs(v - (u0 + u1) / 2)).concat(Math.abs(us[0] - (u0 + u1) / 2))) + 0.01 : 1e9;
      for (const u of us) for (const o of off) post(g, u, bus.s + o, Math.abs(u - (u0 + u1) / 2) <= fixedGap);
      // Its phases on the supports at the ends and on some between, its name under the middle one's
      if (!rack) us.forEach((u, i) => {
        const end = i === 0 || i === us.length - 1, tall = zs > 6.5, rp = 0.09 + 0.012 * zs, r1 = Math.max(0.08, rp * 0.7), wb = tubeSupportW(zs);
        if (end || i % MARKED === 0) off.forEach((o, ph) => columnPlates(g, { x: u, y: bus.s + o, h: zs, style: tall ? 'lattice' : 'tube', half: tall ? v => (wb + (0.5 - wb) * (v - 0.33) / (zs - 0.36)) / 2 : v => rp + (r1 - rp) * v / zs, wy: tall ? wb : 0 }, ph, { under: end && ph === 1 ? BUS_BOARD : null }));
      });
      // (at a corner far from the supports either side of it, one under each phase's own bend)
      if (!last && 2 * G.legs[k].run > 0.6 * c.W) for (const o of off) post(g, mitre(k, bus.s + o), bus.s + o, true);
      // Expansion joints: a braided flexible connector in the tube about every 40 m, with a collar at
      // each end (the damping cable runs inside the tube and shows nowhere)
      const nj = Math.floor((u1 - u0) / 40);
      for (let i = 1; i <= nj; i++) {
        const uj = u0 + (u1 - u0) * i / (nj + 1), us1 = us.reduce((b, v) => Math.abs(v - uj) < Math.abs(b - uj) ? v : b, us[0]) + 1.2;
        for (const o of off) {
          const s = bus.s + o;
          g.cylAx([us1 - 0.3, s, z], [us1 + 0.3, s, z], r * 1.22, 'cond');
          for (const d of [-0.32, 0.32]) g.cylAx([us1 + d - 0.03, s, z], [us1 + d + 0.03, s, z], r * 1.35, 'alu');
        }
      }
      // End fittings: a corona shield from 245 kV, else an end cap
      for (const [w, u] of [first ? [-1, u0 - over[0]] : null, last ? [1, u1 + over[1]] : null].filter(Boolean)) for (const o of off) {
        if (ball) g.sph(u, bus.s + o, z, ball, 'alu');
        else g.cylAx([u, bus.s + o, z], [u + w * 0.04, bus.s + o, z], r * 1.05, 'alu');
      }
    }
    legGap = c.ins + hc;
  } else if (type === 'stacked') {
    ({ legOff, legGap } = stackedBus(yard, c, bus, z, legs, stations, phases, at, put));
  } else {
    const cw = portalCw(c.Um), gd = girderD(c.Um);
    const zBot = z + 0.12, wb = baseW(cw, zBot + gd);
    for (const leg of legs) leg.xs = stations(leg, 2.2 * c.W);
    // Where the bays' phases meet the busbar: a bundle's spacers and the strings' ends stand clear of there
    const meets = legs.flatMap(({ k }) => yard.bays.filter(b => !b.inline && !isEnd(b) && G.legOf(b.col) === k).flatMap(b => [-1, 0, 1].map(v => [k, gr.edge(b.col) + bayFigs(yard, b, c).W / 2 + v * bayFigs(yard, b, c).p])));
    // Strings shortened only where a span is too short to take two at full length
    const gapMin = Math.min(...legs.flatMap(({ xs }) => xs.slice(1).map((u, i) => u - xs[i])));
    // or where the bays are close (a diameter's), so that what lands on the outer phase lands on the
    // conductor and not on its dead end: the same discs with shorter fittings (and room for a second lead
    // beside it where the busbar's end is taken, by a bus section or a bay in line)
    const face = tubularAt(c.Um) ? 0.2 : cw / 2, held = [bus.from != null || taken.includes(-1), bus.to != null || taken.includes(1)];
    const room = Math.min(...legs.flatMap(({ k, xs, first, last }) => xs.flatMap((u, i) => meets.filter(q => q[0] === k).map(q => Math.abs(q[1] - u) - face - ((!i && first && held[0]) || (i === xs.length - 1 && last && held[1]) ? 1.15 : 0.7)))));
    const strL = Math.max(0.6, Math.min(strainLen(c.Um), (gapMin - cw) / 2 - 0.6, Math.max(N + 0.35, room)));
    const busy = s => { const Q = meets.map(([k, u]) => (legs.length === 1 ? [u, s] : at(k, [u, s, 0]))); return p => Q.some(q => Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.55); };
    // Portal legs far enough out that the outer phase keeps N to the steel
    legOff = Math.max(1.8, N + cw / 2 + 0.5); legGap = legOff - cw / 2;
    // (out to the columns of the beams the bays carry overhead, where those are a little farther: one row of columns)
    const beams = yard.bays.filter(b => !b.free && !b.inline && !isEnd(b)).flatMap(b => b.eq.filter(e => e.P && e.P.support === 'beam').map(e => b.side * e.x - bus.s)), out = sg => Math.max(legOff, ...beams.map(s => s * sg - c.bp).filter(v => v > legOff && v < legOff + 1.5));
    const sa = bus.s - c.bp - out(-1), sb = bus.s + c.bp + out(1);
    const peak = !S.peaks ? 0 : Math.round((2 + c.Um / 200) * 10) / 10;
    const tips = [];
    // (an end a bay takes, in line with the busbar: its portal's legs N clear of that bay's phases too,
    // where they stand wider than the busbar's)
    const wide = Math.max(0, ...yard.bays.filter(b => isEnd(b)).map(b => bayFigs(yard, b, c).p - c.bp), c.p - c.bp);
    for (const { k, g, xs, first, last } of legs) for (const [i, u] of xs.entries()) {
      // (and one at a corner, which the conductors pass at half the bend)
      const turn = i === 0 && !first ? k : i === xs.length - 1 && !last ? k + 1 : 0;
      const w = turn ? legOff * (1 / Math.cos((G.deg(turn) - G.deg(turn - 1)) / 2 * D2R) - 1) + 0.05 : (first && i === 0 && taken.includes(-1)) || (last && i === xs.length - 1 && taken.includes(1)) ? wide : 0;
      const fr = portalFrame(g, u, sa - w, sb + w, { zBot, gd, cw, wb, peak, colBr: c.Um >= 245 ? 'x' : 'z', tube: tubularAt(c.Um) });
      tips.push(fr.tips.map(p => at(k, p)));
      portalPlates(g, u, zBot, c.Um, off.map(o => bus.s + o), i === 0 || i === xs.length - 1 ? 'bus' : null);
    }
    // Shield wires along the busbar, peak to peak (each peak a connection point for one run by hand)
    if (peak > 0) tips.forEach((t, i) => { if (t.length > 1) S.ewTips.push({ yardId: yard.id, o: bus.id, sid: bus.id + '@' + i, pts: t }); });
    if (peak > 0 && tips.length > 1 && !S.ewNone) S.shieldWires = true;
    if (peak > 0 && tips.length > 1 && !S.ewNone) for (const j of [0, 1]) {
      const pts = [];
      for (let i = 0; i < tips.length - 1; i++) { const seg = span(tips[i][j], tips[i + 1][j], 0.01, 8); if (i) seg.shift(); pts.push(...seg); }
      put({ k: 'tube', pts, r: 0.006, m: 'steelw' });
    }
    const fa = tubularAt(c.Um) ? 0.2 : cw / 2;   // strings start at the girder's face
    off.forEach((o, ph) => {
      const s = bus.s + o;
      // String ends (the conductor's dead-end clamps), station by station: along the busbar, and at a
      // corner towards the same phase on the next leg
      const string = (u, dir) => {
        if (!dir) return null;
        const f = fa / Math.max(0.5, Math.abs(dir[0]));
        return [[u + dir[0] * f, s + dir[1] * f, zBot + 0.05], [u + dir[0] * (f + strL), s + dir[1] * (f + strL), z]];
      };
      const round = (leg, u, to, v) => {
        if (!to) return null;
        const q = G.on(leg.k, ...at(to.k, [v, s, z])), L = Math.hypot(q[0] - u, q[1] - s);
        return [(q[0] - u) / L, (q[1] - s) / L];
      };
      const runs = legs.map((leg, n) => leg.xs.map((u, i) => ({
        L: string(u, i > 0 ? [-1, 0] : round(leg, u, legs[n - 1], leg.u0)),
        R: string(u, i < leg.xs.length - 1 ? [1, 0] : round(leg, u, legs[n + 1], leg.u1)),
      })));
      // Each span and the strings at its ends hang as one (geo.js strained); between legs, across the corner
      const spans = runs.map((ends, n) => ends.map((E, i) => {
        const next = ends[i + 1], m = !next && runs[n + 1] ? n + 1 : n, T = next || (m > n && runs[m][0]), q = (j, p) => (m === n ? p : at(legs[j].k, p));
        if (!T || !E.R || !T.L) return null;
        const H = strained(q(n, E.R[0]), q(n, E.R[1]), q(m, T.L[1]), q(m, T.L[0]), 0.05, 12);
        E.R[1][2] = H.e[2]; T.L[1][2] = H.f[2];
        return H.pts;
      }));
      runs.forEach((ends, n) => {
        const { g, k, last } = legs[n], pts = [];
        for (const E of ends) {
          if (E.L) strainString(g, E.L[0], E.L[1], c.Um, 'glass', true);
          if (E.R) strainString(g, E.R[0], E.R[1], c.Um, 'glass', true);
        }
        ends.forEach((E, i) => {
          if (E.L && E.R) {
            // Jumper under portal i: a loop deep enough that it passes the girder's faces N + 0.1 m
            // below its bottom chord
            const a = E.L[1], b = E.R[1], h = b[0] - a[0], tf = strL / h, za = (a[2] + b[2]) / 2, D = Math.max(0.12 * h, (za - 2 * z + zBot + N + 0.1) / (4 * tf * (1 - tf)));
            if (i === 0) pts.push(a);
            for (let j = 1; j < 12; j++) { const t = j / 12; pts.push([a[0] + h * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t - 4 * D * t * (1 - t)]); }
          }
          if (i < ends.length - 1) pts.push(...spans[n][i]);
          else if (E.R) pts.push(E.R[1]);
        });
        // (each conductor of a bundle has a dead end of its own on the string's yoke: strainString)
        if (legs.length === 1) for (const q of bundleParts(pts, bundleN(c.Um), c.cond / 2, { busy: busy(s) })) g.add({ ...q, phase: ph });
        phases[ph].push(...pts.map(p => at(k, p)));
        // (across the corner to the next leg's first string)
        if (!last) phases[ph].push(...spans[n][ends.length - 1].slice(1, -1));
      });
      if (legs.length > 1) for (const q of bundleParts(phases[ph], bundleN(c.Um), c.cond / 2, { busy: busy(bus.s + off[ph]) })) put({ ...q, phase: ph });
    });
  }
  // Phase marks in plan at both ends: L1 one tick across the phase, L2 two, L3 three
  if (type !== 'stacked') for (const [leg, u] of [[legs[0], U0 - 1.2], [legs[legs.length - 1], U1 + 1.2]]) off.forEach((o, k) => {
    for (let i = 0; i <= k; i++) { const uu = u + (u < (U0 + U1) / 2 ? -1 : 1) * 0.55 * i; leg.g.tube([[uu, bus.s + o - 0.45, z], [uu, bus.s + o + 0.45, z]], 0.01, 'sym').planOnly = 1; }
  });
  for (const { k, g } of legs) for (const p of place(g.p, [...G.legs[k].O, 0], G.deg(k) * D2R, bus.id, 'bus')) S.prims.push(Object.assign(p, { yardId: yard.id }));
  const info = { id: bus.id, bus, yardId: yard.id, s: bus.s, u0: U0, u1: U1, k0, k1, z, type, phases, yx, legOff, legGap, taken: bus.from != null || bus.to != null || taken.length > 0 };
  S.buses[bus.id] = info;
  S.labels.push({ o: bus.id, text: bus.name, at: at(k0, [U0 - 1.5, bus.s, z]), kind: 'bus' });
  return info;
}

// A busbar's name board on a column at eye level, and every how many of its supports its phases are marked on
const BUS_BOARD = ['bus', 0.6, 0.2], MARKED = 3;
/* The plates on a girder that takes strings, at x along the bay or the busbar: the phases at ph, and the
   name board of what hangs on it. */
const portalPlates = (g, x, zBot, Um, ph, board, tube = tubularAt(Um)) => {
  const gd = girderD(Um);
  girderPlates(g, { x, face: tube ? 0.2 : portalCw(Um) / 2, zBot, d: tube ? Math.max(0.45, gd * 0.7) : gd, bars: !tube, ph, board });
};

/* One steel frame over the bays, as an open medium voltage rack is built: columns on every column line
   of the bays, a cross beam on them under the busbars' insulators and one at each height a piece of
   the bays stands at overhead, and ties along the busbars. Nothing of it stands inside a bay. */
function buildRack(S, yard, c, yinfo, G) {
  if (!yinfo.buses.length) return;
  const gr = G.gr, zs = Math.min(...yinfo.buses.map(b => b.z)) - c.tube / 2 - 0.15 - c.ins, up = new Set(), ss = yinfo.buses.flatMap(b => [b.s - c.bp - 0.25, b.s + c.bp + 0.25]);
  for (const R of Object.values(S.els)) if (R.yard === yard && !R.bay.free && !R.bay.inline && !isEnd(R.bay) && (R.P.support === 'beam' || (R.el.type === 'cse' && R.P.support === 'common')) && R.P.supH > 0) { up.add(Math.round(((R.el.type === 'cse' ? Math.max(0.6, R.P.supH - 1.3) : R.P.supH) - 0.12) * 20) / 20); for (const e of [-1, 1]) ss.push(R.bay.side * (R.el.x + e * (R.len / 2 + 0.1))); }
  const s0 = Math.min(...ss), s1 = Math.max(...ss), n = Math.max(1, Math.ceil((s1 - s0) / 3.6)), at = Array.from({ length: n + 1 }, (_, i) => s0 + (s1 - s0) * i / n);
  // (each line of columns between the outer two moved to where no piece of a bay has its foundation)
  const own = new Set(yard.bays.map(b => b.id)), feet = S.prims.filter(q => !q.foot && q.k === 'box' && q.m === 'conc' && q.c[2] - q.s[2] / 2 < 0.4 && (own.has(q.o) || (S.els[q.o] && S.els[q.o].yard === yard))).map(q => [G.us(q.c[0], q.c[1])[1], Math.max(q.s[0], q.s[1]) / 2 + 0.25 + 0.21]);
  for (let i = 1; i < n; i++) for (let d = 0; d < 1.7; d += 0.05) { const v = [at[i] - d, at[i] + d].find(s => feet.every(q => Math.abs(q[0] - s) >= q[1])); if (v != null) { at[i] = v; break; } }
  const i0 = Math.min(...yinfo.buses.map(b => gr.at(b.u0 + 0.01))), i1 = Math.max(...yinfo.buses.map(b => gr.at(b.u1 - 0.01))), w = 0.16, bd = 0.2, g = new Map(), of = k => { if (!g.has(k)) g.set(k, new Geo()); return g.get(k); };
  for (let i = i0; i <= i1 + 1; i++) {
    const k = G.legOf(Math.min(i, i1)), q = of(k), u = gr.edge(i);
    for (const s of at) {
      const z0 = pier(q, u, s, 0.5, 0.5);
      q.box(u, s, z0, 0.3, 0.3, 0.02, 'steel'); q.box(u, s, z0 + 0.02, w, w, zs - 0.03 - z0 - 0.02, 'steel');
      if (i <= i1) { const v = gr.edge(i + 1); q.box((u + v) / 2, s, zs - 0.03 - bd / 2 - 0.06, v - u - w, 0.1, 0.12, 'steel'); }
    }
    q.box(u, (s0 + s1) / 2, zs - 0.03 - bd, 0.14, s1 - s0, bd, 'steel');
    // (the phases of each busbar on the beam under its insulators, off it as far as the columns' faces, with its name at the ends)
    const end = i === i0 || i === i1 + 1;
    if (end || (i - i0) % MARKED === 0) for (const b of yinfo.buses) if (u > b.u0 - 0.5 && u < b.u1 + 0.5) beamPlates(q, [[u - 0.07, -1], [u + 0.07, 1]], OFF(c).map(o => b.s + o), zs - 0.03 - bd / 2, bd - 0.02, { off: 0.02, big: 0.15, beside: end && ['bus', 0.45, 0.15, { bus: b.id }] });
    for (const z of up) if (z < zs - bd - 0.2) q.box(u, (s0 + s1) / 2, z - 0.14, 0.12, s1 - s0, 0.14, 'steel');
  }
  const o = yinfo.buses[0].id;
  for (const [k, q] of g) for (const p of place(q.p, [...G.legs[k].O, 0], G.deg(k) * D2R, o, 'bus')) S.prims.push(Object.assign(p, { yardId: yard.id }));
}

/* A beam across a bay (parts/common.js overBeam) stands on the columns already there: the busbar's portals,
   a line gantry's or a span portal's, or the next bay's beam, in the same place to within HALF_LEG. */
const HALF_LEG = 0.55;
function shareLegs(S, yard) {
  const feet = new Map(), stand = [], pad = q => q.k === 'box' && q.m === 'conc' && q.c[2] - q.s[2] / 2 < 0.4, bays = new Set(yard.bays.map(b => b.id));
  for (const q of S.prims) {
    const R = S.els[q.o];
    if (q.foot && R && R.yard === yard) { const k = q.o + q.foot, f = feet.get(k) || { all: [] }; feet.set(k, f); f.all.push(q); if (pad(q)) f.at = q.c; if (q.k === 'lat' || q.k === 'cyl') f.h = Math.max(f.h || 0, q.k === 'lat' ? q.q[2] : q.p[2] + q.len); }
    else if (pad(q) && (q.yardId === yard.id || bays.has(q.o) || (R && R.yard === yard && R.el.type === 'gantry'))) stand.push(q.c);
  }
  if (!feet.size) return;
  const gone = new Set(), near = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < HALF_LEG;
  for (const f of [...feet.values()].filter(f => f.at).sort((a, b) => (b.h || 0) - (a.h || 0))) if (stand.some(p => near(p, f.at))) f.all.forEach(q => gone.add(q)); else stand.push(f.at);
  if (gone.size) S.prims = S.prims.filter(q => !gone.has(q));
}

/* A busbar with its phases one above another: strung conductors in one upright plane, L1 at the top,
   dead-ended on steel poles at its two ends and held on others at bay boundaries no more than about
   four bays apart. The poles stand to the side the bays are on, a clearance off the conductors, with
   an arm to each phase: a line post at a pole in between, a strain string's bracket at an end or a
   corner. The bays come up to it from the side. */
function stackedBus(yard, c, bus, z, legs, stations, phases, at, put) {
  const zs = [z + c.bv, z, z - c.bv], tied = yard.bays.filter(b => !b.inline && !isEnd(b)).flatMap(b => b.eq.filter(e => e.bus === bus.id && !e.link).map(e => b.side * e.x - bus.s));
  const sg = tied.reduce((a, v) => a + Math.sign(v), 0) < 0 ? -1 : 1, sp = bus.s + sg * c.arm, top = zs[0] + 0.45, r0 = 0.12 + 0.011 * top, r1 = r0 * 0.55, rAt = v => r0 + (r1 - r0) * v / top;
  const strL = Math.max(0.6, Math.min(strainLen(c.Um), 0.2 * c.W + 0.4)), ir = { r: 0.075 + 0.025 * c.ins, rc: 0.04 + 0.012 * c.ins };
  for (const { k, g, ...leg } of legs) {
    const us = stations(leg, 4.4 * c.W), n = us.length - 1;
    us.forEach((u, i) => {
      const end = !i || i === n, z0 = pier(g, u, sp, 2.6 * r0 + 0.5, 2.6 * r0 + 0.5);
      g.cyl(u, sp, z0, r0 * 1.6, 0.04, 'steel');
      g.cyl(u, sp, z0 + 0.04, r0, top - z0 - 0.04, 'steel', r1);
      // Each phase's plate on the pole beside its arm, the busbar's name at eye level on the end ones
      for (const [ph, v] of zs.entries()) for (const s of [-1, 1]) hangPlate(g, u + s * (rAt(v) - 0.02), u + s * (rAt(v) + 0.014), sp, v, s, ['phase', 0.225, 0.225], { ph });
      if (end) columnPlates(g, { x: u, y: sp, h: top, half: rAt }, null, { under: BUS_BOARD });
      for (const v of zs) {
        const face = [u, sp - sg * rAt(v) * 0.9, v], to = [u, bus.s, v];
        if (end) { g.cylAx(face, to, 0.055, 'steel'); continue; }
        g.insAx(face, [u, bus.s + sg * 0.06, v], ir.r, ir.rc);
        g.box(u, bus.s, v - 0.06, 0.24, 0.14, 0.12, 'alu');
      }
    });
    zs.forEach((v, ph) => {
      const P = u => [u, bus.s, v], e0 = P(us[0] + strL), e1 = P(us[n] - strL), hold = [e0, ...us.slice(1, -1).map(P), e1], pts = [];
      strainString(g, P(us[0]), e0, c.Um, 'glass', true); strainString(g, P(us[n]), e1, c.Um, 'glass', true);
      for (let i = 1; i < hold.length; i++) { const q = span(hold[i - 1], hold[i], 0.008, 10); if (i > 1) q.shift(); pts.push(...q); }
      if (legs.length === 1) for (const q of bundleParts(pts, bundleN(c.Um), c.cond / 2, { busy: () => false })) g.add({ ...q, phase: ph });
      phases[ph].push(...pts.map(p => at(k, p)));
    });
  }
  // (round a corner, a jumper from one leg's dead end to the next one's)
  if (legs.length > 1) phases.forEach((pts, ph) => { for (const q of bundleParts(pts, bundleN(c.Um), c.cond / 2, { busy: () => false })) put({ ...q, phase: ph }); });
  return { legOff: c.arm, legGap: c.arm - r0 };
}

/* A bay: its equipment in order of x, then its conductors phase by phase.

   How the conductors run, as on a utility's bay section:
     droppers       a bus disconnector under a busbar is set out on the diagonal, each pole with
                    its busbar side terminal straight under its own busbar phase, so every
                    dropper falls plumb from a T-clamp on that phase to the terminal of the same
                    phase (the diagonal arrangement for wire and tubular busbars)
     jumpers        from terminal to terminal along the bay at terminal height, flexible with a
                    small sag, or aluminium tube where the yard's busbars are tubular; shunt
                    equipment in the run (VT, CVT, arrester) is looped in on its top terminal
     downleads      from the dead end of a line on its gantry, under the beam with N to the steel
     spans          high level, strung on tension strings between portals that stand clear of the
                    busbars' steel, with plumb downleads teed off the span to each terminal
     transformer    HV by flexible connection to the bushings, never below H; an LV winding (or
                    any winding with a cable box) by cable: a sealing end at the bay, the cable
                    down below ground and along to the transformer                                */

export const selectorOffset = sf => sf.N / 1000 + 0.65;
/* A bay's own conductors, each a run from one of its connection points to another, are named by the
   two (e12.b>e14.a, bus:u3>e12.a, tee>e15.t). bay.runs says what the designer changed about one:
   { off } taken out (routed by hand, or left open), { k } flexible or tube, { d } its diameter, mm,
   { n } conductors a phase, { spec } its make. */
export const jumperRadius = c => Math.max(0.04, c.tube * 0.4);

/* The portals of the high level spans of bays side by side share their columns where they stand in
   one row. One that would come down a step out of the row, on its neighbour's footing, goes out to
   the row, its span as much longer. Gives where those stand (key -> x along the bay), or null. */
function portalRows(S) {
  const at = S.spanAt, x = new Map(at.map(p => [p.key, p.x])), out = new Map();
  for (let guard = 0; guard < at.length + 2; guard++) {
    let did = false;
    for (const p of at) for (const q of at) {
      if (p.yard !== q.yard || p.side !== q.side || p.out !== q.out || Math.abs(p.col - q.col) !== 1) continue;
      const by = (x.get(q.key) - x.get(p.key)) * p.out;
      if (by > 0.005 && by < p.pad) { x.set(p.key, x.get(q.key)); out.set(p.key, x.get(q.key)); did = true; }
    }
    if (!did) break;
  }
  return out.size ? out : null;
}
/* Where the columns of a yard's gantries stand and how high each goes: one column at each place,
   the tallest's, whatever its neighbours' beams, peaks and steelwork are. */
function gantryTops(yard, c, busMap, G) {
  const out = [];
  for (const bay of allBays(yard)) {
    const gs = bay.eq.filter(e => e.type === 'gantry');
    if (!gs.length) continue;
    const F = bayFrame(yard, c, bay, busMap, G);
    for (const el of gs) {
      const P = resolveParams(DEFS.gantry, el.P, c), i = out.length;
      for (const y of P.cols === 'one' && P.style !== 'lattice' ? [0] : [-F.W / 2, F.W / 2]) out.push({ el: el.id, i, p: F.toWorld([el.x, y, 0]), h: [P.beamZ, P.peak] });
    }
  }
  return out;
}
function higher(tops, el, p) {
  const at = tops.filter(t => Math.abs(t.p[0] - p[0]) < 0.005 && Math.abs(t.p[1] - p[1]) < 0.005), own = at.find(t => t.el === el.id);
  const over = (a, b) => Math.abs(a.h[0] - b.h[0]) > 0.005 ? a.h[0] > b.h[0] : Math.abs(a.h[1] - b.h[1]) > 0.005 ? a.h[1] > b.h[1] : a.i < b.i;
  return !!own && at.some(t => t !== own && t.el !== el.id && over(t, own));
}

function buildBay(S, d, yard, c, sf, bay, busMap, G) {
  const F = bayFrame(yard, c, bay, busMap, G), W = F.toWorld, gr = G.gr, from = S.prims.length;   // (where the bay's own begin)
  if (S.mirrors.has(bay.id)) F.ph = F.ph.map(y => -y);
  const inv = worldToBay(F);
  // Adjacent, aligned gantries share one column, pier and earthwire peak.
  // (found within 5 mm, not by an exact key: a turned yard's sines leave crumbs that would split
  // one leg in two)
  const stood = (x, y, z, style, peak) => {
    const p = W([x, y, z]), tag = style + '/' + (peak || 0);
    for (const q of S.legs) if (q.tag === tag && Math.abs(q.p[0] - p[0]) < 0.005 && Math.abs(q.p[1] - p[1]) < 0.005 && Math.abs(q.p[2] - p[2]) < 0.005) return true;
    return false;
  };
  const leg = (x, y, z, style, peak) => {
    if (stood(x, y, z, style, peak)) return false;
    S.legs.add({ p: W([x, y, z]), tag: style + '/' + (peak || 0) });
    return true;
  };
  // (a span's portal shares its column with the next bay's, whichever kind each is of)
  const spanLeg = (x, y, z, style, peak) => {
    const p = W([x, y, z]);
    for (const q of S.legs) if (q.span && Math.abs(q.p[0] - p[0]) < 0.005 && Math.abs(q.p[1] - p[1]) < 0.005) return false;
    if (!leg(x, y, z, style, peak)) return false;
    S.legs.add({ p, tag: style + '/' + (peak || 0), span: true });
    return true;
  };
  const els = bay.eq.slice().sort((a, b) => a.x - b.x);
  const N = sf.N / 1000, Npp = sf.Npp / 1000, H = sf.H / 1000;
  const tubularYard = ['tubular', 'rack'].includes(yard.busType);
  // A bus section, or a bay at the busbar's end: running along it, not across (one on its own, at none)
  const along = F.inline || !!F.end || !!F.free;
  // Busbar centre line in bay x, for which side a tied element faces.
  const busX = bus => along ? null : bay.side * bus.s;
  // Which way the circuit runs from a busbar: towards the bay's own series equipment.
  const feederDir = (el, bx) => {
    const free = els.filter(e => !e.bus && DEFS[e.type]);
    const ser = free.filter(e => DEFS[e.type].role === 'series'), pool = ser.length ? ser : free;
    if (pool.length) { const m = pool.reduce((s, e) => s + e.x, 0) / pool.length; if (Math.abs(m - bx) > 0.3) return Math.sign(m - bx); }
    return el.x >= bx ? 1 : -1;
  };
  // A stacked trap is supported by the CVT directly below it. Resolve the
  // cap from the actual stack even if the trap occurs first in the saved bay.
  const mounts = new Map();
  for (const el of els) if (el.type === 'lt' && el.P?.mount === 'cvt' && !el.bus && !el.link) {
    const host = els.find(e => e.type === 'cvt' && !e.bus && !e.link && Math.abs(e.x - el.x) < 0.001);
    if (host) mounts.set(el.id, host);
  }
  const placed = [], byId = {};
  // A gantry or sealing end where the circuit leaves the site, not one that leads on to the
  // bay's transformer: with the lines outside the fence drawn (buildLines), its line or cable is
  // drawn on from there to the first tower
  const plant = feedsOf(bay).map(f => ({ f, it: S.items[f.item] })).filter(v => v.it).map(v => Object.assign(v, { at: inv([v.it.item.x, v.it.item.y, 0]) }));
  // (a sealing end into a transformer with a cable box on that side leads on to it by cable
  // wherever it stands, as in a yard turned square to the transformers)
  const exits = el => !plant.some(({ f, it, at }) => {
    const ahead = (at[0] - el.x) * (el.rot === 180 ? -1 : 1);
    if (f === bay.feeds && twoEnded(it.item.type)) return true;   // (by cable round to it, where it is not ahead)
    return ahead > 0 || (f === bay.feeds && it.term && it.term[f.w + 'Cable'] && el.type === 'cse');
  });
  // (a diameter's circuit A to plant before bus 1: its pieces out past its landing, walked last)
  const headA = bay.feedA && S.items[bay.feedA.item] ? els.find(e => e.link && !e.bus && e.x < 0 && DEFS[e.type] && DEFS[e.type].role === 'end') : null;
  const beyondA = R => headA && R.el !== headA && R.el.x < headA.x;
  for (const el of els) {
    const defn = DEFS[el.type];
    if (!defn) continue;
    const P = resolveParams(defn, el.P, c);
    const mount = mounts.get(el.id);
    if (mount) {
      const dims = cvtDims(c, resolveParams(DEFS.cvt, mount.P, c));
      P.baseZ = dims.top + dims.cap + 0.13;
    }
    const rot = el.rot === 180 ? Math.PI : 0, sg = rot ? -1 : 1;
    const bus = el.bus && busMap[el.bus];
    // Earth blades and stacked carrier coils are specified by circuit side.
    // Turn the mechanism without exchanging the bus and line connections.
    const bx = bus ? busX(bus) : null;
    const mk = (dir = bx != null && bx > el.x + 0.5 ? -1 : 1) =>
      ({ c, ph: F.ph.map(v => v * sg), W: F.W, live: [], link: null, lineSide: dir * sg });
    let ctx = mk(), legs = null;
    // (where a neighbour's gantry in the same row is taller, the column they share is its)
    if (el.type === 'gantry') {
      const own = (x, y) => !higher(S.tops, el, W([el.x + x * sg, y * sg, 0]));
      legs = { take: (x, y, ...args) => own(x, y) && leg(el.x + x * sg, y * sg, ...args), peek: (x, y, ...args) => own(x, y) && !stood(el.x + x * sg, y * sg, ...args) };
    }
    const make = P => {
      const b = built('e|' + el.type + '|' + JSON.stringify(P) + '|' + nameOf(c) + '|' + JSON.stringify([ctx.ph, ctx.W, ctx.link, ctx.lineSide, !!ctx.noStub, ...(ctx.ew ? [ctx.ew] : []), ...(ctx.lands ? ['lands' + ctx.lands] : [])]),
        take => { if (take) ctx.leg = take; const out = defn.build(P, ctx); return whole(out, ctx.live); }, legs);
      ctx.live = b.live;
      return b;
    };
    const exit = (el.type === 'gantry' || el.type === 'cse') && exits(el);
    if (S.tl && exit) ctx.noStub = true;
    const held = el.type === 'gantry' && S.strung.line.has(el.id);
    if (held) ctx.noStub = true;
    // (its line goes to the phase-shifting transformer the bay feeds, not out of the site)
    if (el.type === 'gantry' && bay.feeds && P.stub && S.items[bay.feeds.item] && twoEnded(S.items[bay.feeds.item].item.type)) P.stub = 0;
    // (one that a span back over the bay ends on, and no line leaves: which side the span comes from)
    if (el.type === 'gantry' && P.cols === 'one' && el.link && !P.stub) { const src = els.find(e => e.id === el.link.from); if (src) ctx.lands = Math.sign(src.x - el.x) * sg || -1; }
    if (S.ewNone && el.type === 'gantry') ctx.ew = S.strung.ew.has(el.id) ? 'clamps' : 'none';
    const reaches = !!(bus && defn.reachesBus && defn.reachesBus(P));
    if (reaches) {
      const dx = [], zs = [], on = [];
      F.ph.forEach((y, k) => {
        const q = nearestOnBus(bus, k, W([el.x, y, 0]));
        const lb = inv(q);
        dx.push((lb[0] - el.x) * sg); zs.push(q[2]);
        // (how high the conductor passes the two hangers of the fixed contact, and how far off them it lies)
        on.push([-HANGER, HANGER].map(v => { const h = [lb[0], y + v * sg, 0], b = inv(nearestOnBus(bus, k, W(h))); return [r3((b[0] - h[0]) * sg), r3((b[1] - h[1]) * sg), r3(b[2])]; }));
      });
      ctx.link = { dx, zs, z: Math.min(...zs), on, n: bus.type === 'tubular' ? 1 : bundleN(c.Um), r: (bus.type === 'tubular' ? c.tube : c.cond) / 2 };
    }
    // (set off the centre line by el.dy, across the bay: its terminals with it, so the conductors follow)
    const dy = el.dy || 0;
    const toBay = v => [el.x + v[0] * sg, v[1] * sg + dy, v[2]];
    const termsOf = out => out.term.map(t => { const o = {}; for (const k of Object.keys(t)) o[k] = toBay(t[k]); return o; });
    let b = make(P), out = b.out, term = termsOf(out), stag = null;
    // A bus disconnector under its busbar goes on the diagonal: one pole under each busbar phase.
    if (bus && !reaches && !along && !el.link && !defn.oneFrame && bus.type !== 'stacked' && defn.role === 'series' && term.length === F.ph.length && term.every(t => t.a && t.b)) {
      const bxs = F.ph.map((y, k) => inv(nearestOnBus(bus, k, W([el.x, y, 0])))[0]);
      const lo = Math.min(...bxs), hi = Math.max(...bxs), reach = Math.max(...term.map(t => Math.abs(t.b[0] - t.a[0])));
      const dir = feederDir(el, (lo + hi) / 2);
      // Only where the poles have room: the next equipment the circuit's way stays clear of them
      // (a design laid out before the diagonal keeps its old droppers)
      const far = dir > 0 ? hi + reach : lo - reach;
      const room = els.every(e => {
        if (e === el || (e.bus === el.bus) || !DEFS[e.type] || dir * (e.x - el.x) <= 0) return true;
        const L = DEFS[e.type].len ? DEFS[e.type].len(resolveParams(DEFS[e.type], e.P, c), c) : 1;
        return dir * (e.x - dir * L / 2 - far) > 0.3;
      });
      // (el.diag: one that stood on it keeps to it, whatever was set close to it since: refit.js)
      if ((room || el.diag) && el.x > lo - reach - 0.5 && el.x < hi + reach + 0.5) {
        ctx = mk(dir);
        b = make(P.support === 'common' ? Object.assign({}, P, { support: 'individual' }) : P);
        out = b.out;
        term = termsOf(out);
        const dx = term.map((t, k) => bxs[k] - (dir > 0 ? Math.min(t.a[0], t.b[0]) : Math.max(t.a[0], t.b[0])));
        term = term.map((t, k) => { const o = {}; for (const key of Object.keys(t)) o[key] = [t[key][0] + dx[k], t[key][1], t[key][2]]; return o; });
        stag = { dir, dx };
      }
    }
    // Only staggered poles need the intermediate bay frame. Compose
    // the two rigid transforms for everything else, including the fittings.
    const prims = () => S.drawingOnly ? flat(b).prims : out.prims;
    for (const p of put(b, (S.drawingOnly ? '|d|' : '|') + el.id + '|' + JSON.stringify([F.origin, F.yaw, el.x, dy, stag && stag.dx]), () => {
      if (!stag) return place(prims(), W([el.x, dy, 0]), F.yaw + rot, el.id, 'eq');
      const local = place(prims(), [el.x, dy, 0], rot);
      const phaseOf = y => F.ph.reduce((b, v, k) => Math.abs(v - y) < Math.abs(F.ph[b] - y) ? k : b, 0);
      for (const p of local) shiftX(p, stag.dx[phaseOf(primY(p))]);
      return place(local, F.origin, F.yaw, el.id, 'eq');
    })) S.prims.push(p);
    const rec = { el, defn, P, term, mountId: mount?.id, live: ctx.live, len: defn.len ? defn.len(P, c) : 1, bay, yard, c, sf, F, toWorld: W, stag };
    // A gantry's line-side dead ends and earthwire clamps, in the bay's frame
    if (out.ends) { rec.ends = out.ends.map(toBay); rec.tips = (out.tips || []).map(toBay); }
    if (out.beam) rec.beam = out.beam.round ? { ...out.beam, y: dy } : out.beam;
    if (out.land) rec.land = out.land;
    if (out.pins?.length) { rec.pins = out.pins.map(toBay); rec.toBay = inv; }
    if (exit) rec.exit = true;
    if (held || S.strung.cable.has(el.id)) rec.byHand = true;   // (lines.js leaves it to the conductor run by hand)
    placed.push(rec); byId[el.id] = rec; S.els[el.id] = rec;
    const mid = term[1] || term[0];
    const tz = mid ? Math.max(...Object.values(mid).map(v => v[2])) : 3;
    const lx = mid ? (Math.min(...Object.values(mid).map(v => v[0])) + Math.max(...Object.values(mid).map(v => v[0]))) / 2 : el.x;
    // A switch standing other than its kind usually does carries N.O. or N.C. after its code
    const tg = stateTag(el);
    S.labels.push({ o: el.id, text: (el.desig || defn.desig) + (tg ? ' ' + tg : ''), at: W([stag ? lx : el.x, dy, tz + 0.6]), kind: 'el', bay: bay.id });
  }

  const conds = [], cables = [], portalsAt = [], g = new Geo(), clamps = [];   // (clamps: the plain boxes that stand for a tap's)
  const zMin = H + 0.1;
  // A jumper is cut with a little slack, a dropper with more; a raised route keeps its height.
  // Equipment-to-equipment jumpers are cut for a designed sag of 5 % of the span, the least
  // TransGrid allows on a horizontal conductor (a catenary of slack s sags about sqrt(3s/8) of
  // its span); a dropper or downlead a little more.
  const hung = { zMin, slack: 0.0067, dmax: 0.8 }, slack = { zMin, slack: 0.006, dmax: 0.8 }, raised = { zMin, slack: 0.002, dmax: 0.25 }, down = { zMin, slack: 0.004, dmax: 1.0 };
  const rigidR = jumperRadius(c);
  // Where a conductor off a point of the bay meets phase k of a busbar, and the way the busbar runs there
  // (short of a strung busbar's dead end; where a bus section or a bay in line takes that end, its lead
  // is the one beside the dead end and the last bay's stands inside it)
  const tapOn = (bus, k, p) => {
    const { q, w } = busAt(bus, k, W(p), bus.type === 'tubular' ? 0 : bus.taken && !along ? 0.95 : 0.45), a = inv(q), b = inv([q[0] + w[0], q[1] + w[1], q[2] + w[2]]); return { q: a, w: sub(b, a) }; };
  const sL = strainLen(c.Um) + (tubularAt(c.Um) ? 0.2 : portalCw(c.Um) / 2);       // tension string, as the portals draw it
  const landing = (R, k) => R.term[k].t;
  /* A terminal on the side of its equipment's head (a voltage transformer's), and a conductor to it from
     the other side: up over the head and down onto the terminal, flexible whatever the yard's others are.
     from the way it comes, to the terminal; null anywhere else */
  const overHead = (from, to, k) => {
    const R = placed.find(v => v.land && v.land.over && v.term[k] && v.term[k].t.every((q, i) => Math.abs(q - to[i]) < 1e-6)), x = R && R.el.x;
    if (!R || (from[0] - x) * (to[0] - x) >= 0) return null;
    const s = Math.sign(to[0] - x), need = R.land.over + c.cond + 0.08, back = from[0] - to[0];
    for (let f = 1.4; ; f += 0.2) {
      const P = [to, [to[0] + s * 0.12, to[1], to[2] + need * f], [to[0] + back * 0.55, from[1], Math.max(from[2], to[2]) + need * f], from], at = t => { const u = 1 - t, w = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t]; return [0, 1, 2].map(j => P.reduce((q, p, i) => q + p[j] * w[i], 0)); };
      const pts = Array.from({ length: 17 }, (_, i) => at(i / 16));
      if (f > 4 || pts.every(p => Math.abs(p[0] - x) > Math.abs(to[0] - x) * 0.6 || p[2] > to[2] + need)) return pts.reverse();
    }
  };
  // A post insulator whose clamp holds the bundle open: phase k's conductors do not narrow at p there
  const open = (k, p) => placed.some(R => R.live && R.live[k] && R.live[k].wide && R.term[k].t.every((v, i) => Math.abs(v - p[i]) < 1e-6));
  const zAt = (pts, x) => {
    for (let i = 0; i < pts.length - 1; i++) {
      const p = pts[i], q = pts[i + 1], lo = Math.min(p[0], q[0]), hi = Math.max(p[0], q[0]);
      if (x >= lo - 1e-6 && x <= hi + 1e-6) return hi - lo < 1e-9 ? p[2] : p[2] + (q[2] - p[2]) * (x - p[0]) / (q[0] - p[0]);
    }
    return pts[0][2];
  };
  // A downlead from a line's dead end to a terminal in the bay (geo.js downleadPath)
  const leadOf = (R, k, E) => R.ends && R.ends[k] && R.beam ? downleadPath(R.ends[k], E,
    { gx: R.el.x, face: R.beam.face, zBot: R.beam.zBot, need: N + 0.1, zMin, Um: c.Um, round: R.beam.round, gy: R.beam.y }) : null;
  const leads = [];
  const perK = [];
  for (let k = 0; k < F.ph.length; k++) {
    const runs = [], tees = [], spans = [], Pk = { runs, tees, spans, cable: null };
    perK.push(Pk);
    let node = null, pendingEnd = null, lastEnd = null, nodeA = null;
    let ru = '';                             // the run being made, by its two ends
    const own = () => (bay.runs && bay.runs[ru]) || null, out = () => { const o = own(); return !!(o && o.off); };
    const tie = (a, b) => { ru = a + '>' + b; }, tid = (R, key) => R.el.id + '.' + key;
    const push = (pts, kind, how = hung, rigid, bund) => {
      const o = own();
      if (o && o.off) return;
      if (o && o.k === 'tube' && kind !== 'span' && !rigid) { how = null; rigid = true; bund = null; }
      else if (o && o.k === 'cond' && rigid) { how = hung; rigid = false; }
      runs.push({ ru, pts: how ? hang(pts, how) : pts, kind, rigid, bund });
    };
    // Equipment to equipment: tube in a tubular yard, else flexible.
    // A long run at equipment level is carried on support insulators about every pitch and a
    // half, so no terminal takes the pull of a long free span (IEC 62271-102 terminal loads)
    // keep: a height the jumper stays above, where it loops in a shunt (its earthed base plus N)
    const join = (a, b, keep) => {
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]), past = overHead(a, b, k) || overHead(b, a, k);
      if (past) { push(past, 'run', null); return; }
      if ((tubularYard || (c.Um >= 245 && !open(k, a) && !open(k, b))) && Math.abs(a[2] - b[2]) < 0.6 && L < 2 * c.pitch) push([a, b], 'run', null, true);
      else if (L > 2 * c.pitch && Math.abs(a[2] - b[2]) < 1.5) {
        const n = Math.ceil(L / (1.5 * c.pitch)), pts = [a];
        for (let i = 1; i < n; i++) { const p = [a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n, a[2] + (b[2] - a[2]) * i / n]; if (!out()) supportIns(g, p, c); pts.push(p); }
        pts.push(b);
        // (out to an arrester that stands by its plant, past the bay's end: tube from post to post, as the rest of such a yard)
        const tube = (tubularYard || c.Um >= 245) && placed.some(R => R.el.type === 'sa' && R.term[k] && R.term[k].t.every((v, j) => Math.abs(v - b[j]) < 1e-6));
        for (let i = 0; i < pts.length - 1; i++) push([pts[i], pts[i + 1]], 'run', tube ? null : hung, tube);
      } else if (keep == null) push([a, b], 'run');
      // a bundle closes onto the shunt's terminal over a metre, its lower conductors kept up
      else push([a, b], 'run', Object.assign({}, hung, { floor: keep }), false, { t0: 1, t1: 1, keep: true });
    };
    // A downlead off the line's dead end on the gantry to the terminal nearest it (see leadOf):
    // the shunt equipment beyond is looped in at terminal height, as on NGED's 145 kV standard
    // elevation (GCS0019-2), not teed off a lead strung high over it.
    // The bend off the clamp is the gantry's; the bay draws the hanging conductor from there.
    // Where the string is aimed at the first tower outside (lines.js), its clamp moves, and
    // lines.js hangs the whole lead and its taps again from there.
    const downlead = (R, E) => {
      const L = leadOf(R, k, E);
      if (!L) { push([landing(R, k), E], 'run', down); return; }
      if (out()) return;
      leads.push({ R, k, L, E });
      runs.push({ ru, pts: L.hang.slice().reverse(), kind: 'run', bund: { t0: 1, t1: 0, keep: true }, lead: { R, k } });
    };
    // A common selector connection runs beside both switches. Keep out of
    // the moving linkage and the bus-side droppers, even with a selector
    // open. Station posts carry the tube, flexible tails land on the palms.
    // (sa, sb: the way out past either switch, where its own arm swings out beside its terminal: the
    // tail draws away from the shield on the end of the arm)
    // Pantographs stand one under each phase of the busbars, on a diagonal, so the phases' own lines pass
    // clear of each other's poles: where the phases are too close for a tube beside them, it goes straight
    // from head to head on posts of its own (National Grid's 400 kV bays, 5 m between phases).
    const straight = (a, b, heads) => {
      const dir = Math.sign(b[0] - a[0]) || 1, L = Math.abs(b[0] - a[0]), n = Math.max(1, Math.ceil(L / (1.5 * c.pitch))), z = Math.min(a[2], b[2]);
      for (let i = 1; i < n; i++) { const x = a[0] + dir * L * i / n; if (!out() && heads.every(h => Math.abs(h - x) > 1.2)) supportIns(g, [x, a[1], z], c); }
      push([[a[0], a[1], z], [b[0], b[1], z]], 'run', null, true);
    };
    const tight = Math.abs(F.ph[1] - F.ph[0]) - selectorOffset(sf) < Npp;
    const collector = (a, b, sa = 0, sb = 0) => {
      const y = a[1] + selectorOffset(sf);
      const z = Math.max(H + 0.4, c.sup + c.ins + 0.5);
      const xa = a[0] + 0.5 * sa, xb = b[0] + 0.5 * sb, count = Math.max(1, Math.ceil(Math.abs(xb - xa) / (1.5*c.pitch)));
      const posts = Array.from({ length: count + 1 }, (_, i) => [xa + (xb - xa) * i / count, y, z]);
      if (!out()) for (const p of posts) supportIns(g, p, c);
      push([a, posts[0]], 'run');
      push(posts, 'run', null, true); if (runs.length && runs.at(-1).pts === posts) runs.at(-1).post = true;
      push([posts.at(-1), b], 'run');
    };
    for (const R of placed) {
      const T = R.term[k];
      if (!T || beyondA(R)) continue;
      // The bottom spider sits on the CVT terminal. Only one path through
      // the coil, never a parallel jumper bypassing it via the CVT.
      if (R.el.type === 'lt' && !onPhase(R.P.phases, k)) continue;
      if (R.el.type === 'cvt' && placed.some(t => t.mountId === R.el.id && onPhase(t.P.phases, k))) continue;
      const role = R.defn.role;
      const bus = R.el.bus && busMap[R.el.bus];
      if (role === 'shunt') {
        // Tied to a busbar: a dropper from it. In a run: looped in on its top terminal.
        if (bus) {
          const { q, w } = tapOn(bus, k, T.t);
          tie('bus:' + bus.id, tid(R, 't'));
          if (out()) continue;
          if (bus.type !== 'tubular' && bundleN(c.Um) > 1) bundleClamp(g, q, c, !along, w);
          push([T.t, q], 'riser', slack); runs.at(-1).w = w;
          continue;
        }
        // the jumpers either side stay N clear of its earthed base (a short arrester at 500 kV)
        const base = R.live && R.live[k] && R.live[k].insBase, keep = base == null ? null : base + N + 0.02;
        if (node) { tie(node.r, tid(R, 't')); join(node.pt, T.t, node.keep == null ? keep : Math.max(node.keep, keep ?? -Infinity)); node = { pt: T.t, keep, r: tid(R, 't') }; } else tees.push({ t: T.t, r: tid(R, 't') });
        continue;
      }
      if (role === 'end') {
        const land = landing(R, k);
        lastEnd = R;
        if (R.el.link) {
          // A span lands here from a tee in the bay (a breaker-and-a-half circuit); past its
          // source, the circuit goes on from here (to a transformer)
          const src = byId[R.el.link.from];
          if (src) {
            spans.push({ to: land, src, R, end: R.el.type === 'gantry', k });
            if (R.el.x > src.el.x) node = { pt: R.ends?.[k] || land, end: R, r: tid(R, 't') };
            else if (R.el === headA) nodeA = { pt: R.ends?.[k] || land, end: R, r: tid(R, 't') };
          }
          continue;
        }
        if (node) { tie(node.r, tid(R, 't')); if (R.el.type === 'gantry') downlead(R, node.pt); else join(node.pt, land); node = null; }
        else pendingEnd = { pt: land, R };
        continue;
      }
      let entry = T.a, exit = T.b, en = 'a', ex = 'b';
      if (!entry || !exit) continue;
      if (entry[0] > exit[0] + 1e-6) { [entry, exit] = [exit, entry]; en = 'b'; ex = 'a'; }
      const rOf = pt => tid(R, pt === exit ? ex : en);
      const reaches = R.defn.reachesBus && R.defn.reachesBus(R.P);
      const into = pt => {
        if (node) { tie(node.r, rOf(pt)); join(node.pt, pt, node.keep); }
        else if (pendingEnd) { tie(tid(pendingEnd.R, 't'), rOf(pt)); if (pendingEnd.R.el.type === 'gantry') downlead(pendingEnd.R, pt); else join(pendingEnd.pt, pt); pendingEnd = null; }
      };
      /* A hybrid module's poles stand in one row under the middle phase: the droppers from the outer
         phases hang as deep as keeps them clear of it, and of the module's other bushings, which are on
         other conductors; where no depth does both, over towards the next pole as they rise. */
      /* A quad bundle opens past the shield of the cap it leaves, over OPEN of its length, and closes to its
         clamp over as much as keeps it off the busbar's own conductors either side of that */
      const OPEN = 1.2, opened = (pts, u) => {
        if (bundleN(c.Um) < 4) return undefined;
        const on = pts.map(W), end = on.at(-1), own = S.prims.filter(p => p.o === u.id && p.k === 'tube' && p.phase === k).flatMap(p => p.pts.slice(1).map((q, i) => [p.pts[i], q])).filter(l => distSeg(end, ...l) < 1.5);
        const gap = t1 => Math.min(1, ...bundleParts(on, 4, c.cond / 2, { t0: OPEN, t1 }).filter(p => p.k === 'tube').flatMap(p => p.pts.slice(1).flatMap((q, i) => Array.from({ length: 9 }, (_, n) => q.map((v, j) => p.pts[i][j] + (v - p.pts[i][j]) * n / 8)))).filter(p => Math.hypot(...p.map((v, j) => v - end[j])) > 0.12).flatMap(p => own.map(l => distSeg(p, ...l))));
        return { t0: OPEN, t1: [0.5, 0.8, 1.2, 1.6].map(t => [t, Math.min(gap(t), c.cond + 0.02)]).reduce((a, b) => (b[1] > a[1] + 1e-6 ? b : a))[0], keep: true };
      };
      // (the corona shield round the cap it leaves, whose tube the conductor goes over: breaker-dead-tank.js)
      const shield = pt => {
        const far = (R.live && R.live[k] && R.live[k].halfW) || 0, rr = 0.04 + 0.0003 * (c.Um - 245), r0 = far - 0.005 - rr;
        if (c.Um < 245 || r0 <= 0) return [];
        // (a quad bundle's lower pair comes down from the lead's middle as the bundle opens)
        const quad = bundleN(c.Um) >= 4;
        return Array.from({ length: 16 }, (_, i) => {
          const p = [pt[0] - 0.12 * Math.sign(pt[0] - R.el.x) + r0 * Math.cos(i * Math.PI / 8), pt[1] + r0 * Math.sin(i * Math.PI / 8), pt[2] - 0.15];
          return { p, d: rr + c.cond / 2 + 0.03 + (quad ? BUNDLE_SP / 2 * Math.min(1, Math.hypot(p[0] - pt[0], p[1] - pt[1]) / OPEN) : 0) + 0.01, own: quad ? 0.45 : 0.25 };
        });
      };
      const moduleDrop = (pt, q0) => {
        const wires = S.prims.filter(p => p.o === bus.id && p.k === 'tube' && p.phase != null && p.phase !== k), halfW = R.live && R.live[k] ? R.live[k].halfW || 0 : 0, thick = bundleN(c.Um) > 1 ? 0.25 : 0, held = shield(pt);
        R.term.forEach((t, i) => { for (const [n, p] of Object.entries(t)) if (i !== k || Math.abs(p[0] - pt[0]) > 0.01) for (let j = 0; j < (n === 'c' ? 6 : 1); j++) held.push({ p: [p[0] + (j || -0.12) * Math.sign(p[0] - R.el.x), p[1], j ? p[2] : p[2] - 0.15], o: i === k, d: (i === k ? N : Npp) + thick + (j ? 0.1 : Math.max(0.15, halfW)) }); });
        const row = R.term.map(t => t.a[1]).sort((a, b) => a - b), step = Math.min(row[1] - row[0], row[2] - row[1]) / 12, to = pt[1] > row[1] + 0.01 ? -1 : pt[1] < row[1] - 0.01 ? 1 : 0;
        const taps = to ? Array.from({ length: 9 }, (_, i) => (i ? tapOn(bus, k, [pt[0], pt[1] + i * step * to, pt[2]]).q : q0)) : [q0];
        return clearDrop(pt, taps, wires, held, W, Npp + Math.max(thick ? 0.32 : 0.1, thick + 0.03 + (bus.type === 'tubular' && wires.length ? wires[0].r : 0)), zMin);
      };
      const riser = pt => { const n0 = runs.length; rise(pt); if (runs.length > n0) { const { w } = tapOn(bus, k, pt); for (const r of runs.slice(n0)) r.w = w; } };
      const rise = pt => {
        if (!bus || reaches) return;
        tie('bus:' + bus.id, rOf(pt));
        if (out()) return;
        const { q: q0, w } = tapOn(bus, k, pt), mod = R.defn.oneFrame && !R.stag && !along && Math.hypot(q0[0] - pt[0], q0[1] - pt[1]) >= 0.3 ? moduleDrop(pt, q0) : null, lq = mod ? mod.q : q0;
        if (bus.type !== 'tubular' && bundleN(c.Um) > 1) bundleClamp(g, lq, c, !along, w);
        else clamps.push(g.box(lq[0], lq[1], lq[2] - 0.08, 0.16, bus.type === 'tubular' ? 0.45 : 0.32, 0.16, 'alu'));
        if (mod) { push(mod.pts, 'riser', null); runs.at(-1).bund = opened(mod.pts, bus); return; }
        if (R.stag || Math.hypot(lq[0] - pt[0], lq[1] - pt[1]) < 0.3) { push([pt, lq], 'riser', null); return; }
        // A bus section takes its busbars' ends, as does a bay at a busbar's end: a slack jumper up
        // from the dead end, beside the other phases (they run parallel to it, a phase spacing away)
        if (along) { push([pt, lq], 'riser', slack); return; }
        // (phases one above another: up beside the busbar and over to its own, the others below it)
        if (bus.type === 'stacked') { push(Array.from({ length: 13 }, (_, i) => { const t = i / 12, a = (1 - t) * (1 - t), b = 1 - t * t; return [lq[0] + (pt[0] - lq[0]) * b, pt[1] + (lq[1] - pt[1]) * t, lq[2] + (pt[2] - lq[2]) * a]; }), 'riser', null); return; }
        // Straight up to the busbar, unless that passes too near another of its phases: then
        // along at terminal height and straight up under the phase, or (when that would cross
        // back over the equipment) up first, across under the busbar, and up to it.
        const clr = Npp + 0.15;
        const near = bus.phases.some((ph, j) => {
          if (j === k) return false;
          const lj = inv(nearestOnBus(bus, j, W(pt)));
          return distXZ(lj, pt, lq) < clr;
        });
        if (!near) { push([pt, lq], 'riser', slack); return; }
        const away = Math.sign(lq[0] - pt[0]) === Math.sign(pt[0] - R.el.x) || Math.abs(pt[0] - R.el.x) < 1e-6;
        if (away) { push([pt, [lq[0], pt[1], pt[2]], lq], 'riser'); return; }
        const zm = lq[2] - Npp - 0.3;
        if (zm > pt[2] + 0.6) push([pt, [pt[0], pt[1], zm], [lq[0], lq[1], zm], lq], 'riser', raised);
        else push([pt, lq], 'riser', slack);
      };
      /* The bushing at a hybrid module's end, to the busbar behind the one it stands under: a tube on
         posts along the bay under the busbar, as a selector connection runs, and up to its phase. Where
         that busbar is as near as the next piece of a bay would be, a dropper straight to it. */
      const behind = pt => {
        const u = busMap[(busBehind(R.el, bay, yard) || {}).id];
        if (!u) return;
        tie('bus:' + u.id, tid(R, 'c'));
        if (out()) return;
        const { q: lq, w } = tapOn(u, k, pt), dir = Math.sign(lq[0] - pt[0]), far = Math.abs(lq[0] - pt[0]);
        if (u.type !== 'tubular' && bundleN(c.Um) > 1) bundleClamp(g, lq, c, !along, w);
        else clamps.push(g.box(lq[0], lq[1], lq[2] - 0.08, 0.16, u.type === 'tubular' ? 0.45 : 0.32, 0.16, 'alu'));
        if (far < 1.5 * c.pitch) push(clearDrop(pt, [lq], S.prims.filter(p => p.k === 'tube' && p.phase != null && ((p.o === u.id && p.phase !== k) || p.o === bus.id)), shield(pt), W, Npp + 0.1, zMin).pts, 'riser', null), runs.at(-1).bund = opened(runs.at(-1).pts, u);
        else {
          const z = Math.max(H + 0.4, c.sup + c.ins + 0.5), xa = pt[0] + dir * Math.max(1, N, ...bus.phases.map((ph, j) => dir * (inv(nearestOnBus(bus, j, W(pt)))[0] - pt[0]) + N + 0.3)), n = Math.max(1, Math.ceil(Math.abs(lq[0] - xa) / (1.5 * c.pitch)));
          const posts = Array.from({ length: n + 1 }, (_, i) => [xa + (lq[0] - xa) * i / n, pt[1], z]);
          for (const p of posts) supportIns(g, p, c);
          push([pt, posts[0]], 'run');
          push(posts, 'run', null, true); if (runs.at(-1).pts === posts) runs.at(-1).post = true;
          push([posts[n], lq], 'riser', null);
        }
        runs.at(-1).w = w;
      };
      if (R.el.link) {
        const src = byId[R.el.link.from];
        const sx = src ? src.el.x : R.el.x + 1;
        // A pantograph's fixed upper contact belongs exclusively to the
        // bus. Even a reversed span must land on the moving side's palm.
        const spanAtEntry = reaches ? entry === T.b : Math.abs(entry[0] - sx) <= Math.abs(exit[0] - sx);
        const spanT = spanAtEntry ? entry : exit, other = spanAtEntry ? exit : entry;
        if (src) spans.push({ to: spanT, src, R, k });
        if (bus) { riser(other); continue; }
        if (spanAtEntry) { if (pendingEnd && !node) pendingEnd = null; node = { pt: exit, r: rOf(exit) }; }
        else { into(entry); node = null; }
        continue;
      }
      if (bus && reaches) {
        // A pantograph: its top contact takes the busbar, the circuit lands on its side terminal
        const side = T.b;
        if (node) tie(node.r, tid(R, 'b'));
        if (node && !node.bus) { join(node.pt, side); node = null; }
        else {
          if (node && tight) straight(node.pt, side, [R.el.x + (R.stag ? R.stag.dx[k] : 0)]);
          else if (node) collector(node.pt, side);
          node = { pt: side, bus: true, r: tid(R, 'b') };
        }
        continue;
      }
      if (bus) {
        if (T.c) behind(T.c);
        const bx = busX(bus);
        const beyond = R.stag ? R.stag.dir < 0 : bx != null ? bx > R.el.x + 0.5 : nearestOnBusLocal(bus, k, W, inv, exit, entry);
        if (beyond) { into(entry); riser(exit); node = null; }
        else {
          riser(entry);
          const off = R.P.variant === 'cb' && c.Um >= 300 ? Math.sign(exit[0] - entry[0]) : bus.type === 'stacked' ? 1.4 * Math.sign(exit[0] - entry[0]) : 0;   // (a stacked busbar's poles stand on no diagonal: past the feet of their own frame)
          if (node && node.bus) { tie(node.r, rOf(exit)); collector(node.pt, exit, node.off, off); }
          node = { pt: exit, bus: true, r: rOf(exit), off };
        }
        continue;
      }
      into(entry);
      node = { pt: exit, r: rOf(exit) };
    }
    const feed = (F1, at, last, key) => {
      const it = S.items[F1.item], w = F1.w;
      const bush = it && it.term[w];
      if (!bush || !bush[k] || F1.by) return;   // (by: joined by a conductor of its own)
      tie((at && at.r) || (last ? tid(last, 'end') : '?'), F1.item + '.' + w);
      if (out()) return;
      // The bushings of a transformer turned to the bay: phase k to the bushing nearest it.
      const order = F.ph.map((y, i) => i).sort((a, b) => F.ph[a] - F.ph[b]);
      const kk = bush.map((v, i) => [inv(v)[1], i]).sort((a, b) => a[0] - b[0]).map(v => v[1])[order.indexOf(k)];
      if (twoEnded(it.item.type)) {
        // Either side alike: over to it where it faces the bay, else by cable round to it
        if (at && at.end && at.end.el.type === 'cse') { Pk[key] = { ru, cse: at.end, kk }; return; }
        if (last && last.el.type === 'cse') { Pk[key] = { ru, cse: last, kk }; return; }
        const land = !at && last && last.ends && last.ends[k], a = at ? at.pt : land;
        if (!a) return;
        if (!faces(it, w, a, F1 === bay.feedA ? -1 : 1)) { Pk[key] = { ru, from: a, kk }; return; }
        if (!land) { const e = inv(bush[kk]), p = arch(a, e); push(p || [a, e], 'run', p ? null : down); return; }
      }
      if (it.term[w + 'Cable']) {
        // By cable: from a sealing end at the bay (the bay's own, or one drawn here)
        if (at && at.end && at.end.el.type === 'cse') Pk[key] = { ru, cse: at.end, kk };
        else if (at) Pk[key] = { ru, from: at.pt, kk };
        else if (last && last.el.type === 'cse') Pk[key] = { ru, cse: last, kk };
      } else if (!at && last && last.el.type === 'gantry' && last.ends && last.ends[k]) {
        // Open bushings past a landing gantry: a slack span from the gantry's dead end over the
        // road, down to the bushing, the jumper loop under the beam on the bay side
        const a = last.ends[k], b = inv(bush[kk]);
        push([a, b], 'span', { zMin, slack: twoEnded(it.item.type) ? strainedAt(last.P, a, b) : 0.012, dmax: 1.6 }, false, bundleN(c.Um) > 1 ? { t0: 0, t1: 1.0, keep: true } : null);
      } else if (at && w === 'hv') {
        const e = inv(bush[kk]), p = arch(at.pt, e);
        // (from an arrester down to lower terminals: drawn tighter where it would sag near the arrester's earthed base)
        let how = down;
        if (!p && at.keep != null && e[2] < at.pt[2]) {
          const z0 = at.keep - N - 0.02, near = o => hang([at.pt, e], o).some(v => Math.hypot(Math.max(0, Math.hypot(v[0] - at.pt[0], v[1] - at.pt[1]) - 0.2), v[2] - z0) < N + 0.05);
          for (const s of [0.004, 0.002, 0.001, 0.0005]) { how = Object.assign({}, down, { slack: s }); if (!near(how)) break; }
        }
        push(p || [at.pt, e], 'run', p ? null : how);
      }
      // An LV incomer with no landing gantry, to open bushings across the road, is drawn by cable
      // as it always was (a design made before the gantry keeps its drawing)
      else if (at) Pk[key] = { ru, from: at.pt, kk };
    };
    if (bay.feeds) { feed(bay.feeds, node, lastEnd, 'cable'); if (S.items[bay.feeds.item]) node = null; }
    if (headA && nodeA) {
      for (const R of placed.filter(beyondA).reverse()) {
        const T = R.term[k];
        if (!T) continue;
        if (T.t) { tie(nodeA.r, tid(R, 't')); join(nodeA.pt, T.t, nodeA.keep); nodeA = { pt: T.t, end: R.defn.role === 'end' ? R : null, r: tid(R, 't') }; continue; }
        if (!T.a || !T.b) continue;
        const near = T.a[0] > T.b[0] ? T.a : T.b;
        tie(nodeA.r, tid(R, near === T.a ? 'a' : 'b'));
        join(nodeA.pt, near); nodeA = { pt: near === T.a ? T.b : T.a, r: tid(R, near === T.a ? 'b' : 'a') };
      }
      feed(bay.feedA, nodeA, null, 'cableA');
    }
  }

  // The gantry's own jumper loop gives way to the bend off its clamp where a downlead leaves it
  const deferred = (R, k) => R.lead && R.lead[k] && R.lead[k].defer;
  for (const { R, k, L, E } of leads) {
    for (let i = S.prims.length - 1; i >= from; i--) { const q = S.prims[i]; if (q.jl && q.o === R.el.id && q.phase === k) S.prims.splice(i, 1); }
    // defer: lines.js draws the string, the lead (cond) and its taps, aimed at the first tower
    (R.lead = R.lead || [])[k] = { q: L.q, tq: L.tq, E, defer: !!(S.tl && R.exit) || (R.byHand && R.el.type === 'gantry'), taps: [], conds };
    if (R.lead[k].defer) continue;
    for (const q of bundleParts(L.bend.map(W), bundleN(c.Um), c.cond / 2, { t0: 0.6, t1: 0 })) S.prims.push(Object.assign(q, { o: R.el.id, L: 'eq', phase: k }));
  }

  // A bypass drop beside a pantograph would pass its own bus within
  // centimetres, permanently bridging an open switch. Take the drop on
  // a post outside the entire three-phase bus group.
  const spanTag = sp => sp.src.el.id + '>' + sp.R.el.id, spanOut = sp => !!(bay.runs && bay.runs[spanTag(sp)] && bay.runs[spanTag(sp)].off);
  for (const Pk of perK) Pk.spans = Pk.spans.filter(sp => !spanOut(sp));
  for (const { spans, runs } of perK) for (const sp of spans) {
    if (sp.R.P.variant !== 'pg' || !sp.R.el.bus) continue;
    const x = busX(busMap[sp.R.el.bus]), dir = Math.sign(sp.src.el.x - x) || 1;
    const post = [x + dir*(c.bp + Npp + 0.8), sp.to[1], c.sup + c.ins + 0.45];
    supportIns(g, post, c);
    runs.push({ ru: spanTag(sp), pts: hang([sp.to, post], hung), kind: 'run' });
    sp.to = post;
  }

  // High-level spans: strung between portals clear of the busbars, downleads teed off plumb.
  const cw = Math.min(1.2, 0.55 + 0.0014 * c.Um);
  const bands = along ? [] : Object.values(busMap).map(b => { const bx = busX(b), h = b.type === 'stacked' ? c.arm + 1 + baseW(cw, c.spanZ + girderD(c.Um)) / 2 : c.bp + Math.max((b.type === 'strung' ? b.legOff : b.legOff || 0.7) + cw / 2 + 0.95, sf.N / 1000 + c.tube / 2 + 0.03) + baseW(cw, c.spanZ + girderD(c.Um)) / 2; return [bx - h, bx + h]; });
  const clearOf = (x, dir) => { for (let i = 0; i < 6; i++) { const b = bands.find(v => x > v[0] && x < v[1]); if (!b) break; x = dir > 0 ? b[1] + 0.01 : b[0] - 0.01; } return x; };
  const groups = {};
  perK.forEach(Pk => Pk.spans.forEach(sp => { const key = sp.src.el.id + '>' + sp.R.el.id; (groups[key] = groups[key] || { src: sp.src, R: sp.R, end: sp.end, ph: [] }).ph.push(sp); }));
  const mean = a => a.reduce((s, v) => s + v, 0) / a.length, sideways = (R, k) => (R.P.cols === 'one' && R.term[k] ? R.term[k].t[1] : F.ph[k]);
  for (const G of Object.values(groups)) {
    const fromOf = k => { const s = G.src.term[k]; return s && s.a && s.b ? (s.a[0] > s.b[0] ? s.a : s.b) : s && s.t; };
    const ph = G.ph.filter(sp => fromOf(sp.k));
    if (!ph.length) continue;
    const fx = ph.map(sp => fromOf(sp.k)[0]), tx = ph.map(sp => sp.to[0]);
    const dir = Math.sign(mean(tx) - mean(fx)) || 1, zs = c.spanZ - 0.55;
    const pin = (x, w) => (S.pins && S.pins.get(bay.id + '|' + G.R.el.id + '|' + w)) ?? x;
    const x0 = clearOf((dir > 0 ? Math.min(...fx) : Math.max(...fx)) - dir * (sL + 0.4), -dir);
    // (further back where the span is given its length, as over to a gantry two spans end on; never short of its drop)
    const set = G.end && G.R.el.link && G.R.el.link.len > 0 ? G.R.el.x - dir * G.R.el.link.len : null;
    const x1 = x0 + dir * 0.35, xa = set == null ? pin(x0, 'a') : dir > 0 ? Math.min(x1, set) : Math.max(x1, set);
    const gz = G.end ? (G.R.P.beamZ || c.spanZ) : c.spanZ;
    const face = G.end && G.R.P.style !== 'lattice' ? 0.2 : gantryCw(c.Um) / 2;
    const xb = G.end ? G.R.el.x : pin(clearOf((dir > 0 ? Math.max(...tx) : Math.min(...tx)) + dir * (sL + 0.4), dir), 'b');
    const by = { yard: yard.id, bay: bay.id, col: bay.col, side: bay.side, pad: baseW(portalCw(c.Um), c.spanZ + girderD(c.Um)) + 0.65 }, id = bay.id + '|' + G.R.el.id + '|';
    if (G.end) G.R.spanLen = Math.abs(xb - xa);
    if (set == null && !placed.some(R => R.el.type === 'gantry' && Math.abs(R.el.x - xa) < 1.5)) S.spanAt.push({ ...by, key: id + 'a', x: xa, out: -dir });
    // (a span given its length has its far portal of the gantry's own kind, where that was chosen: tubular or lattice, with peaks or without)
    const own = set != null && G.R.el.P || {}, tb = own.style ? own.style !== 'lattice' : tubularAt(c.Um), fpA = tb ? 0.2 : portalCw(c.Um) / 2;
    const atA = { x: xa, dir, z: {}, tb, bare: own.peak === 0 }, atB = G.end ? null : { x: xb, dir: -dir, z: {} };
    portalsAt.push(atA);
    // (a span to a gantry is a line a conductor can be tapped off anywhere along it: connect.js)
    if (G.end) S.spans[G.R.el.id] = { id: G.R.el.id, bus: { name: 'Span to ' + (G.R.el.desig || 'the gantry') + ' in ' + bay.name }, yardId: yard.id, type: 'strung', phases: [], u0: 0 };
    if (!G.end) { portalsAt.push(atB); S.spanAt.push({ ...by, key: id + 'b', x: xb, out: dir }); }
    for (const sp of ph) {
      const k = sp.k, y = F.ph[k], from = fromOf(k), runs = perK[k].runs;
      const fp = tubularAt(c.Um) ? 0.2 : portalCw(c.Um) / 2, pinB = G.end ? [xb - dir * face, y, gz - girderD(c.Um) / 2 + 0.05] : [xb - dir * fp, y, zs + 0.2];
      const hung = strained([xa + dir * fpA, y, zs + 0.2], [xa + dir * sL, y, zs], G.end ? [xb - dir * (face + G.R.P.strL), y, gz - 0.55] : [xb - dir * sL, y, zs], pinB, 0.03, 24);
      const line = hung.pts, pB = hung.f, ru = spanTag(sp);
      if (G.end) S.spans[G.R.el.id].phases.push(line.map(W));
      atA.z[k] = hung.e[2]; if (atB) atB.z[k] = hung.f[2];
      runs.push({ ru, pts: line, kind: 'span', bund: { t0: 0, t1: 0, keep: true } });
      // Join the actual bundle with a transverse tap clamp at each drop.
      const tap = t => {
        const p = [t[0], y, zAt(line, t[0])], w = [0.4, 0, zAt(line, t[0] + 0.2) - zAt(line, t[0] - 0.2)];
        if (bundleN(c.Um) > 1) bundleClamp(g, p, c, false, w);
        else clamps.push(g.box(p[0], y, p[2]-0.05, 0.14, 0.14, 0.1, 'alu'));
        runs.push({ ru, pts: [t, p], kind: 'span', w });
      };
      tap(from);
      if (!G.end) { tap(sp.to); continue; }
      // On the gantry: a tension string on the bay side, and a jumper loop under the beam to
      // the line's own dead end
      strainString(g, pinB, pB, c.Um);
      // Meet the existing half-loop under the beam with a horizontal
      // tangent. A second sag here would put a kink at the shared point.
      const loop = [], gx = G.R.el.x, { round, y: gy = 0 } = G.R.beam || {}, way = round ? roundPole([pB[0] - gx, y - gy], [sp.to[0] - gx, sideways(G.R, k) - gy], round) : null;
      for (let i = 0; i <= 12; i++) {
        const t = i / 12, p = way ? way.along(t).map((v, j) => v + (j ? gy : gx)) : [pB[0] + (sp.to[0] - pB[0]) * t, y + (sideways(G.R, k) - y) * t];
        loop.push([p[0], p[1], sp.to[2] + (pB[2] - sp.to[2]) * (1 - t) ** 2]);
      }
      runs.push({ ru, pts: loop, kind: 'span', bund: { t0: 0, t1: 0.6, keep: true } });
    }
  }

  // The slack of a span that leaves its gantry (P) no steeper than the string it hangs from (line-gantry.js)
  function strainedAt(P, a, b) {
    const string = stringFall(P.strL), chord = (a[2] - b[2]) / Math.max(0.5, Math.hypot(b[0] - a[0], b[1] - a[1]));
    return Math.min(0.012, Math.max(0.0005, (8 / 3) * ((string - chord) / 4) ** 2 * (string > chord)));
  }
  /* A side of a phase-shifting transformer turned to the bay, ahead of where its run ends (a) and no
     further to the side than that: a conductor goes straight over to its bushings */
  function faces(it, w, a, dir) {
    const b = it.term[w].map(inv), o = inv(it.toWorld([0, 0, 0])), n = inv(it.toWorld([w === 'hv' ? 1 : -1, 0, 0]));
    const ahead = (Math.min(...b.map(p => p[0] * dir)) - a[0] * dir), aside = Math.abs(b.reduce((s, p) => s + p[1], 0) / b.length);
    return (n[0] - o[0]) * dir < -0.9 && ahead > 0.5 && aside <= Math.max(4, ahead);
  }
  /* The cables to a side of a phase-shifting transformer: from the bay's sealing ends below ground round to
     sealing ends of its own beside the bund, and up from those to its terminals. base: where phase k's cable
     goes down, in the bay's frame. False where there is no room for them. */
  function cablesRound(it, w, cab, base, dir) {
    const O = W([0, 0, 0]), G1 = W([dir, 0, 0]), l = Math.hypot(G1[0] - O[0], G1[1] - O[1]) || 1, A = cab.map(v => W(base(v))), Q = sealingEnds(S, it, w, c, F.W);
    const way = cableWays(A, [(G1[0] - O[0]) / l, (G1[1] - O[1]) / l], Q, between(S, d)), depth = -0.9;
    if (!way) return false;
    Q.put(bay.id, way.straight);
    cab.forEach((v, i) => {
      const { j, line } = way.list[i], top = inv(Q.top(j)), P0 = A[i], P1 = Q.E[j];
      const path = [[P0[0], P0[1], P0[2]], [P0[0], P0[1], depth], ...line.map(p => [p[0], p[1], depth]), [P1[0], P1[1], depth], [P1[0], P1[1], Q.z[j]]];
      const pts = roundedRun(path.filter((p, q) => !q || Math.hypot(...p.map((m, z) => m - path[q - 1][z])) > 0.02), 0.6), ov = (bay.runs && bay.runs[v.ru]) || {};
      cables.push({ pts, k: v.k, ru: v.ru, d: ov.d || 90, n: 1 });
      S.prims.push({ k: 'tube', pts, r: ov.d ? ov.d / 2000 : 0.045, m: 'cable', o: bay.id, ru: v.ru, L: 'cond', ck: 'cable' });
      const q = inv(Q.bush[j]); perK[v.k].runs.push({ ru: v.ru, pts: arch(top, q) || hang([top, q], down), kind: 'run' });
    });
    return true;
  }

  // A cable to the transformer: a sealing end at the bay, then down below ground and along.
  for (const [F1, key, dir] of [[bay.feeds, 'cable', 1], [bay.feedA, 'cableA', -1]]) {
    const cab = perK.map((Pk, k) => Pk[key] && Object.assign({ k }, Pk[key])).filter(Boolean);
    if (!cab.length) continue;
    const it = S.items[F1.item], w = F1.w, ends = it.term[w + 'Cable'] || it.term[w];
    let xt = null, cse = null;
    if (cab.some(v => v.from)) {
      const xs = cab.filter(v => v.from).map(v => v.from[0]);
      xt = (dir > 0 ? Math.max(...xs) : Math.min(...xs)) + dir * Math.max(1.6, 0.6 * c.pitch);
      const Pc = resolveParams(DEFS.cse, {}, c), cx = { c, ph: F.ph.slice(), W: F.W, live: [] };
      cse = DEFS.cse.build(Pc, cx);
      for (const p of place(cse.prims, [xt, 0, 0], 0)) g.p.push(p);
    }
    const ctr = [it.item.x, it.item.y], depth = -0.9;
    if (twoEnded(it.item.type) && cablesRound(it, w, cab, v => (v.from ? [xt + cse.ends[v.k][0], F.ph[v.k], cse.ends[v.k][2]] : v.cse.ends[v.k]), dir)) {
      for (const v of cab) if (v.from) { const t = cse.term[v.k]; perK[v.k].runs.push({ ru: v.ru, pts: hang([v.from, [xt + t.t[0], t.t[1], t.t[2]]], hung), kind: 'run' }); }
      continue;
    }
    for (const v of cab) {
      const y = F.ph[v.k];
      let base;
      if (v.from) {
        const t = cse.term[v.k], top = [xt + t.t[0], t.t[1], t.t[2]];
        perK[v.k].runs.push({ ru: v.ru, pts: hang([v.from, top], hung), kind: 'run' });
        base = [xt + cse.ends[v.k][0], y, cse.ends[v.k][2]];
      } else {
        base = v.cse.ends[v.k];
      }
      const A = W(base), E = ends[v.kk];
      const ux = E[0] - ctr[0], uy = E[1] - ctr[1], ul = Math.hypot(ux, uy) || 1;
      // (a three-winding unit's MV and LV stand beside each other: straight off the side they are on)
      const off = it.item.type === 'tx3' ? sub(it.toWorld([w === 'hv' ? 1 : -1, 0, 0]), it.toWorld([0, 0, 0])) : [ux / ul, uy / ul];
      const rise = E[2] > 0.6 ? [E[0] + off[0] * 0.8, E[1] + off[1] * 0.8] : [E[0], E[1]];
      const path = [A, [A[0], A[1], depth]];
      // A transformer beside the bay rather than ahead of it (a yard turned square to the
      // transformers): the cable runs along the row of bay ends, past the end of the yard where the
      // transformer stands beyond it, and along that end to the transformer
      const Rb = inv([rise[0], rise[1], 0]), fwd = dir < 0 || (v.cse && v.cse.el.rot === 180) ? -1 : 1;
      if ((Rb[0] - base[0]) * fwd < 0 && Math.abs(Rb[1] - base[1]) > 1) {
        const leg = F.leg || 0, toY = p => G.on(leg, p[0], p[1]), fromY = (u, s) => [...G.at(u, s, leg), depth];
        const a = toY(A), r = toY(rise);
        const uMax = Math.max(0, ...yard.bays.filter(b => !isEnd(b)).map(b => gr.edge(b.col + (b.span || 1))));
        const lane = r[0] < -0.5 ? -Math.min(2.5, -r[0] / 2) : r[0] > uMax + 0.5 ? uMax + Math.min(2.5, (r[0] - uMax) / 2) : null;
        if (lane == null) path.push(fromY(r[0], a[1]));
        else if (Math.abs(r[1] - a[1]) > 1) path.push(fromY(lane, a[1]), fromY(lane, r[1]));
      } else if (it.item.type === 'tx3' && isLow(w) && v.cse && Math.abs(Rb[1] - base[1]) > 3) {
        /* The second yard of a row of three-winding transformers stands beside the first (arrange.js):
           its cables run in lanes along the bay ends, 0.2 m apart, and cross the road square to it. The
           ones that turn first take the inner lanes, so none crosses another. */
        const leg = F.leg || 0, toY = p => G.on(leg, p[0], p[1]), a = toY(A), r = toY(rise), sg = Math.sign(r[0] - a[0]);
        const mine = cab.filter(q => q.cse).map(q => toY(W(q.cse.ends[q.k]))[0]), up = Math.sign(r[1] - a[1]);
        const before = yard.bays.filter(b => b !== bay && b.side === bay.side && b.feeds && b.feeds.w === w && (b.col - bay.col) * sg > 0).length;
        const lane = a[1] + up * (0.7 + 0.2 * (3 * before + mine.filter(u => (u - a[0]) * sg > 0.01).length));
        path.push([...G.at(a[0], lane, leg), depth], [...G.at(r[0], lane, leg), depth]);
      }
      path.push([rise[0], rise[1], depth]);
      if (E[2] > 0.6) path.push([rise[0], rise[1], E[2] - 0.5]);
      const pts = roundedRun([...path, E], 0.7);
      const ov = (bay.runs && bay.runs[v.ru]) || {};
      cables.push({ pts, k: v.k, ru: v.ru, d: ov.d || 90, n: 1 });
      S.prims.push({ k: 'tube', pts, r: ov.d ? ov.d / 2000 : 0.045, m: 'cable', o: bay.id, ru: v.ru, L: 'cond', ck: 'cable' });
    }
  }

  for (let k = 0; k < perK.length; k++) {
    const { runs, tees } = perK[k];
    let ru = '';
    const push = (pts, kind, how = hung) => runs.push({ ru, pts: how ? hang(pts, how) : pts, kind });
    // (a conductor on the line of a gantry's one column goes round it)
    for (const R of placed) if (R.beam && R.beam.round) for (const r of runs) {
      const A = r.pts[0], B = r.pts.at(-1), { round, y: gy = 0 } = R.beam, way = r.lead || r.kind === 'span' ? null : roundPole([A[0] - R.el.x, A[1] - gy], [B[0] - R.el.x, B[1] - gy], round);
      if (way) r.pts = r.pts.map(p => { const y = way.level(p[0] - R.el.x); return y == null ? p : [p[0], y + gy, p[2]]; });
    }
    // Shunt equipment out of a run is teed up to the conductor over it (a downlead off a span),
    // else jumpered to the nearest terminal.
    for (const { t, r: tr } of tees) {
      ru = 'tee>' + tr;
      if (bay.runs && bay.runs[ru] && bay.runs[ru].off) continue;
      let best = null, bestRun = null, way = null;
      for (const r of runs) {
        for (let i = 0; i < r.pts.length - 1; i++) {
          const p = r.pts[i], q = r.pts[i + 1], lo = Math.min(p[0], q[0]), hi = Math.max(p[0], q[0]);
          if (t[0] < lo - 1e-6 || t[0] > hi + 1e-6 || hi - lo < 1e-6) continue;
          const f = Math.min(1, Math.max(0, (t[0] - p[0]) / (q[0] - p[0])));
          const at = p.map((v,i) => v + (q[i]-v)*f);
          if (at[2] < t[2] - 0.3 || Math.abs(at[1] - t[1]) > 0.1) continue;
          if (!best || at[2] < best[2]) { best = at; bestRun = r; way = sub(q, p); }
        }
      }
      if (best && bestRun.lead && deferred(bestRun.lead.R, k)) { bestRun.lead.R.lead[k].taps.push(t); continue; }
      if (best) {
        const alone = bestRun.rigid || bundleN(c.Um) < 2;
        if (!alone) bundleClamp(g, best, c, false, way);
        else clamps.push(g.box(best[0], best[1], best[2]-0.05, 0.12, 0.10, 0.10, 'alu'));
        runs.push({ ru, pts: [t,best], kind: 'tee', single: true, w: way, on: bestRun.rigid ? rigidR : c.cond / 2, yoke: !alone });
      } else {
        let nb = null, nd = Infinity;
        for (const R of placed) for (const v of Object.values(R.term[k] || {})) {
          const dd = Math.hypot(v[0] - t[0], v[2] - t[2]);
          if (dd > 0.2 && dd < nd && R.defn.role !== 'shunt') { nd = dd; nb = v; }
        }
        if (nb && nd < 20) push([t, [t[0], t[1], Math.max(t[2], nb[2]) + 0.4], [nb[0], nb[1], Math.max(t[2], nb[2]) + 0.4], nb], 'tee', raised);
      }
    }
    // What an end of a run is on, for its fitting (parts/leads.js): a terminal, or a tap's clamp on a
    // busbar, a span or a tube. Null on a post insulator, a gantry's string or another run.
    const pads = new Map(), padKey = p => p.map(v => Math.round(v * 1000)).join();
    const O = W([0, 0, 0]), turn = v => sub(W(v), O);
    if (!S.drawingOnly) {
      for (const R of placed) { const T = R.term[k]; if (T && !['pi', 'gantry'].includes(R.el.type)) for (const key in T) { const o = key === 'a' ? T.b : key === 'b' ? T.a : null; pads.set(padKey(T[key]), { n: 0, m: 0, dir: o ? turn(sub(o, T[key])) : turn([(landOn(R).dir || 1) * (R.el.rot === 180 ? -1 : 1), 0, 0]), on: landOn(R) }); } }
      for (const F1 of [bay.feeds, bay.feedA]) { const it = F1 && S.items[F1.item]; for (const v of (it && it.term[F1.w]) || []) pads.set(padKey(inv(v)), { n: 0, m: 0, dir: null, on: landOn(it, F1.w) }); }
      for (const r of runs) for (const p of [r.pts[0], r.pts.at(-1)]) { const v = pads.get(padKey(p)); if (v) v.m++; }
    }
    const landAt = p => { const v = pads.get(padKey(p)); return v ? { dir: v.dir, on: v.on } : {}; };
    const fitAt = (r, i, n) => {
      const p = i ? r.pts.at(-1) : r.pts[0], pad = pads.get(padKey(p));
      if (pad) return { as: 'term', dir: pad.dir, lift: pad.n++, many: pad.m > 1, on: pad.on };
      const bus = r.ru.startsWith('bus:') && r.kind === 'riser' && busMap[r.ru.slice(4, r.ru.indexOf('>'))];
      const drop = r.kind === 'span' && r.pts.length === 2 && i, on = bus && i ? (bus.type === 'tubular' ? c.tube / 2 : c.cond / 2) : (i && r.on) || (drop ? c.cond / 2 : 0);
      if (!on) return r.rigid && r.post ? { as: 'end' } : null;
      // (a bundle is tapped on the middle of its yoke, 20 mm thick)
      if (bundleN(c.Um) > 1 && (bus ? bus.type !== 'tubular' : drop || r.yoke)) return { as: 'term', dir: null, on: { h: 0.01, d: 0.01 } };
      for (const q of clamps) if (len(sub(q.c, p)) < 0.1) q.only2d = true;    // (the drawings keep the box, the 3D view has the clamp)
      return { as: 'tap', w: turn(r.w || (bus && !along ? [0, 1, 0] : [1, 0, 0])), R: on };
    };
    for (const r of runs) {
      const pts = r.pts.map(W), ov = (bay.runs && bay.runs[r.ru]) || {}, rr = ov.d ? ov.d / 2000 : null, mine = { o: bay.id, ru: r.ru, L: 'cond', phase: k, ck: r.kind };
      const n = r.rigid ? 1 : ov.n || bundleN(c.Um), rc = rr || c.cond / 2;
      conds.push({ pts, kind: r.kind, k, local: r.pts, rigid: !!r.rigid, ru: r.ru, n, d: Math.round((r.rigid ? rr || rigidR : rc) * 2000), d0: Math.round((r.rigid ? rigidR : c.cond / 2) * 2000) });
      if (r.lead && deferred(r.lead.R, k)) { const D = r.lead.R.lead[k]; Object.assign(D, { cond: conds.at(-1), land: landAt(D.E), taps: D.taps.map(t => Object.assign(t.slice(), { land: landAt(t) })) }); continue; }
      const lay = l => {
        if (S.drawingOnly) { for (const q of l) if (!q.only3d) S.prims.push(Object.assign(q, mine)); return; }
        const tubes = l.filter(q => q.k === 'tube'), a = fitAt(r, 0, tubes.length), b = fitAt(r, 1, tubes.length);
        for (const q of kept('run|' + JSON.stringify([tubes, l.length, a, b, c.Irf, c.Um, mine]), () => {
          const f = new Geo();
          dress(f, tubes, a, b, { A: c.Irf, Um: c.Um });
          return l.concat(f.p).map(q => Object.assign(q, mine));
        })) S.prims.push(q);
      };
      const bundle = o => lay(bundleParts(pts, n, rc, { ...o, spec: ov.spec }));
      // (open at a post that holds the bundle at its spacing, square across the bay in its jaws)
      const across = () => { const a = W([0, 0, 0]), b = W([0, 1, 0]); return [b[0] - a[0], b[1] - a[1]]; };
      const ends = o => [r.pts[0], r.pts[r.pts.length - 1]].reduce((q, p, i) => (open(k, p) ? { ...q, ['t' + i]: 0, ['n' + i]: across() } : q), o);
      const hl = Math.hypot(pts[pts.length - 1][0] - pts[0][0], pts[pts.length - 1][1] - pts[0][1]);
      if (r.bund && (hl > 4 || r.bund.keep)) { bundle(ends(r.bund)); continue; }
      // From 300 kV every flexible conductor is a bundle (twin, quad from 500 kV), the spans and
      // the droppers and jumpers to the equipment alike, for the bay's current and corona;
      // a jumper narrows to one conductor over its last half metre at each terminal
      if (!r.rigid && !r.single && n > 1 && (hl > 4 || r.kind !== 'span')) bundle(ends({ t0: 0.5, t1: 0.5 }));
      else lay([r.rigid ? { k: 'tube', pts, r: rr || rigidR, m: 'alu' } : { k: 'tube', pts, r: rc, m: 'cond', st: outside(rc, ov.spec) }]);
    }
  }
  // Portals for the high-level spans, unless a gantry already stands there.
  const seen = [], ptips = [];
  for (const p of portalsAt) {
    // (two spans that end on one from either side: the second brings its strings only)
    const twin = portalsAt.find(q => q !== p && Math.abs(q.x - p.x) < 0.02 && q.dir === -p.dir);
    if (twin && seen.includes(twin.x)) { portalStrings(g, twin.x, p.dir, p.z, F, c, p.tb); continue; }
    if (seen.some(x => Math.abs(x - p.x) < 1.5)) continue;
    if (placed.some(R => R.el.type === 'gantry' && Math.abs(R.el.x - p.x) < 1.5)) continue;
    seen.push(p.x);
    const tips = portal(g, p.x, p.dir, p.z, F, c, spanLeg, !S.peaks || p.bare ? 0 : Math.round((2 + c.Um / 200) * 10) / 10, !S.ewNone, p.tb);
    if (tips && tips.length > 1) ptips.push({ x: p.x, tips });
  }
  // With peaks kept beside the masts and the earthwires not strung between the structures
  // (site.ewLink), they run along the bay from portal to portal over the high-level spans
  if (S.peaks && !S.ewLink && !S.ewNone && Object.values(S.items || {}).some(R => R.item.type === 'mast')) {
    ptips.sort((a, b) => a.x - b.x);
    for (let i = 0; i < ptips.length - 1; i++) if (ptips[i + 1].x - ptips[i].x > 3) for (const j of [0, 1]) g.tube(bundleSag(ptips[i].tips[j], ptips[i + 1].tips[j]), 0.006, 'steelw');
  }
  // The structures' earthwire clamps, for the earthwires along the bay (stringEarthwires)
  for (const p of ptips) S.ewTips.push({ yardId: yard.id, o: bay.id, sid: bay.id + '@' + p.x.toFixed(2), pts: p.tips.map(v => W(v)) });
  for (const R of placed) if (R.tips && R.tips.length > 1) S.ewTips.push({ yardId: yard.id, o: R.el.id, sid: R.el.id, pts: R.tips.map(v => W(v)) });
  for (const p of place(g.p, F.origin, F.yaw, bay.id, 'eq')) S.prims.push(p);

  // The bay's strip, for picking it and for its section.
  const xs = placed.map(R => [R.el.x - R.len / 2, R.el.x + R.len / 2, ...R.term.flatMap(t => Object.values(t).map(v => v[0]))]).flat();
  let x0 = xs.length ? Math.min(...xs) : 0, x1 = xs.length ? Math.max(...xs) : 0;
  for (const b of Object.values(busMap)) { const bx = busX(b); if (bx != null && !along) { x0 = Math.min(x0, bx - c.bp - 1); x1 = Math.max(x1, bx + c.bp + 1); } }
  if (!placed.length && !F.inline && !F.free) { x0 = 0; x1 = Math.max(x1, c.pitch * 6); }
  if (bay.kind === 'spare' && !placed.length) {
    const bx = Math.max(...Object.values(busMap).map(b => busX(b) || 0), 0);
    x0 = bx + c.bp + 1; x1 = x0 + c.pitch * 6;
  }
  // (a group on its own takes up its phases and N round them, or its gantry's width)
  const hw = F.free && !placed.some(R => R.el.type === 'gantry') ? Math.max(...F.ph.map(Math.abs)) + N : F.W / 2;
  const strip = [[x0, -hw], [x1, -hw], [x1, hw], [x0, hw]].map(v => W([v[0], v[1], 0]));
  const end = W([x1 + 1.5, 0, 0]);
  S.bays.push({ id: bay.id, yardId: yard.id, bay, F, x0, x1, strip, conds, cables, placed, c, sf, ...(F.free && placed.length < 2 ? { noSec: true } : {}) });
  S.labels.push({ o: bay.id, text: bay.name, at: end, kind: 'bay', yaw: F.yaw, spare: bay.kind === 'spare' && !placed.length });
}

function primY(p) { return p.c ? p.c[1] : p.p ? p.p[1] : p.pts ? p.pts[0][1] : 0; }
function shiftX(p, dx) {
  if (!dx) return;
  const s = v => [v[0] + dx, v[1], v[2]];
  if (p.c) p.c = s(p.c);
  if (p.p) p.p = s(p.p);
  if (p.q) p.q = s(p.q);
  if (p.pts) p.pts = p.pts.map(s);
  if (p.mv) p.mv = mapMv(p.mv, s, v => v);
}

function nearestOnBusLocal(bus, k, W, inv, exit, entry) {
  const q = inv(nearestOnBus(bus, k, W(entry)));
  return q[0] > (entry[0] + exit[0]) / 2;
}


// Distance in the x-z plane from point p to segment a-b.
// A dropper cut only as slack as keeps it `need` off the busbar's other phases (their conductors as drawn)
function clearDrop(a, taps, wires, held, W, need, zMin) {
  let best = null, bd = -Infinity;
  for (const b of taps) {
    const box = [W(a), W(b)], lo = [0, 1].map(i => Math.min(box[0][i], box[1][i]) - need), hi = [0, 1].map(i => Math.max(box[0][i], box[1][i]) + need), off = [];
    for (const w of wires) for (let i = 1; i < w.pts.length; i++) {
      const p = w.pts[i - 1], q = w.pts[i];
      if ([0, 1].some(j => Math.max(p[j], q[j]) < lo[j] || Math.min(p[j], q[j]) > hi[j])) continue;
      const n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]) / 0.25));
      // (no more than the terminal it leaves is clear of them itself)
      for (let k = 0; k <= n; k++) { const v = [0, 1, 2].map(j => p[j] + (q[j] - p[j]) * k / n); off.push({ p: v, d: Math.min(need, Math.hypot(...v.map((x, j) => x - box[0][j])) - 0.01) }); }
    }
    for (const h of held) { const p = W(h.p); off.push({ p, d: Math.min(h.d, Math.hypot(...p.map((x, j) => x - box[0][j])) - 0.01), o: h.o }); }
    const ways = []; for (let s = 0.006; s < 0.2; s *= 1.25) ways.push(() => hang([a, b], { zMin, slack: s, dmax: 3 }));
    // (and out level over the corona shield of the cap it leaves, before it dips)
    const out = held.find(h => h.own); if (out) for (let s = 0.006; s < 0.2; s *= 1.25) ways.push(() => levelOut(hang([a, b], { zMin, slack: s, dmax: 3 }), out.own));
    // (up first, then over, where it hangs too near one of the module's bushings)
    if (held.length) for (const h of [0.5, 0.7, 0.9]) for (const o of [0.05, 0.3]) ways.push(() => { const m = [a[0] + (b[0] - a[0]) * o, a[1] + (b[1] - a[1]) * o, a[2] + (b[2] - a[2]) * h]; return Array.from({ length: 13 }, (_, i) => { const t = i / 12, u = 1 - t; return a.map((v, j) => u * u * v + 2 * u * t * m[j] + t * t * b[j]); }); });
    for (const way of ways) {
      const pts = way(), on = pts.map(W);
      let m = Infinity, own = 0;
      for (const { p, d, o } of off) for (let i = 1; i < on.length; i++) { const v = distSeg(p, on[i - 1], on[i]) - d; if (o) own = Math.min(own, v); else m = Math.min(m, v); }
      if (m >= 0) m = own; else m -= 100;   // (the other phases come first)
      if (m > bd + 0.005) { bd = m; best = { q: b, pts }; }
      if (m >= 0) return best;
    }
  }
  return best;
}
// A hanging lead held up where it leaves its terminal (up: its slope there, off the stiffness of its lug and barrel), its dip taken up over 2 m
function levelOut(pts, up) {
  const [a, n] = pts, run = p => Math.hypot(p[0] - a[0], p[1] - a[1]), s1 = run(n), fall = s1 > 0.05 ? (a[2] - n[2]) / s1 + up : 0, S = Math.min(2, run(pts.at(-1)) / 2);
  if (fall <= 0) return pts;
  const out = [a];
  for (let i = 1; i < pts.length; i++) {
    const p = pts[i - 1], q = pts[i], m = run(p) < S ? Math.max(1, Math.ceil((run(q) - run(p)) / 0.2)) : 1;
    for (let k = 1; k <= m; k++) { const v = p.map((x, j) => x + (q[j] - x) * k / m), s = run(v); out.push(s < S ? [v[0], v[1], v[2] + fall * s * (1 - s / S) ** 2] : v); }
  }
  return out;
}
function distSeg(p, a, b) {
  const d = [0, 1, 2].map(i => b[i] - a[i]), L2 = d[0] ** 2 + d[1] ** 2 + d[2] ** 2, t = L2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1] + (p[2] - a[2]) * d[2]) / L2)) : 0;
  return Math.hypot(a[0] + d[0] * t - p[0], a[1] + d[1] * t - p[1], a[2] + d[2] * t - p[2]);
}
function distXZ(p, a, b) {
  const dx = b[0] - a[0], dz = b[2] - a[2], L2 = dx * dx + dz * dz;
  let t = L2 ? ((p[0] - a[0]) * dx + (p[2] - a[2]) * dz) / L2 : 0; t = Math.max(0, Math.min(1, t));
  return Math.hypot(a[0] + dx * t - p[0], a[2] + dz * t - p[2]);
}

/* A span portal over a bay: lattice A-frame columns at the bay's edges and a lattice girder,
   whose strain strings take the high-level span off its bottom chord on the span's side. */
function portal(g, x, dir, zc, F, c, leg, peak = 0, wire = true, tb = tubularAt(c.Um)) {
  const W = F.W, cw = portalCw(c.Um), gd = girderD(c.Um), zs = c.spanZ - 0.55;
  const zBot = zs + 0.15;
  const fr = portalFrame(g, x, -W / 2, W / 2, { zBot, gd, cw, wb: baseW(cw, zBot + gd), leg, peak, colBr: c.Um >= 245 ? 'x' : 'z', tube: tb });
  // Shield wire across the bay from peak to peak
  if (peak > 0 && wire && fr.tips.length > 1) g.tube(bundleSag(fr.tips[0], fr.tips[1]), 0.006, 'steelw');
  portalStrings(g, x, dir, zc, F, c, tb);
  portalPlates(g, x, zBot, c.Um, F.ph, 'bay', tb);
  return fr.tips;
}
function portalStrings(g, x, dir, zc, F, c, tb = tubularAt(c.Um)) {
  const off = tb ? 0.2 : portalCw(c.Um) / 2, z = c.spanZ - 0.55 + 0.15 + 0.05, strL = strainLen(c.Um);
  F.ph.forEach((y, k) => { if (zc[k] != null) strainString(g, [x + dir * off, y, z], [x + dir * (strL + off), y, zc[k]], c.Um); });
}

/* The earthwires between the structures. A utility strings its overhead earthwire as one network
   over the yard, not structure by structure: along each line of columns at a bay's edge it runs
   peak to peak from the line gantry over the span portals to the busbar's portals, on across the
   busbars to the bays on the far side, and from a line gantry out to the line's first tower
   (WAPA's Keswick 115 kV yard, drawing KE 1014: one steel ground wire from the peak of column T
   to the peak of column L, over the beam's middle column). Every column it lands on is bolted
   steel down to a pier whose riser bonds it to the earth grid, so a strike on any earthwire
   has every structure of the network to reach the grid by. Here: on each line of columns at the
   edge of a bay, the clamps of the yard's structures in order along it, each joined to the next
   where they stand 3 to EW_MAX m apart (when the site asks for it, site.ewLink); and along the row of a structure's own two peaks, on
   to the next structure in that row up to EW_ROW m away.                                                        */
const EW_MAX = 90, EW_ROW = 45;
function stringEarthwires(S, yard) {
  if (!S.ewLink) return;   // an option: many yards leave each structure's earthwire on its own
  const all = S.ewTips.filter(t => t.yardId === yard.id).flatMap(t => t.pts.map(p => ({ p, o: t.o, sid: t.sid })));
  if (all.length < 2) return;
  const done = new Set(), key = (a, b) => [a, b].map(p => p.map(v => v.toFixed(1)).join(',')).sort().join('|');
  for (const B of S.bays) {
    if (B.yardId !== yard.id || B.F.inline || B.indoor) continue;
    const inv = worldToBay(B.F);
    for (const j of [-1, 1]) {
      const lat = j * B.F.W / 2, on = [];
      for (const t of all) {
        const q = inv(t.p);
        if (Math.abs(q[1] - lat) < 0.3 && !on.some(v => Math.abs(v.x - q[0]) < 0.3)) on.push({ x: q[0], t });
      }
      on.sort((a, b) => a.x - b.x);
      for (let i = 0; i < on.length - 1; i++) {
        const a = on[i].t, b = on[i + 1].t, L = on[i + 1].x - on[i].x, k = key(a.p, b.p);
        if (L < 3 || L > EW_MAX || done.has(k)) continue;
        done.add(k);
        S.prims.push({ k: 'tube', pts: bundleSag(a.p, b.p), r: 0.006, m: 'steelw', o: B.id, L: 'eq', ew: 'along' });
      }
    }
  }
  // Across the bays: gantries and portals that stand in a row, on one line across the yard,
  // joined over a bay between them that has none, up to EW_ROW apart
  for (const T of S.ewTips) {
    if (T.yardId !== yard.id || T.pts.length < 2) continue;
    const [p0, p1] = T.pts, dx = p1[0] - p0[0], dy = p1[1] - p0[1], L0 = Math.hypot(dx, dy);
    if (L0 < 1) continue;
    const ux = dx / L0, uy = dy / L0, on = [];
    for (const t of all) {
      const rx = t.p[0] - p0[0], ry = t.p[1] - p0[1], a = rx * ux + ry * uy;
      if (Math.abs(rx * uy - ry * ux) < 0.3 && !on.some(v => Math.abs(v.a - a) < 0.3)) on.push({ a, t });
    }
    on.sort((u, v) => u.a - v.a);
    for (let i = 0; i < on.length - 1; i++) {
      const a = on[i].t, b = on[i + 1].t, L = on[i + 1].a - on[i].a, k = key(a.p, b.p);
      if (L < 3 || L > EW_ROW || done.has(k) || a.sid === b.sid) continue;
      done.add(k);
      S.prims.push({ k: 'tube', pts: bundleSag(a.p, b.p), r: 0.006, m: 'steelw', o: T.o, L: 'eq', ew: 'row' });
    }
  }
}

/* Where every earthwire in the yard lands: a clamp on a structure's peak, bonded to the peak's
   steel by a flexible copper jumper round the clamp (so the joint does not carry the strike
   current through its bolts alone). S.ew sums them up for the checks and the schedule: the spans,
   their length, the structures they land on, how many separate networks they make, and any end
   that lands on no structure.                                                                  */
function bondEarthwires(S) {
  const tips = S.ewTips.flatMap(t => t.pts.map(p => ({ p, sid: t.sid, o: t.o })));
  // (a shield wire run by hand is bonded the same, and counted with the conductors)
  const hand = Object.values(S.wires || {}).filter(R => R.P.kind === 'ew').flatMap(R => R.route ? [R.route[0], R.route.at(-1)] : []);
  const near = p => tips.find(t => Math.hypot(t.p[0] - p[0], t.p[1] - p[1], t.p[2] - p[2]) < 0.35);
  const par = new Map(), find = x => { while (par.get(x) !== x) x = par.get(x); return x; };
  const join = (a, b) => { for (const x of [a, b]) if (!par.has(x)) par.set(x, x); par.set(find(a), find(b)); };
  const used = new Map();
  let n = 0, len = 0, loose = 0;
  for (const p of S.prims) {
    // (the switchyard's own: not the fence's barbed wire or a building's stays, which are steel
    // strand too, nor the line's earthwires outside the fence, nor a small wire of the close view)
    if (p.k !== 'tube' || p.m !== 'steelw' || !p.pts || (p.L !== 'eq' && p.L !== 'bus') || p.stub || p.only3d) continue;
    // (a wire along a busbar passes the clamps of the portals between its ends)
    const on = p.pts.map(near).filter(Boolean);
    n++;
    for (let i = 0; i < p.pts.length - 1; i++) len += Math.hypot(...[0, 1, 2].map(k => p.pts[i + 1][k] - p.pts[i][k]));
    for (const t of on) { used.set(t.p.map(v => v.toFixed(2)).join(','), t); join(on[0].sid, t.sid); }
    if (!near(p.pts[0]) || !near(p.pts[p.pts.length - 1])) loose++;
  }
  for (const t of used.values()) if (!par.has(t.sid)) par.set(t.sid, t.sid);
  const lands = new Map(used);
  for (const t of hand.map(near)) if (t) lands.set(t.p.map(v => v.toFixed(2)).join(','), t);
  for (const t of lands.values()) {
    if (S.drawingOnly) continue;
    const [x, y, z] = t.p;
    S.prims.push({ k: 'tube', pts: [[x + 0.04, y, z - 0.02], [x + 0.16, y, z - 0.1], [x + 0.17, y, z - 0.24], [x + 0.12, y, z - 0.36]], r: 0.007, m: 'cu', o: t.o, L: 'eq', only3d: true });
  }
  const nets = new Set([...par.keys()].map(find)).size;
  S.ew = { n, len, structures: new Set([...used.values()].map(t => t.sid)).size, nets, loose };
}

// Bay coordinates of a world point.
function worldToBay(F) {
  const c = Math.cos(F.yaw), s = Math.sin(F.yaw), o = F.origin;
  return p => { const dx = p[0] - o[0], dy = p[1] - o[1]; return [dx * c + dy * s, -dx * s + dy * c, p[2]]; };
}

/* ---- Site --------------------------------------------------------------------------------- */
/* The ground the site's own items stand on. The fence, its gates, the lights and the cameras are items
   (perimeter.js, parts/fence.js, gate.js, light.js, cctv.js); here is what follows from the line they make.
   The crushed rock of the yard runs 1.5 m outside the fence, 0.5 m past the grading ring, so a person
   touching the fence stands on it; a thin line on the plan marks it. The earth grid (IEEE 80): bare copper
   0.6 m deep in a mesh over the fenced yard, a grading ring 1 m outside the fence, rods at its corners and
   every 20 m or so, drawn chain-dotted on the plan. */
function buildSite(S, d) {
  const s = d.site, f = s.fence, W = s.W, D = s.D, g = new Geo();
  // A rectangle W by D with the fence f inside it, or the land and fence as outlines of any shape
  // (plot.js); either way the fence runs anticlockwise, side 0 first (s, e, n, w on a rectangle). The fence
  // itself, its gates, the lights and the cameras are items (perimeter.js); this is the ground they stand on.
  const poly = isPoly(s);
  const boundary = poly ? landOf(s) : [[0, 0], [W, 0], [W, D], [0, D]];
  const fence = poly ? fenceOf(s).pg : [[f, f], [W - f, f], [W - f, D - f], [f, D - f]];
  const nf = fence.length, loop = s.raw ? null : fenceLoop(d), gates = s.raw ? [] : gatesOf(d), main = gates.length ? mainGate(d) : null, foot = gates.find(v => v.ped && v !== main);
  // The leaves of every gate on the ground, for the walk in the 3D view: o its gate, k which of its leaves
  const leaves = [];
  for (const v of gates) {
    const R = S.items[v.id], w = p => { const [a, b] = R.toWorld([p[0], p[1], 0]), [x, y] = R.toWorld([0, 0, 0]); return [a - x, b - y]; };
    ((R && R.out.leaves) || []).forEach((q, k) => { const h = R.toWorld([q.h[0], q.h[1], 0]); leaves.push(Object.assign({}, q, { o: v.id, k, h: [h[0], h[1]], d: w(q.d), i: w(q.i) })); });
  }
  const only3d = p => { if (p) p.only3d = true; return p; };
  // The edge of the crushed rock, 1.5 m outside the fence, a thin line on the plan
  // On an outline, the room between the fence and the land is the least distance between them
  const room = poly ? landRoom(fence, boundary) : f;
  const rw = Math.min(1.5, room - 0.1);
  let rock = null;
  if (rw >= 1.0 && !poly) {
    const r = [[f - rw, f - rw], [W - f + rw, f - rw], [W - f + rw, D - f + rw], [f - rw, D - f + rw], [f - rw, f - rw]].map(p => [p[0], p[1], 0.004]);
    g.tube(r, 0.01, 'sym').planOnly = true;
    // In 3D: a strip of rock 100 mm thick outside the fence, between the grass and the yard surface
    for (const [cx, cy, dx, dy] of [[W / 2, f - rw / 2, W - 2 * f + 2 * rw, rw], [W / 2, D - f + rw / 2, W - 2 * f + 2 * rw, rw], [f - rw / 2, D / 2, rw, D - 2 * f], [W - f + rw / 2, D / 2, rw, D - 2 * f]])
      only3d(g.box(cx, cy, -0.06, dx, dy, 0.1, 'gravel'));
  } else if (rw >= 1.0) {
    // The same strip round a fence of any shape: the fence grown by rw, a quad of rock on each side
    const O = offset(fence, rw);
    if (O.pg) {
      rock = O.pg;
      g.tube(rock.concat([rock[0]]).map(p => [p[0], p[1], 0.004]), 0.01, 'sym').planOnly = true;
      const whole = O.src.length === nf && O.src.every((k, i) => k === i);
      for (let i = 0; i < nf; i++) {
        const a = fence[i], b = fence[(i + 1) % nf];
        if (whole) only3d(g.slab([a, b, rock[(i + 1) % nf], rock[i]], -0.06, 0.1, 'gravel'));
        else {
          const L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 0.05) continue;
          const nx = (b[1] - a[1]) / L * rw, ny = -(b[0] - a[0]) / L * rw;
          only3d(g.slab([a, b, [b[0] + nx, b[1] + ny], [a[0] + nx, a[1] + ny]], -0.06, 0.1, 'gravel'));
        }
      }
    }
  }
  const grid = earthGrid(g, d, S, f, W, D, poly ? { fence, land: boundary } : null);
  const works = siteWorks(S, d, g, { f, W, D, fence: poly ? fence : null, gate: main });
  for (const p of g.p) { p.o = 'site'; p.L = 'site'; S.prims.push(p); }
  const on = t => d.items.filter(i => i.type === t && S.items[i.id]);
  const G0 = s.raw ? rawGate(s) : null, raw = G0 && G0.W > 0 ? { a: [G0.p[0] - G0.u[0] * G0.W / 2, G0.p[1] - G0.u[1] * G0.W / 2], b: [G0.p[0] + G0.u[0] * G0.W / 2, G0.p[1] + G0.u[1] * G0.W / 2], id: null, H: s.fenceH } : null;
  // (gate: the main one; ped: the gate to walk in by; gates, runs: every gate and every piece of fence;
  // line: whether the fence goes all the way round)
  S.site = {
    boundary, fence, W, D, f, leaves, gate: main ? { a: main.a, b: main.b, id: main.id, H: main.H } : raw, ped: foot ? { a: foot.a, b: foot.b, id: foot.id } : null,
    gates: raw ? [raw] : gates.map(v => ({ a: v.a, b: v.b, id: v.id, ped: v.ped })), runs: s.raw ? fence.map((a, i) => ({ a, b: fence[(i + 1) % nf], id: null })) : segsOf(d).map(v => ({ a: v.a, b: v.b, id: v.id })),
    line: s.raw ? 'closed' : loop.state, gap: loop && loop.gap, lights: on('light').map(i => [i.x, i.y, S.items[i.id].P.H]), cams: on('cctv').map(i => [i.x, i.y]),
    drain: works.drain, pits: works.pits, grid, gridShown: !(d.draw && d.draw.egrid === false), rockW: rw >= 1.0 ? rw : 0,
  };
  if (poly) Object.assign(S.site, { poly: true, rock });
}
// The least distance from the fence to the land round it: at the fence's corners and the land's
function landRoom(fence, land) {
  let m = Infinity;
  for (const p of fence) m = Math.min(m, sdist(p, land));
  for (const p of land) m = Math.min(m, edgeNear(p, fence).d);
  return m;
}

/* The earth grid (IEEE 80, AS 2067 Section 8): bare copper (40 x 4 mm strip, or 120 mm2) 0.6 m
   deep, a mesh at d.site.mesh spacing over the fenced yard, a perimeter conductor just inside the
   fence and a grading ring 1 m outside it, joined at every mesh line; driven rods at the ring's
   corners and about every 20 m along it. On the plan only (chain-dotted), with the risers in 3D. */
function earthGrid(g, d, S, f, W, D, P) {
  const m = pickMesh(d, S, f, W, D, P), G = gridGeom(f, W, D, m, P), z = -0.6, plan = p => { if (p) p.planOnly = true; return p; };
  if (!G) return null;
  // Turned off for the drawings (Drawing, Earth grid): still sized and checked, only not drawn
  if (d.draw && d.draw.egrid === false) return G;
  const line = (p, q) => plan(g.tube([[p[0], p[1], z], [q[0], q[1], z]], 0.01, 'egrid'));
  if (G.poly) {
    for (const [p, q] of G.segs) line(p, q);
    const loop = pg => { for (let i = 0; i < pg.length; i++) line(pg[i], pg[(i + 1) % pg.length]); };
    loop(G.inner);
    if (G.ring) {
      const ring = G.outer;
      loop(ring);
      for (let i = 0; i < ring.length; i++) {
        const a = ring[i], b = ring[(i + 1) % ring.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(L / 20));
        for (let k = 0; k < n; k++) {
          const t = k / n, x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t;
          plan(g.cyl(x, y, z - 0.01, 0.35, 0.01, 'egrid'));
          const q = g.cyl(x, y, -3.6, 0.008, 3.0, 'cu'); if (q) q.only3d = true;
        }
      }
    }
    return G;
  }
  for (let i = 0; i <= G.nx; i++) { const x = G.x0 + (G.x1 - G.x0) * i / G.nx; line([x, G.Y0], [x, G.Y1]); }
  for (let j = 0; j <= G.ny; j++) { const y = G.y0 + (G.y1 - G.y0) * j / G.ny; line([G.X0, y], [G.X1, y]); }
  if (G.ring) {
    const ring = [[G.X0, G.Y0], [G.X1, G.Y0], [G.X1, G.Y1], [G.X0, G.Y1]];
    for (let i = 0; i < 4; i++) {
      const a = ring[i], b = ring[(i + 1) % 4], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(L / 20));
      line(a, b);
      for (let k = 0; k < n; k++) {
        const t = k / n, x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t;
        plan(g.cyl(x, y, z - 0.01, 0.35, 0.01, 'egrid'));                              // a driven rod, its symbol
        const q = g.cyl(x, y, -3.6, 0.008, 3.0, 'cu'); if (q) q.only3d = true;
      }
    }
  }
  return G;
}

/* The works inside the fence that the items do not draw: drainage and cable pits.

   Drainage. The yard falls gently to a perimeter drain just inside the fence (a pipe or open
   channel, 1:200 or so), with a catch pit every 40 m and a soakaway or outfall at the far corner
   from the gate; it crosses the road in a culvert, so the line breaks there on the plan. Every
   bund's pit drains by its own pipe to the perimeter drain, and the drain runs through an oil
   separator (sized for the largest unit's oil, 20 minutes' retention, 10 mg/L oil at its outlet)
   before the soakaway.
   Cable pits. A trench that ends or meets another gets a pit, a precast chamber a little wider
   than the trench with a heavy cover, where cables are pulled in; a duct crossing under a road
   has a draw pit at each end.                                                                      */
function siteWorks(S, d, g, o) {
  const { f, W, D } = o, R = { drain: null, pits: [] };
  // o.fence: the fence as an outline when the site is not a rectangle; C the middle of the yard
  const FP = o.fence;
  const only3d = p => { if (p) p.only3d = true; return p; }, noPlan = p => { if (p) p.noPlan = true; return p; }, plan = p => { if (p) p.planOnly = true; return p; };
  // Rough ground footprints (circles) of everything the items drew, to keep new things clear
  const busy = [], own = new Set(d.items.filter(isSecurity).map(i => i.id));
  for (const q of S.prims) {
    if (q.only3d || q.L === 'site' || own.has(q.o) || q.m === 'cond' || q.m === 'steelw' || q.m === 'cable') continue;
    if (q.k === 'box' && q.c[2] - q.s[2] / 2 < 3) busy.push([q.c[0], q.c[1], Math.hypot(q.s[0], q.s[1]) / 2]);
    else if ((q.k === 'cyl' || q.k === 'ins') && q.p[2] < 3) busy.push([q.p[0], q.p[1], Math.max(q.r, q.r2 || 0)]);
  }
  // ...in a grid of 5 m cells, so a spot asks only the circles near it
  const CELL = 5, cells = new Map(), ck = (i, j) => i * 65536 + j;
  for (const b of busy) for (let i = Math.floor((b[0] - b[2]) / CELL); i <= Math.floor((b[0] + b[2]) / CELL); i++) for (let j = Math.floor((b[1] - b[2]) / CELL); j <= Math.floor((b[1] + b[2]) / CELL); j++) {
    const k = ck(i, j); let c = cells.get(k); if (!c) cells.set(k, c = []); c.push(b);
  }
  const clear = (x, y, m) => {
    for (let i = Math.floor((x - m) / CELL); i <= Math.floor((x + m) / CELL); i++) for (let j = Math.floor((y - m) / CELL); j <= Math.floor((y + m) / CELL); j++) {
      const c = cells.get(ck(i, j));
      if (c) for (const b of c) if (Math.hypot(b[0] - x, b[1] - y) < b[2] + m) return false;
    }
    return true;
  };
  const { rects, inRect } = groundWays(d, S), road = paving(d, S);
  // Perimeter drain: dashes 1.2 m inside the fence, broken at the gate, the roads and the plant
  const di = f + 1.2, DR = FP ? offset(FP, -1.2).pg : null;
  const ring = FP ? (DR ? DR.concat([DR[0]]) : null) : [[di, di], [W - di, di], [W - di, D - di], [di, D - di], [di, di]];
  const gt = o.gate ? o.gate.p : null, gwid = o.gate ? o.gate.W : 0;
  const open = (x, y) => (gt && Math.hypot(gt[0] - x, gt[1] - y) < gwid / 2 + 3.5) || rects.some(r => r.it.type === 'road' && inRect(r, x, y, 0.3)) || !clear(x, y, 0.6);
  const pit0 = drainOf(d, S);
  if (pit0) {
    const { far, sx, sy, sgn, sw, sh } = pit0;
    for (let i = 0; i < ring.length - 1; i++) {
      const a = ring[i], b = ring[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]), tx = (b[0] - a[0]) / L, ty = (b[1] - a[1]) / L;
      for (let t = 0; t < L; t += 6.5) {
        const t1 = Math.min(L, t + 5), mx = a[0] + tx * (t + t1) / 2, my = a[1] + ty * (t + t1) / 2;
        if (open(mx, my) || Math.hypot(mx - far[0], my - far[1]) < 1.5) continue;
        plan(g.tube([[a[0] + tx * t, a[1] + ty * t, 0.006], [a[0] + tx * t1, a[1] + ty * t1, 0.006]], 0.012, 'sym'));
      }
      for (let t = 20; t < L - 10; t += 40) {            // a catch pit
        const x = a[0] + tx * t, y = a[1] + ty * t;
        if (open(x, y) || road([[x - 0.5, y - 0.5], [x + 0.5, y - 0.5], [x + 0.5, y + 0.5], [x - 0.5, y + 0.5]])) continue;
        pit(g, x, y, 0.7, 0, 'round', only3d, plan, noPlan); R.pits.push([x, y, 'catch']);
      }
    }
    // Soakaway: a crate or gravel-filled pit, hatched, with its inspection cover and the drain arrowed in
    plan(g.tube([[sx - sw / 2, sy - sh / 2, 0.006], [sx + sw / 2, sy - sh / 2, 0.006], [sx + sw / 2, sy + sh / 2, 0.006], [sx - sw / 2, sy + sh / 2, 0.006], [sx - sw / 2, sy - sh / 2, 0.006]], 0.014, 'sym'));
    for (let k = -3; k <= 3; k++) plan(g.tube([[sx + k * 0.55, sy - sh / 2, 0.006], [sx + k * 0.55, sy + sh / 2, 0.006]], 0.008, 'sym'));
    only3d(g.box(sx, sy, -0.04, sw, sh, 0.045, 'stone'));
    pit(g, sx, sy, 0.7, 0, 'round', only3d, plan, noPlan);
    // The oil separator on the drain just before the soakaway: a precast chamber with two covers
    const oy = sy + sgn * (sh / 2 + 2.2), ow = 3.0, oh = 1.6, osx = sx;
    g.box(osx, oy, -1.8, ow, oh, 1.85, 'conc');
    for (const k of [-1, 1]) g.box(osx + k * ow / 4, oy, 0.05, 0.6, 0.6, 0.012, 'galv');
    plan(g.tube([[osx, oy, 0.006], [osx, sy + sgn * sh / 2, 0.006]], 0.012, 'sym'));
    R.drain = { ring, soakaway: [sx, sy, sw, sh], separator: [osx, oy, ow, oh] };
    S.labels.push({ o: 'site', text: 'SA1', sub: 'Soakaway', at: [sx, sy, 0], kind: 'item' });
    S.labels.push({ o: 'site', text: 'OS1', sub: 'Oil separator', at: [osx, oy, 0], kind: 'item' });
    // Each bund's pit, piped to the nearest side of the perimeter drain
    for (const it of d.items) {
      const Ri = S.items[it.id];
      if (!Ri || !Ri.out || !Ri.out.bund || !isOily(it.type)) continue;
      const B = Ri.out.bund, at = B.at || [0, 0], p = Ri.toWorld([at[0] - (B.bx + 0.25 + 0.7), at[1] - B.by + 0.5, 0]);
      const opts = FP ? [edgeNear(p, DR).q] : [[di, p[1]], [W - di, p[1]], [p[0], di], [p[0], D - di]].filter(q => q[0] >= di - 0.01 && q[0] <= W - di + 0.01 && q[1] >= di - 0.01 && q[1] <= D - di + 0.01);
      const q = opts.sort((u, v) => Math.hypot(u[0] - p[0], u[1] - p[1]) - Math.hypot(v[0] - p[0], v[1] - p[1]))[0];
      if (!q) continue;
      const L = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.max(1, Math.floor(L / 2));
      for (let k = 0; k < n; k++) {
        const t0 = k / n, t1 = (k + 0.6) / n;
        plan(g.tube([[p[0] + (q[0] - p[0]) * t0, p[1] + (q[1] - p[1]) * t0, 0.006], [p[0] + (q[0] - p[0]) * t1, p[1] + (q[1] - p[1]) * t1, 0.006]], 0.01, 'sym'));
      }
    }
  }
  // Pits at the ends and joints of trenches and ducts
  const ends = [];
  for (const r of rects) {
    if (r.it.type === 'road') continue;
    const N = S.net[r.it.id], buried = N.ducts || N.blocked || [];
    const gone = N.ends && r.it.type === 'trench' && 2 * r.hl - N.ends[0].trim - N.ends[1].trim < 0.05 ? N.ends.findIndex(E => E.kind === 'dead') : -1;   // a spur that is ducts (ground.js)
    const add = (t, draw) => (gone === +(t > 0) ? 0 : ends.push({ r, draw, t, x: r.x + t * r.c, y: r.y + t * r.s, w: r.hw * 2 }));
    for (const t of [-r.hl, r.hl]) {
      if (!buried.some(([a, b]) => a <= t && t <= b)) add(N.ends?.[+(t > 0)].kind === 'dead' ? t - Math.sign(t) * N.ends[+(t > 0)].trim : t, r.it.type === 'duct');
    }
    if (N.ducts) for (const [a, b] of buried) {
      if (a > -r.hl) add(a, true);
      if (b < r.hl) add(b, true);
    }
  }
  // A trench's pit, drawn back along it until it is clear of the plinths beside it (at a joint, along
  // either trench); null where the trench's end is under one
  const plinths = S.prims.filter(q => q.k === 'box' && (q.m === 'conc' || q.m === 'kerb') && !q.only2d && (q.L === 'item' || q.L === 'bld' || q.L === 'eq') && q.c[2] - q.s[2] / 2 < 0.05 && q.c[2] + q.s[2] / 2 > 0.03);
  for (const R of Object.values(S.items)) if (R.item.type === 'bld') plinths.push({ c: [R.item.x, R.item.y], s: [R.P.L + 2, R.P.W + 2], yaw: R.yaw });   // (a building's with its apron)
  for (const r of rects) if (r.it.type === 'road') plinths.push({ c: [r.x, r.y], s: [2 * r.hl, 2 * r.hw], yaw: r.yaw, road: true });
  const clearPit = (e, sz, joint) => {
    const w = e.t > 0 ? -1 : 1, { c, s } = e.r, ways = [[w * c, w * s], ...(joint ? [[-s, c], [s, -c], [-w * c, -w * s]] : [])], near = plinths.filter(q => Math.hypot(q.c[0] - e.x, q.c[1] - e.y) < Math.hypot(q.s[0], q.s[1]) / 2 + 2 * sz);
    const over = (q, x, y, h) => {
      const dx = q.c[0] - x, dy = q.c[1] - y, a = q.yaw || 0, r = e.r.yaw - a, sum = Math.abs(Math.cos(r)) + Math.abs(Math.sin(r)), of = t => [dx * Math.cos(t) + dy * Math.sin(t), -dx * Math.sin(t) + dy * Math.cos(t)];
      const [u, v] = of(a), [U, V] = of(e.r.yaw), hx = Math.abs(Math.cos(r)) * q.s[0] / 2 + Math.abs(Math.sin(r)) * q.s[1] / 2, hy = Math.abs(Math.sin(r)) * q.s[0] / 2 + Math.abs(Math.cos(r)) * q.s[1] / 2;
      return Math.abs(u) < q.s[0] / 2 + h * sum && Math.abs(v) < q.s[1] / 2 + h * sum && Math.abs(U) < hx + h && Math.abs(V) < hy + h;
    };
    if (near.some(q => !q.road && over(q, e.x, e.y, 0))) return null;
    // (a smaller one where a plinth and a road leave no more room)
    for (const z of [sz, 0.8 * sz]) for (let m = 0; m <= sz; m += 0.05) for (const v of ways) { const x = e.x + m * v[0], y = e.y + m * v[1]; if (!near.some(q => over(q, x, y, z / 2))) return { x, y, sz: z }; }
    return null;
  };
  // Prefer the draw pit if a junction or an old explicit duct ends beside it.
  ends.sort((a, b) => Number(b.draw) - Number(a.draw) || b.w - a.w);
  const done = [];
  for (const e of ends) {
    if (done.some(q => Math.hypot(q[0] - e.x, q[1] - e.y) < 1.4)) continue;
    const duct = e.draw;
    const joint = rects.some(q => q.it.type === 'trench' && q !== e.r && inRect(q, e.x, e.y, 0.01));
    const sz = pitSize(e.w), n0 = g.p.length, at = clearPit(e, sz, joint) || (duct ? e : null);
    // (a trench that runs in under a plinth has its pit there)
    if (!at) continue;
    pit(g, at.x, at.y, at.sz || sz, e.r.yaw, 'sq', only3d, plan, noPlan);
    // A duct crossing drawn with this pit's cover off (duct-crossing.js): covered on the drawings only
    if (S.items[e.r.it.id].out.open?.[+(e.t > 0)] && e.r.it.type === 'duct') for (const q of g.p.slice(n0)) q.only2d = true;
    done.push([e.x, e.y]); R.pits.push([e.x, e.y, duct ? 'draw' : joint ? 'joint' : 'end']);
  }
  return R;
}
// A pit cover flush with the ground: a precast frame and a heavy lid (square, or round for a catch pit)
function pit(g, x, y, sz, yaw, shape, only3d, plan, noPlan) {
  if (shape === 'round') { g.cyl(x, y, 0, sz / 2, 0.04, 'conc'); g.cyl(x, y, 0.04, sz * 0.32, 0.01, 'galv'); return; }
  g.box(x, y, 0, sz, sz, 0.06, 'conc', yaw); g.box(x, y, 0.06, sz * 0.78, sz * 0.78, 0.012, 'galv', yaw);
}
