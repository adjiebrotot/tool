/* AI links (SharedAgent in shared.js): a chatbot writes
     builder/#load&v=1&scene.rho=1.2&cable1=hv132-630cu&circuit1=cable1&circuit1.form=tre&circuit1.d=1.2&why.scene.rho=...
   A key is the path of an input in the design (schema.js), so a link and a saved file name things alike:
     scene.<k> study.<k> mesh.<k>            the surroundings, the study, the mesh
     cable1=<a ready cable>   cable1.<k>     the cables, by their place in the design's list
     part1=<what it is>       part1.<k>      what lies round them
     cable1=optimised   cable1.opt.<k>       a cable the tool picks: how, for what goal and within which limits
     circuit1=<cable1, or a ready cable>     circuit1.<k>
     crossing1=<circuit, pipe or heat>       crossing1.<k>
   The keys are read in the order the design is built up in, whatever order the link has them in.
   Frozen like a Share link: add keys, never rename one. */

import { CABLE, CIRCUIT_F, PART_F, PART_NAME, CROSS_F, CROSS, SCENE_F, STUDY_F, MESH_F, LAYER, get, set, hold, follow } from './schema.js';
import { TEMPLATES, QUICKSTARTS, template } from './templates.js';
import { COMPONENTS } from './palette.js';
import { layers as sizes } from './engine/cable.js';
import { place } from './engine/build.js';
import { cleanOpt, GOALS, LIMITS, METHODS, SCREENS } from './engine/optimise.js';
import { SIZES } from './engine/bespoke.js';
import { addOptimised, startFrom } from './optimised.js';
import { GOAL, LIM } from './picks.js';
import * as M from './model.js';

const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v), rowsOf = G => G.flatMap(([title, F]) => F.map(f => ({ f, title })));
const LIMIT = { Conductor: 'Limit', 'Optional limits': 'Limit' };
const T = { scene: rowsOf(SCENE_F), study: rowsOf(STUDY_F), mesh: rowsOf(MESH_F), circuit: rowsOf(CIRCUIT_F), crossing: rowsOf(CROSS_F), part: Object.fromEntries(Object.entries(PART_F).map(([t, G]) => [t, rowsOf(G)])),
  cable: [{ f: { k: 'name', l: 'Name', t: 'text' }, title: '' }, ...CABLE.flatMap(t => rowsOf(t.groups).map(q => (t.id === 'lim' ? { ...q, title: LIMIT[q.title] } : q)))] };
/* What a part can be: the panel's own list, by its keys there */
const MAKE = Object.fromEntries(COMPONENTS.flatMap(g => g[1]).filter(q => !q[4].crossing).map(q => [q[0], { name: q[1], make: q[4] }]));
const KINDS = { cable: 'cables', part: 'parts', circuit: 'circuits', crossing: 'crossings' }, MOST = { cable: 60, part: 60, circuit: 40, crossing: 12 }, ONE = /^(cable|circuit|part|crossing)(\d{1,2})(?:\.(.+))?$/;
/* Views by the words on their buttons; Electric holds three pictures */
const VIEW = { layout: ['lay'], thermal: ['T'], magnetic: ['B'], electric: ['E', 'E'], voltage: ['E', 'V'], losses: ['E', 'J'], crossing: ['X'] };
/* Inputs a circuit has beside its fields */
const MORE = { at: 'Cables placed', lf: 'Load factor', curve: 'Load of each hour', laid: 'Laid', sunk: 'Below the seabed' }, LAID = { in: 'Buried', part: 'Partly buried', out: 'In the water' };
const low = s => String(s).trim().toLowerCase(), find = (o, s, name = v => v) => Object.keys(o).find(k => low(k) === low(s)) || Object.keys(o).find(k => low(name(o[k])) === low(s)) || null;
const num = s => { const t = String(s).replace(/[\s_,$]/g, '').replace(/\u2212/g, '-').replace(/%$/, ''); return /^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(t) ? parseFloat(t) : NaN; };
const word = (l, ctx) => { if (typeof l !== 'function') return l || ''; try { return l(ctx) || ''; } catch { return ''; } }, titled = (q, name) => (q.title && (!name || name.startsWith('Cable ')) || q.title === 'Ducts' ? q.title + ', ' : '');
/* ---- An Optimised cable's settings as keys ---- k: { l: its name on the page, says(opt): its text in a link, read(text, no, held): what it sets, or no(why), shown(opt), takes: for the reference } */
const SCREEN_IS = { wire: 'Copper wires', alw: 'Aluminium wires', al: 'Aluminium sheath', pb: 'Lead sheath', keep: 'Keep' }, METHOD = { custom: 'Custom construction', list: 'From a catalogue' }, LAYER_IS = { work: 'Work out', keep: 'Keep' }, LIFE = [['per kWh', 0, 1e6, 0.06], ['years', 1, 100, 30], ['a year', 0, 0.5, 0.05], ['', 0, 1, 0.5]];
const pickOne = (L, s) => L.find(v => low(v) === low(s)), nums = (s, F, no, held) => {
  const t = s.split(',').map(q => q.trim()), v = t.map(q => num(q) / (/%$/.test(q) && F.some(f => f[0] === 'a year') ? 100 : 1)); if (t.length > F.length || v.some(n => !Number.isFinite(n))) return no(F.length > 1 ? `write up to ${F.length} numbers with commas between` : `"${s.slice(0, 40)}" is not a number`);
  return F.map(([, lo, hi, d], i) => { if (v[i] === undefined) return d; const u = Math.min(hi, Math.max(lo, v[i])); if (u !== v[i]) held(v[i], u); return u; });
}, several = (s, L, no) => { const t = s.split(',').filter(q => q.trim()), v = t.map(q => pickOne(L, q)); return !v.length || v.includes(undefined) ? no(`write one or more of ${L.join(', ')}, with commas between`) : v.filter((q, i) => v.indexOf(q) === i); }, word1 = (s, L, no) => pickOne(L, s) ?? no(`"${s.slice(0, 40)}" is not one of ${L.join(', ')}`);
const span = ([u, lo, hi]) => `${lo} to ${hi} ${u === 'pf' ? 'as the power factor' : u}`, OPTS = {
  method: { l: 'Choose from', says: o => o.method, read: (s, no) => word1(s, METHODS, no), put: (o, v) => { o.method = v; }, shown: o => METHOD[o.method], takes: 'custom (built layer by layer, the default) or list (a maker\'s list, which the reader adds on the page)' },
  goal: { l: 'Goal', says: o => o.goal, read: (s, no) => word1(s, GOALS, no), put: (o, v) => { o.goal = v; }, shown: o => GOAL[o.goal].name, takes: `One of ${GOALS.map(g => `${g} (${GOAL[g].name})`).join(', ')}. Default cost` },
  ...Object.fromEntries(Object.entries(LIMITS).map(([k, F]) => ['limit.' + k, { l: LIM[k].name, says: o => { const v = o.limits[k]; return v === null ? 'off' : v === true ? 'on' : String(v); }, put: (o, v) => { o.limits[k] = v; },
    read: (s, no, held) => { if (/^(off|false|no)$/i.test(s.trim())) return null; if (/^(on|true|yes)$/i.test(s.trim())) return !F.length || k === 'current' ? true : F.length > 1 ? F.map(f => f[3]) : F[0][3]; if (!F.length) return no('write on or off'); const v = nums(s, F, no, held); return v && (F.length > 1 ? v : v[0]); },
    shown: o => { const v = o.limits[k]; return v === null ? 'Off' : v === true ? 'On' : k === 'current' ? v + ' °C' : LIM[k].asked(v); }, takes: F.length ? `${F.map(span).join(', ')}${F.length > 1 ? ', with commas between' : ''}. on takes ${k === 'current' ? 'the insulation\'s own' : F.map(f => f[3]).join()}, off leaves it out. ${k === 'current' ? 'On' : 'Off'} by default` : 'on or off. Off by default' }])),
  from: { l: 'Start from', says: o => o.try.from, read: (s, no) => { const t = TEMPLATES.find(q => low(q.tpl) === low(s)); return !t ? no(`"${s.slice(0, 40)}" is not a ready cable`) : t.sys === 'dc' ? no('it needs a ready AC cable') : t.tpl; }, put: (o, v, c) => startFrom(c, v), shown: o => template(o.try.from).name, takes: 'A ready AC cable. Default hv132-630cu' },
  metal: { l: 'Conductor', says: o => o.try.metal.join(), read: (s, no) => several(s, ['cu', 'al'], no), put: (o, v) => { o.try.metal = v; }, shown: o => o.try.metal.map(m => ({ cu: 'Copper', al: 'Aluminium' })[m]).join(', '), takes: 'cu, al or cu,al. Default cu,al' },
  size: { l: 'Conductor sizes', says: o => o.try.size.join(), read: (s, no) => { const v = s.split(',').map(num); return v.length > 2 || v.some(n => !SIZES.includes(n)) ? no('write the smallest and the largest, each one of ' + SIZES.join(', ')) : [Math.min(...v), Math.max(...v)]; }, put: (o, v) => { o.try.size = v; }, shown: o => o.try.size.join(' to ') + ' mm²', takes: `The smallest and the largest in mm², each one of ${SIZES.join(', ')}. Default 300,2500` },
  screen: { l: 'Screen or sheath', says: o => o.try.screen.join(), read: (s, no) => several(s, SCREENS, no), put: (o, v) => { o.try.screen = v; }, shown: o => o.try.screen.map(s => SCREEN_IS[s]).join(', '), takes: `One or more of ${SCREENS.map(s => `${s} (${SCREEN_IS[s]})`).join(', ')}, with commas between. Default wire,alw,al,pb` },
  ...Object.fromEntries([['insulation', 'Insulation'], ['jacket', 'Jacket']].map(([k, l]) => [k, { l, says: o => o.try[k], read: (s, no) => word1(s, ['work', 'keep'], no), put: (o, v) => { o.try[k] = v; }, shown: o => LAYER_IS[o.try[k]], takes: 'work (worked out, the default) or keep (as in the ready cable)' }])),
  life: { l: 'Lifetime cost', says: o => [o.life.price, o.life.years, o.life.rate, o.life.llf].join(), read: (s, no, held) => nums(s, LIFE, no, held), put: (o, [price, years, rate, llf]) => { o.life = { price, years: Math.round(years), rate, llf }; }, shown: o => `${o.life.price} per kWh, ${o.life.years} years, ${+(o.life.rate * 100).toFixed(4)}%, loss load factor ${o.life.llf}`, takes: 'Energy price per kWh (0.06), years (30), discount rate (0.05) and loss load factor (0.5), with commas between. For goal=life' }
};
const optSays = c => Object.fromEntries(Object.entries(OPTS).map(([k, q]) => [k, q.says(c.opt)])), OWN = ['name', 'U'], listless = c => c.opt ? { ...c, opt: { ...c.opt, list: { ...cleanOpt({}).list, currency: c.opt.list.currency }, pick: null } } : c;
const ready = id => M.clean({ cables: [template(id)] }).cables[0], readyId = s => { const t = TEMPLATES.find(q => low(q.tpl) === low(s)); return t ? t.tpl : null; };

/* ---- A link's keys onto a design ----
   list: [[key, value], ...]. Returns the design with done: key → { label, value }, fails: key → why, held: [key, given, used], and the view. */
export function lay(app, from, list) {
  const d = M.clean(from), done = {}, fails = {}, held = []; let view = null;
  const groups = { scene: {}, study: {}, mesh: {}, cable: {}, part: {}, circuit: {}, crossing: {} }, single = {};
  for (const [key, value] of list) {
    const m = ONE.exec(key), dot = key.indexOf('.'), g = key.slice(0, dot);
    if (m) { ((groups[m[1]][+m[2]] ||= {})[m[3] || ''] = value); } else if (dot > 0 && ['scene', 'study', 'mesh'].includes(g)) groups[g][key.slice(dot + 1)] = value; else if (['name', 'layers', 'view'].includes(key)) single[key] = value; else fails[key] = 'there is no such setting';
  }
  /* One value read against its field. Returns undefined, and says why, when it cannot be. */
  function read(f, s, ctx, key) {
    const no = why => { fails[key] = why; return undefined; }; s = String(s).trim();
    if (f.t === 'text') return hold(f, s);
    if (f.t === 'bool') return /^(true|1|on|yes)$/i.test(s) ? true : /^(false|0|off|no)$/i.test(s) ? false : no('write true or false');
    if (f.t === 'num') {
      if (s === '') return f.std ? null : no('it needs a number'); const n = num(s), up = f.neg && f.neg(ctx) ? -1 : 1; if (!Number.isFinite(n)) return no(`"${s.slice(0, 40)}" is not a number`);
      const v = hold(f, n * up, ctx); if (v !== n * up) held.push([key, n, v * up]); return v || 0;
    }
    if (f.k === 'cable') { const m = /^cable(\d+)$/i.exec(s), c = m && d.cables[m[1] - 1]; return c ? c.id : no(`there is no ${s.slice(0, 40)} in the design`); }
    const o = typeof f.o === 'function' ? f.o(ctx) : f.o, hit = o.find(q => low(q[0]) === low(s)) || o.find(q => low(q[1]) === low(s)); return hit ? hit[0] : no(`"${s.slice(0, 40)}" is not one of ${o.map(q => q[0]).join(', ')}`);
  }
  /* A value as the page shows it */
  function shown(f, v, ctx) {
    if (f.t === 'bool') return v ? 'On' : 'Off'; if (f.t === 'text') return v; if (v === null) return 'By the standard';
    if (f.t === 'num') { const u = word(f.u, ctx); return String(f.neg && f.neg(ctx) ? -v || 0 : v) + (u ? ' ' + u : ''); }
    const o = typeof f.o === 'function' ? f.o(ctx) : f.o, hit = o.find(q => q[0] === v); return hit ? hit[1] : String(v);
  }
  /* The fields of one object, in the panel's order. put: what writing one of them does besides. */
  function fields(rows, given, pre, name, ctxOf, put) {
    for (const k of Object.keys(given)) if (k !== '' && !rows.some(q => q.f.k === k) && !fails[pre + k] && !done[pre + k]) fails[pre + k] = 'there is no such setting' + (name ? ' on ' + name.toLowerCase() : '');
    for (const q of rows) { const k = q.f.k, key = pre + k; if (!Object.hasOwn(given, k)) continue; const v = read(q.f, given[k], ctxOf(), key); if (v === undefined) continue; put(k, v); const ctx = ctxOf(); done[key] = { label: (name ? name + ': ' : '') + titled(q, name) + word(q.f.l, ctx), value: shown(q.f, v, ctx) }; }
  }
  /* Which of them, or why there is none: a new one is the next in its list */
  const nth = (kind, n, given) => { const L = d[KINDS[kind]]; if (n < 1 || n > Math.min(L.length + 1, MOST[kind])) { for (const k of Object.keys(given)) fails[kind + n + (k && '.' + k)] = n > MOST[kind] ? `a design holds ${MOST[kind]} at most` : n < 1 ? 'they are counted from 1' : `there is no ${kind}${n - 1} before it`; return false; } return true; };
  const each = (kind, f) => Object.keys(groups[kind]).map(Number).sort((a, b) => a - b).forEach(n => { const g = groups[kind][n]; if (nth(kind, n, g)) f(n, g, d[KINDS[kind]][n - 1]); });
  const stop = (kind, n, g, why) => { for (const k of Object.keys(g)) fails[kind + n + (k && '.' + k)] ||= why; };

  if ('name' in single) { d.name = hold({ t: 'text' }, single.name.trim()); done.name = { label: 'Name', value: d.name }; }
  fields(T.scene, groups.scene, 'scene.', '', () => d.scene, (k, v) => { if (k === 'type') M.toScene(d, v); else if (k === 'mount') M.toMount(d, v); else set(d.scene, k, v); });
  if ('layers' in single) {
    const L = single.layers.split(/[,;]/).filter(s => s.trim()).map(s => s.split(':').map(num)), ok = L.every(p => p.length === 2 && p.every(Number.isFinite)); if (!ok) fails.layers = 'write each layer as depth:resistivity';
    else { d.scene.layers = L.slice(0, 8).map(p => Object.fromEntries(LAYER.map((f, i) => { const v = hold(f, p[i]); if (v !== p[i]) held.push(['layers', p[i], v]); return [f.k, v]; }))).sort((a, b) => a.d - b.d); done.layers = { label: 'Soil layers', value: d.scene.layers.map(l => `to ${l.d} m, ${l.rho} K·m/W`).join('; ') || 'None' }; }
  }

  /* A new Optimised cable in the nth place, and its settings */
  const fresh = n => { const was = d.cables[n - 1], z = { ...d, cables: d.cables.filter(c => c !== was) }; addOptimised(z); const c = z.cables[z.cables.length - 1]; c.id = was ? was.id : M.newId(d, 'k'); return c; };
  function settings(c, g, pre, name) {
    for (const k in g) if (k && !OWN.includes(k) && !(k.startsWith('opt.') && Object.hasOwn(OPTS, k.slice(4)))) fails[`${pre}.${k}`] = k.startsWith('opt') ? 'there is no such setting on an Optimised cable' : 'its layers are picked by the tool';
    for (const k in OPTS) { const key = `${pre}.opt.${k}`; if (!Object.hasOwn(g, 'opt.' + k)) continue; const v = OPTS[k].read(g['opt.' + k], why => { fails[key] = why; return undefined; }, (a, b) => held.push([key, a, b])); if (v === undefined) continue; OPTS[k].put(c.opt, v, c); done[key] = { label: `${name}: ${OPTS[k].l}`, value: OPTS[k].shown(c.opt) }; }
  }
  each('cable', (n, g, was) => {
    const pre = 'cable' + n, pick = '' in g && low(g['']) === 'optimised', tpl = '' in g ? pick || readyId(g['']) : null; if ('' in g && !tpl) fails[pre] = `"${g[''].slice(0, 40)}" is not a ready cable`; if (!was && !tpl && Object.keys(g).length === 1 && '' in g) return;
    const old = was && M.clone(was), c = was && !tpl ? was : pick ? fresh(n) : { ...ready(tpl || 'hv132-630cu'), id: was ? was.id : M.newId(d, 'k') }; if (!was && !tpl) { c.name = 'Cable ' + n; delete c.tpl; } d.cables[n - 1] = c; if (tpl) done[pre] = { label: 'Cable ' + n, value: c.name };
    const at = {}, kind = () => [c.cores, c.sys, c.U, c.con.mat, c.con.area, c.ins.mat].join(), first = kind();
    if (c.opt) settings(c, g, pre, 'Cable ' + n); else for (const k in g) if (k.startsWith('opt.')) fails[`${pre}.${k}`] = `it is for an Optimised cable: write ${pre}=optimised first`;
    fields(c.opt ? T.cable.filter(q => OWN.includes(q.f.k)) : T.cable, g, pre + '.', 'Cable ' + n, () => c, (k, v) => { at[k] = v; set(c, k, v); follow(c, k); for (const q in at) set(c, q, at[q]); });
    if (!c.opt && !('name' in g) && kind() !== first) c.name = 'Cable ' + n;   // its name told the size it had
    if (old && (old.cores !== c.cores || old.sys !== c.sys)) app.recheck(d, c.id, old);
  });

  each('part', (n, g, was) => {
    const pre = 'part' + n, key = '' in g ? find(MAKE, g[''], q => q.name) : null; if ('' in g && !key) fails[pre] = `"${g[''].slice(0, 40)}" is not one of ${Object.keys(MAKE).join(', ')}`; if (!was && !key) return stop('part', n, g, 'say what it is first: ' + pre + '=bank');
    let p = was; if (key && !(was && was.type === MAKE[key].make.type)) { const { make, name } = MAKE[key], [x, y] = M.spare({ ...d, circuits: [], parts: [] }); p = M.clean({ parts: [make] }).parts[0]; p.name = M.nextName(d.parts.filter(q => q !== was), make.name || PART_NAME[make.type] || name); p.x = was ? was.x : x; p.d = was ? was.d : y; p.id = was ? was.id : M.newId(d, 'p'); d.parts[n - 1] = p; }
    if (key) done[pre] = { label: 'Component ' + n, value: MAKE[key].name }; fields(T.part[p.type], g, pre + '.', p.type === 'plate' && p.shape !== 'plate' ? 'Raceway' : PART_NAME[p.type], () => ({ c: p, doc: d, scene: d.scene }), (k, v) => set(p, k, v));
  });

  each('circuit', (n, g, was) => {
    const pre = 'circuit' + n, name = 'Circuit ' + n; let c = was;
    if ('' in g) {
      const m = /^cable(\d+)$/i.exec(g[''].trim()), own = m && d.cables[m[1] - 1], tpl = readyId(g['']); if (!own && !tpl) { fails[pre] = m ? `there is no ${m[0]} in the design` : `"${g[''].slice(0, 40)}" is not cable1, cable2 or a ready cable`; if (!was) return stop('circuit', n, g, `its cable, ${pre}, could not be read`); }
      else if (was) M.recable(d, c, own ? own.id : app.ensure(d, tpl));
      else {
        const X = num(g.x ?? ''), Y = num(g.d ?? ''), up = d.scene.type === 'air' ? -1 : 1, id = own ? own.id : app.ensure(d, tpl), here = Number.isFinite(X) && Number.isFinite(Y), at = here ? ('s' in g ? null : [X, Y * up]) : 'x' in g || 'd' in g || 'at' in g ? null : berth(d, d.cables.find(q => q.id === id));
        app.circuitPut(id, { tre: 'tre', touch: 'touch', vert: 'vert', tres: 'tres' }[low(g.form || '')])(d, at); c = d.circuits[n - 1];
        // laid in a duct bank with no spacing of its own, it goes into the nearest ducts, as it does when dropped there
        if (here && at && (c.x !== at[0] || c.d !== at[1])) { delete g.x; delete g.d; done[pre + '.x'] = { label: name + ': Position x', value: c.x + ' m' }; done[pre + '.d'] = { label: name + ': Depth', value: c.d * up + ' m' }; }
      }
      if (own || tpl) done[pre] = { label: name, value: M.cabOf(d, c).name };
    } else if (!was) return stop('circuit', n, g, 'say its cable first: ' + pre + '=cable1');
    const cab = () => M.cabOf(d, c), ctx = () => ({ c, cab: cab(), doc: d, scene: d.scene }), tell = (k, value) => { done[pre + '.' + k] = { label: name + ': ' + MORE[k], value }; }, no = (k, why) => { fails[pre + '.' + k] = why; };
    if ('at' in g) {
      const dc = cab().sys === 'dc', up = d.scene.type === 'air' ? -1 : 1, PH = dc ? { 1: 0, 2: 1, '+': 0, '-': 1 } : { a: 0, b: 1, c: 2 }, L = g.at.split(';').filter(s => s.trim()).map(s => s.split(',')), P = L.map(([x, y, ph], i) => ({ x: num(x), d: num(y ?? '') * up, ph: ph === undefined || ph.trim() === '' ? i % (dc ? 2 : 3) : PH[low(ph)] }));
      if (cab().cores > 1) no('at', 'a multicore cable is placed with x and d'); else if (!P.length || P.length > 18 || P.some(p => !Number.isFinite(p.x) || !Number.isFinite(p.d) || p.ph === undefined)) no('at', 'write each cable as x,depth,phase, with semicolons between them, 18 at most');
      else { c.form = 'custom'; c.pos = P.map(p => ({ x: Math.max(-500, Math.min(500, p.x)), d: Math.max(-200, Math.min(200, p.d)) || 0, ph: p.ph })); M.tidyPos(d, c); tell('at', P.length + (P.length > 1 ? ' cables' : ' cable')); }
    }
    if ('load.I' in g && !('load.mode' in g)) c.load.mode = 'cur'; else if ('load.S' in g && !('load.mode' in g)) c.load.mode = 'pow';
    fields(T.circuit, Object.fromEntries(Object.entries(g).filter(([k]) => !MORE[k])), pre + '.', name, ctx, (k, v) => { if (k === 'cable') M.recable(d, c, v); else if (k === 'form') { if (v === 'custom') M.free(d, c); else if (v !== c.form) M.reform(d, c, v); } else set(c, k, v); });
    if ('lf' in g) { const v = num(g.lf); if (!Number.isFinite(v)) no('lf', 'it needs a number from 0.05 to 1'); else { c.lf = Math.min(1, Math.max(0.05, v)); if (c.lf !== v) held.push([pre + '.lf', v, c.lf]); tell('lf', String(c.lf)); } }
    if ('curve' in g) { const v = g.curve.split(',').map(num); if (v.length !== 24 || v.some(q => !(q >= 0)) || !v.some(q => q > 0)) no('curve', 'write 24 numbers, the load of each hour in %'); else { c.curve = v.map(q => Math.min(1000, q)); tell('curve', v.join(', ') + ' %'); } }
    if ('laid' in g || 'sunk' in g) {
      const part = num(g.sunk ?? 50), at = 'laid' in g ? find(LAID, g.laid, q => q) : 'part'; if (d.scene.type !== 'subsea') for (const k of ['laid', 'sunk']) { if (k in g) no(k, 'it is for a subsea scene'); } else if (!at) no('laid', 'write in, part or out'); else if (!(part >= 1 && part <= 99)) no('sunk', 'write a number from 1 to 99');
      else { M.lay(d, c, at, part / 100); if ('laid' in g) tell('laid', LAID[at]); if ('sunk' in g) tell('sunk', part + '% of its height'); }
    }
  });

  each('crossing', (n, g, was) => {
    const pre = 'crossing' + n, F = T.crossing.find(q => q.f.k === 'kind').f, kind = '' in g ? read(F, g[''], {}, pre) : null; if (!was && !kind) return stop('crossing', n, g, 'say what crosses first: ' + pre + '=pipe'); if (kind === 'circuit' && !d.cables.length) return stop('crossing', n, g, 'it needs a cable in the design');
    let x = was; if (!x) { const P = place(d), md = P.length ? P.reduce((a, k) => a + k.d, 0) / P.length : 1; x = { name: M.nextName(d.crossings, 'Crossing'), ...M.clone(CROSS), id: M.newId(d, 'x'), cable: d.cables[0]?.id || null, d: +(md > 0.75 ? md - 0.5 : md + 0.6).toFixed(2) }; if (d.cables[0]) x.s0 = Math.max(250, Math.ceil(sizes(d.cables[0]).De + 50)); d.crossings.push(x); }
    if (kind) { x.kind = kind; done[pre] = { label: 'Crossing ' + n, value: shown(F, kind, {}) }; } fields(T.crossing, g, pre + '.', 'Crossing ' + n, () => ({ c: x, doc: d, scene: d.scene }), (k, v) => set(x, k, v));
  });

  fields(T.study, groups.study, 'study.', '', () => d.study, (k, v) => set(d.study, k, v)); if (d.study.kind === 'sup' && d.scene.type !== 'air') { d.study.kind = 'amp'; delete done['study.kind']; fails['study.kind'] = 'supports are compared in open air only'; }
  fields(T.mesh, groups.mesh, 'mesh.', 'Mesh', () => d.mesh, (k, v) => set(d.mesh, k, v));
  if ('view' in single) { view = find(VIEW, single.view); if (view) done.view = { label: 'View', value: view[0].toUpperCase() + view.slice(1) }; else fails.view = 'write one of ' + Object.keys(VIEW).join(', '); }
  return { d: M.clean(d), done, fails, held, view };
}
/* Where a circuit goes that has no place of its own: the next free row of a duct bank, else inside an empty duct, trench, trough or raceway */
function berth(d, cab) {
  const P = place(d), n = cab.cores > 1 ? 1 : cab.sys === 'dc' ? 2 : 3;
  for (const b of d.parts) if (b.type === 'bank' && b.cols >= n) for (let r = 0; r < b.rows; r++) { const y = b.d + (r - (b.rows - 1) / 2) * b.py; if (!P.some(k => Math.abs(k.d0 - y) < b.py / 2 && Math.abs(k.x0 - b.x) < b.w / 2)) return [n === 1 ? +(b.x - (b.cols - 1) / 2 * b.px).toFixed(4) : b.x, +y.toFixed(4)]; }
  for (const b of d.parts) if (['fill', 'trough', 'duct', 'plate'].includes(b.type) && !(b.type === 'plate' && b.shape === 'plate')) { const w = (b.w || b.di / 1000) / 2, h = (b.h || b.di / 1000) / 2; if (!P.some(k => Math.abs(k.x0 - b.x) < w && Math.abs(k.d0 - b.d) < h)) return [b.x, b.d]; }
  return null;
}

/* ---- The link that opens this design ----
   In words a person and a chatbot can read. It is laid on an empty design here first, and says whatever that leaves different; a design
   its keys cannot carry whole goes as json. */
const same = d => { const at = new Map(d.cables.map((c, i) => [c.id, i])), ids = o => { const { id, tpl, ...r } = o; return r; }; return JSON.stringify([d.name, d.scene, d.cables.map(c => c.opt ? [c.name, c.U, optSays(c)] : ids(c)), d.circuits.map(c => ({ ...ids(c), cable: at.get(c.cable), pos: c.form === 'custom' && c.pos ? M.spots(d, c).map(p => [p.x, p.d, p.ph]) : null })), d.parts.map(ids), d.crossings.map(x => ({ ...ids(x), cable: at.get(x.cable) })), d.study, d.mesh]); };
export function keysOf(app, src) {
  const d = M.clean(src), K = {}, air = d.scene.type === 'air', put = (k, v) => { if (K[k] === v) return false; K[k] = v; return true; };
  const says = (f, v, ctx) => (v === null ? '' : f.k === 'cable' ? 'cable' + (d.cables.findIndex(c => c.id === v) + 1) : f.t === 'num' && f.neg && f.neg(ctx) ? String(-v || 0) : String(v));
  const q = QUICKSTARTS.find(z => same({ ...M.clean(z.doc()), mesh: d.mesh }) === same(d)); if (q) put('qs', q.id);
  if (!q) { if (d.scene.type !== 'buried') put('scene.type', d.scene.type); d.cables.forEach((c, i) => put('cable' + (i + 1), c.opt ? 'optimised' : readyId(c.tpl || '') || 'hv132-630cu')); d.parts.forEach((p, i) => put('part' + (i + 1), p.type)); d.circuits.forEach((c, i) => { const n = 'circuit' + (i + 1); put(n, says({ k: 'cable' }, c.cable)); if (c.form === 'custom' && c.pos) put(n + '.at', M.spots(d, c).map(p => [p.x, air ? -p.d || 0 : p.d, M.cabOf(d, c).sys === 'dc' ? p.ph + 1 : 'ABC'[p.ph]].join(',')).join(';')); else { put(n + '.x', String(c.x)); put(n + '.d', String(air ? -c.d || 0 : c.d)); if (d.parts.some(p => p.type === 'bank')) put(n + '.s', String(c.s)); } }); d.crossings.forEach((x, i) => put('crossing' + (i + 1), x.kind)); }
  const from = () => (q ? { ...M.clean(q.doc()) } : M.blank());
  for (let turn = 0; turn < 5; turn++) {
    const got = lay(app, from(), Object.entries(K).filter(([k]) => k !== 'qs')).d; if (same(got) === same(d)) return K; let more = false;
    const diff = (rows, a, b, pre, ctx, idx = v => v) => rows.forEach(({ f }) => { const v = get(a, f.k), w = get(b, f.k); if ((f.k === 'cable' ? idx(v, d) !== idx(w, got) : v !== w) && v !== undefined) more = put(pre + f.k, says(f, v, ctx)) || more; }), idx = (v, z) => z.cables.findIndex(c => c.id === v);
    if (got.name !== d.name) more = put('name', d.name) || more; diff(T.scene, d.scene, got.scene, 'scene.', d.scene); if (JSON.stringify(got.scene.layers) !== JSON.stringify(d.scene.layers)) more = put('layers', d.scene.layers.map(l => l.d + ':' + l.rho).join(',')) || more;
    d.cables.forEach((c, i) => { const g = got.cables[i], n = `cable${i + 1}.`; if (!g) return; diff(c.opt ? T.cable.filter(r => OWN.includes(r.f.k)) : T.cable, c, g, n, c); if (c.opt && g.opt) { const a = optSays(c), b = optSays(g); for (const k in a) if (a[k] !== b[k]) more = put(n + 'opt.' + k, a[k]) || more; } }); d.parts.forEach((p, i) => got.parts[i] && diff(T.part[p.type], p, got.parts[i], `part${i + 1}.`, { c: p, doc: d, scene: d.scene }));
    d.circuits.forEach((c, i) => { const g = got.circuits[i], n = `circuit${i + 1}.`; if (!g) return; diff(T.circuit.filter(r => r.f.k !== 'form' || c.form !== 'custom'), c, g, n, { c, cab: M.cabOf(d, c), doc: d, scene: d.scene }, idx); if (g.lf !== c.lf) more = put(n + 'lf', String(c.lf)) || more; if (c.curve && JSON.stringify(g.curve) !== JSON.stringify(c.curve)) more = put(n + 'curve', c.curve.join(',')) || more; });
    d.crossings.forEach((x, i) => got.crossings[i] && diff(T.crossing, x, got.crossings[i], `crossing${i + 1}.`, { c: x, doc: d, scene: d.scene }, idx)); diff(T.study, d.study, got.study, 'study.', d.study); diff(T.mesh, d.mesh, got.mesh, 'mesh.', d.mesh); if (!more) break;
  }
  return { json: JSON.stringify({ ...d, cables: d.cables.map(listless) }) };   // the list of an Optimised cable stays on the page
}
const RANK = ['v', 'qs', 'json', 'name', 'scene', 'layers', 'cable', 'part', 'circuit', 'crossing', 'study', 'mesh', 'view'], rank = k => { const m = ONE.exec(k); return RANK.indexOf(m ? m[1] : k.split('.')[0]) * 1000 + (m ? +m[2] : 0); };
export function linkOf(app) {
  const K = { v: '1', ...keysOf(app, app.d) }, q = v => encodeURIComponent(v).replace(/%20/g, '+').replace(/%2C/g, ',').replace(/%3B/g, ';').replace(/%3A/g, ':'), all = Object.keys(K).map((k, i) => [k, i]).sort((a, b) => rank(a[0]) - rank(b[0]) || a[1] - b[1]);
  return location.origin + location.pathname.replace(/index\.html$/, '') + '#load&' + all.map(([k]) => k + '=' + q(K[k])).join('&');
}

export const LINKED = /^#(load|open)(?:[=?&/]|$)/.test(location.hash);
/* ---- The link in the address ---- read before SharedAgent takes it out, so that its keys can be put in order */
const HASH = /^#load(?:=[^&]*)?(?:[?&/]|$)/.test(location.hash) ? location.hash.replace(/^#load(?:=[^&]*)?(?:[?&/]|$)/, '') : null;
const plain = s => { s = String(s).replace(/\+/g, ' '); try { return decodeURIComponent(s); } catch { return s; } };
const ours = k => ONE.test(k) || /^(cable|circuit|part|crossing|scene\.|study\.|mesh\.)./.test(k) || ['name', 'layers', 'view'].includes(k);
function given() { const o = {}; let fam = 0; for (const p of (HASH || '').split('&')) { const e = p.indexOf('='), k = plain(e < 0 ? p : p.slice(0, e)).trim().replace(/^amp;/, ''), raw = e < 0 ? '' : p.slice(e + 1); if (k && ours(k) && k.length <= 120) o[k] = raw; } return Object.entries(o).filter(([k, raw]) => (['name', 'layers', 'view'].includes(k) || ++fam <= 300) && raw.length <= 16384).map(([k, raw]) => [k, plain(raw)]); }

export function wire(app) {
  let R = null;
  const key = (raw, x, api, k) => {
    if (!R) { R = lay(app, x.d, given()); x.d = R.d; if (R.view) { const [v, ef] = VIEW[R.view]; x.view = v; if (ef) x.opt = { ...x.opt, ef }; } }
    for (const h of R.held) if (h[0] === k) api.clamp(k, String(h[1]), String(h[2])); if (R.done[k]) return R.done[k]; api.error(k + ': ' + (R.fails[k] || 'it could not be read')); return false;
  };
  const compact = {}; for (const k of ['name', 'layers', 'view']) compact[k] = (raw, x, api) => key(raw, x, api, k); const family = {}; for (const k of ['cable', 'circuit', 'part', 'crossing', 'scene.', 'study.', 'mesh.']) family[k] = key;
  if (window.SharedAgent) SharedAgent.register({
    tool: 'cable-designer-simulator', compact, family, banner: '#cdsAgent',
    ready: () => new Promise(ok => { const t0 = Date.now(), go = () => (app.ready || Date.now() - t0 > 20000 ? ok() : setTimeout(go, 40)); go(); }),
    preset: k => { const q = QUICKSTARTS.find(z => low(z.id) === low(k) || low(z.name) === low(k)); return q ? app.quick(q.id) : false; },
    /* json: a whole design in the form Save writes, or only the parts of it to change, in which a list replaces the one there */
    json(o, x, api) {
      const extra = isObj(o.__extra) ? o.__extra : o, from = isObj(extra.design) ? extra.design : isObj(extra.d) ? extra.d : extra; if (!isObj(from)) { api.error('json: it needs a design'); return false; }
      const mix = (a, b) => { for (const k of Object.keys(b)) if (isObj(a[k]) && isObj(b[k])) mix(a[k], b[k]); else a[k] = b[k]; return a; }, whole = Array.isArray(from.cables) && Array.isArray(from.circuits); x.d = M.clean(whole ? from : mix(M.clone(x.d), from));
      if (typeof extra.view === 'string') x.view = extra.view; if (isObj(extra.opt)) x.opt = { ...x.opt, ...extra.opt }; return { label: 'Design', value: whole ? 'A whole design' : Object.keys(from).slice(0, 6).join(', ') };
    },
    /* A link's layout is solved when it opens (app.due), and Thermal shown unless it names a view */
    patch(x, api) { if (M.clean(x.d).circuits.length) x.ran = api.given('view') ? 'stay' : 'show'; },
    describe: k => ({ label: R && R.done[k] ? R.done[k].label : k, el: null })
  });
  /* What the AI reference and its checks read (_ref/agent-lib.mjs) */
  const blank = M.blank(), line = (pre, rows, was, ctx) => rows.map(q => ({ key: pre + q.f.k, group: q.title, label: word(q.f.l, ctx), t: q.f.t, unit: word(q.f.u, ctx), lo: q.f.min, hi: q.f.max, int: !!q.f.int, std: !!q.f.std, list: q.f.k === 'cable' ? null : q.f.o ? (typeof q.f.o === 'function' ? q.f.o(ctx) : q.f.o) : null, was: was ? get(was, q.f.k) : undefined }));
  window.__CDS_AGENT = {
    keys() {
      const cab = ready('hv132-630cu'), doc = M.clean({ cables: [cab] }); app.circuitPut(doc.cables[0].id, 'flat')(doc, null); const c = doc.circuits[0], ctx = { c, cab: doc.cables[0], doc, scene: doc.scene };
      return { opt: Object.entries(OPTS).map(([k, q]) => [`cable1.opt.${k}`, q.l, q.takes]), scene: line('scene.', T.scene, blank.scene, blank.scene), study: line('study.', T.study, blank.study, blank.study), mesh: line('mesh.', T.mesh, blank.mesh, blank.mesh), cable: line('cable1.', T.cable, null, { ...ready('mv20-3x240al'), cores: 3 }), circuit: line('circuit1.', T.circuit, c, ctx),
        part: Object.entries(MAKE).map(([k, q]) => { const p = M.clean({ parts: [q.make] }).parts[0]; return { key: k, name: q.name, type: p.type, rows: line('part1.', T.part[p.type], p, { c: p, doc, scene: doc.scene }) }; }), crossing: line('crossing1.', T.crossing, CROSS, { c: CROSS, doc, scene: doc.scene }) };
    },
    cables: () => TEMPLATES.map(t => ({ id: t.tpl, group: t.group, name: t.name, sub: t.sub })), quick: () => QUICKSTARTS.map(q => { const { name, ...keys } = keysOf(app, { ...q.doc(), name: 'x' }); return { id: q.id, name: q.name, sub: q.sub, keys }; }),
    get: k => { const v = get(app.d, k); return v == null ? '' : String(v); }, set: (k, v) => app.edit(d => set(d, k, +v), 'Edit'), keysOf: d => keysOf(app, d), lay: (d, l) => lay(app, d, l), same
  };
}
