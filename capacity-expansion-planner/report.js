/* ──────────────────────────────────────────────────────────────────────────
   Capacity Expansion Planner: what its downloaded report says

   Loaded by ../report/button.js on Download Report, never with the page. It
   reads the solved plan (cx-core.js, read()) and writes the six sections;
   ../report/compose.js numbers and stages them, ../report/pdf.js sets them.

   ── Rules for every sentence here ──
   - Third person. A figure in Results is a point, a sum or a difference of
     what the figure or table beside it shows.
   - No cause the model does not hold, no forecast and no advice.
   - Only what this plan uses: no storage, no word about storage; no sun, no
     word about sun.
   - A reader names their own plant. Keep a name off the front of a sentence
     where another order reads as well, and let R.verb and subj do the rest.
   - The Executive Summary tells the study as a story: the situation, the
     answer, what it changes, what it costs, how to read it. Each paragraph
     opens on this plan's own finding and keeps only the figures that prove
     it, rounded (about 4,400 MW); Results gives them in full.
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
    var x = { res: res, m: m, o: o, T: T, P: P, K: K, L: L, many: K > 1, y0: P[0], yL: P[L], C: input.cur || '', S: CX.sample(m, o), Cl: CX.CLIMATES[o.climate] };
    x.nm = CX.nameOf;
    x.techs = m.tech.filter(function(e){ return res.tech[e.id] && (e.exist > 0 || e.build); });
    x.t = function(e){ return res.tech[e.id]; };
    x.kind = function(k){ return x.techs.filter(function(e){ return e.kind === k; }); };
    x.sum = function(f, k){ return R.sum(x.techs, function(e){ return x.t(e)[f][k]; }); };
    x.cap = P.map(function(_, k){ return x.sum('cap', k); });
    x.builtBy = P.map(function(_, k){ return x.sum('built', k); });
    x.mix = x.techs.map(function(e){ return { e: e, name: x.nm(e), mw: R.sum(x.t(e).built) }; }).filter(function(q){ return q.mw >= EPS; }).sort(function(a, b){ return b.mw - a.mw; });
    x.built = R.sum(x.mix, function(q){ return q.mw; });
    x.offered = x.techs.some(function(e){ return e.build; });
    // One number of decimals for the whole report: a system of some size is told in whole MW and GWh.
    var dm = Math.max.apply(null, x.cap) >= 500 ? 0 : 1, dg = Math.max.apply(null, T.energy) >= 1e6 ? 0 : 1;
    x.mw = function(v){ return R.group(Math.abs(v) < EPS ? 0 : v, dm); };
    x.gwh = function(v){ return R.group(Math.abs(v) < 0.5 ? 0 : v / 1000, dg); };
    x.least = 0.5 * Math.pow(10, -dm);          // the smallest MW that shows
    // Existing plant that goes, and plant built in the plan whose life ends inside it.
    x.gone = []; x.worn = [];
    x.techs.forEach(function(e){
      var t = x.t(e);
      for(var k = 1; k < K; k++){
        var old = t.exist[k - 1] - t.exist[k], own = t.retired[k] - Math.max(0, old);
        if(old > EPS) x.gone.push({ e: e, name: x.nm(e), mw: old, k: k, year: P[k] });
        if(own > EPS) x.worn.push({ e: e, name: x.nm(e), mw: own, k: k, year: P[k], renewed: Math.min(own, t.built[k]) });
      }
    });
    x.gone.sort(function(a, b){ return a.k - b.k; });
    /* Who supplies, storage aside. Plants with the same running cost,
       availability and CO₂ are one source here: the plan may share output
       between them any way it likes, so the split between them says nothing. */
    x.gens = x.techs.filter(function(e){ return e.kind !== 'store'; });
    x.srcs = [];
    x.gens.forEach(function(e){
      var key = e.kind === 'firm' ? [e.vom, e.avail, e.co2].join('|') : 'own' + e.id, q = x.srcs.filter(function(g){ return g.key === key; })[0];
      if(q) q.es.push(e); else x.srcs.push({ key: key, es: [e] });
    });
    x.srcs.forEach(function(g){
      g.es = g.es.filter(function(e){ return R.sum(x.t(e).gen) > 1; });
      var names = g.es.map(x.nm).filter(function(n, i, a){ return a.indexOf(n) === i; }), stem = names.length > 1 ? names[0].split(/[,(]/)[0].trim() : '';
      g.many = names.length > 1;
      g.name = !g.many ? names[0] || '' : stem && names.every(function(n){ return n.split(/[,(]/)[0].trim() === stem; }) ? 'the ' + R.count(names.length) + ' ' + stem + ' plants' : R.list(names);
      g.gen = P.map(function(_, k){ return R.sum(g.es, function(e){ return x.t(e).gen[k]; }); });
      g.old = R.sum(g.es, function(e){ return x.t(e).exist[0]; }) > EPS;
      g.vb = function(one, many){ return g.many ? many : R.verb(g.name, one, many); };
      g.subj = g.many ? g.name : subj(g.name);
    });
    x.srcs = x.srcs.filter(function(g){ return g.es.length; });
    x.share = function(g, k){ return T.gen[k] > 0 ? g.gen[k] / T.gen[k] : 0; };
    x.rank = function(k){ return x.srcs.filter(function(g){ return x.share(g, k) > 0.001; }).sort(function(a, b){ return x.share(b, k) - x.share(a, k); }); };
    x.clean = P.map(function(_, k){ return T.gen[k] > 0 ? T.cleanGen[k] / T.gen[k] : NaN; });
    x.lcoe = T.cost.map(function(c, k){ return T.served[k] > 0 ? c / T.served[k] : NaN; });
    x.shed = R.sum(T.shedEnergy) / Math.max(1, R.sum(T.energy));
    x.short = x.shed > 5e-5;
    x.stores = x.techs.filter(function(e){ return e.kind === 'store' && R.sum(x.t(e).cap) > EPS; });
    x.vre = x.techs.filter(function(e){ return e.kind === 'pv' || e.kind === 'wind'; });
    x.pv = function(a){ return R.sum(a, function(v, k){ return v * res.disc[k]; }); };
    // name opens a sentence, pays follows "it pays for".
    x.parts = [['the capital cost of new plant', 'new plant', T.capex], ['fixed operation and maintenance', 'fixed operation and maintenance', T.fom], ['fuel and other running costs', 'fuel and other running costs', T.vom], ['the price of CO₂', 'CO₂', T.co2cost], ['the value of lost load', 'demand left unserved', T.shedCost]]
      .map(function(q){ return { name: q[0], pays: q[1], a: q[2], pv: x.pv(q[2]), be: / costs$/.test(q[0]) ? ' are' : ' is' }; });
    // What the weather drives, in the words a table or a sentence uses: "Solar", "Wind", "Solar and wind".
    x.sky = function(list){ var pv = list.some(function(e){ return e.kind === 'pv'; }), wd = list.some(function(e){ return e.kind === 'wind'; }); return pv && wd ? 'solar and wind' : pv ? 'solar' : wd ? 'wind' : ''; };
    x.spill = function(k, h0, h1){
      return x.vre.map(function(e){ var d = x.t(e), q = 0; if(d.avail) for(var h = h0; h < h1; h++) q += Math.max(0, d.avail[h] * d.cap[k] - d.p[k][h]) * res.w[h]; return { e: e, q: q }; });
    };
    x.spilt = x.vre.filter(function(e){ return P.some(function(_, k){ return x.spill(k, 0, res.H).some(function(q){ return q.e === e && q.q > 1; }); }); });
    return x;
  }

  /* ── Small words ── */
  // A name as the subject of a sentence: "Coal, older station, retires" closes the comma it opened.
  function subj(name){ return /, /.test(name) ? name + ',' : name; }
  function mny(x, C){ return F.big(x, C).replace(/ bn$/, ' billion').replace(/ m$/, ' million'); }
  function plain(s){ return s.replace(/\.0(?!\d)/, ''); }
  function sharePct(s){ var p = 100 * s; return (p >= 0.1 ? F.pct(p) : String(+p.toPrecision(2))) + '%'; }
  function inSeason(name){ return /season/i.test(name) ? 'the ' + name.toLowerCase() : name.toLowerCase(); }
  function clock(h){ return (h < 10 ? '0' : '') + h + ':00'; }
  var DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
  function blockOf(res, t){ return res.blocks.filter(function(q){ return t >= q.from && t < q.from + q.len; })[0]; }
  // An hour of the sample as a reader says it: "18:00 in summer", "18:00 on a summer weekday".
  function when(res, t){
    var b = blockOf(res, t), i = t - b.from, h = clock(i % 24);
    if(b.stress) return h + ' on the still, overcast day';
    if(b.len > 24) return h + ' on the ' + DAYS[Math.floor(i / 24)] + ' of the ' + b.season.toLowerCase() + ' week';
    if(b.day) return h + ' on a ' + b.season.toLowerCase() + (b.day === 'Weekend' ? ' weekend day' : ' weekday');
    return h + ' in ' + inSeason(b.name);
  }
  // Emissions over the years in one unit: "from 4.41 to 0.61 million tonnes".
  function tonnes(a){
    var top = Math.max.apply(null, a), u = top >= 1e6 ? [1e6, ' million tonnes', 2] : top >= 1e3 ? [1e3, ' thousand tonnes', 1] : [1, ' tonnes', 0];
    return { n: function(v){ return v < 0.5 ? 'zero' : (v / u[0]).toFixed(u[2]); }, unit: u[1] };
  }

  /* When storage takes in and gives back over one or more days of decision
     year k. hours: which hours of the sample to read, folded on the clock. */
  function storage(x, k, R, from, to){
    var inn = [], out = [], w = x.res.w;
    for(var h = 0; h < 24; h++){ inn.push(0); out.push(0); }
    x.stores.forEach(function(e){ for(var t = from; t < to; t++){ var v = x.t(e).p[k][t]; if(v < 0) inn[(t - from) % 24] -= v * w[t]; else out[(t - from) % 24] += v * w[t]; } });
    var a = R.sum(inn), b = R.sum(out);
    if(!(a > 1 && b > 1)) return null;
    var part = function(p, tot, hrs){ return R.sum(hrs, function(q){ return p[q]; }) / tot; };
    var mid = [8, 9, 10, 11, 12, 13, 14, 15, 16], eve = [16, 17, 18, 19, 20, 21], night = [22, 23, 0, 1, 2, 3, 4, 5, 6];
    // The clock span it is at work in: a pause of an hour or two is not an end, a spell that moves little is left out.
    var span = function(p, tot){
      var top = Math.max.apply(null, p), on = p.map(function(v){ return v > 0.05 * top; });
      on = on.map(function(v, h){ return v || on[(h + 23) % 24] && (on[(h + 1) % 24] || on[(h + 2) % 24]) || on[(h + 1) % 24] && on[(h + 22) % 24]; });
      return R.hours(on, function(hrs){ return part(p, tot, hrs) >= 0.1; });
    };
    return { from: part(inn, a, mid) >= 0.75 ? 'the middle of the day' : part(inn, a, night) >= 0.75 ? 'the night' : null,
             to: part(out, b, eve) >= 0.75 ? 'the evening' : part(out, b, eve.concat(night)) >= 0.85 ? 'the evening and the night' : null,
             fills: span(inn, a), empties: span(out, b) };
  }

  /* ── 1. Executive Summary ── */
  function summary(d, x, R){
    var o = x.o, T = x.T, P = x.P, L = x.L, C = x.C, many = x.many, mw = function(v){ return R.about(v) + ' MW'; };
    var grows = T.peak[L] > T.peak[0] * 1.005, falls = T.peak[L] < T.peak[0] * 0.995;
    d.section('Executive Summary');

    /* The situation, and the question it raises. */
    var lost = R.sum(x.gone, function(g){ return g.mw; }), by = ' by ' + x.yL + (o.end > x.yL ? ', the last decision year' : '');
    var co2Too = o.carbon > 0 && o.netZero && o.nzYear <= x.yL, rising = o.carbonGrow > 0 && many ? ' and rising' : '';
    d.p(!many ? 'This study looks at a power system with a peak demand of ' + mw(T.peak[0]) + ' in ' + x.y0 + '.'
        : grows ? 'This study looks at a growing power system. Its peak demand is ' + mw(T.peak[0]) + ' in ' + x.y0 + ' and reaches ' + mw(T.peak[L]) + by + '.'
        : falls ? 'This study looks at a power system whose peak demand is easing, from ' + mw(T.peak[0]) + ' in ' + x.y0 + ' to ' + mw(T.peak[L]) + by + '.'
        : 'This study looks at a power system whose peak demand holds steady at ' + mw(T.peak[0]) + '.',
      x.gone.length === 1 ? 'Over the same years it loses ' + mw(lost) + ' of the plant it relies on today, as ' + subj(x.gone[0].name) + R.verb(x.gone[0].name, ' retires', ' retire') + ' in ' + x.gone[0].year + '.'
        : x.gone.length ? 'Over the same years it loses ' + mw(lost) + ' of the plant it relies on today: ' + R.list(x.gone.map(function(g){ return g.name + ' (' + R.about(g.mw) + ' MW) in ' + g.year; })) + '.' : '',
      x.offered ? 'The question is what to build' + (many ? ', how much of it and in which year,' : ' and how much of it,') + ' so that demand is met at the lowest total cost' + (many ? ' to ' + o.end : '') + '.'
        : 'The question is how well the plant already in service can meet that demand' + (many ? ' to ' + o.end : '') + ', and at what cost.',
      co2Too ? 'Two policies apply: CO₂ is priced at ' + F.money(o.carbon, C) + ' a tonne' + rising + ', and none may be emitted from ' + o.nzYear + ' on.'
        : o.carbon > 0 ? 'The plan also pays for the CO₂ it emits, at ' + F.money(o.carbon, C) + ' a tonne' + rising + '.'
        : o.netZero && o.nzYear <= x.yL ? 'From ' + o.nzYear + ' on, no CO₂ may be emitted.' : '');

    /* The answer. */
    if(x.built < 0.5){
      d.p(x.offered ? 'The least-cost answer is to build nothing new.' : 'No new plant is on offer, so the answer rests on what is there today.',
        x.short ? 'What is already in service' + (x.offered ? ' is the cheapest way through the plan, even though it' : '') + ' leaves part of the demand unserved.'
          : 'What is already in service covers the demand of every hour studied' + (x.offered ? ', and no new plant would save enough in running cost to pay for itself.' : '.'));
    } else {
      var a = x.mix[0], b = x.mix[1], big = R.argmax(x.builtBy), last = 0, first, s = [];
      x.builtBy.forEach(function(v, k){ if(v >= 0.5) last = k; });
      var out = x.gone.filter(function(g){ return g.k === big; }), sh = x.builtBy[big] / x.built, more = P.slice(1).filter(function(_, i){ return x.builtBy[i + 1] >= 0.5; }).length;
      var worn = R.sum(x.worn, function(q){ return q.renewed; }), wornBig = R.sum(x.worn, function(q){ return q.k === big ? q.renewed : 0; });
      s.push('The least-cost answer is to add ' + mw(x.built) + (!b ? ' of ' + a.name : '') + (many && last > 0 ? ' by ' + P[last] : many ? ' in ' + P[0] : '') +
        (!b ? '.' : x.mix.length === 2 ? ', made up of ' + a.name + ' (' + mw(a.mw) + ') and ' + b.name + ' (' + mw(b.mw) + ').' : ', ' + (R.pct((a.mw + b.mw) / x.built)) + ' of it ' + a.name + ' and ' + b.name + '.'));
      if(many && last > 0){
        if(big > 0) s.push('The largest step comes in ' + P[big] + ', when ' + mw(x.builtBy[big]) + ' enters service' + (out.length ? ' as ' + (out.length === 1 ? subj(out[0].name) + R.verb(out[0].name, ' leaves', ' leave') : R.list(out.map(function(g){ return g.name; })) + ' leave') : '') +
          (wornBig >= 0.5 ? (out.length ? '. Of that, ' : ', ') + R.about(wornBig).replace(/^about /, out.length ? 'about ' : '') + ' MW' + (out.length ? ' renews' : ' of it to renew') + ' plant built earlier in the plan' : '') + '.');
        else if(sh >= 0.4) s.push('The plan moves early: ' + mw(x.builtBy[0]) + ' of it enters service in ' + x.y0 + ', at the very start.');
        else s.push('The largest step is the first, ' + mw(x.builtBy[0]) + ' in ' + x.y0 + ', and building goes on in ' + (more === L ? 'every decision year after it' : 'the years after it') + '.');
        if(worn - wornBig >= 0.5) s.push(R.cap(mw(worn - wornBig)) + ' of the total renews plant built earlier in the plan that has reached the end of its life.');
      }
      var sto = x.stores.filter(function(e){ return R.sum(x.t(e).built) > EPS; }), clockOf = sto.length ? storage(x, L, R, 0, x.res.H - x.res.H % 24) : null;
      if(clockOf && clockOf.from && clockOf.to){
        first = Math.min.apply(null, sto.map(function(e){ return x.t(e).built.findIndex(function(v){ return v > EPS; }); }));
        s.push((many ? first > 0 ? 'From ' + P[first] + ' on, ' : 'From the start, ' : '') + (many ? subj(R.list(sto.map(x.nm))) : R.cap(subj(R.list(sto.map(x.nm))))) + R.verb(sto.map(x.nm), ' carries', ' carry') + ' energy from ' + clockOf.from + ' into ' + clockOf.to + '.');
      }
      d.p(s);
    }

    /* What that changes: where the energy comes from, and what it emits. */
    var r0 = x.rank(0), rL = x.rank(L); s = [];
    var pc = function(g, k){ return R.pct(x.share(g, k)); };
    if(many && r0.length && rL.length){
      var g0 = r0[0], gL = rL[0], then = rL[1] && x.share(rL[1], L) > 0.15 ? rL[1] : null, fade = x.share(g0, L);
      if(g0 === gL){
        var one = pc(g0, 0) === pc(g0, L);
        s.push(pc(g0, 0) === '100%' && one ? R.cap(g0.subj) + g0.vb(' gives', ' give') + ' all of the energy from first to last.'
          : R.cap(g0.subj) + g0.vb(' carries', ' carry') + ' the system throughout, with ' + pc(g0, 0) + ' of generation ' + (one ? 'from first to last' : 'in ' + x.y0 + ' and ' + pc(g0, L) + ' in ' + x.yL) + (then ? ', when ' + then.subj + then.vb(' gives', ' give') + ' another ' + pc(then, L) : '') + '.');
      } else s.push(g0.old ? (x.built >= 0.5 ? 'The new plant changes where the energy comes from. ' : 'Where the energy comes from changes over the plan. ') + R.cap(g0.subj) + g0.vb(' supplies ', ' supply ') + pc(g0, 0) + ' of generation in ' + x.y0 + ' and ' + (fade < 0.001 ? 'none' : pc(g0, L)) + ' by ' + x.yL + ', when ' + gL.subj + gL.vb(' leads', ' lead') + ' with ' + pc(gL, L) + (then && then !== g0 ? ' and ' + then.subj + then.vb(' follows', ' follow') + ' with ' + pc(then, L) : '') + '.'
        : 'The change shows from the first year: ' + g0.subj + ', all of it new, ' + g0.vb('supplies ', 'supply ') + pc(g0, 0) + ' of generation in ' + x.y0 + '. By ' + x.yL + ' the lead has passed to ' + gL.name + ', with ' + pc(gL, L) + (then ? ', and ' + then.subj + then.vb(' follows', ' follow') + ' with ' + pc(then, L) : '') + '.');
    } else if(rL.length) s.push((x.built >= 0.5 ? 'With this plant in service, ' + rL[0].subj : R.cap(rL[0].subj)) + rL[0].vb(' is', ' are') + ' the main source of energy, at ' + pc(rL[0], 0) + ' of generation' + (rL[1] ? ', followed by ' + rL[1].name + ' at ' + pc(rL[1], 0) : '') + '.');
    s = s.concat(emissions(x, R));
    d.p(s);

    /* What it costs. */
    var top = x.parts.slice().sort(function(p, q){ return q.pv - p.pv; })[0], mWh = R.money(T.avgCost, C), c = x.lcoe.map(function(v){ return R.money(v, C); }), way = R.shape(x.lcoe, 0.01);
    d.p((x.built >= 0.5 ? 'The plan costs ' + R.money(T.npv, C) + ' to build and run' : 'Running the system costs ' + R.money(T.npv, C)) + (o.end === o.start ? ' for the year.' : o.rate > 0 ? ', with the years to ' + o.end + ' discounted to ' + x.y0 + '.' : ' from ' + x.y0 + ' to ' + o.end + '.'),
      'Spread over the energy it delivers, that is ' + mWh + ' for each megawatt-hour, and ' + R.part(top.pv / T.npv) + ' of it pays for ' + top.pays + '.',
      !many || c[0] === c[L] && way.is !== 'dip' && way.is !== 'hump' ? '' : way.is === 'flat' ? 'That cost barely moves from one decision year to the next.'
        : way.is === 'up' || way.is === 'down' ? 'The cost of a megawatt-hour ' + (way.is === 'up' ? 'rises' : 'falls') + ' over the plan, from ' + c[0] + ' in ' + x.y0 + ' to ' + c[L] + ' in ' + x.yL + '.'
        : way.is === 'dip' || way.is === 'hump' ? 'A megawatt-hour costs ' + c[0] + ' in ' + x.y0 + ', ' + (way.is === 'dip' ? 'dips' : 'climbs') + ' to ' + c[way.at] + ' in ' + P[way.at] + ' and ends at ' + c[L] + ' in ' + x.yL + '.'
        : 'The cost of a megawatt-hour moves up and down over the plan, and goes from ' + c[0] + ' in ' + x.y0 + ' to ' + c[L] + ' in ' + x.yL + '.');
    if(x.short) d.p('The plan does not serve all of the demand. About ' + sharePct(x.shed) + ' of it is left unserved, in hours when building for it would cost more than the ' + F.money(o.voll, C) + ' a megawatt-hour that the study places on lost load.');

    /* How to read it. */
    var avg = { day: 'its average day', day2: 'an average weekday and weekend day', week: 'one typical week' }[x.res.sample], sky = x.vre.some(function(e){ return R.sum(x.t(e).cap) > EPS; });
    d.p((sky ? 'Three' : 'Two') + ' simplifications matter when reading these results. The grid is treated as a single point, with no limits or losses between places. No reserve is held beyond what the typical days need.' +
      (sky ? ' Each season is represented by ' + avg + ', so ' + (o.stress ? 'only one still, overcast day is tested, never a run of them.' : 'a spell of still or overcast weather is not tested.') : ''),
      'The cost therefore covers neither a network nor a reserve' + (sky ? ', and a harder spell of weather could ask for more than the plan holds.' : '.') + ' {sec:Assumptions} sets out the other conditions.');
  }

  // What the plan emits over its years, for the summary.
  function emissions(x, R){
    var a = x.T.emis, L = x.L, P = x.P, zero = a.findIndex(function(_, k){ return a.slice(k).every(function(v){ return v < 0.5; }); }), grows = x.T.peak[L] > x.T.peak[0] * 1.005, s = [];
    if(zero === 0) return [x.many ? 'None of it emits CO₂ in any year.' : 'None of it emits CO₂.'];
    if(!x.many) return [x.clean[0] < 0.0005 ? 'All of it emits CO₂.' : 'Plant that emits no CO₂ gives ' + R.pct(x.clean[0]) + ' of the energy.'];
    if(zero > 0){
      var asked = x.o.netZero && P[zero] >= x.o.nzYear && !(P[zero - 1] >= x.o.nzYear), steady = R.shape(a.slice(0, zero + 1).map(function(v){ return v + 1; }), 0.03).is === 'down';
      return ['Yearly CO₂ emissions ' + (steady && zero > 1 ? 'fall in every step and ' : '') + 'reach zero in ' + P[zero] + (asked ? ', the first decision year in which none is allowed.' : ' and stay there.')];
    }
    var chg = a[L] / a[0] - 1, flat = Math.abs(chg) < 0.01, all = x.clean.every(function(v){ return v < 0.0005; }), dc = x.clean[L] - x.clean[0];
    var amount = R.pct(Math.abs(chg));
    if(all) s.push('All of it emits CO₂, and yearly emissions ' + (flat ? 'end where they began.' : (chg < 0 ? 'fall by ' : 'rise by ') + amount + (chg < 0 && grows ? ' even as demand grows.' : '.')));
    else if(!flat && Math.abs(dc) >= 0.01 && (dc < 0) === (chg < 0)) s.push('The share that emits no CO₂ ' + (dc < 0 ? 'falls' : 'rises') + ' from ' + R.pct(x.clean[0]) + ' to ' + R.pct(x.clean[L]) + ', yet yearly emissions end ' + amount + (chg < 0 ? ' lower.' : ' higher, as demand grows.'));
    else s.push('Yearly CO₂ emissions ' + (flat ? 'end where they began.' : (chg < 0 ? 'fall by ' : 'rise by ') + amount + (chg < 0 && grows ? ' even as demand grows.' : '.')));
    // A turn on the way: the lowest year in between, or a year that steps back up.
    var low = R.argmin(a), up = 0;
    for(var k = 1; k <= L; k++) if(a[k] > a[k - 1] * 1.05 && (!up || a[k] - a[k - 1] > a[up] - a[up - 1])) up = k;
    if(chg < -0.01 && low < L && a[L] > a[low] * 1.05){
      var more = x.srcs.filter(function(g){ return g.es[0].co2 > 0; }).map(function(g){ return { g: g, d: g.es[0].co2 * (g.gen[L] - g.gen[low]) }; }).sort(function(p, q){ return q.d - p.d; })[0].g;
      s.push('They are lowest in ' + P[low] + ', though, and rise again after that as ' + more.subj + more.vb(' generates', ' generate') + ' more.');
    } else if(chg < -0.01 && up) s.push('They do not fall all the way: in ' + P[up] + ' they are ' + R.pct(a[up] / a[up - 1] - 1) + ' higher than in ' + P[up - 1] + '.');
    return s;
  }

  /* ── 2. Methodology ── */
  function method(d, x, R){
    var o = x.o, st = x.kind('store').length, sh = o.shed, days = { day: 'one typical day for each season', day2: 'a weekday and a weekend day for each season', week: 'a typical week for each season' }[x.res.sample];
    var limits = x.techs.filter(function(e){ return e.build && e.max > 0; }), units = x.techs.filter(function(e){ return e.build && e.unit > 0; }), yrs = o.end - o.start + 1;
    d.section('Methodology');
    d.p(x.offered ? 'The study answers two questions at once: what to build' + (x.many ? ' in each decision year' : '') + ', and how to run it in every hour that follows. They belong together, because a plant is worth building only when the running cost it saves, or the shortfall it prevents, is worth more than the cost of owning it.'
      : 'The study asks how the plant in service is best run in every hour, so that demand is met at the lowest cost.');

    d.h('The least-cost plan');
    d.p('Of all the plans that keep supply and demand in balance, the study looks for the one with the lowest total cost, every year discounted to the first:');
    d.math(sh ? 'obj_shed' : 'obj');
    d.where([['k', 'a decision year'], ['t', 'an hour of the typical days'], ['g', 'a plant, in service today or built in the plan'], ['dk', 'discount factor of decision year k'], ['cg', 'yearly cost of owning a MW: fixed O&M' + (x.offered ? ', and capital at the cost of the year it was built' : '')], ['P', 'capacity in service, MW' + (x.offered ? ': what the study decides' : '')],
      ['wt', 'hours of the year that hour t stands for'], ['m', 'running cost of a MWh: fuel, variable O&M' + (o.carbon > 0 ? ' and carbon' : '')], ['p', 'output in that hour, MW'], sh && ['s', 'demand left unserved, MW'], sh && ['V', 'value placed on lost load, per MWh']]);
    d.p('Inside the brackets, the first term is the yearly cost of owning the plant in service. The second is the cost of running it' + (sh ? ' and of any demand left unserved' : '') + ', hour by hour.');

    d.h('What every plan must respect');
    d.p('A plan counts only if it respects how a power system works. In every hour, supply and demand must match:');
    d.math('bal' + (st ? '_store' : '') + (sh ? '_shed' : ''));
    d.where([['D', 'peak demand of decision year k, MW'], ['l', 'demand in hour t as a share of the peak'], st && ['pch', 'storage charging, MW'], st && ['pdis', 'storage discharging, MW']]);
    d.p('No plant can give more than is available in that hour.' + (x.vre.length ? ' For ' + x.sky(x.vre) + ' this follows the weather' + (x.kind('firm').length ? ', and for other plant it allows for outages:' : ':') : ' This allows for outages:'));
    d.math('avail');
    d.where([['a', 'share of the rating available in hour t']]);
    if(x.offered){
      d.p('Capacity ' + (x.many ? 'carries over from one decision year to the next. What is in service is the plant of today that has not retired, and everything built so far that is still within its life:' : 'in service is the plant of today and what the plan builds:'));
      d.math('stock');
      d.where([['P0', 'plant of today still in service, MW'], ['B', 'capacity built in decision year j, MW'], ['y', 'decision year k, and the first year'], ['Lg', 'life of the plant, years']]);
    }
    if(st){
      d.p('Storage can give back only what it has taken in, less what is lost on the way:');
      d.math('store');
      d.p('It holds no more than its hours at full power, charges and discharges within its power rating, and ends each year with the charge it started with:');
      d.math('store_lim');
      d.where([['e', 'energy in storage at the end of hour t, MWh'], ['eta', 'round-trip efficiency'], ['h', 'hours at full power'], ['Ps', 'power rating of the storage, MW'], ['H', 'the last hour of the typical days']]);
    }
    if(limits.length){ d.p('Where a technology has a limit, its capacity in service stays within it:'); d.math('cap'); d.where([['Pmax', 'the most that may be in service, MW']]); }
    if(o.netZero){ d.p('From ' + o.nzYear + ' on, nothing that emits CO₂ may run:'); d.math('netzero'); d.where([['gam', 'tonnes of CO₂ per MWh']]); }
    if(units.length) d.p(R.list(units.map(x.nm)) + R.verb(units.map(x.nm), ' comes', ' come') + ' in whole units, so ' + R.verb(units.map(x.nm), 'its', 'their') + ' capacity moves in steps.');

    d.h('A year in a few typical days');
    d.p('Run hour by hour, ' + (yrs === 1 ? 'the year' : 'the ' + yrs + ' years of this plan') + ' would come to ' + R.group(yrs * 8760) + ' hours, many of them much alike. Instead, ' + (x.many ? 'each decision year' : 'the year') + ' is run over ' + days + (o.stress ? ', with one still, overcast day at the peak' : '') + ', ' + x.res.H + ' hours in all. Each hour is given a weight, the number of hours of the year it stands for, so that together they make up a full year:');
    d.math('weight');

    d.h(x.many ? 'Money across the years' : 'Money');
    if(x.offered){
      d.p('A plant is paid for in equal yearly amounts over its life, and only for the years it serves inside the plan. Plant built late in the plan is therefore not charged for the years beyond it. The yearly amount for each MW is:');
      d.math(o.rate > 0 ? 'annuity' : 'annuity_zero');
      d.where([o.rate > 0 && ['r', 'real discount rate'], ['L', 'life of the plant, years']]);
    }
    if(x.many || x.res.years[0] > 1){
      d.p(o.rate > 0 ? 'Money spent later counts for less. The discount factor turns the cost of a decision year, and of every year it stands for, into its value in ' + x.y0 + ':' : 'The discount rate is zero, so every year’s money counts the same, and a decision year counts once for each year it stands for:');
      d.math(o.rate > 0 ? 'disc' : 'disc_zero');
      d.where([o.rate > 0 && !x.offered && ['r', 'real discount rate'], ['Y', 'years the decision year stands for'], o.rate > 0 && ['y', 'the decision year, and the first year']]);
    }
    d.p('Two results follow from these sums. The present cost is the cost of every year multiplied by its discount factor and added up. The levelised cost of energy (LCOE) divides it by the energy served, discounted in the same way, which gives the one flat price per MWh that would pay for the whole plan:');
    d.math('lcoe');
    d.where([['C', 'cost of the year'], ['E', 'energy served in the year, MWh']]);
  }

  /* ── 3. Assumptions ── */
  function assumptions(d, x, R){
    var o = x.o, S = x.S, m = x.m, C = x.C, Cl = x.Cl, L = m.load, fileLoad = CX.isCustom(L), many = x.many, each = o.step === 1 && many, old = x.techs.some(function(e){ return e.exist > 0; });
    d.section('Assumptions');
    d.p('The results hold under the conditions below. Some are inputs to this study, and the rest are how the model represents a power system.');

    var gap = many ? Math.pow(1 + o.growth / 100, o.end - x.yL) - 1 : 0;
    d.h(many ? 'Years and money' : 'Money');
    d.bullets([
      each ? 'Every year from ' + x.y0 + ' to ' + x.yL + ' is a decision year, with its own level of demand.'
        : many ? 'The plan has ' + R.count(x.K) + ' decision years, ' + R.list(x.P.map(String)) + '. Each stands for the years up to the next one, at its own level of demand.'
        : x.res.years[0] > 1 ? 'The plan has one decision year, ' + x.y0 + ', which stands for every year to ' + o.end + '.' : '',
      gap > 0.01 ? 'Growth between two decision years is met only at the next one. By ' + o.end + ', demand growing at this rate would stand ' + R.pct(gap) + ' above the last level the plan covers.' : '',
      many && !each ? 'Plant in service in a decision year runs, and is paid for, until the next one.' + (x.gone.length ? ' A retirement that falls between two decision years takes effect at the next one.' : '') : '',
      x.offered ? 'New plant enters service in the decision year it is built, with no lead time.' : '',
      old ? 'Money already spent on the plant of today is not counted. Only its fixed O&M and its running cost are.' : '',
      'All money is at ' + x.y0 + ' prices, with no inflation. ' + (!(o.rate > 0) ? (o.end > o.start ? 'Costs are not discounted, so money spent in ' + o.end + ' counts the same as money spent in ' + o.start + '.' : 'Costs are not discounted.')
        : (o.rateMode === 'nominal' ? 'The ' + F.rate(o.nomRate) + '% nominal discount rate, less ' + F.rate(o.inflation) + '% inflation, is a real rate of ' + F.rate(o.rate) + '%' : 'The discount rate of ' + F.rate(o.rate) + '% is a real one') + (many ? ', so a cost ten years out counts for ' + Math.round(100 * Math.pow(1 + o.rate / 100, -10)) + '% of the same cost today.' : '.'))
    ]);

    var weekWord = !L.dv ? ', the same on every day of the week' : L.dm === 'week' ? ', with its own level for each day of the week' : ', with its own level for weekdays and weekends';
    var hi = Cl.seasons.filter(function(s){ return s.dem === 1; }), lo = Cl.seasons.filter(function(s){ return s.dem !== 1; });
    d.h('Demand');
    d.bullets([
      'Peak demand is ' + plain(F.mw(o.peak)) + ' MW in ' + o.start + (!many ? '.' : o.growth > 0 ? ' and grows by ' + F.pct(o.growth) + '% a year.' : o.growth < 0 ? ' and falls by ' + F.pct(-o.growth) + '% a year.' : ' and stays there.'),
      fileLoad ? 'Demand follows the hourly file supplied with the plan, with its highest hour set to the peak.' : 'Demand follows the ' + CX.PROFILES[CX.loadBase(L)].label + ' profile' + (Array.isArray(L.hrs) ? ', edited by hand,' : '') + ' through each day' + weekWord + '.',
      fileLoad || !hi.length ? '' : 'Demand is highest in ' + R.list(hi.map(function(s){ return inSeason(s.name); })) + '.' + (lo.length ? ' The peak' + (lo.length > 1 ? 's' : '') + ' in ' + R.list(lo.map(function(s){ return inSeason(s.name); })) + (lo.length > 1 ? ' are ' : ' is ') + R.list(lo.map(function(s){ return Math.round(s.dem * 100) + '%'; })) + ' of the ' + (hi[0].name.toLowerCase()) + ' one.' : ''),
      o.stress ? 'One still, overcast day at the peak stands for ' + CX.STRESS.days + ' days of ' + inSeason(S.peakSeason) + ', with a quarter of the usual sun and a tenth of the usual wind.' : '',
      o.shed ? 'Demand may go unserved, at a cost of ' + F.money(o.voll, C) + ' per MWh, when that is cheaper than ' + (x.offered ? 'building for it.' : 'running plant for it.') : 'All demand must be served in every hour.'
    ]);

    var placed = x.vre.filter(function(e){ return CX.isLoc(e.prof) && CX.locFits(e.prof, o.climate); }), filed = x.vre.filter(function(e){ return CX.isCustom(e.prof); }), own = x.vre.filter(function(e){ return placed.indexOf(e) < 0 && filed.indexOf(e) < 0; });
    var firm = x.kind('firm'), learn = x.techs.filter(function(e){ return e.build && e.learn; }), lim = x.techs.filter(function(e){ return e.build && e.max > 0; }), units = x.techs.filter(function(e){ return e.build && e.unit > 0; });
    var cf = function(e){ return F.pct(100 * CX.avail(e, S).cf) + '%'; }, down = learn.every(function(e){ return e.learn < 0; }), up = learn.every(function(e){ return e.learn > 0; });
    var rate = function(e, signs){ return (signs ? e.learn > 0 ? '+' : '−' : '') + F.pct(Math.abs(100 * e.learn)) + '% for ' + x.nm(e); };
    d.h(x.kind('store').length ? 'Generation and storage' : 'Generation');
    d.bullets([
      placed.length ? 'Output from ' + R.list(placed.map(x.nm)) + ' follows the hourly weather of the place' + (placed.length > 1 ? 's' : '') + ' listed in {sec:Input Data}. Each season is represented by its average ' + (placed.some(function(e){ return e.prof.dv; }) ? 'day or by a typical run of days' : 'day') + (many ? ', and every decision year sees the same weather.' : '.') : '',
      own.length ? 'Output from ' + R.list(own.map(x.nm)) + ' follows the sun and wind of the climate, scaled so that a year gives a capacity factor of ' + R.list(own.map(function(e){ return cf(e) + ' (' + x.nm(e) + ')'; })) + '.' : '',
      filed.length ? 'Output from ' + R.list(filed.map(x.nm)) + ' follows the hourly file supplied with the plan.' : '',
      x.vre.length ? R.cap(x.sky(x.vre)) + ' output that is not needed can be curtailed, that is, left unused, at no cost.' : '',
      firm.length ? (x.vre.length ? 'Other plant' : 'Plant') + ' can run anywhere between zero and its availability in any hour, with no start-up cost and no minimum output.' : '',
      x.kind('store').length ? 'Storage loses energy equally on the way in and on the way out, and carries its charge from one typical day to the next.' : '',
      learn.length && many ? 'The capital cost of new plant ' + (down ? 'falls every year, by ' : up ? 'rises every year, by ' : 'changes every year, by ') + R.list(learn.map(function(e){ return rate(e, !down && !up); })) + '.' : '',
      lim.length ? 'No more than ' + R.list(lim.map(function(e){ return plain(F.mw(e.max)) + ' MW of ' + x.nm(e); })) + ' may be in service at once, existing plant included.' : '',
      units.length ? R.list(units.map(function(e){ return x.nm(e) + R.verb(x.nm(e), ' is', ' are') + ' built in units of ' + plain(F.mw(e.unit)) + ' MW'; })) + '.' : ''
    ]);

    d.h('The system as a whole');
    d.bullets([
      'The grid is a single point. Every plant can serve every load, with no network limits or losses.',
      'Every hour of demand' + (x.vre.length ? ' and weather' : '') + ' is known in advance, so ' + (x.kind('store').length ? 'storage and plant are' : 'plant is') + ' used as well as ' + (x.kind('store').length ? 'they' : 'it') + ' could be.',
      'No reserve margin is held beyond what the typical days need.',
      old ? 'Plant already in service leaves only on its own retirement date, never earlier to save cost.' : '',
      o.carbon > 0 ? 'CO₂ is priced at ' + F.money(o.carbon, C) + ' a tonne' + (many ? ' in ' + o.start + (o.carbonGrow > 0 ? ', rising ' + F.pct(o.carbonGrow) + '% a year to ' + F.money(CX.carbonAt(o, x.yL), C) + ' in ' + x.yL : ' and stays at that price') : '') + '.' : '',
      o.netZero ? 'No plant that emits CO₂ may run from ' + o.nzYear + ' on.' : ''
    ]);
  }

  /* ── 4. Input Data ── */
  // A unit in a column's head stays whole, on a line of its own.
  function unit(name, u){ return name + '\n(' + u.replace(/ /g, '\u00a0') + ')'; }
  function inputs(d, x, R){
    var o = x.o, m = x.m, C = x.C, L = m.load, any = function(l, f){ return l.some(f); }, dash = '–', money = C || 'currency', mwIn = function(v){ return plain(F.mw(v)); };
    var old = x.techs.filter(function(e){ return e.exist > 0; }), nw = x.techs.filter(function(e){ return e.build; }), file = CX.isCustom(L) || any(x.techs, function(e){ return CX.isCustom(e.prof); });
    d.section('Input Data');
    d.p('The study rests on the inputs below. Entering them again in the planner' + (file ? ', with the hourly file that was supplied,' : '') + ' reproduces the results. Costs are in ' + (C ? C : 'the currency of the plan') + ' at ' + x.y0 + ' prices.');

    d.h('Demand and planning years');
    d.pairs([
      ['Peak demand in ' + o.start, mwIn(o.peak) + ' MW'], x.many ? ['Demand growth', F.pct(o.growth).replace('-', '−') + '% a year'] : null, ['Climate', CX.CLIMATES[o.climate].label],
      ['Load profile', CX.isCustom(L) ? 'Hourly file' : CX.PROFILES[CX.loadBase(L)].label + (Array.isArray(L.hrs) ? ', edited' : '')],
      ['Days that differ within a week', CX.isCustom(L) ? 'As in the file' : !L.dv ? 'None' : L.dm === 'week' ? 'Every day' : 'Weekday and weekend'],
      o.stress ? ['Still, overcast peak day', 'Included'] : null, o.end > o.start ? ['First and last year', o.start + ' to ' + o.end] : ['Year studied', String(o.start)], x.many ? ['Years between decisions', String(o.step)] : null
    ]);

    d.h('Policy and economics');
    d.pairs([
      o.rateMode === 'nominal' ? ['Discount rate, nominal', F.rate(o.nomRate) + '% a year'] : null, o.rateMode === 'nominal' ? ['Inflation', F.rate(o.inflation) + '% a year'] : null,
      ['Discount rate' + (o.rateMode === 'nominal' ? ', real' : ' (real)'), F.rate(o.rate) + '% a year'],
      ['Carbon price', o.carbon > 0 ? F.money(o.carbon, C) + ' a tonne' + (x.many ? ' in ' + o.start + (o.carbonGrow > 0 ? ', rising ' + F.pct(o.carbonGrow) + '% a year' : '') : '') : 'None'],
      ['Year from which no CO₂ is emitted', o.netZero ? String(o.nzYear) : 'Not set'], ['Unserved demand', o.shed ? 'Allowed, at ' + F.money(o.voll, C) + ' per MWh' : 'Not allowed']
    ]);

    var name = function(h){ return { head: h, left: true, w: '*' }; };
    if(old.length){
      var has = { av: any(old, function(e){ return e.kind === 'firm'; }), cf: any(old, function(e){ return e.kind !== 'firm' && e.kind !== 'store'; }), co: any(old, function(e){ return e.co2 > 0; }) };
      d.h('Plant in service today');
      d.table('in-old', { caption: 'Existing plant, its retirement and its yearly costs', cols: [name('Plant'), { head: 'Type', left: true }, { head: unit('Capacity', 'MW') }, { head: 'Retires' }, { head: unit('Fixed O&M', money + '/kW a year') }, { head: unit('Running cost', money + '/MWh') }]
          .concat(has.av || has.cf ? [{ head: has.av && has.cf ? 'Availability or\ncapacity factor' : has.av ? 'Availability' : 'Capacity\nfactor' }] : [], has.co ? [{ head: unit('CO₂', 't/MWh') }] : []),
        rows: old.map(function(e){ return [x.nm(e), CX.KIND_WORD[e.kind], mwIn(e.exist), e.retire ? String(e.retire) : dash, F.money(e.fom), F.price(e.vom)].concat(has.av || has.cf ? [perf(x, e)] : [], has.co ? [e.co2 > 0 ? String(e.co2) : '0'] : []); }) });
    }
    if(nw.length){
      d.h('Technologies that can be built');
      d.p('For each technology the plan may add, the first table gives what it costs and the second what it can do. Capital costs are for a plant built in ' + x.y0 + '.');
      d.table('in-cost', { caption: 'Cost of new plant', cols: [name('Technology'), { head: unit('Capital', money + '/kW') }].concat(x.many ? [{ head: 'Change\na year' }] : [], [{ head: unit('Fixed O&M', money + '/kW a year') }, { head: unit('Running cost', money + '/MWh') }, { head: unit('Life', 'years') }]),
        rows: nw.map(function(e){ return [x.nm(e), F.money(e.capex)].concat(x.many ? [e.learn ? (e.learn > 0 ? '+' : '−') + F.pct(Math.abs(100 * e.learn)) + '%' : '0%'] : [], [F.money(e.fom), F.price(e.vom), String(e.life)]); }) });
      var h = { co: any(nw, function(e){ return e.co2 > 0; }), st: any(nw, function(e){ return e.kind === 'store'; }), fr: any(nw, function(e){ return e.from > x.y0; }), mx: any(nw, function(e){ return e.max > 0; }), un: any(nw, function(e){ return e.unit > 0; }) };
      var cols = [name('Technology'), { head: 'Availability or\ncapacity factor' }], pick = [function(e){ return x.nm(e); }, function(e){ return perf(x, e); }];
      var add = function(on, head, f){ if(on){ cols.push({ head: head }); pick.push(f); } };
      add(h.co, unit('CO₂', 't/MWh'), function(e){ return e.kind === 'store' ? dash : e.co2 > 0 ? String(e.co2) : '0'; });
      add(h.st, 'Storage\nhours', function(e){ return e.kind === 'store' ? String(e.hours) : dash; });
      add(h.st, 'Round-trip\nefficiency', function(e){ return e.kind === 'store' ? F.pct(100 * e.rte) + '%' : dash; });
      add(h.fr, 'Earliest\nyear', function(e){ return e.from ? String(Math.max(e.from, x.y0)) : String(x.y0); });
      add(h.mx, unit('Most in service', 'MW'), function(e){ return e.max > 0 ? mwIn(e.max) : 'No limit'; });
      add(h.un, unit('Unit size', 'MW'), function(e){ return e.unit > 0 ? mwIn(e.unit) : 'Any'; });
      d.table('in-perf', { caption: 'Performance and limits of new plant', cols: cols, rows: nw.map(function(e){ return pick.map(function(f){ return f(e); }); }) });
    }
    var W = global.REW, sited = W ? x.techs.filter(function(e){ return CX.isLoc(e.prof) && CX.locFits(e.prof, o.climate); }) : [];
    if(sited.length){
      d.h('Where the ' + x.sky(sited) + ' data come from');
      d.table('in-site', { caption: 'Place and weather year behind each capacity factor', cols: [name('Technology'), { head: 'Place', w: 'auto', left: true }, { head: 'Coordinates', w: 'auto', left: true }, { head: 'Year', w: 30 }, { head: 'Capacity\nfactor', w: 44 }],
        rows: sited.map(function(e){ var l = W.read(e.prof.loc, e.kind), at = W.coordText(l.lat, l.lon).replace(/-/g, '−').replace(/ /g, '\u00a0'); return [x.nm(e), l.name || at, at, String(l.yr), perf(x, e)]; }), note: 'Hourly weather from NASA POWER.' });
    }
  }
  function perf(x, e){ return e.kind === 'store' ? '–' : e.kind === 'firm' ? F.pct(100 * e.avail) + '%' : F.pct(100 * CX.avail(e, x.S).cf) + '%'; }

  /* ── 5. Results ── */
  // A table by decision year, carried on in even parts where the plan has more than eleven.
  function byYear(d, key, x, o){
    var parts = Math.ceil(x.K / 11), size = Math.ceil(x.K / parts);
    for(var n = 0; n < parts; n++){
      var i = n * size, to = Math.min(x.K, i + size);
      d.table(key, { caption: o.caption, more: n > 0, total: o.total, note: n === parts - 1 ? o.note : '',
        cols: [{ head: o.head, left: true }].concat(x.P.slice(i, to).map(function(y){ return { head: String(y) }; })), rows: o.rows.map(function(r){ return [r[0]].concat(r[1].slice(i, to)); }) });
    }
  }
  function results(d, x, R, pics){
    var T = x.T, P = x.P, L = x.L, C = x.C, o = x.o, many = x.many, res = x.res, N = function(v){ return x.mw(v) + ' MW'; }, all = function(a, f){ return a.map(function(v){ return f(v); }); };
    var inYears = many ? ' in each decision year' : ' in ' + x.y0, hasStore = x.stores.some(function(e){ return R.sum(x.t(e).gen) > 1; }), s;
    d.section('Results');
    d.p((x.built >= 0.5 ? 'This section follows the plan from what is built, to the energy it gives, to the typical days hour by hour, and finally to its cost.' : 'This section starts with the plant in service, then follows the energy it gives, the typical days hour by hour, and finally the cost.') +
      (many ? ' The yearly figures run from ' + x.y0 + ' to ' + o.end + (o.step > 1 ? ', and a year between two decisions takes the values of the decision before it.' : '.') : ''));
    d.metrics([
      { label: 'Present cost', value: F.big(T.npv, C), sub: x.y0 + ' prices, ' + F.rate(o.rate) + '% rate' }, { label: 'Levelised cost of energy', value: F.price(T.avgCost, C), sub: 'per MWh served' },
      { label: 'Generation without CO₂', value: R.pct(x.clean[L]), sub: !many ? 'in ' + x.yL : x.clean.every(function(v){ return R.pct(v) === R.pct(x.clean[0]); }) ? 'in every decision year' : 'in ' + x.yL + ', from ' + R.pct(x.clean[0]) + ' in ' + x.y0 }, { label: 'New capacity', value: N(x.built), sub: many ? 'built over the plan' : 'built in ' + x.y0 }]);

    /* What is built */
    d.h('Capacity');
    d.p('{fig:cap} shows the capacity in service ' + (many ? 'each year ' : '') + 'against peak demand. ' + (x.built < 0.5 ? 'All of it is the plant in service today.' : x.techs.some(function(e){ return e.exist > 0; }) ? 'Hatched areas are the plant in service today, and solid areas are what the plan adds.' : 'All of it is added by the plan.'));
    d.fig('cap', pics.cap, 'Capacity in service and peak demand' + (many ? ', by year' : ', ' + x.y0));
    var c0 = x.cap[0], cL = x.cap[L], big = R.argmax(x.builtBy);
    s = [];
    if(many) s.push((x.mw(c0) === x.mw(cL) ? 'Capacity is ' + N(cL) + ' both in ' + x.y0 + ' and in ' + x.yL : 'Capacity ' + (cL > c0 ? 'grows' : 'falls') + ' from ' + N(c0) + ' in ' + x.y0 + ' to ' + N(cL) + ' in ' + x.yL) + ', while peak demand ' +
        (x.mw(T.peak[0]) === x.mw(T.peak[L]) ? 'stays at ' + N(T.peak[L]) : 'goes from ' + N(T.peak[0]) + ' to ' + N(T.peak[L])) + '.',
      cL / T.peak[L] > c0 / T.peak[0] * 1.05 ? 'The system therefore ends with ' + (cL / T.peak[L]).toFixed(1) + ' MW in service for each MW of peak demand, against ' + (c0 / T.peak[0]).toFixed(1) + ' at the start.' : '');
    else s.push('The system has ' + N(c0) + ' in service for a peak demand of ' + N(T.peak[0]) + '.');
    if(x.built >= 0.5){
      var step = x.mix.map(function(q){ return { e: q.e, name: q.name, mw: x.t(q.e).built[big] }; }).filter(function(q){ return q.mw >= x.least; }).sort(function(a, b){ return b.mw - a.mw; });
      var at = many ? 'The largest step is in ' + P[big] + ', when ' : 'Of this, ';
      s.push(step.length === 1 ? at + N(step[0].mw) + (many ? ' of ' + step[0].name + ' is added.' : ' is new, all of it ' + step[0].name + '.')
        : at + N(x.builtBy[big]) + (many ? ' is added' : ' is new') + (step.length === 2 ? ': ' + N(step[0].mw) + ' of ' + step[0].name + ' and ' + N(step[1].mw) + ' of ' + step[1].name + '.' : ', ' + R.part(step[0].mw / x.builtBy[big]) + ' of it ' + step[0].name + '.'));
    }
    x.gone.forEach(function(g){ var part = g.mw < x.t(g.e).exist[0] - EPS; s.push(subj(g.name) + (part ? R.verb(g.name, ' loses ', ' lose ') + N(g.mw) + ' in ' + g.year : R.verb(g.name, ' leaves', ' leave') + ' service in ' + g.year + R.verb(g.name, ' and takes ', ' and take ') + N(g.mw) + R.verb(g.name, ' with it', ' with them')) + '.'); });
    x.worn.forEach(function(w){
      var b = x.t(w.e).built[w.k];
      s.push(w.renewed >= x.least && b > w.mw + x.least ? 'Of the ' + N(b) + ' of ' + w.name + ' added in ' + w.year + ', ' + N(w.mw) + ' replaces units built earlier in the plan that have reached the end of their life.'
        : 'In ' + w.year + ', ' + N(w.mw) + ' of ' + w.name + ' built earlier in the plan reaches the end of its life' + (w.renewed >= w.mw - x.least ? ' and is replaced.' : w.renewed >= x.least ? ', and ' + N(w.renewed) + ' of it is replaced.' : ' and is not replaced.'));
    });
    x.techs.forEach(function(e){
      if(!(e.build && e.max > 0 && x.t(e).cap[L] >= e.max * 0.999)) return;
      var from = x.t(e).cap.findIndex(function(_, k){ return x.t(e).cap.slice(k).every(function(v){ return v >= e.max * 0.999; }); });
      s.push(subj(x.nm(e)) + R.verb(x.nm(e), ' reaches', ' reach') + ' the limit of ' + plain(F.mw(e.max)) + ' MW' + (many ? ' in ' + P[from] + (from < L ? R.verb(x.nm(e), ' and stays', ' and stay') + ' there' : '') : '') + '.');
    });
    d.p(s);
    var rows = [], seen = function(e, f){ return x.t(e)[f].some(function(v){ return v >= x.least; }); }, note = x.stores.length ? 'Storage is counted at its power rating.' : '';
    if(!many){
      d.table('cap', { caption: 'Capacity in ' + x.y0 + ' (MW)', cols: [{ head: 'Technology', left: true }, { head: 'In service\nbefore' }, { head: 'Added' }, { head: 'In service' }], total: 1, note: note,
        rows: x.techs.filter(function(e){ return seen(e, 'cap'); }).map(function(e){ var t = x.t(e); return [x.nm(e), x.mw(t.cap[0] - t.built[0]), x.mw(t.built[0]), x.mw(t.cap[0])]; }).concat([['Total', x.mw(c0 - x.builtBy[0]), x.mw(x.builtBy[0]), x.mw(c0)]]) });
    } else {
      x.techs.forEach(function(e){ if(seen(e, 'built')) rows.push([x.nm(e), all(x.t(e).built, x.mw)]); });
      x.techs.forEach(function(e){ if(seen(e, 'retired')) rows.push([x.nm(e) + ', retired', x.t(e).retired.map(function(v){ return x.mw(-v); })]); });
      if(rows.length) byYear(d, 'build', x, { caption: 'Capacity ' + (x.built < 0.5 ? 'retired' : x.gone.length || x.worn.length ? 'added and retired' : 'added') + inYears + ' (MW)', head: 'Technology', rows: rows });
      byYear(d, 'cap', x, { caption: 'Capacity in service' + inYears + ' (MW)', head: 'Technology', total: 2, note: note,
        rows: x.techs.filter(function(e){ return seen(e, 'cap'); }).map(function(e){ return [x.nm(e), all(x.t(e).cap, x.mw)]; }).concat([['Total', all(x.cap, x.mw)], ['Peak demand', all(T.peak, x.mw)]]) });
    }

    /* The energy it gives */
    var r0 = x.rank(0), rL = x.rank(L), G = function(v){ return x.gwh(v) + ' GWh'; }, pc = function(g, k){ return R.pct(x.share(g, k)); };
    s = [];
    d.h('Energy');
    var lead = 'Capacity says what a system could do, and energy what it does. ';
    if(pics.energy){
      d.p(lead + '{fig:energy} shows how much each source gives in a year, with demand as the dashed line.' + (hasStore ? ' Where the areas rise above that line, the difference is energy taken in by storage to be given back later.' : ''));
      d.fig('energy', pics.energy, 'Energy by source and demand, by year');
    } else lead = [lead + '{tab:energy} shows how much each source gives in the year.'];
    if(r0.length){
      var only = r0.length === 1 && rL.length === 1 && r0[0] === rL[0], heads = P.map(function(_, k){ return x.rank(k)[0]; }), turns = [];
      if(only) s.push(R.cap(r0[0].subj) + r0[0].vb(' gives', ' give') + ' all of the generation' + (many ? x.gwh(r0[0].gen[0]) === x.gwh(r0[0].gen[L]) ? ', ' + G(r0[0].gen[0]) + ' in every decision year.' : ', from ' + G(r0[0].gen[0]) + ' in ' + x.y0 + ' to ' + G(r0[0].gen[L]) + ' in ' + x.yL + '.' : ', ' + G(r0[0].gen[0]) + '.'));
      else {
        s.push('The largest source' + (r0[0].many ? 's' : '') + (many ? ' in ' + x.y0 : '') + (r0[0].many ? ' are ' : ' is ') + r0[0].name + ', with ' + G(r0[0].gen[0]) + ', ' + pc(r0[0], 0) + ' of generation.');
        heads.forEach(function(g, k){ if(k && g && g !== heads[k - 1]) turns.push(g.name + ' in ' + P[k]); });
        if(turns.length) s.push('The lead passes to ' + R.list(turns.map(function(q, i){ return (i ? 'to ' : '') + q; })) + '.'); else if(many) s.push('That stays so in every decision year.');
        if(many) s.push('By ' + x.yL + ', ' + (rL.length > 1 ? R.list(rL.slice(0, 2).map(function(g){ return pc(g, L) + ' of generation comes from ' + g.name; })).replace(' of generation comes from ' + rL[1].name, ' from ' + rL[1].name) : 'all of it comes from ' + rL[0].name) + '.');
        else if(r0[1]) s.push('It is followed by ' + r0[1].name + ', at ' + pc(r0[1], 0) + '.');
      }
      if(many) x.srcs.forEach(function(g){
        if(!(x.share(g, 0) > 0.05 && g.gen[L] < 1)) return;
        var from = g.gen.findIndex(function(_, k){ return g.gen.slice(k).every(function(v){ return v < 1; }); }), left = R.sum(g.es, function(e){ return x.t(e).cap[L]; });
        s.push('Nothing comes from ' + g.name + (from === L ? ' in ' + P[from] : ' from ' + P[from] + ' on') + (left > EPS ? ', though ' + N(left) + ' stays in service.' : '.'));
      });
    }
    if(x.short){ var ks = R.argmax(T.shedEnergy), few = T.shedEnergy[ks] / T.energy[ks]; s.push('The demand left unserved is ' + (many ? 'largest in ' + P[ks] + ', at ' : '') + (T.shedEnergy[ks] / 1000).toFixed(1) + ' GWh, ' + sharePct(few) + ' of ' + (many ? 'that year’s demand.' : 'the demand.')); }
    d.p(pics.energy ? s : lead.concat(s));
    if(!many){
      rows = x.techs.filter(function(e){ return x.t(e).gen[0] > 1; }).map(function(e){ return [x.nm(e) + (e.kind === 'store' ? ' (discharge)' : ''), x.gwh(x.t(e).gen[0]), e.kind === 'store' ? '–' : R.pct(x.t(e).gen[0] / T.gen[0])]; });
      x.stores.forEach(function(e){ if(x.t(e).charge[0] > 1) rows.push([x.nm(e) + ' (charge)', x.gwh(-x.t(e).charge[0]), '–']); });
      if(x.short) rows.push(['Demand left unserved', (T.shedEnergy[0] / 1000).toFixed(1), '–']);
      d.table('energy', { caption: 'Energy by source in ' + x.y0, cols: [{ head: 'Source', left: true }, { head: unit('Energy', 'GWh') }, { head: 'Share of\ngeneration' }], total: 1, rows: rows.concat([['Demand', x.gwh(T.energy[0]), '–']]) });
    } else {
      rows = x.techs.filter(function(e){ return x.t(e).gen.some(function(v){ return v > 1; }); }).map(function(e){ return [x.nm(e) + (e.kind === 'store' ? ' (discharge)' : ''), all(x.t(e).gen, x.gwh)]; });
      x.stores.forEach(function(e){ if(R.sum(x.t(e).charge) > 1) rows.push([x.nm(e) + ' (charge)', x.t(e).charge.map(function(v){ return x.gwh(-v); })]); });
      if(x.short) rows.push(['Demand left unserved', all(T.shedEnergy, function(v){ return (v / 1000).toFixed(1); })]);
      byYear(d, 'energy', x, { caption: 'Energy by source' + inYears + ' (GWh a year)', head: 'Source', rows: rows.concat([['Demand', all(T.energy, x.gwh)]]), total: 1 });
    }

    /* The typical days */
    var early = x.stores.some(function(e){ return x.t(e).gen[0] > 1; }), sign = ' Storage is above zero when it gives energy and below when it takes energy in.';
    d.h('Typical days');
    d.p('The yearly totals rest on what happens hour by hour. {fig:day0} shows the typical days of ' + x.y0 + ', the cheapest plant to run at the bottom and demand as the dashed line.' + (early ? sign : ''));
    d.fig('day0', pics.day0, 'Supply and demand over the typical days of ' + x.y0);
    d.p(daySays(x, 0, R, null));
    if(pics.dayL){
      d.p('By ' + x.yL + ' a different mix meets the demand of the same days, as {fig:dayL} shows.' + (hasStore && !early ? sign : ''));
      d.fig('dayL', pics.dayL, 'Supply and demand over the typical days of ' + x.yL);
      d.p(daySays(x, L, R, R.argmax(res.load[0])));
    } else if(many) d.p('The typical days of ' + x.yL + ' look the same.');

    /* What it costs */
    d.h('Cost');
    d.p('{fig:cost} turns the plan into money. ' + (many ? 'The bars are what each year costs' : 'The bar is what the year costs') + ' at ' + x.y0 + ' prices, before discounting, and the line is that cost divided by the energy served' + (many ? ' in the year' : '') + '.');
    d.fig('cost', pics.cost, 'Cost and cost per MWh served' + (many ? ', by year' : ', ' + x.y0));
    s = [];
    var ct = function(k){ return x.parts.slice().sort(function(a, b){ return b.a[k] - a.a[k]; })[0]; }, p0 = ct(0), pL = ct(L), f0 = R.pct(p0.a[0] / T.cost[0]), fL = R.pct(pL.a[L] / T.cost[L]), pr = function(k){ return F.price(x.lcoe[k], C); };
    if(many){
      s.push(mny(T.cost[0], C) === mny(T.cost[L], C) ? 'A year costs ' + mny(T.cost[0], C) + ', the same in ' + x.yL + ' as in ' + x.y0 + '.' : 'The yearly cost ' + (T.cost[L] > T.cost[0] ? 'rises' : 'falls') + ' from ' + mny(T.cost[0], C) + ' in ' + x.y0 + ' to ' + mny(T.cost[L], C) + ' in ' + x.yL + '.');
      var way = R.shape(x.lcoe, 0.01), jump = 0;
      for(var k = 1; k <= L; k++) if(Math.abs(x.lcoe[k] / x.lcoe[k - 1] - 1) > Math.abs(jump ? x.lcoe[jump] / x.lcoe[jump - 1] - 1 : 0)) jump = k;
      if(way.is === 'flat') s.push(x.lcoe.every(function(v){ return F.price(v) === F.price(x.lcoe[0]); }) ? 'Each MWh served costs ' + pr(0) + ' throughout.' : 'Each MWh served costs close to ' + pr(L) + ' throughout.');
      else {
        s.push('Each MWh served costs ' + pr(0) + ' in ' + x.y0 + (way.is === 'dip' || way.is === 'hump' ? ', ' + pr(way.at) + ' in ' + P[way.at] : '') + ' and ' + pr(L) + ' in ' + x.yL + '.');
        var left = x.gone.filter(function(g){ return g.k === jump; });
        if(L > 1 && Math.abs(x.lcoe[jump] / x.lcoe[jump - 1] - 1) > 0.1) s.push('The largest move is ' + (x.lcoe[jump] > x.lcoe[jump - 1] ? 'the rise' : 'the fall') + ' from ' + pr(jump - 1) + ' to ' + pr(jump) + ' in ' + P[jump] + (left.length ? ', the year ' + R.list(left.map(function(g){ return g.name; })) + (left.length === 1 ? (/, /.test(left[0].name) ? ',' : '') + R.verb(left[0].name, ' leaves', ' leave') : ' leave') + ' service.' : '.'));
      }
      if(p0 === pL) s.push(f0 === fL ? R.cap(p0.name) + p0.be + ' the largest part throughout, at ' + f0 + '.' : R.cap(p0.name) + p0.be + ' the largest part both in ' + x.y0 + ', at ' + f0 + ', and in ' + x.yL + ', at ' + fL + '.');
      else { var tk = P.findIndex(function(_, k){ return P.slice(k).every(function(__, j){ return ct(k + j) === pL; }); }); s.push(R.cap(p0.name) + p0.be + ' the largest part at the start, at ' + f0 + '. From ' + P[tk] + ' on it is ' + pL.name + ', at ' + fL + (tk < L ? ' in ' + x.yL : '') + '.'); }
    } else s.push('The year costs ' + mny(T.cost[0], C) + ', or ' + pr(0) + ' for each MWh served.', R.cap(p0.name) + p0.be + ' the largest part, at ' + f0 + '.');
    d.p(s);
    var parts = [['Capital (annuities)', T.capex], ['Fixed O&M', T.fom], ['Fuel and running', T.vom], ['Carbon', T.co2cost], ['Demand left unserved', T.shedCost]].filter(function(r){ return r[1].some(function(v){ return v > 0.5; }); }), dec = Math.max.apply(null, T.cost) >= 1e10 ? 0 : 1, M = function(v){ return R.group(v / 1e6, dec); };
    if(!many) d.table('cost', { caption: 'Cost of ' + x.y0, cols: [{ head: 'Cost', left: true }, { head: unit('Amount', (C ? C + ' ' : '') + 'million') }, { head: 'Share' }], total: 1, rows: parts.map(function(r){ return [r[0], M(r[1][0]), R.pct(r[1][0] / T.cost[0])]; }).concat([['Total', M(T.cost[0]), '100%']]) });
    else byYear(d, 'cost', x, { caption: 'Cost of each decision year (' + (C ? C + ' ' : '') + 'million a year, ' + x.y0 + ' prices)', head: 'Cost', total: 1, rows: parts.map(function(r){ return [r[0], all(r[1], M)]; }).concat([['Total', all(T.cost, M)]]),
      note: 'Before discounting. The present cost multiplies each total by the discount factor in {tab:years} and adds them up.' });

    /* The years side by side */
    d.h(many ? 'The decision years side by side' : 'The year in figures');
    s = [];
    var low = R.argmin(T.emis), q = tonnes(T.emis), end = q.n(T.emis[L]), firmOnly = !x.stores.length, held = T.firm[L], what = firmOnly ? 'firm plant' : 'storage and firm plant', zero = T.emis.findIndex(function(v){ return v < 0.5; });
    if(T.emis.every(function(v){ return v < 0.5; })) s.push('No CO₂ is emitted' + (many ? ' in any decision year.' : '.'));
    else if(!many) s.push('Emissions are ' + q.n(T.emis[0]) + q.unit + ' of CO₂.');
    else if(q.n(T.emis[0]) === end) s.push('Emissions of CO₂ are ' + end + q.unit + ' both in ' + x.y0 + ' and in ' + x.yL + '.');
    else if(end === 'zero') s.push('Emissions of CO₂ fall from ' + q.n(T.emis[0]) + q.unit + ' in ' + x.y0 + ' to zero in ' + P[zero] + '.');
    else s.push('Emissions of CO₂ ' + (T.emis[L] < T.emis[0] ? 'fall' : 'rise') + ' from ' + q.n(T.emis[0]) + ' to ' + end + q.unit + ' between ' + x.y0 + ' and ' + x.yL + (low > 0 && low < L && T.emis[L] > T.emis[low] * 1.05 ? ', with the lowest year in ' + P[low] + ', at ' + q.n(T.emis[low]) + q.unit : '') + '.');
    // The hour of highest demand in the last year: what the sky gives then, and what goes unserved.
    var tp = R.argmax(res.load[L]), sky = x.sky(x.vre.filter(function(e){ return x.t(e).p[L][tp] > 0.01 * T.peak[L]; })), unmet = res.shed[L][tp], short = T.peak[L] - held;
    if(held < T.peak[L] * 0.999) s.push('After outages, ' + what + ' come' + (firmOnly ? 's' : '') + ' to ' + N(held) + (many ? ' in ' + x.yL : '') + ', which is ' + N(short) + ' less than the peak.' +
      (sky ? ' The plan therefore counts on some ' + sky.replace('solar', 'sun').replace(' and ', ' or ') + ' when demand is highest.' : unmet > 0.5 && Math.abs(unmet - short) < Math.max(1, 0.02 * short) ? ' That gap is what goes unserved in the hour of highest demand.' : ''));
    else s.push('After outages, ' + what + ' come' + (firmOnly ? 's' : '') + ' to ' + N(held) + (many ? ' in ' + x.yL : '') + ', enough on paper to cover the ' + N(T.peak[L]) + ' peak' + (x.vre.length ? ' without any ' + x.sky(x.vre).replace('solar', 'sun').replace(' and ', ' or ') : '') + (firmOnly ? '.' : ', for as long as the storage lasts.'));
    d.p('{tab:years} gathers the main results.', s);
    var kt = function(v){ return v < 0.5 ? '0' : R.group(v / 1000, Math.max.apply(null, T.emis) < 1e6 ? 1 : 0); }, line = function(name, a, f){ return [name, a.map(function(v){ return f(v); })]; };
    rows = [many ? line('Years represented', res.years, String) : null, line('Peak demand (MW)', T.peak, x.mw), line('Demand (GWh)', T.energy, x.gwh), x.short ? line('Demand left unserved (GWh)', T.shedEnergy, function(v){ return (v / 1000).toFixed(1); }) : null, line('Capacity in service (MW)', x.cap, x.mw),
      line(R.cap(what) + ' (MW)', T.firm, x.mw), x.spilt.length ? line(R.cap(x.sky(x.spilt)) + ' curtailed (GWh)', T.curtail, x.gwh) : null, line('Generation without CO₂', x.clean, function(v){ return R.pct(v); }),
      line('CO₂ emitted (thousand tonnes)', T.emis, kt), line('Cost per MWh served' + (C ? ' (' + C + ')' : ''), x.lcoe, function(v){ return F.price(v); }), many || res.years[0] > 1 ? line('Discount factor', res.disc, function(v){ return v.toFixed(3); }) : null].filter(Boolean);
    if(many) byYear(d, 'years', x, { caption: 'Main results of each decision year', head: 'Result', rows: rows, note: 'Firm plant is what can run on demand, counted at its available capacity' + (firmOnly ? '' : ', and storage is counted at its power rating') + '. The discount factor covers every year the decision year stands for.' });
    else d.table('years', { caption: 'Main results of ' + x.y0, cols: [{ head: 'Result', left: true }, { head: String(x.y0) }], rows: rows.map(function(r){ return [r[0], r[1][0]]; }), note: 'Firm plant is what can run on demand, counted at its available capacity' + (firmOnly ? '.' : ', and storage is counted at its power rating.') });
  }

  /* What a decision year's typical days show: the hour of highest demand, the
     sun, what storage does that day, and what goes unused. same: the hour the
     figure before was read at. */
  function daySays(x, k, R, same){
    var res = x.res, load = res.load[k], t = R.argmax(load), s = [], N = function(v){ return x.mw(v) + ' MW'; };
    // Who meets demand in hour h, down to the last MW that shows.
    var who = function(h){
      var at = x.techs.map(function(e){ return { name: x.nm(e), v: x.t(e).p[k][h] }; }).filter(function(q){ return q.v >= x.least; }).sort(function(a, b){ return b.v - a.v; });
      var main = at.filter(function(q){ return q.v > 0.03 * load[h]; }), rest = at.slice(main.length), unmet = res.shed[k][h];
      if(at.length === 1 && unmet < x.least) return { one: at[0].name };
      var parts = main.map(function(q){ return N(q.v) + ' from ' + q.name; });
      if(rest.length) parts.push(N(R.sum(rest, function(q){ return q.v; })) + ' from ' + (rest.length === 1 ? rest[0].name : 'other plant'));
      return { many: R.list(parts), unmet: unmet >= x.least ? unmet : 0 };
    };
    var a = who(t);
    s.push(same === t ? 'In the same hour, ' + when(res, t) + ', demand is now ' + N(load[t]) + '.' : 'Demand is highest at ' + when(res, t) + ', at ' + N(load[t]) + '.');
    s.push(a.one ? subj(a.one) + R.verb(a.one, ' alone meets', ' alone meet') + ' it.' : 'It is met by ' + a.many + '.', a.unmet ? 'The remaining ' + N(a.unmet) + ' is left unserved.' : '');

    // Storage, on the day of highest demand alone: hours pooled over the seasons would match no day in the figure.
    var on = x.stores.filter(function(e){ return x.t(e).gen[k] > 1; }).map(x.nm), bl = blockOf(res, t), d0 = bl.from + 24 * Math.floor((t - bl.from) / 24), st = on.length ? storage(x, k, R, d0, d0 + 24) : null;
    var spans = function(a){ return R.list(a.map(function(q){ return 'from ' + q; })); };
    if(st && st.fills.length && st.empties.length) s.push('On that day ' + subj(R.list(on)) + R.verb(on, ' fills', ' fill') + ' ' + spans(st.fills) + ' and ' + R.verb(on, 'gives', 'give') + ' energy back ' + spans(st.empties) + '.');
    // The day that tests the plan.
    var still = res.blocks.filter(function(b){ return b.stress; })[0];
    if(still && blockOf(res, t) !== still && x.vre.some(function(e){ return x.t(e).cap[k] > EPS; })){
      var h = still.from + R.argmax(Array.prototype.slice.call(load, still.from, still.from + still.len)), b = who(h);
      s.push('The still, overcast day is the harder test. At ' + clock((h - still.from) % 24) + ' its demand of ' + N(load[h]) + ' is met by ' + (b.one ? b.one + ' alone' : b.many) + (b.unmet ? ', with ' + N(b.unmet) + ' left unserved.' : '.'));
    }

    var pv = x.kind('pv'), sun = load.map(function(_, h){ return R.sum(pv, function(e){ return x.t(e).p[k][h]; }); }), ts = R.argmax(sun);
    if(sun[ts] > 0.1 * load[ts]){
      var near = sun[ts] / load[ts];
      s.push((pv.length === 1 ? subj(x.nm(pv[0])) + R.verb(x.nm(pv[0]), ' reaches ', ' reach ') : 'Solar reaches ') + N(sun[ts]) + ' at ' + when(res, ts) + ', ' + (near > 1.005 ? 'more than the ' + N(load[ts]) + ' of demand in that hour.' : near > 0.995 ? 'as much as demand in that hour.' : R.pct(near) + ' of demand in that hour.'));
    }

    // Fuel that runs above demand to fill it.
    var fuel = x.techs.filter(function(e){ return e.kind === 'firm' && e.co2 > 0; }), best = null;
    if(on.length) res.blocks.forEach(function(b){
      var chg = 0, burnt = 0;
      for(var h = b.from; h < b.from + b.len; h++){
        var c = -Math.min(0, R.sum(x.stores, function(e){ return Math.min(0, x.t(e).p[k][h]); })), f = R.sum(fuel, function(e){ return x.t(e).p[k][h]; });
        chg += c; burnt += Math.min(c, f);
      }
      if(burnt > 0.25 * chg && burnt > 0.1 * load[t] && (!best || burnt > best.v)) best = { b: b, v: burnt };
    });
    if(best) s.push((best.b.stress ? 'On the still, overcast day' : 'In ' + inSeason(best.b.season)) + ', part of the charge comes from plant that burns fuel, which runs above demand to give it.');

    var tot = 0, by = {}, kinds = [], top = null;
    res.blocks.forEach(function(b){ x.spill(k, b.from, b.from + b.len).forEach(function(q){ tot += q.q; by[b.season] = (by[b.season] || 0) + q.q; if(q.q > 1 && kinds.indexOf(q.e) < 0) kinds.push(q.e); }); });
    if(x.T.curtail[k] > 1 && tot > 1){
      Object.keys(by).forEach(function(n){ if(!top || by[n] > by[top]) top = n; });
      s.push('The lower panel shows the ' + x.sky(kinds) + ' output that is curtailed, ' + (by[top] > 0.995 * tot ? 'all of it in ' : by[top] > 0.5 * tot ? 'most of it in ' : 'the largest share of it in ') + inSeason(top) + '.');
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
    var W = 660, H = { cap: 285, energy: 275, day: 285, cost: 275 }, L = x.L, out = {};
    var spills = function(k){ return x.T.curtail[k] > 1; };
    R.stage(W, { cap: H.cap, energy: H.energy, day: H.day, cost: H.cost, costSub: 0 }, function(els){
      var ids = { costSub: els.costSub.legend };
      ['cap', 'energy', 'day', 'cost'].forEach(function(k){ ids[k + 'Canvas'] = els[k].canvas; ids[k + 'Legend'] = els[k].legend; });
      global.CXCharts.onStage(ids, function(){
        var shoot = function(key, tall){
          els[key].wrap.style.height = (tall ? 395 : H[key]) + 'px';
          var ch = global.CXCharts.get(key);
          // Its opening animation would still be on its first frame: end it and draw the last.
          ch.options.animation = false;
          ch.stop(); ch.resize(); ch.update('none'); ch.draw();
          return R.picture(els[key].canvas, global.CXCharts.key(key, els[key].canvas.width));
        };
        global.CXCharts.render(x.res, x.m, { cur: x.C, year: 0 });
        // One year's energy has no area to draw.
        out.cap = shoot('cap'); if(x.many) out.energy = shoot('energy'); out.cost = shoot('cost'); out.day0 = shoot('day', spills(0));
        if(L > 0 && differs(x, L)){ global.CXCharts.year(L); out.dayL = shoot('day', spills(L)); }
      });
    });
    return out;
  }

  function write(d, input, R){
    var x = facts(input, R), o = x.o;
    d.cover({ title: 'Capacity Expansion Study', subtitle: 'Least-cost plan for a ' + F.mw(o.peak) + ' MW power system, ' + (o.end > o.start ? o.start + ' to ' + o.end : String(o.start)),
      of: ['Case', R.cap([!x.many ? '' : o.growth > 0 ? 'demand growing ' + F.pct(o.growth) + '% a year' : o.growth < 0 ? 'demand falling ' + F.pct(-o.growth) + '% a year' : 'steady demand', o.carbon > 0 ? 'CO₂ at ' + F.money(o.carbon, x.C) + ' a tonne' : 'no price on CO₂', o.netZero ? 'no CO₂ from ' + o.nzYear : ''].filter(Boolean).join(', '))] });
    summary(d, x, R);
    method(d, x, R);
    assumptions(d, x, R);
    inputs(d, x, R);
    results(d, x, R, figures(x, R));
  }
})(window);
