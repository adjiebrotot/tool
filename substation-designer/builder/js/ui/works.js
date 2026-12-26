/* What Arrange is to put in besides the SLD (arrange.js offered): the site works, each picked by the
   reader. None is on unless they picked it before or the site has its kind already. */

import { h, toggle, group } from './fields.js';

const LABEL = { building: 'Control building', masts: 'Lightning masts', roads: 'Roads', trenches: 'Cable trenches', kiosks: 'Marshalling kiosks', lights: 'Lighting poles', cameras: 'Cameras' };
let open = null;

// o: what offered() gave. on: the works switched on as it opens, { key: true }. go(works): Arrange was pressed
export function askWorks(o, on, go) {
  if (open) open();
  const back = document.activeElement, works = Object.fromEntries(o.keys.map(k => [k, !!on[k]]));
  const label = k => k === 'building' && o.hall ? 'Control and relay rooms' : k === 'kiosks' && o.bays ? 'Kiosks for the new bays' : k === 'trenches' && o.bays ? 'Cable trenches to what is new' : LABEL[k];
  const rows = o.keys.map(k => toggle({ label: label(k), value: works[k], onChange: v => { works[k] = v; said(); } }));
  const every = () => o.keys.every(k => works[k]);
  const all = h('button', { type: 'button', class: 'btn-bare sdb-link', onclick: () => {
    const v = !every();
    o.keys.forEach((k, i) => { works[k] = v; rows[i].querySelector('input').checked = v; });
    said();
  } });
  const said = () => { all.textContent = every() ? 'Clear' : 'Add all'; };
  said();
  const ok = h('button', { type: 'button', class: 'btn-primary btn-sm', text: 'Arrange', onclick: () => { shut(); go(works); } });
  const dlg = h('div', { class: 'sdb-dlg sdb-swap sdb-works', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'sdbWorksT', tabindex: '-1' },
    h('h2', { id: 'sdbWorksT', text: 'Arrange the plan' }),
    h('div', { class: 'sdb-qb' }, group(h('div', { class: 'group-title' }, h('span', { text: 'Site works to add' }), o.keys.length > 1 ? all : null),
      h('div', { class: o.keys.length > 1 ? 'sdb-qb-works' : null }, ...rows))),
    h('p', { class: 'field-sub', text: 'What is on the SLD is laid out either way.' }),
    h('div', { class: 'sdb-ask-foot' }, h('button', { type: 'button', class: 'btn-secondary btn-sm', text: 'Cancel', onclick: () => shut() }), ok));
  const ov = h('div', { class: 'sdb-overlay sdb-swap-ov', id: 'sdbWorks', 'data-no-persist': '', 'data-no-abbr': '' }, dlg);
  function shut() {
    ov.remove(); open = null;
    if (!document.querySelector('.sdb-overlay:not([hidden])')) document.body.classList.remove('sdb-modal-open');
    if (back && document.body.contains(back)) back.focus({ preventScroll: true });
  }
  open = shut;
  ov.addEventListener('mousedown', e => { if (e.target === ov) shut(); });
  ov.addEventListener('keydown', e => {
    e.stopPropagation();   // (the drawing's own keys wait)
    if (e.key === 'Escape') { e.preventDefault(); shut(); return; }
    if (e.key !== 'Tab') return;
    const f = [...dlg.querySelectorAll('button, input')], a = f[0], b = f[f.length - 1];
    if (e.shiftKey && document.activeElement === a) { e.preventDefault(); b.focus(); } else if (!e.shiftKey && document.activeElement === b) { e.preventDefault(); a.focus(); }
  });
  document.body.appendChild(ov);
  document.body.classList.add('sdb-modal-open');
  ok.focus({ preventScroll: true });
}
