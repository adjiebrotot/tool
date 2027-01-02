/* The Crossing view: the route and what crosses it in 3D, standing on the graph of the conductor's temperature
   along it. The two are one figure with one scale of metres, whose lines run through both, so zooming or moving
   one changes the other (crossing-scene.js holds the geometry, crossing3d.js the solid picture). */

import { h, esc } from './dom.js';
import { lineChart, niceStep, seriesColour } from './charts.js';
import { pictureOf } from './project.js';
import { labelName } from './stage.js';
import { sceneOf, home, hold, project, marks, meets, slice, flat, flatly, padOf } from './crossing-scene.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), RAD = Math.PI / 180, PICK = '#f47230';
const night = () => !document.body.classList.contains('light');
export function createCrossing(app, host) {
  const box = h('div', { class: 'cds-cross-box', html: '<svg role="img" aria-label="The cables and what crosses them, in the ground"></svg>' }), svg = box.firstChild, title = h('h3'), says = h('div', { class: 'cds-sec-s' }), chart = h('div', { class: 'cds-cross-chart' }), plan = h('div', { class: 'cds-card cds-cross-plan' }), inner = h('div', { class: 'cds-cross-in' }, plan); host.append(inner);
  let V = null, q = null, p = null, W = 0, H = 0, key = '', moved = false, view = null, sel = '', lost = false, coming = null, act = null, raf = 0, spot = null, shade = null; const down = new Map();
  const bad = () => app.d.scene.type === 'air' || app.d.scene.type === 'tunnel', none = () => !app.d.crossings.length;
  const start3d = () => (coming ||= import('./crossing3d.js').then(m => { view = m.createScene3d(); view.canvas.addEventListener('webglcontextrestored', later); box.prepend(view.canvas); if (app.view === 'X') render(); }).catch(() => { view = null; lost = true; if (app.view === 'X') render(); }));   // (no three.js or no WebGL: the flat drawing stays)
  const later = () => { raf ||= requestAnimationFrame(() => { raf = 0; if (app.view === 'X' && V) paint(); }); };

  /* Everything, from the design. The view stays where the reader put it while they edit. */
  function render() {
    if (app.view !== 'X') return; const i = app.stage.insets(), d = app.d; inner.style.cssText = `left:${i[0]}px;right:${i[2]}px;top:${i[1] - 6}px;bottom:${Math.max(34, i[3])}px`;
    if (bad() || none()) { V = null; plan.replaceChildren(h('h3', { text: 'Crossings' }), h('div', { class: 'cds-empty', style: 'margin-top:10px', text: bad() ? 'Crossings count for buried and subsea cables only.' : 'Nothing crosses this route yet.' }), bad() ? '' : h('div', { class: 'cds-insp-acts' }, h('button', { type: 'button', class: 'btn-primary', text: 'Add a crossing', onclick: () => app.addPart({ crossing: true }, null) }))); return; }
    start3d(); if (box.parentNode !== plan) plan.replaceChildren(title, says, box, chart); const o = app.solved() && app.res.out.cross;
    q = sceneOf(d, app.P, o && o.cables.length ? o.len : 0); const at = d.crossings.map(x => x.id).join() + d.scene.type; if (at !== key) { key = at; moved = false; }
    const size = () => { const w = Math.max(240, box.clientWidth), t = Math.max(120, box.clientHeight), was = w === W && t === H; W = w; H = t; return !was; }, start = () => { if (!V || !moved && !act) V = home(q, W, H, app.sel && app.sel.id); hold(q, V); }; size(); start();
    const x = app.sel && d.crossings.find(k => k.id === app.sel.id), s = x ? x.id + ' ' + x.z : ''; if (s !== sel) { sel = s; if (x && !act && Math.abs(x.z - V.zm) > V.half * 0.95) hold(q, Object.assign(V, { zm: x.z })); }   // (one that is picked comes into the picture)
    paint(); if (size()) { start(); paint(); }   // (what is written over and under it has another row)
  }
  /* The picture and the graph, for the view as it stands. */
  function paint() {
    const d = app.d, o = app.solved() && app.res.out.cross, v = view ? V : flatly(V), pad = padOf(W), cols = new Map(), graph = !!o && o.cables.length > 0; p = project(q, v, W, H, pad); spot = null;
    const dom = [p.z0, p.z1], sx = niceStep(dom[1] - dom[0], Math.max(2, Math.floor((W - 2 * pad) / 62)));
    title.textContent = `The route ${lost ? 'from above' : 'in 3D'}, over the conductor temperature along it`;
    // (the graph keeps its room and its scale while there is nothing to show on it, so the picture stays where it is in the hand)
    for (const e of [says, chart]) { if (e.dataset.full) e.room = e.offsetHeight; e.style.minHeight = graph || !e.room ? '' : e.room + 'px'; if (graph) e.dataset.full = 1; else delete e.dataset.full; }
    const frame = { down: true, w: W, h: Math.round(clamp(inner.clientHeight * 0.46, 120, 360)), pad: [pad, pad], dom, sx, x: 'Along the route, m', y: 'Conductor, °C' };
    if (!graph) { says.textContent = o ? `A crossing warms only cables fully under the ${q.sea ? 'seabed' : 'ground'}, and none here is.` : ''; chart.replaceChildren(lineChart({ ...frame, series: [], marks: q.over.filter(x => x.on).map(x => ({ x: x.z, name: '' })) })); }
    else {
      const at = app.sel && app.sel.kind === 'circuit' ? d.circuits.findIndex(c => c.id === app.sel.id) : -1, ci = o.cables.some(k => k.ci === at) ? at : -1, l = o.cables.filter(k => ci < 0 || k.ci === ci).slice(0, 8), f = o.f.map((r, j) => [r, j]).filter(([, j]) => app.res.out.find[j] && d.circuits[j].on && (ci < 0 || j === ci)), amps = j => app.res.out.rep.circuits[j].I, n = a => Math.round(a).toLocaleString('en-US'); l.forEach((k, i) => cols.set(k.i, seriesColour(i)));
      says.textContent = f.length ? f.map(([r, j]) => `${d.circuits[j].name}: ${n(amps(j) * r)} A, ${((1 - r) * 100).toFixed(1)}% below the ${n(amps(j))} A it carries away from the crossing`).join('. ') + '.' : 'At the currents given.';
      chart.replaceChildren(lineChart({ ...frame, smooth: true, dots: meets(q, p, cols).map(m => ({ k: l.findIndex(k => k.i === m.i), x: m.z })), save: () => file('png'), span: 5, series: l.map((k, i) => ({ name: labelName(d, app.P[k.i]), i, x: k.z, y: k.T })), marks: [{ y: Math.max(...l.map(k => k.lim)), name: 'Limit' }, ...o.src.map(k => ({ x: k.z, name: '' }))], fx: z => z.toFixed(1) + ' m', fy: t => t.toFixed(1) + ' °C', onMove: z => { spot = z; read(); } }));
    }
    const look = { ink: (t, x, y, kind, anchor) => `<text x="${+x.toFixed(1)}" y="${+y.toFixed(1)}"${anchor ? ` text-anchor="${anchor}"` : ''} class="cds-xt${kind ? ' is-' + kind : ''}"${kind === 'n' ? '' : ' paint-order="stroke" stroke="var(--panel)" stroke-width="3" stroke-opacity=".8"'}>${esc(t)}</text>`, line: 'var(--text)', paper: 'var(--panel)', dot: 'var(--accent)', pick: PICK, step: sx, sel: app.sel && app.sel.id, grips: true, cols, night: night() };
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.setAttribute('width', W); svg.setAttribute('height', H); svg.innerHTML = (view ? '' : `<g data-flat>${flat(q, p, look)}</g>`) + `<g data-read></g>` + marks(q, p, look); if (view) view.draw(q, p, look); shade = look;
  }
  /* The place on the graph that is being read, in the picture. */
  function read() { const g = svg.querySelector('[data-read]'); if (g) g.innerHTML = spot === null || !p ? '' : slice(q, p, spot, shade.cols, 'var(--accent)'); }

  /* ---- By hand ---- */
  const change = v => { V = hold(q, v); moved = true; later(); };
  /* Nearer by f. What lies under px stays under it. */
  function zoom(f, px) { if (!V) return; const z = px === undefined ? V.zm : p.zOf(px), half = clamp(V.half / f, 1, q.len); change({ ...V, half, zm: z + (V.zm - z) * half / V.half }); }
  const fit = () => { moved = false; V = null; render(); };
  const at = e => { const r = box.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }, pinch = () => { const [a, b] = [...down.values()]; return { x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, l: Math.max(20, Math.hypot(a[0] - b[0], a[1] - b[1])) }; };
  plan.addEventListener('contextmenu', e => { if (box.contains(e.target)) e.preventDefault(); });
  plan.addEventListener('pointerdown', e => {
    if (!V || !box.contains(e.target) || e.button > 2) return; const m = at(e); down.set(e.pointerId, m); try { plan.setPointerCapture(e.pointerId); } catch { /* the pointer is gone already */ }
    if (down.size === 2) { if (act && act.id && act.on) app.settle(act.before, 'Move the crossing'); act = { two: pinch(), V: { ...V }, p }; return; } if (down.size > 2) return;
    const t = e.target.closest('[data-turn], [data-x]'), id = t && !e.button && (t.dataset.turn || t.dataset.x), x = id && app.d.crossings.find(k => k.id === id);
    act = x ? { id, turn: !!t.dataset.turn, m, z: x.z, before: JSON.stringify(app.d), on: false } : { m, V: { ...V }, both: e.button > 0 || e.shiftKey || !view };
  });
  plan.addEventListener('pointermove', e => {
    if (!down.has(e.pointerId) || !act) return; const m = at(e); down.set(e.pointerId, m);
    if (act.two) { if (down.size < 2) return; const a = act.two, b = pinch(), f = act.p, half = clamp(act.V.half * a.l / b.l, 1, q.len), s = f.s; change({ ...act.V, half, zm: act.V.zm + (a.x - f.cx) / s - (b.x - f.cx) / (s * act.V.half / half), lift: act.V.lift + (b.y - a.y) / f.s }); return; }
    const dx = m[0] - act.m[0], dy = m[1] - act.m[1]; if (!act.on && Math.hypot(dx, dy) < 4) return; if (!act.on) act.roll = Math.abs(dy) > Math.abs(dx); act.on = true;
    // along the route, or round it: whichever way the hand sets out
    if (!act.id) { change(act.both ? { ...act.V, zm: act.V.zm - dx / p.s, lift: act.V.lift - dy / p.s } : act.roll ? { ...act.V, tilt: act.V.tilt + dy * 0.3 } : { ...act.V, zm: act.V.zm - dx / p.s }); return; }
    const d = JSON.parse(act.before), x = d.crossings.find(k => k.id === act.id);
    if (act.turn) { const [z, y] = p.back(m[0], m[1], x.d); let a = Math.abs(Math.atan2(y, z - x.z)) / RAD; if (a > 90) a = 180 - a; const s = e.altKey ? 1 : 5; x.ang = clamp(Math.round(a / s) * s, 5, 90); } else x.z = +clamp(Math.round((act.z + dx / p.s) * 10) / 10, -1000, 1000).toFixed(1);
    moved = true; app.sel = { kind: 'crossing', id: act.id }; app.live(d);
  });
  const up = e => { if (!down.delete(e.pointerId)) return; const a = act; act = null; if (!a) return; if (a.id) { if (a.on) app.settle(a.before, a.turn ? 'Turn the crossing' : 'Move the crossing'); else if (e.type === 'pointerup') app.select({ kind: 'crossing', id: a.id }); } }; plan.addEventListener('pointerup', up); plan.addEventListener('pointercancel', up);
  // (over the graph too: it is the same stretch)
  inner.addEventListener('wheel', e => { if (!V) return; e.preventDefault(); const m = at(e), k = e.deltaMode ? 30 : 1; if (Math.abs(e.deltaX) > Math.abs(e.deltaY) || e.shiftKey) change({ ...V, zm: V.zm + (e.deltaX || e.deltaY) * k / p.s }); else zoom(Math.exp(-e.deltaY * k * (e.ctrlKey ? 0.01 : 0.0015)), m[0]); }, { passive: false });
  new ResizeObserver(() => { if (app.view === 'X') render(); }).observe(host);

  /* The whole figure as a file. */
  function file(kind) {
    if (!V) return Promise.reject(new Error('nothing crosses this route')); const c = svg.cloneNode(true), g = chart.querySelector('svg'), gh = g ? g.viewBox.baseVal.height : 0, all = h('div', { html: `<svg viewBox="0 0 ${W} ${H + gh}"></svg>` }), put = (s, y, tall) => { s.setAttribute('y', y); s.setAttribute('width', W); s.setAttribute('height', tall); all.firstChild.append(s); };
    if (view) { c.insertAdjacentHTML('afterbegin', `<image width="${W}" height="${H}" href="${view.take(q, p, shade, 3)}"/>`); view.draw(q, p, shade); } put(c, 0, H); if (g) { put(g.cloneNode(true), H, gh); const k = chart.querySelector('.cds-key'); if (k) all.append(k.cloneNode(true)); }
    return pictureOf(app, 'crossings', [{ title: title.textContent, host: all }], kind);
  }
  return { render, file, zoom, fit, set: o => change({ ...V, ...o }), get view() { return V && { ...V }; }, get on() { return app.d && !bad() && !none(); }, get solid() { return !!view; }, get ready() { return coming; },
    /* Where a point of the route falls on the screen: z along it, x across it from the middle, d deep. */
    at(z, x = 0, d = 0) { const r = box.getBoundingClientRect(), a = p.at(z, x, d); return [r.left + a[0], r.top + a[1]]; } };
}
