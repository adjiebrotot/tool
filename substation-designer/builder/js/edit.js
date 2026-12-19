/* Editing operations on the design, as plain functions: what a palette click, a drop or a button
   in Properties does. Each takes the design and changes it in place (the app snapshots it first,
   for Undo) and gives back the id of what it made, to select. */

import { DEFS, resolveParams } from './library.js';
import { newEl, newYard, nextId, figs, findAny } from './model.js';
import { classOf, safety, oilClearance, mvClass, levelsFor } from './classes.js';
import { eqFits, itemFits, itemFoot } from './rules.js';
import { layout, layoutItem } from './layout.js';
import { gap, run, legOff, lenOf, diameterGeom, diameterEq } from './generator.js';
import { hvCable, lvCable } from './parts/power.js';
import { isIndoor } from './indoor.js';

const R2 = v => Math.round(v * 100) / 100;
const D2R = Math.PI / 180;

/* ---- Bays --------------------------------------------------------------------------------- */
// Columns a yard's bays take (one bay per column, whichever side).
function usedCols(y) {
  const used = new Set();
  for (const b of y.bays) { if (b.inline) for (let i = 0; i < (b.span || 1); i++) used.add(b.col + i); else used.add(b.col); }
  return used;
}
export function freeCol(y, near) {
  const used = usedCols(y);
  if (near != null && !used.has(near)) return near;
  if (near != null) for (let r = 1; r < 200; r++) { if (!used.has(near + r)) return near + r; if (near - r >= 0 && !used.has(near - r)) return near - r; }
  let c = 0; while (used.has(c)) c++;
  return c;
}

const KIND_NAME = { line: 'Line', cable: 'Cable', tx: 'Transformer', coupler: 'Bus coupler', spare: 'Future bay' };
// A switchboard's panels go by what they do
const PANEL_NAME = { line: 'Feeder', cable: 'Feeder', tx: 'Incomer', txf: 'Transformer feeder', vt: 'Busbar VT', coupler: 'Bus section', spare: 'Spare panel' };
function nextName(y, kind, preferred) {
  const base = (isIndoor(y) ? PANEL_NAME[kind] : KIND_NAME[kind]) || 'Bay';
  if (kind === 'coupler' || kind === 'spare') return base;
  const used = name => y.bays.some(b => b.name === name || b.name.includes('(' + name + ',') ||
    b.name.includes('(' + name + ')') || b.name.includes(', ' + name + ')'));
  if (preferred && !used(preferred)) return preferred;
  let n = 1; while (used(base + ' ' + n)) n++;
  return base + ' ' + n;
}

// The breaker a yard's bays use: a dead tank where most of them have one
export function yardBreaker(y) {
  let live = 0, dead = 0;
  for (const b of y.bays) for (const e of b.eq) { if (e.type === 'cb') live++; else if (e.type === 'cbdt') dead++; }
  return dead > live ? 'cbdt' : 'cb';
}
/* The equipment of a new bay of this kind, for the yard it joins: tied to the yard's busbars the
   way its scheme ties them. */
export function bayEquipment(d, y, kind, side) {
  if (isIndoor(y)) return panelEquipment(d, y, kind);
  const c = figs(y), sf = safety(y), o = { dsType: y.dsType || 'cb', cbType: 'cb' };
  const pg = o.dsType === 'pg';
  const buses = y.buses.slice();
  if (kind === 'spare') return [];
  if (y.scheme === 'bh' && buses.length >= 2) {
    const G = diameterGeom(c, sf, o), u2 = buses.find(b => b.id === 'u2') || buses[1];
    const Ld = Math.max(G.Ld, u2 ? u2.s : G.Ld);
    const A = kind === 'line' || kind === 'cable' ? { kind, n: 0 } : null, B = kind === 'tx' ? { kind: 'tx', n: 0 } : null;
    const D = diameterEq(d, c, G, A, B, Ld);
    for (const e of D.eq) { if (e.bus === 'u1') e.bus = buses[0].id; if (e.bus === 'u2') e.bus = u2.id; }
    return D.eq;
  }
  // Bus disconnectors: one under each busbar the scheme ties this bay to, from the back forward
  const bx = b => side * b.s;
  let tied = [];
  if (y.scheme === 'dbb' && buses.length >= 2) tied = buses.slice(0, 2);
  else if (buses.length) tied = [buses.slice().sort((a, b) => Math.abs(a.s) - Math.abs(b.s))[0]];
  tied.sort((a, b) => bx(a) - bx(b));
  if (kind === 'coupler') tied = tied.slice(0, 1);   // a coupler's first disconnector is under one busbar, the second (past the breaker) under the other
  const eq = [];
  tied.forEach((b, i) => eq.push(newEl(d, 'ds', R2(bx(b)), { bus: b.id, desig: i === tied.length - 1 && tied.length > 1 ? 'Q2' : 'Q1', P: pg ? { variant: 'pg' } : {} })));
  if (tied.length === 2 && eq[0].desig === 'Q2') { eq[0].desig = 'Q1'; eq[1].desig = 'Q2'; }
  const front = tied.length ? Math.max(...tied.map(bx), 0) : 0;
  const head = eq.length ? { type: 'ds', P: eq[eq.length - 1].P } : null;
  if (kind === 'coupler') {
    if (tied.length < 2 && buses.length >= 2) tied = buses.slice(0, 2);
    const list = [{ type: 'cb', desig: 'Q0' }, { type: 'ct', desig: 'T1' }];
    const out = run(d, c, front + (head ? gap(c, head, list[0]) : 0), list);
    eq.push(...out);
    const other = buses.find(b => !eq.some(e => e.bus === b.id));
    if (other) eq.push(newEl(d, 'ds', R2(out[out.length - 1].x + gap(c, list[list.length - 1], { type: 'ds' })), { bus: other.id, desig: 'Q2', link: { from: out[out.length - 1].id }, P: { variant: pg ? 'cb' : o.dsType } }));
    return eq;
  }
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
    if (tr && src) eq.push(newEl(d, 'ds', R2(bx(tr)), { bus: tr.id, desig: 'Q7', link: { from: src.id }, P: { variant: 'pg', state: 'open' } }));
  }
  return eq;
}

/* A switchboard panel's equipment, as Quick start makes it: a gas-insulated panel's busbar side is
   a three-position switch, a metal-clad panel's breaker is withdrawable and isolates by racking out.
   A feeder ends in its cable terminations, an incomer has its voltage transformers too; a bus
   section's breaker is on the first busbar section and its riser on the next. */
function panelEquipment(d, y, kind) {
  const buses = y.buses.slice(), b1 = buses[0] ? buses[0].id : null;
  const at = (list, bus) => list.map((e, i) => newEl(d, e.type, R2(0.3 * (i + 1)), Object.assign({ desig: e.desig }, e.bus ? { bus: e.bus } : {})));
  const head = y.indoor === 'gis' ? [{ type: 'ds', desig: 'Q1', bus: b1 }, { type: 'cb', desig: 'Q0' }] : [{ type: 'cb', desig: 'Q0', bus: b1 }];
  if (kind === 'spare') return [];
  if (kind === 'vt') return at([{ type: 'vt', desig: 'T5', bus: b1 }]);
  if (kind === 'coupler') {
    const b2 = buses[1] ? buses[1].id : b1;
    return at([{ type: 'cb', desig: 'Q0', bus: b1 }, { type: 'ct', desig: 'T1' }, { type: 'ds', desig: 'Q2', bus: b2 }]);
  }
  const mid = kind === 'tx' ? [{ type: 'ct', desig: 'T1' }, { type: 'vt', desig: 'T5' }] : [{ type: 'ct', desig: 'T1' }];
  return at([...head, ...mid, { type: 'es', desig: 'Q8' }, { type: 'cse', desig: 'X1' }]);
}

/* A bay added at a column of the single line diagram (opts.insert): the bays from that column on
   move along one, with what they feed and their kiosks, so the new bay takes its place in the row.
   opts.feeds: the plant it connects to (no transformer is made for it); opts.name its name. */
export function addBay(d, yardId, kind, opts = {}) {
  const y = d.yards.find(v => v.id === yardId) || d.yards[0];
  if (!y) return null;
  const side = opts.side || (kind === 'tx' && y.scheme !== 'mtb' && y.scheme !== 'bh' && !isIndoor(y) ? -1 : 1);
  let col;
  if (opts.insert != null) { col = Math.max(0, Math.round(opts.insert)); if (usedCols(y).has(col)) shiftCols(d, y, col, 1); }
  else col = freeCol(y, opts.col);
  const bay = { id: nextId(d, 'b'), name: opts.name || nextName(y, kind), kind, col, side, eq: bayEquipment(d, y, kind, y.scheme === 'bh' ? 1 : side) };
  if (y.scheme === 'bh') bay.side = 1;
  y.bays.push(bay);
  if (!isIndoor(y)) retie(y, bay);
  if (isIndoor(y)) {
    // The panel hangs on the busbar section its place in the line-up is on (the nearest, past
    // the end of the board), and that section runs on to take it
    const dist = B => B.from != null && col < B.from ? B.from - col : B.to != null && col > B.to ? col - B.to : 0;
    const B = y.buses.slice().sort((a, b) => dist(a) - dist(b))[0];
    if (B) {
      const b1 = y.buses[0].id, i = y.buses.indexOf(B), next = y.buses[i + 1] || y.buses[i - 1] || B;
      for (const e of bay.eq) if (e.bus) e.bus = kind === 'coupler' && e.desig === 'Q2' ? next.id : e.bus === b1 ? B.id : e.bus;
      if (B.from != null && col < B.from) B.from = col;
      if (B.to != null && col > B.to) B.to = col;
    }
    // An incomer is fed from the LV side of a transformer of its voltage no other bay takes; on
    // the higher voltage side of an indoor substation, the panel feeds a transformer's HV side
    if (kind === 'tx' && opts.feeds) { bay.feeds = Object.assign({}, opts.feeds); if (bay.feeds.w === 'hv') { if (!opts.name) bay.name = nextName(y, 'txf'); bay.eq = bay.eq.filter(e => e.type !== 'vt'); } }
    else if (kind === 'tx') {
      const taken = new Set(d.yards.flatMap(v => v.bays).filter(b => b.feeds).map(b => b.feeds.item + ':' + b.feeds.w));
      const free = w => d.items.find(i => i.type === 'tx' && !taken.has(i.id + ':' + w) && i.P && Math.abs(+i.P[w] - y.kv) <= 0.15 * y.kv);
      const lv = free('lv'), hv = !lv && free('hv');
      if (lv) bay.feeds = { item: lv.id, w: 'lv' };
      else if (hv) { bay.feeds = { item: hv.id, w: 'hv' }; bay.name = nextName(y, 'txf'); bay.eq = bay.eq.filter(e => e.type !== 'vt'); }
    }
    return bay.id;
  }
  if (opts.feeds) bay.feeds = Object.assign({}, opts.feeds);
  else if (kind === 'tx') addTransformerFor(d, y, bay);
  return bay.id;
}

/* The bays of a yard from column `from` on move along n columns, the busbar ranges with them (a
   busbar section that starts at that column keeps its start and runs on over the new columns);
   outdoors, the plant they feed (and its earthing resistor) and the kiosks that serve only them
   move the same way. Gives the ids of the bays moved. */
export function shiftCols(d, y, from, n) {
  const moved = new Set();
  for (const b of y.bays) if (b.col >= from) { b.col += n; moved.add(b.id); }
  for (const u of y.buses) { if (u.from != null && u.from > from) u.from += n; if (u.to != null && u.to >= from) u.to += n; }
  if (!moved.size || isIndoor(y)) return moved;
  const r = y.rot * D2R, du = n * figs(y).W, go = new Set();
  // (plant that stands at the end of a bay of this yard: a transformer fed from a lower yard stays)
  const here = id => { const it = d.items.find(i => i.id === id); return it && (!it.yard || it.yard === y.id); };
  for (const b of y.bays) if (moved.has(b.id) && b.feeds && b.feeds.item && here(b.feeds.item)) go.add(b.feeds.item);
  for (const it of d.items) if (go.has(it.id) && it.ner) go.add(it.ner);
  for (const it of d.items) if (go.has(it.id) || (it.type === 'kiosk' && it.bays && it.bays.length && it.bays.every(id => moved.has(id)))) {
    it.x = R2(it.x + du * Math.cos(r)); it.y = R2(it.y + du * Math.sin(r));
  }
  return moved;
}

/* A bay's busbar ties, after it moves along a sectionalised busbar: a tie to a section that does
   not reach its column goes to the section of that busbar row that does, else the section it is
   tied to runs on one column to take it (a bay put in right beside its end). */
export function retie(y, bay) {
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

/* Bays of one yard put in a new order along the busbars (the single line diagram's order): they
   keep the columns they had between them, given out in the new order, so only the bays between
   the old place and the new one move, each with what it feeds. Gives the ids that moved. */
export function reorderBays(d, yardId, ids) {
  const y = d.yards.find(v => v.id === yardId);
  if (!y) return [];
  const bays = ids.map(id => y.bays.find(b => b.id === id)).filter(b => b && !b.inline);
  const slots = bays.map(b => b.col).sort((a, b) => a - b), W = figs(y).W, r = y.rot * D2R, out = [];
  bays.forEach((b, i) => {
    const dc = slots[i] - b.col;
    if (!dc) return;
    b.col = slots[i];
    out.push(b.id);
    if (!isIndoor(y)) {
      retie(y, b);
      const fed = b.feeds && b.feeds.item && d.items.find(i => i.id === b.feeds.item);
      const go = new Set(fed && (!fed.yard || fed.yard === y.id) ? [fed.id] : []);
      for (const it of d.items) if (go.has(it.id) && it.ner) go.add(it.ner);
      for (const it of d.items) if (go.has(it.id) || (it.type === 'kiosk' && it.bays && it.bays.length === 1 && it.bays[0] === b.id)) {
        it.x = R2(it.x + dc * W * Math.cos(r)); it.y = R2(it.y + dc * W * Math.sin(r));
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
  const bay = f.bay, c = figs(f.yard);
  const list = ids.map(id => bay.eq.find(e => e.id === id)).filter(e => e && !e.bus && !e.link);
  const slots = list.map(e => e.x).sort((a, b) => a - b), out = [];
  list.forEach((e, i) => { if (Math.abs(e.x - slots[i]) > 1e-6) { e.x = slots[i]; out.push(e.id); } });
  if (isIndoor(f.yard)) return out;
  // Then out from the busbar, each clear of the one before it
  const sorted = bay.eq.filter(e => !e.bus && !e.link).sort((a, b) => a.x - b.x);
  for (let i = 1; i < sorted.length; i++) {
    const need = R2(sorted[i - 1].x + gap(c, sorted[i - 1], sorted[i]));
    if (sorted[i].x < need - 0.01) { sorted[i].x = need; if (!out.includes(sorted[i].id)) out.push(sorted[i].id); }
  }
  return out;
}

/* Plant at the end of a bay, the way a transformer stands at the end of its bay: turned to it,
   centred on its column, its near side 2.5 m past the bay's last piece. */
export function placeAtEnd(d, y, bay, it) {
  if (isIndoor(y)) return false;
  const c = figs(y), yaw = y.rot * D2R;
  const last = bay.eq.reduce((m, e) => Math.max(m, e.x), 0);
  it.rot = (((y.rot + (bay.side > 0 ? 90 : -90)) + 180) % 360 + 360) % 360;
  it.x = 0; it.y = 0; it.yard = y.id;
  let near = -2;
  try {
    const R = layoutItem(d, it).items[it.id];
    if (R) { const ox = -Math.sin(yaw) * bay.side, oy = Math.cos(yaw) * bay.side; near = Math.min(...itemFoot(R).map(p => p[0] * ox + p[1] * oy)); }
  } catch (e) { /* a plain allowance */ }
  const sx = last + 2.5 - near, u = (bay.col + 0.5) * c.W, sv = bay.side * sx;
  it.x = R2(y.x + u * Math.cos(yaw) - sv * Math.sin(yaw)); it.y = R2(y.y + u * Math.sin(yaw) + sv * Math.cos(yaw));
  return true;
}

/* An indoor switchboard of a medium voltage: metal-clad to 24 kV, gas-insulated above, one busbar. */
export function addBoard(d, kv, at) {
  const cl = kv < 30 ? mvClass(kv) : classOf(kv);
  const y = newYard(d, cl.kv, { scheme: 'sbb', x: at ? at[0] : 10, y: at ? at[1] : 10, name: cl.kv + ' kV switchgear' });
  if (cl.kv !== y.kv) { const top = levelsFor(cl.Um).slice(-1)[0]; Object.assign(y, { kv: cl.kv, Um: cl.Um, LI: top.LI, SI: 0 }); }
  y.indoor = cl.Um > 24 ? 'gis' : 'mc';
  y.buses.push({ id: nextId(d, 'u'), name: cl.kv + ' kV bus', s: 0 });
  let name = y.name, n = 2; while (d.yards.some(v => v.name === name)) name = y.name + ' ' + n++;
  y.name = name;
  d.yards.push(y);
  return y.id;
}

/* A transformer at the end of a transformer bay, its HV side to the bay, and the bay fed to it. */
export function addTransformerFor(d, y, bay, P = {}) {
  const c = figs(y);
  const lv = c.kv >= 220 ? 132 : c.kv >= 110 ? 33 : 11;
  const Pt = Object.assign({ mva: c.kv >= 330 ? 500 : c.kv >= 220 ? 160 : c.kv >= 110 ? 60 : 30, hv: c.kv, lv }, P);
  const R = resolveParams(DEFS.tx, Pt, c);
  const bx = R.W / 2 + 0.6 + R.bundM;
  const last = bay.eq.reduce((m, e) => Math.max(m, e.x), 0);
  const sx = last + 2.5 + bx, u = (bay.col + 0.5) * c.W, s = bay.side * sx, yaw = y.rot * D2R;
  let n = 1; while (d.items.some(i => i.desig === 'TR' + n)) n++;
  const it = { id: nextId(d, 'i'), type: 'tx', x: R2(y.x + u * Math.cos(yaw) - s * Math.sin(yaw)), y: R2(y.y + u * Math.sin(yaw) + s * Math.cos(yaw)),
    rot: (((y.rot + (bay.side > 0 ? 90 : -90)) + 180) % 360 + 360) % 360, desig: 'TR' + n, P: Pt, yard: y.id };
  d.items.push(it);
  bay.feeds = { item: it.id, w: 'hv' };
  return it.id;
}

export function duplicateBay(d, bayId) {
  const f = findAny(d, bayId);
  if (!f || f.kind !== 'bay') return null;
  const y = f.yard, src = f.bay;
  const map = {};
  const bay = JSON.parse(JSON.stringify(src));
  bay.id = nextId(d, 'b');
  bay.col = freeCol(y, src.col + 1);
  bay.name = src.kind && KIND_NAME[src.kind] ? nextName(y, src.kind) : src.name + ' (copy)';
  for (const e of bay.eq) { const old = e.id; e.id = nextId(d, 'e'); map[old] = e.id; }
  for (const e of bay.eq) if (e.link && map[e.link.from]) e.link.from = map[e.link.from];
  delete bay.inline; delete bay.span;
  y.bays.push(bay);
  if (src.feeds && src.feeds.w === 'hv' && !isIndoor(y)) { delete bay.feeds; const it = d.items.find(i => i.id === src.feeds.item); addTransformerFor(d, y, bay, it ? Object.assign({}, it.P) : {}); }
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
  // The rules say first whether this part goes into this bay (the app shows the reason)
  const fit = eqFits(y, bay, type);
  if (fit && fit.level === 'block') throw new Error(fit.text);
  const el = newEl(d, type, 0);
  const list = bay.eq.slice().sort((a, b) => a.x - b.x);
  if (opts.x != null) el.x = R2(opts.x);
  else if (opts.after) {
    const a = list.find(e => e.id === opts.after);
    el.x = R2(a ? a.x + gap(c, a, el) : 0);
  } else {
    const ends = list.filter(e => DEFS[e.type] && DEFS[e.type].role === 'end' && !e.link && e.x >= 0);
    const body = list.filter(e => !ends.includes(e) && e.x >= -0.01);
    const last = body[body.length - 1];
    el.x = R2(last ? last.x + gap(c, last, el) : 0);
  }
  bay.eq.push(el);
  // Push later equipment out where it would now overlap
  const sorted = bay.eq.slice().sort((a, b) => a.x - b.x);
  const i0 = sorted.indexOf(el);
  for (let i = i0 + 1; i < sorted.length; i++) {
    const p = sorted[i - 1], e = sorted[i];
    if (e.bus || e.link) continue;
    const need = p.x + gap(c, p, e);
    if (e.x < need - 0.01) e.x = R2(need); else break;
  }
  return el.id;
}

/* ---- Items, yards, busbars ---------------------------------------------------------------- */
export function addItem(d, type, x, y, opts = {}) {
  const defn = DEFS[type];
  // A drop on a bay's equipment area, a future bay or other plant is refused with its reason
  if (!opts.noCheck && d.yards.length) { let fit = null; try { fit = itemFits(d, layout(d), type, [x, y]); } catch (e) { /* the layout answers later */ } if (fit && fit.level === 'block') throw new Error(fit.text); }
  let n = 1; const base = defn.desig.replace(/\d+$/, '');
  while (d.items.some(i => i.desig === base + n)) n++;
  const it = { id: nextId(d, 'i'), type, x: R2(x), y: R2(y), rot: opts.rot || 0, desig: base + n, P: opts.P || {} };
  if (d.yards.length) {
    // The voltage it takes its defaults from: the nearest yard
    let best = null, bd = Infinity;
    for (const yd of d.yards) { const dd = Math.hypot(yd.x - x, yd.y - y); if (dd < bd) { bd = dd; best = yd; } }
    if (best) it.yard = best.id;
  }
  d.items.push(it);
  return it.id;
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
  const sMax = y.buses.length ? Math.max(...y.buses.map(b => b.s)) : -1e9;
  const s = y.buses.length ? R2(sMax + Math.max(2 * c.bp + 2 * legOff(c, sf) + 1, 2.4 * c.pitch)) : 0;
  const id = nextId(d, 'u');
  y.buses.push({ id, name: 'Bus ' + (y.buses.length + 1), s });
  return id;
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
  d.items.push(c);
  return c.id;
}

/* Remove anything by id; what referred to it lets go (a bay's feed, a link, a busbar tie). */
export function removeAny(d, id) {
  const f = findAny(d, id);
  if (!f) return false;
  if (f.kind === 'yard') {
    d.yards = d.yards.filter(y => y !== f.yard);
    for (const it of d.items) if (it.yard === id) delete it.yard;
  } else if (f.kind === 'bus') {
    f.yard.buses = f.yard.buses.filter(b => b !== f.bus);
    for (const b of f.yard.bays) { for (const e of b.eq) if (e.bus === id) delete e.bus; if (b.bus === id) b.bus = f.yard.buses[0] ? f.yard.buses[0].id : ''; }
  } else if (f.kind === 'bay') {
    f.yard.bays = f.yard.bays.filter(b => b !== f.bay);
  } else if (f.kind === 'el') {
    f.bay.eq = f.bay.eq.filter(e => e !== f.el);
    for (const e of f.bay.eq) if (e.link && e.link.from === id) delete e.link;
  } else if (f.kind === 'item') {
    d.items = d.items.filter(i => i !== f.item);
    for (const y of d.yards) for (const b of y.bays) if (b.feeds && b.feeds.item === id) delete b.feeds;
  }
  return true;
}

/* Where a world point falls in a yard: its column and side, for a dropped bay. */
export function yardSpot(y, x, yy) {
  const c = figs(y), r = -y.rot * D2R, dx = x - y.x, dy = yy - y.y;
  const u = dx * Math.cos(r) - dy * Math.sin(r), s = dx * Math.sin(r) + dy * Math.cos(r);
  const s0 = y.buses.length ? y.buses.reduce((a, b) => a + b.s, 0) / y.buses.length : 0;
  return { col: Math.max(0, Math.floor(u / c.W)), side: s >= s0 ? 1 : -1, u, s };
}

/* Grow the land (never shrink it) so everything is inside the fence with E to spare and room to
   walk round, moving the design over if it hangs off the west or south edge. */
export function fitLand(d, S, extent, shrink) {
  const b = extent;
  // Land drawn to its own outline (a plot on the map) is what it is: it never grows or shrinks
  if (!isFinite(b.x0) || d.site.land || d.site.fenceLine) return false;
  const E = Math.max(3, ...S.yards.map(y => y.sf.E / 1000));
  const pad = d.site.fence + E + 3;
  const dx = b.x0 < pad || shrink ? pad - b.x0 : 0, dy = b.y0 < pad || shrink ? pad - b.y0 : 0;
  if (dx || dy) { for (const y of d.yards) { y.x = R2(y.x + dx); y.y = R2(y.y + dy); } for (const it of d.items) { it.x = R2(it.x + dx); it.y = R2(it.y + dy); } }
  const W = Math.ceil((b.x1 + dx + pad) / 5) * 5, D = Math.ceil((b.y1 + dy + pad) / 5) * 5;
  d.site.W = shrink ? W : Math.max(d.site.W, W); d.site.D = shrink ? D : Math.max(d.site.D, D);
  // Roads that ran wall to wall still do
  return true;
}

/* Move a bay to another column or side of its yard. A bay already in that column swaps places
   with it; a bay that changes side has its busbar droppers mirrored, and the transformer it feeds
   follows it. Gives back false when the column holds a bus section. */
export function moveBay(d, bayId, col, side) {
  const f = findAny(d, bayId);
  if (!f || f.kind !== 'bay' || f.bay.inline) return false;
  const y = f.yard, bay = f.bay, oc = bay.col, os = bay.side;
  if (y.bays.some(b => b.inline && col >= b.col && col < b.col + (b.span || 1))) return false;
  const other = y.bays.find(b => b !== bay && !b.inline && b.col === col);
  const W = figs(y).W;
  const place = (b, c2, s2) => {
    const c1 = b.col, s1 = b.side;
    b.col = c2; b.side = s2;
    if (s2 !== s1) for (const e of b.eq) if (e.bus) { const bus = y.buses.find(u => u.id === e.bus); if (bus) e.x = R2(s2 * bus.s); }
    // (a switchboard panel moves along the line-up alone: its transformer stays where it stands)
    if (!b.feeds || isIndoor(y)) return;
    const it = d.items.find(i => i.id === b.feeds.item);
    if (!it) return;
    const r = y.rot * D2R, du = (c2 - c1) * W;
    if (s2 !== s1) {
      const dx = it.x - y.x, dy = it.y - y.y;
      const u = dx * Math.cos(r) + dy * Math.sin(r) + du, s = -(-dx * Math.sin(r) + dy * Math.cos(r));
      it.x = R2(y.x + u * Math.cos(r) - s * Math.sin(r)); it.y = R2(y.y + u * Math.sin(r) + s * Math.cos(r));
      it.rot = ((it.rot + 180) % 360 + 360) % 360;
    } else { it.x = R2(it.x + du * Math.cos(r)); it.y = R2(it.y + du * Math.sin(r)); }
  };
  if (y.scheme === 'bh' || isIndoor(y)) side = 1;
  place(bay, col, side);
  if (other) place(other, oc, other.side === side && os !== side ? os : other.side);
  return true;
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
  if (y.scheme !== 'bh') {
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
  const P = resolveParams(DEFS.tx, it.P || {}, y ? figs(y) : Object.assign({ kv: 132 }, classOf(132)));
  return { hv: hvCable(P), lv: lvCable(P) };
}
/* After a winding's connection changes between cable and open bushings (was: txCabled before the
   change), each bay that feeds it ends the way the winding now takes. To a cable: an HV bay's own
   landing gantry becomes its sealing ends (with none, the layout draws them past its arresters);
   an LV incomer's gantry comes out and its arresters become the sealing ends. To open
   bushings: an HV bay's sealing ends come out (its arresters take the strung connection); an LV
   incomer's sealing ends become its arresters, with a landing gantry past them for the span over
   the road. Links (a breaker-and-a-half circuit's span) are left as they are. */
export function retermTx(d, it, was) {
  const now = txCabled(d, it);
  for (const w of ['hv', 'lv']) {
    if (now[w] === was[w]) continue;
    for (const y of d.yards) for (const bay of y.bays) {
      if (!bay.feeds || bay.feeds.item !== it.id || bay.feeds.w !== w) continue;
      const c = figs(y), free = bay.eq.filter(e => !e.bus && !e.link);
      if (!free.length) continue;
      const cse = free.find(e => e.type === 'cse'), gan = free.find(e => e.type === 'gantry');
      if (now[w]) {
        if (cse) continue;
        if (w === 'lv') {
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
