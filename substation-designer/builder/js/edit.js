/* Editing operations on the design, as plain functions: what a palette click, a drop or a button
   in Properties does. Each takes the design and changes it in place (the app snapshots it first,
   for Undo) and gives back the id of what it made, to select. */

import { DEFS, resolveParams } from './library.js';
import { newEl, newYard, nextId, figs, bayFigs, findAny, isEnd, colOf, feedsOf, unfeed, beside, besideIds, colGrid, ground, bayDeg, carryOver, isDiam, isPast, isFree, deg360, diamBay, breakersOf, teeOf } from './model.js';
import { classOf, yardClass, safety } from './classes.js';
import { eqFits, itemFits, itemFoot } from './rules.js';
import { layout, layoutItem } from './layout.js';
import { gap, run, busClear, dsHalf, endGap, legOff, lenOf, diameterGeom, diameterEq, ringCircuit, sectionRun, busSpacing, sizeSwitchgear, placeKiosks, yardFigures, raiseSpan } from './generator.js';
import { isLow, twoEnded, windsOf, findWinding, cabled } from './windings.js';
import { portalCw, tubularAt } from './parts/structures.js';
import { stringFall } from './parts/line-gantry.js';
import { isIndoor, lineup } from './indoor.js';
import { spotFor, facing } from './gasduct.js';
import { endsOf, setEnds, paramsOf, moveRoute } from './net.js';
import { holdPerimeter, lineHeld, gateTo, gateLike, putGate } from './perimeter.js';
import { dropWires, copyWires } from './conductors.js';
import { nearBay } from './cableway.js';
import { segNear } from './plot.js';
import { joinFree, copyFree } from './standalone.js';
import { standard, readBay, slacks, pushOut, plantRoom, flipSide } from './spacing.js';
import { roundOne, fitRound } from './noisewalls.js';
import { HYB, standsFor, twoBars, busBehind, nearOf } from './hybrid.js';

const R2 = v => Math.round(v * 100) / 100;
const D2R = Math.PI / 180;

/* ---- Bays --------------------------------------------------------------------------------- */
// Columns a yard's bays take (a bay at a busbar's end, none). A new bay takes a column of its own;
// put down in one, it may stand back to back with the bay there (backToBack).
function usedCols(y) {
  const used = new Set();
  for (const b of y.bays) { if (isEnd(b)) continue; if (b.inline) for (let i = 0; i < (b.span || 1); i++) used.add(b.col + i); else used.add(b.col); }
  return used;
}
/* Whether a bay on side `side` may stand in the column of bay b, back to back with it: on a single
   busbar, where each runs out its own way and neither needs the ground on the other's side. */
export const backToBack = (y, b, side) => !isIndoor(y) && !isDiam(y) && singleBus(y) && !b.inline && !isEnd(b) && b.side !== side;
export function freeCol(y, near, side) {
  const used = usedCols(y);
  if (near != null && !used.has(near)) return near;
  if (near != null && side) { const there = y.bays.filter(b => !isEnd(b) && near >= b.col && near < b.col + (b.inline ? b.span || 1 : 1)); if (there.every(b => backToBack(y, b, side))) return near; }
  if (near != null) for (let r = 1; r < 200; r++) { if (!used.has(near + r)) return near + r; if (near - r >= 0 && !used.has(near - r)) return near - r; }
  let c = 0; while (used.has(c)) c++;
  return c;
}

const KIND_NAME = { line: 'Line', cable: 'Cable', tx: 'Transformer', coupler: 'Bus coupler', spare: 'Future bay' };
// A switchboard's panels go by what they do
const PANEL_NAME = { line: 'Feeder', cable: 'Feeder', tx: 'Incomer', txf: 'Transformer feeder', vt: 'Busbar VT', coupler: 'Bus section', spare: 'Spare panel' };
// (given the design d, as the builder names its own: the higher voltage board of an indoor
// substation by its circuits, a lower voltage yard's circuits as feeders, its future bays counted)
function nextName(y, kind, preferred, d) {
  let base = (isIndoor(y) ? PANEL_NAME[kind] : KIND_NAME[kind]) || 'Bay';
  const top = d && !d.yards.some(v => v !== y && v.kv > y.kv);
  if (d && isIndoor(y) && top && y.kv >= 33) base = { line: 'Line', cable: 'Cable', txf: 'Transformer', spare: 'Spare bay' }[kind] || base;
  else if (d && !isIndoor(y) && !top && (kind === 'line' || kind === 'cable')) base = 'Feeder';
  if (d && !isIndoor(y) && kind === 'coupler' && y.scheme === 'mtb') return 'Transfer coupler';
  if (kind === 'coupler' || (kind === 'spare' && !d)) return base;
  const used = name => y.bays.some(b => b.name === name || b.name.includes('(' + name + ',') ||
    b.name.includes('(' + name + ')') || b.name.includes(', ' + name + ')'));
  if (preferred && !used(preferred)) return preferred;
  let n = 1; while (used(base + ' ' + n)) n++;
  return base + ' ' + n;
}

// The breaker a yard's bays use: a dead tank where most of them have one; with none yet, the
// breakers chosen for the yard (setBreakers)
export function yardBreaker(y) {
  let live = 0, dead = 0;
  for (const b of y.bays) for (const e of b.eq) { if (e.type === 'cb') live++; else if (e.type === 'cbdt') dead++; }
  return dead > live ? 'cbdt' : live > dead ? 'cb' : y.cbType === 'cbdt' ? 'cbdt' : 'cb';
}
/* Whether a bay added to a yard is a diameter between its two busbars: always in a breaker and a
   half and a double breaker, the first two of a ring; the ring's others stand on its busbars. */
export const asDiameter = (y, kind) => isDiam(y) && y.buses.length >= 2 && kind !== 'spare' && (y.scheme !== 'ring' || kind === 'coupler' || y.bays.filter(b => diamBay(y, b)).length < 2);
/* One busbar of each row, in their order: a busbar cut into sections is one row. */
export const busRows = y => y.buses.filter((u, i) => !y.buses.slice(0, i).some(v => Math.abs(v.s - u.s) < 0.01));
/* The equipment of a new bay of this kind, for the yard it joins: tied to the yard's busbars the
   way its scheme ties them. */
export function bayEquipment(d, y, kind, side) {
  if (isIndoor(y)) return panelEquipment(d, y, kind);
  const c = figs(y), sf = safety(y), o = { dsType: y.dsType || 'cb', cbType: yardBreaker(y) };
  const pg = o.dsType === 'pg';
  const buses = busRows(y);
  if (kind === 'spare') return [];
  if (asDiameter(y, kind)) {
    const G = diameterGeom(c, sf, Object.assign(o, { nb: breakersOf(y), scheme: y.scheme })), u2 = buses.find(b => b.id === 'u2') || buses[1];
    const Ld = Math.max(G.Ld, u2 ? u2.s : G.Ld);
    const A = kind === 'line' || kind === 'cable' ? { kind, n: 0 } : null, B = kind === 'tx' ? { kind: 'tx', n: 0 } : null;
    const D = diameterEq(d, c, G, A, B, Ld);
    for (const e of D.eq) { if (e.bus === 'u1') e.bus = buses[0].id; if (e.bus === 'u2') e.bus = u2.id; }
    return D.eq;
  }
  if (y.scheme === 'ring' && buses.length >= 2) return ringCircuit(d, y, c, sf, kind, side);
  if (y.scheme === 'own') return ownEquipment(d, y, c, kind, side, o);
  if (isPast(y) && buses.length >= 2) return pastEquipment(d, y, c, sf, kind, side, buses);
  // Bus disconnectors: one under each busbar the scheme ties this bay to, from the back forward
  const bx = b => side * b.s;
  let tied = [];
  if (y.scheme === 'dbb' && buses.length >= 2) tied = buses.slice(0, 2);
  else if (buses.length) tied = [buses.slice().sort((a, b) => Math.abs(a.s) - Math.abs(b.s))[0]];
  tied.sort((a, b) => bx(a) - bx(b));
  /* A coupler as the Quick Builder makes it: across a double busbar, Q1 under the one, breaker
     and CT between them, Q2 under the other; to a transfer busbar, Q1 on the main busbar, the
     breaker out in front and Q2 to the transfer busbar by a span over the main one. (On a single
     busbar a coupler is a bus section, addSection.) */
  if (kind === 'coupler' && buses.length >= 2) {
    const cbT = yardBreaker(y), withCT = cbT === 'cb', P = () => pg ? { variant: 'pg' } : {};
    if (y.scheme === 'mtb') {
      const main = tied[0] || buses[0], tr = buses.find(b => b.id !== main.id);
      const list = run(d, c, bx(main), [{ type: 'ds', bus: main.id, desig: 'Q1', P: P() }, { type: cbT, desig: 'Q0' }].concat(withCT ? [{ type: 'ct', desig: 'T1' }] : []));
      const P2 = { variant: spanDs(c) };
      return list.concat([newEl(d, 'ds', R2(bx(tr) + (c.busType === 'stacked' ? dsHalf(c, P2) : 0)), { bus: tr.id, desig: 'Q2', link: { from: list[list.length - 1].id }, P: P2 })]);
    }
    const two = (tied.length >= 2 ? tied : buses.slice(0, 2)).slice().sort((a, b) => bx(a) - bx(b));
    const sp = busSpacing(c, sf, 'dbb', o.dsType, cbT), x0 = bx(two[0]), x1 = bx(two[1]);
    const eq = [newEl(d, 'ds', R2(x0 + sp.half), { bus: two[0].id, desig: 'Q1', P: P() }), newEl(d, cbT, R2(x0 + sp.cplCB), { desig: 'Q0' })];
    if (withCT) eq.push(newEl(d, 'ct', R2(x0 + sp.cplCT), { desig: 'T1' }));
    eq.push(newEl(d, 'ds', R2(x1 - sp.half), Object.assign({ bus: two[1].id, desig: 'Q2', P: P() }, pg ? { rot: 180 } : {})));
    return eq;
  }
  if (kind === 'coupler') tied = tied.slice(0, 1);
  const eq = [];
  tied.forEach((b, i) => eq.push(newEl(d, 'ds', R2(bx(b)), { bus: b.id, desig: i === tied.length - 1 && tied.length > 1 ? 'Q2' : 'Q1', P: pg ? { variant: 'pg' } : {} })));
  if (tied.length === 2 && eq[0].desig === 'Q2') { eq[0].desig = 'Q1'; eq[1].desig = 'Q2'; }
  const front = tied.length ? Math.max(...tied.map(bx), 0) : 0;
  const head = eq.length ? { type: 'ds', P: eq[eq.length - 1].P } : null;
  if (kind === 'coupler') {
    // (one busbar and nothing to couple it to: the breaker and CT past its disconnector)
    eq.push(...run(d, c, front + (head ? gap(c, head, { type: 'cb' }) : 0), [{ type: yardBreaker(y), desig: 'Q0' }, { type: 'ct', desig: 'T1' }]));
    return eq;
  }
  // (each piece where the Quick Builder stands its own: the bus disconnectors on the diagonal under
  // their busbars, the run clear of the one furthest out)
  const stand = () => { const bay = { side, kind, eq }; for (const [e, x] of standard(y, bay)) e.x = R2(x); return eq; };
  /* The feeder's run as the Quick Builder makes it for this yard: the yard's breaker (a dead tank
     breaker carries its own CTs), a line trap on a line from 220 kV, CVTs from 72.5 kV and an
     inductive VT below, so a bay added later stands like the bays beside it */
  const cbT = yardBreaker(y), withCT = cbT === 'cb';
  const vt = (c.Um || 145) >= 72.5 ? { type: 'cvt', desig: 'T5', P: c.kv >= 220 ? { hf: 'L1L2' } : {} } : { type: 'vt', desig: 'T5' };
  const list = [{ type: cbT, desig: 'Q0' }].concat(kind === 'tx' && c.kv === 33 ? [vt] : [], withCT ? [{ type: 'ct', desig: 'T1' }] : []);
  if (kind === 'line') list.push({ type: 'ds', desig: 'Q9', P: { variant: pg ? 'cb' : o.dsType, es: 'b' } }, ...(c.kv >= 220 ? [{ type: 'lt', desig: 'L1', P: { mount: 'post', phases: 'L1L2' } }] : []), vt, { type: 'sa', desig: 'F1' }, { type: 'gantry', desig: 'G1' });
  else if (kind === 'cable') list.push({ type: 'ds', desig: 'Q9', P: { variant: pg ? 'cb' : o.dsType, es: 'b' } }, { type: 'sa', desig: 'F1' }, { type: 'cse', desig: 'X1' });
  else if (kind === 'tx') list.push({ type: 'sa', desig: 'F1' });
  eq.push(...run(d, c, front + (head ? gap(c, head, list[0]) : 0), list));
  // A transfer busbar: bypass to the line side by a span over the main busbar
  if (y.scheme === 'mtb' && buses.length >= 2) {
    const tr = buses.find(b => b.id !== tied[0].id);
    const src = eq.find(e => e.desig === 'Q9') || eq.find(e => e.type === 'ct') || eq.find(e => e.type === 'cb' || e.type === 'cbdt');
    // (a pantograph right under the transfer busbar, normally open, as the Quick Builder has it)
    const P = { variant: spanDs(c), state: 'open' };
    if (tr && src) eq.push(newEl(d, 'ds', R2(bx(tr) + (c.busType === 'stacked' ? dsHalf(c, P) : 0)), { bus: tr.id, desig: 'Q7', link: { from: src.id }, P }));
  }
  return stand();
}

// What a span over the main busbar lands on at the transfer busbar: a pantograph right under it, or where its
// phases stand one above another, a disconnector beside it, clear of its poles
function spanDs(c) { return c.busType !== 'stacked' ? 'pg' : c.dsType === 'pg' ? 'vb' : c.dsType; }

/* A bay between a main busbar and a transfer busbar past the bays: its disconnector, breaker and CT,
   its line side disconnector, and the bypass (normally open) on the transfer busbar. The circuit
   leaves by a span from between the last two, over the transfer busbar, to what stands past it. A
   transfer coupler is the same run with one disconnector less. */
function pastRun(d, y, c, kind) {
  const cbT = yardBreaker(y), V = y.dsType || 'cb', P = V === 'pg' ? { variant: 'pg' } : { variant: V }, ends = kind === 'coupler';
  const list = [{ type: 'ds', bus: '', desig: 'Q1', P }, { type: cbT, desig: 'Q0' }, ...(cbT === 'cb' ? [{ type: 'ct', desig: 'T1' }] : []), ...(ends ? [] : [{ type: 'ds', desig: 'Q9', P: Object.assign({ variant: V === 'pg' ? 'cb' : V }, kind === 'line' || kind === 'cable' ? { es: 'b' } : {}) }])];
  const eq = run(d, c, 0, list), last = eq[eq.length - 1];
  // (as far on as clears the transfer busbar's own disconnector and steel, with room for the span's portal)
  return { eq, S: R2(last.x + lenOf(c, last.type, last.P) / 2 + busClear(c, 0, P) + (ends ? 0 : 1.5)), P };
}
function pastEquipment(d, y, c, sf, kind, side, buses) {
  const by = buses.slice().sort((a, b) => side * (a.s - b.s)), main = by[0], tr = by[by.length - 1], x0 = side * main.s, xt = side * tr.s;
  const { eq, P } = pastRun(d, y, c, kind), pg = P.variant === 'pg';
  for (const e of eq) e.x = R2(e.x + x0);
  eq[0].bus = main.id;
  const far = newEl(d, 'ds', R2(xt - dsHalf(c, P)), Object.assign({ bus: tr.id, desig: kind === 'coupler' ? 'Q2' : 'Q7', P: Object.assign({}, P, kind === 'coupler' ? {} : { state: 'open' }) }, pg ? { rot: 180 } : {}));
  if (kind === 'coupler') return eq.concat([far]);
  const G = diameterGeom(c, sf, { dsType: y.dsType || 'cb', cbType: yardBreaker(y), nb: 2, scheme: 'bh' }), tee = eq[eq.length - 1], out = i => R2(xt + G.out1 + i * G.sh), more = [];
  if (kind === 'line' || kind === 'cable') {
    more.push(newEl(d, 'sa', out(0), { desig: 'F1' }));
    if (kind === 'line') more.push(newEl(d, c.Um >= 72.5 ? 'cvt' : 'vt', out(1), { desig: 'T5' }));
    more.push(newEl(d, kind === 'cable' ? 'cse' : 'gantry', out(2), { desig: kind === 'cable' ? 'X1' : 'G1', link: { from: tee.id } }));
  } else if (kind === 'tx') more.push(newEl(d, 'gantry', out(2), { desig: 'G1', P: { stub: 0 }, link: { from: tee.id } }), newEl(d, 'sa', out(3), { desig: 'F1' }));
  return [...eq, far, ...more];
}

/* A bay of an arrangement of the designer's own: what a bay of its kind has, its busbar
   disconnectors with it, tied to nothing. The designer joins its ends to what they go to. */
function ownEquipment(d, y, c, kind, side, o) {
  const cbT = yardBreaker(y), V = o.dsType === 'pg' ? 'cb' : o.dsType, ds = (desig, es) => ({ type: 'ds', desig, P: Object.assign({ variant: V }, es ? { es } : {}) });
  const vt = (c.Um || 145) >= 72.5 ? { type: 'cvt', desig: 'T5', P: c.kv >= 220 ? { hf: 'L1L2' } : {} } : { type: 'vt', desig: 'T5' };
  const list = [ds('Q1'), { type: cbT, desig: 'Q0' }].concat(cbT === 'cb' ? [{ type: 'ct', desig: 'T1' }] : []);
  if (kind === 'coupler') list.push(ds('Q2'));
  else if (kind === 'line') list.push(ds('Q9', 'b'), vt, { type: 'sa', desig: 'F1' }, { type: 'gantry', desig: 'G1' });
  else if (kind === 'cable') list.push(ds('Q9', 'b'), { type: 'sa', desig: 'F1' }, { type: 'cse', desig: 'X1' });
  else if (kind === 'tx') list.push({ type: 'sa', desig: 'F1' });
  // (out past every busbar on its side)
  const front = Math.max(0, ...y.buses.map(b => side * b.s));
  return run(d, c, R2(front + busClear(c, lenOf(c, 'ds', list[0].P), {})), list);
}

/* A switchboard panel's equipment, as Quick start makes it: a gas-insulated panel's busbar side is
   a three-position switch, a metal-clad panel's breaker is withdrawable and isolates by racking out.
   A feeder ends in its cable terminations, an incomer has its voltage transformers too; a bus
   section's breaker is on the first busbar section and its riser on the next. */
// The busbars of a board side by side (or one over the other), each a row of its sections
const boardRows = y => [...new Set(y.buses.map(b => b.s))].map(s => y.buses.filter(b => b.s === s));
function panelEquipment(d, y, kind) {
  const buses = y.buses.slice(), b1 = buses[0] ? buses[0].id : null;
  // (on a gas-insulated board with two busbars, a disconnector to each: tied to the section it stands on in addBay)
  const rows = boardRows(y), two = rows.length > 1;
  const at = (list, bus) => list.map((e, i) => newEl(d, e.type, R2(0.3 * (i + 1)), Object.assign({ desig: e.desig }, e.bus ? { bus: e.bus } : {})));
  const head = y.indoor === 'gis' ? [...(two ? rows.map((r, i) => ({ type: 'ds', desig: 'Q' + (i + 1), bus: r[0].id })) : [{ type: 'ds', desig: 'Q1', bus: b1 }]), { type: 'cb', desig: 'Q0' }] : [{ type: 'cb', desig: 'Q0', bus: b1 }];
  if (kind === 'spare') return [];
  if (kind === 'vt') return at([{ type: 'vt', desig: 'T5', bus: b1 }]);
  if (kind === 'coupler' && two) return at([...head, { type: 'ct', desig: 'T1' }]);
  if (kind === 'coupler') {
    const b2 = buses[1] ? buses[1].id : b1;
    return at([{ type: 'cb', desig: 'Q0', bus: b1 }, { type: 'ct', desig: 'T1' }, { type: 'ds', desig: 'Q2', bus: b2 }]);
  }
  // (the line VT of a circuit on the higher voltage board of an indoor substation, as on an incomer)
  const top = y.kv >= 33 && !d.yards.some(v => v !== y && v.kv > y.kv);
  const mid = kind === 'tx' || top ? [{ type: 'ct', desig: 'T1' }, { type: 'vt', desig: 'T5' }] : [{ type: 'ct', desig: 'T1' }];
  return at([...head, ...mid, { type: 'es', desig: 'Q8' }, { type: 'cse', desig: 'X1' }]);
}

/* A bay added at a column of the single line diagram (opts.insert): the bays from that column on
   move along one, with what they feed and their kiosks, so the new bay takes its place in the row.
   opts.feeds: the plant it connects to (no transformer is made for it); opts.name its name. */
// The transformer whose LV (or MV) side waits for a bay in a yard of its voltage, and which: { it, w }
function waitingLv(d, y) {
  const taken = new Set(d.yards.flatMap(v => v.bays).filter(b => b.feeds).map(b => b.feeds.item + ':' + b.feeds.w));
  return findWinding(d, y.kv, 'low', (it, w) => !taken.has(it.id + ':' + w) && taken.has(it.id + ':hv'));
}
/* The side of the busbars a bay added on the plan runs out on: an incomer towards its transformer,
   any other away from the transformers the yard is fed by. undefined: whichever its scheme gives it. */
export function sideFor(d, y, kind) {
  if (isIndoor(y) || !y.buses.length) return undefined;
  const G = ground(y), mid = y.buses.reduce((a, b) => a + b.s, 0) / y.buses.length, sideOf = it => (G.us(it.x, it.y)[1] > mid ? 1 : -1);
  const own = kind === 'tx' && waitingLv(d, y);
  if (own) return sideOf(own.it);
  const fed = y.bays.filter(b => b.feeds && isLow(b.feeds.w)).map(b => d.items.find(i => i.id === b.feeds.item)).filter(Boolean);
  return fed.length ? -sideOf(fed[0]) : undefined;
}
export function addBay(d, yardId, kind, opts = {}) {
  const y = d.yards.find(v => v.id === yardId) || d.yards[0];
  if (!y) return null;
  if (kind === 'coupler' && (singleBus(y) || opts.cut)) return addSection(d, y, opts.insert != null ? Math.max(0, Math.round(opts.insert)) : Math.max(-1, ...usedCols(y)) + 1, opts.name, opts.cut);
  // (a main and transfer yard's bays all run out on the side away from its transfer busbar)
  const dia = asDiameter(y, kind), ring = y.scheme === 'ring' && isDiam(y) && !dia && kind !== 'spare';
  // (on a ring, out from the busbar with no circuit on it yet: a line from the first, a transformer from the second)
  const free = sd => !y.bays.some(b => !b.inline && b.eq.length && b.side === sd && !diamBay(y, b)), nat = kind === 'tx' ? 1 : -1;
  const R = busRows(y), side = y.scheme === 'mtb' && R.length > 1 && !isIndoor(y) ? (R[1].s > R[0].s ? -1 : 1) * (isPast(y) ? -1 : 1) : ring ? (free(nat) ? nat : free(-nat) ? -nat : opts.side || nat) : dia ? 1 : opts.side || (kind === 'tx' && y.scheme !== 'mtb' && !isDiam(y) && !isIndoor(y) ? -1 : 1);
  let col;
  if (opts.insert != null) { col = Math.max(0, Math.round(opts.insert)); if (usedCols(y).has(col)) shiftCols(d, y, col, 1); }
  else col = freeCol(y, opts.col, opts.side && opts.side === side ? side : 0);
  fitYard(y, kind);
  const bay = { id: nextId(d, 'b'), name: opts.name || (dia || (kind === 'spare' && isDiam(y)) ? diameterName(y, kind) : nextName(y, kind, null, d)), kind, col, side, eq: bayEquipment(d, y, kind, side) };
  y.bays.push(bay);
  if (!isIndoor(y)) { retie(y, bay); fitBay(y, bay); clearBack(y, bay); }
  if (isIndoor(y)) {
    // The panel hangs on the busbar section its place in the line-up is on (the nearest, past
    // the end of the board), and that section runs on to take it
    const dist = B => B.from != null && col < B.from ? B.from - col : B.to != null && col > B.to ? col - B.to : 0;
    const B = y.buses.slice().sort((a, b) => dist(a) - dist(b))[0], rows = boardRows(y);
    if (rows.length > 1) for (const R of rows) {
      const u = R.slice().sort((a, b) => dist(a) - dist(b))[0];
      for (const e of bay.eq) if (e.bus && R.some(v => v.id === e.bus)) e.bus = u.id;
      if (u.from != null && col < u.from) u.from = col;
      if (u.to != null && col > u.to) u.to = col;
    } else if (B) {
      const b1 = y.buses[0].id, i = y.buses.indexOf(B), next = y.buses[i + 1] || y.buses[i - 1] || B;
      for (const e of bay.eq) if (e.bus) e.bus = kind === 'coupler' && e.desig === 'Q2' ? next.id : e.bus === b1 ? B.id : e.bus;
      if (B.from != null && col < B.from) B.from = col;
      if (B.to != null && col > B.to) B.to = col;
    }
    // An incomer is fed from the LV side of a transformer of its voltage no other bay takes; on
    // the higher voltage side of an indoor substation, the panel feeds a transformer's HV side
    if (kind !== 'tx' && opts.feeds) bay.feeds = Object.assign({}, opts.feeds);
    if (kind === 'tx' && opts.feeds) { bay.feeds = Object.assign({}, opts.feeds); if (bay.feeds.w === 'hv') { if (!opts.name) bay.name = nextName(y, 'txf', null, d); bay.eq = bay.eq.filter(e => e.type !== 'vt'); } }
    else if (kind === 'tx') {
      const taken = new Set(d.yards.flatMap(v => v.bays).filter(b => b.feeds).map(b => b.feeds.item + ':' + b.feeds.w));
      const free = side => findWinding(d, y.kv, side, (it, w) => !taken.has(it.id + ':' + w));
      const lv = free('low'), hv = !lv && free('hv');
      if (lv) bay.feeds = { item: lv.it.id, w: lv.w };
      else if (hv) { bay.feeds = { item: hv.it.id, w: 'hv' }; bay.name = nextName(y, 'txf', null, d); bay.eq = bay.eq.filter(e => e.type !== 'vt'); }
    }
    return bay.id;
  }
  /* Outdoors, a transformer bay put on a yard of the voltage of a transformer's LV side that no
     bay takes yet is that transformer's incomer (as on a switchboard), else it comes with a
     transformer of its own */
  let feeds = opts.feeds;
  if (!feeds && kind === 'tx' && !dia) {
    const lv = waitingLv(d, y);
    if (lv) {
      feeds = { item: lv.it.id, w: lv.w };
      if (!opts.name) { let n = 1; while (y.bays.some(b => b !== bay && b.name === 'Incomer ' + n)) n++; bay.name = 'Incomer ' + n; }
    }
  }
  if (feeds) {
    bay.feeds = Object.assign({}, feeds);
    /* An incomer from a transformer's LV side ends as the builder's do: at the sealing ends of the
       cables from its LV cable box (whose arresters stand on the tank), else at its own arresters
       and a landing gantry for the span over the road */
    const it = kind === 'tx' && isLow(bay.feeds.w) && d.items.find(i => i.id === bay.feeds.item);
    if (it && !dia) {
      const c = figs(y), sa = bay.eq.find(e => e.type === 'sa' && !e.bus && !e.link);
      // (the load side of a phase-shifting transformer whose source side is on this yard too comes back by cable)
      if (sa && twoEnded(it.type) && y.bays.some(b => b !== bay && feedsOf(b).some(f => f.item === it.id))) bay.eq.push(newEl(d, 'cse', R2(sa.x + gap(c, sa, { type: 'cse' })), { desig: 'X1' }));
      else if (txCabled(d, it)[bay.feeds.w] && sa) { sa.type = 'cse'; sa.desig = 'X1'; delete sa.P; }
      else if (sa) { const G = { type: 'gantry', P: { stub: 0 } }; bay.eq.push(newEl(d, 'gantry', R2(sa.x + gap(c, sa, G)), { desig: 'G1', P: G.P })); }
    }
  } else if (kind === 'tx') addTransformerFor(d, y, bay);
  // (its arresters stand as tall as the Quick Builder stands them, clear of the conductor over them)
  sizeSwitchgear(y, b => b === bay);
  // (dropped past an end of a single busbar, in line with it: it stands at that end)
  if (opts.end) standBay(d, bay.id, opts.end < 0 ? 'start' : 'end', opts.bus);
  return bay.id;
}

// A switchyard before its first bay: the bay width and phase spacing its scheme needs, the second
// busbar as far off as those take, and its spans over the busbars high enough. Typed figures stay.
function fitYard(y, kind) {
  if (isIndoor(y) || y.bays.some(b => b.eq.length)) return;
  const probe = Object.assign({}, y, { fig: {} }), c = figs(y), own = k => y.fig && y.fig[k] > 0;
  yardFigures(probe, { scheme: y.buses.length > 1 ? y.scheme : 'sbb', lines: kind === 'line' ? 1 : 0 });
  for (const k of ['p', 'W']) if (probe.fig[k] > c[k] + 1e-6 && !own(k)) y.fig = Object.assign({}, y.fig, { [k]: probe.fig[k] });
  const s2 = y.buses.length === 2 ? secondBus(y) : null;
  if (s2 != null && Math.abs(s2) > Math.abs(y.buses[1].s - y.buses[0].s) + 0.01) y.buses[1].s = R2(y.buses[0].s + (y.buses[1].s < y.buses[0].s ? -Math.abs(s2) : s2));
  if (!own('spanZ')) raiseSpans(y);
}
/* A bay drawn by hand is as wide, and its phases as far apart, as the Quick Builder would make it: two
   selector banks need more than one. The first bay of a switchyard sets the figures of the yard; one
   put beside bays that stand takes its own. A figure typed for the yard is kept. */
function fitBay(y, bay) {
  if (bay.inline || !bay.eq.length) return;
  const two = !isDiam(y) && y.scheme !== 'mtb' && new Set(bay.eq.filter(e => (e.type === 'ds' || e.type === 'hyb') && e.bus).flatMap(e => [e.bus, (busBehind(e, bay, y) || {}).id || e.bus])).size > 1;
  const probe = Object.assign({}, y, { fig: {} }), now = bayFigs(y, bay), first = !y.bays.some(b => b !== bay && b.eq.length);
  yardFigures(probe, { scheme: two ? 'dbb' : y.scheme, lines: bay.kind === 'line' ? 1 : 0 });
  for (const k of ['p', 'W']) {
    if (!(probe.fig[k] > now[k] + 1e-6) || (y.fig && y.fig[k] > 0)) continue;
    if (first) y.fig = Object.assign({}, y.fig, { [k]: probe.fig[k] }); else bay[k] = probe.fig[k];
  }
}

/* The bays of a yard from column `from` on move along n columns, the busbar ranges with them (a
   busbar section that starts at that column keeps its start and runs on over the new columns);
   outdoors, the plant they feed (and its earthing resistor) and the kiosks that serve only them
   move the same way. Gives the ids of the bays moved. */
export function shiftCols(d, y, from, n) {
  const moved = new Set();
  // (a bay at a busbar's end moves with that end)
  const ends = y.bays.filter(isEnd), was = new Map(ends.map(b => [b.id, colOf(y, b)])), at = b => b.inline ? G.edge(b.col) : isEnd(b) ? G.edge(colOf(y, b)) : G.mid(b.col);
  let G = colGrid(y);
  const u0 = new Map(y.bays.map(b => [b.id, at(b)])), ground0 = ground(y, G), leg0 = new Map(y.bays.map(b => [b.id, ground0.legOf(colOf(y, b))]));
  for (const b of y.bays) if (b.col >= from) { b.col += n; if (!isEnd(b)) moved.add(b.id); }
  for (const u of y.buses) { if (u.from != null && u.from > from) u.from += n; if (u.to != null && u.to >= from) u.to += n; }
  // (a bend stays between the columns it parts; a column put in at one goes in past it)
  for (const b of y.bends || []) if (b.at > from || (n < 0 && b.at === from)) b.at += n;
  for (const b of ends) if (colOf(y, b) !== was.get(b.id)) moved.add(b.id);
  if (!moved.size || isIndoor(y)) return moved;
  const go = new Map();
  // (as far as the bay it goes with went)
  G = colGrid(y);
  const ground1 = ground(y, G), by = new Map(y.bays.map(b => [b.id, [at(b) - u0.get(b.id), leg0.get(b.id), ground1.legOf(colOf(y, b))]]));
  // (plant that stands at the end of a bay of this yard: a transformer fed from a lower yard stays)
  const here = id => { const it = d.items.find(i => i.id === id); return it && (!it.yard || it.yard === y.id); };
  for (const b of y.bays) if (moved.has(b.id)) for (const f of feedsOf(b)) if (here(f.item) && !go.has(f.item)) go.set(f.item, by.get(b.id));
  for (const it of d.items) if (go.has(it.id)) for (const i of besideIds(d, it)) if (!go.has(i)) go.set(i, go.get(it.id));
  for (const it of d.items) if (it.type === 'kiosk' && it.bays && it.bays.length && it.bays.every(id => moved.has(id)) && !go.has(it.id)) go.set(it.id, by.get(it.bays[0]));
  for (const it of d.items) if (go.has(it.id)) {
    const [du, k0, k1] = go.get(it.id);
    carryOver(it, ground0, k0, ground1, k1, du);
  }
  return moved;
}

/* A bay's busbar ties, after it moves along a sectionalised busbar: a tie to a section that does
   not reach its column goes to the section of that busbar row that does, else the section it is
   tied to runs on one column to take it (a bay put in right beside its end). */
export function retie(y, bay) {
  // (a bay at a busbar's end is tied to that busbar)
  if (isEnd(bay)) { const u = y.buses.find(v => v.id === bay.bus); if (u) for (const e of bay.eq) if (e.bus) e.bus = u.id; return; }
  const covers = (u, col) => (u.from == null || col >= u.from) && (u.to == null || col <= u.to);
  for (const e of bay.eq) {
    const u = e.bus && y.buses.find(v => v.id === e.bus);
    if (!u || covers(u, bay.col)) continue;
    const alt = y.buses.find(v => v !== u && Math.abs(v.s - u.s) < 0.01 && covers(v, bay.col));
    if (alt) e.bus = alt.id;
    else if (u.to != null && u.to === bay.col - 1) u.to = bay.col;
    else if (u.from != null && u.from === bay.col + 1) u.from = bay.col;
  }
  if (bay.bus && !bay.inline) { const u = y.buses.find(v => v.id === bay.bus); if (u && !covers(u, bay.col)) { const alt = y.buses.find(v => Math.abs(v.s - u.s) < 0.01 && covers(v, bay.col)); if (alt) bay.bus = alt.id; } }
}

/* A yard whose busbars are one row (a single busbar, sectioned or not, or a switchboard): a
   coupler there is a bus section across it. */
export function singleBus(y) {
  if (isIndoor(y)) return boardRows(y).length < 2;   // (a gas-insulated hall may have two)
  if (!y.buses.length) return true;
  return y.buses.every(u => Math.abs(u.s - y.buses[0].s) < 0.01);
}
const covers = (u, col) => (u.from == null || col >= u.from) && (u.to == null || col <= u.to);
/* A bus section across a single busbar, as the Quick Builder makes one: the busbar section that
   runs past column col is cut there, the section takes its columns (the bays from col on move
   along to make room), and the busbar runs on beyond it as a new section that the bays past it
   are tied to. Outdoors its disconnectors stand in from the section's ends with the breaker
   between them (generator.js sectionRun); on a switchboard it is a tie breaker panel and a riser
   panel. Gives the bay's id, or null when no bay stands before col to be cut from.
   In a yard of more than one busbar (canCut) it cuts one of them, bus: put down beside a section of
   another, it takes the same columns, and only the bays' ties to that busbar change. */
export const canCut = y => singleBus(y) || (!isDiam(y) && y.scheme !== 'own');
export function addSection(d, y, col, name, bus) {
  const indoor = isIndoor(y), B0 = y.buses.find(u => u.id === bus) || y.buses[0], onRow = u => Math.abs(u.s - (B0 ? B0.s : 0)) < 0.01, row = y.buses.filter(onRow);
  const mine = b => { const u = y.buses.find(v => v.id === b.bus); return !u || onRow(u); };
  const before = y.bays.filter(b => !b.inline && !isEnd(b) && b.col < col);
  if (!row.length || !before.length) return null;
  const prev = Math.max(...before.map(b => b.col));
  const B = row.find(u => covers(u, prev)) || row[row.length - 1];
  // (a bus section next to another: there is nothing between them to cut)
  if (y.bays.some(b => b.inline && mine(b) && b.col + (b.span || 1) - 1 >= prev && b.col < col)) return null;
  // (a section of another busbar there: beside it, in the same columns)
  const twin = y.bays.find(b => b.inline && !mine(b) && col >= b.col && col <= b.col + (b.span || 1));
  if (twin) col = twin.col;
  const c = figs(y), sf = safety(y), cbT = indoor ? 'cb' : yardBreaker(y);
  const SR = indoor ? null : sectionRun(c, sf, y.dsType || 'cb', y.busType, cbT, true);
  const span = twin ? twin.span || 1 : indoor ? 2 : SR.span;
  const used = twin ? new Set() : usedCols(y);
  let need = 0;
  for (let k = col; k < col + span; k++) if (used.has(k)) { need = span; break; }
  const hadTo = B.to;
  if (need) shiftCols(d, y, col, need);
  // The busbar cut: its first part ends before the section, the rest starts past it
  const B2 = { id: nextId(d, 'u'), name: '', s: B.s };
  if (B.type) B2.type = B.type;
  if (B.z != null) B2.z = B.z;
  B2.from = col + span;
  if (hadTo != null) { const to = B.to; B2.to = Math.max(to, col + span); }
  else if (indoor && !y.bays.some(b => b.col >= col + span)) delete B2.to;
  if (indoor && B.from == null) B.from = Math.min(...before.map(b => b.col));
  B.to = col - 1;
  y.buses.splice(y.buses.indexOf(B) + 1, 0, B2);
  // Its names: a busbar named for nothing in particular becomes the first section
  const plain = n => /^(Main bus|Bus \d+|[\d.]+ kV bus)$/.test(n || '');
  if (singleBus(y)) {
    if (row.length === 1 && plain(B.name)) B.name = 'Bus section 1';
    let n = 1; while (y.buses.some(u => u.name === 'Bus section ' + n)) n++;
    B2.name = 'Bus section ' + n;
  } else {
    // (one of several busbars: named for it, Bus 1A and Bus 1B)
    const root = row.length > 1 ? B.name.replace(/ ?[A-Z]$/, '') : B.name, stem = root + (/\d$/.test(root) ? '' : ' ');
    if (row.length === 1) B.name = stem + 'A';
    B2.name = stem + ('ABCDEFGHJKLMNPQRSTUVWXYZ'.split('').find(s => !y.buses.some(u => u !== B2 && u.name === stem + s)) || '');
  }
  // The bays past it hang on the new section
  // (and a bay at its far end, in line with it, stands at the new section's)
  for (const b of y.bays) if (isEnd(b) ? b.end > 0 && b.bus === B.id : b.col >= col + span) { for (const e of b.eq) if (e.bus === B.id) e.bus = B2.id; if (b.bus === B.id) b.bus = B2.id; }
  if (y.scheme === 'sbb') y.scheme = 'sbbs';
  const eq = indoor
    ? [newEl(d, 'cb', 0.3, { desig: 'Q0', bus: B.id }), newEl(d, 'ct', 0.6, { desig: 'T1' }), newEl(d, 'ds', 0.9, { desig: 'Q2', bus: B2.id })]
    : spread(SR.list, twin ? (twin.W || span * c.W) - SR.span * c.W : 0).map(e => newEl(d, e.type, e.x, e.type === 'ds' ? { bus: e.end ? B2.id : B.id, desig: e.desig, P: e.P } : { desig: e.desig }));
  let nm = name || 'Bus section', k = 2; while (!name && y.bays.some(b => b.name === nm)) nm = 'Bus section ' + k++;
  const bay = { id: nextId(d, 'b'), name: nm, kind: 'coupler', col, side: 1, inline: true, bus: B.id, span, eq };
  if (twin && twin.W) bay.W = twin.W;
  y.bays.push(bay);
  return bay.id;
}
// A section's run in one longer (or shorter) by dL: its far disconnector goes with its far end, the breaker midway
const spread = (list, dL) => dL ? list.map((e, i) => Object.assign({}, e, { x: R2(e.x + dL * i / (list.length - 1)) })) : list;
/* Every breaker of a yard live tank (cb, with separate CTs) or dead tank (cbdt, its CTs in its
   bushings), as the Quick Builder's breaker type makes them: a dead tank's bay has no CT of its
   own, a live tank's gets one past its breaker. Gives the ids of the bays changed. */
export function setBreakers(d, y, type) {
  const c = figs(y), out = [];
  if (type === 'cbdt') y.cbType = 'cbdt'; else delete y.cbType;
  for (const bay of y.bays) {
    const brk = bay.eq.filter(e => (e.type === 'cb' || e.type === 'cbdt') && e.type !== type);
    if (!brk.length) continue;
    out.push(bay.id);
    // (what stands past them moves as the builder's own bays differ: a dead tank and no CT, or the
    // breaker and its CT)
    const std0 = isIndoor(y) || bay.inline ? null : standard(y, bay);
    for (const e of brk) {
      e.type = type;
      if (e.P) { delete e.P.frame; }
      const list = bay.eq.slice().sort((a, b) => a.x - b.x), i = list.indexOf(e), next = list[i + 1];
      if (type === 'cbdt' && next && next.type === 'ct') removeAny(d, next.id);
      else if (type === 'cb' && !isIndoor(y) && !(next && next.type === 'ct')) {
        const ct = newEl(d, 'ct', R2(e.x + gap(c, e, { type: 'ct' })), { desig: e.desig && /^Q0(\d)$/.test(e.desig) ? 'T1' + e.desig.slice(2) : 'T1' });
        // (between the breaker and what follows it, whatever room it has yet)
        if (next && ct.x >= next.x) ct.x = R2((e.x + next.x) / 2);
        bay.eq.push(ct);
      }
    }
    if (std0) {
      const std1 = standard(y, bay);
      for (const e of bay.eq) {
        const a = std0.get(e), b = std1.get(e);
        if (b != null) e.x = R2(a == null || Math.abs(e.x - a) < 0.011 ? b : e.x + b - a);
      }
    }
  }
  return out;
}
/* A breaker and a half diameter's name: its number and the circuits it carries, as the Quick
   Builder names them, "Diameter 2 (Line 3, Transformer 2)"; a spare one is a future diameter. */
function diameterName(y, kind) {
  if (kind === 'spare') { let nm = 'Future diameter', k = 2; while (y.bays.some(b => b.name === nm)) nm = 'Future diameter ' + k++; return nm; }
  // (a double breaker's carries one circuit and is named for it)
  if (y.scheme === 'dbrk' && kind !== 'coupler') return nextName(y, kind);
  let n = 1; while (y.bays.some(b => new RegExp('^Diameter ' + n + '\\b').test(b.name))) n++;
  return 'Diameter ' + n + ' (' + nextName(y, kind) + ')';
}
/* The second circuit of a diameter that has one (or its first): a line, a cable or a transformer
   teed off between the breakers, as the Quick Builder makes it (generator.js diameterEq), and the
   diameter's name says it. side 'A' past bus 1, 'B' past bus 2. Gives whether it was added. */
export function diameterCircuit(d, y, bay, kind, side, opts = {}) {
  if (!diamBay(y, bay) || diameterSides(bay)[side]) return false;
  const c = figs(y), sf = safety(y), G = diameterGeom(c, sf, { dsType: y.dsType || 'cb', cbType: yardBreaker(y), nb: breakersOf(y), scheme: y.scheme });
  const u2 = y.buses.find(b => b.id === 'u2') || y.buses[1];
  const Ld = Math.max(G.Ld, u2 ? u2.s - (y.buses[0] ? y.buses[0].s : 0) : G.Ld);
  const tee = teeOf(bay.eq, side);
  if (!tee) return false;
  const { out1, sh } = G, add = [];
  if (side === 'B') {
    const g = newEl(d, kind === 'cable' ? 'cse' : 'gantry', R2(Ld + out1 + 2 * sh), { desig: kind === 'cable' ? 'X2' : 'G2', link: { from: tee.id } });
    if (kind === 'tx') { g.P = { stub: 0 }; add.push(g, newEl(d, 'sa', R2(Ld + out1 + 3 * sh), { desig: 'F1B' })); if (opts.cable) add.push(newEl(d, 'cse', R2(Ld + out1 + 4 * sh), { desig: 'X2' })); }
    else { add.push(newEl(d, 'sa', R2(Ld + out1), { desig: 'F1B' })); if (kind === 'line') add.push(newEl(d, 'cvt', R2(Ld + out1 + sh), { desig: 'T5B' })); add.push(g); }
  } else if (kind === 'tx') {
    // (a transformer before bus 1: circuit B mirrored, its arresters past the landing gantry)
    add.push(newEl(d, 'gantry', R2(-out1 - 2 * sh), { desig: 'G1', rot: 180, P: { stub: 0 }, link: { from: tee.id } }), newEl(d, 'sa', R2(-out1 - 3 * sh), { desig: 'F1A', rot: 180 }));
    if (opts.cable) add.push(newEl(d, 'cse', R2(-out1 - 4 * sh), { desig: 'X1', rot: 180 }));
  } else {
    add.push(newEl(d, 'sa', R2(-out1), { desig: 'F1A' }));
    if (kind === 'line') add.push(newEl(d, 'cvt', R2(-out1 - sh), { desig: 'T5A' }));
    add.push(newEl(d, kind === 'cable' ? 'cse' : 'gantry', R2(-out1 - 2 * sh), { desig: kind === 'cable' ? 'X1' : 'G1', rot: 180, link: { from: tee.id } }));
  }
  bay.eq.push(...add);
  sizeSwitchgear(y, b => b === bay);
  // Its name: the new circuit beside the one it had
  const nm = opts.name || nextName(y, kind), m = /^(.*)\((.*)\)\s*$/.exec(bay.name);
  if (y.scheme === 'dbrk' && /^Diameter \d+$/.test(bay.name)) { bay.name = nm; return true; }
  if (m) bay.name = m[1] + '(' + (side === 'A' ? nm + ', ' + m[2] : m[2] + ', ' + nm) + ')';
  else bay.name = bay.name + ' (' + nm + ')';
  return true;
}
// Which of a diameter's circuits it has: an end piece spanned from between its breakers, before
// bus 1 (A) or past bus 2 (B)
export function diameterSides(bay) {
  const ends = bay.eq.filter(e => e.link && !e.bus && DEFS[e.type] && DEFS[e.type].role === 'end');
  const ties = bay.eq.filter(e => e.bus).map(e => e.x);
  const x0 = ties.length ? Math.min(...ties) : 0, x1 = ties.length ? Math.max(...ties) : 0;
  return { A: ends.some(e => e.x < x0), B: ends.some(e => e.x > x1) };
}
/* The sides of a diameter a circuit can still go on: a breaker and a half's and a six-breaker
   ring's two, or either side of the one point between a pair of breakers. */
export function openSides(y, bay) {
  if (!diamBay(y, bay)) return [];
  const s = diameterSides(bay), a = teeOf(bay.eq, 'A'), b = teeOf(bay.eq, 'B');
  if (a && a === b) return s.A || s.B ? [] : ['A', 'B'];
  return [!s.A && a ? 'A' : null, !s.B && b ? 'B' : null].filter(Boolean);
}

/* Bays of one yard put in a new order along the busbars (the single line diagram's order): they
   keep the columns they had between them, given out in the new order, so only the bays between
   the old place and the new one move, each with what it feeds. Gives the ids that moved. */
export function reorderBays(d, yardId, ids) {
  const y = d.yards.find(v => v.id === yardId);
  if (!y) return [];
  const bays = ids.map(id => y.bays.find(b => b.id === id)).filter(b => b && !b.inline && !isEnd(b));
  const slots = bays.map(b => b.col).sort((a, b) => a - b), out = [], G0 = colGrid(y), ground0 = ground(y, G0), from = bays.map(b => G0.mid(b.col)), cols = bays.map(b => b.col);
  // (bays back to back in a column: each side's keep the columns they had between them)
  if (new Set(slots).size === slots.length) bays.forEach((b, i) => { b.col = slots[i]; });
  else for (const s of [1, -1]) { const on = bays.filter(b => b.side === s), at = on.map(b => b.col).sort((a, b) => a - b); on.forEach((b, i) => { b.col = at[i]; }); }
  const G1 = colGrid(y), ground1 = ground(y, G1);
  bays.forEach((b, i) => {
    const du = G1.mid(b.col) - from[i];
    if (b.col === cols[i] && Math.abs(du) < 1e-6) return;
    out.push(b.id);
    if (!isIndoor(y)) {
      retie(y, b);
      const go = new Set(feedsOf(b).map(f => d.items.find(i => i.id === f.item)).filter(it => it && (!it.yard || it.yard === y.id)).map(it => it.id));
      for (const it of d.items) if (go.has(it.id)) for (const i of besideIds(d, it)) go.add(i);
      for (const it of d.items) if (go.has(it.id) || (it.type === 'kiosk' && it.bays && it.bays.length === 1 && it.bays[0] === b.id)) {
        carryOver(it, ground0, ground0.legOf(cols[i]), ground1, ground1.legOf(b.col), du);
      }
    }
  });
  return out;
}

/* A bay's equipment in a new order along it (the single line diagram's order, busbar side first):
   the pieces keep the places they had between them, given out in the new order, and what follows
   moves out only as far as the working clearance asks. Busbar ties and spans keep theirs. */
export function reorderEq(d, bayId, ids) {
  const f = findAny(d, bayId);
  if (!f || f.kind !== 'bay') return [];
  const bay = f.bay;
  const list = ids.map(id => bay.eq.find(e => e.id === id)).filter(e => e && !e.bus && !e.link);
  const slots = list.map(e => e.x).sort((a, b) => a - b), out = [], was = isIndoor(f.yard) ? null : slacks(f.yard, bay);
  list.forEach((e, i) => { if (Math.abs(e.x - slots[i]) > 1e-6) { e.x = slots[i]; out.push(e.id); } });
  if (isIndoor(f.yard)) return out;
  // Then out from the busbar, each clear of the one before it
  const at = new Map(bay.eq.map(e => [e.id, e.x]));
  pushOut(f.yard, bay, was);
  for (const e of bay.eq) if (e.x !== at.get(e.id) && !out.includes(e.id)) out.push(e.id);
  return out;
}

/* Plant at the end of a bay, the way a transformer stands at the end of its bay: turned to it,
   centred on its column, its near side 2.5 m past the bay's last piece. */
/* How much further out than that: past the bays either side, where it is wider than its own bay. A bay
   that ends in cable meets a phase-shifting transformer at sealing ends of its own (layout.js): the room
   for those between the two. From a gantry, room for a span that falls no steeper than the string it
   leaves. */
// (one with a fence of its own has the bays beside it moved along: arrange.js besideBays)
export const BROAD = new Set(['hfilter']);
export function endRoom(bay, it, d) {
  const end = bay.eq.reduce((m, e) => (!e.bus && (!m || e.x > m.x) ? e : m), null), w = bay.feeds && bay.feeds.item === it.id ? bay.feeds.w : 'hv';
  const T = end && layoutItem(d, Object.assign({}, it, { x: 0, y: 0, rot: 0 })).items[it.id], y = d.yards.find(v => v.bays.includes(bay));
  if (!T || !y) return 0;
  const foot = itemFoot(T), t = T.term[w] && T.term[w][0], R = twoEnded(it.type) && end.type === 'gantry' && t && layout(d, { drawingOnly: true, includeSite: false }).els[end.id];
  let room = twoEnded(it.type) && end.type === 'cse' ? 5.5 : 0;
  if (R && R.ends) room = Math.max(0, R.ends[0][0] - end.x + Math.max(0, R.ends[0][2] - t[2]) / (stringFall(R.P.strL) - 0.05) - (Math.max(...foot.map(p => p[0] * Math.sign(t[0]))) - Math.abs(t[0])) - 2.5);
  // (and past the bays either side where its pit is wider than its own bay)
  const G = colGrid(y), c = figs(y), pit = T.out.bund || { bx: 0, by: 0 }, hw = Math.max(pit.by, ...foot.map(p => Math.abs(p[1]))), out = Math.max(0, pit.bx + (pit.bx ? 0.6 : 0) - Math.max(...foot.map(p => Math.abs(p[0]))));   // (with the pit's wall and a gap)
  if (!BROAD.has(it.type)) for (const b of y.bays) {
    if (b === bay || b.feeds || b.inline || isEnd(b) || isEnd(bay) || b.side !== bay.side || !b.eq.length) continue;
    if (Math.abs(G.mid(b.col) - G.mid(bay.col)) - bayFigs(y, b, c).W / 2 < hw + 1) room = Math.max(room, Math.max(...b.eq.map(e => e.x + lenOf(c, e.type, e.P) / 2)) + 0.6 + out - end.x - 2.5);
  }
  return R2(room);
}
/* Plant that stands well out past the bays beside it takes its bay's arrester along: near the
   terminals it protects, not at the end of the bay it left behind. */
const FAR_SA = 8;   // m
export function arresterOut(bay, it, d) {
  const sa = bay.eq.reduce((m, e) => !m || e.x > m.x ? e : m, null);
  if (!sa || sa.type !== 'sa' || isEnd(bay)) return;
  const far = endRoom(bay, it, d);
  if (far > FAR_SA) sa.x = R2(sa.x + far);
}
export function placeAtEnd(d, y, bay, it) {
  if (isIndoor(y) && it.type === 'gab') { it.yard = y.id; return !!spotFor(d, y, bay, it, layout); }   // (by the hall, clear of what is there)
  if (isIndoor(y)) return false;
  const G = ground(y), deg = bayDeg(y, bay, G);
  // (on a diameter's circuit A, before bus 1: out the other way)
  if (bay.feedA && bay.feedA.item === it.id) return placeAtHead(d, y, bay, it, G);
  arresterOut(bay, it, d);
  const last = bay.eq.reduce((m, e) => Math.max(m, e.x), 0);
  // (a bay at a busbar's end runs on along the busbar from that end)
  const A = isEnd(bay) ? endAxis(d, bay) : null;
  const way = A ? A.deg : deg;
  it.rot = ((way + 180) % 360 + 360) % 360;
  it.x = 0; it.y = 0; it.yard = y.id;
  let near = -2;
  const ox = Math.cos(way * D2R), oy = Math.sin(way * D2R);
  try {
    const R = layoutItem(d, it).items[it.id];
    if (R) near = Math.min(...itemFoot(R).map(p => p[0] * ox + p[1] * oy));
  } catch (e) { /* a plain allowance */ }
  const sx = last + 2.5 + endRoom(bay, it, d) - near;
  // (its load side to the bay, where that is the side this bay takes)
  if (twoEnded(it.type) && bay.feeds && bay.feeds.item === it.id && isLow(bay.feeds.w)) it.rot = (it.rot + 180) % 360;
  if (A) { it.x = R2(A.o[0] + sx * ox); it.y = R2(A.o[1] + sx * oy); return true; }
  const p = G.at(G.gr.mid(bay.col), bay.side * sx, G.legOf(bay.col));
  it.x = R2(p[0]); it.y = R2(p[1]);
  return true;
}
function placeAtHead(d, y, bay, it, G) {
  const first = bay.eq.reduce((m, e) => Math.min(m, e.x), 0), deg = bayDeg(y, bay, G), ox = -Math.cos(deg * D2R), oy = -Math.sin(deg * D2R);
  it.rot = (deg % 360 + 360) % 360;
  it.x = 0; it.y = 0; it.yard = y.id;
  let near = -2;
  try { const R = layoutItem(d, it).items[it.id]; if (R) near = Math.min(...itemFoot(R).map(p => p[0] * ox + p[1] * oy)); } catch (e) { /* a plain allowance */ }
  const p = G.at(G.gr.mid(bay.col), -bay.side * (-first + 2.5 - near), G.legOf(bay.col));
  it.x = R2(p[0]); it.y = R2(p[1]);
  return true;
}
// Where a bay at a busbar's end starts on the plan, and the way it runs (degrees), as laid out
function endAxis(d, bay) {
  try {
    const B = layout(d).bays.find(b => b.id === bay.id);
    if (B) return { o: [B.F.origin[0], B.F.origin[1]], deg: B.F.yaw * 180 / Math.PI };
  } catch (e) { /* none */ }
  return null;
}

/* An indoor switchboard of a medium voltage: metal-clad to 24 kV, gas-insulated above, one busbar. */
export function addBoard(d, kv, at) {
  const cl = yardClass(kv);
  const y = newYard(d, cl.kv, { scheme: 'sbb', x: at ? at[0] : 10, y: at ? at[1] : 10, name: cl.kv + ' kV switchgear' });
  y.SI = 0;
  y.indoor = cl.Um > 24 ? 'gis' : 'mc';
  y.buses.push({ id: nextId(d, 'u'), name: cl.kv + ' kV bus', s: 0 });
  let name = y.name, n = 2; while (d.yards.some(v => v.name === name)) name = y.name + ' ' + n++;
  y.name = name;
  d.yards.push(y);
  return y.id;
}

// One more like the phase-shifting transformer a bay was copied with, at the end of the copy
function anotherLike(d, y, bay, it) {
  const id = addItem(d, it.type, 0, 0, { noCheck: true, P: Object.assign({}, it.P) }), at = d.items.find(i => i.id === id);
  at.yard = y.id;
  bay.feeds = { item: id, w: 'hv' };
  placeAtEnd(d, y, bay, at);
}
/* A transformer at the end of a transformer bay, its HV side to the bay, and the bay fed to it. */
export function addTransformerFor(d, y, bay, P = {}, type = 'tx') {
  const c = figs(y);
  const lv = c.kv >= 220 ? 132 : c.kv >= 110 ? 33 : 11;
  // (a three-winding one's own windings follow from its HV)
  const Pt = Object.assign({ mva: c.kv >= 330 ? 500 : c.kv >= 220 ? 160 : c.kv >= 110 ? 60 : 30, hv: c.kv }, type === 'tx' ? { lv } : {}, P);
  const bx = plantRoom(d, y, { type, P: Pt, yard: y.id }).near;
  const last = bay.eq.reduce((m, e) => Math.max(m, e.x), 0);
  const sx = last + 2.5 + bx, G = ground(y), p = G.at(G.gr.mid(bay.col), bay.side * sx, G.legOf(bay.col));
  let n = 1; while (d.items.some(i => i.desig === 'TR' + n)) n++;
  const it = { id: nextId(d, 'i'), type, x: R2(p[0]), y: R2(p[1]),
    rot: ((bayDeg(y, bay, G) + 180) % 360 + 360) % 360, desig: 'TR' + n, P: Pt, yard: y.id };
  // (at the end of a bay standing at a busbar's end: on along the busbar)
  const A = isEnd(bay) ? endAxis(d, bay) : null;
  if (A) { const a = A.deg * D2R; it.x = R2(A.o[0] + sx * Math.cos(a)); it.y = R2(A.o[1] + sx * Math.sin(a)); it.rot = ((A.deg + 180) % 360 + 360) % 360; }
  d.items.push(it);
  bay.feeds = { item: it.id, w: 'hv' };
  return it.id;
}

export function duplicateBay(d, bayId) {
  const f = findAny(d, bayId);
  if (!f || f.kind !== 'bay') return null;
  if (isFree(f.bay)) return copyFree(d, bayId);
  const y = f.yard, src = f.bay;
  // (a bus section stands in the busbar, in line with it: there is no second place in it for a copy)
  if (src.inline && !isIndoor(y)) return null;
  const map = {};
  const bay = JSON.parse(JSON.stringify(src));
  bay.id = nextId(d, 'b');
  bay.col = freeCol(y, src.col + 1);
  bay.name = src.kind && KIND_NAME[src.kind] ? nextName(y, src.kind, null, d) : src.name + ' (copy)';
  for (const e of bay.eq) { const old = e.id; e.id = nextId(d, 'e'); map[old] = e.id; }
  for (const e of bay.eq) if (e.link && map[e.link.from]) e.link.from = map[e.link.from];
  delete bay.inline; delete bay.span; delete bay.feedA;
  // (what was changed about its conductors goes with it, and the ones run inside it by hand)
  if (bay.runs) bay.runs = Object.fromEntries(Object.entries(bay.runs).map(([k, v]) => [k.replace(/\be\d+/g, id => map[id] || id), v]));
  copyWires(d, map);
  y.bays.push(bay);
  if (!isIndoor(y) && !isEnd(bay)) retie(y, bay);
  // (a copy of a bay at a busbar's end goes across the busbar, past the last column)
  if (isEnd(bay)) { delete bay.feeds; const plain = y.bays.filter(b => !b.inline && !isEnd(b)).map(b => b.col); toColumn(d, y, bay, plain.length ? Math.max(...plain) + 1 : 0, 1); }
  if (src.feeds && src.feeds.w === 'hv' && !isIndoor(y)) { delete bay.feeds; const it = d.items.find(i => i.id === src.feeds.item); if (it && twoEnded(it.type)) anotherLike(d, y, bay, it); else addTransformerFor(d, y, bay, it ? Object.assign({}, it.P) : {}, it && it.type === 'tx3' ? 'tx3' : 'tx'); }
  else delete bay.feeds;
  return bay.id;
}

/* ---- Equipment ---------------------------------------------------------------------------- */
/* Add equipment to a bay: after the selected element (pushing what follows out only as far as it
   has to go), else at the free end of the bay, before a gantry or sealing end. */
export function addEquipment(d, bayId, type, opts = {}) {
  const f = findAny(d, bayId);
  if (!f || f.kind !== 'bay') return null;
  const y = f.yard, bay = f.bay, c = figs(y);
  if (isFree(bay)) return joinFree(d, bay, y, type, opts);
  // The rules say first whether this part goes into this bay (the app shows the reason)
  const fit = eqFits(y, bay, type);
  if (fit && fit.level === 'block') throw new Error(fit.text);
  if (type === 'hyb') { const id = putModule(d, y, bay, opts); if (id) return id; }
  const el = newEl(d, type, 0, { P: opts.P ? JSON.parse(JSON.stringify(opts.P)) : {} });
  if (opts.rot === 180) el.rot = 180;
  // (off the busbars a pantograph has nothing over it to reach for)
  if (type === 'ds' && y.dsType === 'pg' && !el.P.variant && !isIndoor(y)) el.P.variant = 'cb';
  const list = bay.eq.slice().sort((a, b) => a.x - b.x);
  if (list.some(e => e.desig === el.desig)) el.desig = nextDesig(list, el.desig);
  // (with no place given: beside the last of its kind, else a breaker's CTs by the breaker)
  if (opts.x == null && !opts.after && !isIndoor(y) && DEFS[type].role !== 'end' && !diamBay(y, bay)) {
    const run0 = list.filter(e => !e.bus && !e.link && e.x >= 0), like = run0.filter(e => e.type === type), brk = run0.find(e => e.type === 'cb' || e.type === 'cbdt' || e.type === 'hyb');
    if (like.length) opts = Object.assign({}, opts, { after: like[like.length - 1].id });
    else if (type === 'ct' && brk) opts = Object.assign({}, opts, { after: brk.id });
  }
  const board = isIndoor(y), was = board ? null : slacks(y, bay), B = board || isEnd(bay) || bay.inline ? null : readBay(y, bay);
  if (opts.x != null) el.x = R2(opts.x);
  else if (opts.after) {
    // (after one of several bus disconnectors is after the one the circuit runs out from; after a
    // coupler's far one, the end of its run between the busbars)
    let a = list.find(e => e.id === opts.after);
    // (after one strung over the busbars: after the piece its span leaves)
    if (B && a && a.link && a.bus) a = list.find(e => e.id === a.link.from) || a;
    if (B && a && B.head && a !== B.head.e && B.ties.some(t => t.e === a && t.dir > 0)) a = B.head.e;
    if (B && a && B.tail && a === B.tail.e && !B.past.length) a = B.run[B.run.length - 1] || a;
    // (out along a diameter's circuit behind its first busbar)
    el.x = R2(a ? a.x + (B && B.back.includes(a) ? -1 : 1) * gap(c, a, el) : 0);
    // (what stands past it moves out as far as the new piece asks, each in turn, never past the next)
    if (a && !(B && B.back.includes(a))) {
      let p = el, p0 = null;
      for (const e of list.filter(v => v.x > a.x + 0.005 && !v.bus && !v.link)) {
        const x0 = e.x, need = p.x + (p0 == null ? gap(c, p, e) : Math.min(gap(c, p, e), x0 - p0));
        if (x0 >= need - 0.005) break;
        e.x = R2(need); p = e; p0 = x0;
      }
    }
  } else if (B && B.tail && !B.past.length) {
    const a = B.run[B.run.length - 1] || B.head.e;
    el.x = R2(a.x + gap(c, a, el));
  } else {
    const ends = list.filter(e => DEFS[e.type] && DEFS[e.type].role === 'end' && !e.link && e.x >= 0);
    const body = list.filter(e => !ends.includes(e) && e.x >= -0.01);
    const last = body[body.length - 1];
    el.x = R2(last ? last.x + gap(c, last, el) : 0);
  }
  // (dropped behind the busbars, where nothing but a diameter's circuit stands: first in the run)
  if (B && B.head && !diamBay(y, bay) && el.x < B.head.e.x) el.x = R2(B.head.e.x + 0.01);
  bay.eq.push(el);
  // (an arrester stands clear under the conductor over it, as the Quick Builder's)
  if (type === 'sa' && !board) { const probe = JSON.parse(JSON.stringify(y)); sizeSwitchgear(probe); const e = findAny({ yards: [probe], items: [] }, el.id); if (e) el.P = e.el.P; }
  // In a switchboard panel the order is all there is: put in after the one it follows, the parts
  // stand 0.3 apart as the Quick Builder sets them
  if (isIndoor(y)) {
    const rest = bay.eq.filter(e => e !== el).sort((a, b) => a.x - b.x);
    let k = rest.length;
    if (opts.after) { const i = rest.findIndex(e => e.id === opts.after); if (i >= 0) k = i + 1; }
    else if (opts.x != null) k = rest.filter(e => e.x <= opts.x).length;
    else { const ends = rest.filter(e => DEFS[e.type] && DEFS[e.type].role === 'end'); if (ends.length) k = rest.indexOf(ends[0]); }
    rest.splice(k, 0, el);
    rest.forEach((e, i) => { e.x = R2(0.3 * (i + 1)); });
    return el.id;
  }
  // Clear of what it stands past, and what follows pushed out where it would now stand too close
  pushOut(y, bay, was);
  return el.id;
}
/* A hybrid module put into a bay with a breaker takes that breaker's place, and its disconnectors',
   its earthing switches' and its CTs' (hybrid.js standsFor). What follows closes up to it, as the
   builder's own bays stand; between two busbars it stands where the breaker stood. */
export function swapFor(y, bay, opts = {}) {
  if (isFree(bay) || isIndoor(y)) return null;
  const list = bay.eq.slice().sort((a, b) => a.x - b.x), across = bay.inline || isEnd(bay), B = across ? null : readBay(y, bay);
  const ties = list.filter(e => e.bus && !e.link), heads = B ? B.ties.filter(t => t.dir > 0).map(t => t.e) : ties.slice(0, 1);
  const at = opts.after && bay.eq.find(e => e.id === opts.after);
  // (where a span leaves for another busbar, the bus disconnector stays: the span rises clear of the busbar from what stands past it)
  const head = heads.length === 1 && heads[0].type === 'ds' && !diamBay(y, bay) && !list.some(e => e.bus && e.link) ? heads[0] : null;
  const run = B ? B.run : list.filter(e => !e.bus && !e.link);
  return standsFor(run, head, opts.x != null ? opts.x : at ? at.x : null);
}
// The same in words, for the preview of a drop: ' in place of Q1, Q0 and T1', or nothing
export function swapText(d, bayId, type, opts) {
  const f = type === 'hyb' && findAny(d, bayId), T = f && swapFor(f.yard, f.bay, opts);
  const l = T ? [T.brk, ...T.out].sort((a, b) => a.x - b.x).map(e => e.desig || DEFS[e.type].desig) : [];
  return l.length ? ' in place of ' + (l.length > 1 ? l.slice(0, -1).join(', ') + ' and ' : '') + l[l.length - 1] : '';
}
function putModule(d, y, bay, opts) {
  const T = swapFor(y, bay, opts);
  if (!T) return null;
  // (one with a bushing to each busbar of a double busbar: put in, then its bay's two bus disconnectors with it)
  if (twoBars(opts.P)) { const { bars, ...P } = opts.P, id = putModule(d, y, bay, Object.assign({}, opts, { P })); setBars(d, id, bars); return id; }
  // (the breakers of the yard's next bays, and the busbars set out for them, stay as they were)
  if (yardBreaker(y) === 'cbdt') y.cbType = 'cbdt'; else delete y.cbType;
  const e = T.brk, c = figs(y), head = T.bus ? T.out[T.out.length - 1] : null, wide = v => lenOf(c, v.type, v.P);
  const shut = !bay.inline && !diamBay(y, bay), std0 = shut ? standard(y, bay) : null, had = std0 && std0.get(e), start = head && head.x - wide(head) / 2;
  for (const q of bay.eq) if (q.link && T.out.some(o => o.id === q.link.from)) q.link = { ...q.link, from: e.id };
  for (const o of T.out) removeAny(d, o.id);
  e.type = 'hyb'; e.P = Object.assign(T.P, opts.P ? JSON.parse(JSON.stringify(opts.P)) : {}); e.rot = 0;
  if (head) e.bus = head.bus;
  if (bay.inline && head) e.x = R2(start + wide(e) / 2);
  if (!std0) return e.id;
  const std1 = standard(y, bay);
  for (const q of bay.eq) {
    const a = q === e && head ? null : q === e ? had : std0.get(q), b = std1.get(q);
    if (b != null) q.x = R2(a == null || Math.abs(q.x - a) < 0.011 ? b : q.x + b - a);
  }
  return e.id;
}
/* A hybrid module's bushings to busbars (n: 'one' or 'two'). With two it takes the place of the two bus
   disconnectors of a double busbar's bay as well, and stands under the nearer busbar; with one again,
   the two stand before it. Each keeps whether it was closed, and what stands past them moves with them. */
export function setBars(d, id, n) {
  const f = findAny(d, id);
  if (!f || f.kind !== 'el' || f.el.type !== 'hyb' || twoBars(f.el.P) === (n === 'two')) return false;
  const { el: e, bay, yard: y } = f, P = Object.assign({}, e.P), plain = !isFree(bay) && !isIndoor(y) && !bay.inline && !isEnd(bay) && !diamBay(y, bay);
  const std0 = plain ? standard(y, bay) : null, B = plain ? readBay(y, bay) : null, open = s => ({ state: s === 'closed' ? 'closed' : 'open' });
  let moved = false;
  if (n === 'two') {
    P.bars = 'two';
    const near = B && !e.bus && B.head && B.head.e.type === 'ds' && B.run.filter(q => DEFS[q.type].role === 'series')[0] === e ? B.head.e : null;
    const u = near && busBehind({ type: 'hyb', x: near.x, P, bus: near.bus }, bay, y), far = u && B.ties.map(t => t.e).find(q => q.type === 'ds' && q.bus === u.id);
    if (far) {
      const shut = q => (q.P && q.P.state === 'open' ? 'open' : 'closed');
      for (const [k, v] of [['swA', shut(near)], ['swC', shut(far)]]) if (v !== HYB[k]) P[k] = v; else delete P[k];
      if (P.sides === 'b') delete P.sides;
      e.bus = near.bus;
      for (const q of [near, far]) removeAny(d, q.id);
      moved = true;
    }
  } else {
    const far = B && busBehind(e, bay, y), k = far && nearOf(e, bay, y), at = s => P[s] || HYB[s];
    if (far) {
      // (each just past its busbar and the module past them, for the order they stand in)
      const ds = (bus, i, s) => newEl(d, 'ds', bay.side * y.buses.find(u => u.id === bus).s + 0.5, { bus, desig: 'Q' + i, P: Object.assign(y.dsType === 'pg' ? { variant: 'pg' } : {}, at(s) === 'closed' ? {} : open(at(s))) });
      bay.eq.push(ds(e.bus, k, 'swA'), ds(far.id, 3 - k, 'swC'));
      delete e.bus; delete P.swA; P.sides = 'b'; e.x += 1;
      moved = true;
    }
    delete P.bars; delete P.swC;
  }
  e.P = P;
  if (!plain || !(moved || e.bus)) return true;
  const std1 = standard(y, bay);
  for (const q of bay.eq) {
    const a = q === e && moved ? null : std0.get(q), b = std1.get(q);
    if (b != null) q.x = R2(a == null || Math.abs(q.x - a) < 0.011 ? b : q.x + b - a);
  }
  return true;
}
// The next designation free in a bay: F1 taken gives F2. A switch skips the numbers that say what a
// switch does (Q0 a breaker, Q5 to Q9 earthing and line switches).
function nextDesig(list, desig) {
  const m = /^(\D*)(\d+)$/.exec(desig);
  if (!m) return desig;
  let n = +m[2] + 1;
  while (list.some(e => e.desig === m[1] + n) || (m[1] === 'Q' && (n % 10 === 0 || (n % 10 >= 5 && n < 10) || (n > 50 && n < 60)))) n++;
  return m[1] + n;
}
// A piece of equipment copied beside itself, its sizes and the way it faces with it
export function duplicateEl(d, id) {
  const f = findAny(d, id);
  return f && f.kind === 'el' ? addEquipment(d, f.bay.id, f.el.type, { after: id, P: f.el.P || {}, rot: f.el.rot }) : null;
}

/* ---- Items, yards, busbars ---------------------------------------------------------------- */
export function addItem(d, type, x, y, opts = {}) {
  const defn = DEFS[type];
  let S = null;
  // A drop on a bay's equipment area, a future bay or other plant is refused with its reason
  if (!opts.noCheck && d.yards.length) { let fit = null; try { S = opts.S || layout(d); fit = itemFits(d, S, type, [x, y]); } catch (e) { /* the layout answers later */ } if (fit && fit.level === 'block') throw new Error(fit.text); }
  let n = 1; const base = defn.desig.replace(/\d+$/, '');
  while (d.items.some(i => i.desig === base + n)) n++;
  const it = { id: nextId(d, 'i'), type, x: R2(x), y: R2(y), rot: opts.rot || 0, desig: base + n, P: opts.P || {} };
  if (d.yards.length) {
    // The voltage it takes its defaults from: the nearest yard
    let best = null, bd = Infinity;
    for (const yd of d.yards) { const dd = Math.hypot(yd.x - x, yd.y - y); if (dd < bd) { bd = dd; best = yd; } }
    if (best) it.yard = best.id;
  }
  // (gas-to-air bushings are for the GIS they are put down by, and face its hall)
  if (type === 'gab') { const g = facing(d, it.x, it.y); if (g) { it.yard = g.yard.id; if (opts.rot == null) it.rot = g.rot; } }
  // (a kiosk serves the bay it is put down by)
  if (type === 'kiosk' && S) { const B = nearBay(S, [it.x, it.y]); if (B) { it.bays = [B.id]; it.yard = B.yardId; } }
  // (a gate goes in the fence it is put down by, made as that fence is)
  if (type === 'gate') { const g = gateTo(d, null, [x, y], false, resolveParams(defn, it.P, {})); putGate({ items: [it] }, Object.assign(g, { id: it.id })); if (g.like) it.P = Object.assign(gateLike(g.like), it.P); }
  // (a noise wall goes round the transformer or reactor it is put down by, sized to it)
  if (type === 'nwall') try { const L = S || layout(d), T = roundOne(L, d, [x, y]); if (T) { const F = fitRound(L, d, T); Object.assign(it, F, { P: Object.assign(F.P, it.P) }); if (T.item.yard) it.yard = T.item.yard; } } catch (e) { /* as it was put down */ }
  d.items.push(it);
  return it.id;
}

/* A switchyard turned any way about its middle: its busbars and its bays with it, and what stands
   by them (refit.js turnWith). */
export function midYard(d, y) {
  const G = ground(y), cols = y.bays.filter(b => !isEnd(b)).map(b => b.col), o = isIndoor(y) ? lineup(d, y).outer : null;
  const u0 = o ? o.u0 : cols.length ? G.gr.edge(Math.min(...cols)) : 0, u1 = o ? o.u1 : cols.length ? G.gr.edge(Math.max(...cols) + 1) : 0;
  return { p: G.at((u0 + u1) / 2, o ? (o.s0 + o.s1) / 2 : 0), deg: G.deg(G.legAt((u0 + u1) / 2)), half: (u1 - u0) / 2 };
}
export function turnYard(d, id, deg) {
  const y = d.yards.find(v => v.id === id);
  if (!y || !Number.isFinite(deg)) return false;
  const { p } = midYard(d, y);
  const r = (deg - y.rot) * D2R, dx = y.x - p[0], dy = y.y - p[1];
  y.x = R2(p[0] + dx * Math.cos(r) - dy * Math.sin(r)); y.y = R2(p[1] + dx * Math.sin(r) + dy * Math.cos(r));
  y.rot = deg360(deg);
  return true;
}
export function addYard(d, kv, at) {
  const y = newYard(d, kv, { scheme: 'sbb', x: at ? at[0] : 10, y: at ? at[1] : 10 });
  y.buses.push({ id: nextId(d, 'u'), name: 'Main bus', s: 0 });
  // Its name is unique, by voltage
  let name = y.name, n = 2; while (d.yards.some(v => v.name === name)) name = y.name + ' ' + n++;
  y.name = name;
  d.yards.push(y);
  return y.id;
}

export function addBus(d, yardId) {
  const y = d.yards.find(v => v.id === yardId);
  if (!y) return null;
  const c = figs(y), sf = safety(y);
  if (isIndoor(y) && y.buses.length) return addBoardBus(d, y, busStep(c, sf));
  const sMax = y.buses.length ? Math.max(...y.buses.map(b => b.s)) : -1e9;
  // The second busbar of a double busbar, a transfer busbar or the far busbar of a breaker and a
  // half stands where the Quick Builder puts it; any other beside the last
  const at = y.buses.length === 1 ? secondBus(y) : null;
  const step = busStep(c, sf), leg = c.bp + legOff(c, sf), half = leg + 0.5;
  // (on the side of the others where no bay stands, the bays all on one side of a single busbar)
  const sMin = y.buses.length ? Math.min(...y.buses.map(b => b.s)) : 0;
  const free = s => isIndoor(y) || !y.bays.some(b => !b.inline && !isEnd(b) && b.eq.some(e => !(e.type === 'ds' && e.bus) && Math.abs(b.side * e.x - s) < half + lenOf(c, e.type, e.P) / 2));
  const spot = () => {
    const far = [sMax + step, sMin - step];
    if (free(far[0])) return far[0];
    if (free(far[1])) return far[1];
    // (over a row of equipment on either side: where the legs of its steel come down between pieces)
    const stands = s => ![-leg, leg].some(o => y.bays.some(b => !b.inline && !isEnd(b) && b.eq.some(e => Math.abs(b.side * e.x - s - o) < busPad(c) / 2 + 0.25 + lenOf(c, e.type, e.P) / 2)));
    for (let k = 0; k <= 20; k++) for (const [f, sg] of [[far[0], 1], [far[1], -1]]) if (stands(f + sg * k * 0.25)) return f + sg * k * 0.25;
    return far[0];
  };
  const s = at != null ? R2(y.buses[0].s + at) : y.buses.length ? R2(spot()) : 0;
  const id = nextId(d, 'u');
  y.buses.push({ id, name: y.scheme === 'mtb' && at != null ? 'Transfer bus' : 'Bus ' + (y.buses.length + 1), s });
  if (y.buses.length === 2 && at != null && y.scheme !== 'mtb' && y.buses[0].name === 'Main bus') y.buses[0].name = 'Bus 1';
  // (a disconnector standing under it, left by a busbar taken away, is tied to it)
  if (!isIndoor(y)) for (const b of y.bays) if (!b.inline && !isEnd(b)) for (const e of b.eq) if (e.type === 'ds' && !e.bus) {
    const probe = Object.assign({}, e, { bus: id }), eq = b.eq.map(q => q === e ? probe : q), x = standard(y, Object.assign({}, b, { eq })).get(probe);
    if (x != null && Math.abs(x - e.x) < 0.3) e.bus = id;
  }
  return id;
}
/* A second busbar on a gas-insulated board of 52 kV and over: it runs the length of the board, and
   every bay with a disconnector to the first gets one to it. Up to 40.5 kV a board has one busbar,
   and no board has three: null. */
export const canPair = y => isIndoor(y) && figs(y).Um > 40.5 && boardRows(y).length === 1;
function addBoardBus(d, y, step) {
  if (!canPair(y)) return null;
  const id = nextId(d, 'u'), one = y.buses[0], single = y.buses.length === 1;
  y.buses.push({ id, name: 'Bus 2', s: R2(one.s + step) });
  if (single) one.name = 'Bus 1';
  y.scheme = 'dbb';
  for (const b of y.bays) if (!b.inline) for (const e of b.eq.filter(q => q.type === 'ds' && q.bus)) {
    const n = b.eq.filter(q => q.type === 'ds').length + 1;
    b.eq.push(newEl(d, 'ds', R2(e.x + 0.15), { desig: 'Q' + n, bus: id }));
  }
  return id;
}
// Which side of a main and transfer yard's bays its transfer busbar runs on; it moves there while no bay stands
export function setTransfer(d, y, past) {
  if (past) y.tbus = 'past'; else delete y.tbus;
  const s = y.buses.length === 2 && !y.bays.some(b => b.eq.length) ? secondBus(y) : null;
  if (s != null) y.buses[1].s = R2(y.buses[0].s + s);
}
// The scheme of a yard, with the second busbar it needs while no bay stands in the way of one
export function setScheme(d, y, scheme) {
  y.scheme = scheme;
  if (y.buses.length === 1 && !y.bays.some(b => b.eq.length) && secondBus(y) != null) addBus(d, y.id);
}
// High level spans over the busbars: a transfer busbar's bypasses, a diameter's take-offs
export function raiseSpans(y) {
  if (isIndoor(y) || (y.scheme !== 'mtb' && !isDiam(y)) || y.buses.length < 2) return;
  const c = figs(y), sf = safety(y);
  if (isPast(y)) {
    const G = diameterGeom(c, sf, { dsType: y.dsType || 'cb', cbType: yardBreaker(y), nb: 2, scheme: 'bh' });
    raiseSpan(y, c, sf, G.out1 + 1.7 * c.pitch + 2 * c.pitch);
  } else if (y.scheme === 'mtb') {
    const far = Math.max(0, ...y.bays.flatMap(b => b.eq.filter(e => e.desig === 'Q9' || e.desig === 'T1').map(e => e.x)));
    raiseSpan(y, c, sf, far + Math.abs(y.buses[1].s - y.buses[0].s) + c.bp + legOff(c, sf) + 4);
  } else {
    const G = diameterGeom(c, sf, { dsType: y.dsType || 'cb', cbType: yardBreaker(y), nb: breakersOf(y), scheme: y.scheme });
    raiseSpan(y, c, sf, Math.abs(y.buses[1].s - y.buses[0].s) / 2 + G.out1 + 1.7 * c.pitch);
  }
}
/* How far apart two busbars side by side stand: their steel clear of each other, a footing apart
   (steel: that alone, without the room the builder leaves between them). */
const busPad = c => tubularAt(c.Um) ? 1.1 : portalCw(c.Um) + 0.45;
export function busStep(c, sf, steel = false) { return Math.max(2 * c.bp + 2 * legOff(c, sf) + Math.max(1, busPad(c) + 0.25), steel ? 0 : 2.4 * c.pitch); }
/* Where a yard's second busbar stands from its first, the Quick Builder's way for its scheme
   (generator.js busSpacing, diameterGeom): a transfer busbar behind the main one. null for a
   scheme that has no second busbar of its own. */
export function secondBus(y, cbT = yardBreaker(y)) {
  if (isIndoor(y) || !(isDiam(y) || ['dbb', 'mtb'].includes(y.scheme))) return null;
  const c = figs(y), sf = safety(y);
  if (isDiam(y)) return diameterGeom(c, sf, { dsType: y.dsType || 'cb', cbType: cbT, nb: breakersOf(y), scheme: y.scheme }).Ld;
  if (isPast(y)) return pastRun({ seq: 1, yards: [], items: [] }, y, c, 'line').S;
  const S2 = busSpacing(c, sf, y.scheme, y.dsType || 'cb', cbT).S2;
  return y.scheme === 'mtb' ? -S2 : S2;
}

export function duplicateItem(d, id) {
  const it = d.items.find(i => i.id === id);
  if (!it) return null;
  const c = JSON.parse(JSON.stringify(it));
  c.id = nextId(d, 'i');
  const base = (DEFS[it.type].desig || 'X').replace(/\d+$/, '');
  let n = 1; while (d.items.some(i => i.desig === base + n)) n++;
  c.desig = base + n;
  c.x = R2(it.x + 6); c.y = R2(it.y);
  // (a gate's copy beside it, along its fence)
  if (it.type === 'gate') { const r = (it.rot || 0) * D2R, W = resolveParams(DEFS.gate, it.P || {}, {}).W; c.x = R2(it.x + (W + 1.5) * Math.cos(r)); c.y = R2(it.y + (W + 1.5) * Math.sin(r)); }
  // (a copied transformer has no earthing of its own until one is put on it)
  delete c.ner; delete c.nerM; delete c.et; delete c.sldAt;
  d.items.push(c);
  return c.id;
}

/* Remove anything by id; what referred to it lets go (a bay's feed, a link, a busbar tie). */
const dropFree = (y, b) => { if (!isFree(b)) return; y.free = y.free.filter(v => v !== b); if (!y.free.length) delete y.free; };
export function removeAny(d, id) {
  const f = findAny(d, id);
  if (!f) return false;
  if (f.kind === 'yard') {
    d.yards = d.yards.filter(y => y !== f.yard);
    for (const it of d.items) if (it.yard === id) delete it.yard;
  } else if (f.kind === 'bus') {
    // (a hybrid module under it with a bushing to the busbar behind goes on that one, its run with it)
    const over = f.yard.bays.flatMap(b => b.eq.filter(e => e.bus === id).map(e => [e, busBehind(e, b, f.yard), b])).filter(v => v[1]);
    for (const [e, u, b] of over) {
      for (const q of b.eq) if (q === e || !q.bus) q.x = R2(q.x + b.side * (u.s - f.bus.s));
      e.bus = u.id; e.P = Object.assign({}, e.P, { swA: e.P.swC || HYB.swC, swC: e.P.swA || HYB.swA });
    }
    f.yard.buses = f.yard.buses.filter(b => b !== f.bus);
    for (const b of f.yard.bays) { for (const e of b.eq) if (e.bus === id) delete e.bus; if (b.bus === id) b.bus = f.yard.buses[0] ? f.yard.buses[0].id : ''; }
  } else if (f.kind === 'bay') {
    f.yard.bays = f.yard.bays.filter(b => b !== f.bay);
    dropFree(f.yard, f.bay);
  } else if (f.kind === 'el') {
    f.bay.eq = f.bay.eq.filter(e => e !== f.el);
    // (a span that left it leaves the piece next to it, further along or, none there, the one before)
    const at = f.bay.eq.filter(e => !e.bus && !e.link && (e.x < 0) === (f.el.x < 0)).sort((a, b) => a.x - b.x), next = at.find(e => e.x > f.el.x) || at[at.length - 1];
    for (const e of f.bay.eq) if (e.link && e.link.from === id) { if (next && !isIndoor(f.yard)) e.link = { ...e.link, from: next.id }; else delete e.link; }
    if (!f.bay.eq.length) dropFree(f.yard, f.bay);
  } else if (f.kind === 'item') {
    d.items = d.items.filter(i => i !== f.item);
    for (const y of d.yards) for (const b of y.bays) unfeed(b, id);
    // (an earthing transformer or a resistor taken away on its own: what stood behind it goes back)
    for (const it of d.items) { if (it.et === id) delete it.et; if (it.ner === id) delete it.ner; if (it.nerM === id) delete it.nerM; }
  } else if (f.kind === 'wire') {
    dropWires(d, w => w.id === id);
  } else if (f.kind === 'run') {
    // (one of a bay's own conductors: left out, and put back from the bay's panel)
    f.bay.runs = Object.assign({}, f.bay.runs, { [f.key]: { off: true } });
  } else {
    // (what is drawn on the sheets, a section line)
    const k = f.kind === 'mark' ? 'marks' : 'cuts';
    d[k] = d[k].filter(o => o.id !== id);
    if (!d[k].length) delete d[k];
  }
  return true;
}

/* Where a world point falls in a yard: its column and side, for a dropped bay; end -1 or 1 past
   the start or the end of a single busbar, in line with it. */
export function yardSpot(y, x, yy) {
  const c = figs(y), G = colGrid(y, c), [u, s] = ground(y, G).us(x, yy);
  const s0 = y.buses.length ? y.buses.reduce((a, b) => a + b.s, 0) / y.buses.length : 0;
  const plain = y.bays.filter(b => !b.inline && !isEnd(b)).map(b => b.col);
  let end = 0;
  if (!isIndoor(y) && !isDiam(y) && y.buses.length && singleBus(y) && plain.length && Math.abs(s - s0) < c.W / 2) {
    if (u < G.edge(Math.min(...plain))) end = -1;
    else if (u > G.edge(Math.max(...plain) + 1)) end = 1;
  }
  return { col: Math.max(0, G.at(u)), side: s >= s0 ? 1 : -1, u, s, end };
}

/* Grow the land (never shrink it) so everything is inside the fence with E to spare and room to
   walk round, moving the design over if it hangs off the west or south edge. */
export function fitLand(d, S, extent, shrink, was = null) {
  // Land drawn to its own outline (a plot on the map) is what it is: it never grows or shrinks
  if (!isFinite(extent.x0) || d.site.land || d.site.fenceLine || lineHeld(d)) return false;
  const line = holdPerimeter(d);   // (the fence, its gates and the lights along it go to the new line)
  const E = Math.max(3, ...S.yards.map(y => y.sf.E / 1000));
  const pad = d.site.fence + E + 3;
  const b = Object.assign({}, extent), { W: W0, D: D0 } = d.site, f = d.site.fence;
  /* Roads and trenches inside the fence too, half a metre in; a road that runs out over the edge of
     the land (as net.js has it, its end within 1.5 m of it) still ends on that edge, and a gate on
     its way stays on it. was: road id -> the edges its ends were on before a change moved them. */
  const out = [];
  for (const it of d.items) if (it.type === 'road' || it.type === 'trench') {
    const e = endsOf(it), P = paramsOf(it), hw = P.W / 2 + (it.type === 'road' ? 0.15 : 0), L = Math.hypot(e[1][0] - e[0][0], e[1][1] - e[0][1]) || 1, ux = (e[1][0] - e[0][0]) / L, uy = (e[1][1] - e[0][1]) / L;
    e.forEach((p, k) => {
      const sd = it.type !== 'road' ? null : was && was.has(it.id) ? was.get(it.id)[k] : edgeAt(d.site, p, ux);
      if (sd) { out.push({ it, k, sd, at: sd === 'w' || sd === 'e' ? p[1] : p[0], hw }); return; }
      const m = f + 0.5 - pad, rx = Math.abs(uy) * hw, ry = Math.abs(ux) * hw;
      b.x0 = Math.min(b.x0, p[0] - rx - m); b.x1 = Math.max(b.x1, p[0] + rx + m); b.y0 = Math.min(b.y0, p[1] - ry - m); b.y1 = Math.max(b.y1, p[1] + ry + m);
    });
  }
  const side = d.site.gateSide, across = side === 's' || side === 'n', len = (W, D) => Math.max(1, (across ? W : D) - 2 * f);
  // (each side of the fence is measured anticlockwise about the site)
  const gate = side === 's' || side === 'e' ? f + d.site.gatePos * len(W0, D0) : (across ? W0 : D0) - f - d.site.gatePos * len(W0, D0);
  const on = out.some(r => r.sd === side && Math.abs(r.at - gate) < r.hw + 1);
  const dx = b.x0 < pad || shrink ? pad - b.x0 : 0, dy = b.y0 < pad || shrink ? pad - b.y0 : 0;
  if (dx || dy) {
    for (const v of [...d.yards, ...d.items, ...(d.wires || [])]) { v.x = R2(v.x + dx); v.y = R2(v.y + dy); }
    // (the land's corner on the designer's grid: what stood at E 60 still does)
    d.site.e0 = R2((d.site.e0 || 0) - dx); d.site.n0 = R2((d.site.n0 || 0) - dy);
  }
  const W = Math.ceil((b.x1 + dx + pad) / 5) * 5, D = Math.ceil((b.y1 + dy + pad) / 5) * 5;
  d.site.W = shrink ? W : Math.max(d.site.W, W); d.site.D = shrink ? D : Math.max(d.site.D, D);
  const { W: W1, D: D1 } = d.site;
  for (const r of out) {
    if (r.it.pin || r.it.st === 'ex') continue;   // (it ends where it ends: pins.js)
    const e = endsOf(r.it), p = e[r.k], q = r.sd === 'w' || r.sd === 'e' ? p[0] - (r.sd === 'e' ? W1 : 0) : p[1] - (r.sd === 'n' ? D1 : 0);
    // (an end over the edge as drawn stays as far over it)
    if (!dx && !dy && W1 === W0 && D1 === D0 && (!was || Math.abs(q) < 1.5)) continue;
    e[r.k] = r.sd === 'w' ? [0, p[1]] : r.sd === 'e' ? [W1, p[1]] : r.sd === 's' ? [p[0], 0] : [p[0], D1];
    if (Math.hypot(e[1][0] - e[0][0], e[1][1] - e[0][1]) > 1) setEnds(r.it, e[0], e[1]);
  }
  if (on && (dx || dy || W1 !== W0 || D1 !== D0)) {
    const g = gate + (across ? dx : dy), t = side === 's' || side === 'e' ? g - f : (across ? W1 : D1) - f - g;
    d.site.gatePos = Math.min(1, Math.max(0, Math.round(t / len(W1, D1) * 1e5) / 1e5));
  }
  line(d);
  return true;
}

// The edge of the land a road ends on, by the way it runs (ux: how far along x): null, short of all
function edgeAt(site, p, ux) {
  const near = (v, L) => Math.abs(v) < 1.5 ? 0 : Math.abs(v - L) < 1.5 ? 1 : null, k = Math.abs(ux) > 0.7 ? near(p[0], site.W) : near(p[1], site.D);
  return k == null ? null : Math.abs(ux) > 0.7 ? 'we'[k] : 'sn'[k];
}
// The edges of the land each road's ends are on (road id -> [start, end])
export function roadEdges(d) {
  const out = new Map();
  for (const it of d.items) if (it.type === 'road') { const e = endsOf(it), L = Math.hypot(e[1][0] - e[0][0], e[1][1] - e[0][1]) || 1; out.set(it.id, e.map(p => edgeAt(d.site, p, (e[1][0] - e[0][0]) / L))); }
  return out;
}

/* A bay put back to back with another in its column: moved out from the busbar until its first
   piece and the other's stand clear of each other under it, phase to phase and at their feet. */
function clearBack(y, bay) {
  const b = !bay.inline && !isEnd(bay) && y.bays.find(v => v !== bay && !v.inline && v.col === bay.col && backToBack(y, v, bay.side));
  if (!b || !b.eq.length || !bay.eq.length) return;
  const c = figs(y), sf = safety(y), u0 = (y.buses[0] || {}).s || 0;
  // (a bus disconnector on the diagonal under the busbar has a pole under each of its phases)
  const inner = v => Math.min(...v.eq.filter(e => !e.link).map(e => e.x - lenOf(c, e.type, e.P) / 2 - (e.type === 'ds' && e.bus && Math.abs(e.x - v.side * u0) < c.bp ? c.bp : 0)));
  const off = R2(Math.max(0.6, sf.Npp / 1000 + 0.3) - inner(bay) - inner(b));
  if (off > 0) for (const e of bay.eq) e.x = R2(e.x + off);
}
/* Move a bay to another column or side of its yard. A bay already in that column swaps places
   with it (on a single busbar only one on the same side does: two may stand back to back); a bay
   that changes side has its busbar droppers mirrored, and the transformer it feeds follows it. Gives back false when the column holds a bus section, 'across' when the bay would run
   out on the side its transfer busbar stands on, over that busbar and its own bypass. */
export function moveBay(d, bayId, col, side) {
  const f = findAny(d, bayId);
  if (!f || f.kind !== 'bay' || f.bay.inline) return false;
  const y = f.yard, bay = f.bay, oc = bay.col, os = bay.side;
  if (y.bays.some(b => b.inline && col >= b.col && col < b.col + (b.span || 1))) return false;
  // (a bay standing at a busbar's end goes across the busbar into that column)
  if (isEnd(bay)) return toColumn(d, y, bay, col, side);
  const to = diamBay(y, bay) || isIndoor(y) ? 1 : (isDiam(y) || isPast(y)) && bay.eq.length ? os : side;
  const other = y.bays.find(b => b !== bay && !b.inline && !isEnd(b) && b.col === col && !backToBack(y, b, to));
  const across = (b, s2) => b && b.side !== s2 && !isIndoor(y) && b.eq.some(e => { const u = e.link && e.bus && y.buses.find(v => v.id === e.bus); return u && s2 * u.s > 0.5; });
  if (across(bay, side) || (other && across(other, other.side === side && os !== side ? os : other.side))) return 'across';
  // (the two of them in their new columns: how far each centre line goes)
  const y1 = Object.assign({}, y, { bays: y.bays.map(b => b === bay ? Object.assign({}, b, { col }) : b === other ? Object.assign({}, b, { col: oc }) : b) }), G0 = ground(y), G1 = ground(y1);
  const place = (b, c2, s2) => {
    const c1 = b.col, s1 = b.side;
    const last = m => m.eq.reduce((v, e) => Math.max(v, e.x), 0), x1 = last(b);
    b.col = c2;
    flipSide(y, b, s2);
    if (!isIndoor(y) && c2 !== c1) retie(y, b);
    clearBack(y, b);
    // (a switchboard panel moves along the line-up alone: its transformer stays where it stands)
    if (!b.feeds || isIndoor(y)) return;
    // (nor one that stands at the end of a bay of the yard above, which this bay takes power from)
    const it = d.items.find(i => i.id === b.feeds.item);
    if (!it || (it.yard && it.yard !== y.id)) return;
    const k0 = G0.legOf(c1), k1 = G1.legOf(c2), du = G1.gr.mid(c2) - G0.gr.mid(c1);
    // (across to the other side: as far out from the busbars there, turned round)
    if (s2 !== s1) {
      const [u, s] = G0.on(k0, it.x, it.y), p = G0.at(u, -s + s2 * (last(b) - x1), k0);
      it.x = p[0]; it.y = p[1]; it.rot = ((it.rot + 180) % 360 + 360) % 360;
    }
    carryOver(it, G0, k0, G1, k1, du);
  };
  if (diamBay(y, bay) || isIndoor(y)) side = 1; else if ((isDiam(y) || isPast(y)) && bay.eq.length) side = bay.side;
  place(bay, col, side);
  if (other) place(other, oc, other.side === side && os !== side ? os : other.side);
  return true;
}

/* Where a bay stands against its busbar (at: 'col', 'start' or 'end'): across it in a column, or
   in line with it at its start or its end, as a line passes straight on into a busbar. Its
   equipment is spaced afresh from the busbar, plant it feeds stands at its new end and its kiosk
   beside it. A single busbar (sectioned or not) has one end each way; with several, the bay stands
   at the end of the one it is on (its bus disconnector's, or bus: another's id), as a circuit
   carries straight on from the corner of a ring. A diameter, which runs between its busbars, has no
   such end; of several busbars, an arrangement of the reader's own ties a bay to none of them, and a
   bay with a transfer busbar needs room across for its bypass. Gives false when nothing changed, 'taken' when a bay already stands at that end. */
export const canStand = (y, b) => !isIndoor(y) && !b.inline && !isFree(b) && !diamBay(y, b) && y.buses.length > 0 && (singleBus(y) || !['own', 'mtb'].includes(y.scheme));
export function standBay(d, bayId, at, bus) {
  const f = findAny(d, bayId);
  if (!f || f.kind !== 'bay' || f.bay.inline) return false;
  const y = f.yard, bay = f.bay, want = at === 'start' ? -1 : at === 'end' ? 1 : 0;
  if (isIndoor(y) || (bay.end || 0) === want && !(bus && bay.end && bay.bus !== bus)) return false;
  if (!want) {
    // Back across the busbar: into a free column between the bays, else next to the end it
    // stood at (the bays moving along one where it stood at the start of column 0)
    const plain = y.bays.filter(b => !b.inline && !isEnd(b)).map(b => b.col);
    const first = plain.length ? Math.min(...plain) : 0, last = plain.length ? Math.max(...plain) : -1, gap0 = freeCol(y);
    const col = gap0 < last ? gap0 : bay.end > 0 ? last + 1 : Math.max(0, first - 1);
    return toColumn(d, y, bay, col, 1);
  }
  if (!canStand(y, bay)) return false;
  // That end of the busbar row: the section that starts first, or ends last
  const one = singleBus(y), tied = bus || (bay.eq.find(e => e.bus && !e.link) || {}).bus;
  const u = !one && y.buses.find(b => b.id === tied) || y.buses.slice().sort((a, b) => want < 0 ? (a.from ?? -1e9) - (b.from ?? -1e9) : (b.to ?? 1e9) - (a.to ?? 1e9))[0];
  if (y.bays.some(b => b !== bay && isEnd(b) && b.end === want && (b.bus === u.id || one && !y.buses.some(v => v.id === b.bus)))) return 'taken';
  const plain = y.bays.filter(b => b !== bay && !b.inline && !isEnd(b)).map(b => b.col);
  bay.end = want; bay.bus = u.id; bay.side = 1;
  bay.col = want < 0 ? -1 : (plain.length ? Math.max(...plain) : 0) + 1;
  retie(y, bay);
  spaceEnd(y, bay, true);
  // (the column it leaves stays free: the bays either side keep their places)
  settle(d, y, bay);
  return true;
}
// A bay at a busbar's end moved across the busbar into column col on side side
function toColumn(d, y, bay, col, side) {
  if (y.bays.some(b => b !== bay && !b.inline && !isEnd(b) && b.col === col)) shiftCols(d, y, col, 1);
  delete bay.end; delete bay.bus;
  bay.col = col; bay.side = isDiam(y) ? 1 : side < 0 ? -1 : 1;
  retie(y, bay);
  const c = figs(y), ties = bay.eq.filter(e => e.bus && !e.link), main = bay.eq.filter(e => !e.bus && !e.link).sort((a, b) => a.x - b.x);
  const u = ties.length ? y.buses.find(v => v.id === ties[0].bus) : null;
  // (from its busbar's centre line, its bus disconnector on the diagonal: generator.js run)
  const list = (u ? [ties[0]] : []).concat(main), seq = d.seq;
  const out = run(d, c, u ? bay.side * u.s : 0, list.map(e => Object.assign({ type: e.type, P: e.P || {} }, e.bus ? { bus: e.bus } : {})));
  d.seq = seq;   // (a probe: no ids spent)
  list.forEach((e, i) => { e.x = out[i].x; });
  for (const e of ties.slice(1)) { const v = y.buses.find(w => w.id === e.bus); if (v) e.x = R2(bay.side * v.s + (out[0] ? out[0].x - bay.side * u.s : 0)); }
  settle(d, y, bay);
  return true;
}
/* A bay at a busbar's end, its equipment spaced along it from the busbar's end as the Quick
   Builder spaces it (generator.js endRun), its bus disconnector first. exact: laid out afresh;
   else only pushed out where a piece stands too close to the one before it. Gives whether a
   piece moved. */
export function spaceEnd(y, bay, exact) {
  if (!isEnd(bay) || !bay.eq.length) return false;
  const c = figs(y), sf = safety(y), u = y.buses.find(v => v.id === bay.bus) || y.buses[0];
  const list = bay.eq.filter(e => !e.link).sort((a, b) => (a.bus ? 0 : 1) - (b.bus ? 0 : 1) || a.x - b.x);
  let at = 0, moved = false;
  list.forEach((e, i) => {
    at = i ? (exact ? at : list[i - 1].x) + gap(c, list[i - 1], e) : lenOf(c, e.type, e.P) / 2 + endGap(c, sf, (u && u.type) || y.busType || 'strung');
    if ((exact || e.x < at - 0.01) && Math.abs(e.x - R2(at)) > 0.005) { e.x = R2(at); moved = true; }
  });
  return moved;
}
// After a bay moved to stand elsewhere: plant it feeds (from its HV side) at its new end, its own
// kiosk beside it
function settle(d, y, bay) {
  const it = bay.feeds && bay.feeds.w === 'hv' && d.items.find(i => i.id === bay.feeds.item);
  if (it && (!it.yard || it.yard === y.id)) {
    const x0 = it.x, y0 = it.y;
    placeAtEnd(d, y, bay, it);
    // (its earthing goes with it)
    for (const o of beside(d, it)) { o.x = R2(o.x + it.x - x0); o.y = R2(o.y + it.y - y0); }
  }
  const own = d.items.find(i => i.type === 'kiosk' && i.bays && i.bays.length === 1 && i.bays[0] === bay.id);
  if (own) reseat(d, own);
}
// A kiosk put afresh beside the breaker of a bay (its first, without one named), clear of what stands
// there now. Gives whether it moved.
function reseat(d, own, id = own.bays[0]) {
  const all = d.items.slice(), had = new Set(all), served = new Map(all.filter(i => i.type === 'kiosk' && i.bays).map(i => [i, i.bays.slice()]));
  d.items = d.items.filter(i => i !== own);
  try { placeKiosks({ d, o: { kiosks: true }, only: new Set([id]) }); } catch (e) { /* it stays */ }
  // (it keeps its place in the list, the tag and the bays it had, and so do the others)
  const k = d.items.find(i => i.type === 'kiosk' && !had.has(i)), at = k && [k.x, k.y, k.rot];
  d.items = all;
  for (const [i, v] of served) i.bays = v;
  if (!k || at[0] === own.x && at[1] === own.y) return false;
  [own.x, own.y, own.rot] = at;
  return true;
}
// The last leg of a kiosk's trench, its open end beside where the kiosk stands now, moved sideways under it
function bringLeg(d, K, held) {
  const runs = d.items.filter(i => i.type === 'trench'), kiosks = d.items.filter(i => i.type === 'kiosk');
  let best = null;
  for (const t of runs) {
    if (held.has(t.id) || t.pin || t.st === 'ex') continue;
    const e = endsOf(t), L = Math.hypot(e[1][0] - e[0][0], e[1][1] - e[0][1]) || 1, u = [(e[1][0] - e[0][0]) / L, (e[1][1] - e[0][1]) / L];
    for (const q of e) {
      if (L > 6 || runs.some(o => o !== t && segNear(q, ...endsOf(o)).d < 0.8) || kiosks.some(o => o !== K && Math.hypot(o.x - q[0], o.y - q[1]) < 0.8)) continue;
      const v = [K.x - q[0], K.y - q[1]], k = v[1] * u[0] - v[0] * u[1];
      if (Math.abs(v[0] * u[0] + v[1] * u[1]) < 1 && Math.abs(k) < 10 && (!best || Math.abs(k) < Math.abs(best.k))) best = { t, k, n: [-u[1], u[0]] };
    }
  }
  if (!best || Math.abs(best.k) < 0.3) return [];
  moveRoute(d, best.t.id, R2(best.n[0] * best.k), R2(best.n[1] * best.k));
  return [best.t.id];
}
/* The kiosks that bays put in or moved (their ids in fresh) came down on: a bay's kiosk may stand on the
   open ground of the column beside it. Each goes beside its own breaker again; in bays too narrow for one
   between them, past the new bay, which it serves too. Gives the ids of those. */
export function clearKiosks(d, fresh, held = new Set()) {
  const out = [];
  for (const y of d.yards) {
    if (isIndoor(y)) continue;
    const G = ground(y), C = colGrid(y);
    for (const b of y.bays) {
      if (!fresh.has(b.id) || b.inline || isEnd(b) || !b.eq.length) continue;
      const hw = bayFigs(y, b).p + 1.4, end = Math.max(...b.eq.map(e => e.x)) + 1;
      for (const K of d.items.slice()) {
        if (K.type !== 'kiosk' || held.has(K.id) || K.pin || K.st === 'ex' || !(K.bays || []).length || K.bays.includes(b.id)) continue;
        const [u, v] = G.on(G.legOf(b.col), K.x, K.y), at = v * (b.side || 1);
        if (Math.abs(u - C.mid(b.col)) >= hw || at <= 0 || at >= end) continue;
        if (!reseat(d, K)) { if (!reseat(d, K, b.id)) continue; K.bays.push(b.id); }
        out.push(K.id, ...bringLeg(d, K, held));
      }
    }
  }
  return out;
}

// A line end keeps its position, orientation, identity and any high-level span link.
// A breaker-and-a-half diameter has two independent circuits and keeps its bay kind.
export function retermLine(y, bay, el, type) {
  if (!['gantry', 'cse'].includes(el.type) || !['gantry', 'cse'].includes(type) || type === el.type) return;
  const open = type === 'gantry';
  if (/^[GX]\d+$/.test(el.desig)) el.desig = (open ? 'G' : 'X') + el.desig.slice(1);
  const previous = el.P;
  el.type = type;
  el.P = el.otherEndP || {};
  if (previous && Object.keys(previous).length) el.otherEndP = previous;
  else delete el.otherEndP;
  const kind = open ? 'line' : 'cable';
  const rename = name => /^(Line|Cable) \d+$/.test(name)
    ? nextName(y, kind, name.replace(/^\w+/, KIND_NAME[kind])) : name;
  // Keep user labels. The SLD reads the generated circuit names out of the diameter title.
  if (!diamBay(y, bay) || y.scheme === 'dbrk') {
    bay.kind = kind;
    bay.name = rename(bay.name);
  } else {
    const title = /^(Diameter \d+) \(([^)]+)\)$/.exec(bay.name);
    if (!title) return;
    const names = title[2].split(', '), index = el.rot === 180 ? 0 : names.length - 1;
    names[index] = rename(names[index]);
    bay.name = title[1] + ' (' + names.join(', ') + ')';
  }
}

/* ---- A transformer's connections ------------------------------------------------------------
   Which windings of a transformer are cabled (a cable box or cable connection on the tank), from
   its parameters as resolved for its switchyard. */
export function txCabled(d, it) {
  const y = (it.yard && d.yards.find(v => v.id === it.yard)) || d.yards[0];
  const P = resolveParams(DEFS[it.type], it.P || {}, y ? figs(y) : Object.assign({ kv: 132 }, classOf(132)));
  return Object.fromEntries(windsOf(it.type).map(w => [w, cabled(P, w)]));
}
/* After a winding's connection changes between cable and open bushings (was: txCabled before the
   change), each bay that feeds it ends the way the winding now takes. To a cable: an HV bay's own
   landing gantry becomes its sealing ends (with none, the layout draws them past its arresters);
   an LV incomer's gantry comes out and its arresters become the sealing ends. To open
   bushings: an HV bay's sealing ends come out (its arresters take the strung connection); an LV
   incomer's sealing ends become its arresters, with a landing gantry past them for the span over
   the road. A three-winding unit's MV goes as its LV. Links (a breaker-and-a-half circuit's span) are
   left as they are. */
export function retermTx(d, it, was) {
  const now = txCabled(d, it);
  for (const w of windsOf(it.type)) {
    if (now[w] === was[w]) continue;
    for (const y of d.yards) for (const bay of y.bays) {
      if (!bay.feeds || bay.feeds.item !== it.id || bay.feeds.w !== w) continue;
      const c = figs(y), free = bay.eq.filter(e => !e.bus && !e.link);
      if (!free.length) continue;
      const cse = free.find(e => e.type === 'cse'), gan = free.find(e => e.type === 'gantry');
      if (now[w]) {
        if (cse) continue;
        if (isLow(w)) {
          // LV: the cable box carries its arresters on the tank, so the incomer's landing gantry
          // comes out and the arresters at its end become the sealing ends
          if (gan) bay.eq = bay.eq.filter(e => e !== gan);
          const end = bay.eq.filter(e => !e.bus && !e.link).reduce((m, e) => (!m || e.x > m.x ? e : m), null);
          if (end && end.type === 'sa') { end.type = 'cse'; end.desig = 'X1'; delete end.P; }
        } else if (gan) { gan.type = 'cse'; gan.desig = 'X1'; delete gan.P; }
        // Else the bay ends where it did and the layout draws the sealing ends past it
      } else if (cse) {
        if (w === 'hv') { bay.eq = bay.eq.filter(e => e !== cse); continue; }
        // LV: its arresters where the sealing ends stood (unless it has its own), a gantry past them
        if (free.some(e => e.type === 'sa')) bay.eq = bay.eq.filter(e => e !== cse);
        else { cse.type = 'sa'; cse.desig = 'F1'; delete cse.P; }
        const at = bay.eq.filter(e => !e.bus && !e.link).reduce((m, e) => (!m || e.x > m.x ? e : m), null);
        const G = { type: 'gantry', P: { stub: 0, peak: 0 } };
        if (at) bay.eq.push(newEl(d, 'gantry', R2(at.x + gap(c, at, G)), { desig: 'G1', P: G.P }));
      }
    }
  }
}
