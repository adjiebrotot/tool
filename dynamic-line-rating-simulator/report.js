/* Dynamic Line Rating Simulator: its Download Report. Loaded on the click, after ../report/compose.js.

   The words, tables and figures of one rated line, for the sections of _ref/report-plan.md.
   facts() works everything out once from the result on screen, in plain numbers; write() says it.
   A rating here is a phase's, in A. An hour is one row of weather: a file read every ten minutes
   has readings, not hours, and is told so. */
(function(global){
  'use strict';
  var NAME = { ieee: 'IEEE 738', cigre: 'CIGRE TB 601' };
  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  var DAY = 86400000;
  function two(n){ return (n < 10 ? '0' : '') + n; }

  /* ── The run, in plain numbers ── */
  function facts(input, R){
    var r = input.r, p = r.p, n = r.n, main = p.methods[0], x = { r: r, p: p, n: n, main: main, other: p.methods[1] || null, both: p.methods.length > 1, csv: input.csv, rows: input.rows };
    var DLR = global.DLR, i;

    // The line's clock.
    x.t = r.hours.map(function(h){ return new Date(h.t + p.clock.shift(h.t)); });
    x.zone = p.clock.zone ? p.clock.zone.replace(/_/g, ' ') + ' time' : p.clock.label;
    var a = x.t[0], b = x.t[n - 1], y = a.getUTCFullYear(), sameYear = y === b.getUTCFullYear(), sameMonth = sameYear && a.getUTCMonth() === b.getUTCMonth();
    x.dayNo = x.t.map(function(t){ return Math.floor(t.getTime() / DAY); });
    x.days = x.dayNo.filter(function(d, k){ return !k || d !== x.dayNo[k - 1]; });
    x.date = function(t, year){ return t.getUTCDate() + ' ' + MONTHS[t.getUTCMonth()] + (year ? ' ' + t.getUTCFullYear() : ''); };
    x.on = function(k){ return x.date(x.t[k], !sameYear); };
    x.at = function(k){ return x.on(k) + ' at ' + two(x.t[k].getUTCHours()) + ':' + two(x.t[k].getUTCMinutes()); };
    x.when = function(k){ return x.oneDay ? 'at ' + x.at(k).split(' at ')[1] : 'on ' + x.at(k); };                        // on a single day, the hour alone
    x.dayName = function(d){ return x.date(new Date(d * DAY), !sameYear); };
    x.months = {}; x.t.forEach(function(t){ x.months[t.getUTCFullYear() * 12 + t.getUTCMonth()] = 1; }); x.months = Object.keys(x.months).length;
    x.year = sameYear && a.getUTCMonth() === 0 && a.getUTCDate() === 1 && b.getUTCMonth() === 11 && b.getUTCDate() === 31;
    x.oneDay = x.days.length === 1;
    x.period = x.year ? String(y) : x.oneDay ? x.date(a, true) : (sameMonth ? a.getUTCDate() : x.date(a, !sameYear)) + ' to ' + x.date(b, true);
    x.within = x.year ? 'in ' + y : x.oneDay ? 'on ' + x.period : 'from ' + x.period;
    x.span = x.year ? 'year' : x.oneDay ? 'day' : 'period';

    // What one row of weather is.
    var gaps = [];
    for(i = 1; i < n; i++) gaps.push(r.hours[i].t - r.hours[i - 1].t);
    var sorted = gaps.slice().sort(function(q, w){ return q - w; }), step = sorted.length ? sorted[sorted.length >> 1] : 3600000;
    x.hourly = !x.csv || (step === 3600000 && (!sorted.length || sorted[0] >= 3600000));
    x.step = step; x.even = !sorted.length || sorted[0] === sorted[sorted.length - 1];
    x.one = x.hourly ? 'hour' : 'reading'; x.many = x.hourly ? 'hours' : 'readings';
    x.of = function(k){ return R.count(k).replace(/^\d+$/, R.group(k)) + ' ' + (k === 1 ? x.one : x.many); };        // "12 hours", "one hour"
    x.share = function(k, m){                                                                                          // never rounds a few hours away
      var s = 100 * k / (m || n), d = 0, t = s.toFixed(0);
      while(d < 2 && ((+t === 100 && s < 100) || (+t === 0 && s > 0))) t = s.toFixed(++d);
      return t + '%';
    };
    x.set = function(f){ var out = []; for(var k = 0; k < n; k++) if(f(k)) out.push(k); return out; };
    // When hour k shares its value (to the rounding shown) with others: the others by name if they are few,
    // else how many there are. k is the first of them wherever an extreme was picked.
    x.tie = function(f, k, tol){
      var s = x.set(function(j){ return Math.abs(f(j) - f(k)) < tol; });
      if(s.length < 2) return '';
      if(s.length <= 4) return ' (and also ' + R.list(s.filter(function(j){ return j !== k; }).map(x.when)) + ')';
      return ' (' + (s[0] === k ? 'the first' : 'one') + ' of ' + R.group(s.length) + ' ' + x.many + ' at that level)';
    };
    x.mean = function(f, idx){ var s = 0, c = 0; (idx || x.t.map(function(_, k){ return k; })).forEach(function(k){ var v = f(k); if(v != null && isFinite(v)){ s += v; c++; } }); return c ? s / c : NaN; };

    // The weather at the line.
    x.V = function(k){ return Math.max(0, r.hours[k].V * p.windFactor); };
    x.Ta = function(k){ return r.hours[k].Ta; };
    x.angle = function(k){ return r.m[main].raw.angle[k]; };
    x.airMean = x.mean(x.Ta); x.windMean = x.mean(x.V);
    x.noDir = x.set(function(k){ return r.hours[k].dir == null || !isFinite(r.hours[k].dir); }).length;

    x.noDirWind = x.set(function(k){ return (r.hours[k].dir == null || !isFinite(r.hours[k].dir)) && x.V(k) >= 0.005; }).length;

    // The ratings, for each standard.
    x.m = {};
    p.methods.forEach(function(m){
      var o = r.m[m], d = o.dyn, q = { dyn: d, stat: o.stat, below: o.below, min: o.min, minAt: o.minAt, p5: o.p5, p50: o.p50, p95: DLR.percentile(d, 95), qs: o.raw.qs };
      q.max = d[0]; q.maxAt = 0;
      for(var k = 1; k < n; k++) if(d[k] > q.max){ q.max = d[k]; q.maxAt = k; }
      q.mean = x.mean(function(j){ return d[j]; });
      q.zeros = x.set(function(j){ return d[j] < 0.5; });
      if(o.temp){ q.temp = o.temp; q.hot = o.hot; q.hotAt = o.hotAt; q.over = o.over; q.head = o.head; q.headAt = o.headAt; }
      x.m[m] = q;
    });
    x.a = x.m[main]; x.b = x.other ? x.m[x.other] : null;
    x.rate = function(k){ return x.a.dyn[k]; };
    x.flat = x.a.max - x.a.min < 0.5;
    // A level rating is not proof of a level weather: every hour can stand at 0 A in weather that changes.
    var held = function(f, tol){ for(var k = 1; k < n; k++) if(Math.abs(f(k) - f(0)) > tol) return false; return true; };
    x.same = held(x.Ta, 0.05) && held(x.V, 0.005) && held(x.angle, 0.5) && held(function(k){ return r.m[main].raw.qs[k]; }, 0.05);
    x.under = x.set(function(k){ return x.a.dyn[k] < x.a.stat; });

    // The load, a phase's.
    x.loaded = !!x.a.temp;
    x.L = function(k){ return p.loadMode === 'constant' ? p.load : p.loadMode === 'file' ? r.hours[k].I || 0 : 0; };
    if(x.loaded){
      x.fixed = p.loadMode === 'constant';
      x.Lmin = Infinity; x.Lmax = -Infinity;
      for(i = 0; i < n; i++) if(x.fixed || r.hours[i].I != null){ x.Lmin = Math.min(x.Lmin, x.L(i)); x.Lmax = Math.max(x.Lmax, x.L(i)); }
      if(x.Lmax < x.Lmin) x.Lmin = x.Lmax = 0;
      if(x.Lmax - x.Lmin < 0.5) x.steadyL = true;
      x.temp = function(k){ return x.a.temp[k]; }; x.room = function(k){ return x.a.dyn[k] - x.L(k); };
      x.level = held(x.room, 0.5);
      x.overAt = x.set(function(k){ return x.a.temp[k] > p.Tmax + 0.05; });
      x.past = x.set(function(k){ return x.a.dyn[k] < x.L(k); });
    }

    // The sun: which hours had none measured.
    x.sunless = p.solar === 'measured' ? r.fallback : 0;
    x.skySun = p.solar === 'clear' || x.sunless > 0;

    // The line itself.
    var DL = DLR.distanceKm(p.start, p.finish), full = input.names, cut = { start: full.start.split(',')[0].trim(), finish: full.finish.split(',')[0].trim() };
    if(cut.start === cut.finish) cut = full;
    x.coord = function(e, d){ return Math.abs(e.lat).toFixed(d) + '° ' + (e.lat < 0 ? 'S' : 'N') + ', ' + Math.abs(e.lon).toFixed(d) + '° ' + (e.lon < 0 ? 'W' : 'E'); };
    x.end = { start: cut.start || x.coord(p.start, 3), finish: cut.finish || x.coord(p.finish, 3) };
    x.full = { start: full.start, finish: full.finish };
    x.km = DL >= 99.95 ? R.group(DL) + ' km' : DL >= 0.95 ? DL.toFixed(1) + ' km' : R.group(Math.round(DL * 100) * 10) + ' m';
    x.route = x.end.start + ' to ' + x.end.finish;
    x.tag = p.cond.id === 'custom' ? 'custom' : p.cond.name.replace(/\s*\(.*$/, '');
    x.strung = (p.bundle === 1 ? 'one ' : R.count(p.bundle) + ' ') + x.tag + ' conductor' + (p.bundle === 1 ? '' : 's') + ' a phase';
    return x;
  }

  /* ── Words ── */
  function words(x, R){
    var w = {};
    w.A = function(v){ return R.group(Math.round(v)) + ' A'; };                          // as the tables have it
    // As a summary says it, to the nearest 10 A, so that a load, a rating and the gap between them still add up.
    w.ab = function(v){ var a = Math.round(v), q = Math.abs(a) >= 1e4 ? 100 : Math.abs(a) >= 100 ? 10 : 1, z = Math.round(v / q) * q; return (z === a ? '' : 'about ') + R.group(z) + ' A'; };
    w.abC = function(v){ return 'about ' + R.group(Math.round(v)) + ' °C'; };
    w.C = function(v){ return R.group(v, 1) + ' °C'; };
    w.plain = function(v){ return String(v).replace('-', '−'); };                         // an input, as it was typed
    // How one rating stands to another: "2.1 times the static rating", "46% above the static rating".
    w.to = function(v, ref, name){
      var q = v / ref;
      if(q >= 1.95) return q < 2.05 ? 'about twice ' + name : q.toFixed(1) + ' times ' + name;
      if(Math.abs(q - 1) < 0.005) return (Math.round(v) === Math.round(ref) ? '' : 'about ') + 'level with ' + name;
      return Math.round(100 * Math.abs(q - 1)) + '% ' + (q > 1 ? 'above ' : 'below ') + name;
    };
    w.gap = function(v, ref){ var g = Math.round(100 * (v / ref - 1)); return g === 0 ? 'the same to within 1%' : Math.abs(g) + '% ' + (g > 0 ? 'higher' : 'lower'); };
    w.level = function(v, ref){ var g = w.gap(v, ref); return /^the same/.test(g) ? 'at the same level' : g; };
    w.wind = function(v, a, dir){
      if(v < 0.005) return 'still air';
      return 'a wind of ' + (v < 0.95 ? v.toFixed(2).replace(/0$/, '') : v.toFixed(1)) + ' m/s' + (!dir ? '' : a >= 80 ? ' across the line' : a <= 10 ? ' almost along the line' : ' at ' + Math.round(a) + '° to the line');
    };
    w.weather = function(k){ return x.V(k) < 0.005 ? 'still air at ' + R.group(x.Ta(k)) + ' °C' : R.group(x.Ta(k)) + ' °C air and ' + w.wind(x.V(k), x.angle(k), x.r.hours[k].dir != null); };
    var s = x.p.stat;
    w.fixed = w.plain(s.Ta) + ' °C air, ' + (s.V ? 'a wind of ' + w.plain(s.V) + ' m/s ' + (s.angle === 90 ? 'across the line' : s.angle === 0 ? 'along the line' : 'at ' + w.plain(s.angle) + '° to the line') : 'no wind') + ' and ' + (s.S ? R.group(s.S) + ' W/m² of sun' : 'no sun');
    // Where in the day and the year a set of hours falls, when it is narrow enough to say.
    w.where = function(idx){
      if(idx.length < 3) return '';
      var hr = idx.map(function(k){ return x.t[k].getUTCHours(); }), lo = Math.min.apply(null, hr), hi = Math.max.apply(null, hr), out = [];
      if(!x.oneDay || hi > lo) if(hi - lo <= 11) out.push(lo === hi ? 'in the hour from ' + two(lo) + ':00' : 'between ' + two(lo) + ':00 and ' + two((hi + 1) % 24) + ':00');
      if(x.days.length > 62){
        var mon = {}; idx.forEach(function(k){ mon[x.t[k].getUTCFullYear() * 12 + x.t[k].getUTCMonth()] = 1; });
        var ms = Object.keys(mon).map(Number).sort(function(a, b){ return a - b; });
        if(ms.length <= 4 && ms.length < x.months) out.push('in ' + R.list(ms.map(function(q){ return MONTHS[q % 12]; })));
      }
      return out.join(', ');
    };
    return w;
  }

  /* ── 1. Executive Summary ── */
  function summary(d, x, w, R){
    var a = x.a, b = x.b, p = x.p, S = 'the static rating', hasS = a.stat >= 0.5;
    var each = x.n === 1 ? 'in that weather' : 'in each of the ' + (x.csv ? '' : x.year ? 'year’s ' : x.oneDay ? 'day’s ' : '') + R.group(x.n) + ' ' + x.many + (x.csv ? ' in its weather file' : x.r.gaps ? ' that have weather' : x.year || x.oneDay ? '' : ' of the period');
    d.p('The ' + x.km + ' line from ' + x.end.start + ' to ' + x.end.finish + ' has a static rating of ' + w.A(a.stat) + (hasS ? ': the current that would bring its conductor to ' + p.Tmax + ' °C in one fixed weather, ' + w.fixed + '.' : '. In the fixed weather it is worked out for, ' + w.fixed + ', the air and the sun alone bring the conductor to its ' + p.Tmax + ' °C maximum or past it.'),
      x.n === 1 ? 'On ' + x.period + ' at ' + x.at(0).split(' at ')[1] + ' it stood in ' + w.weather(0) + '.' : R.cap(x.within) + ', the air at the line averaged ' + R.group(x.airMean) + ' °C and ' + (x.windMean < 0.005 ? 'there was no wind.' : 'the wind ' + (x.windMean < 0.05 ? 'less than 0.1' : x.windMean.toFixed(1)) + ' m/s.'),
      'This study asks how much current the line could have carried ' + each + (x.loaded ? ', and how hot its conductor would have run under ' + (x.steadyL ? 'a load of ' + w.A(x.Lmax) : 'the load in the file, which moves between ' + w.A(x.Lmin) + ' and ' + w.A(x.Lmax)) : '') + '.');

    // The answer.
    var firm = 'A limit met in 95% of ' + x.many + ', called the firm rating here, ';
    if(!hasS){
      var z = a.zeros.length;
      d.p(z === x.n ? 'The real weather allowed no more: the rating was 0 A in every ' + x.one + '.' :
          (z ? 'The real weather let the line carry some current in ' + x.share(x.n - z) + ' of ' + x.many : 'The real weather let the line carry some current in every ' + x.one) + (x.n > 1 && a.p50 >= 0.5 ? ', and ' + w.ab(a.p50) + ' or more in half of all ' + x.many : '') + '.',
        z && z < x.n && 'In the other ' + x.of(z) + ' the rating was 0 A' + (a.p5 < 0.5 ? ', which is more than 5% of the time, so no current above zero can be called firm.' : '.'),
        x.n > 1 && a.p5 >= 0.5 && firm + 'is ' + w.ab(a.p5) + '.');
    } else if(x.n === 1) d.p('It could have carried ' + w.ab(a.min) + ', ' + w.to(a.min, a.stat, S) + '.');
    else if(x.flat) d.p(a.min < 0.5 ? 'The weather allowed no current at all: the rating was 0 A in every ' + x.one + '.' : (x.same ? 'The weather was the same in every ' + x.one + ', and the' : 'The') + ' line could carry ' + w.A(a.min) + ' in ' + (x.same ? 'each' : 'every ' + x.one) + ', ' + w.to(a.min, a.stat, S) + '.');
    else {
      var k = a.below, up = x.n - k;
      d.p(k === 0 ? 'In every ' + x.one + ' the weather allowed the static rating or more.' : up === 0 ? 'In no ' + x.one + ' did the weather allow as much as the static rating.' :
          k < 0.1 * x.n ? 'In all but ' + x.of(k) + (x.year ? ' of the year' : '') + ', the weather allowed the static rating or more.' : up >= 0.5 * x.n ? 'The weather allowed the static rating or more in ' + x.share(up) + ' of ' + x.many + '.' : 'The weather allowed the static rating in only ' + x.share(up) + ' of ' + x.many + '.',
        'In half of ' + (k === 0 ? 'them' : 'all ' + x.many) + ' the line could carry ' + w.ab(a.p50) + ' or more, ' + w.to(a.p50, a.stat, S) + '.',
        a.p5 < 0.5 ? 'In ' + x.of(a.zeros.length) + ', though, the rating was 0 A, so no current above zero can be called firm.' :
          w.ab(a.p50) === w.ab(a.p5) ? firm + 'is no lower.' : a.p50 / a.p5 < 1.03 ? firm + 'is almost as high, at ' + w.ab(a.p5) + '.' : firm + 'is lower, at ' + w.ab(a.p5) + ', ' + w.to(a.p5, a.stat, S) + '.');
    }

    // The exceptions: the weakest hour.
    if(x.n > 1 && !x.flat && a.min >= 0.5){
      var low = a.min < a.stat && a.below < x.n;
      d.p(low ? (a.below === 1 ? 'In the one other ' + x.one + ', the static rating allowed more than the line could carry. That was' : 'In the other ' + x.of(a.below) + ' the static rating allowed more than the line could carry. The weakest came') + ' ' + x.when(a.minAt) + x.tie(x.rate, a.minAt, 0.5) + ', with ' + w.weather(a.minAt) + ', when the line could carry ' + w.ab(a.min) + '.' :
        'The weakest ' + x.one + ' came ' + x.when(a.minAt) + x.tie(x.rate, a.minAt, 0.5) + ', with ' + w.weather(a.minAt) + '. ' + (hasS && a.min >= a.stat ? 'Even then the line could carry ' : 'The line could then carry ') + w.ab(a.min) + (hasS ? ', ' + w.to(a.min, a.stat, S) : '') + '.');
    }

    // The load.
    if(x.loaded){
      var o = a.over, who = x.steadyL ? 'Under the load of ' + w.A(x.Lmax) + (hasS && x.Lmax >= 0.5 ? ', ' + w.to(x.Lmax, a.stat, S) + ',' : '') : 'Under the load in the file';
      d.p(who + ' the conductor ' + (o === 0 ? 'would have stayed within its ' + p.Tmax + ' °C maximum ' + (x.n === 1 ? 'then' : 'throughout') : o === x.n ? 'would have been over its ' + p.Tmax + ' °C maximum in every ' + x.one : o < 0.1 * x.n ? 'would have stayed within its ' + p.Tmax + ' °C maximum in all but ' + x.of(o) : 'would have been over its ' + p.Tmax + ' °C maximum in ' + x.share(o) + ' of ' + x.many) + '.',
        x.n === 1 ? 'It would have been at ' + w.abC(a.hot) + '.' : a.hot - minOf(a.temp) < 0.5 ? 'It would have been at ' + w.abC(a.hot) + ' all along.' : 'It would have been hottest ' + x.when(a.hotAt) + x.tie(x.temp, a.hotAt, 0.05) + ', at ' + w.abC(a.hot) + '.',
        x.n > 1 && Math.round(Math.abs(a.head)) >= 1 && (x.level ? 'In every ' + x.one + ' the ' + (a.head < 0 ? 'load was ' + w.ab(-a.head) + ' more than the weather allowed.' : 'weather allowed ' + w.ab(a.head) + ' more than the load.') : a.headAt === a.hotAt ? 'At that moment the ' + (a.head < 0 ? 'load was ' + w.ab(-a.head) + ' more than the weather allowed.' : 'weather still allowed ' + w.ab(a.head) + ' more than the load.') : a.head < 0 ? 'At the worst moment, ' + x.when(a.headAt) + x.tie(x.room, a.headAt, 0.5) + ', the load was ' + w.ab(-a.head) + ' more than the weather allowed.' : 'At the tightest moment, ' + x.when(a.headAt) + x.tie(x.room, a.headAt, 0.5) + ', the weather still allowed ' + w.ab(a.head) + ' more than the load.'));
    }

    // The second standard, then how to read it.
    var g5 = b && sign(b.p5 / a.p5 - 1, 1), g50 = b && sign(b.p50 / a.p50 - 1, 1);
    if(b) d.p('The figures so far follow ' + NAME[x.main] + '. The study also rates the line by a second standard, ' + NAME[x.other] + ', ' +
      (x.n === 1 || x.flat || a.p5 < 0.5 || b.p5 < 0.5 ? (a.p50 >= 0.5 && b.p50 >= 0.5 ? 'which puts the rating' + (x.n > 1 && !x.flat ? ' met in half of the ' + x.many : '') + ' ' + w.level(b.p50, a.p50) + '.' : 'which finds the rating at 0 A in ' + (b.zeros.length === x.n ? 'every ' + x.one : x.of(b.zeros.length)) + '.')
        : w.gap(b.p5, a.p5) === w.gap(b.p50, a.p50) || g5 === g50 ? 'which puts the firm rating and the rating met in half of the ' + x.many + ' both ' + (w.gap(b.p5, a.p5) === w.gap(b.p50, a.p50) ? w.level(b.p5, a.p5) : g5.slice(1) + (g5.charAt(0) === '+' ? ' higher' : ' lower')) + '.' : 'which puts the firm rating ' + w.level(b.p5, a.p5) + ' and the rating met in half of the ' + x.many + ' ' + w.level(b.p50, a.p50) + '.'));
    d.p((x.csv ? 'All of this rests on the weather in one file, taken to hold along the whole line' : 'All of this rests on NASA POWER’s weather for the middle of the line, an average over a cell about 50 km across') + (p.windFactor !== 1 ? ', with its wind multiplied by ' + w.plain(p.windFactor) : '') + '.',
      'A real line is limited by its weakest span, where trees, a hill or a turn in the route can leave the conductor less wind than the study gives it.',
      'The ratings are for the conductor’s heat alone, and sag, substation equipment or the network can set a lower limit. {sec:Assumptions} lists what the study assumes, and {sec:Results} gives the ratings in full.');
  }
  function minOf(a){ var m = a[0]; for(var i = 1; i < a.length; i++) if(a[i] < m) m = a[i]; return m; }

  /* ── 2. Methodology ── */
  // The wind (m/s) past which CIGRE TB 601 changes its fit: a Reynolds number of 2,650 at the limit and the run's mean air.
  function turn(x){
    var Tf = (x.p.Tmax + x.airMean) / 2, mu = (17.239 + 4.635e-2 * Tf - 2.03e-5 * Tf * Tf) * 1e-6, g = (1.293 - 1.525e-4 * x.r.elev + 6.379e-9 * x.r.elev * x.r.elev) / (1 + 0.00367 * Tf);
    return 2650 * mu / g / (x.p.cond.D / 1000);
  }
  function method(d, x, w, R){
    var p = x.p, c = p.cond, has = function(m){ return p.methods.indexOf(m) >= 0; }, rough = c.d / (2 * (c.D - c.d)) > 0.05, sky = x.skySun;
    d.p('This section sets out how each ' + x.one + '’s rating is worked out from its weather, by ' + (x.both ? 'both standards the study uses, IEEE 738 {ref:ieee} and CIGRE TB 601 {ref:cigre}' : (x.main === 'ieee' ? 'IEEE Standard 738 {ref:ieee}' : 'CIGRE Technical Brochure 601 {ref:cigre}')) + '.');
    d.h('The heat balance');
    d.p('The current an overhead conductor may carry is limited by the temperature it may reach. A warm conductor sheds heat to the air by convection and to its surroundings by radiation. It gains heat from the sun and from its own current. The thermal rating is the current at which gains and losses are equal with the conductor at its maximum temperature:');
    d.math(p.bundle > 1 ? 'rating_n' : 'rating');
    d.where([['I', 'rating of a phase, A'], p.bundle > 1 && ['n', 'conductors in a phase, which share its current evenly'], ['qc', 'heat shed by convection, W a metre of conductor'], ['qr', 'heat shed by radiation, W a metre'], ['qs', 'heat gained from the sun, W a metre'], ['R', 'resistance of the conductor to alternating current, Ω a metre, at its maximum temperature'], ['Tmax', 'maximum temperature of the conductor, °C']]);
    if(x.a.zeros.length || x.a.stat < 0.5) d.p('When the air and the sun alone are enough to bring the conductor to its maximum temperature, there is no room for any current and the rating is 0 A.');

    d.h('How the weather enters');
    d.p('Wind does most to change a rating from one ' + x.one + ' to the next. It cools the conductor by forced convection, which grows with its speed and is strongest when it blows across the line.', x.both ? 'IEEE 738 takes this heat as:' : NAME[x.main] + ' takes this heat as:');
    if(has('ieee')){ d.math('conv_ieee'); d.math('angle_ieee'); }
    if(x.both) d.p('CIGRE TB 601 takes it as:');
    if(has('cigre')){ d.math('conv_cigre'); d.math('angle_cigre'); }
    d.where([['lam', 'thermal conductivity of the air near the conductor'], ['Ta', 'air temperature, °C'], ['Re', 'Reynolds number of the wind on the conductor, which grows with wind speed and diameter and falls with height above sea level'], ['K', 'effect of the wind’s direction'], ['phi', 'angle between the wind and the line, from 0° along it to 90° across it'],
      has('cigre') && ['Bm', '0.641 and 0.471 up to a Reynolds number of 2,650, about ' + turn(x).toFixed(1) + ' m/s on this conductor, and ' + (rough ? '0.048 and 0.8 above it, as for a stranded surface this rough' : '0.178 and 0.633 above it, as for a surface this smooth')]]);
    d.p('In light wind the air that rises from the warm conductor can cool it more than the wind does. This natural convection is worked out for every ' + x.one + ' as well, and the larger of the two is used.');
    d.p('Radiation depends on the temperatures of the conductor and the air' + (p.solar === 'off' ? ':' : ', and the sun’s heat on the sunlight that falls on the conductor:'));
    d.math('rad');
    if(p.solar === 'measured' && x.sunless < x.n) d.math('sun');
    var sunEq = p.solar === 'measured' && x.sunless < x.n;
    d.where([['D', 'diameter of the conductor, m'], ['sig', 'Stefan-Boltzmann constant'], ['eps', 'emissivity of the conductor’s surface'], sunEq && ['alpha', 'absorptivity of the conductor’s surface'], sunEq && ['S', 'solar irradiance on the ground, W/m²']]);
    if(sky) d.p((p.solar === 'clear' ? 'Every ' + x.one + ' takes' : x.sunless === x.n ? 'With no value for sunlight, every ' + x.one + ' takes' : 'Where an ' + x.one + ' has no value for sunlight, it takes').replace('an reading', 'a reading') + ' the sun of a cloudless sky, worked out from the time, the latitude and the direction of the line.',
      has('ieee') && 'IEEE 738 gives the direct beam for ' + (p.atmosphere === 'industrial' ? 'an industrial' : 'a clear') + ' atmosphere.', has('cigre') && 'CIGRE TB 601 adds the light scattered by the sky and reflected by the ground.');

    d.h('Static, dynamic and firm ratings');
    d.p('The static rating is this balance worked out once, for one fixed weather. The dynamic rating is the same balance worked out for the weather of every ' + x.one + '.', x.n > 1 && 'The firm rating is the current that the dynamic rating meets or beats in 95% of ' + x.many + ', the 5th percentile of all of them.');
    if(x.both) d.p('The two standards share the balance and the law of radiation, and part on forced convection. In strong wind the cooling in CIGRE TB 601 grows with the ' + (rough ? '0.8' : '0.633') + ' power of the Reynolds number on this conductor, against 0.6 in IEEE 738.' + (sky ? ' They also differ in the sun of a cloudless sky, as described above.' : ''));

    if(x.loaded){
      d.h('The temperature of the conductor');
      d.p(p.thermal === 'transient' ? 'Under a load the same heat balance is solved the other way round: the current is known and the temperature is found. The conductor takes minutes to warm and cool, so its temperature is carried through time from one ' + x.one + ' to the next:' :
        'Under a load the same heat balance is solved the other way round: the current is known and the temperature is found. Each ' + x.one + ' stands on its own, at the temperature where its current and its weather balance:');
      d.math(p.thermal === 'transient' ? 'transient' : 'steady');
      d.where([['Tc', 'temperature of the conductor, °C'], ['Ic', 'current in one conductor, A'], p.thermal === 'transient' && ['C', 'heat a metre of conductor takes to warm by one degree, J/(m·°C)'], p.thermal === 'transient' && ['t', 'time, s']]);
    }
  }

  /* ── 3. Assumptions ── */
  function assumptions(d, x, w, R){
    var r = x.r, p = x.p, c = p.cond, ie = p.methods.indexOf('ieee') >= 0, ci = p.methods.indexOf('cigre') >= 0, ang = Math.round(p.lineDeg) % 360;
    var wm = p.windFactor;
    d.p('The ratings hold under the assumptions below, which are those that bear on this line and its weather.');
    d.h('Line and weather');
    d.bullets([
      'The line runs straight from one end to the other, ' + ang + '° clockwise from north. The wind meets it at the angle between that direction and its own.',
      x.csv ? 'The weather in the file is the weather of the whole line.' : 'The weather of the whole line is NASA POWER’s at its midpoint, ' + x.coord(p.mid, 3) + ', an average over a cell about 50 km across {ref:power}. A valley, a ridge or the coast near the line can differ from it.',
      // In still air a wind direction bears on nothing.
      x.noDirWind > 0 && (x.noDir === x.n ? 'The file gives no wind direction, so the wind is taken to meet the line at 45° throughout.' : 'In the ' + x.of(x.noDir) + ' without a wind direction, the wind is taken to meet the line at 45°.'),
      'The wind on the conductor is ' + (x.csv ? 'the wind speed in the file' : 'NASA POWER’s wind at 10 m above ground') + (wm === 1 ? ', unchanged. A span behind trees or in a valley may feel much less.' : ' multiplied by ' + w.plain(wm) + '.'),
      r.gaps > 0 && 'NASA POWER has no weather for ' + x.of(r.gaps) + ' of the period, which ' + (r.gaps === 1 ? 'is' : 'are') + ' left out.',
      p.solar === 'off' ? 'The dynamic ratings count no heat from the sun, as at night.' + (p.stat.S ? ' The static rating counts the ' + R.group(p.stat.S) + ' W/m² of its own weather.' : '') :
        p.solar === 'clear' ? 'The sky is taken as cloudless every day, so the sun heats the conductor more than it would under cloud.' :
          x.sunless === x.n ? (x.csv ? 'The file' : 'NASA POWER') + ' gives no sunlight, so the sky is taken as cloudless throughout.' : x.sunless > 0 ? 'Sunlight is taken from ' + (x.csv ? 'the file' : 'NASA POWER') + '. The ' + x.of(x.sunless) + ' without a value ' + (x.sunless === 1 ? 'takes' : 'take') + ' the sun of a cloudless sky.' : 'Sunlight is taken from ' + (x.csv ? 'the file' : 'NASA POWER, clouds included') + '.',
      'Rain is not counted. It would cool the conductor and raise the rating.'
    ]);
    d.h('Conductor and ratings');
    d.bullets([
      'The rating of ' + (x.n === 1 ? 'the ' + x.one : 'each ' + x.one) + ' assumes that its weather lasts long enough for the conductor to settle. A gust or a lull of a few minutes moves the temperature less than that.',
      'The static rating uses the same weather throughout: ' + w.fixed + '. It keeps the conductor, its surface and its maximum temperature as in the dynamic rating.',
      p.bundle > 1 && 'The ' + R.count(p.bundle) + ' conductors of a phase share its current evenly and stand in the same weather.',
      p.elev == null && x.csv ? 'The air is taken at sea level, since the file gives no height.' : 'The air is taken at a height of ' + R.group(Math.round(r.elev)) + ' m above sea level' + (p.elev == null ? ', NASA POWER’s ground height at the midpoint.' : '.'),
      p.Tmax > c.THI + 10 && 'The resistance at ' + p.Tmax + ' °C is extended in a straight line from two known values, the higher of them at ' + c.THI + ' °C. The true resistance runs a little higher, and the rating a little lower.',
      'The whole cross-section of the conductor is at one temperature. Heat from magnetic losses in ' + (c.id === 'custom' ? 'a steel core, where there is one,' : 'its steel core') + ' is not counted.',
      'Only the temperature of the conductor limits the line. Sag and clearance, equipment at the substations, protection settings and the needs of the network are not assessed.'
    ]);
    if(x.loaded){
      d.h('Load');
      d.bullets([
        x.fixed ? 'The load is ' + w.A(p.load) + ' a phase in every ' + x.one + '.' : 'The load is the current in the file' + (r.noI ? ', and 0 A in the ' + x.of(r.noI) + ' without a value.' : '.'),
        p.thermal === 'transient' ? 'The weather and the load of each ' + x.one + ' hold until the next one. The conductor starts the period at the temperature its first ' + x.one + ' would settle at.' : 'The conductor reaches the settled temperature of every ' + x.one + ', however short the peak.'
      ]);
    }
  }

  /* ── 4. Input Data ── */
  function inputs(d, x, w, R){
    var r = x.r, p = x.p, c = p.cond, ie = p.methods.indexOf('ieee') >= 0, ci = p.methods.indexOf('cigre') >= 0, G = function(v, n){ return R.group(v, n); };
    var end = function(k){ return (x.full[k] ? x.full[k] + ', ' : '') + x.coord(p[k], 5); };
    d.p('The study was made with the inputs below. Times are on the line’s clock, ' + x.zone + '.');
    d.h('Line and weather');
    d.pairs([['First end', end('start')], ['Second end', end('finish')], ['Length, straight from end to end', x.km], ['Direction, clockwise from north', Math.round(p.lineDeg) % 360 + '°'],
      ['Weather', x.csv ? 'File: ' + x.csv.name : 'NASA POWER {ref:power}, hourly, at ' + x.coord(p.mid, 4)],
      ['Period', x.oneDay ? x.period : x.period === String(x.t[0].getUTCFullYear()) ? '1 January to 31 December ' + x.period : x.period],
      ['Weather rated', x.hourly ? G(x.n) + ' ' + (x.n === 1 ? 'hour' : 'hours') : G(x.n) + ' readings, ' + (x.even ? 'one every ' + (x.step < 3600000 ? G(x.step / 60000) + ' minutes' : G(x.step / 3600000, x.step % 3600000 ? 1 : 0) + ' hours') : 'at uneven intervals')],
      ['Wind multiplied by', w.plain(p.windFactor)], ['Height above sea level', G(Math.round(r.elev)) + ' m']]);
    d.h(x.loaded ? 'Conductor and load' : 'Conductor');
    d.pairs([['Type', c.id === 'custom' ? 'Custom' : c.name], ['Conductors a phase', String(p.bundle)], ['Diameter', w.plain(c.D) + ' mm'], ci && ['Diameter of an outer strand', w.plain(+c.d.toFixed(2)) + ' mm'],
      ['Resistance at ' + c.TLO + ' °C', c.RLO.toFixed(5).replace(/0$/, '') + ' Ω/km'], ['Resistance at ' + c.THI + ' °C', c.RHI.toFixed(5).replace(/0$/, '') + ' Ω/km'],
      ['Maximum temperature', w.plain(p.Tmax) + ' °C'], (p.solar !== 'off' || p.stat.S > 0) && ['Absorptivity', p.alpha.toFixed(2)], ['Emissivity', p.eps.toFixed(2)],
      x.loaded && p.thermal === 'transient' && ['Heat capacity, aluminium and steel', G(c.HEATOUT) + ' and ' + G(c.HEATCORE) + ' J/(m·°C)'],
      x.loaded && ['Load of a phase', x.fixed ? w.A(p.load) + ', constant' : 'From the file, ' + w.A(x.Lmin) + ' to ' + w.A(x.Lmax)],
      x.loaded && ['Temperature under load', p.thermal === 'transient' ? 'Carried through time (transient)' : 'Settled in each ' + x.one + ' (steady state)']]);
    d.h('Method and static rating');
    d.pairs([['Standard', x.both ? 'IEEE 738 {ref:ieee} and CIGRE TB 601 {ref:cigre}' : NAME[x.main] + ' {ref:' + x.main + '}'], ['Heat from the sun', p.solar === 'off' ? 'None' : p.solar === 'clear' || x.sunless === x.n ? 'Cloudless sky' : (x.csv ? 'Sunlight in the file' : 'NASA POWER sunlight, modelled from satellite data') + (x.sunless ? ', cloudless sky where missing' : '')],
      x.skySun && ie && ['Atmosphere, IEEE 738', p.atmosphere === 'industrial' ? 'Industrial' : 'Clear'], x.skySun && ci && ['Clearness ratio, CIGRE TB 601', w.plain(p.Ns)], x.skySun && ci && ['Reflectance of the ground, CIGRE TB 601', w.plain(p.albedo)],
      ['Static weather, air temperature', w.plain(p.stat.Ta) + ' °C'], ['Static weather, wind speed', w.plain(p.stat.V) + ' m/s'], p.stat.V > 0 && ['Static weather, angle of the wind to the line', w.plain(p.stat.angle) + '°'], ['Static weather, solar irradiance', G(p.stat.S) + ' W/m²']]);
  }

  /* ── 5. Results ── */
  function results(d, x, w, R, pics){
    var a = x.a, b = x.b, p = x.p, r = x.r, S = 'the static rating', hasS = a.stat >= 0.5, all = x.t.map(function(_, k){ return k; });
    var on = function(v){ var q = sign(v / a.stat - 1); return q === '0%' ? 'level with static' : q + ' on static'; };
    d.p('All ratings are the current of a phase' + (x.both ? ', by ' + NAME[x.main] + ' unless ' + NAME[x.other] + ' is named' : ', by ' + NAME[x.main]) + '. Times are on the line’s clock.');
    d.metrics([{ label: 'Static rating', value: w.A(a.stat), sub: b ? NAME[x.other] + ' ' + w.A(b.stat) : 'one fixed weather' },
      { label: x.n === 1 ? 'Dynamic rating' : 'Median dynamic rating', value: w.A(a.p50), sub: hasS ? on(a.p50) : 'met in half of ' + x.many },
      x.n > 1 && { label: 'Firm rating', value: w.A(a.p5), sub: hasS ? on(a.p5) : 'met in 95% of ' + x.many },
      hasS ? { label: R.cap(x.many) + ' below static', value: R.group(a.below), sub: 'of ' + R.group(x.n) + ', or ' + x.share(a.below) } : { label: R.cap(x.many) + ' at 0 A', value: R.group(a.zeros.length), sub: 'of ' + R.group(x.n) + ', or ' + x.share(a.zeros.length) }].filter(Boolean));

    /* How often each rating is met */
    if(x.n > 1){
      d.h('How often each rating is met');
      d.p('{fig:dur} puts the ratings of all ' + R.group(x.n) + ' ' + x.many + ' in order, from the highest on the left to the lowest on the right. The curve gives, for any current, the share of ' + x.many + ' that allow it.');
      d.fig('dur', pics.dur, 'Rating met or beaten, by share of ' + x.many);
      if(x.flat) d.p('The curve is a level line at ' + w.A(a.min) + (x.same ? ', since the weather is the same in every ' + x.one : '') + '.', b && b.max - b.min < 0.5 && (a.min < 0.5 || b.min < 0.5 ? a.min < 0.5 && b.min < 0.5 ? 'So is that of ' + NAME[x.other] + '.' : NAME[x.other] + ' gives ' + w.A(b.min) + '.' : NAME[x.other] + ' gives ' + w.A(b.min) + ', ' + w.gap(b.min, a.min) + '.'));
      else {
        d.p(hasS && (a.below === 0 ? 'The whole curve lies on or above the static rating of ' + w.A(a.stat) + '.' : a.below === x.n ? 'The whole curve lies below the static rating of ' + w.A(a.stat) + ': even the best ' + x.one + ', at ' + w.A(a.max) + ', falls ' + w.A(a.stat - a.max) + ' short of it.' :
            'The curve stays at or above the static rating of ' + w.A(a.stat) + ' for ' + x.share(x.n - a.below) + ' of ' + x.many + ' and falls below it in the last ' + x.of(a.below).replace(/^one (hour|reading)$/, '$1') + '.'),
          a.p95 - a.p5 > 1 && (a.p5 >= 0.5 ? 'Between the rating met in 95% of ' + x.many + ' and the one met in 5% lies a range of ' + w.A(a.p95 - a.p5) + ', from ' + w.A(a.p5) + ' to ' + w.A(a.p95) + '.' :
            'The rating met in 95% of ' + x.many + ' is 0 A, and the one met in 5% of them is ' + w.A(a.p95) + '.'),
          standards(x, w));
      }
      var row = function(name, f){ var u = f(a), v = b && f(b); return [name, R.group(Math.round(u))].concat(hasS ? [u === a.stat && name === 'Static rating' ? '100%' : Math.round(100 * u / a.stat) + '%'] : [], b ? [R.group(Math.round(v)), u >= 0.5 ? sign(v / u - 1, 1) : '–'] : []); };
      if(!x.flat){
        d.p('{tab:levels} gives the main points of the curve.');
        d.table('levels', { caption: 'Ratings and how often they are met', cols: [{ head: 'Rating of a phase', left: true }, { head: NAME[x.main] + '\n(A)' }].concat(hasS ? [{ head: 'Of the\nstatic rating' }] : [], b ? [{ head: NAME[x.other] + '\n(A)' }, { head: NAME[x.other] + '\nagainst ' + NAME[x.main] }] : []),
          rows: [row('Static rating', function(m){ return m.stat; }), row('Lowest ' + x.one, function(m){ return m.min; }), row('Met in 95% of ' + x.many + ' (firm)', function(m){ return m.p5; }), row('Met in 50% of ' + x.many + ' (median)', function(m){ return m.p50; }), row('Met in 5% of ' + x.many, function(m){ return m.p95; }), row('Highest ' + x.one, function(m){ return m.max; })] });
      }
    }

    /* Through the period */
    if(x.n > 1){
      d.h(x.oneDay ? 'The rating through the day' : 'The rating through the ' + x.span);
      var daily = !pics.hourly, lows = x.lows;
      d.p(daily ? '{fig:rating} follows the rating from day to day. Each day is shown at its lowest ' + x.one + ', since that is what limits the line.' : '{fig:rating} follows the rating ' + (x.hourly ? 'hour by hour' : 'from one reading to the next') + '.');
      d.fig('rating', pics.rating, daily ? 'Lowest rating of each day' : 'Rating ' + (x.hourly ? 'in each hour' : 'at each reading'));
      if(!x.flat){
        if(daily){
          var lo = R.argmin(lows.map(function(q){ return q.y; })), hi = R.argmax(lows.map(function(q){ return q.y; })), dip = lows.filter(function(q){ return q.y < a.stat; }).length;
          var zeroDays = lows.filter(function(q){ return q.y < 0.5; }).length;
          d.p(zeroDays > 1 ? 'On ' + zeroDays + ' of the ' + lows.length + ' days the lowest rating is 0 A. The best day is ' + x.dayName(lows[hi].x) + ', which never falls below ' + w.A(lows[hi].y) + '.' :
              'The lowest day is ' + x.dayName(lows[lo].x) + ', at ' + w.A(lows[lo].y) + ', and the best is ' + x.dayName(lows[hi].x) + ', which never falls below ' + w.A(lows[hi].y) + '.',
            daySentences(x, w, R, lows, dip));
        } else d.p('The rating is highest ' + x.when(a.maxAt) + x.tie(x.rate, a.maxAt, 0.5) + ', at ' + w.A(a.max) + ', and lowest ' + x.when(a.minAt) + x.tie(x.rate, a.minAt, 0.5) + ', at ' + w.A(a.min) + '.',
          x.loaded && !x.steadyL && !(a.head < -0.5 && !x.level) && 'The load in the file ' + (x.past.length === 0 ? 'stays under the rating throughout.' : x.past.length === x.n ? 'is above the rating throughout.' : 'is above the rating in ' + x.of(x.past.length) + '.'));
      } else d.p('It stays at ' + w.A(a.min) + ' throughout' + (hasS && a.min >= 0.5 ? ', ' + w.to(a.min, a.stat, S) : '') + '.');
    }
    if(!x.flat) byPeriod(d, x, w, R);

    /* Wind, and the weakest hours */
    if(x.n > 1 && !x.flat) windPart(d, x, w, R, pics, hasS);
    balance(d, x, w, R, pics);

    /* The conductor's temperature */
    if(x.loaded){
      var over = a.over;
      d.h('The temperature of the conductor');
      d.p('Under ' + (x.fixed ? 'the load of ' + w.A(p.load) : 'the load in the file') + ', the conductor reaches ' + (x.n === 1 ? w.C(a.hot) + '.' : w.C(a.hot) + ' at its hottest, against a maximum of ' + p.Tmax + ' °C.'));
      d.metrics([{ label: x.n === 1 ? 'Conductor' : 'Hottest conductor', value: w.C(a.hot), sub: b ? NAME[x.other] + ' ' + w.C(b.hot) : 'maximum ' + p.Tmax + ' °C' },
        { label: R.cap(x.many) + ' over the maximum', value: R.group(over), sub: b ? NAME[x.other] + ' ' + R.group(b.over) : 'of ' + R.group(x.n) + ', or ' + x.share(over) },
        { label: 'Lowest headroom', value: w.A(a.head), sub: b ? NAME[x.other] + ' ' + w.A(b.head) : 'rating less load' }]);
      if(x.n > 1){
        d.p('{fig:temp} shows ' + (pics.hourly ? 'the temperature of the conductor and of the air.' : 'the highest temperature of the conductor and of the air on each day.'));
        d.fig('temp', pics.temp, pics.hourly ? 'Temperature of the conductor' : 'Highest temperature of the conductor on each day');
        var near = x.past.filter(function(k){ return a.temp[k] <= p.Tmax + 0.05; }).length;
        var cool = minOf(a.temp), where = w.where(x.overAt);
        d.p(a.hot - cool < 0.05 ? 'The temperature is ' + w.C(a.hot) + ' throughout.' : 'The conductor is hottest ' + x.when(a.hotAt) + x.tie(x.temp, a.hotAt, 0.05) + ', at ' + w.C(a.hot) + ', ' + (Math.abs(a.hot - p.Tmax) < 0.05 ? 'which is its maximum.' : w.C(Math.abs(a.hot - p.Tmax)) + (a.hot > p.Tmax ? ' over its maximum.' : ' under its maximum.')),
          over === 0 ? (a.hot - p.Tmax > 0.005 ? 'It is never more than 0.05 °C over the maximum.' : 'It never passes the maximum.') : over === x.n ? 'It is over the maximum in every ' + x.one + '.' : 'It is over the maximum in ' + x.of(over) + ', or ' + x.share(over) + ' of the ' + R.group(x.n) + (where ? ', all ' + where : '') + '.',
          b && Math.round(10 * b.hot) !== Math.round(10 * a.hot) && 'By ' + NAME[x.other] + (a.hot - cool < 0.05 ? ' it is ' : ' the hottest ' + x.one + ' is at ') + w.C(b.hot) + (b.over === 0 && over === 0 ? '.' : ', with ' + (b.over === over ? 'the same count' : x.of(b.over)) + ' over the maximum.'));
        if(x.level) d.p('The headroom, which is the rating less the load, is ' + w.A(a.head) + ' in every ' + x.one + '.');
        else d.p(a.head < -0.5 && 'The load is above the rating in ' + (x.past.length === x.n ? 'every ' + x.one : x.of(x.past.length)) + '.',
          // Settled in each hour, a load above the rating is over the maximum, but the count starts 0.05 °C past it.
          p.thermal !== 'transient' && a.head < -0.5 && near > 0 && 'In ' + (near === 1 ? 'one' : R.group(near)) + ' of those ' + x.many + ' the conductor is no more than 0.05 °C over its maximum, which is not counted as over it.',
          'The headroom, which is the rating less the load, is lowest ' + x.when(a.headAt) + x.tie(x.room, a.headAt, 0.5) + '. The line could then carry ' + w.A(a.dyn[a.headAt]) + (Math.abs(a.head) < 0.5 ? ', the same as the load' : ', ' + w.A(Math.abs(a.head)) + (a.head < 0 ? ' less' : ' more') + ' than the load') + (x.fixed ? '' : ' of ' + w.A(x.L(a.headAt))) + '.',
          p.thermal === 'transient' && x.past.length !== over && 'The two counts differ because the temperature is carried from one ' + x.one + ' to the next, while a rating takes the weather of its own ' + x.one + ' as settled.');
      } else d.p((a.hot > p.Tmax + 0.05 ? 'That is over the maximum of ' + p.Tmax + ' °C' : 'That is within the maximum of ' + p.Tmax + ' °C') + ', and the rating is ' + w.A(Math.abs(a.head)) + (a.head < 0 ? ' less' : ' more') + ' than the load.');
    }
  }
  function sign(q, d){ var s = (100 * Math.abs(q)).toFixed(d || 0); return (+s === 0 ? '' : q > 0 ? '+' : '−') + s + '%'; }

  // Where the two standards stand to each other along the curve.
  function standards(x, w){
    var a = x.a, b = x.b;
    if(!b || a.p5 < 0.5 || b.p5 < 0.5) return b && a.p95 >= 0.5 ? NAME[x.other] + ' puts the rating met in 5% of ' + x.many + ' at ' + w.A(b.p95) + ', against ' + w.A(a.p95) + ' by ' + NAME[x.main] + '.' : '';
    var g5 = b.p5 / a.p5 - 1, g95 = b.p95 / a.p95 - 1, near = Math.abs(g5) < 0.02, far = Math.abs(g95) < 0.02;
    return near && far ? 'The two standards stay within 2% of each other at both of those points.' :
      near ? 'The two standards are within 2% of each other at the firm rating and part where the rating is high: at the one met in 5% of ' + x.many + ', ' + NAME[x.other] + ' is ' + w.gap(b.p95, a.p95) + '.' :
        NAME[x.other] + ' is ' + w.gap(b.p5, a.p5) + ' at the firm rating and ' + w.gap(b.p95, a.p95) + ' at the one met in 5% of ' + x.many + '.';
  }
  // How many days fall below the static rating and, with a steady load, below the load: each said once.
  function daySentences(x, w, R, lows, dip){
    var a = x.a, p = x.p, hasS = a.stat >= 0.5, load = x.loaded && x.fixed, q = load ? lows.filter(function(z){ return z.y < p.load; }).length : 0, L = load ? 'the load of ' + w.A(p.load) : '';
    // Where no day falls below either, the higher of the two says both.
    if(load && q === 0 && (!hasS || dip === 0)) return !hasS ? 'No day falls below ' + L + '.' : p.load > a.stat ? 'No day falls below ' + L + ', which is above the static rating.' : 'No day falls below the static rating.';
    var s = !hasS ? '' : dip === 0 ? 'No day falls below the static rating.' : a.below === x.n ? 'Every ' + x.one + ' of every day is below the static rating.' : dip === lows.length ? 'Every day falls below the static rating at some point.' :
      'The rating falls below the static rating at some point on ' + (dip === 1 ? 'one day' : R.count(dip) + ' of the ' + lows.length + ' days') + spread(lows.filter(function(z){ return z.y < a.stat; }).map(function(z){ return z.x; }), x, R) + '.';
    if(!load) return s;
    var t = q === 0 ? 'No day falls below ' + L + '.' : x.past.length === x.n ? 'Every ' + x.one + ' of every day is below ' + L + '.' : q === lows.length ? 'Every day falls below ' + L + ' at some point.' :
      (hasS && dip && dip < lows.length ? 'It' : 'The rating') + ' falls below ' + L + ' on ' + (q === 1 ? 'one day.' : R.count(q) + ' days.');
    return s + (s ? ' ' : '') + t;
  }

  // The months a set of days falls in, when they are few.
  function spread(days, x, R){
    if(days.length < 2) return '';
    var m = {}; days.forEach(function(d){ var t = new Date(d * DAY); m[t.getUTCFullYear() * 12 + t.getUTCMonth()] = 1; });
    var k = Object.keys(m).map(Number).sort(function(a, b){ return a - b; });
    return k.length <= 4 && k.length < x.months ? ', all in ' + R.list(k.map(function(q){ return MONTHS[q % 12]; })) : '';
  }

  // The table by month, or by day for two months or less.
  function byPeriod(d, x, w, R){
    var t = x.rows, rows = t.rows, hasS = x.a.stat >= 0.5, KEEP = 10;
    if(rows.length < 2) return;
    var word = t.byDay ? 'day' : 'month', long = rows.length > 16, shown = rows;
    if(long){
      shown = rows.map(function(q, i){ return [q, i]; }).sort(function(p, q){ return p[0][6] - q[0][6] || p[1] - q[1]; }).slice(0, KEEP).sort(function(p, q){ return p[1] - q[1]; }).map(function(q){ return q[0]; });
    }
    // The tool's own labels, "Jan 2025" or "5 Jan 2025", written out; the year only where the period has two.
    var twoYears = x.t[0].getUTCFullYear() !== x.t[x.n - 1].getUTCFullYear(), label = function(s, full){ return s.replace(/([A-Z][a-z]{2}) (\d{4})$/, function(_, m, y){ return twoYears && !full ? m + ' ' + y : MONTHS.filter(function(q){ return q.slice(0, 3) === m; })[0] + (twoYears ? ' ' + y : ''); }); };
    var most = Math.max.apply(null, rows.map(function(q){ return q[1]; })), whole = rows.filter(function(q){ return q[1] >= 0.85 * most; });
    d.p(long ? '{tab:by} gives the ' + R.count(KEEP) + ' days with the lowest ratings.' : '{tab:by} gives the ratings of each ' + word + '.');
    var col = [{ head: R.cap(word), left: true }, { head: R.cap(x.many) }, { head: 'Mean\nair (°C)' }, { head: 'Mean wind\n(m/s)' }, { head: 'Mean\nrating (A)' }, { head: 'Firm\nrating (A)' }, { head: 'Lowest\nrating (A)' }];
    if(hasS) col.push({ head: 'At static\nor above' });
    if(t.load) col.push({ head: 'Hottest\n(°C)' }, { head: 'Over the\nmaximum' });
    d.table('by', { caption: long ? 'The ' + R.count(KEEP) + ' days with the lowest ratings' : 'Ratings by ' + word, cols: col,
      rows: shown.map(function(q){
        var g = function(v){ return R.group(Math.round(v)); }, out = [label(q[0]), R.group(q[1]), R.group(q[2], 1), R.group(q[3], 1), g(q[4]), g(q[5]), g(q[6])];
        if(hasS) out.push(x.share(Math.round(q[7] * q[1] / 100), q[1]));
        if(t.load) out.push(R.group(q[8], 1), R.group(q[9]));
        return out;
      }), note: (long ? 'The other ' + (rows.length - KEEP) + ' days are left out. ' : '') + 'The firm rating is the one met in 95% of the ' + word + '’s ' + x.many + '.' + (t.load ? ' The last two columns are the hottest conductor and the ' + x.many + ' it is over its maximum.' : '') });
    if(!long && whole.length > 1){
      var F = whole.map(function(q){ return Math.round(q[5]); }), hi = R.argmax(F), lo = R.argmin(F), some = whole.length < rows.length ? 'Among the ' + word + 's with a full count of ' + x.many + ', the' : 'The';
      // Every month or day that shares an end is named, or counted when there are many.
      var at = function(v){ var s = whole.filter(function(q, i){ return F[i] === v; }); return (t.byDay ? 'on ' : 'in ') + (s.length > 4 ? R.count(s.length) + ' of the ' + word + 's' : R.list(s.map(function(q){ return label(q[0], true); }))); };
      if(F[hi] > F[lo]) d.p(some + ' firm rating is highest ' + at(F[hi]) + ', at ' + w.A(F[hi]) + (F[lo] === 0 ? ', and is 0 A ' + at(0) + '.' : ', and lowest ' + at(F[lo]) + ', at ' + w.A(F[lo]) + ', a difference of ' + w.A(F[hi] - F[lo]) + '.'));
    }
  }

  function windPart(d, x, w, R, pics, hasS){
    var a = x.a, dirs = x.noDir < x.n, windy = x.windMean > 0.005;
    d.h('The wind and the weakest ' + x.many);
    if(windy){
      var s = x.winds.map(function(q){ return q.y; }), lo = R.argmin(s), hi = R.argmax(s), daily = !pics.hourly;
      d.p('{fig:wind} shows the wind at the line' + (daily ? ', as the mean of each day' : '') + '.');
      d.fig('wind', pics.wind, daily ? 'Mean wind speed of each day at the line' : 'Wind speed at the line');
      if(s[hi] - s[lo] >= 0.05) d.p(daily ? 'The calmest day is ' + x.dayName(x.winds[lo].x) + ', with a mean of ' + s[lo].toFixed(1) + ' m/s, and the windiest ' + x.dayName(x.winds[hi].x) + ', with ' + s[hi].toFixed(1) + ' m/s.' :
        'It is strongest ' + x.when(hi) + ', at ' + s[hi].toFixed(1) + ' m/s, and weakest ' + x.when(lo) + ', at ' + s[lo].toFixed(1) + ' m/s.');
      else d.p('It holds at ' + s[0].toFixed(1) + ' m/s throughout.');
      // Bands of wind.
      var B = [[0, 1, 'Under 1 m/s'], [1, 2, '1 to 2 m/s'], [2, 4, '2 to 4 m/s'], [4, 6, '4 to 6 m/s'], [6, 1e9, '6 m/s and over']].map(function(q){
        var idx = x.set(function(k){ return x.V(k) >= q[0] && x.V(k) < q[1]; }); return { name: q[2], idx: idx, mean: x.mean(function(k){ return a.dyn[k]; }, idx), min: idx.length ? Math.min.apply(null, idx.map(function(k){ return a.dyn[k]; })) : 0, under: idx.filter(function(k){ return a.dyn[k] < a.stat; }).length };
      }).filter(function(q){ return q.idx.length; });
      if(B.length > 1){
        d.p('{tab:bands} sorts the ' + x.many + ' by the wind they had.');
        var part = hasS && a.below > 0 && a.below < x.n;
        d.table('bands', { caption: 'Rating by wind speed at the line', cols: [{ head: 'Wind at the line', left: true }, { head: R.cap(x.many) }, { head: 'Share of\n' + x.many }, { head: 'Mean\nrating (A)' }, { head: 'Lowest\nrating (A)' }].concat(part ? [{ head: R.cap(x.many) + '\nbelow static' }] : []),
          rows: B.map(function(q){ return [q.name, R.group(q.idx.length), x.share(q.idx.length), R.group(Math.round(q.mean)), R.group(Math.round(q.min))].concat(part ? [R.group(q.under)] : []); }) });
        var f = B[0], l = B[B.length - 1], rises = B.every(function(q, i){ return !i || q.mean > B[i - 1].mean; });
        d.p(rises ? 'The mean rating rises with every step in the wind, from ' + w.A(f.mean) + ' to ' + w.A(l.mean) + '.' : 'The mean rating is ' + w.A(f.mean) + ' in the lightest wind and ' + w.A(l.mean) + ' in the strongest.',
          part && (f.under === a.below ? (a.below === 1 ? 'The one ' + x.one + ' below the static rating falls in the lightest band.' : 'All ' + x.of(a.below) + ' below the static rating fall in the lightest band.') : f.under > 0.5 * a.below && 'Of the ' + x.of(a.below) + ' below the static rating, ' + R.group(f.under) + ' fall in the lightest band.'));
      }
    } else d.p('There is no wind in the weather studied, so every rating rests on natural convection and radiation.');
    // The weakest hours, one by one.
    if(x.n >= 10 && a.zeros.length < 5){
      var five = x.t.map(function(_, k){ return k; }).sort(function(p, q){ return a.dyn[p] - a.dyn[q] || p - q; }).slice(0, 5), sun = five.some(function(k){ return a.qs[k] > 0; });
      d.p('{tab:weak} lists the five weakest ' + x.many + ' and their weather.');
      d.table('weak', { caption: 'The five weakest ' + x.many, cols: [{ head: 'Date and time', left: true }, { head: 'Rating\n(A)' }, { head: 'Air\n(°C)' }, { head: 'Wind at\nthe line (m/s)' }].concat(dirs ? [{ head: 'Angle to\nthe line' }] : [], sun ? [{ head: 'Heat from the\nsun (W/m)' }] : []),
        rows: five.map(function(k){ return [x.date(x.t[k], true) + ', ' + two(x.t[k].getUTCHours()) + ':' + two(x.t[k].getUTCMinutes()), R.group(Math.round(a.dyn[k])), R.group(x.Ta(k), 1), x.V(k).toFixed(2)].concat(dirs ? [Math.round(x.angle(k)) + '°'] : [], sun ? [a.qs[k].toFixed(1)] : []); }) });
      var vm = Math.max.apply(null, five.map(x.V)), slow = five.every(function(k){ return x.V(k) < x.windMean; }), hot = five.every(function(k){ return x.Ta(k) > x.airMean; });
      var place = x.under.length > 5 && x.under.length < x.n ? w.where(x.under) : '';
      d.p(slow && 'All five had a wind of ' + vm.toFixed(2) + ' m/s or less, against a mean of ' + x.windMean.toFixed(1) + ' m/s' + (hot ? ', and air warmer than the mean of ' + w.C(x.airMean) : '') + '.',
        place && 'The ' + x.of(x.under.length) + ' below the static rating all fall ' + place + '.');
    } else if(a.zeros.length >= 5){
      var z = a.zeros, T = z.map(x.Ta), q = z.map(function(k){ return a.qs[k]; }), wz = w.where(z), mm = function(v){ return [Math.min.apply(null, v), Math.max.apply(null, v)]; }, TT = mm(T), QQ = mm(q);
      d.p('The rating is 0 A in ' + (z.length === x.n ? 'every ' + x.one : x.of(z.length) + (wz ? ', all ' + wz : '')) + '. The air was then between ' + R.group(TT[0], 1) + ' and ' + w.C(TT[1]) + (QQ[1] > 0 ? ', and the sun gave the conductor ' + QQ[0].toFixed(1) + ' to ' + QQ[1].toFixed(1) + ' W a metre' : '') + '.');
    }
  }

  // The heat balance of the static weather beside that of the weakest hour: what sets the two apart.
  function balance(d, x, w, R, pics){
    var a = x.a, k = a.minAt, raw = x.r.m[x.main].raw, st = raw.stat, n = x.p.bundle, hour = { qc: raw.qc[k], qr: raw.qr[k], qs: raw.qs[k] }, solo = x.n === 1 || x.flat && x.same;
    var name = solo ? (x.n === 1 ? 'This ' + x.one : 'Every ' + x.one) : (x.flat ? 'First ' : 'Weakest ') + x.one, f = function(v){ return R.group(v, 1); }, one = function(v){ return Math.round(10 * v) / 10; }, net = function(q){ return one(q.qc) + one(q.qr) - one(q.qs); };
    d.h(solo || x.flat ? 'The heat balance' : 'The weakest ' + x.one + ' against the static weather');
    if(pics.one){
      d.p('{fig:one} sets the static rating beside the rating in the weather of ' + x.at(0) + '.');
      d.fig('one', pics.one, 'Static and dynamic rating');
      d.p('The line could carry ' + w.A(a.min) + (a.stat >= 0.5 ? ', ' + w.to(a.min, a.stat, 'the static rating') : ', and its static rating is 0 A') + '.');
    }
    d.p('{tab:heat} takes both ratings apart' + (x.flat && !solo ? ', the dynamic one in the weather of the first ' + x.one : '') + '. ' + (n > 1 ? 'The heat is that of one conductor, and the rating that of the ' + R.count(n) + ' in a phase.' : 'The heat is that of the conductor at its maximum temperature.'));
    var row = function(t, p, q){ return [t, f(p), f(q)]; };
    d.table('heat', { caption: 'Heat of the conductor at ' + x.p.Tmax + ' °C, by ' + NAME[x.main], cols: [{ head: 'W a metre', left: true }, { head: 'Static\nweather' }, { head: name }],
      rows: [row('Shed by convection', st.qc, hour.qc), row('Shed by radiation', st.qr, hour.qr), row('Gained from the sun', st.qs, hour.qs), row('Room left for the heat of the current', net(st), net(hour)), ['Rating of a phase (A)', R.group(Math.round(a.stat)), R.group(Math.round(a.min))]], total: 1,
      note: [(st.qr < -0.05 || hour.qr < -0.05) && 'Radiation is negative where the air is warmer than the maximum of the conductor, which then gains heat from its surroundings.', (net(st) < 0 || net(hour) < 0) && 'Where the room left is negative, no current can be carried.'].filter(Boolean).join(' ') });
    var gap = [['convection', hour.qc - st.qc, st.qc, hour.qc], ['radiation', hour.qr - st.qr, st.qr, hour.qr], ['the heat of the sun', hour.qs - st.qs, st.qs, hour.qs]].sort(function(p, q){ return Math.abs(q[1]) - Math.abs(p[1]); });
    d.p(Math.abs(gap[0][1]) < 0.05 ? 'The two weathers are the same, and so are the ratings.' : 'The largest difference is in ' + gap[0][0] + ', ' + f(gap[0][3]) + ' W a metre against ' + f(gap[0][2]) + ' in the static weather.');
  }

  /* ── The figures, drawn on the report's stage ── */
  function figures(x, R){
    var W = 660, H = { dur: 285, rating: 285, wind: 215, temp: 285 }, p = x.p, r = x.r, out = { hourly: x.days.length <= 14 };
    // One point a day: the lowest or highest of its hours, or their mean.
    var fold = function(f, how){
      if(out.hourly) return x.t.map(function(t, k){ return { x: t.getTime() / DAY, y: f(k) }; });
      var by = {}; x.dayNo.forEach(function(d, k){ (by[d] = by[d] || []).push(f(k)); });
      return x.days.map(function(d){ var v = by[d]; return { x: d, y: how === 'mean' ? v.reduce(function(a, b){ return a + b; }, 0) / v.length : how === 'low' ? Math.min.apply(null, v) : Math.max.apply(null, v) }; });
    };
    x.lows = fold(function(k){ return x.a.dyn[k]; }, 'low');
    x.winds = fold(x.V, 'mean');
    var x0 = x.lows[0].x, x1 = x.lows[x.lows.length - 1].x;
    R.stage(W, H, function(els){
      var css = function(v){ return getComputedStyle(document.body).getPropertyValue(v).trim(); }, ink = css('--chart-text'), grid = css('--chart-grid'), HUE = { ieee: css('--line-a'), cigre: css('--gold') };
      var line = function(label, colour, pts, o){ o = o || {}; return { label: label, data: pts, borderColor: colour, backgroundColor: colour, borderWidth: o.width || 2, borderDash: o.dash || [], pointRadius: pts.length < 3 && !o.dash ? 3 : 0, fill: false, tension: 0 }; };
      var level = function(label, colour, y, a, b, solid){ return line(label, colour, [{ x: a, y: y }, { x: b, y: y }], { width: solid ? 2 : 2.2, dash: solid ? [] : [7, 4] }); };
      var flatten = function(l){ if(l.data.length === 2) l.pointRadius = 0; return l; };
      var shoot = function(key, sets, o){
        var axis = function(title){ return { title: { display: true, text: title, color: ink, font: { size: 11 } }, ticks: { color: ink, font: { size: 11 }, maxRotation: 0 }, grid: { color: grid } }; };
        var X = Object.assign(axis(o.x), { type: 'linear', min: o.min, max: o.max }), Y = axis(o.y);
        if(o.at) X.afterBuildTicks = function(ax){ ax.ticks = o.at.map(function(q){ return { value: q[0] }; }); };
        X.ticks.autoSkip = false;
        X.ticks.callback = function(v){ var q = o.at.filter(function(z){ return z[0] === v; })[0]; return q ? q[1] : ''; };
        Y.ticks.callback = function(v){ return R.group(v, Math.abs(v % 1) > 1e-6 ? 1 : 0); };
        if(o.zero) Y.beginAtZero = true;
        Y.grace = '4%';
        var ch = new global.Chart(els[key].canvas, { type: 'line', data: { datasets: sets }, options: { responsive: true, maintainAspectRatio: false, animation: false, events: [], parsing: false, normalized: true,
          plugins: { legend: { display: false }, tooltip: { enabled: false } }, scales: { x: X, y: Y } } });
        ch.stop(); ch.resize(); ch.update('none');
        var pic = R.picture(els[key].canvas, legend(sets, els[key].canvas));
        ch.destroy();
        return pic;
      };
      var legend = function(sets, canvas){
        var SL = global.SharedLegend, k = canvas.width / canvas.clientWidth, font = '500 ' + 11 * k + 'px "DM Sans", sans-serif', mc = document.createElement('canvas').getContext('2d'), mark = SL.W * k, gap = 6 * k, pad = 16 * k, text = css('--text');
        mc.font = font;
        var items = sets.map(function(s){ return { label: s.label, swatch: SL.specOf(s) }; }), measure = function(s){ return mc.measureText(s).width; };
        return { rows: SL.layout(items, measure, canvas.width, mark, gap, pad), row: function(g, row, x, y){
          row.items.forEach(function(it){ SL.paint(g, it.swatch, x, y, k); x += mark + gap; g.font = font; g.fillStyle = text; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(it.label, x, y); x += measure(it.label) + pad; });
        } };
      };

      // One row of weather has no curve: its rating beside the static one.
      if(x.n === 1){
        var word = { color: ink, font: { size: 11 } }, bars = p.methods.map(function(m){ return { label: NAME[m], data: [x.m[m].stat, x.m[m].min], backgroundColor: HUE[m], borderColor: HUE[m], borderWidth: 0, barThickness: 46 }; });
        var bc = new global.Chart(els.wind.canvas, { type: 'bar', data: { labels: ['Static', 'Dynamic'], datasets: bars }, options: { responsive: true, maintainAspectRatio: false, animation: false, events: [], plugins: { legend: { display: false }, tooltip: { enabled: false } },
          scales: { x: { ticks: word, grid: { display: false } }, y: { beginAtZero: true, title: { display: true, text: 'Rating (A a phase)', color: ink, font: { size: 11 } }, ticks: { color: ink, font: { size: 11 }, callback: function(v){ return R.group(v); } }, grid: { color: grid } } } } });
        bc.stop(); bc.resize(); bc.update('none');
        out.one = R.picture(els.wind.canvas, legend(bars, els.wind.canvas));
        bc.destroy();
        return;
      }

      // How often each rating is met.
      var sets = p.methods.map(function(m){
        var s = Array.prototype.slice.call(x.m[m].dyn).sort(function(a, b){ return b - a; }), pts = [], every = Math.max(1, Math.floor(x.n / 1500));
        for(var k = 0; k < x.n; k += every) pts.push({ x: 100 * k / (x.n - 1), y: s[k] });
        if((x.n - 1) % every) pts.push({ x: 100, y: s[x.n - 1] });
        return flatten(line('Dynamic, ' + NAME[m], HUE[m], pts, { width: 2.6 }));
      });
      sets.push(level('Static, ' + NAME[x.main], css('--muted'), x.a.stat, 0, 100));
      if(x.loaded && x.fixed) sets.push(level('Load', css('--line-c'), p.load, 0, 100, true));
      var tens = []; for(var q = 0; q <= 100; q += 10) tens.push([q, q + '%']);
      out.dur = shoot('dur', sets, { x: 'Share of ' + x.many + ' that meet or beat it', y: 'Rating (A a phase)', min: 0, max: 100, at: tens, zero: true });

      // Through the period.
      var T = { x: 'Date (' + x.zone + ')', min: x0, max: x1, at: ticks(x, x0, x1), zero: true };
      if(x.oneDay) T.x = 'Time of day (' + x.zone + ')';
      sets = p.methods.map(function(m){ return line('Dynamic, ' + NAME[m], HUE[m], m === x.main ? x.lows : fold(function(k){ return x.m[m].dyn[k]; }, 'low'), { width: 2.2 }); });
      sets.push(level('Static, ' + NAME[x.main], css('--muted'), x.a.stat, x0, x1));
      if(x.loaded) sets.push(x.fixed ? level('Load', css('--line-c'), p.load, x0, x1, true) : line('Load' + (out.hourly ? '' : ', highest of the day'), css('--line-c'), fold(x.L, 'high')));
      out.rating = shoot('rating', sets, Object.assign({ y: (out.hourly ? 'Rating' : 'Lowest rating of the day') + ' (A a phase)' }, T));
      out.wind = shoot('wind', [line('Wind speed at the line', HUE.ieee, x.winds)], Object.assign({ y: 'Wind speed (m/s)' }, T));
      if(x.loaded){
        sets = p.methods.map(function(m){ return line('Conductor, ' + NAME[m], HUE[m], fold(function(k){ return x.m[m].temp[k]; }, 'high'), { width: 2.2 }); });
        sets.push(level('Maximum temperature', css('--negative'), p.Tmax, x0, x1), line('Air', css('--muted'), fold(x.Ta, 'high'), { width: 1.2 }));
        out.temp = shoot('temp', sets, Object.assign({}, T, { y: 'Temperature (°C)', zero: false }));
      }
    });
    return out;
  }
  // The dates or hours under a time axis: about eight of them, on round steps.
  function ticks(x, x0, x1){
    var out = [], span = x1 - x0, t;
    if(span > 62){
      var all = [], a = new Date(x0 * DAY), y = a.getUTCFullYear(), m = a.getUTCMonth();
      for(t = Date.UTC(y, m, 1) / DAY; t <= x1; t = Date.UTC(y, ++m, 1) / DAY) if(t >= x0) all.push([t, MONTHS[(m % 12 + 12) % 12].slice(0, 3)]);
      return all;
    }
    if(span <= 3){
      var h = span * 24, step = [1, 2, 3, 6, 12].filter(function(s){ return h / s <= 9; })[0] || 12;
      if(h < 1) return [x0, x1].filter(function(v, i, z){ return !i || v !== z[0]; }).map(function(v){ return [v, clock(v)]; });
      for(t = Math.ceil(x0 * 24 / step - 1e-6) * step / 24; t <= x1 + 1e-9; t += step / 24){ var v = Math.round(t * 1440) / 1440; out.push([v, Math.abs(v - Math.round(v)) < 1e-6 && !x.oneDay ? date(v) : clock(v)]); }
      return out;
    }
    var s = [1, 2, 7, 14].filter(function(q){ return span / q <= 10; })[0];
    for(t = Math.ceil(x0 - 1e-9); t <= x1; t += s) out.push([t, date(t)]);
    return out;
    function date(v){ var q = new Date(Math.round(v) * DAY); return q.getUTCDate() + ' ' + MONTHS[q.getUTCMonth()].slice(0, 3); }
    function clock(v){ var q = new Date(Math.round(v * 1440) * 60000); return two(q.getUTCHours()) + ':' + two(q.getUTCMinutes()); }
  }

  function write(d, input, R){
    var x = facts(input, R), w = words(x, R), pics = figures(x, R);
    d.cover({ title: 'Dynamic Line Rating Study', subtitle: x.route + ', ' + x.period, of: ['Line', x.km + ', ' + x.strung + ' at up to ' + w.plain(x.p.Tmax) + ' °C'] });
    d.source('ieee', 'IEEE Std 738-2012, *IEEE Standard for Calculating the Current-Temperature Relationship of Bare Overhead Conductors*, IEEE, 2013.', 'https://doi.org/10.1109/IEEESTD.2013.6692858');
    d.source('cigre', 'CIGRE Technical Brochure 601, *Guide for Thermal Rating Calculations of Overhead Lines*, CIGRE, 2014.', 'https://www.e-cigre.org/publications/detail/601-guide-for-thermal-rating-calculations-of-overhead-lines.html');
    d.source('power', 'NASA Langley Research Center, *Prediction Of Worldwide Energy Resources (POWER)*, funded through the NASA Earth Science Division. Hourly weather for ' + x.period + '.', 'https://power.larc.nasa.gov/');
    d.section('Executive Summary'); summary(d, x, w, R);
    d.section('Methodology'); method(d, x, w, R);
    d.section('Assumptions'); assumptions(d, x, w, R);
    d.section('Input Data'); inputs(d, x, w, R);
    d.section('Results'); results(d, x, w, R, pics);
  }

  global.ToolReport.define('dynamic-line-rating-simulator', { name: 'Dynamic Line Rating Simulator', advice: 'engineering', write: write,
    disclaimer: 'These are indicative results from a simplified model. They are not a substitute for a validated study tool, official market or network data, or a qualified engineer’s judgement. They are not to be used alone for any design, operating, safety, trading, investment or policy decision.' });
})(window);
