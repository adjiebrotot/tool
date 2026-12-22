/* What the designer drew (marks.js), the section lines and the survey under the plan, for the DXF:
   lines, circles and words on layers of their own, in the drawing's own units. A picture has no lines
   to write, so it stays out. */

import { INKS, marksOn } from './marks.js';
import { cutLine } from './sheetset.js';
import { cutLetter } from './sheet.js';
import { asset, outOf } from './underlay.js';
import { dxfText } from './dxf-lines.js';
import { level } from './drawstyle.js';

const DIMS = ['G-ANNO-DIMS', 7], NOTE = ['G-ANNO-NOTE', 7], DRFT = ['G-DRFT', 7], SECT = ['G-ANNO-SECT', 7], SURV = ['V-SURV', 8];
const layerOf = m => ['dim', 'ang', 'lvl', 'xy'].includes(m.k) ? DIMS : ['lead', 'text', 'cloud'].includes(m.k) ? NOTE : DRFT;
export const markLayers = (d, view) => marksOn(d, view).map(layerOf).concat(view === 'plan' && (d.cuts || []).length ? [SECT] : [], view === 'plan' && cads(d).length ? [SURV] : []);
const cads = d => (d.under || []).filter(u => u.kind === 'cad' && !u.hide && !u.noPrint && asset(u.a));

/* The pieces of a mark (marks.js piecesOf) as plain lines, circles, filled triangles and words, still
   on paper: { t: 'pl', pts, shut } | { t: 'c', c, r } | { t: 'so', pts } | { t: 'tx', x, y, s, h, an, rot } */
function flat(L, T, st) {
  const out = [], line = (...pts) => out.push({ t: 'pl', pts }), ah = Math.max(2.5, T.h.note);
  const tip = (p, u) => out.push({ t: 'so', pts: [p, [p[0] + u[0] * ah - u[1] * ah * 0.17, p[1] + u[1] * ah + u[0] * ah * 0.17], [p[0] + u[0] * ah + u[1] * ah * 0.17, p[1] + u[1] * ah - u[0] * ah * 0.17]] });
  for (const q of L) {
    if (q.t === 'pl') { if (q.fill === 'full') for (let i = 1; i + 1 < q.pts.length; i++) out.push({ t: 'so', pts: [q.pts[0], q.pts[i], q.pts[i + 1]] }); else out.push(q); }
    else if (q.t === 'c') out.push(q);
    else if (q.t === 'ar') tip(q.p, q.u);
    else if (q.t === 'tx') out.push({ t: 'tx', x: q.x, y: q.y, s: q.s, h: q.fs * 0.7, an: q.an, rot: q.rot || 0, at: q.rot ? [q.ax, q.ay] : null });
    else if (q.t === 'lvl') {
      const h = T.h.note, w = 0.65 * h;
      out.push({ t: 'pl', pts: [[q.x - w, q.y - h], [q.x + w, q.y - h], [q.x, q.y]], shut: true });
      line([q.x - w - 1, q.y], [q.x + w + 1, q.y]);
      out.push({ t: 'tx', x: q.x + w + 0.8, y: q.y - 0.9, s: level(q.v, st) + (q.s ? ' ' + q.s : ''), h, an: 'start', rot: 0 });
    } else if (q.t === 'dim') {
      const L2 = Math.hypot(q.B[0] - q.A[0], q.B[1] - q.A[1]);
      if (L2 < 0.5) continue;
      const u = [(q.B[0] - q.A[0]) / L2, (q.B[1] - q.A[1]) / L2];
      for (const [p, e] of [[q.a, q.A], [q.b, q.B]]) { const l = Math.hypot(e[0] - p[0], e[1] - p[1]); if (l > 1.2) { const v = [(e[0] - p[0]) / l, (e[1] - p[1]) / l]; line([p[0] + v[0], p[1] + v[1]], [e[0] + v[0] * 1.5, e[1] + v[1] * 1.5]); } }
      line(q.A, q.B); tip(q.A, u); tip(q.B, [-u[0], -u[1]]);
      let a = Math.atan2(u[1], u[0]); if (a > Math.PI / 2 + 1e-3) a -= Math.PI; if (a < -Math.PI / 2 - 1e-3) a += Math.PI;
      out.push({ t: 'tx', x: (q.A[0] + q.B[0]) / 2 + Math.sin(a) * 0.9, y: (q.A[1] + q.B[1]) / 2 - Math.cos(a) * 0.9, s: q.s, h: T.h.note, an: 'middle', rot: a * 180 / Math.PI });
    }
  }
  return out;
}

/* Writes them all. g(code, value); n formats a length; X: paper to the drawing's units [x, y]; k: the
   drawing's units to a paper mm; turn: how far words turn with the sheet, degrees (a mark's words
   are the designer's own, and stay as they were typed); site: a site place to the drawing's units (the plan only) */
export function writeMarks(g, { S, d, view, sheet, X, k, turn, n, st, site }) {
  const pl = (pts, shut, layer, col) => { g(0, 'POLYLINE'); g(8, layer); if (col) g(62, col); g(66, 1); g(10, 0); g(20, 0); g(30, 0); g(70, shut ? 1 : 0); for (const p of pts) { g(0, 'VERTEX'); g(8, layer); g(10, n(p[0])); g(20, n(p[1])); g(30, 0); } g(0, 'SEQEND'); g(8, layer); };
  const tx = (p, h, s, layer, col, an, rot) => { const j = an === 'middle' ? 1 : an === 'end' ? 2 : 0; g(0, 'TEXT'); g(8, layer); if (col) g(62, col); g(10, n(p[0])); g(20, n(p[1])); g(30, 0); g(40, n(h)); g(1, dxfText(s)); if (Math.abs(rot) > 1e-6) g(50, n(rot)); if (j) { g(72, j); g(11, n(p[0])); g(21, n(p[1])); g(31, 0); } };
  if (view === 'plan') {
    const e = [d.site.e0 || 0, d.site.n0 || 0], at = (u, q) => { const p = outOf(u, q); return site([p[0] - e[0], p[1] - e[1]]); };
    for (const u of cads(d)) {
      const v = asset(u.a);
      for (const l of v.l) { const pts = []; for (let i = 0; i < l.length; i += 2) pts.push(at(u, [l[i], l[i + 1]])); pl(pts, false, SURV[0]); }
      for (const t of v.t || []) tx(at(u, [t[0], t[1]]), t[2] * u.k * k.site, String(t[4]), SURV[0], 0, 'start', t[3] + u.rot);
    }
    for (const c of d.cuts || []) {
      const K = cutLine(d, c), s = cutLetter(S, d, c.id);
      pl([site(K.o), site(K.e)], false, SECT[0]);
      for (const p of [K.o, K.e]) { const v = [-K.h[1], K.h[0]], q = [p[0] + v[0] * 2, p[1] + v[1] * 2]; pl([site(p), site(q)], false, SECT[0]); tx(site([q[0] + v[0] * 0.8, q[1] + v[1] * 0.8]), 1.6 * k.site, s, SECT[0], 0, 'middle', 0); }
    }
  }
  if (!sheet) return;
  for (const { m, L } of sheet.pieces()) {
    const layer = layerOf(m)[0], col = m.c && INKS[m.c] ? INKS[m.c][2] : 0;
    for (const q of flat(L, sheet.T, st)) {
      if (q.t === 'pl') pl(q.pts.map(X), !!q.shut, layer, col);
      else if (q.t === 'c') { const c = X(q.c); g(0, 'CIRCLE'); g(8, layer); if (col) g(62, col); g(10, n(c[0])); g(20, n(c[1])); g(30, 0); g(40, n(q.r * k.paper)); }
      else if (q.t === 'so') { const p = q.pts.map(X), v = [p[0], p[1], p[2], p[2]]; g(0, 'SOLID'); g(8, layer); if (col) g(62, col); v.forEach((e, i) => { g(10 + i, n(e[0])); g(20 + i, n(e[1])); g(30 + i, 0); }); }
      else if (q.s) {
        // (words turned about their block's first line)
        let p = [q.x, q.y];
        if (q.at) { const a = q.rot * Math.PI / 180, x = p[0] - q.at[0], y = p[1] - q.at[1]; p = [q.at[0] + x * Math.cos(a) - y * Math.sin(a), q.at[1] + x * Math.sin(a) + y * Math.cos(a)]; }
        tx(X(p), q.h * k.paper, q.s, layer, col, q.an, turn - q.rot);
      }
    }
  }
}
