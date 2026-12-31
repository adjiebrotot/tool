/* Solar Farm Site Optimiser: a small DXF writer (R12, the version every CAD program reads), in metres on the real grid, so a drawing lands
 * in its place beside a survey. Layers, polylines at their own level, blocks for what repeats, and text. */
import { lineTypes, dxfText } from '../../../substation-designer/builder/js/dxf-lines.js';
import { contours, heightAt } from '../../sf-heights.js';
import { changeOn } from '../../sf-earth.js';
import { rect, box } from '../../sf-land.js';

const n = (v, d = 3) => { const s = (Math.round(v * 10 ** d) / 10 ** d).toString(); return s === '-0' ? '0' : s; };
export class Dxf {
  constructor(e0, n0) { this.e = e0; this.n = n0; this.layers = new Map(); this.blocks = []; this.o = []; this.lo = [Infinity, Infinity]; this.hi = [-Infinity, -Infinity]; }
  layer(name, colour, hidden) { this.layers.set(name, [colour, !!hidden]); return name; }
  at(x, y) { const a = x + this.e, b = y + this.n; this.lo = [Math.min(this.lo[0], a), Math.min(this.lo[1], b)]; this.hi = [Math.max(this.hi[0], a), Math.max(this.hi[1], b)]; return [n(a), n(b)]; }
  poly(layer, pts, shut, z = 0) { if (pts.length < 2) return; const o = this.o, Z = n(z); o.push(0, 'POLYLINE', 8, layer, 66, 1, 10, 0, 20, 0, 30, Z, 70, shut ? 1 : 0); for (const p of pts) { const [a, b] = this.at(p[0], p[1]); o.push(0, 'VERTEX', 8, layer, 10, a, 20, b, 30, Z); } o.push(0, 'SEQEND', 8, layer); }
  text(layer, s, x, y, h, turn = 0, mid) { const [a, b] = this.at(x, y), o = this.o; o.push(0, 'TEXT', 8, layer, 10, a, 20, b, 30, 0, 40, n(h, 2), 1, dxfText(s)); if (turn) o.push(50, n(turn, 2)); if (mid) o.push(72, 1, 73, 2, 11, a, 21, b, 31, 0); }
  circle(layer, x, y, r) { const [a, b] = this.at(x, y); this.o.push(0, 'CIRCLE', 8, layer, 10, a, 20, b, 30, 0, 40, n(r)); }
  /* A block is drawn once about its own middle and stood wherever it repeats. */
  block(name, lines) { this.blocks.push([name, lines]); return name; }
  put(layer, name, x, y, turn = 0) { const [a, b] = this.at(x, y); this.o.push(0, 'INSERT', 8, layer, 2, name, 10, a, 20, b, 30, 0); if (turn) this.o.push(50, n(turn, 3)); }
  toString() {
    const o = [], g = (c, v) => { o.push(c, v); }, ok = isFinite(this.lo[0]); g(0, 'SECTION'); g(2, 'HEADER'); g(9, '$ACADVER'); g(1, 'AC1009'); g(9, '$INSUNITS'); g(70, 6); g(9, '$MEASUREMENT'); g(70, 1); g(9, '$LTSCALE'); g(40, 20); if (ok) { g(9, '$EXTMIN'); g(10, n(this.lo[0])); g(20, n(this.lo[1])); g(30, 0); g(9, '$EXTMAX'); g(10, n(this.hi[0])); g(20, n(this.hi[1])); g(30, 0); } g(0, 'ENDSEC');
    g(0, 'SECTION'); g(2, 'TABLES'); lineTypes(g); g(0, 'TABLE'); g(2, 'LAYER'); g(70, this.layers.size + 1); for (const [k, [c, hid]] of [['0', [7, false]], ...this.layers]) { g(0, 'LAYER'); g(2, k); g(70, 0); g(62, c); g(6, hid ? 'HIDDEN' : 'CONTINUOUS'); } g(0, 'ENDTAB'); g(0, 'TABLE'); g(2, 'STYLE'); g(70, 1); g(0, 'STYLE'); g(2, 'STANDARD'); g(70, 0); g(40, 0); g(41, 1); g(50, 0); g(71, 0); g(42, 2.5); g(3, 'arial.ttf'); g(4, ''); g(0, 'ENDTAB'); g(0, 'ENDSEC');
    g(0, 'SECTION'); g(2, 'BLOCKS'); for (const [name, lines] of this.blocks) { g(0, 'BLOCK'); g(8, '0'); g(2, name); g(70, 0); g(10, 0); g(20, 0); g(30, 0); g(3, name); for (const l of lines) { g(0, 'POLYLINE'); g(8, '0'); g(66, 1); g(10, 0); g(20, 0); g(30, 0); g(70, l.shut ? 1 : 0); for (const p of l.pts) { g(0, 'VERTEX'); g(8, '0'); g(10, n(p[0])); g(20, n(p[1])); g(30, 0); } g(0, 'SEQEND'); g(8, '0'); } g(0, 'ENDBLK'); g(8, '0'); } g(0, 'ENDSEC');
    g(0, 'SECTION'); g(2, 'ENTITIES'); return o.concat(this.o, [0, 'ENDSEC', 0, 'EOF', '']).join('\r\n');
  }
}
/* A contour with the points that add nothing taken out: no line moves by more than `d` metres. */
function thin(l, d = 0.1) {
  if (l.length < 4) return l; const keep = new Uint8Array(l.length), st = [[0, l.length - 1]]; keep[0] = keep[l.length - 1] = 1;
  while (st.length) { const [a, b] = st.pop(), [ax, ay] = l[a], dx = l[b][0] - ax, dy = l[b][1] - ay, L = Math.hypot(dx, dy); let m = d, at = -1; for (let i = a + 1; i < b; i++) { const px = l[i][0] - ax, py = l[i][1] - ay, e = L > 1e-9 ? Math.abs(px * dy - py * dx) / L : Math.hypot(px, py); if (e > m) { m = e; at = i; } } if (at > 0) { keep[at] = 1; st.push([a, at], [at, b]); } } return l.filter((_, i) => keep[i]);
}
const COLOURS = [30, 5, 3, 6, 40, 4, 1, 8];
/* The plan or the cut and fill, whole. m is the drawings' model. */
export function layoutDxf(m, kind) {
  const d = new Dxf(m.P.e0, m.P.n0), f = m.fig, cutting = kind === 'cut', g = f.soil, L = (...a) => d.layer(...a);
  const T = L('TEXT', 7), edge = L('BOUNDARY', 7), clear = L('KEPT-CLEAR', 9, true), old = L('GROUND-OLD', 8, true), now = L('GROUND-NEW', 34), rows = L('ROWS', 5), st = L('STATIONS', 6), cab = f.circuits.map((c, i) => L(`CABLES-${c.id}`, COLOURS[i % 8])), grid = L('GRID-CONNECTION', 1), other = L('OTHER-PARTS', 3);
  m.rings.forEach(r => d.poly(edge, r, true)); (m.clear || []).forEach(r => d.poly(clear, r.r, !r.line));
  if (m.h) {
    const b = box(m.rings), w = [b[0] - 30, b[1] - 30, b[2] + 30, b[3] + 30], e = cutting ? Math.min(0.5, m.every) : m.every; for (const c of contours(m.h, e, m.h.z, w)) for (const l of c.lines) d.poly(old, thin(l), false, c.level);
    if (g && g.D) {
      const cell = g.cell, W = Math.ceil((w[2] - w[0]) / cell) + 1, H = Math.ceil((w[3] - w[1]) / cell) + 1, z = new Float32Array(W * H), q = new Float32Array(W * H); for (let j = 0, i = 0; j < H; j++) for (let k = 0; k < W; k++, i++) { const x = w[0] + k * cell, y = w[1] + j * cell, c = changeOn(g, x, y); q[i] = c / 0.02; z[i] = heightAt(m.h, x, y) + c; } const F = { x0: w[0], y0: w[1], cell, nx: W, ny: H, z };
      for (const c of contours(F, e)) for (const l of c.lines) d.poly(now, thin(l), false, c.level);
      if (cutting) { L('CUT', 1); L('FILL', 5); for (let i = 0; i < q.length; i++) q[i] = Math.max(-1.5, Math.min(1.5, q[i])); for (const c of contours(F, 1, q)) if (Math.abs(c.level) === 1) for (const l of c.lines) d.poly(c.level < 0 ? 'CUT' : 'FILL', thin(l, 0.05), true); }
    }
  }
  if (!cutting || f.T.n < 20000) { const by = new Map(), t = f.T; for (let j = 0; j < t.n; j++) { const s = m.size(j), k = s.map(v => v.toFixed(2)).join('x'); if (!by.has(k)) { const nm = 'TABLE-' + (by.size + 1); d.block(nm, [{ shut: true, pts: rect(0, 0, ...s) }]); by.set(k, nm); } d.put(rows, by.get(k), t.x[j], t.y[j], -(t.turn[j] || 0)); } }
  if (f.strings) { const lay = L('STRING-INVERTERS', 6); d.block('STRING-INVERTER', [{ shut: true, pts: rect(0, 0, 1, 0.36) }]); for (const t of f.strings.list) d.put(lay, 'STRING-INVERTER', t.x, t.y); }
  const pads = cutting ? L('PADS', 2) : null; f.stations.forEach(s => { d.poly(st, rect(s.x, s.y, s.padW, s.padL, s.turn || 0), true); d.poly(st, rect(s.x, s.y, 2.5, 12.2, s.turn || 0), true); d.text(T, s.made == null || !cutting ? s.name : `${s.name} ${s.made.toFixed(2)}`, s.x + s.padW / 2 + 1, s.y + s.padL / 2, 4); }); if (pads) (f.pads || []).forEach(p => p.r && d.poly(pads, p.r, true, p.level || 0));
  f.circuits.forEach((c, i) => { c.segs.forEach(s => s.pts && d.poly(cab[i], s.pts)); const s = c.segs[0]; if (s && s.pts) d.text(T, c.id, s.pts[0][0] + 2, s.pts[0][1] + 2, 6); });
  if (m.grid) { d.poly(grid, rect(m.grid.x, m.grid.y, m.grid.w, m.grid.l), true); d.text(T, 'Grid connection', m.grid.x - m.grid.w / 2, m.grid.y - m.grid.l / 2 - 8, 6); } m.extras.forEach(e => { d.poly(other, e.ring || e.line, !!e.ring); if (e.name) d.text(T, e.name, e.at[0], e.at[1] + 2, 4); });
  const b = box(m.rings), t = m.meta, say = [`${cutting ? t.cutNo : t.no} rev ${t.rev}, ${t.title}: ${cutting ? 'cut and fill' : 'general arrangement'}`, `${t.project}, ${t.site}. ${t.status}, ${t.date}`, `Coordinates in metres, ${m.P.name}.${m.h ? ` Contours at their level, ${m.h.source.datum || 'survey datum'}, from ${m.h.source.key === 'survey' ? 'the loaded survey' : 'open maps, not a survey'}.` : ''}`, ...(cutting && g ? [`Cut ${Math.round(g.cut)} m3, fill ${Math.round(g.fill)} m3`] : [`${f.tables} tables, ${f.stations.length} stations, ${f.pdc.toFixed(2)} MW of panels`])]; say.forEach((s, i) => d.text(T, s, b[0], b[1] - 40 - 16 * i, 9)); return d.toString();
}
