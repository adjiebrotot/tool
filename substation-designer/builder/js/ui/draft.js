/* Drawing on the sheets (marks.js): the tools of the Draw panel, a section line across the plan and
   setting out a survey background.

   A tool is on from its button until Esc, a right-click or Done. A click sets a point; with two
   points a press, a drag and a release sets both. A point snaps to corners, ends, centres and the
   middle of sides of what the sheet draws (Alt: anywhere), and Ortho holds a line level or upright
   (Shift: to 15° steps). What a click would make is drawn under the pointer as it will stand.

   The selected mark shows a handle at each of its points, and one where a figure or its words stand.
   Dragging a dimension, a level or a note moves its figure or words, and leaves the points on what
   they are taken to; dragging anything else moves it whole. */

import * as MK from '../marks.js';
import { cutLine } from '../sheetset.js';
import { findAny, nextId, gridOf } from '../model.js';
import { fitTwo, scaleBy } from '../underlay.js';
import { h } from './fields.js';

const R2 = v => Math.round(v * 100) / 100, R3 = v => Math.round(v * 1000) / 1000;
const FOLLOW = ['dim', 'ang', 'lvl', 'xy', 'lead'];   // their points stay on the plant they are taken to
const HOW = {
  dim: ['Click the first point to measure from.', 'Click the second point.', 'Click where the dimension line stands.'],
  ang: ['Click a point on the first side.', 'Click the corner.', 'Click a point on the other side.', 'Click how far out the arc stands.'],
  lvl: ['Click the point to give the level of.', 'Click where the level mark stands.'],
  xy: ['Click the point to give the coordinates of.', 'Click where the figures stand.'],
  lead: ['Click what the note is about.', 'Click where the words stand.'],
  text: ['Click where the words start.'],
  line: ['Click the first point.', 'Click the next point. Enter or right-click ends the line; the first point again closes it.'],
  rect: ['Click one corner, or drag to the other.', 'Click the opposite corner.'],
  circ: ['Click the centre, or drag to the edge.', 'Click the edge.'],
  arc: ['Click where the arc starts.', 'Click a point on it.', 'Click where it ends.'],
  cloud: ['Click one corner, or drag to the other.', 'Click the opposite corner.'],
  sym: ['Click where the symbol goes.'],
  cut: ['Click one end of the section line.', 'Click the other end.', 'Click the side to look towards.'],
  scale: ['Click one end of a distance you know on the background.', 'Click its other end.'],
  fit: ['Click a point on the background whose coordinates you know.', 'Click a second one, far from the first.'],
};

export function createDraft(app, st) {
  const { host } = st;
  let tool = null, box = null;
  // The last pen used, for the next thing drawn (kept while the page is open)
  const pen = { w: 0, t: 'solid', c: 'ink' };
  const kit = () => st.map && st.map.marks;
  const pxP = px => px / st.zoom;             // screen pixels to paper mm
  const view = () => st.viewId();
  const S = () => app.S, grid = () => (view() === 'plan' ? gridOf(app.d) : [0, 0]);

  /* ---- Tools ---- */
  const nameOf = k => k === 'cut' ? 'Section line' : k === 'scale' ? 'Set the scale' : k === 'fit' ? 'Set by two points' : MK.MARKS[k].name;
  const can = (k, v = view()) => k === 'cut' || k === 'scale' || k === 'fit' ? v === 'plan' : !!MK.MARKS[k] && MK.MARKS[k].on(v);
  const need = k => k === 'cut' ? 2 : k === 'scale' || k === 'fit' ? 2 : MK.MARKS[k].n;
  const hasOff = k => k === 'cut' || !!(MK.MARKS[k] && MK.MARKS[k].off);
  function start(k, opts = {}) {
    if (!can(k)) return false;
    closeBox();
    st.stopRoute();
    tool = { k, opts, pts: [], hover: null };
    host.classList.add('is-draft');
    if (app.sel && !['scale', 'fit'].includes(k)) app.select(null);
    say(); st.handles(); redraw(); changed();
    host.focus({ preventScroll: true });
    return true;
  }
  function stop() {
    if (!tool) return;
    tool = null;
    host.classList.remove('is-draft');
    if (bar) bar.hidden = true;
    st.ghost(''); st.handles(); changed();
  }
  const changed = () => { if (app.palette) app.palette.sync(); };
  let bar = null;
  function say() {
    if (!bar) {
      bar = h('div', { class: 'sdb-route-bar', role: 'status' }, h('span', { class: 'sdb-route-txt' }), h('button', { type: 'button', class: 'btn-secondary btn-sm', text: 'Done', onclick: () => { finish(); stop(); } }));
      host.parentNode.appendChild(bar);
    }
    const L = HOW[tool.k];
    bar.firstChild.textContent = nameOf(tool.k) + ': ' + L[Math.min(L.length - 1, tool.pts.length)];
    bar.hidden = false;
  }

  /* ---- Where a click falls ---- */
  function spot(e) {
    const m = st.toModel(e.clientX, e.clientY), K = kit(), last = tool && tool.pts.length ? tool.pts[tool.pts.length - 1].m : null;
    if (tool && tool.pts.length >= need(tool.k) && hasOff(tool.k)) return { m, free: true };
    if (!e.altKey && K) {
      const tol = 10 / st.zoom / st.map.k, ex = view() === 'plan' && S().site ? [{ pts: S().site.boundary, o: 'site', t: 'poly' }, { pts: S().site.fence, o: 'site', t: 'poly' }] : [];
      // (a line drawn closes on its own first point)
      if (tool && tool.k === 'line' && tool.pts.length > 2) { const a = tool.pts[0].m; if (Math.hypot(a[0] - m[0], a[1] - m[1]) < tol * 1.2) return { m: a, shut: true, kind: 'corner' }; }
      const s = MK.snapAt(K.shapes, m, tol, ex);
      if (s) return { m: s.p, o: s.o && (s.o === 'site' || findAny(app.d, s.o)) ? s.o : null, kind: s.kind };
    }
    if (last && !e.altKey) {
      const dx = m[0] - last[0], dy = m[1] - last[1];
      if (e.shiftKey) { const a = Math.round(Math.atan2(dy, dx) / (Math.PI / 12)) * Math.PI / 12, L = dx * Math.cos(a) + dy * Math.sin(a); return { m: [last[0] + L * Math.cos(a), last[1] + L * Math.sin(a)] }; }
      if (app.snap.ortho && !['rect', 'cloud', 'dim'].includes(tool.k)) return { m: Math.abs(dx) > Math.abs(dy) ? [m[0], last[1]] : [last[0], m[1]] };
    }
    return { m };
  }
  const point = q => MK.pointAt(S(), app.d, kit().shapes, view(), q.m, FOLLOW.includes(tool.k) ? q.o : null);

  /* The mark the tool would make with the pointer where it is: its points so far, the pointer's for
     the rest, and the offset once they are all set */
  function draftMark(hover) {
    const k = tool.k, n = need(k), P = tool.pts.slice();
    if (P.length < n && hover) P.push(hover);
    if (!P.length || (k !== 'sym' && k !== 'lvl' && k !== 'xy' && k !== 'lead' && k !== 'text' && P.length < 2)) return null;
    const m = Object.assign({ id: 'draft', v: view(), k, p: P.map(point) }, style(k), tool.opts);
    if (k === 'arc' && P.length < 3 || k === 'ang' && P.length < 3) { m.k = 'line'; return m; }
    if (hasOff(k)) offset(m, tool.pts.length >= n && hover ? st.map.toPaper(hover.m[0], hover.m[1]) : null);
    if (MK.MARKS[k].words && !m.s) m.s = k === 'text' ? 'Text' : 'Note';
    return m;
  }
  function style(k) {
    const o = {};
    if (['dim', 'ang', 'lvl', 'xy'].includes(k)) { if (pen.c !== 'ink') o.c = pen.c; return o; }
    if (pen.w) o.w = pen.w; if (pen.t !== 'solid') o.t = pen.t; if (pen.c !== 'ink') o.c = pen.c;
    return o;
  }
  // Where a mark's figure or words stand, from a place on paper
  function offset(m, q) {
    const P = m.p.map(p => { const a = MK.placeOf(S(), app.d, kit().shapes, m.v, p); return st.map.toPaper(a[0], a[1]); });
    if (m.k === 'dim') {
      if (!q) { m.off = 10; return; }
      const u0 = m.m === 'h' ? st.map.dPaper(1, 0) : m.m === 'v' ? st.map.dPaper(0, 1) : [P[1][0] - P[0][0], P[1][1] - P[0][1]], L = Math.hypot(u0[0], u0[1]) || 1;
      let u = [u0[0] / L, u0[1] / L];
      let a = P[0];
      if ((P[1][0] - P[0][0]) * u[0] + (P[1][1] - P[0][1]) * u[1] < 0) a = P[1];
      m.off = R3((q[0] - a[0]) * u[1] - (q[1] - a[1]) * u[0]);
    } else if (m.k === 'ang') m.off = q ? R3(Math.max(5, Math.hypot(q[0] - P[1][0], q[1] - P[1][1]))) : 15;
    else m.off = q ? [R3(q[0] - P[0][0]), m.k === 'lvl' ? 0 : R3(q[1] - P[0][1])] : m.k === 'lvl' ? [12, 0] : [10, -8];
    if (m.k === 'lvl' && Math.abs(m.off[0]) < 3) m.off[0] = 3;
  }

  /* ---- The pointer ---- */
  function redraw() { if (tool) draw(tool.hover); }
  function draw(hv) {
    if (!tool || !kit()) return;
    let g = '';
    const e = tool.ev, tip = [];
    if (tool.k === 'cut') g += cutGhost(hv);
    else if (tool.k === 'scale' || tool.k === 'fit') {
      const P = tool.pts.concat(hv && tool.pts.length < 2 ? [hv] : []).map(q => st.map.toPaper(q.m[0], q.m[1]));
      if (P.length > 1 && tool.k === 'scale') g += line(P[0], P[1]);
      for (const p of P) g += dot(p, 'is-start');
    } else {
      const m = draftMark(hv);
      if (m) g += '<g class="sd-draft">' + MK.markSvg(S(), app.d, kit().shapes, st.map, m, kit().K) + '</g>';
      if (m && m.k === 'line' && tool.pts.length) { const a = tool.pts[tool.pts.length - 1].m; if (hv && MK.isModelView(view())) tip.push(Math.hypot(hv.m[0] - a[0], hv.m[1] - a[1]).toFixed(2) + ' m'); }
      if (m && m.k === 'rect' && MK.isModelView(view()) && hv && tool.pts.length) tip.push(Math.abs(hv.m[0] - tool.pts[0].m[0]).toFixed(2) + ' × ' + Math.abs(hv.m[1] - tool.pts[0].m[1]).toFixed(2) + ' m');
      if (m && m.k === 'circ' && MK.isModelView(view()) && hv && tool.pts.length) tip.push('radius ' + Math.hypot(hv.m[0] - tool.pts[0].m[0], hv.m[1] - tool.pts[0].m[1]).toFixed(2) + ' m');
    }
    if (hv && !hv.free) { const p = st.map.toPaper(hv.m[0], hv.m[1]); g += dot(p, hv.kind ? 'is-join' : ''); if (hv.kind) tip.push(hv.shut ? 'closes the shape' : hv.kind + (hv.o && hv.o !== 'site' ? ' of ' + app.nameOf(hv.o) : hv.o ? ' of the site' : '')); }
    if (tip.length && e) g += st.tipAt(e, tip.join(', '));
    st.ghost(g);
  }
  const line = (a, b, cls = 'sd-track') => '<line class="' + cls + '" x1="' + a[0].toFixed(2) + '" y1="' + a[1].toFixed(2) + '" x2="' + b[0].toFixed(2) + '" y2="' + b[1].toFixed(2) + '" style="stroke-width:' + pxP(1.4).toFixed(3) + 'px"/>';
  const dot = (p, cls) => '<circle class="sd-rt-snap' + (cls ? ' ' + cls : '') + '" cx="' + p[0].toFixed(2) + '" cy="' + p[1].toFixed(2) + '" r="' + pxP(4.5).toFixed(3) + '" style="stroke-width:' + pxP(1.5).toFixed(3) + 'px"/>';
  // The section line being drawn: the line, and an arrow each end the way it would look
  function cutGhost(hv) {
    const P = tool.pts.map(q => q.m); if (P.length < 2 && hv) P.push(hv.m);
    if (P.length < 2) return '';
    const [a, b] = P, L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (L < 0.2) return '';
    const s = tool.pts.length === 2 && hv ? sideOf(a, b, hv.m) : 1, n = [-(b[1] - a[1]) / L * s, (b[0] - a[0]) / L * s], q = 5 / st.map.k;
    let g = line(st.map.toPaper(...a), st.map.toPaper(...b));
    for (const p of [a, b]) g += line(st.map.toPaper(...p), st.map.toPaper(p[0] + n[0] * q, p[1] + n[1] * q));
    return g;
  }
  const sideOf = (a, b, m) => (b[0] - a[0]) * (m[1] - a[1]) - (b[1] - a[1]) * (m[0] - a[0]) >= 0 ? 1 : -1;

  function down(e) {
    closeBox();
    const q = spot(e);
    if (!tool.pts.length && need(tool.k) === 2) { tool.pts.push(q); tool.pressed = true; say(); }
    tool.hover = q; tool.ev = e;
    draw(q);
  }
  function move(e) { if (!tool) return; tool.hover = spot(e); tool.ev = e; draw(tool.hover); }
  function up(G, e) {
    if (!tool) return;
    const q = spot(e), k = tool.k, n = need(k);
    tool.ev = e;
    if (tool.pressed) {
      tool.pressed = false;
      // (a press on the first point and a release on it: the second point is a click of its own)
      if (!G.moved) { draw(q); return; }
      if (dist(q.m, tool.pts[0].m) > 1e-6) tool.pts.push(q);
    } else if (tool.pts.length < n) {
      if (q.shut) { make({ close: true }); return; }
      const last = tool.pts[tool.pts.length - 1];
      if (last && dist(last.m, q.m) < 1e-6) { if (k === 'line') finish(); return; }
      tool.pts.push(q);
    } else { settle(q, e); return; }
    if (tool.pts.length >= n && !hasOff(k)) settle(q, e); else { say(); draw(q); }
  }
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  // A line's end: what is drawn so far is kept. For the other tools, what is half drawn is dropped.
  function finish() {
    if (!tool) return;
    if (tool.k === 'line' && tool.pts.length > 1) make();
    else if (hasOff(tool.k) && tool.pts.length >= need(tool.k) && tool.hover) settle(tool.hover);
    else if (tool.pts.length) { tool.pts = []; say(); draw(tool.hover); }
    else stop();
  }
  function esc() {
    if (box) { closeBox(); return true; }
    if (!tool) return false;
    if (tool.pts.length) { tool.pts = []; tool.pressed = false; say(); draw(tool.hover); } else stop();
    return true;
  }
  function back() { if (!tool || !tool.pts.length) return false; tool.pts.pop(); say(); draw(tool.hover); return true; }

  // Everything set: words are asked for where they stand, and the thing is made
  function settle(q, e) {
    const k = tool.k;
    if (k === 'cut') { addCut(q); return; }
    if (k === 'scale' || k === 'fit') { setOut(e); return; }
    const m = draftMark(q);
    if (!m) return;
    if (k === 'text' || k === 'lead') {
      const t = tool; tool = Object.assign({}, t, { wait: true });
      ask(e, { title: k === 'text' ? 'Text' : 'Leader note', area: true, ok: 'Place it', value: '' }, s => { tool = t; if (s) { make({ s }, m); stop(); } else { t.pts = []; say(); draw(t.hover); } });
      return;
    }
    make({}, m);
  }
  function make(more = {}, m = null) {
    m = m || draftMark(null);
    if (!m) return;
    const o = MK.cleanMark(Object.assign({}, m, more, { id: 'x' }));
    tool.pts = []; tool.pressed = false;
    if (!o) { say(); draw(tool.hover); return; }
    const id = app.commit('Draw ' + words(o), d => { o.id = nextId(d, 'm'); (d.marks = d.marks || []).push(o); return o.id; }, { style: true });
    if (id) app.select(id, { quiet: true });
    if (tool) { say(); draw(tool.hover); }
  }
  const words = m => 'a ' + (m.k === 'sym' ? MK.SYMBOLS[m.sym].name : MK.MARKS[m.k].name).toLowerCase();
  function addCut(q) {
    const [a, b] = tool.pts.map(p => p.m), g = grid(), side = sideOf(a, b, q.m);
    if (dist(a, b) < 1) { app.toast('A section line is a metre long at least.', 'warn'); tool.pts = []; say(); return; }
    stop();
    const id = app.commit('Draw a section line', d => { const id = nextId(d, 'c'); (d.cuts = d.cuts || []).push({ id, a: [R2(a[0] + g[0]), R2(a[1] + g[1])], b: [R2(b[0] + g[0]), R2(b[1] + g[1])], side, depth: 0 }); return id; }, { style: true });
    if (id) { app.select(id); app.toast('Drawn. Its section is in the list of sections, and in the set.', 'ok', true); }
  }

  /* ---- A background set out ---- */
  function setOut(e) {
    const id = tool.opts.under, g = grid(), [p, q] = tool.pts.map(t => [t.m[0] + g[0], t.m[1] + g[1]]), k = tool.k;
    stop();
    const change = (what, fn) => { let ok = true; app.commit(what, d => { const u = (d.under || []).find(v => v.id === id); ok = !!u && fn(u); }, { style: true }); if (!ok) app.toast('That could not be used: the two points are too close together.', 'warn'); app.select(id); };
    if (k === 'scale') ask(e, { title: 'The distance between the two points', fields: [['Distance', 'm', R2(dist(p, q))]], ok: 'Set the scale' }, v => { if (v && v[0] > 0) change('Set the scale of the background', u => scaleBy(u, p, q, v[0])); });
    else ask(e, { title: 'Where the two points belong', fields: [['First, E', 'm', R2(p[0])], ['First, N', 'm', R2(p[1])], ['Second, E', 'm', R2(q[0])], ['Second, N', 'm', R2(q[1])]], ok: 'Set it out' }, v => { if (v) change('Set out the background', u => fitTwo(u, p, q, [v[0], v[1]], [v[2], v[3]])); });
  }

  /* ---- A small box by the pointer, for words or figures ---- */
  function closeBox() { if (box) { const b = box; box = null; b.el.remove(); b.done(null); } }
  function ask(e, o, done) {
    closeBox();
    const pr = host.parentNode.getBoundingClientRect(), inputs = [];
    const get = () => o.area ? inputs[0].value.replace(/\s+$/, '') : inputs.map(i => i.value.trim() === '' ? NaN : +i.value);
    const ok = () => { const v = get(); if (o.area ? !v : v.some(n => !isFinite(n))) { inputs[0].focus(); return; } const b = box; box = null; b.el.remove(); done(v); host.focus({ preventScroll: true }); };
    const el = h('div', { class: 'sdb-card sdb-ask', role: 'dialog', 'aria-label': o.title }, h('div', { class: 'sdb-ask-title', text: o.title }));
    if (o.area) { const t = h('textarea', { class: 'txt-input', rows: '3', maxlength: '2000', 'aria-label': o.title, placeholder: 'Shift+Enter for a new line' }); t.value = o.value || ''; inputs.push(t); el.appendChild(t); }
    else el.appendChild(h('div', { class: 'sdb-ask-grid' }, ...o.fields.map(([lab, unit, val]) => { const i = h('input', { class: 'affix-input has-suffix', type: 'number', step: 'any', value: String(val), 'aria-label': lab }); inputs.push(i); return h('label', { class: 'sdb-ask-f' }, h('span', { class: 'field-label', text: lab }), h('span', { class: 'affix-wrap' }, i, h('span', { class: 'suffix', text: unit }))); })));
    el.appendChild(h('div', { class: 'sdb-ask-foot' }, h('button', { type: 'button', class: 'btn-secondary btn-sm', text: 'Cancel', onclick: closeBox }), h('button', { type: 'button', class: 'btn-primary btn-sm', text: o.ok, onclick: ok })));
    el.addEventListener('keydown', ev => { ev.stopPropagation(); if (ev.key === 'Escape') closeBox(); else if (ev.key === 'Enter' && !ev.shiftKey) { ev.preventDefault(); ok(); } });
    host.parentNode.appendChild(el);
    const w = el.offsetWidth, hh = el.offsetHeight;
    el.style.left = Math.max(8, Math.min(pr.width - w - 8, e.clientX - pr.left + 12)) + 'px';
    el.style.top = Math.max(8, Math.min(pr.height - hh - 8, e.clientY - pr.top + 12)) + 'px';
    box = { el, done };
    inputs[0].focus(); inputs[0].select();
  }
  // The words of a mark typed again where it stands (a double-click on it)
  function editWords(id, e) {
    const f = findAny(app.d, id);
    if (!f || f.kind !== 'mark' || !(MK.MARKS[f.mark.k].words || f.mark.k === 'cloud' || (f.mark.k === 'sym' && MK.SYMBOLS[f.mark.sym].words))) return false;
    ask(e, { title: MK.MARKS[f.mark.k].name, area: true, ok: 'Keep', value: f.mark.s || '' }, s => { if (s) app.commit('Change the words', d => { const g = findAny(d, id); if (g) g.mark.s = s; }, { style: true }); });
    return true;
  }

  /* ---- Handles of the selected mark, section line ---- */
  function selected() {
    const f = app.sel && findAny(app.d, app.sel);
    if (!f || !st.map || !kit()) return null;
    if (f.kind === 'mark' && f.mark.v === view()) return f;
    return f.kind === 'cut' && view() === 'plan' ? f : null;
  }
  function handlesSvg() {
    const f = !tool && selected();
    if (!f) return '';
    const r = pxP(5), out = [], put = (p, k, tip, round) => out.push(round ? '<circle class="sd-grip sd-mh" data-mh="' + k + '" cx="' + p[0].toFixed(2) + '" cy="' + p[1].toFixed(2) + '" r="' + r.toFixed(3) + '" style="stroke-width:' + pxP(1.4).toFixed(3) + 'px"><title>' + tip + '</title></circle>' : '<rect class="sd-grip sd-mh" data-mh="' + k + '" x="' + (p[0] - r).toFixed(2) + '" y="' + (p[1] - r).toFixed(2) + '" width="' + (2 * r).toFixed(3) + '" height="' + (2 * r).toFixed(3) + '" style="stroke-width:' + pxP(1.4).toFixed(3) + 'px"><title>' + tip + '</title></rect>');
    if (f.kind === 'cut') {
      const g = gridOf(app.d), P = q => st.map.toPaper(q[0] - g[0], q[1] - g[1]);
      put(P(f.cut.a), 'a', 'Drag this end of the section line'); put(P(f.cut.b), 'b', 'Drag this end of the section line');
      return out.join('');
    }
    const m = f.mark, P = m.p.map(q => { const a = MK.placeOf(S(), app.d, kit().shapes, m.v, q); return st.map.toPaper(a[0], a[1]); });
    P.forEach((p, i) => put(p, i, 'Drag this point'));
    const o = offPoint(m, P);
    if (o) put(o, 'o', m.k === 'dim' || m.k === 'ang' ? 'Drag the dimension line' : 'Drag the words', true);
    return out.join('');
  }
  function offPoint(m, P) {
    if (m.k === 'dim') {
      const u0 = m.m === 'h' ? st.map.dPaper(1, 0) : m.m === 'v' ? st.map.dPaper(0, 1) : [P[1][0] - P[0][0], P[1][1] - P[0][1]], L = Math.hypot(u0[0], u0[1]) || 1, u = [u0[0] / L, u0[1] / L];
      let a = P[0], t = (P[1][0] - a[0]) * u[0] + (P[1][1] - a[1]) * u[1];
      if (t < 0) { a = P[1]; t = -t; }
      return [a[0] + u[1] * m.off + u[0] * t / 2, a[1] - u[0] * m.off + u[1] * t / 2];
    }
    if (m.k === 'ang') { const v = [(P[0][0] + P[2][0]) / 2 - P[1][0], (P[0][1] + P[2][1]) / 2 - P[1][1]], L = Math.hypot(v[0], v[1]) || 1; return [P[1][0] + v[0] / L * m.off, P[1][1] + v[1] / L * m.off]; }
    return Array.isArray(m.off) ? [P[0][0] + m.off[0], P[0][1] + m.off[1]] : null;
  }
  // The selected mark with one handle where the pointer is, for the preview and the change itself
  function handled(k, e) {
    const f = selected();
    if (!f) return null;
    if (f.kind === 'cut') {
      const g = gridOf(app.d), m = snapFree(e), c = Object.assign({}, f.cut);
      c[k] = [R2(m.m[0] + g[0]), R2(m.m[1] + g[1])];
      return { f, cut: c, at: m };
    }
    const m = JSON.parse(JSON.stringify(f.mark));
    if (k === 'o') { offset(m, st.toPaper(e.clientX, e.clientY)); return { f, mark: m }; }
    const q = snapFree(e);
    m.p[+k] = MK.pointAt(S(), app.d, kit().shapes, m.v, q.m, FOLLOW.includes(m.k) ? q.o : null);
    return { f, mark: m, at: q };
  }
  function snapFree(e) {
    const m = st.toModel(e.clientX, e.clientY);
    if (e.altKey) return { m };
    const s = MK.snapAt(kit().shapes.filter(v => v.o !== app.sel), m, 10 / st.zoom / st.map.k);
    return s ? { m: s.p, o: s.o && findAny(app.d, s.o) ? s.o : null, kind: s.kind } : { m };
  }
  function handleMove(k, e) {
    const r = handled(k, e);
    if (!r) return null;
    let g = '';
    if (r.mark) g += '<g class="sd-draft">' + MK.markSvg(S(), app.d, kit().shapes, st.map, r.mark, kit().K) + '</g>';
    else { const K = cutLine(app.d, r.cut); g += line(st.map.toPaper(...K.o), st.map.toPaper(...K.e)); }
    if (r.at) { g += dot(st.map.toPaper(...r.at.m), r.at.kind ? 'is-join' : ''); if (r.at.kind) g += st.tipAt(e, r.at.kind + (r.at.o ? ' of ' + app.nameOf(r.at.o) : '')); }
    st.ghost(g);
    return r;
  }
  function handleUp(r) {
    const id = app.sel;
    app.commit('Change ' + app.nameOf(id), d => { const f = findAny(d, id); if (!f) return; if (r.mark) { f.mark.p = r.mark.p; f.mark.off = r.mark.off; if (r.mark.off == null) delete f.mark.off; } else Object.assign(f.cut, r.cut); }, { style: true });
  }

  /* ---- Dragging a mark, a section line or an unlocked background ---- */
  // d: how far on paper. Gives what the drag makes of it, and how its drawing moves meanwhile.
  function dragged(id, dp) {
    const f = findAny(app.d, id);
    if (!f) return null;
    if (f.kind === 'mark' && ['dim', 'ang', 'lvl', 'xy', 'lead'].includes(f.mark.k)) {
      const m = JSON.parse(JSON.stringify(f.mark)), P = m.p.map(q => { const a = MK.placeOf(S(), app.d, kit().shapes, m.v, q); return st.map.toPaper(a[0], a[1]); }), o = offPoint(m, P);
      offset(m, [o[0] + dp[0], o[1] + dp[1]]);
      return { mark: m, svg: '<g class="sd-draft">' + MK.markSvg(S(), app.d, kit().shapes, st.map, m, kit().K) + '</g>' };
    }
    return { move: st.map.dModel(dp[0], dp[1]) };
  }
  function dragCommit(id, r) {
    if (r.mark) app.commit('Move ' + app.nameOf(id), d => { const f = findAny(d, id); if (f) f.mark.off = r.mark.off; }, { style: true });
    else shift(id, r.move);
  }
  function shift(id, [dx, dy], opts = {}) {
    app.commit('Move ' + app.nameOf(id), d => {
      const f = findAny(d, id);
      if (!f) return;
      if (f.kind === 'mark') for (let i = 0; i < f.mark.p.length; i++) { const q = f.mark.p[i], a = MK.placeOf(S(), d, kit().shapes, f.mark.v, q), g = grid(); f.mark.p[i] = [R3(a[0] + g[0] + dx), R3(a[1] + g[1] + dy)]; }
      else if (f.kind === 'cut') for (const k of ['a', 'b']) f.cut[k] = [R2(f.cut[k][0] + dx), R2(f.cut[k][1] + dy)];
      else if (f.kind === 'under') { f.under.x = R3(f.under.x + dx); f.under.y = R3(f.under.y + dy); }
    }, Object.assign({ style: true }, opts));
  }

  return {
    start, stop, esc, back, finish, down, move, up, redraw, can, pen, ask, editWords, handlesSvg, handleMove, handleUp, dragged, dragCommit, shift,
    get on() { return !!tool; }, get tool() { return tool ? { k: tool.k, opts: tool.opts } : null; },
  };
}
