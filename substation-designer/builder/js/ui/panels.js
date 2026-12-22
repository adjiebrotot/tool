/* The Checks and Schedule tabs. */

import { h } from './fields.js';
import { schedule } from '../schedule.js';
import { KIND_WORD } from '../cables.js';
import { today } from '../model.js';
import { fixesOf } from '../fixes.js';
import { isOpen, alike, reasonFor, accept, reopen, deviations } from '../findings.js';

const SEV = { error: ['Clearance or rule not met', '✕'], warn: ['Worth a look', '!'], info: ['Notes', 'i'] };
const WHY = [['Existing, as built', 'Existing installation, kept as built.'], ['Owner\'s standard', 'Allowed by the owner\'s own standard.'], ['Maker confirms', 'Confirmed by the manufacturer for this arrangement.'], ['Temporary', 'Temporary, until the next stage is built.'], ['Access controlled', 'Access is kept out by an operating procedure.']];

// The finding whose reason is being typed (its key, or EX for all about existing plant), and what
// is typed so far, kept while the panel is drawn again
const EX = '*existing';
let form = null;

/* The Checks tab: what is still open by how much it matters, then the findings accepted with their
   reasons, then those about plant to be removed. Gives how many are open of each kind. */
export function renderChecks(app, host) {
  host.innerHTML = '';
  const list = app.found(), n = { error: 0, warn: 0, info: 0 };
  for (const c of list) if (c.sev === 'info' || isOpen(c)) n[c.sev]++;
  if (!app.d.yards.length && !app.d.items.length) { host.appendChild(h('div', { class: 'sdb-empty', text: 'Nothing to check yet.' })); return n; }
  const again = () => renderChecks(app, host);
  const D = deviations(app.d, list), gone = list.filter(c => c.gone);
  if (!n.error && !n.warn) host.appendChild(h('div', { class: 'sdb-chk-none', text: D.list.length ? 'Nothing left open. The deviations accepted are below.' : 'Every clearance and rule checked here is met.' }));
  const onEx = list.filter(c => isOpen(c) && reasonFor(c, app.d));
  if (onEx.length > 1) host.appendChild(form && form.key === EX ? acceptForm(app, onEx[0], onEx, again)
    : h('div', { class: 'sdb-chk-bar' }, h('span', { text: onEx.length + ' findings are about existing plant alone.' }), h('button', { type: 'button', class: 'btn-secondary', text: 'Accept them all', onclick: () => { form = { key: EX }; again(); } })));
  const card = (c, sev, foot) => {
    const body = h('span', { class: 'sdb-chk-body' }, h('span', { class: 'sdb-chk-title', text: c.title }), c.text ? h('span', { class: 'sdb-chk-text', text: c.text }) : null, c.ref ? h('span', { class: 'sdb-chk-ref', text: c.ref }) : null);
    const ico = h('span', { class: 'sdb-chk-ico', 'aria-hidden': 'true', text: SEV[sev][1] });
    const main = c.o ? h('button', { type: 'button', class: 'sdb-chk-main', title: 'Show it on the drawing', onclick: () => app.select(c.o, { reveal: true }) }, ico, body) : h('div', { class: 'sdb-chk-main' }, ico, body);
    return h('div', { class: 'sdb-chk sdb-lv-' + sev, 'data-key': c.key }, main, foot);
  };
  const headOf = (cls, text, count) => h('div', { class: 'sdb-chk-head ' + cls }, text, h('span', { class: 'sdb-badge', text: String(count) }));
  const section = sev => {
    const items = list.filter(c => c.sev === sev && (sev === 'info' || isOpen(c)));
    if (!items.length) return;
    host.appendChild(headOf('sdb-lv-' + sev, SEV[sev][0], items.length));
    const box = h('div', { class: 'sdb-chk-list' });
    for (const c of items) {
      const foot = sev === 'info' ? null : form && form.key === c.key ? acceptForm(app, c, null, again)
        : h('div', { class: 'sdb-chk-acts' }, ...fixes(app, c), h('button', { type: 'button', class: 'sdb-link', text: 'Accept with a reason', title: 'Keep it as it is: it goes on the deviation list printed on the drawing', onclick: () => { form = { key: c.key }; again(); const f = host.querySelector('.sdb-acc textarea'); if (f) f.focus(); } }));
      box.appendChild(card(c, sev, foot));
    }
    host.appendChild(box);
  };
  section('error'); section('warn');
  if (D.list.length || D.stale.length) {
    host.appendChild(headOf('sdb-lv-acc', 'Accepted deviations', D.list.length));
    const box = h('div', { class: 'sdb-chk-list' });
    for (const g of D.list) {
      const c = g.found[0], keys = g.found.map(x => x.key);
      const places = g.found.length > 1 ? h('span', { class: 'sdb-chk-places' }, ...g.found.map(x => h('button', { type: 'button', class: 'sdb-link', text: x.o ? app.nameOf(x.o) : x.title, onclick: () => app.select(x.o, { reveal: true }) }))) : null;
      box.appendChild(h('div', { class: 'sdb-chk sdb-lv-acc' },
        h(c.o ? 'button' : 'div', { type: c.o ? 'button' : null, class: 'sdb-chk-main', onclick: c.o ? () => app.select(c.o, { reveal: true }) : null }, h('span', { class: 'sdb-chk-no', text: g.no }),
          h('span', { class: 'sdb-chk-body' }, h('span', { class: 'sdb-chk-title', text: g.title }), g.found.length === 1 ? h('span', { class: 'sdb-chk-text', text: c.text }) : null,
            h('span', { class: 'sdb-chk-why', text: g.why }), h('span', { class: 'sdb-chk-ref', text: [g.by, g.date].filter(Boolean).join(', ') }))),
        places,
        g.changed ? h('div', { class: 'sdb-chk-acts' }, h('span', { class: 'sdb-chk-changed', text: 'It reads differently now than when it was accepted.' }),
          h('button', { type: 'button', class: 'sdb-link', text: 'Accept as it is now', onclick: () => app.commit('Accept ' + g.no + ' again', d => { accept(d, g.found, g.why, g.by, today()); }, NOTE) })) : null,
        h('div', { class: 'sdb-chk-acts' }, h('button', { type: 'button', class: 'sdb-link', text: 'Open again', title: 'Take the reason back: it counts as a finding again', onclick: () => app.commit('Open ' + g.no + ' again', d => { reopen(d, keys); }, NOTE) }))));
    }
    if (D.stale.length) box.appendChild(h('div', { class: 'sdb-chk-bar' }, h('span', { text: D.stale.length + ' accepted ' + (D.stale.length === 1 ? 'finding is' : 'findings are') + ' no longer found: ' + D.stale.slice(0, 3).map(a => a.title).join('; ') + (D.stale.length > 3 ? '…' : '.') }),
      h('button', { type: 'button', class: 'btn-secondary', text: 'Drop', title: 'Forget the reasons of findings that are gone', onclick: () => app.commit('Drop reasons no longer needed', d => { reopen(d, D.stale.map(a => a.key)); }, NOTE) })));
    host.appendChild(box);
  }
  if (gone.length) {
    const box = h('details', { class: 'sdb-chk-gone' }, h('summary', null, headOf('', 'About plant to be removed', gone.length)));
    const l = h('div', { class: 'sdb-chk-list' });
    for (const c of gone) l.appendChild(card(c, 'info', null));
    box.appendChild(l); host.appendChild(box);
  }
  section('info');
  host.appendChild(h('p', { class: 'sdb-chk-basis', text: 'Checked against IEC 61936-1 (minimum clearances N, heights H, fence distances E, transformer separation and oil containment) and IEEE 998 for shielding, on the drawing as it stands. A concept check: the detailed design still needs its own.' }));
  return n;
}
// What puts it right in one step (fixes.js), each a button
function fixes(app, c) {
  let list = [];
  try { list = fixesOf(app.S, app.d, c); } catch (e) { console.error(e); }
  return list.map(f => h('button', { type: 'button', class: 'sdb-fix', text: f.label, title: f.title || f.label, onclick: () => { const id = app.commit(f.label, d => f.run(d), { place: true, grow: true }); if (typeof id === 'string') app.select(id, { reveal: true, tab: false }); } }));
}
// A change to the findings' record alone: nothing on the ground moves for it
const NOTE = { record: true };

/* The reason, who accepts it, and whether the others of the same rule go with it. set: these
   findings and no choice (all about existing plant). */
function acceptForm(app, c, set, again) {
  const others = set ? [] : alike(app.found(), c), last = (app.d.accept || []).slice(-1)[0], m = app.d.meta;
  if (form.why == null) form.why = reasonFor(c, app.d);
  if (form.by == null) form.by = last ? last.by : m.checked || m.designed || m.drawn || '';
  const why = h('textarea', { class: 'txt-input', rows: '2', maxlength: '500', 'aria-label': 'Reason', placeholder: 'Why it is acceptable here' });
  why.value = form.why;
  const by = h('input', { type: 'text', class: 'txt-input', maxlength: '80', 'aria-label': 'Accepted by', placeholder: 'Accepted by' });
  by.value = form.by;
  const all = others.length ? h('input', { type: 'checkbox' }) : null;
  if (all) all.checked = !!form.all;
  const go = h('button', { type: 'button', class: 'btn-primary', text: set ? 'Accept all ' + set.length : 'Accept', onclick: () => {
    const t = why.value.trim();
    if (!t) { why.focus(); why.classList.add('is-bad'); return; }
    const L = set || (all && all.checked ? [c, ...others] : [c]), who = by.value.trim();
    form = null;
    app.commit('Accept ' + (L.length > 1 ? L.length + ' findings' : 'a finding'), d => { accept(d, L, t, who, today()); }, NOTE);
  } });
  const sync = () => { form.why = why.value; form.by = by.value; form.all = all ? all.checked : false; go.disabled = !why.value.trim(); };
  for (const e of [why, by]) e.addEventListener('input', sync);
  if (all) all.addEventListener('change', sync);
  go.disabled = !form.why.trim();
  const box = h('div', { class: 'sdb-acc' }, set ? h('div', { class: 'sdb-chk-title', text: 'Accept ' + set.length + ' findings about existing plant' }) : null, why,
    h('div', { class: 'sdb-acc-why' }, ...WHY.map(([w, t]) => h('button', { type: 'button', class: 'sdb-chip', text: w, title: t, onclick: () => { why.value = t; sync(); why.focus(); } }))),
    by, all ? h('label', { class: 'sdb-acc-all' }, all, 'The ' + others.length + ' other' + (others.length > 1 ? 's' : '') + ' like it too') : null,
    h('div', { class: 'sdb-acc-go' }, go, h('button', { type: 'button', class: 'btn-secondary', text: 'Cancel', onclick: () => { form = null; again(); } })));
  box.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); form = null; again(); } });
  return box;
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
    const item = h('td', null, h('div', { text: r.item + (r.status && r.status !== 'New' ? ', ' + r.status.toLowerCase() : '') }), r.spec ? h('div', { class: 'spec', text: r.spec }) : null, tags ? h('div', { class: 'spec', text: tags, title: r.desig }) : null);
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
