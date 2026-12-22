/* A named standard: the voltage, the insulation level, the clearances and the layout figures a
   designer set on one switchyard, to give another the same.

   standard { name, kv, Um, LI, SI, clr{}, fig{}, kinds{} }     as a switchyard keeps them (model.js)

   The design keeps the ones its switchyards name (d.stds; y.std, the name), so a file opens with
   them anywhere, and this browser keeps every one saved, to offer in the next design. */

import { KV_MAX, CLR, BASES } from './classes.js';

const STORE = 'substation-designer-standards';
const copy = v => JSON.parse(JSON.stringify(v == null ? {} : v));
const FIGS = ['p', 'W', 'pitch', 'sup', 'ins', 'busZ', 'spanZ', 'bp', 'cond', 'tube', 'Ir', 'Irf', 'Ik', 'tk'];

// The figures of a switchyard as a standard, and a standard given to a switchyard
export function readStandard(y, name) {
  const fig = {};
  for (const k of FIGS) if (y.fig && y.fig[k] > 0) fig[k] = y.fig[k];
  return cleanStandard({ name, kv: y.kv, Um: y.Um, LI: y.LI, SI: y.SI, clr: copy(y.clr), fig, kinds: copy(y.kinds) });
}
export function applyStandard(d, y, s) {
  const fig = {};
  for (const [k, v] of Object.entries(y.fig || {})) if (!FIGS.includes(k)) fig[k] = v;
  Object.assign(y, { kv: s.kv, Um: s.Um, LI: s.LI, SI: s.SI, clr: copy(s.clr), fig: Object.assign(fig, copy(s.fig)), std: s.name });
  if (s.kinds && Object.keys(s.kinds).length) y.kinds = copy(s.kinds); else delete y.kinds;
  carryStandard(d, s);
}
export const follows = (y, s) => !!s && JSON.stringify(readStandard(y, s.name)) === JSON.stringify(cleanStandard(s));

export function cleanStandard(s) {
  if (!s || typeof s.name !== 'string' || !s.name.trim() || !(+s.kv > 0)) return null;
  const n = (v, lo, hi) => Math.min(hi, Math.max(lo, +v || 0)), clr = { basis: s.clr && BASES[s.clr.basis] ? s.clr.basis : 'iec' }, fig = {}, kinds = {};
  for (const k of Object.keys(CLR)) if (s.clr && +s.clr[k] > 0) clr[k] = +s.clr[k];
  if (s.clr && typeof s.clr.ref === 'string' && s.clr.ref) clr.ref = s.clr.ref.slice(0, 120);
  for (const k of FIGS) if (s.fig && +s.fig[k] > 0) fig[k] = +s.fig[k];
  for (const [k, v] of Object.entries(s.kinds || {})) { const q = {}; for (const f of ['W', 'p']) if (v && +v[f] > 0) q[f] = +v[f]; if (Object.keys(q).length) kinds[k] = q; }
  return { name: s.name.trim().slice(0, 60), kv: n(s.kv, 1, KV_MAX), Um: n(s.Um, 1, 1200), LI: n(s.LI, 1, 4000), SI: n(s.SI, 0, 3000), clr, fig, kinds };
}
export function carryStandard(d, s) {
  d.stds = (d.stds || []).filter(v => v.name !== s.name).concat([cleanStandard(s)]);
}

/* ---- This browser's own list ---- */
export function savedStandards() {
  try { const v = JSON.parse(localStorage.getItem(STORE) || '[]'); return Array.isArray(v) ? v.map(cleanStandard).filter(Boolean) : []; } catch (e) { return []; }
}
function store(list) { try { localStorage.setItem(STORE, JSON.stringify(list)); return true; } catch (e) { return false; } }
export const saveStandard = s => store(savedStandards().filter(v => v.name !== s.name).concat([cleanStandard(s)]).sort((a, b) => a.name.localeCompare(b.name)));
export const forgetStandard = name => store(savedStandards().filter(v => v.name !== name));
// Every standard a design can use: its own first, then this browser's others
export function standardsFor(d) {
  const own = d.stds || [];
  return [...own, ...savedStandards().filter(s => !own.some(v => v.name === s.name))].sort((a, b) => a.name.localeCompare(b.name));
}
