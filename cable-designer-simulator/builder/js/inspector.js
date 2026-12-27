/* The right panel: Properties of what is picked, the Scene, and the Simulation. */

import { h, rows, group, fold, iconBtn, num, seg, fmt } from './dom.js';
import { CIRCUIT_F, PART_F, PART_NAME, CROSS_F, SCENE_F, STUDY_F, MESH_F, LAYER, partStd, supStd, get, set } from './schema.js';
import { dayCurve } from './engine/studies.js';
import { thumb } from './section.js';
import * as M from './model.js';

const GO = { circuit: 'circuits', part: 'parts', crossing: 'crossings' };
export function createInspector(app, el) {
  /* The groups of a schema for one object: set() edits the live document and leaves one undo step. */
  const groups = (G, ctx, find, o = {}) => G.map(([title, F, show]) => { if (show && !show(ctx)) return null; const r = rows(F, { ctx, get: k => get(ctx.c || ctx, k), std: o.std || (() => undefined), set: (k, v) => app.edit(d => { const c = find(d); (o.write && o.write(d, c, k, v)) || set(c, k, v); }, 'Edit') }); return r.length ? group(title || null, ...r) : null; }).filter(Boolean);
  const head = (title, pic, ...acts) => h('div', { class: 'cds-insp-head' }, pic ? h('span', { html: pic, style: 'display:contents' }) : null, h('span', { class: 'cds-pal-w', text: title }), ...acts);

  function circuit(id) {
    const d = app.d, c = d.circuits.find(q => q.id === id), cab = M.cabOf(d, c), single = cab.cores === 1, dc = cab.sys === 'dc', find = z => z.circuits.find(q => q.id === id), P = app.P.filter(k => d.circuits[k.ci].id === id);
    const write = (z, q, k, v) => { if (k === 'form') { if (v === 'custom') M.free(z, q); else M.reform(z, q, v); return true; } if (k === 'cable') { M.recable(z, q, v); return true; } return false; };
    const out = [head(c.name, thumb(cab, 32), iconBtn('edit', 'Edit the cable', () => app.editCable(cab.id)), iconBtn('duplicate', 'Duplicate (Ctrl+D)', () => app.duplicate()), iconBtn('trash', 'Delete (Del)', () => app.remove())), ...groups(CIRCUIT_F, { c, cab, doc: d, scene: d.scene }, find, { write })];
    if (d.scene.type === 'subsea' && P.length && !P.some(k => k.duct)) {   // how deep it sits in the seabed
      const q = M.lying(d, c), put = (at, v) => app.edit(z => M.lay(z, find(z), at, v), 'Lay in the seabed'); out.splice(3, 0, group(null, seg({ label: 'Laid', k: 'laid', value: q.at, opts: [['in', 'Buried'], ['part', 'Partly buried'], ['out', 'In the water']], onChange: v => put(v) }), q.at === 'part' ? num({ label: 'Below the seabed', k: 'sunk', unit: '% of its height', value: +(q.share * 100).toFixed(1), min: 1, max: 99, step: 5, onChange: v => put('part', v / 100) }) : null));
    }
    if (c.form === 'custom' && single && c.pos) {   // each cable where it was put
      const air = d.scene.type === 'air', put = (i, k, v) => app.edit(z => { find(z).pos[i][k] = v; }, 'Move a cable'), cell = (i, k, v, sg) => { const e = h('input', { class: 'txt-input', type: 'number', step: 0.05, value: fmt(sg * v), 'aria-label': (k === 'x' ? 'x' : air ? 'Height' : 'Depth') + ' of cable ' + (i + 1) + ', m', 'data-k': 'pos.' + i + '.' + k }); e.addEventListener('change', () => { const n = parseFloat(e.value); if (Number.isFinite(n)) put(i, k, sg * Math.max(-500, Math.min(500, n))); else e.value = fmt(sg * v); }); e.addEventListener('focus', () => app.enter(P[i]?.id, true)); return e; };
      out.push(group('Cables', h('div', { class: 'cds-pos has-ph' }, h('span', { class: 'cds-pos-h', text: dc ? 'Pole' : 'Phase' }), h('span', { class: 'cds-pos-h', text: 'x, m' }), h('span', { class: 'cds-pos-h', text: (air ? 'Height' : 'Depth') + ', m' }), h('span'), ...c.pos.flatMap((p, i) => { const s = h('select', { 'aria-label': 'Phase of cable ' + (i + 1), 'data-k': 'pos.' + i + '.ph' }, (dc ? [[0, '+'], [1, '−']] : [[0, 'A'], [1, 'B'], [2, 'C']]).map(([v, l]) => h('option', { value: v, text: l }))); s.value = String(P[i]?.ph ?? i % (dc ? 2 : 3)); s.addEventListener('change', () => put(i, 'ph', +s.value)); return [s, cell(i, 'x', p.x, 1), cell(i, 'd', p.d, air ? -1 : 1), c.pos.length > 1 ? iconBtn('trash', 'Remove this cable', () => app.edit(z => { const q = find(z); q.pos.splice(i, 1); M.tidyPos(z, q); }, 'Remove a cable')) : h('span')]; }))));
    }
    if (d.study.kind === 'day') out.push(...load(c, find));
    const acts = []; if (P.length > 1 && single) acts.push(h('button', { type: 'button', class: 'btn-secondary', title: 'Ctrl+Shift+G', text: 'Ungroup', onclick: () => app.ungroup() })); if (acts.length) out.push(h('div', { class: 'cds-insp-acts' }, acts)); return out;
  }
  /* The day of a circuit: a load factor, or the load of each hour. */
  function load(c, find) {
    const own = !!c.curve, setv = f => app.edit(d => f(find(d)), 'Daily load'); const out = [seg({ label: 'Set by', k: 'curve', value: own ? 'h' : 'lf', opts: [['lf', 'Load factor'], ['h', 'Every hour']], onChange: v => setv(q => { q.curve = v === 'h' ? dayCurve(q.lf, 24).map(x => Math.round(x * 100)) : null; }) })];
    if (!own) out.push(num({ label: 'Load factor', k: 'lf', value: c.lf, min: 0.05, max: 1, step: 0.05, onChange: v => setv(q => { q.lf = v; }) }));
    else out.push(h('div', { class: 'cds-day24' }, c.curve.map((v, i) => { const e = h('input', { class: 'txt-input', type: 'number', min: 0, max: 1000, value: fmt(v), 'data-k': 'curve.' + i, 'aria-label': 'Load at ' + i + ':00, %' }); e.addEventListener('change', () => { const n = parseFloat(e.value); setv(q => { q.curve[i] = Number.isFinite(n) ? Math.max(0, Math.min(1000, n)) : v; if (!q.curve.some(x => x > 0)) q.curve[i] = v || 100; }); }); return h('label', null, String(i).padStart(2, '0'), e); })), h('div', { class: 'field-sub', text: 'Load of each hour, in %. The highest is the rating.' })); return [group('Daily load', ...out)];
  }
  function part(id) { const d = app.d, c = d.parts.find(q => q.id === id); return [head(c.name || PART_NAME[c.type], null, iconBtn('duplicate', 'Duplicate (Ctrl+D)', () => app.duplicate()), iconBtn('trash', 'Delete (Del)', () => app.remove())), ...groups(PART_F[c.type], { c, doc: d, scene: d.scene }, z => z.parts.find(q => q.id === id), { std: k => partStd(c, k) }), c.type === 'probe' || c.type === 'line' ? app.probe(c) : null]; }
  function crossing(id) { const d = app.d, c = d.crossings.find(q => q.id === id), no = d.scene.type === 'air' || d.scene.type === 'tunnel'; return [head(c.name, null, iconBtn('duplicate', 'Duplicate (Ctrl+D)', () => app.duplicate()), iconBtn('trash', 'Delete (Del)', () => app.remove())), no ? h('div', { class: 'cds-empty', text: 'Crossings count for buried and subsea cables only.' }) : null, ...groups(CROSS_F, { c, doc: d, scene: d.scene }, z => z.crossings.find(q => q.id === id))]; }
  function several() { const d = app.d, n = app.multi.length; return [head(n + ' selected', null, iconBtn('duplicate', 'Duplicate (Ctrl+D)', () => app.duplicate()), iconBtn('trash', 'Delete (Del)', () => app.remove())), h('div', { class: 'cds-insp-acts' }, d.circuits.filter(c => app.multi.includes(c.id)).length > 1 ? h('button', { type: 'button', class: 'btn-primary', title: 'Ctrl+G', text: 'Group into a circuit', onclick: () => app.group() }) : null), list(q => app.multi.includes(q.id))]; }
  function list(keep = () => true) {
    const d = app.d, I = [...d.circuits.map(c => ['circuit', c, thumb(M.cabOf(d, c), 26), app.P.filter(k => d.circuits[k.ci] === c).length + (M.cabOf(d, c).cores > 1 ? ' × ' + M.cabOf(d, c).cores + '-core' : ' cables')]), ...d.parts.map(p => ['part', p, null, PART_NAME[p.type]]), ...d.crossings.map(x => ['crossing', x, null, 'Crossing'])].filter(q => keep(q[1]));
    return group(null, ...I.map(([kind, o, pic, t]) => h('button', { type: 'button', class: 'cds-list-item', onclick: () => app.select({ kind, id: o.id }) }, pic ? h('span', { html: pic, style: 'display:contents' }) : null, h('span', { text: o.name || PART_NAME[o.type] }), h('span', { text: t.replace(/^1 cables$/, '1 cable') }))));
  }
  function props() {
    const s = app.sel; if (app.multi.length > 1) return several(); if (s && app.d[GO[s.kind]].some(q => q.id === s.id)) return { circuit, part, crossing }[s.kind](s.id);
    if (M.isEmpty(app.d)) return [h('div', { class: 'cds-empty', text: 'Nothing laid yet. Take a cable from the left, or start from a ready layout.' }), h('div', { class: 'cds-insp-acts' }, h('button', { type: 'button', class: 'btn-primary', text: 'Quick start', onclick: () => app.openStart() }))]; return [head('In this design'), list()];
  }
  function scene() {
    const s = app.d.scene, out = SCENE_F.map(([title, F, show], i) => { if (show && !show(s)) return null; const r = rows(F, { ctx: s, get: k => get(s, k), std: k => supStd(s, k), set: (k, v) => app.edit(d => { if (k === 'type') { M.toScene(d, v); app.refit = true; } else if (k === 'mount') { M.toMount(d, v); app.refit = true; } else set(d.scene, k, v); }, 'Scene') }); return r.length ? (i < 3 || title === 'Tunnel' || s.type === 'air' ? group(title || null, ...r) : fold('sc' + title, title, { open: true }, ...r)) : null; });
    if (s.type === 'buried' || s.type === 'tunnel') { const L = [...s.layers].sort((a, b) => a.d - b.d); out.splice(3, 0, fold('layers', 'Soil layers', { sum: L.length ? String(L.length) : 'None', open: L.length > 0 }, ...L.map((l, i) => group(h('div', { class: 'group-title' }, h('span', { text: 'Layer ' + (i + 1) }), h('span', { style: 'margin-left:auto' }), iconBtn('trash', 'Remove this layer', () => app.edit(d => { d.scene.layers = L.filter(q => q !== l); }, 'Soil layer'))), ...rows(LAYER.map(f => ({ ...f, k: 'layers.' + i + '.' + f.k })), { ctx: s, get: k => l[k.split('.')[2]], set: (k, v) => app.edit(d => { const q = d.scene.layers.sort((a, b) => a.d - b.d); q[i][k.split('.')[2]] = v; q.sort((a, b) => a.d - b.d); }, 'Soil layer') }))), L.length < 8 ? h('button', { type: 'button', class: 'cds-link', text: '+ Add a layer', onclick: () => app.edit(d => { const q = d.scene.layers; q.push({ d: +((q.length ? Math.max(...q.map(z => z.d)) : 0) + 0.6).toFixed(2), rho: d.scene.rho }); }, 'Soil layer') }) : null)); }
    return out;
  }
  function sim() {
    const d = app.d, st = k => { const c = d.cables.find(q => d.circuits.some(z => z.cable === q.id)); return { ti: c?.lim.c ?? 90, tf: c?.lim.sc ?? 250, ts: (d.study.ti ?? c?.lim.c ?? 90) - 15 }[k]; }, out = STUDY_F.map(([t, F, show]) => show && !show(d.study) ? null : group(t || null, ...rows(d.scene.type === 'air' ? F : F.map(f => f.k === 'kind' ? { ...f, o: f.o.filter(q => q[0] !== 'sup') } : f), { ctx: d.study, get: k => get(d.study, k), std: st, set: (k, v) => app.edit(z => set(z.study, k, v), 'Study') })));
    if (d.study.kind === 'day') out.push(group('Daily load', d.circuits.length ? h('div', { style: 'padding-bottom:6px' }, d.circuits.map(c => h('button', { type: 'button', class: 'cds-list-item', onclick: () => app.select({ kind: 'circuit', id: c.id }) }, h('span', { text: c.name }), h('span', { text: c.curve ? 'Every hour' : 'Load factor ' + fmt(c.lf) })))) : h('div', { class: 'field-sub', text: 'Lay a circuit first.' })));
    const F = app.findings; if (F.length) out.push(group('To fix or to know', ...F.map(app.findingRow)));
    out.push(fold('mesh', 'Mesh and solver', { sum: { coarse: 'Coarse', medium: 'Medium', fine: 'Fine', custom: 'Custom' }[d.mesh.q] }, ...MESH_F.flatMap(([, Q]) => rows(Q, { ctx: d.mesh, get: k => get(d.mesh, k), set: (k, v) => app.edit(z => set(z.mesh, k, v), 'Mesh') }))));
    const r = app.res && app.res.out; if (r) out.push(h('div', { class: 'field-sub', style: 'padding-top:10px', text: `Last run: ${r.nodes.toLocaleString('en-US')} nodes, ${r.tris.toLocaleString('en-US')} triangles, smallest angle ${r.minAngle.toFixed(0)}°, ${r.passes} passes, ${(r.ms / 1000).toFixed(1)} s.` })); return out;
  }
  /* Redrawn after the change that asked for it, so that Tab has reached the next field first. */
  const F = { props, scene, sim }; let due = new Set(), timer = 0;
  function keep(box, f) { const a = document.activeElement, k = a && box.contains(a) ? a.dataset.of || a.dataset.k || a.closest('[data-k]')?.dataset.k : null, val = a && a.dataset ? a.dataset.val : null, side = box.closest('.cds-dock-body'), top = side.scrollTop; f(); if (k) { const q = [...box.querySelectorAll('[data-k]')].find(z => z.dataset.k === k), t = q && (val ? q.querySelector(`[data-val="${val}"]`) : q); if (t) { t.focus({ preventScroll: true }); if (t.select && t.type !== 'checkbox') t.select(); } } side.scrollTop = top; }
  const draw = k => keep(el[k], () => { el[k].replaceChildren(...F[k]().filter(Boolean)); });
  function render(now) { if (now) { clearTimeout(timer); timer = 0; draw(app.tab() in F ? app.tab() : 'props'); return; } due.add(app.tab()); if (!timer) timer = setTimeout(() => { timer = 0; const l = [...due]; due = new Set(); for (const k of l) if (k in F && k === app.tab()) draw(k); }, 0); }
  return { render };
}
