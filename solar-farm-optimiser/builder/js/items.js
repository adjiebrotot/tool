/* Solar Farm Site Optimiser: what the reader can choose on the drawing, and every edit by hand.
 *
 * An id's first letter says what it is: b boundary, k keep-clear area, f found on the map,
 * g grid connection, p a part placed by hand, w earthworks, t a table and s a station the tool
 * placed, c a circuit. Moving or editing what the tool placed makes it the reader's own: its
 * place goes on doc.gone, and a part by hand stands in for it (doc.parts). */
import { S, changed, choose, newId, r2, pt, emit } from './state.js';
import { PART } from './parts/index.js';
import { sizeOf, outlineOf, isTable, isStation, across, pitchOf } from '../../sf-layout.js';
import { inside, toSegment, box, rect, overlap, crossing, area, centroid } from '../../../farm-kit/land.js';
import { TOOLS, outline as workOutline } from '../../../farm-kit/earthworks.js';
import { toast } from '../../../farm-kit/builder-shell.js';

export const tableId = (x, y) => 't:' + r2(x).toFixed(2) + ',' + r2(y).toFixed(2);
/* The tables of the last answer, found by place. */
let net = null; export function tableNet() { const T = S.fig && S.fig.T; if (!T) return null; if (net && net.T === T) return net; const m = new Map(), C = 60; for (let i = 0; i < T.n; i++) { const k = Math.floor(T.x[i] / C) * 1e5 + Math.floor(T.y[i] / C); if (!m.has(k)) m.set(k, []); m.get(k).push(i); } net = { T, near: (x, y) => { const a = Math.floor(x / C), b = Math.floor(y / C), o = []; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const l = m.get((a + i) * 1e5 + b + j); if (l) o.push(...l); } return o; }, at: (x, y) => { let b = -1, d = 0.9; for (const i of net.near(x, y)) { const e = Math.hypot(T.x[i] - x, T.y[i] - y); if (e < d) { d = e; b = i; } } return b; } }; return net; }
const size = () => { const D = S.job.D, m = S.pick.mount, a = across(D, m, S.pick.tilt); return m === 'fixed' ? [D.table.L, a] : [a, D.table.L]; };
export const tableSize = size;

export function item(id) {
  if (!id) return null; const k = id[0], q = id.slice(id[1] === ':' ? 2 : 1), d = S.doc;
  if (id === 'g') return d.grid ? { id, type: 'part', kind: 'grid', part: true, ...d.grid, name: 'Grid connection' } : null;
  if (k === 'b') { const r = d.rings[+q]; return r ? { id, type: 'ring', kind: 'boundary', r, i: +q, name: d.rings.length > 1 ? `Boundary ${+q + 1}` : 'Boundary' } : null; }
  if (k === 'k') { const a = d.keep.find(v => v.id === id); return a ? { ...a, type: 'ring', kind: 'keep', name: a.name || 'Keep-clear area', ref: a } : null; }
  if (k === 'f') { const f = d.found.find(v => v.id === q); return f ? { ...f, id, type: 'found', kind: f.k } : null; }
  if (k === 'w') { const w = d.works.find(v => v.id === id); return w ? { ...w, type: 'work', work: w.kind, name: w.name || TOOLS[w.kind].name, ref: w } : null; }
  if (k === 'p') { const p = d.parts.find(v => v.id === id); if (!p) return null; const o = { ...p, type: 'part', ref: p, hand: true, name: p.name || (S.fig && isStation(p.kind) && (S.fig.stations.find(s => s.id === id) || {}).name) || PART[p.kind].name }; if (isTable(p.kind) && p.kind !== 'block' && S.fig) { const n = tableNet(), i = n ? n.at(p.x, p.y) : -1; if (i >= 0) o.i = i; } return o; }
  if (k === 't') { const [x, y] = q.split(',').map(Number), n = tableNet(), i = n ? n.at(x, y) : -1; if (i < 0) return null; const T = n.T; if (T.hand[i]) return item(T.hand[i]); return { id, type: 'part', kind: S.pick.mount, tool: true, x: T.x[i], y: T.y[i], i, turn: 0, panel: S.pick.panel, tilt: S.pick.tilt, name: `Table ${T.k[i]}, ${T.s[i]}` }; }
  if (k === 's') { const s = S.fig && S.fig.stations.find(v => v.id === q); return s ? s.hand ? item(s.id) : { ...s, id, sid: q, type: 'part', kind: s.kind, tool: true, name: s.name } : null; }
  if (k === 'c') { const c = S.fig && S.fig.circuits.find(v => v.id === q); return c ? { ...c, id, type: 'circuit', name: 'Circuit ' + c.id } : null; }
  return null;
}
export function outline(it) {
  if (!it) return null; if (it.type === 'ring') return it.r; if (it.type === 'work') return workOutline(it.ref); if (it.kind === 'cable' || it.kind === 'fence' || it.type === 'circuit' || it.type === 'found') return null;
  if (it.kind === 'grid') return outlineOf({ kind: 'grid', x: it.x, y: it.y, w: it.w, l: it.l, turn: it.turn || 0 }, S.job, 0); if (it.tool && isTable(it.kind)) return rect(it.x, it.y, ...size()); return outlineOf(it, S.job, 0);
}
export const sizes = it => it.tool && isTable(it.kind) ? size() : sizeOf(it, S.job);
export const lineOf = it => it.type === 'part' || it.type === 'work' ? it.line : null;

/* ── What lies under a point ── tol: metres of slack. */
export function hit(x, y, tol, view) {
  const d = S.doc, near = (l, shut) => { let m = Infinity; for (let i = shut ? 0 : 1; i < l.length; i++) m = Math.min(m, toSegment(x, y, l[(i || l.length) - 1], l[i])); return m; };
  if (view !== 'map') for (let i = d.works.length - 1; i >= 0 && view === 'earth'; i--) { const w = d.works[i], o = workOutline(w); if (inside(o, x, y) || near(o, true) < tol) return w.id; }
  for (let i = d.parts.length - 1; i >= 0; i--) { const p = d.parts[i]; if (p.kind === 'cable' || p.kind === 'fence') { if (near(p.line, p.kind === 'fence') < tol) return p.id; continue; } const o = outlineOf(p, S.job, 0); if (inside(o, x, y) || (p.kind === 'string' && Math.hypot(p.x - x, p.y - y) < tol)) return p.id; }
  if (d.grid) { const o = outline(item('g')); if (inside(o, x, y) || Math.hypot(d.grid.x - x, d.grid.y - y) < tol * 1.6) return 'g'; }
  if (S.fig && view !== 'map') {
    for (const s of S.fig.stations) if (inside(rect(s.x, s.y, s.padW + tol / 2, s.padL + tol / 2, s.turn || 0), x, y)) return s.hand ? s.id : 's:' + s.id;
    const n = tableNet(); if (n && view !== 'earth') { const [w, l] = size(); let b = -1, e = Infinity; for (const i of n.near(x, y)) { if (n.T.hand[i]) continue; const u = Math.abs(n.T.x[i] - x) - w / 2, v = Math.abs(n.T.y[i] - y) - l / 2, q = Math.max(u, v); if (q < Math.min(tol / 2, e)) { e = q; b = i; } } if (b >= 0 && e < 0.4) return tableId(n.T.x[b], n.T.y[b]); }
    for (const c of S.fig.circuits) for (const s of c.segs) if (s.pts && near(s.pts) < tol * 0.7) return 'c:' + c.id;
  }
  if (view === 'map') { for (let i = d.keep.length - 1; i >= 0; i--) if (inside(d.keep[i].r, x, y)) return d.keep[i].id; for (let i = d.rings.length - 1; i >= 0; i--) if (near(d.rings[i], true) < tol) return 'b:' + i; for (const f of d.found) for (const r of f.r) if (f.line ? near(r) < tol : inside(r, x, y)) return 'f:' + f.id; for (let i = d.rings.length - 1; i >= 0; i--) if (inside(d.rings[i], x, y)) return 'b:' + i; }
  return null;
}
/* Every table and part inside a rectangle. */
export function within(a, b) {
  const x0 = Math.min(a[0], b[0]), x1 = Math.max(a[0], b[0]), y0 = Math.min(a[1], b[1]), y1 = Math.max(a[1], b[1]), out = [], hasIn = p => p.x >= x0 && p.x <= x1 && p.y >= y0 && p.y <= y1; for (const p of S.doc.parts) if (p.line ? p.line.every(q => hasIn({ x: q[0], y: q[1] })) : hasIn(p)) out.push(p.id);
  if (S.fig) { for (const s of S.fig.stations) if (!s.hand && hasIn(s)) out.push('s:' + s.id); const T = S.fig.T; for (let i = 0; i < T.n; i++) if (!T.hand[i] && T.x[i] >= x0 && T.x[i] <= x1 && T.y[i] >= y0 && T.y[i] <= y1) out.push(tableId(T.x[i], T.y[i])); } return out;
}

/* ── Edits ── */
/* What the tool placed becomes a part by hand at the same place. */
export function own(id) {
  const it = item(id); if (!it || !it.tool) return it && it.ref ? it.ref : it; const p = { id: newId('p'), kind: it.kind, x: r2(it.x), y: r2(it.y), ...(it.turn ? { turn: it.turn } : {}) }; if (isStation(it.kind)) Object.assign(p, { name: it.name, mw: it.mw, padL: it.padL, padW: it.padW, push: false }); if (it.kind === 'fixed' || it.kind === 'ew') p.tilt = it.tilt;
  S.doc.gone.push([r2(it.x), r2(it.y)]); S.doc.parts.push(p); if (S.sel.has(id)) { S.sel.delete(id); S.sel.add(p.id); } return p;
}
/* The tool's tables under an outline, and the free places a station leaves. */
export function under(o, skip) { const n = tableNet(); if (!n || !o) return []; const b = box([o]), [w, l] = size(), out = []; for (let i = 0; i < n.T.n; i++) { const x = n.T.x[i], y = n.T.y[i]; if (n.T.hand[i] || x + w / 2 < b[0] || x - w / 2 > b[2] || y + l / 2 < b[1] || y - l / 2 > b[3]) continue; if (skip && Math.hypot(skip.x - x, skip.y - y) < 1) continue; if (overlap(o, rect(x, y, w * 0.98, l * 0.98))) out.push([x, y]); } return out; }
function freed(it) { const m = S.pick.mount, D = S.job.D, t = S.pick.pitch || pitchOf(D, m, S.pick.cover), [w, l] = size(); if (isTable(it.kind)) return it.kind === m && !it.turn ? [[it.x, it.y]] : []; if (!isStation(it.kind)) return []; const a = m === 'fixed' ? l : w, n = Math.max(1, Math.ceil((it.padW + 2 - (t - a)) / t)), out = []; for (let i = 0; i < n; i++) { const u = (i - (n - 1) / 2) * t; out.push(m === 'fixed' ? [it.x, it.y + u] : [it.x + u, it.y]); } return out; }
const stay = () => { const e = document.getElementById('planPush'); return e && e.value === 'stay'; };
/* Puts parts down by (dx, dy). Tables under the new place take the places left free. */
export function move(ids, dx, dy) {
  if (!dx && !dy) return; const list = ids.map(item).filter(Boolean); let held = 0, did = 0;
  for (const it of list) {
    if (it.lock) { held++; continue; } did++; const go = p => pt([p[0] + dx, p[1] + dy]);
    if (it.type === 'ring') { if (it.kind === 'boundary') S.doc.rings[it.i] = it.r.map(go); else it.ref.r = it.r.map(go); continue; }
    if (it.type === 'work') { if (it.ref.r) it.ref.r = it.ref.r.map(go); if (it.ref.line) it.ref.line = it.ref.line.map(go); continue; }
    if (it.id === 'g') { S.doc.grid = { ...S.doc.grid, x: r2(it.x + dx), y: r2(it.y + dy) }; continue; }
    if (it.type !== 'part') { did--; continue; } const free = it.tool && list.length === 1 ? freed(it) : [], p = it.tool ? own(it.id) : it.ref; if (p.line) { p.line = p.line.map(go); continue; }
    p.x = r2(p.x + dx); p.y = r2(p.y + dy); drop(p, free, it);
  }
  if (held) toast(held === 1 ? 'It is locked, so it stays.' : `${held} locked parts stay.`); if (did) changed('move');
}
/* A part comes to rest: what lies under it moves to the free places, or goes. */
function drop(p, free = [], was) {
  if (p.kind === 'string' || p.line) return; if (stay()) { p.push = false; return; } const hit = under(outlineOf(p, S.job, isTable(p.kind) ? 0.3 : 1), was && was.tool ? was : null); delete p.push; let n = 0;
  for (const f of free) { const over = overlap(outlineOf(p, S.job, 0), rect(f[0], f[1], ...size())); if (n >= hit.length || over) continue; S.doc.parts.push({ id: newId('p'), kind: S.pick.mount, x: r2(f[0]), y: r2(f[1]), ...(S.pick.mount === 'track' ? {} : { tilt: S.pick.tilt }) }); n++; }
}
export function turn(ids, by) { let n = 0; for (const id of ids) { const it = item(id); if (!it || it.lock || it.type !== 'part' || it.line) continue; if (id === 'g') S.doc.grid.turn = ((it.turn || 0) + by + 360) % 360; else { const p = it.tool ? own(id) : it.ref; p.turn = ((p.turn || 0) + by + 360) % 360; } n++; } if (n) changed('turn'); }
export function patch(id, v, tag) { const it = item(id); if (!it) return; if (id === 'g') Object.assign(S.doc.grid, v); else if (it.type === 'ring' && it.kind === 'boundary') { if (v.r) S.doc.rings[it.i] = v.r; } else { const p = it.tool ? own(id) : it.ref; for (const [k, x] of Object.entries(v)) if (x === undefined) delete p[k]; else p[k] = x; } changed(tag || 'patch'); }
export function lock(ids, on) { for (const id of ids) { const it = item(id); if (!it) continue; if (id === 'g' || it.kind === 'boundary') continue; const p = it.tool ? own(id) : it.ref; if (!p) continue; if (on) p.lock = true; else delete p.lock; } changed('lock'); }
export function copy(ids) {
  const made = [], step = it => { const o = outline(it); if (!o) return [12, -12]; if (isTable(it.kind)) return S.pick.mount === 'fixed' ? [0, -pitchOf(S.job.D, S.pick.mount, S.pick.cover)] : [pitchOf(S.job.D, S.pick.mount, S.pick.cover), 0]; const b = box([o]); return [r2(b[2] - b[0] + 4), 0]; };
  for (const id of ids) { const it = item(id); if (!it || id === 'g' || it.type === 'circuit' || it.type === 'found' || it.kind === 'boundary') continue; const [dx, dy] = step(it), go = p => pt([p[0] + dx, p[1] + dy]), src = it.tool ? { kind: it.kind, x: it.x, y: it.y, turn: it.turn || 0, ...(isStation(it.kind) ? { mw: it.mw, padL: it.padL, padW: it.padW } : {}) } : structuredClone(it.ref); delete src.lock; delete src.base; delete src.name;
    if (it.type === 'ring') { const k = { ...src, id: newId('k'), r: it.r.map(go) }; S.doc.keep.push(k); made.push(k.id); } else if (it.type === 'work') { const w = { ...src, id: newId('w'), ...(src.r ? { r: src.r.map(go) } : {}), ...(src.line ? { line: src.line.map(go) } : {}) }; S.doc.works.push(w); made.push(w.id); }
    else { const p = { ...src, id: newId('p') }; if (p.line) p.line = p.line.map(go); else { p.x = r2(p.x + dx); p.y = r2(p.y + dy); } S.doc.parts.push(p); drop(p); made.push(p.id); } }
  if (made.length) { S.sel = new Set(made); changed('copy'); emit('sel'); } return made;
}
export function remove(ids) {
  let held = 0, n = 0; const d = S.doc, rings = []; for (const id of ids) { const it = item(id); if (!it) continue; if (it.lock) { held++; continue; } n++; if (id === 'g') d.grid = null; else if (it.kind === 'boundary') rings.push(it.i); else if (it.type === 'found') { if (!d.off.includes(id.slice(2))) d.off.push(id.slice(2)); } else if (it.type === 'ring') d.keep = d.keep.filter(k => k.id !== id); else if (it.type === 'work') d.works = d.works.filter(k => k.id !== id); else if (it.tool) d.gone.push([r2(it.x), r2(it.y)]); else if (it.type === 'part') d.parts = d.parts.filter(k => k.id !== id); else n--; }
  if (rings.length) { d.rings = d.rings.filter((_, i) => !rings.includes(i)); emit('ring'); } if (held) toast(held === 1 ? 'It is locked. Unlock it to delete it.' : `${held} locked parts stay.`); if (n) { S.sel.clear(); changed('delete'); emit('sel'); } return n;
}

/* ── New things ── */
export function addPart(kind, x, y, more = {}) {
  const def = PART[kind], d = S.doc; if (kind === 'grid') { d.grid = { ...(d.grid || {}), x: r2(x), y: r2(y) }; changed('grid'); choose('g'); return 'g'; } if (def.single) d.parts = d.parts.filter(p => p.kind !== kind);
  const p = { id: newId('p'), kind, ...(def.line ? {} : { x: r2(x), y: r2(y) }), ...(def.make ? def.make(S) : {}), ...more }; if (def.line && !p.line) p.line = kind === 'fence' ? fenceLine(p.off || 3) || [pt([x - 50, y - 50]), pt([x + 50, y - 50]), pt([x + 50, y + 50]), pt([x - 50, y + 50])] : [pt([x - 50, y]), pt([x + 50, y])];
  d.parts.push(p); drop(p); changed('add'); choose(p.id); return p.id;
}
/* The boundary, moved inwards. */
export function fenceLine(off) { const r = S.doc.rings[0]; if (!r) return null; const s = area(r) > 0 ? 1 : -1, n = r.length, out = []; for (let i = 0; i < n; i++) { const a = r[(i + n - 1) % n], b = r[i], c = r[(i + 1) % n], u = unit(a, b), v = unit(b, c), nu = [-u[1] * s, u[0] * s], nv = [-v[1] * s, v[0] * s], k = 1 + nu[0] * nv[0] + nu[1] * nv[1], f = off / Math.max(0.35, k); out.push(pt([b[0] + (nu[0] + nv[0]) * f, b[1] + (nu[1] + nv[1]) * f])); } return out; }
const unit = (a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
export function addWork(kind, geo, more = {}) { const w = { id: newId('w'), kind, ...geo, ...(kind === 'level' ? { auto: true } : kind === 'slope' ? { fall: 2, dir: 0 } : kind === 'shift' ? { by: 0.5 } : kind === 'road' ? { width: 5, steepest: 8 } : kind === 'drain' ? { depth: geo.line ? 0.5 : 1, ...(geo.line ? { width: 3 } : {}) } : {}), ...more }; S.doc.works.push(w); changed('work'); choose(w.id); return w.id; }
/* A boundary whose lines cross is refused (S1). */
export function goodRing(r, what = 'boundary') { if (r.length < 3 || Math.abs(area(r)) < 1) { toast(`A ${what} needs at least three corners.`, { kind: 'warn' }); return false; } if (crossing(r)) { toast(`Two lines of this ${what} cross. Move a corner so they do not.`, { kind: 'warn' }); return false; } return true; }
export { centroid };
