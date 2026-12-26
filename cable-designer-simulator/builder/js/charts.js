/* A line chart in the panels: one scale, a line a series, and a crosshair that reads them all. */

import { h, esc } from './dom.js';

export const SERIES = { day: ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'], night: ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b', '#0aac23', '#9887ef', '#eb6263'] };
export const seriesColour = i => (document.body.classList.contains('light') ? SERIES.day : SERIES.night)[i % 8];
const niceStep = (span, n) => { const r = span / Math.max(1, n), p = 10 ** Math.floor(Math.log10(r)), m = r / p; return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10) * p; };
const S = v => +v.toFixed(1), tidy = v => String(+v.toPrecision(6)).replace('-', '−');

/* o: { series: [{ name, x[], y[], dash, i }], x: 'Hour', y: 'Conductor, °C', w, h, marks: [{ y|x, name }],
        fx(v), fy(v): the figures in the reading, zero: the scale starts at 0, save(host): keeps it as a picture } */
export function lineChart(o) {
  const W = o.w || 340, H = o.h || 190, L = 40, R = 10, T = 18, B = 32, all = o.series.filter(s => s.x.length); const host = h('div', { class: 'cds-chart' }); if (!all.length) return host;
  let x0 = Infinity, x1 = -Infinity, y0 = o.zero ? 0 : Infinity, y1 = -Infinity; for (const s of all) for (let i = 0; i < s.x.length; i++) { const x = s.x[i], y = s.y[i]; if (!Number.isFinite(y)) continue; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  for (const m of o.marks || []) if (m.y !== undefined) { y0 = Math.min(y0, m.y); y1 = Math.max(y1, m.y); } if (o.span && y1 - y0 < o.span) { const m = o.span - (y1 - y0); y0 -= m; } if (!(y1 > y0)) { y1 = y0 + 1; }
  const sy = niceStep(y1 - y0, Math.max(2, Math.floor((H - T - B) / 34))), sx = o.sx || niceStep(x1 - x0, Math.max(2, Math.floor((W - L - R) / 62))); y0 = Math.floor(y0 / sy + 1e-6) * sy; y1 = Math.ceil(y1 / sy - 1e-6) * sy;
  const X = v => L + (v - x0) / (x1 - x0 || 1) * (W - L - R), Y = v => H - B - (v - y0) / (y1 - y0) * (H - T - B), out = [];
  for (let v = y0; v <= y1 + sy * 1e-6; v += sy) out.push(`<path class="cds-grid" d="M${L} ${S(Y(v))}H${W - R}"/><text x="${L - 6}" y="${S(Y(v) + 3.5)}" text-anchor="end">${tidy(v)}</text>`);
  for (let v = Math.ceil(x0 / sx - 1e-6) * sx; v <= x1 + sx * 1e-6; v += sx) out.push(`<text x="${S(X(v))}" y="${H - B + 15}" text-anchor="middle">${tidy(v)}</text>`);
  out.push(`<path class="cds-axis" d="M${L} ${H - B}H${W - R}"/><text x="${L - 34}" y="10">${esc(o.y)}</text><text x="${W - R}" y="${H - 3}" text-anchor="end">${esc(o.x)}</text>`);
  for (const m of o.marks || []) { if (m.y !== undefined) out.push(`<path class="cds-mark" d="M${L} ${S(Y(m.y))}H${W - R}"/>${all.some(q => { for (let i = q.x.length - 1; i >= 0 && X(q.x[i]) > W - R - m.name.length * 6.6; i--) { const y = Y(q.y[i]) - Y(m.y); if (y < 4 && y > -18) return true; } return false; }) ? `<text x="${L + 6}" y="${S(Y(m.y) - 4)}">${esc(m.name)}</text>` : `<text x="${W - R}" y="${S(Y(m.y) - 4)}" text-anchor="end">${esc(m.name)}</text>`}`); else if (m.x >= x0 && m.x <= x1) out.push(`<path class="cds-mark" d="M${S(X(m.x))} ${T}V${H - B}"/>${m.name ? `<text x="${S(X(m.x) + 4)}" y="${T + 9}">${esc(m.name)}</text>` : ''}`); }
  all.forEach((s, k) => { let d = '', pen = false; for (let i = 0; i < s.x.length; i++) { if (!Number.isFinite(s.y[i])) { pen = false; continue; } d += (pen ? 'L' : 'M') + S(X(s.x[i])) + ' ' + S(Y(s.y[i])); pen = true; } out.push(`<path d="${d}" fill="none" stroke="${seriesColour(s.i ?? k)}" stroke-width="2" stroke-linejoin="round"${s.dash ? ' stroke-dasharray="5 4"' : ''}/>`); });
  const svg = h('div', { html: `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(o.y + ' by ' + o.x)}">${out.join('')}<g data-cross hidden></g></svg>` }).firstElementChild, tip = h('div', { class: 'cds-tip', hidden: true }), g = svg.querySelector('[data-cross]'); host.append(svg, tip);
  const fx = o.fx || (v => tidy(+v.toPrecision(4))), fy = o.fy || (v => tidy(+v.toPrecision(4)));
  const at = (s, x) => { let a = 0, b = s.x.length - 1; if (x <= s.x[0]) return s.y[0]; if (x >= s.x[b]) return s.y[b]; while (b - a > 1) { const m = a + b >> 1; if (s.x[m] <= x) a = m; else b = m; } const t = (x - s.x[a]) / (s.x[b] - s.x[a] || 1); return s.y[a] + (s.y[b] - s.y[a]) * t; };
  const show = e => { const r = svg.getBoundingClientRect(), x = Math.max(x0, Math.min(x1, x0 + ((e.clientX - r.left) / r.width * W - L) / (W - L - R) * (x1 - x0))); g.removeAttribute('hidden'); g.innerHTML = `<path class="cds-mark" d="M${S(X(x))} ${T}V${H - B}"/>` + all.map((s, k) => { const y = at(s, x); return Number.isFinite(y) ? `<circle cx="${S(X(x))}" cy="${S(Y(y))}" r="4" fill="${seriesColour(s.i ?? k)}" stroke="var(--panel)" stroke-width="2"/>` : ''; }).join(''); tip.hidden = false; tip.innerHTML = `<div>${esc(fx(x))}</div>` + all.slice(0, 9).map((s, k) => `<div><i style="display:inline-block;width:9px;height:9px;border-radius:50%;margin-right:6px;background:${seriesColour(s.i ?? k)}"></i>${esc(s.name)} <b>${esc(fy(at(s, x)))}</b></div>`).join(''); const px = X(x) / W * r.width; tip.style.left = (px > r.width / 2 ? Math.max(0, px - tip.offsetWidth - 10) : px + 10) + 'px'; tip.style.top = '20px'; if (o.onMove) o.onMove(x); };
  const hide = () => { g.setAttribute('hidden', ''); g.innerHTML = ''; tip.hidden = true; }; svg.addEventListener('pointermove', show); svg.addEventListener('pointerdown', show); svg.addEventListener('pointerleave', hide);
  if (o.save) host.append(h('button', { type: 'button', class: 'btn-bare cds-chart-save', title: 'Save the chart as PNG', 'aria-label': 'Save the chart as PNG', onclick: () => o.save(host) }, '⬇'));
  if (all.length > 1) host.append(h('div', { class: 'cds-key' }, all.map((s, k) => h('span', null, h('i', { style: 'background:' + seriesColour(s.i ?? k) }), s.name)))); return host;
}
