/* The cable editor: one design, tab by tab, with the cable drawn under every tab as it stands. */

import { h, rows, group, iconBtn, show } from './dom.js';
import { CABLE, cableStd, follow, get, set } from './schema.js';
import { TEMPLATES, template } from './templates.js';
import { dielectric } from './engine/rating.js';
import { sheet, thumb } from './section.js';
import { clean, clone } from './model.js';

const PART = { con: 'con', tape: 'tape', cs: 'cs', ins: 'ins', is: 'is', wb: 'wb', ms: 'ms', sh: 'sh', ij: 'ij', bed: 'bed', arm: 'arm', jk: 'jk' };
export function createCableEditor(app, overlay, dlg) {
  let id = null, tab = 'con', hi = null, back = null; const q = {}; let ready = null;
  const cab = () => app.d.cables.find(c => c.id === id), laid = () => app.d.circuits.some(c => c.cable === id);
  function open(cid) { id = cid; back = back || document.activeElement; hi = null; overlay.hidden = false; document.body.classList.add('cds-modal-open'); build(); dlg.focus(); }
  function close() { if (overlay.hidden) return; overlay.hidden = true; document.body.classList.remove('cds-modal-open'); id = null; if (back && back.isConnected) back.focus({ preventScroll: true }); back = null; app.refresh(); }
  function build() {
    const name = h('input', { class: 'txt-input', id: 'cdsCableTitle', type: 'text', maxlength: 80, 'aria-label': 'Cable name', spellcheck: 'false', autocomplete: 'off', 'data-k': 'name' }); name.addEventListener('change', () => app.edit(d => { d.cables.find(c => c.id === id).name = name.value.trim() || 'Cable'; }, 'Rename'));
    q.name = name; q.tabs = h('div', { class: 'seg-group cds-ed-tabs', role: 'tablist', 'data-seg-fit': 'off' }, CABLE.map(t => h('button', { type: 'button', class: 'seg-btn', role: 'tab', 'data-tab': t.id, text: t.name, onclick: () => { tab = t.id; hi = null; fields(); drawing(); } })));
    q.tpl = h('div', { class: 'cds-ed-tpl' }); q.fields = h('div', { class: 'cds-ed-fields cds-insp' }); q.draw = h('div', { class: 'cds-ed-draw' }); q.foot = h('div', { class: 'cds-ed-foot' });
    dlg.replaceChildren(h('div', { class: 'cds-dlg-head' }, h('div', { class: 'cds-ed-name' }, name), q.tabs, iconBtn('close', 'Close (Esc)', close, 'cds-dlg-close')), h('div', { class: 'cds-ed-main' }, q.tpl, h('div', { class: 'cds-ed-work' }, q.fields, q.draw)), q.foot);
    ready ||= clean({ cables: TEMPLATES.map(({ group: g, sub, ...c }) => c) }).cables; let g = ''; q.tpl.replaceChildren(...TEMPLATES.flatMap((t, i) => { const o = []; if (t.group !== g) { g = t.group; o.push(h('div', { class: 'cds-cat-t', text: g })); } o.push(h('button', { type: 'button', class: 'cds-pal-item', 'data-tpl': t.tpl, title: 'Start this cable again from it', onclick: () => use(t.tpl) }, h('span', { html: thumb(ready[i], 30), style: 'display:contents' }), h('span', { class: 'cds-pal-w' }, h('span', { class: 'cds-pal-n', text: t.name }), h('span', { class: 'cds-pal-s', text: t.sub })))); return o; }));
    q.fields.addEventListener('focusin', e => mark(e.target)); q.fields.addEventListener('pointerover', e => { if (!q.fields.contains(document.activeElement) || document.activeElement === q.fields) mark(e.target); }); render();
  }
  function mark(t) { const k = t.closest && t.closest('[data-k]')?.dataset.k; if (!k) return; const p = PART[k.split('.')[0]], n = p ? [p] : k === 'lay.fill' ? ['fill'] : k === 'lay.belt' ? ['belt'] : null; if (String(n) !== String(hi)) { hi = n; drawing(); } }
  function use(tpl) { app.edit(d => { const i = d.cables.findIndex(c => c.id === id), c = clean({ cables: [template(tpl)] }).cables[0], old = d.cables[i]; c.id = id; d.cables[i] = c; if (old.cores !== c.cores || old.sys !== c.sys) app.recheck(d, id, old); }, 'Cable from a template'); render(); }
  function render() { const c = cab(); if (!c) { close(); return; } if (document.activeElement !== q.name) q.name.value = c.name; fields(); drawing(); for (const b of q.tpl.querySelectorAll('[data-tpl]')) b.classList.toggle('is-on', b.dataset.tpl === c.tpl); }
  function fields() {
    const c = cab(), T = CABLE.find(t => t.id === tab), a = document.activeElement, k = a && q.fields.contains(a) ? a.dataset.of || a.closest('[data-k]')?.dataset.k : null, v = a?.dataset?.val, top = q.fields.scrollTop; for (const b of q.tabs.children) { const on = b.dataset.tab === tab; b.classList.toggle('active', on); b.setAttribute('aria-selected', on ? 'true' : 'false'); }
    const write = (k, val) => { app.edit(d => { const e = d.cables.find(z => z.id === id), old = clone(e); set(e, k, val); follow(e, k); e.tpl = null; if (k === 'cores' || k === 'sys') app.recheck(d, id, old); }, 'Edit the cable'); setTimeout(() => { if (id) render(); }, 0); };
    const live = (k, val) => { const e = clone(cab()); set(e, k, val); follow(e, k); drawing(e); };
    q.fields.replaceChildren(...T.groups.filter(g => !g[2] || g[2](c)).map(([t, F]) => group(t, ...rows(F, { ctx: c, get: k => get(c, k), std: k => cableStd(c, k), set: write, live }))));
    if (k) { const e = [...q.fields.querySelectorAll('[data-k]')].find(z => z.dataset.k === k), t = e && (v ? e.querySelector(`[data-val="${v}"]`) : e); if (t) { t.focus({ preventScroll: true }); if (t.select && t.type !== 'checkbox') t.select(); } } q.fields.scrollTop = top;
  }
  function drawing(c = cab()) {
    if (!c) return; const W = Math.max(280, q.draw.clientWidth - 28), H = Math.round(Math.max(170, Math.min(320, dlg.clientHeight * 0.36))), s = sheet(c, W, H, { hi }); q.draw.innerHTML = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="The cable cut across, and from the side with each layer cut back">${s.svg}</svg>`; let L = s.L, e = null; try { e = dielectric(c, L, app.d.scene.f); } catch { e = null; }
    const item = (t, v) => h('span', null, t + ' ', h('b', { text: v })); q.foot.replaceChildren(...[L && item('Overall diameter', show(L.De, 1) + ' mm'), e && item('Capacitance', show(e.C * 1e9, 3) + ' µF/km'), e && Number.isFinite(e.E) && item(c.sys === 'dc' ? 'Field at conductor, cold' : 'Peak field', show(e.E, 2) + ' kV/mm'), laid() ? null : h('button', { type: 'button', class: 'btn-secondary', style: 'margin-left:auto', text: 'Lay it', onclick: () => { const n = id; close(); app.addCircuit(n, null, null); } }), h('button', { type: 'button', class: 'btn-primary', style: laid() ? '' : 'margin-left:0', text: 'Done', onclick: close })].filter(Boolean));
  }
  overlay.addEventListener('pointerdown', e => { if (e.target === overlay) close(); });
  overlay.addEventListener('keydown', e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); } else if (e.key === 'Tab') trap(dlg, e); });
  new ResizeObserver(() => { if (id && q.draw) drawing(); }).observe(dlg);
  return { open, close, render, get isOpen() { return !overlay.hidden; }, get id() { return id; }, set tab(t) { tab = t; if (id) { fields(); drawing(); } } };
}
/* Tab stays inside a dialog. */
export function trap(box, e) { const l = [...box.querySelectorAll('button, input, select, textarea, a[href], [tabindex="0"]')].filter(x => !x.disabled && x.offsetParent); if (!l.length) return; const a = l[0], b = l[l.length - 1]; if (e.shiftKey && (document.activeElement === a || document.activeElement === box)) { e.preventDefault(); b.focus(); } else if (!e.shiftKey && document.activeElement === b) { e.preventDefault(); a.focus(); } }
