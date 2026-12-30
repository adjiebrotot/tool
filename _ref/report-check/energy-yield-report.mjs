// What _ref/report-check.mjs needs to know about the energy yield report of the Wind Farm Site Optimiser.
// A change made to the design on screen: fn(d) in the page, then the figures worked out again
const edit = (fn, arg) => new Function('return (async () => { const a = WindFarm, d = a.d; await (' + fn + ')(d, a, ' + JSON.stringify(arg === undefined ? null : arg) + '); a.hist.commit(); await a.E.run(); a.refresh && a.refresh(); })()');
const grp = (x, k = 0) => Number(x).toLocaleString('en-US', { minimumFractionDigits: k, maximumFractionDigits: k });
const turbs = d => d.items.filter(q => q.k === 'wt' && !q.ghost);

export default {
  tool: 'wind-farm-optimiser/builder#energy-yield-report', button: 'wfRepYield', run: null, wait: 60000, ink: 20,
  sections: ['Summary', 'Wind', 'Turbine and Layout', 'Losses Step by Step', 'Energy of Each Turbine', 'How Sure It Is', 'What It Cannot Do', 'Disclaimer'],
  before: () => { localStorage.setItem('abt:ctrl:/wind-farm-optimiser/builder/', '1'); localStorage.setItem('wind-farm-tour-v1-seen', '1'); },
  ready: () => !!window.WindFarm && WindFarm.started && !WindFarm.E.busy && !!(WindFarm.E.R && WindFarm.E.R.n || !WindFarm.d.items.length),
  open: async k => { const c = document.querySelector('.fk-dlg-close'); if (c) c.click(); await WindFarm.openQuick(k, true); await new Promise(r => setTimeout(r, 200)); },
  show: () => { const m = document.getElementById('wfMenu'), b = document.getElementById('wfExport'); if (m.hidden) b.click(); },
  none: async () => { WindFarm.empty(); await new Promise(r => setTimeout(r, 300)); }, why: 'It needs turbines and wind first.',
  engine: /browser|WebGL|canvas|click|button|GitHub|JavaScript|worker/i,
  allow: /https:\/\/github\.com\/\S+|turbine-models/g,
  cites: {
    collgar: ['Collgar Wind Farm', 'IEA Wind Task 37'], 'its own wind table and turbine': [null, /POWER Project|turbine-models/], iea36: ['IEA Wind Task 37', /POWER Project|TurbOPark|turbine-models|OpenStreetMap/],
  },
  runs: {
    collgar: { preset: 'collgar' }, warradarge: { preset: 'warradarge' }, iea36: { preset: 'iea36' },
    'one turbine': { preset: 'collgar', code: edit(d => { let n = 0; d.items = d.items.filter(q => q.k !== 'wt' || !n++); }) },
    'two turbines and a neighbour': { preset: 'collgar', code: edit(d => { let n = 0; d.items = d.items.filter(q => q.k !== 'wt' || n++ < 3); d.items.filter(q => q.k === 'wt')[2].ghost = true; }) },
    'every doubt listed': { preset: 'collgar', code: edit(d => { d.unc = { wind: 9, years: 6, height: 4, site: 3, wake: 2, loss: 4 }; d.loss.past = 4; }) },
    'one doubt and no losses': { preset: 'collgar', code: edit(d => { d.unc.wind = 10; d.loss = { run: 0, elec: 0, blade: 0, curve: 0, stop: 0, past: 0 }; }) },
    'over the grid limit with a battery': { preset: 'collgar', code: edit(d => { d.grid.mw = 120; d.battery.mode = 'set'; d.battery.mw = 50; d.battery.h = 4; d.money.eve = 150; }) },
    'two types and two heights': { preset: 'collgar', code: edit(d => { d.items.filter(q => q.k === 'wt').forEach((q, i) => { if (i % 3 === 0) q.t = 'nrel-3.3-148'; if (i % 2) q.H = 120; }); d.wind.shear = 0.3; }) },
    'its own wind table and turbine': { preset: 'collgar', code: edit((d, a) => { const T = a.E.types()[0]; d.tech.own = [{ ...T, id: 'own-1', name: 'Breeze 4.2-140 low wind', mw: 4.2, rotor: 140, maker: '', url: '' }]; d.items.forEach(q => { if (q.k === 'wt') q.t = 'own-1'; }); d.wind.v = null; d.wind.table = { h: 100, rows: Array.from({ length: 12 }, () => ({ f: 1, v: 7.5, k: 2 })) }; }) },
    'no energy on hills': { preset: 'warradarge', code: edit((d, a) => { a.data.rough = () => ({ rix: 0.1, spread: 300, sea: 8000, why: ['hills', 'coast'] }); }) },
    'a long name': { preset: 'collgar', code: edit(d => { d.sheet.project = 'Upper Yilgarn Renewable Energy Precinct, Stage Two, Northern Wind Farm'; d.place = 'Shire of Merredin, Eastern Wheatbelt, Western Australia'; d.wind.v = 8.4; }) },
  },
  take: async () => {
    const a = WindFarm, d = a.d, R = a.E.R, W = a.E.wind(), T = d.items.filter(q => q.k === 'wt' && !q.ghost), Y = await import('/wind-farm-optimiser/builder/js/yield.js'), x = Y.facts(a);
    return { kinds: new Set(T.map(q => q.t)).size, mode: a.energyMode(), sold: R.sold, free: R.free, wake: R.wake, up: R.wakeUp, over: R.over, n: T.length, mw: T.reduce((s, q) => s + a.E.typeOf(q).mw, 0), loss: d.loss, unc: d.unc, each: R.each.map(q => [q.e, q.wake]), road: R.roadLen, cable: R.cableLen, cut: R.earth && R.earth.cut, fill: R.earth && R.earth.fill, near: R.near, hub: R.hub, from: W.from, steps: x.steps, names: x.turbs.map(t => t.name), law: !!(W.from === 'states' && a.data.S.law), csv: Y.tables(a).map(r => r.join('|')) };
  },
  facts: t => {
    const g = v => grp(v / 1000, Math.abs(v) >= 99500 ? 0 : 1) + ' GWh', pc = (v, k = 1) => grp(v * 100, k) + '%', ok = t.mode === 'ok', U = Object.values(t.unc).map(Number).filter(v => v > 0), s = U.length ? Math.hypot(...U) / 100 : 0.15;
    // T-D3: the steps multiply to the final energy
    const end = t.steps.reduce((e, q) => e * (1 - q.share), t.free), keep = Object.values(t.loss).reduce((k, v) => k * (1 - v / 100), 1);
    return [
      [4, 'its loss steps multiply to the final energy, to 0.1% (T-D3)', Math.abs(end / t.sold - 1) < 0.001 && Math.abs(t.free * (1 - t.wake) * keep / (t.sold + t.over) - 1) < 0.001 ? /./ : 'steps give ' + end + ' for ' + t.sold],
      ok && [1, 'P50', 'P50, middle estimate ' + g(t.sold)], ok && [1, 'P75 (T-D1)', 'P75 ' + g(t.sold * (1 - 0.6745 * s))], ok && [1, 'P90 (T-D1)', 'P90 ' + g(t.sold * (1 - 1.2816 * s))], ok && [1, 'the capacity factor (T-D2)', 'Capacity factor ' + pc(t.sold / t.mw / 8760)],
      !ok && [1, 'no P90 and the reason (T-D4)', t.mode === 'rough' ? /No measured average speed was given[^.]*no P50, P75 or P90/ : /gives no energy figure/], !ok && [6, 'no chance of meeting it (T-D4)', /^(?!.*nine in ten)(?!.*nine chances)/],
      t.mode === 'rough' && [1, 'a third either way', grp(t.sold * 2 / 3000) + ' to ' + grp(t.sold * 4 / 3000)], t.mode === 'none' && [1, 'no energy at all (T-R4)', /^(?!.*\d GWh)/], t.mode === 'none' && [5, 'nor of a turbine (T-R4)', /^(?!.*\d GWh)/],
      t.wake > 0.0005 && [1, 'the loss to wakes, by both methods', t.up != null && t.up - t.wake > 0.0005 ? pc(t.wake) + ' to ' + pc(t.up) : keep > 0.9995 && !(t.over > 0) ? 'All of it goes to wakes' : pc(t.wake)],
      t.road > 0.5 && [3, 'the road (T-D8)', grp(t.road / 1000, 1) + ' km of road'], t.cut + t.fill > 1 && [3, 'cut and fill (T-D8)', grp(Math.round(t.cut)) + ' m³ of cut and ' + grp(Math.round(t.fill)) + ' m³ of fill'], t.near && [3, 'the two closest', grp(Math.round(t.near.m)) + ' m apart'],
      ok && t.n > 1 && [5, 'the energy of the weakest place', t.kinds > 1 ? 'more for each MW' : Math.max(...t.each.map(q => q[0])) / Math.min(...t.each.map(q => q[0])) - 1 < 0.003 ? 'All turbines give about the same.' : grp(Math.min(...t.each.map(q => q[0])) / 1000, 1) + ' GWh'],
      [1, 'the CSV says the same', t.csv.some(r => r === 'Turbines|' + t.n) && (ok ? t.csv.some(r => r === 'P50, GWh a year|' + (t.sold / 1000).toFixed(2)) : !t.csv.some(r => /P90, GWh/.test(r))) ? /./ : 'another figure in the CSV'],
    ].filter(Boolean);
  },
};
