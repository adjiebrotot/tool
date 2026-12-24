/* ──────────────────────────────────────────────────────────────────────────
   The facts under the Rent vs Own report, and its figures

   Everything the report says that is not words. Loaded on the click, after
   report-shared.js and before report.js (English) or report-id.js
   (Indonesian); neither works anything out for itself.

       var F = RvoFacts, x = F.facts(input);   // input: what data() in script.js returns
       var pics = F.draw(R, x, labels);        // { wealth, cost }

   Amounts are in the currency of x.cur and in the money the page shows (x.today: today's money, at
   general inflation x.infl; otherwise the money of each year). Rates, growth and shares are in per
   cent. Series hold one value a year, year 0 to x.H. "own", "rent" and "rtb" are the three paths
   (rtb, Rent-Then-Buy, only when x.rtb is not null). Cost is the accumulated cost.

   x.H            years · x.cur · x.today · x.infl · x.price · x.down (deposit %) · x.deposit · x.loan
   x.outright     there is no loan (100% deposit)
   x.mort         detailed (Detailed mortgage) · io (interest only) · term · rate (the first year's, the middle of a range) ·
                  periods [{ from, to, min, max }] in mortgage years · floating · costInterestOnly ·
                  pay { lo, hi } the monthly repayment over the years run · paidOff (the term ends before the horizon) ·
                  payMid { lo, hi } the same at the middle of every floating range (floating only) ·
                  lumpYear: the year an interest-only balance is repaid, or null · left: the loan still owed at the end
   x.rent         month (first year, a month) · growth · end (the last year's, a month)
   x.growth       house price growth · x.selling (selling cost %) · x.rfr (savings rate)
   x.setup        total · items [{ name, amount, basis: 'fixed' | 'pct' }] (only amounts above 0) · detailed
   x.owning       year1 (a year) · items [{ name, amount, basis: 'yearly'|'monthly'|'weekly'|'pct', inflation }] · detailed
   x.renting      the same for the costs of renting, on top of rent
   x.cash         set (entered by the reader) · amount (every path starts with it) · deposit (deposit plus setup) ·
                  firstRent (a year of rent and renting costs) · rtb (what Rent-Then-Buy needs today, 0 when off) ·
                  from: which of 'own', 'rent', 'rtb' sets the automatic figure
   x.budget       set · growth (a year, when set) · lo, hi (the lowest and highest yearly average, a month) ·
                  first, last (year 1 and the last year, a month, as shown)
   x.over         only when the budget is set: own, rent, rtb = the first year that path's outgoings exceed it, or null
   x.own, x.renter, x.buyLater   the net equity series of the three paths (buyLater null when off)
   x.cost         { own, rent, rtb } the accumulated cost series
   x.lead         RvoReport.lead(own, renter): 'a' is owning, 'b' is renting
   x.breakeven    the page's breakeven year (owning ahead or level from that year to the end), or null
   x.costLead     RvoReport.lead(cost.own, cost.rent): 'a' means owning has cost MORE
   x.end          own, rent, rtb (net equity in the last year) · diff (own less rent) · costOwn, costRent, costRtb
   x.start        own, rent: year 0 · diff
   x.parts        the last year: homeValue, selling, loanLeft, houseEquity (homeValue - selling - loanLeft),
                  ownCash (with houseEquity it makes end.own), rentCash
   x.band         null, or for a floating rate: low and high = { own, rtb } end net equity at the bottom and
                  top of every range; .flips: true when owning against renting changes side within the range
   x.rtb          null, or: year (it buys at the end of it, before the last year) · price,
                  deposit, setup, loan at the purchase · end · vsOwn, vsRent (end less the other path's)
   x.table        rows for every fifth year and the last (every year when H is 10 or less): [{ year, ownCash, loan, home, own, rentCash, rent, rtb }]
   ────────────────────────────────────────────────────────────────────────── */
(function(global){
  'use strict';
  function facts(input){
    var E = global.RVOEngine, S = E.normalizeState(input.S), rows = input.rows, rtbRows = input.rtbRows || null, state = input.state;
    var H = rows.length - 1, end = rows[H], today = !!input.today;
    var level = function(y){ return today ? Math.pow(1 + (S.generalInflation || 0) / 100, y) : 1; };
    var col = function(list, k){ return list.map(function(r){ return r[k]; }); };
    var own = col(rows, 'ownNetEquity'), rent = col(rows, 'rentNetEquity'), rtb = rtbRows ? col(rtbRows, 'rtbNetEquity') : null;
    var cost = { own: col(rows, 'ownAccumCost'), rent: col(rows, 'rentAccumCost'), rtb: rtbRows ? col(rtbRows, 'rtbAccumCost') : null };
    var positive = function(list){ return list.filter(function(i){ return Number(i.amount) > 0; }).map(function(i){ return { name: String(i.name || '').trim(), amount: Number(i.amount), basis: i.basis, inflation: Number(i.inflation) || 0 }; }); };
    var setupItems = S.ownCostsMode === 'detailed' && S.ownSetupCosts && S.ownSetupCosts.length ? S.ownSetupCosts : [{ amount: S.setupCost, basis: S.setupCostType === 'pct' ? 'pct' : 'fixed' }];
    var ownItems = S.ownCostsMode === 'detailed' && S.ownOngoingCosts && S.ownOngoingCosts.length ? S.ownOngoingCosts : [{ amount: S.ownOngoingCost, basis: S.ownOngoingCostType === 'pct' ? 'pct' : S.ownOngoingCostFreq, inflation: S.ownOngoingInflation }];
    var rentItems = S.rentCostsMode === 'detailed' && S.rentOngoingCosts && S.rentOngoingCosts.length ? S.rentOngoingCosts : [{ amount: S.rentOngoingCost, basis: S.rentOngoingCostType === 'pct' ? 'pct' : S.rentOngoingCostFreq, inflation: S.rentOngoingInflation }];
    var rent0 = E.toMonthly(S.rentAmount, S.rentFreq);
    var loan = Math.max(0, S.propertyPrice * (1 - S.downPaymentPct / 100));
    var periods = E.getRateNorm(S), io = S.mortgageType === 'io';
    var ran = periods.filter(function(p){ return p.from <= Math.min(H, S.mortgageTerm); });
    var plan = E.initialCashPlan(S), needs = { own: plan.requiredNow, rent: plan.rentFirstYearCost, rtb: plan.rtbRequiredNow };
    var from = ['own', 'rent', 'rtb'].reduce(function(a, k){ return needs[k] > needs[a] ? k : a; }, 'own');
    var months = rows.slice(1).map(function(r){ return r.yearlyBudget; });

    var x = {
      H: H, cur: S.currencySymbol || '$', today: today, infl: S.generalInflation || 0,
      price: S.propertyPrice, down: S.downPaymentPct, deposit: S.propertyPrice - loan, loan: loan, outright: loan < 0.5,
      mort: { detailed: S.mortgageMode === 'detailed', io: io, term: S.mortgageTerm, rate: (periods[0].min + periods[0].max) / 2, periods: periods,
              floating: ran.some(function(p){ return p.max - p.min > 1e-9; }) && loan >= 0.5, costInterestOnly: !!S.costInterestOnly,
              pay: { lo: state.mPaymentMin, hi: state.mPaymentMax }, paidOff: S.mortgageTerm < H,
              lumpYear: io && loan >= 0.5 && S.mortgageTerm <= H ? S.mortgageTerm : null, left: end.ownPrincipal },
      rent: { month: rent0, growth: S.rentInflation, end: end.rentRent / 12 },
      growth: S.houseGrowth, selling: S.sellingCostPct, rfr: S.riskFreeRate,
      setup: { total: E.setupCostTotal(S, S.propertyPrice), items: positive(setupItems), detailed: S.ownCostsMode === 'detailed' },
      owning: { year1: E.ownOngoingYearlyAt(S, 1, S.propertyPrice), items: positive(ownItems), detailed: S.ownCostsMode === 'detailed' },
      renting: { year1: E.rentOngoingYearlyAt(S, 1, rent0), items: positive(rentItems), detailed: S.rentCostsMode === 'detailed' },
      cash: { set: S.initialCash > 0, amount: state.initialCashUsed, deposit: plan.requiredNow, firstRent: plan.rentFirstYearCost, rtb: plan.rtbRequiredNow, from: from },
      budget: { set: S.monthlyBudget > 0, growth: S.monthlyBudgetIncrease || 0, lo: Math.min.apply(null, months), hi: Math.max.apply(null, months), first: months[0], last: months[months.length - 1] },
      own: own, renter: rent, buyLater: rtb, cost: cost,
      lead: global.RvoReport.lead(own, rent), breakeven: state.breakeven,
      costLead: global.RvoReport.lead(cost.own, cost.rent),
      end: { own: own[H], rent: rent[H], rtb: rtb ? rtb[H] : null, diff: own[H] - rent[H], costOwn: cost.own[H], costRent: cost.rent[H], costRtb: rtb ? cost.rtb[H] : null },
      start: { own: own[0], rent: rent[0], diff: own[0] - rent[0] },
      parts: { homeValue: end.ownPropValue, selling: end.ownPropValue * S.sellingCostPct / 100, loanLeft: end.ownPrincipal, houseEquity: end.ownHouseEquity, ownCash: end.ownCash, rentCash: end.rentCash },
      band: null, rtb: null, table: []
    };

    if(x.mort.floating){
      var paid = E.computeModel(S, 'mid').rows.filter(function(r){ return r.year >= 1 && r.year <= Math.min(H, S.mortgageTerm) && r.ownMortgagePayment > 0; })
        .map(function(r){ return r.ownMortgagePayment / 12 / level(r.year); });
      if(paid.length) x.mort.payMid = { lo: Math.min.apply(null, paid), hi: Math.max.apply(null, paid) };
      var ends = function(v){ var m = E.computeModel(S, v), l = level(H); return { own: m.rows[H].ownNetEquity / l, rtb: m.rtbRows ? m.rtbRows.rows[H].rtbNetEquity / l : null }; };
      var lo = ends('low'), hi = ends('high'), way = function(v){ return v - rent[H] > 0.5 ? 1 : v - rent[H] < -0.5 ? -1 : 0; };
      x.band = { low: lo, high: hi, flips: way(lo.own) !== way(hi.own),
                 series: { own: [col(rows, 'netEquityOwnLow'), col(rows, 'netEquityOwnHigh')], ownCost: [col(rows, 'costOwnLow'), col(rows, 'costOwnHigh')] } };
    }
    if(S.rtbEnabled && rtbRows){
      var r = state.rtbRows, y = S.rtbBuyYear;
      x.rtb = { year: y, price: r.rtbPropValueAtBuy, deposit: r.rtbDPAtBuy / level(y), setup: r.rtbSetupCostAtBuy / level(y), loan: r.rtbLoanAtBuy / level(y), end: rtb[H], vsOwn: rtb[H] - own[H], vsRent: rtb[H] - rent[H] };
    }
    if(x.budget.set){
      var over = function(list, k){ var q = (list || []).filter(function(r){ return r[k] < -0.5; })[0]; return q ? q.year : null; };
      x.over = { own: over(rows, 'ownYearSurplus'), rent: over(rows, 'rentYearSurplus'), rtb: x.rtb ? over(rtbRows, 'rtbYearSurplus') : null };
    }
    rows.forEach(function(q){
      var y = q.year;
      if(y && (y === H || y % 5 === 0 || H <= 10)) x.table.push({ year: y, ownCash: q.ownCash, loan: q.ownPrincipal, home: q.ownPropValue, own: own[y], rentCash: q.rentCash, rent: rent[y], rtb: rtb ? rtb[y] : null });
    });
    return x;
  }

  /* L: { x (axis), wealthY, costY, own, rent, rtb, num(v, decimals), units: ['', k, million, billion] } */
  function draw(R, x, L){
    var colors = { own: '--line-a', rent: '--gold', rtb: '--line-rtb-own' };
    function chart(y, series, band){
      var max = 0;
      [series.own, series.rent, series.rtb || []].forEach(function(a){ a.forEach(function(v){ max = Math.max(max, Math.abs(v)); }); });
      var u = max >= 2e9 ? [1e9, L.units[3]] : max >= 2e6 ? [1e6, L.units[2]] : max >= 2e3 ? [1e3, L.units[1]] : [1, L.units[0]];
      var lines = [{ color: colors.own, data: series.own.map(function(v){ return v / u[0]; }), band: band && band.map(function(a){ return a.map(function(v){ return v / u[0]; }); }) },
                   { color: colors.rent, data: series.rent.map(function(v){ return v / u[0]; }), dash: [8, 4] }];
      if(series.rtb) lines.push({ color: colors.rtb, data: series.rtb.map(function(v){ return v / u[0]; }), dash: [2, 3] });
      var legend = [{ label: L.own, color: colors.own }, { label: L.rent, color: colors.rent, dash: [8, 4] }];
      if(series.rtb) legend.push({ label: L.rtb, color: colors.rtb, dash: [2, 3] });
      return { x: L.x, y: y + u[1] + ')', lines: lines, legend: legend,
               tick: function(v){ return L.num(v, Math.abs(v - Math.round(v)) < 1e-9 ? 0 : Math.abs(v * 10 - Math.round(v * 10)) < 1e-9 ? 1 : 2); } };
    }
    return global.RvoReport.draw(R, {
      wealth: chart(L.wealthY, { own: x.own, rent: x.renter, rtb: x.buyLater }, x.band && x.band.series.own),
      cost: chart(L.costY, x.cost, x.band && x.band.series.ownCost)
    });
  }
  global.RvoFacts = { facts: facts, draw: draw };
})(window);
