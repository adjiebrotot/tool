// What _ref/report-check.mjs needs to know about the Load Flow Simulator's report.
import { grp, sum } from './_lib.mjs';
const mw = x => { const a = Math.abs(x); return a >= 100 ? grp(x, 1) : a >= 1 ? x.toFixed(2) : a >= 0.01 ? x.toFixed(3) : x.toFixed(4); };
export default {
  ready: () => { const L = window.__lf, b = document.getElementById('runBtn'); return !!(L && L.app.res && L.app.solvedKey && b.disabled && b.getAttribute('aria-busy') === 'false'); },
  before: () => { localStorage.setItem('loadflow-tour-v2-seen', '1'); localStorage.setItem('abt:ctrl:/loadflow-simulator/', '1'); },
  // Any one figure changed, and the network is no longer the published one.
  cites: { wscc: ['Anderson'], 'wscc, one load changed': 0, ring: ['pandapower', 'Anderson'], 'long names, no rating': 0 },
  engine: /PyPSA|PSA\.js|solver|browser|GitHub|tolerance|iteration/i,
  move: { id: 'lfMethod', to: 'dc' },
  runs: {
    wscc: { preset: 'wscc9' }, ring: { preset: '3bus' }, feeder: { preset: 'feeder' }, hvdc: { preset: 'hvdc' },
    'dc load flow': { preset: 'wscc9', set: { lfMethod: 'dc' } },
    'dc with a link': { preset: 'hvdc', set: { lfMethod: 'dc' } },
    'overloaded and low': { preset: 'wscc9', code: () => { const e = id => __lf.app.model.el.find(x => x.id === id); Object.assign(e(22), { p_set: 230, q_set: 110 }); Object.assign(e(23), { p_set: 160, q_set: 70 }); e(24).p_set = 150; __lf.app.change('elec'); } },
    'shared slack, tight limits': { preset: 'wscc9', set: { lfDistSlack: true, lfSlackW: 'p_nom', lfVmax: '1.02', lfLoadMax: '60' }, code: () => { __lf.app.model.el.find(x => x.id === 22).p_set = 160; __lf.app.change('elec'); } },
    'solar feeds the grid': { preset: 'feeder', code: () => { Object.assign(__lf.app.model.el.find(x => x.id === 14), { p_set: 0.42, style: 'pv' }); __lf.app.change('elec'); } },
    'wscc, one load changed': { preset: 'wscc9', code: () => { const l = __lf.app.model.el.find(x => x.c === 'Load'); l.p_set += 1; __lf.app.change('elec'); } },
    'one bus': { preset: '3bus', code: () => { __lf.app.model = __lf.LF.load({ v: 1, el: [{ c: 'Bus', id: 1, v_nom: 11, at: [10, 10, 8] }, { c: 'Generator', id: 2, name: 'Grid', bus: 1, control: 'Slack', grid: 1 }, { c: 'Load', id: 3, bus: 1, p_set: 4, q_set: 1 }] }); __lf.app.change('elec'); } },
    'no generator, a link turned round': { preset: 'hvdc', code: () => { const m = __lf.LF.compact(__lf.app.model); m.el = m.el.filter(e => e.id !== 10); m.el.find(e => e.id === 7).p_set = -60;
      m.el.push({ c: 'StorageUnit', id: 12, bus: 4, p_set: -20, p_nom: 30 }, { c: 'StorageUnit', id: 13, name: '11 kV battery', bus: 1, p_set: 15, p_nom: 10 }, { c: 'Load', id: 14, name: 'Spare', at: [70, 20] }); __lf.app.model = __lf.LF.load(m); __lf.app.change('elec'); } },
    'long names, no rating': { preset: '3bus', code: () => { const m = __lf.app.model, e = id => m.el.find(x => x.id === id); m.name = 'Goulburn Valley network, winter evening peak'; e(1).name = 'Shepparton terminal station, 110 kV bus A'; e(2).name = 'Mooroopna gas turbines switchyard, bus B'; e(3).name = 'Tatura and Kyabram zone substations, 110';
      [4, 5, 6].forEach(i => Object.assign(e(i), { type: '', r: 4, x: 14, b: 9e-5, s_nom: 0 })); e(8).name = 'Mooroopna turbines'; __lf.app.change('elec'); } },
    'sixty buses': { preset: '3bus', code: () => { const el = [], n = 60; let id = 1;
      for (let i = 0; i < n; i++) el.push({ c: 'Bus', id: id++, v_nom: 110, at: [8 + (i % 10) * 14, 8 + Math.floor(i / 10) * 16, 8] });
      for (let i = 1; i < n; i++) el.push({ c: 'Line', id: id++, bus0: i % 10 ? i : i - 9, bus1: i + 1, r: 1, x: 5, b: 2e-5, s_nom: i % 7 ? 120 : 0 });
      el.push({ c: 'Generator', id: id++, bus: 1, control: 'Slack', grid: 1, name: 'Grid' }, { c: 'Generator', id: id++, bus: 60, control: 'PV', p_set: 60, p_nom: 80 });
      for (let i = 2; i <= n; i += 2) el.push({ c: 'Load', id: id++, bus: i, p_set: 5 + i % 5, q_set: 1 });
      __lf.app.model = __lf.LF.load({ v: 1, name: 'Sixty buses', el }); __lf.app.change('elec'); } }
  },
  open: k => __lf.applyPreset(k), go: () => { __lf.run(); },
  take: () => { const { app, display } = __lf, r = app.res, d = display(), nm = e => e.name || { Bus: 'Bus', Line: 'Line', Transformer: 'Transformer', Link: 'Link', Load: 'Load', Generator: 'Generator' }[e.c] + ' ' + e.id;
    return { ac: r.report.method === 'ac', vmin: d.vmin, vmax: d.vmax, lmax: d.loadMax, bus: app.model.el.filter(e => e.c === 'Bus').map(e => ({ name: nm(e), v: r.bus[e.id].v })),
      br: app.model.el.filter(e => r.br[e.id]).map(e => ({ name: nm(e), link: e.c === 'Link', rating: r.br[e.id].rating, s: r.br[e.id].s, p: r.br[e.id].p0 + r.br[e.id].p1 })),
      others: app.model.el.some(e => r.dev[e.id] && (e.c === 'ShuntImpedance' ? r.dev[e.id].p > 5e-5 : e.c !== 'Load' && r.dev[e.id].p < -5e-5)), loads: app.model.el.filter(e => e.c === 'Load' && r.dev[e.id]).map(e => r.dev[e.id].p) }; },
  // The losses, the voltages, the loadings and what is past a limit, added up here from the ends of each branch.
  facts: d => {
    const out = [], loss = sum(d.br.map(b => b.p)), rated = d.br.filter(b => b.rating > 0).map(b => ({ ...b, load: 100 * b.s / b.rating })).sort((a, b) => b.load - a.load);
    if (loss > 5e-5) out.push([5, 'the losses', mw(loss) + ' MW']);
    if (loss >= 1) out.push([1, 'the losses', (loss >= 10 ? grp(loss) : String(+loss.toFixed(1))) + ' MW']);
    if (sum(d.loads) > 0 && d.loads.length > 1 && !d.others && d.loads.every(p => p > 0)) out.push([5, 'the load', mw(sum(d.loads)) + ' MW']);
    const over = rated.filter(b => b.load > d.lmax + 1e-9), low = d.ac ? d.bus.filter(b => b.v < d.vmin - 1e-9) : [], high = d.ac ? d.bus.filter(b => b.v > d.vmax + 1e-9) : [], n = over.length + low.length + high.length;
    const word = k => ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'][k] || String(k);
    if (rated.length) out.push([5, 'the highest loading', rated[0].load.toFixed(1) + '%'], [5, 'the branch that carries it', rated[0].name], [1, 'the most loaded branch', rated[0].name]);
    if (d.ac || rated.length) out.push([1, 'how many are past a limit', n ? new RegExp(n === 1 ? '\\bOne thing is\\b' : '\\bpassed in ' + word(n) + ' places\\b') : /\bNothing is\. /], [5, 'whether a limit is crossed', n ? /past the limit/ : /No (voltage|loading)[^.]* is past its limit/]);
    if (over.length) out.push([5, 'the loadings past the limit', word(over.length) + ' loading']);
    if (low.length + high.length) out.push([5, 'the voltages past a limit', word(low.length + high.length) + ' voltage']);
    if (d.ac && d.bus.length > 1) { const v = d.bus.slice().sort((a, b) => a.v - b.v), a = v[0], z = v[v.length - 1];
      if (z.v - a.v > 0.002) out.push([5, 'the lowest voltage and its bus', new RegExp('lowest voltage is (' + a.v.toFixed(3) + '|' + a.v.toFixed(4) + ') per unit (at |\\()[^.]*' + a.name.replace(/[.,()/]/g, '.'))], [5, 'the highest voltage', z.v.toFixed(3)]); }
    return out;
  }
};
