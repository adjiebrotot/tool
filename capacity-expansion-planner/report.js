/* ──────────────────────────────────────────────────────────────────────────
   Capacity Expansion Planner: what its downloaded report says

   Loaded by ../report/button.js on Download Report, never with the page. It
   reads the solved plan (cx-core.js, read()) and writes the six sections;
   ../report/compose.js numbers and stages them, ../report/pdf.js sets them.

   ── Rules for every sentence here ──
   - Third person. A figure in Results is a point, a sum or a difference of
     what the figure or table beside it shows.
   - No cause the model does not hold, no forecast and no advice.
   - Only what this plan uses: no storage, no word about storage.
   - The Executive Summary tells the study as a story: the situation, the
     answer, what it changes, what it costs, how to read it. It rounds its
     figures (about 4,400 MW); Results gives them in full.
   - The solver, its limits and the libraries are the tool's business, not
     the study's, so they are not named.
   ────────────────────────────────────────────────────────────────────────── */
(function(global){
  'use strict';
  var CX = global.CX, F = CX.fmt;
  var EPS = 0.05;   // MW: under this a build is the solver's rounding

  global.ToolReport.define('capacity-expansion-planner', {
    name: 'Capacity Expansion Planner',
    advice: 'financial, investment or engineering',
    disclaimer: 'The figures are indicative results from a simplified model. They are not a substitute for a validated study tool, for official market or network data, or for the judgement of a qualified engineer, and should not be the only basis for any design, operating, safety, trading, investment or policy decision.',
    write: write
  });

  /* ── The plan, read once ── */
  function facts(input, R){
    var res = input.res, m = input.model, o = res.report.opts, T = res.totals, P = res.periods, K = P.length, L = K - 1;
    var x = { res: res, m: m, o: o, T: T, P: P, K: K, L: L, y0: P[0], yL: P[L], C: input.cur || '', S: CX.sample(m, o), Cl: CX.CLIMATES[o.climate] };
    x.nm = CX.nameOf;
    x.techs = m.tech.filter(function(e){ return res.tech[e.id] && (e.exist > 0 || e.build); });
    x.t = function(e){ return res.tech[e.id]; };
    x.kind = function(k){ return x.techs.filter(function(e){ return e.kind === k; }); };
    x.sum = function(f, k){ return R.sum(x.techs, function(e){ return x.t(e)[f][k]; }); };
    x.cap = P.map(function(_, k){ return x.sum('cap', k); });
    x.builtBy = P.map(function(_, k){ return x.sum('built', k); });
    x.mix = x.techs.map(function(e){ return { e: e, name: x.nm(e), mw: R.sum(x.t(e).built) }; }).filter(function(q){ return q.mw >= EPS; }).sort(function(a, b){ return b.mw - a.mw; });
    x.built = R.sum(x.mix, function(q){ return q.mw; });
    // Existing plant that goes, and plant built in the plan whose life ends inside it.
    x.gone = []; x.worn = [];
    x.techs.forEach(function(e){
      var t = x.t(e);
      for(var k = 1; k < K; k++){
        var old = t.exist[k - 1] - t.exist[k], own = t.retired[k] - Math.max(0, old);
        if(old > EPS) x.gone.push({ e: e, name: x.nm(e), mw: old, k: k, year: P[k] });
        if(own > EPS) x.worn.push({ e: e, name: x.nm(e), mw: own, k: k, year: P[k], renewed: t.built[k] >= own * 0.98 });
      }
    });
    x.gone.sort(function(a, b){ return a.k - b.k; });
    // Who supplies: generation by source, storage aside.
    x.gens = x.techs.filter(function(e){ return e.kind !== 'store'; });
    x.share = function(e, k){ return T.gen[k] > 0 ? x.t(e).gen[k] / T.gen[k] : 0; };
    x.rank = function(k){ return x.gens.filter(function(e){ return x.share(e, k) > 0.001; }).sort(function(a, b){ return x.share(b, k) - x.share(a, k); }); };
    x.clean = P.map(function(_, k){ return T.gen[k] > 0 ? T.cleanGen[k] / T.gen[k] : NaN; });
    x.lcoe = T.cost.map(function(c, k){ return T.served[k] > 0 ? c / T.served[k] : NaN; });
    x.shed = R.sum(T.shedEnergy) / Math.max(1, R.sum(T.energy));
    x.short = x.shed > 5e-5;
    x.stores = x.techs.filter(function(e){ return e.kind === 'store' && R.sum(x.t(e).cap) > EPS; });
    x.pv = function(a){ return R.sum(a, function(v, k){ return v * res.disc[k]; }); };
    x.parts = [['the cost of new plant', T.capex], ['fixed operation and maintenance', T.fom], ['fuel and other running costs', T.vom], ['carbon', T.co2cost], ['lost load', T.shedCost]]
      .map(function(q){ return { name: q[0], a: q[1], pv: x.pv(q[1]) }; });
    return x;
  }

  /* ── Small words ── */
  // A name as the subject of a sentence: "Coal, older station, retires" closes the comma it opened.
  function subj(name){ return /, /.test(name) ? name + ',' : name; }
  function mny(x, C){ return F.big(x, C).replace(/ bn$/, ' billion').replace(/ m$/, ' million'); }
  function co2(t){ return F.co2(t).replace(/ Mt$/, ' million tonnes').replace(/ kt$/, ' thousand tonnes').replace(/ t$/, ' tonnes'); }
  function inSeason(name){ return /season/i.test(name) ? 'the ' + name.toLowerCase() : name.toLowerCase(); }
  function clock(h){ return (h < 10 ? '0' : '') + h + ':00'; }
  // An hour of the sample as a reader says it: "18:00 in summer", "18:00 on a summer weekday".
  function when(res, t){
    var b = res.blocks.filter(function(q){ return t >= q.from && t < q.from + q.len; })[0], i = t - b.from, h = clock(i % 24);
    if(b.stress) return h + ' on the still, overcast day';
    if(b.len > 24) return h + ' on the ' + ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'][Math.floor(i / 24)] + ' of the ' + b.season.toLowerCase() + ' week';
    if(b.day) return h + ' on a ' + b.season.toLowerCase() + (b.day === 'Weekend' ? ' weekend day' : ' weekday');
    return h + ' in ' + inSeason(b.name);
  }

  /* What storage does with the clock in decision year k: the hours it mostly
     fills and empties, and the words for them where a part of the day holds
     nearly all of it. */
  function storage(x, k, R){
    var inn = [], out = [], w = x.res.w;
    for(var h = 0; h < 24; h++){ inn.push(0); out.push(0); }
    x.stores.forEach(function(e){ x.t(e).p[k].forEach(function(v, t){ if(v < 0) inn[t % 24] -= v * w[t]; else out[t % 24] += v * w[t]; }); });
    var a = R.sum(inn), b = R.sum(out);
    if(!(a > 0 && b > 0)) return null;
    var part = function(p, tot, hrs){ return R.sum(hrs, function(q){ return p[q]; }) / tot; };
    var mid = [8, 9, 10, 11, 12, 13, 14, 15, 16], eve = [16, 17, 18, 19, 20, 21], night = [22, 23, 0, 1, 2, 3, 4, 5, 6];
    var top = Math.max.apply(null, inn), topOut = Math.max.apply(null, out);
    // The hours it is really at work, less any short spell that moves little of the energy.
    var spans = function(p, most, tot){
      var on = p.map(function(v){ return v > 0.1 * most; });
      return R.hours(on, function(hrs){ return part(p, tot, hrs) >= 0.08; });
    };
    return { from: part(inn, a, mid) >= 0.75 ? 'the middle of the day' : part(inn, a, night) >= 0.75 ? 'the night' : null,
             to: part(out, b, eve) >= 0.75 ? 'the evening' : part(out, b, eve.concat(night)) >= 0.85 ? 'the evening and the night' : null,
             fills: spans(inn, top, a), empties: spans(out, topOut, b) };
  }

  /* ── 1. Executive Summary ── */
  function summary(d, x, R){
    var o = x.o, T = x.T, P = x.P, L = x.L, C = x.C, mw = function(v){ return R.about(v) + ' MW'; };
    var many = x.K > 1, grows = T.peak[L] > T.peak[0] * 1.005, falls = T.peak[L] < T.peak[0] * 0.995;
    d.section('Executive Summary');

    // The situation, and the question it raises.
    var lost = R.sum(x.gone, function(g){ return g.mw; }), policy = [];
    if(o.carbon > 0) policy.push('CO₂ priced at ' + F.money(o.carbon, C) + ' a tonne' + (o.carbonGrow > 0 && many ? ' and rising' : ''));
    if(o.netZero) policy.push('no CO₂ emitted from ' + o.nzYear + ' on');
    d.p(!many ? 'This study looks at a power system with a peak demand of ' + mw(T.peak[0]) + ' in ' + x.y0 + '.'
        : grows ? 'This study looks at a growing power system. Its peak demand is ' + mw(T.peak[0]) + ' in ' + x.y0 + ' and reaches ' + mw(T.peak[L]) + ' by ' + x.yL + '.'
        : falls ? 'This study looks at a power system whose peak demand is easing, from ' + mw(T.peak[0]) + ' in ' + x.y0 + ' to ' + mw(T.peak[L]) + ' by ' + x.yL + '.'
        : 'This study looks at a power system whose peak demand holds steady at ' + mw(T.peak[0]) + ' from ' + x.y0 + ' to ' + x.yL + '.',
      x.gone.length === 1 ? 'Over the same years it loses ' + mw(lost) + ' of the plant it relies on today, as ' + subj(x.gone[0].name) + R.verb(x.gone[0].name, ' retires', ' retire') + ' in ' + x.gone[0].year + '.'
        : x.gone.length ? 'Over the same years it loses ' + mw(lost) + ' of the plant it relies on today: ' + R.list(x.gone.map(function(g){ return R.about(g.mw) + ' MW in ' + g.year + ' (' + g.name + ')'; })) + '.' : '',
      'The question is what to build' + (many ? ', how much of it and in which year,' : ' and how much of it,') + ' so that demand is met at the lowest total cost' + (many ? ' to ' + o.end : '') + (policy.length ? ', with ' + R.list(policy) : '') + '.');

    // The answer.
    if(x.built < 0.5){
      var offered = x.techs.some(function(e){ return e.build; });
      d.p((offered ? 'The answer is to build nothing new. ' : 'No new plant is on offer in this study, so the answer rests on what is already in service. ') + (x.short ? (offered ? 'What is already in service is the cheapest way through the plan, even though it leaves' : 'It leaves') + ' part of the demand unserved.'
        : (offered ? 'What is already in service' : 'It') + ' covers the demand of every hour studied' + (offered ? ', and no new plant would save enough in running cost to pay for itself.' : '.')));
    } else {
      var a = x.mix[0], b = x.mix[1], two = b ? (a.mw + b.mw) / x.built : 1, big = R.argmax(x.builtBy), last = 0;
      x.builtBy.forEach(function(v, k){ if(v >= 0.5) last = k; });
      var out = x.gone.filter(function(g){ return g.k === big; }), sh = x.builtBy[big] / x.built;
      var worn = R.sum(x.worn.filter(function(q){ return q.renewed; }), function(q){ return q.mw; });
      var sto = x.stores.filter(function(e){ return R.sum(x.t(e).built) > EPS; }), clockOf = sto.length ? storage(x, L, R) : null;
      var first = sto.length ? Math.min.apply(null, sto.map(function(e){ return x.t(e).built.findIndex(function(v){ return v > EPS; }); })) : 0;
      d.p('The least-cost answer is to add ' + mw(x.built) + ' of new capacity' + (many ? ' by ' + P[last] : '') + '.',
        !b ? 'All of it is ' + a.name + '.' : x.mix.length === 2 ? 'It is made up of ' + a.name + ', at ' + mw(a.mw) + ', and ' + b.name + ', at ' + mw(b.mw) + '.' : 'Most of it is ' + a.name + ' and ' + b.name + ', which make up ' + (two > 0.995 ? 'nearly all' : R.pct(two)) + ' of the total.',
        !many || last === 0 ? '' : big === 0 ? 'The plan moves early: the largest step is the first, with ' + mw(x.builtBy[0]) + ' entering service in ' + x.y0 + '.'
          : 'The largest single step comes in ' + P[big] + ', when ' + mw(x.builtBy[big]) + (sh > 0.995 ? '' : ' of it') + ' enters service' + (out.length ? ' as ' + (out.length === 1 ? subj(out[0].name) + R.verb(out[0].name, ' leaves', ' leave') : R.list(out.map(function(g){ return g.name; })) + ' leave') : '') + '.',
        clockOf && clockOf.from && clockOf.to ? R.list(sto.map(x.nm)) + R.verb(sto.map(x.nm), ' has', ' have') + ' a role of ' + R.verb(sto.map(x.nm), 'its', 'their') + ' own ' + (many && first > 0 ? 'from ' + P[first] + ' on' : 'from the start') + ', carrying energy from ' + clockOf.from + ' into ' + clockOf.to + '.' : '',
        worn > EPS ? 'About ' + R.group(R.near(worn)) + ' MW of the total renews plant built earlier in the plan that has reached the end of its life.' : '');
    }

    // What that changes.
    var r0 = x.rank(0), rL = x.rank(L), s = [];
    if(many && r0.length && rL.length){
      s.push('This changes where the energy comes from.');
      if(r0[0] === rL[0]){
        var gv = R.verb(x.nm(r0[0]), ' gives ', ' give '), f0 = R.pct(x.share(r0[0], 0)), fL = R.pct(x.share(rL[0], L)), who = subj(x.nm(r0[0]));
        s[0] = (x.built < 0.5 ? 'The energy keeps coming from the same source.' : 'One source carries the system throughout.') + ' ' + (f0 === '100%' && fL === '100%' ? who + gv + 'all of it.' : f0 === fL ? who + gv + f0 + ' of generation from first to last.' : who + gv + f0 + ' of generation in ' + x.y0 + ' and ' + fL + ' in ' + x.yL + '.');
      } else s.push('In ' + x.y0 + ', ' + subj(x.nm(r0[0])) + R.verb(x.nm(r0[0]), ' supplies ', ' supply ') + R.pct(x.share(r0[0], 0)) + ' of generation. By ' + x.yL + ' the lead has passed to ' + x.nm(rL[0]) + ', with ' + R.pct(x.share(rL[0], L)) + (rL[1] && x.share(rL[1], L) > 0.15 ? ', and ' + subj(x.nm(rL[1])) + R.verb(x.nm(rL[1]), ' follows', ' follow') + ' with ' + R.pct(x.share(rL[1], L)) : '') + '.');
    } else if(rL.length) s.push(subj(x.nm(rL[0])) + R.verb(x.nm(rL[0]), ' is', ' are') + ' the main source of energy, with ' + R.pct(x.share(rL[0], L)) + ' of generation' + (rL[1] && x.share(rL[1], L) > 0.15 ? ', followed by ' + x.nm(rL[1]) + ' with ' + R.pct(x.share(rL[1], L)) : '') + '.');
    var e0 = T.emis[0], eL = T.emis[L], low = R.argmin(T.emis), zero = T.emis.findIndex(function(_, k){ return T.emis.slice(k).every(function(v){ return v < 0.5; }); });
    if(zero === 0) s.push('None of it emits CO₂' + (many ? ', in any year of the plan' : '') + '.');
    else if(!many) s.push(x.clean[0] < 0.005 ? 'All of it emits CO₂.' : 'Plant that emits no CO₂ gives ' + R.pct(x.clean[0]) + ' of the energy.');
    else if(zero > 0) s.push('Emissions of CO₂ fall with it, and stop altogether from ' + P[zero] + '.');
    else {
      var chg = eL / e0 - 1, moved = Math.abs(x.clean[L] - x.clean[0]) >= 0.01;
      var flat = Math.abs(chg) < 0.01;
      if(!moved && x.clean[L] < 0.005) s.push('Nearly all of it emits CO₂, from first to last, and yearly emissions ' + (flat ? 'end where they began' : (chg < 0 ? 'fall by ' : 'rise by ') + R.pct(Math.abs(chg))) + (chg < -0.01 && grows ? ' even as demand grows' : '') + '.');
      else s.push('The share that emits no CO₂ ' + (moved ? (x.clean[L] > x.clean[0] ? 'rises' : 'falls') + ' from ' + R.pct(x.clean[0]) + ' to ' + R.pct(x.clean[L]) : 'stays near ' + R.pct(x.clean[L])) + ', and yearly emissions ' +
        (flat ? 'end where they began' : (chg < 0 ? 'fall by ' : 'rise by ') + R.pct(Math.abs(chg))) + (chg < -0.01 && grows ? ' even as demand grows' : '') + '.');
      if(low > 0 && low < L && eL > T.emis[low] * 1.1){
        var up = x.gens.filter(function(e){ return e.co2 > 0; }).sort(function(p, q){ return (x.t(q).emis[L] - x.t(q).emis[low]) - (x.t(p).emis[L] - x.t(p).emis[low]); })[0];
        s.push('The fall is not a straight line. Emissions are lowest in ' + P[low] + ' and rise again after that, as ' + subj(x.nm(up)) + R.verb(x.nm(up), ' generates', ' generate') + ' more.');
      }
    }
    d.p(s);

    // What it costs.
    var parts = x.parts.slice().sort(function(p, q){ return q.pv - p.pv; }), ps = parts[0].pv / T.npv, up2 = x.lcoe[L] / x.lcoe[0] - 1;
    d.p('Building and running the system this way costs ' + R.money(T.npv, C) + (o.end === o.start ? ' for the year.' : ' in all, once every year to ' + o.end + ' is ' + (o.rate > 0 ? 'discounted to ' + x.y0 : 'added up') + '.'),
      'Spread over the energy it delivers, that is ' + R.money(T.avgCost, C) + ' for each megawatt-hour.',
      R.cap(parts[0].name) + ' ' + (parts[0].name.slice(-1) === 's' ? 'are' : 'is') + ' the largest part, at ' + (R.part(ps) && ps < 0.9 ? 'about ' + R.part(ps) + ' of the total' : R.pct(ps) + ' of the total') + (parts[1].pv / T.npv > 0.1 ? ', followed by ' + parts[1].name + ' at ' + R.pct(parts[1].pv / T.npv) : '') + '.',
      many && Math.abs(up2) >= 0.03 ? 'Each year’s energy also ' + (up2 > 0 ? 'costs more' : 'costs less') + ' as the plan goes on: ' + R.money(x.lcoe[0], C) + ' a megawatt-hour in ' + x.y0 + ' and ' + R.money(x.lcoe[L], C) + ' in ' + x.yL + '.' : '');
    if(x.short) d.p('The plan does not serve all of the demand. About ' + sharePct(x.shed) + ' of it is left unserved, in hours when building for it would cost more than the ' + F.money(o.voll, C) + ' a megawatt-hour that the study places on lost load.');

    // How to read it.
    d.p('Two simplifications matter when reading these results. The grid is treated as a single point, with no limits or losses between places, and no reserve is held beyond what the sampled days need. {sec:Assumptions} sets out these and the other conditions the study rests on, and {sec:Results} shows the plan ' + (many ? 'year by year' : 'in full') + '.');
  }
  function sharePct(s){ var p = 100 * s; return (p >= 0.1 ? F.pct(p) : String(+p.toPrecision(2))) + '%'; }

  /* ── 2. Methodology ── */
  function method(d, x, R){
    var o = x.o, st = x.stores.length || x.kind('store').length, sh = o.shed, days = { day: 'one typical day for each season', day2: 'a weekday and a weekend day for each season', week: 'a typical week for each season' }[x.res.sample];
    var limits = x.techs.filter(function(e){ return e.build && e.max > 0; }), units = x.techs.filter(function(e){ return e.build && e.unit > 0; });
    var yrs = o.end - o.start + 1, vre = x.techs.filter(function(e){ return e.kind === 'pv' || e.kind === 'wind'; });
    d.section('Methodology');
    d.p('The study answers two questions at once: what to build in each decision year, and how to run it in every hour that follows. They belong together, because a plant is worth building only when the running cost it saves, or the shortfall it prevents, is worth more than the cost of owning it.');

    d.h('The least-cost plan');
    d.p('Of all the plans that keep supply and demand in balance, the study looks for the one with the lowest total cost, every year discounted to the first:');
    d.math(sh ? 'obj_shed' : 'obj');
    d.p('Inside the brackets, the first term is the yearly cost of owning the plant in service. The second is the cost of running it' + (sh ? ' and of any demand left unserved' : '') + ', hour by hour.');
    d.where([['k', 'a decision year'], ['t', 'an hour of the typical days'], ['g', 'a plant, in service today or built in the plan'], ['dk', 'discount factor of decision year k'], ['cg', 'yearly cost of owning a MW: capital and fixed O&M'], ['P', 'capacity in service, MW: what the study decides'],
      ['wt', 'hours of the year that hour t stands for'], ['m', 'running cost of a MWh: fuel, variable O&M' + (o.carbon > 0 ? ' and carbon' : '')], ['p', 'output in that hour, MW'], sh && ['s', 'demand left unserved, MW'], sh && ['V', 'value placed on lost load, per MWh']]);

    d.h('What every plan must respect');
    d.p('The search is bounded by how a power system works. In every hour, supply and demand must match:');
    d.math('bal' + (st ? '_store' : '') + (sh ? '_shed' : ''));
    d.p('No plant can give more than is available in that hour.' + (vre.length ? ' For solar and wind this follows the weather, and for other plant it allows for outages:' : ' This allows for outages:'));
    d.math('avail');
    if(st){
      d.p('Storage can give back only what it has taken in, less what is lost on the way, and it ends each year with the charge it started with:');
      d.math('store');
    }
    if(limits.length){ d.p('Where a technology has a limit, its capacity in service stays within it:'); d.math('cap'); }
    if(o.netZero){ d.p('From ' + o.nzYear + ' on, nothing that emits CO₂ may run:'); d.math('netzero'); }
    if(units.length) d.p(R.list(units.map(x.nm)) + R.verb(units.map(x.nm), ' comes', ' come') + ' in whole units, so ' + R.verb(units.map(x.nm), 'its', 'their') + ' capacity moves in steps.');
    d.where([['D', 'peak demand of decision year k, MW'], ['l', 'demand in hour t as a share of the peak'], ['a', 'share of the rating available in hour t'], st && ['pch', 'storage charging and discharging, MW'], st && ['e', 'energy in storage at the end of hour t, MWh'], st && ['eta', 'round-trip efficiency'],
      st && ['h', 'hours at full power'], st && ['Ps', 'power rating of the storage, MW'], limits.length && ['Pmax', 'the most that may be in service, MW'], o.netZero && ['gam', 'tonnes of CO₂ per MWh']]);

    d.h('A year in a few typical days');
    d.p('Run hour by hour, ' + (yrs === 1 ? 'the year' : 'the ' + yrs + ' years of this plan') + ' would come to ' + R.group(yrs * 8760) + ' hours, many of them much alike. Each decision year is run over ' + days + ' instead' + (o.stress ? ', with one still, overcast day at the peak,' : ',') + ' ' + x.res.H + ' hours in all. Each of these hours is given a weight, the number of hours of the year it stands for, so that together they make up a full year:');
    d.math('weight');

    d.h('Money across the years');
    d.p('A plant is paid for in equal yearly amounts over its life, and only for the years it serves inside the plan. This keeps the last years of the plan from looking too dear to build in. The yearly amount for each MW is:');
    d.math(o.rate > 0 ? 'annuity' : 'annuity_zero');
    d.p(o.rate > 0 ? 'Money spent later counts for less. The discount factor turns the cost of a decision year, and of every year it stands for, into its value in ' + x.y0 + ':' : 'The discount rate is zero, so every year’s money counts the same, and a decision year counts once for each year it stands for:');
    d.math(o.rate > 0 ? 'disc' : 'disc_zero');
    d.p('Two results follow from these sums. The present cost is the cost of every year multiplied by its discount factor and added up. The levelised cost of energy (LCOE) divides it by the energy served, discounted in the same way, which gives the one flat price per MWh that would pay for the whole plan:');
    d.math('lcoe');
    d.where([o.rate > 0 && ['r', 'real discount rate'], ['L', 'life of the plant, years'], o.rate > 0 && ['y', 'the decision year and the first year'], ['Y', 'years the decision year stands for'], ['C', 'cost of the year'], ['E', 'energy served in the year, MWh']]);
  }

  /* ── 3. Assumptions ── */
  function assumptions(d, x, R){
    var o = x.o, S = x.S, m = x.m, C = x.C, Cl = x.Cl, L = m.load, fileLoad = CX.isCustom(L), many = x.K > 1, li;
    d.section('Assumptions');
    d.p('The results hold under the conditions below, which come from the inputs of this run and from how the model represents a power system. They are grouped by the part of the study they affect.');

    d.h('Years and money');
    d.bullets([
      many ? 'The plan has ' + R.count(x.K) + ' decision years, ' + R.list(x.P.map(String)) + '. Each stands for the years up to the next one, at its own level of demand.' : 'The plan has one decision year, ' + x.y0 + (x.res.years[0] > 1 ? ', which stands for every year to ' + o.end : '') + '.',
      o.step > 1 && many ? 'A plant in service in a decision year runs, and is paid for, in every year that decision year stands for. A retirement that falls between two decision years takes effect at the next one.' : '',
      'All money is at ' + x.y0 + ' prices, with no inflation. ' + (o.rateMode === 'nominal' ? 'The ' + F.rate(o.nomRate) + '% nominal discount rate, less ' + F.rate(o.inflation) + '% inflation, is a real rate of ' + F.rate(o.rate) + '%' : 'The discount rate of ' + F.rate(o.rate) + '% is a real one') + (o.rate > 0 ? ', so a cost ten years out counts ' + Math.pow(1 + o.rate / 100, -10).toFixed(2) + ' of the same cost today.' : '.')
    ]);

    var weekWord = !L.dv ? ', the same on every day of the week' : L.dm === 'week' ? ', with its own level for each day of the week' : ', with its own level for weekdays and weekends';
    d.h('Demand');
    d.bullets([
      'Peak demand is ' + F.mw(o.peak) + ' MW in ' + o.start + (o.growth > 0 ? ' and grows by ' + F.pct(o.growth) + '% a year.' : o.growth < 0 ? ' and falls by ' + F.pct(-o.growth) + '% a year.' : ' and stays there.'),
      fileLoad ? 'Demand follows the hourly file supplied with the plan, with its highest hour set to the peak.' : 'Demand follows the ' + CX.PROFILES[CX.loadBase(L)].label + ' profile' + (Array.isArray(L.hrs) ? ', edited by hand,' : '') + ' through each day' + weekWord + '.',
      fileLoad ? '' : 'The climate is ' + (Cl.peaks ? 'temperate' : 'tropical') + '. ' + (function(){ var top = Cl.seasons.filter(function(s){ return s.dem === 1; }), rest = Cl.seasons.filter(function(s){ return s.dem !== 1; }); return 'Demand is highest in ' + R.list(top.map(function(s){ return inSeason(s.name); })) + ', and peaks at ' + R.list(rest.map(function(s){ return Math.round(s.dem * 100) + '% of that level in ' + inSeason(s.name); })) + '.'; })(),
      o.stress ? 'One still, overcast day at the peak stands for ' + CX.STRESS.days + ' days of ' + inSeason(S.peakSeason) + ', with a quarter of the usual sun and a tenth of the usual wind.' : '',
      o.shed ? 'Demand may go unserved, at a cost of ' + F.money(o.voll, C) + ' per MWh, when that is cheaper than building for it.' : 'All demand must be served in every hour.'
    ]);

    var vre = x.techs.filter(function(e){ return e.kind === 'pv' || e.kind === 'wind'; }), placed = vre.filter(function(e){ return CX.isLoc(e.prof) && CX.locFits(e.prof, o.climate); });
    var filed = vre.filter(function(e){ return CX.isCustom(e.prof); }), own = vre.filter(function(e){ return placed.indexOf(e) < 0 && filed.indexOf(e) < 0; });
    var firm = x.kind('firm'), learn = x.techs.filter(function(e){ return e.build && e.learn; }), lim = x.techs.filter(function(e){ return e.build && e.max > 0; }), units = x.techs.filter(function(e){ return e.build && e.unit > 0; });
    var cf = function(e){ return F.pct(100 * CX.avail(e, S).cf) + '%'; };
    li = [
      placed.length ? 'Output from ' + R.list(placed.map(x.nm)) + ' follows the hourly weather of a real place, listed in {sec:Input Data}. Each season is represented by its average ' + (placed.some(function(e){ return e.prof.dv; }) ? 'day or by a typical run of days' : 'day') + ', and every decision year sees the same weather.' : '',
      own.length ? 'Output from ' + R.list(own.map(x.nm)) + ' follows the sun and wind of the climate, scaled so that a year gives a capacity factor of ' + R.list(own.map(function(e){ return cf(e) + ' (' + x.nm(e) + ')'; })) + '.' : '',
      filed.length ? 'Output from ' + R.list(filed.map(x.nm)) + ' follows the hourly file supplied with the plan.' : '',
      vre.length ? 'Solar and wind output that is not needed can be left unused at no cost.' : '',
      firm.length ? 'Other plant can run anywhere between zero and its availability in any hour, with no start-up cost and no minimum output.' : '',
      x.kind('store').length ? 'Storage loses energy equally on the way in and on the way out, and carries its charge from one typical day to the next.' : '',
      learn.length ? 'The capital cost of new plant changes every year: ' + R.list(learn.map(function(e){ return x.nm(e) + ' by ' + (e.learn > 0 ? '+' : '−') + F.pct(Math.abs(100 * e.learn)) + '%'; })) + '.' : '',
      lim.length ? 'No more than ' + R.list(lim.map(function(e){ return F.mw(e.max) + ' MW of ' + x.nm(e); })) + ' may be in service at once, existing plant included.' : '',
      units.length ? R.list(units.map(function(e){ return x.nm(e) + ' is built in units of ' + F.mw(e.unit) + ' MW'; })) + '.' : ''
    ];
    d.h('Generation and storage');
    d.bullets(li);

    d.h('The system as a whole');
    d.bullets([
      'The grid is a single point. Every plant can serve every load, with no network limits or losses.',
      'Every hour of demand and weather is known in advance, so storage and plant are used as well as they could be.',
      'No reserve margin is held beyond what the typical days need.',
      'Plant already in service leaves only on its own retirement date, never earlier to save cost.',
      o.carbon > 0 ? 'CO₂ is priced at ' + F.money(o.carbon, C) + ' a tonne in ' + o.start + (o.carbonGrow > 0 && many ? ', rising ' + F.pct(o.carbonGrow) + '% a year to ' + F.money(CX.carbonAt(o, x.yL), C) + ' in ' + x.yL : many ? ' and stays at that price' : '') + '.' : '',
      o.netZero ? 'No plant that emits CO₂ may run from ' + o.nzYear + ' on.' : ''
    ]);
  }

  /* ── 4. Input Data ── */
  function inputs(d, x, R, input){
    var o = x.o, m = x.m, C = x.C, L = m.load, any = function(l, f){ return l.some(f); }, dash = '–', money = C || 'currency';
    var old = x.techs.filter(function(e){ return e.exist > 0; }), nw = x.techs.filter(function(e){ return e.build; }), file = CX.isCustom(L) || any(x.techs, function(e){ return CX.isCustom(e.prof); });
    d.section('Input Data');
    d.p('The study was run on the inputs below, as they stood on the planner’s form when the plan was solved. Entering them again reproduces the results' + (file ? ', together with the hourly file that was supplied' : '') + '. Costs are in ' + (C ? C : 'the currency of the plan') + ' at ' + x.y0 + ' prices.');

    d.h('Demand and planning years');
    var kv = [{ head: 'Input', w: '*', left: true }, { head: 'Value', w: 230, left: true }];
    d.table('in-demand', { caption: 'Demand and planning years', cols: kv, rows: [
      ['Peak demand in ' + o.start, F.mw(o.peak) + ' MW'], ['Demand growth', F.pct(o.growth).replace('-', '−') + '% a year'], ['Climate', CX.CLIMATES[o.climate].label],
      ['Load profile', CX.isCustom(L) ? 'Hourly file' : CX.PROFILES[CX.loadBase(L)].label + (Array.isArray(L.hrs) ? ', edited' : '')],
      ['Days that differ within a week', CX.isCustom(L) ? 'As in the file' : !L.dv ? 'None' : L.dm === 'week' ? 'Every day' : 'Weekday and weekend'],
      o.stress ? ['Still, overcast peak day', 'Included'] : null, ['First and last year', o.start + ' to ' + o.end], ['Years between decisions', String(o.step)]
    ].filter(Boolean) });

    d.h('Policy and economics');
    d.table('in-policy', { caption: 'Policy and economics', cols: kv, rows: [
      o.rateMode === 'nominal' ? ['Discount rate, nominal', F.rate(o.nomRate) + '% a year'] : null, o.rateMode === 'nominal' ? ['Inflation', F.rate(o.inflation) + '% a year'] : null,
      ['Discount rate' + (o.rateMode === 'nominal' ? ', real' : ' (real)'), F.rate(o.rate) + '% a year'],
      ['Carbon price', o.carbon > 0 ? F.money(o.carbon, C) + ' a tonne in ' + o.start + (o.carbonGrow > 0 ? ', rising ' + F.pct(o.carbonGrow) + '% a year' : '') : 'None'],
      ['Year from which no CO₂ is emitted', o.netZero ? String(o.nzYear) : 'Not set'], ['Unserved demand', o.shed ? 'Allowed, at ' + F.money(o.voll, C) + ' per MWh' : 'Not allowed']
    ].filter(Boolean) });

    if(old.length){
      d.h('Plant in service today');
      var has = { av: any(old, function(e){ return e.kind === 'firm'; }), cf: any(old, function(e){ return e.kind === 'pv' || e.kind === 'wind'; }), co: any(old, function(e){ return e.co2 > 0; }) };
      d.table('in-old', { caption: 'Plant in service in ' + x.y0, cols: [{ head: 'Plant', w: '*', left: true }, { head: 'Type', w: 'auto', left: true }, { head: 'Capacity (MW)', w: 'auto' }, { head: 'Retires in', w: 'auto' }, { head: 'Fixed O&M (' + money + '/kW a year)', w: 74 }, { head: 'Running cost (' + money + '/MWh)', w: 66 }]
          .concat(has.av || has.cf ? [{ head: has.av && has.cf ? 'Availability or capacity factor' : has.av ? 'Availability' : 'Capacity factor', w: 62 }] : [], has.co ? [{ head: 'CO₂ (t/MWh)', w: 44 }] : []),
        rows: old.map(function(e){ return [x.nm(e), CX.KIND_WORD[e.kind], F.mw(e.exist), e.retire ? String(e.retire) : dash, F.money(e.fom), F.price(e.vom)].concat(has.av || has.cf ? [perf(x, e)] : [], has.co ? [e.co2 > 0 ? String(e.co2) : '0'] : []); }) });
    }
    if(nw.length){
      d.h('Technologies that can be built');
      d.p('For each technology the plan may add, the first table gives what it costs and the second what it can do. Capital costs are for a plant built in ' + x.y0 + '.');
      d.table('in-cost', { caption: 'Cost of new plant', cols: [{ head: 'Technology', w: '*', left: true }, { head: 'Capital (' + money + '/kW)', w: 62 }, { head: 'Change a year', w: 52 }, { head: 'Fixed O&M (' + money + '/kW a year)', w: 78 }, { head: 'Running cost (' + money + '/MWh)', w: 72 }, { head: 'Life (years)', w: 44 }],
        rows: nw.map(function(e){ return [x.nm(e), F.money(e.capex), e.learn ? (e.learn > 0 ? '+' : '−') + F.pct(Math.abs(100 * e.learn)) + '%' : '0%', F.money(e.fom), F.price(e.vom), String(e.life)]; }) });
      var h = { co: any(nw, function(e){ return e.co2 > 0; }), st: any(nw, function(e){ return e.kind === 'store'; }), fr: any(nw, function(e){ return e.from > x.y0; }), mx: any(nw, function(e){ return e.max > 0; }), un: any(nw, function(e){ return e.unit > 0; }) };
      var cols = [{ head: 'Technology', w: '*', left: true }, { head: 'Availability or capacity factor', w: 66 }], pick = [function(e){ return x.nm(e); }, function(e){ return perf(x, e); }];
      var add = function(on, head, w, f){ if(on){ cols.push({ head: head, w: w }); pick.push(f); } };
      add(h.co, 'CO₂ (t/MWh)', 44, function(e){ return e.kind === 'store' ? dash : e.co2 > 0 ? String(e.co2) : '0'; });
      add(h.st, 'Storage hours', 44, function(e){ return e.kind === 'store' ? String(e.hours) : dash; });
      add(h.st, 'Round-trip efficiency', 52, function(e){ return e.kind === 'store' ? F.pct(100 * e.rte) + '%' : dash; });
      add(h.fr, 'Earliest year', 42, function(e){ return e.from ? String(Math.max(e.from, x.y0)) : String(x.y0); });
      add(h.mx, 'Most in service (MW)', 56, function(e){ return e.max > 0 ? F.mw(e.max) : 'No limit'; });
      add(h.un, 'Unit size (MW)', 44, function(e){ return e.unit > 0 ? F.mw(e.unit) : 'Any'; });
      d.table('in-perf', { caption: 'Performance and limits of new plant', cols: cols, rows: nw.map(function(e){ return pick.map(function(f){ return f(e); }); }) });
    }
    var W = global.REW, sited = W ? x.techs.filter(function(e){ return CX.isLoc(e.prof) && CX.locFits(e.prof, o.climate); }) : [];
    if(sited.length){
      d.h('Where the sun and wind are measured');
      d.table('in-site', { caption: 'Weather behind solar and wind output', cols: [{ head: 'Technology', w: '*', left: true }, { head: 'Place', w: 'auto', left: true }, { head: 'Coordinates', w: 'auto', left: true }, { head: 'Year', w: 34 }, { head: 'Capacity factor', w: 54 }],
        rows: sited.map(function(e){ var l = W.read(e.prof.loc, e.kind), at = W.coordText(l.lat, l.lon); return [x.nm(e), l.name || at, at, String(l.yr), perf(x, e)]; }), note: 'Hourly weather from NASA POWER.' });
    }
  }
  function perf(x, e){ return e.kind === 'store' ? '–' : e.kind === 'firm' ? F.pct(100 * e.avail) + '%' : F.pct(100 * CX.avail(e, x.S).cf) + '%'; }

  /* ── 5. Results ── */
  // A table by decision year, in parts of eight years where the plan has more.
  function byYear(d, key, x, o){
    for(var i = 0, n = 0; i < x.K; i += 8, n++){
      var to = Math.min(x.K, i + 8);
      if(x.K - to === 1) to = x.K;
      d.table(key + (n || ''), { caption: o.caption + (x.K > 9 ? ', ' + x.P[i] + ' to ' + x.P[to - 1] : ''), total: o.total, note: to === x.K ? o.note : '',
        cols: [{ head: o.head, w: x.K > 6 ? 112 : 150, left: true }].concat(x.P.slice(i, to).map(function(y){ return { head: String(y) }; })), rows: o.rows.map(function(r){ return [r[0]].concat(r[1].slice(i, to)); }) });
      if(to === x.K) break;
    }
  }
  function results(d, x, R, pics){
    var T = x.T, P = x.P, L = x.L, C = x.C, o = x.o, many = x.K > 1, res = x.res, all = function(a, f){ return a.map(f); };
    d.section('Results');
    d.p('This section follows the plan from what is built, to the energy it gives, to a single day of operation, and last to its cost.' + (many ? ' Each figure covers every year from ' + x.y0 + ' to ' + o.end + ', and a year between two decisions takes the values of the decision before it.' : ''));
    d.metrics([
      { label: 'Present cost', value: F.big(T.npv, C), sub: 'at ' + x.y0 + ' prices, ' + F.rate(o.rate) + '% discount rate' }, { label: 'Levelised cost of energy', value: F.price(T.avgCost, C), sub: 'per MWh served' },
      { label: 'Generation without CO₂', value: F.pct(100 * x.clean[L]) + '%', sub: 'in ' + x.yL + (many ? ', from ' + F.pct(100 * x.clean[0]) + '% in ' + x.y0 : '') }, { label: 'New capacity', value: F.mw(x.built) + ' MW', sub: 'built ' + (many ? 'over the plan' : 'in ' + x.y0) }]);

    /* What is built */
    d.h('Capacity');
    d.p('{fig:cap} shows the capacity in service each year against peak demand. ' + (x.built < 0.5 ? 'All of it is the plant in service today.' : x.techs.some(function(e){ return e.exist > 0; }) ? 'Hatched areas are the plant in service today, and solid areas are what the plan adds.' : 'All of it is added by the plan.'));
    d.fig('cap', pics.cap, 'Capacity in service and peak demand, by year');
    var s = [], c0 = x.cap[0], cL = x.cap[L], big = R.argmax(x.builtBy), lim = x.techs.filter(function(e){ return e.build && e.max > 0 && x.t(e).cap[L] >= e.max * 0.999; });
    var pk = F.mw(T.peak[0]) === F.mw(T.peak[L]) ? 'peak demand stays at ' + F.mw(T.peak[L]) + ' MW' : 'peak demand goes from ' + F.mw(T.peak[0]) + ' MW to ' + F.mw(T.peak[L]) + ' MW';
    if(many) s.push((F.mw(c0) === F.mw(cL) ? 'Capacity is ' + F.mw(cL) + ' MW both in ' + x.y0 + ' and in ' + x.yL : 'Capacity ' + (cL > c0 ? 'grows' : 'falls') + ' from ' + F.mw(c0) + ' MW in ' + x.y0 + ' to ' + F.mw(cL) + ' MW in ' + x.yL) + ', while ' + pk + '.',
      cL / T.peak[L] > c0 / T.peak[0] * 1.05 ? 'The system therefore ends with ' + (cL / T.peak[L]).toFixed(1) + ' MW in service for each MW of peak demand, against ' + (c0 / T.peak[0]).toFixed(1) + ' at the start.' : '');
    else s.push('The system has ' + F.mw(c0) + ' MW in service for a peak demand of ' + F.mw(T.peak[0]) + ' MW.');
    if(x.built >= 0.5){
      var step = x.mix.map(function(q){ return { name: q.name, mw: x.t(q.e).built[big] }; }).filter(function(q){ return q.mw > 0.01 * x.builtBy[big]; }).sort(function(a, b){ return b.mw - a.mw; });
      s.push((many ? 'The largest step is in ' + P[big] + ', when ' + F.mw(x.builtBy[big]) + ' MW is added' : 'Of this, ' + F.mw(x.built) + ' MW is new') + ': ' + R.list(step.map(function(q){ return F.mw(q.mw) + ' MW of ' + q.name; })) + '.');
    }
    x.gone.forEach(function(g){ s.push(subj(g.name) + (g.mw < x.t(g.e).exist[0] - EPS ? R.verb(g.name, ' loses ', ' lose ') : R.verb(g.name, ' leaves', ' leave') + ' service in ' + g.year + R.verb(g.name, ' and takes ', ' and take ')) + F.mw(g.mw) + ' MW ' + (g.mw < x.t(g.e).exist[0] - EPS ? 'in ' + g.year : R.verb(g.name, 'with it', 'with them')) + '.'); });
    lim.forEach(function(e){
      var from = x.t(e).cap.findIndex(function(_, k){ return x.t(e).cap.slice(k).every(function(v){ return v >= e.max * 0.999; }); });
      s.push(subj(x.nm(e)) + R.verb(x.nm(e), ' reaches', ' reach') + ' the limit of ' + F.mw(e.max) + ' MW' + (many ? ' in ' + P[from] + (from < L ? R.verb(x.nm(e), ' and stays', ' and stay') + ' there' : '') : '') + '.');
    });
    d.p(s);
    var rows = [];
    x.techs.forEach(function(e){ if(x.t(e).built.some(function(v){ return v > EPS; })) rows.push([x.nm(e), all(x.t(e).built, zeroAs(F.mw))]); });
    var nb = rows.length;
    x.techs.forEach(function(e){ if(x.t(e).retired.some(function(v){ return v > EPS; })) rows.push([x.nm(e) + ', retired', all(x.t(e).retired, function(v){ return v > EPS ? '−' + F.mw(v) : '–'; })]); });
    if(nb || rows.length) byYear(d, 'build', x, { caption: 'Capacity added and retired in each decision year (MW)', head: 'Technology', rows: rows });
    byYear(d, 'cap', x, { caption: 'Capacity in service in each decision year (MW)', head: 'Technology', total: 2,
      rows: x.techs.filter(function(e){ return x.t(e).cap.some(function(v){ return v > EPS; }); }).map(function(e){ return [x.nm(e), all(x.t(e).cap, zeroAs(F.mw))]; }).concat([['Total', all(x.cap, F.mw)], ['Peak demand', all(T.peak, F.mw)]]), note: 'Storage is counted at its power rating.' });

    /* The energy it gives */
    var hasStore = x.stores.some(function(e){ return R.sum(x.t(e).gen) > 1; });
    d.h('Energy');
    d.p('Capacity says what a system could do, and energy what it does. {fig:energy} shows how much each source gives in a year, with demand as the dashed line.' + (hasStore ? ' Where the areas rise above that line, the difference is energy taken in by storage to be given back later.' : ''));
    d.fig('energy', pics.energy, 'Energy by source and demand, by year');
    s = [];
    var r0 = x.rank(0), rL = x.rank(L), lead = P.map(function(_, k){ return x.rank(k)[0]; }), gw = function(e, k){ return F.gwh(x.t(e).gen[k]) + ' GWh (' + R.pct(x.share(e, k)) + ')'; };
    if(r0.length){
      s.push(subj(x.nm(r0[0])) + R.verb(x.nm(r0[0]), ' is', ' are') + ' the largest source in ' + x.y0 + ', with ' + gw(r0[0], 0) + ' of generation.');
      var turns = [];
      lead.forEach(function(e, k){ if(k && e && e !== lead[k - 1]) turns.push(x.nm(e) + ' in ' + P[k]); });
      if(turns.length) s.push('The lead passes to ' + R.list(turns) + '.');
      else if(many) s.push('It stays the largest in every decision year.');
      if(many && rL.length && (rL.length > 1 || rL[0] !== r0[0] || F.gwh(x.t(rL[0]).gen[L]) !== F.gwh(x.t(rL[0]).gen[0]))) s.push('By ' + x.yL + ', ' + (rL.length > 1 ? R.list(rL.slice(0, 2).map(function(e){ return subj(x.nm(e)) + R.verb(x.nm(e), ' gives ', ' give ') + gw(e, L); })) : subj(x.nm(rL[0])) + R.verb(x.nm(rL[0]), ' gives ', ' give ') + gw(rL[0], L)) + '.');
      var fade = x.gens.filter(function(e){ return x.share(e, 0) > 0.05 && x.t(e).gen[L] < 1 && many; });
      if(fade.length) s.push(R.list(fade.map(x.nm)) + R.verb(fade.map(x.nm), ' gives', ' give') + ' nothing by then.');
    }
    d.p(s);
    rows = x.techs.filter(function(e){ return x.t(e).gen.some(function(v){ return v > 1; }); }).map(function(e){ return [x.nm(e) + (e.kind === 'store' ? ' (given back)' : ''), all(x.t(e).gen, zeroAs(F.gwh, 1))]; });
    x.stores.forEach(function(e){ if(R.sum(x.t(e).charge) > 1) rows.push([x.nm(e) + ' (taken in)', all(x.t(e).charge, function(v){ return v > 1 ? '−' + F.gwh(v) : '–'; })]); });
    if(x.short) rows.push(['Demand left unserved', all(T.shedEnergy, zeroAs(F.gwh, 1))]);
    rows.push(['Demand', all(T.energy, F.gwh)]);
    byYear(d, 'energy', x, { caption: 'Energy by source in each decision year (GWh a year)', head: 'Source', rows: rows, total: 1 });

    /* A day of it */
    d.h('A typical day');
    d.p('The yearly totals rest on what happens hour by hour. {fig:day0} shows the typical days of ' + x.y0 + ', the cheapest plant to run at the bottom and demand as the dashed line.' + (hasStore ? ' Storage is above zero when it gives energy and below when it takes energy in.' : ''));
    d.fig('day0', pics.day0, 'Supply and demand over the typical days of ' + x.y0);
    d.p(daySays(x, 0, R));
    if(pics.dayL){
      d.p('By ' + x.yL + ' the same days are met in a different way, as {fig:dayL} shows.');
      d.fig('dayL', pics.dayL, 'Supply and demand over the typical days of ' + x.yL);
      d.p(daySays(x, L, R));
    }

    else if(many) d.p('The typical days of ' + x.yL + ' look the same.');

    /* What it costs */
    d.h('Cost');
    d.p('{fig:cost} brings these together as money. The bars are what each year costs at ' + x.y0 + ' prices, before discounting, and the line is that cost divided by the energy served.');
    d.fig('cost', pics.cost, 'Cost and levelised cost, by year');
    s = [];
    var ct = function(k){ return x.parts.slice().sort(function(a, b){ return b.a[k] - a.a[k]; })[0]; }, p0 = ct(0), pL = ct(L), be = function(n){ return n.slice(-1) === 's' ? ' are' : ' is'; };
    if(many){
      s.push(mny(T.cost[0], C) === mny(T.cost[L], C) ? 'A year costs ' + mny(T.cost[0], C) + ', the same in ' + x.yL + ' as in ' + x.y0 + '.' : 'A year costs ' + mny(T.cost[0], C) + ' in ' + x.y0 + ' and ' + mny(T.cost[L], C) + ' in ' + x.yL + '.');
      var hi = R.argmax(x.lcoe), lo = R.argmin(x.lcoe);
      if(x.lcoe[hi] / x.lcoe[lo] > 1.02) s.push('For each MWh served, the cost is lowest in ' + P[lo] + ', at ' + F.price(x.lcoe[lo], C) + ', and highest in ' + P[hi] + ', at ' + F.price(x.lcoe[hi], C) + '.');
      else s.push('For each MWh served, it stays close to ' + F.price(x.lcoe[L], C) + ' throughout.');
    } else s.push('The year costs ' + mny(T.cost[0], C) + ', or ' + F.price(x.lcoe[0], C) + ' for each MWh served.');
    s.push(R.cap(p0.name) + be(p0.name) + ' the largest part' + (many ? ' at the start' : '') + ', at ' + R.pct(p0.a[0] / T.cost[0]) + '.');
    if(many){
      if(p0 === pL) s.push('This is still so in ' + x.yL + ', at ' + R.pct(pL.a[L] / T.cost[L]) + '.');
      else { var tk = P.findIndex(function(_, k){ return P.slice(k).every(function(__, j){ return ct(k + j) === pL; }); }); s.push('From ' + P[tk] + ' it is ' + pL.name + ', which reach' + (pL.name.slice(-1) === 's' ? '' : 'es') + ' ' + R.pct(pL.a[L] / T.cost[L]) + ' in ' + x.yL + '.'); }
    }
    d.p(s);
    rows = [['Capital, as yearly payments', T.capex], ['Fixed O&M', T.fom], ['Fuel and running', T.vom], ['Carbon', T.co2cost], ['Lost load', T.shedCost]].filter(function(r){ return r[1].some(function(v){ return v > 0.5; }); }).map(function(r){ return [r[0], all(r[1], function(v){ return millions(v, R); })]; });
    byYear(d, 'cost', x, { caption: 'Cost of each decision year (' + (C ? C + ' ' : '') + 'million a year, ' + x.y0 + ' prices)', head: 'Cost', total: 1, rows: rows.concat([['Total', all(T.cost, function(v){ return millions(v, R); })]]),
      note: 'Before discounting. The present cost multiplies each total by the discount factor in {tab:years} and adds them up.' });

    /* The years side by side */
    d.h(many ? 'The decision years side by side' : 'The year in figures');
    s = [];
    var low = R.argmin(T.emis), firm = T.firm[L] < T.peak[L] * 0.999;
    if(T.emis.every(function(v){ return v < 0.5; })) s.push('No CO₂ is emitted in any decision year.');
    else if(many && co2(T.emis[0]) === co2(T.emis[L])) s.push('Emissions are ' + co2(T.emis[0]) + ' of CO₂ both in ' + x.y0 + ' and in ' + x.yL + '.');
    else if(many) s.push('Emissions go from ' + co2(T.emis[0]) + ' of CO₂ in ' + x.y0 + ' to ' + (T.emis[L] < 0.5 ? 'none' : co2(T.emis[L])) + ' in ' + x.yL + (low > 0 && low < L && T.emis[L] > T.emis[low] * 1.1 ? ', after a low of ' + co2(T.emis[low]) + ' in ' + P[low] : '') + '.');
    else s.push('The year emits ' + co2(T.emis[0]) + ' of CO₂.');
    if(firm && !x.short) s.push('Storage and the plant that can run on demand come to ' + F.mw(T.firm[L]) + ' MW in ' + x.yL + ', which is less than the ' + F.mw(T.peak[L]) + ' MW peak. The plan therefore counts on some sun or wind when demand is highest.');
    if(!firm) s.push('Storage and the plant that can run on demand come to ' + F.mw(T.firm[L]) + ' MW in ' + x.yL + ', enough on paper to cover the ' + F.mw(T.peak[L]) + ' MW peak without sun or wind' + (x.stores.length ? ', for as long as the storage lasts.' : '.'));
    d.p(many ? '{tab:years} sets the main results of each decision year next to one another.' : '{tab:years} gathers the main results of the year.', s);
    byYear(d, 'years', x, { caption: 'Main results of each decision year', head: 'Result', rows: [
      ['Years it stands for', all(res.years, String)], ['Peak demand (MW)', all(T.peak, F.mw)], ['Demand (GWh)', all(T.energy, F.gwh)], x.short ? ['Demand left unserved (GWh)', all(T.shedEnergy, zeroAs(F.gwh, 1))] : null, ['Capacity in service (MW)', all(x.cap, F.mw)],
      ['Storage and plant on demand (MW)', all(T.firm, F.mw)], T.curtail.some(function(v){ return v > 1; }) ? ['Sun and wind left unused (GWh)', all(T.curtail, zeroAs(F.gwh, 1))] : null, ['Generation without CO₂', all(x.clean, function(v){ return F.pct(100 * v) + '%'; })],
      ['CO₂ emitted (thousand tonnes)', all(T.emis, function(v){ return v < 0.5 ? '0' : R.group(v / 1000, v < 1e5 ? 1 : 0); })], ['Levelised cost (' + (C || '') + '/MWh)', all(x.lcoe, function(v){ return F.price(v); })], ['Discount factor', all(res.disc, function(v){ return v.toFixed(3); })]
    ].filter(Boolean), note: 'Plant on demand is counted after its availability. The discount factor covers every year the decision year stands for.' });
  }
  function zeroAs(f, least){ return function(v){ return Math.abs(v) > (least || EPS) ? f(v) : '–'; }; }
  function millions(v, R){ return Math.abs(v) < 0.5 ? '–' : R.group(v / 1e6, Math.abs(v) < 1e9 ? 1 : 0); }

  // What a decision year's typical days show: the peak hour, the sun, storage and what goes unused.
  function daySays(x, k, R){
    var res = x.res, load = res.load[k], t = R.argmax(load), s = [];
    var at = x.techs.map(function(e){ return { e: e, v: x.t(e).p[k][t] }; }).filter(function(q){ return q.v > 0.03 * load[t]; }).sort(function(a, b){ return b.v - a.v; });
    s.push('Demand is highest at ' + when(res, t) + ', at ' + F.mw(load[t]) + ' MW.');
    if(at.length) s.push(at.length === 1 && !(res.shed[k][t] > 0.03 * load[t]) ? subj(x.nm(at[0].e)) + R.verb(x.nm(at[0].e), ' meets', ' meet') + ' it.' : 'It is met by ' + R.list(at.map(function(q){ return F.mw(q.v) + ' MW from ' + x.nm(q.e); })) + '.');
    if(res.shed[k][t] > 0.03 * load[t]) s.push('The remaining ' + F.mw(res.shed[k][t]) + ' MW is left unserved.');
    var pv = x.kind('pv'), sun = load.map(function(_, h){ return R.sum(pv, function(e){ return x.t(e).p[k][h]; }); }), ts = R.argmax(sun);
    if(sun[ts] > 0.1 * load[ts]) s.push((pv.length === 1 ? subj(x.nm(pv[0])) + R.verb(x.nm(pv[0]), ' reaches ', ' reach ') : 'Solar reaches ') + F.mw(sun[ts]) + ' MW at ' + when(res, ts) + ', ' + (sun[ts] > load[ts] * 1.005 ? 'more than the ' + F.mw(load[ts]) + ' MW of demand in that hour.' : R.pct(sun[ts] / load[ts]) + ' of demand in that hour.'));
    var st = x.stores.some(function(e){ return x.t(e).gen[k] > 1; }) ? storage(x, k, R) : null;
    var on = x.stores.filter(function(e){ return x.t(e).gen[k] > 1; }).map(x.nm);
    if(st) s.push(R.list(on) + R.verb(on, ' fills', ' fill') + ' mainly from ' + R.list(st.fills) + ' and ' + R.verb(on, 'empties', 'empty') + ' mainly from ' + R.list(st.empties) + '.');
    var spill = res.blocks.map(function(b){ var q = 0; for(var h = b.from; h < b.from + b.len; h++) x.techs.forEach(function(e){ var d = x.t(e); if(d.avail && (e.kind === 'pv' || e.kind === 'wind')) q += Math.max(0, d.avail[h] * d.cap[k] - d.p[k][h]) * res.w[h]; }); return q; }), tot = R.sum(spill);
    if(tot > 0.005 * x.T.gen[k]){
      var by = {}, best = null;
      res.blocks.forEach(function(b, i){ by[b.season] = (by[b.season] || 0) + spill[i]; });
      Object.keys(by).forEach(function(n){ if(!best || by[n] > by[best]) best = n; });
      s.push('The lower panel shows the sun and wind left unused, ' + (by[best] > 0.995 * tot ? 'all of it in ' : by[best] > 0.5 * tot ? 'most of it in ' : 'the largest share of it in ') + inSeason(best) + '.');
    }
    return s;
  }

  // Whether the typical days of decision year k are run at all differently from the first year's.
  function differs(x, k){
    var gap = 0, all = 0;
    x.techs.forEach(function(e){ x.t(e).p[k].forEach(function(v, t){ gap += Math.abs(v - x.t(e).p[0][t]); all += Math.abs(v); }); });
    return gap > 0.01 * all;
  }

  /* ── The figures, drawn on the report's stage ── */
  function figures(x, R){
    var W = 660, H = { cap: 330, energy: 310, day: 330, cost: 310 }, L = x.L, out = {};
    var spills = function(k){ return x.T.curtail[k] > 1; };
    R.stage(W, { cap: H.cap, energy: H.energy, day: H.day, cost: H.cost, costSub: 0 }, function(els){
      var ids = { costSub: els.costSub.legend };
      ['cap', 'energy', 'day', 'cost'].forEach(function(k){ ids[k + 'Canvas'] = els[k].canvas; ids[k + 'Legend'] = els[k].legend; });
      global.CXCharts.onStage(ids, function(){
        var shoot = function(key, tall){
          els[key].wrap.style.height = (tall ? 440 : H[key]) + 'px';
          var ch = global.CXCharts.get(key);
          // Its opening animation would still be on its first frame: end it and draw the last.
          ch.options.animation = false;
          ch.stop(); ch.resize(); ch.update('none'); ch.draw();
          return R.picture(els[key].canvas, global.CXCharts.key(key, els[key].canvas.width));
        };
        global.CXCharts.render(x.res, x.m, { cur: x.C, year: 0 });
        out.cap = shoot('cap'); out.energy = shoot('energy'); out.cost = shoot('cost'); out.day0 = shoot('day', spills(0));
        if(L > 0 && differs(x, L)){ global.CXCharts.year(L); out.dayL = shoot('day', spills(L)); }
      });
    });
    return out;
  }

  function write(d, input, R){
    var x = facts(input, R), o = x.o;
    d.cover({ title: 'Capacity Expansion Study', subtitle: 'Least-cost plan for a ' + F.mw(o.peak) + ' MW power system, ' + (o.end > o.start ? o.start + ' to ' + o.end : String(o.start)) });
    summary(d, x, R);
    method(d, x, R);
    assumptions(d, x, R);
    inputs(d, x, R, input);
    results(d, x, R, figures(x, R));
  }
})(window);
