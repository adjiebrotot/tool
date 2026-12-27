/* Editing on the single line diagram, the way a diagramming tool works: a part dropped where it
   goes in the circuit, a wire drawn from a free end to what it connects to, a bay or a piece of
   equipment dragged to its new place in the order. The diagram is drawn from the design
   (sld.js), so each edit here changes the design, and the plan follows it provisionally: a new
   bay takes the column its place on the diagram says (the bays after it move along one, with
   what they feed), new plant stands at the end of its bay or clear of the works. Arrange
   (arrange.js) then lays the plan out properly.

   H is what the diagram says about where things are on it (sld.js hitOf): its bands (one per
   voltage level, with their busbar rows and bays), the stations along each bay, the free ends of
   bays and the free windings of plant. Points are in the diagram's own units. */

import { DEFS, BAY_KINDS, resolveParams } from './library.js';
import { findAny, figs, isEnd, allBays, feedsOf, PLANT, isDiam, diamBay } from './model.js';
import { CLASSES } from './classes.js';
import { AIR, isIndoor } from './indoor.js';
import { eqFits } from './rules.js';
import * as E from './edit.js';
import { extent } from './generator.js';
import { turnable } from './sld.js';
import { addEarthing, addResistor, earthed } from './fixes.js';
import { isTx, isLow, twoEnded, freeSide, sideName, windsOf, valuesOf, earthedBy } from './windings.js';
import { pointOf, addWire, kindFor, alongBus, mates, crowd, circuitsAt, sameKv, kvWords } from './conductors.js';
import { trenchWith } from './cableway.js';
import { isEmpty, isSecurity } from './perimeter.js';
import { takesBushings, NO_BUSHINGS } from './gasduct.js';
import { lineup } from './indoor.js';

export { PLANT };
const PLANT_BAY = { tx: 'Transformer', tx3: 'Transformer', reactor: 'Reactor', capbank: 'Capacitor bank', hfilter: 'Harmonic filter', aux: 'Station service', pst: 'PST bay', syncon: 'Condenser' };
PLANT_BAY.statcom = 'STATCOM';
// (neither side of a phase-shifting transformer is a lower voltage's: its bays run as those of any plant)
const runs = (type, w) => (twoEnded(type) ? 'hv' : w);
const nm = t => (DEFS[t] && (DEFS[t].short || DEFS[t].name)) || t;
const lower = s => s && !/^[A-Z]{2}/.test(s) ? s.charAt(0).toLowerCase() + s.slice(1) : s;   // (STATCOM stays as it is)

/* ---- Where on the diagram --------------------------------------------------------------- */
// The band (voltage level) a point is on, or the nearest
function bandAt(H, m) {
  let best = null, bd = Infinity;
  for (const b of (H && H.bands) || []) {
    const dy = m[1] < b.top ? b.top - m[1] : m[1] > b.bottom ? m[1] - b.bottom : 0;
    if (dy < bd) { bd = dy; best = b; }
  }
  return best;
}
const bandOf = (H, yardId) => ((H && H.bands) || []).find(b => b.yard === yardId) || null;
const isTop = (H, band) => !!(H && H.bands && H.bands[0] === band);
// Which way a new bay runs from its busbar on the diagram (sld.js planBand)
function dirFor(y, kind, w, top) {
  if (isLow(w)) return -1;
  if (w || kind === 'tx' || kind === 'coupler') return 1;
  return top ? -1 : 1;
}
/* The side of a band's busbars a point is on: -1 above the first row, 1 below the last, 0 on a
   busbar or between two rows (where a bay takes the way its kind goes) */
function sideAt(band, m) {
  if (!band || !band.rows || !band.rows.length) return 0;
  const top = band.rows[0].y, bot = band.rows[band.rows.length - 1].y;
  return m[1] < top - 1.5 ? -1 : m[1] > bot + 1.5 ? 1 : 0;
}
// The way a bay of kind (feeding w of an item of fedType) goes from a drop at m: the side of the
// busbar it is dropped on where it may go either way (sld.js turnable), else the way its kind goes
function dirAt(y, band, m, kind, w, fedType, top) {
  const nat = dirFor(y, kind, w, top), want = sideAt(band, m);
  const bay = { kind, feeds: w ? { item: '', w } : null };
  return want && want !== nat && turnable(y, bay, fedType) ? want : nat;
}
/* A point past an end of a single busbar and in line with it, no further out than REACH, where a
   bay can stand on from that end (edit.js standBay; outdoors, not a breaker-and-a-half, the busbar
   with bays across it already): { end: -1 its start or 1 its end, taken: a bay stands there
   already }, else null */
const REACH = 40;
function endAt(y, band, m) {
  if (!y || !band || !band.segs || !band.segs.length || isIndoor(y) || isDiam(y) || !y.buses.length || !E.singleBus(y)) return null;
  if (!y.bays.some(b => !b.inline && !isEnd(b))) return null;
  const row = band.segs.filter(q => q.row === 0);
  if (!row.length || Math.abs(m[1] - row[0].y) > 6) return null;
  const x0 = Math.min(...row.map(q => q.x0)), x1 = Math.max(...row.map(q => q.x1));
  const end = m[0] < x0 - 2 ? -1 : m[0] > x1 + 2 ? 1 : 0;
  // (near it: further out, a drop is a column of its own past the last, as it always was)
  if (!end || (end < 0 ? x0 - m[0] : m[0] - x1) > REACH) return null;
  // (the busbar standBay puts it on: the section that starts first, or ends last)
  const u = y.buses.slice().sort((a, b) => end < 0 ? (a.from ?? -1e9) - (b.from ?? -1e9) : (b.to ?? 1e9) - (a.to ?? 1e9))[0];
  const at = y.bays.find(b => isEnd(b) && b.end === end && (b.bus === u.id || !y.buses.some(v => v.id === b.bus)));
  return { end, taken: at || null };
}
const endWord = end => 'in line at the ' + (end < 0 ? 'start' : 'end') + ' of its busbar';
function usedCols(y) {
  const used = new Set();
  for (const b of y.bays) if (!isEnd(b)) for (let i = 0; i < (b.inline ? b.span || 1 : 1); i++) used.add(b.col + i);
  return used;
}
/* The column a bay dropped at x on the band takes: the free column between its neighbours on the
   diagram if there is one, else the right neighbour's (which moves along, addBay insert). */
export function insertCol(y, band, x, dir) {
  const used = usedCols(y);
  const maxCol = Math.max(-1, ...[...used]);
  if (!band) return maxCol + 1;
  const span = id => { const b = y.bays.find(v => v.id === id); return b && b.inline ? b.span || 1 : 1; };
  const grp = band.bays.filter(b => Number.isInteger(b.col) && (b.kind === 'inline' || b.kind === 'diam' || b.dir === dir)).sort((a, b) => a.x - b.x);   // (not a bay at a busbar's end: it has no column)
  const right = grp.find(b => b.x > x), left = grp.filter(b => b.x <= x).pop();
  if (!right) return maxCol + 1;
  const lo = left ? left.col + span(left.id) : Math.max(0, right.col - 1);
  for (let c = Math.max(0, lo); c < right.col; c++) if (!used.has(c)) return c;
  return right.col;
}
/* Where a bus section dropped at x cuts the busbar: between the bays left of it on the diagram and
   those right of it, on the busbar section x falls on. The bays above the busbar and those below
   are drawn each in their own order, so the columns may not run left to right across both; where
   they do not, the bays right of x take the last columns of that section (order, in the order of
   their columns, for reorderBays), the section cutting the busbar before the first of them.
   Gives { col, order }, or { warn }. */
export const ONE_BUS = 'A switchboard up to 40.5 kV has one busbar. A gas-insulated hall above that takes two.';
export const NO_CUT = 'A bus section cuts a single or a double busbar. This one\u2019s breakers stand between its busbars.';
function sectionCut(y, band, x, bus) {
  const used = usedCols(y), last = Math.max(-1, ...[...used]);
  if (!band) return { col: last + 1 };
  const span = id => { const b = y.bays.find(v => v.id === id); return b ? b.span || 1 : 1; };
  // (bus: of several busbars, the one cut: another's sections stand beside it)
  const sOf = id => (y.buses.find(u => u.id === id) || {}).s, own = b => !bus || Math.abs(sOf((y.bays.find(v => v.id === b.id) || {}).bus) - sOf(bus)) < 0.01;
  const cuts = band.bays.filter(b => b.kind === 'inline' && own(b));
  const lo = cuts.filter(b => b.x <= x).sort((a, b) => b.x - a.x)[0], hi = cuts.filter(b => b.x > x).sort((a, b) => a.x - b.x)[0];
  const plain = band.bays.filter(b => b.kind !== 'inline' && Number.isInteger(b.col) && (!lo || b.col >= lo.col + span(lo.id)) && (!hi || b.col < hi.col));
  const left = plain.filter(b => b.x <= x).sort((a, b) => a.col - b.col), right = plain.filter(b => b.x > x).sort((a, b) => a.col - b.col);
  if (!left.length) return { warn: lo ? 'There is a bus section there already.' : 'A bus section goes between two bays. Draw the bays of the first section first.' };
  if (!right.length) return hi ? { warn: 'There is a bus section there already.' } : { col: last + 1 };
  if (left[left.length - 1].col < right[0].col) return { col: right[0].col };
  const cols = plain.map(b => b.col).sort((a, b) => a - b);
  return { col: cols[left.length], order: left.concat(right).map(b => b.id) };
}
// A diameter's side with no circuit yet, under the pointer: its open end, or the diameter itself
// when only one side is open
function openEnd(H, m, f) {
  let best = null, bd = 9;
  for (const e of (H && H.ends) || []) {
    if (!e.open || e.mode !== 'free') continue;
    const dd = Math.hypot(e.x - m[0], e.y - m[1]);
    if (dd < bd) { bd = dd; best = e; }
  }
  if (best) return best;
  if (f && f.kind === 'bay') {
    const own = ((H && H.ends) || []).filter(e => e.bay === f.bay.id && e.open && e.mode === 'free');
    if (own.length === 1) return own[0];
  }
  return null;
}
// A bay's main run of stations, in order out from its busbar: { id, k } (k grows along the bay;
// h: the bay runs across the page, in line at its busbar's end)
function runOf(H, bayId) {
  const B = H && H.bands && H.bands.flatMap(b => b.bays).find(b => b.id === bayId);
  if (!B) return [];
  return Object.entries(H.st).filter(([, s]) => s.bay === bayId && !s.lead && (s.h ? Math.abs(s.y - B.y) < 0.01 : Math.abs(s.x - B.x) < 0.01))
    .map(([id, s]) => ({ id, k: (s.h ? s.x0 + s.x1 : s.y0 + s.y1) / 2 * s.dir, dir: s.dir, h: !!s.h })).sort((a, b) => a.k - b.k);
}
// How far along a bay's run a point is, in the run's k
const along = (run, m) => (run[0].h ? m[0] : m[1]) * run[0].dir;
// Where along a bay a point falls: after which station, or before the first
function slotIn(H, bayId, m) {
  const run = runOf(H, bayId);
  if (!run.length) return {};
  const k = along(run, m);
  let after = null;
  for (const q of run) if (q.k < k) after = q.id;
  return after ? { after } : { before: run[0].id };
}
// The free end of a bay within r of a point
export function endNear(H, m, r) {
  let best = null, bd = r;
  for (const e of (H && H.ends) || []) {
    if (e.mode !== 'free') continue;
    const dd = Math.hypot(e.x - m[0], e.y - m[1]);
    if (dd < bd) { bd = dd; best = e; }
  }
  return best;
}
export function termNear(H, m, r) {
  let best = null, bd = r;
  for (const t of (H && H.terms) || []) { const dd = Math.hypot(t.x - m[0], t.y - m[1]); if (dd < bd) { bd = dd; best = t; } }
  return best;
}

/* The connection points a conductor of a kind can be joined to on the diagram, each with where it
   is there (at): conductors.js points, so what is joined here is joined on the plan. (A sealing
   end's or a gantry's symbol stands for both its sides: the one the kind goes on.) */
export function joinPorts(H, S, kind) {
  return ((H && H.ports) || []).map(q => {
    const l = (q.t === 't' ? ['t', 'end'] : [q.t]).map(t => pointOf(S, { o: q.o, t })).filter(Boolean), p = kind ? l.find(v => v.takes.includes(kind)) : l[0];
    return p ? Object.assign({}, p, { at: [q.x, q.y] }) : null;
  }).filter(Boolean);
}
// The busbars as the diagram has them, each a bar a conductor can be joined to anywhere along
export const joinBars = H => (H && H.joins) || [];
/* The one within r of a place on the diagram, or the place on a busbar there: the nearest that will
   do (want, else any that takes the kind) before the nearest that will not. fits says which. */
export function joinNear(H, S, m, r, kind, want = null) {
  const ok = p => want ? want(p) : !kind || p.takes.includes(kind);
  let best = null, bs = Infinity;
  const see = (p, at, dd) => { if (dd >= r) return; const fits = ok(p), s = dd + (fits ? 0 : 1000); if (s < bs) { bs = s; best = Object.assign({}, p, { at, fits }); } };
  for (const l of kind ? [joinPorts(H, S, kind), joinPorts(H, S, null)] : [joinPorts(H, S, null)]) for (const p of l) see(p, p.at, Math.hypot(p.at[0] - m[0], p.at[1] - m[1]));
  if ((!best || !best.fits) && kind !== 'cable') for (const q of joinBars(H)) {
    const x = Math.min(Math.max(m[0], q.x0), q.x1), p = pointOf(S, { o: q.bus, t: 'u', u: Math.round(q.u(x) * 10) / 10 });
    if (p) see(p, [x, q.y], Math.hypot(m[0] - x, m[1] - q.y));
  }
  return best;
}
/* A conductor between two of them: what it would make, or { warn } where the two do not go together
   (connect.js mates). kind: the one asked for; with none, what the two points take. */
export function joinTarget(d, a, b, kind = null, S = null) {
  if (!a || !b || a.o === b.o && (a.t === b.t || a.t === 'u')) return { warn: '' };
  // (the diagram is not to scale: on the plan it meets a busbar where it comes to it square)
  const k = kind || kindFor(a, b, 'cond'), ref = (p, q) => ({ o: p.o, t: p.t, u: p.t === 'u' && q ? alongBus(p.bus, q.p).u : p.u }), ra = ref(a, b.t === 'u' ? null : b), rb = ref(b, a);
  const why = S && mates(d, S, k, pointOf(S, ra), pointOf(S, rb));
  if (why) return { warn: why + '.' };
  return { kind: 'join', a: ra, b: rb, wire: k, text: a.label + ' to ' + b.label };
}

/* ---- Voltages ----------------------------------------------------------------------------- */
// The next voltage level down from the lowest drawn (as the app's Add switchyard picks it)
// (the winding of a transformer that waits for a switchyard of its voltage, the highest one)
const openWinding = (d, most = 1e9) => {
  const fed = new Set(d.yards.flatMap(y => y.bays).filter(b => b.feeds).map(b => b.feeds.item + ':' + b.feeds.w));
  return Math.max(0, ...d.items.filter(i => isTx(i.type)).flatMap(i => windsOf(i.type).filter(w => !fed.has(i.id + ':' + w)).map(w => +valuesOf(d, i)[w] || 0)).filter(kv => kv <= most && !d.yards.some(y => Math.abs(y.kv - kv) <= 0.15 * y.kv)));
};
export function nextKv(d) {
  if (openWinding(d)) return openWinding(d);
  if (!d.yards.length) return 132;
  const lo = Math.min(...d.yards.map(y => y.kv));
  const down = CLASSES.filter(c => c.kv < lo).map(c => c.kv);
  return down.length ? (down.includes(33) && lo >= 110 ? 33 : down[down.length - 1]) : lo;
}
// A switchboard's voltage: the usual distribution voltage under the lowest level drawn
export function boardKv(d) {
  if (openWinding(d, 40.5)) return openWinding(d, 40.5);
  if (!d.yards.length) return 20;
  const lo = Math.min(...d.yards.map(y => y.kv));
  return lo >= 66 ? 20 : lo > 11 ? 11 : 6.6;
}
const levels = d => [...new Set(d.yards.map(y => y.kv))].sort((a, b) => b - a);
// A plant item's ratings when it is made for a bay of yard y: which winding the bay takes, and its voltages
function plantFor(d, y, type) {
  const kvs = levels(d), up = kvs.filter(k => k > y.kv + 0.01), down = kvs.filter(k => k < y.kv - 0.01);
  let r;
  if (type === 'tx') {
    if (up.length) r = { w: 'lv', P: { hv: up[up.length - 1], lv: y.kv } };
    else r = { w: 'hv', P: Object.assign({ hv: y.kv }, down.length ? { lv: down[0] } : {}) };
  } else if (type === 'tx3') {
    /* The two levels above a distribution yard, the one above a higher one, or below it the next two
       (a single one of 12 kV or less under a transmission yard is its LV's) */
    if (up.length > 1 && y.kv <= 40.5) r = { w: 'lv', P: { hv: up[up.length - 2], mv: up[up.length - 1], lv: y.kv } };
    else if (up.length) r = { w: 'mv', P: Object.assign({ hv: up[up.length - 1], mv: y.kv }, down.length ? { lv: down[0] } : {}) };
    else r = { w: 'hv', P: Object.assign({ hv: y.kv }, down.length === 1 && down[0] <= 12 && y.kv >= 66 ? { lv: down[0] } : down.length ? { mv: down[0] } : {}, down.length > 1 ? { lv: down[1] } : {}) };
  } else if (type === 'capbank') r = { w: 'hv', P: { kv: y.kv } };
  else r = { w: 'hv', P: { hv: y.kv } };
  // Like the plant of its kind beside it, of the same voltages: its rating, its connections and
  // the room its bushings were given (a fire wall is its own, Arrange gives it one where needed)
  const same = d.items.find(i => i.type === type && i.P && Object.keys(r.P).every(k => +i.P[k] === +r.P[k]));
  if (same) { const P = Object.assign({}, same.P, r.P); delete P.fw; delete P.fwTo; delete P.fwH; r.P = P; }
  if (type === 'statcom' && isIndoor(y)) r.P.hvTerm = 'cable';   // (a switchboard feeds it by cable)
  return r;
}
// Which winding of an item a bay of yard y connects to: the one nearer its voltage
function windingFor(d, it, y) {
  // (a phase-shifting transformer: its source side, then its load side)
  if (twoEnded(it.type)) return freeSide(d, it);
  if (!isTx(it.type)) return 'hv';
  const iy = (it.yard && d.yards.find(v => v.id === it.yard)) || y;
  const P = resolveParams(DEFS[it.type], it.P || {}, figs(iy)), off = w => Math.abs(+P[w] - y.kv);
  return windsOf(it.type).reduce((a, w) => (off(w) < off(a) ? w : a));
}
/* A winding with something on it already keeps the voltage it is at: why a switchyard of another
   voltage cannot be wired to it, or null. (One with nothing on it takes the yard's: rateFor.) */
function heldAt(d, it, w, y) {
  const on = (kv, by) => !kv || sameKv(+kv, y.kv) ? null : it.desig + (isTx(it.type) ? '\u2019s ' + sideName(it.type, w) : '') + ' is at ' + kvWords(+kv) + ' with ' + by + ' on it, and ' + y.name + ' at ' + kvWords(y.kv) + '.';
  for (const v of d.yards) for (const b of allBays(v)) if (feedsOf(b).some(f => f.item === it.id && (twoEnded(it.type) || (f.w || 'hv') === w))) { const no = on(v.kv, b.name); if (no) return no; }
  for (const q of d.wires || []) if ([q.a, q.b].some(e => e && e.o === it.id && (twoEnded(it.type) ? windsOf(it.type).includes(e.t) : e.t === w))) { const no = on(q.P && q.P.kv, q.desig || 'a conductor'); if (no) return no; }
  return null;
}
/* What a join is about to be put on top of (connect.js crowd), for the reader to be asked about: a
   winding another bay or a conductor is on, a bay's end that leads to other plant. t: a target of
   wireTarget's, or { bay, item, w } from the bay's panel. */
export function crowdOf(d, S, t) {
  if (t.warn != null || !S) return [];
  if (t.kind === 'join') return crowd(d, S, t.wire, pointOf(S, t.a), pointOf(S, t.b));
  const p = t.item && pointOf(S, { o: t.item, t: t.w }), b = t.bay && findAny(d, t.bay), out = [];
  if (b && t.over) out.push({ p: { label: b.bay.name + ', its end' }, on: [{ bay: t.bay, feed: b.bay.feeds }], slots: 1, only: true, why: 'A bay\u2019s end connects to one transformer or other plant.' });
  if (!p || !p.slots) return out;
  const on = circuitsAt(d, S, p).on.filter(e => e.bay !== t.bay || !t.bay);
  if (on.length >= p.slots) out.push({ p, n: on.length + 1, slots: p.slots, on, why: p.why });
  return out;
}
/* Which end of a bay new plant connects to: its far end, or on a breaker-and-a-half diameter the
   circuit asked for (A before bus 1, B past bus 2), else a free one. { side } or { warn }. */
export function feedSide(d, y, bay, want) {
  const has = f => f && d.items.some(i => i.id === f.item) ? d.items.find(i => i.id === f.item).desig : '';
  const b = has(bay.feeds), a = has(bay.feedA);
  if (!diamBay(y, bay)) return b ? { warn: bay.name + ' connects to ' + b + ' already.' } : { side: 'B' };
  const free = E.openSides(y, bay).filter(s => !(s === 'A' ? a : b));
  if (want && free.includes(want)) return { side: want };
  if (free.includes('B')) return { side: 'B' };
  if (free.length) return { side: free[0] };
  return { warn: bay.name + (y.scheme === 'bh' ? ' has a circuit on both sides already.' : ' has its circuit already.') };
}
// Whether a bay's end leads to other plant by a feed of its own, which a new one could take the place of
const leadsOn = (d, y, bay, item) => !diamBay(y, bay) && !!bay.feeds && !bay.feeds.by && bay.feeds.item !== item;
// The item connected to the end of a bay: the far one, or circuit A's
const setFeed = (bay, side, f) => { if (side === 'A') bay.feedA = f; else bay.feeds = f; };

/* ---- Making things ------------------------------------------------------------------------ */
// Room beside the works for something new: east of what is there, its north at the works' middle
function besideWorks(d) {
  if (isEmpty(d)) return [20, Math.max(30, d.site.D / 2)];
  const b = extent(d);
  return [Math.round((b.x1 + 18) * 2) / 2, Math.round(((b.y0 + b.y1) / 2) * 2) / 2];
}
// Under the works, where loose plant waits until Arrange finds it a place
function belowWorks(d, n) {
  if (!d.yards.length) return [20 + 12 * n, 20];
  const b = extent(d);
  return [Math.round((b.x0 + 8 + 12 * n) * 2) / 2, Math.round((b.y0 - 14) * 2) / 2];
}
function ensureYard(d) {
  if (d.yards.length) return d.yards[0];
  const id = E.addYard(d, 132, [20, Math.max(30, d.site.D / 2)]);
  return d.yards.find(y => y.id === id);
}
function newPlant(d, type, y, P, at) {
  const id = E.addItem(d, type, at[0], at[1], { noCheck: true, P: Object.assign({}, P) });
  const it = d.items.find(i => i.id === id);
  if (y) it.yard = y.id;
  if (AIR.has(type) && y && isIndoor(y)) it.rot = 180;   // (its HV side to the switchboard, which Arrange stands it east of)
  return it;
}
// A unique bay name of the yard: base and the first free number
function bayName(y, base) {
  let n = 1; while (y.bays.some(b => b.name === base + ' ' + n)) n++;
  return base + ' ' + n;
}
// The breaker the yard's bays use: a dead tank where most of them have one
export const breakerOf = y => E.yardBreaker(y);

/* Gas-to-air bushings dropped on what they connect to: a panel of a GIS with nothing on its end yet, the
   GIS itself (the free line panel nearest, m on the plan) or, on the diagram (H), its busbar, which
   takes a new line panel. Gives { sl } for applyDrop, { warn }, or null for open ground. */
export function bushingsAt(d, f, m, H = null) {
  const y = f && f.yard, bay = f && f.bay;
  if (!y || !['bay', 'el', 'bus', 'yard'].includes(f.kind)) return null;
  if (!takesBushings(y)) return { warn: NO_BUSHINGS };
  const ok = b => ['line', 'cable', 'tx'].includes(b.kind) && !b.inline && !(b.feeds && d.items.some(i => i.id === b.feeds.item));
  if (bay) {
    if (ok(bay)) return { sl: { kind: 'feed', type: 'gab', bay: bay.id, side: 'B' } };
    const full = feedSide(d, y, bay);
    return { warn: full.warn || 'They go on the end of a line panel.' };
  }
  if (H) {
    const bd = bandOf(H, y.id), top = isTop(H, bd), dir = dirAt(y, bd, m, 'line', null, null, top);
    return { sl: Object.assign({ kind: 'busBay', type: 'gab', yard: y.id, bus: f.bus && f.bus.id, w: 'hv', insert: insertCol(y, bd, m[0], dir) }, dir !== dirFor(y, 'line', null, top) ? { dir } : {}) };
  }
  const r = (y.rot || 0) * Math.PI / 180, u = (m[0] - y.x) * Math.cos(r) + (m[1] - y.y) * Math.sin(r);
  const p = lineup(d, y).panels.filter(v => !v.part && v.bay.kind !== 'tx' && ok(v.bay)).sort((a, b) => Math.abs(a.uc - u) - Math.abs(b.uc - u))[0];
  return p ? { sl: { kind: 'feed', type: 'gab', bay: p.bay.id, side: 'B' } } : { warn: 'Every line panel of ' + y.name + ' connects to something already.' };
}

/* ---- A drop from the Components panel ------------------------------------------------------
   Where it goes, from the point m (diagram units) and the owner o under it. Gives what applyDrop
   needs, or { warn } when it cannot go there. */
export function dropTarget(d, H, part, at) {
  const f = at.o && at.o !== 'site' ? findAny(d, at.o) : null;
  const m = at.m, band = bandAt(H, m);
  const yardOfBand = band ? d.yards.find(y => y.id === band.yard) : null;
  if (part.kind === 'yard' || part.kind === 'board') return { kind: part.kind };
  if (part.kind === 'bus') {
    const y = (f && f.yard) || yardOfBand;
    if (y && isIndoor(y) && y.buses.length && !E.canPair(y)) return { warn: ONE_BUS };
    return { kind: 'bus', yard: y ? y.id : null };
  }
  if (part.kind === 'bay') {
    const y = (f && f.yard) || yardOfBand;
    if (part.type === 'vt' && !(y && isIndoor(y))) return { warn: 'A busbar VT panel goes on a switchboard. Outdoors, put a VT into a bay.' };
    if (!y) return { kind: 'bay', yard: null, type: part.type };
    const bd = band && band.yard === y.id ? band : bandOf(H, y.id);
    // A coupler on a single busbar is a bus section: it cuts the busbar where it is dropped
    if ((part.type === 'coupler' || part.section) && E.singleBus(y)) {
      const cut = sectionCut(y, bd, m[0]);
      if (cut.warn) return { warn: cut.warn };
      return Object.assign({ kind: 'bay', yard: y.id, type: 'coupler', insert: cut.col, section: true }, cut.order ? { order: cut.order } : {});
    }
    // (of several busbars, the row it is dropped on or nearest to)
    if (part.section && E.canCut(y) && y.buses.length) {
      const rows = ((bd && bd.rows) || []).filter(r => r.buses.length).sort((a, b) => Math.abs(a.y - m[1]) - Math.abs(b.y - m[1])), on = rows.length ? rows[0].buses[0] : y.buses[0].id, cut = sectionCut(y, bd, m[0], on);
      if (cut.warn) return { warn: cut.warn };
      return Object.assign({ kind: 'bay', yard: y.id, type: 'coupler', insert: cut.col, section: true, cut: on }, cut.order ? { order: cut.order } : {});
    }
    if (part.section) return { warn: NO_CUT };
    // A circuit drawn on the open side of a diameter: the diameter's second circuit
    if (isDiam(y) && ['line', 'cable', 'tx'].includes(part.type)) {
      const e = openEnd(H, m, f);
      if (e) return { kind: 'circuit', yard: y.id, bay: e.bay, side: e.side, type: part.type };
    }
    // Past an end of a single busbar, in line with it: standing on from that end
    // (where a bay stands there already, the new one takes the next column, as past the end anywhere)
    const ea = part.type !== 'vt' ? endAt(y, bd, m) : null;
    if (ea && !ea.taken) return { kind: 'bay', yard: y.id, type: part.type, end: ea.end };
    // (above the busbar it goes up, below it down, where its kind may go either way)
    const nat = dirFor(y, part.type, null, isTop(H, bd)), dir = dirAt(y, bd, m, part.type, null, null, isTop(H, bd));
    return Object.assign({ kind: 'bay', yard: y.id, type: part.type, insert: insertCol(y, bd, m[0], dir) }, dir !== nat ? { dir } : {});
  }
  if (part.kind === 'eq') {
    let bay = f && (f.kind === 'el' || f.kind === 'bay') ? f.bay : null;
    if (!bay) return { warn: 'It goes on a bay.' };
    const y = findAny(d, bay.id).yard;
    const type = part.brk ? breakerOf(y) : part.type;
    const fit = eqFits(y, bay, type);
    if (fit && fit.level === 'block') return { warn: fit.text };
    const roleEnd = DEFS[type] && DEFS[type].role === 'end';
    return Object.assign({ kind: 'eq', bay: bay.id, type }, roleEnd ? {} : slotIn(H, bay.id, m));
  }
  if (part.kind === 'item') {
    const type = part.type;
    if (type === 'gab') {
      const e = f && f.bay ? null : endNear(H, m, 7), g = bushingsAt(d, e ? findAny(d, e.bay) : f, m, H);
      return g ? g.sl || g : { kind: 'loose', type };
    }
    if (type === 'zig' && f && f.kind === 'item' && isTx(f.item.type)) return f.item.et && d.items.some(i => i.id === f.item.et) ? { warn: f.item.desig + ' has its earthing transformer already.' } : { kind: 'zig', tx: f.item.id };
    if (type === 'ner') {
      if (f && f.kind === 'item' && f.item.type === 'zig') return f.item.ner && d.items.some(i => i.id === f.item.ner) ? { warn: f.item.desig + ' has its earthing resistor already.' } : { kind: 'ner', tx: f.item.id };
      const tx = f && f.kind === 'item' && isTx(f.item.type) ? f.item : null;
      if (!tx) return { warn: 'It goes on a transformer.' };
      if (earthed(d, tx).ner) return { warn: tx.desig + ' has its earthing resistor already.' };
      return { kind: 'ner', tx: tx.id };
    }
    if (!PLANT.includes(type)) return { warn: 'That part belongs on the plan.' };
    let bay = f && (f.kind === 'bay' || f.kind === 'el') ? f.bay : null, near = null;
    if (!bay) { near = endNear(H, m, 7); if (near) bay = findAny(d, near.bay).bay; }
    if (bay) {
      if (bay.kind === 'coupler' || bay.kind === 'spare' || bay.inline) return { warn: 'Connect it to the end of a line, cable or transformer bay.' };
      // (on a diameter: its circuit A before bus 1 or B past bus 2, whichever is under the pointer or free)
      const side = feedSide(d, findAny(d, bay.id).yard, bay, near && near.side);
      if (side.warn) return side;
      return { kind: 'feed', type, bay: bay.id, side: side.side };
    }
    // (past an end of a single busbar, in line with it: with a bay standing on from that end)
    const yb = yardOfBand || null, ea = !f && yb ? endAt(yb, band, m) : null;
    if (ea && !ea.taken) { const pf = plantFor(d, yb, type); return { kind: 'busBay', type, yard: yb.id, w: pf.w, end: ea.end }; }
    if (f && f.kind === 'bus') {
      const y = f.yard, pf = plantFor(d, y, type), bd = bandOf(H, y.id);
      // (a reactor, a capacitor bank or an auxiliary transformer on the side of the busbar it is dropped on)
      const nat = dirFor(y, 'tx', pf.w, isTop(H, bd)), dir = dirAt(y, bd, m, 'tx', pf.w, type, isTop(H, bd));
      return Object.assign({ kind: 'busBay', type, yard: y.id, bus: f.bus.id, w: pf.w, insert: insertCol(y, bd, m[0], dir) }, dir !== nat ? { dir } : {});
    }
    return { kind: 'loose', type };
  }
  return { warn: 'That cannot go there.' };
}

/* Make what a drop target says, in d. Gives { id, label, text } (id what to select). */
export function applyDrop(d, part, t) {
  if (t.kind === 'yard') {
    const kv = nextKv(d), id = E.addYard(d, kv, besideWorks(d));
    return { id, label: 'Add a ' + kv + ' kV voltage level', text: 'A ' + kv + ' kV voltage level, with its main busbar' };
  }
  if (t.kind === 'board') {
    const kv = boardKv(d), id = E.addBoard(d, kv, besideWorks(d));
    return { id, label: 'Add a ' + kv + ' kV switchboard', text: 'A ' + kv + ' kV indoor switchboard' };
  }
  if (t.kind === 'bus') {
    const y = t.yard ? d.yards.find(v => v.id === t.yard) : ensureYard(d);
    const id = E.addBus(d, y.id);
    return { id, label: 'Add a busbar', text: 'A busbar for ' + y.name, target: t.yard };
  }
  if (t.kind === 'bay') {
    let y = t.yard ? d.yards.find(v => v.id === t.yard) : null;
    if (!y) y = ensureYard(d);
    if (!y.buses.length) E.addBus(d, y.id);
    // (a bus section cutting the busbar between bays drawn above it and below it: the bays right
    // of it take the columns past it first)
    if (t.order) E.reorderBays(d, y.id, t.order);
    const id = E.addBay(d, y.id, t.type, t.end ? { end: t.end } : t.insert != null || t.cut ? { insert: t.insert, cut: t.cut } : {});
    if (!id) return { id: null, warn: t.type === 'coupler' ? 'A bus section goes between two bays. Draw the bays of the first section first.' : 'That cannot go there.' };
    const b = findAny(d, id);
    if (b && t.dir) b.bay.sldDir = t.dir;
    if (t.section || (b && b.bay.inline)) return { id, label: 'Add a bus section', text: (b ? b.bay.name : 'A bus section') + ' on ' + y.name + ', its busbar cut there', target: t.yard };
    return { id, label: 'Add a ' + (t.type === 'vt' ? 'busbar VT panel' : BAY_KINDS[t.type] ? BAY_KINDS[t.type].short.toLowerCase() : 'bay'), text: (b ? b.bay.name : 'A bay') + ' on ' + y.name + (t.end && b && isEnd(b.bay) ? ', ' + endWord(t.end) : ''), target: t.yard };
  }
  if (t.kind === 'circuit') {
    const f = findAny(d, t.bay), y = f.yard;
    if (t.type === 'tx') {
      const pf = plantFor(d, y, 'tx'), it = newPlant(d, 'tx', y, pf.P, belowWorks(d, 0));
      setFeed(f.bay, t.side, { item: it.id, w: pf.w });
      E.diameterCircuit(d, y, f.bay, 'tx', t.side || 'B', { name: 'Transformer ' + it.desig.replace(/^\D+/, '') });
      if (!E.placeAtEnd(d, y, f.bay, it)) { const p = belowWorks(d, 1); it.x = p[0]; it.y = p[1]; }
      return { id: it.id, label: 'Connect a transformer to ' + f.bay.name, text: 'Transformer ' + it.desig + ' on circuit ' + (t.side || 'B') + ' of ' + f.bay.name, target: t.bay };
    }
    E.diameterCircuit(d, y, f.bay, t.type, t.side);
    return { id: t.bay, label: 'Add a ' + (t.type === 'cable' ? 'cable' : 'line') + ' to ' + f.bay.name, text: f.bay.name + ', circuit ' + t.side, target: t.bay };
  }
  if (t.kind === 'eq') {
    const f = findAny(d, t.bay), opts = {};
    if (t.after) opts.after = t.after;
    else if (t.before) { const b = f.bay.eq.find(e => e.id === t.before); if (b) opts.x = Math.round((b.x - 0.01) * 100) / 100; }
    const swap = E.swapText(d, t.bay, t.type, opts), id = E.addEquipment(d, t.bay, t.type, opts);
    if (swap) return { id, label: 'Add ' + lower(nm(t.type)), target: t.bay, text: nm(t.type) + swap + ' in ' + f.bay.name };
    const ref = t.after || t.before ? findAny(d, t.after || t.before) : null;
    return { id, label: 'Add ' + lower(nm(t.type)), target: t.bay,
      text: nm(t.type) + ' into ' + f.bay.name + (ref ? (t.after ? ', after ' : ', before ') + (ref.el.desig || nm(ref.el.type)) : '') };
  }
  if (t.kind === 'ner' || t.kind === 'zig') {
    const tx = d.items.find(i => i.id === t.tx), n = d.items.length;
    if (tx.type === 'zig') { const id = addResistor(d, tx); return { id, label: 'Earth the neutral of ' + tx.desig, text: 'An earthing resistor on the neutral of ' + tx.desig, target: tx.id }; }
    const id = addEarthing(d, tx, t.kind), both = d.items.length - n > 1, z = tx.type === 'tx3' && d.items.find(i => i.id === tx.et);
    const side = z && earthedBy('tx3', valuesOf(d, tx), +(z.P || {}).hv) === 'mv' ? 'MV' : 'LV';
    return { id, label: 'Earth ' + tx.desig, text: (t.kind === 'zig' ? 'An earthing transformer on ' : both ? 'An earthing transformer and its resistor on ' : 'An earthing resistor on the neutral of ') + tx.desig + (t.kind === 'zig' || both ? '\u2019s ' + side + ' side' : ''), target: tx.id };
  }
  if (t.kind === 'feed') {
    const f = findAny(d, t.bay), y = f.yard, pf = plantFor(d, y, t.type);
    const it = newPlant(d, t.type, y, pf.P, belowWorks(d, 0));
    const side = t.side || feedSide(d, y, f.bay).side || 'B';
    setFeed(f.bay, side, { item: it.id, w: pf.w });
    // (on a diameter: teed off the way the Quick Builder takes a transformer off it)
    E.diameterCircuit(d, y, f.bay, 'tx', side, { name: isTx(t.type) ? 'Transformer ' + it.desig.replace(/^\D+/, '') : it.desig });
    if (t.type === 'gab' && f.bay.kind === 'cable') f.bay.kind = 'line';
    if (!E.placeAtEnd(d, y, f.bay, it)) { const p = belowWorks(d, d.items.filter(i => PLANT.includes(i.type)).length); it.x = p[0]; it.y = p[1]; }
    return { id: it.id, label: 'Connect ' + lower(nm(t.type)) + ' to ' + f.bay.name, text: nm(t.type) + ' ' + it.desig + ' on the end of ' + f.bay.name + (isTx(t.type) || twoEnded(t.type) ? ', its ' + sideName(t.type, pf.w) : ''), target: t.bay };
  }
  if (t.kind === 'busBay') {
    const y = d.yards.find(v => v.id === t.yard), pf = plantFor(d, y, t.type);
    const it = newPlant(d, t.type, y, pf.P, belowWorks(d, 0));
    // (on a switchboard, plant other than a transformer takes a feeder panel named for it, as the
    // Quick Builder's station service panels)
    const panel = isIndoor(y) && !isTx(t.type), air = t.type === 'gab';
    const name = isIndoor(y) ? (panel && !air ? bayName(y, PLANT_BAY[t.type]) : undefined) : bayName(y, isLow(pf.w) ? 'Incomer' : PLANT_BAY[t.type]);
    const bid = E.addBay(d, y.id, air ? 'line' : panel ? 'cable' : 'tx', Object.assign({ feeds: { item: it.id, w: pf.w }, name }, t.end ? { end: t.end } : { insert: t.insert }));
    const bay = findAny(d, bid).bay;
    if (t.dir) bay.sldDir = t.dir;
    if (!E.placeAtEnd(d, y, bay, it)) { const p = belowWorks(d, 1); it.x = p[0]; it.y = p[1]; }
    return { id: it.id, label: 'Add ' + lower(nm(t.type)) + ' with its bay', text: nm(t.type) + ' ' + it.desig + ' with ' + bay.name + ' on ' + y.name + (t.end && isEnd(bay) ? ', ' + endWord(t.end) : ''), target: t.yard };
  }
  if (t.kind === 'loose') {
    const n = d.items.filter(i => PLANT.includes(i.type) && !d.yards.some(y => y.bays.some(b => b.feeds && b.feeds.item === i.id))).length;
    const it = newPlant(d, t.type, null, {}, belowWorks(d, n));
    return { id: it.id, label: 'Add ' + lower(nm(t.type)), text: nm(t.type) + ' ' + it.desig + ', not connected yet' };
  }
  return { id: null };
}

/* ---- Wires ---------------------------------------------------------------------------------
   From a free end of a bay ({ kind: 'end', bay }) or a free winding ({ kind: 'term', item, w })
   to what is under the pointer: plant, a busbar, a bay. Gives what applyWire needs, or { warn }. */
export function wireTarget(d, H, from, at, S = null) {
  const f = at.o && at.o !== 'site' ? findAny(d, at.o) : null;
  const m = at.m;
  if (from.kind === 'end') {
    const src = findAny(d, from.bay);
    if (!src || src.kind !== 'bay') return { warn: '' };
    const t = termNear(H, m, 5);
    const it = t ? d.items.find(i => i.id === t.item) : f && f.kind === 'item' ? f.item : null;
    if (it) {
      if (!PLANT.includes(it.type)) return { warn: 'A bay connects to a transformer, a reactor, a capacitor bank, an earthing or an auxiliary transformer.' };
      if (it.type === 'gab' && !takesBushings(src.yard)) return { warn: NO_BUSHINGS };
      const w = t && t.item === it.id ? t.w : windingFor(d, it, src.yard);
      if (feedsOf(src.bay).some(v => v.item === it.id && v.w === w)) return { warn: src.bay.name + ' connects to ' + it.desig + ' already.' };
      const held = heldAt(d, it, w, src.yard);
      if (held) return { warn: held };
      const sd = feedSide(d, src.yard, src.bay, from.side), over = sd.warn && leadsOn(d, src.yard, src.bay, it.id);
      return over ? { kind: 'feed', bay: src.bay.id, item: it.id, w, side: 'B', over } : sd.warn ? sd : { kind: 'feed', bay: src.bay.id, item: it.id, w, side: sd.side };
    }
    // (to a busbar, or to the end of another bay: a conductor between the two)
    const own = ((H && H.ends) || []).find(e => e.bay === from.bay && e.mode === 'free' && (!from.side || e.side === from.side));
    return joinTarget(d, own && own.o && pointOf(S, { o: own.o, t: own.t }), joinNear(H, S, m, 5, null), null, S);
  }
  if (from.kind === 'term') {
    const it = d.items.find(i => i.id === from.item);
    if (!it) return { warn: '' };
    const e = endNear(H, m, 6);
    const bay = f && (f.kind === 'bay' || f.kind === 'el') ? f.bay : e ? findAny(d, e.bay).bay : null;
    if (bay) {
      if (bay.kind === 'coupler' || bay.kind === 'spare' || bay.inline) return joinTarget(d, pointOf(S, { o: it.id, t: from.w }), joinNear(H, S, m, 5, null), null, S);
      const held = heldAt(d, it, from.w, findAny(d, bay.id).yard);
      if (held) return { warn: held };
      const y = findAny(d, bay.id).yard, sd = feedSide(d, y, bay, e && e.bay === bay.id ? e.side : null), over = sd.warn && leadsOn(d, y, bay, it.id);
      if (over) return { kind: 'feed', bay: bay.id, item: it.id, w: from.w, side: 'B', over };
      return sd.warn ? sd : { kind: 'feed', bay: bay.id, item: it.id, w: from.w, side: sd.side };
    }
    if (f && f.kind === 'bus') {
      const y = f.yard, bd = bandOf(H, y.id), held = heldAt(d, it, from.w, y);
      if (held) return { warn: held };
      return { kind: 'busBay', yard: y.id, bus: f.bus.id, item: it.id, w: from.w, insert: insertCol(y, bd, m[0], dirFor(y, 'tx', runs(it.type, from.w), isTop(H, bd))) };
    }
    // (to a winding of other plant: a conductor between the two)
    return joinTarget(d, pointOf(S, { o: it.id, t: from.w }), joinNear(H, S, m, 5, null), null, S);
  }
  return { warn: '' };
}
/* The winding takes the voltage of what it is wired to: a transformer drawn before its lower
   voltage level, wired to it, is rated for it. Gives the words for it, or ''. */
function rateFor(d, it, w, y) {
  const k = it.type === 'capbank' ? 'kv' : isTx(it.type) ? w : 'hv';
  const iy = (it.yard && d.yards.find(v => v.id === it.yard)) || y;
  const P = resolveParams(DEFS[it.type], it.P || {}, figs(iy)), now = +P[k];
  if (isFinite(now) && Math.abs(now - y.kv) <= 0.15 * y.kv) return '';
  // (a three-winding unit's other two stay what they were, not what they would follow to)
  it.P = Object.assign({}, it.P, it.type === 'tx3' ? { hv: P.hv, mv: P.mv, lv: P.lv } : {}, { [k]: y.kv });
  return ', rated ' + y.kv + ' kV';
}
export function applyWire(d, t, S) {
  if (t.kind === 'join') {
    const w = addWire(d, pointOf(S, t.a), pointOf(S, t.b), { kind: t.wire }), np = (d.arr && d.arr.np) || [];
    // (a cable has its trench on the plan with it, where the plan is there already)
    const dug = d.arr && (d.arr.fresh || [t.a, t.b].some(e => np.includes(e.o))) ? [] : trenchWith(d, S, w);
    return { id: w.id, label: 'Join ' + t.text, text: w.desig + ', ' + t.text + (dug.length ? ', with a cable trench on the plan' : '') };
  }
  const it = d.items.find(i => i.id === t.item);
  const side = it && (isTx(it.type) || twoEnded(it.type)) ? '’s ' + sideName(it.type, t.w) : '';
  if (t.kind === 'feed') {
    const f = findAny(d, t.bay);
    setFeed(f.bay, t.side, { item: t.item, w: t.w });
    E.diameterCircuit(d, f.yard, f.bay, 'tx', t.side || 'B', { name: isTx(it.type) ? 'Transformer ' + it.desig.replace(/^\D+/, '') : it.desig });
    const kv = rateFor(d, it, t.w, f.yard);
    return { id: t.bay, label: 'Connect ' + f.bay.name + ' to ' + it.desig, text: f.bay.name + ' to ' + it.desig + side + kv };
  }
  if (t.kind === 'busBay') {
    const y = d.yards.find(v => v.id === t.yard);
    const panel = isIndoor(y) && !isTx(it.type);
    const name = isIndoor(y) ? (panel ? bayName(y, PLANT_BAY[it.type]) : undefined) : bayName(y, isLow(runs(it.type, t.w)) ? 'Incomer' : PLANT_BAY[it.type] || 'Transformer');
    const bid = E.addBay(d, y.id, panel ? 'cable' : 'tx', { insert: t.insert, feeds: { item: t.item, w: t.w }, name });
    const bay = findAny(d, bid).bay;
    const kv = rateFor(d, it, t.w, y);
    return { id: bid, label: 'Connect ' + it.desig + ' to ' + y.name, text: it.desig + side + ' to ' + y.name + ', by ' + bay.name + kv };
  }
  return { id: null };
}

/* ---- Reordering by drag -------------------------------------------------------------------- */
// A bay dragged along its busbars to x: the bays of its row on the diagram in their new order
// (dragged across its busbars, a bay that may go either way turns: up above them, down below them)
export function bayOrder(d, H, bayId, m) {
  const f = findAny(d, bayId);
  if (!f || f.kind !== 'bay' || f.bay.inline) return null;
  const band = bandOf(H, f.yard.id), me = band && band.bays.find(b => b.id === bayId);
  if (!me) return null;
  const solo = me.kind === 'diam';
  const label = 'Move ' + f.bay.name;
  // Past an end of the busbar, in line with it: the bay stands on from that end
  const ea = !solo ? endAt(f.yard, band, m) : null;
  if (ea && (f.bay.end === ea.end || ea.taken === f.bay)) return null;
  if (ea && !ea.taken) {
    return { yard: f.yard.id, id: bayId, stand: ea.end < 0 ? 'start' : 'end', text: 'In line at the ' + (ea.end < 0 ? 'start' : 'end') + ' of the busbar', label };
  }
  const fed = f.bay.feeds && d.items.find(i => i.id === f.bay.feeds.item);
  const nat = dirFor(f.yard, f.bay.kind, f.bay.feeds && runs(fed && fed.type, f.bay.feeds.w), isTop(H, band));
  // (one in line at an end comes back across the busbar, the way its kind goes or the side it is dragged to)
  const back = isEnd(f.bay), mine = back ? (f.bay.sldDir || nat) : me.dir;
  const want = !solo && (back || Number.isInteger(me.col)) && turnable(f.yard, f.bay, fed ? fed.type : null) ? sideAt(band, m) : 0;
  const dir = want || mine, turn = dir !== mine;
  const grp = band.bays.filter(b => b.id !== bayId && b.kind !== 'inline' && Number.isInteger(b.col) && (solo ? b.kind === 'diam' : b.kind !== 'diam' && b.dir === dir)).sort((a, b) => a.x - b.x);
  const k = grp.filter(b => b.x < m[0]).length;
  const ids = grp.map(b => b.id);
  ids.splice(k, 0, bayId);
  const was = band.bays.filter(b => ids.includes(b.id)).sort((a, b) => a.x - b.x).map(b => b.id);
  if (!turn && !back && ids.join() === was.join()) return null;
  const nameOf = id => (f.yard.bays.find(b => b.id === id) || {}).name;
  let text = ids.length < 2 ? '' : k === 0 ? 'first, before ' + nameOf(ids[1]) : k === ids.length - 1 ? 'last, after ' + nameOf(ids[k - 1]) : 'between ' + nameOf(ids[k - 1]) + ' and ' + nameOf(ids[k + 1]);
  text = turn || back ? (dir < 0 ? 'Up from the busbar' : 'Down from the busbar') + (text ? ', ' + text : '') : text.charAt(0).toUpperCase() + text.slice(1);
  // (turned back the way its kind goes, it keeps no turn of its own)
  return Object.assign({ yard: f.yard.id, id: bayId, ids, text, label: turn && !back ? 'Turn ' + f.bay.name : label }, back ? { stand: 'col' } : {}, turn || back ? { turn: dir === nat ? 0 : dir } : {});
}
// A piece of equipment dragged along its bay: the bay's run in its new order
export function eqOrder(d, H, elId, m) {
  const f = findAny(d, elId);
  if (!f || f.kind !== 'el' || f.el.bus || f.el.link) return null;
  const run = runOf(H, f.bay.id);
  if (run.length < 2 || !run.some(q => q.id === elId)) return null;
  const rest = run.filter(q => q.id !== elId), k = rest.filter(q => q.k < along(run, m)).length;
  const ids = rest.map(q => q.id);
  ids.splice(k, 0, elId);
  if (ids.join() === run.map(q => q.id).join()) return null;
  const tag = id => { const g = findAny(d, id); return g ? g.el.desig || nm(g.el.type) : ''; };
  const text = k === 0 ? 'Before ' + tag(ids[1]) : 'After ' + tag(ids[k - 1]);
  return { bay: f.bay.id, id: elId, ids, text, label: 'Move ' + (f.el.desig || nm(f.el.type)) + ' along ' + f.bay.name };
}

/* Make a new order (bayOrder, eqOrder) in d */
export function applyOrder(d, o) {
  // (to stand in line at an end of the busbar, or back across it into the row)
  if (o.stand && E.standBay(d, o.id, o.stand) !== true) return null;
  if (o.yard && o.ids) {
    E.reorderBays(d, o.yard, o.ids);
    const f = o.turn != null && findAny(d, o.id);
    if (f && f.bay) { if (o.turn) f.bay.sldDir = o.turn; else delete f.bay.sldDir; }
  } else if (!o.yard) E.reorderEq(d, o.bay, o.ids);
  return o.id || o.bay;
}

/* ---- What the diagram changed --------------------------------------------------------------
   Per owner, two signatures: what the single line diagram shows of it (its place in the
   circuit), and where the plan puts it. A change made on the diagram marks the owners whose first
   one changed (arr.np, and arr.nw for what is new), so Arrange knows what to lay out; a change made
   on the plan takes what it moved off those lists, the reader having placed it. */
const ELEC = new Set([...PLANT, 'ner']);
export function sigOf(d) {
  const m = new Map();
  for (const y of d.yards) {
    m.set(y.id, ['y' + y.kv + y.scheme + (y.indoor || ''), y.x + ',' + y.y + ',' + y.rot]);
    for (const u of y.buses) m.set(u.id, ['u' + y.id + '|' + u.s + '|' + u.from + '|' + u.to, '']);
    for (const b of allBays(y)) {
      m.set(b.id, ['b' + y.id + '|' + b.col + '|' + b.kind + '|' + feedsOf(b).map(f => f.item + f.w).join('+'), b.col + ',' + b.side + (isEnd(b) ? ',' + b.end + b.bus : '')]);
      for (const e of b.eq) m.set(e.id, ['e' + b.id + '|' + e.type + '|' + e.x + '|' + (e.bus || '') + '|' + (e.link ? e.link.from : ''), String(e.x)]);
    }
  }
  for (const it of d.items) if (ELEC.has(it.type)) m.set(it.id, ['i' + it.type + '|' + (it.ner || '') + (it.et || '') + '|' + (it.P ? [it.P.hv, it.P.lv, it.P.kv].join(',') : ''), it.x + ',' + it.y + ',' + it.rot]);
  return m;
}
/* After a change: on the diagram (sld), the owners it added or changed join arr.np (new ones arr.nw
   too); elsewhere, what it moved leaves them. Gives whether arr changed. */
export function track(d, before, sld) {
  const after = sigOf(d);
  const np = new Set((d.arr && d.arr.np) || []), nw = new Set((d.arr && d.arr.nw) || []);
  const n0 = np.size + ':' + nw.size;
  // (on a site started from nothing and not laid out yet, a part added on the plan waits for
  // Arrange too, so a design begun on the plan is laid out the same way; moving it by hand takes
  // it back. Once something stands where the reader put it, what they added on the plan stands
  // where it is too: arr.pl)
  const fresh0 = !!(d.arr && d.arr.fresh), pl = new Set((d.arr && d.arr.pl) || []);
  for (const [id, s] of after) {
    const b = before.get(id);
    if (sld) { if (!b) { np.add(id); nw.add(id); } else if (b[0] !== s[0]) { np.add(id); pl.delete(id); } }
    else if (!b) { if (fresh0) { np.add(id); nw.add(id); pl.add(id); } }
    else if (b[1] !== s[1]) { np.delete(id); nw.delete(id); }
  }
  // (a piece taken out on the diagram leaves its bay changed)
  if (sld) for (const [id, b] of before) if (!after.has(id) && b[0][0] === 'e') { const bay = b[0].slice(1).split('|')[0]; if (after.has(bay)) np.add(bay); }
  if (fresh0 && !sld && ![...d.yards, ...d.items].every(v => np.has(v.id) || isSecurity(v))) { for (const id of pl) { np.delete(id); nw.delete(id); } pl.clear(); }
  for (const id of [...np]) if (!after.has(id)) np.delete(id);
  for (const id of [...pl]) if (!np.has(id)) pl.delete(id);
  for (const id of [...nw]) if (!after.has(id)) nw.delete(id);
  const fresh = fresh0 && (np.size > 0 || isEmpty(d));
  if (!np.size && !nw.size && !fresh) { const had = !!d.arr; delete d.arr; return had; }
  d.arr = Object.assign({}, fresh ? { fresh: true } : {}, np.size ? { np: [...np] } : {}, nw.size ? { nw: [...nw] } : {}, pl.size ? { pl: [...pl] } : {});
  return n0 !== np.size + ':' + nw.size;
}
// What the plan had no room for where it was put waits for Arrange to find it a place
export function wait(d, ids) {
  if (!ids.length) return;
  const a = d.arr = d.arr || {};
  for (const k of ['np', 'nw']) a[k] = [...new Set([...(a[k] || []), ...ids])];
}
// How many changes on the diagram the plan has not caught up with
export const staleCount = d => (d.arr && d.arr.np ? d.arr.np.length : 0);
