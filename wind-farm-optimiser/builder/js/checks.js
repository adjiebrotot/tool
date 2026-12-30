/* What a design keeps to and what it breaks, as you draw */
import { num, short } from '../../../farm-kit/builder-shell.js';
import { names, own } from './state.js';
import { partOf } from './parts/index.js';
const FL = window.FarmLand, FM = window.FarmMoney;
const count = (n, one, many) => `${num(n)} ${n === 1 ? one : many || one + 's'}`;
const list = a => (a.length > 4 ? a.slice(0, 3).join(', ') + ' and ' + (a.length - 3) + ' more' : a.length > 1 ? a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1] : a[0] || '');

/* Each: { kind: 'bad' | 'warn' | 'ok' | 'note', title, text, go: [act, argument, words] } */
export function runChecks(app) {
  const d = app.d, E = app.E, S = app.data.S, R = E.R, out = [], N = names(d), T = own(d), put = (kind, title, text, go) => out.push({ kind, title, text, go }), W = E.wind();
  if (!d.rings.length) { put('warn', 'No boundary yet', 'Draw one, or open a Quick start.', ['tool', 'boundary', 'Draw the boundary']); return out; }
  const km2 = d.rings.reduce((s, r) => s + Math.abs(FL.area(r)), 0) / 1e6;
  if (km2 > 200) put('bad', 'The land is over 200 km²', `${num(km2)} km² drawn. Optimise takes up to 200.`);
  if (d.rings.some(r => FL.crosses(r))) put('bad', 'The boundary crosses itself', 'Move the points until no two sides cross.');
  const bad = S.bad; ['map', 'heights', 'wind'].forEach(k => { if (bad[k]) put('bad', { map: 'The map did not answer', heights: 'No heights yet', wind: 'No wind yet' }[k], { map: 'Homes, roads and reserves are missing until it does.', heights: 'Slopes, roads and soil wait for them.', wind: 'NASA POWER did not answer. Energy waits for it.' }[k], ['retry', k, 'Try again']); });
  if (!d.hub) put('warn', 'No grid connection', 'Roads and cable start from it.', ['tool', 'grid-connection', 'Place it']);
  if (!d.grid.mw) put('warn', 'No MW limit at the grid', 'Set how much the grid takes.', ['field', 'grid.mw', 'Set the limit']);
  if (d.land.home == null) put('warn', 'No distance to homes', 'Rules differ from place to place, so set your own.', ['field', 'land.home', 'Set the distance']);
  if (d.money.price == null && !d.money.lines.some(l => l.on !== false && l.amt)) put('warn', 'No energy price', 'Costs show alone until there is one.', ['field', 'money.price', 'Set the price']);
  const homes = app.plan.homes();
  if (S.feats) put('warn', 'Homes can be missing from the map', homes.length ? `${num(homes.length)} known here. Farm houses are often left off, so check an aerial photo.` : 'None were found. Farm houses are often left off, so check an aerial photo.', ['show', 'homes', 'Show homes on the map']);
  const rough = app.data.rough(), hills = rough && rough.why.length > 0, open = W && W.from === 'open';
  if (hills && open) put('bad', rough.why.includes('hills') ? 'Hills: the open wind record fails here' : 'Coast: the open wind record fails here', 'One value covers 50 km. Load an hourly record or a table by direction.', ['act', 'windfile', 'Load hourly wind']);

  /* The turbines */
  if (T.length) {
    const top = T.map(q => ({ q, tip: E.hubOf(q) + E.typeOf(q).rotor / 2 })).sort((a, b) => b.tip - a.tip)[0], low = T.map(q => E.hubOf(q) - E.typeOf(q).rotor / 2).sort((a, b) => a - b)[0];
    if (top.tip > d.tip + 0.01) put('bad', 'The tip is over its limit', `${num(top.tip, 1)} m, and the limit is ${short(d.tip, 1)} m.`, ['field', 'hubs.at', 'Show hub height']);
    else if (top.tip > d.tip - 5) put('warn', 'The tip is close to its limit', `${num(top.tip, 1)} m, and the limit is ${short(d.tip, 1)} m.`, ['field', 'hubs.at', 'Show hub height']);
    else put('ok', 'Tip height', `${num(top.tip, 1)} m, limit ${short(d.tip, 1)}`);
    let near = null; const close = []; for (let i = 0; i < T.length; i++) for (let j = i + 1; j < T.length; j++) { const D = Math.max(E.typeOf(T[i]).rotor, E.typeOf(T[j]).rotor), m = Math.hypot(T[i].x - T[j].x, T[i].y - T[j].y), r = m / D; if (!near || r < near.r) near = { r, m, a: T[i], b: T[j] }; if (r < d.near - 0.005) close.push([T[i], T[j]]); }
    if (close.length) put('bad', 'Turbines too close', `${N.get(near.a.id)} and ${N.get(near.b.id)} stand ${num(near.m)} m apart, ${num(near.r, 1)} rotors. The limit is ${short(d.near, 1)}.`, ['pick', near.a.id, 'Show ' + N.get(near.a.id)]);
    else if (near) put('ok', 'Distance between turbines', `${num(near.m)} m at the closest, ${num(near.r, 1)} rotors, limit ${short(d.near, 1)}`);
    const out_ = T.filter(q => { const r = E.typeOf(q).rotor / 2; return !d.rings.some(g => FL.inside([g], q.x, q.y) && FL.lineDist(q.x, q.y, g, true) >= r - 0.5); }), who = a => list(a.map(q => N.get(q.id)));
    if (out_.length) put('bad', 'Blades over the boundary', who(out_), ['pick', out_[0].id, 'Show ' + N.get(out_[0].id)]); else if (low < d.clear - 0.01) put('bad', 'Blades too low', `${num(low, 1)} m above ground, and the limit is ${short(d.clear, 1)} m.`); else put('ok', 'Blades', `All inside the boundary, ${num(low, 1)} m clear of the ground`);
    const gap = q => { const l = d.land; return l.home > 0 ? l.home * (l.by === 'tip' ? E.hubOf(q) + E.typeOf(q).rotor / 2 : 1) : 0; };
    if (homes.length && d.land.home != null) { let c = null; const nearHome = T.filter(q => { const m = Math.min(...homes.map(h => Math.hypot(h.x - q.x, h.y - q.y))); if (!c || m < c.m) c = { m, q }; return m < gap(q) - 0.5; }); if (nearHome.length) put('bad', 'Too close to a home', `${who(nearHome)}. The closest is ${num(c.m)} m away.`, ['pick', nearHome[0].id, 'Show ' + N.get(nearHome[0].id)]); else put('ok', 'Distance to homes', `${num(c.m)} m at the closest, limit ${num(gap(c.q))}`); }
    const offs = E.keepOff(), areas = offs.filter(o => o.area && o.id !== 'i' + 0), on = T.filter(q => areas.some(o => FL.inside(o.g, q.x, q.y))), lines = offs.filter(o => o.cls === 'road' || o.cls === 'line' || o.cls === 'rail'), by = T.filter(q => lines.some(o => o.g.some(g => FL.lineDist(q.x, q.y, g, false) < o.dist - 0.5)));
    if (on.length) put('bad', 'On kept-clear ground', who(on), ['pick', on[0].id, 'Show ' + N.get(on[0].id)]); else put('ok', 'Kept-clear ground', 'No turbine on it');
    if (by.length) put('bad', 'Too close to a road, line or railway', who(by), ['pick', by[0].id, 'Show ' + N.get(by[0].id)]);
  }
  if (R) {
    const mw = R.mw, g = d.grid.mw;
    if (g) { if (mw > g * 1.0001) put('note', 'More turbines than the grid takes', `${short(mw, 1)} MW on ${short(g, 1)} MW. ${num(R.over / 1000, 1)} GWh a year is held back.`); else if (T.length) put('ok', 'Grid limit', `${short(mw, 1)} MW of turbines on ${short(g, 1)} MW`); }
    if (R.roads.length) {
      if (R.cutOff) put('bad', 'Ground no road can reach', `${count(R.cutOff, 'turbine')} cut off by closed or steep ground.`);
      if (R.steepest > d.road.climb + 0.05) put('bad', 'A road is too steep', `${num(R.steepest, 1)}%, and the limit is ${short(d.road.climb, 1)}%.`, ['field', 'road.climb', 'Show the limit']); else put('ok', 'Roads', `${num(R.steepest, 1)}% at the steepest, limit ${short(d.road.climb, 1)}%`);
      if (R.tight) put('warn', 'Bends tighter than the limit', `${count(R.tight, 'bend')} under ${short(d.road.bend, 1)} m, where two roads meet at a sharp turn.`);
      const big = Math.max(...R.circuits.map(c => c.mw)); if (big > d.cable.cap + 0.01) put('bad', 'A circuit is overloaded', `${short(big, 1)} MW, and a cable takes ${short(d.cable.cap, 1)}.`, ['field', 'cable.cap', 'Show the limit']); else put('ok', 'Circuits', `${short(big, 1)} MW at most on a cable, limit ${short(d.cable.cap, 1)}`);
    }
    if (R.earth && T.length) {
      const e = R.earth; if (e.bring > 1 || e.take > 1) put('note', e.bring > 1 ? 'Soil is short' : 'Soil is left over', `${num(Math.max(e.bring, e.take))} m³ ${e.bring > 1 ? 'brought in' : 'taken away'}. Pads and roads need ${num(e.fill)} m³ and make ${num(e.kept)} m³.`); else put('ok', 'Soil balance', `${num(e.kept)} m³ made, ${num(e.fill)} m³ needed`);
      put('ok', 'Crane pads', `Level, for a limit of ${short(d.pad.slope, 1)}%`);
    }
  }
  d.items.forEach(q => { const p = partOf(q); if (!p || !p.checks) return; const c = p.checks(app, q, p.name); if (c) put(c.kind, c.title, c.text, ['pick', q.id, 'Show it']); });
  if (d.battery.mode === 'best' && R && R.battery && !R.battery.size) put('note', 'No battery chosen', R.battery.flat ? 'One price all day leaves a battery nothing to earn. Set an evening price.' : 'None pays at these prices.', ['field', 'money.eve', 'Set an evening price']);
  FM.clashes(d.money.lines).forEach(c => put('warn', 'Two lines can’t be claimed together', `${c[0]}, and ${c[1]}`, ['tab', 'money', 'Show revenue']));
  if (S.survey) put('note', 'Heights from your survey', 'Open heights fill in around it.'); else if (S.G) put('note', 'Heights are not a survey', S.G.dig === false ? 'Coarse open tiles: too rough for cut and fill. Load your own.' : 'Open 30 m map. Load your own survey under Ground.', ['act', 'survey', 'Load a survey']);
  if (rough && !hills && open) put('note', 'The ground is gentle enough', 'The open wind record can’t be used on hills, ridges or coasts.');
  if (W && W.from === 'open' && !(d.wind.v > 0)) put('warn', 'Wind speed not typed', 'Energy is a rough range, a third either way.', ['field', 'wind.v', 'Type a speed']);
  if (d.battery.mode === 'set' && d.money.price != null && (d.money.eve == null || d.money.eve === d.money.price)) put('note', 'The battery has nothing to earn', 'Day and evening prices are the same.', ['field', 'money.eve', 'Set an evening price']);
  return out;
}
