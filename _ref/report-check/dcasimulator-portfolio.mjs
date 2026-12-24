// What _ref/report-check.mjs needs to know about the Portfolio DCA Simulator's report.
import { grp } from './_lib.mjs';
import base, { PRICES, load, long, pc, p1, figures } from './dcasimulator.mjs';
import { WINDOW } from '../../dcasimulator/guides/scenes.js';

const cache = JSON.parse(PRICES).cache;
const state = (global, portfolios, optimise) => load('dca-portfolio', Object.assign({ activePortfolioId: 1, portfolios: portfolios.map((p, i) => Object.assign({ id: i + 1 }, p)), global: Object.assign({ baseCurrency: 'USD', randomSeed: 42, execTiming: 'next-open', startDate: WINDOW.start, endDate: WINDOW.end }, global) }, optimise ? { optimise } : {}));
const tk = (ticker, weight, trigger) => Object.assign({ type: 'ticker', ticker, name: ticker, weight }, trigger && { trigger }), sim = (name, returnPct, stdPct, weight) => ({ type: 'custom', name, returnPct, stdPct, weight });
const pf = (name, assets, method, rebal, more) => Object.assign({ name, assets: assets.map((a, i) => Object.assign({ id: i + 1 }, a)), topup: { amount: 1000 }, topupSched: { period: 'monthly', daysOfMonth: [1] }, rebal: Object.assign({ method }, rebal) }, more);

// A fixed split of every monthly top-up, worked out from the price list: decided on the close nearest the 1st, bought at the next open.
function again(r) {
  const lists = r.assets.map(a => new Map(cache[a.ticker].dates.map((d, i) => [d, i]))), days = cache[r.assets[0].ticker].dates.filter(d => d >= WINDOW.start && d <= WINDOW.end && lists.every(l => l.has(d))), months = {};
  days.forEach((d, k) => (months[d.slice(0, 7)] = months[d.slice(0, 7)] || []).push(k));
  const buys = Object.values(months).map(g => g.reduce((a, k) => Math.abs(+days[k].slice(8) - 1) < Math.abs(+days[a].slice(8) - 1) ? k : a)).map(k => k + 1).filter(k => k < days.length), all = r.assets.reduce((s, a) => s + a.weight, 0);
  return r.assets.reduce((sum, a, i) => { const P = cache[a.ticker], at = k => lists[i].get(days[k]); return sum + buys.reduce((u, k) => u + r.amount * a.weight / all * (1 - r.fee) / P.opens[at(k)], 0) * P.prices[at(days.length - 1)]; }, 0);
}

export default Object.assign({}, base, {
  tool: 'dcasimulator/portfolio',
  runs: {
    alloc: { preset: 'alloc' }, 'rebal-freq': { preset: 'rebal-freq' }, 'rebal-vs-alloc': { preset: 'rebal-vs-alloc' },
    // What a first visit opens on: two simulated assets, two mixes, two methods.
    first: { code: state({ startDate: '2021-12-23', endDate: '2026-12-23' }, [pf('60/40 Balanced', [sim('Equities', 10, 18, 60), sim('Bonds', 4, 6, 40)], 'towards-weight', {}, { topup: { amount: 5000 } }), pf('80/20 Growth', [sim('Equities', 10, 18, 80), sim('Bonds', 4, 6, 20)], 'constant-weight', { cwTiming: 'at-topup' }, { topup: { amount: 5000 } })]) },
    // One portfolio that keeps its money in cash until a signal comes.
    one: { code: state({}, [pf('Dip buyer', [tk('SPY', 70, { type: 'pct', direction: 'drop', pct: 4, ref: 'top', lookback: 40 }), tk('AAPL', 30, { type: 'tech-rsi', period: 'monthly', eom: false, tech: { rsiOversold: 40 } })], 'rule-trigger', { reserveMode: 'cash' }, { topup: { amount: 800, yearlyIncrease: 5 }, rf: { mode: 'rate', rate: 4 } })]) },
    // A loss, with a gap in the prices, and one asset alone.
    loss: { code: state({}, [pf('Mostly GAPS', [tk('GAPS', 90), tk('FLAT', 10)], 'constant-weight', { cwTiming: 'schedule' }, { rebalSched: { period: 'yearly', dayOfMonth: 1, month: 7 } }), pf('GAPS alone', [tk('GAPS', 100)], 'towards-weight', {})]) },
    // Nothing between them, and nothing earned: the same price every day, no fees.
    tie: { code: state({}, [pf('Alpha', [tk('FLAT', 100)], 'towards-weight', { buyFee: 0, sellFee: 0 }), pf('Beta', [tk('FLAT', 100)], 'constant-allocation', { buyFee: 0, sellFee: 0 })]) },
    // Three weeks and one top-up.
    single: { code: state({ startDate: '2026-09-07', endDate: '2026-09-28', execTiming: 'close' }, [pf('Shares', [tk('SPY', 80), tk('GOVT', 20)], 'constant-allocation', {}), pf('Bonds', [tk('SPY', 20), tk('GOVT', 80)], 'constant-allocation', {})]) },
    // Six portfolios, two currencies, every method, a long name, two of the same name, cash held in a fund.
    many: { code: state({ baseCurrency: 'AUD' }, [pf('My very long portfolio name for the money I put away every single month', [tk('SPY', 40), tk('DHHF.AX', 30), tk('GOVT', 20), sim('Gold', 7, 15, 10)], 'constant-weight', { cwTiming: 'at-topup' }), pf('Twin', [tk('DHHF.AX', 100)], 'towards-weight', {}), pf('Twin', [tk('SPY', 50), tk('DHHF.AX', 50)], 'dynamic-momentum', { lookbackMonths: 6, rankWeights: [80, 20] }),
      pf('Dips', [tk('AAPL', 60, { type: 'tech-ma-cross', period: 'monthly', eom: false, tech: { fastMaLen: 20, slowMaLen: 50 } }), tk('GOVT', 40, { type: 'at-topup' })], 'rule-trigger', { reserveMode: 'cash' }, { rf: { mode: 'ticker', ticker: 'AAA.AX' } }), pf('Fortnightly', [tk('SPY', 60), tk('AAA.AX', 40)], 'constant-allocation', {}, { topup: { amount: 460 }, topupSched: { period: 'fortnightly', weekdays: [2] } }), pf('Quarterly', [tk('SPY', 60), tk('GOVT', 40)], 'towards-weight', {}, { topup: { amount: 3000 }, topupSched: { period: 'quarterly', dayOfMonth: 15, quarterStart: 2 } })]) },
    // In the money of the first month, with top-ups that grow.
    real: { code: state({ adjustInflation: true, inflationCountry: 'auto' }, [pf('Rising', [tk('SPY', 60), tk('GOVT', 40)], 'towards-weight', {}, { topup: { amount: 1000, yearlyIncrease: 4 }, rf: { mode: 'rate', rate: 3 } }), pf('Level', [tk('SPY', 60), tk('GOVT', 40)], 'towards-weight', {}, { topup: { amount: 1080 }, rf: { mode: 'rate', rate: 3 } })]) },
    // Waiting in an asset for a signal, against following the trend.
    rules: { code: state({}, [pf('Bonds until a dip', [tk('SPY', 60, { type: 'pct', direction: 'drop', pct: 3, ref: 'period', period: 'monthly', eom: false }), tk('GOVT', 40)], 'rule-trigger', { reserveMode: 'asset', reserveAssetId: 2 }), pf('Trend', [tk('SPY', 60), tk('GOVT', 40)], 'dynamic-momentum', { lookbackMonths: 6, rankWeights: [100, 0] })]) },
    // One weight, the other asset taking up the rest; then a list and a number.
    sweep: { code: state({}, [pf('Shares and bonds', [tk('SPY', 60), tk('GOVT', 40)], 'constant-weight', { cwTiming: 'at-topup' })], { vars: [{ key: 'weight:1', start: 0, end: 100, steps: 11 }], metric: 'final' }) },
    pair: { code: state({}, [pf('Three funds', [tk('SPY', 50), tk('GOVT', 30), tk('AAPL', 20)], 'constant-weight', { cwTiming: 'schedule' }, { rebalSched: { period: 'quarterly', dayOfMonth: 1, quarterStart: 1 } })], { vars: [{ key: 'rebalSched.period', pick: ['weekly', 'monthly', 'quarterly', 'yearly'] }, { key: 'rebal.buyFee', start: 0, end: 1, steps: 5 }], metric: 'sharpe' }) },
  },
  take: () => {
    const q = __data(), small = r => ({ name: r.name, method: r.set.rebal.method, period: r.set.topupSched.period, amount: +r.set.topup.amount, rise: +r.set.topup.yearlyIncrease || 0, fee: (r.set.rebal.buyFee || 0) / 100, assets: r.assets.map(a => ({ id: a.id, ticker: a.ticker, sim: a.sim, weight: a.weight, end: r.days[r.days.length - 1].assetVals[a.id] })), m: r.m,
      days: r.days.map(d => ({ date: d.date, v: d.total, dep: d.cumTopup, cash: d.cash, fees: d.fees, int: d.interest })) });
    const cells = ToolReport.last.model.sections[4].blocks.filter(b => b.t === 'table').flatMap(b => b.rows.flat());
    return { cells, cur: q.symbol, base: q.base, real: !!q.real, asked: q.asked, exec: q.exec, runs: q.runs.map(small), sweep: q.sweep && { kind: q.sweep.kind, v: q.sweep.v, baseV: q.sweep.baseV } };
  },
  facts: t => {
    if (t.sweep) return base.facts(t);
    const f = t.runs.map(figures), last = t.runs.map(r => r.days[r.days.length - 1]), out = [], small = Math.max(...f.map(q => Math.max(q.final, q.dep))) < 1000, cell = v => t.cells.includes(v) ? /(?:)/ : v, M = v => (v < -0.005 ? '−' : '') + t.cur + grp(Math.abs(v), small ? 2 : 0), r2 = v => +v.toFixed(small ? 2 : 0);
    if (t.runs.length <= 4) f.forEach((q, i) => out.push([5, 'the final value of ' + t.runs[i].name, M(q.final)], [5, 'its ROI', pc(q.roi)], [5, 'its market gain', cell(M(r2(q.final) - r2(q.dep) - r2(last[i].int) + r2(last[i].fees)))]));
    if (t.runs.length <= 3) t.runs.forEach((r, i) => { if (f[i].low) out.push([5, 'the deepest shortfall of ' + r.name, long(f[i].low.date)]); if (r.assets.length > 1) r.assets.forEach(a => out.push([5, 'the share of ' + (a.ticker || a.sim) + ' in ' + r.name, cell(grp(100 * a.end / f[i].final, 1) + '%')])); });
    if (t.runs.length === 1 && f[0].mwr != null) out.push([1, 'the yearly return', p1(Math.abs(f[0].mwr)) + ' a year']);
    if (!t.real && t.exec === 'next-open') t.runs.forEach(r => { if (r.method === 'constant-allocation' && r.period === 'monthly' && !r.rise && t.runs.length <= 4 && r.assets.every(a => cache[a.ticker] && a.ticker !== 'GAPS')) out.push([5, 'the final value of ' + r.name + ' from the price list', cell(M(again(r)))]); });
    const best = f.reduce((a, q) => q.final > a.final ? q : a), deps = f.map(q => q.dep);
    if (f.length === 2 && Math.max(...deps) - Math.min(...deps) < 1 && Math.abs(f[0].final - f[1].final) > 1) out.push([1, 'which came out ahead', '“' + t.runs[f.indexOf(best)].name.slice(0, 20)]);
    return out;
  },
});
