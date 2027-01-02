/* Files: the design, the picture of a view, the figures of a run. */

import { ticks } from './field.js';
import { MOUNT_NAME, SUP_MAT } from './schema.js';
import * as W from './picks.js';

export const slug = t => (t || 'cable-layout').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'cable-layout';
export function download(blob, name) { const a = document.createElement('a'), u = URL.createObjectURL(blob); a.href = u; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000); }
export const fileOf = d => ({ tool: 'cable-designer-simulator', kind: 'design', version: 1, design: d });
export const designIn = o => o && typeof o === 'object' ? o.design && typeof o.design === 'object' ? o.design : Array.isArray(o.cables) ? o : null : null;
export const saveJSON = d => download(new Blob([JSON.stringify(fileOf(d), null, 1)], { type: 'application/json' }), slug(d.name) + '.json');

const cell = v => v === null || v === undefined ? '' : typeof v === 'number' ? (Number.isFinite(v) ? String(+v.toPrecision(7)) : '') : /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v, csv = rows => new Blob(['\ufeff' + rows.map(r => r.map(cell).join(',')).join('\r\n') + '\r\n'], { type: 'text/csv;charset=utf-8' });
/* The cables an Optimised cable was chosen from, in the order of its goal */
function ranked(d, p, s) {
  const real = T => T > 250 ? 'Over 250' : T, /* no insulation lasts there, and far past it the sum means nothing */ of = n => p.loads.length > 1 ? ', ' + n : ''; return [['Rank', 'Cable', 'Maker', 'Diameter (mm)', 'Weight (kg/m)', `Cost per metre (${p.currency})`, ...p.loads.flatMap(l => [`Carries${of(l.name)} (A)`, `Conductor${of(l.name)} (°C)`]), 'Solved in full', 'State', 'Reason'],
    ...p.rows.map((r, i) => [i + 1, r.name, W.makerOf(s, r), r.De, r.kg, r.cost, ...p.loads.flatMap((_, j) => [r.I?.[j], real(W.tempOf(d, p, r, j))]), r.solved ? 'Yes' : 'No', r.state === 'bad' ? 'Left out' : W.stateOf(p, r), W.reasonOf(d, p, r, s)])];
}
export function resultsCSV(d, o) {
  const R = [['Circuit', 'Current (A)', 'Power (MVA or MW)', 'Hottest conductor (°C)', 'Loss (W/m)', 'IEC 60287 current (A)', 'Factor at crossings']]; o.rep.circuits.forEach((c, i) => { if (c) R.push([c.name, c.on ? (o.day ? o.day.I[i] : c.I) : 0, c.S, c.Tc, c.W, o.std?.ok ? o.std.circuits[i].I : null, o.cross ? o.cross.f[i] : null]); });
  R.push([], ['Cable', 'x (m)', 'Depth (m)', 'Current (A)', 'Conductor (°C)', 'Sheath (°C)', 'Jacket (°C)', 'Conductor loss (W/m)', 'Dielectric loss (W/m)', 'Sheath loss (W/m)', 'Armour loss (W/m)', 'AC resistance (ohm/m)', 'Sheath voltage (V/km)', 'Peak electric field (kV/mm)', 'IEC 60287 conductor (°C)']);
  o.rep.cables.forEach((k, i) => R.push([k.name, k.x, k.d, k.I, k.Tc, k.Ts, k.Tj, k.Wc, k.Wd, k.Ws, k.Wa, k.Rac, k.sh.length ? Math.max(...k.sh.map(q => q.E)) : null, o.el[i]?.max || null, o.std?.ok ? o.std.cables[i].Tc : null]));
  if (o.support?.parts.length) { R.push([], ['Support', 'Loss (W/m)', 'Hottest place (°C)']); for (const p of o.support.parts) R.push([MOUNT_NAME[o.support.mount] + ': ' + p.name, p.Wm, p.T]); }
  if (o.sup) { R.push([], ['Support', 'Material', ...o.rep.circuits.flatMap(c => c ? [c.name + ' (A)', c.name + ' (°C)'] : []), 'Loss in the support (W/m)']); for (const q of o.sup) R.push([MOUNT_NAME[q.mount], q.mat ? SUP_MAT[q.mat] : null, ...o.rep.circuits.flatMap((c, i) => c ? [q.I?.[i], q.Tc?.[i]] : []), q.W]); }
  if (o.day) { R.push([], ['Hour', ...o.day.T.map(t => o.rep.cables[t.i].name + ' (°C)')]); for (let t = 0; t < o.day.NT; t += o.day.NT / 24) R.push([t * 24 / o.day.NT, ...o.day.T.map(q => q.T[t])]); } if (o.emer) { R.push([], ['Hours of overload', ...o.emer.T.map(t => o.rep.cables[t.i].name + ' (°C)')]); o.emer.t.forEach((t, j) => R.push([t / 3600, ...o.emer.T.map(q => q.T[j])])); }
  if (o.cross) { R.push([], ['Along the route (m)', ...o.cross.cables.map(q => q.name + ' (°C)')]); (o.cross.cables[0]?.z || []).forEach((z, j) => R.push([z, ...o.cross.cables.map(q => q.T[j])])); }
  for (const p of o.opt || []) { const s = d.cables.find(c => c.id === p.id)?.opt; if (s) R.push([], [p.name], ...ranked(d, p, s)); } download(csv(R), slug(d.name) + '-results.csv');
}
export function fieldCSV(d, o) { const { X, n } = o.mesh, f = o.f, R = [['x (m)', 'Depth (m)', 'Temperature (°C)', 'Voltage (kV)', 'Vector potential, rms (Wb/m)']]; for (let i = 0; i < n; i++) R.push([X[2 * i], -X[2 * i + 1], Number.isNaN(f.T[i]) ? null : f.T[i], f.V ? f.V[i] : null, f.ar ? Math.hypot(f.ar[i], f.aj[i]) : f.ad ? f.ad[i] : null]); download(csv(R), slug(d.name) + '-field.csv'); }

/* The page's own fonts, carried inside a file so that the drawing reads the same elsewhere. */
let fonts = null;
const font = async (file, name) => { const b = await (await fetch(new URL('../../../assets/fonts/' + file, import.meta.url))).arrayBuffer(), u = new Uint8Array(b); let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return `@font-face{font-family:'${name}';font-weight:100 900;src:url(data:font/woff2;base64,${btoa(s)}) format('woff2')}`; };
export const faces = () => fonts ||= Promise.all([font('dm-sans.woff2', 'DM Sans'), font('dm-mono-400.woff2', 'DM Mono')]).then(l => l.join('')).catch(() => '');
export const picture = (svg, w, h2) => new Promise((ok, no) => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => no(new Error('the drawing could not be read')); im.src = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' })); im.width = w; im.height = h2; });
const legendSvg = (sc, col, W, H, ink, paper) => { const w = 240, x = W - w - 18, y = H - 62; return `<g font-family="'DM Sans',sans-serif"><rect x="${x - 12}" y="${y - 12}" width="${w + 24}" height="60" rx="8" fill="${paper}" fill-opacity=".92"/><text x="${x}" y="${y + 3}" font-size="12" font-weight="700" fill="${ink}">${sc.title}, ${sc.unit}</text>${col.map((c, i) => `<rect x="${x + i * w / col.length}" y="${y + 11}" width="${w / col.length + 0.3}" height="12" fill="rgb(${c.map(Math.round).join(',')})"/>`).join('')}${ticks(sc).map(([t, l], i, a) => `<text x="${x + t * w}" y="${y + 38}" font-size="10.5" font-family="'DM Mono',monospace" text-anchor="${i === 0 ? 'start' : i === a.length - 1 && t > 0.97 ? 'end' : 'middle'}" fill="${ink}">${l}</text>`).join('')}</g>`; };
/* The view as it stands. kind: 'png' or 'svg' (its field goes in as a picture) */
export async function viewFile(app, kind) {
  const st = app.stage, [W, H] = st.size, host = document.getElementById('cdsStage'), [a, b] = host.querySelectorAll('.cds-layer svg'), night = !document.body.classList.contains('light'), ink = night ? '#eaf1ff' : '#14203a', paper = night ? '#162033' : '#ffffff', css = await faces(), cv = st.canvas, last = cv.hidden ? null : st.last, col = last ? app.field.colours(last.sc, night) : null, sel = s => s.replace(/var\(--cds-sel\)/g, '#f47230'), mark = `<text x="${W - 14}" y="20" text-anchor="end" font-size="11" font-family="'DM Sans',sans-serif" fill="${ink}" fill-opacity=".7">tool.adjiebrotots.com</text>`, wrap = s => `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><style>${css}text{font-family:'DM Sans',sans-serif}</style>${s}</svg>`, over = sel(b ? b.innerHTML : '') + (last ? legendSvg(last.sc, col, W, H, ink, paper) : '') + mark, name = slug(app.d.name) + '-' + { lay: 'layout', T: 'thermal', B: 'magnetic', E: 'electric', J: 'losses' }[app.view];
  if (kind === 'svg') { download(new Blob([wrap(sel(a.innerHTML) + (last ? `<image width="${W}" height="${H}" href="${cv.toDataURL('image/png')}"/>` : '') + over)], { type: 'image/svg+xml' }), name + '.svg'); return; }
  const q = 2, c = document.createElement('canvas'), x = c.getContext('2d'); c.width = W * q; c.height = H * q; x.scale(q, q); x.drawImage(await picture(wrap(sel(a.innerHTML)), W, H), 0, 0, W, H); if (last) x.drawImage(cv, 0, 0, W, H); x.drawImage(await picture(wrap(over), W, H), 0, 0, W, H); const blob = await new Promise(ok => c.toBlob(ok, 'image/png')); download(blob, name + '.png');
}
/* Drawings of a panel, one under the other, as a file that stands on its own.
   parts: [{ title, host }], where host holds the svg and, for a chart of several lines, its key. */
export async function pictureOf(app, name, parts, kind) {
  const css = await faces(), st = getComputedStyle(document.body), real = s => s.replace(/var\((--[\w-]+)\)/g, (_, v) => st.getPropertyValue(v).trim() || '#888'), esc = t => t.replace(/&/g, '&amp;').replace(/</g, '&lt;'), P = 18; let y = P, W = 0, out = '';
  const all = parts.map(p => { const svg = p.host.querySelector('svg'), b = svg.viewBox.baseVal; W = Math.max(W, b.width + 2 * P); return { ...p, svg, w: b.width, h: b.height, key: [...p.host.querySelectorAll('.cds-key span')].map(q => [q.textContent, q.querySelector('i').style.background]) }; });
  for (const p of all) {
    out += `<text x="${P}" y="${y + 13}" class="t">${esc(p.title)}</text>`; y += 26; const c = p.svg.cloneNode(true); c.querySelector('[data-cross]')?.remove(); out += `<svg x="${P}" y="${y}" width="${p.w}" height="${p.h}" viewBox="0 0 ${p.w} ${p.h}">${new XMLSerializer().serializeToString(c).replace(/^<svg[^>]*>|<\/svg>$/g, '')}</svg>`; y += p.h + 8;
    let x = P; for (const [t, col] of p.key) { const w = t.length * 6.8 + 30; if (x > P && x + w > W - P) { x = P; y += 18; } out += `<rect x="${x}" y="${y + 6}" width="14" height="3" rx="1.5" fill="${col}"/><text x="${x + 20}" y="${y + 11}" class="k">${esc(t)}</text>`; x += w; } y += p.key.length ? 28 : 10;
  }
  const H = y + 14, sheet = real(`<rect width="${W}" height="${H}" fill="var(--panel)"/>${out}<text x="${W - P}" y="${H - 10}" text-anchor="end" class="m">tool.adjiebrotots.com</text>`), look = real(`${css}text{font-family:'DM Mono',monospace;font-size:10.5px;fill:var(--muted)}.t{font:700 14px 'DM Sans',sans-serif;fill:var(--text)}.k,.cds-xt.is-n{font-family:'DM Sans',sans-serif;font-size:12px;fill:var(--text)}.cds-xt.is-n{font-weight:700;paint-order:stroke;stroke:var(--panel);stroke-width:3px}.cds-xt.is-b{font-size:12.5px;fill:var(--text)}.m{font-family:'DM Sans',sans-serif}.cds-axis,.cds-grid{stroke:var(--border)}.cds-grid{stroke-opacity:.7}.cds-down{stroke:var(--text);stroke-opacity:.14}.cds-mark{stroke:var(--text);stroke-opacity:.5;stroke-dasharray:4 3}`), svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><style>${look}</style>${sheet}</svg>`, file = slug(app.d.name) + '-' + slug(name);
  if (kind === 'svg') { download(new Blob([svg], { type: 'image/svg+xml' }), file + '.svg'); return; }
  const q = 3, c = document.createElement('canvas'); c.width = W * q; c.height = H * q; c.getContext('2d').drawImage(await picture(svg, W, H), 0, 0, c.width, c.height); download(await new Promise(ok => c.toBlob(ok, 'image/png')), file + '.png');
}
