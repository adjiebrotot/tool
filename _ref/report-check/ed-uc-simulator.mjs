// What _ref/report-check.mjs needs to know about the ED/UC Simulator's report.
import { grp, sum } from './_lib.mjs';
export default {
  before: () => { localStorage.setItem('educ-tour-v3-seen', '1'); localStorage.setItem('abt:ctrl:/ed-uc-simulator/', '1'); },
  // No weather comes: a farm moved past the hours it was given for runs on its shape, and says so.
  net: async page => { await page.route(/power\.larc\.nasa\.gov|tile\.openstreetmap|photon\.komoot|nominatim|open-meteo|googlesyndication|googletagmanager|buymeacoffee/, r => r.abort()); },
  ready: () => window.__ed && __ed.app.res && __ed.app.solvedKey === __ed.solveKey() && document.getElementById('runBtn').getAttribute('aria-busy') !== 'true',
  // Any one figure changed, and the system is no longer the published one.
  cites: { pjm5: ['Li, F'], 'pjm5, one cost changed': 0, solar: ['NASA', 'Li, F'], uc3: 0 },
  engine: /PyPSA|PSA\.js|HiGHS|solver|optimi[sz]|browser|worker|GitHub|time limit|optimality|mixed-integer/i,
  move: { id: 'edVoll', to: '9000' },
  open: k => { __ed.applyPreset(k); }, go: () => { __ed.run(); },
  runs: {
    pjm5: { preset: 'pjm5' }, uc3: { preset: 'uc3' }, solar: { preset: 'solar' }, areas: { preset: 'areas' },
    'one hour': { preset: 'pjm5', set: { edSpanUnit: 'h', edSpan: '1', edStart: '2026-07-04T18:00' } },
    'pjm5, one cost changed': { preset: 'pjm5', code: () => { __ed.app.model.el.find(q => q.c === 'Generator').marginal_cost += 1; __ed.app.change('elec'); } },
    relaxed: { preset: 'uc3', set: { edMode: 'lin' } },
    // More demand than there is plant, across two dates, in another currency, one load on a weekday shape.
    'left unserved': { preset: 'uc3', set: { edSpanUnit: 'h', edSpan: '36', edStart: '2027-12-31T06:00', edVoll: '5000', edCur: '€' }, code: () => { const e = __ed.app.model.el; e[4].p_set = 790; e[1].init = 0; e[1].stand_by_cost = 400; e[2].shut_down_cost = 250; __ed.app.change('elec'); } },
    // Every limit off, nobody committed, a very long name and a plural one.
    'no limits, long names': { preset: 'pjm5', set: { edLimits: false, edMode: 'ed', edShed: false }, code: () => { const e = __ed.app.model.el, by = n => e.find(q => q.name === n); by('Brighton').name = 'Brighton Beach CCGT, owned with partners'; by('Solitude').name = 'Diesel engines'; by('A-B').name = 'A-B'; __ed.app.model.name = ''; __ed.app.change('elec'); } },
    // Sun and wind for nothing, on days whose weather never came, a store that is not cyclic, nothing else.
    'all of it free': { preset: 'solar', set: { edSpanUnit: 'd', edSpan: '4', edStart: '2026-03-06T00:00' }, code: () => { const m = __ed.app.model; m.el = m.el.filter(q => q.name !== 'Gas turbine' && q.name !== 'Peaker'); const s = m.el.find(q => q.name === 'Solar farm'), b = m.el.find(q => q.name === 'Battery'); s.p_nom = 4000; b.max_hours = 60; b.p_nom = 500; b.cyclic = 0; b.soc0 = 1; __ed.app.change('elec'); } },
    // One unit, one bus, a load that never moves.
    'one unit, flat': { preset: 'uc3', set: { edMode: 'edm' }, code: () => { const m = __ed.app.model; m.name = 'Flat'; m.el = m.el.filter(q => q.name === 'System' || q.name === 'Demand' || q.name === 'Coal'); const d = m.el.find(q => q.name === 'Demand'); d.p_set = 250; d.prof = ''; __ed.app.change('elec'); } },
    // Must-run plant and cheap wind behind one line: prices under zero, two units with the same name and cost, a cost curve, a loose part.
    'below zero': { preset: 'areas', set: { edSpanUnit: 'd', edSpan: '2' }, code: () => { const m = __ed.app.model, by = n => m.el.find(q => q.name === n); by('Wind farms').marginal_cost = -12; by('Hydro').name = 'Peakers'; by('Combined cycle').committable = 0; by('HVDC link').p_nom = 60; by('HVDC link').efficiency = 1; Object.assign(by('Combined cycle'), { mcurve: 'lin', marginal_cost: 30, marginal_cost_quadratic: 0.05 }); by('South load').prof = 'res'; m.el.push({ c: 'StorageUnit', id: 89, name: 'Batteries', bus: by('South').id, at: [3, 2], p_nom: 80, max_hours: 4, eff: 0.81, cyclic: 1, soc0: 0.5 }); m.el.push({ ...by('North load'), id: 90, name: 'Spare load', bus: null, at: [90, 60] }); m.next = 91; __ed.app.change('elec'); } },
    // Two unconnected buses and two stores, a profile drawn by hand and a week of its own, over nine days.
    'two systems, nine days': { preset: 'solar', set: { edSpanUnit: 'd', edSpan: '9', edStart: '2026-05-28T00:00', edCur: 'Rp', edVoll: '100000' }, code: () => { const m = __ed.app.model, by = n => m.el.find(q => q.name === n); m.el.push({ ...by('Town'), id: 50, name: 'Village', at: [40, 60, 30] }, { ...by('Gas turbine'), id: 51, name: 'Diesel', bus: 50, committable: 0, p_min_pu: 0, marginal_cost: 74000, ramp_limit_up: 1, ramp_limit_down: 1 }, { ...by('Homes'), id: 52, name: 'Village homes', bus: 50, p_set: 40.5, prof: Array.from({ length: 24 }, (_, i) => 0.4 + 0.02 * i), dprof: [1, 1, 1, 1, 1, 0.5, 0.4] }, { ...by('Battery'), id: 53, name: 'Village battery', bus: 50, p_nom: 5, eff: 1 }); m.next = 60; ['Gas turbine', 'Peaker'].forEach(n => { by(n).marginal_cost *= 400; by(n).start_up_cost *= 400; }); __ed.app.change('elec'); } },
    // A meshed grid of 48 buses with 45 units: long tables, and charts with more series than can be told apart.
    'a large grid': { preset: 'pjm5', set: { edMode: 'edm' }, code: () => { const el = [], C = 8; let id = 1; for (let i = 0; i < 48; i++) el.push({ ...__ed.app.model.el[0], id: id++, name: 'Bus ' + (i + 1), at: [10 + 26 * (i % C), 10 + 26 * Math.floor(i / C), 10] });
      const L = __ed.app.model.el.find(q => q.c === 'Line'), G = __ed.app.model.el.find(q => q.c === 'Generator'), D = __ed.app.model.el.find(q => q.c === 'Load');
      for (let i = 0; i < 48; i++) { if (i % C < C - 1) el.push({ ...L, id: id++, name: '', bus0: i + 1, bus1: i + 2, x: 10 + i % 5, s_nom: i % 7 === 3 ? 60 : 200 }); if (i + C < 48) el.push({ ...L, id: id++, name: '', bus0: i + 1, bus1: i + 1 + C, x: 14 + i % 3, s_nom: 150 }); }
      for (let i = 0; i < 45; i++) el.push({ ...G, id: id++, name: 'G' + (i + 1), bus: (i * 11) % 48 + 1, p_nom: 40 + 10 * (i % 9), marginal_cost: 15 + (i * 7) % 60, at: [-2, 0] });
      for (let i = 0; i < 44; i++) el.push({ ...D, id: id++, name: 'L' + (i + 1), bus: i + 1, p_set: 30 + 5 * (i % 8), prof: ['sys', 'res', 'com', 'ind'][i % 4], at: [2, 1] });
      const m = __ed.ED.load({ v: 2, name: 'Regional grid', next: id, el }); __ed.app.model = m; __ed.app.change('elec'); } }
  },
  // The solved hours, read here and added up here.
  take: () => {
    const a = __ed.app, r = a.res, o = r.report.opts, m = a.model, B = m.el.filter(e => e.c === 'Bus' && r.bus[e.id]);
    return { H: r.T, token: r.totals.costs.link, big: Math.max(...m.el.filter(e => e.c === 'Generator').map(e => __ed.ED.mcRange(e, 1)[1])) >= 10000, start: o.start, shedOn: o.shed, voll: o.voll, cost: r.totals.cost, pricing: r.report.pricing, cur: __ed.display().cur,
      bus: B.map(b => ({ name: b.name, id: b.id, price: r.bus[b.id].price, load: r.bus[b.id].load, shed: r.bus[b.id].shed })),
      gen: m.el.filter(e => e.c === 'Generator' && r.dev[e.id] && e.p_nom > 0).map(e => ({ name: __ed.ED.nameOf(e), p: r.dev[e.id].p, st: r.dev[e.id].status, on: e.init ? 1 : 0, rate: e.p_nom, curve: e.mcurve, mc: e.marginal_cost, su: e.start_up_cost, sd: e.shut_down_cost, nl: e.stand_by_cost, avail: r.dev[e.id].avail, shaped: !!(e.prof || e.ts) })),
      store: m.el.filter(e => e.c === 'StorageUnit' && r.dev[e.id]).map(e => ({ name: e.name, p: r.dev[e.id].p })),
      br: m.el.filter(e => r.br[e.id]).map(e => ({ name: __ed.ED.nameOf(e), lim: o.limits || e.c === 'Link' ? r.br[e.id].rating : Infinity, f: r.br[e.id].p0.map((v, t) => Math.max(Math.abs(v), Math.abs(r.br[e.id].p1[t]))) })) };
  },
  facts: d => {
    const out = [], H = d.H, T = [...Array(H).keys()], D = T.map(t => sum(d.bus.map(b => b.load[t]))), top = Math.max(...D), at = D.findIndex(v => v > top - 1e-9), demand = sum(D), shed = sum(d.bus.map(b => sum(b.shed)));
    const near = v => { const s = v >= 1e5 ? 10 ** (Math.floor(Math.log10(v)) - 2) : v >= 1000 ? 100 : v >= 100 ? 10 : v >= 10 ? 1 : 0.1; return Math.round(v / s) * s; };
    const clock = t => new Date(Date.parse(d.start + ':00Z') + t * 36e5).toISOString().slice(11, 16), num = k => ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'][k] || String(k), of = k => H === 1 ? '' : k === H ? 'all ' + H + ' hours' : num(k) + ' of the ' + H + ' hours';
    const mw = v => grp(Math.round(v * 10) / 10, 1).replace(/\.0$/, '') + ' MW', esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (top > 0) out.push([1, 'the peak', grp(near(top)) + ' MW'], [5, 'the peak', mw(top)]);
    // What it costs, added up again from the outputs and the starts.
    if (!d.gen.some(g => g.curve)) {
      const cost = sum(d.gen.map(g => sum(g.p) * g.mc + (g.st ? sum(g.st.map((s, t) => { const was = t ? g.st[t - 1] : g.on; return s * g.nl + Math.max(0, s - was) * g.su + Math.max(0, was - s) * g.sd; })) : 0))) + shed * d.voll + d.token;
      out.push([5, 'the operating cost', new RegExp('Operating cost (of )?' + esc((cost < 0 ? '−' : '') + d.cur + grp(Math.abs(cost), Math.abs(cost) >= 1000 || cost === 0 ? 0 : 2)), 'i')]);
      if (cost >= 1000 && cost < 999500) out.push([1, 'the operating cost', d.cur + grp(near(cost))]);
    }
    const E = d.gen.map(g => ({ n: g.name, e: sum(g.p) })).sort((a, b) => b.e - a.e), G = sum(E.map(q => q.e));
    if (E.length > 1 && E[0].e - E[1].e > 0.005 * G && E[1].e > 1e-3) out.push([1, 'who generates most', new RegExp(esc(E[0].n) + '[^.]*? gives? ', 'i')], [5, 'who generates most, and how much', new RegExp(esc(E[0].n) + '[^.]*gives? the most energy, ' + grp(E[0].e, G >= 1000 ? 0 : 1), 'i')]);
    if (d.pricing !== 'none' && demand > 0) {
      const avg = sum(d.bus.map(b => sum(b.price.map((p, t) => p * b.load[t])))) / demand, all = d.bus.flatMap(b => b.price), lo = Math.min(...all), hi = Math.max(...all), price = v => (v < -0.005 ? '−' : '') + d.cur + grp(Math.abs(v), d.big ? 0 : 2);
      out.push([5, 'the average price', 'Average price ' + price(avg)], [5, 'the highest price', price(hi)], [5, 'the lowest price', price(lo)]);
      const apart = T.filter(t => { const p = d.bus.map(b => b.price[t]); return Math.max(...p) - Math.min(...p) > 0.01; }).length;
      if (H > 1 && apart && apart < H) out.push([5, 'the hours in which the buses part', 'differ between buses in ' + of(apart)]);
    }
    const J = d.br.map(b => ({ n: b.name, lim: b.lim, k: b.f.filter(f => f >= 0.9995 * b.lim).length })).filter(b => b.k).sort((a, b) => b.k - a.k);
    if (J.length && H > 1) out.push([1, 'the fullest branch', new RegExp(esc(d.br.length && J.filter(b => b.k === J[0].k).length > 1 ? '' : J[0].n) + '[^.]* limit for ' + of(J[0].k))], [5, 'the fullest branch', new RegExp('carries its full [\\d.,]+ MW in ' + of(J[0].k))]);
    if (d.br.some(b => isFinite(b.lim)) && !J.length) out.push([5, 'that nothing is full', 'No branch reaches its limit']);
    if (shed > 1) out.push([5, 'the unserved demand', grp(shed, demand >= 1000 ? 0 : 1) + ' MWh goes unserved'], [5, 'the hours of it', 'in ' + of(T.filter(t => sum(d.bus.map(b => b.shed[t])) > 1e-4).length)]);
    if (d.gen.some(g => g.st) && H > 1) { const n = sum(d.gen.map(g => g.st ? sum(g.st.map((s, t) => Math.max(0, s - (t ? g.st[t - 1] : g.on)))) : 0)), whole = d.gen.every(g => !g.st || g.st.every(s => Number.isInteger(s))); out.push([5, 'the start-ups', 'Start-ups ' + grp(n, whole ? 0 : 1)]); }
    const cut = sum(d.gen.map(g => g.shaped ? sum(g.avail.map((a, t) => Math.max(0, a - g.p[t]))) : 0)); if (cut > 5) out.push([5, 'the curtailed energy', new RegExp('leaves? ' + grp(cut, Math.max(demand, G) >= 1000 ? 0 : 1) + ' MWh unused')]);
    if (H > 1 && top > 0 && top - Math.min(...D) >= 0.005 * top) out.push([5, 'when demand peaks', new RegExp('peaks (first )?at ' + clock(at))]);
    return out;
  }
};
