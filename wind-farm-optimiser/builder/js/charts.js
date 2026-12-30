/* The small charts in the panels, windows and report: drawn as SVG strings from the site's tokens */
import { esc, num, short } from '../../../farm-kit/builder-shell.js';
const nice = (lo, hi, n = 4) => { const r = (hi - lo) / n, p = 10 ** Math.floor(Math.log10(r || 1)), s = [1, 2, 2.5, 5, 10].map(k => k * p).find(k => k >= r) || p, out = []; for (let v = Math.ceil(lo / s - 1e-9) * s; v <= hi + 1e-9; v += s) out.push(+v.toFixed(6)); return out; };

/* Net present cost against hub height. curve: [{ H, npc }] in US$; o.at the height chosen, o.tip the hub height the tip limit allows.
   Lower is cheaper, and drawn lower */
export function npcCurve(curve, o = {}) {
  const W = o.w || 320, Hh = o.h || 132, L = 38, R = 10, T = 8, B = 20, C = curve.slice().sort((a, b) => a.H - b.H).map(q => ({ H: q.H, v: q.npc / 1e6 })), best = Math.min(...C.map(q => q.v)), worst = Math.max(...C.map(q => q.v)), pad = Math.max(1, (worst - best) * 0.12), lo = best - pad, hi = worst + pad * 0.4, x0 = C[0].H, x1 = Math.max(C[C.length - 1].H, o.tip && o.tip < x0 + 400 ? Math.min(o.tip, C[C.length - 1].H + 15) : 0);
  const X = v => L + (W - L - R) * (v - x0) / Math.max(1, x1 - x0), Y = v => T + (Hh - T - B) * (hi - v) / (hi - lo), near = C.filter(q => q.v <= best + (o.tie || 2e6) / 1e6), a = near[0].H, b = near[near.length - 1].H;
  let s = ''; if (b > a) s += `<rect x="${X(a).toFixed(1)}" y="${T}" width="${(X(b) - X(a)).toFixed(1)}" height="${Hh - T - B}" rx="3" fill="var(--accent2)" opacity=".16"/>`;
  nice(lo, hi, 3).forEach(v => { if (v < lo || v > hi) return; s += `<path d="M${L} ${Y(v).toFixed(1)}H${W - R}" stroke="var(--chart-grid)" stroke-width="1"/><text x="${L - 6}" y="${(Y(v) + 3.5).toFixed(1)}" text-anchor="end">${num(v, Math.abs(hi - lo) < 4 ? 1 : 0)}</text>`; });
  const xs = nice(x0, x1, 4); xs.forEach(v => { s += `<text x="${X(v).toFixed(1)}" y="${Hh - 5}" text-anchor="middle">${short(v, 1)}</text>`; });
  s += `<path d="M${C.map(q => X(q.H).toFixed(1) + ' ' + Y(q.v).toFixed(1)).join('L')}" fill="none" stroke="var(--accent)" stroke-width="2" stroke-linejoin="round"/>`;
  if (o.tip && o.tip >= x0 && o.tip <= x1 + 0.1) s += `<path d="M${X(o.tip).toFixed(1)} ${T}V${Hh - B}" stroke="var(--negative-em)" stroke-width="1.5" stroke-dasharray="5 4"/>`;
  C.forEach(q => { s += `<circle cx="${X(q.H).toFixed(1)}" cy="${Y(q.v).toFixed(1)}" r="9" fill="transparent"><title>${short(q.H, 1)} m: ${num(q.v, 1)}</title></circle>`; });
  const at = C.reduce((m, q) => (Math.abs(q.H - (o.at || 0)) < Math.abs(m.H - (o.at || 0)) ? q : m), C[0]); if (o.at && Math.abs(at.H - o.at) < 6) s += `<circle cx="${X(at.H).toFixed(1)}" cy="${Y(at.v).toFixed(1)}" r="5" fill="var(--accent2)" stroke="var(--panel)" stroke-width="2"><title>${short(at.H, 1)} m: ${num(at.v, 1)}</title></circle>`;
  return `<svg class="fk-fig" viewBox="0 0 ${W} ${Hh}" role="img" aria-label="${esc('Net present cost by hub height, lowest at ' + short(C.reduce((m, q) => (q.v < m.v ? q : m), C[0]).H, 1) + ' m')}">${s}</svg>`;
}
/* The wind rose. rose: [share, …] from north, clockwise, or shares by speed band */
export function windRose(f, o = {}) {
  const S = o.size || 132, c = S / 2, r = c - 16, top = Math.max(...f), n = f.length, w = 2 * Math.PI / n * 0.82; let s = `<circle cx="${c}" cy="${c}" r="${r}" fill="none" stroke="var(--chart-grid)"/><circle cx="${c}" cy="${c}" r="${r / 2}" fill="none" stroke="var(--chart-grid)"/>`;
  f.forEach((v, i) => { const a = i * 2 * Math.PI / n - Math.PI / 2, q = r * v / top, p = t => (c + q * Math.cos(t)).toFixed(1) + ' ' + (c + q * Math.sin(t)).toFixed(1); if (q > 0.5) s += `<path d="M${c} ${c}L${p(a - w / 2)}A${q.toFixed(1)} ${q.toFixed(1)} 0 0 1 ${p(a + w / 2)}Z" fill="var(--accent)" opacity=".72"><title>${Math.round(i * 360 / n)}°: ${num(v * 100, 1)}% of the year</title></path>`; });
  [['N', 0, -1], ['E', 1, 0], ['S', 0, 1], ['W', -1, 0]].forEach(q => { s += `<text x="${c + q[1] * (r + 8)}" y="${c + q[2] * (r + 8) + 3.6}" text-anchor="middle">${q[0]}</text>`; });
  return `<svg class="fk-fig wf-rose" viewBox="0 0 ${S} ${S}" width="${S}" height="${S}" role="img" aria-label="Where the wind comes from">${s}</svg>`;
}
/* The best found so far, as the search goes on. trail: [[ms, npc], …] */
export function searchTrail(trail, o = {}) {
  const W = o.w || 520, H = o.h || 150, L = 44, R = 12, T = 10, B = 22; if (trail.length < 2) return `<svg class="fk-fig" viewBox="0 0 ${W} ${H}" aria-hidden="true"></svg>`;
  const v = trail.map(q => q[1] / 1e6), t1 = Math.max(1, trail[trail.length - 1][0] / 1000), all = v.slice().sort((a, b) => a - b), lo = all[0], cap = all[Math.floor(all.length * 0.85)], hi = Math.max(cap, lo + 2), p = (hi - lo) * 0.1, X = t => L + (W - L - R) * t / t1, Y = q => T + (H - T - B) * (hi + p - Math.min(q, hi + p)) / (hi - lo + 2 * p); let s = '';
  nice(lo - p, hi + p, 3).forEach(q => { s += `<path d="M${L} ${Y(q).toFixed(1)}H${W - R}" stroke="var(--chart-grid)"/><text x="${L - 6}" y="${(Y(q) + 3.5).toFixed(1)}" text-anchor="end">${num(q, hi - lo < 4 ? 1 : 0)}</text>`; }); nice(0, t1, 5).forEach(t => { s += `<text x="${X(t).toFixed(1)}" y="${H - 6}" text-anchor="middle">${short(t, 1)} s</text>`; });
  let path = ''; trail.forEach((q, i) => { path += (i ? 'H' + X(q[0] / 1000).toFixed(1) + 'V' : 'M' + X(q[0] / 1000).toFixed(1) + ' ') + Y(v[i]).toFixed(1); }); s += `<path d="${path}" fill="none" stroke="var(--accent)" stroke-width="2" stroke-linejoin="round"/><circle cx="${X(t1).toFixed(1)}" cy="${Y(v[v.length - 1]).toFixed(1)}" r="4.5" fill="var(--accent2)" stroke="var(--panel)" stroke-width="2"/>`;
  return `<svg class="fk-fig" viewBox="0 0 ${W} ${H}" role="img" aria-label="Best net present cost found so far">${s}</svg>`;
}
/* Net present cost against the number of turbines (Most MW) */
export function sizeCurve(pts, o = {}) {
  const W = o.w || 520, H = o.h || 150, L = 44, R = 12, T = 10, B = 22, all = pts.slice().sort((a, b) => a.n - b.n), low = Math.min(...all.map(q => q.npc), 0), far = all.findIndex(q => q.npc > Math.max(1e6, -1.6 * low)), C = far > 2 ? all.slice(0, all[far - 1].npc > 0 ? far : far + 1) : all, v = C.map(q => q.npc / 1e6), lo = Math.min(...v, 0), hi = Math.max(...v, 0), p = (hi - lo) * 0.1 || 1, X = n => L + (W - L - R) * (n - C[0].n) / Math.max(1, C[C.length - 1].n - C[0].n), Y = q => T + (H - T - B) * (hi + p - q) / (hi - lo + 2 * p); let s = '';
  nice(lo - p, hi + p, 5).forEach(q => { s += `<path d="M${L} ${Y(q).toFixed(1)}H${W - R}" stroke="var(--chart-grid)"/><text x="${L - 6}" y="${(Y(q) + 3.5).toFixed(1)}" text-anchor="end">${num(q)}</text>`; }); nice(C[0].n, C[C.length - 1].n, 5).filter(q => q % 1 === 0).forEach(q => { s += `<text x="${X(q).toFixed(1)}" y="${H - 6}" text-anchor="middle">${q}</text>`; });
  s += `<path d="M${C.map((q, i) => X(q.n).toFixed(1) + ' ' + Y(v[i]).toFixed(1)).join('L')}" fill="none" stroke="var(--accent)" stroke-width="2"/>`; C.forEach((q, i) => { s += `<circle cx="${X(q.n).toFixed(1)}" cy="${Y(v[i]).toFixed(1)}" r="${q.n === o.n ? 5 : 4}" fill="var(--${q.n === o.n ? 'accent2' : 'accent'})" stroke="var(--panel)" stroke-width="2"><title>${q.n} turbines: ${num(v[i], 1)}</title></circle>`; });
  return `<svg class="fk-fig" viewBox="0 0 ${W} ${H}" role="img" aria-label="Net present cost by number of turbines">${s}</svg>`;
}
