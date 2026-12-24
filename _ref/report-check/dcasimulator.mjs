// What _ref/report-check.mjs needs to know about the DCA Scenario Explorer's report.
import { grp, sum } from './_lib.mjs';
import { CACHE, CACHE_KEY, WINDOW } from '../../dcasimulator/guides/scenes.js';

/* ---- The prices ---- the guide's own snapshot, and two made-up tickers: GAPS (no prices for
   three months of 2023, listed since 2022) and FLAT (the same price every day). */
const cache = JSON.parse(CACHE), spy = cache.cache.SPY;
const made = (tk, keep, price) => { const i = spy.dates.map((_, k) => k).filter(k => keep(spy.dates[k])), v = i.map(k => price(k)); cache.cache[tk] = { dates: i.map(k => spy.dates[k]), prices: v, opens: v.slice(), highs: v.slice(), lows: v.slice(), cachedStart: spy.dates[i[0]], cachedEnd: spy.dates[i[i.length - 1]], coverageStart: '1990-01-01', coverageEnd: '2099-01-01', source: 'yahoo', kind: 'stock' }; };
made('GAPS', d => d >= '2022-03-15' && !(d > '2023-04-10' && d < '2023-07-12'), k => 40 + 15 * Math.sin(k / 90) - k / 90);
made('FLAT', () => true, () => 25);
Object.values(cache.cache).forEach(e => { e.coverageStart = '1990-01-01'; e.coverageEnd = '2099-01-01'; });
export const PRICES = JSON.stringify(cache);

// A whole setup, put in the way a scenario file puts it.
export const load = (app, extra) => new Function('__persist.load(' + JSON.stringify({ __fields: {}, __extra: Object.assign({ app, version: 1 }, extra) }) + ')');
const state = (global, securities, optimise) => load('dca-single', Object.assign({ global: Object.assign({ baseCurrency: 'USD', riskFreeRate: 4, randomSeed: 42, execTiming: 'next-open', startDate: WINDOW.start, endDate: WINDOW.end }, global), securities }, optimise ? { optimise } : {}));
const tk = (ticker, name, more) => Object.assign({ type: 'ticker', ticker, name, amount: 500, style: 'monthly-date', dayOrDate: 1 }, more), sim = (simName, name, returnPct, stdPct, more) => Object.assign({ type: 'custom', simName, name, returnPct, stdPct, amount: 500, style: 'monthly-date', dayOrDate: 1 }, more);

// A first visit without the tour, with the inputs open; the page's own saved state and the report's data kept at hand.
export const before = () => {
  for (const k of ['dca-tour-v5-seen', 'dcapf-tour-v4-seen', 'abt:ctrl:/dcasimulator/', 'abt:ctrl:/dcasimulator/portfolio/']) localStorage.setItem(k, '1');
  let P; Object.defineProperty(window, 'Persist', { configurable: true, get: () => P, set: v => { const init = v.init; v.init = function () { return (window.__persist = init.apply(v, arguments)); }; P = v; } });
  let A; window.ToolReport = {}; Object.defineProperty(window.ToolReport, 'attach', { configurable: true, get: () => A && (o => { window.__data = o.data; return A(o); }), set: v => { A = v; } });
};
export const net = async (page, ctx) => {
  await ctx.addInitScript(([k, v]) => localStorage.setItem(k, v), [CACHE_KEY, PRICES]);
  await ctx.route(/frankfurter|imf\.org|ec\.europa|workers\.dev|yfinance/, r => r.abort()); // the rates and the index shipped with the page stand in
};
export const ready = () => { const b = document.getElementById('simBtn'); return b.getAttribute('aria-busy') === 'false' && !document.body.classList.contains('is-stale') && !!document.querySelector('#summaryGrid .tile'); };

/* ---- The report's figures again, from the tool's daily rows ---- */
export const DAY = 864e5, at = d => Date.parse(d + 'T00:00:00Z');
export const MON = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const long = d => +d.slice(8) + ' ' + MON[+d.slice(5, 7) - 1] + ' ' + d.slice(0, 4);
export const rate = flows => { let lo = -0.99, hi = 5; for (let i = 0; i < 200; i++) { const m = (lo + hi) / 2; if (flows.reduce((s, [t, a]) => s + a * (1 + m) ** -t, 0) > 0) lo = m; else hi = m; } return (lo + hi) / 2; };
export const pc = x => (x < 0 ? '−' : '') + grp(Math.abs(100 * x), 2) + '%', p1 = x => grp(100 * x, 1).replace(/\.0$/, '') + '%';
// The money put in each day, from the money put in so far.
export const flows = r => r.days.map((q, i) => [q.date, q.dep - (i ? r.days[i - 1].dep : 0)]).filter(f => f[1] > 0);
export function figures(r) {
  const D = r.days, last = D[D.length - 1], f = flows(r); if (!f.length) return { final: 0, dep: 0, roi: 0, n: 0 };
  const Y = d => (at(d) - at(f[0][0])) / DAY / 365.25, first = D.findIndex(q => q.v > 0), days = D.slice(first), under = days.filter(q => q.v < q.dep * (1 - 1e-9));
  let g = 1; for (let i = 1; i < days.length; i++) g *= (days[i].v - (days[i].dep - days[i - 1].dep)) / days[i - 1].v;
  const low = under.length ? days.reduce((a, q) => q.v / q.dep < a.v / a.dep ? q : a) : null;
  return { final: last.v, dep: last.dep, roi: last.v / last.dep - 1, n: f.length, twr: Y(last.date) >= 30 / 365.25 ? g ** (1 / Y(last.date)) - 1 : null, mwr: Y(last.date) >= 30 / 365.25 ? rate(f.map(q => [Y(q[0]), -q[1]]).concat([[Y(last.date), last.v]])) : null,
    under: under.length / days.length, low, peak: D.reduce((a, q) => q.v > a.v ? q : a) };
}
// Fixed-day plans on real prices, worked out from the price list itself: decided on the close, filled at the next open.
function again(s) {
  const P = cache.cache[s.ticker], days = P.dates.map((d, i) => [d, i]).filter(q => q[0] >= WINDOW.start && q[0] <= WINDOW.end), groups = {};
  days.forEach((q, k) => { const t = at(q[0]), key = s.style === 'weekly-day' ? Math.floor((t / DAY + 3) / 7) : q[0].slice(0, 7); (groups[key] = groups[key] || []).push(k); });
  const pos = k => s.style === 'weekly-day' ? (new Date(at(days[k][0])).getUTCDay() || 7) : +days[k][0].slice(8), units = sum(Object.values(groups).map(g => g.reduce((a, k) => Math.abs(pos(k) - s.dayOrDate) < Math.abs(pos(a) - s.dayOrDate) ? k : a)).filter(k => k + 1 < days.length).map(k => s.amount / P.opens[days[k + 1][1]]));
  return units * P.prices[days[days.length - 1][1]];
}

export default {
  run: 'simBtn', before, net, ready,
  go: () => { const b = document.getElementById('simBtn'); if (!b.disabled) b.click(); },
  cites: { real: ['Consumer Price Index'], single: ['Yahoo', 'Consumer Price|Frankfurter'] },
  engine: /bisection|Chart\.js|browser|algorithm|software|worker/i,
  move: { id: 'endDate', to: '2026-06-30' },
  open: k => { for (const [id, v] of [['startDate', '2021-10-01'], ['endDate', '2026-09-30']]) { const e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event('change', { bubbles: true })); } document.querySelector('.quick-start-btn[data-preset="' + k + '"]').click(); },
  runs: {
    'monthly-weekly': { preset: 'monthly-weekly' }, 'equity-mmf': { preset: 'equity-mmf' }, 'stock-etf': { preset: 'stock-etf' },
    // What a first visit opens on: two simulated assets.
    first: { code: state({ startDate: '2021-12-23', endDate: '2026-12-23' }, [sim('S&P500', 'S&P500', 10, 18), sim('Risk-Free 5%', 'Risk-Free 5%', 5, 0.5)]) },
    // One plan, waiting for a signal that seldom comes, and nothing to fall back on.
    one: { code: state({}, [tk('AAPL', 'Dip buyer', { style: 'momentum-dip', momentumPct: 8, momentumEOM: false, yearlyIncrease: 5 })]) },
    // A loss, on an asset with a gap in its prices, listed after the start.
    loss: { code: state({}, [tk('GAPS', 'Shrinking fund'), tk('GAPS', 'Shrinking fund, weekly', { amount: 115.38, style: 'weekly-day', dayOrDate: 3 })]) },
    // Nothing between them, and nothing earned: the same price every day.
    tie: { code: state({ riskFreeRate: 0 }, [tk('FLAT', 'Alpha'), tk('FLAT', 'Beta', { dayOrDate: 15 })]) },
    // Three weeks: one purchase each, too short for a yearly rate.
    single: { code: state({ startDate: '2026-09-07', endDate: '2026-09-28', execTiming: 'close' }, [tk('SPY', 'SPY'), tk('AAPL', 'AAPL', { dayOrDate: 10 })]) },
    // Six plans, two currencies, signals and hindsight, a long name, two of the same name, one that never buys.
    many: { code: state({ baseCurrency: 'AUD', riskFreeRate: 3.5 }, [tk('SPY', 'My very long plan name for buying the S&P 500 whenever it looks cheap', { style: 'tech-rsi', techEOM: true }), tk('DHHF.AX', 'Shares'), tk('DHHF.AX', 'Shares', { style: 'weekly-bottom', amount: 115 }), tk('AAPL', 'apple crossover', { style: 'tech-ma-cross', tech: { fastMaLen: 20, slowMaLen: 50 }, techEOM: false }), tk('AAA.AX', 'Cash', { amount: 900 }), tk('SPY', 'Never', { style: 'tech-rsi', tech: { rsiOversold: 1 }, techEOM: false })]) },
    // In the money of the first month, with purchases that grow.
    real: { code: state({ adjustInflation: true, inflationCountry: 'auto' }, [tk('SPY', 'Growing', { yearlyIncrease: 4 }), tk('SPY', 'Level', { amount: 540 })]) },
    // One setting, a list and a pair.
    sweep: { code: state({}, [tk('SPY', 'SPY dip', { style: 'momentum-dip', momentumPct: 5 })], { scenario: 0, vars: [{ key: 'momentumPct', start: 1, end: 10, steps: 10 }], metric: 'final' }) },
    // The amount does not change the return: nothing moves.
    flat: { code: state({}, [tk('SPY', 'SPY')], { scenario: 0, vars: [{ key: 'amount', start: 100, end: 1000, steps: 10 }], metric: 'roi' }) },
    weekday: { code: state({}, [tk('AAPL', 'Weekly Apple', { style: 'weekly-day', amount: 120 })], { scenario: 0, vars: [{ key: 'weekday', pick: [1, 2, 3, 4, 5] }], metric: 'mwr' }) },
    pair: { code: state({}, [sim('Growth fund', 'Growth fund', 9, 22), tk('AAPL', 'Bands', { style: 'tech-bollinger', techEOM: false })], { scenario: 1, vars: [{ key: 'tech.bbPeriod', start: 10, end: 40, steps: 7 }, { key: 'tech.bbStd', start: 1, end: 3, steps: 5 }], metric: 'roi' }) },
  },
  take: () => {
    const q = __data(), small = r => ({ name: r.name, style: r.sec.style, ticker: r.asset.ticker, amount: r.sec.amount, dayOrDate: r.sec.dayOrDate, yearlyIncrease: r.sec.yearlyIncrease, trades: r.buys.length, m: r.m, days: r.days.map(d => ({ date: d.date, v: d.equity, dep: d.totalDeposited })) });
    return { cur: q.symbol, base: q.base, real: !!q.real, asked: q.asked, exec: q.exec, runs: q.runs.map(small), sweep: q.sweep && { kind: q.sweep.kind, v: q.sweep.v, baseV: q.sweep.baseV } };
  },
  facts: t => {
    const out = [], M = v => (v < 0 ? '−' : '') + t.cur + grp(Math.abs(v), Math.max(...t.runs.map(r => figures(r).final)) < 1000 ? 2 : 0);
    if (t.sweep) {
      const v = t.sweep.v.filter(x => x != null), say = x => t.sweep.kind === 'money' ? M(x) : t.sweep.kind === 'pct' ? pc(x) : x.toFixed(2);
      if (Math.max(...v) - Math.min(...v) < 1e-9) return [[5, 'the one result', 'at every setting ' + say(v[0])]];
      return [[5, 'the best result', 'Best tested ' + say(Math.max(...v))], [5, 'the worst result', 'Worst tested ' + say(Math.min(...v))]].concat(t.sweep.baseV == null || t.sweep.baseV === Math.max(...v) || t.sweep.baseV === Math.min(...v) ? [] : [[5, 'the result as entered', 'As entered ' + say(t.sweep.baseV)]]);
    }
    const f = t.runs.map(figures), live = f.filter(q => q.dep > 0);
    if (t.runs.length <= 4) f.forEach((q, i) => out.push([5, 'the final value of ' + t.runs[i].name, M(q.final)], [5, 'its ROI', pc(q.roi)]));
    if (t.runs.length <= 3) t.runs.forEach((r, i) => { if (f[i].low) out.push([5, 'the deepest shortfall of ' + r.name, long(f[i].low.date)]); });
    if (t.runs.length === 1 && f[0].mwr != null) out.push([1, 'the yearly return', p1(Math.abs(f[0].mwr)) + ' a year']);
    // The prices themselves, for a fixed day on real prices in their own currency.
    if (!t.real && t.exec === 'next-open') t.runs.forEach((r, i) => { const s = cache.cache[r.ticker]; if (s && r.ticker !== 'GAPS' && /^(monthly-date|weekly-day)$/.test(r.style) && !r.yearlyIncrease && (t.base === 'USD') === !/\.AX$/.test(r.ticker) && t.runs.every(q => /\.AX$/.test(q.ticker) === /\.AX$/.test(r.ticker))) out.push([5, 'the final value of ' + r.name + ' from the price list', M(again(r))]); });
    const best = live.reduce((a, q) => q.final > a.final ? q : a), deps = live.map(q => q.dep);
    if (live.length === 2 && Math.max(...deps) - Math.min(...deps) < 1 && Math.abs(live[0].final - live[1].final) > 1) out.push([1, 'which came out ahead', '“' + t.runs[f.indexOf(best)].name.slice(0, 20)]);
    return out;
  },
};
