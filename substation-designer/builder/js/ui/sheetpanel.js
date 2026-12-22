/* The Sheets tab: the title block, the drawing style, every sheet of the set, the revisions, the
   notes and the backgrounds under the plan. And in Properties, what the designer drew: a mark
   (marks.js), a section line (sheetset.js), a background (underlay.js). */

import { MARKS, SYMBOLS, FILLS, symbolsFor, measure, isModelView } from '../marks.js';
import { NOTE_ON, revsOf, nextRev, shiftGrid } from '../sheetset.js';
import { allSheets, sheetOf, sheetBase, stdNotes, viewShapes, cutLetter } from '../sheet.js';
import { styleOf, styleName, sheetLabel, scaleText, len, dateText } from '../drawstyle.js';
import { findAny, gridOf, today } from '../model.js';
import { asset } from '../underlay.js';
import { h, num, text, select, toggle, group, two, iconBtn } from './fields.js';
import { penRow, markIcon, symbolIcon } from './drawpanel.js';

const R2 = v => Math.round(v * 100) / 100, R3 = v => Math.round(v * 1000) / 1000;
const STY = { style: true };

export function createSheetPanel(app, host) {
  let openRev = -1, openSheet = '';
  const change = (what, fn, o = {}) => app.commit(what, fn, Object.assign({ style: true, keepPanel: true }, o));
  const list = (...rows) => h('div', { class: 'sdb-list' }, ...rows);
  const add = (label, fn) => h('button', { type: 'button', class: 'sdb-add', text: label, onclick: fn });
  function area(label, value, onChange) {
    const t = h('textarea', { class: 'txt-input', rows: '2', maxlength: '1000', 'aria-label': label });
    t.value = value;
    t.addEventListener('change', () => onChange(t.value));
    return t;
  }

  function titleBlock() {
    const m = app.d.meta, f = (k, label, o = {}) => text(Object.assign({ label, value: m[k], onChange: v => change('Change ' + label.toLowerCase(), d => { d.meta[k] = v; }) }, o));
    return group('Title block', f('title', 'Title'), two(f('project', 'Project'), f('client', 'Client')),
      two(f('site', 'Site or location'), f('dwg', 'Drawing number', { tip: 'Sheets take it with a suffix: -01 the plan, -101 on the sections, -201 on the side elevations, -301 on the section lines.' })),
      two(f('designed', 'Designed'), f('drawn', 'Drawn')), two(f('checked', 'Checked'), f('approved', 'Approved')), two(f('date', 'Date of issue', { type: 'date' }), f('status', 'Status')));
  }
  function styleBtn() {
    const w = app.d.draw, dst = styleOf(app.d);
    const words = (w.sheet === 'auto' ? 'Auto sheet' : sheetLabel(w.sheet)) + ', ' + (w.scale > 0 ? scaleText(w.scale, dst) : 'auto scale') + (w.sheetOn === false ? ', no frame' : '');
    return group('Drawing style', h('button', { type: 'button', class: 'btn-secondary sdb-ds-open', title: 'The standard, language, units, lettering, colours and what the sheets show', onclick: () => app.openDrawStyle() },
      h('span', { class: 'sdb-ds-open-thumb', html: app.drawStyle ? app.drawStyle.specimen(dst) : '' }),
      h('span', { class: 'sdb-ds-open-text' }, h('span', { class: 'sdb-ds-open-name', text: styleName(w) }), h('span', { class: 'sdb-ds-open-sub', text: words })),
      h('span', { class: 'sdb-ds-open-go', text: 'Edit' })));
  }
  const showView = v => { if (v === 'plan' || v === 'sld') app.setView(v); else app.showSection(v); };
  const here = () => app.view === '3d' ? 'plan' : app.stage.viewId();

  function sheets() {
    const d = app.d, out = [], cur = here();
    for (const v of allSheets(app.S, d)) {
      const s = sheetOf(app.S, d, v), own = (d.sheets || {})[v] || {}, off = !!own.off;
      const set = (what, fn) => change(what, dd => { const all = dd.sheets = dd.sheets || {}, o = all[v] = all[v] || {}; fn(o); for (const k of Object.keys(o)) if (!o[k]) delete o[k]; if (!Object.keys(o).length) delete all[v]; if (!Object.keys(all).length) delete dd.sheets; }, { keepPanel: false });
      out.push(h('div', { class: 'sdb-row' + (v === cur ? ' is-on' : '') + (off ? ' is-off' : '') },
        h('button', { type: 'button', class: 'sdb-row-main', title: 'Show ' + s.name, onclick: () => showView(v) }, h('span', { class: 'sdb-row-x', text: s.no }), h('span', { class: 'sdb-row-name', text: s.name.replace(/^Section (?=\S+, )/, '') })),
        iconBtn('edit', openSheet === v ? 'Close' : 'Number and name of this sheet', () => { openSheet = openSheet === v ? '' : v; render(); })));
      if (openSheet === v) {
        const b = sheetBase(app.S, d, v);
        out.push(h('div', { class: 'sdb-row-form' }, two(text({ label: 'Number', value: own.no || '', placeholder: b.no, max: 40, onChange: x => set('Change a sheet number', o => { o.no = x.trim(); }) }), text({ label: 'Name', value: own.name || '', placeholder: b.name, onChange: x => set('Change a sheet name', o => { o.name = x.trim(); }) })),
          toggle({ label: 'In the drawing set', value: !off, tip: 'A sheet left out is not counted, and not listed under reference drawings. It can still be opened and exported.', onChange: x => set(x ? 'Put a sheet in the set' : 'Leave a sheet out of the set', o => { o.off = !x; }) })));
      }
    }
    return group('Sheets', list(...out), add('+ Draw a section line', () => app.draw('cut')));
  }

  function revisions() {
    const d = app.d, L = d.revs || [], out = [], st = styleOf(d);
    L.forEach((r, i) => {
      out.push(h('div', { class: 'sdb-row' + (openRev === i ? ' is-on' : '') },
        h('button', { type: 'button', class: 'sdb-row-main', title: 'Edit this revision', onclick: () => { openRev = openRev === i ? -1 : i; render(); } }, h('span', { class: 'sdb-row-name', text: r.r || '–' }), h('span', { class: 'sdb-row-sub', text: [r.date ? dateText(r.date, st) : '', r.s].filter(Boolean).join(', ') })),
        iconBtn('trash', 'Delete revision ' + r.r, () => { openRev = -1; change('Delete revision ' + r.r, dd => { dd.revs.splice(i, 1); if (!dd.revs.length) delete dd.revs; }, { keepPanel: false }); })));
      if (openRev === i) {
        const f = (k, label, o = {}) => text(Object.assign({ label, value: r[k], onChange: v => { change('Change revision ' + r.r, dd => { dd.revs[i][k] = v; }); } }, o));
        out.push(h('div', { class: 'sdb-row-form' }, two(f('r', 'Revision', { max: 8 }), f('date', 'Date', { type: 'date' })), f('s', 'What changed', { max: 200, spell: true }), h('div', { class: 'sdb-two is-three' }, f('drn', 'Drawn', { max: 40 }), f('chk', 'Checked', { max: 40 }), f('app', 'Approved', { max: 40 }))));
      }
    });
    if (!L.length) { const r = revsOf(d)[0]; out.push(h('div', { class: 'sdb-empty', text: 'Revision ' + r.r + ' is made from the title block. Add one to write your own.' })); }
    return group('Revisions', list(...out), add('+ Add a revision', () => {
      const had = d.revs && d.revs.length ? d.revs[d.revs.length - 1].r : '';
      change('Add a revision', dd => { (dd.revs = dd.revs || []).push({ r: had ? nextRev(had) : 'A', date: today(), s: had ? '' : 'First issue', drn: dd.meta.drawn || '', chk: dd.meta.checked || '', app: dd.meta.approved || '' }); });
      openRev = (app.d.revs || []).length - 1; render();
    }));
  }

  function notes() {
    const d = app.d, L = d.notes || [], v = here(), out = [];
    const on = NOTE_ON.concat(allSheets(app.S, d).filter(x => x.includes(':')).map(x => [x, sheetOf(app.S, d, x).name]));
    L.forEach((n, i) => out.push(h('div', { class: 'sdb-note' }, area('Note ' + (i + 1), n.s, s => change(s.trim() ? 'Change a note' : 'Delete a note', dd => { if (s.trim()) dd.notes[i].s = s.trim(); else { dd.notes.splice(i, 1); if (!dd.notes.length) delete dd.notes; } }, { keepPanel: !!s.trim() })),
      h('div', { class: 'sdb-note-foot' }, select({ label: 'On', value: n.on || '', opts: on, onChange: x => change('Change where a note prints', dd => { dd.notes[i].on = x; }) }),
        i ? h('button', { type: 'button', class: 'btn-bare', title: 'Move this note up', 'aria-label': 'Move this note up', text: '↑', onclick: () => change('Move a note', dd => { dd.notes.splice(i - 1, 0, dd.notes.splice(i, 1)[0]); }, { keepPanel: false }) }) : null,
        iconBtn('trash', 'Delete this note', () => change('Delete a note', dd => { dd.notes.splice(i, 1); if (!dd.notes.length) delete dd.notes; }, { keepPanel: false }))))));
    const V = v === 'sld' ? { kind: 'sld' } : v === 'dev' ? { kind: 'dev' } : viewShapes(app.S, v, d), off = new Set(d.noteOff || []), seen = new Set(), std = [];
    for (const [k, s] of stdNotes(app.S, d, V)) {
      if (seen.has(k)) continue;
      seen.add(k);
      std.push(h('label', { class: 'sdb-stdnote' }, (() => { const c = h('input', { type: 'checkbox' }); c.checked = !off.has(k); c.addEventListener('change', () => change(c.checked ? 'Print a standard note' : 'Leave out a standard note', dd => { const o = new Set(dd.noteOff || []); if (c.checked) o.delete(k); else o.add(k); if (o.size) dd.noteOff = [...o]; else delete dd.noteOff; })); return c; })(), h('span', { text: s })));
    }
    return group('Notes', ...out, add('+ Add a note', () => { change('Add a note', dd => { (dd.notes = dd.notes || []).push({ s: 'New note', on: '' }); }, { keepPanel: false }); const t = [...host.querySelectorAll('.sdb-note textarea')].pop(); if (t) { t.focus(); t.select(); } }),
      std.length ? h('details', { class: 'sdb-std-notes' }, h('summary', { text: 'Standard notes on this sheet' }), ...std) : null);
  }

  function backgrounds() {
    const L = app.d.under || [];
    return group('Backgrounds', L.length ? list(...L.map(u => h('div', { class: 'sdb-row' + (u.hide ? ' is-off' : '') }, h('button', { type: 'button', class: 'sdb-row-main', onclick: () => { app.setView('plan'); app.select(u.id); app.showProps(); } }, h('span', { class: 'sdb-row-name', text: u.name }), h('span', { class: 'sdb-row-sub', text: (u.free ? 'unlocked, ' : 'locked, ') + R2(u.w * u.k) + ' × ' + R2(u.h * u.k) + ' m' })),
      iconBtn('view', u.hide ? 'Show it' : 'Hide it', () => change(u.hide ? 'Show a background' : 'Hide a background', d => { const v = d.under.find(x => x.id === u.id); if (v.hide) delete v.hide; else v.hide = true; }, { keepPanel: false }))))) : h('p', { class: 'field-sub', text: 'A survey drawing or a picture under the plan: DXF, PDF, PNG, JPG or SVG.' }),
    add('+ Add a background', () => app.pickBackdrop()));
  }

  function render() {
    const p = host.closest('.sdb-panels'), top = p ? p.scrollTop : 0;
    host.className = 'sdb-inspector sdb-insp';
    host.innerHTML = '';
    host.append(sheets(), revisions(), notes(), backgrounds(), titleBlock(), styleBtn());
    if (p) p.scrollTop = top;
  }
  return { render };
}

/* ---- Properties of what is drawn. kit: the inspector's own pieces { head, crumbs, btn, actions, delBtn } ---- */
export function draftPanel(app, f, kit) {
  return f.kind === 'mark' ? markPanel(app, f.mark, kit) : f.kind === 'cut' ? cutPanel(app, f.cut, kit) : underPanel(app, f.under, kit);
}
const areaField = (label, value, onChange) => { const t = h('textarea', { class: 'txt-input', rows: '3', maxlength: '2000', 'aria-label': label }); t.value = value || ''; t.addEventListener('change', () => onChange(t.value)); return h('div', { class: 'field-row' }, h('div', { class: 'sdb-lab' }, h('span', { class: 'field-label', text: label })), t); };

function markPanel(app, m, kit) {
  const K = MARKS[m.k], Y = m.k === 'sym' ? SYMBOLS[m.sym] : null, wrap = h('div'), id = m.id;
  const edit = (what, fn) => app.commit(what, d => { const q = findAny(d, id); if (q) fn(q.mark); }, STY);
  const set = (what, k, dflt) => v => edit(what, q => { if (v == null || v === dflt || v === '') delete q[k]; else q[k] = v; });
  const shapes = app.stage.map && app.stage.viewId() === m.v && app.stage.map.marks ? app.stage.map.marks.shapes : null;
  let val = '';
  if (shapes) {
    const v = measure(app.S, app.d, shapes, m), st = styleOf(app.d);
    if (m.k === 'dim') val = len(v, st) + (st.units === 'imperial' ? '' : st.dimu === 'mm' ? ' mm' : ' m'); else if (m.k === 'ang') val = v.toFixed(1) + '°'; else if (m.k === 'lvl') val = v.toFixed(3) + ' m above ground'; else if (m.k === 'xy') val = 'E ' + v[0].toFixed(3) + ', N ' + v[1].toFixed(3);
    else if (m.k === 'line' && isModelView(m.v)) val = v.toFixed(2) + ' m long';
  }
  wrap.appendChild(kit.crumbs([]));
  wrap.appendChild(kit.head(null, 'site', Y ? Y.name : K.name, sheetOf(app.S, app.d, m.v).name, K.grp === 'dim' && m.k !== 'lead' ? 'Its figure is measured from the drawing, so it cannot disagree with it. ' + (m.p.some(q => q[2]) ? 'It follows what it is taken to.' : 'Drag a point onto a corner to have it follow the plant.') : 'A drafting mark: it is no part of the design, and nothing is checked against it.', Y ? symbolIcon(m.sym) : markIcon(m.k)));
  const words = [];
  if (K.words) words.push(areaField('Words', m.s, v => { if (v.trim()) edit('Change the words', q => { q.s = v; }); }));
  else if (K.grp === 'dim') words.push(text({ label: 'Words after the figure', value: m.s || '', placeholder: 'e.g. min', onChange: set('Change the words', 's', '') }));
  else if (m.k === 'cloud' || (Y && Y.words)) words.push(text({ label: m.k === 'cloud' ? 'Revision' : 'In the symbol', value: m.s || '', placeholder: Y ? Y.words : '', max: 12, onChange: set('Change the words', 's', '') }));
  if (val) words.unshift(h('div', { class: 'sdb-measure' }, h('span', { text: 'Measured' }), h('b', { text: val })));
  if (m.k === 'dim') words.push(select({ label: 'Measured', value: m.m || '', opts: [['', 'From point to point'], ['h', 'Horizontally'], ['v', 'Vertically']], onChange: v => edit('Change a dimension', q => { if (v) q.m = v; else delete q.m; }) }));
  if (words.length) wrap.appendChild(group('What it says', ...words));
  const look = [];
  if (m.k === 'sym') {
    look.push(select({ label: 'Symbol', value: m.sym, opts: symbolsFor(m.v).map(k => [k, SYMBOLS[k].name]), onChange: v => edit('Change the symbol', q => { q.sym = v; delete q.size; }) }));
    look.push(two(num({ label: Y.m ? 'Size, to scale' : 'Size on paper', unit: Y.m ? 'm' : 'mm', value: m.size || Y.m || Y.mm, min: Y.m ? 0.2 : 2, max: Y.m ? 60 : 100, step: Y.m ? 0.1 : 1, onChange: set('Size the symbol', 'size') }), num({ label: 'Turned', unit: '°', value: m.rot || 0, min: -360, max: 360, step: 15, onChange: v => edit('Turn the symbol', q => { q.rot = v || 0; if (!q.rot) delete q.rot; }) })));
  }
  if (m.k === 'text') look.push(two(select({ label: 'Lettering', value: m.h || 'note', opts: [['note', 'As the notes'], ['head', 'As a heading'], ['title', 'As a title']], onChange: set('Change the lettering', 'h', 'note') }), select({ label: 'Aligned', value: m.al || 'start', opts: [['start', 'Left'], ['middle', 'Centre'], ['end', 'Right']], onChange: set('Align the words', 'al', 'start') })), num({ label: 'Turned', unit: '°', value: m.rot || 0, min: -360, max: 360, step: 15, onChange: v => edit('Turn the words', q => { q.rot = v || 0; if (!q.rot) delete q.rot; }) }));
  if (m.k === 'text' || m.k === 'lead') look.push(toggle({ label: 'In a box', value: !!m.box, onChange: v => edit(v ? 'Box the words' : 'Take the box off', q => { if (v) q.box = true; else delete q.box; }) }));
  if (m.k === 'line') { if (m.p.length > 2) look.push(toggle({ label: 'Closed', value: !!m.close, onChange: v => edit(v ? 'Close the line' : 'Open the line', q => { if (v) q.close = true; else delete q.close; }) })); if (!m.close) look.push(select({ label: 'Arrowheads', value: String(m.ar || 0), opts: [['0', 'None'], ['1', 'At its end'], ['2', 'At both ends']], onChange: v => edit('Change the arrowheads', q => { if (+v) q.ar = +v; else delete q.ar; }) })); }
  if (['rect', 'circ', 'cloud'].includes(m.k) || (m.k === 'line' && m.close)) look.push(select({ label: 'Filled', value: m.fill || '', opts: FILLS, onChange: set('Fill it', 'fill', '') }));
  look.push(penRow(k => m[k], (k, v) => { app.stage.draft.pen[k] = v; edit('Change the pen', q => { if (!v || v === 'solid' || v === 'ink') delete q[k]; else q[k] = v; }); }));
  wrap.appendChild(group('How it is drawn', ...look));
  wrap.appendChild(kit.actions(kit.btn('Copy', () => app.duplicate(id), 'duplicate'), kit.btn('To the front', () => app.commit('Bring to the front', d => { const i = d.marks.findIndex(q => q.id === id); d.marks.push(d.marks.splice(i, 1)[0]); }, STY)), kit.delBtn('Delete', id)));
  return wrap;
}

function cutPanel(app, c, kit) {
  const wrap = h('div'), id = c.id, L = cutLetter(app.S, app.d, id);
  const edit = (what, fn) => app.commit(what, d => { const q = findAny(d, id); if (q) fn(q.cut); }, STY);
  const en = (k, i, label) => num({ label, unit: 'm', value: c[k][i], step: 0.5, onChange: v => { if (v != null) edit('Move the section line', q => { q[k][i] = R2(v); }); } });
  wrap.append(kit.crumbs([]), kit.head(null, 'site', 'Section ' + L + '–' + L, 'Section line, ' + Math.hypot(c.b[0] - c.a[0], c.b[1] - c.a[1]).toFixed(2) + ' m long', 'Drag its ends or the line itself on the plan. Double-click it to open the section.', markIcon('cut')),
    group('Section', text({ label: 'Name', value: c.name || '', placeholder: 'e.g. through the busbars', max: 80, onChange: v => edit('Name the section', q => { if (v.trim()) q.name = v.trim(); else delete q.name; }) }),
      num({ label: 'Sees as far as', unit: 'm', value: c.depth || 0, min: 0, max: 2000, step: 1, tip: 'How far beyond the line things are drawn. 0 draws all there is.', onChange: v => edit('Change how far the section sees', q => { q.depth = v || 0; }) }),
      two(en('a', 0, 'Start, E'), en('a', 1, 'Start, N')), two(en('b', 0, 'End, E'), en('b', 1, 'End, N'))),
    kit.actions(kit.btn('Open it', () => app.showSection('cut:' + id), 'view'), kit.btn('Look the other way', () => edit('Turn the section round', q => { q.side = -q.side; })), kit.delBtn('Delete', id)));
  return wrap;
}

function underPanel(app, u, kit) {
  const wrap = h('div'), id = u.id;
  const edit = (what, fn, o) => app.commit(what, d => { const q = findAny(d, id); if (q) fn(q.under, d); }, Object.assign({ style: true }, o));
  const own = u.cx != null, at = own && Math.abs(u.x - u.cx) < 0.01 && Math.abs(u.y - u.cy) < 0.01 && !u.rot;
  wrap.append(kit.crumbs([]), kit.head(null, 'site', u.name, u.kind === 'cad' ? 'Survey drawing, as lines' : 'Picture', 'It lies under the plan and is no part of the design. ' + (u.free ? 'Unlocked: drag it on the plan.' : 'Locked: a click goes through it.') + (asset(u.a) ? '' : ' Its picture was not kept in this browser: open the design from its file, or add it again.'), markIcon('rect')),
    group('Setting it out',
      h('div', { class: 'sdb-adds' }, h('button', { type: 'button', class: 'sdb-add', text: 'Scale from a known distance', onclick: () => app.draw('scale', { under: id }) }), h('button', { type: 'button', class: 'sdb-add', text: 'Set out by two points', onclick: () => app.draw('fit', { under: id }) }),
        own && !at ? h('button', { type: 'button', class: 'sdb-add', text: 'Put it at its own coordinates', onclick: () => edit('Put the background at its own coordinates', q => { q.x = q.cx; q.y = q.cy; q.rot = 0; }) }) : null,
        own && !at ? h('button', { type: 'button', class: 'sdb-add', text: 'Take the site grid from it', onclick: () => edit('Take the site grid from the survey', (q, d) => { const g = gridOf(d), dx = q.cx - q.x, dy = q.cy - q.y; shiftGrid(d, R3(g[0] + dx), R3(g[1] + dy), true); }, { style: false, record: true }) }) : null),
      two(num({ label: 'Corner, E', unit: 'm', value: R3(u.x), step: 0.5, onChange: v => edit('Move the background', q => { q.x = v || 0; }) }), num({ label: 'Corner, N', unit: 'm', value: R3(u.y), step: 0.5, onChange: v => edit('Move the background', q => { q.y = v || 0; }) })),
      two(num({ label: 'Width', unit: 'm', value: R3(u.w * u.k), min: 0.1, step: 1, tip: 'It keeps its shape: the depth follows the width.', onChange: v => { if (v) edit('Size the background', q => { q.k = v / q.w; }); } }), num({ label: 'Turned', unit: '°', value: R3(u.rot || 0), min: -360, max: 360, step: 1, onChange: v => edit('Turn the background', q => { q.rot = (((v || 0) % 360) + 360) % 360; }) })),
      u.mm ? num({ label: 'Scale printed on the page, 1 to', value: Math.round(u.k / u.mm * 1000), min: 1, max: 100000, step: 50, onChange: v => { if (v) edit('Scale the background', q => { q.k = q.mm * v / 1000; }); } }) : null),
    group('How it is drawn', num({ label: 'Strength', unit: '%', value: Math.round(u.op * 100), min: 5, max: 100, step: 5, onChange: v => edit('Change how strongly the background is drawn', q => { q.op = (v || 50) / 100; }) }),
      toggle({ label: 'Locked', value: !u.free, tip: 'Locked, a click or a drag goes through to the design over it.', onChange: v => edit(v ? 'Lock the background' : 'Unlock the background', q => { if (v) delete q.free; else q.free = true; }) }),
      toggle({ label: 'Shown', value: !u.hide, onChange: v => edit(v ? 'Show the background' : 'Hide the background', q => { if (v) delete q.hide; else q.hide = true; }) }),
      toggle({ label: 'On the printed sheet too', value: !u.noPrint, onChange: v => edit('Change what is printed', q => { if (v) delete q.noPrint; else q.noPrint = true; }) })),
    kit.actions(kit.delBtn('Delete', id)));
  return wrap;
}
