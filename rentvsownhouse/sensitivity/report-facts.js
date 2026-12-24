/* ──────────────────────────────────────────────────────────────────────────
   The facts under the Sensitivity report, and its figures

   Everything the report says that is not words. Loaded on the click, after
   ../report-shared.js and before report.js (English) or report-id.js
   (Indonesian).

       var F = RvosFacts, x = F.facts(input);   // input: what data() in script.js returns
       var pics = F.draw(R, x, labels);         // { wealth, cost }, or {} with nothing to draw

   Result amounts are in the base currency (x.cur), in the money of each year. A scenario's own inputs are
   in its own currency (col.cur). Rates and shares are in per cent. Series hold one value a year, 0 to x.H.

   x.H, x.cur     years, and the prefix of the base currency
   x.multi        several currencies are on · x.base (its code) · x.path 'parity' | 'hold' | 'trend'
   x.money        [{ cur (code), rfr, spot (units per base unit today), trend (% a year), base: true for the base }]
   x.fxFrom       several currencies only: name, date (YYYY-MM-DD) and url of the dated rate source, taken: codes still at its
                  rate today, typed: codes whose rate today was typed over
   x.cols         the scenarios compared, best first (owning's net equity, then renting's):
                  { name, cur, rank from 1, own, rent, diff, costOwn, costRent, color,
                    series { own, rent, costOwn, costRent }, lead: RvoReport.lead(own, rent) ('a' is owning),
                    since: the year from which owning stays ahead, or null }
   x.n            how many are compared
   x.out          those left out: { name, why: 'short' (runs out of cash) | 'rate' (no exchange rate), path: 'own'|'rent', year }
   x.all          every scenario's name, in the table's order
   x.topTies      how many share the highest owning net equity · x.next: the first below them, or null
   x.rentSame, x.ownSame   every scenario has the same renting (owning) series
   x.ownWins, x.rentWins, x.level   lists of the cols where owning is ahead, behind, level at the end
   x.bestRent     { value, cols } the highest renting net equity and the cols that reach it
   x.twins        groups of two or more scenarios whose owning series are the same
   x.spread       { end: top own less bottom own at year H, max, at: the widest it is in any year }
   x.cash         set (entered) · amount (in the base) · from (the scenario whose need sets it, or null)
   x.budget       set · growth · lo, hi (the lowest and highest month, in the base) · rfr (single currency)
                  outside: true when the automatic figure is set by a scenario that is left out
   x.over         only when the budget is set: own, rent = null, or { year: the first year that path's
                  outgoings exceed the budget in any compared scenario, n: in how many scenarios they ever do }
   x.detailed     { mortgage, own, rent }
   x.inputs       { same: [{ key, value, col }], diff: [{ key, values: [one per col, as x.cols], cols }], columns: [col] }
                  keys: currency, fxRate, price, deposit, loanType, costCounts, rate, periods, term, growth, selling,
                  setup, owning, setupList, owningList, rent, rentGrowth, renting, rentingList.
                  A value is a number, a code, { amount, basis: 'fixed'|'yearly'|'monthly'|'weekly'|'pct', inflation },
                  { amount, freq }, a list of periods [{ from, to, min, max }] or a list of cost items.
                  null: the engine does not read it for that scenario.
   ────────────────────────────────────────────────────────────────────────── */
(function(global){
  'use strict';
  var EVEN = 0.5;
  // Printed lines, dark enough on paper and each its own: the page's palette repeats sooner.
  var INKS = ['#0057C2', '#C2410C', '#0F766E', '#7C3AED', '#BE123C', '#4D7C0F', '#92400E', '#0E7490', '#DB2777', '#334155'];
  function facts(input){
    var E = global.RVOEngine, H = input.H, multi = input.multi;
    var out = [], cols = [];
    input.cols.forEach(function(c, i){
      if(c.noRate) return out.push({ name: c.name, why: 'rate' });
      if(c.blocked){
        var k = ['own', 'rent'].filter(function(q){ return c.blocked[q]; }).sort(function(a, b){ return c.blocked[a].year - c.blocked[b].year; })[0];
        return out.push({ name: c.name, why: 'short', path: k, year: c.blocked[k].year });
      }
      var s = c.series, lead = global.RvoReport.lead(s.own, s.rent);
      cols.push({ i: i, name: c.name, cur: c.cur, color: INKS[i % INKS.length], state: E.normalizeState(c.state), own: s.own[H], rent: s.rent[H], diff: s.own[H] - s.rent[H],
                  costOwn: s.costOwn[H], costRent: s.costRent[H], series: s, lead: lead, since: lead.way === 'a' ? lead.since : null });
    });
    cols.sort(function(a, b){ return Math.abs(a.own - b.own) > EVEN ? b.own - a.own : Math.abs(a.rent - b.rent) > EVEN ? b.rent - a.rent : a.i - b.i; });
    cols.forEach(function(c, k){ c.rank = k + 1; });
    var same = function(key){ return cols.every(function(c){ return c.series[key].every(function(v, y){ return Math.abs(v - cols[0].series[key][y]) <= EVEN; }); }); };
    var x = { H: H, cur: input.cur, multi: multi, base: input.base, path: input.path, money: input.money, cols: cols, n: cols.length, out: out,
              all: input.cols.map(function(c){ return c.name; }), detailed: { mortgage: input.modes.mortgageMode === 'detailed', own: input.modes.ownCostsMode === 'detailed', rent: input.modes.rentCostsMode === 'detailed' },
              cash: { set: input.plan.icManual, amount: input.plan.ic, from: input.plan.icFrom >= 0 && !input.plan.icManual ? input.cols[input.plan.icFrom].name : null },
              budget: { set: input.plan.bManual, growth: input.shared.monthlyBudgetIncrease || 0, lo: Math.min.apply(null, input.plan.budget), hi: Math.max.apply(null, input.plan.budget), entered: input.shared.monthlyBudget },
              rfr: input.shared.riskFreeRate, inputs: null };
    // Where today's exchange rates come from: the rates still as the dated source has them, and any typed over.
    if(multi){
      var fx = global.RVOFX, src = fx && fx.source(), taken = [], typed = [];
      input.money.forEach(function(m){
        if(m.base) return;
        (src && Math.abs(fx.cross(input.base, m.cur) / m.spot - 1) < 1e-9 ? taken : typed).push(m.cur);
      });
      x.fxFrom = { name: src ? src.name : null, date: src ? src.date : null, url: src ? src.url : null, taken: taken, typed: typed };
    }
    if(!x.n) return x;
    // What the budget does not cover, and whether a scenario left out is what sets it.
    var own = cols.map(function(c){ return input.cols[c.i].state; });
    if(x.budget.set){
      var first = function(key){
        var years = [];
        own.forEach(function(st){
          var q = E.computeModel(st, 'mid').rows.filter(function(r){ return r[key] < -0.5; })[0];
          if(q) years.push(q.year);
        });
        return years.length ? { year: Math.min.apply(null, years), n: years.length } : null;
      };
      x.over = { own: first('ownYearSurplus'), rent: first('rentYearSurplus') };
    } else if(out.length){
      var needs = own.map(function(st){ return { path: st.fxPath, plan: E.budgetPlan(Object.assign({}, st, { budgetSchedule: null, monthlyBudget: 0 })) }; });
      x.budget.outside = input.plan.budget.some(function(b, k){
        return needs.every(function(q){ return b - q.plan.budgetAt(Math.floor(k / 12) + 1) / (q.path ? q.path[k + 1] : 1) > 0.5; });
      });
    }
    var top = cols[0].own;
    x.topTies = cols.filter(function(c){ return top - c.own <= EVEN; }).length;
    x.next = cols[x.topTies] || null;
    x.rentSame = same('rent'); x.ownSame = same('own');
    x.ownWins = cols.filter(function(c){ return c.diff > EVEN; }); x.rentWins = cols.filter(function(c){ return c.diff < -EVEN; }); x.level = cols.filter(function(c){ return Math.abs(c.diff) <= EVEN; });
    var best = Math.max.apply(null, cols.map(function(c){ return c.rent; }));
    x.bestRent = { value: best, cols: cols.filter(function(c){ return best - c.rent <= EVEN; }) };
    var max = 0, at = 0;
    for(var y = 0; y <= H; y++){
      var v = cols.map(function(c){ return c.series.own[y]; }), d = Math.max.apply(null, v) - Math.min.apply(null, v);
      if(d > max + EVEN){ max = d; at = y; }
    }
    x.spread = { end: top - cols[x.n - 1].own, max: max, at: at };
    // Scenarios whose owning lines are one line.
    x.twins = [];
    cols.forEach(function(c){
      var g = x.twins.filter(function(t){ return t[0].series.own.every(function(v, y){ return Math.abs(v - c.series.own[y]) <= EVEN; }); })[0];
      if(g) g.push(c); else x.twins.push([c]);
    });
    x.twins = x.twins.filter(function(t){ return t.length > 1; });
    x.inputs = inputs(E, x, cols);
    return x;
  }

  function inputs(E, x, cols){
    var basis = function(s, type, freq){ return s[type] === 'pct' ? 'pct' : freq ? s[freq] : 'fixed'; };
    var list = function(items){ return (items || []).filter(function(i){ return Number(i.amount) > 0; }).map(function(i){ return { name: String(i.name || '').trim(), amount: Number(i.amount), basis: i.basis, inflation: Number(i.inflation) || 0 }; }); };
    var cost = function(s, key, type, freq, infl){ var a = Number(s[key]) || 0, b = basis(s, type, freq); return { amount: a, basis: a ? b : 'fixed', inflation: a && b !== 'pct' && infl ? Number(s[infl]) || 0 : 0 }; };
    var M = x.detailed.mortgage;
    var loan = function(s){ return s.downPaymentPct < 100; };
    var get = [
      x.multi && ['currency', function(s, c){ return c.cur; }],
      x.multi && ['fxRate', function(s, c){ return c.cur === x.base ? null : x.money.filter(function(m){ return m.cur === c.cur; })[0].spot; }],
      ['price', function(s){ return s.propertyPrice; }],
      ['deposit', function(s){ return s.downPaymentPct; }],
      M && ['loanType', function(s){ return loan(s) ? s.mortgageType : null; }],
      M && ['costCounts', function(s){ return loan(s) ? (s.costInterestOnly ? 'interest' : 'whole') : null; }],
      !M && ['rate', function(s){ return loan(s) ? s.mortgageRate : null; }],
      M && ['periods', function(s){ return loan(s) ? E.getRateNorm(s).filter(function(p){ return p.from <= Math.min(x.H, s.mortgageTerm); }) : null; }],
      ['term', function(s){ return loan(s) ? s.mortgageTerm : null; }],
      ['growth', function(s){ return s.houseGrowth; }],
      ['selling', function(s){ return s.sellingCostPct; }],
      !x.detailed.own && ['setup', function(s){ return cost(s, 'setupCost', 'setupCostType'); }],
      !x.detailed.own && ['owning', function(s){ return cost(s, 'ownOngoingCost', 'ownOngoingCostType', 'ownOngoingCostFreq', 'ownOngoingInflation'); }],
      x.detailed.own && ['setupList', function(s){ return list(s.ownSetupCosts && s.ownSetupCosts.length ? s.ownSetupCosts : [{ amount: s.setupCost, basis: basis(s, 'setupCostType') }]); }],
      x.detailed.own && ['owningList', function(s){ return list(s.ownOngoingCosts && s.ownOngoingCosts.length ? s.ownOngoingCosts : [{ amount: s.ownOngoingCost, basis: basis(s, 'ownOngoingCostType', 'ownOngoingCostFreq'), inflation: s.ownOngoingInflation }]); }],
      ['rent', function(s){ return { amount: s.rentAmount, freq: s.rentAmount ? s.rentFreq : 'monthly' }; }],
      ['rentGrowth', function(s){ return s.rentAmount ? s.rentInflation : null; }],
      !x.detailed.rent && ['renting', function(s){ return cost(s, 'rentOngoingCost', 'rentOngoingCostType', 'rentOngoingCostFreq', 'rentOngoingInflation'); }],
      x.detailed.rent && ['rentingList', function(s){ return list(s.rentOngoingCosts && s.rentOngoingCosts.length ? s.rentOngoingCosts : [{ amount: s.rentOngoingCost, basis: basis(s, 'rentOngoingCostType', 'rentOngoingCostFreq'), inflation: s.rentOngoingInflation }]); }]
    ].filter(Boolean);
    var same = [], diff = [];
    get.forEach(function(g){
      var values = cols.map(function(c){ return g[1](c.state, c); });
      var there = values.filter(function(v){ return v !== null; });
      if(!there.length) return;
      // The same figure in two currencies is not the same amount.
      var monied = /price|setup|owning|rent$|renting/.test(g[0]);
      var key = values.map(function(v, i){ return JSON.stringify(v) + (monied ? cols[i].cur : ''); });
      if(key.every(function(k){ return k === key[0]; })) same.push({ key: g[0], value: values[0], col: cols[0] });
      else diff.push({ key: g[0], values: values, cols: cols });
    });
    return { same: same, diff: diff };
  }

  /* L: { x, wealthY, costY, renting (every scenario rents alike), own, rent (the line styles), num(v, decimals), units, short(name) } */
  function draw(R, x, L){
    if(!x.n) return {};
    var max = 0;
    x.cols.forEach(function(c){ ['own', 'rent', 'costOwn', 'costRent'].forEach(function(k){ c.series[k].forEach(function(v){ max = Math.max(max, Math.abs(v)); }); }); });
    var u = max >= 2e9 ? [1e9, L.units[3]] : max >= 2e6 ? [1e6, L.units[2]] : max >= 2e3 ? [1e3, L.units[1]] : [1, L.units[0]];
    function chart(y, ownKey, rentKey){
      var scale = function(a){ return a.map(function(v){ return v / u[0]; }); };
      var one = x.cols.every(function(c){ return c.series[rentKey].every(function(v, i){ return Math.abs(v - x.cols[0].series[rentKey][i]) <= EVEN; }); });
      var lines = [], legend = [];
      // Drawn from the last to the first, so the best is on top where two coincide.
      x.cols.slice().reverse().forEach(function(c){ lines.push({ color: c.color, data: scale(c.series[ownKey]) }); });
      if(one) lines.push({ color: '#6B7688', data: scale(x.cols[0].series[rentKey]), dash: [8, 4] });
      else x.cols.slice().reverse().forEach(function(c){ lines.push({ color: c.color, data: scale(c.series[rentKey]), dash: [8, 4] }); });
      x.cols.forEach(function(c){ legend.push({ label: L.short(c.name), color: c.color }); });
      if(one) legend.push({ label: L.renting, color: '#6B7688', dash: [8, 4] });
      else legend.push({ label: L.own, color: '#6B7688' }, { label: L.rent, color: '#6B7688', dash: [8, 4] });
      return { h: 310 + 22 * Math.ceil(legend.length / 2), x: L.x, y: y + u[1] + ')', lines: lines, legend: legend,
               tick: function(v){ return L.num(v, Math.abs(v - Math.round(v)) < 1e-9 ? 0 : Math.abs(v * 10 - Math.round(v * 10)) < 1e-9 ? 1 : 2); } };
    }
    return global.RvoReport.draw(R, { wealth: chart(L.wealthY, 'own', 'rent'), cost: chart(L.costY, 'costOwn', 'costRent') });
  }
  global.RvosFacts = { facts: facts, draw: draw };
})(window);
