/* Solar Farm Site Optimiser: the builder's start. It joins the fields, the drawing, the panels
 * and the worker, and puts back what was last on the page. */
import { S, on, emit, changed, undo, restore, save, setPersist, refresh, sync, hold, release, unsettle, sought, question, landBox, choose, setSite, startTilt, saveSoon, blank } from './state.js';
import { $, $$, esc, toast, dialog, closeDialog, menu, dock, tabs, phone, debounce, pickFile, download, make } from './dom.js';
import { icon } from '../../components/icons.js';
import { mount as mountStage, map, live } from './stage.js';
import { handlers, keys, start, stop as stopTool, finish } from './tools.js';
import { mountSection, build as buildSection, fit as fitSection } from './section.js';
import { item, outline } from './items.js';
import { palette } from './palette.js';
import { inspect } from './inspect.js';
import { siteForm, wireSite, goTo, fresh, shapes, loadSurvey } from './site.js';
import { wireMoney, money } from './money.js';
import { wireChecks } from './checks.js';
import { wireOverlay, refresh as overlay } from './overlay.js';
import { wireSheets, sheets } from './sheets.js';
import { run, show, results } from './optimise.js';
import { gather, forget } from './data.js';
import { STORED, stored } from './stored.js';
import { work } from './engine.js';
import { el, put, num, on as isOn, pick as field } from './inputs.js';
import { box, plane, area, crossing } from '../../sf-land.js';
import { agent } from './agent.js';

const TOOL = 'solar-farm-optimiser', app = $('#fkApp'), stage = $('#fkStage'), three = $('#fkThree'), sec = make('<div class="fk-stage" id="fkSec" tabindex="0" aria-label="The section" hidden></div>'); stage.after(sec);

/* ── The drawing and its room ── */
mountStage(stage, handlers); const secMap = mountSection(sec); let v3 = null;
const moved = () => { if (pads()) map.paint(); }, palDock = dock($('#fkPalette'), () => moved()), sideDock = dock($('#fkSide'), () => moved()); if (innerWidth < 1001) palDock.fold(true); if (phone()) sideDock.fold(true);
function pads() { const small = phone(), L = $('#fkPalette'), R = $('#fkSide'), l = !small && !palDock.folded && !L.classList.contains('is-free') ? L.offsetWidth + 24 : 12, r = !small && !sideDock.folded && !R.classList.contains('is-free') ? R.offsetWidth + 24 : 12, t = (small ? 150 : innerWidth > 1420 ? 122 : 172) + ($('.sf-strip') ? 66 : 0), b = small ? palDock.folded && sideDock.folded ? 160 : map.host.clientHeight / 2 + 20 : 60; const p = [t, r, b, l], same = map.pads.join() === p.join(); map.pads = p; if (secMap) secMap.pads = p; if (v3) v3.pads(p); return !same; }
export function fit() { pads(); if (S.view === 'sec') return fitSection(); if (S.view === '3d') return v3 && v3.fit(); let b = landBox(); const g = S.doc.grid; if (b && g && Math.hypot(g.x - (b[0] + b[2]) / 2, g.y - (b[1] + b[3]) / 2) < 6000) b = [Math.min(b[0], g.x - 40), Math.min(b[1], g.y - 40), Math.max(b[2], g.x + 40), Math.max(b[3], g.y + 40)]; map.fit(b || [-1500, -1500, 1500, 1500]);
  // No corner of the land under a card: the drawing moves up until it is clear.
  for (let n = 0; n < 6 && !phone() && covered(); n++) { map.pads[2] += 28; map.fit(b); } seat = [map.x, map.y, map.k].join(); }
// The cards come with the figures, after the drawing was placed: it moves clear of them unless the reader has moved it since.
let seat = ''; const reseat = () => { if (['plan', 'earth'].includes(S.view) && !phone() && seat === [map.x, map.y, map.k].join() && covered()) fit(); };
const covered = () => { const o = stage.getBoundingClientRect(), C = $$('.fk-tile').map(e => e.getBoundingClientRect()).filter(r => r.width); return S.doc.rings.some(r => r.some(p => { const [x, y] = map.to(...p); return C.some(c => x + o.left > c.left - 6 && x + o.left < c.right + 6 && y + o.top > c.top - 6 && y + o.top < c.bottom + 6); })); };
addEventListener('resize', debounce(() => { pads(); map.paint(true); secMap.paint(true); }, 80));

/* ── Views ── */
const BAR = { map: 'barMap', plan: 'barPlan', earth: 'barEarth', sec: 'barSec', '3d': 'bar3d' };
export async function view(v) {
  if (!BAR[v]) v = 'map'; const was = S.view; S.view = v; $$('#fkViews .seg-btn').forEach(b => { const o = b.dataset.view === v; b.classList.toggle('active', o); b.setAttribute('aria-pressed', String(o)); }); for (const [k, id] of Object.entries(BAR)) el(id).hidden = k !== v; app.dataset.view = v; stopTool(true); live.paint = null;
  stage.hidden = v === 'sec' || v === '3d'; sec.hidden = v !== 'sec'; three.hidden = v !== '3d'; const c = $('#fkCredit'); c.hidden = v !== 'map'; if (v !== 'sec') $('.sf-depth').hidden = true; if (v === 'sec') { if (was !== v && S.sel.size) { const c = S.sel.size === 1 && item([...S.sel][0]); if (!c || c.type !== 'part') S.sel.clear(); } secMap.size(); buildSection(was !== v); } if (v !== was) { if (v !== '3d' && v3) v3.rest(); if (['map', 'plan', 'earth'].includes(v)) { map.size(); if (was === 'map' || !S.shown) { S.shown = true; } } }
  if (v === '3d') { try { if (!v3) { three.classList.add('is-loading'); v3 = await (await import('./scene.js')).open(three); three.classList.remove('is-loading'); pads(); } if (S.view === '3d') v3.show(); } catch (e) { console.error(e); three.classList.remove('is-loading'); toast('The 3D view could not start here. Every other view still works.', { kind: 'warn' }); if (S.view === '3d') view(was === '3d' ? 'plan' : was); return; } }
  inspect(); overlay(); emit('view:done', v); map.paint(true);
}
$('#fkViews').addEventListener('click', e => { const b = e.target.closest('[data-view]'); if (b) view(b.dataset.view); }); on('view', view); on('fit', fit); on('zoomto', ids => { const b = box([].concat(ids).map(i => item(i)).filter(Boolean).map(outline).filter(r => r && r.length)); if (b && isFinite(b[0])) { const m = Math.max(80, (b[2] - b[0]) * 0.6); map.fit([b[0] - m, b[1] - m, b[2] + m, b[3] + m]); } });
$('#fkCredit').innerHTML = '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors';
$('#fkZoomIn').onclick = () => S.view === '3d' ? v3 && v3.zoom(1.3) : (S.view === 'sec' ? secMap : map).zoom(1.35); $('#fkZoomOut').onclick = () => S.view === '3d' ? v3 && v3.zoom(1 / 1.3) : (S.view === 'sec' ? secMap : map).zoom(1 / 1.35); $('#fkFit').onclick = fit;
$('#mapTool').addEventListener('click', e => { const t = (e.target.closest('[data-tool]') || {}).dataset; if (!t) return; if (t.tool === 'select') stopTool(); else if (t.tool === 'edit') start('edit'); else start(S.doc.rings.length ? 'keep' : 'boundary'); });
for (const i of ['mapLabels', 'planColour', 'earthShow', 'earthEvery', 'earthTables']) el(i).addEventListener('change', () => { map.paint(); overlay(); }); for (const i of ['secPick', 'secSun', 'secBefore']) el(i).addEventListener('change', () => { buildSection(i === 'secPick'); inspect(); overlay(); }); on('along', () => {});
$('#fkDrawDone').onclick = finish; $('#fkDrawStop').onclick = () => stopTool();

/* ── The panels ── */
const palTab = tabs($('#fkPalette'), 'pal-'), sideTab = tabs($('#fkSide'), 'tab-', k => { if (k === 'sheets') sheets(); if (k === 'money') money(); if (phone()) { palDock.fold(true); sideDock.fold(false); } });
palette({ see: (ok, go) => { if (!ok.includes(S.view)) view(go); }, open: () => openFile('.kml,.geojson,.json'), survey: loadSurvey }); on('tab', k => { sheet(k); });
$('#fkParts').onclick = () => sheet('parts');
/* On a phone a tab opens over the lower half; on a wide screen it just comes forward. */
function sheet(k) { if (!phone()) { if (k && k !== 'parts') { sideTab.pick(k); if (sideDock.folded) sideDock.fold(false); } return; } if (k && k !== 'parts') sideTab.pick(k); else { sideDock.fold(true); palDock.fold(!k); } }
on('sheet', sheet); on('draw', k => { if (!['map', 'plan', 'earth'].includes(S.view) || k === 'boundary') view('map'); start(k); });
$('#fkFootMore').onclick = () => { const o = $('#fkFoot').classList.toggle('is-open'); $('#fkFootMore').setAttribute('aria-expanded', String(o)); };

/* ── Fields ── */
const SEG = $$('select[data-seg]'); function segs() { for (const s of SEG) if (!s._seg) s._seg = SharedSeg.fromSelect(s, { ariaLabel: (document.querySelector(`label[for="${s.id}"]`) || {}).textContent, labelOf: o => o.textContent }); }
/* My own panel stands in the list all along, so a saved choice of it is never lost, and shows while it is on. */
function ownPanel() {
  const s = el('panel'), o = s.querySelector('option[value="own"]'), n = el('nameOwn').value.trim() || 'My panel', shown = isOn('ownOn'); if (o.textContent !== n) o.textContent = n;
  if (!shown && s.value === 'own') s.value = 'one'; s.closest('.field-row').classList.toggle('sf-no-own', !shown);
}
const PICKS = new Set(['cover', 'pitch', 'panelMW']), quiet = new Set(['sheetTitle', 'project', 'siteName', 'sheetNo', 'revision', 'designed', 'checked', 'status', 'sheetDate', 'standard', 'paper', 'sheetScale', 'contourEvery', 'uKind', 'uAll', 'uSun', 'uPlane', 'uShade', 'uPanel', 'uPower', 'uYear']);
$('#fkSide').addEventListener('input', e => { const t = e.target; if (t.closest('[data-no-persist]') && t.id !== 'pitch' && t.id !== 'gridMW2') return; if (t.type === 'search' || !t.id || t.dataset.f || t.id === 'gridAt' || t.tagName === 'SELECT' || t.type === 'checkbox') return; edited(t); });
$('#fkSide').addEventListener('change', e => { const t = e.target; if (t.step === '1' && +t.value % 1) t.value = Math.round(t.value); if (!t.id || t.dataset.f || t.id === 'gridAt' || t.id === 'place' || t.dataset.kind || t.dataset.line || (t.closest('[data-no-persist]') && t.id !== 'pitch' && t.id !== 'gridMW2')) return; if (t.tagName === 'SELECT' || t.type === 'checkbox' || t.type === 'date' || t.id === 'pitch') edited(t); });
function edited(t) {
  const id = t.id; if (id === 'gridMW2') put('gridMW', t.value); if (id === 'pitch') sync('pitch'); if (id === 'ownOn' || id === 'nameOwn') ownPanel(); if (id === 'mount') { const m = field('mount'), p = S.pick; if (m !== 'track' && m !== 'all') put('tilt', startTilt(m, S.doc.site && S.doc.site.lat)); if (m === 'ew' && p && p.mount !== 'ew' && num('cover') < 60) put('cover', 80); if (m !== 'ew' && p && p.mount === 'ew' && num('cover') > 60) put('cover', 28); }
  if (id === 'cover' || id === 'pitch') { put('lockCover', true); } if (id === 'tilt') put('lockTilt', true); if (id === 'priceDay' && el('priceEve').value === '' ) { /* the evening follows the day until it has its own */ }
  if (quiet.has(id)) { changed('f:' + id, { quiet: true }); if (/^u[A-Z]/.test(id)) sheets(); return; } const more = PICKS.has(id) && S.doc.pick == null && S.doc.rings.length ? { pick: { pac: num('gridMW') } } : {}; changed('f:' + id, more);
}
on('change work restored', () => { const l = $('#layoutNote'), p = S.pick, f = S.fig; if (!l) return; const few = p && p.pdc && f && f.pdc ? `${(f.pdc / f.pac).toFixed(2)} MW of panels for each MW of grid.` : ''; l.textContent = few; });

/* ── Repainting after a change ── */
on('sel', () => { inspect(); if (S.view === 'sec') { buildSection(); } if (S.sel.size && !phone()) sideTab.pick('design'); map.paint(); }); on('fig', () => { if (S.view === 'sec') buildSection(); inspect(); map.paint(); setTimeout(reseat); }); on('change', () => { inspect(); map.paint(); }); on('restored', () => { ownPanel(); sync(); inspect(); siteForm(); map.paint(true); }); on('section', () => inspect());
on('undo', () => { $('#fkUndo').disabled = !undo.can.undo; $('#fkRedo').disabled = !undo.can.redo; }); const step = back => { choose(null); live.vertex = null; if (!undo.can[back ? 'undo' : 'redo']) return; const at = JSON.stringify(S.doc.site); if (back) undo.undo(); else undo.redo(); refresh(); sync(); undo.settle(); emit('change', {}); emit('work', {}); sought(); if (JSON.stringify(S.doc.site) !== at) fit(); gather(); }; $('#fkUndo').onclick = () => step(true); $('#fkRedo').onclick = () => step(false); on('back', () => step(true));
on('fence', v => { void v; }); on('refetch', () => gather(true)); on('run', run); on('trouble', e => { console.error(e); toast('Something went wrong while working this out. Undo the last change, or reload the page.', { kind: 'bad' }); });
on('stale', () => { $('#fkRun').classList.toggle('needs-run', !!(S.stale && !S.searching)); }); on('searching', () => { $('#fkRun').classList.toggle('needs-run', !!(S.stale && !S.searching)); $('#fkRun').title = S.searching ? 'Show the search' : 'Find the layout with the best net present cost'; });
$('#fkRun').onclick = () => S.searching ? show() : S.results && !S.stale ? results() : run();
document.addEventListener('themechange', () => repaint()); new MutationObserver(() => repaint()).observe(document.body, { attributes: true, attributeFilter: ['class'] }); let mode = document.body.classList.contains('light'); function repaint() { const m = document.body.classList.contains('light'); if (m === mode) return; mode = m; map.paint(true); secMap.paint(true); overlay(); if (v3) v3.theme(); }

/* ── Opening ── */
/* A Quick Start opens from the page's defaults, with its data beside it. */
let defaults = null;
export async function quick(key) {
  const q = STORED[key]; if (!q) return false; let f; try { f = await stored(key); } catch (e) { toast('The stored site did not load. Check the connection and try again.', { kind: 'bad' }); return false; }
  forget(); persist.load({ __fields: { ...defaults, 'v:wxYear': String(f.yr) }, __extra: '' }); restore(structuredClone(f.doc)); S.doc.qs = key; for (const [k, v] of Object.entries(f.set)) put(k, v); S.doc.found = f.found; const p = S.doc.pick; if (p) { put('cover', p.cover); if (p.pdc) put('panelMW', p.pdc); if (p.tilt) put('tilt', p.tilt); }
  after(); return q.name;
}
function empty() { forget(); persist.load({ __fields: defaults, __extra: '' }); restore(blank()); after(); }
/* What follows whenever another design comes onto the page. */
let linked = null, opened = 0;
function after(o = {}) { const was = linked, my = ++opened; linked = null; S.sel.clear(); live.vertex = null; S.fig = null; S.results = null; if (!S.P) setSite(...home()); ownPanel(); refresh(); sync(); emit('restored'); if (!o.first) undo.commit('open'); persist.schedule(); if (S.doc.pick && (was == null || question() === was)) hold(); else unsettle(); pads(); view(S.doc.rings.length ? S.doc.pick ? 'plan' : 'map' : 'map'); fit(); gather().then(() => { if (my === opened) release(); }); if (!S.doc.rings.length) emit('fig'); saveSoon(); }
/* Where an empty map opens: on the reader's side of the world. */
function home() { const o = -new Date().getTimezoneOffset() / 60; return o > 6 && o < 9 ? [112.7, -7.2] : o >= 9 ? [146, -33] : o > 3 ? [77, 22] : o > -2 ? [2, 46] : [-98, 38]; }
function quickWindow() {
  const w = dialog({ id: 'fkStart', title: 'Quick start', width: 1000, body: `<p class="sf-lead">Opens with its data stored, so nothing is downloaded. Everything can be changed after.</p><div class="sf-qs">${Object.entries(STORED).map(([k, q]) => `<button type="button" class="sf-q" data-q="${k}"><span class="sf-q-pic" data-pic="${k}"></span><b>${esc(q.name)}</b><small>${esc(q.place)}, ${esc(q.size)}</small><ul>${q.points.map(p => `<li>${esc(p)}</li>`).join('')}</ul></button>`).join('')}</div><div class="fk-acts sf-or"><button type="button" class="btn-secondary" data-empty>Start on empty land</button><button type="button" class="btn-secondary" data-file>${SharedIcon.svg('open')}Open a design, KML or GeoJSON file</button></div>` });
  for (const k of Object.keys(STORED)) stored(k).then(f => { $(`[data-pic="${k}"]`, w.body).innerHTML = picture(f); }).catch(() => {});
  w.body.addEventListener('click', async e => { const b = e.target.closest('button'); if (!b) return; closeDialog(); if (b.dataset.q) await quick(b.dataset.q); if ('empty' in b.dataset) { empty(); toast('Find a place, then draw the boundary.', { action: 'Draw it', run: () => emit('draw', 'boundary') }); } if ('file' in b.dataset) openFile(); });
}
function picture(f) { const b = box(f.doc.rings), w = b[2] - b[0], h = b[3] - b[1], m = 0.06 * Math.max(w, h), d = r => 'M' + r.map(p => `${Math.round(p[0])} ${Math.round(-p[1])}`).join('L') + 'Z'; return `<svg viewBox="${b[0] - m} ${-b[3] - m} ${w + 2 * m} ${h + 2 * m}" aria-hidden="true"><path d="${f.doc.rings.map(d).join('')}" fill="color-mix(in srgb, var(--sf-panel) 22%, transparent)" stroke="var(--sf-land)" stroke-width="2.5" vector-effect="non-scaling-stroke"/><path d="${f.doc.keep.map(k => d(k.r)).join('')}" fill="color-mix(in srgb, var(--sf-no) 30%, transparent)" stroke="var(--sf-no)" vector-effect="non-scaling-stroke"/>${f.doc.grid ? `<circle cx="${f.doc.grid.x}" cy="${-f.doc.grid.y}" r="${0.025 * Math.max(w, h)}" fill="var(--sf-grid)"/>` : ''}</svg>`; }
$('#fkQuick').onclick = quickWindow;
async function openFile(accept = '.json,.kml,.geojson') { const f = await pickFile(accept); if (!f) return; if (/\.kml$|\.geojson$/i.test(f.name)) return shapes(f); let o; try { o = JSON.parse(await f.text()); } catch (e) { return toast('That file could not be read as a design, KML or GeoJSON.', { kind: 'bad' }); } if (o && /^(FeatureCollection|Feature|Polygon|MultiPolygon|GeometryCollection)$/.test(o.type)) return shapes(f); io.load(o); }
$('#fkOpen').onclick = () => openFile(); $('#fkClear').onclick = () => { if (!S.doc.rings.length && !S.doc.parts.length && !S.doc.grid) return toast('There is nothing to clear.'); empty(); toast('Cleared.', { action: 'Bring it back', run: () => step(true) }); };
addEventListener('dragover', e => { if (e.dataTransfer && [...e.dataTransfer.types].includes('Files')) e.preventDefault(); }); addEventListener('drop', e => { const f = e.dataTransfer && e.dataTransfer.files[0]; if (!f) return; e.preventDefault(); if (/\.kml$|\.geojson$/i.test(f.name)) shapes(f); else if (/\.json$/i.test(f.name)) f.text().then(t => { const o = JSON.parse(t); if (o.type) shapes(f); else io.load(o); }).catch(() => toast('That file could not be read.', { kind: 'bad' })); });

/* ── Saving, links and the AI ── */
el('sheetDate').value = ''; let restored = false; { const f = {}; for (const e of $$('#fkSide input[id], #fkSide select[id]')) if (!e.closest('[data-no-persist]') && e.type !== 'search') f[(e.type === 'checkbox' ? 'c:' : 'v:') + (e.dataset.persist || e.id)] = e.type === 'checkbox' ? e.defaultChecked : e.tagName === 'SELECT' ? (e.querySelector('option[selected]') || e.options[0]).value : e.defaultValue; defaults = f; }
segs(); const persist = Persist.init(TOOL, { extra: { save, restore: d => { if (d && typeof d === 'object') { restore(d); restored = true; } } }, onRestore: () => { if (persist && !undo.turning) after(); } }); setPersist(persist);
const io = SharedScenario.mount(document.createElement('div'), { tool: TOOL, persist, onError: m => toast(m, { kind: 'bad' }) }); $('#fkSave').onclick = () => { io.save(); };
keys({ undo: () => step(true), redo: () => step(false), save: () => io.save(), fit, view }); on('share', () => { const b = $('#fkExportMenu [data-share-link], #fkExportMenu .btn-cluster button'); if ($('#fkExportMenu').hidden) $('#fkExport').click(); if (b) b.focus(); });
/* A link that starts from a stored site and changes what was asked of it is searched again; one that only draws it differently is not. */
agent({ quick: async k => { const n = await quick(k); if (n) { linked = question(); for (const e of ['pointerdown', 'keydown', 'dragenter']) addEventListener(e, () => { linked = null; }, { once: true, capture: true }); } return n; } });
menu($('#fkExport'), $('#fkExportMenu'), k => take(k)); $('#fkExport').addEventListener('click', async () => { (await import('./export.js')).sharePicture(); }); const take = async k => { const m = await import('./export.js'); return m.take(k); }; document.addEventListener('click', e => { const b = e.target.closest('[data-export]'); if (b && !b.disabled) take(b.dataset.export); }); $('#takeAll').onclick = () => take('all');
let drawn = false; on('thumbs', debounce(async () => { if ($('#tab-sheets').classList.contains('active') && S.fig && S.fig.pdc) { const m = await import('./export.js').catch(() => null); if (!m) return; if (!drawn) { drawn = true; sheets(); } m.thumbs(); } }, 300));

/* ── Go ── */
wireSite(); wireMoney(); wireChecks(); wireOverlay(); wireSheets(); SharedIcon.hydrate(document); const link = /[#&]load/.test(location.hash), shared = /[#&](s|embed)=/.test(location.hash);
if (restored) after({ first: true }); else if (link || shared) after({ first: true }); else { if (!S.P) setSite(...home()); after({ first: true }); quickWindow(); const asked = new URLSearchParams(location.search).get('qs'); if (asked && STORED[asked]) { closeDialog(); quick(asked); } }
undo.clear(); on('fig', () => { if (S.doc.pick && S.fig && !S.first) { S.first = true; } });
export const App = { S, view, fit, quick, run, map, get v3() { return v3; }, undo, persist, goTo, fresh, area, crossing, plane, download }; globalThis.SFApp = App; document.documentElement.dataset.ready = '1';
