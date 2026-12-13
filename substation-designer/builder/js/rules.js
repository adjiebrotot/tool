/* Connection and containment rules: what may be connected to what, and what may be put into what.
   One table for the whole builder, read by the checks (checks.js), by every edit before it is
   kept (app.js refuses a change that breaks a hard rule it did not already break) and by the
   palette and drop preview. The rules are the ones a primary design engineer works to on an
   air-insulated (AIS) concept layout:

     into a bay       each piece of bay equipment has the bay kinds it belongs in (a line trap only
                      on an overhead line, a sealing end only where a cable leaves), and how many
                      of it one circuit takes
     along a bay      bus disconnectors at the busbar end, then the breaker and its current
                      transformers, then the line disconnector, then the line side equipment
                      (voltage transformers, arresters, line trap), and the line gantry or the
                      sealing end last of all: nothing in series past the end of the circuit
     isolation        a breaker has a disconnector between it and every busbar, and (line and
                      cable bays) one on its line side, so it can be made dead for maintenance
     to a busbar      only disconnectors, and shunt equipment made for it (a busbar VT, arrester,
                      earthing switch or post insulator), connect straight to a busbar
     high-level spans run from equipment in the same bay to a disconnector, a gantry or a sealing
                      end
     feeds            a transformer bay feeds the winding of its own voltage, one bay per winding
     on the site      plant does not stand on other plant, on a bay's equipment area or under its
                      live parts; a road does not run through a bay; trenches may pass under roads
                      (with a crossing) and into buildings and kiosks; fire walls stand against
                      the plant they protect

   Each finding is { level: 'block' | 'warn', rule, ids[], o, title, text }. A block is a rule no
   design should break (an edit that newly breaks one is refused); a warn is unusual practice that
   a designer may still choose.                                                                 */

import { DEFS } from './library.js';

const LIVE = ['line', 'cable', 'tx', 'coupler'];

/* Bay equipment. bays: the bay kinds it belongs in; soft: kinds where it is unusual but possible;
   max: how many one circuit takes (a breaker and a half diameter has three circuits' worth); bus:
   may connect straight to a busbar; zone: where along the bay it goes ('bus' by the busbars,
   'mid' the breaker and its CTs, 'out' on the line side of the breaker, 'end' the last thing,
   'any' anywhere); link: may be the far end of a high-level span. */
export const EQ_RULES = {
  cb: { bays: LIVE, max: 1, bus: false, zone: 'mid', why: 'a circuit breaker' },
  cbdt: { bays: LIVE, max: 1, bus: false, zone: 'mid', why: 'a dead tank breaker' },
  ds: { bays: LIVE, max: 4, bus: true, zone: 'any', link: true, why: 'a disconnector' },
  es: { bays: LIVE, max: 2, bus: true, zone: 'any', why: 'an earthing switch' },
  ct: { bays: LIVE, max: 2, bus: false, zone: 'mid', why: 'a current transformer' },
  vt: { bays: ['line', 'cable', 'tx', 'coupler'], max: 1, bus: true, zone: 'out', why: 'a voltage transformer' },
  cvt: { bays: ['line', 'coupler'], soft: ['cable', 'tx'], max: 1, bus: true, zone: 'out', why: 'a capacitor voltage transformer' },
  sa: { bays: ['line', 'cable', 'tx'], soft: ['coupler'], max: 1, bus: true, zone: 'out', why: 'a surge arrester' },
  lt: { bays: ['line'], max: 1, bus: false, zone: 'out', why: 'a line trap' },
  pi: { bays: LIVE, max: 6, bus: true, zone: 'any', why: 'a post insulator' },
  cse: { bays: ['cable', 'tx'], soft: ['line'], max: 1, bus: false, zone: 'end', link: true, why: 'a cable sealing end' },
  gantry: { bays: ['line', 'tx'], soft: ['cable'], max: 1, bus: false, zone: 'end', link: true, why: 'a line entry gantry' },
};

const KIND_WORD = { line: 'an overhead line bay', cable: 'a cable bay', tx: 'a transformer bay', coupler: 'a bus coupler', spare: 'a future bay' };
const WHERE_GOES = {
  lt: 'A line trap carries the carrier signal of an overhead line, so it only goes in a line bay.',
  cse: 'A sealing end is where a cable leaves the yard, so it goes in a cable bay (or a transformer bay fed by cable).',
  gantry: 'A line entry gantry takes an overhead line or a strung connection to a transformer, so it goes in a line or transformer bay.',
  cvt: 'A capacitor voltage transformer measures an overhead line (and couples its carrier signal), so it goes in a line bay or on a busbar.',
  sa: 'Surge arresters protect the line, cable or transformer at the end of a bay; a bus coupler has no such end.',
  vt: 'A voltage transformer needs a circuit to measure.',
};

/* Site items. solid: takes ground others cannot share; cross: what it may overlap; inBay: may
   stand on a bay's equipment area; near: must stand within this many metres of one of these. */
export const ITEM_RULES = {
  tx: { solid: true, cross: ['fw', 'trench'], why: 'a transformer' },
  reactor: { solid: true, cross: ['fw', 'trench'], why: 'a shunt reactor' },
  capbank: { solid: true, cross: ['trench'], why: 'a capacitor bank' },
  ner: { solid: true, cross: ['trench'], why: 'an earthing resistor' },
  aux: { solid: true, cross: ['trench'], why: 'an auxiliary transformer' },
  bld: { solid: true, cross: ['trench'], why: 'a building' },
  kiosk: { solid: true, cross: ['trench'], inBay: true, why: 'a marshalling kiosk' },
  fw: { solid: true, cross: ['tx', 'reactor', 'trench'], near: { types: ['tx', 'reactor'], m: 3 }, why: 'a fire wall' },
  mast: { solid: true, cross: ['trench'], inBay: true, why: 'a lightning mast' },
  dg: { solid: true, cross: ['trench', 'duct'], why: 'a standby generator' },
  trench: { solid: false, cross: ['road', 'bld', 'kiosk', 'trench', 'duct', 'tx', 'reactor', 'capbank', 'ner', 'aux', 'fw', 'mast', 'dg'], inBay: true, why: 'a cable trench' },
  duct: { solid: false, cross: ['road', 'bld', 'kiosk', 'trench', 'duct', 'tx', 'reactor', 'capbank', 'ner', 'aux', 'fw', 'mast', 'dg'], inBay: true, why: 'a cable duct' },
  road: { solid: false, cross: ['road', 'trench', 'duct'], why: 'a road' },
};

/* ---- Quick questions the palette and a drop ask ---------------------------------------------- */
// Can this piece of equipment go into this bay at all? null when it can, else { level, text }.
export function eqFits(y, bay, type) {
  const r = EQ_RULES[type];
  if (!r || !bay) return null;
  if (bay.kind === 'spare') return { level: 'block', text: 'A future bay keeps space only. Change it to a line, cable, transformer or coupler bay first.' };
  if (bay.inline && !['cb', 'cbdt', 'ds', 'es', 'ct', 'pi'].includes(type)) return { level: 'block', text: 'A bus section holds a breaker, its disconnectors and CTs only.' };
  if (bay.kind && !r.bays.includes(bay.kind) && !(r.soft || []).includes(bay.kind)) return { level: 'block', text: cap(r.why) + ' does not go in ' + (KIND_WORD[bay.kind] || 'this bay') + '. ' + (WHERE_GOES[type] || '') };
  const n = bay.eq.filter(e => e.type === type || (isCb(type) && isCb(e.type))).length;
  const max = r.max * (y && y.scheme === 'bh' ? 3 : 1);
  if (n >= max) return { level: 'block', text: bayName(bay) + ' already has ' + (max === 1 ? r.why : max + ' of ' + plural(type)) + '; one circuit takes ' + (r.max === 1 ? 'one' : 'at most ' + r.max) + '.' };
  return null;
}

// Can this element connect straight to a busbar?
export function busTieOk(type) { return !!(EQ_RULES[type] && EQ_RULES[type].bus); }

/* ---- Every rule over a whole design ---------------------------------------------------------- */
// S is the layout of d (layout.js). Gives the findings, block first.
export function ruleIssues(d, S) {
  const out = [];
  const add = (level, rule, ids, title, text) => out.push({ level, rule, ids: ids.filter(Boolean), o: ids[0] || null, title, text });
  for (const y of d.yards) {
    const bh = y.scheme === 'bh';
    for (const bay of y.bays) bayRules(d, y, bay, bh, add);
    // One bay per transformer winding
    const fed = {};
    for (const bay of y.bays) if (bay.feeds && bay.feeds.item) {
      const k = bay.feeds.item + ':' + bay.feeds.w;
      if (fed[k]) add('block', 'feed-twice', [bay.id, fed[k].id], bay.name + ' and ' + fed[k].name + ' feed the same winding', 'Two bays cannot both feed one winding of a transformer. Give each its own transformer.');
      else fed[k] = bay;
    }
  }
  // Two yards feeding the same winding
  const allFed = {};
  for (const y of d.yards) for (const bay of y.bays) if (bay.feeds && bay.feeds.item) {
    const k = bay.feeds.item + ':' + bay.feeds.w;
    if (allFed[k] && allFed[k].y !== y) add('block', 'feed-twice', [bay.id, allFed[k].bay.id], bay.name + ' and ' + allFed[k].bay.name + ' feed the same winding', 'Two bays cannot both feed one winding of a transformer.');
    allFed[k] = { y, bay };
  }
  if (S) siteRules(d, S, add);
  const order = { block: 0, warn: 1 };
  return out.sort((a, b) => order[a.level] - order[b.level]);
}

function bayRules(d, y, bay, bh, add) {
  const eq = bay.eq.slice().sort((a, b) => a.x - b.x);
  const nm = e => (e.desig || (DEFS[e.type] && DEFS[e.type].desig) || e.type);
  if (bay.kind === 'spare' && eq.length) add('warn', 'spare-holds', [bay.id], bay.name + ' is a future bay with equipment in it', 'Change its kind to the circuit it now is, so the rules for that circuit apply.');
  // Into the bay, and how many
  const counts = {};
  for (const e of eq) {
    const r = EQ_RULES[e.type];
    if (!r) continue;
    if (bay.kind && bay.kind !== 'spare' && !r.bays.includes(bay.kind)) {
      if ((r.soft || []).includes(bay.kind)) add('warn', 'unusual-bay', [e.id, bay.id], nm(e) + ' in ' + bay.name + ' is unusual', cap(r.why) + ' is not normally found in ' + KIND_WORD[bay.kind] + '. ' + (WHERE_GOES[e.type] || ''));
      else add('block', 'wrong-bay', [e.id, bay.id], nm(e) + ' does not belong in ' + bay.name, cap(r.why) + ' does not go in ' + KIND_WORD[bay.kind] + '. ' + (WHERE_GOES[e.type] || ''));
    }
    const key = isCb(e.type) ? 'cb' : e.type;
    counts[key] = (counts[key] || 0) + 1;
  }
  for (const k of Object.keys(counts)) {
    const r = EQ_RULES[k], max = r.max * (bh ? 3 : 1);
    if (counts[k] > max) add('block', 'too-many', [bay.id], bay.name + ' has ' + counts[k] + ' of ' + plural(k), 'One circuit takes ' + (r.max === 1 ? 'one' : 'at most ' + r.max) + (bh ? ' (three in a breaker and a half diameter)' : '') + '. Split them into bays of their own.');
  }
  // To a busbar
  for (const e of eq) if (e.bus && EQ_RULES[e.type] && !EQ_RULES[e.type].bus) add('block', 'bus-tie', [e.id, bay.id], nm(e) + ' connects straight to a busbar', cap(EQ_RULES[e.type].why) + ' never connects straight to a busbar: put a disconnector between them, so it can be isolated.');
  for (const e of eq) if (e.bus && !y.buses.some(b => b.id === e.bus)) add('warn', 'bus-gone', [e.id, bay.id], nm(e) + ' is tied to a busbar that is gone', 'Pick its busbar again in its properties.');
  // High-level spans
  for (const e of eq) if (e.link && e.link.from) {
    const src = eq.find(q => q.id === e.link.from);
    if (!src) add('block', 'link-lost', [e.id, bay.id], nm(e) + ': its span comes from equipment outside the bay', 'A high-level span runs between equipment of the same bay. Pick where it comes from again.');
    else if (EQ_RULES[e.type] && !EQ_RULES[e.type].link) add('block', 'link-type', [e.id, bay.id], nm(e) + ' cannot take a high-level span', 'A span from ' + nm(src) + ' lands on a disconnector, a gantry or a sealing end.');
  }
  if (bh || bay.inline || bay.kind === 'spare' || !eq.length) return;
  // Along the bay: the main run is what is in series and not reached by a span
  const main = eq.filter(e => !e.link && !e.bus && EQ_RULES[e.type]);
  const cb = main.find(e => isCb(e.type));
  const ends = main.filter(e => EQ_RULES[e.type].zone === 'end');
  const lastEnd = ends.length ? ends[ends.length - 1] : null;
  if (lastEnd) {
    const past = main.filter(e => e.x > lastEnd.x + 0.01 && DEFS[e.type] && DEFS[e.type].role === 'series');
    if (past.length) add('block', 'past-end', [past[0].id, bay.id], nm(past[0]) + ' is past the end of ' + bay.name, nm(lastEnd) + ' is where the circuit leaves the yard; nothing in series goes beyond it.');
  }
  if (cb && bay.kind !== 'coupler') {
    const out = main.filter(e => EQ_RULES[e.type].zone === 'out' && e.x < cb.x - 0.01);
    if (out.length) add('warn', 'line-side', [out[0].id, bay.id], nm(out[0]) + ' is on the busbar side of the breaker', cap(EQ_RULES[out[0].type].why) + ' belongs on the line side of ' + nm(cb) + ', where it sees the circuit when the breaker is open.');
    const busSide = eq.some(e => e.type === 'ds' && (e.bus || e.x < cb.x - 0.01));
    if (!busSide && y.buses.length) add('warn', 'isolate-bus', [cb.id, bay.id], nm(cb) + ' cannot be isolated from the busbar', 'Put a disconnector between the busbar and the breaker, so the breaker can be made dead for maintenance.');
    if ((bay.kind === 'line' || bay.kind === 'cable') && !eq.some(e => e.type === 'ds' && !e.bus && e.x > cb.x + 0.01)) add('warn', 'isolate-line', [cb.id, bay.id], nm(cb) + ' cannot be isolated from the ' + bay.kind, 'Add a line disconnector (with its earthing switch) past the breaker, so the breaker can be worked on with the ' + bay.kind + ' live.');
  }
  if (bay.kind === 'line' && !eq.some(e => e.type === 'gantry')) add('warn', 'no-end', [bay.id], bay.name + ' has no line entry gantry', 'An overhead line bay ends at a gantry that takes the line in.');
  if (bay.kind === 'cable' && !eq.some(e => e.type === 'cse')) add('warn', 'no-end', [bay.id], bay.name + ' has no cable sealing end', 'A cable bay ends at the sealing ends where the cable leaves the yard.');
  if (bay.kind === 'tx' && !bay.feeds) add('warn', 'no-feed', [bay.id], bay.name + ' feeds no transformer', 'Pick the transformer and winding it feeds in its properties.');
  if (bay.kind === 'coupler' && y.buses.length >= 2 && new Set(eq.filter(e => e.bus).map(e => e.bus)).size < 2) add('warn', 'coupler-one-bus', [bay.id], bay.name + ' ties to one busbar only', 'A bus coupler joins two busbars; tie its other disconnector to the second one.');
  // The winding fed has to be this yard's voltage
  if (bay.feeds && bay.feeds.item) {
    const it = d.items.find(i => i.id === bay.feeds.item);
    if (it && !['tx', 'reactor', 'capbank', 'aux'].includes(it.type)) add('block', 'feed-type', [bay.id, it.id], bay.name + ' feeds ' + (it.desig || it.type), 'A bay feeds a transformer, a reactor or a capacitor bank, not ' + ((ITEM_RULES[it.type] || {}).why || 'that') + '.');
    else if (it && it.P) {
      const kv = bay.feeds.w === 'lv' ? it.P.lv : it.P.hv;
      if (isFinite(+kv) && +kv > 0 && Math.abs(+kv - y.kv) / y.kv > 0.15) add('block', 'feed-kv', [bay.id, it.id], bay.name + ' (' + y.kv + ' kV) feeds a ' + kv + ' kV winding', 'A bay connects to the winding of its own voltage. Change the transformer\'s ' + (bay.feeds.w === 'lv' ? 'LV' : 'HV') + ' rating or feed it from the ' + kv + ' kV yard.');
    }
  }
}

function siteRules(d, S, add) {
  const items = Object.values(S.items || {});
  const foot = R => R.foot || itemFoot(R);
  const nm = R => R.item.desig || R.defn.desig;
  for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) {
    const A = items[i], B = items[j], ra = ITEM_RULES[A.item.type], rb = ITEM_RULES[B.item.type];
    if (!ra || !rb) continue;
    if (ra.cross.includes(B.item.type) || rb.cross.includes(A.item.type)) continue;
    if (overlapArea(foot(A), foot(B)) > 0.05) {
      const road = A.item.type === 'road' ? A : B.item.type === 'road' ? B : null;
      if (road) { const o = road === A ? B : A; add('block', 'road-over', [o.item.id, road.item.id], nm(road) + ' runs into ' + nm(o), 'A road keeps clear of plant and buildings. Move ' + (ITEM_RULES[o.item.type] || {}).why + ' off the road or the road round it.'); }
      else add('block', 'stands-on', [B.item.id, A.item.id], nm(B) + ' stands on ' + nm(A), cap(rb.why) + ' and ' + ra.why + ' cannot share the same ground. Move one of them.');
    }
  }
  for (const R of items) {
    const r = ITEM_RULES[R.item.type];
    if (!r || r.inBay) continue;
    for (const b of S.bays || []) {
      if (!b.placed || !b.placed.length || !b.strip) continue;
      if (overlapArea(foot(R), b.strip) > 0.25) {
        add('block', 'in-bay', [R.item.id, b.id], nm(R) + ' is inside ' + b.bay.name, R.item.type === 'road'
          ? 'A road runs beside the bays, not through their equipment: vehicles under live parts need the clearance T, and the plinths are in the way.'
          : cap(r.why) + ' cannot stand on a bay\'s equipment area. Move it clear of the bay.');
        break;
      }
    }
  }
  // A trench or duct runs beside the plinths, never under them
  const plinths = [];
  for (const p of S.prims || []) {
    if (p.L !== 'eq' || p.k !== 'box' || p.m !== 'conc' || p.c[2] - p.s[2] / 2 > 0.4) continue;
    const c = Math.abs(Math.cos(p.yaw || 0)), s = Math.abs(Math.sin(p.yaw || 0)), ex = (p.s[0] * c + p.s[1] * s) / 2, ey = (p.s[0] * s + p.s[1] * c) / 2;
    plinths.push({ o: p.o, r: [[p.c[0] - ex, p.c[1] - ey], [p.c[0] + ex, p.c[1] - ey], [p.c[0] + ex, p.c[1] + ey], [p.c[0] - ex, p.c[1] + ey]] });
  }
  for (const R of items) {
    if (R.item.type !== 'trench' && R.item.type !== 'duct') continue;
    const q = plinths.find(P => overlapArea(foot(R), P.r) > 0.05);
    if (q) {
      const el = S.els && S.els[q.o], what = el ? (el.el.desig || el.defn.desig || el.el.type) : 'a plinth';
      add('warn', 'under-plinth', [R.item.id, q.o], nm(R) + ' runs under ' + what, 'A cable route keeps clear of foundations: run it beside the plinths, where the cables can be pulled in and the foundation is not undermined.');
    }
  }
  // Fire walls stand against what they protect
  for (const R of items) {
    const r = ITEM_RULES[R.item.type];
    if (!r || !r.near) continue;
    const ok = items.some(Q => r.near.types.includes(Q.item.type) && gapBetween(foot(R), foot(Q)) <= r.near.m);
    if (!ok) add('warn', 'alone', [R.item.id], nm(R) + ' protects nothing', cap(r.why) + ' stands within ' + r.near.m + ' m of the transformer or reactor it separates.');
  }
}

/* ---- What a change newly breaks --------------------------------------------------------------- */
// The block findings in `after` that were not in `before`: the reason to refuse an edit.
export function newBlocks(before, after) {
  const key = f => f.rule + ':' + f.ids.slice().sort().join(',');
  const had = new Set((before || []).filter(f => f.level === 'block').map(key));
  return (after || []).filter(f => f.level === 'block' && !had.has(key(f)));
}

/* ---- Helpers ------------------------------------------------------------------------------------ */
const isCb = t => t === 'cb' || t === 'cbdt';
const cap = s => s ? s[0].toUpperCase() + s.slice(1) : s;
const bayName = b => b.name || 'This bay';
const PLURAL = { cb: 'circuit breakers', cbdt: 'circuit breakers', ds: 'disconnectors', es: 'earthing switches', ct: 'current transformer sets', vt: 'voltage transformer sets', cvt: 'CVT sets', sa: 'surge arrester sets', lt: 'line traps', pi: 'post insulator sets', cse: 'sealing end sets', gantry: 'gantries' };
const plural = t => PLURAL[t] || t;

// An item's plan outline from its primitives, when the layout gives none.
function itemFoot(R) {
  const P = R.P || {}, t = R.item.type;
  let hx, hy, cx = 0, cy = 0;
  if (R.out && R.out.foot) { hx = R.out.foot.x; hy = R.out.foot.y; }
  else if (['road', 'trench', 'bld', 'kiosk'].includes(t)) { hx = P.L / 2; hy = P.W / 2; }
  else if (t === 'fw') { hx = P.L / 2; hy = P.T / 2; }
  else {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const p of (R.out && R.out.prims) || []) {
      if (p.m === 'stone' || p.m === 'conc' && p.k === 'box' && p.s && p.s[2] < 0.05) continue;
      const pts = p.k === 'box' ? [[p.c[0] - p.s[0] / 2, p.c[1] - p.s[1] / 2], [p.c[0] + p.s[0] / 2, p.c[1] + p.s[1] / 2]] : p.p ? [[p.p[0] - (p.r || 0), p.p[1] - (p.r || 0)], [p.p[0] + (p.r || 0), p.p[1] + (p.r || 0)]] : p.c ? [[p.c[0] - (p.r || 0), p.c[1] - (p.r || 0)], [p.c[0] + (p.r || 0), p.c[1] + (p.r || 0)]] : [];
      for (const q of pts) { x0 = Math.min(x0, q[0]); y0 = Math.min(y0, q[1]); x1 = Math.max(x1, q[0]); y1 = Math.max(y1, q[1]); }
    }
    if (!isFinite(x0)) { x0 = y0 = -0.5; x1 = y1 = 0.5; }
    hx = (x1 - x0) / 2; hy = (y1 - y0) / 2; cx = (x0 + x1) / 2; cy = (y0 + y1) / 2;
  }
  return [[cx - hx, cy - hy], [cx + hx, cy - hy], [cx + hx, cy + hy], [cx - hx, cy + hy]].map(p => R.toWorld([p[0], p[1], 0]));
}

// Area two convex polygons share (Sutherland-Hodgman clip), in m².
export function overlapArea(A, B) {
  let poly = A.slice();
  const sgn = area(B) >= 0 ? 1 : -1;
  for (let i = 0; i < B.length && poly.length; i++) {
    const a = B[i], b = B[(i + 1) % B.length], inside = p => sgn * ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) >= 0;
    const next = [];
    for (let k = 0; k < poly.length; k++) {
      const p = poly[k], q = poly[(k + 1) % poly.length], ip = inside(p), iq = inside(q);
      if (ip) next.push(p);
      if (ip !== iq) {
        const dx = q[0] - p[0], dy = q[1] - p[1], ex = b[0] - a[0], ey = b[1] - a[1];
        const den = dx * ey - dy * ex;
        if (Math.abs(den) > 1e-12) { const t = ((a[0] - p[0]) * ey - (a[1] - p[1]) * ex) / den; next.push([p[0] + t * dx, p[1] + t * dy]); }
      }
    }
    poly = next;
  }
  return poly.length > 2 ? Math.abs(area(poly)) : 0;
}
function area(P) { let s = 0; for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length]; s += p[0] * q[1] - q[0] * p[1]; } return s / 2; }
function gapBetween(A, B) {
  if (overlapArea(A, B) > 0) return 0;
  let m = Infinity;
  for (const p of A) for (let i = 0; i < B.length; i++) m = Math.min(m, ptSeg(p, B[i], B[(i + 1) % B.length]));
  for (const p of B) for (let i = 0; i < A.length; i++) m = Math.min(m, ptSeg(p, A[i], A[(i + 1) % A.length]));
  return m;
}
function ptSeg(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy;
  const t = L ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L)) : 0;
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
}
