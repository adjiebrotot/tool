/* The Optimised cable: which cable, out of a maker's list or out of those built layer by layer, is the cheapest that
   holds every limit at the loads typed in.

     1  make the candidates     2  score each with IEC 60287 and the closed forms      3  rank them by the goal
     4  solve the first that should pass in full, learn how far the formulas are off there, and go on until one has
        passed and nothing better can still pass

   A cable passes on current when no conductor in the design is over its own limit at the loads typed in, the circuits
   beside it included. Its room is the square root of (allowed rise / rise at those loads): 1 when the hottest conductor is
   just at its limit, less when it is over.

   The settings are the cable's own opt part (OPT below); its layers always hold the cable picked last. */

import { fillDoc, place, check } from './build.js';
import { layers, fillCable, sheathLayers, u0 } from './cable.js';
import { Section, circuitI } from './rating.js';
import { iec } from './iec60287.js';
import { daily, emergency, shortCircuit, dayCurve } from './studies.js';
import { crossings } from './crossing.js';
import { material, weight, lossValue, MAKE } from './cost.js';
import { bespoke, stressOf, screenHolds, SIZES, HV } from './bespoke.js';
import { build, wrong, MOST } from './catalogue.js';
import { template } from '../templates.js';

const TAU = 2 * Math.PI, clone = o => JSON.parse(JSON.stringify(o)), plain = ({ opt, ...c }) => c, sum = (l, f) => l.reduce((a, q) => a + f(q), 0);

/* ---- The settings ---- */
export const METHODS = ['custom', 'list'], GOALS = ['cost', 'life', 'diameter', 'losses'], SCREENS = ['wire', 'alw', 'al', 'pb', 'keep'];
/* What a limit asks for, in the order of the panel. A limit that is off is null. */
export const LIMITS = {
  current: [['°C', 30, 250, 90]],                                                   // true: the insulation's own
  conductor: [['kA', 0.1, 200, 40], ['s', 0.05, 5, 0.5]], screen: [['kA', 0.1, 200, 31.5], ['s', 0.05, 5, 0.5]],
  stress: [['kV/mm', 0.5, 50, 8], ['kV/mm', 0.5, 50, 4]],                           // at the conductor screen, at the insulation screen
  daily: [], emergency: [['× the load', 1, 5, 1.2], ['h', 0.02, 2000, 2]],          // daily: the circuit's own load factor or hours
  drop: [['%', 0.1, 50, 3], ['km', 0.01, 500, 1], ['pf', 0.1, 1, 0.9]], sheath: [['V', 1, 2000, 65], ['km', 0.01, 50, 0.5]],   // sheath: bonded at one end, over this length
  field: [['µT', 0.1, 10000, 100]], diameter: [['mm', 5, 500, 100]]                 // field: 1 m above the ground
};
export const OPT = {
  method: 'custom', goal: 'cost', limits: { current: true, conductor: null, screen: null, stress: null, daily: null, emergency: null, drop: null, sheath: null, field: null, diameter: null },
  list: { name: '', currency: 'USD', rows: [] }, try: { from: 'hv132-630cu', metal: ['cu', 'al'], size: [300, 2500], screen: ['wire', 'alw', 'al', 'pb'], insulation: 'work', jacket: 'work' },
  life: { price: 0.06, years: 30, rate: 0.05, llf: 0.5 }, pick: null
};
const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v), held = (v, a, b, d) => v !== null && v !== '' && v !== undefined && Number.isFinite(+v) ? Math.min(b, Math.max(a, +v)) : d, one = (v, list, d) => list.includes(v) ? v : d, text = (v, n) => typeof v === 'string' ? v.replace(/[\u0000-\u001f]+/g, ' ').slice(0, n) : '';
const NUM = ['size', 'kv', 'cores', 'dcon', 'ins', 'dins', 'screen', 'tape', 'sheathT', 'foil', 'jacket', 'od', 'kg', 'r20', 'price', 'amp'];
const cleanRow = r => { const o = {}; for (const k of ['name', 'maker']) { const t = text(r[k], 80); if (t) o[k] = t; } if (['cu', 'al'].includes(r.metal)) o.metal = r.metal; if (['solid', 'stranded', 'compact', 'milliken'].includes(r.shape)) o.shape = r.shape; if (['al', 'pb', 'cu', 'cal'].includes(r.sheath)) o.sheath = r.sheath; for (const k of NUM) if (r[k] !== null && r[k] !== '' && r[k] !== undefined && Number.isFinite(+r[k])) o[k] = +r[k]; if (isObj(r.cable)) o.cable = plain(fillCable(r.cable)); return o; };
/* Settings from a file or a link, made safe: what is unknown dropped, what is missing at its default, numbers held to their limits */
export function cleanOpt(src) {
  const s = isObj(src) ? src : {}, L = isObj(s.limits) ? s.limits : {}, T = isObj(s.try) ? s.try : {}, l = isObj(s.list) ? s.list : {}, y = isObj(s.life) ? s.life : {}, D = clone(OPT), o = { method: one(s.method, METHODS, D.method), goal: one(s.goal, GOALS, D.goal), limits: {} };
  for (const k in LIMITS) { const F = LIMITS[k], v = L[k]; if (v === undefined) { o.limits[k] = D.limits[k]; continue; } if (v === null || v === false) { o.limits[k] = null; continue; } if (!F.length) { o.limits[k] = true; continue; } if (k === 'current' && v === true) { o.limits[k] = true; continue; } const a = Array.isArray(v) ? v : [v], q = F.map(([, lo, hi, d], i) => held(a[i], lo, hi, d)); o.limits[k] = F.length > 1 ? q : q[0]; }
  o.list = { name: text(l.name, 80), currency: text(l.currency, 8) || D.list.currency, rows: (Array.isArray(l.rows) ? l.rows : []).filter(isObj).slice(0, MOST).map(cleanRow) }; if (l.of > o.list.rows.length) o.list.of = Math.min(MOST, Math.round(+l.of));
  const from = typeof T.from === 'string' ? template(T.from) : null, size = Array.isArray(T.size) ? T.size.map(v => held(v, SIZES[0], SIZES[SIZES.length - 1], null)) : [], some = (v, list, d) => { const q = (Array.isArray(v) ? v : []).filter((z, i, a) => list.includes(z) && a.indexOf(z) === i); return q.length ? q : d; };
  o.try = { from: from && from.sys !== 'dc' ? T.from : D.try.from, metal: some(T.metal, ['cu', 'al'], D.try.metal), size: size[0] && size[1] ? [Math.min(...size.slice(0, 2)), Math.max(...size.slice(0, 2))] : D.try.size, screen: some(T.screen, SCREENS, D.try.screen), insulation: one(T.insulation, ['work', 'keep'], 'work'), jacket: one(T.jacket, ['work', 'keep'], 'work') };
  o.life = { price: held(y.price, 0, 1e6, D.life.price), years: Math.round(held(y.years, 1, 100, D.life.years)), rate: held(y.rate, 0, 0.5, D.life.rate), llf: held(y.llf, 0, 1, D.life.llf) }; const p = s.pick;
  o.pick = isObj(p) ? { ...(Number.isInteger(p.row) && p.row > 0 && p.row <= o.list.rows.length ? { row: p.row } : ['cu', 'al'].includes(p.metal) && SIZES.includes(p.size) ? { metal: p.metal, size: p.size, screen: one(p.screen, SCREENS, 'keep') } : {}), proved: p.proved === true, carries: held(p.carries, 0, 1e5, null), ...(p.none in LIMITS ? { none: p.none } : {}) } : null; return o;
}
/* What the pick stands on: its settings, without the pick. The layers are left out with it, or each pick would put its own result out of date. */
export const optKey = c => { const o = cleanOpt(c.opt); return [c.id, c.U, o.method, o.goal, o.limits, o.method === 'list' ? o.list.rows.map(({ name, maker, amp, ...r }) => r) : o.try, o.goal === 'life' ? o.life : null]; };

/* ---- 1. The candidates ---- { i, name, mat, area, cable, price, fam (one metal, shape, maker and screen), bad } */
const METAL = { cu: 'Cu', al: 'Al' }, WITH = { wire: 'copper wires', alw: 'aluminium wires', al: 'aluminium sheath', pb: 'lead sheath' }, size = v => v.toLocaleString('en-US') + ' mm²';
export function candidates(cab, o) {
  if (o.method === 'list') {
    const priced = o.list.rows.some(r => r.price > 0);
    return o.list.rows.map((r, i) => {
      const bad = wrong(r) || (priced && !(r.price > 0) ? 'No price.' : null), k = { i: i + 1, name: r.name || `${size(r.size || 0)} ${METAL[r.metal] || ''}`.trim(), mat: r.metal, area: r.size, bad }; if (wrong(r)) return k;
      const c = r.cable ? clone(r.cable) : build(r).cable; if (!bad && volts(c.U) < volts(cab.U)) k.bad = `Made for ${r.kv} kV.`; return { ...k, cable: c, price: r.price ?? null, fam: [r.maker || '', r.metal, c.con.shape].join('|') };
    });
  }
  const base = { ...template(o.try.from), U: cab.U }, [lo, hi] = o.try.size, several = base.cores > 1, S = several ? ['keep'] : o.try.screen, rules = { insulation: o.try.insulation, jacket: o.try.jacket, stress: o.limits.stress || LIMITS.stress.map(f => f[3]), fault: o.limits.screen }; let i = 0;
  return o.try.metal.flatMap(mat => SIZES.filter(a => a >= lo && a <= hi).flatMap(area => S.map(screen => ({ i: ++i, name: `${size(area)} ${METAL[mat]}${WITH[screen] ? ', ' + WITH[screen] : ''}`, mat, area, screen, cable: bespoke(base, { mat, area, screen }, rules), price: null, fam: mat + '||' + screen, bad: null }))));
}
/* The highest voltage a rated voltage belongs to, IEC 60183: 30 and 33 kV cables are both made for 36 kV */
const volts = U => [1.2, 3.6, 7.2, 12, 17.5, 24, 36, 52, 72.5, 100, 123, 145, 170, 245, 300, 362, 420, 550].find(v => U <= v * 1.0001) || U;

/* ---- The design with a candidate in it ---- */
function setup(doc, id, o) {
  const d = clone({ ...doc, cables: doc.cables.map(plain), study: { ...doc.study, kind: 'amp' } }), full = fillDoc(d), at = d.cables.findIndex(c => c.id === id), on = full.circuits.map(c => c.on !== false), mine = full.circuits.flatMap((c, i) => on[i] && c.cable === id ? [i] : []);
  const load = full.circuits.map((c, i) => on[i] && c.load.mode !== 'amp' ? circuitI(full, c) : 0), turn = full.circuits.map(c => c.cable !== id && !!doc.cables.find(q => q.id === c.cable)?.opt);   // (another Optimised cable has a turn of its own)
  return { d, at, id, o, on, mine, load, turn, U: d.cables[at].U, name: d.cables[at].name, find: on.map((v, i) => v && !(load[i] > 0)), by: stand(full) };
}
function laid(x, k) { const d = { ...x.d, cables: [...x.d.cables], circuits: x.d.circuits.map((c, i) => x.load[i] > 0 ? { ...c, load: { ...c.load, mode: 'cur', I: x.load[i] } } : c) }; d.cables[x.at] = { ...k.cable, id: x.id, name: x.name, U: x.U, ...(typeof x.o.limits.current === 'number' ? { lim: { ...k.cable.lim, c: x.o.limits.current } } : {}) }; return d; }
const ambient = s => s.type === 'air' || s.type === 'tunnel' ? s.tAir : s.type === 'subsea' ? s.tSea : s.tSoil;
/* T: the hottest conductor of each circuit. Circuits that look for their own ampacity are at their limit by definition, so they are not asked. */
function roomOf(x, f, T) { const a = ambient(f.scene); return Math.min(...f.circuits.map((c, i) => { if (!x.on[i] || x.find[i] || x.turn[i]) return Infinity; const k = f.cables.find(q => q.id === c.cable), lim = layers(k).p.lim.c, t = T[i]; return !Number.isFinite(t) ? 0 : t <= a + 0.01 ? 99 : Math.sqrt(Math.max(0, lim - a) / (t - a)); })); }

/* ---- 2. Scored by the formulas ---- */
/* Where IEC 60287 has no formula, the one that ranks the cables: open air for a tunnel, a cylinder in the seabed for a cable that is not buried */
function stand(full) { const s = full.scene.type; return s === 'tunnel' ? 'air' : s === 'subsea' ? (iec(full)?.ok ? 'iec' : 'ms') : 'iec'; }
function formulas(d, find, by) { if (by !== 'air') return iec(d, { find, by }); const t = fillDoc(d).scene.tun, a = { ...d, parts: [], crossings: [], scene: { ...d.scene, type: 'air', tAir: (t.tin ?? 20) + 10, mount: 'wall' }, circuits: d.circuits.map(c => ({ ...c, d: -2 })) }; return iec(a, { find }); }
/* The peak of a day against the same load held, where the cable is buried: within Dx the soil follows the peak, past it the mean (Neher and McGrath, 1957) */
function dayPeak(f, P, r) {
  const s = f.scene, sea = s.type === 'subsea'; if (s.type === 'air' || s.type === 'tunnel') return r.cables.map(q => q.Tc); const rho = sea ? s.rhoSea : s.rho, Dx = 1.02 * Math.sqrt(86400 / (rho * (sea ? s.cvSea : s.cv) * 1e6)), a = ambient(s);
  return r.cables.map((q, i) => { const c = f.circuits[P[i].ci], y = c.curve && c.curve.length === 24 ? c.curve.map(Number) : dayCurve(c.lf, 24), m = Math.max(...y) || 1, mu = sum(y, v => (v / m) ** 2) / 24, near = (q.Wc + q.Ws + q.Wa + q.Wd) * rho / TAU * Math.log(Math.max(1, Dx / P[i].De)), far = q.Tj - a - near; return far > 0 ? q.Tc - (1 - mu) * far : q.Tc; });
}
/* One limit tested: { key, val, max, u, ok }. least: the value has to reach it, and not stay under it. */
const test = (key, val, max, u, least) => ({ key, val, max, u, ok: least ? val >= max * 0.9995 : val <= max * 1.0005 });
export function score(x, k) {
  const { o, mine, on, load } = x, l = o.limits, s = { ...k, lim: [], why: k.bad, room: NaN }; if (!k.cable) return s; const d = s.doc = laid(x, k), f = fillDoc(d), c = f.cables[x.at], L = layers(c), np = Math.min(...mine.map(i => Math.max(1, f.circuits[i].np | 0))); delete s.cable;
  s.De = L.De; s.kg = weight(c); s.cost = k.price ?? material(c) * MAKE; const P = place(f), own = P.flatMap((q, i) => mine.includes(q.ci) ? [i] : []); s.n = own.length; s.buy = s.n * s.cost; if (s.why) return s;
  const e = check(f, P).find(q => q.sev === 'e'); if (e) { s.why = e.msg; return s; }
  const r = formulas(d, x.find, x.by); if (!r?.ok) { s.why = 'IEC 60287 has no formula for this layout.'; return s; }
  const Tc = l.daily ? dayPeak(f, P, r) : r.cables.map(q => q.Tc); s.T = f.circuits.map((_, i) => Math.max(...P.flatMap((q, j) => q.ci === i ? [Tc[j]] : []))); s.room = l.current ? roomOf(x, f, s.T) : 99; const hot = Math.max(...mine.map(i => s.T[i])), lim = L.p.lim.c;
  s.Wj = sum(own, i => r.cables[i].Wc + r.cables[i].Ws + r.cables[i].Wa); s.Wd = sum(own, i => r.cables[i].Wd); if (o.goal === 'life') { const v = lossValue(o.life); s.life = s.buy + s.Wj * v.joule + s.Wd * v.diel; }
  const I = f.circuits.map((_, i) => load[i] || r.circuits[i].I), put = (...a) => s.lim.push(test(...a)); if (l.current) s.lim.push({ key: 'current', val: hot, max: lim, u: '°C', ok: s.room >= 1, room: s.room });
  if (l.conductor) put('conductor', shortCircuit(c, L, { tsc: l.conductor[1] }).con.I * np, l.conductor[0], 'kA', true); if (l.screen) put('screen', screenHolds(c, l.screen[1]) * np, l.screen[0], 'kA', true);
  if (l.stress) { const E = stressOf(c), q = l.stress, i = E[0] / q[0] >= E[1] / q[1] ? 0 : 1; s.lim.push({ key: 'stress', val: E[i], max: q[i], u: 'kV/mm', ok: E.every((v, j) => v <= q[j] * 1.0005), both: E }); }
  if (l.drop) put('drop', Math.max(...mine.map(i => voltDrop(f, P, r, i, load[i], l.drop[1], l.drop[2]))), l.drop[0], '%'); if (l.sheath) { const V = mine.filter(i => f.circuits[i].bond !== 'both').map(i => sheathV(f, P, i, I)).filter(v => v !== null); if (V.length) put('sheath', Math.max(...V) * l.sheath[1], l.sheath[0], 'V'); }
  if (l.field) put('field', fluxAt(f, P, I), l.field, 'µT'); if (l.diameter) put('diameter', L.De, l.diameter, 'mm'); const no = s.lim.find(q => q.key !== 'current' && !q.ok); if (no) s.why = no.key; return s;
}
/* Voltage drop, % of the line voltage, over km at a power factor */
export function voltDrop(f, P, r, ci, I, km, pf) {
  const c = f.circuits[ci], cab = f.cables.find(q => q.id === c.cable), own = P.filter(k => k.ci === ci), q = r.cables[P.findIndex(k => k.ci === ci)], np = Math.max(1, c.np | 0), L = own[0].L, dc = 2 * L.core.find(z => z.key === 'con').r1, U = cab.U * 1000; if (cab.sys === 'dc') return q.Rdc * I / np * km * 1000 / U * 100;
  const R = q.Rac * (1 + q.l1c + q.l1e + q.l2), D = cab.cores > 1 ? 2 * Math.hypot(L.cores[0].x, L.cores[0].y) * Math.sin(Math.PI / cab.cores) : own.length < 3 ? 1000 * Math.hypot(own[0].x - own[own.length - 1].x, own[0].d - own[own.length - 1].d) || dc : 1000 * Math.cbrt([[0, 1], [1, 2], [0, 2]].reduce((a, [i, j]) => a * Math.hypot(own[i].x - own[j].x, own[i].d - own[j].d), 1)), X = TAU * f.scene.f * 2e-7 * Math.log(D / (0.3894 * dc));
  return Math.sqrt(3) * I / np * (R * pf + X * Math.sqrt(Math.max(0, 1 - pf * pf))) * km * 1000 / U * 100;
}
/* Standing voltage of a sheath bonded at one end, V/km: every current in the section induces it. null where there is none. */
export function sheathV(f, P, ci, I) {
  const w = TAU * f.scene.f; let worst = null;
  for (const a of P) { if (a.ci !== ci || a.c.cores > 1) continue; const sl = sheathLayers(a.L); if (!sl.length) continue; let re = 0, im = 0; for (const b of P) { const c = f.circuits[b.ci]; if (c.on === false || b.ph === null) continue; const D = a === b ? (sl[0].r0 + sl[sl.length - 1].r1) / 2000 : Math.hypot(a.x - b.x, a.d - b.d), v = -w * 2e-7 * Math.log(D) * I[b.ci] / Math.max(1, c.np | 0), t = -TAU * b.ph / 3; re += v * Math.cos(t); im += v * Math.sin(t); } worst = Math.max(worst ?? 0, Math.hypot(re, im) * 1000); } return worst;
}
/* The highest flux density h metres over the ground, µT: the conductors' currents alone */
export function fluxAt(f, P, I, h = 1) {
  const on = P.filter(k => f.circuits[k.ci].on !== false && k.ph !== null && k.c.cores === 1), xs = on.map(k => k.x), a = Math.min(...xs) - 5, b = Math.max(...xs) + 5; let top = 0; if (!on.length) return 0;
  for (let x = a; x <= b; x += 0.05) { const B = [0, 0, 0, 0]; for (const k of on) { const dx = x - k.x, dy = h + k.d, t = -TAU * k.ph / 3, q = 2e-7 * I[k.ci] / Math.max(1, f.circuits[k.ci].np | 0) / (dx * dx + dy * dy); B[0] -= q * dy * Math.cos(t); B[1] += q * dx * Math.cos(t); B[2] -= q * dy * Math.sin(t); B[3] += q * dx * Math.sin(t); } top = Math.max(top, Math.hypot(...B)); } return top * 1e6;
}

/* ---- 3 and 4. The search ---- */
const GOAL = { cost: s => s.buy, life: s => s.life, diameter: s => s.De, losses: s => s.Wj + s.Wd }, steps = s => Math.log(s.area) / Math.log(1.26);   // (the sizes of IEC 60228 are about 1.26 apart)
/* pool: what holds every limit worked out by formula, each with its room. solve(s): the full solve of one, { room, ok, Wj, Wd, life }.
   One is ruled out by its formula only when its room, corrected by what the nearest full solve showed, falls short of 1 by more than
   the margin: 0.5% and 2% for each size step from that solve; 10% from another metal, maker or screen; 18% before the first. */
export function hunt(pool, goal, solve) {
  const g = GOAL[goal] || GOAL.cost, K = {}, log = [], soft = goal === 'life' || goal === 'losses', val = s => s.fem && goal === 'life' ? s.fem.life : s.fem && goal === 'losses' ? s.fem.Wj + s.fem.Wd : g(s); let best = null; pool = [...pool].sort((a, b) => g(a) - g(b));
  const near = s => { const l = K[s.fam]; if (l) { const q = l.reduce((a, b) => Math.abs(b.st - steps(s)) < Math.abs(a.st - steps(s)) ? b : a); return [q.k, 0.005 + 0.02 * Math.abs(q.st - steps(s))]; } const all = Object.values(K).flat(); return all.length ? [sum(all, q => q.k) / all.length, 0.1] : [1, 0.18]; };
  for (let it = 0; it < 80; it++) {
    // losses by formula are off too, so a goal that counts them gives half the margin back
    const left = pool.filter(s => { if (s.fem) return false; const [k, m] = near(s); return !(best && val(s) * (soft ? 1 - m / 2 : 1) >= val(best)) && s.room * k >= 1 - m; }); if (!left.length) break;
    const s = left.find(z => z.fam === left[0].fam && z.room * near(z)[0] >= 1) || left[0]; s.fem = solve(s, log.length + 1); log.push(s); if (s.fem.room > 0) (K[s.fam] ||= []).push({ st: steps(s), k: s.fem.room / s.room }); if (s.fem.ok && (!best || val(s) < val(best))) best = s;
  }
  return { best, log, val };
}
/* The hottest moment of each circuit's day, where it has one */
const dayTop = (S, T) => { const top = T.map(() => -Infinity); for (const z of daily(S, T.map(() => false)).T) top[z.ci] = Math.max(top[z.ci], ...z.T); return T.map((t, i) => top[i] > -Infinity ? top[i] : t); };
/* The full solve of one at the loads typed in */
function full(x, s) {
  const { on, find, load, mine, o } = x, l = o.limits, r = { room: 0, ok: false, T: null }; let S; try { S = new Section(s.doc); } catch (e) { return { ...r, err: e.message }; } const f = S.doc, I0 = f.circuits.map((_, i) => load[i] || 500); s.S = S; try { S.steady(find, I0); } catch (e) { return { ...r, err: e.message }; }
  const q = S.report(), own = q.cables.filter(z => mine.includes(z.ci)); r.T = q.circuits.map(c => c ? c.Tc : null); r.Wj = sum(own, z => z.Wc + z.Ws + z.Wa); r.Wd = sum(own, z => z.Wd); if (l.daily) r.T = dayTop(S, r.T);
  r.room = l.current ? roomOf(x, f, r.T.map(t => t ?? -99)) : 99; if (l.current && (s.doc.crossings || []).length) { const c = crossings(S, q, on); if (c) r.room *= Math.min(...mine.map(i => c.f[i])); }
  if (l.emergency) { r.emergency = emergency(S, { lf0: 1, hours: l.emergency[1], find: 'cur' }).over; r.room = Math.min(r.room, r.emergency / l.emergency[0]); } if (o.goal === 'life') { const v = lossValue(o.life); r.life = s.buy + r.Wj * v.joule + r.Wd * v.diel; } r.ok = r.room >= 0.9995; return r;
}
/* The load at which the first conductor of the design comes to its limit, as a multiple of the loads typed in: the circuits of this cable
   rise together, the others keep theirs. T(k): the hottest conductors at k times the loads. */
function reach(x, f, room, T, turns, tol) { let k = 1, lo = 0, hi = Infinity, r = room; for (let i = 0; i < turns; i++) { if (r >= 1) lo = k; else hi = k; if (Math.abs(r - 1) < tol) break; let n = k * (r > 0 ? Math.min(r, 4) : 0.7); if (!(n > lo && n < hi)) n = Number.isFinite(hi) ? (lo + hi) / 2 : k * 1.1; k = n; r = roomOf(x, f, T(k)); } return k; }
const scaled = (x, d, k) => ({ ...d, circuits: d.circuits.map((c, i) => x.mine.includes(i) ? { ...c, load: { ...c.load, I: x.load[i] * k } } : c) });
/* Alone in the design, a circuit's ampacity is the answer in one go */
const lone = x => x.mine.length === 1 && x.on.filter(Boolean).length === 1 && !x.o.limits.daily;
function carriesBy(x, s) { if (lone(x)) { const r = formulas(s.doc, x.on, x.by); return r?.ok ? r.circuits.map(c => c.I) : null; } const f = fillDoc(s.doc), P = place(f), k = reach(x, f, s.room, k => { const d = scaled(x, s.doc, k), r = formulas(d, x.find, x.by); if (!r?.ok) return x.on.map(() => NaN); const t = x.o.limits.daily ? dayPeak(f, P, r) : r.cables.map(q => q.Tc); return f.circuits.map((_, i) => Math.max(...P.flatMap((q, j) => q.ci === i ? [t[j]] : []))); }, 4, 2e-3); return x.load.map((v, i) => x.mine.includes(i) ? v * k : v); }
function carriesFull(x, s) { const S = s.S; if (lone(x)) { S.steady(x.on, x.load.map((v, i) => s.I?.[i] || v || 500)); return [...S.I]; } const k = reach(x, S.doc, s.fem.room, k => { try { S.steady(x.find, x.load.map((v, i) => (v || S.I[i] || 500) * (x.mine.includes(i) ? k : 1))); } catch { return x.on.map(() => NaN); } const T = S.report().circuits.map(c => c ? c.Tc : -99); return x.o.limits.daily ? dayTop(S, T) : T; }, 6, 5e-4); return x.load.map((v, i) => x.mine.includes(i) ? v * k : v); }

/* ---- One Optimised cable ----
   solve: false for the estimate, by the formulas alone. say('pick', n): before the nth full solve.
   Returns { id, ok, wait (circuits with no load), pick, rows (ranked, without their designs), cable (the layers to draw), opt pick, counts, none, n, solves, by, ms } */
export function optimise(doc, id, { solve = true, say = () => {} } = {}) {
  const t0 = performance.now(), cab = doc.cables.find(c => c.id === id), o = cleanOpt(cab.opt), x = setup(doc, id, o), out = { id, name: cab.name, method: o.method, goal: o.goal, by: x.by, currency: o.method === 'list' && o.list.rows.some(r => r.price > 0) ? o.list.currency : 'USD', priced: o.method === 'list' && o.list.rows.some(r => r.price > 0), n: 0, solves: 0, rows: [], pick: null, none: null, proved: false, loads: x.mine.map(i => ({ id: doc.circuits[i].id, name: doc.circuits[i].name, I: x.load[i] })) };
  if (!x.mine.length) return { ...out, idle: true }; const wait = x.mine.filter(i => !(x.load[i] > 0)); if (wait.length) return { ...out, wait: wait.map(i => doc.circuits[i].id) };
  const all = candidates(cab, o).map(k => score(x, k)), pool = all.filter(s => !s.why && Number.isFinite(s.room)), g = GOAL[o.goal]; out.n = all.length; if (!all.length) return { ...out, empty: true };
  let best = null; if (solve) { const h = hunt(pool, o.goal, (s, n) => { say('pick', n); return full(x, s); }); best = h.best; out.solves = h.log.length; out.proved = !!best; } else best = pool.filter(s => s.room >= 1).sort((a, b) => g(a) - g(b))[0] || null;
  const passes = s => s.fem ? s.fem.ok : s.room >= 1, val = s => s.fem && o.goal === 'life' ? s.fem.life : s.fem && o.goal === 'losses' ? s.fem.Wj + s.fem.Wd : g(s);
  for (const s of all) { s.I = s.room > 0 || s.T ? carriesBy(x, s) : null; if (s.fem) { const q = s.lim.find(z => z.key === 'current'); if (q) Object.assign(q, { ok: s.fem.ok, room: s.fem.room, val: s.fem.T ? Math.max(...x.mine.map(i => s.fem.T[i])) : Infinity }); if (o.limits.emergency && s.fem.emergency !== undefined) s.lim.push({ ...test('emergency', s.fem.emergency, o.limits.emergency[0], '×', true) }); } s.state = s === best ? 'pick' : s.why ? (s.why in LIMITS ? 'limit' : 'bad') : passes(s) ? 'more' : 'small'; }
  if (best && solve) { best.I = carriesFull(x, best); }
  // what each limit leaves by itself, and the best that there is for it
  const real = all.filter(s => s.lim.length); out.counts = Object.fromEntries(Object.keys(LIMITS).flatMap(k => { const q = real.map(s => s.lim.find(z => z.key === k)).filter(Boolean); return q.length ? [[k, { ok: q.filter(z => z.ok).length, of: all.length, max: q[0].max, u: q[0].u, best: ['conductor', 'screen', 'emergency'].includes(k) ? Math.max(...q.map(z => z.val)) : Math.min(...q.map(z => z.val)) }]] : []; }));
  let drawn = best; if (!best) { const miss = s => s.lim.filter(q => !q.ok).length + (s.lim.some(q => q.key === 'current') || !o.limits.current ? 0 : 1), l = (real.length ? real : all.filter(s => s.doc)).sort((a, b) => miss(a) - miss(b) || g(a) - g(b) || 0); drawn = l[0] || null; const stop = Object.entries(out.counts).sort((a, b) => a[1].ok - b[1].ok)[0]; out.none = { key: drawn?.lim.find(q => !q.ok && q.key === stop?.[0])?.key || drawn?.lim.find(q => !q.ok)?.key || stop?.[0] || null, why: real.length ? null : all[0].why }; if (out.none.key === 'current' && out.counts.current) { const t = real.filter(s => s.I).sort((a, b) => b.room - a.room)[0]; if (t) out.counts.current.carries = t.I; } }
  const short = s => ({ i: s.i, name: s.name, mat: s.mat, area: s.area, screen: s.screen, De: s.De, kg: s.kg, cost: s.cost, life: s.life !== undefined ? val(s) / s.n : undefined, loss: s.Wj === undefined ? undefined : s.fem?.Wj !== undefined ? (s.fem.Wj + s.fem.Wd) / s.n : (s.Wj + s.Wd) / s.n, state: s.state, why: s.why, T: (s.fem?.T || s.T || []).map(t => Number.isFinite(t) ? t : null), I: s.I ? x.mine.map(i => s.I[i]) : null, room: s.fem?.room ?? s.room, solved: !!s.fem, lim: s.lim });
  const order = s => s.buy === undefined ? Infinity : Number.isFinite(val(s)) ? val(s) : Infinity; out.rows = [...all].sort((a, b) => order(a) - order(b) || a.i - b.i).map(short); if (best) { out.pick = out.rows.find(r => r.i === best.i); const i = out.rows.indexOf(out.pick); out.cheaper = out.rows.slice(0, i).reverse().find(r => r.state !== 'bad')?.i ?? null; }
  if (drawn) { const { id: _, name, ...c } = drawn.doc.cables[x.at], r = out.rows.find(z => z.i === drawn.i); out.drawn = drawn.i; out.cable = c; out.opt = { ...(o.method === 'list' ? { row: drawn.i } : { metal: drawn.mat, size: drawn.area, screen: drawn.screen }), proved: out.proved, carries: r.I ? +Math.max(...r.I).toFixed(1) : null, ...(out.none?.key ? { none: out.none.key } : {}) }; } out.ms = performance.now() - t0; return out;
}
/* The design with a pick drawn into it: the cable keeps its id, its name and its settings */
export const drawInto = (doc, r) => r.cable ? { ...doc, cables: doc.cables.map(c => c.id === r.id ? { ...r.cable, id: c.id, name: c.name, opt: { ...cleanOpt(c.opt), pick: r.opt } } : c) } : doc;

/* ---- Every Optimised cable of a design ---- each picked in turn with the others as they stand, until none changes.
   Returns { doc (the picks drawn in), picks } */
export function optimiseAll(doc, { solve = true, say } = {}) {
  const ids = doc.cables.filter(c => c.opt && doc.circuits.some(q => q.on !== false && q.cable === c.id)).map(c => c.id), R = {}, of = () => ids.map(i => R[i]?.opt ? JSON.stringify({ ...R[i].opt, proved: 0, carries: 0 }) : '').join(); let n = 0; const go = how => { for (const id of ids) { R[id] = optimise(doc, id, { solve: how, say: say && ((k, i) => say(k, n + i)) }); n += R[id].solves; doc = drawInto(doc, R[id]); } };
  if (ids.length > 1) go(false); for (let turn = 0, was = of(); ids.length && turn < 6; turn++) { go(solve); if (ids.length === 1 || of() === was) break; was = of(); } return { doc, picks: ids.map(i => R[i]), solves: n };
}
