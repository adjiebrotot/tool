/* Solar Farm Site Optimiser: a drawing sheet. Everything is in paper millimetres, y down. A sheet collects lines, areas and words and gives
 * them back as one SVG, which page-pdf turns into a vector PDF: no clip paths, patterns or styles, so what is on screen is
 * what is printed. Frame and fields to ISO 5457, title block to ISO 7200, line widths to ISO 128, letter heights to ISO 3098. */
export const PAPERS = { A4: [210, 297], A0: [1189, 841], A1: [841, 594], E: [1117.6, 863.6], D: [863.6, 558.8] };
const BASE = 'sheet and fields to ISO 5457, title block to ISO 7200, scales to ISO 5455, line widths and types to ISO 128, dimensions to ISO 129, contours to ISO 11091';
export const STANDARDS = {
  iso: { name: 'ISO', papers: ['A1', 'A0'], third: false, note: BASE },
  as1100: { name: 'AS 1100', papers: ['A1', 'A0'], third: true, note: 'AS 1100, on ISO A sheets in third angle projection, contours to ISO 11091' },
  bs8888: { name: 'BS 8888', papers: ['A1', 'A0'], third: false, note: `BS 8888, which takes the ISO set: ${BASE}` },
  asme: { name: 'ASME Y14', papers: ['D', 'E'], third: true, note: 'ASME Y14 sheet sizes in third angle projection, in metres, contours to ISO 11091' },
  sni: { name: 'SNI', papers: ['A1', 'A0'], third: false, note: `SNI, which takes the ISO set: ${BASE}` },
};
const FONT = "Arial, 'Liberation Sans', Helvetica, sans-serif", r2 = v => { const s = (Math.round(v * 100) / 100).toString(); return s === '-0' ? '0' : s; };
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
let pen = null; const EM = 1.36; // letter height to type size: a capital is 0.72 of the size
export function wide(s, h, bold) { const z = h * EM; if (typeof document === 'undefined') return String(s).length * z * (bold ? 0.56 : 0.52); if (!pen) pen = document.createElement('canvas').getContext('2d'); pen.font = `${bold ? 700 : 400} 100px Arial, "Liberation Sans", Helvetica, sans-serif`; return pen.measureText(String(s)).width * z / 100; }
export function wrap(s, h, w, bold) { const out = []; let l = ''; for (const q of String(s).split(' ')) { const t = l ? l + ' ' + q : q; if (l && wide(t, h, bold) > w) { out.push(l); l = q; } else l = t; } if (l) out.push(l); return out; }

/* A line cut to a rectangle, as the runs that are inside it. */
export function clipLine(p, b) {
  const out = []; let run = null; for (let i = 1; i < p.length; i++) {
    const [x0, y0] = p[i - 1], [x1, y1] = p[i], dx = x1 - x0, dy = y1 - y0; let a = 0, z = 1, ok = true; for (const [d, q] of [[-dx, x0 - b[0]], [dx, b[2] - x0], [-dy, y0 - b[1]], [dy, b[3] - y0]]) { if (Math.abs(d) < 1e-12) { if (q < 0) ok = false; } else { const t = q / d; if (d < 0) a = Math.max(a, t); else z = Math.min(z, t); } }
    if (!ok || a > z) { run = null; continue; } const s = [x0 + a * dx, y0 + a * dy], e = [x0 + z * dx, y0 + z * dy]; if (!run || a > 0) { run = [s]; out.push(run); } run.push(e); if (z < 1) run = null;
  } return out.filter(r => r.length > 1);
}
/* An area cut to a rectangle. */
export function clipArea(p, b) { let r = p; for (const [k, v, s] of [[0, b[0], 1], [0, b[2], -1], [1, b[1], 1], [1, b[3], -1]]) { const o = []; for (let i = 0; i < r.length; i++) { const a = r[(i + r.length - 1) % r.length], c = r[i], ia = s * (a[k] - v) >= 0, ic = s * (c[k] - v) >= 0; if (ia !== ic) { const t = (v - a[k]) / (c[k] - a[k]); o.push([a[0] + t * (c[0] - a[0]), a[1] + t * (c[1] - a[1])]); } if (ic) o.push(c); } r = o; if (!r.length) break; } return r; }

/* Whether two boxes on the sheet, each turned its own way, touch. */
function meets(a, b) { for (const [u, w] of [[a, b], [b, a]]) for (let i = 0; i < 2; i++) { const x = -(u[i + 1][1] - u[i][1]), y = u[i + 1][0] - u[i][0]; let p0 = Infinity, p1 = -Infinity, q0 = Infinity, q1 = -Infinity; for (const v of u) { const d = v[0] * x + v[1] * y; p0 = Math.min(p0, d); p1 = Math.max(p1, d); } for (const v of w) { const d = v[0] * x + v[1] * y; q0 = Math.min(q0, d); q1 = Math.max(q1, d); } if (p1 <= q0 || q1 <= p0) return false; } return true; }
export class Sheet {
  constructor(paper) { this.paper = paper; [this.W, this.H] = PAPERS[paper]; this.k = Math.min(this.W / 1189, this.H / 841) > 0.85 ? 1 : 0.72; this.o = []; this.words = []; }
  /* Letter heights for this paper: ISO 3098 steps, one down on the smaller sheet. */
  get t() { return this.k === 1 ? { s: 2.5, m: 3.5, l: 5, x: 7 } : { s: 1.8, m: 2.5, l: 3.5, x: 5 }; }
  path(d, o = {}) { if (!d) return; this.o.push(`<path d="${d}" fill="${o.fill || 'none'}"${o.fill && o.op != null ? ` fill-opacity="${o.op}"` : ''}${o.c === null ? '' : ` stroke="${o.c || '#000'}" stroke-width="${o.w || 0.25}"${o.dash ? ` stroke-dasharray="${o.dash}"` : ''} stroke-linejoin="round"${o.cap ? ` stroke-linecap="${o.cap}"` : ''}`}/>`); }
  line(p, o = {}) { this.path(p.map((q, i) => (i ? 'L' : 'M') + r2(q[0]) + ' ' + r2(q[1])).join('') + (o.close ? 'Z' : ''), o); }
  lines(l, o = {}) { this.path(l.filter(p => p.length > 1).map(p => p.map((q, i) => (i ? 'L' : 'M') + r2(q[0]) + ' ' + r2(q[1])).join('') + (o.close ? 'Z' : '')).join(''), o); }
  rect(x, y, w, h, o = {}) { this.path(`M${r2(x)} ${r2(y)}h${r2(w)}v${r2(h)}h${r2(-w)}Z`, o); }
  circle(x, y, r, o = {}) { this.o.push(`<circle cx="${r2(x)}" cy="${r2(y)}" r="${r2(r)}" fill="${o.fill || 'none'}" stroke="${o.c || '#000'}" stroke-width="${o.w || 0.25}"/>`); }
  /* ── Words keep off words ── every text's own box is kept, turned as it is turned. open() says
     whether a text would stand clear at a place, hold() keeps a place for one drawn later. */
  words4(s, x, y, o = {}) { const h = o.h || this.t.m, w = wide(s, h, o.b), a = o.a === 'c' ? -w / 2 : o.a === 'r' ? -w : 0, b = o.v === 'm' ? h / 2 : o.v === 't' ? h : 0, t = (o.turn || 0) * Math.PI / 180, c = Math.cos(t), n = Math.sin(t), g = 0.25; return [[a - g, b - h - g], [a + w + g, b - h - g], [a + w + g, b + g], [a - g, b + g]].map(([u, v]) => [x + u * c - v * n, y + u * n + v * c]); }
  hold(s, x, y, o) { this.words.push(this.words4(s, x, y, o)); }
  open(s, x, y, o) { const q = this.words4(s, x, y, o); return !this.words.some(w => meets(w, q)); }
  text(s, x, y, o = {}) {
    this.hold(s, x, y, o); const h = o.h || this.t.m, z = h * EM, a = { l: 'start', c: 'middle', r: 'end' }[o.a || 'l'], base = o.v === 'm' ? y + h / 2 : o.v === 't' ? y + h : y;
    if (o.bare) { const w = wide(s, h, o.b) + 1.2 * this.k, x0 = o.a === 'c' ? x - w / 2 : o.a === 'r' ? x - w + 0.6 : x - 0.6; const box = `<rect x="${r2(x0)}" y="${r2(base - h - 0.5)}" width="${r2(w)}" height="${r2(h + 1)}" fill="#fff"/>`; this.o.push(o.turn ? `<g transform="rotate(${r2(o.turn)} ${r2(x)} ${r2(y)})">${box}</g>` : box); }
    this.o.push(`<text x="${r2(x)}" y="${r2(base)}" font-size="${r2(z)}" text-anchor="${a}"${o.b ? ' font-weight="700"' : ''} fill="${o.c || '#000'}"${o.turn ? ` transform="rotate(${r2(o.turn)} ${r2(x)} ${r2(y)})"` : ''}>${esc(s)}</text>`);
  }
  image(url, x, y, w, h) { this.o.push(`<image href="${url}" x="${r2(x)}" y="${r2(y)}" width="${r2(w)}" height="${r2(h)}" preserveAspectRatio="xMidYMid meet"/>`); }
  svg() { return `<svg xmlns="http://www.w3.org/2000/svg" width="${this.W}mm" height="${this.H}mm" viewBox="0 0 ${this.W} ${this.H}" font-family="${FONT}"><rect width="${this.W}" height="${this.H}" fill="#fff"/>${this.o.join('')}</svg>`; }

  /* ── The frame ── with its fields and centring marks. Gives back the room inside. */
  frame() {
    const { W, H } = this, f = [20, 10, W - 10, H - 10]; this.rect(f[0], f[1], f[2] - f[0], f[3] - f[1], { w: 0.7 }); const mid = [W / 2, H / 2];
    for (const p of [[[mid[0], 0], [mid[0], 15]], [[mid[0], H], [mid[0], H - 15]], [[0, mid[1]], [25, mid[1]]], [[W, mid[1]], [W - 15, mid[1]]]]) this.line(p, { w: 0.7 });
    const L = 'ABCDEFGHJKLMNPQRSTUVWXYZ', nx = 2 * Math.round(W / 100), ny = 2 * Math.round(H / 100); const x = i => mid[0] + (i - nx / 2) * 50, y = i => mid[1] + (i - ny / 2) * 50;
    for (let i = 0; i < nx; i++) { const a = Math.max(f[0], x(i)), b = Math.min(f[2], x(i + 1)); for (const q of [5, H - 5]) this.text(String(i + 1), (a + b) / 2, q, { h: 3.5, a: 'c', v: 'm' }); if (i && i !== nx / 2) for (const q of [[5, 10], [H - 10, H - 5]]) this.line([[x(i), q[0]], [x(i), q[1]]], { w: 0.35 }); }
    for (let i = 0; i < ny; i++) { const a = Math.max(f[1], y(i)), b = Math.min(f[3], y(i + 1)); for (const q of [15, W - 5]) this.text(L[i], q, (a + b) / 2, { h: 3.5, a: 'c', v: 'm' }); if (i && i !== ny / 2) for (const q of [[15, 20], [W - 10, W - 5]]) this.line([[q[0], y(i)], [q[1], y(i)]], { w: 0.35 }); }
    return f;
  }
  /* ── The title block ── bottom right. m: the words. Gives back its top edge. */
  title(f, w, m, third) {
    const k = this.k, x = f[2] - w, rows = [[10, [['Owner / client', m.owner, 1]]], [10, [['Project', m.project, 0.5], ['Site', m.site, 0.5]]], [m.title2 ? 23 : 16, [['Drawing title', [m.title, m.title2].filter(Boolean), 1, 'l']]], [10, [['Designed', m.designed, 0.25], ['Drawn', m.drawn, 0.25], ['Checked', m.checked, 0.25], ['Approved', '', 0.25]]], [10, [['Document type', m.type, 0.44], ['Date of issue', m.date, 0.3], ['Language', 'en', 0.26]]], [13, [['Status', m.status, 0.4, 'l', 'c'], [`Scale at ${this.paper}`, m.scale, 0.24], ['Size', this.paper, 0.12], ['Projection', null, 0.24]]], [14, [['Drawing no.', m.no, 0.6, 'x'], ['Sheet', m.sheet, 0.22, 'l'], ['Rev', m.rev, 0.18, 'x']]], [9, null]], all = rows.reduce((a, r) => a + r[0], 0) * k; let y = f[3] - all; const top = y;
    this.rect(x, y, w, all, { w: 0.7 }); for (const [h0, cells] of rows) { const h = h0 * k; if (y > top) this.line([[x, y], [f[2], y]], { w: 0.35 }); if (!cells) { m.foot.forEach((s, i) => this.text(s, x + 1.5 * k, y + (3.4 + 3.6 * i) * k, { h: this.t.s * 0.86 })); break; }
      let q = x; for (const [n, v, share, size, a] of cells) { const cw = w * share; if (q > x) this.line([[q, y], [q, y + h]], { w: 0.35 }); this.text(n, q + 1.5 * k, y + 2.9 * k, { h: 1.8 * (k === 1 ? 1 : 0.85), c: '#555' }); if (v === null) this.angle(q + cw / 2, y + h * 0.62, 3.2 * k, third); else { const l = Array.isArray(v) ? v : [v || '–']; l.forEach((s, i) => { let t = this.t[size || 'm']; while (t > 1.6 && wide(s, t, true) > cw - 3 * k) t *= 0.93; this.text(s, a === 'c' ? q + cw / 2 : q + 1.5 * k, l.length > 1 ? y + (9.4 + i * 7.6) * k : y + h - 2 * k, { h: t, b: true, a }); }); } q += cw; } y += h; }
    return top;
  }
  angle(x, y, r, third) { const cone = s => { const a = x + s * r * 2.1; this.line([[a - 1.7 * r, y - r * 0.5], [a + 1.7 * r * 0.35, y - r], [a + 1.7 * r * 0.35, y + r], [a - 1.7 * r, y + r * 0.5]], { close: true, w: 0.25 }); }, eye = s => { const a = x + s * r * 1.9; this.circle(a, y, r, { w: 0.25 }); this.circle(a, y, r * 0.5, { w: 0.25 }); }; if (third) { eye(-1); cone(1); } else { cone(-1); eye(1); } this.line([[x - 4.4 * r, y], [x + 3.6 * r, y]], { w: 0.13, dash: '3 0.8 0.6 0.8' }); }
  /* ── Notes, legend, revisions ── in a column. */
  notes(x, y, w, list, name = 'NOTES') { const h = this.t.m, g = h * 1.62; this.text(name, x, y, { h: this.t.l, b: true, v: 't' }); y += this.t.l * 2.3; list.forEach((n, i) => { const l = wrap(n, h, w - 9 * this.k); this.text(`${i + 1}.`, x, y, { h, v: 't' }); for (const s of l) { this.text(s, x + 8 * this.k, y, { h, v: 't' }); y += g; } y += g * 0.32; }); return y; }
  legend(x, y, w, rows, name = 'LEGEND') { const g = 10.4 * this.k, sw = 26 * this.k; this.text(name, x, y, { h: this.t.l, b: true, v: 't' }); y += this.t.l * 2.5; for (const [draw, words] of rows) { draw(x, y + g * 0.3, sw, 6 * this.k); wrap(words, this.t.m, w - sw - 10 * this.k).forEach((s, i) => this.text(s, x + sw + 8 * this.k, y + g * 0.3 + i * this.t.m * 1.5, { v: 'm' })); y += g; } return y; }
  /* ── A table ── cols: [{ n: name, w?: share, a: 'r' }], rows of cells. Gives back its box. */
  table(x, y, w, name, cols, rows, o = {}) {
    const h = o.h || this.t.m, rh = h * 2.1, g = 1.6 * this.k; if (name) { this.text(name, x, y, { h: this.t.m, b: true, v: 't' }); y += this.t.m * 2.1; }
    const need = cols.map((c, i) => Math.max(wide(c.n, h, true), ...rows.map(r => wide(r[i] ?? '', h, r.b))) + 2 * g), sum = need.reduce((a, b) => a + b, 0), fw = Math.max(sum, w || sum), cw = need.map(n => n + (fw - sum) / cols.length), X = [x]; cw.forEach(c => X.push(X[X.length - 1] + c));
    const H = (rows.length + 1) * rh; this.rect(x, y, fw, rh, { fill: '#e9eaec', c: null }); this.rect(x, y, fw, H, { w: 0.35 }); let d = ''; for (let i = 1; i <= rows.length; i++) d += `M${r2(x)} ${r2(y + i * rh)}h${r2(fw)}`; for (let i = 1; i < cols.length; i++) d += `M${r2(X[i])} ${r2(y)}v${r2(H)}`; this.path(d, { w: 0.18 });
    cols.forEach((c, i) => this.text(c.n, c.a === 'r' ? X[i + 1] - g : X[i] + g, y + rh / 2, { h, b: true, v: 'm', a: c.a })); rows.forEach((r, j) => cols.forEach((c, i) => this.text(r[i] ?? '', c.a === 'r' ? X[i + 1] - g : X[i] + g, y + (j + 1.5) * rh, { h, b: r.b, v: 'm', a: c.a }))); return [x, y, x + fw, y + H];
  }
  tableSize(cols, rows, h = this.t.m) { const g = 1.6 * this.k; return [cols.reduce((a, c, i) => a + Math.max(wide(c.n, h, true), ...rows.map(r => wide(r[i] ?? '', h))) + 2 * g, 0), (rows.length + 1) * h * 2.1 + this.t.m * 2.1]; }
  /* ── A dimension ── between two points, set off by d, with its words on the line. */
  dim(a, b, d, s, o = {}) { const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / L, ny = (b[0] - a[0]) / L, p = [a[0] + nx * d, a[1] + ny * d], q = [b[0] + nx * d, b[1] + ny * d], ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L, e = Math.sign(d) * 1.5, z = 2.2 * this.k; this.lines([[[a[0] + nx * Math.sign(d) * 1, a[1] + ny * Math.sign(d) * 1], [p[0] + nx * e, p[1] + ny * e]], [[b[0] + nx * Math.sign(d) * 1, b[1] + ny * Math.sign(d) * 1], [q[0] + nx * e, q[1] + ny * e]], [p, q]], { w: 0.18 }); for (const [t, s2] of [[p, 1], [q, -1]]) this.line([t, [t[0] + s2 * ux * z - nx * z * 0.17, t[1] + s2 * uy * z - ny * z * 0.17], [t[0] + s2 * ux * z + nx * z * 0.17, t[1] + s2 * uy * z + ny * z * 0.17]], { close: true, fill: '#000', w: 0.1 }); let turn = Math.atan2(uy, ux) * 180 / Math.PI; if (turn > 90.01) turn -= 180; if (turn <= -89.99) turn += 180; const t = turn * Math.PI / 180, up = 1.1 * this.k; this.text(s, (p[0] + q[0]) / 2 + Math.sin(t) * up, (p[1] + q[1]) / 2 - Math.cos(t) * up, { h: o.h || this.t.s, a: 'c', turn }); }
  north(x, y, r, turn = 0) { this.circle(x, y, r, { w: 0.35 }); const a = turn * Math.PI / 180, q = (u, v) => [x + u * Math.cos(a) - v * Math.sin(a), y + u * Math.sin(a) + v * Math.cos(a)]; this.line([q(0, -r * 0.95), q(-r * 0.3, r * 0.6), q(0, r * 0.35)], { close: true, fill: '#fff', w: 0.25 }); this.line([q(0, -r * 0.95), q(r * 0.3, r * 0.6), q(0, r * 0.35)], { close: true, fill: '#000', w: 0.25 }); const n = q(0, -r * 1.45); this.text('N', n[0], n[1], { h: this.t.l, b: true, a: 'c', v: 'm' }); }
  bar(x, y, mm, step, n, unit = 'm') { for (let i = 0; i < n; i++) this.rect(x + i * mm, y, mm, 2 * this.k, { fill: i % 2 ? '#fff' : '#000', w: 0.25 }); for (let i = 0; i <= n; i++) this.text(String(i * step), x + i * mm, y - 1.6 * this.k, { a: 'c' }); this.text(unit, x + n * mm + 4 * this.k, y + 1.9 * this.k); }
  under(name, sub, x, y, big) { this.text(name, x, y, { h: big ? this.t.l : this.t.m, b: true, a: 'c', v: 't' }); if (sub) this.text(sub, x, y + (big ? this.t.l : this.t.m) * 1.75, { h: big ? this.t.m : this.t.s, a: 'c', v: 't' }); }
}
