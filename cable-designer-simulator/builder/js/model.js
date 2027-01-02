/* The document: what a new one holds, how one from a file is made safe, how circuits are
   grouped and taken apart, and which of its inputs a result stands on. */

import { fillDoc, place, formation, laid, PART, CIRCUIT, STUDY, MESH, SCENE } from './engine/build.js';
import { fillCable, layers } from './engine/cable.js';
import { cleanOpt, optKey } from './engine/optimise.js';
import { CIRCUIT_F, PART_F, PART_NAME, CROSS_F, CROSS, SCENE_F, STUDY_F, MESH_F, LAYER, cableFields, flat, get, set, hold } from './schema.js';

export const clone = o => JSON.parse(JSON.stringify(o));
export const blank = () => clean({});
export const newId = (d, p) => { const used = new Set([...d.cables, ...d.circuits, ...d.parts, ...d.crossings].map(q => q.id)); let n = 1; while (used.has(p + n)) n++; return p + n; };
export const cabOf = (d, c) => d.cables.find(q => q.id === c.cable);
export const isEmpty = d => !d.circuits.length && !d.parts.length && !d.crossings.length;
export const nextName = (list, base) => { let n = 1; while (list.some(q => q.name === base + ' ' + n)) n++; return base + ' ' + n; };

/* ---- Made safe ---- every field held to its limits, what is unknown dropped, what is missing at its default */
const obj = v => v && typeof v === 'object' && !Array.isArray(v) ? v : {}, arr = v => Array.isArray(v) ? v.filter(q => q && typeof q === 'object') : [], id = (v, d) => typeof v === 'string' && /^[\w-]{1,24}$/.test(v) || typeof v === 'number' ? String(v) : d;
function held(fields, src, base, ctx) { const o = base; for (const f of fields) { let v = get(src, f.k); if (v === undefined) continue; v = hold(f, v, ctx(o)); if (v !== undefined) set(o, f.k, v); } return o; }
export function clean(src) {
  src = obj(src); const d = fillDoc({}); d.name = typeof src.name === 'string' ? src.name.slice(0, 80) : ''; const seen = new Set(), own = (v, p, i) => { let k = id(v, p + (i + 1)); while (seen.has(k)) k += 'b'; seen.add(k); return k; };
  const sc = obj(src.scene); held(flat(SCENE_F), sc, d.scene, () => d.scene); d.scene.layers = arr(sc.layers).slice(0, 8).map(l => held(LAYER, l, { d: 0.6, rho: 1 }, () => d.scene));
  d.cables = arr(src.cables).slice(0, 60).map((c, i) => { const base = fillCable(null), names = { k: 'name', t: 'text' }; for (const g of ['ms', 'sh', 'arm']) if (c[g] === undefined) base[g].type = 'none'; if (c.cores === undefined) base.cores = 1; held([names, ...cableFields], c, base, () => ({ ...base, cores: +c.cores || 1 })); base.name ||= 'Cable ' + (i + 1); base.id = own(c.id, 'k', i); if (typeof c.tpl === 'string') base.tpl = c.tpl.slice(0, 40); if (obj(c.opt) === c.opt) base.opt = cleanOpt(c.opt); return base; });
  const known = d.cables.map(c => c.id);
  d.circuits = arr(src.circuits).slice(0, 40).filter(c => known.includes(String(c.cable))).map((c, i) => {
    const o = { ...clone(CIRCUIT), name: 'Circuit ' + (i + 1), cable: String(c.cable) }, cab = d.cables.find(q => q.id === o.cable); held(flat(CIRCUIT_F), c, o, b => ({ c: b, cab, doc: d, scene: d.scene })); o.id = own(c.id, 'c', i);
    const lf = +c.lf; if (Number.isFinite(lf) && c.lf !== null) o.lf = Math.min(1, Math.max(0.05, lf)); if (Array.isArray(c.curve) && c.curve.length === 24 && c.curve.every(v => Number.isFinite(+v) && +v >= 0) && c.curve.some(v => +v > 0)) o.curve = c.curve.map(v => Math.min(1000, +v));
    if (Array.isArray(c.pos)) { const p = arr(c.pos).slice(0, 18).filter(q => Number.isFinite(+q.x) && Number.isFinite(+q.d)).map(q => ({ x: Math.max(-500, Math.min(500, +q.x)), d: Math.max(-200, Math.min(200, +q.d)), ...([0, 1, 2].includes(q.ph) ? { ph: q.ph } : {}) })); if (p.length) o.pos = p; }
    if (o.form === 'custom' && !o.pos) o.form = 'flat'; return o;
  });
  d.parts = arr(src.parts).slice(0, 60).filter(p => PART_F[p.type]).map((p, i) => { const o = { type: p.type, name: PART_NAME[p.type] + ' ' + (i + 1), x: 0, d: 1, ...clone(PART[p.type] || (p.type === 'line' ? { w: 4, ang: 0 } : {})) }; held(flat(PART_F[p.type]), p, o, b => ({ c: b, doc: d, scene: d.scene })); o.id = own(p.id, 'p', i); if (p.type === 'fill' && Array.isArray(p.pts) && p.pts.length > 2 && p.pts.length < 40 && p.pts.every(q => Array.isArray(q) && Number.isFinite(+q[0]) && Number.isFinite(+q[1]))) o.pts = p.pts.map(q => [+q[0], +q[1]]); return o; });
  d.crossings = arr(src.crossings).slice(0, 12).map((c, i) => { const o = { name: 'Crossing ' + (i + 1), ...CROSS }; held(flat(CROSS_F), c, o, b => ({ c: b, doc: d, scene: d.scene })); if (!known.includes(String(o.cable))) { o.cable = known[0] || null; if (o.kind === 'circuit' && !o.cable) o.kind = 'heat'; } o.id = own(c.id, 'x', i); return o; });
  held(flat(STUDY_F), obj(src.study), d.study, () => d.study); held(flat(MESH_F), obj(src.mesh), d.mesh, () => d.mesh); if (d.study.kind === 'sup' && d.scene.type !== 'air') d.study.kind = 'amp'; return d;
}

/* ---- What a result stands on ---- names, probes and cables not laid are left out. An Optimised cable goes by its
   settings: its layers are the pick, which comes of them. The shape of the day counts once its Daily load is on. */
export function solveKey(d) {
  const used = new Set([...d.circuits.map(c => c.cable), ...d.crossings.filter(x => x.on && x.kind === 'circuit').map(x => x.cable)]), s = { ...d.study }, need = { amp: [], cur: [], day: [], emer: ['lf0', 'find', 'over', 'hours'], sc: ['tsc', 'ti', 'tf', 'ts'], sup: [] }[s.kind] || [];
  const strip = o => { const { name, tpl, ...r } = o; return r; }, scene = d.scene, mesh = d.mesh.q === 'custom' ? d.mesh : { ...d.mesh, N: 0, g: 0 }, daily = s.kind === 'day' || d.cables.some(c => used.has(c.id) && c.opt?.limits.daily);
  return JSON.stringify([d.cables.filter(c => used.has(c.id)).map(c => c.opt ? optKey(c) : strip(c)), d.circuits.map(c => strip(daily ? c : { ...c, lf: 1, curve: null })), d.parts.filter(p => p.type !== 'probe' && p.type !== 'line').map(strip), d.crossings.map(strip), scene, mesh, s.kind, need.map(k => s[k])]);
}

/* ---- Circuits ---- */
/* Every cable of a circuit where its formation puts it, before a duct moves it. */
export const spots = (d, c) => { const cab = cabOf(d, c); return cab ? formation(c, cab, layers(cab).De) : []; };
export const spotPh = (cab, p) => p.ph === null || p.ph === undefined ? {} : { ph: p.ph };
/* A formation let go: each cable keeps its place and becomes its own to move. */
export function free(d, c) { const cab = cabOf(d, c); if (cab.cores > 1 || (c.form === 'custom' && c.pos)) return; c.pos = spots(d, c).map(p => ({ x: +p.x.toFixed(5), d: +p.d.toFixed(5), ...spotPh(cab, p) })); c.form = 'custom'; }
export const centre = (d, c) => { const l = spots(d, c); return l.length ? [l.reduce((a, p) => a + p.x, 0) / l.length, l.reduce((a, p) => a + p.d, 0) / l.length] : [c.x, c.d]; };
/* Back to a formation about the middle of where the cables are. */
export function reform(d, c, form) { if (c.form === 'custom' && c.pos) { const n = c.pos.length, [x, y] = centre(d, c); c.x = +x.toFixed(3); c.d = +y.toFixed(3); const cab = cabOf(d, c), per = cab.sys === 'dc' ? Math.min(2, n) : 3; if (cab.sys === 'dc') c.poles = per; c.np = Math.max(1, Math.round(n / per)); } c.pos = null; c.form = form; }
/* A circuit laid with another cable design: its formation is kept where the new one can have it. */
export function recable(d, c, id) {
  const a = cabOf(d, c); c.cable = id; const b = cabOf(d, c); if (!a || !b) return; if (b.cores > 1 && c.form === 'custom') { const [x, y] = centre({ ...d, cables: d.cables.map(q => q === b ? a : q) }, c); c.x = +x.toFixed(3); c.d = +y.toFixed(3); c.pos = null; c.form = 'flat'; c.np = 1; }
  if (b.sys === 'dc') { if (['tre', 'tres'].includes(c.form)) c.form = 'touch'; if (c.form === 'custom' && c.pos) { c.poles = Math.min(2, c.pos.length); c.np = Math.ceil(c.pos.length / c.poles); c.pos.forEach((p, i) => { p.ph = i % c.poles; }); } } else if (a.sys === 'dc' && c.form === 'custom') reform(d, c, 'flat');
}
export function shift(c, dx, dy) { if (c.form === 'custom' && c.pos) c.pos.forEach(p => { p.x = +(p.x + dx).toFixed(5); p.d = +(p.d + dy).toFixed(5); }); c.x = +(c.x + dx).toFixed(5); c.d = +(c.d + dy).toFixed(5); }
/* How a circuit lies in the seabed: 'in', 'part' or 'out' as a whole, the depths of its top and bottom (m),
   and how much of its height is below the seabed. */
export function lying(d, c) { const l = spots(d, c), r = layers(cabOf(d, c)).De / 2000, at = l.map(p => laid(p.d, r)), top = Math.min(...l.map(p => p.d)) - r, bot = Math.max(...l.map(p => p.d)) + r; return { at: at.every(q => q === 'in') ? 'in' : at.every(q => q === 'out') ? 'out' : 'part', top, bot, share: bot / (bot - top) }; }
/* Laid another way: under a metre of seabed, sunk by a share of its height, or resting on it. */
export function lay(d, c, at, share = 0.5) { const q = lying(d, c); shift(c, 0, at === 'in' ? 1 - q.top : at === 'out' ? -q.bot : share * (q.bot - q.top) - q.bot); }
/* After a cable is taken out of a custom circuit. */
export function tidyPos(d, c) { const dc = cabOf(d, c).sys === 'dc', n = c.pos.length; if (dc) c.poles = Math.min(2, n); c.np = Math.max(1, Math.ceil(n / (dc ? c.poles : 3))); }
/* Several single-core circuits become one. Returns what stops it, or null and does it. */
export function groupCircuits(d, ids) {
  const l = d.circuits.filter(c => ids.includes(c.id)); if (l.length < 2) return 'Select two or more cables to group.';
  const cab = cabOf(d, l[0]); if (l.some(c => c.cable !== l[0].cable)) return 'A circuit is made of one kind of cable. These use different ones.'; if (cab.cores > 1) return 'A three-core cable is a circuit on its own.';
  const pos = l.flatMap(c => spots(d, c)), per = cab.sys === 'dc' ? 2 : 3; if (pos.length > 18) return 'A circuit holds up to 18 cables.';
  pos.sort((a, b) => a.x - b.x || a.d - b.d); const n = Math.ceil(pos.length / per), first = l[0];
  // parallel sets sit together: the first of each phase, then the second
  first.pos = pos.map((p, i) => ({ x: p.x, d: p.d, ph: cab.sys === 'dc' ? i % 2 : i % 3 })); first.form = 'custom'; first.np = n; first.poles = Math.min(2, pos.length); d.circuits = d.circuits.filter(c => c === first || !ids.includes(c.id)); return null;
}
export function ungroup(d, cid) {
  const c = d.circuits.find(q => q.id === cid), cab = c && cabOf(d, c); if (!c || cab.cores > 1) return 'A three-core cable stays one circuit.'; const l = spots(d, c); if (l.length < 2) return 'This is a single cable already.';
  const at = d.circuits.indexOf(c), out = []; d.circuits.splice(at, 1); l.forEach((p, i) => { const q = { ...clone(c), id: '', name: c.name + ' ' + (cab.sys === 'dc' ? '+−'[p.ph] : 'ABC'[p.ph]) + (l.length > 3 ? Math.floor(i / 3) + 1 : ''), form: 'custom', np: 1, poles: 1, pos: [{ x: p.x, d: p.d, ph: p.ph }] }; q.id = newId({ ...d, circuits: [...d.circuits, ...out] }, 'c'); out.push(q); });
  d.circuits.splice(at, 0, ...out); return out.map(q => q.id);
}

const things = d => [...d.circuits.map(c => ({ get: () => centre(d, c), by: (x, y) => shift(c, x, y) })), ...d.parts.map(p => ({ get: () => [p.x, p.d], by: (x, y) => { p.x += x; p.d = +(p.d + y).toFixed(4); } }))];
/* ---- Moving between scenes ---- heights in open air are negative depths, and a tunnel takes its cables in */
export function toScene(d, type) {
  const from = d.scene.type; if (from === type) return; d.scene.type = type; if (type !== 'air' && d.study.kind === 'sup') d.study.kind = 'amp'; const all = things(d);
  if (!all.length) return; const at = all.map(o => o.get()), mx = at.reduce((s, p) => s + p[0], 0) / at.length, my = at.reduce((s, p) => s + p[1], 0) / at.length, move = (x, y) => all.forEach(o => o.by(x, y));
  if (type === 'tunnel') move(d.scene.tun.x - mx, d.scene.tun.d - my); else if (from === 'tunnel') move(0, (type === 'air' ? -1 : 1) - my); else if (type === 'air' && my > (from === 'subsea' ? -0.3 : 0)) move(0, -my - 1); else if (from === 'air' && my < 0 || from === 'subsea' && type === 'buried' && my < 0.3) move(0, 1 - my);
}
/* Another support in open air. A pole or a tower takes what lies near the ground up to its arms, and what it took up
   comes back down when it goes. */
const LIFT = { pole: 7, tower: 12 };
export function toMount(d, mount) {
  const was = LIFT[d.scene.mount]; if (mount === d.scene.mount) return; d.scene.mount = mount; d.scene.sup.span = null; if (mount === 'tower' && d.scene.sup.mat === 'grp') d.scene.sup.mat = 'steel'; const all = things(d); if (d.scene.type !== 'air' || !all.length) return; const low = Math.min(...all.map(o => -o.get()[1])), up = LIFT[mount], to = up ? low < 4.5 || Math.abs(low - was) < 1e-3 ? up : null : Math.abs(low - was) < 1e-3 ? 1 : null;
  if (to !== null) all.forEach(o => o.by(0, low - to));
}
/* A spot clear of what is there, at the usual depth. */
export function spare(d, wide = 0.3) {
  const P = place(d), s = d.scene, base = s.type === 'air' ? -(LIFT[s.mount] || 1) : s.type === 'tunnel' ? s.tun.d : 1; if (!P.length && !d.parts.length) return [s.type === 'tunnel' ? s.tun.x : 0, base];
  const r = Math.max(...P.map(k => k.x + k.De / 2), ...d.parts.map(p => p.x + Math.max(p.w || 0, (p.do || p.dia || 0) / 1000) / 2), -1e9); return [+(r + 0.25 + wide / 2).toFixed(2), P.length ? +P[P.length - 1].d.toFixed(2) : base];
}
