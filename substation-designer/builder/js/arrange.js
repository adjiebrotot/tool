/* Arrange: the plan laid out from the single line diagram.

   The diagram is drawn first (sldedit.js); what it adds or changes is marked in design.arr (np:
   changed, nw: new). Arrange then lays the plan out from it with the Quick Builder's own rules
   (generator.js): a bay's equipment spaced by its working clearances from the busbar out, plant
   standing at the end of its bay turned to it, transformers far enough apart for their bunds and
   fire walls where the oil asks for them, a lower voltage yard beyond its transformers with its
   incomers under them, and the land round it all. What the diagram does not draw (the control
   building, roads, trenches, kiosks, masts, lights, cameras) goes in only where the reader picked it
   (works; ui/works.js asks), laid out by the builder's rules too.

   A site drawn on the diagram from nothing (arr.fresh) is laid out whole that way. A plan that
   exists (a template, a Quick Builder design, a plan laid out before) moves as little as it can:
   only what the diagram changed is placed, and the rest moves only where a clearance asks for it
   (a bay put in moves the bays after it along, plant at the end of a bay that grew moves out, a
   road in the way of new plant moves off it). Everything here is a starting point: what the
   reader moves on the plan afterwards stays where they put it. */

import { DEFS, resolveParams } from './library.js';
import { figs, isEnd, feedsOf, PLANT, beside, besideOf, colGrid, ground as yardGround, bayDeg, gridOf, clone, isDiam, diamBay } from './model.js';
import { carryWires } from './conductors.js';
import { safety, oilClearance } from './classes.js';
import { AIR, isIndoor, lineup } from './indoor.js';
import { WT } from './parts/power.js';
import { layout, layoutItem } from './layout.js';
import { itemFoot, groundOf, overlapArea, trenchNet, gapBetween } from './rules.js';
import { trenchTo } from './cableway.js';
import { gap, dsHalf, busClear, lenOf, extent, QB_DEFAULTS, placeKiosks, siteWorks, sizeSwitchgear, layoutPlant, plantBounds,
  yardFigures, lvFigures, sectionRun, houseStation, squareRot, squareSpot, circuitPlans, lvPlan } from './generator.js';
import { stringFall } from './parts/line-gantry.js';
import { standard } from './spacing.js';
import { isTx, isLow, twoEnded, outlineOf, cabled, resistorsOf, isOily, oilIn, oilGround } from './windings.js';
import * as E from './edit.js';
import { heldIds, holdFast } from './pins.js';
import * as NET from './net.js';
import { isEmpty, isSecurity, lineHeld, lay, mirror, placeWatch, clearWatch, PERIMETER, WATCH } from './perimeter.js';
import { sigOf } from './sldedit.js';
import { bearingVec } from './lines.js';
import { liftRings, setRings } from './noisewalls.js';

const R2 = v => Math.round(v * 100) / 100;
const D2R = Math.PI / 180;
const CIVIL = new Set(['road', 'trench', 'duct', 'bld', 'mast']);

/* ---- What the diagram left for the plan --------------------------------------------------- */
// A site drawn on the diagram from nothing, and nothing of it placed on the plan by hand yet
export function isFresh(d) {
  const a = d.arr;
  if (!a || !a.fresh || isEmpty(d)) return false;
  const np = new Set(a.np || []);
  return d.yards.every(y => np.has(y.id)) && d.items.every(i => np.has(i.id) || isSecurity(i));
}

/* ---- What the diagram does not draw --------------------------------------------------------
   The site works the reader picks from (works: { key: true }), none of them put in unasked. Laid
   out whole, a site is offered them all, but where its land or fence line is the reader's own; in
   a plan that exists, only kiosks for its new bays and trenches to what is new, where the site has
   kiosks and trenches. */
const ownWorks = d => d.items.some(i => CIVIL.has(i.type) || i.type === 'kiosk') || !!d.site.land || !!d.site.fenceLine || lineHeld(d);
// The transformers an indoor substation's higher voltage board feeds, with their panels
const hallTx = (d, hb) => hb.bays.filter(b => b.feeds && b.feeds.w === 'hv').sort((a, b) => a.col - b.col)
  .map(b => ({ it: d.items.find(i => i.id === b.feeds.item && isTx(i.type)), bay: b })).filter(t => t.it);
// What Arrange can add to a design as it stands: { keys, hall: an indoor substation, bays: for its new bays }
export function offered(d) {
  if (isEmpty(d)) return { keys: [] };
  if (!isFresh(d) || heldIds(d).size) {
    const nw = new Set((d.arr && d.arr.nw) || []), kiosks = kioskless(d, nw).size > 0;
    return { keys: [...(kiosks ? ['kiosks'] : []), ...(trenched(d) && (kiosks || wired(d, nw).length) ? ['trenches'] : [])], bays: true };
  }
  if (ownWorks(d)) return { keys: [] };
  if (d.yards.some(y => !isIndoor(y))) return { keys: ['building', 'masts', 'roads', 'trenches', 'kiosks', 'lights', 'cameras'] };
  const hb = d.yards.slice().sort((a, b) => b.kv - a.kv)[0];
  return hb && hallTx(d, hb).length ? { keys: ['building', 'roads', 'trenches', 'lights', 'cameras'], hall: true } : { keys: [] };
}
// A site whose control building has trenches to run on from
const trenched = d => d.items.some(i => i.type === 'trench' || i.type === 'duct') && d.items.some(i => i.type === 'bld');
// What is new and takes control or power cables: a transformer, a condenser, a kiosk, an indoor switchboard's building
const wired = (d, nw) => [...d.items.filter(i => nw.has(i.id) && (isTx(i.type) || i.type === 'syncon' || i.type === 'kiosk')), ...d.yards.filter(y => nw.has(y.id) && isIndoor(y))].map(v => v.id);
// The new bays with a breaker and no kiosk, on a site that has kiosks
function kioskless(d, nw) {
  const only = new Set();
  if (!d.items.some(i => i.type === 'kiosk')) return only;
  for (const y of d.yards) if (!isIndoor(y)) for (const b of y.bays) if (nw.has(b.id) && b.eq.some(e => e.type === 'cb' || e.type === 'cbdt' || e.type === 'hyb') && !d.items.some(i => i.type === 'kiosk' && (i.bays || []).includes(b.id))) only.add(b.id);
  return only;
}

/* ---- The yard's own frame: u along the busbars, s across them ------------------------------ */
function frame(y) { const G = yardGround(y); return { w: G.at, us: G.us, legOf: G.legOf, mid: G.gr.mid }; }
const lastX = bay => bay.eq.reduce((m, e) => Math.max(m, e.x), 0);
const facing = (y, bay, back) => (((bayDeg(y, bay) + (back ? 0 : 180)) % 360) + 360) % 360;

// Which bays feed each item, and which of them it stands at the end of (its HV side's, else the one)
export function feedMap(d) {
  const m = new Map();
  for (const y of d.yards) for (const bay of y.bays) for (const f of feedsOf(bay)) {
    if (!m.has(f.item)) m.set(f.item, []);
    m.get(f.item).push({ y, bay, w: f.w });
  }
  return m;
}
export function ownerOf(feeds, it) {
  const fs = feeds.get(it.id) || [];
  return fs.find(f => f.w === 'hv' && !isIndoor(f.y)) || fs.find(f => !isIndoor(f.y)) || null;
}

/* How much room plant takes standing at the end of a bay: half its width across the bay (hu),
   and from its centre to its near side (near). A transformer by its bund and walls, as the
   builder spaces them; other plant by its own outline. */
const inRow = t => isTx(t) || twoEnded(t);   // (what the builder's row of transformers is made of)
function plantGeom(d, y, bay, it) {
  if (inRow(it.type)) {
    const iy = (it.yard && d.yards.find(v => v.id === it.yard)) || y;
    const P = resolveParams(DEFS[it.type], it.P || {}, figs(iy)), G = outlineOf(it.type, P);
    return { hu: G.by + 0.25, near: G.bx + 0.25, P, G, oil: P.oil };
  }
  const probe = Object.assign({}, it, { x: 0, y: 0, rot: facing(y, bay) });
  let hu = 1.5, near = 1.5, oil = 0;
  try {
    const R = layoutItem(d, probe).items[it.id];
    if (R) {
      const O = bayDeg(y, bay) * D2R, ox = Math.cos(O), oy = Math.sin(O), ux = oy * bay.side, uy = -ox * bay.side;
      const pts = itemFoot(R);
      hu = Math.max(0.5, ...pts.concat(groundOf(R)).map(p => Math.abs(p[0] * ux + p[1] * uy)));
      near = Math.max(0.5, ...pts.map(p => -(p[0] * ox + p[1] * oy)));
      oil = (isOily(it.type) && oilIn(R)) || 0;
    }
  } catch (e) { /* a plain allowance */ }
  return { hu, near, oil };
}
// Plant at the end of its bay: centred on the column, its near side 2.5 m past the last piece
function standAtEnd(d, y, bay, it, w) {
  // (at the end of a bay standing in line at a busbar's end: on along the busbar)
  if (isEnd(bay) || (bay.feedA && bay.feedA.item === it.id)) { E.placeAtEnd(d, y, bay, it); if (!it.yard) it.yard = y.id; return plantGeom(d, y, bay, it); }
  E.arresterOut(bay, it, d);
  const g = plantGeom(d, y, bay, it), F = frame(y);
  const sx = lastX(bay) + 2.5 + E.endRoom(bay, it, d) + g.near, p = F.w(F.mid(bay.col), bay.side * sx, F.legOf(bay.col));
  it.x = R2(p[0]); it.y = R2(p[1]);
  it.rot = facing(y, bay, isLow(w) && inRow(it.type));
  if (!it.yard) it.yard = y.id;
  return g;
}
// Is it standing at the end of its bay (on its column, out past its equipment)?
function atEnd(d, y, bay, it) {
  if (isEnd(bay)) return false;   // (placed afresh: E.placeAtEnd)
  const F = frame(y), G = colGrid(y), [u, s] = F.us(it.x, it.y);
  const sx = s * bay.side, last = lastX(bay);
  return Math.abs(u - G.mid(bay.col)) <= G.w(bay.col) / 2 && sx > last && sx < last + 40;
}

/* ---- A bay's equipment, spaced the builder's way --------------------------------------------
   Its bus disconnectors on the diagonal under their busbars, the first piece past them clear of
   their poles and of the busbar's steel, each next one a working clearance on (gap). exact: laid
   out afresh; else only pushed out where a piece stands too close to the one before it. */
function respace(y, bay, exact) {
  if (isEnd(bay)) return E.spaceEnd(y, bay, exact);
  if (isIndoor(y) || diamBay(y, bay) || bay.inline || bay.kind === 'coupler' || !bay.eq.length) return false;
  const c = figs(y), side = bay.side, busAt = e => { const u = y.buses.find(b => b.id === e.bus); return u ? side * u.s : 0; };
  let moved = false;
  const set = (e, x) => { x = R2(x); if (Math.abs(e.x - x) > 0.005) { e.x = x; moved = true; } };
  const ties = bay.eq.filter(e => e.bus && !e.link);
  // (a hybrid module tied to a busbar has its bushing under it, and what follows a gap on)
  const mod = ties.some(e => e.type === 'hyb') ? standard(y, bay) : null;
  if (exact) {
    for (const e of ties) set(e, mod ? mod.get(e) : busAt(e) + dsHalf(c, e.P));
    for (const e of bay.eq) if (e.bus && e.link) set(e, busAt(e) + (c.busType === 'stacked' && e.type === 'ds' ? dsHalf(c, e.P) : 0));
  }
  const main = bay.eq.filter(e => !e.bus && !e.link).sort((a, b) => a.x - b.x);
  if (!main.length) return moved;
  const head = ties.slice().sort((a, b) => a.x - b.x).pop();
  const front = Math.max(0, ...ties.map(busAt));
  // (laid out afresh, the run is summed unrounded as the builder sums it, so a bay drawn on the
  // diagram stands exactly as the builder's own bays: their gantries share their footings)
  let at = mod ? mod.get(main[0]) : front + busClear(c, lenOf(c, main[0].type, main[0].P), head ? head.P : {});
  for (let i = 0; i < main.length; i++) {
    const e = main[i];
    if (i) at = (exact ? at : main[i - 1].x) + gap(c, main[i - 1], e);
    if (exact || e.x < at - 0.01) set(e, at);
  }
  return moved;
}

/* ---- Yards sized the builder's way ----------------------------------------------------------
   A site drawn from nothing takes the figures the builder sizes its own yards to (generator.js
   yardFigures: a double busbar's phase spacing and bay width, room for a line trap, a tubular
   busbar's size; lvFigures: a lower voltage yard's bays a whole fraction of the bay above), each
   one the reader has not set. What the diagram drew to the figures it had before (the second
   busbar's spacing, a coupler's and a bus section's equipment) follows them, unless the reader
   changed it since. */
// The equipment the diagram gives a coupler or a bus section, as it would now
function drawnEq(d, y, bay) {
  if (isIndoor(y)) return null;
  if (bay.inline) {
    const SR = sectionRun(figs(y), safety(y), y.dsType || 'cb', y.busType, E.yardBreaker(y), true);
    return { span: SR.span, eq: SR.list.map(e => ({ type: e.type, x: e.x, desig: e.desig, P: e.P || {} })) };
  }
  if (bay.kind === 'coupler' && y.buses.length >= 2 && (y.scheme === 'dbb' || y.scheme === 'mtb')) {
    const seq = d.seq, eq = E.bayEquipment(d, y, 'coupler', bay.side);
    d.seq = seq;   // (a probe: no ids spent)
    return { eq };
  }
  return null;
}
// (the same pieces: laid out afresh, a coupler or a section stands as the builder stands its own,
// as every other bay does)
const asDrawn = (bay, D) => D && bay.eq.length === D.eq.length && D.eq.every(g => bay.eq.some(e => e.type === g.type && e.desig === g.desig));
// A yard has lines, or one across a phase-shifting transformer from it: the two keep one bay width, their bays in line
export const hasLines = (d, y) => { const its = new Set(y.bays.map(b => b.feeds && b.feeds.item).filter(Boolean)); for (const it of d.items) if (!twoEnded(it.type)) its.delete(it.id); return d.yards.some(v => (v === y || Math.abs(v.kv - y.kv) < 0.01 && v.bays.some(b => b.feeds && its.has(b.feeds.item))) && v.bays.some(b => b.kind === 'line')); };
function sizeYards(d, feeds, outdoor, only = null) {
  const hv = outdoor[0];
  const hvTx = hv ? new Set(d.items.filter(it => isTx(it.type) && (ownerOf(feeds, it) || {}).y === hv).map(it => it.id)) : new Set();
  for (const y of outdoor) {
    if (only && !only.has(y.id)) continue;
    if (!y.fig) y.fig = {};
    // What follows the figures, as the diagram drew it
    const s2 = E.secondBus(y, 'cb'), s2d = E.secondBus(y, 'cbdt'), drawn = y.bays.filter(b => asDrawn(b, drawnEq(d, y, b)));
    const probe = Object.assign({}, y, { fig: {} });
    const beyond = y !== hv && y.bays.some(b => b.feeds && isLow(b.feeds.w) && hvTx.has(b.feeds.item));
    if (beyond) lvFigures(probe, figs(hv).W);
    else {
      const txs = d.items.filter(it => isTx(it.type) && (ownerOf(feeds, it) || {}).y === y).map(it => it.id);
      const lvY = outdoor.find(v => v !== y && v.kv < y.kv && v.bays.some(b => b.feeds && isLow(b.feeds.w) && txs.includes(b.feeds.item)));
      yardFigures(probe, { scheme: y.scheme, lines: hasLines(d, y) ? 1 : 0, txs: txs.length, lvMode: lvY ? 'outdoor' : 'none', lv: lvY ? lvY.kv : 0 });
    }
    for (const [k, v] of Object.entries(probe.fig)) if (y.fig[k] == null) y.fig[k] = v;
    // (the second busbar where the diagram put it, for either kind of breaker)
    if (s2 != null) { const s = E.secondBus(y); for (const u of y.buses.slice(1)) if (Math.abs(u.s - s2) < 0.01 || Math.abs(u.s - s2d) < 0.01) u.s = s; }
    for (const bay of drawn) {
      const D = drawnEq(d, y, bay);
      for (const g of D.eq) {
        const e = bay.eq.find(v => v.type === g.type && v.desig === g.desig);
        if (!e) continue;
        e.x = g.x; e.P = Object.assign({}, g.P);
        if (g.rot) e.rot = g.rot; else delete e.rot;
      }
      const s0 = bay.span || 1;
      if (D.span && D.span !== s0) { E.shiftCols(d, y, bay.col + s0 - 0.5, D.span - s0); bay.span = D.span; }
    }
  }
}
/* The ground kept between neighbours: a way past, but the distance their oil asks for (IEC 61936-1) where
   neither is one a fire wall is built at the end of (fireWalls), or one is a building */
const between = (A, B) => {
  if ([A, B].some(q => inRow(q.it.type)) && ![A, B].some(q => HOUSED.has(q.it.type))) return 1.3;
  return Math.max(1.3, ...[A, B].map(q => oilClearance(q.g.oil || 0).other + 0.3));
};
const HOUSED = new Set(['syncon', 'statcom']);
/* ---- Plant along a yard's row ---------------------------------------------------------------
   Plant at the ends of neighbouring bays on one side keeps 1.3 m between bunds or outlines: where
   it would be closer, the bays from the later one on move along (they take their plant with
   them). Gives how many columns were put in. */
export function spreadRow(d, y, feeds, only) {
  if (isIndoor(y)) return 0;
  const W = figs(y).W;
  let added = 0;
  for (const side of [1, -1]) {
    const row = [];
    for (const bay of y.bays) {
      if (bay.inline || isEnd(bay) || bay.side !== side || !bay.feeds) continue;
      const it = d.items.find(i => i.id === bay.feeds.item);
      const own = it && ownerOf(feeds, it);
      if (own && own.bay === bay) row.push({ bay, it, g: plantGeom(d, y, bay, it) });
      // (the bay its load side comes back to stands clear of its bund)
      else if (own && own.y === y && twoEnded(it.type)) row.push({ bay, it, g: { hu: figs(y).p + 1.5 } });
    }
    row.sort((a, b) => a.bay.col - b.bay.col);
    for (let i = 1; i < row.length; i++) {
      const A = row[i - 1], B = row[i];
      if (only && !only(A) && !only(B)) continue;
      const G = colGrid(y), n = Math.ceil((A.g.hu + B.g.hu + between(A, B) - (G.mid(B.bay.col) - G.mid(A.bay.col))) / W - 1e-6);
      if (n > 0) { E.shiftCols(d, y, B.bay.col, n); added += n; }
    }
    for (const A of row) if (E.BROAD.has(A.it.type) && (!only || only(A))) added += besideBays(d, y, A);
  }
  return added;
}
// Plant with a fence of its own, often broader than its bay: clear of the equipment of the bays beside it too,
// where those run out past its near side
function besideBays(d, y, A) {
  const c = figs(y), end = b => b.eq.reduce((m, e) => Math.max(m, e.x + lenOf(c, e.type, e.P) / 2), 0), near = lastX(A.bay) + 2.5;
  let added = 0;
  for (const b of y.bays) {
    if (b === A.bay || b.inline || isEnd(b) || b.side !== A.bay.side || end(b) <= near) continue;
    const G = colGrid(y), n = Math.ceil((A.g.hu + G.w(b.col) / 2 + 0.1 - Math.abs(G.mid(b.col) - G.mid(A.bay.col))) / c.W - 1e-6);
    if (n > 0) { E.shiftCols(d, y, Math.max(b.col, A.bay.col), n); added += n; }
  }
  return added;
}
// Fire walls at the ends of transformers that face a neighbour closer than the oil separation
function fireWalls(d, y, feeds, only) {
  const F = frame(y), row = [];
  for (const it of d.items) {
    if (!inRow(it.type) && !(PLANT.includes(it.type) && isOily(it.type) && !HOUSED.has(it.type))) continue;
    const own = ownerOf(feeds, it);
    if (!own || own.y !== y || isEnd(own.bay)) continue;
    const g = plantGeom(d, y, own.bay, it);
    row.push({ it, side: own.bay.side, u: F.us(it.x, it.y)[0], foot: g.G ? g.G.foot : 2 * g.hu, G: oilClearance(g.oil).other });
  }
  let n = 0;
  for (const side of [1, -1]) {
    const list = row.filter(r => r.side === side).sort((a, b) => a.u - b.u);
    list.forEach((L, i) => {
      if (!inRow(L.it.type)) return;   // (a reactor's neighbour has the wall)
      const sides = [];
      for (const N of [list[i - 1], list[i + 1]]) {
        if (!N || only && !only(L.it) && (inRow(N.it.type) || !only(N.it))) continue;
        if (Math.abs(N.u - L.u) - (L.foot + N.foot) / 2 >= Math.max(L.G, N.G)) continue;
        const r = L.it.rot * D2R, ly = -(N.it.x - L.it.x) * Math.sin(r) + (N.it.y - L.it.y) * Math.cos(r);
        sides.push(ly > 0 ? 'r' : 'l');
      }
      if (!sides.length) return;
      const had = L.it.P && L.it.P.fw && L.it.P.fw !== 'none' ? L.it.P.fw : null;
      const want = new Set(sides.concat(had === 'both' ? ['l', 'r'] : had ? [had] : []));
      const fw = want.size === 2 ? 'both' : [...want][0];
      if (fw !== had) { L.it.P = Object.assign({}, L.it.P, { fw }); n++; }
    });
  }
  return n;
}

/* ---- The turn of a site laid out whole ------------------------------------------------------
   The builder's way: favour straight overhead exits, using the mean bearing
   to break ties. The whole site turns a quarter at a time (fitSite, with
   the site works). Until that turn the bays are laid out unturned, so a bearing is read as it
   will stand after it (entryVec). */
let preTurn = 0;
const entryVec = (d, deg) => bearingVec(d, (+deg || 0) + preTurn);
function circuitsOf(d, y, fixed = []) {
  const out = [], { ends } = busbarEnds(y);
  for (const b of y.bays) {
    if (b.inline) continue;
    for (const end of b.eq) {
      if ((end.type !== 'gantry' && end.type !== 'cse') || end.entry == null) continue;
      const c = { kind: end.type === 'gantry' ? 'line' : 'cable', bear: +end.entry + (+d.site.north || 0) + preTurn };
      if (isDiam(y)) {
        // Both heads may have bearings. A transformer at one head does
        // not prevent the line at the other from setting the site turn.
        if (end.x < 0 ? b.feedA : b.feeds) continue;
        if ((b.side < 0) !== (end.rot === 180)) c.bear -= 180;
        fixed.push(c);
      } else if (!b.feeds && !end.link) {
        if (isEnd(b)) { c.bear -= b.end * 90; fixed.push(c); }
        else {
          c.ends = ends.filter(e => e.section.includes(b)).map(e => e.e);
          out.push(c);
        }
      }
    }
  }
  return out;
}
function hvTurn(d, hv, outdoor) {
  const fixed = [], high = circuitsOf(d, hv, fixed);
  let sx = 0, sy = 0;
  for (const c of high.concat(fixed)) {
    sx += Math.sin(c.bear * D2R); sy += Math.cos(c.bear * D2R);
  }
  const mb = Math.hypot(sx, sy) < 1e-6 ? 0 : Math.atan2(sx, sy) / D2R;
  const preferred = (360 - Math.round(-mb / 90) * 90) % 360;
  const txs = new Set(hv.bays.filter(b => b.feeds?.w === 'hv').map(b => b.feeds.item));
  const lv = outdoor.find(y => y !== hv && y.bays.some(b => b.feeds && isLow(b.feeds.w) && txs.has(b.feeds.item)));
  const room = hv.bays.filter(b => !b.inline && !isEnd(b) && b.kind !== 'spare').length - hv.buses.length;
  // The diagram's reference face is +y. A diameter's transformers
  // stand on this side, as do those of a main and transfer busbar.
  const txOffset = isDiam(hv) || hv.scheme === 'mtb' ? 0 : 180;
  const [{ face }] = circuitPlans(high, lv ? circuitsOf(d, lv) : [], { scheme: hv.scheme, room, preferred, fixed, txOffset });
  return ((360 - face) / 90) % 4;
}

/* ---- Bays' sides --------------------------------------------------------------------------
   As the builder has them: plant on one side of the busbars and lines and cables on the other
   (all on one side with a transfer busbar); a lower voltage incomer toward its transformer. */
// (lineSide: the lines' and cables')
function sideFor(d, y, bay, feeds, txSide, lineSide = 1) {
  if (isDiam(y) || bay.inline || isEnd(bay) || isIndoor(y)) return bay.side;
  if (bay.feeds && bay.feeds.item) {
    const it = d.items.find(i => i.id === bay.feeds.item);
    if (!it) return bay.side;
    const own = ownerOf(feeds, it);
    if (own && (own.bay === bay || (own.y === y && twoEnded(it.type)))) return txSide;
    return null;   // (toward its plant, once that stands)
  }
  // A line or cable whose end says where it comes from (el.entry): the side of the busbars facing it
  const end = bay.eq.find(e => (e.type === 'gantry' || e.type === 'cse') && e.entry != null && !e.link);
  if (end) return y.scheme === 'mtb' ? 1 : sideFacing(d, y, end.entry);
  // (in a yard turned square to its transformers, feeders stand on both sides: the nearest one's)
  if (bay.kind !== 'spare' && squareYard(d, y, feeds)) {
    const near = y.bays.filter(b => b !== bay && !b.inline && !isEnd(b) && !b.feeds && b.kind !== 'spare').sort((a, b) => Math.abs(a.col - bay.col) - Math.abs(b.col - bay.col))[0];
    if (near) return near.side;
  }
  return bay.kind === 'spare' ? bay.side : lineSide;
}
// Of the two sides of a yard's busbars, the one whose bays face nearer a true bearing
function sideFacing(d, y, bearing) {
  const R = y.rot * D2R, sv = [-Math.sin(R), Math.cos(R)], v = entryVec(d, bearing);
  return sv[0] * v[0] + sv[1] * v[1] >= -1e-9 ? 1 : -1;
}
function setSide(y, bay, side) {
  if (side == null || side === bay.side) return false;
  bay.side = side;
  return true;
}
// Toward plant already standing: the side of the busbars it is on
function sideToward(y, it) { const s = frame(y).us(it.x, it.y)[1]; return s >= 0 ? 1 : -1; }

/* ---- Bays at a busbar's end -----------------------------------------------------------------
   The builder's way (generator.js buildBays, lvEnds): on a single busbar a line or cable whose line
   goes off square to the bays across the busbars (its end's el.entry, left or right of them) stands
   at that end of the busbar, in line with it, and leaves straight on: overhead lines first,
   then in diagram order. Others stay across the busbars, their lines turning at the first
   tower. Each busbar section keeps a bay across it. sq gives a bay's way (-1, 1, or 0 across). */
function busbarEnds(y) {
  const cols = y.bays.filter(b => !b.inline && !isEnd(b) && b.kind !== 'spare'), ends = [];
  if (!isIndoor(y) && (y.scheme === 'sbb' || y.scheme === 'sbbs') && y.buses.length) {
    for (const e of [-1, 1]) {
      if (y.bays.some(b => isEnd(b) && b.end === e)) continue;
      const u = y.buses.slice().sort((p, q) => e < 0 ? (p.from ?? -1e9) - (q.from ?? -1e9) : (q.to ?? 1e9) - (p.to ?? 1e9))[0];
      // Keep the circuit on its own section, with one working bay across it.
      const section = cols.filter(b => !b.eq.some(x => x.bus && x.bus !== u.id));
      if (section.length >= 2) ends.push({ e, u, section });
    }
  }
  return { cols, ends };
}
function standEnds(d, y, sq, keep = 1) {
  const { cols, ends: available } = busbarEnds(y);
  const overhead = b => endOf(b)?.type === 'gantry' ? 1 : 0;
  const ends = [];
  for (const { e, u, section } of available) {
    const eligible = section.filter(b => sq(b) === e);
    const b = eligible.sort((a, b) => overhead(b) - overhead(a) || e * (b.col - a.col))[0];
    if (b) ends.push({ b, e, u });
  }
  ends.sort((a, z) => overhead(z.b) - overhead(a.b));
  while (ends.length && cols.length - ends.length < Math.max(keep, y.buses.length)) ends.pop();
  for (const { b, e, u } of ends) {
    b.end = e; b.bus = u.id; b.side = 1;
    E.retie(y, b);
  }
  if (ends.length) closeUp(d, y);
  return ends.length;
}
// The way a bay's line goes from a yard turned as y (its end's el.entry): -1 to the start of the
// busbars, 1 to their end, 0 across them (out from its front, sg 1, or its back, sg -1)
function wayOf(d, y, b, sg) {
  const end = !b.feeds && !b.inline && !isEnd(b) && endOf(b);
  if (!end) return null;
  const R = y.rot * D2R, v = entryVec(d, end.entry), a = v[0] * Math.cos(R) + v[1] * Math.sin(R), s = -v[0] * Math.sin(R) + v[1] * Math.cos(R);
  return Math.abs(a) > Math.abs(s) ? { end: Math.sign(a), on: 0 } : { end: 0, on: Math.sign(s) * (sg || 1) };
}
// The columns a bay left empty between others, closed up (the bays past it move back one)
function closeUp(d, y) {
  const used = () => { const u = new Set(); for (const b of y.bays) if (!isEnd(b)) for (let i = 0; i < (b.inline ? b.span || 1 : 1); i++) u.add(b.col + i); return u; };
  let u = used();
  if (!u.size) return;
  const lo = Math.min(...u), hi = Math.max(...u);
  for (let c = hi - 1; c > lo; c--) if (!u.has(c)) { E.shiftCols(d, y, c + 1, -1); u = used(); }
}

/* ---- A lower voltage yard beyond the transformers it takes power from ----------------------
   The builder's way (generator.js buildLV): turned as the yard above, on the transformers' side,
   past them, the road and its incomers' own length; its incomers toward the transformers, its
   feeders away. Its bays keep their order on the diagram; columns go in between them where an
   incomer would otherwise stand short of its transformer. */
// (where along the row a winding comes out: a three-winding unit's MV and LV each to one side of its middle)
function outAt(d, hv, t, w) {
  if (t.it.type !== 'tx3') return t.u;
  const R = layoutItem(d, t.it).items[t.it.id], T = R && (R.term[w + 'Cable'] || R.term[w]), F = frame(hv);
  return T && T.length ? T.reduce((a, p) => a + F.us(p[0], p[1])[0], 0) / T.length : t.u;
}
// Where the bays start whose gantries reach across to a phase-shifting transformer, for spans that fall no steeper than their strings
function spanEnd(d, hv, side, inc, tOf) {
  let far = 0, S = null;
  for (const b of inc) {
    const it = tOf(b).it, g = b.eq.reduce((m, e) => (!m || e.x > m.x ? e : m), null);
    if (!twoEnded(it.type) || !g || g.type !== 'gantry') continue;
    S = S || layoutPlant(d);
    const R = S.els[g.id], T = S.items[it.id] && S.items[it.id].term[b.feeds.w], Y = hv.rot * D2R;
    if (!R || !R.ends || !T) continue;
    const at = Math.max(...T.map(p => side * (-(p[0] - hv.x) * Math.sin(Y) + (p[1] - hv.y) * Math.cos(Y))));
    far = Math.max(far, at + Math.max(0, R.ends[0][2] - T[0][2]) / (stringFall(R.P.strL) - 0.05) + R.ends[0][0]);
  }
  return R2(far);
}
function placeLV(d, ly, hv, list, feeds, road) {
  const inc = ly.bays.filter(b => b.feeds && isLow(b.feeds.w) && list.some(t => t.it.id === b.feeds.item));
  if (!inc.length) return false;
  const side = list[0].bay.side, inSide = -side, c = figs(hv);
  ly.rot = hv.rot;
  // (a feeder whose line goes off square to the lines above stands at that end of the busbar)
  standEnds(d, ly, b => { const w = !inc.includes(b) && wayOf(d, ly, b); return w ? w.end : 0; });
  // (a bus section stands on the feeders' side, as the Quick Builder stands it)
  for (const b of ly.bays) if (!isEnd(b)) b.side = inc.includes(b) ? inSide : -inSide;
  for (const b of ly.bays) respace(ly, b, true);
  sizeSwitchgear(ly);
  const Wl = figs(ly).W, tOf = b => list.find(t => t.it.id === b.feeds.item), uOf = b => outAt(d, hv, tOf(b), b.feeds.w);
  // Incomers under their transformers, in the order of the diagram: a column put in where one falls short
  inc.sort((a, b) => a.col - b.col);
  const u0 = uOf(inc[0]) - colGrid(ly).mid(inc[0].col);
  for (const b of inc.slice(1)) {
    const n = Math.round((uOf(b) - u0 - colGrid(ly).mid(b.col)) / Wl);
    if (n > 0) E.shiftCols(d, ly, b.col, n);
  }
  // Past the transformers, the road and the incomers' length
  const tMax = Math.max(...list.map(t => t.sx)), bx = Math.max(...list.map(t => t.bx));
  let reach = tMax + bx + 1.5;
  const Y = hv.rot * D2R;
  for (const B of layoutPlant(d).bays) {
    if (B.yardId !== hv.id || B.bay.side !== side) continue;
    for (const p of B.strip) reach = Math.max(reach, side * (-(p[0] - hv.x) * Math.sin(Y) + (p[1] - hv.y) * Math.cos(Y)) + (c.kv >= 220 ? 3 : 1.5) + 0.5);
  }
  const inLen = Math.max(...inc.map(lastX)), cable = inc.some(b => cabled(tOf(b).P, b.feeds.w));
  // (and the trench to a switchboard their third winding feeds, along the road before the sealing ends)
  const third = cable && d.yards.some(q => isIndoor(q) && q.bays.some(b => b.feeds && isLow(b.feeds.w) && list.some(t => t.it.type === 'tx3' && t.it.id === b.feeds.item)));
  const sLV = Math.max(reach + (road ? 6.5 : 0) + inLen + (cable ? third ? 4.2 : 2.5 : 3.5), spanEnd(d, hv, side, inc, tOf));
  const p = frame(hv).w(u0, side * sLV);
  ly.x = R2(p[0]); ly.y = R2(p[1]);
  return true;
}

/* ---- A lower voltage yard turned square to the transformers' yard: an L or a T ----------------
   Where one of its feeders' lines goes off to the left or right of the lines above (a feeder's end
   says where its line goes, el.entry), it stands turned the builder's way (generator.js
   buildLVSquare): its busbar running away from the transformers' road, each feeder on the side of
   the busbar facing where its line goes (one going on along the busbar on the side the others
   face; one with no bearing where the reader put it), the incomers on the side with fewer feeders
   (in a T, each on its own transformer's side), their transformers cabled to them. Its bays keep
   their order on the diagram. */
const endOf = b => b.eq.find(e => (e.type === 'gantry' || e.type === 'cse') && e.entry != null && !e.link);
const squareTo = (ly, hv) => ((ly.rot - hv.rot) % 180 + 180) % 180 === 90;
function wantsSquare(d, ly, hv, side) {
  return lvPlan(circuitsOf(d, ly), (side > 0 ? 0 : 180) - hv.rot).turn;
}
function placeLVSquare(d, ly, hv, list, feeds, road) {
  const inc = ly.bays.filter(b => b.feeds && isLow(b.feeds.w) && list.some(t => t.it.id === b.feeds.item));
  if (!inc.length) return false;
  const side = list[0].bay.side;
  ly.rot = squareRot(hv, side);
  const R = ly.rot * D2R, sL = [-Math.sin(R), Math.cos(R)], Y = hv.rot * D2R, uH = [Math.cos(Y), Math.sin(Y)];
  const fdr = ly.bays.filter(b => !b.inline && !inc.includes(b)), along = [];
  let n1 = 0, n2 = 0;
  for (const b of fdr) {
    const end = endOf(b);
    if (!end) continue;
    const v = entryVec(d, end.entry), a = v[0] * sL[0] + v[1] * sL[1];
    if (Math.abs(a) > 0.5) { b.side = a > 0 ? 1 : -1; if (a > 0) n1++; else n2++; } else along.push(b);
  }
  // (one whose line goes on along the busbar away from the transformers: the last of them stands at
  // the busbar's far end, in line with it, its line leaving straight on; the others on the side
  // the others face, their lines leaving by the fence and turning along it, clear of the yard)
  const uL = [Math.cos(R), Math.sin(R)], away = b => { const v = entryVec(d, endOf(b).entry); return v[0] * uL[0] + v[1] * uL[1] > 0.5; };
  standEnds(d, ly, b => along.includes(b) && away(b) ? 1 : 0, 0);
  for (const b of along) if (!isEnd(b)) b.side = n1 > n2 ? 1 : -1;
  const nAt = sg => fdr.filter(b => !isEnd(b) && b.side === sg && b.kind !== 'spare').length;
  const inSide = nAt(1) > nAt(-1) ? -1 : 1, tee = nAt(1) > 0 && nAt(-1) > 0;
  const tOf = b => list.find(t => t.it.id === b.feeds.item), uT = list.reduce((a, t) => a + t.u, 0) / list.length, toS = uH[0] * sL[0] + uH[1] * sL[1];
  for (const b of inc) { const t = tOf(b); b.side = tee && Math.abs(t.u - uT) > 0.5 ? Math.sign((t.u - uT) * toS) : inSide; }
  // (the first incomer stands at the busbar's near end, in line with it, its cable straight in)
  const in1 = inc.slice().sort((a, b) => a.col - b.col)[0];
  if (!ly.bays.some(b => isEnd(b) && b.end < 0)) standEnds(d, ly, b => b === in1 ? -1 : 0, 0);
  // (a span from open bushings would cross the road at a slant: the incomers take cables)
  for (const b of inc) {
    const it = tOf(b).it, was = E.txCabled(d, it);
    if (!was[b.feeds.w]) { it.P = Object.assign({}, it.P, { [b.feeds.w + 'Term']: 'cable' }); E.retermTx(d, it, was); }
  }
  for (const b of ly.bays) respace(ly, b, true);
  sizeSwitchgear(ly);
  squareSpot(d, hv, ly, list, Math.max(...list.map(t => t.bx)), road);
  return true;
}
/* The second lower voltage yard of a row of three-winding transformers: the first took the ground
   beyond them, so it goes along the row to the nearest free ground, its incomers on cables. */
function standAside(d, ly, hv, list, feeds, road, place) {
  const inc = ly.bays.filter(b => b.feeds && isLow(b.feeds.w) && list.some(t => t.it.id === b.feeds.item && t.it.type === 'tx3'));
  if (!inc.length || !onOthers(d, ly)) return;
  let cut = false;
  for (const b of inc) {
    const t = list.find(q => q.it.id === b.feeds.item), was = E.txCabled(d, t.it), k = b.feeds.w + 'Term';
    if (was[b.feeds.w]) continue;
    t.it.P = Object.assign({}, t.it.P, { [k]: 'cable' }); t.P = Object.assign({}, t.P, { [k]: 'cable' }); cut = true;
    E.retermTx(d, t.it, was);
  }
  if (cut) place(d, ly, hv, list, feeds, road);
  const x = ly.x, y = ly.y, Y = hv.rot * D2R;
  for (let k = 2; k <= 400; k++) {
    const u = (k % 2 ? -1 : 1) * Math.floor(k / 2) * 1.5;
    ly.x = R2(x + u * Math.cos(Y)); ly.y = R2(y + u * Math.sin(Y));
    if (!onOthers(d, ly, 4)) return;
  }
  ly.x = x; ly.y = y;
}
// Is this lower voltage yard turned square to the yard its incomers' transformers stand by?
function squareYard(d, y, feeds) {
  const b = y.bays.find(v => v.feeds && isLow(v.feeds.w));
  const it = b && d.items.find(i => i.id === b.feeds.item), own = it && ownerOf(feeds, it);
  return !!(own && own.y !== y && squareTo(y, own.y));
}

/* ---- Free ground -------------------------------------------------------------------------- */
const rc = (x0, y0, x1, y1) => ({ x0: Math.min(x0, x1), y0: Math.min(y0, y1), x1: Math.max(x0, x1), y1: Math.max(y0, y1) });
const hits = (a, b, m = 0) => a.x0 < b.x1 + m && a.x1 > b.x0 - m && a.y0 < b.y1 + m && a.y1 > b.y0 - m;
const ofPts = pts => rc(Math.min(...pts.map(p => p[0])), Math.min(...pts.map(p => p[1])), Math.max(...pts.map(p => p[0])), Math.max(...pts.map(p => p[1])));
// What new plant keeps clear of: the bays' strips, the items' outlines, the switchboards' buildings
function ground(d, skip) {
  const S = layoutPlant(d), busy = [];
  for (const B of S.bays) busy.push([ofPts(B.strip), 2.5]);
  for (const [id, b] of plantBounds(S)) if (!skip.has(id) && isFinite(b.x0)) busy.push([b, 1.2]);
  for (const yi of S.yards) if (yi.house) busy.push([ofPts(yi.house), 1.5]);
  return busy;
}
// What an oil-filled one keeps clear of besides: the buildings and the other oil-filled plant, by
// the fire distance its oil asks for (IEC 61936-1). skip: what has no place yet
function clearOfOil(d, it, skip) {
  if (!isOily(it.type)) return [];
  const S = layoutPlant(d), R = S.items[it.id], oil = R ? oilIn(R) : 0, out = [], G = l => oilClearance(l).other;
  if (oil >= 1000) for (const yi of S.yards) if (yi.house) out.push([ofPts(yi.house), G(oil)]);
  for (const v of Object.values(S.items)) {
    if (v.item.id === it.id || skip.has(v.item.id)) continue;
    const most = isOily(v.item.type) && oilIn(v) >= 1000 ? Math.max(oil, oilIn(v)) : 0;
    if (most) out.push([ofPts(oilGround(v, itemFoot)), G(most)]);
    else if (v.item.type === 'bld' && oil >= 1000) out.push([ofPts(itemFoot(v)), G(oil)]);
  }
  return out;
}
// The nearest free spot to (ax, ay) for a footprint of half sizes hx, hy
function freeSpot(busy, ax, ay, hx, hy, more = []) {
  for (let r = 0; r <= 80; r += 0.5) for (let k = 0, n = Math.max(1, Math.round(r * 8)); k < n; k++) {
    const t = r ? 2 * Math.PI * k / n : 0, x = ax + r * Math.cos(t), y = ay + r * Math.sin(t), q = rc(x - hx, y - hy, x + hx, y + hy);
    if (!busy.some(([b, m]) => hits(q, b, m)) && !more.some(([b, m]) => hits(q, b, m))) { busy.push([q, 1.2]); return [R2(x), R2(y)]; }
  }
  return null;
}
function halfOf(d, it) {
  try {
    const R = layoutItem(d, Object.assign({}, it, { x: 0, y: 0 })).items[it.id];
    if (R) { const b = ofPts([...itemFoot(R), ...groundOf(R)]); return [Math.max(0.5, -b.x0, b.x1), Math.max(0.5, -b.y0, b.y1)]; }
  } catch (e) { /* a plain allowance */ }
  return [2, 2];
}
// ...with the ground of the sealing ends its cables come up at beside it, where a switchgear hall feeds it
function halfWithEnds(d, it, S) {
  const h = halfOf(d, it), E = ((S || layoutPlant(d)).ends || []).find(e => e.item === it.id);
  if (E) for (const p of E.room) { h[0] = Math.max(h[0], Math.abs(p[0] - it.x)); h[1] = Math.max(h[1], Math.abs(p[1] - it.y)); }
  return h;
}
// An earthing resistor beside its transformer: at one of its ends along the row, else nearby
function placeNer(d, busy, ner, tx, feeds) {
  tx = d.items.find(t => t.et === tx.id) || tx;
  const own = ownerOf(feeds, tx), [hx, hy] = halfOf(d, ner);
  let ax = tx.x, ay = tx.y, ex = 1, ey = 0;
  if (own) { const g = plantGeom(d, own.y, own.bay, tx), Y = (bayDeg(own.y, own.bay) - 90 * own.bay.side) * D2R; ex = Math.cos(Y); ey = Math.sin(Y); ax = tx.x + ex * (g.hu + hx + 1.2); ay = tx.y + ey * (g.hu + hx + 1.2); }
  else { ax = tx.x + 6; }
  const p = freeSpot(busy, ax, ay, hx, hy) || [ax, ay];
  ner.x = p[0]; ner.y = p[1];
}
// The same for one item added now: beside the transformer it belongs to, clear of what stands there
export function placeBeside(d, it, tx) {
  placeNer(d, ground(d, new Set([it.id])), it, tx, feedMap(d));
}
// Yards that do not hang off another, east of the works with a road's width between
function placeEast(d, y) {
  const b = extent(Object.assign({}, d, { yards: d.yards.filter(v => v !== y) }));
  y.rot = 0;
  y.x = R2(b.x1 + 24); y.y = R2((b.y0 + b.y1) / 2);
}
// Does a yard stand on another yard's bays or on plant?
function onOthers(d, y, m = 1) {
  const S = layoutPlant(d), mine = S.bays.filter(B => B.yardId === y.id).map(B => ofPts(B.strip));
  const yi = S.yards.find(v => v.id === y.id);
  if (yi && yi.house) mine.push(ofPts(yi.house));
  if (!mine.length) return false;
  const others = S.bays.filter(B => B.yardId !== y.id).map(B => ofPts(B.strip));
  for (const v of S.yards) if (v.id !== y.id && v.house) others.push(ofPts(v.house));
  const feedsMine = new Set(y.bays.filter(b => b.feeds).map(b => b.feeds.item));
  for (const [id, b] of plantBounds(S)) if (isFinite(b.x0) && !feedsMine.has(id) && S.items[id] && !['road', 'trench', 'duct'].includes(S.items[id].item.type)) others.push(b);
  return mine.some(a => others.some(b => hits(a, b, m)));
}

/* ---- Roads and trenches in the way ---------------------------------------------------------
   A piece that runs into a bay or plant Arrange placed or moved shifts sideways off it, as little
   as clears them all, its joints dragged along (net.js) so the network stays joined. A piece is
   taken as its straight band (the bends at its joints follow it). was { d, S }: the design before a
   change and its layout; a piece no deeper into a thing than it lay then is left where it is.
   hold: what must not move (pins.js). */
export function clearRoutes(d, ids, was = null, hold = new Set()) {
  const back = holdFast(d, hold);
  let moved = 0, last = null;
  const lay = was ? layIn(was) : null;
  for (let pass = 0; pass < 3; pass++) {
    const S = layoutPlant(d), bounds = plantBounds(S), targets = [], all = [];
    // (a trench runs through the bays, along their breakers: only a road keeps off a bay's strip)
    const strips = new Set(), kiosks = new Set(), own = new Map();
    for (const B of S.bays) { const r = ofPts(B.strip); strips.add(r); own.set(r, B.id); all.push(r); if (ids.has(B.id)) targets.push(r); }
    for (const [id, b] of bounds) {
      if (!isFinite(b.x0) || !S.items[id] || CIVIL.has(S.items[id].item.type)) continue;
      if (S.items[id].item.type === 'nwall') continue;   // (trenches pass under it, and the road ends at the side that lifts out)
      all.push(b); own.set(b, id);
      if (S.items[id].item.type === 'kiosk') kiosks.add(b);
      if (ids.has(id)) targets.push(b);
    }
    for (const yi of S.yards) if (yi.house) all.push(ofPts(yi.house));
    // (outward: away from the middle of the works, the way the ring runs round them)
    const wb = all.length ? all.reduce((a, b) => rc(Math.min(a.x0, b.x0), Math.min(a.y0, b.y0), Math.max(a.x1, b.x1), Math.max(a.y1, b.y1))) : rc(0, 0, 0, 0);
    const wc = [(wb.x0 + wb.x1) / 2, (wb.y0 + wb.y1) / 2];
    last = S;
    let any = false;
    for (const it of d.items.filter(i => (i.type === 'road' || i.type === 'trench') && !hold.has(i.id))) {
      const P = it.P || {}, L = +P.L || 0, hw = (+P.W || (it.type === 'road' ? 4.5 : 0.9)) / 2 + (it.type === 'road' ? 0.15 : 0);
      const m = it.type === 'road' ? 1.0 : 0.3, r = (it.rot || 0) * D2R, ax = Math.cos(r), ay = Math.sin(r), nx = -ay, ny = ax;
      const ca = it.x * ax + it.y * ay, cn = it.x * nx + it.y * ny;
      // How far along n the band at cn must go to clear the boxes it runs into, outward
      const sg = (cn - (wc[0] * nx + wc[1] * ny)) >= 0 ? 1 : -1;
      const need = (list, c) => {
        let k = 0;
        for (const T of list) {
          if (it.type === 'trench' && strips.has(T)) continue;
          if (it.type === 'trench' && kiosks.has(T) && NET.endsOf(it).some(p => p[0] > T.x0 - 0.3 && p[0] < T.x1 + 0.3 && p[1] > T.y0 - 0.3 && p[1] < T.y1 + 0.3)) continue;   // (it ends at the kiosk)
          const q = [[T.x0, T.y0], [T.x1, T.y0], [T.x1, T.y1], [T.x0, T.y1]];
          const pa = q.map(p => p[0] * ax + p[1] * ay);
          if (Math.max(...pa) < ca - L / 2 || Math.min(...pa) > ca + L / 2) continue;
          const pn = q.map(p => p[0] * nx + p[1] * ny), t0 = Math.min(...pn) - m, t1 = Math.max(...pn) + m;
          if (t1 <= c - hw || t0 >= c + hw) continue;
          if (c === cn && lay && lay(it.id, own.get(T)) > Math.min(t1 - (c - hw), (c + hw) - t0) - 0.05) continue;
          k = Math.max(k, sg > 0 ? t1 - (c - hw) : (c + hw) - t0);
        }
        return k;
      };
      let k = need(targets, cn);
      if (k < 0.01) continue;
      // and on past anything else it would then run into
      for (let i = 0; i < 8; i++) { const more = need(all, cn + sg * k); if (more < 0.01) break; k += more; }
      if (k > 60) continue;
      NET.moveRoute(d, it.id, R2(nx * sg * k), R2(ny * sg * k));
      moved++; any = true;
    }
    back(d);
    if (!any) return offBends(d, ids, was, hold, back, S) ? null : last;
  }
  offBends(d, ids, was, hold, back, last);
  return null;
}
// The valve pit its bund drains to, outside the bund's corner on the side the plant leaves by (parts/power.js)
function oilPit(R) {
  const B = R.out && R.out.bund;
  if (!B || !B.bx) return [];
  const [x, y] = B.at || [0, 0], xs = x - B.bx - WT - 0.7, ys = y - B.by + 0.5;
  return [[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(v => R.toWorld([xs + v[0] * 0.6, ys + v[1] * 0.6, 0]))];
}
/* The same for a bend: where its paving runs over what was placed or moved, the two roads that meet
   there go out together, as little as clears it. One that ran over it before (was) is left as it is. */
function offBends(d, ids, was, hold, back, S) {
  const feet = v => Object.values(v.items).filter(R => ids.has(R.item.id) && !CIVIL.has(R.item.type) && R.item.type !== 'nwall' && !WATCH.has(R.item.type)).flatMap(R => [groundOf(R), ...oilPit(R)].map(pg => [R.item.id, pg]));
  const roads = v => v.items.filter(i => i.type === 'road');
  const met = (v, list) => {
    if (!list.length || !roads(v).length) return [];
    const N = NET.analyse(v), out = [];
    for (const it of roads(v)) if (N[it.id] && N[it.id].fil) for (const t of NET.bendsOf(it, N[it.id])) for (const [id, pg] of list) if (overlapArea(pg, t) > 0.02) out.push({ id, K: t[0] });
    return out;
  };
  const held = new Set(was ? met(was.d, feet(was.S)).map(m => m.id) : []), list = feet(S).filter(([id]) => !held.has(id));
  // How much of the plant a road's straight run comes within 1 m of, moved by (dx, dy)
  const plant = Object.values(S.items).filter(R => !CIVIL.has(R.item.type) && R.item.type !== 'nwall' && !WATCH.has(R.item.type)).map(R => groundOf(R));
  const onto = (it, dx, dy) => {
    const P = NET.paramsOf(it), r = (it.rot || 0) * D2R, c = Math.cos(r), s = Math.sin(r), hl = +P.L / 2, hw = +P.W / 2 + 1.15;
    const pg = [[-hl, -hw], [hl, -hw], [hl, hw], [-hl, hw]].map(v => [it.x + dx + v[0] * c - v[1] * s, it.y + dy + v[0] * s + v[1] * c]);
    return plant.reduce((t, q) => t + overlapArea(pg, q), 0);
  };
  let moved = false;
  for (let i = 0; i < 30; i++) {
    const m = met(d, list)[0];
    if (!m) break;
    const two = roads(d).filter(it => !hold.has(it.id)).map(it => {
      const e = NET.endsOf(it), W = +NET.paramsOf(it).W || 5, k = e.findIndex(p => Math.hypot(p[0] - m.K[0], p[1] - m.K[1]) < W);
      return k < 0 ? null : { it, p: e[k], u: [(e[k][0] - e[1 - k][0]), (e[k][1] - e[1 - k][1])] };
    }).filter(Boolean);
    if (two.length !== 2) break;
    // (each of them out along the other's way; one that would run onto something there stays, and the other goes alone)
    const step = two.map((a, i) => { const u = two[1 - i].u, L = Math.hypot(...u) || 1; return { it: a.it, dx: R2(u[0] / L * 0.5), dy: R2(u[1] / L * 0.5) }; });
    const open = step.filter(v => onto(v.it, v.dx, v.dy) <= onto(v.it, 0, 0) + 0.02);
    for (const v of open.length ? open : step) NET.moveRoute(d, v.it.id, v.dx, v.dy);
    back(d);
    moved = true;
  }
  return moved;
}

// How deep a road or trench lay into a bay or a piece of plant in a design (0: clear of it)
function layIn({ d, S }) {
  const at = new Map(S.bays.map(B => [B.id, ofPts(B.strip)])), items = new Map(d.items.map(i => [i.id, i]));
  for (const [id, b] of plantBounds(S)) if (isFinite(b.x0) && !at.has(id)) at.set(id, b);
  return (id, owner) => {
    const it = items.get(id), T = at.get(owner);
    if (!it || !T) return 0;
    const P = it.P || {}, L = +P.L || 0, road = it.type === 'road', hw = (+P.W || (road ? 4.5 : 0.9)) / 2 + (road ? 0.15 : 0), m = road ? 1.0 : 0.3;
    const r = (it.rot || 0) * D2R, ax = Math.cos(r), ay = Math.sin(r), q = [[T.x0, T.y0], [T.x1, T.y0], [T.x1, T.y1], [T.x0, T.y1]].map(p => [p[0] - it.x, p[1] - it.y]);
    const pa = q.map(p => p[0] * ax + p[1] * ay), pn = q.map(p => -p[0] * ay + p[1] * ax);
    if (Math.max(...pa) < -L / 2 || Math.min(...pa) > L / 2) return 0;
    return Math.max(0, Math.min(Math.max(...pn) + m + hw, hw + m - Math.min(...pn)));
  };
}

/* ---- Arrange --------------------------------------------------------------------------------
   works: the site works to put in (offered), none unless said. Gives { text, warn } to tell the
   reader what it did. */
export function arrange(d, works = {}) {
  if (isEmpty(d)) return { text: 'There is nothing to lay out yet.' };
  // (what is pinned or stands there already keeps its place: the rest is arranged round it)
  const before = sigOf(d), hold = heldIds(d), fresh = isFresh(d) && !hold.size;
  const np = new Set((d.arr && d.arr.np) || []), nw = new Set((d.arr && d.arr.nw) || []);
  // (a bay the diagram put a piece into, took one out of or reordered is a bay it changed)
  for (const y of d.yards) for (const b of y.bays) if (b.eq.some(e => np.has(e.id))) np.add(b.id);
  const was = (d.wires || []).some(w => w.pts) ? clone(d) : null;
  const rings = liftRings(d, d, true);   // (noise walls: put back round their transformers)
  let rep;
  try { rep = fresh ? whole(d, works) : repair(d, np, nw, hold, works); }
  finally { delete d.arr; preTurn = 0; setRings(d, rings); }
  if (was) { const g0 = gridOf(was), g1 = gridOf(d); carryWires(d, was, layoutPlant(was), layoutPlant(d), [g0[0] - g1[0], g0[1] - g1[1]], true); }
  // What moved of what was on the plan before, and what was placed new
  const after = sigOf(d);
  // (counted by what stands on the plan: voltage levels, bays and plant, not each piece in a bay)
  const own = new Set([...d.yards.map(y => y.id), ...d.yards.flatMap(y => y.bays.map(b => b.id)), ...d.items.map(i => i.id)]);
  let moved = 0, placed = 0;
  for (const [id, s] of after) {
    const b = before.get(id);
    if (!b || !own.has(id)) continue;
    if (nw.has(id) || fresh) placed++; else if (b[1] !== s[1]) moved++;
  }
  rep.moved = moved; rep.placed = placed;
  if (!rep.text) rep.text = placed || moved
    ? 'Arranged the plan: ' + (placed ? placed + ' new part' + (placed === 1 ? '' : 's') + ' placed' : '') + (placed && moved ? ', ' : '') + (moved ? moved + ' moved to keep ' + (moved === 1 ? 'its' : 'their') + ' clearances' : '') + '.'
    : 'Arranged the plan: nothing had to move.';
  return rep;
}

/* A site drawn from nothing, laid out whole the builder's way. */
const WORDS = [['building', 'bld', 'a control building'], ['roads', 'road', 'roads'], ['trenches', 'trench', 'trenches'], ['kiosks', 'kiosk', 'kiosks'], ['masts', 'mast', 'lightning masts'], ['lights', 'light', 'lighting'], ['cameras', 'cctv', 'cameras']];
// Does a yard take the load side of a phase-shifting transformer? (it stands facing it, never square to it)
const acrossShift = (d, y) => y.bays.some(b => b.feeds && isLow(b.feeds.w) && d.items.some(i => i.id === b.feeds.item && twoEnded(i.type)));
function whole(d, works) {
  const feeds = feedMap(d);
  // (of two at one voltage, the one the phase-shifting transformers between them stand by first)
  const src = y => y.bays.filter(b => b.feeds && !isLow(b.feeds.w) && d.items.some(i => i.id === b.feeds.item && twoEnded(i.type))).length;
  // (gas-to-air bushings a panel feeds: outside the hall, once the hall and the works round it stand)
  const sets = d.items.filter(it => it.type === 'gab' && (feeds.get(it.id) || []).some(f => isIndoor(f.y)));
  d.items = d.items.filter(it => !sets.includes(it));
  const setsOut = () => { for (const it of sets.splice(0)) { const f = feeds.get(it.id).find(v => isIndoor(v.y)); d.items.push(it); E.placeAtEnd(d, f.y, f.bay, it); laid.add(it.id); } };
  const outdoor = d.yards.filter(y => !isIndoor(y)).sort((a, b) => b.kv - a.kv || src(b) - src(a));
  const boards = d.yards.filter(y => isIndoor(y)).sort((a, b) => b.kv - a.kv);
  const hv = outdoor[0] || null, laid = new Set();
  const o = Object.assign({}, QB_DEFAULTS, { txs: 0, lvMode: 'none', siteMode: 'auto', plainLines: true });
  for (const k of ['building', 'roads', 'trenches', 'kiosks', 'masts']) o[k] = !!works[k];
  let ctx = null, list = [];
  // (a site the reader gave its land or fence line, which Arrange leaves to them)
  const civil = ownWorks(d);
  sizeYards(d, feeds, outdoor);
  const plantRow = y => {
    const txSide = y.scheme === 'mtb' ? 1 : -1;
    for (const bay of y.bays) setSide(y, bay, sideFor(d, y, bay, feeds, txSide));
    for (const bay of y.bays) respace(y, bay, true);
    E.raiseSpans(y);
    if (!isIndoor(y)) sizeSwitchgear(y);
    spreadRow(d, y, feeds);
    const out = [];
    for (const it of d.items) {
      const own = PLANT.includes(it.type) && ownerOf(feeds, it);
      if (!own || own.y !== y) continue;
      const g = standAtEnd(d, y, own.bay, it, own.w);
      laid.add(it.id);
      if (inRow(it.type)) out.push({ it, u: colGrid(y).mid(own.bay.col), bay: own.bay, sx: lastX(own.bay) + 2.5 + E.endRoom(own.bay, it, d) + g.near, bx: g.near, by: g.hu, P: g.P, G: g.G, cable: cabled(g.P, 'lv') });
    }
    fireWalls(d, y, feeds);
    return out;
  };
  // (turned with the site works, which a site whose works the reader drew does not get)
  const turn = hv && !civil ? hvTurn(d, hv, outdoor) : 0;
  preTurn = 90 * turn;
  if (hv) {
    hv.rot = 0; hv.x = 0; hv.y = 0;
    // (a line or cable whose line comes from a side square to the others: at that end of a single busbar)
    standEnds(d, hv, b => { const w = wayOf(d, hv, b); return w ? w.end : 0; });
    list = plantRow(hv);
    const sf = safety(hv);
    ctx = { d, o, y: hv, c: figs(hv), sf, items: [], walls: [], earthing: null };
    if (list.length) ctx.tx = { list, bx: list[0].bx, by: list[0].by, P0: list[0].P, G: list[0].G, cable: list[0].cable };
    // The lower voltage yards: beyond their transformers, else east of the works
    for (const ly of outdoor.slice(1)) {
      const sq = list.length && !acrossShift(d, ly) && wantsSquare(d, ly, hv, list[0].bay.side);
      const place = sq ? placeLVSquare : placeLV;
      if (!place(d, ly, hv, list, feeds, o.roads)) { placeEast(d, ly); plantRow(ly); continue; }
      standAside(d, ly, hv, list, feeds, o.roads, place);
      // its own plant at the ends of its bays (a capacitor bank, a station service transformer)
      const lvPlant = d.items.filter(it => PLANT.includes(it.type) && !laid.has(it.id) && (ownerOf(feeds, it) || {}).y === ly);
      if (lvPlant.length) { spreadRow(d, ly, feeds); for (const it of lvPlant) { const own = ownerOf(feeds, it); standAtEnd(d, ly, own.bay, it, own.w); laid.add(it.id); } fireWalls(d, ly, feeds); }
    }
  }
  /* An indoor substation: no outdoor yard, the top switchboard feeding transformers. The builder's
     own (generator.js houseStation): the board in its hall with the control rooms at its west end
     and the switchroom the transformers feed at its east end, the transformers in a row behind. */
  let inHV = false;
  const hb = !hv && boards[0];
  const hbTx = hb ? hallTx(d, hb) : [];
  if (hbTx.length) {
    inHV = true;
    const lvy = boards.find(b => b !== hb && b.kv < hb.kv && b.bays.some(x => x.feeds && isLow(x.feeds.w) && hbTx.some(t => t.it.id === x.feeds.item))) || null;
    for (const t of hbTx) { t.it.rot = 270; if (!t.it.yard) t.it.yard = hb.id; laid.add(t.it.id); }
    if (lvy) { lvy.rot = 0; if (!lvy.fig) lvy.fig = {}; lvy.fig.joinL = 1; }
    if (!hb.fig) hb.fig = {};
    ctx = { d, o, y: hb, c: figs(hb), sf: safety(hb), items: [], walls: [], earthing: null, inHV: true };
    houseStation(ctx, lineup(d, hb), hbTx, lvy, false);
    for (const b of boards) if (b !== hb && b !== lvy) placeEast(d, b);
  }
  // Switchboards: the first beside the transformers, the way the builder places its own; others east
  const own = hv && boards.length && boards[0].kv < hv.kv ? boards[0] : null;
  // (a second one beside it, where a three-winding transformer feeds both)
  const own2 = own && boards.find(b => b !== own && b.kv < hv.kv && b.bays.some(x => x.feeds && isLow(x.feeds.w) && list.some(t => t.it.type === 'tx3' && t.it.id === x.feeds.item))) || null;
  if (!inHV) for (const b of boards) if (b !== own && b !== own2) { if (!hv && b === boards[0]) { b.rot = 0; b.x = 0; b.y = 0; } else placeEast(d, b); }
  // The kiosks, roads, buildings, trenches and masts picked, and the land
  const pass = (hv || inHV) && !civil;
  /* Plant no bay stands it at. With the site works laid out, the earthing resistors, the station
     service transformers and the standby generators go where the builder puts its own, by their
     transformers and behind the control building, once the roads are down (fitSite, ctx.keep);
     the rest, and all of it without the works, by the works. */
  const loose = d.items.filter(it => !laid.has(it.id) && !CIVIL.has(it.type) && it.type !== 'kiosk' && !isSecurity(it));
  const keep = { ner: new Map(), aux: [], dg: [] }, kept = [];
  if (pass) for (const it of loose) {
    const K = { it, hx: 0, hy: 0 };
    [K.hx, K.hy] = halfOf(d, it);
    const tx = it.type === 'ner' && d.items.find(t => isTx(t.type) && resistorsOf(t.type).some(n => t[n.k] === it.id));
    if (tx && !keep.ner.has(tx.id)) keep.ner.set(tx.id, K);
    else if (it.type === 'aux') keep.aux.push(K);
    else if (it.type === 'dg') keep.dg.push(K);
    // (an earthing transformer and its resistor: free ground by their transformer, off the roads)
    else if (!besideOf(d, it.id)) continue;
    kept.push(K);
  }
  const held = new Set(kept.map(K => K.it));
  const rest = loose.filter(it => !held.has(it) && it.type !== 'ner' && !besideOf(d, it.id));
  const busy = rest.length || loose.some(it => !held.has(it) && besideOf(d, it.id)) ? ground(d, new Set(loose.map(it => it.id))) : [];
  const b = rest.length && extent(Object.assign({}, d, { items: d.items.filter(it => !loose.includes(it)) }));
  const wait = new Set(loose.map(it => it.id));
  for (const it of rest) {
    const [hx, hy] = (AIR.has(it.type) || isTx(it.type)) && (feeds.get(it.id) || []).some(f => isIndoor(f.y)) ? halfWithEnds(d, it) : halfOf(d, it), p = freeSpot(busy, b.x1 + hx + 4, (b.y0 + b.y1) / 2, hx, hy, clearOfOil(d, it, wait));
    if (p) { it.x = p[0]; it.y = p[1]; }
    wait.delete(it.id);
  }
  const ners = () => { for (const tx of d.items) if (isTx(tx.type)) for (const o of beside(d, tx)) if (!held.has(o)) placeNer(d, busy, o, tx, feeds); };
  if (!pass) ners();
  let site = false, warn = false;
  if (pass) {
    const sheet = d.draw.sheet;
    // (the fence is laid round the works again once they stand, made as the one there is)
    const line = d.items.filter(it => PERIMETER.has(it.type)), like = line.find(it => it.type === 'fence');
    // (and lit and watched anew, but for a pole pinned where it is)
    const poles = d.items.filter(it => WATCH.has(it.type) && !it.pin), had = t => poles.some(it => it.type === t);
    d.items = d.items.filter(it => !held.has(it) && !PERIMETER.has(it.type) && !poles.includes(it));
    d.site.raw = true;
    ners();
    ctx.keep = keep;
    try {
      if (!inHV) placeKiosks(ctx);
      if (own) ctx.board = own;
      if (own2) ctx.board2 = own2;
      if (turn) ctx.face = 90 * turn;
      siteWorks(ctx);
      site = true;
    } catch (e) { console.error(e); warn = true; }
    d.draw.sheet = sheet;
    // (what the works left unplaced: free ground by the works or by its transformer)
    const left = kept.filter(K => !K.done);
    if (left.length) {
      for (const K of left) d.items.push(K.it);
      const gr = ground(d, new Set(left.map(K => K.it.id))), bb = extent(Object.assign({}, d, { items: d.items.filter(it => !left.some(K => K.it === it)) }));
      for (const K of left.sort((p, q) => (q.it.type === 'zig') - (p.it.type === 'zig'))) {
        const tx = besideOf(d, K.it.id);
        if (tx) { placeNer(d, gr, K.it, tx, feeds); continue; }
        const p = freeSpot(gr, bb.x1 + K.hx + 4, (bb.y0 + bb.y1) / 2, K.hx, K.hy);
        if (p) { K.it.x = p[0]; K.it.y = p[1]; }
      }
      if (site) { const S = layoutPlant(d); E.fitLand(d, S, extent(d, S), false); }
    }
    if (!line.length) delete d.site.raw;
    else {
      lay(d);
      if (like && like.P) for (const it of d.items) if (it.type === 'fence') it.P = Object.assign({}, it.P, like.P, { L: it.P.L });
    }
    setsOut();
    const lights = !!works.lights || had('light'), cameras = !!works.cameras || had('cctv');
    if (site && (lights || cameras)) try { placeWatch(d, layout(d, { drawingOnly: true }), { lights, cameras }); } catch (e) { console.error(e); }
    else if (!site) d.items.push(...poles);
  }
  if (!site) for (const b of [own, own2]) if (b) placeEast(d, b);
  setsOut();
  if (!site) { const S = layoutPlant(d); E.fitLand(d, S, extent(d, S), !civil); }
  mirror(d);
  const n = d.yards.length, k = laid.size, put = WORDS.filter(([w, type]) => works[w] && d.items.some(i => i.type === type)).map(w => w[2]);
  const adds = put.length > 1 ? put.slice(0, -1).join(', ') + ' and ' + put[put.length - 1] : put[0];
  return {
    text: 'Laid out ' + n + (n === 1 ? ' voltage level' : ' voltage levels') + (k ? ' and ' + k + ' plant item' + (k === 1 ? '' : 's') : '') + (site && put.length ? ', with ' + adds : '') + '.' + (warn ? ' The site works did not fit round it.' : ''),
    warn, whole: !civil,   // (whole: laid out with the works offered, so it can be asked again with others)
  };
}

/* A plan that exists: what the diagram changed is placed, the rest moves only where it must. */
function repair(d, np, nw, hold, works) {
  const back = holdFast(d, hold), edges = E.roadEdges(d);
  const feeds = feedMap(d), touched = new Set(), sig0 = sigOf(d);
  const mark = id => touched.add(id);
  // New bays toward the plant they connect to; a lower voltage yard drawn new goes beyond its transformers
  for (const y of d.yards) {
    if (isIndoor(y)) continue;
    // (a lower voltage yard takes its power on one side and has all else on the other, off the road between)
    const inc = y.scheme !== 'mtb' && y.bays.find(b => b.feeds && isLow(b.feeds.w) && !isEnd(b) && !nw.has(b.id) && d.items.some(i => i.id === b.feeds.item && isTx(i.type) && i.yard !== y.id));
    const txSide = inc ? -inc.side : y.scheme === 'mtb' ? 1 : y.bays.some(b => b.kind === 'tx' && !nw.has(b.id) && !b.inline) ? y.bays.find(b => b.kind === 'tx' && !nw.has(b.id) && !b.inline).side : -1;
    for (const bay of y.bays) {
      if (!nw.has(bay.id)) continue;
      let side = sideFor(d, y, bay, feeds, txSide, inc ? -inc.side : 1);
      if (side == null) { const it = d.items.find(i => i.id === bay.feeds.item); side = it && !nw.has(it.id) ? sideToward(y, it) : bay.side; }
      setSide(y, bay, side);
    }
  }
  for (const y of d.yards) for (const bay of y.bays) if (np.has(bay.id)) { if (respace(y, bay, nw.has(bay.id))) mark(bay.id); }
  // (a new bay's switchgear sized as the builder sizes its own)
  for (const y of d.yards) if (!isIndoor(y)) sizeSwitchgear(y, b => nw.has(b.id));
  // A lower voltage yard drawn new: beyond the transformers its incomers take power from
  for (const ly of d.yards) {
    if (!nw.has(ly.id) || isIndoor(ly)) continue;
    // (across a phase-shifting transformer: beyond it, from the yard its source side is on)
    const shift = ly.bays.map(b => b.feeds && isLow(b.feeds.w) && d.items.find(i => i.id === b.feeds.item && twoEnded(i.type))).filter(Boolean).map(i => (ownerOf(feeds, i) || {}).y).find(y => y && y !== ly);
    const hvY = shift || d.yards.filter(y => y !== ly && !isIndoor(y) && y.kv > ly.kv).sort((a, b) => b.kv - a.kv)[0];
    // (sized as a site drawn from nothing sizes it: its bays a whole fraction of the bay above)
    if (hvY) sizeYards(d, feeds, [hvY, ly], new Set([ly.id]));
    const list = [];
    if (hvY) for (const it of d.items) {
      const own = inRow(it.type) && ownerOf(feeds, it);
      if (!own || own.y !== hvY || !ly.bays.some(b => b.feeds && b.feeds.item === it.id && isLow(b.feeds.w))) continue;
      const g = plantGeom(d, hvY, own.bay, it), s = frame(hvY).us(it.x, it.y);
      list.push({ it, u: s[0], bay: own.bay, sx: s[1] * own.bay.side, bx: g.near, P: g.P, cable: cabled(g.P, 'lv') });
    }
    // (else where it was put when it was drawn, unless that is on something)
    list.sort((a, b) => a.u - b.u);
    const place = list.length && !shift && wantsSquare(d, ly, hvY, list[0].bay.side) ? placeLVSquare : placeLV;
    const road = d.items.some(i => i.type === 'road');
    if (list.length && place(d, ly, hvY, list, feeds, road)) standAside(d, ly, hvY, list, feeds, road, place);
    else if (onOthers(d, ly)) placeEast(d, ly);
    mark(ly.id);
  }
  // A switchboard drawn new: where it was put, unless that is on something
  for (const b of d.yards) {
    if (!nw.has(b.id) || !isIndoor(b)) continue;
    if (onOthers(d, b)) { placeEast(d, b); mark(b.id); }
  }
  // Plant at the ends of the bays the diagram changed: placed there if it is not, else moved out
  // as far as a bay that grew asks
  const placedNow = new Set();
  for (const it of d.items) {
    if (!PLANT.includes(it.type)) continue;
    const own = ownerOf(feeds, it);
    if (!own || !(np.has(it.id) || np.has(own.bay.id))) continue;
    const y = own.y;
    if (!atEnd(d, y, own.bay, it) || nw.has(it.id)) { standAtEnd(d, y, own.bay, it, own.w); placedNow.add(it.id); mark(it.id); continue; }
    const g = plantGeom(d, y, own.bay, it), F = frame(y), [u, s] = F.us(it.x, it.y);
    const need = lastX(own.bay) + 2.5 + E.endRoom(own.bay, it, d) + g.near;
    if (s * own.bay.side < need - 0.01) { const p = F.w(u, own.bay.side * need); it.x = R2(p[0]); it.y = R2(p[1]); mark(it.id); }
  }
  // Neighbouring plant clear of each other, fire walls where the oil asks
  const involved = A => touched.has(A.it.id) || touched.has(A.bay.id) || np.has(A.it.id) || np.has(A.bay.id);
  for (const y of d.yards) if (spreadRow(d, y, feeds, involved)) mark(y.id);
  for (const y of d.yards) fireWalls(d, y, feeds, it => touched.has(it.id) || np.has(it.id));
  // New plant no bay stands it at, new earthing resistors: free ground by the works or their transformer
  let gr = null;
  const busyNow = () => gr || (gr = ground(d, new Set([...nw].filter(id => !placedNow.has(id)))));
  for (const it of d.items) {
    if (!nw.has(it.id) || placedNow.has(it.id) || it.type === 'kiosk' || CIVIL.has(it.type)) continue;
    if (it.type === 'ner' || besideOf(d, it.id)) {
      const tx = besideOf(d, it.id);
      if (tx) { placeNer(d, busyNow(), it, tx, feeds); mark(it.id); }
      continue;
    }
    const own = ownerOf(feeds, it);
    if (own) continue;
    const ib = (feeds.get(it.id) || []).find(f => isIndoor(f.y));
    if (ib && it.type === 'gab') { E.placeAtEnd(d, ib.y, ib.bay, it); mark(it.id); continue; }   // (outside the wall its panel faces)
    const S = ib ? layoutPlant(d) : null, house = S && (S.yards.find(v => v.id === ib.y.id) || {}).house;
    const ref = house ? ofPts(house) : extent(d), [hx, hy] = S ? halfWithEnds(d, it, S) : halfOf(d, it);
    const p = freeSpot(busyNow(), ref.x1 + hx + 4, (ref.y0 + ref.y1) / 2, hx, hy, clearOfOil(d, it, new Set([...nw].filter(id => !placedNow.has(id)))));
    if (p) { it.x = p[0]; it.y = p[1]; placedNow.add(it.id); mark(it.id); }
  }
  // Kiosks for the new bays, where picked
  const only = works.kiosks ? kioskless(d, nw) : new Set();
  const had = new Set(d.items.map(i => i.id));
  if (only.size) try { placeKiosks({ d, o: { kiosks: true }, only }); } catch (e) { console.error(e); }
  const kiosksNew = d.items.filter(i => i.type === 'kiosk' && !had.has(i.id)).map(i => i.id);
  // (and off the ones they came down on, a bay moved aside with its plant too)
  if (d.items.some(i => i.type === 'kiosk')) {
    const fresh = new Set(d.yards.flatMap(y => y.bays.filter(b => nw.has(b.id) || np.has(b.id) || touched.has(y.id)).map(b => b.id)));
    if (fresh.size) for (const id of E.clearKiosks(d, fresh, new Set(hold || []))) mark(id);
  }
  // Roads and trenches off what was placed or moved
  const ids = new Set(), sig1 = sigOf(d);
  for (const [id, s] of sig1) { const b = sig0.get(id); if ((!b || b[1] !== s[1] || nw.has(id)) && (d.items.some(i => i.id === id) || d.yards.some(y => y.bays.some(v => v.id === id)))) ids.add(id); }
  for (const y of d.yards) if (touched.has(y.id) || nw.has(y.id)) for (const b of y.bays) ids.add(b.id);
  // (and what the diagram itself moved: a bay put in between shifts its neighbours on the plan)
  for (const y of d.yards) for (const b of y.bays) if (np.has(b.id)) ids.add(b.id);
  for (const it of d.items) if (np.has(it.id)) ids.add(it.id);
  back(d);
  const S = (ids.size && clearRoutes(d, ids, null, hold)) || layoutPlant(d);
  // (and the lights and cameras off all of it, once more where the land went out and took its fence along)
  if (ids.size) clearWatch(d, S);
  // (a road pushed out toward the edge of the land goes no further: only one that ran out over it does)
  if (E.fitLand(d, S, extent(d, S), false, edges) && ids.size) clearWatch(d, layoutPlant(d));
  // Trenches to what is new, where picked: the shortest way from the ones that reach the control building
  if (works.trenches && trenched(d)) try {
    const L = layout(d), cut = new Set(trenchNet(L).cut.map(R => R.item.id)), at = L.yards.filter(y => y.house && !trenchNet(L).polys.some(p => gapBetween(y.house, p) < 0.5)).map(y => y.id);
    const to = wired(d, new Set([...nw, ...kiosksNew])).filter(id => cut.has(id) || at.includes(id));
    if (to.length) trenchTo(d, L, to, layout);
  } catch (e) { console.error(e); }
  return {};
}
