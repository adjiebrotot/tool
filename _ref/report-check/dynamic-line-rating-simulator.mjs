// What _ref/report-check.mjs needs to know about the Dynamic Line Rating Simulator's report.
import { grp } from './_lib.mjs';
/* NASA POWER's answer for a line with no Quick Start: a made-up year, the same on every run. Sunlight stops
   three days before the end, as NASA POWER's lags, and four hours have no wind. */
const nasa = url => {
  const q = new URL(url).searchParams, day = s => Date.UTC(+s.slice(0, 4), +s.slice(4, 6) - 1, +s.slice(6)), P = { T2M: {}, WS10M: {}, WD10M: {}, ALLSKY_SFC_SW_DWN: {} };
  const t0 = day(q.get('start')), t1 = day(q.get('end')) + 23 * 3600000, wave = (i, p, k) => Math.sin(2 * Math.PI * i / p + k);
  for (let t = t0, i = 0; t <= t1; t += 3600000, i++) {
    const k = new Date(t).toISOString().replace(/\D/g, '').slice(0, 10), h = new Date(t).getUTCHours(), noon = Math.sin(Math.PI * (h - 5) / 14);
    P.T2M[k] = +(16 + 9 * wave(i, 24, -2) + 4 * wave(i, 171, 1)).toFixed(2);
    P.WS10M[k] = i % 97 === 50 ? -999 : +(3.2 + 2 * wave(i, 24, -2.4) + 1.1 * wave(i, 63, 0.5)).toFixed(2);
    P.WD10M[k] = +((200 + 70 * wave(i, 90, 0) + 360) % 360).toFixed(1);
    P.ALLSKY_SFC_SW_DWN[k] = t > t1 - 4 * 86400000 ? -999 : +(h > 5 && h < 19 ? 820 * noon * (0.75 + 0.25 * wave(i, 110, 2)) : 0).toFixed(1);
  }
  return JSON.stringify({ geometry: { coordinates: [+q.get('longitude'), +q.get('latitude'), 667.2] }, properties: { parameter: P } });
};
export default {
  before: () => { localStorage.setItem('dlr-tour-v1-seen', '1'); localStorage.setItem('abt:ctrl:/dynamic-line-rating-simulator/', '1'); },
  net: async page => {
    await page.route(/power\.larc\.nasa\.gov/, r => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: nasa(r.request().url()) }));
    await page.route(/tile\.openstreetmap|photon\.komoot|nominatim|googlesyndication|googletagmanager|buymeacoffee/, r => r.abort());
  },
  ready: () => window.DLRApp && DLRApp.result && !DLRApp.running && !DLRApp.stale && document.getElementById('runBtn').getAttribute('aria-busy') !== 'true',
  cites: { hunter: ['NASA'], 'one row': ['CIGRE', 'NASA|IEEE'], 'ten-minute file': ['IEEE', 'NASA'] },
  engine: /pypacity|bisection|solver|browser|JavaScript|GitHub|1 minute step/i,
  move: { id: 'tmax', to: '80' },
  open: k => DLRApp.applyPreset(k, true), go: () => { DLRApp.run(); },
  runs: {
    bunbury: { preset: 'bunbury' }, hunter: { preset: 'hunter' }, java: { preset: 'java' },
    // One winter day, one standard, no sun, a load far under the rating.
    'one day': { preset: 'bunbury', set: { dateFrom: '2025-07-10', dateTo: '2025-07-10', method: 'ieee', solar: 'off', loadMode: 'constant', load: '300', thermal: 'steady', sS: '0', sTa: '15', sV: '3', sAngle: '30' } },
    // A sheltered line on CIGRE alone under a clear sky, hotter than its maximum most of the time.
    overloaded: { preset: 'java', set: { method: 'cigre', solar: 'clear', windFactor: '0.5', loadMode: 'constant', load: '2600', thermal: 'steady', dateFrom: '2025-02-01', dateTo: '2025-04-01', absorp: '0.9', emiss: '0.7' } },
    // A static weather kinder than any hour of the year.
    'static never met': { preset: 'bunbury', set: { sTa: '-20', sV: '25', sS: '0', solar: 'clear', bundle: '4', elev: '1500' } },
    // A maximum so low that the static rating is 0 A, and many hours too.
    'static at zero': { preset: 'java', set: { tmax: '30', loadMode: 'constant', load: '400', thermal: 'steady', dateFrom: '2025-10-01', dateTo: '2025-12-31' } },
    // Weather from NASA POWER with holes in it, north of the tropics, no name for either end, two months by day, a conductor of its own.
    'custom, gaps': { preset: 'bunbury', set: { start: '40.65300, -4.09000', finish: '40.65300, -3.70000', dateFrom: '2024-02-10', dateTo: '2024-04-05', conductor: 'custom', cDiam: '35.1', cR25: '0.0435', cR75: '0.0520', bundle: '3', tmax: '100', tz: '-3.5', loadMode: 'constant', load: '4200', thermal: 'transient', windFactor: '1.2' } },
    // A file every ten minutes, no wind direction, its own current with a hole, a very long name.
    'ten-minute file': { preset: 'hunter', set: { source: 'csv', bundle: '1', method: 'both' }, code: () => {
      let t = 'time,air_temp_c,wind_speed_ms,solar_wm2,current_a\n';
      for (let i = 0; i < 288; i++) { const d = new Date(Date.UTC(2025, 0, 14) + i * 600000).toISOString(); t += d.slice(0, 10) + ' ' + d.slice(11, 16) + ',' + (27 + 9 * Math.sin((i - 60) / 23)).toFixed(1) + ',' + Math.max(0, 1.6 + 1.5 * Math.sin(i / 17)).toFixed(2) + ',' + Math.max(0, 1000 * Math.sin((i % 144 - 36) / 23)).toFixed(0) + ',' + (i === 40 ? '' : (700 + 350 * Math.sin((i - 70) / 23)).toFixed(0)) + '\n'; }
      DLRApp.takeCsv(t, 'Weather station 4 at Jerrys Plains, mast at 10 m, January 2025 export v3 (checked).csv');
      const e = document.getElementById('loadMode'); e.value = 'file'; e.dispatchEvent(new Event('change', { bubbles: true }));
    } },
    // The same weather every hour, equal to the static one: ties everywhere.
    'all the same': { preset: 'bunbury', set: { source: 'csv', bundle: '2' }, code: () => {
      let t = 'time,air_temp_c,wind_speed_ms,wind_dir_deg,solar_wm2\n';
      for (let i = 0; i < 72; i++) { const d = new Date(Date.UTC(2025, 5, 1) + i * 3600000).toISOString(); t += d.slice(0, 10) + ' ' + d.slice(11, 16) + ',40,0.61,' + (DLRApp.params().lineDeg + 90) + ',1000\n'; }
      DLRApp.takeCsv(t, 'flat.csv');
    } },
    'one row': { preset: 'java', set: { source: 'csv', method: 'cigre' }, code: () => DLRApp.takeCsv('time,air_temp_c,wind_speed_ms\n2025-06-01 12:00,24,0\n', 'one.csv') }
  },
  // The hours the page rated, their weather and their ratings, read here and worked on here.
  take: () => {
    const r = DLRApp.result, p = r.p, M = {};
    p.methods.forEach(m => { M[m] = { dyn: [...r.m[m].dyn], stat: r.m[m].stat, temp: r.m[m].temp ? [...r.m[m].temp] : null }; });
    return { M, main: p.methods[0], t: r.hours.map(h => h.t + p.clock.shift(h.t)), V: r.hours.map(h => h.V * p.windFactor), I: p.loadMode === 'file' ? r.hours.map(h => h.I || 0) : p.loadMode === 'constant' ? r.hours.map(() => p.load) : null, Tmax: p.Tmax };
  },
  facts: d => {
    const a = d.M[d.main], n = a.dyn.length, out = [], A = v => grp(Math.round(v)) + ' A', MON = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    const at = (m, q) => { const s = [...m.dyn].sort((p, r) => p - r), k = q * (n - 1), i = Math.floor(k); return s[i] + ((s[i + 1] ?? s[i]) - s[i]) * (k - i); };
    const near = v => { const u = Math.round(v), q = u >= 1e4 ? 100 : u >= 100 ? 10 : 1; return grp(Math.round(v / q) * q) + ' A'; };
    const clock = i => new Date(d.t[i]).toISOString().slice(11, 16), day = i => { const t = new Date(d.t[i]); return t.getUTCDate() + ' ' + MON[t.getUTCMonth()]; };
    const under = a.dyn.filter(v => v < a.stat).length, low = a.dyn.indexOf(Math.min(...a.dyn)), top = Math.max(...a.dyn), flat = top - a.dyn[low] < 0.5, one = new Set(d.t.map(t => Math.floor(t / 864e5))).size === 1;
    const words = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'], num = k => words[k] || grp(k);
    out.push([1, 'the static rating', 'static rating of ' + A(a.stat)], [5, 'the static rating', 'Static rating ' + A(a.stat)], [5, 'the median', A(at(a, 0.5))]);
    if (n > 1) out.push([5, 'the firm rating', 'Firm rating ' + A(at(a, 0.05))]);
    if (n > 1 && !flat && at(a, 0.05) >= 0.5) out.push([1, 'the median', near(at(a, 0.5))], [1, 'the firm rating', near(at(a, 0.05))]);
    if (a.stat >= 0.5) out.push([5, 'the hours below static', new RegExp('below static ' + grp(under) + ' of ' + grp(n) + '\\b')]);
    if (a.stat >= 0.5 && under > 0 && under < 0.1 * n) out.push([1, 'the hours below static', 'In all but ' + num(under) + ' ']);
    if (a.dyn[low] >= 0.5 && n > 1 && !flat) out.push([1, 'when the line was weakest', (one ? '' : day(low) + ' ') + 'at ' + clock(low)], [1, 'and how weak', near(a.dyn[low])]);
    // The day whose weakest hour is the best of all, from the hours themselves.
    const days = {}; a.dyn.forEach((v, i) => { const k = Math.floor(d.t[i] / 864e5); if (!(k in days) || v < days[k].v) days[k] = { v, i }; });
    const D = Object.values(days); if (D.length > 14 && !flat) { const best = D.reduce((p, q) => q.v > p.v ? q : p), dips = D.filter(q => q.v < a.stat).length;
      out.push([5, 'the best day', new RegExp('best (day )?is ' + day(best.i) + ', which never falls below ' + A(best.v))]); if (dips && dips < D.length) out.push([5, 'the days that dip under static', num(dips) + ' of the ' + D.length + ' days']); }
    const calm = a.dyn.filter((_, i) => d.V[i] < 1), windy = a.dyn.filter((_, i) => d.V[i] >= 6), mean = q => q.reduce((p, r) => p + r, 0) / q.length;
    if (calm.length && windy.length && !flat) out.push([5, 'the mean rating in light wind', A(mean(calm))], [5, 'and in strong wind', A(mean(windy))]);
    if (a.temp) {
      const hot = a.temp.indexOf(Math.max(...a.temp)), over = a.temp.filter(v => v > d.Tmax + 0.05).length, room = a.dyn.map((v, i) => v - d.I[i]), least = room.indexOf(Math.min(...room)), past = room.filter(v => v < 0).length;
      out.push([1, 'the hottest moment', new RegExp('hottest [^.]*at ' + clock(hot) + '[^.]*about ' + grp(Math.round(a.temp[hot])) + ' °C')], [5, 'the hottest conductor', grp(a.temp[hot], 1) + ' °C'], [5, 'the hours over the maximum', new RegExp('over the maximum ' + grp(over) + '\\b')]);
      out.push([5, 'the lowest headroom', (room[least] < 0 ? '−' : '') + A(Math.abs(room[least]))], [5, 'and when', clock(least)]); if (past) out.push([5, 'the hours the load is above the rating', 'above the rating in ' + num(past) + ' ']);
    }
    if (d.M.cigre && d.M.ieee) { const c = d.M.cigre, g = Math.round(100 * (at(c, 0.5) / at(a, 0.5) - 1)); out.push([5, 'the second standard’s static rating', 'CIGRE TB 601 ' + A(c.stat)]); // Where the firm rating and the median differ alike to one decimal, the summary says that decimal for both.
      const r1 = k => (100 * (at(c, k) / at(a, k) - 1)).toFixed(1), one = r1(0.05) === r1(0.5) ? '|' + r1(0.5).replace('-', '').replace('.', '\\.') + '% ' : '';
      if (g && a.stat >= 0.5) out.push([1, 'the second standard’s median against the first', new RegExp('(' + Math.abs(g) + '% ' + one + ')' + (g > 0 ? 'higher' : 'lower'))]); }
    return out;
  }
};
