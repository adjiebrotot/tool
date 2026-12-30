/* From the design and the site's data to a job for the workers, and back. One worker keeps the figures up to
   date behind every change by hand; a pool of them runs Optimise, one start to a worker. */
import { item, own, sureOf, turbs, WORKS } from './state.js';
const WF = window.WF, FL = window.FarmLand, FE = window.FarmEarth, P = window.WFPlan;
const NATURE = { reserve: 1, trees: 1 };

export function createEngine(app) {
  const url = new URL('../../wf-worker.js', import.meta.url).href;
  const E = { R: null, J: null, busy: false, err: null };

  /* ── The turbines on offer ── */
  let typesOf = '', typesAre = [];
  E.types = () => { const t = app.d.tech, k = JSON.stringify([t.own, t.price, app.catalogue.length]); if (k !== typesOf) { typesOf = k; typesAre = app.catalogue.concat(t.own).map(r => { const p = t.price[r.id.replace(/\./g, '~')]; return p > 0 ? { ...r, price: p } : r; }); } return typesAre; };
  E.typeOf = q => { const T = E.types(); return T.find(t => t.id === (q && q.t || app.d.tech.type)) || T[0]; };
  E.typeAt = q => { const T = E.types(), i = T.findIndex(t => t.id === (q && q.t || app.d.tech.type)); return i < 0 ? 0 : i; };
  E.hubOf = q => q.H || E.farmHub();
  E.farmHub = () => app.d.hubs.at || 130;
  E.hubRange = rec => P.heights({ hubs: { lo: app.d.hubs.lo, hi: app.d.hubs.hi }, tip: app.d.tip, clear: app.d.clear }, rec.rotor);

  /* ── The wind: the record's directions, then what the reader typed ── */
  let windKey = null, windIs = null;
  E.wind = () => {
    const d = app.d, S = app.data.S, w = d.wind, own = S.own || null, key = JSON.stringify([w, S.windAt, S.quick, !!own, !!S.pack, !!S.states]);
    if (key === windKey && windIs && windIs.pack === (own || S.pack)) return windIs;
    let st = null, rec = null, from = null;
    if (w.table && w.table.rows && w.table.rows.length) { st = tableWind(w.table); from = 'table'; }
    else if (own) { rec = WF.unpack(own); st = WF.stats(rec); from = 'own'; }
    else if (w.own && w.own.stats) { st = w.own.stats; from = 'own'; }
    else if (S.states) { st = { kind: 'states', states: S.states, h: null, rho: 1.225, T: 15, mean: null }; from = 'states'; }
    else if (S.pack) { rec = WF.unpack(S.pack); st = WF.stats(rec); from = 'open'; }
    windKey = key;
    if (!st) return (windIs = null);
    let wind = st; if (w.shear != null && from !== 'states') wind = WF.withShear(wind, w.shear); if (w.v > 0 && from !== 'states') wind = WF.typed(wind, w.v, w.h || 80);
    return (windIs = { wind, st, rec, from, pack: own || S.pack, sure: from !== 'open' || w.v > 0, rho: w.rho || st.rho || 1.2, T: st.T == null ? 15 : st.T });
  };
  // Twelve (or any number of) directions typed by the reader: share of the year, average speed, spread of speeds
  function tableWind(t) {
    const rows = t.rows, sum = rows.reduce((s, r) => s + (+r.f || 0), 0) || 1;
    if (t.one) return { kind: 'states', h: null, rho: 1.225, T: 15, states: rows.map((r, i) => ({ dir: i * 360 / rows.length, f: (+r.f || 0) / sum, v: [+r.v || 0], p: [1] })) };
    const k = rows.map(r => Math.max(1, +r.k || 2)), A = rows.map((r, i) => (+r.v || 0.1) / WF.gamma(1 + 1 / k[i])), a0 = 0.14, f = rows.map(r => (+r.f || 0) / sum);
    return { kind: 'sectors', h: +t.h || 100, f, A, k, a: rows.map(() => a0), a0, n: 0, rho: 1.2, T: 15, mean: rows.reduce((s, r, i) => s + f[i] * (+r.v || 0), 0), shearFrom: 'assumed' };
  }

  /* ── The land: everything turbines keep away from, in metres ── */
  let featKey = null, featIs = null;
  E.features = () => { // what the map has, moved into map metres once
    const S = app.data.S, k = S.feats; if (!k || !app.proj) return []; if (featKey === k && featIs.proj === app.proj) return featIs;
    featKey = k; featIs = k.map(q => ({ ...q, g: q.g.map(r => r.map(p => app.proj.fwd(p[0], p[1]))) })); featIs.proj = app.proj; return featIs;
  };
  E.keepOff = () => {
    const d = app.d, L = d.land, off = new Set(L.off), out = [];
    E.features().forEach(q => {
      if (off.has(q.id)) return; const put = (cls, dist) => out.push({ cls, dist, area: !!q.area, g: q.g, id: q.id });
      if (q.kind === 'home') { if (L.homes) put('home', L.by === 'm' ? L.home || 0 : 0); }
      else if (q.kind === 'road' || q.kind === 'line' || q.kind === 'rail') { if (L[q.kind] > 0) put(q.kind, L[q.kind]); }
      else if (NATURE[q.kind]) { if (L.nature && q.area) put('nature', 0); }
      else if (q.kind !== 'turbine' && q.area) put('other', 0);
    });
    d.items.forEach(q => {
      if (q.k === 'home') out.push({ cls: 'home', dist: L.by === 'm' ? L.home || 0 : 0, g: [[[q.x, q.y]]], id: 'i' + q.id });
      if (q.k === 'keep' || q.k === 'lock') out.push({ cls: 'other', dist: 0, area: true, g: [q.p], id: 'i' + q.id });
      if (q.k === 'sw' || q.k === 'bat') out.push({ cls: 'other', dist: 40, area: true, g: [corners(q)], id: 'i' + q.id });
    });
    return out;
  };
  const corners = E.corners = q => { const l = (q.l || 40) / 2, w = (q.w || 25) / 2, a = (q.a || 0) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a); return [[-l, -w], [l, -w], [l, w], [-l, w]].map(p => [q.x + p[0] * c - p[1] * s, q.y + p[0] * s + p[1] * c]); };

  /* ── The job ── */
  E.lossOf = () => { const l = app.d.loss; return 1 - (1 - l.run / 100) * (1 - l.elec / 100) * (1 - l.blade / 100) * (1 - l.curve / 100) * (1 - l.stop / 100) * (1 - (l.past || 0) / 100); };
  E.job = () => {
    const d = app.d, W = E.wind(); if (!W || !app.proj) return null;
    const T = E.types(), pick = d.tech.all ? T.map((t, i) => i) : [E.typeAt(null)], sw = d.items.find(q => q.k === 'sw'), grid = d.grid.mw || 0;
    const lon = d.at[1], m = d.money, b = d.battery;
    return {
      rings: d.rings, feats: E.keepOff(), only: d.items.filter(q => q.k === 'free').map(q => q.p), ground: app.data.ground(), steep: d.land.steep, homeTips: d.land.by === 'tip' ? d.land.home || 0 : 0,
      hub: sw ? { x: sw.x, y: sw.y } : d.hub, grid, wind: W.wind, rec: W.rec, shift: Math.round(lon / 15), ti: d.wind.ti, rho: W.rho, T: W.T, types: T, choose: pick,
      hubs: { opt: d.hubs.opt, lo: d.hubs.lo, hi: d.hubs.hi, at: d.hubs.at, two: d.hubs.two }, tip: d.tip, clear: d.clear, near: d.near, along: d.along, rows: d.rows,
      law: W.from === 'states' ? app.data.S.law || null : null, goal: { kind: d.goal.kind, mw: d.goal.mw || grid || 100, limit: (d.goal.limit || 0) * 1e6 }, money: { ...m, grid: m.grid || 0, rent: m.rent || 0, close: m.close || 0, price: m.price || 0, lines: m.lines, parts: m.parts },
      loss: E.lossOf(), sure: W.sure ? sureOf(d) : 1 / 3, earth: { on: d.earth.on, o: { ...d.earth, padL: d.pad.l, padW: d.pad.w, baseW: d.base.w, baseD: d.base.d } }, road: { ...d.road }, cable: { cap: d.cable.cap },
      battery: { mode: b.mode, mw: b.mw, mwh: b.mw * b.h, P: { usd: b.usd, eff: b.eff, upkeep: b.upkeep, renewYear: b.renewYear, renew: b.renew, power: 25 } }, held: [], starts: 8,
    };
  };
  const asTurb = q => ({ x: q.x, y: q.y, H: E.hubOf(q), k: E.typeAt(q), ghost: !!q.ghost, id: q.id, pad: q.pad || null });
  // Turbines the map already has, when the reader wants their wakes counted
  function there() { if (!app.d.land.there) return []; const T = E.types(); return E.features().filter(q => q.kind === 'turbine').map(q => { const p = q.g[0][0], D = q.d || 100, k = T.reduce((b, t, i) => (Math.abs(t.rotor - D) < Math.abs(T[b].rotor - D) ? i : b), 0); return { x: p[0], y: p[1], H: (q.h && q.h < 200 ? q.h : D * 0.9), k, ghost: true }; }); }
  E.given = () => {
    const d = app.d, bat = d.items.filter(q => q.k === 'bat');
    return { turbs: turbs(d).map(asTurb).concat(there()), roads: d.items.filter(q => q.k === 'road').map(q => ({ path: q.p, w: q.w, climb: q.climb, bend: q.bend })), works: d.items.filter(q => WORKS[q.k] || q.k === 'bat' || q.k === 'sw'), cable: d.items.filter(q => q.k === 'mv').reduce((s, q) => s + FL.length(q.p) * (q.n || 1), 0), bat };
  };
  // A battery yard set down by hand stands for the size in Design: its inverters can't pass more than their own MW
  function withYards(J, G) { if (!G.bat.length) return J; const inv = app.d.items.filter(q => q.k === 'inv'); let mw = 0, mwh = 0; G.bat.forEach(b => { const m = b.mw || 50, i = inv.filter(q => q.of === b.id).reduce((s, q) => s + (q.mw || 5), 0); mw += i > 0 ? Math.min(m, i) : m; mwh += b.mwh || m * 4; }); return { ...J, battery: { ...J.battery, mode: 'set', mw, mwh } }; }

  /* ── Workers ── */
  function worker() { const w = new Worker(url), wait = new Map(); let id = 0; w.onmessage = e => { const m = e.data, t = wait.get(m.id); if (!t) return; if ('tick' in m) { if (t.tick) t.tick(m.tick, m.value); return; } wait.delete(m.id); if ('ok' in m) t.ok(m.ok); else t.bad(new Error(m.bad)); }; w.onerror = e => { wait.forEach(t => t.bad(new Error(e.message || 'The worker stopped.'))); wait.clear(); }; return { set(key, J) { w.postMessage({ key, J }); }, ask(key, op, a, tick) { return new Promise((ok, bad) => { wait.set(++id, { ok, bad, tick }); w.postMessage({ id, key, op, a, tick: !!tick }); }); }, end() { w.terminate(); wait.forEach(t => t.bad(new Error('stopped'))); } }; }

  /* ── The figures behind the drawing, after every change ── */
  let one = null, turn = 0, going = false, again = false;
  E.run = async () => {
    if (going) { again = true; return; } const J0 = E.job(); if (!J0) { E.R = null; E.J = null; app.onResult(); return; }
    going = true; E.busy = true; const my = ++turn, G = E.given(), J = withYards(J0, G), ids = own(app.d).map(q => q.id); app.onBusy(true);
    try { one = one || worker(); one.set(my, J); const R = await one.ask(my, 'design', { D: { turbs: G.turbs, roads: G.roads, works: G.works, cable: G.cable }, o: {} }); R.ids = ids; R.index = new Map(ids.map((id, i) => [id, i])); R.workIds = G.works.map(q => q.id); R.turbs = G.turbs; E.R = R; E.J = J; E.D = { turbs: G.turbs, roads: G.roads, works: G.works, cable: G.cable }; E.err = null; } catch (e) { E.err = e.message; E.R = null; console.warn('[Wind farm]', e.message); }
    going = false; E.busy = false; if (again) { again = false; E.run(); } else { app.onBusy(false); app.onResult(); }
  };
  // The ground once built, made here when a view or a drawing asks for it
  let earthOf = null, earthIs = null;
  E.earth = () => { const R = E.R, G = app.data.ground(); if (!R || !G || !R.works) return null; if (earthOf !== R) { earthOf = R; earthIs = FE.build((x, y) => window.FarmHeights.at(G, x, y), R.works, { cell: 2, ...E.J.earth.o, roadW: E.J.road.w }); } return earthIs; };
  E.padOf = id => (E.R && E.R.index.has(id) ? E.R.pads[E.R.index.get(id)] : null);
  E.eachOf = id => (E.R && E.R.index.has(id) ? E.R.each[E.R.index.get(id)] : null);

  /* ── The open land ── */
  let maskKey = null, maskIs = null;
  E.mask = () => {
    const d = app.d; if (!d.rings.length) return null; const rec = E.typeOf(null), tip = E.farmHub() + rec.rotor / 2, G = app.data.ground();
    const key = JSON.stringify([d.rings, d.land, d.items.filter(q => ['home', 'keep', 'lock', 'free', 'sw', 'bat'].includes(q.k)), rec.rotor, d.land.by === 'tip' ? tip : 0]); if (maskKey === key && maskIs && maskIs.feats === app.data.S.feats && maskIs.G === G) return maskIs.m;
    const J = { rings: d.rings, feats: E.keepOff(), only: d.items.filter(q => q.k === 'free').map(q => q.p), ground: G, steep: d.land.steep, homeTips: d.land.by === 'tip' ? d.land.home || 0 : 0, types: [], money: d.money, wind: null };
    let m = null; try { m = P.mask(P.ready(J), rec.rotor, tip); } catch (e) { console.warn('[Wind farm] land:', e.message); }
    maskKey = key; maskIs = { m, feats: app.data.S.feats, G }; return m;
  };

  /* ── Optimise ── */
  E.optimise = (say, more = {}) => {
    const J = { ...E.job(), ...more }, held = turbs(app.d).filter(q => q.lock || q.ghost).map(asTurb).concat(there()); J.held = held;
    const n = Math.max(1, Math.min(8, (navigator.hardwareConcurrency || 4) - 1)), key = 'o' + Date.now(), queue = []; let ws = Array.from({ length: n }, () => { const w = worker(); w.set(key, J); return w; }), idle = ws.slice(), halt = false;
    const next = () => { while (idle.length && queue.length) { const w = idle.pop(), t = queue.shift(); w.ask(key, t.op, t.a, t.tick).then(r => t.ok(r), e => { if (!halt || t.after) console.warn('[Wind farm]', t.op, e.message); t.ok(null); }).finally(() => { if (ws.includes(w)) { idle.push(w); next(); } }); } };
    const pool = (op, a, tick) => new Promise(ok => { const { show, i, ...b } = a; queue.push({ op, a: b, tick, ok, after: halt }); next(); void show; void i; });
    const done = P.optimise(J, pool, { say, stopped: () => halt }).then(r => { r.J = J; return r; }).finally(() => { ws.forEach(w => w.end()); ws = []; });
    // Stop: what is running is dropped, and fresh workers finish the best design found
    return { done, stop() { if (halt) return; halt = true; queue.splice(0).forEach(t => t.ok(null)); const old = ws; ws = []; idle = []; old.forEach(w => w.end()); ws = Array.from({ length: Math.min(3, n) }, () => { const w = worker(); w.set(key, J); return w; }); idle = ws.slice(); next(); } };
  };
  /* Which turbines slow this one most: each on its own against it */
  E.wakersOf = id => {
    const R = E.R, J = E.J; if (!R || !J) return []; const me = R.turbs.findIndex(t => t.id === id); if (me < 0) return []; const t = q => ({ x: q.x, y: q.y, H: q.H, t: tb(q.k) }), o = { wind: J.wind, ti: J.ti, rho: WF.density(J.rho, R.turbs[me].H, J.T), per: 3, dv: 1 };
    return R.turbs.map((q, i) => (i === me || Math.hypot(q.x - R.turbs[me].x, q.y - R.turbs[me].y) > 9000 ? null : { id: q.id, wake: WF.score([t(R.turbs[me]), { ...t(q), ghost: true }], o).wake })).filter(q => q && q.wake > 0.0005).sort((a, b) => b.wake - a.wake).slice(0, 3);
  };
  const made = new Map(); const tb = E.turbine = k => { const r = E.types()[k], s = JSON.stringify(r); if (!made.has(s)) made.set(s, WF.turbine(r)); return made.get(s); };
  E.item = id => item(app.d, id);
  return E;
}
