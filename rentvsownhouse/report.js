/* The downloaded report in English: its sentences, headings and table labels. Every figure in it comes from
   report-facts.js, which is loaded first and names each one. How a report is written: _ref/report-guide.md. */
(function(global){
  'use strict';
  var F = global.RvoFacts;

  function write(d, input, R){
    var x = F.facts(input), H = x.H, m = x.mort, L = x.lead, rtb = x.rtb, cur = x.cur;
    // Money: in full for tables and inputs, and rounded for a sentence, with "about" where rounding changed it.
    function full(v){ return (v <= -0.5 ? '−' : '') + cur + R.group(Math.abs(v)); }
    function near(v){ var a = Math.abs(v); return a >= 1e12 ? Math.round(v / 1e10) * 1e10 : a >= 999.5e6 ? Math.round(v / 1e8) * 1e8 : a >= 999.5e3 ? Math.round(v / (a >= 9.95e6 ? 1e6 : 1e5)) * (a >= 9.95e6 ? 1e6 : 1e5) : R.near(v); }
    function money(v){ var n = near(v), a = Math.abs(n); return a < 0.5 ? cur + '0' : a >= 1e12 ? (n < 0 ? '−' : '') + cur + R.group(a / 1e12, 2).replace(/\.?0+$/, '') + ' trillion' : R.money(n, cur); }
    function ab(v){ return (Math.abs(near(v) - v) >= 0.5 ? 'about ' : '') + money(v); }
    function pc(v){ return R.group(v, 2).replace(/\.?0+$/, '') + '%'; }
    // A price in a sentence: in words only where nothing is rounded away.
    function priced(v){ return Math.abs(near(v) - v) < 0.5 ? money(v) : full(v); }
    function article(s){ return (/^(8|1[18](?![\d]))/.test(s.replace(/^\D+/, '')) ? 'an ' : 'a ') + s; }
    function yrs(n){ return n === 1 ? 'one year' : n + ' years'; }
    function aYear(n){ return 'year ' + n; }
    var rentFree = x.rent.month < 0.5, grows = function(g, what){ return g > 0 ? what + ' rises ' + pc(g) + ' a year' : g < 0 ? what + ' falls ' + pc(-g) + ' a year' : what + ' stays flat'; };
    var IN = !x.today ? 'in the money of each year' : x.infl > 0 ? 'in today’s money' : 'with prices held still';
    var PERIOD = m.periods.filter(function(p){ return p.from <= Math.min(H, m.term); });
    function rateOf(p){ return p.max - p.min > 1e-9 ? pc(p.min) + ' to ' + pc(p.max) + ' floating' : pc(p.min) + ' fixed'; }
    var way = L.way, gap = Math.abs(x.end.diff), big = Math.max(Math.abs(x.end.own), Math.abs(x.end.rent), 1), slight = way !== 'tie' && gap < 0.02 * big;
    var NAME = { a: 'owning', b: 'renting' }, turns = L.turns;

    d.cover({ title: 'Rent or Own', subtitle: R.cap(article(priced(x.price))) + ' home, bought or ' + (rentFree ? 'lived in rent-free' : 'rented') + ' over ' + yrs(H),
              of: ['Plan', full(x.price) + ' home, ' + (rentFree ? 'no rent' : full(x.rent.month) + ' a month in rent') + (rtb ? ', Rent-Then-Buy at year ' + rtb.year : '')] });

    /* ── 1 ── */
    d.section('Executive Summary');
    var START = x.cash.amount < 0.5 ? (rtb ? 'None of the three paths needs cash to start. All three have' : 'Neither path needs cash to start. Both have') + ' the same monthly housing budget, and whatever a path does not spend is saved.'
      : (rtb ? 'All three paths start' : 'Both paths start') + ' with the same cash, ' + ab(x.cash.amount) + ', and have the same monthly housing budget. Whatever a path does not spend is saved.';
    d.p('A household can buy ' + article(priced(x.price)) + ' home or ' + (rentFree ? 'live in one like it without paying rent.' : 'rent one like it at ' + full(x.rent.month) + ' a month.'),
        rtb && 'A third path rents for ' + yrs(rtb.year) + ' and then buys.', START,
        'This study follows ' + (rtb ? 'all three' : 'the two') + ' over ' + yrs(H) + ', ' + IN + '.');

    function answer(){
      if(way === 'tie') return 'After ' + yrs(H) + ' the two are level, each with a net equity of ' + ab(x.end.own) + '. Net equity is the cash a path would hold if its home, where it has one, were sold and the loan paid off.';
      var w = way === 'a' ? x.end.own : x.end.rent, l = way === 'a' ? x.end.rent : x.end.own;
      return R.cap(NAME[way]) + ' ends ' + (slight ? 'ahead, though only just' : 'ahead') + ': after ' + yrs(H) + ' its net equity is ' + ab(w) + ', against ' + ab(l) + ' for ' + NAME[way === 'a' ? 'b' : 'a'] + '. Net equity is the cash a path would hold if its home, where it has one, were sold and the loan paid off.';
    }
    d.p(answer());

    // What happens on the way there.
    function behind(){
      return x.start.diff < -0.5 ? 'On the first day renting is ahead by ' + ab(-x.start.diff) + ', which is what ' + (x.setup.total > 0.5 ? (x.selling > 0 ? 'the setup costs and a sale straight after would take' : 'the setup costs take') : 'a sale straight after would take') + ' from a buyer.' : '';
    }
    function widest(side){
      var w = side === 'a' ? L.up : L.down;
      if(!w) return '';
      var held = way === side && gap >= 0.99 * w.v;
      if(L.widens && (w.at === H || held)) return 'The gap widens year after year.';
      if(w.at === H) return R.cap(NAME[side]) + '’s lead is largest at the end, at ' + ab(w.v) + '.';
      return R.cap(NAME[side]) + '’s lead is largest in year ' + w.at + ', at ' + ab(w.v) + (way !== side ? '.' : ab(gap) === ab(w.v) ? ', and is hardly smaller by the end.' : ', and is ' + ab(gap) + ' by the end.');
    }
    function story(){
      if(!L.first) return 'The two are level in every year.';
      if(!turns.length){
        if(way === 'tie') return R.cap(NAME[L.first]) + ' is ahead for part of the run and the two finish level.';
        if(way === 'b') return [behind(), 'Owning never catches up.', widest('b')].filter(Boolean).join(' ');
        return 'Renting is never ahead, from the first year to the last. ' + widest('a');
      }
      if(way !== 'tie' && turns.length === 1){
        if(way === 'a') return [behind(), 'Owning passes it ' + (L.widens ? '' : 'for good ') + 'in year ' + turns[0].year + ' and stays ahead.', L.widens ? 'The gap widens in every year from then on.' : widest('a')].filter(Boolean).join(' ');
        return [behind() || 'Owning starts level with renting.', 'Owning is ahead' + (x.start.diff < -0.5 ? ' for a time' : ' early on') + ', until renting passes it in year ' + turns[0].year + ' and stays ahead.'].join(' ');
      }
      var first = L.first;
      return [behind(), 'The lead changes ' + (turns.length === 1 ? 'once' : turns.length === 2 ? 'twice' : R.count(turns.length) + ' times') + ': ' +
        R.list(turns.map(function(t){ return NAME[t.to] + ' goes ahead in year ' + t.year; })) + '.',
        !turns.length ? R.cap(NAME[first]) + ' leads first.' : '', way === 'tie' ? 'The two finish level.' : ''].filter(Boolean).join(' ');
    }
    d.p(story());

    function holds(){
      var p = x.parts;
      if(way === 'tie' && !L.first) return '';
      var off = [x.selling > 0 && ab(p.selling) + ' in selling costs', p.loanLeft > 0.5 && 'the loan balance of ' + ab(p.loanLeft)].filter(Boolean);
      return 'At the end, the owner holds a home worth ' + ab(p.homeValue) + (p.ownCash > 0.5 ? ' and ' + ab(p.ownCash) + ' in cash' : ' and no cash') + '.' +
        (off.length ? ' A sale would take ' + R.list(off) + ' out of the home’s value.' : '') +
        (p.rentCash > 0.5 ? ' Everything the renter has, ' + ab(p.rentCash) + ', is cash.' : ' The renter has no cash.');
    }
    d.p(holds(),
        rtb && 'Renting for ' + yrs(rtb.year) + ' and then buying ends with ' + ab(rtb.end) + ', ' + third() + '.',
        x.band && floated());
    // The end of the run across the floating range: only the last year is claimed.
    function floated(){
      var hi = x.band.high.own, lo = x.band.low.own, one = ab(hi) === ab(lo), moves = Math.abs(lo - hi);
      var ends = way === 'a' ? 'ends ahead of' : way === 'b' ? 'ends behind' : 'ends level with';
      if(x.band.flips) return one ? 'The loan has a floating rate. It moves owning’s end figure by only ' + ab(moves) + ' across the range, but that is enough to change which side ends ahead.'
        : 'The loan has a floating rate, and the answer depends on where it settles: owning ends between ' + ab(hi) + ' at the top of the range and ' + ab(lo) + ' at the bottom, against ' + ab(x.end.rent) + ' for renting.';
      if(one) return 'The loan has a floating rate. ' + (moves < 0.5 ? 'It does not change owning’s end figure across the range' : 'It moves owning’s end figure by only ' + ab(moves) + ' across the range') + ', and owning still ' + ends + ' renting.';
      return 'The loan has a floating rate. Across its range owning’s net equity at the end lies between ' + ab(hi) + ' and ' + ab(lo) + ', and at either limit owning ' + ends + ' renting.';
    }
    function third(){
      var o = rtb.vsOwn, r = rtb.vsRent, t = 0.5;
      if(Math.abs(o) <= t && Math.abs(r) <= t) return 'the same as the other two';
      if(Math.abs(o) <= t) return 'level with owning from the start';
      if(Math.abs(r) <= t) return 'level with renting throughout';
      if(o > 0 && r > 0) return 'more than either of the other two';
      if(o < 0 && r < 0) return 'less than either of the other two';
      return o > 0 ? 'more than owning from the start but less than renting throughout' : 'more than renting throughout but less than owning from the start';
    }
    d.p('In these figures ' + grows(x.growth, 'the home’s value') + (rentFree ? '' : ', ' + grows(x.rent.growth, 'rent')) + ' and savings earn ' + pc(x.rfr) + ' a year. Each of these holds in every year, and neither side pays tax.',
        '{sec:Assumptions} sets out the rest, and {sec:Results} has the full figures.');

    /* ── 2 ── */
    var detailed = m.detailed, interest = !x.outright && m.costInterestOnly;
    d.section('Methodology');
    d.p('The study runs ' + (rtb ? 'three paths' : 'two paths') + ' month by month for ' + yrs(H) + ' on the same starting cash and the same monthly budget, and asks what each would be worth at the end of each year.');
    d.h('Net equity');
    d.p('The owner’s net equity is the home’s value less selling costs and the loan still owed, plus cash. The renter has no home, so it is cash alone.');
    d.math('own'); d.math('rent');
    d.where([['Et', 'net equity of owning and of renting at the end of year t'], ['V', 'the home’s value'], ['s', 'selling cost, as a share of the value'], ['B', 'the loan still owed'], ['Ct', 'each path’s cash']]);
    d.h('Cash month by month');
    d.p((rtb ? 'All three paths start' : 'Both start') + ' with the same cash. The owner pays the deposit and setup costs out of it on the first day, and the renter keeps all of it. Every month each path earns interest on its cash, receives the budget and pays its outgoings.');
    d.math('open'); d.math('cash');
    d.where([['C0', 'starting cash'], ['D', 'the deposit plus setup costs'], ['Cm', 'a path’s cash at the end of month m'], ['i', 'the savings rate a year'], ['Am', 'the budget for the month'], ['Om', 'the path’s outgoings that month']]);
    if(!x.budget.set){
      d.p('With no budget entered, each year’s budget is what the dearest path needs that year, repayments taken at the top of any floating range. No path then spends more than it receives.');
      d.math(rtb ? 'budget3' : 'budget');
      d.where([['At', 'the monthly budget in year t'], ['Ot', 'monthly outgoings of owning and of renting'], rtb && ['Ortb', 'monthly outgoings of the Rent-Then-Buy path']]);
    }
    if(!x.cash.set){
      d.p('With no starting cash entered, it is the least that covers every path’s needs up front.');
      d.math(rtb ? 'start3' : 'start');
      d.where([['D', 'the deposit plus setup costs'], ['R1', 'rent a month in the first year'], ['h1', 'the costs of renting in the first year'], rtb && ['Crtb', 'the cash the Rent-Then-Buy path needs today to fund its later deposit']]);
    }
    if(!x.outright){
      d.h('The loan');
      d.p('The loan is the part of the price the deposit does not cover.', m.io ? 'An interest-only loan pays the interest each month, and the whole balance is paid from cash when the term ends.' : 'Each monthly repayment pays that month’s interest first and the rest reduces the balance.',
          PERIOD.length > 1 && !m.io && 'When the rate changes, the repayment is worked out again on the balance and the years left.',
          m.floating && 'A floating period runs at the middle of its range, and at both ends of it for the range shown.');
      var zero = !m.io && PERIOD.every(function(p){ return p.max < 1e-9; });
      d.math('loan'); d.math(m.io ? 'io' : zero ? 'pay0' : 'pay'); if(!m.io) d.math('bal');
      d.where([['L', 'the loan'], ['P', 'property price'], ['d', 'down payment, as a share'], ['M', 'monthly repayment'], !zero && ['r', 'the mortgage rate a year, divided by 12'], !m.io && ['n', 'months in the loan term'], !m.io && ['Bm', 'the balance after month m']]);
    }
    d.h('Home value, rent and costs');
    d.p('The home grows once a year, and rent steps up once a year. A cost entered as an amount grows at its own rate, and one entered as a share follows the home’s value or the rent.');
    d.math('value'); if(!rentFree) d.math('rentm');
    d.where([['V', 'the home’s value after t years'], ['P', 'property price'], ['g', 'house price growth'], !rentFree && ['Rt', 'rent a month in year t'], !rentFree && ['R1', 'rent a month in the first year'], !rentFree && ['gR', 'rent growth']]);
    d.h('Accumulated cost');
    d.p('Accumulated cost adds up what a path pays and does not get back. For the owner that is the setup costs, the costs of owning' + (x.outright ? '.' : ' and ' + (interest ? 'the interest on the loan, not the principal repaid.' : 'the whole of each repayment.')),
        'For the renter it is rent and the costs of renting.');
    if(x.today && x.infl > 0){
      d.h('Today’s money');
      d.p('Every figure is read at today’s prices by dividing it by general inflation up to the end of its year. ' + (rtb ? 'Every path shares' : 'Both paths share') + ' the divisor, so which one is ahead does not change.');
      d.math('today');
      d.where([['pi', 'general inflation a year']]);
    }
    if(rtb){
      d.h('Rent-Then-Buy');
      d.p('The third path rents as the renter does until the end of year ' + rtb.year + ', then buys at the price by then with the same deposit share, setup costs scaled to that price and a new loan over the full term.');
      d.math('rtb');
      d.where([['PY', 'the price at purchase'], ['P', 'property price today'], ['g', 'house price growth'], ['Y', 'the year it buys']]);
    }

    /* ── 3 ── */
    d.section('Assumptions');
    d.p('These points apply to this plan and shape its figures.');
    // A cost entered as an amount with no yearly rise stays flat in cash, so "today's prices" would be untrue of it.
    var flat = x.owning.items.concat(x.renting.items).some(function(i){ return i.basis !== 'pct' && !i.inflation; });
    d.h('Money and saving');
    var b = x.budget, BUDGET = b.hi - b.lo < 0.5 ? full(b.lo) + ' a month in every year' : 'between ' + full(b.lo) + ' and ' + full(b.hi) + ' a month';
    d.bullets([
      b.set ? 'The housing budget is the one entered' + (b.growth ? ', rising ' + pc(b.growth) + ' a year' : '') + '. It comes to ' + BUDGET + '.' + overBudget()
        : 'No budget was entered, so it follows the dearest path: ' + BUDGET + '.',
      x.cash.set ? 'Every path starts with ' + full(x.cash.amount) + ', as entered.'
        : x.cash.amount < 0.5 ? 'No path needs cash up front, so none starts with any.' : 'No starting cash was entered, so every path starts with ' + full(x.cash.amount) + ', set by ' + (x.cash.from === 'own' ? 'the deposit and setup costs.' : x.cash.from === 'rent' ? 'the first year of rent and renting costs.' : 'what Rent-Then-Buy needs today for its later purchase.'),
      'Savings earn ' + pc(x.rfr) + ' a year, compounded monthly and untaxed, on every path.',
      x.today ? (x.infl > 0 ? 'Figures are in today’s money, with general prices rising ' + pc(x.infl) + ' a year.' + entered() : 'General inflation is nil, so today’s money and the money of each year read the same.')
        : 'Figures are in the money of each year, as a bank account would show it.'
    ]);
    function overBudget(){
      var o = x.over, who = [['own', 'owning'], ['rent', 'renting'], ['rtb', 'Rent-Then-Buy']].filter(function(w){ return o[w[0]] !== null; });
      if(!who.length) return rtb ? ' It covers every path’s costs in every year.' : ' It covers both paths’ costs in every year.';
      return ' A path that costs more than the budget pays the rest from its cash, which first happens ' + R.list(who.map(function(w){ return 'in year ' + o[w[0]] + ' for ' + w[1]; })) + '.';
    }
    function entered(){
      var out = [];
      if(!flat && !b.set) return ' The amounts entered are today’s prices.';
      out.push(rentFree ? ' The property price entered is today’s.' : ' The property price and rent entered are today’s.');
      if(flat) out.push('A cost entered as an amount with no yearly rise stays the same in cash, so in today’s money it shrinks every year.');
      if(b.set) out.push('The budget entered is cash paid in each year, so in today’s money it ' + (b.growth < x.infl - 1e-9 ? 'is worth less every year.' : b.growth > x.infl + 1e-9 ? 'is worth more every year.' : 'stays the same, below the figure typed.'));
      return out.join(' ');
    }
    d.h('The home');
    d.bullets([
      R.cap(grows(x.growth, 'the home’s value')) + ', the same in every year.',
      x.outright ? 'The home is bought outright, with no loan.'
        : detailed ? 'The ' + full(x.loan) + ' loan is ' + (m.io ? 'interest only' : 'principal and interest') + ' over ' + yrs(m.term) + ': ' + R.list(PERIOD.map(function(p){ return rateOf(p) + ' to year ' + p.to; })) + '.'
        : 'The ' + full(x.loan) + ' loan is at a fixed ' + pc(m.rate) + ', principal and interest over ' + yrs(m.term) + '.',
      m.lumpYear && 'The whole loan falls due in year ' + m.lumpYear + ' and is paid from cash.',
      x.selling > 0 ? 'Net equity counts the home as sold in that year, less ' + pc(x.selling) + ' selling costs. No tax is taken on the gain.' : 'Net equity counts the home as sold in that year with no selling costs. No tax is taken on the gain.',
      !x.outright && 'There is no refinancing, offset account, extra repayment or lender’s mortgage insurance.'
    ]);
    d.h('Renting');
    d.bullets([
      rentFree ? 'No rent is paid, so the renting path stands for living rent-free and saving what is not spent.' : R.cap(grows(x.rent.growth, 'rent')) + ' from ' + full(x.rent.month) + ' a month, and the lease is renewed for the whole run.',
      !x.renting.items.length && 'Renting has no other costs.'
    ]);
    if(rtb){
      d.h('Rent-Then-Buy');
      d.bullets(['It buys at the end of year ' + rtb.year + ' at ' + full(rtb.price) + ', with a ' + pc(x.down) + ' deposit' + (rtb.loan > 0.5 ? ' and a new ' + full(rtb.loan) + ' loan on the same terms as buying today.' : ' and no loan.')]);
    }

    /* ── 4 ── */
    d.section('Input Data');
    // A home of the Quick Start: its figures come from public data, which the report cites.
    var set = global.RvoReport.collected(input.S), MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    if(set) set.sources.forEach(function(s, i){ d.source('home' + i, s.name.replace(/\.$/, '') + '.', s.url); });
    d.p('These are the inputs the study was made with.' + (x.today && x.infl > 0 && !flat ? ' Prices and costs are today’s.' : ''),
      set && 'The price' + (set.whole ? ', the rent, the costs, the rates and the loan terms' : ' and the rent') + ' are the tool’s figures for a ' + global.RVO_QS.type(set.type).name.en.toLowerCase() + ' in ' + set.city + ' as of ' + MONTHS[set.month.slice(5) - 1] + ' ' + set.month.slice(0, 4) + ', drawn from public sources {ref:' + set.sources.map(function(s, i){ return 'home' + i; }).join(',') + '}' + (set.whole ? ' and estimated where none gives a figure' : '') + '.');
    var FREQ = { yearly: 'a year', monthly: 'a month', weekly: 'a week' };
    function costRows(c, kind, pctOf){
      return c.items.map(function(i, k){
        var label = i.name || (c.items.length === 1 ? kind : kind + ' ' + (k + 1));
        var value = i.basis === 'pct' ? pc(i.amount) + ' ' + pctOf : i.basis === 'fixed' ? full(i.amount) : full(i.amount) + ' ' + FREQ[i.basis] + (i.inflation ? ', rising ' + pc(i.inflation) + ' a year' : '');
        return [label, value];
      });
    }
    d.h('Home and mortgage');
    d.pairs([['Property price', full(x.price)], ['Down payment', pc(x.down) + ' (' + full(x.deposit) + ')'],
      !x.outright && ['Mortgage', detailed ? (m.io ? 'Interest only' : 'Principal and interest') : 'Principal and interest, one fixed rate'],
      !x.outright && !detailed && ['Mortgage rate', pc(m.rate) + ' a year'], !x.outright && ['Mortgage term', yrs(m.term)],
      !x.outright && detailed && ['Accumulated cost counts', m.costInterestOnly ? 'Interest only' : 'Whole repayments'],
      ['House price growth', pc(x.growth) + ' a year'], ['Selling cost', pc(x.selling) + ' of the sale price']].concat(
      !x.outright && detailed ? PERIOD.map(function(p, k){ return ['Rate, years ' + p.from + ' to ' + p.to, rateOf(p)]; }) : []));
    d.h('Costs of owning');
    var own = costRows(x.setup, 'Setup cost', 'of the price').concat(costRows(x.owning, 'Ongoing cost', 'of the home’s value a year'));
    if(own.length) d.pairs(own); else d.p('No costs of owning were entered.');
    d.h('Rent and costs of renting');
    d.pairs([['Rent', full(x.rent.month) + ' a month'], !rentFree && ['Rent growth', pc(x.rent.growth) + ' a year']].concat(costRows(x.renting, 'Renting cost', 'of the yearly rent')));
    d.h('Time, savings and budget');
    d.pairs([['Time horizon', yrs(H)], ['Savings rate', pc(x.rfr) + ' a year'], x.today && ['General inflation', pc(x.infl) + ' a year'],
      ['Initial cash', x.cash.set ? full(x.cash.amount) : 'Automatic'], ['Monthly housing budget', b.set ? full(input.S.monthlyBudget) : 'Automatic'],
      b.set && ['Budget annual increase', pc(b.growth)], rtb && ['Rent-Then-Buy buys at year', String(rtb.year)]]);

    /* ── 5 ── */
    d.section('Results');
    d.p('The figures below are ' + (x.today && x.infl > 0 ? 'in today’s money.' : x.today ? 'at today’s prices, which are held still.' : 'in the money of each year.'));
    var since = way === 'a' ? L.since : null;
    d.metrics([
      { label: way === 'tie' ? 'Difference at the end' : R.cap(NAME[way]) + ' ends ahead by', value: money(gap), sub: 'after ' + yrs(H) },
      { label: 'Owning ahead for good from', value: since === null ? 'Never' : since <= 1 && !turns.length ? 'Year 1' : 'Year ' + since, sub: since === null ? (way === 'tie' ? 'level at the end' : 'renting is ahead at the end') : 'and in every year after' },
      { label: 'Starting cash', value: money(x.cash.amount), sub: 'on every path' },
      { label: 'Housing budget', value: b.hi - b.lo < 0.5 ? full(b.lo) : money(b.lo) + ' to ' + money(b.hi), sub: 'a month' }
    ]);
    var pics = F.draw(R, x, { x: 'Year', wealthY: 'Net equity (' + cur + ' ', costY: 'Accumulated cost (' + cur + ' ', own: 'Own', rent: 'Rent', rtb: 'Rent-Then-Buy',
      num: function(v, k){ return R.group(v, k); }, units: ['', 'thousand', 'million', 'billion'] });

    d.h('Net equity');
    d.p('{fig:wealth} follows the net equity of ' + (rtb ? 'the three paths' : 'the two paths') + ' from the first day to year ' + H + '.' + (x.band ? ' The shaded band on owning is its range across the floating rate.' : ''));
    d.fig('wealth', pics.wealth, 'Net equity by year');
    d.p(crossings(), widestBoth(), x.lead.way === 'tie' ? 'Both end at ' + full(x.end.own) + '.' : 'At the end owning has ' + full(x.end.own) + ' and renting ' + full(x.end.rent) + '.',
        rtb && 'The Rent-Then-Buy path buys at the end of year ' + rtb.year + ' and finishes with ' + full(rtb.end) + '.');
    function crossings(){
      if(!L.first) return 'The two lines lie on each other.';
      if(!turns.length){
        var s = x.start.diff < -0.5 ? 'at the start' : 'from the first year';
        return way === 'b' ? 'The lines never cross: renting is ahead ' + s + ' and stays so.' : way === 'a' ? 'Owning is ahead from the first year on.' : R.cap(NAME[L.first]) + ' leads for part of the run and the lines end together.';
      }
      return turns.map(function(t, k){ return NAME[t.to] + ' passes ' + NAME[t.to === 'a' ? 'b' : 'a'] + ' in year ' + t.year; }).reduce(function(a, q, k){ return a + (k ? ', and ' : '') + (k ? q : R.cap(q)); }, '') + '.';
    }
    function widestBoth(){
      var out = [];
      if(L.down && L.down.v >= 0.5 && !(L.down.at === 0 && way === 'a' && L.down.v < 0.02 * big)) out.push('renting’s largest lead is ' + full(L.down.v) + (L.down.at === 0 ? ' on the first day' : ' in year ' + L.down.at));
      if(L.up && L.up.v >= 0.5) out.push('owning’s is ' + full(L.up.v) + ' in year ' + L.up.at);
      if(!out.length) return '';
      if(out.length === 1) return R.cap(L.up && L.up.v >= 0.5 ? 'owning’s largest lead is ' + full(L.up.v) + ' in year ' + L.up.at : out[0]) + '.';
      return R.cap(out.join(', and ')) + '.';
    }

    d.h('Accumulated cost');
    d.p('{fig:cost} adds up what each path has paid and not got back.' + (x.outright ? '' : interest ? ' The owner’s line leaves out the principal repaid.' : ' The owner’s line counts whole repayments.'));
    d.fig('cost', pics.cost, 'Accumulated cost by year');
    var C = x.costLead, WHO = { a: 'renting', b: 'owning' };
    function costStory(){
      var T = C.turns;
      if(!C.first) return 'The two paths have paid the same in every year.';
      var s = T.length ? R.cap(WHO[C.first]) + ' is the cheaper path at first. ' + T.map(function(t){ return WHO[t.to] + ' becomes the cheaper path in year ' + t.year; }).reduce(function(a, q, k){ return a + (k ? ', and ' : '') + (k ? q : R.cap(q)); }, '') + '.'
        : C.way === 'tie' ? R.cap(WHO[C.first]) + ' is the cheaper path for part of the run.' : R.cap(WHO[C.way]) + ' is the cheaper path in every year' + (C.level ? ' in which the two differ.' : '.');
      return s;
    }
    d.p(costStory(), 'By year ' + H + ' owning has cost ' + full(x.end.costOwn) + (rtb ? ', renting ' + full(x.end.costRent) + ' and Rent-Then-Buy ' + full(x.end.costRtb) : ' and renting ' + full(x.end.costRent)) + '.');

    d.h('The last year side by side');
    d.p('{tab:side} puts the paths side by side at year ' + H + '.');
    var three = function(label, a, b, c){ return [label, a, b].concat(rtb ? [c] : []); };
    d.table('side', { caption: 'The paths at year ' + H, cols: [{ head: '', left: true }, { head: 'Own' }, { head: 'Rent' }].concat(rtb ? [{ head: 'Rent-Then-Buy' }] : []), total: 1, rows: [
      three('Home value', full(x.parts.homeValue), 'none', rtb && full(input.rtbRows[H].rtbPropValue)),
      three('Loan still owed', full(x.parts.loanLeft), 'none', rtb && full(input.rtbRows[H].rtbPrincipal)),
      three('Selling cost', full(x.parts.selling), 'none', rtb && full(input.rtbRows[H].rtbPropValue * x.selling / 100)),
      three('Cash', full(x.parts.ownCash), full(x.parts.rentCash), rtb && full(input.rtbRows[H].rtbCash2)),
      three('Accumulated cost', full(x.end.costOwn), full(x.end.costRent), rtb && full(x.end.costRtb)),
      three('Net equity', full(x.end.own), full(x.end.rent), rtb && full(x.end.rtb))], note: 'Net equity is home value less the loan and selling cost, plus cash.' });
    // A floating rate is read at the middle of its range, as every table and line is.
    function repayment(){
      var p = m.payMid || m.pay, lead = m.payMid ? 'At the middle of the floating range the' : 'The';
      if(p.hi - p.lo <= 0.5) return lead + ' monthly repayment is ' + full(p.lo) + '.';
      var span = m.term < H ? 'the loan’s ' + yrs(m.term) : 'the ' + yrs(H);
      return lead + ' monthly repayment runs from ' + full(p.lo) + ' to ' + full(p.hi) + ' over ' + span + (x.today && x.infl > 0 ? ', in today’s money.' : '.');
    }
    if(!x.outright) d.p(repayment(),
      m.paidOff && !m.io && 'The loan is paid off in year ' + m.term + ', after which owning costs only its running costs.');

    d.h('Year by year');
    d.p('{tab:years} gives the cash, the loan, the home and the net equity over the run.');
    d.table('years', { caption: 'Cash, loan, home value and net equity', cols: [{ head: 'Year', left: true }, { head: 'Own:\ncash' }, { head: 'Own:\nloan left' }, { head: 'Own:\nhome value' }, { head: 'Own:\nnet equity' }, { head: 'Rent:\nnet equity' }].concat(rtb ? [{ head: 'Rent-Then-Buy:\nnet equity' }] : []),
      rows: x.table.map(function(q){ return [String(q.year), full(q.ownCash), full(q.loan), full(q.home), full(q.own), full(q.rent)].concat(rtb ? [full(q.rtb)] : []); }),
      note: (H > 10 ? 'Every fifth year and the last. ' : '') + 'The renter’s net equity is its cash.' });
  }

  global.ToolReport.define('rentvsownhouse', { name: 'Rent vs Own Home', advice: 'financial, investment, tax, credit or property', disclaimer: 'The results are an estimate under the assumptions in section 3. A projection is not a prediction.', write: write });
})(window);
