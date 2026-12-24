/* The downloaded report in English: its sentences, headings and table labels. Every figure and name in it
   comes from report-facts.js, which is loaded first and names each one. How a report is written:
   _ref/report-guide.md. */
(function(global){
  'use strict';
  var F = global.GitcReport;

  function write(d, input, R){
    var x = F.facts(input), C = x.chart, money = x.money;
    var PER = x.per === 'month' ? 'a month' : 'a year';
    var pics = F.draw(R, x, input, { xAxis: 'Gross pay a year', xAxisCur: function(cur){ return 'Gross pay a year (' + cur + ')'; }, yPct: 'Share of gross pay taken home',
      yAmount: function(cur){ return 'Take-home pay a year (' + cur + ')'; }, series: title, pctTick: function(n){ return n + '%'; } });

    function title(j){ return 'Job ' + j.n + ': ' + j.place; }
    function name(j){ return 'job ' + j.n + ' (' + j.place + ')'; }
    function Name(j){ return R.cap(name(j)); }
    function jobs(idx){ return idx.length === 1 ? name(x.jobs[idx[0]]) : 'jobs ' + R.list(idx.map(function(i){ return String(x.jobs[i].n); })); }
    function about(v, cur){ var n = R.near(v); return (Math.abs(n - v) >= 0.5 ? 'about ' : '') + money(Math.abs(v) < 0.5 ? 0 : n, cur); }
    function full(v, cur){ return money(Math.abs(v) < 0.5 ? 0 : v, cur); }
    function pc(s){ var p = 100 * s; return (Math.abs(p - Math.round(p)) > 0.05 && ((p > 0 && p < 1) || (p > 99 && p < 101)) ? p.toFixed(1) : String(Math.round(p))) + '%'; }
    function pc1(s){ return s == null ? '–' : (100 * s).toFixed(1) + '%'; }
    function none(v){ return Math.abs(v) < 0.5; }
    // Words written for the screen, set for a report.
    function clean(s){ return String(s).replace(/\s*Set it under Details\./, '').replace(/Where you live/g, 'Place of residence').replace(/\bArt\. /g, 'Article ').replace(/\byour\b/g, 'the').replace(/(is|are) not loaded/g, '$1 not included').replace(/not loaded here/g, 'not included'); }
    function end(s){ return /[.!?]$/.test(s) ? s : s + '.'; }
    function entered(j){ return money(j.amount, j.cur) + (j.period === 'monthly' ? ' a month' : ' a year'); }
    function pay(j){ return j.dir === 'net' ? 'is to leave take-home pay of ' + entered(j) : 'pays ' + entered(j); }
    var one = x.one, n = x.jobs.length;
    function the(p){ return /^(United |Netherlands)/.test(p) ? 'the ' + p : p; }
    var places = x.jobs.map(function(j){ return j.place; });
    var samePlace = places.every(function(p){ return p === places[0]; });
    var best = x.best, next = x.next;
    var out = x.jobs.filter(function(j){ return !j.ok; }), idle = x.ok.filter(function(j){ return !j.paid; });
    var assumed = x.ok.some(function(j){ return j.rules.some(function(l){ return l.status === 'assumption' && /^(tax|social|credit)$/.test(l.kind) && l.amount; }); });

    d.cover({ title: 'Take-home Pay Study',
      subtitle: one ? 'A job in ' + the(places[0]) + ': pay, tax and contributions' : R.cap(R.count(n)) + (samePlace ? ' jobs in ' + the(places[0]) : ' jobs compared after tax and contributions'),
      of: ['Jobs', x.jobs.map(function(j){ return j.place + ', ' + (j.dir === 'net' ? 'take-home ' : '') + entered(j); }).join(' · ')] });

    /* ── 1 ── */
    d.section('Executive Summary');
    situation();
    answer();
    why();
    levels();
    reading();

    function situation(){
      var lead = one ? 'This study takes one job and works out what its pay leaves once income tax and compulsory contributions are paid.'
        : 'This study takes ' + R.count(n) + ' jobs' + (samePlace ? ' in ' + the(places[0]) : '') + ' and works out what each leaves once income tax and compulsory contributions are paid.';
      var facts;
      if(one){
        var j = x.jobs[0];
        facts = 'The job is in ' + the(j.place) + ' and ' + pay(j) + (j.dir === 'net' ? '; the question is what gross pay that takes.' : ' before tax.');
      } else if(x.allNet){
        facts = 'Each is asked for the same take-home pay, ' + about(x.paid[0].cmp.target, x.cc) + ' ' + PER + ', so the question is which needs the least gross pay to leave it.';
      } else if(x.twins){
        facts = (n === 2 ? 'Both are' : 'All are') + ' entered alike: ' + (samePlace ? 'each ' : 'each, in ' + the(places[0]) + ', ') + pay(x.jobs[0]) + '.';
      } else if(n === 2){
        facts = Name(x.jobs[0]) + ' ' + pay(x.jobs[0]) + ', and ' + name(x.jobs[1]) + ' ' + pay(x.jobs[1]) + '. The question is which leaves more to live on.';
      } else {
        facts = (samePlace ? '' : 'The jobs are in ' + R.list(places.filter(function(p, i){ return places.indexOf(p) === i; }).map(the)) + '. ') + 'The question is which of them leaves the most to live on.';
      }
      d.p(lead, facts);
    }
    function answer(){
      if(!next){
        var j = best;
        var rest = out.concat(idle);
        d.p(!one && rest.length > 0 && 'Only ' + name(j) + ' has pay to work out' + (idle.length ? ', as ' + jobs(idle.map(idx)) + (idle.length === 1 ? ' has' : ' have') + ' no pay entered.' : '.'),
          j.solved ? 'Leaving that take-home pay takes gross pay of ' + about(j.shown.gross, j.curShown) + ' ' + PER + ', of which ' + pc(j.keep) + ' is kept.'
          : j.keep > 1.0005 ? 'It leaves ' + about(j.shown.net, j.curShown) + ' ' + PER + ', more than the gross pay of ' + full(j.shown.gross, j.curShown) + ', because tax-free payments outweigh what is taken.'
          : j.keep > 0.9995 ? 'It leaves the whole of the gross pay, ' + full(j.shown.gross, j.curShown) + ' ' + PER + '.'
          : 'It leaves ' + about(j.shown.net, j.curShown) + ' ' + PER + ', which is ' + pc(j.keep) + ' of the gross pay.');
        return;
      }
      var cur = x.cc;
      if(x.allNet){
        d.p(x.tie ? (x.tied.length === x.paid.length ? 'They need the same gross pay, ' + about(best.cmp.gross, cur) + ' ' + PER + ' each.' : R.cap(jobs(x.tied.map(idx))) + ' need the least, ' + about(best.cmp.gross, cur) + ' gross pay ' + PER + ' each.')
          : Name(best) + ' needs the least: ' + about(best.cmp.gross, cur) + ' gross pay ' + PER + ', ' + about(x.gap, cur) + ' less than ' + name(next) + ', the next lowest.');
        return;
      }
      if(x.tie){
        d.p(x.twins ? 'They therefore come out the same, each leaving ' + about(best.cmp.net, cur) + ' ' + PER + ', or ' + pc(best.keep) + ' of gross pay.'
          : x.tied.length === x.paid.length ? 'Neither comes out ahead: ' + (x.paid.length === 2 ? 'both leave ' : 'all leave ') + about(best.cmp.net, cur) + ' ' + PER + '.'
          : R.cap(jobs(x.tied.map(idx))) + ' come out level at the top, each leaving ' + about(best.cmp.net, cur) + ' ' + PER + '.');
        return;
      }
      var far = next.cmp.net < 0.1 * best.cmp.net;
      d.p(Name(best) + (x.close ? ' leaves the most, but only just: ' : ' leaves the most: ') + about(best.cmp.net, cur) + ' ' + PER + (far ? ', against ' + about(next.cmp.net, cur) + ' in ' : ', ' + about(x.gap, cur) + ' more than ') + name(next) + (x.paid.length > 2 ? ', the next best.' : '.'));
    }
    function idx(j){ return j.n - 1; }
    function why(){
      var j = best;
      if(!next){
        var t = j.shown.incomeTax, c = j.shown.contrib + j.shown.other, cur = j.curShown;
        var free = x.has.noTax.indexOf(j) >= 0;
        d.p(free && none(c) ? 'No income tax is charged on this pay and nothing is deducted from it.'
          : free ? 'No income tax is charged on it, so contributions and other deductions of ' + about(c, cur) + ' ' + PER + ' are all that is taken.'
          : t < -0.5 ? 'Tax-free payments are larger than the income tax on this pay, by ' + about(-t, cur) + ' ' + PER + (none(c) ? '.' : ', while contributions and other deductions take ' + about(c, cur) + '.')
          : none(t) && none(c) ? 'Nothing is taken from this pay in income tax or contributions.'
          : none(t) ? 'No income tax falls on this pay; contributions and other deductions take ' + about(c, cur) + ' ' + PER + '.'
          : none(c) ? 'Income tax takes ' + about(t, cur) + ' ' + PER + ', and nothing else is deducted from the pay.'
          : 'Of what is taken, income tax is ' + about(t, cur) + ' ' + PER + ' and contributions and other deductions are ' + about(c, cur) + '.',
          j.marginal != null && marginalWords(j));
        return;
      }
      var cur2 = x.cc, a = best, b = next, g = x.lead.gross, s = x.lead.saved;
      if(x.tie){
        d.p(none(a.cmp.taken) ? 'Nothing is taken from the pay in ' + (x.tied.length === 2 ? 'either of them.' : 'any of them.') : !x.twins && 'Tax and contributions take ' + pc(a.takenShare) + ' of the gross pay in ' + name(a) + ' and ' + pc(b.takenShare) + ' in ' + name(b) + '.',
          x.twins && !none(a.cmp.taken) && 'In each, tax and contributions take ' + about(a.cmp.taken, cur2) + ' ' + PER + '.');
        return;
      }
      if(x.allNet){
        d.p('They all have to leave the same amount, so the gap in gross pay is entirely tax and contributions: ' + about(a.cmp.taken, cur2) + ' ' + PER + ' in ' + name(a) + ' and ' + about(b.cmp.taken, cur2) + ' in ' + name(b) + '.');
        return;
      }
      if(none(a.cmp.taken) && none(b.cmp.taken)){
        d.p('Nothing is taken from either pay, so the whole difference is in the gross pay itself.', otherCurrency(a, b, cur2));
        return;
      }
      d.p(none(g) ? 'Both offer the same gross pay, so the whole difference lies in what is taken from it: ' + pc(a.takenShare) + ' in ' + name(a) + ' against ' + pc(b.takenShare) + ' in ' + name(b) + '.'
        : none(s) ? 'The whole difference comes from gross pay, which is higher in ' + name(a) + '; tax and contributions come to the same amount in both.'
        : g > 0 && s > 0 ? 'Part of that lead is there before tax, since ' + name(a) + ' pays ' + about(g, cur2) + ' more. The rest comes from tax and contributions, which are ' + about(s, cur2) + ' lower there.'
        : g > 0 ? 'The lead comes from gross pay, which is ' + about(g, cur2) + ' higher in ' + name(a) + '. Tax and contributions there are ' + about(-s, cur2) + ' higher too, and take back part of it.'
        : Name(a) + ' pays ' + about(-g, cur2) + ' less before tax, but ' + about(s, cur2) + ' less is taken from it, which more than makes up the difference.',
        otherCurrency(a, b, cur2));
    }
    function otherCurrency(a, b, cur){
      return a.cur !== b.cur && 'The two are paid in different currencies and are compared in ' + (cur === 'USD' ? 'US dollars' : cur) + ' at the exchange rate of ' + x.fx.date + ', so another rate would move the comparison.';
    }
    function marginalWords(j){
      var m = j.marginal;
      return m > 1.0005 ? 'A raise of 1% from here would leave less take-home pay than before.'
        : m < -0.0005 ? 'A raise of 1% from here would add more to take-home pay than the raise itself.'
        : 'Of the next 1% of pay, ' + (m < 0.0005 ? 'nothing' : pc(m)) + ' would go in tax and contributions.';
    }
    function range(){ return 'from ' + about(C.lo, C.cc) + ' to ' + about(C.xMax, C.cc) + ' of gross pay a year'; }
    function keeps(many){ return C.measure === 'amount' ? (many ? ' leave the most' : ' leaves the most') : (many ? ' keep the largest share' : ' keeps the largest share'); }
    // Who leads as pay rises, in words.
    function leaders(brief){
      var Z = C.zones;
      if(C.lines.length < 2 || !Z.length) return '';
      if(C.same) return R.cap(range()) + ', ' + (C.lines.length === 2 ? 'the two keep' : 'they keep') + (C.measure === 'amount' ? ' the same take-home pay.' : ' the same share.');
      var who = function(z){ return z.lead.length === C.lines.length ? 'the jobs are level' : jobs(z.lead) + keeps(z.lead.length > 1); };
      if(Z.length === 1) return R.cap(who(Z[0])) + ' at every level of pay drawn, ' + range() + '.';
      if(Z.length > 4) return 'The order depends on the level of pay: the lead changes ' + R.count(Z.length - 1) + ' times ' + range() + '.';
      if(brief && Z.length > 2) return 'The order depends on the level of pay. Above ' + about(Z[Z.length - 1].lo, C.cc) + ' of gross pay a year, ' + who(Z[Z.length - 1]) + ', while below that the lead changes hands.';
      return 'The order depends on the level of pay. ' + Z.map(function(z, i){
        var lead = i === 0 ? 'Up to ' + about(z.hi, C.cc) + ' of gross pay a year, ' : i === Z.length - 1 ? 'Above that, ' : 'From there to ' + about(z.hi, C.cc) + ', ';
        return lead + who(z) + '.';
      }).join(' ');
    }
    // Pay entered under the drawn range still has its dot, to the left of the first figure quoted.
    function outside(){
      var low = C.lines.filter(function(l){ return l.at.own != null && l.ownX < C.lo * 0.999; }).map(function(l){ return l.job; });
      return low.length ? ' The pay entered for ' + jobs(low) + ' lies below that range.' : '';
    }
    function levels(){
      if(x.paid.length === 1){ d.p(fall(C.lines.filter(function(l){ return l.job === idx(x.paid[0]); })[0])); return; }
      d.p(leaders(true));
    }
    // One line of the chart, told as it moves.
    function fall(l){
      var vals = l.pts.filter(function(p){ return p.y != null && !p.own; }), a = vals[0], b = vals[vals.length - 1];
      var say = C.measure === 'amount' ? function(v){ return about(v, C.cc) + ' a year'; } : pc;
      var what = C.measure === 'amount' ? 'take-home pay' : 'the share of gross pay taken home';
      var where = 'Between ' + about(a.x, C.cc) + ' and ' + about(b.x, C.cc) + ' of gross pay a year, ' + what;
      if(l.shape === 'flat') return where + ' stays at ' + say(a.y) + '.';
      if(l.shape === 'down') return where + ' falls from ' + say(a.y) + ' to ' + say(b.y) + '.';
      if(l.shape === 'up') return where + ' rises from ' + say(a.y) + ' to ' + say(b.y) + '.';
      return where + ' moves up and down, between ' + say(l.min) + ' and ' + say(l.max) + ', and ends at ' + say(b.y) + '.';
    }
    function reading(){
      d.p('The figures cover a full year of employment income and no other income' + (x.fx.needed ? ', and currencies are converted at one day’s rate' : '') + '.',
        out.length > 0 && R.cap(jobs(out.map(idx))) + (out.length === 1 ? ' is' : ' are') + ' left out of the comparison, as ' + (out.length === 1 ? 'its case is' : 'their cases are') + ' not covered.',
        assumed && 'Some deductions are stated modelling choices rather than published rules.',
        '{sec:Assumptions} lists what the figures rest on, and {sec:Results} breaks each job’s pay down line by line.');
    }

    /* ── 2 ── */
    d.section('Methodology');
    d.p('Take-home pay is a year of gross pay less income tax, compulsory social contributions and other deductions from pay' + (x.has.benefit ? ', plus any tax-free cash the rules add' : '') + '. The payroll rules of each job’s own country set every amount, worked out in the currency of that job.');
    d.math(x.has.benefit ? 'net_b' : 'net');
    d.where([['N', 'take-home pay for a year'], ['G', 'gross pay for a year'], ['T', 'income tax at every level of government'], ['S', 'social contributions paid by the employee'], ['O', 'other deductions from pay, such as a student loan or a pension share'], x.has.benefit && ['B', 'tax-free cash added to the pay']]);
    if(x.has.taxable){
      d.h('Taxable income');
      d.p('Where the rules do not tax the gross pay as it stands, the deductions and allowances come off first, and taxable income never falls below zero. A country may work out more than one taxable income, for different taxes.');
      d.math('taxable');
      d.where([['Y', 'taxable income'], ['A', 'amounts the rules count as pay on top of gross'], ['D', 'deductions and allowances taken off before tax'], ['G', 'gross pay']]);
    }
    if(x.has.bands){
      d.h('Marginal bands');
      d.p('A banded tax charges each rate only on the slice of taxable income inside its band. Credits, surcharges and rounding may then change the sum of the bands.');
      d.math('bands');
      d.where([['t', 'tax on the bands'], ['Y', 'taxable income'], ['r', 'rate of band k'], ['L', 'upper limit of band k, with no limit on the last'], ['m', 'number of bands']]);
    }
    d.h('The next 1% of pay');
    d.p('The marginal rate is the share of a 1% raise that goes in tax and contributions.');
    d.math('marginal');
    d.where([['M', 'marginal rate'], ['NG', 'take-home pay at gross pay G']]);
    if(x.has.solved){
      d.h('From take-home to gross');
      d.p('Where a job states the take-home pay wanted, gross pay is the lowest figure that leaves at least that much under the same rules.');
      d.math('solve');
      d.where([['Gs', 'the gross pay needed'], ['Nw', 'the take-home pay wanted'], ['NG', 'take-home pay at gross pay G']]);
    }
    if(x.fx.needed){
      d.h('Currencies');
      d.p('An amount is restated in another currency through its rate against the US dollar. The conversion does not change any tax worked out.');
      d.math('fx');
      d.where([['xa', 'amount in the first currency'], ['xb', 'the same in the second'], ['fa', 'units of each currency to one US dollar']]);
    }
    d.h('Rules applied');
    d.p('The sources of each rule are named under its breakdown in {sec:Results}.');
    groups().forEach(function(g){
      var j = g[0], who = (g.length > 1 ? 'Jobs ' + R.list(g.map(function(q){ return String(q.n); })) : 'Job ' + j.n) + ', ' + j.place;
      if(!j.ok){ d.p(who + ': not worked out. ' + end(clean(j.unsupported))); return; }
      d.p(who + ', under these rules: ' + j.year + (j.local && j.year.toLowerCase().indexOf(j.local.toLowerCase()) < 0 ? ' for ' + j.local : '') + ':');
      var pick = function(f){ return j.rules.filter(f).map(function(l){ return clean(l.label); }); };
      var line = function(head, list){ return list.length > 0 && head + ': ' + list.join('; ') + '.'; };
      var taxes = j.rules.filter(function(l){ return l.kind === 'tax'; }).map(function(l){
        var last = l.rates && l.rates.length ? l.rates[l.rates.length - 1] : null;
        if(Array.isArray(last)) last = last[1];
        return clean(l.label) + (g.length === 1 && last > 0 ? ' (the pay reaches its ' + +(100 * last).toFixed(2) + '% band)' : '');
      });
      d.bullets([
        line('Taken off before tax', pick(function(l){ return l.base === -1; })),
        line('Added to pay for tax', pick(function(l){ return l.base === 1; })),
        line('Taxes', taxes),
        line('Contributions from pay', pick(function(l){ return l.kind === 'social' && !l.base; })),
        line('Other deductions from pay', pick(function(l){ return l.kind === 'other' && !l.base; })),
        line('Tax-free cash added', pick(function(l){ return l.kind === 'benefit'; })),
        line('Credits and allowances inside a tax', pick(function(l){ return (l.kind === 'credit' || l.kind === 'deduction') && !l.base; })),
        line('Paid by the employer on top', pick(function(l){ return l.kind === 'employer'; })),
        line('Also noted', pick(function(l){ return l.kind === 'info' && !l.amount && !l.base; }))
      ]);
    });
    // Jobs under the very same lines share one account of them.
    function groups(){
      var by = [], at = {};
      x.jobs.forEach(function(j){
        var key = j.ok ? j.country + '|' + j.place + '|' + j.rules.map(function(l){ return l.label + l.kind + l.base; }).join('|') : 'x' + j.n;
        if(at[key] === undefined){ at[key] = by.length; by.push([]); }
        by[at[key]].push(j);
      });
      return by;
    }

    /* ── 3 ── */
    d.section('Assumptions');
    d.p('The figures hold for the rules, circumstances and choices below.');
    d.h('Rules and circumstances');
    d.bullets(x.jobs.map(function(j){
      return title(j) + '. Rules: ' + j.year + (j.local && j.year.toLowerCase().indexOf(j.local.toLowerCase()) < 0 ? ' for ' + j.local : '') + '.'
        + (j.situation.length ? ' ' + clean(j.situation.join('; ')) + '.' : '')
        + (j.solved ? ' Gross pay is worked back from the take-home pay wanted.' : '')
        + (j.ok ? '' : ' Not worked out: ' + end(clean(j.unsupported)));
    }));
    d.h('The pay');
    d.bullets(['Employment income only, with no bonuses, equity, benefits in kind, other income, tax treaties or foreign tax credits.',
      'A full year in one job. Where a rule changes during the year, each month is worked out and the months are added.']);
    var limits = [];
    x.ok.forEach(function(j){
      j.notes.forEach(function(t){ limits.push(Name(j) + ': ' + end(clean(t))); });
      j.rules.forEach(function(l){ if(l.status === 'assumption' && /^(tax|social|credit)$/.test(l.kind)) limits.push(Name(j) + ': “' + clean(l.label) + '” is a stated modelling choice.'); });
    });
    if(limits.length){ d.h('Modelling choices and limits'); d.bullets(limits); }
    if(x.fx.needed){
      d.h('Currencies');
      d.bullets(['Exchange rates are those of ' + x.fx.date + ', from ' + x.fx.source.name + (x.fx.live ? '' : ', as stored with the tool') + '. They restate amounts for comparison and do not change any tax.',
        'No difference in living costs between places is counted.']);
    }

    /* ── 4 ── */
    d.section('Input Data');
    d.p(one ? 'The job is entered as follows.' : 'Each column below is one job.' + (x.twins ? ' The jobs are entered alike.' : ''));
    var labels = [];
    x.jobs.forEach(function(j){ j.details.forEach(function(r){ if(labels.indexOf(r[0]) < 0) labels.push(r[0]); }); });
    function value(v){ return !v ? '–' : v.kind === 'yes' ? 'Yes' : v.kind === 'no' ? 'No' : v.kind === 'money' ? v.v + ' a year' : v.v; }
    d.table('inputs', { caption: one ? 'The job' : 'The jobs', cols: [{ head: 'Entry', left: true, w: 110 }].concat(x.jobs.map(function(j){ return { head: 'Job ' + j.n, left: true }; })),
      rows: [['Country'].concat(x.jobs.map(function(j){ return j.name; })),
             x.jobs.some(function(j){ return j.place !== j.name; }) && ['Place'].concat(x.jobs.map(function(j){ return j.place; })),
             ['Pay stated as'].concat(x.jobs.map(function(j){ return j.dir === 'net' ? 'Take-home pay' : 'Gross pay'; })),
             ['Pay'].concat(x.jobs.map(entered))]
        .concat(labels.map(function(lab){ return [clean(lab)].concat(x.jobs.map(function(j){ var r = j.details.filter(function(q){ return q[0] === lab; })[0]; return value(r && r[1]); })); })).filter(Boolean) });
    d.h('How amounts are shown');
    d.pairs([['Currency', x.dispCur === 'local' ? 'Each job’s own' : x.dispCur], ['Period', x.per === 'month' ? 'A month' : 'A year']]);
    if(x.fx.needed){
      d.table('fx', { caption: 'Exchange rates, ' + x.fx.date, cols: [{ head: 'Currency', left: true }, { head: 'Units to one\nUS dollar' }],
        rows: x.fx.rates.map(function(r){ return [r.cur, R.group(r.perUsd, r.perUsd >= 100 ? 2 : 4)]; }) });
    }

    /* ── 5 ── */
    d.section('Results');
    var ownCur = x.dispCur === 'local';
    d.p('The results start with the figures for ' + (one ? 'the job' : 'each job') + ', then follow them across a range of pay, and end with ' + (x.ok.length === 1 ? 'a breakdown line by line.' : 'a breakdown line by line of each job worked out, with the sources of its rules.'));
    if(one){
      var j = x.jobs[0], cur = j.curShown;
      d.metrics([{ label: 'Take-home pay', value: full(j.shown.net, cur), sub: PER + (j.keep != null ? ', ' + pc1(j.keep) + ' of gross' : '') },
        { label: 'Income tax', value: full(j.shown.incomeTax, cur), sub: j.taxShare != null ? pc1(j.taxShare) + ' of gross' : PER },
        { label: 'Contributions and other', value: full(j.shown.contrib + j.shown.other, cur), sub: j.contribShare != null ? pc1(j.contribShare) + ' of gross' : PER },
        { label: 'Next 1% of pay', value: j.marginal == null ? '–' : pc1(j.marginal), sub: 'goes in tax and contributions' }]);
    } else {
      d.metrics(x.jobs.map(function(j){ return { label: title(j), value: j.ok ? full(j.shown.net, j.curShown) : '–', sub: !j.ok ? 'not worked out' : 'take-home ' + PER + (j.keep != null ? ', ' + pc1(j.keep) + ' of gross' : '') }; }));
    }

    d.h('Where the pay goes');
    d.p('{tab:pay} sets out ' + (one ? 'the pay' : 'the jobs side by side') + ', ' + PER + (ownCur ? (x.mixed ? ', each in its own currency' + ' and then in ' + x.cc : '') : ', in ' + x.dispCur) + '.');
    var cell = function(f, set){ return x.jobs.map(function(j){ return j.ok ? f(j, set === 'cmp' ? j.cmp : j.shown, set === 'cmp' ? x.cc : j.curShown) : '–'; }); };
    var amount = function(k){ return function(j, v, cur){ return full(v[k], cur); }; };
    var rows = [['Gross pay'].concat(cell(amount('gross'))), ['Income tax'].concat(cell(amount('incomeTax'))), ['Social contributions'].concat(cell(amount('contrib'))),
      x.has.other && ['Other deductions'].concat(cell(amount('other'))), ['Take-home pay'].concat(cell(amount('net'))),
      ['Share of gross taken home'].concat(cell(function(j){ return pc1(j.keep); })), ['Taken from the next 1%'].concat(cell(function(j){ return j.marginal == null ? '–' : pc1(j.marginal); }))];
    if(ownCur && x.mixed) rows.push(['Gross pay in ' + x.cc].concat(cell(amount('gross'), 'cmp')), ['Take-home in ' + x.cc].concat(cell(amount('net'), 'cmp')));
    d.table('pay', { caption: 'Where the pay goes, ' + PER, cols: [{ head: '', left: true }].concat(x.jobs.map(function(j){ return { head: 'Job ' + j.n + (ownCur ? '\n' + j.cur : '') }; })), rows: rows.filter(Boolean),
      note: (x.has.benefit ? 'Income tax is net of tax-free cash paid with the salary. ' : '') + x.jobs.map(function(j){ return 'Job ' + j.n + ' is ' + j.place; }).join('; ') + '.' });
    insights();
    function insights(){
      if(x.paid.length < 2){
        var j = x.paid[0];
        d.p(j.keep <= 1 ? 'Of every 100 earned before tax, ' + (100 * j.keep).toFixed(0) + ' reaches take-home pay.' : 'Take-home pay is above gross pay.', j.marginal != null && marginalWords(j));
        return;
      }
      var by = x.paid.slice().sort(function(a, b){ return b.keep - a.keep; }), top = by[0], low = by[by.length - 1];
      var mg = x.paid.filter(function(j){ return j.marginal != null; }).sort(function(a, b){ return b.marginal - a.marginal; });
      d.p(pc1(top.keep) === pc1(low.keep) ? (by.length === 2 ? 'Both jobs keep ' : 'All the jobs keep ') + pc1(top.keep) + ' of their gross pay.'
          : Name(top) + ' keeps the largest share of its gross pay, ' + pc1(top.keep) + ', and ' + name(low) + ' the smallest, ' + pc1(low.keep) + '.',
        mg.length > 1 && pc1(mg[0].marginal) !== pc1(mg[mg.length - 1].marginal) && 'A further 1% of pay is taxed most heavily in ' + name(mg[0]) + ', at ' + pc1(mg[0].marginal) + ', and least in ' + name(mg[mg.length - 1]) + ', at ' + pc1(mg[mg.length - 1].marginal) + '.');
    }

    var byAmount = C.measure === 'amount';
    d.h(byAmount ? 'Take-home pay across the pay range' : 'Share kept across the pay range');
    d.p('{fig:range} works ' + (C.lines.length === 1 ? 'the job' : 'each job') + ' out again ' + range() + ', with the circumstances unchanged. A dot and a dotted line mark the pay entered.'
      + outside()
      + (C.curs.length > 1 ? ' Each currency has its own axis, lined up at the exchange rate, so one point across them is the same pay.' : ''));
    d.fig('range', pics, byAmount ? 'Take-home pay by gross pay' : 'Share of gross pay taken home, by gross pay');
    var say = function(v){ return v == null ? '–' : byAmount ? full(v, C.cc) : pc1(v); };
    var flat = C.lines.every(function(l){ return l.shape === 'flat'; });
    d.p(C.lines.length === 1 ? fall(C.lines[0]) : leaders(),
      C.lines.length > 1 && !byAmount && spread(),
      C.lines.some(function(l){ return l.holes; }) && 'A line stops where the rules of its job do not cover that level of pay.');
    function spread(){
      if(flat || C.same) return '';
      var falls = C.lines.filter(function(l){ return l.at.lo != null && l.at.hi != null; }).map(function(l){ return { l: l, by: l.at.lo - l.at.hi }; }).sort(function(a, b){ return b.by - a.by; });
      if(!falls.length || falls[0].by < 0.005) return '';
      var f = falls[0];
      return 'Between the two ends of the range, the share falls furthest in ' + name(x.jobs[f.l.job]) + ', from ' + pc(f.l.at.lo) + ' to ' + pc(f.l.at.hi) + '.';
    }
    d.table('range', { caption: byAmount ? 'Take-home pay a year in ' + C.cc + ' at three levels of pay' : 'Share of gross pay taken home at three levels of pay',
      cols: [{ head: 'Job', left: true }, { head: 'Lowest pay\ndrawn' }, { head: 'The pay\nentered' }, { head: 'Highest pay\ndrawn' }],
      rows: C.lines.map(function(l){ return [title(x.jobs[l.job]), say(l.at.lo), say(l.at.own), say(l.at.hi)]; }) });
    if(C.zones.length > 4){
      d.table('lead', { caption: 'Who leads as pay rises, gross pay a year in ' + C.cc, cols: [{ head: 'From' }, { head: 'To' }, { head: 'In front', left: true }],
        rows: C.zones.map(function(z){ return [full(z.lo, C.cc), full(z.hi, C.cc), R.cap(z.lead.length === C.lines.length ? 'all level' : jobs(z.lead))]; }) });
    }

    d.h('Pay line by line');
    x.ok.forEach(function(j){
      d.p('{tab:job' + j.n + '} follows a year of pay in ' + j.cur + ' for ' + name(j) + ', from gross pay to take-home pay.');
      var urls = [], last = null;
      var rows = [];
      j.rows.forEach(function(r){
        if(r.op == null){ rows.push([R.cap(r.sec), '', '', '']); return; }
        if(r.url && !/^Spec /.test(r.source) && !urls.some(function(u){ return u.url === r.url; })) urls.push({ name: r.source, url: r.url });
        var lead = r.cls === 'band' ? '· ' : r.cls === 'part' || r.cls === 'aside' ? '– ' : r.op ? r.op + ' ' : '';
        rows.push([lead + clean(r.label), r.amount == null ? '' : full(r.amount, j.cur), r.status, /^Spec /.test(r.source) ? '' : r.source]);
      });
      d.table('job' + j.n, { caption: 'Job ' + j.n + ', ' + j.place + ': pay line by line, a year', cols: [{ head: 'Line', left: true }, { head: 'Amount' }, { head: 'Basis', left: true }, { head: 'Source', left: true }], rows: rows,
        note: 'Official: a government source. Secondary: a professional or payroll source citing the rule. Assumption: a stated modelling choice. A line beginning with a dot is one band of the tax above it.'
          + (urls.length ? ' Sources: ' + urls.map(function(u){ return u.name + ' (' + u.url + ')'; }).join('; ') + '.' : '') });
    });
  }

  global.ToolReport.define('global-income-tax-calculator', {
    name: 'Global Income Tax Calculator', advice: 'tax or financial',
    disclaimer: 'Tax rules change and differ by country. The estimate is not a tax return or a tax agent’s advice.',
    write: write
  });
})(window);
