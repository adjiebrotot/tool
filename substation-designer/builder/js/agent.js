/* AI links (SharedAgent in shared.js): a chatbot writes
     builder/#load&v=1&kv=132&lv=33&scheme=dbb&circuits=hv:ohl:n:2,lv:cable:s:6&txs=2&mva=60&why.scheme=...
   Its keys are the Quick Builder's options, by the names generator.js reads them under, so the link
   describes a substation and the builder lays it out here. What the builder does not set follows:
     basis, nb                     the clearance basis of the switchyards, what a change may move
     site.<k> meta.<k> draw.<k>    the earthing and shielding figures, the title block, the drawing style
     json                          a whole design as Save writes it, or parts of one to lay over the rest
   A link starts from a Quick start template (qs) or from the Quick Builder's own defaults.
   Frozen like a Share link: add keys, never rename one. */

import { QB_DEFAULTS, TEMPLATES, COMPASS, generate, lastFit, sidesOf, spreadCircuits } from './generator.js';
import { circuitsOnto } from './ui/circuits.js';
import { normalise, clone, SCHEMES } from './model.js';
import { BASES } from './classes.js';
import { NEIGHBOURS } from './pins.js';
import { area, selfCross, plotXY } from './plot.js';
import { shiftGrid } from './sheetset.js';
import { layout } from './layout.js';
import * as PM from './perimeter.js';
import * as DS from './drawstyle.js';

const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);
const low = s => String(s).trim().toLowerCase();
const num = s => { const t = String(s).replace(/[\s_,$]/g, '').replace(/\u2212/g, '-').replace(/%$/, ''); return /^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(t) ? parseFloat(t) : NaN; };
const R1 = v => Math.round(v * 10) / 10;
const SCHEME_LIST = Object.entries(SCHEMES).filter(([k]) => k !== 'own');

/* ---- The keys ----
   t: num (lo, hi, int, u), text, bool, or a list of choices (o). Words as the Quick Builder has them. */
const N = (k, l, lo, hi, u, x) => ({ k, l, t: 'num', lo, hi, u, ...x }), O = (k, l, o) => ({ k, l, t: 'opt', o }), B = (k, l) => ({ k, l, t: 'bool' }), S = (k, l, x) => ({ k, l, t: 'text', ...x });
const count = (k, l, hi) => N(k, l, 0, hi, '', { int: true });
export const BRIEF = [
  O('siteMode', 'Land', [['auto', 'Sized to fit the design'], ['fixed', 'A plot of a given size or outline']]),
  N('W', 'Plot width, east to west', 30, 1500, 'm'), N('D', 'Plot depth, north to south', 30, 1500, 'm'),
  O('turn', 'Turn of the yard in the plot', [['auto', 'The builder\u2019s choice'], ['0', '0°'], ['90', '90° anticlockwise'], ['180', '180°'], ['270', '270° anticlockwise']]),
  N('kv', 'HV voltage', 33, 550, 'kV'), N('lv', 'LV voltage', 3, 522.5, 'kV'),
  count('txs', 'Transformers', 8), N('mva', 'Rating of each transformer', 5, 1500, 'MVA'), count('spares', 'Future bays', 8),
  count('lines', 'HV overhead lines', 40), count('cables', 'HV cables', 40), count('lvFeeders', 'LV feeders', 40),
  O('feederConn', 'LV feeders leave by', [['cable', 'Cable'], ['open', 'Overhead line']]),
  O('lineFrom', 'Lines come in from', [['auto', 'The builder\u2019s choice'], ['n', 'North'], ['e', 'East'], ['s', 'South'], ['w', 'West']]),
  O('lineOut', 'Lines go out', [['same', 'The same side'], ['opposite', 'The opposite side'], ['left', 'To the left'], ['right', 'To the right'], ['both', 'To both sides']]),
  O('hvMode', 'Substation', [['outdoor', 'Outdoor, air-insulated'], ['indoor', 'Indoor, gas-insulated']]),
  O('scheme', 'Busbar scheme', SCHEME_LIST),
  O('busType', 'Busbars', [['strung', 'Strung conductor'], ['tubular', 'Tubular, on posts']]),
  O('dsType', 'Disconnectors', [['cb', 'Centre break'], ['db', 'Double break'], ['vb', 'Vertical break'], ['pg', 'Pantograph on the busbars'], ['kn', 'Knee type']]),
  O('cbType', 'Circuit breakers', [['cb', 'Live tank'], ['cbdt', 'Dead tank']]),
  O('hvConn', 'Transformer HV connection', [['bush', 'Open bushings'], ['cable', 'Cable']]),
  O('lvMode', 'LV switchgear', [['outdoor', 'Outdoor switchyard'], ['indoor', 'Indoor switchgear building'], ['none', 'Not drawn']]),
  O('lvConn', 'Transformer LV connection', [['auto', 'Cable to 36 kV, else bushings'], ['cable', 'Cable'], ['bush', 'Open bushings']]),
  O('lvGear', 'LV switchgear type', [['auto', 'Metal-clad to 24 kV, gas-insulated above'], ['mc', 'Metal-clad, air-insulated'], ['gis', 'Gas-insulated']]),
  B('building', 'Control building'), B('masts', 'Lightning masts'), B('roads', 'Roads'), B('trenches', 'Cable trenches'),
];
export const SITE = [
  N('rho', 'Soil resistivity', 5, 10000, 'Ω·m'), N('mesh', 'Earth grid mesh', 0, 20, 'm'), N('If', 'Earth fault current into the grid', 0, 100, 'kA'),
  O('ew', 'Shield wires', [['none', 'None, or run by hand'], ['each', 'On each structure'], ['link', 'Strung between the structures']]),
  B('peaks', 'Shield wire peaks on the portals'), N('Rs', 'Rolling sphere radius', 5, 60, 'm'),
  N('e0', 'Site grid, east of the corner', -1e7, 1e7, 'm'), N('n0', 'Site grid, north of the corner', -1e7, 1e7, 'm'),
];
export const META = [S('project', 'Project'), S('client', 'Client'), S('site', 'Site or location'), S('dwg', 'Drawing number'), S('designed', 'Designed'), S('drawn', 'Drawn'), S('checked', 'Checked'), S('approved', 'Approved'), S('date', 'Date of issue', { date: true }), S('status', 'Status')];
const C = DS.CHOICES, pick = (k, l) => O(k, l, C[k].map(([v, t]) => [String(v), t]));
export const DRAW = [
  O('sheet', 'Sheet', ['auto', 'A0', 'A1', 'A2', 'A3', 'B', 'C', 'D', 'E'].map(k => [k, k === 'auto' ? 'Auto' : k])), N('scale', 'Plan scale, 1 to', 0, 10000, ''),
  pick('std', 'Drawing standard'), pick('lang', 'Language of the drawings'), pick('units', 'Units on the drawings'), pick('dimu', 'Dimensions in'), pick('dec', 'Decimal marker'), pick('date', 'Date'), pick('phases', 'Phase names'),
  O('font', 'Font', Object.entries(DS.FONTS).map(([k, f]) => [k, f.name])), pick('case', 'Letters'), pick('tsize', 'Text size'), pick('lw', 'Line weight'),
  O('pal', 'Colours', Object.entries(DS.PALETTES).map(([k, p]) => [k, p.name])), pick('term', 'Dimension line ends'), pick('dimText', 'Dimension figures'), pick('lvl', 'Levels'), pick('proj', 'Projection symbol'), pick('zorder', 'Grid references read'), pick('pens', 'Line weights to'), pick('screen', 'On screen'),
  B('dims', 'Dimensions'), B('labels', 'Labels'), B('sheetOn', 'Frame and title block'), B('egrid', 'Earth grid'), B('cl', 'Bay centre lines'), B('tl', 'Transmission lines outside the fence'), B('levels', 'Height chain and levels'), B('clear', 'Clearance line (H)'), B('prot', 'Protection on the SLD'),
  B('zones', 'Grid references in the border'), B('north', 'North point'), B('sbar', 'Scale bars'), B('legend', 'Legend'), B('notes', 'Notes'), B('ctab', 'Clearance table'), B('etab', 'Equipment table'), B('kplan', 'Key plan'), B('refs', 'Reference drawings'), B('revs', 'Revision rows'),
];
const STYLE = O('draw', 'Drawing style', DS.TEMPLATES.map(t => [t.id, t.name])), BASIS = O('basis', 'Clearance basis', Object.entries(BASES).map(([k, b]) => [k, b.long])), NB = O('nb', 'Neighbours of a change', Object.entries(NEIGHBOURS));
const VIEW = O('view', 'View', [['plan', 'Plan'], ['section', 'Sections'], ['3d', '3D'], ['sld', 'SLD']]);
const GROUPS = { site: SITE, meta: META, draw: DRAW }, TITLE = S('title', 'Name');
const PLOT = { plot: 'Plot', 'plot.access': 'Road side of the plot', 'plot.name': 'Name of the plot' };
const BUILDS = new Set([...BRIEF.map(f => f.k), 'circuits', ...Object.keys(PLOT)]);
const SINGLE = ['title', 'circuits', 'plot', 'basis', 'nb', 'view', 'draw', ...BRIEF.map(f => f.k)], FAMILY = ['site.', 'meta.', 'draw.', 'plot.'];

/* ---- A link's keys onto a design ----
   list: [[key, value], ...], from: the design under them, base: the options of the Quick start the
   link names, json: its structured part. Returns the design with o (the options it was built from, or
   null) and tried (those it was asked for), done: key → { label, value }, fails: key → why, held:
   [key, given, used], stop (why the builder refused) and the view. */
export function lay(from, list, base = null, json = null) {
  const G = Object.fromEntries(list), done = {}, fails = {}, held = [];
  let d = from, o = null, tried = null, stop = '', view = null;
  const no = (k, why) => { fails[k] = why; return undefined; };
  function read(f, s, key) {
    s = String(s).trim();
    if (f.date) return /^(\d{4}-\d{2}-\d{2})?$/.test(s) ? s : no(key, 'write the date as yyyy-mm-dd');
    if (f.t === 'text') return s.replace(/[\u0000-\u001f\u007f]+/g, ' ').slice(0, 200);
    if (f.t === 'bool') return /^(true|1|on|yes)$/i.test(s) ? true : /^(false|0|off|no)$/i.test(s) ? false : no(key, 'write true or false');
    if (f.t === 'num') {
      const n = num(s); if (!Number.isFinite(n)) return no(key, `"${s.slice(0, 40)}" is not a number`);
      const v = Math.min(f.hi, Math.max(f.lo, f.int ? Math.round(n) : n)); if (v !== n) held.push([key, n, v]); return v;
    }
    const hit = f.o.find(q => low(q[0]) === low(s)) || f.o.find(q => low(q[1]) === low(s));
    return hit ? hit[0] : no(key, `"${s.slice(0, 40)}" is not one of ${f.o.map(q => q[0]).join(', ')}`);
  }
  const say = (f, v) => f.t === 'bool' ? (v ? 'On' : 'Off') : f.t === 'num' ? String(v) + (f.u ? ' ' + f.u : '') : f.t === 'opt' ? (f.o.find(q => q[0] === String(v)) || [0, String(v)])[1] : v;
  const tell = (f, v, key = f.k) => { done[key] = { label: f.l, value: say(f, v) }; };
  const whole = isObj(json) && Array.isArray(json.yards), given = k => Object.hasOwn(G, k);

  /* 1. The substation: built from the options, or the whole design json holds */
  const asked = Object.keys(G).filter(k => BUILDS.has(k));
  if (whole) {
    d = normalise(json);
    for (const k of asked) no(k, 'json holds the whole design, so the Quick Builder is not run');
  } else if (base || asked.length) {
    const q = Object.assign({}, QB_DEFAULTS, base), read1 = {};
    for (const f of BRIEF) if (given(f.k)) { const v = read(f, G[f.k], f.k); if (v !== undefined) { read1[f.k] = v; q[f.k] = v; } }
    if (given('title')) { const v = read(TITLE, G.title, 'title'); if (v) { q.title = v; tell(TITLE, v); } }
    // A width, a depth or an outline is a plot of the reader's own, unless the link says otherwise
    if (given('plot')) { const p = readPlot(G, no, done); if (p) q.plot = p; else delete q.plot; }
    for (const k of ['plot.access', 'plot.name']) if (given(k) && !q.plot) fails[k] ||= 'it goes with plot';
    if (!('siteMode' in read1) && (q.plot || 'W' in read1 || 'D' in read1)) q.siteMode = 'fixed';
    if (q.siteMode !== 'fixed') for (const k of ['W', 'D', 'turn', 'plot']) if (k in read1 || (k === 'plot' && q.plot)) { no(k, 'the land is sized to fit, so it is not read'); delete read1[k]; delete done[k]; delete q[k]; if (k in QB_DEFAULTS) q[k] = QB_DEFAULTS[k]; }
    if (q.siteMode === 'fixed' && q.plot) for (const k of ['W', 'D']) if (k in read1) { no(k, 'the plot has its own outline'); delete read1[k]; }
    if (q.turn === 'auto' || q.turn == null) delete q.turn; else q.turn = +q.turn;
    // The voltages as the form keeps them: the lower one under the higher, outdoors from 33 kV
    const top = R1(q.kv * 0.95), down = [11, 20, 22, 33, 66, 110, 132, 150, 220].filter(v => v < q.kv), was = q.lv;
    if (!(q.lv <= top)) { q.lv = 'lv' in read1 ? top : down[down.length > 3 ? 3 : down.length - 1] || 11; if ('lv' in read1) { held.push(['lv', was, q.lv]); read1.lv = q.lv; } }
    if (q.lvMode === 'outdoor' && (q.lv < 33 || q.hvMode === 'indoor')) { q.lvMode = 'indoor'; if ('lvMode' in read1) { held.push(['lvMode', 'outdoor', 'indoor']); read1.lvMode = 'indoor'; } }
    if (given('circuits')) {
      const L = readCircuits(G.circuits, q, no);
      if (L) {
        q.circuits = L; const n = v => L.filter(c => c.v === v).length;
        done.circuits = { label: 'Lines and cables', value: n('hv') + ' HV, ' + n('lv') + ' LV' };
        for (const k of COUNTS) if (k in read1) { no(k, 'circuits says it'); delete read1[k]; }
      }
    } else if (COUNTS.some(k => k in read1)) delete q.circuits;
    if (!q.txs) for (const k of OF_TX) if (k in read1) { no(k, 'there is no transformer'); delete read1[k]; }
    tried = q;
    let made = null; try { made = generate(clone(q)); } catch (e) { console.error(e); stop = 'The builder stopped on an error.'; }
    if (made) { o = q; d = PM.settleWatch(normalise(made), layout); for (const f of BRIEF) if (f.k in read1) tell(f, read1[f.k]); }
    else { stop ||= (lastFit && lastFit.message) || 'The builder could not lay it out.'; for (const k of Object.keys(done)) delete done[k]; }
  } else if (given('title')) { const v = read(TITLE, G.title, 'title'); if (v) { d = clone(d); d.meta.title = v; tell(TITLE, v); } }

  /* 2. What the builder leaves to the reader */
  d = clone(d);
  if (isObj(json) && !whole) d = normalise(mix(d, json));
  if (given('basis')) { const v = read(BASIS, G.basis, 'basis'); if (v) { if (!d.yards.length) no('basis', 'there is no switchyard yet'); else { for (const y of d.yards) y.clr = { ...y.clr, basis: v }; tell(BASIS, v); } } }
  if (given('nb')) { const v = read(NB, G.nb, 'nb'); if (v) { if (v === 'always') delete d.nb; else d.nb = v; tell(NB, v); } }
  if (given('draw')) { const v = read(STYLE, G.draw, 'draw'); if (v) { d.draw = DS.withTemplate(d.draw, v); tell(STYLE, v); } }
  for (const [g, F] of Object.entries(GROUPS)) {
    for (const f of F) { const key = g + '.' + f.k; if (!given(key)) continue; const v = read(f, G[key], key); if (v === undefined) continue; const put = PUT[g](d, f.k, v); if (put === false) { no(key, 'it is not one of the scales offered'); continue; } done[key] = { label: f.l, value: f.k === 'scale' ? (put ? '1:' + put : 'Auto') : say(f, put ?? v) }; }
    for (const k of Object.keys(G)) if (k.startsWith(g + '.') && !done[k] && !fails[k]) no(k, 'there is no such setting');
  }
  for (const k of Object.keys(G)) if (k.startsWith('plot.') && !(k in PLOT)) no(k, 'there is no such setting');
  if (given('view')) { const v = read(VIEW, G.view, 'view'); if (v) { view = v === 'section' ? 'sec' : v; tell(VIEW, v); } }
  return { d: normalise(d), o, tried, done, fails, held, stop, view, whole };
}
const mix = (a, b) => { for (const k of Object.keys(b)) if (isObj(a[k]) && isObj(b[k])) mix(a[k], b[k]); else a[k] = b[k]; return a; };
/* Writing one figure, as its panel does. Returns what it became where that differs. */
const PUT = {
  site(d, k, v) {
    const s = d.site;
    if (k === 'mesh') return (s.mesh = v > 0 ? Math.max(2, v) : 0);
    if (k === 'If') { if (v) s.If = v; else delete s.If; } else if (k === 'peaks') { if (v) delete s.peaks; else s.peaks = false; } else if (k === 'ew') { delete s.ew; delete s.ewLink; if (v === 'link') s.ewLink = true; else if (v === 'none') s.ew = 'none'; } else if (k === 'e0') shiftGrid(d, v, s.n0 || 0); else if (k === 'n0') shiftGrid(d, s.e0 || 0, v); else s[k] = v;
  },
  meta(d, k, v) { d.meta[k] = v; },
  draw(d, k, v) {
    const w = d.draw;
    if (k === 'scale') { const L = DS.scalesFor(DS.styleOf(d)); if (v && !L.includes(v)) return false; w.scale = v; return v; }
    if (k === 'sheet') { w.sheet = DS.sheetFor(w.std || 'iso', v); return w.sheet; }
    if (k === 'std') { for (const q of DS.STD_KEYS) delete w[q]; w.sheet = DS.sheetFor(v, w.sheet); }
    if (k === 'egrid') { if (v) delete w.egrid; else w.egrid = false; } else if (k === 'tl') { if (v) w.tl = true; else delete w.tl; } else if (k === 'tsize' || k === 'lw') w[k] = +v; else { w[k] = v; if (k === 'pal') delete w.col; }
  }
};

/* plot=lat,lon;lat,lon;…  plot.access=the side the road is on, 1 from the first corner to the second */
function readPlot(G, no, done) {
  let ll = String(G.plot).split(/[;|]/).filter(s => s.trim()).map(s => s.split(',').map(num));
  if (ll.length > 3 && ll[0].join() === ll[ll.length - 1].join()) ll.pop();
  if (ll.length < 3 || ll.length > 60 || ll.some(p => p.length !== 2 || !p.every(Number.isFinite) || Math.abs(p[0]) > 85 || Math.abs(p[1]) > 180)) { no('plot', 'write three corners or more as latitude,longitude, with semicolons between'); return null; }
  let access = -1;
  if ('plot.access' in G) { const n = num(G['plot.access']); if (Number.isInteger(n) && n >= 1 && n <= ll.length) { access = n - 1; done['plot.access'] = { label: PLOT['plot.access'], value: 'Side ' + n }; } else no('plot.access', 'write the number of a side, 1 to ' + ll.length); }
  ll = ll.map(p => p.map(v => +v.toFixed(7)));
  const xy = plotXY(ll), n = ll.length; let size = 0;
  if (xy) { if (n > 3 && selfCross(xy)) { no('plot', 'its sides cross'); return null; } size = Math.abs(area(xy)); }
  if (!(size >= 100) || size > 4e6) { no('plot', size > 4e6 ? 'it is over 4 km², so check the corners' : 'it is too small, so check the corners'); return null; }
  // anticlockwise, as the map gives it back; side i becomes side n - 2 - i of the reversed outline
  if (area(ll.map(([la, lo]) => [lo * Math.cos(ll[0][0] * Math.PI / 180), la])) < 0) { ll.reverse(); if (access >= 0) access = ((n - 2 - access) % n + n) % n; }
  const name = String(G['plot.name'] || '').replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, 80);
  if (name) done['plot.name'] = { label: PLOT['plot.name'], value: name };
  done.plot = { label: PLOT.plot, value: n + ' corners, ' + Math.round(size).toLocaleString('en-GB') + ' m²' };
  return { ll, access, name };
}
/* circuits=<hv or lv>:<ohl or cable>:<side>:<how many>,…  side: n, e, s, w, or a number, the sides of a
   traced plot clockwise from the one that faces north */
function readCircuits(s, q, no) {
  const sides = sidesOf(q), out = [];
  for (const p of String(s).split(',').filter(t => t.trim())) {
    const [v, type, side, n = '1'] = p.split(':').map(low), many = num(n), ty = { ohl: 'ohl', line: 'ohl', cable: 'cable' }[type], at = COMPASS[side] != null ? null : num(side);
    if (!['hv', 'lv'].includes(v) || !ty || !(Number.isInteger(many) && many >= 1) || (at !== null && !(sides && Number.isInteger(at) && at >= 1 && at <= sides.length))) { no('circuits', `"${p.slice(0, 40)}" is not hv or lv, ohl or cable, ${sides ? 'n, e, s, w or a side from 1 to ' + sides.length : 'n, e, s or w'}, and how many`); return null; }
    for (let i = 0; i < many && out.length <= 40; i++) out.push(at === null ? { v, type: ty, side } : { v, type: ty, edge: at - 1, bear: sides[at - 1].bear });
  }
  if (out.length > 40) { no('circuits', 'the builder takes 40 at most'); return null; }
  return sides ? circuitsOnto({ circuits: out }, sides) : spreadCircuits(out);
}

/* ---- A design as keys ----
   The options it was built from and what was changed since that a key can say, once laying them gives
   the same design; else the whole design in json. The traced picture stays out of a link. */
const bare = d => { const c = normalise(JSON.parse(JSON.stringify(d))); delete c.under; return c; };
export const same = d => JSON.stringify(sorted(bare(d)));
const sorted = v => Array.isArray(v) ? v.map(sorted) : isObj(v) ? Object.fromEntries(Object.keys(v).sort().map(k => [k, sorted(v[k])])) : v;
const READ = {
  site: (d, k) => k === 'ew' ? (d.site.ewLink ? 'link' : d.site.ew === 'none' ? 'none' : 'each') : k === 'peaks' ? d.site.peaks !== false : d.site[k] ?? 0,
  meta: (d, k) => d.meta[k] || '',
  draw: (d, k) => k === 'sheet' || k === 'scale' ? d.draw[k] : k === 'pal' ? d.draw.pal || 'std' : k === 'tl' ? d.draw.tl === true : DRAW.find(f => f.k === k).t === 'bool' ? d.draw[k] !== false : DS.styleOf(d)[k]
};
const COUNTS = ['lines', 'cables', 'lvFeeders', 'feederConn', 'lineFrom', 'lineOut'], OF_TX = ['mva', 'lv', 'hvConn', 'lvMode', 'lvConn', 'lvGear'];
const effect = o => JSON.stringify(sorted({ ...QB_DEFAULTS, ...o, title: '' }));
function optionKeys(o) {
  const q = { ...QB_DEFAULTS, ...o }, K = {}, t = TEMPLATES.find(z => effect(z.o) === effect(o));
  if (t) return q.title === t.o.title ? { qs: t.id } : { qs: t.id, title: q.title };
  const fixed = q.siteMode === 'fixed', plot = fixed && q.plot, own = Array.isArray(q.circuits);
  K.title = q.title; K.kv = String(q.kv);
  if (plot) { K.plot = plot.ll.map(p => p.join(',')).join(';'); if (plot.access >= 0) K['plot.access'] = String(plot.access + 1); if (plot.name) K['plot.name'] = plot.name; }
  else if (fixed) { K.siteMode = 'fixed'; K.W = String(q.W); K.D = String(q.D); }
  if (fixed && q.turn != null && q.turn !== 'auto') K.turn = String(q.turn);
  if (own) {
    const L = [];
    for (const c of q.circuits) {
      const id = [c.v === 'lv' ? 'lv' : 'hv', c.type === 'cable' ? 'cable' : 'ohl', plot && Number.isInteger(c.edge) ? c.edge + 1 : c.side].join(':'), z = L[L.length - 1];
      if (z && z[0] === id) z[1]++; else L.push([id, 1]);
    }
    K.circuits = L.map(([id, n]) => id + (n > 1 ? ':' + n : '')).join(',');
  }
  // (what the link's reader is likely to change is said even where it is the default)
  const always = ['lv', 'txs', 'mva', 'scheme', 'lines', 'lvFeeders'];
  for (const { k } of BRIEF) {
    if (['kv', 'siteMode', 'W', 'D', 'turn'].includes(k) || (own && COUNTS.includes(k)) || (!q.txs && OF_TX.includes(k))) continue;
    if (q[k] !== undefined && (q[k] !== QB_DEFAULTS[k] || always.includes(k))) K[k] = String(q[k]);
  }
  return K;
}
export function keysOf(d, from) {
  if (from) {
    const { qs, ...K } = optionKeys(from), t = qs && TEMPLATES.find(z => z.id === qs), R = lay(d, Object.entries(K), t ? t.o : null);
    if (!R.stop) {
      const m = bare(d), b = clone(R.d), X = {}, basis = [...new Set(m.yards.map(y => y.clr.basis))];
      if (m.meta.title !== b.meta.title) X.title = m.meta.title;
      if (basis.length === 1 && b.yards.some(y => y.clr.basis !== basis[0])) X.basis = basis[0];
      if (m.nb !== b.nb) X.nb = m.nb || 'always';
      const style = DS.matchTemplate(m.draw);
      if (style && DS.matchTemplate(b.draw) !== style) { X.draw = style.id; b.draw = DS.withTemplate(b.draw, style.id); }
      for (const [g, F] of Object.entries(GROUPS)) for (const f of F) {
        const v = READ[g](m, f.k);
        if (String(v) !== String(READ[g](b, f.k))) { X[g + '.' + f.k] = String(v); PUT[g](b, f.k, v); }
      }
      // (what was built and these keys on it: the same design, or they do not say it all)
      if (same(lay(R.d, Object.entries(X)).d) === same(d)) return { ...(qs ? { qs } : {}), ...K, ...X };
    }
  }
  return { json: JSON.stringify(bare(d)) };
}
const enc = s => encodeURIComponent(s).replace(/%(3A|2C|3B|20|2F)/gi, (m, h) => ({ '3A': ':', '2C': ',', '3B': ';', 20: '%20', '2F': '/' })[h.toUpperCase()]);
export function linkOf(app) {
  const K = keysOf(app.d, app.from), v = { sec: 'section', '3d': '3d', sld: 'sld' }[app.view];
  if (v) K.view = v;
  return location.origin + location.pathname + '#load&v=1&' + Object.entries(K).map(([k, s]) => k + '=' + enc(s)).join('&');
}

/* ---- The page's side ---- */
/* Whether the page opened on a link, whose design takes the place of the start dialog */
const HASH = location.hash.replace(/^#/, '');
export const LINKED = /^load(?:[&=?/]|$)/.test(HASH) || (/(?:^|&)open=[^&]/.test(HASH) && /(?:^|&)s=/.test(HASH));
const plain = s => { try { return decodeURIComponent(s.replace(/\+/g, '%20')); } catch { return s; } };
const ours = k => SINGLE.includes(k) || FAMILY.some(f => k.startsWith(f));
function given() {
  const G = {};
  for (const p of (/^load/.test(HASH) ? HASH : '').split('&')) { const e = p.indexOf('='), k = plain(e < 0 ? p : p.slice(0, e)).trim().replace(/^amp;/, ''); if (ours(k) && k.length <= 120) G[k] = plain(e < 0 ? '' : p.slice(e + 1)); }
  return Object.entries(G).filter(e => e[1].length <= 16384);
}
export function wire(app) {
  let R = null, base = null, J = null;
  const templateOf = k => TEMPLATES.find(t => low(t.id) === low(k) || low(t.name) === low(k));
  function run(x, api) {
    if (R) return;
    const all = given(), builds = all.some(e => BUILDS.has(e[0])), design = J && J.design;
    R = lay(x.d, all, base && base.o, design);
    if (R.stop) {   // refused: the Quick start alone, or what was there, with the form holding what was asked
      const was = R;
      if (base) R = lay(x.d, all.filter(e => !BUILDS.has(e[0]) && e[0] !== 'title'), base.o, design);
      Object.assign(R, { stop: was.stop, fails: { ...R.fails, ...was.fails }, held: was.held });
      x.qb = was.tried;
      api.error('No feasible layout found. ' + String(R.stop).replace(/\.$/, ''));
    } else if (builds && R.o) x.qb = R.o;
    x.d = R.d;
    if (R.o) x.from = R.o; else if (R.whole) x.from = null;
    x.view = R.view || (J && J.view) || 'plan';
    if (J && J.sec) x.sec = J.sec;
  }
  const key = (raw, x, api, k) => {
    run(x, api);
    for (const h of R.held) if (h[0] === k) api.clamp(k, String(h[1]), String(h[2]));
    if (R.done[k]) return R.done[k];
    if (R.fails[k] || !(R.stop && (BUILDS.has(k) || k === 'title'))) api.error(k + ': ' + (R.fails[k] || 'it could not be read'));
    return false;
  };
  const compact = {}, family = {};
  for (const k of SINGLE) compact[k] = (raw, x, api) => key(raw, x, api, k);
  for (const k of FAMILY) family[k] = key;
  if (window.SharedAgent) SharedAgent.register({
    tool: 'substation-designer', compact, family, banner: '#sdbAgent',
    preset: k => { const t = templateOf(k); if (!t) return false; base = t; return t.name; },
    /* json: a design in the form Save writes, whole (it has yards), or only the parts of it to change, in which a list replaces the one there */
    json(o, x, api) {
      const e = isObj(o.__extra) ? o.__extra : o, design = isObj(e.d) ? e.d : isObj(e.design) ? e.design : e;
      if (!isObj(design)) { api.error('json: it needs a design'); return false; }
      J = { design, view: ['plan', 'sec', '3d', 'sld'].includes(e.view) ? e.view : null, sec: typeof e.sec === 'string' ? e.sec : '' };
      return { label: 'Design', value: Array.isArray(design.yards) ? 'A whole design' : Object.keys(design).slice(0, 6).join(', ') };
    },
    patch(x, api) { if (base || J) run(x, api); },
    describe: k => ({ label: R && R.done[k] ? R.done[k].label : k, el: null })
  });
  /* What the AI reference and its checks read (_ref/agent-lib.mjs) */
  const row = pre => f => ({ key: pre + f.k, label: f.l, t: f.t, unit: f.u || '', lo: f.lo, hi: f.hi, list: f.o || null, was: pre ? undefined : QB_DEFAULTS[f.k] });
  window.__SDB_AGENT = {
    keys: () => ({ brief: BRIEF.map(row('')), site: SITE.map(row('site.')), meta: META.map(row('meta.')), draw: DRAW.map(row('draw.')), style: row('')(STYLE), basis: row('')(BASIS), nb: row('')(NB), view: row('')(VIEW) }),
    templates: () => TEMPLATES.map(t => ({ id: t.id, name: t.name, text: t.text, keys: Object.fromEntries(Object.entries(t.o).map(([k, v]) => [k, String(v)])) })),
    get: k => { const [g, f] = k.split('.'), v = READ[g](app.d, f); return v == null ? '' : String(v); }, set: (k, v) => app.commit('Edit', d => { const [g, f] = k.split('.'); PUT[g](d, f, +v); }), keysOf: (d, from) => keysOf(d, from), lay, same,
  };
}
