/* The flat drawings of the reports: the plan, the site seen from a side, one bay cut through. They are the
   design's own shapes (project.js, sheet.js), painted at the size a report prints them, with few words and
   the numbers of the report's own list. The full drawings, with every dimension, are the tool's sheets. */

import { project, bboxOf } from '../project.js';
import { viewShapes } from '../sheet.js';
import { planGeom, elevGeom, rsRuns } from '../rolling.js';

const W = 800, K = 2.5;       // the width drawn (px) and how fine: 2000 across the page's text
const INK = '#1F2A3D', MUTED = '#5B6780', ACCENT = '#0052CC', RULE = '#D5DBE6', GREEN = '#1F7F63', RED = '#C6382F';
const FONT = '"DM Sans", Arial, sans-serif';

// What each class of shape is painted with: [fill, line, line width in px]
const LOOK = {
  eq: ['#C3CCDA', '#4A566B', 0.7], ins: ['#B9724A', '#6E3B1F', 0.4], st: ['#DDE3EC', '#6A7689', 0.6], conc: ['#E3E5E8', '#A2A9B4', 0.5], bld: ['#EFE6D2', '#8C7F63', 0.8], wall: ['#E4D9C2', '#8C7F63', 0.8],
  cond: [null, '#2C3850', 1.1], bus: ['#5C93E6', '#0052CC', 1.7], thin: [null, '#7C889B', 0.6], cable: [null, '#8A6BB0', 0.7], fence: [null, '#8D98A9', 0.6], road: ['#CDD2DA', '#B2B9C5', 0.5], rsf: ['#CDD2DA', '#B2B9C5', 0.5], stone: ['#F1F2F4', '#D5DBE6', 0.4], trench: ['#E9E3F2', '#A99BC4', 0.5],
};
const SKIP = new Set(['egrid', 'cl', 'future']);

function board(h) {
  const cv = document.createElement('canvas'), g = cv.getContext('2d');
  cv.width = W * K; cv.height = Math.round(h * K);
  g.scale(K, K); g.fillStyle = '#FFFFFF'; g.fillRect(0, 0, W, h);
  g.lineJoin = 'round'; g.lineCap = 'round';
  return { cv, g, h, done: o => ({ src: cv.toDataURL('image/png'), w: W, h, ...o }) };
}
function words(g, t, x, y, o = {}) {
  g.font = (o.bold ? '700 ' : '400 ') + (o.size || 12) + 'px ' + FONT;
  g.textAlign = o.align || 'left'; g.textBaseline = o.base || 'alphabetic';
  if (o.halo !== false) { g.strokeStyle = 'rgba(255,255,255,.92)'; g.lineWidth = 3.6; g.strokeText(t, x, y); }
  g.fillStyle = o.color || INK; g.fillText(t, x, y);
}
const wide = (g, t, size = 12, bold) => { g.font = (bold ? '700 ' : '400 ') + size + 'px ' + FONT; return g.measureText(t).width; };
const R = 9.5;
function badge(g, n, x, y) {
  g.beginPath(); g.arc(x, y, R, 0, 7); g.fillStyle = ACCENT; g.fill(); g.strokeStyle = '#FFFFFF'; g.lineWidth = 1.8; g.stroke();
  words(g, String(n), x, y + 0.6, { size: 11, bold: true, align: 'center', base: 'middle', color: '#FFFFFF', halo: false });
}
function lead(g, x0, y0, x1, y1) {
  for (const [c, w] of [['rgba(255,255,255,.9)', 3], [INK, 0.9]]) { g.strokeStyle = c; g.lineWidth = w; g.setLineDash([]); g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); }
  g.fillStyle = INK; g.beginPath(); g.arc(x1, y1, 1.8, 0, 7); g.fill();
}

/* Shapes far to near, each hiding what is behind it. pale: how what lies beyond a cut is told from it. */
function paint(g, shapes, X, Y, k, o = {}) {
  const rank = s => (s.ly === 'bey' ? 0 : 1);
  const L = shapes.filter(s => !s.hid && !SKIP.has(s.cls)).sort((a, b) => rank(a) - rank(b) || b.d - a.d || (a.sub || 0) - (b.sub || 0));
  for (const s of L) {
    const bus = s.L === 'bus' && s.cls === 'cond', st = LOOK[bus ? 'bus' : s.cls] || LOOK.eq, bey = s.ly === 'bey' && o.pale !== false;
    g.globalAlpha = bey ? 0.3 : s.cls === 'fence' ? 0.55 : 1;
    g.strokeStyle = o.grey ? '#8A95A8' : st[1]; g.fillStyle = o.grey ? '#EEF1F5' : st[0] || '#FFFFFF';
    g.lineWidth = Math.max(0.3, s.sub ? st[2] * 0.6 : s.t === 'line' ? Math.max(st[2], Math.min(4, (s.w || 0) * k)) : Math.min(st[2], 0.25 + 0.05 * k));
    g.beginPath();
    if (s.t === 'circle') g.arc(X(s.c[0]), Y(s.c[1]), Math.max(s.r * k, s.dot ? 1 : 0.1), 0, 7);
    else if (s.t === 'ring') { g.arc(X(s.c[0]), Y(s.c[1]), s.r * k, 0, 7); g.moveTo(X(s.c[0]) + s.r0 * k, Y(s.c[1])); g.arc(X(s.c[0]), Y(s.c[1]), s.r0 * k, 0, 7, true); }
    else { s.pts.forEach((p, i) => (i ? g.lineTo(X(p[0]), Y(p[1])) : g.moveTo(X(p[0]), Y(p[1])))); if (s.t !== 'line' && !s.open) g.closePath(); }
    if (s.t !== 'line' && !s.open && s.cls !== 'fence') g.fill();
    g.stroke();
  }
  g.globalAlpha = 1;
}

// Badges in a row over a drawing: each as near over its point as the ones beside it allow
function row(marks, x0, x1, gap) {
  const L = marks.slice().sort((a, b) => a.x - b.x);
  L.forEach(m => { m.bx = Math.max(x0, Math.min(x1, m.x)); });
  for (let it = 0; it < 200; it++) {
    let moved = false;
    for (let i = 0; i + 1 < L.length; i++) { const need = gap(L[i], L[i + 1]), d = L[i + 1].bx - L[i].bx; if (d < need - 0.01) { const p = (need - d) / 2; L[i].bx -= p; L[i + 1].bx += p; moved = true; } }
    if (L.length) { const l = L[0], r = L[L.length - 1]; if (l.bx < x0) { l.bx = x0; moved = true; } if (r.bx > x1) { r.bx = x1; moved = true; } }
    if (!moved) break;
  }
  return L;
}
// A round step for a scale: 1, 2 or 5 of a power of ten
const step = v => { const p = 10 ** Math.floor(Math.log10(v)); return [1, 2, 5, 10].map(q => q * p).find(q => q >= v - 1e-9); };
function scaleBar(g, x, y, k, want = 90) {
  const m = step(want / k / 1.6), w = m * k;
  g.strokeStyle = INK; g.lineWidth = 1.2; g.beginPath(); g.moveTo(x, y - 4); g.lineTo(x, y); g.lineTo(x + w, y); g.lineTo(x + w, y - 4); g.stroke();
  words(g, m + ' m', x + w / 2, y - 5, { size: 10.5, align: 'center', color: MUTED });
}
function north(g, x, y, deg) {
  g.save(); g.translate(x, y); g.rotate(deg * Math.PI / 180);
  g.fillStyle = INK; g.beginPath(); g.moveTo(0, -15); g.lineTo(5.5, 9); g.lineTo(0, 5); g.lineTo(-5.5, 9); g.closePath(); g.fill();
  words(g, 'N', 0, -18, { size: 11, bold: true, align: 'center' });
  g.restore();
}

/* The whole site from above, each thing with its number. marks: [{ n, at: [[x, y]], one }], one: a single number
   for all of them, on the one farthest from the other numbers. rs: with the rolling sphere's zones and, in red,
   what it reaches. */
export function planOf(S, d, { marks = [], rs = false, maxH = 760, labels = [] } = {}) {
  const st = S.site, bd = st.boundary || [[0, 0], [st.W, 0], [st.W, st.D], [0, st.D]], xs = bd.map(p => p[0]), ys = bd.map(p => p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), pad = 26, foot = 30;
  const k = Math.min((W - 2 * pad - 30) / (x1 - x0), (maxH - 2 * pad - foot) / (y1 - y0)), h = (y1 - y0) * k + 2 * pad + foot;
  const { g, done } = board(h), left = (W - 30 - (x1 - x0) * k) / 2, X = x => left + (x - x0) * k, Y = y => pad + (y1 - y) * k;
  const loop = (pg, fill, line, w, dash) => { g.beginPath(); pg.forEach((p, i) => (i ? g.lineTo(X(p[0]), Y(p[1])) : g.moveTo(X(p[0]), Y(p[1])))); g.closePath(); if (fill) { g.fillStyle = fill; g.fill(); } if (line) { g.strokeStyle = line; g.lineWidth = w; g.setLineDash(dash || []); g.stroke(); g.setLineDash([]); } };
  loop(bd, '#EEF4E8', '#8FA37B', 1, [7, 4]);
  if (st.fence && st.fence.length > 2) loop(st.fence, '#F7F8FA', null);
  const shapes = viewShapes(S, 'plan', d).shapes.filter(s => { if (s.L === 'tl') return false; const b = bboxOf([s]); return b.x1 >= x0 - 1 && b.x0 <= x1 + 1 && b.y1 >= y0 - 1 && b.y0 <= y1 + 1; });
  g.save(); g.beginPath(); g.rect(0, 0, W, h); g.clip();
  paint(g, shapes, X, Y, k, { grey: rs });
  g.restore();
  let zones = [];
  if (rs) {
    const G = planGeom(S, d); zones = G.zones.map(z => z.level);
    for (const z of G.zones) for (const r of z.rings) { loop(r, 'rgba(31,127,99,.12)', null); }
    for (const z of G.zones) for (const r of z.rings) loop(r, null, GREEN, 1.4);
    // (each zone's height, on its line at the right)
    const seen = [];
    for (const z of G.zones) { const r = z.rings.slice().sort((a, b) => b.length - a.length)[0], p = r.reduce((a, q) => (q[0] > a[0] ? q : a)); let y = Y(p[1]); while (seen.some(v => Math.abs(v - y) < 14)) y += 14; seen.push(y); words(g, z.level.toFixed(1) + ' m', Math.min(W - 44, X(p[0]) + 4), y, { size: 11, bold: true, color: GREEN }); }
    g.strokeStyle = RED; g.lineWidth = 2.6;
    for (const l of G.hits) { g.beginPath(); if (l.length === 1) { g.arc(X(l[0][0]), Y(l[0][1]), 1.4, 0, 7); } else l.forEach((p, i) => (i ? g.lineTo(X(p[0]), Y(p[1])) : g.moveTo(X(p[0]), Y(p[1])))); g.stroke(); }
  }
  const B = [];
  for (const m of marks) if (!m.one) for (const p of m.at) B.push({ n: m.n, x: X(p[0]), y: Y(p[1]) });
  for (const m of marks) if (m.one) {
    const far = p => Math.min(1e6, ...B.map(b => Math.hypot(b.x - X(p[0]), b.y - Y(p[1])))), p = m.at.reduce((a, q) => (far(q) > far(a) + 1 ? q : a));
    B.push({ n: m.n, x: X(p[0]), y: Y(p[1]) });
  }
  for (let it = 0; it < 60; it++) for (let i = 0; i < B.length; i++) for (let j = i + 1; j < B.length; j++) { const dx = B[j].x - B[i].x || 0.1, dy = B[j].y - B[i].y, D = Math.hypot(dx, dy), need = 2 * R + 2; if (D < need) { const q = (need - D) / 2 / D; B[i].x -= dx * q; B[j].x += dx * q; B[i].y -= dy * q; B[j].y += dy * q; } }
  for (const b of B) badge(g, b.n, b.x, b.y);
  // (tags side by side that would touch stand in two or three rows)
  const T = labels.map(l => { const w = wide(g, l.text, 10.5, true) + 9; return { text: l.text, w, x: X(l.at[0]) - w / 2, y: Y(l.at[1]) - 8 }; }).sort((a, b) => a.x - b.x);
  T.forEach((l, i) => { while (T.slice(0, i).some(q => Math.abs(q.y - l.y) < 17 && q.x < l.x + l.w + 2 && l.x < q.x + q.w + 2)) l.y += 18; });
  for (const l of T) { g.fillStyle = 'rgba(255,255,255,.9)'; g.strokeStyle = RULE; g.lineWidth = 0.8; g.beginPath(); g.roundRect(l.x, l.y, l.w, 16, 4); g.fill(); g.stroke(); words(g, l.text, l.x + l.w / 2, l.y + 8.6, { size: 10.5, bold: true, align: 'center', base: 'middle', halo: false }); }
  north(g, W - 16, 44, +(d.site && d.site.north) || 0);
  scaleBar(g, left, h - 12, k);
  return done({ zones });
}

/* The site from one side ('s' looks north from the south side, and so on), with a height scale. marks are put
   over the nearest of each kind, with its height. Several sides stack in one picture. */
const SIDE = { s: [1, 0], n: [-1, 0], e: [0, 1], w: [0, -1] };
export function sidesOf(S, d, sides, { marks = [], name }) {
  const st = S.site, C = [st.W / 2, st.D / 2], prims = S.prims.filter(q => q.L !== 'tl' && q.dc !== 'egrid');
  const P = sides.map(k => {
    const h = SIDE[k], n = [-h[1], h[0]], shapes = project(prims, { mode: 'elev', o: C, h, dmin: -1e9, dmax: 1e9 }).filter(s => { const b = bboxOf([s]); return b.y1 > 0.02; });
    const b = bboxOf(shapes), at = p => (p[0] - C[0]) * h[0] + (p[1] - C[1]) * h[1], deep = p => (p[0] - C[0]) * n[0] + (p[1] - C[1]) * n[1];
    return { k, shapes, x0: b.x0, x1: b.x1, top: b.y1, at, deep };
  });
  const LX = 44, RX = 14, k = Math.min(...P.map(p => (W - LX - RX) / (p.x1 - p.x0))), over = 58, under = 34;
  const hs = P.map(p => p.top * k + over + under), H = hs.reduce((a, v) => a + v, 0), { g, done } = board(H);
  let y0 = 0;
  P.forEach((p, i) => {
    const gy = y0 + hs[i] - under, w = (p.x1 - p.x0) * k, x0 = LX + (W - LX - RX - w) / 2, X = x => x0 + (x - p.x0) * k, Y = z => gy - z * k;
    // Heights, every so many metres
    const st2 = step(16 / k), hi = Math.ceil(p.top / st2) * st2;
    for (let z = 0; z <= hi + 1e-6; z += st2) { g.strokeStyle = z ? RULE : INK; g.lineWidth = z ? 0.7 : 1.2; g.beginPath(); g.moveTo(LX - 8, Y(z)); g.lineTo(W - RX, Y(z)); g.stroke(); words(g, round(z) + ' m', LX - 12, Y(z) + 3.5, { size: 10, align: 'right', color: MUTED }); }
    g.save(); g.beginPath(); g.rect(0, y0, W, hs[i] - under + 0.6); g.clip(); paint(g, p.shapes, X, Y, k, { pale: false }); g.restore();
    g.strokeStyle = INK; g.lineWidth = 1.3; g.beginPath(); g.moveTo(LX - 8, gy); g.lineTo(W - RX, gy); g.stroke();
    const M = marks.map(m => { const q = m.at.slice().sort((a, b) => p.deep(a) - p.deep(b))[0]; return { n: m.n, t: m.h ? round(m.h) + ' m' : '', x: X(p.at(q)), y: Y(q[2]) }; });
    const L = row(M, LX, W - RX - 26, (a, b) => 2 * R + 4 + (a.t ? wide(g, a.t, 11) + 5 : 0)), by = Y(p.top) - 26;
    for (const m of L) lead(g, m.bx, by + R, m.x, m.y);
    for (const m of L) { badge(g, m.n, m.bx, by); if (m.t) words(g, m.t, m.bx + R + 3, by + 4, { size: 11 }); }
    words(g, name(p.k), LX - 8, gy + 20, { size: 12, bold: true });
    scaleBar(g, W - RX - 120, gy + 22, k, 80);
    y0 += hs[i];
  });
  return done();
}
const round = v => String(Math.round(v * 10) / 10);

/* One bay cut along its middle, its parts numbered over it. rs: with the rolling sphere's surface over it.
   man: someone standing at its end, for scale. */
export function bayOf(S, d, id, { marks = [], rs = false, man = false } = {}) {
  const V = viewShapes(S, 'sec:' + id, d);
  if (V.kind !== 'sec') return null;
  const shapes = V.shapes.filter(s => s.L !== 'tl'), b = bboxOf(shapes.filter(s => s.ly !== 'bey' && !s.hid)), G = rs ? elevGeom(S, d, V) : null;
  const x0 = Math.max(b.x0, V.hRange[0]), x1 = Math.min(b.x1, V.hRange[1]), LX = 44, RX = 14, k = Math.min((W - LX - RX) / (x1 - x0), 16), top = Math.max(b.y1, bboxOf(shapes.filter(s => { if (s.hid) return false; const q = bboxOf([s]); return q.x1 > x0 && q.x0 < x1; })).y1, G && G.profile.length ? Math.max(...G.profile.filter(q => q[0] >= x0 && q[0] <= x1).map(q => q[1])) : 0);
  const over = marks.length ? 52 : 26, under = 34, h = top * k + over + under, { g, done } = board(h), gy = h - under, off = LX + (W - LX - RX - (x1 - x0) * k) / 2, X = x => off + (x - x0) * k, Y = z => gy - z * k;
  const st = step(26 / k);
  for (let z = 0; z <= top + st * 0.3; z += st) { g.strokeStyle = RULE; g.lineWidth = 0.7; g.beginPath(); g.moveTo(LX - 8, Y(z)); g.lineTo(W - RX, Y(z)); g.stroke(); words(g, round(z) + ' m', LX - 12, Y(z) + 3.5, { size: 10, align: 'right', color: MUTED }); }
  g.save(); g.beginPath(); g.rect(LX - 8, 0, W - LX - RX + 8, gy + 0.6); g.clip();
  if (G) surface(g, G, X, Y);
  paint(g, shapes, X, Y, k);
  if (G) { surface(g, G, X, Y, true); reached(g, G, X, Y); }
  g.restore();
  g.strokeStyle = INK; g.lineWidth = 1.3; g.beginPath(); g.moveTo(LX - 8, gy); g.lineTo(W - RX, gy); g.stroke();
  if (man && 1.75 * k >= 14) person(g, X(x1 - 1), gy, 1.75 * k);
  const M = row(marks.map(m => ({ n: m.n, x: X(m.x), y: Y(m.h) })), LX + R, W - RX - R, () => 2 * R + 4);
  for (const m of M) lead(g, m.bx, 18 + R, m.x, m.y);
  for (const m of M) badge(g, m.n, m.bx, 18);
  scaleBar(g, W - RX - 120, gy + 22, k, 80);
  return done({ man: man && 1.75 * k >= 14 });
}
// Someone 1.75 m tall, for the size of it
function person(g, x, y, h) {
  const u = h / 100, at = (a, b) => [x + a * u, y - b * u];
  g.fillStyle = INK; g.strokeStyle = INK; g.lineCap = 'round';
  g.beginPath(); g.arc(...at(0, 92), 7.5 * u, 0, 7); g.fill();
  const limb = (w, ...p) => { g.lineWidth = w * u; g.beginPath(); p.forEach((q, i) => (i ? g.lineTo(...at(...q)) : g.moveTo(...at(...q)))); g.stroke(); };
  limb(17, [0, 74], [0, 52]); limb(8, [-4, 48], [-6, 4]); limb(8, [4, 48], [7, 4]); limb(6, [-9, 76], [-14, 48]); limb(6, [9, 76], [14, 48]);
}
function surface(g, G, X, Y, line) {
  for (const r of rsRuns(G.profile)) {
    g.beginPath(); r.forEach((q, i) => (i ? g.lineTo(X(q[0]), Y(q[1])) : g.moveTo(X(q[0]), Y(q[1]))));
    if (line) { g.strokeStyle = GREEN; g.lineWidth = 1.8; g.stroke(); }
    else { g.lineTo(X(r[r.length - 1][0]), Y(0)); g.lineTo(X(r[0][0]), Y(0)); g.closePath(); g.fillStyle = 'rgba(31,127,99,.11)'; g.fill(); }
  }
}
function reached(g, G, X, Y) {
  g.strokeStyle = RED; g.lineWidth = 3;
  for (const l of G.hits) { g.beginPath(); if (l.length === 1) g.arc(X(l[0][0]), Y(l[0][1]), 1.6, 0, 7); else l.forEach((q, i) => (i ? g.lineTo(X(q[0]), Y(q[1])) : g.moveTo(X(q[0]), Y(q[1])))); g.stroke(); }
}

/* The idea of the method: a sphere resting on two masts, and what stands under it. Not the design's own. */
export function sphereDrawn() {
  const h = 300, { g, done } = board(h), gy = 262, k = 7.2, Rs = 24, X = x => 400 + x * k, Y = z => gy - z * k;
  // Two masts 18 m tall and 32 m apart; the sphere rests on both, and rolls down to the ground outside
  const H = 18, a = 16, cz = H + Math.sqrt(Rs * Rs - a * a), run = Math.sqrt(H * (2 * Rs - H));
  const arc = (x, z, r, a0, a1) => { const o = []; for (let i = 0; i <= 40; i++) { const t = a0 + (a1 - a0) * i / 40; o.push([x + r * Math.cos(t), z + r * Math.sin(t)]); } return o; };
  const side = s => arc(s * (a + run), Rs, Rs, -Math.PI / 2, s > 0 ? -Math.PI / 2 - Math.asin(run / Rs) : -Math.PI / 2 + Math.asin(run / Rs));
  const mid = arc(0, cz, Rs, -Math.PI / 2 - Math.asin(a / Rs), -Math.PI / 2 + Math.asin(a / Rs));
  const under = [...side(-1), ...mid, ...side(1).reverse()], line = (p, c, w, dash) => { g.strokeStyle = c; g.lineWidth = w; g.setLineDash(dash || []); g.beginPath(); p.forEach((q, i) => (i ? g.lineTo(X(q[0]), Y(q[1])) : g.moveTo(X(q[0]), Y(q[1])))); g.stroke(); g.setLineDash([]); };
  g.fillStyle = 'rgba(31,127,99,.13)'; g.beginPath(); under.forEach((q, i) => (i ? g.lineTo(X(q[0]), Y(q[1])) : g.moveTo(X(q[0]), Y(q[1])))); g.closePath(); g.fill();
  g.save(); g.beginPath(); g.rect(0, 0, W, gy); g.clip();
  for (const [x, z] of [[-(a + run), Rs], [0, cz], [a + run, Rs]]) { g.fillStyle = 'rgba(0,82,204,.05)'; g.strokeStyle = '#7EA6E6'; g.lineWidth = 1.2; g.setLineDash([6, 4]); g.beginPath(); g.arc(X(x), Y(z), Rs * k, 0, 7); g.fill(); g.stroke(); g.setLineDash([]); }
  g.restore();
  line(under, GREEN, 2.2);
  for (const s of [-1, 1]) { g.fillStyle = '#4A566B'; g.beginPath(); g.moveTo(X(s * a) - 4, gy); g.lineTo(X(s * a) - 1, Y(H)); g.lineTo(X(s * a) + 1, Y(H)); g.lineTo(X(s * a) + 4, gy); g.fill(); }
  // A busbar under the sphere, and one beyond the masts that it reaches
  const post = (x, z, c) => { line([[x, 0], [x, z - 1.6]], '#6A7689', 3); line([[x, z - 1.6], [x, z]], '#B9724A', 5); g.fillStyle = c; g.beginPath(); g.arc(X(x), Y(z), 4.5, 0, 7); g.fill(); };
  for (const x of [-6, 0, 6]) post(x, 7, ACCENT);
  post(31, 7, RED);
  line([[-(a + run) - 12, 0], [a + run + 12, 0]], INK, 1.6);
  line([[0, cz], [0, cz - Rs]], INK, 1);
  words(g, 'Radius S', X(0) + 7, Y(cz - 4), { size: 12, bold: true });
  words(g, 'Mast', X(-a) - 10, Y(H) - 6, { size: 12, align: 'right' });
  words(g, 'Shielded', X(0) + 8, Y(9.4), { size: 12, bold: true, align: 'left', color: GREEN });
  words(g, 'Exposed', X(31), Y(7) - 11, { size: 12, bold: true, align: 'center', color: RED });
  words(g, 'Ground', X(-(a + run) - 11), gy + 17, { size: 11, color: MUTED });
  return done();
}

/* How much of each switchyard's conductor the sphere reaches as its radius changes, a line for each. */
const TINTS = ['#0052CC', '#B9724A', '#1F7F63', '#7A4FA3', '#5B6780'];
export function sweepOf(L) {
  const rows = Math.ceil(L.yards.length / 2), h = 290 + rows * 19, { g, done } = board(h), x0 = 58, x1 = W - 24, y0 = 236, y1 = 24, lo = L.sweep[0].R, hi = L.sweep[L.sweep.length - 1].R;
  const X = r => x0 + (r - lo) / (hi - lo) * (x1 - x0), Y = v => y0 - v * (y0 - y1);
  for (const v of [0, 0.25, 0.5, 0.75, 1]) { g.strokeStyle = v ? RULE : INK; g.lineWidth = v ? 0.8 : 1.2; g.beginPath(); g.moveTo(x0, Y(v)); g.lineTo(x1, Y(v)); g.stroke(); words(g, v * 100 + '%', x0 - 8, Y(v) + 4, { size: 11, align: 'right', color: MUTED }); }
  g.strokeStyle = INK; g.lineWidth = 1; g.setLineDash([5, 4]); g.beginPath(); g.moveTo(X(L.Rs), y0); g.lineTo(X(L.Rs), y1 - 6); g.stroke(); g.setLineDash([]);
  const right = X(L.Rs) > x1 - 120;
  words(g, L.Rs + ' m, as set', X(L.Rs) + (right ? -6 : 6), y1 - 2, { size: 11.5, bold: true, align: right ? 'right' : 'left' });
  for (const q of L.sweep) if (q.R !== L.Rs || !L.sweep.some(v => v !== q && Math.abs(v.R - q.R) < 2)) words(g, q.R + ' m', X(q.R), y0 + 17, { size: 11, align: 'center', color: MUTED });
  words(g, 'Radius of the sphere', (x0 + x1) / 2, y0 + 34, { size: 11.5, align: 'center' });
  L.yards.forEach((y, i) => {
    const c = TINTS[i % TINTS.length];
    g.strokeStyle = c; g.lineWidth = 2.4; g.beginPath(); L.sweep.forEach((q, j) => (j ? g.lineTo(X(q.R), Y(q.by[i])) : g.moveTo(X(q.R), Y(q.by[i])))); g.stroke();
    for (const q of L.sweep) { g.fillStyle = c; g.beginPath(); g.arc(X(q.R), Y(q.by[i]), 3.4, 0, 7); g.fill(); }
    const kx = x0 + (i % 2) * 370, ky = y0 + 52 + Math.floor(i / 2) * 19;
    g.lineWidth = 2.4; g.beginPath(); g.moveTo(kx, ky - 4); g.lineTo(kx + 22, ky - 4); g.stroke();
    words(g, y.name, kx + 29, ky, { size: 12 });
  });
  return done();
}
