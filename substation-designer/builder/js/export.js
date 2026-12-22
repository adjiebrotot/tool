/* Files: the sheet as SVG, PNG and PDF (printed), the drawing as DXF, the model as GLB, the
   schedule as CSV and the design as JSON. Everything is made in this browser; nothing is sent. */

import { draw, sheetFile } from './sheet.js';
import { dxf } from './dxf.js';
import { schedule, scheduleCSV } from './schedule.js';
import { assetsOf } from './underlay.js';
import { sideOf } from './sheetset.js';

export function slug(s) {
  return String(s || 'substation').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'substation';
}

export function download(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
}

function viewName(S, view) {
  if (!view || view === 'plan') return 'plan';
  if (view === 'sld') return 'single-line-diagram';
  if (view === 'dev') return 'deviation-register';
  const b = view.startsWith('sec:') && S.bays.find(x => x.id === view.slice(4));
  if (b) return 'section-' + slug(b.bay.name);
  const e = view.startsWith('side:') && sideOf(view), y = e && S.yards.find(x => x.id === e.id);
  if (y) return 'elevation-' + slug(y.yard.name) + (e.leg ? '-leg-' + (e.leg + 1) : '');
  if (view.startsWith('cut:')) return 'section-line';
  return 'view';
}

// opts.rs: the rolling sphere drawn on the sheet, as the reader has it on screen
export function printSVG(S, d, view, opts = {}) {
  return '<?xml version="1.0" encoding="UTF-8"?>\n' + draw(S, d, view, { print: true, rs: !!opts.rs }).svg;
}

export function exportSVG(S, d, view, opts = {}) {
  download(new Blob([printSVG(S, d, view, opts)], { type: 'image/svg+xml' }), sheetFile(S, d, view) + '.svg');
}

export function exportPNG(S, d, view, opts = {}) {
  return new Promise((resolve, reject) => {
    const out = draw(S, d, view, { print: true, rs: !!opts.rs });
    const [SW, SH] = [out.map.SW, out.map.SH];
    const pxmm = Math.min(6000 / Math.max(SW, SH), 8);
    const W = Math.round(SW * pxmm), H = Math.round(SH * pxmm);
    const svg = out.svg.replace(/width="[\d.]+mm" height="[\d.]+mm"/, 'width="' + W + '" height="' + H + '"');
    const img = new Image();
    const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = W; c.height = H;
      const g = c.getContext('2d');
      g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);
      g.drawImage(img, 0, 0, W, H);
      URL.revokeObjectURL(url);
      c.toBlob(b => { if (b) { download(b, sheetFile(S, d, view) + '.png'); resolve(); } else reject(new Error('The picture was too large to make.')); }, 'image/png');
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('The sheet could not be turned into a picture.')); };
    img.src = url;
  });
}

export function exportPNGData(dataUrl, d) {
  fetch(dataUrl).then(r => r.blob()).then(b => download(b, slug(d.meta.title) + '-3d.png'));
}

/* PDF: the browser prints the sheet at its true size (Save as PDF in the print dialog). */
export function exportPDF(S, d, view, opts = {}) {
  const out = draw(S, d, view, { print: true, rs: !!opts.rs });
  const f = document.createElement('iframe');
  f.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden';
  f.setAttribute('aria-hidden', 'true');
  document.body.appendChild(f);
  const doc = f.contentDocument;
  doc.open();
  doc.write('<!DOCTYPE html><html><head><meta charset="utf-8"><title>' + (d.meta.title || 'Substation').replace(/</g, '&lt;') + ' ' + viewName(S, view) + '</title><style>@page{size:' + out.map.SW + 'mm ' + out.map.SH + 'mm;margin:0}html,body{margin:0;padding:0;background:#fff}svg{display:block;width:' + out.map.SW + 'mm;height:' + out.map.SH + 'mm}</style></head><body>' + out.svg + '</body></html>');
  doc.close();
  setTimeout(() => {
    try { f.contentWindow.focus(); f.contentWindow.print(); } catch (_) { /* a blocked print leaves the frame */ }
    setTimeout(() => f.remove(), 60000);
  }, 250);
}

export function exportDXF(S, d, view, opts = {}) {
  download(new Blob([dxf(S, d, view, { rs: !!opts.rs })], { type: 'application/dxf' }), sheetFile(S, d, view) + '.dxf');
}

export function exportCSV(S, d) {
  download(new Blob([scheduleCSV(schedule(S, d), d, S)], { type: 'text/csv;charset=utf-8' }), slug(d.meta.title) + '-schedule.csv');
}

export function exportJSON(d) {
  const file = Object.assign({ tool: 'Substation Designer', url: 'https://tool.adjiebrotots.com/substation-designer/builder/' }, d), pics = assetsOf(d);
  if (Object.keys(pics).length) file.assets = pics;   // (the content of its backgrounds)
  download(new Blob([JSON.stringify(file, null, 1)], { type: 'application/json' }), slug(d.meta.title) + '.json');
}
