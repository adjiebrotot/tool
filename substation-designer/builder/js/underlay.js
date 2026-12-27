/* A picture under the plan to trace over: a scanned drawing, a survey or a view from above, laid on
   the site to scale. The design keeps where it lies, d.under:

     { key, name, px: [w, h], x, y, w, rot, op, hide? }

   px the picture's own size in pixels, x and y its middle on the site (m, east and north), w its
   width (m), rot turned anticlockwise (degrees), op how strongly it shows (0.05 to 1), hide put out
   of sight. The picture itself is kept beside the design by its key (PICS), so an undo step or a
   layout never carries it; a saved file and the page's own memory carry it whole (withPicture), and
   normalise takes it out again (cleanUnder). It is an aid on the screen's plan alone: the sheets,
   the exports, the section, 3D and the checks do not know it. */

const PICS = new Map();
const RASTER = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;
export const picture = u => (u && PICS.get(u.key)) || null;
const D2R = Math.PI / 180, R3 = v => Math.round(v * 1000) / 1000;

// A name for a picture's data, the same for the same picture
function keyOf(data) {
  let a = 2166136261, b = 5381;
  for (let i = 0; i < data.length; i++) { const c = data.charCodeAt(i); a = Math.imul(a ^ c, 16777619); b = (Math.imul(b, 33) + c) | 0; }
  return 'p' + (a >>> 0).toString(36) + (b >>> 0).toString(36);
}
export function keep(data) {
  if (!RASTER.test(data)) return null;
  const key = keyOf(data);
  PICS.set(key, data);
  return key;
}
// d.under as saved, whatever a file says: null where there is none
export function cleanUnder(u) {
  if (!u || typeof u !== 'object') return null;
  const num = (v, def, lo, hi) => (isFinite(+v) && v !== null && v !== '' ? Math.min(hi, Math.max(lo, +v)) : def);
  const key = typeof u.data === 'string' ? keep(u.data) : typeof u.key === 'string' && /^p[0-9a-z]{1,20}$/.test(u.key) ? u.key : null;
  if (!key || !Array.isArray(u.px) || !(+u.px[0] > 0) || !(+u.px[1] > 0)) return null;
  const out = { key, name: typeof u.name === 'string' ? u.name.slice(0, 120) : 'Picture', px: [Math.round(+u.px[0]), Math.round(+u.px[1])], x: num(u.x, 0, -1e5, 1e5), y: num(u.y, 0, -1e5, 1e5), w: num(u.w, 100, 0.5, 20000), rot: num(u.rot, 0, -360, 360), op: num(u.op, 0.5, 0.05, 1) };
  if (u.hide === true) out.hide = true;
  return out;
}
// The design with its picture in it, for a file
export function withPicture(d) {
  const data = picture(d.under);
  return data ? Object.assign({}, d, { under: Object.assign({}, d.under, { data }) }) : d;
}

/* Scaled so that the way from p to q on the site is `len` long, or turned so that it runs level (or
   upright, whichever is nearer), p staying where it is. Gives the picture's new place. */
export function scaled(u, p, q, len) {
  const f = len / Math.hypot(q[0] - p[0], q[1] - p[1]);
  return isFinite(f) && f > 0 ? Object.assign({}, u, { x: R3(p[0] + (u.x - p[0]) * f), y: R3(p[1] + (u.y - p[1]) * f), w: R3(u.w * f) }) : u;
}
export function levelled(u, p, q) {
  const a = Math.atan2(q[1] - p[1], q[0] - p[0]), t = Math.round(a / (Math.PI / 2)) * (Math.PI / 2) - a, c = Math.cos(t), s = Math.sin(t), x = u.x - p[0], y = u.y - p[1];
  const rot = u.rot + t / D2R;
  return Object.assign({}, u, { x: R3(p[0] + x * c - y * s), y: R3(p[1] + x * s + y * c), rot: R3(rot > 180 ? rot - 360 : rot <= -180 ? rot + 360 : rot) });
}
// A point of the picture after a change of its place (the two marks of a measure move with it)
export function carried(p, from, to) {
  const a = -from.rot * D2R, x = p[0] - from.x, y = p[1] - from.y, f = to.w / from.w, b = to.rot * D2R;
  const u = (x * Math.cos(a) - y * Math.sin(a)) * f, v = (x * Math.sin(a) + y * Math.cos(a)) * f;
  return [R3(to.x + u * Math.cos(b) - v * Math.sin(b)), R3(to.y + u * Math.sin(b) + v * Math.cos(b))];
}

/* The picture on a plan sheet: map its toPaper(), esc nothing (the data is base64 alone) */
export function underSvg(u, map) {
  const data = picture(u);
  if (!data || u.hide) return '';
  const r = u.rot * D2R, c = map.toPaper(u.x, u.y), e = map.toPaper(u.x + u.w * Math.cos(r), u.y + u.w * Math.sin(r));
  const W = Math.hypot(e[0] - c[0], e[1] - c[1]), H = W * u.px[1] / u.px[0], a = Math.atan2(e[1] - c[1], e[0] - c[0]) / D2R, f = v => v.toFixed(3);
  return '<image href="' + data + '" x="' + f(-W / 2) + '" y="' + f(-H / 2) + '" width="' + f(W) + '" height="' + f(H) + '" preserveAspectRatio="none" opacity="' + u.op + '" transform="translate(' + f(c[0]) + ' ' + f(c[1]) + ') rotate(' + f(a) + ')"/>';
}
