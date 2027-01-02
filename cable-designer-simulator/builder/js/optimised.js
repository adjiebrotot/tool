/* The Optimised cables of the page. The engine picks (engine/optimise.js); this draws the picks into the document,
   keeps the estimate up with what is typed, and shows them: the card on the drawing, and the card of a result. */

import { h, show } from './dom.js';
import { fillCable } from './engine/cable.js';
import { circuitI } from './engine/rating.js';
import { drawInto, cleanOpt } from './engine/optimise.js';
import { toCSV } from './engine/catalogue.js';
import { template } from './templates.js';
import { download, slug } from './project.js';
import { clean, clone, newId, nextName, solveKey } from './model.js';
import * as W from './picks.js';

const bare = ({ id, name, opt, ...c }) => JSON.stringify(c), TAG = { est: 'Estimated', proved: 'Proved', none: 'Nothing passes' };
export const tag = k => h('span', { class: 'cds-tag is-' + k, text: TAG[k] });
/* Is the reader in the middle of typing in there? Redrawing it would lose what is typed. */
export const typing = box => { const a = document.activeElement; return !!a && box.contains(a) && (a.tagName === 'TEXTAREA' || a.tagName === 'INPUT' && !['checkbox', 'radio', 'range'].includes(a.type)) && a.value !== a.defaultValue; };
/* A document as the reader typed it, for the history: an Optimised cable's layers are the pick, which is no input */
const typed = d => JSON.stringify({ ...d, cables: d.cables.map(c => c.opt ? { id: c.id, name: c.name, U: c.U, opt: { ...c.opt, pick: null } } : c) });
export const sameInputs = (d, was) => JSON.stringify(d) === was || d.cables.some(c => c.opt) && typed(d) === typed(JSON.parse(was));
/* A new one: the ready 132 kV cable with the settings at their defaults. It is laid on a current, as it needs one to aim for. */
export function addOptimised(d) { const c = clean({ cables: [{ ...template('hv132-630cu'), tpl: null, name: nextName(d.cables, 'Optimised cable'), opt: cleanOpt({}) }] }).cables[0]; c.id = newId(d, 'k'); d.cables.push(c); return c.id; }

/* Another ready cable to start a custom construction from. One of other cores brings its layers, as the circuits are laid by them. */
export function startFrom(c, id) { c.opt.try.from = id; const n = clean({ cables: [template(id)] }).cables[0]; if (n.cores !== c.cores) for (const k in n) if (!['id', 'name', 'U', 'opt', 'tpl'].includes(k)) c[k] = n[k]; }

/* o: { box: the card on the drawing, over: the card it gives way to, push(json, label): a step in the history, shown(): the panels that show a pick } */
export function createOptimised(app, { box, over, push, shown }) {
  const all = () => app.d.cables.filter(c => c.opt), serving = id => app.d.circuits.filter(c => c.on !== false && c.cable === id), need = c => c.load.mode === 'amp' ? 0 : circuitI(app.d, c);

  /* ---- The estimate ---- by the formulas, in a worker of its own, 150 ms after the last change */
  let worker = null, job = null, runs = 0, due = 0, late = 0, next = false, asked = null, kept = null, opened = true;
  const end = () => { if (worker) worker.terminate(); worker = null; job = null; clearTimeout(late); late = 0; };
  function boot() { const w = new Worker(new URL('./engine/estimate.js', import.meta.url), { type: 'module' }); w.onmessage = ({ data }) => heard(data); w.onerror = e => { e.preventDefault(); const j = job; end(); if (j) land(j.key, [], 'The estimate could not start in this browser.'); }; return w; }
  function send() {
    due = 0; if (app.fresh() || !app.picking()) { next = false; return; } if (job) { next = true; late ||= setTimeout(() => { end(); send(); }, Math.max(0, 1000 - (performance.now() - job.at))); return; }   // one that takes over a second gives way to the newer
    next = false; worker ||= boot(); job = { id: ++runs, key: app.key, at: performance.now() }; worker.postMessage({ id: job.id, doc: app.d });
  }
  function heard({ id, picks, error }) { if (!job || id !== job.id) return; const { key } = job; job = null; clearTimeout(late); late = 0; if (next) send(); else land(key, picks || [], error); }
  function land(key, picks, error) { if (key !== app.key || app.fresh()) return; app.est = { key, picks, error }; if (app.key !== kept && draw(picks)) app.refresh(app.stage.busy, true); else { card(); shown(); } }

  /* ---- The picks in the document ---- no step in the history. Returns whether a layer moved */
  function draw(picks) { let moved = false; for (const p of picks) { const c = app.d.cables.find(q => q.id === p.id); if (!c?.opt || !p.cable) continue; const n = fillCable(drawInto({ cables: [c] }, p).cables[0]), same = bare(n) === bare(c); if (same && JSON.stringify(n.opt.pick) === JSON.stringify(c.opt.pick)) continue; app.d = { ...app.d, cables: app.d.cables.map(q => q === c ? n : q) }; moved ||= !same; } return moved; }
  /* After each change, once app.key is known: the picks of the result when it is fresh, else those of the estimate, which is asked for again.
     A design that was opened with a proved pick keeps it while nothing it stands on changes. */
  function sync() {
    const L = all(); if (opened) { opened = false; kept = L.some(c => c.opt.pick?.proved) ? app.key : null; } if (!L.length) { asked = null; clearTimeout(due); due = 0; return; } const fresh = app.fresh();
    if (fresh) draw(app.res.out.opt || []); else if (app.key !== kept) { if (app.est?.key === app.key) draw(app.est.picks); for (const c of app.d.cables) if (c.opt?.pick?.proved) c.opt.pick = { ...c.opt.pick, proved: false }; }
    if (asked === app.key) return; asked = app.key; clearTimeout(due); due = fresh ? 0 : setTimeout(send, 150);
  }
  /* What is being dragged is rebuilt from the document it started from: the picks made since stay */
  const carry = d => { if (d.cables.some(c => c.opt)) d.cables = d.cables.map(c => c.opt && app.d.cables.find(q => q.id === c.id && q.opt) || c); return d; };
  const findings = () => all().flatMap(c => { const L = serving(c.id); return !L.length ? [] : [...L.filter(q => !(need(q) > 0)).map(q => ({ sev: 'e', msg: `${q.name} needs a load: type what it has to carry.`, ids: [q.id] })), ...(c.opt.method === 'list' && !c.opt.list.rows.length ? [{ sev: 'e', msg: `${c.name} has no cables to pick from.`, ids: [c.id] }] : [])]; });

  /* A design for a Share link: of a list of over 100 cables, the first 100 that pass in the order of the goal, then those nearest to the pick */
  const light = d => ({ ...d, cables: d.cables.map(c => {
    const l = c.opt?.list, n = l?.rows.length, MOST = 100; if (!(n > MOST)) return c; const p = app.pickOf(c.id)?.p, k = c.opt.pick, at = p?.pick ? p.rows.indexOf(p.pick) : -1, ok = r => r.state === 'pick' || r.state === 'more';
    const order = at < 0 ? l.rows.map((_, i) => i + 1) : [...p.rows.filter(ok), ...p.rows.slice(0, at).filter(r => !ok(r)).reverse(), ...p.rows.slice(at).filter(r => !ok(r))].map(r => r.i), keep = new Set([...(k?.row ? [k.row] : []), ...order].slice(0, MOST + 1)); if (keep.size > MOST) keep.delete([...keep].pop()); const I = [...keep].sort((a, b) => a - b);
    return { ...c, opt: { ...c.opt, list: { ...l, rows: I.map(i => l.rows[i - 1]), of: Math.max(n, l.of || 0) }, pick: k?.row ? { ...k, row: I.indexOf(k.row) + 1 } : k } };
  }) });

  app.picking = () => app.d.circuits.some(c => c.on !== false && app.d.cables.find(q => q.id === c.cable)?.opt);

  /* ---- What is known of one ---- state: 'idle' (not laid), 'load' and 'list' (it waits for them), 'wait' (no estimate yet), 'est', 'proved', 'none'.
     p: the pick it stands on, r: its row, name: what is drawn, carries(circuit id) in A. */
  app.pickOf = id => {
    const c = app.d.cables.find(q => q.id === id), o = c?.opt; if (!o) return null; const mine = serving(id), loads = mine.map(need), top = Math.max(...loads), v = { id, c, o, mine, loads, p: null, r: null, name: W.named(o), carries: z => v.r ? v.r.I?.[v.p.loads.findIndex(l => l.id === z)] ?? null : o.pick?.carries ? o.pick.carries * (loads[mine.findIndex(q => q.id === z)] / top || 1) : null };
    const is = (state, p = null, r = p?.pick || null) => Object.assign(v, { state, p, r }); if (!mine.length) return is('idle'); if (loads.some(q => !(q > 0))) return is('load'); if (o.method === 'list' && !o.list.rows.length) return is('list');
    const fresh = app.fresh() && app.res.out.opt?.find(q => q.id === id); if (fresh) return is(fresh.pick ? 'proved' : 'none', fresh); const est = app.est?.key === app.key && app.est.picks.find(q => q.id === id) || null;
    if (app.key === kept && o.pick?.proved) { const q = est && was(est, o.pick, top); return q ? is('proved', q) : is('proved'); } return est ? is(est.pick ? 'est' : 'none', est) : is(app.est?.key === app.key && app.est.error ? 'fail' : 'wait');
  };
  /* The estimate's table with the proved pick of a file in it: what comes before it in the order was found too small when it was solved */
  function was(p, k, top) { const at = p.rows.findIndex(r => k.row ? r.i === k.row : r.mat === k.metal && r.area === k.size && r.screen === k.screen); if (at < 0 || !k.carries) return null; const rows = p.rows.map((r, i) => i === at ? { ...r, state: 'pick', why: null, solved: true, old: true, I: p.loads.map(l => k.carries * l.I / top) } : r.state === 'pick' || r.state === 'more' ? { ...r, state: i < at ? 'small' : 'more' } : r); return { ...p, rows, pick: rows[at], none: null, drawn: rows[at].i, cheaper: rows.slice(0, at).reverse().find(r => r.state !== 'bad')?.i ?? null }; }
  /* The line of it in the list of cables */
  app.pickLine = id => { const v = app.pickOf(id), t = v && { load: 'Needs a load', list: 'Needs a list', none: 'Nothing passes' }[v.state]; if (!v || v.state === 'idle') return null; if (t || !v.name) return t || null; const I = Math.max(...v.mine.map(q => v.carries(q.id) || 0)), n = v.o.method === 'list' ? v.name.name : W.size(v.name.mat, v.name.area); return I ? `${n}, ${v.state === 'proved' ? '' : 'about '}${W.amps(I)} A` : n; };

  /* ---- The card on the drawing ---- */
  let said = '', on = null;
  const btn = (t, f, c = 'btn-secondary', act) => h('button', { type: 'button', class: c, 'data-opt-act': act, text: t, onclick: f });
  function card() {
    const L = app.d.circuits.filter(c => c.on !== false && app.d.cables.some(q => q.id === c.cable && q.opt)), c = L.find(q => q.id === app.sel?.id) || L[0], hide = !c || app.view !== 'lay' || !over.hidden; box.hidden = hide; if (hide) { said = ''; return; }
    const v = app.pickOf(c.cable), near = v.state !== 'proved'; if (v.state === 'wait' && said && on === c.id) return; on = c.id;   // (the last one stays until the new one is there)
    const I = v.carries(c.id), all = { load: [c.name, `Type what ${c.name} has to carry`], list: [c.name, 'Add the cables you can buy, and the tool picks one.', 'list'], wait: [c.name, 'Choosing the cable'], fail: [c.name, 'This layout has no estimate. Simulate picks the cable.'], none: [`${c.name}: no cable passes`, v.state === 'none' ? W.stopped(v.p, v.o).filter(Boolean).join(' ') : '', 'none'] }[v.state] || [`${c.name}: ${W.sizeFull(v.name.mat, v.name.area)}`, I === null ? '' : `Carries ${near ? 'about ' : ''}${W.amps(I)} A. You need ${W.amps(need(c))} A.`, v.state], hint = v.state === 'est' ? app.stale ? 'The layout changed' : 'Press Simulate to prove it' : '', key = all.join('|') + hint + c.cable; if (key === said) return; said = key;
    box.replaceChildren(...[h('div', { class: 'cds-ask-t', text: all[0] }), all[1] ? h('div', { class: 'cds-opt-say', text: all[1] }) : null, TAG[all[2]] ? h('div', { class: 'cds-opt-tags' }, tag(all[2]), hint ? h('span', { class: 'cds-muted', text: hint }) : null, all[2] === 'none' ? btn('Open the limits', () => app.editCable(c.cable, 'must'), 'btn-secondary', 'limits') : null) : null, all[2] === 'list' ? btn('Open the list', () => app.editCable(c.cable, 'from'), 'btn-primary', 'open') : null].filter(Boolean));
  }

  /* ---- Keep this cable ---- an ordinary cable from here on, and the result it was proved with stays fresh */
  app.keepCable = id => { const v = app.pickOf(id); if (!v || !v.name || v.state !== 'est' && v.state !== 'proved') return false; const was = JSON.stringify(app.d), fresh = app.fresh(), old = app.key; app.d = clone(app.d); const c = app.d.cables.find(q => q.id === id); c.name = W.withMaker(v.name.maker, v.name.name).slice(0, 80); delete c.opt; if (fresh) { app.res.also = [...(app.res.also || []), old]; app.res.key = solveKey(app.d); } push(was, 'Keep this cable'); app.refresh(); return true; };
  app.useMethod = (id, m) => app.edit(d => { d.cables.find(c => c.id === id).opt.method = m; }, 'Edit the cable');
  app.listFile = (o, name) => download(new Blob(['\ufeff' + toCSV(o.list.rows)], { type: 'text/csv;charset=utf-8' }), slug(name) + '-list.csv');

  /* ---- The card of a result ---- in the Simulation tab, and in the editor's Picked. o.keep: what Keep this cable does */
  const part = (t, ...k) => h('div', { class: 'cds-opt-part' }, h('h4', { text: t }), ...k), bar = (name, text, share, ok, mid) => h('div', { class: 'cds-opt-bar' + (ok ? '' : ' is-no') }, h('span', { text: name }), mid ? h('span', { class: 'cds-muted', text: mid }) : null, h('b', { text }), h('i', null, h('i', { style: `width:${(Math.max(0, Math.min(1, share || 0)) * 100).toFixed(1)}%` })));
  app.pickCard = (v, o = {}) => {
    const { p, r, c } = v, d = app.d, set = v.o, acts = k => h('div', { class: 'cds-insp-acts' }, k), box = (...k) => h('section', { class: 'cds-opt-card', 'data-opt-card': v.id, 'aria-label': c.name }, o.name ? h('div', { class: 'cds-opt-of', text: c.name }) : null, ...k); if (!p) return null;
    if (v.state === 'none') {
      const [a, b] = W.stopped(p, set), n = Object.entries(p.counts || {}), D = W.drawnFor(d, p); return box(h('div', { class: 'cds-opt-top' }, tag('none')), h('div', { class: 'cds-opt-name', text: set.method === 'list' ? 'No cable in the list passes' : 'No cable it can build passes' }), h('div', { class: 'cds-opt-say' }, h('div', { text: a }), b ? h('div', { text: b }) : null),
        n.length ? part('What each limit leaves by itself', ...n.map(([k, q]) => bar(W.LIM[k].name, `${q.ok} of ${q.of}`, q.ok / q.of, q.ok > 0, W.askedFor(p, k, set)))) : null, D ? part('Drawn for now', h('div', { class: 'cds-opt-say', text: D[0] }), D[1] ? h('div', { class: 'cds-opt-short', text: D[1] }) : null) : null,
        acts([btn('Open the limits', () => app.editCable(v.id, 'must'), 'btn-primary', 'limits'), set.method === 'list' ? btn('Use Custom construction', () => app.useMethod(v.id, 'custom'), 'btn-secondary', 'custom') : null]));
    }
    const about = v.state === 'proved' ? '' : 'about ', many = p.loads.length > 1, why = W.whyNot(d, p, set), at = p.rows.indexOf(r), next = p.rows.slice(at + 1).filter(q => q.state === 'more').slice(0, 2), B = W.bars(d, p, set), T = j => W.tempOf(d, p, r, j), n = p.solves;
    return box(h('div', { class: 'cds-opt-top' }, tag(v.state), h('span', { class: 'cds-muted', text: `${W.amps(p.n)} compared${n ? `, ${n} solved in full` : ''}` })), h('div', { class: 'cds-opt-name' }, h('span', { text: W.withMaker(W.makerOf(set, r), r.name) }), h('span', { text: W.money(r.cost, p.currency) + '/m' })),
      h('div', { class: 'cds-opt-say' }, p.loads.map((l, j) => h('div', { text: `${many ? l.name + ' carries' : 'Carries'} ${about}${r.I ? W.amps(r.I[j]) : '–'} A. At your ${W.amps(l.I)} A ${set.limits.daily ? 'its day peaks' : 'it runs'} at ${r.old ? 'about ' : about}${show(T(j), 1)} °C.` }))),
      why ? part(`Why not the next ${{ diameter: 'smaller', losses: 'with lower losses' }[p.goal] || 'cheaper'}`, h('div', { class: 'cds-opt-say', text: why })) : null, B.length ? part('Your limits', ...B.map(q => bar(...q))) : null,
      next.length ? part('Next in the list', h('table', { class: 'cds-opt-next' }, h('tbody', null, next.map(q => h('tr', null, h('td', { text: q.name }), h('td', { text: q.I ? '≈ ' + W.amps(q.I[W.hotOf(d, p)]) + ' A' : '–' }), h('td', { text: W.money(q.cost, p.currency) + '/m' })))))) : null,
      acts([btn('Keep this cable', o.keep || (() => app.keepCable(v.id)), 'btn-primary', 'keep'), set.method === 'list' ? btn('Download the list', () => app.listFile(set, c.name), 'btn-secondary', 'download') : null]));
  };
  return { sync, card, carry, findings, light, opened: () => { opened = true; } };
}
