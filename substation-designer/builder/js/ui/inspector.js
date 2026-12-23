/* Properties: what is selected, as fields. Nothing selected shows the design (title block, site,
   drawing, switchyards); a switchyard, busbar, bay, piece of equipment or item shows its own.
   Every parameter of a component shows its default, worked out from the voltage class; a typed
   value overrides it for that one component, and ↺ puts the default back. */

import { DEFS, BAY_KINDS, resolveParams } from '../library.js';
import { busTieOk, EQ_RULES } from '../rules.js';
import { classOf } from '../classes.js';
import { voltageFields, clearanceGroup, standardGroup, KVS } from './standard.js';
import { isIndoor, lineup, GEAR, gearText, partName, gearOf, roleOf } from '../indoor.js';
import { addEarthing, addResistor } from '../fixes.js';
import { SCHEMES, figs, bayFigs, findAny, thingOf, isEnd, isDiam, isFree, colOf, PLANT, gridOf, enText, bendsOf, bendRun } from '../model.js';
import { midFree, placeFree } from '../standalone.js';
import { shiftGrid } from '../sheetset.js';
import { draftPanel } from './sheetpanel.js';
import { pinOf, NEIGHBOURS } from '../pins.js';
import { ratingsOf } from '../classes.js';
import { h, num, text, select, toggle, group, fold, two, iconBtn, icon } from './fields.js';
import { endsOf, paramsOf } from '../net.js';
import { REVIEW, terminals } from '../interfaces.js';
import { glyph, catOf } from './icons.js';
import { groupWords } from '../group.js';
import { isOpen } from '../findings.js';
import { STATUS, statusOf } from '../status.js';
import { createWirePanel } from './wirepanel.js';
import { askSwap } from './swap.js';
import { crowdOf } from '../sldedit.js';
import { FULL as CABLE_FULL } from '../cables.js';
import { isPoly, area as plotArea } from '../plot.js';
import { fenceEdges, sideWords } from '../grips.js';
import { outlineWords } from '../outline.js';
import { txCabled, retermTx, retermLine, singleBus, yardBreaker, setBreakers, setScheme } from '../edit.js';

const R2 = v => Math.round(v * 100) / 100;
const R3 = v => Math.round(v * 1000) / 1000;
// What a switchboard panel takes (rules.js INDOOR_EQ)
const PANEL_PARTS = ['cb', 'ds', 'es', 'ct', 'vt', 'sa', 'cse'];
const DS_TYPES = [['cb', 'Centre break'], ['db', 'Double break'], ['vb', 'Vertical break'], ['pg', 'Pantograph (bus side)']];
const FIG = [
  ['W', 'Bay width', 'm', 'Centre to centre of two bays along the busbars.'],
  ['p', 'Phase spacing in a bay', 'm', 'Between phase centre lines of the bay equipment. Open blades need phase-to-phase clearance.'],
  ['pitch', 'Equipment pitch', 'm', 'The least spacing along a bay between two pieces of equipment.'],
  ['sup', 'Support height', 'm', 'Ground to the base of the insulators.'],
  ['ins', 'Post insulator height', 'm'],
  ['busZ', 'Busbar height', 'm'],
  ['spanZ', 'Span and gantry height', 'm', 'High-level spans and line-entry gantry beams.'],
  ['bp', 'Busbar phase spacing', 'm'],
  ['cond', 'Conductor diameter', 'm'],
  ['tube', 'Tubular busbar diameter', 'm'],
];

export function createInspector(app, host) {
  let scrollKeep = {}, figFor = '';

  const W = createWirePanel(app, { head, crumbs, btn, actions, delBtn, row, params, edit });

  function render() {
    const prevKey = host.dataset.key || '';
    if (app.tab() === 'props') scrollKeep[prevKey] = host.closest('.sdb-panels').scrollTop;
    host.innerHTML = '';
    host.className = 'sdb-inspector sdb-insp';
    const f = app.sel && app.sel !== 'site' ? findAny(app.d, app.sel) : null;
    let key = 'design';
    if (app.multi && app.multi.length > 1) {
      key = 'group:' + app.multi.join(',');
      host.appendChild(groupPanel(app.multi));
      host.dataset.key = key;
      return;
    }
    if (!f) host.appendChild(designPanel());
    else {
      key = f.kind + ':' + app.sel;
      if (f.kind === 'yard') host.appendChild(yardPanel(f.yard));
      else if (f.kind === 'bus') host.appendChild(busPanel(f.yard, f.bus));
      else if (f.kind === 'bay') host.appendChild(bayPanel(f.yard, f.bay));
      else if (f.kind === 'el') host.appendChild(elPanel(f.yard, f.bay, f.el));
      else if (f.kind === 'item') host.appendChild(itemPanel(f.item));
      else if (f.kind === 'wire') host.appendChild(W.wirePanel(f.wire));
      else if (f.kind === 'run') host.appendChild(W.runPanel(f));
      else host.appendChild(draftPanel(app, f, { head, crumbs, btn, actions, delBtn }));
    }
    // What is done to the whole of it first, then what it is to the site, then its figures
    if (f) {
      const p = host.lastElementChild, acts = [...p.children].find(v => v.classList.contains('sdb-insp-actions')), at = p.querySelector('.field-group');
      if (acts && at) p.insertBefore(acts, at);
      if (['yard', 'bus', 'bay', 'el', 'item', 'wire'].includes(f.kind)) p.insertBefore(standing(f), at);
    }
    if (f && (f.kind === 'el' || f.kind === 'item')) {
      const R = f.kind === 'el' ? app.S.els[app.sel] : app.S.items[app.sel];
      const cp = R && !R.indoor && W.connections(app.sel);
      if (cp) host.appendChild(cp);
      if (R && !R.indoor) host.appendChild(reviewPanel(R));
    }
    if (f && f.kind === 'wire' && app.S.wires[app.sel]) host.appendChild(reviewPanel(app.S.wires[app.sel]));
    host.dataset.key = key;
    app.topOf('props', key === prevKey ? scrollKeep[prevKey] || 0 : 0);
    if (app.sel === 'site' || app.sel === 'gate') { const s = host.querySelector('[data-sec="site"]'); if (s) s.scrollIntoView({ block: 'start' }); }
  }

  /* ---- A selection set (group.js): what is in it, and a move typed as a displacement ---- */
  function groupPanel(ids) {
    const wrap = h('div');
    wrap.appendChild(head('bay:spare', 'site', ids.length + ' selected', groupWords(app.d, ids), 'Drag any of them to move the set, arrow keys nudge it by the snap step (Shift for ten), R turns it a quarter about its centre, Ctrl+D copies the plant, Delete removes them all. Shift+click adds or takes out one; Shift+drag on empty ground picks by a window. Esc ends the set.'));
    const l = h('div', { class: 'sdb-list' });
    for (const id of ids) {
      const f = findAny(app.d, id);
      if (!f) continue;
      const nm = f.kind === 'yard' ? f.yard.name : (f.item.desig || '') + ' ' + (DEFS[f.item.type].short || DEFS[f.item.type].name);
      l.appendChild(row(id, nm, f.kind === 'yard' ? 'Switchyard, with the plant its bays feed' : '', null, [iconBtn('trash', 'Take ' + nm + ' out of the set', () => app.selectMany(ids.filter(x => x !== id)))]));
    }
    wrap.appendChild(group('In the set', l));
    const sts = ids.map(id => { const f = findAny(app.d, id), o = thingOf(f); return (o && o.st) || 'new'; });
    wrap.appendChild(h('div', { class: 'field-group sdb-standing' }, statusField(ids, sts.every(v => v === sts[0]) ? sts[0] : '', null), pinField(ids, ids.every(id => pinOf(app.d, id)), '')));
    let dE = 0, dN = 0;
    wrap.appendChild(group('Move by',
      two(num({ label: 'East', unit: 'm', value: 0, min: -2000, max: 2000, step: 0.5, tip: 'A displacement, not a place: how far the whole set moves east (negative, west).', onChange: v => { dE = v || 0; } }),
        num({ label: 'North', unit: 'm', value: 0, min: -2000, max: 2000, step: 0.5, tip: 'How far the whole set moves north (negative, south).', onChange: v => { dN = v || 0; } })),
      h('div', { class: 'sdb-adds' }, h('button', { type: 'button', class: 'sdb-add', text: 'Move the set', onclick: () => app.moveGroup(dE, dN) }))));
    wrap.appendChild(actions(btn('Turn 90°', () => app.turnGroup(false), 'edit'), btn('Copy', () => app.duplicateGroup(), 'duplicate'), delBtn('Delete all', null, () => app.removeGroup())));
    return wrap;
  }

  /* ---- What stands already, and what this design does with it (status.js) ---- */
  const STATUS_TIPS = { new: 'Built by this project.', ex: 'Stands already and stays. Drawn thin and grey, and its findings can be accepted together.', fu: 'Room is kept for it; it is not built yet. Drawn in long dashes.', rm: 'Stands already and is taken away. Drawn in short dashes and crossed out, and left out of the open findings.' };
  function statusField(ids, own, up) {
    const opts = ['new', 'ex', 'fu', 'rm'].map(k => [k, STATUS[k].name]);
    if (up) opts.unshift(['', 'As the ' + up.of + ' (' + STATUS[up.st].word + ')']);
    return select({ label: 'Status', value: own || (up ? '' : 'new'), opts, tip: 'New, existing, future or to be removed. A switchyard passes its status on to its bays, and a bay to its equipment.', tipOpts: STATUS_TIPS,
      onChange: v => edit('Mark ' + (ids.length > 1 ? ids.length + ' items' : app.nameOf(ids[0])) + ' ' + (v ? STATUS[v].word : 'as the ' + up.of), d => {
        for (const id of ids) { const f = findAny(d, id), o = thingOf(f); if (!o) continue; if (v && !(v === 'new' && !up)) o.st = v; else delete o.st; }
      }, { record: true }) });
  }
  function standing(f) {
    const o = thingOf(f);
    const up = f.kind === 'el' ? { of: isFree(f.bay) ? 'switchyard' : 'bay', st: statusOf(f.bay, f.yard) } : f.kind === 'bay' || f.kind === 'bus' ? { of: 'switchyard', st: statusOf(f.yard) } : null;
    const by = pinOf(app.d, o.id);
    return h('div', { class: 'field-group sdb-standing' }, statusField([o.id], o.st, up), pinField([o.id], !!by, by === 'bay' || by === 'yard' ? by : ''));
  }
  // Pinned: no edit moves, turns or deletes it (pins.js). by: pinned through its bay or switchyard
  function pinField(ids, on, by) {
    return toggle({ label: by ? 'Pinned with its ' + (by === 'bay' ? 'bay' : 'switchyard') : 'Pinned', value: on, disabled: !!by, tip: 'Keeps it where it stands: no change of the design moves, turns or deletes it until the pin is off. A bay takes its equipment with it, a switchyard its bays and busbars. Existing plant is left alone by the tool even without one.', onChange: v => app.pin(ids, v) });
  }

  /* ---- Pieces ---- */
  function head(gkey, cat, title, kind, desc, html) {
    const g = h('span', { class: 'sdb-insp-glyph', html: html || glyph(gkey) });
    g.style.setProperty('--cat', catOf(cat));
    return h('div', null,
      h('div', { class: 'sdb-insp-head' }, g, h('div', { class: 'sdb-insp-titles' }, h('div', { class: 'sdb-insp-title', text: title }), h('div', { class: 'sdb-insp-kind', text: kind }))),
      desc ? h('p', { class: 'sdb-insp-desc', text: desc }) : null);
  }
  function crumbs(list) {
    const out = h('div', { class: 'sdb-crumbs' }, h('button', { type: 'button', text: 'Design', onclick: () => app.select(null) }));
    for (const [id, name] of list) { out.appendChild(document.createTextNode('›')); out.appendChild(h('button', { type: 'button', text: name, onclick: () => app.select(id) })); }
    return out;
  }
  function edit(label, fn, opts) { app.commit(label, fn, opts); }
  function sevOf(id) {
    let s = '';
    for (const c of app.found()) if (c.o === id && isOpen(c)) { if (c.sev === 'error') return 'is-err'; if (c.sev === 'warn') s = 'is-warn'; }
    return s;
  }
  function row(id, name, sub, x, actions) {
    return h('div', { class: 'sdb-row ' + sevOf(id), 'data-sev': id },
      h('button', { type: 'button', class: 'sdb-row-main', onclick: () => app.select(id) }, h('span', { class: 'sdb-row-name', text: name }), sub ? h('span', { class: 'sdb-row-sub', text: sub }) : null),
      x != null ? h('span', { class: 'sdb-row-x', text: x }) : null, ...(actions || []));
  }
  function actions(...btns) { return h('div', { class: 'sdb-insp-actions' }, ...btns); }
  function btn(label, onclick, iconName, cls) {
    const b = h('button', { type: 'button', class: (cls || 'btn-secondary'), onclick });
    if (iconName) b.appendChild(icon(iconName));
    b.appendChild(document.createTextNode(label));
    return b;
  }
  // Every figure of a group back to what the tool works out
  function restore(title, onclick) { return h('button', { type: 'button', class: 'sdb-link', text: '↺ Restore defaults', title, onclick }); }
  function delBtn(label, id, fn) { return btn(label, fn || (() => app.remove(id)), 'trash', 'btn-secondary sdb-del'); }

  /* ---- The design ---- */
  function designPanel() {
    const d = app.d, s = d.site;
    const wrap = h('div');
    const nYards = d.yards.length, nBays = d.yards.reduce((a, y) => a + y.bays.length, 0);
    wrap.appendChild(head('design', 'site', d.meta.title || 'Substation', 'The design',
      nYards ? nYards + (nYards > 1 ? ' switchyards, ' : ' switchyard, ') + nBays + (nBays === 1 ? ' bay, ' : ' bays, ') + d.items.length + ' plant items and site works on ' + (app.S.site && app.S.site.poly ? Math.round(Math.abs(plotArea(app.S.site.boundary))).toLocaleString('en') + ' m²' : s.W + ' × ' + s.D + ' m') + ' of land.' : 'Empty. Add a switchyard from the Components panel, or start from Quick start.'));
    // A rectangle is sized by its width and depth; land of any shape by its corners, on the plan,
    // in 3D or on the map, and its fence set in from it unless the fence has corners of its own
    const poly = isPoly(s), st = app.S.site;
    const fenceH = num({ label: 'Fence height', unit: 'm', value: s.fenceH, min: 1, max: 6, step: 0.1, tip: 'Of the mesh, on its plinth. IEC 61936-1 asks for at least 1.8 m, AS 2067 for 2.5 m. Barbed wire on the outriggers adds about 0.4 m.', onChange: v => edit('Change the fence height', d => { d.site.fenceH = v == null ? 2.5 : v; }) });
    const inset = num({ label: 'Fence inset', unit: 'm', value: s.fence, min: 0, max: 50, step: 0.5, tip: 'From the land boundary to the security fence.', onChange: v => edit('Move the fence', d => { d.site.fence = v == null ? 3 : v; }) });
    const shape = poly ? [
      h('p', { class: 'field-sub', text: 'Land: ' + outlineWords(st.boundary) + ', ' + s.W + ' × ' + s.D + ' m across. ' + (s.fenceLine ? 'Fence: corners of its own, ' + outlineWords(st.fence) + '.' : 'The fence follows it ' + s.fence + ' m inside.') + ' Select the site on the plan or in 3D to drag a corner, pull a new one from the middle of a side, or double-click one to take it out.' }),
      s.fenceLine ? two(fenceH) : two(inset, fenceH),
    ] : [
      two(num({ label: 'Land width', unit: 'm', value: s.W, min: 10, max: 2000, step: 1, onChange: v => edit('Change the land width', d => { d.site.W = v == null ? 120 : v; }) }),
        num({ label: 'Land depth', unit: 'm', value: s.D, min: 10, max: 2000, step: 1, onChange: v => edit('Change the land depth', d => { d.site.D = v == null ? 90 : v; }) })),
      two(inset, fenceH),
    ];
    const gateSel = poly
      ? select({ label: 'Gate on', value: String(st.gate && st.gate.edge != null ? st.gate.edge : 0), tip: 'Or drag the gate on the plan or in 3D: it slides along the fence and onto another side where you take it.', opts: fenceEdges(s).map(e => [String(e.i), 'Side ' + sideWords(s, e).name.replace(/^side \d+ of the fence /, (e.i + 1) + ' ')]), onChange: v => edit('Move the gate', d => { d.site.gateEdge = +v; }) })
      : select({ label: 'Gate on the', value: s.gateSide, tip: 'Or drag the gate on the plan or in 3D: it slides along the fence and onto another side where you take it.', opts: [['s', 'South side'], ['n', 'North side'], ['e', 'East side'], ['w', 'West side']], onChange: v => edit('Move the gate', d => { d.site.gateSide = v; }) });
    const site = group(h('div', { class: 'group-title', 'data-sec': 'site' }, 'Land and fence'),
      ...shape,
      two(gateSel,
        num({ label: 'Gate along it', unit: '%', value: Math.round(s.gatePos * 100), min: 0, max: 100, step: 1, onChange: v => edit('Move the gate', d => { d.site.gatePos = v == null ? 0.5 : v / 100; }) })),
      two(num({ label: 'Gate width', unit: 'm', value: s.gateW, min: 0, max: 20, step: 0.5, onChange: v => edit('Change the gate width', d => { d.site.gateW = v == null ? 6 : v; }) })),
      actions(btn('Draw the land on a map', () => app.drawPlot()), poly && s.fenceLine ? btn('Set the fence back from the land', () => app.setFenceBack()) : null));
    const earth = fold('earth', 'Earthing and lightning', { sum: (s.rho == null ? 100 : s.rho) + ' Ω·m, ' + (s.Rs == null ? 24 : s.Rs) + ' m sphere' },
      two(num({ label: 'Soil resistivity', unit: 'Ω·m', value: s.rho == null ? 100 : s.rho, min: 5, max: 10000, step: 5, tip: 'Of the ground under the yard, for the earth grid\'s touch and step voltage check. Take it from a Wenner survey at the site; 100 Ω·m is a moist loam.', onChange: v => edit('Change the soil resistivity', d => { d.site.rho = v == null ? 100 : v; }) }),
        num({ label: 'Earth grid mesh', unit: 'm', value: s.mesh || 0, min: 0, max: 20, step: 0.5, tip: 'Spacing of the copper grid, 0.6 m deep; a closer mesh lowers the touch voltage. 0 takes the widest from 7 to 3 m that passes the touch and step check.', onChange: v => edit('Change the earth grid mesh', d => { d.site.mesh = v > 0 ? Math.max(2, v) : 0; }) })),
      num({ label: 'Earth fault current into the grid', unit: 'kA', value: s.If || 0, min: 0, max: 100, step: 0.5, tip: 'The part of the worst earth fault current that returns through the soil. 0 takes 60% of the highest switchgear short-circuit rating, or 30% where every switchboard is indoors and every circuit comes in by cable.', onChange: v => edit('Change the earth fault current', d => { if (v) d.site.If = v; else delete d.site.If; }) }),
      select({ label: 'Shield wires', value: s.ewLink === true ? 'link' : s.ew === 'none' ? 'none' : 'each', opts: [['none', 'None, or run by hand'], ['each', 'On each structure'], ['link', 'Strung between the structures']], tip: 'None leaves every peak bare: run a shield wire from one to another with Shield wire, under Conductors and cables. On each structure puts one across every gantry, and on to the first tower where the lines outside the fence are shown. Strung between the structures runs them from peak to peak along each bay, across the busbars and along a row of gantries.',
        onChange: v => edit('Change the shield wires', d => { delete d.site.ew; delete d.site.ewLink; if (v === 'link') d.site.ewLink = true; else if (v === 'none') d.site.ew = 'none'; }) }),
      toggle({ label: 'Shield wire peaks on the portals', value: s.peaks !== false, tip: 'The busbar and span portals carry peaks above their girders, for a shield wire. Off, the lightning masts have to cover the busbars alone.', onChange: v => edit('Shield wire peaks ' + (v ? 'on' : 'off'), d => { if (v) delete d.site.peaks; else d.site.peaks = false; }) }),
      num({ label: 'Rolling sphere radius', unit: 'm', value: s.Rs == null ? 24 : s.Rs, min: 5, max: 60, step: 1, tip: 'The lightning shielding check rolls it over the masts, the shield wires and the earthed steel structures; Rolling sphere over the drawing shows the zone. 24 m is Western Power and TransGrid practice; IEEE 998 gives about 20 m at 132 kV.', onChange: v => edit('Change the rolling sphere', d => { d.site.Rs = v == null ? 24 : v; }) }));
    const [E0, N0] = gridOf(d);
    const grid = fold('grid', 'Site grid', { sum: E0 || N0 ? 'corner at E ' + R2(E0) + ', N ' + R2(N0) : 'from the corner' }, two(
      num({ label: 'East of the corner', unit: 'm', value: E0, min: -1e7, max: 1e7, step: 1, tip: 'The coordinates of the land\u2019s south-west corner on your own grid (a survey\u2019s, say). Every East and North in the tool counts from it.', onChange: v => edit('Set the site grid', d => { shiftGrid(d, v || 0, d.site.n0 || 0); }, { record: true }) }),
      num({ label: 'North of the corner', unit: 'm', value: N0, min: -1e7, max: 1e7, step: 1, onChange: v => edit('Set the site grid', d => { shiftGrid(d, d.site.e0 || 0, v || 0); }, { record: true }) })));
    const nb = fold('nb', 'Neighbours', { sum: NEIGHBOURS[d.nb || 'always'].toLowerCase() }, select({ label: 'Neighbours of a change', value: d.nb || 'always', opts: Object.entries(NEIGHBOURS), tip: 'What a change does to what stands round it. Moving keeps every clearance and is how a new site grows; on an existing one, ask first or leave it all where it stands.', onChange: v => app.setNeighbours(v) }));
    const yl = h('div', { class: 'sdb-list' });
    for (const y of d.yards) yl.appendChild(row(y.id, y.name, y.bays.length + (y.bays.length === 1 ? ' bay, ' : ' bays, ') + SCHEMES[y.scheme].replace(/^\w/, c => c.toLowerCase()), null));
    if (!d.yards.length) yl.appendChild(h('div', { class: 'sdb-empty', text: 'No switchyard yet. One holds the busbars and the bays of one voltage.' }));
    let kv = 132;
    const kvBox = num({ label: 'Voltage of a new switchyard', unit: 'kV', value: kv, min: 1, max: 800, step: 'any', list: KVS.filter(k => k >= 33), onChange: v => { kv = v || 132; } });
    wrap.appendChild(group('Switchyards', yl, h('div', { class: 'sdb-std-new' }, kvBox, h('button', { type: 'button', class: 'sdb-add', text: '+ Add switchyard', onclick: () => app.addYard(kv) }))));
    const items = d.items.filter(i => i.type !== 'road' && i.type !== 'trench');
    if (items.length) {
      const il = h('div', { class: 'sdb-list' });
      for (const it of items) il.appendChild(row(it.id, it.desig, it.name || DEFS[it.type].short || DEFS[it.type].name, null));
      wrap.appendChild(fold('plant', 'Plant and buildings', { sum: String(items.length) }, il));
    }
    wrap.append(site, earth, grid, nb);
    return wrap;
  }

  /* ---- A switchyard ---- */
  function yardPanel(y) {
    if (isIndoor(y)) return boardPanel(y);
    const c = figs(y), c0 = figs(Object.assign({}, y, { fig: {} }));
    const set = (label, fn, opts) => edit(label, d => { const f = findAny(d, y.id); if (f) fn(f.yard, d); }, opts);
    const wrap = h('div');
    wrap.appendChild(crumbs([]));
    wrap.appendChild(head('yard', 'bays', y.name, SCHEMES[y.scheme] + ', ' + y.kv + ' kV'));
    // A yard's ratings show the typical figure for its voltage; one is stored only once typed
    const rt = ratingsOf(y.Um);
    const rate = (k, label, unit, tip, min, max) => num({ label, unit, value: c[k], def: rt[k], custom: y.fig && y.fig[k] > 0, min, max, step: k === 'Ik' || k === 'tk' ? 0.5 : 50, tip, onChange: v => set('Change ' + label.toLowerCase(), yy => { if (v == null) delete yy.fig[k]; else yy.fig[k] = v; }) });
    wrap.appendChild(group('Switchyard',
      text({ label: 'Name', value: y.name, onChange: v => set('Rename the switchyard', yy => { yy.name = v || yy.name; }) }),
      select({ label: 'Busbar scheme', value: y.scheme, opts: Object.keys(SCHEMES).map(k => [k, SCHEMES[k]]), sub: y.scheme === 'own' ? 'Bays added from now on are tied to nothing: run a conductor from each to what it goes to, on the single line diagram or the plan.' : 'How bays added from now on tie to the busbars. Quick start lays out a whole switchyard in a scheme.', onChange: v => set('Change the scheme', (yy, dd) => { setScheme(dd, yy, v); }, { grow: true }) }),
      y.scheme === 'ring' ? select({ label: 'Breakers a diameter', value: y.nb === 3 ? '3' : '2', opts: [['2', 'Two, a circuit on each busbar beside them'], ['3', 'Three, two circuits between them']], sub: 'For the diameters added from now on.', onChange: v => set('Change the breakers a diameter', yy => { if (v === '3') yy.nb = 3; else delete yy.nb; }) }) : null,
      two(select({ label: 'Busbars', value: y.busType, opts: [['strung', 'Strung conductor'], ['tubular', 'Tubular, on posts']], onChange: v => set('Change the busbar type', yy => { yy.busType = v; }) }),
        select({ label: 'Disconnectors', value: y.dsType, opts: DS_TYPES, onChange: v => set('Change the disconnector type', yy => { yy.dsType = v; }) })),
      select({ label: 'Breakers', value: yardBreaker(y), opts: [['cb', 'Live tank, with separate CTs'], ['cbdt', 'Dead tank, CTs in its bushings']], tip: 'Every bay\'s breaker, and the bays added from now on. A dead tank breaker carries its CTs, so its bay has none of its own.', onChange: v => set('Change the breakers', (yy, dd) => { setBreakers(dd, yy, v); }) })));
    wrap.appendChild(standardGroup(app, y, edit, voltageFields(y, set)));
    wrap.appendChild(fold('ratings', 'Ratings', { sum: c.Ir + ' A, ' + c.Ik + ' kA' },
      two(rate('Ir', 'Busbar rated current', 'A', 'The busbar\'s rated normal current (IEC 62271-1). Printed on the plan and the single line diagram. Typical for the voltage until you type one.', 50, 20000),
        rate('Irf', 'Feeder rated current', 'A', 'The rated normal current of a feeder bay\'s switchgear.', 50, 20000)),
      two(rate('Ik', 'Short-time withstand', 'kA', 'The short-time withstand current of the yard, its short-circuit level. Breaker breaking current and disconnector short-time current follow it.', 1, 100),
        rate('tk', 'Duration', 's', 'How long the short-time withstand current is carried, 1 s or 3 s.', 0.1, 10))));
    wrap.appendChild(clearanceGroup(y, set));
    const fg = fold('figs', 'Layout figures', { sum: 'bays ' + c.W + ' m, phases ' + c.p + ' m' });
    const rows = [];
    // The width and the phase spacing by kind of bay, where one is wider than the rest
    const kinds = [...new Set(y.bays.filter(b => !b.inline && BAY_KINDS[b.kind]).map(b => b.kind).concat(Object.keys(y.kinds || {})))].filter(k => BAY_KINDS[k]);
    if (!kinds.includes(figFor)) figFor = '';
    if (kinds.length > 1 || figFor) fg.appendChild(select({ label: 'Figures for', value: figFor, opts: [['', 'Every bay'], ...kinds.map(k => [k, BAY_KINDS[k].name + 's only' + (y.kinds && y.kinds[k] ? ' (own figures)' : '')])], tip: 'One kind of bay can have a width and a phase spacing of its own, and so can one bay (in its own properties).', onChange: v => { figFor = v; render(); } }));
    if (figFor) for (const [k, label, unit, tip] of FIG.slice(0, 2)) {
      const q = y.kinds && y.kinds[figFor] || {}, kind = figFor;
      rows.push(num({ label, unit, value: q[k] > 0 ? q[k] : c[k], def: c[k], custom: q[k] > 0, min: 0.5, max: 200, step: 0.05, tip, onChange: v => set('Change ' + label.toLowerCase(), yy => { const all = Object.assign({}, yy.kinds), w = Object.assign({}, all[kind]); if (v == null) delete w[k]; else w[k] = v; if (Object.keys(w).length) all[kind] = w; else delete all[kind]; if (Object.keys(all).length) yy.kinds = all; else delete yy.kinds; }) }));
    }
    for (const [k, label, unit, tip] of figFor ? [] : FIG) {
      const custom = y.fig && y.fig[k] > 0;
      rows.push(num({ label, unit, value: c[k], def: c0[k], custom, min: 0.01, max: 200, step: k === 'cond' || k === 'tube' ? 0.001 : 0.05, tip, onChange: v => set('Change ' + label.toLowerCase(), yy => { if (v == null) delete yy.fig[k]; else yy.fig[k] = v; }) }));
    }
    for (let i = 0; i < rows.length; i += 2) fg.appendChild(two(rows[i], rows[i + 1]));
    if (FIG.some(([k]) => y.fig && y.fig[k] > 0)) fg.appendChild(restore('Every figure back to what the Quick Builder gives a ' + y.kv + ' kV yard like this one', () => set('Restore the layout figures', yy => { for (const [k] of FIG) delete yy.fig[k]; })));
    wrap.appendChild(fg);
    wrap.appendChild(fold('place', 'Place and bends', { sum: placeSum(y) + (bendsOf(y).length ? ', ' + bendsOf(y).length + (bendsOf(y).length > 1 ? ' bends' : ' bend') : '') },
      ...placeOf(y, 'switchyard', 'Busbars turned', 'The way the busbars run, in degrees anticlockwise from east. Any angle: the bays, their plant and what stands on its own turn with them. The handle past the busbars on the plan does the same.'), bendsPart(y)));
    // Bays
    const bays = y.bays.slice().sort((a, b) => colOf(y, a) - colOf(y, b) || b.side - a.side);
    const bayl = h('div', { class: 'sdb-list' });
    for (const b of bays) bayl.appendChild(row(b.id, b.name, (BAY_KINDS[b.kind] ? BAY_KINDS[b.kind].short : b.inline ? 'Bus section' : 'Bay') + ', ' + b.eq.length + ' pieces', isEnd(b) ? (b.end < 0 ? 'start' : 'end') + ', in line' : 'col ' + (b.col + 1) + (b.inline ? '' : b.side > 0 ? ' front' : ' back'),
      [iconBtn('duplicate', 'Duplicate ' + b.name, () => app.duplicate(b.id)), iconBtn('trash', 'Delete ' + b.name, () => app.remove(b.id))]));
    const adds = h('div', { class: 'sdb-adds' });
    for (const k of Object.keys(BAY_KINDS)) adds.appendChild(h('button', { type: 'button', class: 'sdb-add', text: '+ ' + (k === 'coupler' && singleBus(y) ? 'Bus section' : BAY_KINDS[k].short), onclick: () => app.addBay(k, y.id) }));
    wrap.appendChild(group('Bays', bayl, adds));
    // Busbars
    const bl = h('div', { class: 'sdb-list' });
    for (const b of y.buses) bl.appendChild(row(b.id, b.name, (b.s >= 0 ? '+' : '') + b.s.toFixed(1) + ' m across', null, [iconBtn('trash', 'Delete ' + b.name, () => app.remove(b.id))]));
    if (!y.buses.length) bl.appendChild(h('div', { class: 'sdb-empty', text: 'No busbar. A bay ties to the busbars of its yard.' }));
    wrap.appendChild(group('Busbars', bl, h('button', { type: 'button', class: 'sdb-add', text: '+ Add busbar', onclick: () => app.addBus(y.id) })));
    // What stands on its own, off the columns
    if (y.free && y.free.length) { const fl = h('div', { class: 'sdb-list' }); for (const b of y.free) fl.appendChild(row(b.id, b.name, b.eq.map(e => DEFS[e.type].short || DEFS[e.type].name).join(', '), null, [iconBtn('trash', 'Delete ' + b.name, () => app.remove(b.id))])); wrap.appendChild(group('Standing on its own', fl)); }
    wrap.appendChild(actions(delBtn('Delete the switchyard', y.id)));
    return wrap;
  }

  /* ---- An indoor switchboard ----
     Its voltage from the medium-voltage series too, the kind of gear, the room round the panels
     (figures kept in the yard's figures, so Restore defaults clears them with the rest), and its
     panels, added as a switchboard's are. */
  const ROOM = [
    ['aisle', 'Operating aisle', 'In front of the panels: room to rack a breaker out on its truck and to pass it, and the escape route (IEC 61936-1 7.5).'],
    ['rear', 'Behind the panels', 'From the backs of the panels to the back wall, for the busbar and cable compartments\' covers and the pressure relief.'],
    ['end', 'At each end', 'From the end panels to the end walls.'],
    ['room', 'Room height', 'Floor to ceiling. The arc gas duct over the panels and its outlet need the space above them.'],
    ['ext', 'Kept for extension', 'Floor kept clear at the end of the line-up for future panels. Two panels\' width unless you type one.'],
  ];
  function boardPanel(y) {
    const c = figs(y), G = lineup(app.d, y), fig = y.fig || {};
    const G0 = lineup(app.d, Object.assign({}, y, { fig: Object.fromEntries(Object.entries(fig).filter(([k]) => !ROOM.some(r => r[0] === k))) }));
    const set = (label, fn) => edit(label, d => { const f = findAny(d, y.id); if (f) fn(f.yard, d); });
    const wrap = h('div');
    wrap.appendChild(crumbs([]));
    wrap.appendChild(head('yard', 'bays', y.name, GEAR[G.gear].short + ' switchboard, ' + y.kv + ' kV'));
    const rt = ratingsOf(y.Um);
    const rate = (k, label, unit, tip, min, max) => num({ label, unit, value: c[k], def: rt[k], custom: y.fig && y.fig[k] > 0, min, max, step: k === 'Ik' || k === 'tk' ? 0.5 : 50, tip, onChange: v => set('Change ' + label.toLowerCase(), yy => { if (v == null) delete yy.fig[k]; else yy.fig[k] = v; }) });
    const gears = [['mc', GEAR.mc.label], ['gis', GEAR.gis.label]].filter(o => o[0] === 'gis' || y.Um <= 40.5);
    wrap.appendChild(group('Switchboard',
      text({ label: 'Name', value: y.name, onChange: v => set('Rename the switchboard', yy => { yy.name = v || yy.name; }) }),
      select({ label: 'Switchgear', value: y.indoor, opts: gears, sub: gearText(y),
        tipOpts: { mc: 'IEC 62271-200 LSC2B-PM: a breaker on a truck in each panel, racked out to isolate; busbars, breaker and cable each in a compartment of its own. Deep panels, a wide aisle.', gis: 'Busbars and breakers sealed in SF6 or dry air: a three-position switch isolates and earths, the breaker is fixed. Narrow, shallow panels, a smaller room.' },
        onChange: v => set('Change the switchgear', yy => { yy.indoor = v; }) })));
    wrap.appendChild(standardGroup(app, y, edit, voltageFields(y, set)));
    wrap.appendChild(fold('ratings', 'Ratings', { sum: c.Ir + ' A, ' + c.Ik + ' kA' },
      two(rate('Ir', 'Busbar rated current', 'A', 'The busbars\' rated normal current (IEC 62271-1). Unless you type one, the largest transformer\'s LV current, rounded up to a standard rating.', 50, 20000),
        rate('Irf', 'Feeder rated current', 'A', 'The rated normal current of a feeder panel. An incomer follows its transformer.', 50, 20000)),
      two(rate('Ik', 'Short-time withstand', 'kA', 'The short-time withstand current of the panels, the board\'s short-circuit level.', 1, 100),
        rate('tk', 'Duration', 's', 'How long the short-time withstand current is carried, 1 s or 3 s.', 0.1, 10))));
    const rg = fold('room', 'The room', { sum: R2(G.inner.u1 - G.inner.u0) + ' × ' + R2(G.inner.s1 - G.inner.s0) + ' m' });
    const rows = ROOM.map(([k, label, tip]) => num({ label, unit: 'm', value: k === 'ext' ? G.ext : G[k], def: k === 'ext' ? G0.ext : G0[k], custom: fig[k] > 0, min: k === 'ext' ? 0.1 : 0.2, max: k === 'ext' ? 40 : 15, step: 0.05, tip,
      onChange: v => set('Change ' + label.toLowerCase(), yy => { yy.fig = yy.fig || {}; if (v == null) delete yy.fig[k]; else yy.fig[k] = v; }) }));
    for (let i = 0; i < rows.length; i += 2) rg.appendChild(two(rows[i], rows[i + 1] || h('div')));
    const dl = h('dl', { class: 'sdb-figs' });
    const fg = (k, v) => { dl.appendChild(h('dt', { text: k })); dl.appendChild(h('dd', { text: v })); };
    const o = G.outer, r = G.inner;
    fg('Panels', G.panels.length + ', ' + R2(G.Lp) + ' m in line');
    fg('Panel depth and height', R2(G.D) + ' × ' + R2(G.H) + ' m');
    fg('Room inside', R2(r.u1 - r.u0) + ' × ' + R2(r.s1 - r.s0) + ' × ' + R2(G.room) + ' m');
    fg('Building outside', R2(o.u1 - o.u0) + ' × ' + R2(o.s1 - o.s0) + ' m, ' + R2(G.Hr) + ' m high');
    fg('Cable trench', R2(G.F - G.trench.z) + ' m below the floor');
    fg('Busbars', G.Ibus + ' A');
    rg.appendChild(dl);
    if (ROOM.some(([k]) => fig[k] > 0)) rg.appendChild(restore('Every figure back to the default for this gear', () => set('Restore the room figures', yy => { for (const [k] of ROOM) delete yy.fig[k]; })));
    wrap.appendChild(rg);
    wrap.appendChild(fold('place', 'Place', { sum: placeSum(y) }, ...placeOf(y, 'switchboard', 'Panels turned', 'The way the line-up runs, in degrees anticlockwise from east. Any angle: the room turns with it.')));
    // Busbar sections
    const bl = h('div', { class: 'sdb-list' });
    for (const b of y.buses) bl.appendChild(row(b.id, b.name, b.from != null ? 'columns ' + (b.from + 1) + ' to ' + (b.to + 1) : 'the whole board', null, [iconBtn('trash', 'Delete ' + b.name, () => app.remove(b.id))]));
    if (!y.buses.length) bl.appendChild(h('div', { class: 'sdb-empty', text: 'No busbar. Every panel hangs on a busbar section.' }));
    wrap.appendChild(group('Busbar sections', bl));
    // Panels
    const bays = y.bays.slice().sort((a, b) => a.col - b.col);
    const bayl = h('div', { class: 'sdb-list' });
    const KIND = { line: 'Feeder', cable: 'Feeder', tx: 'Incomer', vt: 'Busbar VT', coupler: 'Bus section', spare: 'Spare' };
    const kindOf = b => roleOf(b) === 'txf' ? 'Transformer feeder' : KIND[b.kind] || 'Panel';
    for (const b of bays) bayl.appendChild(row(b.id, b.name, kindOf(b) + ', ' + b.eq.length + ' pieces', 'col ' + (b.col + 1),
      [iconBtn('duplicate', 'Duplicate ' + b.name, () => app.duplicate(b.id)), iconBtn('trash', 'Delete ' + b.name, () => app.remove(b.id))]));
    const adds = h('div', { class: 'sdb-adds' });
    // (on the higher voltage side of an indoor substation the transformers are fed from the board)
    const feedsTx = !app.d.items.some(i => i.type === 'tx' && i.P && Math.abs(+i.P.lv - y.kv) <= 0.15 * y.kv) && app.d.items.some(i => i.type === 'tx' && i.P && Math.abs(+i.P.hv - y.kv) <= 0.15 * y.kv);
    for (const [k, label] of [['cable', 'Feeder'], ['tx', feedsTx ? 'Transformer feeder' : 'Incomer'], ['vt', 'Busbar VT'], ['coupler', 'Bus section'], ['spare', 'Spare panel']]) adds.appendChild(h('button', { type: 'button', class: 'sdb-add', text: '+ ' + label, onclick: () => app.addBay(k, y.id) }));
    wrap.appendChild(group('Panels', bayl, adds));
    wrap.appendChild(actions(delBtn('Delete the switchboard', y.id)));
    return wrap;
  }

  /* ---- A busbar ---- */
  function busPanel(y, b) {
    const c = figs(y);
    const set = (label, fn) => edit(label, d => { const f = findAny(d, b.id); if (f) fn(f.bus, f.yard); });
    const cols = y.bays.filter(x => !x.inline).map(x => x.col);
    const maxC = cols.length ? Math.max(...cols) : 0;
    const colOpts = [['', 'Every bay']].concat(Array.from({ length: maxC + 1 }, (_, i) => [String(i), 'Column ' + (i + 1)]));
    const wrap = h('div');
    wrap.appendChild(crumbs([[y.id, y.name]]));
    const board = isIndoor(y);
    wrap.appendChild(head('bus', 'bus', b.name, (board ? 'Busbar section in ' : 'Busbar in ') + y.name, board ? 'It runs through the panels from its first to its last. Drag the board on the plan to move it.' : 'Drag it on the plan to move the whole switchyard.'));
    if (board) {
      const pOpts = [['', 'Every panel']].concat(Array.from({ length: maxC + 1 }, (_, i) => [String(i), 'Panel ' + (i + 1) + ' in the line-up']));
      wrap.appendChild(group('Busbar section',
        text({ label: 'Name', value: b.name, onChange: v => set('Rename the busbar', bb => { bb.name = v || bb.name; }) }),
        two(select({ label: 'From', value: b.from != null ? String(b.from) : '', opts: pOpts, onChange: v => set('Change where the busbar starts', bb => { if (v === '') delete bb.from; else bb.from = +v; }) }),
          select({ label: 'To', value: b.to != null ? String(b.to) : '', opts: pOpts, onChange: v => set('Change where the busbar ends', bb => { if (v === '') delete bb.to; else bb.to = +v; }) }))));
    } else wrap.appendChild(group('Busbar',
      text({ label: 'Name', value: b.name, onChange: v => set('Rename the busbar', bb => { bb.name = v || bb.name; }) }),
      two(num({ label: 'Offset across', unit: 'm', value: b.s, min: -200, max: 200, step: 0.5, tip: 'From the yard origin, across the busbars. Bays on the front side run out from the largest.', onChange: v => set('Move the busbar', bb => { bb.s = v || 0; }) }),
        num({ label: 'Height', unit: 'm', value: b.z != null ? b.z : c.busZ, def: c.busZ, custom: b.z != null, min: 2, max: 40, step: 0.1, onChange: v => set('Change the busbar height', bb => { if (v == null) delete bb.z; else bb.z = v; }) })),
      select({ label: 'Construction', value: b.type || '', opts: [['', 'As the switchyard (' + (y.busType === 'tubular' ? 'tubular' : 'strung') + ')'], ['strung', 'Strung conductor'], ['tubular', 'Tubular, on posts']], onChange: v => set('Change the busbar type', bb => { if (v) bb.type = v; else delete bb.type; }) }),
      two(select({ label: 'From', value: b.from != null ? String(b.from) : '', opts: colOpts, onChange: v => set('Change where the busbar starts', bb => { if (v === '') delete bb.from; else bb.from = +v; }) }),
        select({ label: 'To', value: b.to != null ? String(b.to) : '', opts: colOpts, onChange: v => set('Change where the busbar ends', bb => { if (v === '') delete bb.to; else bb.to = +v; }) }))));
    const tied = [];
    for (const bay of y.bays) for (const e of bay.eq) if (e.bus === b.id) tied.push([bay, e]);
    const tl = h('div', { class: 'sdb-list' });
    for (const [bay, e] of tied) tl.appendChild(row(e.id, bay.name + ' ' + e.desig, DEFS[e.type].short || DEFS[e.type].name, null));
    if (!tied.length) tl.appendChild(h('div', { class: 'sdb-empty', text: 'Nothing is tied to it yet. A bay disconnector ties to a busbar in its Properties.' }));
    wrap.appendChild(group('Tied to it', tl));
    if (!board) wrap.appendChild(bendsGroup(y));
    wrap.appendChild(actions(delBtn('Delete the busbar', b.id)));
    return wrap;
  }

  // Bearings a line can come from (Properties, a bay): straight out as before, else a compass point
  const ENTRY_OPTS = [['', 'Straight out of the bay']].concat([['0', 'North'], ['45', 'North-east'], ['90', 'East'], ['135', 'South-east'], ['180', 'South'], ['225', 'South-west'], ['270', 'West'], ['315', 'North-west']].map(([v, n]) => [v, n + ' (' + v.padStart(3, '0') + '°)']));
  // A gantry or sealing end where the circuit leaves the site: the bearing its line comes from
  function entryField(e) {
    if (!(e.type === 'gantry' || e.type === 'cse') || !app.S.els[e.id]?.exit) return null;
    const now = e.entry == null ? '' : String(e.entry), pts = ENTRY_OPTS.some(o => o[0] === now) ? ENTRY_OPTS : ENTRY_OPTS.concat([[now, now + '°']]);
    return select({ label: 'Line comes from (' + (e.desig || DEFS[e.type].desig) + ')', value: now, opts: pts,
      tip: 'The direction its line or cable arrives from, as a compass bearing from true north. The plan draws the route past the first structure, Arrange puts a new bay on the side and end of the busbars facing it, and the checks warn when a line would turn back over the yard or cross another.',
      onChange: v => edit('Set where the line comes from', d => { const f = findAny(d, e.id); if (f) { if (v === '' || v == null) delete f.el.entry; else f.el.entry = +v; } }) });
  }
  function lineConnection(bay, e) {
    if (!['line', 'cable'].includes(bay.kind) || !app.S.els[e.id]?.exit) return null;
    return select({ label: 'Line connection (' + e.desig + ')', value: e.type,
      opts: [['gantry', 'Open-air conductor'], ['cse', 'Cable sealing end']],
      tip: 'An open span runs between the entry gantry and the tower. A cable runs underground to a transition structure.',
      onChange: v => edit('Change line connection', d => {
        const f = findAny(d, e.id);
        if (f) retermLine(f.yard, f.bay, f.el, v);
      }) });
  }

  // Where a switchyard or a switchboard stands, and the way it runs
  function placeOf(y, word, label, tip) {
    const g = gridOf(app.d), at = (k, l, i) => num({ label: l, unit: 'm', value: R3(y[k] + g[i]), min: g[i] - 5000, max: g[i] + 5000, step: 0.5, onChange: v => edit('Move the ' + word, d => { const f = findAny(d, y.id); if (f && v != null) f.yard[k] = R3(v - g[i]); }) });
    return [two(at('x', 'Origin east', 0), at('y', 'Origin north', 1)), turned(y, label, tip)];
  }
  const placeSum = y => { const g = gridOf(app.d); return 'E ' + R2(y.x + g[0]) + ', N ' + R2(y.y + g[1]) + (y.rot ? ', ' + R2(y.rot) + '°' : ''); };
  const turned = (y, label, tip) => num({ label, unit: '°', value: y.rot, min: -360, max: 360, step: 5, tip, onChange: v => app.turnTo(y.id, v || 0) });

  /* ---- The bends of a switchyard's busbars (model.js bendsOf): between two columns, by an angle ---- */
  const bendsGroup = y => group('Bends in the busbars', bendsPart(y));
  function bendsPart(y) {
    const cols = y.bays.filter(b => !isEnd(b)).flatMap(b => [b.col, b.col + (b.inline ? b.span || 1 : 1) - 1]), lo = Math.min(...cols), hi = Math.max(...cols), used = new Set((y.bends || []).map(b => b.at));
    const set = (label, fn) => edit(label, d => { const f = findAny(d, y.id); if (!f) return; const l = (f.yard.bends || []).slice(); fn(l, f.yard); if (l.length) f.yard.bends = l; else delete f.yard.bends; });
    const kids = (y.bends || []).map((b, i) => {
      const live = bendsOf(y).find(q => q.at === b.at), t = bendRun(y, b);
      return h('div', { class: 'sdb-list' }, h('div', { class: 'sdb-row is-on' }, h('span', { class: 'sdb-row-main' }, h('span', { class: 'sdb-row-name', text: 'Bend ' + (i + 1) }), h('span', { class: 'sdb-row-sub', text: 'corner between columns ' + b.at + ' and ' + (b.at + 1) })),
        iconBtn('trash', 'Take out bend ' + (i + 1), () => set('Straighten the busbars', l => { l.splice(i, 1); }))),
      h('div', { class: 'sdb-row-form' }, two(num({ label: 'After column', value: b.at, min: 1, max: 200, step: 1, tip: 'The corner stands between this column and the next.', onChange: v => set('Move the bend', l => { l[i] = Object.assign({}, l[i], { at: Math.max(1, Math.round(v || 1)) }); }) }),
          num({ label: 'Turns by', unit: '°', value: b.deg, min: -135, max: 135, step: 5, tip: 'Anticlockwise, looking along the busbars; negative turns the other way.', onChange: v => set('Turn the bend', l => { l[i] = Object.assign({}, l[i], { deg: v || 1 }); }) })),
        num({ label: 'Straight run each side', unit: 'm', value: R2(t.run), def: t.least, custom: b.run > 0, min: t.least, max: 500, step: 0.5, tip: 'From the last column to the corner, and from the corner to the next. Never under ' + t.least + ' m here: the end structures and the strings of the inner busbar need that.', onChange: v => set('Change the run at the bend', l => { l[i] = Object.assign({}, l[i]); if (v == null) delete l[i].run; else l[i].run = v; }) }),
        live ? null : h('div', { class: 'field-sub', text: 'Not built: no bay stands on both sides of it.' })));
    });
    const add = () => { for (let k = Math.max(1, Math.round((lo + hi + 1) / 2)), n = 0; n <= hi - lo; n++) { const at = lo + 1 + (k - lo - 1 + n) % Math.max(1, hi - lo); if (!used.has(at)) { set('Bend the busbars', l => { l.push({ at, deg: 45 }); l.sort((a, b) => a.at - b.at); }); return; } } };
    return h('div', null, ...kids,
      kids.length ? null : h('p', { class: 'field-sub', text: 'The busbars run straight. A bend turns the rest of the switchyard to follow the land.' }),
      cols.length && hi > lo && used.size < hi - lo ? h('button', { type: 'button', class: 'sdb-add', text: '+ Add a bend', onclick: add }) : null);
  }

  /* ---- Equipment that stands on its own (standalone.js): where it stands and which way it runs ---- */
  function freePlace(y, bay) {
    const a = midFree(y, bay), g = gridOf(app.d), to = (label, p, deg) => edit(label + ' ' + bay.name, d => { placeFree(d, bay.id, p, deg); });
    return [
      two(num({ label: 'East', unit: 'm', value: R2(a.p[0] + g[0]), min: -1e7, max: 1e7, step: 0.5, onChange: v => to('Move', [(v || 0) - g[0], a.p[1]], a.deg) }),
        num({ label: 'North', unit: 'm', value: R2(a.p[1] + g[1]), min: -1e7, max: 1e7, step: 0.5, onChange: v => to('Move', [a.p[0], (v || 0) - g[1]], a.deg) })),
      two(num({ label: 'Turned', unit: '°', value: a.deg, min: -360, max: 360, step: 5, tip: 'The way it runs, in degrees anticlockwise from east. Its phases stand across that.', onChange: v => app.turnTo(bay.id, v || 0) }),
        num({ label: 'Phase spacing', unit: 'm', value: bayFigs(y, bay).p, def: bayFigs(y, Object.assign({}, bay, { p: 0 })).p, custom: bay.p > 0, min: 0.5, max: 30, step: 0.05, tip: 'Between its phase centre lines.', onChange: v => edit('Change phase spacing', d => { const f = findAny(d, bay.id); if (v == null) delete f.bay.p; else f.bay.p = v; }) }))];
  }
  function freePanel(y, bay) {
    const wrap = h('div'), list = bay.eq.slice().sort((a, b) => a.x - b.x);
    wrap.appendChild(crumbs([[y.id, y.name]]));
    wrap.appendChild(head(list[0] ? list[0].type : 'bay:spare', 'bays', bay.name, 'On its own, by ' + y.name, 'Drag it anywhere on the plan and turn it by its handle. Join it with Conductors and cables in Components.'));
    wrap.appendChild(group('Placement', text({ label: 'Name', value: bay.name, onChange: v => edit('Rename ' + bay.name, d => { const f = findAny(d, bay.id); f.bay.name = v || f.bay.name; }) }), ...freePlace(y, bay)));
    const el = h('div', { class: 'sdb-list' });
    for (const e of list) el.appendChild(row(e.id, e.desig || DEFS[e.type].desig, DEFS[e.type].short || DEFS[e.type].name, e.x.toFixed(2) + ' m', [iconBtn('trash', 'Delete ' + (e.desig || 'it'), () => app.remove(e.id))]));
    const typeSel = h('select', { class: 'sel-sm', 'aria-label': 'Equipment to add' });
    for (const t of Object.keys(DEFS)) if (DEFS[t].kind === 'bay') typeSel.appendChild(h('option', { value: t, text: DEFS[t].short || DEFS[t].name }));
    wrap.appendChild(group('Equipment, in line', el, h('div', { class: 'sdb-adds' }, typeSel, h('button', { type: 'button', class: 'sdb-add', text: '+ Add', onclick: () => app.addEquipment(typeSel.value, bay.id) }))));
    const cl = list.length > 1 ? W.bayConductors(bay) : null;
    if (cl) wrap.appendChild(cl);
    wrap.appendChild(actions(list.length > 1 ? btn('Section', () => app.showSection('sec:' + bay.id), 'view') : null, btn('Duplicate', () => app.duplicate(bay.id), 'duplicate'), delBtn('Delete', bay.id)));
    return wrap;
  }

  /* ---- A bay ---- */
  function bayPanel(y, bay) {
    if (isFree(bay)) return freePanel(y, bay);
    const set = (label, fn) => edit(label, d => { const f = findAny(d, bay.id); if (f) fn(f.bay, f.yard, d); });
    const wrap = h('div');
    wrap.appendChild(crumbs([[y.id, y.name]]));
    const board = isIndoor(y), PANEL = { line: 'Feeder panel', cable: 'Feeder panel', tx: 'Incomer panel', vt: 'Busbar VT panel', coupler: 'Bus section', spare: 'Spare panel' };
    const kindName = board ? (roleOf(bay) === 'txf' ? 'Transformer feeder' + (y.Um > 40.5 ? ' bay' : ' panel') : PANEL[bay.kind] || 'Panel') : BAY_KINDS[bay.kind] ? BAY_KINDS[bay.kind].name : bay.inline ? 'Bus section' : 'Bay';
    // (a single busbar has ends a bay can stand at, in line with it, as a line passes straight on into it)
    const ends = !board && !bay.inline && !isDiam(y) && y.buses.length && y.buses.every(u => Math.abs(u.s - y.buses[0].s) < 0.01);
    const drag = isEnd(bay) ? 'Drag it on the plan into a column, or past the other end of the busbar.' : ends ? 'Drag it on the plan to another column, or past an end of the busbar to stand it in line.' : 'Drag it on the plan to another column.';
    wrap.appendChild(head(BAY_KINDS[bay.kind] ? 'bay:' + bay.kind : 'bay:spare', 'bays', bay.name, kindName + ' in ' + y.name, board ? 'Double-click it for its section. Its place in the line-up is set below.' : drag + ' Double-click it for its section.'));
    const g = group('Bay', text({ label: 'Name', value: bay.name, onChange: v => set('Rename the bay', b => { b.name = v || b.name; }) }));
    if (!bay.inline && board) {
      g.appendChild(num({ label: 'Place in the line-up', value: bay.col + 1, min: 1, max: 200, step: 1, tip: 'Counted from the first panel. The panels close up in this order.', onChange: v => app.moveBay(bay.id, Math.max(0, Math.round((v || 1) - 1)), bay.side) }));
    } else if (!bay.inline) {
      if (ends || isEnd(bay)) g.appendChild(select({ label: 'Stands', value: bay.end < 0 ? 'start' : bay.end > 0 ? 'end' : 'col', opts: [['col', 'Across the busbar, in a column'], ['start', 'In line, at the start of the busbar'], ['end', 'In line, at the end of the busbar']],
        tip: 'A bay across the busbar takes a column on its front or back. A bay in line runs on from an end of the busbar, the way a line passes straight into it.', onChange: v => app.standBay(bay.id, v) }));
      if (!isEnd(bay)) g.appendChild(two(num({ label: 'Column', value: bay.col + 1, min: 1, max: 200, step: 1, tip: 'Counted from the west end of the busbars (or the start, turned).', onChange: v => app.moveBay(bay.id, Math.max(0, Math.round((v || 1) - 1)), bay.side) }),
        select({ label: 'Side', value: bay.side, opts: [[1, 'Front'], [-1, 'Back']], onChange: v => app.moveBay(bay.id, bay.col, +v) })));
    }
    if (!board && !bay.inline) {
      // Its own width and phase spacing, over its switchyard's or its kind's
      const now = bayFigs(y, bay), def = bayFigs(y, Object.assign({}, bay, { W: 0, p: 0 })), own = (k, label, tip, max) => num({ label, unit: 'm', value: now[k], def: def[k], custom: bay[k] > 0, min: 0.5, max, step: 0.05, tip, onChange: v => set('Change ' + label.toLowerCase(), b => { if (v == null) delete b[k]; else b[k] = v; }) });
      g.appendChild(two(own('W', 'Bay width', 'This bay\u2019s column along the busbars, as wide as the wider of the bays in front and behind. The structure grid and its dimensions follow.', 200),
        own('p', 'Phase spacing', 'Between this bay\u2019s phase centre lines.', 30)));
    }
    for (const e of bay.eq) {
      const connection = lineConnection(bay, e);
      if (connection) g.appendChild(connection);
    }
    // Where its line or cable comes from: a constraint of the site, which Arrange and the checks read
    if (!board) for (const e of bay.eq) { const r = entryField(e); if (r) g.appendChild(r); }
    const fed = app.d.items.filter(i => PLANT.includes(i.type));
    // (a winding another bay or a conductor is on: the reader is asked which stays)
    const feed = (label, f) => askSwap(app, f ? crowdOf(app.d, app.S, Object.assign({ bay: bay.id }, f)) : [], edit => connect(label, f, edit), () => render());
    const connect = (label, f, off) => edit(label, d => { if (off) off(d); const q = findAny(d, bay.id); if (!q) return; if (f) q.bay.feeds = f; else delete q.bay.feeds; });
    if (fed.length || bay.feeds) {
      const to = select({ label: 'Connects to', value: bay.feeds ? bay.feeds.item : '', opts: [['', 'Nothing (ends at its last piece)']].concat(fed.map(i => [i.id, i.desig + ', ' + (DEFS[i.type].short || DEFS[i.type].name)])),
        onChange: v => feed('Connect the bay', v && { item: v, w: bay.feeds ? bay.feeds.w : 'hv' }) });
      g.appendChild(!bay.feeds ? to : two(to, select({ label: 'Winding', value: bay.feeds.w, opts: [['hv', 'HV bushings'], ['lv', 'LV bushings']], onChange: v => feed('Change the winding', { item: bay.feeds.item, w: v }) })));
    }
    wrap.appendChild(g);
    const list = bay.eq.slice().sort((a, b) => a.x - b.x);
    const el = h('div', { class: 'sdb-list' });
    const pn = t => board ? partName(t, gearOf(y), y.Um > 40.5) || DEFS[t].name : DEFS[t].short || DEFS[t].name;
    for (const e of list) el.appendChild(row(e.id, e.desig || DEFS[e.type].desig, pn(e.type) + (e.bus ? ', on ' + busName(y, e.bus) : '') + (e.link ? ', spanned' : ''), board ? null : e.x.toFixed(2) + ' m', [iconBtn('trash', 'Delete ' + (e.desig || 'it'), () => app.remove(e.id))]));
    if (!list.length) el.appendChild(h('div', { class: 'sdb-empty', text: bay.kind === 'spare' ? (board ? 'A spare panel: its place is kept in the line-up. Fit it out when it is needed.' : 'A future bay: the column is kept for it. Add equipment when it is built.') : 'No equipment yet. Drag some in from the Components panel.' }));
    const typeSel = h('select', { class: 'sel-sm', 'aria-label': 'Equipment to add' });
    for (const t of Object.keys(DEFS)) if (DEFS[t].kind === 'bay' && (!board || PANEL_PARTS.includes(t))) typeSel.appendChild(h('option', { value: t, text: pn(t) }));
    wrap.appendChild(group(board ? 'In the panel, from the busbar out' : 'Equipment, from the busbars out', el, h('div', { class: 'sdb-adds' }, typeSel, h('button', { type: 'button', class: 'sdb-add', text: '+ Add', onclick: () => app.addEquipment(typeSel.value, bay.id) }))));
    const cl = board ? null : W.bayConductors(bay);
    if (cl) wrap.appendChild(cl);
    wrap.appendChild(actions(
      btn('Section', () => app.showSection('sec:' + bay.id), 'view'),
      bay.inline ? null : btn('Duplicate', () => app.duplicate(bay.id), 'duplicate'),
      board || bay.inline || !bay.eq.length ? null : btn('Stand on its own', () => app.standAlone(bay.id)),
      delBtn('Delete the bay', bay.id)));
    return wrap;
  }
  function busName(y, id) { const b = y.buses.find(u => u.id === id); return b ? b.name : 'a busbar'; }

  function reviewPanel(R) {
    const [reference, review] = REVIEW[R.defn.type];
    const rows = terminals(R);
    const panel = fold('review', 'Drawing review', { sum: reference },
      h('p', { class: 'field-sub', text: review }),
      h('p', { class: 'field-sub', text: 'Typical dimensions. Verify against the approved outline before construction.' }));
    if (rows.length) {
      const header = ['Point', 'East', 'North', 'Level'].map(text => h('th', { scope: 'col', text }));
      const body = rows.map(([name, p]) => h('tr', null, h('th', { scope: 'row', text: name }),
        p.map((v, k) => h('td', { text: String(Math.round((v + (gridOf(app.d)[k] || 0)) * 1000)) }))));
      panel.appendChild(h('details', { class: 'sdb-terminals' },
        h('summary', { text: 'Where its terminals are (mm)' }),
        h('p', { class: 'field-sub', text: 'On the site\u2019s grid, level above finished ground.' }),
        h('div', null, h('table', null, h('thead', null, h('tr', null, ...header)), h('tbody', null, ...body)))));
    }
    return panel;
  }

  /* ---- Parameters of a component ---- */
  // only: the parameters to show (a switchboard part shows its ratings alone); defs: defaults the
  // model works out beyond the part's own (a panel's rating, a station service cable)
  function params(defn, P, c, apply, { only, defs } = {}) {
    const R = resolveParams(defn, P, c);
    const out = [];
    for (const p of defn.params) {
      if (p.hide || (p.when && !p.when(R)) || (only && !only.includes(p.k))) continue;
      const has = P && P[p.k] !== undefined && P[p.k] !== null && P[p.k] !== '';
      const without = Object.assign({}, P); delete without[p.k];
      const def = defs && defs[p.k] != null ? defs[p.k] : resolveParams(defn, without, c)[p.k];
      if (!has && defs && defs[p.k] != null) R[p.k] = defs[p.k];
      const label = p.label || p.k;
      if (p.opts) out.push(select({ label, value: R[p.k], def, custom: has, opts: p.opts, tip: p.tip, tipOpts: p.tipOpts, onChange: v => apply('Change ' + label.toLowerCase(), PP => { if (v == null) delete PP[p.k]; else PP[p.k] = v; }) }));
      else if (p.text) out.push(text({ label, value: R[p.k], tip: p.tip, onChange: v => apply('Change ' + label.toLowerCase(), PP => { if (!v) delete PP[p.k]; else PP[p.k] = v; }) }));
      else out.push(num({ label, unit: p.unit, value: R2(R[p.k]), def: R2(def), custom: has, min: p.min, max: p.max, step: p.step, tip: p.tip, onChange: v => apply('Change ' + label.toLowerCase(), PP => { if (v == null) delete PP[p.k]; else PP[p.k] = v; }) }));
    }
    // Two narrow fields to a line where both are numbers
    const g = [];
    for (let i = 0; i < out.length; i++) {
      const a = out[i], b = out[i + 1];
      if (b && a.querySelector('input[type=number]') && b.querySelector('input[type=number]')) { g.push(two(a, b)); i++; } else g.push(a);
    }
    return g;
  }

  /* ---- A part of a switchboard panel: its designation, the busbar it plugs onto, its ratings ---- */
  const PANEL_KEYS = ['state', 'Ir', 'Isc', 'Ik', 'ratio', 'cores', 'cls', 'Ur', 'cable'];
  function panelPartPanel(y, bay, e) {
    const defn = DEFS[e.type], c = figs(y), R = app.S.els[e.id], gear = gearOf(y), nm = partName(e.type, gear, y.Um > 40.5) || defn.name;
    const set = (label, fn) => edit(label, d => { const f = findAny(d, e.id); if (f) fn(f.el, f.bay, f.yard); });
    const wrap = h('div');
    wrap.appendChild(crumbs([[y.id, y.name], [bay.id, bay.name]]));
    wrap.appendChild(head(e.type, defn.group, (e.desig || defn.desig) + ', ' + nm, nm + ' in ' + bay.name, 'Inside the panel, where the gear puts it. Its ratings follow the panel until you type your own.'));
    const busOpts = busTieOk(e.type) || e.bus ? [['', 'None']].concat(y.buses.map(b => [b.id, b.name])) : [['', 'None (behind the breaker)']];
    wrap.appendChild(group('In the panel',
      two(text({ label: 'Designation', value: e.desig, tip: 'Letter code, the older DIN 40719-2 kind most utilities keep, in an IEC 81346 tag: Q0 breaker, Q1 busbar disconnector, Q8 earthing, T1 CTs, T5 VTs, X1 cable terminations.', onChange: v => set('Rename ' + (e.desig || 'it'), el => { el.desig = v; }) }),
        select({ label: 'On busbar', value: e.bus || '', opts: busOpts, tip: 'What plugs onto the busbar: the breaker in a metal-clad panel, the three-position switch in a gas-insulated one, a busbar VT.', onChange: v => set('Tie ' + (e.desig || 'it'), el => { if (v) el.bus = v; else delete el.bus; }) }))));
    const apply = (label, fn) => set(label, el => { el.P = Object.assign({}, el.P); fn(el.P); });
    const defs = R ? { Ir: R.P.Ir, cable: R.P.cable } : {};
    const fields = params(defn, e.P, c, apply, { only: PANEL_KEYS, defs });
    wrap.appendChild(group(h('div', { class: 'group-title' }, 'Rating', restore('Every rating back to the panel\'s', () => set('Restore defaults', el => { el.P = {}; }))), ...(fields.length ? fields : [h('div', { class: 'sdb-empty', text: 'Nothing to set: it is sized with its panel.' })])));
    wrap.appendChild(actions(btn('Section', () => app.showSection('sec:' + bay.id), 'view'), delBtn('Delete', e.id)));
    return wrap;
  }

  /* ---- A piece of bay equipment ---- */
  function elPanel(y, bay, e) {
    if (isIndoor(y)) return panelPartPanel(y, bay, e);
    const defn = DEFS[e.type], c = figs(y);
    const set = (label, fn) => edit(label, d => { const f = findAny(d, e.id); if (f) fn(f.el, f.bay, f.yard); });
    const wrap = h('div'), loose = isFree(bay), alone = loose && bay.eq.length < 2;
    wrap.appendChild(crumbs([[y.id, y.name], [bay.id, bay.name]]));
    wrap.appendChild(head(e.type, defn.group, (e.desig || defn.desig) + ', ' + (defn.short || defn.name), defn.name + (alone ? ' on its own, by ' + y.name : ' in ' + bay.name), (alone ? 'Drag it anywhere on the plan and turn it by its handle.' : 'Drag it along the bay on the plan or in the section.') + ' Its sizes follow ' + y.kv + ' kV until you type your own.'));
    // Only what may connect straight to a busbar, or take a span, is offered it (rules.js)
    const busOpts = busTieOk(e.type) || e.bus ? [['', 'None']].concat(y.buses.map(b => [b.id, b.name])) : [['', 'None (it ties through a disconnector)']];
    const spanOk = !EQ_RULES[e.type] || EQ_RULES[e.type].link || e.link;
    const others = spanOk && !loose ? bay.eq.filter(x => x.id !== e.id).sort((a, b) => a.x - b.x) : [];
    wrap.appendChild(group('Placement',
      lineConnection(bay, e),
      entryField(e),
      two(text({ label: 'Designation', value: e.desig, tip: 'Letter code, the older DIN 40719-2 kind most utilities keep, in an IEC 81346 tag: Q0 breaker, Q1/Q2 bus disconnectors, Q9 line disconnector, Q8 earthing, T1 CT, T5 VT, F1 arrester.', onChange: v => set('Rename ' + (e.desig || 'it'), el => { el.desig = v; }) }),
        select({ label: 'Faces', value: e.rot === 180 ? 180 : 0, opts: [[0, 'Outwards'], [180, 'Turned round']], onChange: v => set('Turn ' + (e.desig || 'it'), el => { el.rot = +v; }) })),
      ...(alone ? freePlace(y, bay) : [two(num({ label: 'Along the bay', unit: 'm', value: e.x, min: -200, max: 400, step: 0.05, tip: 'From the bay origin on the busbar axis, outwards.', onChange: v => set('Move ' + (e.desig || 'it'), el => { el.x = v || 0; }) }),
        num({ label: 'Across the bay', unit: 'm', value: e.dy || 0, min: -30, max: 30, step: 0.05, tip: 'Off the bay\u2019s centre line, to the left looking out from the busbars (negative to the right). Its conductors follow it, and the clearance checks judge it where it stands. Alt+drag on the plan moves it this way too.', onChange: v => set('Move ' + (e.desig || 'it') + ' across', el => { if (v) el.dy = Math.round(v * 100) / 100; else delete el.dy; }) }))]),
      loose ? null : select({ label: 'Tied to busbar', value: e.bus || '', opts: busOpts, tip: 'A busbar disconnector drops from the busbar to its terminal.', onChange: v => set('Tie ' + (e.desig || 'it'), el => { if (v) el.bus = v; else delete el.bus; }) }),
      loose ? null : select({ label: 'High-level span from', value: e.link ? e.link.from : '', opts: [['', 'None (in the run)']].concat(others.map(o => [o.id, (o.desig || DEFS[o.type].desig) + ', ' + (DEFS[o.type].short || DEFS[o.type].name)])),
        tip: 'A strung span to this piece from the line side of another, over the busbars: a tee, a coupler return, a transfer bypass.', onChange: v => set('Span to ' + (e.desig || 'it'), el => { if (v) el.link = { from: v }; else delete el.link; }) })));
    const apply = (label, fn) => set(label, el => { el.P = Object.assign({}, el.P); fn(el.P); });
    const pg = group(h('div', { class: 'group-title' }, 'Dimensions and type', restore('Every parameter back to its default for ' + y.kv + ' kV', () => set('Restore defaults', el => { el.P = {}; }))), ...params(defn, e.P, c, apply));
    wrap.appendChild(pg);
    wrap.appendChild(actions(alone ? btn('Duplicate', () => app.duplicate(bay.id), 'duplicate') : btn('Section', () => app.showSection('sec:' + bay.id), 'view'), alone ? null : btn('Stand on its own', () => app.standAlone(e.id)), delBtn('Delete', e.id)));
    return wrap;
  }

  /* ---- An item: a transformer, a building, a mast, a road ---- */
  function itemPanel(it) {
    const defn = DEFS[it.type], [E0, N0] = gridOf(app.d);
    if (defn.route) return routePanel(it);
    const y = (it.yard && app.d.yards.find(v => v.id === it.yard)) || app.d.yards[0];
    const c = y ? figs(y) : Object.assign({}, classOf(132));
    // A transformer whose winding goes over between cable and open bushings takes its bays with it
    const set = (label, fn) => edit(label, d => {
      const i = d.items.find(v => v.id === it.id); if (!i) return;
      const was = i.type === 'tx' ? txCabled(d, i) : null;
      fn(i);
      if (was) retermTx(d, i, was);
    });
    const wrap = h('div');
    wrap.appendChild(crumbs([]));
    wrap.appendChild(head(it.type, defn.group, it.desig + ', ' + (defn.short || defn.name), defn.name, 'Drag it on the plan to move it' + gripWords(defn.grips) + '. Arrow keys nudge it by the snap step (Shift for ten), R turns it, Shift+click adds it to a set.'));
    wrap.appendChild(group('Placement',
      text({ label: 'Designation', value: it.desig, onChange: v => set('Rename ' + it.desig, i => { i.desig = v; }) }),
      two(num({ label: 'East', unit: 'm', value: R3(it.x + E0), min: E0 - 5000, max: E0 + 5000, step: 0.5, onChange: v => set('Move ' + it.desig, i => { i.x = R3((v || 0) - E0); }) }),
        num({ label: 'North', unit: 'm', value: R3(it.y + N0), min: N0 - 5000, max: N0 + 5000, step: 0.5, onChange: v => set('Move ' + it.desig, i => { i.y = R3((v || 0) - N0); }) })),
      two(num({ label: 'Turned', unit: '°', value: it.rot || 0, min: -360, max: 360, step: 15, tip: 'Anticlockwise from its own drawing, seen from above.', onChange: v => set('Turn ' + it.desig, i => { i.rot = ((v || 0) % 360 + 360) % 360; }) }),
        app.d.yards.length ? select({ label: 'Sized for', value: it.yard || (y ? y.id : ''), opts: app.d.yards.map(v => [v.id, v.name]), tip: 'The switchyard whose voltage sets its defaults.', onChange: v => set('Size ' + it.desig, i => { i.yard = v; }) }) : h('div'))));
    const apply = (label, fn) => set(label, i => { i.P = Object.assign({}, i.P); fn(i.P); });
    wrap.appendChild(group(h('div', { class: 'group-title' }, 'Dimensions and rating', restore('Every parameter back to its default', () => set('Restore defaults', i => { i.P = {}; }))), ...params(defn, it.P, c, apply)));
    const feeders = [];
    for (const yy of app.d.yards) for (const b of yy.bays) if (b.feeds && b.feeds.item === it.id) feeders.push([yy, b]);
    if (feeders.length) {
      const l = h('div', { class: 'sdb-list' });
      for (const [yy, b] of feeders) l.appendChild(row(b.id, b.name, yy.name + ', ' + (b.feeds.w === 'lv' ? 'LV' : 'HV') + ' side', null));
      wrap.appendChild(group('Connected bays', l));
    }
    if (it.type === 'tx' || it.type === 'zig') wrap.appendChild(earthing(it));
    if (it.type === 'ner' || it.type === 'zig') {
      const on = app.d.items.find(i => i.ner === it.id || i.et === it.id);
      wrap.appendChild(group('Earths', on ? h('div', { class: 'sdb-list' }, row(on.id, on.desig, DEFS[on.type].name + (it.type === 'zig' ? ', its LV winding' : ', its neutral'), null)) : h('p', { class: 'sdb-insp-desc', text: 'Nothing yet. Drop it on a transformer to earth it, or pick it in the transformer\u2019s Earthing.' })));
    }
    wrap.appendChild(actions(btn('Duplicate', () => app.duplicate(it.id), 'duplicate'), delBtn('Delete', it.id)));
    return wrap;
  }

  // How a transformer's LV neutral is earthed: solidly, through a resistor, or by a zigzag transformer
  function earthing(it) {
    const by = (k, type, none) => {
      const free = app.d.items.filter(i => i.type === type && (i.id === it[k] || !app.d.items.some(t => t.ner === i.id || t.et === i.id)));
      const opts = [['', none], ...free.map(i => [i.id, i.desig]), ...(it[k] && free.some(i => i.id === it[k]) ? [] : [['+', type === 'ner' ? 'A new resistor' : 'A new earthing transformer']])];
      return select({ label: DEFS[type].name.replace(/ \(.*/, ''), value: free.some(i => i.id === it[k]) ? it[k] : '', opts, onChange: v => edit('Earth ' + it.desig, d => {
        const i = d.items.find(q => q.id === it.id);
        if (v === '+') { if (type === 'zig') addEarthing(d, i, 'zig'); else if (i.type === 'zig') addResistor(d, i); else addEarthing(d, i, 'ner'); } else if (v) i[k] = v; else delete i[k];
      }, { place: true }) });
    };
    return group('Earthing', it.type === 'tx' ? by('et', 'zig', 'None') : null, by('ner', 'ner', 'None: solidly earthed'));
  }

  // What its handles do, as the head says it
  function gripWords(G) {
    if (!G) return '';
    const size = G.x || G.y, plan = [size ? 'size' : '', G.rot ? 'turn' : ''].filter(Boolean).join(' or ');
    if (plan && G.z) return ', and its handles to ' + plan + ' it there or set its height in an elevation or 3D';
    if (plan) return ', and its handles to ' + plan + ' it';
    return G.z ? '. Its handle in an elevation or 3D sets its height' : '';
  }

  /* ---- A piece of road or cable trench: drawn, so its place is its ends ---- */
  function routePanel(it) {
    const defn = DEFS[it.type], road = it.type === 'road', word = road ? 'road' : 'trench';
    const set = (label, fn) => edit(label, d => { const i = d.items.find(v => v.id === it.id); if (i) fn(i); });
    const N = app.S && app.S.net && app.S.net[it.id], P = paramsOf(it), [a, b] = endsOf(it, P);
    const f1 = v => v.toFixed(1);
    const END = { dead: road ? 'is a dead end, kerbed' : 'stops at an end wall', open: 'runs out at the edge of the land', through: 'runs straight on', bend: road ? 'turns a corner' : 'meets another at a corner', tee: 'branches off another ' + word, hub: 'meets several others' };
    const wrap = h('div');
    wrap.appendChild(crumbs([]));
    wrap.appendChild(head(it.type, defn.group, it.desig + ', ' + (defn.short || defn.name), defn.name + ', one piece of the network',
      'Drag an end to move it with every end it meets, or the middle dot to bend it. Drag the piece to move it; the pieces joined to it stretch to follow.'));
    const ends = N ? N.ends.map((e, i) => (i ? 'The far end ' : 'The start ') + END[e.kind] + '.').join(' ') : '';
    wrap.appendChild(group('Placement',
      text({ label: 'Designation', value: it.desig, tip: 'Pieces of one road or trench can share a name; the plan labels it once.', onChange: v => set('Rename ' + it.desig, i => { i.desig = v; }) }),
      h('p', { class: 'sdb-insp-desc', text: f1(P.L) + ' m long, from ' + enText(app.d, a) + ' to ' + enText(app.d, b) + '. ' + ends })));
    if (N && N.links.length) {
      const HOW = { end: 'end to end', branch: 'this one branches off it', side: 'branches off this one' }, seen = new Set();
      const l = h('div', { class: 'sdb-list' });
      for (const k of N.links) {
        if (seen.has(k.id)) continue;
        seen.add(k.id);
        const o = app.d.items.find(i => i.id === k.id);
        if (o) { const Q = app.S.items[o.id]; l.appendChild(row(o.id, o.desig, (HOW[k.how] || '') + (Q && Q.P.L > 0 ? ', ' + f1(Q.P.L) + ' m long' : ''), null)); }
      }
      wrap.appendChild(group('Joined to', l));
    }
    // What a trench carries (cables.js), and what a drawn cable runs in
    const C = app.S && app.S.cables;
    if (it.type === 'trench' && C && C.byPiece[it.id]) {
      const B = C.byPiece[it.id], l = h('div', { class: 'sdb-list' });
      const seen = new Map();
      for (const i of B.cables) { const cb = C.list[i], k = cb.from.name + ' to ' + cb.to.name + ', ' + cb.why.toLowerCase(); seen.set(k, (seen.get(k) || 0) + cb.n); }
      for (const [k, n] of seen) l.appendChild(h('div', { class: 'sdb-row' }, h('span', { class: 'sdb-row-main' }, h('span', { class: 'sdb-row-name', text: k }), h('span', { class: 'sdb-row-sub', text: n + (n === 1 ? ' cable' : ' cables') }))));
      if (!seen.size) l.appendChild(h('div', { class: 'sdb-empty', text: 'No cable runs through it: nothing it reaches needs one on the way to the control building. Join it to plant that does, or delete it.' }));
      wrap.appendChild(group('Carries' + (B.n ? ' ' + B.n + ' cables, ' + Math.round(B.fill * 100) + '% full' : ''), h('p', { class: 'field-sub', text: 'Routed along the trenches from the plant each cable serves, by the shortest way. Keep a trench under ' + Math.round(CABLE_FULL * 100) + '% full at concept stage.' }), l));
    }
    const c = Object.assign({}, classOf(132));
    const apply = (label, fn) => set(label, i => { i.P = Object.assign({}, i.P); fn(i.P); });
    wrap.appendChild(group(h('div', { class: 'group-title' }, 'Dimensions', restore('Every parameter back to its default', () => set('Restore defaults', i => { i.P = { L: i.P.L }; }))), ...params(defn, it.P, c, apply)));
    wrap.appendChild(actions(btn('Draw more ' + (road ? 'road' : 'trench'), () => app.startRoute(it.type), 'edit'), delBtn('Delete', it.id)));
    return wrap;
  }

  // The findings in, after the panel was drawn: the rows' marks brought up to date, nothing else touched
  function marks() {
    for (const r of host.querySelectorAll('[data-sev]')) { const s = sevOf(r.dataset.sev); r.classList.toggle('is-err', s === 'is-err'); r.classList.toggle('is-warn', s === 'is-warn'); }
  }
  return { render, marks };
}
