/* Solar Farm Site Optimiser: what breaks a rule, what passed, and what to keep in mind.
 * Each finding: { kind: 'bad' | 'look' | 'ok' | 'note', name, text, act: [label, run] }. */
import { S, on, emit, choose } from './state.js';
import { WHY, inside, overlap, area } from '../../../farm-kit/land.js';
import { clashes } from '../../../farm-kit/money.js';
import { outlineOf, isStation } from '../../sf-layout.js';
import { PART } from './parts/index.js';
import { $, esc, fmt, debounce } from '../../../farm-kit/builder-shell.js';
import { el } from './inputs.js';
import { usd } from './money.js';

export function checks() {
  const f = S.fig, j = S.job, d = S.doc, out = [], add = (kind, name, text, act) => out.push({ kind, name, text, act }), show = ids => ['Show on the plan', () => { emit('view', 'plan'); choose(ids); emit('zoomto', ids); }], n = v => fmt(v);
  if (!d.rings.length) return [];
  const P = d.parts.filter(p => !p.line && p.kind !== 'string'), at = p => outlineOf(p, j, 0), out1 = [], clash = [], clear = [], strip = []; for (const p of d.parts) if (p.line && p.kind === 'road' ? !p.line.every(q => d.rings.some(r => inside(r, ...q))) : !p.line && !d.rings.some(r => at(p).every(q => inside(r, ...q)))) out1.push(p);
  for (let i = 0; i < P.length; i++) for (let k = i + 1; k < P.length; k++) if (Math.abs(P[i].x - P[k].x) < 400 && overlap(at(P[i]), at(P[k]))) clash.push([P[i], P[k]]);
  if (S.land) for (const p of P) { const l = S.land, w = [Math.floor((p.x - l.x0) / l.cell), Math.floor((p.y - l.y0) / l.cell)], v = w[0] >= 0 && w[1] >= 0 && w[0] < l.W && w[1] < l.H ? l.why[w[1] * l.W + w[0]] : 0; if (v >= WHY.hand) clear.push(p); else if (v === WHY.edge) strip.push(p); }
  const name = p => p.name || (f && isStation(p.kind) && (f.stations.find(s => s.id === p.id) || {}).name) || PART[p.kind].name, some = l => l.slice(0, 3).map(name).join(', ') + (l.length > 3 ? ` and ${l.length - 3} more` : '');
  if (out1.length) add('bad', 'Outside the boundary', `${some(out1)}.`, show(out1.map(p => p.id))); if (clash.length) add('bad', 'Parts overlap', `${clash.slice(0, 2).map(c => `${name(c[0])} and ${name(c[1])}`).join('; ')}${clash.length > 2 ? ` and ${clash.length - 2} more` : ''}.`, show(clash.flat().map(p => p.id))); if (clear.length) add('bad', 'On kept-clear ground', `${some(clear)}.`, show(clear.map(p => p.id)));
  if (strip.length) add('look', 'Close to the boundary', `${some(strip)}, inside the ${fmt(j.land.clear)} m kept clear along the edge.`, show(strip.map(p => p.id)));
  if (!d.grid) add('look', 'No grid connection', 'Cable to the grid is left out until it is placed.', ['Place it', () => emit('draw', 'grid')]);
  if (f && f.pdc > 0) {
    if (f.dropped && f.dropped.length) add('look', 'Tables left out', `${n(f.dropped.length)} would need posts outside ${fmt(j.P.lo, 2)} to ${fmt(j.P.hi, 2)} m, or more soil than they can earn.`); else if (typeof f.dropped === 'number' && f.dropped > 0) add('look', 'Tables left out', `${n(f.dropped)} would need posts outside ${fmt(j.P.lo, 2)} to ${fmt(j.P.hi, 2)} m, or more soil than they can earn.`);
    const want = S.pick.pdc; if (want > 0 && f.pdc < want * 0.985) add('look', 'The land is full', `${fmt(f.pdc, 1)} MW of panels fit, not ${fmt(want, 1)}. Closer rows or more land would take the rest.`);
    const over = f.stations.filter(s => s.over); if (over.length) add('bad', 'Stations overloaded', `${over.slice(0, 3).map(s => s.name).join(', ')} ${over.length > 1 ? 'serve' : 'serves'} more panels than the inverter is set for.`, show(over.map(s => (s.hand ? '' : 's:') + s.id))); 
    for (const c of f.circuits) { if (c.over) add('bad', `Circuit ${c.id} is over its limit`, `It carries ${fmt(c.mw, 1)} MW, and the cable’s limit is ${fmt(j.K.circuitMW)} MW.`, show(['c:' + c.id])); }
    const full = f.circuits.filter(c => !c.over && c.mw > j.K.circuitMW - j.K.stationMW + 1e-6), top = full[0]; if (top) add('look', full.length === 1 ? `Circuit ${top.id} is full` : `Circuits ${full.map(c => c.id).join(', ')} are full`, `${full.length === 1 ? 'It carries' : 'They carry'} ${fmt(top.mw)} MW, and the cable’s limit is ${fmt(j.K.circuitMW)} MW. Another station needs a new circuit or a larger cable.`, show(full.map(c => 'c:' + c.id)));
    if (d.grid && !f.circuits.length && f.stations.length) add('bad', 'Stations are not connected', 'No way for the cable was found across the land.');
    if (f.plain) { const g = f.plain.npc - f.npc; if (j.E.rule === 'even' && g < 0) add('look', 'Even blocks cost more here', `They raise the net present cost by ${usd(-g)}.`, ['See with and without', () => emit('view', 'earth')]); else if (f.noise && Math.abs(g) < f.noise) add('look', 'Digging gains less than the map’s error', `It saves ${usd(g)} here. The open height map’s own bumps could make a gain of ${usd(f.noise)}.`, ['See with and without', () => emit('view', 'earth')]); }
    const c = clashes(d.lines, j.M); for (const x of c) add('look', 'Two lines claim the same thing', x.text, ['Open Money', () => emit('tab', 'money')]);
    const s = f.soil, T = f.T; if (s && (s.bring > 0.02 * Math.max(500, s.fill) || s.away > 0.02 * Math.max(500, s.cut))) add('look', 'Soil does not balance', s.bring > 0 ? `${n(s.bring)} m³ has to be brought in.` : `${n(s.away)} m³ has to be taken away.`, ['Open Earthworks', () => emit('view', 'earth')]);
    if (!out1.length && !clash.length && !clear.length) add('ok', 'Tables', `${n(f.tables)} inside the land, none overlap, none on kept-clear ground.`);
    if (f.posts && S.h) { add('ok', 'Posts', `${fmt(f.posts.lo, 2)} to ${fmt(f.posts.hi, 2)} m, inside the range.`); let a = 0; for (let i = 0; i < T.n; i++) a = Math.max(a, Math.abs(T.a[i])); add('ok', 'Climb along a table', `${fmt(100 * a, 1)}% at most, limit ${fmt(100 * j.P.climb)}%.`); if (f.posts.step != null) add('ok', 'Step to the next row', f.posts.step < 0.005 ? 'Level.' : `At most 1 in ${fmt(1 / f.posts.step)}.`); }
    if (f.stations.length && !over.length) add('ok', 'Station loading', `${n(f.stations.length)} stations at ${fmt(f.pdc / f.stations.length, 1)} MW of panels, none over.`); if (s && !(s.bring > 0.02 * Math.max(500, s.fill) || s.away > 0.02 * Math.max(500, s.cut)) && s.fill > 1) add('ok', 'Soil balance', `${n(s.cut * j.S.pack)} m³ made, ${n(s.fill)} m³ needed.`);
    if (!(+el('gridMW').value > 0) || f.pac <= +el('gridMW').value + 1e-6) add('ok', 'Grid limit', `Output never over ${fmt(+el('gridMW').value, 0)} MW.`); else add('look', 'Over the grid limit', `The farm can send ${fmt(f.pac)} MW, and the connection takes ${fmt(+el('gridMW').value)} MW.`);
  }
  if (S.data.wx === 'fail') add('look', 'No sunlight', `NASA POWER did not answer. ${S.why.wx || ''} The land and the drawing still work.`, ['Try again', () => emit('refetch')]); if (S.data.h === 'fail') add('look', 'No heights', `${S.why.h || 'The height map did not answer.'} The farm is worked as flat ground until it does.`, ['Try again', () => emit('refetch')]); if (S.data.osm === 'fail') add('look', 'OpenStreetMap did not answer', `${S.why.osm} Draw power lines, trees and water as keep-clear areas.`, ['Try again', () => emit('refetch')]);
  if (S.h && !d.survey) add('note', 'Heights are not a survey', `${fmt(S.h.source.res)} m open map, ${S.h.source.name}. Load your own survey under Draw.`); if (S.h && !d.survey && S.h.source.dig === false && el('dig').checked) add('look', 'Cut and fill is off here', 'The open heights here are coarser than 30 m, too rough to plan digging on.');
  if (S.land && d.survey == null && d.found.length === 0 && S.data.osm === 'ok') add('note', 'Nothing to avoid on the map', 'Unmarked trees, creeks and rock can halve the MW that fit.'); if (!j.C.connection) add('note', 'The grid connection has no price', 'It is left out of the build cost. Set it under Money, Build prices.'); if (j.D.battery.mode === 'none' && !d.parts.some(p => p.kind === 'battery' || p.kind === 'yard')) add('note', 'No battery', j.D.price.day === j.D.price.eve && !d.price.hours ? 'One flat price gives a battery little to earn.' : 'The evening price differs, so one may pay. Try Best size.');
  if (d.rings.length && Math.abs(d.rings.reduce((a, r) => a + Math.abs(area(r)), 0)) / 1e4 > 2000) add('bad', 'Too much land', 'The tool takes up to 2,000 ha.'); return out;
}
const HEAD = [['bad', 'Breaks a rule', '--fk-err', '✕'], ['look', 'To look at', '--fk-warn', '!'], ['ok', 'Passed', '--fk-good', ''], ['note', 'Notes', '--fk-panel-c', 'i']];
let list = [];
export function drawChecks() {
  list = checks(); const n = list.filter(c => c.kind === 'bad').length, m = list.filter(c => c.kind === 'look').length, b = $('#fkCount'); b.hidden = !(n + m); b.textContent = n + m; b.classList.toggle('is-err', n > 0); b.title = n ? `${n} to fix` : `${m} to look at`;
  $('#checkList').innerHTML = list.length ? HEAD.map(([k, t, c]) => { const l = list.filter(q => q.kind === k); return l.length ? `<div class="fk-results-h">${t} <span>${l.length}</span></div>${l.map(q => `<div class="fk-check" style="--c:var(${c})"><b>${esc(q.name)}</b>${esc(q.text)}${q.act ? `<br><button type="button" data-i="${list.indexOf(q)}">${esc(q.act[0])}</button>` : ''}</div>`).join('')}` : ''; }).join('') : '<p class="fk-pal-empty">Nothing to check until there is a boundary.</p>';
}
export function wireChecks() { on('fig change data restored land', debounce(drawChecks, 60)); $('#checkList').addEventListener('click', e => { const b = e.target.closest('[data-i]'); if (b) list[+b.dataset.i].act[1](); }); }
