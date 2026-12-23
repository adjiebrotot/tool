/* Running conductors on the plan (conductors.js): the tool of the Conductors group, and the handles
   of the conductor selected.

   The tool shows every connection point the kind of conductor can end on. A click on one, then on
   another, joins the two and the engine finds the way; a click on the ground between them puts a
   bend there, and the route is then the designer's. Alt keeps off the points. Enter, a right-click
   or Done ends a conductor where it is, loose.

   A selected conductor has a square at each end, to drag onto another point, a dot at each bend, to
   move or double-click away, and a smaller one in the middle of each run, to pull a new bend out of.
   A drag on the conductor itself does the same at the place it was taken hold of. Bending a route
   the engine made hands it over as it stands, with all its bends and their heights.

   On the single line diagram the tool joins the same connection points, where the diagram has them
   (sldedit.js joinPorts), with no bends: the diagram runs its own line round what it shows. */

import { points, pointAt, pointOf, refOf, addWire, layWire, wiresOf, kindFor } from '../conductors.js';
import { CONN_KINDS, overhead, isLive } from '../parts/connection.js';
import { joinPorts, joinNear } from '../sldedit.js';
import { clone } from '../model.js';
import { isOpen } from '../findings.js';
import { ghostSvg } from '../sheet.js';
import { h } from './fields.js';

const r2 = v => Math.round(v * 100) / 100, r3 = v => Math.round(v * 1000) / 1000;
const hyp = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const HOLD = 0.02;

export function createWiring(app, st) {
  const { host } = st;
  let tool = null, bar = null, H = null, pv = { key: '', svg: '', R: null };
  const on = () => st.map && st.map.kind === 'plan' && app.view === 'plan', sld = () => !!st.map && st.map.kind === 'sld' && app.view === 'sld';
  const px = v => v / st.zoom, m = v => v / st.zoom / st.map.k;   // screen pixels on paper, and on the ground
  const at = p => st.map.toPaper(p[0], p[1]);

  /* ---- The tool ---- */
  function start(kind = 'cond', from = null) {
    st.stopTools();
    tool = { kind, a: null, pts: [], hv: null, view: app.view };
    host.classList.add('is-route'); host.parentNode.classList.add('has-route');
    if (app.sel) app.select(null);
    // (from: a place on the plan, or a connection point by its name)
    const p0 = from && from.o ? onSld(pointOf(app.S, from)) : null, s0 = p0 ? { pt: p0, p: p0.p } : from && !from.o ? spot(from, false) : null;
    if (sld() && s0 && !s0.pt) { s0.p = null; }
    if (s0 && s0.p) { tool.a = s0.pt || s0.p; tool.hv = s0; }
    say(); st.handles(); draw();
    host.focus({ preventScroll: true });
    if (app.palette) app.palette.sync();
  }
  function stop() {
    if (!tool) return;
    tool = null;
    st.sldPreview(null);
    host.classList.remove('is-route'); host.parentNode.classList.remove('has-route');
    if (bar) bar.hidden = true;
    st.ghost(''); st.handles();
    if (app.palette) app.palette.sync();
  }
  // Ends the conductor being drawn where it is, or, with none begun, puts the tool away
  function finish() {
    if (!tool) return false;
    if (tool.a && tool.pts.length) { const b = tool.pts.pop(); make(b); }
    else if (tool.a) { tool.a = null; say(); draw(); }
    else stop();
    return true;
  }
  function say() {
    if (!bar) {
      bar = h('div', { class: 'sdb-route-bar', role: 'status' },
        h('select', { class: 'sdb-route-kind', 'aria-label': 'Conductor', onchange: e => { tool.kind = e.target.value; pv.key = ''; say(); draw(); host.focus({ preventScroll: true }); if (app.palette) app.palette.sync(); } }, ...CONN_KINDS.map(([k, n]) => h('option', { value: k, text: n }))),
        h('span', { class: 'sdb-route-txt' }), h('button', { type: 'button', class: 'btn-secondary btn-sm', text: 'Done', onclick: () => { if (tool && tool.a && tool.pts.length) finish(); stop(); } }));
      host.parentNode.appendChild(bar);
    }
    // (the diagram shows what carries the circuit, and no other)
    const flat = tool.view === 'sld', sel = bar.querySelector('select');
    for (const o of sel.options) o.hidden = o.disabled = flat && !isLive(o.value);
    sel.value = tool.kind;
    bar.querySelector('.sdb-route-txt').textContent = !tool.a ? 'Click the connection point to start from' + (flat ? ', or a busbar.' : '.') : flat ? 'Click the point or the busbar to end on.' : 'Click the point to end on. A click on the ground makes a bend.';
    bar.hidden = false;
  }
  /* Where the pointer is: a connection point near it, else a place on the ground, in line with the
     points before and after it where it nearly is */
  function spot(q, free, near = [], kind = tool ? tool.kind : 'cond') {
    if (sld()) { const pt = joinNear(st.map.sld, app.S, q, Math.max(m(16), 2.5), kind); return { pt, p: pt ? pt.at : q }; }
    const pt = free || !kind ? null : pointAt(app.S, q, m(16), kind);
    if (pt) return { pt, p: pt.p };
    const y = app.d.yards[0], a = y ? (y.rot || 0) * Math.PI / 180 : 0, X = [Math.cos(a), Math.sin(a)], tol = m(8), g = free ? 0.01 : app.snapItem();
    let p = [Math.round(q[0] / g) * g, Math.round(q[1] / g) * g];
    const lines = [];
    if (!free) {
      // (square to a neighbour, along the switchyard's axes)
      let u = null, v = null;
      for (const n of near) {
        const d = [q[0] - n[0], q[1] - n[1]], du = d[0] * X[0] + d[1] * X[1], dv = -d[0] * X[1] + d[1] * X[0];
        if (Math.abs(dv) < tol && !v) v = n;
        if (Math.abs(du) < tol && !u) u = n;
      }
      const U = n => n[0] * X[0] + n[1] * X[1], V = n => -n[0] * X[1] + n[1] * X[0];
      if (u || v) { const uu = u ? U(u) : Math.round(U(q) / g) * g, vv = v ? V(v) : Math.round(V(q) / g) * g; p = [uu * X[0] - vv * X[1], uu * X[1] + vv * X[0]]; for (const n of [u, v]) if (n) lines.push([n, p]); }
    }
    return { pt: null, p: [r2(p[0]), r2(p[1])], lines };
  }
  // (a connection point's place on the sheet shown: on the diagram, where the diagram has it)
  const pOf = e => Array.isArray(e) ? e : e.at || e.p;
  function onSld(p) {
    if (!p || !sld()) return p;
    const q = joinPorts(st.map.sld, app.S, null).find(v => v.o === p.o && v.t === p.t);
    return q || null;
  }
  function hit(e) { const l = tool.pts.length ? tool.pts[tool.pts.length - 1] : tool.a ? pOf(tool.a) : null; return spot(st.toModel(e.clientX, e.clientY), e.altKey, l ? [l] : []); }

  /* What the conductor would be, laid out by the engine as it would stand */
  function preview(key, edit) {
    if (pv.key === key) return pv;
    pv = { key, svg: '', R: null };
    try {
      const d = clone(app.d), it = edit(d);
      if (it) {
        const R = layWire(app.S, d, it, true);
        for (const p of R.out.prims) { p.o = it.id; p.L = p.m === 'conc' || p.m === 'steel' || p.k === 'ins' ? 'eq' : 'cond'; }
        pv.R = R; pv.svg = ghostSvg({ prims: R.out.prims, items: {} }, st.map, [it.id]);
      }
    } catch (err) { console.error(err); }
    return pv;
  }
  const same = (a, b) => !!a && !!b && !Array.isArray(a) && !Array.isArray(b) && a.o === b.o && a.t === b.t && (a.t !== 'u' || Math.abs(a.u - b.u) < 0.3);

  const line = (a, b, cls) => { const p = at(a), q = at(b); return '<line class="' + cls + '" x1="' + p[0].toFixed(2) + '" y1="' + p[1].toFixed(2) + '" x2="' + q[0].toFixed(2) + '" y2="' + q[1].toFixed(2) + '" style="stroke-width:' + px(1.4).toFixed(3) + 'px;stroke-dasharray:' + px(6).toFixed(2) + ' ' + px(4).toFixed(2) + '"/>'; };
  const dot = (p, cls, r = 4.5) => { const q = at(p); return '<circle class="' + cls + '" cx="' + q[0].toFixed(2) + '" cy="' + q[1].toFixed(2) + '" r="' + px(r).toFixed(3) + '" style="stroke-width:' + px(1.4).toFixed(3) + 'px"/>'; };
  // Every place this kind of conductor can end on
  function portsSvg(kind) {
    let g = '';
    const seen = new Set();
    for (const p of sld() ? joinPorts(st.map.sld, app.S, kind) : points(app.S)) {
      if (!p.takes.includes(kind)) continue;
      const v = pOf(p), k = Math.round(v[0] * 4) + ',' + Math.round(v[1] * 4);
      if (seen.has(k)) continue;
      seen.add(k);
      g += dot(v, 'sd-pt', 3);
    }
    return g;
  }
  function draw() {
    if (!tool || !on() && !sld()) return;
    const s = tool.hv, a = tool.a;
    if (sld()) { drawFlat(s, a); return; }
    let g = portsSvg(tool.kind), tip = '';
    if (a && s) {
      const chain = [pOf(a), ...tool.pts];
      if (s.pt && !same(a, s.pt)) {
        const kind = kindFor(Array.isArray(a) ? null : a, s.pt, tool.kind);
        const v = preview(['new', kind, s.pt.key, s.pt.u, JSON.stringify(Array.isArray(a) ? a : refOf(a)), JSON.stringify(tool.pts)].join('|'), d => addWire(d, a, s.pt, { kind, pts: tool.pts }));
        g += v.svg;
        tip = 'to ' + s.pt.label + (v.R ? ', ' + v.R.out.run.toFixed(1) + ' m' : '') + (kind !== tool.kind ? ' (' + CONN_KINDS.find(k => k[0] === kind)[1].toLowerCase() + ')' : '');
      } else { for (let i = 1; i < chain.length; i++) g += line(chain[i - 1], chain[i], 'sd-rt-cl'); g += line(chain[chain.length - 1], s.p, 'sd-rt-cl'); tip = same(a, s.pt) ? '' : 'a bend here'; }
      for (const p of tool.pts) g += dot(p, 'sd-rt-snap is-start', 3.5);
      g += dot(pOf(a), 'sd-rt-snap is-start');
    } else if (s) tip = s.pt ? 'from ' + s.pt.label : '';
    if (s) { for (const [p, q] of s.lines || []) g += line(p, q, 'sd-track'); g += dot(s.p, 'sd-rt-snap' + (s.pt ? ' is-join' : '')); }
    if (tip && tool.ev) g += st.tipAt(tool.ev, tip);
    st.ghost(g);
  }
  /* On the diagram: the points, and the diagram as the join would leave it over the one on screen */
  function drawFlat(s, a) {
    let g = portsSvg(tool.kind), tip = '';
    const join = a && s && s.pt && !same(a, s.pt), r = join ? app.previewJoin(a, s.pt, tool.kind) : null;
    if (r && r.warn == null) g = st.sldPreview(r) + g; else st.sldPreview(null);
    if (a && s && !(r && r.warn == null)) g += line(pOf(a), s.p, 'sd-rt-cl');
    if (a) g += dot(pOf(a), 'sd-rt-snap is-start');
    if (s && s.pt) { g += dot(s.p, 'sd-rt-snap is-join'); tip = r && r.warn ? r.warn : (a ? 'to ' : 'from ') + s.pt.label; }
    if (tip && tool.ev) g += st.tipAt(tool.ev, tip);
    st.ghost(g);
  }
  function make(b) {
    const a = tool.a, pts = tool.pts, asked = tool.kind;
    tool.a = null; tool.pts = [];
    let id = null, k = null;
    if (sld()) {
      st.sldPreview(null);
      id = app.join(a, b, asked);
      const f = id && wiresOf(app.d).find(w => w.id === id);
      k = f ? f.P.kind || 'cond' : null;
    } else {
      app.commit('Run a conductor', d => { const it = addWire(d, a, b, { kind: asked, pts }); id = it.id; k = it.P.kind || 'cond'; });
      // (what it comes too close to is said at once: it may be the way there, or the place itself)
      if (id) app.whenChecked(() => {
        const bad = app.found().filter(c => isOpen(c) && c.sev === 'error' && (c.ids || []).includes(id));
        if (bad.length) app.toast(bad[0].title + (bad.length > 1 ? ', and ' + (bad.length - 1) + ' more' : '') + '. Bend it another way, move an end, or accept it with a reason under Checks.', 'warn');
      });
    }
    if (k && k !== asked) app.toast('Those points take ' + (k === 'cable' ? 'a power cable' : CONN_KINDS.find(q => q[0] === k)[1].toLowerCase()) + ', so it is one.', 'ok');
    pv.key = '';
    say(); draw();
    return id;
  }
  function down(e) { tool.ev = e; tool.hv = hit(e); tool.fresh = !tool.a; if (!tool.a && (tool.hv.pt || !sld())) { tool.a = tool.hv.pt || tool.hv.p; say(); } draw(); }
  function move(e) { tool.ev = e; tool.hv = hit(e); draw(); }
  function up(G, e) {
    const s = tool.hv = hit(e);
    // (a press that only set the start; a drag from it to another point joins the two at once)
    if (tool.fresh && !(G.moved && s.pt && !same(tool.a, s.pt))) { tool.fresh = false; draw(); return; }
    tool.fresh = false;
    if (!tool.a) return;
    if (s.pt && !same(tool.a, s.pt)) make(s.pt);
    else if (!s.pt && !sld()) {
      const l = tool.pts.length ? tool.pts[tool.pts.length - 1] : pOf(tool.a);
      if (hyp(l, s.p) < 0.1) { if (tool.pts.length) finish(); } else { tool.pts.push(s.p); draw(); }
    }
  }

  /* ---- The conductor selected ---- */
  const wire = () => app.sel && wiresOf(app.d).find(w => w.id === app.sel);
  /* Its route as a run of places: the two ends, and between them its bends, each with the number of
     the bend it stands for (-1 for the plumb piece off a busbar) */
  function chain(R) {
    const n = R.bends.length, over = overhead(R.P.kind), out = [{ p: R.route[0], end: 'a' }];
    // (left out: the plumb drop off a busbar and the risers of what runs below ground, which the engine makes)
    R.bends.forEach((p, i) => {
      const k = i === 0 ? 0 : i === n - 1 ? 1 : -1;
      if (k >= 0 && hyp(p, R.route[k ? n + 1 : 0]) < 0.06 && (!over || (R.ends[k] && R.ends[k].t === 'u'))) return;
      out.push({ p });
    });
    out.push({ p: R.route[n + 1], end: 'b' });
    return out;
  }
  // The bends as the designer's own, whoever made them, on the design's own terms
  const bendsOf = (it, R) => it.pts ? it.pts.map(p => p.slice()) : chain(R).filter(q => !q.end).map(q => [r3(q.p[0] - it.x), r3(q.p[1] - it.y), ...(overhead(R.P.kind) ? [r2(q.p[2])] : [])]);
  // (a route of the tool's taken over runs at one height, kept as the height of its run)
  const take = (w, it, R, pts) => {
    const z = !it.pts && overhead(R.P.kind) && pts.length ? pts[0][2] : null;
    if (z != null && pts.every(p => p[2] === z)) { pts.forEach(p => { p.length = 2; }); w.P = Object.assign({}, w.P, { z }); }
    w.pts = pts;
  };
  // Which bend of the list one of the chain is
  const nth = (C, j) => C.slice(0, j).filter(q => !q.end).length;
  function handlesSvg() {
    H = null;
    const it = on() && !tool && wire(), R = it && app.S.wires[it.id];
    if (!R) return '';
    const C = chain(R);
    H = { id: it.id, C };
    let g = '';
    const c = (p, k, cls, tip, r) => { const q = at(p); return '<circle class="sd-rt-h' + cls + '" data-w="' + k + '" cx="' + q[0].toFixed(2) + '" cy="' + q[1].toFixed(2) + '" r="' + px(r).toFixed(3) + '" style="stroke-width:' + px(1.6).toFixed(3) + 'px"><title>' + tip + '</title></circle>'; };
    for (let j = 1; j < C.length; j++) {
      const a = C[j - 1].p, b = C[j].p;
      if (hyp(a, b) * st.map.k * st.zoom > 34) g += c([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], 'm' + j, ' is-mid', 'Drag to pull a bend out here', st.coarse ? 8 : 4.5);
    }
    C.forEach((q, j) => {
      if (q.end) return;
      const l = C[j - 1].p;
      if (hyp(l, q.p) * st.map.k * st.zoom < 3 || (C[j + 1].end && hyp(C[j + 1].p, q.p) * st.map.k * st.zoom < 3)) return;   // (a rise over an end stands on it in plan)
      g += c(q.p, 'b' + j, '', 'Drag to move this bend, double-click to take it out', st.coarse ? 9 : 5.5);
    });
    for (const q of [C[0], C[C.length - 1]]) { const p = at(q.p), s = px(st.coarse ? 9 : 5.5); g += '<rect class="sd-rt-h" data-w="' + q.end + '" x="' + (p[0] - s).toFixed(2) + '" y="' + (p[1] - s).toFixed(2) + '" width="' + (2 * s).toFixed(3) + '" height="' + (2 * s).toFixed(3) + '" style="stroke-width:' + px(1.6).toFixed(3) + 'px"><title>Drag this end to another connection point</title></rect>'; }
    return g;
  }
  /* The change a drag stands for: what (a, b: an end; b2: a bend; m2: a bend pulled out of a run),
     and where the pointer is. Gives { svg, label, edit(it, d) }. */
  function dragged(what, q, free, ev) {
    const it = wiresOf(app.d).find(w => w.id === H.id), R = app.S.wires[it.id], C = H.C;
    if (!it || !R) return null;
    if (what === 'a' || what === 'b') {
      const s = spot(q, free, [], R.P.kind), other = pointOf(app.S, it[what === 'a' ? 'b' : 'a']);
      if (s.pt && same(s.pt, other)) return { svg: '', label: 'its other end is there' };
      const edit = w => {
        w[what] = s.pt ? refOf(s.pt) : { at: [r3(s.p[0] - w.x), r3(s.p[1] - w.y)] };
        return w;
      };
      const v = preview(['e', it.id, what, s.pt ? s.pt.key + s.pt.u : s.p.join()].join('|'), d => edit(d.wires.find(w => w.id === it.id)));
      let g = portsSvg(R.P.kind) + v.svg;
      g += dot(s.p, 'sd-rt-snap' + (s.pt ? ' is-join' : ''));
      return { svg: g, label: s.pt ? s.pt.label : 'loose', edit };
    }
    const j = +what.slice(1), ins = what[0] === 'm', k = nth(C, j), near = [C[j - 1], ins ? C[j] : C[j + 1]].filter(Boolean).map(v => v.p);
    const s = spot(q, free, near, null);
    const edit = w => {
      const pts = bendsOf(it, R);
      // (a bend keeps its height; a new one takes that of the bend beside it, or the run's)
      const z = (!ins ? pts[k] : pts[k - 1] || pts[k] || [])[2], p = [r3(s.p[0] - it.x), r3(s.p[1] - it.y), ...(z != null ? [z] : [])];
      pts.splice(k, ins ? 0 : 1, p);
      take(w, it, R, pts);
      return w;
    };
    const v = preview(['b', it.id, what, s.p.join()].join('|'), d => edit(d.wires.find(w => w.id === it.id)));
    let g = v.svg;
    for (const [a, b] of s.lines || []) g += line(a, b, 'sd-track');
    return { svg: g + dot(s.p, 'sd-rt-snap'), label: v.R ? v.R.out.run.toFixed(1) + ' m' : '', edit };
  }
  // A drag on the conductor itself: the run it was taken hold of
  function grab(q) {
    if (!H) handlesSvg();
    if (!H) return null;
    let best = null;
    for (let j = 1; j < H.C.length; j++) {
      const a = H.C[j - 1].p, b = H.C[j].p, d = [b[0] - a[0], b[1] - a[1]], L2 = d[0] * d[0] + d[1] * d[1] || 1e-9, t = Math.max(0, Math.min(1, ((q[0] - a[0]) * d[0] + (q[1] - a[1]) * d[1]) / L2)), dd = hyp(q, [a[0] + d[0] * t, a[1] + d[1] * t]);
      if (!best || dd < best.dd - HOLD) best = { dd, k: 'm' + j };
    }
    // (near a bend, the bend)
    H.C.forEach((v, j) => { if (!v.end && hyp(v.p, q) < m(12)) best = { dd: 0, k: 'b' + j }; });
    return best && best.k;
  }
  function drop(r) {
    if (!r || !r.edit || !H) { st.handles(); return; }
    const id = H.id;
    app.commit('Reroute ' + ((wire() || {}).desig || 'a conductor'), d => { const w = wiresOf(d).find(v => v.id === id); if (w) r.edit(w); });
    pv.key = '';
  }
  // Takes a bend out (a double-click on it)
  function unbend(what) {
    const it = wire(), R = it && app.S.wires[it.id];
    if (!R || what[0] !== 'b' || what === 'b') return false;
    const k = nth(H.C, +what.slice(1));
    app.commit('Take a bend out of ' + it.desig, d => { const w = wiresOf(d).find(v => v.id === it.id), pts = bendsOf(it, R); pts.splice(k, 1); if (pts.length) take(w, it, R, pts); else delete w.pts; });
    return true;
  }
  return {
    get on() { return !!tool; }, get view() { return tool && tool.view; }, get kind() { return tool && tool.kind; },
    // Esc: the conductor being drawn, then the tool
    esc() { if (!tool) return false; if (tool.a) { tool.a = null; tool.pts = []; say(); draw(); } else stop(); return true; },
    // The last bend put down, or the start, taken back
    back() { if (!tool) return; if (tool.pts.length) tool.pts.pop(); else tool.a = null; say(); draw(); },
    start, stop, finish, down, move, up, draw, handlesSvg, dragged, grab, drop, unbend,
  };
}
