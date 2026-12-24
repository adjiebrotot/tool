/* The DCA Scenario Explorer's report (ToolReport, ../report/): its words,
   tables and figures. script.js hands it the run on the board (reportData);
   what it shares with the Portfolio's report is in report-shared.js. Two
   reports live here: a comparison of plans, and one plan tested at many
   settings (▶ Optimise). */
(function(global){
'use strict';

const WEEKDAY = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const FILL = { close: 'the same day’s close', 'next-open': 'the next trading day’s open', 'next-close': 'the next trading day’s close' };
const MOMENTUM = ['momentum-peak', 'momentum-dip'], TECH = ['tech-ma-cross', 'tech-rsi', 'tech-bollinger', 'tech-macd-cross', 'tech-macd-hist', 'tech-adx'];
const HINDSIGHT = ['monthly-top', 'monthly-bottom', 'weekly-top', 'weekly-bottom'];
const ordinal = n => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
const days = n => (+n === 8 || +n === 11 || +n === 18 || String(n)[0] === '8' ? 'an ' : 'a ') + n + '-day';

/* What a plan does, in words. sig: it waits for a signal, so a period can pass without one. */
function rule(s, t){
  const st = s.style, week = st === 'weekly-day' || st === 'weekly-top' || st === 'weekly-bottom' || ((MOMENTUM.includes(st) || TECH.includes(st)) && s.period === 'weekly'), per = week ? 'week' : 'month', sig = MOMENTUM.includes(st) || TECH.includes(st);
  const eom = MOMENTUM.includes(st) ? !!s.momentumEOM : TECH.includes(st) ? !!s.techEOM : false, pct = +(+(s.momentumPct || 5)).toFixed(2);
  const when = { 'monthly-date': 'on the ' + ordinal(+s.dayOrDate || 1), 'weekly-day': 'every ' + WEEKDAY[(+s.dayOrDate || 1) - 1],
    'monthly-top': 'on the day of the month’s highest close', 'weekly-top': 'on the day of the week’s highest close', 'monthly-bottom': 'on the day of the month’s lowest close', 'weekly-bottom': 'on the day of the week’s lowest close',
    'momentum-dip': 'once the price is ' + pct + '% below the ' + per + '’s first close', 'momentum-peak': 'once the price is ' + pct + '% above the ' + per + '’s first close' }[st] || (TECH.includes(st) ? global.DcaReport.signalWords(st, t) : 'on the 1st');
  return { st, per, sig, eom, when: when + (sig && eom ? ', or at the ' + per + '’s end' : ''), bare: when, hind: HINDSIGHT.includes(st) };
}

function facts(input, R){
  const list = input.sweep ? [input.runs[0], input.sweep.best, input.sweep.worst] : input.runs;
  list.forEach(r => { r.dates = r.days.map(q => q.date); r.v = r.days.map(q => q.equity); r.d = r.days.map(q => q.totalDeposited); r.rule = rule(r.sec, r.tech); });
  input.phrase = sp => PHRASE(sp, input.runs[0]);
  const S = global.DcaReport(input, R, { one: 'plan', many: 'plans' }), F = S.F, assets = [];
  input.runs.forEach(r => {
    const a = r.asset, key = a.ticker || ['sim', a.sim, a.ret, a.std].join('|'); let q = assets.find(x => x.key === key);
    if(!q){ const nm = S.quote(a.sim); q = Object.assign({}, a, { key, label: a.ticker || S.clip(a.sim, 40), say: a.ticker || nm, first: a.ticker ? a.ticker + (a.full && a.full !== a.ticker ? ' (' + S.clip(a.full, 60) + ')' : '') : 'the simulated asset ' + nm, px: r.days.map(x => x.price), color: r.color }); assets.push(q); }
    r.as = q; const yr = +r.sec.yearlyIncrease || 0, amt = +r.sec.amount || 0;
    r.amt = (r.rule.sig && !r.rule.eom ? 'up to ' : '') + F.E(amt) + ' a ' + r.rule.per + (yr ? ' (rising ' + F.rate(yr) + ' a year)' : ''); r.trades = r.buys.length; r.units = r.buys.length ? r.buys[r.buys.length - 1].totalUnits : 0;
    r.why = r.trades ? 'puts in no money' : r.rule.sig && !r.unfilled ? 'made no purchase, because its signal never came' : 'made no purchase'; r.own = r.as.label === r.plain;
  });
  S.assets = assets; S.tk = assets.filter(a => a.ticker); S.sims = assets.filter(a => !a.ticker);
  const one = f => input.runs.every(r => f(r) === f(input.runs[0]));
  S.sameAsset = assets.length === 1; S.sameDeal = one(r => r.amt + '|' + r.rule.when);
  return S;
}

/* A swept setting in words: what it is, and one tested value of it. */
function PHRASE(sp, r){
  const v2 = v => sp.fmt(v), per = r.rule.per, q = {
    amount: { the: 'the amount of each top-up', at: v => 'top-ups of ' + v2(v), short: 'Amount per top-up' }, yearlyIncrease: { the: 'the yearly increase', at: v => +v ? 'top-ups that grow ' + v2(v) + ' a year' : 'top-ups that stay the same' },
    dayOfMonth: { the: 'the day of the month it buys on', at: v => 'a purchase on the ' + ordinal(+v), short: 'Day of month' }, weekday: { the: 'the weekday it buys on', at: v => 'a purchase every ' + v2(v), short: 'Weekday' },
    momentumPct: { the: 'the size of the ' + (r.rule.st === 'momentum-peak' ? 'rise' : 'dip') + ' it waits for', at: v => 'a ' + (r.rule.st === 'momentum-peak' ? 'rise' : 'dip') + ' of ' + v2(v), short: r.rule.st === 'momentum-peak' ? 'Rise' : 'Dip' },
    period: { the: 'how often it can buy', at: v => 'a ' + v2(v).toLowerCase() + ' rule', short: 'Frequency' }, eom: { the: 'whether it buys at the ' + per + '’s end when no signal came', at: v => (v === 'on' ? 'the' : 'no') + ' purchase at the ' + per + '’s end', short: 'Purchase at the ' + per + '’s end' },
    'tech.fastMaType': { at: v => (v === 'ema' ? 'an EMA' : 'an SMA') + ' as the fast average' }, 'tech.slowMaType': { at: v => (v === 'ema' ? 'an EMA' : 'an SMA') + ' as the slow average' }, 'tech.fastMaLen': { the: 'the length of the fast average', at: v => days(v) + ' fast average' }, 'tech.slowMaLen': { the: 'the length of the slow average', at: v => days(v) + ' slow average' },
    'tech.rsiPeriod': { the: 'the length of the RSI', at: v => days(v) + ' RSI' }, 'tech.rsiOversold': { the: 'the RSI level it buys below', at: v => 'an RSI level of ' + v2(v) }, 'tech.bbPeriod': { the: 'the length of the Bollinger band', at: v => days(v) + ' band', short: 'Band length' }, 'tech.bbStd': { the: 'its width in standard deviations', at: v => 'a width of ' + sp.fmt(v).replace('×', '') + (+v === 1 ? ' standard deviation' : ' standard deviations'), short: 'Band width' },
    'tech.macdFast': { the: 'the length of the MACD’s fast average', at: v => days(v) + ' fast average', short: 'MACD fast' }, 'tech.macdSlow': { the: 'the length of the MACD’s slow average', at: v => days(v) + ' slow average', short: 'MACD slow' }, 'tech.macdSignal': { the: 'the length of the MACD’s signal line', at: v => days(v) + ' signal line', short: 'MACD signal' }, 'tech.macdHistThreshold': { the: 'the histogram level it buys above', at: v => 'a histogram level of ' + v2(v), short: 'Histogram level' },
    'tech.bbTrigger': { at: v => 'the trigger “' + v2(v) + '”' }, 'tech.adxPeriod': { the: 'the length of the ADX', at: v => days(v) + ' ADX' }, 'tech.adxThreshold': { the: 'the ADX level it buys above', at: v => 'an ADX level of ' + v2(v) }
  }[sp.key];
  return q && sp.key === 'tech.bbStd' ? Object.assign(q, { say: v => sp.fmt(v).replace('×', '') }) : q;
}

function write(d, input, R){
  const x = facts(input, R), F = x.F, runs = input.runs;
  this.disclaimer = x.disclaimer(x.tk, x.sims); x.sources(d);
  const z = x.sweep;
  d.cover({ title: z ? 'Savings Plan Settings Study' : 'Savings Plan Study',
    subtitle: z ? x.clip(R.cap(z.set.map(s => s.the).join(' and ')), 70) + ', tested on ' + x.assets[0].label : runs.length === 1 ? 'Regular buying of ' + x.assets[0].label + ' over ' + x.long : x.sameAsset ? R.cap(R.count(runs.length)) + ' ways of buying ' + x.assets[0].label + ' over ' + x.long : x.assets.length <= 3 ? R.list(x.assets.map(a => a.label)) + ', bought little by little over ' + x.long : R.cap(R.count(runs.length)) + ' plans for regular buying over ' + x.long,
    of: [z ? 'Plan' : runs.length === 1 ? 'Plan' : 'Plans', x.clip(runs.map(r => r.plain).join(', '), 240)] });
  d.section('Executive Summary'); if(z) z.summary(d, 'The plan ' + runs[0].q + ' puts ' + runs[0].amt + ' into ' + runs[0].as.first + ', ' + runs[0].rule.when + ', from ' + F.date(x.from) + ' to ' + F.date(x.to) + '.', 'No fee and no tax is taken off.'); else summary(d, x, input, R);
  d.section('Methodology'); method(d, x, input, R);
  d.section('Assumptions'); assumptions(d, x, input, R);
  d.section('Input Data'); inputs(d, x, input, R);
  d.section('Results'); if(z) z.report(d, COLS(F), own); else results(d, x, input, R);
}

/* ── 1. The summary ── */
function summary(d, x, input, R){
  const F = x.F, runs = input.runs, N = runs.length, W = R.count, live = x.live, A = x.best, C = x.last, k = live.length, over = 'from ' + F.date(x.from) + ' to ' + F.date(x.to);
  const kind = r => r.as.ticker ? r.as.first.replace(r.as.ticker, '').trim() : '(simulated)';
  const money = input.real ? ' Amounts are in ' + x.moneyOf + '.' : '';
  // Who is choosing, between what, and what the study asks.
  if(N === 1) d.p('A saver puts ' + runs[0].amt + ' into ' + runs[0].as.first + ', ' + runs[0].rule.when + ', ' + over + '.', 'This study works out what that money became, and how far the value fell below it on the way.' + money);
  else d.p(x.sameAsset ? 'A saver wants to build up a holding of ' + x.assets[0].first + ' little by little, and has ' + W(N) + ' ways to do it.' : x.sameDeal ? 'A saver puts away ' + runs[0].amt + ' ' + runs[0].rule.when + ', and has ' + W(N) + ' assets to put it into.' : 'A saver is choosing between ' + W(N) + ' plans for putting money away little by little.',
    N > 3 ? 'They are listed in {tab:plans}.' : x.sameDeal && !x.sameAsset ? (runs.every(r => r.own) ? 'They are ' + R.list(runs.map(r => (r.as.ticker ? r.as.ticker : r.q) + (kind(r) ? ' ' + kind(r) : ''))) + ', and each plan is named after its asset.' : R.list(runs.map(r => r.q + ' buys ' + r.as.first)) + '.')
      : R.list(runs.map(r => r.q + ' puts ' + r.amt + (x.sameAsset ? '' : ' into ' + r.as.first) + ' ' + r.rule.when)) + '.',
    'This study runs ' + (N === 2 ? 'both ' : 'them all ') + over + ', to see which left the saver better off and what the way there was like.' + money);
  d.p.apply(d, x.answer(F.many(A ? A.trades : 0, 'purchase'), 'bought anything'));
  if(x.idle.length) d.p(R.list(x.idle.map(r => r.q + ' ' + r.why)) + '.');
  // The way there, and what a year of it was worth.
  if(k === 1) d.p(x.underWords(live), x.yearWords(), A.m.sharpe != null && A.m.sharpe >= 0 && 'Its Sharpe ratio was ' + F.ratio(A.m.sharpe) + '. That sets what it earned above the risk-free rate of ' + F.rate(input.rf) + ' a year against how much its value swung on the way.');
  else { d.p(x.leadWords(), x.underWords(live)); d.p(x.yearWords(), x.sharpeWords(+input.rf > 0 && 'the risk-free rate of ' + F.rate(input.rf) + ' a year')); }
  const hind = live.filter(r => r.rule.hind);
  d.p.apply(d, x.trust(x.tk, x.sims, ['No fee and no tax is taken off.', hind.length && R.list(hind.map(r => r.q)) + (hind.length === 1 ? ' picks its' : ' pick their') + ' days with hindsight, so ' + (hind.length === 1 ? 'it is a yardstick and not a plan' : 'they are yardsticks and not plans') + ' anyone could follow.', input.left.length && R.list(input.left.map(x.quote)) + (input.left.length === 1 ? ' is' : ' are') + ' left out, for want of prices.', '{sec:Assumptions} gives the rest.']));
}

/* ── 2. How it works ── */
function method(d, x, input, R){
  const F = x.F, runs = input.runs, many = runs.length > 1, z = x.sweep, keys = z ? input.sweep.specs.map(s => s.key) : [];
  d.p((many ? 'Each plan' : 'The plan') + ' puts money into one asset at intervals and holds what it bought to the end. This section follows the money: when it buys, what it gets, and how the result is measured.');
  d.h('When a plan buys');
  const used = [...new Set(runs.map(r => r.rule.st))], has = a => used.some(s => a.includes(s)), T = runs.find(r => r.rule.sig);
  d.p('A decision is made on a day’s close, from the prices up to that close' + (has(HINDSIGHT) ? ' unless the plan works with hindsight' : '') + ', and the order is filled at ' + FILL[input.exec] + '.');
  const item = {
    'monthly-date': 'A fixed day of the month: one purchase a month, decided on the trading day whose date is closest to the day chosen.', 'weekly-day': 'A fixed weekday: one purchase a week, decided on the trading day closest to it in that week.',
    'monthly-top': 'The month’s highest close: one purchase a month, on the day that turns out to have the highest close. It is known only once the month is over.', 'monthly-bottom': 'The month’s lowest close: one purchase a month, on the day that turns out to have the lowest close. It is known only once the month is over.',
    'weekly-top': 'The week’s highest close: one purchase a week, on the day that turns out to have the highest close. It is known only once the week is over.', 'weekly-bottom': 'The week’s lowest close: one purchase a week, on the day that turns out to have the lowest close. It is known only once the week is over.' };
  const fixed = used.filter(s => item[s]); if(fixed.length === 1) d.p(item[fixed[0]]); else d.bullets(fixed.map(s => item[s]));
  const eom = runs.some(r => r.rule.sig && r.rule.eom) || keys.includes('eom'), skip = runs.some(r => r.rule.sig && !r.rule.eom) || keys.includes('eom');
  if(T) d.p('A plan that waits for a signal buys at most once a ' + (!keys.includes('period') && runs.filter(r => r.rule.sig).every(r => r.rule.per === T.rule.per) ? T.rule.per : 'period, a month or a week') + ', on the first day its rule holds.', eom && 'If the rule holds on no day, a plan that is set to do so buys on the period’s last trading day.', skip && (eom ? 'A plan without that fallback skips the period, and its money for it never goes in.' : 'A period in which the rule holds on no day is skipped, and its money never goes in.'));
  if(has(MOMENTUM)){ d.p('The move is measured from the close of the period’s first trading day.', used.includes('momentum-dip') && 'A dip counts once the move is at or below minus the threshold.', used.includes('momentum-peak') && 'A rise counts once the move is at or above the threshold.'); d.math('move'); d.where([['mt', 'move on day t'], ['Ct', 'close on day t'], ['C1', 'close on the period’s first trading day']]); }
  x.signals(d, used.concat(runs.filter(r => r.rule.st === 'tech-bollinger').map(r => r.tech.bbTrigger === 'reclaim' ? 'bb-reclaim' : 'bb-touch')));
  d.h('What a purchase gets');
  d.p('Each top-up is spent whole on the day it is filled, in fractions of a unit where needed. No money waits in cash.'); d.math('units'); d.where([['ui', 'units bought with top-up i'], ['ai', 'money in top-up i'], ['pi', 'price it is filled at']]);
  if(runs.some(r => +r.sec.yearlyIncrease) || keys.includes('yearlyIncrease')){ d.p((many ? 'Where a plan has a yearly increase, its' : 'The') + ' top-up is stepped up once for each full year since the first day.'); d.math('step'); d.where([['at', 'top-up on day t'], ['A', 'amount at the start'], ['g', 'yearly increase'], ['y', 'full years since the first day']]); }
  if(x.sims.length) x.simulated(d, x.sims);
  d.h('Value and return');
  d.p('The holding is worth its units at each day’s close. The return on investment (ROI) is the gain as a share of the money put in, which is the same as the last price over the average price paid, less one. Where days are counted, they are counted from ' + (many ? 'each plan’s' : 'the') + ' first purchase.'); d.math('final'); d.math('roi');
  d.where([['V', 'value at the end'], ['U', 'units held at the end'], ['Pe', 'close on the last day'], ['D', 'money put in'], ['pb', 'average price paid for a unit']]);
  x.rates(d, 'the holding itself'); x.risk(d, 'the yearly rate in {sec:Input Data}'); x.realMethod(d);
  if(many){ d.h('How the plans are ranked'); d.p('Plans that put in the same money, to within 0.5%, are ranked by what they were worth at the end. Where the amounts differ more than that, the larger sum would win by itself, so they are ranked by ROI.', x.live.length > 1 && 'Here the ' + (x.same ? 'first' : 'second') + ' rule applies.'); }
  if(z){ d.h('How the settings are tested'); d.p('The whole plan is run again for ' + (z.two ? 'every pair of the values' : 'every value') + ' in {sec:Input Data}, over the same days and prices, with nothing else changed.', keys.includes('period') && 'The amount follows the frequency, so a year’s money stays the same.', z.two ? 'The combinations are ranked by ' + z.goal + '. If two are equal, the first tested is named.' : 'The results are ranked by ' + z.goal + '. If two are equal, the first tested is named.'); }
}

/* ── 3. What it assumes ── */
function assumptions(d, x, input, R){
  const F = x.F, runs = input.runs, P = R.list;
  d.h('Prices');
  d.bullets([x.sims.length && (x.sims.length === 1 ? 'The price of ' + x.sims[0].say + ' is one random path, not a forecast. Its growth lands above or below the return it was given.' : 'The prices of ' + P(x.sims.map(a => a.say)) + ' are one random path each, not a forecast. Their growth lands above or below the return they were given.')].concat(x.priceNotes(x.tk), x.dayNotes(x.assets.length, input.asked)));
  d.h('Buying');
  const sig = runs.filter(r => r.rule.sig), eom = sig.filter(r => r.rule.eom), skip = sig.filter(r => !r.rule.eom), hind = runs.filter(r => r.rule.hind), prox = runs.filter(r => r.proxied), un = runs.filter(r => r.unfilled);
  d.bullets(['Every order fills in full at ' + FILL[input.exec] + ', however large it is.', 'No fee, spread or tax is taken off.' + (runs.some(r => r.rule.per === 'week') && runs.some(r => r.rule.per === 'month') ? ' That flatters a weekly plan, which trades about four times as often as a monthly one.' : ''),
    x.sweep || !eom.length ? '' : P(eom.map(r => r.q)) + (eom.length === 1 ? ' buys' : ' buy') + ' at the end of ' + (eom.every(r => r.rule.per === eom[0].rule.per) ? 'a ' + eom[0].rule.per : 'a period') + ' that brought no signal.',
    skip.length && P(skip.map(r => r.q)) + (skip.length === 1 ? ' skips' : ' skip') + ' a ' + (skip.every(r => r.rule.per === skip[0].rule.per) ? skip[0].rule.per : 'period') + ' that brings no signal, so less money goes in.',
    hind.length && P(hind.map(r => r.q)) + (hind.length === 1 ? ' picks its day' : ' pick their days') + ' with prices from later in the ' + (hind.every(r => r.rule.per === hind[0].rule.per) ? hind[0].rule.per : 'period') + ', which no one could know at the time.',
    prox.length && 'The data has no opening price for ' + P(prox.map(r => F.many(r.proxied, 'purchase') + ' of ' + r.q)) + ', filled at the previous close instead.', un.length && (un.length === 1 ? 'A purchase' : 'Purchases') + ' decided on the last day by ' + P(un.map(r => r.q)) + (un.length === 1 ? ' is' : ' are') + ' not made, because no later day is in the data.']);
  d.h('Reading the figures');
  d.bullets(x.realNotes().concat([!input.real && 'Amounts are in the money of each date. Inflation is not taken off.', 'The risk-free rate of ' + F.rate(input.rf) + ' a year is used only in the Sharpe and Sortino ratios. No money earns it.',
    x.sweep ? 'The settings are judged on one stretch of prices. A setting that wins by a little may have won by chance.' : x.live.length > 1 && !x.sameAsset && 'The assets are judged on this stretch of prices alone, not on what they own or how safe they are.', input.left.length && P(input.left.map(x.quote)) + (input.left.length === 1 ? ' is' : ' are') + ' not in this study, because the prices could not be loaded.']));
}

/* ── 4. What went in ── */
function inputs(d, x, input, R){
  const F = x.F, runs = input.runs, z = x.sweep;
  d.h('The study');
  d.pairs([['Dates asked for', F.date(input.asked[0]) + ' to ' + F.date(input.asked[1])], ['Currency', input.baseName + ' (' + input.base + ')'], ['Orders filled at', R.cap(FILL[input.exec].replace('the ', ''))], ['Risk-free rate', F.rate(input.rf) + ' a year'], input.real && ['Amounts in', x.moneyOf + ', prices in ' + input.real.area], x.sims.length && ['Seed of the simulated prices', String(input.seed)]]);
  d.h(x.assets.length === 1 ? 'The asset' : 'The assets');
  if(x.tk.length) x.table(d, 'tickers', { caption: x.tk.length === 1 ? 'The asset and where its prices come from' : 'The assets and where their prices come from', cols: [{ head: 'Ticker', left: true }, { head: 'Name', left: true }, { head: 'Priced in', left: true }, { head: 'Source', left: true }], rows: x.tk.map(a => [a.ticker, a.full ? x.clip(a.full, 60) : '–', a.from, a.stooq ? 'Stooq' : 'Yahoo Finance']) });
  if(x.sims.length) d.table('sims', { caption: x.sims.length === 1 ? 'The simulated asset' : 'The simulated assets', cols: [{ head: 'Name', left: true }, { head: 'Return\n(a year)' }, { head: 'Standard deviation\n(a year)' }], rows: x.sims.map(a => [a.label, F.rate(a.ret), F.rate(a.std)]) });
  d.h(runs.length === 1 ? 'The plan' : 'The plans');
  const row = r => [r.plain, r.as.label, R.cap(r.rule.when), F.E(+r.sec.amount || 0) + ' a ' + r.rule.per, F.rate(r.sec.yearlyIncrease)];
  if(runs.length === 1){ const r = runs[0]; d.pairs([['Name', r.plain], ['Asset', r.as.label], ['Buys', R.cap(r.rule.when)], ['Amount', F.E(+r.sec.amount || 0) + ' a ' + r.rule.per], ['Yearly increase of the amount', F.rate(r.sec.yearlyIncrease)]].concat(x.signalRows(r.rule.st, r.tech))); }
  else {
    x.table(d, 'plans', { caption: 'The plans', cols: [{ head: 'Plan', left: true }, { head: 'Asset', left: true }, { head: 'Buys', left: true }, { head: 'Amount' }, { head: 'Yearly\nincrease' }], rows: runs.map(row) });
    const t = runs.filter(r => ['tech-bollinger', 'tech-macd-cross', 'tech-macd-hist'].includes(r.rule.st)); if(t.length) d.bullets(t.map(r => r.plain + ': ' + x.signalRows(r.rule.st, r.tech).map(q => q.join(' ')).join('; ')));
  }
  if(z){ d.h('What was tested'); d.pairs(z.set.map((s, k) => [s.short, R.cap(z.range(k)) + z.every(k)]).concat([['Tested in all', R.group(input.sweep.v.length) + ' ' + z.word], ['Ranked by', R.cap(z.goal)]])); }
}

/* ── 5. What came out ── */
const COLS = F => [{ head: 'Final\nvalue', get: m => F.M(m.final) }, { head: 'Put in', get: m => F.M(m.dep) }, { head: 'ROI', get: m => F.pc(m.roi) }, { head: 'Trades', get: m => String(m.trades) }, { head: 'CAGR\n(TWR)', get: m => F.pc(m.twr) }, { head: 'CAGR\n(MWR)', get: m => F.pc(m.mwr) }, { head: 'Sharpe', get: m => F.ratio(m.sharpe) }, { head: 'Sortino', get: m => F.ratio(m.sortino) }];
const own = r => ({ final: r.final, dep: r.dep, roi: r.dep > 0 ? r.roi : null, trades: r.trades == null ? r.buys.length : r.trades, twr: r.m.cagrTwr, mwr: r.m.cagrMwr, sharpe: r.m.sharpe, sortino: r.m.sortino });
function results(d, x, input, R){
  const F = x.F, runs = input.runs, N = runs.length, live = x.live, A = x.best, cols = COLS(F), D = x.dates;
  if(N === 1) d.metrics([{ label: 'Final value', value: F.M(A.final), sub: 'on ' + F.day(x.to) }, { label: 'Money put in', value: F.M(A.dep), sub: F.many(A.trades, 'purchase') }, { label: A.net < 0 ? 'Loss' : 'Gain', value: F.M(Math.abs(F.diff(A.final, A.dep))), sub: 'ROI ' + F.pc(A.roi) }, A.m.cagrMwr != null && { label: 'Return a year', value: F.pc(A.m.cagrMwr), sub: 'CAGR (MWR)' }].filter(Boolean));
  else if(N <= 4) d.metrics(runs.map(r => ({ label: x.clip(r.plain, 26), value: F.M(r.final), sub: 'ROI ' + F.pc(r.roi) })));
  else d.metrics([{ label: x.same ? 'Highest final value' : 'Final value at the highest ROI', value: F.M(A.final), sub: x.clip(A.plain, 30) }, { label: 'Its return', value: F.pc(A.roi), sub: 'ROI' }, { label: 'Lowest return', value: F.pc(Math.min(...live.map(r => r.roi))), sub: x.clip(live.reduce((p, q) => q.roi < p.roi ? q : p).plain, 30) }]);
  d.h(N === 1 ? 'The result in full' : 'The plans side by side');
  d.p('{tab:sum} gives the figures ' + (N === 1 ? 'of the plan' : 'of each plan') + (input.real ? ', in ' + x.moneyOf : '') + '.');
  const rows = runs.map(r => [r.plain].concat(cols.map(c => c.get(own(r))))), dash = rows.some(r => r.includes('–'));
  x.table(d, 'sum', { caption: N === 1 ? 'The result' : 'The result of each plan', cols: [{ head: 'Plan', left: true }].concat(cols.map(c => ({ head: c.head }))), rows, note: dash ? 'A dash marks a figure with too little behind it, such as a yearly rate on less than 30 days.' : '' });
  // The whole of regular buying in a line: the last price over the average price paid.
  const cost = (live.length > 3 ? [A, x.last] : live).filter(r => r.units > 0), pay = r => F.P(r.dep / r.units), last = r => F.P(r.final / r.units), avg = cost.some(r => r.trades > 1) ? ' on average' : '';
  d.p(cost.length > 1 && x.sameAsset ? (cost.every(r => pay(r) === pay(cost[0])) ? (cost.length === 2 ? 'Both' : 'All of them') + ' paid ' + pay(cost[0]) + ' for a unit' + avg + ', and the last price was ' + last(cost[0]) + '.' : 'What separates them is the price paid for a unit' + avg + ': ' + R.list(cost.map(r => pay(r) + ' in ' + r.q)) + ', against a last price of ' + last(cost[0]) + '.')
    : cost.length > 1 ? cost.map((r, q) => r.q + ' paid ' + pay(r) + ' for a unit' + avg + ', against a last price of ' + last(r) + '.').join(' ') : 'A unit cost ' + pay(cost[0]) + avg + ' and was worth ' + last(cost[0]) + ' at the end. ' + (Math.abs(cost[0].roi) < 0.0005 ? '' : 'The gap between the two is the whole ' + (cost[0].net < 0 ? 'loss' : 'gain') + '.'));
  const g = x.live.length === 1 && A.m.cagrTwr != null && A.m.cagrMwr != null && Math.abs(A.m.cagrTwr - A.m.cagrMwr) > 0.005 ? A : null;
  if(g) d.p('The money’s own yearly rate (' + F.pc(g.m.cagrMwr) + ') is ' + (g.m.cagrMwr > g.m.cagrTwr ? 'above' : 'below') + ' that of the holding (' + F.pc(g.m.cagrTwr) + '). The holding’s rate weighs every day alike, while the money’s own leans on the later days, when more of it was in.');

  d.h('Value over time');
  d.p('{fig:value} shows what ' + (N === 1 ? 'the holding was' : 'each holding was') + ' worth at each day’s close, against the money put in so far.');
  d.fig('value', x.valueFigure(), 'Value of ' + (N === 1 ? 'the holding' : 'each plan') + ' and the money put in');
  const show = live.length <= 3 ? live : [A, x.last];
  if(show.length === 1) d.p(x.peakWords(show[0]).replace(show[0].q, 'The holding'), x.lowWords(show[0])); else d.bullets(show.map(r => x.peakWords(r) + ' ' + x.lowWords(r)));

  d.h(x.assets.length === 1 ? 'The price behind it' : 'The prices behind them');
  d.p('{fig:price} shows the price of ' + (x.assets.length === 1 ? x.assets[0].say : 'each asset, set to 100 on the first day so that they can be compared') + '.');
  d.fig('price', x.priceFigure(x.assets), x.assets.length === 1 ? 'Price of ' + x.assets[0].label : 'Prices of the assets, first day = 100');
  const pw = x.priceWords(x.assets); if(pw.length === 1) d.p(pw[0]); else d.bullets(pw);

  x.yearly(d, [{ head: 'Trades', get: (r, q) => String(r.buys.filter(b => b.date >= D[q.a] && b.date <= D[q.b]).length), total: r => String(r.trades) }]);
}

global.ToolReport.define('dcasimulator', { name: 'DCA Scenario Explorer', advice: 'financial', disclaimer: '', write });
})(window);
