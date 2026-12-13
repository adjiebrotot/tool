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
import { sldScene, sldSvg, sldKey } from './sld.js';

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
  const V = { kind: 'sld', legend: L.scn.legend };
  const sw = cls => print ? 'stroke-width="' + (WT[cls] || WT.eq)[0] + '"' : '';
  const out = [];
  out.push('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + SW + ' ' + SH + '"' + (print ? ' width="' + SW + 'mm" height="' + SH + 'mm"' : '') + ' class="sd-svg sd-sld' + (print ? ' sd-print' : '') + '" font-family="DM Sans, Arial, Helvetica, sans-serif">');
  if (print) out.push('<style>' + PRINT_CSS + '</style>');
  out.push('<defs><clipPath id="sdClip"><rect x="' + area.x0 + '" y="' + area.y0 + '" width="' + (area.x1 - area.x0) + '" height="' + (area.y1 - area.y0) + '"/></clipPath></defs>');
  out.push('<rect class="sd-paper" x="0" y="0" width="' + SW + '" height="' + SH + '"/>');
  if (d.draw.sheetOn !== false || print) out.push(frame(fr, SW, SH, sw));
  out.push('<g clip-path="url(#sdClip)">' + sldSvg(L.scn.prims, L.k, L.ox, L.oy, print) + '</g>');
  if (!print) out.push('<g class="sd-overlay"></g>');
  if (d.draw.sheetOn !== false || print) out.push(titleBlock(S, d, V, fr, colW, 0, SW, SH, sw, 'sld', print));
  out.push('</svg>');
  let svg = out.join('');
  if (opts.idp) svg = svg.replace(/\bsdClip\b/g, opts.idp + 'Clip');
  const map = { k: L.k, ox: L.ox, oy: L.oy, scale: 0, SW, SH, toModel: (px, py) => [(px - L.ox) / L.k, (py - L.oy) / L.k], kind: 'sld', V };
  return { svg, map };
}

export function draw(S, d, view, opts = {}) {
  if (view === 'sld') return drawSLD(S, d, opts);
  const V = viewShapes(S, view || 'plan');
  const print = !!opts.print;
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
  const cx = (area.x0 + area.x1) / 2, cy = (area.y0 + area.y1) / 2;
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
  if (d.draw.sheetOn !== false || print) out.push(frame(fr, SW, SH, sw));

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
  if (V.kind === 'plan') out.push(planAnnot(S, d, X, Y, P, k, sw, opts));
  else if (V.kind === 'sec') out.push(secAnnot(S, d, V, X, Y, P, k, sw, bb));
  else out.push(sideAnnot(S, d, V, X, Y, P, k, sw, bb));
  out.push('</g>');
  if (!print) out.push('<g class="sd-overlay"></g>');
  if (d.draw.sheetOn !== false || print) out.push(titleBlock(S, d, V, fr, colW, scale, SW, SH, sw, view));
  out.push('</svg>');
  let svg = out.join('');
  // More than one sheet on a page (the template pictures) keeps its own clip and patterns
  if (opts.idp) svg = svg.replace(/\bsd(Clip|Earth|Wall)\b/g, opts.idp + '$1');
  return { svg, map };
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
function frame(fr, SW, SH, sw) {
  const o = [];
  o.push('<rect class="sd-frame" x="' + fr.x0 + '" y="' + fr.y0 + '" width="' + (fr.x1 - fr.x0) + '" height="' + (fr.y1 - fr.y0) + '" ' + sw('bld').replace('0.5', '0.7') + '/>');
  const zw = (fr.x1 - fr.x0), zh = (fr.y1 - fr.y0);
  const nx = Math.max(4, Math.round(zw / 50)), ny = Math.max(3, Math.round(zh / 50));
  for (let i = 1; i < nx; i++) {
    const x = fr.x0 + zw * i / nx;
    o.push('<line class="sd-zone" x1="' + f2(x) + '" y1="' + (fr.y0 - 5) + '" x2="' + f2(x) + '" y2="' + fr.y0 + '"/><line class="sd-zone" x1="' + f2(x) + '" y1="' + fr.y1 + '" x2="' + f2(x) + '" y2="' + (fr.y1 + 5) + '"/>');
  }
  for (let i = 0; i < nx; i++) {
    const x = fr.x0 + zw * (i + 0.5) / nx;
    o.push('<text class="sd-zt" x="' + f2(x) + '" y="' + (fr.y0 - 2) + '" text-anchor="middle">' + (i + 1) + '</text><text class="sd-zt" x="' + f2(x) + '" y="' + (fr.y1 + 5) + '" text-anchor="middle">' + (i + 1) + '</text>');
  }
  for (let j = 1; j < ny; j++) {
    const y = fr.y0 + zh * j / ny;
    o.push('<line class="sd-zone" x1="' + (fr.x0 - 5) + '" y1="' + f2(y) + '" x2="' + fr.x0 + '" y2="' + f2(y) + '"/><line class="sd-zone" x1="' + fr.x1 + '" y1="' + f2(y) + '" x2="' + (fr.x1 + 5) + '" y2="' + f2(y) + '"/>');
  }
  for (let j = 0; j < ny; j++) {
    const y = fr.y0 + zh * (j + 0.5) / ny, L = String.fromCharCode(65 + j);
    o.push('<text class="sd-zt" x="' + (fr.x0 - 3) + '" y="' + f2(y + 1) + '" text-anchor="middle">' + L + '</text><text class="sd-zt" x="' + (fr.x1 + 3) + '" y="' + f2(y + 1) + '" text-anchor="middle">' + L + '</text>');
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
function textAt(x, y, s, cls = 'sd-t', anchor = 'middle', rot = 0, size) {
  const t = rot ? ' transform="rotate(' + f2(rot) + ' ' + f2(x) + ' ' + f2(y) + ')"' : '';
  const fs = size ? ' font-size="' + size + '"' : '';
  return '<text class="' + cls + '" x="' + f2(x) + '" y="' + f2(y) + '" text-anchor="' + anchor + '"' + t + fs + '>' + esc(s) + '</text>';
}
/* A linear dimension between paper points a and b, its line offset by off (mm) to the left of
   a→b, value in metres. */
function dim(a, b, off, value, sw, label) {
  const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy);
  if (L < 0.5) return '';
  const ux = dx / L, uy = dy / L, nx = uy, ny = -ux;
  const A = [a[0] + nx * off, a[1] + ny * off], B = [b[0] + nx * off, b[1] + ny * off];
  const ext = (p, q) => '<line class="sd-dimx" x1="' + f2(p[0] + nx * Math.sign(off) * 1) + '" y1="' + f2(p[1] + ny * Math.sign(off) * 1) + '" x2="' + f2(q[0] + nx * Math.sign(off) * 1.5) + '" y2="' + f2(q[1] + ny * Math.sign(off) * 1.5) + '"/>';
  const ar = (p, s) => { const x = p[0], y = p[1], ax = ux * s, ay = uy * s; return '<path class="sd-arrow" d="M' + f2(x) + ' ' + f2(y) + 'L' + f2(x + ax * 2.5 - ay * 0.6) + ' ' + f2(y + ay * 2.5 + ax * 0.6) + 'L' + f2(x + ax * 2.5 + ay * 0.6) + ' ' + f2(y + ay * 2.5 - ax * 0.6) + 'Z"/>'; };
  let ang = Math.atan2(dy, dx) * 180 / Math.PI;
  if (ang > 90.01) ang -= 180; if (ang < -90.01) ang += 180;
  const mx = (A[0] + B[0]) / 2 + nx * 1.2 * Math.sign(off || 1), my = (A[1] + B[1]) / 2 + ny * 1.2 * Math.sign(off || 1);
  const tx = label != null ? label : fm(value);
  const inside = L > 9;
  return ext(a, A) + ext(b, B) + '<line class="sd-dim" x1="' + f2(A[0]) + '" y1="' + f2(A[1]) + '" x2="' + f2(B[0]) + '" y2="' + f2(B[1]) + '"/>' +
    (inside ? ar(A, 1) + ar(B, -1) : ar(A, -1) + ar(B, 1)) +
    text(mx, my + (Math.abs(ang) < 45 ? -0.2 : 0.8), tx, 'sd-dt', 'middle', ang);
}

/* ---- Plan annotation ----------------------------------------------------------------------- */
function planAnnot(S, d, X, Y, P, k, sw, opts) {
  const o = [], site = S.site, xy = p => [X(p[0]), Y(p[1])];
  // Bay centre lines
  for (const b of S.bays) {
    const W = b.F.toWorld, a = W([b.x0 - 1, 0, 0]), e = W([b.x1 + 1, 0, 0]);
    o.push('<line class="sd-cl" x1="' + f2(X(a[0])) + '" y1="' + f2(Y(a[1])) + '" x2="' + f2(X(e[0])) + '" y2="' + f2(Y(e[1])) + '"/>');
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
        o.push(text(p[0] - nx * 1.6, p[1] - ny * 1.6 + 1.6, 'A', 'sd-sec', 'middle'));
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
      if (L.kind === 'yard') {
        const w = L.text.length * 2.4;
        for (const c of [{ at: L.at, anchor: 'start' }, ...(L.alts || [])]) {
          const q = xy(c.at), x0 = c.anchor === 'end' ? q[0] - w : q[0], b = [x0, q[1] - 4, x0 + w, q[1] + 0.6];
          if (hit(b, strips)) continue;
          if (take(b, true)) { o.push(text(q[0], q[1], L.text, 'sd-t sd-t-yard', c.anchor)); break; }
        }
        continue;
      }
      if (L.kind === 'item') {
        const size = 2.5;
        if (free(p[0], p[1] - 2, Math.max(L.text.length, (L.sub || '').length) * 1.45, 6)) {
          o.push(text(p[0], p[1] - 2.2, L.text, 'sd-t sd-t-item'));
          if (L.sub) o.push(text(p[0], p[1] + 1.2, L.sub, 'sd-t sd-t-sub'));
        }
        continue;
      }
      if (L.kind === 'bay') {
        let ang = -(L.yaw || 0) * 180 / Math.PI;
        if (ang > 90.01) ang -= 180; if (ang <= -90.01) ang += 180;
        const vertical = Math.abs(Math.abs(ang) - 90) < 1;
        const len = L.text.length * 1.8;
        // Turned a quarter, the label runs up (or down) from its start, its letters left (or right) of x
        const bb = vertical ? (ang < 0 ? [p[0] - 2.8, p[1] - len, p[0] + 0.6, p[1]] : [p[0] - 0.6, p[1], p[0] + 2.8, p[1] + len]) : [p[0] - len / 2, p[1] - 4, p[0] + len / 2, p[1] + 0.6];
        // ...and keeps off the equipment of the other bays
        const ok = !hit(bb, strips.filter((q, i) => S.bays[i].id !== L.o)) && take(bb, true);
        if (ok) o.push(text(p[0], p[1], L.text, 'sd-t sd-t-bay', vertical ? 'start' : 'middle', ang));
        continue;
      }
      if (L.kind === 'bus') {
        const w = L.text.length * 1.6, bb = [p[0] - w, p[1] + 0.8 - 3, p[0], p[1] + 1.4];
        if (!hit(bb, strips) && take(bb)) o.push(text(p[0], p[1] + 0.8, L.text, 'sd-t sd-t-bus', 'end'));
        continue;
      }
      if (free(p[0], p[1], L.text.length * 1.3 + 1, 2.4)) o.push(text(p[0], p[1] - 0.6, L.text, 'sd-t sd-t-el'));
    }
  }
  if (d.draw.dims !== false) {
    // Site: overall width and depth outside the boundary, the fence setback
    const B = site.boundary;
    o.push(dim(xy(B[0]), xy(B[1]), 14, site.W, sw));
    o.push(dim(xy(B[3]), xy(B[0]), 14, site.D, sw));
    if (site.f > 0) o.push(dim(xy(B[1]), xy([B[1][0], site.f]), -6, site.f, sw));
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
      for (let i = c0; i <= c1; i++) o.push(dim(U(i * c.W, sMax), U((i + 1) * c.W, sMax), 6, c.W, sw));
      if (c1 > c0) o.push(dim(U(c0 * c.W, sMax), U((c1 + 1) * c.W, sMax), 14, (c1 - c0 + 1) * c.W, sw));
      // Bay length, bus centre line to the end of the longest bay on the + side
      const lb = bays.filter(b => b.bay.side > 0 && b.placed.length).sort((a, b) => b.x1 - a.x1)[0];
      if (lb && yi.buses.length) {
        const W = lb.F.toWorld, s0 = Math.min(...yi.buses.map(v => v.s));
        const last = lb.placed[lb.placed.length - 1].el.x;
        o.push(dim(xy(W([s0, -lb.F.W / 2 - 1, 0])), xy(W([last, -lb.F.W / 2 - 1, 0])), -6, last - s0, sw));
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
function secAnnot(S, d, V, X, Y, P, k, sw, bb) {
  const o = [], b = V.bay, sf = b.sf, c = b.c;
  // Level line at the minimum height of live parts
  const xH0 = X(bb.x0 - 2), xH1 = X(bb.x1 + 2), yH = Y(sf.H / 1000);
  o.push('<line class="sd-safe" x1="' + f2(xH0) + '" y1="' + f2(yH) + '" x2="' + f2(xH1) + '" y2="' + f2(yH) + '"/>');
  o.push(text(xH0 + 1, yH - 1, 'H = ' + fm(sf.H / 1000) + ' m, minimum height of live parts (IEC 61936-1)', 'sd-t sd-t-safe', 'start'));
  o.push(text(X(bb.x0 - 2) + 1, Y(0) + 6, 'FGL ±0.000', 'sd-t sd-t-sub', 'start'));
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
    for (let i = 0; i < pts.length - 1; i++) o.push(dim([X(pts[i]), Y(0)], [X(pts[i + 1]), Y(0)], -10, pts[i + 1] - pts[i], sw));
    if (pts.length > 2) o.push(dim([X(pts[0]), Y(0)], [X(pts[pts.length - 1]), Y(0)], -18, pts[pts.length - 1] - pts[0], sw));
    // Heights: a chain up the right side
    const lv = [0];
    const sup = b.placed.find(R => R.P.supH)?.P.supH;
    if (sup) lv.push(sup);
    const lows = b.placed.flatMap(R => R.live.map(l => l.lowZ)).filter(v => v > 0);
    if (lows.length) lv.push(Math.min(...lows));
    for (const bus of S.yards.find(y => y.id === b.yardId).buses) lv.push(bus.z);
    const g = b.placed.find(R => R.el.type === 'gantry');
    if (g) { lv.push(g.P.beamZ); if (g.P.peak > 0) lv.push(g.P.beamZ + g.P.peak); }
    else if (b.bay.eq.some(e => e.link)) lv.push(c.spanZ);
    const L = [...new Set(lv.map(v => Math.round(v * 100) / 100))].sort((a, b) => a - b);
    const xr = X(bb.x1) + 8;
    for (let i = 0; i < L.length - 1; i++) o.push(dim([xr, Y(L[i])], [xr, Y(L[i + 1])], 0, L[i + 1] - L[i], sw));
    for (const v of L) o.push(level(xr + 9, Y(v), v));
  }
  if (d.draw.labels !== false) {
    const seen = [];
    for (const R of b.placed) {
      const top = Math.max(...R.term.flatMap(t => Object.values(t).map(v => v[2])), 1);
      const x = X(R.el.x);
      let y = Y(top) - 9;
      while (seen.some(s => Math.abs(s[0] - x) < 7 && Math.abs(s[1] - y) < 4)) y -= 4.5;
      seen.push([x, y]);
      o.push('<line class="sd-lead" x1="' + f2(x) + '" y1="' + f2(y + 1) + '" x2="' + f2(x) + '" y2="' + f2(Y(top) - 1.5) + '"/>');
      o.push(text(x, y, R.el.desig || R.defn.desig, 'sd-t sd-t-el'));
    }
    for (const bus of S.yards.find(y => y.id === b.yardId).buses) {
      const p = b.F.toWorld([0, 0, 0]), q = bus.yx([(bus.u0 + bus.u1) / 2, bus.s, 0]), h = [Math.cos(b.F.yaw), Math.sin(b.F.yaw)];
      const x = (q[0] - p[0]) * h[0] + (q[1] - p[1]) * h[1];
      if (x < bb.x0 - 1 || x > bb.x1 + 1) continue;
      o.push(text(X(x), Y(bus.z) - 6, bus.bus.name, 'sd-t sd-t-bus'));
    }
  }
  return o.join('');
}
function level(x, y, v) {
  return '<path class="sd-lvl" d="M' + f2(x - 1.6) + ' ' + f2(y - 2.4) + 'h3.2l-1.6 2.4z"/>' + text(x + 2.4, y - 0.6, (v >= 0 ? '+' : '') + v.toFixed(3), 'sd-t sd-t-lvl', 'start');
}

function sideAnnot(S, d, V, X, Y, P, k, sw, bb) {
  const o = [];
  o.push(text(X(bb.x0 - 2) + 1, Y(0) + 6, 'FGL ±0.000', 'sd-t sd-t-sub', 'start'));
  if (d.draw.dims !== false) {
    const yi = V.yard, c = yi.c, cols = S.bays.filter(b => b.yardId === yi.id && !b.bay.inline).map(b => b.bay.col);
    if (cols.length) {
      const c0 = Math.min(...cols), c1 = Math.max(...cols);
      for (let i = c0; i <= c1; i++) o.push(dim([X(i * c.W), Y(0)], [X((i + 1) * c.W), Y(0)], -10, c.W, sw));
    }
  }
  return o.join('');
}

/* ---- Title block, legend, notes ----------------------------------------------------------- */
function titleBlock(S, d, V, fr, colW, scale, SW, SH, sw, view, print) {
  const o = [], m = d.meta, x0 = fr.x1 - colW, x1 = fr.x1, small = colW < 150;
  o.push('<line class="sd-frame" x1="' + x0 + '" y1="' + fr.y0 + '" x2="' + x0 + '" y2="' + fr.y1 + '"/>');
  // Title block rows from the bottom up
  const rowH = small ? 6.5 : 8, fs = small ? 2.2 : 2.6;
  const title = V.kind === 'sld' ? 'Single line diagram' : V.kind === 'plan' ? 'General arrangement, plan' : V.kind === 'sec' ? 'Section A–A, ' + V.bay.bay.name : 'Side elevation, ' + V.yard.yard.name;
  const dwgNo = (m.dwg || 'SD-001') + (V.kind === 'sld' ? '-00' : V.kind === 'plan' ? '-01' : V.kind === 'sec' ? '-1' + String(S.bays.indexOf(V.bay) + 1).padStart(2, '0') : '-2' + String(S.yards.indexOf(V.yard) + 1).padStart(2, '0'));
  const rows = [
    [['Owner', m.client || '–', 1]],
    [['Project', m.project || '–', 1]],
    [['Title', m.title || 'Substation', 1]],
    [['Drawing', title, 1]],
    [['Drawn', m.drawn || '–', 0.5], ['Checked', m.checked || '–', 0.5]],
    [['Approved', m.approved || '–', 0.5], ['Date', fmtDate(m.date), 0.5]],
    [['Scale', V.kind === 'sld' ? 'NTS' : '1:' + scale, 0.34], ['Sheet', d.draw.sheet, 0.33], ['Rev', m.rev || 'A', 0.33]],
    [['Drawing no.', dwgNo, 0.66], ['Status', m.status || 'Concept', 0.34]],
  ];
  let y = fr.y1 - rows.length * rowH;
  o.push('<rect class="sd-tb" x="' + x0 + '" y="' + f2(y) + '" width="' + colW + '" height="' + f2(fr.y1 - y) + '"/>');
  for (const row of rows) {
    let x = x0;
    for (const [lab, val, w] of row) {
      const cw = colW * w;
      o.push('<rect class="sd-tbc" x="' + f2(x) + '" y="' + f2(y) + '" width="' + f2(cw) + '" height="' + rowH + '"/>');
      o.push(text(x + 1.2, y + 2.4, lab, 'sd-tbl', 'start', 0, small ? 1.6 : 1.8));
      o.push(text(x + 1.2, y + rowH - 1.3, clip(val, Math.floor(cw / (fs * 0.55))), 'sd-tbv', 'start', 0, fs));
      x += cw;
    }
    y += rowH;
  }
  const yTB = fr.y1 - rows.length * rowH;
  o.push(text(x0 + 1.2, yTB - 2, 'Drawn with Adjie Brotools Substation Designer', 'sd-tbl', 'start', 0, small ? 1.5 : 1.8));
  // Notes and legend from the top of the column down
  let yy = fr.y0 + 7;
  const lh = small ? 3.2 : 4, nfs = small ? 2 : 2.4;
  const put = (s, cls = 'sd-note', indent = 0, size = nfs) => { for (const line of wrap(s, Math.floor((colW - 6 - indent) / (size * 0.5)))) { o.push(text(x0 + 3 + indent, yy, line, cls, 'start', 0, size)); yy += lh * size / nfs; } };
  put('NOTES', 'sd-head', 0, nfs + 0.4); yy += 1;
  const notes = V.kind === 'sld' ? [
    'Not to scale. One line stands for the three phases.',
    'Symbols to IEC 60617. Designations as on the plan (IEC 81346).',
    'Each bay shows its equipment in the order it stands in the bay. Protection, control and metering circuits are not shown.',
  ] : [
    'All dimensions in metres and levels in metres above finished ground level (FGL), unless noted.',
    'Concept layout for planning. Equipment outlines are typical; replace them with the chosen manufacturer\'s data before detailed design.',
  ];
  for (const yi of S.yards) {
    const sf = yi.sf, y = yi.yard;
    if (V.kind === 'sld') { notes.push(y.name + ': ' + (SCHEMES[y.scheme] || '').toLowerCase() + ', Um ' + y.Um + ' kV, LIWV ' + y.LI + ' kV' + (y.SI ? ', SIWV ' + y.SI + ' kV' : '') + '.'); continue; }
    notes.push(y.name + ' (' + SCHEMES[y.scheme] + '): Um ' + y.Um + ' kV, LIWV ' + y.LI + ' kV' + (y.SI ? ', SIWV ' + y.SI + ' kV' : '') + '. Minimum clearance N = ' + sf.N + ' mm phase to earth, ' + sf.Npp + ' mm phase to phase (' + sf.ref + '). Live parts at least H = ' + sf.H + ' mm above access ways; boundary clearance to the fence E = ' + sf.E + ' mm.');
  }
  notes.forEach((n, i) => { const ls = wrap(n, Math.floor((colW - 10) / (nfs * 0.5))); ls.forEach((l, j) => { o.push(text(x0 + 3, yy, j ? '' : (i + 1) + '.', 'sd-note', 'start', 0, nfs)); o.push(text(x0 + 7, yy, l, 'sd-note', 'start', 0, nfs)); yy += lh; }); yy += 0.8; });
  yy += 2;
  // The key to the symbols on a single line diagram
  if (V.kind === 'sld') {
    put('SYMBOLS', 'sd-head', 0, nfs + 0.4); yy += 0.5;
    const K = sldKey(V.legend, x0 + 3, yy - 2, colW - 6, yTB - 8 - yy, print, small ? 4.4 : 5.4, nfs);
    o.push(K.svg);
    return o.join('');
  }
  // Legend: what the drawing shows, by designation
  const rowsL = legendRows(S, V);
  if (rowsL.length) {
    put(V.kind === 'sec' ? 'EQUIPMENT IN THIS BAY' : 'EQUIPMENT', 'sd-head', 0, nfs + 0.4); yy += 1;
    const room = yTB - 8 - yy, per = lh;
    const max = Math.max(0, Math.floor(room / per));
    rowsL.slice(0, max).forEach(r => {
      o.push(text(x0 + 3, yy, r[0], 'sd-note sd-b', 'start', 0, nfs));
      o.push(text(x0 + (small ? 17 : 20), yy, clip(r[1], Math.floor((colW - 34) / (nfs * 0.5))), 'sd-note', 'start', 0, nfs));
      o.push(text(x1 - 3, yy, r[2], 'sd-note', 'end', 0, nfs));
      yy += per;
    });
    if (rowsL.length > max && max > 0) { o.push(text(x0 + 3, yy, '+ ' + (rowsL.length - max) + ' more, see the schedule', 'sd-note', 'start', 0, nfs)); }
  }
  return o.join('');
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
  '.sd-road{fill:#ececec;stroke:#444}', '.sd-trench{fill:#f4f4f4;stroke:#444;stroke-dasharray:2 1}', '.sd-stone{fill:#f7f7f7;stroke:#999}',
  '.sd-wall{fill:url(#sdWall)}', '.sd-fence{stroke:#111;fill:none;stroke-dasharray:3 1.2}', '.sd-fencex{stroke:#111;stroke-width:0.25;fill:none}',
  '.sd-boundary{fill:none;stroke:#111;stroke-width:0.5;stroke-dasharray:8 1.5 1.5 1.5}',
  '.sd-cl{stroke:#444;stroke-width:0.13;stroke-dasharray:6 1.2 1 1.2;fill:none}', '.sd-secl{stroke:#111;stroke-width:0.35;stroke-dasharray:8 1.5 1.5 1.5}',
  '.sd-dim,.sd-dimx{stroke:#111;stroke-width:0.13;fill:none}', '.sd-arrow{fill:#111;stroke:none}', '.sd-lead{stroke:#111;stroke-width:0.13}',
  '.sd-safe{stroke:#b45309;stroke-width:0.25;stroke-dasharray:4 1 1 1;fill:none}', '.sd-t-safe{fill:#b45309}',
  '.sd-earth{fill:url(#sdEarth);stroke:none}', '.sd-hatch{stroke:#666;stroke-width:0.13}', '.sd-ground{stroke:#111;stroke-width:0.5}',
  '.sd-frame{fill:none;stroke:#111;stroke-width:0.7}', '.sd-zone{stroke:#111;stroke-width:0.35}', '.sd-zt{font-size:3px;fill:#111}',
  '.sd-tb,.sd-tbc{fill:none;stroke:#111;stroke-width:0.35}', '.sd-tbl{fill:#444}', '.sd-tbv{fill:#111;font-weight:600}',
  '.sd-future{fill:none;stroke:#666;stroke-width:0.25;stroke-dasharray:3 1.5}', '.sd-lvl{fill:#111;stroke:none}',
  '.sd-t{font-size:2.5px}', '.sd-t-yard{font-size:4px;font-weight:700}', '.sd-t-bay{font-size:2.8px;font-weight:700}', '.sd-t-bus{font-size:2.5px;font-weight:700}',
  '.sd-t-el{font-size:2px}', '.sd-t-item{font-size:2.8px;font-weight:700}', '.sd-t-sub{font-size:2.2px}', '.sd-dt{font-size:2.2px}', '.sd-t-lvl{font-size:2.2px}',
  '.sd-sec{font-size:5px;font-weight:700}', '.sd-note{font-size:2.4px}', '.sd-head{font-weight:700}', '.sd-b{font-weight:700}', '.sd-dot{fill:#173f8a;stroke:#173f8a}',
  '.sd-pick{fill:none;stroke:none}',
  '.sd-sb{font-weight:700}', '.sd-sbus{font-weight:700;fill:#173f8a}', '.sd-soft{fill:#444}',
].join('');
