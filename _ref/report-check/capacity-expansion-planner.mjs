// What _ref/report-check.mjs needs to know about the Capacity Expansion Planner's report.
import { grp, sum } from './_lib.mjs';
export default {
  ready: () => window.__cx && __cx.app.res && __cx.app.solvedKey === __cx.solveKey() && document.getElementById('runBtn').getAttribute('aria-busy') !== 'true',
  // A first visit without the tour, with the inputs open.
  before: () => { localStorage.setItem('capacityexpansion-planner-tour-v4-seen', '1'); localStorage.setItem('abt:ctrl:/capacity-expansion-planner/', '1'); },
  cites: { nz: ['NASA'], 'left unserved': 0 },
  engine: /PyPSA|PSA\.js|HiGHS|solver|optimi[sz]er|browser|GPU|time limit|GitHub/i,
  move: { id: 'cxPeak', to: '1100' },
  runs: {
    grow: { preset: 'grow' }, nz: { preset: 'nz' }, coal: { preset: 'coal' }, island: { preset: 'island' },
    'one year': { preset: 'grow', set: { cxEnd: '2026' } },
    'nothing to build': { preset: 'grow', set: { cxPeak: '500', cxGrowth: '0' }, code: () => __cx.app.model.tech.forEach(t => { t.build = 0; if (t.id === 1) t.retire = 0; }) },
    'left unserved': { preset: 'grow', set: { cxVoll: '70' }, code: () => __cx.app.model.tech.forEach(t => { if (t.id > 3) t.build = 0; }) },
    'falling, a long name': { preset: 'coal', set: { cxGrowth: '-1', cxCarbon: '0' }, code: () => __cx.app.model.tech.forEach(t => { if (t.id === 6) t.name = 'Solar PV with single-axis trackers, Goulburn Valley'; }) }
  },
  open: k => __cx.applyPreset(k), go: () => { __cx.run(); },
  // The plan's own numbers, read here and added up here.
  take: () => { const r = __cx.app.res, T = r.totals; return { P: r.periods, end: r.report.opts.end, disc: r.disc, cost: T.cost, peak: T.peak, served: T.served, gen: T.gen, clean: T.cleanGen, emis: T.emis,
    tech: __cx.app.model.tech.filter(t => r.tech[t.id]).map(t => ({ name: t.name, kind: t.kind, vom: t.vom, avail: t.avail, co2: t.co2, built: r.tech[t.id].built, cap: r.tech[t.id].cap, gen: r.tech[t.id].gen, p: r.tech[t.id].p })), load: r.load }; },
  facts: d => {
    const L = d.P.length - 1, by = d.P.map((_, k) => sum(d.tech.map(t => t.built[k]))), built = sum(by), big = by.indexOf(Math.max(...by)), out = [];
    const mw = v => v >= 100 ? grp(Math.round(v)) : null, cap = k => sum(d.tech.map(t => t.cap[k])), npv = sum(d.cost.map((c, k) => c * d.disc[k])), mwh = sum(d.served.map((e, k) => e * d.disc[k]));
    const near = v => grp(Math.round(v / (v >= 1000 ? 100 : 10)) * (v >= 1000 ? 100 : 10));
    // The writer keeps one decimal in a small system, so a whole number of MW is looked for only in a large one.
    const small = Math.max(...d.P.map((_, k) => sum(d.tech.map(t => t.cap[k])))) < 500; if (small) return out;
    if (built >= 1) out.push([1, 'the capacity built', near(built) + ' MW'], [5, 'the capacity built', grp(Math.round(built)) + ' MW']);
    if (built >= 1 && L && by[big] >= 100) out.push([5, 'the largest step and its year', new RegExp('largest step is in ' + d.P[big] + '\\b[^]{0,120}?\\badds ' + mw(by[big]) + ' MW')],
      [1, 'the largest step and its year', new RegExp(big ? 'largest step, about ' + near(by[big]) + ' MW, comes in ' + d.P[big] : 'about ' + near(by[0]) + ' MW[^.]* in ' + d.P[0])]);
    out.push([1, 'the levelised cost', grp(npv / mwh) + ' '], [5, 'the levelised cost', grp(npv / mwh, 2)]);
    out.push([5, 'capacity in service at the end', mw(cap(L)) + ' MW']);
    // Plants alike in running cost, availability and CO₂ are one source, so the leader is looked for among those.
    const lead = k => { const g = {}; d.tech.filter(t => t.kind !== 'store').forEach(t => { const q = t.kind === 'firm' ? [t.vom, t.avail, t.co2].join() : t.name; (g[q] = g[q] || { names: [], gen: 0 }).names.push(t.name); g[q].gen += t.gen[k]; }); return Object.values(g).sort((a, b) => b.gen - a.gen)[0]; };
    const l0 = lead(0), lL = lead(L), stem = l0.names.length > 1 ? l0.names[0].split(/[,(]/)[0].trim() : l0.names[0];
    out.push([5, 'who leads at the start', stem], [5, 'and with how much', grp(Math.round(l0.gen / 1000)) + ' GWh']);
    // Where solar and wind are curtailed in the same hour, which of them is cut is arbitrary, so the report may give the two as one.
    const pct = v => Math.round(100 * v / d.gen[L]), sky = d.tech.filter(t => /pv|wind|solar/i.test(t.kind)), both = sum(sky.map(t => t.gen[L]));
    if (L) out.push([1, 'who leads at the end', lL.names[0].split(/[,(]/)[0].trim()], [1, 'with what share', lL.gen > 0.9995 * d.gen[L] ? /all of the energy|gives all/ : lL.gen > 0.99 * d.gen[L] ? /almost all/ : new RegExp('\\b' + pct(lL.gen) + '%' + (sky.length > 1 && sky.some(t => lL.names.includes(t.name)) ? '|together[^.]* ' + pct(both) + '%' : ''))]);
    const chg = d.emis[L] / d.emis[0] - 1;
    if (L && d.emis[L] > 0.5 && Math.abs(chg) >= 0.01) out.push([1, 'the change in emissions', Math.round(100 * Math.abs(chg)) + '%'], [5, 'emissions at the end', d.emis[L] >= 1e6 || Math.max(...d.emis) >= 1e6 ? (d.emis[L] / 1e6).toFixed(2) + ' million tonnes' : (d.emis[L] / 1e3).toFixed(1) + ' thousand tonnes']);
    const t = d.load[0].indexOf(Math.max(...d.load[0]));
    out.push([5, 'the peak hour of the first year', grp(Math.round(d.load[0][t])) + ' MW']);
    return out;
  }
};
