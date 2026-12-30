/* Solar Farm Site Optimiser: what the pointer and the keys do on the drawing. */
import { S, on, emit, changed, choose, pt, r2, newId, setSite, landBox } from './state.js';
import { map, live, handles, HANDLE, ink, dim } from './stage.js';
import { item, hit, move, turn, patch, lock, copy, remove, addPart, addWork, goodRing, outline, sizes, within, own, tableNet, tableSize } from './items.js';
import { PART } from './parts/index.js';
import { $, $$, fmt, toast, esc, phone } from '../../../farm-kit/builder-shell.js';
import { toSegment, area, crossing, bearing, bearingText, rect } from '../../../farm-kit/land.js';
import { TOOLS } from '../../../farm-kit/earthworks.js';
import { isTable, isStation, sizeOf, pitchOf } from '../../sf-layout.js';
import { gather } from './data.js';

let tool = { mode: 'select' }, grip = null, free = false; export const now = () => tool;
const TIP = $('#fkTip'), bar = $('#fkDrawbar');
export function tip(html, q) { if (!html) { TIP.hidden = true; return; } TIP.innerHTML = html; TIP.hidden = false; const w = TIP.offsetWidth, h = TIP.offsetHeight; TIP.style.left = Math.max(6, Math.min(map.w - w - 6, q[0] + 16)) + 'px'; TIP.style.top = Math.max(6, Math.min(map.h - h - 6, q[1] + 18)) + 'px'; }

/* ── Tools that draw ── */
const AREA = { boundary: ['Boundary', 'Drag a rectangle, or place each corner'], keep: ['Keep-clear area', 'Drag a rectangle, or place each corner'], ...Object.fromEntries(['level', 'slope', 'shift', 'decide', 'lock'].map(k => [k, [TOOLS[k].name, 'Drag a rectangle, or place each corner']])) };
const LINE = { cable: ['Medium voltage cable', 'Start at a station, end at another or at the grid'], road: ['Access road', 'Place each bend'], strip: [TOOLS.road.name, 'Place each bend'], drain: [TOOLS.drain.name, 'Place each bend, or drag a basin'], measure: ['Measure', 'Place each point'] };
export function start(kind) {
  stop(true); const a = AREA[kind], l = LINE[kind]; if (kind === 'grid') { tool = { mode: 'point', kind }; show('Grid connection: place it, inside or outside the boundary'); }
  else if (a || l) { tool = { mode: 'draw', kind, shape: a ? 'area' : 'line', pts: [], name: (a || l)[0] }; show(`${tool.name}: ${(a || l)[1].replace(/^\w/, c => c.toLowerCase())}`); }
  else if (kind === 'edit') tool = { mode: 'edit' }; else tool = { mode: 'select' };
  live.measure = null; mark(); map.paint(); if (phone()) emit('sheet', null);
}
export function place(kind) { stop(true); if (PART[kind].line && kind !== 'fence') return start(kind); if (kind === 'fence') { if (!S.doc.rings.length) return toast('Draw the boundary first, so the fence can follow it.'); addPart('fence', 0, 0); return; } tool = { mode: 'point', kind, part: true }; show(`${PART[kind].name}: place it on the drawing`); mark(); if (phone()) emit('sheet', null); }
export function stop(quiet) { tool = { mode: 'select' }; live.paint = null; live.ghost = null; grip = null; live.move = null; bar.hidden = true; tip(''); mark(); if (!quiet) map.paint(); }
function show(text) { $('#fkDrawText').textContent = text; $('#fkDrawDone').hidden = tool.mode !== 'draw'; bar.hidden = false; }
function mark() { const m = tool.mode === 'edit' ? 'edit' : tool.mode === 'select' ? 'select' : 'draw'; $$('#mapTool .seg-btn').forEach(b => b.classList.toggle('active', b.dataset.tool === m)); map && map.host.classList.toggle('is-draw', tool.mode === 'draw' || tool.mode === 'point'); $$('[data-draw]').forEach(b => b.classList.toggle('is-on', tool.kind === b.dataset.draw)); $$('[data-part]').forEach(b => b.classList.toggle('is-on', !!tool.part && tool.kind === b.dataset.part)); }

/* The land's own plane, before anything is drawn: near where the reader is looking. */
export function ground() { if (S.doc.rings.length || S.doc.grid || S.doc.parts.length) return; const c = S.P.back(map.x, map.y); if (S.doc.site && Math.hypot(map.x, map.y) < 25000) return; const x = map.x, y = map.y; setSite(c[0], c[1]); const q = S.P.to(...c); map.x = q[0]; map.y = q[1]; void x; void y; }
export function finish() {
  if (tool.mode !== 'draw') return stop(); const t = tool, p = t.pts.filter((q, i, a) => !i || Math.hypot(q[0] - a[i - 1][0], q[1] - a[i - 1][1]) > 0.3).map(pt); if (t.kind === 'measure') { live.measure = p.length > 1 ? p : null; const L = p.reduce((s, q, i) => i ? s + Math.hypot(q[0] - p[i - 1][0], q[1] - p[i - 1][1]) : 0, 0); stop(true); live.paint = c => drawMeasure(c, live.measure); if (p.length > 1) toast(`${fmt(L, 1)} m${p.length > 2 ? `, ${fmt(Math.abs(area(p)) / 1e4, 2)} ha inside` : ''}`); return map.paint(); }
  if (t.shape === 'area') { if (p.length > 2 && Math.hypot(p[0][0] - p[p.length - 1][0], p[0][1] - p[p.length - 1][1]) < 0.3) p.pop(); if (!goodRing(p, t.name.toLowerCase())) { t.pts = t.pts.slice(0, -1); map.paint(); return; } stop(true); made(t.kind, { r: p }); }
  else { if (p.length < 2) { toast('A line needs at least two points.', { kind: 'warn' }); return; } stop(true); if (t.kind === 'cable') { if (!cableEnds(p)) return; } if (t.kind === 'cable' || t.kind === 'road') addPart(t.kind, 0, 0, { line: p }); else made(t.kind, { line: p }); }
}
function cableEnds(p) { const near = q => (S.fig ? S.fig.stations : []).some(s => Math.hypot(s.x - q[0], s.y - q[1]) < 60) || (S.doc.grid && Math.hypot(S.doc.grid.x - q[0], S.doc.grid.y - q[1]) < 60) || S.doc.parts.some(k => k.kind === 'switching' && Math.hypot(k.x - q[0], k.y - q[1]) < 60); if (near(p[0]) && near(p[p.length - 1])) return true; toast('A cable has to start and end at a station or the grid connection.', { kind: 'warn' }); return false; }
function made(kind, geo) {
  if (kind === 'boundary') { const ha = [...S.doc.rings, geo.r].reduce((a, r) => a + Math.abs(area(r)) / 1e4, 0); if (ha > 2000) { toast(`That makes ${fmt(ha)} ha. The tool takes up to 2,000 ha.`, { kind: 'error' }); return map.paint(); } S.doc.rings.push(geo.r); changed('boundary'); choose('b:' + (S.doc.rings.length - 1)); emit('ring'); if (!S.doc.grid) toast('Now place the grid connection, where the farm meets the network.', { action: 'Place it', run: () => start('grid') }); return; }
  if (kind === 'keep') { const k = { id: newId('k'), r: geo.r, on: true }; S.doc.keep.push(k); changed('keep'); choose(k.id); return; } addWork(kind === 'strip' ? 'road' : kind, geo);
}

/* ── Snapping ── */
const alt = e => !!(e && e.altKey);
function snapDraw(p, e) {
  if (alt(e) || S.view !== 'map' && S.view !== 'earth' && S.view !== 'plan') return pt(p); const how = $('#mapSnap').value, tol = 11 / map.k; if (how === 'off') return pt(p); let best = null, d = tol; const all = [...S.doc.rings, ...S.doc.keep.map(k => k.r), ...S.doc.works.map(w => w.r || w.line), ...S.doc.parts.filter(q => q.line).map(q => q.line), tool.pts || []]; for (const r of all) for (const q of r) { const e2 = Math.hypot(q[0] - p[0], q[1] - p[1]); if (e2 < d) { d = e2; best = q; } } if (tool.kind === 'cable') { for (const s of [...(S.fig ? S.fig.stations : []), ...(S.doc.grid ? [S.doc.grid] : [])]) { const e2 = Math.hypot(s.x - p[0], s.y - p[1]); if (e2 < Math.max(d, 25)) { d = e2; best = [s.x, s.y]; } } } if (best) return best.slice();
  const l = tool.pts && tool.pts[tool.pts.length - 1]; if (how === 'square' && l) { const m = tool.pts[tool.pts.length - 2], base = m ? Math.atan2(l[1] - m[1], l[0] - m[0]) : 0, a = Math.atan2(p[1] - l[1], p[0] - l[0]), q = base + Math.round((a - base) / (Math.PI / 2)) * (Math.PI / 2), L = Math.hypot(p[0] - l[0], p[1] - l[1]) * Math.cos(a - q); return pt([l[0] + L * Math.cos(q), l[1] + L * Math.sin(q)]); } return pt(p);
}
/* A part finds the rows beside it: a table its column and line, a station the middle of a strip. */
export function snapPart(it, x, y, e) {
  const how = $('#planSnap').value; if (alt(e) || how === 'off') return [x, y]; if (how === '1' || how === '5') { const s = +how; return [Math.round(x / s) * s, Math.round(y / s) * s]; }
  const n = tableNet(), tol = Math.min(6, 14 / map.k); if (it.kind === 'battery' && S.fig) { const w = sizeOf(it, S.job); let b = null, d = Math.max(12, tol); for (const s of S.fig.stations) for (const q of [1, -1]) { const X = s.x + q * ((s.padW + w[0]) / 2 + 3), m = Math.hypot(X - x, s.y - y); if (m < d) { d = m; b = [X, s.y]; } } if (b) return b; }
  if (!n || !S.fig) return [x, y]; const T = n.T, p = S.pick.pitch || S.fig.pitch, fx = S.pick.mount === 'fixed', R = S.job.roads, L = S.job.D.table.L; let bx = x, by = y, dx = tol, dy = tol; const step = isTable(it.kind) ? 1 : 0.5;
  for (const i of n.near(x, y)) { if (T.turn[i]) continue; for (const k of [0, -1, 1, -0.5, 0.5]) { if (Math.abs(k) < 1 && k && step === 1) continue; const u = (fx ? T.y[i] : T.x[i]) + k * p, m = Math.abs(u - (fx ? y : x)); if (fx ? m < dy : m < dx) { if (fx) { dy = m; by = u; } else { dx = m; bx = u; } } } for (const k of [0, L + R.gap, -L - R.gap, L + R.road, -L - R.road]) { const v = (fx ? T.x[i] : T.y[i]) + k, m = Math.abs(v - (fx ? x : y)); if (fx ? m < dx : m < dy) { if (fx) { dx = m; bx = v; } else { dy = m; by = v; } } } } return [bx, by];
}

/* ── The pointer ── */
const grabbed = q => { const it = S.sel.size === 1 && item([...S.sel][0]); if (!it) return null; let b = null, d = 13; for (const h of handles(it)) { const m = Math.hypot(h.x - q[0], h.y - q[1]); if (m < d - (h.kind === 'mid' ? 3 : 0)) { d = m; b = h; } } return b && { ...b, it }; };
export const handlers = {
  down(q, p, e) {
    tip(''); if (tool.mode === 'point') return true; if (tool.mode === 'draw') { if (!tool.pts.length) ground(); tool.press = snapDraw(p, e); return true; }
    const h = grabbed(q); if (h) { if (h.kind === 'mid') { insert(h.it, h.i, pt(p)); grip = { kind: 'vertex', it: item(h.it.id), i: h.i, fresh: true }; } else grip = h; if (grip.kind === 'vertex') live.vertex = { id: grip.it.id, i: grip.i }; grip.from = p; return true; }
    const tol = (e.pointerType === 'touch' ? 14 : 7) / map.k, id = hit(p[0], p[1], tol, S.view); grip = { kind: 'press', id, from: p }; if (e.shiftKey && !id && S.view === 'plan') { grip = { kind: 'box', from: p }; return true; }
    if (!id) return false; const it = item(id); grip.it = it; const fixed = !it || it.type === 'found' || it.type === 'circuit' || (it.type === 'ring' && (it.kind === 'boundary' || !S.sel.has(id))) || (it.type === 'work' && S.sel.size && !S.sel.has(id)) || (e.pointerType === 'touch' && !S.sel.has(id)); return !fixed;
  },
  move(q, p, e) {
    if (tool.mode === 'draw') { if (tool.shape === 'area' || tool.kind === 'drain') { if (!tool.pts.length) { tool.box = [tool.press, snapDraw(p, e)]; preview(p, e); } } return; } if (tool.mode === 'point') return handlers.hover(q, p, e); if (!grip) return;
    if (grip.kind === 'press') { if (!S.sel.has(grip.id)) choose(grip.id, e.shiftKey); grip = { ...grip, kind: 'drag', it: item(grip.id) }; }
    if (grip.kind === 'drag') { let dx = p[0] - grip.from[0], dy = p[1] - grip.from[1]; if (S.sel.size === 1 && grip.it.type === 'part' && !grip.it.line) { const s = snapPart(grip.it, grip.it.x + dx, grip.it.y + dy, e); dx = s[0] - grip.it.x; dy = s[1] - grip.it.y; } if (e.shiftKey && Math.abs(dx) + Math.abs(dy) > 0) { if (Math.abs(dx) > Math.abs(dy)) dy = 0; else dx = 0; } live.move = [r2(dx), r2(dy)]; tip(`<b>${esc(S.sel.size > 1 ? `${S.sel.size} chosen` : grip.it.name)}</b><span>${fmt(dx, 1)} m east, ${fmt(dy, 1)} m north${grip.it.lock ? '. Locked' : ''}</span>`, q); map.paint(); }
    if (grip.kind === 'vertex') { const v = snapVertex(p, e, grip), g = grip.it, r = (g.type === 'ring' ? g.r : g.ref.r || g.ref.line).slice(); r[grip.i] = v; if (g.type === 'ring' && g.kind === 'boundary') S.doc.rings[g.i] = r; else if (g.ref.r) g.ref.r = r; else g.ref.line = r; grip.it = item(g.id); grip.moved = true; const a = r[(grip.i + r.length - 1) % r.length], b = r[(grip.i + 1) % r.length]; tip(`<b>${fmt(Math.hypot(v[0] - a[0], v[1] - a[1]), 1)} m, ${fmt(Math.hypot(b[0] - v[0], b[1] - v[1]), 1)} m</b><span>to the next corners</span>`, q); map.paint(); }
    if (grip.kind === 'turn') { const it = grip.it; let a = Math.atan2(p[0] - it.x, p[1] - it.y) * 180 / Math.PI; const s = alt(e) ? 1 : 5; a = (Math.round(a / s) * s + 360) % 360; grip.to = a; tip(`<b>${a}°</b><span>from north</span>`, q); live.paint = c => { map.path([rect(it.x, it.y, ...sizes(it), a)]); c.lineWidth = 2; c.strokeStyle = ink('--fk-land-c'); c.stroke(); }; map.paint(); }
    if (grip.kind === 'size') { const it = grip.it, o = rect(it.x, it.y, ...sizes(it), it.turn || 0), far = o[(grip.i + 2) % 4], t = (it.turn || 0) * Math.PI / 180, u = p[0] - far[0], v = p[1] - far[1], s = alt(e) ? 0.1 : 0.5, sn = z => Math.round(z / s) * s, w = u * Math.cos(t) - v * Math.sin(t), l = u * Math.sin(t) + v * Math.cos(t), W = Math.max(2, Math.abs(sn(w))), L = Math.max(2, Math.abs(sn(l))), cx = far[0] + (Math.sign(w) * W * Math.cos(t) + Math.sign(l) * L * Math.sin(t)) / 2, cy = far[1] + (-Math.sign(w) * W * Math.sin(t) + Math.sign(l) * L * Math.cos(t)) / 2; grip.to = { W, L, x: r2(cx), y: r2(cy) }; tip(`<b>${fmt(W, 1)} × ${fmt(L, 1)} m</b>`, q); live.paint = c => { map.path([rect(cx, cy, W, L, it.turn || 0)]); c.lineWidth = 2; c.strokeStyle = ink('--fk-land-c'); c.stroke(); }; map.paint(); }
    if (grip.kind === 'box') { grip.to = p; live.paint = c => { const a = map.to(...grip.from), b = map.to(...p); c.fillStyle = 'rgba(80,130,220,.12)'; c.strokeStyle = ink('--fk-land-c'); c.lineWidth = 1.2; c.beginPath(); c.rect(a[0], a[1], b[0] - a[0], b[1] - a[1]); c.fill(); c.stroke(); }; map.paint(); }
  },
  up(q, p, e, moved, how) {
    if (tool.mode === 'point') { if (moved && e.pointerType !== 'touch') return; const k = tool.kind; ground(); const s = k === 'grid' ? pt(p) : snapPart({ kind: k, ...(PART[k].make ? PART[k].make(S) : {}) }, p[0], p[1], e); stop(true); addPart(k, s[0], s[1]); if (k === 'grid') emit('ring'); return; }
    if (tool.mode === 'draw') { if (tool.box && moved) { const [a, b] = tool.box; tool.box = null; if (Math.abs(a[0] - b[0]) * map.k > 6 && Math.abs(a[1] - b[1]) * map.k > 6) { tool.shape = 'area'; tool.pts = [a, [b[0], a[1]], b, [a[0], b[1]]]; return finish(); } } const v = snapDraw(p, e), f = tool.pts[0]; if (tool.shape === 'area' && tool.pts.length > 2 && Math.hypot(v[0] - f[0], v[1] - f[1]) * map.k < 12) return finish(); if (tool.pts.length && Math.hypot(v[0] - tool.pts[tool.pts.length - 1][0], v[1] - tool.pts[tool.pts.length - 1][1]) * map.k < 3) return; tool.pts.push(v); preview(p, e); map.paint(); return; }
    const g = grip; grip = null; tip(''); live.paint = live.measure ? c => drawMeasure(c, live.measure) : null; if (!g) return;
    if (g.kind === 'drag') { const m = live.move; live.move = null; if (m) move([...S.sel], ...m); map.paint(); return; }
    if (g.kind === 'press' && !moved) { choose(g.id, e.shiftKey); if (!g.id) { live.vertex = null; live.measure = null; live.paint = null; } map.paint(); return; }
    if (g.kind === 'vertex') { if (g.moved || g.fresh) { const r = item(g.it.id), s = r.type === 'ring' ? r.r : r.ref.r; if (s && crossing(s)) { toast('Two lines cross there, so the corner went back.', { kind: 'warn' }); emit('back'); } else { changed('vertex'); if (r.kind === 'boundary') emit('ring'); } } map.paint(); return; }
    if (g.kind === 'turn' && g.to != null) return patch(g.it.id, { turn: g.to }, 'turn'); if (g.kind === 'size' && g.to) { const [w, l] = PART[g.it.kind].resize; return patch(g.it.id, { [w]: r2(g.to.W), [l]: r2(g.to.L), x: g.to.x, y: g.to.y }, 'size'); }
    if (g.kind === 'box' && g.to) { const l = within(g.from, g.to); choose([...S.sel, ...l.filter(i => !S.sel.has(i))]); if (l.length) toast(`${l.length} chosen`); map.paint(); }
  },
  cancel() { grip = null; live.move = null; live.paint = null; tip(''); if (tool.box) tool.box = null; map.paint(); },
  dbl(q, p) { if (tool.mode === 'draw') return finish(); const id = hit(p[0], p[1], 7 / map.k, S.view); if (id) { choose(id); emit('tab', 'design'); } },
  hover(q, p, e) {
    emit('at', p); const h = map.host.classList; if (tool.mode === 'draw') return preview(p, e); if (tool.mode === 'point') { if (e.pointerType === 'touch') return; ghost(tool.kind, q, p, e); return; }
    const g = grabbed(q); h.toggle('is-grip', !!g && g.kind !== 'turn'); h.toggle('is-turn', !!g && g.kind === 'turn'); if (g) return tip(''); const id = hit(p[0], p[1], 6 / map.k, S.view), it = id && !(id[0] === 'b') && item(id); h.toggle('is-over', !!it && it.type === 'part' && !it.lock); if (!it) return tip(''); const f = it.type === 'part' ? PART[it.kind].facts(it, S).slice(0, 2).map(r => `${r[0]}: ${r[1]}`).join('<br>') : it.type === 'circuit' ? `${fmt(it.stations.length)} stations, ${fmt(it.mw, 0)} MW, ${fmt(it.length / 1000, 2)} km` : it.type === 'found' ? esc(S.doc.off.includes(it.id.slice(2)) ? 'Not kept clear' : 'Kept clear') : ''; tip(`<b>${esc(it.name || FOUND[it.kind] || '')}${it.lock ? ', locked' : ''}</b>${f ? `<span>${f}</span>` : ''}`, q);
  },
  leave() { tip(''); emit('at', null); if (tool.mode === 'point') { live.paint = null; map.paint(); } },
  moved() { emit('at', undefined); }
};
export const FOUND = { power: 'Power line', road: 'Road', rail: 'Railway', water: 'Water', trees: 'Trees and scrub', reserve: 'Nature reserve', building: 'Building', built: 'Houses or works' };
function snapVertex(p, e, g) { if (alt(e) || $('#mapSnap').value === 'off') return pt(p); let b = null, d = 10 / map.k; for (const r of [...S.doc.rings, ...S.doc.keep.map(k => k.r)]) for (const q of r) { const m = Math.hypot(q[0] - p[0], q[1] - p[1]); if (m < d && m > 1e-9 && r[g.i] !== q) { d = m; b = q; } } return b ? b.slice() : pt(p); }
function insert(it, i, p) { const r = (it.type === 'ring' ? it.r : it.ref.r || it.ref.line).slice(); r.splice(i, 0, p); if (it.type === 'ring' && it.kind === 'boundary') S.doc.rings[it.i] = r; else if (it.ref.r) it.ref.r = r; else it.ref.line = r; }
function preview(p, e) {
  const t = tool, v = snapDraw(p, e), col = t.kind === 'boundary' || t.kind === 'measure' ? '--fk-land-c' : t.kind === 'keep' ? '--fk-no-c' : t.kind === 'decide' || t.kind === 'lock' ? '--fk-good' : t.kind === 'cable' ? '--fk-grid-c' : '--fk-earth-c';
  live.paint = c => { c.strokeStyle = ink(col); c.lineWidth = 2.2; if (t.box) { const [a, b] = t.box; map.path([[a, [b[0], a[1]], b, [a[0], b[1]]]]); c.stroke(); const q = map.to((a[0] + b[0]) / 2, Math.max(a[1], b[1])); map.label(`${fmt(Math.abs(a[0] - b[0]), 1)} × ${fmt(Math.abs(a[1] - b[1]), 1)} m`, q[0], q[1] - 12, { size: 12 }); return; } const l = [...t.pts, v]; map.path([l], false); c.stroke(); if (t.shape === 'area' && l.length > 2) { c.setLineDash([4, 5]); map.path([[l[l.length - 1], l[0]]], false); c.stroke(); c.setLineDash([]); } for (const q of t.pts) { const s = map.to(...q); c.beginPath(); c.arc(s[0], s[1], 4.5, 0, 7); c.fillStyle = ink('--fk-paper'); c.fill(); c.stroke(); } };
  const a = t.pts[t.pts.length - 1]; if (a && !t.box && e && e.pointerType !== 'touch') { const L = Math.hypot(v[0] - a[0], v[1] - a[1]), sum = t.kind === 'measure' && t.pts.length > 1 ? t.pts.reduce((s, q, i) => i ? s + Math.hypot(q[0] - t.pts[i - 1][0], q[1] - t.pts[i - 1][1]) : 0, L) : 0; tip(`<b>${fmt(L, 1)} m</b><span>${bearingText(bearing(a, v))}${sum ? `, ${fmt(sum, 1)} m in all` : ''}</span>`, map.to(...v)); } map.paint();
}
function drawMeasure(c, l) { if (!l) return; c.strokeStyle = ink('--fk-land-c'); c.lineWidth = 2; map.path([l], false); c.stroke(); for (let i = 1; i < l.length; i++) { const a = map.to(...l[i - 1]), b = map.to(...l[i]); map.label(fmt(Math.hypot(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1]), 1) + ' m', (a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - 10, { size: 12, color: ink('--fk-land-c') }); } }
/* The outline of a part before it is let go. */
export function ghost(kind, q, p, e) {
  const def = PART[kind], it = { kind, ...(def && def.make ? def.make(S) : {}) }, s = kind === 'grid' ? p : snapPart(it, p[0], p[1], e), sz = def.line ? [60, 6] : sizeOf(it, S.job), m = Math.max(...sz) * map.k < 12; live.paint = c => { map.path([rect(s[0], s[1], m ? 12 / map.k : sz[0], m ? 12 / map.k : sz[1])]); c.fillStyle = 'rgba(80,130,220,.18)'; c.fill(); c.strokeStyle = ink('--fk-land-c'); c.lineWidth = 1.8; c.setLineDash([5, 4]); c.stroke(); c.setLineDash([]); }; const B = S.job.battery; tip(`<b>${esc(def.name)}</b><span>${def.battery ? `${it.mw} MW, ${it.mwh} MWh, US$${fmt((it.mwh * B.energy + it.mw * B.power) / 1000, 1)}M` : fmt(sz[0], 1) + ' × ' + fmt(sz[1], 1) + ' m'}</span>`, q); map.paint(); return s;
}

/* ── The keys ── */
export function keys(actions) {
  document.addEventListener('keydown', e => {
    const f = e.target, typing = f && (/^(INPUT|TEXTAREA|SELECT)$/.test(f.tagName) && f.type !== 'checkbox'); const ctrl = e.ctrlKey || e.metaKey, k = e.key.toLowerCase(); if (document.querySelector('.fk-overlay:not([hidden]):not(.is-side)')) return;
    if (ctrl && k === 'z' && !typing) { e.preventDefault(); return e.shiftKey ? actions.redo() : actions.undo(); } if (ctrl && k === 'y' && !typing) { e.preventDefault(); return actions.redo(); } if (ctrl && k === 's') { e.preventDefault(); return actions.save(); } if (typing) return;
    if (e.key === 'Escape') { if (tool.mode !== 'select') return stop(); live.measure = null; live.paint = null; live.vertex = null; choose(null); map.paint(); return; } if (e.key === 'Enter' && tool.mode === 'draw') { e.preventDefault(); return finish(); } if (e.key === 'Backspace' && tool.mode === 'draw' && tool.pts.length) { e.preventDefault(); tool.pts.pop(); return map.paint(); }
    if (ctrl && k === 'd') { e.preventDefault(); return copy([...S.sel]); } if (ctrl || e.altKey) return; const ids = [...S.sel];
    if (e.key === 'Delete' || e.key === 'Backspace') { if (!ids.length) return; e.preventDefault(); const v = live.vertex; if (v && ids[0] === v.id) { const it = item(v.id), r = it && (it.type === 'ring' ? it.r : it.ref.r || it.ref.line); if (r && r.length > (it.line || (it.ref && it.ref.line) ? 2 : 3)) { const n = r.filter((_, i) => i !== v.i); live.vertex = null; if (it.type === 'ring' && it.kind === 'boundary') { S.doc.rings[it.i] = n; changed('vertex'); emit('ring'); } else patch(v.id, it.ref.r ? { r: n } : { line: n }, 'vertex'); return map.paint(); } } return remove(ids); }
    if (/^Arrow/.test(e.key) && ids.length && !(f.closest && f.closest('[role=tablist], .seg-group, .fk-menu'))) { e.preventDefault(); const s = e.shiftKey ? 10 : 1, d = { ArrowLeft: [-s, 0], ArrowRight: [s, 0], ArrowUp: [0, s], ArrowDown: [0, -s] }[e.key]; return move(ids, ...d); }
    if (k === 'r' && ids.length) return turn(ids, e.shiftKey ? -15 : 90); if (k === 'l' && ids.length) { const all = ids.every(i => (item(i) || {}).lock); return lock(ids, !all); } if (k === 'f') return actions.fit(); if (/^[1-5]$/.test(k)) return actions.view(['map', 'plan', 'earth', 'sec', '3d'][+k - 1]);
  });
}
