/* What happens at a connection point that has all it is made for on it (connect.js crowd): the reader is
   asked. Change the connection takes off what is there and lands the new one; Keep both leaves the two,
   and Checks says so; Cancel leaves the design as it was. */

import { heldWords, takeAway } from '../conductors.js';
import { h } from './fields.js';

const up = s => s.charAt(0).toUpperCase() + s.slice(1);
let open = null;

/* full: what crowd() gave, or places of its own making: [{ p: { label }, on, why, slots, supply, only }].
   only: the two cannot stand together. go(edit): makes the connection; edit(d) first takes off what the
   reader gave up, null where both are kept. no(): put away without either. */
export function askSwap(app, full, go, no = null) {
  if (!full.length) { go(null); return; }
  if (open) open(false);
  const back = document.activeElement, picks = [];
  const at = full.map(c => {
    // (a point for one circuit is cleared; of more than one, the reader says which goes)
    const one = c.on.length === 1 || c.slots === 1 && !c.supply, names = c.on.map(e => up(heldWords(app.d, e)));
    let which = 0;
    picks.push(() => one ? c.on : [c.on[which]]);
    return h('div', { class: 'sdb-swap-pt' },
      h('div', { class: 'sdb-swap-t', text: c.p.label }),
      one ? h('ul', { class: 'sdb-swap-on' }, ...names.map(t => h('li', { text: t })))
        : h('label', { class: 'sdb-swap-pick' }, h('span', { text: 'To take off' }), h('select', { class: 'sel-sm', onchange: e => { which = +e.target.value; } }, ...names.map((t, i) => h('option', { value: String(i), text: t, selected: i === which || null })))),
      h('p', { class: 'field-sub', text: c.why }));
  });
  const both = !full.some(c => c.only);
  const done = (fn, keep) => { shut(); fn(); if (!keep && back && document.body.contains(back)) back.focus({ preventScroll: true }); };
  const swap = () => done(() => { const off = picks.flatMap(f => f()); go(d => { for (const e of off) takeAway(d, e); }); });
  const yes = h('button', { type: 'button', class: 'btn-primary btn-sm', text: 'Change the connection', onclick: swap });
  const dlg = h('div', { class: 'sdb-dlg sdb-swap', role: 'alertdialog', 'aria-modal': 'true', 'aria-labelledby': 'sdbSwapT', 'aria-describedby': 'sdbSwapD', tabindex: '-1' },
    h('h2', { id: 'sdbSwapT', text: full.length > 1 ? 'These points are in use' : 'This point is in use' }),
    h('div', { id: 'sdbSwapD' }, ...at,
      h('p', { class: 'sdb-swap-q', text: 'Change the connection takes off what is there.' + (both ? ' Keep both leaves it, and Checks lists it.' : '') })),
    h('div', { class: 'sdb-ask-foot' },
      h('button', { type: 'button', class: 'btn-secondary btn-sm', text: 'Cancel', onclick: () => done(() => { if (no) no(); }) }),
      both ? h('button', { type: 'button', class: 'btn-secondary btn-sm', text: 'Keep both', onclick: () => done(() => go(null)) }) : null, yes));
  const ov = h('div', { class: 'sdb-overlay sdb-swap-ov', 'data-no-persist': '', 'data-no-abbr': '' }, dlg);
  function shut() { ov.remove(); open = null; if (!document.querySelector('.sdb-overlay:not([hidden])')) document.body.classList.remove('sdb-modal-open'); }
  open = () => done(() => { if (no) no(); });
  ov.addEventListener('mousedown', e => { if (e.target === ov) open(); });
  ov.addEventListener('keydown', e => {
    e.stopPropagation();
    if (e.key === 'Escape') { e.preventDefault(); open(); return; }
    if (e.key !== 'Tab') return;
    const f = [...dlg.querySelectorAll('button, select')], a = f[0], b = f[f.length - 1];
    if (e.shiftKey && document.activeElement === a) { e.preventDefault(); b.focus(); } else if (!e.shiftKey && document.activeElement === b) { e.preventDefault(); a.focus(); }
  });
  document.body.appendChild(ov);
  document.body.classList.add('sdb-modal-open');
  yes.focus({ preventScroll: true });
}
