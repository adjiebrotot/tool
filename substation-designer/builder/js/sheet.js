/* The drawing sheet: a view of the scene (plan, section through a bay, or a yard elevation) laid
   on an ISO A-size sheet at a standard scale, with its frame and zone marks (ISO 5457), title
   block (ISO 7200), dimensions (ISO 129), centre lines, labels, legend and notes. Everything is
   in paper millimetres; the model is in metres, so a model length L draws as L * 1000 / scale.

   draw(S, design, view, opts) gives { svg, map } where map turns model to paper and back, for
   the pointer. opts.print draws for a file: black on white, line weights in millimetres, no
   pick targets. The view 'sld' is the single line diagram (sld.js), on the same sheet, not to
   scale. */

import { project, bboxOf } from './project.js';
import { SCHEMES } from './model.js';
import { DEFS, BAY_KINDS } from './library.js';
import { footprint } from './checks.js';
import { sldScene, sldSvg, sldKey, SLD_FS_MIN } from './sld.js';

export const SHEETS = { A0: [1189, 841], A1: [841, 594], A2: [594, 420], A3: [420, 297] };
export const SCALES = [50, 100, 200, 250, 500, 1000, 1250, 2000, 2500, 5000];

const f2 = v => (Math.round(v * 100) / 100).toString();
const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const fm = v => (Math.round(v * 100) / 100).toFixed(2);

// Line weight of each class: [paper mm when printed, screen px]
const WT = {
  eq: [0.35, 1.0], ins: [0.25, 0.75], st: [0.25, 0.75], conc: [0.18, 0.55], cond: [0.35, 1.2], cable: [0.35, 1.0],
  thin: [0.13, 0.5], fence: [0.35, 1.0], road: [0.25, 0.7], trench: [0.25, 0.7], bld: [0.5, 1.3], wall: [0.5, 1.3],
  stone: [0.13, 0.45], bus: [0.5, 1.6], sub: [0.13, 0.4],
};

/* Character heights on the printed sheet, in mm. Each is ISO 3098-0's nominal height h, the
   height of a capital, at the minimum AS 1100.101 and BS EN ISO 3098-0 give for the sheet:
   notes, labels and dimensions 2.5 mm (3.5 on A0), titles and headings a size up, the drawing
   number a size above that. ASME Y14.2 lands in the same place (3 mm text, a 6 mm drawing
   number from D size up). Field names in the title block may go down to 1.8 mm. Lines of text
   sit 1.6 h apart; ISO 3098-0 asks at least 1.5 h. */
const HEIGHTS = {
  A0: { note: 3.5, head: 5, title: 5, num: 7, lab: 2.5, zone: 5, sec: 7 },
  A1: { note: 2.5, head: 3.5, title: 3.5, num: 5, lab: 1.8, zone: 3.5, sec: 5 },
};
const CAP = 0.7;   // a capital's height in DM Sans (and Arial) as a share of the font size
// Font sizes for the sheet: T.note is the font size whose capitals stand h.note high
export function textSizes(sheet) {
  const h = HEIGHTS[sheet === 'A0' ? 'A0' : 'A1'], T = { h };
  for (const k of Object.keys(h)) T[k] = h[k] / CAP;
  T.pitch = 1.6 * h.note;
  return T;
}
// Roughly how wide a line of text runs at font size fs, for wrapping and keeping labels apart
// Width of a text in mm at size fs: advances per character, the wider of DM Sans and the Arial
// a sheet falls back to where DM Sans is missing
const tw = (s, fs, bold) => {
  let w = 0;
  for (const ch of String(s)) w += ch === ' ' ? 0.28 : /[A-Z]/.test(ch) ? 0.69 : /[0-9]/.test(ch) ? 0.56 : /[iljtf.,:;|!'()-]/.test(ch) ? (bold ? 0.31 : 0.27) : /[a-z]/.test(ch) ? (bold ? 0.57 : 0.52) : 0.6;
  return w * fs;
};

export function viewsOf(S) {
  const v = [{ id: 'plan', name: 'Plan' }];
  for (const b of S.bays) v.push({ id: 'sec:' + b.id, name: 'Section through ' + b.bay.name, bay: b.id });
  for (const y of S.yards) v.push({ id: 'side:' + y.id, name: 'Side elevation, ' + y.yard.name, yard: y.id });
  return v;
}

/* The shapes and frame of a view, in model metres. */
export function viewShapes(S, view) {
  if (view.startsWith('sec:')) {
    const b = S.bays.find(x => x.id === view.slice(4));
    if (b) {
      const h = [Math.cos(b.F.yaw), Math.sin(b.F.yaw)], hw = b.F.W / 2;
      const all = project(S.prims, { mode: 'elev', o: [b.F.origin[0], b.F.origin[1]], h, dmin: -hw, dmax: hw });
      const lo = b.x0 - 8, hi = b.x1 + 8;
      const shapes = all.filter(s => { const bb = bboxOf([s]); return bb.x1 >= lo && bb.x0 <= hi; });
      return { kind: 'sec', bay: b, shapes, h, hRange: [lo, hi] };
    }
  }
  if (view.startsWith('side:')) {
    const y = S.yards.find(v => v.id === view.slice(5));
    if (y) {
      const r = y.yard.rot * Math.PI / 180, h = [Math.cos(r), Math.sin(r)];
      const shapes = project(S.prims.filter(p => p.L !== 'site' || p.m !== 'fence'), { mode: 'elev', o: [y.yard.x, y.yard.y], h, dmin: -1e9, dmax: 1e9 });
      return { kind: 'side', yard: y, shapes, h };
    }
  }
  return { kind: 'plan', shapes: project(S.prims, { mode: 'plan' }) };
}

// The sheet: its frame, the title block column and the drawing area left of it, in paper mm
function sheetGeom(d) {
  const [SW, SH] = SHEETS[d.draw.sheet] || SHEETS.A1;
  const small = SW < 500;
  const fr = { x0: 20, y0: 10, x1: SW - 10, y1: SH - 10 };
  const colW = small ? 128 : 180;
  const area = { x0: fr.x0 + 6, y0: fr.y0 + 6, x1: fr.x1 - colW - 6, y1: fr.y1 - 6 };
  return { SW, SH, small, fr, colW, area };
}

/* The single line diagram fitted in the drawing area: diagram units to paper mm by k. */
export function sldLaid(S, d) {
  const G = sheetGeom(d), scn = sldScene(S, d), pad = 14;
  const aw = G.area.x1 - G.area.x0 - 2 * pad, ah = G.area.y1 - G.area.y0 - 2 * pad;
  const k = Math.max(0.25, Math.min(aw / scn.W, ah / scn.H, G.small ? 1.25 : 1.7));
  const ox = (G.area.x0 + G.area.x1) / 2 - (scn.x0 + scn.W / 2) * k, oy = (G.area.y0 + G.area.y1) / 2 - (scn.y0 + scn.H / 2) * k;
  return Object.assign(G, { scn, k, ox, oy });
}

function drawSLD(S, d, opts) {
  const print = !!opts.print, L = sldLaid(S, d), { SW, SH, fr, colW, area } = L;
  const V = { kind: 'sld', legend: L.scn.legend }, T = textSizes(d.draw.sheet);
  const sw = cls => print ? 'stroke-width="' + (WT[cls] || WT.eq)[0] + '"' : '';
  const out = [];
  out.push('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + SW + ' ' + SH + '"' + (print ? ' width="' + SW + 'mm" height="' + SH + 'mm"' : '') + ' class="sd-svg sd-sld' + (print ? ' sd-print' : '') + '" font-family="DM Sans, Arial, Helvetica, sans-serif">');
  if (print) out.push('<style>' + PRINT_CSS + '</style>');
  out.push('<defs><clipPath id="sdClip"><rect x="' + area.x0 + '" y="' + area.y0 + '" width="' + (area.x1 - area.x0) + '" height="' + (area.y1 - area.y0) + '"/></clipPath></defs>');
  out.push('<rect class="sd-paper" x="0" y="0" width="' + SW + '" height="' + SH + '"/>');
  if (d.draw.sheetOn !== false || print) out.push(frame(fr, SW, SH, sw, T));
  // Labels at least the sheet's text height where the diagram has to shrink to fit
  const ts = Math.min(1.6, Math.max(1, T.note / (SLD_FS_MIN * L.k)));
  out.push('<g clip-path="url(#sdClip)">' + sldSvg(L.scn.prims, L.k, L.ox, L.oy, print, ts) + '</g>');
  if (!print) out.push('<g class="sd-overlay"></g>');
  if (d.draw.sheetOn !== false || print) out.push(sideColumn(S, d, V, fr, colW, 0, sw, 'sld', print, T));
  out.push('</svg>');
  let svg = out.join('');
  if (opts.idp) svg = svg.replace(/\bsdClip\b/g, opts.idp + 'Clip');
  const map = { k: L.k, ox: L.ox, oy: L.oy, scale: 0, SW, SH, toModel: (px, py) => [(px - L.ox) / L.k, (py - L.oy) / L.k], kind: 'sld', V };
  return { svg, map };
}

export function draw(S, d, view, opts = {}) {
  if (view === 'sld') return drawSLD(S, d, opts);
  const V = viewShapes(S, view || 'plan');
  const print = !!opts.print, T = textSizes(d.draw.sheet);
  const { SW, SH, fr, colW, area } = sheetGeom(d);
  // Model extents: the site for a plan, the shapes for a section
  let bb = bboxOf(V.shapes);
  if (V.kind === 'plan') bb = { x0: Math.min(bb.x0, 0), y0: Math.min(bb.y0, 0), x1: Math.max(bb.x1, d.site.W), y1: Math.max(bb.y1, d.site.D) };
  if (!isFinite(bb.x0)) bb = { x0: 0, y0: 0, x1: 10, y1: 10 };
  if (V.kind !== 'plan') { bb.y0 = Math.min(bb.y0, -1.5); }
  const mw = bb.x1 - bb.x0, mh = bb.y1 - bb.y0;
  const padX = V.kind === 'plan' ? 30 : 28, padY = V.kind === 'plan' ? 30 : 34;
  const aw = area.x1 - area.x0 - 2 * padX, ah = area.y1 - area.y0 - 2 * padY;
  let scale = d.draw.scale > 0 ? d.draw.scale : SCALES.find(s => mw * 1000 / s <= aw && mh * 1000 / s <= ah) || SCALES[SCALES.length - 1];
  const k = 1000 / scale;
  // A section or an elevation carries its height chain and levels on its right: it sits left
  // of centre by as much as its width leaves free, so the scale is the one it always was
  const shift = V.kind === 'plan' ? 0 : -Math.min(10, Math.max(0, (aw - mw * k) / 2));
  const cx = (area.x0 + area.x1) / 2 + shift, cy = (area.y0 + area.y1) / 2;
  const ox = cx - (bb.x0 + mw / 2) * k, oy = cy + (bb.y0 + mh / 2) * k;
  const X = x => ox + x * k, Y = y => oy - y * k;
  const P = p => f2(X(p[0])) + ',' + f2(Y(p[1]));
  const map = { k, ox, oy, scale, SW, SH, toModel: (px, py) => [(px - ox) / k, (oy - py) / k], kind: V.kind, V };

  const sw = cls => print ? 'stroke-width="' + (WT[cls] || WT.eq)[0] + '"' : '';
  const out = [];
  out.push('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + SW + ' ' + SH + '"' + (print ? ' width="' + SW + 'mm" height="' + SH + 'mm"' : '') + ' class="sd-svg' + (print ? ' sd-print' : '') + '" font-family="DM Sans, Arial, Helvetica, sans-serif">');
  if (print) out.push('<style>' + PRINT_CSS + '</style>');
  out.push('<defs><clipPath id="sdClip"><rect x="' + area.x0 + '" y="' + area.y0 + '" width="' + (area.x1 - area.x0) + '" height="' + (area.y1 - area.y0) + '"/></clipPath>' +
    '<pattern id="sdEarth" width="2.4" height="2.4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="2.4" class="sd-hatch"/></pattern>' +
    '<pattern id="sdWall" width="1.6" height="1.6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="1.6" class="sd-hatch"/></pattern></defs>');
  out.push('<rect class="sd-paper" x="0" y="0" width="' + SW + '" height="' + SH + '"/>');
  if (d.draw.sheetOn !== false || print) out.push(frame(fr, SW, SH, sw, T));

  out.push('<g clip-path="url(#sdClip)">');
  // Pick targets under the drawing: a bay's strip, a yard's area
  if (!print && V.kind === 'plan') {
    for (const b of S.bays) out.push('<polygon class="sd-pick" data-o="' + b.id + '" points="' + b.strip.map(P).join(' ') + '"/>');
  }
  if (V.kind !== 'plan') out.push(ground(bb, X, Y, k, sw));
  if (V.kind === 'plan') out.push(sitePlan(S, d, X, Y, P, sw, print));
  // The drawing itself, far to near
  const shapes = V.shapes.slice().sort((a, b) => b.d - a.d || (a.sub || 0) - (b.sub || 0));
  for (const s of shapes) out.push(shapeSvg(s, P, X, Y, k, sw, print));
  out.push('</g>');

  out.push('<g class="sd-annot" clip-path="url(#sdClip)">');
  if (V.kind === 'plan') out.push(planAnnot(S, d, X, Y, P, k, sw, opts, T));
  else if (V.kind === 'sec') out.push(secAnnot(S, d, V, X, Y, P, k, sw, bb, T));
  else out.push(sideAnnot(S, d, V, X, Y, P, k, sw, bb, T));
  out.push(viewTitle(d, V, X, Y, bb, area, scale, T));
  out.push('</g>');
  if (!print) out.push('<g class="sd-overlay"></g>');
  if (d.draw.sheetOn !== false || print) out.push(sideColumn(S, d, V, fr, colW, scale, sw, view, print, T));
  out.push('</svg>');
  let svg = out.join('');
  // More than one sheet on a page (the template pictures) keeps its own clip and patterns
  if (opts.idp) svg = svg.replace(/\bsd(Clip|Earth|Wall)\b/g, opts.idp + '$1');
  return { svg, map };
}

/* The shapes a drop would add, for the preview while a part is dragged over the drawing: the
   owners in ids, from the scene S of the design as it would be, drawn over the sheet that map
   came from. Those in soft are drawn fainter (equipment the drop pushes along its bay). */
export function ghostSvg(S, map, ids, soft = []) {
  const on = new Set(ids), light = new Set(soft), keep = q => on.has(q.o) || light.has(q.o);
  let shapes;
  if (map.kind === 'plan') shapes = project(S.prims.filter(keep), { mode: 'plan' });
  else if (map.kind === 'sec' && map.V && map.V.bay) shapes = viewShapes(S, 'sec:' + map.V.bay.id).shapes.filter(keep);
  else return '';
  const X = x => map.ox + x * map.k, Y = y => map.oy - y * map.k, P = p => f2(X(p[0])) + ',' + f2(Y(p[1]));
  return shapes.sort((a, b) => b.d - a.d || (a.sub || 0) - (b.sub || 0))
    .map(q => shapeSvg(Object.assign({}, q, { o: null }), P, X, Y, map.k, () => '', false).replace('class="', 'class="sd-gh' + (light.has(q.o) ? ' sd-gh-soft' : '') + ' '))
    .join('');
}

/* ---- One shape ----------------------------------------------------------------------------- */
function shapeSvg(s, P, X, Y, k, sw, print) {
  const o = s.o ? ' data-o="' + esc(s.o) + '"' : '';
  let cls = 'sd-' + (s.L === 'bus' && s.cls === 'cond' ? 'bus' : s.cls);
  if (s.sub) cls = 'sd-sub sd-' + s.cls;
  const wcls = s.sub ? 'sub' : s.L === 'bus' && s.cls === 'cond' ? 'bus' : s.cls;
  if (s.t === 'line') {
    const wmm = s.w ? s.w * k : 0;
    const style = wmm > 0.6 ? ' style="stroke-width:' + f2(wmm) + (print ? '' : 'px') + '"' : '';
    return '<polyline class="' + cls + ' sd-l"' + o + ' points="' + s.pts.map(P).join(' ') + '" ' + sw(wcls) + style + '/>';
  }
  if (s.t === 'circle') {
    const r = Math.max(s.r * k, s.dot ? 0.35 : 0.05);
    return '<circle class="' + cls + (s.dot ? ' sd-dot' : '') + '"' + o + ' cx="' + f2(X(s.c[0])) + '" cy="' + f2(Y(s.c[1])) + '" r="' + f2(r) + '" ' + sw(wcls) + '/>';
  }
  if (s.t === 'ring') {
    const cx = X(s.c[0]), cy = Y(s.c[1]), R = s.r * k, r = s.r0 * k;
    return '<path class="' + cls + '"' + o + ' fill-rule="evenodd" d="M' + f2(cx - R) + ' ' + f2(cy) + 'a' + f2(R) + ' ' + f2(R) + ' 0 1 0 ' + f2(2 * R) + ' 0a' + f2(R) + ' ' + f2(R) + ' 0 1 0 ' + f2(-2 * R) + ' 0Z M' + f2(cx - r) + ' ' + f2(cy) + 'a' + f2(r) + ' ' + f2(r) + ' 0 1 0 ' + f2(2 * r) + ' 0a' + f2(r) + ' ' + f2(r) + ' 0 1 0 ' + f2(-2 * r) + ' 0Z" ' + sw(wcls) + '/>';
  }
  const tag = s.open ? 'polyline' : 'polygon';
  return '<' + tag + ' class="' + cls + '"' + o + ' points="' + s.pts.map(P).join(' ') + '" ' + sw(wcls) + '/>';
}

/* ---- Sheet frame and zones ------------------------------------------------------------------ */
function frame(fr, SW, SH, sw, T) {
  const o = [], zs = T.zone, zh2 = T.h.zone / 2;
  o.push('<rect class="sd-frame" x="' + fr.x0 + '" y="' + fr.y0 + '" width="' + (fr.x1 - fr.x0) + '" height="' + (fr.y1 - fr.y0) + '" ' + sw('bld').replace('0.5', '0.7') + '/>');
  const zw = (fr.x1 - fr.x0), zh = (fr.y1 - fr.y0);
  const nx = Math.max(4, Math.round(zw / 50)), ny = Math.max(3, Math.round(zh / 50));
  for (let i = 1; i < nx; i++) {
    const x = fr.x0 + zw * i / nx;
    o.push('<line class="sd-zone" x1="' + f2(x) + '" y1="' + (fr.y0 - 5) + '" x2="' + f2(x) + '" y2="' + fr.y0 + '"/><line class="sd-zone" x1="' + f2(x) + '" y1="' + fr.y1 + '" x2="' + f2(x) + '" y2="' + (fr.y1 + 5) + '"/>');
  }
  // Grid references centred in the border (ISO 5457), letters down the sides, numbers along
  const yTop = fr.y0 / 2 + zh2, yBot = (fr.y1 + SH) / 2 + zh2;
  for (let i = 0; i < nx; i++) {
    const x = fr.x0 + zw * (i + 0.5) / nx;
    o.push(textAt(x, yTop, String(i + 1), 'sd-zt', 'middle', 0, zs) + textAt(x, yBot, String(i + 1), 'sd-zt', 'middle', 0, zs));
  }
  for (let j = 1; j < ny; j++) {
    const y = fr.y0 + zh * j / ny;
    o.push('<line class="sd-zone" x1="' + (fr.x0 - 5) + '" y1="' + f2(y) + '" x2="' + fr.x0 + '" y2="' + f2(y) + '"/><line class="sd-zone" x1="' + fr.x1 + '" y1="' + f2(y) + '" x2="' + (fr.x1 + 5) + '" y2="' + f2(y) + '"/>');
  }
  for (let j = 0; j < ny; j++) {
    const y = fr.y0 + zh * (j + 0.5) / ny + zh2, L = String.fromCharCode(65 + j);
    o.push(textAt(fr.x0 - 3.5, y, L, 'sd-zt', 'middle', 0, zs) + textAt((fr.x1 + SW) / 2, y, L, 'sd-zt', 'middle', 0, zs));
  }
  // Centring marks
  o.push('<line class="sd-frame" x1="' + (SW / 2) + '" y1="0" x2="' + (SW / 2) + '" y2="' + (fr.y0 + 5) + '"/><line class="sd-frame" x1="' + (SW / 2) + '" y1="' + (fr.y1 - 5) + '" x2="' + (SW / 2) + '" y2="' + SH + '"/>');
  return o.join('');
}

/* ---- Site in plan: boundary, fence symbols, gate ----------------------------------------- */
function sitePlan(S, d, X, Y, P, sw, print) {
  const o = [], st = S.site;
  o.push('<polygon class="sd-boundary" data-o="site" points="' + st.boundary.map(P).join(' ') + '" ' + sw('eq') + '/>');
  // Fence: crosses along it, the drawing symbol for a fence line
  const f = st.fence;
  for (let i = 0; i < 4; i++) {
    const a = f[i], b = f[(i + 1) % 4], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.floor(L / 8));
    for (let j = 0; j < n; j++) {
      const t = (j + 0.5) / n, x = X(a[0] + (b[0] - a[0]) * t), y = Y(a[1] + (b[1] - a[1]) * t);
      if (st.gate && Math.hypot(a[0] + (b[0] - a[0]) * t - (st.gate.a[0] + st.gate.b[0]) / 2, a[1] + (b[1] - a[1]) * t - (st.gate.a[1] + st.gate.b[1]) / 2) < d.site.gateW) continue;
      o.push('<path class="sd-fencex" d="M' + f2(x - 0.9) + ' ' + f2(y - 0.9) + 'l1.8 1.8M' + f2(x - 0.9) + ' ' + f2(y + 0.9) + 'l1.8 -1.8"/>');
    }
  }
  return o.join('');
}

function ground(bb, X, Y, k, sw) {
  const x0 = X(bb.x0 - 4), x1 = X(bb.x1 + 4), y = Y(0);
  return '<rect class="sd-earth" x="' + f2(x0) + '" y="' + f2(y) + '" width="' + f2(x1 - x0) + '" height="3"/>' +
    '<line class="sd-ground" x1="' + f2(x0) + '" y1="' + f2(y) + '" x2="' + f2(x1) + '" y2="' + f2(y) + '" ' + sw('wall') + '/>';
}

/* ---- Annotation helpers -------------------------------------------------------------------- */
function text(x, y, s, cls = 'sd-t', anchor = 'middle', rot = 0, size) { return textAt(x, y, s, cls, anchor, rot, size); }
// A label over linework: the same text first in the paper colour, stroked wide, so a conductor
// passing behind breaks around it (a second text rather than paint-order, which not every
// program that opens the SVG reads)
function haloed(x, y, s, cls, anchor, rot, size) {
  return textAt(x, y, s, 'sd-halo', anchor, rot, size).replace('<text ', '<text stroke-width="' + f2(0.3 * size) + '" ') + textAt(x, y, s, cls, anchor, rot, size);
}
function textAt(x, y, s, cls = 'sd-t', anchor = 'middle', rot = 0, size) {
  const t = rot ? ' transform="rotate(' + f2(rot) + ' ' + f2(x) + ' ' + f2(y) + ')"' : '';
  const fs = size ? ' font-size="' + f2(size) + '"' : '';
  return '<text class="' + cls + '" x="' + f2(x) + '" y="' + f2(y) + '" text-anchor="' + anchor + '"' + t + fs + '>' + esc(s) + '</text>';
}
/* A linear dimension between paper points a and b, its line offset by off (mm) to the left of
   a→b, value in metres. The value stands over the line, read from the bottom or the right
   (ISO 129-1), and goes outside the extension lines when it would not fit between them. */
function dim(a, b, off, value, sw, label, T) {
  const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy);
  if (L < 0.5) return '';
  const fs = T ? T.note : 3.57, ah = T ? Math.max(2.5, T.h.note) : 2.5;
  const ux = dx / L, uy = dy / L, nx = uy, ny = -ux;
  const A = [a[0] + nx * off, a[1] + ny * off], B = [b[0] + nx * off, b[1] + ny * off];
  const sg = Math.sign(off) || 1;
  const ext = (p, q) => '<line class="sd-dimx" x1="' + f2(p[0] + nx * sg * 1) + '" y1="' + f2(p[1] + ny * sg * 1) + '" x2="' + f2(q[0] + nx * sg * 1.5) + '" y2="' + f2(q[1] + ny * sg * 1.5) + '"/>';
  const ar = (p, s) => { const x = p[0], y = p[1], ax = ux * s, ay = uy * s, w = ah * 0.24; return '<path class="sd-arrow" d="M' + f2(x) + ' ' + f2(y) + 'L' + f2(x + ax * ah - ay * w) + ' ' + f2(y + ay * ah + ax * w) + 'L' + f2(x + ax * ah + ay * w) + ' ' + f2(y + ay * ah - ax * w) + 'Z"/>'; };
  let ang = Math.atan2(dy, dx) * 180 / Math.PI;
  if (ang > 90.01) ang -= 180; if (ang < -90.01) ang += 180;
  const tx = label != null ? label : fm(value);
  const w = tw(tx, fs);
  const inside = L > 2 * ah + 2;
  // Over the line: "up" for text turned by ang
  const r = ang * Math.PI / 180, upx = Math.sin(r), upy = -Math.cos(r), gap = 0.25 * fs;
  let mx = (A[0] + B[0]) / 2, my = (A[1] + B[1]) / 2;
  const hc = T ? T.h.note : 2.5;
  if (w + 2 > L && Math.abs(Math.abs(ang) - 90) < 1 && L >= hc + 1) {
    // A short step in a vertical chain: the figure turns level beside it, so it never runs
    // into the next step's
    const sx = Math.sign(upx) || -1;
    return ext(a, A) + ext(b, B) + '<line class="sd-dim" x1="' + f2(A[0]) + '" y1="' + f2(A[1]) + '" x2="' + f2(B[0]) + '" y2="' + f2(B[1]) + '"/>' +
      (inside ? ar(A, 1) + ar(B, -1) : ar(A, -1) + ar(B, 1)) +
      text(mx + sx * (gap + 0.6), my + hc / 2, tx, 'sd-dt', sx < 0 ? 'end' : 'start', 0, fs);
  }
  if (w + 2 > L) {   // too long to sit between: beside the end the text reads towards
    const e = ux * Math.cos(r) + uy * Math.sin(r) >= 0 ? B : A, dir = e === B ? 1 : -1;
    mx = e[0] + ux * dir * (w / 2 + ah + 1); my = e[1] + uy * dir * (w / 2 + ah + 1);
  }
  return ext(a, A) + ext(b, B) + '<line class="sd-dim" x1="' + f2(A[0]) + '" y1="' + f2(A[1]) + '" x2="' + f2(B[0]) + '" y2="' + f2(B[1]) + '"/>' +
    (inside ? ar(A, 1) + ar(B, -1) : ar(A, -1) + ar(B, 1)) +
    text(mx + upx * gap, my + upy * gap, tx, 'sd-dt', 'middle', ang, fs);
}

/* ---- Plan annotation ----------------------------------------------------------------------- */
function planAnnot(S, d, X, Y, P, k, sw, opts, T) {
  const o = [], site = S.site, xy = p => [X(p[0]), Y(p[1])];
  // Bay centre lines
  for (const b of S.bays) {
    const W = b.F.toWorld, a = W([b.x0 - 1, 0, 0]), e = W([b.x1 + 1, 0, 0]);
    if (d.draw.cl !== false) o.push('<line class="sd-cl" x1="' + f2(X(a[0])) + '" y1="' + f2(Y(a[1])) + '" x2="' + f2(X(e[0])) + '" y2="' + f2(Y(e[1])) + '"/>');
    if (b.bay.kind === 'spare' && !b.placed.length) {
      o.push('<polygon class="sd-future" points="' + b.strip.map(P).join(' ') + '"/>');
    }
  }
  // Section mark on the plan for the bay the elevation shows
  if (opts.secBay) {
    const b = S.bays.find(v => v.id === opts.secBay);
    if (b) {
      const W = b.F.toWorld, hw = b.F.W / 2, a = xy(W([b.x0 - 4, -hw - 1.5, 0])), e = xy(W([b.x1 + 4, -hw - 1.5, 0]));
      const dx = e[0] - a[0], dy = e[1] - a[1], L = Math.hypot(dx, dy), nx = dy / L * 4, ny = -dx / L * 4;
      o.push('<line class="sd-secl" x1="' + f2(a[0]) + '" y1="' + f2(a[1]) + '" x2="' + f2(e[0]) + '" y2="' + f2(e[1]) + '"/>');
      for (const p of [a, e]) {
        o.push('<path class="sd-arrow" d="M' + f2(p[0]) + ' ' + f2(p[1]) + 'l' + f2(-nx) + ' ' + f2(-ny) + '" stroke-width="0.5"/>');
        o.push(text(p[0] - nx * 1.6, p[1] - ny * 1.6 + T.h.sec / 2, 'A', 'sd-sec', 'middle', 0, T.sec));
      }
    }
  }
  // Labels: equipment designations, bays, buses, yards, items, kept clear of each other
  if (d.draw.labels !== false) {
    const boxes = [], solid = [];
    const hit = (b, list) => list.some(q => b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1]);
    // A label's box on paper, from its anchor: a label drawn from its start runs right of x
    const take = (b, avoidSolid) => { if (hit(b, boxes) || (avoidSolid && hit(b, solid))) return false; boxes.push(b); return true; };
    const free = (x, y, w, h, anchor = 'middle', avoidSolid = false) => {
      const x0 = anchor === 'start' ? x : anchor === 'end' ? x - w : x - w / 2;
      return take([x0, y - h, x0 + w, y + 0.6], avoidSolid);
    };
    // Plant that stands on its own (a transformer, a building, a reactor) keeps names of bays and
    // switchyards off it; roads and trenches carry their own names and may be crossed.
    // A switchyard's title also keeps off the bays' equipment
    const strips = S.bays.map(b => { const pg = b.strip.map(xy); return [Math.min(...pg.map(q => q[0])), Math.min(...pg.map(q => q[1])), Math.max(...pg.map(q => q[0])), Math.max(...pg.map(q => q[1]))]; });
    for (const R of Object.values(S.items)) {
      if (R.item.type === 'road' || R.item.type === 'trench') continue;
      let pg; try { pg = footprint(R).map(xy); } catch (e) { continue; }
      solid.push([Math.min(...pg.map(q => q[0])), Math.min(...pg.map(q => q[1])), Math.max(...pg.map(q => q[0])), Math.max(...pg.map(q => q[1]))]);
    }
    const order = { yard: 0, item: 1, bay: 2, bus: 3, el: 4 };
    for (const L of S.labels.slice().sort((a, b) => order[a.kind] - order[b.kind])) {
      const p = xy(L.at);
      // On screen a label picks what it names
      const text = (...a) => { const t = textAt(...a); return opts.print || !L.o ? t : t.replace('<text ', '<text data-o="' + esc(L.o) + '" '); };
      const fn = T.note, hn = T.h.note;
      if (L.kind === 'yard') {
        const fy = T.title, w = tw(L.text, fy, true);
        for (const c of [{ at: L.at, anchor: 'start' }, ...(L.alts || [])]) {
          const q = xy(c.at), x0 = c.anchor === 'end' ? q[0] - w : q[0], b = [x0, q[1] - T.h.title - 0.6, x0 + w, q[1] + 0.6];
          if (hit(b, strips)) continue;
          if (take(b, true)) { o.push(text(q[0], q[1], L.text, 'sd-t sd-t-yard', c.anchor, 0, fy)); break; }
        }
        continue;
      }
      if (L.kind === 'item') {
        const w = Math.max(tw(L.text, fn, true), tw(L.sub || '', fn)), y1 = p[1] - 0.2 * T.pitch, y2 = y1 + T.pitch;
        if (free(p[0], (L.sub ? y2 : y1) + 0.2, w, (L.sub ? T.pitch : 0) + hn + 0.8)) {
          o.push(text(p[0], y1, L.text, 'sd-t sd-t-item', 'middle', 0, fn));
          if (L.sub) o.push(text(p[0], y2, L.sub, 'sd-t sd-t-sub', 'middle', 0, fn));
        }
        continue;
      }
      if (L.kind === 'bay') {
        let ang = -(L.yaw || 0) * 180 / Math.PI;
        if (ang > 90.01) ang -= 180; if (ang <= -90.01) ang += 180;
        const vertical = Math.abs(Math.abs(ang) - 90) < 1;
        const len = tw(L.text, fn, true), th = hn + 0.6;
        // Turned a quarter, the label runs up (or down) from its start, its letters left (or right) of x
        const bb = vertical ? (ang < 0 ? [p[0] - th, p[1] - len, p[0] + 0.6, p[1]] : [p[0] - 0.6, p[1], p[0] + th, p[1] + len]) : [p[0] - len / 2, p[1] - th, p[0] + len / 2, p[1] + 0.6];
        // ...and keeps off the equipment of the other bays
        const ok = !hit(bb, strips.filter((q, i) => S.bays[i].id !== L.o)) && take(bb, true);
        if (ok) o.push(text(p[0], p[1], L.text, 'sd-t sd-t-bay', vertical ? 'start' : 'middle', ang, fn));
        continue;
      }
      if (L.kind === 'bus') {
        const w = tw(L.text, fn, true), yb = p[1] + hn / 2, bb = [p[0] - w, yb - hn - 0.4, p[0], yb + 0.6];
        if (!hit(bb, strips) && take(bb)) o.push(text(p[0], yb, L.text, 'sd-t sd-t-bus', 'end', 0, fn));
        continue;
      }
      if (free(p[0], p[1], tw(L.text, fn) + 1, hn + 0.6)) o.push(haloed(p[0], p[1] - 0.6, L.text, 'sd-t sd-t-el', 'middle', 0, fn));
    }
  }
  if (d.draw.dims !== false) {
    // Site: overall width and depth outside the boundary, the fence setback
    const B = site.boundary;
    o.push(dim(xy(B[0]), xy(B[1]), 14, site.W, sw, null, T));
    o.push(dim(xy(B[3]), xy(B[0]), 14, site.D, sw, null, T));
    if (site.f > 0) o.push(dim(xy(B[1]), xy([B[1][0], site.f]), -6, site.f, sw, null, T));
    // Each yard: the bay chain along its busbars, the bay length
    for (const yi of S.yards) {
      const y = yi.yard, c = yi.c, bays = S.bays.filter(b => b.yardId === y.id && !b.bay.inline);
      if (!bays.length) continue;
      const yaw = y.rot * Math.PI / 180, cs = Math.cos(yaw), sn = Math.sin(yaw);
      const U = (u, s) => xy([y.x + u * cs - s * sn, y.y + u * sn + s * cs]);
      const sMax = Math.max(...bays.map(b => b.bay.side > 0 ? b.x1 : -b.x0)) + 3;
      const sMin = Math.min(...bays.map(b => b.bay.side > 0 ? -b.x0 : -b.x1).concat([-(yi.buses.length ? Math.max(...yi.buses.map(v => v.s)) : 0)])) ;
      const colsUsed = [...new Set(bays.map(b => b.bay.col))].sort((a, b) => a - b);
      const c0 = colsUsed[0], c1 = colsUsed[colsUsed.length - 1];
      for (let i = c0; i <= c1; i++) o.push(dim(U(i * c.W, sMax), U((i + 1) * c.W, sMax), 6, c.W, sw, null, T));
      if (c1 > c0) o.push(dim(U(c0 * c.W, sMax), U((c1 + 1) * c.W, sMax), 14, (c1 - c0 + 1) * c.W, sw, null, T));
      // Bay length, bus centre line to the end of the longest bay on the + side
      const lb = bays.filter(b => b.bay.side > 0 && b.placed.length).sort((a, b) => b.x1 - a.x1)[0];
      if (lb && yi.buses.length) {
        const W = lb.F.toWorld, s0 = Math.min(...yi.buses.map(v => v.s));
        const last = lb.placed[lb.placed.length - 1].el.x;
        o.push(dim(xy(W([s0, -lb.F.W / 2 - 1, 0])), xy(W([last, -lb.F.W / 2 - 1, 0])), -6, last - s0, sw, null, T));
      }
    }
  }
  // North arrow, top right of the drawing area
  o.push(north(opts.area || null, d.site.north));
  return o.join('');
}

function north(area, deg) {
  return '';
}

/* ---- Section annotation -------------------------------------------------------------------- */
function secAnnot(S, d, V, X, Y, P, k, sw, bb, T) {
  const o = [], b = V.bay, sf = b.sf, c = b.c, fn = T.note, hn = T.h.note;
  // Level line at the minimum height of live parts
  // 2 m out from the drawing, but never more than 8 mm on paper: a large scale keeps it on the sheet
  const out = Math.min(2 * k, 8), xH0 = X(bb.x0) - out, xH1 = X(bb.x1) + out, yH = Y(sf.H / 1000);
  if (d.draw.clear !== false) {
    o.push('<line class="sd-safe" x1="' + f2(xH0) + '" y1="' + f2(yH) + '" x2="' + f2(xH1) + '" y2="' + f2(yH) + '"/>');
    o.push(haloed(xH0 + 1, yH - 1, 'H = ' + fm(sf.H / 1000) + ' m, minimum height of live parts (IEC 61936-1)', 'sd-t sd-t-safe', 'start', 0, fn));
  }
  o.push(text(xH0 + 1, Y(0) + 4.2 + hn, 'FGL ±0.000', 'sd-t sd-t-sub', 'start', 0, fn));
  if (d.draw.dims !== false) {
    // Equipment positions along the bay, chained under the ground line
    const xs = b.placed.map(R => R.el.x).sort((a, b) => a - b);
    const busXs = S.yards.find(y => y.id === b.yardId).buses.map(bus => {
      const p = b.F.toWorld([0, 0, 0]);
      const q = bus.yx([(bus.u0 + bus.u1) / 2, bus.s, 0]);
      const h = [Math.cos(b.F.yaw), Math.sin(b.F.yaw)];
      return (q[0] - p[0]) * h[0] + (q[1] - p[1]) * h[1];
    }).filter(x => x > bb.x0 - 1 && x < bb.x1 + 1);
    const pts = [...new Set(xs.concat(busXs).map(v => Math.round(v * 100) / 100))].sort((a, b) => a - b);
    const yd = Y(0) + 10;
    for (let i = 0; i < pts.length - 1; i++) o.push(dim([X(pts[i]), Y(0)], [X(pts[i + 1]), Y(0)], -10, pts[i + 1] - pts[i], sw, null, T));
    if (pts.length > 2) o.push(dim([X(pts[0]), Y(0)], [X(pts[pts.length - 1]), Y(0)], -18, pts[pts.length - 1] - pts[0], sw, null, T));
    // Heights: a chain up the right side
  }
  if (d.draw.dims !== false && d.draw.levels !== false) {
    const lv = [0];
    const sup = b.placed.find(R => R.P.supH)?.P.supH;
    if (sup) lv.push(sup);
    const lows = b.placed.flatMap(R => R.live.map(l => l.lowZ)).filter(v => v > 0);
    if (lows.length) lv.push(Math.min(...lows));
    for (const bus of S.yards.find(y => y.id === b.yardId).buses) lv.push(bus.z);
    const g = b.placed.find(R => R.el.type === 'gantry');
    if (g) { lv.push(g.P.beamZ); if (g.P.peak > 0) lv.push(g.P.beamZ + g.P.peak); }
    else if (b.bay.eq.some(e => e.link)) lv.push(c.spanZ);
    // Levels too close to letter apart on the sheet keep the lower one
    const L = [];
    for (const v of [...new Set(lv.map(v => Math.round(v * 100) / 100))].sort((a, b) => a - b)) if (!L.length || (v - L[L.length - 1]) * k >= T.pitch + 0.5) L.push(v);
    // A step too short for its figure has it level beside the chain: room for it off the view
    const turned = L.slice(1).map((v, i) => tw(fm(v - L[i]), T.note)).filter((w, i) => w + 2 > (L[i + 1] - L[i]) * k);
    const xr = X(bb.x1) + 8 + (turned.length ? Math.max(...turned) + 1 : 0);
    for (let i = 0; i < L.length - 1; i++) o.push(dim([xr, Y(L[i])], [xr, Y(L[i + 1])], 0, L[i + 1] - L[i], sw, null, T));
    for (const v of L) o.push(level(xr + 9, Y(v), v, T));
  }
  if (d.draw.labels !== false) {
    const seen = [];
    for (const R of b.placed) {
      const top = Math.max(...R.term.flatMap(t => Object.values(t).map(v => v[2])), 1);
      const x = X(R.el.x);
      const s = R.el.desig || R.defn.desig, w = tw(s, fn) + 2;
      let y = Y(top) - 6 - hn;
      while (seen.some(q => Math.abs(q[0] - x) < (q[2] + w) / 2 && Math.abs(q[1] - y) < T.pitch)) y -= T.pitch + 0.5;
      seen.push([x, y, w]);
      o.push('<line class="sd-lead" x1="' + f2(x) + '" y1="' + f2(y + 1) + '" x2="' + f2(x) + '" y2="' + f2(Y(top) - 1.5) + '"/>');
      o.push(haloed(x, y, s, 'sd-t sd-t-el', 'middle', 0, fn));
    }
    for (const bus of S.yards.find(y => y.id === b.yardId).buses) {
      const p = b.F.toWorld([0, 0, 0]), q = bus.yx([(bus.u0 + bus.u1) / 2, bus.s, 0]), h = [Math.cos(b.F.yaw), Math.sin(b.F.yaw)];
      const x = (q[0] - p[0]) * h[0] + (q[1] - p[1]) * h[1];
      if (x < bb.x0 - 1 || x > bb.x1 + 1) continue;
      o.push(text(X(x), Y(bus.z) - 4 - hn, bus.bus.name, 'sd-t sd-t-bus', 'middle', 0, fn));
    }
  }
  return o.join('');
}
function level(x, y, v, T) {
  const h = T.h.note, w = 0.65 * h;
  return '<path class="sd-lvl" d="M' + f2(x - w) + ' ' + f2(y - h) + 'h' + f2(2 * w) + 'l' + f2(-w) + ' ' + f2(h) + 'z"/>' + text(x + w + 0.8, y - 0.4, (v >= 0 ? '+' : '') + v.toFixed(3), 'sd-t sd-t-lvl', 'start', 0, T.note);
}

function sideAnnot(S, d, V, X, Y, P, k, sw, bb, T) {
  const o = [];
  o.push(text(X(bb.x0) - Math.min(2 * k, 8) + 1, Y(0) + 4.2 + T.h.note, 'FGL ±0.000', 'sd-t sd-t-sub', 'start', 0, T.note));
  if (d.draw.dims !== false) {
    const yi = V.yard, c = yi.c, cols = S.bays.filter(b => b.yardId === yi.id && !b.bay.inline).map(b => b.bay.col);
    if (cols.length) {
      const c0 = Math.min(...cols), c1 = Math.max(...cols);
      for (let i = c0; i <= c1; i++) o.push(dim([X(i * c.W), Y(0)], [X((i + 1) * c.W), Y(0)], -10, c.W, sw, null, T));
    }
  }
  return o.join('');
}

/* ---- The drawing set: each sheet's number and name ----------------------------------------- */
function sheetOf(S, d, v) {
  const base = d.meta.dwg || 'SD-001';
  if (v === 'sld') return { no: base + '-00', name: 'Single line diagram' };
  if (v.startsWith('sec:')) {
    const i = S.bays.findIndex(b => b.id === v.slice(4));
    if (i >= 0) return { no: base + '-1' + String(i + 1).padStart(2, '0'), name: 'Section, ' + S.bays[i].bay.name };
  }
  if (v.startsWith('side:')) {
    const i = S.yards.findIndex(y => y.id === v.slice(5));
    if (i >= 0) return { no: base + '-2' + String(i + 1).padStart(2, '0'), name: 'Side elevation, ' + S.yards[i].yard.name };
  }
  return { no: base + '-01', name: 'General arrangement, plan' };
}
const viewIdOf = V => V.kind === 'sec' ? 'sec:' + V.bay.id : V.kind === 'side' ? 'side:' + V.yard.id : V.kind;

/* The view's own title under it, with its scale: PLAN, SECTION A–A, SIDE ELEVATION. */
function viewTitle(d, V, X, Y, bb, area, scale, T) {
  const name = V.kind === 'plan' ? 'PLAN' : V.kind === 'sec' ? 'SECTION A–A' : 'SIDE ELEVATION';
  const under = V.kind === 'plan' ? Y(bb.y0) + 8 : Math.max(Y(bb.y0), Y(0) + (d.draw.dims !== false ? 18 : 6)) + 4;
  const y1 = under + T.h.head + 2, y2 = y1 + T.h.note + 2.4;
  if (y2 > area.y1 - 2) return '';
  const x = Math.max(area.x0 + 40, Math.min(area.x1 - 40, X((bb.x0 + bb.x1) / 2)));
  return text(x, y1, name, 'sd-t sd-head', 'middle', 0, T.head) + text(x, y2, 'Scale 1:' + scale, 'sd-t', 'middle', 0, T.note);
}

/* ---- The side column: notes, legend, key plan, reference drawings, revisions, title block --- */
function sideColumn(S, d, V, fr, colW, scale, sw, view, print, T) {
  const o = [], m = d.meta, h = T.h, x0 = fr.x1 - colW, x1 = fr.x1, pad = 3, cw = colW - 2 * pad;
  const me = sheetOf(S, d, viewIdOf(V));
  const cell = (x, y, w, hh) => '<rect class="sd-tbc" x="' + f2(x) + '" y="' + f2(y) + '" width="' + f2(w) + '" height="' + f2(hh) + '"/>';
  const frameOf = (x, y, w, hh) => '<rect class="sd-tb" x="' + f2(x) + '" y="' + f2(y) + '" width="' + f2(w) + '" height="' + f2(hh) + '"/>';
  // Every table alike: thin rules in a heavier outline, text 1.2 mm in from the rules and
  // centred in its row, a label row of 1.8 mm text over rows at the notes' size
  const cp = 1.2, rH = h.lab + 2.8, rV = h.note + 2.8, mid = (y, rh, cap) => y + (rh + cap) / 2;
  // Text that fits a width: at its size, else down to the smallest allowed, else cut short
  const fit = (s, w, fs, min, bold) => {
    s = String(s);
    while (tw(s, fs, bold) > w && fs > min + 0.01) fs = Math.max(min, fs / Math.SQRT2);
    let n = s.length;
    while (n > 1 && tw(clip(s, n), fs, bold) > w) n--;
    return { s: clip(s, n), fs };
  };
  o.push('<line class="sd-frame" x1="' + x0 + '" y1="' + fr.y0 + '" x2="' + x0 + '" y2="' + fr.y1 + '"/>');

  /* Title block, from the bottom up: the fields of ISO 7200 */
  const title = V.kind === 'sld' ? 'Single line diagram' : V.kind === 'plan' ? 'General arrangement, plan' : V.kind === 'sec' ? 'Section A–A, ' + V.bay.bay.name : 'Side elevation, ' + V.yard.yard.name;
  const rows = [
    [['Owner', m.client || '–', 1]],
    [['Project', m.project || '–', 1]],
    [['Title', m.title || 'Substation', 1, 'title']],
    [['Drawing', title, 1, 'title']],
    [['Drawn', m.drawn || '–', 0.5], ['Checked', m.checked || '–', 0.5]],
    [['Approved', m.approved || '–', 0.5], ['Date', fmtDate(m.date), 0.5]],
    [['Scale', V.kind === 'sld' ? 'NTS' : '1:' + scale, 0.34], ['Sheet', d.draw.sheet, 0.33], ['Rev', m.rev || 'A', 0.33]],
    [['Drawing no.', me.no, 0.66, 'num'], ['Status', m.status || 'Concept', 0.34]],
  ];
  const rowH = row => Math.max(...row.map(c => h.lab + h[c[3] || 'note'] + 4.4));
  const tbH = rows.reduce((t, r) => t + rowH(r), 0);
  let y = fr.y1 - tbH;
  const tbTop = y;
  o.push('<rect class="sd-tb" x="' + x0 + '" y="' + f2(y) + '" width="' + colW + '" height="' + f2(tbH) + '"/>');
  for (const row of rows) {
    const rh = rowH(row);
    let x = x0;
    for (const [lab, val, w, size] of row) {
      const c = colW * w, v = fit(val, c - 2 * cp, T[size || 'note'], T.lab, true);
      o.push(cell(x, y, c, rh));
      o.push(text(x + cp, y + 1.3 + h.lab, lab, 'sd-tbl', 'start', 0, T.lab));
      o.push(text(x + cp, y + rh - 1.7, v.s, 'sd-tbv', 'start', 0, v.fs));
      x += c;
    }
    y += rh;
  }

  /* Revisions, over the title block: its headings next to the title block and the revisions
     going up from them, the newest on top, with ruled rows kept for the ones to come */
  const rvCols = [['Rev', 0.09], ['Date', 0.17], ['Description', 0.48], ['Drawn', 0.13], ['Checked', 0.13]];
  const rvHead = rH, rvRow = rV, rvN = 5, rvTop = tbTop - rvHead - rvN * rvRow;
  {
    let x = x0;
    const vals = [m.rev || 'A', fmtDate(m.date), m.status || 'Concept', m.drawn || '–', m.checked || '–'];
    const yHead = tbTop - rvHead, yRow = yHead - rvRow;
    rvCols.forEach(([lab, w], i) => {
      const c = colW * w, v = fit(vals[i], c - 2 * cp, T.note, T.lab);
      o.push(cell(x, yHead, c, rvHead));
      for (let r = 0; r < rvN; r++) o.push(cell(x, yHead - (r + 1) * rvRow, c, rvRow));
      o.push(text(x + cp, mid(yHead, rvHead, h.lab), lab, 'sd-tbl', 'start', 0, T.lab));
      o.push(text(x + cp, mid(yRow, rvRow, h.note), v.s, 'sd-note', 'start', 0, v.fs));
      x += c;
    });
    o.push(frameOf(x0, rvTop, colW, tbTop - rvTop));
  }
  const credit = rvTop - 1.6;
  o.push(text(x1 - cp, credit, 'Drawn with Adjie Brotools Substation Designer', 'sd-tbl', 'end', 0, T.lab));
  const yBottom = credit - h.lab - 4;

  /* From the top down, each block a heading and its lines: notes, the clearances, the legend,
     the key plan, the other drawings of the set. */
  let top = fr.y0 + pad;
  const gapHL = 0.55 * T.pitch, gapB = 0.9 * T.pitch, headH = h.head + gapHL;
  const heading = s => { o.push(text(x0 + pad, top + h.head, s, 'sd-head', 'start', 0, T.head)); return top + headH + h.note; };
  const notes = V.kind === 'sld' ? [
    'Not to scale. One line stands for the three phases.',
    'Symbols to IEC 60617. Designations as on the plan (IEC 81346).',
    'Each bay shows its equipment in the order it stands in the bay. Protection, control and metering circuits are not shown.',
  ] : [
    'All dimensions in metres and levels in metres above finished ground level (FGL), unless noted.',
    'Concept layout for planning. Equipment outlines are typical; replace them with the chosen manufacturer\'s data before detailed design.',
  ];
  if (V.kind === 'sld') {
    for (const yi of S.yards) { const yd = yi.yard; notes.push(yd.name + ': ' + (SCHEMES[yd.scheme] || '').toLowerCase() + ', Um ' + yd.Um + ' kV, LIWV ' + yd.LI + ' kV' + (yd.SI ? ', SIWV ' + yd.SI + ' kV' : '') + '.'); }
  } else if (S.yards.length) {
    notes.push('Busbars: ' + S.yards.map(yi => yi.yard.name + ', ' + (SCHEMES[yi.yard.scheme] || '').toLowerCase()).join('; ') + '.');
    const tables = [...new Set(S.yards.map(yi => { const r = String(yi.sf.ref || 'IEC 61936-1'); return r.startsWith('IEC') ? r.split(',')[0].trim() : 'a custom basis'; }))];
    notes.push('Clearances in the table to ' + tables.join(' and ') + ': N phase to earth and phase to phase, H the least height of live parts over access ways, E from live parts to the fence.');
  }
  {
    let y = heading('NOTES');
    const ind = 2.6 * h.note, per = Math.floor((cw - ind) / (T.note * 0.5));
    notes.forEach((n, i) => {
      wrap(n, per).forEach((l, j) => {
        if (!j) o.push(text(x0 + pad, y, (i + 1) + '.', 'sd-note', 'start', 0, T.note));
        o.push(text(x0 + pad + ind, y, l, 'sd-note', 'start', 0, T.note));
        y += T.pitch;
      });
      y += 0.35 * h.note;
    });
    top = y - h.note + gapB;
  }
  /* Electrical clearances, one row a switchyard */
  if (V.kind !== 'sld' && S.yards.length) {
    const si = S.yards.some(yi => yi.yard.SI);
    // Each heading over its unit, so the figures' columns stay narrow on a small sheet
    const cols = [['Switchyard', '', yi => yi.yard.name], ['Um', 'kV', yi => yi.yard.Um], ['LIWV', 'kV', yi => yi.yard.LI]]
      .concat(si ? [['SIWV', 'kV', yi => yi.yard.SI || '–']] : [])
      .concat([['N ph–e', 'mm', yi => yi.sf.N], ['N ph–ph', 'mm', yi => yi.sf.Npp], ['H', 'mm', yi => yi.sf.H], ['E', 'mm', yi => yi.sf.E]]);
    const nv = cols.length - 1, vMin = Math.max(...cols.slice(1).map(c => tw(c[0], T.lab) + 2 * cp), tw('00000', T.note) + 2 * cp);
    const nW = Math.min(cw - nv * vMin, Math.max(tw('Switchyard', T.lab), ...S.yards.map(yi => tw(yi.yard.name, T.note, true))) + 2 * cp);
    const vW = (cw - nW) / nv, rH2 = 2 * h.lab + 1.2 + 2.8;
    let y = heading('ELECTRICAL CLEARANCES') - h.note;
    const y0 = y;
    let x = x0 + pad;
    cols.forEach(([lab, unit], i) => {
      const w = i ? vW : nW, tx = i ? x + w - cp : x + cp, an = i ? 'end' : 'start';
      o.push(cell(x, y, w, rH2));
      o.push(text(tx, y + 1.4 + h.lab, fit(lab, w - 2 * cp, T.lab, T.lab).s, 'sd-tbl', an, 0, T.lab));
      if (unit) o.push(text(tx, y + rH2 - 1.4, unit, 'sd-tbl', an, 0, T.lab));
      x += w;
    });
    y += rH2;
    for (const yi of S.yards) {
      x = x0 + pad;
      cols.forEach(([, , val], i) => { const w = i ? vW : nW, v = fit(val(yi), w - 2 * cp, T.note, T.note, !i); o.push(cell(x, y, w, rV)); o.push(text(i ? x + w - cp : x + cp, mid(y, rV, h.note), v.s, i ? 'sd-note' : 'sd-note sd-b', i ? 'end' : 'start', 0, v.fs)); x += w; });
      y += rV;
    }
    o.push(frameOf(x0 + pad, y0, cw, y - y0));
    top = y + gapB;
  }

  /* What is left down to the revisions: the legend, the key plan and the list of the other
     drawings share it, each given what it needs at least before any gets more. */
  const room = yBottom - top;
  const kp = V.kind === 'sec' || V.kind === 'side';
  const legRows = V.kind === 'sld' ? null : legendRows(S, V);
  const kf = 1.3, keyRowH = Math.max(5.4, (2 * h.note + 0.6) / kf);
  const legNeed = V.kind === 'sld' ? headH + kf * sldKey(V.legend, 0, 0, cw, 1e6, print, keyRowH, T.note).h + gapB : legRows.length ? headH + rH + legRows.length * rV + gapB : 0;
  const others = ['sld', 'plan'].concat(S.bays.map(b => 'sec:' + b.id), S.yards.map(v => 'side:' + v.yard.id)).filter(v => v !== viewIdOf(V));
  const refNeed = others.length ? headH + others.length * T.pitch + gapB : 0;
  const kb = keyBounds(S, d), kpNeed = kp ? headH + 2 * h.head + Math.min(cw * kb.h / kb.w, 200) + gapB : 0;
  const want = [legNeed, kpNeed, refNeed];
  const least = [Math.min(legNeed, V.kind === 'sld' ? headH + 3 * T.pitch + gapB : headH + rH + 3 * rV + gapB), kp ? headH + 45 + gapB : 0, Math.min(refNeed, headH + 2 * T.pitch + gapB)];
  const got = [0, 0, 0];
  let left = room;
  for (let i = 0; i < 3; i++) if (least[i] > 0 && least[i] <= left) { got[i] = least[i]; left -= least[i]; }
  if (!got[0] && legNeed && left > headH + rH + rV) { got[0] = left; left = 0; }
  for (let i = 0; i < 3; i++) if (got[i]) { const g = Math.min(want[i] - got[i], left); got[i] += g; left -= g; }
  // The equipment table takes whole rows: what is over goes on to the key plan, else the list
  if (got[0] && V.kind !== 'sld') {
    const fits = Math.max(0, Math.floor((got[0] - gapB - headH - rH) / rV + 0.01));
    const spare = got[0] - (headH + rH + Math.min(fits, legRows.length) * rV + gapB);
    if (spare > 0) {
      got[0] -= spare;
      const j = got[1] && got[1] < want[1] ? 1 : got[2] ? 2 : -1;
      if (j >= 0) got[j] += spare;
    }
  }

  /* Legend: the key to the symbols, or what the drawing shows by designation */
  if (got[0]) {
    const yEnd = top + got[0] - gapB;
    if (V.kind === 'sld') {
      const y = heading('SYMBOLS');
      // The symbols drawn a little larger than on the diagram, their names at the notes' size
      const kx = x0 + pad, ky = y - h.note - 1.2;
      const K = sldKey(V.legend, kx, ky, cw / kf, (yEnd - ky) / kf, print, keyRowH, T.note / kf);
      o.push('<g transform="translate(' + f2(kx) + ' ' + f2(ky) + ') scale(' + kf + ') translate(' + f2(-kx) + ' ' + f2(-ky) + ')">' + K.svg + '</g>');
      if (K.more > 0) o.push(text(kx, ky + K.h * kf + h.note, '+ ' + K.more + ' more', 'sd-note', 'start', 0, T.note));
    } else {
      // A table like the clearances: designation, what it is, how many
      let y = heading(V.kind === 'sec' ? 'EQUIPMENT IN THIS BAY' : 'EQUIPMENT') - h.note;
      const y0 = y, xa = x0 + pad;
      const dw = Math.max(tw('Item', T.lab) + 2 * cp, ...legRows.map(r => tw(r[0], T.note, true) + 2 * cp));
      const qw = Math.max(tw('Qty', T.lab) + 2 * cp, ...legRows.map(r => tw(r[2], T.note) + 2 * cp));
      const nw = cw - dw - qw, per = Math.floor((nw - 2 * cp) / (T.note * 0.5));
      const max = Math.max(0, Math.floor((yEnd - y - rH) / rV + 0.01));
      const shown = legRows.length > max ? Math.max(0, max - 1) : legRows.length;
      const row = (hh, a, b, c, cls, fs, cap, bold) => {
        o.push(cell(xa, y, dw, hh), cell(xa + dw, y, nw, hh), cell(xa + dw + nw, y, qw, hh));
        const yb = mid(y, hh, cap);
        o.push(text(xa + cp, yb, a, bold ? cls + ' sd-b' : cls, 'start', 0, fs));
        o.push(text(xa + dw + cp, yb, b, cls, 'start', 0, fs));
        o.push(text(xa + cw - cp, yb, c, cls, 'end', 0, fs));
        y += hh;
      };
      row(rH, 'Item', 'Description', 'Qty', 'sd-tbl', T.lab, h.lab);
      legRows.slice(0, shown).forEach(r => row(rV, r[0], clip(r[1], per), r[2], 'sd-note', T.note, h.note, true));
      o.push(frameOf(xa, y0, cw, y - y0));
      if (shown < legRows.length) o.push(text(xa, y + 1.2 + h.note, '+ ' + (legRows.length - shown) + ' more, see the schedule', 'sd-note', 'start', 0, T.note));
    }
    top += got[0];
  }

  /* Key plan: where the section is cut, or which side the elevation looks at */
  if (got[1]) {
    heading('KEY PLAN');
    o.push(keyPlan(S, d, V, kb, { x0: x0 + pad, y0: top + headH, x1: x1 - pad, y1: top + got[1] - gapB }, T));
    top += got[1];
  }

  /* Reference drawings: the rest of the set, numbered as their title blocks number them. What
     is left under them stays free, over the revisions, for the revisions to come. */
  if (got[2]) {
    const max = Math.max(0, Math.floor((got[2] - headH - gapB) / T.pitch + 0.01));
    const shown = others.length > max ? Math.max(0, max - 1) : others.length;
    let y = heading('REFERENCE DRAWINGS');
    const nums = others.slice(0, shown).map(v => sheetOf(S, d, v));
    const nw = Math.max(10, ...nums.map(q => tw(q.no, T.note, true) + 3));
    for (const q of nums) {
      o.push(text(x0 + pad, y, q.no, 'sd-note sd-b', 'start', 0, T.note));
      o.push(text(x0 + pad + nw, y, clip(q.name, Math.floor((cw - nw) / (T.note * 0.5))), 'sd-note', 'start', 0, T.note));
      y += T.pitch;
    }
    if (shown < others.length) o.push(text(x0 + pad, y, '+ ' + (others.length - shown) + ' more', 'sd-note', 'start', 0, T.note));
  }
  return o.join('');
}

/* A small plan of the site, the bay the section cuts filled in and the cut marked A–A, or for a
   side elevation the switchyard filled in and the way it is seen. */
function keyBounds(S, d) {
  let x0 = 0, y0 = 0, x1 = d.site.W, y1 = d.site.D;
  for (const b of S.bays) for (const p of b.strip) { x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]); }
  return { x0, y0, x1, y1, w: Math.max(1, x1 - x0), h: Math.max(1, y1 - y0) };
}
function keyPlan(S, d, V, kb, box, T) {
  const o = [];
  const bx0 = kb.x0, by0 = kb.y0;
  const mw = kb.w, mh = kb.h, bw = box.x1 - box.x0, bh = box.y1 - box.y0 - 2 * T.h.head;
  if (mw <= 0 || mh <= 0 || bh < 20) return '';
  const k = Math.min(bw / mw, bh / mh);
  const ox = box.x0 + (bw - mw * k) / 2 - bx0 * k, oy = box.y0 + T.h.head + (bh + mh * k) / 2 + by0 * k;
  const X = x => ox + x * k, Y = y => oy - y * k, P = p => f2(X(p[0])) + ',' + f2(Y(p[1]));
  const st = S.site;
  o.push('<polygon class="sd-kp sd-kp-site" points="' + st.boundary.map(P).join(' ') + '"/>');
  o.push('<polygon class="sd-kp sd-kp-fence" points="' + st.fence.map(P).join(' ') + '"/>');
  for (const R of Object.values(S.items)) {
    if (R.item.type === 'trench') continue;
    let pg; try { pg = footprint(R); } catch (e) { continue; }
    o.push('<polygon class="sd-kp' + (R.item.type === 'road' ? ' sd-kp-road' : '') + '" points="' + pg.map(P).join(' ') + '"/>');
  }
  const on = b => (V.kind === 'sec' && b.id === V.bay.id) || (V.kind === 'side' && b.yardId === V.yard.id);
  for (const b of S.bays) o.push('<polygon class="sd-kp' + (on(b) ? ' sd-kp-on' : '') + '" points="' + b.strip.map(P).join(' ') + '"/>');
  for (const bus of Object.values(S.buses)) {
    const ph = bus.phases[Math.floor(bus.phases.length / 2)] || bus.phases[0];
    if (ph && ph.length) o.push('<polyline class="sd-kp-bus" points="' + [ph[0], ph[ph.length - 1]].map(P).join(' ') + '"/>');
  }
  // The cutting plane (ISO 128-44): a chain line along the bay, arrows the way it is seen
  const arrow = (p, dx, dy, lab) => {
    const L = Math.max(4, 1.6 * T.h.head), w = 0.32 * L, ex = p[0] + dx * L, ey = p[1] + dy * L;
    let s = '<line class="sd-kp-cut" x1="' + f2(p[0]) + '" y1="' + f2(p[1]) + '" x2="' + f2(ex) + '" y2="' + f2(ey) + '"/>' +
      '<path class="sd-arrow sd-kp-arrow" d="M' + f2(ex + dx * w) + ' ' + f2(ey + dy * w) + 'L' + f2(ex - dy * w * 0.8) + ' ' + f2(ey + dx * w * 0.8) + 'L' + f2(ex + dy * w * 0.8) + ' ' + f2(ey - dx * w * 0.8) + 'Z"/>';
    if (lab) s += text(ex + dx * (w + 0.8 + T.h.head * 0.6), ey + dy * (w + 0.8 + T.h.head * 0.6) + T.h.head / 2, lab, 'sd-head', 'middle', 0, T.head);
    return s;
  };
  if (V.kind === 'sec') {
    const b = V.bay, W = b.F.toWorld, ext = Math.max(2, 4 / k);
    const a = W([b.x0 - ext, 0, 0]), e = W([b.x1 + ext, 0, 0]), pa = [X(a[0]), Y(a[1])], pe = [X(e[0]), Y(e[1])];
    o.push('<line class="sd-kp-cut sd-kp-chain" x1="' + f2(pa[0]) + '" y1="' + f2(pa[1]) + '" x2="' + f2(pe[0]) + '" y2="' + f2(pe[1]) + '"/>');
    // Seen from the right of the bay's axis, looking left (project.js)
    const dx = -Math.sin(b.F.yaw), dy = -Math.cos(b.F.yaw);
    o.push(arrow(pa, dx, dy, 'A') + arrow(pe, dx, dy, 'A'));
  } else if (V.kind === 'side') {
    const yd = V.yard.yard, r = yd.rot * Math.PI / 180, strips = S.bays.filter(b => b.yardId === V.yard.id).flatMap(b => b.strip);
    if (strips.length) {
      // From the side the depth runs away from: behind the yard's lowest s, looking along +s
      const sv = p => -(p[0] - yd.x) * Math.sin(r) + (p[1] - yd.y) * Math.cos(r), uv = p => (p[0] - yd.x) * Math.cos(r) + (p[1] - yd.y) * Math.sin(r);
      const s0 = Math.min(...strips.map(sv)) - 3 / k - T.h.head * 1.2 / k, u0 = Math.min(...strips.map(uv)), u1 = Math.max(...strips.map(uv));
      const at = u => [yd.x + u * Math.cos(r) - s0 * Math.sin(r), yd.y + u * Math.sin(r) + s0 * Math.cos(r)];
      const dx = -Math.sin(r), dy = -Math.cos(r);
      for (const u of [u0 + (u1 - u0) * 0.25, u0 + (u1 - u0) * 0.75]) { const q = at(u); o.push(arrow([X(q[0]) - dx * 5, Y(q[1]) - dy * 5], dx, dy, '')); }
    }
  }
  return '<g class="sd-kplan">' + o.join('') + '</g>';
}

function legendRows(S, V) {
  if (V.kind === 'sec') {
    return V.bay.placed.map(R => [R.el.desig || R.defn.desig, R.defn.name + paramNote(R), '×3']);
  }
  const counts = new Map();
  for (const R of Object.values(S.els)) {
    const key = (R.el.desig || R.defn.desig) + '|' + R.defn.name + ' ' + R.c.kv + ' kV';
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  for (const R of Object.values(S.items)) {
    const key = (R.item.desig || R.defn.desig) + '|' + R.defn.name;
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => a[0].localeCompare(b[0], 'en', { numeric: true })).map(([k, n]) => { const [a, b] = k.split('|'); return [a, b, String(n)]; });
}
function paramNote(R) {
  const P = R.P;
  if (R.el.type === 'ds') return ', ' + ({ cb: 'centre break', db: 'double break', vb: 'vertical break', pg: 'pantograph' }[P.variant]) + (P.es !== 'none' ? ', earthing switch' : '');
  if (R.el.type === 'cb') return P.variant === 'double' ? ', T-type' : ', I-type';
  return '';
}

function fmtDate(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
  if (!m) return iso || '–';
  const mon = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][+m[2] - 1];
  return +m[3] + ' ' + mon + ' ' + m[1];
}
function clip(s, n) { s = String(s); return s.length > n ? s.slice(0, Math.max(1, n - 1)) + '…' : s; }
function wrap(s, n) {
  const words = String(s).split(/\s+/), out = [];
  let line = '';
  for (const w of words) { if ((line + ' ' + w).trim().length > n && line) { out.push(line); line = w; } else line = (line + ' ' + w).trim(); }
  if (line) out.push(line);
  return out;
}

/* Colours and weights for a file: black and white, the conductors in a dark blue. */
const PRINT_CSS = [
  '.sd-paper{fill:#fff}', 'text{fill:#111}',
  'polygon,circle,path,polyline,rect{stroke:#111;fill:#fff;stroke-linejoin:round;stroke-linecap:round}',
  '.sd-l,.sd-sub,polyline.sd-l{fill:none}', '.sd-cond,.sd-bus{stroke:#173f8a;fill:none}', '.sd-bus{stroke:#173f8a}',
  '.sd-conc{stroke:#555}', '.sd-thin{stroke:#333;fill:none}', '.sd-cable{stroke:#5a3b16;fill:none}',
  '.sd-road{fill:#ececec;stroke:#444}', '.sd-rsf{fill:#ececec;stroke:none}', '.sd-trench{fill:#f4f4f4;stroke:#444;stroke-dasharray:2 1}', '.sd-stone{fill:#f7f7f7;stroke:#999}',
  '.sd-wall{fill:url(#sdWall)}', '.sd-fence{stroke:#111;fill:none;stroke-dasharray:3 1.2}', '.sd-fencex{stroke:#111;stroke-width:0.25;fill:none}',
  '.sd-boundary{fill:none;stroke:#111;stroke-width:0.5;stroke-dasharray:8 1.5 1.5 1.5}',
  '.sd-cl{stroke:#444;stroke-width:0.13;stroke-dasharray:6 1.2 1 1.2;fill:none}', '.sd-secl{stroke:#111;stroke-width:0.35;stroke-dasharray:8 1.5 1.5 1.5}',
  '.sd-dim,.sd-dimx{stroke:#111;stroke-width:0.13;fill:none}', '.sd-arrow{fill:#111;stroke:none}', '.sd-lead{stroke:#111;stroke-width:0.13}',
  '.sd-safe{stroke:#b45309;stroke-width:0.25;stroke-dasharray:4 1 1 1;fill:none}', '.sd-t-safe{fill:#b45309}',
  '.sd-earth{fill:url(#sdEarth);stroke:none}', '.sd-hatch{stroke:#666;stroke-width:0.13}', '.sd-ground{stroke:#111;stroke-width:0.5}',
  '.sd-frame{fill:none;stroke:#111;stroke-width:0.7}', '.sd-zone{stroke:#111;stroke-width:0.35}', '.sd-zt{fill:#111}',
  '.sd-tb{fill:none;stroke:#111;stroke-width:0.5}', '.sd-tbc{fill:none;stroke:#111;stroke-width:0.18}', '.sd-tbl{fill:#444}', '.sd-tbv{fill:#111;font-weight:600}',
  '.sd-future{fill:none;stroke:#666;stroke-width:0.25;stroke-dasharray:3 1.5}', '.sd-lvl{fill:#111;stroke:none}',
  '.sd-t-yard,.sd-t-bay,.sd-t-bus,.sd-t-item,.sd-sec{font-weight:700}',
  '.sd-head{font-weight:700}', '.sd-b{font-weight:700}', '.sd-dot{fill:#173f8a;stroke:#173f8a}',
  '.sd-kp{fill:none;stroke:#555;stroke-width:0.13}', '.sd-kp-site{stroke:#111;stroke-width:0.25;stroke-dasharray:4 1 1 1}', '.sd-kp-fence{stroke-dasharray:1.5 0.8}',
  '.sd-kp-road{fill:#ececec}', '.sd-kp-on{fill:#c9d3e6;stroke:#111;stroke-width:0.25}', '.sd-kp-bus{stroke:#173f8a;stroke-width:0.35;fill:none}',
  '.sd-kp-cut{stroke:#111;stroke-width:0.5;fill:none}', '.sd-kp-chain{stroke-width:0.25;stroke-dasharray:6 1 1 1}', '.sd-kp-arrow{fill:#111}',
  '.sd-pick{fill:none;stroke:none}', '.sd-halo{fill:#fff;stroke:#fff;stroke-linejoin:round}',
  '.sd-sb{font-weight:700}', '.sd-sbus{font-weight:700;fill:#173f8a}', '.sd-soft{fill:#444}',
].join('');
