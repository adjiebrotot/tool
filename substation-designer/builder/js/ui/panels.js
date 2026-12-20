/* The Checks and Schedule tabs. */

import { h } from './fields.js';
import { schedule } from '../schedule.js';
import { KIND_WORD } from '../cables.js';

const SEV = { error: ['Clearance or rule not met', '✕'], warn: ['Worth a look', '!'], info: ['Notes', 'i'] };

export function renderChecks(app, host) {
  host.innerHTML = '';
  const list = app.checks;
  const n = { error: 0, warn: 0, info: 0 };
  for (const c of list) n[c.sev]++;
  if (!app.d.yards.length) { host.appendChild(h('div', { class: 'sdb-empty', text: 'Nothing to check yet.' })); return n; }
  if (!n.error && !n.warn) host.appendChild(h('div', { class: 'sdb-chk-none', text: 'Every clearance and rule checked here is met.' }));
  for (const sev of ['error', 'warn', 'info']) {
    const items = list.filter(c => c.sev === sev);
    if (!items.length) continue;
    host.appendChild(h('div', { class: 'sdb-chk-head sdb-lv-' + sev }, SEV[sev][0], h('span', { class: 'sdb-badge', text: String(items.length) })));
    const box = h('div', { class: 'sdb-chk-list' });
    for (const c of items) {
      const body = h('span', { class: 'sdb-chk-body' }, h('span', { class: 'sdb-chk-title', text: c.title }), c.text ? h('span', { class: 'sdb-chk-text', text: c.text }) : null, c.ref ? h('span', { class: 'sdb-chk-ref', text: c.ref }) : null);
      const ico = h('span', { class: 'sdb-chk-ico', 'aria-hidden': 'true', text: SEV[sev][1] });
      box.appendChild(c.o ? h('button', { type: 'button', class: 'sdb-chk sdb-lv-' + sev, title: 'Show it on the drawing', onclick: () => app.select(c.o, { reveal: true }) }, ico, body)
        : h('div', { class: 'sdb-chk sdb-lv-' + sev }, ico, body));
    }
    host.appendChild(box);
  }
  host.appendChild(h('p', { class: 'sdb-chk-basis', text: 'Checked against IEC 61936-1 (minimum clearances N, heights H, fence distances E, transformer separation and oil containment) and IEEE 998 for shielding, on the drawing as it stands. A concept check: the detailed design still needs its own.' }));
  return n;
}

export function renderSchedule(app, host, onCSV) {
  host.innerHTML = '';
  const rows = schedule(app.S, app.d);
  if (!rows.length) { host.appendChild(h('div', { class: 'sdb-empty', text: 'Nothing to list yet.' })); return; }
  const csv = h('button', { type: 'button', class: 'btn-secondary', text: '⬇ CSV', title: 'Download the schedule as a spreadsheet file', onclick: onCSV });
  csv.style.cssText = 'padding:6px 12px;font-size:.82rem';
  host.appendChild(h('div', { class: 'sdb-sched-bar' }, h('span', { class: 'sdb-muted', text: 'Quantities from the drawing, for a concept estimate.' }), csv));
  const t = h('table', { class: 'sdb-sched-table' });
  t.appendChild(h('thead', null, h('tr', null, h('th', { text: 'Item' }), h('th', { text: 'Qty', style: 'text-align:right' }), h('th', { text: 'Unit' }))));
  const tb = h('tbody');
  let grp = '';
  for (const r of rows) {
    if (r.group !== grp) { grp = r.group; tb.appendChild(h('tr', { class: 'grp' }, h('td', { colspan: '3', text: grp }))); }
    // Item and what it is rated for, then its tags as the drawings carry them (=A01-Q0, =A02-Q0 …)
    const tags = r.desig && r.desig.length > 70 ? r.desig.slice(0, r.desig.lastIndexOf(',', 70)) + ' … +' + (r.desig.split(',').length - r.desig.slice(0, r.desig.lastIndexOf(',', 70)).split(',').length) : r.desig;
    const item = h('td', null, h('div', { text: r.item }), r.spec ? h('div', { class: 'spec', text: r.spec }) : null, tags ? h('div', { class: 'spec', text: tags, title: r.desig }) : null);
    tb.appendChild(h('tr', null, item, h('td', { class: 'n', text: typeof r.qty === 'number' ? (Number.isInteger(r.qty) ? String(r.qty) : r.qty.toFixed(1)) : r.qty }), h('td', { text: r.unit })));
  }
  t.appendChild(tb);
  host.appendChild(t);
  // The cables routed along the trenches (cables.js): from, to, how many, how far, which trenches
  const C = app.S && app.S.cables;
  if (C && C.list.length) {
    const ct = h('table', { class: 'sdb-sched-table' });
    ct.appendChild(h('thead', null, h('tr', null, h('th', { text: 'Cable route' }), h('th', { text: 'Qty', style: 'text-align:right' }), h('th', { text: 'Length' }))));
    const cb = h('tbody');
    cb.appendChild(h('tr', { class: 'grp' }, h('td', { colspan: '3', text: 'Cables, routed along the trenches' })));
    const name = id => (app.d.items.find(i => i.id === id) || {}).desig || '';
    for (const c of C.list) {
      const via = [...new Set(c.via.map(name).filter(Boolean))].join(', ');
      const item = h('td', null, h('div', { text: c.drawn ? c.from.name + ', drawn' : c.from.name + ' to ' + c.to.name }), h('div', { class: 'spec', text: (KIND_WORD[c.kind] || c.kind) + ', ' + c.why.toLowerCase() }), h('div', { class: 'spec', text: c.ok ? (via ? 'In ' + via : 'Direct buried') : 'No trench to run in' }));
      cb.appendChild(h('tr', c.ok ? null : { class: 'sdb-sched-miss' }, item, h('td', { class: 'n', text: String(c.n) }), h('td', { text: c.len != null ? c.len + ' m' : '–' })));
    }
    ct.appendChild(cb);
    host.appendChild(ct);
  }
}
