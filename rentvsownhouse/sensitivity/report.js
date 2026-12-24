/* The downloaded report of the Rent vs Own Sensitivity page in English: its sentences, headings and table
   labels. Every figure in it comes from report-facts.js, which is loaded first and names each one. */
(function(global){
  'use strict';
  var F = global.RvosFacts;

  function write(d, input, R){
    var x = F.facts(input), H = x.H, n = x.n, cur = x.cur, C = x.cols;
    function full(v, p){ return (v <= -0.5 ? '−' : '') + (p === undefined ? cur : p) + R.group(Math.abs(v)); }
    function near(v){ var a = Math.abs(v); return a >= 1e12 ? Math.round(v / 1e10) * 1e10 : a >= 999.5e6 ? Math.round(v / 1e8) * 1e8 : a >= 999.5e3 ? Math.round(v / (a >= 9.95e6 ? 1e6 : 1e5)) * (a >= 9.95e6 ? 1e6 : 1e5) : R.near(v); }
    function money(v){ var m = near(v), a = Math.abs(m); return a < 0.5 ? cur + '0' : a >= 1e12 ? (m < 0 ? '−' : '') + cur + R.group(a / 1e12, 2).replace(/\.?0+$/, '') + ' trillion' : R.money(m, cur); }
    function ab(v){ return (Math.abs(near(v) - v) >= 0.5 ? 'about ' : '') + money(v); }
    function pc(v){ return R.group(v, 2).replace(/\.?0+$/, '') + '%'; }
    function yrs(k){ return k === 1 ? 'one year' : k + ' years'; }
    // A name as typed; a very long one is cut where space is short.
    function short(s){ return s.length > 90 ? s.slice(0, 88).trim() + '…' : s; }
    // In a sentence a name is quoted, so that it does not run into the words around it.
    function q(c){ return '“' + c.name + '”'; }
    var names = function(list){ return R.list(list.map(q)); };
    var PATH = { own: 'owning', rent: 'renting' };
    function left(){
      return x.out.map(function(o){ return o.why === 'rate' ? q(o) + ' is left out because it has no exchange rate.' : q(o) + ' is left out because ' + PATH[o.path] + ' in it runs out of cash in year ' + o.year + '.'; }).join(' ');
    }
    var COUNT = function(k){ return R.count(k); }, MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

    var from = x.fxFrom;
    if(x.multi){
      var day = from.date && from.date.split('-');
      d.source('ias', 'International Accounting Standards Board, *IAS 21 The Effects of Changes in Foreign Exchange Rates*, paragraph 21.', 'https://www.ifrs.org/issued-standards/list-of-standards/ias-21-the-effects-of-changes-in-foreign-exchange-rates/');
      if(from.taken.length) d.source('rates', from.name + ', daily exchange rates' + (day ? ', ' + Number(day[2]) + ' ' + MONTHS[day[1] - 1] + ' ' + day[0] : '') + '.', from.url);
    }
    d.cover({ title: 'Rent or Own, Compared', subtitle: n === 1 ? 'One scenario over ' + yrs(H) : R.cap(COUNT(n)) + ' scenarios over ' + yrs(H),
              of: [n === 1 ? 'Scenario' : 'Scenarios', C.length ? C.map(function(c){ return short(c.name); }).join(', ') : 'None'] });

    var money0 = x.multi ? 'Results are in ' + x.base + ', the base currency, in the money of each year.' : 'Results are in the money of each year.';
    var givenTo = x.cash.amount < 0.5 ? 'the same monthly budget' : 'the same starting cash, ' + ab(x.cash.amount) + ', and the same monthly budget';

    /* ── 1 ── */
    d.section('Executive Summary');
    // Where only a few inputs tell the scenarios apart, the first paragraph names them.
    var SHORT = { currency: 'currency', fxRate: 'exchange rate', price: 'property price', deposit: 'down payment', loanType: 'mortgage type', costCounts: 'what counts as accumulated cost', rate: 'mortgage rate', periods: 'mortgage rate schedule', term: 'mortgage term',
                  growth: 'house price growth', selling: 'selling cost', setup: 'setup cost', owning: 'ongoing costs of owning', setupList: 'setup costs', owningList: 'ongoing costs of owning', rent: 'rent', rentGrowth: 'rent growth', renting: 'ongoing costs of renting', rentingList: 'ongoing costs of renting' };
    // An input that only some scenarios read, at one value among them, is not a difference of its own.
    var told = n > 1 ? x.inputs.diff.filter(function(r){ var v = r.values.filter(function(a){ return a !== null; }).map(function(a){ return JSON.stringify(a); }); return r.values.length === v.length || v.some(function(a){ return a !== v[0]; }); }) : [];
    var differ = told.length && told.length <= 4 ? told.map(function(r){ return SHORT[r.key]; }) : null;
    d.p(n === 1 ? 'This study follows one scenario, ' + q(C[0]) + ', over ' + yrs(H) + ', and compares buying its home with renting one like it.'
          : 'This study sets ' + COUNT(n) + ' scenarios side by side over ' + yrs(H) + ', each of them buying a home or renting one like it, and asks which ends with the most.',
        differ && 'The scenarios differ in ' + R.list(differ) + ' only.',
        n === 1 ? 'Both paths get ' + givenTo + '.' : 'Every scenario gets ' + givenTo + ', and whatever it does not spend is saved.');

    var top = C[0];
    function level(v){ return ab(v); }
    if(n === 1){
      d.p(top.diff > 0.5 ? 'Owning ends ahead: after ' + yrs(H) + ' its net equity is ' + ab(top.own) + ', against ' + ab(top.rent) + ' for renting.'
        : top.diff < -0.5 ? 'Renting ends ahead: after ' + yrs(H) + ' its net equity is ' + ab(top.rent) + ', against ' + ab(top.own) + ' for owning.'
        : 'After ' + yrs(H) + ' the two are level, each with a net equity of ' + ab(top.own) + '.', NETQ());
    } else {
      var lead;
      var alike = x.topTies === n && x.rentSame;
      if(alike) lead = 'Owning ends with the same net equity, ' + ab(top.own) + ', in ' + (n === 2 ? 'both' : 'all ' + COUNT(n)) + ' scenarios, and so does renting, with ' + ab(x.bestRent.value) + '.';
      else if(x.topTies === n) lead = 'Owning ends with the same net equity, ' + ab(top.own) + ', in ' + (n === 2 ? 'both' : 'all ' + COUNT(n)) + ' scenarios.';
      else if(x.topTies > 1) lead = 'Owning ends with the most in ' + (x.topTies <= 3 ? names(C.slice(0, x.topTies)) : COUNT(x.topTies) + ' of the scenarios') + ', level at ' + ab(top.own) + ' after ' + yrs(H) + '.';
      else {
        var next = C.filter(function(c){ return Math.abs(c.own - x.next.own) <= 0.5; });
        lead = (x.bestRent.value > top.own + 0.5 ? 'Of the homes, owning in ' : 'Owning in ') + q(top) + ' ends with the most: a net equity of ' + ab(top.own) + ' after ' + yrs(H) + ', ' + ab(top.own - x.next.own) + ' more than owning in ' +
          (n === 2 ? q(x.next) : next.length === 1 ? q(x.next) + ', the next' : next.length <= 3 ? names(next) + ', level behind it' : 'the next ' + COUNT(next.length) + ' scenarios, which are level') + '.';
      }
      d.p(lead, NETQ());
      var br = x.bestRent;
      d.p(alike ? '' : br.value > top.own + 0.5 ? 'Renting does better than any of the homes: ' + (x.rentSame ? 'it ends with ' + ab(br.value) + ', the same in every scenario.' : 'in ' + names(br.cols.slice(0, 3)) + ' it ends with ' + ab(br.value) + '.') : x.rentSame ? 'Renting ends with ' + ab(br.value) + ', the same in every scenario.' : '',
          wins());
      // Not where the sentence above has already given this figure.
      d.p(x.spread.end > 0.5 && n > 2 && !(x.topTies === 1 && ab(x.spread.end) === ab(top.own - x.next.own)) && 'At the end, owning in the highest scenario is ' + ab(x.spread.end) + ' ahead of owning in the lowest.');
    }
    function NETQ(){ return 'Net equity is the cash a path would hold if its home, where it has one, were sold and the loan paid off.'; }
    function wins(){
      var o = x.ownWins, r = x.rentWins, l = x.level;
      if(o.length === n) return 'Owning ends ahead of renting in every scenario.';
      if(r.length === n) return 'Renting ends ahead of owning in every scenario.';
      if(l.length === n) return 'Owning and renting end level in every scenario.';
      var say = function(list, verb){ return list.length ? verb + ' in ' + (list.length <= 3 ? names(list) : COUNT(list.length) + ' of the ' + COUNT(n)) : ''; };
      return R.cap(R.list([say(o, 'owning ends ahead'), say(r, 'renting ends ahead'), say(l, 'the two end level')].filter(Boolean))) + '.';
    }
    d.p(left(),
        'The figures take ' + (n === 1 ? 'the' : 'each') + ' scenario’s own growth and rent rates to hold in every year, with no tax on either side.' + (x.multi ? ' Amounts in other currencies are read in ' + x.base + ' at exchange rates that follow the assumption in {sec:Assumptions}.' : ''),
        '{sec:Assumptions} sets out the rest, and {sec:Results} has the full figures.');

    /* ── 2 ── */
    var states = C.map(function(c){ return c.state; }), loans = states.filter(function(s){ return s.downPaymentPct < 100; });
    var io = loans.some(function(s){ return s.mortgageType === 'io'; }), pi = loans.some(function(s){ return s.mortgageType !== 'io'; });
    d.section('Methodology');
    d.p((n === 1 ? 'The scenario' : 'Each scenario') + ' is run month by month for ' + yrs(H) + ' twice, once buying its home and once renting one like it, and the results are read at the end of each year.');
    d.h('Net equity');
    d.p('The owner’s net equity is the home’s value less selling costs and the loan still owed, plus cash. The renter has no home, so it is cash alone.');
    d.math('own'); d.math('rent');
    d.where([['Et', 'net equity of owning and of renting at the end of year t'], ['V', 'the home’s value'], ['s', 'selling cost, as a share of the value'], ['B', 'the loan still owed'], ['Ct', 'each path’s cash']]);
    d.h('Cash month by month');
    d.p('The owner pays the deposit and setup costs out of the starting cash on the first day, and the renter keeps all of it. Every month each path earns interest on its cash, receives the budget and pays its outgoings.');
    d.math('open'); d.math('cash');
    d.where([['C0', 'starting cash'], ['D', 'the deposit plus setup costs'], ['Cm', 'a path’s cash at the end of month m'], ['i', 'the savings rate a year'], ['Am', 'the budget for the month'], ['Om', 'the path’s outgoings that month']]);
    var sole = n === 1 && !x.out.length;
    d.h('One budget and one starting cash');
    d.p(sole ? 'Both paths are given the same money.' : 'Every scenario is given the same money, so none gains from having more to spend.',
        x.budget.set ? 'The monthly budget is the one entered.' : 'With no budget entered, each month’s budget is what the ' + (sole ? 'dearer path' : 'dearest scenario') + ' needs that month.',
        x.cash.set ? 'The starting cash is the figure entered.' : 'With no starting cash entered, it is the largest need of ' + (sole ? 'either path' : 'any scenario') + ' on the first day: a deposit and setup costs, or a first year of rent.');
    var fx = x.multi ? 'fx' : '';
    if(!x.budget.set) d.math('budget' + fx);
    if(!x.cash.set) d.math('start' + fx);
    if(!x.budget.set || !x.cash.set) d.where([!x.budget.set && ['Ojm', 'what scenario j needs in month m: the repayment at the top of any floating range plus owning costs, or rent plus renting costs'], !x.cash.set && ['Nj', 'what scenario j needs up front'], x.multi && (!x.budget.set || !x.cash.set) && ['fjm', 'units of the currency of scenario j per unit of the base at month m']].filter(Boolean));
    if(x.multi){
      d.h('Exchange rates');
      d.p('Each year’s balances are turned into ' + x.base + ' at the rate for that year end. Accumulated cost is turned into ' + x.base + ' cost by cost, at the rate on the day each is paid {ref:ias}.',
        from.taken.length && 'Today’s ' + (from.taken.length === 1 ? 'rate' : 'rates') + ' for ' + R.list(from.taken) + ' against ' + x.base + (from.taken.length === 1 ? ' is' : ' are') + ' from published daily rates {ref:rates}.',
        from.typed.length && 'Today’s ' + (from.typed.length === 1 ? 'rate' : 'rates') + ' for ' + R.list(from.typed) + ' against ' + x.base + ' ' + (from.typed.length === 1 ? 'was' : 'were') + ' entered for this comparison.');
      d.math('base');
      d.where([['xbase', 'an amount in the base currency at the end of year t'], ['fjm', 'units of the currency of scenario j per unit of the base at month m']]);
      if(x.path === 'parity'){
        d.p(x.money.length > 2 ? 'After today each rate moves by the gap between its currency’s savings rate and the base’s, so cash held in any of these currencies is worth the same.'
          : 'After today the rate moves by the gap between the two savings rates, so cash held in either currency is worth the same.');
        d.math('parity'); d.where([['ij', 'savings rates of the scenario’s currency and of the base']]);
      } else if(x.path === 'trend'){
        d.p('After today each currency moves against the base by the yearly change entered for it.');
        d.math('trend'); d.where([['aj', 'the yearly change of the currency against the base, negative for a fall']]);
      } else d.p('Each rate is held at today’s for the whole run.');
    }
    if(loans.length){
      d.h('The loan');
      d.p('The loan is the part of the price the deposit does not cover.', pi && 'A principal and interest repayment pays that month’s interest first and the rest reduces the balance.', io && 'An interest-only loan pays the interest each month, and the balance is paid from cash when the term ends.', x.detailed.mortgage && 'A floating period runs at the middle of its range.');
      d.math('loan'); if(pi){ d.math('pay'); d.math('bal'); } if(io) d.math('io');
      d.where([['L', 'the loan'], ['P', 'property price'], ['d', 'down payment, as a share'], ['M', 'monthly repayment'], ['r', 'the mortgage rate a year, divided by 12'], pi && ['n', 'months in the loan term'], pi && ['Bm', 'the balance after month m']].filter(Boolean));
    }
    d.h('Home value, rent and costs');
    d.p('A home grows once a year, and rent steps up once a year. A cost entered as an amount grows at its own rate, and one entered as a share follows the home’s value or the rent.');
    d.math('value'); d.math('rentm');
    d.where([['V', 'the home’s value after t years'], ['P', 'property price'], ['g', 'house price growth'], ['Rt', 'rent a month in year t'], ['R1', 'rent a month in the first year'], ['gR', 'rent growth']]);
    d.h('Accumulated cost');
    d.p('Accumulated cost adds up what a path pays and does not get back: for the owner ' + (!loans.length ? 'the setup costs and the costs of owning' : 'the setup costs, the costs of owning and the loan’s ' + (loans.some(function(s){ return !s.costInterestOnly; }) ? 'interest, or its whole repayments where the scenario counts them' : 'interest, not the principal repaid')) + '; for the renter the rent and the costs of renting.');

    /* ── 3 ── */
    d.section('Assumptions');
    d.p('These points apply to this comparison and shape its figures.');
    d.h(sole ? 'Money and saving' : 'Shared by every scenario');
    var b = x.budget, BUDGET = b.hi - b.lo < 0.5 ? full(b.lo) + ' a month' : 'between ' + full(b.lo) + ' and ' + full(b.hi) + ' a month';
    d.bullets([
      'The run is ' + yrs(H) + (sole ? '.' : ' for every scenario.'),
      b.set ? 'The monthly budget entered, ' + full(b.entered) + (b.growth ? ', rising ' + pc(b.growth) + ' a year,' : ',') + ' is paid to ' + (sole ? 'both paths.' : 'each path in every scenario.') + overBudget()
        : 'No budget was entered, so it follows the ' + (sole ? 'dearer path' : 'dearest scenario') + (b.outside ? ', counting what is left out of the comparison: ' : ': ') + BUDGET + '.',
      x.cash.set ? 'Every path starts with ' + full(x.cash.amount) + ', as entered.' : x.cash.amount < 0.5 ? 'No scenario needs cash up front, so none starts with any.' : 'No starting cash was entered, so every path starts with ' + full(x.cash.amount) + cashFrom(),
      !x.multi ? 'Savings earn ' + pc(x.rfr) + ' a year, compounded monthly and untaxed, on every path.' : 'Savings earn each currency’s own rate, compounded monthly and untaxed: ' + R.list(x.money.map(function(m){ return pc(m.rfr) + ' in ' + m.cur; })) + '.',
      x.multi && (x.path === 'parity' ? 'Exchange rates move by the gap between those savings rates.' : x.path === 'hold' ? 'Exchange rates stay at today’s for the whole run.' : 'Exchange rates move by the yearly change entered: ' + R.list(x.money.filter(function(m){ return !m.base; }).map(function(m){ return m.cur + ' ' + (m.trend < 0 ? 'falls ' + pc(-m.trend) : m.trend > 0 ? 'rises ' + pc(m.trend) : 'holds') + (m.trend ? ' a year' : ''); })) + ' against ' + x.base + '.'),
      money0
    ]);
    function cashFrom(){
      var by = x.out.filter(function(o){ return o.name === x.cash.from; })[0];
      if(by) return ', what ' + q(by) + ' needs up front, although it is left out of the comparison.';
      return sole ? ', what it needs up front.' : ', what the dearest scenario needs up front.';
    }
    function overBudget(){
      var who = [['own', 'owning'], ['rent', 'renting']].filter(function(w){ return x.over[w[0]]; });
      if(!who.length) return ' It covers every path’s costs in every year.';
      return ' A path that costs more than the budget pays the rest from its cash, which first happens ' + R.list(who.map(function(w){ return 'in year ' + x.over[w[0]].year + ' for ' + w[1]; })) + '.';
    }
    d.h(sole ? 'The home' : 'Each home');
    d.bullets([
      (sole ? 'Growth, rent and costs are those' : 'Growth, rents and costs are each scenario’s own,') + ' set out in {sec:Input Data}, and hold in every year.',
      'Net equity counts a home as sold in that year, less its selling costs. No tax is taken on the gain.',
      loans.length && 'There is no refinancing, offset account, extra repayment or lender’s mortgage insurance.'
    ]);

    /* ── 4 ── */
    d.section('Input Data');
    // Homes of the Quick Start: their figures come from public data, which the report cites.
    var found = global.RvoReport.collectedAll(x.cols.map(function(c){ return c.state; })), sets = x.cols.map(function(c, i){ return { c: c, set: found[i] }; }).filter(function(s){ return s.set; }), cited = {}, keys = [];
    var once = function(v, i, a){ return a.indexOf(v) === i; }, homes = sets.map(function(s){ return 'a ' + global.RVO_QS.type(s.set.type).name.en.toLowerCase() + ' in ' + s.set.city; }).filter(once), dates = sets.map(function(s){ return s.set.month; }).filter(once);
    sets.forEach(function(s){ s.set.sources.forEach(function(q){ if(cited[q.url]) return; cited[q.url] = 1; keys.push('home' + keys.length); d.source(keys[keys.length - 1], q.name.replace(/\.$/, '') + '.', q.url); }); });
    d.p('These are the inputs of the ' + (n === 1 ? 'scenario.' : 'scenarios compared.') + (x.multi ? ' Each scenario’s amounts are in its own currency.' : ''),
      sets.length > 0 && (sets[0].set.whole ? 'The price, the rent, the costs, the rates and the loan terms' : 'The price and the rent') + (sets.length === n ? n === 1 ? '' : ' of every scenario' : ' of ' + R.list(sets.map(function(s){ return q(s.c); }))) + ' are the tool’s figures for ' + R.list(homes) + (dates.length === 1 ? ' as of ' + MONTHS[dates[0].slice(5) - 1] + ' ' + dates[0].slice(0, 4) : '') + ', drawn from public sources {ref:' + keys.join(',') + '}' + (sets.length && sets[0].set.whole ? ' and estimated where none gives a figure' : '') + '.');
    var inp = x.inputs, FREQ = { yearly: 'a year', monthly: 'a month', weekly: 'a week' };
    var LABEL = { currency: 'Currency', fxRate: 'Exchange rate today', price: 'Property price', deposit: 'Down payment', loanType: 'Mortgage type', costCounts: 'Accumulated cost counts', rate: 'Mortgage rate', periods: 'Mortgage rate schedule', term: 'Mortgage term',
                  growth: 'House price growth', selling: 'Selling cost', setup: 'Setup cost', owning: 'Ongoing costs of owning', setupList: 'Setup costs', owningList: 'Ongoing costs of owning', rent: 'Rent', rentGrowth: 'Rent growth', renting: 'Ongoing costs of renting', rentingList: 'Ongoing costs of renting' };
    function show(key, v, c){
      var p = x.multi ? c.cur + ' ' : cur;
      if(v === null) return 'not used';
      if(key === 'currency') return v;
      if(key === 'fxRate') return R.group(v, v >= 100 ? 0 : 4).replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '') + ' per ' + x.base;
      if(key === 'price') return full(v, p);
      if(key === 'deposit') return pc(v);
      if(key === 'loanType') return v === 'io' ? 'Interest only' : 'Principal and interest';
      if(key === 'costCounts') return v === 'interest' ? 'Interest only' : 'Whole repayments';
      if(key === 'rate' || key === 'growth' || key === 'rentGrowth') return pc(v) + ' a year';
      if(key === 'selling') return pc(v);
      if(key === 'term') return yrs(v);
      if(key === 'periods') return v.map(function(q){ return (q.max - q.min > 1e-9 ? pc(q.min) + ' to ' + pc(q.max) + ' floating' : pc(q.min)) + ' to year ' + q.to; }).join('; ');
      if(key === 'rent') return full(v.amount, p) + ' ' + FREQ[v.freq];
      var of = /setup/.test(key) ? ' of the price' : /rent/i.test(key) ? ' of the yearly rent' : ' of the home’s value a year';
      function one(i){ return i.basis === 'pct' ? pc(i.amount) + of : full(i.amount, p) + (i.basis === 'fixed' ? '' : ' ' + FREQ[i.basis]) + (i.inflation ? ', rising ' + pc(i.inflation) + ' a year' : ''); }
      if(Array.isArray(v)) return v.length ? v.map(function(i){ return (i.name ? i.name + ': ' : '') + one(i); }).join('; ') : 'none';
      return one(v);
    }
    if(inp.same.length){
      d.h(n === 1 ? 'The scenario' : 'The same in every scenario');
      d.pairs(inp.same.map(function(r){ return [LABEL[r.key], show(r.key, r.value, r.col)]; }));
    }
    if(inp.diff.length){
      d.h('What differs');
      d.p('{tab:differs} lists only the inputs on which the scenarios differ, best first.');
      var PER = 4;
      for(var from = 0; from < n; from += PER){
        var part = C.slice(from, from + PER);
        d.table('differs', { caption: 'Inputs that differ between scenarios', more: from > 0, cols: [{ head: 'Input', left: true }].concat(part.map(function(c){ return { head: short(c.name), left: true }; })),
          rows: inp.diff.map(function(r){ return [LABEL[r.key]].concat(part.map(function(c, k){ return show(r.key, r.values[from + k], c); })); }) });
      }
    } else if(n > 1) d.p('The ' + COUNT(n) + ' scenarios have the same inputs.');

    /* ── 5 ── */
    d.section('Results');
    d.p(money0);
    d.metrics([
      { label: n === 1 ? 'Owning net equity' : 'Highest owning net equity', value: money(top.own), sub: x.topTies > 1 ? (x.topTies === n ? 'in every scenario' : x.topTies + ' scenarios level') : n > 1 ? short(top.name) : 'after ' + yrs(H) },
      { label: n === 1 ? 'Renting net equity' : 'Highest renting net equity', value: money(x.bestRent.value), sub: x.bestRent.cols.length === n && n > 1 ? 'in every scenario' : x.bestRent.cols.length > 1 ? x.bestRent.cols.length + ' scenarios level' : n > 1 ? short(x.bestRent.cols[0].name) : 'after ' + yrs(H) },
      n === 1 ? { label: 'Owning less renting', value: money(top.diff), sub: 'after ' + yrs(H) } : { label: 'Owning ends ahead in', value: x.ownWins.length + ' of ' + n, sub: 'scenarios' },
      { label: 'Starting cash', value: money(x.cash.amount), sub: 'on every path' }
    ]);
    // A difference in a table is that of the two figures as printed.
    function gap(a, b){ var v = Math.round(a) - Math.round(b); return (v > 0 ? '+' : '') + full(v); }
    d.p('{tab:rank} gives ' + (n > 1 ? 'each scenario' : 'the figures') + ' at year ' + H + (n > 1 ? ', ordered by owning’s net equity.' : '.'));
    d.table('rank', { caption: 'Net equity at year ' + H, cols: [{ head: 'Scenario', left: true }, { head: 'Own' }, { head: 'Rent' }, { head: 'Own less\nRent' }, { head: 'Owning ahead\nfor good from' }],
      rows: C.map(function(c){ return [short(c.name), full(c.own), full(c.rent), gap(c.own, c.rent), c.since === null ? 'never' : 'year ' + Math.max(1, c.since)]; }),
      note: C.some(function(c){ return c.since === null; }) ? '“Never” means renting is ahead, or the two are level, at year ' + H + '.' : '' });

    var pics = F.draw(R, x, { x: 'Year', wealthY: 'Net equity (' + cur + ' ', costY: 'Accumulated cost (' + cur + ' ', renting: 'Renting, every scenario (dashed)', own: 'Owning (solid)', rent: 'Renting (dashed)', short: short,
      num: function(v, k){ return R.group(v, k); }, units: ['', 'thousand', 'million', 'billion'] });

    d.h('Net equity');
    d.p('{fig:wealth} follows net equity from the first day to year ' + H + (n > 1 ? ', one colour for each scenario.' : '.'));
    d.fig('wealth', pics.wealth, 'Net equity by year');
    d.p(n > 1 && spread(), x.spread.max >= 0.5 && x.twins.map(function(t){ return 'The owning lines of ' + names(t) + ' lie on each other.'; }).join(' '), breaks());
    function spread(){
      var s = x.spread;
      if(s.max < 0.5) return 'The owning lines lie on each other in every year.';
      return 'The owning lines are furthest apart ' + (s.at === H ? 'at the end, by ' + full(s.max) + '.' : 'in year ' + s.at + ', by ' + full(s.max) + ', and ' + (s.end < 0.5 ? 'meet again by the end.' : full(s.end) + ' apart at the end.'));
    }
    function breaks(){
      var flips = C.filter(function(c){ return c.lead.turns.length > 1 || (c.lead.turns.length === 1 && c.lead.way !== 'a'); });
      var by = {}, never = [];
      C.forEach(function(c){ if(c.since === null) never.push(c); else (by[Math.max(1, c.since)] = by[Math.max(1, c.since)] || []).push(c); });
      var out = [], years = Object.keys(by).map(Number).sort(function(a, b){ return a - b; });
      if(years.length){
        out.push(n === 1 ? 'Owning is ahead for good from year ' + years[0] + '.' : 'Owning is ahead for good from ' + R.list(years.map(function(y){ return 'year ' + y + ' in ' + (by[y].length === n ? 'every scenario' : by[y].length > 3 ? COUNT(by[y].length) + ' scenarios' : names(by[y])); })) + '.');
      }
      var plain = never.filter(function(c){ return !c.lead.up; });
      if(plain.length) out.push(n === 1 ? 'Owning is never ahead.' : plain.length === n ? 'Owning is never ahead in any scenario.' : 'It is never ahead in ' + names(plain) + '.');
      flips.forEach(function(c){
        out.push((n === 1 ? 'The lead changes: ' : 'In ' + q(c) + ' the lead changes: ') + R.list(c.lead.turns.map(function(t){ return (t.to === 'a' ? 'owning' : 'renting') + ' goes ahead in year ' + t.year; })) + '.');
      });
      never.forEach(function(c){ if(c.lead.up && !c.lead.turns.length) out.push((n === 1 ? 'Owning' : 'In ' + q(c) + ' owning') + ' leads for a time, and the two finish level.'); });
      return out.join(' ');
    }

    d.h('Accumulated cost');
    d.p('{fig:cost} adds up what each path has paid and not got back.');
    d.fig('cost', pics.cost, 'Accumulated cost by year');
    function range(key, who){
      var v = C.map(function(c){ return c[key]; }), lo = Math.min.apply(null, v), hi = Math.max.apply(null, v);
      if(n === 1) return who + ' has cost ' + full(lo);
      return hi - lo < 0.5 ? who + ' has cost ' + full(lo) + ' in every scenario' : 'what ' + who + ' has cost runs from ' + full(lo) + ' in ' + q(C[R.argmin(v)]) + ' to ' + full(hi) + ' in ' + q(C[R.argmax(v)]);
    }
    d.p('By year ' + H + ', ' + range('costOwn', 'owning') + '. ' + R.cap(range('costRent', 'renting')) + '.');
    var sameCost = C.every(function(c){ return Math.abs(c.costOwn - top.costOwn) < 0.5 && Math.abs(c.costRent - top.costRent) < 0.5; });
    if(n > 1 && sameCost) return;
    d.p('{tab:cost} gives ' + (n > 1 ? 'each scenario’s' : 'the') + ' figures.');
    d.table('cost', { caption: 'Accumulated cost by year ' + H, cols: [{ head: 'Scenario', left: true }, { head: 'Own' }, { head: 'Rent' }, { head: 'Own less\nRent' }],
      rows: C.map(function(c){ return [short(c.name), full(c.costOwn), full(c.costRent), gap(c.costOwn, c.costRent)]; }) });
  }

  global.ToolReport.define('rentvsownhouse/sensitivity', { name: 'Rent vs Own: Sensitivity Tool', advice: 'financial, investment, tax, credit or property', disclaimer: 'The results are an estimate under the assumptions in section 3. A projection is not a prediction.', write: write });
})(window);
