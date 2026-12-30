/* The builder: one design, five views of it, and what every button does */
import './agent.js';
import { $, bind, closeDialog, dialogOpen, dock, esc, fields, history, menu, num, paint, pickFile, put, read, save, short, slug, tabs, toast } from '../../../farm-kit/builder-shell.js';
import { createMap, STREET } from '../../../farm-kit/site-map.js';
import { createData, keep, kept } from './data.js';
import { createEdit } from './edit.js';
import { createEngine } from './engine.js';
import { CUT, DEPTHS, DIRS, FILL, RAMP, createPlan } from './plan.js';
import { add, fresh, isEmpty, item, names, normalise, own, pack, turbs, unpack } from './state.js';
import { CATS, DRAW, byId, partOf, svg as partSvg } from './parts/index.js';
import { checksPanel, costs, designPanel, earthPanel, landPanel, moneyPanel, partPanel, runChecks, sheetsPanel, view3Panel } from './panels.js';
import { createSection } from './section.js';
import { createWindows } from './windows.js';
import { windRose } from './charts.js';
import { gwh, usd, wakes } from './words.js';
const FL = window.FarmLand, WF = window.WF;

const app = window.WindFarm = {
  d: fresh(), proj: null, view: 'map', sel: null, row: null, found: null, base: null, checks: [], catalogue: [], ready: false,
  ui: { colour: 'wake', snap: 'auto', snapMap: 'corners', labels: true, points: false, windDir: null, earthShow: 'depth', contour: '', roads: true, step: 2, up3: 2, cam3: 'iso', stand: '', names3: false, turning: true },
  F: { num, short }, pointerIn: false,
};
const FALLBACK = [-31.55, 118.45];
const stage = $('wfStage');

/* ── Small readings the parts and panels use ── */
app.item = id => item(app.d, id);
app.part = byId; app.icon = id => partSvg(byId(id));
app.turbNames = () => { const N = names(app.d); return own(app.d).map(q => [q.id, N.get(q.id)]); };
app.named = k => app.d.items.filter(q => q.k === k).map((q, i) => [q.id, partOf(q).name + ' ' + (i + 1)]);
app.nearestTurbine = (x, y) => near(own(app.d), x, y);
app.nearest = (x, y, k) => near(app.d.items.filter(q => q.k === k), x, y);
const near = (list, x, y) => list.reduce((b, q) => { const m = Math.hypot(q.x - x, q.y - y); return !b || m < b.m ? { q, m } : b; }, null)?.q || null;
app.handOf = q => { const R = app.E.R, i = app.d.items.filter(o => o.k === 'road').indexOf(q); return R && i >= 0 ? R.hand[i] || null : null; };
app.workOf = q => { const R = app.E.R, i = R && R.workIds ? R.workIds.indexOf(q.id) : -1; return i >= 0 && R.earth ? R.earth.each[i] || null : null; };
app.lengthOf = q => FL.length(q.k === 'fence' ? q.p.concat([q.p[0]]) : q.p); app.areaOf = q => Math.abs(FL.area(q.p));
app.typeById = id => app.E.types().find(t => t.id === id) || app.E.types()[0];
app.costs = () => (app.E.R ? costs(app.E.R) : []);
app.title = () => app.d.sheet.project || app.d.name || app.d.place || 'wind farm';
app.energyMode = () => { const W = app.E.wind(), r = app.data.rough(); if (!W) return 'wait'; if (W.from === 'open' && r && r.why.length) return 'none'; return W.from === 'open' && !(app.d.wind.v > 0) ? 'rough' : 'ok'; };
app.mainDir = () => { const W = app.E.wind(); if (!W) return 270; if (W.wind.kind === 'states') return W.wind.states.reduce((a, b) => (b.f > a.f ? b : a)).dir; const w = W.wind; let b = 0, top = -1; w.f.forEach((f, i) => { const e = f * w.A[i] ** 3; if (e > top) { top = e; b = i; } }); return b * 360 / w.f.length; };
app.whyNot = w => { const m = app.E.mask(), W = FL.WHY; if (!m) return null; const v = m.whyAt(w[0], w[1]); if (v < 0) return 'Outside the boundary'; return v & W.home ? 'Too close to a home' : v & W.edge ? 'Blades over the boundary' : v & W.road ? 'Too close to a road' : v & W.line ? 'Too close to a power line' : v & W.rail ? 'Too close to the railway' : v & W.nature ? 'Reserve or trees' : v & W.steep ? (app.d.items.some(q => q.k === 'free') ? 'Not left to the tool' : 'Too steep') : v ? 'Kept clear' : null; };
app.wakers = id => { if (app.wakeOf && app.wakeOf.R === app.E.R && app.wakeOf.id === id) return app.wakeOf.v; const v = app.E.wakersOf(id); app.wakeOf = { R: app.E.R, id, v }; return v; };
app.since = () => { const R = app.E.R, b = app.base; return R && b ? { npc: Math.abs(R.npc - b.npc) < 5000 ? 0 : R.npc - b.npc, gwh: (R.sold - b.sold) / 1000 } : null; };

/* ── The free part of the drawing, between the panels ── */
app.inset = () => { const phone = innerWidth < 768, p = $('wfPal'), s = $('wfSide'), top = innerWidth <= 1420 ? 184 : 146, open = (el, side) => (phone || el.classList.contains('is-folded') || el.classList.contains('is-free') ? 20 : el.offsetWidth + 30 + side); return { l: open(p, 0), r: open(s, 0), t: phone ? 150 : top, b: phone ? ($('wfSide').classList.contains('is-folded') && $('wfPal').classList.contains('is-folded') ? 90 : innerHeight * 0.52) : 46 }; };

/* ── The map ── */
app.map = createMap(stage, {
  canvas: (g, m) => app.plan.canvas(g, m), svg: m => app.plan.svg(m),
  down: (e, w, p) => app.edit.down(e, w, p), move: (e, w, p, on) => { app.pointerIn = true; app.edit.move(e, w, p, on); }, up: (e, w, p, c, h) => app.edit.up(e, w, p, c, h), cancel: () => app.edit.cancel(),
  leave: () => { app.pointerIn = false; if (app.edit.tool) app.map.draw(); }, moved: () => status(),
});
app.data = createData(app); app.E = createEngine(app); app.plan = createPlan(app); app.edit = createEdit(app); app.windows = createWindows(app); app.sec = createSection(app, $('wfSection'));

function project() { const at = app.d.at || app.look || FALLBACK; app.proj = FL.proj(at[0], at[1], app.d.zone || undefined); }
// Whether a figure or the key in a lower corner lies over a corner of the land or a turbine
const covered = P => { const o = stage.getBoundingClientRect(), C = [...document.querySelectorAll('.fk-tile')].map(c => c.getBoundingClientRect()).filter(c => c.width && c.top > innerHeight / 2), M = app.map; return C.some(c => P.some(q => { const x = M.sx(q[0]) + o.left, y = M.sy(q[1]) + o.top; return x > c.left - 6 && x < c.right + 6 && y > c.top - 6 && y < c.bottom + 6; })); };
const corners = () => [...app.d.rings.flat(), ...app.d.items.filter(q => q.k === 'wt').map(q => [q.x, q.y])], at_ = () => { const V = app.map.V; return [V.s, V.x, V.y].join(); }; let fitted = '';
app.fit = () => {
  if (app.view === 'section') { app.sec.fit(); return; } if (app.view === '3d') { app.v3 && app.v3.fit(); return; }
  const d = app.d, r = d.rings.slice(); if (d.hub) r.push([[d.hub.x, d.hub.y]]); d.items.forEach(q => r.push(q.p || [[q.x, q.y]])); if (r.length) { const i = app.inset(), P = corners(), M = app.map; M.fit(FL.box(r), i); if (innerWidth >= 768) for (let n = 0; n < 6 && covered(P); n++) { i.b += 28; M.fit(FL.box(r), i); } fitted = at_(); } else { const c = app.proj.fwd(...(app.look || FALLBACK)); app.map.centre(c[0], c[1], app.look ? 0.05 : 0.0022); }
};
app.zoomTo = q => { const c = q.p ? FL.centre(q.p) : [q.x, q.y], i = app.inset(), s = Math.max(app.map.V.s, 0.25); app.map.V.s = s; app.map.centre(c[0] - (i.l - i.r) / 2 / s, c[1] + (i.t - i.b) / 2 / s); };
app.setPlace = p => { // a place found by name or coordinates
  if (app.d.at && !isEmpty(app.d)) { const c = app.proj.fwd(p.lat, p.lon); app.map.centre(c[0], c[1], Math.max(app.map.V.s, 0.03)); return; }
  app.look = [p.lat, p.lon]; app.d.place = p.name || app.d.place; app.d.at = null; app.d.zone = null; project(); app.fit();
};
/* The first point drawn on empty land fixes the map's zone, from where it is */
app.anchor = pts => { if (app.d.at) return pts; const ll = pts.map(p => app.proj.inv(p[0], p[1])), c = [ll.reduce((s, p) => s + p[0], 0) / ll.length, ll.reduce((s, p) => s + p[1], 0) / ll.length]; app.d.at = [+c[0].toFixed(5), +c[1].toFixed(5)]; app.d.zone = FL.zone(c[1]); const keepAt = app.proj.inv(app.map.V.x, app.map.V.y); project(); const v = app.proj.fwd(...keepAt); app.map.V.x = v[0]; app.map.V.y = v[1]; return ll.map(p => app.proj.fwd(p[0], p[1]).map(q => Math.round(q * 10) / 10)); };

/* ── Changes ── */
app.hist = history(() => app.d, s => { const at = JSON.stringify([app.d.at, app.d.zone]); app.d = normalise(s); if (JSON.stringify([app.d.at, app.d.zone]) !== at) project(); if (app.sel && app.sel.id && !item(app.d, app.sel.id)) app.sel = null; if (app.sel && app.sel.ring != null && !app.d.rings[app.sel.ring]) app.sel = null; app.E.run(); app.data.need(); refresh(); }, () => { const c = app.hist ? app.hist.can : { undo: false, redo: false }; $('wfUndo').disabled = !c.undo; $('wfRedo').disabled = !c.redo; if (app.persist && !silent) app.persist.schedule(); });
let silent = false;
app.changed = tag => { if (!app.d.at && !isEmpty(app.d)) app.d.at = null; app.hist.commit(tag); app.E.run(); refresh(); };
let liveDue = 0; app.live = () => { if (liveDue) return; liveDue = setTimeout(() => { liveDue = 0; app.E.run(); if (app.sel && app.sel.id) panel(); }, 60); };
app.landChanged = first => { if (first) app.fit(); clearTimeout(app.needT); app.needT = setTimeout(() => app.data.need(), 250); };
app.redraw = () => { if (app.view === 'section') { cancelAnimationFrame(app.secDue); app.secDue = requestAnimationFrame(() => { app.sec.draw(); cards(); status(); }); } else if (app.view !== '3d') app.map.draw(); };
app.onData = () => { app.plan.forget(); load(); if (app.waiting && !app.data.loading.length) { app.waiting = false; setTimeout(() => app.windows.optimise(), 60); } if (!app.data.loading.length || app.data.S.G) app.E.run(); refresh(); };
app.onResult = () => { const R = app.E.R; if (app.baseNext && R && app.found) { app.baseNext = false; app.base = app.found.base = { npc: R.npc, sold: R.sold }; keepFound(); } refresh(); if (app.view === '3d' && app.v3) app.v3.update(); };
app.onBusy = on => { stage.setAttribute('aria-busy', on); $('wfCanvas').classList.toggle('is-busy', on); };
/* What the last search was given: while it differs, Optimise wears the ring of a result out of date. A saved design keeps it too (asked) */
const askedFor = () => { const d = app.d, { name, place, sheet, items, next, v, zone, src, ...q } = d; void name; void place; void sheet; void items; void next; void v; void zone; void src; return JSON.stringify([{ ...q, hubs: { ...d.hubs, at: d.hubs.opt ? 0 : d.hubs.at }, tech: { ...d.tech, type: d.tech.all ? '' : d.tech.type } }, d.items.filter(o => o.k !== 'wt' || o.lock || o.ghost)]); };
const stale = () => !app.windows.live && !app.windows.needs().length && (!own(app.d).length || (app.found ? app.found.asked : app.foundFor || hash(askedFor())) !== hash(askedFor()));
const hash = s => { let h = 5381; for (let i = 0; i < s.length; i++) h = (h * 33 ^ s.charCodeAt(i)) >>> 0; return h.toString(36) + s.length.toString(36); };
app.asked = () => hash(askedFor());
app.onRun = on => { $('wfGo').disabled = on; if (!on) $('wfGo').focus({ preventScroll: true }); };
app.onSel = () => { if (app.sel) app.row = null; if (app.sel && side.now !== 'design') side.pick('design', true); panel(); palette.mark(); app.redraw(); if (app.v3) app.v3.names(); const p = $('wfSideBody'); if (p && app.sel) p.scrollTop = 0; };
app.onTool = () => { hint(); palette.mark(); viewbar(); stage.classList.toggle('is-drawing', !!app.edit.tool); if (innerWidth < 768 && app.edit.tool) { pal.fold(true); sideDock.fold(true); } };
app.onHover = id => { void id; };
app.onPointer = w => { app.at = w; status(); };

/* ── Rows ── */
app.rowFrom = (a, b) => { const D = app.E.typeOf(null).rotor, g = app.d.near * D * 1.25, L = Math.hypot(b[0] - a[0], b[1] - a[1]), dir = L > g ? (Math.atan2(b[0] - a[0], b[1] - a[1]) * 180 / Math.PI + 360) % 360 : (app.mainDir() + 90) % 360; app.row = { x: a[0], y: a[1], n: L > g ? Math.min(60, Math.floor(L / g + 0.02) + 1) : 5, gap: Math.round(g), dir: Math.round(dir) }; app.sel = { row: true }; side.pick('design', true); panel(); app.map.draw(); };
app.rowPoints = () => { const r = app.row; if (!r) return []; const a = r.dir * Math.PI / 180; return Array.from({ length: r.n }, (_, i) => [Math.round((r.x + Math.sin(a) * r.gap * i) * 10) / 10, Math.round((r.y + Math.cos(a) * r.gap * i) * 10) / 10]); };

/* ── What Optimise found ── */
app.setFound = r => {
  const J = r.J, T = app.E.types(), order = q => { const o = q.circuits && q.circuits.length ? q.circuits.flatMap(c => c.turbs) : q.turbs.map((_, i) => i), all = new Set(o); q.turbs.forEach((t, i) => { if (!t.ghost && !all.has(i)) o.push(i); }); return o.map(i => q.turbs[i]).filter(t => t && !t.ghost); };
  const one = q => { const L = order(q), hs = [...new Set(L.filter(t => !t.held).map(t => t.H))].sort((a, b) => b - a), main = q.H || hs[0]; return { id: T[q.k].id, n: q.n, mw: q.mw, H: main, H2: q.two || null, npc: q.npc, lo: q.lo, hi: q.hi, sold: q.sold, wake: q.wake, wakeUp: q.wakeUp, usd: q.usd, run: q.run, rev: q.rev, breakEven: q.breakEven, roadLen: q.roadLen, cableLen: q.cableLen, circuits: q.circuits ? q.circuits.length : 0, turbs: L.map(t => ({ x: Math.round(t.x * 10) / 10, y: Math.round(t.y * 10) / 10, H: t.H, id: t.held ? t.id : undefined })) }; };
  app.found = { type: T[r.best.k].id, kept: r.kept.slice(0, 12).map(one), curve: r.curve || [], types: r.types.map(t => ({ id: t.id, n: t.n, mw: t.mw, H: t.H, wake: t.wake, sold: t.sold, usd: t.usd, npc: t.npc, kw: t.kw, tall: t.tall })), sizes: r.most ? r.most.rows.filter(q => q.k === r.best.k).map(q => ({ n: q.n, npc: q.npc })) : null, tie: r.tie, spread: r.spread, starts: r.starts, note: r.note, short: r.short, stopped: r.stopped, goal: J.goal.kind, mw: J.goal.kind === 'set' ? J.goal.mw : J.grid, limit: J.goal.limit, ms: r.ms, pick: 0 };
};
app.applyLayout = (i, tag) => {
  const f = app.found, q = f && f.kept[i]; if (!q) return; const d = app.d, H = q.H; f.pick = i; const stay = d.items.filter(o => o.k !== 'wt' || o.ghost), list = [];
  d.tech.type = q.id; d.hubs.at = H; d.items.forEach(o => { if (o.k === 'tx') o.of = null; });
  q.turbs.forEach(t => { if (t.id != null) { const o = item(d, t.id); if (o) { list.push(o); return; } } const o = { k: 'wt', x: t.x, y: t.y, auto: true, id: d.next++ }; if (Math.abs(t.H - H) > 0.01) o.H = t.H; list.push(o); });
  d.items = stay.concat(list); app.sel = null; app.baseNext = true; app.base = null; app.changed(tag || 'layout'); f.asked = app.asked(); if (app.view === 'map' || app.view === 'section') app.show('plan'); app.fit();
};
const sigOf = () => own(app.d).map(q => q.x + ',' + q.y).join(';');
const keepFound = () => { if (app.found) keep('found', { sig: sigOf(), f: app.found }); };
app.compare = on => { app.comparing = !!(on && app.found && app.found.kept.length > 1); hint(); };

/* ── Views ── */
app.show = v => {
  if (!['map', 'plan', 'earth', 'section', '3d'].includes(v)) return; const flat = v !== 'section' && v !== '3d'; app.view = v;
  if (v === 'section' && app.sel) { const q = app.sel.id != null && app.item(app.sel.id); if (q && q.k === 'wt') { app.sec.kind = 'pad'; app.sec.id = q.id; } app.sel = null; }
  document.querySelectorAll('#wfViews [data-view]').forEach(b => { const on = b.dataset.view === v; b.classList.toggle('active', on); b.setAttribute('aria-pressed', on); });
  stage.hidden = !flat; $('wfSection').hidden = v !== 'section'; $('wfThree').hidden = v !== '3d'; if (!flat) app.edit.stop();
  $('wfCredit').hidden = v !== 'map'; if (flat) app.map.size(); refresh(); if (v === '3d') open3d(); else if (app.v3) app.v3.pause(); if (app.persist) app.persist.schedule();
};
// The 3D view is made once, by its tab or by the first picture taken of it
let making3 = null;
app.three = () => making3 || (making3 = import('./view3.js').then(m => m.createThree(app, $('wfThree'))).then(v => (app.v3 = v), e => { making3 = null; throw e; }));
async function open3d() { const box = $('wfThree'); if (!app.v3) { if (!making3) box.innerHTML = '<div class="fk-msg"><div class="fk-load"><span>Building the ground…</span><span class="fk-bar"><i style="transform:scaleX(.35)"></i></span></div></div>'; try { await app.three(); } catch (e) { console.warn('[Wind farm]', e); box.innerHTML = '<div class="fk-msg"><div>The 3D view needs WebGL and one download, and could not start.</div></div>'; return; } } if (app.view === '3d') { app.v3.resume(); app.v3.update(); cards(); viewbar(); status(); } }
app.sectionLine = p => { app.sec.line = [p[0], p[p.length - 1]]; app.sec.kind = 'line'; app.sec.fit(); app.show('section'); };

/* ── The bar of each view ── */
const sel = (f, v, list, label) => `<select class="sel-sm" data-u="${f}" aria-label="${label}">${list.map(q => `<option value="${q[0]}"${String(q[0]) === String(v) ? ' selected' : ''}>${esc(q[1])}</option>`).join('')}</select>`;
const opt = (name, c) => `<label class="fk-opt"><span>${name}</span>${c}</label>`, sw = (f, v, label) => `<span class="toggle-switch"><input type="checkbox" data-u="${f}" aria-label="${label}"${v ? ' checked' : ''}><span class="toggle-track"><span class="toggle-knob"></span></span></span>`;
const seg = (f, v, list, label) => `<div class="seg-group" role="group" aria-label="${label}" data-seg-fit="off">${list.map(q => `<button type="button" class="seg-btn${String(q[0]) === String(v) ? ' active' : ''}" data-u="${f}" data-v="${q[0]}" aria-pressed="${String(q[0]) === String(v)}">${q[1]}</button>`).join('')}</div>`;
let barHtml = '';
function viewbar() {
  const u = app.ui, d = app.d, v = app.view, el = $('wfViewbar'); let h = '';
  if (v === 'map') h = opt('Tool', seg('tool', app.edit.tool ? 'draw' : u.points ? 'points' : 'select', [['select', 'Select'], ['draw', 'Draw'], ['points', 'Corners']], 'Tool')) + opt('Snap', sel('snapMap', u.snapMap, [['corners', 'Corners'], ['off', 'Off']], 'Snap')) + opt('Labels', sw('labels', u.labels, 'Labels'));
  if (v === 'plan') { const k = d.near + '|' + d.along, L = [['3|0', '3 rotors'], ['3|5', '3, and 5 along the wind'], ['4|0', '4 rotors'], ['5|0', '5 rotors'], ['5|7', '5, and 7 along the wind'], ['7|0', '7 rotors']]; if (!L.some(q => q[0] === k)) L.push([k, short(d.near, 1) + (d.along > d.near ? `, and ${short(d.along, 1)} along the wind` : ' rotors')]); h = opt('Snap', sel('snap', u.snap, [['auto', 'Auto'], ['off', 'Off'], ['10', '10 m'], ['50', '50 m'], ['100', '100 m']], 'Snap')) + opt('Keep apart', sel('apart', k, L, 'Keep apart')) + opt('Colour by', sel('colour', u.colour, [['wake', 'Wake loss'], ['wind', 'Wind behind turbines'], ['energy', 'Yearly energy'], ['circuit', 'Circuit']], 'Colour by')) + (u.colour === 'wind' ? opt('From', sel('windDir', u.windDir == null ? '' : u.windDir, [['', 'Main wind'], ...DIRS.map((n, i) => [i * 30, n[0].toUpperCase() + n.slice(1)])], 'Wind from')) : ''); }
  if (v === 'earth') h = opt('Show', sel('earthShow', u.earthShow, [['depth', 'Cut and fill depth'], ['none', 'Levels only']], 'Show')) + opt('Contours', sel('contour', u.contour, [['', 'Auto'], ...[0.25, 0.5, 1, 2, 5].map(q => [String(q), q + ' m'])], 'Contours')) + opt('Roads', sw('roads', u.roads, 'Roads'));
  if (v === 'section') { const S = app.sec, L = S.list(); h = (L.length ? opt('Section', sel('secAt', S.now(), L, 'Section')) : '') + `<span class="fk-opt">${seg('secKind', S.kind, [['pad', 'Pad'], ['road', 'Road'], ['line', 'Line']], 'What to cut')}</span>` + opt('Ground before', sw('before', S.before, 'Ground before')); }
  if (v === '3d') h = `<span class="fk-opt"><span>Step</span>${seg('step', u.step, [[0, 'Raw land'], [1, 'Cut and fill'], [2, 'Finished']], 'Step')}</span><span class="fk-opt"><span>Look</span>${seg('cam', u.cam3, [['iso', 'Iso'], ['top', 'Top'], ['s', 'S'], ['e', 'E'], ['n', 'N'], ['w', 'W']], 'Look from')}</span>`;
  const phone = innerWidth < 768, un = $('wfUndo').disabled ? ' disabled' : ''; if (phone && h && v !== 'map' && v !== '3d') h = `<button class="btn-bare fk-tb" type="button" data-thumb="undo" aria-label="Undo"${un}>↶</button>` + h;
  const th = $('wfThumb'); th.hidden = !(phone && v === 'map'); if (!th.hidden) { const t = app.edit.tool && app.edit.tool.part.id, on = { boundary: t === 'boundary' || (!t && u.points), home: t === 'home', grid: t === 'grid' }; const now = [['boundary', 'Edge'], ['home', 'Home'], ['grid', 'Grid']].map(q => `<button type="button" data-thumb="${q[0]}" class="${on[q[0]] ? 'is-on' : ''}" aria-pressed="${!!on[q[0]]}">${app.icon(q[0])}${q[1]}</button>`).join('') + `<button type="button" data-thumb="undo"${un}>↶ Undo</button>`; if (th.innerHTML !== now && th.dataset.h !== now) { th.dataset.h = now; th.innerHTML = now; } }
  el.hidden = !h; if (h !== barHtml) { barHtml = h; el.innerHTML = h; }
}
$('wfViewbar').addEventListener('change', e => { const t = e.target; if (t.dataset.u) take(t.dataset.u, t.type === 'checkbox' ? t.checked : t.value); });
// On a phone: Edge draws the boundary, or moves its corners once there is one
[$('wfThumb'), $('wfViewbar')].forEach(q => q.addEventListener('click', e => { const b = e.target.closest('[data-thumb]'); if (!b) return; const k = b.dataset.thumb, t = app.edit.tool; if (k === 'undo') { app.hist.undo(); return; } if (t && t.part.id === k) app.edit.stop(); else if (k === 'boundary' && app.d.rings.length) { app.edit.stop(); app.ui.points = !app.ui.points; } else app.edit.start(byId(k)); refresh(); }));
$('wfViewbar').addEventListener('click', e => { const b = e.target.closest('button[data-u]'); if (b) take(b.dataset.u, b.dataset.v); });
function take(k, v) {
  const u = app.ui;
  if (k === 'tool') { if (v === 'draw') app.edit.start(byId(app.d.rings.length ? 'keep' : 'boundary')); else { app.edit.stop(); u.points = v === 'points'; } }
  else if (k === 'apart') { const [a, b] = v.split('|').map(Number); app.d.near = a; app.d.along = b; app.changed(); return; }
  else if (k === 'secKind') { app.sec.kind = v; app.sec.fit(); } else if (k === 'secAt') { app.sec.set(v); if (app.sec.kind === 'pad') app.sel = { id: +v, sub: 'pad' }; } else if (k === 'before') app.sec.before = v;
  else if (k === 'step') { u.step = +v; app.v3 && app.v3.update(); } else if (k === 'cam') { u.cam3 = v; u.stand = ''; app.v3 && app.v3.cam(v); }
  else if (k === 'windDir') u.windDir = v === '' ? null : +v; else u[k] = v;
  if (app.persist) app.persist.schedule(); refresh();
}

/* ── Panels ── */
app.fields = fields(() => app.d);
const partView = () => { const s = app.sel, d = app.d; if (!s) return d; const q = s.id ? item(d, s.id) : null, r = s.ring != null && s.pt != null && d.rings[s.ring] ? d.rings[s.ring][s.pt] : q && q.p && s.pt != null ? q.p[s.pt] : null; return { ...(q || {}), t: q && q.t || '', ownH: !!(q && q.H), free: !(q && q.lock), of: q && q.of != null ? q.of : '', grid: d.grid, hub: d.hub, money: d.money, row: app.row, px: r && r[0], py: r && r[1] }; };
app.partFields = fields(partView);
app.viewFields = fields(() => ({ u3: app.ui }));
app.secFields = fields(() => ({ up: app.sec.up }));
const side = tabs($('wfSide'), 'tab-', () => { panel(); if (innerWidth < 768) { sideDock.fold(false); pal.fold(true); } });
function panel() {
  const t = side.now; let h;
  if (t === 'design') h = app.sel && (app.sel.row ? app.row : true) ? partPanel(app) || designs() : designs(); else if (t === 'money') h = moneyPanel(app); else if (t === 'checks') h = checksPanel(app); else if (t === 'sheets') h = sheetsPanel(app); else return;
  paint($('tab-' + t), `<div class="fk-form">${h}</div>`);
  const f = $('findPlace'); if (f && window.REW) REW.placeField(f, $('findList'), p => { f.value = p.name || short(p.lat, 5) + ', ' + short(p.lon, 5); app.setPlace(p); }, () => (app.d.at ? { lat: app.d.at[0], lon: app.d.at[1] } : null));
}
const designs = () => (app.view === 'map' ? landPanel(app) + (app.d.rings.length ? '' : '') : app.view === 'earth' ? earthPanel(app) : app.view === 'section' ? app.sec.panel() : (app.view === '3d' ? view3Panel(app) : '') + designPanel(app));
function onSet(f, v, el) {
  const d = app.d, s = app.sel, mine = side.now === 'design' && s && el.closest('#tab-design') && !/^(grid|money|earth|base|pad|land|goal|tech|hubs|wind|road|cable|battery|tip$|clear$|near$|along$|rows$)/.test(f.replace(/^(pad|base)\./, m => (s && s.id ? 'x.' : m)));
  if (app.view === 'section' && f === 'up') { app.sec.up = v; refresh(); return; }
  if (f.startsWith('u3.')) { const k = f.slice(3); app.ui[k] = v; if (app.v3) { if (k === 'up3') app.v3.update(true); else if (k === 'stand') { if (!v) app.ui.cam3 = 'iso'; app.v3.stand(v); } else if (k === 'turning') app.v3.turning(); else app.v3.names(); } refresh(); return; }
  if (s && s.row && f.startsWith('row.')) { app.row[f.slice(4)] = v; panel(); app.map.draw(); return; }
  if (s && s.hub && f.startsWith('hub.')) { if (v != null) d.hub[f.slice(4)] = v; app.changed(f); return; }
  if (mine && s && (s.id || s.ring != null)) {
    const q = s.id && item(d, s.id);
    if (f === 'px' || f === 'py') { const r = s.ring != null ? d.rings[s.ring] : q.p, k = f === 'px' ? 0 : 1, was = r[s.pt][k]; if (v == null) return; r[s.pt] = r[s.pt].slice(); r[s.pt][k] = v; if (FL.crosses(r) && (s.ring != null || q.k !== 'mv')) { r[s.pt][k] = was; toast('Those lines would cross.', 'warn'); panel(); return; } app.changed(f); if (s.ring != null) app.landChanged(); return; }
    if (!q) return;
    if (f === 'free') { if (v) delete q.lock; else { q.lock = true; delete q.auto; } } else if (f === 'ownH') { if (v) q.H = app.E.farmHub(); else delete q.H; delete q.auto; } else if (f === 't') { if (v) q.t = v; else delete q.t; delete q.auto; } else if (f === 'of') q.of = +v || null;
    else if (f === 'x' || f === 'y') { if (v == null) return; const dx = f === 'x' ? v - q.x : 0, dy = f === 'y' ? v - q.y : 0; q[f] = v; if (q.pad && q.pad.cx != null) { q.pad.cx += dx; q.pad.cy += dy; } delete q.auto; }
    else if (f.startsWith('pad.')) { const p = app.E.padOf(q.id) || {}; q.pad = { ang: p.ang, side: p.side, ...(q.pad || {}) }; if (v == null) { delete q.pad[f.slice(4)]; if (f === 'pad.ang') { delete q.pad.side; delete q.pad.cx; delete q.pad.cy; } } else q.pad[f.slice(4)] = v; if (f === 'pad.ang') { delete q.pad.cx; delete q.pad.cy; } delete q.auto; } else if (v == null) { put(q, f, undefined); } else { put(q, f, v); if (q.k === 'wt') delete q.auto; }
    app.changed(f); return;
  }
  if (f === 'wind.v' && v != null && d.wind.table) d.wind.table = null;
  put(d, f, v);
  if (f === 'hubs.lo' || f === 'hubs.hi') { const h = d.hubs; if (h.lo != null && h.hi != null && h.lo > h.hi) { const t = h.lo; h.lo = h.hi; h.hi = t; } }
  if (f.startsWith('money.lines') && /\.(type|of)$/.test(f)) { /* drawn anew below */ }
  app.changed(f);
}
app.act = (name, arg) => {
  const d = app.d, q = app.sel && app.sel.id ? item(d, app.sel.id) : null;
  const A = {
    tool: () => app.edit.start(byId(arg)), import: () => importLand(), unpick: () => app.edit.pick(null), delete: () => app.edit.remove(), copy: () => app.edit.copy(), lock: () => app.edit.lock(), turn: () => app.edit.turn(),
    pick: () => { const o = item(d, +arg); if (!o) return; app.sel = { id: o.id }; if (app.view === 'section' || app.view === '3d') app.show('plan'); app.zoomTo(o); app.onSel(); }, circuit: () => app.edit.pick({ circuit: +arg }), sub: () => { app.sel = { id: app.sel.id, sub: arg }; app.onSel(); },
    padlevel: () => { if (q && q.pad) { delete q.pad.level; app.changed(); } }, padturn: () => { if (q && q.pad) { ['ang', 'side', 'cx', 'cy'].forEach(k => delete q.pad[k]); app.changed(); } }, balance: () => { if (q) { delete q.z; app.changed(); } },
    addrow: () => { app.rowPoints().forEach(p => add(d, { k: 'wt', x: p[0], y: p[1] })); app.row = null; app.sel = null; app.changed(); app.onSel(); }, droprow: () => { app.row = null; app.sel = null; app.onSel(); },
    line: () => { app.ui.openLine = app.ui.openLine === arg ? '' : arg; panel(); }, addline: () => { d.money.lines.push({ name: 'Capacity credit', type: 'mwyr', amt: 0, from: 1, to: null, change: 0, on: true, of: 'grid' }); app.ui.openLine = String(d.money.lines.length - 1); app.changed(); }, dropline: () => { d.money.lines.splice(+arg, 1); app.ui.openLine = ''; app.changed(); }, addpart: () => { d.money.parts.push({ year: Math.round(d.money.life / 2), usd: 0 }); app.changed(); }, droppart: () => { d.money.parts.pop(); app.changed(); },
    schemes: () => app.windows.schemes(), turbines: () => app.windows.turbines(arg), newturbine: () => app.windows.newTurbine(), windtable: () => app.windows.windTable(), windfile: () => importWind(), windopen: () => { d.wind.table = null; d.wind.own = null; app.data.S.own = null; app.changed(); app.data.need(); }, survey: () => importSurvey(), nosurvey: () => { app.data.S.survey = null; app.onData(); },
    putback: () => { d.land.off = []; app.plan.forget(); app.changed(); }, retry: () => app.data.need(arg), go: () => { const [a, b] = String(arg).split('|'); app.act(a, b); }, act: () => app.act(arg), tab: () => side.pick(arg), field: () => app.goTo(arg), show: () => { app.show('map'); app.fit(); },
    open: () => openFile(), share: () => share(), take: () => take4(arg), takeall: () => take4('all'), results: () => app.windows.results(), picture: async () => { if (!app.v3) return; const b = await new Promise(ok => app.v3.save().toBlob(ok, 'image/png')); save(b, slug(app.title()) + '-3d.png'); }, sectionline: () => { app.show('plan'); app.edit.start({ id: 'secline', name: 'Section line', tool: 'section', place: 'line', cat: 'earth', icon: '<path d="M4 20 20 4"/>' }, false); },
  };
  if (A[name]) A[name]();
};
app.goTo = f => { const tab = /^money|^loss/.test(f) ? 'money' : 'design', land = /^land\./.test(f); app.sel = null; if (tab === 'design') { if (land && app.view !== 'map') app.show('map'); else if (!land && app.view !== 'plan') app.show('plan'); } if (f === 'money.price' || f === 'money.eve') app.ui.openLine = 'energy'; side.pick(tab); requestAnimationFrame(() => { const e = $('wfSideBody').querySelector(`[data-f="${f}"]`); if (e) { e.scrollIntoView({ block: 'center' }); e.focus(); } }); };
bind($('wfSideBody'), () => (app.sel ? { ...app.d, ...partView() } : app.view === 'section' ? { ...app.d, up: app.sec.up } : app.view === '3d' ? { ...app.d, u3: app.ui } : app.d), onSet, (a, b) => app.act(a, b));

/* ── The palette ── */
const palette = (() => {
  const shut = new Set();
  function list(root, cats, find) {
    const q = find.trim().toLowerCase().split(/\s+/).filter(Boolean), hit = p => { const t = (p.name + ' ' + (p.words || '')).toLowerCase(); return q.every(w => t.includes(w)); };
    const h = cats.map(c => { const L = c.parts.filter(hit); return L.length ? `<section class="fk-cat${shut.has(c.name) && !q.length ? ' is-shut' : ''}" style="--cat:var(--fk-cat-${c.id})"><button type="button" class="fk-cat-head" data-cat="${esc(c.name)}" aria-expanded="${!shut.has(c.name)}">${c.name}<span>${L.length}</span><i aria-hidden="true">▾</i></button><div class="fk-cat-list">${L.map(p => `<button type="button" class="fk-item${p.act || p.tool ? ' is-tool' : ''}" data-part="${p.id}"${p.cat && p.cat !== c.id ? ` style="--cat:var(--fk-cat-${p.cat})"` : ''}><span class="fk-ic">${partSvg(p)}</span>${p.name}</button>`).join('')}</div></section>` : ''; }).join('');
    root.innerHTML = h || '<p class="fk-pal-none">Nothing by that name.</p>'; mark();
  }
  const draw = () => { list($('wfPalList'), CATS, $('wfPalFind').value); list($('wfDrawList'), DRAW, $('wfDrawFind').value); };
  function mark() { const t = app.edit && app.edit.tool; document.querySelectorAll('.fk-item').forEach(b => { const on = !!t && t.part.id === b.dataset.part; b.classList.toggle('is-on', on); b.setAttribute('aria-pressed', on); }); }
  ['wfPalFind', 'wfDrawFind'].forEach(i => $(i).addEventListener('input', draw));
  const body = $('wfPalBody'); let from = null;
  body.addEventListener('click', e => { const c = e.target.closest('[data-cat]'), b = e.target.closest('[data-part]'); if (c) { if (shut.has(c.dataset.cat)) shut.delete(c.dataset.cat); else shut.add(c.dataset.cat); draw(); return; } if (!b || (from && from.done)) return; const p = byId(b.dataset.part), t = app.edit.tool; if (t && t.part === p) app.edit.stop(); else { app.edit.start(p); stage.focus({ preventScroll: true }); } });
  // Dragged out: it lands where it is let go
  body.addEventListener('pointerdown', e => { const b = e.target.closest('[data-part]'); from = null; if (!b || e.button || e.pointerType === 'touch') return; const p = byId(b.dataset.part); if (p.place === 'point' || p.place === 'snap') from = { p, x: e.clientX, y: e.clientY, on: false }; });
  addEventListener('pointermove', e => { if (!from || from.done || !e.buttons) return; if (!from.on && Math.hypot(e.clientX - from.x, e.clientY - from.y) > 6) { from.on = true; app.edit.start(from.p, false); if (!app.edit.tool) { from = null; return; } } if (from && from.on) { const r = stage.getBoundingClientRect(), over = document.elementFromPoint(e.clientX, e.clientY), on = !!over && stage.contains(over); app.pointerIn = on; stage.classList.toggle('is-drop', on); app.edit.move({ pointerType: 'mouse', altKey: e.altKey }, app.map.from(e.clientX - r.left, e.clientY - r.top), null, false); } });
  addEventListener('pointerup', e => { if (!from || !from.on) { from = null; return; } const r = stage.getBoundingClientRect(), over = document.elementFromPoint(e.clientX, e.clientY), p = from.p; from.done = true; stage.classList.remove('is-drop'); if (over && stage.contains(over)) app.edit.placeAt(p, app.map.from(e.clientX - r.left, e.clientY - r.top)); else app.edit.stop(); setTimeout(() => { from = null; }, 0); });
  return { draw, mark };
})();

/* ── Cards over the drawing ── */
function legend() {
  const v = app.view, L = app.plan.look(), sw_ = (i, t) => `<svg viewBox="0 0 22 14" aria-hidden="true">${i}</svg><span>${t}</span>`, R = app.E.R, out = [];
  const homes = app.plan.homes().length;
  if (v === 'map' && app.d.rings.length) { out.push(sw_(`<path d="M1 7h20" stroke="${L.strong}" stroke-width="3"/>`, 'Boundary'), sw_(`<rect x="1" y="1" width="20" height="12" rx="2" fill="rgba(${L.green.slice(0, 3)},${L.green[3] / 255})"/>`, 'Open to turbines')); if (homes && app.d.land.home) out.push(sw_(`<path d="M1 7h20" stroke="${L.bad}" stroke-width="1.6" stroke-dasharray="4 3"/>`, `${short(app.d.land.home, 1)} ${app.d.land.by === 'tip' ? 'tip heights' : 'm'} from a home`)); }
  if (v === 'plan' && R && R.n) { out.push(sw_(`<circle cx="11" cy="7" r="6.4" fill="none" stroke="${L.accent}" opacity=".6"/><circle cx="11" cy="7" r="3.4" fill="${L.accent}" stroke="${L.ink}"/>`, 'Turbine and its rotor, to scale')); if (R.circuits.length) out.push(sw_(`<path d="M0 7h22" stroke="${L.road}" stroke-width="7"/><path d="M0 7h22" stroke="${app.plan.circuit(4)}" stroke-width="2.4"/>`, `Road and cable, circuits C1${R.circuits.length > 1 ? ' to C' + R.circuits.length : ''}`)); out.push(sw_(`<rect x="1" y="1" width="20" height="12" rx="2" fill="none" stroke="${L.hatch}"/><path d="M5 13 15 1M11 13 19 3" stroke="${L.hatch}"/>`, 'Kept clear')); }
  if (v === 'earth' && R && R.earth) out.push(sw_(`<path d="M1 7h20" stroke="${L.soft}" stroke-dasharray="4 3"/>`, 'Ground before'), sw_(`<path d="M1 7h20" stroke="${L.ink}" stroke-width="1.8"/>`, 'Ground after'));
  if (v === 'section') out.push(sw_(`<path d="M1 7h20" stroke="#8A7A4E" stroke-dasharray="4 3" stroke-width="1.6"/>`, 'Ground before'), sw_(`<path d="M1 7h20" stroke="${L.ink}" stroke-width="2.2"/>`, 'Ground after'), sw_(`<rect x="2" y="1" width="18" height="12" rx="3" fill="${CUT[L.mode][2]}"/>`, 'Cut'), sw_(`<rect x="2" y="1" width="18" height="12" rx="3" fill="${FILL[L.mode][2]}"/>`, 'Fill'));
  if (v === '3d' && app.v3) { const D = app.v3.S.L, box_ = c => `<rect x="2" y="1" width="18" height="12" rx="3" fill="${c}" stroke="${L.soft}" stroke-width=".8"/>`; if (app.ui.step === 2 && R && R.n) out.push(sw_(`<path d="M11 14V6M11 6V0M11 6l5 3M11 6L6 9" stroke="${L.ink}" stroke-width="1.6"/>`, app.v3.S.big > 1 ? 'Turbines, drawn 2.4 times' : 'Turbines, to scale'), sw_(box_(D.stone), 'Crane pad')); if (app.ui.step === 1) out.push(sw_(box_(D.cut), 'Cut'), sw_(box_(D.fill), 'Fill')); if (app.ui.step && R && R.roads.length) out.push(sw_(`<path d="M0 7h22" stroke="${D.road}" stroke-width="5"/>`, 'Access road')); if (app.v3.S.step) out.push(sw_(`<path d="M0 7h22" stroke="${D.line}" stroke-width="1.4"/>`, `Contours, every ${app.v3.S.step} m`)); }
  return out.length ? `<div class="fk-tile fk-card"><div class="fk-legend">${out.join('')}</div></div>` : '';
}
const bar = c => c.map(q => `<i style="background:${q}"></i>`).join('');
function cards() {
  const v = app.view, R = app.E.R, L = app.plan.look(), mode = app.energyMode(), d = app.d; let left = '', rose = '';
  if ((v === 'plan' || v === '3d') && R && R.n) {
    const any = d.money.price != null || d.money.lines.some(l => l.on !== false && l.amt), hs = [...new Set(own(d).map(q => app.E.hubOf(q)))].sort((a, b) => a - b), A = mode === 'none' ? '–' : mode === 'rough' ? `${num(R.sold / 1000 * 2 / 3)} to ${num(R.sold / 1000 * 4 / 3)} GWh` : gwh(R.sold);
    left += `<div class="fk-tile fk-card"><div class="fk-tile-figs"><div>Yearly energy<b>${A}</b></div>${mode === 'none' ? '' : `<div>${any ? (mode === 'rough' ? 'Net present cost, US$M' : 'Net present cost') : 'Break-even price'}<b class="${any && R.npc < 0 && mode === 'ok' ? 'is-good' : ''}">${any ? (mode === 'rough' ? `${num(R.lo / 1e6)} to ${num(R.hi / 1e6)}` : usd(R.npc)) : 'US$' + num(R.breakEven, 2)}</b></div>`}</div><p>${R.n} turbine${R.n > 1 ? 's' : ''}, ${hs.length > 1 ? `hubs at ${hs.map(h => short(h, 1)).slice(0, 3).join(', ')} m` : `hub${R.n > 1 ? 's' : ''} at ${short(hs[0], 1)} m`}<br>${wakes(R)} lost to wakes${mode === 'rough' ? '<br>Rough: type a wind speed' : mode === 'none' ? '<br>Energy waits for a wind record' : ''}</p></div>`;
  }
  if (v === 'plan') {
    const s = app.plan.scale(); if (s) left += `<div class="fk-tile fk-card"><h2>${s.kind === 'wake' ? 'Lost to wakes' : 'Yearly energy'}</h2><div class="fk-scale">${s.kind === 'wake' ? num(s.lo * 100, 1) + '%' : num(s.lo / 1000, 1)}<span class="wf-ramp">${bar(RAMP[L.mode])}</span>${s.kind === 'wake' ? num(s.hi * 100, 1) + '%' : num(s.hi / 1000, 1) + ' GWh'}</div></div>`;
    if (app.ui.colour === 'wind' && R && R.n) { const dir = app.ui.windDir == null ? app.mainDir() : app.ui.windDir; left += `<div class="fk-tile fk-card"><h2>Wakes, with wind from the ${DIRS[Math.round(dir / 30) % 12]} at 8 m/s</h2><div class="fk-scale"><span class="wf-ramp is-fade"></span>slower air</div></div>`; }
    const W = app.E.wind(); if (W) { const f = W.wind.kind === 'states' ? W.wind.states.map(q => q.f) : Array.from(W.wind.f); rose = `<div class="fk-tile fk-card"><h2>Where the wind<br>comes from</h2>${windRose(f)}</div>`; }
  }
  if (v === 'earth' && R && R.earth && app.ui.earthShow === 'depth') left += `<div class="fk-tile fk-card"><h2>Depth, m</h2><div class="wf-depths"><span>Cut</span><span class="wf-ramp">${bar(CUT[L.mode])}</span><span>Fill</span><span class="wf-ramp">${bar(FILL[L.mode])}</span><span></span><span class="wf-ticks">${DEPTHS.map(q => `<em>${q}</em>`).join('')}</span></div></div>`;
  if (v === 'section') left = app.sec.info && app.sec.depth ? `<div class="fk-tile fk-card wf-depthcard">${app.sec.depth}</div>` : '';
  if ((app.d.rings.length || app.d.items.length) && !R && v === 'plan') left = left || '';
  const setIn = (id, h) => { const e = $(id); if (e.innerHTML_ !== h) { e.innerHTML_ = h; e.innerHTML = h; } }; setIn('wfLeft', left); setIn('wfRight', legend()); setIn('wfRose', rose);
  // The figures came after the fit, over the land: fit once more, if the reader has not moved the drawing since
  if (fitted && innerWidth >= 768 && !stage.hidden) { const was = fitted; if (was === at_() && covered(corners())) { fitted = ''; app.fit(); fitted = ''; } }
}
app.legend = () => cards();
function load() { const b = app.data.loading, n = { map: 'homes and roads', heights: 'heights', wide: 'heights around', wind: 'eleven years of wind' }, L = b.map(k => n[k]).filter((q, i, a) => a.indexOf(q) === i); $('wfLoad').hidden = !L.length; $('wfLoad').textContent = L.length ? 'Reading ' + (L.length > 1 ? L.slice(0, -1).join(', ') + ' and ' + L[L.length - 1] : L[0]) + '…' : ''; }
function hint() {
  const h = app.edit.hint(), el = $('wfHint'); if (h) { el.hidden = false; el.innerHTML = `<b>${esc(h.name)}</b>${h.note ? `<span>${esc(h.note)}</span>` : ''}${h.finish ? '<button type="button" class="btn-primary" data-h="finish" title="Enter">Finish</button>' : ''}<button type="button" class="btn-secondary" data-h="stop" title="Esc">${app.edit.tool.pts.length ? 'Cancel' : 'Done'}</button>`; return; }
  if (app.comparing) { const f = app.found; el.hidden = false; el.innerHTML = `<div class="seg-group" role="group" aria-label="Layout" data-seg-fit="off">${f.kept.slice(0, 6).map((q, i) => `<button type="button" class="seg-btn${i === f.pick ? ' active' : ''}" data-lay="${i}">${i + 1}</button>`).join('')}</div><span>${usd(f.kept[f.pick].npc)}, ${gwh(f.kept[f.pick].sold)}</span><button type="button" class="btn-primary" data-h="kept">Keep it</button>`; return; }
  el.hidden = true;
}
$('wfHint').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.lay != null) { app.applyLayout(+b.dataset.lay, 'compare'); hint(); return; } if (b.dataset.h === 'finish') app.edit.finish(); else if (b.dataset.h === 'kept') app.compare(false); else app.edit.stop(); });
function status() {
  const v = app.view, V = app.map.V; let t = '';
  if (v === 'section') { const i = app.sec.info; t = i ? `1:${num(Math.round(i.scale / 10) * 10)} along, 1:${num(Math.round(i.scale / i.up / 10) * 10)} up` : ''; }
  else if (v === '3d') t = app.v3 ? (app.ui.stand && app.ui.stand[0] !== 't' ? '3D, eyes at 1.7 m, heights as they are' : app.ui.up3 > 1 && !app.ui.stand ? `3D, heights drawn ${app.ui.up3} times` : '3D, heights as they are') : '';
  else { const s = app.map.scale, r = 10 ** Math.max(0, Math.floor(Math.log10(s)) - 1), w = app.at || [V.x, V.y], g = n => Math.round(n).toLocaleString('en').replace(/,/g, ' '); t = `1:${num(Math.round(s / r) * r)}`; if (app.proj) { if (v === 'map') { const p = app.proj.inv(w[0], w[1]); if (Math.abs(p[0]) <= 90) t += `  ${Math.abs(p[0]).toFixed(4)}° ${p[0] < 0 ? 'S' : 'N'}, ${Math.abs(p[1]).toFixed(4)}° ${p[1] < 0 ? 'W' : 'E'}`; } else { t += `  ${g(w[0])} E, ${g(w[1])} N`; const G = app.data.ground(); if (G && v === 'earth') { const z = window.FarmHeights.at(G, w[0], w[1]); if (z === z) t += `  ${num(z, 1)} m`; } } } }
  if ($('wfStatus').textContent !== t) $('wfStatus').textContent = t;
}
let due = 0;
function refresh() { if (due) return; due = requestAnimationFrame(() => { due = 0; if (!app.ready) return; app.report.sync(); app.checks = runChecks(app); $('wfGo').classList.toggle('needs-run', !!stale()); const bad = app.checks.filter(c => c.kind === 'bad').length, warn = app.checks.filter(c => c.kind === 'warn').length, b = $('wfBadge'); b.hidden = !(bad + warn); b.textContent = bad + warn; b.className = 'fk-badge ' + (bad ? 'is-bad' : 'is-warn'); if (app.view === 'section') app.sec.draw(); viewbar(); panel(); cards(); hint(); status(); app.redraw(); }); }
app.refresh = refresh;

/* ── Files in ── */
async function openFile(file) {
  const f = file || await pickFile('.json,.kml,.geojson,application/json'); if (!f) return; const t = await f.text(); if (/\.kml$/i.test(f.name) || /^\s*</.test(t)) { landIn(t, f.name); return; }
  let o; try { o = JSON.parse(t); } catch (e) { toast('That file could not be read.', 'bad'); return; } if (o && (o.type === 'FeatureCollection' || o.type === 'Feature')) { landIn(t, f.name); return; }
  const st = o && o.kind === 'scenario' ? o.state : o; if (!st || (o.tool && o.tool !== 'wind-farm-optimiser')) { toast('That is not a wind farm design.', 'bad'); return; } if (app.persist) app.persist.load(st); toast('Opened ' + f.name);
}
async function importLand() { const f = await pickFile('.kml,.geojson,.json'); if (f) landIn(await f.text(), f.name); }
function landIn(text, name) {
  let L; try { L = /^\s*</.test(text) ? FL.readKml(text) : FL.readGeojson(JSON.parse(text)); } catch (e) { L = []; } /* a file this tool wrote names its layers: pads and yards are not land */ const areas = L.filter(q => q.kind === 'area' && q.c.length > 2 && !/^(pads|battery yard|fence|switching station)$/.test(q.layer || '')), pts = L.filter(q => q.kind === 'point'); if (!areas.length) { toast('No area found in that file.', 'warn'); return; }
  const c = areas[0].c[0]; if (!app.d.at) { app.d.at = [+c[0].toFixed(5), +c[1].toFixed(5)]; app.d.zone = FL.zone(c[1]); project(); } const put_ = r => r.map(p => app.proj.fwd(p[0], p[1]).map(v => Math.round(v * 10) / 10)); let bad = 0;
  areas.forEach(q => { const r = put_(q.c); if (FL.crosses(r)) { bad++; return; } if (/keep|exclu|no.?go|reserve/i.test(q.name || '')) add(app.d, { k: 'keep', p: r }); else app.d.rings.push(r); }); pts.forEach(q => { const p = app.proj.fwd(q.c[0][0], q.c[0][1]).map(v => Math.round(v * 10) / 10); if (/home|house|dwelling|receptor/i.test(q.name || '')) add(app.d, { k: 'home', x: p[0], y: p[1] }); else if (/grid|poc|substation|connection/i.test(q.name || '')) app.d.hub = { x: p[0], y: p[1] }; else if (q.layer === 'neighbour turbines') add(app.d, { k: 'wt', x: p[0], y: p[1], ghost: true }); else if (/^(t|wt|wtg|turbine)[\s_-]*\d+/i.test(q.name || '')) add(app.d, { k: 'wt', x: p[0], y: p[1] }); });
  app.d.src = null; app.changed(); app.show('map'); app.landChanged(true); toast(bad ? `${bad} area${bad > 1 ? 's' : ''} left out: the lines cross.` : `${name} brought in.`, bad ? 'warn' : '');
}
/* An hourly record of the reader's own: a time, a speed and a direction, and a second speed lower down if there is one */
async function importWind() {
  const f = await pickFile('.csv,.txt,.tsv'); if (!f) return; const r = readWind(await f.text()); if (r.error) { toast(r.error, 'bad'); return; } app.data.S.own = WF.pack(r.rec); const st = WF.stats(r.rec); app.d.wind.own = { stats: { ...st, f: Array.from(st.f), A: Array.from(st.A), k: Array.from(st.k), a: Array.from(st.a) }, name: f.name }; app.d.wind.table = null; app.d.wind.h = r.rec.h; keep('own-wind', { name: f.name, pack: app.data.S.own }); app.changed(); toast(`${num(r.n)} hours read from ${f.name}, at ${short(r.rec.h, 1)} m.`);
}
export function readWind(text) {
  const rows = text.split(/\r?\n/).map(l => l.split(/[,;\t]/).map(c => c.trim())), head = rows.findIndex(r => r.some(c => /speed|wind|ws|dir|wd|m\/s/i.test(c)) && r.length > 1); if (head < 0) return { error: 'No header found. The first row needs names such as time, speed_100m, dir_100m.' };
  const H = rows[head].map(c => c.toLowerCase()), hgt = c => { const m = c.match(/(\d+(?:\.\d+)?)\s*m?(?![/\w])/) || c.match(/(\d+)/); return m ? +m[1] : null; }, sp = H.map((c, i) => ({ c, i, h: hgt(c.replace('m/s', '')) })).filter(q => /speed|^ws|wind_?s|velocity/.test(q.c) && !/dir|gust/.test(q.c)).sort((a, b) => (b.h || 0) - (a.h || 0)), di = H.map((c, i) => ({ c, i, h: hgt(c) })).filter(q => /dir|^wd/.test(q.c)).sort((a, b) => (b.h || 0) - (a.h || 0)), ti = H.findIndex(c => /time|date|utc/.test(c));
  if (!sp.length || !di.length) return { error: 'It needs a speed and a direction column.' }; const v = [], dir = [], lo = [], body = rows.slice(head + 1).filter(r => r.length > 1); let t0 = null; body.forEach(r => { const a = read(r[sp[0].i]), b = read(r[di[0].i]); if (t0 == null && ti >= 0) { const t = Date.parse(r[ti].replace(' ', 'T')); if (!isNaN(t)) t0 = t; } v.push(a != null && a >= 0 && a < 80 ? a : NaN); dir.push(b != null && b >= 0 ? b % 360 : NaN); if (sp[1]) { const c = read(r[sp[1].i]); lo.push(c != null && c >= 0 && c < 80 ? c : NaN); } });
  const good = v.filter(q => q === q).length; if (good < 2000) return { error: 'Fewer than 2,000 good hours. A year has 8,760.' }; const rec = { t0: t0 == null ? Date.UTC(2020, 0, 1) : t0, h: sp[0].h || 100, v: Float32Array.from(v), dir: Float32Array.from(dir), T: null, P: null }; if (sp[1] && sp[1].h && sp[1].h < rec.h) { rec.lo = Float32Array.from(lo); rec.hLo = sp[1].h; } return { rec, n: good };
}
app.readWind = readWind;
async function importSurvey() {
  if (!app.d.rings.length) { toast('Draw the boundary first.', 'warn'); return; } const f = await pickFile('.csv,.xyz,.txt,.asc'); if (!f) return; const B = FL.box(app.d.rings), r = window.FarmHeights.survey(await f.text(), B, app.data.S.G ? Math.min(10, app.data.S.G.cell) : 10); if (!r || r.error) { toast(r && r.error || 'That survey could not be read.', 'bad'); return; } app.data.S.survey = r; keep('survey', { sig: JSON.stringify(app.d.at), r }); app.onData(); toast('Your survey heights are in use.');
}
addEventListener('dragover', e => { if (e.dataTransfer && [...e.dataTransfer.types].includes('Files')) { e.preventDefault(); stage.classList.add('is-drop'); } }); addEventListener('dragleave', e => { if (!e.relatedTarget) stage.classList.remove('is-drop'); });
addEventListener('drop', e => { stage.classList.remove('is-drop'); const f = e.dataTransfer && e.dataTransfer.files[0]; if (f) { e.preventDefault(); openFile(f); } });

/* ── Files and links out ── */
const exporter = () => import('./export.js').then(m => m.create(app));
async function take4(what) { try { await (await exporter()).take(what); } catch (e) { console.warn('[Wind farm]', e); toast('That file could not be made: ' + e.message, 'bad'); } }
app.take = take4;
async function share() { const c = document.querySelector('[data-share="tool"]'); try { const l = await SharedShare.shareLink(c); await copy(l, 'Link copied.'); } catch (e) { toast('This link could not be made: ' + e.message, 'bad'); } }
async function copy(t, say) { try { await navigator.clipboard.writeText(t); toast(say); } catch (e) { window.prompt('Copy this link:', t); } }
// The cards of the Sheets tab come with the module that makes the files, loaded when the tab first opens
let deliver = null; app.sheetList = () => { if (deliver) return deliver.cards(app); import('./deliver.js').then(m => { deliver = m; app.refreshSheets(); }, e => console.warn('[Wind farm]', e)); return []; };
app.refreshSheets = () => { if (side.now === 'sheets') panel(); };
app.report = ToolReport.attach({ tool: 'wind-farm-optimiser/builder', report: 'energy-yield-report', button: $('wfRepYield'), files: ['report-eq.js', 'report-yield.js'], label: false, staleTitle: 'It needs turbines and wind first.',
  state: () => (app.E.R && app.E.R.n && app.E.wind() ? 'ready' : 'stale'), data: () => ({}), prepare: input => import('./yield.js').then(m => { input.x = m.facts(app); input.checked = m.CHECKED; }) });
$('wfRepYield').addEventListener('click', () => { $('wfMenu').hidden = true; $('wfExport').setAttribute('aria-expanded', 'false'); });

/* ── Opening ── */
app.empty = () => { app.data.clear(); app.d = fresh(); app.sel = null; app.found = app.base = app.foundFor = null; app.look = null; app.compare(false); project(); app.hist.commit(); app.E.R = null; app.show('map'); app.fit(); refresh(); };
app.openQuick = async (key, quiet) => {
  $('wfLoad').hidden = false; $('wfLoad').textContent = 'Opening…'; let q; try { q = await app.data.quick(key); } catch (e) { console.warn('[Wind farm]', e); toast('That site could not be opened. Check the connection.', 'bad'); load(); return false; } if (!q) return false; load();
  app.d = unpack(q.design); app.d.src = key; app.quickBase = JSON.parse(JSON.stringify(app.d)); app.found = q.found || null; app.foundFor = null; app.base = q.found ? q.found.base || null : null; app.sel = null; app.compare(false); project(); app.hist.commit(); app.E.run(); app.show('plan'); app.fit(); refresh(); if (!quiet) toast(q.name + ' opened.'); return true;
};
/* A saved state, from the cache, a file or a link. o: { d, view, ui } */
async function open(o) {
  const src = o && o.d && o.d.src; app.d = unpack(o && o.d); app.sel = null; app.found = app.base = null; app.foundFor = (o && typeof o.asked === 'string' && o.asked.slice(0, 24)) || null; project();
  if (src && src !== app.data.S.quick) { try { const q = await app.data.quick(src); app.quickBase = unpack(q.design); app.quickBase.src = src; } catch (e) { app.d.src = null; } } else if (!src && app.data.S.quick) app.data.clear();
  if (o && o.ui) for (const k in app.ui) if (k in o.ui) app.ui[k] = o.ui[k];
  silent = true; app.hist.commit(); app.hist.clear(); silent = false; const f = await kept('found'); if (f && f.sig && f.sig === sigOf()) { app.found = f.f; app.base = f.f.base || null; }
  if (app.d.wind.own) { const w = await kept('own-wind'); if (w && w.name === app.d.wind.own.name) app.data.S.own = w.pack; } const s = await kept('survey'); if (s && s.sig === JSON.stringify(app.d.at) && app.d.at) app.data.S.survey = s.r;
  app.E.run(); app.show(o && o.view ? o.view : app.d.items.length ? 'plan' : 'map'); app.fit(); app.data.need(); refresh();
}
app.open = open; app.snapshot = () => ({ d: pack(app.d), asked: (app.found ? app.found.asked : app.foundFor) || undefined, view: app.view === '3d' ? 'plan' : app.view, ui: { colour: app.ui.colour, snap: app.ui.snap, snapMap: app.ui.snapMap, labels: app.ui.labels, windDir: app.ui.windDir, earthShow: app.ui.earthShow, contour: app.ui.contour, roads: app.ui.roads } });

/* ── Buttons ── */
const pal = dock($('wfPal'), () => { status(); }), sideDock = dock($('wfSide'), () => { status(); });
const palTabs = tabs($('wfPal'), 'pal-', () => { if (innerWidth < 768) { pal.fold(false); sideDock.fold(true); } });
palTabs.pick('parts', true); side.pick('design', true); palette.draw();
document.querySelectorAll('[data-phone]').forEach(b => b.addEventListener('click', () => { palTabs.pick(b.dataset.phone); pal.fold(false); sideDock.fold(true); }));
if (innerWidth < 1001) pal.fold(true);
if (innerWidth < 768) sideDock.fold(true);
$('wfViews').addEventListener('click', e => { const b = e.target.closest('[data-view]'); if (b) app.show(b.dataset.view); });
$('wfUndo').addEventListener('click', () => app.hist.undo()); $('wfRedo').addEventListener('click', () => app.hist.redo());
const zoom = f => { if (app.view === 'section') app.sec.zoomBy(f); else if (app.view === '3d') app.v3 && app.v3.zoom(f); else { const i = app.inset(), V = app.map.V; app.map.zoom(f, i.l + (V.w - i.l - i.r) / 2, i.t + (V.h - i.t - i.b) / 2); } };
$('wfZoomIn').addEventListener('click', () => zoom(1.3)); $('wfZoomOut').addEventListener('click', () => zoom(1 / 1.3)); $('wfFit').addEventListener('click', () => app.fit());
$('wfQuick').addEventListener('click', () => app.windows.quick()); $('wfGo').addEventListener('click', () => app.windows.optimise()); $('wfOpen').addEventListener('click', () => openFile()); $('wfClear').addEventListener('click', () => app.windows.clear());
$('wfSave').addEventListener('click', () => { save(new Blob([JSON.stringify({ tool: 'wind-farm-optimiser', kind: 'scenario', version: 1, savedAt: new Date().toISOString(), state: app.persist.snapshot() }, null, 1)], { type: 'application/json' }), slug(app.title()) + '.json'); toast('Saved to your downloads.'); });
menu($('wfExport'), $('wfMenu'), k => { if (k === 'share') share(); else if (k === 'ai') import('./agent.js').then(m => { const l = m.linkOf(app); copy(l, 'AI link copied.'); }); else take4(k); });
$('wfFootMore').addEventListener('click', () => { const f = $('wfFoot'), on = !f.classList.contains('is-open'); f.classList.toggle('is-open', on); $('wfFootMore').setAttribute('aria-expanded', on); });
document.addEventListener('keydown', e => { if (dialogOpen() || e.target.closest('input,select,textarea,[contenteditable]')) return; const v = { 1: 'map', 2: 'plan', 3: 'earth', 4: 'section', 5: '3d' }[e.key]; if (v && !e.ctrlKey && !e.metaKey && !e.altKey) { app.show(v); return; } if (e.target.closest('button') && (e.key === 'Enter' || e.key === ' ')) return; app.edit.key(e); });
new MutationObserver(() => { app.plan.reset(); barHtml = ''; refresh(); app.redraw(); if (app.v3) app.v3.theme(); }).observe(document.body, { attributes: true, attributeFilter: ['class'] });
addEventListener('resize', () => { status(); viewbar(); app.redraw(); });

/* ── Start ── */
let first = null, started = false;
app.persist = Persist.init('windfarm', { extra: { save: () => app.holding || app.snapshot(), restore: o => { if (started) app.opening = open(o); else first = o; } }, onRestore: () => {}, debounce: 600 });
if (window.SharedShare) SharedShare.state({ save: () => app.persist.snapshot(), load: s => { app.persist.load(s); return app.opening; } });
export const boot = (async () => {
  project(); const c = await (await fetch(new URL('../../turbines.json', import.meta.url))).json(); app.catalogue = c.turbines; app.catalogueRead = c.read; app.ready = true; started = true; app.map.size();
  const linked = window.SharedAgent && SharedAgent.link; if (first && first.d) await open(first); else { app.show('map'); app.fit(); if (!linked && !/[?&](demo|embed)/.test(location.search) && !/#(open|load|s)=?/.test(location.hash)) app.windows.quick(); }
  app.started = true; document.documentElement.classList.add('wf-ready'); return app;
})();
app.boot = boot;
// What the tour reaches for (tour.js)
app.docks = { pal, side: sideDock, tab: side, palTab: palTabs }; app.panel = panel; app.closeDialog = closeDialog; app.isEmpty = () => isEmpty(app.d);
void turbs; void STREET;
