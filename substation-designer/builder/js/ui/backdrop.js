/* A survey or a picture read from a file into a background under the plan (underlay.js): a DXF as
   its lines, a picture as it is but no larger than a sheet can show, a PDF page as a picture.
   PDF pages are read by pdf.js from its CDN, loaded only when one is opened. */

import { keep, readDxf } from '../underlay.js';
import { nextId } from '../model.js';

const PDFJS = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/';
const MAX = 4200;   // px, the longer side
export const ACCEPT = '.dxf,.pdf,.png,.jpg,.jpeg,.webp,.svg,image/*,application/pdf';
export const isBackdrop = f => /\.(dxf|pdf|png|jpe?g|webp|svg)$/i.test(f.name) || /^image\/|pdf$/.test(f.type || '');

const canvasOf = (w, h) => { const c = document.createElement('canvas'); c.width = Math.round(w); c.height = Math.round(h); return c; };
// The smaller of the two ways to keep it: line work packs better as PNG, a photograph as JPEG
function pack(c) {
  const g = c.getContext('2d'), px = g.getImageData(0, 0, c.width, c.height).data;
  let clear = false;
  for (let i = 3; i < px.length; i += 4 * 97) if (px[i] < 250) { clear = true; break; }
  const png = c.toDataURL('image/png');
  if (clear) return png;
  const jpg = c.toDataURL('image/jpeg', 0.86);
  return png.length < jpg.length * 1.3 ? png : jpg;
}
function picture(url, svg) {
  return new Promise((ok, no) => {
    const im = new Image();
    im.onload = () => {
      let w = im.naturalWidth || 1600, h = im.naturalHeight || 1200;
      const s = svg ? 3200 / Math.max(w, h) : Math.min(1, MAX / Math.max(w, h));
      w = Math.max(1, Math.round(w * s)); h = Math.max(1, Math.round(h * s));
      const c = canvasOf(w, h);
      c.getContext('2d').drawImage(im, 0, 0, w, h);
      try { ok({ kind: 'img', a: keep(pack(c)), w, h }); } catch (e) { no(e); }
    };
    im.onerror = () => no(new Error('the picture could not be read'));
    im.src = url;
  });
}
async function pdfPage(file, pageOf) {
  let lib;
  try { lib = await import(PDFJS + 'pdf.min.mjs'); } catch (e) { throw new Error('reading a PDF needs pdf.js from the jsDelivr CDN, and it did not load'); }
  lib.GlobalWorkerOptions.workerSrc = PDFJS + 'pdf.worker.min.mjs';
  const doc = await lib.getDocument({ data: await file.arrayBuffer() }).promise;
  const n = doc.numPages > 1 ? await pageOf(doc.numPages) : 1;
  if (!n) return null;
  const page = await doc.getPage(Math.min(doc.numPages, Math.max(1, Math.round(n)))), v1 = page.getViewport({ scale: 1 });
  const vp = page.getViewport({ scale: Math.min(MAX / Math.max(v1.width, v1.height), 4) }), c = canvasOf(vp.width, vp.height), g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
  await page.render({ canvasContext: g, viewport: vp }).promise;
  // (a page has a size on paper: 1 px in millimetres, for a drawing whose scale is known)
  return { kind: 'img', a: keep(pack(c)), w: c.width, h: c.height, mm: v1.width / 72 * 25.4 / c.width };
}

/* The background of a file, not yet in the design. pageOf(n): asks which of n pages.
   Gives { u, text } or null when the reader backed out */
export async function readBackdrop(app, file, pageOf) {
  const s = app.d.site, e0 = s.e0 || 0, n0 = s.n0 || 0, name = file.name.replace(/\.[a-z0-9]+$/i, '');
  if (/\.dxf$/i.test(file.name)) {
    const r = readDxf(await file.text()), k = r.k || 1;
    const u = { name, kind: 'cad', a: keep({ l: r.l, t: r.t }), w: r.w, h: r.h, k, rot: 0, op: 0.6, x: r.x * k, y: r.y * k, cx: r.x * k, cy: r.y * k };
    // Already on the site's grid when it stands over or near the land; else beside its corner
    const near = u.x < e0 + s.W + 500 && u.x + u.w * k > e0 - 500 && u.y < n0 + s.D + 500 && u.y + u.h * k > n0 - 500;
    if (!near) { u.x = e0; u.y = n0; }
    const size = (r.w * k).toFixed(0) + ' × ' + (r.h * k).toFixed(0) + ' m';
    return { u, text: 'The drawing is ' + size + (r.k ? '' : ', taking its units as metres') + '. ' + (near ? 'It stands at its own coordinates.' : 'Its own coordinates are far from this site, so it starts at the land’s corner: Properties sets it out.') };
  }
  const svg = /\.svg$/i.test(file.name) || file.type === 'image/svg+xml';
  let r;
  if (/\.pdf$/i.test(file.name) || file.type === 'application/pdf') r = await pdfPage(file, pageOf);
  else { const url = URL.createObjectURL(file); try { r = await picture(url, svg); } finally { URL.revokeObjectURL(url); } }
  if (!r) return null;
  const k = Math.min(s.W / r.w, s.D / r.h), u = { name, kind: 'img', a: r.a, w: r.w, h: r.h, k, rot: 0, op: 0.5, x: e0, y: n0 };
  if (r.mm) u.mm = r.mm;
  return { u, text: 'It is stretched over the land for now. Set its scale from a distance you know, or set it out by two points.' };
}
export function addBackdrop(app, r) {
  const id = app.commit('Add a background', d => { const id = nextId(d, 'u'); (d.under = d.under || []).push(Object.assign({ id }, r.u)); return id; }, { style: true, view: 'plan' });
  if (id) { app.select(id); app.toast(r.text); }
  return id;
}
