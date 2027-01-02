/* What the Cable Study Report is written from: the facts of the run on screen in plain numbers, and its
   pictures. Loaded on the click (app.js); the words are in ../../report.js. */

import { layoutPic, fieldPic, camera, isoPic, sectionPic, chart, lossPic, routePic, boundsOf, viewOf, layerList, W } from './drawn.js';
import { ducts, laid, phaseName, cableName, eccD } from '../engine/build.js';
import { layerR20, u0 } from '../engine/cable.js';
import { CONDUCTOR, INSULATION, JACKET, r20, ksKp } from '../engine/materials.js';
import { waterFilm } from '../engine/thermal.js';
import { iec } from '../engine/iec60287.js';
import { PART_F, PART_NAME, CROSS_F, SCENE_F, MOUNT_NAME, SUP_MAT, partStd, supStd, get, flat } from '../schema.js';
import { groundLine } from '../field.js';
import { HOLES } from '../engine/support.js';
import { HV, FOIL } from '../engine/bespoke.js';
import { MAKE, PRICE } from '../engine/cost.js';
import { LIMITS } from '../engine/optimise.js';
import * as WORDS from '../picks.js';
import { template } from '../templates.js';

const tick = () => new Promise(r => setTimeout(r, 0));   // (between pictures, so the dialog's bar moves)
const top = (a, f) => a.reduce((m, q, i) => f(q) > f(a[m]) ? i : m, 0), uniq = a => [...new Set(a)];

// The design, with a name of its own for every cable, circuit and crossing: the words have nothing else to tell them by
const drawnUp = app => { const d = JSON.parse(JSON.stringify(app.d)); const by = [...new Set([...d.circuits.map(c => c.cable), ...d.cables.map(c => c.id)])]; own([...d.cables].sort((a, b) => by.indexOf(a.id) - by.indexOf(b.id)), 'Cable'); own(d.circuits, 'Circuit'); own(d.crossings, 'Crossing'); return d; };
function own(list, base) {
  const used = new Set(), free = (n, i) => { let s = n; while (used.has(s)) s = `${n} (${i++})`; used.add(s); return s; };
  // (a word that would not fit on a line of the page is cut)
  for (const q of list) { q.name = (q.name || '').replace(/\s+/g, ' ').trim().replace(/[^\s/-]{29,}/g, w => w.slice(0, 27) + '…'); if (q.name) q.name = free(q.name, 2); } list.forEach((q, i) => { if (!q.name) q.name = free(base + ' ' + (i + 1), 2); });
}
/* What a cable is called in a picture: its circuit, short enough to stand beside it, and its phase. Two circuits never
   share a short name. */
function tagger(d, P) {
  const names = d.circuits.map(c => c.name), cut = (s, n) => { if (s.length <= n) return s; const t = s.slice(0, n), i = t.lastIndexOf(' '); return (i > n * 0.6 ? t.slice(0, i) : t).trim() + '…'; };
  return n => { const s = names.map(q => cut(q, n)), short = s.map((q, i) => s.indexOf(q) === i && s.lastIndexOf(q) === i ? q : cut(names[i], n - 4) + ' [' + (i + 1) + ']'); return (i, bare) => { const c = d.circuits[P[i].ci], ph = bare ? '' : phaseName(P[i]), own = P.filter(q => q.ci === P[i].ci); return own.length > 1 && !bare ? (d.circuits.length > 1 || !ph ? short[P[i].ci] + ' ' : '') + ph + (c.np > 1 ? P[i].g + 1 : '') : short[P[i].ci]; }; };
}

/* ---- The facts ---- */
export function facts(app) {
  const o = app.res.out, d = drawnUp(app), named = new Map(app.P.map(k => [k.c.id, { ...k.c, name: d.cables.find(q => q.id === k.c.id).name }])), P = app.P.map(k => ({ ...k, c: named.get(k.c.id) })), K = o.rep.cables, s = d.scene, st = d.study, on = i => !!(o.rep.circuits[i] && o.rep.circuits[i].on);
  const f = { name: d.name.trim(), kind: o.kind, type: s.type, scene: s, study: st, amb: o.amb, unsettled: !!o.note };

  // The circuits in service, each with what its cables do
  const cable = i => { const k = K[i], c = d.circuits[P[i].ci], own = P.filter(q => q.ci === P[i].ci), mates = own.filter(q => q.ph === P[i].ph), multi = P[i].c.cores > 1; return { i, ci: P[i].ci, name: cableName(d, P[i]), circuit: c.name, alone: own.length === 1, multi, ph: phaseName(P[i]), nth: mates.length > 1 ? mates.indexOf(P[i]) + 1 : 0, dc: P[i].c.sys === 'dc', x: P[i].x, d: P[i].d, De: P[i].De, lie: laid(P[i].d, P[i].De / 2), inDuct: P[i].duct, on: on(P[i].ci), ...pick(k, ['Tc', 'Ts', 'Tj', 'Wc', 'Wd', 'Ws', 'Wa', 'W', 'Rac', 'Rdc', 'l1', 'l2', 'I', 'C', 'E', 'lim']), sh: k.sh, el: o.el[i] }; };
  f.cables = P.map((_, i) => cable(i));
  f.circuits = d.circuits.map((c, ci) => {
    const r = o.rep.circuits[ci], own = f.cables.filter(k => k.ci === ci); if (!r || !own.length) return null; const p0 = P[own[0].i], find = o.find[ci], If = o.day ? o.day.I[ci] : r.I, cross = o.cross && o.cross.f[ci] < 0.9995 ? o.cross.f[ci] : 1, limited = r.limit && K[r.limit.i], x = own.map(k => k.x), z = own.map(k => k.d);
    const q = { ci, id: c.id, name: c.name, on: !!c.on, find, dc: p0.c.sys === 'dc', multi: p0.c.cores > 1, design: p0.c, U: p0.c.U, np: Math.max(1, c.np | 0), n: own.length, form: c.form, bond: c.bond, minor: c.minor, share: c.share, order: c.order, load: c.load, lf: c.lf, curve: c.curve && c.curve.length === 24 ? c.curve : null, cables: own };
    // Where the cables really lie, once ducts have taken them
    q.near = own.length > 1 ? own.map(k => Math.min(...own.filter(z => z !== k).map(z => Math.hypot(z.x - k.x, z.d - k.d)))) : []; q.gap = q.near.length ? Math.min(...q.near) : 0; q.even = q.near.length > 0 && Math.max(...q.near) - q.gap < 5e-4; q.touch = q.gap > 0 && q.gap < p0.De * 1.004;
    q.top = Math.min(...z); q.bot = Math.max(...z); q.mid = z.reduce((a, b) => a + b, 0) / z.length; q.wide = Math.max(...x) - Math.min(...x); q.lies = uniq(own.map(k => k.lie)); q.ducted = own.filter(k => k.inDuct).length; if (!c.on) return q;
    const hot = own[top(own, k => k.Tc)], cool = own[top(own, k => -k.Tc)];
    return Object.assign(q, { stuck: !!r.stuck, I0: r.I, I: If, cross, Ix: If * cross, S0: r.S, S: r.S * If / (r.I || 1), Sx: r.S * If / (r.I || 1) * cross, Tc: r.Tc, W: r.W, hot: hot.i, cool: cool.i, spread: hot.Tc - cool.Tc, limit: r.limit ? { i: r.limit.i, kind: r.limit.kind, T: r.limit.kind === 's' ? limited.lim.s : limited.lim.c } : null, over: hot.Tc - hot.lim.c,
      Tday: o.day ? range([o.day.T.filter(t => t.ci === ci).reduce((a, z) => Math.max(...z.T) > Math.max(...a.T) ? z : a)]) : null, M: o.day ? o.day.M[ci] : null, peak: o.day ? o.day.load[ci] : null, mean: o.day ? o.day.load[ci].reduce((a, b) => a + b, 0) / o.day.load[ci].length : null });
  }).filter(Boolean);
  f.on = f.circuits.filter(c => c.on); f.off = f.circuits.filter(c => !c.on); f.find = f.on.filter(c => c.find && !c.stuck); f.stuck = f.on.filter(c => c.stuck); f.given = f.on.filter(c => !c.find); f.live = f.cables.filter(k => k.on);
  const sum = k => f.live.reduce((a, q) => a + q[k], 0); f.loss = { con: sum('Wc'), ins: sum('Wd'), sh: sum('Ws'), arm: sum('Wa') }; f.loss.all = f.loss.con + f.loss.ins + f.loss.sh + f.loss.arm;
  f.metal = o.rep.parts.filter(p => p.id !== 'sup' && (p.W > 0.005 || p.I > 0.5)).map(p => pick(p, ['id', 'name', 'W', 'T', 'I'])); f.air = o.rep.air.map(a => ({ name: a.name.replace(/^Inside /, ''), T: a.T, tunnel: /tunnel/i.test(a.name) }));

  // The designs the layout uses, layer by layer
  const used = uniq(P.map(k => k.c.id)); f.designs = used.map(id => { const k = P.find(q => q.c.id === id), c = k.c; return design(c, k.L, f.cables.find(q => q.i === P.indexOf(k)).C, uniq(P.filter(q => q.c.id === id).map(q => d.circuits[q.ci].name))); });

  // The surroundings
  if (s.type === 'tunnel') { const t = s.tun, q = P.filter(k => t.shape === 'rect' ? Math.abs(k.x - t.x) < t.w / 2 && Math.abs(k.d - t.d) < t.h / 2 : Math.hypot(k.x - t.x, k.d - t.d) < t.w / 2).length; f.inside = q === P.length ? 'all' : q ? 'some' : 'none'; }
  f.layers = [...s.layers].sort((a, b) => a.d - b.d); f.buried = f.cables.some(k => k.d > 0); f.open = s.type === 'air' || s.type !== 'subsea' && f.cables.some(k => k.d < 0); f.ducts = ducts(d).length;
  f.parts = d.parts.filter(p => p.type !== 'probe' && p.type !== 'line').map(p => ({ id: p.id, type: p.type, kind: PART_NAME[p.type], name: p.name, x: p.x, d: p.d, w: p.w, h: p.h, rho: p.rho, T: p.T, mode: p.mode, W: p.W, rows: p.rows, cols: p.cols, de: p.type === 'ecc' ? eccD(p) : 0, fill: p.fill, say: words(PART_F[p.type], { c: p, doc: d, scene: s }, ['name', 'x', 'd'], k => partStd(p, k)) }));
  if (s.type === 'subsea') { const wet = f.live.find(k => !k.inDuct && k.lie !== 'in'); if (wet) { const h = v => waterFilm(wet.De, v, wet.Tj - s.tSea); f.film = { h: h(s.water), still: h(0) >= h(s.water) }; } }
  f.dried = s.dry && (s.type === 'buried' || s.type === 'tunnel') ? !!app.field.dryLine(s.tCrit).length : null;
  f.Tj = f.live.length ? Math.max(...f.live.map(k => k.Tj)) : 0;

  // What crosses the route
  if (o.cross) f.cross = { on: d.crossings.filter(x => x.on).map(x => { const q = o.cross.src.find(z => z.id === x.id); return { name: x.name, kind: x.kind, z: x.z, d: x.d, ang: x.ang, T: x.T, W: q ? q.src.reduce((a, z) => a + z.W, 0) : 0, n: q ? q.src.length : 0, clash: o.cross.clash.some(z => z.x === x.id), say: words(CROSS_F, { c: x, doc: d, scene: s }, ['name', 'on', 'z', 'd', 'ang', 'kind'], () => undefined) }; }), cables: o.cross.cables.map(q => Math.abs(q.far - f.cables[q.i].Tc) < 0.3 ? { ...q, far: f.cables[q.i].Tc } : q), deep: P.reduce((a, k) => a + k.d, 0) / P.length };

  // Beside the standard, and beside the formulas for the sea
  f.std = o.std ? { ok: !!o.std.ok, why: o.std.why || '', skip: o.std.skip || [], circuits: o.std.circuits, cables: o.std.cables } : null; f.sea = o.sea;
  f.day = o.day; f.emer = o.emer; if (o.emer) f.emer = { ...o.emer, one: o.emer.T.filter((z, i) => o.emer.T.findIndex(y => y.i === z.i) === i) };
  if (o.sc) { const seen = new Set(); f.sc = o.sc.map((q, i) => ({ ...q, i, design: P[i].c })).filter(q => on(P[q.i].ci) && !seen.has(q.design.id) && seen.add(q.design.id)); }

  // What holds the cables up in open air, and the same layout on every other support
  if (o.support) { const u = o.support, bare = u.mat === 'grp'; f.support = { ...u, name: MOUNT_NAME[u.mount], of: u.mat ? SUP_MAT[u.mat] : null, bare: bare || !u.mat, holes: HOLES, say: words(SCENE_F.filter(g => g[0] === 'Support'), { c: s }, bare ? ['mount', 'sup.t', 'sup.h', 'sup.p', 'sup.arm', 'sup.span'] : ['mount'], k => supStd(s, k), s) }; }
  if (o.sup && f.live.some(k => k.I > 0.5)) f.sup = o.sup.map(q => ({ ...q, name: MOUNT_NAME[q.mount], of: q.mat ? SUP_MAT[q.mat] : null }));

  // The field where people stand, on the line the page draws it on
  const g = groundLine(app); if (g) f.mag = { ...g, at: g.X[g.B.indexOf(g.top)], lim: app.opt.lim, ac: !!o.f.ar, dc: !!o.f.ad };

  f.picks = picked(d, o.opt || []); f.vary = vary(d, o, f); return { f, d, P, o };
}
/* How each Optimised cable was chosen: what it was held to, why the next cheaper one fails, and 40 of the cables compared, the pick among them */
function picked(d, L) {
  return L.flatMap(p0 => {
    const c = d.cables.find(q => q.id === p0.id), s = c?.opt, r = p0.pick; if (!s || !r) return []; const p = { ...p0, loads: p0.loads.map(l => ({ ...l, name: d.circuits.find(q => q.id === l.id).name })) };
    const list = p.method === 'list', row = list ? s.list.rows[r.i - 1] : null, on = WORDS.limitsOn(s), many = p.loads.length > 1, at = p.rows.findIndex(q => q.i === r.i), from = at < 40 ? 0 : Math.min(at - 29, p.rows.length - 40), hot = WORDS.hotOf(d, p), need = l => WORDS.amps(l.I) + ' A', T = r.lim.find(q => q.key === 'current');
    return [{ id: c.id, name: c.name, list, file: s.list.name.trim(), goal: p.goal, best: WORDS.GOAL[p.goal].best, n: p.n, solves: p.solves, by: p.by, priced: p.priced, unit: WORDS.perMetre(p.currency), cur: p.currency, life: p.goal === 'life' ? s.life : null, U: c.U,
      full: WORDS.withMaker(WORDS.makerOf(s, r), r.name), size: WORDS.size(r.mat, r.area), cost: WORDS.money(r.cost, p.currency), first: !p.cheaper, why: WORDS.whyNot(d, p, s), loads: p.loads.map(l => ({ name: l.name, I: l.I })), hot: many ? p.loads[hot].name : '',
      // [limit, what it asks, what the pick has]
      limits: on.flatMap(k => { const q = r.lim.find(z => z.key === k), v = s.limits[k], n = WORDS.LIM[k]; return k === 'current' ? p.loads.map((l, j) => [n.name + (many ? ', ' + l.name : ''), need(l), r.I ? WORDS.amps(r.I[j]) + ' A' : '–']) : k === 'daily' ? T ? [[n.name, `${fmt1(T.max)} °C at the warmest hour`, T.val.toFixed(1) + ' °C']] : [] : q ? [[n.name, n.asked(v), n.has(q)]] : [[n.name, n.asked(v), 'Bonded at both ends, so none']]; }),
      leaves: on.filter(k => p.counts[k] && k !== 'emergency').map(k => [WORDS.LIM[k].name, p.counts[k].ok]), rows: p.rows.slice(from, from + 40).map((q, i) => ({ no: from + i + 1, name: WORDS.withMaker(WORDS.makerOf(s, q), q.name), De: q.De, kg: q.kg, cost: q.cost === undefined || q.cost === null ? null : WORDS.cost(q.cost), I: q.I ? q.I[hot] : null, pick: q.i === r.i, say: outcome(d, p, q, s) })), from, left: Math.max(0, p.rows.length - 40),
      make: list ? null : (m => ({ ...m, key: JSON.stringify([m, p.n, c.U]) }))({ from: template(s.try.from).name, keeps: s.try.screen.includes('keep'), metals: s.try.metal.map(k => ({ cu: 'copper', al: 'aluminium' })[k]), sizes: s.try.size, screens: c.cores > 1 || s.try.screen.join() === 'keep' ? [] : s.try.screen.map(k => ({ wire: 'copper wires', alw: 'aluminium wires', al: 'aluminium sheath', pb: 'lead sheath', keep: 'as it is' })[k]), ins: s.try.insulation === 'work' && ['xlpe', 'epr', 'pe'].includes(c.ins.mat) ? c.U > HV ? s.limits.stress || LIMITS.stress.map(q => q[3]) : 'std' : null, fault: s.limits.screen, jacket: s.try.jacket === 'work' }),
      daily: !!s.limits.daily, foil: (list ? c.U > HV && row && row.foil === undefined && !row.cable : c.U > HV && ['wire', 'alw'].includes(r.screen)) && c.ms.type !== 'none' && c.sh.type === 'al' && Math.abs(c.sh.t - FOIL) < 1e-9 ? FOIL : 0, times: MAKE, rates: PRICE }];
  });
}
const fmt1 = v => String(+(+v).toFixed(1));
/* What became of a cable, in a line of the table: the limit it breaks with the figure it has */
function outcome(d, p, q, s) {
  if (q.state === 'pick') return 'The pick'; if (q.state === 'more') return WORDS.GOAL[p.goal].more; if (q.state === 'bad') return WORDS.reasonOf(d, p, q, s); const no = q.state === 'limit' ? q.why : q.lim.find(z => z.key === 'emergency' && !z.ok)?.key, z = no && q.lim.find(l => l.key === no); if (z) return `${WORDS.LIM[no].name}, ${no === 'emergency' ? z.val.toFixed(2) + ' ×' : no === 'stress' ? z.val.toFixed(1) + ' kV/mm' : WORDS.LIM[no].has(z)}`;
  const t = WORDS.reasonOf(d, p, q, s), T = /is at ([\d.]+ °C)/i.exec(t); return T ? T[1] + ', solved in full' : 'Carries too little';
}
const pick = (o, l) => Object.fromEntries(l.map(k => [k, o[k]])), range = l => ({ lo: Math.min(...l.flatMap(q => q.T)), hi: Math.max(...l.flatMap(q => q.T)) });
/* The fields of a component, a crossing or the scene that apply to it, in the words of its panel. of: what their
   conditions are asked of. */
function words(groups, ctx, skip, std, of = ctx) {
  return flat(groups).filter(q => !skip.includes(q.k) && (!q.show || q.show(of))).map(q => {
    const call = v => typeof v === 'function' ? v(of) : v, l = call(q.l), u = call(q.u) || ''; let v = get(ctx.c, q.k); if (v === null || v === undefined || v === '') v = std(q.k); if (v === undefined || v === null) return null;
    if (q.t === 'bool') return v ? l : null; if (q.o) { const hit = call(q.o).find(z => String(z[0]) === String(v)); return hit ? [l, hit[1], ''] : null; } return [l, +(+v).toPrecision(5), u];
  }).filter(Boolean);
}
/* A cable design as its table shows it. */
function design(c, L, C, circuits) {
  const p = L.p, metal = { cu: 'Copper', al: 'Aluminium', bronze: 'Bronze' }, SH = { pb: 'Lead', al: 'Aluminium', cal: 'Aluminium, corrugated ' + c.sh.cor + ' mm deep', cu: 'Copper', ss: 'Stainless steel' }, shape = { solid: 'solid', stranded: 'round stranded', compact: 'compacted', milliken: 'Milliken', sector: 'sector-shaped', hollow: 'hollow' }, wires = q => q.wires ? `, ${q.wires.two ? '2 × ' : ''}${q.wires.n} ${q.wires.w ? 'flat wires of ' + q.wires.w + ' × ' + q.wires.d + ' mm' : 'wires of ' + q.wires.d + ' mm'}` : '';
  const of = q => ({ con: `${metal[c.con.mat]}, ${shape[c.con.shape]}, ${c.con.area} mm²`, ins: INSULATION[c.ins.mat].name, belt: INSULATION[c.ins.mat].name, sh: SH[c.sh.type], jk: JACKET[c.jk.mat].name, ij: (JACKET[c.ij.mat] || JACKET.pe).name, ms: metal[c.ms.mat] + (q.wires ? wires(q) : ''), arm: { steel: 'Steel', tape: 'Steel', ss: 'Stainless steel', al: 'Aluminium', cu: 'Copper' }[c.arm.type] + wires(q), duct: 'Oil' })[q.key] || '';
  const rows = layerList(L).map(([q, own]) => ({ key: q.key, name: q.name, of: of(q), t: q.key === 'fill' || q.key === 'con' ? null : q.key === 'duct' ? null : q.cor ? q.t : q.r1 - q.r0, D: L.S && own ? null : 2 * q.r1, rho: q.rho ?? null, R: q.key === 'con' ? p.r20 : q.metal ? layerR20(q) * 1000 : null }));
  const paper = ['oil', 'ppl', 'mi'].includes(c.ins.mat), free = CONDUCTOR[c.con.mat].rho * 1e9 / c.con.area * 1.033, tab = r20(c.con.mat, c.con.area), [ks, kp] = ksKp(c.con.mat, c.con.shape, paper, c.con);
  return { id: c.id, name: c.name, c, L, circuits, tpl: !!c.tpl, dc: c.sys === 'dc', cores: c.cores, U: c.U, U0: u0(c), De: L.De, rows, p, C: C || null, r20: p.r20, by228: Math.abs(tab - free) > 1e-12 && Math.abs(p.r20 - tab) < 1e-12, sigma: metal[c.con.mat], ins: INSULATION[c.ins.mat].name, lim: p.lim, ownK: Math.abs(p.ks - ks) < 1e-9 && Math.abs(p.kp - kp) < 1e-9, armour: c.arm.type, armLoss: c.arm.loss, shape: c.con.shape, area: c.con.area };
}
/* How the standard's ampacity moves with the ground, for the circuit that carries least: only where its formulas
   hold, the ground is one soil and a circuit was rated. */
function vary(d, o, f) {
  const s = d.scene, sea = s.type === 'subsea', C = f.find.filter(c => o.std?.ok && o.std.circuits[c.ci].I > 1); if (!o.std?.ok || !C.length || (!sea && s.type !== 'buried') || s.layers.length || f.cables.some(k => !(k.d > 0))) return null;
  const c = C.reduce((a, b) => b.I0 < a.I0 ? b : a), kr = sea ? 'rhoSea' : 'rho', kt = sea ? 'tSea' : 'tSoil', r0 = s[kr], t0 = s[kt], cap = s.dry && !sea ? s.rhoDry : Infinity, at = (r, t) => { const q = JSON.parse(JSON.stringify(d)); q.scene[kr] = r; q.scene[kt] = t; try { const z = iec(q, { find: o.find, I0: o.std.circuits.map(v => v.I) }); return z && z.ok ? z.circuits[c.ci].I : null; } catch { return null; } };
  const R = [0.5, 0.7, 1, 1.5, 2, 2.5, 3].filter(r => r <= cap && Math.abs(r - r0) > 0.12 * r0), below = R.filter(r => r < r0).slice(-3), above = R.filter(r => r > r0).slice(0, 6 - below.length), rho = [...below, r0, ...above], T = [-10, -5, 0, 5, 10].map(v => t0 + v), base = at(r0, t0); if (!(base > 1)) return null;
  const I = T.map(t => rho.map(r => at(r, t))); return { ci: c.ci, name: c.name, rho, T, r0, t0, base, I, sea };
}

/* ---- The pictures ---- */
export async function cableStudy(app, input, at = () => {}) {
  const R = ToolReport.words, { f, d, P, o } = facts(app), field = app.field, pics = {}, all = 6 + f.designs.length; let done = 0; const next = () => { at(++done / all); return tick(); };
  const b = boundsOf(d, P), dry = f.dried && !f.day ? f.scene.tCrit : 0, tag = tagger(d, P); f.byCircuit = P.length > 8 && d.circuits.length > 1;
  /* A label for every cable, or of many only one for each circuit: at its middle cable, or at the one with the most.
     of(i): the reading of cable i, most(i): what the one is picked by */
  const near = tag(f.byCircuit ? 24 : 15), mid = i => { const c = f.circuits.find(q => q.ci === P[i].ci); return -Math.hypot(P[i].x - c.cables.reduce((a, q) => a + q.x, 0) / c.n, 0.2 * (P[i].d - c.top)); }, one = most => P.map((k, i) => P.every((q, j) => q.ci !== k.ci || most(j) < most(i) - 1e-9 || (j >= i && most(j) <= most(i) + 1e-9)));
  const label = (of, most = mid) => { const pick = f.byCircuit && one(most); return (k, i) => { if (pick && !pick[i]) return ''; const t = near(i, f.byCircuit), v = of && f.cables[i].on ? of(i) : ''; return v ? [t, v] : t; }; };
  // (a day has no one temperature: the picture is of the hour its hottest conductor peaks)
  if (f.day) { const q = f.day.T.reduce((m, z) => Math.max(...z.T) > Math.max(...m.T) ? z : m), j = q.T.indexOf(Math.max(...q.T)); f.hour = j * 24 / f.day.NT; }
  const now = i => { if (!f.day) return f.cables[i].Tc; const q = f.day.T.filter(z => z.i === i), j = Math.round(f.hour * f.day.NT / 24); return q.length ? Math.max(...q.map(z => z.T[j])) : NaN; }, say = label(i => Number.isFinite(now(i)) ? now(i).toFixed(1) + ' °C' : '', i => f.cables[i].on && Number.isFinite(now(i)) ? now(i) : mid(i)), paint = f.day ? { hour: f.hour } : {};
  const cover = viewOf(b, 760, 350, 350, 1.3); pics.cover = await fieldPic(field, d, P, 'T', () => '', { view: cover, legend: false, dry, paint }); await next();
  pics.layout = layoutPic(R, d, P, label()); await next();
  pics.cables = []; const cam = await camera(); f.solid = !!cam; for (const q of f.designs) { pics.cables.push(cam ? isoPic(R, cam, q.c, q.L, f.designs.length > 1) : sectionPic(R, q.c, q.L)); await next(); } if (cam) cam.close();
  pics.T = await fieldPic(field, d, P, 'T', say, { dry, paint }); await next();
  if (f.mag && f.live.some(k => k.I > 0)) { const v = viewOf(b, W, 300, 420, 2); pics.B = await fieldPic(field, d, P, 'B', label(i => Math.round(f.byCircuit ? o.rep.circuits[P[i].ci].I : f.cables[i].I).toLocaleString('en-US') + ' A'), { view: v, rms: !f.mag.dc }); } await next();
  const long = tag(24); if (f.loss.all > 0.01) pics.loss = lossPic(R, f.live.map(k => ({ name: long(k.i), ...pick(k, ['Wc', 'Wd', 'Ws', 'Wa']), W: k.Wc + k.Wd + k.Ws + k.Wa })));
  if (f.mag && f.mag.top > 0) pics.mag = chart(R, { x: 'Across the route, m', y: 'Magnetic flux density, µT', h: 240, zero: true, series: [{ name: 'Flux density', x: f.mag.X, y: f.mag.B }], marks: f.mag.lim ? [{ y: f.mag.lim, name: 'Limit' }] : [] });
  const E = f.live.filter(k => k.el && k.el.prof && k.el.max > 0); if (E.length) { const k = E[top(E, q => q.el.max)]; f.eHot = k.i; pics.E = chart(R, { x: 'Distance from the centre of the core, mm', y: 'Electric field, kV/mm', h: 230, zero: true, series: [{ name: long(k.i), x: k.el.prof.map(q => q[0]), y: k.el.prof.map(q => q[1]) }], marks: k.lim.E ? [{ y: k.lim.E, name: 'Limit' }] : [] }); }
  const few = l => l.slice().sort((a, b) => Math.max(...b.T) - Math.max(...a.T)).slice(0, 8), last = (T, x) => x.map((_, j) => T[j]);
  if (f.day) { const x = Array.from({ length: f.day.NT + 1 }, (_, i) => i * 24 / f.day.NT), one = few(f.day.T.filter((z, i) => f.day.T.findIndex(y => y.i === z.i) === i && f.cables[z.i].on)), lims = uniq(one.map(z => z.lim)); f.dayDrawn = one.length; pics.day = chart(R, { x: 'Hour of the day', y: 'Conductor temperature, °C', sx: 3, span: 10, series: one.map(z => ({ name: long(z.i), x, y: x.map((_, j) => z.T[j % f.day.NT]) })), marks: lims.map(v => ({ y: v, name: 'Limit' })) }); const L = f.on.filter(c => !c.stuck).slice(0, 8); if (L.length) pics.load = chart(R, { x: 'Hour of the day', y: 'Load, A', sx: 3, h: 210, zero: true, series: L.map(c => ({ name: c.name.slice(0, 40), x, y: x.map((_, j) => c.peak[j % f.day.NT] * c.I) })) }); }
  if (f.emer && f.emer.one.length) { const q = f.emer, end = q.hours ? q.hours * (q.find === 'time' ? 1.6 : 1) : q.t[q.t.length - 1] / 3600, days = end > 72, u = days ? 24 : 1, x = q.t.map(t => t / 3600 / u), cut = Math.max(2, x.findIndex(v => v * u >= end * 0.9999) + 1 || x.length), one = few(q.one.filter(z => f.cables[z.i].on)); f.emerDrawn = one.length; pics.emer = chart(R, { x: days ? 'Days of overload' : 'Hours of overload', y: 'Conductor temperature, °C', span: 10, series: one.map(z => ({ name: long(z.i), x: x.slice(0, cut), y: last(z.T, x.slice(0, cut)) })), marks: [...uniq(one.map(z => z.lim)).map(v => ({ y: v, name: 'Emergency limit' })), ...(q.find === 'time' && q.hours ? [{ x: q.hours / u, name: '' }] : [])] }); }
  if (f.cross) {
    // the picture stands on the graph: one scale of metres for both (without a cable it can warm, the report has no crossings)
    const one = f.cross.cables.slice().sort((a, b) => b.peak - a.peak).slice(0, 8); f.crossDrawn = one.length;
    if (one.length) {
      const hot = one[0].z[one[0].T.indexOf(Math.max(...one[0].T))], at = d.crossings.filter(x => x.on).sort((a, b) => Math.abs(a.z - hot) - Math.abs(b.z - hot))[0];
      const z = await routePic(R, d, P, o.cross.len, at && at.id, one.map(q => q.i), { x: 'Along the route, m', y: 'Conductor temperature, °C', span: 5, series: one.map(q => ({ name: long(q.i), x: q.z, y: q.T })), marks: [...uniq(one.map(q => q.lim)).map(v => ({ y: v, name: 'Limit' })), ...f.cross.on.map(x => ({ x: x.z, name: '' }))] });
      pics.route = z.pic; f.stretch = { solid: z.solid, dots: z.dots, from: z.dom[0], to: z.dom[1], at: at && f.cross.on.some(x => x.z < z.dom[0] || x.z > z.dom[1]) ? at.name : '' };
    }
  }
  await next(); input.f = f; input.pics = pics;
}
