/* AI links (SharedAgent in shared.js): a chatbot writes
     builder/#load&v=1&qs=collgar&money.price=70&land.home=1500&why.land.home=...
   Every key is the path of a value in the design (state.js), so a link and a saved file name things alike.
   Places are latitude,longitude in degrees; a list of places is parted by semicolons, a list of areas by |.
   Frozen like a Share link: add keys, never rename one. */
import { fresh, item as itemOf, normalise, own, pack, unpack } from './state.js';
const FL = window.FarmLand, isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);
const N = (label, lo, hi, unit) => ({ t: 'num', label, lo, hi, unit }), B = label => ({ t: 'on', label }), O = (label, list) => ({ t: 'pick', label, list }), T = (label, max = 80) => ({ t: 'text', label, max });

export const KEYS = {
  name: T('Name'), place: T('Place'),
  'grid.mw': N('Grid connection', 0.1, 5000, 'MW'), 'grid.kv': N('Grid voltage', 1, 800, 'kV'),
  'goal.kind': O('Goal', { set: 'best cost at a set MW', most: 'most MW that pays' }), 'goal.mw': N('Turbines, MW', 0.1, 5000, 'MW'), 'goal.limit': N('Net cost at most', -1e5, 1e5, 'US$ million'),
  'land.home': N('Distance to homes', 0, 20000), 'land.by': O('Distance to homes counted in', { m: 'metres', tip: 'tip heights' }), 'land.road': N('Distance to roads', 0, 5000, 'm'), 'land.line': N('Distance to power lines', 0, 5000, 'm'), 'land.rail': N('Distance to the railway', 0, 5000, 'm'), 'land.steep': N('Steepest ground', 1, 100, '%'), 'land.homes': B('Homes on the map'), 'land.nature': B('Reserve, trees and scrub kept clear'), 'land.there': B('Wakes of turbines already there'),
  'tech.type': O('Turbine', { 'nrel-3.3-148': '', 'nrel-4-150': '', 'nrel-5.5-175': '', 'nrel-6-170': '' }), 'tech.all': B('Try every turbine'),
  'hubs.opt': B('Optimise the hub height'), 'hubs.lo': N('Hub height, lowest', 40, 250, 'm'), 'hubs.hi': N('Hub height, highest', 40, 250, 'm'), 'hubs.at': N('Hub height', 40, 250, 'm'), 'hubs.two': B('Two hub heights'), tip: N('Highest tip', 30, 500, 'm'), clear: N('Lowest blade', 0, 200, 'm'),
  near: N('Keep apart', 2, 20, 'rotors'), along: N('Keep apart along the wind', 0, 30, 'rotors'), rows: B('Straight rows'),
  'wind.v': N('Average speed', 2, 15, 'm/s'), 'wind.h': N('Measured at', 5, 200, 'm'), 'wind.shear': N('Rise with height', 0, 0.6), 'wind.ti': N('Turbulence', 0.03, 0.3), 'wind.rho': N('Air density', 0.7, 1.5, 'kg/m³'),
  'battery.mode': O('Battery', { none: '', set: '', best: '' }), 'battery.mw': N('Battery power', 0.1, 5000, 'MW'), 'battery.h': N('Battery runs for', 0.25, 24, 'h'), 'battery.usd': N('Battery cost', 0, 5000, 'US$/kWh'), 'battery.eff': N('Battery round trip', 10, 100, '%'), 'battery.upkeep': N('Battery upkeep', 0, 50, '% a year'), 'battery.renewYear': N('Battery renewed every', 1, 100, 'years'), 'battery.renew': N('Battery renewal, share of its cost', 0, 100, '%'),
  'road.w': N('Road width', 2, 30, 'm'), 'road.climb': N('Steepest road', 1, 30, '%'), 'road.tilt': N('Tilt across a road', 0, 10, '°'), 'road.bend': N('Tightest bend', 5, 500, 'm'), 'cable.cap': N('A cable takes', 1, 500, 'MW'), 'cable.kv': N('Cable voltage', 1, 132, 'kV'), 'pad.l': N('Pad length', 5, 300, 'm'), 'pad.w': N('Pad width', 5, 300, 'm'), 'pad.slope': N('Pad slope', 0, 10, '%'), 'base.w': N('Foundation width', 1, 60, 'm'), 'base.d': N('Foundation depth', 0.5, 20, 'm'),
  'earth.on': B('Optimise the cut and fill'), 'earth.dig': N('Cut and fill', 0, 1000, 'US$/m³'), 'earth.bring': N('Soil brought in', 0, 1000, 'US$/m³'), 'earth.take': N('Soil taken away', 0, 1000, 'US$/m³'), 'earth.top': N('Topsoil', 0, 100, 'US$/m²'), 'earth.keep': N('Soil kept after compacting', 0.3, 1.3), 'earth.batter': N('Sides, 1 in', 0.5, 10),
  'money.price': N('Energy price, day', 0, 1000, 'US$/MWh'), 'money.eve': N('Energy price, 5 to 9 pm', 0, 5000, 'US$/MWh'), 'money.priceOn': B('Energy price counted'), 'money.priceFrom': N('Energy price from year', 1, 100), 'money.priceTo': N('Energy price to year', 1, 100), 'money.priceChange': N('Energy price, yearly change', -20, 20, '%'), 'money.life': N('Life', 1, 60, 'years'), 'money.disc': N('Discount', 0, 40, '%'), 'money.fade': N('Fade', 0, 10, '% a year'), 'money.upkeep': N('Upkeep', 0, 500000, 'US$/MW a year'), 'money.rent': N('Land rent', 0, 1e9, 'US$ a year'), 'money.grid': N('Grid connection cost', 0, 1e10, 'US$'), 'money.close': N('Closing down', 0, 1e10, 'US$'),
  'money.rotor': N('Rotor', 0, 1e8, 'US$'), 'money.nacelle': N('Nacelle', 0, 1e8, 'US$'), 'money.tower': N('Tower', 0, 1e8, 'US$'), 'money.base': N('Foundation', 0, 1e8, 'US$'), 'money.erect': N('Putting it up', 0, 1e8, 'US$'), 'money.transport': N('Transport, finance', 0, 1e8, 'US$'), 'money.pad': N('Pad and transformer', 0, 1e7, 'US$'), 'money.road': N('Road', 0, 1e5, 'US$/m'), 'money.cable': N('Cable', 0, 1e5, 'US$/m'),
  'loss.run': N('Loss, standing still', 0, 60, '%'), 'loss.elec': N('Loss, electrical', 0, 60, '%'), 'loss.blade': N('Loss, dirty blades', 0, 60, '%'), 'loss.curve': N('Loss, below the curve', 0, 60, '%'), 'loss.stop': N('Loss, told to stop', 0, 60, '%'), 'loss.past': N('Loss, against the promise', 0, 60, '%'),
  'unc.wind': N('Uncertainty, measured wind speed', 0, 60, '%'), 'unc.years': N('Uncertainty, good and poor years', 0, 60, '%'), 'unc.height': N('Uncertainty, wind rising with height', 0, 60, '%'), 'unc.site': N('Uncertainty, wind across the site', 0, 60, '%'), 'unc.wake': N('Uncertainty, wakes', 0, 60, '%'), 'unc.loss': N('Uncertainty, power curve and other losses', 0, 60, '%'),
  'sheet.title': T('Drawing title'), 'sheet.project': T('Project'), 'sheet.site': T('Site'), 'sheet.no': T('Drawing number', 40), 'sheet.rev': T('Revision', 8), 'sheet.by': T('Designed', 40), 'sheet.chk': T('Checked', 40), 'sheet.date': T('Date', 10), 'sheet.size': O('Sheet', { auto: '', A0: '', A1: '', A2: '', A3: '' }), 'sheet.std': O('Drawing standard', { iso: 'ISO', iec: 'IEC', ansi: 'ANSI' }), 'sheet.scale': O('Scale, 1 to', { auto: '', 1000: '', 2000: '', 2500: '', 5000: '', 10000: '', 20000: '', 25000: '', 50000: '', 100000: '' }), 'sheet.contour': O('Heights every, m', { auto: '', 0.5: '', 1: '', 2: '', 5: '', 10: '', 20: '' }), 'sheet.status': O('Status', { CONCEPT: '', PRELIMINARY: '' }),
};
export const PLACES = { boundary: 'Boundary', connection: 'Grid connection', homes: 'Homes added', keep: 'Kept clear', turbines: 'Turbines' };
const YES = /^\s*(true|1|on|yes)\s*$/i, NO = /^\s*(false|0|off|no)\s*$/i;
const dec = s => { try { return decodeURIComponent(String(s).replace(/\+/g, ' ')); } catch (e) { return String(s); } };
const at = (o, p) => p.split('.').reduce((v, k) => (v == null ? undefined : v[k]), o), put = (o, p, v) => { const q = p.split('.'), k = q.pop(); let t = o; q.forEach(s => { t = isObj(t[s]) ? t[s] : (t[s] = {}); }); t[k] = v; };
// The snapshot's design, whole while the link works on it
const design = x => { if (!x.__whole) { Object.defineProperty(x, '__whole', { value: unpack(x.d), configurable: true }); } return x.__whole; }, done = x => { x.d = pack(design(x)); };

function key(k, q) {
  return (raw, x, api) => {
    const s = dec(raw).trim(), d = design(x); let v, say;
    if (q.t === 'num') { if (s === '') v = at(fresh(), k); else { const n = api.number(s); if (!isFinite(n)) { api.error(`${k}: "${s.slice(0, 40)}" is not a number`); return false; } v = Math.max(q.lo, Math.min(q.hi, n)); if (v !== n) api.clamp(k, String(n), String(v)); } say = (v == null ? 'empty' : v.toLocaleString('en-AU', { maximumFractionDigits: 6 })) + (q.unit ? ' ' + q.unit : k === 'land.home' ? d.land.by === 'tip' ? ' tip heights' : ' m' : ''); }
    else if (q.t === 'on') { if (!YES.test(s) && !NO.test(s)) { api.error(`${k}: write true or false`); return false; } v = YES.test(s); say = v ? 'On' : 'Off'; }
    else if (q.t === 'pick') { const l = Object.keys(q.list), hit = l.find(o => o.toLowerCase() === s.toLowerCase()) || l.find(o => q.list[o].toLowerCase() === s.toLowerCase()); if (!hit) { api.error(`${k}: "${s.slice(0, 40)}" is not one of ${l.join(', ')}`); return false; } v = hit; say = q.list[hit] || (k === 'tech.type' ? (window.WindFarm.catalogue.find(t => t.id === hit) || { name: hit }).name : hit); }
    else { v = s.replace(/[\u0000-\u001f\u007f]+/g, ' ').slice(0, q.max); say = v; }
    put(d, k, v); done(x); return { value: say };
  };
}
const pairs = s => s.split(';').map(p => p.split(',').map(v => parseFloat(v))).filter(p => p.length > 1 && isFinite(p[0]) && isFinite(p[1]) && Math.abs(p[0]) <= 84 && Math.abs(p[1]) <= 180);
function anchor(d, p) { if (!d.at) { d.at = [+p[0].toFixed(5), +p[1].toFixed(5)]; d.zone = FL.zone(p[1]); } return FL.proj(d.at[0], d.at[1], d.zone); }
const xy = (P, p) => P.fwd(p[0], p[1]).map(v => Math.round(v * 10) / 10);
const place = {
  boundary: (s, d, api) => { const R = s.split('|').map(pairs).filter(r => r.length > 2); if (!R.length) { api.error('boundary: it needs three or more points, each latitude,longitude, parted by semicolons'); return null; } if (d.src || !d.rings.length) { Object.assign(d, { src: null, at: null, zone: null, rings: [], hub: null, items: [] }); } const P = anchor(d, [R[0].reduce((q, p) => q + p[0], 0) / R[0].length, R[0].reduce((q, p) => q + p[1], 0) / R[0].length]), ok = R.map(r => r.map(p => xy(P, p))).filter(r => !FL.crosses(r)); if (!ok.length) { api.error('boundary: its lines cross'); return null; } d.rings = ok; return ok.reduce((q, r) => q + r.length, 0) + ' points'; },
  connection: (s, d, api) => { const p = pairs(s)[0]; if (!p) { api.error('connection: write latitude,longitude'); return null; } const q = xy(anchor(d, p), p); d.hub = { x: q[0], y: q[1] }; return p[0].toFixed(4) + ', ' + p[1].toFixed(4); },
  homes: (s, d, api) => { const L = pairs(s); if (!L.length) { api.error('homes: write latitude,longitude, parted by semicolons'); return null; } const P = anchor(d, L[0]); L.slice(0, 300).forEach(p => { const q = xy(P, p); d.items.push({ k: 'home', x: q[0], y: q[1], id: d.next++ }); }); return String(L.length); },
  keep: (s, d, api) => { const R = s.split('|').map(pairs).filter(r => r.length > 2); if (!R.length) { api.error('keep: it needs three or more points'); return null; } const P = anchor(d, R[0][0]); R.slice(0, 100).forEach(r => d.items.push({ k: 'keep', p: r.map(p => xy(P, p)), id: d.next++ })); return R.length + (R.length > 1 ? ' areas' : ' area'); },
  turbines: (s, d, api) => { const L = pairs(s); if (!L.length) { api.error('turbines: write latitude,longitude, parted by semicolons'); return null; } const P = anchor(d, L[0]); d.items = d.items.filter(q => q.k !== 'wt'); L.slice(0, 400).forEach(p => { const q = xy(P, p); d.items.push({ k: 'wt', x: q[0], y: q[1], id: d.next++ }); }); return String(L.length); },
};
const app = () => window.WindFarm;
const compact = {}; Object.keys(KEYS).forEach(k => { compact[k] = key(k, KEYS[k]); });
Object.keys(PLACES).forEach(k => { compact[k] = (raw, x, api) => { const d = design(x), v = place[k](dec(raw).trim(), d, api); if (v == null) return false; if (k === 'turbines' || k === 'boundary') delete x.asked; done(x); return { value: v }; }; });
compact.view = (raw, x, api) => { const v = dec(raw).trim(); if (!['map', 'plan', 'earth', 'section', '3d'].includes(v)) { api.error('view: write map, plan, earth, section or 3d'); return false; } x.view = v; return { value: v }; };

/* A turbine's own price, by its id; and a name for every key of a group that is not there, rather than "not recognised" */
const family = { 'tech.price.': (raw, x, api, k) => { const id = k.slice(11).toLowerCase(), t = window.WindFarm.catalogue.find(q => q.id === id), n = api.number(dec(raw)); if (!t || !(n >= 0)) { api.error(`${k}: write tech.price.<turbine id>=<US$>`); return false; } const d = design(x); d.tech.price = { ...d.tech.price, [t.id.replace(/\./g, '~')]: n }; done(x); return { value: 'US$' + n.toLocaleString('en-AU') }; } };
[...new Set(Object.keys(KEYS).filter(k => k.includes('.')).map(k => k.split('.')[0] + '.'))].forEach(g => { family[g] = (raw, x, api, k) => { api.error(`${k}: there is no such setting`); return false; }; });
/* What the AI reference and its check read (_ref/agent-lib.mjs) */
window.__WF_AGENT = { keys: KEYS, start: fresh, get: k => { const v = at(app().d, k); return v == null ? '' : String(v); }, set(k, v) { put(app().d, k, KEYS[k].t === 'num' ? +v : v); app().changed(k); } };

if (window.SharedAgent) SharedAgent.register({
  tool: 'wind-farm-optimiser', compact, family, banner: '#wfAgent',
  ready: () => new Promise(ok => { const t0 = Date.now(), go = () => { const a = app(); if (a && a.started) ok(); else if (Date.now() - t0 > 20000) ok(); else setTimeout(go, 40); }; go(); }),
  preset: async k => { const m = { collgar: 'Collgar', warradarge: 'Warradarge', iea36: 'IEA case', iea: 'IEA case' }, id = String(k).trim().toLowerCase().replace(/[^a-z0-9]/g, ''), hit = id === 'iea' || id === 'ieacase' ? 'iea36' : m[id] ? id : null; return hit && (await app().openQuick(hit, true)) ? m[hit] : false; },
  // json: a whole design, in the form Save writes (d), or only the parts of it to change
  json(o, x, api) {
    const got = isObj(o.state) ? o.state : o, extra = isObj(got.__extra) ? got.__extra : got, from = isObj(extra.d) ? extra.d : extra; if (!isObj(from)) { api.error('json: it needs a design'); return false; }
    const d = design(x), mix = (a, b) => { Object.keys(b).forEach(k => { if (isObj(b[k]) && isObj(a[k])) mix(a[k], b[k]); else a[k] = b[k]; }); return a; }, whole = Array.isArray(from.rings) && !!from.at, n = whole ? unpack(from) : normalise(mix(JSON.parse(JSON.stringify(d)), from));
    Object.defineProperty(x, '__whole', { value: n, configurable: true }); done(x); if (typeof extra.view === 'string') x.view = extra.view; return { value: whole ? 'a whole design' : Object.keys(from).slice(0, 6).join(', ') };
  },
  describe: k => ({ label: (KEYS[k] || {}).label || PLACES[k] || (k.startsWith('tech.price.') ? 'Machine price' : '') || (k === 'view' ? 'View' : k === 'json' ? 'Design' : k), el: null }),
});

/* The link that opens this design, in words a person and a chatbot can read */
export function linkOf(a) {
  const d = a.d, base = d.src && a.quickBase ? a.quickBase : fresh(), out = ['v=1'], q = v => encodeURIComponent(v).replace(/%20/g, '+').replace(/%2C/g, ',').replace(/%3B/g, ';'); if (d.src && a.quickBase) out.push('qs=' + d.src);
  Object.keys(KEYS).forEach(k => { const v = at(d, k), b = at(base, k); if (v !== b && !(v == null && b == null) && !(k === 'tech.type' && !KEYS[k].list[v]) && !(k === 'place' && !v)) out.push(k + '=' + q(v == null ? '' : v)); });
  if (a.proj && d.at) {
    const P = p => a.proj.inv(p[0], p[1]).map(v => v.toFixed(5)).join(','), L = l => l.map(P).join(';'), same = JSON.stringify(d.rings) === JSON.stringify(base.rings);
    if (!same && d.rings.length) out.push('boundary=' + d.rings.map(L).join('|')); if (d.hub && JSON.stringify(d.hub) !== JSON.stringify(base.hub)) out.push('connection=' + P([d.hub.x, d.hub.y]));
    const isNew = i => !itemOf(base, i.id), homes = d.items.filter(i => i.k === 'home' && isNew(i)), keep = d.items.filter(i => i.k === 'keep' && isNew(i)); if (homes.length) out.push('homes=' + L(homes.map(i => [i.x, i.y]))); if (keep.length) out.push('keep=' + keep.map(i => L(i.p)).join('|'));
    const t = own(d), was = own(base); if (t.length && (t.length !== was.length || t.some((i, n) => i.x !== was[n].x || i.y !== was[n].y))) out.push('turbines=' + L(t.map(i => [i.x, i.y])));
  }
  return location.origin + location.pathname.replace(/index\.html$/, '') + '#load&' + out.join('&');
}
