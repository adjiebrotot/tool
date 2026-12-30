/* Solar Farm Site Optimiser: taking the design away. Drawings and the report as PDF through page-pdf, the drawings as DXF,
 * the layout as KML and GeoJSON, the figures as CSV and the 3D view as a picture. */
import { S, on } from './state.js';
import { $, $$, toast, fmt } from '../../../farm-kit/builder-shell.js';
import { deps, number } from './sheets.js';
import { drawings, fit, picture, soilPicture, INKS } from '../../../farm-kit/drawings.js';
import { STANDARDS, Sheet } from '../../../farm-kit/sheet.js';
import { pages, csv } from './yield.js';
import { kml, geojson, tablesCsv } from './layout-files.js';
import { drawModel, project, siteText, setStandards, PAGE } from './model.js';
setStandards(STANDARDS);

const slug = s => String(s).trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'solar-farm';
export const file = (kind, ext) => { const p = project(), t = siteText(); return `${slug(t && !p.includes(t) ? `${p} ${t}` : p).slice(0, 70)}-${kind}.${ext}`; };
export function save(blob, name) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 20000); }
const words = (s, name, type = 'text/plain') => save(new Blob([s], { type: type + ';charset=utf-8' }), name);

let last = { fig: null }; const key = m => JSON.stringify([m.meta, m.every, m.scale, m.paper, m.std, S.doc.qs]);
/* The set of drawings for the design on the page, kept while nothing they show changes. */
export function set() { const m = drawModel(), k = key(m); if (last.fig !== S.fig || last.k !== k || last.keep !== S.doc.parts.length + ':' + S.doc.rings.length) last = { fig: S.fig, k, keep: S.doc.parts.length + ':' + S.doc.rings.length, d: drawings(m), m }; return last.d; }
let fitted = {}; const pickOf = () => { if (!S.fig || !S.fig.pdc) return null; const m = drawModel(), k = key(m) + S.doc.rings.length; if (fitted.k !== k || fitted.f !== S.fig) fitted = { k, f: S.fig, v: fit(m) }; return { scale: `1:${fitted.v.scale}`, paper: fitted.v.paper }; };
deps.plan = deps.cut = pickOf;

const pdf = (sheets, title, name, first) => ToolReport.make({ title: 'Making your PDF', file: name, failed: 'The PDF could not be made', first, files: ['../../page-pdf/page-pdf.js'], run: at => PagePDF.sheets(sheets, { title, creator: PAGE, cancelled: at.stopped, onProgress: at.to }) });
const paged = l => l.map(s => ({ svg: s.svg(), w: s.W, h: s.H }));
const dxf = async kind => { const { layoutDxf } = await import('../../../farm-kit/dxf.js'); words(layoutDxf(drawModel(), kind), file(kind === 'cut' ? 'cut-and-fill' : 'plan', 'dxf'), 'application/dxf'); };
/* The 3D pictures, or none where this browser can't draw them: the report stands without them. */
const steps3 = async () => { try { return (await import('./scene.js')).forReport(); } catch (e) { console.error(e); return null; } };
const report = pics => pages(pics).map(s => ({ svg: s.svg(), w: s.W, h: s.H }));
export const JOBS = {
  'plan-pdf': () => pdf(paged(set().plan), `${project()}: plan drawing`, file('plan', 'pdf'), 'Drawing the plan…'),
  'cut-pdf': () => pdf(paged(set().cut), `${project()}: cut and fill drawing`, file('cut-and-fill', 'pdf'), 'Drawing the cut and fill…'),
  'plan-dxf': () => dxf('plan'), 'cut-dxf': () => dxf('cut'),
  'yield-pdf': async () => pdf(report(await steps3()), `${project()}: energy yield report`, file('energy-yield', 'pdf'), 'Writing the report…'),
  'yield-csv': () => words(csv(), file('energy-yield', 'csv'), 'text/csv'),
  '3d': async () => { const c = (await import('./scene.js')).sheet(); save(await new Promise(r => c.toBlob(r, 'image/png')), file('3d-steps', 'png')); },
  'kml': () => words(kml(), file('layout', 'kml'), 'application/vnd.google-earth.kml+xml'), 'geojson': () => words(JSON.stringify(geojson()), file('layout', 'geojson'), 'application/geo+json'), 'csv': () => words(tablesCsv(), file('tables-and-costs', 'csv'), 'text/csv'),
  /* The 3D picture, both drawings and the report, one after the other. */
  'all': async () => { await JOBS['3d'](); const d = set(), l = [...paged(d.plan), ...paged(d.cut), ...report(await steps3())]; await pdf(l, `${project()}: drawings and energy yield report`, file('drawings-and-report', 'pdf'), 'Drawing the sheets…'); }
};
export async function take(kind) {
  if (S.busy || !S.fig) { toast('The figures are still being worked out. Try again in a moment.', { kind: 'warn' }); return; }
  try { await JOBS[kind](); } catch (e) { console.error(e); toast('That file could not be made here.', { kind: 'warn' }); }
}
/* The plan as one plain picture with its key and figures: what the Share menu downloads, copies and embeds. */
function planSheet() {
  const m = drawModel(), f = S.fig, b = m.rings.flat().reduce((a, p) => [Math.min(a[0], p[0]), Math.min(a[1], p[1]), Math.max(a[2], p[0]), Math.max(a[3], p[1])], [1e9, 1e9, -1e9, -1e9]), H = 150, tall = H - 26, wide = Math.max(70, Math.min(190, tall * (b[2] - b[0]) / (b[3] - b[1]))), s = new Sheet('A4'), key = wide + 14; s.W = key + 62; s.H = H; const t = (a, x, y, h = 2.1, o = {}) => s.text(a, x, y, { h, ...o });
  t(project() + (siteText() && !project().includes(siteText()) ? `, ${siteText()}` : ''), 6, 10, 3, { b: true }); s.rect(6, 15, wide, tall, { w: 0.15, c: '#cfd4de' }); picture(s, [8, 17, 4 + wide, 13 + tall], m);
  const l = [['Panels', `${fmt(f.pdc, 1)} MW`], ['Grid connection', `${fmt(m.mw)} MW`], ['Tables', fmt(f.tables)], [S.pick.inv === 'string' ? 'Transformer stations' : 'Inverter stations', fmt(f.stations.length)], ['Row spacing', `${fmt(f.pitch, 2)} m`], ['Yearly energy', `${fmt(f.mwh / 1000)} GWh`], ['Medium voltage cable', `${fmt(f.cable.length / 1000, 1)} km`]]; l.forEach(([a, v], i) => { const y = 21 + i * 7.6; t(a, key, y); t(v, s.W - 6, y, 2.1, { a: 'r', b: true }); s.line([[key, y + 3], [s.W - 6, y + 3]], { w: 0.1, c: '#d5dbe8' }); }); let y = 21 + l.length * 7.6 + 6; const mark = (n, d) => { d(y - 1); t(n, key + 12, y); y += 6.4; }; mark('Tables', q => s.rect(key, q - 1.4, 8, 2.8, { fill: '#3a72c9', c: null })); f.circuits.slice(0, 6).forEach(c => mark(`Circuit ${c.id}`, q => s.line([[key, q], [key + 8, q]], { w: 0.5, c: INKS[f.circuits.indexOf(c) % INKS.length] }))); mark('Boundary', q => s.line([[key, q], [key + 8, q]], { w: 0.35, dash: '1.8 0.5 0.4 0.5' })); mark('Kept clear', q => { for (let i = 0; i < 6; i++) s.line([[key + i * 1.4, q + 1.4], [key + 1.2 + i * 1.4, q - 1.4]], { w: 0.12, c: '#8a8f99' }); });
  t('Concept layout on open data. Map © OpenStreetMap contributors. tool.adjiebrotots.com/solar-farm-optimiser', 6, H - 5, 1.7, { c: '#6b7488' }); return s;
}
const planText = () => planSheet().svg();
export function sharePicture() {
  const e = document.getElementById('planPicture'); if (!S.fig || !S.fig.pdc) { e.innerHTML = ''; e.setAttribute('data-share-sig', ''); return; } const s = planSheet(), d = new DOMParser().parseFromString(s.svg(), 'image/svg+xml').documentElement; e.setAttribute('viewBox', `0 0 ${s.W} ${s.H}`); e.setAttribute('width', Math.round(s.W * 4)); e.setAttribute('height', Math.round(s.H * 4)); e.setAttribute('font-family', d.getAttribute('font-family')); e.replaceChildren(...d.childNodes); e.setAttribute('data-share-sig', [S.fig.tables, S.fig.stations.length, Math.round(S.fig.mwh), Math.round(S.fig.npc)].join(':'));
}
async function planCanvas(k = 9) { const s = planSheet(), u = URL.createObjectURL(new Blob([s.svg()], { type: 'image/svg+xml' })), i = new Image(); try { await new Promise((r, x) => { i.onload = r; i.onerror = x; i.src = u; }); const c = Object.assign(document.createElement('canvas'), { width: s.W * k, height: s.H * k }); c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); return c; } finally { URL.revokeObjectURL(u); } }
document.getElementById('planSvg').onclick = () => words(planText(), file('plan-picture', 'svg'), 'image/svg+xml'); document.getElementById('planPng').onclick = async () => save(await new Promise(async r => (await planCanvas()).toBlob(r, 'image/png')), file('plan-picture', 'png')); document.getElementById('planCopy').onclick = e => SharedShare.copyImage(() => planCanvas(), e.currentTarget);

/* Small pictures on the Sheets cards, drawn from the same design. */
export function thumbs() {
  if (!S.fig) return; const at = k => document.querySelector(`[data-thumb="${k}"]`), m = drawModel(), mini = (k, f) => { const e = at(k); if (!e) return; const s = new Sheet('A4'); s.W = 60; s.H = 42; f(s); e.innerHTML = s.svg().replace(/width="[\d.]+mm" height="[\d.]+mm"/, 'width="100%" height="100%"'); };
  mini('plan', s => { s.rect(1, 1, 58, 40, { w: 0.4 }); picture(s, [3, 3, 40, 39], m); for (let i = 0; i < 7; i++) s.line([[44, 6 + i * 2.6], [56 - (i % 3) * 2, 6 + i * 2.6]], { w: 0.3, c: '#9aa3b5' }); s.rect(43, 30, 14, 9, { w: 0.35 }); });
  if (S.h) mini('cut', s => { s.rect(1, 1, 58, 40, { w: 0.4 }); soilPicture(s, [3, 3, 40, 39], m); for (let i = 0; i < 4; i++) { s.rect(44, 6 + i * 4, 5, 2.6, { fill: ['#fbdcc8', '#dd6d4b', '#9cc4e2', '#2569b0'][i], c: null }); s.line([[51, 7.3 + i * 4], [56, 7.3 + i * 4]], { w: 0.3, c: '#9aa3b5' }); } s.rect(43, 30, 14, 9, { w: 0.35 }); });
  mini('yield', s => { s.rect(16, 1, 28, 40, { w: 0.3, fill: '#fff' }); s.line([[19, 6], [34, 6]], { w: 0.9, c: '#14213d' }); const c = S.fig.chain, t = Math.max(...c.map(q => q.v)); c.forEach((q, i) => s.rect(19, 10 + i * 1.7, 21 * q.v / t, 1.2, { fill: i && i < c.length - 1 ? '#aac2ee' : '#3a72c9', c: null })); });
  mini('3d', s => block(s, m));
}
/* A tilted sketch of the farm: the 3D view itself is only started when it is asked for. */
function block(s, m) { const b = m.rings.flat().reduce((a, p) => [Math.min(a[0], p[0]), Math.min(a[1], p[1]), Math.max(a[2], p[0]), Math.max(a[3], p[1])], [1e9, 1e9, -1e9, -1e9]), q = 0.06 * Math.max(b[2] - b[0], b[3] - b[1]), c = [[b[0] - q, b[1] - q], [b[2] + q, b[1] - q], [b[2] + q, b[3] + q], [b[0] - q, b[3] + q]], iso = p => [0.82 * p[0] - 0.6 * p[1] * -1, 0.34 * p[0] - 0.42 * p[1]], e = c.map(iso), x0 = Math.min(...e.map(p => p[0])), x1 = Math.max(...e.map(p => p[0])), y0 = Math.min(...e.map(p => p[1])), y1 = Math.max(...e.map(p => p[1])), f = Math.min(56 / (x1 - x0), 34 / (y1 - y0)), to = p => { const v = iso(p); return [30 + (v[0] - (x0 + x1) / 2) * f, 19.5 + (v[1] - (y0 + y1) / 2) * f]; }, g = c.map(to), d = 2.6, down = p => [p[0], p[1] + d]; s.line([g[0], g[1], down(g[1]), down(g[0])], { close: true, fill: '#dfca98', c: null }); s.line([g[1], g[2], down(g[2]), down(g[1])], { close: true, fill: '#8b7d5f', c: null }); s.line(g, { close: true, fill: '#b3ae9c', c: null }); m.rings.forEach(r => s.line(r.map(to), { close: true, fill: '#b0a76c', c: '#16150f', w: 0.25 })); const T = m.fig.T, l = []; for (let j = 0; j < T.n; j += Math.max(1, Math.round(T.n / 700))) { const [w, h] = m.size(j), fx = w > h; l.push(fx ? [to([T.x[j] - w / 2, T.y[j]]), to([T.x[j] + w / 2, T.y[j]])] : [to([T.x[j], T.y[j] - h / 2]), to([T.x[j], T.y[j] + h / 2])]); } s.lines(l, { w: 0.3, c: '#2f62bd' }); m.fig.circuits.forEach(q2 => s.lines(q2.segs.filter(v => v.pts).map(v => v.pts.map(to)), { w: 0.25, c: '#e8611c' })); }
