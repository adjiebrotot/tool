/* The drawing: the section to scale, the field over it, and everything that is done to it by hand.
   V = { x, d } is the point in the middle of the screen, s its pixels a metre. */

import { h, esc, show } from './dom.js';
import { ducts, partPolys, tunnelPolys, eccD, cableName, phaseName } from './engine/build.js';
import { radial } from './section.js';
import { short } from './field.js';
import { standOf, withStand } from './stand.js';
import * as M from './model.js';

const TAU = 2 * Math.PI, S = v => +v.toFixed(1), clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const PAPER = {
  day: { sky: '#eaf2fc', soil: '#e6dfd2', soil2: '#ddd3c1', fill: '#d9c48f', concrete: '#c9ccd2', water: '#d3e6f6', bed: '#ddd2b8', lining: '#b9bec7', air: '#f7faff', ink: '#14203a', soft: '#5d6980', grid: 'rgba(20,32,58,.09)', line: 'rgba(20,32,58,.6)', halo: '#fff', post: '#a9b2bf', edge: 'rgba(20,32,58,.28)' },
  night: { sky: '#121c30', soil: '#2b2720', soil2: '#353027', fill: '#5b4c26', concrete: '#444b57', water: '#143350', bed: '#3a3424', lining: '#5a626f', air: '#182338', ink: '#eaf1ff', soft: '#a8b6cf', grid: 'rgba(234,241,255,.08)', line: 'rgba(234,241,255,.6)', halo: '#162033', post: '#4d5a6e', edge: 'rgba(234,241,255,.3)' }
};
const FILLS = { air: null, bentonite: '#b59b77', water: '#8fc0e8', sand: '#d8c79e' }, DUCTS = { pvc: '#7e8794', pe: '#3b414b', fibre: '#9a8f7e', earth: '#b4744e', steel: '#87949a', ss: '#a3adb5', al: '#b9c2cc' }, METALS = { steel: '#7b888e', ss: '#a3adb5', al: '#b9c2cc', cu: '#c4702f', grp: '#c2a266' };

/* ---- Geometry as SVG ---- */
/* o: { night, field: the view when its field is up, sel, multi, labels(k) , dims, grid, insets, hot, bare: the things alone, no ground under them } */
export function draw(d, P, V, W, H, o) {
  const C = PAPER[o.night ? 'night' : 'day'], s = V.s, X = x => W / 2 + (x - V.x) * s, Y = z => H / 2 + (z - V.d) * s, u = [], v = [], sc = d.scene, air = sc.type === 'air', sea = sc.type === 'subsea', poly = l => 'M' + l.map(p => S(X(p[0])) + ' ' + S(Y(-p[1]))).join('L') + 'Z', fv = !!o.field, line = o.field === 'T' ? 'rgba(255,255,255,.78)' : C.line, g0 = Y(0), circ = (x, z, r, a) => `<circle cx="${S(X(x))}" cy="${S(Y(z))}" r="${+(r * s).toFixed(2)}" ${a}/>`;
  const seen = (x, z, r) => X(x) + r * s > -20 && X(x) - r * s < W + 20 && Y(z) + r * s > -20 && Y(z) - r * s < H + 20;
  /* What holds the cables in open air, and the ground it stands on. Over a field, its outline alone. */
  function support(q) {
    if (g0 < H && (!q || q.foot)) { u.push(`<rect y="${S(clamp(g0, 0, H))}" width="${W}" height="${S(clamp(H - g0, 0, H))}" fill="${C.soil}"/>`); v.push(`<path d="M0 ${S(g0)}H${W}" stroke="${C.ink}" stroke-width="2.2"${fv ? ' stroke-opacity=".6"' : ''}/>`); } if (!q) return;
    const own = METALS[d.scene.sup.mat], look = { metal: own, rung: own, hang: own, edge: C.edge, post: C.post, wall: C.concrete }, by = new Map(); for (const { c, p } of q.items) { if (!by.has(c)) by.set(c, ''); by.set(c, by.get(c) + poly(p)); }
    for (const c of ['wall', 'post', 'rung', 'metal', 'edge', 'hang']) if (by.has(c)) { const thin = c === 'metal' || c === 'hang' ? ` stroke="${own}" stroke-width="1.2" stroke-linejoin="round"` : ` stroke="${line}" stroke-width="${c === 'edge' ? 0 : 0.7}"`; if (fv) { if (c !== 'edge') v.push(`<path d="${by.get(c)}" fill="none" stroke="${line}" stroke-width=".8" stroke-opacity=".55"/>`); } u.push(`<path d="${by.get(c)}" fill="${look[c]}"${c === 'rung' ? ' fill-opacity=".55"' : ''}${thin}/>`); }
  }
  // the ground
  if (!o.bare) u.push(`<rect width="${W}" height="${H}" fill="${sea ? C.water : C.sky}"/>`);
  if (sea && !o.bare) { const w = Y(-sc.wd); if (w > 0) u.push(`<rect width="${W}" height="${S(clamp(w, 0, H))}" fill="${C.sky}"/>`); }
  if (!air && !o.bare) {
    u.push(`<rect y="${S(clamp(g0, 0, H))}" width="${W}" height="${S(clamp(H - g0, 0, H))}" fill="${sea ? C.bed : C.soil}"/>`);
    if (!sea) { let top = 0; [...sc.layers].sort((a, b) => a.d - b.d).forEach((l, i) => { const y0 = clamp(Y(top), 0, H), y1 = clamp(Y(l.d), 0, H); if (y1 > y0) u.push(`<rect y="${S(y0)}" width="${W}" height="${S(y1 - y0)}" fill="${i % 2 ? C.soil : C.soil2}"/>`); v.push(`<path d="M0 ${S(Y(l.d))}H${W}" stroke="${line}" stroke-dasharray="7 5"/>`); top = l.d; }); }
    // the seabed stops at what is half in it
    const half = !sea ? [] : [...P.filter(k => !k.duct).map(k => [k.x, k.d, k.De / 2]), ...ducts(d).map(q => [q.x, q.d, q.do / 2000]), ...d.parts.flatMap(p => p.type === 'heat' ? [[p.x, p.d, p.dia / 2000 + p.ins / 1000]] : p.type === 'ecc' ? [[p.x, p.d, eccD(p) / 2000]] : [])].filter(q => Math.abs(q[1]) < q[2]).map(([x, z, r]) => [X(x) - Math.sqrt(r * r - z * z) * s, X(x) + Math.sqrt(r * r - z * z) * s]).sort((a, b) => a[0] - b[0]);
    v.push(`<path d="M0 ${S(g0)}${half.map(q => `H${S(clamp(q[0], 0, W))}M${S(clamp(q[1], 0, W))} ${S(g0)}`).join('')}H${W}" fill="none" stroke="${C.ink}" stroke-width="2.2"/>`);
  }
  if (o.grid && !fv) { const st = gridStep(s), x0 = V.x - W / 2 / s, z0 = V.d - H / 2 / s; let p = ''; for (let x = Math.ceil(x0 / st) * st; X(x) < W; x += st) p += `M${S(X(x))} 0V${H}`; for (let z = Math.ceil(z0 / st) * st; Y(z) < H; z += st) p += `M0 ${S(Y(z))}H${W}`; u.push(`<path d="${p}" stroke="${C.grid}"/>`); }
  // what stands in it
  if (sc.type === 'tunnel' && !o.bare) { const [a, b] = tunnelPolys(sc.tun); u.push(`<path d="${poly(a.pts)}" fill="${C.lining}"/><path d="${poly(b.pts)}" fill="${C.air}"/>`); v.push(`<path d="${poly(a.pts)}${poly(b.pts)}" fill="none" stroke="${line}"/>`); }
  if (air && !o.bare) support(standOf(d, P));
  const parts = [...d.parts].sort((a, b) => rank(a) - rank(b)), sel = id => o.sel === id || (o.multi && o.multi.includes(id));
  for (const p of parts) {
    const on = sel(p.id), mark = on ? `stroke="var(--cds-sel)" stroke-width="2.4"` : `stroke="${line}" stroke-width="1"`;
    if (p.type === 'fill' || p.type === 'bank') { const q = poly(partPolys(p)[0].pts); u.push(`<path d="${q}" fill="${p.type === 'fill' ? C.fill : C.concrete}"/>`); v.push(`<path d="${q}" fill="none" ${mark}/>`); }
    else if (p.type === 'trough') { const [a, b] = partPolys(p); u.push(`<path d="${poly(a.pts)}" fill="${C.concrete}"/><path d="${poly(b.pts)}" fill="${p.fill === 'air' ? C.air : FILLS.sand}"/>`); v.push(`<path d="${poly(a.pts)}${poly(b.pts)}" fill="none" ${mark}/>`); }
    else if (p.type === 'heat') { if (p.ins > 0) u.push(circ(p.x, p.d, p.dia / 2000 + p.ins / 1000, `fill="#e8c9a0"`)); u.push(circ(p.x, p.d, p.dia / 2000, `fill="#c8463b"`)); v.push(circ(p.x, p.d, p.dia / 2000 + p.ins / 1000, `fill="none" ${mark}`), circ(p.x, p.d, p.dia / 2000, `fill="none" stroke="${line}"`)); }
    else if (p.type === 'ecc') { const r = Math.max(eccD(p) / 2000, 2.5 / s); u.push(circ(p.x, p.d, r, `fill="${METALS[p.mat]}"`)); v.push(circ(p.x, p.d, r, `fill="none" ${mark}`)); }
    else if (p.type === 'plate') { if (p.shape === 'plate') { const a = p.ang * Math.PI / 180, cx = X(p.x), cy = Y(p.d), dx = Math.cos(a) * p.w / 2 * s, dy = Math.sin(a) * p.w / 2 * s, w = Math.max(2, p.t / 1000 * s), l = `M${S(cx - dx)} ${S(cy - dy)}L${S(cx + dx)} ${S(cy + dy)}`; (fv ? v : u).push(`<path d="${l}" stroke="${fv ? line : METALS[p.mat]}" stroke-width="${S(fv ? Math.max(1.4, p.t / 1000 * s) : w)}" ${fv ? 'stroke-opacity=".8" ' : ''}fill="none"/>`); if (on) v.push(`<path d="${l}" stroke="var(--cds-sel)" stroke-width="${S(w + 4)}" stroke-opacity=".5" fill="none"/>`); } else { const pp = partPolys(p), q = pp.map(z => poly(z.pts)).join(''); u.push(`<path d="${q}" fill="${METALS[p.mat]}" fill-rule="evenodd"/>`); v.push(`<path d="${q}" fill="none" ${mark}/>`); } }
  }
  for (const q of ducts(d)) { if (!seen(q.x, q.d, q.do / 2000)) continue; const on = sel(q.parent || q.id); u.push(circ(q.x, q.d, q.do / 2000, `fill="${DUCTS[q.mat] || DUCTS.pvc}"`), circ(q.x, q.d, q.di / 2000, `fill="${FILLS[q.fill] || C.air}"`)); v.push(circ(q.x, q.d, q.do / 2000, `fill="none" stroke="${on ? 'var(--cds-sel)' : line}" stroke-width="${on ? 2 : 1}"`)); if (fv) v.push(circ(q.x, q.d, q.di / 2000, `fill="none" stroke="${line}" stroke-width=".8"`)); }
  // cables
  for (const k of P) {
    if (!seen(k.x, k.d, k.De / 2)) continue; const r = k.De / 2 * s, x = X(k.x), y = Y(k.d), c = d.circuits[k.ci], off = !c.on;
    if (r < 3) u.push(`<circle cx="${S(x)}" cy="${S(y)}" r="${Math.max(2.4, r)}" fill="${C.ink}"/>`);
    else u.push(`<g transform="translate(${S(x)} ${S(y)})"${off ? ' opacity=".45"' : ''}>${radial(k.c, s / 1000, { L: k.L, flat: true })}</g>`);
    if (fv && r > 3) { let q = `<circle r="${S(r)}"/>`; const at = z => ` cx="${S(z.x / 1000 * s)}" cy="${S(-z.y / 1000 * s)}"`; if (r > 9) for (const l of k.L.outer) if (l.key !== 'fill' && (r > 60 || l.metal)) q += `<circle r="${S(l.r1 / 1000 * s)}"/>`; if (!k.L.S) for (const z of k.L.cores) for (const l of k.L.core) if (r > 9 && (r > 60 || l.metal || l.key === 'ins')) q += `<circle${at(z)} r="${S(l.r1 / 1000 * s)}"/>`; v.push(`<g transform="translate(${S(x)} ${S(y)})" fill="none" stroke="${line}" stroke-width="1">${q}</g>`); }
    if (o.sel === c.id || (o.multi && o.multi.includes(c.id))) v.push(`<circle cx="${S(x)}" cy="${S(y)}" r="${S(Math.max(6, r + 3.5))}" fill="none" stroke="var(--cds-sel)" stroke-width="2.2"${o.cable === k.id ? '' : o.cable ? ' stroke-opacity=".35"' : ''}/>`);
  }
  // crossings lie across the section
  if (!air && sc.type !== 'tunnel') for (const q of d.crossings) { const y = Y(q.d), on = sel(q.id); if (y < -30 || y > H + 30) continue; const w = Math.max(3, (q.kind === 'pipe' ? (q.dia + 2 * q.ins) / 1000 : 0.08) * s); v.push(`<g${q.on ? '' : ' opacity=".4"'}><path d="M0 ${S(y)}H${W}" stroke="${on ? 'var(--cds-sel)' : '#c8463b'}" stroke-width="${S(w)}" stroke-opacity="${on ? 0.45 : 0.22}"/><path d="M0 ${S(y)}H${W}" stroke="${on ? 'var(--cds-sel)' : '#c8463b'}" stroke-dasharray="9 5"/></g>`); }
  // probes
  for (const p of d.parts) {
    if (p.type !== 'probe' && p.type !== 'line') continue; const on = sel(p.id), x = X(p.x), y = Y(p.d), a = `stroke="${on ? 'var(--cds-sel)' : C.ink}" stroke-width="${on ? 2.4 : 1.6}"`;
    if (p.type === 'probe') v.push(`<g fill="none" stroke="${C.halo}" stroke-width="4.5" stroke-opacity=".8"><path d="M${S(x - 8)} ${S(y)}H${S(x + 8)}M${S(x)} ${S(y - 8)}V${S(y + 8)}"/></g><path d="M${S(x - 8)} ${S(y)}H${S(x + 8)}M${S(x)} ${S(y - 8)}V${S(y + 8)}" ${a}/>`);
    else { const t = p.ang * Math.PI / 180, dx = Math.cos(t) * p.w / 2 * s, dy = Math.sin(t) * p.w / 2 * s, l = `M${S(x - dx)} ${S(y - dy)}L${S(x + dx)} ${S(y + dy)}`; v.push(`<path d="${l}" stroke="${C.halo}" stroke-width="4.5" stroke-opacity=".8"/><path d="${l}" ${a} stroke-dasharray="6 3"/><circle cx="${S(x - dx)}" cy="${S(y - dy)}" r="3.5" fill="${C.ink}"/>`); }
  }
  if (o.dims) v.push(dims(d, P, o, X, Y, C, W, H));
  v.push(labels(d, P, o, X, Y, s, C, W, H));
  return { under: u.join(''), over: v.join('') };
}
const rank = p => ({ fill: 0, bank: 1, trough: 2, plate: 3 })[p.type] ?? 4;
export const gridStep = s => { const w = 90 / s, p = 10 ** Math.floor(Math.log10(w)), m = w / p; return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p; };
const mono = `font-family="'DM Mono', ui-monospace, monospace"`;
const dimText = m => m < 1 ? Math.round(m * 1000) + ' mm' : (Math.round(m * 1000) / 1000) + ' m';
/* Spacing between neighbours of the picked circuit, and how deep it lies. */
function dims(d, P, o, X, Y, C, W, H) {
  const c = d.circuits.find(q => q.id === o.sel) || (d.circuits.length === 1 ? d.circuits[0] : null); if (!c) return ''; const ci = d.circuits.indexOf(c), l = P.filter(k => k.ci === ci).sort((a, b) => a.x - b.x || a.d - b.d); if (!l.length) return ''; let out = '';
  let alt = 0; const low = Math.max(...l.map(k => Y(k.d + k.De / 2))), arrow = (x0, y0, x1, y1, t) => { const L = Math.hypot(x1 - x0, y1 - y0); if (L < 16) return ''; const hz = Math.abs(x1 - x0) > Math.abs(y1 - y0), mx = (x0 + x1) / 2, my = (y0 + y1) / 2, w = t.length * 6.8 + 10; const e = hz ? `M${S(x0)} ${S(y0 - 5)}v10M${S(x1)} ${S(y1 - 5)}v10` : `M${S(x0 - 5)} ${S(y0)}h10M${S(x1 - 5)} ${S(y1)}h10`; return `<path d="M${S(x0)} ${S(y0)}L${S(x1)} ${S(y1)}${e}" stroke="${C.ink}" stroke-opacity=".7" fill="none"/>${tag(mx, hz && L < w ? my + 14 + 19 * (alt++ % 2) : my, t, C)}`; };
  if (l.length > 1 && l.length < 10 && c.form !== 'tre') { const flat = l.every(k => Math.abs(k.d - l[0].d) < 1e-4), vert = l.every(k => Math.abs(k.x - l[0].x) < 1e-4); if (flat) for (let i = 1; i < l.length; i++) out += arrow(X(l[i - 1].x), low + 18, X(l[i].x), low + 18, dimText(l[i].x - l[i - 1].x)); else if (vert) { const r = Math.max(...l.map(k => X(k.x + k.De / 2))), z = [...l].sort((a, b) => a.d - b.d); for (let i = 1; i < z.length; i++) out += arrow(r + 26, Y(z[i - 1].d), r + 26, Y(z[i].d), dimText(z[i].d - z[i - 1].d)); } }
  if (d.scene.type === 'buried' || d.scene.type === 'subsea') {
    const k = l[l.length - 1], x = X(k.x + k.De / 2) + 58, z = l.reduce((a, q) => a + q.d, 0) / l.length, top = Math.min(...l.map(q => q.d - q.De / 2)), bot = Math.max(...l.map(q => q.d + q.De / 2));
    if (d.scene.type === 'subsea' && top < -1e-3) { if (bot > 1e-3) out += arrow(x, Y(0), x, Y(bot), dimText(bot)); else if (bot < -0.02) out += arrow(x, Y(bot), x, Y(0), dimText(-bot)); }   // how far it is sunk in, or how high above
    else if (z > 0.02) out += arrow(x, Y(0), x, Y(z), dimText(z));
  }
  // in open air, how high the lowest of them is, clear of what holds it
  if (d.scene.type === 'air' && Y(0) < H - 4) { const z = Math.max(...l.map(q => q.d)), q = standOf(d, P); if (z < -0.05 && q) out += arrow(X(q.head[1]) + 34, Y(0), X(q.head[1]) + 34, Y(z), dimText(-z)); }
  return out;
}
/* How wide a text is drawn, px. */
let ruler = null; const wide = (t, font) => { ruler ||= document.createElement('canvas').getContext('2d'); ruler.font = font; return ruler.measureText(t).width; };
const tag = (x, y, t, C) => { const w = Math.ceil(wide(t, "11.5px 'DM Sans'")) + 11; return `<rect x="${S(x - w / 2)}" y="${S(y - 9)}" width="${S(w)}" height="18" rx="5" fill="${C.halo}" fill-opacity=".92"/><text x="${S(x)}" y="${S(y + 4)}" text-anchor="middle" font-size="11.5" ${mono} fill="${C.ink}">${esc(t)}</text>`; };
/* A label by every cable, kept clear of the cables and of each other. o.frame: and inside the picture, for one that is printed. */
function labels(d, P, o, X, Y, s, C, W, H) {
  if (!o.label) return ''; const put = [], out = [], lines = [], blocks = P.map(k => [X(k.x) - k.De / 2 * s, Y(k.d) - k.De / 2 * s, X(k.x) + k.De / 2 * s, Y(k.d) + k.De / 2 * s]), hit = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
  P.forEach((k, i) => {
    const t = o.label(k, i); if (!t) return; const x = X(k.x), y = Y(k.d), r = k.De / 2 * s; if (x < -50 || x > W + 50 || y < -50 || y > H + 50) return; const [a, b] = Array.isArray(t) ? t : [t, ''], w = Math.ceil(wide(a, "700 12px 'DM Sans'") + (b ? wide(b, "500 12px 'DM Mono'") + 5 : 0)) + 13, hh = 20;
    const mates = P.filter(q => q.ci === k.ci && q.g === k.g), mx = mates.reduce((q, z) => q + z.x, 0) / mates.length, my = mates.reduce((q, z) => q + z.d, 0) / mates.length, dx = k.x - mx, dy = k.d - my, g = 6, up = [x - w / 2, y - r - g - hh], dn = [x - w / 2, y + r + g], lf = [x - r - g - w, y - hh / 2], rt = [x + r + g, y - hh / 2], order = Math.abs(dy) > 1e-6 && Math.abs(dx) > 1e-6 ? (dx < 0 ? [lf, dn, up, rt] : [rt, dn, up, lf]) : Math.abs(dy) > 1e-6 && Math.abs(dx) < 1e-6 && mates.every(q => Math.abs(q.x - k.x) < 1e-6) ? [lf, rt, up, dn] : dy > 1e-6 ? [dn, rt, lf, up] : [up, dn, lf, rt];
    for (let j = 1; j < (o.frame ? 9 : 5); j++) order.push([up[0], up[1] - j * 23], [dn[0], dn[1] + j * 23]);
    if (o.frame) { for (const p of order) p[0] = Math.max(3, Math.min(W - w - 3, p[0])); const all = order.splice(0); order.push(...all.filter(p => p[1] > 2 && p[1] + hh < H - 2 && !hit([p[0], p[1], p[0] + w, p[1] + hh], blocks[i]))); if (!order.length) order.push(all[0]); }
    const own = blocks[i], at = order.find(p => { const b = [p[0], p[1], p[0] + w, p[1] + hh]; return !put.some(q => hit(b, q)) && !blocks.some(q => q !== own && hit(b, q)); }) || order[0], far = Math.abs(at[1] - up[1]) > 24 && Math.abs(at[1] - dn[1]) > 24 && at[0] === up[0]; put.push([at[0] - 2, at[1] - 1, at[0] + w + 2, at[1] + hh + 1]);
    if (far) (o.frame ? lines : out).push(`<path d="M${S(x)} ${S(at[1] < y ? at[1] + hh : at[1])}L${S(x)} ${S(at[1] < y ? y - r : y + r)}" stroke="${C.ink}" stroke-opacity=".6"/>`);
    out.push(`<g class="cds-tag"><rect x="${S(at[0])}" y="${S(at[1])}" width="${S(w)}" height="${hh}" rx="6" fill="${C.halo}" fill-opacity=".94" stroke="${C.line}" stroke-opacity=".35"/><text x="${S(at[0] + 6)}" y="${S(at[1] + 14)}" font-size="12" font-weight="700" fill="${C.ink}">${esc(a)}${b ? `<tspan dx="5" ${mono} font-weight="500">${esc(b)}</tspan>` : ''}</text></g>`);
  });
  return lines.join('') + out.join('');
}

/* ---- The stage ---- */
export function createStage(app, host) {
  const base = h('div', { class: 'cds-layer' }), cv = h('canvas', { class: 'cds-field', 'aria-hidden': 'true' }), top = h('div', { class: 'cds-layer' }), over = h('div', { class: 'cds-layer', 'data-ghost': '', 'aria-hidden': 'true' }); host.append(base, cv, top, over);
  const V = { x: 0, d: 0.6, s: 400 }; let W = 1, H = 1, frame = 0, idle = 0, hover = null, last = null; const ctx = cv.getContext('2d'), night = () => !document.body.classList.contains('light');
  const size = () => { const r = host.getBoundingClientRect(); W = Math.max(1, Math.round(r.width)); H = Math.max(1, Math.round(r.height)); };
  /* The part of the screen the panels leave free: [left, top, right, bottom] */
  function insets() {
    const r = host.getBoundingClientRect(), out = [16, 12, 16, 40], phone = r.width <= 767; for (const id of ['cdsPalette', 'cdsSide']) { const e = document.getElementById(id); if (!e || phone) continue; const q = e.getBoundingClientRect(); if (e.classList.contains('is-folded')) continue; if (q.left < r.width / 3 && q.right < r.width / 2) out[0] = Math.max(out[0], q.right - r.left + 12); else if (q.left > r.width / 2) out[2] = Math.max(out[2], r.right - q.left + 12); }
    const t = document.querySelector('.cds-toolbar'); if (t) out[1] = t.getBoundingClientRect().bottom - r.top + 56; if (phone) { out[1] += app.field && app.drawOpts().field ? 62 : 30; out[3] = 124; } if (app.view !== 'X' && app.picking()) out[3] = phone ? 210 : 214; if (out[0] + out[2] > r.width - 180) { out[0] = out[2] = 16; } return out;
  }
  function bounds() {
    const P = app.P, d = app.d, b = [Infinity, Infinity, -Infinity, -Infinity], add = (x, z, rx, ry = rx) => { b[0] = Math.min(b[0], x - rx); b[1] = Math.min(b[1], z - ry); b[2] = Math.max(b[2], x + rx); b[3] = Math.max(b[3], z + ry); };
    P.forEach(k => add(k.x, k.d, k.De / 2)); d.parts.forEach(p => add(p.x, p.d, Math.max((p.w || 0) / 2, (p.do || p.dia || 0) / 2000, 0.03), Math.max((p.h || 0) / 2, (p.do || p.dia || 0) / 2000, 0.03))); if (d.scene.type === 'tunnel') add(d.scene.tun.x, d.scene.tun.d, d.scene.tun.w / 2 + d.scene.tun.wall, (d.scene.tun.shape === 'rect' ? d.scene.tun.h : d.scene.tun.w) / 2 + d.scene.tun.wall);
    if (b[0] === Infinity) return [-1, -0.4, 1, 1.6]; if (d.scene.type === 'buried' && b[1] < 6) b[1] = Math.min(b[1], -0.12); if (d.scene.type === 'subsea' && b[1] < 6) { b[1] = Math.min(b[1], -0.3); b[3] = Math.max(b[3], 0.15); } return b;
  }
  const scaleOf = (b, pad) => { const i = insets(); return Math.min(Math.max(60, W - i[0] - i[2]) / ((b[2] - b[0]) * pad), Math.max(60, H - i[1] - i[3]) / ((b[3] - b[1]) * pad)); };
  function frameBox(b, pad = 1.35, most = 20000) { size(); const i = insets(), w = Math.max(60, W - i[0] - i[2]), hh = Math.max(60, H - i[1] - i[3]); V.s = clamp(Math.min(w / Math.max(1e-4, (b[2] - b[0]) * pad), hh / Math.max(1e-4, (b[3] - b[1]) * pad)), 2, most); V.x = (b[0] + b[2]) / 2 - (i[0] + w / 2 - W / 2) / V.s; V.d = (b[1] + b[3]) / 2 - (i[1] + hh / 2 - H / 2) / V.s; draw1(); }
  const fit = () => { size(); const b = withStand(bounds(), app.d, app.P, q => scaleOf(q, 1.35)), k = app.d.scene.type === 'air' && app.P.length ? 1.2 : 1.5; frameBox([b[0] - 0.04, b[1], b[2] + 0.04, b[3] + 0.04], k, 6000); };
  function zoomTo(k) { frameBox([k.x - k.De / 2, k.d - k.De / 2, k.x + k.De / 2, k.d + k.De / 2], 1.25); }
  function zoom(f, px, py) { const i = insets(); px ??= (i[0] + W - i[2]) / 2; py ??= (i[1] + H - i[3]) / 2; const s1 = clamp(V.s * f, 2, 80000), x = V.x + (px - W / 2) / V.s, z = V.d + (py - H / 2) / V.s; V.s = s1; V.x = x - (px - W / 2) / s1; V.d = z - (py - H / 2) / s1; draw1(true); }
  const world = e => { const r = host.getBoundingClientRect(); return [V.x + (e.clientX - r.left - W / 2) / V.s, V.d + (e.clientY - r.top - H / 2) / V.s, e.clientX - r.left, e.clientY - r.top]; };

  function draw1(moving) { if (moving) { clearTimeout(idle); idle = setTimeout(() => { idle = 0; request(); }, 140); } request(); }
  function request() { if (!frame) frame = requestAnimationFrame(() => { frame = 0; render(); }); }
  function render() {
    size(); const o = app.drawOpts(), g = draw(app.d, app.P, V, W, H, { ...o, night: night(), insets: insets() }), svg = s => `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${s}</svg>`;
    base.innerHTML = svg(g.under); const f = o.field && app.field;
    if (f) { const q = idle ? 0.6 : Math.min(2, window.devicePixelRatio || 1); cv.width = Math.round(W * q); cv.height = Math.round(H * q); paint(f, o, q); cv.hidden = false; } else { cv.hidden = true; last = null; }
    top.innerHTML = svg((f ? marks(o) : '') + g.over + (o.grid ? scaleMarks() : '')); app.onDraw(V, last); if (carried) drawGhost();
  }
  /* What is carried in from the left, where it would land: { d, P, id } holds that one thing, or null. */
  let carried = null;
  function ghost(g) { if (g === carried) return; carried = g; drawGhost(); }
  function drawGhost() { if (!carried) { over.replaceChildren(); return; } const { d, P, id } = carried, g = draw(d, P, V, W, H, { night: night(), bare: true, sel: id, dims: app.drawOpts().dims, label: k => labelName(d, k) }); over.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><g opacity=".62">${g.under}</g>${g.over}</svg>`; }
  /* How far down the screen it reaches, px. */
  const ghostEnd = () => carried ? Math.max(...[...over.querySelectorAll('g[opacity], .cds-tag, text')].map(e => e.getBoundingClientRect().bottom)) : null;
  function paint(f, o, q) {
    const Z = { x: V.x, d: V.d, s: V.s * q }, r = f.paint(o.field, Z, cv.width, cv.height, { ...o.paint, night: night(), mesh: o.mesh && { w: 0.6 * q, ...(o.field === 'T' || night() ? { ink: [255, 255, 255], a: 0.34 } : { ink: [20, 32, 58], a: 0.3 }) } }); last = { sc: r.sc, v: r.v, q, w: cv.width, h: cv.height }; ctx.putImageData(r.im, 0, 0);
    if (o.dry) { ctx.beginPath(); for (const l of f.dryLine(o.dry)) l.forEach(([x, y], i) => ctx[i ? 'lineTo' : 'moveTo'](cv.width / 2 + (x - V.x) * Z.s, cv.height / 2 - (y + V.d) * Z.s)); ctx.lineJoin = 'round'; ctx.setLineDash([7 * q, 4 * q]); ctx.lineWidth = 2 * q; ctx.strokeStyle = '#fff'; ctx.stroke(); ctx.setLineDash([]); }
  }
  /* Figures on the contour lines below the hottest cable, and arrows along the heat. */
  function marks(o) {
    if (!last || !app.P.length) return ''; const out = [], { v, w, h: hh, q, sc } = last, C = PAPER[night() ? 'night' : 'day'], val = (x, y) => { const c = Math.round(x * q), r = Math.round(y * q); return c < 0 || r < 0 || c >= w || r >= hh ? NaN : v[r * w + c]; };
    if (o.field === 'T' && o.paint.contours !== false) {
      const k = app.P[app.hotIndex()] || app.P[0], x = W / 2 + (k.x - V.x) * V.s, y0 = H / 2 + (k.d - V.d) * V.s + k.De / 2 * V.s + 4, round = [...ducts(app.d).map(q => [q.x, q.d, q.do / 2000]), ...app.P.map(q => [q.x, q.d, q.De / 2])], inside = y => { const z = V.d + (y - H / 2) / V.s; return round.some(q => Math.hypot(q[0] - k.x, q[1] - z) < q[2] + 5 / V.s); }; let lastY = y0 + 14, b0 = null;
      if (x > 0 && x < W) for (let y = Math.max(0, y0); y < H - 6; y++) { const z = val(x, y); if (z !== z || inside(y)) { b0 = null; continue; } const b = Math.floor((z - sc.lo) / sc.step); if (b0 !== null && b !== b0 && y - lastY > 24) { const t = short(sc.lo + Math.max(b, b0) * sc.step) + '°'; out.push(`<text x="${S(x)}" y="${S(y + 4)}" text-anchor="middle" font-size="11" ${mono} fill="#fff" stroke="rgba(13,22,40,.55)" stroke-width="3" paint-order="stroke">${t}</text>`); lastY = y; } b0 = b; }
    }
    if (o.arrows && o.field === 'T') { let p = ''; const st = 44, e = 4; for (let y = st / 2; y < H; y += st) for (let x = st / 2; x < W; x += st) { const gx = val(x + e, y) - val(x - e, y), gy = val(x, y + e) - val(x, y - e), m = Math.hypot(gx, gy); if (!(m > 1e-3)) continue; const a = -gx / m, b = -gy / m, l = clamp(7 + 5 * Math.log10(1 + m * 20), 7, 20); p += `M${S(x - a * l / 2)} ${S(y - b * l / 2)}L${S(x + a * l / 2)} ${S(y + b * l / 2)}l${S(-a * 5 - b * 3.2)} ${S(-b * 5 + a * 3.2)}M${S(x + a * l / 2)} ${S(y + b * l / 2)}l${S(-a * 5 + b * 3.2)} ${S(-b * 5 - a * 3.2)}`; } out.push(`<path d="${p}" fill="none" stroke="#fff" stroke-opacity=".8" stroke-width="1.3"/>`); }
    return out.join('');
  }
  /* Coordinates along the edges of the free area. */
  function scaleMarks() {
    const i = insets(), st = gridStep(V.s), C = PAPER[night() ? 'night' : 'day'], out = [], a = `font-size="10.5" ${mono} fill="${C.soft}" stroke="${C.halo}" stroke-opacity=".75" stroke-width="3" paint-order="stroke"`, y = H - 46, n = v => (Math.abs(v) < 1e-9 ? 0 : +v.toPrecision(6)), sg = app.d.scene.type === 'air' ? -1 : 1;
    for (let x = Math.ceil((V.x - W / 2 / V.s) / st) * st, X; (X = W / 2 + (x - V.x) * V.s) < W; x += st) if (X > i[0] + 40 && X < W - i[2] - 30) out.push(`<text x="${S(X)}" y="${y}" text-anchor="middle" ${a}>${n(x)}</text>`);
    for (let z = Math.ceil((V.d - H / 2 / V.s) / st) * st, Y; (Y = H / 2 + (z - V.d) * V.s) < H; z += st) if (Y > i[1] && Y < y - 14) out.push(`<text x="${S(i[0] + 2)}" y="${S(Y + 4)}" ${a}>${n(z * sg)}${Math.abs(z) < st / 2 ? ' m' : ''}</text>`);
    return out.join('');
  }

  /* ---- What is under the pointer ---- */
  function pick(x, z) {
    const near = 6 / V.s, d = app.d, P = app.P; for (const p of d.parts) { if (p.type === 'probe' && Math.hypot(p.x - x, p.d - z) < near * 1.8) return { kind: 'part', id: p.id }; if (p.type === 'line') { const a = p.ang * Math.PI / 180, t = clamp((x - p.x) * Math.cos(a) + (z - p.d) * Math.sin(a), -p.w / 2, p.w / 2); if (Math.hypot(x - p.x - t * Math.cos(a), z - p.d - t * Math.sin(a)) < near) return { kind: 'part', id: p.id }; } }
    let best = null, bd = Infinity; for (const k of P) { const q = Math.hypot(k.x - x, k.d - z) - Math.max(k.De / 2, near); if (q < 0 && q < bd) { bd = q; best = k; } } if (best) return { kind: 'circuit', id: d.circuits[best.ci].id, cable: best.id };
    for (const p of d.parts) if ((p.type === 'heat' || p.type === 'ecc') && Math.hypot(p.x - x, p.d - z) < Math.max(near, p.type === 'heat' ? p.dia / 2000 + p.ins / 1000 : eccD(p) / 2000)) return { kind: 'part', id: p.id };
    for (const q of ducts(d)) if (Math.hypot(q.x - x, q.d - z) < q.do / 2000) return { kind: 'part', id: q.parent || q.id };
    if (d.scene.type !== 'air' && d.scene.type !== 'tunnel') for (const c of d.crossings) if (Math.abs(c.d - z) < Math.max(near, c.kind === 'pipe' ? c.dia / 2000 + c.ins / 1000 : 0.04)) return { kind: 'crossing', id: c.id };
    for (const p of [...d.parts].sort((a, b) => rank(b) - rank(a))) { if (p.type === 'plate' && p.shape === 'plate') { const a = p.ang * Math.PI / 180, t = clamp((x - p.x) * Math.cos(a) + (z - p.d) * Math.sin(a), -p.w / 2, p.w / 2); if (Math.hypot(x - p.x - t * Math.cos(a), z - p.d - t * Math.sin(a)) < Math.max(near, p.t / 2000)) return { kind: 'part', id: p.id }; continue; } const l = partPolys(p); if (l.length && inside(l[0].pts, x, -z)) return { kind: 'part', id: p.id }; }
    return null;
  }
  /* The support under the pointer: it is set in the Scene tab. */
  const onStand = (x, z) => { if (app.d.scene.type !== 'air') return false; const q = standOf(app.d, app.P); return !!q && q.items.some(i => inside(i.p, x, -z)); };
  const inside = (P, x, y) => { let q = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if (P[i][1] > y !== P[j][1] > y && x < (P[j][0] - P[i][0]) * (y - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) q = !q; return q; };

  /* ---- By hand ---- */
  let act = null; const touch = new Map();
  /* What goes along with what is dragged: the cables in a duct, a bank or a trough. */
  function movers(sel) {
    const d = app.d, ids = app.multi.length > 1 && app.multi.includes(sel.id) ? [...app.multi] : [sel.id], set = new Set(ids);
    for (const id of ids) { const p = d.parts.find(q => q.id === id); if (!p || !['duct', 'bank', 'trough'].includes(p.type)) continue; const mine = k => p.type === 'trough' ? inside(partPolys(p)[1].pts, k.x, -k.d) : !!k.duct && (k.duct === p.id || k.duct.startsWith(p.id + '.')); d.circuits.forEach((c, ci) => { const l = app.P.filter(k => k.ci === ci); if (l.length && l.every(mine)) set.add(c.id); }); if (p.type === 'trough') d.parts.forEach(q => { if (q.type === 'ecc' && inside(partPolys(p)[1].pts, q.x, -q.d)) set.add(q.id); }); }
    return set;
  }
  function snapMove(dx, dz, a, free) {
    if (free) return [dx, dz, false]; const st = app.snapStep(V.s); let ox = dx, oz = dz; if (st > 0) { ox = Math.round((a.x + dx) / st) * st - a.x; oz = Math.round((a.d + dz) / st) * st - a.d; }
    const tol = 9 / V.s, mine = a.cables, others = app.P.filter(k => !a.ids.has(k.id)); let got = false;
    if (mine.length && a.kind !== 'part') {
      for (const q of ducts(app.d)) { if (got) break; for (const k of mine) { const e = [q.x - k.x0, q.d - k.d0]; if (Math.hypot(e[0] - dx, e[1] - dz) < Math.max(tol, q.di / 2000 * 0.8)) { ox = e[0]; oz = e[1]; got = true; break; } } }
      if (!got) { let bd = tol; for (const k of mine) for (const o of others) { const x = k.x0 + dx - o.x, z = k.d0 + dz - o.d, L = Math.hypot(x, z), R = (k.De + o.De) / 2 * 1.0005; if (L > 1e-9 && Math.abs(L - R) < bd) { bd = Math.abs(L - R); ox = dx + x / L * (R - L); oz = dz + z / L * (R - L); got = true; } } }
    }
    return [ox, oz, got];
  }
  function start(e, sel, x, z) {
    const d = app.d; let anchor, cables = [];
    if (sel.kind === 'circuit') { const c = d.circuits.find(q => q.id === sel.id); if (app.cable && sel.cable === app.cable) { const k = app.P.find(q => q.id === sel.cable); cables = [k]; anchor = { x: k.x0, d: k.d0 }; } else { const [cx, cd] = c.form === 'custom' ? M.centre(d, c) : [c.x, c.d]; anchor = { x: cx, d: cd }; } }
    else if (sel.kind === 'part') { const p = d.parts.find(q => q.id === sel.id); anchor = { x: p.x, d: p.d }; } else { const c = d.crossings.find(q => q.id === sel.id); anchor = { x: 0, d: c.d }; }
    const mv = movers(sel); if (!cables.length) cables = app.P.filter(k => mv.has(d.circuits[k.ci].id)); act = { t: 'drag', sel, x, z, sx: e.clientX, sy: e.clientY, before: JSON.stringify(d), on: false, mv, a: { ...anchor, kind: sel.kind, cables: cables.map(k => ({ ...k })), ids: new Set(cables.map(k => k.id)) }, one: sel.kind === 'circuit' && app.cable && sel.cable === app.cable };
  }
  function dragTo(x, z, free) {
    const [dx, dz] = snapMove(x - act.x, z - act.z, act.a, free), d = JSON.parse(act.before);
    if (act.sel.kind === 'crossing') { const c = d.crossings.find(q => q.id === act.sel.id); c.d = +Math.max(0.05, c.d + dz).toFixed(4); }
    else if (act.one) { const c = d.circuits.find(q => q.id === act.sel.id), n = +act.sel.cable.split('.').pop() - 1; M.free(d, c); if (c.form === 'custom' && c.pos[n]) { c.pos[n].x = +(c.pos[n].x + dx).toFixed(5); c.pos[n].d = +(c.pos[n].d + dz).toFixed(5); } else M.shift(c, dx, dz); }
    else for (const id of act.mv) { const c = d.circuits.find(q => q.id === id), p = d.parts.find(q => q.id === id); if (c) M.shift(c, dx, dz); else if (p) { p.x = +(p.x + dx).toFixed(5); p.d = +(p.d + dz).toFixed(5); if (p.pts) p.pts = p.pts.map(q => [q[0] + dx, q[1] + dz]); } }
    app.live(d);
  }
  host.addEventListener('pointerdown', e => {
    if (e.button !== 0 && e.button !== 1) return; host.focus({ preventScroll: true }); touch.set(e.pointerId, e); host.setPointerCapture(e.pointerId); const [x, z] = world(e);
    if (touch.size === 2) { const [a, b] = [...touch.values()]; act = { t: 'pinch', L: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) }; return; }
    const hit = e.button === 0 ? pick(x, z) : null, add = e.shiftKey || e.ctrlKey || e.metaKey;
    if (hit && add) { app.toggleMulti(hit.id); act = null; return; }
    if (hit) { if (app.multi.length > 1 && app.multi.includes(hit.id)) { /* the group moves together */ } else if (!(app.sel && app.sel.id === hit.id)) app.select(hit); else if (app.cable && hit.cable && hit.cable !== app.cable) app.enter(hit.cable); start(e, hit, x, z); return; }
    if (add) { act = { t: 'box', x, z, x1: x, z1: z }; return; } act = { t: 'pan', sx: e.clientX, sy: e.clientY, x: V.x, d: V.d, moved: false };
  });
  host.addEventListener('pointermove', e => {
    const [x, z, px, py] = world(e); if (touch.has(e.pointerId)) touch.set(e.pointerId, e); hover = [x, z]; app.onHover(x, z, px, py);
    if (!act) { if (e.pointerType === 'mouse') { const q = pick(x, z) || onStand(x, z); host.style.cursor = q ? 'pointer' : ''; } return; }
    if (act.t === 'pinch') { const [a, b] = [...touch.values()]; if (!b) return; const L = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), r = host.getBoundingClientRect(); zoom(L / act.L, (a.clientX + b.clientX) / 2 - r.left, (a.clientY + b.clientY) / 2 - r.top); act.L = L; return; }
    if (act.t === 'pan') { if (!act.moved && Math.hypot(e.clientX - act.sx, e.clientY - act.sy) < 4) return; act.moved = true; host.classList.add('is-panning'); V.x = act.x - (e.clientX - act.sx) / V.s; V.d = act.d - (e.clientY - act.sy) / V.s; draw1(true); return; }
    if (act.t === 'box') { act.x1 = x; act.z1 = z; box(); return; }
    if (!act.on) { if (Math.hypot(e.clientX - act.sx, e.clientY - act.sy) < 4) return; act.on = true; host.classList.add('is-dragging'); } dragTo(x, z, e.altKey);
  });
  const up = e => {
    touch.delete(e.pointerId); host.classList.remove('is-panning', 'is-dragging'); const a = act; if (a && a.t === 'pinch') { act = touch.size ? null : null; return; } act = null; if (!a) return;
    if (a.t === 'pan' && !a.moved && e.type === 'pointerup') { app.select(null); if (onStand(a.x + (a.sx - host.getBoundingClientRect().left - W / 2) / V.s, a.d + (a.sy - host.getBoundingClientRect().top - H / 2) / V.s)) app.goTo(['scene']); } if (a.t === 'box') { boxEl.hidden = true; const [x0, x1] = [Math.min(a.x, a.x1), Math.max(a.x, a.x1)], [z0, z1] = [Math.min(a.z, a.z1), Math.max(a.z, a.z1)], d = app.d, ids = [...d.circuits.filter((c, ci) => { const l = app.P.filter(k => k.ci === ci); return l.length && l.every(k => k.x > x0 && k.x < x1 && k.d > z0 && k.d < z1); }).map(c => c.id), ...d.parts.filter(p => p.x > x0 && p.x < x1 && p.d > z0 && p.d < z1).map(p => p.id)]; app.setMulti(ids); }
    if (a.t === 'drag' && a.on) app.settle(a.before, 'Move');
  };
  host.addEventListener('pointerup', up); host.addEventListener('pointercancel', e => { if (act && act.t === 'drag' && act.on) app.live(JSON.parse(act.before)); act = null; touch.delete(e.pointerId); });
  host.addEventListener('pointerleave', () => { hover = null; app.onHover(null); });
  host.addEventListener('dblclick', e => { const [x, z] = world(e), q = pick(x, z); if (!q) return; if (q.cable) { if (app.cable === q.cable) app.editCable(app.d.circuits.find(c => c.id === q.id).cable); else app.enter(q.cable); } });
  host.addEventListener('wheel', e => { e.preventDefault(); const r = host.getBoundingClientRect(); zoom(Math.exp(-clamp(e.deltaY * (e.deltaMode ? 30 : 1), -240, 240) * (e.ctrlKey ? 0.008 : 0.0016)), e.clientX - r.left, e.clientY - r.top); }, { passive: false });
  const boxEl = h('div', { class: 'cds-box', hidden: true }); host.append(boxEl);
  function box() { const X = x => W / 2 + (x - V.x) * V.s, Y = z => H / 2 + (z - V.d) * V.s; boxEl.hidden = false; boxEl.style.cssText = `left:${Math.min(X(act.x), X(act.x1))}px;top:${Math.min(Y(act.z), Y(act.z1))}px;width:${Math.abs(X(act.x1) - X(act.x))}px;height:${Math.abs(Y(act.z1) - Y(act.z))}px`; }
  const ro = new ResizeObserver(() => { size(); request(); }); ro.observe(host);
  return { V, render: request, now: render, ghost, ghostEnd, fit, zoom, zoomTo, world, insets, bounds, pick, get size() { return [W, H]; }, get last() { return last; }, get busy() { return !!act; }, canvas: cv, showAt(x, z) { const i = insets(), px = W / 2 + (x - V.x) * V.s, py = H / 2 + (z - V.d) * V.s; if (px < i[0] || px > W - i[2] || py < i[1] || py > H - i[3]) fit(); } };
}
export const labelName = (d, k) => { const c = d.circuits[k.ci], ph = phaseName(k), many = d.circuits.length > 1; return ph ? (many ? (c.name || '').replace(/^(\S{1,14}).*$/, (m, a) => m.length <= 12 ? m : a) + ' ' : '') + ph + (c.np > 1 ? k.g + 1 : '') : c.name || cableName(d, k); };
export { show };
