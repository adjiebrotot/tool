/* Solar Farm Site Optimiser: what floats over the drawing. The key figures, the legend, the
 * status line, and the words shown when a view has nothing to draw. */
import { S, on, emit } from './state.js';
import { $, esc, fmt, make } from './dom.js';
import { map, legend } from './stage.js';
import { section, scale, RISE } from './section.js';
import { usd, tone } from './money.js';
import { heightAt } from '../../sf-heights.js';
import { changeAt } from '../../sf-earth.js';

const kpi = $('#fkKpi'), leg = $('#fkLegend'), line = $('#fkStatus'), msg = $('#fkMsg');
export function figures() {
  const f = S.fig, v = S.view; kpi.style.opacity = S.busy || S.searching ? 0.55 : ''; if (!f || !(f.tables || f.stations.length) || v === 'map' || v === 'sec') { kpi.hidden = true; return; } kpi.hidden = false; const s = f.soil;
  const a = v === 'earth' && s ? [[`Cut`, fmt(s.cut) + ' m³'], ['Fill', fmt(s.fill) + ' m³']] : [['Yearly energy', fmt(f.mwh / 1000) + ' GWh'], ['Net present cost', usd(f.npc), tone(f.npc)]];
  const h = `<div class="fk-tile-figs">${a.map(([n, t, c]) => `<div>${n}<b class="${c || ''}">${t}</b></div>`).join('')}</div><p>${v === 'earth' && s ? `Net present cost ${usd(f.npc)}${f.plain ? `<br>${usd(f.plain.npc)} without digging` : ''}` : `${fmt(f.tables)} tables, ${fmt(f.stations.length)} ${S.pick.inv === 'string' ? 'transformer stations' : 'stations'}<br>${fmt(f.cable.length / 1000, 1)} km of cable${S.job.E.dig && s ? `, ${fmt(s.cut)} m³ dug` : ''}`}</p>`; if (kpi.innerHTML !== h) kpi.innerHTML = h;
}
const SIGN = { line: '<path d="M1 7H21" stroke-width="2.6"/>', dash: '<path d="M1 7H21" stroke-width="2" stroke-dasharray="5 3"/>', box: '<rect x="2" y="1.5" width="18" height="11" rx="2.5" fill="currentColor"/>', hatch: '<rect x="2" y="1.5" width="18" height="11" rx="2.5"/><path d="M4 11.5 11 2.5M11 11.5 18 2.5"/>' }, sign = r => `<svg viewBox="0 0 22 14" style="color:${r.c}" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true">${SIGN[r.kind] || '<rect x="2" y="1.5" width="18" height="11" rx="2.5"/>'}</svg>`;
export function keyOf() {
  const l = S.view === '3d' ? S.fig ? [[{ c: '#b0a76c', name: 'Your land', kind: 'box' }, { c: '#b3ae9c', name: 'Land around it', kind: 'box' }], [{ c: 'var(--sf-cut)', name: 'Cut', kind: 'box' }, { c: 'var(--sf-fill)', name: 'Fill', kind: 'box' }], [{ c: '#2f62bd', name: { track: 'Tracker tables', ew: 'East-west tables' }[S.fig.pick.mount] || 'Fixed tables', kind: 'box' }, { c: '#e8611c', name: 'Cable, buried in practice', kind: 'line' }, { c: '#8a93a5', name: S.fig.pick.inv === 'string' ? 'Transformer station' : 'Inverter station' }]][S.step3 ?? 2] : [] : S.view === 'sec' ? section() ? [{ c: 'var(--fk-soft)', name: 'Ground before', kind: 'dash' }, { c: '#8a713f', name: 'Ground after', kind: 'line' }, { c: 'var(--sf-cut)', name: 'Cut', kind: 'box' }, { c: 'var(--sf-fill)', name: 'Fill', kind: 'box' }] : [] : legend(); leg.hidden = !l.length;
  leg.innerHTML = `<div class="fk-legend">${l.map(r => `${sign(r)}<span>${esc(r.name)}${r.n != null ? ` <small>${esc(r.n)}</small>` : ''}</span>`).join('')}</div>`;
}
/* ── The status line ── Scale, then where the pointer is. */
let at = null; const deg = (v, a, b) => `${fmt(Math.abs(v), 5)}° ${v < 0 ? b : a}`, near = s => { const e = 10 ** Math.max(0, Math.floor(Math.log10(s)) - 1); return Math.round(s / e) * e; };
export function status(p) {
  if (p !== undefined) at = p; const v = S.view; if (v === '3d') { const k = +$('#lift3d').value; line.textContent = S.h ? k > 1 ? `3D, heights drawn ${k} times` : '3D, heights as they are' : '3D, no heights loaded'; return; } if (v === 'sec') { const q = section(); line.textContent = q ? `1:${fmt(near(scale()))} along, 1:${fmt(near(scale() / RISE))} up` : ''; return; }
  if (!map || !S.P) { line.textContent = ''; return; } const o = [`1:${fmt(near(map.scale()))}`]; if (at) { if (v === 'map') { const q = S.P.back(...at); o.push(`${deg(q[1], 'N', 'S')}, ${deg(q[0], 'E', 'W')}`); } else o.push(`${fmt(at[0] + S.P.e0).replace(/,/g, ' ')} E, ${fmt(at[1] + S.P.n0).replace(/,/g, ' ')} N`); if (v !== 'map' && S.h) { const z = heightAt(S.h, ...at), d = v === 'earth' && S.fig && S.fig.soil && S.fig.soil.D ? changeAt(S.fig.soil, ...at) : null; if (isFinite(z) && z) o.push(d == null ? `level ${fmt(z, 1)} m` : `level ${fmt(z + d, 2)} m, depth ${fmt(Math.abs(d) < 0.005 ? 0 : d, 2)}`); } }
  line.textContent = o.join(' · ');
}
/* ── Nothing to show yet ── */
export function message() {
  const d = S.doc, v = S.view; let t = ''; if (!d.rings.length) t = v === 'map' ? '' : 'Draw the land on the map first.'; else if (S.data.wx === 'wait' && !S.fig) t = 'Reading a year of sunlight from NASA POWER…'; else if (S.data.h === 'wait' && (v === 'sec' || v === 'earth' || v === '3d')) t = 'Reading heights…'; else if ((v === 'sec' || v === 'earth') && !S.h && S.data.h === 'fail') t = 'No heights came for this land. Load a survey under Draw, or try again.'; else if (v === 'sec' && !(S.fig && S.fig.tables)) t = 'A section needs a layout. Optimise first.'; else if (v === 'plan' && S.fig && !S.fig.tables && !S.fig.stations.length && !S.busy && !d.parts.length) t = 'No layout yet. Optimise finds one, or place parts yourself.';
  msg.hidden = !t; msg.innerHTML = t ? `<div><p>${esc(t)}</p></div>` : ''; const b = !d.rings.length ? ['Go to the map', () => emit('view', 'map')] : t.startsWith('No layout') ? ['Optimise', () => emit('run')] : t.startsWith('No heights') ? ['Try again', () => emit('refetch')] : null; if (b && t) { const e = make(`<button type="button" class="btn-secondary">${b[0]}</button>`); e.onclick = b[1]; msg.firstChild.append(e); }
}
export const refresh = () => { figures(); keyOf(); status(); message(); };
export function wireOverlay() { on('fig busy searching land data restored change section stale view step3', refresh); on('at', status); }
