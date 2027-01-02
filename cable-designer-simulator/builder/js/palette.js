/* The left panel: cables to lay (the design's own, then the ready ones) and the components round them. */

import { h, iconBtn, select } from './dom.js';
import { TEMPLATES } from './templates.js';
import { thumb } from './section.js';
import { clean, toMount } from './model.js';
import { MOUNT_NAME } from './schema.js';

const P = d => `<svg class="cds-part-ico" viewBox="0 0 34 28" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`, soil = '<path d="M2 5h30" stroke-opacity=".45"/>';
/* What the panel offers: [key, name, line under it, picture, what it makes] */
export const COMPONENTS = [
  ['Around the cables', [
    ['duct', 'Duct', 'PVC, PE or steel', P('<circle cx="17" cy="15" r="9"/><circle cx="17" cy="15" r="7"/><circle cx="17" cy="18" r="4" fill="currentColor" fill-opacity=".35"/>'), { type: 'duct', di: 150, do: 160, mat: 'pvc' }],
    ['bank', 'Duct bank', 'Concrete, rows by columns', P('<rect x="4" y="4" width="26" height="21" rx="1"/><circle cx="10.5" cy="10" r="3"/><circle cx="17" cy="10" r="3"/><circle cx="23.5" cy="10" r="3"/><circle cx="10.5" cy="19" r="3"/><circle cx="17" cy="19" r="3"/><circle cx="23.5" cy="19" r="3"/>'), { type: 'bank' }],
    ['fill', 'Trench and backfill', 'Selected soil or thermal sand', P(soil + '<path d="M7 5v19h20V5" stroke-dasharray="3 2"/><path d="M11 18h.01M16 14h.01M21 19h.01M14 21h.01M23 13h.01M11 11h.01" stroke-width="2.2"/>'), { type: 'fill', w: 1, h: 0.6, rho: 0.8 }],
    ['trough', 'Trough', 'Concrete, air or sand inside', P(soil + '<path d="M6 7v16h22V7M9 9v11h16V9M5 7h24"/>'), { type: 'trough' }],
    ['casing', 'Steel casing', 'A steel pipe round them all', P('<circle cx="17" cy="14" r="11" stroke-width="2.6"/><circle cx="13" cy="17" r="3"/><circle cx="21" cy="17" r="3"/><circle cx="17" cy="10.4" r="3"/>'), { type: 'duct', name: 'Steel casing', di: 580, do: 610, mat: 'steel', rest: 'free', mu: 300 }]]],
  ['Heat', [
    ['heat', 'Heat source', 'Known heat, W/m', P('<circle cx="17" cy="19" r="5.5"/><path d="M11 10c-2-2.5 2-3.5 0-6M17 10c-2-2.5 2-3.5 0-6M23 10c-2-2.5 2-3.5 0-6"/>'), { type: 'heat', mode: 'W', W: 40, dia: 200, ins: 0 }],
    ['pipe', 'Steam or hot water pipe', 'Known temperature, insulated', P('<circle cx="17" cy="15" r="10" stroke-dasharray="2.5 2"/><circle cx="17" cy="15" r="5.5"/><path d="M14.5 15h5"/>'), { type: 'heat', name: 'Steam pipe', mode: 'T', T: 120, dia: 300, ins: 50 }]]],
  ['Metal', [
    ['ecc', 'Earth conductor', 'Beside a single-point circuit', P('<circle cx="17" cy="9" r="4.5" fill="currentColor" fill-opacity=".3"/><path d="M17 14v5M11 19h12M13 22h8M15.5 25h3"/>'), { type: 'ecc' }],
    ['plate', 'Shield plate', 'Cuts the field above ground', P('<rect x="4" y="7" width="26" height="4" rx="1" fill="currentColor" fill-opacity=".3"/><circle cx="10" cy="20" r="3"/><circle cx="17" cy="20" r="3"/><circle cx="24" cy="20" r="3"/>'), { type: 'plate' }],
    ['race', 'Raceway', 'Closed or open metal box', P('<rect x="5" y="6" width="24" height="17" stroke-width="2.6"/><circle cx="12" cy="19" r="2.6"/><circle cx="17.5" cy="19" r="2.6"/><circle cx="23" cy="19" r="2.6"/>'), { type: 'plate', name: 'Raceway', shape: 'box', w: 1, h: 0.4, t: 3 }]]],
  ['Along the route', [['cross', 'Crossing', 'A circuit, pipe or heat across', P('<path d="M3 14h28" stroke-width="2.6"/><path d="M9 25 25 3" stroke-width="2.6" stroke-opacity=".55"/>'), { crossing: true }]]],
  ['Readings', [
    ['probe', 'Probe', 'Every field at a point', P('<path d="M17 5v18M8 14h18"/><circle cx="17" cy="14" r="5"/>'), { type: 'probe' }],
    ['line', 'Probe line', 'A field along a line', P('<path d="M6 21 28 7" stroke-dasharray="4 3"/><circle cx="6" cy="21" r="2" fill="currentColor"/><circle cx="28" cy="7" r="2" fill="currentColor"/>'), { type: 'line', w: 2 }]]]
];

/* The cable that the tool picks */
const OPTIMISED = { name: 'Optimised cable', sub: 'From a list, or built to fit' }, RING = '<svg class="cds-opt-ring" width="32" height="32" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="16" cy="16" r="13" stroke-dasharray="3.4 3.4"/><path d="m10.5 16.5 4 4 7.5-8.5"/></svg>';
/* What can hold the cables up in open air: [key, line under its name, picture] */
const two = '<circle cx="13" cy="9" r="3"/><circle cx="21" cy="9" r="3"/>', HOLD = [
  ['free', 'Rails and rungs', P(two + '<path d="M5 6v9M29 6v9M5 13h24M8 15v11M26 15v11"/>')],
  ['perf', '30% of it open', P(two + '<path d="M5 6v8M29 6v8M8 15v11M26 15v11"/><path d="M5 13.5h24" stroke-dasharray="3.4 2.4"/>')],
  ['tray', 'No openings', P(two + '<path d="M5 6v7.5h24V6M8 15v11M26 15v11"/>')],
  ['wall', 'Fixed to it', P('<path d="M9 2v24M4 7l5-4M4 13l5-4M4 19l5-4M4 25l5-4"/><circle cx="12.6" cy="8" r="3"/><circle cx="12.6" cy="19" r="3"/>')],
  ['bracket', 'Clear of the wall', P('<path d="M9 2v24M4 7l5-4M4 13l5-4M4 19l5-4M4 25l5-4M9 16h20M9 22l12-6"/><circle cx="17" cy="12.6" r="3"/><circle cx="25" cy="12.6" r="3"/>')],
  ['pole', 'Hung from a cross-arm', P('<path d="M17 2v24M6 6h22M8 6v5M26 6v5M13 26h8"/><circle cx="8" cy="13.6" r="2.6"/><circle cx="26" cy="13.6" r="2.6"/>')],
  ['tower', 'Hung from a cross-arm', P('<path d="M17 1 14 8 9 26M17 1l3 7 5 18M14 8h6M12 15l10 5M22 15l-10 5M5 8h24M7 8v3M27 8v3"/><circle cx="7" cy="13" r="2"/><circle cx="27" cy="13" r="2"/>')]];

export function createPalette(app, list, parts, search) {
  let form = 'flat', ready = null; const designs = () => ready ||= clean({ cables: TEMPLATES.map(({ group, sub, ...c }) => c) }).cables;
  const FORMS = [['flat', 'Flat'], ['touch', 'Flat, touching'], ['vert', 'Vertical'], ['tre', 'Trefoil'], ['one', 'One cable']];
  function item(o) {
    const b = h('button', { type: 'button', class: 'cds-pal-item', title: o.title || null, 'data-pal-key': o.key }, h('span', { html: o.pic, style: 'display:contents' }), h('span', { class: 'cds-pal-w' }, h('span', { class: 'cds-pal-n', text: o.name }), o.sub ? h('span', { class: 'cds-pal-s', text: o.sub }) : null, o.line ? h('span', { class: 'cds-pal-s cds-opt-line', text: o.line }) : null)); dragOut(app, b, o); return b;
  }
  const lay = c => ({ drop: at => app.addCircuit(c, form, at), put: () => app.circuitPut(c, form) });
  function render() {
    const q = search.value.trim().toLowerCase(), hit = (...t) => !q || q.split(/\s+/).every(w => t.join(' ').toLowerCase().includes(w)), out = [];
    out.push(h('button', { type: 'button', class: 'cds-pal-new', text: '+ New cable', onclick: () => app.newCable() }), h('div', { class: 'cds-pal-form' }, select({ label: 'Lay as', value: form, opts: FORMS, onChange: v => { form = v; }, tip: 'Three-core cables are always laid one at a time.' })));
    const mine = app.d.cables.filter(c => hit(c.name, 'my')); if (mine.length) out.push(h('div', { class: 'cds-cat-t', text: 'In this design' }), ...mine.map(c => { const n = app.d.circuits.filter(z => z.cable === c.id).length + app.d.crossings.filter(z => z.cable === c.id && z.kind === 'circuit').length; return h('div', { class: 'cds-pal-row' }, item({ key: c.id, name: c.name, sub: (n ? n + (n > 1 ? ' circuits' : ' circuit') : 'Not laid') + ', ' + c.U + ' kV', line: app.pickLine(c.id), pic: thumb(c, 32), ...lay(c.id) }), h('span', { class: 'cds-pal-acts' }, iconBtn('edit', 'Edit ' + c.name, () => app.editCable(c.id)), iconBtn('duplicate', 'Duplicate ' + c.name, () => app.copyCable(c.id)), n ? null : iconBtn('trash', 'Delete ' + c.name, () => app.dropCable(c.id)))); }));
    if (hit(...Object.values(OPTIMISED), 'optimized cheapest catalogue catalog custom')) out.push(h('div', { class: 'cds-cat-t', text: 'Optimised' }), item({ key: 'optimised', ...OPTIMISED, pic: RING, ...lay({ opt: true }) }));
    let group = ''; const D = designs(); TEMPLATES.forEach((t, i) => { if (!hit(t.name, t.sub, t.group)) return; if (t.group !== group) { group = t.group; out.push(h('div', { class: 'cds-cat-t', text: group })); } out.push(item({ key: t.tpl, name: t.name, sub: t.sub, pic: thumb(D[i], 32), ...lay({ tpl: t.tpl }) })); });
    if (q && out.length < 3) out.push(h('div', { class: 'cds-empty', text: 'No cable matches. Start one with New cable.' })); list.replaceChildren(...out); supports();
  }
  /* In open air alone: one of them holds all the cables, so picking another takes its place. */
  const held = h('div', { class: 'cds-hold' });
  function supports() {
    const s = app.d.scene, on = s.type === 'air', key = on ? s.mount : ''; held.hidden = !on; if (held.dataset.on === key) return; held.dataset.on = key;
    held.replaceChildren(...on ? [h('div', { class: 'cds-cat-t', text: 'Supports' }), ...HOLD.map(([k, sub, pic]) => h('button', { type: 'button', class: 'cds-pal-item' + (k === s.mount ? ' is-on' : ''), 'aria-pressed': k === s.mount ? 'true' : 'false', 'data-hold': k, onclick: () => { if (k !== app.d.scene.mount) { app.refit = true; app.edit(d => toMount(d, k), 'Support'); } app.goTo(['scene']); held.querySelector(`[data-hold="${k}"]`).focus({ preventScroll: true }); } }, h('span', { html: pic, style: 'display:contents' }), h('span', { class: 'cds-pal-w' }, h('span', { class: 'cds-pal-n', text: MOUNT_NAME[k] }), h('span', { class: 'cds-pal-s', text: sub }))))] : []);
  }
  parts.replaceChildren(held, ...COMPONENTS.flatMap(([g, l]) => [h('div', { class: 'cds-cat-t', text: g }), ...l.map(([key, name, sub, pic, make]) => item({ key, name, sub, pic, drop: at => app.addPart(make, at), put: () => app.partPut(make) }))]));
  search.addEventListener('input', render); return { render };
}
/* An item that is clicked or carried onto the drawing. drop(null) puts it where there is room. Carried,
   its picture and name follow the pointer, and the thing itself is drawn, to scale, where it would land. */
function dragOut(app, b, { name, pic, drop, put }) {
  let s = null, moved = false;
  b.addEventListener('pointerdown', e => { if (e.button !== 0) return; s = { x: e.clientX, y: e.clientY, id: e.pointerId, touch: e.pointerType !== 'mouse' }; moved = false; if (!s.touch) b.setPointerCapture(s.id); });
  b.addEventListener('pointermove', e => {
    if (!s) return; if (!s.card) { const dx = Math.abs(e.clientX - s.x), dy = Math.abs(e.clientY - s.y); if (Math.hypot(dx, dy) < 6) return; if (s.touch && dy > dx) { s = null; return; } if (s.touch) b.setPointerCapture(s.id); s.card = h('div', { class: 'cds-drag-card', 'aria-hidden': 'true' }, h('span', { html: pic, style: 'display:contents' }), h('b', { text: name })); s.put = put(); document.body.append(s.card); moved = true; }
    app.overStage(e, s.put); const low = app.stage.ghostEnd(), y = low !== null && low - e.clientY < 110 ? Math.max(16, low - e.clientY + 8) : 16; s.card.style.left = Math.min(e.clientX + 16, innerWidth - s.card.offsetWidth - 8) + 'px'; s.card.style.top = Math.min(e.clientY + y, innerHeight - s.card.offsetHeight - 8) + 'px';
  });
  const end = e => { if (!s) return; const g = s.card, p = s.put; s = null; if (!g) return; const at = e.type === 'pointerup' ? app.overStage(e, p, true) : null; g.remove(); app.overStage(null); if (at) drop(at); };
  b.addEventListener('pointerup', end); b.addEventListener('pointercancel', end); b.addEventListener('click', () => { if (moved) { moved = false; return; } drop(null); });
}

