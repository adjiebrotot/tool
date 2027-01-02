/* Cable Designer & Simulator: the page. One document (app.d), one result that belongs to it (app.res),
   and the panels, the drawing and the solver round them. */

import { h, limits, show } from './dom.js';
import { place, check } from './engine/build.js';
import { layers } from './engine/cable.js';
import { createStage, labelName, draw } from './stage.js';
import { withStand } from './stand.js';
import { Field, ticks } from './field.js';
import { createPalette, COMPONENTS } from './palette.js';
import { createInspector } from './inspector.js';
import { createResults } from './results.js';
import { createCableEditor, trap } from './cable-editor.js';
import { createOptimised, addOptimised, sameInputs, typing } from './optimised.js';
import { createCrossing } from './crossing-view.js';
import { lineChart } from './charts.js';
import { QUICKSTARTS, TEMPLATES, template } from './templates.js';
import { CROSS, PART_NAME } from './schema.js';
import * as M from './model.js';
import * as F from './project.js';
import { wire, linkOf, LINKED } from './agent.js';

const $ = id => document.getElementById(id), NS = 'cable-designer-simulator', phone = () => window.innerWidth <= 767;
const VIEWS = { lay: 'Layout', T: 'Thermal', B: 'Magnetic', E: 'Electric', X: 'Crossing' }, WANT = { T: 'the temperatures', B: 'the magnetic field', E: 'the electric field', J: 'the current in the metal', X: 'the temperature along the route' };
const OPT = { snap: 'auto', dims: true, grid: true, mesh: false, iso: 0, flow: false, flux: true, phase: 0, lin: false, ef: 'E', hour: null, zp: 1, lim: null };
const app = window.CDS = { d: M.blank(), P: [], sel: null, cable: null, multi: [], view: 'lay', res: null, field: null, findings: [], run: null, opt: { ...OPT }, failed: null, refit: false, due: false };

/* ---- Said in passing ---- */
function toast(msg, kind, act) { const t = h('div', { class: 'cds-toast' + (kind ? ' cds-toast-' + kind : '') }, h('span', { class: 'cds-toast-msg', text: msg }), act ? h('button', { type: 'button', class: 'btn-secondary', text: act[0], onclick: () => { t.remove(); act[1](); } }) : null), box = $('cdsToasts'); while (box.children.length > 2) box.firstChild.remove(); box.append(t); requestAnimationFrame(() => t.classList.add('show')); setTimeout(() => { t.classList.remove('show'); setTimeout(() => t.remove(), 300); }, act ? 7000 : 4200); }
app.toast = toast; app.crossed = () => app.d.crossings.length > 0 && (app.d.scene.type === 'buried' || app.d.scene.type === 'subsea'); limits.say = m => toast(m, 'warn');

/* ---- The document and its history ---- */
const undo = [], redo = [];
const push = (json, label) => { undo.push({ json, label }); if (undo.length > 150) undo.shift(); redo.length = 0; };
app.edit = (f, label) => { const was = JSON.stringify(app.d); f(app.d); if (JSON.stringify(app.d) === was) return false; push(was, label); app.refresh(); return true; };
app.live = d => { app.d = picks.carry(d); app.refresh(true); };
app.settle = (was, label) => { if (!sameInputs(app.d, was)) push(was, label); app.refresh(); };
function step(from, to) { const s = from.pop(); if (!s) return; to.push({ json: JSON.stringify(app.d), label: s.label }); app.d = JSON.parse(s.json); app.multi = app.multi.filter(known); if (editor.isOpen && !app.d.cables.some(c => c.id === editor.id)) editor.close(); app.refresh(); if (editor.isOpen) editor.render(); }
app.undo = () => step(undo, redo); app.redo = () => step(redo, undo);
const known = id => app.d.circuits.some(c => c.id === id) || app.d.parts.some(p => p.id === id) || app.d.crossings.some(x => x.id === id);
app.load = (raw, label, o = {}) => { const was = JSON.stringify(app.d); app.d = M.clean(raw); if (label) push(was, label); app.sel = null; app.cable = null; app.multi = []; app.failed = null; app.due = false; app.refit = true; picks.opened(); if (o.view) app.view = o.view; app.refresh(); };
/* fresh: the result belongs to the document as it stands. solved: and it is a study, which it is not where no cable passed. */
app.fresh = () => !!app.res && !app.stale; app.solved = () => app.fresh() && !app.res.out.none;
/* Everything that follows from the document. drag: only what must keep up with the pointer. landed: an estimate came in, and nobody is to lose what they type. */
app.refresh = (drag, landed) => {
  app.key = M.solveKey(app.d); app.stale = !!app.res && app.res.key !== app.key && !(app.res.also || []).includes(app.key); if (app.stale) app.failed = null; picks.sync(); const d = app.d; app.P = place(d); app.findings = [...check(d, app.P), ...picks.findings()];
  if (app.run && app.run.key !== app.key) stop(true); if (app.sel && !known(app.sel.id)) { app.sel = null; app.cable = null; } if (app.cable && !app.P.some(k => k.id === app.cable)) app.cable = null;
  if (app.refit) { app.refit = false; stage.fit(); } syncTabs(); stage.render(); ask(); if (!(landed && typing($('cdsSideBody')))) inspector.render(); if (editor.isOpen && landed) editor.landed(); if (app.view === 'X') { cross.render(); canZoom(); } if (drag) return;
  palette.render(); if (tab === 'res') results.render(); $('cdsUndo').disabled = !undo.length; $('cdsRedo').disabled = !redo.length; $('cdsUndo').title = undo.length ? 'Undo: ' + undo[undo.length - 1].label + ' (Ctrl+Z)' : 'Undo (Ctrl+Z)'; $('cdsRedo').title = redo.length ? 'Redo: ' + redo[redo.length - 1].label + ' (Ctrl+Y)' : 'Redo (Ctrl+Y)';
  const n = app.findings.filter(f => f.sev === 'e').length, b = $('cdsErrCount'), any = !!app.P.length; b.hidden = !n || !any; b.textContent = n; bar(); save();
};

/* ---- What is picked ---- */
app.select = (hit, o = {}) => { app.multi = []; app.sel = hit ? { kind: hit.kind, id: hit.id } : null; app.cable = null; stage.render(); picks.card(); if (hit && !o.stay && tab !== 'res') setTab('props', true); else inspector.render(); if (tab === 'res') results.render(); if (app.view === 'X') cross.render(); };
app.enter = (kid, quiet) => { const k = app.P.find(q => q.id === kid); if (!k) return; app.multi = []; app.sel = { kind: 'circuit', id: app.d.circuits[k.ci].id }; app.cable = kid; stage.render(); picks.card(); if (!quiet) { if (tab !== 'res') setTab('props', true); else results.render(); } };
app.toggleMulti = id => { const l = app.multi.length ? [...app.multi] : app.sel ? [app.sel.id] : []; app.setMulti(l.includes(id) ? l.filter(q => q !== id) : [...l, id]); };
app.setMulti = ids => { if (ids.length < 2) { const id = ids[0], kind = app.d.circuits.some(c => c.id === id) ? 'circuit' : app.d.parts.some(p => p.id === id) ? 'part' : 'crossing'; app.select(id ? { kind, id } : null); return; } app.multi = ids; app.sel = null; app.cable = null; stage.render(); setTab('props', true); };
const picked = () => app.multi.length ? app.multi : app.sel ? [app.sel.id] : [];
app.remove = () => {
  const ids = picked(); if (!ids.length) return; const one = app.cable && app.sel && app.d.circuits.find(c => c.id === app.sel.id && c.form === 'custom' && c.pos && c.pos.length > 1);
  if (one) { const n = +app.cable.split('.').pop() - 1; app.edit(d => { const c = d.circuits.find(q => q.id === one.id); c.pos.splice(n, 1); M.tidyPos(d, c); }, 'Remove a cable'); return; }
  app.edit(d => { d.circuits = d.circuits.filter(c => !ids.includes(c.id)); d.parts = d.parts.filter(p => !ids.includes(p.id)); d.crossings = d.crossings.filter(x => !ids.includes(x.id)); }, 'Delete'); app.select(null, { stay: true });
};
app.duplicate = () => {
  const ids = picked(); if (!ids.length) return; const got = [], b = [Infinity, -Infinity]; app.P.forEach(k => { if (ids.includes(app.d.circuits[k.ci].id)) { b[0] = Math.min(b[0], k.x - k.De / 2); b[1] = Math.max(b[1], k.x + k.De / 2); } }); app.d.parts.forEach(p => { if (ids.includes(p.id)) { const w = Math.max(p.w || 0, (p.do || p.dia || 100) / 1000) / 2; b[0] = Math.min(b[0], p.x - w); b[1] = Math.max(b[1], p.x + w); } }); const dx = Math.ceil((b[1] - b[0] + 0.2) * 20) / 20 || 0.5;
  app.edit(d => { for (const id of ids) { const c = d.circuits.find(q => q.id === id), p = d.parts.find(q => q.id === id), x = d.crossings.find(q => q.id === id); if (c) { const n = { ...M.clone(c), id: M.newId(d, 'c'), name: M.nextName(d.circuits, c.name.replace(/ \d+$/, '')) }; M.shift(n, dx, 0); d.circuits.push(n); got.push(n.id); } if (p) { const n = { ...M.clone(p), id: M.newId(d, 'p'), name: M.nextName(d.parts, p.name.replace(/ \d+$/, '')), x: +(p.x + dx).toFixed(4) }; if (n.pts) n.pts = n.pts.map(q => [q[0] + dx, q[1]]); d.parts.push(n); got.push(n.id); } if (x) { const n = { ...M.clone(x), id: M.newId(d, 'x'), name: M.nextName(d.crossings, x.name.replace(/ \d+$/, '')), z: x.z + 3 }; d.crossings.push(n); got.push(n.id); } } }, 'Duplicate'); app.setMulti(got);
};
app.group = () => { const ids = app.multi.filter(id => app.d.circuits.some(c => c.id === id)); let why = null; app.edit(d => { why = M.groupCircuits(d, ids); }, 'Group'); if (why) toast(why, 'warn'); else { const c = app.d.circuits.find(q => ids.includes(q.id)); app.select({ kind: 'circuit', id: c.id }); } };
app.ungroup = () => { if (!app.sel || app.sel.kind !== 'circuit') return; let r = null; const id = app.sel.id; app.edit(d => { r = M.ungroup(d, id); }, 'Ungroup'); if (typeof r === 'string') toast(r, 'warn'); else if (r) app.setMulti(r); };
/* The cables of a design changed in number or system: the circuits laid with it follow. */
app.recheck = (d, id, old) => { for (const c of d.circuits) if (c.cable === id) { const z = { ...d, cables: [...d.cables.filter(q => q.id !== id), { ...old, id: '_old' }, d.cables.find(q => q.id === id)] }; c.cable = '_old'; M.recable(z, c, id); } };
function nudge(dx, dy, far) { const ids = picked(); if (!ids.length) return false; const s = far ? 0.1 : 0.01; app.edit(d => { if (app.cable) { const c = d.circuits.find(q => q.id === app.sel.id), n = +app.cable.split('.').pop() - 1; M.free(d, c); if (c.pos && c.pos[n]) { c.pos[n].x = +(c.pos[n].x + dx * s).toFixed(4); c.pos[n].d = +(c.pos[n].d + dy * s).toFixed(4); } else M.shift(c, dx * s, dy * s); return; } for (const id of ids) { const c = d.circuits.find(q => q.id === id), p = d.parts.find(q => q.id === id), x = d.crossings.find(q => q.id === id); if (c) M.shift(c, dx * s, dy * s); if (p) { p.x = +(p.x + dx * s).toFixed(4); p.d = +(p.d + dy * s).toFixed(4); if (p.pts) p.pts = p.pts.map(q => [q[0] + dx * s, q[1] - dy * s]); } if (x) x.d = Math.max(0.05, +(x.d + dy * s).toFixed(3)); } }, 'Move'); return true; }

/* ---- Laying things ---- */
const ensure = app.ensure = (d, tpl) => { const c = M.clean({ cables: [template(tpl)] }).cables[0], same = d.cables.find(q => q.tpl === tpl && JSON.stringify({ ...q, id: 0, name: 0 }) === JSON.stringify({ ...c, id: 0, name: 0 })); if (same) return same.id; c.id = M.newId(d, 'k'); d.cables.push(c); return c.id; };
/* What laying a thing does to a document, the same for the drop and for its ghost. cable: the id of one, { tpl } or { opt } for a new Optimised cable. at: null puts it where there is room. Each returns what it added. */
app.circuitPut = (cable, form) => (d, at) => {
  const k = cable.tpl ? ensure(d, cable.tpl) : cable.opt ? addOptimised(d) : cable, cab = d.cables.find(c => c.id === k), De = layers(cab).De, multi = cab.cores > 1, dc = cab.sys === 'dc', s = Math.max(250, Math.ceil((De + 100) / 50) * 50), wide = multi || form === 'one' ? De / 1000 : form === 'flat' || !form ? 2 * s / 1000 : 2 * De / 1000; let [x, y] = at || M.spare(d, wide);
  const c = { ...M.clone(EMPTY), id: M.newId(d, 'c'), name: M.nextName(d.circuits, 'Circuit'), cable: k, form: multi ? 'flat' : form === 'one' ? 'custom' : dc && form === 'tre' ? 'touch' : form || 'flat', s, x, d: y, bond: multi && !dc ? 'both' : 'single' }; if (c.form === 'custom') { c.pos = [{ x, d: y, ph: 0 }]; c.poles = 1; } if (cab.opt) c.load.mode = 'cur';
  if (at && c.form === 'flat' && !multi) { const b = d.parts.find(p => p.type === 'bank' && Math.abs(p.x - x) < p.w / 2 && Math.abs(p.d - y) < p.h / 2), n = dc ? 2 : 3; if (b && b.cols >= n) { const r = Math.max(0, Math.min(b.rows - 1, Math.round((y - b.d) / b.py + (b.rows - 1) / 2))), i = Math.max(0, Math.min(b.cols - n, Math.round((x - b.x) / b.px + (b.cols - 1) / 2 - (n - 1) / 2))); c.s = b.px * 1000; c.x = +(b.x + (i + (n - 1) / 2 - (b.cols - 1) / 2) * b.px).toFixed(4); c.d = +(b.d + (r - (b.rows - 1) / 2) * b.py).toFixed(4); } }
  d.circuits.push(c); return { kind: 'circuit', id: c.id };
};
app.addCircuit = (cable, form, at) => { let id = null; app.edit(d => { id = app.circuitPut(cable, form)(d, at).id; if (d.circuits.length === 1 && !d.parts.length) app.refit = true; }, 'Lay a circuit'); app.select({ kind: 'circuit', id }); const k = app.P.find(q => app.d.circuits[q.ci].id === id); if (k) stage.showAt(k.x, k.d); if (app.view === 'X') setView('lay'); };
const EMPTY = M.clean({ cables: [{}], circuits: [{ cable: 'k1' }] }).circuits[0];
/* A component, round the picked circuit where that is what it is for. */
app.partPut = make => (d, at) => {
  const d0 = app.d, s = d0.scene, own = app.sel && app.sel.kind === 'circuit' ? app.P.filter(k => d0.circuits[k.ci].id === app.sel.id) : app.P, box = own.length ? [Math.min(...own.map(k => k.x0 - k.De / 2)), Math.max(...own.map(k => k.x0 + k.De / 2)), Math.min(...own.map(k => k.d0 - k.De / 2)), Math.max(...own.map(k => k.d0 + k.De / 2))] : null;
  if (make.crossing) { const cab = d.circuits[0]?.cable || d.cables[0]?.id || null, md = own.length ? own.reduce((a, k) => a + k.d, 0) / own.length : 1, x = { name: M.nextName(d.crossings, 'Crossing'), ...M.clone(CROSS), id: M.newId(d, 'x'), cable: cab, kind: cab ? 'circuit' : 'pipe', d: at ? Math.max(0.05, +at[1].toFixed(2)) : +(md > 0.75 ? md - 0.5 : md + 0.6).toFixed(2) }; if (cab) { x.s0 = Math.max(250, Math.ceil(layers(d.cables.find(c => c.id === cab)).De + 50)); } d.crossings.push(x); return { kind: 'crossing', id: x.id }; }
  const id = M.newId(d, 'p'), p = M.clean({ parts: [{ ...make, id }] }).parts[0]; p.name = M.nextName(d.parts, make.name || PART_NAME[make.type]); let xy = at;
  if (!xy && box) { const cx = (box[0] + box[1]) / 2, cy = (box[2] + box[3]) / 2, w = box[1] - box[0], hh = box[3] - box[2], up = v => Math.ceil(v * 20) / 20; if (p.type === 'fill') { p.w = up(w + 0.3); p.h = up(hh + 0.3); xy = [cx, cy]; } else if (p.type === 'trough' || make.name === 'Raceway') { p.w = up(w + 0.2); p.h = up(hh + 0.15); xy = [cx, cy]; } else if (make.name === 'Steel casing' && Math.hypot(w, hh) < 1.2) { p.di = Math.ceil((Math.hypot(w, hh) * 1000 + 60) / 10) * 10; p.do = p.di + 24; xy = [cx, cy]; } else if (make.name === 'Shield plate' || p.type === 'plate') { p.w = up(Math.max(1, w + 0.6)); xy = [cx, box[2] - 0.2]; } else if (p.type === 'duct' && own.length && app.sel && !d.parts.some(q => q.type === 'duct')) { p.di = Math.ceil(own[0].De * 1500 / 10) * 10; p.do = Math.round(p.di * 1.07); for (const k of own) d.parts.push({ ...M.clone(p), id: M.newId(d, 'p'), name: M.nextName(d.parts, 'Duct'), x: +k.x0.toFixed(4), d: +k.d0.toFixed(4) }); return { kind: 'part', id: d.parts[d.parts.length - 1].id }; } else if (p.type === 'ecc') xy = [box[0] - 0.12, cy]; else if (p.type === 'probe') xy = [cx, s.type === 'air' ? box[2] - 0.3 : box[2] - 0.15]; else if (p.type === 'line') { p.w = up(w + 1); xy = [cx, box[2] - 0.15]; } }
  xy ||= M.spare(d, Math.max(p.w || 0, (p.do || p.dia || 100) / 1000)); if (p.type === 'heat' && !at && box) xy = [box[1] + 0.4 + p.dia / 2000 + p.ins / 1000, (box[2] + box[3]) / 2]; p.x = +xy[0].toFixed(3); p.d = +xy[1].toFixed(3);
  if (s.type === 'buried' && !at) { const top = (p.type === 'bank' || p.type === 'fill' || p.type === 'trough' || p.type === 'plate' && p.shape !== 'plate' ? p.h / 2 + (p.cover || 0) + (p.type === 'plate' ? p.t / 1000 : 0) : p.type === 'duct' ? p.do / 2000 : p.type === 'heat' ? p.dia / 2000 + p.ins / 1000 : 0) + 0.05; if (p.d > 0 && p.d < top) p.d = Math.ceil(top * 20) / 20; } d.parts.push(p); return { kind: 'part', id };
};
app.addPart = (make, at) => {
  let hit = null; app.edit(d => { hit = app.partPut(make)(d, at); }, 'Add'); if (hit) { app.select(hit); if (hit.kind === 'crossing') { if (app.view !== 'X') toast('Added. Its angle and place along the route are in the Crossing view.', '', ['Open', () => setView('X')]); else cross.render(); } else { const p = app.d.parts.find(q => q.id === hit.id); if (app.view === 'X') setView('lay'); stage.showAt(p.x, p.d); } }
};
/* Something carried in from the left, drawn where it would land: put is what laying it does. */
let carried = null;
function ghostOf(put, at) { if (carried && carried.put === put && carried.at[0] === at[0] && carried.at[1] === at[1]) return carried.g; const d = M.clone(app.d), { id } = put(d, at), one = l => l.filter(q => q.id === id), P = place(d).filter(k => d.circuits[k.ci].id === id); carried = { put, at, g: { d: { ...d, parts: one(d.parts), crossings: one(d.crossings) }, P, id } }; return carried.g; }
/* The pointer over the drawing with it. Returns where it lands there; drop: it was let go. */
app.overStage = (e, put, drop) => { const host = $('cdsStage'); if (!e) { host.classList.remove('is-drop'); stage.ghost(carried = null); return null; } const t = document.elementFromPoint(e.clientX, e.clientY), on = !!t && (host.contains(t) || t === host || $('cdsCross').contains(t)); host.classList.toggle('is-drop', on && !drop); if (!on) { stage.ghost(null); return null; } const [x, z] = stage.world(e), st = app.snapStep(stage.V.s), at = st > 0 ? [Math.round(x / st) * st, Math.round(z / st) * st].map(v => +v.toFixed(5)) : [x, z]; if (!drop) stage.ghost(app.view === 'X' ? null : ghostOf(put, at)); return at; };
app.newCable = () => { let id = null; app.edit(d => { const c = M.clean({ cables: [{ ...template('hv132-630cu'), tpl: null, name: M.nextName(d.cables, 'Cable') }] }).cables[0]; c.id = id = M.newId(d, 'k'); d.cables.push(c); }, 'New cable'); editor.tab = 'con'; editor.open(id); };
app.copyCable = id => { let n = null; app.edit(d => { const c = d.cables.find(q => q.id === id), k = { ...M.clone(c), id: n = M.newId(d, 'k'), name: M.nextName(d.cables, c.name + ', copy'), tpl: null }; d.cables.push(k); }, 'Duplicate the cable'); editor.open(n); };
app.dropCable = id => app.edit(d => { d.cables = d.cables.filter(c => c.id !== id); }, 'Delete the cable');
app.editCable = (id, at) => editor.open(id, at);
app.snapStep = s => { const v = app.opt.snap; if (v !== 'auto') return +v; for (const q of [0.005, 0.01, 0.05, 0.1, 0.25, 0.5, 1, 5]) if (q * s >= 7) return q; return 10; };

/* ---- The run ---- */
let worker = null, runs = 0;
function boot() { if (worker) return worker; worker = new Worker(new URL('./engine/worker.js', import.meta.url), { type: 'module' }); worker.onmessage = ({ data }) => heard(data); worker.onerror = e => { e.preventDefault(); worker = null; if (app.run) { app.run = null; app.failed = 'The solver could not start in this browser.'; ask(); bar(); } }; return worker; }
function stop(quiet) { if (!app.run) return; app.run = null; if (worker) { worker.terminate(); worker = null; } if (!quiet) toast('Stopped.'); ask(); bar(); }
app.stop = stop;
app.simulate = () => {
  if (app.run) return; const bad = app.findings.filter(f => f.sev === 'e'), stay = app.due === 'stay'; app.failed = null; app.due = false; if (bad.length) { app.blocked = true; ask(); if (app.view === 'lay' && !phone()) setTab('sim', true); bar(); return; }
  if (app.view === 'lay' && !stay) setView('T'); if (phone()) fold($('cdsSide'), $('cdsSideToggle'), true); app.run = { id: ++runs, key: app.key, at: performance.now(), frac: 0.02, text: app.picking() ? 'Choosing the cable' : 'Making the mesh' }; boot().postMessage({ id: app.run.id, doc: app.d }); ask(); bar();
};
function heard(m) {
  const r = app.run; if (!r || m.id !== r.id) return;
  if (m.step) { const T = { pick: ['Choosing the cable, solve ' + m.n, 0.05 + 0.15 * (1 - 1 / (1 + (m.n || 0) * 0.35))], mesh: ['Making the mesh', 0.05], solve: ['Solving, pass ' + m.n, 0.2 + 0.6 * (1 - 1 / (1 + (m.n || 0) * 0.35))], fields: ['Drawing the fields', 0.85], day: ['Following the day', 0.9], emer: ['Following the overload', 0.9], sup: [`Solving support ${m.n} of ${m.last}`, 0.85 * (m.n || 0) / (m.last || 1)] }[m.step]; if (T) { r.text = T[0]; r.frac = T[1]; ask(); } return; }
  app.run = null; if (m.error) { app.failed = m.findings ? 'The layout has to change first.' : m.plain ? m.error : 'This layout could not be solved: ' + m.error; app.failIds = m.ids || null; if (m.findings) app.findings = m.findings; ask(); bar(); return; }
  app.res = { key: r.key, out: m.done }; app.field = m.done.none ? null : new Field(m.done); app.stale = app.res.key !== app.key; app.opt.hour = m.done.day ? 18 : null; app.blocked = false; if (!phone() || tab === 'sim') setTab('res', true); app.refresh(); if (editor.isOpen) editor.landed(); ask(); bar(); if (m.done.none) status(); app.took = (performance.now() - r.at) / 1000; document.dispatchEvent(new CustomEvent('cds:done'));
}
app.hotIndex = () => { const k = app.res && app.res.out.rep?.cables; if (!k) return 0; let b = 0; k.forEach((q, i) => { if (q.on && q.Tc > k[b].Tc) b = i; }); return b; };
app.findingRow = f => h('button', { type: 'button', class: 'cds-find' + (f.sev === 'e' ? ' is-stop' : ''), text: f.msg, onclick: () => app.goTo(f.ids) });
app.goTo = ids => { const id = (ids || []).map(i => i.includes('.') && !known(i) ? i.split('.')[0] : i), own = [...new Set(id)].filter(known); if (own.length > 1) app.setMulti(own); else if (own.length) app.setMulti(own); else if (ids && ids[0] === 'scene') setTab('scene'); else if (ids && ids[0] === 'study') setTab('sim'); else if (app.d.cables.some(c => c.id === ids?.[0])) { editor.open(ids[0]); return; } if (app.view === 'X') setView('lay'); };

/* The card over a view with nothing to show: what to press, how far it is, or what stops it. */
const askBox = $('cdsAsk'); let askKey = '';
function ask() {
  const v = app.view, bad = app.findings.filter(f => f.sev === 'e'), empty = !app.P.length, r = app.run, want = WANT[v === 'E' && app.opt.ef === 'J' ? 'J' : v], over = v !== 'lay' && !(v === 'X' && (!app.d.crossings.length || app.d.scene.type === 'air' || app.d.scene.type === 'tunnel'));
  const show1 = r ? 'run' : app.failed ? 'fail' : app.blocked && bad.length && !empty ? 'bad' : over && !app.fresh() ? (empty ? 'empty' : 'press') : over && app.res.out.none ? 'none' : empty && v === 'lay' ? 'empty' : '';
  const key = show1 + v + app.stale + (r ? r.text : '') + (app.failed || '') + (show1 === 'bad' ? bad.map(b => b.msg).join() : ''); if (key === askKey) { if (r) askBox.querySelector('i').style.width = r.frac * 100 + '%'; picks.card(); return; } askKey = key; askBox.hidden = !show1; picks.card(); if (!show1) return;
  const go = (t, f, c) => h('button', { type: 'button', class: c || 'btn-primary', onclick: f }, t), T = t => h('div', { class: 'cds-ask-t', text: t }), P = t => h('div', { class: 'cds-ask-s', text: t });
  askBox.replaceChildren(...(show1 === 'run' ? [T(r.text + '…'), h('div', { class: 'cds-bar' }, h('i', { style: 'width:' + r.frac * 100 + '%' })), go('Cancel', () => stop(), 'btn-secondary')]
    : show1 === 'press' ? [T(app.stale ? 'The layout changed' : 'Press Simulate to see ' + want), app.stale ? P('Press Simulate to update ' + want + '.') : null, go('▶ Simulate', app.simulate)]
    : show1 === 'none' ? [T('No cable passes'), go('Open the limits', () => app.editCable(app.res.out.opt.find(p => !p.pick).id, 'must'))]
    : show1 === 'empty' ? [T('Nothing laid yet'), P('Take a cable from the left, or start from a ready layout.'), go('Quick start', () => app.openStart())]
    : show1 === 'fail' ? [T(app.failed), app.failIds ? go('Change its load', () => { app.goTo(app.failIds); setTab('props', true); }) : go('Try again', app.simulate)] : [T('Fix this before a run'), h('ul', null, bad.slice(0, 6).map(f => h('li', null, app.findingRow(f)))), bad.length > 6 ? P('And ' + (bad.length - 6) + ' more, under Simulation.') : null]).filter(Boolean));
}

/* ---- Views ---- */
/* Losses was a view of its own (J) until it joined Electric: work saved on it still opens there. */
const viewOf = v => { if (v !== 'J') return v; app.opt.ef = 'J'; return 'E'; };
/* The buttons move the view that is open. With nothing that crosses, Crossing has none to move. */
const zoomBy = f => app.view === 'X' ? cross.zoom(f) : stage.zoom(f), canZoom = () => { for (const id of ['cdsZoomIn', 'cdsZoomOut', 'cdsFit']) $(id).disabled = app.view === 'X' && !cross.on; };
function setView(v) { v = viewOf(v); if (!VIEWS[v]) return; app.view = v; for (const b of document.querySelectorAll('#cdsViews .seg-btn')) { const on = b.dataset.view === v; b.classList.toggle('active', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); } $('cdsCross').hidden = v !== 'X'; bar(); ask(); stage.render(); if (v === 'X') cross.render(); canZoom(); if (tab === 'props' && app.sel && app.sel.kind === 'part') inspector.render(); save(); }
app.setView = setView;
const kindOf = () => app.view === 'E' ? app.opt.ef : app.view, onField = () => ['T', 'B', 'E'].includes(app.view) && app.solved();
/* The temperature the soil dries out at, when some of it did. */
const dryAt = () => { const s = app.d.scene; return s.dry && (s.type === 'buried' || s.type === 'tunnel') && app.field.dryLine(s.tCrit).length ? s.tCrit : null; };
app.drawOpts = () => {
  const o = app.opt, f = onField(), k = f ? kindOf() : null, R = f ? app.res.out : null, day = f && app.view === 'T' && R.day, hr = day ? o.hour : null;
  const T = i => { if (!day) return R.rep.cables[i].Tc; const q = R.day.T.filter(z => z.i === i), j = hr / 24 * R.day.NT % R.day.NT, a = Math.floor(j); return Math.max(...q.map(z => z.T[a] + (j - a) * (z.T[(a + 1) % R.day.NT] - z.T[a]))); };
  return { field: k, dry: f && app.view === 'T' && !day && dryAt(), sel: app.sel && app.sel.id, multi: app.multi, cable: app.cable, dims: app.view === 'lay' && o.dims, grid: app.view === 'lay' && o.grid, mesh: f && o.mesh, arrows: app.view === 'T' && o.flow, paint: { contours: true, lines: app.view === 'T' ? o.iso : 0, flux: app.view === 'B' && o.flux ? o.phase * Math.PI / 180 : null, linear: o.lin, hour: hr }, label: (c, i) => { const n = labelName(app.d, c); if (!f || !app.d.circuits[c.ci].on) return n; if (app.view === 'T') return [n, show(T(i), 1) + ' °C']; if (k === 'J') return [n, show(R.rep.cables[i].W - R.rep.cables[i].Wd, 1) + ' W/m']; if (app.view === 'E') return R.el[i].max ? [n, show(R.el[i].max, 2) + ' kV/mm'] : n; return [n, show(R.rep.cables[i].I, 0) + ' A']; } };
};
app.optChanged = () => { stage.render(); save(); };
/* The bar of a view: only what that view has. */
let barKey = '';
function bar() {
  const o = app.opt, v = app.view, f = onField(), key = [v, f, JSON.stringify(o), !!app.run, f && !!app.res.out.day].join(); const sb = $('cdsSim'), old = app.stale && !app.run; sb.disabled = !!app.run; sb.classList.toggle('is-done', app.fresh()); sb.classList.toggle('needs-run', old || !!app.due && !app.run); $('cdsStale').hidden = !old; sb.querySelector('.cds-sim-word').textContent = app.run ? 'Solving' : app.fresh() ? 'Back to results' : 'Simulate'; for (const b of document.querySelectorAll('[data-needs-run]')) b.disabled = !app.solved(); if (app.report) app.report.sync(); for (const b of document.querySelectorAll('[data-export="png"], [data-export="svg"]')) b.disabled = v === 'X' && !app.crossed();
  if (key === barKey || document.activeElement && $('cdsViewbar').contains(document.activeElement) && document.activeElement.type === 'range') return; barKey = key;
  const sw = (k, t, tip) => h('label', { class: 'cds-roofs', title: tip || null }, h('span', { text: t }), h('span', { class: 'toggle-switch' }, (() => { const i = h('input', { type: 'checkbox', 'aria-label': t, 'data-opt': k }); i.checked = !!o[k]; i.addEventListener('change', () => { o[k] = i.checked; app.optChanged(); }); return i; })(), h('span', { class: 'toggle-track' }, h('span', { class: 'toggle-knob' }))));
  const pick = (k, t, l, tip) => { const s = h('select', { class: 'sel-sm', 'aria-label': t, 'data-opt': k }, l.map(([a, b]) => h('option', { value: a, text: b }))); s.value = String(o[k]); s.addEventListener('change', () => { o[k] = k === 'snap' && s.value === 'auto' ? 'auto' : +s.value; app.optChanged(); }); return h('label', { class: 'cds-snap', title: tip || null }, h('span', { text: t }), s); };
  const slide = (k, t, max, st, txt) => { const n = h('span', { class: 'cds-vb-num', text: txt(o[k]) }), i = h('input', { type: 'range', min: 0, max, step: st, value: o[k] ?? 0, 'aria-label': t, 'data-opt': k }); i.addEventListener('input', () => { o[k] = +i.value; n.textContent = txt(o[k]); app.optChanged(); }); return h('label', { class: 'cds-snap' }, h('span', { text: t }), i, n); };
  const two = (k, l, lab) => h('div', { class: 'seg-group', role: 'group', 'aria-label': lab, 'data-seg-fit': 'off' }, l.map(([a, b, tip]) => h('button', { type: 'button', class: 'seg-btn' + (o[k] === a ? ' active' : ''), title: tip || null, 'data-val': String(a), 'aria-pressed': o[k] === a ? 'true' : 'false', text: b, onclick: () => { o[k] = a; barKey = ''; bar(); app.optChanged(); } })));
  const L = v === 'lay' ? [pick('snap', 'Snap', [['auto', 'Auto'], ['0', 'Off'], ['0.005', '5 mm'], ['0.01', '10 mm'], ['0.05', '50 mm'], ['0.1', '100 mm'], ['0.25', '250 mm'], ['0.5', '500 mm']], 'Alt: no snap'), sw('grid', 'Grid'), sw('dims', 'Dimensions')]
    : !f ? [] : v === 'T' ? [pick('iso', 'Isotherms', [['0', 'Auto'], ['1', '1 °C'], ['2', '2 °C'], ['5', '5 °C'], ['10', '10 °C']]), sw('flow', 'Heat flow'), sw('mesh', 'Mesh'), app.res.out.day ? slide('hour', 'Hour', 24, 0.25, t => String(Math.floor(t) % 24).padStart(2, '0') + ':' + String(Math.round(t % 1 * 60)).padStart(2, '0')) : null]
    : v === 'B' ? [sw('flux', 'Flux lines'), app.res.out.f.ar && o.flux !== undefined ? slide('phase', 'Phase', 360, 5, t => t + '°') : null, two('lin', [[false, 'Log'], [true, 'Linear']], 'Colour scale'), sw('mesh', 'Mesh')]
    : v === 'E' ? [two('ef', [['E', 'Field'], ['V', 'Voltage'], ['J', 'Losses', 'Current density in the metal']], 'What to show'), sw('mesh', 'Mesh')] : [];
  $('cdsViewbar').replaceChildren(...L.filter(Boolean)); $('cdsViewbar').hidden = !L.length; fitBar();
}

/* ---- The scale and the reading ---- */
let legKey = '';
app.onDraw = (V, last) => {
  const e = $('cdsLegend'); if (!last) { e.hidden = true; legKey = ''; return; } const sc = last.sc, night = !document.body.classList.contains('light'), dry = sc.kind === 'T' && !app.res.out.day ? dryAt() : null, key = JSON.stringify(sc) + night + dry; e.hidden = false; const i = stage.insets(); e.style.left = i[0] + 'px'; if (key === legKey) return; legKey = key;
  const T = ticks(sc); e.replaceChildren(h('div', { class: 'cds-legend-t' }, sc.title, h('span', { text: sc.unit + (sc.kind === 'B' || sc.kind === 'J' ? ' rms' : '') })), h('div', { class: 'cds-legend-b' }, app.field.colours(sc, night).map(c => h('i', { style: `background:rgb(${c.map(Math.round).join(',')})` }))), h('div', { class: 'cds-legend-n' }, T.map(([t, l], j) => h('span', { class: t > 0.96 ? 'is-end' : null, style: `left:${(t * 100).toFixed(1)}%`, text: l }))), ...(dry ? [h('div', { class: 'cds-legend-d', text: `Dry soil, over ${dry} °C` })] : []));
};
let hov = 0, at = null;
app.onHover = (x, z) => { at = x === null || x === undefined ? null : [x, z]; if (!hov) hov = requestAnimationFrame(() => { hov = 0; status(); }); };
function status() {
  const s = $('cdsStatus'); if (app.view === 'X') { s.textContent = ''; return; } const run = app.solved() ? `${app.res.out.nodes.toLocaleString('en-US')} nodes, ${(app.res.out.ms / 1000).toFixed(1)} s` : ''; if (!at) { s.textContent = run; return; } const [x, z] = at, air = app.d.scene.type === 'air', pos = `x ${x.toFixed(3)} m · ${z < 0 || air ? 'height' : 'depth'} ${Math.abs(z).toFixed(3)} m`; let v = '';
  if (onField() && !stage.busy) { const p = app.field.find(x, -z); if (p) { const k = kindOf(), n = app.field.read(k, p, app.view === 'T' && app.res.out.day ? app.opt.hour : null), u = { T: ['°C', 1], B: ['µT', 2], E: ['kV/mm', 2], V: ['kV', 1], J: ['A/mm²', 3] }[k]; v = (n === null ? '' : ' · ' + (Math.abs(n) >= 1000 ? Math.round(n).toLocaleString('en-US') : n.toFixed(u[1])) + ' ' + u[0]) + (p.reg && p.reg.name ? ' · ' + p.reg.name : ''); } } s.textContent = pos + v;
}
/* What a probe reads, in its Properties. */
app.probe = c => {
  if (!app.solved()) return h('div', { class: 'cds-empty', text: app.fresh() ? 'No cable passes, so there is no reading.' : 'Press Simulate for a reading.' }); const hr = app.res.out.day ? app.opt.hour : null, G = (...k) => h('div', { class: 'field-group' }, h('div', { class: 'group-title', text: 'Reading' }), ...k);
  if (c.type === 'probe') { const p = app.field.find(c.x, -c.d), r = [['Temperature', 'T', '°C', 1], ['Flux density', 'B', 'µT', 2], ['Electric field', 'E', 'kV/mm', 3], ['Current density', 'J', 'A/mm²', 3]].map(([n, k, u, dp]) => [n, app.field.read(k, p, k === 'T' ? hr : null), u, dp]).filter(q => q[1] !== null); return G(h('table', { class: 'cds-t' }, h('tbody', null, r.map(([n, v, u, dp]) => h('tr', null, h('td', { text: n }), h('td', { text: show(v, dp) + ' ' + u }))), p && p.reg ? h('tr', null, h('td', { text: 'In' }), h('td', { text: p.reg.name })) : null))); }
  const a = c.ang * Math.PI / 180, dx = Math.cos(a) * c.w / 2, dz = Math.sin(a) * c.w / 2, one = (k, n, u, dp) => { const q = app.field.line(k, c.x - dx, -(c.d - dz), c.x + dx, -(c.d + dz), 201, k === 'T' ? hr : null); return lineChart({ x: 'Along the line, m', y: `${n}, ${u}`, series: [{ name: n, x: q.s, y: q.v.map(v => v ?? NaN) }], h: 160, zero: k !== 'T', fx: v => v.toFixed(3) + ' m', fy: v => show(v, dp) + ' ' + u }); }; return G(one('T', 'Temperature', '°C', 1), one('B', 'Flux density', 'µT', 2));
};

/* ---- The parts of the page ---- */
const stage = app.stage = createStage(app, $('cdsStage')), palette = createPalette(app, $('cdsPalList'), $('cdsPartList'), $('cdsPalSearch')), inspector = createInspector(app, { props: $('tab-props'), scene: $('tab-scene'), sim: $('cdsStudy') }), results = createResults(app, $('tab-res')), editor = app.editor = createCableEditor(app, $('cdsCable'), $('cdsCableDlg')), cross = app.cross = createCrossing(app, $('cdsCross')), picks = createOptimised(app, { box: $('cdsOpt'), over: $('cdsAsk'), push, shown: () => { palette.render(); if (editor.isOpen) editor.landed(); save(); } });
let tab = 'props'; const tabTop = {}; app.tab = () => tab;
/* The Simulation tab holds two panels: the study until it is solved, then the answer. The tab keeps its name throughout. setup: the study opened again over an answer that still holds. */
let setup = false; const simTab = document.querySelector('#cdsSide .ctrl-tab[data-tab="sim"]'), simPanel = () => app.fresh() && !setup ? 'res' : 'sim';
function syncTabs() {
  if (app.fresh() && tab === 'sim' && $('tab-sim').contains(document.activeElement)) setup = true;   // a setting put back: the panel stays under the hand
  const on = simPanel(); simTab.setAttribute('aria-controls', 'tab-' + on); if (tab === on || tab !== 'sim' && tab !== 'res') return;
  if ($('tab-' + tab).contains(document.activeElement)) simTab.focus(); showTab(on);
}
function showTab(k) { if (k !== tab) tabTop[tab] = $('cdsSideBody').scrollTop; const back = k !== tab; tab = k; for (const t of document.querySelectorAll('#cdsSide .ctrl-tab')) { const on = t.dataset.tab === (k === 'res' ? 'sim' : k); t.classList.toggle('active', on); t.setAttribute('aria-selected', on ? 'true' : 'false'); } for (const p of document.querySelectorAll('#cdsSideBody > .ctrl-panel')) p.classList.toggle('active', p.id === 'tab-' + k); if (k === 'res') results.render(); else inspector.render(true); if (back) $('cdsSideBody').scrollTop = tabTop[k] || 0; }
function setTab(k, soft) { if (k === 'res' && !app.fresh()) k = 'sim'; setup = k === 'sim' && app.fresh(); if ($('cdsSide').classList.contains('is-folded') && !(soft && phone())) fold($('cdsSide'), $('cdsSideToggle'), false); showTab(k); syncTabs(); }
app.setTab = setTab; for (const t of document.querySelectorAll('#cdsSide .ctrl-tab')) t.addEventListener('click', () => setTab(t === simTab ? simPanel() : t.dataset.tab));
for (const t of document.querySelectorAll('#cdsPalette .ctrl-tab')) t.addEventListener('click', () => { for (const q of document.querySelectorAll('#cdsPalette .ctrl-tab')) { q.classList.toggle('active', q === t); q.setAttribute('aria-selected', q === t ? 'true' : 'false'); } $('cdsPalCables').hidden = t.dataset.pal !== 'cables'; $('cdsPalParts').hidden = t.dataset.pal !== 'parts'; if ($('cdsPalette').classList.contains('is-folded')) fold($('cdsPalette'), $('cdsPalToggle'), false); });
for (const box of document.querySelectorAll('[role="tablist"]')) box.addEventListener('keydown', e => { const l = [...box.querySelectorAll('[role="tab"]:not([hidden])')], i = l.indexOf(document.activeElement); if (i < 0 || !['ArrowLeft', 'ArrowRight'].includes(e.key)) return; e.preventDefault(); e.stopPropagation(); const t = l[(i + (e.key === 'ArrowRight' ? 1 : l.length - 1)) % l.length]; t.focus(); t.click(); });

/* Docks: folded by the chevron, moved by the title bar, put back by a double click there */
function fold(dock, btn, on) { dock.classList.toggle('is-folded', on); btn.setAttribute('aria-expanded', on ? 'false' : 'true'); if (!on && phone()) for (const [d, b] of DOCKS) if (d !== dock && !d.classList.contains('is-folded')) fold(d, b, true); stage.render(); }
const DOCKS = [[$('cdsPalette'), $('cdsPalToggle')], [$('cdsSide'), $('cdsSideToggle')]];
for (const [dock, btn] of DOCKS) {
  btn.addEventListener('click', () => fold(dock, btn, !dock.classList.contains('is-folded'))); const head = dock.querySelector('.cds-dock-head'); let m = null;
  head.addEventListener('pointerdown', e => { if (phone() || e.button !== 0 || e.target.closest('button, input, select, [role=tab], .tip-icon')) return; const r = dock.getBoundingClientRect(); m = { dx: e.clientX - r.left, dy: e.clientY - r.top, a: $('cdsApp').getBoundingClientRect() }; head.setPointerCapture(e.pointerId); dock.classList.add('is-dragging'); });
  head.addEventListener('pointermove', e => { if (!m) return; const x = Math.max(0, Math.min(m.a.width - 80, e.clientX - m.a.left - m.dx)), y = Math.max(0, Math.min(m.a.height - 40, e.clientY - m.a.top - m.dy)); dock.classList.add('is-free'); dock.style.left = x + 'px'; dock.style.top = y + 'px'; dock.style.setProperty('--cds-free-top', y + 'px'); });
  const end = () => { if (!m) return; m = null; dock.classList.remove('is-dragging'); fitBar(); stage.render(); }; head.addEventListener('pointerup', end); head.addEventListener('pointercancel', end); head.addEventListener('dblclick', e => { if (e.target.closest('button, [role=tab]')) return; dock.classList.remove('is-free'); dock.style.left = dock.style.top = ''; fitBar(); stage.render(); });
}
if (phone()) for (const [d, b] of DOCKS) fold(d, b, true);
/* The view's bar sits between the two panels. */
function fitBar() { const b = $('cdsViewbar'); if (b.hidden) return; b.classList.remove('is-rows'); if (phone()) { b.style.left = b.style.maxWidth = ''; return; } const a = $('cdsApp').getBoundingClientRect(), p = $('cdsPalette'), s = $('cdsSide'), l = p.classList.contains('is-free') ? 12 : p.getBoundingClientRect().right - a.left + 12, r = s.classList.contains('is-free') ? a.width - 12 : s.getBoundingClientRect().left - a.left - 12, room = Math.max(180, r - l); b.style.left = Math.round((l + r) / 2) + 'px'; b.style.maxWidth = 'none'; if (b.offsetWidth > room) b.classList.add('is-rows'); b.style.maxWidth = room + 'px'; }
window.addEventListener('resize', () => { fitBar(); if (app.view === 'X') cross.render(); });

/* ---- Toolbar ---- */
$('cdsUndo').addEventListener('click', app.undo); $('cdsRedo').addEventListener('click', app.redo); for (const b of document.querySelectorAll('#cdsViews .seg-btn')) b.addEventListener('click', () => setView(b.dataset.view)); $('cdsZoomIn').addEventListener('click', () => zoomBy(1.35)); $('cdsZoomOut').addEventListener('click', () => zoomBy(1 / 1.35)); $('cdsFit').addEventListener('click', () => { if (app.view === 'X') { cross.fit(); return; } if (app.cable) { const k = app.P.find(q => q.id === app.cable); if (k) { stage.zoomTo(k); return; } } stage.fit(); }); $('cdsSim').addEventListener('click', () => { if (app.fresh()) setTab('res'); else app.simulate(); });
$('cdsSave').addEventListener('click', () => {
  try { F.saveJSON(app.d); toast('Saved the design to a file.'); }
  catch (e) { console.error(e); toast('The design could not be saved: ' + (e && e.message ? e.message : e), 'error'); }
});
$('cdsOpen').addEventListener('click', () => $('cdsOpenInput').click());
$('cdsOpenInput').addEventListener('change', e => { const f = e.target.files && e.target.files[0]; e.target.value = ''; if (f) f.text().then(t => app.openText(t, f.name)); });
app.openText = (t, name) => { let o = null; try { o = F.designIn(JSON.parse(t)); } catch { o = null; } if (!o) { toast('That file is not a cable design.', 'error'); return false; } start.hidden || closeStart(); app.load(o, 'Open ' + name); toast('Opened ' + name + '.'); return true; };
$('cdsClear').addEventListener('click', () => { if (M.isEmpty(app.d) && !app.d.cables.length) return; app.load({ scene: app.d.scene, mesh: app.d.mesh }, 'Clear', { view: 'lay' }); setView('lay'); toast('Cleared.', '', ['Undo', app.undo]); });
const menu = $('cdsExportMenu'), exBtn = $('cdsExport');
function menuOpen(on) { menu.hidden = !on; exBtn.setAttribute('aria-expanded', on ? 'true' : 'false'); if (on) { const r = exBtn.getBoundingClientRect(), a = $('cdsApp').getBoundingClientRect(); menu.style.left = Math.max(8, Math.min(a.width - 300, r.right - a.left - 292)) + 'px'; menu.style.top = r.bottom - a.top + 8 + 'px'; const f = menu.querySelector('button:not(:disabled)'); if (f) f.focus(); } }
exBtn.addEventListener('click', e => { e.stopPropagation(); menuOpen(menu.hidden); }); document.addEventListener('click', e => { if (!menu.hidden && !menu.contains(e.target) && e.target !== exBtn) menuOpen(false); });
menu.addEventListener('keydown', e => { const l = [...menu.querySelectorAll('button:not(:disabled)')], i = l.indexOf(document.activeElement); if (e.key === 'ArrowDown') { e.preventDefault(); e.stopPropagation(); l[(i + 1) % l.length].focus(); } else if (e.key === 'ArrowUp') { e.preventDefault(); e.stopPropagation(); l[(i - 1 + l.length) % l.length].focus(); } else if (e.key === 'Escape') { e.stopPropagation(); menuOpen(false); exBtn.focus(); } });
for (const b of menu.querySelectorAll('[data-export]')) b.addEventListener('click', async () => { menuOpen(false); const k = b.dataset.export; try { if ((k === 'png' || k === 'svg') && app.view === 'X') await cross.file(k); else if (k === 'png' || k === 'svg') await F.viewFile(app, k); else if (k === 'csv') F.resultsCSV(app.d, app.res.out); else if (k === 'field') F.fieldCSV(app.d, app.res.out); } catch (e) { console.error(e); toast('That could not be made: ' + e.message, 'error'); } });
/* Links: the whole design packed (SharedShare), or its inputs by name, which a chatbot can read and change */
async function copy(t, said) { try { await navigator.clipboard.writeText(t); toast(said); } catch { window.prompt('Copy this link:', t); } }
for (const b of menu.querySelectorAll('[data-link]')) b.addEventListener('click', async () => { menuOpen(false); try { if (b.dataset.link === 'ai') await copy(linkOf(app), app.d.cables.some(c => c.opt?.list.rows.length) ? 'AI link copied, without your list of cables.' : 'AI link copied.'); else await copy(await SharedShare.shareLink(document.querySelector('[data-share="tool"]')), 'Link copied.'); } catch (e) { console.error(e); toast('The link could not be made: ' + e.message, 'error'); } });
/* The study as a PDF: its words, facts and pictures load on the click (the site's report engine, ../../../report/). */
$('cdsRepStudy').addEventListener('click', () => menuOpen(false));
app.report = ToolReport.attach({ tool: 'cable-designer-simulator/builder', report: 'cable-study-report', button: $('cdsRepStudy'), files: ['report-eq.js', 'report.js'], label: false, staleTitle: 'Needs a fresh simulation.',
  state: () => (app.solved() ? 'ready' : 'stale'), data: () => ({}), prepare: (input, at) => import('./report/input.js').then(m => m.cableStudy(app, input, at)) });
$('cdsFootMore').addEventListener('click', () => { const f = $('cdsFoot'), on = !f.classList.contains('is-open'); f.classList.toggle('is-open', on); $('cdsFootMore').setAttribute('aria-expanded', on ? 'true' : 'false'); });

/* ---- Ready layouts ---- */
const start = $('cdsStart'); let startBack = null;
function mini(q) { const d = M.clean(q.doc()), P = place(d), W = 260, H = 124; let b = [Infinity, Infinity, -Infinity, -Infinity]; const add = (x, z, r) => { b[0] = Math.min(b[0], x - r); b[1] = Math.min(b[1], z - r); b[2] = Math.max(b[2], x + r); b[3] = Math.max(b[3], z + r); }; P.forEach(k => add(k.x, k.d, k.De / 2)); d.parts.forEach(p => { add(p.x, p.d, (p.h || 0) / 2); b[0] = Math.min(b[0], p.x - (p.w || 0) / 2); b[2] = Math.max(b[2], p.x + (p.w || 0) / 2); }); if (d.scene.type === 'tunnel') add(d.scene.tun.x, d.scene.tun.d, d.scene.tun.w / 2 + d.scene.tun.wall); if (d.scene.type !== 'air' && d.scene.type !== 'tunnel') b[1] = Math.min(b[1], -0.15); d.crossings.forEach(x => { b[3] = Math.max(b[3], x.d + 0.25); }); b = withStand(b, d, P, () => 0); const s = Math.min(W / (b[2] - b[0]) / 1.25, H / (b[3] - b[1]) / 1.2, 620), g = draw(d, P, { x: (b[0] + b[2]) / 2, d: (b[1] + b[3]) / 2, s }, W, H, { night: !document.body.classList.contains('light') }); return `<svg viewBox="0 0 ${W} ${H}" aria-hidden="true">${g.under}${g.over}</svg>`; }
app.openStart = () => { startBack = document.activeElement; $('cdsStartBody').replaceChildren(h('div', { class: 'cds-qs' }, ...QUICKSTARTS.map(q => h('button', { type: 'button', 'data-qs': q.id, onclick: () => { closeStart(); app.quick(q.id); } }, h('span', { html: mini(q), style: 'display:contents' }), h('b', { text: q.name }), h('span', { text: q.sub }))), h('button', { type: 'button', 'data-qs': 'blank', onclick: () => { closeStart(); if (!M.isEmpty(app.d)) app.load({ mesh: app.d.mesh }, 'Blank'); setView('lay'); } }, h('span', { html: '<svg viewBox="0 0 260 124" aria-hidden="true"><rect width="260" height="124" fill="var(--bg)"/><path d="M130 44v36M112 62h36" stroke="var(--muted)" stroke-width="2.5" stroke-linecap="round"/></svg>', style: 'display:contents' }), h('b', { text: 'Blank' }), h('span', { text: 'Buried, 20 °C, 1 K·m/W' })))); start.hidden = false; document.body.classList.add('cds-modal-open'); start.querySelector('.cds-dlg').focus(); };
function closeStart() { start.hidden = true; document.body.classList.remove('cds-modal-open'); if (startBack && startBack.isConnected) startBack.focus({ preventScroll: true }); }
$('cdsStartClose').addEventListener('click', closeStart); start.addEventListener('pointerdown', e => { if (e.target === start) closeStart(); }); start.addEventListener('keydown', e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeStart(); } else if (e.key === 'Tab') trap(start.querySelector('.cds-dlg'), e); }); $('cdsQsBtn').addEventListener('click', app.openStart);
app.quick = id => { const q = QUICKSTARTS.find(z => z.id === id); if (!q) return false; app.load({ ...q.doc(), mesh: app.d.mesh }, q.name, { view: 'lay' }); setView(q.id === 'crossing' ? 'X' : 'lay'); return q.name; };

/* ---- Keys ---- */
document.addEventListener('keydown', e => {
  const t = e.target, typing = t && (t.tagName === 'INPUT' && t.type !== 'checkbox' && t.type !== 'range' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA' || t.isContentEditable), mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
  if (mod && !e.altKey && (k === 'z' || k === 'y') && !typing) { e.preventDefault(); if (k === 'y' || e.shiftKey) app.redo(); else app.undo(); return; } if (editor.isOpen || !start.hidden || typing) return;
  if (mod && k === 'd') { e.preventDefault(); app.duplicate(); return; } if (mod && k === 'g') { e.preventDefault(); if (e.shiftKey) app.ungroup(); else if (app.multi.length > 1) app.group(); return; } if (mod && k === 's') { e.preventDefault(); $('cdsSave').click(); return; } if (mod && k === 'a') { e.preventDefault(); app.setMulti([...app.d.circuits, ...app.d.parts].map(q => q.id)); return; } if (mod || e.altKey) return;
  if (k === 'escape') { if (!menu.hidden) menuOpen(false); else if (app.run) stop(); else if (app.cable) app.select(app.sel); else if (app.sel || app.multi.length) app.select(null); return; } if (k === 'delete' || k === 'backspace') { if (picked().length) { e.preventDefault(); app.remove(); } return; }
  if (e.key.startsWith('Arrow') && !(t.closest && t.closest('[role="tablist"], input'))) { const dx = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0, dy = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0; if (nudge(dx, dy, e.shiftKey)) e.preventDefault(); return; }
  if (k >= '1' && k <= '5') setView(['lay', 'T', 'B', 'E', 'X'][k - 1]); else if (k === 's') app.simulate(); else if (k === 'f') $('cdsFit').click(); else if (e.key === '+' || e.key === '=') zoomBy(1.35); else if (e.key === '-') zoomBy(1 / 1.35); else if (k === 'enter' && t === $('cdsStage') && app.sel && app.sel.kind === 'circuit') app.editCable(app.d.circuits.find(c => c.id === app.sel.id).cable);
});
new MutationObserver(() => { legKey = ''; stage.render(); palette.render(); if (tab === 'res') results.render(); if (app.view === 'X') cross.render(); }).observe(document.body, { attributes: true, attributeFilter: ['class'] });

/* ---- Kept in the browser ---- */
let persist = null, up = false; function save() { if (persist && up) persist.schedule(); }
app.saved = () => ({ d: app.d, view: app.view, opt: app.opt });
/* What is kept, back on the page: at the start, or over what is there (a Share link, an AI link and its Undo). ran: the design had its
   results when the link was made, so it is solved again: 'show' opens Thermal on it, 'stay' keeps the view of the link. */
app.restore = o => { if (!o || typeof o !== 'object') return; const was = up && JSON.stringify(app.d); const v = o.opt && typeof o.opt === 'object' ? o.opt : {}, n = {}; for (const k in OPT) if (typeof v[k] === typeof OPT[k] || (OPT[k] === null && (v[k] === null || typeof v[k] === 'number')) || (k === 'snap' && typeof v[k] === 'number')) n[k] = v[k]; app.opt = { ...OPT, ...n }; if (o.d) app.d = M.clean(o.d); const w = viewOf(o.view); if (VIEWS[w]) app.view = w; app.sel = null; app.cable = null; app.multi = [];
  picks.opened(); if (!up) return; if (JSON.stringify(app.d) !== was) push(was, 'Open the link'); if (!start.hidden) closeStart(); if (editor.isOpen) editor.close(); app.failed = null; app.refit = true; app.due = o.ran && !M.isEmpty(app.d) ? o.ran : false; app.refresh(); setView(app.view); };
if (window.Persist && Persist.init) { try { persist = Persist.init(NS, { extra: { save: app.saved, restore: app.restore }, onRestore: () => {}, debounce: 600 }); app.persist = persist; } catch (e) { console.warn('[Cable Designer] mini cache:', e); } }
if (M.isEmpty(app.d) && !app.d.cables.length && phone()) app.d.mesh.q = 'coarse';
if (window.SharedShare) SharedShare.state({ save: () => { const s = persist.snapshot(); if (app.fresh()) s.__extra.ran = 'stay'; s.__extra.d = picks.light(s.__extra.d); return s; }, load: s => persist.load(s) });
app.refit = true; up = true; setView(app.view); app.refresh(); setTab('props', true);
/* #start=<ready layout>, the about page's pictures: over the kept design, which Undo brings back; a reload keeps the edits. */
const first = /^#start=([\w-]+)$/.exec(location.hash); if (first) { history.replaceState(null, '', location.pathname + location.search); app.quick(first[1]); }
if (M.isEmpty(app.d) && !app.d.cables.length && !LINKED) app.openStart(); if (window.SharedIcon && SharedIcon.hydrate) SharedIcon.hydrate(document);
app.QUICKSTARTS = QUICKSTARTS; app.TEMPLATES = TEMPLATES; app.COMPONENTS = COMPONENTS; app.M = M; wire(app); app.ready = true; document.dispatchEvent(new CustomEvent('cds:ready'));
export { app };
