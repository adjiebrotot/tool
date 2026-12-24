/* Load Flow Simulator: the words, tables and figure of its downloaded report.

   Loaded on the click (../report/button.js), with report-eq.js and the
   diagram's own SVG export (lf-export.js). Everything is worked out once, in
   facts(), from the solved network; the sections below only write it down. */
(function(global){
  'use strict';
  var LF = global.LF;
  var EPS = 5e-5;         // MW: what the tool prints as 0.00
  var ROWS = 25;          // the most rows a table keeps

  global.ToolReport.define('loadflow-simulator', {
    name: 'Load Flow Simulator',
    advice: 'engineering',
    disclaimer: 'The figures are indicative results from a simplified model. They are not a substitute for a validated study tool, for the network operator’s own data, or for the judgement of a qualified engineer, and should not be the only basis for any design, operating, safety, trading, investment or policy decision.',
    write: write
  });

  /* A bus and a branch can be named in up to 60 letters, and a table can name three of them in a row. Where
     the names do not fit, the number columns keep what they need and the names share the rest, breaking between words. */
  function fit(t){
    var n = t.cols.length, PAGE = 479, edge = 10 * (n - 1);
    var wide = function(s){ var w = 0; for(var i = 0; i < s.length; i++) w += /[.,:;|'’!il ()\u00a0]/.test(s[i]) ? 0.29 : /[A-Z%MWmw]/.test(s[i]) ? 0.72 : /\d/.test(s[i]) ? 0.64 : 0.57; return w * 8.2; };
    var most = function(list){ return Math.ceil(Math.max.apply(null, list.map(wide))) + 4; };
    var whole = t.cols.map(function(c, j){ return most(c.head.split('\n').concat(t.rows.map(function(r){ return String(r[j]); }))); });
    var few = n <= 4 && t.cols.every(function(c, j){ return !j || !c.left; }), sum = function(w){ return w.reduce(function(a, b){ return a + b; }, 0); };
    if(few || sum(whole) + edge <= PAGE && (n > 4 || sum(whole.map(function(w, j){ return j ? Math.max(w, 66) : Math.max(w, 170); })) + edge <= PAGE)) return t;
    // A heading may break between its words too.
    var need = t.cols.map(function(c, j){ return c.left ? whole[j] : most((c.head.length < 16 || c.head.indexOf('\n') < 0 ? c.head.split('\n') : c.head.split(/\s+/)).concat(t.rows.map(function(r){ return String(r[j]); }))); });
    var left = PAGE - edge - sum(need.filter(function(w, j){ return !t.cols[j].left; })), text = need.map(function(w, j){ return { j: j, w: w }; }).filter(function(o){ return t.cols[o.j].left; });
    text.sort(function(a, b){ return a.w - b.w; }).forEach(function(o, i){ var w = Math.min(o.w, Math.floor(left / (text.length - i))); need[o.j] = w; left -= w; });
    t.cols.forEach(function(c, j){ c.w = need[j]; });
    return t;
  }

  function write(d, input, R){
    var x = facts(input, R), table = d.table;
    d.table = function(key, t){ return table.call(d, key, fit(t)); };
    d.source('wscc', 'Anderson, P. M. and Fouad, A. A., *Power System Control and Stability*, 2nd edition, IEEE Press and Wiley-Interscience, 2003.', 'https://doi.org/10.1109/9780470545577');
    d.source('types', 'pandapower, *Basic Standard Types*, the standard type library for lines, cables and transformers.', 'https://pandapower.readthedocs.io/en/latest/std_types/basic.html');
    d.source('oeding', 'Oeding, D. and Oswald, B. R., *Elektrische Kraftwerke und Netze*, Springer, 2011.', 'https://doi.org/10.1007/978-3-642-19246-3');
    cover(d, x, R);
    summary(d, x, R);
    methodology(d, x, R);
    assumptions(d, x, R);
    inputs(d, x, R);
    results(d, x, R, picture(input, x, R));
  }

  /* ── The solved network, read once ── */
  function facts(input, R){
    var m = input.model, res = input.res, rep = res.report, D = input.display, by = LF.byId(m);
    var x = { m: m, res: res, by: by, D: D, ac: rep.method === 'ac', iters: rep.iters, vmin: D.vmin, vmax: D.vmax, lmax: D.loadMax };
    x.title = clean(m.name || '');
    x.dist = x.ac && rep.opts.distSlack; x.byRating = rep.opts.slackW === 'p_nom';
    var of = function(c){ return m.el.filter(function(e){ return e.c === c; }); };
    var on = function(e){ return !!res.dev[e.id]; };
    x.buses = of('Bus').filter(function(b){ return res.bus[b.id]; });
    x.lines = of('Line').filter(function(e){ return res.br[e.id]; });
    x.trs = of('Transformer').filter(function(e){ return res.br[e.id]; });
    x.links = of('Link').filter(function(e){ return res.br[e.id]; });
    x.ways = x.lines.concat(x.trs, x.links);
    x.gens = of('Generator').filter(on); x.loads = of('Load').filter(on); x.shunts = of('ShuntImpedance').filter(on); x.stores = of('StorageUnit').filter(on);
    x.free = m.el.filter(function(e){ return LF.DEVICE[e.c] && !on(e); });
    x.raw = function(e){ return clean(LF.nameOf(e)); };
    // A name as a sentence takes it: one that opens with a figure or a sign gets the part's word before it.
    // "the 11 kV battery" where the name has words of its own; a bare number gets the part's word.
    x.nm = function(e){ var n = x.raw(e), w = LF.WORD[e.c]; return /^\p{L}/u.test(n) ? n : !LF.BRANCH[e.c] && /^\d[\d.,\/]*\s*\p{L}/u.test(n) ? 'the ' + n : w + ' ' + n; };
    // A branch with what it is, unless its name says so already.
    x.tag = function(e){ var n = x.nm(e), w = e.c === 'Link' ? 'link' : LF.WORD[e.c].toLowerCase(); return new RegExp('\\b' + w + '\\b', 'i').test(n) ? (e.c === 'Link' && /\blink$/i.test(n) ? 'the ' : '') + n : w + ' ' + n; };

    /* Power in and out. A generator, a grid or a load can run either way. */
    x.src = []; x.snk = [];
    var put = function(e, kind, p){ if(p > EPS) x.src.push({ e: e, kind: kind, p: p }); else if(p < -EPS) x.snk.push({ e: e, kind: kind, p: -p }); };
    x.gens.forEach(function(e){ put(e, e.grid ? 'grid' : e.style || 'gen', res.dev[e.id].p); });
    x.stores.forEach(function(e){ put(e, 'store', res.dev[e.id].p); });
    x.loads.forEach(function(e){ put(e, 'load', -res.dev[e.id].p); });
    x.shunts.forEach(function(e){ put(e, 'shunt', -res.dev[e.id].p); });
    x.islands = rep.islands.map(function(i){ return island(x, i); });
    // An island with no generator: its slack bus stands in for a source, which gives what the bus passes on.
    x.islands.forEach(function(i){ if(i.ideal && i.live) put(i.bus, 'ideal', i.p); });
    x.part = function(id){ return x.islands.filter(function(i){ return i.inside[id]; })[0]; };
    x.ties = x.links.filter(function(e){ return x.part(e.bus0) !== x.part(e.bus1); });
    x.src.sort(function(a, b){ return b.p - a.p; }); x.snk.sort(function(a, b){ return b.p - a.p; });
    x.supply = R.sum(x.src, function(s){ return s.p; }); x.demand = R.sum(x.snk, function(s){ return s.p; });
    x.loadP = R.sum(x.loads, function(e){ return res.dev[e.id].p; });
    x.loss = R.sum(x.ways, function(e){ return res.br[e.id].loss; });
    x.lossy = x.ways.filter(function(e){ return res.br[e.id].loss > 1e-9; }).sort(function(a, b){ return res.br[b.id].loss - res.br[a.id].loss; });
    x.small = x.supply < 1;

    /* Voltages and loadings against their limits */
    var V = function(b){ return res.bus[b.id].v; }, B = function(e){ return res.br[e.id]; };
    x.V = V; x.B = B;
    x.vols = x.buses.slice().sort(function(a, b){ return V(a) - V(b); });
    x.low = x.ac ? x.vols.filter(function(b){ return V(b) < x.vmin - 1e-9; }) : [];
    x.high = x.ac ? x.vols.filter(function(b){ return V(b) > x.vmax + 1e-9; }).reverse() : [];
    x.rated = x.ways.filter(function(e){ return isFinite(B(e).load); }).sort(function(a, b){ return B(b).load - B(a).load; });
    x.unrated = x.ways.length - x.rated.length;
    x.over = x.rated.filter(function(e){ return B(e).load > x.lmax + 1e-9; });
    x.out = x.low.length + x.high.length + x.over.length;
    x.checked = x.ac || x.rated.length > 0;
    // Output past a rating is not one of the limits the tool checks, but a reader has to know of it.
    x.past = x.gens.concat(x.stores).filter(function(e){ return e.p_nom > 0 && Math.abs(res.dev[e.id].p) > e.p_nom * (1 + 1e-6); })
      .sort(function(a, b){ return Math.abs(res.dev[b.id].p) / b.p_nom - Math.abs(res.dev[a.id].p) / a.p_nom; });

    /* Figures as the tool prints them, so that the text, the tables and the diagram agree */
    // Formatted twice: 99.99999 reads "100.0", with the places of the figure it rounds to.
    x.p = function(v){ var f = LF.fmt.p; return thousands(f(isFinite(v) ? +f(+v.toFixed(7)).replace('−', '-') : v)); };
    x.v = function(v){ return LF.fmt.vl(v, x.vmin, x.vmax); };
    x.ld = function(l, k){ for(var n = k === undefined ? 1 : k; n < 5; n++){ var t = +l.toFixed(n); if(!(l > x.lmax + 1e-9 && t <= x.lmax)) break; } return R.group(l, n) + '%'; };
    // A power as a sentence in the summary says it: three figures at most, in kW where the network is small.
    x.say = function(p){
      var v = x.small ? p * 1000 : p, a = Math.abs(v), s;
      if(a >= 1000){ var st = Math.pow(10, Math.floor(Math.log(a) / Math.LN10) - 2); v = Math.round(v / st) * st; s = R.group(v); }
      else s = a >= 10 ? R.group(v) : a >= 1 ? R.group(v, 1).replace(/\.0$/, '') : String(+v.toPrecision(2));
      var back = +s.replace(/,/g, '').replace('−', '-') / (x.small ? 1000 : 1);
      return { n: s, u: x.small ? 'kW' : 'MW', t: (Math.abs(back - p) > 0.0005 * Math.abs(p) ? 'about ' : '') + s + (x.small ? ' kW' : ' MW') };
    };
    x.kv = kvRange(x);
    return x;
  }

  // One part of the network that is solved on its own: its buses, and what balances it.
  function island(x, i){
    var bus = x.by[i.slackBus], inside = {}, q = { bus: bus, n: i.buses.length, gen: i.slackGen ? x.by[i.slackGen] : null };
    i.buses.forEach(function(id){ inside[id] = 1; });
    var at = function(e){ return e.bus === i.slackBus; }, dev = function(e){ return x.res.dev[e.id]; };
    q.inside = inside;
    q.gens = x.gens.filter(function(e){ return inside[e.bus]; });
    q.live = q.n > 1 || x.ways.some(function(e){ return inside[e.bus0] || inside[e.bus1]; }) || Object.keys(x.res.dev).some(function(id){ return inside[x.by[id].bus]; });
    q.ideal = !q.gen;
    // What the ideal source gives: what its bus sends into its branches and hands to what stands on it.
    q.p = 0; q.q = 0;
    if(q.ideal && bus){
      x.ways.forEach(function(e){ var r = x.res.br[e.id]; if(e.bus0 === i.slackBus){ q.p += r.p0; q.q += r.q0 || 0; } if(e.bus1 === i.slackBus){ q.p += r.p1; q.q += r.q1 || 0; } });
      x.loads.filter(at).forEach(function(e){ q.p += dev(e).p; q.q += dev(e).q || 0; });
      x.shunts.filter(at).forEach(function(e){ q.p += dev(e).p; q.q -= dev(e).q || 0; });
      x.stores.filter(at).forEach(function(e){ q.p -= dev(e).p; q.q -= dev(e).q || 0; });
    }
    return q;
  }

  /* ── Small wording ── */
  function clean(s){ return String(s).replace(/\{/g, '(').replace(/\}/g, ')').replace(/\s+/g, ' ').replace(/ ([,.])/g, '$1').trim().replace(/\.+$/, ''); }
  function thousands(s){ return s.replace(/^(−?)(\d+)/, function(_, m, n){ return m + n.replace(/\B(?=(\d{3})+$)/g, ','); }); }
  // An input as it was entered, to six figures.
  function num(v){
    if(!isFinite(v)) return '–';
    var a = Math.abs(v), s = a && a < 1e-4 ? v.toFixed(12).replace(/0+$/, '') : String(+v.toPrecision(6));
    return thousands(s.replace(/^-/, '−'));
  }
  var KIND = { gen: ['a generator', 'generators'], pv: ['a solar plant', 'solar plants'], wind: ['a wind farm', 'wind farms'], grid: ['a grid connection', 'grid connections'],
    store: ['a storage unit', 'storage units'], load: ['a load', 'loads'], shunt: ['a shunt', 'shunts'], ideal: ['an ideal source', 'ideal sources'] };
  // "a grid connection and two generators", from a list of sources or sinks.
  function kinds(list, R){
    var order = [], n = {};
    list.forEach(function(s){ if(!n[s.kind]){ n[s.kind] = 0; order.push(s.kind); } n[s.kind]++; });
    order.sort(function(a, b){ return n[b] - n[a]; });
    return R.list(order.map(function(k){ return n[k] === 1 ? KIND[k][0] : R.count(n[k]) + ' ' + KIND[k][1]; }));
  }
  // A number that opens a sentence is a word, or stands after one.
  function first(s, R){ return /^\d/.test(s) ? 'In all, ' + s : R.cap(s); }
  function wires(x){ return x.trs.length ? (x.lines.length ? 'lines and transformers' : 'transformers') : 'lines'; }
  function count(n, one, many, R){ return R.count(n) + ' ' + (n === 1 ? one : many); }
  function kvRange(x){
    var k = x.buses.map(function(b){ return b.v_nom; }), lo = Math.min.apply(null, k), hi = Math.max.apply(null, k);
    return lo === hi ? num(lo) + ' kV' : num(lo) + ' to ' + num(hi) + ' kV';
  }
  // Those that share the first place once their figures are printed: one, two or three by name, more by number.
  function lead(list, print, name, many, R){
    var top = print(list[0]), n = list.filter(function(e){ return print(e) === top; });
    return { n: n.length, all: n.length === list.length, at: top, e: list[0], text: n.length <= 3 ? R.list(n.map(name)) : R.count(n.length) + ' of the ' + R.count(list.length) + ' ' + many };
  }
  // A loss against the supply, as the tool prints it, and never "0.0%" of something that is there.
  function part(a, b){ var p = 100 * a / b; return p < 0.05 ? 'less than 0.1%' : LF.fmt.pct(p) + '%'; }

  /* ── Cover ── */
  function cover(d, x, R){
    d.cover({ title: 'Load Flow Study',
      subtitle: (x.title ? x.title + ': p' : 'P') + 'ower flows' + (x.ac ? ', voltages and losses' : '') + ' at one operating moment',
      of: ['Method', x.ac ? 'AC load flow, Newton-Raphson' : 'DC load flow'] });
  }

  /* ── 1 Executive Summary ── */
  function summary(d, x, R){
    var B = x.B, V = x.V, name = x.nm;
    d.section('Executive Summary');
    var flows = x.ways.length > 0 && x.supply > EPS, ask = [flows && 'how that power flows', x.checked && 'whether anything is pushed past its limits'].filter(Boolean);
    d.p('This study takes one operating moment of a network ' + (x.title ? 'named ' + x.title + ', ' : '') + 'with ' + count(x.buses.length, 'bus', 'buses', R) + ' at ' + x.kv + '.', supplied(x, R),
      ask.length > 0 && 'The study asks ' + ask.join(' and ') + '.');

    /* The answer */
    var said = x.out ? breaches(x, R) : [], rest = x.rated.filter(function(e){ return x.over.indexOf(e) < 0; });
    if(!x.checked) d.p(x.ways.length ? 'No branch has a rating, so there is no limit to hold the flows against.' : '');
    else if(x.out){
      d.p((x.out === 1 ? 'One thing is. ' + said[0] : 'A limit is passed in ' + R.count(x.out) + ' places.'), x.out > 1 && said.join(' '),
        !x.over.length && rest.length > 0 && 'Every ' + (x.unrated ? 'branch with a rating' : 'branch') + ' stays within its limit: ' + mostLoaded(x, rest, R) + '.');
    } else {
      d.p('Nothing is. ' + (x.ac && x.rated.length ? 'Every voltage and every loading stays within the limits set' : x.ac ? (x.buses.length === 1 ? 'The voltage' : 'Every voltage') + ' stays within the limits set' : 'Every loading stays within the limit set')
        + (x.ways.length && x.unrated ? (x.rated.length ? ', though ' + count(x.unrated, 'branch has', 'branches have', R) + ' no rating to be checked against' : ', and no branch has a rating to be checked against') : '') + '.',
        rest.length > 0 && R.cap(mostLoaded(x, rest, R)) + '.');
    }
    x.past.length && d.p(pastRating(x, R, x.out ? 'Those limits do not cover the ratings of the sources, and' : 'The limits do not cover the ratings of the sources, though, and'));

    /* What it changes: the voltages, or how the parts hang together */
    if(x.ac && x.buses.length > 1 && !x.low.length && !x.high.length) d.p(voltages(x, R));
    else if(x.ac && x.buses.length > 1 && !(x.low.length && x.high.length)){
      var up = x.low.length ? x.vols.slice().reverse() : x.vols, l = lead(up, function(b){ return x.v(V(b)); }, name, 'buses', R);
      if(l.n < x.buses.length) d.p('The ' + (x.low.length ? 'highest' : 'lowest') + ' voltage, ' + l.at + ' per unit at ' + l.text + ', is within its limit.');
    }
    d.p(parts(x, R));

    /* What it costs */
    d.p(cost(x, R));

    /* How to read it */
    var Q = x.ac ? reactive(x) : [];
    d.p('The figures hold for this one moment' + (x.ac ? (x.loads.length ? ', with ' + (x.loads.length === 1 ? 'the load' : 'every load') + ' drawing the same power whatever its voltage' : '') : ' and for active power alone: the DC load flow leaves out voltages, reactive power and the losses of ' + wires(x)) + '.',
      Q.length > 0 && Math.abs(Q[0].q) > EPS && 'The reactive power of a ' + (Q[0].ideal ? 'source' : 'unit') + ' that holds its voltage is not limited: ' + holder(x, Q[0]) + (Q[0].q > 0 ? ' gives ' : ' absorbs ') + (Q.length > 1 ? 'the most, ' : '') + sayQ(x, Math.abs(Q[0].q)) + ', which is not checked against what it can do.',
      '{sec:Results} gives ' + (!x.ways.length ? 'the figures' : x.ways.length > ROWS ? 'the flows on the ' + ROWS + ' most loaded branches' : 'the flow on ' + (x.ways.length === 1 ? 'the branch' : 'every branch')) + ' and {sec:Assumptions} the simplifications behind ' + (x.ways.length && x.ways.length <= ROWS ? 'it' : 'them') + '.');
  }
  // Who supplies and who draws.
  function supplied(x, R){
    if(!x.src.length) return x.snk.length ? '' : 'No active power is supplied or drawn on it.';
    var s = x.say(x.supply), t = x.say(x.demand), one = x.src.length === 1;
    var who = first(kinds(x.src, R), R) + (one ? ' supplies ' : ' supply ') + s.t;
    if(!x.snk.length) return who + ', and nothing draws any of it: all of it is lost on the way.';
    var to = kinds(x.snk, R);
    if(s.n === t.n) return who + ' to ' + to + '.';
    return who + ', of which ' + t.t.replace(/ (kW|MW)$/, '') + ' ' + t.u + ' reaches ' + to + '.';
  }
  function mostLoaded(x, rest, R){
    var B = x.B, pr = function(e){ return x.ld(B(e).load, B(e).load >= 10 ? 0 : 1); }, l = lead(rest, function(e){ return x.ld(B(e).load); }, x.tag, 'branches', R), next = rest[l.n];
    l.at = pr(rest[0]);
    if(B(rest[0]).load < 0.05) return 'the branches carry next to nothing';
    if(l.all && rest.length > 1) return 'the ' + (rest.length === x.ways.length ? '' : 'other ') + 'branches each carry ' + l.at + ' of their rating';
    return 'the most heavily loaded branch' + (l.n > 1 ? 'es are ' : ' is ') + l.text + ', ' + (l.n > 1 ? 'each ' : '') + 'at ' + l.at + ' of ' + (l.n > 1 ? 'their' : 'its') + ' rating' + (l.n === 1 && next ? (pr(next) === l.at ? ', just ahead of ' + x.tag(next) : ', ahead of ' + x.tag(next) + ' at ' + pr(next)) : '');
  }
  // The limits that are crossed, one sentence each: branches, low voltages, high voltages.
  function breaches(x, R){
    var B = x.B, V = x.V, out = [], full = x.lmax === 100, pr = function(e){ return x.ld(B(e).load, 0); }, pv = function(b){ return x.v(V(b)); };
    // Past ten the number is written in figures, which open no sentence.
    var open = function(n, many){
      var bus = many.indexOf('buses ') === 0, of = bus ? x.buses.length : x.rated.length;
      if(n <= 10) return R.cap(R.count(n)) + ' ' + many;
      return n === of ? 'All ' + n + ' ' + many : 'Of the ' + of + ' ' + (bus ? 'buses' : x.unrated ? 'branches with a rating' : 'branches') + ', ' + n + many.replace(/^\S+/, '');
    };
    var group = function(list, print, name, one, many, more){
      var l = lead(list, print, name, 'of them', R);
      out.push(list.length === 1 ? one(list[0], l.at) : open(list.length, many) + (l.all ? ', each at ' + l.at + more : ', ' + (l.n > 1 ? 'led by ' : 'the furthest past it ') + (l.n > 3 ? R.count(l.n) + ' of them' : l.text) + ' at ' + l.at + more) + '.');
    };
    if(x.over.length) group(x.over, pr, x.tag, function(e, at){ return R.cap(x.tag(e)) + ' carries ' + at + ' of its rating' + (full ? '' : ', against a limit of ' + num(x.lmax) + '%') + '.'; },
      full ? 'branches carry more than their rating' : 'branches carry more than the ' + num(x.lmax) + '% of their rating allowed', '');
    if(x.low.length) group(x.low, pv, x.nm, function(b, at){ return R.cap(x.nm(b)) + ' is at ' + at + ' per unit, below the lower voltage limit of ' + num(x.vmin) + '.'; },
      'buses are below the lower voltage limit of ' + num(x.vmin) + ' per unit', ' per unit');
    if(x.high.length) group(x.high, pv, x.nm, function(b, at){ return R.cap(x.nm(b)) + ' is at ' + at + ' per unit, above the upper voltage limit of ' + num(x.vmax) + '.'; },
      'buses are above the upper voltage limit of ' + num(x.vmax) + ' per unit', ' per unit');
    return out;
  }
  function pastRating(x, R, open){
    var e = x.past[0], p = x.res.dev[e.id].p, n = x.past.length;
    return open + ' ' + (n === 1 ? '' : R.count(n) + ' of them are past their rating. The furthest is ' + x.nm(e) + ', which ') + (n === 1 ? x.nm(e) + ' ' : '') + (p < 0 ? 'takes in ' : 'gives ') + x.say(Math.abs(p)).t + ' against a rating of ' + num(x.small ? e.p_nom * 1000 : e.p_nom) + (x.small ? ' kW' : ' MW') + '.';
  }
  function voltages(x, R){
    var V = x.V, pr = function(b){ return x.v(V(b)); };
    var lo = lead(x.vols, pr, x.nm, 'buses', R), hi = lead(x.vols.slice().reverse(), pr, x.nm, 'buses', R);
    if(lo.at === hi.at) return (x.buses.length === 2 ? 'Both' : 'All of the') + ' buses are at ' + lo.at + ' per unit.';
    var off = Math.max(Math.abs(V(x.vols[0]) - 1), Math.abs(V(x.vols[x.vols.length - 1]) - 1));
    var within = ', so every bus is within ' + String(Math.ceil(off * 1000 - 1e-6) / 10) + '% of its nominal voltage.';
    if(commas(lo, hi)) return 'The lowest voltage is ' + lo.at + ' per unit (' + lo.text + ') and the highest ' + hi.at + ' per unit (' + hi.text + ')' + within;
    return 'Voltages run from ' + lo.at + ' per unit at ' + lo.text + ' to ' + hi.at + ' per unit at ' + hi.text + within;
  }
  // A name with a comma of its own cannot stand in "from … at A to … at B": it goes in brackets.
  function commas(){ return [].some.call(arguments, function(l){ return /,/.test(l.text); }); }
  // Links, and a network in several parts.
  function parts(x, R){
    var live = x.islands.filter(function(i){ return i.live; }), s = [], n = live.length;
    var moving = x.links.filter(function(e){ return x.B(e).s > EPS; });
    var ties = moving.filter(function(e){ return x.ties.indexOf(e) >= 0; });
    var ideal = live.filter(function(i){ return i.ideal; });
    if(n > 1) s.push('The network is in ' + R.count(n) + ' parts, each balanced on its own' + (ties.length ? '' : ' and with nothing carrying power from one to another') + '.');
    if(moving.length){
      var e = moving.slice().sort(function(a, b){ return x.B(b).s - x.B(a).s; })[0], r = x.B(e), back = r.p0 < 0, sent = Math.abs(back ? r.p1 : r.p0), got = Math.abs(back ? r.p0 : r.p1);
      var a = x.say(sent), b = x.say(got), from = x.nm(x.by[back ? e.bus1 : e.bus0]), to = x.nm(x.by[back ? e.bus0 : e.bus1]);
      s.push((moving.length > 1 ? 'The largest of ' + R.count(moving.length) + ' HVDC links, ' + x.nm(e) + ',' : 'An HVDC link' + (/^(hvdc )?link( \d+)?$/i.test(x.nm(e)) ? '' : ', ' + x.nm(e) + ',')) + ' takes ' + a.t + ' from ' + from + (a.n === b.n ? ' to ' + to + ' with next to no loss.' : ' and delivers ' + b.t + ' to ' + to + '.'));
    }
    if(ideal.length) s.push(R.cap(ideal.length <= 3 ? R.list(ideal.map(function(i){ return x.nm(i.bus); })) : R.count(ideal.length) + ' buses') + (ideal.length === 1 ? ' has no generator to balance it, so an ideal source stands' : ' have no generator to balance them, so ideal sources stand') + ' in for one.');
    return s.join(' ');
  }
  function cost(x, R){
    var B = x.B, s = [], live = x.islands.filter(function(i){ return i.live; }), any = x.loss > EPS && x.supply > EPS && x.lossy.length > 0;
    if(any){
      var top = x.lossy[0], share = B(top).loss / x.loss, word = part(x.loss, x.supply), only = x.lossy.length === 1;
      s.push((x.ac ? 'Moving the power costs ' : 'The only loss the DC load flow counts is that of ' + (x.links.length === 1 ? 'the HVDC link' : 'the HVDC links') + ': ') + x.say(x.loss).t + (x.ac ? ' in losses' : '') + ', ' + word + ' of what is supplied'
        + (x.ac && x.ways.length > 1 ? (only ? ', all of it on ' + x.tag(top) : x.snk.length && share >= 0.2 ? '. Of that, ' + R.part(share) + ' is lost on ' + x.tag(top) : '') : '') + '.');
    }
    if(live.length === 1 && live[0].gen && x.gens.length > 1){
      var g = live[0].gen, p = x.res.dev[g.id].p, shared = x.dist;
      if(shared) s.push('The gap between what the units are set to and what the network needs is shared among them in proportion to their ' + (x.byRating ? 'ratings' : 'dispatch') + '.');
      else if(x.past.indexOf(g) >= 0) s.push(R.cap(x.nm(g)) + ' is the unit that balances the network' + (any && x.ac && p > EPS ? ', losses included' : '') + '.');
      else s.push(R.cap(x.nm(g)) + ' balances the network: it ' + (Math.abs(p) <= EPS ? 'has nothing left to give' : p > 0 ? 'gives the ' + x.say(p).t.replace(/^about /, '') + ' the other units do not' : 'takes in the ' + x.say(-p).t.replace(/^about /, '') + ' that is left over') + (any && x.ac && p > EPS ? ', losses included' : '') + '.');
    }
    return s.join(' ');
  }
  // Units and ideal sources whose reactive power is a result, the largest first.
  function reactive(x){
    return x.gens.filter(function(e){ return x.res.dev[e.id].control !== 'PQ'; }).map(function(e){ return { e: e, q: x.res.dev[e.id].q }; })
      .concat(x.islands.filter(function(i){ return i.ideal && i.live; }).map(function(i){ return { e: i.bus, q: i.q, ideal: true }; }))
      .filter(function(q){ return isFinite(q.q); }).sort(function(a, b){ return Math.abs(b.q) - Math.abs(a.q); });
  }
  function holder(x, q){ return (q.ideal ? 'the ideal source at ' : '') + x.nm(q.e); }
  function sayQ(x, q){ var s = x.say(q); return s.t.replace(' kW', ' kVAr').replace(' MW', ' MVAr'); }

  /* ── 2 Methodology ── */
  function methodology(d, x, R){
    d.section('Methodology');
    (x.ac ? acMethod : dcMethod)(d, x, R);
    if(x.links.length){
      if(x.ac ? !(x.lines.length + x.trs.length) : !x.rated.length) d.h('HVDC links');
      d.p('An HVDC link carries the power it is set to, whatever the voltages at its ends, and loses a fixed share of it.' + (x.ac ? ' It draws and gives no reactive power.' : ''));
      d.math('link');
      d.where([['Ps', 'power sent into the link, and power that arrives'], ['eta', 'efficiency of the link']]);
      if(x.ties.length) d.p('A link does not join the networks at its ends into one: each side is balanced by a source of its own.');
    }
  }
  function acMethod(d, x, R){
    var n = { Slack: 0, PV: 0, PQ: 0 };
    x.buses.forEach(function(b){ var c = x.res.bus[b.id].control; n[c] = (n[c] || 0) + 1; });
    var extra = [x.shunts.length && 'shunts', x.stores.length && 'storage units', x.links.length && 'HVDC links'].filter(Boolean);
    d.h('Power balance at each bus');
    if(!(x.lines.length + x.trs.length)) noWires(d, x);
    else {
    d.p('At every bus, what the sources give less what the loads draw has to leave through the branches. How much leaves depends on the voltages at both ends of each branch and on its impedance:');
    d.math('p'); d.math('q');
    d.where([['Pi', 'active and reactive power that leave bus i into the network'], ['Vi', 'voltage at bus i, per unit of its nominal voltage, and its angle'], ['tik', 'angle between two buses, the angle at i less the angle at k'],
      ['N', 'number of buses in ' + (n.Slack > 1 ? 'that part of the network' : 'the network')], ['Y', 'an entry of the admittance matrix, built from the impedance of every line' + (x.trs.length ? ' and transformer' : '') + ', the charging of the lines' + (x.trs.length ? ' and the taps and phase shifts of the transformers' : '')]]);
    d.p('What is left over at a bus is its mismatch. The network is solved when there is none:');
    d.math('mis');
    d.where([['Pin', 'active power that sources give and loads draw at bus i, and the same for reactive power' + (extra.length ? ' (' + R.list(extra) + ' count here too)' : '')]]);
    d.p('A ' + (n.Slack > 1 ? 'slack bus, one in each separate part of the network, holds' : 'slack bus holds') + ' its voltage and sets the zero of the angles. The active and reactive power of its source are whatever balances the ' + (n.Slack > 1 ? 'part' : 'network') + ', losses included.',
      n.PV > 0 && 'At ' + (n.PV === 1 ? 'the one PV bus' : 'the ' + R.count(n.PV) + ' PV buses') + ' the active power and the voltage are held, and the angle and the reactive power are found.',
      n.PQ > 0 && 'At ' + (n.PQ === 1 ? 'the one PQ bus' : 'the ' + R.count(n.PQ) + ' PQ buses') + ' the active and reactive power are given, and the voltage and the angle are found.',
      n.PV + n.PQ > 0 && 'That leaves ' + count(n.PV + n.PQ, 'angle', 'angles', R) + (n.PQ ? ' and ' + count(n.PQ, 'voltage', 'voltages', R) : '') + ' to find, from as many equations.');
    if(n.PV + n.PQ > 0){
      d.h('Solving the balance');
      d.p('The balance is not linear in the voltages and angles, so it is approached in steps with the Newton-Raphson method. Each step takes the mismatches that are left and works out the change in angles and voltages that would close them if the equations were linear:');
      d.math('newton');
      d.where([['J', 'the Jacobian: how the powers change with each angle and voltage, worked out again at every step'], ['dV', 'change in the angles and voltages that are still to be found'], ['dP', 'mismatches at the buses where the power is given']]);
      d.p('The steps repeat until the mismatch at every bus is negligible' + (x.iters > 0 ? ', which took ' + count(x.iters, 'step', 'steps', R) + ' here' : '') + '.');
    }
    }
    if(x.dist){
      d.p('The gap between the power the units are set to and what the load and the losses need is shared among the generating units of ' + (n.Slack > 1 ? 'each part of the network' : 'the network') + ', in proportion to their ' + (x.byRating ? 'ratings' : 'set output') + ':');
      d.math('dslack');
      d.where([['g', 'the generating units'], ['Pset', 'active power unit g is set to'], ['PL', 'active power drawn by the loads, and lost'], ['sg', (x.byRating ? 'rating' : 'set output') + ' of unit g'], ['wg', 'share of the gap that unit g takes']]);
    }
    if(x.lines.length + x.trs.length){
      d.h(x.rated.length ? (x.links.length ? 'Losses, loading and HVDC links' : 'Losses and loading') : (x.links.length ? 'Losses and HVDC links' : 'Losses'));
      d.p('The voltages and angles give the flow into each branch at both of its ends. The active power that goes in and does not come out is lost' + (x.rated.length ? ', and the end with the larger apparent power sets the loading:' : ':'));
      d.math('loss');
      if(x.rated.length) d.math('load');
      d.where([['Pb', 'active power that flows into branch b at each end; it is negative where power comes out'], x.rated.length > 0 && ['lb', 'loading of branch b'], x.rated.length > 0 && ['Sb', 'apparent power at each end'], x.rated.length > 0 && ['Sr', 'rating of branch b']]);
    }
  }
  // With no line or transformer there is nothing to iterate: each bus is one sum.
  function noWires(d, x){
    d.p('The network has no line or transformer' + (x.links.length ? ', and the power on an HVDC link is set' : '') + ', so at ' + (x.buses.length === 1 ? 'the bus' : 'every bus') + ' what the sources give has to equal what the loads' + (x.shunts.length ? ' and shunts' : '') + ' draw' + (x.links.length ? ' and the links take away' : '') + '. '
      + (x.islands.length > 1 ? 'In each separate part of the network one source closes that sum' : 'One source closes that sum') + (x.ac ? ' and holds the voltage of its bus.' : '.'));
    if(x.ac){
      d.p('The mismatch of a bus is what is left of that sum. With no line or transformer no power leaves along one, and the mismatch is zero when the bus balances:');
      d.math('mis');
      d.where([['Pi', 'active and reactive power that leave bus i into lines and transformers, here zero'], ['Pin', 'active power that sources give and loads draw at bus i, and the same for reactive power']]);
    } else {
      d.p('At each bus the sum reads:');
      d.math('dcbal');
      d.where([['Pik', 'active power that flows from bus i along a line or a transformer, here none'], ['Pin', 'active power that sources give and loads draw at bus i']]);
    }
  }
  function dcMethod(d, x, R){
    var shift = x.trs.some(function(e){ var t = LF.trType(e); return t ? t.phase_shift : e.phase_shift; });
    d.h('The DC load flow');
    if(!(x.lines.length + x.trs.length)) noWires(d, x);
    else {
    d.p('The study uses the linear form of the load flow. Every voltage is taken as nominal, resistance is left out, and the angles between buses are taken as small enough for their sine to equal the angle itself. The flow on ' + (x.trs.length ? (x.lines.length ? 'a line or a transformer' : 'a transformer') : 'a line') + ' then depends on two angles and one reactance:');
    d.math('dcflow');
    d.where([['Pik', 'active power that flows from bus i to bus k'], ['ti', 'voltage angles at the two buses, in radians'], ['x', 'reactance of the branch, per unit']]);
    d.p(shift && 'The phase shift of a transformer adds to the angle between its two ends.', 'At every bus, what flows out has to equal what the sources there give less what the loads draw:');
    d.math('dcbal');
    d.where([['Pin', 'active power that sources give and loads draw at bus i']]);
    d.p('This is one set of linear equations, solved in a single step. The slack source of ' + (x.islands.length > 1 ? 'each separate part of the network' : 'the network') + ' supplies the load that the other sources do not, and its bus sets the zero of the angles.');
    }
    if(x.rated.length){
      d.h(x.links.length ? 'Loading and HVDC links' : 'Loading');
      d.p('With no reactive power in the model, the loading of a branch is its active power against its rating:');
      d.math('dcload');
      d.where([['lb', 'loading of branch b'], ['Pabs', 'active power on the branch'], ['Sr', 'rating of the branch']]);
    }
  }

  /* ── 3 Assumptions ── */
  function assumptions(d, x, R){
    var typedL = x.lines.filter(LF.lineType), typedT = x.trs.filter(LF.trType), name = x.nm, live = x.islands.filter(function(i){ return i.live; });
    var some = function(list, f){ return list.length <= 3 ? R.list(list.map(f || name)) : ''; };
    d.section('Assumptions');
    d.p('The results rest on the points below, which follow from the network and the options in {sec:Input Data}.');
    var made = function(list){ var k = list.map(function(e){ return !/^(Al\/St|HTLS)/.test(e.type) ? 'types' : / (240\/40|560\/50) /.test(e.type) ? 'oeding' : ''; }).filter(function(q, i, a){ return q && a.indexOf(q) === i; }).sort().reverse(); return k.length ? ' {ref:' + k.join(',') + '}' : ''; };
    d.h('The network');
    d.bullets([
      'The network is balanced between its three phases and in steady state. The study covers a single moment, with no change over time.',
      !x.ac && 'Every voltage is 1 per unit. Resistance, reactive power and the losses of ' + wires(x) + ' are not part of the model.',
      x.ac && x.trs.length > 0 && 'Transformer taps stay where they are set. Nothing moves to bring a voltage back within its limits.',
      typedL.length > 0 && (typedL.length === x.lines.length ? (x.lines.length === 1 ? 'The line is' : 'The lines are') : first(count(typedL.length, 'line is', 'lines are', R), R)) + ' described by standard types' + made(typedL) + ' with data for 50 Hz. ' + (typedL.length === 1 ? 'Its rating is' : 'Their ratings are') + ' √3 × nominal voltage × rated current × number of circuits.',
      typedT.length > 0 && (typedT.length === x.trs.length ? (x.trs.length === 1 ? 'The transformer is' : 'The transformers are') : first(count(typedT.length, 'transformer is', 'transformers are', R), R)) + ' described by standard types {ref:types} with data for 50 Hz.'
    ].concat(mismatch(x, R), [
      x.free.length > 0 && (some(x.free) ? R.cap(some(x.free)) : first(count(x.free.length, 'device', 'devices', R), R)) + (x.free.length === 1 ? ' is' : ' are') + ' not connected to a bus and ' + (x.free.length === 1 ? 'plays' : 'play') + ' no part in the results.'
    ]));
    d.h('Sources and loads');
    var lone = function(i){ return !i.ideal && !(x.dist && i.gens.length > 1); }, same = live.length > 1 && live.length < 5 && live.every(lone);
    var slack = same ? [R.list(live.map(function(i){ return name(i.gen) + ' at ' + name(i.bus); })).replace(/^./, function(c){ return c.toUpperCase(); }) + ' are the slack sources, one for each part of the network. Each ' + (x.ac ? 'holds the reference voltage of its part and ' : '')
      + 'supplies or takes whatever the other sources and the loads there leave' + (x.ac ? ', losses included' : '') + '.'] : live.slice(0, 4).map(function(i){
      var where = live.length > 1 ? ' for the ' + (i.n > 1 ? 'part of the network around it' : 'bus it stands on') : '';
      if(i.ideal) return R.cap(name(i.bus)) + ' has no generator in its part of the network, so it is held at ' + (x.ac ? x.v(x.V(i.bus)) : '1') + ' per unit by an ideal source that gives whatever is needed.';
      if(x.dist && i.gens.length > 1) return R.cap(name(i.gen)) + ' at ' + name(i.bus) + ' holds the reference voltage and angle' + where + ', and the gap in active power is shared among ' + (i.gens.length === 2 ? 'both' : 'all ' + R.count(i.gens.length)) + ' generating units.';
      return R.cap(name(i.gen)) + ' at ' + name(i.bus) + ' is the slack' + where + ': it ' + (x.ac ? 'holds the reference voltage and ' : '') + 'supplies or takes whatever the other sources and the loads leave' + (x.ac && x.lines.length + x.trs.length ? ', losses included' : '') + '.';
    });
    var held = x.gens.filter(function(e){ return x.res.dev[e.id].control === 'PV'; }), turned = held.filter(function(e){ return e.control === 'Slack'; });
    var fixed = x.gens.filter(function(e){ return x.res.dev[e.id].control === 'PQ'; });
    d.bullets(slack.concat([
      live.length > 4 && 'The other ' + count(live.length - 4, 'part', 'parts', R) + ' of the network ' + (live.length === 5 ? 'has' : 'have') + ' a slack of ' + (live.length === 5 ? 'its' : 'their') + ' own.',
      x.ac && turned.length > 0 && (some(turned) ? R.cap(some(turned)) : first(count(turned.length, 'unit', 'units', R), R)) + (turned.length === 1 ? ' is' : ' are') + ' set as slack too, but a part of the network has one slack, so ' + (turned.length === 1 ? 'it holds' : 'they hold') + ' voltage and set output instead.',
      x.ac && held.length > 0 && 'A unit that holds a voltage gives or absorbs whatever reactive power that takes, with no limit.',
      x.ac && fixed.length > 0 && (some(fixed) ? R.cap(some(fixed)) : first(count(fixed.length, 'unit', 'units', R), R)) + (fixed.length === 1 ? ' gives' : ' give') + ' a fixed active and reactive power and ' + (fixed.length === 1 ? 'does' : 'do') + ' not support the voltage.',
      x.ac && x.loads.length > 0 && (x.loads.length === 1 ? 'The load draws' : 'Loads draw') + ' the same active and reactive power at any voltage.',
      x.ac && x.shunts.length > 0 && (x.shunts.length === 1 ? 'The shunt is a constant impedance, so its' : 'Shunts are constant impedances, so their') + ' power changes with the square of the voltage.',
      x.stores.length > 0 && (x.stores.length === 1 ? 'The storage unit gives or takes' : 'Storage units give or take') + ' the power set, and the energy left in ' + (x.stores.length === 1 ? 'it' : 'them') + ' is not followed.',
      x.links.length > 0 && (x.links.length === 1 ? 'The HVDC link carries' : 'HVDC links carry') + ' the power set and ' + (x.links.length === 1 ? 'does' : 'do') + ' not respond to what happens at either end.',
      x.gens.concat(x.stores).some(function(e){ return e.p_nom > 0; }) && 'The rating of a source does not limit what it gives or takes.'
    ]));
    if(x.checked){
      d.h('Limits');
      d.bullets([
        x.ac && 'A voltage is within its limits from ' + num(x.vmin) + ' to ' + num(x.vmax) + ' per unit.',
        x.rated.length > 0 && 'A branch is within its limit up to ' + num(x.lmax) + '% of its rating.',
        !x.rated.length && x.ways.length > 0 && (x.ways.length === 1 ? 'The branch has no rating, so its loading is not checked.' : 'No branch has a rating, so no loading is checked.'),
        x.rated.length > 0 && x.unrated > 0 && first(count(x.unrated, 'branch has', 'branches have', R), R) + ' no rating, so ' + (x.unrated === 1 ? 'its' : 'their') + ' loading is not checked.',
        'The limits only sort the results. A ' + [x.ac && 'voltage', x.rated.length && 'loading'].filter(Boolean).join(' or a ') + ' past one does not change the flows, and no source is redispatched around it.'
      ]);
    }
  }
  // Data that do not fit where they are used: the reader has to know what was done with them.
  function mismatch(x, R){
    var out = [];
    x.lines.forEach(function(e){
      var a = x.by[e.bus0], b = x.by[e.bus1], t = LF.lineType(e), kv = t ? LF.lineTypeKv(e.type) : NaN;
      if(isFinite(kv) && Math.abs(kv - a.v_nom) > 1e-9) out.push(R.cap(x.tag(e)) + ' uses a type made for ' + num(kv) + ' kV on a ' + num(a.v_nom) + ' kV bus.');
      if(a.v_nom !== b.v_nom) out.push(R.cap(x.tag(e)) + ' joins buses of ' + num(a.v_nom) + ' kV and ' + num(b.v_nom) + ' kV with no transformer. It is treated as a line at ' + num(a.v_nom) + ' kV.');
    });
    x.trs.forEach(function(e){
      var a = x.by[e.bus0], b = x.by[e.bus1], t = LF.trType(e);
      if(t && (Math.abs(t.v_nom_0 - a.v_nom) > 1e-9 || Math.abs(t.v_nom_1 - b.v_nom) > 1e-9)) out.push(R.cap(x.tag(e)) + ' uses a ' + num(t.v_nom_0) + '/' + num(t.v_nom_1) + ' kV type between buses of ' + num(a.v_nom) + ' kV and ' + num(b.v_nom) + ' kV.');
    });
    return out.length > 6 ? out.slice(0, 5).concat(first(R.count(out.length - 5) + ' more branches', R) + ' use a type or join buses of a nominal voltage other than their own.') : out;
  }

  // Whether the network is still the WSCC system of the Quick Start: every element of it, whatever it is called and wherever it is drawn.
  function published(x){
    var bare = function(m){ return JSON.stringify(m.el.map(function(e){ var o = {}; Object.keys(e).sort().forEach(function(k){ if(k !== 'at' && k !== 'name' && k !== '_at') o[k] = e[k]; }); return o; })); };
    return bare(LF.load(LF.compact(x.m))) === bare(LF.load(LF.PRESETS.wscc9));
  }

  /* ── 4 Input Data ── */
  function inputs(d, x, R){
    var name = x.raw, bus = function(id){ return name(x.by[id]); }, keep = kept(x);
    d.section('Input Data');
    d.p('The network has ' + R.list([count(x.buses.length, 'bus', 'buses', R), x.lines.length && count(x.lines.length, 'line', 'lines', R), x.trs.length && count(x.trs.length, 'transformer', 'transformers', R), x.links.length && count(x.links.length, 'HVDC link', 'HVDC links', R),
      [['grid', 'grid connection'], ['gen', 'generator'], ['pv', 'solar plant'], ['wind', 'wind farm']].map(function(k){ var n = x.gens.filter(function(e){ return (e.grid ? 'grid' : e.style || 'gen') === k[0]; }).length; return n && count(n, k[1], k[1] + 's', R); }), x.loads.length && count(x.loads.length, 'load', 'loads', R), x.shunts.length && count(x.shunts.length, 'shunt', 'shunts', R), x.stores.length && count(x.stores.length, 'storage unit', 'storage units', R)].flat().filter(Boolean)) + '. The tables below hold what was entered for each' + ([x.buses, x.lines, x.trs, x.links, x.gens, x.loads, x.shunts, x.stores].some(function(l){ return l.length > ROWS; }) ? ', with up to ' + ROWS + ' of a kind' : '') + '.', published(x) && 'Its buses, impedances, loads and dispatch are those of the WSCC nine-bus system {ref:wscc}.');
    d.h('Method and limits');
    d.pairs([
      ['Load flow', x.ac ? 'AC, Newton-Raphson' : 'DC, linear'],
      x.ac && ['Slack', x.dist ? 'Shared in proportion to ' + (x.byRating ? 'rating' : 'dispatch') : x.islands.length > 1 ? 'One source in each part of the network' : 'One source'],
      x.ac && ['Voltage limits', num(x.vmin) + ' to ' + num(x.vmax) + ' p.u.'],
      x.rated.length > 0 && ['Highest loading', num(x.lmax) + '% of the rating']
    ]);
    var table = function(key, title, list, cols, row, note){
      if(!list.length) return;
      var rows = keep(list);
      d.table(key, { caption: title, cols: cols, rows: rows.map(row), note: [note, rows.length < list.length && 'The ' + rows.length + ' of ' + list.length + (list[0].c === 'Bus' ? x.ac ? ' outside or nearest their voltage limits.' : ' that send or take the most power.' : LF.BRANCH[list[0].c] && list.some(function(e){ return isFinite(x.B(e).load); }) ? ' with the highest loading.' : ' that carry the most power.')].filter(Boolean).join(' ') });
    };
    var L = function(h){ return { head: h, left: true }; }, N = function(h){ return { head: h }; };
    var holds = function(b){ return x.res.bus[b.id].control !== 'PQ' && x.res.bus[b.id].control !== ''; }, someHeld = x.ac && x.buses.some(holds);
    d.h(x.ways.length ? 'Buses and branches' : 'Buses');
    table('inBus', 'Buses', x.buses, [L('Bus'), N('Nominal\n(kV)')].concat(someHeld ? [N('Voltage set point\n(p.u.)')] : []), function(b){ return [name(b), num(b.v_nom)].concat(someHeld ? [holds(b) ? num(b.v_mag_pu_set) : '–'] : []); },
      someHeld && x.buses.some(function(b){ return !holds(b); }) && 'Only a bus with a unit that holds its voltage has a set point.');
    var own = x.lines.filter(function(e){ return !LF.lineType(e); }), typed = x.lines.filter(function(e){ return LF.lineType(e); }), g = own.some(function(e){ return e.g; });
    var rating = function(e){ return x.B(e).rating > 0 ? num(x.B(e).rating) : '–'; };
    table('inLine', 'Lines', own, [L('Line'), L('From'), L('To')].concat(x.ac ? [N('R\n(Ω)')] : [], [N('X\n(Ω)')], x.ac ? [N('B\n(µS)')] : [], x.ac && g ? [N('G\n(µS)')] : [], [N('Rating\n(MVA)')]),
      function(e){ return [name(e), bus(e.bus0), bus(e.bus1)].concat(x.ac ? [num(e.r)] : [], [num(e.x)], x.ac ? [num(e.b * 1e6)] : [], x.ac && g ? [num(e.g * 1e6)] : [], [rating(e)]); });
    table('inTyped', own.length ? 'Lines of a standard type' : 'Lines', typed, [L('Line'), L('From'), L('To'), L('Type'), N('Length\n(km)'), N('Circuits'), N('Rating\n(MVA)')],
      function(e){ return [name(e), bus(e.bus0), bus(e.bus1), clean(e.type), num(e.length), num(e.num_parallel), rating(e)]; });
    var ownT = x.trs.filter(function(e){ return !LF.trType(e); }), typT = x.trs.filter(function(e){ return LF.trType(e); }), any = function(k, dflt){ return ownT.some(function(e){ return e[k] !== dflt; }); };
    var tapped = ownT.filter(function(e){ return e.tap_ratio !== 1; }), toSide = tapped.filter(function(e){ return e.tap_side; });
    var tap = tapped.length > 0, ph = any('phase_shift', 0), mg = x.ac && any('g', 0), mb = x.ac && any('b', 0);
    table('inTr', 'Transformers', ownT, [L('Transformer'), L('From'), L('To'), N('Rating\n(MVA)'), N('X\n(p.u.)')].concat(x.ac ? [N('R\n(p.u.)')] : [], tap ? [N('Tap ratio')] : [], ph ? [N('Phase shift\n(°)')] : [], mg ? [N('G\n(p.u.)')] : [], mb ? [N('B\n(p.u.)')] : []),
      function(e){ return [name(e), bus(e.bus0), bus(e.bus1), num(e.s_nom), num(e.x)].concat(x.ac ? [num(e.r)] : [], tap ? [num(e.tap_ratio)] : [], ph ? [num(e.phase_shift)] : [], mg ? [num(e.g)] : [], mb ? [num(e.b)] : []); },
      'Impedances are per unit on the transformer’s own rating.' + (tap ? ' The tap ratio is on the ' + (!toSide.length ? 'From side.' : toSide.length === tapped.length ? 'To side.' : 'From side, except on ' + R.list(toSide.map(name)) + '.') : ''));
    table('inTrTyped', ownT.length ? 'Transformers of a standard type' : 'Transformers', typT, [L('Transformer'), L('From'), L('To'), L('Type'), N('Tap\nposition'), N('Units'), N('Rating\n(MVA)')],
      function(e){ return [name(e), bus(e.bus0), bus(e.bus1), clean(e.type), num(e.tap_position), num(e.num_parallel), rating(e)]; });
    table('inLink', 'HVDC links', x.links, [L('Link'), L('From'), L('To'), N('Power sent\n(MW)'), N('Efficiency'), N('Rating\n(MW)')], function(e){ return [name(e), bus(e.bus0), bus(e.bus1), num(e.p_set), num(e.efficiency * 100) + '%', rating(e)]; },
      x.links.some(function(e){ return e.p_set < 0; }) && 'A negative figure is sent from To to From.');
    if(x.gens.length + x.loads.length + x.shunts.length + x.stores.length) d.h('Sources and loads');
    var bal = function(e){ return x.res.dev[e.id].control === 'Slack' && !x.dist; }, hasQ = x.ac && x.gens.some(function(e){ return x.res.dev[e.id].control === 'PQ'; }), hasR = x.gens.some(function(e){ return e.p_nom > 0; });
    table('inGen', 'Generating units and grids', x.gens, [L('Unit'), L('Kind'), L('Bus')].concat(x.ac ? [L('Control')] : [], [N('Active power\n(MW)')], hasQ ? [N('Reactive power\n(MVAr)')] : [], hasR ? [N('Rating\n(MW)')] : []),
      function(e){ return [name(e), kindOf(e), bus(e.bus)].concat(x.ac ? [e.control] : [], [bal(e) ? '–' : num(e.p_set)], hasQ ? [x.res.dev[e.id].control === 'PQ' ? num(e.q_set) : '–'] : [], hasR ? [e.p_nom > 0 ? num(e.p_nom) : '–'] : []); },
      (x.gens.some(bal) || hasQ && x.gens.some(function(e){ return x.res.dev[e.id].control !== 'PQ'; })) && 'A dash stands for a power that the load flow finds' + (hasR && x.gens.some(function(e){ return !(e.p_nom > 0); }) ? ', or a rating that was not given' : '') + '.');
    var pq = function(e){ return [name(e), bus(e.bus), num(e.p_set)].concat(x.ac ? [num(e.q_set)] : []); }, PQ = [N('Active power\n(MW)')].concat(x.ac ? [N('Reactive power\n(MVAr)')] : []);
    table('inLoad', 'Loads', x.loads, [L('Load'), L('Bus')].concat(PQ), pq);
    table('inShunt', 'Shunts', x.shunts, [L('Shunt'), L('Bus')].concat(x.ac ? [N('Reactive power given\n(MVAr at 1 p.u.)')] : [], [N('Active power drawn\n(MW at 1 p.u.)')]), function(e){ var k = Math.pow(x.by[e.bus].v_nom, 2); return [name(e), bus(e.bus)].concat(x.ac ? [num(e.b * k)] : [], [num(e.g * k)]); });
    table('inStore', 'Storage units', x.stores, [L('Unit'), L('Bus')].concat(PQ, [N('Rating\n(MW)')]), function(e){ return pq(e).concat([e.p_nom > 0 ? num(e.p_nom) : '–']); }, 'Positive when the unit discharges.');
  }
  function kindOf(e){ return e.grid ? 'Grid' : e.style === 'pv' ? 'Solar' : e.style === 'wind' ? 'Wind' : 'Generator'; }
  /* A long table keeps the rows that matter: buses outside or nearest their voltage limits, branches by loading,
     devices by power. The input tables keep the same rows as the result tables. */
  function kept(x){
    var rank = {}, near = function(b){ var v = x.V(b); return Math.max(x.vmin - v, v - x.vmax); };
    x.rank = function(e){
      if(rank[e.id] !== undefined) return rank[e.id];
      var r = e.c === 'Bus' ? (x.ac ? near(e) : R0(x.net(e).p)) : LF.BRANCH[e.c] ? (isFinite(x.B(e).load) ? 1e6 + x.B(e).load : R0(x.B(e).s)) : R0(x.res.dev[e.id].p) + 1e-3 * R0(x.res.dev[e.id].q);
      return rank[e.id] = r;
    };
    x.keep = function(list, sorted){
      if(list.length <= ROWS) return list;
      return list.map(function(e, i){ return { e: e, i: i }; }).sort(function(a, b){ return x.rank(b.e) - x.rank(a.e) || a.i - b.i; }).slice(0, ROWS).map(function(q){ return q.e; });
    };
    // What a bus sends into its lines and transformers.
    x.net = function(b){
      var p = 0, q = 0;
      x.lines.concat(x.trs).forEach(function(e){ var r = x.B(e); if(e.bus0 === b.id){ p += r.p0; q += r.q0 || 0; } if(e.bus1 === b.id){ p += r.p1; q += r.q1 || 0; } });
      return { p: p, q: q };
    };
    return x.keep;
  }
  function R0(v){ return isFinite(v) ? Math.abs(v) : 0; }

  /* ── 5 Results ── */
  function results(d, x, R, pic){
    var B = x.B, V = x.V, name = x.raw, bus = function(id){ return name(x.by[id]); }, dev = function(e){ return x.res.dev[e.id]; };
    var L = function(h){ return { head: h, left: true }; }, N = function(h){ return { head: h }; };
    d.section('Results');
    d.p('The load flow gives the ' + (x.ac ? 'voltage' : 'angle') + (x.buses.length === 1 ? ' at the bus' : ' at every bus') + (x.ways.length ? ' and the power on every branch' : '') + ' for the moment studied.' + (x.checked ? ' The results are then held against the limits.' : ''));
    var top = x.rated[0], lo = x.vols[0], hi = x.vols[x.vols.length - 1], alone = function(b){ return x.vols.filter(function(o){ return x.v(V(o)) === x.v(V(b)); }).length === 1; };
    var unknowns = x.buses.some(function(b){ return x.res.bus[b.id].control !== 'Slack'; });
    d.metrics([
      { label: 'Load flow', value: !x.ac ? 'DC, linear' : unknowns ? 'Converged' : 'Solved', sub: !x.ac ? 'solved in one step' : !unknowns ? 'no unknowns to find' : x.iters ? 'in ' + count(x.iters, 'step', 'steps', R) : 'at the first guess' },
      !x.ac && !x.links.length ? { label: 'Losses', value: 'None', sub: 'left out of a DC load flow' } : { label: 'Losses', value: x.p(x.loss) + ' MW', sub: x.supply > EPS ? (x.loss > EPS ? part(x.loss, x.supply) + ' of ' : 'of ') + x.p(x.supply) + ' MW supplied' : '' },
      x.ac && { label: 'Voltage range', value: x.v(V(lo)) === x.v(V(hi)) ? x.v(V(lo)) : x.v(V(lo)) + '–' + x.v(V(hi)), sub: 'p.u.' + (x.v(V(lo)) === x.v(V(hi)) ? '' : alone(lo) && alone(hi) ? ', ' + name(lo) + ' to ' + name(hi) : alone(lo) ? ', lowest at ' + name(lo) : alone(hi) ? ', highest at ' + name(hi) : '') },
      x.ways.length > 0 && { label: 'Highest loading', value: top ? x.ld(B(top).load) : '–', sub: top ? (x.rated[1] && x.ld(B(x.rated[1]).load) === x.ld(B(top).load) ? 'more than one branch' : name(top)) : 'no branch has a rating' }
    ].filter(Boolean));

    d.h('Single-line diagram');
    // A link carries no colour of its own.
    var seen = x.rated.some(function(e){ return e.c !== 'Link'; });
    d.p('{fig:sld} is the network with the result written on it' + (x.ways.length ? ': ' + (x.ac ? 'the voltage at each bus and the power on each branch' : 'the active power on each branch') : '') + '.',
      (x.ac || seen) && (seen ? 'A line' + (x.trs.length ? ' or a transformer' : '') + ' is drawn thicker as its loading rises. ' : '') + 'Colour starts to show as ' + (x.ac && seen ? 'a voltage or a loading' : x.ac ? 'a voltage' : 'a loading') + ' nears its limit, and red marks what is past one.');
    d.fig('sld', pic, 'Single-line diagram' + (x.title ? ', ' + x.title : ''));
    d.p(sources(x, R), sinks(x, R));
    d.p(x.rated.length > 0 && loadings(x, R), x.ac && x.buses.length > 1 && volts(x, R));
    if(x.ac) d.p(mvar(x, R));

    if(x.checked) limits(d, x, R);

    d.h('Buses');
    var keep = x.keep, many = x.islands.length > 1, partOf = {};
    x.islands.forEach(function(i, n){ Object.keys(i.inside).forEach(function(id){ partOf[id] = n + 1; }); });
    var bs = keep(x.buses), flows = x.lines.length + x.trs.length > 0;
    d.p('{tab:bus} gives ' + (x.ac ? 'the voltage and angle' : 'the angle') + ' at ' + (bs.length < x.buses.length ? 'the ' + bs.length + ' buses ' + (x.ac ? 'outside or nearest their voltage limits' : 'that send or take the most power') : x.buses.length === 1 ? 'the bus' : 'each bus') + (flows ? ', and the power ' + (x.buses.length === 1 ? 'the bus' : 'each one') + ' sends into its ' + wires(x) + '. That power is negative at a bus that takes more than it gives' : '') + '.', angles(x, R));
    d.table('bus', { caption: 'Buses', cols: [L('Bus')].concat(x.ac ? [L('Type'), N('Voltage\n(p.u.)'), N('Voltage\n(kV)')] : [], [N('Angle\n(°)')], flows ? [N('Active\n(MW)')] : [], flows && x.ac ? [N('Reactive\n(MVAr)')] : [], many ? [N('Part')] : []),
      rows: bs.map(function(b){ var r = x.res.bus[b.id], n = x.net(b); return [name(b)].concat(x.ac ? [r.control || '–', x.v(r.v), thousands(LF.fmt.kv(r.vkv))] : [], [zero(LF.fmt.ang(r.ang))], flows ? [x.p(n.p)] : [], flows && x.ac ? [x.p(n.q)] : [], many ? [String(partOf[b.id])] : []); }),
      note: [bs.length < x.buses.length && (x.buses.length - bs.length) + ' more buses are not shown.', many && 'Part numbers the separate parts of the network; angles compare only within one part.'].filter(Boolean).join(' ') });

    if(x.ways.length){
      d.h('Branches');
      var ws = keep(x.ways), q = x.ac && flows;
      d.p('{tab:branch} gives the power that flows into ' + (ws.length < x.ways.length ? 'the ' + ws.length + ' most loaded branches' : x.ways.length === 1 ? 'the branch' : 'each branch') + ' at both ends. A negative figure is power that comes out of the branch there.', lossWords(x, R));
      var rows = ws.map(function(e){ var r = B(e); return [name(e), bus(e.bus0), bus(e.bus1), x.p(r.p0)].concat(q ? [isFinite(r.q0) ? x.p(r.q0) : '–'] : [], [x.p(r.p1)], q ? [isFinite(r.q1) ? x.p(r.q1) : '–'] : [], x.ac || x.links.length ? [x.p(r.loss)] : [], x.rated.length ? [isFinite(r.load) ? x.ld(r.load) : '–'] : []); });
      var tot = (x.ac || x.links.length > 0) && x.ways.length > 1;
      if(tot) rows.push(['All ' + (x.ways.length > ws.length ? x.ways.length + ' branches' : 'branches'), '', '', ''].concat(q ? [''] : [], [''], q ? [''] : [], [x.p(x.loss)], x.rated.length ? [''] : []));
      d.table('branch', { caption: 'Branches', cols: [L('Branch'), L('From'), L('To'), N('P, From\n(MW)')].concat(q ? [N('Q, From\n(MVAr)')] : [], [N('P, To\n(MW)')], q ? [N('Q, To\n(MVAr)')] : [], x.ac || x.links.length ? [N('Losses\n(MW)')] : [], x.rated.length ? [N('Loading')] : []),
        rows: rows, total: tot ? 1 : 0, note: [ws.length < x.ways.length && (x.ways.length - ws.length) + ' more branches are not shown.', q && x.links.length > 0 && 'An HVDC link has no reactive power in this model.', x.rated.length > 0 && ws.some(function(e){ return !isFinite(B(e).load); }) && 'A dash under Loading is a branch with no rating.'].filter(Boolean).join(' ') });
    }

    var all = x.gens.concat(x.stores, x.loads, x.shunts), ideal = x.islands.filter(function(i){ return i.ideal && i.live; });
    if(all.length + ideal.length){
      d.h('Sources and loads');
      var ds = keep(all), sup = function(e){ return e.c === 'Generator' || e.c === 'StorageUnit'; }, given = ideal.length || all.some(sup);
      d.p('{tab:dev} gives the power of ' + (ds.length < all.length ? 'the ' + ds.length + ' largest devices' : all.length === 1 ? 'the one device on the network' : 'every device') + (ideal.length ? ' and of ' + (ideal.length === 1 ? 'the ideal source' : 'each ideal source') : '') + '. ' + (given ? 'It is positive when a source gives power' + (all.some(function(e){ return !sup(e); }) ? ' or a load draws it' : '') : 'It is positive when a load draws power') + '.', balance(x, R));
      var shQ = x.shunts.length > 0;
      d.table('dev', { caption: 'Sources and loads', cols: [L('Device'), L('Kind'), L('Bus'), N('Active\n(MW)')].concat(x.ac ? [N('Reactive\n(MVAr)'), N('Power\nfactor')] : []),
        rows: ds.map(function(e){ var r = dev(e); return [name(e), e.c === 'Generator' ? kindOf(e) + (x.ac ? ', ' + r.control : '') : LF.WORD[e.c], bus(e.bus), x.p(r.p)].concat(x.ac ? [x.p(r.q), LF.fmt.pf(r.p, r.q)] : []); })
          .concat(ideal.map(function(i){ return ['Ideal source', 'Ideal' + (x.ac ? ', Slack' : ''), bus(i.bus.id), x.p(i.p)].concat(x.ac ? [x.p(i.q), LF.fmt.pf(i.p, i.q)] : []); })),
        note: [ds.length < all.length && (all.length - ds.length) + ' more devices are not shown.', x.ac && shQ && 'The reactive power of a shunt is what it gives.'].filter(Boolean).join(' ') });
    }
  }
  function zero(s){ return /^−0\.0+$/.test(s) ? s.slice(1) : s; }

  /* The insights under the diagram */
  function sourceName(x, s){ return s.kind === 'ideal' ? 'the ideal source at ' + x.nm(s.e) : x.nm(s.e); }
  function sources(x, R){
    var S = x.src, n = S.length, tot = x.p(x.supply) + ' MW', nm = function(s){ return sourceName(x, s); }, pr = function(s){ return x.p(s.p); };
    if(!n) return '';
    if(n === 1) return 'All of the power, ' + tot + ', comes from ' + nm(S[0]) + '.';
    var l = lead(S, pr, nm, 'sources', R);
    if(l.all) return 'The ' + tot + ' supplied comes in equal parts from ' + (n <= 3 ? R.list(S.map(nm)) : 'the ' + R.count(n) + ' sources') + '.';
    if(n <= 3) return 'Of the ' + tot + ' supplied, ' + R.list(S.map(function(s){ return pr(s) + ' MW comes from ' + nm(s); })) + '.';
    return 'The ' + tot + ' supplied comes from ' + R.count(n) + ' sources. ' + (l.n > 3 ? R.cap(R.count(l.n)) + ' sources of ' + l.at + ' MW each are the largest.' : 'The largest ' + (l.n > 1 ? 'are ' : 'is ') + l.text + ', at ' + l.at + ' MW' + (l.n > 1 ? ' each' : ', ' + R.pct(S[0].p / x.supply) + ' of it') + '.');
  }
  function sinks(x, R){
    var S = x.snk, n = S.length, nm = function(s){ return sourceName(x, s); }, pr = function(s){ return x.p(s.p); }, tot = x.p(x.demand) + ' MW';
    if(!n) return x.src.length ? 'Nothing draws active power.' : '';
    if(n === 1) return R.cap(nm(S[0])) + ' alone ' + (S[0].kind === 'load' || S[0].kind === 'shunt' ? 'draws' : 'takes in') + ' power, ' + tot + '.';
    var l = lead(S, pr, nm, 'of them', R), plain = S.every(function(s){ return s.kind === 'load'; });
    if(l.all) return plain ? 'The ' + R.count(n) + ' loads draw the same, ' + l.at + ' MW each.' : 'It goes in equal parts of ' + l.at + ' MW to ' + kinds(S, R) + '.';
    return (plain ? 'The ' + R.count(n) + ' loads draw ' + tot + ' together' : first(kinds(S, R), R) + ' take ' + tot + ' together') + (l.n > 3 ? ', and ' + R.count(l.n) + (plain ? ' loads' : ' of them') + ' of ' + l.at + ' MW each are the largest.' : ', and the largest ' + (l.n > 1 ? 'are ' : 'is ') + l.text + ', at ' + l.at + ' MW' + (l.n > 1 ? ' each' : '') + '.');
  }
  function loadings(x, R){
    var B = x.B, T = x.rated, pr = function(e){ return x.ld(B(e).load); }, l = lead(T, pr, x.tag, 'branches', R), u = function(e){ return e.c === 'Link' || !x.ac ? ' MW' : ' MVA'; };
    if(T.length === 1) return R.cap(x.tag(T[0])) + ' carries ' + x.p(B(T[0]).s) + u(T[0]) + ', ' + l.at + ' of its rating.';
    if(l.all) return 'Every branch with a rating carries ' + l.at + ' of it.';
    var half = T.filter(function(e){ return B(e).load > 50; }).length;
    return (l.n > 1 ? 'The highest loading, ' + l.at + ', is shared by ' + l.text + '.' : 'The most loaded branch is ' + l.text + ', which carries ' + x.p(B(T[0]).s) + u(T[0]) + ', ' + l.at + ' of its rating.')
      + (half === T.length ? ' Every branch with a rating carries more than half of it.' : half > l.n ? ' ' + first(R.count(half) + ' of the ' + R.count(T.length) + ' branches' + (x.unrated ? ' with a rating' : '') + ' carry more than half of ' + (x.unrated ? 'it' : 'their rating'), R) + '.' : half === l.n ? ' ' + (half === 1 ? 'It is the only one' : 'They are the only ones') + ' above half of ' + (half === 1 ? 'its rating' : 'their rating') + '.' : ' None carries more than half of its rating.');
  }
  function volts(x, R){
    var V = x.V, pr = function(b){ return x.v(V(b)); }, up = x.vols.slice().reverse();
    var lo = lead(x.vols, pr, x.nm, 'buses', R), hi = lead(up, pr, x.nm, 'buses', R);
    if(lo.at === hi.at) return (x.buses.length === 2 ? 'Both' : 'All of the') + ' buses are at ' + lo.at + ' per unit.';
    var held = function(l){ return l.n === 1 && x.res.bus[l.e.id].control !== 'PQ'; };
    if(commas(lo, hi)) return 'The lowest voltage is ' + lo.at + ' per unit (' + lo.text + (held(lo) ? ', which is held there' : '') + '), and the highest ' + hi.at + ' per unit (' + hi.text + (held(hi) ? ', which is held there' : '') + ').';
    return 'The lowest voltage is ' + lo.at + ' per unit at ' + lo.text + (held(lo) ? ', which is held there' : '') + ', and the highest ' + hi.at + ' per unit at ' + hi.text + (held(hi) ? ', which is held there' : '') + '.';
  }
  // Reactive power: what the units give, what the loads take, and what the branches make or use up.
  function mvar(x, R){
    var g = R.sum(x.gens, function(e){ return x.res.dev[e.id].q; }) + R.sum(x.islands, function(i){ return i.ideal ? i.q : 0; }) + R.sum(x.stores, function(e){ return x.res.dev[e.id].q; }), l = R.sum(x.loads, function(e){ return x.res.dev[e.id].q; });
    var sh = R.sum(x.shunts, function(e){ return x.res.dev[e.id].q; }), w = R.sum(x.lines.concat(x.trs), function(e){ return x.B(e).qloss; });
    var f = function(v){ return x.p(Math.abs(v)) + ' MVAr'; };
    if(!isFinite(g + l + sh + w) || Math.abs(g) + Math.abs(l) + Math.abs(w) < EPS) return '';
    var out = [];
    out.push('In reactive power, the sources ' + (Math.abs(g) <= EPS ? 'give nothing' : (g > 0 ? 'give ' : 'absorb ') + f(g)) + (x.loads.length ? ' and the loads ' + (Math.abs(l) <= EPS ? 'draw none' : (l > 0 ? 'draw ' : 'give ') + f(l)) : '') + '.');
    if(Math.abs(sh) > EPS) out.push((x.shunts.length === 1 ? 'The shunt ' + (sh > 0 ? 'adds ' : 'takes ') : 'The shunts ' + (sh > 0 ? 'add ' : 'take ')) + f(sh) + '.');
    // Only the charging of a line gives reactive power, unless a reactance is negative or a transformer has a capacitive arm.
    var charged = x.lines.length > 0 && !x.lines.concat(x.trs).some(function(e){ return (e.c === 'Line' ? !LF.lineType(e) : !LF.trType(e)) && (e.x < 0 || (e.c === 'Transformer' && e.b > 0)); });
    if(Math.abs(w) > EPS) out.push('The ' + (x.trs.length ? (x.lines.length ? 'lines and transformers' : x.trs.length === 1 ? 'transformer' : 'transformers') : x.lines.length === 1 ? 'line' : 'lines') + (x.lines.length + x.trs.length === 1 ? (w > 0 ? ' uses up ' : ' gives ') : (w > 0 ? ' use up ' : ' give ')) + f(w) + (w < 0 ? ' on balance' + (charged ? ', from ' + (x.trs.length ? 'the charging of the ' + (x.lines.length === 1 ? 'line' : 'lines') : x.lines.length === 1 ? 'its charging' : 'their charging') : '') : x.lines.length + x.trs.length > 1 ? ' between them' : '') + '.');
    var Q = reactive(x), most = Q[0];
    if(Q.length > 1 && most && Math.abs(most.q) > EPS){
      var other = Q.filter(function(q){ return q.q * most.q < 0 && Math.abs(q.q) > EPS; }), one = other[0];
      out.push('Of the units that hold a voltage, ' + holder(x, most) + (most.q > 0 ? ' gives' : ' absorbs') + ' the most, ' + f(most.q) + (one ? ', while ' + (other.length === 1 ? holder(x, one) + (one.q > 0 ? ' gives ' : ' absorbs ') + f(one.q) : R.count(other.length) + ' units ' + (one.q > 0 ? 'give' : 'absorb') + ' some') : '') + '.');
    }
    return out.join(' ');
  }
  function limits(d, x, R){
    var B = x.B, V = x.V, rows = [];
    d.h('Limits check');
    x.over.forEach(function(e){ var r = B(e), u = e.c === 'Link' || !x.ac ? ' MW' : ' MVA'; rows.push([x.raw(e), LF.WORD[e.c], x.ld(r.load), num(x.lmax) + '%', x.p(r.s - r.rating * x.lmax / 100) + u]); });
    x.low.forEach(function(b){ rows.push([x.raw(b), 'Bus', x.v(V(b)) + ' p.u.', num(x.vmin) + ' p.u.', small(x.vmin - V(b)) + ' p.u.']); });
    x.high.forEach(function(b){ rows.push([x.raw(b), 'Bus', x.v(V(b)) + ' p.u.', num(x.vmax) + ' p.u.', small(V(b) - x.vmax) + ' p.u.']); });
    var vN = x.ac ? x.buses.length : 0, what = R.list([vN && count(vN, 'voltage', 'voltages', R), x.rated.length && count(x.rated.length, 'loading', 'loadings', R)].filter(Boolean));
    if(rows.length){
      var total = rows.length, bad = R.list([x.over.length && count(x.over.length, 'loading', 'loadings', R), x.low.length + x.high.length && count(x.low.length + x.high.length, 'voltage', 'voltages', R)].filter(Boolean));
      if(rows.length > ROWS) rows = spread([x.over.length, x.low.length, x.high.length], rows);
      d.p('Of ' + what + ' checked, ' + bad + (total === 1 ? ' is' : ' are') + ' past the limit. {tab:limits} lists ' + (total === 1 ? 'it' : rows.length < total ? 'the furthest past it' : 'them') + '.');
      d.table('limits', { caption: 'Voltages and loadings past their limits', cols: [{ head: 'Element', left: true }, { head: 'Kind', left: true }, { head: 'Result' }, { head: 'Limit' }, { head: 'Past it by' }], rows: rows, note: rows.length < total ? (total - rows.length) + ' more are not shown.' : '' });
    } else {
      var tight = x.ac ? x.buses.slice().sort(function(a, b){ return room(x, a).by - room(x, b).by; })[0] : null, t = tight && room(x, tight);
      d.p((x.ac && x.rated.length ? 'No voltage and no loading is' : x.ac ? 'No voltage is' : 'No loading is') + ' past its limit: ' + what + (vN + x.rated.length === 1 ? ' was' : ' were') + ' checked.',
        tight && x.buses.length > 1 && x.buses.filter(function(b){ return small(room(x, b).by) === small(t.by); }).length === 1 && 'The voltage nearest a limit is that of ' + x.nm(tight) + ', ' + (t.by < 5e-6 ? 'at the ' : small(t.by) + ' per unit from the ') + t.side + ' limit of ' + num(t.at) + '.');
    }
    d.p(x.unrated > 0 && first(count(x.unrated, 'branch has', 'branches have', R), R) + ' no rating and could not be checked.',
      x.past.length > 0 && 'The rating of a source is not one of the limits. ' + (x.past.length === 1 ? '' : first(R.count(x.past.length) + ' sources are past their ratings', R) + '. The furthest is ') + R.cap(x.nm(x.past[0])).replace(/^The /, x.past.length === 1 ? 'The ' : 'the ') + (x.past.length === 1 ? '' : ', which') + (x.res.dev[x.past[0].id].p < 0 ? ' takes in ' : ' gives ') + x.p(Math.abs(x.res.dev[x.past[0].id].p)) + ' MW against a rating of ' + x.p(x.past[0].p_nom) + ' MW.');
  }
  function small(v){ return v >= 0.0005 || v < 1e-9 ? v.toFixed(3).replace('-', '') : v < 5e-6 ? '<0.00001' : v.toFixed(5).replace(/0+$/, ''); }
  function room(x, b){ var v = x.V(b), a = v - x.vmin, c = x.vmax - v; return a <= c ? { by: a, side: 'lower', at: x.vmin } : { by: c, side: 'upper', at: x.vmax }; }
  // ROWS rows shared among the kinds of breach, each kind keeping its furthest.
  function spread(n, rows){
    var take = n.map(function(){ return 0; }), left = ROWS, i = 0;
    while(left > 0){ if(take[i % 3] < n[i % 3]){ take[i % 3]++; left--; } i++; }
    var at = 0, out = [];
    n.forEach(function(k, j){ out = out.concat(rows.slice(at, at + take[j])); at += k; });
    return out;
  }
  function angles(x, R){
    var a = x.buses.map(function(b){ return { b: b, a: x.res.bus[b.id].ang }; }), big = x.islands.filter(function(i){ return i.live && i.n > 1; });
    if(big.length !== 1 || x.buses.length < 3) return '';
    a = a.filter(function(q){ return big[0].inside[q.b.id]; }).sort(function(p, q){ return q.a - p.a; });
    var f = function(q){ return zero(LF.fmt.ang(q.a)); }, hi = a[0], lo = a[a.length - 1];
    if(f(hi) === f(lo)) return '';
    var turn = x.trs.map(function(e){ var t = LF.trType(e); return { e: e, by: t ? t.phase_shift : e.phase_shift }; }).filter(function(q){ return q.by; });
    return 'The angles run from ' + f(lo) + '° at ' + x.nm(lo.b) + ' to ' + f(hi) + '° at ' + x.nm(hi.b) + '.' + (!turn.length ? '' : turn.length === 1 ? ' That includes the ' + num(Math.abs(turn[0].by)) + '° phase shift of ' + x.tag(turn[0].e) + '.' : ' They include the phase shifts of ' + R.count(turn.length) + ' transformers.');
  }
  function lossWords(x, R){
    var T = x.lossy, B = x.B, pr = function(e){ return x.p(B(e).loss); };
    if(!x.ac || T.length < 2 || x.loss <= EPS) return '';
    var l = lead(T, pr, x.tag, 'branches', R), three = R.sum(T.slice(0, 3), function(e){ return B(e).loss; });
    if(l.all) return '';
    return 'Of the ' + x.p(x.loss) + ' MW lost, ' + (l.n > 1 ? 'the most is on ' + l.text + ', ' + l.at + ' MW each' : l.at + ' MW is on ' + l.text) + (T.length > 4 ? ', and the three branches with the largest losses make up ' + R.pct(three / x.loss) : '') + '.';
  }
  function balance(x, R){
    var live = x.islands.filter(function(i){ return i.live && i.gen; });
    if(x.dist || !live.length || live.length > 2) return '';
    var g = live.map(function(i){ return i.gen; }).filter(function(e){ return Math.abs(x.res.dev[e.id].p) > EPS; });
    if(!g.length || x.gens.length < 2) return '';
    return 'The output of ' + R.list(g.map(x.nm)) + (g.length > 1 ? ', the slack units,' : ', the slack,') + ' is a result, not an input.';
  }

  /* ── The diagram, from the tool's own SVG export ──
     In the light theme, with both limits coloured, both flows shown and every bus
     and branch named. The letters are set larger against the symbols when the
     network is wide, so that they can be read at the width of a page. */
  function picture(input, x, R){
    var D = {}, k, m = input.model, wide = x.ways.length <= 40;
    for(k in input.display) D[k] = input.display[k];
    D.colourBy = 'both'; D.animP = true; D.animQ = true; D.labels = {};
    LF.CLASSES.forEach(function(c){ D.labels[c] = {}; for(var q in input.display.labels[c]) D.labels[c][q] = input.display.labels[c][q]; });
    D.labels.Bus.name = true; D.labels.Bus.vpu = true;
    ['Line', 'Transformer', 'Link'].forEach(function(c){ D.labels[c].name = wide; D.labels[c].p = true; });
    // A large network has no room for more than the voltages and the active power.
    if(!wide) LF.CLASSES.forEach(function(c){ D.labels[c].q = D.labels[c].ang = D.labels[c].loss = false; });
    return R.stage(10, {}, function(){
      var paint = input.paint(), box = LF.draw(m, LF.layout(m), x.res, D, paint).bbox;
      var W = 479, size = function(h){ return 10.5 * Math.min(W / (box.w + 24), h / (box.h + 50)); };
      // Under the key figures there are some 370 pt left on the page; a tall network that would be too small there gets a page.
      var H = size(370) * 1.5 >= 6.8 || size(600) < size(370) * 1.1 ? 370 : 600, letter = size(H);
      D.text = Math.min(1.5, Math.max(1, 7.4 / letter));
      var text = global.LFExport.svgText({ app: { model: m, paint: input.paint }, LF: LF, display: D, res: x.res, stale: false, title: '', sub: '' });
      var svg = new DOMParser().parseFromString(text, 'image/svg+xml').documentElement;
      // The export's title and watermark stay behind, and its margins with them.
      var kids = [].slice.call(svg.children), main = kids.filter(function(n){ return n.tagName === 'g'; })[0], full = svg.getAttribute('viewBox').split(' ').map(Number);
      kids.forEach(function(n){ if(n.tagName === 'image' || (n.tagName === 'text' && !n.textContent) || (n.tagName === 'path' && n.getAttribute('opacity'))) n.remove(); });
      [].forEach.call(svg.querySelectorAll('animateMotion,animateTransform,animate'), function(n){ n.remove(); });
      var at = /translate\(([\d.-]+) ([\d.-]+)\) scale\(([\d.]+)\)/.exec(main.getAttribute('transform')), ox = +at[1], oy = +at[2], z = +at[3];
      var half = Math.max(full[2] / 2 - ox + 8, svg.querySelectorAll('g').length > 1 ? 175 : 0), left = full[2] / 2 - half, top = oy - 8, w = 2 * half, h = full[3] - 28 - top;
      svg.setAttribute('viewBox', [left, top, w, h].join(' '));
      var pic = R.vector(new XMLSerializer().serializeToString(svg));
      // Its size as well as its frame, for whatever draws it from the text alone.
      pic.svg = pic.svg.replace('<svg ', '<svg width="' + w.toFixed(1) + '" height="' + h.toFixed(1) + '" ');
      // No larger than letters of 9 pt, and never taller than a page can hold with its caption.
      pic.maxH = Math.min(H, h * 9 / (10.5 * D.text * z));
      return pic;
    });
  }
})(window);
