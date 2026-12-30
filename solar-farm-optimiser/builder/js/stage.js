/* Solar Farm Site Optimiser: the drawing on screen, for the Map, Plan and Earthworks views.
 * Everything is in metres on the land's plane. What is slow to trace is traced once for an
 * answer and kept as a path, so panning and zooming only paint. */
import { S, on } from './state.js';
import { SiteMap, cssInk, alpha, isDark } from '../../../farm-kit/site-map.js';
import { $, fmt } from '../../../farm-kit/builder-shell.js';
import { contours, heightAt, slopeAt } from '../../../farm-kit/heights.js';
import { outline as workOutline } from '../../../farm-kit/earthworks.js';
import { box, area, centroid, rect, WHY } from '../../../farm-kit/land.js';
import { PART, GROUPS } from './parts/index.js';
import { item, outline, sizes, tableSize, tableNet } from './items.js';
import { isTable, isStation, outlineOf, sizeOf, batterySize } from '../../sf-layout.js';

export const CIRCUIT = ['#d2691e', '#2878c8', '#2f9a68', '#8a56c6', '#c23b6b', '#0e8f9e', '#a07b12', '#5b6b86'];
const WHEEL = ['#4c7fd1', '#d9803a', '#3a9d74', '#a263c9', '#c94f6d', '#2b97a8', '#b08a1e', '#6d7f9d', '#7ba33a', '#d06fb0'];
export const CUTS = ['#fbe0c8', '#f6bf92', '#ec9355', '#d9691f', '#a8480d', '#74300a'], FILLS = ['#d5e7f8', '#a5cbee', '#6ba6dd', '#2f7fc9', '#155a9c', '#0b3b6b'], BANDS = [0.02, 0.1, 0.2, 0.3, 0.5, 1];
/* On dark paper the scale runs the other way, so the deepest digging is still what stands out. */
const NIGHT = [['#4a3626', '#7a4f2c', '#b06a30', '#e08a3c', '#f7b26a', '#ffd9ad'], ['#24405c', '#2f5f8e', '#3f83c4', '#64aeea', '#9ccffa', '#d3ecff']], shades = () => isDark() ? NIGHT : [CUTS, FILLS];
const SHADE = ['#1d6fb8', '#7fb2dd', '#d8dde4', '#f1b98a', '#d9742c', '#a33d12'], POSTS = ['#cfe2f6', '#8fbbe6', '#4b8fd4', '#1f66b0', '#0c417b'];
export const ink = n => cssInk(n), groupInk = kind => cssInk((GROUPS.find(g => g.key === PART[kind].group) || {}).c || '--fk-ink');
export let map = null; export const live = { move: null, draw: null, over: null, ghost: null, marquee: null, vertex: null, measure: null }; // what a tool is doing right now
export function mount(host, handlers) { map = new SiteMap(host, { ...handlers, draw }); on('fig land change sel data restored', () => map.paint()); return map; }

/* ── Paths kept for an answer ── */
const memo = new WeakMap(); const kept = (o, k, make) => { if (!memo.has(o)) memo.set(o, new Map()); const m = memo.get(o); if (!m.has(k)) m.set(k, make()); return m.get(k); };
const trace = (p, r, shut = true) => { r.forEach((q, i) => i ? p.lineTo(q[0], q[1]) : p.moveTo(q[0], q[1])); if (shut) p.closePath(); };
export const colourBy = () => $('#planColour').value;
/* Tables by colour: key → { path, ink, name }. */
function tables(fig, by) {
  return kept(fig, 'tables' + by + S.pick.mount, () => {
    const T = fig.T, [w, l] = tableSize(), out = new Map(), odd = new Map((T.kinds || []).map(k => [k[0], k])), add = (key, i) => { if (!out.has(key)) out.set(key, { path: new Path2D(), n: 0 }); const o = out.get(key); o.n++; const k = odd.get(i), s = k ? sizeOf({ kind: k[1], tilt: k[2] }, S.job) : [w, l]; if (T.turn[i]) trace(o.path, rect(T.x[i], T.y[i], s[0], s[1], T.turn[i])); else o.path.rect(T.x[i] - s[0] / 2, T.y[i] - s[1] / 2, s[0], s[1]); };
    const np = T.np, gap = S.job.P.gap; for (let i = 0; i < T.n; i++) { let k = 0; if (by === 'station') k = T.own[i]; else if (by === 'circuit') { const s = fig.stations[T.own[i]]; k = s && s.circuit ? +s.circuit.slice(1) - 1 : -1; } else if (by === 'shade') { const e = T.e[i]; k = e > 0.01 ? 0 : e > 0.002 ? 1 : e > -0.002 ? 2 : e > -0.01 ? 3 : e > -0.025 ? 4 : 5; } else if (by === 'post') { let h = 0; for (let q = 0; q < np; q++) h = Math.max(h, T.c[i] + T.a[i] * (q - (np - 1) / 2) * gap - T.g1[i * np + q]); const { lo, hi } = S.job.P; k = Math.max(0, Math.min(4, Math.floor((h - lo) / Math.max(0.01, hi - lo) * 5))); } add(k, i); }
    return new Map([...out].sort((a, b) => a[0] - b[0]));
  });
}
const tableInk = (by, k) => by === 'station' ? k < 0 ? '#888' : WHEEL[k % WHEEL.length] : by === 'circuit' ? k < 0 ? '#888' : CIRCUIT[k % CIRCUIT.length] : by === 'shade' ? SHADE[k] : by === 'post' ? POSTS[k] : ink('--fk-panel-c');
const maskOf = land => kept(land, 'mask', () => { const v = Object.assign(document.createElement('canvas'), { width: land.W, height: land.H }), c = v.getContext('2d'), d = c.createImageData(land.W, land.H); for (let i = 0; i < land.why.length; i++) if (land.why[i] >= WHY.steep) d.data[4 * i + 3] = 255; c.putImageData(d, 0, 0); return v; });
const edgeOf = land => kept(land, 'edge', () => { const z = Float32Array.from(land.why, v => v === WHY.out || v === WHY.edge ? 0.5 : 1.5), p = new Path2D(); for (const l of contours({ x0: land.x0 + land.cell / 2, y0: land.y0 + land.cell / 2, cell: land.cell, W: land.W, H: land.H, z }, 1)) for (const q of l.lines) { if (q.length < 14) continue; trace(p, q.filter((_, i) => i % 3 === 0 || i === q.length - 1), false); } return p; });
export function linesOf(g, every, z, win, skip) { const major = every * 5, thin = new Path2D(), bold = new Path2D(), labels = []; for (const c of contours(g, every, z || g.z, win, skip || 1)) { const m = Math.abs(c.level / major - Math.round(c.level / major)) < 1e-6; for (const l of c.lines) { trace(m ? bold : thin, l, false); if (l.length > 16) { const k = l.length >> 1, a = l[Math.max(0, k - 3)], b = l[Math.min(l.length - 1, k + 3)]; labels.push({ x: l[k][0], y: l[k][1], turn: Math.atan2(-(b[1] - a[1]), b[0] - a[0]), text: fmt(c.level, every < 0.5 ? 2 : every < 1 ? 1 : 0), m, n: l.length }); } } } return { thin, bold, labels }; }
/* Contours a view can carry: about a dozen across what is on show. */
export function every(view) {
  const pick = $('#earthEvery').value; if (view === 'earth' && pick !== 'auto') return +pick; if (!S.h) return 1; const v = map.view(), g = S.h; let lo = Infinity, hi = -Infinity; const b = [Math.max(v[0], g.x0), Math.max(v[1], g.y0), Math.min(v[2], g.x0 + g.W * g.cell), Math.min(v[3], g.y0 + g.H * g.cell)]; if (b[2] <= b[0] || b[3] <= b[1]) return 1; for (let i = 0; i <= 14; i++) for (let j = 0; j <= 14; j++) { const z = heightAt(g, b[0] + (b[2] - b[0]) * i / 14, b[1] + (b[3] - b[1]) * j / 14); lo = Math.min(lo, z); hi = Math.max(hi, z); }
  const want = (hi - lo) / 14; return [0.25, 0.5, 1, 2, 5, 10, 20, 50].find(s => s >= want) || 50;
}

/* ── Painting ── */
let c = null; const px = n => n / map.k;
function plane() { const [mx, my] = map.mid(), k = map.k, r = map.r; c.setTransform(r * k, 0, 0, -r * k, r * (mx - map.x * k), r * (my + map.y * k)); }
const flat = () => c.setTransform(map.r, 0, 0, map.r, 0, 0);
function line(path, color, w, dash) { c.strokeStyle = color; c.lineWidth = px(w); c.setLineDash(dash ? dash.map(px) : []); c.stroke(path); c.setLineDash([]); }
const ringPath = (r, shut) => { const p = new Path2D(); trace(p, r, shut); return p; };

function draw(cx) {
  if (!map) return;
  c = cx; const v = S.view, d = S.doc; c.lineJoin = 'round'; c.lineCap = 'butt';
  if (v === 'map') { c.fillStyle = isDark() ? '#1a2234' : '#eef0ea'; c.fillRect(0, 0, map.w, map.h); if (S.P) map.tiles(S.P); flat(); } else { c.fillStyle = ink('--fk-paper'); c.fillRect(0, 0, map.w, map.h); }
  if (S.P) { if (v === 'earth') earth(); else { if (v === 'plan') relief(); clearGround(v); land(v); if (v === 'plan') layout(); if (v === 'map') { found(); if (S.fig && S.fig.T.n) ghostLayout(); } gridAndParts(v); works(v); } marks(v); }
  live.paint && live.paint(c, map); flat();
}
function relief() { if (!S.h) return; const e = every('plan'), l = kept(S.h, 'lines' + e, () => linesOf(S.h, e)); plane(); line(l.thin, ink('--fk-hair'), 0.8); line(l.bold, ink('--fk-faint'), 1); flat(); names(l, ink('--fk-faint'), 1); }
/* Contour names along their lines, a few at a time and never on top of each other. */
function names(l, color, bold) { const put = []; for (const t of l.labels.slice().sort((a, b) => (b.m - a.m) || b.n - a.n)) { if (put.length > 26) break; if (bold && !t.m) continue; const p = map.to(t.x, t.y); if (p[0] < 20 || p[1] < 20 || p[0] > map.w - 20 || p[1] > map.h - 20 || put.some(q => Math.hypot(q[0] - p[0], q[1] - p[1]) < 130) || t.n * S.h.cell * map.k < 60) continue; let a = t.turn; if (a > Math.PI / 2) a -= Math.PI; if (a < -Math.PI / 2) a += Math.PI; put.push(p); map.label(t.text, p[0], p[1], { size: 10, weight: 500, color, turn: a }); } }
let tmp = null; function clearGround(v) {
  const l = S.land; if (!l || !S.doc.rings.length) return; if (!tmp) tmp = document.createElement('canvas'); if (tmp.width !== map.cv.width || tmp.height !== map.cv.height) { tmp.width = map.cv.width; tmp.height = map.cv.height; } const t = tmp.getContext('2d'), keep = c; t.setTransform(1, 0, 0, 1, 0, 0); t.globalCompositeOperation = 'source-over'; t.clearRect(0, 0, tmp.width, tmp.height); c = t; plane(); t.imageSmoothingEnabled = map.k * l.cell < 1.5; t.drawImage(maskOf(l), l.x0, l.y0, l.W * l.cell, l.H * l.cell);
  t.setTransform(1, 0, 0, 1, 0, 0); t.globalCompositeOperation = 'source-in'; const red = ink('--fk-no-c'); t.setTransform(map.r, 0, 0, map.r, 0, 0); t.fillStyle = map.hatch(alpha(red, v === 'map' ? 0.75 : 0.32), 8, alpha(red, v === 'map' ? 0.12 : 0.05), v === 'map' ? 1.4 : 1); t.fillRect(0, 0, map.w, map.h); c = keep; c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(tmp, 0, 0); flat();
}
function land(v) {
  const d = S.doc; plane(); if (S.land && d.rings.length) line(edgeOf(S.land), v === 'map' ? ink('--fk-land-c') : ink('--fk-soft'), 1.1, [5, 5]);
  d.rings.forEach((r, i) => { const p = ringPath(r); if (v === 'map') { c.fillStyle = alpha(ink('--fk-land-c'), 0.05); c.fill(p); line(p, ink('--fk-paper'), 5); line(p, ink('--fk-land-c'), S.sel.has('b:' + i) ? 3.4 : 2.6); } else line(p, ink('--fk-ink'), 1.7, [16, 4, 2, 4, 2, 4]); });
  if (v === 'map') d.keep.forEach(k => { const p = ringPath(k.r); line(p, alpha(ink('--fk-no-c'), k.on === false ? 0.4 : 1), S.sel.has(k.id) ? 2.6 : 1.4, k.on === false ? [4, 4] : null); }); flat();
}
const FOUND = { power: '#b4500f', road: '#8d8674', rail: '#5b6680', water: '#2f7fc9', trees: '#3c8a4f', reserve: '#3c8a4f', building: '#7a4bb8', built: '#8d6b4a' };
function found() { const d = S.doc; plane(); for (const f of d.found) { const off = d.off.includes(f.id) || d.offKinds.includes(f.k), p = kept(f, 'p', () => { const q = new Path2D(); f.r.forEach(r => trace(q, r, !f.line)); return q; }), on = S.sel.has('f:' + f.id); if (f.k === 'power') { line(p, alpha(FOUND.power, off ? 0.4 : 0.95), on ? 3 : 1.6, [10, 3, 2, 3]); } else line(p, alpha(FOUND[f.k], off ? 0.3 : 0.75), on ? 3 : 1.1, off ? [4, 4] : null); } flat(); }
function ghostLayout() { plane(); for (const g of tables(S.fig, 'part').values()) { c.fillStyle = alpha(ink('--fk-panel-c'), 0.35); c.fill(g.path); } for (const s of S.fig.stations) { c.fillStyle = alpha(ink('--fk-inv-c'), 0.6); c.fill(ringPath(rect(s.x, s.y, s.padW, s.padL, s.turn || 0))); } flat(); }

function layout() {
  const f = S.fig; if (!f) return; const by = colourBy(), w = tableSize(), thin = map.k * Math.min(...w) > 3; plane();
  for (const [k, g] of tables(f, by)) { const col = tableInk(by, k); c.fillStyle = by === 'part' ? alpha(col, thin ? 0.2 : 0.62) : alpha(col, thin ? 0.6 : 0.85); c.fill(g.path); if (thin) line(g.path, by === 'part' ? col : ink('--fk-soft'), 1); }
  if (map.k > 7) { const T = f.T, n = tableNet(), v = map.view(), p = new Path2D(), [tw, tl] = w, fx = S.pick.mount === 'fixed'; let k = 0; for (let i = 0; i < T.n && k < 220; i++) { if (T.turn[i] || T.x[i] < v[0] - tw || T.x[i] > v[2] + tw || T.y[i] < v[1] - tl || T.y[i] > v[3] + tl) continue; k++; const m = Math.round((fx ? tw : tl) / 2.3); for (let q = 1; q < m; q++) { const t = -0.5 + q / m; if (fx) { p.moveTo(T.x[i] + t * tw, T.y[i] - tl / 2); p.lineTo(T.x[i] + t * tw, T.y[i] + tl / 2); } else { p.moveTo(T.x[i] - tw / 2, T.y[i] + t * tl); p.lineTo(T.x[i] + tw / 2, T.y[i] + t * tl); } } if (!fx) { p.moveTo(T.x[i], T.y[i] - tl / 2); p.lineTo(T.x[i], T.y[i] + tl / 2); } } line(p, alpha(ink('--fk-panel-c'), 0.45), 0.7); }
  if (f.strings) { const p = new Path2D(), big = Math.max(0.5, px(1.6)); for (const s of f.strings.list) p.rect(s.x - big, s.y - big * 0.8, 2 * big, 1.6 * big); c.fillStyle = ink('--fk-inv-c'); c.fill(p); }
  cables(); stations(); flat();
}
export function cables(w = 2) { const f = S.fig; plane(); f.circuits.forEach((q, i) => { const on = S.sel.has('c:' + q.id), col = CIRCUIT[i % CIRCUIT.length]; for (const s of q.segs) if (s.pts) { const p = ringPath(s.pts, false); line(p, ink('--fk-paper'), w + 2.4); line(p, col, (on ? w + 1.6 : w) * (s.size && s.size.mm2 >= 500 ? 1.35 : s.size && s.size.mm2 >= 240 ? 1.1 : 0.9)); } }); if (f.feeder) { const p = ringPath(f.feeder.pts, false); line(p, ink('--fk-paper'), 5.5); line(p, ink('--fk-grid-c'), 3); } }
function stations() { const f = S.fig; for (const s of f.stations) { part({ ...s, kind: s.kind }, s.hand && (S.doc.parts.find(p => p.id === s.id) || {}).lock); if (s.bat) part({ kind: 'battery', ...s.bat, w: undefined }, false, [s.bat.w, s.bat.l]); } }
/* One part from its own plan. */
export function part(p, locked, sz) {
  const def = PART[p.kind], sh = sz || sizeOf(p, S.job), col = groupInk(p.kind), small = Math.max(...sh) * map.k < 14; c.save(); plane(); c.translate(p.x, p.y); c.rotate(-(p.turn || 0) * Math.PI / 180);
  if (small) { const q = Math.max(sh[0], px(7)), r = Math.max(sh[1], px(7)); c.fillStyle = alpha(col, 0.85); c.fillRect(-q / 2, -r / 2, q, r); c.restore(); return; }
  for (const s of def.shape(p, sh, S.job)) {
    const st = s[s.length - 1], path = new Path2D(); if (s[0] === 'r') path.rect(s[1], s[2], s[3], s[4]); else if (s[0] === 'c') path.arc(s[1], s[2], s[3], 0, 7); else trace(path, s[1], s[0] === 'p'); if (st === 'thin' && map.k < 5) continue; const pad = st === 'pad';
    if (s[0] !== 'l') { c.fillStyle = pad ? isDark() ? '#3a3426' : '#fbf3dc' : alpha(col, isTable(p.kind) || p.kind === 'block' ? 0.2 : 0.16); if (st !== 'thin') { if (!pad && !isTable(p.kind) && p.kind !== 'block') { c.fillStyle = ink('--fk-paper'); c.fill(path); c.fillStyle = alpha(col, 0.18); } c.fill(path); } } line(path, st === 'thin' ? alpha(col, 0.5) : pad ? isDark() ? '#a8925a' : '#c0a050' : col, st === 'thin' ? 0.7 : 1.3);
  }
  c.restore(); flat(); if (locked) { const q = map.to(p.x, p.y); padlock(q[0] + sh[0] * map.k / 2, q[1] - sh[1] * map.k / 2); }
}
function padlock(x, y) { c.save(); c.translate(x - 5, y - 7); c.strokeStyle = c.fillStyle = ink('--fk-ink'); c.lineWidth = 1.4; c.beginPath(); c.arc(5, 5, 3, Math.PI, 0); c.stroke(); c.fillRect(0.5, 5, 9, 7); c.restore(); }
function gridAndParts(v) {
  const d = S.doc; if (v === 'map' && !d.parts.length && !d.grid) return; plane();
  for (const p of d.parts) { if (p.line) { plane(); const on = S.sel.has(p.id), q = p.kind === 'road' ? ringPath(outlineOf(p, S.job, 0)) : ringPath(p.line, p.kind === 'fence'); if (p.kind === 'road') { c.fillStyle = isDark() ? '#3b3f49' : '#e6e1d6'; c.fill(q); line(q, ink('--fk-site-c'), on ? 1.8 : 1); } else if (p.kind === 'fence') { line(q, ink('--fk-site-c'), on ? 2.2 : 1.3, [9, 3, 1.5, 3]); const a = p.line[0], b = p.line[1], L = Math.hypot(b[0] - a[0], b[1] - a[1]), m = 0.5, g = (p.gate || 6) / 2 / L, e = [a[0] + (b[0] - a[0]) * (m - g), a[1] + (b[1] - a[1]) * (m - g)], z = [a[0] + (b[0] - a[0]) * (m + g), a[1] + (b[1] - a[1]) * (m + g)]; line(ringPath([e, z], false), ink('--fk-paper'), 4); line(ringPath([e, z], false), ink('--fk-grid-c'), 2.4); } else line(q, ink('--fk-grid-c'), on ? 3.4 : 2.2, [7, 3]); flat(); }
    else if (!isStation(p.kind) || !S.fig || v === 'map') { if (isTable(p.kind) && p.kind !== 'block' && S.fig && v !== 'map' && !p.lock && tableNet().at(p.x, p.y) >= 0) continue; if (p.kind === 'block' && S.fig && v !== 'map' && !p.lock) continue; part(p, p.lock); } }
  if (d.grid) gridIcon(v); flat();
}
function gridIcon(v) {
  const g = d => d, q = map.to(S.doc.grid.x, S.doc.grid.y), sz = sizeOf({ kind: 'grid', ...S.doc.grid }, S.job); if (Math.max(...sz) * map.k > 30) part({ kind: 'grid', ...S.doc.grid }, false); else { flat(); c.fillStyle = ink('--fk-paper'); c.strokeStyle = ink('--fk-grid-c'); c.lineWidth = 2; c.beginPath(); c.roundRect(q[0] - 11, q[1] - 11, 22, 22, 5); c.fill(); c.stroke(); c.save(); c.translate(q[0] - 8, q[1] - 8); c.scale(16 / 24, 16 / 24); c.lineWidth = 2; c.stroke(new Path2D('M12 3 6.5 20.5M12 3l5.5 17.5M8 8h8M6 12.5h12M8.3 15.5h7.4')); c.restore(); }
  if (v !== 'earth' && labels()) { const j = S.job; map.label(['Grid connection', `${fmt(+document.getElementById('gridMW').value, 0)} MW, ${fmt(j.D.kv || +document.getElementById('gridKV').value)} kV`], q[0], q[1] + (Math.max(...sz) * map.k > 30 ? sz[1] * map.k / 2 + 8 : 17), { size: 11.5, box: true, sub: true, v: 'top', line: ink('--fk-grid-c') }); }
}
const labels = () => S.view !== 'map' || $('#mapLabels').checked;
/* The reader's ground works on the plan and the map, faint. */
function works(v) { plane(); for (const w of S.doc.works) line(ringPath(workOutline(w)), alpha(ink('--fk-earth-c'), 0.7), 1, [5, 3]); flat(); }

/* ── Earthworks ── */
const depth = fig => kept(fig.soil, isDark() ? 'dark' : 'img', () => { const s = fig.soil, v = Object.assign(document.createElement('canvas'), { width: s.W, height: s.H }), x = v.getContext('2d'), d = x.createImageData(s.W, s.H), rgb = shades().flat().map(h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16))); for (let i = 0; i < s.D.length; i++) { const a = Math.abs(s.D[i]); if (a < BANDS[0]) continue; let b = 0; while (b < 5 && a >= BANDS[b + 1]) b++; const q = rgb[(s.D[i] > 0 ? 6 : 0) + b]; d.data.set([q[0], q[1], q[2], 255], 4 * i); } x.putImageData(d, 0, 0); return v; });
export const SLOPES = [[2, '#e9f2e4'], [4, '#cfe3bf'], [6, '#f3e3a4'], [10, '#f0bf7a'], [15, '#e08a4e'], [99, '#b8452e']];
const slopeImg = h => kept(h, 'slope', () => { const v = Object.assign(document.createElement('canvas'), { width: h.W, height: h.H }), x = v.getContext('2d'), d = x.createImageData(h.W, h.H), rgb = SLOPES.map(s => [1, 3, 5].map(i => parseInt(s[1].slice(i, i + 2), 16))); for (let j = 0; j < h.H; j++) for (let i = 0; i < h.W; i++) { const s = 100 * slopeAt(h, h.x0 + i * h.cell, h.y0 + j * h.cell), b = SLOPES.findIndex(q => s < q[0]); d.data.set([...rgb[b < 0 ? 5 : b], 255], 4 * (j * h.W + i)); } x.putImageData(d, 0, 0); return v; });
/* The new ground's contours, from the fine grid near by and the height grid from afar. */
let fine = { k: '' }; function after(e) {
  const s = S.fig && S.fig.soil, h = S.h; if (!s || !h) return null; const v = map.view(), span = Math.max(v[2] - v[0], v[3] - v[1]);
  if (span > 1100) return kept(s, 'after' + e, () => { const z = new Float32Array(h.z); for (let j = 0; j < h.H; j++) for (let i = 0; i < h.W; i++) { const a = Math.floor((h.x0 + i * h.cell - s.x0) / s.cell), b = Math.floor((h.y0 + j * h.cell - s.y0) / s.cell); if (a >= 0 && b >= 0 && a < s.W && b < s.H) z[j * h.W + i] += s.D[b * s.W + a]; } return linesOf(h, e, z); });
  const q = 80, x0 = Math.floor(v[0] / q) * q, y0 = Math.floor(v[1] / q) * q, x1 = Math.ceil(v[2] / q) * q, y1 = Math.ceil(v[3] / q) * q, k = [x0, y0, x1, y1, e].join(); if (fine.k === k && fine.s === s) return fine.v; const cell = s.cell, W = Math.round((x1 - x0) / cell) + 1, H = Math.round((y1 - y0) / cell) + 1, z = new Float32Array(W * H);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const x = x0 + i * cell, y = y0 + j * cell, fx = (x - s.x0) / cell - 0.5, fy = (y - s.y0) / cell - 0.5, a = Math.floor(fx), b = Math.floor(fy), u = fx - a, w = fy - b, at = (m, n) => m >= 0 && n >= 0 && m < s.W && n < s.H ? s.D[n * s.W + m] : 0; z[j * W + i] = heightAt(h, x, y) + (at(a, b) * (1 - u) + at(a + 1, b) * u) * (1 - w) + (at(a, b + 1) * (1 - u) + at(a + 1, b + 1) * u) * w; }
  fine = { k, s, v: linesOf({ x0, y0, cell, W, H, z }, e) }; return fine.v;
}
function earth() {
  const h = S.h, f = S.fig, show = $('#earthShow').value; if (!h) return land('earth'), gridAndParts('earth'); const e = every('earth'); plane();
  if (show === 'slope') { c.globalAlpha = 0.8; c.drawImage(slopeImg(h), h.x0 - h.cell / 2, h.y0 - h.cell / 2, h.W * h.cell, h.H * h.cell); c.globalAlpha = 1; } if (show === 'depth' && f && f.soil) { c.imageSmoothingEnabled = false; const s = f.soil; c.drawImage(depth(f), s.x0, s.y0, s.W * s.cell, s.H * s.cell); }
  if ($('#earthTables').checked && f) { for (const g of tables(f, 'part').values()) line(g.path, alpha(ink('--fk-panel-c'), map.k > 1 ? 0.55 : 0.28), 0.8); }
  const old = kept(h, 'lines' + e, () => linesOf(h, e)), now = after(e); if (now) { line(old.thin, alpha(ink('--fk-soft'), 0.7), 0.9, [5, 4]); line(old.bold, alpha(ink('--fk-soft'), 0.8), 1.1, [5, 4]); line(now.thin, ink('--fk-ink'), 0.9); line(now.bold, ink('--fk-ink'), 1.7); } else { line(old.thin, ink('--fk-soft'), 0.9); line(old.bold, ink('--fk-ink'), 1.4); } flat();
  names(now || old, ink('--fk-ink'), false); land('earth'); plane();
  if (f && f.pads) for (const p of f.pads) line(ringPath(p.r), p.battery ? ink('--fk-bat-c') : p.grid ? ink('--fk-grid-c') : ink('--fk-inv-c'), 1.6);
  for (const w of S.doc.works) { const o = ringPath(workOutline(w)), on = S.sel.has(w.id), col = w.kind === 'lock' || w.kind === 'decide' ? ink('--fk-good') : ink('--fk-earth-c'); if (w.kind === 'lock' || w.kind === 'decide') { c.fillStyle = alpha(col, 0.09); c.fill(o); } line(o, col, on ? 2.4 : 1.7, w.kind === 'decide' ? [8, 4] : null); } flat();
  if (f && f.pads && map.k > 1.2) for (const p of f.pads) { if (p.of !== undefined && p.r) { const q = centroid(p.r), a = map.to(...q); if (p.level != null) map.label(fmt(p.level, 2), a[0], a[1], { size: 11 }); } } if (S.doc.grid) gridAndParts('earth');
}

/* ── What is chosen, its handles, and the words on the land ── */
export const HANDLE = 5;
export function handles(it, edit) { // [{ x, y, kind, i }] in screen pixels
  if (!it) return []; const out = [], pts = it.type === 'ring' ? it.r : it.type === 'work' ? it.ref.r || it.ref.line : it.line && it.kind !== 'fence' ? it.line : null;
  if (pts) { const shut = !(it.line || (it.type === 'work' && it.ref.line)); pts.forEach((p, i) => { const q = map.to(...p); out.push({ x: q[0], y: q[1], kind: 'vertex', i }); }); for (let i = 0; i < pts.length - (shut ? 0 : 1); i++) { const a = pts[i], b = pts[(i + 1) % pts.length], q = map.to((a[0] + b[0]) / 2, (a[1] + b[1]) / 2), L = Math.hypot(a[0] - b[0], a[1] - b[1]) * map.k; if (L > 46) out.push({ x: q[0], y: q[1], kind: 'mid', i: i + 1 }); } return out; }
  if (it.type !== 'part' || it.line) return out; const def = PART[it.kind], o = outline(it); if (!o || it.lock) return out; const s = sizes(it), t = (it.turn || 0) * Math.PI / 180, big = Math.min(...s) * map.k > 26; if (def.resize && big) o.forEach((p, i) => { const q = map.to(...p); out.push({ x: q[0], y: q[1], kind: 'size', i }); });
  const top = map.to(it.x + Math.sin(t) * (s[1] / 2 + px(24)), it.y + Math.cos(t) * (s[1] / 2 + px(24))); if (it.kind !== 'string') out.push({ x: top[0], y: top[1], kind: 'turn' }); return out;
}
function dot(h) { c.beginPath(); if (h.kind === 'turn') c.arc(h.x, h.y, 5.5, 0, 7); else if (h.kind === 'mid') c.arc(h.x, h.y, 3.2, 0, 7); else if (h.kind === 'size') c.rect(h.x - 4.5, h.y - 4.5, 9, 9); else c.arc(h.x, h.y, HANDLE, 0, 7); c.fillStyle = h.kind === 'mid' ? ink('--fk-land-c') : ink('--fk-paper'); c.fill(); c.lineWidth = 2; c.strokeStyle = h.on ? ink('--fk-no-c') : ink('--fk-land-c'); c.stroke(); }
function marks(v) {
  const d = S.doc; flat(); if (v === 'map') { d.rings.forEach((r, i) => { const on = S.sel.has('b:' + i); if (!on) for (const p of r) { const q = map.to(...p); dot({ x: q[0], y: q[1], kind: 'vertex' }); } if (labels() && r.length < 60) sides(r, on); }); if (labels()) usable(); }
  if (v !== 'map' && S.fig && labels()) { const far = map.k < 0.55; const only = S.sel.size === 1 && (item([...S.sel][0]) || {}).name; for (const s of S.fig.stations) { const q = map.to(s.x, s.y); if ((v === 'earth' && map.k < 0.3) || (s.name === only && map.k > 1)) continue; if (!far || S.fig.stations.length < 45) map.label(s.name, q[0], q[1] - Math.max(9, s.padL * map.k / 2 + 9), { size: far ? 10 : 11.5, color: ink('--fk-inv-c') }); } S.fig.circuits.forEach((k, i) => { const e = k.segs[k.segs.length - 1] || k.segs[0]; const s = k.segs.reduce((a, b) => (b.length || 0) > (a.length || 0) ? b : a, k.segs[0]); if (!s || !s.pts || v === 'earth') return; let L = s.length / 2, j = 1; for (; j < s.pts.length - 1; j++) { const m = Math.hypot(s.pts[j][0] - s.pts[j - 1][0], s.pts[j][1] - s.pts[j - 1][1]); if (L < m) break; L -= m; } const a = s.pts[j - 1], b = s.pts[j], m = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, q = map.to(a[0] + (b[0] - a[0]) * L / m, a[1] + (b[1] - a[1]) * L / m); map.label(k.id, q[0], q[1], { size: 10.5, box: true, round: 8, color: CIRCUIT[i % CIRCUIT.length] }); }); }
  const mv = live.move; for (const id of S.sel) { const it = item(id); if (!it) continue; const o = outline(it); if (o && it.type !== 'ring') { const s = S.sel.size === 1 ? 3 : 1, p = isTable(it.kind) || it.type === 'work' ? o : it.kind === 'road' ? o : rect(it.x, it.y, sizes(it)[0] + px(2 * s), sizes(it)[1] + px(2 * s), it.turn || 0); map.path([p]); c.setLineDash([5, 4]); c.lineWidth = 1.8; c.strokeStyle = ink('--fk-land-c'); c.stroke(); c.setLineDash([]); if (mv && !it.lock) { map.path([o.map(q => [q[0] + mv[0], q[1] + mv[1]])]); c.fillStyle = alpha(ink('--fk-land-c'), 0.16); c.fill(); c.lineWidth = 1.6; c.stroke(); } } else if (it.line && mv) { map.path([it.line.map(q => [q[0] + mv[0], q[1] + mv[1]])], false); c.lineWidth = 2; c.strokeStyle = ink('--fk-land-c'); c.stroke(); } }
  const one = S.sel.size === 1 && item([...S.sel][0]); if (one && !mv) { for (const h of handles(one)) { if (h.kind === 'turn') { const q = map.to(one.x, one.y); c.beginPath(); c.moveTo(q[0], q[1]); const t = (one.turn || 0) * Math.PI / 180, s = sizes(one)[1] / 2 * map.k; c.moveTo(q[0] + Math.sin(t) * s, q[1] - Math.cos(t) * s); c.lineTo(h.x, h.y); c.lineWidth = 1.4; c.strokeStyle = ink('--fk-land-c'); c.stroke(); } if (live.vertex && live.vertex.id === one.id && live.vertex.i === h.i && h.kind === 'vertex') h.on = true; dot(h); } if (one.type === 'part' && one.name && v !== 'map' && (isStation(one.kind))) { const q = map.to(one.x, one.y), m = one.made; map.label(one.made != null && S.h ? `${one.name}, pad level ${fmt(m, 2)}` : one.name, q[0], q[1] - sizes(one)[1] * map.k / 2 - 40, { size: 12, box: true, line: ink('--fk-land-c'), v: 'bottom' }); } if (v === 'plan') spacing(one); if (v === 'earth' && one.type === 'work') soilLabel(one); }
}
/* Side lengths of the boundary, and where the chosen corner stands. */
function sides(r, on) { for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L * map.k < (on ? 60 : 150)) continue; const p = map.to(...a), q = map.to(...b); let t = Math.atan2(q[1] - p[1], q[0] - p[0]); if (t > Math.PI / 2) t -= Math.PI; if (t <= -Math.PI / 2) t += Math.PI; const m = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, off = on ? 13 * (area(r) > 0 ? 1 : -1) : 0; map.label(fmt(L, L < 100 ? 1 : 0) + ' m', (p[0] + q[0]) / 2 - (q[1] - p[1]) / m * off * -1, (p[1] + q[1]) / 2 + (q[0] - p[0]) / m * off, { size: 11.5, turn: t, color: ink('--fk-land-c') }); } if (on && live.vertex && live.vertex.id[0] === 'b') { const p = r[live.vertex.i]; if (p) { const g = S.P.back(...p), q = map.to(...p); map.label([`${fmt(p[0] + S.P.e0, 1)} E, ${fmt(p[1] + S.P.n0, 1)} N`, `${g[1].toFixed(6)}, ${g[0].toFixed(6)}`], q[0] + 12, q[1] - 10, { size: 11, box: true, sub: true, align: 'left', v: 'bottom' }); } } }
function usable() { const l = S.land; if (!l || !S.doc.rings.length) return; const big = S.doc.rings.reduce((a, b) => Math.abs(area(b)) > Math.abs(area(a)) ? b : a), b = box([big]); if ((b[2] - b[0]) * map.k < 210) return; const q = map.to((b[0] + b[2]) / 2, b[3] - (b[3] - b[1]) * 0.36); map.label([`${fmt(l.ha[WHY.ok], 1)} ha usable`, `of ${fmt(l.drawn, 1)} ha`], q[0], q[1], { size: 13, box: true, sub: true, line: ink('--fk-land-c') }); }
/* The row spacing beside a chosen table or station. */
function spacing(it) { if (it.type !== 'part' || it.line || !S.fig || map.k * (S.pick.pitch || S.fig.pitch) < 24 || live.move) return; const T = S.fig.T, n = tableNet(), fx = S.pick.mount === 'fixed', o = sizes(it), near = n.near(it.x, it.y).filter(i => !T.turn[i] && !T.hand[i] && Math.abs((fx ? T.x[i] - it.x : T.y[i] - it.y)) < 6).map(i => fx ? T.y[i] : T.x[i]).sort((a, b) => a - b), at = fx ? it.y : it.x, half = o[fx ? 1 : 0] / 2, j = near.findIndex(x => x > at + (isTable(it.kind) ? -0.1 : half)); if (j < 0 || j + 1 >= near.length) return; const a = near[j], b = near[j + 1], v = fx ? it.x : it.y - o[1] / 2 - 2.4, p = fx ? map.to(v, a) : map.to(a, v), q = fx ? map.to(v, b) : map.to(b, v); dim(p, q, fmt(b - a, 2) + ' m'); }
export function dim(p, q, text) { c.strokeStyle = c.fillStyle = ink('--fk-grid-c'); c.lineWidth = 1.3; c.beginPath(); c.moveTo(...p); c.lineTo(...q); c.stroke(); const L = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, u = [(q[0] - p[0]) / L, (q[1] - p[1]) / L]; for (const [e, s] of [[p, 1], [q, -1]]) { c.beginPath(); c.moveTo(...e); c.lineTo(e[0] + s * 7 * u[0] - 3 * u[1], e[1] + s * 7 * u[1] + 3 * u[0]); c.lineTo(e[0] + s * 7 * u[0] + 3 * u[1], e[1] + s * 7 * u[1] - 3 * u[0]); c.fill(); } map.label(text, (p[0] + q[0]) / 2, (p[1] + q[1]) / 2 + 11, { size: 11.5, color: ink('--fk-grid-c') }); }
function soilLabel(w) { const v = live.soil && live.soil.id === w.id ? live.soil : null; if (!v || w.work === 'lock' || w.work === 'decide') return; const b = box([workOutline(w.ref)]), q = map.to((b[0] + b[2]) / 2, b[3]); map.label([`Cut ${fmt(v.cut)} m³, fill ${fmt(v.fill)} m³`, v.text], q[0], q[1] - 26, { size: 12, box: true, sub: true, v: 'bottom', line: ink('--fk-earth-c') }); }

/* ── The key ── rows of { c, name, n, kind } for the view on show. */
export function legend() {
  const f = S.fig, v = S.view, row = (c, name, kind, n) => ({ c, name, kind, n }); if (v === 'map') { const o = []; if (S.doc.rings.length) o.push(row(ink('--fk-land-c'), 'Boundary', 'line')); if (S.land) { o.push(row(ink('--fk-land-c'), 'Clear of the edge', 'dash')); if (S.land.ha.some((h, i) => i >= 3 && h > 0)) o.push(row(ink('--fk-no-c'), 'Kept clear', 'hatch')); } const k = new Set(S.doc.found.map(q => q.k)); if (k.has('power')) o.push(row(FOUND.power, 'Power line', 'dash')); return o; }
  if (v === 'earth') { const s = $('#earthShow').value; if (s === 'slope') return SLOPES.map(([m, c], i) => row(c, i ? m > 50 ? 'Over 15%' : `${SLOPES[i - 1][0]} to ${m}%` : 'Under 2%', 'box')); if (s === 'none' || !f || !f.soil) return [row(ink('--fk-soft'), 'Ground', 'line')]; const nm = (i, w) => i === 5 ? `${w} over 1.0 m` : `${w} ${BANDS[i].toFixed(2)} to ${BANDS[i + 1].toFixed(2)} m`, top = Math.max(1, BANDS.findIndex(b => b > Math.max(f.soil.deep || 0, f.soil.high || 0)) - 1); const n = top < 0 ? 5 : Math.min(5, top); return [...Array.from({ length: n + 1 }, (_, i) => row(shades()[0][n - i], nm(n - i, 'Cut'), 'box')), ...Array.from({ length: n + 1 }, (_, i) => row(shades()[1][i], nm(i, 'Fill'), 'box')), row(ink('--fk-soft'), 'Ground before', 'dash'), row(ink('--fk-ink'), 'Ground after', 'line')]; }
  if (!f || !f.T.n && !f.stations.length) return []; const by = colourBy(), t = tables(f, by), o = []; if (by === 'part') o.push(row(ink('--fk-panel-c'), PART[S.pick.mount].name, 'box', fmt(f.T.n)));
  else if (by === 'shade') { const nm = ['Over 1% more', '0.2 to 1% more', 'As flat ground', '0.2 to 1% less', '1 to 2.5% less', 'Over 2.5% less']; for (const [k, g] of t) o.push(row(SHADE[k], nm[k], 'box', fmt(g.n))); } else if (by === 'post') { const { lo, hi } = S.job.P; for (const [k, g] of t) o.push(row(POSTS[k], `Up to ${fmt(lo + (hi - lo) * (k + 1) / 5, 2)} m`, 'box', fmt(g.n))); } else if (by === 'circuit') for (const [k, g] of t) o.push(row(tableInk(by, k), k < 0 ? 'No circuit' : 'C' + (k + 1), 'box', fmt(g.n)));
  if (by === 'part' || by === 'station') { if (f.stations.length) o.push(row(ink('--fk-inv-c'), S.pick.inv === 'string' ? 'Transformer station' : 'Inverter station', 'box', f.stations.length)); if (f.strings) o.push(row(ink('--fk-inv-c'), 'String inverter', 'box', fmt(f.strings.list.length))); if (f.circuits.length < 7) f.circuits.forEach((q, i) => o.push(row(CIRCUIT[i % CIRCUIT.length], `Circuit ${q.id}`, 'line', fmt(q.length / 1000, 1) + ' km'))); } if (S.land && S.land.ha.some((h, i) => i >= 3 && h > 0)) o.push(row(ink('--fk-no-c'), 'Kept clear', 'hatch')); return o;
}
