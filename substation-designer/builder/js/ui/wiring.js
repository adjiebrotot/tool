/* Running conductors on the plan (conductors.js): the tool of the Conductors and cables group, and the
   handles of the conductor selected.

   The tool goes from connection point to connection point and nowhere else (connect.js). Every point
   the kind of conductor can start at is marked: a disc on a terminal with a bar over its three
   phases, a diamond where a circuit leaves the site, a band along a busbar. With the start chosen,
   only what it can be joined to stays marked: points of its own voltage level, with room, that go
   with it. A point that has all it is made for on it is marked in amber with a dot in its ring: it can
   be taken, and the reader is asked first whether to change what is there or keep both (swap.js). A click
   anywhere else does nothing, and over a point that will not do, the words by the pointer say why. The engine finds the way between the two; a cable goes along the trenches, and
   where none is near, the trench it needs is laid with it (cableway.js). A drag from one point to
   another joins the two as well. Enter, a right-click or Done puts the start, then the tool, away.

   A selected conductor has a square at each end, to drag onto another point that suits it. A
   conductor in the open has a dot at each bend, to move or double-click away, and a smaller one in
   the middle of each run, to pull a new bend out of. A drag on the conductor itself does the same at
   the place it was taken hold of. Bending a route the engine made hands it over as it stands, with
   all its bends and their heights. What is below ground has none: its way is its trench's.

   On the single line diagram the tool joins the same connection points, where the diagram has them
   (sldedit.js), with no bends: the diagram runs its own line round what it shows. */

import { pointAt, pointOf, refOf, addWire, layWire, wiresOf, validPoints, startPoints, wiresAt, levelOf, fits, mates, crowd, hasLevel, kvWords, aKind } from '../conductors.js';
import { CONN_KINDS, CONN_GROUPS, overhead, onSld, inTrench } from '../parts/connection.js';
import { joinPorts, joinNear, joinBars } from '../sldedit.js';
import { trenchWith } from '../cableway.js';
import { clone, findAny } from '../model.js';
import { endsOf } from '../net.js';
import { isOpen } from '../findings.js';
import { ghostSvg } from '../sheet.js';
import { h } from './fields.js';
import { askSwap } from './swap.js';

const r2 = v => Math.round(v * 100) / 100, r3 = v => Math.round(v * 1000) / 1000;
const hyp = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const HOLD = 0.02;
const NAME = Object.fromEntries(CONN_KINDS);
const bare = k => k === 'cond' || k === 'tube';
// Why nothing can be joined by a kind as the design stands
const NONE = {
  line: 'An overhead line runs from a line gantry\u2019s dead ends to a tower or pole outside the fence. Place the one that is missing first.',
  cable: 'No two cable ends of one voltage are free to join: a sealing end, a switchboard panel or a cable box at each end.',
  lv: 'An LV cable runs from an auxiliary transformer or a generator to a control building, a switchboard or a kiosk. Place the one that is missing first.',
  neu: 'A neutral cable runs from a winding\u2019s neutral to an earthing resistor of its voltage. None are free to join.',
  ew: 'A shield wire runs between two peaks: of line gantries, busbar portals, lightning masts or a tower. There are none to join.',
  ctrl: 'A control cable runs to or from a control building, a switchboard or a kiosk. Place one first.',
};

export function createWiring(app, st) {
  const { host } = st;
  let tool = null, bar = null, H = null, pv = { key: '', svg: '', R: null }, lit = { key: '' };
  const on = () => st.map && st.map.kind === 'plan' && app.view === 'plan', sld = () => !!st.map && st.map.kind === 'sld' && app.view === 'sld';
  const px = v => v / st.zoom, m = v => v / st.zoom / st.map.k;   // screen pixels on paper, and on the ground
  const at = p => st.map.toPaper(p[0], p[1]);

  /* ---- The points that will do ---- */
  /* For a kind, from a start or (with none) to start from: { pts, bars, keys, idle }. idle: nothing can
     be joined, and pts are the points that would take it. own: the conductor whose end is moved. */
  function valid(kind, a = null, own = null, kv = null) {
    const key = [app.rev, app.view, kind, a ? a.key + (a.u || '') : '', own, kv].join('|');
    if (lit.key === key && lit.S === app.S) return lit;
    let l = a ? validPoints(app.d, app.S, kind, a, { own, kv }) : own ? validPoints(app.d, app.S, kind, null, { own }) : startPoints(app.d, app.S, kind), idle = false;
    if (!l.length && !a && !own) { l = validPoints(app.d, app.S, kind); idle = true; }
    let pts = l.filter(p => p.t !== 'u'), bars = l.filter(p => p.t === 'u');
    if (sld()) {
      // (those the diagram shows)
      const keys = new Map(pts.map(p => [p.key, p])), shown = joinPorts(st.map.sld, app.S, kind).filter(p => keys.has(p.key)).map(p => keys.get(p.key).busy ? Object.assign(p, { busy: true }) : p), ids = new Set(bars.map(p => p.o));
      if (!shown.length && !bars.length && pts.length) idle = true;
      pts = shown; bars = joinBars(st.map.sld).filter(b => ids.has(b.bus)).map(b => ({ o: b.bus, key: b.bus + ':u', line: [[b.x0, b.y], [b.x1, b.y]] }));
    } else bars = bars.map(p => ({ o: p.o, key: p.key, line: p.bus.phases[Math.floor(p.bus.phases.length / 2)], rows: p.bus.phases }));
    return lit = { key, S: app.S, pts, bars, idle, keys: new Set([...pts, ...bars].map(p => p.key)), full: new Set(pts.filter(p => p.busy).map(p => p.key)), n: pts.length + bars.length };
  }
  // Why a point that is not marked will not do, in words
  const whyNot = (kind, p, a, o = {}) => { const by = wiresAt(app.d, app.S); return (a ? mates(app.d, app.S, kind, a, p, Object.assign({ on: by }, o)) : fits(kind, p)) || (a ? '' : 'Nothing here goes with ' + p.label); };
  /* The point under the pointer: { pt, p, ok, why }, pt null where there is none */
  function spot(q, kind, a = null, o = {}) {
    const V = valid(kind, a, o.own, o.kv), want = p => !V.idle && V.keys.has(p.key), r = m(st.coarse ? 24 : 16);
    const pt = sld() ? joinNear(st.map.sld, app.S, q, Math.max(r, 2.5), kind, want) : pointAt(app.S, q, r, kind, want);
    // (the start is what is under the pointer, though a point that will do is near it)
    const near = a && hyp(q, pOf(a));
    if (a && near < r && (!pt || near <= hyp(q, pOf(pt)) + 1e-6)) return { pt: null, p: q, ok: false, why: '', self: true };
    if (!pt) return { pt: null, p: q, ok: false, why: '' };
    if (same(pt, a)) return { pt: null, p: q, ok: false, why: '', self: true };
    // (on a busbar the start is brought to it square, and its place there is the one it takes)
    return { pt, p: pOf(pt), ok: !!pt.fits, busy: !!pt.fits && V.full.has(pt.key), why: pt.fits ? '' : whyNot(kind, pt, a, o) };
  }
  const by = () => wiresAt(app.d, app.S);

  /* ---- The tool ---- */
  function start(kind = 'cond', from = null) {
    st.stopTools();
    tool = { kind, a: null, kv: null, hv: null, view: app.view };
    host.classList.add('is-route'); host.parentNode.classList.add('has-route');
    if (app.sel) app.select(null);
    // (from: a place on the drawing, or a connection point by its name)
    if (from && from.o) {
      const p = onSheet(pointOf(app.S, from));
      if (p && valid(kind).keys.has(p.key) && !valid(kind).idle) begin(p); else if (p) app.toast((whyNot(kind, p) || p.label + ' cannot be joined') + '.', 'warn');
    } else if (from) { const s = spot(from, kind); if (s.ok) begin(s.pt); }
    say(); st.handles(); draw();
    host.focus({ preventScroll: true });
    if (app.palette) app.palette.sync();
  }
  function begin(p) { tool.a = p; tool.kv = hasLevel(tool.kind) ? levelOf(p, by()) : null; tool.hv = { pt: p, p: pOf(p), ok: true }; }
  function stop() {
    if (!tool) return;
    tool = null;
    st.sldPreview(null);
    host.classList.remove('is-route'); host.parentNode.classList.remove('has-route');
    if (bar) bar.hidden = true;
    st.ghost(''); st.handles();
    if (app.palette) app.palette.sync();
  }
  // Puts the start away, or with none chosen the tool
  function finish() {
    if (!tool) return false;
    if (tool.a) { tool.a = null; tool.kv = null; say(); draw(); } else stop();
    return true;
  }
  // Another kind: the start stays where it takes that one too
  function change(kind) {
    const a = tool.a;
    tool.kind = kind; tool.a = null; tool.kv = null; pv.key = '';
    if (a) { const p = pointOf(app.S, refOf(a)), V = valid(kind); if (p && !V.idle && V.keys.has(p.key)) begin(onSheet(p) || p); }
    say(); draw(); host.focus({ preventScroll: true });
    if (app.palette) app.palette.sync();
  }
  function say() {
    if (!bar) {
      bar = h('div', { class: 'sdb-route-bar', role: 'status' },
        h('select', { class: 'sdb-route-kind', 'aria-label': 'Conductor', onchange: e => change(e.target.value) }, ...CONN_GROUPS.map(([n, l]) => h('optgroup', { label: n }, ...l.map(k => h('option', { value: k, text: NAME[k] }))))),
        h('span', { class: 'sdb-route-txt' }), h('button', { type: 'button', class: 'btn-secondary btn-sm', text: 'Done', onclick: () => stop() }));
      host.parentNode.appendChild(bar);
    }
    // (the diagram shows what carries the circuit, and no other)
    const flat = tool.view === 'sld', sel = bar.querySelector('select'), txt = bar.querySelector('.sdb-route-txt');
    for (const o of sel.options) o.hidden = o.disabled = flat && !onSld(o.value);
    sel.value = tool.kind;
    const V = valid(tool.kind, tool.a, null, tool.kv), n = V.n;
    txt.textContent = V.idle || !n ? NONE[tool.kind] || (flat ? 'The diagram has no two points it can join.' : 'The plan has no two points it can join.')
      : !tool.a ? 'Click a highlighted point to start from: ' + n + (n === 1 ? ' takes ' : ' take ') + aKind(tool.kind) + used(V) + '.'
      : 'From ' + tool.a.label + (tool.kv ? ', ' + kvWords(tool.kv) : '') + '. Click ' + (n === 1 ? 'the highlighted point' : 'one of the ' + n + ' highlighted points') + (tool.kv ? ' at that voltage' : '') + ' to end on' + used(V) + '.';
    bar.classList.toggle('is-none', V.idle || !n);
    bar.hidden = false;
  }
  // How many of them are in use already
  const used = V => { const k = V.full.size; return !k ? '' : k === V.n ? (k === 1 ? ', in use already (a dot in the ring)' : ', all in use already (a dot in the ring)') : ', ' + k + ' of them in use already (a dot in the ring)'; };
  // (a connection point's place on the sheet shown: on the diagram, where the diagram has it)
  const pOf = e => e.at || e.p;
  function onSheet(p) {
    if (!p || !sld()) return p;
    return joinPorts(st.map.sld, app.S, tool ? tool.kind : null).find(v => v.key === p.key) || null;
  }
  const hit = e => spot(st.toModel(e.clientX, e.clientY), tool.kind, tool.a, { kv: tool.kv });

  /* What the conductor would be, laid out by the engine as it would stand, with the trench it needs */
  function preview(key, edit) {
    if (pv.key === key) return pv;
    pv = { key, svg: '', R: null, dug: 0 };
    try {
      const d = clone(app.d), it = edit(d);
      if (it) {
        const ids = trenchWith(d, app.S, it), S = ids.length ? Object.assign({}, app.S, { trenchNet: null }) : app.S;
        const R = layWire(S, d, it, true);
        for (const p of R.out.prims) { p.o = it.id; p.L = p.m === 'conc' || p.m === 'steel' || p.k === 'ins' ? 'eq' : 'cond'; }
        pv.R = R;
        for (const id of ids) {
          const t = d.items.find(i => i.id === id), [a, b] = endsOf(t), p = at(a), q = at(b);
          pv.dug += hyp(a, b);
          pv.svg += '<line class="sd-rt-band sd-w" x1="' + p[0].toFixed(2) + '" y1="' + p[1].toFixed(2) + '" x2="' + q[0].toFixed(2) + '" y2="' + q[1].toFixed(2) + '" style="stroke-width:' + Math.max(px(5), (t.P.W || 0.6) * st.map.k).toFixed(3) + 'px"/>';
        }
        pv.svg += ghostSvg({ prims: R.out.prims, items: {} }, st.map, [it.id]);
      }
    } catch (err) { console.error(err); }
    return pv;
  }
  const same = (a, b) => !!a && !!b && a.o === b.o && a.t === b.t && (a.t !== 'u' || Math.abs(a.u - b.u) < 0.3);

  const line = (a, b, cls) => { const p = at(a), q = at(b); return '<line class="' + cls + ' sd-w" x1="' + p[0].toFixed(2) + '" y1="' + p[1].toFixed(2) + '" x2="' + q[0].toFixed(2) + '" y2="' + q[1].toFixed(2) + '" style="stroke-width:' + px(1.4).toFixed(3) + 'px;stroke-dasharray:' + px(6).toFixed(2) + ' ' + px(4).toFixed(2) + '"/>'; };
  const dot = (p, cls, r = 4.5) => { const q = at(p); return '<circle class="' + cls + ' sd-w" cx="' + q[0].toFixed(2) + '" cy="' + q[1].toFixed(2) + '" r="' + px(r).toFixed(3) + '" style="stroke-width:' + px(1.4).toFixed(3) + 'px"/>'; };
  /* How big each mark is: full size where there is room, smaller where the next one is near (a whole
     site on the screen), so they stay apart and the drawing shows between them */
  function sizes(V) {
    const z = st.zoom;
    if (V.sz && V.sz.z === z && V.sz.map === st.map) return V.sz.f;
    const q = V.pts.map(p => at(pOf(p)));
    const f = q.map((a, i) => { let b = Infinity; for (let j = 0; j < q.length; j++) if (j !== i) { const s = hyp(a, q[j]) * z; if (s > 1 && s < b) b = s; } return Math.max(0.42, Math.min(1, b / 20)); });
    V.sz = { z, map: st.map, f };
    return f;
  }
  // One marked point: its halo, a bar over its phases and the point itself, a diamond for a way out of the site
  function mark(p, cls, s = 1) {
    const q = at(pOf(p)), f = v => v.toFixed(2);
    const shape = (r, c, w) => p.ext ? '<path class="' + c + '" d="M' + f(q[0]) + ' ' + f(q[1] - r) + 'L' + f(q[0] + r) + ' ' + f(q[1]) + 'L' + f(q[0]) + ' ' + f(q[1] + r) + 'L' + f(q[0] - r) + ' ' + f(q[1]) + 'Z" style="stroke-width:' + w + 'px"/>'
      : '<circle class="' + c + '" cx="' + f(q[0]) + '" cy="' + f(q[1]) + '" r="' + r.toFixed(3) + '" style="stroke-width:' + w + 'px"/>';
    let g = '';
    if (!p.at && p.ph.length > 1) { const l = p.ph.map(v => at(v)); g += '<polyline class="sd-pt-row' + cls + '" points="' + l.map(v => f(v[0]) + ',' + f(v[1])).join(' ') + '" style="stroke-width:' + px(5 * s).toFixed(3) + 'px"/>'; }
    return g + shape(px(9 * s), 'sd-pt-halo' + cls, 0) + shape(px((p.ext ? 5.5 : 4.5) * s), 'sd-pt' + cls, px(1.8 * Math.max(0.6, s)).toFixed(3)) + (p.busy ? '<circle class="sd-pt-in' + cls + '" cx="' + f(q[0]) + '" cy="' + f(q[1]) + '" r="' + px(1.7 * s).toFixed(3) + '"/>' : '');
  }
  // Every place that will do: V as valid() gives it
  function marksSvg(V) {
    let g = '';
    const seen = new Set(), cls = V.idle ? ' is-idle' : '', sz = sizes(V);
    for (const b of V.bars) for (const l of b.rows || [b.line]) g += '<polyline class="sd-pt-bus' + cls + '" points="' + l.map(v => at(v).map(x => x.toFixed(2)).join(',')).join(' ') + '" style="stroke-width:' + px(b.rows ? 5 : 8).toFixed(3) + 'px"/>';
    V.pts.forEach((p, i) => {
      const v = pOf(p), k = Math.round(v[0] * 4) + ',' + Math.round(v[1] * 4);
      if (seen.has(k)) return;
      seen.add(k);
      g += mark(p, cls + (p.busy ? ' is-busy' : ''), sz[i]);
    });
    return g;
  }
  const marks = kind => (on() || sld()) ? marksSvg(valid(kind)) : '';
  function draw() {
    if (!tool || !on() && !sld()) return;
    const s = tool.hv, a = tool.a, go = a && s && s.ok && s.pt && !same(a, s.pt);
    let g = marksSvg(valid(tool.kind, a, null, tool.kv)), tip = '', bad = false;
    if (sld()) {
      // On the diagram: the points, over the diagram as the join would leave it
      const r = go ? app.previewJoin(a, s.pt, tool.kind) : null;
      if (r && r.warn == null) g = st.sldPreview(r) + g; else st.sldPreview(null);
      if (go) { tip = r && r.warn ? r.warn : 'to ' + s.pt.label + (s.busy ? ', in use' : ''); bad = !!(r && r.warn); }
    } else if (go) {
      const v = preview(['new', app.rev, tool.kind, s.pt.key, s.pt.u, JSON.stringify(refOf(a))].join('|'), d => addWire(d, a, s.pt, { kind: tool.kind, kv: tool.kv }));
      g += v.svg;
      tip = 'to ' + s.pt.label + (s.busy ? ', in use' : '') + (v.R ? ', ' + v.R.out.run.toFixed(1) + ' m' : '') + (v.dug > 0.05 ? ', ' + v.dug.toFixed(1) + ' m of new trench' : '');
    }
    if (a && s && !go && !s.self) g += line(pOf(a), s.p, 'sd-rt-cl');
    if (a) g += dot(pOf(a), 'sd-rt-snap is-start', 6);
    if (s && s.pt) {
      g += dot(s.p, 'sd-rt-snap' + (s.ok ? ' is-join' : ' is-bad'), 6);
      if (!tip) { bad = !s.ok; tip = s.ok ? 'from ' + s.pt.label + (s.busy ? ', in use' : '') : s.why; }
    }
    if (tip && tool.ev) g += st.tipAt(tool.ev, tip, bad);
    st.ghost(g);
  }
  // How much trench was laid for it, in words
  const dugWords = (d, ids) => { const L = ids.reduce((s, id) => { const t = d.items.find(i => i.id === id); return t ? s + hyp(...endsOf(t)) : s; }, 0); return L > 0.05 ? L.toFixed(1) + ' m of new cable trench laid for it.' : ''; };
  // (what a point that is full has on it is asked about first; put away, the start stays chosen)
  function make(b) {
    const { a, kind, kv } = tool;
    askSwap(app, crowd(app.d, app.S, kind, a, b), edit => run(a, b, kind, kv, edit), () => { if (tool) { tool.hv = null; draw(); } });
  }
  function run(a, b, kind, kv, edit) {
    if (tool) { tool.a = null; tool.kv = null; tool.hv = null; }
    let id = null, dug = [];
    if (sld()) {
      st.sldPreview(null);
      id = app.join(a, b, kind, edit);
    } else {
      app.commit('Run ' + aKind(kind), d => { if (edit) edit(d); const it = addWire(d, a, b, { kind, kv }); dug = trenchWith(d, app.S, it); id = it.id; });
      const w = id && wiresOf(app.d).find(v => v.id === id);
      if (w && dug.length) app.toast(w.desig + ': ' + dugWords(app.d, dug), 'ok');
      // (what it comes too close to is said at once: it may be the way there, or the place itself)
      if (id) app.whenChecked(() => {
        const bad = app.found().filter(c => isOpen(c) && c.sev === 'error' && (c.ids || []).includes(id));
        if (bad.length) app.toast(bad[0].title + (bad.length > 1 ? ', and ' + (bad.length - 1) + ' more' : '') + '. ' + (bare(kind) ? 'Bend it another way, move' : 'Move') + ' an end, or accept it with a reason under Checks.', 'warn');
      });
    }
    pv.key = '';
    if (tool) { say(); draw(); }
    return id;
  }
  function down(e) {
    tool.ev = e; tool.hv = hit(e); tool.fresh = !tool.a;
    if (!tool.a && tool.hv.ok) { begin(tool.hv.pt); say(); }
    draw();
  }
  function move(e) { tool.ev = e; tool.hv = hit(e); draw(); }
  function up(G, e) {
    const s = tool.hv = hit(e), fresh = tool.fresh;
    tool.fresh = false;
    // (a press that only set the start; a drag from it to another point joins the two at once)
    if (tool.a && s.ok && s.pt && !same(tool.a, s.pt) && (!fresh || G.moved)) make(s.pt); else draw();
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
    // (below ground its way is its trench's: nothing to bend)
    const bends = bare(R.P.kind);
    for (let j = 1; bends && j < C.length; j++) {
      const a = C[j - 1].p, b = C[j].p;
      if (hyp(a, b) * st.map.k * st.zoom > 34) g += c([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], 'm' + j, ' is-mid', 'Drag to pull a bend out here', st.coarse ? 8 : 4.5);
    }
    C.forEach((q, j) => {
      if (q.end || !bends) return;
      const l = C[j - 1].p;
      if (hyp(l, q.p) * st.map.k * st.zoom < 3 || (C[j + 1].end && hyp(C[j + 1].p, q.p) * st.map.k * st.zoom < 3)) return;   // (a rise over an end stands on it in plan)
      g += c(q.p, 'b' + j, '', 'Drag to move this bend, double-click to take it out', st.coarse ? 9 : 5.5);
    });
    for (const q of [C[0], C[C.length - 1]]) { const p = at(q.p), s = px(st.coarse ? 9 : 5.5); g += '<rect class="sd-rt-h" data-w="' + q.end + '" x="' + (p[0] - s).toFixed(2) + '" y="' + (p[1] - s).toFixed(2) + '" width="' + (2 * s).toFixed(3) + '" height="' + (2 * s).toFixed(3) + '" style="stroke-width:' + px(1.6).toFixed(3) + 'px"><title>Drag this end to another connection point that suits it</title></rect>'; }
    return g;
  }
  /* The change a drag stands for: what (a, b: an end; b2: a bend; m2: a bend pulled out of a run),
     and where the pointer is. Gives { svg, label, edit(it, d) }. */
  function dragged(what, q, free, ev) {
    const it = wiresOf(app.d).find(w => w.id === H.id), R = app.S.wires[it.id], C = H.C;
    if (!it || !R) return null;
    if (what === 'a' || what === 'b') {
      const kind = R.P.kind, i = what === 'a' ? 0 : 1, other = pointOf(app.S, it[i ? 'a' : 'b']), here = R.ends[i], kv = hasLevel(kind) ? (other && levelOf(other, by(), it.id)) || (other ? null : R.kv) : null, o = { own: it.id, kv };
      const s = spot(q, kind, other, o), stay = s.pt && here && same(s.pt, here), V = valid(kind, other, it.id, kv);
      const edit = (w, d) => {
        w[what] = refOf(s.pt);
        const lv = hasLevel(kind) && (kv || levelOf(s.pt, by(), it.id));
        if (lv) w.P = Object.assign({}, w.P, { kv: lv });
        return w;
      };
      let g = marksSvg(V);
      if (!s.ok || stay) return { svg: g + (s.pt && !stay ? dot(s.p, 'sd-rt-snap is-bad', 6) : dot(q, 'sd-rt-snap', 4)), label: stay ? '' : s.why || (V.n ? 'onto a highlighted point' : 'nothing else suits it'), bad: !!s.why };
      const v = preview(['e', app.rev, it.id, what, s.pt.key + (s.pt.u || '')].join('|'), d => edit(d.wires.find(w => w.id === it.id), d));
      return { svg: g + v.svg + dot(s.p, 'sd-rt-snap is-join', 6), kind, on: i ? [other, s.pt] : [s.pt, other], label: 'to ' + s.pt.label + (s.busy ? ', in use' : '') + (v.dug > 0.05 ? ', ' + v.dug.toFixed(1) + ' m of new trench' : ''), edit, end: true };
    }
    if (!bare(R.P.kind)) return null;
    const j = +what.slice(1), ins = what[0] === 'm', k = nth(C, j), near = [C[j - 1], ins ? C[j] : C[j + 1]].filter(Boolean).map(v => v.p);
    const s = ground(q, free, near);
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
  /* A place on the ground for a bend, in line with the points before and after it where it nearly is
     (free: exactly where the pointer is) */
  function ground(q, free, near) {
    const y = app.d.yards[0], a = y ? (y.rot || 0) * Math.PI / 180 : 0, X = [Math.cos(a), Math.sin(a)], tol = m(8), g = free ? 0.01 : app.snapItem(), lines = [];
    let p = [Math.round(q[0] / g) * g, Math.round(q[1] / g) * g];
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
    return { p: [r2(p[0]), r2(p[1])], lines };
  }
  // A drag on the conductor itself: the run it was taken hold of
  function grab(q) {
    if (!H) handlesSvg();
    if (!H || !bare((app.S.wires[H.id] || { P: {} }).P.kind)) return null;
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
    if (r.end) askSwap(app, crowd(app.d, app.S, r.kind, r.on[0], r.on[1], { own: id }), edit => keep(r, id, edit), () => st.handles()); else keep(r, id);
  }
  function keep(r, id, edit) {
    let dug = [];
    app.commit((r.end ? 'Move an end of ' : 'Reroute ') + ((wire() || {}).desig || 'a conductor'), d => { if (edit) edit(d); const w = wiresOf(d).find(v => v.id === id); if (w) { r.edit(w, d); if (r.end) dug = trenchWith(d, app.S, w); } });
    if (dug.length) app.toast(dugWords(app.d, dug).replace(/^./, c => c.toUpperCase()), 'ok');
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
    esc: finish,
    // The start taken back
    back() { if (tool && tool.a) finish(); },
    // For a drag from the parts list: what would take the kind, marked, and what is at a place
    marks, near: (kind, q) => spot(q, kind),
    start, stop, finish, down, move, up, draw, handlesSvg, dragged, grab, drop, unbend,
  };
}
