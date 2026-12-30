/* The four deliverables: the 3D picture sheet, the two drawings (PDF and DXF) and the yield tables. The yield
   report itself is written by ../report-yield.js through the site's report engine (app.report). */
import { csv, save, slug, toast } from '../../../farm-kit/builder-shell.js';
import { docNo, drawings } from './sheets.js';
import { tables } from './yield.js';

const stem = (app, t) => slug(app.title()) + '-' + t;
const KIND = { plan: ['GA', 'plan drawing'], earth: ['CV', 'cut and fill drawing'] };

export async function take(app, what) {
  const [k, as] = what.split('-');
  if (what === 'yield-csv') { save(csv(tables(app)), stem(app, 'energy-yield') + '.csv'); return null; }
  if (what === 'yield-pdf') return app.report.make();
  if (k === '3d') return picture(app);
  const D = drawings(app), L = D && D[KIND[k][0]]; if (!L) { toast(app.data.S.G ? 'No turbines yet.' : 'The drawing waits for the heights.', 'warn'); return null; }
  const file = stem(app, KIND[k][1].replace(/ /g, '-'));
  if (as === 'dxf') { save(new Blob([D.dxf(KIND[k][0])], { type: 'application/dxf' }), file + '.dxf'); return null; }
  return ToolReport.make({
    title: 'Making your PDF', file: file + '.pdf', failed: 'The PDF could not be made', first: L.length > 1 ? 'Drawing the sheets…' : 'Drawing the sheet…', files: ['../page-pdf/page-pdf.js'],
    run: at => PagePDF.sheets(L.map(S => ({ svg: S.svg(), w: S.size[0], h: S.size[1] })), { title: app.title() + ', ' + KIND[k][1] + ', ' + D.no[KIND[k][0]], creator: 'tool.adjiebrotots.com/wind-farm-optimiser', cancelled: at.stopped, onProgress: at.to }),
  });
}

/* Three steps of the farm in 3D on one sheet, whether the 3D view was opened or not */
function picture(app) {
  const file = stem(app, '3d-in-three-steps') + '.png';
  return ToolReport.make({
    title: 'Making your picture', file, failed: 'The picture could not be made', other: 'The 3D view needs WebGL and one download.', first: 'Building the ground…',
    run: async at => {
      const V = await app.three(), flat = app.view !== '3d'; try { V.update(); const c = await V.sheet((f, t) => { at.to(0.15 + 0.75 * f); at.step(t); }); const blob = await new Promise((ok, bad) => c.toBlob(b => (b ? ok(b) : bad(new Error('The picture was too large.'))), 'image/png')); return at.stopped() ? null : { blob, file }; } finally { if (flat) V.pause(); }
    },
  });
}

/* ── The cards of the Sheets tab, each with its picture once it has been drawn ── */
let shown = { key: null }, making = false;
export function cards(app) {
  const D = app.E.busy ? null : drawings(app), R = app.E.R, on = !!(D && R), sheet = k => { const L = D && D[k]; return L ? `1:${String(D.scale).replace(/\B(?=(\d{3})+$)/g, ' ')} on ${D.size}${L.length > 1 ? `, ${L.length} sheets` : ''}` : on ? 'Waits for the heights' : ''; };
  if (on && shown.key !== D) { shown = { key: D }; if (!making) draw(app, D); }
  const pic = k => (shown[k] ? `<img src="${shown[k]}" alt="">` : '');
  return [
    { id: '3d', name: '3D in three steps', sub: 'Raw land, cut and fill, finished', no: docNo(app.d, '3D'), as: ['png'], pic: pic('3d') || (on ? `<img src="${block()}" alt="">` : '') },
    { id: 'plan', name: 'Plan drawing', sub: sheet('GA'), no: docNo(app.d, 'GA'), as: ['pdf', 'dxf'], pic: pic('GA') },
    { id: 'earth', name: 'Cut and fill drawing', sub: sheet('CV'), no: docNo(app.d, 'CV'), as: ['pdf', 'dxf'], pic: pic('CV') },
    { id: 'yield', name: 'Energy yield report', sub: 'A4', no: docNo(app.d, 'EY'), as: ['pdf', 'csv'], pic: pic('EY') },
  ];
}
async function draw(app, D) {
  making = true; const same = () => shown.key === D;
  for (const k of ['GA', 'CV']) { if (!D[k] || !same()) continue; await new Promise(r => setTimeout(r, 60)); try { const S = D[k][0], u = await small(S.svg({ few: true }), S.size, 288); if (same()) { shown[k] = u; app.refreshSheets(); } } catch (e) { console.warn('[Wind farm] a small picture of the sheet:', e.message); } }
  if (same()) { shown.EY = paper(); if (app.v3 && app.v3.save) try { shown['3d'] = shrink(app.v3.save(), 288); } catch (e) { shown['3d'] = ''; } app.refreshSheets(); }
  making = false; if (!same() && shown.key) draw(app, shown.key);
}
function small(svg, size, w) {
  return new Promise((ok, bad) => { const url = URL.createObjectURL(new Blob([svg.replace(/^<svg[^>]*>/, t => t.replace(/ (width|height)="[^"]*"/g, '').replace('<svg', `<svg width="${w * 3}" height="${Math.round(w * 3 * size[1] / size[0])}"`))], { type: 'image/svg+xml' })), i = new Image(); i.onload = () => { const c = document.createElement('canvas'); c.width = w * 2; c.height = Math.round(w * 2 * size[1] / size[0]); const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(i, 0, 0, c.width, c.height); URL.revokeObjectURL(url); ok(c.toDataURL('image/png')); }; i.onerror = () => { URL.revokeObjectURL(url); bad(new Error('not drawn')); }; i.src = url; });
}
const shrink = (c, w) => { const o = document.createElement('canvas'); o.width = w * 2; o.height = Math.round(w * 2 * c.height / c.width); o.getContext('2d').drawImage(c, 0, 0, o.width, o.height); return o.toDataURL('image/jpeg', 0.85); };
// The report's own picture is a page with its bars: nothing in it is a figure to read
const paper = () => 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 66"><rect width="96" height="66" fill="#fff"/><rect x="28" y="6" width="22" height="3" fill="#15192A"/><g fill="#A7BEEB"><rect x="28" y="14" width="40" height="4" fill="#3A6FC6"/><rect x="28" y="21" width="37" height="4"/><rect x="28" y="28" width="35" height="4"/><rect x="28" y="35" width="34" height="4"/><rect x="28" y="42" width="33" height="4"/><rect x="28" y="49" width="32" height="4" fill="#3A6FC6"/></g></svg>');
// And the 3D sheet's, until the view has been opened and its own picture is there
const block = () => 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 66"><rect width="96" height="66" fill="#EEF4FB"/><path d="M8 40 48 24l40 14-42 20Z" fill="#A9A968"/><path d="M8 40v6l38 18v-6Z" fill="#B99C66"/><path d="M46 58v6l42-20v-6Z" fill="#A58A57"/><g stroke="#fff" stroke-width="1.4" stroke-linecap="round" fill="none"><path d="M32 42V22m0 0-6-7m6 7 9-2m-9 2-2 9"/><path d="M50 36V16m0 0-6-7m6 7 9-2m-9 2-2 9"/><path d="M66 44V24m0 0-6-7m6 7 9-2m-9 2-2 9"/></g></svg>');
