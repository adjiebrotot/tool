/* Drawing sheets for the farm tools: lines, circles, words and tables in millimetres of paper, kept as a
   list and written out as SVG (which page-pdf/ turns into a PDF) or as DXF.

   Sheet and fields to ISO 5457, title block to ISO 7200, line widths to ISO 128, letter heights to ISO 3098.
   The DXF holds the whole sheet at the plan's scale, moved so that the plan stands on its true map
   coordinates: what is measured off the plan in CAD is the farm itself. Contours and turbines carry levels.

     const S = new Sheet('A0'); S.line(pts, { w: .35, layer: 'C-ROAD' }); S.text(x, y, 'T01'); S.svg() */
import { dxfText } from '../substation-designer/builder/js/dxf-lines.js';
import { dateText } from '../substation-designer/builder/js/drawstyle.js';
export { dateText };
export const SIZES = { A0: [1189, 841], A1: [841, 594], A2: [594, 420], A3: [420, 297], E: [1117.6, 863.6], D: [863.6, 558.8], C: [558.8, 431.8], B: [431.8, 279.4] };
export const ANSI = { A0: 'E', A1: 'D', A2: 'C', A3: 'B' };
export const SCALES = [100, 200, 500, 1000, 2000, 2500, 5000, 10000, 20000, 25000, 50000, 100000, 200000];
// Heights of capitals in mm: headings, words, small words, the title block's labels; and the width of the notes' column
const TYPE = { A0: { h: 5, b: 3.5, s: 2.5, l: 2, col: 180 }, A1: { h: 3.5, b: 2.5, s: 1.9, l: 1.8, col: 180 }, A2: { h: 3.5, b: 2, s: 1.8, l: 1.6, col: 146 }, A3: { h: 2.5, b: 1.8, s: 1.5, l: 1.4, col: 112 } };
const CAP = 0.7, INK = '#111111', f2 = v => (Math.round(v * 100) / 100).toString(), esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const FONT = "'DM Sans', Arial, Helvetica, sans-serif";
export const DASH = { hidden: [3, 1.2], centre: [9, 1.4, 1, 1.4], phantom: [11, 1.4, 1, 1.4, 1, 1.4], fine: [1.8, 1.1] };
// The wider of the site's font and the one a sheet falls back to. Measured at 14 px: DM Sans is drawn wider at
// small sizes, and at 14 px it is as wide as the one the PDF carries. Where it is not loaded, Arial and 7.5%.
let ruler = null; const widths = new Map();
function wide(s, bold) {
  const k = (bold ? 'b' : 'n') + s; if (widths.has(k)) return widths.get(k); if (!ruler) ruler = document.createElement('canvas').getContext('2d');
  const [own, spare] = [FONT, 'Arial, Helvetica, sans-serif'].map(f => { ruler.font = (bold ? '700 ' : '400 ') + '14px ' + f; return ruler.measureText(s).width / 14; });
  if (Math.abs(own - spare) < 1e-6) return spare * 1.075; const w = Math.max(own, spare); widths.set(k, w); return w;
}

export class Sheet {
  constructor(size, o = {}) {
    this.key = size; this.format = o.ansi ? ANSI[size] : size; this.size = SIZES[this.format]; this.T = TYPE[size]; this.ansi = !!o.ansi; this.list = []; this.boxes = []; this.ink = new Map(); this.win = null;
    const [W, H] = this.size; this.fr = { x0: 20, y0: 10, x1: W - 10, y1: H - 10 }; this.colX = this.fr.x1 - this.T.col; this.at = null;
  }
  /* Everything drawn inside f is cut off at a rectangle */
  inside(r, f) { const was = this.win; this.win = r; f(); this.win = was; }
  line(p, o = {}) {
    if (!p || p.length < 2) return; const shut = !!o.shut, put = l => this.list.push({ t: 'l', p: l, ...o, shut: shut && (!this.win || l.whole) });
    if (!this.win) { put(p); return; }
    if (o.fill) { const q = clipArea(p, this.win); if (q.length > 2) this.list.push({ t: 'l', p: q, ...o, shut: true, w: 0 }); if (!o.w) return; }
    clipLine(shut ? p.concat([p[0]]) : p, this.win, o.z).forEach(l => this.list.push({ t: 'l', p: l, ...o, fill: null, shut: false }));
  }
  // Lines at 45 degrees inside an area
  hatch(rings, gap, o = {}) {
    const q = rings.map(r => r.map(p => [p[0] + p[1], p[0] - p[1]])), us = q.flat().map(p => p[0]), lo = Math.min(...us), hi = Math.max(...us), g = gap * Math.SQRT2;
    for (let u = Math.ceil(lo / g) * g; u < hi; u += g) { const c = []; q.forEach(r => r.forEach((a, i) => { const b = r[(i + 1) % r.length]; if ((a[0] > u) !== (b[0] > u)) c.push(a[1] + (b[1] - a[1]) * (u - a[0]) / (b[0] - a[0])); })); c.sort((x, y) => x - y); for (let i = 1; i < c.length; i += 2) this.line([[(u + c[i - 1]) / 2, (u - c[i - 1]) / 2], [(u + c[i]) / 2, (u - c[i]) / 2]], o); }
  }
  circle(x, y, r, o = {}) { if (this.win && (x - r < this.win.x0 || x + r > this.win.x1 || y - r < this.win.y0 || y + r > this.win.y1)) { const n = 96, p = []; for (let i = 0; i <= n; i++) p.push([x + r * Math.cos(i / n * 2 * Math.PI), y + r * Math.sin(i / n * 2 * Math.PI)]); this.line(p, { ...o, fill: null }); return; } this.list.push({ t: 'c', x, y, r, ...o }); }
  // Many small filled rectangles of one colour, as one shape: shading
  tiles(r, o) { if (r.length) this.list.push({ t: 'r', r, ...o }); }
  width(s, cap = this.T.b, bold = false) { return wide(String(s), bold) * cap / CAP; }
  box(x, y, s, o = {}) { // where a line of text would lie; y is its foot
    const cap = o.cap || this.T.b, w = this.width(s, cap, o.b), a = o.a === 'middle' ? w / 2 : o.a === 'end' ? w : 0, r = (o.rot || 0) * Math.PI / 180, c = Math.cos(r), n = Math.sin(r), q = [[-a, 0.25 * cap], [w - a, 0.25 * cap], [w - a, -cap], [-a, -cap]].map(p => [x + p[0] * c + p[1] * n, y - p[0] * n + p[1] * c]);
    return { x0: Math.min(...q.map(p => p[0])), y0: Math.min(...q.map(p => p[1])), x1: Math.max(...q.map(p => p[0])), y1: Math.max(...q.map(p => p[1])) };
  }
  text(x, y, s, o = {}) { if (s == null || s === '') return null; const b = this.box(x, y, s, o); if (this.win && !o.over && (b.x0 < this.win.x0 || b.x1 > this.win.x1 || b.y0 < this.win.y0 || b.y1 > this.win.y1)) return null; this.boxes.push({ ...b, s: String(s), rot: o.rot || 0 }); this.list.push({ t: 't', x, y, s: String(s), ...o, cap: o.cap || this.T.b }); return b; }
  // Broken into lines no wider than w; gives how many
  wrap(x, y, s, w, o = {}) { const cap = o.cap || this.T.b, lines = []; let l = ''; String(s).split(' ').forEach(q => { const t = l ? l + ' ' + q : q; if (this.width(t, cap, o.b) > w && l) { lines.push(l); l = q; } else l = t; }); if (l) lines.push(l); lines.forEach((t, i) => this.text(x, y + i * cap * 1.6, t, o)); return lines.length; }
  /* Marks of what is drawn on the plan, so words look for bare paper */
  mark(p, weight = 1) { for (let i = 1; i < p.length; i++) { const a = p[i - 1], b = p[i], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 1.5)); for (let k = 0; k <= n; k++) { const c = Math.floor((a[0] + (b[0] - a[0]) * k / n) / 1.5) + ',' + Math.floor((a[1] + (b[1] - a[1]) * k / n) / 1.5); this.ink.set(c, Math.max(this.ink.get(c) || 0, weight)); } } }
  under(b) { let s = 0; for (let x = Math.floor(b.x0 / 1.5); x <= Math.floor(b.x1 / 1.5); x++) for (let y = Math.floor(b.y0 / 1.5); y <= Math.floor(b.y1 / 1.5); y++) s += this.ink.get(x + ',' + y) || 0; return s; }
  hits(b, m = 0.4) { return this.boxes.some(q => q.x0 < b.x1 + m && q.x1 > b.x0 - m && q.y0 < b.y1 + m && q.y1 > b.y0 - m); }
  /* A name beside a point: of the places round it, the one over the least ink and over no other words.
     must: false leaves it out where none is free. */
  name(x, y, s, r, o = {}) {
    const cap = o.cap || this.T.b, m = cap * 0.5; let best = null;
    for (const far of [0, 1.5, 3.5, 6, 10, 15]) { const d = r + 0.8 + far; [['start', d, m, 0], ['end', -d, m, 0.2], ['start', d * 0.75, -d * 0.7, 0.5], ['start', d * 0.75, d * 0.7 + cap, 0.5], ['end', -d * 0.75, -d * 0.7, 0.6], ['end', -d * 0.75, d * 0.7 + cap, 0.6], ['middle', 0, -d, 0.7], ['middle', 0, d + cap, 0.7]].forEach(q => { const p = { ...o, a: q[0] }, b = this.box(x + q[1], y + q[2], s, p); if (this.hits(b) || (this.win && (b.x0 < this.win.x0 || b.x1 > this.win.x1 || b.y0 < this.win.y0 || b.y1 > this.win.y1))) return; const c = this.under(b) + q[3] + far * 0.6; if (!best || c < best.c) best = { c, q, p }; }); if (best && best.c < 1.5) break; }
    if (!best) return o.must === false ? null : this.text(x + r + 1, y + m, s, { ...o, a: 'start' }); if (best.q[1] && Math.hypot(best.q[1], best.q[2]) > r + 4.5 + cap) this.line([[x, y], [x + best.q[1] * 0.92, y + best.q[2]]], { w: 0.13, layer: o.layer || 'G-ANNO-TEXT' }); return this.text(x + best.q[1], y + best.q[2], s, best.p);
  }
  // A dimension between two points, its figure over the line; off: how far the line stands from them
  dim(a, b, off, s, o = {}) {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, ux = (b[0] - a[0]) / l, uy = (b[1] - a[1]) / l, nx = uy * off, ny = -ux * off, A = [a[0] + nx, a[1] + ny], B = [b[0] + nx, b[1] + ny], L = { w: 0.18, layer: 'G-ANNO-DIMS' }, k = Math.sign(off) || 1, h = 2.2;
    [[a, A], [b, B]].forEach(([p, q]) => this.line([[p[0] + uy * k * 0.8, p[1] - ux * k * 0.8], [q[0] + uy * k * 1.2, q[1] - ux * k * 1.2]], L)); this.line([A, B], L);
    [[A, 1], [B, -1]].forEach(([p, d]) => this.line([p, [p[0] + (ux * h - uy * 0.35) * d, p[1] + (uy * h + ux * 0.35) * d], [p[0] + (ux * h + uy * 0.35) * d, p[1] + (uy * h - ux * 0.35) * d]], { fill: INK, w: 0, shut: true, layer: 'G-ANNO-DIMS' }));
    let rot = -Math.atan2(uy, ux) * 180 / Math.PI; if (rot > 90.1) rot -= 180; if (rot <= -89.9) rot += 180; const r = rot * Math.PI / 180, g = 0.9; this.text((A[0] + B[0]) / 2 - Math.sin(r) * g, (A[1] + B[1]) / 2 - Math.cos(r) * g, s, { cap: o.cap || this.T.s, a: 'middle', rot, layer: 'G-ANNO-DIMS', over: true });
  }
  /* A ruled table. cols: [{ head, w, a }]; the last rows may be totals. Gives its box */
  table(x, y, t) {
    const cap = t.cap || this.T.b, p = cap * 2.08, W = t.cols.reduce((s, c) => s + c.w, 0), n = t.rows.length + 1, y0 = t.title ? y + cap * 2.1 : y, L = { layer: 'G-ANNO-TABL' }; if (t.title) this.text(x, y + cap * 1.1, t.title, { cap, b: true, layer: 'G-ANNO-TEXT' });
    this.line([[x, y0], [x + W, y0], [x + W, y0 + p], [x, y0 + p]], { fill: '#E9E9E9', w: 0, shut: true, layer: 'G-ANNO-TABL', soft: true }); this.line([[x, y0], [x + W, y0], [x + W, y0 + n * p], [x, y0 + n * p]], { w: 0.35, shut: true, ...L }); for (let i = 1; i < n; i++) this.line([[x, y0 + i * p], [x + W, y0 + i * p]], { w: i === 1 ? 0.35 : 0.13, ...L });
    let cx = x; t.cols.forEach((c, k) => { if (k) this.line([[cx, y0], [cx, y0 + n * p]], { w: 0.13, ...L }); [c.head].concat(t.rows.map(r => r[k])).forEach((s, i) => { const end = i && c.a === 'end'; this.text(end ? cx + c.w - 1 : cx + 1, y0 + (i + 0.5) * p + cap / 2, s, { cap, b: !i || (t.total && i === n - 1), a: end ? 'end' : 'start', layer: 'G-ANNO-TEXT' }); }); cx += c.w; });
    return { x0: x, y0: y, x1: x + W, y1: y0 + n * p };
  }
  // The widths a table's words ask for
  cols(defs, rows, cap = this.T.b) { return defs.map((d, k) => ({ head: d[0], a: d[1] || 'start', w: Math.max(this.width(d[0], cap, true), ...rows.map(r => this.width(r[k] == null ? '' : r[k], cap))) + 3 })); }
  tableH(rows, cap = this.T.b, title = true) { return (rows + 1) * cap * 2.08 + (title ? cap * 2.1 : 0); }

  /* ── The sheet's frame, fields and centring marks (ISO 5457) ── */
  frame() {
    const [W, H] = this.size, f = this.fr, L = 'G-ANNO-BORD', r = (x0, y0, x1, y1, w) => this.line([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], { w, shut: true, layer: L }), c = (a, b) => this.line([a, b], { w: 0.7, layer: L }), s = this.T.s; r(f.x0, f.y0, f.x1, f.y1, 0.7);
    c([W / 2, 0], [W / 2, f.y0 + 5]); c([W / 2, H], [W / 2, f.y1 - 5]); c([0, H / 2], [f.x0 + 5, H / 2]); c([W, H / 2], [f.x1 - 5, H / 2]);
    // Fields of 50 mm from the axes, numbered from the left and lettered from the top; to ASME from the right and the bottom
    const cut = (lo, hi, mid) => { const n = v => Math.max(1, Math.round(v / 50 + 0.05)), e = [lo]; for (let i = 1 - n(mid - lo); i < n(hi - mid); i++) e.push(mid + 50 * i); e.push(hi); return e; }, xs = cut(f.x0, f.x1, W / 2), ys = cut(f.y0, f.y1, H / 2), AZ = 'ABCDEFGHJKLMNPQRSTUVWXYZ', nx = xs.length - 1, ny = ys.length - 1, thin = (a, b) => this.line([a, b], { w: 0.35, layer: L });
    for (let i = 1; i < nx; i++) { if (Math.abs(xs[i] - W / 2) < 1) continue; thin([xs[i], f.y0 - 5], [xs[i], f.y0]); thin([xs[i], f.y1], [xs[i], f.y1 + 5]); } for (let j = 1; j < ny; j++) { if (Math.abs(ys[j] - H / 2) < 1) continue; thin([f.x0 - 5, ys[j]], [f.x0, ys[j]]); thin([f.x1, ys[j]], [f.x1 + 5, ys[j]]); }
    const o = { cap: s, a: 'middle', layer: L }; for (let i = 0; i < nx; i++) { const x = (xs[i] + xs[i + 1]) / 2 + (nx % 2 ? 0 : 0), t = String(this.ansi ? nx - i : i + 1); this.text(x, 5 + s / 2, t, o); this.text(x, H - 5 + s / 2, t, o); } for (let j = 0; j < ny; j++) { const y = (ys[j] + ys[j + 1]) / 2 + s / 2, t = AZ[this.ansi ? ny - 1 - j : j]; this.text(f.x0 - 4, y, t, o); this.text(W - 4.6, y, t, o); }
    this.line([[this.colX, f.y0], [this.colX, f.y1]], { w: 0.7, layer: L });
  }
  /* ── The title block (ISO 7200), from the foot of the notes' column up. m holds its fields ── */
  title(m) {
    const T = this.T, x0 = this.colX, W = T.col, L = 'G-ANNO-TTLB', big = Math.min(5, T.h * 1.4), row = (y, h, cells) => { let x = x0; cells.forEach(c => { const w = W * c.w; this.line([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], { w: 0.35, shut: true, layer: L }); this.text(x + 1.4, y + 1 + T.l, c.lab, { cap: T.l, c: '#6B6B6B', layer: L }); if (c.f) c.f(x, y, w, h); else { let cap = c.cap || T.b, s = String(c.val || '–'); while (this.width(s, cap, true) > w - 3 && cap > T.l) cap *= 0.94; while (this.width(s, cap, true) > w - 3 && s.length > 2) s = s.slice(0, -2) + '…'; this.text(c.mid ? x + w / 2 : x + 1.4, y + h - 1.5, s, { cap, b: true, a: c.mid ? 'middle' : 'start', layer: L }); } x += w; }); };
    const h1 = T.l + T.b + 5, H = { foot: T.l * 3.4 + 3, no: T.l + big + 5, st: T.l + T.b + 6, dt: h1, by: h1, ti: T.l + 2 * T.h * 1.55 + 5, pr: h1, own: T.l + T.b + 9 }, tot = Object.values(H).reduce((a, b) => a + b, 0); let y = this.fr.y1 - tot; const top = y; this.line([[x0, y], [x0 + W, y]], { w: 0.7, layer: L });
    row(y, H.own, [{ w: 0.26, lab: 'Owner logo', f: (x, yy, w, h) => this.line([[x + 2, yy + T.l + 2.4], [x + w - 2, yy + T.l + 2.4], [x + w - 2, yy + h - 1.6], [x + 2, yy + h - 1.6]], { w: 0.18, shut: true, dash: [1, 1], layer: L }) }, { w: 0.74, lab: 'Owner / client', val: m.owner }]); y += H.own;
    row(y, H.pr, [{ w: 0.5, lab: 'Project', val: m.project }, { w: 0.5, lab: 'Site / location', val: m.site }]); y += H.pr;
    row(y, H.ti, [{ w: 1, lab: 'Drawing title', f: (x, yy) => [m.title, m.what].forEach((s, i) => { let cap = T.h; while (this.width(s, cap, true) > W - 3) cap *= 0.94; this.text(x + 1.4, yy + T.l + 2.6 + T.h * (1 + 1.5 * i), s, { cap, b: true, layer: L }); }) }]); y += H.ti;
    row(y, H.by, [['Designed', m.by], ['Drawn', m.drawn], ['Checked', m.chk], ['Approved', m.app]].map(q => ({ w: 0.25, lab: q[0], val: q[1] }))); y += H.by; row(y, H.dt, [{ w: 0.44, lab: 'Document type', val: m.type }, { w: 0.3, lab: 'Date of issue', val: dateText(m.date) }, { w: 0.26, lab: 'Language', val: 'en' }]); y += H.dt;
    row(y, H.st, [{ w: 0.4, lab: 'Status', val: m.status, mid: true, cap: T.h * 0.9 }, { w: 0.24, lab: 'Scale at ' + (this.ansi ? 'ANSI ' : '') + this.format, val: m.scale }, { w: 0.12, lab: 'Size', val: this.format }, { w: 0.24, lab: 'Projection', f: (x, yy, w, h) => { const r = Math.min(3.2, (h - T.l - 2.6) / 2), c = yy + T.l + 1.4 + (h - T.l - 1.4) / 2, a = x + w / 2, k = this.ansi ? -1 : 1, q = { w: 0.18, layer: L }; this.line([[a - k * 1.6 * r - r, c - r / 2 * (1)], [a - k * 1.6 * r + r, c - r], [a - k * 1.6 * r + r, c + r], [a - k * 1.6 * r - r, c + r / 2]], { ...q, shut: true }); this.circle(a + k * 1.6 * r, c, r, q); this.circle(a + k * 1.6 * r, c, r / 2, q); this.line([[a - 3 * r, c], [a + 3 * r, c]], { ...q, w: 0.13, dash: DASH.centre }); } }]); y += H.st;
    row(y, H.no, [{ w: 0.6, lab: 'Drawing no.', val: m.no, cap: big }, { w: 0.22, lab: 'Sheet', val: m.sheet, cap: T.h * 0.9 }, { w: 0.18, lab: 'Rev', val: m.rev, cap: big }]); y += H.no;
    ['Do not scale. Use figured dimensions.', m.datum].forEach((s, i) => this.text(x0 + 1.4, y + T.l * (1.35 + 1.6 * i) + 0.6, s, { cap: T.l, layer: L }));
    return top;
  }
  notes(y, list) { const T = this.T, x = this.colX + T.b * 1.7, w = T.col - T.b * 3.4; this.text(x, y + T.h, 'NOTES', { cap: T.h, b: true }); y += T.h * 2.3; list.forEach((s, i) => { this.text(x, y + T.b, i + 1 + '.', { layer: 'G-ANNO-NOTE' }); const n = this.wrap(x + T.b * 2.3, y + T.b, s, w - T.b * 2.3, { layer: 'G-ANNO-NOTE' }); y += n * T.b * 1.6 + T.b * 0.75; }); return y; }
  legend(y, list, head = 'LEGEND') { const T = this.T, x = this.colX + T.b * 1.7, w = T.b * 7.2, p = T.b * 2.35; this.text(x, y + T.h, head, { cap: T.h, b: true }); y += T.h * 2.4; list.forEach(q => { if (q.tall) { y = q.f(x, y) || y; return; } q.f(x, y + p / 2, w); this.text(x + w + T.b * 2, y + p / 2 + T.b / 2, q.s, { layer: 'G-ANNO-LEGN' }); y += p; }); return y; }

  /* ── Out ── */
  svg(o = {}) {
    const [W, H] = this.size, out = [], st = q => `${q.w ? ` stroke="${q.c || INK}" stroke-width="${q.w}"` : ' stroke="none"'}${q.dash ? ` stroke-dasharray="${q.dash.join(' ')}"` : ''}${q.op != null ? ` opacity="${q.op}"` : ''}`;
    this.list.forEach(q => {
      if (o.few && q.few === false) return;
      if (q.t === 'l') { if (!q.w && !q.fill && q.w !== undefined) return; if (q.w === undefined) q.w = 0.25; const d = 'M' + q.p.map(p => f2(p[0]) + ' ' + f2(p[1])).join('L') + (q.shut ? 'Z' : ''); out.push(`<path d="${d}" fill="${q.fill || 'none'}"${st(q)}/>`); }
      else if (q.t === 'c') out.push(`<circle cx="${f2(q.x)}" cy="${f2(q.y)}" r="${f2(q.r)}" fill="${q.fill || 'none'}"${st({ w: 0.25, ...q })}/>`);
      else if (q.t === 'r') out.push(`<path fill="${q.c}" d="${q.r.map(r => `M${f2(r[0])} ${f2(r[1])}h${f2(r[2])}v${f2(r[3])}h${f2(-r[2])}z`).join('')}"/>`);
      else { const fs = f2(q.cap / CAP), tr = q.rot ? ` transform="rotate(${f2(-q.rot)} ${f2(q.x)} ${f2(q.y)})"` : '', a = `x="${f2(q.x)}" y="${f2(q.y)}" font-size="${fs}"${q.b ? ' font-weight="700"' : ''}${q.a && q.a !== 'start' ? ` text-anchor="${q.a}"` : ''}${tr}`; if (q.halo) { const w = this.width(q.s, q.cap, q.b), k = q.a === 'middle' ? w / 2 : q.a === 'end' ? w : 0; out.push(`<rect x="${f2(q.x - k - 0.5)}" y="${f2(q.y - q.cap - 0.5)}" width="${f2(w + 1)}" height="${f2(q.cap * 1.3 + 0.8)}" fill="#FFFFFF"${q.halo < 1 ? ` opacity="${q.halo}"` : ''}${tr}/>`); } out.push(`<text ${a} fill="${q.c || INK}">${esc(q.s)}</text>`); }
    });
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}mm" height="${H}mm" viewBox="0 0 ${W} ${H}" font-family="${FONT}" stroke-linejoin="round" stroke-linecap="butt"><rect width="${W}" height="${H}" fill="#FFFFFF"/>${out.join('')}</svg>`;
  }
  /* Words over words: pairs whose boxes meet by more than a hair (for the audits) */
  clashes() { const B = this.boxes, out = [], g = new Map(); B.forEach((b, i) => { for (let x = Math.floor(b.x0 / 40); x <= Math.floor(b.x1 / 40); x++) for (let y = Math.floor(b.y0 / 40); y <= Math.floor(b.y1 / 40); y++) { const k = x + ',' + y, l = g.get(k) || []; l.forEach(j => { const a = B[j], ox = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0), oy = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0); if (ox > 0.4 && oy > 0.4 && !((a.rot || b.rot) && ox * oy < 6)) { const p = a.s + ' / ' + b.s; if (!out.includes(p)) out.push(p); } }); l.push(i); g.set(k, l); } }); return out; }
}

/* ── Cutting off at a rectangle ── */
export function clipLine(p, r, z) {
  const out = []; let run = null; const end = () => { if (run && run.length > 1) out.push(run); run = null; }; void z;
  for (let i = 1; i < p.length; i++) {
    const a = p[i - 1], b = p[i], dx = b[0] - a[0], dy = b[1] - a[1]; let t0 = 0, t1 = 1, ok = true;
    for (const [d, q] of [[-dx, a[0] - r.x0], [dx, r.x1 - a[0]], [-dy, a[1] - r.y0], [dy, r.y1 - a[1]]]) { if (d === 0) { if (q < 0) ok = false; } else { const t = q / d; if (d < 0) { if (t > t1) ok = false; else if (t > t0) t0 = t; } else if (t < t0) ok = false; else if (t < t1) t1 = t; } }
    if (!ok || t0 > t1) { end(); continue; } const A = t0 > 0 ? [a[0] + t0 * dx, a[1] + t0 * dy] : a, B = t1 < 1 ? [a[0] + t1 * dx, a[1] + t1 * dy] : b; if (!run || t0 > 0) { end(); run = [A]; } run.push(B); if (t1 < 1) end();
  }
  end(); return out;
}
export function clipArea(p, r) {
  let q = p; for (const [ax, lim, k] of [[0, r.x0, 1], [0, r.x1, -1], [1, r.y0, 1], [1, r.y1, -1]]) { const o = [], inn = v => (v[ax] - lim) * k >= 0; for (let i = 0; i < q.length; i++) { const a = q[(i + q.length - 1) % q.length], b = q[i], A = inn(a), B = inn(b); if (A !== B) { const t = (lim - a[ax]) / (b[ax] - a[ax]); o.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); } if (B) o.push(b); } q = o; if (!q.length) break; } return q;
}

/* ── DXF ── R12, in metres: at(x, y) turns the sheet's millimetres into the map's coordinates, k is metres to a
   millimetre of paper. Several sheets stand side by side. */
const LAYERS = { 'C-PROP-LINE': [6, 'PHANTOM'], 'C-TOPO-EXST': [8, 'DASHED'], 'C-TOPO-FNSH': [7], 'C-ROAD': [30], 'C-ROAD-EXST': [9], 'C-ERTH-CUTT': [1], 'C-ERTH-FILL': [5], 'C-PADS': [2], 'C-HOME': [1], 'C-HOME-DIST': [1, 'DASHED'], 'C-KEEP': [8], 'S-FNDN': [9, 'DASHED'], 'E-WTUR': [7], 'E-WTUR-ROTR': [4], 'E-GRID': [6], 'E-CABL': [34], 'E-BATT': [3], 'G-ANNO-TEXT': [7], 'G-ANNO-NOTE': [7], 'G-ANNO-LEGN': [7], 'G-ANNO-DIMS': [7], 'G-ANNO-TABL': [8], 'G-ANNO-BORD': [7], 'G-ANNO-TTLB': [7], 'G-ANNO-SECT': [7, 'CENTER'] };
export function dxf(sheets) {
  const out = [], g = (c, v) => out.push(String(c), String(v)), n = v => (Math.round(v * 1000) / 1000).toString(), used = new Set(['G-ANNO-TEXT']); sheets.forEach(s => s.S.list.forEach(q => used.add(q.layer || 'G-ANNO-TEXT'))); const k0 = sheets[0].k;
  g(0, 'SECTION'); g(2, 'HEADER'); g(9, '$ACADVER'); g(1, 'AC1009'); g(9, '$INSUNITS'); g(70, 6); g(9, '$MEASUREMENT'); g(70, 1); g(9, '$LTSCALE'); g(40, n(k0)); g(0, 'ENDSEC');
  g(0, 'SECTION'); g(2, 'TABLES'); const LT = { DASHED: DASH.hidden, CENTER: DASH.centre, PHANTOM: DASH.phantom }; g(0, 'TABLE'); g(2, 'LTYPE'); g(70, 4); g(0, 'LTYPE'); g(2, 'CONTINUOUS'); g(70, 0); g(3, 'Solid line'); g(72, 65); g(73, 0); g(40, 0);
  Object.keys(LT).forEach(k => { g(0, 'LTYPE'); g(2, k); g(70, 0); g(3, k[0] + k.slice(1).toLowerCase()); g(72, 65); g(73, LT[k].length); g(40, LT[k].reduce((a, b) => a + b, 0)); LT[k].forEach((v, i) => g(49, i % 2 ? -v : v)); }); g(0, 'ENDTAB');
  g(0, 'TABLE'); g(2, 'LAYER'); g(70, used.size); [...used].sort().forEach(l => { const q = LAYERS[l] || LAYERS[l.replace(/-C\d+$/, '')] || [7]; g(0, 'LAYER'); g(2, l); g(70, 0); g(62, /-C\d+$/.test(l) ? [6, 5, 32, 200, 3, 4, 30][(+l.split('-C').pop() - 1) % 7] : q[0]); g(6, q[1] || 'CONTINUOUS'); }); g(0, 'ENDTAB'); g(0, 'ENDSEC'); g(0, 'SECTION'); g(2, 'ENTITIES');
  sheets.forEach(({ S, at, k }) => {
    S.list.forEach(q => {
      const L = q.layer || 'G-ANNO-TEXT', z = q.z == null ? 0 : q.z;
      if (q.t === 'l') { if (q.soft || q.p.length < 2) return; g(0, 'POLYLINE'); g(8, L); if (q.dash && !(LAYERS[L] || [])[1]) g(6, q.dash.length > 4 ? 'PHANTOM' : q.dash.length > 2 ? 'CENTER' : 'DASHED'); g(66, 1); g(10, 0); g(20, 0); g(30, n(z)); g(70, q.shut ? 1 : 0); q.p.forEach(p => { const w = p.length > 3 ? [p[2], p[3]] : at(p[0], p[1]); g(0, 'VERTEX'); g(8, L); g(10, n(w[0])); g(20, n(w[1])); g(30, n(z)); }); g(0, 'SEQEND'); g(8, L); }
      else if (q.t === 'c') { const w = at(q.x, q.y); g(0, 'CIRCLE'); g(8, L); g(10, n(w[0])); g(20, n(w[1])); g(30, n(z)); g(40, n(q.r * k)); }
      else if (q.t === 't') { const w = at(q.x, q.y), j = q.a === 'middle' ? 1 : q.a === 'end' ? 2 : 0; g(0, 'TEXT'); g(8, L); g(10, n(w[0])); g(20, n(w[1])); g(30, 0); g(40, n(q.cap * k)); g(1, dxfText(q.s)); if (q.rot) g(50, n(q.rot)); if (j) { g(72, j); g(11, n(w[0])); g(21, n(w[1])); g(31, 0); } }
    });
  });
  g(0, 'ENDSEC'); g(0, 'EOF'); return out.join('\r\n') + '\r\n';
}

/* ── Where blocks of a known size go: the leftmost, then highest, free place on a sheet, or the next sheet ── */
export function pack(blocks, first, next, gap) {
  const sheets = [{ free: first.free, taken: first.taken.slice() }], step = 4;
  blocks.forEach(b => {
    for (let i = 0; ; i++) {
      if (i > 40) return; if (!sheets[i]) sheets.push({ free: next, taken: [] }); const s = sheets[i], f = s.free; let got = null;
      for (let x = f.x0; x + b.w <= f.x1 + 0.01 && !got; x += step) for (let y = f.y0; y + b.h <= f.y1 + 0.01; y += step) { const hit = s.taken.find(t => t.x0 < x + b.w + gap && t.x1 > x - gap && t.y0 < y + b.h + gap && t.y1 > y - gap); if (!hit) { got = { x, y }; break; } y = Math.max(y, Math.floor((hit.y1 + gap - f.y0) / step) * step + f.y0); }
      if (!got && !s.taken.length) got = { x: f.x0, y: f.y0 }; if (got) { b.sheet = i; b.x = got.x; b.y = got.y; s.taken.push({ x0: got.x, y0: got.y, x1: got.x + b.w, y1: got.y + b.h }); return; }
    }
  });
  // Spread out over the paper left: moving every block away from the leftmost by the same factor never makes two meet
  sheets.forEach((s, i) => { const B = blocks.filter(b => b.sheet === i); if (!B.length) return; const x0 = Math.min(...B.map(b => b.x)); let f = 1.7; B.forEach(b => { if (b.x > x0) f = Math.min(f, (s.free.x1 - b.w - x0) / (b.x - x0)); }); if (f > 1) B.forEach(b => { b.x = x0 + (b.x - x0) * f; }); });
  return sheets.length;
}
