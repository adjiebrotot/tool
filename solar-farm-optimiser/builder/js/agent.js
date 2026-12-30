/* Solar Farm Site Optimiser: what an AI link may set beyond the fields. json= carries the land in
 * longitude and latitude; it becomes the design's own places (metres on the land's plane). */
import { blank, r2 } from './state.js';
import { plane, area, crossing, NOGO } from '../../../farm-kit/land.js';
import { TYPES, SCHEMES } from '../../../farm-kit/money.js';
import { PART } from './parts/index.js';

const pair = p => Array.isArray(p) && p.length > 1 && isFinite(+p[0]) && isFinite(+p[1]) && Math.abs(+p[0]) <= 180 && Math.abs(+p[1]) <= 84;
const ring = r => { if (!Array.isArray(r)) return null; const o = r.filter(pair).map(p => [+p[0], +p[1]]); if (o.length > 3 && o[0][0] === o[o.length - 1][0] && o[0][1] === o[o.length - 1][1]) o.pop(); return o.length > 2 ? o : null; };
/* { boundary: [[lon, lat], …] or a list of them, keep: [{ name, area }], grid: [lon, lat],
 *   lines: [{ type, name, amount, … } or { scheme }], parts: [{ kind, at: [lon, lat], turn, lock, … }],
 *   earthworks: [{ kind, area or line, … }], price: { hours, months, stop }, buildOver: ['trees', …] } */
export function readLand(o, extra, api) {
  if (!o || typeof o !== 'object' || Array.isArray(o)) { api.error('json: give an object with "boundary"'); return false; }
  const b = o.boundary, list = b == null ? [] : ring(b) ? [ring(b)] : Array.isArray(b) ? b.map(ring).filter(Boolean) : [], said = []; const d = Object.assign(extra, b == null ? { ...blank(), ...extra } : blank());
  if (b != null && !list.length) { api.error('json: "boundary" needs three corners or more as [longitude, latitude]'); return false; }
  const at0 = list[0] ? list[0][0] : pair(o.grid) ? o.grid : null; if (list.length || (!d.site && at0)) d.site = { lon: +(+at0[0]).toFixed(3), lat: +(+at0[1]).toFixed(3), zone: '' }; if (!d.site) { if (o.lines || o.price || o.buildOver) { /* money alone needs no place */ } else { api.error('json: no "boundary"'); return false; } }
  const P = d.site ? plane(d.site.lon, d.site.lat) : null, to = p => { const q = P.to(+p[0], +p[1]); return [r2(q[0]), r2(q[1])]; };
  for (const r of list) { const q = r.map(to); if (crossing(q)) api.error('json: a boundary crosses itself and was left out'); else d.rings.push(q); } if (list.length) said.push(`${d.rings.length === 1 ? 'a boundary' : `${d.rings.length} boundaries`} of ${(d.rings.reduce((s, r) => s + Math.abs(area(r)), 0) / 1e4).toFixed(1)} ha`);
  let n = +d.next || 1; for (const k of Array.isArray(o.keep) ? o.keep : []) { const r = ring(k && (k.area || k)); if (!r || !P) { api.error('json: a keep-clear area needs three corners or more'); continue; } d.keep.push({ id: 'k' + n++, r: r.map(to), on: k.on !== false, ...(k.name ? { name: String(k.name).slice(0, 60) } : {}) }); } if (d.keep.length && o.keep) said.push(`${d.keep.length} keep-clear ${d.keep.length === 1 ? 'area' : 'areas'}`);
  if (o.grid != null) { if (pair(o.grid) && P) { const q = to(o.grid); d.grid = { x: q[0], y: q[1] }; said.push('the grid connection'); } else api.error('json: "grid" is [longitude, latitude]'); }
  for (const l of Array.isArray(o.lines) ? o.lines : []) { const s = l && l.scheme && SCHEMES.find(q => q.id === l.scheme), v = s ? { ...structuredClone(s.line), scheme: s.id, name: s.name, ...(s.cur === 'AUD' ? { amount: +(s.line.amount * 0.65).toFixed(2) } : {}), ...l } : l; if (!v || !TYPES[v.type] || !isFinite(+v.amount)) { api.error('json: a revenue line needs a "type" of ' + Object.keys(TYPES).join(', ') + ' and an "amount", or a "scheme"'); continue; } d.lines.push({ from: 1, end: { kind: 'life' }, ...v, amount: +v.amount, name: String(v.name || '').slice(0, 60), id: 'l' + n++ }); } if (o.lines) said.push(`${d.lines.length} revenue ${d.lines.length === 1 ? 'line' : 'lines'}`);
  for (const p of Array.isArray(o.parts) ? o.parts : []) { const { kind, at, line, ...rest } = p || {}; if (!PART[kind] || kind === 'grid' || !P || !(pair(at) || (Array.isArray(line) && line.filter(pair).length > 1))) { api.error('json: a part needs a "kind" and a place'); continue; } const q = { ...rest, id: 'p' + n++, kind }; if (pair(at)) [q.x, q.y] = to(at); else q.line = line.filter(pair).map(to); d.parts.push(q); } if (o.parts) said.push(`${d.parts.length} ${d.parts.length === 1 ? 'part' : 'parts'}`);
  for (const w of Array.isArray(o.earthworks) ? o.earthworks : []) { const { kind, area: a, line, ...rest } = w || {}, r = ring(a); if (!['level', 'slope', 'shift', 'road', 'drain', 'decide', 'lock'].includes(kind) || !P || !(r || (Array.isArray(line) && line.filter(pair).length > 1))) { api.error('json: an earthworks area needs a "kind" and an "area" or a "line"'); continue; } d.works.push({ ...rest, id: 'w' + n++, kind, ...(r ? { r: r.map(to) } : { line: line.filter(pair).map(to) }) }); } if (o.earthworks) said.push(`${d.works.length} earthworks`);
  if (Array.isArray(o.buildOver)) { const ok = o.buildOver.filter(k => NOGO.some(q => q.key === k)); if (ok.length < o.buildOver.length) api.error('json: "buildOver" takes ' + NOGO.map(q => q.key).join(', ')); d.offKinds = [...new Set(ok)]; if (ok.length) said.push(`${NOGO.filter(q => ok.includes(q.key)).map(q => q.name.toLowerCase()).join(', ')} built over`); }
  if (o.price && typeof o.price === 'object') { const x = {}, num = (a, k) => Array.isArray(a) && a.length === k && a.every(v => isFinite(+v)) ? a.map(Number) : null; if (num(o.price.hours, 24)) x.hours = num(o.price.hours, 24); if (num(o.price.months, 12)) x.months = num(o.price.months, 12); const s = o.price.stop; if (s && isFinite(+s.from) && isFinite(+s.to)) x.stop = { from: +s.from, to: +s.to, months: Array.isArray(s.months) ? s.months.map(Number) : null }; d.price = x; said.push('a price shape'); }
  if (o.name) d.name = String(o.name).slice(0, 80); d.next = n; Object.assign(extra, d); return { value: said.join(', ') || 'nothing' };
}
export function agent({ quick }) {
  if (!globalThis.SharedAgent) return;
  SharedAgent.register({ tool: 'solar-farm-optimiser', preset: k => quick(String(k).toLowerCase()), json: readLand, describe: k => k === 'json' ? { label: 'Your land', el: document.getElementById('landFig').closest('.field-group') } : null, banner: '#fkAgent' });
}
