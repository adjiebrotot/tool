// What _ref/report-check.mjs needs to know about the Financial Freedom Calculator's report.
import { grp } from './_lib.mjs';

const goal = v => { const e = document.querySelector('input[name="ffmode"][value="' + v + '"]'); e.checked = true; e.dispatchEvent(new Event('change', { bubbles: true })); };

const ticker = then => `(async () => { const dates = [], prices = [];
  for (let k = 0, t = Date.UTC(2006, 0, 2), p = 100; k < 5000; k++, t += 864e5) { dates.push(new Date(t).toISOString().slice(0, 10)); prices.push(p *= 1.00035 + 0.009 * Math.sin(k * 12.9898)); }
  Object.assign(SharedPriceCache, { ensure: async () => {}, covers: () => true, slice: () => ({ dates, prices, source: 'yahoo' }) });
  document.getElementById('ticker').value = 'SPY'; document.getElementById('fetchTickerBtn').click(); await new Promise(r => setTimeout(r, 300)); ${then} })()`;

export default {
  run: 'simBtn',
  ready: () => !!(window.__FF && window.__FF.last) && !document.body.classList.contains('is-stale') && document.getElementById('simBtn').disabled,
  before: () => { localStorage.setItem('abt:ctrl:/financialfreedom/', '1'); localStorage.setItem('ff-tour-v6-seen', '1'); },
  cites: { moderate: 0, 'measured from a ticker': ['SPY'], 'measured, then typed over': 0 },
  engine: /Chart\.js|Kaas|comonotonic|browser|Quick Start|click|slider|Simulate|GitHub/i,
  move: { id: 'savings', to: '31000' },
  runs: {
    moderate: { preset: 'moderate' }, frugal: { preset: 'frugal' }, geoarbitrage: { preset: 'geoarbitrage' },
    fatfire: { preset: 'fatfire' }, legacy: { preset: 'legacy' }, latestart: { preset: 'latestart' },
    never: { preset: 'moderate', set: { savings: '0', assets: '0' } },
    // Already free, then stopping today, shown in each year's money.
    'free today, nominal': { preset: 'moderate', set: { assets: '5000000', showReal: false, ageRetire: '32' } },
    // Die Rich below inflation: no pot of any size.
    'no finite pot': { preset: 'fatfire', set: { inflation: '12' } },
    // A pension larger than the spending, and no volatility.
    'pension covers all': { preset: 'latestart', set: { pensionAmount: '90000', std: '0', ageNow: '67' } },
    // Stops too early and runs out; cautious line, nominal money.
    'runs out, 90% line': { preset: 'moderate', set: { ageRetire: '36', chance: '90', showReal: false } },
    'never stops': { preset: 'moderate', set: { ageRetire: '90' } },
    'legacy missed': { preset: 'legacy', set: { ageRetire: '42' } },
    'long names, large money, part year': { preset: 'legacy', set: { currency: 'Rp', ageNow: '33.5' }, code: () => {
      const q = document.querySelectorAll('#stageRows .stage-name'); q[0].value = 'The first child, from birth to the end of the second year at home'; q[0].dispatchEvent(new Event('input', { bubbles: true }));
      [['expense', '840,000,000'], ['savings', '1,800,000,000'], ['assets', '1,800,000,000'], ['legacy', '9,000,000,000']].forEach(([id, v]) => { const e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); }); } },
    'nothing spent': { preset: 'moderate', set: { expense: '0', savings: '0', assets: '0' } },
    // A return measured from a price series, which the report cites until the return is typed over.
    'measured from a ticker': { preset: 'moderate', code: ticker('') },
    'measured, then typed over': { preset: 'moderate', code: ticker(`const e = document.getElementById('ret'); e.value = '6.2'; e.dispatchEvent(new Event('input', { bubbles: true }));`) }
  },
  open: k => window.__FF.applyQuickStart(k),
  go: () => { document.getElementById('simBtn').click(); },
  take: () => {
    const r = window.__FF.last, P = r.P;
    // The draws of every month, as the pot's own solver would see them, for a pot worked backwards here.
    const n = Math.max(Math.round((Math.max(P.ageDie, 120) - P.ageNow) * 12), 0), draw = [];
    for (let t = 0; t <= n; t++) draw.push(window.__FF.drawAt(P, P.ageNow + t / 12));
    return { now: P.ageNow, die: P.ageDie, stop: P.ageRetire, rm: P.rm, inf: P.inflation, mode: P.mode, legacy: P.legacy, real: r.ui.showReal, draw, acc: Array.from(r.acc), det: Array.from(r.det), sr: r.successAtPlan,
      chanceAt: r.P.sigma > 0, sym: window.SharedCurrency.toSymbol(r.ui.currency) };
  },
  facts: d => {
    const out = [], money = v => d.sym + grp(Math.round(Math.abs(v)));
    const y2 = (v, y) => d.real ? v : v * Math.pow(1 + d.inf, y);
    // The pot from age a: walked back from the end, never below nothing.
    const horizon = d.mode === 'rich' ? Math.max(120, d.die) : d.die;
    const pot = from => {
      const n = Math.round((horizon - d.now) * 12) - from; if (n <= 0) return d.mode === 'legacy' ? d.legacy : 0;
      let W;
      if (d.mode === 'rich') { const net = d.draw[from + n]; if (net <= 0) W = 0; else if (d.rm <= 0) return Infinity; else W = net * (1 + d.rm) / d.rm; }
      else W = d.mode === 'legacy' ? d.legacy : 0;
      for (let t = from + n - 1; t >= from; t--) W = Math.max(0, W / (1 + d.rm) + d.draw[t]);
      return W;
    };
    let free = null;
    for (let t = 0; t < Math.round((d.die - d.now) * 12); t++) if (d.acc[t] >= pot(t) - 1e-6) { free = t; break; }
    const age = a => { let w = Math.floor(a + 1e-9), m = Math.round((a - w) * 12); if (m >= 12) { w++; m = 0; } return w + (m ? ' and ' + m + (m === 1 ? ' month' : ' months') : ''); };
    if (free === null) out.push([1, 'never free', /does not|no pot/i], [5, 'no freedom age', 'Freedom age Not reached']);
    else if (free === 0) out.push([1, 'free today', 'optional already'], [5, 'freedom age today', 'Freedom age ' + age(d.now)]);
    else out.push([1, 'the freedom age', 'optional at age ' + age(d.now + free / 12)], [5, 'the freedom age', 'two lines meet at age ' + age(d.now + free / 12)]);
    const left = d.det[d.det.length - 1], out0 = d.det.findIndex(v => v < -0.5);
    const lv = y2(left, Math.round(d.die - d.now));
    if (out0 >= 0) out.push([5, 'when it runs out', 'money runs out at age ' + age(d.now + out0 / 12)]);
    const bal = []; const Y = Math.max(1, Math.round(Math.round((d.die - d.now) * 12) / 12));
    for (let y = 0; y <= Y; y++) bal.push(y2(d.det[Math.min(y * 12, d.det.length - 1)], y));
    const k = bal.indexOf(Math.max(...bal));
    if (bal[k] > 0.5) out.push([5, 'the peak balance', k === Y ? /highest at the end/ : k === 0 ? /highest today/ : new RegExp('highest at age ' + age(d.now + k) + ',')]);
    const retired = Math.round((d.stop - d.now) * 12) < d.det.length - 1, need = pot(Math.max(0, Math.round((d.stop - d.now) * 12)));
    if (d.chanceAt && retired && isFinite(need) && need > 0.5) out.push([5, 'the chance', 'Chance it works ' + (d.sr > 0.995 ? 'Over 99%' : d.sr < 0.005 ? 'Under 1%' : Math.round(100 * d.sr) + '%')]);
    else out.push([5, 'what is left', 'Left at ' + age(d.die)]);
    return out;
  }
};
