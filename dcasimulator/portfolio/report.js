/* The Portfolio DCA Simulator's report (ToolReport, ../../report/): its words,
   tables and figures. script.js hands it the run on the board (reportData);
   what it shares with the DCA Scenario Explorer's report is in
   ../report-shared.js. Two reports live here: a comparison of portfolios, and
   one portfolio tested at many settings (▶ Optimise). */
(function(global){
'use strict';

const WEEKDAY = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'], MONTH = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const QUARTER = { 1: 'January, April, July and October', 2: 'February, May, August and November', 3: 'March, June, September and December' };
const FILL = { close: 'the same day’s close', 'next-open': 'the next trading day’s open', 'next-close': 'the next trading day’s close' };
const NAME = { 'towards-weight': 'Towards Weight', 'constant-weight': 'Constant Weight', 'constant-allocation': 'Constant Allocation', 'dynamic-momentum': 'Trend Following', 'rule-trigger': 'Rule-Based Triggers' };
const ordinal = n => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
const days = n => (+n === 8 || +n === 11 || +n === 18 || String(n)[0] === '8' ? 'an ' : 'a ') + n + '-day';
const PER = { weekly: 'week', fortnightly: 'fortnight', monthly: 'month', quarterly: 'quarter', yearly: 'year' };

/* The days a schedule names. on: "on the 1st", every: "every month", many: more than one a period. */
function schedule(s, R){
  const wd = [...(s.weekdays || [1])].sort((a, b) => a - b).map(v => WEEKDAY[v - 1]), dom = [...(s.daysOfMonth || [1])].sort((a, b) => a - b).map(ordinal), one = 'the ' + ordinal(+s.dayOfMonth || 1);
  const on = { weekly: (wd.length > 1 ? 'every ' : 'on ') + R.list(wd), fortnightly: wd.length > 1 ? 'on the ' + R.list(wd) + ' of every second week' : 'on ' + wd[0], monthly: 'on ' + R.list(dom.map(d => 'the ' + d)), quarterly: 'on ' + one + ' of ' + (QUARTER[s.quarterStart] || QUARTER[1]), yearly: 'on ' + (+s.dayOfMonth || 1) + ' ' + MONTH[(+s.month || 1) - 1] }[s.period];
  return { per: PER[s.period], on, every: 'every ' + PER[s.period], many: s.period === 'monthly' ? dom.length > 1 : s.period === 'weekly' || s.period === 'fortnightly' ? wd.length > 1 : false };
}

function facts(input, R){
  const list = input.sweep ? [input.runs[0], input.sweep.best, input.sweep.worst] : input.runs, first = input.runs[0];
  list.forEach(r => { r.dates = r.days.map(q => q.date); r.v = r.days.map(q => q.total); r.d = r.days.map(q => q.cumTopup); });
  const assets = [], find = (a, px) => {
    const key = a.ticker || ['sim', a.sim, a.ret, a.std].join('|'); let q = assets.find(x => x.key === key);
    if(!q){ const slot = assets.length; q = Object.assign({}, a, { key, px: px || a.px, color: () => input.slot(slot) }); assets.push(q); }
    return q;
  };
  list.forEach(r => { r.hold = r.assets.map(a => ({ as: find(a), weight: a.weight, id: a.id, t: a.trigger })); });
  // A bar is a trading day: say so wherever a tested lookback is written.
  if(input.sweep) input.sweep.specs = input.sweep.specs.map(sp => { const q = Object.create(sp); q.fmt = v => sp.fmt(v).replace(/ bar(s?)$/, ' day$1'); return q; });
  input.phrase = sp => PHRASE(sp, first, R);
  const S = global.DcaReport(input, R, { one: 'portfolio', many: 'portfolios', move: 'top-up', thing: 'portfolio' }), F = S.F;
  assets.forEach(q => { const nm = S.quote(q.sim); q.label = q.ticker || S.clip(q.sim, 40); q.say = q.ticker || nm; q.first = q.ticker ? q.ticker + (q.full && q.full !== q.ticker ? ' (' + S.clip(q.full, 60) + ')' : '') : nm + ' (simulated)'; });
  const total = a => R.sum(a) || 1;
  list.forEach(r => {
    const s = r.set, m = r.kind = s.rebal.method, T = schedule(s.topupSched, R), B = schedule(s.rebalSched, R), yr = +s.topup.yearlyIncrease || 0, sum = total(r.hold.map(h => h.weight));
    r.top = T; r.reb = B; r.sched = m === 'constant-weight' && s.rebal.cwTiming === 'schedule'; r.held = m === 'rule-trigger' && s.rebal.reserveMode === 'asset' ? r.hold.find(h => h.id === s.rebal.reserveAssetId) : null;
    r.hold.forEach(h => { h.w = h.weight / sum; h.end = r.days[r.days.length - 1].assetVals[h.id] || 0; });
    r.buy = +s.rebal.buyFee || 0; r.sell = m === 'constant-weight' || r.held ? +s.rebal.sellFee || 0 : 0; r.sells = m === 'constant-weight' || !!r.held;
    r.put = F.E(+s.topup.amount || 0) + (T.many ? '' : ' a ' + T.per) + (yr ? ' (rising ' + F.rate(yr) + ' a year)' : '') + ' ' + T.on + (T.many && T.per === 'month' ? ' of every month' : '');
    r.tops = r.d.filter((v, i) => v > (i ? r.d[i - 1] : 0) + 1e-9).length;
    r.fees = r.days[r.days.length - 1].fees; r.int = r.days[r.days.length - 1].interest; r.mktShown = F.diff(r.final, r.dep) - F.diff(r.int, 0) + F.diff(r.fees, 0); // so a row of the table adds up as printed
    r.rate = r.rf ? null : +s.rf.rate || 0;
    r.idleCash = R.sum(r.days.map(q => q.total > 0 ? q.cash / q.total : 0).slice(r.first)) / (r.days.length - r.first); r.cashEnd = r.final > 0 ? r.days[r.days.length - 1].cash / r.final : 0;
    r.fixed = m !== 'dynamic-momentum'; r.ranks = (s.rebal.rankWeights && s.rebal.rankWeights.length ? s.rebal.rankWeights : r.hold.map(() => 100 / r.hold.length)).slice(0, r.hold.length);
  });
  S.assets = assets; S.rfs = []; list.forEach(r => { if(r.rf && !S.rfs.some(q => q.ticker === r.rf.ticker)) S.rfs.push(r.rf); });
  S.tk = assets.filter(a => a.ticker); S.sims = assets.filter(a => !a.ticker); S.allTk = S.tk.concat(S.rfs.filter(q => !S.tk.some(a => a.ticker === q.ticker)));
  // How a portfolio is put together and run, in words.
  const met = new Set(); S.name = q => met.has(q.key) ? q.say : (met.add(q.key), q.first);
  S.mix = (r, name) => R.list(r.hold.map(h => F.rate(h.weight) + ' ' + (name || (q => q.say))(h.as)));
  S.names = (r, name) => R.list(r.hold.map(h => (name || (q => q.say))(h.as)));
  // A portfolio of one asset has nothing to weigh up: whatever its method, all of it goes there.
  S.plain = r => r.hold.length === 1 && r.kind !== 'rule-trigger' && !r.sched;
  S.how = r => { if(S.plain(r)) return 'puts every top-up straight into ' + r.hold[0].as.say; const back = 'is brought back to that ' + (r.sched ? r.reb.every : 'at every top-up') + ' by buying and selling'; return { 'towards-weight': 'sends each top-up to what is below its target and never sells', 'constant-weight': back, 'constant-allocation': 'never rebalances what it holds',
    'dynamic-momentum': r.ranks[0] >= 99.995 ? 'puts each top-up into whichever has risen the most over the last ' + F.many(+r.set.rebal.lookbackMonths || 6, 'month') : 'splits each top-up by how much each has risen over the last ' + F.many(+r.set.rebal.lookbackMonths || 6, 'month') + ', ' + R.list(r.ranks.slice(0, 4).map((w, i) => F.rate(w) + ' to the ' + (i ? ordinal(i + 1).replace('2nd', 'second').replace('3rd', 'third').replace('4th', 'fourth') : 'first'))),
    'rule-trigger': 'keeps its top-ups in ' + (r.held ? r.held.as.say : 'cash') + ' until an asset’s own signal comes' }[r.kind]; };
  S.what = (r, name) => S.plain(r) ? 'puts every top-up straight into ' + (name || (q => q.say))(r.hold[0].as) : r.kind === 'constant-allocation' ? 'splits each top-up into ' + S.mix(r, name) + ', and ' + S.how(r) : r.kind === 'dynamic-momentum' ? 'holds ' + S.names(r, name) + ' and ' + S.how(r) : 'aims at ' + S.mix(r, name) + (r.kind === 'constant-weight' ? ', and ' : r.kind === 'rule-trigger' ? ', but ' : ', ') + S.how(r);
  const one = f => input.runs.every(r => f(r) === f(first)); S.one = one;
  S.samePut = one(r => r.put); S.sameHow = one(r => S.how(r).replace(/^is brought/, r.sched ? 's' : 't')); S.sameAssets = one(r => r.hold.map(h => h.as.key).sort().join('|')); S.sameMix = S.sameAssets && input.runs.every(r => r.fixed) && one(r => r.hold.map(h => h.as.key + ':' + h.weight).sort().join('|'));
  S.feeWords = r => r.buy || r.sell ? (r.sells ? (r.buy === r.sell ? F.rate(r.buy) + ' of each purchase and sale' : F.rate(r.buy) + ' of each purchase and ' + F.rate(r.sell) + ' of each sale') : F.rate(r.buy) + ' of each purchase') : 'none';
  S.cashWords = r => r.rf ? 'follows the price of ' + r.rf.ticker : r.rate ? 'earns ' + F.rate(r.rate) + ' a year' : 'earns nothing';
  S.taken = (input.runs.some(r => r.fees > 0.005) || (input.sweep && input.sweep.specs.some(s => /Fee$/.test(s.key))) ? 'Trading fees are taken off, tax is not.' : 'No fee and no tax is taken off.');
  return S;
}

/* A swept setting in words: what it is, and one tested value of it. */
function PHRASE(sp, r, R){
  const v2 = v => sp.fmt(v), num = v => +v, of = id => { const h = r.hold.find(q => q.id === id); return h ? (h.as.ticker || '“' + h.as.sim + '”') : ''; }, name = h => h;
  let m = /^(topup|rebal)Sched\.(\w+)$/.exec(sp.key);
  if(m){
    const top = m[1] === 'topup', does = top ? 'it tops up' : 'it rebalances', a = top ? 'top-ups' : 'rebalancing', A = top ? 'Top-up ' : 'Rebalance ';
    return { period: { the: 'how often ' + does, fmt: v => v2(v).toLowerCase(), at: v => (top ? '' : 'a ') + v2(v).toLowerCase() + (top ? ' top-ups' : ' rebalance'), short: A + 'period' }, dom: { the: 'the day of the month ' + does + ' on', at: v => a + ' on the ' + ordinal(num(v)), short: A + 'day' }, weekday: { the: 'the weekday ' + does + ' on', at: v => a + ' on a ' + WEEKDAY[num(v) - 1], short: A + 'weekday' },
      parity: { the: 'the week of each two ' + does + ' in', at: v => a + ' in the ' + (num(v) ? 'second' : 'first') + ' week', short: A + 'week' }, quarterStart: { the: 'the months ' + does + ' in', at: v => a + ' in ' + QUARTER[num(v)], short: A + 'months' }, month: { the: 'the month ' + does + ' in', at: v => a + ' in ' + MONTH[num(v) - 1], short: A + 'month' } }[m[2]];
  }
  if((m = /^weight:(\d+)$/.exec(sp.key))) return { the: 'the target share of ' + of(+m[1]), at: v => v2(v) + ' in ' + of(+m[1]), short: of(+m[1]).replace(/[“”]/g, '') + ' share' };
  if((m = /^rank:(\d+)$/.exec(sp.key))) return { the: 'the share of each top-up for rank ' + (+m[1] + 1), at: v => v2(v) + ' to rank ' + (+m[1] + 1), short: 'Rank ' + (+m[1] + 1) + ' share' };
  if((m = /^trig:(\d+):(\w+)$/.exec(sp.key))){
    const n = of(+m[1]), h = r.hold.find(q => q.id === +m[1]), up = h && h.t.direction === 'rise', on = ' for ' + n, move = up ? 'rise' : 'fall';
    return { pct: { the: 'the ' + move + ' in ' + n + ' it waits for', at: v => 'a ' + move + ' of ' + v2(v) + ' in ' + n, short: (up ? 'Rise' : 'Fall') + ' in ' + n.replace(/[“”]/g, '') }, lookback: { the: 'the number of days the ' + move + ' in ' + n + ' is measured over', at: v => days(num(v)) + ' lookback' + on, short: 'Lookback' }, from: { the: 'where the ' + move + ' in ' + n + ' is measured from', at: v => 'the ' + v2(v).toLowerCase().replace('open', 'opening') + ' as the start' + on, short: 'Measured from' }, freq: { the: 'how often a signal for ' + n + ' can come', at: v => 'a ' + v2(v).toLowerCase() + ' signal' + on, short: 'Frequency' },
      rsiPeriod: { the: 'the length of the RSI' + on, at: v => days(v) + ' RSI' + on, short: 'RSI length' }, rsiOversold: { the: 'the RSI level it buys ' + n + ' below', at: v => 'an RSI level of ' + v2(v) + on, short: 'RSI level' }, fastMaLen: { the: 'the length of the fast average' + on, at: v => days(v) + ' fast average' + on, short: 'Fast average' }, slowMaLen: { the: 'the length of the slow average' + on, at: v => days(v) + ' slow average' + on, short: 'Slow average' },
      bbPeriod: { the: 'the length of the Bollinger band' + on, at: v => days(v) + ' band' + on, short: 'Band length' }, bbStd: { the: 'the width of the Bollinger band' + on, at: v => 'a width of ' + v2(v).replace('×', '') + (num(v) === 1 ? ' standard deviation' : ' standard deviations') + on, short: 'Band width' }, macdFast: { the: 'the length of the MACD’s fast average' + on, at: v => days(v) + ' fast average' + on, short: 'MACD fast' }, macdSlow: { the: 'the length of the MACD’s slow average' + on, at: v => days(v) + ' slow average' + on, short: 'MACD slow' }, macdSignal: { the: 'the length of the MACD’s signal line' + on, at: v => days(v) + ' signal line' + on, short: 'MACD signal' },
      adxPeriod: { the: 'the length of the ADX' + on, at: v => days(v) + ' ADX' + on, short: 'ADX length' }, adxThreshold: { the: 'the ADX level it buys ' + n + ' above', at: v => 'an ADX level of ' + v2(v) + on, short: 'ADX level' } }[m[2]];
  }
  return { 'topup.amount': { the: 'the amount of each top-up', at: v => 'top-ups of ' + v2(v), short: 'Amount per top-up' }, 'topup.yearlyIncrease': { the: 'the yearly increase', at: v => num(v) ? 'top-ups that grow ' + v2(v) + ' a year' : 'top-ups that stay the same', short: 'Yearly increase' }, 'rf.rate': { the: 'the rate its cash earns', at: v => v2(v) + ' a year on its cash', short: 'Rate on cash' },
    'rebal.buyFee': { the: 'the fee on a purchase', at: v => 'a buying fee of ' + v2(v), short: 'Buying fee' }, 'rebal.sellFee': { the: 'the fee on a sale', at: v => 'a selling fee of ' + v2(v), short: 'Selling fee' }, 'rebal.lookbackMonths': { the: 'the period it ranks assets over', at: v => 'a lookback of ' + v2(v), short: 'Lookback' } }[sp.key];
}
// What else moves with a tested setting: who takes up the weight a share gives or takes, or the amount of a top-up.
function slackWords(x, input, R){
  const z = input.sweep, k = z.specs.findIndex(s => s.group); if(z.specs.some(s => s.key === 'topupSched.period')) return 'The amount of a top-up follows how often it comes, so a year’s money stays the same.'; if(k < 0) return '';
  const g = z.specs[k].group, r = input.runs[0], sw = z.specs.filter(s => s.group === g).map(s => s.member), all = r.hold.map((h, i) => ({ m: g === 'weight' ? h.id : i, n: g === 'weight' ? h.as.say : 'rank ' + (i + 1) }));
  const sl = z.slack[k], named = sl == null || sl === 'even' ? null : all.find(q => q.m === +sl), pool = named ? [named] : all.filter(q => !sw.includes(q.m));
  return pool.length === 1 ? 'Whatever weight that leaves goes to ' + pool[0].n + '.' : 'Whatever weight that leaves is shared evenly among the other ' + R.count(pool.length) + '.';
}

function write(d, input, R){
  const x = facts(input, R), F = x.F, runs = input.runs, z = x.sweep, N = runs.length, A = R.list(x.assets.map(a => a.label));
  this.disclaimer = x.disclaimer(x.allTk, x.sims); x.sources(d);
  d.cover({ title: z ? 'Portfolio Settings Study' : 'Portfolio Study',
    subtitle: z ? (t => x.clip(t.length <= 62 ? t : R.cap(z.set.map((s, i) => i ? s.short.replace(/^[A-Z](?=[a-z])/, c => c.toLowerCase()) : s.short).join(' and ')), 62) + (t.length < 40 ? ', tested over ' + x.long : ''))(R.cap(z.set.map(s => s.the).join(' and '))) : (N === 1 ? 'Regular saving into ' + (x.assets.length <= 3 ? A : R.count(x.assets.length) + ' assets') : x.sameAssets && x.assets.length <= 3 ? R.cap(R.count(N)) + ' ways to hold ' + A : R.cap(R.count(N)) + ' portfolios for regular saving') + ' over ' + x.long,
    of: [z || N === 1 ? 'Portfolio' : 'Portfolios', x.clip(runs.map(r => r.plain).join(', '), 240)] });
  d.section('Executive Summary');
  if(z) z.summary(d, 'The portfolio ' + runs[0].q + ' takes in ' + runs[0].put + ', from ' + F.date(x.from) + ' to ' + F.date(x.to) + '. It ' + x.what(runs[0], x.name) + '.', x.taken, slackWords(x, input, R)); else summary(d, x, input, R);
  d.section('Methodology'); method(d, x, input, R);
  d.section('Assumptions'); assumptions(d, x, input, R);
  d.section('Input Data'); inputs(d, x, input, R);
  d.section('Results'); if(z) z.report(d, SWEPT(F), sweptOwn, 'Combinations whose weights cannot add up to 100% were not run.'); else results(d, x, input, R);
}

/* ── 1. The summary ── */
function summary(d, x, input, R){
  const F = x.F, runs = input.runs, N = runs.length, W = R.count, live = x.live, A = x.best, C = x.last, over = 'from ' + F.date(x.from) + ' to ' + F.date(x.to), money = input.real ? ' Amounts are in ' + x.moneyOf + '.' : '';
  const each = f => runs.map(r => r.q + ' ' + f(r)), both = N === 2 ? 'Both ' : 'All of them ', few = x.assets.length <= 3;
  if(N === 1){ const r = runs[0]; d.p('A saver puts ' + r.put + ' into the portfolio ' + r.q + ', ' + over + '.', 'It ' + x.what(r, x.name) + '.', 'This study works out what that money became, and how far the value fell below it on the way.' + money); }
  else {
    const all = few && x.sameAssets ? R.list(x.assets.map(a => x.name(a))) : '', same = x.sameMix && x.sameHow, flows = same && !x.samePut, mix = few && runs[0].hold.length === 1 ? x.name(runs[0].hold[0].as) : '', start = x.samePut ? 'A saver puts away ' + runs[0].put : 'A saver is choosing between ' + W(N) + ' portfolios for putting money away little by little';
    d.p(flows ? 'A saver has ' + W(N) + ' ways to pay into ' + (mix || 'a portfolio of ' + x.mix(runs[0], x.name)) + '.' : !x.samePut ? start + '.' : same ? start + ' into ' + (mix || 'a portfolio of ' + x.mix(runs[0], x.name)) + '.' : x.sameMix ? start + ' for a portfolio of ' + x.mix(runs[0], x.name) + ', and has ' + W(N) + ' ways to run it.' : start + ', and has ' + W(N) + (all ? ' portfolios of ' + all : ' portfolios') + ' to put it into.',
      N > 3 ? 'They are listed in {tab:pf}.' : flows ? R.list(each(r => 'takes in ' + r.put)) + '. ' + (N === 2 ? 'Either way' : 'In each') + ', the portfolio ' + x.how(runs[0]) + '.' : same ? (x.one(r => x.feeWords(r) + x.cashWords(r)) ? R.list(runs.map(r => r.q)) + ' are set up the same way: ' + (N === 2 ? 'each ' : 'each of them ') + x.how(runs[0]) + '.' : (N === 2 ? 'Either way' : 'In each') + ', it ' + x.how(runs[0]) + '. ' + each(r => 'pays ' + (x.feeWords(r) === 'none' ? 'no fees' : 'fees of ' + x.feeWords(r)) + ', and its cash ' + x.cashWords(r)).join('. ') + '.') : x.sameMix && x.samePut && runs.every(r => r.kind === 'constant-weight') ? R.list(runs.map((r, i) => r.q + (i ? ' ' : ' is brought back to that mix ') + (r.sched ? r.reb.every : 'at every top-up'))) + ', by buying and selling.'
        : x.sameMix && x.samePut ? each(r => r.kind === 'constant-allocation' ? 'splits each top-up that way and ' + x.how(r) : x.how(r).replace('to that', 'to that mix')).join(', and ') + '.'
        : x.sameHow && runs.every(r => r.fixed && r.kind !== 'constant-allocation') ? R.list(each(r => 'aims at ' + x.mix(r, x.name) + (x.samePut ? '' : ' with ' + r.put))) + '. ' + (N === 2 ? 'Either way' : 'In each case') + ', the portfolio ' + x.how(runs[0]) + '.'
        : each(r => (x.samePut ? '' : 'takes in ' + r.put + '. It ') + x.what(r, x.name)).join('. ') + '.',
      'This study runs ' + (N === 2 ? 'both ' : 'them all ') + over + ', to see which left the saver better off and what the way there was like.' + money);
  }
  d.p.apply(d, x.answer(F.many(A.tops, 'top-up'), 'put in any money'));
  // The way there, and what a year of it was worth.
  const rate = x.one(r => r.rf ? r.rf.ticker : r.rate) ? (runs[0].rf ? 'the return on ' + runs[0].rf.ticker : runs[0].rate ? 'the risk-free rate of ' + F.rate(runs[0].rate) + ' a year' : '') : '';
  if(N === 1) d.p(x.underWords(live), x.yearWords(), A.m.sharpe != null && A.m.sharpe >= 0 && 'Its Sharpe ratio was ' + F.ratio(A.m.sharpe) + '. That sets what it earned' + (rate ? ' above ' + rate : '') + ' against how much its value swung on the way.');
  else { d.p(x.leadWords(), x.underWords(live)); d.p(x.yearWords(), x.one(r => r.rf ? r.rf.ticker : r.rate) && x.sharpeWords(rate)); }
  // What each was left holding, and what it cost to run.
  d.p(driftWords(x, input, R), costWords(x, input, R), cashWords(x, input, R));
  d.p.apply(d, x.trust(x.tk, x.sims, [x.taken, input.left.length && R.list(input.left.map(x.quote)) + (input.left.length === 1 ? ' is' : ' are') + ' left out, for want of prices.', '{sec:Assumptions} gives the rest.']));
}
// The asset whose share at the end tells the portfolios apart the most.
function driftWords(x, input, R){
  const F = x.F, live = x.live, sh = (r, h) => r.final > 0 ? h.end / r.final : 0;
  if(live.length === 1){
    const r = live[0]; if(!r.fixed) return ''; const h = r.hold[R.argmax(r.hold.map(q => Math.abs(sh(r, q) - q.w)))], gap = sh(r, h) - h.w;
    return Math.abs(gap) < 0.02 ? '' : 'By the end ' + F.share(sh(r, h)) + ' of it was in ' + h.as.say + ', against a target of ' + F.rate(+(100 * h.w).toFixed(1)) + '.';
  }
  if(!x.sameMix || x.sameHow) return '';
  let top = null; x.assets.forEach(a => { const s = live.map(r => { const h = r.hold.find(q => q.as === a); return h ? sh(r, h) : 0; }), hi = R.argmax(s), lo = R.argmin(s); if(!top || s[hi] - s[lo] > top.gap) top = { a, s, hi, lo, gap: s[hi] - s[lo] }; });
  return top.gap < 0.03 ? '' : 'By the end ' + top.a.say + ' made up ' + F.share(top.s[top.hi]) + ' of ' + live[top.hi].q + ' and ' + F.share(top.s[top.lo]) + ' of ' + live[top.lo].q + '.';
}
function costWords(x, input, R){
  const F = x.F, live = x.live, paid = live.filter(r => r.fees >= 0.5), f = live.map(r => r.fees), v = live.map(r => r.final); if(!paid.length) return '';
  // Only where they are felt: a hundredth of the money, or a tenth of what separates the portfolios.
  if(!live.some(r => r.fees >= 0.01 * r.dep) && !(live.length > 1 && x.same && Math.max(...f) - Math.min(...f) > 0.1 * (Math.max(...v) - Math.min(...v)))) return '';
  if(live.length === 1) return 'Fees took ' + F.M(live[0].fees) + ' on the way.';
  if(live.length <= 3) return 'Fees took ' + R.list(paid.map(r => F.M(r.fees) + ' from ' + r.q)) + (paid.length < live.length ? ' and nothing from ' + R.list(live.filter(r => !paid.includes(r)).map(r => r.q)) : '') + '.';
  const a = paid[R.argmax(paid.map(r => r.fees))]; return 'Fees took the most from ' + a.q + ', ' + F.M(a.fees) + '.';
}
function cashWords(x, input, R){
  const F = x.F, live = x.live, big = live.filter(r => r.idleCash >= 0.02).sort((a, b) => b.idleCash - a.idleCash), int = big.length && big[0].int >= 0.5; if(!big.length) return '';
  const a = big[0], earn = int ? ', earning ' + F.M(a.int) + ' in interest' : '', b = live.length === 2 && live.find(r => r !== a);
  return 'On an average day ' + F.share(a.idleCash) + ' of ' + (live.length === 1 ? 'it' : a.q) + ' was waiting in cash' + (b ? b.idleCash < 0.005 ? ', and almost none of ' + b.q : ', against ' + F.share(b.idleCash) + ' of ' + b.q : '') + (int ? b ? '. It earned ' + F.M(a.int) + ' in interest' : earn : '') + '.';
}

/* ── 2. How it works ── */
function method(d, x, input, R){
  const F = x.F, runs = input.runs, many = runs.length > 1, z = x.sweep, keys = z ? input.sweep.specs.map(s => s.key) : [], used = [...new Set(runs.map(r => r.kind))], has = m => used.includes(m), P = R.list, whose = m => many && !used.every(q => q === m) ? P(runs.filter(r => r.kind === m).map(r => r.q)) : '';
  const cw = runs.filter(r => r.kind === 'constant-weight'), rule = runs.filter(r => r.kind === 'rule-trigger'), by = (a, b, m) => whose(m) ? a + ' (' + whose(m) + ')' : a;
  d.p((many ? 'Each portfolio' : 'The portfolio') + ' is cash plus units of each asset. A top-up lands in cash, and the method decides how cash becomes units. This section follows the money: when it comes in, what it buys, and how the result is measured.');
  d.h('When money comes in');
  d.p('A schedule names a day, and the top-up falls on the trading day closest to it. Every decision is made on a day’s close, from the prices up to that close, and filled at ' + FILL[input.exec] + '. The top-up arrives with the fill.');
  if(runs.some(r => +r.set.topup.yearlyIncrease) || keys.includes('topup.yearlyIncrease')){ d.p((many ? 'Where a portfolio has a yearly increase, its' : 'The') + ' top-up is stepped up once for each full year since the first day.'); d.math('step'); d.where([['at', 'top-up on day t'], ['A', 'amount at the start'], ['g', 'yearly increase'], ['y', 'full years since the first day']]); }
  d.h('How money becomes units');
  const short = has('towards-weight') || has('constant-weight') || has('rule-trigger');
  if(short){
    d.p('A target weight is a share of the whole portfolio, cash included. What an asset is short of its target is worked out first, and the cash is shared out in proportion to those shortfalls. If the cash does not cover them all, each gets the same fraction.');
    d.math('short'); d.math('buy'); d.where([['W', 'value of the portfolio, cash included'], ['wk', 'target weight of asset k'], ['uk', 'units of asset k held'], ['pk', 'price the order fills at'], ['sk', 'shortfall of asset k'], ['bk', 'money spent on asset k'], ['C', 'cash in hand']]);
  }
  if(has('towards-weight')) d.p(by('Towards Weight', '', 'towards-weight') + ' does this at every top-up and never sells. An asset above its target stays there until the others catch up.');
  if(cw.length){
    const top = cw.filter(r => !r.sched), sch = cw.filter(r => r.sched);
    d.p(by('Constant Weight', '', 'constant-weight') + ' also sells. At a rebalance it sells whatever is above its target, then buys the shortfalls with the proceeds and the cash.', top.length && (sch.length ? 'In ' + P(top.map(r => r.q)) + ' that' : 'That') + ' happens at every top-up.', sch.length && (keys.includes('rebalSched.period') ? 'How often that happens is one of the things tested, and between rebalances' : top.length || sch.length > 1 ? P(sch.map(r => r.q + ' rebalances ' + r.reb.every)) + ', and until then' : 'Here that happens ' + sch[0].reb.every + ', and until then') + ' the top-ups wait in cash.');
    d.math('sell'); d.where([['xk', 'value of asset k that is sold']]);
  }
  if(has('constant-allocation')){ d.p(by('Constant Allocation', '', 'constant-allocation') + ' reads the weights as shares of each top-up, not of the portfolio. It buys that split every time and never rebalances, so what it holds drifts with the prices.'); d.math('split'); d.where([['bk', 'money spent on asset k'], ['wk', 'weight of asset k in the split'], ['C', 'cash in hand, the top-up']]); }
  if(has('dynamic-momentum')){ d.p(by('Trend Following', '', 'dynamic-momentum') + ' ranks the assets at each top-up by how much they have risen over the lookback, counted as 21 trading days a month. The first rank gets the first share of the top-up, the second rank the second, and so on. It never sells. Until there is a full lookback behind it, the rise since the first day is used.'); d.math('rank'); d.where([['mk', 'rise of asset k over the lookback'], ['Pk', 'close of asset k on day t'], ['L', 'lookback in trading days']]); }
  if(rule.length){
    const t = rule.flatMap(r => r.hold.filter(h => h !== r.held).map(h => h.t)), type = [...new Set(t.map(q => q.type || 'pct'))], ref = q => q.ref === 'top' || q.ref === 'bottom' ? q.ref : 'period', pct = t.filter(q => (q.type || 'pct') === 'pct'), cal = pct.some(q => ref(q) === 'period'), roll = pct.some(q => ref(q) !== 'period');
    d.p(by('Rule-Based Triggers', '', 'rule-trigger') + ' keeps each top-up in a reserve, which is ' + (rule.every(r => !r.held) ? 'cash' : rule.every(r => r.held) ? 'one of the assets' : 'cash or one of the assets') + '. When the signal of an asset comes, money moves from the reserve into that asset until it reaches its target.', type.includes('at-topup') && 'An asset set to invest at each top-up has no signal to wait for.');
    if(cal || type.some(q => /^tech/.test(q))) d.p('A signal counts once a period, a month or a week, on the first day it holds.', t.some(q => q.eom && ref(q) === 'period' && q.type !== 'at-topup') && 'Where {sec:Input Data} says so, a period without a signal buys on its last trading day.');
    if(cal){ d.p('A price move is measured from the close of the period’s first trading day.'); d.math('move'); d.where([['mt', 'move on day t'], ['Ct', 'close on day t'], ['C1', 'close on the period’s first trading day']]); }
    if(roll) d.p('A move from a previous top or bottom is measured from the highest or lowest close of the days in its lookback, the day itself left out. It can count on many days in a row, for as long as the move holds.');
    x.signals(d, type.concat(t.filter(q => q.type === 'tech-bollinger').map(q => (q.tech || {}).bbTrigger === 'reclaim' ? 'bb-reclaim' : 'bb-touch')));
  }
  d.h('Fees and waiting cash');
  const f = runs.some(r => r.buy || r.sell) || keys.some(k => /Fee$/.test(k)), i = runs.some(r => r.rf || r.rate) || keys.includes('rf.rate');
  d.p(f ? 'A fee is a share of the money traded. It comes out of what a purchase gets' + (runs.some(r => r.sells) ? ' and out of what a sale brings.' : '.') : 'No fee is charged here, so a purchase gets its full worth of units.'); d.math(runs.some(r => r.sells) ? 'units2' : 'units'); d.where([['bk', 'money spent on asset k'], ['fb', 'fee on a purchase'], runs.some(r => r.sells) && ['fse', 'fee on a sale'], ['duk', 'units bought'], ['pk', 'price the order fills at']]);
  if(i){ d.p('Cash that waits to be invested earns interest every trading day.' + (runs.some(r => r.rf) ? ' Where it is held in a fund, it follows the price of that fund.' : '')); d.math(runs.every(r => r.rf) ? 'cashTk' : 'cash'); d.where([['Ct2', 'cash at the close of day t'], runs.every(r => r.rf) ? ['Qt', 'price of the fund on day t'] : ['r', 'risk-free rate a year']]); } else d.p('Cash that waits to be invested earns nothing here.');
  if(x.sims.length) x.simulated(d, x.sims);
  d.h('Value and return');
  d.p('The portfolio is worth its cash and its units at each day’s close. What it ends with is the money put in, plus what the market added, plus interest, less fees. The return on investment (ROI) is the gain as a share of the money put in.'); d.math('value'); d.math('roi');
  d.where([['V', 'value at the end'], ['D', 'money put in']]);
  x.rates(d, 'the portfolio itself'); x.risk(d, (many ? 'each portfolio’s own' : 'the') + ' rate on cash in {sec:Input Data}'); x.realMethod(d);
  if(many){ d.h('How the portfolios are ranked'); d.p('Portfolios that put in the same money, to within 0.5%, are ranked by what they were worth at the end. Where the amounts differ more than that, the larger sum would win by itself, so they are ranked by ROI.', x.live.length > 1 && 'Here the ' + (x.same ? 'first' : 'second') + ' rule applies.'); }
  if(z){ d.h('How the settings are tested'); d.p('The whole portfolio is run again for ' + (z.two ? 'every pair of the values' : 'every value') + ' in {sec:Input Data}, over the same days and prices.', slackWords(x, input, R) || 'Nothing else is changed.', 'The ' + (z.two ? 'combinations' : 'results') + ' are ranked by ' + z.goal + '. If two are equal, the first tested is named.'); }
}

/* ── 3. What it assumes ── */
function assumptions(d, x, input, R){
  const F = x.F, runs = input.runs, P = R.list, N = runs.length, group = f => { const m = []; runs.forEach(r => { const k = f(r), q = m.find(a => a.k === k); if(q) q.r.push(r); else m.push({ k, r: [r] }); }); return m; }, who = g => N === 1 || g.r.length === N ? '' : P(g.r.map(r => r.q));
  d.h('Prices');
  d.bullets([x.sims.length && (x.sims.length === 1 ? 'The price of ' + x.sims[0].say + ' is one random path, not a forecast. Its growth lands above or below the return it was given.' : 'The prices of ' + P(x.sims.map(a => a.say)) + ' are one random path each, not a forecast. Their growth lands above or below the return they were given, and they move without regard to each other.')].concat(x.priceNotes(x.allTk), x.dayNotes(x.assets.length + x.rfs.length, input.asked)));
  d.h('Trading and cash');
  const keys = x.sweep ? input.sweep.specs.map(s => s.key) : [], bf = keys.includes('rebal.buyFee'), sf = keys.includes('rebal.sellFee'), tested = w => w + ' is tested at the values in {sec:Input Data}.';
  const fees = bf || sf ? [bf ? tested('The fee on a purchase') : 'The fee on a purchase is ' + F.rate(runs[0].buy) + '.'].concat(runs[0].sells ? [sf ? tested('The fee on a sale') : 'The fee on a sale is ' + F.rate(runs[0].sell) + '.'] : [])
    : group(x.feeWords).map(g => (who(g) ? 'In ' + who(g) + ' the' : 'The') + ' fee is ' + g.k + '.').map(t => t.replace('the fee is none', 'no fee is charged').replace('The fee is none', 'No fee is charged'));
  const prox = runs.filter(r => r.proxied), un = runs.filter(r => r.unfilled), miss = runs.filter(r => r.missing.length), sells = runs.filter(r => r.sells);
  d.bullets(['Every order fills in full at ' + FILL[input.exec] + ', however large it is, in fractions of a unit where needed.']
    .concat(fees,
      [sells.length ? 'No tax is taken off, not even on what is sold at a gain. ' + (N === 1 || sells.length === N ? 'Selling to rebalance looks cheaper here than it is.' : 'That flatters ' + P(sells.map(r => r.q)) + ', which ' + (sells.length === 1 ? 'sells' : 'sell') + ' on the way.') : 'No tax is taken off.'],
      keys.includes('rf.rate') ? [tested('The rate the cash earns')] : group(r => r.rf ? 'follows the price of ' + r.rf.ticker : r.rate ? 'earns ' + F.rate(r.rate) + ' a year on every trading day' : 'earns nothing').map(g => 'Cash ' + (who(g) ? 'in ' + who(g) + ' ' : '') + g.k + '.'),
      [runs.some(r => r.kind === 'dynamic-momentum') && 'Assets are ranked on past prices alone. The rank says what has risen, not what will.', prox.length && 'The data has no opening price for ' + P(prox.map(r => F.many(r.proxied, 'trade') + ' of ' + r.q)) + ', filled at the previous close instead.', un.length && (un.length === 1 ? 'A decision' : 'Decisions') + ' taken on the last day by ' + P(un.map(r => r.q)) + (un.length === 1 ? ' is' : ' are') + ' not carried out, because no later day is in the data.',
        miss.length && P(miss.map(r => P(r.missing.map(x.quote)) + ' in ' + r.q)) + ' could not be priced, so that money ' + (miss.some(r => r.fixed) ? 'goes to the other assets.' : 'is shared among the rest.')]));
  d.h('Reading the figures');
  d.bullets(x.realNotes().concat([!input.real && 'Amounts are in the money of each date. Inflation is not taken off.', 'The Sharpe and Sortino ratios measure ' + (x.one(r => r.rf ? r.rf.ticker : r.rate) ? (N === 1 ? 'the portfolio' : 'every portfolio') + ' against what its cash earns' + (runs[0].rf || runs[0].rate ? '.' : ', which is nothing here.') : 'each portfolio against what its own cash earns, so they do not all use the same rate.'),
    x.sweep ? 'The settings are judged on one stretch of prices. A setting that wins by a little may have won by chance.' : N > 1 && 'The portfolios are judged on this stretch of prices alone. Which one does best depends on which assets rose in it.', input.left.length && P(input.left.map(x.quote)) + (input.left.length === 1 ? ' is' : ' are') + ' not in this study, because the prices could not be loaded.']));
}

/* ── 4. What went in ── */
function signal(x, h, R){
  const t = h.t, type = t.type || 'pct', per = t.period === 'weekly' ? 'week' : 'month', roll = type === 'pct' && (t.ref === 'top' || t.ref === 'bottom'), F = x.F, tech = t.tech || {};
  if(type === 'at-topup') return 'At every top-up';
  const when = type === 'pct' ? 'once the price is ' + F.rate(t.pct == null ? 10 : t.pct) + (t.direction === 'rise' ? ' above ' : ' below ') + (roll ? 'the ' + (t.ref === 'top' ? 'highest' : 'lowest') + ' close of the ' + (parseInt(t.lookback, 10) >= 1 ? parseInt(t.lookback, 10) : 60) + ' days before' : 'the ' + per + '’s first close') : global.DcaReport.signalWords(type, tech);
  return R.cap(when) + (roll ? '' : ', at most once a ' + per + (t.eom ? ', or at the ' + per + '’s end' : ''));
}
function inputs(d, x, input, R){
  const months = r => { const n = +r.set.rebal.lookbackMonths || 6; return n + (n === 1 ? ' month' : ' months'); }, F = x.F, runs = input.runs, z = x.sweep, N = runs.length, rule = runs.filter(r => r.kind === 'rule-trigger'), rebal = r => r.kind !== 'constant-weight' ? 'Never' : r.sched ? R.cap(r.reb.every.replace('every', 'each')) + ', ' + r.reb.on : 'At every top-up';
  d.h('The study');
  d.pairs([['Dates asked for', F.date(input.asked[0]) + ' to ' + F.date(input.asked[1])], ['Currency', input.baseName + ' (' + input.base + ')'], ['Orders filled at', R.cap(FILL[input.exec].replace('the ', ''))], input.real && ['Amounts in', x.moneyOf + ', prices in ' + input.real.area], x.sims.length && ['Seed of the simulated prices', String(input.seed)]]);
  d.h(x.assets.length === 1 ? 'The asset' : 'The assets');
  if(x.allTk.length) x.table(d, 'tickers', { caption: x.allTk.length === 1 ? 'The asset and where its prices come from' : 'The assets and where their prices come from', cols: [{ head: 'Ticker', left: true }, { head: 'Name', left: true }, { head: 'Priced in', left: true }, { head: 'Source', left: true }], rows: x.allTk.map(a => [a.ticker + (x.tk.some(q => q.ticker === a.ticker) ? '' : ' (for cash)'), a.full ? x.clip(a.full, 60) : '–', a.from, a.stooq ? 'Stooq' : 'Yahoo Finance']) });
  if(x.sims.length) d.table('sims', { caption: x.sims.length === 1 ? 'The simulated asset' : 'The simulated assets', cols: [{ head: 'Name', left: true }, { head: 'Return\n(a year)' }, { head: 'Standard deviation\n(a year)' }], rows: x.sims.map(a => [a.label, F.rate(a.ret), F.rate(a.std)]) });
  d.h(N === 1 ? 'The portfolio' : 'The portfolios');
  const cash = r => R.cap(x.cashWords(r).replace(/^earns nothing$/, '0% a year').replace(/^earns /, '')), fee = r => r.sells ? F.rate(r.buy) + ', ' + F.rate(r.sell) : F.rate(r.buy);
  if(N === 1){ const r = runs[0]; d.pairs([['Name', r.plain], ['Top-up', F.E(+r.set.topup.amount || 0) + ' ' + (r.top.many ? '' : 'a ' + r.top.per + ' ') + r.top.on], ['Yearly increase of the top-up', F.rate(+r.set.topup.yearlyIncrease || 0)], ['Method', NAME[r.kind]], ['Rebalanced', rebal(r)], r.kind === 'dynamic-momentum' && ['Lookback', months(r)], r.kind === 'rule-trigger' && ['Reserve', r.held ? r.held.as.label : 'Cash'], ['Fee on a purchase', F.rate(r.buy)], r.sells && ['Fee on a sale', F.rate(r.sell)], ['Cash', R.cap(x.cashWords(r))]]); }
  else x.table(d, 'pf', { caption: 'The portfolios', cols: [{ head: 'Portfolio', left: true }, { head: 'Top-up', left: true }, { head: 'Yearly\nincrease' }, { head: 'Method', left: true }, { head: 'Rebalanced', left: true }, { head: 'Fees\n(buy, sell)' }, { head: 'Cash earns', left: true }], rows: runs.map(r => [r.plain, F.E(+r.set.topup.amount || 0) + ' ' + (r.top.many ? '' : 'a ' + r.top.per + ' ') + r.top.on, F.rate(+r.set.topup.yearlyIncrease || 0), NAME[r.kind], rebal(r), fee(r), cash(r)]) });
  const fix = runs.filter(r => r.fixed), dyn = runs.filter(r => !r.fixed);
  if(fix.length) x.table(d, 'weights', { caption: 'Target weights', cols: [{ head: 'Asset', left: true }].concat(fix.length <= 4 ? fix.map(r => ({ head: x.head(r.plain, 18) })) : [{ head: 'Weights', left: true }]), rows: fix.length <= 4 ? x.assets.filter(a => fix.some(r => r.hold.some(h => h.as === a))).map(a => [a.label].concat(fix.map(r => { const h = r.hold.find(q => q.as === a); return h ? F.rate(h.weight) : '–'; }))) : fix.map(r => [r.plain, x.mix(r)]) });
  if(dyn.length) x.table(d, 'ranks', { caption: 'Share of each top-up by rank', cols: [{ head: 'Portfolio', left: true }, { head: 'Assets ranked', left: true }, { head: 'Lookback', left: true }, { head: 'First rank to last', left: true }], rows: dyn.map(r => [r.plain, x.names(r).replace(/[“”]/g, ''), months(r), r.ranks.map(F.rate).join(', ')]) });
  if(rule.length){
    x.table(d, 'signals', { caption: 'When each asset is bought', cols: (rule.length > 1 ? [{ head: 'Portfolio', left: true }] : []).concat([{ head: 'Asset', left: true }, { head: 'Bought', left: true }]), rows: rule.flatMap(r => r.hold.map(h => (rule.length > 1 ? [r.plain] : []).concat([h.as.label, h === r.held ? 'At every top-up, as the reserve' : signal(x, h, R)]))) });
    const t = rule.flatMap(r => r.hold.filter(h => h !== r.held && ['tech-bollinger', 'tech-macd-cross', 'tech-macd-hist'].includes(h.t.type)).map(h => h.as.label + (rule.length > 1 ? ' in ' + r.q : '') + ': ' + x.signalRows(h.t.type, Object.assign({}, input.techDefaults, h.t.tech)).map(q => q.join(' ')).join('; '))); if(t.length) d.bullets(t);
  }
  if(z){ d.h('What was tested'); d.pairs(z.set.map((s, k) => [s.short, R.cap(z.range(k)) + z.every(k)]).concat([['Tested in all', R.group(z.ok.length) + ' ' + (z.ok.length === 1 ? z.word.slice(0, -1) : z.word)], ['Ranked by', R.cap(z.goal)]])); }
}

/* ── 5. What came out ── */
const COLS = F => [{ head: 'Final\nvalue', get: r => F.M(r.final) }, { head: 'Put in', get: r => F.M(r.dep) }, { head: 'ROI', get: r => F.pc(r.dep > 0 ? r.roi : null) }, { head: 'CAGR\n(TWR)', get: r => F.pc(r.m.cagrTwr) }, { head: 'CAGR\n(MWR)', get: r => F.pc(r.m.cagrMwr) }, { head: 'Sharpe', get: r => F.ratio(r.m.sharpe) }, { head: 'Sortino', get: r => F.ratio(r.m.sortino) }];
const SWEPT = F => [{ head: 'Final\nvalue', get: m => F.M(m.final) }, { head: 'Put in', get: m => F.M(m.dep) }, { head: 'ROI', get: m => F.pc(m.roi) }, { head: 'Cash at\nthe end', get: m => F.pc(m.cash, 1) }, { head: 'CAGR\n(TWR)', get: m => F.pc(m.twr) }, { head: 'CAGR\n(MWR)', get: m => F.pc(m.mwr) }, { head: 'Sharpe', get: m => F.ratio(m.sharpe) }, { head: 'Sortino', get: m => F.ratio(m.sortino) }];
const sweptOwn = r => ({ final: r.final, dep: r.dep, roi: r.roi, cash: r.cashEnd, twr: r.m.cagrTwr, mwr: r.m.cagrMwr, sharpe: r.m.sharpe, sortino: r.m.sortino });
function results(d, x, input, R){
  const F = x.F, runs = input.runs, N = runs.length, live = x.live, A = x.best, cols = COLS(F), D = x.dates, n = D.length;
  if(N === 1) d.metrics([{ label: 'Final value', value: F.M(A.final), sub: 'on ' + F.day(x.to) }, { label: 'Money put in', value: F.M(A.dep), sub: F.many(A.tops, 'top-up') }, { label: A.net < 0 ? 'Loss' : 'Gain', value: F.M(Math.abs(F.diff(A.final, A.dep))), sub: 'ROI ' + F.pc(A.roi) }, A.m.cagrMwr != null && { label: 'Return a year', value: F.pc(A.m.cagrMwr), sub: 'CAGR (MWR)' }].filter(Boolean));
  else if(N <= 4) d.metrics(runs.map(r => ({ label: x.clip(r.plain, 26), value: F.M(r.final), sub: 'ROI ' + F.pc(r.roi) })));
  else d.metrics([{ label: x.same ? 'Highest final value' : 'Final value at the highest ROI', value: F.M(A.final), sub: x.clip(A.plain, 30) }, { label: 'Its return', value: F.pc(A.roi), sub: 'ROI' }, { label: 'Lowest return', value: F.pc(Math.min(...live.map(r => r.roi))), sub: x.clip(live.reduce((p, q) => q.roi < p.roi ? q : p).plain, 30) }]);
  d.h(N === 1 ? 'The result in full' : 'The portfolios side by side');
  d.p('{tab:sum} gives the figures of ' + (N === 1 ? 'the portfolio' : 'each portfolio') + (input.real ? ', in ' + x.moneyOf : '') + ', and {tab:made} shows how the money put in became the value at the end.');
  const rows = runs.map(r => [r.plain].concat(cols.map(c => c.get(r)))), sg = v => (v < 0 ? '' : '') + F.M(v);
  x.table(d, 'sum', { caption: N === 1 ? 'The result' : 'The result of each portfolio', cols: [{ head: 'Portfolio', left: true }].concat(cols.map(c => ({ head: c.head }))), rows, note: rows.some(r => r.includes('–')) ? 'A dash marks a figure with too little behind it, such as a yearly rate on less than 30 days.' : '' });
  x.table(d, 'made', { caption: 'From the money put in to the value at the end', cols: [{ head: 'Portfolio', left: true }, { head: 'Put in' }, { head: 'Market\ngain' }, { head: 'Interest' }, { head: 'Fees' }, { head: 'Final\nvalue' }], rows: runs.map(r => [r.plain, sg(r.dep), sg(r.mktShown), sg(r.int), F.M(-r.fees), sg(r.final)]) });
  if(live.length > 1 && !x.tie && x.exact){ const B = live.length === 2 ? x.last : x.second, lost = A.mktShown < 0 && B.mktShown < 0, mixed = !lost && (A.mktShown < 0 || B.mktShown < 0);
    const g = [[A.mktShown - B.mktShown, 'market'], [F.diff(A.int, B.int), 'interest'], [F.diff(B.fees, A.fees), 'fees']].filter(q => Math.abs(q[0]) > 0.004).sort((a, b) => Math.abs(b[0]) - Math.abs(a[0]));
    const how = q => { const m = F.M(Math.abs(q[0])), up = q[0] > 0; return q[1] === 'interest' ? 'its cash earned ' + m + (up ? ' more' : ' less') : q[1] === 'fees' ? 'fees took ' + m + (up ? ' less' : ' more') : lost ? 'the market took ' + m + (up ? ' less' : ' more') + ' from it' : mixed ? 'its market result was ' + m + (up ? ' better' : ' worse') : 'the market added ' + m + (up ? ' more' : ' less'); };
    if(g.length) d.p(A.q + ' ended ' + F.M(F.diff(A.final, B.final)) + ' ahead of ' + B.q + ', ' + (g.length === 1 ? 'and all of that is ' + (g[0][1] === 'fees' ? 'lower fees' : g[0][1] === 'interest' ? 'interest' : lost ? 'a smaller market loss' : mixed ? 'the market' : 'market gain') + '.' : 'because ' + R.list(g.map(how)) + '.')); }

  d.h('Value over time');
  d.p('{fig:value} shows what ' + (N === 1 ? 'the portfolio was' : 'each portfolio was') + ' worth at each day’s close, against the money put in so far.');
  d.fig('value', x.valueFigure(), 'Value of ' + (N === 1 ? 'the portfolio' : 'each portfolio') + ' and the money put in');
  const show = live.length <= 3 ? live : [A, x.last], cashy = show.some(r => r.idleCash >= 0.001 || r.cashEnd >= 0.0005);
  if(show.length === 1) d.p(x.peakWords(show[0]).replace(show[0].q, 'The portfolio'), x.lowWords(show[0])); else d.bullets(show.map(r => x.peakWords(r) + ' ' + x.lowWords(r)));

  if(cashy || show.some(r => r.hold.length > 1)){
  d.h(N === 1 ? 'What it held' : 'What they held');
  d.p(R.list(show.map((_, i) => '{fig:mix' + i + '}')) + (show.length === 1 ? ' shows' : ' show') + ' how the value was split between ' + (cashy ? 'cash and the assets' : 'the assets') + ' on each day' + (show.length < live.length ? ', for the best and the last of the portfolios' : '') + '. {tab:hold} gives the split at the end.');
  show.forEach((r, i) => d.fig('mix' + i, mixFigure(x, r, R, cashy), 'What ' + r.q + ' held, as a share of its value'));
  const H = show.flatMap(r => r.hold.map((h, i) => [i ? '' : r.plain, h.as.label, r.fixed && r.kind !== 'constant-allocation' ? F.rate(h.weight) : '–', F.pc(r.final > 0 ? h.end / r.final : null, 1), F.M(h.end)]).concat(cashy ? [['', 'Cash', '–', F.pc(r.cashEnd, 1), F.M(r.cashEnd * r.final)]] : []));
  x.table(d, 'hold', { caption: 'Holdings at the end', cols: (N === 1 ? [] : [{ head: 'Portfolio', left: true }]).concat([{ head: 'Asset', left: true }, { head: 'Target' }, { head: 'Share at\nthe end' }, { head: 'Value at\nthe end' }]), rows: N === 1 ? H.map(q => q.slice(1)) : H, note: show.some(r => !r.fixed || r.kind === 'constant-allocation') ? 'A dash marks an asset without a target share of the portfolio.' : '' });
  const mw = show.map(r => mixWords(x, r, R)).filter(Boolean); if(mw.length > 1) d.bullets(mw); else d.p(mw[0]);
  }

  d.h(x.assets.length === 1 ? 'The price behind it' : 'The prices behind ' + (N === 1 ? 'it' : 'them'));
  const few = x.assets.length > 6 ? x.assets.slice(0, 6) : x.assets;
  d.p('{fig:price} shows the price of ' + (few.length === 1 ? few[0].say : few.length < x.assets.length ? 'six of the ' + R.count(x.assets.length) + ' assets, set to 100 on the first day so that they can be compared' : 'each asset, set to 100 on the first day so that they can be compared') + '.');
  d.fig('price', x.priceFigure(few), few.length === 1 ? 'Price of ' + few[0].label : 'Prices of the assets, first day = 100');
  const pw = x.priceWords(few); if(pw.length === 1) d.p(pw[0]); else d.bullets(pw);

  const at = (r, i, k) => i < 0 ? 0 : r.days[i][k], add = (r, q, k) => at(r, q.b, k) - at(r, q.b0, k), I = live.some(r => r.int >= 0.5), Fe = live.some(r => r.fees >= 0.5);
  x.yearly(d, [I && { head: 'Interest', get: (r, q) => F.M(add(r, q, 'interest')), total: r => F.M(r.int) }, Fe && { head: 'Fees', get: (r, q) => F.M(-add(r, q, 'fees')), total: r => F.M(-r.fees) }].filter(Boolean), I || Fe ? (r, q) => add(r, q, 'interest') - add(r, q, 'fees') : null);
}
// Cash and each asset as shares of the value, one on top of the other.
function mixFigure(x, r, R, cashy){
  return R.stage(700, { m: 230 }, els => {
    const css = n => getComputedStyle(document.body).getPropertyValue(n).trim(), share = f => r.days.map(q => q.total > 0 ? 100 * f(q) / q.total : null), ser = (cashy ? [{ label: 'Cash', c: css('--muted') || '#94a3b8', data: share(q => q.cash) }] : []).concat(r.hold.slice().reverse().map(h => ({ label: x.clip(h.as.label, 40), c: h.as.color(), data: share(q => q.assetVals[h.id] || 0) })));
    const ds = ser.map((s, i) => ({ label: s.label, data: s.data, borderColor: s.c, backgroundColor: s.c + (/^#[0-9a-f]{6}$/i.test(s.c) ? '99' : ''), borderWidth: 1, pointRadius: 0, tension: 0, fill: i ? '-1' : 'origin', stack: 'mix', spec: { type: 'area', color: s.c, fill: s.c } }));
    return x.draw(els.m, ds, x.timeAxis(), { title: 'Share of the value', tick: v => v + '%', more: { stacked: true, min: 0, max: 100 } });
  });
}
// How far a portfolio strayed from its targets, once it is a year old, and what it kept in cash.
function mixWords(x, r, R){
  const F = x.F, n = r.days.length, day = 864e5, t0 = Date.parse(r.days[r.first].date), from = r.days.findIndex(q => Date.parse(q.date) - t0 >= 365 * day), out = [], pt = v => { const s = F.p(v).replace('%', ''); return s + (s === '1' ? ' percentage point' : ' percentage points'); };
  if(r.fixed && r.kind !== 'constant-allocation' && from > 0 && n - from > 200){
    let top = { g: -1 }; for(let i = from; i < n; i++) r.hold.forEach(h => { const g = r.days[i].assetVals[h.id] / r.days[i].total - h.w; if(Math.abs(g) > Math.abs(top.g) || top.g === -1) top = { g, h, i }; });
    if(Math.abs(top.g) >= 0.001) out.push('After its first year ' + r.q + ' was furthest from its targets on ' + F.date(r.days[top.i].date) + ', with ' + top.h.as.say + ' ' + pt(Math.abs(top.g)) + (top.g > 0 ? ' above' : ' below') + ' its own.');
    else out.push('After its first year ' + r.q + ' never strayed from its targets by more than 0.1 percentage points.');
  } else if(r.kind === 'constant-allocation'){
    const h = r.hold[R.argmax(r.hold.map(q => q.end / (r.final || 1) - q.w))], g = r.final > 0 ? h.end / r.final - h.w : 0;
    if(r.hold.length > 1 && g >= 0.005) out.push(r.q + ' put ' + F.rate(h.weight) + ' of each top-up into ' + h.as.say + ', which grew to ' + F.p(h.end / r.final) + ' of what it holds.');
  } else if(r.kind === 'dynamic-momentum'){
    const h = r.hold[R.argmax(r.hold.map(q => q.end))]; out.push('The largest holding of ' + r.q + ' at the end is ' + h.as.say + ', with ' + F.p(h.end / r.final) + ' of the value.');
  }
  if(r.idleCash >= 0.005) out.push((out.length ? 'It kept ' : r.q + ' kept ') + F.p(r.idleCash) + ' of its value in cash on an average day.');
  return out.join(' ');
}

global.ToolReport.define('dcasimulator/portfolio', { name: 'Portfolio DCA Simulator', advice: 'financial', disclaimer: '', write });
})(window);
