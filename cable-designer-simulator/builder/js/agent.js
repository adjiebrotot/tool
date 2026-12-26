/* AI links (SharedAgent in shared.js). A chatbot reads the tool's AI page and replies with a link:

     builder/#load&v=1&qs=trefoil132&circuit.c1.s=300&scene.rho=1.2&cable.k1.con.area=800

   The builder has no form fields: the design is saved whole (Persist extra), so every key is read here.
     qs                      a ready layout
     cable.<id>=<template>   a cable laid from a template; cable.<id>.<setting>=<value> changes one
     circuit.<id>=<cable>,<formation>,<x>,<depth>      circuit.<id>.<setting>=<value>
     part.<id>=<type>,<x>,<depth>     part.<id>.<setting>     crossing.<id>=<kind>     crossing.<id>.<setting>
     scene.<setting>   study.<setting>   mesh.<setting>
     json                    a whole design, as Save writes it
   All of it goes through model.clean, the path of a file, so a link meets every bound a file does. */

import { cableFields, CIRCUIT_F, DAY_F, PART_F, CROSS_F, CROSS, SCENE_F, STUDY_F, MESH_F, LAYER, flat, get, set, follow } from './schema.js';
import { TEMPLATES, template, QUICKSTARTS } from './templates.js';
import { designIn } from './project.js';
import * as M from './model.js';

const dec = s => { try { return decodeURIComponent(String(s).replace(/\+/g, ' ')); } catch { return String(s); } }, clip = (s, n = 40) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n), low = s => String(s).trim().toLowerCase();
const FORM = { flat: 'flat', touch: 'touch', touching: 'touch', trefoil: 'tre', tre: 'tre', tres: 'tres', vertical: 'vert', vert: 'vert' }, SCENE = [...flat(SCENE_F)], ID = /^[A-Za-z][\w-]{0,23}$/;
export function createAgent(app) {
  const doc = extra => { if (!extra.d || typeof extra.d !== 'object') extra.d = M.clone(app.d); return extra.d; }, num = v => +(+v).toFixed(6);
  /* One setting, by its field: returns what the banner shows, or null (said through api). */
  function put(o, f, raw, ctx, api, key) {
    const t = raw.trim(), bad = why => { api.error(key + ': ' + why); return null; }, unit = typeof f.u === 'function' ? f.u(ctx) : f.u;
    if (f.t === 'num') { if (f.std && (t === '' || /^(auto|none|default)$/i.test(t))) { set(o, f.k, null); return 'the usual value'; } const n = api.number(t); if (!Number.isFinite(n)) return bad(`"${clip(t)}" is not a number`); let u = Math.min(f.max ?? n, Math.max(f.min ?? n, f.int ? Math.round(n) : n)); if (u !== n) api.clamp(key, String(num(n)), String(num(u))); set(o, f.k, u); return num(u) + (unit ? ' ' + unit : ''); }
    if (f.t === 'bool') { const y = /^(true|1|on|yes)$/i.test(t), n = /^(false|0|off|no)$/i.test(t); if (!y && !n) return bad(`"${clip(t)}" is not on or off`); set(o, f.k, y); return y ? 'On' : 'Off'; }
    if (f.t === 'day') { const l = t.split(/[,;\s]+/).filter(Boolean).map(v => api.number(v)); if (l.length !== 24 || !l.every(v => Number.isFinite(v) && v >= 0) || !l.some(v => v > 0)) return bad('write the load of the 24 hours from 00:00, with commas between them'); set(o, f.k, l.map(v => Math.min(1000, v))); return `24 hours, highest ${num(Math.max(...l))}`; }
    if (f.t === 'text') { set(o, f.k, clip(t, 80)); return clip(t, 80); }
    const O = typeof f.o === 'function' ? f.o(ctx) : f.o, hit = O.find(([v]) => String(v) === t) || O.find(([v]) => low(v) === low(t)) || O.find(([, l]) => low(l) === low(t)); if (!hit) return bad(`"${clip(t)}" is not one of ${O.map(q => q[0]).join(', ')}`); set(o, f.k, hit[0]); return String(hit[1]);
  }
  const words = (f, ctx) => typeof f.l === 'function' ? f.l(ctx) : f.l;
  /* The parts of a key: 'cable.k1.con.area' -> ['k1', 'con.area'] */
  const cut = key => { const r = key.slice(key.indexOf('.') + 1), i = r.indexOf('.'); return i < 0 ? [r.trim(), ''] : [r.slice(0, i).trim(), r.slice(i + 1).trim()]; };
  const ids = l => l.length ? 'it has ' + l.map(q => q.id).join(', ') : 'it has none';
  function family(list, F, what, make) {
    return (enc, extra, api, key) => {
      const raw = dec(enc), d = doc(extra), [id, k] = cut(key); if (!ID.test(id)) { api.error(key + `: write it as ${what}.<id>.<setting>`); return false; } let o = d[list].find(q => q.id === id);
      if (!k) { const r = make(d, id, raw.split(',').map(s => s.trim()), api, key, o); return r ? { label: `${what[0].toUpperCase()}${what.slice(1)} ${id}`, value: r, el: null } : false; }
      if (!o) { api.error(`${key}: this design has no ${what} "${clip(id, 20)}" (${ids(d[list])})`); return false; } const ctx = list === 'cables' ? o : { c: o, doc: d, scene: d.scene, cab: list === 'circuits' ? d.cables.find(c => c.id === o.cable) || {} : null }, G = F(o), f = G.find(q => q.k === k) || G.find(q => low(q.k) === low(k));
      if (!f) { api.error(`${key}: a ${what} has no setting "${clip(k)}" (it has ${[...new Set(G.map(q => q.k))].join(', ')})`); return false; } const v = put(o, f, raw, ctx, api, key); if (v === null) return false; if (list === 'cables') { follow(o, f.k); o.tpl = null; } if (list === 'circuits') { if (f.k === 'form' && o.form !== 'custom') o.pos = null; if (f.k === 'lf') o.curve = null; } return { label: `${o.name || id}: ${words(f, ctx)}`, value: v, el: null };
    };
  }
  const xy = (o, a, i, api, key) => { for (const [k, v] of [['x', a[i]], ['d', a[i + 1]]]) if (v !== undefined && v !== '') { const n = api.number(v); if (Number.isFinite(n)) o[k] = Math.max(-500, Math.min(500, n)); else api.error(`${key}: "${clip(v)}" is not a number`); } };
  const cable = family('cables', () => cableFields, 'cable', (d, id, a, api, key, o) => { const t = TEMPLATES.find(q => q.tpl === a[0]) || TEMPLATES.find(q => low(q.name) === low(a.join(','))); if (!t) { api.error(`${key}: "${clip(a[0])}" is not one of ${TEMPLATES.map(q => q.tpl).join(', ')}`); return null; } const c = { ...M.clean({ cables: [template(t.tpl)] }).cables[0], id }; if (o) d.cables[d.cables.indexOf(o)] = c; else d.cables.push(c); return t.name; });
  const circuit = family('circuits', () => [...flat(CIRCUIT_F), ...DAY_F], 'circuit', (d, id, a, api, key, o) => { const c = d.cables.find(q => q.id === a[0]) ; if (!c) { api.error(`${key}: name a cable of the design first (${ids(d.cables)})`); return null; } const f = FORM[low(a[1] || 'flat')]; if (!f) { api.error(`${key}: "${clip(a[1])}" is not one of flat, touch, tre, tres, vert`); return null; } const n = o || { ...M.clone(M.clean({ cables: [c], circuits: [{ cable: c.id }] }).circuits[0]), id, name: 'Circuit ' + (d.circuits.length + 1) }; n.cable = c.id; n.form = f; n.pos = null; if (c.cores > 1) n.bond = 'both'; xy(n, a, 2, api, key); if (!o) d.circuits.push(n); return `${c.name}, ${words({ l: f }, null)}`; });
  const KIND = Object.keys(PART_F), part = family('parts', o => flat(PART_F[o.type] || []), 'part', (d, id, a, api, key, o) => { const t = KIND.find(k => k === low(a[0])); if (!t) { api.error(`${key}: "${clip(a[0])}" is not one of ${KIND.join(', ')}`); return null; } const n = M.clean({ parts: [{ type: t, id }] }).parts[0]; xy(n, a, 1, api, key); if (o) d.parts[d.parts.indexOf(o)] = n; else d.parts.push(n); return t; });
  const crossing = family('crossings', () => flat(CROSS_F), 'crossing', (d, id, a, api, key, o) => { const k = low(a[0] || 'pipe'); if (!['circuit', 'pipe', 'heat'].includes(k)) { api.error(`${key}: "${clip(a[0])}" is not one of circuit, pipe, heat`); return null; } const n = { ...M.clone(CROSS), id, name: 'Crossing ' + (d.crossings.length + 1), kind: k, cable: d.cables[0]?.id ?? null }; if (o) d.crossings[d.crossings.indexOf(o)] = n; else d.crossings.push(n); return { pipe: 'a hot pipe', heat: 'heat sources', circuit: 'another circuit' }[k]; });
  const single = (name, F, of) => (enc, extra, api, key) => { const raw = dec(enc), d = doc(extra), k = key.slice(key.indexOf('.') + 1).trim(), o = of(d); if (name === 'scene' && k === 'layers') { o.layers = raw.split(';').map(s => s.split(',').map(v => api.number(v))).filter(q => q.length > 1 && q.every(Number.isFinite)).slice(0, 8).map(([dd, rho]) => ({ d: Math.max(LAYER[0].min ?? 0, dd), rho })); return { label: 'Soil layers', value: o.layers.map(q => `${q.rho} K·m/W down to ${q.d} m`).join(', ') || 'none', el: null }; } const f = F.find(q => q.k === k) || F.find(q => low(q.k) === low(k)); if (!f) { api.error(`${key}: ${name} has no setting "${clip(k)}" (it has ${[...new Set(F.map(q => q.k))].join(', ')})`); return false; } if (name === 'scene' && f.k === 'type') { const t = put({ type: 0 }, f, raw, o, api, key); if (t === null) return false; const O = f.o.find(q => q[1] === t); if (O[0] !== o.type) M.toScene(d, O[0]); return { label: words(f, o), value: t, el: null }; } const v = put(o, f, raw, o, api, key); return v === null ? false : { label: words(f, o), value: v, el: null }; };
  const json = (obj, extra, api) => { const d = designIn(obj); if (!d) { api.error('json: send the design as {"cables":[...],"circuits":[...],"scene":{...}}, as Save writes it'); return false; } extra.d = M.clone(d); const n = M.clean(d); return { label: 'Whole design', value: `${n.circuits.length} circuits, ${n.parts.length} components`, el: null }; };
  if (window.SharedAgent) window.SharedAgent.register({ tool: 'cable-designer-simulator-builder', ready: () => Promise.resolve(), preset: key => { const q = QUICKSTARTS.find(z => z.id === key || low(z.id) === low(key) || low(z.name) === low(key)); return q ? app.quick(q.id) : false; }, compact: {}, family: { 'cable.': cable, 'circuit.': circuit, 'part.': part, 'crossing.': crossing, 'scene.': single('scene', SCENE, d => d.scene), 'study.': single('study', flat(STUDY_F), d => d.study), 'mesh.': single('mesh', flat(MESH_F), d => d.mesh) }, json, describe: key => key === 'json' ? { label: 'Whole design' } : null, banner: '#cdsAgent' });
  /* For the checks that type into the page as a reader would (PAGES.virtual in _ref/agent-lib.mjs) */
  const at = key => { const [a, b, ...k] = key.split('.'); return a === 'circuit' ? [app.d.circuits.find(c => c.id === b), k.join('.')] : [app.d[a], [b, ...k].join('.')]; };
  window.__CDS_AGENT = { get: key => { const [o, k] = at(key); return o ? String(get(o, k)) : ''; }, set: (key, v) => app.edit(() => { const [o, k] = at(key); if (o) set(o, k, +v); }, 'Edit'), done: () => app.fresh(), read: () => app.fresh() ? { ampacity: app.res.out.rep.circuits.filter(Boolean).map(c => Math.round(c.I)), hottest: app.res.out.rep.circuits.filter(Boolean).map(c => +c.Tc.toFixed(1)), circuits: app.d.circuits.length, view: app.view } : { circuits: app.d.circuits.length } };
}
