/* The Quick Builder: from a few answers (voltages, busbar scheme, how many bays of each kind,
   transformer size, land) to a whole concept design, laid out the way an air-insulated yard is
   usually arranged:

     one bay per column of the yard, lines out on one side of the busbars and transformers on
     the other, alternating along the busbars so each transformer keeps its fire separation;
     a sectionalised busbar splits the bays in two halves with the section between; a double
     busbar puts its coupler between the busbars; a transfer busbar runs behind the main one
     with a bypass disconnector teed by a high-level span; a breaker-and-a-half diameter spans
     from one busbar to the other with its circuits taken off at high level, lines out past one
     busbar and transformers past the other.

   Equipment along a bay is spaced by its own length plus a working gap, never closer than the
   yard's equipment pitch. Everything here is a starting point: every figure stays a parameter.  */

import { knit, roadCorners } from './net.js';
import { fitPlot } from './plotfit.js';
import { sdist, fenceOf, simplify, plotSides } from './plot.js';
import { lay, placeWatch, isSecurity } from './perimeter.js';
import { bareDesign, newYard, newEl, figs, today, normalise, isEnd, isDiam, breakersOf } from './model.js';
import { runChecks, SITE_RULES } from './checks.js';
import { DEFS, resolveParams } from './library.js';
import { classOf, yardClass, safety, oilClearance, clearanceN } from './classes.js';
import { layout as buildLayout, layoutItem, selectorOffset, tubeEnd, tubeFreeEnd, jumperRadius } from './layout.js';
import { earthed, livePoints, exposedAt, packSegs } from './shield.js';
import { project, bboxOf } from './project.js';
import { oilGeom, lvCable, bushGap } from './parts/power.js';
import { isLow } from './windings.js';
import { gantryCw, bundleN, BUNDLE_SP } from './parts/structures.js';
import { mastFoot } from './parts/lightning-mast.js';
import { lineup, houseOf, isIndoor } from './indoor.js';
import { bladeReach } from './parts/disconnector.js';
import { exitDirs, vecBearing } from './lines.js';
import { sealingEnds } from './cableends.js';
import { vehicleClear, itemFoot } from './rules.js';
import { longLines, supportLines } from './linetowers.js';

export const QB_DEFAULTS = {
  title: 'New substation', kv: 132, scheme: 'sbb', busType: 'strung', dsType: 'cb', cbType: 'cb',
  hvMode: 'outdoor', lines: 2, cables: 0, txs: 2, spares: 1, mva: 60, lv: 33, lvMode: 'outdoor', lvFeeders: 6, lvGear: 'auto', feederConn: 'cable', hvConn: 'bush', lvConn: 'auto',
  siteMode: 'auto', W: 140, D: 110, building: true, masts: false, roads: true, trenches: true,
  // Where the lines come in from (n, e, s, w, or 'auto': the builder's choice, as before the
  // option) and where they go out: 'same' side (as before), 'opposite' (straight through), 'left'
  // or 'right' of the incoming lines (an L), 'both' (a T)
  lineFrom: 'auto', lineOut: 'same',
};

/* ---- Where the lines come from ------------------------------------------------------------
   The Quick Builder's lines and cables split into incoming ones (from o.lineFrom) and outgoing
   ones (o.lineOut), each tagged with its way (_dir on its end: 'in', 'l' and 'r' to the left and
   right of the incoming lines looking out at them, 'o' the opposite way). The bays are ordered so
   the left ones stand at the left end of the busbars and the right ones at the right end, the
   opposite ones across the busbars; the design is turned so the incoming lines face where they
   come from; and each end gets the true bearing its line comes from (el.entry). */
export const COMPASS = { n: 0, e: 90, s: 180, w: 270 };
export function lineDirs(out, n) {
  if (!n) return [];
  if (out === 'both') {
    const k = Math.max(1, Math.floor(n / 3)), nIn = Math.max(1, n - 2 * k);
    return Array.from({ length: n }, (_, i) => i < nIn ? 'in' : (i - nIn) % 2 === 0 ? 'l' : 'r');
  }
  const map = { opposite: 'o', left: 'l', right: 'r' }, d = map[out];
  if (!d) return Array(n).fill('in');
  const nIn = Math.ceil(n / 2);
  return Array.from({ length: n }, (_, i) => i < nIn ? 'in' : d);
}
// (the opposite ones first, at the start of the busbars: a lower voltage yard beyond the
// transformers starts at the first transformer and runs on away from them, so their lines leave clear of it)
const DIR_RANK = { o: -1, l: 0, in: 1, r: 3 };
const wantsDirs = o => !!o._hv || (o.lineOut && o.lineOut !== 'same') || COMPASS[o.lineFrom] != null;

/* ---- The circuits, each on a side of the land ----------------------------------------------
   The Quick Builder's circuits (o.circuits): each at the higher or the lower voltage (v 'hv' or
   'lv'), an overhead line or a cable (type 'ohl' or 'cable'), crossing a side of the land: on land
   sized to fit or given by its width and depth one of its four (side n, e, s or w), on a plot
   traced on the map one of its own (edge, an index into plot.js plotSides, with bear, the bearing
   that side faced when it was chosen, to find it again on a plot traced anew; side then the compass
   point nearest, for the same land given by its width and depth). at: 0 to 1 along the side,
   clockwise round the plot. A circuit on a traced plot with no edge (saved before plots had sides
   of their own) still builds by its compass side. Which way power flows in it changes nothing in
   the layout, so a circuit has no direction (a role saved with one is skipped). They take the
   place of the counts of lines, cables and feeders and of the line directions, which a design
   asked for before them still builds from.

   The main side H is chosen to keep the overhead lines straight. A circuit on the opposite
   side stands across the busbars, one on a side square to H at that end of the busbars
   (lineDirs' in, o, l, r). The lower voltage side is
   where the substation's L or T comes from: an outdoor yard whose feeders cross a side square to
   the higher voltage lines is turned a quarter, its busbar running away from the transformers and
   its bays facing those sides (one side, an L; both, a T); else it stands beyond the transformers
   as before, its feeders straight on. Each circuit's end keeps the true bearing of its side
   (el.entry), and the design is turned so the ends that face their side do. */
const SIDES = ['n', 'e', 's', 'w'];
// The angle between two bearings, 0 to 180
const angOff = (a, b) => { const t = Math.abs(a - b) % 360; return t > 180 ? 360 - t : t; };
// The compass point nearest a bearing
export const pointOf = B => SIDES[Math.round(((B % 360) + 360) % 360 / 90) % 4];
// The sides of the reader's traced plot, where the land is one (null on land sized to fit or given
// by its width and depth)
export const sidesOf = o => o.siteMode === 'fixed' && o.plot && Array.isArray(o.plot.ll) && o.plot.ll.length >= 3 ? plotSides(o.plot.ll) : null;
/* Which side of a traced plot a circuit crosses: its edge, unless the plot was traced anew and that
   side now faces another way, then the side facing nearest the bearing it had (the longer of two);
   null for a circuit with neither (it builds by its compass side). near: that side for a bearing. */
export function edgeOf(c, sides, near) {
  if (!sides || !c) return null;
  const best = B => sides.reduce((m, s, k) => { const a = angOff(s.bear, B), b = angOff(sides[m].bear, B); return a < b - 0.5 || (Math.abs(a - b) <= 0.5 && s.len > sides[m].len) ? k : m; }, 0);
  if (near != null) return best(near);
  const k = c.edge === '' || c.edge == null ? NaN : +c.edge, B = c.bear === '' || c.bear == null ? NaN : +c.bear;
  if (Number.isInteger(k) && k >= 0 && k < sides.length) return Number.isFinite(B) && angOff(sides[k].bear, B) > 45 ? best(B) : k;
  return Number.isFinite(B) ? best(B) : null;
}
const quarter = (bearing, face) => Math.round(((bearing - face) % 360 + 360) % 360 / 90) % 4;
const single = scheme => scheme === 'sbb' || scheme === 'sbbs';
const lineFirst = (a, b) => Number(b.kind === 'line') - Number(a.kind === 'line');

// Count exits that cannot run straight, first for overhead lines alone, then
// including buried cables. Each end can take one circuit. An LV yard turned
// across the transformer row reserves its near end for the first incomer.
function exits(list, face) {
  const lines = [0, 0, 0, 0], all = [0, 0, 0, 0];
  const lineEnds = new Set(), ends = new Set();
  for (const c of list) {
    const k = quarter(c.bear, face);
    all[k]++;
    if (c.kind === 'line') lines[k]++;
    // On an existing diagram only bays on the right section may move
    // to that end. In Quick Builder the sections are allocated later.
    if (k % 2 && (!c.ends || c.ends.includes(k === 1 ? 1 : -1))) {
      ends.add(k);
      if (c.kind === 'line') lineEnds.add(k);
    }
  }
  return { lines, all, lineEnds: lineEnds.size, ends: ends.size };
}
const sideways = ([, r, , l], room) => l + r - Math.min(room, Math.sign(l) + Math.sign(r));
export function lvPlan(list, away) {
  const { lines, all } = exits(list, away);
  // Facing away, a feeder going back would reverse over the yard. Turned,
  // both banks face out and one feeder can continue along the busbar.
  const along = a => sideways(a, 2) + a[2];
  const square = a => Math.max(0, a[0] - 1) + a[2];
  const turn = lines[2] > 0 || square(lines) < along(lines) ||
    (square(lines) === along(lines) && square(all) < along(all));
  const bends = turn ? square : along;
  return { turn, bends: bends(lines), total: bends(all) };
}
// Compare the four possible headings using just the circuits, before building
// any geometry. On ties keep the preferred heading (the busiest side in Quick
// Builder, the diagram's bearing in Arrange).
export function circuitPlans(hv, lv, { scheme, room, preferred, txs = 0, fixed = [], txOffset = 180 }) {
  const transfer = scheme === 'mtb', diam = isDiam({ scheme });
  const ends = single(scheme) ? Math.max(0, room) : 0;
  const plans = [];
  for (const offset of [0, 90, 270, 180]) {
    const face = (preferred + offset) % 360;
    const { lines, all, lineEnds, ends: available } = exits(hv, face);
    // Arrange cannot swap the two circuits of a diameter or move a bay
    // already at a busbar end. Their bearings include that fixed offset.
    const held = exits(fixed, face);
    const low = lvPlan(lv, face + txOffset);
    // A ring has two diameters and one direct connection on each side.
    // The transformers occupy positions on the second side first.
    const overflow = a => Math.max(0, a[0] - 3) + Math.max(0, a[2] + txs - 3);
    const reverse = a => transfer ? a[2] : scheme === 'ring' ? overflow(a) : 0;
    const back = reverse(lines) + held.lines[2];
    const bends = sideways(lines, Math.min(ends, lineEnds)) + back + sideways(held.lines, 0);
    // Buried cables stay on the main side in buildBays, but can use
    // either side of a diameter.
    const opposite = transfer || diam ? reverse(all) : all[2] - lines[2];
    const total = sideways(all, Math.min(ends, available)) + opposite + low.total + sideways(held.all, 0) + held.all[2];
    plans.push({ face, turn: low.turn, back, bends: bends + low.bends, total });
  }
  return plans.sort((a, b) => a.back - b.back || a.bends - b.bends || a.total - b.total);
}

export function planCircuits(o, heading = null) {
  const sides = sidesOf(o);
  const list = (Array.isArray(o.circuits) ? o.circuits : []).filter(c => c && typeof c === 'object').map((c, i) => {
    const r = { i, v: c.v === 'lv' ? 'lv' : 'hv', kind: c.type === 'cable' ? 'cable' : 'line',
      side: COMPASS[c.side] != null ? c.side : 'w', at: Number.isFinite(+c.at) ? Math.max(0, Math.min(1, +c.at)) : 0.5 };
    const k = edgeOf(c, sides);
    // (each crosses its side: the compass one, or the plot's own, the bearing it faces outward)
    if (k == null) { r.key = r.side; r.bear = COMPASS[r.side]; } else { r.key = 'e' + k; r.edge = k; r.bear = sides[k].bear; }
    return r;
  });
  const hv = list.filter(c => c.v === 'hv');
  // The lower voltage circuits only where there is a lower voltage side to take them
  const lv = o.txs > 0 && o.lvMode !== 'none' ? list.filter(c => c.v === 'lv') : [];
  const count = (L, s) => L.filter(c => c.key === s).length, first = (L, s) => L.findIndex(c => c.key === s);
  const ord = s => SIDES.includes(s) ? SIDES.indexOf(s) : 4 + +s.slice(1);
  const most = (L, byFirst) => [...new Set(L.map(c => c.key))].sort((a, b) => count(L, b) - count(L, a) || (byFirst ? first(L, a) - first(L, b) : 0) || ord(a) - ord(b))[0];
  // Preferred side: where most of the higher voltage circuits cross, on a tie the side of the first
  // of them in the list; with none, the side that sends the lower voltage circuits straight on
  // beyond the transformers. BH: the bearing it faces.
  const tRel = o.scheme === 'mtb' ? 0 : 180;   // where the transformers stand from the busbars, from H
  let BH;
  if (hv.length) { const K = most(hv, true); BH = hv.find(c => c.key === K).bear; }
  else if (lv.length) { const K = most(lv, false); BH = ((lv.find(c => c.key === K).bear - tRel) % 360 + 360) % 360; }
  else BH = COMPASS.w;
  const outdoor = o.hvMode !== 'indoor' && o.lvMode === 'outdoor';
  const room = hv.length + (+o.txs || 0) - (o.scheme === 'sbbs' ? 2 : 1);
  let turn;
  if (heading != null) BH = heading;
  else if (o.hvMode !== 'indoor') {
    const plans = circuitPlans(hv, outdoor ? lv : [], { scheme: o.scheme, room, preferred: BH, txs: +o.txs || 0, txOffset: tRel });
    const best = plans[0];
    // On a rectangular plot an equally straight layout may fit the other
    // way round. Keep one alternative, falling back to the original side.
    const other = o.siteMode === 'fixed' && !o.plot && plans.find(p =>
      quarter(p.face, best.face) % 2 && p.back === best.back && p.bends === best.bends &&
      hv.some(c => c.bear === p.face));
    o._alternate = other ? other.face : BH !== best.face ? BH : null;
    BH = best.face;
    turn = best.turn;
  }
  o._lvPerp = outdoor && (turn ?? lvPlan(lv, BH + tRel).turn);
  const H = pointOf(BH);
  // Each circuit's way from the main side, to the nearest quarter (a side of a traced plot at 30° to
  // it counts as square to it at 45° and more)
  const DIR = { 0: 'in', 90: 'r', 180: 'o', 270: 'l' };
  for (const c of list) { c.rel = quarter(c.bear, BH) * 90; c.dir = DIR[c.rel]; }
  // al: how far along its side, clockwise round the land, 0 to 1 (at; on a traced plot measured
  // along the quarter its side counts as, over the whole plot)
  for (const c of list) {
    c.al = c.at;
    if (c.edge == null) continue;
    const S = sides[c.edge], T = (BH + c.rel + 90) * Math.PI / 180, t = [Math.sin(T), Math.cos(T)];
    const pr = p => p[0] * t[0] + p[1] * t[1], all = sides.map(s => pr(s.a)), lo = Math.min(...all), hi = Math.max(...all);
    c.al = hi - lo > 1e-6 ? (pr([S.a[0] + c.at * (S.b[0] - S.a[0]), S.a[1] + c.at * (S.b[1] - S.a[1])]) - lo) / (hi - lo) : c.at;
  }
  // (along the busbars: the left ones first, then those coming in in the order they cross H, then
  // the right ones; across the busbars in the order they cross the far side)
  const key = c => c.dir === 'o' ? 1 - c.al : c.al;
  hv.sort((a, b) => DIR_RANK[a.dir] - DIR_RANK[b.dir] || key(a) - key(b) || a.i - b.i);
  o._hv = hv;
  o._lv = lv;
  o.lines = hv.filter(c => c.kind === 'line').length;
  o.cables = hv.filter(c => c.kind === 'cable').length;
  o.lvFeeders = lv.length;
  if (lv.length) o.feederConn = lv.every(c => c.kind === 'line') ? 'open' : 'cable';
  o.lineFrom = hv.length ? H : 'auto';
  o._H = H;
  return o;
}

/* The circuits a form made before them stands for (its counts of lines, cables and feeders and its
   line directions), for the Quick Builder to show and start from: the incoming lines on the side
   they come from (north where the plan suited), the outgoing ones where lineOut sent them, the
   lower voltage feeders straight on beyond the transformers. Such a form still builds from its
   counts until its circuits are changed. */
export function circuitsFrom(o) {
  const n = v => Math.max(0, Math.min(40, Math.round(+v || 0)));
  const H = COMPASS[o.lineFrom] != null ? o.lineFrom : 'n', iH = SIDES.indexOf(H), turn = k => SIDES[(iH + k) % 4];
  const kinds = [...Array(n(o.lines)).fill('ohl'), ...Array(n(o.cables)).fill('cable')];
  const dirs = lineDirs(o.lineOut || 'same', kinds.length), sideOf = { in: H, r: turn(1), o: turn(2), l: turn(3) };
  const out = kinds.map((type, i) => ({ v: 'hv', type, side: sideOf[dirs[i]] }));
  for (let i = 0; i < n(o.lvFeeders); i++) out.push({ v: 'lv', type: o.feederConn === 'open' ? 'ohl' : 'cable', side: turn(o.scheme === 'mtb' ? 0 : 2) });
  return spreadCircuits(out);
}
// Each side's circuits spread evenly along it, in the order they come (byEdge: a traced plot's, by
// their edge)
export function spreadCircuits(list, byEdge = false) {
  const groups = new Map();
  for (const c of list) { const g = byEdge && Number.isInteger(c.edge) ? 'e' + c.edge : c.side; if (!groups.has(g)) groups.set(g, []); groups.get(g).push(c); }
  for (const L of groups.values()) L.forEach((c, k) => { c.at = R2((k + 0.5) / L.length); });
  return list;
}

export const TEMPLATES = [
  { id: 'zone132', name: '132/33 kV zone substation', text: 'Single busbar, two lines, two 60 MVA transformers, outdoor 33 kV yard', o: { title: '132/33 kV zone substation', kv: 132, scheme: 'sbb', lines: 2, txs: 2, mva: 60, lv: 33, lvMode: 'outdoor', lvFeeders: 6, spares: 1 } },
  { id: 'dist66', name: '66/11 kV distribution substation', text: 'Single busbar, two lines, two 30 MVA transformers, indoor 11 kV switchgear', o: { title: '66/11 kV distribution substation', kv: 66, scheme: 'sbb', lines: 2, txs: 2, mva: 30, lv: 11, lvMode: 'indoor', spares: 0 } },
  { id: 'sec132', name: '132 kV sectionalised busbar', text: 'Four lines and two 90 MVA transformers on two bus sections', o: { title: '132 kV sectionalised substation', kv: 132, scheme: 'sbbs', lines: 4, txs: 2, mva: 90, lv: 33, lvMode: 'indoor', spares: 0 } },
  { id: 'dbb150', name: '150/20 kV double busbar', text: 'Four lines, two 100 MVA transformers, coupler between the busbars', o: { title: '150/20 kV substation', kv: 150, scheme: 'dbb', lines: 4, txs: 2, mva: 100, lv: 20, lvMode: 'indoor', spares: 1 } },
  { id: 'mtb220', name: '220 kV main and transfer', text: 'Three lines, two 160 MVA transformers, bypass to the transfer busbar', o: { title: '220/66 kV substation', kv: 220, scheme: 'mtb', lines: 3, txs: 2, mva: 160, lv: 66, lvMode: 'indoor', spares: 0, busType: 'strung' } },
  { id: 'bh400', name: '400 kV breaker and a half', text: 'Three diameters: four lines and two 500 MVA transformers', o: { title: '400/132 kV substation', kv: 400, scheme: 'bh', lines: 4, txs: 2, mva: 500, lv: 132, lvMode: 'none', spares: 1, busType: 'tubular', dsType: 'db' } },
  { id: 'dbb220', name: '220/66 kV double busbar, dead tank', text: 'Four lines, two 160 MVA transformers, dead tank breakers with bushing CTs', o: { title: '220/66 kV substation', kv: 220, scheme: 'dbb', lines: 4, txs: 2, mva: 160, lv: 66, lvMode: 'indoor', spares: 1, cbType: 'cbdt', busType: 'tubular', dsType: 'db' } },
  { id: 'ren132', name: 'Renewable connection 132/33 kV', text: 'One line out, two 100 MVA transformers for a wind or solar farm', o: { title: 'Renewable connection substation', kv: 132, scheme: 'sbb', lines: 1, txs: 2, mva: 100, lv: 33, lvMode: 'indoor', spares: 1 } },
  { id: 'gis150', name: '150/20 kV indoor GIS substation', text: 'Everything under one roof: a GIS hall, a 20 kV switchroom and control rooms, two 60 MVA transformers behind', o: { title: '150/20 kV indoor substation', kv: 150, hvMode: 'indoor', scheme: 'sbbs', lines: 4, txs: 2, mva: 60, lv: 20, lvMode: 'indoor', lvFeeders: 12, spares: 1 } },
];

// The generator repeatedly fits the same equipment before the final
// design goes to the builder. Omit close-up details in these trial layouts.
// Include the fence for shielding. The other trials only need yards and items.
const layoutPlant = d => buildLayout(d, { drawingOnly: true, includeSite: false });
const R2 = v => Math.round(v * 100) / 100;

// Only validated designs leave Quick Builder. Trial placements stay local,
// including when a map search has to try several orders of the bays.
export let lastFit = null;
// The closest design tried when a build was refused (the start dialog's sketch shows where it
// runs out of the plot); null after a build that succeeds or a refusal before any layout
export let lastTrial = null;
/* The reader's turn of the yard in a plot of their own: 0 to 3 quarter turns anticlockwise from
   the way the builder lays it out (busbar east to west, the entrance from the west), or null to
   let the builder choose (o.turn 'auto' or missing, as every design before the option). */
export function turnOf(o) {
  const t = o && o.turn;
  if (t === 'auto' || t == null || t === '' || !isFinite(+t)) return null;
  return ((Math.round(+t / 90) % 4) + 4) % 4;
}

export function generate(input, onValidated) {
  const o = { ...QB_DEFAULTS, ...input, txSize: null, barUp: 0 };
  lastFit = null;
  lastTrial = null;
  /* A refusal says what stops the design and what can help. Land: a larger plot, a smaller
     scheme or fewer future bays. A rule broken inside the arrangement itself (a clearance, a
     footing) is not the land's doing, so the message says a larger plot will not help, how many
     other findings there are, and that another scheme or switchgear choice lays it out differently. */
  const refuse = (fit, reason) => {
    const suggestions = [], land = fit.off || fit.looseGate;
    if (fit.required && land) suggestions.push('Allow about ' + fit.required.join(' × ') + ' m for this arrangement, or select “Sized to fit the design”.');
    else if (o.siteMode === 'fixed' && !fit.note && land) suggestions.push('Enlarge the plot or select “Sized to fit the design”.');
    if (land) {
      // A set line direction fixes which way the yard faces on the plot
      if (o.siteMode === 'fixed' && o._hv) suggestions.push('The sides the circuits cross fix which way the yard faces.');
      else if (o.siteMode === 'fixed' && COMPASS[o.lineFrom] != null) suggestions.push('A set compass point for the lines fixes which way the yard faces.');
      if (o.scheme !== 'sbb') suggestions.push('Try a single busbar if the operating requirements allow it.');
      if (o.spares) suggestions.push('Reduce the number of future bays.');
    } else if (fit.bad) {
      if (fit.bad > 1) suggestions.push(fit.bad === 2 ? 'One more finding stops it too.' : (fit.bad - 1) + ' more findings stop it too.');
      if (o.siteMode === 'fixed') suggestions.push('The plot has room for it, so a larger plot will not help.');
      suggestions.push('Another busbar scheme, disconnector or busbar type may fit.');
    }
    lastFit = { ...fit, ok: false, message: [reason, ...suggestions].join(' ') };
    return null;
  };
  for (const k of ['lines', 'cables', 'txs', 'spares', 'lvFeeders']) o[k] = Math.max(0, Math.min(40, Math.round(+o[k] || 0)));
  // The circuits on the sides of the land, where they are given, in place of the counts
  if (Array.isArray(o.circuits)) {
    if (o.circuits.length > 40) o.circuits = o.circuits.slice(0, 40);
    planCircuits(o);
  } else { delete o._hv; delete o._lv; }
  if (!o.lines && !o.cables && !o.txs) return refuse({}, o._hv ? 'Add an HV line or cable, or a transformer.' : 'Add a line, a cable or a transformer.');
  // An indoor substation: gas-insulated switchgear in a hall, a single busbar (sectionalised or
  // not), its lower voltage switchroom in the same building or no lower voltage side at all
  if (o.hvMode === 'indoor') {
    if (o.lvMode === 'outdoor') o.lvMode = 'indoor';
    if (!(+o.kv >= 33 && +o.kv <= 150)) return refuse({}, 'Indoor GIS is modelled from 33 to 150 kV. Choose an outdoor switchyard.');
    if (o.scheme !== 'sbb' && o.scheme !== 'sbbs') return refuse({}, 'Indoor GIS is modelled with a single busbar, sectionalised or not.');
    if (o.txs && o.lvMode === 'indoor' && !(+o.lv < +o.kv)) return refuse({}, 'The LV switchroom needs a voltage under the HV.');
  } else o.hvMode = 'outdoor';
  if (o.scheme === 'sbbs' && o.lines + o.cables + o.txs < 2)
    return refuse({}, 'A sectionalised busbar needs a bay on each section. Add a circuit or choose a single busbar.');
  if (o.txs && o.lvMode === 'outdoor' && (+o.lv < 33 || +o.lv >= +o.kv))
    return refuse({}, 'An outdoor LV yard needs at least 33 kV and less than the HV. Choose indoor switchgear or no LV side.');
  if (o.scheme === 'ring' && o.txs + o.lines + o.cables > 6)
    return refuse({}, 'A ring takes up to six circuits. Choose a breaker and a half for more.');
  if (o.scheme === 'ring' && o.txs > 3)
    return refuse({}, 'Quick Builder can place up to three transformers on the second side of a ring. Choose a breaker and a half for more.');
  if (o.kv < 66 && (o.dsType === 'pg' || o.scheme === 'mtb'))
    return refuse({}, 'There is no 33 kV pantograph. Choose a centre break, and a scheme without transfer bypasses.');
  if (o.kv < 66 && o.dsType === 'kn') return refuse({}, 'Knee types are made from 72.5 kV. Choose a centre or vertical break.');
  if (o.siteMode === 'fixed') {
    if (o.plot && (!Array.isArray(o.plot.ll) || o.plot.ll.length < 3 ||
        !o.plot.ll.every(p => Array.isArray(p) && Number.isFinite(+p[0]) && Number.isFinite(+p[1]))))
      return refuse({}, 'Redraw the plot as a closed outline.');
    if (!o.plot && (![+o.W,+o.D].every(v => Number.isFinite(v) && v >= 20)))
      return refuse({}, 'Enter a width and depth of at least 20 m.');
  } else delete o.plot;
  const attempt = options => {
    const { d, fit } = candidate(options);
    if (fit.note) return { fit };
    const dn = normalise(d);
    const S = buildLayout(dn, { drawingOnly: true });
    const findings = runChecks(S, dn);
    const blocks = findings.filter(f => f.sev === 'error' || ['overlap','under-plinth','live-near','under-wire'].includes(f.code));
    fit.off = blocks.filter(f => SITE_RULES.has(f.code)).length;
    fit.bad = blocks.length - fit.off;
    fit.ok = !blocks.length && !fit.looseGate;
    // The first passing trial is the design that will be loaded. The preview
    // can use its checked geometry without building every bay again.
    if (fit.ok && typeof onValidated === 'function') onValidated(dn, S);
    // (the towers under a long line are extra: a site that has room for all but them is laid out without)
    const extra = new Set([...dn.items.filter(i => i.type === 'tower'), ...(dn.wires || []).filter(w => w.P && w.P.kind === 'line')].map(i => i.id));
    if (extra.size && blocks.some(f => [f.o, ...(f.ids || [])].some(i => extra.has(i)))) return attempt({ ...options, plainLines: true });
    if (!fit.ok) fit.reason = fit.looseGate ? 'The entrance does not have room for a full gate.' :
      fit.off ? 'The equipment or its required clearance extends beyond the available site.' :
      blocks[0].title + '. ' + blocks[0].text;
    return { d, S, fit, blocks, txSize: !options.txSize && transformerSize(S, blocks), barUp: barUp(blocks, options.barUp) };
  };
  let best = attempt(o);
  // Moving the yard cannot separate two leads attached to the same tank.
  // Retry with room for the open bushings before changing roads or bay order.
  if (best.txSize) {
    o.txSize = best.txSize;
    best = attempt(o);
  }
  // An open knee type short of its room under a busbar: the bars hang higher, a step at a time
  for (let i = 0; i < 5 && best.barUp; i++) {
    const trial = attempt({ ...o, barUp: best.barUp });
    if (trial.fit.note || !trial.fit.ok && trial.fit.off + trial.fit.bad > best.fit.off + best.fit.bad) break;
    o.barUp = best.barUp; best = trial;
  }
  if (best.fit.note) return refuse(best.fit, best.fit.note);
  // A clearance or a footing still short, on land sized to the design: the design takes the room
  // itself (easeUp), a step at a time, each step from what the last one left short. The lightning
  // masts go in once the rest passes, being most of the work of a try.
  if (!best.fit.ok && o.siteMode !== 'fixed') for (let i = 0, ease = null, now = best; i < 8 && !best.fit.ok; i++) {
    const next = easeUp(o, now.S, now.blocks, ease);
    if (!next) break;
    ease = next;
    now = attempt({ ...o, ease, masts: false });
    if (now.fit.ok && o.masts) now = attempt({ ...o, ease });
    if (now.fit.note) break;
    if (now.fit.ok) best = now;
  }
  const tryLayout = alt => {
    const trial = attempt({ ...o, ...alt });
    if (trial.fit.note) return;
    if (trial.fit.ok || trial.fit.off + trial.fit.bad < best.fit.off + best.fit.bad) best = trial;
  };
  // Preserve the requested access. Try a single transformer road, then
  // rank alternative bay orders by the room left on an irregular plot.
  if (!best.fit.ok && o.siteMode === 'fixed' && o.roads && o.ring !== false) tryLayout({ ring: false });
  // A heading that straightens more lines can be too wide for fixed land.
  // Keep all bearings and run the same clearance and gate checks.
  if (!best.fit.ok && o.siteMode === 'fixed' && o._hv && o.hvMode === 'outdoor' && o._alternate != null) {
    const alt = planCircuits({ ...o }, o._alternate);
    tryLayout(alt);
    if (!best.fit.ok && o.roads && o.ring !== false) tryLayout({ ...alt, ring: false });
  }
  if (!best.fit.ok && o.plot && !o.order && o.hvMode === 'outdoor') {
    // A large overhang at a notch can disappear when the longest bays
    // change places. The first layout's overhang cannot rule out a fit.
    const notch = plotNotch(simplify(best.d.site.land));
    if (notch === null && best.fit.room <= -20) { lastTrial = best.d; return refuse(best.fit, best.fit.reason); }
    const orders = isDiam(o) ? ['rev','mid','ends'] : ['rev','z','zr','mid','ends'];
    if (notch > 0 && o.scheme === 'sbb' && o.lines + o.cables >= 2) orders.push('arms');
    const trials = orders.map(order => ({ order, ring: false, compact: notch !== null, notch: order === 'arms' ? notch : 0 }));
    if (notch !== null && o.lvMode === 'indoor' && o.txs && !isDiam(o))
      trials.push({ order: 'z', ring: false, compact: true, switchNearGate: true });
    const ranked = [], seen = new Set();
    for (const alt of trials) {
      const trial = candidate({ ...o, ...alt, masts: false, trenches: false, plainLines: true }, seen);
      if (trial) ranked.push({ alt, room: trial.fit.room });
    }
    for (const { alt } of ranked.sort((a,b) => b.room-a.room).slice(0,2)) {
      tryLayout(alt);
      if (best.fit.ok) break;
    }
  }
  if (!best.fit.ok) { lastTrial = best.d || null; return refuse(best.fit, best.fit.reason); }
  if (o.siteMode === 'fixed') lastFit = best.fit;
  // The fence and its gate as items, and the lighting and the cameras round the yard as it now stands
  lay(best.d);
  placeWatch(best.d, best.S);
  return best.d;
}

// A concave plot has at least one inward corner. Two consecutive
// inward corners span a recess that the line exits can straddle.
function plotNotch(land) {
  const n = land.length;
  const inward = land.map(([x,y], i) => {
    const a = land[(i+n-1)%n], b = land[(i+1)%n];
    return (x-a[0])*(b[1]-y) < (y-a[1])*(b[0]-x);
  });
  if (!inward.some(Boolean)) return null;
  let width = 0;
  land.forEach(([x,y], i) => {
    const j = (i+1)%n;
    if (inward[i] && inward[j]) width = Math.max(width, Math.hypot(land[j][0]-x, land[j][1]-y));
  });
  return width;
}

// 33 kV switchyard plan and section A–A. Use the drawing's phase centres,
// bay module and line beam level. A larger item or clearance takes priority.
const rack33 = { W: 6.45, p: 1.5, bp: 1.5, spanZ: 8, pitch: 2.5 };

/* The figures a yard is sized to past its voltage's defaults (y.fig), as the builder sizes its
   own: o.scheme, o.lines (it has a line bay), o.txs and o.lvMode, o.lv (an outdoor 33 kV yard
   beyond its transformers). */
export function yardFigures(y, o) {
  const c0 = classOf(y.kv);
  // Each double-bus feeder has a third row of post insulators beside
  // the two selector banks. Leave a phase gap to the next lane and an
  // earth gap to the steel on the column grid.
  if (c0.kv === 33) Object.assign(y.fig, rack33);
  // A breaker and a half diameter's take-off portals stand on its edges, their legs' footings
  // (1.06 m) 200 mm clear of the outer disconnector poles' (0.82 m, 2.12 m off the centre line)
  if (c0.kv === 33 && isDiam(o)) y.fig.W = 6.55;
  const sf = safety(y);
  if (o.scheme === 'dbb') {
    // The selector posts stand offset from a phase: the next phase is clear of them by N, and their
    // footings (0.7 m) 200 mm clear of that phase's disconnector footing (up to 0.9 m at 33 kV)
    const offset = selectorOffset(sf);
    y.fig.p = Math.max(c0.p, R2(offset + Math.max(sf.Npp / 1000 + 0.6, 0.35 + 0.2 + 0.45)));
    y.fig.W = Math.max(c0.W, Math.ceil(2 * (y.fig.p + offset + sf.N / 1000 + 2)));
  }
  // The line trap's outer grading ring must clear the gantry column.
  if (o.lines && c0.kv >= 220 && !isDiam(o)) {
    const c = figs(y), trap = resolveParams(DEFS.lt, {}, c);
    const width = 2 * (c.p + sf.N / 1000) + gantryCw(c.Um) + trap.coilD + 0.2;
    if (width > c.W) y.fig.W = Math.ceil(width * 10) / 10;
  }
  if (o.ease && o.ease.p) {
    const c = figs(y);
    y.fig.p = R2(c.p + o.ease.p); y.fig.W = R2(c.W + 3 * o.ease.p);
  }
  // Align the LV incomers with the transformer axes. For example two
  // 6.45 m feeder modules sit across one 12.9 m transformer bay.
  if (o.txs && o.lvMode === 'outdoor' && +o.lv === 33) {
    const W = y.fig.W || c0.W;
    y.fig.W = Math.max(W, R2(Math.round(W / rack33.W) * rack33.W));
  }
  // Keep the tubular bus supports on the column grid. Size the tube for
  // a full bay rather than putting a steel standard in a phase lane.
  if (y.busType === 'tubular') y.fig.tube = Math.max(c0.tube, Math.ceil((y.fig.W || c0.W) / 85 * 100) / 100);
}
/* An outdoor lower voltage yard beyond the transformers: its bays a whole fraction of the yard
   above's bay width W, so its incomers line up with the transformers. */
export function lvFigures(lv, W) {
  const cl = classOf(lv.kv);
  const m = Math.max(1, Math.floor((W + 1e-6) / (cl.kv === 33 ? rack33.W : cl.W))), Wl = R2(W / m);
  if (cl.kv === 33) Object.assign(lv.fig, rack33);
  lv.fig.W = Wl;
  if (lv.busType === 'tubular') lv.fig.tube = Math.max(cl.tube, Math.ceil(Wl / 85 * 100) / 100);
  return Wl;
}

function candidate(o, seen) {
  // How the transformers connect: open bushings or a cable on the HV side; on the LV side a cable
  // box to 36 kV and open bushings above (auto), or either one throughout
  o.hvConn = o.hvConn === 'cable' ? 'cable' : 'bush';
  o.lvConn = o.lvConn === 'cable' || o.lvConn === 'bush' ? o.lvConn : 'auto';
  if (o.hvMode === 'indoor') return candidateIndoor(o);
  const d = bareDesign();
  d.meta.title = o.title || 'New substation';
  d.meta.date = today();
  const c0 = classOf(+o.kv || 132);
  const y = newYard(d, c0.kv, { scheme: o.scheme, busType: o.busType, dsType: o.dsType, x: 0, y: 0, name: c0.kv + ' kV switchyard' });
  d.yards.push(y);
  yardFigures(y, o);
  const up = o.barUp + (o.ease ? o.ease.bar : 0);
  if (up) y.fig.busZ = R2(c0.busZ + up);
  const sf = safety(y);
  const c = figs(y);
  const ctx = { d, o, y, c, sf, items: [], walls: [], earthing: vectorOf(o, c0.kv).earth };

  if (isDiam(o)) buildBH(ctx); else buildBays(ctx);
  // On a symmetric yard several orderings give the same columns. Catch
  // duplicates before laying out the plant, roads and plot for each one.
  if (seen) {
    const sig = y.bays.map(b => b.name + '@' + b.col).join() + (o.switchNearGate ? '@gate' : '');
    if (seen.has(sig)) return null;
    seen.add(sig);
  }
  placeTransformers(ctx);
  if (o.txs > 0 && o.lvMode === 'outdoor') buildLV(ctx);
  for (const yard of d.yards) sizeSwitchgear(yard, null, o.ease);
  placeSecondary(ctx);
  fitSite(ctx);
  assignEntries(d, o);
  const fit = ctx.fit || {};
  if (o.roads && o.ring === false) fit.oneRoad = true;
  if (o.order) fit.order = o.order;
  return { d, fit };
}

function sizeSwitchgear(y, only, ease) {
  const c = figs(y), sf = safety(y);
  for (const bay of y.bays) if (!only || only(bay)) for (const el of bay.eq) {
    // On the wider collector pitch, a compact dead tank would pull the
    // outer jumpers back into the neighbouring phase's collector.
    if (el.type === 'cbdt' && y.scheme === 'dbb') el.P.frame = 'pole';
    if (ease && ease.pg && el.type === 'ds') {
      const P = resolveParams(DEFS.ds, el.P, c);
      if (P.variant === 'pg') el.P.insH = R2(P.insH + ease.pg);
    }
    if (el.type === 'sa') {
      const h = resolveParams(DEFS.sa, el.P, c).h;
      // The terminal sits 0.36 m above the housing height and the steel
      // ends 0.03 m below the pedestal top. Allow for a rigid jumper too.
      // The flexible lead down to a cable sealing end fans out into a
      // quad bundle. Its lower pair runs below the jumper centre line.
      const drop = bundleN(c.Um) === 4 && bay.eq.some(e => e.type === 'cse') ? BUNDLE_SP / 2 : 0;
      const min = sf.N / 1000 + Math.max(c.cond + drop - 0.30, jumperRadius(c) - 0.39);
      if (h < min) el.P.h = Math.ceil(min * 100) / 100;
    }
  }
}

// An indoor substation (indoorStation): the higher voltage board in its hall, the rest round it
function candidateIndoor(o) {
  o.hvConn = 'cable';
  const d = bareDesign();
  d.meta.title = o.title || 'New substation';
  d.meta.date = today();
  const c0 = yardClass(+o.kv || 150);
  const y = newYard(d, c0.kv, { scheme: o.scheme === 'sbbs' ? 'sbbs' : 'sbb', x: 0, y: 0, name: c0.kv + ' kV gas-insulated switchgear' });
  y.SI = 0;
  y.indoor = c0.Um > 24 ? 'gis' : 'mc';
  if (y.indoor === 'mc') y.name = c0.kv + ' kV indoor switchgear';
  d.yards.push(y);
  const c = figs(y), sf = safety(y);
  const ctx = { d, o, y, c, sf, items: [], walls: [], earthing: vectorOf(o, c0.kv).earth, inHV: true };
  hvBoard(ctx);
  indoorStation(ctx);
  fitSite(ctx);
  const fit = ctx.fit || {};
  if (o.roads && o.ring === false) fit.oneRoad = true;
  return { d, fit };
}

/* ---- Spacing ----------------------------------------------------------------------------- */
// The line's voltage transformer: a CVT from 72.5 kV (IEC 61869-5; none is made below), with the
// carrier accessories on the phases a line trap couples from 220 kV; an inductive VT below
const lineVT = c => c.Um >= 72.5 ? { type: 'cvt', desig: 'T5', P: c.kv >= 220 ? { hf: 'L1L2' } : {} } : { type: 'vt', desig: 'T5' };
export function lenOf(c, type, P) { const defn = DEFS[type], R = resolveParams(defn, P || {}, c); return defn.len ? defn.len(R, c) : 1; }
const Nof = c => { const n = clearanceN(c.Um, c.LI, c.SI, c.clr); return { N: n.pe / 1000, Npp: n.pp / 1000 }; };
/* Centre to centre of two neighbours along a bay: the yard's equipment pitch, and never less than
   a working clearance between them (N plus room to stand) so one can be made dead and worked on
   with the other live. Line side shunt equipment closes up a little. */
export function gap(c, a, b) {
  const shunt = t => ['cvt', 'vt', 'sa', 'es'].includes(t.type) || t.type === 'gantry' || t.type === 'cse';
  const base = c.kv === 33 ? ([a,b].some(e => ['cb','cbdt','gantry'].includes(e.type)) ? 2.5 : 2) :
    shunt(a) && shunt(b) ? 0.8 * c.pitch : shunt(a) || shunt(b) ? 0.85 * c.pitch : c.pitch;
  return Math.max(base, (lenOf(c, a.type, a.P) + lenOf(c, b.type, b.P)) / 2 + Math.max(1.5, Nof(c).N + 0.75));
}
/* A bus disconnector stands on the diagonal under its busbar, each pole's busbar side terminal
   right under its own phase (layout.js sets the poles out). Its centre (the middle pole) sits
   half a pole from the busbar's centre line, a pantograph right under it. */
export function dsHalf(c, P) { return P && P.variant === 'pg' ? 0 : (lenOf(c, 'ds', P) - 0.9) / 2 + 0.34 + (c.busType === 'stacked' ? c.bp : 0); }
// The busbar's own steel across the bay: portal legs (wire busbars) or support columns (tubular)
function busSteel(c) {
  const { N } = Nof(c), cw = Math.min(1.2, 0.55 + 0.0014 * c.Um);
  return { x: c.busType === 'stacked' ? c.arm : c.busType === 'rack' ? c.bp : c.bp + (c.busType === 'tubular' ? 0.7 : Math.max(1.8, N + cw / 2 + 0.5)), cw, N };
}
/* From a busbar's centre line to the centre of the first equipment (length len) past it: clear
   of the diagonal disconnector's poles by the working clearance, and of the busbar's legs or
   columns in plan by N to their steel. */
export function busClear(c, len, P) {
  const s = busSteel(c), reach = P && P.variant === 'pg' ? 1.2 : lenOf(c, 'ds', P);
  return Math.max(c.bp + reach + Math.max(1.5, s.N + 0.75), s.x + s.cw / 2 + s.N + 0.3) + len / 2;
}
/* Lay a run of equipment out from x0: each entry { type, P, ...extra }, spaced by gap(). A run
   that starts with a disconnector tied to a busbar (it has a bus key) starts at that busbar's
   centre line x0: the disconnector on the diagonal under it, the next item clear of its poles
   and of the busbar's steel. */
export function run(d, c, x0, list) {
  const out = [];
  let x = x0, prev = null, busAt = null;
  for (const e of list) {
    const { type, P, ...extra } = e;
    if (!prev) { if (type === 'ds' && 'bus' in e) { busAt = x0; x = x0 + dsHalf(c, P); } }
    else if (busAt != null && out.length === 1) x = Math.max(x + gap(c, prev, e), busAt + busClear(c, lenOf(c, type, P), prev.P));
    else x += gap(c, prev, e);
    out.push(newEl(d, type, x, Object.assign({ P: P || {} }, extra)));
    prev = e;
  }
  return out;
}
export function legOff(c, sf) { const cw = Math.min(1.2, 0.55 + 0.0014 * c.Um); return Math.max(1.8, sf.N / 1000 + cw / 2 + 0.5); }
function dsLen(c, variant) { return lenOf(c, 'ds', variant ? { variant } : {}); }

// A tubular busbar runs into its bus section (layout.js tubeEnd): the section's disconnector stands
// past the tube's end and N clear of its end support
function pastTube(c, sf) { const t = tubeEnd(c, sf); return Math.max(R2(t.end + 0.15), R2(t.sup + t.hw + sf.N / 1000 + 0.1)); }

/* A bus section across a single busbar, the breaker between its two disconnectors along the
   busbar: how many columns it takes and where its pieces stand from its first column's edge.
   cut: the busbar is sectioned (a disconnector whose blade would swing within N of the next
   phase there opens upward instead). Gives { span, list: [{ type, x, desig, P, end }] }, end
   on the second section's disconnector. */
export function sectionRun(c, sf, dsType, busType, cbT, cut = true, more = 0) {
  const Np = sf.Npp / 1000, pg = dsType === 'pg';
  let variant = pg ? 'cb' : dsType;
  if (cut) {
    const b = bladeReach(resolveParams(DEFS.ds, { variant }, c), c);
    if (c.bp - Math.max(b.reach, b.halfW) - b.halfW < Np - 0.005) variant = 'vb';
  }
  const pitch = gap(c, { type: 'ds', P: { variant } }, { type: cbT });
  /* Each section disconnector stands in from its end of the section, where the strung busbar is
     dead ended and its slack riser drops to the disconnector: far enough in that the riser keeps N
     phase to phase from the last bay's droppers on that side (0.8 m, up to N less 1.6 m). */
  const end = R2(Math.max(0.8, R2(Np - 1.6), cut && (busType === 'tubular' || busType === 'rack') ? pastTube(c, sf) : 0) + more);
  const span = Math.ceil((dsLen(c, variant) + 2 * end + 2 * pitch) / c.W);
  const L = span * c.W, ql = dsLen(c, variant), P = () => variant !== dsType ? { variant } : {};
  return { span, variant, list: [
    { type: 'ds', x: R2(ql / 2 + end), desig: 'Q1', P: P() },
    { type: cbT, x: R2(L / 2), desig: 'Q0' },
    { type: 'ds', x: R2(L - ql / 2 - end), desig: 'Q2', P: P(), end: true },
  ] };
}

/* A bay at an end of its busbar, in line with it (bay.end): its bus disconnector past the busbar's
   end as a bus section's stands past its busbars' (sectionRun: clear of a strung busbar's end
   portal and its strings, of a tube's end and N from its last support), each next piece a working
   clearance on (gap). x from the busbar's end; list as for run, its bus disconnector first. */
export function endGap(c, sf, busType) {
  const N = sf.N / 1000, base = Math.max(0.8, R2(sf.Npp / 1000 - 1.6));
  if (busType !== 'tubular' && busType !== 'rack') return R2(base + 0.4);
  // (the tube runs on past the last column and its last support stands set in from its end, as at
  // a bus section: layout.js tubeFreeEnd)
  const t = tubeFreeEnd(c, sf);
  return R2(Math.max(base, 0.15, t.sup + t.hw + N + 0.1));
}
export function endRun(d, c, sf, busType, list, more = 0) {
  const out = [];
  let x = 0, prev = null;
  for (const e of list) {
    const { type, P, ...extra } = e;
    x = prev ? x + gap(c, prev, e) : lenOf(c, type, P) / 2 + endGap(c, sf, busType) + more;
    out.push(newEl(d, type, x, Object.assign({ P: P || {} }, extra)));
    prev = e;
  }
  return out;
}

/* Where the second busbar of a double busbar or a main and transfer scheme stands from the first
   (across the busbars, positive: a transfer busbar is behind the main one, at -S2), and where a
   bus coupler's breaker and CT stand between them. */
export function busSpacing(c, sf, scheme, dsType, cbT) {
  const lo = legOff(c, sf), Np = sf.Npp / 1000, withCT = cbT === 'cb';
  const dsP = dsType === 'pg' ? { variant: 'pg' } : {};
  const cplCB = R2(busClear(c, lenOf(c, cbT), dsP)), cplCT = R2(cplCB + gap(c, { type: cbT }, { type: 'ct' }));
  let S2 = 0;
  if (scheme === 'dbb') {
    // The coupler sits between the busbars, and a feeder's disconnector under the far busbar
    // stays clear of the near one's steel: their spacing fits both
    const end = withCT ? cplCT + lenOf(c, 'ct') / 2 : cplCB + lenOf(c, cbT) / 2;
    S2 = R2(Math.max(2 * c.bp + 2 * lo + 1, end + busClear(c, 0, dsP), 2 * busClear(c, 0, dsP)));
  }
  // The transfer busbar behind the main one, its bypass pantographs right under it
  if (scheme === 'mtb') S2 = R2(Math.max(2 * c.bp + 2 * lo + 1, 2 * (c.bp + Np + dsLen(c, 'cb') / 2 + 0.6), busClear(c, 0, dsP) + c.bp + lo + 1.5));
  return { S2, cplCB, cplCT, dsP, half: dsHalf(c, dsP) };
}

/* ---- Single, sectionalised, double and main-and-transfer busbars ------------------------- */
function buildBays(ctx) {
  const { d, o, y, c, sf } = ctx;
  const S = o.scheme, lo = legOff(c, sf), Np = sf.Npp / 1000;
  const cbT = o.cbType === 'cbdt' ? 'cbdt' : 'cb', withCT = cbT === 'cb';
  const pg = o.dsType === 'pg';
  let S2 = 0;
  // Busbars
  // The coupler's breaker and CT between the busbars, clear of both busbars' disconnectors
  const SP = busSpacing(c, sf, S, o.dsType, cbT), { dsP, half, cplCB, cplCT } = SP;
  S2 = SP.S2;

  // Bays: lines and cables on +1, transformers on -1 (all on +1 with a transfer busbar)
  const north = [], south = [];
  if (o._hv) {
    // (the circuits on the sides of the land, each its own way, in the order planCircuits sorted)
    let nl = 0, nc = 0;
    for (const h of o._hv) north.push({ kind: h.kind, n: h.kind === 'line' ? ++nl : ++nc, cir: h });
  } else {
    for (let i = 0; i < o.lines; i++) north.push({ kind: 'line', n: i + 1 });
    for (let i = 0; i < o.cables; i++) north.push({ kind: 'cable', n: i + 1 });
  }
  // Where each comes from or goes: left ones to the start of the busbars, right ones to the end,
  // opposite ones across the busbars (on the transformers' side)
  if (wantsDirs(o)) {
    const dirs = o._hv ? north.map(b => b.cir.dir) : lineDirs(o.lineOut, north.length);
    // A transfer busbar holds the far side, and indoor switchgear stands in one hall: there an
    // opposite line keeps its bay with the others and turns round the yard (Check warns of it)
    const flip = S !== 'mtb' && o.hvMode !== 'indoor';
    // (a cable is buried, so it leaves with the others and runs round under the ground)
    north.forEach((b, i) => { b.dir = dirs[i]; if (b.dir === 'o' && flip && b.kind === 'line') b.side = -1; });
    north.sort((a, b) => DIR_RANK[a.dir] - DIR_RANK[b.dir]);
  }
  // (the opposite ones stand first along the busbars, before any transformer: see DIR_RANK)
  const across = north.filter(b => b.dir === 'o' && b.side === -1);
  if (across.length) north.splice(0, north.length, ...north.filter(b => !across.includes(b)));
  // Reserve each straight exit for an overhead line before a buried cable.
  // Among like circuits use the one furthest from the main side. Each section
  // keeps a working bay across it, including lines on the transformer side.
  const atEnds = [];
  if (wantsDirs(o) && single(S)) {
    const room = north.length + across.length + o.txs - (S === 'sbbs' ? 2 : 1);
    for (const end of [-1, 1]) {
      const list = north.filter(b => b.dir === (end < 0 ? 'l' : 'r'));
      const pick = list.sort((a, b) => lineFirst(a, b) || end * ((b.cir?.al ?? b.n) - (a.cir?.al ?? a.n)))[0];
      if (pick) atEnds.push(pick);
    }
    if (atEnds.length > room) atEnds.sort(lineFirst).splice(Math.max(0, room));
    for (const b of atEnds) b.end = b.dir === 'l' ? -1 : 1;
    if (atEnds.length) north.splice(0, north.length, ...north.filter(b => !atEnds.includes(b)));
  }
  const txSide = S === 'mtb' ? 1 : -1;
  const txs = [];
  for (let i = 0; i < o.txs; i++) txs.push({ kind: 'tx', n: i + 1 });
  for (let i = 0; i < o.spares; i++) (north.length <= txs.length ? north : south).push({ kind: 'spare', n: i + 1 });

  // Transformer column step: bunds and fire separation
  const step = txStep(ctx);
  ctx.txStep = step;
  const arrange = (N, T) => {
    // Alternate a northern bay and a transformer, keeping transformers step columns apart
    const cols = [];
    let ni = 0, ti = 0, lastT = -99;
    while (ni < N.length || ti < T.length) {
      const i = cols.length;
      const canT = ti < T.length && i - lastT >= step;
      const wantT = canT && (ni >= N.length || (cols.length && cols[cols.length - 1].side > 0) || ti * (N.length + 1) <= ni * (T.length + 1));
      if (wantT) { cols.push(Object.assign({ side: txSide }, T[ti++])); lastT = i; }
      else if (ni < N.length) cols.push(Object.assign({ side: 1 }, N[ni++]));
      else cols.push(null);   // a gap to keep transformers apart
    }
    return cols;
  };
  /* The order along the busbar (o.order, tried by the Quick Builder when a drawn plot is tight):
     alt, a transformer between the other bays (the usual); z, the lines at one end and the
     transformers at the other, so the long bays on each side take the deep part of the plot; mid
     and ends, the transformers in the middle or at both ends; rev and zr, alt and z the other way
     round. A sectionalised busbar keeps its transformers on both sections.                     */
  // Pair line exits at the outer ends. Put the transformer delivery
  // row beside the central coupler, keeping the circuit numbers in order.
  // A transfer busbar puts the lines on the transformers' side: with an outdoor LV yard beyond the
  // transformers, or a transformer wider than its column (its bund would stand in the next line
  // bay), the lines go to one end and the transformers to the other, the transfer coupler between
  // them, so no line leaves over the LV yard (buildLV fills its columns away from the lines).
  const ord = o.order || (S === 'dbb' ? 'mid' : S === 'mtb' && o.txs > 0 && o.lines + o.cables > 0 && (o.lvMode === 'outdoor' || step > 1) ? 'z' : 'alt');
  const grp = (N, T) => {
    // the bays on their own, then the transformers, step columns apart
    const cols = N.map(b => Object.assign({ side: 1 }, b));
    T.forEach((t, i) => { if (i) for (let g = 1; g < step; g++) cols.push(null); cols.push(Object.assign({ side: txSide }, t)); });
    return cols;
  };
  const rgrp = (N, T) => { const g = grp(N, T); return g.reverse(); };
  let cols;
  const southSp = south;
  // Fit the section breaker and both disconnectors before allocating
  // columns. This also covers a reversed lineup on a mapped plot.
  // The section's disconnectors stand along the busbar, their phases at its spacing bp, closer
  // than a bay's: a blade that would swing within N of the next phase there opens upward instead
  const SR = sectionRun(c, sf, o.dsType, y.busType, cbT, S === 'sbbs', o.ease ? o.ease.sec : 0), sectionSpan = SR.span;
  if (S === 'sbbs' || S === 'dbb' || S === 'mtb') {
    const half = a => [a.slice(0, Math.ceil(a.length / 2)), a.slice(Math.ceil(a.length / 2))];
    const [nA, nB] = half(north);
    const split = ord === 'mid' || (S === 'sbbs' && txs.length === 1 && !nB.some(b => b.kind !== 'spare')) ? Math.floor(txs.length / 2) : Math.ceil(txs.length / 2);
    const tA = txs.slice(0, split), tB = txs.slice(split);
    const mid = S === 'sbbs' ? [{ kind: 'section' }] : [{ kind: S === 'dbb' ? 'coupler' : 'tcoupler', side: 1 }];
    if ((ord === 'z' || ord === 'zr') && S !== 'sbbs') cols = grp(north, []).concat(mid, grp([], txs));
    else if (ord === 'z' || ord === 'zr') cols = grp(nA, tA).concat(mid, grp(nB, tB));
    else if (ord === 'mid') cols = grp(nA, tA).concat(mid, grp([], tB), grp(nB, []));
    else if (ord === 'ends') cols = rgrp(nA, tA).concat(mid, grp(nB, tB));
    else cols = arrange(nA, tA).concat(mid, arrange(nB, tB));
  } else if (ord === 'arms' && o.notch > 0) {
    // Split the outgoing bays between the arms, longest first at the
    // outer ends. Keep the continuous bus in the base of the U, adding
    // empty spans when the transformer row is narrower than the recess.
    const exits = north.filter(b => b.kind !== 'spare');
    const left = exits.filter((_, i) => i % 2 === 0);
    const right = exits.filter((_, i) => i % 2 === 1).reverse();
    const middle = grp(north.filter(b => b.kind === 'spare'), txs);
    const span = Math.ceil((o.notch + 2 * (d.site.fence + sf.E / 1000 + 3)) / c.W);
    const extra = Math.max(0, Math.min(12, span - middle.length));
    const pad = Array(extra).fill(null), split = Math.floor(extra / 2);
    cols = grp(left, []).concat(pad.slice(0, split), middle, pad.slice(split), grp(right, []));
  } else if (ord === 'z' || ord === 'zr') cols = grp(north, txs);
  else if (ord === 'mid' || ord === 'ends') {
    const half = a => [a.slice(0, Math.ceil(a.length / 2)), a.slice(Math.ceil(a.length / 2))], [nA, nB] = half(north);
    cols = ord === 'mid' ? grp(nA, txs).concat(nB.map(b => Object.assign({ side: 1 }, b))) : rgrp([], txs.slice(0, Math.ceil(txs.length / 2))).concat(north.map(b => Object.assign({ side: 1 }, b)), grp([], txs.slice(Math.ceil(txs.length / 2))));
  } else cols = arrange(north, txs);
  for (const sp of southSp) cols.push(Object.assign({ side: -1 }, sp));
  while (cols.length && cols[cols.length - 1] === null) cols.pop();
  while (cols.length && cols[0] === null) cols.shift();
  if (ord === 'rev' || ord === 'zr') cols.reverse();
  if (across.length) {
    // Keep the first transformer a column step from the opposite lines, as from another transformer
    const t0 = cols.findIndex(v => v && v.side === -1);
    const pad = t0 < 0 ? 0 : Math.max(0, step - 1 - t0);
    cols.unshift(...across.map(b => Object.assign({}, b, { side: -1 })), ...Array(pad).fill(null));
  }

  if (S === 'sbbs') {
    // Opposite lines precede the other bays. If that put the section
    // breaker last, keep the last working circuit on the second section.
    const section = cols.findIndex(v => v?.kind === 'section');
    if (across.length && !cols.slice(section + 1).some(v => v && v.kind !== 'spare')) {
      const last = cols.findLastIndex(v => v && v.kind !== 'spare' && v.kind !== 'section');
      if (last > 0) {
        const [breaker] = cols.splice(section, 1);
        cols.splice(last, 0, breaker);
      }
    }
    const k = cols.findIndex(v => v?.kind === 'section');
    cols.splice(k + 1, 0, ...Array(sectionSpan - 1).fill(null));
  }
  // Busbars, now the columns are known
  if (S === 'sbbs') {
    const k = cols.findIndex(v => v && v.kind === 'section'), span = sectionSpan;
    y.buses.push({ id: 'u1', name: 'Bus section 1', s: 0, to: k - 1 }, { id: 'u2', name: 'Bus section 2', s: 0, from: k + span });
  } else if (S === 'dbb') y.buses.push({ id: 'u1', name: 'Bus 1', s: 0 }, { id: 'u2', name: 'Bus 2', s: S2 });
  else if (S === 'mtb') y.buses.push({ id: 'u1', name: 'Main bus', s: 0 }, { id: 'u2', name: 'Transfer bus', s: -S2 });
  else y.buses.push({ id: 'u1', name: 'Main bus', s: 0 });

  const busOf = col => S === 'sbbs' ? (col < cols.findIndex(v => v && v.kind === 'section') ? 'u1' : 'u2') : 'u1';
  const names = { line: 'Line', cable: 'Cable', tx: 'Transformer', spare: 'Future bay' };
  // A feeder's run from its breaker outward
  const feederRun = kind => {
    const list = [{ type: cbT, desig: 'Q0' }].concat(
      kind === 'tx' && c.kv === 33 ? [lineVT(c)] : [], withCT ? [{ type: 'ct', desig: 'T1' }] : []);
    // A line trap from 220 kV on the two coupled phases, the CVTs there carrying the carrier
    // accessories; CVTs are made from 72.5 kV, an inductive VT below
    if (kind === 'line') list.push({ type: 'ds', desig: 'Q9', P: { variant: pg ? 'cb' : o.dsType, es: 'b' } }, ...(c.kv >= 220 ? [{ type: 'lt', desig: 'L1', P: { mount: 'post', phases: 'L1L2' } }] : []), lineVT(c), { type: 'sa', desig: 'F1' }, { type: 'gantry', desig: 'G1' });
    else if (kind === 'cable') list.push({ type: 'ds', desig: 'Q9', P: { variant: pg ? 'cb' : o.dsType, es: 'b' } }, { type: 'sa', desig: 'F1' }, { type: 'cse', desig: 'X1' });
    else if (kind === 'tx') list.push({ type: 'sa', desig: 'F1' }, ...(o.hvConn === 'cable' ? [{ type: 'cse', desig: 'X1' }] : []));
    return list;
  };
  cols.forEach((b, col) => {
    if (!b) return;
    if (b.kind === 'section') {
      const eq = SR.list.map(e => newEl(d, e.type, e.x, e.type === 'ds' ? { bus: e.end ? 'u2' : 'u1', desig: e.desig, P: e.P } : { desig: e.desig }));
      y.bays.push({ id: 'b' + col, name: 'Bus section', kind: 'coupler', col, side: 1, inline: true, bus: 'u1', span: sectionSpan, eq });
      return;
    }
    const side = b.side || 1;
    const bay = { id: 'b' + col, name: b.kind === 'coupler' ? 'Bus coupler' : b.kind === 'tcoupler' ? 'Transfer coupler' : names[b.kind] + ' ' + b.n, kind: b.kind === 'tcoupler' ? 'coupler' : b.kind, col, side, eq: [] };
    if (b.kind === 'spare') { y.bays.push(bay); return; }
    // Bus disconnectors, from the back of the bay forward
    const bx = { u1: 0, u2: side * (S === 'mtb' ? -S2 : S2) };
    const busDs = (bus, x, desig, extra = {}) => newEl(d, 'ds', R2(x), Object.assign({ bus, desig, P: pg ? { variant: 'pg' } : {} }, extra));
    let front = 0;   // where the feeder's own equipment starts
    const eq = bay.eq;
    if (b.kind === 'coupler') {
      // Q1 on the diagonal under bus 1, breaker and CT between the busbars, Q2 under bus 2
      eq.push(busDs('u1', half, 'Q1'), newEl(d, cbT, cplCB, { desig: 'Q0' }));
      if (withCT) eq.push(newEl(d, 'ct', cplCT, { desig: 'T1' }));
      eq.push(busDs('u2', S2 - half, 'Q2', pg ? { rot: 180 } : {}));
      y.bays.push(bay); return;
    }
    // Bus disconnectors on the diagonal under their busbars, the circuit running out past them
    if (S === 'dbb') {
      if (side > 0) { eq.push(busDs('u1', half, 'Q1')); eq.push(busDs('u2', S2 + half, 'Q2')); front = S2; }
      else { eq.push(busDs('u2', -S2 + half, 'Q2')); eq.push(busDs('u1', half, 'Q1')); front = 0; }
    } else eq.push(busDs(S === 'sbbs' ? busOf(col) : 'u1', half, 'Q1'));
    // A feeder selects one bus. Closing both would parallel the buses
    // through every feeder, bypassing the coupler breaker.
    if (S === 'dbb') eq.find(e => e.bus === (col % 2 ? 'u1' : 'u2')).P.state = 'open';
    // The feeder's run outward
    const list = feederRun(b.kind);
    const x0 = front + busClear(c, lenOf(c, list[0].type, list[0].P), dsP);
    const out = run(d, c, x0, list);
    eq.push(...out);
    if (S === 'mtb' && b.kind !== 'coupler') {
      // Bypass from the transfer busbar to the line side, by a span over the main busbar: a
      // pantograph under the transfer busbar, the span's downleads on its side terminals
      const src = out.find(e => e.desig === 'Q9') || out.find(e => e.type === 'ct') || out.find(e => e.type === cbT);
      eq.push(newEl(d, 'ds', R2(-S2), { bus: 'u2', desig: 'Q7', link: { from: src.id }, P: { variant: 'pg', state: 'open' } }));
    }
    if (b.kind === 'tx') { bay.feeds = { item: null, w: 'hv' }; bay._tx = b.n; }
    if (b.dir) {
      const end = out.find(e => e.type === 'gantry' || e.type === 'cse');
      // (a circuit's end keeps its side; the ones whose bay faces it, coming in or across the busbars, turn the design)
      if (end) { end._dir = b.dir; if (b.cir) { end._bear = b.cir.bear; if (b.dir === 'in' || (b.dir === 'o' && side < 0)) end._face = 1; } }
    }
    y.bays.push(bay);
  });
  // The circuits at the busbars' ends: before the first section, past the last. Each bus
  // disconnector a centre break (a pantograph needs a busbar over it); its end faces its side.
  const nCol = cols.length;
  for (const b of atEnds) {
    const bus = S === 'sbbs' && b.end > 0 ? 'u2' : 'u1';
    const eq = endRun(d, c, sf, y.busType, [{ type: 'ds', bus, desig: 'Q1', P: pg ? { variant: 'cb' } : {} }, ...feederRun(b.kind)], o.ease ? o.ease.sec : 0);
    const end = eq.find(e => e.type === 'gantry' || e.type === 'cse');
    if (end) { end._dir = b.dir; if (b.cir) tagEnd(eq, b.cir, true); }
    y.bays[b.end < 0 ? 'unshift' : 'push']({ id: b.end < 0 ? 'bs' : 'be', name: names[b.kind] + ' ' + b.n, kind: b.kind, col: b.end < 0 ? -1 : nCol, side: 1, end: b.end, bus, eq });
  }
  // Transfer coupler: Q1 on the main bus, breaker out front, Q2 to the transfer bus by a span
  for (const bay of y.bays) if (bay.name === 'Transfer coupler') {
    const list = run(d, c, 0, [{ type: 'ds', bus: 'u1', desig: 'Q1', P: pg ? { variant: 'pg' } : {} }, { type: cbT, desig: 'Q0' }].concat(withCT ? [{ type: 'ct', desig: 'T1' }] : []));
    bay.eq = list.concat([newEl(d, 'ds', R2(-S2), { bus: 'u2', desig: 'Q2', link: { from: list[list.length - 1].id }, P: { variant: 'pg' } })]);
  }
  // The bypass spans run from the line side over the main busbar to beyond the transfer
  // busbar's steel: high enough to clear both
  if (S === 'mtb') {
    const far = Math.max(0, ...y.bays.flatMap(b => b.eq.filter(e => e.desig === 'Q9' || e.desig === 'T1').map(e => e.x)));
    raiseSpan(y, c, sf, far + S2 + c.bp + lo + 4);
  }
}

/* High-level spans cross a busbar: keep the phase to phase clearance over its conductors and N
   over its portals, with the sag of a span of length L. */
export function raiseSpan(y, c, sf, L) {
  const strung = y.busType !== 'tubular' && y.busType !== 'rack';
  const need = Math.max(c.busZ + sf.Npp / 1000, (strung ? c.busZ + 1.9 + 0.3 : c.busZ + 0.2) + sf.N / 1000) + 0.03 * L + 0.55 + 0.5;
  if (need > c.spanZ) { y.fig.spanZ = Math.ceil(need * 2) / 2; c.spanZ = y.fig.spanZ; }
}

/* ---- Breaker and a half ------------------------------------------------------------------ */
// The run of a diameter from bus 1 (x = 0) to bus 2 (x = Ld), and where its circuits leave.
function diameterGeom(c, sf, o) {
  const lo = legOff(c, sf), pg = o.dsType === 'pg', cbT = o.cbType === 'cbdt' ? 'cbdt' : 'cb', withCT = cbT === 'cb', nb = o.nb || breakersOf(o);
  const dsP = pg ? { variant: 'cb' } : {}, busP = pg ? { variant: 'pg' } : {};
  // (each breaker with a disconnector either side; the last one's outer disconnector is bus 2's)
  const seq = [];
  for (let k = 1; k <= nb; k++) seq.push(['ds', 'Q' + k + '1'], [cbT, 'Q0' + k], ...(withCT ? [['ct', 'T1' + k]] : []), ...(k < nb ? [['ds', 'Q' + k + '2']] : []));
  // Q11 on the diagonal under bus 1; the first breaker clear of its poles and bus 1's steel
  const xs = [R2(dsHalf(c, busP))];
  let x = busClear(c, lenOf(c, cbT), busP);
  for (let i = 1; i < seq.length; i++) {
    if (i > 1) x += gap(c, { type: seq[i - 1][0], P: dsP }, { type: seq[i][0], P: dsP }) + (/^Q[1-9]2$/.test(seq[i - 1][1]) ? 1.5 : 0);
    xs.push(R2(x));
  }
  // Bus 2 as far past the last CT as bus 1 is short of the first breaker; Q32 under it
  const Ld = R2(x + lenOf(c, seq[seq.length - 1][0]) / 2 + busClear(c, 0, busP));
  // The circuits leave past the busbars' steel, N clear of it
  const cw = Math.min(1.2, 0.55 + 0.0014 * c.Um), sh = 0.85 * c.pitch;
  let out1 = Math.max(c.bp + lo + 2.0, c.bp + 0.7 + cw / 2 + sf.N / 1000 + 0.8);
  // (a ring's gantries stand in one row, its diameters' beside those of the circuits on its busbars)
  if (o.scheme === 'ring') out1 = Math.max(out1, run({ seq: 1, yards: [], items: [] }, c, 0, ringList(c, o, 'line')).pop().x - 2 * sh);
  return { seq, xs, nb, Ld, lo, pg, dsP, out1, sh, q32: R2(Ld - dsHalf(c, busP)) };
}
/* One diameter: circuit A (a line or cable) past bus 1, circuit B (a transformer, line or cable)
   past bus 2. Ld is where bus 2 is. Gives { eq, feeds?, names }. */
export function diameterEq(d, c, G, A, B, Ld) {
  const { seq, xs, nb, pg, dsP, out1, sh, q32: x32 } = G;
  const eq = [], byDesig = {}, names = [];
  seq.forEach((s, i) => {
    const extra = { desig: s[1], P: s[0] === 'ds' ? Object.assign({}, dsP) : {} };
    if (s[1] === 'Q11') { extra.bus = 'u1'; if (pg) extra.P = { variant: 'pg' }; }
    const el = newEl(d, s[0], xs[i], extra);
    byDesig[s[1]] = el; eq.push(el);
  });
  const q32 = newEl(d, 'ds', x32 != null ? x32 : pg ? Ld : Ld - 1, { bus: 'u2', desig: 'Q' + nb + '2', P: pg ? { variant: 'pg' } : Object.assign({}, dsP) });
  if (pg) q32.rot = 180;
  eq.push(q32);
  // A cable take-off has a separate span portal just beyond the sealing
  // end. Offset it from the adjacent line gantry to clear both footings
  // (the shared head position leaves only 190 mm at 33 kV).
  const head = b => out1 + 2 * sh + (b.kind === 'cable' ? 0.1 + (G.more || 0) : 0);
  let feeds = null;
  if (B) {
    const g = newEl(d, B.kind === 'cable' ? 'cse' : 'gantry', R2(Ld + head(B)), { desig: B.kind === 'cable' ? 'X2' : 'G2', link: { from: byDesig['Q' + (nb - 1) + '2'].id } });
    if (B.kind === 'tx') {
      g.P = { stub: 0 }; eq.push(g, newEl(d, 'sa', R2(Ld + out1 + 3 * sh), { desig: 'F1B' }));
      // A transformer with its HV side cabled: the cable's sealing ends past the arresters
      if (B.cable) eq.push(newEl(d, 'cse', R2(Ld + out1 + 4 * sh), { desig: 'X2' }));
      feeds = { item: null, w: 'hv' }; names.push('Transformer ' + B.n);
    }
    else { eq.push(newEl(d, 'sa', R2(Ld + out1), { desig: 'F1B' })); if (B.kind === 'line') eq.push(newEl(d, 'cvt', R2(Ld + out1 + sh), { desig: 'T5B' })); eq.push(g); names.push((B.kind === 'cable' ? 'Cable ' : 'Line ') + B.n); }
  }
  if (A) {
    eq.push(newEl(d, 'sa', R2(-out1), { desig: 'F1A' }));
    if (A.kind === 'line') eq.push(newEl(d, 'cvt', R2(-out1 - sh), { desig: 'T5A' }));
    eq.push(newEl(d, A.kind === 'cable' ? 'cse' : 'gantry', -R2(head(A)), { desig: A.kind === 'cable' ? 'X1' : 'G1', rot: 180, link: { from: byDesig.Q12.id } }));
    names.unshift((A.kind === 'cable' ? 'Cable ' : 'Line ') + A.n);
  }
  return { eq, feeds, names };
}
export { diameterGeom };
/* A circuit on a ring's busbar, out from it on side `side`: its disconnector on the busbar, then
   what a line, a cable or a transformer has past its breaker. */
function ringList(c, y, kind) {
  const pg = y.dsType === 'pg', vt = (c.Um || 145) >= 72.5 ? { type: 'cvt', desig: 'T5', P: c.kv >= 220 ? { hf: 'L1L2' } : {} } : { type: 'vt', desig: 'T5' };
  const list = [{ type: 'ds', bus: '', desig: 'Q9', P: pg ? { variant: 'pg', es: 'none' } : { variant: y.dsType || 'cb', es: 'b' } }];
  if (kind === 'line') list.push(vt);
  list.push({ type: 'sa', desig: 'F1' });
  if (kind === 'line' || kind === 'cable') list.push(kind === 'line' ? { type: 'gantry', desig: 'G1' } : { type: 'cse', desig: 'X1' });
  return list;
}
export function ringCircuit(d, y, c, sf, kind, side) {
  const u = y.buses.slice().sort((a, b) => side * (b.s - a.s))[0], x0 = side * u.s, list = ringList(c, y, kind);
  list[0].bus = u.id;
  const eq = run(d, c, x0, list), G = diameterGeom(c, sf, { dsType: y.dsType || 'cb', nb: 2, scheme: 'ring' }), e = eq[eq.length - 1];
  if (kind === 'line' || kind === 'cable') e.x = R2(Math.max(e.x, x0 + G.out1 + 2 * G.sh));
  return eq;
}

/* Which circuit stands where in a double breaker and in a ring: dia the diameters, each [past bus 1,
   past bus 2], out the circuits on a ring's busbars ({ b, sd }: sd 0 bus 1, 1 bus 2), nb the breakers
   a diameter. A double breaker's transformers stand among its lines. A ring takes a circuit at each
   point between two breakers, the transformers past bus 2 and the lines past bus 1 as far as they
   go, and the last two on the busbars at its ends. */
export function shareOut(scheme, txs, lines, lvBeyond = false) {
  const past2 = b => b.kind === 'tx' || b.dir === 'o', n = txs.length + lines.length, dia = [], out = [];
  if (scheme === 'dbrk') {
    for (let k = 0, t = 0, l = 0; k < n; k++) dia.push(l >= lines.length || (t < txs.length && t * (lines.length + 1) <= l * (txs.length + 1)) ? [null, txs[t++]] : past2(lines[l]) ? [null, lines[l++]] : [lines[l++], null]);
    if (!n) dia.push([null, null]);
    return { dia, out, nb: 2 };
  }
  const nb = n > 4 ? 3 : 2;
  // Allocate faces before filling the two diameters. In a four-breaker
  // ring two transformers can use a diameter and the direct connection,
  // leaving the other diameter and direct connection for two straight lines.
  const banks = [[], txs.slice()];
  const priority = b => (b.dir === 'l' || b.dir === 'r' ? 2 : b.kind === 'line' ? 0 : 1);
  for (const b of lines.slice().sort((a, b) => priority(a) - priority(b))) {
    const sd = past2(b) ? 1 : 0;
    banks[banks[sd].length < 3 ? sd : 1 - sd].push(b);
  }
  // At most two heads per face fit on the diameters. With two
  // breakers a diameter only takes one circuit, so use both direct
  // connections at four circuits and one at three.
  // Once each circuit has a side, restore the order along the boundary.
  banks[0].sort((a, b) => lines.indexOf(a) - lines.indexOf(b));
  if (banks[1].length > 2 || (n === 4 && banks[1].length))
    out.push({ b: banks[1].pop(), sd: 1 });
  // A direct line past bus 2 goes before the transformer row, so the
  // direct connection sharing its column takes the first line past bus 1.
  const first = !!lvBeyond && out[0]?.b.kind === 'line';
  if (banks[0].length > 2 || (n === 4 && banks[0].length) || (n === 3 && !out.length))
    out.push({ b: first ? banks[0].shift() : banks[0].pop(), sd: 0 });
  // Keep the transformer diameters first, clear of a transformer on
  // the direct connection at the far end of the row.
  for (let i = 0; i < 2; i++) {
    const B = banks[1][i] || null;
    const A = nb === 2 && B ? null : banks[0].shift() || null;
    dia.push([A, B]);
  }
  return { dia, out, nb, first };
}
function buildBH(ctx) {
  const { d, o, y, c, sf } = ctx;
  const nb = o.scheme === 'ring' ? (o.txs + (o._hv ? o._hv.length : o.lines + o.cables) > 4 ? 3 : 2) : breakersOf(o);
  const G = Object.assign(diameterGeom(c, sf, Object.assign({}, o, { nb })), { more: o.ease ? o.ease.head : 0 });
  const circuits = [];
  for (let i = 0; i < o.txs; i++) circuits.push({ kind: 'tx', n: i + 1, cable: o.hvConn === 'cable' });
  const lines = [];
  if (o._hv) { let nl = 0, nc = 0; for (const h of o._hv) lines.push({ kind: h.kind, n: h.kind === 'line' ? ++nl : ++nc, cir: h }); }
  else {
    for (let i = 0; i < o.lines; i++) lines.push({ kind: 'line', n: i + 1 });
    for (let i = 0; i < o.cables; i++) lines.push({ kind: 'cable', n: i + 1 });
  }
  // (a diameter's lines leave past bus 1, the other way from buildBays' lines: left and right swap)
  if (wantsDirs(o)) {
    const dirs = o._hv ? lines.map(b => b.cir.dir) : lineDirs(o.lineOut, lines.length), rank = { r: 0, in: 1, l: 2, o: 3 };
    lines.forEach((b, i) => { b.dir = dirs[i]; });
    lines.sort((a, b) => rank[a.dir] - rank[b.dir]);
  }
  // (a double breaker's diameter carries one circuit, a ring is two diameters: shareOut)
  const one = o.scheme === 'dbrk', ring = o.scheme === 'ring';
  let nD = one ? Math.max(circuits.length + lines.length, 1) : ring ? 2 : Math.max(Math.ceil((o.txs + lines.length) / 2), o.txs, 1);
  /* With line directions, a circuit's side is where its line goes: past bus 1 (A) for the lines
     coming in, past bus 2 (B), the other way, for the transformers and the lines going straight
     through; the lines turning left or right fill whichever side has room */
  const lvBeyond = circuits.length && o.lvMode === 'outdoor';
  let As = null, Bs = null;
  if (wantsDirs(o) && !one && !ring) {
    const ins = lines.filter(b => b.dir === 'in'), opp = lines.filter(b => b.dir === 'o'), turn = lines.filter(b => b.dir === 'l' || b.dir === 'r');
    // (past bus 2 the transformers' lower voltage yard may stand: a line turning there would cross it)
    nD = Math.max(nD, ins.length + (lvBeyond ? turn.length : 0), circuits.length + opp.length);
    As = ins.slice(); Bs = circuits.concat(opp);
    for (const b of turn) (lvBeyond || (As.length < nD && (As.length <= Bs.length || Bs.length >= nD)) ? As : Bs).push(b);
    As.sort((a, b) => ({ r: 0, in: 1, l: 2 })[a.dir] - ({ r: 0, in: 1, l: 2 })[b.dir]);
  }
  // A transformer stands at the end of its diameter: one wider than a diameter (a low voltage
  // yard's narrow bays) keeps the diameters after it far enough along for the next one's bund
  const step = txStep(ctx);
  ctx.txStep = step;
  const Ld = G.Ld;
  y.buses.push({ id: 'u1', name: 'Bus 1', s: 0 }, { id: 'u2', name: 'Bus 2', s: Ld });
  raiseSpan(y, c, sf, Ld / 2 + G.out1 + 1.7 * c.pitch);
  let li = 0, ti = 0;
  const dia = [];
  if (one || ring) y.nb = nb;
  const share = one || ring ? shareOut(o.scheme, circuits, lines, lvBeyond) : null, out = share ? share.out : [];
  if (share) dia.push(...share.dia);
  else for (let k = 0; k < nD; k++) {
    // Circuit A, past bus 1, is a line; circuit B, past bus 2, a transformer while one is left
    if (As) { dia.push([As[k] || null, Bs[k] || null]); continue; }
    const A = li < lines.length && !(ti < circuits.length && nD - k <= circuits.length - ti && lines.length - li <= 0) ? lines[li++] : null;
    const B = ti < circuits.length ? circuits[ti++] : li < lines.length ? lines[li++] : null;
    dia.push([A, B]);
  }
  // The diameters in the order o.order asks (buildBays): the transformers' first as usual
  const ord = o.order || 'alt', isT = p => p[1] && p[1].kind === 'tx', tD = dia.filter(isT), lD = dia.filter(p => !isT(p));
  if (ord === 'rev' || ord === 'zr') dia.reverse();
  else if (ord === 'mid') dia.splice(0, dia.length, ...lD.slice(0, Math.ceil(lD.length / 2)), ...tD, ...lD.slice(Math.ceil(lD.length / 2)));
  else if (ord === 'ends') dia.splice(0, dia.length, ...tD.slice(0, Math.ceil(tD.length / 2)), ...lD, ...tD.slice(Math.ceil(tD.length / 2)));
  // The LV yard starts at the first transformer and extends along
  // the row. Keep through lines on that side ahead of it, including
  // a ring's direct line, so the span leaves clear of the feeders.
  const first = share?.first;
  if (lvBeyond) {
    const through = p => p[1]?.kind === 'line' ? 1 : 0;
    dia.sort((a, b) => through(b) - through(a));
  }
  let col = first ? 1 : 0, lastT = -99;
  for (let k = 0; k < nD; k++) {
    const [A, B] = dia[k];
    const D = diameterEq(d, c, G, A, B, Ld);
    // Each circuit's end (past bus 1, A; past bus 2, B) keeps where its line goes
    for (const e of D.eq) if ((e.type === 'gantry' || e.type === 'cse') && e.link) {
      const cc = e.x < 0 ? A : B;
      if (cc && cc.dir) e._dir = cc.dir;
      // (past bus 1 the incoming lines face their side, past bus 2 the ones going straight across)
      if (cc && cc.cir) { e._bear = cc.cir.bear; if ((e.x < 0 && cc.dir === 'in') || (e.x > 0 && cc.dir === 'o')) e._face = 1; }
    }
    if (D.feeds) col = Math.max(col, lastT + step);
    const bay = { id: 'd' + (k + 1), name: one && D.names.length ? D.names[0] : 'Diameter ' + (k + 1) + (D.names.length ? ' (' + D.names.join(', ') + ')' : ''), kind: one && (A || B) ? (A || B).kind : 'line', col, side: 1, eq: D.eq };
    if (D.feeds) { bay.feeds = D.feeds; bay._tx = B.n; lastT = col; }
    y.bays.push(bay);
    col++;
  }
  // A ring's circuits on its busbars: a disconnector and the circuit's own arresters and VTs, its
  // two breakers those either side of the busbar
  let far = 0;
  for (const { b, sd } of out) {
    const s1 = sd ? 1 : -1, at = first ? 0 : sd && b.kind === 'tx' ? Math.max(col, lastT + step) : col;
    const bay = { id: 'd' + (3 + sd), name: { tx: 'Transformer ', cable: 'Cable ', line: 'Line ' }[b.kind] + b.n, kind: b.kind, col: at, side: s1 };
    bay.eq = ringCircuit(d, y, c, sf, b.kind, s1);
    if (b.kind === 'tx') { if (b.cable) { const sa = bay.eq.find(e => e.type === 'sa'); bay.eq.push(newEl(d, 'cse', R2(sa.x + gap(c, sa, { type: 'cse' })), { desig: 'X1' })); } bay.feeds = { item: null, w: 'hv' }; bay._tx = b.n; lastT = at; }
    const e = bay.eq.find(q => q.type === 'gantry' || q.type === 'cse');
    if (e && b.dir) e._dir = b.dir;
    if (e && b.cir) { e._bear = b.cir.bear; if (sd ? b.dir === 'o' : b.dir === 'in') e._face = 1; }
    y.bays.push(bay);
    far = Math.max(far, at + 1);
  }
  col = Math.max(col, far);
  for (let i = 0; i < o.spares; i++) y.bays.push({ id: 'b' + (nD + out.length + i), name: ring ? 'Future bay' : 'Future diameter', kind: 'spare', col: col + i, side: 1, eq: [] });
}

/* How far the design must turn for the circuits' ends that face their side to face it: the mean
   of (the model bearing each faces, laid out) less (the true bearing of its side), as fitSite and
   fitPlot take it (null where no end faces its side) */
function circuitFace(S) {
  let sx = 0, sy = 0, n = 0;
  for (const x of exitDirs(S)) {
    if (!x.el._face || x.el._bear == null) continue;
    const a = (Math.atan2(x.u[0], x.u[1]) * 180 / Math.PI - x.el._bear) * Math.PI / 180;
    sx += Math.cos(a); sy += Math.sin(a); n++;
  }
  return n && Math.hypot(sx, sy) > 1e-6 ? Math.atan2(sy, sx) * 180 / Math.PI : null;
}
// The model bearing the incoming lines face, laid out as they stand (null with no incoming line)
function inHeading(S) {
  const ins = exitDirs(S).filter(x => x.el._dir === 'in');
  if (!ins.length) return null;
  const v = ins.reduce((a, x) => [a[0] + x.u[0], a[1] + x.u[1]], [0, 0]);
  return Math.atan2(v[0], v[1]) * 180 / Math.PI;
}
/* Each tagged end the true bearing its line comes from: the incoming lines' (o.lineFrom, or the
   way they face once placed, the builder's choice), the others a quarter left or right of it or
   the opposite way. The tags go. */
function assignEntries(d, o) {
  // The circuits on the sides of the land: each end the bearing of its own side
  if (o._hv) {
    for (const e of d.yards.flatMap(y => y.bays.flatMap(b => b.eq))) {
      if (e._bear != null) e.entry = Math.round(e._bear) % 360;
      delete e._dir; delete e._bear; delete e._face;
    }
    return;
  }
  const ends = d.yards.flatMap(y => y.bays.flatMap(b => b.eq)).filter(e => e._dir);
  if (!ends.length) return;
  let B = COMPASS[o.lineFrom];
  if (B == null) {
    const S = buildLayout(normalise(JSON.parse(JSON.stringify(d))), { drawingOnly: true, includeSite: false });
    const byId = new Map(ends.map(e => [e.id, e]));
    const ins = exitDirs(S).filter(x => byId.get(x.el.id) && byId.get(x.el.id)._dir === 'in');
    if (ins.length) B = vecBearing(d, ins.reduce((a, x) => [a[0] + x.u[0], a[1] + x.u[1]], [0, 0]));
  }
  const add = { in: 0, l: 270, r: 90, o: 180 };
  for (const e of ends) {
    if (B != null) e.entry = Math.round((B + add[e._dir]) % 360);
    delete e._dir;
  }
}

/* ---- Transformers ------------------------------------------------------------------------ */
/* The vector group and how the lower voltage neutral is earthed. Transmission autotransformers
   (220 kV and up) have a solidly earthed neutral and a delta tertiary; a star LV winding up to
   36 kV is earthed through a neutral earthing resistor beside the unit (a delta LV would need an
   earthing transformer, which the Quick Builder does not draw); a higher LV is solidly earthed. */
export function vectorOf(o, kv) {
  const lv = +o.lv || 33;
  if (kv >= 220 && lv >= 66) return { vector: 'YNa0d11', earth: null };
  if (lv > 36) return { vector: 'YNyn0', earth: null };
  return kv <= 66 ? { vector: 'Dyn11', earth: 'ner' } : { vector: 'YNyn0', earth: 'ner' };
}
function txParams(o, c) {
  const P = { mva: +o.mva || 60, hv: c.kv, lv: +o.lv || 33, vector: vectorOf(o, c.kv).vector };
  // The connections only where they differ from the transformer's own defaults
  if (o.hvConn === 'cable') P.hvTerm = 'cable';
  // (a lower voltage yard turned square to the transformers takes their LV side by cable)
  if (o._lvPerp) P.lvTerm = 'cable';
  else if (o.lvConn === 'cable' || o.lvConn === 'bush') P.lvTerm = o.lvConn;
  // Indoor switchgear takes its incomers by cable at any voltage
  else if (o.lvMode === 'indoor' && P.lv > 36) P.lvTerm = 'cable';

  return Object.assign(P, o.txSize);
}

// All units in Quick Builder share a rating and connections. Size one from
// the failed layout, then use its dimensions for bay spacing, bunds and roads.
function transformerSize(S, blocks) {
  const bay = S.bays.find(b => b.bay.feeds && blocks.some(f => f.code.startsWith('wire') && f.o === b.id));
  if (!bay) return null;
  const { P, term } = S.items[bay.bay.feeds.item];
  const { c, sf } = S.yards[0], size = {};
  const hv = !term.hvCable, lv = S.yards.length > 1 && !term.lvCable;
  const roundUp = v => Math.ceil(v * 100) / 100;
  // Keep the cover end margins used by the component. Bundled leads
  // need room for both outer conductors as they converge on each terminal.
  const pitch = bundleN(c.Um) > 1 ? roundUp(sf.Npp / 1000 + BUNDLE_SP + c.cond) : bushGap(P.hv);
  if (hv && pitch > P.hvS) size.hvS = pitch;
  const length = R2(2 * Math.max(hv ? pitch + 0.9 : 0, lv ? bushGap(P.lv) + 0.7 : 0));
  if (length > P.L) size.L = length;
  if (hv && lv) {
    // The middle bushings face one another. Widen the cover by the missing
    // horizontal distance, allowing for the difference in terminal height.
    const a = term.hv[1], b = term.lv[1];
    const span = Math.sqrt(Math.max(0, bushGap(P.hv) ** 2 - (a[2] - b[2]) ** 2));
    const extra = span - Math.hypot(a[0] - b[0], a[1] - b[1]);
    if (extra > 0) size.W = roundUp(P.W + extra);
  }
  return Object.keys(size).length ? size : null;
}
// How much higher than its voltage's height the main yard's busbars have to hang for the open knee
// types under them (blade-up): what is short and a little more, the shortest way to a bar being a slanted one.
function barUp(blocks, now) {
  const short = blocks.filter(f => f.code === 'blade-up').map(f => f.m[1] - f.m[0]);
  return short.length ? R2(now + Math.ceil(Math.max(...short) * 12) / 10) : 0;
}

/* More room for a design the checks still stop, each figure past what it was by what the worst
   finding of its kind is short of, times the tries so far (n; 10 cm to 1 m a try). null where
   nothing found is a matter of room.
   p     a higher voltage bay's phases further apart, its column three times that wider
   bar   the higher voltage busbars higher over what crosses under them
   pg    a pantograph's insulators longer, its steel that much further under the lead off it
   sec   a bus section's disconnectors further in from its ends, a bay's further off its busbar's end
   head  a diameter's cable take-off further out, its portal's footings off the next line gantry's
   road  the transformer road further out
   row   the transformers in one row, the fire walls between two standing across the whole of both */
function easeUp(o, S, blocks, now) {
  const next = Object.assign({ n: 0, p: 0, bar: 0, pg: 0, sec: 0, head: 0, road: 0, row: 0 }, now), add = {};
  next.n++;
  const el = id => (S.els[id] || {}).el, bay = id => (S.bays.find(b => b.id === id) || {}).bay;
  const kind = f => {
    const ids = [f.o, ...(f.ids || [])];
    if (f.code === 'road-live') return 'road';
    if (f.code === 'oil-tx') return next.row ? null : 'row';
    if (f.code === 'foundation') return isDiam(o) && ids.some(id => /Cable/.test((bay(id) || {}).name || '')) ? 'head' : 'p';
    if (f.code === 'wire-steel') return ids.some(id => (el(id) || {}).type === 'ds') ? 'pg' : 'p';
    if (f.code === 'blade-up') return 'bar';
    if (f.code !== 'wire') return null;
    return ids.some(id => S.buses[id]) ? 'bar' : ids.some(id => (bay(id) || {}).inline || (bay(id) || {}).end) ? 'sec' : 'p';
  };
  for (const f of blocks) {
    const short = f.m ? f.m[1] - f.m[0] : 0.2, k = kind(f);
    // (footings stand clear of each other only once one is past the other's whole depth)
    if (k) add[k] = k === 'head' ? 1.5 : Math.max(add[k] || 0, Math.min(1, Math.max(0.1, Math.ceil(short * next.n * 20 + 1) / 20)));
  }
  for (const k in add) next[k] = R2(next[k] + add[k]);
  return Object.keys(add).length ? next : null;
}

// The outline of the generator's transformer, from the same figures its drawing uses.
function txOutline(P) { return oilGeom({ L: P.L, W: P.W, H: P.H, radN: P.radN, bundM: P.bundM, oil: P.oil }); }
/* How many yard columns one transformer takes: its bund, the bund walls and a fire wall at each
   end (should one be needed), and a 1.3 m walkway between neighbouring bunds. */
function txStep(ctx) {
  const { o, c } = ctx;
  if (!o.txs) return 1;
  const P = resolveParams(DEFS.tx, txParams(o, c), c), G = txOutline(P);
  return Math.max(1, Math.ceil((2 * (G.by + 0.25) + 1.3) / c.W));
}
/* Each transformer stands at the end of its bay, its HV bushings to the bay and its LV side (and
   the rails it is rolled out on) to the road, so it can be taken out without moving other plant.
   Fire walls stand at the ends that face a neighbour closer than the separation G the oil asks
   for (IEC 61936-1 Table 3, measured between the units, radiators included). */
function placeTransformers(ctx) {
  const { d, o, y, c } = ctx;
  const bays = y.bays.filter(b => b.feeds);
  if (!bays.length) return;
  const yaw0 = y.rot * Math.PI / 180;
  const P0 = resolveParams(DEFS.tx, txParams(o, c), c), G0 = txOutline(P0);
  const bx = G0.bx, by = G0.by;
  const G = oilClearance(P0.oil).other;
  const foot = P0.L + 2 * G0.radD + 1.0;               // along the row: tank, radiators, 0.5 m each end
  const list = [], lastOf = bay => bay.eq.reduce((m, e) => Math.max(m, e.x), 0);
  const row = o.ease && o.ease.row ? Math.max(...bays.map(lastOf)) : 0;
  for (const bay of bays) {
    const last = Math.max(row, lastOf(bay));
    const sx = last + 2.5 + bx + 0.25;                  // bay x of the transformer centre, past the bund wall
    const u = (bay.col + 0.5) * c.W, s = bay.side * sx;
    const wx = y.x + u * Math.cos(yaw0) - s * Math.sin(yaw0), wy = y.y + u * Math.sin(yaw0) + s * Math.cos(yaw0);
    const bayYaw = y.rot + (bay.side > 0 ? 90 : -90);
    const it = { id: 'tr' + bay._tx, type: 'tx', x: R2(wx), y: R2(wy), rot: ((bayYaw + 180) % 360 + 360) % 360, desig: 'TR' + bay._tx, P: txParams(o, c), yard: y.id };
    d.items.push(it);
    bay.feeds.item = it.id;
    delete bay._tx;
    list.push({ it, u, bay, sx });
  }
  list.sort((a, b) => a.u - b.u);
  for (let i = 0; i < list.length; i++) {
    const L = list[i];
    const sides = [];
    for (const N of [list[i - 1], list[i + 1]]) {
      if (!N) continue;
      const gapM = Math.abs(N.u - L.u) - foot;
      if (gapM >= G) continue;
      // Which local end faces the neighbour: local +y is the yard's u turned with the item
      const r = L.it.rot * Math.PI / 180, ly = -(N.it.x - L.it.x) * Math.sin(r) + (N.it.y - L.it.y) * Math.cos(r);
      sides.push(ly > 0 ? 'r' : 'l');
    }
    if (sides.length) L.it.P.fw = sides.length === 2 ? 'both' : sides[0];
  }
  ctx.tx = { list, bx: bx + 0.25, by, P0, G: G0, cable: lvCable(P0) };
}

/* ---- LV yard, beyond the transformers ----------------------------------------------------- */
function buildLV(ctx) {
  const { d, o, y, c, tx } = ctx;
  if (!tx || !tx.list.length) return;
  const cl = classOf(+o.lv || 33);
  if (cl.kv >= c.kv) return;
  if (o._lvPerp) return buildLVSquare(ctx, cl);
  const side = tx.list[0].bay.side;                 // the side the transformers are on
  const lv = newYard(d, cl.kv, { scheme: tx.list.length > 1 ? 'sbbs' : 'sbb', busType: 'tubular', dsType: 'cb', name: cl.kv + ' kV switchyard' });
  const Wl = lvFigures(lv, c.W);
  const cL = figs(lv);
  // Incomers point back at the transformers; feeders the other way
  const inSide = -side;
  // An incomer starts, at the transformer end, at the sealing ends of the cables from the
  // transformer's LV cable box (whose arresters stand on the tank, by the box), or, to open LV
  // bushings, at its own arresters and a landing gantry: a slack span from it over the road
  const inList = [{ type: 'ds', bus: null, desig: 'Q1' }, { type: 'cb', desig: 'Q0' }, ...(cl.kv === 33 ? [lineVT(cL)] : []), { type: 'ct', desig: 'T1' }].concat(tx.cable ? [{ type: 'cse', desig: 'X1' }] : [{ type: 'sa', desig: 'F1' }, { type: 'gantry', desig: 'G1', P: o.masts ? { stub: 0, peak: 0 } : { stub: 0 } }]);
  const incomer = () => run(d, cL, 0, inList);
  const proto = incomer();
  const inLen = proto[proto.length - 1].x;
  // Bay x of the LV busbar, measured along the HV transformer bays
  const tMax = Math.max(...tx.list.map(t => t.sx));
  const road = o.roads ? 6.5 + (o.ease ? o.ease.road : 0) : 0;
  const yaw0 = y.rot * Math.PI / 180;
  /* The transformer road keeps clear of the bunds and of every higher voltage bay on their side
     (fitSite): where a bay reaches past the transformers (the line bays of a main and transfer
     scheme, a breaker and a half diameter), the road runs past it, and the LV yard past the road. */
  let reach = tMax + tx.bx + 1.5;
  for (const b of layoutPlant(d).bays) {
    if (b.yardId !== y.id || b.bay.side !== side) continue;
    for (const p of b.strip) reach = Math.max(reach, side * (-(p[0] - y.x) * Math.sin(yaw0) + (p[1] - y.y) * Math.cos(yaw0)) + (c.kv >= 220 ? 3 : 1.5) + 0.5);
  }
  const sLV = reach + road + inLen + (tx.cable ? 2.5 : 3.5);   // a sealing end may stand nearer the road than open plant
  // Columns: incomers under their transformers, feeders filling around them
  lv.rot = y.rot;
  const sWorld = side * sLV;
  const u0 = Math.min(...tx.list.map(t => t.u)) - 0.5 * Wl;      // LV column 0 starts here
  lv.x = R2(y.x + u0 * Math.cos(yaw0) - sWorld * Math.sin(yaw0));
  lv.y = R2(y.y + u0 * Math.sin(yaw0) + sWorld * Math.cos(yaw0));
  const inCols = tx.list.map(t => Math.round((t.u - u0) / Wl - 0.5));
  const secCol = tx.list.length > 1 ? Math.round((inCols[0] + inCols[1]) / 2) : -1;
  // Two opposing diagonal selectors in the same column share the middle
  // phase footing. Reserve entire incomer columns and allow enough columns
  // for both section switches and the breaker with working gaps.
  const ds = { type: 'ds' }, cb = { type: 'cb' };
  const secIn = R2(Math.max(0.8, pastTube(cL, safety(lv))) + (o.ease ? o.ease.sec : 0)), secSpan = Math.ceil((dsLen(cL) + 2 * secIn + 2 * gap(cL, ds, cb)) / Wl);
  const useSec = secCol > inCols[0] && secCol + secSpan <= inCols[1];
  const taken = new Set(inCols);
  if (useSec) for (let j = 0; j < secSpan; j++) taken.add(secCol + j);
  // The circuits on the sides of the land: those turning left at the start of the busbar, right at
  // its end (their lines turn at the first tower), the ones going straight on between; of those
  // on a side square to the lines, the first each way at that end of the busbar, in line with it
  const fd = o._lv ? lvOrder(o) : null, atEnds = fd ? lvEnds(o, y, lv, fd) : [];
  const feedCols = [];
  for (let col = 0; feedCols.length < o.lvFeeders - atEnds.length; col++) if (!taken.has(col)) feedCols.push(col);
  const busFor = col => (useSec && col > secCol) ? 'lu2' : 'lu1';
  if (useSec) lv.buses.push({ id: 'lu1', name: 'Bus section 1', s: 0, to: secCol - 1 }, { id: 'lu2', name: 'Bus section 2', s: 0, from: secCol + secSpan });
  else { lv.scheme = 'sbb'; lv.buses.push({ id: 'lu1', name: cl.kv + ' kV bus', s: 0 }); }
  tx.list.forEach((t, i) => {
    const eq = incomer();
    eq[0].bus = busFor(inCols[i]);
    lv.bays.push({ id: 'lb' + i, name: 'Incomer ' + (i + 1), kind: 'tx', col: inCols[i], side: inSide, eq, feeds: { item: t.it.id, w: 'lv' } });
  });
  if (useSec) lv.bays.push({ id: 'ls', name: 'Bus section', kind: 'coupler', col: secCol, side: 1, inline: true, bus: 'lu1', span: secSpan, eq: [
    newEl(d, 'ds', R2(dsLen(cL) / 2 + secIn), { bus: 'lu1', desig: 'Q1' }), newEl(d, 'cb', R2(secSpan * Wl / 2), { desig: 'Q0' }), newEl(d, 'ds', R2(secSpan * Wl - dsLen(cL) / 2 - secIn), { bus: 'lu2', desig: 'Q2' })] });
  const rest = fd ? fd.filter(cir => !atEnds.some(f => f.cir === cir)) : null;
  feedCols.forEach((col, i) => {
    const cir = rest ? rest[i] : null, open = cir ? cir.kind === 'line' : o.feederConn === 'open';
    const eq = lvFeeder(d, cL, cl, busFor(col), open);
    if (cir) tagEnd(eq, cir, cir.rel === (o.scheme === 'mtb' ? 0 : 180));
    lv.bays.push({ id: 'lf' + i, name: 'Feeder ' + (fd ? fd.indexOf(cir) + 1 : i + 1), kind: open ? 'line' : 'cable', col, side: -inSide, eq });
  });
  const lastBus = useSec ? 'lu2' : 'lu1', nCol = Math.max(...lv.bays.map(b => b.col + (b.span || 1)));
  for (const f of atEnds) {
    const open = f.cir.kind === 'line', bus = f.end < 0 ? 'lu1' : lastBus;
    const eq = lvFeeder(d, cL, cl, bus, open, safety(lv), lv.busType);
    tagEnd(eq, f.cir, true);
    lv.bays.push({ id: 'lf' + (f.end < 0 ? 's' : 'e'), name: 'Feeder ' + (fd.indexOf(f.cir) + 1), kind: open ? 'line' : 'cable', col: f.end < 0 ? -1 : nCol, side: 1, end: f.end, bus, eq });
  }
  d.yards.push(lv);
  ctx.lv = { yard: lv, sLV, inLen, side };
}
/* A lower voltage feeder's run from its busbar out: an overhead line to a gantry, a cable to sealing
   ends (sf, busType: at an end of its busbar, in line with it, from the busbar's end) */
function lvFeeder(d, cL, cl, bus, open, sf, busType) {
  const end = open ? { type: 'gantry', desig: 'G1' } : { type: 'cse', desig: 'X1' };
  const list = [{ type: 'ds', bus, desig: 'Q1' }, { type: 'cb', desig: 'Q0' }, { type: 'ct', desig: 'T1' }, { type: 'ds', desig: 'Q9', P: { variant: 'cb', es: 'b' } }, ...(open && cl.kv === 33 ? [lineVT(cL)] : []), { type: 'sa', desig: 'F1' }, end];
  return sf ? endRun(d, cL, sf, busType, list) : run(d, cL, 0, list);
}
/* Of a lower voltage yard's circuits (fd) on the sides square to the higher voltage lines, the one
   each way that stands at that end of its busbar (lv, along the yard y's busbars), in line with it:
   of several, the one whose side it crosses furthest from where the yard's other feeders face, so
   theirs turn at the first tower clear of its line. Gives [{ cir, end }]. */
function lvEnds(o, y, lv, fd) {
  const yaw = y.rot * Math.PI / 180, uH = [Math.cos(yaw), Math.sin(yaw)], sH = [-uH[1], uH[0]];
  const up = isDiam(o) ? [-sH[0], -sH[1]] : sH, right = [up[1], -up[0]];
  const yl = lv.rot * Math.PI / 180, uL = [Math.cos(yl), Math.sin(yl)];
  // (the feeders face the way the lines do beyond a transfer busbar's transformers, else away)
  const faceUp = o.scheme === 'mtb', out = [];
  for (const rel of [270, 90]) {
    const L = fd.filter(c => c.rel === rel);
    if (!L.length) continue;
    // clockwise round the land runs toward the lines on their left (rel 270), away on their right
    const least = (rel === 270) === faceUp;
    const cir = L.sort((a, b) => lineFirst(a, b) || (least ? a.al - b.al : b.al - a.al))[0];
    const v = rel === 90 ? right : [-right[0], -right[1]], along = v[0] * uL[0] + v[1] * uL[1];
    if (Math.abs(along) > 0.5) out.push({ cir, end: Math.sign(along) });
  }
  return out;
}
// A circuit's end: its side's bearing, and whether its bay faces that side
function tagEnd(eq, cir, face) {
  const end = eq.find(e => e.type === 'gantry' || e.type === 'cse');
  if (!end) return;
  end._bear = cir.bear;
  if (face) end._face = 1;
}
// The lower voltage circuits along a yard beside the transformers: the left ones first (rel 270),
// those going straight on, the right ones (rel 90) last, each group in the order it crosses its side
function lvOrder(o) {
  const g = c => c.rel === 270 ? 0 : c.rel === 90 ? 2 : 1, rev = isDiam(o) ? -1 : 1;
  return o._lv.slice().sort((a, b) => rev * (g(a) - g(b)) || (g(a) === 1 && a.rel === 180 ? b.al - a.al : a.al - b.al) || a.i - b.i);
}

/* ---- An L or a T: the lower voltage yard turned square to the lines ------------------------
   Where more of the lower voltage circuits leave straight toward their sides this way (planCircuits:
   most of them cross the sides square to the higher voltage lines, the ground on the left or right of
   them, looking out at them), the yard is turned a quarter: its busbar runs on from the transformers'
   road, away from them, parallel with the transformer bays, and its bays face across it, toward the
   sides their circuits cross. Feeders to one side make an L, to both a T. The first transformer's
   incomer stands at the near end of the busbar, in line with it; each other at the start of its
   busbar section, nearest the transformers, on the side with fewer feeders. Their LV windings are
   cabled to them (a span from open bushings would cross the road at a slant). The first circuit
   going straight on stands at the far end of the busbar, in line with it; another going straight on
   or back takes a bay at that end of the busbar, its line turning at its first tower. The yard sits
   across the middle of the transformer row, clear of any line leaving across the higher voltage
   busbars, with a lane between it and the road for the cable trench into it. */
function buildLVSquare(ctx, cl) {
  const { d, o, y, c, tx } = ctx;
  const side = tx.list[0].bay.side, n = tx.list.length;
  const lv = newYard(d, cl.kv, { scheme: n > 1 ? 'sbbs' : 'sbb', busType: 'tubular', dsType: 'cb', name: cl.kv + ' kV switchyard' });
  lvFigures(lv, cl.kv === 33 ? rack33.W : cl.W);
  const cL = figs(lv), Wl = cL.W;
  const yaw0 = y.rot * Math.PI / 180, uH = [Math.cos(yaw0), Math.sin(yaw0)], sH = [-uH[1], uH[0]];
  // Its busbar runs away from the transformers; its bays' side +1 faces -side along the yard above's busbars
  lv.rot = squareRot(y, side);
  const yl = lv.rot * Math.PI / 180, uL = [Math.cos(yl), Math.sin(yl)], sL = [-uL[1], uL[0]];
  // The way the higher voltage lines face, and so the ground right of them (rel 90)
  const up = isDiam(o) ? [-sH[0], -sH[1]] : sH, right = [up[1], -up[0]];
  const dirOf = rel => rel === 0 ? up : rel === 90 ? right : rel === 180 ? [-up[0], -up[1]] : [-right[0], -right[1]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1];
  // Each circuit's bay: the side facing it, or the near or far end of the busbar
  const fd = o._lv.map(cir => {
    const v = dirOf(cir.rel), across = dot(v, sL), along = dot(v, uL);
    return { cir, side: Math.abs(across) > 0.5 ? Math.sign(across) : 0, end: Math.abs(along) > 0.5 ? Math.sign(along) : 0 };
  });
  const nAt = sg => fd.filter(f => f.side === sg).length;
  // (incomers on the side with fewer feeders, the free side of an L)
  const inSide = nAt(1) > nAt(-1) ? -1 : 1;
  // Along the busbar: the ones going back toward the transformers first, then each side's in the
  // order they cross it (clockwise round the land runs away from the transformers on the right)
  const cw = dot(right, sL) > 0 ? 1 : -1;
  // (a T: one side's feeders on the first section, the other side's on the second)
  const first = nAt(cw) >= nAt(-cw) ? cw : -cw;
  const keyOf = f => f.end < 0 ? -1 + f.cir.al * 0.01 : f.end > 0 ? 3 + f.cir.al * 0.01 : (f.side === cw ? f.cir.al : 1 - f.cir.al) + (f.side === first ? 0.5 : 1.5);
  fd.sort((a, b) => keyOf(a) - keyOf(b) || a.cir.i - b.cir.i);
  // The end bays on the side the others face (in a T the side with more of them), away from the
  // incomers: their lines leave there by the fence and turn along it, clear of the yard
  const outer = nAt(1) === nAt(-1) ? -inSide : nAt(1) > nAt(-1) ? 1 : -1;
  // (the one going straight on at the far end of the busbar, in line with it: of several, the one
  // crossing the far side nearest the busbar's line, away from the outer side the others stand on)
  const far = fd.filter(f => f.end > 0);
  let ahead = null;
  if (far.length) {
    const v = dirOf(far[0].cir.rel), cwT = [v[1], -v[0]], least = (cwT[0] * sL[0] + cwT[1] * sL[1]) * outer > 0;
    ahead = far.sort((a, b) => lineFirst(a.cir, b.cir) || (least ? a.cir.al - b.cir.al : b.cir.al - a.cir.al))[0];
    fd.splice(fd.indexOf(ahead), 1);
  }
  for (const f of fd) if (!f.side) f.side = outer;
  // Sections: the first transformer's incomer and the first half of the feeders, then the rest
  const ds = { type: 'ds' }, cb = { type: 'cb' };
  const secIn = R2(Math.max(0.8, pastTube(cL, safety(lv))) + (o.ease ? o.ease.sec : 0)), secSpan = n > 1 ? Math.ceil((dsLen(cL) + 2 * secIn + 2 * gap(cL, ds, cb)) / Wl) : 0;
  // (the ones going straight on all on the second section, at the far end of the busbar)
  const nFar = fd.filter(f => f.end > 0).length;
  const k1 = n > 1 ? Math.max(Math.min(1, fd.length), Math.min(Math.ceil(fd.length / 2), fd.length - nFar)) : fd.length;
  const inList = [{ type: 'ds', bus: null, desig: 'Q1' }, { type: 'cb', desig: 'Q0' }, ...(cl.kv === 33 ? [lineVT(cL)] : []), { type: 'ct', desig: 'T1' }, { type: 'cse', desig: 'X1' }];
  let col = 0, nF = 0;
  const bays = [], depth = { 1: 0, '-1': 0 };
  const put = (bay, eq) => { bay.eq = eq; bays.push(bay); depth[bay.side] = Math.max(depth[bay.side], eq.reduce((m, e) => Math.max(m, e.x + lenOf(cL, e.type, e.P) / 2), 0)); };
  const feeders = list => list.forEach(f => {
    const open = f.cir.kind === 'line', bus = col < (n > 1 ? secAt : Infinity) ? 'lu1' : 'lu2';
    const eq = lvFeeder(d, cL, cl, bus, open);
    tagEnd(eq, f.cir, f.end === 0);
    put({ id: 'lf' + nF, name: 'Feeder ' + (++nF), kind: open ? 'line' : 'cable', col: col++, side: f.side }, eq);
  });
  let secAt = Infinity;
  // The incomers, nearest the transformers first, take them from the one furthest round on the
  // incomers' side (its cable the shortest; the others' run under the busbar)
  const uT0 = tx.list.reduce((a, t) => a + t.u, 0) / n, toS = uH[0] * sL[0] + uH[1] * sL[1];
  const txs = tx.list.slice().sort((a, b) => inSide * toS * ((b.u - uT0) - (a.u - uT0)) || a.u - b.u);
  // (a T has feeders on both sides: there each incomer faces its own transformer's side)
  const tee = nAt(1) > 0 && nAt(-1) > 0;
  const sideOf = t => (tee && Math.abs(t.u - uT0) > 0.5 ? Math.sign((t.u - uT0) * toS) : inSide);
  // Section 1: the first incomer, its feeders
  const inc = i => { const eq = run(d, cL, 0, inList); eq[0].bus = col < secAt ? 'lu1' : 'lu2'; put({ id: 'lb' + i, name: 'Incomer ' + (i + 1), kind: 'tx', col: col++, side: sideOf(txs[i]), feeds: { item: txs[i].it.id, w: 'lv' } }, eq); };
  const sfL = safety(lv);
  // (the first incomer at the near end of the busbar, in line with it)
  bays.push({ id: 'lb0', name: 'Incomer 1', kind: 'tx', col: -1, side: 1, end: -1, bus: 'lu1', feeds: { item: txs[0].it.id, w: 'lv' }, eq: endRun(d, cL, sfL, lv.busType, [{ type: 'ds', bus: 'lu1', desig: 'Q1' }, ...inList.slice(1)]) });
  feeders(fd.slice(0, k1));
  if (n > 1) {
    secAt = col;
    bays.push({ id: 'ls', name: 'Bus section', kind: 'coupler', col, side: 1, inline: true, bus: 'lu1', span: secSpan, eq: [
      newEl(d, 'ds', R2(dsLen(cL) / 2 + secIn), { bus: 'lu1', desig: 'Q1' }), newEl(d, 'cb', R2(secSpan * Wl / 2), { desig: 'Q0' }), newEl(d, 'ds', R2(secSpan * Wl - dsLen(cL) / 2 - secIn), { bus: 'lu2', desig: 'Q2' })] });
    col += secSpan;
    for (let i = 1; i < n; i++) inc(i);
    feeders(fd.slice(k1));
    lv.buses.push({ id: 'lu1', name: 'Bus section 1', s: 0, to: secAt - 1 }, { id: 'lu2', name: 'Bus section 2', s: 0, from: secAt + secSpan });
  } else { lv.scheme = 'sbb'; lv.buses.push({ id: 'lu1', name: cl.kv + ' kV bus', s: 0 }); }
  if (ahead) {
    const open = ahead.cir.kind === 'line', bus = n > 1 ? 'lu2' : 'lu1', eq = lvFeeder(d, cL, cl, bus, open, sfL, lv.busType);
    tagEnd(eq, ahead.cir, true);
    bays.push({ id: 'lfe', name: 'Feeder ' + (++nF), kind: open ? 'line' : 'cable', col, side: 1, end: 1, bus, eq });
  }
  lv.bays = bays;
  const sNear = squareSpot(d, y, lv, tx.list, tx.bx, o.roads);
  d.yards.push(lv);
  ctx.lv = { yard: lv, sLV: sNear + col * Wl, inLen: depth[inSide], side, square: true };
}
// The way a lower voltage yard turned square to the yard above runs: its busbar away from the
// transformers on that yard's side `side`
export const squareRot = (hv, side) => ((hv.rot + (side > 0 ? 90 : 270)) % 360 + 360) % 360;
/* Where a turned lower voltage yard stands, in the frame of the yard above (u along its busbars, s
   across toward the transformers): its near end past the transformers, their road and a lane for
   the trench; its bays across the middle of the transformer row, clear of the lines leaving across
   the busbars. list: the transformers ({ u, sx, bay }), bx their half depth. Gives the near end's s. */
export function squareSpot(d, y, lv, list, bx, roads) {
  const c = figs(y), cL = figs(lv), side = list[0].bay.side, n = list.length;
  const yaw0 = y.rot * Math.PI / 180, uH = [Math.cos(yaw0), Math.sin(yaw0)], sH = [-uH[1], uH[0]];
  const yl = lv.rot * Math.PI / 180, sL = [-Math.sin(yl), Math.cos(yl)];
  // How far its bays reach on each side of its busbar
  const depth = { 1: 0, '-1': 0 }, reachOf = b => b.eq.reduce((m, e) => Math.max(m, e.x + lenOf(cL, e.type, e.P) / 2), 0);
  for (const b of lv.bays) if (!b.inline && !isEnd(b) && b.eq.length) depth[b.side] = Math.max(depth[b.side], reachOf(b));
  // (a bay at its near end, in line with its busbar, reaches back toward the transformers)
  const head = Math.max(0, ...lv.bays.filter(b => isEnd(b) && b.end < 0).map(reachOf));
  const tMax = Math.max(...list.map(t => t.sx));
  let reach = tMax + bx + 1.5;
  for (const b of layoutPlant(d).bays) {
    if (b.yardId !== y.id || b.bay.side !== side) continue;
    for (const p of b.strip) reach = Math.max(reach, side * (-(p[0] - y.x) * Math.sin(yaw0) + (p[1] - y.y) * Math.cos(yaw0)) + (c.kv >= 220 ? 3 : 1.5) + 0.5);
  }
  const sNear = reach + (roads ? 6.5 : 0) + (head ? head + 2.5 : 5);
  // Across the yard above's busbars it reaches depth[+1] one way and depth[-1] the other
  const pos = sL[0] * uH[0] + sL[1] * uH[1] > 0, lo = pos ? depth[-1] : depth[1], hi = pos ? depth[1] : depth[-1];
  const uT = list.reduce((a, t) => a + t.u, 0) / n;
  let uBus = uT + (lo - hi) / 2;
  // (lines leaving across the busbars stand at their start: the yard keeps 4 m clear of their bays)
  const across = y.bays.filter(b => b.side === side && !b.feeds && b.kind !== 'spare' && b.eq.some(e => e.type === 'gantry' && e.x > 0));
  if (across.length) { const uMax = Math.max(...across.map(b => (b.col + 1) * c.W)); if (uBus - lo < uMax + 4) uBus = uMax + 4 + lo; }
  const sw = side * sNear;
  lv.x = R2(y.x + uBus * uH[0] + sw * sH[0]);
  lv.y = R2(y.y + uBus * uH[1] + sw * sH[1]);
  return sNear;
}

/* ---- Indoor switchgear: the lower voltage switchboard ------------------------------------
   One busbar section per transformer, in the order the transformers stand along the board. On
   each section its incomer (breaker, CTs, a line VT, the cable earthing switch and the cable
   terminations), a busbar VT panel and its share of the feeders; the first section's feeders
   before its incomer, the others' after it, so the incomers stand by the bus sections and the
   busbars carry least. Between neighbouring sections a bus section: a tie breaker panel and a
   riser panel with an isolating truck. A station service feeder for each auxiliary transformer
   at the outer ends. Metal-clad air-insulated to 24 kV, gas-insulated over that, unless the
   reader chose the gear. The yard is placed (x, y, rot) by fitSite.                          */
const SS_PREFIX = 'lss';
function indoorBoard(ctx, order, nAux) {
  const { d, o } = ctx;
  const ns = Math.max(1, order.length), kv = +o.lv || 11;
  const cl = yardClass(kv);
  // An auxiliary transformer is made up to 66 kV (fitSite gives it the board's voltage up to
  // there, 33 kV above): a board above 66 kV has no station service panel to feed it from
  if (cl.kv > 66) nAux = 0;
  const lv = newYard(d, cl.kv, { scheme: ns > 1 ? 'sbbs' : 'sbb', name: cl.kv + ' kV indoor switchgear' });
  lv.SI = 0;
  lv.indoor = o.lvGear === 'gis' || o.lvGear === 'mc' ? o.lvGear : (cl.Um > 24 ? 'gis' : 'mc');
  if (cl.Um > 40.5) lv.indoor = 'gis';
  const run = list => list.map((e, i) => newEl(d, e.type, R2(0.3 * (i + 1)), Object.assign({ desig: e.desig }, e.bus ? { bus: e.bus } : {})));
  // A gas-insulated panel's busbar side is a three-position switch (disconnector and earthing,
  // Q1); a metal-clad panel's breaker is withdrawable and isolates by racking out
  const gis = lv.indoor === 'gis', head = bus => gis ? [{ type: 'ds', desig: 'Q1', bus }, { type: 'cb', desig: 'Q0' }] : [{ type: 'cb', desig: 'Q0', bus }];
  const feeder = bus => run([...head(bus), { type: 'ct', desig: 'T1' }, { type: 'es', desig: 'Q8' }, { type: 'cse', desig: 'X1' }]);
  const nf = Math.max(0, +o.lvFeeders || 0), per = i => Math.floor(nf / ns) + (i < nf % ns ? 1 : 0);
  let col = 0, nF = 0, nV = 0, nS = 0;
  const bays = [];
  for (let i = 0; i < ns; i++) {
    const bus = 'lu' + (i + 1), from = col;
    const inc = { id: 'lb' + i, name: 'Incomer ' + (i + 1), kind: 'tx', side: 1, eq: run([...head(bus), { type: 'ct', desig: 'T1' }, { type: 'vt', desig: 'T5' }, { type: 'es', desig: 'Q8' }, { type: 'cse', desig: 'X1' }]), feeds: { item: order[i] ? order[i].id : '', w: 'lv' } };
    if (!order[i]) delete inc.feeds;
    const vt = { id: 'lv' + i, name: 'Busbar VT ' + (i + 1), kind: 'vt', side: 1, eq: run([{ type: 'vt', desig: 'T5', bus }]) };
    const fdrs = Array.from({ length: per(i) }, () => ({ id: 'lf' + nF, name: 'Feeder ' + (++nF), kind: 'cable', side: 1, eq: feeder(bus) }));
    const ss = nS < nAux && (i === 0 || i === ns - 1) ? Array.from({ length: i === 0 ? Math.min(nAux, ns > 1 ? 1 : nAux) : nAux - nS }, () => ({ id: SS_PREFIX + nS, name: 'Station service ' + (++nS), kind: 'cable', side: 1, eq: feeder(bus) })) : [];
    const seq = i === 0 && ns > 1 ? [...ss, ...fdrs, vt, inc] : [inc, vt, ...fdrs, ...ss];
    for (const b of seq) { b.col = col++; bays.push(b); }
    lv.buses.push({ id: bus, name: ns > 1 ? 'Bus section ' + (i + 1) : cl.kv + ' kV bus', s: 0, from, to: col - 1 });
    nV++;
    if (i < ns - 1) {
      const next = 'lu' + (i + 2);
      bays.push({ id: 'ls' + (i + 1), name: ns > 2 ? 'Bus section ' + (i + 1) + '-' + (i + 2) : 'Bus section', kind: 'coupler', col, side: 1, inline: true, bus, span: 2,
        eq: run([{ type: 'cb', desig: 'Q0', bus }, { type: 'ct', desig: 'T1' }, { type: 'ds', desig: 'Q2', bus: next }]) });
      col += 2;
    }
  }
  if (ns === 1) lv.buses[0].name = cl.kv + ' kV bus';
  lv.bays = bays;
  return lv;
}

/* ---- An indoor substation: every switchboard under one roof ---------------------------------
   The way a substation in a town is built (a 150/20 kV GIS substation, a 132/11 kV indoor
   substation): one building, from the gate end, of the control and relay rooms, the gas-insulated
   switchgear hall and the lower voltage switchroom, their back walls in one line; the transformers
   outside behind it, each in its bund with fire walls to its neighbours, far enough from the
   building for their oil (IEC 61936-1 Table 3), their HV and LV cable boxes connected by cable
   in trenches, and the transformer road beyond them for a low loader. Lines and cables come in
   underground to the hall's cable end modules. Nothing live stands in the open: the building
   takes a lightning protection system of its own (IEC 62305) and no masts are needed.         */

/* The higher voltage board: per busbar section its lines and cables, its transformer feeders
   next to the bus section and its busbar VT, the spares at the end the hall is extended from.
   Each circuit bay: the three-position disconnector (Q1) and breaker on the busbar, CTs, the
   line VT on a line or cable, the fast-acting earthing switch and the cable end module.       */
function hvBoard(ctx) {
  const { d, o, y } = ctx;
  const gis = y.indoor === 'gis', ns = y.scheme === 'sbbs' ? 2 : 1;
  const mk = list => list.map((e, i) => newEl(d, e.type, R2(0.3 * (i + 1)), Object.assign({ desig: e.desig }, e.bus ? { bus: e.bus } : {})));
  const head = bus => gis ? [{ type: 'ds', desig: 'Q1', bus }, { type: 'cb', desig: 'Q0' }] : [{ type: 'cb', desig: 'Q0', bus }];
  const share = (n, i) => Math.floor(n / ns) + (i < n % ns ? 1 : 0);
  let col = 0, nL = 0, nC = 0, nT = 0, nS = 0;
  const bays = [];
  for (let i = 0; i < ns; i++) {
    const bus = 'u' + (i + 1), from = col;
    const circ = [];
    for (let k = share(o.lines, i); k > 0; k--) circ.push({ kind: 'line', name: 'Line ' + (++nL), eq: mk([...head(bus), { type: 'ct', desig: 'T1' }, { type: 'vt', desig: 'T5' }, { type: 'es', desig: 'Q8' }, { type: 'cse', desig: 'X1' }]) });
    for (let k = share(o.cables, i); k > 0; k--) circ.push({ kind: 'cable', name: 'Cable ' + (++nC), eq: mk([...head(bus), { type: 'ct', desig: 'T1' }, { type: 'vt', desig: 'T5' }, { type: 'es', desig: 'Q8' }, { type: 'cse', desig: 'X1' }]) });
    const txb = [];
    for (let k = share(o.txs, i); k > 0; k--) { nT++; txb.push({ kind: 'tx', name: 'Transformer ' + nT, eq: mk([...head(bus), { type: 'ct', desig: 'T1' }, { type: 'es', desig: 'Q8' }, { type: 'cse', desig: 'X1' }]), feeds: { item: 'tr' + nT, w: 'hv' } }); }
    const vt = { kind: 'vt', name: 'Busbar VT ' + (i + 1), eq: mk([{ type: 'vt', desig: 'T5', bus }]) };
    const sp = i === ns - 1 ? Array.from({ length: o.spares }, () => ({ kind: 'spare', name: 'Spare bay ' + (++nS), eq: [] })) : [];
    const seq = i === 0 && ns > 1 ? [...circ, vt, ...txb] : [...txb, vt, ...circ, ...sp];
    for (const b of seq) { b.id = 'b' + col; b.col = col++; b.side = 1; bays.push(b); }
    y.buses.push({ id: bus, name: ns > 1 ? 'Bus section ' + (i + 1) : y.kv + ' kV bus', s: 0, from, to: col - 1 });
    if (i < ns - 1) {
      bays.push({ id: 'b' + col, name: 'Bus section', kind: 'coupler', col, side: 1, inline: true, bus, span: 2,
        eq: mk([{ type: 'cb', desig: 'Q0', bus }, { type: 'ct', desig: 'T1' }, { type: 'ds', desig: 'Q2', bus: 'u' + (i + 2) }]) });
      col += 2;
    }
  }
  if (ns === 1) { delete y.buses[0].from; delete y.buses[0].to; }
  y.bays = bays;
}

/* The building and the transformers. The higher voltage board's yard frame is the site's (rot
   0): its panel fronts and aisle to the south, its back wall to the north, where the transformers
   stand. The switchroom joins the hall's east end, the control rooms its west end; each end wall
   one of them stands against has its doors moved to the front (indoor.js).                     */
function indoorStation(ctx) {
  const { d, o, y, c } = ctx;
  const Gh = lineup(d, y);
  // The transformers, first where they will stand across (their size sets the switchroom's incomers)
  const list = [];
  if (o.txs > 0) {
    for (let n = 1; n <= o.txs; n++) {
      const it = { id: 'tr' + n, type: 'tx', x: 0, y: 0, rot: 270, desig: 'TR' + n, P: txParams(o, c), yard: y.id };
      d.items.push(it);
      list.push({ it, bay: y.bays.find(b => b.feeds && b.feeds.item === it.id) });
    }
  }
  // The switchroom: one bus section per transformer, as on any indoor board
  let lvy = null;
  if (list.length && o.lvMode === 'indoor') {
    lvy = indoorBoard(ctx, list.map(t => t.it), c.kv >= 132 ? 2 : 1);
    lvy.rot = 0;
    lvy.fig.joinL = 1;
  }
  houseStation(ctx, Gh, list, lvy, true);
}
/* The building of an indoor substation round its higher voltage board y (its line-up Gh), the
   switchroom lvy joined to the hall's east end, and the transformers in list ({ it, bay }) in a
   row behind them. add: lvy is new, put in the design. Also how Arrange lays out an indoor
   substation drawn on the single line diagram. */
export function houseStation(ctx, Gh, list, lvy, add) {
  const { d, o, y, c } = ctx;
  let P0 = null, G0 = null;
  if (list.length) { P0 = resolveParams(DEFS.tx, list[0].it.P, c); G0 = txOutline(P0); }
  const Hh = houseOf(Gh), Hm = lvy ? houseOf(lineup(d, lvy)) : null;
  const L0 = c.kv >= 132 ? 22 : 18, W0 = Math.max(10, Math.min(14, R2(Hh.W)));
  // West to east from x = 0: the control rooms, the hall, the switchroom; back walls on yb
  const yb = 0, bx1 = o.building ? L0 : 0;
  y.rot = 0; y.x = R2(bx1 - Hh.u0); y.y = R2(yb - Hh.s1);
  if (o.building) y.fig.joinL = 1;
  if (lvy) { y.fig.joinR = 1; lvy.x = R2(y.x + Hh.u1 - Hm.u0); lvy.y = R2(yb - Hm.s1); if (add) d.yards.push(lvy); }
  const hallR = rc(bx1, yb - Hh.W, bx1 + Hh.L, yb), mvR = lvy ? rc(hallR.x1, yb - Hm.W, hallR.x1 + Hm.L, yb) : null;
  if (o.building) {
    const bld = { id: 'cb1', type: 'bld', x: R2(L0 / 2), y: R2(yb - W0 / 2), rot: 0, desig: 'B1', P: { L: L0, W: W0, H: 4.5, label: 'Control and relay rooms' } };
    bld.r = rc(0, yb - W0, L0, yb);
    d.items.push(bld);
    ctx.bld = bld;
  }
  if (lvy) ctx.lvb = { id: lvy.id, x: R2((mvR.x0 + mvR.x1) / 2), y: R2((mvR.y0 + mvR.y1) / 2), yard: lvy, r: mvR, joined: true };
  ctx.hall = { r: hallR, yb };
  if (!list.length) return;
  /* The row behind the building: HV side (+x of the unit) to the building, the LV side and the
     rails it is rolled out on to the road. Each unit's tank stands its oil's distance G (IEC
     61936-1, to a non-combustible wall) and a little more from the back wall; neighbours 3.5 m
     apart between bunds, a fire wall between them where that is under G. */
  // (measured standing at the origin, wherever a unit drawn on the single line diagram stands now)
  const P1 = Object.assign({}, list[0].it.P); delete P1.fw;
  const S1 = layoutItem(d, Object.assign({}, list[0].it, { x: 0, y: 0, P: P1 })), R0 = S1.items[list[0].it.id], fx = R0.out.foot.x, b0 = itemBounds(S1).get(list[0].it.id);
  const bundHalf = Math.max(Math.abs(b0.y0), Math.abs(b0.y1)), bundAlong = Math.max(Math.abs(b0.x0), Math.abs(b0.x1));
  const G = oilClearance(P0.oil).other;
  const ytx = yb + Math.max(G + 0.6 + fx, 0.3 + TR.power + 0.6 + bundHalf);
  const pitch = 2 * bundAlong + 3.5, x1 = mvR ? mvR.x1 : hallR.x1, xm = (hallR.x0 + x1) / 2;
  list.forEach((t, i) => { t.it.x = R2(xm + (i - (list.length - 1) / 2) * pitch); t.it.y = R2(ytx); t.u = t.it.x; t.sx = ytx; });
  const foot = P0.L + 2 * G0.radD + 1.0;
  list.forEach((L, i) => {
    const sides = [];
    for (const N of [list[i - 1], list[i + 1]]) {
      if (!N || Math.abs(N.u - L.u) - foot >= G) continue;
      const r = L.it.rot * Math.PI / 180, ly = -(N.it.x - L.it.x) * Math.sin(r) + (N.it.y - L.it.y) * Math.cos(r);
      sides.push(ly > 0 ? 'r' : 'l');
    }
    if (sides.length) L.it.P.fw = sides.length === 2 ? 'both' : sides[0];
  });
  ctx.tx = { list, bx: G0.bx + 0.25, by: G0.by, P0, G: G0, cable: lvCable(P0) };
}

/* ---- Secondary: a marshalling kiosk for every bay with a breaker -------------------------
   An outdoor IP55 kiosk (1.2 m wide, 0.6 m deep, on a 0.6 m base) marshals the bay's CT, VT,
   breaker and disconnector wiring to the multicore cables back to the relay room. It stands
   beside the breaker and its CTs, its back against the bay cable trench (the line fitSite runs
   along the yard, 1.6 m past the nearest breaker) so the cables come straight up into it, and
   its doors facing the access way. It keeps out of every phase's plan footprint, and out of the
   reach of live parts and open disconnector blades, with 0.5 m to walk round it. Designations
   run K1, K2... across the site (IEC 81346: K, a location for secondary equipment). */
function placeSecondary(ctx) {
  const { d } = ctx;
  if (ctx.o.kiosks === false) return;
  const S = layoutPlant(d);
  const start = d.items.length;
  const KL = 1.2, KW = 0.6, hx = KL / 2 + 0.2, hy = KW / 2 + 0.2, gap = 0.5;
  // Ground already taken, as world polygons: low plant (bottom under 3.2 m) and live envelopes
  const lowZ = q => q.k === 'box' ? q.c[2] - q.s[2] / 2 : q.k === 'cyl' || q.k === 'ins' ? Math.min(q.p[2], q.p[2] + q.a[2] * q.len) - q.r : q.k === 'lat' ? Math.min(q.p[2], q.q[2]) : q.k === 'sph' || q.k === 'ring' ? q.c[2] - (q.r || 0) : 0;
  const low = S.prims.filter(q => ['eq', 'bus', 'item', 'bld'].includes(q.L) && q.k !== 'tube' && lowZ(q) < 3.2);
  const polys = project(low, { mode: 'plan' }).map(s => s.t === 'circle' || s.t === 'ring' ? [[s.c[0] - s.r, s.c[1] - s.r], [s.c[0] + s.r, s.c[1] + s.r]] : s.pts);
  for (const R of Object.values(S.els)) {
    const F = R.F, x0 = R.el.x - R.len / 2, x1 = R.el.x + R.len / 2;
    for (const l of R.live || []) {
      const y = F.ph[l.k] != null ? F.ph[l.k] : 0, r = Math.max(l.halfW || 0, l.reach || 0) + 0.3;
      polys.push([[x0, y - r], [x1, y - r], [x1, y + r], [x0, y + r]].map(v => F.toWorld([v[0], v[1], 0])));
    }
  }
  // Every bay's phases, from the outer phase to the outer phase and the length of the bay: no
  // kiosk stands under or between them, only beside the bay
  for (const B of S.bays) {
    if (!B.placed.length) continue;
    const hw = Math.max(0.5, ...B.placed.flatMap(R => (R.live || []).map(l => Math.max(l.halfW || 0, l.reach || 0)))) + 0.3;
    const y0 = Math.min(...B.F.ph) - hw, y1 = Math.max(...B.F.ph) + hw;
    polys.push([[B.x0, y0], [B.x1, y0], [B.x1, y1], [B.x0, y1]].map(v => B.F.toWorld([v[0], v[1], 0])));
  }
  // The trench line of each yard side, in bay x, as fitSite lays it
  const trenchX = {};
  for (const yd of d.yards) for (const side of [1, -1]) {
    if (isIndoor(yd)) continue;
    const cbs = yd.bays.filter(b => !b.inline && !isEnd(b) && b.side === side && b.eq.length).map(b => b.eq.find(e => e.type === 'cb' || e.type === 'cbdt' || e.type === 'hyb')).filter(Boolean);
    if (cbs.length) trenchX[yd.id + ':' + side] = Math.min(...cbs.map(e => e.x)) + 1.2 + 0.4;
  }
  // The trench strips themselves (0.9 m wide): a kiosk stands against one, never on one
  const trenches = [];
  for (const yd of d.yards) {
    const cY = figs(yd), yaw = yd.rot * Math.PI / 180, c = Math.cos(yaw), s = Math.sin(yaw);
    for (const side of [1, -1]) {
      const tx = trenchX[yd.id + ':' + side];
      if (tx == null) continue;
      const cols = yd.bays.filter(b => !b.inline && !isEnd(b) && b.side === side && b.eq.length).map(b => b.col);
      const ua = Math.min(...cols) * cY.W - 6, ub = (Math.max(...cols) + 1) * cY.W, s0 = side * tx - 0.45, s1 = side * tx + 0.45;
      trenches.push([[ua, s0], [ub, s0], [ub, s1], [ua, s1]].map(v => [yd.x + v[0] * c - v[1] * s, yd.y + v[0] * s + v[1] * c]));
    }
  }
  let n = 0;
  const unplaced = [];
  // (Arrange: kiosks for the bays in ctx.only alone, numbered on from those the site has)
  const taken = new Set(d.items.flatMap(i => [i.id, i.desig]));
  const nextK = () => { do n++; while (taken.has('mk' + n) || taken.has('K' + n)); };
  // Cull distant obstacles before projecting into a breaker's local frame. Keep
  // the exact local tests (including for yards turned off the drawing axes).
  const bounds = polys.map(ofPts);
  for (const B of S.bays) {
    const bay = B.bay, F = B.F;
    if (bay.kind === 'spare' || B.indoor) continue;   // (a panel's wiring is in its own low-voltage compartment)
    if (ctx.only && !ctx.only.has(bay.id)) continue;
    const co = Math.cos(F.yaw), si = Math.sin(F.yaw);
    const local = p => { const x = p[0] - F.origin[0], y = p[1] - F.origin[1]; return [x * co + y * si, -x * si + y * co]; };
    const tbox = trenches.map(P => ofPts(P.map(local)));
    for (const cb of B.placed.filter(R => R.el.type === 'cb' || R.el.type === 'cbdt' || R.el.type === 'hyb')) {
    const tx = trenchX[B.yardId + ':' + bay.side];
    // Against the trench where it runs past this breaker (a breaker and a half diameter has three)
    const xt = tx != null && Math.abs(cb.el.x + 1.6 - tx) < 0.6 ? tx : cb.el.x + 1.6;
    // Past the trench (doors to the line side) first, then on the breaker's side of it (doors to
    // the busbar), then a little further along the bay where a crowded yard leaves no gap
    const xs = F.inline ? [0, 1, -1, 2, -2, 3, -3, 4, -4].map(k => [cb.el.x + k, 1]) : [[xt + 0.5 + hy, 1], [xt - 0.5 - hy, -1]];
    for (const dx of [0.5, 1.0, 1.5, 2.0, 2.5, 3.0]) if (!F.inline) xs.push([xt + 0.5 + hy + dx, 1]);
    // Inside the bay's own column first, then into the space towards the next one
    const ys = [];
    const reach = F.inline ? Math.max(10, F.W) : F.W * 0.8;
    for (let y = 0; y <= reach; y += 0.05) ys.push(+y.toFixed(2));
    const inside = y => Math.abs(y) + hx <= F.W / 2;
    const order = [...ys.filter(inside), ...ys.filter(inside).map(y => -y), ...ys.filter(y => !inside(y)), ...ys.filter(y => !inside(y)).map(y => -y)];
    let at = null;
    const nearby = [];
    const left = Math.min(...xs.map(v => v[0])) - hy - gap, right = Math.max(...xs.map(v => v[0])) + hy + gap;
    const across = reach + hx + gap;
    const area = ofPts([F.toWorld([left, -across, 0]), F.toWorld([right, across, 0])]);
    const square = Math.abs(si * co) < 1e-9;
    for (let i = 0; i < bounds.length; i++) {
      if (square && !hits(bounds[i], area, 0.001)) continue;
      nearby.push(ofPts(polys[i].map(local)));
    }
    for (const [x, f] of xs) {
      // Hundreds of candidate offsets share the same x. Test only boxes
      // crossing this strip, preserving the original order of candidates.
      const near = nearby.filter(q => x - hy - gap < q.x1 && x + hy + gap > q.x0);
      const cuts = tbox.filter(q => x - hy < q.x1 - 0.01 && x + hy > q.x0 + 0.01);
      for (const y of order) {
        if (near.some(q => y - hx - gap < q.y1 && y + hx + gap > q.y0)) continue;
        if (cuts.some(q => y - hx < q.y1 - 0.01 && y + hx > q.y0 + 0.01)) continue;
        at = [x, y, f]; break;
      }
      if (at) break;
    }
    if (!at) { unplaced.push(B); continue; }
    const w = F.toWorld([at[0], at[1], 0]);
    const rot = ((F.yaw * 180 / Math.PI + 90 * at[2]) % 360 + 360) % 360;
    nextK();
    d.items.push({ id: 'mk' + n, type: 'kiosk', x: R2(w[0]), y: R2(w[1]), rot: R2(rot), desig: 'K' + n, yard: B.yardId, bays: [bay.id], P: { L: KL, W: KW, H: 1.5 } });
    polys.push([[-hy, -hx], [hy, -hx], [hy, hx], [-hy, hx]].map(v => F.toWorld([at[0] + v[0], at[1] + v[1], 0])));
    bounds.push(ofPts(polys[polys.length - 1]));
    }
  }
  // A bay with no room beside it (outdoor MV bays at 5.5 to 6 m pitch) shares the nearest kiosk
  // of its switchyard, as such bays usually do
  for (const B of unplaced) {
    const o = B.F.toWorld([0, 0, 0]);
    let best = null, bd = Infinity;
    for (const it of d.items) if (it.type === 'kiosk' && it.yard === B.yardId) { const dd = Math.hypot(it.x - o[0], it.y - o[1]); if (dd < bd) { bd = dd; best = it; } }
    if (best && !best.bays.includes(B.bay.id)) best.bays.push(B.bay.id);
  }
  // The site pass starts with exactly this plant plus the new kiosks.
  if (!ctx.only && !d.wires?.length) {
    for (const it of d.items.slice(start)) layoutItem(d, it, S);
    ctx.plant = S;
  }
}

/* ---- Site: roads, buildings, trenches, masts, then the land around it all ----------------- */
/* The civil works are laid out the way a principal engineer arranges them on an AIS site plan:

     transformer road   one road from the gate along the outer side of the transformers, close
                        enough that a low loader stands beside each plinth (a short hardstanding
                        runs in where bays keep the road further off), 5 m between kerbs; at the
                        far end it bends (12 m inside radius) into an inspection road along the
                        end of the yard, which finishes in a turning head past the last bay; or,
                        where plant is in the way, the road ends in a turning head past the last
                        transformer. No road runs through a bay or under its equipment.
     buildings          the control building beside the road just inside the gate, on the yard
                        side, the fire separation from the transformers kept; an indoor
                        switchgear building across the road from the transformers, clear of
                        the bays and of the lines leaving them
     cable trenches     a main trench along each row of bays, between the breakers and their
                        current transformers where the plinths leave a clear lane, branches to
                        the marshalling kiosks and the transformers, a collector trench along
                        the building into which every main trench runs; power cable trenches
                        from the transformers to an indoor switchgear building; ducts wherever
                        a trench crosses a road
     the land           E from live parts to the fence and room round the civil works

   The yard's frame is taken as the site's (rot 0), as the Quick Builder lays it out.           */
const ROAD = { W: 5, R: 12, K: 0.15, arm: 7, setback: 3 };
const TR = { main: 0.9, branch: 0.6, power: 1.2 };

const rc = (x0, y0, x1, y1) => ({ x0: Math.min(x0, x1), y0: Math.min(y0, y1), x1: Math.max(x0, x1), y1: Math.max(y0, y1) });
const hits = (a, b, m = 0) => a.x0 < b.x1 + m && a.x1 > b.x0 - m && a.y0 < b.y1 + m && a.y1 > b.y0 - m;
function ofPts(pts) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const p of pts) {
    x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]);
    x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]);
  }
  return { x0, y0, x1, y1 };
}

// A primitive's plan rectangle and the height of its underside
function primRect(p) {
  if (p.k === 'box') {
    const c = Math.cos(p.yaw || 0), s = Math.sin(p.yaw || 0), hx = p.s[0] / 2, hy = p.s[1] / 2;
    const ex = Math.abs(hx * c) + Math.abs(hy * s), ey = Math.abs(hx * s) + Math.abs(hy * c);
    return { r: rc(p.c[0] - ex, p.c[1] - ey, p.c[0] + ex, p.c[1] + ey), z: p.c[2] - p.s[2] / 2 };
  }
  if (p.k === 'cyl' || p.k === 'ins') {
    const e = [p.p[0] + p.a[0] * p.len, p.p[1] + p.a[1] * p.len, p.p[2] + p.a[2] * p.len], r = Math.max(p.r, p.r2 || 0);
    return { r: rc(Math.min(p.p[0], e[0]) - r, Math.min(p.p[1], e[1]) - r, Math.max(p.p[0], e[0]) + r, Math.max(p.p[1], e[1]) + r), z: Math.min(p.p[2], e[2]) };
  }
  if (p.k === 'lat') {
    const h = p.w / 2;
    return { r: rc(Math.min(p.p[0], p.q[0]) - h, Math.min(p.p[1], p.q[1]) - h, Math.max(p.p[0], p.q[0]) + h, Math.max(p.p[1], p.q[1]) + h), z: Math.min(p.p[2], p.q[2]) };
  }
  return null;
}

/* What the civil works keep clear of, from the design as it stands: the bays' strips, the
   lines leaving line bays, the plant and buildings, and every foundation on the ground. */
function siteScene(d, S = layoutPlant(d)) {
  const bounds = itemBounds(S);
  const strips = S.bays.map(b => ({ r: ofPts(b.strip), b }));
  // (the sealing ends a bay's cables come up at by a phase-shifting transformer, and the bends below them)
  for (const e of S.ends || []) strips.push({ r: ofPts(e.room), b: S.bays.find(b => b.id === e.o) || { bay: {} } });
  const exits = [];
  for (const b of S.bays) {
    if (b.bay.kind !== 'line') continue;
    const r = ofPts(b.strip), cx = (r.x0 + r.x1) / 2, cy = (r.y0 + r.y1) / 2, ax = Math.cos(b.F.yaw), ay = Math.sin(b.F.yaw);
    for (const R of b.placed) {
      if (R.el.type !== 'gantry') continue;
      const p = b.F.toWorld([R.el.x, 0, 0]), sg = (p[0] - cx) * ax + (p[1] - cy) * ay >= 0 ? 1 : -1;
      if (Math.abs(ay) > Math.abs(ax)) exits.push(rc(r.x0, p[1], r.x1, p[1] + sg * Math.sign(ay) * 1e4));
      else exits.push(rc(p[0], r.y0, p[0] + sg * Math.sign(ax) * 1e4, r.y1));
    }
  }
  const items = {};
  for (const R of Object.values(S.items)) {
    if (['road', 'trench', 'duct'].includes(R.item.type)) continue;
    const b = bounds.get(R.item.id);
    if (!isFinite(b.x0)) continue;
    const f = R.out.foot ? ofPts([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, e]) => R.toWorld([a * R.out.foot.x, e * R.out.foot.y, 0]))) : b;
    items[R.item.id] = { box: b, foot: f, type: R.item.type, P: R.P };
  }
  const plinths = [], feet = {}, bayIds = new Set(S.bays.map(b => b.id));
  for (const p of S.prims) {
    if (p.L !== 'eq' && p.L !== 'bus') continue;
    if (p.m === 'cond' || p.m === 'cable' || p.m === 'cu' || p.m === 'steelw') continue;
    const q = primRect(p);
    if (q && q.z < 0.4) {
      plinths.push(q.r);
      /* Whole footprint of each piece of bay equipment, legs and the ground between them. The
         bay's own structures (gantry legs at both ends) stay as separate pads: merged, they
         would cover the whole bay and leave no lane for the main cable trench.               */
      if (p.L === 'eq' && p.o && !bayIds.has(p.o)) { const f = feet[p.o]; feet[p.o] = f ? rc(Math.min(f.x0, q.r.x0), Math.min(f.y0, q.r.y0), Math.max(f.x1, q.r.x1), Math.max(f.y1, q.r.y1)) : q.r; }
    }
  }
  return { S, strips, exits, items, plinths, feet: Object.values(feet) };
}

// (the cable box of the winding a transformer feeds a switchboard from: a three-winding unit has two there)
const boxTo = (S, id, yard) => { const R = S.items[id], B = S.bays.find(b => b.yardId === yard && b.bay.feeds && b.bay.feeds.item === id); return R && R.term[(B && isLow(B.bay.feeds.w) ? B.bay.feeds.w : 'lv') + 'Cable']; };
function fitSite(ctx) {
  const { d, o, y, c } = ctx;
  const tx = ctx.tx, K = ROAD.K, Wr = ROAD.W;
  // (Arrange: ctx.board, a switchboard drawn on the single line diagram, goes where the builder's
  // own would, so where it was drawn takes no room; ctx.board2, a second one a three-winding
  // transformer feeds, beside it)
  const own = ctx.board || null, own2 = (own && ctx.board2) || null, drawn = d.yards.slice();
  if (own) d.yards = drawn.filter(v => v !== own && v !== own2);
  let sc = siteScene(d, own ? undefined : ctx.plant);
  delete ctx.plant;
  if (own) d.yards = drawn;
  const allStrips = sc.strips.map(s => s.r);
  const hvStrips = sc.strips.filter(s => s.b.yardId === y.id);
  const itemBoxesNow = () => Object.values(sc.items).map(v => v.box);
  const txs = tx ? tx.list.filter(t => sc.items[t.it.id]).map(t => ({ t, id: t.it.id, x: t.it.x, bund: sc.items[t.it.id].box, tank: sc.items[t.it.id].foot, oil: +sc.items[t.it.id].P.oil || 0 })) : [];
  // The side of the yard the transformer road runs along: the transformers' side, else the side with no lines
  const sd = txs.length ? Math.sign(txs[0].t.bay.side * Math.cos(y.rot * Math.PI / 180)) || -1 : (hvStrips.some(s => s.b.bay.side < 0 && s.b.bay.kind === 'line') ? 1 : -1);
  const out = v => sd * v;                                   // measured outward, toward the road
  const edgeOut = r => sd > 0 ? r.y1 : r.y0, edgeIn = r => sd > 0 ? r.y0 : r.y1;
  // (an outdoor lower voltage yard; a switchroom is a room of the building in an indoor substation)
  const hasLVyard = d.yards.some(q => q !== y && !isIndoor(q));
  const inHV = !!ctx.inHV;
  // The transformer road's inner kerb clears the transformer bunds and the bays on its side (and,
  // in an indoor substation, the LV cable trench along the row between them)
  let inner = -Infinity;
  for (const T of txs) inner = Math.max(inner, out(edgeOut(T.bund)) + (inHV ? 1.9 : 1.0));
  for (const s of hvStrips) if (s.b.bay.side === sd) inner = Math.max(inner, out(edgeOut(s.r)) + (c.kv >= 220 ? 3 : 1.5));
  // (a synchronous condenser reaches further out than the transformers do: the road runs past it)
  for (const [id, v] of Object.entries(sc.items)) if (v.type === 'syncon') {
    const R = sc.S.items[id], F = R.out.foot, far = out(edgeOut(ofPts([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => R.toWorld([a * F.x, b * F.y, 0])))));
    if (far > out(y.y)) inner = Math.max(inner, far + 1.0);
  }
  // (open LV bushings feeding a switchboard come down to sealing ends beyond the bund, and no
  // vehicle on the road comes within reach of those)
  const openLV = new Set();
  for (const T of txs) {
    const R = sc.S.items[T.id], cl = own ? classOf(own.kv) : yardClass(+o.lv || 11);
    if (R.item.type !== 'tx' || !R.term.lv || R.term.lvCable) continue;
    // (into an outdoor yard, the span to its landing gantry can hang too low over the hardstanding)
    if (o.lvMode === 'outdoor' && !own && o.ease && o.ease.road) openLV.add(T.id);
    if (!own && o.lvMode !== 'indoor') continue;
    const Q = sealingEnds(sc.S, R, 'lv', cl, c.W);
    openLV.add(T.id);
    inner = Math.max(inner, ...R.term.lv.map((_, j) => out(Q.top(j)[1])).map(v => v + vehicleClear(Nof(cl).N) + BUNDLE_SP / 2 + 0.1 - K));
  }
  if (!isFinite(inner)) inner = out(y.y) + 6;
  if (o.ease) inner += o.ease.road;
  const roadY = sd * (inner + K + Wr / 2);
  const roadOut = out(roadY) + Wr / 2 + K;                    // outer edge of the road, outward measure
  const civil = [];                                           // rects of the civil works, with their run direction
  const items = [];

  // Indoor switchgear across the road from the transformers, clear of bays and lines: the
  // switchboard in its building (indoor.js), the panels' backs and cable entries to the
  // transformers, its doors and feeder cables away from them
  let lvb = ctx.lvb || null, lvb2 = null;
  const boardsAt = () => [lvb, lvb2].filter(Boolean);
  if (!lvb && (own || (o.txs > 0 && o.lvMode === 'indoor' && txs.length))) {
    const rot = sd > 0 ? 180 : 0, ux = rot ? -1 : 1;
    // Sections in the order the transformers stand along the board's u
    const order = txs.slice().sort((a, b) => ux * (a.x - b.x)).map(T => T.t.it);
    const lvy = own || indoorBoard(ctx, order, c.kv >= 132 ? 2 : 1);
    lvy.rot = rot;
    const H = houseOf(lineup(d, lvy)), Lb = H.L, Wb = H.W;
    let face = (o.roads ? roadOut : inner) + ROAD.setback;
    for (const T of txs) face = Math.max(face, out(edgeOut(T.tank)) + oilClearance(T.oil).other + 0.6);
    const bbH = txs.length ? null : extent(d, sc.S);
    const yc = sd * (face + Wb / 2), x0 = o.switchNearGate ? y.x + c.W : txs.length ? txs.reduce((a, T) => a + T.x, 0) / txs.length : (bbH.x0 + bbH.x1) / 2;
    const busy = allStrips.map(r => [r, 2]).concat(sc.exits.map(r => [r, 1.5]), itemBoxesNow().map(r => [r, 2]));
    // (with three-winding transformers and an outdoor yard beyond them: past that yard's end, never
    // between two of its bays, where the board's feeders would leave under its busbars)
    if (txs.some(T => T.t.it.type === 'tx3')) for (const q of d.yards) {
      const rs = q === y ? [] : sc.strips.filter(s => s.b.yardId === q.id).map(s => s.r);
      if (rs.length) busy.push([rs.reduce((a, r) => rc(Math.min(a.x0, r.x0), Math.min(a.y0, r.y0), Math.max(a.x1, r.x1), Math.max(a.y1, r.y1))), 3]);
    }
    let at = null;
    for (let k = 0; k <= 400 && at == null; k++) {
      const x = x0 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.5, r = rc(x - Lb / 2, yc - Wb / 2, x + Lb / 2, yc + Wb / 2);
      if (!busy.some(([b, m]) => hits(r, b, m))) at = x;
    }
    if (at == null) at = x0;
    // The yard's origin from the building's centre: the house's middle in the yard frame, turned
    const um = (H.u0 + H.u1) / 2, smid = (H.s0 + H.s1) / 2;
    lvy.x = R2(at - ux * um); lvy.y = R2(yc - ux * smid);
    if (!own) d.yards.push(lvy);
    lvb = { id: lvy.id, x: R2(at), y: R2(yc), yard: lvy, r: rc(at - Lb / 2, yc - Wb / 2, at + Lb / 2, yc + Wb / 2) };
    ctx.lvb = lvb;
    if (own2) {
      // (its back in line with the first's, so one trench along both takes the cables of each)
      own2.rot = rot;
      const Q = houseOf(lineup(d, own2)), y2 = sd * (face + Q.W / 2);
      let a2 = null;
      busy.push([lvb.r, 4]);
      for (let k = 0; k <= 400 && a2 == null; k++) {
        const x = at + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.5, r = rc(x - Q.L / 2, y2 - Q.W / 2, x + Q.L / 2, y2 + Q.W / 2);
        if (!busy.some(([b, m]) => hits(r, b, m))) a2 = x;
      }
      if (a2 == null) a2 = lvb.r.x1 + 4 + Q.L / 2;
      own2.x = R2(a2 - ux * (Q.u0 + Q.u1) / 2); own2.y = R2(y2 - ux * (Q.s0 + Q.s1) / 2);
      lvb2 = { id: own2.id, x: R2(a2), y: R2(y2), yard: own2, r: rc(a2 - Q.L / 2, y2 - Q.W / 2, a2 + Q.L / 2, y2 + Q.W / 2) };
    }
  }

  /* The ring road. Everything the road must keep clear of (bays, kiosks, transformer bunds, the
     outdoor lower voltage yard) is boxed; the ring runs round the box, 5 to 6 m off it, with
     quarter bends at the corners (12 m inside radius, so a low loader turns). Where the
     transformers stand at the edge of the works the ring's own leg is the transformer road, close
     enough that a low loader stands beside each plinth; where the lower voltage yard lies beyond
     the transformers, the transformer road is a cross road between the two legs. One entrance
     road comes in from the gate in the west fence, with the control building and its car park
     beside it, outside the ring.                                                                */
  let bld = ctx.bld || null, main = null, spur = null;
  const aprons = [];
  const bb0 = extent(d, lvb ? layoutPlant(d) : sc.S);
  const L0 = c.kv >= 220 ? 30 : 22, Wb0 = c.kv >= 220 ? 12 : 10;     // the control building
  let Cb = isFinite(bb0.x0) ? rc(bb0.x0, bb0.y0, bb0.x1, bb0.y1) : null;
  for (const r of allStrips.concat(Object.values(sc.items).filter(v => ['kiosk', 'tx', 'tx3', 'pst'].includes(v.type)).map(v => v.box), txs.map(T => T.bund)))
    Cb = Cb ? rc(Math.min(Cb.x0, r.x0), Math.min(Cb.y0, r.y0), Math.max(Cb.x1, r.x1), Math.max(Cb.y1, r.y1)) : r;
  const Rr = ROAD.R, Rc = Rr + Wr / 2, half = Wr / 2 + K, mR = c.kv >= 220 ? 6 : 5;
  const dirOf = h => [Math.round(Math.cos(h * Math.PI / 180)), Math.round(Math.sin(h * Math.PI / 180))];
  const rec = (id, desig, x0, y0, h, L, extra) => {
    const [dx, dy] = dirOf(h);
    const it = { id, type: 'road', x: R2(x0 + dx * L / 2), y: R2(y0 + dy * L / 2), rot: h, desig, P: Object.assign({ L: R2(L), W: Wr, cl: 'on', tag: 'off' }, extra) };
    items.push(it);
    return { it, s: [x0, y0], dx, dy, L };
  };
  const legRect = l => rc(Math.min(l.s[0], l.s[0] + l.dx * l.L) - (l.dx ? 0 : half), Math.min(l.s[1], l.s[1] + l.dy * l.L) - (l.dy ? 0 : half), Math.max(l.s[0], l.s[0] + l.dx * l.L) + (l.dx ? 0 : half), Math.max(l.s[1], l.s[1] + l.dy * l.L) + (l.dy ? 0 : half));
  // Where the ring would run: the lightning masts keep inside it whether or not it is built
  const fixedS = txs.length && !hasLVyard && sd < 0, fixedN = txs.length && !hasLVyard && sd > 0;
  // A short hardstanding to each transformer the bays keep the transformer road away from
  const apronsTo = () => {
    for (const T of txs) {
      const face = out(roadY) - Wr / 2, bundOut = out(edgeOut(T.bund));
      if (face - K - bundOut <= 2 || openLV.has(T.id) || (sc.S.ends || []).some(e => e.item === T.id)) continue;
      const len = face - (bundOut + 0.3), ym = sd * (face - len / 2);
      const a = { id: 'rda' + (aprons.length + 1), type: 'road', x: R2(T.x), y: R2(ym), rot: sd > 0 ? 270 : 90, desig: 'RD1', P: { L: R2(len), W: Wr, R: 6, cl: 'off', tag: 'off' } };
      items.push(a); aprons.push({ x: T.x, w: Wr, T });
      civil.push({ r: rc(T.x - Wr / 2 - K, sd * face, T.x + Wr / 2 + K, sd * (bundOut + 0.3)), dir: 'y' });
    }
  };
  // The gap between two rectangles in plan
  const gapOf = (a, b) => Math.hypot(Math.max(0, a.x0 - b.x1, b.x0 - a.x1), Math.max(0, a.y0 - b.y1, b.y0 - a.y1));
  // How far west of xE a building of W across x and spanning y0..y1 stands clear of the transformers'
  // oil (IEC 61936-1's distance to a non-combustible wall, and a little), the bays and the plant
  const clearWest = (xE, W, y0, y1) => {
    const busy = allStrips.map(r => [r, 2]).concat(sc.exits.map(r => [r, 1.5]), itemBoxesNow().map(r => [r, 2]), boardsAt().map(q => [q.r, 2]));
    for (let k = 0; k < 400; k++, xE -= 0.5) {
      const r = rc(xE - W, y0, xE, y1);
      if (txs.every(T => gapOf(T.tank, r) >= oilClearance(T.oil).other + 0.6) && !busy.some(([b, m]) => hits(r, b, m))) break;
    }
    return xE;
  };
  if (o.roads && Cb && o.ring !== false) {
    const busy = allStrips.concat(itemBoxesNow(), boardsAt().map(q => q.r));
    const pad = [0, 0, 0, 0];                                  // extra room west, east, south, north
    const need = 2 * Rc + 2 * (half + 7) + 1;
    let ring = null;
    for (let tries = 0; tries < 16; tries++) {
      const xL = Cb.x0 - mR - half - pad[0], xR = Cb.x1 + mR + half + pad[1];
      let yS = fixedS ? roadY : Cb.y0 - mR - half - pad[2], yN = fixedN ? roadY : Cb.y1 + mR + half + pad[3];
      if (yN - yS < need) { if (fixedN) yS = yN - need; else yN = yS + need; }
      const bendOk = (cx, cy, sx, sy) => {
        for (let a = 0; a <= 90; a += 3) for (let rr = Rr - K; rr <= Rr + Wr + K + 0.01; rr += 0.5) {
          const t = a * Math.PI / 180, px = cx + sx * rr * Math.cos(t), py = cy + sy * rr * Math.sin(t);
          if (busy.some(b => px > b.x0 - 0.5 && px < b.x1 + 0.5 && py > b.y0 - 0.5 && py < b.y1 + 0.5)) return false;
        }
        return true;
      };
      const legsOk = [rc(xL - half, yS - half, xR + half, yS + half), rc(xL - half, yN - half, xR + half, yN + half), rc(xL - half, yS, xL + half, yN), rc(xR - half, yS, xR + half, yN)].every(r => !busy.some(b => hits(r, b, 0.5)));
      const cOk = [[xL + Rc, yS + Rc, -1, -1], [xR - Rc, yS + Rc, 1, -1], [xR - Rc, yN - Rc, 1, 1], [xL + Rc, yN - Rc, -1, 1]].map(v => bendOk(...v));
      // A transformer's hardstanding off the ring's own leg keeps clear of the corner arcs, so
      // each bend keeps its full radius: the arc, the hardstanding's half width and its fillet
      const clr = Rc + Wr / 2 + K + 3.5;
      const apron = T => !hasLVyard && out(roadY) - Wr / 2 - K - out(edgeOut(T.bund)) > 2;
      const apL = txs.every(T => !apron(T) || T.x - xL >= clr), apR = txs.every(T => !apron(T) || xR - T.x >= clr);
      ring = { xL, xR, yS, yN };
      if (legsOk && cOk.every(Boolean) && apL && apR) break;
      if (!cOk[0] || !cOk[3] || !apL) pad[0] += 1.5;
      if (!cOk[1] || !cOk[2] || !apR) pad[1] += 1.5;
      if (!cOk[0] || !cOk[1]) { if (fixedS) { pad[0] += 1; pad[1] += 1; } else pad[2] += 1.5; }
      if (!cOk[2] || !cOk[3]) { if (fixedN) { pad[0] += 1; pad[1] += 1; } else pad[3] += 1.5; }
      if (!legsOk) for (let i = 0; i < 4; i++) pad[i] += 1;
    }
    const { xL, xR, yS, yN } = ring;
    // Four legs meeting at the corners, where they turn on arcs of inside radius R (net.js)
    const S_ = rec('rd1', 'RD1', xL, yS, 0, xR - xL, { tag: 'on', R: Rr });
    const E_ = rec('rd2', 'RD1', xR, yS, 90, yN - yS, { R: Rr });
    const N_ = rec('rd3', 'RD1', xR, yN, 180, xR - xL, { R: Rr });
    const W_ = rec('rd4', 'RD1', xL, yN, 270, yN - yS, { R: Rr });
    main = S_;
    civil.push({ r: legRect(S_), dir: 'x' }, { r: legRect(N_), dir: 'x' }, { r: legRect(E_), dir: 'y' }, { r: legRect(W_), dir: 'y' });
    civil.push({ r: rc(xL - half, yS - half, xL + Rc, yS + Rc), dir: 'b' }, { r: rc(xR - Rc, yS - half, xR + half, yS + Rc), dir: 'b' }, { r: rc(xR - Rc, yN - Rc, xR + half, yN + half), dir: 'b' }, { r: rc(xL - half, yN - Rc, xL + Rc, yN + half), dir: 'b' });
    // The transformer road: the ring's own leg, or a cross road between the two side legs
    let txRoad = null;
    if (txs.length) {
      if (hasLVyard) {
        txRoad = rec('rd5', 'RD1', xL + Wr / 2, roadY, 0, xR - xL - Wr, { tag: 'on' });
        civil.push({ r: legRect(txRoad), dir: 'x' });
      } else txRoad = sd < 0 ? S_ : N_;
      apronsTo();
    }
    // The entrance: from the gate in the west fence to the ring's west leg, level with the
    // transformer road where there is a cross road, else a little way along the leg from the
    // transformer end; the control building and its car park on the side away from that corner
    const tn = txs.length && !inHV ? sd : -1;
    let yG = hasLVyard && txs.length ? roadY : tn < 0 ? yS + Rc + half + 9 : yN - Rc - half - 9;
    yG = Math.max(yS + Rc + half + 6.5, Math.min(yN - Rc - half - 6.5, yG));
    const bs = hasLVyard && txs.length ? -sd : -tn;           // which way from the entrance road the building lies
    const xFace = xL - half, xbE = xFace - 5;
    const Lb = L0, Wb = Wb0, parkW = 5.5;
    const xPark = xbE - Wb - 1 - parkW / 2, xSp0 = xPark - parkW / 2 - 3;
    spur = rec('rd6', 'RD2', xSp0, yG, 0, xFace - xSp0, { tag: 'on' });
    civil.push({ r: rc(xSp0, yG - half, xFace, yG + half), dir: 'x' });
    // The control building, its front (doors, cable entry) to the yard side
    const yb0 = yG + bs * (Wr / 2 + 3), yb1 = yb0 + bs * Lb, ym = (yb0 + yb1) / 2;
    if (o.building && !ctx.bld) {
      bld = { id: 'cb1', type: 'bld', x: R2(xbE - Wb / 2), y: R2(ym), rot: 90, desig: 'B1', P: { L: Lb, W: Wb, H: 4.5, label: 'Control and relay building' } };
      bld.r = rc(xbE - Wb, Math.min(yb0, yb1), xbE, Math.max(yb0, yb1));
      d.items.push(bld);
      // Car park along the building's back, joined to the entrance road
      const lenP = Wr / 2 + 3 + Lb + 1, yPs = yG + bs * Wr / 2, yPm = yPs + bs * lenP / 2;
      items.push({ id: 'rd7', type: 'road', x: R2(xPark), y: R2(yPm), rot: bs > 0 ? 90 : 270, desig: 'RD3', P: { L: R2(lenP), W: parkW, R: 6, cl: 'off', tag: 'off' } });
      civil.push({ r: rc(xPark - parkW / 2 - K, Math.min(yPs, yPs + bs * lenP), xPark + parkW / 2 + K, Math.max(yPs, yPs + bs * lenP)), dir: 'y' });
    } else if (ctx.bld) {
      // (the control rooms are in the building inside the ring: the car park by the entrance road)
      const lenP = 15, yPs = yG + bs * Wr / 2, yPm = yPs + bs * lenP / 2;
      items.push({ id: 'rd7', type: 'road', x: R2(xPark), y: R2(yPm), rot: bs > 0 ? 90 : 270, desig: 'RD3', P: { L: R2(lenP), W: parkW, R: 6, cl: 'off', tag: 'off' } });
      civil.push({ r: rc(xPark - parkW / 2 - K, Math.min(yPs, yPs + bs * lenP), xPark + parkW / 2 + K, Math.max(yPs, yPs + bs * lenP)), dir: 'y' });
    }
    d.items.push(...items);
    ctx.road = { y: yG, x0: 0, x1: xFace, W: Wr };
    ctx.ring = ring;
  } else if (o.roads && Cb) {
    /* No room for the ring (a drawn plot too small for it): one road, the way compact substations
       are reached. It comes in from the gate past the control building and its car park and runs
       on along the transformers (between them and an outdoor lower voltage yard, where there is
       one) to just past the last of them; with no transformers, along the yard to its far end.
       The building stands beside the entrance, on the yard's side of the road, as close to the
       works as the transformers' oil allows.                                                     */
    const bs = -sd, Lb = L0, Wb = Wb0, parkW = 5.5;
    const yb0 = roadY + bs * (Wr / 2 + 3), yb1 = yb0 + bs * Lb;
    const xbE = o.building && !ctx.bld ? clearWest(Cb.x0 - mR, Wb, Math.min(yb0, yb1), Math.max(yb0, yb1)) : Cb.x0 - mR;
    const xPark = xbE - Wb - 1 - parkW / 2, xSp0 = o.building && !ctx.bld ? xPark - parkW / 2 - 3 : xbE - 8;
    spur = rec('rd6', 'RD2', xSp0, roadY, 0, xbE - xSp0, { tag: 'on' });
    civil.push({ r: legRect(spur), dir: 'x' });
    const xEnd = txs.length ? Math.min(Cb.x1, Math.max(...txs.map(T => T.bund.x1)) + 3) : Cb.x1;
    if (xEnd - xbE > 1) { main = rec('rd1', 'RD1', xbE, roadY, 0, xEnd - xbE, { tag: 'on', R: Rr }); civil.push({ r: legRect(main), dir: 'x' }); }
    apronsTo();
    if (o.building && !ctx.bld) {
      bld = { id: 'cb1', type: 'bld', x: R2(xbE - Wb / 2), y: R2((yb0 + yb1) / 2), rot: 90, desig: 'B1', P: { L: Lb, W: Wb, H: 4.5, label: 'Control and relay building' } };
      bld.r = rc(xbE - Wb, yb0, xbE, yb1);
      d.items.push(bld);
      const lenP = Wr / 2 + 3 + Lb + 1, yPs = roadY + bs * Wr / 2, yPm = yPs + bs * lenP / 2;
      items.push({ id: 'rd7', type: 'road', x: R2(xPark), y: R2(yPm), rot: bs > 0 ? 90 : 270, desig: 'RD3', P: { L: R2(lenP), W: parkW, R: 6, cl: 'off', tag: 'off' } });
      civil.push({ r: rc(xPark - parkW / 2 - K, Math.min(yPs, yPs + bs * lenP), xPark + parkW / 2 + K, Math.max(yPs, yPs + bs * lenP)), dir: 'y' });
    }
    d.items.push(...items);
    ctx.road = { y: roadY, x0: 0, x1: xbE, W: Wr };
  } else if (o.building && !ctx.bld) {
    // No roads: the control building on the west of the works, level with the middle of the yard,
    // as close as the transformers' oil allows
    const ym = (bb0.y0 + bb0.y1) / 2, xb = clearWest(Math.min(bb0.x0, ...allStrips.map(r => r.x0)) - 8, Wb0, ym - L0 / 2, ym + L0 / 2);
    bld = { id: 'cb1', type: 'bld', x: R2(xb - Wb0 / 2), y: R2(ym), rot: 90, desig: 'B1', P: { L: L0, W: Wb0, H: 4.5, label: 'Control and relay building' } };
    bld.r = rc(xb - Wb0, ym - L0 / 2, xb, ym + L0 / 2);
    d.items.push(bld);
  }
  // Without the ring, the masts still keep to the ground it would have closed
  if (!ctx.ring && Cb && (o.ring === false || !o.roads)) ctx.ring = { xL: Cb.x0 - mR - half, xR: Cb.x1 + mR + half, yS: fixedS && o.roads ? roadY : Cb.y0 - mR - half, yN: fixedN && o.roads ? roadY : Cb.y1 + mR + half };

  /* Plant that belongs beside the transformers and the control building: the neutral earthing
     resistor of each transformer whose LV winding is star (an earthing transformer with its
     resistor where the LV is delta), the station service transformers fed from the LV or
     tertiary system and, at transmission voltage, a standby generator. Each takes the nearest
     free ground to where it belongs, off the roads, the bays and the transformer bunds.     */
  const occ = [];
  // Only the auxiliary units change between searches. Project each new
  // footprint once instead of rebuilding every bay for every probe.
  sc = siteScene(d);
  const auxStart = d.items.length;
  let indexed = auxStart;
  /* An indoor substation's power cable routes, kept clear of the plant placed next: a collector
     along the building's back wall (where the cables leave by their sleeves, indoor.js), a branch
     to each transformer's HV cable box, and from the LV cable boxes on the road side a trench
     along the row and back round its end to the collector. */
  const reserved = [];
  let cab = null;
  if (inHV && txs.length && ctx.hall) {
    const yC = ctx.hall.yb + 0.3 + TR.power / 2, hw = TR.power / 2;
    const midX = (E, T) => E && E.length ? R2(E.reduce((a, v) => a + v[0], 0) / E.length) : T.x;
    const hv = txs.map(T => ({ T, x: midX(sc.S.items[T.id].term.hvCable, T) }));
    const lv = lvb ? txs.map(T => ({ T, x: midX(boxTo(sc.S, T.id, lvb.id), T) })) : [];
    const yR = Math.max(...txs.map(T => T.bund.y1)) + 0.3 + hw, xE = Math.max(...txs.map(T => T.bund.x1)) + 0.3 + hw;
    const xa = Math.min((bld ? bld.r.x0 : ctx.hall.r.x0) + 0.5, ...hv.map(q => q.x - 1)), xb = Math.max((lvb ? lvb.r.x1 : ctx.hall.r.x1) - 0.5, ...hv.map(q => q.x + 1), lv.length ? xE + hw : -Infinity);
    cab = { yC, yR, xE, hv, lv, xa, xb };
    reserved.push(rc(xa, yC - hw, xb, yC + hw));
    for (const q of hv) reserved.push(rc(q.x - hw, yC, q.x + hw, q.T.bund.y0));
    if (lv.length) reserved.push(rc(Math.min(...lv.map(q => q.x)) - hw, yR - hw, xE + hw, yR + hw), rc(xE - hw, yC, xE + hw, yR));
  }
  // (and off the paving inside the roads' bends and turnings: q over the corner side of its long edge)
  const cornersOf = () => roadCorners(d).map(([K, A, B]) => {
    const l = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1, n = [(A[1] - B[1]) / l, (B[0] - A[0]) / l], s = Math.sign((K[0] - A[0]) * n[0] + (K[1] - A[1]) * n[1]);
    const box = rc(Math.min(K[0], A[0], B[0]), Math.min(K[1], A[1], B[1]), Math.max(K[0], A[0], B[0]), Math.max(K[1], A[1], B[1]));
    return (q, m) => hits(q, box, m) && [[q.x0, q.y0], [q.x1, q.y0], [q.x1, q.y1], [q.x0, q.y1]].some(p => ((p[0] - A[0]) * n[0] + (p[1] - A[1]) * n[1]) * s > -m);
  });
  const corners = cornersOf();
  const spot = (ax, ay, hx, hy, probe, r0 = 0, r1 = 40) => {
    while (indexed < d.items.length) {
      const it = d.items[indexed++];
      const box = itemBounds(layoutItem(d,it)).get(it.id);
      if (box) occ.push(box);
    }
    const blocks = sc.strips.map(s => [s.r, 2.5]).concat(Object.values(sc.items).map(v => [v.box, 1.2]), civil.map(q => [q.r, 0.8]), occ.map(r => [r, 1.2]), reserved.map(r => [r, 0.5]));
    for (const q of boardsAt()) blocks.push([q.r, 1.2]);
    if (ctx.hall) blocks.push([ctx.hall.r, 1.2]);
    for (let r = r0; r <= r1; r += 0.5) for (let k = 0; k < Math.max(1, Math.round(r * 8)); k++) {
      const t = r ? 2 * Math.PI * k / Math.round(r * 8) : 0, x = ax + r * Math.cos(t), y2 = ay + r * Math.sin(t), q = rc(x - hx, y2 - hy, x + hx, y2 + hy);
      if (!blocks.some(([b, m]) => hits(q, b, m)) && !corners.some(f => f(q, 0.8))) { if (!probe) occ.push(q); return [R2(x), R2(y2)]; }
    }
    return null;
  };
  /* (Arrange: ctx.keep, the plant a reader drew on the single line diagram that the builder makes
     its own of here: { ner: Map(transformer id, { it, hx, hy }), aux: [...], dg: [...] }, each
     put where the builder puts its own and back in the design) */
  const lvkv = +o.lv || 33, earth = ctx.earthing || null, keep = ctx.keep || null;
  const put = (K, p) => { if (p) { K.it.x = p[0]; K.it.y = p[1]; } d.items.push(K.it); K.done = true; return p; };
  if (txs.length && (earth || keep)) {
    const near = (T, hx, hy, ref) => {
      // The nearer of the two ends of the unit along the row, towards its LV side (past the ends of a
      // long row where that is full)
      const r = T.t.it.rot * Math.PI / 180, ex = Math.cos(r), ey = Math.sin(r), by = ctx.tx.by + hy + 1.2;
      const ends = (r0, r1) => [1, -1].map(sg => spot(ref ? ref[0] - sg * ey * (hx + 2.2) : T.t.it.x - ex * (ctx.tx.bx - 1.5) - sg * ey * by, ref ? ref[1] + sg * ex * (hx + 2.2) : T.t.it.y - ey * (ctx.tx.bx - 1.5) + sg * ex * by, hx, hy, true, r0, r1)).filter(Boolean), by40 = ends(0, 40), ps = by40.length ? by40 : ends(40.5, 90);
      const [x,y] = ref || sc.S.items[T.id].term.ln || [T.t.it.x,T.t.it.y];
      const best = ps.sort((a,b) => Math.hypot(a[0]-x,a[1]-y) - Math.hypot(b[0]-x,b[1]-y))[0] || null;
      if (best) occ.push(rc(best[0] - hx, best[1] - hy, best[0] + hx, best[1] + hy));
      return best;
    };
    txs.forEach((T, i) => {
      if (keep) { const K = keep.ner.get(T.id); if (K) put(K, near(T, K.hx, K.hy)); return; }
      let at = null;
      if (earth === 'et') {
        at = near(T, 1.6, 1.4);
        if (at) { d.items.push({ id: 'et' + (i + 1), type: 'zig', x: at[0], y: at[1], rot: 0, desig: 'ET' + (i + 1), ner: 'ner' + (i + 1), P: { hv: Math.min(66, lvkv) } }); T.t.it.et = 'et' + (i + 1); }
      }
      // The resistor's own footprint, which grows with its rating
      const nerP = { entry: 'cable', ohm: R2(Math.max(0.1, lvkv * 1000 / Math.sqrt(3) / (lvkv >= 20 ? 1000 : 500))), un: Math.min(132, lvkv) };
      const nf = DEFS.ner.build(resolveParams(DEFS.ner, nerP, classOf(nerP.un))).foot;
      const p = near(T, nf.x, nf.y, at);
      if (!at) T.t.it.ner = 'ner' + (i + 1);
      if (p) d.items.push({ id: 'ner' + (i + 1), type: 'ner', x: p[0], y: p[1], rot: 0, desig: 'NER' + (i + 1), P: nerP });
    });
  }
  const sstn = [];
  if (bld && (keep ? keep.aux.length + keep.dg.length : o.txs > 0)) {
    // (behind the control rooms of an indoor substation, by the cable collector along its back wall)
    const nAux = keep ? keep.aux.length : c.kv >= 132 ? 2 : 1, ym = bld.y, bsg = inHV ? 1 : Math.sign((bld.r.y0 + bld.r.y1) / 2 - (spur ? spur.s[1] : ym)) || 1;
    for (let i = 0; i < nAux; i++) {
      const K = keep && keep.aux[i];
      const p = spot(bld.x, bsg > 0 ? bld.r.y1 + 5 + 4 * i : bld.r.y0 - 5 - 4 * i, K ? K.hx : 1.8, K ? K.hy : 1.4);
      if (K) { if (put(K, p)) sstn.push({ x: p[0], y: p[1] }); continue; }
      if (p) { d.items.push({ id: 'at' + (i + 1), type: 'aux', x: p[0], y: p[1], rot: 0, desig: 'AT' + (i + 1), P: { kva: c.kv >= 220 ? 800 : 500, hv: lvkv <= 66 ? lvkv : 33, mount: 'pad' } }); sstn.push({ x: p[0], y: p[1] }); }
    }
    // The indoor switchboard's station service feeders supply them; one with no unit to feed is a feeder
    if (lvb && !keep) lvb.yard.bays.filter(b => b.id.startsWith(SS_PREFIX)).forEach((b, i) => {
      const at = d.items.find(it => it.id === 'at' + (i + 1));
      if (at) b.feeds = { item: at.id, w: 'hv' };
      else b.name = 'Feeder ' + (lvb.yard.bays.filter(q => /^Feeder /.test(q.name)).length + 1);
    });
    if (keep) keep.dg.forEach((K, j) => {
      const p = put(K, spot(bld.x, bsg > 0 ? bld.r.y1 + 5 + 4 * nAux + 3 + 8 * j : bld.r.y0 - 5 - 4 * nAux - 3 - 8 * j, K.hx, K.hy));
      if (p) sstn.push({ x: p[0], y: p[1] });
    });
    else if (c.kv >= 220) {
      const p = spot(bld.x, bsg > 0 ? bld.r.y1 + 5 + 4 * nAux + 3 : bld.r.y0 - 5 - 4 * nAux - 3, 3.6, 1.9);
      if (p) { d.items.push({ id: 'dg1', type: 'dg', x: p[0], y: p[1], rot: 0, desig: 'DG1', P: { kva: 400 } }); sstn.push({ x: p[0], y: p[1] }); }
    }
  }

  // Cable trenches
  if (o.trenches) {
    const busyItems = Object.entries(sc.items).map(([id, v]) => ({ id, r: v.box }));
    // Only the auxiliary plant was added since the roads were placed. Neither
    // the bay geometry nor the plinths changed.
    for (const it of d.items.slice(auxStart)) {
      const r = itemBounds(layoutItem(d, it)).get(it.id);
      if (r && isFinite(r.x0)) busyItems.push({ id: it.id, r });
    }
    const roadsX = civil.filter(q => q.dir !== 'y').map(q => q.r), roadsY = civil.filter(q => q.dir !== 'x').map(q => q.r);
    const clear = (r, along, skip = []) => !sc.plinths.some(b => hits(r, b, 0.2)) && !busyItems.some(q => !skip.includes(q.id) && hits(r, q.r, 0.3)) && !(along === 'x' ? roadsX : roadsY).some(b => hits(r, b, 0.2)) && !(lvb && !skip.includes('lvb') && hits(r, lvb.r, 0.3)) && !(lvb2 && !skip.includes('lvb2') && hits(r, lvb2.r, 0.3));
    const xcol = bld ? bld.r.x1 + 1.5 + TR.power / 2 : null;
    const mains = [];
    let nW = 0;
    const add = (id, x0, y0, x1, y1, W, desig, tag) => {
      const alongX = Math.abs(x1 - x0) >= Math.abs(y1 - y0), L = alongX ? Math.abs(x1 - x0) : Math.abs(y1 - y0);
      if (L < 0.5) return null;
      const it = { id, type: 'trench', x: R2((x0 + x1) / 2), y: R2((y0 + y1) / 2), rot: alongX ? 0 : 90, desig, P: { L: R2(L), W } };
      if (tag) it.P.tag = tag;
      d.items.push(it); nW++;
      return it;
    };
    // Main trench along each row of bays, in a clear lane just outboard of the breakers
    for (const yd of d.yards) for (const side of [1, -1]) {
      if (isIndoor(yd)) continue;   // a switchboard's cables are in its own trench, under the panels
      const bays = sc.S.bays.filter(b => b.yardId === yd.id && !b.bay.inline && !isEnd(b.bay) && b.bay.side === side && b.placed.length);   // (a bay at a busbar's end: its kiosk takes a branch)
      // (a yard turned square to the one above, its busbars running along y: the trench too)
      const turned = Math.round(yd.rot / 90) % 2 !== 0;
      const cbs = [];
      for (const b of bays) for (const Rr of b.placed) if (Rr.el.type === 'cb' || Rr.el.type === 'cbdt' || Rr.el.type === 'hyb') cbs.push(b.F.toWorld([Rr.el.x + Rr.len / 2 + 0.9, 0, 0])[turned ? 0 : 1]);
      if (!cbs.length) continue;
      cbs.sort((a, b) => a - b);
      if (turned) {
        /* From the lane at the yard's near end (the end toward the yard above, the transformers'
           side) along the row to its far end, in the lane nearest the breakers; the lane at the
           near end takes the link to the collector (below) */
        // (the lane from the ends of both rows of the yard, so both trenches meet the one link)
        const box = bays.map(b => ofPts(b.strip)), all = sc.S.bays.filter(b => b.yardId === yd.id && b.placed.length).map(b => ofPts(b.strip));
        const ya = Math.min(...all.map(r => r.y0)), yb = Math.max(...all.map(r => r.y1));
        const into = Math.abs(ya - y.y) <= Math.abs(yb - y.y) ? 1 : -1, yn = into > 0 ? ya : yb;
        const yf = into > 0 ? Math.max(...box.map(r => r.y1)) - 1 : Math.min(...box.map(r => r.y0)) + 1;
        const yl = yn - into * 2.5, hw = TR.main / 2, xs0 = Math.min(...box.map(r => r.x0)), xs1 = Math.max(...box.map(r => r.x1));
        const tgt = cbs[Math.floor(cbs.length / 2)];
        let xs = null;
        for (let k = 0; k <= 400 && xs == null; k++) {
          const v = tgt + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.1;
          if (v < xs0 + hw || v > xs1 - hw) continue;
          const r = rc(v - hw, yl, v + hw, yf);
          if (clear(r, 'y') && !sc.feet.some(f => hits(r, f, 0.3))) xs = v;
        }
        if (xs == null) continue;
        const it = add('wt' + yd.id + side, xs, yl - into * hw, xs, yf, TR.main, 'W1');
        if (it) mains.push({ it, yd, side, y: yl, x1: xs, link: true });
        continue;
      }
      // In a concave plot the row of breakers can be split by the
      // notch. Keep its collector beside the continuous bus instead.
      const tgt = o.compact && yd === y && side > 0 && y.scheme === 'sbb' ? yd.y + c.bp : cbs[Math.floor(cbs.length / 2)];
      const xa = Math.min(...bays.map(b => ofPts(b.strip).x0)), xe = Math.max(...bays.map(b => ofPts(b.strip).x1)) - 1;
      const x0 = xcol != null ? xcol - TR.power / 2 : xa + 0.5, hw = TR.main / 2;
      /* The lane nearest the breakers, first within 10 m, then anywhere across the bays. Where it
         meets the collector the ground is the collector's own, so that end is tested clear of the
         collector's width (a bus coupler beside the collector would otherwise block every lane). */
      const ys0 = Math.min(...bays.map(b => ofPts(b.strip).y0)), ys1 = Math.max(...bays.map(b => ofPts(b.strip).y1));
      const kMax = Math.ceil(2 * Math.max(100, (Math.max(tgt - ys0, ys1 - tgt)) * 10));
      const xt = xcol != null ? x0 + TR.power : x0;
      let ys = null;
      for (let k = 0; k <= kMax && ys == null; k++) {
        const v = tgt + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.1;
        if (k > 200 && (v < ys0 + hw || v > ys1 - hw)) continue;
        const r = rc(xt, v - hw, xe, v + hw);
        if (clear(r, 'x') && !sc.feet.some(f => hits(r, f, 0.3))) ys = v;
      }
      if (ys == null) continue;
      const it = add('wt' + yd.id + side, x0, ys, xe, ys, TR.main, 'W1');
      if (it) mains.push({ it, yd, side, y: ys, x0, x1: xe });
    }
    // Power cables from the transformers to the indoor switchgear: a collector along the
    // building's back wall, where the cables leave it by their sleeves (indoor.js), and from it a
    // trench to each transformer's cable box, the road crossed in ducts
    let lvLine = null;
    if (lvb && !inHV) {
      const near = sd > 0 ? lvb.r.y0 : lvb.r.y1, yL = near - sd * (0.3 + TR.power / 2);
      const Sp = sc.S, xs = [];
      for (const T of txs) {
        const E = boxTo(Sp, T.id, lvb.id), x = E && E.length ? R2(E.reduce((a, v) => a + v[0], 0) / E.length) : T.x;
        add('wlv' + T.id, x, edgeOut(T.bund), x, yL - sd * TR.power / 2, TR.power, 'W3');
        xs.push(x);
      }
      for (const b of Sp.bays) if (b.yardId === lvb.id && b.bay.kind === 'tx') for (const c of b.cables) if (c.pts.length) xs.push(c.pts[0][0]);
      if (lvb2) {
        for (const T of txs) {
          const E = Sp.bays.some(b => b.yardId === lvb2.id && b.bay.feeds && b.bay.feeds.item === T.id) && boxTo(Sp, T.id, lvb2.id);
          if (!E || !E.length) continue;
          const x = R2(E.reduce((a, v) => a + v[0], 0) / E.length);
          add('wlw' + T.id, x, edgeOut(T.bund), x, yL - sd * TR.power / 2, TR.power, 'W3');
          xs.push(x);
        }
        for (const b of Sp.bays) if (b.yardId === lvb2.id && b.bay.feeds && isLow(b.bay.feeds.w)) for (const c of b.cables) if (c.pts.length) xs.push(c.pts[0][0]);
      }
      add('wlvr', Math.min(...xs) - TR.power / 2, yL, Math.max(...xs) + TR.power / 2, yL, TR.power, 'W3');
      lvLine = yL;
    }
    // An indoor substation: the collector along the building and the branches to the plant
    if (cab) {
      const hw = TR.power / 2;
      add('wcol', cab.xa, cab.yC, cab.xb, cab.yC, TR.power, 'W3');
      // (each branch runs in through the bund wall to its cable box on the tank)
      for (const q of cab.hv) add('whv' + q.T.id, q.x, q.T.tank.y0 + 0.1, q.x, cab.yC, TR.power, 'W3');
      if (cab.lv.length) {
        for (const q of cab.lv) add('wlv' + q.T.id, q.x, q.T.tank.y1 - 0.1, q.x, cab.yR, TR.power, 'W3');
        add('wlvr', Math.min(...cab.lv.map(q => q.x)) - hw, cab.yR, cab.xE + hw, cab.yR, TR.power, 'W3');
        add('wlvd', cab.xE, cab.yR, cab.xE, cab.yC, TR.power, 'W3');
      }
      // (to each station service transformer, from its side facing the collector)
      sstn.forEach((q, i) => { const sg = q.y > cab.yC ? 1 : -1; add('wss' + i, q.x, q.y - sg * 1.6, q.x, cab.yC, TR.power, 'W3', 'off'); });
    }
    // The collector along the control building, into which every main trench runs, and in
    if (bld && xcol != null && !inHV) {
      const ys = mains.map(q => q.y).concat([bld.y], sstn.map(q => q.y));
      sstn.forEach((q, i) => { if (q.x + 2 < xcol - TR.power / 2) add('wss' + i, q.x + 1.8, q.y, xcol, q.y, TR.power, 'W3', 'off'); });
      if (lvb) {
        const yc = lvLine != null ? lvLine : lvb.y;
        if (lvLine == null) add('wlvc', xcol + TR.power / 2, lvb.y, lvb.r.x0 + 0.5, lvb.y, TR.main, 'W1');
        else if (lvb.r.x0 > xcol) add('wlvc', xcol + TR.power / 2, yc, Math.min(lvb.r.x0 + 0.5, Math.min(...txs.map(T => T.x)) - TR.power / 2), yc, TR.power, 'W3');
        ys.push(yc);
      }
      // A turned yard's trenches join the collector by a link along the lane at its near end
      const links = new Map();
      for (const q of mains) if (q.link) (links.get(q.yd.id) || links.set(q.yd.id, { y: q.y, xs: [] }).get(q.yd.id)).xs.push(q.x1);
      for (const [id, L] of links) {
        const lo = Math.min(xcol, ...L.xs) - TR.main / 2, hi = Math.max(xcol, ...L.xs) + TR.main / 2;
        add('wl' + id, lo === xcol - TR.main / 2 ? xcol - TR.power / 2 : lo, L.y, hi === xcol + TR.main / 2 ? xcol + TR.power / 2 : hi, L.y, TR.main, 'W1');
      }
      const y0 = Math.min(...ys) - TR.main / 2, y1 = Math.max(...ys) + TR.main / 2;
      add('wcol', xcol, y0, xcol, y1, TR.power, 'W3');
      add('wbe', bld.r.x1 - 0.6, bld.y, xcol - TR.power / 2, bld.y, TR.power, 'W3', 'off');
    }
    /* Control cable routes to every kiosk, transformer (its marshalling box and tap changer
       drive) and indoor switchgear building: from each, the shortest straight run (or two) to
       the trench network that already reaches the control building, round plinths, plant and
       roads (a road is crossed in a duct at layout time). Each new branch joins the network
       for the ones after it.                                                                    */
    if (bld && !inHV) {
      const rectOf = it => it.rot % 180 === 0 ? rc(it.x - it.P.L / 2, it.y - it.P.W / 2, it.x + it.P.L / 2, it.y + it.P.W / 2) : rc(it.x - it.P.W / 2, it.y - it.P.L / 2, it.x + it.P.W / 2, it.y + it.P.L / 2);
      // The network only grows. A branch can bring a previously isolated run
      // into reach too. Keep every such run in the next search.
      const connected = [bld.r], pending = new Set(d.items.filter(i => i.type === 'trench').map(rectOf));
      const extend = () => {
        const added = [];
        const join = r => { pending.delete(r); added.push(r); connected.push(r); };
        for (const r of pending) if (connected.some(n => hits(n, r, 0.45))) join(r);
        for (const n of added) for (const r of pending) if (hits(n, r, 0.45)) join(r);
        return added;
      };
      const W = TR.branch, DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
      // The straight run from (sx, sy) in direction (dx, dy) to the nearest network face, or null
      const straight = (sx, sy, dx, dy, net, id) => {
        let best = null;
        for (const n of net) {
          let r, L;
          if (dx) {
            if (!(sy + W / 2 > n.y0 + 0.1 && sy - W / 2 < n.y1 - 0.1)) continue;
            const face = dx > 0 ? n.x0 : n.x1; L = (face - sx) * dx;
            if (L < -0.3) continue;
            r = rc(sx, sy - W / 2, face + dx * 0.05, sy + W / 2);
          } else {
            if (!(sx + W / 2 > n.x0 + 0.1 && sx - W / 2 < n.x1 - 0.1)) continue;
            const face = dy > 0 ? n.y0 : n.y1; L = (face - sy) * dy;
            if (L < -0.3) continue;
            r = rc(sx - W / 2, sy, sx + W / 2, face + dy * 0.05);
          }
          if (best && best.L <= L) continue;
          if (clear(r, dx ? 'x' : 'y', [id])) best = { L, segs: [[sx, sy, sx + dx * Math.max(L, 0.5), sy + dy * Math.max(L, 0.5)]] };
        }
        return best;
      };
      const route = (tb, id, net, bund, best) => {
        const take = v => { if (v && (!best || v.L < best.L)) best = v; };
        for (const [dx, dy] of DIRS) {
          // Start points along the side facing this way, just inside the item's own outline
          const span = dx ? tb.y1 - tb.y0 : tb.x1 - tb.x0, n = Math.max(3, Math.min(12, Math.floor(span / 1.2)));
          for (let k = 0; k < n; k++) {
            const t = (k + 0.5) / n, sx = dx ? (dx > 0 ? tb.x1 - 0.35 : tb.x0 + 0.35) : tb.x0 + 0.1 + (tb.x1 - tb.x0 - 0.2) * t, sy = dy ? (dy > 0 ? tb.y1 - 0.35 : tb.y0 + 0.35) : tb.y0 + 0.1 + (tb.y1 - tb.y0 - 0.2) * t;
            take(straight(sx, sy, dx, dy, net, id));
            // Two runs: out a way first, then along to the network
            for (let L1 = step; L1 <= 30 && !(best && best.L <= L1); L1 += step) {
              const px = sx + dx * L1, py = sy + dy * L1, r1 = dx ? rc(Math.min(sx, px), sy - W / 2, Math.max(sx, px), sy + W / 2) : rc(sx - W / 2, Math.min(sy, py), sx + W / 2, Math.max(sy, py));
              if (!clear(r1, dx ? 'x' : 'y', [id])) break;
              if (bund && hits(rc(px - W / 2, py - W / 2, px + W / 2, py + W / 2), bund, 0.2)) continue;   // (it turns once it is out through the bund wall)
              for (const [ex, ey] of DIRS) {
                if (ex === dx && ey === dy || ex === -dx && ey === -dy) continue;
                const v = straight(px, py, ex, ey, net, id);
                if (v && (!best || v.L + L1 < best.L)) best = { L: v.L + L1, segs: [[sx, sy, px, py]].concat(v.segs) };
                // Three runs, on the second try: out up to 4 m, along up to 15 m, then on to the network
                if (step < 1 && L1 <= 4) for (let L2 = 0.5; L2 <= 15 && !(best && best.L <= L1 + L2); L2 += 0.5) {
                  const qx = px + ex * L2, qy = py + ey * L2, h = W / 2;
                  if (!clear(rc(Math.min(px, qx) - h, Math.min(py, qy) - h, Math.max(px, qx) + h, Math.max(py, qy) + h), ex ? 'x' : 'y', [id])) break;
                  for (const s of [1, -1]) { const u = straight(qx, qy, s * ey, s * ex, net, id); if (u && (!best || u.L + L1 + L2 < best.L)) best = { L: u.L + L1 + L2, segs: [[sx, sy, px, py], [px, py, qx, qy]].concat(u.segs) }; }
                }
              }
            }
          }
        }
        return best;
      };
      let todo = [], step = 1.5;   // (how far apart a route's turns are tried)
      for (const [id, v] of Object.entries(sc.items)) if (v.type === 'kiosk') todo.push({ id, box: v.box });
      for (const T of txs) todo.push({ id: T.id, box: T.tank, bund: T.bund });
      // (a synchronous condenser at its relay room, the trench going round its hall and its bund)
      for (const [id, v] of Object.entries(sc.items)) if (v.type === 'syncon') {
        const R = sc.S.items[id], q = ([a, b, x, y2]) => ofPts([[a, b], [x, b], [x, y2], [a, y2]].map(p => R.toWorld([p[0], p[1], 0])));
        for (const r of R.out.entry.round) busyItems.push({ id: id + ':in', r: q(r) });
        todo.push({ id, box: q(R.out.entry.at) });
      }
      if (lvb) todo.push({ id: 'lvb', box: lvb.r });
      if (lvb2) todo.push({ id: 'lvb2', box: lvb2.r });
      while (todo.length) {
        const added = extend();
        let best = null;
        for (const t of todo) {
          // Obstacles stay fixed. The shortest route to the old network is
          // still valid. Only a newly connected face within reach can improve it.
          const near = t.route ? added.filter(r => hits(t.box, r, t.route.L + W)) : added;
          if (near.length) t.route = route(t.box, t.id, near, t.bund, t.route);
          if (t.route && (!best || t.route.L < best.route.L)) best = t;
        }
        // What the network does not reach is tried once more with its turns closer together and one
        // turn more: a knee type's longer frame can leave a kiosk in a pocket of the plant
        if (!best && step > 1 && y.dsType === 'kn') { step = 0.25; for (const t of todo) t.route = route(t.box, t.id, connected, t.bund, null); best = todo.filter(t => t.route).sort((a, b) => a.route.L - b.route.L)[0]; }
        if (!best) break;
        best.route.segs.forEach((s, i) => {
          const it = add('wc' + best.id + '_' + i, s[0], s[1], s[2], s[3], W, 'W2', 'off');
          if (it) pending.add(rectOf(it));
        });
        todo = todo.filter(q => q !== best);
      }
    }
  }

  /* Lightning masts on a grid over the equipment area, a metre or two outside it, spaced by
     the rolling sphere (the site's radius, 24 m unless set): at the middle of four masts the
     sphere must stay above the highest live part. A mast keeps N + 1 m from live parts and
     busbars and out of the bays' corridors, so it moves to the nearest clear ground, and a grid
     point with none is left out. Then the sphere is rolled over what is laid out, and a mast goes
     on the clear ground nearest each point it still reaches, until it reaches none.            */
  /* On a drawn plot the masts go in after the works are fitted (post: how a point of the layout
     moved, and the fence), so they take the room the fence leaves rather than set how much the
     works need; the ring's ground and the roads move with the works.                          */
  const placeMasts = post => {
    if (post) sc = siteScene(d);
    const S = post ? sc.S : layoutPlant(d);
    // (an indoor switchboard is under its building's roof, which its own air terminals shield)
    const inside = new Set(S.yards.filter(yi => yi.indoor).map(yi => yi.id));
    const shapes = project(S.prims.filter(p => (p.L === 'eq' || p.L === 'bus' || p.L === 'cond') && !inside.has(p.yardId) && !S.wires[p.o]), { mode: 'plan' });
    const e = bboxOf(shapes), Rs = d.site.Rs || 24;
    const h = Math.min(45, Math.round(c.spanZ + 12)), dh = h - (c.spanZ + 1.5);
    // mh: half the mast's foundation (parts/lightning-mast.js), at least the 2.2 m pier the room
    // below was set for. A tall lattice mast's is wider: masts keep apart and inside the fence by
    // it. Live parts keep their gaps from the 2.9 m square as before, since at their height the
    // mast's steel is narrower than its foundation (rules.js measures it there).
    const mh = Math.max(1.1, mastFoot(resolveParams(DEFS.mast, { h }, c))), tt = Math.sqrt(Math.max(1, Rs * Rs - (Rs - dh) * (Rs - dh))), sMax = Math.min(45, tt * Math.SQRT2);
    // N + 1.2 m from a busbar; between bays, on their boundary line, N + 0.6 m from the outer
    // phase's live parts is room enough for the mast and its pier
    const Nm = ctx.sf.N / 1000 + 1.2, Nb = ctx.sf.N / 1000 + 0.6;
    const live = [];
    // Each piece of equipment's own reach across the bay, and the bay's conductors along it
    const bayRect = (B, xa, xb, hw) => { const pts = [[xa, Math.min(...B.F.ph) - hw], [xb, Math.max(...B.F.ph) + hw]].map(v => B.F.toWorld([v[0], v[1], 0])); return rc(pts[0][0], pts[0][1], pts[1][0], pts[1][1]); };
    for (const B of S.bays) {
      if (!B.placed.length || B.indoor) continue;
      live.push(bayRect(B, B.x0, B.x1, 0.5));
      for (const R of B.placed) {
        const hw = Math.max(0.5, ...(R.live || []).map(l => Math.max(l.halfW || 0, l.reach || 0))) + 0.3;
        live.push(bayRect(B, R.el.x - R.len / 2 - 0.3, R.el.x + R.len / 2 + 0.3, hw));
      }
    }
    for (const yi of S.yards) if (!yi.indoor) for (const bus of yi.buses) { const q = ofPts(bus.phases.flat()); live.push(Object.assign(rc(q.x0 - 0.5, q.y0, q.x1 + 0.5, q.y1), { bus: true })); }
    // (a rectangle of the layout where the fit has put it; the entrance road as the fit ran it out)
    const moved = r => { if (!post) return r; const a = post.map([r.x0, r.y0]), b = post.map([r.x1, r.y1]); return rc(a[0], a[1], b[0], b[1]); };
    const boxes = itemBoxes(S, true).concat(civil.map(q => moved(q.r)), post ? d.items.filter(i => i.id === 'rd6' || i.id === 'rd8').map(i => {
      const t = (i.rot || 0) * Math.PI / 180, ux = Math.cos(t), uy = Math.sin(t), hw = i.P.W / 2 + ROAD.K, hl = i.P.L / 2;
      const ex = Math.abs(ux) * hl + Math.abs(uy) * hw, ey = Math.abs(uy) * hl + Math.abs(ux) * hw;
      return rc(i.x - ex, i.y - ey, i.x + ex, i.y + ey);
    }) : []).map(r => Array.isArray(r) ? r : [r.x0, r.y0, r.x1, r.y1]);
    let rg = ctx.ring;
    if (rg && post) { const m = moved(rc(rg.xL, rg.yS, rg.xR, rg.yN)); rg = { xL: m.x0, xR: m.x1, yS: m.y0, yN: m.y1 }; }
    const hf = ROAD.W / 2 + ROAD.K + 1.5;
    // The live points themselves (conductors, terminals, busbars), bucketed by 2 m cells: the
    // mast's pier keeps N clear of every one
    const Nq = ctx.sf.N / 1000 + 0.1, cell = new Map(), key = (i, j) => i + ',' + j;
    const addLp = p => { const k = key(Math.floor(p[0] / 2), Math.floor(p[1] / 2)); if (!cell.has(k)) cell.set(k, []); cell.get(k).push(p); };
    for (const p of livePoints(S, 1)) addLp(p);
    // (a line's spans to the towers under it, which the shielding study leaves to the line)
    for (const p of S.prims) if (S.wires[p.o] && p.k === 'tube' && p.phase != null) p.pts.forEach((a, i) => { const b = p.pts[i + 1] || a, m = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]))); for (let k = 0; k < m; k++) addLp([a[0] + (b[0] - a[0]) * k / m, a[1] + (b[1] - a[1]) * k / m]); });
    for (const B of S.bays) if (!B.indoor) for (const R of B.placed) for (const t of R.term) for (const v of Object.values(t)) addLp(R.toWorld(v));
    const nearLive = (x, y2) => {
      const r = Math.ceil((Nq + 1.45) / 2), i0 = Math.floor(x / 2), j0 = Math.floor(y2 / 2);
      for (let i = i0 - r; i <= i0 + r; i++) for (let j = j0 - r; j <= j0 + r; j++) for (const p of cell.get(key(i, j)) || []) if (Math.hypot(Math.max(0, Math.abs(p[0] - x) - 1.45), Math.max(0, Math.abs(p[1] - y2) - 1.45)) < Nq) return true;
      return false;
    };
    let fenceRoom = 2.5;
    const bends = cornersOf();   // (the roads as they stand now: on a drawn plot the fit has moved them)
    const free = (x, y2) => (!rg || (x > rg.xL + hf && x < rg.xR - hf && y2 > rg.yS + hf && y2 < rg.yN - hf)) && (!post || sdist([x, y2], post.fence) >= fenceRoom) && !boxes.some(b => { const m = Math.max(b[4] === 'trench' || b[4] === 'duct' ? 1.3 : 1.6, mh + (b[4] === 'mast' ? 0.2 : 0.1)); return x > b[0] - m && x < b[2] + m && y2 > b[1] - m && y2 < b[3] + m; })
      && !live.some(r => x > r.x0 - (r.bus ? Nm : Nb) && x < r.x1 + (r.bus ? Nm : Nb) && y2 > r.y0 - (r.bus ? Nm : Nb) && y2 < r.y1 + (r.bus ? Nm : Nb))
      && !sc.feet.some(r => x > r.x0 - Nm && x < r.x1 + Nm && y2 > r.y0 - Nm && y2 < r.y1 + Nm)
      && !bends.some(f => f(rc(x - mh, y2 - mh, x + mh, y2 + mh), 0.1))
      && !nearLive(x, y2);
    const gx0 = e.x0 - 2.5, gx1 = e.x1 + 2.5, gy0 = e.y0 - 2.5, gy1 = e.y1 + 2.5;
    const nx = Math.max(1, Math.ceil((gx1 - gx0) / sMax)), ny = Math.max(1, Math.ceil((gy1 - gy0) / sMax));
    let n = 1;
    for (let i = 0; i <= nx; i++) for (let j = 0; j <= ny; j++) {
      const tx0 = gx0 + (gx1 - gx0) * i / nx, ty0 = gy0 + (gy1 - gy0) * j / ny, rad = Math.max(4, Math.min(sMax / 3, 12));
      let at = null;
      for (let r = 0; r <= rad && !at; r += 0.5) for (let k = 0; k < Math.max(1, Math.round(r * 6)) && !at; k++) {
        const t = r ? 2 * Math.PI * k / Math.round(r * 6) : 0, x = tx0 + r * Math.cos(t), y2 = ty0 + r * Math.sin(t);
        if (free(x, y2)) at = [x, y2];
      }
      if (!at) continue;
      d.items.push({ id: 'lm' + n, type: 'mast', x: R2(at[0]), y: R2(at[1]), rot: 0, desig: 'LM' + n, P: { h } });
      boxes.push([at[0] - mh, at[1] - mh, at[0] + mh, at[1] + mh, 'mast']); n++;
    }
    // Roll the sphere over what is laid out, and put a mast on the clear ground nearest each
    // point it still reaches; where masts alone leave something open, the portals keep their
    // earthwire peaks too, and the gaps are filled again
    const fill = fallback => {
      const S2 = buildLayout(d, { drawingOnly: true }), segs = earthed(S2);
      // Save a sphere centre that reaches each exposed point. Adding a
      // vertical mast can only shield it if it intersects that sphere.
      // A centre found with a trial mast also works without that mast.
      const centres = new Map();
      const exposed = (p, packed, at) => {
        const c = centres.get(p);
        if (at && c && (c[0] - at[0]) ** 2 + (c[1] - at[1]) ** 2 + Math.max(0, c[2] - h) ** 2 >= Rs * Rs) return true;
        const centre = exposedAt(p, Rs, packed);
        if (centre) centres.set(p, centre);
        return !!centre;
      };
      const initial = packSegs(segs);
      let todo = livePoints(S2).filter(p => exposed(p, initial)), left = 0;
      for (let it = 0; todo.length && it < 80; it++) {
        // Free ground round the first open point, nearest first: the nearest that closes some of
        // the open points near it, else simply the nearest
        const P = todo[0], cand = [];
        for (let r = 0; r <= Rs && cand.length < 24; r += 1.5) {
          const m = Math.max(1, Math.round(2 * Math.PI * r / 2));
          for (let k = 0; k < m && cand.length < 24; k++) { const t = 2 * Math.PI * k / m, x = P[0] + r * Math.cos(t), y2 = P[1] + r * Math.sin(t); if (free(x, y2)) cand.push([x, y2]); }
        }
        const nearP = todo.filter(q => Math.hypot(q[0] - P[0], q[1] - P[1]) < 2 * Rs), step = Math.max(1, Math.floor(nearP.length / 80)), probe = nearP.filter((q, i) => i % step === 0 || q === P);
        let best = null;
        for (const at of cand) {
          const trial = packSegs(segs.concat([[[at[0], at[1], 0], [at[0], at[1], h]]]));
          if (probe.some(q => !exposed(q, trial, at))) { best = at; break; }
        }
        if (!best && fallback) best = cand[0] || null;
        if (!best) { const before = todo.length; todo = todo.filter(q => Math.hypot(q[0] - P[0], q[1] - P[1]) > 3); left += before - todo.length; continue; }
        const at = best;
        d.items.push({ id: 'lm' + n, type: 'mast', x: R2(at[0]), y: R2(at[1]), rot: 0, desig: 'LM' + n, P: { h } });
        boxes.push([at[0] - mh, at[1] - mh, at[0] + mh, at[1] + mh, 'mast']); n++;
        segs.push([[at[0], at[1], 0], [at[0], at[1], h]]);
        const packed = packSegs(segs);
        todo = todo.filter(q => exposed(q, packed, at));
      }
      return left + todo.length;
    };
    d.site.peaks = false;
    // (with no shield wire strung, a mast that closes nothing is left out: what is open yet is the
    // checks' to say, for a wire run by hand)
    const last = d.site.ew !== 'none';
    const initialMasts = n;
    let open = fill(false);
    if (open && (last || n !== initialMasts)) open = fill(last);
    // In a tight plot, ground nearer the fence and outside where the ring would run, before the
    // portals take earthwire peaks too
    // Even at a diagonal fence or a re-entrant corner, keep the whole
    // square pier and base plate (up to 2.3 m across) inside after rounding.
    if (open > 0 && post) { fenceRoom = (mh + 0.05) * Math.SQRT2 + 0.01; rg = null; open = fill(last); }
    if (open > 0) { delete d.site.peaks; open = fill(last); }
    if (!d.items.some(i => i.type === 'mast')) delete d.site.peaks;
    if (post) ctx.unshielded = open;
  };
  // A plot of its own shape (drawn on the map): the works as they are, fitted into it (plotfit.js)
  const plot = o.siteMode === 'fixed' && o.plot && Array.isArray(o.plot.ll) && o.plot.ll.length >= 3 ? o.plot : null;
  // Lines that must come in from a compass point: the turn that faces the incoming lines that way
  // (the circuits on the sides of the land: the ends that face their side, whichever voltage)
  const B_in = o._hv ? null : COMPASS[o.lineFrom], mb0 = B_in != null ? inHeading(sc.S) : null;
  // (or the turn Arrange asks for: arrange.js hvTurn)
  let face = ctx.face ?? (mb0 != null ? mb0 - B_in : null);
  if (o._hv && !inHV) {
    face = circuitFace(sc.S);
    // A transfer scheme can have only sideways departures. With no
    // straight exit to measure, still honour the chosen main side.
    if (face == null && o._hv.length) face = (isDiam(o) ? 180 : 0) - COMPASS[o._H];
  }
  if (o.masts && !plot && !inHV) placeMasts(null);
  if (plot) {
    ctx.fit = fitPlot(d, plot, { E: ctx.sf.E / 1000, Wr, f: d.site.fence, turns: turnOf(o), compact: o.compact, face });
    // (the towers before the masts, which keep clear of them and of the spans)
    if (ctx.fit.map && !inHV && !o.plainLines) supportLines(d, layoutPlant(d), layoutPlant);
    if (o.masts && ctx.fit.map && !inHV) placeMasts({ map: ctx.fit.map, fence: fenceOf(d.site).pg });
    delete ctx.fit.map;
    if (plot.name && !d.meta.site) d.meta.site = String(plot.name).slice(0, 80);
    if (o.trenches) knit(d, 'trench');
    return;
  }
  // The land: E from live parts to the fence and room to walk round; room round the civil works
  const finalPlant = layoutPlant(d);
  const bbL = extent(d, finalPlant), sf = ctx.sf, E = sf.E / 1000, f = d.site.fence;
  const padL = f + E + 3, padS = f + 2.5;
  let X0 = bbL.x0 - padL, Y0 = bbL.y0 - padL, X1 = bbL.x1 + padL, Y1 = bbL.y1 + padL;
  for (const b of itemBoxes(finalPlant)) { X0 = Math.min(X0, b[0] - padS); Y0 = Math.min(Y0, b[1] - padS); X1 = Math.max(X1, b[2] + padS); Y1 = Math.max(Y1, b[3] + padS); }
  let W = Math.ceil((X1 - X0) / 5) * 5, D = Math.ceil((Y1 - Y0) / 5) * 5;
  // Quarter turns of the works in the plot: the reader's (turnOf), else one where the works fit
  // the plot only that way round
  const forced = face != null ? ((Math.round(face / 90) % 4) + 4) % 4 : null;
  let q = forced || 0;
  if (o.siteMode === 'fixed') {
    const room = (w, h) => Math.min(w - (X1-X0), h - (Y1-Y0));
    const want = turnOf(o);
    q = forced != null ? forced : want != null ? want : room(+o.W, +o.D) < 0 && room(+o.D, +o.W) > room(+o.W, +o.D) ? 1 : 0;
    const odd = q % 2 === 1;
    ctx.fit = { required: odd ? [D,W] : [W,D], angle: q * 90 };
    W = +(odd ? o.D : o.W);
    D = +(odd ? o.W : o.D);
    ctx.fit.room = room(W,D);
    ctx.fit.short = Math.max(0, -ctx.fit.room);
  }
  const dx = (W - (X1 - X0)) / 2 - X0, dy = (D - (Y1 - Y0)) / 2 - Y0;
  for (const yd of d.yards) { yd.x = R2(yd.x + dx); yd.y = R2(yd.y + dy); }
  for (const it of d.items) { it.x = R2(it.x + dx); it.y = R2(it.y + dy); }
  d.site.W = W; d.site.D = D;
  if (spur) {
    // The entrance road runs out through the gate in the west fence to the boundary
    const sp = spur.it, x1 = sp.x + sp.P.L / 2;
    if (x1 > 0) { sp.P.L = R2(x1); sp.x = R2(x1 / 2); }
    d.site.gateSide = 'w';
    d.site.gateW = Math.max(+d.site.gateW || 0, Wr + 1);
    d.site.gatePos = R2(Math.min(0.95, Math.max(0.05, (D - f - sp.y) / Math.max(1, D - 2 * f))) * 1000) / 1000;
  } else if (bld) { d.site.gateSide = 'w'; d.site.gatePos = 0.5; }
  if (o.trenches) knit(d, 'trench');
  if (q) {
    // Anticlockwise about the site, the gate with it: a quarter takes the west side to the south
    for (const part of [...d.yards, ...d.items]) {
      const x = part.x, y = part.y;
      [part.x, part.y] = q === 1 ? [R2(D - y), x] : q === 2 ? [R2(W - x), R2(D - y)] : [y, R2(W - x)];
      part.rot = ((part.rot || 0) + 90 * q) % 360;
    }
    const sides = ['s', 'e', 'n', 'w'];
    if (q % 2) Object.assign(d.site, { W: D, D: W });
    d.site.gateSide = q === 1 ? 's' : sides[(Math.max(0, sides.indexOf(d.site.gateSide)) + q) % 4];
  }
  d.draw.sheet = Math.max(W, D) > 260 ? 'A0' : 'A1';
  // The towers under a line with a long way to the boundary, and the masts again, clear of them
  if (inHV || o.plainLines || !longLines(d, finalPlant, [[-dx, -dy], [W - dx, -dy], [W - dx, D - dy], [-dx, D - dy]]).length) return;
  const was = d.items;
  d.items = was.filter(i => i.type !== 'mast');
  if (!supportLines(d, layoutPlant(d), layoutPlant)) { d.items = was; return; }
  const turned = ([x, y]) => q === 1 ? [D - y, x] : q === 2 ? [W - x, D - y] : q === 3 ? [y, W - x] : [x, y];
  if (o.masts) placeMasts({ map: ([x, y]) => turned([x + dx, y + dy]), fence: fenceOf(d.site).pg });
}

// Group primitives in one pass instead of scanning the entire yard per item.
function itemBounds(S) {
  const groups = new Map(Object.keys(S.items).filter(id => !isSecurity(S.items[id].item)).map(id => [id, []]));
  for (const p of S.prims) if (p.m !== 'stone' && !p.only2d) groups.get(p.o)?.push(p);
  const bounds = new Map();
  for (const [id, group] of groups) bounds.set(id, bboxOf(project(group, { mode: 'plan' })));
  return bounds;
}

// (ground: the ground the placing rules give each item as well as what it is drawn with, no roads)
function itemBoxes(S, ground) {
  const out = [];
  for (const [id, b] of itemBounds(S)) {
    const type = S.items[id].item.type;
    if (ground && type === 'road' || !isFinite(b.x0)) continue;
    const f = ground ? ofPts(itemFoot(S.items[id])) : b;
    out.push([Math.min(b.x0, f.x0), Math.min(b.y0, f.y0), Math.max(b.x1, f.x1), Math.max(b.y1, f.y1), type]);
  }
  // An indoor switchboard's building, which is part of its yard and no item
  for (const yi of S.yards) if (yi.house) {
    const xs = yi.house.map(v => v[0]), ys = yi.house.map(v => v[1]);
    out.push([Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys), 'bld']);
  }
  return out;
}

// Plan extent of the design (equipment, busbars, items), without the line stubs past the gantries.
export function extent(d, S = layoutPlant(d)) {
  const shapes = project(S.prims.filter(p => p.L !== 'site' && p.L !== 'tl' && !p.only2d && !p.out && !(p.L === 'eq' && (p.m === 'cond' || p.m === 'steelw'))), { mode: 'plan' });
  const b = bboxOf(shapes);
  if (!isFinite(b.x0)) return { x0: 0, y0: 0, x1: 10, y1: 10 };
  return b;
}

/* The builder's own steps, for Arrange (arrange.js) to lay out a design drawn on the single line
   diagram the way the builder lays out its own: kiosks beside the breakers, the transformer row's
   outlines, the civil works and the land round it all. */
export { placeSecondary as placeKiosks, fitSite as siteWorks, sizeSwitchgear, layoutPlant, itemBounds as plantBounds, ROAD };
