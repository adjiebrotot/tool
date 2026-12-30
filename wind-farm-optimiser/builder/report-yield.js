/* The energy yield report (Export, or the Sheets tab): its words, tables and figures. Loaded on the click; every
   figure comes from js/yield.js, facts(), which the CSV beside it in the menu reads too. */
(function(global){
  'use strict';
  var BLUE = '#3A6FC6', PALE = '#A7BEEB', INK = '#1F2A3D', SOFT = '#5B6579', LINE = '#C9D0DC', TYPES = ['#257DE0', '#F47230', '#00B894', '#F2A600'];
  var DIRS = ['north', 'north-northeast', 'northeast', 'east-northeast', 'east', 'east-southeast', 'southeast', 'south-southeast', 'south', 'south-southwest', 'southwest', 'west-southwest', 'west', 'west-northwest', 'northwest', 'north-northwest'];

  /* ── Small tools ── */
  var f1 = function(v){ return v.toFixed(1); }, sup = function(s){ return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;'); };
  function text(x, y, s, o){ o = o || {}; return '<text x="' + f1(x) + '" y="' + f1(y) + '" font-size="' + (o.z || 12) + '" fill="' + (o.c || INK) + '"' + (o.b ? ' font-weight="700"' : '') + (o.a ? ' text-anchor="' + o.a + '"' : '') + (o.halo ? ' stroke="#FFFFFF" stroke-width="3" stroke-linejoin="round" paint-order="stroke"' : '') + '>' + sup(s) + '</text>'; }
  var line = function(x0, y0, x1, y1, c, w, dash){ return '<line x1="' + f1(x0) + '" y1="' + f1(y0) + '" x2="' + f1(x1) + '" y2="' + f1(y1) + '" stroke="' + (c || LINE) + '" stroke-width="' + (w || 1) + '"' + (dash ? ' stroke-dasharray="' + dash + '"' : '') + '/>'; };
  var rect = function(x, y, w, h, c){ return '<rect x="' + f1(x) + '" y="' + f1(y) + '" width="' + f1(Math.max(0, w)) + '" height="' + f1(Math.max(0, h)) + '" rx="2" fill="' + c + '"/>'; };
  var path = function(p, c, w, fill, shut){ return '<path d="M' + p.map(function(q){ return f1(q[0]) + ' ' + f1(q[1]); }).join('L') + (shut ? 'Z' : '') + '" fill="' + (fill || 'none') + '" stroke="' + (c || 'none') + '" stroke-width="' + (w || 0) + '" stroke-linejoin="round"/>'; };
  var svg = function(w, h, b){ return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + w + ' ' + Math.round(h) + '">' + b + '</svg>'; };
  var nice = function(max, n){ var r = max / n, p = Math.pow(10, Math.floor(Math.log(r) / Math.LN10)), m = [1, 2, 2.5, 5, 10].filter(function(k){ return k * p >= r - 1e-12; })[0]; return m * p; };

  /* ── The figures ── */
  // Each loss as a bar shorter than the one before
  function stepsPic(x, W){
    var h = 27, X0 = 262, X1 = 560, top = 26, max = x.steps[0].left, b = text(700, 12, W.unit, { z: 11, c: SOFT, a: 'end' }), rows = x.steps.concat([{ k: 'end', name: W.last, left: x.steps[x.steps.length - 1].left }]);
    rows.forEach(function(q, i){ var y = top + i * h, w = (X1 - X0) * q.left / max, end = !i || q.k === 'end'; b += text(0, y + 13.5, q.name, { b: end }) + rect(X0, y, w, 18, end ? BLUE : PALE) + text(X0 + w + 7, y + 13.5, W.val(q.left), { b: true }); if(q.share > 0) b += text(700, y + 13.5, '−' + W.pc(q.share), { a: 'end' }); });
    return svg(700, top + rows.length * h, b);
  }
  // How often the wind comes from each side, and how many hours it blows at each speed
  function windPic(x, R){
    var cx = 130, cy = 140, r = 88, n = x.dirs.length, top = Math.max.apply(null, x.dirs.map(function(q){ return q.f; })), st = nice(top * 100, 3) / 100, max = Math.max(st, Math.ceil(top / st - 1e-9) * st), b = text(0, 12, 'Share of the year from each side', { b: true });
    for(var v = st; v <= max + 1e-9; v += st) b += '<circle cx="' + cx + '" cy="' + cy + '" r="' + f1(r * v / max) + '" fill="none" stroke="' + LINE + '" stroke-width="0.8"/>';
    x.dirs.forEach(function(q){ var a = q.dir * Math.PI / 180, w = Math.PI / n * 0.8, k = r * q.f / max, P = [[cx, cy]]; for(var i = 0; i <= 8; i++){ var t = a - w + 2 * w * i / 8; P.push([cx + k * Math.sin(t), cy - k * Math.cos(t)]); } b += path(P, '#FFFFFF', 0.8, BLUE, true); });
    [['N', 0, -1], ['E', 1, 0], ['S', 0, 1], ['W', -1, 0]].forEach(function(q){ b += text(cx + q[1] * (r + 13), cy + q[2] * (r + 13) + 4.2, q[0], { b: true, a: 'middle' }); });
    b += text(cx, cy + r + 36, 'Outer ring: ' + R.group(max * 100, max * 100 % 1 ? 1 : 0) + '%', { z: 11, c: SOFT, a: 'middle' });
    if(x.spread){
      var X0 = 318, X1 = 690, Y0 = 34, Y1 = 226, S = x.spread.map(function(v){ return v * 8760; }), last = 25; while(last > 12 && S[last] < 1) last--; var hi = Math.max.apply(null, S), s = nice(hi, 4), T = Math.ceil(hi / s - 0.03) * s, bw = (X1 - X0) / (last + 1);
      b += text(276, 12, 'Hours a year at each speed, at the hub', { b: true });
      for(v = 0; v <= T + 1e-6; v += s) b += line(X0, Y1 - (Y1 - Y0) * v / T, X1, Y1 - (Y1 - Y0) * v / T) + text(X0 - 6, Y1 - (Y1 - Y0) * v / T + 4, R.group(v), { z: 11, c: SOFT, a: 'end' });
      for(var i = 0; i <= last; i++) b += rect(X0 + i * bw + 1, Y1 - (Y1 - Y0) * S[i] / T, bw - 2, (Y1 - Y0) * S[i] / T, BLUE);
      for(i = 0; i <= last + 1; i += 5) b += text(X0 + i * bw, Y1 + 16, i, { z: 11, c: SOFT, a: 'middle' });
      b += text((X0 + X1) / 2, Y1 + 34, 'Wind speed, m/s', { z: 11, c: SOFT, a: 'middle' });
    }
    return svg(700, 264, b);
  }
  // Power and thrust against wind speed, side by side
  function curvesPic(x, R){
    var L = x.types.slice(0, 4), b = '', one = L.length === 1, key = one ? 0 : 20;
    [['Power, MW', function(t){ return t.kw.map(function(v){ return v / 1000; }); }], ['Thrust coefficient', function(t){ return t.ct; }]].forEach(function(P, j){
      var X0 = 30 + j * 366, X1 = X0 + 304, Y0 = 28 + key, Y1 = 196 + key, hi = 0, vm = 28;
      L.forEach(function(t){ P[1](t).forEach(function(v){ hi = Math.max(hi, v); }); }); var s = nice(hi, 4), T = Math.ceil(hi / s - 1e-9) * s, X = function(v){ return X0 + (X1 - X0) * v / vm; }, Y = function(v){ return Y1 - (Y1 - Y0) * v / T; };
      b += text(X0 - 30, 12, P[0], { b: true }); for(var v = 0; v <= T + 1e-9; v += s) b += line(X0, Y(v), X1, Y(v)) + text(X0 - 6, Y(v) + 4, +v.toFixed(2), { z: 11, c: SOFT, a: 'end' }); for(v = 0; v <= 25; v += 5) b += text(X(v), Y1 + 16, v, { z: 11, c: SOFT, a: 'middle' });
      L.forEach(function(t, i){ var p = P[1](t), out = []; t.v.forEach(function(v, k){ if(v <= vm) out.push([X(v), Y(p[k])]); }); b += path(out, one ? BLUE : TYPES[i], 2); });
      b += text((X0 + X1) / 2, Y1 + 34, 'Wind speed at the hub, m/s', { z: 11, c: SOFT, a: 'middle' });
    });
    if(!one) L.forEach(function(t, i){ var at = i * 172; b += rect(at, 24, 12, 4, TYPES[i]) + text(at + 17, 30, t.name, { z: 11 }); });
    return svg(700, 236 + key, b);
  }
  // The boundary, the roads and each turbine by its name
  function mapPic(x, R){
    var P = [].concat.apply([], x.map.rings).concat(x.turbs.map(function(t){ return [t.x, t.y]; })), X = P.map(function(p){ return p[0]; }), Y = P.map(function(p){ return p[1]; }), hub = x.map.hub; if(hub){ X.push(hub.x); Y.push(hub.y); }
    var x0 = Math.min.apply(null, X), x1 = Math.max.apply(null, X), y0 = Math.min.apply(null, Y), y1 = Math.max.apply(null, Y), k = Math.min(620 / Math.max(1, x1 - x0), 500 / Math.max(1, y1 - y0)), H = (y1 - y0) * k + 56, ox = (700 - (x1 - x0) * k) / 2, T = function(p){ return [ox + (p[0] - x0) * k, 22 + (y1 - p[1]) * k]; }, b = '', took = [];
    x.map.rings.forEach(function(r){ b += path(r.map(T), INK, 1.4, '#F6F8FC', true); });
    x.map.roads.forEach(function(r){ b += path(r.map(T), '#C39A5E', 1.6); });
    x.map.homes.forEach(function(h){ var q = T(h); if(q[0] > 4 && q[0] < 696 && q[1] > 4 && q[1] < H - 30) b += rect(q[0] - 2.6, q[1] - 2.6, 5.2, 5.2, SOFT); });
    var hit = function(q){ return took.some(function(o){ return q[0] < o[2] && q[2] > o[0] && q[1] < o[3] && q[3] > o[1]; }); }, D = x.turbs.map(function(t){ return T([t.x, t.y]); });
    D.forEach(function(q){ took.push([q[0] - 4, q[1] - 4, q[0] + 4, q[1] + 4]); }); D.forEach(function(q){ b += '<circle cx="' + f1(q[0]) + '" cy="' + f1(q[1]) + '" r="3.6" fill="' + BLUE + '" stroke="#FFFFFF" stroke-width="0.8"/>'; });
    if(hub){ var g = T([hub.x, hub.y]); b += rect(g[0] - 5, g[1] - 5, 10, 10, INK); took.push([g[0] - 6, g[1] - 6, g[0] + 6, g[1] + 6]); }
    if(x.n <= 90) x.turbs.forEach(function(t, i){ var w = t.name.length * 6.4, q = D[i], at = [[7, 4, 'start', 0], [-7, 4, 'end', -w], [0, -8, 'middle', -w / 2], [0, 16, 'middle', -w / 2]], n = at.map(function(a){ return [q[0] + a[0] + a[3], q[1] + a[1] - 9, q[0] + a[0] + a[3] + w, q[1] + a[1] + 2]; }), z = n.findIndex(function(o){ return !hit(o) && o[0] > 0 && o[2] < 700; }); if(z < 0) return; took.push(n[z]); b += text(q[0] + at[z][0], q[1] + at[z][1], t.name, { z: 10.5, a: at[z][2], halo: true }); });
    var m = [100, 200, 500, 1000, 2000, 5000, 10000].filter(function(v){ return v * k < 170; }).pop() || 50, yb = H - 6; b += line(20, yb - 6, 20 + m * k, yb - 6, INK, 2) + text(26 + m * k, yb - 2, m >= 1000 ? m / 1000 + ' km' : m + ' m', { z: 11 });
    var at = 150 + m * k; [['Turbine', '<circle cx="4" cy="0" r="3.6" fill="' + BLUE + '"/>'], x.map.roads.length && ['Road and cable', line(-4, 0, 10, 0, '#C39A5E', 1.8)], hub && ['Grid connection', rect(-1, -5, 10, 10, INK)], x.map.homes.length && ['Home', rect(1, -3, 6, 6, SOFT)]].filter(Boolean).forEach(function(q){ b += '<g transform="translate(' + f1(at) + ' ' + f1(yb - 6) + ')">' + q[1] + '</g>' + text(at + 15, yb - 2, q[0], { z: 11 }); at += 38 + q[0].length * 6.4; });
    b += path([[684, 6], [690, 26], [684, 21], [678, 26]], INK, 1, INK, true) + text(684, 40, 'N', { b: true, a: 'middle' });
    var pic = R.vector(svg(700, H, b)); pic.maxH = 380; return pic;
  }
  // Two rows of bars: the energy each side brings, and the share lost to wakes there
  function dirPic(x, W){
    var n = x.dirs.length, few = n <= 16, w = 700 / n, b = '', deg = function(q){ return q.dir % 90 === 0 ? ['N', 'E', 'S', 'W'][q.dir / 90] : few || q.dir % 30 === 0 ? +q.dir.toFixed(1) + '°' : ''; };
    [[W.dirHead, function(q){ return W.dir(q); }, W.dirVal, BLUE, 0], ['Lost to wakes, % of what comes from that side', function(q){ return q.wake * 100; }, function(v){ return v.toFixed(1); }, PALE, 186]].forEach(function(P){
      var hi = Math.max.apply(null, x.dirs.map(P[1])) || 1, y0 = P[4] + 38, y1 = P[4] + 148; b += text(0, P[4] + 12, P[0], { b: true }) + line(0, y1, 700, y1, SOFT, 1);
      x.dirs.forEach(function(q, i){ var v = P[1](q), h = (y1 - y0) * v / hi; b += rect(i * w + w * 0.11, y1 - h, w * 0.78, h, P[3]) + text((i + 0.5) * w, y1 + 15, deg(q), { z: 11, c: SOFT, a: 'middle' }); if(few) b += text((i + 0.5) * w, y1 - h - 5, P[2](v), { z: 11, a: 'middle' }); });
    });
    return svg(700, 354, b);
  }
  // The bell curve of what a year may bring, with its three figures
  function bellPic(x, W){
    var s = x.s, X = function(q){ return 350 + q * 112; }, bell = function(q){ return Math.exp(-q * q / 2); }, Y = function(q){ return 200 - 160 * bell(q); }, P = [], b = ''; for(var i = -60; i <= 60; i++) P.push([X(i / 20), Y(i / 20)]);
    b += path([[X(-3), 200]].concat(P, [[X(3), 200]]), null, 0, '#E9F0FC', true) + path(P, BLUE, 2) + line(X(-3), 200, X(3), 200, SOFT, 1);
    [['P50', 0, x.sold, 'middle', 0, -8], ['P75', -0.6745, x.p75, 'end', -6, -2], ['P90', -1.2816, x.p90, 'end', -6, -2]].forEach(function(q){ b += line(X(q[1]), 200, X(q[1]), Y(q[1]), INK, 1.4) + text(X(q[1]) + q[4], Y(q[1]) + q[5], q[0] + '  ' + W.gwh(q[2]), { b: true, a: q[3] }); });
    [-3, -2, -1, 0, 1, 2, 3].forEach(function(q){ var v = x.sold * (1 + q * s); if(v >= 0) b += line(X(q), 200, X(q), 204, SOFT, 1) + text(X(q), 218, W.val(v), { z: 11, c: SOFT, a: 'middle' }); }); void s;
    return svg(700, 242, b + text(350, 237, 'Energy in an average year, GWh', { z: 11, c: SOFT, a: 'middle' }));
  }

  /* ── The report ── */
  function write(d, input, R){
    var x = input.x, C = input.checked, ok = x.mode === 'ok', rough = x.mode === 'rough', n = x.n, w = x.wind, one = n === 1, many = function(k, a, b){ return R.group(k) + ' ' + (k === 1 ? a : b || a + 's'); };
    var big = x.sold >= 99500, dp = function(v){ return Math.abs(v) >= 99500 ? 0 : 1; }, val = function(v){ return R.group(v / 1000, big ? 0 : 1); }, gwh = function(v){ return R.group(v / 1000, dp(v)) + ' GWh'; }, pc = function(v, k){ return R.group(v * 100, k == null ? 1 : k) + '%'; }, m2 = function(v, k){ return R.group(v, k == null ? 1 : k); };
    var mw = function(v){ return R.group(v, v % 1 > 0.001 ? (Math.abs(v * 10 - Math.round(v * 10)) < 0.01 ? 1 : 2) : 0) + ' MW'; }, T = x.types, one1 = T.length === 1, tops = R.group(x.hubs[0], x.hubs[0] % 1 ? 1 : 0) + (x.hubs[1] - x.hubs[0] > 0.05 ? ' to ' + R.group(x.hubs[1], x.hubs[1] % 1 ? 1 : 0) : '') + ' m', year = 'an average year';
    var wk = x.wakeUp != null && x.wakeUp - x.wake > 0.0005 ? pc(x.wake) + ' to ' + pc(x.wakeUp) : pc(x.wake), wakes = x.wake > 0.0005, lossAll = 1 - x.sold / x.free, D = x.dirs, main = R.argmax(D.map(function(q){ return q.share; })), even = D[main].share < 1.12 / D.length;
    var dir = function(q){ return DIRS[Math.round(q.dir / 22.5) % 16]; }, date = function(s){ var m = /^(\d{4})-(\d\d)-(\d\d)/.exec(s || ''), M = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']; return m ? +m[3] + ' ' + M[m[2] - 1] + ' ' + m[1] : s || ''; };
    var years = w.years ? (w.years[0] === w.years[1] ? String(w.years[0]) : w.years[0] + ' to ' + w.years[1]) : '', test = w.from === 'states', why = R.list(x.hills.map(function(k){ return { hills: 'the ground is hilly', coast: 'the sea is close' }[k]; })), farm = x.name === 'wind farm' ? 'The wind farm' : x.name, isIea = x.src === 'iea36' && test;
    var rec = w.from === 'open', nrel = T.filter(function(t){ return !t.own && /NREL/.test(t.maker); }), osm = !!x.osm && x.homesOSM > 0, land = !!x.osm && x.osm.land, mapt = x.ground === 'Mapterhorn', W = { unit: ok ? 'GWh a year' : '% of the energy with no losses', val: ok ? val : function(v){ return m2(v / x.free * 100) + '%'; }, pc: pc, gwh: gwh, last: ok ? 'Yearly energy, P50' : 'Left at the meter', dirHead: ok ? 'Energy from each side of the wind, GWh a year' : 'Share of the energy from each side of the wind, %', dir: function(q){ return ok ? q.e / 1000 : q.share * 100; }, dirVal: function(v){ return m2(v, v >= 9.95 ? 0 : 1); } };

    d.source('nasa', 'NASA Langley Research Center, *POWER Project*, hourly wind speed and direction at 10 and 50 m, temperature and pressure' + (years ? ', ' + years : '') + '.', 'https://power.larc.nasa.gov/docs/services/api/temporal/hourly/');
    d.source('map', 'Mapterhorn, *Terrain tiles* from open height data such as Copernicus GLO-30.', 'https://mapterhorn.com/attribution/');
    d.source('osm', 'OpenStreetMap contributors, *OpenStreetMap*, map data under the Open Database License (ODbL).', 'https://www.openstreetmap.org/copyright');
    d.source('nrel', 'National Renewable Energy Laboratory, *turbine-models*, open power and thrust curves of reference turbines.', 'https://github.com/NREL/turbine-models');
    d.source('iec', 'International Electrotechnical Commission, *IEC 61400-12-1: Power performance measurements of electricity producing wind turbines*, 2017.', 'https://webstore.iec.ch/en/publication/26603');
    d.source('bpa', 'M. Bastankhah and F. Porté-Agel, *A new analytical model for wind-turbine wakes*, Renewable Energy 70, 2014.', 'https://doi.org/10.1016/j.renene.2014.01.002');
    d.source('park', 'J. G. Pedersen, E. Svensson, L. Poulsen and N. G. Nygaard, *Turbulence Optimized Park model with Gaussian wake profile*, Journal of Physics: Conference Series 2265, 2022.', 'https://iopscience.iop.org/article/10.1088/1742-6596/2265/2/022063');
    d.source('lf', 'J. C. Y. Lee and M. J. Fields, *An overview of wind-energy-production prediction bias, losses, and uncertainties*, Wind Energy Science 6, 2021.', 'https://wes.copernicus.org/articles/6/311/2021/');
    d.source('iea', 'N. F. Baker and others, *Best Practices for Wake Model and Optimization Algorithm Selection in Wind Farm Layout Optimization* (IEA Wind Task 37), AIAA Scitech Forum, 2019.', 'https://doi.org/10.2514/6.2019-0540');
    d.source('collgar', 'Wikipedia, *Collgar Wind Farm*, average annual output 2012 to 2020.', 'https://en.wikipedia.org/wiki/Collgar_Wind_Farm');
    d.source('emu', 'Wikipedia, *Emu Downs Wind Farm*, annual output 2007.', 'https://en.wikipedia.org/wiki/Emu_Downs_Wind_Farm');
    d.source('hr', 'T. Sørensen, P. Nielsen and M. L. Thøgersen, *Recalibrating Wind Turbine Wake Model Parameters*, EMD International, 2006.', 'https://docs.wind-watch.org/wake-0693_Ewec2006fullpaper.pdf');
    d.source('an', 'A. Peña and others, *On wake modeling, wind-farm gradients, and AEP predictions at the Anholt wind farm*, Wind Energy Science 3, 2018.', 'https://wes.copernicus.org/articles/3/191/2018/');
    d.source('hk', 'B. H. Bulder and others, *Yield assessment Wind Farm Hollandse Kust noord*, TNO 2019 R11357, 2019.', 'https://publications.tno.nl/publication/34634756/V0COZi/TNO-2019-R11357.pdf');

    d.cover({ title: 'Energy Yield Report', subtitle: many(n, 'turbine') + ', ' + mw(x.mw) + '. ' + (rec ? 'Wind from NASA POWER' + (years ? ', ' + years : '') + (w.typed ? ', scaled' : ', as it is') : test ? 'Wind of a published test case' : w.from === 'table' ? 'Wind from a typed table' : 'Wind from the study’s own record') + (mapt ? '. Heights from Mapterhorn' : '') + (osm || land ? (mapt ? ', ' : '. ') + (osm ? (mapt ? 'homes' : 'Homes') + (land ? ' and roads' : '') : mapt ? 'roads' : 'Roads') + ' from OpenStreetMap' : '') + '.',
      of: ['Wind farm', (x.place && x.place.indexOf(x.name) === 0 ? x.place : R.cap(x.name) + (x.place ? ', ' + x.place : '')) + '. ' + x.no + ', revision ' + x.rev + ', ' + date(x.date) + ', ' + String(x.status).toLowerCase()] });

    /* 1. Summary */
    d.section('Summary');
    d.p(isIea ? 'This layout answers a published test case of IEA Wind: ' + many(n, 'turbine') + ' inside a circle, in one steady wind from ' + R.count(D.length) + ' sides {ref:iea}.' : farm + ' is a concept for a wind farm of ' + many(n, 'turbine') + (x.place && x.place !== x.name ? (x.place.indexOf(x.name + ', ') === 0 ? ' in ' + x.place.slice(x.name.length + 2) : ' in ' + x.place) : '') + ', ' + mw(x.mw) + (x.grid ? ' behind a grid connection of ' + mw(x.grid) : '') + '.',
      'This report works out how much energy the layout on drawing ' + x.ga + ' would make in ' + year + ', where energy is lost on the way, and how far the figure can be trusted.');
    if(ok) d.p('The middle estimate, P50, is ' + R.about(x.sold / 1000) + ' GWh a year. That is ' + pc(x.cf, 0) + ' of what ' + (one ? 'the turbine' : 'the turbines') + ' would make at full power all year, or ' + R.about(x.fullHours) + ' hours at full load.');
    else if(rough) d.p('On open wind data alone, ' + (one ? 'the turbine' : 'the farm') + ' would make somewhere between ' + R.near(x.rough[0] / 1000) + ' and ' + R.near(x.rough[1] / 1000) + ' GWh in ' + year + '. No measured average speed was given for the site, so the report states that rough range and no P50, P75 or P90.');
    else d.p('The report gives no energy figure. The only wind on hand is an open record that holds one value for a square about 50 km wide, and here ' + why + ', where such a record can be wrong by a factor of three. What still holds is the comparison: which turbines stand in a poorer place, and how much they take from each other.');
    d.p('Between the free wind and the meter, ' + pc(lossAll, 0) + ' of the energy is lost.', wakes ? (x.lossOther > 0.0005 || x.over > 0 || x.wakeUp - x.wake > 0.0005 ? 'Wakes take ' + wk : 'All of it goes to wakes') + ', as ' + (one ? 'the neighbouring turbines slow' : 'turbines slow') + ' the wind for those behind them.' : 'None of it goes to wakes' + (one ? ', since no other turbine stands near.' : '.'), x.lossOther > 0.0005 && 'Standstill, dirt, cables and the like take ' + pc(x.lossOther) + (wakes ? ' of what is left' : '') + '.', x.over > 0 && 'The grid connection of ' + mw(x.grid) + ' holds back another ' + pc(x.over / (x.sold + x.over)) + '.');
    if(ok) d.p(x.causes.length ? 'Together, the doubts listed for this study come to ' + pc(x.s) + ' of the energy.' : test ? 'The wind of the case is given, so the usual doubt about it does not apply. The report still shows what an uncertainty of ' + pc(x.s, 0) + ' would mean.' : 'The wind is the largest doubt. ' + (w.typed ? 'The study rests on one average speed, ' + m2(w.typed.v, w.typed.v * 10 % 1 ? 2 : 1) + ' m/s at ' + m2(w.typed.h, 0) + ' m, so' : 'With no list of doubts of its own,') + ' the report takes an uncertainty of ' + pc(x.s, 0) + '.', 'There are three chances in four of at least ' + gwh(x.p75) + ' a year, and nine in ten of at least ' + gwh(x.p90) + '.');
    d.p('The report compares layouts on open data at the concept stage. It is not a yield study for a lender: {sec:What It Cannot Do} says what is missing.');
    d.metrics(ok ? [{ label: 'P50, middle estimate', value: gwh(x.sold), sub: 'a year' }, { label: 'P75', value: gwh(x.p75), sub: 'three chances in four' }, { label: 'P90', value: gwh(x.p90), sub: 'nine chances in ten' }, { label: 'Capacity factor', value: pc(x.cf), sub: 'at P50' }]
      : [rough ? { label: 'Rough range', value: R.group(x.rough[0] / 1000) + ' to ' + R.group(x.rough[1] / 1000), sub: 'GWh a year' } : { label: 'Energy', value: 'Not given', sub: 'the wind record does not fit' }, { label: 'Lost to wakes', value: wk, sub: x.wakeUp != null ? 'by two methods' : '' }, { label: 'All losses', value: pc(lossAll), sub: 'free wind to meter' }]);
    d.p('{tab:src} names the source behind each part of the answer.');
    d.table('src', { caption: 'Sources of the data', cols: [{ head: 'Part', left: true }, { head: 'Source', left: true, wrap: true }], rows: [
      ['Wind through the year', rec ? w.src + ', hourly, ' + years + ' {ref:nasa}. One square is about 50 km wide' : test ? 'The test case: ' + D.length + ' directions, one speed' + (isIea ? ' {ref:iea}' : '') : w.from === 'table' ? 'A table of ' + D.length + ' directions, typed for this study' : 'The study’s own record' + (w.src ? ', ' + w.src : '') + (years ? ', ' + years : '')],
      ['Average wind speed', w.typed ? m2(w.typed.v, 2) + ' m/s at ' + m2(w.typed.h, 0) + ' m, typed as measured' : rec ? 'As the open record has it. Not measured at the site' : test ? 'As the case gives it' : 'As ' + (w.from === 'table' ? 'the table' : 'the record') + ' has it'],
      !test && ['Wind rising with height', w.shearFrom === 'typed' ? 'Typed: shear ' + m2(w.shear, 2) + ' in every direction' : w.shearFrom === 'record' ? 'The record at ' + m2(w.hLo, 0) + ' and ' + m2(w.h, 0) + ' m, for each direction' : 'Assumed: shear ' + m2(w.shear, 2)],
      ['Heights', x.ground === 'survey' ? 'A survey loaded for this study' : x.ground === 'flat' ? 'Flat, as the case has it' : x.ground ? 'Open height map of about 30 m squares' + (mapt ? ' {ref:map}' : ', ' + x.ground) + '. Not a survey' : 'None loaded'],
      x.homes ? ['Homes', osm ? 'OpenStreetMap' + (x.osm.date ? ', read ' + date(x.osm.date) : '') + ' {ref:osm}' + (x.homes > x.homesOSM ? ', and ' + many(x.homes - x.homesOSM, 'more added by hand', 'more added by hand') : '') : 'Added by hand'] : false,
      land && ['Roads, lines and reserves', 'OpenStreetMap' + (x.osm.date ? ', read ' + date(x.osm.date) : '') + ' {ref:osm}'],
      [one1 ? 'Turbine' : 'Turbines', T.map(function(t){ return t.name + ': ' + (t.own ? 'curves entered for this study' : t.maker + ', open power and thrust curves' + (nrel.indexOf(t) >= 0 ? ' {ref:nrel}' : '')); }).join('. ')]].filter(Boolean) });

    /* 2. Wind */
    d.section('Wind'); d.h('The record');
    var scale = w.typed ? w.typed.v / (w.mean * Math.pow(w.typed.h / w.h, w.shear || 0)) - 1 : 0;
    if(test) d.p('The wind is the one the case prescribes' + (isIea ? ' {ref:iea}' : '') + ': ' + m2(w.hub, 1) + ' m/s at the hub, from ' + D.length + ' directions that each have their own share of the year.');
    else d.p(rec ? 'The wind of the site comes from ' + w.src + ', hour by hour for ' + years + ', at ' + m2(w.hLo || 10, 0) + ' and ' + m2(w.h, 0) + ' m above the ground {ref:nasa}. One value stands for a square about 50 km wide.' : w.from === 'table' ? 'The wind comes from a table typed for this study, with a share of the year, an average speed and a spread for each of ' + D.length + ' directions at ' + m2(w.h, 0) + ' m.' : 'The wind comes from the study’s own record' + (years ? ', ' + years : '') + ', at ' + m2(w.h, 0) + ' m above the ground.',
      'At ' + m2(w.h, 0) + ' m it averages ' + m2(w.mean) + ' m/s.', w.typed && 'The study gives ' + m2(w.typed.v, 2) + ' m/s at ' + m2(w.typed.h, 0) + ' m as the measured average.' + (Math.abs(scale) < 0.012 ? ' The record comes to nearly the same at that height, so its speeds hardly change.' : ' Every speed in the record is ' + (scale > 0 ? 'raised' : 'lowered') + ' by ' + pc(Math.abs(scale), 0) + ' to match it, and keeps its hours and directions.'),
      'At ' + (x.hubs[1] - x.hubs[0] > 0.05 ? 'the average hub height, ' + m2(x.H, 0) + ' m' : 'the hub, ' + m2(x.H, 0) + ' m') + ', the average is ' + m2(w.hub) + ' m/s.');
    d.h('Directions and speeds'); d.p(x.spread ? '{fig:rose} shows how often the wind comes from each side, and how the hours of the year spread over the speeds.' : '{fig:rose} shows how often the wind comes from each side.'); d.fig('rose', R.vector(windPic(x, R)), x.spread ? 'Wind by direction and by speed' : 'Wind by direction');
    var L3 = D.length >= 8 ? D[main].share + D[(main + 1) % D.length].share + D[(main + D.length - 1) % D.length].share : 0;
    d.p(even ? 'No side stands out: the energy comes about evenly from all round.' : 'The most energy comes with wind from the ' + dir(D[main]) + ', ' + pc(D[main].share, 0) + ' of it' + (L3 ? '. With the directions on either side it is ' + pc(L3, 0) : '') + '.', x.spread && (function(){ var top = R.argmax(x.spread), calm = x.spread[0] + x.spread[1] + x.spread[2]; return 'The commonest speeds are ' + top + ' to ' + (top + 1) + ' m/s. For ' + pc(calm, 0) + ' of the year it blows less than 3 m/s, too little for most turbines to start.'; })());
    d.table('dirs', { caption: 'Wind by direction at the hub', cols: [{ head: 'Wind from', left: true }, { head: 'Share of\nthe year' }, { head: 'Average\n(m/s)' }].concat(x.spread ? [{ head: 'Weibull A\n(m/s)' }, { head: 'Weibull k' }, { head: 'Shear' }] : [], [{ head: 'Share of\nthe energy' }]), rows: D.map(function(q){ return [m2(q.dir, q.dir % 1 ? 1 : 0) + '°, ' + dir(q), pc(q.f), m2(q.v)].concat(x.spread ? [m2(q.A), m2(q.k, 2), m2(q.a, 2)] : [], [pc(q.share)]); }) });
    d.h(test ? 'Turbulence and air' : 'Height, turbulence and air');
    if(!test){ d.p('The speed at a hub follows from the speed at the height of the record:'); d.math('shear'); d.where([['utheta', 'speed at the hub, for wind from one side'], ['vtheta', 'speed at the height of the record'], ['H', 'hub height'], ['h', 'height of the record, ' + m2(w.h, 0) + ' m'], ['alpha', 'shear for that side']]);
      var lo = Math.min.apply(null, D.map(function(q){ return q.a; })), hi = Math.max.apply(null, D.map(function(q){ return q.a; })); d.p(w.shearFrom === 'typed' ? 'The shear of ' + m2(w.shear, 2) + ' was typed for this study and holds for every side.' : w.shearFrom === 'record' ? 'The shear comes from the record at two heights. It runs from ' + m2(lo, 2) + ' to ' + m2(hi, 2) + ' between the sides, ' + m2(w.shear, 2) + ' over all.' + (x.H > w.h * 1.5 ? ' The hub is well above the record, so the answer leans on this figure.' : '') : 'Nothing measures the shear here, so ' + m2(w.shear, 2) + ' is taken for every side.'); }
    d.p(w.law ? 'The case sets its own rule for wakes, which takes no turbulence.' : 'Turbulence at the hub is taken as ' + pc(w.ti, w.ti * 100 % 1 ? 1 : 0) + '. It sets how fast a wake fades.', Math.abs(w.rho - 1.225) < 0.0005 ? 'The air weighs 1.225 kg a cubic metre, as the power curve expects.' : 'The air at the hub weighs ' + m2(w.rho, 2) + ' kg a cubic metre, against the 1.225 of a power curve. So the curve is read at a slightly ' + (w.rho < 1.225 ? 'lower' : 'higher') + ' speed, as IEC 61400-12-1 does {ref:iec}.');

    /* 3. Turbine and layout */
    d.section('Turbine and Layout'); d.h(one1 ? 'The turbine' : 'The turbines');
    var full = function(t){ var top = Math.max.apply(null, t.kw), i = t.kw.findIndex(function(v){ return v >= top * 0.995; }); return t.v[i]; }, stop = function(t){ var i = t.kw.length - 1; while(i > 0 && !(t.kw[i] > 0)) i--; return t.v[i]; };
    var kind = function(t){ return t.own ? '“' + t.name + '”' : mw(t.mw) + ' with a ' + m2(t.rotor, t.rotor % 1 ? 1 : 0) + ' m rotor'; };
    d.p(one1 ? (one ? 'The turbine is ' : 'All ' + R.group(n) + ' turbines are ') + (T[0].own ? 'of the type ' + kind(T[0]) + ', ' + mw(T[0].mw) + ' with a ' + m2(T[0].rotor, T[0].rotor % 1 ? 1 : 0) + ' m rotor' : 'of one kind, ' + kind(T[0])).replace(/^of one kind,/, one ? 'a reference turbine of' : 'of one kind,') + '. Full power comes at ' + m2(full(T[0]), 1) + ' m/s, and above ' + m2(stop(T[0]), 0) + ' m/s ' + (one ? 'it stands' : 'they stand') + ' still.' : 'The farm mixes ' + R.count(T.length) + ' types: ' + R.list(T.map(function(t){ return R.group(t.n) + ' of ' + kind(t); })) + '.', '{fig:curves} shows ' + (one1 ? 'its' : 'their') + ' power and thrust. The thrust decides how strong a wake the turbine leaves.');
    d.fig('curves', R.vector(curvesPic(x, R)), one1 ? 'Power and thrust of the turbine' : 'Power and thrust of each type');
    d.p('The ' + (one ? 'hub stands' : 'hubs stand') + ' ' + tops + ' above the ground, and the highest blade tip reaches ' + m2(x.tip, x.tip % 1 ? 1 : 0) + ' m' + (x.tipMax && !isIea ? ', under a limit of ' + m2(x.tipMax, 0) + ' m' : '') + '.');
    d.h('The layout'); d.p('{fig:map} shows where the ' + (one ? 'turbine stands' : 'turbines stand') + ', and {tab:places} gives the place of each. Coordinates, ground levels and pads are on drawing ' + x.ga + ' as well.'); d.fig('map', mapPic(x, R), 'The layout');
    d.p(x.near && 'The two closest turbines, ' + x.turbs[x.near.a].name + ' and ' + x.turbs[x.near.b].name + ', stand ' + R.group(Math.round(x.near.m)) + ' m apart, which is ' + m2(x.near.rotors) + ' rotor widths.', x.home != null && 'The closest home is ' + R.group(x.home > x.homeGap - 0.5 ? Math.round(x.home) : Math.floor(x.home)) + ' m from a turbine' + (x.homeGap > 0 ? ', where the study asks for ' + R.group(Math.round(x.homeGap)) + ' m' : '') + '.', x.road > 0.5 && 'It takes ' + m2(x.road / 1000) + ' km of road' + (x.circuits ? ' and ' + m2(x.cable / 1000) + ' km of cable in ' + many(x.circuits, 'circuit') : '') + ' to join the ' + (one ? 'turbine' : 'turbines') + ' to the grid connection.', x.earth && x.earth.cut + x.earth.fill > 1 && (x.road > 0.5 ? 'Pads and roads need ' : one ? 'The pad needs ' : 'The pads need ') + R.group(Math.round(x.earth.cut)) + ' m³ of cut and ' + R.group(Math.round(x.earth.fill)) + ' m³ of fill.');
    var cols = [{ head: 'Turbine', left: true }, { head: 'Easting\n(m)' }, { head: 'Northing\n(m)' }, { head: 'Latitude' }, { head: 'Longitude' }, { head: 'Ground\n(m)' }, { head: 'Hub\n(m)' }, { head: 'Nearest\n(m)' }];
    d.table('places', { caption: 'Place of each turbine', cols: cols, rows: x.turbs.map(function(t){ return [t.name, R.group(t.x, 1).replace(/,/g, ' '), R.group(t.y, 1).replace(/,/g, ' '), m2(t.lat, 5), m2(t.lon, 5), t.z == null || !isFinite(t.z) ? '–' : m2(t.z), m2(t.hub, t.hub % 1 ? 1 : 0), t.near == null ? '–' : R.group(Math.round(t.near))]; }), note: 'WGS 84, UTM zone ' + x.zone + (x.at && x.at[0] < 0 ? 'S' : 'N') + '. Nearest is the distance to the closest other turbine.' });

    /* 4. Losses */
    d.section('Losses Step by Step'); d.h('From the free wind to the meter'); d.p('{fig:steps} starts from the energy the turbines would make with no wakes and no losses. Each bar takes its loss off the one above, so the steps multiply.'); d.fig('steps', R.vector(stepsPic(x, W)), ok ? 'Energy after each loss' : 'Share of the energy left after each loss');
    var worst = x.steps.slice(1).reduce(function(a, q){ return q.share > a.share ? q : a; }, { share: 0 });
    d.p(ok ? 'Of ' + gwh(x.free) + ' in the free wind, ' + gwh(x.sold) + ' reach the meter.' : 'Of every 100 MWh in the free wind, ' + m2(x.sold / x.free * 100, 0) + ' reach the meter.', worst.share > 0 && x.steps.length > 2 && { wake: 'Wakes are the largest single loss.', run: 'Turbines that stand still are the largest single loss.', over: 'What the grid connection holds back is the largest single loss.' }[worst.k]);
    if(x.steps.length > 1) d.table('steps', { caption: 'Each loss and its group', cols: [{ head: 'Step', left: true }, { head: 'Group', left: true }, { head: 'Lost' }].concat(ok ? [{ head: 'Lost\n(GWh)' }, { head: 'Left\n(GWh)' }] : [{ head: 'Left' }]), rows: x.steps.slice(1).map(function(q, i){ return [q.name, q.group, pc(q.share)].concat(ok ? [m2((x.steps[i].left - q.left) / 1000), m2(q.left / 1000)] : [W.val(q.left)]); }), total: 0 });
    if(x.lossOther > 0.0005) d.p('The groups are those of the draft standard IEC 61400-15, as Lee and Fields describe them {ref:lf}. Eight studies they gathered had predicted losses of 9.5 to 22.5% in all, wakes included. The ' + pc(lossAll) + ' here is ' + (lossAll < 0.095 ? 'below' : lossAll > 0.225 ? 'above' : 'inside') + ' that range.', x.steps.some(function(q){ return q.k === 'past'; }) ? 'The same paper reports that US farms had made 3.5 to 4.5% less than studies promised, on average. The last step stands for that.' : 'The same paper reports that US farms had made 3.5 to 4.5% less than studies promised, on average. Nothing is taken off for that here.');
    d.h('Wakes and the yearly energy');
    if(w.law){ d.p('The case comes with its own wake rule, so that every answer to it can be set beside the others {ref:iea}. The report uses that rule and no second one.'); }
    else {
      d.p('Behind a turbine the wind is slower, most in the middle, and it recovers with distance. The main method gives the wake the shape of a bell {ref:bpa}:'); d.math('wake'); d.math('width');
      d.where([['delta', 'share of the speed lost'], ['CT', 'thrust of the turbine in front, from its curve'], ['sigma', 'width of the wake, in rotors'], ['r', 'distance off the centre line, the difference in hub height included'], ['x', 'distance behind the turbine'], ['D', 'rotor width'], ['I', 'turbulence, ' + pc(w.ti, w.ti * 100 % 1 ? 1 : 0)]]);
      if(!one || x.neighbours){ d.p('The wakes of all turbines in front add up:'); d.math('sum'); d.where([['vi', 'wind left at a turbine'], ['ui', 'free wind there'], ['j', 'each turbine in front of it']]); }
      if(wakes && x.wakeUp != null) d.p('A second method, TurbOPark, lets wakes last longer {ref:park}. It was tuned on large farms at sea and serves as the upper figure.', x.wakeUp - x.wake > 0.0005 ? 'The main method gives ' + pc(x.wake) + ' and the second ' + pc(x.wakeUp) + (ok ? ', which would bring the P50 down to ' + gwh(x.soldUp) : '') + '.' : 'Here both give ' + pc(x.wake) + '.');
    }
    if(x.neighbours) d.p('The wakes of ' + many(x.neighbours, 'turbine') + ' that ' + (x.neighbours === 1 ? 'stands' : 'stand') + ' beside the farm are counted' + (one ? '.' : ' with the farm’s own.'));
    if(!w.law){ d.p('The energy of a year sums every direction and speed of the wind, for each turbine:'); d.math('energy'); d.where([['E', 'energy in a year'], ['ell', 'losses beside wakes, ' + pc(x.lossOther)], ['f', 'share of the year from one side'], ['p', 'share of that time at one speed'], ['P', 'power curve of the turbine'], ['vi', 'wind left at the turbine'], ['rho', 'weight of the air, ' + m2(w.rho, 2) + ' kg a cubic metre']]); if(x.over > 0) d.p('In any hour, what goes over the ' + mw(x.grid) + ' of the grid connection is held back.'); }

    /* 5. Each turbine */
    d.section('Energy of Each Turbine');
    var A = x.turbs, cf = A.map(function(t){ return t.cf; }), hiT = R.argmax(cf), loT = R.argmin(cf), avg = R.sum(A, function(t){ return t.e; }) / n, wT = R.argmax(A.map(function(t){ return t.wake; }));
    d.h('By direction of the wind'); d.p('{fig:dirs} splits the energy, and the share lost to wakes, over the directions the wind comes from.'); d.fig('dirs', R.vector(dirPic(x, W)), 'Energy and wake loss by direction');
    if(wakes){ var wd = R.argmax(D.map(function(q){ return q.wake; })), ld = R.argmin(D.map(function(q){ return q.wake; })); d.p(D[wd].wake - D[ld].wake > 0.002 ? 'Wakes cost the most with wind from the ' + dir(D[wd]) + ', ' + pc(D[wd].wake) + ', and the least from the ' + dir(D[ld]) + ', ' + pc(D[ld].wake) + (!even && ld === main ? ', the side with the most energy.' : '.') : 'Wakes cost about the same from every side.', !even && ld !== main && wd !== main && D[wd].wake - D[ld].wake > 0.002 && 'From the ' + dir(D[main]) + ', the side with the most energy, they take ' + pc(D[main].wake) + '.'); }
    if(!one){
      d.h('By turbine'); d.p('{tab:each} gives the wind and the energy of each turbine after every loss' + (x.over > 0 ? ' but the grid connection’s limit' : '') + ', so that a weak place shows.');
      var P = A.map(function(t){ return [t.name, ok ? m2(t.e / 1000) : pc(t.e / avg, 0), m2(t.u, 1), pc(t.wake)]; }), nc = n > 24 ? 3 : n > 9 ? 2 : 1, H = [{ head: 'Turbine', left: true }, { head: ok ? 'GWh' : 'Of the\naverage' }, { head: 'Wind\n(m/s)' }, { head: 'Wakes' }], rows = [], per = Math.ceil(n / nc), head = []; for(var c = 0; c < nc; c++) head = head.concat(c ? [{ head: ' ' }] : [], H); for(var i = 0; i < per; i++){ var row = []; for(c = 0; c < nc; c++) row = row.concat(c ? [' '] : [], P[c * per + i] || [' ', ' ', ' ', ' ']); rows.push(row); }
      d.table('each', { caption: 'Energy of each turbine in ' + year, cols: head, rows: rows, note: 'Wind is the average free wind at the hub. ' + (ok ? 'Wakes is the share of the energy lost to other turbines.' : 'The first figure is the turbine’s energy against the average of the farm. Wakes is the share lost to other turbines.') });
      var gap = cf[hiT] / cf[loT] - 1, say = function(t){ return ok ? gwh(t.e) : pc(t.e / avg, 0) + ' of the average'; };
      d.p(gap < 0.003 ? 'All turbines give about the same.' : one1 ? A[loT].name + ' has the weakest place, with ' + say(A[loT]) + '. ' + A[hiT].name + ' has the best, with ' + say(A[hiT]) + ', ' + pc(gap, gap < 0.1 ? 1 : 0) + ' more.' : 'For its size, ' + A[loT].name + ' has the weakest place and ' + A[hiT].name + ' the best: it makes ' + pc(gap, gap < 0.1 ? 1 : 0) + ' more for each MW.', wakes && gap >= 0.003 && (wT === loT ? 'It also loses the most to wakes, ' + pc(A[wT].wake) + '.' : A[wT].name + ' loses the most to wakes, ' + pc(A[wT].wake) + '.').replace(/^It also/, 'The weakest one also'));
    }
    if(x.battery && x.mode !== 'none'){ var B = x.battery; d.h('Battery'); d.p('A battery of ' + mw(B.mw) + ' and ' + R.group(B.mwh) + ' MWh stands beside the farm.', B.in > 0.5 ? 'In ' + year + ' it takes in ' + R.about(B.in / 1000) + ' GWh' + (B.free > 0.5 ? ', ' + R.about(B.free / 1000) + ' GWh of it energy the grid connection would hold back' : '') + '. It gives ' + R.about(B.out / 1000) + ' GWh back between 5 and 9 pm and loses the rest, ' + R.about(B.lost / 1000) + ' GWh, in storing it.' : 'At the prices of this design it stays idle.', 'The P50 above is the energy of the turbines, before the battery.'.replace('P50', ok ? 'P50' : 'energy')); }

    /* 6. How sure */
    d.section('How Sure It Is');
    if(ok){
      d.h('The range'); d.p('{fig:bell} shows the chance of each yearly average around the middle estimate.'); d.fig('bell', R.vector(bellPic(x, W)), 'Chance of each yearly average');
      d.p('P50 has an even chance of being met. P75 has three chances in four, and P90 nine in ten:'); d.math('chances'); d.where([['s', 'the whole uncertainty, ' + pc(x.s) + ' here']]);
      if(x.causes.length){ d.p('The study lists ' + many(x.causes.length, 'cause') + ' of doubt.' + (x.causes.length > 1 ? ' Each is independent of the others, so they add up as squares, the usual way in such studies {ref:lf}:' : '')); if(x.causes.length > 1) d.math('squares'); d.table('causes', { caption: 'Uncertainty by cause, % of the energy', cols: [{ head: 'Cause', left: true }, { head: 'Uncertainty' }], rows: x.causes.map(function(q){ return [q.name, m2(q.v, 1) + '%']; }).concat(x.causes.length > 1 ? [['Together', pc(x.s)]] : []), total: x.causes.length > 1 ? 1 : 0 }); }
      else d.p('The study lists no causes of doubt of its own, so one figure of 15% stands for all of them' + (test ? '.' : w.typed ? ': the measured speed, good and poor years, the rise with height, wakes and the power curve.' : '.'), !test && 'A year of wind measured on the site, near hub height, would bring it down more than anything else.');
    } else {
      d.h('Why there is no P50, P75 or P90'); d.p('Those figures need an average wind speed measured at or near the site, and none was typed. An open record alone can be close at one place and far off at the next: in {tab:farms} it is 2% low at one farm and 65 to 75% high at another.', rough ? 'So the report gives a range of a third either way and no chance of meeting it.' : 'Here ' + why + ' as well, so even a rough range would mislead.');
      d.p('The ranking of layouts suffers much less. A wind that is faster or slower on every side moves the energy of all of them in the same way.'); }
    d.h('How the method was checked'); d.p('{tab:farms} sets the method beside farms whose output is known, each at its real places and with its own type of turbine.');
    var ref = { collgar: ' {ref:collgar}', emudowns: ' {ref:emu}' }, sg = function(v){ return pc(Math.abs(v), 0) + (v < 0 ? ' low' : ' high'); }, got = function(v){ return Array.isArray(v) ? pc(v[0], 0).replace('%', '') + ' to ' + sg(v[1]) : sg(v); };
    d.table('farms', { caption: 'The method against real farms', cols: [{ head: 'Farm', left: true, wrap: true }, { head: 'Turbines and years', left: true, wrap: true }, { head: 'Wind used', left: true, wrap: true }, { head: 'Result', left: true }], rows: C.farms.map(function(q){ return [q.name + (ref[q.k] || ''), q.of, q.wind, got(q.got)]; }), note: 'Losses beside wakes were 13% at the Australian farms. At La Haute Borne nothing was taken off, as its meters are at the turbines.' });
    if(!w.law){ d.p('Wakes are easiest to measure at sea. {tab:wakes} sets both methods beside three farms there, with a turbulence of 6%.');
      var wr = { hornsrev: 'hr', anholt: 'an', hkn: 'hk' }; d.table('wakes', { caption: 'Energy lost to wakes, three farms at sea', cols: [{ head: 'Farm', left: true, wrap: true }, { head: 'Turbines' }, { head: 'Published' }, { head: 'Main\nmethod' }, { head: 'TurbOPark' }], rows: C.wakes.map(function(q){ return [q.name + ' {ref:' + wr[q.k] + '}', String(q.n), pc(q.real), pc(q.main), pc(q.up)]; }) }); d.p('The main method comes within 3 points of each, low at two and high at one. TurbOPark is above all three, as an upper figure should be.'); }

    /* 7. Limits */
    d.section('What It Cannot Do'); d.p('The report holds for comparing layouts early on. These are its limits.');
    d.bullets([
      'It is not a study for a lender. That needs a wind mast on the site, near hub height, for a year or more, and an independent engineer.',
      !test && 'It does not see hills in the wind. The wind is taken as the same all over the land, though ridges speed it up and valleys shelter it.',
      !test && 'It does not know single years. An average year stands for all of them, and a poor year can fall well short of it.',
      x.ground && x.ground !== 'flat' && x.ground !== 'survey' && 'The ground levels are not a survey. A crane pad covers about two squares of the height map, so its cut and fill is rough.',
      !test && 'It does not check noise, moving shadows, birds, aircraft or radar. The distance to homes is its only measure for them.',
      !test && (x.neighbours ? 'It counts the wakes of the neighbouring turbines that are drawn, and no farm that may be built later.' : 'It counts no neighbouring farm. Turbines upwind of the land would take some of this energy.'),
      'It leaves out the slowing of the wind in front of a farm, which newer studies count.',
      x.money && 'It promises no profit. With energy at US$' + R.group(x.money.price, x.money.price % 1 ? 2 : 0) + ' a MWh over ' + many(x.money.life, 'year') + ', the net present cost runs from ' + usd(x.money.lo) + ' to ' + usd(x.money.hi) + (ok ? ' as the energy moves by ' + pc(x.s, 0) + ' either way' : ' over the rough range of the energy') + '.' ]);
    d.p('The figures here are those of the design as it stood when the report was made. The drawings ' + x.ga + ' and ' + x.ga.replace(/GA/, 'CV') + ' come from the same design.');
    function usd(v){ return R.money(Math.abs(v) < 1e6 ? Math.round(v / 1000) * 1000 : v, 'US$'); }
  }

  global.ToolReport.define('wind-farm-optimiser/builder#energy-yield-report', {
    name: 'Wind Farm Site Optimiser', advice: 'engineering, investment or financing',
    basis: 'The figures follow from the design as it was drawn in the tool, from the data named in section 1 and from the simplified model described in sections 2 to 4.',
    disclaimer: 'This is a concept on open data. It is not an energy yield assessment for a lender, a buyer of the energy or a permit, and it is not a substitute for wind measured on the site or for the judgement of a qualified engineer.', write: write });
})(window);
