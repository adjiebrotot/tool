/* Solar Farm Site Optimiser: what the Design tab says about the thing chosen, and about the
 * ground and the section when nothing is. Fields write straight into the design. */
import { S, only, choose, emit, r2, pt } from './state.js';
import { item, patch, lock, copy, turn, remove } from './items.js';
import { PART, GROUPS } from './parts/index.js';
import { icon } from '../../components/icons.js';
import { $, $$, esc, fmt } from './dom.js';
import { TOOLS, finished, soilBill, outline } from '../../sf-earth.js';
import { NOGO, area, box } from '../../sf-land.js';
import { live, map } from './stage.js';
import { FOUND } from './tools.js';
import { put, el } from './inputs.js';
import { section, stand, shadeOf } from './section.js';
import { isStation } from '../../sf-layout.js';

const host = $('#inspect'), I = n => globalThis.SharedIcon ? globalThis.SharedIcon.svg(n) : '';
export const stats = l => `<div class="fk-kvs">${l.map(stat).join('')}</div>`;
export const stat = ([a, b, c]) => `<div class="fk-kv"><span>${esc(a)}</span><b${c ? ` class="${c}"` : ''}>${esc(b)}</b></div>`;
export const card = (t, body) => `<div class="field-group"><div class="group-title">${esc(t)}</div>${body}</div>`;
const tipOf = t => t ? ` <i class="tip-icon" data-tip="${esc(t)}">?</i>` : '';
const box1 = (k, label, unit, o = {}) => `<div class="field-row"><label class="field-label" for="in_${k}">${esc(label)}${tipOf(o.tip)}</label><div class="affix-wrap"><input type="number" class="affix-input${unit ? ' has-suffix' : ''}${unit && unit.length > 3 ? ' wide-suffix' : ''}" id="in_${k}" data-f="${k}" min="${o.min != null ? o.min : ''}" max="${o.max != null ? o.max : ''}" step="any"${o.blank ? ` placeholder="${esc(o.blank)}"` : ''}>${unit ? `<span class="suffix">${unit}</span>` : ''}</div></div>`;
const text = (k, label, hint = '') => `<div class="field-row"><label class="field-label" for="in_${k}">${esc(label)}</label><input type="text" class="txt-input" id="in_${k}" data-f="${k}" maxlength="60" autocomplete="off" placeholder="${esc(hint)}"></div>`;
const sel = (k, label, opts) => `<div class="field-row"><label class="field-label" for="in_${k}">${esc(label)}</label><select id="in_${k}" data-f="${k}">${opts.map(([v, n]) => `<option value="${esc(v)}">${esc(n)}</option>`).join('')}</select></div>`;
const flip = (k, label) => `<div class="toggle-row"><div class="toggle-label">${esc(label)}</div><label class="toggle-switch"><input type="checkbox" data-f="${k}" aria-label="${esc(label)}"><span class="toggle-track"><span class="toggle-knob"></span></span></label></div>`;
const cols = a => a.length > 1 ? `<div class="field-cols${a.length === 3 ? ' is-3' : ''}">${a.join('')}</div>` : a[0];
const act = (k, name, ic) => `<button type="button" class="btn-secondary" data-act="${k}">${ic || ''}${esc(name)}</button>`;
const TURN = '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19.5 12a7.5 7.5 0 1 1-2.6-5.7M17.5 2.8v4h-4"/></svg>', LOCK = '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/></svg>';
const field = f => f.farm ? box1('farm_' + f.farm, f.label, f.unit, { min: el(f.farm).min, max: el(f.farm).max, tip: f.tip }) : f.opts ? sel(f.k, f.label, typeof f.opts === 'function' ? f.opts(S) : f.opts) : box1(f.k, f.label, f.unit, f);
const every = def => def.groups.flatMap(g => g.rows.flat());

/* The whole of one thing: { key, head, acts, body, get(k), put(k, v), facts() } */
function describe(id) {
  const it = item(id); if (!it) return null;
  if (it.type === 'part') {
    const def = PART[it.kind], g = GROUPS.find(q => q.key === def.group), fields = every(def), place = !it.line, st = S.fig && isStation(it.kind) && S.fig.stations.find(q => q.id === (it.sid || it.id)), up = it.i != null && S.fig ? (S.fig.stations[S.fig.T.own[it.i]] || {}) : null;
    const trail = st && st.circuit ? ['Circuit ' + st.circuit, 'c:' + st.circuit] : up && up.name ? [up.name, up.hand ? up.id : 's:' + up.id] : null;
    return { key: ['part', it.kind, !!it.lock, !!trail && trail[0]].join(), it, icon: it.kind, c: g.c, trail, title: isStation(it.kind) ? `${it.name}, ${it.kind === 'transformer' ? 'transformer' : 'inverter'} station` : it.name, sub: st && st.circuit ? `${S.job.D.inverters[S.pick.inv].name} inverter, on circuit ${st.circuit}` : def.about,
      acts: [...(id === 'g' || def.single ? [] : [['copy', 'Duplicate', I('duplicate')]]), ...(place && it.kind !== 'string' ? [['turn', 'Turn', TURN]] : []), ...(id === 'g' ? [] : [['lock', it.lock ? 'Unlock' : 'Lock', LOCK]]), ['del', 'Delete', I('trash')]],
      body: [...def.groups.map(q => ({ title: q.title, html: q.rows.map(r => cols([].concat(r).map(field))).join('') })), ...(place ? [{ title: 'Place', html: cols([box1('E', 'Easting', 'm'), box1('N', 'Northing', 'm')]) + (it.kind === 'string' || fields.some(f => f.k === 'turn') ? '' : box1('turn', 'Turned from north', '°', { min: -360, max: 360 })) + (isStation(it.kind) ? flip('free', 'Let the tool move this station') : '') }] : [])],
      note: def.farm, facts: () => def.facts(item(only()) || it, S),
      get: k => { const p = item(only()) || it; if (k === 'E') return +(p.x + S.P.e0).toFixed(2); if (k === 'N') return +(p.y + S.P.n0).toFixed(2); if (k === 'turn') return p.turn || 0; if (k === 'free') return !p.lock; if (k.startsWith('farm_')) return el(k.slice(5)).value; const f = fields.find(q => q.k === k); return p[k] != null ? p[k] : f.get ? f.get(p, S) : typeof f.def === 'function' ? f.def(S) : f.def != null ? f.def : ''; },
      put: (k, v) => { const p = item(only()) || it; if (k === 'E') return isFinite(v) && patch(p.id, { x: r2(v - S.P.e0) }); if (k === 'N') return isFinite(v) && patch(p.id, { y: r2(v - S.P.n0) }); if (k === 'turn') return patch(p.id, { turn: isFinite(v) ? ((v % 360) + 360) % 360 : 0 }); if (k === 'free') return lock([p.id], !v); if (k.startsWith('farm_')) { const e = el(k.slice(5)); if (isFinite(v)) { put(k.slice(5), v); e.dispatchEvent(new Event('input', { bubbles: true })); } return; } const f = fields.find(q => q.k === k); if (f.opts) return patch(p.id, { [k]: v }); if (!isFinite(v)) return patch(p.id, { [k]: undefined }); v = Math.max(f.min != null ? f.min : -Infinity, Math.min(f.max != null ? f.max : Infinity, f.int ? Math.round(v) : v)); if (it.kind === 'fence' && k === 'off') emit('fence', v); patch(p.id, { [k]: v }); } };
  }
  if (it.type === 'work') {
    const w = it.work, F = { level: flip('auto', 'Set the level so cut equals fill') + box1('level', 'Finished level', 'm', { min: -500, max: 9000 }), slope: flip('levels', 'Give two levels') + (it.levels ? cols([box1('from', 'Low end', 'm'), box1('to', 'High end', 'm')]) : box1('fall', 'Slope', '%', { min: -30, max: 30 })) + box1('dir', 'Rises towards', '°', { min: 0, max: 360, tip: '0 is north, 90 is east.' }), shift: box1('by', 'Raise by', 'm', { min: -20, max: 20, tip: 'Below zero lowers it.' }), road: cols([box1('width', 'Width', 'm', { min: 2, max: 60 }), box1('steepest', 'Steepest', '%', { min: 0.5, max: 30 })]), drain: cols([box1('depth', 'Depth', 'm', { min: 0.1, max: 10 }), ...(it.line ? [box1('width', 'Width', 'm', { min: 0.5, max: 60 })] : [])]), decide: '', lock: '' }[w];
    const mine = w !== 'decide' && w !== 'lock';
    return { key: ['work', w, !!it.levels, !!it.lock, !!it.line].join(), it, icon: w === 'road' ? 'strip' : w, c: mine ? '--sf-earth' : '--fk-good', title: it.name, sub: TOOLS[w].job + '.', acts: [['copy', 'Duplicate', I('duplicate')], ['lock', it.lock ? 'Unlock' : 'Lock', LOCK], ['del', 'Delete', I('trash')]], body: F ? [{ title: w === 'level' ? 'Level' : w === 'slope' ? 'Slope' : w === 'shift' ? 'Height' : w === 'road' ? 'Road' : 'Drain', html: F }] : [], note: w === 'drain' ? 'Drawn and counted, not designed for flow.' : mine ? `Its sides run out at 1 in ${fmt(S.job.S.batter)}.` : '',
      facts: () => mine ? alone(item(only()) || it) : [['Area', fmt(Math.abs(area(it.ref.r)) / 1e4, 2) + ' ha']],
      get: k => { const o = (item(only()) || it).ref; if (k === 'auto') return !!o.auto; if (k === 'levels') return !!o.levels; if (k === 'level') return o.auto || o.level == null ? made(o) : o.level; return o[k] != null ? o[k] : { width: 6, steepest: 8, depth: 0.5, dir: 0, fall: 2, by: 0 }[k]; },
      put: (k, v) => { const p = item(only()) || it, o = p.ref; if (k === 'auto') return patch(p.id, v ? { auto: true, level: undefined } : { auto: false, level: +(+made(o)).toFixed(2) }); if (k === 'levels') { const m = o.made && isFinite(o.made[0]) ? o.made : [0, 0]; return patch(p.id, v ? { levels: true, from: +(+m[0]).toFixed(2), to: +(+m[1]).toFixed(2) } : { levels: undefined, from: undefined, to: undefined }); } if (!isFinite(v)) return; if (k === 'level') return patch(p.id, { level: v, auto: false }); patch(p.id, { [k]: v }); } };
  }
  if (it.type === 'ring') {
    const b = it.kind === 'boundary', per = r => r.reduce((s, p, i) => { const q = r[(i + 1) % r.length]; return s + Math.hypot(q[0] - p[0], q[1] - p[1]); }, 0), v = live.vertex && live.vertex.id === id ? live.vertex.i : -1;
    return { key: ['ring', it.kind, v, it.r.length].join(), it, icon: it.kind, c: b ? '--sf-land' : '--sf-no', title: it.name, sub: b ? 'Every table stays inside it.' : 'No table, station or cable here.', acts: [...(b ? [] : [['copy', 'Duplicate', I('duplicate')]]), ['del', 'Delete', I('trash')]],
      body: [...(b ? [] : [{ title: 'Area', html: text('name', 'Name', 'Keep-clear area') + flip('on', 'Keep it clear') }]), ...(v >= 0 ? [{ title: 'Corner ' + (v + 1), html: cols([box1('la', 'Latitude', '°', { min: -84, max: 84 }), box1('lo', 'Longitude', '°', { min: -180, max: 180 })]) + '<div class="fk-acts">' + act('corner', 'Delete this corner', I('trash')) + '</div>' }] : [])],
      facts: () => { const r = (item(only()) || it).r; return [['Area', fmt(Math.abs(area(r)) / 1e4, 2) + ' ha'], ['Round it', fmt(per(r)) + ' m'], ['Corners', fmt(r.length)]]; },
      get: k => { const o = item(only()) || it; if (k === 'name') return o.ref.name || ''; if (k === 'on') return o.ref.on !== false; const q = S.P.back(...o.r[v]); return +(k === 'la' ? q[1] : q[0]).toFixed(6); },
      put: (k, x) => { const o = item(only()) || it; if (k === 'name') return patch(o.id, { name: String(x).trim() || undefined }); if (k === 'on') return patch(o.id, { on: !!x }); if (!isFinite(x)) return; const q = S.P.back(...o.r[v]); if (k === 'la') q[1] = x; else q[0] = x; const r = o.r.slice(); r[v] = pt(S.P.to(...q)); patch(o.id, { r }); if (b) emit('ring'); } };
  }
  if (it.type === 'found') { const n = NOGO.find(q => q.key === it.kind), off = S.doc.off.includes(id.slice(2)); return { key: 'found' + it.kind + off, it, icon: it.kind === 'power' ? 'grid' : it.kind === 'road' || it.kind === 'rail' ? 'road' : 'keep', c: '--sf-site', title: it.name || FOUND[it.kind], sub: 'From OpenStreetMap.', acts: [], body: [{ title: FOUND[it.kind], html: flip('on', 'Keep it clear') }], facts: () => [['Clear distance', fmt(S.job.land.clears[it.kind]) + ' m']], get: () => !S.doc.off.includes(id.slice(2)), put: (k, v) => { S.doc.off = v ? S.doc.off.filter(q => q !== id.slice(2)) : [...S.doc.off, id.slice(2)]; emit('edited', 'found'); }, n }; }
  if (it.type === 'circuit') return { key: 'circuit', it, icon: 'cable', c: '--sf-grid', title: it.name, sub: it.stations.map(i => (S.fig.stations.find(q => q.id === i) || S.fig.stations[i] || {}).name).filter(Boolean).join(', '), acts: [], body: [], facts: () => { const o = item(only()) || it, by = new Map(); for (const s of o.segs) if (s.size) by.set(s.size.mm2, (by.get(s.size.mm2) || 0) + s.length); return [['Power', `${fmt(o.mw, 1)} of ${fmt(S.job.K.circuitMW)} MW`, o.over ? 'is-bad' : ''], ['Length', fmt(o.length / 1000, 2) + ' km'], ...[...by].sort((a, b) => a[0] - b[0]).map(([m, L]) => [`${m} mm²`, fmt(L / 1000, 2) + ' km']), ['Cost', 'US$' + fmt(o.segs.reduce((a, s) => a + (s.size ? s.length * s.size.price : 0), 0) / 1e6, 2) + 'M']]; }, get: () => '', put: () => {} };
  return null;
}
const made = o => { const m = o.made != null && isFinite(o.made) ? o.made : (alone({ ref: o, id: '' }), o.made); return isFinite(m) ? +(+m).toFixed(2) : ''; };
/* One piece of earthworks by itself: what it cuts, fills and costs, before the rest of the site. */
export function alone(it) {
  if (!S.h) return [['Cut and fill', 'needs heights']]; const b = box([outline(it.ref)]), w = { ...it.ref, pack: S.job.S.pack }, cell = Math.max(1, Math.max(b[2] - b[0], b[3] - b[1]) / 400), v = finished({ h: S.h, win: [b[0] - 30, b[1] - 30, b[2] + 30, b[3] + 30], cell, works: [w], batter: S.job.S.batter }), q = soilBill(v, S.job.S); it.ref.made = w.made; if (it.id) live.soil = { id: it.id, cut: v.cut, fill: v.fill, text: it.ref.auto ? 'Level set so cut equals fill' : q.left >= 0 ? `${fmt(q.left)} m³ left over` : `${fmt(-q.left)} m³ short` };
  return [['Dug', fmt(v.cut) + ' m³'], ['Needed as fill', fmt(v.fill) + ' m³'], [q.left >= 0 ? 'Soil left over' : 'Soil short', fmt(Math.abs(q.left)) + ' m³'], ['Deepest cut, highest fill', `${fmt(v.deep, 2)} m, ${fmt(v.high, 2)} m`], ['Cost by itself', 'US$' + fmt(q.total)]];
}

/* ── Several at once ── */
function many() { const by = new Map(); for (const id of S.sel) { const it = item(id); if (!it) continue; const n = it.type === 'part' ? PART[it.kind].name : it.type === 'work' ? it.name : it.type === 'ring' ? it.name : 'Other'; by.set(n, (by.get(n) || 0) + 1); } const all = [...S.sel].every(i => (item(i) || {}).lock); return { key: 'many' + all, icon: 'block', c: '--sf-land', title: `${fmt(S.sel.size)} chosen`, sub: '', acts: [['copy', 'Duplicate', I('duplicate')], ['turn', 'Turn', TURN], ['lock', all ? 'Unlock' : 'Lock', LOCK], ['del', 'Delete', I('trash')]], body: [], facts: () => [...by].map(([a, b]) => [a, fmt(b)]), get: () => '', put: () => {} }; }

/* ── Nothing chosen: the ground, and the section ── */
function ground() {
  const f = S.fig, s = f && f.soil; return { key: 'ground', free: true, html: () => {
    if (!s) return card('Whole site', `<p class="fk-note">${S.h ? 'Optimise first, or set a panel size, to see the ground worked out.' : 'Heights are needed first.'}</p>`); const p = f.plain, M = v => fmt(v / 1e6, 2), gain = p ? p.npc - f.npc : 0, noise = f.noise || 0;
    return card('Whole site', stats([['Dug', fmt(s.cut) + ' m³'], [`Left after compacting, ${fmt(S.job.S.pack, 2)}`, fmt(s.cut * S.job.S.pack) + ' m³'], ['Needed as fill', fmt(s.fill) + ' m³'], ...(Math.max(s.bring, s.away) < 0.01 * Math.max(s.fill, 100) ? [['Brought in or taken away', 'none', 'is-good']] : s.bring > 0 ? [['Brought in', fmt(s.bring) + ' m³']] : [['Taken away', fmt(s.away) + ' m³']]), ['Tables with ground changed', `${fmt(s.under.tables)} of ${fmt(f.tables)}`], ['Deepest cut, highest fill', `${fmt(s.deep, 2)} m, ${fmt(s.high, 2)} m`], ['Cost, with topsoil', 'US$' + M(s.total) + 'M']])) +
      (p ? card('Is it worth it?', stats([['Net present cost with digging', M(f.npc)], ['Without digging', M(p.npc)]]) + `<p class="fk-note">US$ million. ${S.job.E.rule === 'even' && gain < 0 ? 'Even blocks cost more than they save here.' : noise && Math.abs(gain) < noise ? 'The gain is smaller than the height map’s own error could make, so treat them as equal.' : gain > 0 ? 'Digging pays here.' : 'Digging costs more than it saves here.'}</p>`) : ''); } };
}
function sect() {
  return { key: 'sect', free: true, html: () => {
    const q = section(); if (!q) return card('Section', '<p class="fk-note">A section needs a layout and heights.</p>'); const st = stand(), p = q.pick, v = q.tables, lo = Math.min(...v.map(t => t.least || t.post)), hi = Math.max(...v.map(t => t.post)); let c = 0, f = 0, step = 0; for (const g of q.ground) { c = Math.max(c, g[1] - g[2]); f = Math.max(f, g[2] - g[1]); } for (let i = 1; i < v.length; i++) if (v[i].d - v[i - 1].d < 14) step = Math.max(step, Math.abs(v[i].made - v[i - 1].made) / (v[i].d - v[i - 1].d || 1));
    const sh = st && st.track && st.side ? Math.max(0, ...v.map(t => shadeOf(t) || 0)) : 0, back = st && st.track && st.side ? Math.round(78 - Math.abs(st.th)) : 0, dep = c < 0.02 && f < 0.02 ? 'no digging' : [c < 0.02 ? 'no cut' : `cut ${fmt(c, 2)}`, f < 0.02 ? 'no fill' : `fill ${fmt(f, 2)} m`].join(', ');
    return `<div class="fk-crumbs">Section ${q.q.no || ''}</div><div class="fk-head" style="--cat:var(--sf-panel)"><span class="fk-ic">${icon(S.pick.mount)}</span><div class="fk-head-t"><b>${q.across ? 'Rows, cut across' : 'Tables, end to end'}</b><span>${q.dir === 'we' ? 'West to east, looking north' : 'North to south, looking east'}</span></div></div>` +
      card('Heights on this line', stats([['Posts above ground', v.length ? `${fmt(lo, 2)} to ${fmt(hi, 2)} m` : '–'], ...(q.across ? [['Steepest step to the next row', step < 0.005 ? 'level' : `1 in ${fmt(1 / step)}`]] : [['Steepest climb', fmt(100 * Math.max(0, ...v.map(t => Math.abs(t.a))), 1) + '%']]), ['Deepest cut and fill here', dep]])) +
      (st && st.track ? card('Panels with the sun there', stats([['Turned to', st.side ? `${fmt(Math.abs(st.th))}° ${st.side > 0 ? 'east' : 'west'}` : 'flat'], ...(st.side ? [['Shaded by the next row', sh < 0.005 ? back > 1 ? `none, turned back ${back}°` : 'none' : `up to ${fmt(100 * sh)}%`]] : [])])) : '') + (p ? card('The table chosen', stats([['Posts', p.least ? `${fmt(p.least, 2)} to ${fmt(p.post, 2)} m` : fmt(p.post, 2) + ' m'], ['Tube level', fmt(p.z, 2) + ' m'], ['Climb', fmt(100 * p.a, 1) + '%']])) : ''); } };
}

/* What each step of the 3D view came to. */
function stepRows() { const f = S.fig, s = f && f.soil, dig = S.job && (S.job.E.dig || S.doc.works.length); $('#steps3d').innerHTML = f && f.land ? [['Raw land', fmt(f.land.drawn) + ' ha'], ...(dig && s ? [['After cut and fill', fmt(s.cut) + ' m³ dug']] : []), ['Finished', fmt(f.tables) + ' tables']].map((r, i) => stat([`${i + 1}. ${r[0]}`, r[1]])).join('') : '<p class="fk-note">No layout yet.</p>'; }

/* ── Drawing the panel ── */
let was = '', cur = null;
export function inspect(force) {
  const site = $('#siteForm'), design = $('#designForm'), n = S.sel.size, v = S.view; cur = n === 1 ? describe(only()) : n > 1 ? many() : null; if (n === 1 && !cur) { S.sel.clear(); live.vertex = null; }
  const free = !cur && (v === 'earth' ? ground() : v === 'sec' ? sect() : null); site.hidden = !!cur || v !== 'map'; design.hidden = !!cur || v === 'map'; design.dataset.only = free ? v : ''; host.hidden = !cur && !free; const look = $('#viewForm'); look.hidden = !!cur || v !== '3d'; if (!look.hidden) stepRows();
  if (free) { const h = free.html(); if (host.innerHTML !== h) host.innerHTML = h; was = 'free'; return; } if (!cur) { was = ''; host.innerHTML = ''; return; }
  if (cur.key !== was || force) {
    was = cur.key; const d = cur; host.innerHTML = `<nav class="fk-crumbs" aria-label="Where this is"><button type="button" class="fk-link" data-act="none">${v === 'map' ? 'Land' : v === 'earth' ? 'Whole site' : 'Design'}</button>${d.trail ? `<span aria-hidden="true">›</span><button type="button" class="fk-link" data-go="${esc(d.trail[1])}">${esc(d.trail[0])}</button>` : ''}</nav><div class="fk-head" style="--cat:var(${d.c})"><span class="fk-ic">${icon(d.icon)}</span><div class="fk-head-t"><b></b><span></span></div></div>${d.acts.length ? `<div class="fk-acts">${d.acts.map(a => act(...a)).join('')}</div>` : ''}${d.body.map(b => card(b.title, b.html)).join('')}<div class="field-group" id="inFacts"></div>`;
  }
  $('.fk-head-t b', host).textContent = cur.title; $('.fk-head-t span', host).textContent = cur.sub; const facts = cur.facts(); const box = $('#inFacts'); box.hidden = !facts.length && !cur.note; box.innerHTML = `<div class="group-title">${cur.it && cur.it.type === 'part' ? 'As it stands' : 'Figures'}</div>` + stats(facts) + (cur.note ? `<p class="fk-note">${esc(cur.note)}</p>` : ''); fill();
}
function fill() { for (const e of $$('[data-f]', host)) { const v = cur.get(e.dataset.f); if (e.type === 'checkbox') e.checked = !!v; else if (e !== document.activeElement) { const s = v == null ? '' : String(v); if (e.value !== s) e.value = s; } } }
host.addEventListener('change', e => { const t = e.target, k = t.dataset && t.dataset.f; if (!k || !cur) return; const v = t.type === 'checkbox' ? t.checked : t.type === 'number' ? parseFloat(t.value) : t.value; cur.put(k, v); setTimeout(() => { inspect(); if (cur && t.isConnected && t.type !== 'checkbox') { const w = cur.get(k); t.value = w == null ? '' : w; } }, 0); });
host.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.dataset.f) e.target.blur(); });
host.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return; const ids = [...S.sel]; if (b.dataset.go) return choose(b.dataset.go); const k = b.dataset.act; if (k === 'none') { live.vertex = null; return choose(null); } if (k === 'copy') copy(ids); if (k === 'turn') turn(ids, 90); if (k === 'lock') lock(ids, !ids.every(i => (item(i) || {}).lock)); if (k === 'del') remove(ids);
  if (k === 'corner' && live.vertex) { const it = item(only()), r = it && it.r; if (r && r.length > 3) { const n = r.filter((_, i) => i !== live.vertex.i); live.vertex = null; patch(it.id, { r: n }); if (it.kind === 'boundary') emit('ring'); map.paint(); inspect(); } }
});
