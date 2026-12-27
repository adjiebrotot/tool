/* What the Lightning Protection Report says: the rolling sphere's own study (shield.js) told by switchyard, busbar
   and bay, and the stroke each switchyard's insulation stands, by the electrogeometric model of IEEE Std 998. */

import { study, zoneLevels } from '../shield.js';
import { rsRadius, hitLines } from '../rolling.js';
import { DEFS } from '../library.js';
import { round } from './facts.js';

/* ---- The electrogeometric model ----
   A stroke of I kA leaps its last Sd = 8 k I^0.65 metres (k 1 to a wire or the ground, 1.2 to a mast). On a
   conductor it splits both ways into the surge impedance Zs, so the insulation, LIWV kV, stands 2.2 LIWV / Zs. */
export const strike = (I, k = 1) => 8 * k * Math.pow(I, 0.65);
export const current = (R, k = 1) => Math.pow(R / (8 * k), 1 / 0.65);
export function corona(h, V) {                                   // Rc ln(2h / Rc) = V / 1500 kV/m
  let a = 1e-6, b = 2 * h / Math.E;                              // (the left side rises up to 2h/e)
  if (b * Math.log(2 * h / b) * 1500 < V) return b;
  for (let i = 0; i < 80; i++) { const m = (a + b) / 2; if (m * Math.log(2 * h / m) * 1500 < V) a = m; else b = m; }
  return (a + b) / 2;
}
export function impedance(h, r, V) { const Rc = Math.max(r, corona(h, V)); return 60 * Math.sqrt(Math.log(2 * h / Rc) * Math.log(2 * h / r)); }

/* How far a mast h m tall holds the sphere off things z m up: from its foot, 0 where it does not. */
export function mastReach(h, z, R) {
  if (z >= h || z >= R) return 0;
  const run = v => Math.sqrt(v * (2 * R - v));
  return (h < R ? run(h) : R) - run(z);
}

const len = l => l.reduce((a, p, i) => (i ? a + Math.hypot(p[0] - l[i - 1][0], p[1] - l[i - 1][1], p[2] - l[i - 1][2]) : 0), 0);
export const RADII = [10, 15, 20, 24, 30, 45, 60];

export function lightning(app) {
  const { S, d } = app, Rs = rsRadius(d), st = study(S, Rs), hits = hitLines(st), bus = new Map(), bay = new Map();
  for (const yi of S.yards) for (const b of yi.buses) bus.set(b.id, b.bus.name);
  for (const b of S.bays) bay.set(b.id, b.bay);
  const yards = S.yards.map(yi => {
    const y = yi.yard, runs = st.runs.filter(r => r.yard === y.id), pts = runs.flatMap(r => r.pts);
    if (!pts.length) return null;
    const top = Math.max(...pts.map(p => p[2])), n = pts.length, ex = runs.reduce((a, r) => a + r.ex.filter(Boolean).length, 0), mine = hits.filter(l => l.yard === y.id);
    const r = (yi.c.cond || 0.03) / 2, V = +y.LI, Zs = impedance(top, r, V), Is = 2.2 * V / Zs, S1 = strike(Is), S2 = strike(Is, 1.2);
    return { id: y.id, name: y.name, kv: +y.kv, Um: y.Um, LI: V, bays: new Set(runs.filter(r => bay.has(r.o)).map(r => r.o)).size, buses: new Set(runs.filter(r => bus.has(r.o)).map(r => r.o)).size, top: round(top, 1), n, ex, lines: mine.length, len: round(mine.reduce((a, l) => a + len(l), 0), 0),
             all: round(runs.reduce((a, q) => a + len(q.pts), 0), 0), share: mine.reduce((a, l) => a + len(l), 0) / runs.reduce((a, q) => a + len(q.pts), 0), line: S.bays.some(b => b.yardId === y.id && b.bay.kind === 'line'), cond: yi.c.cond || 0.03, Rc: Math.max(r, corona(top, V)), Zs, Is, S1, S2, fits: Rs <= S1 + 1e-9 ? 'all' : Rs <= S2 + 1e-9 ? 'mast' : 'no' };
  }).filter(Boolean).sort((a, b) => b.kv - a.kv);
  // Each busbar and bay (and conductor run by hand) with something reached: how much of it, and at what heights
  const own = new Map();
  for (const l of hits) { const q = own.get(l.o) || own.set(l.o, { o: l.o, yard: l.yard, lines: 0, len: 0, z0: Infinity, z1: 0 }).get(l.o); q.lines++; q.len += len(l); for (const p of l) { q.z0 = Math.min(q.z0, p[2]); q.z1 = Math.max(q.z1, p[2]); } }
  const total = o => st.runs.filter(r => r.o === o).reduce((a, r) => a + len(r.pts), 0), yname = id => (S.yards.find(y => y.id === id) || { yard: { name: '' } }).yard.name;
  const kind = o => (bus.has(o) ? 'bus' : bay.has(o) ? 'bay' : 'run');
  const parts = [...own.values()].map(q => ({ o: q.o, kind: kind(q.o), name: bus.get(q.o) || (bay.get(q.o) || {}).name || app.nameOf(q.o), yard: q.yard, yname: yname(q.yard) || 'Outside the switchyards', lines: q.lines, len: round(q.len, 1), of: round(total(q.o), 1), z0: round(q.z0, 1), z1: round(q.z1, 1) }));
  const reach = new Map(yards.map(y => [y.id, st.runs.filter(r => r.yard === y.id).reduce((a, r) => a + len(r.pts), 0)]));
  // (conductors run by hand outside every switchyard: with no insulation level to judge them by)
  const out = st.runs.filter(r => !reach.has(r.yard)), outHits = hits.filter(l => !reach.has(l.yard)), other = out.length ? { all: round(out.reduce((a, r) => a + len(r.pts), 0), 0), len: round(outHits.reduce((a, l) => a + len(l), 0), 0), lines: outHits.length } : null;
  // How much of a switchyard a sphere of the striking distance its own insulation stands would reach
  const by = (L, y) => L.filter(l => l.yard === y.id).reduce((a, l) => a + len(l), 0) / reach.get(y.id);
  for (const y of yards) y.own = by(hitLines(study(S, y.S1)), y);
  const ord = id => yards.findIndex(y => y.id === id);
  parts.sort((a, b) => (ord(a.yard) + 99) % 99 - (ord(b.yard) + 99) % 99 || (b.kind === 'bus') - (a.kind === 'bus') || b.len - a.len);
  return { Rs, I1: current(Rs), I2: current(Rs, 1.2), n: st.n, ex: st.exposed.length, lines: hits.length, len: yards.reduce((a, y) => a + y.len, other ? other.len : 0), all: yards.reduce((a, y) => a + y.all, other ? other.all : 0), yards, other, parts,
           indoor: S.yards.filter(y => y.indoor).map(y => y.yard.name), shields: shieldsOf(S, st), levels: zoneLevels(S, st), step: st.step,
           reach: yards.map(y => ({ name: y.name, z: Math.ceil(y.top * 10 - 1e-6) / 10 })),
           sweep: [...new Set(RADII.concat(Rs))].sort((a, b) => a - b).map(R => { const L = hitLines(study(S, R)); return { R, I: current(R), by: yards.map(y => by(L, y)) }; }),
           worst: yards.map(y => { const b = parts.filter(p => p.yard === y.id && p.kind === 'bay' && S.bays.find(q => q.id === p.o) && !S.bays.find(q => q.id === p.o).F.inline).sort((a, e) => e.len - a.len)[0]; return b ? b.o : null; }) };
}

/* What holds the sphere up: the masts and earthwires put there for it, then the steel that does so as well.
   Each { key, name, n, h }, n how many there are (for structures shared along a busbar or a bay, how many busbars or bays). */
const SHIELD = { mast: 'Lightning masts', wire: 'Earthwires', gantry: 'Line gantries', portal: 'Bay structures', bus: 'Busbar structures', tower: 'Transmission towers', light: 'Lighting poles', eq: 'Equipment supports', fence: 'Fence wires', other: 'Other steelwork' };
function shieldsOf(S, st) {
  const by = new Map(), bus = new Set(S.yards.flatMap(y => y.buses.map(b => b.id))), bay = new Set(S.bays.map(b => b.id));
  for (const sg of st.segs) {
    if (Math.max(sg[0][2], sg[1][2]) < 1) continue;   // (small steel at the ground holds nothing up)
    const it = S.items[sg.o], el = S.els[sg.o], t = it ? it.item.type : el ? el.el.type : '';
    const k = t === 'fence' || t === 'gate' ? 'fence' : ['mast', 'light', 'gantry', 'tower'].includes(t) ? t : sg.wire ? 'wire' : bus.has(sg.o) ? 'bus' : bay.has(sg.o) ? 'portal' : el ? 'eq' : 'other';
    const q = by.get(k) || by.set(k, { ids: new Set(), h: 0 }).get(k);
    q.ids.add(k === 'wire' ? sg.wire : sg.o); q.h = Math.max(q.h, sg[0][2], sg[1][2]);
  }
  return Object.keys(SHIELD).filter(k => by.has(k)).map(k => { const q = by.get(k); return { key: k, name: SHIELD[k], n: q.ids.size, h: round(q.h, 1) }; });
}
