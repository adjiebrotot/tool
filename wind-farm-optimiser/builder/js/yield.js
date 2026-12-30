/* The energy yield report's figures, worked out once from the design and the result on screen. The PDF
   (../report-yield.js), the CSV and the tests read this and nothing else. */
import { CAUSES, P75, P90, names, own, sureOf } from './state.js';
import { docNo } from './sheets.js';
const WF = window.WF, FL = window.FarmLand, FH = window.FarmHeights;

export { CHECKED } from './checked.js';

const LOSS = [
  ['run', 'Turbines not running', 'Availability'], ['curve', 'Turbines below their curve', 'Turbine performance'], ['blade', 'Blades: dirt, ice and wear', 'Environment'],
  ['elec', 'Cables, transformers and own use', 'Electrical'], ['stop', 'Told to stop, for the grid, noise or wildlife', 'Curtailment'], ['past', 'What studies promise too much', 'Set for this study'],
];

export function facts(app) {
  const d = app.d, E = app.E, R = E.R, W = E.wind(), S = app.data.S, G = app.data.ground(), T = own(d), N = names(d), mode = app.energyMode(), M = d.money;
  if (!R || !W || !T.length) return null;
  const mw = T.reduce((s, q) => s + E.typeOf(q).mw, 0), hubs = T.map(q => E.hubOf(q)), H = hubs.reduce((s, h) => s + h, 0) / hubs.length, homes = app.plan.homes(), s = sureOf(d);
  const x = { name: app.title(), place: d.place || '', no: docNo(d, 'EY'), ga: docNo(d, 'GA'), rev: d.sheet.rev, status: d.sheet.status, project: d.sheet.project, by: d.sheet.by, chk: d.sheet.chk, date: d.sheet.date, at: d.at, zone: d.zone, src: d.src, mode, n: T.length, mw, grid: d.grid.mw || 0, H };

  /* Energy: every loss a step, each on what the one before left */
  x.free = R.free; x.gross = R.gross; x.sold = R.sold; x.over = R.over || 0; x.wake = R.wake; x.wakeUp = R.wakeUp; x.lossOther = E.lossOf();
  let left = R.free; x.steps = [{ k: 'free', name: 'No wakes, no losses', group: '', share: 0, left }];
  const step = (k, name, group, share) => { if (!(share > 1e-9)) return; left *= 1 - share; x.steps.push({ k, name, group, share, left }); };
  step('wake', 'Slowed by other turbines', 'Wakes', R.wake); LOSS.forEach(l => step(l[0], l[1], l[2], (+d.loss[l[0]] || 0) / 100)); if (x.over > 0) step('over', 'Held back at the grid connection', 'Curtailment', x.over / (R.sold + x.over));
  x.cf = R.sold / (mw * 8760); x.fullHours = R.sold / mw; x.s = s; x.p75 = R.sold * (1 - P75 * s); x.p90 = R.sold * (1 - P90 * s); x.rough = [R.sold * 2 / 3, R.sold * 4 / 3];
  x.soldUp = R.wakeUp == null ? null : R.sold * (1 - R.wakeUp) / (1 - R.wake);
  x.causes = CAUSES.map(c => ({ k: c[0], name: c[1], v: +d.unc[c[0]] || 0 })).filter(c => c.v > 0);

  /* The wind */
  const w = W.wind, st = W.st, y = W.rec && W.rec.t0 != null ? [new Date(W.rec.t0).getUTCFullYear(), new Date(W.rec.t0 + (W.rec.n - 1) * 3600000).getUTCFullYear()] : null;
  x.wind = { from: W.from, src: W.from === 'open' ? S.pack && S.pack.src || 'NASA POWER' : W.from === 'own' && d.wind.own ? d.wind.own.name : '', years: y, hours: W.rec ? W.rec.n : 0, h: w.h, hLo: W.rec && W.rec.hLo || null, mean: st.mean, typed: d.wind.v > 0 && W.from !== 'states' && W.from !== 'table' ? { v: d.wind.v, h: d.wind.h || 80 } : null, hub: R.hub, ti: d.wind.ti, rho: WF.density(W.rho, H, W.T), T: W.T, shear: w.a0 == null ? null : w.a0, shearFrom: d.wind.shear != null && W.from !== 'states' ? 'typed' : w.shearFrom || null, law: !!(W.from === 'states' && S.law) };
  const gm = k => WF.gamma(1 + 1 / k), tot = R.byDir.reduce((a, q) => a + q.e, 0) || 1, keep = 1 - x.lossOther;
  if (w.kind === 'sectors') { x.dirs = w.f.map((f, i) => { const c = Math.pow(H / w.h, w.a[i]), b = R.byDir[i]; return { dir: i * 360 / w.f.length, f, A: w.A[i] * c, k: w.k[i], a: w.a[i], v: w.A[i] * gm(w.k[i]) * c, e: b.e * keep, share: b.e / tot, wake: b.free > 0 ? 1 - b.e / b.free : 0 }; }); x.spread = Array.from({ length: 26 }, (_, v) => x.dirs.reduce((a, q) => a + q.f * (Math.exp(-Math.pow(v / q.A, q.k)) - Math.exp(-Math.pow((v + 1) / q.A, q.k))), 0)); }
  else { x.dirs = w.states.map((q, i) => { const b = R.byDir[i]; return { dir: q.dir, f: q.f, v: q.v.reduce((a, u, j) => a + u * q.p[j], 0), e: b.e * keep, share: b.e / tot, wake: b.free > 0 ? 1 - b.e / b.free : 0 }; }); x.spread = null; }

  /* Turbines and layout */
  const types = [...new Set(T.map(q => E.typeOf(q).id))].map(id => E.types().find(t => t.id === id));
  x.types = types.map(t => ({ id: t.id, name: t.name, mw: t.mw, rotor: t.rotor, maker: t.maker || '', url: t.url || '', year: t.year || null, own: d.tech.own.some(o => o.id === t.id), n: T.filter(q => E.typeOf(q).id === t.id).length, v: t.v, kw: t.kw, ct: t.ct }));
  x.hubs = [Math.min(...hubs), Math.max(...hubs)]; x.tip = Math.max(...T.map((q, i) => hubs[i] + E.typeOf(q).rotor / 2)); x.tipMax = d.tip; x.near = R.near; x.rings = d.rings.length; x.km2 = d.rings.reduce((a, r) => a + Math.abs(FL.area(r)), 0) / 1e6;
  x.turbs = T.map((q, i) => { const e = R.each[i], t = E.typeOf(q), ll = app.proj.inv(q.x, q.y); let m = Infinity; T.forEach(o => { if (o !== q) m = Math.min(m, Math.hypot(o.x - q.x, o.y - q.y)); }); return { name: N.get(q.id), type: t.name, mw: t.mw, x: q.x, y: q.y, lat: ll[0], lon: ll[1], z: G ? FH.at(G, q.x, q.y) : null, hub: hubs[i], tip: hubs[i] + t.rotor / 2, near: isFinite(m) ? m : null, e: e.e, u: e.u, v: e.v, wake: e.wake, cf: e.e / (t.mw * 8760) }; });
  const fits = homes.length ? Math.min(...T.flatMap(q => homes.map(h => Math.hypot(h.x - q.x, h.y - q.y)))) : null; x.homes = homes.length; x.homesOSM = homes.filter(h => h.osm).length; x.home = fits; x.homeGap = app.plan.homeGap();
  x.road = R.roadLen; x.cable = R.cableLen; x.circuits = R.circuits.length; x.earth = R.earth ? { cut: R.earth.cut, fill: R.earth.fill } : null; x.pads = R.pads.length;
  x.neighbours = R.turbs.filter(t => t.ghost).length;

  /* Battery and money, where the design has them */
  const f = R.battery && R.battery.flows; x.battery = f ? { mw: f.mw, mwh: f.mwh, in: f.day + (f.free || 0), free: f.free || 0, out: f.eve, lost: f.day + (f.free || 0) - f.eve } : null;
  x.paid = M.priceOn !== false && M.price > 0; x.money = x.paid && mode !== 'none' ? { price: M.price, npc: R.npc, lo: R.lo, hi: R.hi, life: M.life } : null;
  x.ground = G ? G.src : null; x.osm = S.feats && S.feats.length ? { date: S.osmDate || '', n: S.feats.length, land: S.feats.some(f => f.kind !== 'home') } : null; x.hills = app.data.rough() ? app.data.rough().why : [];
  x.map = { rings: d.rings, hub: d.hub, roads: R.roads.map(r => r.path).concat(R.hand.map(r => r.path)), homes: homes.map(h => [h.x, h.y]) };
  return x;
}

/* The same tables as CSV */
export function tables(app) {
  const x = facts(app), ok = x.mode === 'ok', g = v => (v / 1000).toFixed(2), p = v => (v * 100).toFixed(2), out = [['Energy yield', x.name], ['Document', x.no + ', revision ' + x.rev], ['Date', x.date], ['Turbines', x.n], ['MW', +x.mw.toFixed(3)], ['Hub height, m', x.hubs[0] === x.hubs[1] ? x.hubs[0] : x.hubs.join(' to ')], ['Wind', x.wind.from === 'open' ? x.wind.src : { own: 'Own record', table: 'Typed table', states: 'Test case' }[x.wind.from]], ['Average wind at the hub, m/s', x.wind.hub.toFixed(2)]];
  if (ok) out.push(['P50, GWh a year', g(x.sold)], ['P75, GWh a year', g(x.p75)], ['P90, GWh a year', g(x.p90)], ['Uncertainty, %', p(x.s)], ['Capacity factor, %', p(x.cf)], ['Full-load hours', Math.round(x.fullHours)]);
  else if (x.mode === 'rough') out.push(['Rough range, GWh a year', g(x.rough[0]) + ' to ' + g(x.rough[1])], ['P50, P75 and P90', 'Not given: no measured average speed was typed']);
  else out.push(['Energy', 'Not given: the open wind record does not fit this ground'], ['P50, P75 and P90', 'Not given: no measured average speed was typed']);
  out.push(['Lost to wakes, %', p(x.wake)]); if (x.wakeUp != null) out.push(['Lost to wakes, upper method, %', p(x.wakeUp)]);
  out.push([], ['Loss step', 'Group', 'Lost, %', ok ? 'Left, GWh a year' : 'Left, % of the energy with no losses']); x.steps.forEach(q => out.push([q.name, q.group, q.k === 'free' ? '' : p(q.share), ok ? g(q.left) : p(q.left / x.free)]));
  out.push([], ['Wind from, degrees', 'Share of the year, %', 'Average at the hub, m/s', 'Weibull A, m/s', 'Weibull k', 'Shear', ok ? 'Energy, GWh a year' : 'Share of the energy, %', 'Lost to wakes, %']); x.dirs.forEach(q => out.push([q.dir, p(q.f), q.v.toFixed(2), q.A == null ? '' : q.A.toFixed(2), q.k == null ? '' : q.k.toFixed(2), q.a == null ? '' : q.a.toFixed(3), ok ? g(q.e) : p(q.share), p(q.wake)]));
  const avg = x.turbs.reduce((a, t) => a + t.e, 0) / x.n; out.push([], ['Turbine', 'Type', 'Easting, m', 'Northing, m', 'Latitude', 'Longitude', 'Ground, m', 'Hub height, m', 'Nearest turbine, m', 'Free wind, m/s', 'Wind behind the others, m/s', 'Lost to wakes, %', ok ? 'Energy, GWh a year' : 'Energy, % of the average turbine']);
  x.turbs.forEach(t => out.push([t.name, t.type, t.x, t.y, t.lat.toFixed(6), t.lon.toFixed(6), t.z == null || !isFinite(t.z) ? '' : t.z.toFixed(2), t.hub, t.near == null ? '' : Math.round(t.near), t.u.toFixed(2), t.v.toFixed(2), p(t.wake), ok ? g(t.e) : p(t.e / avg)]));
  x.types.forEach(t => { out.push([], ['Power curve', t.name], ['Wind, m/s', 'Power, kW', 'Thrust']); t.v.forEach((v, i) => out.push([v, t.kw[i], t.ct[i]])); });
  if (ok && x.causes.length) { out.push([], ['Uncertainty', '% of the energy']); x.causes.forEach(c => out.push([c.name, c.v])); out.push(['Together, as the root of their squares', p(x.s)]); }
  if (ok && x.battery) out.push([], ['Battery', 'MWh a year'], ['Taken in', Math.round(x.battery.in)], ['Given back in the evening', Math.round(x.battery.out)], ['Lost in storing', Math.round(x.battery.lost)]);
  return out;
}
