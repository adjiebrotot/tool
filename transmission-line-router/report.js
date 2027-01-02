/* Transmission Line Optimal Router: the words, tables and map of its downloaded report.

   Loaded on the click (../report/button.js), with report-eq.js. Everything is worked
   out once, in facts(), from the route the tool found and the inputs it was found
   with; the sections below only write it down. The map is the tool's own SVG export. */
(function(global){
  'use strict';
  var TLR = global.TLR, LAND = TLR.LAND, TERRAIN = TLR.TERRAIN, TW = global.TLRTowers;
  var TINY = 5;           // m: under this a length is nothing (the tool prints 0.00 km)

  global.ToolReport.define('transmission-line-router', {
    name: 'Transmission Line Optimal Router',
    advice: 'engineering',
    disclaimer: 'Indicative results from a simplified model. Not a substitute for a validated study tool, official market or network data, or a qualified engineer’s judgement. Not to be used alone for any design, operating, safety, trading, investment or policy decision.',
    write: write
  });

  // A land type as a sentence names it. The reader's own keep their names.
  var WORDS = { open: 'open land', crop: 'orchards and plantations', forest: 'forest', wetland: 'wetland', rock: 'bare rock', scree: 'scree', sand: 'sand',
    industrial: 'industrial and commercial land', water: 'lakes and rivers', residential: 'residential land', special: 'airport, military and cemetery land',
    protected: 'nature reserves', minorroad: 'minor roads', majorroad: 'major roads', railway: 'railways', river: 'river channels', powerline: 'existing power lines',
    building: 'buildings' };

  function write(d, input, R){
    var x = facts(input, R);
    var map = R.stage(10, {}, function(){ return R.vector(input.svg(input.view)); });
    map.maxH = 375;
    if(x.tw){
      if(input.elev) x.relief = R.stage(10, {}, function(){ return R.vector(input.svg(input.view, 'elev')); });
      if(x.relief) x.relief.maxH = 375;
      x.profiles = R.stage(10, {}, function(){ return profileSvgs(x).map(function(q){ return { part: q.part, pic: R.vector(q.svg) }; }); });
      x.profiles.forEach(function(q){ q.pic.maxH = 560; });
      x.pic = input.elev;
    }
    x.place = input.place; x.view = !!input.view; x.onMap = x.view && !!input.view.base;
    d.source('osm', 'OpenStreetMap contributors, *OpenStreetMap*, map data under the Open Database License (ODbL).', 'https://www.openstreetmap.org/copyright');
    d.source('ne', 'Natural Earth, *Admin 1 – States, Provinces*, 1:10m Cultural Vectors, version 5. Public domain.', 'https://www.naturalearthdata.com/downloads/10m-cultural-vectors/');
    d.source('bps', 'Badan Pusat Statistik and OCHA, *Indonesia: Subnational Administrative Boundaries*, 2020, as published by geoBoundaries (CC BY 3.0 IGO). Provinces put together from their regencies.', 'https://www.geoboundaries.org/');
    d.source('tiles', 'Mapzen and Tilezen, *Terrain Tiles*, Registry of Open Data on AWS. Elevation drawn from open datasets such as SRTM, 3DEP and GMTED2010, courtesy of the U.S. Geological Survey.', 'https://registry.opendata.aws/terrain-tiles/');
    cover(d, x, R);
    summary(d, x, R);
    methodology(d, x, R);
    assumptions(d, x, R);
    inputs(d, x, R);
    results(d, x, R, map);
  }

  /* ── The route, read once ── */
  function facts(input, R){
    var o = input.out, p = input.p, t = o.table, x = { o: o, p: p, t: t };
    x.sym = input.sym || '';
    x.money = function(v){ return R.money(Math.abs(v) >= 1e4 && Math.abs(v) < 999500 ? R.near(v) : v, x.sym); };
    x.full = function(v){ return x.sym + R.group(v, Math.abs(v) < 100 && v % 1 ? 2 : 0); };
    x.short = function(s, n){ n = n || 70; s = String(s).replace(/\s+/g, ' ').trim(); if(s.length <= n) return s; var cut = s.slice(0, n - 1); return cut.slice(0, Math.max(n / 2, cut.lastIndexOf(' '))).replace(/[\s,;:]+$/, '') + '…'; };
    x.aName = x.short(input.a || ''); x.bName = x.short(input.b || '');
    // A long name is cut where it is repeated, and written whole where the ends are first named.
    var whole = function(s){ return String(s || '').replace(/\s+/g, ' ').trim(); };
    x.aFull = x.aName ? whole(input.a) : ''; x.bFull = x.bName ? whole(input.b) : '';
    // Two ends under one name are told apart as the start and the finish.
    if(x.aName === x.bName) x.aName = x.bName = x.aFull = x.bFull = '';
    x.a = x.aName || 'the start'; x.b = x.bName || 'the finish';
    x.cust = function(i){ return i >= LAND.length; };
    x.word = function(i){ return x.cust(i) ? 'the area “' + t[i].name + '”' : WORDS[LAND[i].key]; };
    x.label = function(i){ return x.cust(i) ? t[i].name : LAND[i].name; };

    var value = function(s){ var m = /([\d,]+(?:\.\d+)?) ?(billion|million|km)?/.exec(s); return +m[1].replace(/,/g, '') * (m[2] === 'billion' ? 1e9 : m[2] === 'million' ? 1e6 : m[2] === 'km' ? 1000 : 1); };
    x.adds = function(print, a, b, gap){ var v = function(n){ return value(print(n).slice(print === x.money ? x.sym.length : 0)); }; return Math.abs(Math.abs(v(a) - v(b)) - v(gap)) < 0.5; };

    var st = o.straight, tr = o.terrain || { status: 'off' };
    x.st = st; x.tr = tr;
    x.len = o.length; x.slen = st.length;
    x.longer = x.len / x.slen - 1;
    x.slope = tr.status === 'on' || tr.status === 'part';
    x.limit = x.slope && tr.limit > 0 ? +(+tr.limit).toFixed(2) : 0;
    x.coarse = o.coarse || null;
    x.sea = x.coarse && x.coarse.sea > 500 ? x.coarse.sea : 0;
    x.angles = o.angles.count; x.sharp = Math.round(o.angles.max);
    // The approach zone the search opened round each end: never less than a cell and a half.
    x.zone = Math.round(Math.max(p.approach, 1.5 * o.grid.cell));

    /* The towers, where they were placed. The limits on slope then hold for them alone, so of the
       straight line only the avoided land counts, not its steep ground. */
    x.tw = TW.ok(o) ? o.towers : null; x.noTw = !!o.towers && !x.tw;
    if(x.tw){
      x.q = x.tw.options; x.tf = TW.facts(x.tw); x.over = o.overPart || 0; x.joint = /C/.test(x.tw.stages) || x.tw.breaks.length > 0; x.again = /C/.test(x.tw.stages);
      x.nB = x.tw.breaks.length;
    }

    /* Avoided ground crossed, by the route and by the straight line: by land type, the rest being too steep. */
    var steepName = 'ground steeper than ' + (+(+tr.limit || 0).toFixed(2)) + '%';
    var avoided = function(by){
      var rows = [], steep = 0;
      for(var i = 0; i < t.length; i++){
        var m = (by && by[i] || 0) / TLR.AVOID_PENALTY;
        if(!(m > 0)) continue;
        if(t[i].avoid) rows.push({ i: i, name: x.word(i), m: m }); else steep += m;
      }
      if(steep > 0) rows.push({ i: -1, name: steepName, m: steep });
      return rows.sort(function(a, b){ return b.m - a.m; });
    };
    x.rav = o.avoided > TINY ? avoided(o.byPen) : [];
    x.ravM = x.rav.length ? o.avoided : 0;
    x.sav = !x.coarse && st.avoided > TINY ? avoided(st.byPen) : [];
    x.savM = x.sav.length ? st.avoided : 0;
    if(x.tw){ x.sav = x.sav.filter(function(r){ return r.i >= 0; }); x.savM = x.sav.reduce(function(s, r){ return s + r.m; }, 0); if(x.savM <= TINY){ x.sav = []; x.savM = 0; } }
    var avoidTypes = [];
    t.forEach(function(r, i){ if(r.avoid) avoidTypes.push(i); });
    x.avoidTypes = avoidTypes;
    x.anyAvoid = !!(avoidTypes.length || x.limit);

    /* The route and the straight line by land. */
    x.rows = [];
    for(var i = 0; i < t.length; i++){
      var a = o.byType[i] || 0, b = st.byType[i] || 0;
      if(a < TINY && b < TINY) continue;
      x.rows.push({ i: i, len: a, straight: b, cost: o.byCost[i] || 0, tower: o.byTower ? o.byTower[i] || 0 : 0, build: o.byBuild[i] || 0, slope: o.bySlope[i] || 0, land: o.byLand[i] || 0 });
    }
    x.rows.sort(function(u, v){ return v.len - u.len || v.straight - u.straight; });
    var on = x.rows.filter(function(r){ return r.len >= TINY; });
    x.on = on;
    x.byCost = on.slice().sort(function(u, v){ return v.cost - u.cost; });

    /* The money. */
    x.cost = o.cost; x.line = o.lineCost; x.bend = o.bendCost;
    x.scost = st.cost;
    var gap = x.scost - x.cost;
    x.versus = x.coarse ? null : Math.abs(gap) <= 0.005 * Math.max(x.scost, x.cost) ? 'same' : gap > 0 ? 'cheaper' : 'dearer';
    x.gap = Math.abs(gap);
    var parts = x.tw ? [o.buildPart, o.landPart, 0, x.tw.cost.towers, x.over] : [o.buildPart, o.landPart, o.bendCost];
    x.shares = x.cost > 0 ? parts.map(function(v){ return 100 * v / x.cost; }) : null;

    /* Where the route leaves the straight line furthest. */
    var line = o.line, P0 = line[0], k = 111320 * Math.cos(P0[0] * Math.PI / 180);
    var xy = function(q){ return [(q[1] - P0[1]) * k, (q[0] - P0[0]) * 110540]; };
    var e = xy(line[line.length - 1]), L = Math.hypot(e[0], e[1]) || 1, far = { m: 0, along: 0, side: '' };
    line.forEach(function(q){
      var v = xy(q), cross = (e[0] * v[1] - e[1] * v[0]) / L;
      if(Math.abs(cross) <= far.m) return;
      var s = cross > 0 ? 1 : -1, nx = -e[1] * s / L, ny = e[0] * s / L;
      var octant = Math.round(Math.atan2(ny, nx) / (Math.PI / 4));
      far = { m: Math.abs(cross), along: Math.max(0, Math.min(L, (e[0] * v[0] + e[1] * v[1]) / L)), side: ['east', 'north-east', 'north', 'north-west', 'west', 'south-west', 'south', 'south-east'][(octant + 8) % 8] };
    });
    x.far = far;
    x.near = far.m < Math.max(150, 3 * o.grid.cell);

    x.noBuildings = !!(o.src && o.src.buildings === false);
    x.land = !!input.present;
    x.present = input.present || null;
    // Factors and prices still the placeholders, in any currency: each price in step with the building cost.
    var ratio = p.buildCost * 1000 / 1000000;
    x.placeholders = ratio > 0 && LAND.every(function(l){ var u = p.land[l.key]; return u && u.factor === l.factor && Math.abs(u.price - l.price * ratio) <= 1e-6 * Math.max(1, l.price * ratio); });
    return x;
  }

  function dist(m, R){ return m >= 999.5 ? R.group(m / 1000, m >= 99950 ? 0 : 1) + ' km' : m >= 10 ? R.group(Math.round(m / 10) * 10) + ' m' : R.group(m) + ' m'; }
  // The approach zone is told to the metre, as the input table gives it.
  function metres(m, R){ return m < 999.5 ? R.group(m) + ' m' : dist(m, R); }
  function pctOf(n){ return n + '%'; }
  function share(part, all, R){ return R.pct(all > 0 ? part / all : 0); }
  // A length against the straight line's, as a phrase.
  function against(x, R){
    var p = x.longer;
    if(Math.abs(p) < 0.0005) return 'the same length as the straight line';
    return (Math.abs(p) >= 1 ? R.group(Math.abs(p) * 100) + '%' : R.pct(Math.abs(p))) + (p > 0 ? ' longer than' : ' shorter than') + ' the straight line';
  }
  function angleWords(x, R){
    return x.angles === 0 ? 'no angle points' : x.angles === 1 ? 'one angle point, of ' + x.sharp + '°' : (x.angles <= 10 ? R.count(x.angles) : R.group(x.angles)) + ' angle points, the sharpest ' + x.sharp + '°';
  }
  // "0.4 km of forest and 0.1 km of nature reserves"
  function crossed(rows, R){ return R.list(rows.map(function(r){ return dist(r.m, R) + ' of ' + r.name; })); }
  function mostly(rows){ return rows.length < 2 ? ', all of it ' + rows[0].name : rows[0].m > rows[1].m * 1.02 ? (rows[0].m > rows.reduce(function(s, r){ return s + r.m; }, 0) / 2 ? ', mostly ' : ', the largest part of it ') + rows[0].name : ''; }

  function cover(d, x, R){
    d.cover({ title: 'Transmission Line Route Study', subtitle: x.aName && x.bName ? R.cap(x.short(x.a, 34)) + ' to ' + x.short(x.b, 34) : x.aName ? 'From ' + x.short(x.a, 34) : x.bName ? 'To ' + x.short(x.b, 34) : 'A new line between two points', of: ['Ends apart', dist(x.slen, R)] });
  }

  /* ── 1 ── */
  function summary(d, x, R){
    d.section('Executive Summary');
    var far = dist(x.slen, R);
    var apart = x.aName && x.bName ? x.aFull + ' and ' + x.bFull + ' stand ' + far + ' apart in a straight line.'
      : x.aName ? 'A new line is to run from ' + x.aFull + ' to a point ' + far + ' away in a straight line.'
      : x.bName ? 'A new line is to run to ' + x.bFull + ' from a point ' + far + ' away in a straight line.'
      : 'A new line is to join two points ' + far + ' apart in a straight line.';
    var zones = 'the ' + metres(x.zone, R) + ' approach zone at each end';
    var between = x.coarse ? (x.sea ? 'About ' + dist(x.sea, R) + ' of that straight line is sea.' : '')
      : x.savM ? 'Outside ' + zones + ', a line drawn straight between them would cross ' + dist(x.savM, R) + ' of ground the study avoids' + mostly(x.sav) + '.'
      : x.anyAvoid ? 'Outside ' + zones + ', a line drawn straight between them would cross none of the ground the study avoids.' : '';
    d.p(apart, between, 'This study looks for the path of a new line between them that costs the least' + (x.anyAvoid ? ' while keeping off avoided ground.' : ', with no ground ruled out.'));

    var straightRoute = x.angles === 0;
    var found = straightRoute ? 'The path it finds runs straight from end to end, ' + dist(x.len, R) + ' long, and is estimated at ' + x.money(x.cost) + '.'
      : 'The path it finds is ' + dist(x.len, R) + ' long, ' + against(x, R) + ', and is estimated at ' + x.money(x.cost) + '.';
    // Where the straight line has just been measured outside the zones, the path is on the same footing.
    var outside = x.coarse ? ' outside ' + zones : '';
    var avoid = '';
    if(x.ravM && x.over > 0) avoid = 'Its wires pass over ' + dist(x.ravM, R) + ' of avoided ground' + outside + mostly(x.rav) + ', and no tower stands on that stretch' + (x.savM - x.ravM > TINY ? '. The straight line would cross ' + dist(x.savM, R) : '') + '.';
    else if(x.ravM) avoid = 'It still crosses ' + dist(x.ravM, R) + ' of avoided ground' + outside + mostly(x.rav) + ', where the search found no way round inside the corridor' + (x.savM ? (x.savM - x.ravM > TINY ? ', against ' + dist(x.savM, R) + ' on the straight line' : '') : '') + '.';
    else if(x.savM) avoid = 'It goes round all of that ground.';
    else if(x.anyAvoid) avoid = x.coarse ? 'It crosses no avoided ground outside ' + zones + '.' : 'The path crosses none either.';
    d.p(found, avoid);

    var versus = '';
    var s = x.money(x.scost), c = x.money(x.cost);
    var more = x.savM - x.ravM;
    // A difference is told only where it agrees with the two figures as they are printed.
    var told = x.adds(x.money, x.scost, x.cost, x.gap);
    var further = x.ravM && !x.adds(function(m){ return dist(m, R); }, x.savM, x.ravM, more) ? '' : dist(more, R) + ' ';
    if(x.cost <= 0) versus = '';
    else if(x.versus === 'cheaper') versus = 'Building straight across would cost ' + (s === c ? 'about ' + x.money(x.gap) + ' more' : s + ', ' + (told ? x.money(x.gap) + ' ' : '') + 'more than the path') + (x.longer > 0.005 ? ', so the extra length more than pays for itself' : '') + '.';
    else if(x.versus === 'same') versus = 'On cost there is little between the path and the straight line, which comes to ' + s + '.';
    else if(x.versus === 'dearer' && x.tw) versus = 'The straight line would be cheaper on paper, at ' + s + (told ? ', ' + x.money(x.gap) + ' less than the path' : '') + ', but it is priced by the metre and no towers were tried on it.';
    else if(x.versus === 'dearer'){
      var cheaper = 'The straight line would be cheaper to build, at ' + s;
      if(more > TINY){
        var adds = told ? (x.ravM ? ' Keeping the path off that stretch adds ' : ' Keeping off it adds ') + x.money(x.gap) + '.' : ' The difference is the price of keeping the path off that ground.';
        versus = cheaper + (x.ravM ? ', but it crosses ' + further + 'more of the avoided ground than the path.' : ', but only by running over ground the study avoids.') + adds;
      } else if(more > 0.5){
        var m = Math.round(more);
        versus = cheaper + ', but it runs over about ' + (m === 1 ? 'a metre' : m + ' m') + ' more of the avoided ground than the path does.';
      } else versus = cheaper + (told ? ', ' + x.money(x.gap) + ' less than the path' : '') + '.';
    }
    d.p(versus);

    var make = '';
    if(x.shares){
      var list = [['construction', x.shares[0]], ['the easement', x.shares[1]], ['angle points', x.shares[2]], ['the towers', x.shares[3]], ['wires over avoided ground', x.shares[4]]].map(function(q){ return x.tw && q[0] === 'construction' ? ['the wires', q[1]] : q; }).filter(function(q){ return q[1] > 0; }).sort(function(a, b){ return b[1] - a[1]; });
      var some = list.length > 1;
      list = list.filter(function(q){ return Math.round(q[1]) > 0; });
      // Each share is rounded on its own; where they would not make 100, the last is told as the rest.
      var full = list.reduce(function(t, q){ return t + Math.round(q[1]); }, 0) === 100;
      var said = function(q, i){ return q[0] + ' ' + (full || i < list.length - 2 ? pctOf(Math.round(q[1])) : 'the rest'); };
      make = list.length === 1 ? (some ? 'Almost all of the estimate is ' : 'The whole estimate is ') + list[0][0] + '.' : R.cap(list[0][0]) + (/s$/.test(list[0][0]) ? ' make up ' : ' is ') + pctOf(Math.round(list[0][1])) + ' of the estimate, with ' + R.list(list.slice(1).map(said)) + '.';
    } else make = 'Building, the easement and ' + (x.tw ? 'towers' : 'angle points') + ' all come at no cost here, so the estimate is nothing and the path only reflects where it may go.';
    var slopeAdd = x.slope && x.o.slopePart > 0.005 * x.cost ? 'Sloping ground accounts for ' + x.money(x.o.slopePart) + ' of the ' + (x.tw ? 'wires’ cost.' : 'construction.') : '';
    d.p(make, slopeAdd, x.angles > 0 && 'The path has ' + angleWords(x, R) + '.');
    if(x.tw) d.p('The line stands on ' + (x.tf.n <= 10 ? R.count(x.tf.n) : R.group(x.tf.n)) + (x.tf.n === 1 ? ' tower, ' : ' towers, ') + R.group(x.tf.mean) + ' m apart on average.' +
      (x.nB ? ' No line was found that keeps every limit set for them: this one breaks ' + (x.nB === 1 ? 'one' : x.nB <= 10 ? R.count(x.nB) : R.group(x.nB)) + ', ' + (x.nB === 1 ? 'given' : 'all listed') + ' in {sec:Results}.' : ' Every span clears the ground by the ' + n2(x.q.need) + ' m asked for, and every tower keeps the limits set for it.'));

    d.p('These are planning figures from the unit costs entered and from map data, not from a survey. ' + (x.tw ? 'The elevation behind them, about 30 m a pixel, suits the number and the cost of the towers, not their final heights' : x.noTw ? 'No tower is placed, because the elevation did not load' : 'No tower is placed') +
      (x.noTw && x.tr.status === 'none' ? ', and the ground is counted as flat for the same reason' : x.tw && !x.slope ? ', and the cost counts the ground as flat' : x.slope ? '' : x.tr.status === 'none' ? ', and the ground is counted as flat because its elevation did not load' : ', and the ground is counted as flat') +
      '. {sec:Results} maps the path and breaks the estimate down by the land it crosses.');
  }

  /* ── 2 ── */
  function methodology(d, x, R){
    var p = x.p, slope = x.slope;
    d.section('Methodology');
    d.p('The study prices a metre of line on every kind of ground, lays those prices over the corridor as a grid, and searches the grid for the cheapest path between the two ends.');
    d.h('The cost of a metre');
    d.p('A metre of line costs what it takes to build there and to secure the strip of land under it.' + (slope ? ' Sloping ground raises the building part, not the land part.' : ''));
    d.math(slope ? 'metre' : 'metreflat');
    d.where([['c', 'cost of a metre of line'], ['B', 'building cost a metre on flat open land'], ['fl', 'build factor of the land type'],
      slope && ['fg', 'factor of the ground’s slope class, 1 on flat ground'], ['p', 'price of the land a square metre'], ['w', 'width of the easement']]);
    if(slope) d.p('Each cell takes a slope class from the steepest way down from its centre' + (x.limit ? ', and ground over the limit is avoided' : '') + '. Lakes and rivers keep no slope, since the line spans them.');
    d.h('From a map to a grid');
    d.p('The corridor is cut into square cells, each taking the land at its centre.', 'Roads, railways, rivers and existing lines are drawn at their width over the land they cross, unless that land is avoided.' + (x.noBuildings ? ' Land' : ' Buildings are laid on top of everything, and land') + ' with nothing mapped counts as open land.',
      x.anyAvoid && 'A metre of avoided ground counts as dearer than any detour the corridor allows, so the path crosses it only where the search finds no way round. The estimate then prices that stretch at what it costs to build.',
      x.anyAvoid && 'Within the approach zone round each end, avoided ground is crossed at its own price, so that the line can reach its substations.');
    if(x.coarse) d.p('For a line this long, a first pass on large cells steers round the sea, large lakes and ' + (typeof x.coarse.parks === 'number' ? 'large avoided parks' : 'any avoided areas of your own') + '. The detailed search then follows that path in straight sections.');
    d.h('Finding the path');
    d.p('From each cell the path may step to ' + { 1: 8, 2: 16, 3: 32 }[p.k] + ' nearby cells, in directions no more than ' + { 1: '45', 2: '26.6', 3: '18.4' }[p.k] + '° apart. A step costs its length times the mean cost of the cells it passes through.');
    d.math('step');
    d.where([['s', 'cost of a step'], ['d', 'length of the step'], ['cj', 'cost a metre of each cell passed'], ['n', 'number of cells passed']]);
    d.p('An A* search settles one cell at a time, taking the one with the lowest sum below. Its estimate of the rest of the way never overstates it, so the path found is the cheapest on ' + (x.coarse ? 'the grid of each section' : 'the grid') + '.');
    d.math('astar');
    d.where([['F', 'ranking of cell x'], ['G', 'cost from the start to cell x'], ['cmin', 'cheapest cost a metre in the corridor'], ['D', 'straight distance from cell x to the finish']]);
    d.h('From grid path to angle points');
    d.p('The grid path turns many times in small steps, and every turn of a real line needs an angle tower. The study keeps only some of its corners and joins them with straight spans, choosing those that give the lowest total below.' +
      (p.bendCost > 0 ? ' A bend therefore stays only where it saves more than it costs.' : ' With no cost on an angle point, a corner stays wherever it saves anything.'));
    d.math('total');
    d.where([['C', 'estimated cost of the line'], ['cm', 'cost a metre along each stretch'], ['lm', 'length of that stretch'], ['N', 'number of angle points'], ['Cb', 'extra cost of one angle point']]);
    if(x.tw) towerMethod(d, x, R);
  }
  function n2(v){ return String(Math.round(v * 100) / 100); }
  function towerMethod(d, x, R){
    var q = x.q, t = x.tw;
    d.h('Placing the towers');
    d.p('A tower is tried every 20 m along the path, at each height allowed, and both ends and every angle point must carry one. An exact dynamic programme then keeps the sites and heights that cost the least while every span and every tower stays within its limits.');
    d.p('The conductor hangs between two towers as a parabola. At its hottest it has to stay above the ground by the clearance and the margin, all along the span.');
    d.math('sag');
    d.where([['za', 'conductor’s level at the two towers'], ['x', 'distance along the span'], ['L', 'length of the span'], ['wt', 'weight of a metre of conductor'], ['H', 'horizontal tension'], ['g', 'ground level'], ['cl', 'clearance and margin']]);
    d.p('The tension at any temperature follows from the tension the conductor is strung to. The spans between two angle or tension towers share one tension, that of their ruling span.');
    d.math('state');
    d.where([['S', 'ruling span'], ['EA', 'the conductor’s modulus, area and expansion'], ['H0', 'everyday tension and its temperature, 15 °C'], ['T', 'temperature']]);
    d.p('A tower carries the wind on half of each span beside it, and the weight of wire between the low points either side. The weight is checked at the coldest, when a tower in a dip may be pulled up, and at the hottest.');
    d.math('carry');
    d.where([['W', 'wind span'], ['V', 'weight span'], ['L12', 'spans back and ahead'], ['zi', 'conductor’s level at the tower before, at this one and at the next']]);
    d.p('The building cost already includes the towers, so it is split and nothing is added to it. On flat open land the cheapest straight towers hold their lowest conductor at ' + n2(t.flat.h) + ' m and stand every ' + R.group(t.flat.span) + ' m. They take ' + x.full(t.flat.perM) + ' of the ' + x.full(x.p.buildCost) + ' a metre costs, and the wires take the rest.',
      /B/.test(t.stages) && 'Angle points are then moved, merged or dropped wherever that lowers the cost of the line with its towers, and the towers are placed again.',
      x.joint && 'Towers on that path could not keep every limit, so the path and its towers were searched again together, on a lattice of points about 30 m apart. In that search the wires may pass over avoided ground at ' + x.full(q.avoidWire) + ' a metre, and no tower may stand on it.' + (x.again ? '' : ' It gave no better line, so the first is kept.'));
  }

  /* ── 3 ── */
  function assumptions(d, x, R){
    var p = x.p, o = x.o, t = x.t, tr = x.tr;
    d.section('Assumptions');
    d.p('The estimate for this ' + dist(x.len, R) + ' path rests on the following.');
    d.h('Costs');
    d.bullets([
      'Construction is ' + x.full(p.buildCost * 1000) + ' a km on flat open land, times each land type’s factor.',
      p.row > 0 ? 'The line takes an easement ' + R.group(p.row, p.row % 1 ? 1 : 0) + ' m wide, paid at each land type’s price a square metre.' : 'The easement has no width, so land prices add nothing.',
      x.tw ? (p.bendCost > 0 ? 'An angle or tension tower costs ' + x.money(p.bendCost) + ' more than a straight one of its height.' : 'An angle or tension tower costs no more than a straight one of its height.')
        : p.bendCost > 0 ? 'Each angle point costs ' + x.money(p.bendCost) + ' extra.' : 'An angle point costs nothing extra.',
      x.placeholders && 'The factors and prices of the mapped land types, set against the building cost, are the study’s starting placeholders, not quotes for this place.'
    ]);
    d.h('Land and what is avoided');
    var clr = x.avoidTypes.filter(function(i){ return t[i].clear > 0 && present(x, i) && !(x.noBuildings && !x.cust(i) && LAND[i].key === 'building'); });
    var names = x.avoidTypes.filter(function(i){ return !(x.noBuildings && !x.cust(i) && LAND[i].key === 'building'); }).map(x.word);
    var own = (p.custom || []).length;
    var src = o.src && o.src.kind;
    d.bullets([
      names.length ? 'Kept off where possible: ' + R.list(names.concat(x.limit && !x.tw ? ['ground steeper than ' + R.group(x.limit) + '%'] : [])) + '.'
        : x.limit && !x.tw ? 'No land type is avoided. Ground steeper than ' + R.group(x.limit) + '% is kept off where possible.' : x.limit ? 'No land type is avoided.' : 'No land type and no slope is avoided.',
      clr.length && 'A clearance is kept round ' + R.list(clr.map(function(i){ return x.word(i) + ' (' + R.group(t[i].clear) + ' m)'; })) + '.',
      x.anyAvoid && 'Within ' + metres(x.zone, R) + ' of either end, avoided ground may be crossed at its normal cost.',
      own && (own === 1 ? p.custom[0].name + ', an area drawn for this study, takes the place of whatever the map shows under it.'
        : R.list(p.custom.map(function(c){ return c.name; })) + ', areas drawn for this study, take the place of whatever the map shows under them. Where two overlap, the later one counts.'),
      'Land use is OpenStreetMap’s {ref:osm}' + (src === 'qs' ? ', from a copy saved before this study' : src ? ', downloaded for this study' : '') + '. Land with nothing mapped counts as open land.',
      x.noBuildings && 'Buildings were not included for a corridor this large.'
    ]);
    // The cover has room for so many lines of contents: with the towers, some headings are one.
    var ground = [
      x.slope ? 'Slope comes from AWS Terrain Tiles {ref:tiles}, about ' + R.group(tr.pixel) + ' m a pixel, and raises construction cost by class.' : tr.status === 'none' ? 'The ground is counted as flat, because its elevation did not load for this run.' : x.tw ? 'The cost counts the ground as flat, as chosen. The towers stand on its real levels.' : 'The ground is counted as flat, as chosen.',
      tr.status === 'part' && 'Some parts of the line had no elevation and count as flat.'
    ];
    if(!x.tw){ d.h('Ground'); d.bullets(ground); }
    d.h('Route and design');
    d.bullets([
      'The path may stray ' + dist(p.buffer, R) + ' either side of ' + (x.coarse ? 'the first pass’s path' : 'the straight line') + '.',
      'The ground is read in cells ' + (o.grid.cellMax && o.grid.cellMax !== o.grid.cell ? 'of ' + o.grid.cell + ' to ' + o.grid.cellMax + ' m' : o.grid.cell + ' m across') + ', so detail narrower than a cell can be missed or widened.',
      x.coarse && x.coarse.parks === 'failed' && 'The large parks and reserves could not be downloaded for the first pass.',
      !x.tw && (x.noTw ? 'Towers are not placed, because the elevation they stand on did not load for this run.' : 'Towers are not placed. Their sites and heights, and crossings of other lines, are left to the design that follows.')
    ]);
    if(x.tw) towerAssumptions(d, x, R, ground);
  }
  // The figures of the Towers tab as they start, in any currency.
  function asPlanned(x){
    var D = global.TWR.DEF, rate = x.sym === 'Rp' ? TW.RUPIAH : 1;
    return Object.keys(D).every(function(k){ return x.q[k] === D[k] * (k === 'cost' || k === 'avoidWire' ? rate : 1); });
  }
  function towerAssumptions(d, x, R, ground){
    var q = x.q, off = ['water', 'roads', 'railways', 'buildings'].concat(x.avoidTypes.length ? ['avoided land'] : [], x.limit ? ['ground steeper than ' + n2(x.limit) + '%'] : []);
    d.h('Ground and towers');
    d.bullets(ground.concat([
      'Ground levels come from AWS Terrain Tiles {ref:tiles}, about 30 m a pixel. That suits the number of towers and their cost, not their final heights, which need a survey.',
      asPlanned(x) && 'The tower and conductor figures are planning defaults for one 132 kV family with ACSR Drake, not a chosen design.',
      'The conductor clears the ground by ' + n2(q.need) + ' m at ' + n2(q.hot) + ' °C: ' + n2(q.clear) + ' m, and ' + n2(q.margin) + ' m for the error in the elevation.',
      'No tower stands on ' + off.slice(0, -1).join(', ') + ' or ' + off[off.length - 1] + '.' + (x.tw.breaks.some(function(b){ return b.kind === 'site'; }) ? ' {tab:breaks} names those that had to.' : '') + (x.avoidTypes.length || x.limit ? ' Within the approach zones ' + R.list([x.avoidTypes.length && 'avoided land', x.limit && 'steep ground'].filter(Boolean)) + ' may carry one.' : '') + (x.limit ? ' Wires may cross steep ground anywhere.' : ''),
      'The first and the last tower stand at the ends given, whatever the land there.',
      'Each tower pays the land and slope factor of its own site. Wires over water, roads and railways pay open land’s factor.',
      'Clearance to the wires of other lines, ice, a broken conductor and the foundations are left to the design that follows.'
    ]));
  }
  function present(x, i){ return !x.present || x.cust(i) || x.present[i] > 0 || (x.o.byType[i] || 0) >= TINY; }

  /* ── 4 ── */
  function inputs(d, x, R){
    var p = x.p, o = x.o;
    d.section('Input Data');
    d.p('These are the inputs the path was found with' + (x.sym ? ', with money in ' + x.sym + ' as entered' : '') + '.');
    d.h('Ends and search');
    var at = function(q){ return q[0].toFixed(5) + ', ' + q[1].toFixed(5); };
    d.pairs([
      ['Start', (x.aName ? x.aFull + ' (' + at(p.start) + ')' : at(p.start))],
      ['Finish', (x.bName ? x.bFull + ' (' + at(p.finish) + ')' : at(p.finish))],
      ['Corridor width, either side', dist(p.buffer, R)],
      ['Grid cell', p.cell ? p.cell < o.grid.cell ? o.grid.cell + ' m, in place of the ' + p.cell + ' m entered' : p.cell + ' m' : 'Auto, ' + o.grid.cell + ' m' + (o.grid.cellMax && o.grid.cellMax !== o.grid.cell ? ' to ' + o.grid.cellMax + ' m' : '')],
      ['Angle resolution', { 1: '45°', 2: '26.6°', 3: '18.4°' }[p.k]],
      x.coarse && ['First pass round sea and parks', 'Auto'],
      x.anyAvoid && ['Approach zone', x.zone > p.approach + 0.5 ? R.group(x.zone) + ' m, the least the grid allows (' + R.group(p.approach) + ' m entered)' : R.group(p.approach) + ' m'],
      ['Slope', p.slope === 'off' ? 'Flat' : x.tr.status === 'none' ? 'From elevation, which did not load' : 'From elevation']
    ]);
    d.h('Costs');
    d.pairs([
      ['Building cost on flat open land', x.full(p.buildCost * 1000) + ' a km'],
      ['Easement width', R.group(p.row, p.row % 1 ? 1 : 0) + ' m'],
      ['Cost of an angle point', x.full(p.bendCost)]
    ]);
    if(x.tw) towerInputs(d, x, R);
    d.h(x.tw && x.slope ? 'Land and slope' : 'Land types');
    var rows = [], left = 0, anyClear = false;
    x.t.forEach(function(r, i){
      if(!present(x, i)){ left++; return; }
      if(r.avoid && r.clear > 0) anyClear = true;
      rows.push(i);
    });
    d.p('{tab:land} lists the land types found in the corridor. A factor and price also set what an avoided stretch costs if the path has to cross it.');
    var cols = [{ head: 'Land type', left: true }, { head: 'Build factor' }, { head: 'Price a m²' + (x.sym ? '\n(' + x.sym + ')' : '') }, { head: 'Avoided', left: true }];
    if(anyClear) cols.push({ head: 'Clearance\n(m)' });
    d.table('land', { caption: 'Land types in the corridor', cols: cols,
      rows: rows.map(function(i){
        var r = x.t[i], c = [x.label(i), '×' + String(r.factor), R.group(r.price, r.price % 1 ? 2 : 0), r.avoid ? 'Yes' : 'No'];
        if(anyClear) c.push(r.avoid && r.clear > 0 ? R.group(r.clear) : '–');
        return c;
      }),
      note: left ? (left === 1 ? 'One other land type was' : R.cap(R.count(left)) + ' other land types were') + ' not found in the corridor and ' + (left === 1 ? 'is' : 'are') + ' left out.' : '' });
    if(x.slope){
      var cl = x.tr.classes, grd = [['Flat', 'under ' + cl[0].pct + '%', '×1']];
      cl.forEach(function(c, i){
        var to = i + 1 < cl.length ? cl[i + 1].pct : (x.limit || null);
        if(to != null && to <= c.pct) return;
        grd.push([TERRAIN.filter(function(q){ return q.key === c.key; })[0].name, to == null ? 'from ' + c.pct + '%' : c.pct + '% to ' + to + '%', '×' + c.factor]);
      });
      if(x.limit) grd.push(['Too steep', 'over ' + x.limit + '%', 'avoided']);
      if(!(cl[0].pct > 0)) grd.shift();
      if(!x.tw) d.h('Ground');
      d.p('{tab:ground} gives the slope classes, as rise over run.');
      d.table('ground', { caption: 'Slope classes', cols: [{ head: 'Ground', left: true }, { head: 'Slope', left: true }, { head: 'Build factor' }], rows: grd });
    }
  }

  function towerInputs(d, x, R){
    var q = x.q, m = function(v){ return R.group(v, v % 1 ? 1 : 0) + ' m'; }, drake = ['weight', 'area', 'modulus', 'expansion', 'strength'].every(function(k){ return q[k] === global.TWR.DEF[k]; });
    d.h('Towers and conductor');
    d.pairs([
      ['Ground clearance, and margin', n2(q.clear) + ' m, and ' + n2(q.margin) + ' m'],
      ['Conductor', (drake ? 'ACSR Drake, ' : '') + n2(q.weight) + ' N/m, ' + n2(q.area) + ' mm²'],
      ['Modulus and expansion', n2(q.modulus) + ' GPa, ' + n2(q.expansion) + ' millionths per °C'],
      ['Strength, and everyday tension', n2(q.strength) + ' kN, and ' + n2(q.everyday) + '% of it at 15 °C'],
      ['Conductor temperature', n2(q.cold) + ' to ' + n2(q.hot) + ' °C'],
      ['Span', m(q.spanMin) + ' to ' + m(q.spanMax)],
      ['Straight tower', 'wind span up to ' + m(q.windS) + ', weight span ' + m(q.wtMinS) + ' to ' + m(q.wtMaxS)],
      ['Angle or tension tower', 'wind span up to ' + m(q.windT) + ', weight span ' + m(q.wtMinT) + ' to ' + m(q.wtMaxT)],
      ['Lowest conductor at the tower', q.heights.length > 1 ? n2(q.heights[0]) + ' to ' + n2(q.heights[q.heights.length - 1]) + ' m, in steps of ' + n2(q.heights[1] - q.heights[0]) + ' m' : n2(q.heights[0]) + ' m'],
      ['Straight tower at 24 m', x.full(q.cost) + ', and ' + n2(q.costPct) + '% a metre of height'],
      x.joint && ['Wires over avoided ground', x.full(q.avoidWire) + ' a metre']
    ]);
  }

  // "West Java, Indonesia", or each country with its own provinces where the path runs through several.
  function whereIs(place, R){
    var THE = /^(United |Philippines|Netherlands|Gambia|Bahamas|Maldives|Solomon|Marshall|Falkland|Faroe|Cayman|Democratic Republic|Republic of|Dominican Republic|Central African|Czech Republic|Isle of)/;
    return R.list(place.list.map(function(h){
      var n = h.provinces.length, land = (n || !THE.test(h.name) ? '' : 'the ') + h.name;
      return !n ? land : (n > 5 ? h.provinces[0] + ' to ' + h.provinces[n - 1] : R.list(h.provinces)) + (place.list.length > 1 ? ' (' + land + ')' : ', ' + land);
    }));
  }

  /* ── 5 ── */
  function results(d, x, R, map){
    var o = x.o, st = x.st;
    d.section('Results');
    d.p('The estimate, the path on the map and its cost by land are below.');
    var bypass = x.coarse ? (x.sea ? { label: 'Sea on the straight line', value: dist(x.sea, R), sub: 'found by the first pass' } : { label: 'Avoided ground crossed', value: x.ravM ? dist(x.ravM, R) : 'None', sub: 'by the path, outside approach zones' })
      : x.ravM ? { label: 'Avoided ground crossed', value: dist(x.ravM, R), sub: (x.savM ? dist(x.savM, R) : 'none') + ' on the straight line, outside approach zones' }
      : { label: 'Avoided ground bypassed', value: x.savM ? dist(x.savM, R) : 'None', sub: x.savM ? 'crossed by the straight line, outside approach zones' : 'none on either line, outside approach zones' };
    if(!x.anyAvoid && !x.sea) bypass = null;
    d.metrics([
      { label: 'Estimated cost', value: x.money(x.cost), sub: x.cost <= 0 ? 'no charge for building, easement or ' + (x.tw ? 'towers' : 'angle points') : (x.versus === 'cheaper' || x.versus === 'dearer') && !x.adds(x.money, x.scost, x.cost, x.gap) ? 'straight line: ' + x.money(x.scost) : x.versus === 'cheaper' ? x.money(x.gap) + ' less than straight' : x.versus === 'dearer' ? x.money(x.gap) + ' more than straight' : x.versus === 'same' ? 'about the straight line’s' : x.tw ? 'wires, easement and towers' : 'line and angle points' },
      { label: 'Route length', value: dist(x.len, R), sub: against(x, R) },
      bypass,
      { label: 'Angle points', value: R.group(x.angles), sub: x.angles ? (x.angles === 1 ? 'a turn of ' : 'the sharpest ') + x.sharp + '°' : 'straight end to end' }
    ].filter(Boolean));

    d.h('The route');
    d.p('{fig:map} draws the path from ' + x.a + ' to ' + x.b + ' against the dashed straight line' + (x.onMap ? ', on OpenStreetMap’s map {ref:osm}' : '') + '.' + (!x.view ? '' : ' The thin dark outline is the edge of the ' + (x.coarse ? 'corridor searched in detail' + (x.land ? ', and the colours are the sea, lakes and reserves the first pass read' : '') : 'search corridor' + (x.land ? ', and the land the search read is coloured inside it' : '')) + '.') + (x.ravM && o.avoidRuns && o.avoidRuns.length ? ' Red marks where the path crosses avoided ground.' : ''));
    d.fig('map', map, 'Route from ' + x.a + ' to ' + x.b);
    var where = x.near && !x.angles ? 'With no angle points, the path lies on the straight line.'
      : x.near ? 'The path stays close to the straight line, never more than ' + dist(Math.max(10, x.far.m), R) + ' from it.'
      : 'The path strays furthest from the straight line about ' + dist(x.far.along, R) + ' along it from ' + x.a + ', where it runs ' + dist(x.far.m, R) + ' to the ' + x.far.side + '.';
    var avoid = x.ravM && x.over > 0 ? 'Outside the approach zones, the wires pass over ' + crossed(x.rav, R) + '.' : x.ravM ? 'Outside the approach zones, the path crosses ' + crossed(x.rav, R) + ', where the search found no way round inside the corridor.' : '';
    if(x.savM) avoid += (x.ravM ? ' Outside the same zones, the straight line would cross ' : 'Outside the approach zones, the straight line would cross ') + crossed(x.sav.slice(0, 3), R) + (x.sav.length > 3 ? ', among others' : '') + (x.ravM ? '.' : ', and the path crosses none of it.');
    d.p(where, avoid);
    if(x.place){
      d.p('{fig:place} places the route in ' + whereIs(x.place, R) + ' {ref:' + (x.place.list.some(function(h){ return h.c === 'IDN'; }) ? x.place.list.length > 1 ? 'ne,bps' : 'bps' : 'ne') + '}.');
      d.fig('place', R.vector(x.place.svg), 'Location of the route: ' + whereIs(x.place, R));
    }

    if(x.tw) towerResults(d, x, R);

    /* Cost by land */
    var top = x.cost, unit = top >= 1e10 ? 1e6 : top >= 1e6 ? 1e3 : 1, uw = unit === 1e6 ? ' million' : unit === 1e3 ? ' thousand' : '';
    var dp = unit === 1 && top > 0 && top < 1000 ? 2 : 0;
    var m = function(v){ var s = R.group(v / unit, dp); return v > 0 && +s.replace(/,/g, '') === 0 ? '<' + (dp ? '0.01' : '1') : s; };
    var km = function(v){ var s = R.group(v / 1000, 2); return v > 0 && s === '0.00' ? '<0.01' : s; };
    var unitHead = x.sym || uw ? '\n(' + (x.sym + uw).trim() + ')' : '';
    var straightCol = !x.coarse;
    d.h(x.tw && x.slope ? 'Cost by land and slope' : 'Cost by land');
    var lead = x.on.slice().sort(function(a, b){ return b.len - a.len; }), dear = x.byCost;
    var insight = [];
    if(lead.length === 1) insight.push('The whole path is on ' + x.word(lead[0].i) + '.');
    else {
      var tie = lead[1].len > lead[0].len * 0.98;
      insight.push(tie ? 'The path runs about as far on ' + x.word(lead[0].i) + ' as on ' + x.word(lead[1].i) + ', ' + dist(lead[0].len, R) + ' and ' + dist(lead[1].len, R) + '.'
        : 'By land type, the path runs furthest on ' + x.word(lead[0].i) + ': ' + dist(lead[0].len, R) + ', ' + share(lead[0].len, x.len, R) + ' of its length.');
      if(x.line > 0 && dear[0].i !== lead[0].i && dear[0].cost > lead[0].cost * 1.02) insight.push('The most money goes on ' + x.word(dear[0].i) + ', ' + x.money(dear[0].cost) + ' for ' + dist(dear[0].len, R) + '.');
    }
    if(x.tw && x.tw.cost.towers > 0){
      var turning = x.tw.list.filter(function(q){ return q.kind !== 'straight'; }), tc = turning.reduce(function(s, q){ return s + q.cost; }, 0);
      insight.push(turning.length === x.tf.n ? 'Every tower is an angle, tension or end tower.' : 'The ' + (turning.length <= 10 ? R.count(turning.length) : R.group(turning.length)) + ' towers that turn, brace or end the line take ' + x.money(tc) + ', ' + R.pct(tc / x.tw.cost.towers) + ' of what the towers cost.');
    }
    if(x.bend > 0 && x.cost > 0) insight.push('Angle points add ' + x.money(x.bend) + ' to a line subtotal of ' + x.money(x.line) + '.');
    var cols = [{ head: 'Land type', left: true }, { head: 'Route\n(km)' }, { head: 'Share\n(%)' }, { head: (x.tw ? 'Wires' : 'Construc-\ntion') + unitHead }];
    if(x.slope) cols.push({ head: 'Slope' + unitHead });
    cols.push({ head: 'Easement' + unitHead });
    if(x.tw) cols.push({ head: 'Towers' + unitHead });
    cols.push({ head: 'Cost' + unitHead });
    if(straightCol) cols.push({ head: 'Straight\nline (km)' });
    var line = function(name, len, sh, b, s, l, c, sl, tw){ var r = [name, len, sh, b]; if(x.slope) r.push(s); r.push(l); if(x.tw) r.push(tw); r.push(c); if(straightCol) r.push(sl); return r; };
    var rows = x.rows.map(function(r){
      return line(x.label(r.i) + (x.t[r.i].avoid ? ' (avoided)' : ''), km(r.len), R.group(100 * r.len / x.len, 1), m(r.build), m(r.slope), m(r.land), m(r.cost), km(r.straight), m(r.tower));
    });
    rows.push(line('Line subtotal', km(x.len), '100.0', m(o.buildPart - o.slopePart), m(o.slopePart), m(o.landPart), m(x.line), km(x.slen), m(o.towerPart)));
    if(!x.tw) rows.push(line('Angle points (' + x.angles + ')', '', '', '', '', '', m(x.bend), ''));
    else if(x.over > 0) rows.push(line('Wires over avoided ground', '', '', '', '', '', m(x.over), '', ''));
    rows.push(line('Estimated cost', '', '', '', '', '', m(x.cost), '', ''));
    d.p('{tab:cost} splits the estimate by the land under the path' + (straightCol ? ', with the straight line’s length on each land for comparison' : '') + '.');
    d.table('cost', { caption: 'Cost breakdown by land', cols: cols, rows: rows, total: x.tw && !(x.over > 0) ? 2 : 3,
      note: (x.tw ? 'Wires are the building cost without the towers' + (x.slope ? ', at the flat rate; Slope is what steeper ground adds to them' : '') + '. A tower counts on the land it stands on. ' : x.slope ? 'Construction is at the flat rate; Slope is what steeper ground adds. ' : '') + 'Figures are rounded, so a column may not add exactly.' });
    d.p(insight);

    /* Slope by ground */
    if(x.slope && o.terrain.byClass && o.terrain.byClassSlope){
      var cl = o.terrain.classes, by = o.terrain.byClass, sx = o.terrain.byClassSlope, g = [{ name: 'Flat', from: 0, to: cl[0].pct, f: 1, len: by[0], add: sx[0] }];
      cl.forEach(function(c, i){
        g.push({ name: TERRAIN.filter(function(q){ return q.key === c.key; })[0].name, from: c.pct, to: i + 1 < cl.length ? cl[i + 1].pct : (x.limit || null), f: c.factor, len: by[i + 1], add: sx[i + 1] });
      });
      var over = x.limit ? Math.min(o.terrain.steep || 0, g[g.length - 1].len) : 0, shared = null;
      if(x.limit){
        var top = g[g.length - 1];
        top.len -= over;
        g.push({ name: 'Too steep', from: x.limit, to: null, f: top.f, len: over, add: 0, over: true });
        // Ground over the limit is built at the top class's factor, and the two are priced together.
        if(over >= TINY){ if(top.to > top.from || top.len >= TINY){ shared = top; g[g.length - 1].add = null; } else g[g.length - 1].add = top.add; }
      }
      g = g.filter(function(r){ return r.to == null || r.to > r.from || r.len >= TINY; });
      var flat = g[0].from === 0 && g[0].name === 'Flat' ? g[0].len : 0;
      var sloped = x.len - flat;
      var steepest = g.filter(function(r){ return r.len >= TINY && !r.over; }).pop();
      if(!x.tw) d.h('Slope by ground');
      d.p('{tab:slope} shows how much of the path lies on each slope class.');
      d.table('slope', { caption: 'Route by slope class', cols: [{ head: 'Ground', left: true }, { head: 'Slope', left: true }, { head: 'Factor' }, { head: 'Route\n(km)' }, { head: 'Share\n(%)' }, { head: (x.tw ? 'Adds to\nwires' : 'Adds') + unitHead }],
        rows: g.map(function(r){ return [r.name, r.from === 0 ? 'under ' + r.to + '%' : r.over ? 'over ' + r.from + '%' : r.to == null ? 'from ' + r.from + '%' : r.from + '% to ' + r.to + '%', '×' + r.f, km(r.len), R.group(100 * r.len / x.len, 1), r.add == null ? '–' : m(r.add)]; })
          .concat([['Total', '', '', km(x.len), '100.0', m(o.slopePart)]]), total: 1,
        note: shared ? 'The ' + shared.name.toLowerCase() + ' row’s Adds figure takes in the ground over the limit, built at the same factor.' : '' });
      d.p(sloped < TINY ? 'The whole path is on flat ground, so slope adds nothing' + (x.tw ? ' to the wires.' : '.')
        : (share(flat, x.len, R) === '100%' ? 'Almost all of the path is on flat ground.' : flat < TINY ? 'None of the path is on flat ground.' : 'Flat ground carries ' + share(flat, x.len, R) + ' of the path.') +
          (over >= TINY ? ' The path runs over ' + dist(over, R) + ' of ground steeper than the ' + x.limit + '% limit.'
          : steepest && steepest.name !== 'Flat' ? ' The steepest class it reaches is ' + steepest.name.toLowerCase() + ' ground, for ' + dist(steepest.len, R) + ' of its length.' : '') +
          (x.tw ? ' Slope adds ' + (o.slopePart > 0 ? x.money(o.slopePart) : 'nothing') + ' to the wires, and each tower’s own slope is in its cost.' : o.slopePart > 0 ? ' Slope adds ' + x.money(o.slopePart) + (x.line > 0 ? ', ' + R.pct(o.slopePart / x.line) + ' of the line subtotal' : '') + '.' : ' Slope adds nothing to the cost.'));
    }
  }

  /* ── The towers' part of the results ── */
  // The whole line in strips one under the other, about fifteen spans each while twenty strips are enough, five to a
  // figure. A figure keeps one scale: a strip is as tall as its own ground and towers need, so none is stretched more.
  function profileSvgs(x){
    var t = x.tw, L = t.ground.x[t.ground.x.length - 1], n = Math.max(1, Math.min(20, Math.ceil(t.spans.length / 15))), figs = Math.ceil(n / 5), per = Math.ceil(n / figs), W = 668, AX = TW.AXIS, EDGE = 34, GAP = 12, FLAT = 64, tall = TW.tallest(t), out = [];
    var css = function(v){ return getComputedStyle(document.body).getPropertyValue(v).trim(); };
    var names = { grid: '--border', muted: '--muted', ground: '--tl-ground', need: '--negative', bad: '--negative-em', wire: '--text', straight: '--tl-route', tension: '--tl-tension', angle: '--tl-angle', end: '--tl-angle' };
    var C = function(k){ return css(names[k]); };
    x.strips = n; x.times = [];
    for(var f = 0; f < figs; f++){
      var strips = [], svg = [], defs = '', y = 0;
      for(var i = f * per; i < Math.min(n, (f + 1) * per); i++){
        var g = TW.groundSpan(t, L * i / n, L * (i + 1) / n);
        strips.push({ from: L * i / n, to: L * (i + 1) / n, mid: (g[0] + g[1] + tall) / 2, m: (g[1] - g[0] + tall) * 1.14 });
      }
      // Pixels a metre: the tallest strip within its share, all of them within the page.
      var room = 760 - strips.length * (EDGE + GAP), k = Math.min(200 / Math.max.apply(null, strips.map(function(q){ return q.m; })), room / strips.reduce(function(a, q){ return a + q.m; }, 0));
      strips.forEach(function(q, i){
        var h = Math.max(FLAT, q.m * k), p = TW.profileParts(t, { w: W, h: h + EDGE, from: q.from, to: q.to, lo: q.mid - h / k / 2, hi: q.mid + h / k / 2, colour: C, every: 5 });
        x.times[f] = p.times;
        defs += '<clipPath id="tlP' + i + '"><rect x="' + (AX - 1) + '" y="' + y + '" width="' + (W + 2) + '" height="' + (h + EDGE) + '"/></clipPath>';
        svg.push('<g transform="translate(0 ' + y + ')">' + p.axis + '</g><g clip-path="url(#tlP' + i + ')"><g transform="translate(' + AX + ' ' + y + ')">' + p.plot + '</g></g>');
        y += Math.round(h + EDGE + GAP);
      });
      var ky = y + 14, kx = AX, key = [['ground', 'Ground'], ['need', 'Clearance asked for'], ['wire', 'Conductor at ' + n2(x.q.hot) + ' °C']];
      if(t.breaks.some(function(b){ return b.span != null; })) key.push(['bad', 'Span breaking a limit']);
      key.push(['straight', 'Straight tower']);
      if(x.tf.kinds.tension) key.push(['tension', 'Tension tower']);
      if(x.tf.kinds.angle || x.tf.kinds.end) key.push(['angle', 'Angle or end tower']);
      key.forEach(function(q){
        if(kx + 21 + q[1].length * 5.7 > W + AX){ kx = AX; ky += 18; }
        svg.push(/^(ground|need|wire|bad)$/.test(q[0]) ? '<path d="M' + kx + ' ' + (ky - 4) + 'h16" fill="none" stroke="' + C(q[0]) + '" stroke-width="2"' + (q[0] === 'need' ? ' stroke-dasharray="4 3"' : '') + '/>' : '<path d="M' + (kx + 12) + ' ' + (ky - 10) + 'v12" fill="none" stroke="' + C(q[0]) + '" stroke-width="2.6"/>');
        svg.push('<text x="' + (kx + 21) + '" y="' + ky + '" font-size="11" fill="' + css('--text') + '">' + q[1] + '</text>');
        kx += 34 + q[1].length * 5.7;
      });
      var w = W + AX, h = ky + 8, km = function(v){ return String(Math.round(v / 100) / 10); };
      out.push({ part: 'km ' + km(strips[0].from) + ' to ' + km(strips[strips.length - 1].to),
        svg: '<svg xmlns="http://www.w3.org/2000/svg" width="' + w + '" height="' + h + '" viewBox="0 0 ' + w + ' ' + h + '" font-family="DM Sans, Arial, sans-serif"><defs>' + defs + '</defs>' + svg.join('') + '</svg>' });
    }
    return out;
  }
  var MOST = 160;         // rows of the schedule: more than this and the ordinary straight towers are left out first
  function towerResults(d, x, R){
    var t = x.tw, f = x.tf, q = x.q, G = t.ground.z, lo = Infinity, hi = -Infinity;
    G.forEach(function(z){ lo = Math.min(lo, z); hi = Math.max(hi, z); });
    // A picture of the ground the browser would not keep is left out.
    d.h('The ground and the towers');
    d.metrics([
      { label: 'Towers', value: R.group(f.n), sub: TW.kindsText(f.kinds) },
      { label: 'Average span', value: R.group(f.mean) + ' m', sub: 'the longest ' + R.group(t.spans[f.long].L) + ' m' },
      { label: 'Lowest clearance', value: TW.minus(t.spans[f.low].clear.toFixed(1)) + ' m', sub: n2(x.q.need) + ' m asked for' },
      { label: 'Cost of the towers', value: x.money(t.cost.towers), sub: x.cost > 0 ? R.pct(f.share) + ' of the estimate' : 'no charge' }
    ]);
    if(x.relief) d.p('{fig:relief} colours the corridor by the height of its ground, from ' + R.group(x.pic.min) + ' m to ' + R.group(x.pic.max) + ' m above sea level {ref:tiles}, with the towers on the path.' + (hi - lo >= 1 ? ' Along the path itself the ground lies between ' + R.group(lo) + ' m and ' + R.group(hi) + ' m.' : ''));
    if(x.relief) d.fig('relief', x.relief, 'Ground height in the corridor, and the towers');
    var F = x.profiles.length, times = Math.round(x.times[0]), alike = F === 1 && times >= 2;
    d.p((F === 1 ? '{fig:profile1} draws' : '{fig:profile1} to {fig:profile' + F + '} draw') + ' the line from the side, ' + (x.strips > 1 ? 'in ' + R.count(x.strips) + ' strips from ' + x.a + ' at the ' + (F > 1 ? 'start' : 'top left') + ' to ' + x.b + ' at the ' + (F > 1 ? 'end' : 'bottom right') : 'from ' + x.a + ' on the left to ' + x.b + ' on the right') + '. ' + (alike ? 'Heights are drawn ' + R.group(times) + ' times the distances' + (x.strips > 1 ? ', in every strip alike.' : '.') : F > 1 ? 'Ground, towers and wires keep one height scale within a figure.' : 'Ground, towers and wires share one height scale.') + (x.tf.n >= 5 ? ' Every fifth tower carries its number.' : ''));
    x.profiles.forEach(function(q, i){ d.fig('profile' + (i + 1), q.pic, 'Profile of the line with its towers' + (F > 1 ? ', ' + q.part : '')); });
    var low = t.spans[f.low], tall = t.list[f.tall], same = t.list.filter(function(v){ return v.h === tall.h; }).length;
    d.p('The longest span is ' + R.group(t.spans[f.long].L) + ' m, from tower ' + (f.long + 1) + ' to tower ' + (f.long + 2) + '.',
      same === t.list.length ? 'Every tower holds its lowest conductor at ' + n2(tall.h) + ' m.' : same === 1 ? 'The tallest tower, number ' + (f.tall + 1) + ', holds its lowest conductor at ' + n2(tall.h) + ' m.' : 'The tallest towers, ' + (same <= 10 ? R.count(same) : R.group(same)) + ' of them, hold their lowest conductor at ' + n2(tall.h) + ' m.',
      low.clear < 0 ? 'The span after tower ' + (f.low + 1) + ' is the worst: at their hottest its wires would run ' + (-low.clear).toFixed(1) + ' m into the ground.' : 'The wires come closest to the ground after tower ' + (f.low + 1) + ', at ' + low.clear.toFixed(1) + ' m.',
      f.near > 0 && (f.near === 1 ? 'One tower stands' : 'Of the towers, ' + (f.near <= 10 ? R.count(f.near) : R.group(f.near)) + ' stand') + ' within ' + n2(t.half) + ' m, half the easement, of an existing line on the map.');
    if(x.nB){
      d.p('No line was found that keeps every limit. {tab:breaks} lists ' + (x.nB === 1 ? 'the one' : 'all ' + (x.nB <= 10 ? R.count(x.nB) : R.group(x.nB))) + ' this line breaks.');
      d.table('breaks', { caption: x.nB === 1 ? 'The limit broken' : 'The limits broken', cols: [{ head: 'Kind', left: true }, { head: 'What breaks it', left: true, wrap: true }],
        rows: t.breaks.map(function(b){ return [{ clearance: 'Clearance', short: 'Shortest span', long: 'Longest span', wind: 'Wind span', uplift: 'Weight span', heavy: 'Weight span', site: 'Site' }[b.kind], TW.minus(TW.breakText(b, t))]; }) });
    }
    var all = TW.rows(t), keep = all.map(function(r, k){ return k; });
    if(all.length > MOST){
      var must = {}; t.breaks.forEach(function(b){ if(b.tower != null) must[b.tower] = 1; else { must[b.span] = 1; must[b.span + 1] = 1; } });
      [f.long, f.long + 1, f.low, f.low + 1, f.tall].forEach(function(k){ must[k] = 1; });
      keep = keep.filter(function(k){ return t.list[k].kind !== 'straight' || must[k]; });
    }
    var left = all.length - keep.length, pick = function(cols){ return keep.map(function(k){ return cols.map(function(c){ return all[k][c] === '' ? '–' : TW.minus(all[k][c]); }); }); };
    d.p('{tab:schedule} is the tower schedule. Height is that of the lowest conductor at the tower' + (f.near ? ', and Existing line is the distance to a mapped one where it is within ' + n2(t.half) + ' m' : '') + '. The weight spans are the least and the most between ' + n2(q.cold) + ' and ' + n2(q.hot) + ' °C.');
    d.table('schedule', { caption: 'Tower schedule: sites', cols: [{ head: 'No.' }, { head: 'Type', left: true }, { head: 'Latitude\n(°)' }, { head: 'Longitude\n(°)' }, { head: 'Chainage\n(km)' }, { head: 'Ground\n(m)' }, { head: 'Height\n(m)' }].concat(f.near ? [{ head: 'Existing\nline (m)' }] : []),
      rows: pick([0, 1, 2, 3, 4, 5, 6].concat(f.near ? [13] : [])), note: left ? R.group(left) + ' straight towers that keep every limit are left out here and below.' : '' });
    d.table('schedule', { more: true, caption: 'Tower schedule: spans', cols: [{ head: 'No.' }, { head: 'Type', left: true }, { head: 'Span back\n(m)' }, { head: 'Span ahead\n(m)' }, { head: 'Clearance\nahead (m)' }, { head: 'Wind span\n(m)' }, { head: 'Weight span,\nleast (m)' }, { head: 'Weight span,\nmost (m)' }].concat(x.nB ? [{ head: 'Limits\nbroken' }] : []),
      rows: keep.map(function(k){ var r = all[k], out = [0, 1, 7, 8, 12, 9, 10, 11].map(function(c){ return r[c] === '' ? '–' : TW.minus(r[c]); }); if(x.nB) out.push(String(t.breaks.filter(function(b){ return b.tower === k || b.span === k; }).length || '–')); return out; }) });
  }
})(window);
