/* What a drawn Connection (parts/connection.js) meets, and what that makes it do. Its ends snap to
   terminals on the plan and stay there (no id is kept: an end is on a terminal when it lies on it,
   laid out afresh every time), so moving a piece of plant away leaves the connection's end loose,
   and the checks say so.

   Terminals, each a point in site coordinates with what it belongs to:
     eq     a bay's equipment terminal (its middle phase; a three-phase connection's centre line
            lands on the middle phase, its outer phases on the others)
     end    a bay's free end: a gantry's or sealing end's line side, else its last piece's outer side
     wind   a transformer's or plant's winding (hv, lv, tv), its middle bushing or cable box
     top    an earthed structure top: a lightning mast's tip, a gantry's earthwire peak            */

import { DEFS } from './library.js';
import { endsOf, paramsOf } from './net.js';
import { findAny, figs } from './model.js';
import { safety } from './classes.js';
import { isLive, overhead } from './parts/connection.js';

const PLANT = new Set(['tx', 'reactor', 'capbank', 'aux']);
const mid = a => Array.isArray(a) && Array.isArray(a[0]) ? a[Math.floor(a.length / 2)] : a;

export function terminals(S) {
  const out = [];
  if (!S) return out;
  for (const R of Object.values(S.els || {})) {
    const nm = (R.bay ? R.bay.name + ' ' : '') + (R.el.desig || DEFS[R.el.type].desig);
    const m = R.term[Math.floor(R.term.length / 2)] || R.term[0];
    if (m) for (const k of Object.keys(m)) out.push({ p: R.toWorld(m[k]), o: R.el.id, kind: 'eq', label: nm, kv: R.c.kv });
    if (R.ends && R.ends.length) out.push({ p: R.toWorld(R.ends[Math.floor(R.ends.length / 2)]), o: R.el.id, bay: R.bay.id, kind: 'end', label: R.bay.name + ' end', kv: R.c.kv });
    for (const t of R.tips || []) out.push({ p: R.toWorld(t), o: R.el.id, kind: 'top', label: nm + ' peak' });
  }
  // A bay's free end with no gantry or sealing end: past its last piece, on its centre line
  for (const B of S.bays || []) {
    if (!B.placed || !B.placed.length || B.bay.inline || B.indoor) continue;
    const last = B.placed[B.placed.length - 1];
    if (last.ends && last.ends.length) continue;
    const m = last.term[Math.floor(last.term.length / 2)] || last.term[0];
    const pts = m ? Object.values(m) : [];
    if (!pts.length) continue;
    const far = pts.reduce((a, q) => q[0] > a[0] ? q : a);
    out.push({ p: last.toWorld(far), o: B.id, bay: B.id, kind: 'end', label: B.bay.name + ' end', kv: B.c.kv });
  }
  for (const R of Object.values(S.items || {})) {
    const it = R.item;
    if (it.type === 'mast') { out.push({ p: [it.x, it.y, R.P.h], o: it.id, kind: 'top', label: (it.desig || 'Mast') + ' tip' }); continue; }
    if (!PLANT.has(it.type)) continue;
    for (const w of ['hv', 'lv', 'tv']) {
      const t = R.term && R.term[w];
      if (!t) continue;
      const kv = +R.P[w] || +R.P.hv || +R.P.kv || null;
      out.push({ p: mid(t), o: it.id, kind: 'wind', w, label: (it.desig || '') + ' ' + w.toUpperCase(), kv });
    }
  }
  return out;
}

// The terminal at a plan point, within r (metres): the nearest, preferring a bay end or a winding
export function termAt(T, p, r = 0.6) {
  let best = null;
  for (const t of T) {
    const dd = Math.hypot(t.p[0] - p[0], t.p[1] - p[1]);
    if (dd > r) continue;
    const pr = t.kind === 'end' || t.kind === 'wind' ? -0.2 : 0;
    if (!best || dd + pr < best.dd) best = Object.assign({ dd: dd + pr }, t);
  }
  return best;
}

// What each end of a connection is on, [start, end]
export function endsOn(S, it, T = terminals(S)) {
  return endsOf(it).map(p => termAt(T, p, 0.6));
}

/* A live connection drawn between a plant winding and a bay's free end connects them: the bay
   feeds that winding (bay.feeds), so the single line diagram, Arrange and the checks know it.
   Gives the words for it, or null. */
export function joinFeed(d, S, id) {
  const it = d.items.find(i => i.id === id);
  if (!it || !S) return null;
  const P = paramsOf(it);
  if (!isLive(P.kind)) return null;
  const [a, b] = endsOn(S, it);
  if (!a || !b) return null;
  const wind = a.kind === 'wind' ? a : b.kind === 'wind' ? b : null, end = a.kind === 'end' ? a : b.kind === 'end' ? b : null;
  if (!wind || !end) return null;
  const f = findAny(d, end.bay), plant = d.items.find(i => i.id === wind.o);
  if (!f || f.kind !== 'bay' || !plant || f.bay.feeds) return null;
  if (d.yards.some(y => y.bays.some(bb => bb.feeds && bb.feeds.item === plant.id && bb.feeds.w === wind.w))) return null;
  f.bay.feeds = { item: plant.id, w: wind.w };
  return 'Connected ' + f.bay.name + ' to ' + (plant.desig || 'the plant') + (plant.type === 'tx' ? '\u2019s ' + wind.w.toUpperCase() + ' side' : '');
}

/* The checks on drawn connections (rules.js): ids [connection], level warn.
     conn-loose  a live connection with an end on no terminal
     conn-kv     a live connection between terminals of two voltages
     conn-low    an overhead conductor whose lowest point is under the safety clearance H
     ew-loose    an earthwire with an end on no earthed structure top
     cable-open  a cable laid in a trench that runs outside every trench and duct           */
export function linkRules(d, S, add, cables) {
  const wires = d.items.filter(i => i.type === 'wire');
  if (!wires.length || !S) return;
  const T = terminals(S);
  for (const it of wires) {
    const R = S.items && S.items[it.id], nm = it.desig || 'Connection';
    if (!R) continue;
    const RP = R.P;
    const on = endsOn(S, it, T);
    if (isLive(RP.kind)) {
      const loose = on.map((t, i) => t ? null : i ? 'its far end' : 'its start').filter(Boolean);
      if (loose.length) add('warn', 'conn-loose', [it.id], nm + ' is not connected at ' + loose.join(' or '), 'A live connection lands on a terminal at both ends: equipment, a bay\u2019s end or a winding. Drag the loose end onto one, or delete it.');
      const kv = on.filter(t => t && t.kv).map(t => t.kv);
      if (kv.length === 2 && Math.abs(kv[0] - kv[1]) > 0.15 * Math.max(kv[0], kv[1])) add('warn', 'conn-kv', [it.id], nm + ' joins ' + kv[0] + ' kV to ' + kv[1] + ' kV', 'Two voltages meet only through a transformer. Land both ends on terminals of one voltage.');
      if (overhead(RP.kind)) {
        const y = (it.yard && d.yards.find(v => v.id === it.yard)) || d.yards[0];
        const H = y ? safety(y).H / 1000 : 0, low = RP.z - (RP.kind === 'tube' ? 0 : RP.sag);
        if (H && low < H - 0.005) add('warn', 'conn-low', [it.id], nm + ' sags to ' + (Math.round(low * 100) / 100) + ' m above ground', 'Live parts over a place people walk stay at least H, ' + (Math.round(H * 100) / 100) + ' m here, above the ground (IEC 61936-1). Raise its ends or tighten it.');
      }
    }
    if (RP.kind === 'ew' && on.some(t => !t || t.kind !== 'top')) add('warn', 'ew-loose', [it.id], nm + ' does not end on an earthed structure', 'An earthwire is strung between earthed tops (a mast\u2019s tip, a gantry\u2019s peak), so a stroke it takes goes to earth. Drag its ends onto them.');
    if ((RP.kind === 'cable' || RP.kind === 'ctrl') && RP.lay !== 'direct' && cables) {
      const c = cables.list.find(x => x.drawn && x.from.id === it.id);
      if (c && !c.ok) add('warn', 'cable-open', [it.id], nm + ' runs outside the trenches', 'It is laid in a trench, but no trench or duct runs along it. Draw it along one, draw a trench under it, or set it direct buried.');
    }
  }
}

/* An overhead connection drawn onto terminals takes their height (the higher of its two ends), so
   it is strung where it lands. Gives whether it changed. */
export function fitHeight(d, S, id) {
  const it = d.items.find(i => i.id === id);
  if (!it || !S) return false;
  const P = paramsOf(it);
  if (!overhead(P.kind) || (it.P && it.P.z != null)) return false;
  const on = endsOn(S, it).filter(Boolean);
  if (!on.length) return false;
  it.P = Object.assign({}, it.P, { z: Math.round(Math.max(...on.map(t => t.p[2])) * 100) / 100 });
  return true;
}
