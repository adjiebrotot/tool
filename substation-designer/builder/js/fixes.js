/* What puts a finding right in one step, offered beside it under Checks (ui/panels.js), and the
   earthing of a transformer's winding, which a drop on the diagram uses too.

   fixesOf(S, d, c)       the remedies for one finding: [{ label, title, run(d) }], run changing the
                          design (app.commit) and giving the id to select, or nothing
   addEarthing(d, tx, k)  a resistor ('ner') or an earthing transformer ('zig') on a transformer  */

import { DEFS, resolveParams } from './library.js';
import { findAny, figs, nextId, insulationAt } from './model.js';
import { itemFoot, neutralOf, neutralKvs, trenchNet, gapBetween } from './rules.js';
import { isTx, isOily, oilIn, brought, resistorsOf } from './windings.js';
import { classOf, safety } from './classes.js';
import { fencedOff, livePts, roundThem, standOff, minHeight } from './fencing.js';
import { placeBeside } from './arrange.js';
import { layout } from './layout.js';
import { bareBays, placeFor, trenchTo, trenchWith, mastsFor } from './cableway.js';
import { statusMap } from './status.js';
import { sdist } from './plot.js';
import { crossing, gateForRoad, mainGate, gateSpot, gateLike, fenceRound, PERIMETER, mirror } from './perimeter.js';
import { endsOf, setEnds } from './net.js';
import { meet } from './grips.js';
import { noiseWallFixes } from './noisewalls.js';

const R2 = v => Math.round(v * 100) / 100, D2R = Math.PI / 180;
const up = (v, s) => R2(Math.ceil(v / s - 1e-6) * s);
const num = s => String(Math.round(s * 100) / 100);

/* ---- Earthing a winding ---------------------------------------------------------------------- */
const freeDesig = (d, type) => { const b = DEFS[type].desig.replace(/\d+$/, ''); let n = 1; while (d.items.some(i => i.desig === b + n)) n++; return b + n; };
function put(d, type, P, by) {
  const it = { id: nextId(d, 'i'), type, x: by.x + 6, y: by.y, rot: 0, desig: freeDesig(d, type), P };
  if (by.yard) it.yard = by.yard;
  d.items.push(it);
  placeBeside(d, it, by);
  return it;
}
const paramsOf = (d, it) => { const y = (it.yard && d.yards.find(v => v.id === it.yard)) || d.yards[0]; return resolveParams(DEFS[it.type], it.P || {}, y ? figs(y) : classOf(132)); };
/* On a three-winding unit: a resistor on the neutral that has none yet, the LV's first, else the MV's;
   an earthing transformer on the winding with no neutral, the LV's first */
function addEarthing3(d, tx, kind) {
  const P = paramsOf(d, tx), at = id => id && d.items.find(i => i.id === id), out = brought('tx3', P), bare = ['lv', 'mv'].find(w => !out.some(n => n.w === w)) || 'lv';
  const free = out.filter(n => n.k && !at(tx[n.k])).sort((a, b) => (a.w === 'lv' ? 0 : 1) - (b.w === 'lv' ? 0 : 1))[0];
  if (kind === 'ner' && free) return addResistor(d, tx, free);
  if (kind === 'zig' || !at(tx.et)) {
    const kv = +P[bare], k = resistorsOf('tx3').find(n => n.w === bare).k, ner = at(tx[k]), ohm = ner && paramsOf(d, ner).ohm;
    const et = put(d, 'zig', { hv: Math.min(66, kv), amps: ohm ? Math.max(50, Math.round(kv * 1000 / Math.sqrt(3) / ohm / 10) * 10) : 400 }, tx);
    tx.et = et.id;
    // (the resistor that found no neutral there goes on this one)
    if (ner && !out.some(n => n.k === k)) { et.ner = ner.id; delete tx[k]; ner.P = Object.assign({}, ner.P, { un: kv }); return et.id; }
  }
  return kind === 'ner' ? addResistor(d, at(tx.et)) : tx.et;
}
// What earths a three-winding unit already: { ner: every neutral has its resistor, et }
export function earthed(d, tx) {
  const at = id => !!id && d.items.some(i => i.id === id), own = tx.type === 'tx3' ? brought('tx3', paramsOf(d, tx)).filter(n => n.k) : [{ k: 'ner' }];
  const et = tx.et && d.items.find(i => i.id === tx.et);
  return { ner: own.length ? own.every(n => at(tx[n.k])) : !!et && at(et.ner), et: at(tx.et) };
}
export function addEarthing(d, tx, kind) {
  if (tx.type === 'tx3') return addEarthing3(d, tx, kind);
  const P = paramsOf(d, tx), at = id => id && d.items.find(i => i.id === id), delta = !neutralOf(P.vector, P.hv, P.lv).some(v => v === +P.lv);
  let et = at(tx.et), last = et;
  if (kind === 'zig' || (delta && !et)) {
    const ner = at(tx.ner), ohm = ner && paramsOf(d, ner).ohm;
    et = last = put(d, 'zig', { hv: Math.min(66, +P.lv), amps: ohm ? Math.max(50, Math.round(P.lv * 1000 / Math.sqrt(3) / ohm / 10) * 10) : 400 }, tx);
    tx.et = et.id;
    // (the resistor that found no neutral goes on this one)
    if (ner && delta) { et.ner = ner.id; delete tx.ner; ner.P = Object.assign({}, ner.P, { un: +P.lv }); return et.id; }
  }
  return kind === 'ner' ? addResistor(d, delta ? et : tx) : last && last.id;
}
// The resistor on a transformer's or an earthing transformer's own neutral
export function addResistor(d, on, n = { w: on.type === 'zig' ? 'hv' : 'lv', k: 'ner' }) {
  if (on[n.k] && d.items.some(i => i.id === on[n.k])) return on[n.k];
  const P = paramsOf(d, on), kv = +P[n.w], amps = on.type === 'zig' ? P.amps : kv >= 20 ? 1000 : 500;
  const it = put(d, 'ner', { un: kv, ohm: Math.max(0.1, Math.round(kv * 1000 / Math.sqrt(3) / amps * 10) / 10) }, on);
  on[n.k] = it.id;
  return it.id;
}

/* ---- The remedies ---------------------------------------------------------------------------- */
const addItem = (d, type, at, P) => { const id = nextId(d, 'i'); d.items.push({ id, type, x: at.x, y: at.y, rot: at.rot || 0, desig: freeDesig(d, type), P }); return id; };
const fence = (pts, rot, N, Um) => d => {
  const b = roundThem(pts, rot, standOff('mesh', N, Um) + 0.05);
  return addItem(d, 'barrier', b, { L: b.L, W: b.W });
};
// The low live parts of a finding, each [x, y, reach], and what they are checked with
function lowOf(S, d, id) {
  const R = S.els[id] || S.items[id];
  if (S.els[id]) return { pts: livePts(R), rot: R.bay && R.F ? R.F.yaw / D2R : 0, N: R.sf.N / 1000, Um: R.c.Um };
  if (R && R.term) {
    const kv = insulationAt(d, R.P.hv), sf = safety(kv);
    return { pts: [...itemFoot(R), ...(R.term.hv || []), ...(R.term.mv || []), ...(R.term.lv || [])].map(p => [p[0], p[1], 0]), rot: R.item.rot || 0, N: sf.N / 1000, Um: kv.Um };
  }
  // (a bay's own conductors, or a busbar's)
  const B = S.bays.find(b => b.id === id), U = S.buses[id], y = U && S.yards.find(v => v.id === U.yardId), sf = B ? B.sf : y && y.sf;
  if (!sf) return null;
  const pts = [];
  for (const p of S.prims) if (p.o === id && p.pts && (p.m === 'cond' || p.m === 'alu')) p.pts.forEach((q, i) => { const n = p.pts[i + 1]; if (Math.min(q[2], n ? n[2] : q[2]) - p.r < sf.H / 1000) { pts.push([q[0], q[1], p.r]); if (n) pts.push([n[0], n[1], p.r]); } });
  return pts.length ? { pts, rot: B ? B.F.yaw / D2R : y.yard.rot || 0, N: sf.N / 1000, Um: (B ? B.c : y.c).Um } : null;
}

export function fixesOf(S, d, c) {
  const out = [], ids = c.ids || (c.o ? [c.o] : []), f = c.o && findAny(d, c.o), old = f && statusMap(d).get(c.o) === 'ex';
  const fix = (label, title, run) => out.push({ label, title, run });
  const fenceIt = () => { const w = lowOf(S, d, c.o); if (w && w.pts.length) fix('Fence it off', 'Put a barrier fence round it, ' + num(standOff('mesh', w.N, w.Um)) + ' m clear of its live parts', fence(w.pts, w.rot, w.N, w.Um)); };
  if (['live-low', 'base-low'].includes(c.code) && f && f.kind === 'el') {
    const R = S.els[c.o], p = R && R.defn.params.find(q => q.k === 'supH');
    const lift = R ? Math.max(0, R.sf.H / 1000 - Math.min(...R.live.map(l => l.lowZ ?? Infinity)), (R.sf.base || 2250) / 1000 - Math.min(...R.live.map(l => l.insBase ?? Infinity))) : 0;
    const to = p && isFinite(lift) && lift > 0 ? up(+R.P.supH + lift, 0.05) : 0;
    const raise = () => { if (to && to <= p.max) fix('Raise it to ' + num(to) + ' m', 'A support ' + num(to) + ' m high keeps its live parts and its insulation high enough', D => { const e = findAny(D, c.o).el; e.P = Object.assign({}, e.P, { supH: to }); return e.id; }); };
    if (old) { fenceIt(); raise(); } else { raise(); fenceIt(); }
  } else if (['lv-low', 'mv-low', 'hv-low'].includes(c.code) && f && f.item) {
    const w = c.code.slice(0, 2) + 'Term';
    if (DEFS[f.item.type].params.some(p => p.k === w && p.opts && p.opts.some(o => o[0] === 'cable'))) fix('Fit a cable box', 'Enclosed and earthed: no live part stands open', D => { const it = findAny(D, c.o).item; it.P = Object.assign({}, it.P, { [w]: 'cable' }); return it.id; });
    fenceIt();
  } else if (c.code === 'height') {
    const U = S.buses[c.o], y = U && S.yards.find(v => v.id === U.yardId);
    if (U && y) { const z = up(+U.z + 0.02 + Math.max(0, y.sf.H / 1000 - Math.min(...S.prims.filter(p => p.o === c.o && p.pts && (p.m === 'cond' || p.m === 'alu')).flatMap(p => p.pts.map(q => q[2] - p.r)))), 0.05);
      if (z > U.z && z < 40) fix('Raise it to ' + num(z) + ' m', 'The busbar at a height that keeps H under it', D => { const g = findAny(D, c.o); g.bus.z = z; return c.o; }); }
    fenceIt();
  } else if (c.code === 'barrier-near') {
    const w = lowOf(S, d, ids[0]), B = S.items[ids[1]], F = w && B && fencedOff(S, w.pts, w.N, w.Um);
    if (F && F.R.item.id === ids[1]) { const by = up(2 * (F.need - F.room), 0.1); fix('Make it larger', num(by) + ' m more each way', D => { const it = findAny(D, ids[1]).item; it.P = Object.assign({}, it.P, { L: R2(B.P.L + by), W: R2(B.P.W + by) }); return it.id; }); }
  } else if (c.code === 'barrier-low') {
    const h = minHeight(S.items[c.o].P.kind);
    fix('Raise it to ' + num(h) + ' m', '', D => { const it = findAny(D, c.o).item; it.P = Object.assign({}, it.P, { H: h }); return it.id; });
  } else if (['oil-tx', 'oil-bld', 'oil-house'].includes(c.code)) {
    const w = wallFor(S, c);
    if (w) fix('Put a fire wall between', num(w.P.L) + ' × ' + num(w.P.H) + ' m, facing ' + w.name, D => addItem(D, 'fw', w, w.P));
  } else if (c.code === 'neutral' || c.code === 'ner-no-neutral') {
    const id = ids.find(i => S.items[i] && isTx(S.items[i].item.type)), tx = id && d.items.find(i => i.id === id), T = id && S.items[id];
    // (a three-winding unit's resistor on a winding that has no neutral, or of another voltage, comes off)
    const lost = tx && resistorsOf(tx.type).filter(n => tx[n.k] && !(S.nerOf && S.nerOf.has(n.t === 'mn' ? id + ':mn' : id)));
    if (tx && !tx.et && !neutralKvs(tx.type, T.P).includes(+T.P.lv) && !(tx.type === 'tx3' && tx.nerM)) fix('Add an earthing transformer', 'A zigzag transformer makes the neutral the ' + T.P.lv + ' kV delta has not, and the resistor goes on it', D => {
      const t = D.items.find(i => i.id === id), n = ids.map(i => D.items.find(v => v.id === i)).find(v => v && v.type === 'ner');
      if (n && !t.ner) t.ner = n.id;
      return addEarthing(D, t, 'zig');
    });
    else if (tx && c.code === 'neutral') fix('Take the resistor off it', 'Its neutral goes straight to earth', D => { const t = D.items.find(i => i.id === id); for (const n of lost.length ? lost : [{ k: 'ner' }]) delete t[n.k]; return id; });
  } else if (c.code === 'bund' && f && f.item) {
    const R = S.items[c.o], B = R.out.bund, P = R.P, vol = B.vol != null ? B.vol : B.area * P.bundD, need = B.need != null ? B.need : 1.1 * oilIn(R) / 1000, dp = up(P.bundD * need / vol, 0.05);
    if (dp <= 4) fix('Deepen it to ' + num(dp) + ' m', '', D => { const it = findAny(D, c.o).item; it.P = Object.assign({}, it.P, { bundD: dp }); return it.id; });
  } else if (/^stc-/.test(c.code) && f && f.item) {
    // (without the figure given, a STATCOM takes the one its rating asks for)
    fix('Size it for its rating', '', D => { const it = findAny(D, c.o).item; it.P = Object.assign({}, it.P); for (const k of { 'stc-pitch': ['pitch'], 'stc-cool': ['coolers'], 'stc-hall': ['hallD', 'hallH'] }[c.code]) delete it.P[k]; return it.id; });
  } else if (c.code === 'shield-out' || c.code === 'no-shield') {
    fix('Put masts where they are needed', 'On clear ground, each where it shields the most, until the rolling sphere touches no conductor', D => mastsFor(D, S)[0]);
  } else if (c.code === 'road-fence' && f && f.item) {
    const g = mainGate(d), used = g && d.items.some(i => i.type === 'road' && i.id !== c.o && meet(...endsOf(i), g.a, g.b));
    if (crossing(d, [c.o])) {
      if (g && !g.ped && !used && !g.it.pin && g.it.st !== 'ex') fix('Move ' + (g.it.desig || 'the gate') + ' to it', '', D => gateForRoad(D, [c.o]));
      fix('Put a gate there', '', D => gateForRoad(D, [c.o], true));
    }
  } else if (c.code === 'gate-loose' && f && f.item) {
    const W = resolveParams(DEFS.gate, f.item.P || {}, {}).W, to = gateSpot(d, [f.item.x, f.item.y], W, { r: 25, skip: c.o });
    if (to) fix('Set it in the nearest fence', '', D => { const it = findAny(D, c.o).item; Object.assign(it, { x: to.p[0], y: to.p[1], rot: to.rot }); it.P = Object.assign({}, it.P, gateLike(to.P)); return it.id; });
  } else if (c.code === 'fence-open') {
    fix('Close it with a fence', '', D => { const it = Object.assign(JSON.parse(JSON.stringify(D.items.find(i => i.type === 'fence'))), { id: nextId(D, 'i') }); delete it.pin; delete it.st; setEnds(it, ...S.site.gap); D.items.push(it); return it.id; });
  } else if (c.code === 'fence-none' && !d.items.some(i => i.type === 'fence')) {
    fix('Put one round it', '', D => { fenceRound(D); return D.items.find(i => i.type === 'fence').id; });
  } else if (c.code === 'no-kiosk') {
    const bare = bareBays(S).map(b => b.id), kiosks = d.items.filter(i => i.type === 'kiosk');
    if (!bare.includes(c.o)) return out;
    // (one that stands near by and has room on its list)
    const B = S.bays.find(b => b.id === c.o), K = kiosks.map(k => ({ k, g: Math.max(0, -sdist([k.x, k.y], B.strip)) })).filter(v => v.g < 15).sort((a, b) => a.g - b.g)[0];
    if (kiosks.length) fix('Put one by it', 'A kiosk beside its breaker, clear of live parts', D => placeFor(D, [c.o])[0]);
    if (K) fix('Serve it from ' + K.k.desig, num(R2(K.g)) + ' m away', D => { const k = D.items.find(i => i.id === K.k.id); k.bays = [...new Set([...(k.bays || []), c.o])]; return k.id; });
    if (bare.length > 1) fix('Put one by each of ' + bare.length + ' bays', 'A kiosk beside each breaker, clear of live parts', D => placeFor(D, bare)[0]);
  } else if (c.code === 'cut-off') {
    const N = trenchNet(S), all = [...N.cut.map(R => R.item.id), ...S.yards.filter(y => y.house && !N.polys.some(p => gapBetween(y.house, p) < 0.5)).map(y => y.id)];
    fix('Run a trench to it', 'The shortest way from the trenches that reach the control building, clear of foundations', D => trenchTo(D, S, [c.o], layout)[0]);
    if (all.length > 1) fix('Run a trench to all ' + all.length, 'The nearest first, each one carrying the next', D => trenchTo(D, S, all, layout)[0]);
  } else if (c.code === 'cable-off') {
    const w = (d.wires || []).find(v => v.id === c.o);
    if (w) fix('Lay a trench for it', w.pts ? 'Its bends taken out: from the trenches there are, the shortest way to its two ends' : 'The shortest way to its two ends, from the trenches there are', D => { const v = D.wires.find(q => q.id === c.o); delete v.pts; trenchWith(D, S, v); return v.id; });
  } else if (c.code === 'fence-low' || c.code === 'fence-au') {
    const h = S.yards.some(y => y.c && y.c.basis === 'au') ? 2.5 : 1.8;
    fix('Raise it to ' + num(h) + ' m', '', D => { for (const it of D.items) if (PERIMETER.has(it.type) && resolveParams(DEFS[it.type], it.P || {}, {}).H < h) it.P = Object.assign({}, it.P, { H: h }); mirror(D); return c.o; });
  } else if (f && f.item && f.item.type === 'nwall') noiseWallFixes(S, d, c, fix);
  return out;
}

/* A fire wall between oil-filled plant and what it stands too near: square to the shortest way
   between them, as long as the plant's bund and 0.6 m past it each end, as high as its own fire
   wall would be; null where there is no room for one. */
function wallFor(S, c) {
  const ids = c.ids, A = ids.map(i => S.items[i]).find(R => R && isOily(R.item.type) && (c.code !== 'oil-tx' || R.item.id === ids[0]));
  const oid = ids.find(i => i !== A.item.id), O = S.items[oid], yi = S.yards.find(y => y.id === oid), pg = O ? itemFoot(O) : yi && yi.house;
  if (!A || !pg) return null;
  const r = A.yaw, ax = [Math.cos(r), Math.sin(r)], ay = [-Math.sin(r), Math.cos(r)], own = itemFoot(A), dot = (p, a) => (p[0] - A.item.x) * a[0] + (p[1] - A.item.y) * a[1];
  let best = null;
  for (const [a, b] of [[ax, ay], [ay, ax]]) for (const s of [1, -1]) {
    const edge = Math.max(...own.map(p => s * dot(p, a))), near = Math.min(...pg.map(p => s * dot(p, a))), room = near - edge;
    if (room > (best ? best.room : 0.75)) {
      const v = own.map(p => dot(p, b)), v0 = Math.min(...v), v1 = Math.max(...v), at = s * (edge + Math.min(room / 2, 0.9)), m = (v0 + v1) / 2;
      best = { room, x: R2(A.item.x + a[0] * at + b[0] * m), y: R2(A.item.y + a[1] * at + b[1] * m), rot: Math.round((r / D2R + (b === ax ? 0 : 90)) * 100) / 100, L: up(v1 - v0 + 1.2, 0.1) };
    }
  }
  return best && { x: best.x, y: best.y, rot: best.rot, name: A.item.desig, P: { L: Math.min(40, best.L), H: A.P.fwH || 7 } };
}
