/* What the reports say about a design, worked out once and in plain figures: its land, switchyards,
   circuits and plant, and the things a reader can point at on a picture of it. Loaded on the click of
   a report (reports.js); report-*.js write from it. */

import { SCHEMES, isDiam, feedsOf } from '../model.js';
import { DEFS } from '../library.js';
import { isTx, windsOf, isOily, oilIn, ratio, ratings } from '../windings.js';
import { roleOf, GEAR } from '../indoor.js';
import { isAuto } from '../parts/power.js';
import { exitDirs } from '../lines.js';
import { area, perimeter, landOf, compass, centroid, pip } from '../plot.js';
import { gatesOf } from '../perimeter.js';
import { topZ } from '../layout.js';
import { basesOf } from '../classes.js';
import { statusMap, STATUS } from '../status.js';

export const round = (v, n = 1) => Math.round(v * 10 ** n) / 10 ** n;

/* Each owner's box in the model { x0, y0, z0, x1, y1, z1 }, metres, and tip, its highest point. What lies outside
   the fence (the lines going on), the conductors at its terminals and what is only a symbol on a drawing are not
   part of it. A gantry or a tower is its steel, without the strings that hang from it. */
export function boxes(S) {
  const B = new Map();
  const add = (o, x, y, z0, z1) => { let b = B.get(o); if (!b) B.set(o, b = { x0: Infinity, y0: Infinity, z0: Infinity, x1: -Infinity, y1: -Infinity, z1: -Infinity, tip: null }); if (x < b.x0) b.x0 = x; if (x > b.x1) b.x1 = x; if (y < b.y0) b.y0 = y; if (y > b.y1) b.y1 = y; if (z0 < b.z0) b.z0 = z0; if (z1 > b.z1 + 1e-6) { b.z1 = z1; b.tip = [x, y, z1]; } };
  const frame = o => { const R = S.els[o] || S.items[o], t = R && (R.el || R.item).type; return t === 'gantry' || t === 'tower'; };
  for (const q of S.prims) {
    if (!q.o || q.planOnly || q.only3d || q.hid || q.L === 'tl' || q.k === 'bolts' || q.m === 'cond' || (frame(q.o) && q.k !== 'lat' && !/^(steel|galv|conc)$/.test(q.m))) continue;
    const z = topZ(q);
    if (q.k === 'box') { const c = Math.cos(q.yaw || 0), s = Math.sin(q.yaw || 0), a = q.s[0] / 2, b = q.s[1] / 2, w = Math.abs(a * c) + Math.abs(b * s), h = Math.abs(a * s) + Math.abs(b * c); add(q.o, q.c[0] - w, q.c[1] - h, q.c[2] - q.s[2] / 2, z); add(q.o, q.c[0] + w, q.c[1] + h, q.c[2] - q.s[2] / 2, z); }
    else if (q.k === 'slab') for (const p of q.pg) add(q.o, p[0], p[1], q.z0, z);
    else if (q.k === 'tube') { if (q.m !== 'cable') for (const p of q.pts) add(q.o, p[0], p[1], p[2], z); }
    else if (q.k === 'lat') { add(q.o, q.p[0], q.p[1], q.p[2], q.p[2]); add(q.o, q.q[0], q.q[1], q.q[2], q.q[2]); }
    else if (q.p && q.a) { add(q.o, q.p[0], q.p[1], q.p[2], Math.max(z, q.p[2])); add(q.o, q.p[0] + q.a[0] * (q.len || 0), q.p[1] + q.a[1] * (q.len || 0), q.p[2] + q.a[2] * (q.len || 0), Math.max(z, q.p[2] + q.a[2] * (q.len || 0))); }
    else if (q.c) add(q.o, q.c[0], q.c[1], q.c[2] - (q.R || 0) - (q.r || 0), z);
  }
  return B;
}

/* The switchyards: what each is, the circuits it has (their names) and how many breakers switch them. */
function yardsOf(S, d) {
  const outs = exitDirs(S);
  return S.yards.map(yi => {
    const y = yi.yard, bays = S.bays.filter(b => b.yardId === y.id), mine = new Set(bays.map(b => b.id));
    const els = Object.values(S.els).filter(R => R.yard && R.yard.id === y.id), many = (...t) => els.filter(R => t.includes(R.el.type)).length;
    const exits = outs.filter(e => mine.has(e.bay.id)), itemOf = f => S.items[f.item];
    const plant = [], tx = [];
    for (const b of bays) for (const f of feedsOf(b.bay)) { const R = itemOf(f); if (!R) continue; const at = isTx(R.item.type) ? tx : plant; if (!at.includes(R.item.id)) at.push(R.item.id); }
    const named = l => [...new Set(l)], cable = [], line = [];
    for (const e of exits) (e.el.type === 'cse' ? cable : line).push(e.bay.name);
    // (a switchboard's circuits leave from its panels, by cable or in a gas duct)
    if (yi.indoor) for (const b of bays) if (roleOf(b.bay) === 'fdr' && !feedsOf(b.bay).length) (b.duct ? line : cable).push(b.bay.name);
    const spare = bays.filter(b => b.bay.kind === 'spare').length, tie = bays.filter(b => b.bay.kind === 'coupler' || b.bay.inline).length;
    const buses = yi.buses.map(b => b.bus.name), c = yi.c;
    return { id: y.id, name: y.name, kv: +y.kv, Um: y.Um, LI: +y.LI || 0, SI: +y.SI || 0, scheme: SCHEMES[y.scheme] || '', key: y.scheme, own: y.scheme === 'own', diam: isDiam(y), indoor: !!yi.indoor, gear: yi.indoor ? (GEAR[y.indoor] || {}).label || '' : '',
             line, cable, tx, plant, spare, tie, bays: bays.length - spare, breakers: many('cb', 'cbdt', 'hyb'), buses, strung: y.busType === 'strung', busZ: c.busZ, Ir: c.Ir, Ik: c.Ik, N: yi.sf && yi.sf.N, E: yi.sf && yi.sf.E, H: yi.sf && yi.sf.H, typed: (yi.sf && yi.sf.typed) || [], basis: yi.sf && yi.sf.by === 'AS 2067' ? 'au' : 'iec', kinds: named(els.map(R => R.el.type)) };
  }).sort((a, b) => b.kv - a.kv);
}

/* Everything a picture can carry a number for, the large things first: { key, name, ids, h (the tallest, m),
   at: [[x, y, z]] (what to point at on each), mid: [[x, y]] (its middle on the plan), ids (its owners in the model),
   one (nothing on a drawing to number each of) }. */
const KINDS = [
  ['tx', 'Power transformer', t => isTx(t)], ['pst', 'Phase-shifting transformer'], ['reactor', 'Shunt reactor'], ['capbank', 'Capacitor bank'], ['hfilter', 'Harmonic filter'], ['statcom', 'STATCOM'], ['syncon', 'Synchronous condenser'],
  ['gantry', 'Line gantry'], ['tower', 'Transmission tower'], ['bld', 'Control building'], ['mast', 'Lightning mast'], ['fw', 'Fire wall'], ['nwall', 'Noise wall'], ['zig', 'Earthing transformer'], ['ner', 'Neutral earthing resistor'], ['aux', 'Auxiliary transformer'], ['dg', 'Standby generator'],
  ['light', 'Lighting pole'], ['gate', 'Main gate'], ['road', 'Internal road'], ['fence', 'Security fence'],
];
export function featuresOf(S, d, B = boxes(S)) {
  const out = [], put = (key, name, list, more) => {
    const l = list.filter(q => q && isFinite(q[2])), at = l.map(q => q.slice(0, 3).map(v => round(v, 2)));
    if (at.length) out.push({ key, name, n: at.length, h: round(Math.max(...at.map(p => p[2])), 1), at, mid: l.map(q => (q[3] || q).slice(0, 2)), ...more });
  };
  const top = id => { const b = B.get(id); return b && [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, b.z1]; };
  // (a frame, a mast or a pole is pointed at where it is highest, not at the middle of its box)
  const tip = id => { const b = B.get(id); return b && b.tip && [...b.tip, top(id)]; };
  for (const yi of S.yards) {
    const y = yi.yard;
    if (yi.indoor) { const b = B.get(y.id); if (b) put('yard:' + y.id, y.name, [top(y.id)], { yard: y.id, indoor: true, kv: +y.kv, ids: [y.id] }); continue; }
    // (a switchyard's number stands over the middle of its busbars, or of its bays where it has none)
    const ph = yi.buses.flatMap(b => b.phases.flat()), pts = ph.length ? ph : S.bays.filter(b => b.yardId === y.id).map(b => b.F.toWorld([(b.x0 + b.x1) / 2 || 0, 0, 5]));
    if (!pts.length) continue;
    const m = i => pts.reduce((a, p) => a + p[i], 0) / pts.length, c = [m(0), m(1)];
    // (pointed at on the busbar nearest that middle)
    const on = yi.buses.filter(b => b.phases.length).map(b => { const l = b.phases[1] || b.phases[0], a = l[0], e = l[l.length - 1], p = [(a[0] + e[0]) / 2, (a[1] + e[1]) / 2]; return { p, z: high(l, p), D: Math.hypot(p[0] - c[0], p[1] - c[1]) }; }).sort((a, b) => a.D - b.D)[0];
    const ids = S.bays.filter(b => b.yardId === y.id).flatMap(b => [b.id, ...b.placed.map(R => R.el.id)]).concat(yi.buses.map(b => b.id));
    put('yard:' + y.id, y.name, [on ? [...on.p, on.z, c] : [...c, 5, c]], { yard: y.id, kv: +y.kv, ids, h: on ? round(yi.c.busZ, 1) : null, tall: round(Math.max(0, ...ids.map(i => (B.get(i) || { z1: 0 }).z1)), 1) });
  }
  const items = Object.values(S.items);
  for (const [key, name, is] of KINDS) {
    if (key === 'gantry') { const g = Object.values(S.els).filter(R => R.el.type === 'gantry').map(R => R.el.id); put(key, name, g.map(tip), { ids: g }); continue; }
    let L = items.filter(R => (is ? is(R.item.type) : R.item.type === key));
    if (key === 'gate') { const g = gatesOf(d).filter(q => !q.ped).map(q => q.id); L = L.filter(R => !g.length || g.includes(R.item.id)); }
    // (the tall poles light the yard; those along the fence are not worth a number)
    const all = L.length;
    if (key === 'light') { const hi = Math.max(0, ...L.map(R => +R.P.H || 0)); L = L.filter(R => (+R.P.H || 0) > hi - 0.5 && hi >= 6); }
    const one = ['fence', 'road', 'light', 'gate'].includes(key);
    let own = name;
    if (key === 'bld' && L.length) { const s = [...new Set(L.map(R => R.P.label).filter(Boolean))]; if (s.length === 1) own = s[0]; else if (L.length > 1) own = 'Building'; }
    put(key, own, key === 'road' ? roadsAt(S, L) : L.map(R => (['tower', 'mast', 'light'].includes(key) ? tip : top)(R.item.id)), { one, all, ids: L.map(R => R.item.id), control: key === 'bld' && L.every(R => R.P.use === 'control') });
  }
  return out;
}
// How high a sagging conductor is where it passes a point of the plan
const high = (l, p) => l.reduce((a, q) => (Math.hypot(q[0] - p[0], q[1] - p[1]) < Math.hypot(a[0] - p[0], a[1] - p[1]) ? q : a))[2];
// The straight pieces of a road, by their middles (a bend's middle lies off it)
const roadsAt = (S, L) => { const on = new Set(L.map(R => R.item.id)); return S.prims.filter(q => on.has(q.o) && q.k === 'slab' && /^(road|asph)$/.test(q.m)).map(q => ({ c: centroid(q.pg), q })).filter(v => v.c && pip(v.c, v.q.pg)).map(v => [v.c[0], v.c[1], v.q.z1 || 0.1]); };

/* The parts along one bay, in the order they stand: { key, name, x (along the bay), at (its top), h }. */
export const PART = { hyb: 'Hybrid switchgear module', cb: 'Circuit breaker', cbdt: 'Circuit breaker', ds: 'Disconnector', es: 'Earthing switch', ct: 'Current transformer', vt: 'Voltage transformer', cvt: 'Voltage transformer', sa: 'Surge arrester', lt: 'Line trap', cse: 'Cable sealing end', gab: 'Gas-to-air bushings', gantry: 'Line gantry', pi: 'Post insulator' };
export function bayParts(S, b, B) {
  const y = S.yards.find(v => v.id === b.yardId), out = [];
  for (const R of b.placed) {
    const key = R.el.type === 'cbdt' ? 'cb' : R.el.type === 'cvt' ? 'vt' : R.el.type, q = B.get(R.el.id);
    if (!PART[key] || !q) continue;
    out.push({ key, name: PART[key], id: R.el.id, x: +R.el.x || 0, at: [(q.x0 + q.x1) / 2, (q.y0 + q.y1) / 2, q.z1], h: round(q.z1, 1) });
  }
  // The busbars over the bay, where it crosses them
  const F = b.F, c = Math.cos(F.yaw), s = Math.sin(F.yaw);
  for (const bus of (y && y.buses) || []) {
    if (!bus.phases.length) continue;
    const xs = [];
    for (const ph of bus.phases) for (let i = 0; i + 1 < ph.length; i++) {
      const D = p => -(p[0] - F.origin[0]) * s + (p[1] - F.origin[1]) * c, X = p => (p[0] - F.origin[0]) * c + (p[1] - F.origin[1]) * s, a = D(ph[i]), e = D(ph[i + 1]);
      if (a * e > 0 || Math.abs(a - e) < 1e-6) continue;
      const t = a / (a - e); xs.push([X(ph[i]) + (X(ph[i + 1]) - X(ph[i])) * t, ph[i][2] + (ph[i + 1][2] - ph[i][2]) * t]);
    }
    if (xs.length) { const x = xs.reduce((a, q) => a + q[0], 0) / xs.length, z = Math.max(...xs.map(q => q[1])); out.push({ key: 'bus', name: 'Busbar', id: bus.id, x, at: [F.origin[0] + x * c, F.origin[1] + x * s, z], h: round(z, 1) }); }
  }
  return out.sort((a, e) => a.x - e.x);
}

/* The bay that shows the most: outdoors, at the highest voltage, a line's before another, near the end of its row
   (where nothing stands in front of it). null where every switchyard is indoors. */
export function showBay(S) {
  const kinds = b => new Set(b.placed.map(R => R.el.type)).size;
  const L = S.bays.filter(b => !b.indoor && b.placed.length > 2 && !b.F.inline);
  if (!L.length) return null;
  const kv = b => +(S.yards.find(y => y.id === b.yardId) || { yard: {} }).yard.kv || 0, top = Math.max(...L.map(kv)), on = L.filter(b => kv(b) === top);
  const cols = on.map(b => b.bay.col || 0), lo = Math.min(...cols), hi = Math.max(...cols), end = b => Math.min((b.bay.col || 0) - lo, hi - (b.bay.col || 0));
  return on.slice().sort((a, b) => (b.bay.kind === 'line') - (a.bay.kind === 'line') || kinds(b) - kinds(a) || end(a) - end(b))[0];
}

export function facts(app) {
  const { S, d } = app, B = boxes(S), st = S.site || {}, land = landOf(d.site), sm = statusMap(d);
  const items = Object.values(S.items), of = t => items.filter(R => R.item.type === t);
  const tx = items.filter(R => isTx(R.item.type)).map(R => {
    const P = R.P, m = R.out && R.out.mass;
    return { id: R.item.id, tag: R.item.desig || DEFS[R.item.type].name, type: R.item.type, mva: ratings(R.item.type, P), top: +P.mva || 0, ratio: ratio(R.item.type, P), winds: windsOf(R.item.type).map(w => +P[w]), vector: P.vector || '', cooling: P.cooling || '', auto: isAuto(P.vector), oltc: P.oltc === 'oltc', steps: +(/(\d+)\s*(?:positions|pos)/i.exec(P.taps || '') || [])[1] || 0, oil: oilIn(R), mass: m && m.total, ship: m && m.ship, bund: !!(R.out && R.out.bund), h: round((B.get(R.item.id) || { z1: 0 }).z1, 1), status: sm.get(R.item.id) || 'new' };
  });
  const oily = items.filter(R => isOily(R.item.type) && oilIn(R) > 0);
  const lights = of('light'), gates = gatesOf(d), fences = of('fence'), blds = of('bld');
  const yards = yardsOf(S, d), F = featuresOf(S, d, B);
  // The tallest thing on the site, the lines outside the fence apart
  // The highest point of the site: a thing that stands by itself before the switchyard it is in
  const high = F.map(q => ({ key: q.key, name: q.name, yard: !!q.yard, indoor: !!q.indoor, n: q.n, h: q.yard && !q.indoor ? q.tall : q.h })).sort((a, b) => b.h - a.h || a.yard - b.yard)[0] || null;
  const m = d.meta || {};
  return {
    meta: { title: m.title || 'Substation', project: m.project || '', client: m.client || '', site: m.site || '', designed: m.designed || '', checked: m.checked || '', drawn: m.drawn || '', approved: m.approved || '', date: m.date || '', status: m.status || '' },
    basis: basesOf(d),
    land: { area: area(land), W: st.W, D: st.D, poly: !!st.poly, fenced: fences.length > 0, inside: st.line === 'closed' && st.fence ? Math.abs(area(st.fence)) : 0, fenceL: (st.runs || []).reduce((a, r) => a + Math.hypot(r.b[0] - r.a[0], r.b[1] - r.a[1]), 0) || (st.fence ? perimeter(st.fence) : 0), fenceH: Math.max(0, ...fences.map(R => +R.P.H || +d.site.fenceH || 0)), north: +d.site.north || 0 },
    yards, tx, oil: oily.reduce((a, R) => a + oilIn(R), 0), oily: oily.length, oilyTx: oily.length > 0 && oily.every(R => isTx(R.item.type)), bunds: items.filter(R => R.out && R.out.bund).length,
    blds: blds.map(R => ({ tag: R.item.desig, name: R.P.label || 'Building', use: R.P.use, L: +R.P.L, W: +R.P.W, H: +R.P.H })),
    gates: { main: gates.filter(g => !g.ped).length, ped: gates.filter(g => g.ped).length, W: Math.max(0, ...of('gate').map(R => +R.P.W || 0)) },
    lights: lights.length, lightH: Math.max(0, ...lights.map(R => +R.P.H || 0)), cams: of('cctv').length, masts: of('mast').map(R => ({ id: R.item.id, tag: R.item.desig || 'Mast', x: R.item.x, y: R.item.y, h: round((B.get(R.item.id) || { z1: 0 }).z1, 1) })),
    drain: !!(st.drain && st.drain.ring), separator: !!(st.drain && st.drain.separator), features: F, tall: high, box: B,
    fire: of('fw').length > 0 || items.some(R => isTx(R.item.type) && R.P.fw && R.P.fw !== 'none'), marked: [...new Set([...sm.entries()].filter(([id, v]) => v !== 'new' && (S.els[id] || S.items[id])).map(([, v]) => STATUS[v].word))],
    has: t => of(t).length, compass: (x, y) => compass(x, y, +d.site.north || 0),
  };
}
