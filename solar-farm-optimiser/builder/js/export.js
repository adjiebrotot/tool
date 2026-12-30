/* Solar Farm Site Optimiser: taking the design away. Drawings and the report as PDF through page-pdf, the drawings as DXF,
 * the layout as KML and GeoJSON, the figures as CSV and the 3D view as a picture. */
import { S, on } from './state.js';
import { $, $$, toast } from '../../../farm-kit/builder-shell.js';
import { deps, number } from './sheets.js';
import { drawings, fit, picture, soilPicture } from '../../../farm-kit/drawings.js';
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
  if (S.stale || S.busy) { toast('The figures are still being worked out. Try again in a moment.', { kind: 'warn' }); return; }
  try { await JOBS[kind](); } catch (e) { console.error(e); toast('That file could not be made here.', { kind: 'warn' }); }
}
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
