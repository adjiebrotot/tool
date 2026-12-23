/* Properties of conductors: one run by hand, one of a bay's own, the list of a bay's conductors and
   the connection points of a piece of equipment or plant (conductors.js). */

import { points, pointOf, wiresOf, wireYard, runsOf, runWords, wireWords, runByHand, refIs, takesWords as takes, accepts, validPoints, hasLevel, kvWords, circuitsAt, heldBy, heldWords, heldRef } from '../conductors.js';
import { CONN_KINDS, overhead } from '../parts/connection.js';
import { DEFS } from '../library.js';
import { bundleN } from '../parts/structures.js';
import { figs, findAny, gridOf } from '../model.js';
import { h, num, text, select, group, two, iconBtn, fold } from './fields.js';

const r2 = v => Math.round(v * 100) / 100, r3 = v => Math.round(v * 1000) / 1000;
const KIND = Object.fromEntries(CONN_KINDS);
// What a connection point is made for, in words
export const takesWords = p => (p.takes.length ? 'Takes ' + takes(p) : 'Kept for the conductor on it') + (p.kv ? ', ' + kvWords(p.kv) : '');

export function createWirePanel(app, kit) {
  const { head, crumbs, btn, actions, delBtn, row, params, edit } = kit;

  /* ---- A conductor run by hand ---- */
  function wirePanel(w) {
    const R = app.S.wires[w.id], P = R.P, over = overhead(P.kind), bend = P.kind === 'cond' || P.kind === 'tube', [E0, N0] = gridOf(app.d);
    const set = (label, fn, o) => edit(label, d => { const f = findAny(d, w.id); if (f) fn(f.wire, d); }, o);
    const wrap = h('div');
    wrap.appendChild(crumbs([]));
    wrap.appendChild(head('wire:' + P.kind, 'wire', w.desig + ', ' + KIND[P.kind].toLowerCase(), wireWords(app.d, w),
      app.view === 'sld' ? 'Joined at its two ends. Its route is on the plan, where the ends' + (bend ? ' and the bends' : '') + ' are dragged.' : 'Drag an end onto another connection point that suits it' + (bend ? ', a bend to move it, or a run of it to pull a bend out. Double-click a bend to take it out.' : '.')));
    const ends = ['a', 'b'].map((k, i) => {
      const p = R.ends[i], e = w[k], name = i ? 'Far end' : 'Start';
      if (p) {
        return h('div', { class: 'sdb-end' }, h('div', { class: 'sdb-end-t' }, h('span', { text: name }), h('button', { type: 'button', class: 'sdb-link', text: p.label, onclick: () => app.select(p.o) })),
          h('p', { class: 'field-sub', text: takesWords(p) + '.' }),
          p.t === 'u' ? num({ label: 'Along the busbar', unit: 'm', value: r2(p.u), min: 0, max: 2000, step: 0.1, onChange: v => set('Move an end of ' + w.desig, q => { q[k].u = v || 0; }) }) : null);
      }
      const at = [w.x + e.at[0], w.y + e.at[1]];
      const put = (j, v) => set('Move an end of ' + w.desig, q => { q[k].at = q[k].at.slice(); q[k].at[j] = r3((v || 0) - (j ? N0 + q.y : E0 + q.x)); });
      return h('div', { class: 'sdb-end' }, h('div', { class: 'sdb-end-t' }, h('span', { text: name }), h('span', { class: 'sdb-end-loose', text: 'Loose' })),
        h('div', { class: 'sdb-end-at' }, num({ label: 'East', unit: 'm', value: r3(at[0] + E0), min: E0 - 5000, max: E0 + 5000, step: 0.5, onChange: v => put(0, v) }),
          num({ label: 'North', unit: 'm', value: r3(at[1] + N0), min: N0 - 5000, max: N0 + 5000, step: 0.5, onChange: v => put(1, v) }),
          num({ label: 'Height', unit: 'm', value: r2(R.route[i ? R.route.length - 1 : 0][2]), min: -5, max: 60, step: 0.1, onChange: v => set('Raise an end of ' + w.desig, q => { q[k].z = v; }) })));
    });
    wrap.appendChild(group('Connects', text({ label: 'Designation', value: w.desig, onChange: v => set('Rename ' + w.desig, q => { q.desig = v || q.desig; }) }), level(w, R, set), ...ends));
    wrap.appendChild(routeGroup(w, R, set, over));
    // (what it is: only what both its ends take)
    const can = k => k === P.kind || R.ends.every(p => !p || accepts(p, k));
    const defn = Object.assign({}, DEFS.wire, { params: DEFS.wire.params.map(p => p.k === 'kind' ? Object.assign({}, p, { opts: p.opts.filter(([k]) => can(k)) }) : p) });
    const c = figs(wireYard(app.d, w) || {}), apply = (label, fn) => set(label, q => { q.P = Object.assign({}, q.P); fn(q.P); });
    wrap.appendChild(group(h('div', { class: 'group-title' }, 'What it is', h('button', { type: 'button', class: 'sdb-link', text: '↺ Restore defaults', title: 'Every parameter back to its default for its kind', onclick: () => set('Restore defaults', q => { const { kind, kv } = q.P; q.P = {}; if (kind) q.P.kind = kind; if (kv) q.P.kv = kv; }) })),
      ...params(defn, w.P, c, apply, { defs: { z: R.z } }),
      app.d.yards.length > 1 ? select({ label: 'Sized for', value: (wireYard(app.d, w) || {}).id, opts: app.d.yards.map(v => [v.id, v.name]), tip: 'The switchyard whose voltage sets its size, spacing and clearances.', onChange: v => set('Size ' + w.desig, q => { q.yard = v; }) }) : null));
    wrap.appendChild(actions(btn('Run another', () => app.startWire(P.kind), 'edit'), delBtn('Delete', w.id)));
    return wrap;
  }
  /* Its voltage level: what its ends are at. Typed only where neither says (a conductor of an older
     design with nothing at its ends) */
  function level(w, R, set) {
    if (!hasLevel(R.P.kind)) return h('p', { class: 'field-sub', text: R.P.kind === 'ctrl' ? 'Voltage level: signals and auxiliary supplies.' : 'Voltage level: earth potential.' });
    if (R.ends.some(p => p && p.kv)) return h('p', { class: 'field-sub', text: 'Voltage level: ' + (R.kv ? kvWords(R.kv) : 'not set') + ', from the points it is on.' });
    return num({ label: 'Voltage level', unit: 'kV', value: R.kv, min: 0.1, max: 1200, step: 0.1, tip: 'Neither end says what voltage it is at.', onChange: v => set('Set the voltage of ' + w.desig, q => { q.P = Object.assign({}, q.P); if (v) q.P.kv = v; else delete q.P.kv; }) });
  }
  function routeGroup(w, R, set, over) {
    const [E0, N0] = gridOf(app.d), drawn = !!w.pts, run = R.out.run, via = (R.via || []).map(id => (findAny(app.d, id) || { item: {} }).item.desig).filter(Boolean);
    const said = (drawn ? 'Bent by hand' : over ? 'Routed by the tool' : via.length ? 'In ' + via.join(', ') : 'Buried direct') + ', ' + run.toFixed(1) + ' m' + (over && R.z != null ? ', at ' + R.z.toFixed(1) + ' m' : '') + (R.posts && R.posts.length ? ', on ' + R.posts.length + ' post insulators' : '') + '.';
    const g = group('Route', h('p', { class: 'field-sub', text: said + (!drawn && R.bad ? ' No way there keeps every clearance: this is the nearest to it. Bend it by hand, or move an end.' : '') }));
    if (drawn) {
      const cell = (i, j, v, lab) => { const el = h('input', { type: 'number', step: j === 2 ? 0.1 : 0.5, value: v == null ? '' : v, placeholder: j === 2 ? r2(R.z != null ? R.z : 0.9) : '', 'aria-label': lab + ' of bend ' + (i + 1) }); el.addEventListener('change', () => set('Move a bend of ' + w.desig, q => { const p = q.pts[i].slice(), n = el.value === '' ? null : +el.value; if (j === 2) { if (n == null) p.length = 2; else p[2] = Math.max(-5, Math.min(60, n)); } else if (n != null) p[j] = r3(n - (j ? N0 + q.y : E0 + q.x)); q.pts[i] = p; })); return h('td', null, el); };
      const body = w.pts.map((p, i) => h('tr', null, h('th', { scope: 'row', text: String(i + 1) }), cell(i, 0, r2(w.x + p[0] + E0), 'East'), cell(i, 1, r2(w.y + p[1] + N0), 'North'), cell(i, 2, p[2], over ? 'Height' : 'Depth'),
        h('td', null, iconBtn('trash', 'Take bend ' + (i + 1) + ' out', () => set('Take a bend out of ' + w.desig, q => { q.pts.splice(i, 1); if (!q.pts.length) delete q.pts; })))));
      g.appendChild(h('table', { class: 'sdb-bends' }, h('thead', null, h('tr', null, ...['Bend', 'East', 'North', over ? 'Height' : 'Depth', ''].map(t => h('th', { scope: 'col', text: t })))), h('tbody', null, ...body)));
      g.appendChild(h('div', { class: 'sdb-adds' }, h('button', { type: 'button', class: 'sdb-add', text: 'Route it again', title: 'The bends taken out, and the way found by the tool', onclick: () => set('Route ' + w.desig, q => { delete q.pts; }) })));
    }
    return g;
  }

  /* ---- One of a bay's own conductors ---- */
  function runPanel(f) {
    const { bay, yard: y, key } = f, r = runsOf(app.S, bay.id).find(q => q.key === key), own = (bay.runs && bay.runs[key]) || {}, nm = runWords(app.d, key);
    const wrap = h('div'), c = app.S.yards.find(v => v.id === y.id).c;
    const set = (label, fn) => edit(label, d => { const b = findAny(d, bay.id).bay, o = Object.assign({}, (b.runs || {})[key]); fn(o); b.runs = Object.assign({}, b.runs); if (Object.keys(o).length) b.runs[key] = o; else delete b.runs[key]; if (!Object.keys(b.runs).length) delete b.runs; });
    wrap.appendChild(crumbs([[y.id, y.name], [bay.id, bay.name]]));
    const kind = !r || r.off ? own.k || 'cond' : r.kind;
    wrap.appendChild(head('wire:' + kind, 'wire', nm, (r && !r.off ? KIND[kind] : 'Conductor') + ' in ' + bay.name, !r ? 'It is no longer in the bay.' : r.off ? 'Taken out. Nothing joins the two unless a conductor is run by hand.' : 'The tool runs it as the bay is laid out. Give it a size of its own, or take it over and bend it as you like.'));
    if (r && !r.off) {
      const cable = r.kind === 'cable', d0 = r.d0, n0 = bundleN(c.Um);
      wrap.appendChild(group('What it is', h('p', { class: 'field-sub', text: (r.phases > 1 ? r.phases + ' phases, ' : '') + r.len.toFixed(1) + ' m each.' }),
        cable ? null : select({ label: 'Conductor', value: own.k || '', opts: [['', 'As the bay is laid out'], ['cond', 'Flexible'], ['tube', 'Tubular']], onChange: v => set('Change a conductor', o => { if (v) o.k = v; else delete o.k; }) }),
        two(num({ label: 'Diameter', unit: 'mm', value: own.d || d0, def: d0, custom: !!own.d, min: 5, max: 400, step: 1, onChange: v => set('Size a conductor', o => { if (v) o.d = v; else delete o.d; }) }),
          cable ? h('div') : r.kind === 'tube' ? h('div') : num({ label: 'Conductors per phase', value: r.n, def: n0, custom: !!own.n, min: 1, max: 6, step: 1, onChange: v => set('Size a conductor', o => { if (v) o.n = v; else delete o.n; }) })),
        text({ label: 'Make', value: own.spec || '', tip: 'What it is made of, for the schedule (AAC 800 mm\u00b2, 6063-T6 tube).', onChange: v => set('Name a conductor', o => { if (v) o.spec = v; else delete o.spec; }) })));
    }
    const hand = () => { let id = null; app.commit('Run ' + nm + ' by hand', d => { const w = runByHand(d, app.S, bay.id, key); if (w) id = w.id; }); if (id) app.select(id); else app.toast('One end of it is on another conductor, not on a connection point. Take it out and run one in its place.', 'warn'); };
    if (r && r.off) wrap.appendChild(actions(btn('Put it back', () => set('Put a conductor back', o => { delete o.off; }), 'edit')));
    else if (r) wrap.appendChild(actions(btn('Take it over', hand, 'edit'), delBtn('Take it out', f.id)));
    return wrap;
  }
  // The conductors of a bay: its own, and those run by hand that end in it
  function bayConductors(bay) {
    const own = runsOf(app.S, bay.id), ids = new Set(bay.eq.map(e => e.id)), hand = wiresOf(app.d).filter(w => [w.a, w.b].some(e => ids.has(e.o)));
    if (!own.length && !hand.length) return null;
    const l = h('div', { class: 'sdb-list' });
    for (const r of own) l.appendChild(row(bay.id + '~' + r.key, runWords(app.d, r.key), r.off ? 'taken out' : r.kind === 'tube' ? 'tube' : r.kind === 'cable' ? 'cable' : 'conductor', r.off ? null : r.len.toFixed(1) + ' m'));
    for (const w of hand) l.appendChild(row(w.id, w.desig + ' ' + wireWords(app.d, w), 'run by hand', app.S.wires[w.id].out.run.toFixed(1) + ' m', [iconBtn('trash', 'Delete ' + w.desig, () => app.remove(w.id))]));
    return fold('conds', 'Conductors', { sum: String(own.filter(r => !r.off).length + hand.length) }, l);
  }

  /* ---- The connection points of a piece ---- */
  function connections(id) {
    // (one that takes nothing of its own shows where an older design has a conductor on it)
    const list = points(app.S).filter(p => p.o === id && !p.as && (p.takes.length || wiresOf(app.d).some(w => [w.a, w.b].some(e => refIs(e, p)))));
    if (!list.length) return null;
    const l = h('div', { class: 'sdb-list' });
    for (const p of list) {
      // (all that is on it, whoever ran it, and how much of its room that takes)
      const on = heldBy(app.d, app.S, p), c = p.slots || p.supply ? circuitsAt(app.d, app.S, p) : null;
      const room = !c ? '' : p.slots ? ', ' + c.n + ' of ' + p.slots + ' in use' : ', ' + c.in.length + ' of ' + p.supply + ' LV suppl' + (p.supply > 1 ? 'ies' : 'y') + ' in';
      const nm = p.label.includes(', ') ? p.label.split(', ').slice(1).join(', ') : p.label.replace(/^\S+ /, '');
      l.appendChild(h('div', { class: 'sdb-pt' }, h('div', { class: 'sdb-pt-t' }, h('b', { text: nm.charAt(0).toUpperCase() + nm.slice(1) }), h('span', { class: 'field-sub' + (c && (p.slots ? c.n > p.slots : c.in.length > p.supply) ? ' is-over' : ''), text: takesWords(p) + room }),
        ...on.map(e => h('button', { type: 'button', class: 'sdb-link', text: heldWords(app.d, e).replace(/^./, v => v.toUpperCase()), onclick: () => app.select(heldRef(e)) }))),
        p.takes.length ? h('button', { type: 'button', class: 'btn-secondary btn-sm', text: 'Connect', title: 'Run a conductor from here', onclick: () => connect(p) }) : null));
    }
    return fold('points', 'Connection points', { sum: String(list.length) }, l);
  }
  // From a point: the first kind it takes that has somewhere to go, or the first with the reason why not
  function connect(p) {
    const q = pointOf(app.S, { o: p.o, t: p.t }), k = p.takes.find(v => validPoints(app.d, app.S, v, q).length);
    app.startWire(k || p.takes[0], { o: p.o, t: p.t });
  }
  return { wirePanel, runPanel, bayConductors, connections };
}
