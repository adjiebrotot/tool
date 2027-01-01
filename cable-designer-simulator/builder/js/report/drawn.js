/* The pictures of the Cable Study Report. What an SVG can say goes in as one, so its lines and letters stay
   sharp; a field is painted into pixels, three to one, with its drawing over it and its scale under it. */

import { draw, PAPER } from '../stage.js';
import { radial, layerName } from '../section.js';
import { ticks } from '../field.js';
import { SERIES, niceStep, within, curve } from '../charts.js';
import { faces, picture } from '../project.js';
import { sceneOf, home, project, marks, meets, flat, flatly } from '../crossing-scene.js';
import { withStand } from '../stand.js';
import { esc } from '../dom.js';

const S = v => +v.toFixed(2), INK = '#1F2A3D', SOFT = '#5B6880', GRID = '#E4E8EF', AXIS = '#A9B2C1', FONT = `font-family="'DM Sans', sans-serif"`;
export const W = 700;   // px, printed at 479 points
const tidy = v => String(+v.toPrecision(6)).replace('-', '−'), txt = (x, y, t, o = '') => `<text x="${S(x)}" y="${S(y)}" font-size="11.5" fill="${SOFT}" ${FONT} ${o}>${esc(t)}</text>`;
const sheet = (w, h, s) => `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 ${S(w)} ${S(h)}">${s}</svg>`;
// The PDF knows no rgba() and none of the page's own names for a colour
const plain = s => s.replace(/var\(--cds-sel\)/g, '#f47230').replace(/<\w[^>]*rgba\([^>]*>/g, tag => tag.replace(/(fill|stroke)="rgba\((\d+), ?(\d+), ?(\d+), ?([\d.]+)\)"/g, (_, k, r, g, b, a) => { const own = new RegExp(' ' + k + '-opacity="([\\d.]+)"').exec(tag); return `${k}="rgb(${r},${g},${b})" data-${k}="${+(a * (own ? own[1] : 1)).toFixed(3)}"`; }).replace(/ (fill|stroke)-opacity="[\d.]+"/g, (m, k) => tag.includes(k + '="rgba') ? '' : m).replace(/data-(fill|stroke)=/g, '$1-opacity='));

/* ---- The layout and the fields over it ---- */
/* What has to be in the picture: [left, top, right, bottom] in m, depth down. */
export function boundsOf(d, P) {
  const b = [Infinity, Infinity, -Infinity, -Infinity], s = d.scene, add = (x, z, rx, ry = rx) => { b[0] = Math.min(b[0], x - rx); b[1] = Math.min(b[1], z - ry); b[2] = Math.max(b[2], x + rx); b[3] = Math.max(b[3], z + ry); };
  P.forEach(k => add(k.x, k.d, k.De / 2)); d.parts.forEach(p => { if (p.type !== 'probe' && p.type !== 'line') add(p.x, p.d, Math.max((p.w || 0) / 2, (p.do || p.dia || 0) / 2000, 0.03), Math.max((p.h || 0) / 2, (p.do || p.dia || 0) / 2000, 0.03)); });
  if (s.type === 'tunnel') add(s.tun.x, s.tun.d, s.tun.w / 2 + s.tun.wall, (s.tun.shape === 'rect' ? s.tun.h : s.tun.w) / 2 + s.tun.wall);
  if (s.type === 'buried' && b[1] < 6) b[1] = Math.min(b[1], -0.12); if (s.type === 'subsea' && b[1] < 6) { b[1] = Math.min(b[1], -0.3); b[3] = Math.max(b[3], 0.15); } return withStand(b, d, P, q => viewOf(q).V.s, 14);
}
/* The view that holds them, w px wide and no taller than most. */
export function viewOf(b, w = W, low = 270, most = 420, pad = 1.4) {
  const bw = b[2] - b[0] + 0.08, bh = b[3] - b[1] + 0.08, h = Math.round(Math.max(low, Math.min(most, w * bh / bw))), s = Math.min(w / (bw * pad), h / (bh * pad), 5000);
  return { V: { x: (b[0] + b[2]) / 2, d: (b[1] + b[3]) / 2, s }, w, h };
}
const kept = (d, P) => ({ ...d, parts: d.parts.filter(p => p.type !== 'probe' && p.type !== 'line'), crossings: d.crossings.filter(x => x.on) });
export function layoutPic(R, d, P, label) {
  const b = boundsOf(d, P); if (d.scene.type === 'buried' || d.scene.type === 'subsea') for (const x of d.crossings) if (x.on) b[3] = Math.max(b[3], x.d + 0.1 + (x.kind === 'pipe' ? x.dia / 2000 : 0));
  const v = viewOf(b), g = draw(kept(d, P), P, v.V, v.w, v.h, { night: false, dims: d.circuits.length === 1, grid: false, label, frame: true });
  // Of two or three circuits, the one furthest right carries the measures
  if (d.circuits.length > 1 && d.circuits.length < 4 && !P.some(k => k.duct)) { const far = P.reduce((a, k) => k.x > a.x ? k : a), one = { ...d, parts: [], crossings: [], circuits: [d.circuits[far.ci]] }; g.under += draw(one, P.filter(k => k.ci === far.ci).map(k => ({ ...k, ci: 0 })), v.V, v.w, v.h, { night: false, dims: true, bare: true }).over; }
  return R.vector(plain(sheet(v.w, v.h, `<rect width="${v.w}" height="${v.h}" fill="${PAPER.day.soil}"/>` + g.under + g.over)));
}
/* A field: kind 'T' or 'B', label(k, i) its reading at a cable. o: { view, legend, dry, paint, rms } */
export async function fieldPic(field, d, P, kind, label, o = {}) {
  const v = o.view || viewOf(boundsOf(d, P), W, 300, 440), q = 3, css = await faces(), foot = o.legend === false ? 0 : 46, c = document.createElement('canvas'), x = c.getContext('2d'); c.width = v.w * q; c.height = (v.h + foot) * q;
  const f = field.paint(kind, { ...v.V, s: v.V.s * q }, c.width, v.h * q, { night: false, contours: true, ...o.paint }), g = draw(kept(d, P), P, v.V, v.w, v.h, { night: false, field: kind, label, frame: true }), sc = f.sc;
  let over = g.over; if (o.dry) { const X = p => S(v.w / 2 + (p[0] - v.V.x) * v.V.s), Y = p => S(v.h / 2 + (-p[1] - v.V.d) * v.V.s); over = `<g fill="none" stroke="#fff" stroke-width="2" stroke-dasharray="7 4">${field.dryLine(o.dry).map(l => `<path d="M${l.map(p => X(p) + ' ' + Y(p)).join('L')}"/>`).join('')}</g>` + over; }
  const wrap = (h, s) => `<svg xmlns="http://www.w3.org/2000/svg" width="${v.w}" height="${h}" viewBox="0 0 ${v.w} ${h}"><style>${css}text{font-family:'DM Sans',sans-serif}</style>${s.replace(/var\(--cds-sel\)/g, '#f47230')}</svg>`;
  x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.save(); x.scale(q, q); x.drawImage(await picture(wrap(v.h, g.under), v.w, v.h), 0, 0, v.w, v.h); x.restore();
  const own = document.createElement('canvas'); own.width = c.width; own.height = v.h * q; own.getContext('2d').putImageData(f.im, 0, 0); x.drawImage(own, 0, 0);
  if (foot) { const col = field.colours(sc, false), w = Math.min(420, v.w - 260), x0 = v.w - w - 6, y0 = v.h + 13, T = ticks(sc); over += `<text x="4" y="${y0 + 9.5}" font-size="12" font-weight="700" fill="${INK}">${esc(sc.title)}, ${esc(sc.unit)}${o.rms ? ' rms' : ''}</text>${o.dry ? `<path d="M4 ${y0 + 24}h26" stroke="${SOFT}" stroke-width="2" stroke-dasharray="7 4"/><text x="36" y="${y0 + 28}" font-size="11.5" fill="${SOFT}">edge of the dry soil</text>` : ''}` + col.map((k, i) => `<rect x="${S(x0 + i * w / col.length)}" y="${y0}" width="${S(w / col.length + 0.4)}" height="12" fill="rgb(${k.map(Math.round).join(',')})"/>`).join('') + T.map(([t, l], i) => `<text x="${S(x0 + t * w)}" y="${y0 + 27}" font-size="11.5" text-anchor="${i === 0 ? 'start' : t > 0.96 ? 'end' : 'middle'}" fill="${SOFT}">${esc(l)}</text>`).join(''); }
  x.save(); x.scale(q, q); x.drawImage(await picture(wrap(v.h + foot, over), v.w, v.h + foot), 0, 0, v.w, v.h + foot); x.restore();
  return { src: c.toDataURL('image/png'), w: v.w, h: v.h + foot };
}

/* ---- One cable, with its layers numbered as in the table beside it ---- */
/* The layers from the centre out, as the table lists them: [layer, is it a core's own] */
export const layerList = L => [...L.core.map(q => [q, true]), ...L.outer.map(q => [q, false])];
const badge = (x, y, n, name) => `<circle cx="${S(x)}" cy="${S(y)}" r="9" fill="#fff" stroke="${INK}" stroke-width=".9"/><text x="${S(x)}" y="${S(y + 4)}" font-size="11.5" font-weight="700" text-anchor="middle" fill="${INK}">${n}</text><text x="${S(x + 18)}" y="${S(y + 4)}" font-size="12.5" fill="${INK}">${esc(name)}</text>`;
const leader = (d, [x, y]) => `<path d="${d}" fill="none" stroke="#fff" stroke-width="2.6" stroke-opacity=".75"/><path d="${d}" fill="none" stroke="${INK}" stroke-width=".9"/><circle cx="${S(x)}" cy="${S(y)}" r="2.6" fill="${INK}" stroke="#fff" stroke-width=".9"/>`;
/* The camera of the 3D model (cable3d.js), or null where three.js or WebGL is not to be had: the cable is then cut across. */
export async function camera() {
  try { const m = await Promise.race([import('../cable3d.js'), new Promise((_, no) => setTimeout(() => no(new Error('late')), 8000))]); return m.createCamera(); } catch { return null; }
}
/* In isometric, each layer cut back a step, with nothing behind it. A leader goes up from its layer and across to its
   number: the layers run down to the right, so no two leaders cross. small: one of several cables, each to fit on a
   page with its tables. */
export function isoPic(R, cam, c, L, small) {
  const w = small ? 364 : 436, h = small ? 258 : 310, x0 = small ? 60 : 12, lx = 498, step = small ? 19.5 : 21, shot = cam.take(c, L, w, h, 2.4), all = layerList(L), n = all.length, to = all.map(([q]) => shot.to(q));
  // From the conductor up, each number above its own layer and clear of the one below it
  let y = Infinity; const ly = to.map(p => y = Math.min(p[1] - 14, y - step)), oy = Math.max(2, 11 - ly[n - 1]), H = Math.ceil(oy + h + 2);
  return R.vector(sheet(W, H, `<image x="${x0}" y="${S(oy)}" width="${w}" height="${h}" xlink:href="${shot.src}"/>` + all.map(([q], i) => { const a = [x0 + to[i][0], oy + to[i][1]], b = oy + ly[i]; return leader(`M${S(a[0])} ${S(a[1])}V${S(b)}H${lx - 9}`, a) + badge(lx, b, i + 1, layerName(c, q)); }).reverse().join('')));
}
/* Cut across, where the 3D model cannot be drawn. */
export function sectionPic(R, c, L) {
  const D = 330, H = D + 26, k = D / L.De, cx = 210, cy = H / 2, all = layerList(L), n = all.length, lx = cx + D / 2 + 58, out = [];
  // The core that is cut nearest to the numbers, and a point on its outline at the height of the label where it has one
  const core = L.cores.reduce((a, q) => q.x > a.x + 1e-6 || (Math.abs(q.x - a.x) < 1e-6 && q.y < a.y) ? q : a), reach = (r, x0, y0, y) => { const u = Math.max(-0.96 * r, Math.min(0.96 * r, y - y0)); return [x0 + Math.sqrt(r * r - u * u), y0 + u]; };
  const sector = off => { const co = Math.cos(core.rot), si = Math.sin(core.rot); let best = null; for (let i = 0; i < L.S.length; i++) { const a = L.S[i], b = L.S[(i + 1) % L.S.length], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = (b[1] - a[1]) / l, ny = -(b[0] - a[0]) / l, X = m[0] + nx * off, Y = m[1] + ny * off, wx = X * co - Y * si + core.x, wy = X * si + Y * co + core.y; if (!best || wx > best[0]) best = [wx, wy]; } return [cx + best[0] * k, cy - best[1] * k]; };
  // The conductor's number stands level with it, and the others go up from there, each beside its layer
  const foot = Math.min(H - 17, Math.max(17 + 19 * (n - 1), cy - core.y * k)), step = Math.min(26, (foot - 17) / Math.max(1, n - 1)), top = foot - step * (n - 1);
  out.push(`<g transform="translate(${S(cx)} ${S(cy)})">${radial(c, k, { L, flat: true })}</g>`);
  // The outermost at the top, the conductor at the foot
  [...all].reverse().forEach(([q, own], i) => {
    const y = top + i * step, x0 = own ? cx + core.x * k : cx, y0 = own ? cy - core.y * k : cy, mid = (q.r0 + q.r1) / 2 * k, r = q.key === 'con' && !q.r0 ? q.r1 * k * 0.6 : q.key === 'fill' ? 0 : mid;
    const p = own && L.S ? (q.key === 'con' ? [cx + core.x * k + 0.55 * L.S.reduce((a, z) => a + z[0], 0) / L.S.length * Math.cos(core.rot) * k, cy - core.y * k - 0.55 * L.S.reduce((a, z) => a + z[0], 0) / L.S.length * Math.sin(core.rot) * k] : sector(mid / k)) : q.key === 'fill' ? gap(L, k, cx, cy) : reach(r, x0, y0, y);
    out.push(leader(`M${S(p[0])} ${S(p[1])}L${S(lx - 26)} ${S(y)}H${S(lx - 9)}`, p) + badge(lx, y, n - i, layerName(c, q)));
  });
  return R.vector(sheet(W, H, out.join('')));
}
// A point in the filler: between two cores, near the outside
function gap(L, k, cx, cy) { const n = L.cores.length, a = Math.PI / 2 - Math.PI / n, r = L.Rf * 0.86; return [cx + r * Math.cos(a) * k, cy - r * Math.sin(a) * k]; }

/* ---- Charts ---- */
/* o: { series: [{ name, x[], y[], dash }], x, y (what the axes are), h, marks: [{ y | x, name }], zero, span, sx,
   dom: [from, to], the part of x to show, pad: its left and right margin, px, dots: [{ k: which line, x }]: with
   dom, a picture with the same columns stands right over it, and its lines come down through this } */
export const chart = (R, o) => { const c = graph(o); return R.vector(sheet(W, c.h, `<rect width="${W}" height="${c.h}" fill="#fff"/>` + c.svg)); };
function graph(o) {
  const H = o.h || 260, [L, Rt] = o.pad || [52, 14], T = 24, all = o.dom ? o.series.map(s => within(s, ...o.dom)) : o.series, key = all.length > 1, cols = key ? Math.min(4, Math.max(1, Math.floor((W - L) / (30 + 6.6 * Math.max(...all.map(s => s.name.length)))))) : 1, rows = key ? Math.ceil(all.length / cols) : 0, B = 42, out = [];
  let x0 = Infinity, x1 = -Infinity, y0 = o.zero ? 0 : Infinity, y1 = -Infinity; for (const s of o.series) s.y.forEach((y, i) => { if (!Number.isFinite(y)) return; x0 = Math.min(x0, s.x[i]); x1 = Math.max(x1, s.x[i]); y0 = Math.min(y0, y); y1 = Math.max(y1, y); });
  for (const m of o.marks || []) if (m.y !== undefined) { y0 = Math.min(y0, m.y); y1 = Math.max(y1, m.y); } if (o.span && y1 - y0 < o.span) y0 = y1 - o.span; if (!(y1 > y0)) y1 = y0 + 1; if (o.dom) [x0, x1] = o.dom;
  const sy = niceStep(y1 - y0, Math.max(3, Math.floor((H - T - B) / 42))), sx = o.sx || niceStep(x1 - x0, 8); y0 = Math.floor(y0 / sy + 1e-6) * sy; y1 = Math.ceil(y1 / sy - 1e-6) * sy;
  const X = v => L + (v - x0) / (x1 - x0 || 1) * (W - L - Rt), Y = v => H - B - (v - y0) / (y1 - y0) * (H - T - B);
  for (let v = y0; v <= y1 + sy * 1e-6; v += sy) out.push(`<path d="M${L} ${S(Y(v))}H${W - Rt}" stroke="${GRID}" stroke-width="1" fill="none"/>`, txt(L - 7, Y(v) + 4, tidy(v), 'text-anchor="end"'));
  for (let v = Math.ceil(x0 / sx - 1e-6) * sx; v <= x1 + sx * 1e-6; v += sx) out.push(o.dom ? down(X(v), 0, H - B) : '', `<path d="M${S(X(v))} ${H - B}v4" stroke="${AXIS}" stroke-width="1" fill="none"/>`, txt(X(v), H - B + 17, tidy(v), 'text-anchor="middle"'));
  out.push(`<path d="M${L} ${H - B}H${W - Rt}" stroke="${AXIS}" stroke-width="1" fill="none"/>`, o.dom ? `<rect x="0" y="0" width="${S(o.y.length * 5.6 + 10)}" height="16" fill="#fff"/>` : '', txt(4, 11, o.y), txt(W - Rt, H - 6, o.x, 'text-anchor="end"'));
  const marks = []; for (const m of o.marks || []) { if (m.y !== undefined) { const near = all.some(s => s.x.some((x, i) => X(x) > W - Rt - m.name.length * 6.6 - 6 && Y(s.y[i]) - Y(m.y) < 3 && Y(s.y[i]) - Y(m.y) > -17)); marks.push(`<path d="M${L} ${S(Y(m.y))}H${W - Rt}" stroke="#C8463B" stroke-width="1.2" stroke-dasharray="5 4" fill="none"/>`, `<text x="${near ? L + 6 : W - Rt}" y="${S(Y(m.y) - 5)}" font-size="11.5" fill="#B03A30" ${near ? '' : 'text-anchor="end"'}>${esc(m.name)}</text>`); } else if (m.x >= x0 && m.x <= x1) marks.push(`<path d="M${S(X(m.x))} ${o.dom ? 0 : T}V${H - B}" stroke="${o.dom ? INK : SOFT}" stroke-width="1" ${o.dom ? 'stroke-opacity=".5" stroke-dasharray="4 3"' : 'stroke-dasharray="3 3"'} fill="none"/>`, m.name ? txt(X(m.x) + 5, T + 9, m.name) : ''); }
  const line = all.map((s, j) => { let d = '', pen = false; if (o.dom) d = curve(s.x.map(X), s.y.map(Y)); else s.x.forEach((x, i) => { if (!Number.isFinite(s.y[i])) { pen = false; return; } d += (pen ? 'L' : 'M') + S(X(x)) + ' ' + S(Y(s.y[i])); pen = true; }); return `<path d="${d}" fill="none" stroke="${SERIES.day[j % 8]}" stroke-width="2" stroke-linejoin="round"${s.dash ? ' stroke-dasharray="6 4"' : ''}/>`; });
  const wide = (W - L) / cols, foot = key ? all.map((s, j) => { const x = L + (j % cols) * wide, y = H + 12 + 18 * Math.floor(j / cols); return `<path d="M${S(x)} ${y}h18" stroke="${SERIES.day[j % 8]}" stroke-width="3" fill="none"/><text x="${S(x + 25)}" y="${y + 4}" font-size="11.5" fill="${INK}">${esc(s.name)}</text>`; }) : [], h = H + (key ? 18 * rows + 6 : 0);
  const dots = (o.dots || []).map(m => { const s = all[m.k], i = Math.max(1, s.x.findIndex(x => x >= m.x)), y = s.y[i - 1] + (s.y[i] - s.y[i - 1]) * (m.x - s.x[i - 1]) / (s.x[i] - s.x[i - 1] || 1); return `<circle cx="${S(X(m.x))}" cy="${S(Y(y))}" r="3.6" fill="${SERIES.day[m.k % 8]}" stroke="#fff" stroke-width="1.5"/>`; });
  return { h, svg: out.join('') + marks.join('') + line.join('') + dots.join('') + foot.join('') };
}
const down = (x, a, b) => `<path d="M${S(x)} ${S(a)}V${S(b)}" stroke="${INK}" stroke-opacity=".14" stroke-width="1" fill="none"/>`;

/* ---- The heat of each cable, by where it arises ---- */
export const PART = [['Wc', 'Conductor', '#c4702f'], ['Wd', 'Insulation', '#7aa6d8'], ['Ws', 'Screen and sheath', '#5d6b82'], ['Wa', 'Armour', '#b3bccb']];
/* (a part too thin to draw is left out of the bar, never out of the figure beside it) */
export function lossPic(R, rows) {
  const most = Math.max(...rows.map(r => r.W)), has = PART.filter(([k]) => rows.some(r => r[k] > 0.004 * most)), L = Math.min(210, 16 + 6.7 * Math.max(...rows.map(r => r.name.length))), top = Math.max(...rows.map(r => r.W)) || 1, h = Math.max(13, Math.min(30, 300 / rows.length)), H = rows.length * h + 40, X = v => L + v / top * (W - L - 62), out = [];
  rows.forEach((r, i) => { let v = 0; const y = i * h + 4, b = Math.max(6, h - 9); out.push(`<text x="${L - 9}" y="${S(y + b / 2 + 4)}" font-size="${h < 15 ? 9.5 : 11.5}" text-anchor="end" fill="${INK}">${esc(r.name.length > 30 ? r.name.slice(0, 29) + '…' : r.name)}</text>`); for (const [k, , col] of has) { const w = X(v + r[k]) - X(v); if (w > 0.1) out.push(`<rect x="${S(X(v))}" y="${S(y)}" width="${S(Math.max(0.4, w - 1))}" height="${S(b)}" fill="${col}"/>`); v += r[k]; } out.push(`<text x="${S(X(v) + 6)}" y="${S(y + b / 2 + 4)}" font-size="${h < 15 ? 9.5 : 11.5}" fill="${SOFT}">${r.W.toFixed(1)}</text>`); });
  let x = L; const y = rows.length * h + 20; for (const [, n, col] of has) { out.push(`<rect x="${S(x)}" y="${y - 6}" width="12" height="12" fill="${col}"/><text x="${S(x + 18)}" y="${y + 4}" font-size="11.5" fill="${INK}">${n}</text>`); x += 34 + n.length * 6.6; }
  return R.vector(sheet(W, H, `<rect width="${W}" height="${H}" fill="#fff"/>` + out.join('')));
}

/* ---- The route and what crosses it in 3D, over the temperatures along it ---- */
/* The Crossing view's own figure (crossing-scene.js, crossing3d.js), from where it opens: one scale of metres for the
   picture and the graph under it. far: how far along the route the temperatures are known. pick: the crossing to show
   when they lie too far apart for one picture. cabs: the cable of each line of the graph g, a chart's o. */
export async function routePic(R, d, P, far, pick, cabs, g) {
  const H = 250, pad = 56, q = sceneOf(kept(d, P), P, far), v = home(q, W, H, pick, { pad }), cols = new Map(cabs.map((i, k) => [i, SERIES.day[k % 8]])); let solid = null;
  try { const m = await Promise.race([import('../crossing3d.js'), new Promise((_, no) => setTimeout(() => no(new Error('late')), 8000))]); solid = m.createScene3d(); } catch { /* no three.js or no WebGL: drawn flat, from above */ }
  const p = project(q, solid ? v : flatly(v), W, H, pad), dom = [p.z0, p.z1], sx = niceStep(dom[1] - dom[0], 8), o = { cols, night: false, sel: null, step: sx, line: INK, pick: INK, dot: INK, paper: '#fff', grips: false, letter: 5.5, ink: (t, x, y, kind, anchor) => { const w = t.length * 5.5 + 10, x0 = anchor === 'middle' ? x - w / 2 : anchor === 'end' ? x - w + 4 : x - 4; return (kind === 'n' ? `<rect x="${S(x0)}" y="${S(y - 13)}" width="${S(w)}" height="18" rx="4" fill="#fff" fill-opacity=".9"/>` : '') + txt(x, y, t, `${anchor ? `text-anchor="${anchor}"` : ''}`).replace(SOFT, INK); } };
  let under; if (solid) { try { under = `<image width="${W}" height="${H}" xlink:href="${solid.take(q, p, o, 2.4)}"/>`; } finally { solid.close(); } } else under = flat(q, p, o);
  const dots = meets(q, p, cols).map(m => ({ k: cabs.indexOf(m.i), x: m.z })), c = graph({ ...g, dom, sx, pad: [pad, pad], dots });
  return { pic: R.vector(sheet(W, H + c.h, `<rect width="${W}" height="${H + c.h}" fill="#fff"/>` + under + marks(q, p, o) + `<g transform="translate(0 ${H})">${c.svg}</g>`)), solid: !!solid, dom, dots: dots.length };
}
