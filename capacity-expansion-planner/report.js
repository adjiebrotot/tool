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
    x.raw = CX.nameOf; x.nm = function(e){ return said(CX.nameOf(e)); };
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
    x.parts = [['the capital cost of new plant', T.capex], ['fixed operation and maintenance', T.fom], ['fuel and other running costs', T.vom], ['the price of CO₂', T.co2cost], ['the value of demand left unserved', T.shedCost]]
      .map(function(q){ return { name: q[0], a: q[1], pv: x.pv(q[1]), be: / costs$/.test(q[0]) ? ' are' : ' is' }; });
    // What the weather drives, in the words a table or a sentence uses: "Solar", "Wind", "Solar and wind".
    x.sky = function(list){ var pv = list.some(function(e){ return e.kind === 'pv'; }), wd = list.some(function(e){ return e.kind === 'wind'; }); return pv && wd ? 'solar and wind' : pv ? 'solar' : wd ? 'wind' : ''; };
    // The first decision year in which no CO₂ may be emitted, or none where the net-zero year falls after the last one.
    x.nz = o.netZero ? P.filter(function(y){ return y >= o.nzYear; })[0] || null : null;
    x.barred = function(e, k){ return x.nz !== null && P[k] >= x.nz && e.co2 > 0; };
    // Plant in service all along that is never used, though it may run.
    x.idle = x.gens.filter(function(e){ return x.t(e).cap.every(function(v){ return v >= x.least; }) && R.sum(x.t(e).gen) <= 1 && !P.some(function(_, k){ return x.barred(e, k); }); });
    // What can run whatever the weather in decision year k: plant that runs on demand, at its availability and only where it may run, and storage at its rating.
    x.able = function(k){ return R.sum(x.techs, function(e){ return e.kind === 'store' ? x.t(e).cap[k] : e.kind === 'firm' && !x.barred(e, k) ? x.t(e).cap[k] * e.avail : 0; }); };
    x.spill = function(k, h0, h1){
      return x.vre.map(function(e){ var d = x.t(e), q = 0; if(d.avail) for(var h = h0; h < h1; h++) q += Math.max(0, d.avail[h] * d.cap[k] - d.p[k][h]) * res.w[h]; return { e: e, q: q }; });
    };
    // The plants whose output is curtailed in decision year k: every one that runs in an hour with some to spare, as it makes no difference to the cost which of them is cut.
    x.cut = function(k, h0, h1){
      return x.vre.filter(function(e){
        for(var h = h0; h < h1; h++) if(x.t(e).avail && x.t(e).avail[h] * x.t(e).cap[k] > EPS && x.vre.some(function(q){ return x.t(q).avail && x.t(q).avail[h] * x.t(q).cap[k] - x.t(q).p[k][h] > EPS; })) return true;
        return false;
      });
    };
    x.spilt = x.vre.filter(function(e){ return P.some(function(_, k){ return T.curtail[k] > 1 && x.cut(k, 0, res.H).indexOf(e) >= 0; }); });
    /* Who leads in decision year k. Where solar and wind are curtailed in the
       same hours, the plan may cut either at the same cost: if that alone could
       turn the order around, they lead together. */
    x.swing = function(a, b, k){
      var up = 0;
      a.es.forEach(function(p){ b.es.forEach(function(q){ var u = x.t(p), v = x.t(q); if(x.vre.indexOf(p) >= 0 && x.vre.indexOf(q) >= 0 && u.avail && v.avail) for(var h = 0; h < res.H; h++) up += Math.min(Math.max(0, u.avail[h] * u.cap[k] - u.p[k][h]), v.p[k][h]) * res.w[h]; }); });
      return up;
    };
    x.head = function(k){
      var a = x.rank(k), g = a[0];
      if(!g) return null;
      var tied = a.slice(1).filter(function(q){ return q.gen[k] + 2 * x.swing(q, g, k) >= g.gen[k]; });
      if(!tied.length) return g;
      var all = [g].concat(tied).sort(function(p, q){ return x.srcs.indexOf(p) - x.srcs.indexOf(q); });
      return { pool: all, es: [].concat.apply([], all.map(function(q){ return q.es; })), many: true, old: all.some(function(q){ return q.old; }), name: R.list(all.map(function(q){ return q.name; })), subj: R.list(all.map(function(q, i){ return i === all.length - 1 ? q.subj : q.name; })),
               gen: P.map(function(_, i){ return R.sum(all, function(q){ return q.gen[i]; }); }), vb: function(one, many){ return many; } };
    };
    // Whether a source is the one that leads, or one of those that lead together.
    x.within = function(g, lead){ return g === lead || !!(lead && lead.pool && lead.pool.indexOf(g) >= 0); };
    // The money the plan pays, and the value it places on demand it leaves unserved.
    // Storage that gives back more over some year than it takes in: its charge moves between days that count for different numbers of days.
    x.gains = x.stores.some(function(e){ return P.some(function(_, k){ return x.t(e).gen[k] > 1.0005 * x.t(e).charge[k] + 1; }); });
    // Whether the weather itself changes from day to day.
    x.daily = x.vre.filter(function(e){ return e.prof && e.prof.dv && !CX.isCustom(e.prof) && R.sum(x.t(e).cap) > EPS; });
    x.lost = x.pv(T.shedCost); x.paid = T.npv - x.lost; x.heavy = x.lost > 0.05 * T.npv;
    return x;
  }

  /* ── Small words ── */
  // A name in a sentence: "Coal, older station" reads as "Coal (older station)", so its comma cannot be taken for one of the sentence's.
  function said(name){ var m = /^([^,(]+), ([^()]+)$/.exec(name); return m ? m[1] + ' (' + m[2] + ')' : name; }
  // A name as the subject of a sentence: one that still holds a comma closes it.
  function subj(name){ return /, /.test(name.replace(/\([^)]*\)/g, '')) ? name + ',' : name; }
  function mny(x, C){ return F.big(x, C).replace(/ bn$/, ' billion').replace(/ m$/, ' million'); }
  // A figure as it was typed: 27.5, 1,250, 12.
  function typed(v){ var a = String(+Math.abs(+v).toFixed(6)).split('.'); return (+v < 0 ? '−' : '') + a[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (a[1] ? '.' + a[1] : ''); }
  // An amount of money as it was typed: $1,250, $27.50.
  function sum(v, C){ return (C || '') + (Math.abs(v * 100 - Math.round(v * 100)) < 1e-6 && v % 1 ? typed(v).replace(/\.\d$/, '$&0') : typed(v)); }
  function plain(s){ return s.replace(/\.0(?!\d)/, ''); }
  // "sun or wind": what the plan's weather plant runs on.
  function elems(x, list){ return x.sky(list || x.vre).replace('solar', 'sun').replace(' and ', ' or '); }
  // "the sun", "sun or wind": what a plan leans on.
  function theSky(x, list, and){ var t = elems(x, list); return / or /.test(t) ? and ? t.replace(' or ', ' and ') : t : 'the ' + t; }
  // Unserved energy is often small, so it keeps a decimal until it is large.
  function lostGwh(v){ return v >= 1e5 ? typed(Math.round(v / 1000)) : (v / 1000).toFixed(1); }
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

  /* The hour of highest demand in decision year k. Where several hours tie for
     it, the one with the least sun and wind, as that is the hard one. days: how
     many days reach that peak. varies: whether their weather is not the same.
     alike: whether plant runs the same way on all of them. hard: how many are
     as hard as the one chosen. */
  function peakHour(x, k){
    var res = x.res, load = res.load[k], top = Math.max.apply(null, load), all = [], lo = Infinity, hi = 0;
    var sky = function(h){ return x.vre.reduce(function(a, e){ return a + (x.t(e).avail ? x.t(e).avail[h] * x.t(e).cap[k] : 0); }, 0); };
    for(var h = 0; h < load.length; h++) if(load[h] > top * (1 - 1e-6)){
      var b = blockOf(res, h);
      all.push({ t: h, v: sky(h), day: b.from + 24 * Math.floor((h - b.from) / 24), stress: b.stress });
    }
    var pick = all.reduce(function(a, q){ return q.v < a.v - 1e-6 ? q : a; });
    all.forEach(function(q){ lo = Math.min(lo, q.v); hi = Math.max(hi, q.v); });
    var days = {}, hard = {}, run = function(d){ return x.techs.map(function(e){ return x.t(e).p[k].slice(d, d + 24); }); }, mine = run(pick.day), alike = true;
    all.forEach(function(q){
      if(q.stress) return;
      if(q.v < pick.v + 1e-3 * top) hard[q.day] = 1;
      if(days[q.day]) return;
      days[q.day] = 1;
      var gap = 0; run(q.day).forEach(function(p, i){ p.forEach(function(v, j){ gap = Math.max(gap, Math.abs(v - mine[i][j])); }); });
      if(gap > 0.05 * top) alike = false;
    });
    return { t: pick.t, days: Object.keys(days).length, varies: hi - lo > 0.05 * top, alike: alike, hard: Object.keys(hard).length };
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
    var busy = function(p){
      var top = Math.max.apply(null, p), on = p.map(function(v){ return v > 0.05 * top; });
      return on.map(function(v, h){ return v || on[(h + 23) % 24] && (on[(h + 1) % 24] || on[(h + 2) % 24]) || on[(h + 1) % 24] && on[(h + 22) % 24]; });
    };
    // told: the share of the energy that falls in the spells that are named.
    var span = function(p, tot){ var told = 0, says = R.hours(busy(p), function(hrs){ var v = part(p, tot, hrs), ok = v >= 0.1; if(ok) told += v; return ok; }); return { says: says, told: told }; };
    var i = span(inn, a), u = span(out, b), into = busy(inn);
    var share = { 'the middle of the day': part(inn, a, mid), 'the night': part(inn, a, night), 'the evening': part(out, b, eve), 'the evening and the night': part(out, b, eve.concat(night)) };
    return { from: share['the middle of the day'] >= 0.75 ? 'the middle of the day' : share['the night'] >= 0.75 ? 'the night' : null,
             to: share['the evening'] >= 0.75 ? 'the evening' : share['the evening and the night'] >= 0.85 ? 'the evening and the night' : null,
             share: share, fills: i.says, empties: u.says, whole: i.told > 0.97 && u.told > 0.97,
             // Whether it gives energy back in an hour that lies inside a spell of filling.
             crossed: function(h){ return into[h] && out[h] > 0.05 * Math.max.apply(null, out); } };
  }

  /* ── 1. Executive Summary ── */
  function summary(d, x, R){
    var o = x.o, T = x.T, P = x.P, L = x.L, C = x.C, many = x.many, mw = function(v){ return R.about(v) + ' MW'; }, s;
    var grows = T.peak[L] > T.peak[0] * 1.005, falls = T.peak[L] < T.peak[0] * 0.995, g0 = x.head(0), gL = x.head(L), next = x.rank(L).filter(function(g){ return !x.within(g, gL); })[0];
    var pc = function(g, k){ return R.pct(x.share(g, k)); };
    d.section('Executive Summary');

    /* The situation, and the question it raises. */
    // Plant that the net-zero year bars from the first year on is lost then, not on its retirement date.
    var banned = x.techs.filter(function(e){ return x.t(e).exist[0] > EPS && x.barred(e, 0); }), loses = x.gone.filter(function(g){ return !x.barred(g.e, 0); });
    var lost = R.sum(loses, function(g){ return g.mw; }), to = mw(T.peak[L]) + ' by ' + x.yL;
    // The source that leads at the start is existing plant, and the plan ends without it: that is the story.
    var main = many && g0 && g0.old && x.share(g0, L) < 0.001 && g0.es.every(function(e){ return x.t(e).cap[L] < EPS; }) && x.gone.some(function(g){ return g0.es.indexOf(g.e) >= 0; });
    if(main){
      var out = x.gone.filter(function(g){ return g0.es.indexOf(g.e) >= 0; }).map(function(g){ return g.year; }).filter(function(y, i, a){ return a.indexOf(y) === i; });
      s = ['This study plans a ' + (grows ? 'growing ' : '') + 'power system that loses its ' + (x.share(g0, 0) > 0.9995 ? 'only' : 'main') + ' source of energy along the way.',
        (grows ? 'Peak demand rises from ' + mw(T.peak[0]) + ' in ' + x.y0 + ' to ' + to : falls ? 'Peak demand eases from ' + mw(T.peak[0]) + ' in ' + x.y0 + ' to ' + to : 'Peak demand holds steady at ' + mw(T.peak[0])) +
        ', while ' + g0.name + ', which ' + g0.vb('supplies ', 'supply ') + (x.share(g0, 0) > 0.9995 ? 'all of the generation at the start, ' : pc(g0, 0) + ' of generation at the start, ') + g0.vb('leaves', 'leave') + ' service in ' + R.list(out.map(String)) + '.'];
    } else {
      s = [!many ? 'This study looks at a power system with a peak demand of ' + mw(T.peak[0]) + ' in ' + x.y0 + '.'
        : grows ? 'This study plans a growing power system, whose peak demand rises from ' + mw(T.peak[0]) + ' in ' + x.y0 + ' to ' + to + '.'
        : falls ? 'This study looks at a power system whose peak demand is easing, from ' + mw(T.peak[0]) + ' in ' + x.y0 + ' to ' + to + '.'
        : 'This study looks at a power system whose peak demand holds steady at ' + mw(T.peak[0]) + '.',
        loses.length === 1 ? (grows || falls ? 'Over the same years it loses ' + mw(lost) + ' of its existing plant, as ' : 'It loses ' + mw(lost) + ' of its existing plant on the way, as ') + subj(loses[0].name) + R.verb(loses[0].name, ' leaves', ' leave') + ' service in ' + loses[0].year + '.'
        : loses.length ? (grows || falls ? 'Over the same years it loses ' + mw(lost) + ' of its existing plant: ' : 'It loses ' + mw(lost) + ' of its existing plant on the way: ') + R.list(loses.map(function(g){ return mw(g.mw) + ' of ' + g.name + ' in ' + g.year; })) + '.' : ''];
    }
    var ban = x.nz !== null, rising = o.carbonGrow > 0 && many;
    // A net-zero year between two decisions is met at the later one.
    var meets = ban && x.nz > o.nzYear ? ', a rule the plan meets at its next step, in ' + x.nz : '';
    if(ban && x.nz === x.y0) s.push('No CO₂ may be emitted from the start' + (banned.length ? ', so the ' + R.list(banned.map(x.nm)) + ' in service today can no longer run.' : '.'));
    else if(o.carbon > 0) s.push('Every tonne of CO₂ costs ' + sum(o.carbon, C) + (rising ? ', a price that rises each year' : '') + (ban ? (rising ? ',' : '') + ' and from ' + o.nzYear + ' on none may be emitted' + meets : '') + '.');
    else if(ban) s.push('From ' + o.nzYear + ' on, no CO₂ may be emitted' + meets + '.');
    s.push(x.offered ? 'The question is what to build' + (many ? ', how much of it and when,' : ' and how much of it,') + ' so that demand is met at the lowest total cost' + (many ? ' to ' + o.end : '') + '.'
      : 'The question is how well the existing plant can meet that demand' + (many ? ' to ' + o.end : '') + ', and at what cost.');
    d.p(s);

    /* The answer. */
    var big = R.argmax(x.builtBy), held = [], few = x.shed < 0.001 ? 'less than 0.1%' : 'about ' + sharePct(x.shed);
    // Whether more could have been built to serve it: in every year with a gap, plant that runs on demand, or storage and the plant to fill it, is on offer, allowed and short of its limit.
    var free1 = function(e, y, k){ return e.build && !(e.from > y) && !x.barred(e, k) && !(e.max > 0 && x.t(e).cap[k] >= e.max * 0.999); };
    var room = P.every(function(y, k){ return T.shedEnergy[k] < 1 || x.techs.some(function(e){ return e.kind === 'firm' && free1(e, y, k); }) || x.techs.some(function(e){ return e.kind === 'store' && free1(e, y, k); }) && x.vre.some(function(e){ return free1(e, y, k); }); });
    var why = room ? ', in hours when meeting it would cost more than the ' + sum(o.voll, C) + ' a megawatt-hour at which the study values it.' : ', in hours when the plant ' + (x.offered ? 'that may be built' : 'in service') + ' is not enough.';
    if(x.built < 0.5){
      held = [x.offered ? 'The least-cost answer is to build nothing new.' : 'No new plant is on offer, so the answer rests on the plant in service today.',
        x.short ? (x.offered ? R.cap(few) : 'It is not enough: ' + few) + ' of the demand is left unserved' + (x.offered ? why : '.') : 'It is enough: demand is met in every hour studied' + (x.offered ? ', and no new plant would save enough in running cost to pay for itself.' : '.')];
    } else {
      var a = x.mix[0], b = x.mix[1], last = 0, once = x.builtBy[big] >= x.built - 0.5, bare = function(v){ return R.about(v).replace(/^about /, ''); };
      x.builtBy.forEach(function(v, k){ if(v >= 0.5) last = k; });
      var sh = x.builtBy[big] / x.built, more = P.slice(1).filter(function(_, i){ return x.builtBy[i + 1] >= 0.5; }).length, leave = loses.filter(function(g){ return g.k === big; });
      var worn = R.sum(x.worn, function(q){ return q.renewed; }), wornBig = R.sum(x.worn, function(q){ return q.k === big ? q.renewed : 0; });
      s = ['The least-cost answer is to add ' + mw(x.built) + (!b ? ' of ' + a.name : '') + (!many ? '' : once ? ' in ' + P[big] : ' by ' + P[last]) +
        (!b ? '.' : x.mix.length === 2 ? Math.abs(R.near(R.near(a.mw) + R.near(b.mw)) - R.near(x.built)) > 1e-6 ? ', ' + R.part(a.mw / x.built) + ' of it ' + a.name + ' and the rest ' + b.name + '.' : ': ' + bare(a.mw) + ' MW of ' + a.name + ' and ' + bare(b.mw) + ' MW of ' + b.name + '.' : (a.mw + b.mw) / x.built >= 0.6 ? ', most of it ' + a.name + ' and ' + b.name + '.' : ', led by ' + a.name + ' and ' + b.name + '.')];
      if(many && !once){
        if(big > 0) s.push('The largest step, ' + mw(x.builtBy[big]) + ', comes in ' + P[big] + (leave.length ? ' as ' + (leave.length === 1 ? subj(leave[0].name) + R.verb(leave[0].name, ' leaves', ' leave') : R.list(leave.map(function(g){ return g.name; })) + ' leave') : '') +
          (wornBig >= 0.5 ? ', and ' + R.about(wornBig) + ' MW of it renews plant built earlier in the plan' : '') + '.');
        else if(sh >= 0.4) s.push(/^\d/.test(R.part(sh)) ? 'Of that, ' + mw(x.builtBy[0]) + ' is worth building at once, in ' + x.y0 + '.' : R.cap(R.part(sh)) + ' of that, ' + mw(x.builtBy[0]) + ', is worth building at once, in ' + x.y0 + '.');
        else s.push('The largest step is the first, ' + mw(x.builtBy[0]) + ' in ' + x.y0 + ', and building goes on in ' + (more === L ? 'every step after it' : 'the years after it') + '.');
        if(worn - wornBig >= 0.5) s.push((wornBig >= 0.5 && big ? 'Another ' + bare(worn - wornBig) + ' MW' : R.cap(mw(worn - wornBig))) + ' of the total renews plant built earlier in the plan that has reached the end of its life.');
      }
      if(many && once && big && leave.length === 1) s.push('All of it comes in the year ' + subj(leave[0].name) + R.verb(leave[0].name, ' leaves', ' leave') + ' service.');
      // Existing plant alone would carry the first year: what is built then is built to save money, not to keep the lights on.
      if(big === 0 && R.sum(x.kind('firm'), function(e){ return x.barred(e, 0) ? 0 : x.t(e).exist[0] * e.avail; }) >= T.peak[0] && T.shedEnergy[0] < 1)
        s.push('It is not yet needed to meet demand, but it saves more in running cost than it costs to own.');
      var sto = x.stores.filter(function(e){ return R.sum(x.t(e).built) > EPS; });
      if(sto.some(function(e){ return x.t(e).cap[L] > EPS; })){
        var day = x.res.H - x.res.H % 24, works = P.map(function(_, k){ return storage(x, k, R, 0, day); }), end = works[L];
        if(end && end.from && end.to){
          // From when it has worked that way without a break.
          var since = L; while(since > 0 && works[since - 1] && works[since - 1].share[end.from] >= 0.6 && works[since - 1].share[end.to] >= 0.6) since--;
          var there = function(k){ return sto.filter(function(e){ return x.t(e).cap[k] > EPS; }); };
          var now = there(since), names = now.map(x.nm), later = there(L).filter(function(e){ return now.indexOf(e) < 0; }), stays = now.every(function(e){ return x.t(e).cap[L] > EPS; });
          var suns = x.kind('pv').filter(function(e){ return x.t(e).cap[L] > EPS; }), built = suns.some(function(e){ return R.sum(x.t(e).built) > EPS; });
          var dark = end.from !== 'the middle of the day' || !suns.length ? '' : !built && many && x.share({ gen: P.map(function(_, k){ return R.sum(suns, function(e){ return x.t(e).gen[k]; }); }) }, 0) > 0.25 ? 'Much of the energy already comes from the sun, which gives nothing after dark, so ' : 'Solar gives nothing after dark, so ';
          var does1 = ' energy from ' + end.from + ' into ' + end.to, start = !many ? '' : since === big && since > 0 ? 'from that year on, ' : since ? 'from ' + P[since] + ' on, ' : 'from the start, ';
          var enters = function(e){ return P[x.t(e).cap.findIndex(function(v){ return v > EPS; })]; }, joins = later.map(function(e){ return x.nm(e) + ' from ' + enters(e); });
          if(!stays) s.push(R.cap(dark + start + 'storage carries' + does1 + ': ' + (names.length > 1 ? R.list(names) : names[0]) + ' at first, and ' + R.list(joins.length ? joins : there(L).map(x.nm)) + (joins.length ? '.' : ' to the end.')));
          else s.push(R.cap(dark + start + subj(R.list(names)) + R.verb(names, ' carries', ' carry') + does1 + (joins.length ? ', joined by ' + R.list(joins) : '') + '.'));
        }
      }
      if(x.short) s.push('This still leaves ' + few + ' of the demand unserved' + why);
      if(many) d.p(s); else held = s;
    }

    /* What that changes: where the energy comes from, and what it emits. */
    s = [];
    if(many && g0 && gL){
      var then = next && x.share(next, L) > 0.15 ? next : null, alone = x.share(gL, L) > 0.99, fade = x.share(g0, L), in0 = !x.within(g0, gL) && !x.within(gL, g0) || g0 === gL;
      // Two that give everything between them all along: only how they share it changes.
      var two = gL.pool ? gL : g0.pool ? g0 : null, both = two && g0.name !== gL.name && (x.within(g0, gL) || x.within(gL, g0)) && P.every(function(_, k){ return x.share(two, k) > 0.9995; });
      var endMix = 'By ' + x.yL + ' ' + (alone ? gL.subj + gL.vb(' gives ', ' give ') + (x.share(gL, L) > 0.9995 ? 'all' : 'almost all') + ' of it' + (fade < 0.001 ? ', and ' + g0.name + ' none' : '')
        : gL.subj + (gL.pool ? ' together give ' : gL.vb(' leads', ' lead') + ' with ') + pc(gL, L) + ' of generation' + (then && then !== g0 ? (fade < 0.001 ? ', ' : ' and ') + then.subj + then.vb(' follows', ' follow') + ' with ' + pc(then, L) : '') + (!in0 ? '' : fade < 0.001 ? ', and ' + g0.subj + g0.vb(' gives', ' give') + ' none' : ', while ' + g0.subj + g0.vb(' gives ', ' give ') + pc(g0, L))) + '.';
      if(both) s.push(R.cap(two.subj) + ' give all of the energy in every year.', g0.pool ? 'At the start they share it fairly evenly, and by ' + x.yL + ' ' + gL.subj + gL.vb(' leads', ' lead') + ' with ' + pc(gL, L) + '.'
        : R.cap(g0.subj) + g0.vb(' leads', ' lead') + ' at the start with ' + pc(g0, 0) + ', and by ' + x.yL + ' they share it more evenly.');
      else if(g0 === gL || g0.pool && gL.pool && g0.name === gL.name){
        var same = pc(g0, 0) === pc(g0, L);
        if(same && pc(g0, 0) === '100%') s.push(R.cap(g0.subj) + g0.vb(' gives', ' give') + ' all of the energy in every year' + (x.T.emis[0] > 0.5 && R.shape(x.T.emis, 0.001).is === 'flat' && Math.abs(x.T.emis[L] / x.T.emis[0] - 1) < 0.001 ? ', so yearly CO₂ emissions stay the same.' : '.'));
        else s.push(R.cap(g0.subj) + g0.vb(' is the main source', ' are the main sources') + ' throughout, with ' + pc(g0, 0) + ' of generation ' + (same ? 'both in ' + x.y0 + ' and in ' + x.yL : 'in ' + x.y0 + ' and ' + pc(g0, L) + ' in ' + x.yL) + (then ? ', when ' + then.subj + then.vb(' gives', ' give') + ' another ' + pc(then, L) : '') + '.');
      } else if(g0.old) s.push(x.built >= 0.5 ? 'The new plant changes where the energy comes from.' : 'Where the energy comes from changes over the plan.', main ? '' : R.cap(g0.subj) + g0.vb(' supplies ', ' supply ') + (x.share(g0, 0) > 0.9995 ? 'all of the generation in ' : pc(g0, 0) + ' of generation in ') + x.y0 + '.', endMix);
      else s.push('The new plant makes a difference at once: ' + (/^the /.test(g0.name) ? '' : 'the ') + g0.name + ' built in ' + x.y0 + g0.vb(' supplies ', ' supply ') + pc(g0, 0) + ' of generation in that same year.', endMix);
    } else if(gL) s.push((x.built >= 0.5 ? 'With this plant in service, ' + gL.subj : R.cap(gL.subj)) + gL.vb(' is', ' are') + ' the main source of energy, at ' + pc(gL, 0) + ' of generation' + (next ? ', followed by ' + next.name + ' at ' + pc(next, 0) : '') + '.');
    if(!/stay the same\.$/.test(s[0] || '')) s = s.concat(emissions(x, R));
    if(x.built < 0.5 && !x.short) x.idle.forEach(function(e){ s.push('The ' + mw(x.t(e).cap[L]) + ' of ' + x.nm(e) + ' is never called on.'); });
    d.p(held.concat(s));

    /* What it costs. */
    var top = x.parts.slice(0, 4).sort(function(p, q){ return q.pv - p.pv; })[0], c = x.lcoe.map(function(v){ return R.money(v, C); }), way = R.shape(x.lcoe, 0.01), trend, jump = leap(x), heavy = x.heavy, cost = heavy ? x.paid : T.npv, turns;
    var does = !many ? 'owning and running the system' : x.built >= 0.5 ? 'building and running the plan to ' + o.end : 'running the system to ' + o.end;
    // New plant that would still be in service after the last year: what it is paid after that is no part of the figure.
    var past = x.built >= 0.5 && x.mix.some(function(q){ return x.t(q.e).built.some(function(v, k){ return v > EPS && P[k] + q.e.life > o.end + 1; }); });
    // A cost that moves within a few per cent barely moves, and one that steps back a little on its way up is still on its way up.
    var net = x.lcoe[L] - x.lcoe[0], back = R.sum(x.lcoe.slice(1), function(v, i){ return Math.max(0, (x.lcoe[i] - v) * Math.sign(net)); });
    if(Math.max.apply(null, x.lcoe) < 1.04 * Math.min.apply(null, x.lcoe)) way = { is: 'flat' };
    trend = way.is === 'up' || way.is === 'down' ? way.is : way.is !== 'flat' && Math.abs(net) >= 4 * back ? (net > 0 ? 'up' : 'down') : null;
    // One turn only: up to it and away from it the cost keeps to one direction.
    var one = way.at && x.lcoe.every(function(v, i){ var up = (way.is === 'hump') === (i <= way.at); return !i || (up ? v > x.lcoe[i - 1] * 0.99 : v < x.lcoe[i - 1] * 1.01); });
    turns = one && c[way.at] !== c[0] && c[way.at] !== c[L] && !trend;
    // How the cost of energy moves comes first, as it follows from what the paragraph before told.
    var same1 = c.every(function(v){ return v === c[0]; }), ends = 'a megawatt-hour costs ' + c[0] + ' at the start and ' + c[L] + ' at the end', turn = c[0] + ' in ' + x.y0 + ', ' + c[way.at || 0] + ' in ' + P[way.at || 0] + ' and ' + c[L] + ' in ' + x.yL + '.';
    s = [!many || heavy || same1 ? '' : way.is === 'flat' ? 'The cost of a megawatt-hour barely moves over the plan.'
      : trend && c[0] !== c[L] ? 'Energy becomes ' + (trend === 'up' ? 'dearer' : 'cheaper') + ' over the plan: ' + ends + (jump && jump.most && jump.left.length === 1 ? ', and most of the ' + (trend === 'up' ? 'rise' : 'fall') + ' comes in ' + P[jump.k] + ', when ' + subj(jump.left[0].name) + R.verb(jump.left[0].name, ' leaves.', ' leave.') : '.')
      : turns && (way.is === 'dip' || way.is === 'hump') ? 'The cost of energy ' + (way.is === 'dip' ? 'falls and then rises again' : 'rises and then falls back') + ': a megawatt-hour costs ' + turn
      : 'The cost of energy moves up and down over the plan: ' + ends + '.'];
    s.push(R.cap(does) + ' costs ' + R.money(cost, C) + (many ? o.rate > 0 ? ' in present value' : '' : o.end === o.start ? ' for the year' : ' to ' + o.end) + (heavy ? '.' : ', or ' + R.money(T.avgCost, C) + ' for each megawatt-hour delivered' + (many && same1 ? ', the same in every year.' : '.')),
      (/^\d/.test(R.part(top.pv / cost)) ? 'Of that, ' + R.part(top.pv / cost) + ' is ' : R.cap(R.part(top.pv / cost)) + ' of that is ') + top.name + (past && top === x.parts[0] ? ', counted only for the years up to ' + o.end + '.' : '.'));
    if(heavy) s.push('Demand left unserved adds ' + R.money(x.lost, C) + ' at the value the study places on it. With that included, the cost comes to ' + R.money(T.avgCost, C) + ' for each megawatt-hour delivered.');
    d.p(s);

    /* How to read it. */
    var given = T.gen[L] > 0 ? R.sum(x.vre, function(e){ return x.t(e).gen[L]; }) / T.gen[L] : 0, on = x.vre.filter(function(e){ return x.t(e).gen[L] > 1; });
    // Plant that runs on demand and could carry the peak alone: a run of poor days then costs more and leaves nothing unserved.
    var safe = R.sum(x.kind('firm'), function(e){ return x.barred(e, L) ? 0 : x.t(e).cap[L] * e.avail; }) >= T.peak[L] * 0.999;
    if(given > 0.1) d.p('The plan ' + (given >= 0.5 ? 'leans' : 'draws') + ' on ' + theSky(x, on, true) + ' for ' + (given > 0.9995 ? 'all' : R.pct(given)) + ' of its energy' + (!many || x.clean.every(function(v, k){ return R.sum(x.vre, function(e){ return x.t(e).gen[k]; }) > 0.9995 * T.gen[k]; }) ? '' : ' by ' + x.yL) + ', so one simplification matters more than the others: the study gives each season the weather of ' + (x.daily.length ? 'a typical week' : 'an average day') + (o.stress ? ', with a single still, overcast day as a test.' : '.'),
      'A ' + (o.stress ? 'longer run of such days' : 'run of still, overcast days') + (safe ? ' would cost more than the study shows.' : ' could ask for more than this plan can give.'),
      'The grid is also a single point with no limits or losses, and no reserve is held for conditions harder than the ones studied, so the cost leaves out a network and a reserve. {sec:Assumptions} sets out the other conditions.');
    else d.p('Two simplifications matter when reading these results. The grid is a single point with no limits or losses, and no reserve is held for conditions harder than the ones studied. The cost therefore leaves out a network and a reserve. {sec:Assumptions} sets out the other conditions.');
  }

  /* The largest move in the cost per MWh from one decision year to the next.
     most: it goes the same way as the whole plan and makes up half of the
     change or more. left: existing plant that leaves in that year. */
  function leap(x){
    var c = x.lcoe, L = x.L, k = 0, all = c[L] - c[0];
    if(L < 2) return null;
    for(var i = 1; i <= L; i++) if(!k || Math.abs(c[i] - c[i - 1]) > Math.abs(c[k] - c[k - 1])) k = i;
    var by = c[k] - c[k - 1];
    return { k: k, up: by > 0, most: by * all > 0 && Math.abs(by) >= 0.5 * Math.abs(all) && Math.abs(by) > 0.05 * c[k - 1], left: x.gone.filter(function(g){ return g.k === k; }) };
  }

  // What the plan emits over its years, for the summary.
  function emissions(x, R){
    var T = x.T, a = T.emis, L = x.L, P = x.P, zero = a.findIndex(function(_, k){ return a.slice(k).every(function(v){ return v < 0.5; }); }), grows = T.energy[L] > T.energy[0] * 1.005, s = [];
    if(zero === 0) return [x.many ? 'No CO₂ is emitted in any year' + (x.nz === x.y0 ? ', as required.' : '.') : 'None of it emits CO₂.'];
    if(!x.many) return [x.clean[0] < 0.0005 ? 'All of the generation emits CO₂.' : R.pct(x.clean[0]) === R.pct(R.sum(x.vre, function(e){ return x.t(e).gen[0]; }) / T.gen[0]) ? '' : 'Plant that emits no CO₂ gives ' + R.pct(x.clean[0]) + ' of the energy.'];
    if(zero > 0){
      var asked = x.nz !== null && P[zero] === x.nz, steady = a.slice(0, zero + 1).every(function(v, k, q){ return !k || v < 0.99 * q[k - 1]; });
      return ['Yearly CO₂ emissions ' + (steady && zero > 1 ? 'fall in every step and ' : '') + 'reach zero in ' + P[zero] + (asked ? ', as required.' : ' and stay there.')];
    }
    var chg = a[L] / a[0] - 1, flat = Math.abs(chg) < 0.01, all = x.clean.every(function(v){ return v < 0.0005; }), dc = x.clean[L] - x.clean[0], amount = R.pct(Math.abs(chg)), rise = chg > 1.05 ? 'more than double' : 'rise by ' + amount;
    // Plant that burns fuel, by how much it gives: whether a cleaner one takes over from the one that led.
    var burn = x.srcs.filter(function(g){ return g.es[0].co2 > 0; }), lead = function(k){ return burn.slice().sort(function(p, q){ return q.gen[k] - p.gen[k]; })[0]; }, b0 = lead(0), bL = lead(L);
    var swap = b0 !== bL && bL.es[0].co2 < 0.95 * b0.es[0].co2 && b0.gen[L] < 0.5 * b0.gen[0] ? ', because ' + bL.subj + bL.vb(' takes over from ', ' take over from ') + b0.name + ' and ' + bL.vb('emits', 'emit') + ' less for each MWh.' : '';
    // The other way round: a dirtier one takes over.
    var worse = b0 !== bL && bL.es[0].co2 > 1.05 * b0.es[0].co2 && b0.gen[L] < 0.5 * b0.gen[0] ? ', because ' + bL.subj + bL.vb(' takes over from ', ' take over from ') + b0.name + ' and ' + bL.vb('emits', 'emit') + ' more for each MWh.' : '';
    if(all) s.push('All of the generation emits CO₂, ' + (flat ? 'and yearly emissions end where they began.' : chg < 0 ? 'yet yearly emissions fall by ' + amount + (swap || (grows ? ' even as demand grows.' : '.')) : 'and yearly emissions ' + rise + (worse || '.')));
    else if(!flat && Math.abs(dc) >= 0.01 && (dc < 0) === (chg < 0)) s.push('The share of generation that emits no CO₂ ' + (dc < 0 ? 'falls' : 'rises') + ' from ' + R.pct(x.clean[0]) + ' to ' + R.pct(x.clean[L]) + ', yet yearly emissions ' + (chg < 0 ? 'end ' + amount + ' lower' + (swap || '.') : rise + (worse || (grows ? ', as demand grows.' : '.'))));
    else s.push('Yearly CO₂ emissions ' + (flat ? 'end where they began.' : (chg < 0 ? 'fall by ' + amount : rise) + (chg < 0 && grows ? ', even as demand grows.' : '.')));
    // A turn on the way: the lowest year in between, or a year that steps back up.
    var low = R.argmin(a), up = 0;
    for(var k = 1; k <= L; k++) if(a[k] > a[k - 1] * 1.05 && a[k] > 0.05 * a[0] && (!up || a[k] - a[k - 1] > a[up] - a[up - 1])) up = k;
    if(chg < -0.01 && low < L && a[L] > a[low] * 1.05){
      var more = burn.map(function(g){ return { g: g, d: g.es[0].co2 * (g.gen[L] - g.gen[low]) }; }).sort(function(p, q){ return q.d - p.d; })[0].g;
      s.push('They are lowest in ' + P[low] + ' and rise afterwards, as ' + more.subj + more.vb(' runs', ' run') + ' more.');
    } else if(chg < -0.01 && up){
      var idle = x.vre.some(function(e){ return e.build; }) && x.vre.every(function(e){ return x.t(e).built[up] < EPS; });
      s.push(a[up] >= 2 * a[up - 1] ? 'The fall is not steady: in ' + P[up] + ' they are back at ' + R.pct(a[up] / a[0]) + ' of what they were in ' + x.y0 + '.' : 'The fall is not steady: in ' + P[up] + ' they are ' + R.pct(a[up] / a[up - 1] - 1) + ' higher than in ' + P[up - 1] + (T.energy[up] > T.energy[up - 1] * 1.005 ? ', as demand grows' + (idle ? ' and no ' + x.sky(x.vre).replace(' and ', ' or ') + ' is added.' : '.') : '.'));
    }
    return s;
  }

  /* ── 2. Methodology ── */
  function method(d, x, R){
    var o = x.o, st = x.kind('store').length, sh = o.shed, days = { day: 'one typical day for each season', day2: 'a weekday and a weekend day for each season', week: 'a typical week for each season' }[x.res.sample];
    var limits = x.techs.filter(function(e){ return e.build && e.max > 0; }), units = x.techs.filter(function(e){ return e.build && e.unit > 0; }), yrs = o.end - o.start + 1;
    d.section('Methodology');
    var one = !x.many && x.res.years[0] === 1, list = x.K <= 6 ? R.list(x.P.map(String)) : 'every ' + (o.step > 1 ? R.count(o.step) + ' years' : 'year') + ' from ' + x.y0 + ' to ' + x.yL;
    d.p(x.offered ? 'The study answers two questions at once: what to build, and how to run it in every hour that follows. They belong together, because a plant is worth building only when ' + (sh ? 'it saves more, in running cost or in demand left unserved, than it costs to own.' : 'demand calls for it or it saves more in running cost than it costs to own.') + (!x.many ? '' : o.step === 1 ? ' Plant can be added in any year of the plan, so every year is a decision year.' : ' Plant can be added only in certain years: ' + list + '. These are the decision years.')
      : 'The study asks how the existing plant is best run in every hour, so that demand is met at the lowest cost.' + (x.many && o.step > 1 ? ' It does so for certain years: ' + list + '. These are the decision years.' : ''));

    d.h('The least-cost plan');
    d.p('Of all the plans that keep supply and demand in balance, the study looks for the one with the lowest total cost' + (x.many && o.rate > 0 ? ', with the cost of every year discounted to the first:' : x.many ? ' over all its years:' : ':'));
    d.math(one ? 'obj_one' : 'obj');
    d.where([['k', x.many ? 'a decision year' : 'the year studied'], !one && ['dk', 'discount factor of ' + (x.many ? 'decision year k' : 'that year')], ['C', 'cost of that year']]);
    d.p('The cost of a year is what it takes to own the plant in service, and what it takes to run it' + (sh ? ', with a value placed on any demand left unserved:' : ':'));
    d.math('cost' + (x.offered ? x.many ? '_build' : '_one' : '') + (sh ? '_shed' : ''));
    d.where([['g', 'a plant, in service today' + (x.offered ? ' or built in the plan' : '')], ['t', 'an hour of the typical days'], ['f', 'fixed O&M of a MW'], ['P', 'capacity in service, MW'], x.offered && (x.many ? ['kap', 'yearly capital payment on a MW built in decision year j'] : ['kap1', 'yearly capital payment on a MW of new plant']), x.offered && (x.many ? ['B', 'capacity built in decision year j, MW: what the study decides'] : ['B1', 'capacity built, MW: what the study decides']),
      ['wt', 'hours of the year that hour t stands for'], ['m', 'running cost of a MWh: fuel, variable O&M' + (o.carbon > 0 ? ' and carbon' : '')], ['p', 'output in that hour, MW'], sh && ['V', 'value placed on lost load, per MWh'], sh && ['s', 'demand left unserved, MW']]);
    if(x.offered && x.many) d.p('Plant built in year j is in service, and paid for, in every decision year that falls within its life.');

    d.h('What every plan must respect');
    d.p('A plan counts only if the system could run on it. In every hour, supply and demand must match:');
    d.math('bal' + (st ? '_store' : '') + (sh ? '_shed' : ''));
    d.where([['D', 'peak demand of ' + (x.many ? 'decision year k' : 'the year') + ', MW'], ['l', 'demand in hour t as a share of the peak'], st && ['pch', 'storage charging, MW'], st && ['pdis', 'storage discharging, MW']]);
    d.p('No plant can give more than is available in that hour.' + (x.vre.length ? ' For ' + x.sky(x.vre) + ' this follows the weather' + (x.kind('firm').length ? ', and for other plant it allows for outages:' : ':') : ' This allows for outages:'));
    d.math('avail');
    d.where([['a', 'share of the rating available in hour t']]);
    if(x.offered){
      d.p('Capacity ' + (x.many ? 'carries over from one decision year to the next. What is in service is the existing plant that has not retired, and everything built so far that is still within its life:' : 'in service is the existing plant and what the plan builds:'));
      d.math(x.many ? 'stock' : 'stock_one');
      d.where([['P0', 'existing plant still in service, MW'], x.many && ['yy', 'the calendar years of decisions k and j'], x.many && ['Lg', 'life of the plant, years']]);
    }
    if(st){
      d.p('Storage can give back only what it has taken in, less what is lost on the way:');
      d.math('store');
      d.where([['e', 'energy in storage at the end of hour t, MWh'], ['eta', 'round-trip efficiency']]);
      d.p('It holds no more energy than it can give in its hours at full power, charges and discharges within its power rating, and ends each year with the charge it started with:');
      d.math('store_lim');
      d.where([['h', 'hours at full power'], ['Ps', 'power rating of the storage, MW'], ['H', 'the last hour of the typical days']]);
    }
    if(limits.length){ d.p('Where a technology has a limit, nothing is built beyond it:'); d.math('cap'); d.where([['Pmax', 'the most that may be in service, MW']]); }
    if(x.nz !== null){ d.p('From ' + x.nz + ' on, nothing that emits CO₂ may run:'); d.math('netzero'); d.where([['gam', 'tonnes of CO₂ per MWh']]); }
    if(units.length) d.p(R.list(units.map(x.nm)) + R.verb(units.map(x.nm), ' comes', ' come') + ' in whole units, so ' + R.verb(units.map(x.nm), 'its', 'their') + ' capacity moves in steps.');

    d.h('A year in a few typical days');
    d.p('Run hour by hour, ' + (yrs === 1 ? 'the year' : 'the ' + yrs + ' years of this plan') + ' would come to ' + R.group(yrs * 8760) + ' hours, many of them much alike. Instead, ' + (x.many ? 'each decision year' : 'the year') + ' is run over ' + days + (o.stress ? ', with one still, overcast day at the peak' : '') + ', ' + x.res.H + ' hours in all. Each hour is given a weight, the number of hours of the year it stands for, so that together they make up a full year:');
    d.math('weight');

    d.h(x.many ? 'Money across the years' : 'Money');
    if(x.offered){
      d.p('A plant is paid for in equal yearly amounts over its life, ' + (x.many ? 'and only for the years it serves inside the plan. Plant built late in the plan is therefore not charged for the years beyond it.' : x.res.years[0] > 1 ? 'and the study counts the years it covers.' : 'and the study counts one of them.') + ' The yearly amount for each MW is:');
      d.math((o.rate > 0 ? 'annuity' : 'annuity_zero') + (x.many ? '' : '_one'));
      d.where([[x.many ? 'capex' : 'capex1', 'capital cost of a MW built in that year'], o.rate > 0 && ['r', 'real discount rate'], !x.many && ['Lg', 'life of the plant, years']]);
    }
    if(x.many || x.res.years[0] > 1){
      d.p(o.rate > 0 ? 'Money spent later counts for less. The discount factor turns the cost of a decision year, and of every year it stands for, into its value in ' + x.y0 + ':' : 'The discount rate is zero, so every year’s money counts the same, and a decision year counts once for each year it stands for:');
      d.math(o.rate > 0 ? 'disc' : 'disc_zero');
      d.where([o.rate > 0 && !x.offered && ['r', 'real discount rate'], ['Y', 'years the decision year stands for'], o.rate > 0 && ['y', 'the decision year, and the first year']]);
    }
    d.p('Two results follow from these sums. ' + (x.many || x.res.years[0] > 1 ? 'The present cost is the cost of every year multiplied by its discount factor and added up. The levelised cost of energy (LCOE) divides it by the energy served, discounted in the same way, which gives the one flat price per MWh that would pay for the whole plan:' : 'The present cost is the cost of the year. The levelised cost of energy (LCOE) divides it by the energy served, which gives the price per MWh that would pay for it:'));
    d.math(one ? 'lcoe_one' : 'lcoe');
    d.where([['E', 'energy served in the year, MWh']]);
  }

  /* ── 3. Assumptions ── */
  function assumptions(d, x, R){
    var o = x.o, S = x.S, m = x.m, C = x.C, Cl = x.Cl, L = m.load, fileLoad = CX.isCustom(L), many = x.many, each = o.step === 1 && many, old = x.techs.some(function(e){ return e.exist > 0; });
    d.section('Assumptions');
    d.p('The results hold under the conditions below. Demand, prices and limits were chosen for this study. The simplified grid, the typical days and the way plant runs come from the model.');

    var gap = many ? Math.pow(1 + o.growth / 100, o.end - x.yL) - 1 : 0;
    d.h(many ? 'Years and money' : 'Plant and money');
    d.bullets([
      each ? 'Every year from ' + x.y0 + ' to ' + x.yL + ' is a decision year, with its own level of demand.'
        : many ? 'Demand is held flat from one decision year to the next' + (o.growth ? ', so the ' + (o.growth > 0 ? 'growth' : 'fall') + ' in between is not counted.' : '.') + (gap > 0.01 ? ' By ' + o.end + ' demand would stand ' + R.pct(gap) + ' above the last level the plan covers.' : '')
        : x.res.years[0] > 1 ? 'The plan has one decision year, ' + x.y0 + ', which stands for every year to ' + o.end + '.' : '',
      many ? (each ? '' : 'Plant changes only in a decision year. ') + (x.offered ? 'New plant enters service in the year it is built, with no lead time' + (each || !x.gone.length ? '.' : ', and a retirement that falls between two decisions takes effect at the later one.') : each || !x.gone.length ? '' : 'A retirement that falls between two decisions takes effect at the later one.') +
          (!each && x.techs.some(function(e){ return e.build && e.life % o.step && x.y0 + e.life <= x.yL; }) ? ' Plant whose life ends between two decisions serves, and is paid for, until the later one.' : '')
        : x.offered ? 'New plant is in service for the whole of ' + x.y0 + '.' : '',
      old ? 'Money already spent on existing plant is not counted, only its fixed O&M and running cost.' : '',
      'All money is at ' + x.y0 + ' prices' + (o.rate > 0 && o.rateMode === 'nominal' ? '. ' : ', with no inflation. ') + (!(o.rate > 0) ? (o.end > o.start ? 'Costs are not discounted, so money spent in ' + o.end + ' counts the same as money spent in ' + o.start + '.' : 'Costs are not discounted.')
        : (o.rateMode === 'nominal' ? 'With inflation at ' + F.rate(o.inflation) + '% a year, the ' + F.rate(o.nomRate) + '% nominal discount rate is ' + F.rate(o.rate) + '% in real terms' : 'The discount rate is ' + F.rate(o.rate) + '% in real terms') + (many ? ', so a cost ten years out counts for ' + Math.round(100 * Math.pow(1 + o.rate / 100, -10)) + '% of the same cost today.' : '.')),
      o.carbon > 0 ? 'CO₂ is priced at ' + sum(o.carbon, C) + ' a tonne' + (many ? ' in ' + o.start + (o.carbonGrow > 0 ? ', rising ' + typed(o.carbonGrow) + '% a year to ' + F.money(CX.carbonAt(o, x.yL), C) + ' in ' + x.yL : ' and stays at that price') : '') + '.' : ''
    ]);

    // What a season's days have in common, and what that makes the year's demand.
    var alike = (!L.dv ? 'Every day of a season is the same and reaches that season’s peak' : L.dm === 'week' ? 'Each day of the week has its own level, and every week of a season is the same' : 'Weekdays and weekends have their own levels, the same through a season') + '. Over the year, demand averages ' + R.pct(S.loadFactor) + ' of its peak.';
    var hi = Cl.seasons.filter(function(s){ return s.dem === 1; }), lo = Cl.seasons.filter(function(s){ return s.dem !== 1; });
    d.h('Demand');
    d.bullets([
      'Peak demand is ' + plain(F.mw(o.peak)) + ' MW in ' + o.start + (!many ? '.' : o.growth > 0 ? ' and grows by ' + typed(o.growth) + '% a year.' : o.growth < 0 ? ' and falls by ' + typed(-o.growth) + '% a year.' : ' and stays there.'),
      fileLoad ? 'Demand follows the hourly file supplied with the plan, with its highest hour set to the peak.' : 'Demand follows the ' + CX.PROFILES[CX.loadBase(L)].label + ' profile' + (Array.isArray(L.hrs) ? ', edited by hand' : '') + '. ' + alike,
      fileLoad || !hi.length ? '' : 'Demand is highest in ' + R.list(hi.map(function(s){ return inSeason(s.name); })) + '.' + (lo.length ? ' The peak' + (lo.length > 1 ? 's' : '') + ' in ' + R.list(lo.map(function(s){ return inSeason(s.name); })) + (lo.length > 1 ? ' are ' : ' is ') + R.list(lo.map(function(s){ return Math.round(s.dem * 100) + '%'; })) + ' of the ' + (hi[0].name.toLowerCase()) + ' one.' : ''),
      o.stress ? 'One still, overcast day at the peak stands for ' + CX.STRESS.days + ' days of ' + inSeason(S.peakSeason) + ', with a quarter of the usual sun and a tenth of the usual wind.' : '',
      o.shed ? 'Demand may be left unserved. Each MWh that is not delivered then counts as a cost of ' + sum(o.voll, C) + '.' : 'All demand must be served in every hour.'
    ]);

    var placed = x.vre.filter(function(e){ return CX.isLoc(e.prof) && CX.locFits(e.prof, o.climate); }), filed = x.vre.filter(function(e){ return CX.isCustom(e.prof); }), own = x.vre.filter(function(e){ return placed.indexOf(e) < 0 && filed.indexOf(e) < 0; });
    var firm = x.kind('firm'), learn = x.techs.filter(function(e){ return e.build && e.learn; }), lim = x.techs.filter(function(e){ return e.build && e.max > 0; }), units = x.techs.filter(function(e){ return e.build && e.unit > 0; });
    var cf = function(e){ return cfOf(x, e); }, down = learn.every(function(e){ return e.learn < 0; }), up = learn.every(function(e){ return e.learn > 0; });
    var rate = function(e, signs){ return (signs ? e.learn > 0 ? '+' : '−' : '') + typed(Math.abs(100 * e.learn)) + '% for ' + x.nm(e); };
    d.h(x.kind('store').length ? 'Generation and storage' : 'Generation');
    d.bullets([
      placed.length ? 'Output from ' + subj(R.list(placed.map(x.nm))) + ' follows the hourly weather of the place' + (placed.length > 1 ? 's' : '') + ' listed in {sec:Input Data} {ref:power}. Each season is represented by its average day' + (function(){
        var run = placed.filter(function(e){ return e.prof.dv; });
        return !run.length ? '' : run.length === placed.length ? '. Each day of the week then has its own weather' : ', or for ' + R.list(run.map(x.nm)) + ' by a run of seven days';
      })().replace(/^\. Each day of the week then has its own weather$/, ' of the week, taken from a run of seven days') + (many ? ', and every decision year sees the same weather.' : '.') : '',
      own.length ? 'Output from ' + subj(R.list(own.map(x.nm))) + ' follows ' + (/ or /.test(elems(x, own)) ? 'typical patterns of sun and wind' : 'a typical pattern of ' + elems(x, own)) + ' for this climate, scaled so that a year gives a capacity factor of ' + (own.length === 1 ? cf(own[0]) : R.list(own.map(function(e){ return cf(e) + ' for ' + x.nm(e); }))) + '.' + (own.some(function(e){ return e.prof && e.prof.dv; }) ? ' It changes from day to day through the week, as {sec:Input Data} lists.' : '') : '',
      filed.length ? 'Output from ' + R.list(filed.map(x.nm)) + ' follows the hourly file supplied with the plan.' : '',
      x.vre.length ? R.cap(x.sky(x.vre)) + ' output that is not needed can be curtailed, that is, left unused, at no cost.' : '',
      firm.length ? (x.vre.length ? 'Other plant' : 'Plant') + ' can run anywhere between zero and its availability in any hour, with no start-up cost and no minimum output.' : '',
      x.kind('store').length ? 'Storage loses energy equally on the way in and out, and carries its charge from one typical day to the next.' + (o.stress || x.res.sample === 'day2' ? ' The charge passes on whole, however many days of the year each typical day stands for. Over a year, storage can therefore give back more than ' + (x.gains ? 'it took in' : 'its efficiency implies') + ', which favours it in these results.' : '') : '',
      !(learn.length && many) ? '' : learn.length === 1 ? 'The capital cost of ' + x.nm(learn[0]) + (down ? ' falls' : ' rises') + ' by ' + typed(Math.abs(100 * learn[0].learn)) + '% a year.' : 'The capital cost of new plant ' + (down ? 'falls' : up ? 'rises' : 'changes') + ' every year, by ' + R.list(learn.map(function(e){ return rate(e, !down && !up); })) + '.',
      lim.length ? 'New plant may bring the total in service to no more than ' + R.list(lim.map(function(e){ return plain(F.mw(e.max)) + ' MW of ' + x.nm(e); })) + ', existing plant included.' : '',
      units.length ? R.list(units.map(function(e){ return x.nm(e) + R.verb(x.nm(e), ' is', ' are') + ' built in units of ' + plain(F.mw(e.unit)) + ' MW'; })) + '.' : ''
    ]);

    d.h('The system as a whole');
    d.bullets([
      'The grid is a single point. Every plant can serve every load, with no network limits or losses.',
      'Every hour is known in advance, so ' + (x.stores.length ? 'storage and plant are' : 'plant is') + ' used as well as ' + (x.stores.length ? 'they' : 'it') + ' could be.',
      'No reserve margin is held beyond what the typical days need.',
      old ? many && 'Existing plant leaves only on its own retirement date, never earlier to save cost.' : '',
      !o.netZero ? '' : x.nz === null ? 'No CO₂ may be emitted from ' + o.nzYear + '. That is after the last decision year, ' + x.yL + ', so it changes nothing in this plan.' : 'No plant that emits CO₂ may run from ' + o.nzYear + ' on.' + (x.nz > o.nzYear ? ' The rule takes effect in ' + x.nz + ', the first decision year it reaches.' : '')
    ]);
  }

  /* ── 4. Input Data ── */
  // A unit in a column's head stays whole, on a line of its own.
  function unit(name, u){ return name + '\n(' + u.replace(/ /g, '\u00a0') + ')'; }
  function inputs(d, x, R){
    var o = x.o, m = x.m, C = x.C, L = m.load, any = function(l, f){ return l.some(f); }, dash = '–', money = C || 'currency', mwIn = typed, tenth = function(v){ return typed(v) + '%'; };
    var old = x.techs.filter(function(e){ return e.exist > 0; }), nw = x.techs.filter(function(e){ return e.build; }), file = CX.isCustom(L) || any(x.techs, function(e){ return CX.isCustom(e.prof); });
    d.section('Input Data');
    d.p('The study rests on the inputs below. Entering them again in the planner' + (file ? ', with the hourly file that was supplied,' : '') + ' reproduces the results. Costs are in ' + (C ? C : 'the currency of the plan') + ' at ' + x.y0 + ' prices.');

    d.h('Demand and planning years');
    d.pairs([
      ['Peak demand in ' + o.start, mwIn(o.peak) + ' MW'], x.many ? ['Demand growth', tenth(o.growth) + ' a year'] : null, ['Climate', CX.CLIMATES[o.climate].label],
      ['Load profile', CX.isCustom(L) ? 'Hourly file' : CX.PROFILES[CX.loadBase(L)].label + (Array.isArray(L.hrs) ? ', edited' : '')],
      ['Demand within a week', CX.isCustom(L) ? 'As in the file' : !L.dv ? 'The same every day' : L.dm === 'week' ? R.list(CX.loadWeek(L).map(function(v, i){ return DAYS[i].slice(0, 3) + ' ' + tenth(100 * v); })) + ' of the profile' : 'Weekday ' + tenth(100 * CX.loadDays2(L)[0]) + ' and weekend day ' + tenth(100 * CX.loadDays2(L)[1]) + ' of the profile'],
      o.stress ? ['Still, overcast peak day', 'Included'] : null, o.end > o.start ? ['First and last year', o.start + ' to ' + o.end] : ['Year studied', String(o.start)], o.end > o.start ? ['Years between decisions', String(o.step)] : null
    ]);
    if(!CX.isCustom(L) && Array.isArray(L.hrs)){
      // A profile edited by hand is given hour by hour, or it could not be entered again.
      var hrs = CX.loadHours(L), quad = [0, 1, 2, 3];
      d.table('in-load', { caption: 'Load profile as edited, as a share of its highest level', cols: [].concat.apply([], quad.map(function(i){ return [{ head: 'Hour', left: !i }, { head: 'Load' }]; })), rows: [0, 1, 2, 3, 4, 5].map(function(q){ return [].concat.apply([], quad.map(function(i){ return [clock(q + 6 * i), tenth(100 * hrs[q + 6 * i])]; })); }) });
    }

    d.h('Policy and economics');
    d.pairs([
      o.rateMode === 'nominal' ? ['Discount rate, nominal', F.rate(o.nomRate) + '% a year'] : null, o.rateMode === 'nominal' ? ['Inflation', F.rate(o.inflation) + '% a year'] : null,
      ['Discount rate' + (o.rateMode === 'nominal' ? ', real' : ' (real)'), F.rate(o.rate) + '% a year'],
      ['Carbon price', o.carbon > 0 ? sum(o.carbon, C) + ' a tonne' + (x.many ? ' in ' + o.start + (o.carbonGrow > 0 ? ', rising ' + typed(o.carbonGrow) + '% a year' : '') : '') : 'None'],
      ['Year from which no CO₂ is emitted', o.netZero ? String(o.nzYear) : 'Not set'], ['Unserved demand', o.shed ? 'Allowed, at ' + sum(o.voll, C) + ' per MWh' : 'Not allowed']
    ]);

    var name = function(h){ return { head: h, left: true, w: '*' }; };
    if(old.length){
      var has = { av: any(old, function(e){ return e.kind === 'firm'; }), cf: any(old, function(e){ return e.kind !== 'firm' && e.kind !== 'store'; }), co: any(old, function(e){ return e.co2 > 0; }), st: any(old, function(e){ return e.kind === 'store'; }) };
      d.h('Plant in service today');
      d.table('in-old', { caption: 'Existing plant, its retirement and its yearly costs', cols: [name('Plant'), { head: 'Type', left: true }, { head: unit('Capacity', 'MW') }, { head: 'Retires' }, { head: unit('Fixed O&M', money + '/kW a year') }, { head: unit('Running cost', money + '/MWh') }]
          .concat(has.av || has.cf ? [{ head: has.av && has.cf ? 'Availability or\ncapacity factor' : has.av ? 'Availability' : 'Capacity\nfactor' }] : [], has.co ? [{ head: unit('CO₂', 't/MWh') }] : [], has.st ? [{ head: 'Storage\nhours' }, { head: 'Round-trip\nefficiency' }] : []),
        rows: old.map(function(e){ return [x.raw(e), CX.KIND_WORD[e.kind], mwIn(e.exist), e.retire ? String(e.retire) : dash, typed(e.fom), typed(e.vom)].concat(has.av || has.cf ? [perf(x, e)] : [], has.co ? [e.kind === 'store' ? dash : typed(e.co2 || 0)] : [], has.st ? [e.kind === 'store' ? typed(e.hours) : dash, e.kind === 'store' ? tenth(100 * e.rte) : dash] : []); }) });
    }
    if(nw.length){
      d.h('Technologies that can be built');
      d.p('{tab:in-cost} gives what each technology costs and {tab:in-perf} what it can do. Capital costs are for a plant built in ' + x.y0 + '.');
      d.table('in-cost', { caption: 'Cost of new plant', cols: [name('Technology'), { head: unit('Capital', money + '/kW') }].concat(x.many ? [{ head: 'Change\na year' }] : [], [{ head: unit('Fixed O&M', money + '/kW a year') }, { head: unit('Running cost', money + '/MWh') }, { head: unit('Life', 'years') }]),
        rows: nw.map(function(e){ return [x.raw(e), typed(e.capex)].concat(x.many ? [(e.learn > 0 ? '+' : '') + tenth(100 * (e.learn || 0))] : [], [typed(e.fom), typed(e.vom), String(e.life)]); }) });
      var h = { co: any(nw, function(e){ return e.co2 > 0; }), st: any(nw, function(e){ return e.kind === 'store'; }), fr: any(nw, function(e){ return e.from > x.y0; }), mx: any(nw, function(e){ return e.max > 0; }), un: any(nw, function(e){ return e.unit > 0; }) };
      var cols = [name('Technology'), { head: 'Availability or\ncapacity factor' }], pick = [function(e){ return x.raw(e); }, function(e){ return perf(x, e); }];
      var add = function(on, head, f){ if(on){ cols.push({ head: head }); pick.push(f); } };
      add(h.co, unit('CO₂', 't/MWh'), function(e){ return e.kind === 'store' ? dash : typed(e.co2 || 0); });
      add(h.st, 'Storage\nhours', function(e){ return e.kind === 'store' ? typed(e.hours) : dash; });
      add(h.st, 'Round-trip\nefficiency', function(e){ return e.kind === 'store' ? tenth(100 * e.rte) : dash; });
      add(h.fr, 'Earliest\nyear', function(e){ return e.from ? String(Math.max(e.from, x.y0)) : String(x.y0); });
      add(h.mx, unit('Most in service', 'MW'), function(e){ return e.max > 0 ? mwIn(e.max) : 'No limit'; });
      add(h.un, unit('Unit size', 'MW'), function(e){ return e.unit > 0 ? mwIn(e.unit) : 'Any'; });
      d.table('in-perf', { caption: 'Performance and limits of new plant', cols: cols, rows: nw.map(function(e){ return pick.map(function(f){ return f(e); }); }) });
    }
    var W = global.REW, sited = W ? x.techs.filter(function(e){ return CX.isLoc(e.prof) && CX.locFits(e.prof, o.climate); }) : [];
    if(sited.length){
      d.h('Where the ' + x.sky(sited) + ' data come from');
      d.p(subj(R.list(sited.map(x.nm))) + R.verb(sited.map(x.nm), ' follows', ' follow') + ' the recorded weather of the place' + (sited.length > 1 ? 's' : '') + ' in {tab:in-site}.' + sited.map(function(e){
        // How each farm is built, without which its output could not be worked out again.
        var l = W.read(e.prof.loc, e.kind), n = x.nm(e), week = e.prof.dv ? ' ' + 'Its weather is a run of seven days in a row.' : '';
        return ' ' + subj(n) + (e.kind === 'wind' ? R.verb(n, ' has its', ' have their') + ' hub at ' + typed(l.hub) + ' m, ' + R.verb(n, 'cuts', 'cut') + ' in at ' + typed(l.ci) + ' m/s, ' + R.verb(n, 'reaches', 'reach') + ' full output at ' + typed(l.vr) + ' m/s and ' + R.verb(n, 'cuts', 'cut') + ' out at ' + typed(l.co) + ' m/s.'
          : R.verb(n, ' has ', ' have ') + (l.trk === 'fix' ? 'fixed panels tilted ' + typed(W.tiltOf(l)) + '° towards the equator' : l.trk === '2ax' ? 'dual-axis tracking' : 'single-axis tracking') + ' and a DC:AC ratio of ' + typed(l.ilr) + '.') + week;
      }).join(''));
      d.table('in-site', { caption: 'Place and weather year behind each capacity factor', cols: [name('Technology'), { head: 'Place', w: '*', left: true }, { head: 'Coordinates', w: 'auto', left: true }, { head: 'Year', w: 30 }, { head: 'Capacity\nfactor', w: 44 }],
        rows: sited.map(function(e){ var l = W.read(e.prof.loc, e.kind), at = W.coordText(l.lat, l.lon).replace(/-/g, '−').replace(/ /g, '\u00a0'); return [x.raw(e), l.name || at, at, String(l.yr), perf(x, e)]; }), note: 'Hourly weather from NASA POWER {ref:power}.' });
    }
    var varied = x.vre.filter(function(e){ return e.prof && e.prof.dv && sited.indexOf(e) < 0 && !CX.isCustom(e.prof); });
    if(varied.length){
      d.h('Weather within a week');
      d.p('Output from ' + R.list(varied.map(x.nm)) + ' changes from day to day. Each day is given as a share of the usual output.');
      d.pairs(varied.map(function(e){ return [x.raw(e), R.list(CX.genWeek(e.prof, e.kind).map(function(v, i){ return DAYS[i].slice(0, 3) + ' ' + tenth(100 * v); }))]; }));
    }
  }
  function perf(x, e){ return e.kind === 'store' ? '–' : e.kind === 'firm' ? typed(100 * e.avail) + '%' : cfOf(x, e); }
  // A capacity factor: as typed where the climate's profile is scaled to it, to a tenth where a place's weather or a file gives it.
  function cfOf(x, e){ var by = CX.isCustom(e.prof) || CX.isLoc(e.prof) && CX.locFits(e.prof, x.o.climate); return by ? (100 * CX.avail(e, x.S).cf).toFixed(1) + '%' : typed(100 * e.cf) + '%'; }

  /* ── 5. Results ── */
  // A table by decision year, carried on in even parts where the plan has more than a page holds.
  function byYear(d, key, x, o){
    var long = o.rows.some(function(r){ return r[1].some(function(v){ return String(v).length > 6; }); }), parts = Math.ceil(x.K / (long ? 8 : 11)), size = Math.ceil(x.K / parts);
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
    d.p('The results start with ' + (x.built >= 0.5 ? 'what is built' : 'the plant in service') + ', because the rest follows from it: the energy each source gives, how the system runs hour by hour, and what it all costs.' +
      (many ? ' The yearly figures run from ' + x.y0 + ' to ' + o.end + (o.step > 1 ? ', and a year between two decisions takes the values of the decision before it.' : '.') : ''));
    d.metrics([
      { label: 'Present cost', value: F.big(T.npv, C), sub: x.y0 + ' prices, ' + F.rate(o.rate) + '% rate' }, { label: 'Levelised cost of energy', value: F.price(T.avgCost, C), sub: 'per MWh served' },
      { label: 'Generation without CO₂', value: R.pct(x.clean[L]), sub: !many ? 'in ' + x.yL : x.clean.every(function(v){ return R.pct(v) === R.pct(x.clean[0]); }) ? 'in every decision year' : 'in ' + x.yL + ', from ' + R.pct(x.clean[0]) + ' in ' + x.y0 }, { label: 'New capacity', value: N(x.built), sub: many ? 'built over the plan' : 'built in ' + x.y0 }]);

    /* What is built */
    d.h('Capacity');
    d.p('{fig:cap} shows the capacity in service ' + (many ? 'each year ' : '') + 'against peak demand' + (many && (x.built >= 0.5 || x.gone.length || x.worn.length) ? ', {tab:build} the steps and {tab:cap} the totals. ' : ', and {tab:cap} gives the figures. ') + (x.built < 0.5 ? 'All of it is existing plant.' : x.techs.some(function(e){ return e.exist > 0; }) ? 'Hatched areas are existing plant, and solid areas are what the plan adds.' : 'All of it is added by the plan.'));
    d.fig('cap', pics.cap, 'Capacity in service and peak demand' + (many ? ', by year' : ', ' + x.y0));
    var c0 = x.cap[0], cL = x.cap[L], big = R.argmax(x.builtBy);
    s = [];
    var level = function(a){ return a.every(function(v){ return x.mw(v) === x.mw(a[0]); }); }, way = R.shape(x.cap, 0.01), ratio = [c0 / T.peak[0], cL / T.peak[L]];
    var full = function(e){ return e.build && e.max > 0 && e.exist <= e.max && x.t(e).cap[L] >= e.max * 0.999 ? x.t(e).cap.findIndex(function(_, k){ return x.t(e).cap.slice(k).every(function(v){ return v >= e.max * 0.999; }); }) : -1; };
    if(!many) s.push('The system has ' + N(c0) + ' in service for a peak demand of ' + N(T.peak[0]) + '.');
    else if(level(x.cap) && level(T.peak)) s.push('Capacity stays at ' + N(c0) + (Math.abs(ratio[0] - 2) < 0.02 ? ', twice the peak demand of ' : ', against a peak demand of ') + N(T.peak[0]) + '.');
    else {
      s.push((x.mw(c0) === x.mw(cL) ? 'Capacity is ' + N(cL) + ' both in ' + x.y0 + ' and in ' + x.yL : 'Capacity ' + (cL > c0 ? 'grows' : 'falls') + ' from ' + N(c0) + ' in ' + x.y0 + ' to ' + N(cL) + ' in ' + x.yL) +
        (way.is === 'dip' ? ', after a low of ' + N(x.cap[way.at]) + ' in ' + P[way.at] : way.is === 'hump' ? ', after a high of ' + N(x.cap[way.at]) + ' in ' + P[way.at] : '') + ', while peak demand ' + (level(T.peak) ? 'stays at ' + N(T.peak[L]) : 'goes from ' + N(T.peak[0]) + ' to ' + N(T.peak[L])) + '.');
      if(ratio[1] > ratio[0] * 1.05){
        // Why more MW are needed for each MW of demand: the mix has turned to plant that runs fewer hours.
        var part = function(k){ return R.sum(x.vre, function(e){ return x.t(e).cap[k]; }) / x.cap[k]; }, cfs = x.vre.filter(function(e){ return x.t(e).cap[L] > EPS; }).map(function(e){ return CX.avail(e, x.S).cf; }), avs = x.kind('firm').filter(function(e){ return R.sum(x.t(e).cap) > EPS; }).map(function(e){ return e.avail; });
        s.push('The system ends with ' + ratio[1].toFixed(1) + ' MW in service for each MW of peak demand, against ' + ratio[0].toFixed(1) + ' at the start' + (part(L) > part(0) + 0.1 && cfs.length && avs.length && Math.max.apply(null, cfs) < Math.min.apply(null, avs) ? ', in part because ' + x.sky(x.vre.filter(function(e){ return x.t(e).cap[L] > EPS; })) + ' can give less energy for each MW than plant that can run at any hour.' : '.'));
      }
    }
    // A retirement date that falls between two decisions takes effect at the later one.
    var late = function(g){ return g.e.retire && g.e.retire < g.year && whole(g) ? ' ' + 'Its retirement date, ' + g.e.retire + ', falls between two decisions, so the plan keeps it until ' + g.year + '.' : ''; }, whole = function(g){ return g.mw >= x.t(g.e).exist[0] - EPS; };
    var told = [], hit = [], stepAt = -1, stepOf = [];
    if(x.built >= 0.5){
      var step = x.mix.map(function(q){ return { e: q.e, name: q.name, mw: x.t(q.e).built[big] }; }).filter(function(q){ return q.mw >= x.least; }).sort(function(a, b){ return b.mw - a.mw; }), leave = x.gone.filter(function(g){ return g.k === big; });
      var what = step.length === 1 ? N(step[0].mw) + ' of ' + step[0].name : N(x.builtBy[big]) + (step.length === 2 ? ': ' + N(step[0].mw) + ' of ' + step[0].name + ' and ' + N(step[1].mw) + ' of ' + step[1].name : step[0].mw < 0.5 * x.builtBy[big] ? ', led by ' + N(step[0].mw) + ' of ' + step[0].name + ' and ' + N(step[1].mw) + ' of ' + step[1].name : ', ' + R.part(step[0].mw / x.builtBy[big]) + ' of it ' + step[0].name);
      if(!many) s.push('Of this, ' + (step.length === 1 ? N(step[0].mw) + ' is new, all of it ' + step[0].name : what.replace(/^([\d,.]+\u00a0?\s?MW)/, '$1 is new')) + '.');
      else {
        var filled = full(step[0].e) === big && x.t(step[0].e).cap[big] - step[0].mw < step[0].e.max * 0.999 ? step[0].e : null;
        if(leave.length === 1 && x.gone.length === 1){ told = leave; s.push('The largest step is in ' + P[big] + ', the year the ' + N(leave[0].mw) + ' of ' + subj(leave[0].name) + ' leaves service.' + late(leave[0]) + ' The plan then adds ' + what + '.'); }
        else s.push('The largest step is in ' + P[big] + ', when the plan adds ' + what + '.');
        stepAt = s.length; stepOf = step.slice(0, step.length === 2 || step[0].mw < 0.5 * x.builtBy[big] ? 2 : 1).map(function(q){ return q.name; });
        if(filled){
          hit.push(filled);
          var after = x.mix.map(function(q){ return { name: q.name, mw: R.sum(x.t(q.e).built.slice(big + 1)) }; }).filter(function(q){ return q.mw >= x.least; }).sort(function(a, b){ return b.mw - a.mw; }), rest = R.sum(after, function(q){ return q.mw; });
          s.push('That brings ' + step[0].name + ' to its limit of ' + plain(F.mw(filled.max)) + ' MW' + (big === L || !after.length ? '.' : ', so what is added afterwards is ' + (after.length === 1 ? 'all ' + after[0].name : after.length === 2 ? after[0].name + ' and ' + after[1].name : 'mostly ' + after[0].name + ((after[0].mw < 0.7 * rest) ? ' and ' + after[1].name : '')) + '.'));
        }
      }
    }
    var gone = x.gone.filter(function(g){ return told.indexOf(g) < 0; });
    if(gone.length > 1 && gone.every(whole)) s.push(R.cap(R.count(gone.length)) + ' existing plants leave service: ' + R.list(gone.map(function(g){ return N(g.mw) + ' of ' + g.name + ' in ' + g.year; })) + '.');
    else gone.forEach(function(g){ s.push(subj(g.name) + (whole(g) ? R.verb(g.name, ' leaves', ' leave') + ' service in ' + g.year + R.verb(g.name, ' and takes ', ' and take ') + N(g.mw) + R.verb(g.name, ' with it', ' with them') : R.verb(g.name, ' loses ', ' lose ') + N(g.mw) + ' in ' + g.year) + '.' + late(g)); });
    var same = null;   // the plant the sentence before is about, when it tells of units replaced within a larger step
    x.worn.forEach(function(w){
      var b = x.t(w.e).built[w.k], part = w.renewed >= x.least && b > w.mw + x.least;
      if(part && same && same.name === w.name){
        s[s.length - 1] = s[s.length - 1].slice(0, -1) + (same.n++ ? ' and ' : ', as does ') + N(w.mw) + ' of the ' + N(b) + ' added in ' + w.year + '.';
        return;
      }
      same = part ? { name: w.name, n: 0 } : null;
      s.push(part ? (s.length === stepAt && w.k === big && stepOf.indexOf(w.name) >= 0 ? 'Of that ' + w.name : 'Of the ' + N(b) + ' of ' + w.name + ' added in ' + w.year) + ', ' + N(w.mw) + ' replaces units built earlier in the plan that have reached the end of their life.'
        : 'In ' + w.year + ', ' + N(w.mw) + ' of ' + w.name + ' built earlier in the plan reaches the end of its life' + (w.renewed >= w.mw - x.least ? ' and is replaced.' : w.renewed >= x.least ? ', and ' + N(w.renewed) + ' of it is replaced.' : ' and is not replaced.'));
    });
    x.techs.forEach(function(e){
      var from = full(e);
      if(from < 0 || hit.indexOf(e) >= 0) return;
      s.push(subj(x.nm(e)) + R.verb(x.nm(e), ' reaches', ' reach') + ' the limit of ' + plain(F.mw(e.max)) + ' MW' + (many ? ' in ' + P[from] + (from < L ? R.verb(x.nm(e), ' and stays', ' and stay') + ' there' : '') : '') + '.');
    });
    d.p(s);
    var rows = [], seen = function(e, f){ return x.t(e)[f].some(function(v){ return v >= x.least; }); }, note = x.stores.length ? 'Storage is counted at its power rating.' : '';
    if(!many){
      d.table('cap', { caption: 'Capacity in ' + x.y0 + ' (MW)', cols: [{ head: 'Technology', left: true }, { head: 'In service\nbefore' }, { head: 'Added' }, { head: 'In service' }], total: 1, note: note,
        rows: x.techs.filter(function(e){ return seen(e, 'cap'); }).map(function(e){ var t = x.t(e); return [x.raw(e), x.mw(t.cap[0] - t.built[0]), x.mw(t.built[0]), x.mw(t.cap[0])]; }).concat([['Total', x.mw(c0 - x.builtBy[0]), x.mw(x.builtBy[0]), x.mw(c0)]]) });
    } else {
      x.techs.forEach(function(e){ if(seen(e, 'built')) rows.push([x.raw(e), all(x.t(e).built, x.mw)]); });
      x.techs.forEach(function(e){ if(seen(e, 'retired')) rows.push([x.raw(e) + ', retired', x.t(e).retired.map(function(v){ return x.mw(-v); })]); });
      if(rows.length) byYear(d, 'build', x, { caption: 'Capacity ' + (x.built < 0.5 ? 'retired' : x.gone.length || x.worn.length ? 'added and retired' : 'added') + inYears + ' (MW)', head: 'Technology', rows: rows });
      byYear(d, 'cap', x, { caption: 'Capacity in service' + inYears + ' (MW)', head: 'Technology', total: 2, note: note,
        rows: x.techs.filter(function(e){ return seen(e, 'cap'); }).map(function(e){ return [x.raw(e), all(x.t(e).cap, x.mw)]; }).concat([['Total', all(x.cap, x.mw)], ['Peak demand', all(T.peak, x.mw)]]) });
    }

    /* The energy it gives */
    var r0 = x.rank(0), rL = x.rank(L), h0 = x.head(0), hL = x.head(L), G = function(v){ return x.gwh(v) + ' GWh'; }, pc = function(g, k){ return R.pct(x.share(g, k)); };
    s = [];
    d.h('Energy');
    var lead = 'Capacity says what a system could do, and energy what it does. ';
    if(pics.energy){
      d.p(lead + '{fig:energy} shows how much each source gives in a year, with demand as the dashed line, and {tab:energy} gives the figures.' + (hasStore ? ' Where the areas rise above that line, the difference is energy taken in by storage to be given back later.' : ''));
      d.fig('energy', pics.energy, 'Energy by source and demand, by year');
    } else lead = [lead + '{tab:energy} shows how much each source gives in the year.'];
    if(r0.length){
      var only = r0.length === 1 && rL.length === 1 && r0[0] === rL[0], heads, turns = [];
      if(only) s.push(R.cap(r0[0].subj) + r0[0].vb(' gives', ' give') + ' all of the generation' + (many ? x.gwh(r0[0].gen[0]) === x.gwh(r0[0].gen[L]) ? ', ' + G(r0[0].gen[0]) + ' in every decision year.' : ', from ' + G(r0[0].gen[0]) + ' in ' + x.y0 + ' to ' + G(r0[0].gen[L]) + ' in ' + x.yL + '.' : ', ' + G(r0[0].gen[0]) + '.'));
      else {
        s.push('The largest source' + (h0.many ? 's' : '') + (many ? ' in ' + x.y0 : '') + (h0.many ? ' are ' : ' is ') + h0.name + ', with ' + G(h0.gen[0]) + ', ' + (x.share(h0, 0) > 0.9995 ? 'all of the generation.' : pc(h0, 0) + ' of generation.'));
        heads = P.map(function(_, k){ return x.head(k); });
        // Two that lead side by side are no new leader: the shares that follow tell it.
        var now = h0;
        heads.forEach(function(g){ if(!g || g.pool || g.name === now.name) return; if(x.within(g, now)){ now = g; return; } turns.push(g.name + ' in ' + P[heads.indexOf(g)]); now = g; });
        if(turns.length) s.push('The lead passes to ' + turns.map(function(q, i){ return (i ? i === turns.length - 1 ? ' and to ' : ', to ' : '') + q; }).join('') + '.');
        else if(many && heads.every(function(g){ return g && g.name === h0.name; })) s.push(h0.many ? 'They stay the largest in every decision year.' : 'It stays the largest in every decision year.');
        if(many) s.push((turns.length && / in \d+$/.exec(turns[turns.length - 1])[0] === ' in ' + x.yL ? 'That year, ' : 'By ' + x.yL + ', ') + (rL.length > 1 ? pc(rL[0], L) + ' of generation comes from ' + rL[0].name + ' and ' + pc(rL[1], L) + ' from ' + rL[1].name + (heads[L] && heads[L].pool && x.within(rL[0], heads[L]) && x.within(rL[1], heads[L]) ? ', close enough that either could lead at the same cost' : '') : 'all of it comes from ' + rL[0].name) + '.');
        else if(r0[1] && !h0.pool) s.push('It is followed by ' + r0[1].name + ', at ' + pc(r0[1], 0) + '.');
      }
      var rest = [];
      if(many) x.srcs.forEach(function(g){
        if(!(g.gen[L] < 1 && R.sum(g.gen) > 1)) return;
        var from = g.gen.findIndex(function(_, k){ return g.gen.slice(k).every(function(v){ return v < 1; }); }), left = R.sum(g.es, function(e){ return x.t(e).cap[L]; }), on = from === L ? ' in ' + P[from] : ' from ' + P[from] + ' on';
        if(!(x.share(g, 0) > 0.05 || left >= x.least)) return;
        if(left < x.least) return void s.push(R.cap(g.subj) + g.vb(' gives', ' give') + ' nothing' + on + '.');
        // Plants that fall idle in the same year for the same reason share a sentence.
        var end = on + (g.es.every(function(e){ return x.barred(e, from); }) ? ', as no CO₂ may be emitted.' : '.'), q = rest.filter(function(v){ return v.end === end; })[0], what = N(left) + ' of ' + g.name;
        if(q) q.what.push(what); else rest.push({ end: end, what: [what] });
      });
      rest.forEach(function(q){ s.push('The ' + R.list(q.what) + ' still in service ' + (q.what.length > 1 ? 'give' : 'gives') + ' nothing' + q.end); });
      x.idle.forEach(function(e){
        // What runs instead costs less an hour, and nothing goes unserved: then that is why.
        var dear = !x.short && e.kind === 'firm' && P.every(function(_, k){ return x.kind('firm').every(function(q){ return q === e || x.t(q).gen[k] < 1 || CX.runCost(q, o, P[k]) < CX.runCost(e, o, P[k]); }); });
        s.push('The ' + N(x.t(e).cap[L]) + ' of ' + x.nm(e) + ' in service gives nothing' + (many ? ' in any decision year' : '') + (dear ? ', as cheaper plant meets all of the demand.' : '.'));
      });
    }
    if(many) x.srcs.forEach(function(p){ x.srcs.forEach(function(q){
      // Two plants that swap places in running cost as the price of CO₂ rises, and the output that moves with it.
      if(p === q || !(o.carbonGrow > 0 && o.carbon > 0) || p.es[0].kind !== 'firm' || q.es[0].kind !== 'firm') return;
      var mc = function(g, k){ return CX.runCost(g.es[0], o, P[k]); };
      for(var k = 1; k <= L; k++) if(mc(p, k - 1) < mc(q, k - 1) && mc(p, k) > mc(q, k) && p.gen[k] < 0.5 * p.gen[k - 1] && q.gen[k] > q.gen[k - 1] && x.share(p, k - 1) > 0.05 && R.sum(p.es, function(e){ return x.t(e).cap[k]; }) > EPS)
        s.push('As the price of CO₂ rises, ' + q.subj + q.vb(' becomes', ' become') + ' cheaper to run than ' + p.name + ' and ' + q.vb('takes', 'take') + ' over ' + (q.gen[k] - q.gen[k - 1] > 0.5 * (p.gen[k - 1] - p.gen[k]) ? 'most' : 'part') + ' of its output by ' + P[k] + '.');
    }); });
    if(many) x.srcs.forEach(function(g){
      if(g === r0[0] || g === rL[0] || g === rL[1] || !(x.share(g, L) >= 0.05 && g.gen[0] > 1)) return;
      var times = g.gen[L] / g.gen[0];
      if(times > 10) s.push(R.cap(g.subj) + g.vb(' gives', ' give') + ' almost nothing in ' + x.y0 + ' and ' + pc(g, L) + ' of generation by ' + x.yL + '.');
      else if(times >= 1.9) s.push(R.cap(g.subj) + g.vb(' gives ', ' give ') + (times < 2.1 ? 'about twice' : 'about ' + R.count(Math.round(times)) + ' times') + ' as much in ' + x.yL + ' as in ' + x.y0 + '.');
    });
    if(x.short){ var ks = R.argmax(T.shedEnergy), few = T.shedEnergy[ks] / T.energy[ks]; s.push('The demand left unserved is ' + (many ? 'largest in ' + P[ks] + ', at ' : '') + lostGwh(T.shedEnergy[ks]) + ' GWh, ' + sharePct(few) + ' of ' + (many ? 'that year’s demand.' : 'the demand.')); }
    d.p(pics.energy ? s : lead.concat(s));
    var free = 0, pair = x.sky(x.vre) === 'solar and wind' ? 'solar and wind' : 'two ' + x.sky(x.vre) + ' plants';
    x.srcs.forEach(function(a){ x.srcs.forEach(function(b){ if(a !== b) P.forEach(function(_, k){ var v = x.swing(a, b, k); if(v > 0.01 * T.gen[k] && v > free) free = v; }); }); });
    var energyNote = [free ? 'Where ' + pair + ' are curtailed in the same hour, it makes no difference to the cost which of them is cut. Their separate figures could therefore differ by up to ' + G(free) + '.' : '',
      x.gains ? 'Storage carries its charge from one typical day to the next, and those days stand for different numbers of days in the year. The yearly totals can therefore show more energy given back than taken in.' : ''].filter(Boolean).join(' ');
    if(!many){
      rows = x.techs.filter(function(e){ return x.t(e).gen[0] > 1; }).map(function(e){ return [x.raw(e) + (e.kind === 'store' ? ' (discharge)' : ''), x.gwh(x.t(e).gen[0]), e.kind === 'store' ? '–' : R.pct(x.t(e).gen[0] / T.gen[0])]; });
      x.stores.forEach(function(e){ if(x.t(e).charge[0] > 1) rows.push([x.raw(e) + ' (charge)', x.gwh(-x.t(e).charge[0]), '–']); });
      if(x.short) rows.push(['Demand left unserved', lostGwh(T.shedEnergy[0]), '–']);
      d.table('energy', { caption: 'Energy by source in ' + x.y0, cols: [{ head: 'Source', left: true }, { head: unit('Energy', 'GWh') }, { head: 'Share of\ngeneration' }], total: 1, note: energyNote, rows: rows.concat([['Demand', x.gwh(T.energy[0]), '–']]) });
    } else {
      rows = x.techs.filter(function(e){ return x.t(e).gen.some(function(v){ return v > 1; }); }).map(function(e){ return [x.raw(e) + (e.kind === 'store' ? ' (discharge)' : ''), all(x.t(e).gen, x.gwh)]; });
      x.stores.forEach(function(e){ if(R.sum(x.t(e).charge) > 1) rows.push([x.raw(e) + ' (charge)', x.t(e).charge.map(function(v){ return x.gwh(-v); })]); });
      if(x.short) rows.push(['Demand left unserved', all(T.shedEnergy, lostGwh)]);
      byYear(d, 'energy', x, { caption: 'Energy by source' + inYears + ' (GWh a year)', head: 'Source', rows: rows.concat([['Demand', all(T.energy, x.gwh)]]), total: 1, note: energyNote });
    }

    /* The typical days */
    var early = x.stores.some(function(e){ return x.t(e).gen[0] > 1; }), sign = ' Storage is above zero when it gives energy and below when it takes energy in.';
    d.h('Typical days');
    d.p('The yearly totals rest on what happens hour by hour. {fig:day0} shows the typical days of ' + x.y0 + ', with the plant that is cheapest to run at the bottom and demand as the dashed line.' + (early ? sign : ''));
    var last = o.stress && res.sample === 'week' ? '. The last block is the still, overcast day' : '';
    d.fig('day0', pics.day0, 'Supply and demand over the typical days of ' + x.y0 + last);
    daySays(x, 0, R, false).forEach(function(q){ if(q.length) d.p(q); });
    if(pics.dayL){
      // How far the mix has moved: a system that only grows keeps the look of its days.
      var moved = 0.5 * R.sum(x.srcs, function(g){ return Math.abs(x.share(g, L) - x.share(g, 0)); });
      d.p((moved > 0.2 ? 'By ' + x.yL + ' the same days look very different, as {fig:dayL} shows.' : '{fig:dayL} shows the same days in ' + x.yL + '.') + (hasStore && !early ? sign : ''));
      d.fig('dayL', pics.dayL, 'Supply and demand over the typical days of ' + x.yL + last);
      daySays(x, L, R, true).forEach(function(q){ if(q.length) d.p(q); });
    } else if(many) d.p('The plant and the demand are the same in ' + x.yL + ', so its typical days are much the same.');

    /* What it costs */
    d.h('Cost');
    d.p('{fig:cost} turns the plan into money. ' + (many ? 'The stacked areas are what each year costs' : 'The bar is what the year costs') + ' at ' + x.y0 + ' prices' + (many ? ', before discounting, and the line' : ', and the marker') + ' is that cost divided by the energy served, the levelised cost of the year. {tab:cost} gives the parts.');
    d.fig('cost', pics.cost, 'Cost and levelised cost' + (many ? ', by year' : ', ' + x.y0));
    s = [];
    var ct = function(k){ return x.parts.slice().sort(function(a, b){ return b.a[k] - a.a[k]; })[0]; }, p0 = ct(0), pL = ct(L), f0 = R.pct(p0.a[0] / T.cost[0]), fL = R.pct(pL.a[L] / T.cost[L]), pr = function(k){ return F.price(x.lcoe[k], C); };
    if(many){
      var dC = T.cost[L] / T.cost[0] - 1, dE = T.served[L] / T.served[0] - 1, dU = x.lcoe[L] / x.lcoe[0] - 1, uv = R.shape(x.lcoe, 0.01), jump = leap(x), P0 = function(v){ return R.pct(Math.abs(v)); };
      // How far something has grown: a percentage up to about double, then in times.
      var swell = function(v){ var m = 1 + v; return m < 1.95 ? 'rises by ' + P0(v) : m < 2.05 ? 'about doubles' : m < 3 ? 'more than doubles' : 'grows more than ' + (R.count(Math.floor(m)) + 'fold').replace(/^(\d+)fold$/, '$1-fold'); };
      var span = 'from ' + mny(T.cost[0], C) + ' in ' + x.y0 + ' to ' + mny(T.cost[L], C) + ' in ' + x.yL, goes = dC > 0 ? swell(dC) : 'falls by ' + P0(dC), flatC = Math.abs(dC) < 0.005, flatE = Math.abs(dE) < 0.005, flatU = uv.is === 'flat' && Math.abs(dU) < 0.02;
      var turn = uv.is === 'dip' ? ', after a low of ' + pr(uv.at) + ' in ' + P[uv.at] : uv.is === 'hump' ? ', after a high of ' + pr(uv.at) + ' in ' + P[uv.at] : '', each = pr(L) + ' against ' + pr(0) + turn;
      if(x.heavy) s.push('A year costs ' + mny(T.cost[0], C) + ' in ' + x.y0 + ' and ' + mny(T.cost[L], C) + ' in ' + x.yL + '. ' + (function(a, b){ return a > 0.5 && b > 0.5 ? 'Most of it is' : a > 0.005 && b > 0.005 ? 'Part of it is' : a > b ? 'Of the ' + x.y0 + ' figure, ' + R.pct(a) + ' is' : b > 0.005 ? 'Of the ' + x.yL + ' figure, ' + R.pct(b) + ' is' : 'In between, part of it is'; })(T.shedCost[0] / T.cost[0], T.shedCost[L] / T.cost[L]) + ' not money spent: each MWh left unserved is counted at ' + sum(o.voll, C) + ', the value the study places on it.');
      else if(flatC) s.push('A year costs ' + mny(T.cost[0], C) + ', the same in ' + x.yL + ' as in ' + x.y0 + '.', flatU ? 'Each MWh served costs ' + (x.lcoe.every(function(v){ return F.price(v) === F.price(x.lcoe[0]); }) ? pr(0) : 'close to ' + pr(L)) + ' throughout.' : 'Each MWh served costs ' + (dU > 0 ? 'more' : 'less') + ': ' + each + '.');
      else if(flatU) s.push('The yearly cost ' + goes + ', ' + span + ', in step with demand. Each MWh served costs close to ' + pr(L) + ' throughout.');
      else if(flatE) s.push('The yearly cost ' + goes + ', ' + span + ', while demand stays the same. Each MWh served therefore costs ' + (dU > 0 ? 'more' : 'less') + ': ' + each + '.');
      else if(dC > 0 && dE > 0 && dU > 0) s.push('The yearly cost ' + goes + ', ' + span + '.', 'Part of that is growth, as demand ' + (dE < 0.95 ? 'is ' + P0(dE) + ' higher' : swell(dE)) + '. The rest is dearer energy: each MWh served costs ' + P0(dU) + ' more, ' + each + '.');
      else if(dC > 0 && dE > 0) s.push('The yearly cost ' + goes + ', ' + span + ', but demand ' + swell(dE) + ', so each MWh served costs less: ' + each + '.');
      else if(dC > 0) s.push('The yearly cost ' + goes + ', ' + span + ', while demand falls by ' + P0(dE) + ', so each MWh served costs ' + P0(dU) + ' more: ' + each + '.');
      else s.push('The yearly cost ' + goes + ', ' + span + ', while demand ' + (dE > 0 ? 'rises' : 'falls') + ' by ' + P0(dE) + ', so each MWh served costs ' + (dU > 0 ? 'more' : 'less') + ': ' + each + '.');
      if(!x.heavy && jump && jump.most && (uv.is === 'up' || uv.is === 'down')) s.push('Most of that ' + (jump.up ? 'rise' : 'fall') + ' in the cost of a MWh comes in ' + P[jump.k] + (jump.left.length === 1 ? ', the year ' + subj(jump.left[0].name) + R.verb(jump.left[0].name, ' leaves', ' leave') + ' service' : '') + ', when it goes from ' + pr(jump.k - 1) + ' to ' + pr(jump.k) + '.');
      d.p(s); s = [];
      var sp = function(p, k){ var v = R.pct(p.a[k] / T.cost[k]); return /^0(\.0+)?%$/.test(v) ? 'nothing' : v; }, always = P.every(function(_, k){ return ct(k) === p0; });
      if(p0 === pL) s.push(f0 === fL ? R.cap(p0.name) + p0.be + ' the largest part ' + (always ? 'throughout' : 'both at the start and at the end') + ', at ' + f0 + '.'
        : R.cap(p0.name) + p0.be + ' the largest part ' + (always ? 'throughout' : 'both at the start and at the end') + ', and ' + (p0.be === ' are' ? (pL.a[L] / T.cost[L] > p0.a[0] / T.cost[0] ? 'grow' : 'shrink') : (pL.a[L] / T.cost[L] > p0.a[0] / T.cost[0] ? 'grows' : 'shrinks')) + ' from ' + f0 + ' of the yearly cost to ' + fL + '.');
      else if(p0.a === T.shedCost && sp(p0, L) === 'nothing') s.push('By ' + x.yL + ' no demand is left unserved, and ' + pL.name + (pL.be === ' are' ? ' have' : ' has') + ' risen from ' + sp(pL, 0) + ' to ' + fL + ' of the yearly cost.');
      else s.push('What the money pays for changes too. ' + R.cap(p0.name) + (p0.a[L] / T.cost[L] < p0.a[0] / T.cost[0] ? (p0.be === ' are' ? ' fall' : ' falls') : (p0.be === ' are' ? ' go' : ' goes')) + ' from ' + f0 + ' of the yearly cost in ' + x.y0 + ' to ' + sp(p0, L) + ' in ' + x.yL + ', while ' + pL.name + (pL.be === ' are' ? ' rise' : ' rises') + ' from ' + sp(pL, 0) + ' to ' + fL + '.');
    } else s.push('The year costs ' + mny(T.cost[0], C) + ', or ' + pr(0) + ' for each MWh served.', R.cap(p0.name) + p0.be + ' the largest part, at ' + f0 + '.');
    if(x.lost > 0.005 * T.npv && !(x.heavy && many)) s.push('These figures count each MWh left unserved at the value the study places on it, ' + sum(o.voll, C) + '.');
    d.p(s);
    var parts = [['Capital (annuities)', T.capex], ['Fixed O&M', T.fom], ['Fuel and running', T.vom], ['Carbon', T.co2cost], ['Value of unserved demand', T.shedCost]].filter(function(r){ return r[1].some(function(v){ return v > 0.5; }); }), dec = Math.max.apply(null, T.cost) >= 1e10 ? 0 : 1, M = function(v){ return R.group(v / 1e6, dec); };
    if(!many) d.table('cost', { caption: 'Cost of ' + x.y0, cols: [{ head: 'Cost', left: true }, { head: unit('Amount', (C ? C + ' ' : '') + 'million') }, { head: 'Share' }], total: 1, rows: parts.map(function(r){ return [r[0], M(r[1][0]), R.pct(r[1][0] / T.cost[0])]; }).concat([['Total', M(T.cost[0]), '100%']]) });
    else byYear(d, 'cost', x, { caption: 'Cost of each decision year (' + (C ? C + ' ' : '') + 'million a year, ' + x.y0 + ' prices)', head: 'Cost', total: 1, rows: parts.map(function(r){ return [r[0], all(r[1], M)]; }).concat([['Total', all(T.cost, M)]]),
      note: 'Before discounting. The present cost multiplies each total by the discount factor in {tab:years} and adds them up.' });

    /* The years side by side */
    d.h(many ? 'The decision years side by side' : 'The year in figures');
    s = [];
    var low = R.argmin(T.emis), q = tonnes(T.emis), end = q.n(T.emis[L]), firmOnly = !x.stores.length, firm = P.map(function(_, k){ return x.able(k); }), held = firm[L], what = firmOnly ? 'firm plant' : 'storage and firm plant', zero = T.emis.findIndex(function(v){ return v < 0.5; });
    if(T.emis.every(function(v){ return v < 0.5; })) s.push('No CO₂ is emitted' + (many ? ' in any decision year.' : '.'));
    else if(many && T.emis.every(function(v){ return q.n(v) === end; })) s.push('Emissions of CO₂ are ' + end + q.unit + ' in every decision year.');
    else if(!many) s.push('Emissions of CO₂ come to ' + q.n(T.emis[0]) + q.unit + '.');
    else if(q.n(T.emis[0]) === end) s.push('Emissions of CO₂ are ' + end + q.unit + ' both in ' + x.y0 + ' and in ' + x.yL + '.');
    else if(end === 'zero') s.push('Emissions of CO₂ fall from ' + q.n(T.emis[0]) + q.unit + ' in ' + x.y0 + ' to zero in ' + P[zero] + '.');
    else s.push('Emissions of CO₂ ' + (T.emis[L] < T.emis[0] ? 'fall' : 'rise') + ' from ' + q.n(T.emis[0]) + ' to ' + end + q.unit + ' between ' + x.y0 + ' and ' + x.yL + (low > 0 && low < L && T.emis[L] > T.emis[low] * 1.05 ? ', with the lowest year in ' + P[low] + ', at ' + q.n(T.emis[low]) + q.unit : '') + '.');
    var co2 = s; s = [];
    // The hour of highest demand in the last year: what the sky gives then, and what goes unserved.
    var tp = peakHour(x, L).t, up = x.vre.filter(function(e){ return x.t(e).p[L][tp] > 0.01 * T.peak[L]; }), unmet = res.shed[L][tp], short = T.peak[L] - held, inL = many ? ' in ' + x.yL : '';
    var span1 = x.stores.filter(function(e){ return x.t(e).cap[L] > EPS; }).map(function(e){ return e.hours; }).sort(function(a, b){ return a - b; }), lasts = !span1.length ? '' : ': ' + (span1[0] === span1[span1.length - 1] ? typed(span1[0]) : typed(span1[0]) + ' to ' + typed(span1[span1.length - 1])) + ' hours at full power';
    var able = firmOnly ? 'Plant that can run whenever it is needed' : x.kind('firm').some(function(e){ return x.t(e).cap[L] > EPS && !x.barred(e, L); }) ? 'Plant that can run whenever it is needed, together with storage,' : 'Storage';
    s.push(able + ' can give ' + N(held) + inL + (x.kind('firm').some(function(e){ return x.t(e).cap[L] > EPS && !x.barred(e, L) && e.avail < 1; }) ? ' once outages are allowed for' : '') + ', as {tab:years} shows.');
    if(held < T.peak[L] * 0.999) s.push('The peak is ' + N(short) + ' higher' + (up.length && unmet < x.least ? ', so the plan depends on ' + theSky(x, up) + ' for ' + R.part(short / T.peak[L]).replace('just over a', 'a little over a') + ' of it.' : unmet > 0.5 && Math.abs(unmet - short) < Math.max(1, 0.02 * short) ? ', and that gap is what goes unserved in the hour of highest demand.' : '.'));
    else s.push('That is enough to cover the peak of ' + N(T.peak[L]) + (x.vre.length ? ' without any ' + elems(x) : '') + (firmOnly ? '.' : ', for as long as the storage lasts' + lasts + '.'));
    d.p(s, co2);
    var kt = function(v){ return v < 0.5 ? '0' : R.group(v / 1000, Math.max.apply(null, T.emis) < 1e6 ? 1 : 0); }, line = function(name, a, f){ return [name, a.map(function(v){ return f(v); })]; };
    rows = [many ? line('Years represented', res.years, String) : null, line('Peak demand (MW)', T.peak, x.mw), line('Demand (GWh)', T.energy, x.gwh), x.short ? line('Demand left unserved (GWh)', T.shedEnergy, lostGwh) : null, line('Capacity in service (MW)', x.cap, x.mw),
      line(R.cap(what) + ' (MW)', firm, x.mw), x.spilt.length ? line(R.cap(x.sky(x.spilt)) + ' curtailed (GWh)', T.curtail, x.gwh) : null, line('Generation without CO₂', x.clean, function(v){ return R.pct(v); }),
      line('CO₂ emitted (thousand tonnes)', T.emis, kt), line('Levelised cost of the year (' + (C ? C + '/MWh' : 'per MWh') + ')', x.lcoe, function(v){ return F.price(v); }), many || res.years[0] > 1 ? line('Discount factor', res.disc, function(v){ return v.toFixed(3); }) : null].filter(Boolean);
    if(many) byYear(d, 'years', x, { caption: 'Main results of each decision year', head: 'Result', rows: rows, note: 'Firm plant is what can run whenever it is needed, counted at its available capacity' + (x.nz !== null && x.techs.some(function(e){ return x.barred(e, L) && x.t(e).cap[L] > EPS; }) ? ' and left out once its CO₂ rules it out' : '') + (firmOnly ? '' : ', and storage is counted at its power rating') + '. The discount factor covers every year the decision year stands for.' });
    else d.table('years', { caption: 'Main results of ' + x.y0, cols: [{ head: 'Result', left: true }, { head: String(x.y0) }], rows: rows.map(function(r){ return [r[0], r[1][0]]; }), note: 'Firm plant is what can run whenever it is needed, counted at its available capacity' + (x.nz !== null && x.techs.some(function(e){ return x.barred(e, L) && x.t(e).cap[L] > EPS; }) ? ' and left out once its CO₂ rules it out' : '') + (firmOnly ? '.' : ', and storage is counted at its power rating.') });
  }

  /* What a decision year's typical days show, told as one day: the day of
     highest demand, from midday to the evening where storage links the two, and
     from its hardest hour where nothing does. Then the still day, and what goes
     unused. later: the figure is the second of the two. */
  function daySays(x, k, R, later){
    var res = x.res, load = res.load[k], peak = peakHour(x, k), t = peak.t, s = [], N = function(v){ return x.mw(v) + ' MW'; };
    var bl = blockOf(res, t), d0 = bl.from + 24 * Math.floor((t - bl.from) / 24), at = when(res, t), tied = peak.days > 1 && !bl.stress, hour = function(h){ return clock((h - d0) % 24); };
    var from = function(a){ return R.list(a.map(function(q){ return 'from ' + q; })); };
    // Who meets the demand of hour h: the two largest with their figures, the rest by name. Where some goes unserved, every figure, so that they add up.
    var who = function(h){
      var on = x.techs.map(function(e){ return { name: x.nm(e), v: x.t(e).p[k][h] }; }).filter(function(q){ return q.v >= x.least; }).sort(function(a, b){ return b.v - a.v; });
      var unmet = res.shed[k][h] >= x.least ? res.shed[k][h] : 0, gives = function(n, v, it){ return subj(n) + R.verb(n, ' supplies ', ' supply ') + N(v) + (it || ''); };
      if(!on.length) return 'None of it is served.';
      if(unmet) return gives(on[0].name, on[0].v, ' of that') + (on.length > 1 ? on.slice(1).map(function(q){ return ', ' + q.name + ' ' + N(q.v); }).join('') : '') + ', and the other ' + N(unmet) + ' is left unserved.';
      if(on.length === 1) return subj(on[0].name) + R.verb(on[0].name, ' alone meets', ' alone meet') + ' it.';
      if(on.length === 2) return gives(on[0].name, on[0].v, ' of that') + ' and ' + subj(on[1].name) + ' the rest.';
      var rest = on.slice(2);
      return gives(on[0].name, on[0].v, ' of that') + ' and ' + on[1].name + ' ' + N(on[1].v) + ', and ' + (rest.length > 3 ? 'the other plant gives' : R.list(rest.map(function(q){ return q.name; })) + (rest.length > 1 ? ' give' : R.verb(rest[0].name, ' gives', ' give'))) + ' the rest.';
    };
    var pv = x.kind('pv'), sun = load.map(function(_, h){ return R.sum(pv, function(e){ return x.t(e).p[k][h]; }); }), ts = d0;
    // Its best hour is the hour it could give most, whether or not all of it is used.
    var might = load.map(function(_, h){ return R.sum(pv, function(e){ return x.t(e).avail ? x.t(e).avail[h] * x.t(e).cap[k] : x.t(e).p[k][h]; }); });
    for(var h = d0; h < d0 + 24; h++) if(might[h] > might[ts]) ts = h;
    var idle = might[ts] - sun[ts] >= x.least;
    var sunny = might[ts] > 0.1 * load[ts], pvName = pv.length === 1 ? x.nm(pv[0]) : 'solar', V = function(one, many){ return pv.length === 1 ? R.verb(pvName, one, many) : one; };
    var on = x.stores.filter(function(e){ return x.t(e).gen[k] > 1; }).map(x.nm), st = on.length ? storage(x, k, R, d0, d0 + 24) : null;
    if(st && !(st.fills.length && st.empties.length)) st = null;
    // Days that reach the same peak in the same weather, and are run alike, are told as one, by their season. Otherwise the one that is told is named.
    var apart = tied && (peak.varies || !peak.alike), kind = bl.day ? bl.day === 'Weekend' ? 'a weekend day' : 'a weekday' : '';
    if(tied && !apart) at = at.slice(0, 5) + ' in ' + inSeason(bl.season);
    var dayName = at.slice(6), spare = might[ts] / load[ts], again = later && x.toldDay === dayName, one = dayName.replace(/^on (the )?/, '').replace(/ of the .*$/, '');
    if(apart && !again) s.push('Demand reaches the same peak on ' + (kind ? 'weekdays and weekend days in ' + inSeason(bl.season) : (peak.days === Math.round(bl.len / 24) ? 'every day' : 'several days') + ' of the ' + bl.season.toLowerCase() + (bl.len > 24 ? ' week' : '')) + '.' +
      (peak.varies ? (peak.hard > 1 ? ' Among the hardest is ' : ' The hardest is ') + (kind || one) + ', with the least ' + elems(x) + ' at that hour.' : ''));
    var onIt = again ? 'On ' + (apart ? 'the same day in ' : 'the day of highest demand in ') + x.P[k] + ', ' : apart ? peak.varies ? 'On that day ' : 'On ' + (kind || 'the ' + one) + ', ' : 'On the day of highest demand, ' + dayName.replace(/^on /, '') + ', ';

    if(sunny && spare > 1.005 && st && ts < t){
      s.push(onIt + subj(pvName) + (idle ? ' could give ' : V(' reaches ', ' reach ')) + N(might[ts]) + ' at ' + hour(ts) + ', more than the ' + N(load[ts]) + ' needed at that hour. ' + subj(R.cap(R.list(on))) + R.verb(on, ' takes', ' take') + (st.whole ? ' in energy ' : ' in most of its energy ') + from(st.fills) + R.verb(on, ' and gives energy back ', ' and give energy back ') + from(st.empties) + '.', idle ? 'Some of the sun’s output is still left unused.' : '',
        'Demand peaks at ' + hour(t) + ', at ' + N(load[t]) + (sun[t] < x.least ? ', when there is no sun.' : sun[t] < 0.5 * sun[ts] ? ', when the sun is low.' : '.'), who(t));
    } else {
      s.push((later && t === peakHour(x, 0).t ? (bl.stress ? 'Demand again peaks at ' : 'Demand still peaks at ') + at + (N(load[t]) === N(res.load[0][t]) ? ', at the same ' : ', now at ') : 'Demand is highest at ' + at + ', at ') + N(load[t]) + '.', who(t));
      if(sunny){
        var best = spare > 1.005 ? 'more than the ' + N(load[ts]) + ' of demand in that hour' : spare > 0.995 ? 'as much as demand in that hour' : R.pct(spare) + ' of demand in that hour';
        s.push(sun[t] < x.least ? 'There is no sun by then. ' + R.cap(subj(pvName)) + V(' is', ' are') + ' at ' + V('its', 'their') + ' best at ' + hour(ts) + ', with ' + (idle ? 'up to ' : '') + N(might[ts]) + ', ' + best + '.'
          : sun[t] < 0.5 * sun[ts] && !idle && res.shed[k][t] >= x.least ? 'By then the sun is low: at ' + hour(ts) + ' ' + subj(pvName) + V(' gives ', ' give ') + N(might[ts]) + ', ' + best + '.'
          : sun[t] < 0.5 * sun[ts] ? 'By then the sun is low: ' + subj(pvName) + V(' gives ', ' give ') + N(sun[t]) + (idle ? ', against the ' + N(might[ts]) + ' it could give at ' + hour(ts) + ', ' + best : ', down from ' + N(might[ts]) + ' at ' + hour(ts) + (spare > 0.995 ? ', ' + best : ', when ' + V('it meets ', 'they meet ') + R.pct(spare) + ' of demand')) + '.'
          : R.cap(subj(pvName)) + V(' is', ' are') + ' at ' + V('its', 'their') + ' best at ' + hour(ts) + ', with ' + (idle ? 'up to ' : '') + N(might[ts]) + ', ' + best + '.');
        if(ts > t) s[s.length - 1] = R.cap(subj(pvName)) + V(' is', ' are') + ' at ' + V('its', 'their') + ' best at ' + hour(ts) + ', with ' + (idle ? 'up to ' : '') + N(might[ts]) + ', ' + best + '.';
      }
      if(st && !st.crossed((t - d0) % 24)) s.push('On that day ' + subj(R.list(on)) + (st.whole ? R.verb(on, ' fills ', ' fill ') : R.verb(on, ' fills mostly ', ' fill mostly ')) + from(st.fills) + ' and ' + R.verb(on, 'gives', 'give') + ' energy back ' + from(st.empties) + '.');
    }

    if(!later) x.toldDay = dayName;
    var main = s; s = [];
    /* Plant that burns fuel, running while storage fills: without that charge it would run lower.
       The still day is left out. Charge kept from it passes to days that count for more, which is the
       typical days' doing and no finding. */
    var fuel = x.techs.filter(function(e){ return e.kind === 'firm' && e.co2 > 0; }), top = null;
    var burns = {};
    if(on.length) res.blocks.forEach(function(b){
      if(b.stress) return;
      var chg = 0, burnt = 0;
      for(var h = b.from; h < b.from + b.len; h++){
        var c = -R.sum(x.stores, function(e){ return Math.min(0, x.t(e).p[k][h]); }), f = R.sum(fuel, function(e){ return x.t(e).p[k][h]; });
        chg += c * res.w[h]; burnt += Math.min(c, f) * res.w[h];
      }
      burns[b.season] = (burns[b.season] || 0) + burnt;
      if(burnt > 0.25 * chg && burnt > 0.1 * load[t] * res.w[b.from] && (!top || burnt > top.v)) top = { b: b, v: burnt };
    });
    // The seasons in which it does so for a fair share of the year's total.
    var some = Object.keys(burns).filter(function(n){ return burns[n] > 0.1 * R.sum(Object.keys(burns), function(q){ return burns[q]; }); });

    // The day that tests the plan.
    var still = res.blocks.filter(function(b){ return b.stress; })[0];
    if(still && bl !== still && x.vre.some(function(e){ return x.t(e).cap[k] > EPS; })){
      var hs = still.from + R.argmax(Array.prototype.slice.call(load, still.from, still.from + still.len));
      s.push((later ? 'On the still, overcast day, demand peaks at ' : 'The still, overcast day is a harder test, with little ' + elems(x) + ' to draw on. Its demand peaks at ') + N(load[hs]) + ' at ' + clock((hs - still.from) % 24) + '.', who(hs));
    }
    if(top) s.push((some.length > 1 && some.length === Object.keys(burns).length ? 'In every season' : 'In ' + R.list(some.length ? some.map(inSeason) : [inSeason(top.b.season)])) + ', plant that burns fuel runs harder in some hours than demand alone would ask, to help charge ' + R.list(on) + '.');

    // What goes unused has a paragraph of its own after the still day's.
    var test = still && bl !== still && s.length ? s : []; if(test.length) s = [];
    var tot = 0, by = {}, each = x.spill(k, 0, res.H), cutAll = R.sum(each, function(q){ return q.q; }), kinds = each.filter(function(q){ return q.q > 0.02 * cutAll; }).map(function(q){ return q.e; }), most = null;
    res.blocks.forEach(function(b){ x.spill(k, b.from, b.from + b.len).forEach(function(q){ tot += q.q; by[b.season] = (by[b.season] || 0) + q.q; }); });
    if(x.T.curtail[k] > 1 && tot > 1){
      Object.keys(by).forEach(function(n){ if(!most || by[n] > by[most]) most = n; });
      var could = tot + R.sum(x.vre, function(e){ return x.t(e).gen[k]; }), share = tot / could, open = x.techs.some(function(e){ return e.kind === 'store' && e.build && !(e.from > x.P[k]) && !(e.max > 0 && x.t(e).cap[k] >= e.max * 0.999); });
      var where = (by[most] > 0.995 * tot ? 'all of it in ' : by[most] > 0.5 * tot ? 'most of it in ' : 'the largest share of it in ') + inSeason(most), was = x.wasted;
      if(later && was){
        // The first figure has explained the panel, so the second says what is new.
        var p1 = R.pct(share), p0 = R.pct(was.share), what = ' of what ' + x.sky(x.vre) + ' could give';
        s.push(share < 0.02 && was.share < 0.02 ? 'Curtailment stays below 2%' + what + '.' : share < 0.005 ? 'Curtailment all but disappears.' : 'Curtailment ' + (p1 === p0 ? 'is still ' + p1 + what : (share > was.share ? 'grows to ' : 'falls to ') + p1 + what + (was.share < 0.005 ? '' : ', from ' + p0 + ' in ' + x.P[0])) + ', ' + where + '.');
      } else s.push('The lower panel of {fig:' + (later ? 'dayL' : 'day0') + '} shows the ' + (x.sky(kinds) || x.sky(x.vre)) + ' output that is curtailed, ' + where + '.',
        share >= 0.02 ? 'Over the year it comes to ' + R.pct(share) + ' of what ' + x.sky(x.vre) + ' could give' + (open ? ', and storing more of it would cost more than leaving it unused.' : '.') : '');
      if(!later) x.wasted = { share: share };
    }
    return [main, test, s];
  }

  // Whether the typical days of decision year k are run at all differently from the first year's. The same plant, demand and yearly energy are the same days, however surplus sun is spread over the hours.
  function differs(x, k){
    var gap = 0, all = 0, near = function(a){ return Math.abs(a[k] - a[0]) <= 0.001 * Math.max(1, Math.abs(a[0])); };
    if(near(x.T.peak) && x.techs.every(function(e){ return near(x.t(e).cap) && near(x.t(e).gen); })) return false;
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
    d.cover({ title: 'Capacity Expansion Study', subtitle: 'Least-cost plan for ' + R.an(F.mw(o.peak)) + ' MW power system, ' + (o.end > o.start ? o.start + ' to ' + o.end : String(o.start)),
      of: ['Case', R.cap([!x.many ? '' : o.growth > 0 ? 'demand growing ' + typed(o.growth) + '% a year' : o.growth < 0 ? 'demand falling ' + typed(-o.growth) + '% a year' : 'steady demand', o.carbon > 0 ? 'CO₂ at ' + sum(o.carbon, x.C) + ' a tonne' : 'no price on CO₂', x.nz !== null ? 'no CO₂ from ' + o.nzYear : ''].filter(Boolean).join(', '))] });
    d.source('power', 'NASA Langley Research Center, *Prediction Of Worldwide Energy Resources (POWER)*, funded through the NASA Earth Science Division. Hourly weather for ' + R.list(x.vre.filter(function(e){ return CX.isLoc(e.prof) && CX.locFits(e.prof, o.climate); }).map(function(e){ return String(global.REW.read(e.prof.loc, e.kind).yr); }).filter(function(y, i, a){ return a.indexOf(y) === i; }).sort()) + '.', 'https://power.larc.nasa.gov/');
    summary(d, x, R);
    method(d, x, R);
    assumptions(d, x, R);
    inputs(d, x, R);
    results(d, x, R, figures(x, R));
  }
})(window);
