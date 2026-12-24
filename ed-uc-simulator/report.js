/* ED/UC Simulator: its Download Report. Loaded on the click, after ../report/compose.js and ed-export.js.

   The words, tables and figures of one solved network, for the sections of _ref/report-plan.md.
   facts() works everything out once from the result on screen, in plain numbers; write() says it.
   An hour is a step of the horizon, named by the time it begins. */
(function(global){
  'use strict';
  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  var DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
  var KEEP = 40, STACK = 14, LINES = 12;      // rows a long table keeps; units and buses a chart can tell apart
  var MONEY = '';                              // the currency of the run
  function two(n){ return (n < 10 ? '0' : '') + n; }
  function total(a){ var s = 0; for(var i = 0; i < a.length; i++) s += a[i]; return s; }
  function hours(H, f){ var out = []; for(var t = 0; t < H; t++) if(f(t)) out.push(t); return out; }

  /* ── The run, in plain numbers ── */
  function facts(input, R){
    var ED = global.ED, m = input.model, res = input.res, o = res.report.opts, H = res.T, T = res.totals, by = ED.byId(m);
    var x = { ED: ED, m: m, res: res, o: o, H: H, T: T, C: input.cur || '', by: by, mode: o.mode, name: String(m.name || '').trim(), W: global.REW };
    var of = function(c){ return m.el.filter(function(e){ return e.c === c; }); };
    x.buses = of('Bus').filter(function(e){ return res.bus[e.id]; });
    x.many = x.buses.length > 1;
    x.adrift = m.el.filter(function(e){ return ED.DEVICE[e.c] && !ED.onBus(m, e); });
    x.unrated = m.el.filter(function(e){ return ED.onBus(m, e) && ((e.c === 'Generator' && !(e.p_nom > 0)) || (e.c === 'StorageUnit' && !(e.p_nom > 0 && e.max_hours > 0))) || (e.c === 'Link' && !(e.p_nom > 0)); });

    // A name shared by two parts of the network is told by its bus, or by its ends.
    var seen = {};
    m.el.forEach(function(e){ var n = ED.nameOf(e).trim(); seen[n] = (seen[n] || 0) + 1; });
    x.nm = function(e){
      var n = ED.nameOf(e).trim(), k = seen[n];
      if(n.indexOf(',') >= 0) n = '“' + n + '”';      // a name with a comma of its own would break the sentence round it
      if(!(k > 1)) return n;
      if(ED.BRANCH[e.c]) return n + ' (' + ED.nameOf(by[e.bus0]).trim() + ' to ' + ED.nameOf(by[e.bus1]).trim() + ')';
      return e.c === 'Bus' || !by[e.bus] ? n + ' (no. ' + e.id + ')' : n + ' at ' + ED.nameOf(by[e.bus]).trim();
    };
    x.busName = function(id){ return x.nm(by[id]); };

    /* The clock */
    x.t0 = ED.startMs(ED.parseStart(o.start));
    x.at = function(t){ return new Date(x.t0 + t * 3600000); };
    x.clock = function(t){ return two(x.at(t).getUTCHours()) + ':00'; };
    x.year1 = x.at(0).getUTCFullYear() === x.at(H - 1).getUTCFullYear();
    x.date = function(t, year){ var d = x.at(t); return d.getUTCDate() + ' ' + MONTHS[d.getUTCMonth()] + (year || !x.year1 ? ' ' + d.getUTCFullYear() : ''); };
    x.long = H > 24;
    x.one = H === 1;

    /* Demand */
    x.loads = of('Load').filter(function(e){ return res.dev[e.id] && e.p_set > 0; }).map(function(e){ var p = res.dev[e.id].p; return { e: e, nm: x.nm(e), p: p, en: total(p), peak: Math.max.apply(null, p) }; });
    x.D = T.load; x.demand = total(x.D);
    x.peak = T.peak; x.peakAt = T.peakAt;
    x.low = Math.min.apply(null, x.D); x.lowAt = x.D.indexOf(x.low);

    /* Units, cheapest first */
    x.gens = of('Generator').filter(function(e){ return res.dev[e.id] && e.p_nom > 0; }).map(function(e){
      var d = res.dev[e.id], mc = ED.mcRange(e, 1), g = { e: e, nm: x.nm(e), p: d.p.map(function(v){ return Math.abs(v) < 1e-4 ? 0 : v; }), avail: d.avail, cost: d.cost, mc: mc, curve: ED.hasCurve(e), status: d.status, kind: ED.genType(e), shaped: ED.hasShape(e) };
      if(d.status){ g.on = total(d.status); g.starts = total(d.su); g.stops = total(d.sd); }
      g.en = total(g.p); g.ran = hours(H, function(t){ return g.p[t] > 0; });
      g.cut = g.shaped ? d.avail.map(function(a, t){ return Math.max(0, a - g.p[t]); }) : null;
      g.cutEn = g.cut ? total(g.cut) : 0; g.had = total(d.avail);
      g.floor = function(t){ return d.status ? d.status[t] * e.p_min_pu * e.p_nom : ED.alwaysOn(e, o.mode) ? Math.min(e.p_min_pu * e.p_nom, d.avail[t]) : 0; };
      return g;
    }).sort(function(a, b){ return ED.meritCost(a.e) - ED.meritCost(b.e) || a.e.id - b.e.id; });
    x.gen = total(x.gens.map(function(g){ return g.en; }));
    x.byEnergy = x.gens.slice().sort(function(a, b){ return b.en - a.en; });
    x.com = x.gens.filter(function(g){ return g.status; });
    x.uc = x.com.length > 0;
    x.lin = x.uc && x.mode === 'lin';
    x.fixedOn = x.gens.filter(function(g){ return !g.status && g.e.p_min_pu > 0 && ED.alwaysOn(g.e, o.mode); });      // on throughout, never below their minimum
    x.ramped = x.gens.filter(function(g){ return g.e.ramp_limit_up < 1 || g.e.ramp_limit_down < 1; });
    x.curved = x.gens.filter(function(g){ return g.curve; });
    x.shaped = x.gens.filter(function(g){ return g.shaped; });
    x.sited = x.W ? x.gens.filter(function(g){ return (g.kind === 'pv' || g.kind === 'wind') && ED.locCovers(g.e, H, o.start); }) : [];
    x.unsited = x.gens.filter(function(g){ return g.e.loc && (g.kind === 'pv' || g.kind === 'wind') && !ED.locCovers(g.e, H, o.start); });

    /* Storage */
    x.stores = of('StorageUnit').filter(function(e){ return res.dev[e.id] && e.p_nom > 0 && e.max_hours > 0; }).map(function(e){
      var d = res.dev[e.id], s = { e: e, nm: x.nm(e), p: d.p, soc: d.soc, cap: d.cap };
      s.ch = hours(H, function(t){ return d.p[t] < -1e-4; }); s.dis = hours(H, function(t){ return d.p[t] > 1e-4; });
      s.taken = -total(s.ch.map(function(t){ return d.p[t]; })); s.given = total(s.dis.map(function(t){ return d.p[t]; }));
      s.hi = Math.max.apply(null, d.soc); s.hiAt = d.soc.indexOf(s.hi); s.end = d.soc[H - 1]; s.start = e.cyclic ? s.end : e.soc0 * d.cap;
      s.net = e.cyclic ? 0 : Math.max(0, s.start - s.end);      // what it gives that it never took in
      // Only the difference of the two flows comes back. Where less is held than that difference leaves, both ran at once.
      var r = Math.sqrt(e.eff), lost = d.p.map(function(v, t){ return (t ? d.soc[t - 1] : s.start) - (v < 0 ? v * r : v / r) - d.soc[t]; });
      s.both = hours(H, function(t){ return lost[t] > Math.max(1e-3, 1e-6 * s.cap); }); s.lost = total(s.both.map(function(t){ return lost[t]; }));
      return s;
    });
    x.worked = x.stores.filter(function(s){ return s.ch.length || s.dis.length; });
    x.given = total(x.stores.map(function(s){ return s.given; })); x.taken = total(x.stores.map(function(s){ return s.taken; }));

    /* How many decimals the sizes in this network call for */
    var size = Math.max.apply(null, [x.peak].concat(x.gens.map(function(g){ return g.e.p_nom; }), x.stores.map(function(s){ return s.e.p_nom; })));
    x.dp = size >= 20 ? 1 : size >= 2 ? 2 : 3;
    x.ep = Math.max(x.demand, x.gen) >= 1000 ? 0 : Math.max(x.demand, x.gen) >= 10 ? 1 : 3;
    x.pd = Math.max.apply(null, [0].concat(x.gens.map(function(g){ return Math.abs(g.mc[1]); }))) >= 10000 ? 0 : 2;
    x.md = Math.max(Math.abs(T.cost), T.costs.energy) >= 1000 || !T.cost ? 0 : 2;
    var seenE = 0.5 * Math.pow(10, -x.ep);
    x.shed = T.shedEnergy >= seenE ? T.shedEnergy : 0;
    x.shedAt = x.shed ? hours(H, function(t){ return T.shed[t] > 1e-4; }) : [];
    x.cutters = x.gens.filter(function(g){ return g.cutEn >= seenE; }).sort(function(a, b){ return b.cutEn - a.cutEn; });
    x.cut = total(x.cutters.map(function(g){ return g.cutEn; }));
    x.cutAt = x.cut ? hours(H, function(t){ return total(x.cutters.map(function(g){ return g.cut[t]; })) > 1e-3; }) : [];

    /* The network */
    x.br = m.el.filter(function(e){ return ED.BRANCH[e.c] && res.br[e.id] && !(e.c === 'Link' && !(e.p_nom > 0)); }).map(function(e){
      var r = res.br[e.id], b = { e: e, r: r, nm: x.nm(e), limit: (o.limits || e.c === 'Link') && isFinite(r.rating) ? r.rating : Infinity };
      b.flow = r.p0.map(function(v, t){ return Math.max(Math.abs(v), Math.abs(r.p1[t])); });
      b.load = b.flow.map(function(v){ return isFinite(b.limit) && b.limit > 0 ? 100 * v / b.limit : NaN; });
      b.top = Math.max.apply(null, b.flow); b.topAt = b.flow.indexOf(b.top); b.share = isFinite(b.limit) ? 100 * b.top / b.limit : NaN;
      b.full = hours(H, function(t){ return b.load[t] >= 99.95; });
      b.en = total(r.p0.map(Math.abs)); b.loss = total(r.loss);
      return b;
    });
    x.wires = x.br.filter(function(b){ return b.e.c !== 'Link'; }); x.links = x.br.filter(function(b){ return b.e.c === 'Link'; });
    x.limited = x.br.filter(function(b){ return isFinite(b.limit); });
    x.jammed = x.br.filter(function(b){ return b.full.length; }).sort(function(a, b){ return b.full.length - a.full.length || b.share - a.share; });
    x.fullest = x.limited.slice().sort(function(a, b){ return b.share - a.share; })[0] || null;
    x.jam = hours(H, function(t){ return x.br.some(function(b){ return b.load[t] >= 99.95; }); });
    x.lossy = x.links.filter(function(b){ return b.e.efficiency < 1; });
    x.loops = x.wires.length - x.buses.length + ED.islands(m) > 0;
    var areas = ED.areas(m).filter(function(a){ return m.el.some(function(e){ return ED.DEVICE[e.c] && a.buses.indexOf(e.bus) >= 0 && res.dev[e.id]; }); });
    x.areas = areas.length;

    /* Prices */
    x.priced = res.report.pricing !== 'none' && isFinite(T.minPrice) && isFinite(T.maxPrice);
    if(x.priced){
      var P = x.buses.map(function(b){ return { b: b, nm: x.nm(b), v: res.bus[b.id].price, load: res.bus[b.id].load, shed: res.bus[b.id].shed }; });
      P.forEach(function(q){
        var wl = total(q.load); q.demand = wl; q.shedEn = total(q.shed);
        q.avg = wl > 0 ? total(q.v.map(function(v, t){ return v * q.load[t]; })) / wl : total(q.v) / H;
        q.lo = Math.min.apply(null, q.v); q.hi = Math.max.apply(null, q.v);
      });
      x.P = P; x.avg = T.avgPrice; x.lo = T.minPrice; x.hi = T.maxPrice;
      x.gap = hours(H, function(t){ var v = P.map(function(q){ return q.v[t]; }); return Math.max.apply(null, v) - Math.min.apply(null, v) > 0.01; });
      x.uniform = !x.gap.length;
      x.steady = x.hi - x.lo < 0.01;
      x.hourPrice = P[0].v.map(function(_, t){ var wl = total(P.map(function(q){ return q.load[t]; })); return wl > 0 ? total(P.map(function(q){ return q.v[t] * q.load[t]; })) / wl : NaN; });
      var where = function(v){ var on = P.filter(function(q){ return q.v.some(function(z){ return Math.abs(z - v) < 0.01; }); }); return { v: v, at: on, hours: hours(H, function(t){ return P.some(function(q){ return Math.abs(q.v[t] - v) < 0.01; }); }) }; };
      x.top = where(x.hi); x.bottom = where(x.lo);
      x.capped = o.shed ? hours(H, function(t){ return P.some(function(q){ return q.v[t] >= o.voll - 0.01; }); }) : [];
    }

    /* A unit held back by the network: a branch is full, the unit has room, its bus is cheaper than
       another where a dearer unit runs above its minimum. */
    x.held = null;
    if(x.priced && x.jam.length) x.gens.forEach(function(g){
      var against = {}, when = {}, at = x.jam.filter(function(t){
        if(g.status && g.status[t] < 0.999) return false;
        if(!(g.avail[t] - g.p[t] > 0.005 * g.e.p_nom)) return false;
        var mine = ED.mcAt(g.e, g.p[t]), pi = res.bus[g.e.bus].price[t], hit = false;
        if(pi > mine + 0.01 && !g.curve) return false;      // a ramp or a minimum time holds it, not the network
        x.gens.forEach(function(h){
          if(h === g || !(h.p[t] > h.floor(t) + 1e-3)) return;
          if(ED.mcAt(h.e, h.p[t]) > mine + 0.01 && res.bus[h.e.bus].price[t] > pi + 0.01){ against[h.e.id] = (against[h.e.id] || 0) + h.p[t]; (when[h.e.id] = when[h.e.id] || []).push(t); hit = true; }
        });
        return hit;
      });
      var most = Object.keys(against).sort(function(a, b){ return against[b] - against[a]; })[0];
      if(at.length && (!x.held || when[most].length > x.held.at.length))
        x.held = { g: g, at: when[most], h: x.gens.filter(function(h){ return String(h.e.id) === most; })[0] };
    });

    /* Money */
    var c = T.costs;
    x.cost = T.cost; x.costs = c; x.startCost = c.start + c.shut; x.shedCost = c.shed;
    x.parts = [['Energy', c.energy], ['Start-ups', c.start], ['Shut-downs', c.shut], ['No-load cost', c.standby], ['Unserved demand, at its set value', c.shed], ['Token cost on HVDC links', c.link]].filter(function(p){ return Math.abs(p[1]) >= 0.5 * Math.pow(10, -x.md); });
    x.hourCost = function(t){
      var s = 0;
      x.gens.forEach(function(g){
        var e = g.e, d = res.dev[e.id];
        s += ED.energyCost(e, d.p[t]);
        if(d.status) s += e.start_up_cost * d.su[t] + e.shut_down_cost * d.sd[t] + e.stand_by_cost * d.status[t];
        else if(o.mode === 'edm' && e.committable) s += e.stand_by_cost;
      });
      x.links.forEach(function(b){ if(b.e.both && b.e.efficiency < 1) s += ED.LINK_EPS * (Math.max(0, b.r.p0[t]) + Math.max(0, b.r.p1[t])); });
      return s + T.shed[t] * o.voll;
    };
    return x;
  }

  /* ── Words ── */
  function words(x, R){
    var w = {}, H = x.H, C = x.C;
    var bare = function(s){ return s.indexOf('.') < 0 ? s : s.replace(/0+$/, '').replace(/\.$/, ''); };
    var sign = function(v, s){ return (v < 0 && /[1-9]/.test(s) ? '−' : '') + C + s; };
    // As the tables have it, and without the zeros a sentence does not need.
    w.mwT = function(v){ return R.group(v, x.dp); };
    w.mwhT = function(v){ return R.group(v, x.ep); };
    w.mw = function(v){ return bare(R.group(v, x.dp)) + ' MW'; };
    w.mwh = function(v){ return R.group(v, x.ep) + ' MWh'; };
    w.money = function(v){ return sign(v, R.group(Math.abs(v), x.md)); };
    w.price = function(v){ return sign(v, R.group(Math.abs(v), x.pd)); };
    w.typed = function(v){ return R.group(v, 6).replace(/\.?0+$/, ''); };                 // an input, as it was typed
    w.sum = function(v){ return sign(v, R.group(Math.abs(v), 2).replace(/\.00$/, '')); };  // an amount of money, as it was typed
    // As a summary says them.
    w.near = function(v){ return x.peak < 10 && Math.abs(v) < 10 ? w.mw(v) : R.about(+v.toFixed(3)) + ' MW'; };
    w.nearE = function(v){ return Math.abs(v) < 10 ? w.mwh(v) : R.about(Math.abs(v) >= 1000 ? Math.round(v) : +v.toFixed(1)) + ' MWh'; };
    w.cost = function(v){
      var a = Math.abs(v), whole = a >= 1000 ? Math.round(a) : +a.toFixed(2);
      if(a >= 999.5e3) return 'about ' + R.money(v, C);
      if(a < 100) return sign(v, bare(R.group(a, 2)));
      var n = R.near(whole); return (Math.abs(n - whole) > 1e-9 ? 'about ' : '') + sign(v, R.group(n));
    };
    w.rate = function(v){
      var a = Math.abs(v); if(a < 0.005) return sign(0, '0');
      if(a < 10) return sign(v, bare(R.group(a, 2)));
      var n = a >= 1000 ? R.near(a) : Math.round(a); return (Math.abs(n - a) >= 0.005 ? 'about ' : '') + sign(v, R.group(n));
    };
    // A share of a whole that never rounds a small part away or a large one up to all of it.
    w.pct = function(s){ var p = 100 * s; return p > 0 && p < 0.05 ? 'less than 0.1%' : p < 100 && p >= 99.95 ? 'more than 99.9%' : R.pct(s); };
    w.fill = function(l){ return l >= 99.95 ? '100%' : (l >= 99.5 ? R.group(Math.min(l, 99.9), 1) : R.group(l, l < 10 ? 1 : 0)) + '%'; };

    // Time.
    w.span = H === 24 ? 'day' : H % 24 === 0 ? R.count(H / 24) + ' days' : H + ' hours';
    w.over = x.one ? 'in the hour' : 'over the ' + w.span;
    w.hour = function(t){ return x.clock(t) + (x.long ? ' on ' + x.date(t) : ''); };
    w.at = function(t){ return x.one ? 'in the hour studied' : 'at ' + w.hour(t); };
    w.hrs = function(k){ return R.count(k) + (k === 1 ? ' hour' : ' hours'); };
    w.of = function(k){ return x.one ? 'the hour studied' : k === H ? 'all ' + H + ' hours' : R.count(k) + ' of the ' + H + ' hours'; };
    // The hours of a day as spans, "from 07:00 to 23:00", when there are no more than two of them.
    w.spans = function(at){
      if(x.long || x.one || !at.length || at.length === H) return '';
      var out = [], from = at[0], last = at[0], end = function(t){ var h = (x.at(t).getUTCHours() + 1) % 24; return h ? two(h) + ':00' : 'midnight'; };
      at.slice(1).concat([-9]).forEach(function(t){ if(t === last + 1){ last = t; return; } out.push(from === last ? 'at ' + x.clock(from) : 'from ' + x.clock(from) + ' to ' + end(last)); from = last = t; });
      return out.length > 2 ? '' : out.join(' and ');
    };
    // "for 18 of the 24 hours, from 05:00 to 23:00"
    w.during = function(at){ var s = w.spans(at); return w.of(at.length) + (s ? ', ' + s : ''); };

    // Things with names.
    w.names = function(list, most){ var n = list.map(function(g){ return g.nm; }); return n.length <= (most || 3) ? R.list(n) : n.slice(0, (most || 3) - 1).join(', ') + ' and ' + R.count(n.length - (most || 3) + 1) + ' others'; };
    w.branch = function(b){
      var n = b.nm, last = n.split(' ').pop();
      if(/^(line|link|cable|transformer|interconnector|tie|corridor|circuit|feeder)$/.test(last)) return 'the ' + n;
      return /\b(line|link|cable|transformer|interconnector|tie|circuit|feeder)\b/i.test(n) ? n : { Line: 'line ', Transformer: 'transformer ', Link: 'the HVDC link ' }[b.e.c] + n;
    };
    w.cap = R.cap;
    w.per = ' a megawatt-hour';
    w.sum1 = function(v){ return C + v; };
    return w;
  }

  /* ── 1. The Executive Summary ── */
  function summary(d, x, w, R){
    var n = x.gens.length, l = x.loads.length, T = x.T, i;
    var has = [n ? R.count(n) + ' generating unit' + (n === 1 ? '' : 's') : '', x.stores.length ? (x.stores.length === 1 ? 'one storage unit' : R.count(x.stores.length) + ' storage units') : ''].filter(Boolean);
    var where = x.many ? ' across ' + R.count(x.buses.length) + ' buses' : ' on a single bus';
    var open = 'The system studied here' + (x.name ? ', “' + x.name + '”,' : '');
    var steady = x.peak - x.low < 0.005 * x.peak;
    var need = x.peak > 0 && ('a ' + (x.one || steady ? (steady && !x.one ? 'steady ' : '') + 'demand of ' : 'demand that peaks at ') + w.near(x.peak));
    // What the units cost to run, the cheapest against the dearest.
    var lo = x.gens.length ? Math.min.apply(null, x.gens.map(function(g){ return g.mc[0]; })) : 0, hi = x.gens.length ? Math.max.apply(null, x.gens.map(function(g){ return g.mc[1]; })) : 0;
    var cheap = x.gens.filter(function(g){ return !g.curve && Math.abs(g.mc[0] - lo) < 0.005; }), dear = x.gens.filter(function(g){ return !g.curve && Math.abs(g.mc[1] - hi) < 0.005; });
    var named = cheap.length === 1 && dear.length === 1;
    x.cheap = named ? cheap[0] : null; x.dear = named ? dear[0] : null;
    if(x.peak > 0) d.p(
      open + ' has ' + (has.length ? R.list(has) + ' serving ' : 'no generating unit for its ') + (l === 1 ? 'one load' : R.count(l) + ' loads') + where + '.',
      !n ? 'The question is how much of ' + need + ' can be met.' :
        'The question is ' + (x.uc && !x.lin ? (n === 1 ? 'when that unit should run' : 'which of them should run') + (x.one ? '' : ' in each of ' + x.H + ' hours') + ', and at what output,' : 'how much ' + (n === 1 && !x.stores.length ? 'it' : 'each') + ' should give' + (x.one ? ' in a single hour' : ' in each of ' + x.H + ' hours')) + ' so that ' + need + ' is met at the lowest cost.',
      n > 1 && hi - lo >= 0.01 && (named ? 'Running costs go from ' + w.rate(lo) + w.per + ' for ' + x.cheap.nm + ' to ' + w.rate(hi) + ' for ' + x.dear.nm + '.' : 'Depending on the unit' + (x.curved.length ? ' and on how hard it runs' : '') + ', a megawatt-hour costs between ' + w.rate(lo) + ' and ' + w.rate(hi) + ' to generate.'),
      n > 1 && hi - lo < 0.01 && 'All ' + R.count(n) + ' units cost the same to run, ' + w.rate(lo) + w.per + '.');
    else d.p(open + ' has ' + (has.length ? R.list(has) : 'no generating unit') + where + ' and no demand to serve, so the study shows only what the system does with nothing asked of it.');

    /* The answer */
    if(x.peak > 0){
      var free = Math.abs(x.cost) < 0.005, first = x.byEnergy[0], second = x.byEnergy[1], share = function(g){ return g.en / x.gen; }, s = [];
      if(x.shed >= x.demand * 0.9999) s.push('None of that demand can be met. At the value set on unserved demand, the shortfall comes to ' + w.cost(x.cost) + ' ' + w.over + '.');
      else {
        s.push(free ? 'Meeting ' + (x.shed ? 'what can be met' : 'it') + ' costs nothing to run: all the energy comes from units with no running cost' + (x.stores.some(function(s1){ return s1.net > 0.01 * x.demand; }) ? ', or from what storage held at the start' : '') + '.' :
          x.cost < 0 ? 'The lowest operating cost is below zero, at ' + w.cost(x.cost) + ' ' + w.over + ', because some of the energy comes from units with a negative running cost.' :
          x.lin ? 'With units allowed to be partly on, the lowest cost is ' + w.cost(x.cost) + ' ' + w.over + '. A schedule in which every unit is either on or off cannot cost less.' :
          'The least it can cost is ' + w.cost(x.cost) + ' ' + w.over + '.');
        if(x.shed) s.push('Unserved demand comes to ' + w.nearE(x.shed) + ', ' + w.pct(x.shed / x.demand) + ' of the total' + (x.shedCost > 0 ? ', and the value put on it is ' + (x.shedCost / x.cost > 0.995 ? 'nearly all' : w.pct(x.shedCost / x.cost)) + ' of the cost.' : '.'));
        if(x.gen > 0 && first){
          if(n === 1 || share(first) > 0.9999) s.push('All of the generation comes from ' + first.nm + (n === 1 ? '.' : x.cheap === first ? ', the cheapest unit to run.' : '.'));
          else if(level(x.byEnergy, x.gen).length > 1){ var lead = level(x.byEnergy, x.gen); s.push(R.cap(w.names(lead)) + ' generate the most, ' + (lead.length > 2 ? 'about ' : '') + R.pct(total(lead.map(share)) / lead.length) + ' each.'); }
          else s.push(R.cap(first.nm) + (x.cheap === first ? ', the cheapest unit to run,' : '') + ' ' + R.verb(first.nm, 'gives', 'give') + ' ' + R.part(share(first)) + ' of the generation' + (second && share(second) >= 0.1 ? ' and ' + second.nm + ' ' + R.pct(share(second)) : '') + '.');
        }
        var idle = x.gens.filter(function(g){ return !g.ran.length; });
        if(idle.length && idle.length < n) s.push(idle.length === n - 1 && n > 2 ? 'The other units give nothing.' : R.cap(w.names(idle)) + (idle.length === 1 && x.dear === idle[0] ? ', the dearest,' : '') + ' ' + (idle.length === 1 ? R.verb(idle[0].nm, 'gives', 'give') : 'give') + ' nothing ' + (x.one ? 'in that hour.' : 'at any hour.'));
      }
      d.p(s);
    }

    /* What shapes it: the network, then commitment, sun and wind, and storage */
    if(x.many && x.peak > 0){
      var j = x.jammed, a = j[0];
      if(a && x.priced && x.uniform) d.p(R.cap(w.branch(a)) + ' reaches its limit of ' + w.mw(a.limit) + (x.one ? '' : ' in ' + w.of(a.full.length)) + ', but the price is the same at every bus, so the limit adds nothing to the cost.');
      else if(a){
        d.p('The network shapes that answer. ' + R.cap(w.branch(a)) + ' is at its ' + w.mw(a.limit) + ' limit ' + (x.one ? 'in the hour studied' : 'for ' + w.of(a.full.length)) + (j.length > 1 ? ', and ' + (j.length === 2 ? w.branch(j[1]) + ' also reaches its own' : R.count(j.length - 1) + ' other branches also reach theirs') + '.' : '.'),
          x.held && (x.one ? '' : 'In ' + (x.held.at.length === x.H ? 'every hour ' : w.hrs(x.held.at.length) + ' ')) + (x.one ? R.cap(x.held.g.nm) : x.held.g.nm) + ' ' + R.verb(x.held.g.nm, 'has', 'have') + ' room to give more, while ' + x.held.h.nm + ', which ' + R.verb(x.held.h.nm, 'costs', 'cost') + ' more to run, ' + R.verb(x.held.h.nm, 'has', 'have') + ' to run as well.');
      } else if(x.areas > 1 && !x.br.length) d.p('No branch joins the buses, so each has to meet its own demand.');
      else if(x.wires.length && !x.o.limits) d.p('Line and transformer limits are left out of this run, so the flows are what the cheapest dispatch would ask of the network, whether or not the equipment could carry them.');
      else if(x.fullest && x.fullest.share >= 1) d.p('The network does not stand in the way. The fullest ' + (x.limited.length === 1 ? 'it gets' : 'any branch gets') + ' is ' + w.fill(x.fullest.share) + ' of its limit, on ' + w.branch(x.fullest) + (x.one ? '.' : ' ' + w.at(x.fullest.topAt) + '.'));
      else if(x.br.length && !x.limited.length) d.p('No branch has a limit, so the network never keeps the cheapest power from a load.');
      if(x.areas > 1 && x.br.length) d.p('The buses fall into ' + R.count(x.areas) + ' separate systems with nothing between them, and each has to meet its own demand.');
    }
    if(x.uc && x.peak > 0){
      var q = [], all = x.com.filter(function(g){ return g.on > x.H - 1e-3; }), off = x.com.filter(function(g){ return g.on < 1e-3; }), some = x.com.filter(function(g){ return all.indexOf(g) < 0 && off.indexOf(g) < 0; }).sort(function(p, r){ return r.starts - p.starts || r.on - p.on; });
      // On from the first hour to the last, though some may have been off before it.
      var cold = all.filter(function(g){ return g.starts > 0.5; }), first1 = !cold.length ? '' : cold.length === all.length && all.length > 1 ? (all.length === 2 ? 'Both' : 'All of them') + ' start in the first hour, having been off before it.' : R.cap(w.names(cold)) + ' ' + (cold.length === 1 ? R.verb(cold[0].nm, 'starts', 'start') : 'start') + ' in the first hour, having been off before it.';
      if(x.one) q.push(all.length === x.com.length ? (all.length > 1 ? 'Every unit that can be switched off is on.' : '') : all.length ? R.cap(w.names(all)) + ' ' + (all.length === 1 ? R.verb(all[0].nm, 'is', 'are') : 'are') + ' on, and ' + (off.length ? w.names(off) + ' ' + (off.length === 1 ? R.verb(off[0].nm, 'is', 'are') : 'are') + ' off.' : 'the rest only partly.') : '');
      else if(all.length === x.com.length && x.com.length > 1) q.push('Every unit that can be switched off is on in every hour.', first1);
      else {
        if(all.length) q.push(R.cap(w.names(all)) + ' ' + (all.length === 1 ? R.verb(all[0].nm, 'is', 'are') : 'are') + ' on in every hour.', first1);
        some.slice(0, 2).forEach(function(g){ q.push(R.cap(g.nm) + ' ' + (x.lin ? R.verb(g.nm, 'is', 'are') + ' on for the equivalent of ' + R.group(g.on, 1) + ' hours.' : (g.starts ? R.verb(g.nm, 'starts', 'start') + ' ' + times(g.starts, R) + ' and ' : '') + R.verb(g.nm, 'runs', 'run') + ' for ' + w.hrs(g.on) + '.')); });
        if(some.length > 2) q.push(R.cap(R.count(some.length - 2)) + ' more ' + (some.length === 3 ? 'unit runs' : 'units run') + ' for part of the ' + (x.H === 24 ? 'day' : 'time') + '.');
      }
      if(x.startCost > 0 && x.cost > 0) q.push('Starting and stopping units ' + 'takes ' + w.cost(x.startCost) + ', ' + w.pct(x.startCost / x.cost) + ' of the operating cost.');
      d.p(q);
    }
    var mix = [];
    if(x.cut && x.peak > 0 && x.cut > 0.005 * total(x.cutters.map(function(g){ return g.had; }))){
      var had = total(x.cutters.map(function(g){ return g.had; }));
      mix.push(x.cutters.length <= 2 ? R.cap(w.names(x.cutters)) + ' could have given ' + w.nearE(had) + ', and ' + w.pct(x.cut / had) + ' of that is curtailed.' : 'The ' + R.count(x.cutters.length) + ' units that are curtailed lose ' + w.pct(x.cut / had) + ' of the ' + w.nearE(had) + ' they could have given.');
    }
    if(x.worked.length && x.peak > 0){
      var b = x.worked.slice().sort(function(p, r){ return r.given + r.taken - p.given - p.taken; })[0], c = buys(x, b), sell = sells(x, b);
      mix.push(R.cap(b.nm) + ' ' + (b.ch.length && b.dis.length ? R.verb(b.nm, 'takes', 'take') + ' in ' + w.nearE(b.taken) + (c !== null ? ' at an average price of ' + w.rate(c) : '') + ' and ' + R.verb(b.nm, 'gives', 'give') + ' back ' + w.nearE(b.given) + (sell !== null ? ' at ' + w.rate(sell) : '') :
        b.dis.length ? R.verb(b.nm, 'gives', 'give') + ' out ' + w.nearE(b.given) + ' of what it held at the start and ' + R.verb(b.nm, 'takes', 'take') + ' nothing in' : R.verb(b.nm, 'takes', 'take') + ' in ' + w.nearE(b.taken) + ' and ' + R.verb(b.nm, 'gives', 'give') + ' nothing back') + '.',
        b.net > 0.05 * b.cap && R.cap(R.verb(b.nm, 'it starts', 'they start')) + ' with ' + w.nearE(b.start) + ', which costs nothing here, and ' + (b.end < 1e-3 * b.cap ? R.verb(b.nm, 'ends', 'end') + ' empty.' : R.verb(b.nm, 'ends', 'end') + ' with ' + w.nearE(b.end) + '.'));
    }
    d.p(mix);

    /* What a megawatt-hour is worth */
    if(x.priced && x.peak > 0){
      var a0 = 'The price of electricity, meaning the cost of serving one more megawatt-hour, ';
      if(x.steady) d.p(a0 + 'is ' + w.rate(x.hi) + (x.one ? '' : ' in every hour') + (x.many ? (x.one ? ' at every bus' : ' and at every bus') : '') + '.');
      else {
        var hiAt = x.top.at.length === 1 ? x.top.at[0].nm : '', loAt = x.bottom.at.length === 1 ? x.bottom.at[0].nm : '', named2 = x.many && !x.uniform && hiAt && loAt && hiAt !== loAt;
        d.p(a0 + 'averages ' + w.rate(x.avg) + '.',
          x.uniform ? (x.many ? 'It is the same at every bus and' : 'It') + ' goes from ' + w.rate(x.lo) + ' in the cheapest ' + (x.bottom.hours.length === 1 ? 'hour' : 'hours') + ' to ' + w.rate(x.hi) + ' in the dearest.' :
            named2 ? 'It depends on where the power is used: it ' + (x.one ? 'is ' : 'goes as low as ') + w.rate(x.lo) + ' at ' + loAt + ' and ' + (x.one ? '' : 'as high as ') + w.rate(x.hi) + ' at ' + hiAt + '.' :
            'It depends on where ' + (x.one ? '' : 'and when ') + 'the power is used, and goes from ' + w.rate(x.lo) + ' to ' + w.rate(x.hi) + '.',
          x.capped.length && x.shed && 'The top of that range is the value set on unserved demand.');
      }
    }

    /* How to read it */
    if(x.peak > 0){
      var know = R.list(['demand'].concat(x.shaped.some(function(g){ return g.kind === 'pv'; }) ? ['sunshine'] : [], x.shaped.some(function(g){ return g.kind === 'wind'; }) ? ['wind'] : []));
      var ahead = !x.one && (x.stores.length || x.uc || x.shaped.length || x.ramped.length);
      d.p('These figures ' + (ahead ? 'assume that ' + know + ' ' + (know === 'demand' ? 'is' : 'are') + ' known for all ' + x.H + ' hours in advance. No operator has such foresight.' : 'cover energy alone: no reserve is held for a unit that fails.'),
        x.wires.length ? 'The power flow behind them has no losses and no voltage limits, and every branch stays in service.' : ahead && 'No reserve is held for a unit that fails.',
        '{sec:Assumptions} sets out the rest, and {sec:Results} gives the results in full.');
    }
  }
  // The units level with the first: as much energy as it, within half a percent of all generation.
  function level(list, all){ return list.filter(function(g){ return list[0].en - g.en < 0.005 * all; }); }
  function times(k, R){ k = Math.round(k); return k === 1 ? 'once' : k === 2 ? 'twice' : R.count(k) + ' times'; }
  // What a store pays on average for what it takes in, and gets for what it gives back, at its own bus.
  function buys(x, s){ return x.priced && s.ch.length ? total(s.ch.map(function(t){ return -s.p[t] * x.res.bus[s.e.bus].price[t]; })) / s.taken : null; }
  function sells(x, s){ return x.priced && s.dis.length ? total(s.dis.map(function(t){ return s.p[t] * x.res.bus[s.e.bus].price[t]; })) / s.given : null; }

  /* ── 2. Methodology ── */
  function method(d, x, w, R){
    var o = x.o, v = o.shed && x.peak > 0, com = x.com.map(function(g){ return g.e; }), any = function(k){ return com.some(function(e){ return e[k] > 0; }); };
    var s = any('start_up_cost'), z = any('shut_down_cost'), nl = any('stand_by_cost'), kind = x.curved.length ? 'c' : 'm', extra = (s ? 's' : '') + (z ? 'd' : '') + (nl ? 'n' : '');
    // What one hour leaves to the next: storage, a ramp limit, or a cost or a minimum time of switching.
    var linked = x.stores.length > 0 || x.ramped.length > 0 || s || z || com.some(function(e){ return e.min_up_time > 1 || e.min_down_time > 1; });
    d.p('The study finds the cheapest way to serve the demand' + (x.one ? ' of a single hour' : ' of all ' + x.H + ' hours' + (linked ? ' together, so that what happens in one hour counts in the next' : '. Nothing carries over from one hour to the next, so each hour is settled on its own')) + '. It chooses ' + R.list([x.gens.length > 0 && 'the output of ' + (x.gens.length === 1 ? 'the unit' : 'every unit'), x.uc && (x.com.length === 1 ? 'when a unit is switched on' : 'which units are switched on'), x.stores.length > 0 && 'when storage charges and discharges', x.links.length > 0 && 'what each HVDC link carries', !x.gens.length && !x.stores.length && !x.links.length && 'how much of the demand to leave unserved'].filter(Boolean)) + '.');
    d.h('The Least Cost');
    d.p('The total being minimised is the operating cost: what the units spend to generate' + (extra ? ', ' + R.list([s && 'what it takes to start them', z && 'what it takes to stop them', nl && 'what they spend while on whatever their output'].filter(Boolean)) : '') + (v ? ', and a set value for every megawatt-hour of demand left unserved' : '') + '. The cost of building the system is not part of it.',
      x.lossy.some(function(b){ return b.e.both; }) && 'The total also holds a token cost on what an HVDC link with losses carries, where it can carry both ways. The formula below leaves it out.');
    d.math('obj_' + (extra ? 'k' : kind) + (v ? 'v' : ''));
    if(extra){ d.p('The cost of one unit in one hour is made of these parts:'); d.math('unit_' + kind + '_' + extra); }
    d.where([['t', 'an hour, and the number of hours'], extra && ['k', 'cost of unit g in hour t'], ['p', 'output of unit g in hour t'], kind === 'm' ? ['m', 'marginal cost of the unit'] : ['c', 'the cost of an hour at that output, from the marginal cost of the unit'],
      s && ['S', 'cost of a start-up'], z && ['Z', 'cost of a shut-down'], nl && ['N', 'no-load cost, for each hour on'], extra && nl && ['u', 'whether the unit is on (1) or off (0)'], extra && (s || z) && ['yz', 'whether it starts, or stops, in that hour'], v && ['s', 'demand left unserved at bus b'], v && ['V', 'value of a megawatt-hour left unserved']]);
    if(x.curved.length) d.p('Where the marginal cost of a unit rises with its output, the cost of an hour is the area under that line. It is taken as ' + x.ED.CURVE_PIECES + ' straight pieces, filled from the cheapest up.');
    if(o.mode === 'edm' && x.gens.some(function(g){ return g.e.committable && g.e.stand_by_cost > 0; })) d.p('Every unit is on in every hour, so the no-load costs are the same whatever the dispatch. They are added to the total.');

    d.h('What Every Hour Must Respect');
    var bal = (x.stores.length ? 'd' : '') + (v ? 'v' : '') + (x.br.length ? 'f' : '');
    d.p((x.many ? 'At every bus and in every hour, what comes in equals what goes out:' : 'In every hour, what comes in at the bus equals what goes out:'));
    d.math('bal_' + bal);
    d.where([x.stores.length && ['pdis', 'power given out, and taken in, by storage at the bus'], v && ['s', 'demand left unserved'], ['D', 'demand at bus b in hour t'], x.br.length && ['f', 'power leaving the bus on a branch, negative when it arrives']]);
    if(x.wires.length){
      d.p('Power on lines and transformers follows a DC power flow. ' + (x.loops ? 'Where the network offers more than one path, power takes all of them at once, in shares set by reactance, so that around every closed loop:' : 'This network has no closed loop, so the balance at each bus settles the flow on every branch, and reactance makes no difference.'));
      if(x.loops){ d.math('loop'); d.where([['x', 'reactance of a branch, per unit on a common base'], ['f', 'flow on a branch, counted in one direction around the loop']]); }
    }
    if(x.limited.length){ d.p((x.wires.length && !o.limits ? 'Lines and transformers have no limit in this run. An HVDC link keeps its rating:' : x.limited.length < x.br.length ? 'No branch with a rating carries more than it:' : 'No branch carries more than its rating:')); d.math('limit'); d.where([['F', 'rating of a branch']]); }
    else if(x.wires.length) d.p(o.limits ? 'None of the branches has a rating, so none has a limit.' : 'The ratings of lines and transformers are not applied in this run.');
    if(x.links.length) d.p('An HVDC link carries what the dispatch asks of it, whatever the reactances around it' + (x.lossy.length ? ', and delivers what is sent less its losses' : '') + '.');
    var a = x.shaped.length ? 'a' : '';
    if(x.gens.length){
      if(x.uc){
        d.p('A unit that can be switched on and off gives nothing while it is off. While it is on, it stays between its minimum and its rating' + (a ? ', or what is available' : '') + ':');
        d.math('out_u' + a);
      }
      var rest = x.gens.filter(function(g){ return !g.status; }), stuck = x.fixedOn.length;
      if(rest.length){
        d.p((x.uc ? 'The other units are always on, and each stays between ' : 'Each unit stays between ') + (stuck ? 'its minimum' + (stuck < rest.length ? ', where it has one,' : '') : 'zero') + ' and its rating' + (a ? ', or what is available when that is less' : '') + ':');
        d.math((stuck ? 'out_m' : 'out_0') + a);
      }
      d.where([['P', 'rating of the unit'], (x.uc || stuck) && ['Pmin', 'its minimum stable output'], a && ['a', 'share of the rating available in that hour'], x.uc && !(extra && nl) && ['u', 'whether the unit is on (1) or off (0)']]);
    }
    var opened = 0, next = function(){ if(!opened++) d.h('From One Hour to the Next'); };
    if(x.uc){
      var up = any('min_up_time') && com.some(function(e){ return e.min_up_time > 1; }), dn = com.some(function(e){ return e.min_down_time > 1; });
      if(!x.one || s || z){
        next();
        d.p((x.lin ? 'Commitment is relaxed: a unit may be any fraction on, from 0 to 1. ' : '') + 'A unit that is on after being off has started, and one that is off after being on has stopped:');
        d.math('commit');
        if(!(extra && (s || z))) d.where([['yz', 'whether the unit starts, or stops, in that hour']]);
        if(up || dn){
          d.p('Once ' + (up && dn ? 'started or stopped, a unit stays that way for a minimum time:' : up ? 'started, a unit stays on for a minimum time:' : 'stopped, a unit stays off for a minimum time:'));
          if(up) d.math('uptime'); if(dn) d.math('downtime');
          d.where([up && ['Uu', 'minimum up time of the unit, in hours'], dn && ['W', 'minimum down time of the unit, in hours']]);
        }
      }
    }
    if(x.ramped.length && !x.one){
      next();
      d.p('The output of ' + (x.ramped.length === x.gens.length ? 'a unit' : 'a unit with a ramp limit') + ' can change only so much from one hour to the next:'); d.math('ramp');
      d.where([['R', 'ramp limits up and down, as a share of the rating an hour']]);
      if(x.ramped.some(function(g){ return g.status; })) d.p('A unit that starts can reach at most its minimum plus one hour of ramping, and falls from no more than that before it stops.');
    }
    if(x.stores.length){
      next();
      var loss = x.stores.some(function(s1){ return s1.e.eff < 1; });
      d.p('What a storage unit holds at the end of an hour is what it held before, plus what went in and less what came out.' + (loss ? ' The losses of a round trip are split evenly between the two:' : ''));
      d.math('soc');
      d.where([['e', 'energy held by storage unit i at the end of hour t'], ['pdis', 'power given out, and taken in'], ['eta', 'round-trip efficiency']]);
      d.p('It never holds more than its capacity or less than nothing, and neither flow passes its power rating.');
    }
    if(x.priced){
      d.h('Prices');
      d.p(x.many ? 'The price at a bus is what one more megawatt-hour used there in that hour would add to the lowest cost:' : 'The price in an hour is what one more megawatt-hour used in it would add to the lowest cost:');
      d.math('price'); d.where([['pi', 'price at bus b in hour t'], ['C', 'the lowest operating cost']]);
      if(/^fixed/.test(x.res.report.pricing)) d.p('Prices are worked out with the on-or-off schedule held as found. Start-up and no-load costs are therefore outside the price, and a unit held at its minimum does not set it. A unit that is off can set it only as the next one to start.');
      else if(x.lin) d.p('With units allowed to be partly on, a price includes the share of a start-up and of a minimum output that one more megawatt-hour would bring with it.');
    }
  }

  /* ── 3. Assumptions ── */
  function shapeWords(x, w, e, R){
    var ED = x.ED, H = x.H, start = x.o.start;
    if(ED.hasTs(e) && !(e.loc && !ED.locCovers(e, H, start))) return e.loc ? 'Weather' + (x.W && x.W.read(e.loc, ED.genType(e)).name ? ' at ' + x.W.read(e.loc, ED.genType(e)).name : ' at its location') : 'From a file, hour by hour';
    var p = ED.baseOf(e);
    if(Array.isArray(e.prof)) return p ? p.label + ', edited' : 'Set hour by hour';
    return p ? p.label : 'The same in every hour';
  }
  function assumptions(d, x, w, R){
    var o = x.o, ED = x.ED;
    d.p('The results rest on the following assumptions, all of which bear on this run. The inputs themselves are in {sec:Input Data}.');
    d.h('Time and Demand');
    var devs = x.loads.map(function(l){ return l.e; }).concat(x.shaped.map(function(g){ return g.e; })), fromFile = devs.filter(function(e){ return ED.hasTs(e) && !e.loc; });
    var plain = devs.filter(function(e){ return !ED.hasTs(e) || (e.loc && !ED.locCovers(e, x.H, o.start)); }), daily = plain.filter(function(e){ return ED.dailyOn(e); }), repeat = plain.filter(function(e){ return !ED.dailyOn(e) && Array.isArray(e.prof); });
    d.bullets([
      x.one ? 'The study covers one hour, beginning at ' + x.clock(0) + ' on ' + x.date(0, true) + ', and power is constant within it.' : 'Time moves in steps of one hour, and power is constant within a step. The ' + x.H + ' hours begin at ' + x.clock(0) + ' on ' + x.date(0, true) + '.',
      !x.one && x.peak > 0 && 'Demand' + (x.shaped.length ? ' and what weather-driven units can give are' : ' is') + ' known for every hour from the start, with no forecast error.',
      !x.one && x.uc && 'Nothing after the last hour counts, so a unit may be switched off late in the study although it would be needed soon after.',
      x.long && daily.length > 0 && (daily.length === devs.length ? 'Profiles' : 'The profiles of ' + w.names(daily.map(function(e){ return { nm: x.nm(e) }; }))) + ' follow the day of the week, by the calendar.',
      x.long && repeat.length > 0 && R.cap(w.names(repeat.map(function(e){ return { nm: x.nm(e) }; }))) + ' ' + (repeat.length === 1 ? 'repeats' : 'repeat') + ' the same day throughout.',
      x.shed ? 'Demand that cannot be served, or that would cost more than ' + w.sum(o.voll) + w.per + ' to serve, is left unserved and counted at that value.' : o.shed && x.peak > 0 ? 'Demand may be left unserved at ' + w.sum(o.voll) + w.per + '. In this run all of it is served.' : x.peak > 0 && 'All of the demand has to be served, whatever it costs.'
    ]);
    if(x.gens.length){
      d.h(x.stores.length ? 'Generating Units and Storage' : 'Generating Units');
      var idle = x.gens.filter(function(g){ return g.e.committable || g.e.p_min_pu > 0; }), init1 = x.com.filter(function(g){ return g.e.init; }), init0 = x.com.filter(function(g){ return !g.e.init; });
      var one = function(list){ return list.length === 1 && R.verb(list[0].nm, 1, 2) === 1; }, are = function(list){ return one(list) ? 'is' : 'are'; }, single = function(list, rest){ return one(list) || (!rest.length && x.com.length > 1); };
      var up = x.com.some(function(g){ return g.e.min_up_time > 1; }), dn = x.com.some(function(g){ return g.e.min_down_time > 1; });
      d.bullets([
        x.mode === 'uc' && x.uc && (x.com.length === x.gens.length && x.com.length > 1 ? 'Every unit is' : R.cap(w.names(x.com)) + ' ' + are(x.com)) + ' either on or off' + (x.one ? '' : ' in each hour') + '.',
        x.lin && 'Units may be partly on, so a minimum output or a start-up can be shared out. The cost is the lowest that any schedule could reach, and prices tend to be higher than with whole units.',
        x.mode === 'edm' && (x.gens.length === 1 ? 'The unit' : 'Every unit') + ' is on in every hour, so there are no start-ups and no minimum up or down times' + (x.fixedOn.length ? '. ' + (x.gens.length === 1 ? 'It' : 'A unit with a minimum output') + ' never runs below ' + (x.gens.length === 1 ? 'its minimum output' : 'it') : '') + '.',
        x.mode === 'ed' && idle.length > 0 && (x.gens.length === 1 ? 'The unit' : 'Every unit') + ' can run anywhere from zero to its rating. Minimum outputs, start-up costs and minimum up and down times are left out.',
        x.uc && x.fixedOn.length > 0 && R.cap(w.names(x.fixedOn)) + ' cannot be switched off and never ' + (one(x.fixedOn) ? 'runs below its' : 'run below their') + ' minimum.',
        x.uc && !x.one && [init1.length && (!init0.length && x.com.length > 1 ? 'Every unit that can be switched off' : R.cap(w.names(init1))) + (single(init1, init0) ? ' enters' : ' enter') + ' the first hour already on' + (up ? ', having met ' + (single(init1, init0) ? 'its' : 'their') + ' minimum up time' : '') + '.',
          init0.length && (!init1.length && x.com.length > 1 ? 'Every unit that can be switched off' : R.cap(w.names(init0))) + (single(init0, init1) ? ' enters ' : ' enter ') + (init1.length ? 'it' : 'the first hour') + ' off' + (dn ? ', having met ' + (single(init0, init1) ? 'its' : 'their') + ' minimum down time' : '') + '.'].filter(Boolean).join(' '),
        x.sited.length > 0 && R.cap(w.names(x.sited)) + ' ' + (x.sited.length === 1 ? R.verb(x.sited[0].nm, 'follows', 'follow') : 'follow') + ' the weather of the same dates in ' + yearsOf(x, R) + ' {ref:power}, hour by hour, after the losses of a typical installation.',
        x.unsited.length > 0 && 'No weather was available for ' + w.names(x.unsited) + ', which ' + (x.unsited.length === 1 ? 'runs' : 'run') + ' on ' + (x.unsited.length === 1 ? 'its' : 'their') + ' hourly shape instead.',
        x.curved.length > 0 && 'A marginal cost that rises with output is followed in ' + ED.CURVE_PIECES + ' straight pieces, so a price can step from one piece to the next.',
        'No unit fails, and none is held back as a reserve.',
        x.unrated.filter(function(e){ return e.c === 'Generator'; }).length > 0 && R.cap(w.names(x.unrated.filter(function(e){ return e.c === 'Generator'; }).map(function(e){ return { nm: x.nm(e) }; }))) + ' ' + (x.unrated.filter(function(e){ return e.c === 'Generator'; }).length === 1 ? 'has' : 'have') + ' no rating and so no output.'
      ]);
    }
    if(x.stores.length){
      var cyc = x.stores.filter(function(s){ return s.e.cyclic; });
      if(!x.gens.length) d.h('Storage');
      d.bullets([
        x.stores.some(function(s){ return s.e.eff < 1; }) && 'Half of the round-trip loss is taken on the way in and half on the way out. Nothing is lost while energy is held.',
        cyc.length > 0 && (cyc.length === x.stores.length ? (cyc.length === 1 ? cyc[0].nm : 'Every storage unit') : R.cap(w.names(cyc))) + ' ' + (cyc.length === 1 ? R.verb(cyc[0].nm, 'ends', 'end') : cyc.length === x.stores.length ? 'ends' : 'end') + ' with as much energy as at the start. How much that is follows from the lowest cost.',
        x.stores.some(function(s){ return !s.e.cyclic && s.start > 0; }) && 'What ' + w.names(x.stores.filter(function(s){ return !s.e.cyclic && s.start > 0; })) + ' ' + (x.stores.filter(function(s){ return !s.e.cyclic && s.start > 0; }).length === 1 ? R.verb(x.stores.filter(function(s){ return !s.e.cyclic && s.start > 0; })[0].nm, 'holds', 'hold') : 'hold') + ' at the start costs nothing.',
        cyc.length < x.stores.length && 'Energy left in ' + w.names(x.stores.filter(function(s){ return !s.e.cyclic; })) + ' at the end has no value in the result.',
        'Charging and discharging bring no cost of wear.'
      ]);
    }
    if(x.br.length || x.many){
      d.h('The Network');
      d.bullets([
        x.wires.length > 0 && 'The power flow is a DC one: every voltage is at its nominal value, there are no losses, and reactive power is left out.',
        x.wires.length > 0 && !o.limits && 'Lines and transformers can carry any flow.',
        x.wires.length > 0 && o.limits && x.limited.length < x.br.length && (x.limited.length ? R.cap(R.count(x.br.length - x.limited.length)) + ' of the ' + R.count(x.br.length) + ' branches ' + (x.br.length - x.limited.length === 1 ? 'has' : 'have') + ' no limit.' : 'No branch has a limit.'),
        x.limited.length > 0 && 'Limits hold with every branch in service. The dispatch is not tested against the loss of one.',
        x.lossy.length > 0 && 'An HVDC link loses a fixed share of what it sends, and none while idle.' + (x.lossy.some(function(b){ return b.e.both; }) ? ' One that carries power both ways has a token cost of ' + w.sum1(ED.LINK_EPS) + w.per + ', which keeps it from doing so at the same time.' : ''),
        x.areas > 1 && 'The buses form ' + R.count(x.areas) + ' systems with nothing between them. Each balances alone.',
        x.adrift.length > 0 && R.cap(w.names(x.adrift.map(function(e){ return { nm: x.nm(e) }; }))) + ' ' + (x.adrift.length === 1 ? 'is' : 'are') + ' not connected to a bus and ' + (x.adrift.length === 1 ? 'takes' : 'take') + ' no part.'
      ]);
    }
    d.h('Prices');
    d.bullets([
      x.priced ? 'Prices are costs, not the outcome of a market. There are no bids' + (x.uc && !x.lin ? ', no payment for capacity and no payment for start-ups that the price does not recover.' : ' and no payment for capacity.') : 'No prices are given: with the schedule held as found, they could not be worked out.',
      x.res.report.pricing === 'fixed-noramp' && 'Ramp limits are left out of the prices, though not of the schedule.',
      'Costs are those of running the units alone, in the money of the inputs. Fixed and building costs are left out.'
    ]);
  }
  function yearsOf(x, R){ var y = {}; x.sited.forEach(function(g){ y[x.W.read(g.e.loc, g.kind).yr] = 1; }); return R.list(Object.keys(y)); }

  /* ── 4. Input Data ── */
  // The rows a long table keeps, and what its note says of the rest.
  function some(rows, rank, what, R){
    if(rows.length <= KEEP) return { rows: rows, note: '' };
    return { rows: rows.slice().sort(rank).slice(0, KEEP), note: '{here} lists the ' + KEEP + ' ' + what + '. The other ' + R.count(rows.length - KEEP) + (rows.length - KEEP === 1 ? ' is' : ' are') + ' left out.' };
  }
  var LEFT = function(h){ return { head: h, left: true }; }, NUM = function(h){ return { head: h }; };
  // A table whose columns may be absent: cols are [column, cell(row), keep].
  function table(d, key, caption, rows, cols, note, foot){
    cols = cols.filter(function(c){ return c[2] !== false; }).map(function(c){
      // The head of a column of money says which: the figures under it go without.
      if(!MONEY || c[0].left || c[0].head.indexOf(MONEY) < 0) return c;
      var bare = function(v){ return String(v).split(MONEY).join(''); };
      return [c[0], function(r){ return bare(c[1](r)); }, true, c[3] === undefined ? undefined : bare(c[3])];
    });
    // Under a table long enough to end a page, a note could be left alone on the next: it is said before.
    if(note && rows.length > 14){ d.p(note.replace('{here}', '{tab:' + key + '}')); note = ''; }
    d.table(key, { caption: caption, cols: cols.map(function(c){ return c[0]; }), rows: rows.map(function(r){ return cols.map(function(c){ return c[1](r); }); }).concat(foot ? [cols.map(function(c){ return c[3] === undefined ? '' : c[3]; })] : []), total: foot ? 1 : 0, note: note || '' });
  }
  function inputs(d, x, w, R){
    var o = x.o, ED = x.ED, B = function(e){ return ED.nameOf(x.by[e.bus]); }, $ = x.C ? x.C + '/MWh' : 'per MWh', cur = x.C ? ' (' + x.C + ')' : '';
    d.p('This section holds what the run was given, as it was entered. Power is in megawatts (MW)' + (x.C ? ' and money in ' + x.C : '') + '.');
    if(published(x)) d.p('The network is the PJM five-bus system {ref:pjm}: its lines, units and costs are as published, and so are its loads at their peak.');
    d.h('The Study');
    var kv = x.buses.map(function(b){ return b.v_nom; }).filter(function(v, i, a){ return a.indexOf(v) === i; });
    d.pairs([x.name && ['System', x.name],
      ['Problem', x.mode === 'uc' ? 'Unit commitment, units on or off' : x.mode === 'lin' ? 'Unit commitment, relaxed' : x.mode === 'edm' ? 'Economic dispatch' : 'Economic dispatch, no minimum output'],
      ['Horizon', (x.one ? 'One hour' : x.H + ' hours') + ' from ' + x.clock(0) + ', ' + DAYS[(x.at(0).getUTCDay() + 6) % 7] + ' ' + x.date(0, true)],
      ['Buses', R.count(x.buses.length).replace(/^./, function(c){ return c.toUpperCase(); }) + (kv.length === 1 ? ', at ' + w.typed(kv[0]) + ' kV' : '')],
      x.wires.length > 0 && ['Line and transformer limits', o.limits ? 'Applied' : 'Not applied'],
      x.peak > 0 && ['Demand left unserved', o.shed ? 'Allowed, at ' + w.sum(o.voll) + ' a MWh' : 'Not allowed']]);
    if(kv.length > 1){ var bs = some(x.buses, function(a, b){ return b.v_nom - a.v_nom; }, 'buses of the highest voltage', R); table(d, 'inBus', 'Buses', bs.rows, [[LEFT('Bus'), x.nm], [NUM('Nominal voltage\n(kV)'), function(b){ return w.typed(b.v_nom); }]], bs.note); }

    if(x.gens.length){
      d.h(x.stores.length ? 'Generating Units and Storage' : 'Generating Units');
      var gs = some(x.gens, function(a, b){ return b.e.p_nom - a.e.p_nom; }, 'largest units', R), minOn = x.fixedOn.length || x.uc && x.com.some(function(g){ return g.e.p_min_pu > 0; });
      var kindOf = function(g){ return g.kind === 'grid' ? 'External grid' : g.kind === 'pv' ? 'Solar' : g.kind === 'wind' ? 'Wind' : 'Generator'; }, kinds = x.gens.some(function(g){ return g.kind; });
      table(d, 'inUnits', 'Generating units', gs.rows, [
        [LEFT('Unit'), function(g){ return g.nm; }], [LEFT('Kind'), kindOf, kinds], [LEFT('Bus'), function(g){ return B(g.e); }, x.many],
        [NUM('Rating\n(MW)'), function(g){ return w.typed(g.e.p_nom); }],
        [NUM('Minimum\n(% of rating)'), function(g){ return g.status || ED.alwaysOn(g.e, o.mode) ? w.typed(100 * g.e.p_min_pu) : '0'; }, !!minOn],
        [NUM('Marginal cost\n(' + $ + ')'), function(g){ return g.curve ? w.sum(ED.mcAt(g.e, 0)) + ' to ' + w.sum(ED.mcAt(g.e, g.e.p_nom)) : w.sum(g.e.marginal_cost); }],
        [NUM('Ramp up\n(%/h)'), function(g){ return g.e.ramp_limit_up < 1 ? w.typed(100 * g.e.ramp_limit_up) : 'no limit'; }, !x.one && x.ramped.length > 0],
        [NUM('Ramp down\n(%/h)'), function(g){ return g.e.ramp_limit_down < 1 ? w.typed(100 * g.e.ramp_limit_down) : 'no limit'; }, !x.one && x.ramped.length > 0]
      ], [gs.note, x.curved.length ? 'A range of marginal costs goes from an output of zero to the full rating.' : ''].filter(Boolean).join(' '));
      if(x.curved.length) table(d, 'inCurve', 'Marginal costs that rise with output', x.curved.slice(0, KEEP), [[LEFT('Unit'), function(g){ return g.nm; }], [LEFT('Marginal cost'), function(g){ return g.e.mcurve === 'lin' ? 'a + 2bP' : 'a + 2bP + 3cP²'; }],
        [NUM('a'), function(g){ return w.typed(g.e.marginal_cost); }], [NUM('b'), function(g){ return fine(g.e.marginal_cost_quadratic); }], [NUM('c'), function(g){ return g.e.mcurve === 'quad' ? fine(g.e.marginal_cost_cubic) : '–'; }, x.curved.some(function(g){ return g.e.mcurve === 'quad'; })]], 'P is the output in MW.');
      var burn = x.uc ? x.com : o.mode === 'edm' ? x.gens.filter(function(g){ return g.e.committable && g.e.stand_by_cost > 0; }) : [];
      if(burn.length){
        var cs = some(burn, function(a, b){ return b.e.p_nom - a.e.p_nom; }, 'largest of them', R), any = function(k){ return x.uc && burn.some(function(g){ return g.e[k] > 0; }); };
        table(d, 'inCom', x.uc ? 'Units that can be switched on and off' : 'No-load costs', cs.rows, [
          [LEFT('Unit'), function(g){ return g.nm; }],
          [NUM('Start-up\ncost' + cur), function(g){ return w.sum(g.e.start_up_cost); }, any('start_up_cost')], [NUM('Shut-down\ncost' + cur), function(g){ return w.sum(g.e.shut_down_cost); }, any('shut_down_cost')],
          [NUM('No-load cost' + '\n(' + (x.C || 'cost') + '/h)'), function(g){ return w.sum(g.e.stand_by_cost); }, burn.some(function(g){ return g.e.stand_by_cost > 0; })],
          [NUM('Minimum\nup time (h)'), function(g){ return String(g.e.min_up_time); }, any('min_up_time')], [NUM('Minimum\ndown time (h)'), function(g){ return String(g.e.min_down_time); }, any('min_down_time')],
          [LEFT('Before the\nfirst hour'), function(g){ return g.e.init ? 'On' : 'Off'; }, x.uc]], cs.note);
      }
      var av = x.gens.filter(function(g){ return g.shaped; });
      if(av.length){
        d.p('{tab:inAvail} gives the share of the rating that is available through the hours.');
        table(d, 'inAvail', 'Availability', av.slice(0, KEEP), [[LEFT('Unit'), function(g){ return g.nm; }], [LEFT('Profile'), function(g){ return shapeWords(x, w, g.e, R); }], [LEFT('Day to day'), function(g){ return dayWords(x, g.e); }, x.long && av.some(function(g){ return !ED.hasTs(g.e); })],
          [NUM('Lowest\n(% of rating)'), function(g){ return R.group(100 * Math.min.apply(null, g.avail) / g.e.p_nom, 1); }], [NUM('Highest\n(% of rating)'), function(g){ return R.group(100 * Math.max.apply(null, g.avail) / g.e.p_nom, 1); }], [NUM('Mean\n(% of rating)'), function(g){ return R.group(100 * g.had / x.H / g.e.p_nom, 1); }]],
          av.length > KEEP ? 'The first ' + KEEP + ' of ' + av.length + ' units.' : '');
      }
      if(x.sited.length){
        d.p('Solar and wind output comes from hourly weather at the places in {tab:inSite}.');
        table(d, 'inSite', 'Where the weather comes from', x.sited.slice(0, KEEP), [[LEFT('Unit'), function(g){ return g.nm; }], [LEFT('Place'), function(g){ var l = x.W.read(g.e.loc, g.kind), at = coord(l); return l.name ? l.name + '\n' + at : at; }], [NUM('Weather\nyear'), function(g){ return String(x.W.read(g.e.loc, g.kind).yr); }],
          [LEFT('Installation'), function(g){ var l = x.W.read(g.e.loc, g.kind); return g.kind === 'pv' ? (l.trk === 'fix' ? 'Panels fixed at ' + x.W.tiltOf(l) + '°' : l.trk === '2ax' ? 'Two-axis tracking' : 'Single-axis tracking') + '\nDC to AC ratio ' + l.ilr : 'Hub at ' + l.hub + ' m\n' + l.ci + ' to ' + l.co + ' m/s, rated at ' + l.vr; }]], 'Hourly weather from NASA POWER {ref:power}.');
      }
    }

    if(x.stores.length){
      if(!x.gens.length) d.h('Storage');
      var st = some(x.stores, function(a, b){ return b.cap - a.cap; }, 'largest storage units', R);
      table(d, 'inStores', 'Storage', st.rows, [[LEFT('Storage unit'), function(s){ return s.nm; }], [LEFT('Bus'), function(s){ return B(s.e); }, x.many], [NUM('Power\n(MW)'), function(s){ return w.typed(s.e.p_nom); }], [NUM('Hours at\nfull power'), function(s){ return w.typed(s.e.max_hours); }], [NUM('Capacity\n(MWh)'), function(s){ return w.typed(+s.cap.toFixed(2)); }], [NUM('Round trip\n(%)'), function(s){ return w.typed(+(100 * s.e.eff).toFixed(2)); }], [LEFT('Charge at the start'), function(s){ return s.e.cyclic ? 'As at the end' : w.typed(+(100 * s.e.soc0).toFixed(1)) + '% of capacity'; }]], st.note);
    }

    if(x.loads.length){
      d.h('Demand');
      var ls = some(x.loads, function(a, b){ return b.e.p_set - a.e.p_set; }, 'largest loads', R);
      table(d, 'inLoads', 'Loads', ls.rows, [[LEFT('Load'), function(l){ return l.nm; }], [LEFT('Bus'), function(l){ return B(l.e); }, x.many], [NUM('Peak\n(MW)'), function(l){ return w.typed(l.e.p_set); }], [LEFT('Hourly profile'), function(l){ return shapeWords(x, w, l.e, R); }], [LEFT('Day to day'), function(l){ return dayWords(x, l.e); }, x.long && x.loads.some(function(l){ return !ED.hasTs(l.e); })]],
        [ls.note, 'The peak is the size of the load at 100% of its profile.'].filter(Boolean).join(' '));
    }
    // Profiles the reader drew, hour by hour, and days of the week of their own.
    var drawn = x.loads.concat(av || []).filter(function(q){ return Array.isArray(q.e.prof) && !(ED.hasTs(q.e) && !(q.e.loc && !ED.locCovers(q.e, x.H, o.start))); });
    if(drawn.length){
      var kept = drawn.slice(0, 7), list = []; for(var h = 0; h < 24; h++) list.push(h);
      d.p('{tab:inProf} holds the profile' + (drawn.length === 1 ? '' : 's') + ' set by hand.');
      table(d, 'inProf', 'Hourly profiles, in % of the peak or the rating', list, [[LEFT('Hour'), function(t){ return two(t) + ':00'; }]].concat(kept.map(function(q){ var v = ED.hourShape(q.e); return [NUM(q.nm), function(t){ return w.typed(+(100 * v[t]).toFixed(1)); }]; })),
        [drawn.length > 7 ? 'The first 7 of ' + drawn.length + ' profiles set by hand.' : '', kept.some(function(q){ var p = ED.baseOf(q.e); return p && p.w; }) && x.long ? 'On a weekend the built-in weekend day is moved by the same changes.' : ''].filter(Boolean).join(' '));
    }
    var week = x.loads.concat(av || []).filter(function(q){ return !ED.hasTs(q.e) && Array.isArray(q.e.dprof) && ED.dailyOn(q.e); }).slice(0, KEEP);
    if(week.length) table(d, 'inWeek', 'Daily factors, in % of the hourly profile', week, [[LEFT('Profile of'), function(q){ return q.nm; }]].concat(DAYS.map(function(n, k){ return [NUM(n.slice(0, 3)), function(q){ return w.typed(+(100 * q.e.dprof[k]).toFixed(1)); }]; })));

    if(x.br.length){
      d.h('Branches');
      var ends = [[LEFT('From'), function(b){ return x.busName(b.e.bus0); }], [LEFT('To'), function(b){ return x.busName(b.e.bus1); }]], lines = x.wires.filter(function(b){ return b.e.c === 'Line'; }), trs = x.wires.filter(function(b){ return b.e.c === 'Transformer'; });
      var limit = function(b){ return isFinite(b.r.rating) ? w.typed(+b.r.rating.toFixed(1)) : 'none'; }, big = function(a, b){ return (isFinite(b.r.rating) ? b.r.rating : 0) - (isFinite(a.r.rating) ? a.r.rating : 0); };
      if(lines.length){
        var ln = some(lines, big, 'lines with the highest limits', R), known = lines.every(function(b){ return !b.e.type || ED.lineType(b.e); }), typed = lines.filter(function(b){ return b.e.type && (ED.lineType(b.e) || !known); });
        table(d, 'inLines', 'Lines', ln.rows, [[LEFT('Line'), function(b){ return b.nm; }]].concat(ends, [[NUM('Reactance\n(Ω)'), function(b){ return w.typed(+ED.lineX(b.e).toFixed(4)); }, known], [NUM('Limit\n(MW)'), limit, o.limits]]), ln.note);
        if(typed.length) table(d, 'inTypes', 'Lines of a standard type', typed.slice(0, KEEP), [[LEFT('Line'), function(b){ return b.nm; }], [LEFT('Type'), function(b){ return b.e.type; }], [NUM('Length\n(km)'), function(b){ return w.typed(b.e.length); }], [NUM('Circuits'), function(b){ return String(b.e.num_parallel); }]], 'Data for 50 Hz. The limit is √3 × voltage × rated current × circuits.');
      }
      if(trs.length){ var tn = some(trs, big, 'largest transformers', R); table(d, 'inTrs', 'Transformers', tn.rows, [[LEFT('Transformer'), function(b){ return b.nm; }]].concat(ends, [[NUM('Reactance\n(p.u.)'), function(b){ return w.typed(b.e.x); }], [NUM('Rating\n(MVA)'), function(b){ return w.typed(b.e.s_nom); }]]), tn.note); }
      if(x.links.length){ var lk = some(x.links, big, 'largest links', R); table(d, 'inLinks', 'HVDC links', lk.rows, [[LEFT('Link'), function(b){ return b.nm; }]].concat(ends, [[LEFT('Direction'), function(b){ return b.e.both ? 'Both ways' : 'One way'; }], [NUM('Rating\n(MW)'), function(b){ return w.typed(b.e.p_nom); }], [NUM('Efficiency\n(%)'), function(b){ return w.typed(+(100 * b.e.efficiency).toFixed(2)); }]]), lk.note); }
    }
  }
  function fine(v){ return String(+(+v).toPrecision(6)).replace('-', '−'); }
  function dayWords(x, e){ var ED = x.ED; return ED.hasTs(e) && !(e.loc && !ED.locCovers(e, x.H, x.o.start)) ? 'In the hours themselves' : Array.isArray(e.dprof) && ED.dailyOn(e) ? 'Set by weekday' : ED.dailyOn(e) ? (ED.baseOf(e).kind === 'load' ? 'By weekday' : 'Changing weather') : 'The same every day'; }
  function coord(l){ return Math.abs(l.lat).toFixed(2) + '°\u00a0' + (l.lat < 0 ? 'S' : 'N') + ', ' + Math.abs(l.lon).toFixed(2) + '°\u00a0' + (l.lon < 0 ? 'W' : 'E'); }

  /* ── 5. Results ── */
  // Said where the rounded parts of a table miss its rounded total.
  var ROUNDED = 'Figures are rounded and may not add up to the total.';
  function rounded(parts, dp){ var k = Math.pow(10, dp), q = function(v){ return Math.round(v * k); }; return total(parts.map(q)) === q(total(parts)) ? '' : ROUNDED; }
  function missed(columns, dp){ return columns.some(function(c){ return c && rounded(c, dp); }) ? ROUNDED : ''; }
  function shares(parts, w){ var s = total(parts.map(function(v){ return v ? parseFloat(w.pct(v).replace(/^[^\d]*/, '')) : 0; })); return Math.abs(s - 100) < 0.01 || !isFinite(s) ? '' : 'Shares are rounded and may not add up to 100%.'; }
  function results(d, x, w, R, pics){
    var H = x.H, T = x.T, ED = x.ED, h = x.peakAt, cur = x.C ? x.C : 'cost', $ = x.C ? x.C + '/MWh' : 'per MWh', L = function(k, f){ return [NUM(k), f]; };
    var same = function(v, a, tol){ return hours(H, function(t){ return Math.abs(a[t] - v) <= tol; }); }, first = function(at){ return at.length > 1 ? 'first at ' : 'at '; };
    var busy = x.peak > 0 && !x.one && x.peak - x.low >= 0.005 * x.peak, each = x.gens.length === 1 ? 'the unit' : 'each unit', wires = x.br.length > 0, priced = x.priced && !(x.one && x.uniform);
    d.p('This section starts with the system ' + (x.one ? 'in the hour studied' : busy ? 'at its busiest hour' : 'in the first hour') + ' and goes on to ' + R.list([x.gens.length > 0 && 'what ' + each + ' gives', priced && 'prices', wires && 'the load on the network', x.uc && !x.one && 'which units are on', x.stores.length && 'storage'].filter(Boolean)) + (x.one ? '.' : ' over the ' + w.span + '.'));
    var ran = x.gens.filter(function(g){ return g.ran.length; }).length, box = [{ label: 'Operating cost', value: w.money(x.cost).length > 13 ? R.money(x.cost, x.C) : w.money(x.cost), sub: T.energy > 0 && x.cost > 0 && x.shed < 0.5 * x.demand ? w.price(x.cost / T.energy) + ' per MWh served' : w.over }];
    if(x.priced && isFinite(x.avg)) box.push({ label: 'Average price', value: w.price(x.avg), sub: x.steady ? 'per MWh, ' + (x.one ? (x.many ? 'at every bus' : 'in the hour') : 'in every hour') : 'per MWh, from ' + w.price(x.lo) + ' to ' + w.price(x.hi) });
    var up1 = x.com.filter(function(g){ return g.on > 1e-3; }).length;
    if(x.uc) box.push({ label: 'Start-ups', value: R.group(T.starts, x.lin ? 1 : 0), sub: x.lin ? 'a part start counts as a fraction' : x.com.length === 1 ? 'the one unit that can start ' + (up1 ? 'ran' : 'did not run') : up1 + ' of ' + x.com.length + ' units that can start ran' });
    else if(x.gens.length) box.push({ label: 'Units running', value: ran + ' of ' + x.gens.length, sub: x.one ? 'in the hour' : 'at some point ' + w.over });
    if(x.shed) box.push({ label: 'Unserved demand', value: w.mwh(x.shed), sub: w.pct(x.shed / x.demand) + ' of all demand' });
    else if(x.limited.length) box.push(x.jammed.length ? { label: 'Branch at its limit', value: x.one ? 'Yes' : x.jammed[0].full.length + ' of ' + H + ' h', sub: x.jammed[0].nm } : { label: 'Fullest branch', value: w.fill(x.fullest.share), sub: x.fullest.nm + ', of its limit' });
    if(box.length < 4) box.push({ label: 'Peak demand', value: w.mw(x.peak), sub: x.one ? 'in the hour' : !x.peak ? 'none to serve' : busy ? w.at(h) : 'in every hour' });
    d.metrics(box.slice(0, 4));

    /* The diagram */
    d.h(x.one ? 'The System in the Hour Studied' : busy ? 'The System at Its Busiest Hour' : 'The System in the First Hour');
    d.p('{fig:net} shows the system ' + w.at(h) + (busy ? ', when demand is highest' : '') + (pics.net.bare ? '. It is too large for every figure to be written on it.' : ': what ' + (x.gens.length ? each + ' gives' : 'each part of it does') + (x.br.length ? ', the flow on each branch' : '') + (x.priced ? ' and the price' + (x.many ? ' at each bus' : '') : '') + '.') + (x.br.length ? ' Arrows point the way the power flows.' : ''));
    d.fig('net', pics.net, 'The system ' + w.at(h) + (pics.net.bare ? '' : ', power in MW' + (x.priced && x.C ? ' and prices in ' + $ : '')));
    var on = x.gens.filter(function(g){ return g.p[h] > 1e-3; }).sort(function(a, b){ return b.p[h] - a.p[h]; }), out = x.stores.filter(function(s){ return s.p[h] > 1e-3; }), full = x.limited.filter(function(b){ return b.load[h] >= 99.95; }), most = x.limited.slice().sort(function(a, b){ return b.load[h] - a.load[h]; })[0];
    var evens = on.filter(function(g){ return on[0].p[h] - g.p[h] < 0.0005 * x.peak; });
    var np = x.priced ? x.P.slice().sort(function(a, b){ return a.v[h] - b.v[h]; }) : [], nl = np[0], nh = np[np.length - 1];
    d.p(x.peak > 0 && 'Demand is ' + w.mw(x.peak) + ' in that hour.',
      evens.length > 1 && R.cap(w.names(evens)) + ' each give ' + w.mw(on[0].p[h]) + (on.length > evens.length ? ', more than any other unit' : '') + '.',
      on.length > 0 && evens.length < 2 && R.cap(on[0].nm) + ' ' + R.verb(on[0].nm, 'gives', 'give') + ' ' + w.mw(on[0].p[h]) + (atFull(on[0], h) ? ', all ' + R.verb(on[0].nm, 'it has', 'they have') : ' of a possible ' + w.mw(on[0].avail[h])) + (on.length === 2 ? ', and ' + on[1].nm + ' ' + w.mw(on[1].p[h]) : on.length === 3 ? ', ' + on[1].nm + ' ' + w.mw(on[1].p[h]) + ' and ' + on[2].nm + ' ' + w.mw(on[2].p[h]) : on.length > 3 ? '. The next largest is ' + on[1].nm + ', with ' + w.mw(on[1].p[h]) : '') + '.',
      out.length > 0 && R.cap(w.names(out)) + ' ' + (out.length === 1 ? R.verb(out[0].nm, 'adds', 'add') : 'add') + ' ' + w.mw(total(out.map(function(s){ return s.p[h]; }))) + ' from storage.',
      T.shed[h] > 1e-3 && (on.length || out.length ? 'The other ' + w.mw(T.shed[h]) + ' of demand goes unserved.' : 'None of it is served.'));
    d.p(full.length ? R.cap(full.length <= 3 ? R.list(full.map(w.branch)) : R.count(full.length) + ' branches') + ' ' + (full.length === 1 ? 'is' : 'are') + ' at ' + (full.length === 1 ? 'its' : 'their') + ' limit.' : most && most.load[h] >= 0.5 && 'The fullest branch is ' + w.branch(most) + ', at ' + w.fill(most.load[h]) + ' of its limit.',
      x.priced && (!x.many ? 'One more megawatt-hour in that hour would cost ' + w.price(np[0].v[h]) + '.' : nh.v[h] - nl.v[h] < 0.01 ? 'The price is ' + w.price(nl.v[h]) + ' at every bus.' :
        'Power is cheapest at ' + tied(np, nl.v[h], h, w) + ', at ' + w.price(nl.v[h]) + w.per + ', and dearest at ' + tied(np, nh.v[h], h, w) + ', at ' + w.price(nh.v[h]) + '.'));

    /* Dispatch */
    d.h('Dispatch');
    if(pics.disp) { d.p('{fig:disp} ' + (!x.gens.length ? 'shows what storage gives and takes' : x.gens.length === 1 ? 'shows what the unit gives' : 'stacks what each unit gives') + ', hour by hour, under the line of demand.' + (x.gens.length > STACK ? ' Beyond the ' + (STACK - 1) + ' units that give the most, the rest are drawn as one.' : '') + (x.cut ? ' The panel below it holds what was available and not used.' : '')); d.fig('disp', pics.disp, 'Dispatch' + (x.cut ? ' and curtailment' : '') + ' ' + w.over); }
    var lows = same(x.low, x.D, 0.0005 * x.peak), highs = same(x.peak, x.D, 0.0005 * x.peak), swing = x.peak - x.low;
    if(x.peak > 0 && !x.one){
      var up = x.gens.map(function(g){ return { nm: g.nm, by: g.p[h] - g.p[x.lowAt] }; }).concat(x.stores.map(function(s){ return { nm: s.nm, by: s.p[h] - s.p[x.lowAt] }; })).sort(function(a, b){ return b.by - a.by; });
      d.p(swing < 0.005 * x.peak ? 'Demand stays at ' + w.mw(x.peak) + ' throughout, ' + w.mwh(x.demand) + ' in all.' : 'Demand is lowest ' + first(lows) + w.hour(x.lowAt) + ', at ' + w.mw(x.low) + ', and peaks ' + first(highs) + w.hour(h) + ', at ' + w.mw(x.peak) + '. It comes to ' + w.mwh(x.demand) + ' ' + w.over + '.',
        swing >= 0.05 * x.peak && up.length > 1 && up[0].by > 0.05 * swing && up[0].by - up[1].by > 0.01 * swing && (h > x.lowAt ? 'Between those two hours, ' + up[0].nm + ' ' + R.verb(up[0].nm, 'raises its', 'raise their') : 'From the peak to the lowest hour, ' + up[0].nm + ' ' + R.verb(up[0].nm, 'lowers its', 'lower their')) + ' output the most, by ' + w.mw(up[0].by) + '.');
    }
    var flat = x.gens.filter(function(g){ return g.ran.length && hours(H, function(t){ return atFull(g, t); }).length === H; });
    var a = x.byEnergy[0], b = x.byEnergy[1], lead = a ? level(x.byEnergy, x.gen) : [];
    d.p(x.gen > 0 && x.gens.length > 1 && a.en > 0 && (b.en > 1e-3 ? (lead.length > 1 ? R.cap(w.names(lead)) + ' give the most energy, ' + (Math.abs(lead[0].en - lead[lead.length - 1].en) < 1 ? w.mwh(a.en) + ' each' : 'between ' + w.mwhT(lead[lead.length - 1].en) + ' and ' + w.mwh(a.en) + ' each') + '.' : R.cap(a.nm) + ' ' + R.verb(a.nm, 'gives', 'give') + ' the most energy, ' + w.mwh(a.en) + ', followed by ' + b.nm + ' with ' + w.mwh(b.en) + '.') : R.cap(a.nm) + ' ' + R.verb(a.nm, 'is', 'are') + ' the only ' + R.verb(a.nm, 'unit', 'units') + ' to run, with ' + w.mwh(a.en) + '.'),
      flat.length > 0 && !x.one && (flat.length === ran && ran > 1 ? 'Every unit that runs gives all it can in every hour.' : (ran === 1 && x.gens.length > 1 ? R.verb(flat[0].nm, 'It', 'They') : R.cap(w.names(flat))) + ' ' + (flat.length === 1 ? R.verb(flat[0].nm, 'gives', 'give') : 'give') + ' all ' + (flat.length === 1 && R.verb(flat[0].nm, 1, 2) === 1 ? 'it' : 'they') + ' can in every hour.'));
    if(x.cut){
      var worst = x.cutAt.slice().sort(function(p, q){ return sumCut(x, q) - sumCut(x, p); })[0], had = total(x.cutters.map(function(g){ return g.had; }));
      d.p(R.cap(w.names(x.cutters)) + ' ' + (x.cutters.length === 1 ? R.verb(x.cutters[0].nm, 'leaves', 'leave') : 'leave') + ' ' + w.mwh(x.cut) + ' unused of the ' + w.mwh(had) + ' available, ' + w.pct(x.cut / had) + '.',
        !x.one && 'This happens in ' + w.of(x.cutAt.length) + ', and the most is ' + w.mw(sumCut(x, worst)) + ' ' + w.at(worst) + '.');
    }
    if(x.shed){ var bad = x.shedAt.slice().sort(function(p, q){ return T.shed[q] - T.shed[p]; })[0]; d.p('Demand of ' + w.mwh(x.shed) + ' goes unserved' + (x.one ? '.' : ', in ' + w.during(x.shedAt) + '. The shortfall is largest ' + w.at(bad) + ', at ' + w.mw(T.shed[bad]) + '.')); }
    if(x.gens.length){
      var rows = x.gens, rest = null;
      if(rows.length > KEEP){ rows = x.byEnergy.slice(0, KEEP); rest = x.byEnergy.slice(KEEP); }
      var ec = function(en, c){ return en > 1e-6 ? w.price(c / en) : '–'; }, costs = total(x.gens.map(function(g){ return g.cost; })), gap = rounded(x.gens.map(function(g){ return g.cost; }), x.md) || rounded(x.gens.map(function(g){ return g.en; }), x.ep) || shares(x.gens.map(function(g){ return g.en / x.gen; }), w);
      d.p('{tab:units} gives the energy and the cost of ' + (rest ? 'the ' + KEEP + ' units that give the most' : each) + (x.one ? '' : ' ' + w.over) + '.' + (rest ? (total(rest.map(function(g){ return g.en; })) > 0 ? ' The other ' + R.count(rest.length) + ' give ' + w.mwh(total(rest.map(function(g){ return g.en; }))) + ' in all and are part of the total.' : ' The other ' + R.count(rest.length) + ' give nothing.') : ''));
      table(d, 'units', 'What each unit gives and costs', rows, [
        [LEFT('Unit'), function(g){ return g.nm; }, true, 'All units'], [NUM('Energy\n(MWh)'), function(g){ return w.mwhT(g.en); }, true, w.mwhT(x.gen)], [NUM('Share'), function(g){ return x.gen > 0 ? w.pct(g.en / x.gen).replace('less than ', '<').replace('more than ', '>') : '–'; }, true, x.gen > 0 ? '100%' : '–'],
        [NUM('Capacity\nfactor'), function(g){ return w.pct(g.en / (g.e.p_nom * H)).replace('less than ', '<').replace('more than ', '>'); }, true, ''],
        [NUM('Hours\nrunning'), function(g){ return String(g.ran.length); }, !x.one, ''],
        [NUM('Cost\n(' + cur + ')'), function(g){ return w.money(g.cost); }, true, w.money(costs)], [NUM('Cost per MWh\n(' + cur + ')'), function(g){ return ec(g.en, g.cost); }, true, ec(x.gen, costs)]],
        [gap, 'The capacity factor is the energy given as a share of what the full rating would give in every hour.'].filter(Boolean).join(' '), x.gens.length > 1);
    }
    if(x.parts.length > 1){
      var pos = x.parts.every(function(p){ return p[1] >= 0; });
      d.p('The operating cost of ' + w.money(x.cost) + ' has ' + R.count(x.parts.length) + ' parts, in {tab:cost}.');
      table(d, 'cost', 'What the operating cost is made of', x.parts, [[LEFT('Part'), function(p){ return p[0]; }, true, 'Operating cost'], [NUM('Amount\n(' + cur + ')'), function(p){ return w.money(p[1]); }, true, w.money(x.cost)], [NUM('Share'), function(p){ return w.pct(p[1] / x.cost).replace('less than ', '<').replace('more than ', '>'); }, pos, '100%']], rounded(x.parts.map(function(p){ return p[1]; }), x.md) || (pos ? shares(x.parts.map(function(p){ return p[1] / x.cost; }), w) : ''), true);
    }

    /* Prices */
    if(priced || wires) d.h(!priced ? 'The Load on the Network' : wires ? 'Prices and the Load on the Network' : 'Prices');
    if(priced){
      if(pics.price){ d.p('{fig:price} follows the price ' + (!x.many ? 'through the hours' : x.uniform ? 'through the hours, the same at every bus' : 'at each bus') + '.' + (pics.priceNote || '')); d.fig('price', pics.price, 'Price' + (x.many && !x.uniform ? ' at each bus' : '') + ' ' + w.over); }
      var named3 = function(l){ return l.length <= 3 ? R.list(l.map(function(z){ return z.nm; })) : R.count(l.length) + ' of the buses'; };
      // The buses that have the price in every one of its hours, and whether others have it in some.
      var many = function(q){
        var every = x.P.filter(function(z){ return q.hours.every(function(t){ return Math.abs(z.v[t] - q.v) < 0.01; }); });
        return every.length === x.P.length || x.uniform ? '' : !every.length ? ' at one bus or another' : ' at ' + named3(every);
      }, others = function(q){
        var every = x.P.filter(function(z){ return q.hours.every(function(t){ return Math.abs(z.v[t] - q.v) < 0.01; }); });
        return every.length && every.length < q.at.length ? ', and at other buses in some of those hours' : '';
      }, when = function(q){ return x.one ? '' : q.hours.length === 1 ? ' ' + w.at(q.hours[0]) : ' in ' + w.during(q.hours); };
      if(x.steady) d.p('The price is ' + w.price(x.hi) + w.per + (x.many ? ' at every bus' : '') + (x.one ? '' : ' in every hour') + '.');
      else if(!x.one) d.p('The highest price, ' + w.price(x.hi) + w.per + ', is reached' + many(x.top) + when(x.top) + others(x.top) + '. The lowest is ' + w.price(x.lo) + ',' + many(x.bottom) + when(x.bottom) + others(x.bottom) + '.',
        x.capped.length > 0 && x.capped.length < H && 'In the other ' + (H - x.capped.length === 1 ? 'hour' : R.count(H - x.capped.length) + ' hours') + ' the price is never above ' + w.price(Math.max.apply(null, hours(H, function(t){ return x.capped.indexOf(t) < 0; }).map(function(t){ return Math.max.apply(null, x.P.map(function(q){ return q.v[t]; })); }))) + '.');
      var neg = hours(H, function(t){ return x.P.some(function(q){ return q.v[t] < -0.005; }); });
      if(neg.length && !x.steady) d.p('It is below zero ' + (x.many && !x.uniform ? 'at one bus or more ' : '') + 'in ' + w.of(neg.length) + ', when using more power' + (x.many && !x.uniform ? ' there' : '') + ' would lower the total cost.');
      if(x.many && !x.uniform){
        var by = x.P.slice().sort(function(p, q){ return q.avg - p.avg; }), apart = x.gap, clear = apart.filter(function(t){ return x.jam.indexOf(t) < 0; }).length;
        d.p(!x.one && (apart.length === H ? 'The prices differ between buses in every hour' : 'The prices differ between buses in ' + w.during(apart) + ', and are the same everywhere in the ' + (H - apart.length === 1 ? 'other' : 'other ' + R.count(H - apart.length))) + '.',
          x.areas > 1 ? 'Buses in separate systems have prices of their own.' : !clear ? (x.one ? 'The prices differ because a branch is at its limit.' : 'A branch is at its limit in each of the hours in which they differ.') : x.lossy.length && (clear === apart.length ? 'No branch is at its limit in those hours. The losses on ' + (x.lossy.length === 1 ? w.branch(x.lossy[0]) : 'the HVDC links') + ' set the prices apart.' : 'In ' + R.count(clear) + ' of the ' + apart.length + ' hours in which they differ no branch is at its limit, and the losses on ' + (x.lossy.length === 1 ? w.branch(x.lossy[0]) : 'the HVDC links') + ' set the prices apart.'),
          !x.one && by[0].avg - by[by.length - 1].avg > 0.01 && 'On average, power is dearest at ' + by[0].nm + ', at ' + w.price(by[0].avg) + ', and cheapest at ' + by[by.length - 1].nm + ', at ' + w.price(by[by.length - 1].avg) + '.');
        var pr = some(x.P, function(p, q){ return q.demand - p.demand; }, 'buses with the most demand', R);
        table(d, 'buses', 'Demand and price at each bus', pr.rows, [[LEFT('Bus'), function(q){ return q.nm; }], [NUM('Demand\n(MWh)'), function(q){ return w.mwhT(q.demand); }], [NUM((x.one ? 'Price' : 'Average price') + '\n(' + $ + ')'), function(q){ return w.price(q.avg); }], [NUM('Lowest\n(' + $ + ')'), function(q){ return w.price(q.lo); }, !x.one], [NUM('Highest\n(' + $ + ')'), function(q){ return w.price(q.hi); }, !x.one], [NUM('Unserved\n(MWh)'), function(q){ return w.mwhT(q.shedEn); }, !!x.shed]],
          [pr.note, x.one ? '' : 'Averages are weighted by the demand at the bus, or taken over the hours where there is none.'].filter(Boolean).join(' '));
      }
    }

    /* The network */
    if(x.br.length){
      var j = x.jammed, near = x.limited.filter(function(b){ return !b.full.length && b.share >= 80; }), lossyE = total(x.lossy.map(function(b){ return b.loss; }));
      d.p(!x.one && j.slice(0, 2).map(function(b){ return R.cap(w.branch(b)) + ' carries its full ' + w.mw(b.limit) + ' in ' + w.during(b.full) + '.'; }).join(' '), j.length > 2 && !x.one && R.cap(R.count(j.length - 2)) + ' more ' + (j.length === 3 ? 'branch reaches its' : 'branches reach their') + ' limit for ' + (j.length === 3 ? w.hrs(j[2].full.length) : 'fewer hours or as many') + '.',
        x.limited.length > 0 && !j.length && 'No branch reaches its limit.' + (x.fullest.share >= 1 ? ' The highest loading is ' + w.fill(x.fullest.share) + ', on ' + w.branch(x.fullest) + '.' : ''),
        j.length > 0 && near.length > 0 && R.cap(near.length <= 3 ? R.list(near.map(w.branch)) : R.count(near.length) + ' others') + ' ' + (near.length === 1 ? 'comes' : 'come') + ' within a fifth of ' + (near.length === 1 ? 'its' : 'their') + ' limit without reaching it.',
        lossyE >= 0.5 * Math.pow(10, -x.ep) && 'HVDC transmission loses ' + w.mwh(lossyE) + '.');
      var lim = x.limited.length > 0;
      d.p('{tab:branches} gives the flow on ' + (x.br.length === 1 ? 'the one branch' : x.br.length > KEEP ? 'the ' + KEEP + ' branches with the highest ' + (lim ? 'loading' : 'flow') + ', of ' + x.br.length + ' in all' : 'every branch') + '.');
      var bt = some(x.br, function(p, q){ return (isFinite(q.share) ? q.share : -1) - (isFinite(p.share) ? p.share : -1) || q.top - p.top; }, 'branches with the highest loading', R);
      table(d, 'branches', 'Flow on each branch', bt.rows, [[LEFT('Branch'), function(b){ return b.nm; }], [LEFT('From'), function(b){ return x.busName(b.e.bus0); }], [LEFT('To'), function(b){ return x.busName(b.e.bus1); }], [NUM('Limit\n(MW)'), function(b){ return isFinite(b.limit) ? w.mwT(b.limit) : 'none'; }, lim],
        [NUM((x.one ? 'Flow' : 'Highest flow') + '\n(MW)'), function(b){ return w.mwT(b.top); }], [NUM((x.one ? 'Loading' : 'Highest\nloading')), function(b){ return isFinite(b.share) ? w.fill(b.share) : '–'; }, lim], [NUM('Hours at\nits limit'), function(b){ return isFinite(b.limit) ? String(b.full.length) : '–'; }, lim && !x.one], [NUM('Energy\n(MWh)'), function(b){ return w.mwhT(b.en); }, !x.one], [NUM('Lost\n(MWh)'), function(b){ return b.e.c === 'Link' ? w.mwhT(Math.abs(b.loss)) : '–'; }, x.lossy.length > 0]]);
    }

    /* Commitment */
    if(x.uc && !x.one){
      d.h('Which Units Are On');
      var shown = pics.commitN && pics.commitN < x.com.length;
      d.p('{fig:commit} marks the hours in which each unit that can be switched off is running' + (x.lin ? ', paler where it is only partly on' : '') + ', and each start.' + (shown ? ' It shows the ' + pics.commitN + ' units that start most often.' : ''));
      d.fig('commit', pics.commit, 'Hours in which each unit runs');
      var cnt = []; for(var t = 0; t < H; t++) cnt.push(x.com.filter(function(g){ return g.status[t] > 0.5; }).length);
      var top = Math.max.apply(null, cnt), least = Math.min.apply(null, cnt), hiN = hours(H, function(t){ return cnt[t] === top; }), loN = hours(H, function(t){ return cnt[t] === least; }), units = function(k){ return !k ? 'none' : k === x.com.length && k > 1 ? (k === 2 ? 'both' : 'all ' + R.count(k)) : R.count(k); };
      var atMin = x.com.map(function(g){ return { g: g, at: hours(H, function(t){ return g.status[t] > 0.999 && g.e.p_min_pu > 0 && g.p[t] <= g.e.p_min_pu * g.e.p_nom + 1e-3; }) }; }).filter(function(q){ return q.at.length; }).sort(function(p, q){ return q.at.length - p.at.length; })[0];
      // Where some units are always on, the counts are of the others alone, and say so.
      var part = x.com.length < x.gens.length, of = part ? 'Of the ' + R.count(x.com.length) + ' units that can be switched off, the' : 'The';
      d.p(!x.lin && x.com.length > 1 && (!top ? 'None of ' + (part ? 'the units that can be switched off' : 'them') + ' runs at any hour.' : top === least ? (top === x.com.length ? (part ? 'Every unit that can be switched off is' : 'All of them are') + ' on in every hour.' : of + ' number running is ' + units(top) + ' in every hour.') : of + ' number running at once goes from ' + units(least) + ', in ' + w.during(loN) + ', to ' + units(top) + ', in ' + w.during(hiN) + '.'),
        !x.lin && atMin && R.cap(atMin.g.nm) + ' ' + R.verb(atMin.g.nm, 'is', 'are') + ' held at the minimum output of ' + w.mw(atMin.g.e.p_min_pu * atMin.g.e.p_nom) + ' in ' + (atMin.at.length === Math.round(atMin.g.on) ? (atMin.at.length === 1 ? 'the one hour' : 'all ' + R.count(atMin.at.length) + ' hours') + ' that ' + R.verb(atMin.g.nm, 'it runs', 'they run') : R.count(atMin.at.length) + ' of the ' + w.hrs(atMin.g.on) + ' that ' + R.verb(atMin.g.nm, 'it runs', 'they run')) + '.');
      var cm = some(x.com, function(p, q){ return q.starts - p.starts || q.on - p.on; }, 'units that start most often', R), f = x.lin ? 1 : 0;
      table(d, 'commit', 'Hours on, starts and stops', cm.rows, [[LEFT('Unit'), function(g){ return g.nm; }], [NUM('Hours on'), function(g){ return R.group(g.on, f); }], [NUM('Share of\nthe hours'), function(g){ return w.pct(g.on / H).replace('less than ', '<').replace('more than ', '>'); }], [NUM('Starts'), function(g){ return R.group(g.starts, f); }], [NUM('Stops'), function(g){ return R.group(g.stops, f); }],
        [NUM('Start and\nstop cost (' + cur + ')'), function(g){ return w.money(g.starts * g.e.start_up_cost + g.stops * g.e.shut_down_cost); }, x.com.some(function(g){ return g.e.start_up_cost > 0 || g.e.shut_down_cost > 0; })], [NUM('Output while on\n(% of rating)'), function(g){ return g.on > 1e-3 ? R.group(100 * g.en / (g.on * g.e.p_nom), 1) : '–'; }]], cm.note);
    }

    /* Storage */
    if(x.stores.length){
      d.h('Storage');
      var idle = x.stores.filter(function(s){ return x.worked.indexOf(s) < 0; });
      (pics.stores || []).forEach(function(q, i){
        var s = q.s, c = buys(x, s), v = sells(x, s);
        d.p('{fig:store' + i + '} shows the energy held in ' + s.nm + (x.priced ? ', against the price ' + (x.many ? 'at ' + x.busName(s.e.bus) : 'of electricity') : '') + '.' + (i === 0 && pics.stores.length < x.worked.length ? ' It is one of the ' + R.count(pics.stores.length) + ' largest storage units, which are the ones drawn.' : ''));
        d.fig('store' + i, q.pic, 'Energy held in ' + s.nm + (x.priced ? ' and the price' : ''));
        var cap = function(v){ return w.pct(v / s.cap); };
        d.p(s.ch.length > 0 && R.cap(s.nm) + ' ' + R.verb(s.nm, 'charges', 'charge') + ' in ' + w.during(s.ch) + (c !== null ? ', at an average price of ' + w.price(c) : '') + '.',
          s.dis.length > 0 && (s.ch.length ? R.verb(s.nm, 'It gives', 'They give') + ' power back in ' : R.cap(s.nm) + ' ' + R.verb(s.nm, 'gives', 'give') + ' power out in ') + w.during(s.dis) + (v !== null ? ', at an average price of ' + w.price(v) : '') + '.',
          !s.e.cyclic && s.start >= s.hi - 1e-6 ? R.verb(s.nm, 'It is', 'They are') + ' fullest at the start, with ' + w.mwh(s.start) + ', ' + cap(s.start) + ' of capacity.' :
            s.hi > 1e-3 && (s.hi > s.cap * 0.9995 ? R.verb(s.nm, 'It', 'They') + (x.long ? ' first' : '') + R.verb(s.nm, ' fills', ' fill') + ' up' : 'The most ' + R.verb(s.nm, 'it holds', 'they hold') + ' is ' + w.mwh(s.hi) + ', ' + cap(s.hi) + ' of capacity, reached') + ' by ' + (!x.long && x.clock(s.hiAt + 1) === '00:00' ? 'midnight' : w.hour(s.hiAt + 1)) + (s.hi > s.cap * 0.9995 ? ', with ' + w.mwh(s.hi) : '') + '.',
          !s.e.cyclic && R.verb(s.nm, 'It ends ', 'They end ') + (s.end < 1e-3 * s.cap ? 'empty.' : 'holding ' + w.mwh(s.end) + '.'));
        if(s.both.length && s.lost >= 0.5 * Math.pow(10, -x.ep)){
          var at = x.priced ? s.both.map(function(t){ return x.res.bus[s.e.bus].price[t]; }) : [], free = at.length && at.every(function(v){ return Math.abs(v) < 0.005; });
          d.p('In ' + w.of(s.both.length) + ', ' + s.nm + ' also ' + R.verb(s.nm, 'charges and discharges', 'charge and discharge') + ' at once, and ' + w.mwh(s.lost) + ' is lost that way. Each hour shows only the difference of the two flows, so this loss is not in the energy taken in or given back.',
            free && 'Power is worth nothing in ' + (s.both.length === 1 ? 'that hour' : 'those hours') + ', so wasting it adds nothing to the cost.');
        }
      });
      if(idle.length) d.p(R.cap(w.names(idle)) + ' ' + (idle.length === 1 ? R.verb(idle[0].nm, 'is', 'are') : 'are') + (x.one ? ' not used.' : ' never used.'));
      if(x.worked.length){
        var sr = some(x.stores, function(p, q){ return q.cap - p.cap; }, 'largest storage units', R);
        table(d, 'stores', 'Energy in and out of storage', sr.rows, [[LEFT('Storage unit'), function(s){ return s.nm; }], [NUM('Taken in\n(MWh)'), function(s){ return w.mwhT(s.taken); }], [NUM('Given back\n(MWh)'), function(s){ return w.mwhT(s.given); }], [NUM('Hours\ncharging'), function(s){ return String(s.ch.length); }], [NUM('Hours\ngiving back'), function(s){ return String(s.dis.length); }], [NUM('Highest charge\n(% of capacity)'), function(s){ return R.group(100 * Math.max(s.hi, s.start) / s.cap, 1); }]], sr.note);
      }
    }

    /* The hours */
    if(!x.one) ledger(d, x, w, R, cur, $);
  }
  function atFull(g, t){ return g.p[t] >= g.avail[t] - 1e-3 * Math.max(1, g.avail[t]) * 0.1; }
  function sumCut(x, t){ return total(x.cutters.map(function(g){ return g.cut[t]; })); }
  // "C", "C and D", "three of the buses": every bus at this price in hour h.
  function tied(P, v, h, w){ var on = P.filter(function(q){ return Math.abs(q.v[h] - v) < 0.005; }); return w.names(on); }

  // Every hour of a day or less, one row a day beyond that.
  function ledger(d, x, w, R, cur, $){
    var T = x.T, H = x.H, rows = [], sh = !!x.shed, cu = !!x.cut, st = x.worked.length > 0, cost = [], t;
    for(t = 0; t < H; t++) cost.push(x.hourCost(t));
    var add = function(a, idx){ return total(idx.map(function(t){ return a[t]; })); }, price = function(idx){ var wl = add(x.D, idx); return x.priced && wl > 0 ? w.price(total(idx.map(function(t){ return x.hourPrice[t] ? x.hourPrice[t] * x.D[t] : 0; })) / wl) : '–'; };
    var p = x.priced && isFinite(x.avg);
    if(!x.long){
      d.h('Hour by Hour');
      d.p('{tab:hours} sets out every hour.' + (st ? ' Storage is negative while it charges.' : '') + ' The totals are in MWh' + (p ? ', and the price in the last row is the average weighted by demand' : '') + '.');
      for(t = 0; t < H; t++) rows.push(t);
      table(d, 'hours', 'The hours', rows, [[LEFT('Hour'), x.clock, true, 'Total'], [NUM('Demand\n(MW)'), function(t){ return w.mwT(x.D[t]); }, true, w.mwT(x.demand)], [NUM('Generation\n(MW)'), function(t){ return w.mwT(T.gen[t]); }, true, w.mwT(x.gen)], [NUM('Storage\n(MW)'), function(t){ return w.mwT(T.store[t]); }, st, w.mwT(total(T.store))], [NUM('Unserved\n(MW)'), function(t){ return w.mwT(T.shed[t]); }, sh, w.mwT(x.shed)], [NUM('Curtailed\n(MW)'), function(t){ return w.mwT(T.curtail[t]); }, cu, w.mwT(total(T.curtail))],
        [NUM('Price\n(' + $ + ')'), function(t){ return price([t]); }, p, p ? w.price(x.avg) : ''], [NUM('Cost\n(' + cur + ')'), function(t){ return w.money(cost[t]); }, true, w.money(x.cost)]],
        missed([x.D, T.gen, st && T.store, sh && T.shed, cu && T.curtail], x.dp) || rounded(cost, x.md), true);
      return;
    }
    var days = [], seen = {};
    for(t = 0; t < H; t++){ var k = x.date(t, true); if(!seen[k]) days.push(seen[k] = { nm: x.date(t), at: [] }); seen[k].at.push(t); }
    d.h('Day by Day');
    var costs = days.map(function(q){ return add(cost, q.at); }), dear = R.argmax(costs), cheap = R.argmin(costs), whole = days.every(function(q){ return q.at.length === 24; });
    d.p(whole && costs[dear] > 0 && costs[dear] - costs[cheap] > 0.01 * costs[dear] && 'The dearest day is ' + days[dear].nm + ', at ' + w.money(costs[dear]) + ', and the cheapest is ' + days[cheap].nm + ', at ' + w.money(costs[cheap]) + '.', '{tab:days} sets out every day.' + (st ? ' Storage is negative when it takes in more than it gives back.' : ''));
    table(d, 'days', 'The days', days, [[LEFT('Day'), function(q){ return q.nm + (q.at.length < 24 ? ' (' + q.at.length + ' h)' : ''); }, true, 'Total'], [NUM('Demand\n(MWh)'), function(q){ return w.mwhT(add(x.D, q.at)); }, true, w.mwhT(x.demand)], [NUM('Peak\n(MW)'), function(q){ return w.mwT(Math.max.apply(null, q.at.map(function(t){ return x.D[t]; }))); }], [NUM('Generation\n(MWh)'), function(q){ return w.mwhT(add(T.gen, q.at)); }, true, w.mwhT(x.gen)], [NUM('Storage\n(MWh)'), function(q){ return w.mwhT(add(T.store, q.at)); }, st, w.mwhT(total(T.store))],
      [NUM('Unserved\n(MWh)'), function(q){ return w.mwhT(add(T.shed, q.at)); }, sh, w.mwhT(x.shed)], [NUM('Curtailed\n(MWh)'), function(q){ return w.mwhT(add(T.curtail, q.at)); }, cu, w.mwhT(total(T.curtail))], [NUM('Average price\n(' + $ + ')'), function(q){ return price(q.at); }, p, p ? w.price(x.avg) : ''], [NUM('Cost\n(' + cur + ')'), function(q){ return w.money(add(cost, q.at)); }, true, w.money(x.cost)]],
      [p ? 'Prices are averages weighted by demand.' : '', missed([x.D, T.gen, st && T.store, sh && T.shed, cu && T.curtail].map(function(a){ return a && days.map(function(q){ return add(a, q.at); }); }), x.ep) || rounded(costs, x.md)].filter(Boolean).join(' '), true);
  }

  /* ── The figures ── */
  function figures(input, x, w, R){
    var pics = { net: diagram(input, x, R) }, W = 700, i;
    if(x.one || !global.EDCharts || !global.EDCharts.ok()) return pics;
    var h = { disp: x.cut ? 430 : 340 }, D = { hour: 0, cur: x.C }, dev = x.res.dev;
    // Two units of one name are told apart in a legend as they are in the text.
    var named = function(e){ return x.nm(e) === x.ED.nameOf(e) ? e : Object.assign({}, e, { name: x.nm(e) }); }, el = x.m.el.map(named);
    var stores = x.worked.slice().sort(function(a, b){ return b.cap - a.cap; }).slice(0, 3);
    if(x.priced && !x.steady) h.price = x.uniform ? 220 : 300;
    // The units drawn on the commitment chart: those that start most often where there are too many rows.
    var com = x.com.length > 26 ? x.com.slice().sort(function(a, b){ return b.starts - a.starts || b.on - a.on; }).slice(0, 26) : x.com;
    if(x.uc) h.commit = Math.max(170, Math.min(860, 80 + 34 * com.length));
    stores.forEach(function(s, k){ h['store' + k] = 270; });
    // Units: too many to tell apart are drawn as one beyond those that give the most.
    var gens = x.gens.map(function(g){ return named(g.e); }), dres = x.res;
    if(gens.length > STACK){
      var keep = x.byEnergy.slice(0, STACK - 1), rest = x.byEnergy.slice(STACK - 1), sum = function(f){ return dev[gens[0].id].p.map(function(_, t){ return total(rest.map(function(g){ return f(g, t); })); }); };
      var p = sum(function(g, t){ return g.p[t]; }), un = sum(function(g, t){ return g.cut ? g.cut[t] : 0; }), top = 1 + Math.max.apply(null, x.gens.map(function(g){ return x.ED.meritCost(g.e); }));
      var other = { c: 'Generator', id: -1, name: rest.length + ' other units', bus: gens[0].bus, p_nom: 1, marginal_cost: top, prof: 'pv', committable: 0, p_min_pu: 0 };
      gens = keep.map(function(g){ return named(g.e); }).concat([other]);
      dres = {}; for(var k1 in x.res) dres[k1] = x.res[k1];
      dres.dev = {}; for(var k2 in dev) dres.dev[k2] = dev[k2];
      dres.dev[-1] = { p: p, avail: p.map(function(v, t){ return v + un[t]; }) };
    }
    // Buses: one line for all that share a price in every hour, and a dozen lines at most, from the cheapest to the dearest.
    var lines = x.priced ? x.P.slice() : [];
    if(x.uniform && x.many) lines = [{ b: Object.assign({}, x.P[0].b, { name: 'Every bus' }) }];
    else if(lines.length > LINES){
      var kinds = [];
      lines.sort(function(a, b){ return a.avg - b.avg; }).forEach(function(q){ if(!kinds.some(function(z){ return z.v.every(function(v, t){ return Math.abs(v - q.v[t]) < 0.01; }); })) kinds.push(q); });
      var pick = []; for(i = 0; i < Math.min(LINES, kinds.length); i++) pick.push(kinds[kinds.length <= LINES ? i : Math.round(i * (kinds.length - 1) / (LINES - 1))]);
      lines = pick;
      pics.priceNote = ' It draws ' + R.count(lines.length) + ' of the ' + x.P.length + ' buses' + (kinds.length <= LINES ? ', which between them cover every price.' : ', from the cheapest to the dearest.');
    }
    R.stage(W, h, function(els){
      var ids = {}, blank = function(tag){ return document.createElement(tag); };
      ['priceSub', 'dispHover', 'priceHover', 'commitHover', 'storeHover', 'storePickWrap'].forEach(function(k){ ids[k] = blank('div'); });
      ids.storePick = blank('select');
      ['disp', 'price', 'commit'].forEach(function(k){ if(els[k]){ ids[k + 'Canvas'] = els[k].canvas; ids[k + 'Legend'] = els[k].legend; } });
      var others = el.filter(function(e){ return e.c !== 'Generator' && !(e.c === 'StorageUnit' && !(e.p_nom > 0 && e.max_hours > 0)); }), full = { el: x.gens.map(function(g){ return named(g.e); }).concat(others) };
      global.EDCharts.onStage(ids, { res: x.res, model: full, display: D }, function(draw){
        var shoot = function(ch, key, box){
          // Its opening animation would still be on its first frame: end it and draw the last.
          ch.options.animation = false; ch.stop(); ch.resize(); ch.update('none'); ch.draw();
          return R.picture(box.canvas, global.EDCharts.key(key, box.canvas.width));
        };
        pics.disp = shoot(draw.disp(dres, { el: gens.concat(others) }, D), 'disp', els.disp);
        if(h.price){
          // On paper a line has no hover to help it: it is drawn heavier than on the screen.
          var pc = draw.price(x.res, { el: lines.map(function(q){ return named(q.b); }) }, D);
          pc.data.datasets.forEach(function(ds){ 
            ds.borderWidth = 2.6;
            if(x.uniform && /^#\w{6}$/.test(ds.borderColor)){ ds.fill = 'origin'; ds.backgroundColor = ds.borderColor + '48'; }
          });
          pics.price = shoot(pc, 'price', els.price);
        }
        if(h.commit){ pics.commit = shoot(draw.commit(x.res, { el: com.map(function(g){ return named(g.e); }) }, D), 'commit', els.commit); pics.commitN = com.length; }
        pics.stores = stores.map(function(s, k){
          ids.storeCanvas = els['store' + k].canvas; ids.storeLegend = els['store' + k].legend;
          return { s: s, pic: shoot(draw.store(x.res, full, D, s.e.id), 'store', els['store' + k]) };
        });
      });
    });
    return pics;
  }

  /* The diagram, from the tool's own SVG export, in the light theme: every bus and unit
     named, the flow and the loading on every branch, at the hour of highest demand. The
     letters are set larger against the symbols when the network is wide, so that they can
     be read at the width of a page. */
  function diagram(input, x, R){
    var ED = x.ED, D = {}, k, m = Object.assign({}, x.m, { el: x.m.el.filter(function(e){ return x.adrift.indexOf(e) < 0; }) }), wide = x.br.length <= 40, show = input.display.labels;
    for(k in input.display) D[k] = input.display[k];
    D.hour = x.peakAt; D.cur = x.C; D.colourBy = 'both'; D.animP = true; D.labels = {};
    ED.CLASSES.forEach(function(c){ D.labels[c] = {}; for(var q in show[c]) D.labels[c][q] = show[c][q]; });
    D.labels.Bus.name = true; D.labels.Bus.price = x.priced;
    ['Generator', 'Load', 'StorageUnit'].forEach(function(c){ D.labels[c].name = D.labels[c].p = true; });
    ['Line', 'Transformer', 'Link'].forEach(function(c){ D.labels[c].name = wide; D.labels[c].p = true; if('load' in D.labels[c]) D.labels[c].load = wide && x.limited.length > 0; });
    var bare = false;
    return R.stage(10, {}, function(){
      var box = ED.draw(m, ED.layout(m), x.res, D, input.paint()).bbox;
      var W = 479, size = function(h){ return 10.5 * Math.min(W / (box.w + 24), h / (box.h + 50)); };
      // Under the key figures there are some 370 pt left on the page; a tall network that would be too small there gets a page.
      var H = size(370) * 1.5 >= 6.8 || size(600) < size(370) * 1.1 ? 370 : 600, letter = size(H);
      var draw = function(scale){ D.text = scale; return global.EDExport.svgText({ app: { model: m, paint: input.paint }, ED: ED, display: D, res: x.res, stale: false, title: '', sub: '' }); };
      var want = Math.min(1.5, Math.max(1, 7.4 / letter)), text = '';
      if(letter * want < 5){
        // A network this large has no room for figures: its buses are named, and the tables hold the rest.
        bare = true;
        ED.CLASSES.forEach(function(c){ for(var q in D.labels[c]) D.labels[c][q] = false; });
        D.labels.Bus.name = true;
        text = draw(Math.min(3, 6.5 / letter));
      } else {
        text = draw(want);
        // Larger letters must not run into each other more than they do at their own size.
        if(want > 1 && clashes(text)) for(var least = clashes(draw(1)); want > 1 && clashes(text) > least;){ want = Math.max(1, want - 0.1); text = draw(want); }
      }
      var svg = new DOMParser().parseFromString(text, 'image/svg+xml').documentElement;
      // The export's title and watermark stay behind, and its margins with them.
      var kids = [].slice.call(svg.children), main = kids.filter(function(n){ return n.tagName === 'g'; })[0], full = svg.getAttribute('viewBox').split(' ').map(Number);
      kids.forEach(function(n){ if(n.tagName === 'image' || (n.tagName === 'text' && !n.textContent) || (n.tagName === 'path' && n.getAttribute('opacity'))) n.remove(); });
      [].forEach.call(svg.querySelectorAll('animateMotion,animateTransform,animate'), function(n){ n.remove(); });
      var at = /translate\(([\d.-]+) ([\d.-]+)\) scale\(([\d.]+)\)/.exec(main.getAttribute('transform')), ox = +at[1], oy = +at[2], z = +at[3];
      var half = Math.max(full[2] / 2 - ox + 8, 100), left = full[2] / 2 - half, top = oy - 8, wd = 2 * half, h = full[3] - 28 - top;
      svg.setAttribute('viewBox', [left, top, wd, h].join(' '));
      var pic = R.vector(new XMLSerializer().serializeToString(svg));
      // Its size as well as its frame, for whatever draws it from the text alone.
      pic.svg = pic.svg.replace('<svg ', '<svg width="' + wd.toFixed(1) + '" height="' + h.toFixed(1) + '" ');
      // No larger than letters of 9 pt, and never taller than a page can hold with its caption.
      pic.maxH = Math.min(H, h * 9 / (10.5 * D.text * z));
      pic.bare = bare;
      return pic;
    });
  }

  // How many labels of a drawing run into one another, or into a branch or a bus.
  function clashes(text){
    var host = document.createElement('div'); host.style.cssText = 'position:absolute;left:-9999px;top:0;visibility:hidden'; host.innerHTML = text; document.body.appendChild(host);
    var b = [].filter.call(host.querySelectorAll('text'), function(t){ return t.textContent.trim(); }).map(function(t){ return t.getBoundingClientRect(); }), n = 0, hit = {};
    [].forEach.call(host.querySelectorAll('path,polyline,line'), function(p){
      var at = p.getScreenCTM && p.getScreenCTM(), long = p.getTotalLength ? p.getTotalLength() : 0;
      if(!at || long < 40 || (p.tagName !== 'line' && getComputedStyle(p).fill !== 'none')) return;
      for(var u = 0; u <= long; u += 5){
        var q = p.getPointAtLength(u).matrixTransform(at);
        b.forEach(function(r, k){ if(q.x > r.left + 2 && q.x < r.right - 2 && q.y > r.top + 0.2 * r.height && q.y < r.bottom - 0.2 * r.height) hit[k] = 1; });
      }
    });
    host.remove();
    for(var i = 0; i < b.length; i++) for(var j = i + 1; j < b.length; j++) if(Math.min(b[i].right, b[j].right) - Math.max(b[i].left, b[j].left) > 1.5 && Math.min(b[i].bottom, b[j].bottom) - Math.max(b[i].top, b[j].top) > 0.3 * Math.min(b[i].height, b[j].height)) n++;
    return n + Object.keys(hit).length;
  }

  function write(d, input, R){
    var x = facts(input, R); MONEY = x.C;
    var w = words(x, R), pics = figures(input, x, w, R);
    d.cover({ title: x.uc ? 'Unit Commitment Study' : 'Economic Dispatch Study', subtitle: 'Least-cost operation over ' + (x.one ? 'one hour' : H24(x, w, R)) + ' from ' + x.date(0, true),
      of: ['System', x.name || R.cap(R.count(x.gens.length)) + ' generating unit' + (x.gens.length === 1 ? '' : 's') + ', ' + R.count(x.loads.length) + ' load' + (x.loads.length === 1 ? '' : 's')] });
    d.source('pjm', 'Li, F. and Bo, R., “Small Test Systems for Power System Economic Studies”, *IEEE Power and Energy Society General Meeting*, 2010.', 'https://doi.org/10.1109/PES.2010.5589973');
    d.source('power', 'NASA Langley Research Center, *Prediction Of Worldwide Energy Resources (POWER)*, funded through the NASA Earth Science Division. Hourly weather for ' + yearsOf(x, R) + '.', 'https://power.larc.nasa.gov/');
    d.section('Executive Summary'); summary(d, x, w, R);
    d.section('Methodology'); method(d, x, w, R);
    d.section('Assumptions'); assumptions(d, x, w, R);
    d.section('Input Data'); inputs(d, x, w, R);
    d.section('Results'); results(d, x, w, R, pics);
  }
  // Whether the run is still the published five-bus system: every element of it, whatever it is called and wherever it is drawn.
  function published(x){
    var bare = function(m){ return JSON.stringify(m.el.map(function(e){ var o = {}; Object.keys(e).sort().forEach(function(k){ if(k !== 'at' && k !== 'name' && k !== '_at') o[k] = e[k]; }); return o; })); };
    return bare(x.ED.load(x.ED.compact(x.m))) === bare(x.ED.load(x.ED.PRESETS.pjm5.model));
  }
  function H24(x, w, R){ return x.H === 24 ? 'one day' : w.span; }

  global.ToolReport.define('ed-uc-simulator', { name: 'ED/UC Simulator', advice: 'engineering', write: write,
    disclaimer: 'These are indicative results from a simplified model. They are not a substitute for a validated study tool, official market or network data, or a qualified engineer’s judgement. They are not to be used alone for any design, operating, safety, trading, investment or policy decision.' });
})(window);
