/* Capacity Expansion Planner: the page.

   cx-core.js holds the plan and the bridge to PSA.js, cx-charts.js draws the
   charts, and cx-worker.js runs the optimisation off the main thread. This
   file ties them to the page: the form, the technology list, the Run gate,
   the answer, the tables, the mini cache, Share and the exports. It follows
   the ED/UC Simulator's script.js. */
(function(){
  'use strict';
  var CX = window.CX;
  var $ = function(id){ return document.getElementById(id); };
  var EMBED = !!(window.SharedShare && window.SharedShare.embedded);
  var F = CX.fmt;
  var esc = CX.esc;

  var app = window.CXApp = {
    model: CX.load(CX.PRESETS[CX.PRESET_DEFAULT].plan),
    res: null,          // the last results, kept (dimmed) while the plan changes
    resModel: null,     // the plan they were solved for, which names their technologies
    solvedKey: null,    // what those results were solved for
    open: null,         // the technology whose card is open
    year: 0             // the decision year the typical days chart shows
  };

  /* ── The engine: a module worker, or this page when a worker cannot run ── */
  var worker = null, workerDead = false, reqId = 0, pending = {};
  var mainP = null;
  function mainEngine(){
    if(!mainP){
      mainP = import('../ed-uc-simulator/engine/psa-opt.min.js');
      mainP.catch(function(){ mainP = null; });
    }
    return mainP;
  }
  function viaMain(msg){
    return mainEngine().then(function(psa){
      if(msg.init) return { ready: true };
      return CX.solve(psa, CX.load(msg.model), msg.opts).then(function(res){ return { res: res }; });
    });
  }
  function startWorker(){
    if(worker || workerDead) return worker;
    try { worker = new Worker('cx-worker.js', { type: 'module' }); }
    catch(e){ workerDead = true; return null; }
    worker.onmessage = function(e){
      var d = e.data || {}, p = pending[d.id];
      if(!p) return;
      delete pending[d.id];
      if(d.error) p.reject(new Error(d.error)); else p.resolve(d);
    };
    // A browser that cannot run a module worker says so here: everything waiting
    // on it, and everything after, runs on the page instead.
    worker.onerror = function(ev){
      if(ev && ev.preventDefault) ev.preventDefault();
      workerDead = true;
      try { worker.terminate(); } catch(e){}
      worker = null;
      var list = pending; pending = {};
      Object.keys(list).forEach(function(k){ viaMain(list[k].msg).then(list[k].resolve, list[k].reject); });
    };
    return worker;
  }
  function call(msg){
    var w = startWorker();
    if(!w) return viaMain(msg);
    return new Promise(function(resolve, reject){
      var id = ++reqId;
      msg.id = id;
      pending[id] = { resolve: resolve, reject: reject, msg: msg };
      w.postMessage(msg);
    });
  }

  // Solved results kept (../solve-cache.js). A result read from it leaves the
  // engine unloaded, so it loads once the page is idle, ready for the next Run.
  var solves = window.SolveCache ? SolveCache.create('capacity-expansion-planner') : { get: function(){ return Promise.resolve(null); }, put: function(){} };
  var warmed = false;
  function warm(){
    if(warmed) return;
    warmed = true;
    var go = function(){ call({ init: true }).catch(function(){ warmed = false; }); };
    if(window.requestIdleCallback) requestIdleCallback(go, { timeout: 3000 }); else setTimeout(go, 1500);
  }

  /* ── The form ──
     The load profile and the sampling are the plan's own (app.model.load,
     CX.sampling): their selects show them and are never saved. */
  var FIELD = { peak: 'cxPeak', growth: 'cxGrowth', start: 'cxStart', end: 'cxEnd', step: 'cxStep',
                shed: 'cxShed', voll: 'cxVoll', carbon: 'cxCarbon', carbonGrow: 'cxCarbonGrow', netZero: 'cxNetZero', nzYear: 'cxNzYear',
                rate: 'cxRate', rateMode: 'cxRateMode', nomRate: 'cxNomRate', inflation: 'cxInflation', climate: 'cxClimate', stress: 'cxStress', time: 'cxTime', gap: 'cxGap' };
  function rawForm(){
    var o = {};
    Object.keys(FIELD).forEach(function(k){ var el = $(FIELD[k]); o[k] = el.type === 'checkbox' ? el.checked : el.value; });
    return o;
  }
  function plan(){ return CX.options(rawForm()); }
  function cur(){ var v = $('cxCur').value; return typeof v === 'string' ? v : '$'; }
  function detailed(){ return $('cxDetail').value === 'detailed'; }
  function setField(k, v){
    var el = $(FIELD[k]);
    if(!el) return;
    if(el.type === 'checkbox') el.checked = !!v; else el.value = String(v);
  }
  // Every field of the form back to the value it was written with.
  function resetForm(){
    Object.keys(FIELD).forEach(function(k){
      var el = $(FIELD[k]);
      if(el.type === 'checkbox') el.checked = el.defaultChecked;
      else if(el.tagName === 'SELECT') Array.prototype.forEach.call(el.options, function(o){ o.selected = o.defaultSelected; });
      else el.value = el.defaultValue;
    });
  }
  // A select a saved value is gone from takes its default, never a blank.
  function fixSelects(){
    Object.keys(FIELD).forEach(function(k){
      var el = $(FIELD[k]);
      if(el.tagName === 'SELECT' && el.selectedIndex < 0) Array.prototype.forEach.call(el.options, function(o){ o.selected = o.defaultSelected; });
    });
  }

  /* Kept live on every keystroke, whatever the gate says: affixes, readouts,
     which rows the choices show, the dependent tips and the notes under them. */
  // Each climate's, north or south: its months are in its name.
  var CLIMATE_TIP = {
    sum: 'four seasons, demand highest in summer, long sunny days then and short low ones in winter, and windier winters.',
    win: 'four seasons, demand highest in winter when the sun is lowest, and windier winters.',
    trop: 'a dry and a wet season, twelve hours of high sun every day, a little cloudier in the wet.'
  };
  // Where each is found, the hemisphere its months are, with a country or two.
  var CLIMATE_WHERE = {
    sum: 'Southern hemisphere, e.g. Australia, Argentina.',
    'sum-n': 'Northern hemisphere, e.g. the United States, Japan.',
    win: 'Southern hemisphere, e.g. New Zealand, South Africa.',
    'win-n': 'Northern hemisphere, e.g. the United Kingdom, France.',
    trop: 'Southern tropics, e.g. Indonesia, northern Australia.',
    'trop-n': 'Northern tropics, e.g. Thailand, India.'
  };
  function climateTip(k){ return '<strong>' + CX.CLIMATES[k].label + ':</strong> ' + CLIMATE_TIP[k.replace(/-n$/, '')] + ' ' + CLIMATE_WHERE[k]; }
  var SAMPLE_TIP = {
    day: '<strong>One typical day:</strong> each season is one day, standing for every day of it, as no profile varies from day to day. The quickest.',
    day2: '<strong>A weekday and a weekend day:</strong> each season is a weekday for five days in seven and a weekend day for the other two.',
    week: '<strong>A typical week:</strong> Monday to Sunday for each season, so storage and firm plants meet a run of days that differ.'
  };
  function setTip(id, html){ var el = $(id); if(el) el.setAttribute('data-tip', html); }
  /* Every money figure is at the first year's prices (the plan has no
     inflation) and every year is discounted back to it: these tips name it. */
  function inTen(o){ return Math.pow(1 + o.rate / 100, -10).toFixed(2); }
  function rateTip(o){
    return 'A real rate, above inflation, as every cost is at ' + o.start + ' prices. It sets the capital annuity, and ' +
      (o.rate > 0 ? 'a cost in ' + (o.start + 10) + ' counts ' + inTen(o) + ' of the same cost in ' + o.start + '.' : 'at zero every year’s cost counts the same.');
  }
  // Nominal mode: the real rate the plan runs on.
  function realRateNote(o){
    return 'The real rate is <b>' + F.rate(o.rate) + ' %/yr</b>';
  }
  // A table's money note, its explanation in a tip.
  function moneyNote(res, C, tip){
    return 'Money in ' + esc(C || 'currency units') + ' a year at ' + res.periods[0] + ' prices, before discounting. <i class="tip-icon" data-tip="' + esc(tip) + '">?</i>';
  }
  function kpiTips(o){
    setTip('npvTip', 'Every year’s cost from ' + o.start + ' to ' + o.end + ' at ' + o.start + ' prices, discounted to ' + o.start + ' and summed: capital annuities, fixed and running costs, carbon and lost load.');
    setTip('avgTip', 'One flat price per MWh from ' + o.start + ' to ' + o.end + ', at ' + o.start + ' prices, that pays the present cost. A year alone is its cost over its energy, with no discounting.');
  }
  // What sets the sampling: the load's or a farm's daily variability, or a file.
  function sampleWhy(S){
    if(S.sample === 'day') return 'Set by the profiles: none varies from day to day.';
    var who = S.sampleBy.map(function(id){
      var x = profAt(id === null ? 'load' : String(id));
      if(!x) return 'a profile';
      return esc(x.who) + '’s ' + (CX.isCustom(x.p) ? 'file' : x.kind === 'load' ? 'daily variability' : 'week of weather');
    });
    return 'Set by ' + CX.list(who) + '.';
  }
  function syncForm(){
    var o = plan(), C = cur();
    Array.prototype.forEach.call(document.querySelectorAll('.cur-prefix'), function(p){ p.textContent = C; p.hidden = !C; });
    $('cxGrowthVal').textContent = (+$('cxGrowth').value).toFixed(1) + ' %/yr';
    $('cxCarbonGrowVal').textContent = (+$('cxCarbonGrow').value).toFixed(1) + ' %/yr';
    $('cxRateVal').textContent = (+$('cxRate').value).toFixed(1) + ' %/yr';
    $('cxNomRateVal').textContent = (+$('cxNomRate').value).toFixed(1) + ' %/yr';
    $('cxInflationVal').textContent = (+$('cxInflation').value).toFixed(1) + ' %/yr';
    $('realRateRow').hidden = o.rateMode === 'nominal';
    $('nomRateRows').hidden = o.rateMode !== 'nominal';
    $('realRateNote').innerHTML = realRateNote(o);
    $('vollRow').hidden = !$('cxShed').checked;
    $('nzRow').hidden = !$('cxNetZero').checked;
    $('gapRow').hidden = !app.model.tech.some(function(e){ return e.build && e.unit > 0; });
    setTip('climateTip', climateTip(o.climate));
    var P = CX.periods(o), S = app.S = CX.sample(app.model, o);
    // Each season follows the profiles: shown in Assumptions, never chosen there.
    $('cxSample').value = S.sample;
    setTip('sampleTip', SAMPLE_TIP[S.sample]);
    setTip('rateTip', rateTip(o));
    setTip('carbonTip', 'Paid on every tonne of CO2 a plant emits, on top of its running cost: the price in ' + o.start + ', at ' + o.start + ' prices, before its growth.');
    setTip('vollTip', 'What a MWh not served costs the people who lose it, at ' + o.start + ' prices. Capacity that is used fewer hours than its cost over this is not built.');
    if(!(app.res && app.res.report && app.res.report.ok)) kpiTips(o);
    $('sampleWhy').innerHTML = sampleWhy(S);
    $('yearsNote').innerHTML = P.length === 1 ? 'One decision year, <b>' + P[0].year + '</b>.' :
      '<b>' + P.length + '</b> decision years: ' + P.map(function(p){ return p.year; }).join(', ') + (P[P.length - 1].years < o.step ? ', the last for ' + P[P.length - 1].years + (P[P.length - 1].years === 1 ? ' year' : ' years') : '') + '.';
    $('loadNote').innerHTML = 'A year of <b>' + F.gwh(S.energy * o.peak) + ' GWh</b> in ' + o.start + ', a load factor of <b>' + F.pct(100 * S.loadFactor) + '%</b>.';
    $('sampleNote').innerHTML = '<b>' + S.H + '</b> hours a decision year, <b>' + (S.H * P.length).toLocaleString('en-AU') + '</b> in all.';
    drawProfiles();
  }

  /* ── Profiles: the load's under Demand, each solar and wind farm's in its card ──
     A profile is a built-in shape (the load's 24 bars, or the climate's sun
     or wind), with daily variability to make the days of a week differ, or
     Custom, which takes its hours from a CSV or Excel file (cx-profiles.js),
     by season and day; a farm's may also be Based on location, its hours
     worked out from NASA POWER's weather there (../re-weather.js, below).
     Every editor sits in an element marked data-prof
     ('load', or a technology's id), so one set of listeners serves them all,
     and its drawings redraw in place as the plan changes (drawProfiles).
     Picking Custom shows the file buttons and changes nothing until a file
     is opened, as on the ED/UC Simulator; a file opened this visit comes
     back when Custom is picked again. Based on location waits the same way
     for a place, and a place left this visit comes back with it. */
  var customPick = {}, lastTs = {}, fileMsg = {}, locPick = {}, lastLoc = {}, locJob = {}, locInfo = {};
  function techFor(id){ return app.model.tech.filter(function(x){ return x.id === id; })[0] || null; }
  function profAt(scope){
    if(scope === 'load') return { p: app.model.load, kind: 'load', e: null, who: 'the load profile', Who: 'The load profile' };
    var e = techFor(+scope);
    return e && (e.kind === 'pv' || e.kind === 'wind') ? { p: e.prof, kind: e.kind, e: e, who: CX.nameOf(e), Who: CX.nameOf(e) } : null;
  }
  function scopeOf(el){ var c = el && el.closest && el.closest('[data-prof]'); return c ? c.getAttribute('data-prof') : null; }
  // What a profile's select shows: what was just picked, else what it runs on.
  function shownBase(scope, p){
    if(customPick[scope]) return 'custom';
    if(locPick[scope]) return 'loc';
    return CX.isCustom(p) ? 'custom' : CX.isLoc(p) ? 'loc' : '';
  }
  function showsCustom(scope, p){ return shownBase(scope, p) === 'custom'; }
  function round2(v){ return Math.round(v * 100) / 100; }
  var DAILY_TIP = {
    off: 'On, the days of a week differ: a weekday and a weekend day, or each day from Monday to Sunday. Each season is then sampled that way.',
    day2: 'Each hour is its bar × its day’s bar: 80% at 18:00 on a 90% weekend is 72%. A built-in shape has a weekend day of its own, which its bar scales.',
    week: 'Each hour is its bar × its day’s bar: 80% at 18:00 on a 90% Sunday is 72%. A built-in shape has a weekend day of its own for Saturday and Sunday.',
    genOff: 'On, seven bars set the weather of each day, Monday to Sunday, so storage meets a run of cloudy or calm days. Each season is then a week.',
    gen: 'Each hour is the climate’s × its day’s bar, then scaled to the capacity factor: a 60% day gives 60% of a clear one.',
    locOff: 'Off, each season is its mean day over the weather year. On, it is seven days in a row from that year, so storage meets the weather’s own cloudy or calm runs. Each season is then a week.',
    loc: 'Each season is the seven days in a row from the weather year whose daily output comes nearest the season’s mean and spread, scaled to the season’s mean.'
  };
  var SAMPLE_PHRASE = { day: 'one typical day', day2: 'a weekday and a weekend day', week: 'a typical week' };
  // A profile's hours, as "a typical week (168 hours) for each of its 4 seasons".
  function describe(g, climate){
    var keys = Object.keys(g.s), n = CX.CLIMATES[climate].seasons.length;
    return SAMPLE_PHRASE[g.r] + ' (' + 24 * CX.RES_DAYS[g.r] + ' hours) ' +
      (keys.length === 1 && keys[0] === '*' ? 'for every season' : keys.length === n ? 'for each of its ' + n + ' seasons' : 'for ' + CX.list(keys));
  }

  /* The drawings. One bar an hour, 10 units wide, on a baseline at y 58;
     100% is 54 units tall. The axis runs 00 to 24 under the hour
     boundaries, and the bar being dragged or pointed at (at) carries its
     hour and value above it. */
  function barsSvg(vals, at){
    var s = '<rect x="-8" y="-14" width="256" height="90" fill="transparent"/>', ticks = '';
    vals.forEach(function(v, h){
      var bh = Math.max(0.5, Math.min(v, 1.2) * 54);
      s += '<rect class="pb' + (h === at ? ' pb-on' : '') + '" x="' + (h * 10 + 1) + '" y="' + (58 - bh) + '" width="8" height="' + bh + '" rx="1.5"/>';
    });
    for(var h = 0; h <= 24; h++) ticks += 'M' + h * 10 + ' 58.5v' + (h % 3 ? 2 : 3.5);
    s += '<path class="pb-axis" d="M0 58.5H240' + ticks + '"/>';
    for(var k = 0; k <= 24; k += 3) s += '<text class="pb-t" x="' + k * 10 + '" y="70.5" text-anchor="middle">' + ('0' + k).slice(-2) + '</text>';
    if(at !== null && at !== undefined && at >= 0 && at < 24){
      var v = vals[at], cx = at * 10 + 5, top = 58 - Math.max(0.5, Math.min(v, 1.2) * 54);
      s += '<text class="pb-v" x="' + Math.max(22, Math.min(218, cx)) + '" y="' + Math.max(-4, top - 4) + '" text-anchor="middle">' + ('0' + at).slice(-2) + ':00  ' + Math.round(v * 100) + '%</text>';
    }
    return s;
  }
  // A bar a day (two, or Monday to Sunday) on the same scale, with 100% marked: a day may go above it.
  var DAY_MAX = 1.2;
  function daysSvg(vals, names, at){
    var n = vals.length, DW = 240 / n, bw = Math.min(DW - 6, 56), s = '<rect x="-8" y="-14" width="256" height="90" fill="transparent"/>';
    s += '<path class="pb-ref" d="M0 4H240"/><text class="pb-t" x="0" y="1">100%</text>';
    vals.forEach(function(v, i){
      var bh = Math.max(0.5, Math.min(v, DAY_MAX) * 54);
      s += '<rect class="pb pb-day' + (i === at ? ' pb-on' : '') + '" x="' + (i * DW + (DW - bw) / 2).toFixed(2) + '" y="' + (58 - bh).toFixed(2) + '" width="' + bw.toFixed(2) + '" height="' + bh.toFixed(2) + '" rx="2"/>';
      s += '<text class="pb-t" x="' + (i * DW + DW / 2).toFixed(2) + '" y="70.5" text-anchor="middle">' + names[i] + '</text>';
    });
    s += '<path class="pb-axis" d="M0 58.5H240"/>';
    if(at !== null && at !== undefined && at >= 0 && at < n){
      var v = vals[at], top = 58 - Math.max(0.5, Math.min(v, DAY_MAX) * 54);
      s += '<text class="pb-v" x="' + Math.max(22, Math.min(218, at * DW + DW / 2)).toFixed(2) + '" y="' + Math.max(-4, top - 4).toFixed(2) + '" text-anchor="middle">' + names[at] + '  ' + Math.round(v * 100) + '%</text>';
    }
    return s;
  }
  /* Lines of hourly values in segments, a season's days each, 240 units wide
     with a gap between, each named under it: the days of one segment alone,
     every season's name when there are more. A weekday and a weekend day are
     days apart, not one run of time, so each is a run of its own with a gap
     and the dashed rule between, as on the typical days chart; a week runs
     on unbroken. at is an hour across them all. */
  var LINE_GAP = 5, DAY_GAP = 3;
  function lineRun(x0, w, m, from){ return { x0: x0, w: w, m: m, from: from, X: function(k){ return x0 + (m > 1 ? k * w / (m - 1) : w / 2); } }; }
  function lineGeom(segs){
    var n = 0, gaps = 0, x = 0, from = 0;
    // A lone segment's weekday and weekend take the full gap; beside other seasons a narrower one keeps each season together.
    var dayGap = segs.length > 1 ? DAY_GAP : LINE_GAP, runsOf = function(g){ return g.r === 'day2' && g.vals.length === 48 ? 2 : 1; };
    segs.forEach(function(g, i){ n += g.vals.length; gaps += (i ? LINE_GAP : 0) + (runsOf(g) - 1) * dayGap; });
    var u = n ? (240 - gaps) / n : 0;
    return segs.map(function(g, i){
      var k = runsOf(g), len = g.vals.length / k, runs = [], left;
      if(i) x += LINE_GAP;
      left = x;
      for(var p = 0; p < k; p++){ if(p) x += dayGap; runs.push(lineRun(x, u * len, len, from + p * len)); x += u * len; }
      var seg = { x0: left, w: x - left, m: g.vals.length, from: from, runs: runs,
        X: function(j){ var q = runs[Math.max(0, Math.min(k - 1, Math.floor(j / len)))]; return q.X(j - (q.from - seg.from)); } };
      from += g.vals.length;
      return seg;
    });
  }
  function dayWord(r, k){ var d = Math.floor(k / 24); return r === 'week' ? CX.DAYS[d] + ' ' : r === 'day2' ? (d ? 'Weekend ' : 'Weekday ') : ''; }
  function linesSvg(segs, at){
    var top = 1, s = '<rect x="-8" y="-6" width="256" height="62" fill="transparent"/>', G = lineGeom(segs);
    segs.forEach(function(g){ g.vals.forEach(function(v){ if(v > top) top = v; }); });
    var Y = function(v){ return 42 - Math.min(Math.max(v, 0), top) / top * 40; };
    segs.forEach(function(g, i){
      var q = G[i];
      if(!q.m) return;
      q.runs.forEach(function(u, p){
        var d = '';
        for(var k = 0; k < u.m; k++) d += (k ? 'L' : 'M') + u.X(k).toFixed(1) + ' ' + Y(g.vals[u.from - q.from + k]).toFixed(1);
        s += '<path class="pl-area" d="' + d + 'L' + u.X(u.m - 1).toFixed(1) + ' 42L' + u.X(0).toFixed(1) + ' 42Z"/><path class="pl" d="' + d + '"/>';
        for(var dd = 24; dd < u.m; dd += 24) s += '<path class="pb-ref" d="M' + u.X(dd).toFixed(1) + ' 10V42"/>';
        if(p){ var prev = q.runs[p - 1]; s += '<path class="pb-ref" d="M' + ((prev.x0 + prev.w + u.x0) / 2).toFixed(1) + ' 10V42"/>'; }
      });
      if(segs.length === 1 && g.r !== 'day'){
        for(var dl = 0; dl < q.m; dl += 24) s += '<text class="pb-t" x="' + q.X(dl + 11.5).toFixed(1) + '" y="52" text-anchor="middle">' + dayWord(g.r, dl).trim() + '</text>';
      } else if(segs.length === 1){
        for(var hl = 0; hl < 24; hl += 6) s += '<text class="pb-t" x="' + q.X(hl).toFixed(1) + '" y="52" text-anchor="' + (hl ? 'middle' : 'start') + '">' + ('0' + hl).slice(-2) + ':00</text>';
      } else s += '<text class="pb-t" x="' + (q.x0 + q.w / 2).toFixed(1) + '" y="52" text-anchor="middle">' + esc(q.w < 40 ? g.name.slice(0, 3) : g.name.replace(/ season$/, '')) + '</text>';
    });
    s += '<path class="pb-axis" d="M0 42.5H240"/>';
    if(top > 1) s += '<path class="pb-ref" d="M0 ' + Y(1).toFixed(1) + 'H240"/>';
    if(at !== null && at !== undefined && at >= 0){
      for(var j = 0; j < segs.length; j++){
        var q2 = G[j], k2 = at - q2.from;
        if(k2 < 0 || k2 >= q2.m) continue;
        var ax = q2.X(k2), g2 = segs[j];
        s += '<circle class="pl-dot" cx="' + ax.toFixed(1) + '" cy="' + Y(g2.vals[k2]).toFixed(1) + '" r="2.4"/>' +
             '<text class="pb-v" x="' + Math.max(56, Math.min(184, ax)).toFixed(1) + '" y="0" text-anchor="middle">' + esc((segs.length > 1 ? g2.name + ', ' : '') + dayWord(g2.r, k2) + ('0' + k2 % 24).slice(-2) + ':00') + '  ' + Math.round(g2.vals[k2] * 100) + '%</text>';
      }
    }
    return s;
  }
  function lineHit(segs, x){
    var best = null;
    lineGeom(segs).forEach(function(seg){
      seg.runs.forEach(function(q){
        if(!q.m) return;
        var k = Math.round((x - q.x0) / (q.w || 1) * (q.m - 1)), d = x < q.x0 ? q.x0 - x : x > q.x0 + q.w ? x - q.x0 - q.w : 0;
        if(!best || d < best.d) best = { d: d, i: q.from + Math.max(0, Math.min(q.m - 1, k)) };
      });
    });
    return best ? best.i : null;
  }
  /* What a line shows: w, the load's week (or weekday and weekend) in its
     peak season; s and t, every season's days as the run takes them (a
     farm's availability, a load per unit of the year's peak). */
  function lineSegs(scope, which){
    var x = profAt(scope), S = app.S || (app.S = CX.sample(app.model, plan()));
    if(!x) return [];
    var a = x.kind === 'load' ? S.load : CX.avail(x.e, S).a, r = CX.need(x.p, x.kind === 'load' ? 'load' : x.kind, S.climate), g = CX.gridOf(S, a, r);
    if(which === 'w') return [{ name: S.peakSeason, vals: g.s[S.peakSeason], r: r }];
    return S.seasons.map(function(sn){ return { name: sn.name, vals: g.s[sn.name], r: r }; });
  }
  // The day bars: a load's weekday and weekend, or Monday to Sunday; a farm's week of weather.
  function dayBars(x){
    if(x.kind === 'load' && x.p.dm !== 'week') return { vals: CX.loadDays2(x.p), names: ['Weekday', 'Weekend'], key: 'f2' };
    return { vals: x.kind === 'load' ? CX.loadWeek(x.p) : CX.genWeek(x.p, x.kind), names: CX.DAYS, key: 'f7' };
  }
  function drawSvg(svg, at){
    var scope = scopeOf(svg), x = profAt(scope);
    if(!x) return;
    if(svg.hasAttribute('data-curve')){ var cl = REW.read(x.p.loc, 'wind'); if(cl) svg.innerHTML = REW.curveSvg(cl, windShare(x.e, cl), at); return; }
    var bars = svg.getAttribute('data-bars');
    if(bars === 'h') svg.innerHTML = barsSvg(CX.loadHours(x.p), at);
    else if(bars === 'd'){ var d = dayBars(x); svg.innerHTML = daysSvg(d.vals, d.names, at); }
    else svg.innerHTML = linesSvg(lineSegs(scope, svg.getAttribute('data-line')), at);
  }
  function drawProfiles(){
    Array.prototype.forEach.call(document.querySelectorAll('[data-prof] svg[data-bars], [data-prof] svg[data-line], [data-prof] svg[data-curve]'), function(svg){ drawSvg(svg, null); });
  }

  /* The editors' markup: drawings left empty, drawn once they are in. */
  var SVG_BARS = ' viewBox="-8 -14 256 90" role="img"', SVG_LINE = ' viewBox="-8 -6 256 62" role="img"';
  // The Share button's chevron, which turns over while the template menu is open.
  var CHEVRON = '<svg class="share-chev" viewBox="0 0 24 24" width="12" height="12" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>';
  function dailyHtml(scope, x){
    var on = !!x.p.dv, load = x.kind === 'load', loc = !load && shownBase(scope, x.p) === 'loc';
    var html = '<div class="toggle-row prof-toggle"><div class="toggle-label"><span class="tip-wrap">Daily variability' +
      tipHtml(load ? DAILY_TIP[on ? x.p.dm : 'off'] : loc ? DAILY_TIP[on ? 'loc' : 'locOff'] : DAILY_TIP[on ? 'gen' : 'genOff']) + '</span></div>' +
      '<label class="toggle-switch"><input type="checkbox" data-pk="dv" aria-label="Daily variability"' + (on ? ' checked' : '') + '/><span class="toggle-track"><span class="toggle-knob"></span></span></label></div>';
    // A location's week is its weather's own: it has no bars to drag.
    if(!on || loc) return html;
    if(load) html += '<div class="seg-group prof-seg" data-pk="dm" role="group" aria-label="Which days differ">' +
      [['day2', 'Weekdays/end'], ['week', 'Full week']].map(function(o){ return '<button type="button" class="seg-btn' + (x.p.dm === o[0] ? ' active' : '') + '" data-val="' + o[0] + '">' + o[1] + '</button>'; }).join('') + '</div>';
    html += '<svg class="prof-bars" data-bars="d"' + SVG_BARS + ' aria-label="' + (load && x.p.dm !== 'week' ? 'Demand on a weekday and at the weekend' : load ? 'Demand each day, Monday to Sunday' : 'The weather each day, Monday to Sunday') + ', as a share of the bars above. Drag a bar to change it."></svg>';
    if(load) html += '<svg class="prof-line" data-line="w"' + SVG_LINE + ' aria-label="Demand through ' + (x.p.dm === 'week' ? 'the week, Monday to Sunday' : 'a weekday and a weekend day') + ', hour by hour"></svg>';
    return html;
  }
  function fileHtml(scope, x){
    var m = fileMsg[scope], has = CX.isCustom(x.p), o = plan();
    var html = '<div class="prof-file"><button type="button" class="btn-secondary btn-sm" data-icon="open" data-act="open" title="Take its hours from a CSV or Excel file">Open file</button>' +
      '<button type="button" class="btn-secondary btn-sm share-toggle" data-act="tpl" aria-haspopup="menu" aria-expanded="false" aria-controls="tplMenu" title="A CSV of its hours as they run now, by the hour or by the day, with notes on how to fill it in">' +
      '<span>⬇ Template (.csv)</span>' + CHEVRON + '</button></div>' +
      '<div class="up-msg' + (m && m.err ? ' is-err' : '') + '" role="status" aria-live="polite"' + (m && m.html ? '' : ' hidden') + '>' + (m ? m.html : '') + '</div>' +
      '<svg class="prof-line" data-line="t"' + SVG_LINE + ' aria-label="' + esc(x.Who) + ' through each season’s typical days, hour by hour"></svg>';
    if(has) html += '<p class="derived">From its file: ' + describe(x.p.ts, o.climate) + (x.p.ts.pk ? ', and its own still, overcast peak day' : '') + (x.kind === 'load' ? ', its highest hour the peak.' : ', as a share of its rating.') + '</p>';
    else html += '<p class="derived">Open a file, or start from the template, which holds it as it runs now. Until then it runs as ' +
      (x.kind === 'load' ? 'the ' + esc(CX.PROFILES[CX.loadBase(x.p)].label) + (Array.isArray(x.p.hrs) ? ', edited' : '') : CX.isLoc(x.p) ? 'its location’s weather' : 'the climate’s ' + (x.kind === 'pv' ? 'sun' : 'wind')) + '.</p>';
    return html;
  }
  // The load's editor, under its select.
  function renderLoadProf(){
    var L = app.model.load, sel = $('cxProfile'), x = profAt('load'), custom = showsCustom('load', L);
    var curK = custom ? 'custom' : CX.loadBase(L), edited = !custom && Array.isArray(L.hrs);
    Array.prototype.forEach.call(sel.options, function(op){
      if(!op.hasAttribute('data-label')) op.setAttribute('data-label', op.textContent);
      op.textContent = op.getAttribute('data-label') + (edited && op.value === curK ? ', edited' : '');
    });
    sel.value = curK;
    var html = custom ? fileHtml('load', x) :
      '<svg class="prof-bars" data-bars="h"' + SVG_BARS + ' aria-label="Demand through a weekday, hour by hour, from 00:00 to 24:00. Drag a bar to change it."></svg>' + dailyHtml('load', x);
    var box = $('loadProf');
    box.innerHTML = html;
    if(window.SharedIcon) SharedIcon.hydrate(box);
    drawProfiles();
  }
  // A farm's: its select and its line (and its file), then after the capacity factor its daily variability.
  function genProfHtml(e){
    var scope = String(e.id), x = profAt(scope), b = shownBase(scope, e.prof), word = e.kind === 'pv' ? 'sun' : 'wind';
    var opt = function(v, label){ return '<option value="' + v + '"' + (b === v ? ' selected' : '') + '>' + label + '</option>'; };
    var html = '<div class="field-row prof-row" data-prof="' + e.id + '"><div class="field-label"><span class="tip-wrap">Profile' + tipHtml(TIP.prof) + '</span></div>' +
      '<select class="sel-input" data-pk="base" aria-label="Profile">' + opt('', 'The climate’s ' + word) + opt('loc', 'Based on location') + opt('custom', 'Custom') + '</select>';
    html += b === 'custom' ? fileHtml(scope, x) : b === 'loc' ? locHtml(scope, x) : '<svg class="prof-line" data-line="s"' + SVG_LINE + ' aria-label="Its output through each season’s typical days, hour by hour, as a share of its rating"></svg>';
    return html + '</div>';
  }
  function genDailyHtml(e){ return '<div class="prof-daily" data-prof="' + e.id + '">' + dailyHtml(String(e.id), profAt(String(e.id))) + '</div>'; }
  /* Based on location: the place, the weather year and the farm (for solar
     its tracking and DC:AC ratio, for wind its hub and its turbine's curve,
     drawn), where its weather is coming from, and its line through the
     seasons once worked out. */
  var TRACK_WORD = { '1ax': 'Single-axis', fix: 'Fixed tilt', '2ax': 'Dual-axis' };
  var FIND_ICON = '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6"/><path d="m15 15 5 5"/></svg>';
  function pct1(x){ return (Math.round(x * 1000) / 10).toFixed(1); }
  function locRow(label, tip, ctl){ return '<div class="field-row inline"><div class="field-label"><span class="tip-wrap">' + label + tipHtml(tip) + '</span></div>' + ctl + '</div>'; }
  function locNum(k, v, unit, o){
    return '<div class="affix-wrap"' + (unit ? '' : ' data-unitless') + '><input class="affix-input' + (unit ? ' has-suffix' : '') + '" type="text" inputmode="decimal" data-lk="' + k + '"' +
      ' data-min="' + o.min + '" data-max="' + o.max + '" data-step="' + o.step + '" value="' + (v === '' ? '' : fmtField(v)) + '"' + (o.ph ? ' placeholder="' + o.ph + '"' : '') + ' aria-label="' + o.aria + '"/>' +
      (unit ? '<span class="suffix">' + unit + '</span>' : '') + '</div>';
  }
  function locHtml(scope, x){
    var e = x.e, p = x.p, loc = window.REW && CX.isLoc(p) ? REW.read(p.loc, e.kind) : null, id = 'loc' + e.id, job = locJob[e.id], fits = CX.locFits(p, plan().climate), sun = e.kind === 'pv', word = sun ? 'sun' : 'wind';
    var html = '<div class="loc-box"><div class="loc-wrap"><input class="txt-input loc-input" type="text" data-lk="place" autocomplete="off" spellcheck="false" placeholder="A place, or latitude, longitude"' +
      ' aria-label="Where it stands: a place, or latitude, longitude" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="' + id + 'List" value="' + esc(loc ? loc.name || REW.coordText(loc.lat, loc.lon) : '') + '"/>' +
      '<button type="button" class="btn-bare loc-find" data-act="locFind" title="Find this place" aria-label="Find this place">' + FIND_ICON + '</button>' +
      '<div class="combo-list loc-list" id="' + id + 'List" role="listbox" hidden data-no-abbr></div></div>';
    if(!loc) return html + '<p class="derived">Type a town, a region or its latitude and longitude, then pick the place. Until then it runs as ' + (CX.isCustom(p) ? 'its file' : 'the climate’s ' + word) + '.</p></div>';
    var clock = REW.clock(loc);
    html += '<div class="field-sub loc-sub">' + (loc.name ? REW.coordText(loc.lat, loc.lon) + ' · hours' : 'Hours') + ' on ' + esc(clock.label) + (clock.zone ? ' time' : '') + '</div>';
    var yrs = '';
    for(var y = REW.lastYear(); y >= REW.FIRST_YEAR; y--) yrs += '<option value="' + y + '"' + (y === loc.yr ? ' selected' : '') + '>' + y + '</option>';
    html += locRow('Weather year', TIP.locYr, '<select class="sel-input" data-lk="yr" aria-label="Weather year">' + yrs + '</select>');
    if(sun){
      html += locRow('Tracking', TIP.trk, '<select class="sel-input" data-lk="trk" aria-label="Tracking">' + REW.TRACKS.map(function(k){ return '<option value="' + k + '"' + (k === loc.trk ? ' selected' : '') + '>' + TRACK_WORD[k] + '</option>'; }).join('') + '</select>');
      if(loc.trk === 'fix') html += locRow('Tilt', TIP.tilt, locNum('tilt', loc.tilt, '°', { min: 0, max: 90, step: 1, ph: String(REW.tiltOf({ tilt: '', lat: loc.lat })), aria: 'Tilt' }));
      html += locRow('DC:AC ratio', TIP.ilr, locNum('ilr', loc.ilr, '', { min: 0.8, max: 2.5, step: 0.05, aria: 'DC:AC ratio' }));
    } else {
      html += locRow('Hub height', TIP.hub, locNum('hub', loc.hub, 'm', { min: 10, max: 250, step: 1, aria: 'Hub height' }));
      html += locRow('Cut-in wind', TIP.ci, locNum('ci', loc.ci, 'm/s', { min: 0.5, max: 10, step: 0.5, aria: 'Cut-in wind' }));
      html += locRow('Rated wind', TIP.vr, locNum('vr', loc.vr, 'm/s', { min: 1, max: 30, step: 0.5, aria: 'Rated wind' }));
      html += locRow('Cut-out wind', TIP.co, locNum('co', loc.co, 'm/s', { min: 1.5, max: 40, step: 0.5, aria: 'Cut-out wind' }));
      html += '<svg class="prof-line loc-curve" data-curve' + SVG_LINE + ' aria-label="Its power curve: output as a share of the rating at each wind at the hub, the turbine’s dashed and the farm’s solid, over bars of how often each wind blows once the weather is in"></svg>';
    }
    if(!fits && job && job.busy) html += '<div class="up-msg loc-msg" role="status" aria-live="polite">Fetching NASA POWER’s ' + loc.yr + ' weather here…</div>';
    else if(!fits && job && job.err) html += '<div class="up-msg loc-msg is-err" role="status" aria-live="polite"><b>Its weather did not come.</b> ' + esc(job.err) + ' Until it does, it runs as the climate’s ' + word + ' at ' + pct1(e.cf) + '%. ' +
      '<button type="button" class="btn-secondary btn-sm loc-retry" data-act="locRetry">Try again</button></div>';
    html += '<svg class="prof-line' + (fits ? '' : ' is-wait') + '" data-line="s"' + SVG_LINE + ' aria-label="Its output through each season’s typical days, hour by hour, as a share of its rating"></svg>';
    if(fits){
      var info = locInfo[e.id];
      html += '<p class="derived">NASA POWER’s ' + loc.yr + ' weather here gives a capacity factor of <b>' + pct1(e.cf) + '%</b>, each season ' + (p.dv ? 'a week of its real days' : 'its mean day') + '.' +
        (info && info.gaps ? ' NASA has no value for ' + info.gaps + ' of its hours, which take the same hour a day away.' : '') + '</p>';
    }
    return html + '</div>';
  }
  function renderProfile(scope){ if(scope === 'load') renderLoadProf(); else renderTechs(); }
  function setFileMsg(scope, html, err){
    fileMsg[scope] = { html: html, err: !!err };
    var box = document.querySelector('[data-prof="' + scope + '"] .up-msg');
    if(box){ box.innerHTML = html; box.hidden = !html; box.classList.toggle('is-err', !!err); }
  }

  /* Picking a shape: a built-in one starts from its own hours and days; the
     daily variability chosen stays. Custom waits for a file. */
  // A farm leaving its location keeps it, its hours and its capacity factor, to come back to.
  function leaveLoc(scope, x){
    if(x.kind === 'load') return;
    if(CX.isLoc(x.p)) lastLoc[scope] = { loc: x.p.loc, ts: x.p.ts, lb: x.p.lb, cf: x.e.cf };
    x.p.loc = null; x.p.lb = '';
  }
  function pickBase(scope, x, v){
    var p = x.p;
    delete customPick[scope]; delete locPick[scope];
    if(v === 'custom'){
      if(CX.isCustom(p)){ renderProfile(scope); return; }
      if(lastTs[scope]){ leaveLoc(scope, x); p.base = 'custom'; p.ts = lastTs[scope]; changed(); renderProfile(scope); return; }
      customPick[scope] = 1;
      renderProfile(scope);
      return;
    }
    if(v === 'loc'){
      var k = lastLoc[scope];
      if(CX.isLoc(p) || x.kind === 'load'){ renderProfile(scope); return; }
      if(k){
        if(CX.isCustom(p)) lastTs[scope] = p.ts;
        p.base = 'loc'; p.loc = k.loc; p.ts = k.ts; p.lb = k.lb; x.e.cf = k.cf;
        changed(); renderProfile(scope); return;
      }
      locPick[scope] = 1;
      renderProfile(scope);
      return;
    }
    var was = CX.isCustom(p) ? 'custom' : CX.isLoc(p) ? 'loc' : x.kind === 'load' ? CX.loadBase(p) : '';
    if(v === was && p.base !== 'custom'){ renderProfile(scope); return; }
    if(CX.isCustom(p)) lastTs[scope] = p.ts;
    leaveLoc(scope, x);
    p.ts = null; p.base = v;
    if(x.kind === 'load'){ p.hrs = ''; p.f2 = ''; p.f7 = ''; p.sd = ''; }
    changed(); renderProfile(scope);
  }
  /* A place picked: the farm is Based on location there, on the weather year
     it had (the last full year for a first place) and its own figures, the
     clock looked up again. */
  function pickPlace(scope, at){
    var x = profAt(scope);
    if(!x || x.kind === 'load') return;
    var p = x.p, old = CX.isLoc(p) ? REW.read(p.loc, x.kind) : lastLoc[scope] ? REW.read(lastLoc[scope].loc, x.kind) : null, raw = {};
    if(old) Object.keys(old).forEach(function(k){ raw[k] = old[k]; });
    else raw.yr = REW.lastYear();
    raw.lat = at.lat; raw.lon = at.lon; raw.name = at.name || ''; raw.tz = ''; raw.zone = '';
    var next = REW.read(raw, x.kind);
    delete locPick[scope]; delete customPick[scope];
    if(CX.isLoc(p) && old.lat === next.lat && old.lon === next.lon && old.name === next.name){ renderProfile(scope); return; }
    if(CX.isCustom(p)) lastTs[scope] = p.ts;
    p.base = 'loc'; p.loc = REW.compact(next, x.kind); p.ts = null; p.lb = '';
    changed(); renderProfile(scope);
  }
  // A location's figure, committed: its hours are worked out again.
  function setLocField(scope, x, el){
    var k = el.getAttribute('data-lk'), p = x.p, loc = CX.isLoc(p) ? REW.read(p.loc, x.kind) : null;
    if(!loc || k === 'place') return;
    var raw = String(el.value).trim(), before = REW.sig(loc, x.kind), v = CX.num(raw);
    if(k === 'trk') loc.trk = raw;
    else if(k === 'yr') loc.yr = v;
    else if(k === 'tilt') loc.tilt = raw === '' || !isFinite(v) ? '' : v;
    else if(isFinite(v)) loc[k] = v;
    var next = REW.read(loc, x.kind);
    if(REW.sig(next, x.kind) !== before){ p.loc = REW.compact(next, x.kind); p.ts = null; p.lb = ''; changed(); }
    renderProfile(scope);
  }
  var ctl = document.querySelector('.controls');
  ctl.addEventListener('change', function(ev){
    var t = ev.target, scope = scopeOf(t), x = scope && profAt(scope);
    if(x && t.hasAttribute('data-lk')){ setLocField(scope, x, t); return; }
    if(!x || !t.hasAttribute('data-pk')) return;
    var pk = t.getAttribute('data-pk');
    if(pk === 'base') pickBase(scope, x, t.value);
    else if(pk === 'dv'){ x.p.dv = t.checked ? 1 : 0; changed(); renderProfile(scope); }
  });
  ctl.addEventListener('click', function(ev){
    var t = ev.target, scope = scopeOf(t), x = scope && profAt(scope);
    if(!x) return;
    var seg = t.closest('[data-pk="dm"] .seg-btn');
    if(seg){ var v = seg.getAttribute('data-val'); if(x.p.dm !== v){ x.p.dm = v; changed(); renderProfile(scope); } return; }
    var act = t.closest('[data-act]');
    if(!act) return;
    if(act.getAttribute('data-act') === 'locFind'){ var inp = act.parentNode.querySelector('[data-lk="place"]'); if(inp && inp.__rewH){ inp.focus(); inp.__rewH.choose(); } return; }
    if(act.getAttribute('data-act') === 'locRetry'){ delete locJob[x.e.id]; changed(); refreshTechs(); return; }
    if(act.getAttribute('data-act') === 'open') openFile(scope);
    else if(tplAt && tplAt.btn === act) closeTpl();
    else { openTpl(act); tplRows()[0].focus({ preventScroll: true }); }
  });
  ctl.addEventListener('keydown', function(ev){
    var act = ev.target.closest && ev.target.closest('[data-act="tpl"]');
    if(!act || (ev.key !== 'ArrowDown' && ev.key !== 'ArrowUp')) return;
    ev.preventDefault();
    openTpl(act);
    var r = tplRows();
    r[ev.key === 'ArrowDown' ? 0 : r.length - 1].focus({ preventScroll: true });
  });
  // Dragging a bar sets that hour's value, or that day's; pointing at a bar or a line reads it.
  var drag = null, peek = null;
  function svgPoint(svg, ev){
    var m = svg.getScreenCTM && svg.getScreenCTM();
    if(!m) return null;
    var pt = svg.createSVGPoint();
    pt.x = ev.clientX; pt.y = ev.clientY;
    return pt.matrixTransform(m.inverse());
  }
  function hitOf(svg, ev){
    var pt = svgPoint(svg, ev), scope = scopeOf(svg), x = profAt(scope), bars = svg.getAttribute('data-bars');
    if(!pt || !x) return null;
    if(bars === 'h') return { i: Math.max(0, Math.min(23, Math.floor(pt.x / 10))), v: Math.max(0, Math.min(1.2, (58 - pt.y) / 54)) };
    if(bars === 'd'){ var n = dayBars(x).vals.length; return { i: Math.max(0, Math.min(n - 1, Math.floor(pt.x / (240 / n)))), v: Math.max(0, Math.min(DAY_MAX, (58 - pt.y) / 54)) }; }
    if(svg.hasAttribute('data-curve')){ var cl = REW.read(x.p.loc, 'wind'); return cl ? { i: REW.curveAt(cl, pt.x) } : null; }
    var i = lineHit(lineSegs(scope, svg.getAttribute('data-line')), pt.x);
    return i === null ? null : { i: i };
  }
  function setBar(svg, hit){
    var x = profAt(scopeOf(svg)), p = x.p;
    if(svg.getAttribute('data-bars') === 'h'){
      // The first drag keeps the shape it started from, so its weekend and days still apply.
      if(!Array.isArray(p.hrs)) p.hrs = CX.loadHours(p).map(round2);
      p.hrs[hit.i] = round2(hit.v);
    } else {
      var d = dayBars(x);
      if(!Array.isArray(p[d.key])) p[d.key] = d.vals.map(round2);
      p[d.key][hit.i] = round2(hit.v);
    }
  }
  ctl.addEventListener('pointerdown', function(ev){
    var svg = ev.target.closest && ev.target.closest('[data-prof] svg[data-bars]');
    if(!svg) return;
    ev.preventDefault();
    drag = { id: ev.pointerId, svg: svg };
    try { svg.setPointerCapture(ev.pointerId); } catch(e){}
    var hit = hitOf(svg, ev);
    if(hit){ setBar(svg, hit); changed(); drawSvg(svg, hit.i); }
  });
  ctl.addEventListener('pointermove', function(ev){
    if(drag && drag.id === ev.pointerId){
      var hit = hitOf(drag.svg, ev);
      if(hit){ setBar(drag.svg, hit); changed(); drawSvg(drag.svg, hit.i); }
      return;
    }
    if(drag || ev.pointerType !== 'mouse') return;
    var svg = ev.target.closest && ev.target.closest('[data-prof] svg[data-bars], [data-prof] svg[data-line], [data-prof] svg[data-curve]');
    if(!svg){ if(peek){ drawSvg(peek.svg, null); peek = null; } return; }
    var h = hitOf(svg, ev);
    if(!h || (peek && peek.svg === svg && peek.i === h.i)) return;
    if(peek && peek.svg !== svg) drawSvg(peek.svg, null);
    peek = { svg: svg, i: h.i };
    drawSvg(svg, h.i);
  });
  // Released: the list now reads as the shape, edited.
  function release(ev){
    if(!drag || drag.id !== ev.pointerId) return;
    var scope = scopeOf(drag.svg);
    drag = null; peek = null;
    renderProfile(scope);
  }
  ctl.addEventListener('pointerup', release);
  ctl.addEventListener('pointercancel', release);
  ctl.addEventListener('pointerleave', function(){ if(peek && !drag){ drawSvg(peek.svg, null); peek = null; } });

  /* ── Profiles from a file, and the template to fill in ──
     cx-profiles.js reads the file and writes the template; it loads the
     first time either is asked for, and SheetJS only for an Excel file. */
  var profilesP = null, sheetP = null;
  function loadScript(src, ready){
    return new Promise(function(resolve, reject){
      if(ready()) return resolve(ready());
      var el = document.createElement('script');
      el.src = src;
      el.onload = function(){ ready() ? resolve(ready()) : reject(new Error(src + ' did not load.')); };
      el.onerror = function(){ reject(new Error('Could not load ' + src.split('/').pop() + '. Check your connection.')); };
      document.head.appendChild(el);
    });
  }
  function profilesLib(){
    if(!profilesP){ profilesP = loadScript('cx-profiles.js', function(){ return CX.readProfileFile ? CX : null; }); profilesP.catch(function(){ profilesP = null; }); }
    return profilesP;
  }
  function sheetLib(){
    if(!sheetP){ sheetP = loadScript('https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js', function(){ return window.XLSX || null; }); sheetP.catch(function(){ sheetP = null; }); }
    return sheetP;
  }
  // A profile as the run takes it now, for the plan's climate or another, through its own days or the days r asks for.
  function needOf(x, climate){ return CX.need(x.p, x.kind === 'load' ? 'load' : x.kind, climate || plan().climate); }
  function gridNow(scope, climate, r){
    var x = profAt(scope), o = plan();
    if(climate) o.climate = climate;
    var S = CX.sample(app.model, o);
    return CX.gridOf(S, x.kind === 'load' ? S.load : CX.avail(x.e, S).a, r || needOf(x, o.climate));
  }
  function slug(t){ return String(t).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'profile'; }
  function downloadAs(blob, name){
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function(){ URL.revokeObjectURL(a.href); }, 4000);
  }
  /* A template, from the profile as the run takes it now: typical days (key
     'day', 'day2' or 'week') the same in every season, their seasonal
     average, or with '.s' each season its own, or 'year', every hour of the
     plan's first year dated in the climate's seasons; absent, its own
     days for each season. Each ends with the still, overcast peak day as it
     runs, whether or not the plan runs it. Days the profile does not have
     yet repeat the ones it has; fewer keep its Monday, and its Saturday for
     the weekend day (CX.gridOf). */
  var TPL_KEYS = ['day', 'day2', 'week', 'day.s', 'day2.s', 'week.s', 'year'];
  var TPL_FILE = { day: 'hourly', day2: 'weekdays-end', week: 'week', 'day.s': 'hourly-seasonal', 'day2.s': 'weekdays-end-seasonal', 'week.s': 'week-seasonal', year: 'year' };
  var FINER = { day: 0, day2: 1, week: 2 };
  function tplOf(key, x){
    if(TPL_KEYS.indexOf(key) < 0) key = needOf(x) + '.s';
    return { key: key, year: key === 'year', r: key === 'year' ? 'week' : key.split('.')[0], seasonal: /\.s$/.test(key) };
  }
  function seriesOf(x, S){ return x.kind === 'load' ? S.load : CX.avail(x.e, S).a; }
  function tplRowCount(key, o){
    if(key === 'year') return 24 * CX.yearDays(o.start).n;
    return 24 * CX.RES_DAYS[key.split('.')[0]] * (/\.s$/.test(key) ? CX.CLIMATES[o.climate].seasons.length : 1);
  }
  function downloadTemplate(scope, key){
    var x = profAt(scope), o = plan();
    if(!x) return Promise.resolve();
    var own = needOf(x), T = tplOf(key, x);
    return profilesLib().then(function(){
      var S = CX.sample(app.model, o), a = seriesOf(x, S), g = CX.gridOf(S, a, T.r);
      var Sx = o.stress ? S : CX.sample(app.model, Object.assign({}, o, { stress: true })), ax = o.stress ? a : seriesOf(x, Sx), k = 0;
      Sx.days.forEach(function(d, i){ if(d.stress) k = i; });
      var peak = { s: Sx.seasons[Sx.days[k].s].name, h: ax.slice(k * 24, k * 24 + 24) };
      if(!T.seasonal && !T.year) g = CX.everySeason(g, o.climate);
      downloadAs(new Blob([CX.templateCsv({ kind: x.kind, who: x.who, climate: o.climate, grid: g, seasonal: T.seasonal, peak: peak, year: T.year ? o.start : null })], { type: 'text/csv' }),
        fileBase() + '-' + (x.kind === 'load' ? 'load' : slug(x.who)) + '-' + TPL_FILE[T.key] + (T.year ? '-' + o.start : '') + '.csv');
      var why = [];
      if(T.r !== own) why.push(FINER[T.r] > FINER[own] ? 'its ' + SAMPLE_PHRASE[own] + ' repeated' : 'its Monday' + (T.r === 'day2' ? ' and Saturday' : '') + ' from its ' + SAMPLE_PHRASE[own]);
      if(!T.seasonal && !T.year) why.push('the average of its seasons');
      var what = T.year ? 'every hour of ' + o.start + ' (' + tplRowCount('year', o).toLocaleString('en-AU') + ' hours), each day in its season by month' : describe(g, o.climate);
      setFileMsg(scope, 'The template holds ' + what + ', then the still, overcast peak day, ' + (why.length ? 'from ' + esc(x.who) + ' as it runs now (' + why.join(', ') + ')' : 'as ' + esc(x.who) + ' runs now') +
        ', with notes on how to fill it in. Change it and open it here.', false);
    }).catch(function(err){ setFileMsg(scope, esc(err && err.message || String(err)), true); });
  }
  /* Which template: one menu for every profile, opened from its ⬇ Template
     button, worn and driven as a chart's Share menu is (SharedShare): the
     site's dropdown list, arrows, Home, End, and Escape or Tab back to the
     button. In the body, so no card or scrolling panel can clip it. Its row
     counts follow the climate's seasons and the plan's first year. */
  var TPL_ROWS = [['day', 'Hourly variability', 'One typical day'],
                  ['day2', 'Daily variability, weekdays/end', 'A weekday and a weekend day'],
                  ['week', 'Daily variability, full week', 'Monday to Sunday'], null,
                  ['day.s', 'Hourly + seasonal', 'A typical day each season'],
                  ['day2.s', 'Daily + seasonal, weekdays/end', 'A weekday and a weekend day each season'],
                  ['week.s', 'Daily + seasonal, full week', 'A week each season'], null,
                  ['year', 'Full year', 'Every hour of the year, read into a week each season']];
  var tplMenu = document.createElement('ul'), tplAt = null;
  tplMenu.className = 'combo-list share-list';
  tplMenu.id = 'tplMenu';
  tplMenu.setAttribute('role', 'menu');
  tplMenu.setAttribute('aria-label', 'Template');
  tplMenu.setAttribute('data-no-abbr', '');
  tplMenu.innerHTML = TPL_ROWS.map(function(r){
    if(!r) return '<li role="separator" class="tpl-sep"></li>';
    return '<li role="none"><button type="button" role="menuitem" class="combo-opt share-opt" data-r="' + r[0] + '"><span class="share-ico" aria-hidden="true">⬇</span>' +
      '<span class="combo-text"><span class="combo-main">' + r[1] + '</span><span class="combo-sub">' + r[2] + '</span></span></button></li>';
  }).join('');
  document.body.appendChild(tplMenu);
  function tplCounts(){
    var o = plan();
    Array.prototype.forEach.call(tplMenu.querySelectorAll('.share-opt'), function(b){
      var key = b.getAttribute('data-r'), row = TPL_ROWS.filter(function(r){ return r && r[0] === key; })[0];
      b.querySelector('.combo-sub').textContent = (key === 'year' ? row[2].replace('the year', o.start) : row[2]) + ': ' + tplRowCount(key, o).toLocaleString('en-AU') + ' rows';
    });
  }
  function tplRows(){ return Array.prototype.slice.call(tplMenu.querySelectorAll('.share-opt')); }
  function where(btn){ var r = btn.getBoundingClientRect(); return r.left + ',' + r.top; }
  function openTpl(btn){
    closeTpl();
    tplAt = { scope: scopeOf(btn), btn: btn, at: where(btn) };
    tplCounts();
    tplMenu.classList.add('is-open');
    btn.setAttribute('aria-expanded', 'true');
    if(window.SharedDropdown) SharedDropdown.place(btn, tplMenu, { minWidth: 340, maxHeight: 460, onAway: function(){ closeTpl(); } });
  }
  function closeTpl(refocus){
    if(!tplAt) return;
    var b = tplAt.btn;
    tplAt = null;
    tplMenu.classList.remove('is-open');
    b.setAttribute('aria-expanded', 'false');
    if(refocus && b.isConnected) b.focus({ preventScroll: true });
  }
  tplMenu.addEventListener('click', function(ev){
    var b = ev.target.closest('.share-opt'), scope = tplAt && tplAt.scope;
    if(!b || !scope) return;
    closeTpl(true);
    downloadTemplate(scope, b.getAttribute('data-r'));
  });
  // Once the keyboard is in the list, the mouse moves the lit row with it.
  tplMenu.addEventListener('mousemove', function(ev){
    var b = ev.target.closest('.share-opt');
    if(b && b !== document.activeElement && tplMenu.contains(document.activeElement)) b.focus({ preventScroll: true });
  });
  tplMenu.addEventListener('keydown', function(ev){
    var r = tplRows(), i = r.indexOf(document.activeElement), to = null;
    if(ev.key === 'ArrowDown') to = r[(i + 1) % r.length];
    else if(ev.key === 'ArrowUp') to = r[(i - 1 + r.length) % r.length];
    else if(ev.key === 'Home') to = r[0];
    else if(ev.key === 'End') to = r[r.length - 1];
    else if(ev.key === 'Escape' || ev.key === 'Tab'){ ev.preventDefault(); ev.stopPropagation(); closeTpl(true); return; }
    else return;
    ev.preventDefault();
    to.focus();
  });
  // A press anywhere else closes it, before any other menu's own handler can stop the click.
  document.addEventListener('click', function(ev){ if(tplAt && !tplMenu.contains(ev.target) && !tplAt.btn.contains(ev.target)) closeTpl(); }, true);
  document.addEventListener('keydown', function(ev){ if(ev.key === 'Escape' && tplAt) closeTpl(true); });
  // A scroll that moves its button closes it; one still settling from before it opened does not.
  window.addEventListener('scroll', function(ev){ if(tplAt && !tplMenu.contains(ev.target) && where(tplAt.btn) !== tplAt.at) closeTpl(); }, true);
  window.addEventListener('resize', function(){ closeTpl(); });
  var fileInput = document.createElement('input');
  fileInput.type = 'file'; fileInput.id = 'profFile'; fileInput.hidden = true;
  fileInput.accept = '.csv,.tsv,.txt,.xlsx,.xlsm,.xls,.ods,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel';
  fileInput.setAttribute('data-no-persist', '');
  document.body.appendChild(fileInput);
  var fileScope = null;
  function openFile(scope){ fileScope = scope; fileInput.value = ''; fileInput.click(); }
  fileInput.addEventListener('change', function(){
    var f = fileInput.files && fileInput.files[0];
    if(f && fileScope) applyFile(f, fileScope);
  });
  // Text in whatever encoding a spreadsheet saved it: UTF-8, or UTF-16 with its mark.
  function decodeText(buf){
    var b = new Uint8Array(buf, 0, Math.min(2, buf.byteLength));
    return new TextDecoder(b[0] === 0xFF && b[1] === 0xFE ? 'utf-16le' : b[0] === 0xFE && b[1] === 0xFF ? 'utf-16be' : 'utf-8').decode(buf);
  }
  function isSheet(name, buf){
    var b = new Uint8Array(buf, 0, Math.min(4, buf.byteLength));
    return /\.(xlsx|xlsm|xls|ods|xlsb)$/i.test(name) || (b[0] === 0x50 && b[1] === 0x4B && b[2] === 3 && b[3] === 4) || (b[0] === 0xD0 && b[1] === 0xCF && b[2] === 0x11 && b[3] === 0xE0);
  }
  // Read a file and use it, whole or not at all. Resolves to what CX.readProfileFile said.
  function applyFile(file, scope){
    if(file.size > 10 * 1024 * 1024){ setFileMsg(scope, 'That file is over 10 MB. A profile is at most a year of hours.', true); return Promise.resolve(null); }
    setFileMsg(scope, 'Reading ' + esc(file.name) + '…', false);
    var o = plan();
    return Promise.all([profilesLib(), file.arrayBuffer ? file.arrayBuffer() : new Response(file).arrayBuffer()]).then(function(r){
      var buf = r[1];
      return isSheet(file.name, buf) ? sheetLib().then(function(X){ return CX.sheetRows(X, new Uint8Array(buf)); }) : CX.csvRows(decodeText(buf));
    }).then(function(table){
      var x = profAt(scope);
      if(!x) return null;
      var out = CX.readProfileFile(table, { kind: x.kind, who: x.Who, climate: o.climate, peak: o.peak, year: o.start, current: function(cl){ return gridNow(scope, cl); } });
      if(out.errors.length){ setFileMsg(scope, '<b>' + esc(file.name) + ' was not used.</b> ' + out.errors.map(esc).join(' '), true); return out; }
      if(out.climate) $('cxClimate').value = out.climate;
      if(out.peak) $('cxPeak').value = String(out.peak);
      leaveLoc(scope, x);
      x.p.base = 'custom'; x.p.ts = out.ts; lastTs[scope] = out.ts;
      delete customPick[scope]; delete locPick[scope];
      fileMsg[scope] = { html: ['<b>' + esc(file.name) + '</b> is in use.'].concat(out.notes.map(esc)).join(' '), err: false };
      changed();
      renderProfile(scope);
      return out;
    }).catch(function(err){
      setFileMsg(scope, '<b>' + esc(file.name) + ' could not be read.</b> ' + esc(err && err.message || String(err)), true);
      return null;
    });
  }
  app.applyFile = applyFile; app.downloadTemplate = downloadTemplate;

  /* ── The technology list ── */
  var TIP = {
    exist: 'Capacity already built. It runs, and pays its fixed O&M, until it retires.',
    retire: 'The first year it is no longer in service. Leave it blank to keep it to the end of the plan.',
    build: 'Lets the plan build new capacity of it in any decision year from its earliest year.',
    capex: 'Overnight cost of a new kW at {y} prices, before interest, for one built in {y}; Cost change moves it for later years. It is paid as an annuity over its life.',
    capexStore: 'Overnight cost at {y} prices of a new kW of power with its hours of storage, so a 4-hour battery at 1,200 a kW is 300 a kWh.',
    fom: 'Paid every year on each kW in service, whether it runs or not. The same in every year, at {y} prices.',
    life: 'Years a new plant runs once built. It retires after that and may be built again.',
    learn: 'How the capital cost moves each year, compounded: −2% makes it 2% cheaper every year the plan waits.',
    from: 'The first decision year it can be built in, for a plant that takes years to permit or build. Blank is the first year.',
    max: 'The most of it in service at any one time, existing included: a limit of land, fuel or connection. Blank is no limit.',
    unit: 'Built only in whole units of this size, as large plants are. It makes the plan a mixed-integer problem, which takes longer.',
    cf: 'Its year’s output over its rating × 8,760 hours. The climate’s sun or wind through the typical days is scaled to give it.',
    prof: 'Its output through each season’s days, as a share of its rating: the climate’s, scaled to the capacity factor; Based on location, NASA POWER’s weather there; or Custom, your own CSV or Excel file.',
    locYr: 'The year of NASA POWER’s hourly weather it runs on, from 2001 to last year. Every decision year runs this one year, worked into the climate’s seasons.',
    trk: '<ul><li><strong>Single-axis:</strong> rows on a north–south axis turn east to west, up to 60° each way, backtracking, as most new farms are built.</li><li><strong>Fixed tilt:</strong> facing the equator.</li><li><strong>Dual-axis:</strong> always facing the sun.</li></ul>',
    tilt: 'Degrees from flat, facing the equator. Blank takes the latitude’s, up to 60°.',
    ilr: 'The panels’ DC rating over the inverters’ AC rating. Above 1 the inverters clip the brightest hours. Its capacity here is the AC rating.',
    hub: 'Height of the rotor’s centre. NASA gives the wind at 10 and 50 m, and each hour’s own change between the two carries it up to the hub.',
    ci: 'The wind the turbines start giving power at.',
    vr: 'The wind they reach their rating at. Between cut-in and rated, output rises with the cube of the wind.',
    co: 'The wind they stop at, to protect themselves.',
    vom: 'Fuel and variable O&M for each MWh it generates, before any carbon price. The same in every year, at {y} prices.',
    co2: 'CO2 for each MWh it generates. The carbon price and the net-zero year apply to it.',
    avail: 'Share of its rating it can give in any hour, after outages and maintenance.',
    hours: 'How long it can discharge at full power: energy capacity is power × hours.',
    rte: 'Share of the energy put in that comes back out, lost half on the way in and half on the way out.'
  };
  function F_(k, label, unit, o){ o = o || {}; o.k = k; o.label = label; o.unit = unit; return o; }
  var isPvWind = function(e){ return e.kind === 'pv' || e.kind === 'wind'; };
  // A farm on the climate's sun or wind: a file or a location, or either picked for one, has no capacity factor to set.
  var onClimate = function(e){ return isPvWind(e) && shownBase(String(e.id), e.prof) === ''; };
  // Daily variability: the climate's week of weather, or a location's real week.
  var hasDays = function(e){ return isPvWind(e) && !showsCustom(String(e.id), e.prof); };
  var builds = function(e){ return !!e.build; };
  var FIELDS = [
    F_('kind', 'Kind', '', { kind: 'seg', opts: [['pv', 'Solar'], ['wind', 'Wind'], ['firm', 'Firm'], ['store', 'Storage']], detail: true }),
    F_('exist', 'Existing capacity', 'MW', { min: 0, max: 1e6, tip: TIP.exist, group: 'In service now' }),
    F_('retire', 'Retires in', '', { kind: 'year', tip: TIP.retire, show: function(e){ return e.exist > 0; }, blank: 'Stays' }),
    F_('build', 'Can build more', '', { kind: 'toggle', tip: TIP.build, group: 'New build' }),
    F_('capex', 'Capital cost', '/kW', { money: true, min: 0, max: 1e5, tip: function(e){ return e.kind === 'store' ? TIP.capexStore : TIP.capex; }, show: builds }),
    F_('fom', 'Fixed O&M', '/kW/yr', { money: true, min: 0, max: 1e4, tip: TIP.fom, detail: true }),
    F_('life', 'Lifetime', 'yrs', { min: 1, max: 100, tip: TIP.life, show: builds, detail: true }),
    F_('learn', 'Cost change', '%/yr', { scale: 100, min: -20, max: 20, step: 0.1, tip: TIP.learn, show: builds, detail: true }),
    F_('from', 'Earliest year', '', { kind: 'year', tip: TIP.from, show: builds, detail: true, blank: 'First year' }),
    F_('max', 'Most in service', 'MW', { min: 0, max: 1e6, tip: TIP.max, show: builds, detail: true, blank: 'No limit', zeroBlank: true }),
    F_('unit', 'Unit size', 'MW', { min: 0, max: 1e5, tip: TIP.unit, show: builds, detail: true, blank: 'Any size', zeroBlank: true }),
    F_('prof', 'Profile', '', { kind: 'profile', show: isPvWind, group: 'Running' }),
    F_('cf', 'Capacity factor', '%', { scale: 100, min: 1, max: 95, step: 0.1, tip: TIP.cf, show: onClimate }),
    F_('dv', 'Daily variability', '', { kind: 'daily', show: hasDays }),
    F_('vom', 'Running cost', '/MWh', { money: true, min: 0, max: 1e5, tip: TIP.vom, show: function(e){ return e.kind === 'firm' || detailed(); }, group: 'Running' }),
    F_('co2', 'Emissions', 't/MWh', { min: 0, max: 3, step: 0.001, tip: TIP.co2, show: function(e){ return e.kind === 'firm'; } }),
    F_('avail', 'Availability', '%', { scale: 100, min: 1, max: 100, step: 0.1, tip: TIP.avail, show: function(e){ return e.kind === 'firm'; }, detail: true }),
    F_('hours', 'Hours at full power', 'h', { min: 0.25, max: 1000, tip: TIP.hours, show: function(e){ return e.kind === 'store'; }, group: 'Running' }),
    F_('rte', 'Round-trip efficiency', '%', { scale: 100, min: 10, max: 100, step: 0.1, tip: TIP.rte, show: function(e){ return e.kind === 'store'; } })
  ];
  var TECH_ICON = {
    pv: '<rect x="4" y="5" width="16" height="11" rx="1.2"/><path d="M4 10.5h16M9.3 5v11M14.7 5v11M12 16v4M8 20h8"/>',
    wind: '<path d="M12 21V11"/><circle cx="12" cy="9" r="1.4"/><path d="M12 7.6V3M10.8 9.7 6.8 12M13.2 9.7l4 2.3"/>',
    firm: '<path d="M4 20.5V11l4 2.5V11l4 2.5V7h3l.8 13.5z"/><path d="M15.8 4.5c.7-1 2.2-1 2.9 0"/>',
    store: '<rect x="5" y="6" width="14" height="13" rx="1.5"/><path d="M9 3v3M15 3v3M9.5 10v5M14.5 11.5v2"/>',
    // A flame inside the loop of its steam cycle.
    ccgt: '<path d="M19.5 9.5A8 8 0 1 0 20 13"/><path d="M20.5 5.8 19.6 9.6 15.9 8.6"/><path d="M12 7.5c.4 1.6 2.6 2.6 2.6 5.1a2.6 2.6 0 0 1-5.2 0c0-1.3.7-2 1.3-2.6.2 1 .7 1.5 1.3 1.5 0-1.5-.5-2.6 0-4z"/>',
    // A flame with speed lines: quick to start.
    ocgt: '<path d="M14 3.5c.6 2.6 4.5 4.3 4.5 8.8a4.5 4.5 0 0 1-9 0c0-2.3 1.2-3.6 2.3-4.6.3 1.8 1.2 2.6 2.2 2.6 0-2.6-.9-4.5 0-6.8z"/><path d="M3 10.5h4M2.5 14h4.5M3.5 17.5h4"/>',
    // A mine cart of coal.
    coal: '<path d="M3.5 10.5h17l-2.2 7H5.7z"/><circle cx="8" cy="19.6" r="1.4"/><circle cx="16" cy="19.6" r="1.4"/><path d="M6.5 10.5a2.3 2.3 0 0 1 4.3-1.2 2.4 2.4 0 0 1 4.4.2 2.2 2.2 0 0 1 2.6 1"/>',
    // An atom.
    nuclear: '<circle cx="12" cy="12" r="1.5" fill="currentColor"/><ellipse cx="12" cy="12" rx="9" ry="3.6"/><ellipse cx="12" cy="12" rx="9" ry="3.6" transform="rotate(60 12 12)"/><ellipse cx="12" cy="12" rx="9" ry="3.6" transform="rotate(-60 12 12)"/>',
    // Steam rising from a well above hot ground.
    geo: '<path d="M3 14h18"/><path d="M4 18c1.3-1 2.7 1 4 0s2.7-1 4 0 2.7 1 4 0 2.7-1 4 0"/><path d="M12 14v-3.5M10.5 10.5h3"/><path d="M9.5 8c-1.3-1.5 1.3-2.5 0-4.5M14.5 8c-1.3-1.5 1.3-2.5 0-4.5"/>',
    // An engine block.
    diesel: '<path d="M6.5 8h8l2 2.5h1.5V13h2.5v4H18v1.5h-2.5L13.5 20.5H8L6 18.5H4V11h2.5z"/><path d="M8.5 8V5.5h5V8M3 14.5h1"/><circle cx="11" cy="14.5" r="2.2"/>',
    // Water between a high and a low reservoir.
    phes: '<path d="M2.5 4v5.5h7V4M14.5 13v6.5h7V13"/><path d="M4 7c.8-.6 1.7.6 2.5 0s1.7-.6 2.5 0M16 17c.8-.6 1.7.6 2.5 0s1.7-.6 2.5 0"/><path d="M9.5 7.5c4 0 8 1 8 4"/><path d="M15.7 9.9l1.8 1.8 1.6-2"/>'
  };
  // A technology's picture comes from its name, as "+ Add" names it, and
  // failing that from its kind, so a saved plan needs no key of its own for it.
  var FIRM_ICON = [[/nuclear|reactor|\bsmr\b/, 'nuclear'], [/geotherm/, 'geo'], [/diesel|engine|reciprocat/, 'diesel'], [/coal|lignite/, 'coal'],
                   [/peaker|open.cycle|ocgt/, 'ocgt'], [/gas|combined|ccgt/, 'ccgt']];
  function iconKey(e){
    var n = CX.nameOf(e).toLowerCase();
    if(e.kind === 'store') return /pump|hydro|phes/.test(n) ? 'phes' : 'store';
    if(e.kind === 'firm') for(var i = 0; i < FIRM_ICON.length; i++) if(FIRM_ICON[i][0].test(n)) return FIRM_ICON[i][1];
    return e.kind;
  }
  function techIcon(e){ return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + TECH_ICON[iconKey(e)] + '</svg>'; }
  function tipHtml(t){ return t ? ' <i class="tip-icon" data-tip="' + esc(t) + '">?</i>' : ''; }
  function fmtField(v){ if(!isFinite(v)) return ''; return String(+(+v).toPrecision(8)); }
  function shown(e, f){ return (!f.detail || detailed()) && (!f.show || f.show(e)); }
  function fieldHtml(e, f){
    var tip = typeof f.tip === 'function' ? f.tip(e) : f.tip;
    // A money field's tip names the plan's price year, its first.
    if(tip) tip = tip.replace(/\{y\}/g, plan().start);
    if(f.kind === 'profile') return genProfHtml(e);
    if(f.kind === 'daily') return genDailyHtml(e);
    if(f.kind === 'toggle'){
      return '<div class="toggle-row"><div class="toggle-label"><span class="tip-wrap">' + f.label + tipHtml(tip) + '</span></div><label class="toggle-switch"><input type="checkbox" data-k="' + f.k + '"' + (e[f.k] ? ' checked' : '') + '/><span class="toggle-track"><span class="toggle-knob"></span></span></label></div>';
    }
    if(f.kind === 'seg'){
      return '<div class="field-row inline"><div class="field-label">' + f.label + '</div><div class="seg-group" data-k="' + f.k + '" role="group" aria-label="' + f.label + '">' +
        f.opts.map(function(o){ return '<button type="button" class="seg-btn' + (o[0] === e[f.k] ? ' active' : '') + '" data-val="' + o[0] + '">' + o[1] + '</button>'; }).join('') + '</div></div>';
    }
    if(f.kind === 'year'){
      var y = e[f.k] ? String(e[f.k]) : '';
      return '<div class="field-row inline"><div class="field-label"><span class="tip-wrap">' + f.label + tipHtml(tip) + '</span></div>' +
        '<div class="affix-wrap" data-unitless><input class="affix-input" type="text" inputmode="numeric" data-k="' + f.k + '" data-min="1900" data-max="2200" data-step="1" value="' + y + '" placeholder="' + f.blank + '"/></div></div>';
    }
    var v = e[f.k] * (f.scale || 1);
    var val = f.zeroBlank && !e[f.k] ? '' : fmtField(v);
    var pre = f.money && cur() ? '<span class="prefix">' + esc(cur()) + '</span>' : '';
    return '<div class="field-row inline"><div class="field-label"><span class="tip-wrap">' + f.label + tipHtml(tip) + '</span></div>' +
      '<div class="affix-wrap">' + pre + '<input class="affix-input' + (f.unit ? ' has-suffix' : '') + '" type="text" inputmode="decimal" data-k="' + f.k + '"' +
      ' data-min="' + f.min + '" data-max="' + f.max + '"' + (f.step ? ' data-step="' + f.step + '"' : '') + ' value="' + val + '"' + (f.blank ? ' placeholder="' + f.blank + '"' : '') + '/>' +
      (f.unit ? '<span class="suffix">' + f.unit + '</span>' : '') + '</div></div>';
  }
  function summary(e){
    var C = cur(), parts = [];
    if(e.exist > 0) parts.push(F.mw(e.exist) + ' MW' + (e.retire ? ' to ' + e.retire : ''));
    if(e.build) parts.push('new at ' + F.money(e.capex, C) + '/kW');
    else if(!(e.exist > 0)) parts.push('left out');
    return parts.join(' · ') || 'none in service';
  }
  function cardHtml(e, i){
    var open = app.open === e.id, html = '';
    html += '<div class="tech-card' + (open ? ' is-open' : '') + '" data-id="' + e.id + '">';
    html += '<div class="tech-head"><span class="tech-sw" style="background:' + CXCharts.colour(i) + '"></span>' +
      '<button type="button" class="tech-toggle" aria-expanded="' + open + '"><span class="tech-ico">' + techIcon(e) + '</span><span class="tech-text"><span class="tech-name">' + esc(CX.nameOf(e)) + '</span>' +
      '<span class="tech-sum">' + esc(summary(e)) + '</span></span><span class="tech-chev" aria-hidden="true">▾</span></button>' +
      '<span class="tech-actions">' + SharedIcon.button('duplicate', 'Duplicate this technology', 'tech-dup') + SharedIcon.button('trash', 'Remove this technology', 'tech-del') + '</span></div>';
    if(open){
      html += '<div class="tech-body field-stack"><div class="field-row inline"><div class="field-label">Name</div><input class="txt-input" type="text" data-k="name" maxlength="40" value="' + esc(CX.nameOf(e)) + '"/></div>';
      var group = null, printed = null;
      FIELDS.forEach(function(f){
        if(f.group) group = f.group;
        if(!shown(e, f)) return;
        if(group && group !== printed){ html += '<div class="tech-sub">' + group + '</div>'; printed = group; }
        html += fieldHtml(e, f);
      });
      html += derivedHtml(e) + '</div>';
    }
    return html + '</div>';
  }
  function derivedHtml(e){
    var o = plan(), C = cur(), bits = [];
    if(e.build && e.capex > 0){
      var a = CX.annuity(o.rate / 100, e.life);
      bits.push('A new kW costs <b>' + F.money(e.capex * a + e.fom, C) + '</b> a year to own at ' + F.rate(o.rate) + '%');
      if(e.learn) bits.push('<b>' + F.money(e.capex * Math.pow(1 + e.learn, o.end - o.start), C) + '/kW</b> to build by ' + o.end);
    }
    if(e.kind === 'store') bits.push('<b>' + fmtField(e.hours) + ' h</b> of energy for every MW, ' + F.pct(100 * Math.sqrt(e.rte)) + '% efficient each way' + (e.capex > 0 ? ', ' + F.money(e.capex / e.hours, C) + ' a kWh' : ''));
    if(isPvWind(e) && CX.isCustom(e.prof)) bits.push('its file gives a capacity factor of <b>' + F.pct(100 * CX.avail(e, CX.sample(app.model, o)).cf) + '%</b> over the year');
    var text = bits.join('; ');
    return bits.length ? '<p class="derived tech-derived">' + text.charAt(0).toUpperCase() + text.slice(1) + '.</p>' : '';
  }
  function renderTechs(){
    var list = $('techList');
    if(!app.model.tech.length){ list.innerHTML = '<p class="note">No technologies yet. Add one below.</p>'; return; }
    list.innerHTML = app.model.tech.map(cardHtml).join('');
    SharedIcon.hydrate(list);
    attachPlaces(list);
    drawProfiles();
  }
  // Each place field searches as it is typed in (re-weather.js), near the place it has.
  function attachPlaces(root){
    if(!window.REW) return;
    Array.prototype.forEach.call(root.querySelectorAll('input[data-lk="place"]'), function(input){
      var scope = scopeOf(input), box = input.parentNode.querySelector('.combo-list');
      input.__rewH = REW.placeField(input, box, function(at){ pickPlace(scope, at); }, function(){ var x = profAt(scope); return x && CX.isLoc(x.p) ? x.p.loc : null; });
    });
  }
  // The list drawn again with the field being typed in, or the button pressed, still in hand.
  function refreshTechs(){
    var a = document.activeElement, card = a && a.closest && a.closest('.tech-card'), keep = null;
    if(card){
      var attr = ['data-k', 'data-lk', 'data-pk', 'data-act'].filter(function(k){ return a.hasAttribute(k); })[0];
      if(attr) keep = { id: card.getAttribute('data-id'), sel: '[' + attr + '="' + a.getAttribute(attr) + '"]', text: a.tagName === 'INPUT' && a.type === 'text', val: a.value, s0: a.selectionStart, s1: a.selectionEnd };
    }
    renderTechs();
    if(!keep) return;
    var el = document.querySelector('.tech-card[data-id="' + keep.id + '"] ' + keep.sel);
    if(!el) return;
    if(keep.text) el.value = keep.val;
    el.focus({ preventScroll: true });
    if(keep.text) try { el.setSelectionRange(keep.s0, keep.s1); } catch(e){}
  }

  /* ── Based on location: NASA POWER's weather, worked into the plan's seasons ──
     A farm Based on location runs on its hours (prof.ts) once they are worked
     out for seasons dated as the plan's climate dates them, at the sampling its
     daily variability asks for (CX.locFits). ensureLoc works them out for each
     farm whose hours do not fit: at once when its weather is here (fetched this
     visit, or kept from the last few) and its clock known, else once the zone
     at the place and the weather have come. It sets the farm's capacity factor
     to the weather year's, which it runs at as the climate's until its hours
     fit. Run plan waits for them. A fetch that failed is tried again when the
     reader asks, or the location, the climate's seasons or the sampling change. */
  function locSig(e, climate){
    var l = REW.read(e.prof.loc, e.kind);
    l.zone = '';
    return REW.sig(l, e.kind) + '|' + CX.seasonSig(climate) + '|' + (e.prof.dv ? 'week' : 'day');
  }
  function locApply(e, loc, climate, wx){
    var y = REW.year(wx, loc, e.kind), gaps = REW.gaps(wx, loc, e.kind);
    if(gaps > y.v.length / 4) throw new Error('NASA POWER has no ' + (e.kind === 'pv' ? 'sunlight' : 'wind') + ' for ' + Math.round(100 * gaps / y.v.length) + '% of ' + loc.yr + ' here.');
    var mean = REW.mean(y.v);
    e.prof.ts = CX.locTs(y.v, loc.yr, climate, e.prof.dv);
    e.prof.lb = climate;
    e.cf = Math.round(Math.min(0.95, Math.max(0.01, mean)) * 1e4) / 1e4;
    locInfo[e.id] = { cf: mean, gaps: gaps };
  }
  function ensureLoc(){
    if(!window.REW) return;
    var climate = plan().climate;
    app.model.tech.forEach(function(e){
      if(!isPvWind(e) || !CX.isLoc(e.prof) || CX.locFits(e.prof, climate)) return;
      var sig = locSig(e, climate), job = locJob[e.id];
      if(job && job.sig === sig) return;
      job = locJob[e.id] = { sig: sig, busy: true, err: '' };
      var loc = REW.read(e.prof.loc, e.kind), z = loc.tz !== '' || loc.zone ? loc.zone : REW.zoneCached(loc.lat, loc.lon), wx = REW.have(loc);
      // The zone found is kept with the place, so a link opens on the same clock.
      var setZone = function(zone){
        if(!zone || loc.tz !== '' || loc.zone) return;
        loc.zone = zone;
        var cur = REW.read(e.prof.loc, e.kind); cur.zone = zone; e.prof.loc = REW.compact(cur, e.kind);
      };
      if(wx && z !== undefined){
        setZone(z);
        try { locApply(e, loc, climate, wx); } catch(err){ job.err = err.message; }
        job.busy = false;
        return;
      }
      job.p = (z === undefined ? REW.findZone(loc.lat, loc.lon) : Promise.resolve(z)).then(function(zone){
        if(locJob[e.id] === job) setZone(zone);
        return REW.weather(loc);
      }).then(function(got){
        if(locJob[e.id] !== job || techFor(e.id) !== e || !CX.isLoc(e.prof) || locSig(e, plan().climate) !== sig) return;
        locApply(e, loc, climate, got);
      }).then(null, function(err){ job.err = err && err.message || String(err); }).then(function(){
        job.busy = false;
        if(locJob[e.id] !== job) return;
        shareMemo = {};
        changed();
        refreshTechs();
      });
    });
  }
  // Once every fetch under way is in; null when none is.
  function locWait(){
    ensureLoc();
    var ps = Object.keys(locJob).map(function(k){ return locJob[k]; }).filter(function(j){ return j.busy && j.p; }).map(function(j){ return j.p; });
    return ps.length ? Promise.all(ps) : null;
  }
  // How often each wind blows at a wind farm's hub, once its weather is here.
  var shareMemo = {};
  function windShare(e, loc){
    var k = REW.sig(loc, 'wind');
    if(!Object.prototype.hasOwnProperty.call(shareMemo, k)){ var wx = REW.have(loc); shareMemo[k] = wx ? REW.windShare(wx, loc) : null; }
    return shareMemo[k];
  }
  function techOf(el){ var c = el.closest('.tech-card'); if(!c) return null; var id = +c.getAttribute('data-id'); return app.model.tech.filter(function(e){ return e.id === id; })[0] || null; }
  $('techList').addEventListener('click', function(ev){
    var e = techOf(ev.target);
    if(!e) return;
    if(ev.target.closest('.tech-del')){
      app.model.tech = app.model.tech.filter(function(x){ return x !== e; });
      if(app.open === e.id) app.open = null;
      renderTechs(); changed(); return;
    }
    if(ev.target.closest('.tech-dup')){
      if(app.model.tech.length >= CX.MAX_TECH){ alert('This tool plans up to ' + CX.MAX_TECH + ' technologies.'); return; }
      var c = JSON.parse(JSON.stringify(e));
      c.id = app.model.next++;
      c.name = CX.nameOf(e) + ' copy';
      app.model.tech.splice(app.model.tech.indexOf(e) + 1, 0, c);
      app.open = c.id;
      renderTechs(); changed(); return;
    }
    if(ev.target.closest('.tech-toggle')){
      app.open = app.open === e.id ? null : e.id;
      renderTechs(); return;
    }
    var seg = ev.target.closest('.seg-btn');
    if(seg){
      var g = seg.closest('.seg-group'), k = g.getAttribute('data-k');
      if(k === 'kind' && e.kind !== seg.getAttribute('data-val')){ e.kind = seg.getAttribute('data-val'); newKindHours(e); renderTechs(); changed(); }
    }
  });
  /* Hours worked out for one kind never run another: a place's are worked out
     again for the new kind, and a file's are kept to pick again under Custom
     while the farm follows the climate's shape. */
  function newKindHours(e){
    var p = e.prof, sc = String(e.id);
    if(!p) return;
    delete lastLoc[sc]; delete locJob[e.id]; delete locInfo[e.id];
    if(CX.isLoc(p)){
      if(window.REW && isPvWind(e)) p.loc = REW.compact(REW.read(p.loc, e.kind), e.kind);
      p.ts = null; p.lb = '';
    } else if(CX.isCustom(p)){
      lastTs[sc] = p.ts; p.base = ''; p.ts = null;
    }
  }
  function readInput(e, el){
    var k = el.getAttribute('data-k'), f = FIELDS.filter(function(x){ return x.k === k; })[0];
    if(k === 'name'){
      e.name = String(el.value).slice(0, 40).trim();
      if(e.name === CX.autoName(e)) e.name = '';
      return 'name';
    }
    if(!f) return null;
    if(f.kind === 'toggle'){ e[k] = el.checked ? 1 : 0; return 'struct'; }
    var raw = String(el.value).trim();
    if(f.kind === 'year' || (f.zeroBlank && raw === '')){ var y = CX.num(raw); e[k] = raw === '' || !isFinite(y) ? 0 : Math.round(y); if(f.kind === 'year' && (e[k] < 1900 || e[k] > 2200)) e[k] = 0; return k === 'exist' ? 'struct' : 'value'; }
    var v = CX.num(raw);
    if(!isFinite(v)) return null;
    v = v / (f.scale || 1);
    var sp = CX.SPEC[k];
    if(sp && sp[0] === 'n') v = Math.min(sp[2], Math.max(sp[1], v));
    var before = e[k];
    e[k] = v;
    // A field that shows or hides others redraws the card once the number settles.
    return (k === 'exist' && (before > 0) !== (v > 0)) || (k === 'unit' && (before > 0) !== (v > 0)) ? 'struct' : 'value';
  }
  $('techList').addEventListener('input', function(ev){
    var el = ev.target, e = techOf(el);
    if(!e || !el.hasAttribute('data-k')) return;
    var kind = readInput(e, el);
    if(!kind) return;
    var head = el.closest('.tech-card').querySelector('.tech-head');
    head.querySelector('.tech-name').textContent = CX.nameOf(e);
    if(el.getAttribute('data-k') === 'name') head.querySelector('.tech-ico').innerHTML = techIcon(e);
    head.querySelector('.tech-sum').textContent = summary(e);
    var d = el.closest('.tech-body').querySelector('.tech-derived'), tmp = document.createElement('div');
    tmp.innerHTML = derivedHtml(e);
    if(d && tmp.firstChild) d.innerHTML = tmp.firstChild.innerHTML;
    if(kind === 'struct' && el.type === 'checkbox') renderTechs();
    changed();
  });
  $('techList').addEventListener('change', function(ev){
    var el = ev.target, e = techOf(el);
    if(!e || !el.hasAttribute('data-k') || el.type === 'checkbox') return;
    var k = el.getAttribute('data-k');
    if(k === 'exist' || k === 'unit') renderTechs();
  });
  // + Add: a menu of technologies, each with typical costs to start from.
  (function(){
    var menu = $('addMenu'), btn = $('addTechBtn');
    menu.innerHTML = CX.NEW_ORDER.map(function(k){
      var t = CX.NEW[k];
      return '<button type="button" class="add-opt" data-key="' + k + '"><span class="tech-ico">' + techIcon(t) + '</span>' + esc(t.name) + '</button>';
    }).join('');
    function show(on){ menu.hidden = !on; btn.setAttribute('aria-expanded', String(on)); }
    btn.addEventListener('click', function(){ show(menu.hidden); });
    menu.addEventListener('click', function(ev){
      var b = ev.target.closest('.add-opt');
      if(!b) return;
      if(app.model.tech.length >= CX.MAX_TECH){ alert('This tool plans up to ' + CX.MAX_TECH + ' technologies.'); return; }
      var t = CX.newTech(app.model, b.getAttribute('data-key'));
      app.model.tech.push(t);
      app.open = t.id;
      show(false);
      renderTechs(); changed();
      var card = document.querySelector('.tech-card[data-id="' + t.id + '"]');
      if(card) card.scrollIntoView({ block: 'nearest' });
    });
    document.addEventListener('click', function(ev){ if(!menu.hidden && !ev.target.closest('.add-tech')) show(false); });
  })();

  /* ── The Run gate ──
     One run takes from a fraction of a second to a minute, so the page never
     re-solves on its own: a change steps the results back and lights the button. */
  function solveKey(){ return JSON.stringify(CX.compact(app.model)) + '|' + JSON.stringify(plan()); }
  function isStale(){ return !app.res || solveKey() !== app.solvedKey; }
  var running = false, runQueued = null, queuedResolve = null, current = null;
  // The solve in hand and any queued behind it, done when they are; first any weather it waits for.
  function solved(){ return locWaiting || (running ? (runQueued || current) : Promise.resolve()); }
  /* Run plan is on while there is something to run: an input moved, nothing is
     solved yet, or a farm's weather did not come and a run would ask again. It
     says aria-busy while it works, which is not the same as being off. */
  function busyBtn(text){
    $('runBtn').setAttribute('aria-busy', String(!!text));
    $('runBtn').textContent = text || '▶ Run plan';
    syncBtns();
  }
  function syncBtns(){
    var busy = running || !!locWaiting, late = app.res && app.res.validation && app.res.validation.warnings.some(function(x){ return x.wait; });
    $('runBtn').disabled = busy || (!isStale() && !late);
    if(report) report.sync();
  }
  var report = window.ToolReport && !EMBED ? ToolReport.attach({
    tool: 'capacity-expansion-planner', button: $('reportBtn'), files: ['report-eq.js', 'report.js'],
    staleTitle: 'The plan changed. Run it again to report on it.',
    state: function(){ return !shownResults() ? 'none' : running || locWaiting ? 'busy' : isStale() ? 'stale' : 'ready'; },
    data: function(){ return { res: app.res, model: solvedModel(), cur: cur() }; }
  }) : null;
  function updateStale(){
    var stale = !running && isStale();
    syncBtns();
    document.body.classList.toggle('is-stale', stale && !!app.res);
    $('runBtn').classList.toggle('needs-run', stale);
    $('staleNote').textContent = app.res ? 'The plan changed. Press Run plan to solve it.' : 'Press Run plan to solve it.';
    if(!app.res) document.body.classList.toggle('is-stale', false);
  }
  function changed(){
    ensureLoc();
    syncForm();
    updateStale();
    renderChecks(CX.validate(app.model, plan()));
    if(persist) persist.schedule();
  }
  /* A farm Based on location whose weather is still coming holds the run
     until it is in, and its hours with it. */
  var locWaiting = null;
  function run(){
    var w = locWaiting || locWait();
    if(!w) return solveNow();
    if(!locWaiting){
      locWaiting = w.then(function(){
        locWaiting = null;
        busyBtn('');
        return run();
      });
      busyBtn('▶ Fetching weather…');
    }
    return locWaiting;
  }
  function solveNow(){
    if(running){
      if(!runQueued) runQueued = new Promise(function(r){ queuedResolve = r; });
      return runQueued;
    }
    var model = CX.load(CX.compact(app.model)), o = plan(), key = solveKey();
    running = true;
    busyBtn('▶ Solving…');
    var v = CX.validate(model, o);
    renderChecks(v);
    setVerdictBusy(o, model);
    // A plan solved before (a Quick Start, or this reader's own) opens solved.
    var fresh = false;
    var job = v.errors.length ? Promise.resolve({ report: { ok: false, error: '', blocked: v.errors } })
      : solves.get(key).then(function(hit){
        if(hit){ warm(); return hit; }
        fresh = true;
        return call({ model: CX.compact(model), opts: o }).then(function(d){ return d.res; });
      });
    return current = job.then(function(res){
      if(fresh) solves.put(key, res);
      res.validation = v;
      app.res = res;
      app.resModel = model;
      app.solvedKey = key;
      try { performance.mark('cx-solved'); } catch(e){}
    }, function(err){
      app.res = { report: { ok: false, error: 'The optimisation engine could not load. Check your connection and press Run plan again.' } };
      app.solvedKey = null;
      if(window.console) console.warn(err);
    }).then(function(){
      running = false;
      busyBtn('');
      showResults();
      updateStale();
      if(runQueued){ var q = queuedResolve; runQueued = null; queuedResolve = null; solveNow().then(q); }
      return app.res;
    });
  }
  app.run = run;
  $('runBtn').addEventListener('click', function(){ run(); });
  document.addEventListener('keydown', function(ev){ if((ev.ctrlKey || ev.metaKey) && ev.key === 'Enter'){ ev.preventDefault(); if(!$('runBtn').disabled || running) run(); } });

  /* An AI link written with run=0 (SharedAgent) opens the plan without solving it: the
     reader presses Run plan. The hash is read here, before the loader takes it off the
     address, and the hold ends once the link has been applied. With no such link nothing
     is held and every plan that is put on screen is solved, as ever. */
  var holdRun = (function(){
    if(!window.SharedAgent || !SharedAgent.link) return false;
    var hold = false;
    String(window.location.hash).replace(/^#/, '').split('&').forEach(function(part){
      var eq = part.indexOf('='), k, v;
      try {
        k = decodeURIComponent(eq < 0 ? part : part.slice(0, eq)).trim().replace(/^amp;/, '');
        v = eq < 0 ? '' : decodeURIComponent(part.slice(eq + 1));
      } catch(e){ return; }
      if(k === 'run') hold = /^\s*(0|false|no|off)\s*$/i.test(v);
    });
    return hold;
  })();
  if(holdRun) SharedAgent.done.then(function(){ holdRun = false; });
  // A plan has just been put on screen (a Quick Start, a file, a Share or AI link): solve it, unless the link held the run.
  function opened(){
    if(!holdRun) return run();
    renderChecks(CX.validate(app.model, plan()));
    showResults();
    updateStale();
    return solved();
  }

  /* ── Checks: what stops a run, and what the run will do ── */
  function renderChecks(v){
    // A farm whose weather is on its way says so in its own card.
    var warn = v.warnings.filter(function(x){ return !(x.wait && locJob[x.id] && locJob[x.id].busy); });
    var items = v.errors.map(function(x){ return '<li class="err">' + esc(x.msg) + '</li>'; })
      .concat(warn.map(function(x){ return '<li>' + esc(x.msg) + '</li>'; }));
    $('issueList').innerHTML = items.join('');
    $('checksCard').hidden = !items.length;
  }

  /* ── The answer ── */
  function shownResults(){ return app.res && app.res.report && app.res.report.ok ? app.res : null; }
  function setVerdictBusy(o, model){
    if(app.res && app.res.report && app.res.report.ok) return;
    SharedVerdict.set('verdict', { tone: '', title: 'Solving the plan for ' + o.start + ' to ' + o.end + '…', body: 'PSA.js builds the multi-year problem and HiGHS solves it in your browser.' });
  }
  function list(parts){ return parts.length < 2 ? parts.join('') : parts.slice(0, -1).join(', ') + ' and ' + parts[parts.length - 1]; }
  // The model the results were solved for, so a plan edited since still reads them right.
  function solvedModel(){ return app.res && app.resModel ? app.resModel : app.model; }
  function nameById(id){ var e = solvedModel().tech.filter(function(x){ return x.id === +id; })[0]; return e ? CX.nameOf(e) : '?'; }

  function shedShare(T){
    var s = 0, e = 0;
    T.shedEnergy.forEach(function(v, k){ s += v; e += T.energy[k]; });
    return e > 0 ? s / e : 0;
  }
  // Unserved energy worth a word: more than a thousandth of a percent of demand.
  var SHED_NOTE = 1e-5;
  function sharePct(x){ var p = 100 * x; return p >= 0.1 ? F.pct(p) : String(+p.toPrecision(2)); }
  // The answer in one sentence: how much to build, by when, and what leads it.
  // Present cost, LCOE and clean energy are the cards under it.
  function verdict(res){
    var o = res.report.opts, T = res.totals, years = res.periods, K = years.length;
    var shed = shedShare(T) > SHED_NOTE ? ', leaving ' + sharePct(shedShare(T)) + '% of demand unserved on the toughest days.' : '.';
    if(!(T.built >= 0.5)){
      return { tone: '', title: 'Build nothing: what is in service ' + (shed !== '.' ? 'is the cheapest plan to ' + o.end + shed : 'meets the demand to ' + o.end + '.') };
    }
    var mix = res.order.map(function(id){ return [id, res.tech[id].built.reduce(function(a, b){ return a + b; }, 0)]; })
      .filter(function(x){ return x[1] >= 0.5; }).sort(function(a, b){ return b[1] - a[1]; });
    var lead = mix.length === 1 ? ', all ' + nameById(mix[0][0]) : ', led by ' + list(mix.slice(0, 2).map(function(x){ return nameById(x[0]); }));
    return { tone: '', title: 'Build <span class="v-num">' + F.mw(T.built) + ' MW</span> ' + (K === 1 ? 'in ' : 'by ') + years[K - 1] + lead + shed };
  }
  function showResults(){
    var res = app.res, r = res && res.report;
    if(!r){ clearKpis(); renderCharts(); renderTable(); renderAssumptions(); return; }
    if(r.blocked || !r.ok){
      var why = r.blocked ? r.blocked.map(function(x){ return x.msg; }).join(' ') : (r.error || 'No result.');
      SharedVerdict.set('verdict', { tone: 'warn', title: r.blocked ? 'Not solved: the plan has ' + (r.blocked.length === 1 ? 'a problem' : 'problems') + ' to fix first.' : 'Not solved.', body: esc(why) });
      clearKpis();
      renderCharts(); renderTable(); renderAssumptions();
      return;
    }
    var T = res.totals, C = cur(), K = res.periods.length, last = res.periods[K - 1];
    SharedVerdict.set('verdict', verdict(res));
    // Present cost
    $('mNpv').textContent = F.big(T.npv, C);
    var pv = function(a){ var s = 0; a.forEach(function(v, k){ s += v * res.disc[k]; }); return s; };
    var capex = pv(T.capex), fixed = pv(T.fom), runC = pv(T.vom) + pv(T.co2cost), lost = pv(T.shedCost);
    var o = res.report.opts;
    kpiTips(o);
    $('mNpvSub').textContent = 'At ' + o.start + ' prices, ' + CX.rateWords(o) + ': capital ' + F.big(capex, C) + ', fixed ' + F.big(fixed, C) + ', running ' + F.big(runC, C) +
      (lost > 0.5 ? ', lost load ' + F.big(lost, C) : '') + '.';
    // Levelised cost of energy: present cost over the present value of the energy served
    $('mAvg').textContent = F.price(T.avgCost, C) + '/MWh';
    var a0 = T.served[0] > 0 ? T.cost[0] / T.served[0] : NaN, a1 = T.served[K - 1] > 0 ? T.cost[K - 1] / T.served[K - 1] : NaN;
    var over = 'At ' + o.start + ' prices.';
    $('mAvgSub').textContent = K > 1 ? over + ' A year alone: ' + F.price(a0, C) + ' in ' + res.periods[0] + ', ' + F.price(a1, C) + ' in ' + last + '.' : over;
    // Clean energy in the last year, or the shortfall when there is one
    var shedAll = shedShare(T);
    var clean = T.gen[K - 1] > 0 ? 100 * T.cleanGen[K - 1] / T.gen[K - 1] : NaN;
    $('mCleanLabel').innerHTML = '<span class="tip-wrap">Clean energy in ' + last + ' <i class="tip-icon" data-tip="The share of that year’s generation from plants that emit no CO2. Storage moves energy, so it is not counted.">?</i></span>';
    $('mClean').textContent = F.pct(clean) + '%';
    $('mCleanSub').textContent = 'CO2 ' + F.co2(T.emis[0]) + ' in ' + res.periods[0] + (K > 1 ? ', ' + F.co2(T.emis[K - 1]) + ' in ' + last : '') + '.' +
      (shedAll > SHED_NOTE ? ' Unserved: ' + sharePct(shedAll) + '% of demand.' : '');
    renderCharts();
    renderTable();
    renderAssumptions();
  }
  function clearKpis(){
    ['mNpv', 'mAvg', 'mClean'].forEach(function(id){ $(id).textContent = '–'; $(id + 'Sub').textContent = ''; });
  }

  /* ── Charts ──
     Each chart's own card, or its panel where two share one: Energy by
     source and, folded under it, the Typical days. */
  var CARD = { cap: 'capCard', energy: 'energyPanel', day: 'dayCard', cost: 'costCard' };
  var CHART_NAME = { cap: 'Capacity and when to build', energy: 'Energy by source', day: 'Typical days', cost: 'Cost by year' };
  var folds = {};
  function display(){ return { cur: cur(), year: app.year }; }
  function syncYearPick(res){
    var sel = $('dayYear');
    if(!res){ sel.innerHTML = ''; return; }
    var want = res.periods.map(function(y, k){ return '<option value="' + k + '">' + y + '</option>'; }).join('');
    if(sel.innerHTML !== want) sel.innerHTML = want;
    app.year = Math.max(0, Math.min(res.periods.length - 1, app.year | 0));
    sel.value = String(app.year);
  }
  function renderCharts(){
    var res = shownResults();
    syncYearPick(res);
    var show = window.CXCharts ? CXCharts.render(res, solvedModel(), display(), function(k){ setYear(k, true); }) : {};
    Object.keys(CARD).forEach(function(k){ $(CARD[k]).hidden = !show[k]; });
    $('energyCard').hidden = !show.energy && !show.day;
  }
  // A folded chart opens before anything is done with it.
  function unfold(k){ var f = folds[k]; if(f && !f.isOpen()) f.open(); }
  // A year clicked on a chart by year opens its typical days.
  function setYear(k, scroll){
    var res = shownResults();
    if(!res) return;
    app.year = Math.max(0, Math.min(res.periods.length - 1, k | 0));
    $('dayYear').value = String(app.year);
    CXCharts.year(app.year);
    if(scroll && !EMBED){
      unfold('energy');
      unfold('day');
      $('dayCard').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }
  $('dayYear').addEventListener('change', function(){ setYear(+this.value); });
  function fileBase(){ return 'capacity-plan'; }
  Object.keys(CARD).forEach(function(k){
    var title = function(){ return CHART_NAME[k] + (k === 'day' && shownResults() ? ', ' + shownResults().periods[app.year] : ''); };
    var file = function(ext){ return fileBase() + '-' + CHART_NAME[k].toLowerCase().replace(/[^a-z]+/g, '-') + '.' + ext; };
    $(k + 'SvgBtn').addEventListener('click', function(){ var b = CXCharts.svg(k, title()); if(b) CXCharts.save(b, file('svg')); });
    $(k + 'PngBtn').addEventListener('click', function(){ CXCharts.png(k, title()).then(function(b){ CXCharts.save(b, file('png')); }); });
    $(k + 'CopyBtn').addEventListener('click', function(){ SharedShare.copyImage(function(){ return CXCharts.png(k, title()); }, this); });
    $(k + 'ZoomBtn').addEventListener('click', function(){ CXCharts.resetZoom(k); });
    /* Every chart but the first folds away under its title, open until the
       reader closes it; the typical days start folded. An embed shows its
       one chart open, whatever this device last chose. */
    if(k === 'cap' || EMBED || !window.SharedFold) return;
    folds[k] = SharedFold.attach($(CARD[k]), {
      key: 'capacityexpansion-planner-' + (k === 'day' ? 'typical-days' : k), open: k !== 'day', text: { show: 'Show chart', hide: 'Hide chart' },
      bodies: (k === 'cost' ? ['#costSub'] : []).concat(k === 'day' ? ['.day-pick'] : [], ['#' + k + 'Legend', '.canvas-wrap', '#' + k + 'Hover']),
      onOpen: function(){ var ch = CXCharts.get(k); if(ch) ch.resize(); }
    });
    // Its Share menu and zoom reset open it first, so an export draws the chart.
    $(CARD[k]).querySelector('.chart-head').addEventListener('click', function(e){
      if(e.target.closest('.btn-cluster') && !e.target.closest('.fold-btn')) unfold(k);
    }, true);
  });

  /* ── Tables ── */
  var tableKind = 'cap';
  function tableData(){
    var res = shownResults(), m = solvedModel(), C = cur(), rows = [], head = ['Technology'], units = '';
    if(!res) return { head: head, rows: rows, units: 'Run the plan to fill the table.' };
    var yrs = res.periods, T = res.totals;
    var techs = m.tech.filter(function(e){ return res.tech[e.id]; });
    var row = function(label, vals, fmt, neg){ rows.push({ cells: [label].concat(vals.map(fmt)), neg: neg || [] }); };
    if(tableKind === 'cap' || tableKind === 'build' || tableKind === 'energy'){
      head = head.concat(yrs.map(String));
      var key = { cap: 'cap', build: 'built', energy: 'gen' }[tableKind];
      techs.forEach(function(e){
        var d = res.tech[e.id];
        row(CX.nameOf(e) + (tableKind === 'energy' && e.kind === 'store' ? ' (discharge)' : ''), d[key], tableKind === 'energy' ? F.gwh : F.mw);
        if(tableKind === 'build' && d.retired.some(function(v){ return v > 1e-6; })) row(CX.nameOf(e) + ' retired', d.retired.map(function(v){ return -v; }), F.mw, yrs.map(function(_, i){ return d.retired[i] > 1e-6 ? i + 1 : -1; }));
      });
      if(tableKind === 'cap'){ row('Total', yrs.map(function(_, k){ var s = 0; techs.forEach(function(e){ s += res.tech[e.id].cap[k]; }); return s; }), F.mw); row('Peak demand', T.peak, F.mw); }
      if(tableKind === 'build') row('Total built', yrs.map(function(_, k){ var s = 0; techs.forEach(function(e){ s += res.tech[e.id].built[k]; }); return s; }), F.mw);
      if(tableKind === 'energy'){
        if(T.shedEnergy.some(function(v){ return v > 1e-3; })) row('Shortfall (load shed)', T.shedEnergy, F.gwh, yrs.map(function(_, i){ return T.shedEnergy[i] > 1e-3 ? i + 1 : -1; }));
        row('Demand', T.energy, F.gwh);
      }
      units = { cap: 'MW in service, storage at its power rating.',
                build: 'MW coming into service; retirements are below zero.',
                energy: 'GWh a year; storage counts what it gives back.' }[tableKind];
    } else if(tableKind === 'cost'){
      head = ['Cost'].concat(yrs.map(String));
      row('Capital (annuities)', T.capex, function(v){ return F.money(v, C); });
      row('Fixed O&M', T.fom, function(v){ return F.money(v, C); });
      row('Fuel and running', T.vom, function(v){ return F.money(v, C); });
      if(T.co2cost.some(function(v){ return v > 0.5; })) row('Carbon', T.co2cost, function(v){ return F.money(v, C); });
      if(T.shedCost.some(function(v){ return v > 0.5; })) row('Lost load cost', T.shedCost, function(v){ return F.money(v, C); });
      row('Total', T.cost, function(v){ return F.money(v, C); });
      row('Levelised cost per MWh', T.cost.map(function(c, k){ return T.served[k] > 0 ? c / T.served[k] : NaN; }), function(v){ return F.price(v, C); });
      row('Discount factor', res.disc, function(v){ return (Math.round(v * 1000) / 1000).toFixed(3); });
      units = moneyNote(res, C, 'Present cost is each Total times its Discount factor, added up: every year discounted to ' + res.periods[0] + ' at a ' + CX.rateWords(res.report.opts) + '.');
    } else {
      head = ['Decision year', 'Years it stands for', 'Peak demand MW', 'Demand GWh', 'Unserved GWh', 'Capacity MW', 'Firm MW after availability, and storage', 'Clean share %', 'CO2', 'Cost a year', 'Levelised cost per MWh'];
      yrs.forEach(function(y, k){
        var cap = 0; techs.forEach(function(e){ cap += res.tech[e.id].cap[k]; });
        rows.push({ cells: [String(y), String(res.years[k]), F.mw(T.peak[k]), F.gwh(T.energy[k]), F.gwh(T.shedEnergy[k]), F.mw(cap), F.mw(T.firm[k]),
          F.pct(T.gen[k] > 0 ? 100 * T.cleanGen[k] / T.gen[k] : NaN), F.co2(T.emis[k]), F.money(T.cost[k], C), F.price(T.served[k] > 0 ? T.cost[k] / T.served[k] : NaN, C)],
          neg: T.shedEnergy[k] > 1e-3 ? [4] : [] });
      });
      units = moneyNote(res, C, CXCharts.undiscounted(res));
    }
    return { head: head, rows: rows, units: units };
  }
  /* A long header goes on two lines, so a column of short figures is not as
     wide as its title: its unit on the second when the rest is short ("Peak
     demand / MW"), else split where the two lines come out most even ("Years
     it / stands for"). The CSV keeps each title on one line. */
  function renderTable(){
    var t = tableData();
    $('tableUnits').innerHTML = t.units;
    var h = '<table><thead><tr>' + t.head.map(function(x){ return '<th>' + SharedTable.head(x) + '</th>'; }).join('') + '</tr></thead><tbody>';
    t.rows.forEach(function(r){
      h += '<tr>' + r.cells.map(function(c, i){ return '<td' + (r.neg.indexOf(i) >= 0 ? ' class="neg"' : '') + '>' + esc(c) + '</td>'; }).join('') + '</tr>';
    });
    $('tableWrap').innerHTML = h + '</tbody></table>';
  }
  $('tableTabs').addEventListener('click', function(e){
    var b = e.target.closest('.seg-btn');
    if(!b) return;
    tableKind = b.getAttribute('data-val');
    Array.prototype.forEach.call(this.querySelectorAll('.seg-btn'), function(x){ x.classList.toggle('active', x === b); });
    renderTable();
  });
  $('csvBtn').addEventListener('click', function(){
    var t = tableData();
    var q = function(s){
      s = String(s).replace(/−/g, '-');
      if(/^[=+\-@\t\r]/.test(s) && !/^[+-]?\d[\d,.]*(e[+-]?\d+)?$/i.test(s)) s = "'" + s;
      return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    };
    var csv = [t.head.map(q).join(',')].concat(t.rows.map(function(r){ return r.cells.map(q).join(','); })).join('\n');
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    a.download = fileBase() + '-' + { cap: 'capacity', build: 'new-build', energy: 'energy', cost: 'costs', year: 'years' }[tableKind] + '.csv';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function(){ URL.revokeObjectURL(a.href); }, 1000);
  });
  if(window.SharedFold) SharedFold.attach($('tablesCard'), { key: 'capacityexpansion-planner', bodies: ['#tableUnits', '#tableWrap'] });

  /* ── What this assumes, from the reader's own plan ── */
  function renderAssumptions(){
    var res = shownResults(), m = res ? solvedModel() : app.model, o = res ? res.report.opts : plan(), C = cur(), li = [];
    var P = CX.periods(o), S = CX.sample(m, o), Cl = CX.CLIMATES[o.climate];
    if(!m.tech.length){ $('assumptions').innerHTML = '<li>Add the plants in service and the technologies that can be built, then press Run plan.</li>'; return; }
    li.push('<strong>' + P.length + ' decision year' + (P.length === 1 ? '' : 's') + ' from ' + o.start + ' to ' + o.end + ',</strong> each standing for the years up to the next at its own demand: ' +
      F.mw(o.peak) + ' MW at the peak in ' + o.start + (o.growth > 0 ? ', growing ' + F.pct(o.growth) + '% a year.' : o.growth < 0 ? ', falling ' + F.pct(-o.growth) + '% a year.' : ', flat from year to year.'));
    var L = m.load, fileLoad = CX.isCustom(L), per = { day: 'one typical day', day2: 'a weekday and a weekend day', week: 'a typical week' }[S.sample];
    li.push('<strong>Each year is run hour by hour over ' + per + ' a season</strong> of a ' + (Cl.peaks ? 'temperate' : 'tropical') + ' climate (' +
      (fileLoad ? CX.list(Cl.seasons.map(function(s){ return s.name.toLowerCase(); })) + ', at the levels of the load profile’s file' :
        Cl.seasons.map(function(s){ return s.name.toLowerCase() + ' at ' + Math.round(s.dem * 100) + '% of the peak'; }).join(', ')) + '), each hour weighted by the hours of the year it stands for.');
    // The load profile, as it runs.
    if(fileLoad) li.push('<strong>Demand follows its file</strong>: ' + describe(L.ts, o.climate) + (L.ts.pk ? ', and its own still, overcast peak day' : '') + ', its highest hour the peak.');
    else {
      var pf = CX.PROFILES[CX.loadBase(L)], days = '';
      if(L.dv && L.dm === 'week') days = ', each day of the week at its own level (' + CX.loadWeek(L).map(function(v, i){ return CX.DAYS[i] + ' ' + Math.round(v * 100) + '%'; }).join(', ') + ')';
      else if(L.dv) days = ', a weekday at ' + Math.round(CX.loadDays2(L)[0] * 100) + '% and a weekend day at ' + Math.round(CX.loadDays2(L)[1] * 100) + '%' + (pf.w ? ' of its own weekend shape' : '');
      li.push('<strong>Demand follows the ' + esc(pf.label) + ' profile' + (Array.isArray(L.hrs) ? ', edited,' : '') + '</strong> through each day' + (days || ', the same every day of the week') + '.');
    }
    if(o.stress) li.push('<strong>A still, overcast day at the peak</strong> stands for ' + CX.STRESS.days + ' days of ' + S.peakSeason.toLowerCase() + ', with a quarter of the sun and a tenth of the wind.');
    li.push('<strong>One copper-plate bus:</strong> every plant can serve every load, with no grid limits or losses, and every hour is known in advance.');
    li.push('<strong>All money is at ' + o.start + ' prices,</strong> the costs you enter and every result: the plan has no inflation, so ' + (o.rateMode === 'nominal' ? 'the ' + F.rate(o.nomRate) + '% nominal discount rate, less ' + F.rate(o.inflation) + '% inflation, is a real ' + F.rate(o.rate) + '%, (1 + nominal) ÷ (1 + inflation) − 1' : 'the ' + F.rate(o.rate) + '% discount rate is a real one') + '. Every year’s cost is discounted to ' + o.start + ' at it' +
      (o.rate > 0 ? ', so a cost in ' + (o.start + 10) + ' counts ' + inTen(o) + ' of the same cost in ' + o.start + '.' : '.'));
    li.push('<strong>Capital is paid as an annuity at ' + F.rate(o.rate) + '% a year</strong> over each plant’s life, only for its years inside the plan' +
      (o.rate > 0 ? '. The first payment falls in the year it enters service, so a plant that lives out its life inside the plan pays ' + String(+(1 + o.rate / 100).toFixed(4)) + ' times its overnight cost, valued in the year it is built: in effect a year’s interest at the discount rate.' : '.'));
    if(o.step > 1) li.push('<strong>A decision year counts in whole:</strong> a plant in service in it runs, and is paid for, in every year it stands for, so a retirement or a life that ends partway through a step runs on to the step’s end.');
    var sol = m.tech.filter(function(e){ return isPvWind(e) && (e.exist > 0 || e.build); });
    var placed = window.REW ? sol.filter(function(e){ return CX.locFits(e.prof, o.climate); }) : [];
    var own = sol.filter(function(e){ return !CX.isCustom(e.prof) && placed.indexOf(e) < 0; }), filed = sol.filter(function(e){ return CX.isCustom(e.prof); });
    var weather = own.filter(function(e){ return e.prof.dv && S.sample === 'week'; });
    if(own.length) li.push('<strong>Solar and wind follow the climate’s sun and wind</strong> through each typical day' + (weather.length ? ', with ' + list(weather.map(function(e){ return esc(CX.nameOf(e)); })) + ' over a week of weather,' : '') +
      ' scaled so a year gives ' + list(own.map(function(e){ return esc(CX.nameOf(e)) + ' ' + F.pct(100 * e.cf) + '%'; })) + ' of its rating × 8,760 h. Output may be spilled.');
    if(filed.length) li.push('<strong>' + list(filed.map(function(e){ return esc(CX.nameOf(e)); })) + ' follow' + (filed.length === 1 ? 's its file' : ' their files') + '</strong>, as a share of the rating each hour: ' +
      list(filed.map(function(e){ return esc(CX.nameOf(e)) + ' a capacity factor of ' + F.pct(100 * CX.avail(e, S).cf) + '%'; })) + '. Output may be spilled.');
    // Based on location: where and when, then how the weather becomes each farm's output.
    if(placed.length){
      var at = function(e){ return REW.read(e.prof.loc, e.kind); }, nm = function(e){ return esc(CX.nameOf(e)); };
      var wk = placed.filter(function(e){ return e.prof.dv; });
      li.push('<strong>' + list(placed.map(nm)) + ' follow' + (placed.length === 1 ? 's' : '') + ' NASA POWER’s hourly weather where ' + (placed.length === 1 ? 'it stands' : 'they stand') + '</strong>, on the clock there: ' +
        list(placed.map(function(e){ var l = at(e); return nm(e) + ' at ' + esc(l.name || REW.coordText(l.lat, l.lon)) + ' in ' + l.yr + ', a capacity factor of ' + pct1(e.cf) + '%'; })) +
        '. Each season is ' + (!wk.length ? 'its months’ mean day' : wk.length === placed.length ? 'seven days in a row from its months, the run nearest the season’s mean and spread' :
          'its months’ mean day, or for ' + list(wk.map(nm)) + ' seven days in a row from them, the run nearest the season’s mean and spread') +
        ', and every decision year runs the same year of weather. Output may be spilled.');
      var pvs = placed.filter(function(e){ return e.kind === 'pv'; }), wds = placed.filter(function(e){ return e.kind === 'wind'; });
      var rig = function(l){ return l.trk === 'fix' ? 'panels fixed at ' + REW.tiltOf(l) + '° facing the equator' : l.trk === '2ax' ? 'dual-axis trackers' : 'single-axis trackers turning up to 60° each way, backtracking'; };
      if(pvs.length) li.push('<strong>Solar from the weather</strong> takes each hour’s sunlight on the ground and its diffuse part, with the sun’s place every 10 minutes, onto ' +
        list(pvs.map(function(e){ var l = at(e); return nm(e) + '’s ' + rig(l) + ' at a DC:AC ratio of ' + l.ilr; })) +
        '. The cells lose 0.35% of their power for each °C above 25 °C, warmed by the sun and cooled by the wind; 14% is lost on the DC side and 4% in the inverters, which clip anything above their rating.');
      if(wds.length) li.push('<strong>Wind from the weather</strong> takes NASA’s wind at 50 m to the hub with each hour’s own shear from 10 m, corrected to the air’s density, through ' +
        list(wds.map(function(e){ var l = at(e); return nm(e) + '’s turbines at a ' + l.hub + ' m hub, cutting in at ' + l.ci + ' m/s, rated at ' + l.vr + ' m/s and cutting out at ' + l.co + ' m/s'; })) +
        '. A farm’s turbines meet a spread of winds, so the curve is smoothed, and 15% is lost to wakes, outages and the electrical system.');
    }
    var firm = m.tech.filter(function(e){ return e.kind === 'firm' && (e.exist > 0 || e.build); });
    if(firm.some(function(e){ return e.avail < 1; })) li.push('<strong>Firm plants give at most their availability in any hour</strong>: ' + list(firm.filter(function(e){ return e.avail < 1; }).map(function(e){ return CX.nameOf(e) + ' ' + F.pct(100 * e.avail) + '%'; })) + '. They can run anywhere from zero to that, with no start-up costs or minimum output.');
    else if(firm.length) li.push('<strong>Firm plants can run anywhere from zero to their rating</strong> in any hour, with no start-up costs, minimum output or outages.');
    var st = m.tech.filter(function(e){ return e.kind === 'store' && (e.exist > 0 || e.build); });
    if(st.length) li.push('<strong>Storage loses its round-trip efficiency</strong> half on the way in and half on the way out, carries its charge from one typical day into the next, and ends each year where it started.');
    if(m.tech.some(function(e){ return e.build && e.learn; })) li.push('<strong>Capital costs change every year,</strong> compounded from ' + o.start + ': ' + list(m.tech.filter(function(e){ return e.build && e.learn; }).map(function(e){ return CX.nameOf(e) + ' ' + (e.learn > 0 ? '+' : '−') + F.pct(Math.abs(100 * e.learn)) + '%'; })) + ' a year.');
    if(m.tech.some(function(e){ return e.build && e.unit > 0; })) li.push('<strong>Some plants come in whole units,</strong> so the plan is a mixed-integer problem, solved to within ' + (o.gap * 100) + '% of the best possible cost.');
    if(m.tech.some(function(e){ return e.build && e.max > 0; })) li.push('<strong>Build limits hold at every decision year</strong>, existing capacity included: ' + list(m.tech.filter(function(e){ return e.build && e.max > 0; }).map(function(e){ return CX.nameOf(e) + ' ' + F.mw(e.max) + ' MW'; })) + '.');
    if(o.carbon > 0) li.push('<strong>Carbon is priced at ' + F.money(o.carbon, C) + ' a tonne</strong> in ' + o.start + (o.carbonGrow > 0 ? ', rising ' + F.pct(o.carbonGrow) + '% a year to ' + F.money(CX.carbonAt(o, P[P.length - 1].year), C) + ' in ' + P[P.length - 1].year : '') + '.');
    if(o.netZero) li.push('<strong>No CO2 from ' + o.nzYear + ':</strong> from that decision year on, no plant that emits may run.');
    if(o.shed) li.push('<strong>Demand may go unserved at ' + F.money(o.voll, C) + ' per MWh</strong> when that is cheaper than building for it.');
    else li.push('<strong>Every MW of demand must be served:</strong> with no load shedding, a plan that cannot is infeasible.');
    li.push('<strong>No reserve margin is held</strong> beyond what the typical days need, and plants can be retired only on their own dates.');
    $('assumptions').innerHTML = li.map(function(x){ return '<li>' + x + '</li>'; }).join('');
  }

  /* ── Quick Start ── */
  function applyPreset(key){
    var p = CX.PRESETS[key];
    if(!p) return;
    resetForm();
    // A Quick Start's costs are in US dollars, and its technologies open simple.
    $('cxCur').value = '$';
    $('cxDetail').value = 'simple';
    var f = p.fields || {};
    Object.keys(f).forEach(function(k){ setField(k, f[k]); });
    app.model = CX.load(p.plan);
    app.open = null;
    app.year = 0;
    customPick = {}; lastTs = {}; fileMsg = {}; locPick = {}; lastLoc = {}; locJob = {}; locInfo = {};
    app.res = null; app.solvedKey = null;
    ensureLoc();
    syncForm();
    renderLoadProf();
    renderTechs();
    if(persist) persist.save();
    Array.prototype.forEach.call(document.querySelectorAll('.quick-start-btn'), function(b){ b.classList.toggle('active', b.getAttribute('data-preset') === key); });
    return opened();
  }
  Array.prototype.forEach.call(document.querySelectorAll('.quick-start-btn'), function(b){
    b.addEventListener('click', function(){ applyPreset(b.getAttribute('data-preset')); });
  });

  /* ── Theme ── */
  $('themeToggle').addEventListener('click', function(){
    document.body.classList.toggle('light');
    this.textContent = document.body.classList.contains('light') ? '🌙 Dark' : '☀️ Light';
    renderTechs();
    if(app.res) renderCharts();
  });

  /* ── Tabs ── */
  function showTab(nm){
    Array.prototype.forEach.call(document.querySelectorAll('.ctrl-tab'), function(b){ b.classList.toggle('active', b.getAttribute('data-tab') === nm); });
    Array.prototype.forEach.call(document.querySelectorAll('.ctrl-panel'), function(p){ p.classList.toggle('active', p.id === 'tab-' + nm); });
  }
  Array.prototype.forEach.call(document.querySelectorAll('.ctrl-tab'), function(b){
    b.addEventListener('click', function(){ showTab(b.getAttribute('data-tab')); });
  });

  /* ── The form's own events ── */
  if(window.SharedSeg){
    SharedSeg.fromSelect($('cxStep'), { ariaLabel: 'Years between decisions', labelOf: function(o){ return o.textContent; } });
    var detailSeg = SharedSeg.fromSelect($('cxDetail'), { ariaLabel: 'Detail', labelOf: function(o){ return o.textContent; } });
    // Beside its label it keeps its own size.
    if(detailSeg) detailSeg.group.setAttribute('data-seg-fit', 'off');
    var rateSeg = SharedSeg.fromSelect($('cxRateMode'), { ariaLabel: 'Discount rate as', labelOf: function(o){ return o.textContent; } });
    if(rateSeg) rateSeg.group.setAttribute('data-seg-fit', 'off');
  }
  /* Switching how the discount rate is typed keeps the rate the plan runs on,
     to the slider's tenth: Nominal starts from the real rate and inflation,
     Real from the real rate the nominal one comes to. (Before changed, below.) */
  $('cxRateMode').addEventListener('change', function(){
    var infl = +$('cxInflation').value;
    if(this.value === 'nominal') $('cxNomRate').value = String(+((100 + +$('cxRate').value) * (100 + infl) / 100 - 100).toFixed(1));
    else $('cxRate').value = String(+CX.realRate(+$('cxNomRate').value, infl).toFixed(1));
  });
  $('cxDetail').addEventListener('change', function(){ renderTechs(); });
  $('cxStart').addEventListener('change', function(){ renderTechs(); });
  $('cxCur').addEventListener('change', function(){ renderTechs(); if(app.res) showResults(); });
  // The Style template: every chart's colours and typeface. It changes no result, so nothing is solved again.
  if(window.FirmStyles){
    FirmStyles.bind($('cxStyle'));
    $('cxStyle').addEventListener('change', function(){ FirmStyles.sync(); if(app.res) renderCharts(); });
  }
  Object.keys(FIELD).forEach(function(k){
    var el = $(FIELD[k]);
    el.addEventListener('input', changed);
    el.addEventListener('change', changed);
  });

  /* ── Mini cache, scenario files and Share links ── */
  var persist = null, restoredAtLoad = false;
  persist = Persist.init('capacityexpansion-planner', {
    extra: {
      save: function(){ return CX.compact(app.model); },
      // Something that is not a saved plan at all leaves the one on screen.
      restore: function(d){ if(!d || typeof d !== 'object') return; app.model = CX.load(d); restoredAtLoad = !persist; }
    },
    // A scenario file or a Share link: the whole plan is replaced and solved.
    // (The mini cache restores inside init, before persist exists; start-up below handles that.)
    onRestore: function(saved){ upgradeSaved(saved); if(persist) return afterRestore(); }
  });
  /* A plan saved before v2 kept its load profile and its sampling in the
     form (Load profile and Each season, which no longer save): read them
     from what was saved, so the cache, a file and a link all open on the
     plan they held. A blob with no plan in it applies them to the plan on
     screen. */
  function upgradeSaved(saved){
    var f = saved && (saved.__fields || saved), x = saved && saved.__extra;
    if(!f || typeof f !== 'object') return;
    if(x && typeof x === 'object' && !Array.isArray(x) && CX.num(x.v) >= 2) return;
    CX.upgrade(app.model, { profile: f['v:cxProfile'], sample: f['v:cxSample'] });
  }
  function afterRestore(){
    app.open = null;
    app.year = 0;
    app.res = null; app.solvedKey = null;
    customPick = {}; lastTs = {}; fileMsg = {}; locPick = {}; lastLoc = {}; locJob = {}; locInfo = {};
    fixSelects();
    ensureLoc();
    syncForm();
    renderLoadProf();
    renderTechs();
    Array.prototype.forEach.call(document.querySelectorAll('.quick-start-btn.active'), function(b){ b.classList.remove('active'); });
    return opened();
  }
  SharedScenario.mount('.quick-start-row', { tool: 'capacityexpansion-planner', persist: persist });
  // The chart's view rides in a link: which year the typical days show. It is
  // set before the plan is solved, so the chart opens on it.
  // An embed or a link sizes and settles once its plan is solved, which a
  // restore only starts: every chart waits on the solve.
  SharedShare.view('dayCanvas', {
    save: function(){ return app.year ? { year: app.year } : undefined; },
    // A link to the typical days opens them.
    load: function(v){ if(v && isFinite(v.year)) app.year = v.year | 0; unfold('energy'); unfold('day'); return solved(); }
  });
  ['capCanvas', 'energyCanvas', 'costCanvas'].forEach(function(key){ SharedShare.view(key, { load: solved }); });
  // When to build went into the capacity chart: its embeds and links open that.
  if(SharedShare.alias) SharedShare.alias('buildCanvas', 'capCanvas');

  /* ── AI links (SharedAgent): patch a Quick Start's technologies, or send a whole plan ──
     A chatbot's link starts from a Quick Start, then changes a technology by its
     visible name (tech.<name>.<param>=<value>), the demand shape (loadShape) or
     replaces the plan with json in the saved form (CX.compact, which the mini cache
     carries as __extra). Each works on that saved form and reads it back through
     CX.load, so a value meets exactly the bounds any saved plan does. Names and units
     are the saved ones, as in json. The flat fields (demand, carbon price, horizon ...)
     are ordinary fields and need nothing here. run=0 is held by opened(), above. */
  if(window.SharedAgent) (function(){
    // What a link may change on a technology: the saved name, how the banner says it, its unit
    // ($ stands for the currency symbol chosen) and the scale the page shows it in (a share is shown as %).
    var PARAM = {
      exist:  ['existing capacity', 'MW'],           retire: ['retires in', ''],
      build:  ['can build more', ''],                capex:  ['capital cost', '$/kW'],
      fom:    ['fixed O&M', '$/kW/yr'],              vom:    ['running cost', '$/MWh'],
      life:   ['lifetime', 'yrs'],                   learn:  ['cost change', '%/yr', 100],
      from:   ['earliest year', ''],                 max:    ['most in service', 'MW'],
      unit:   ['unit size', 'MW'],                   cf:     ['capacity factor', '%', 100],
      avail:  ['availability', '%', 100],            co2:    ['emissions', 't/MWh'],
      hours:  ['hours at full power', 'h'],          rte:    ['round-trip efficiency', '%', 100],
      // Based on location (LOC_KEY): the place, then the farm's figures there.
      location: ['location', ''],                    place:  ['place name', ''],
      year:   ['weather year', ''],                  tracking: ['tracking', ''],
      tilt:   ['tilt', '°'],                         dcac:   ['DC:AC ratio', ''],
      hub:    ['hub height', 'm'],                   cutin:  ['cut-in wind', 'm/s'],
      rated:  ['rated wind', 'm/s'],                 cutout: ['cut-out wind', 'm/s']
    };
    var ORDER = ['exist', 'retire', 'build', 'capex', 'fom', 'vom', 'life', 'learn', 'from', 'max', 'unit', 'cf', 'avail', 'co2', 'hours', 'rte',
                 'location', 'place', 'year', 'tracking', 'tilt', 'dcac', 'hub', 'cutin', 'rated', 'cutout'];
    // Which kinds of technology take the ones that are not for all.
    var ONLY = { cf: ['pv', 'wind'], avail: ['firm'], co2: ['firm'], hours: ['store'], rte: ['store'],
                 location: ['pv', 'wind'], place: ['pv', 'wind'], year: ['pv', 'wind'], tracking: ['pv'], tilt: ['pv'], dcac: ['pv'],
                 hub: ['wind'], cutin: ['wind'], rated: ['wind'], cutout: ['wind'] };
    // A location's own keys (re-weather.js), and the words tracking takes.
    var LOC_KEY = { place: 'name', year: 'yr', tracking: 'trk', tilt: 'tilt', dcac: 'ilr', hub: 'hub', cutin: 'ci', rated: 'vr', cutout: 'co' };
    var TRACK = { '1ax': '1ax', single: '1ax', 'single-axis': '1ax', 'single axis': '1ax', tracker: '1ax', tracking: '1ax',
                  fix: 'fix', fixed: 'fix', 'fixed tilt': 'fix', 'fixed-tilt': 'fix', '2ax': '2ax', dual: '2ax', 'dual-axis': '2ax', 'dual axis': '2ax' };
    var KIND_WORD = { pv: 'a solar technology', wind: 'a wind technology', firm: 'a firm technology', store: 'a storage technology' };
    var YEAR = { retire: 1, from: 1 };
    // What 0 means for the ones where it is not a number.
    var ZERO = { retire: 'stays to the end', from: 'first year', max: 'no limit', unit: 'any size' };
    var has = function(o, k){ return Object.prototype.hasOwnProperty.call(o, k); };
    var tidy = function(s){ return String(s == null ? '' : s).replace(/\s+/g, ' ').trim().toLowerCase(); };
    var squash = function(s){ return tidy(s).replace(/[^\p{L}\p{N}]/gu, ''); };
    var short = function(n){ return String(+Number(n).toFixed(6)); };
    var list = function(){ return $('techList'); };
    function takes(kind){ return ORDER.filter(function(p){ return !has(ONLY, p) || ONLY[p].indexOf(kind) >= 0; }); }
    function paramOf(p){
      var low = String(p).toLowerCase().replace(/[\s_-]+/g, '');
      return has(PARAM, p) ? p : (ORDER.filter(function(k){ return k === low; })[0] || { dcacratio: 'dcac', ilr: 'dcac', hubheight: 'hub', weatheryear: 'year', track: 'tracking' }[low] || null);
    }
    function replaceWith(extra, next){
      Object.keys(extra).forEach(function(k){ delete extra[k]; });
      Object.keys(next).forEach(function(k){ extra[k] = next[k]; });
    }
    // The saved plan the link is working on: the one in the snapshot, else the one on screen.
    function planOf(extra){
      if(!Array.isArray(extra.tech)) replaceWith(extra, CX.compact(app.model));
      return CX.load(extra);
    }
    // The technologies called this: the name as written (any case), else with spaces and punctuation
    // ignored (Gas (CCGT), gasccgt), else a + Add id (ccgt) for the technology that carries its name.
    function find(techs, name){
      var a = tidy(name), z = squash(name), hits = [];
      var same = function(want){ return function(e){ return want && squash(CX.nameOf(e)) === want; }; };
      [function(e){ return tidy(CX.nameOf(e)) === a; }, same(z)].some(function(test){
        hits = techs.filter(test);
        return hits.length > 0;
      });
      if(!hits.length && has(CX.NEW, a)) hits = techs.filter(same(squash(CX.NEW[a].name)));
      return hits;
    }
    function namesIn(techs){
      var names = techs.map(function(e){ return CX.nameOf(e); });
      return names.slice(0, 8).join(', ') + (names.length > 8 ? ', and ' + (names.length - 8) + ' more' : '');
    }
    function symbol(api){
      var c = api.field('cxCur');
      return typeof c === 'string' ? c : '$';
    }

    // tech.<name>.<param>=<value>: one value of one technology.
    function patch(raw, extra, api, key){
      var rest = key.slice(5), dot = rest.lastIndexOf('.');
      var name = rest.slice(0, Math.max(dot, 0)).trim(), pname = rest.slice(dot + 1).trim();
      if(dot < 1 || !name || !pname){ api.error(key + ': write it as tech.<name>.<param>'); return false; }
      var m = planOf(extra), hits = find(m.tech, name), id = tidy(name), made = has(CX.NEW, id) && !hits.length;
      if(!hits.length && !made){
        api.error(key + ': no technology is called "' + name.slice(0, 40) + '"' + (m.tech.length ? ' (the plan has ' + namesIn(m.tech) + ')' : ''));
        return false;
      }
      if(hits.length > 1){ api.error(key + ': ' + hits.length + ' technologies are called "' + name.slice(0, 40) + '"'); return false; }
      var kind = made ? CX.NEW[id].kind : hits[0].kind, param = paramOf(pname), shownName = made ? CX.NEW[id].name : CX.nameOf(hits[0]);
      if(!param || takes(kind).indexOf(param) < 0){
        api.error(key + ': ' + shownName + ' is ' + KIND_WORD[kind] + ' and takes ' + takes(kind).join(', '));
        return false;
      }
      var text = String(raw).trim(), v, given, shown, isLocP = param === 'location' || has(LOC_KEY, param);
      if(isLocP){ /* read below, once the technology is in hand */ }
      else if(param === 'build'){
        v = /^(1|true|on|yes)$/i.test(text) ? 1 : /^(0|false|off|no)$/i.test(text) ? 0 : NaN;
        if(isNaN(v)){ api.error(key + ': "' + text.slice(0, 40) + '" is not 0 or 1'); return false; }
        shown = v ? 'yes' : 'no';
      } else {
        v = given = api.number(raw);
        if(!isFinite(v)){ api.error(key + ': "' + text.slice(0, 40) + '" is not a number'); return false; }
        if(has(YEAR, param)){
          v = given = Math.round(v);
          if(v !== 0 && (v < 1900 || v > 2200)){ api.error(key + ': ' + v + ' is not a year from 1900 to 2200 (0 for none)'); return false; }
        }
      }
      if(made){
        if(m.tech.length >= CX.MAX_TECH){ api.error(key + ': the plan already has ' + CX.MAX_TECH + ' technologies, so ' + shownName + ' was not added'); return false; }
        hits = [CX.newTech(m, id)];
        m.tech.push(hits[0]);
      }
      var e = hits[0];
      if(isLocP) return locPatch(m, e, param, text, raw, extra, api, key, shownName, made);
      // A capacity factor is the climate's: a farm Based on location goes back to it.
      var toClimate = param === 'cf' && CX.isLoc(e.prof);
      if(toClimate){ e.prof.base = ''; e.prof.loc = null; e.prof.ts = null; e.prof.lb = ''; }
      e[param] = v;
      var back = CX.load(CX.compact(m)), got = null;
      back.tech.forEach(function(x){ if(x.id === e.id) got = x; });
      var used = got ? got[param] : v;
      if(given !== undefined && used !== given) api.clamp(key, given, used);
      replaceWith(extra, CX.compact(back));
      var P = PARAM[param], figure = short(used * (P[2] || 1)), unit = P[1];
      if(shown === undefined) shown = !unit ? figure : unit.charAt(0) === '$' ? symbol(api) + figure + unit.slice(1) : unit.charAt(0) === '%' ? figure + unit : figure + ' ' + unit;
      if(!used && has(ZERO, param)) shown = ZERO[param];
      return { label: shownName + ': ' + P[0], value: shown + (made ? ' (added to the plan)' : '') + (toClimate ? ' (now on the climate’s ' + (kind === 'pv' ? 'sun' : 'wind') + ', not its location)' : ''), el: list() };
    }
    /* A farm Based on location: location=<lat>,<lon> puts it there (none takes it
       back to the climate's), and the rest change its figures there. Its hours
       are worked out on opening, from NASA POWER's weather. */
    function locPatch(m, e, param, text, raw, extra, api, key, shownName, made){
      // A link hands the value over as written: a place name may still be percent-encoded.
      text = String(raw == null ? '' : raw).replace(/\+/g, ' ');
      try { text = decodeURIComponent(text); } catch(err){ /* left as written */ }
      text = text.replace(/[\u0000-\u001f]/g, ' ').trim();
      var p = e.prof, given, shown, word = e.kind === 'pv' ? 'sun' : 'wind', mark = made ? ' (added to the plan)' : '';
      var done = function(){ replaceWith(extra, CX.compact(CX.load(CX.compact(m)))); return { label: shownName + ': ' + PARAM[param][0], value: shown + mark, el: list() }; };
      if(param === 'location'){
        if(/^(none|climate|off|no)$/i.test(text)){
          p.base = ''; p.loc = null; p.ts = null; p.lb = '';
          shown = 'none, the climate’s ' + word;
          return done();
        }
        var c = REW.parseCoord(text.replace(/[()\[\]]/g, ''));
        if(!c){ api.error(key + ': "' + text.slice(0, 40) + '" is not a latitude and longitude such as -31.48,118.28, or none'); return false; }
        var old = CX.isLoc(p) ? REW.read(p.loc, e.kind) : null, at = {};
        if(old) Object.keys(old).forEach(function(k){ at[k] = old[k]; }); else at.yr = REW.lastYear();
        at.lat = c[0]; at.lon = c[1]; at.name = ''; at.tz = ''; at.zone = '';
        if(CX.isCustom(p)) p.ts = null;
        p.base = 'loc'; p.loc = REW.compact(REW.read(at, e.kind), e.kind); p.ts = null; p.lb = '';
        shown = REW.coordText(c[0], c[1]);
        return done();
      }
      if(!CX.isLoc(p)){ api.error(key + ': ' + shownName + ' is not Based on location; give tech.' + shownName + '.location=<lat>,<lon> before it'); return false; }
      var loc = REW.read(p.loc, e.kind), k = LOC_KEY[param];
      if(param === 'place'){ loc.name = text; shown = text.slice(0, 80) || 'its coordinates'; }
      else if(param === 'tracking'){
        var t = TRACK[tidy(text)];
        if(!t){ api.error(key + ': "' + text.slice(0, 40) + '" is not fixed, single or dual'); return false; }
        loc.trk = t; shown = TRACK_WORD[t];
      } else if(param === 'tilt' && /^(|latitude|auto|blank)$/i.test(text)){ loc.tilt = ''; shown = 'the latitude’s'; }
      else {
        given = api.number(raw);
        if(!isFinite(given)){ api.error(key + ': "' + text.slice(0, 40) + '" is not a number'); return false; }
        loc[k] = given;
      }
      var next = REW.read(loc, e.kind);
      if(given !== undefined){
        if(next[k] !== given) api.clamp(key, given, next[k]);
        var u = PARAM[param][1];
        shown = short(next[k]) + (u ? (u === '°' ? '' : ' ') + u : '');
      }
      p.loc = REW.compact(next, e.kind); p.ts = null; p.lb = '';
      return done();
    }

    // loadShape=<shape>: the demand through the day, as picking it in the Profile list does.
    function shape(raw, extra, api){
      var text = String(raw).trim(), low = tidy(text), hit = null;
      CX.LOAD_KEYS.forEach(function(k){ if(!hit && (k === low || tidy(CX.PROFILES[k].label) === low)) hit = k; });
      if(!hit){ api.error('loadShape: "' + text.slice(0, 40) + '" is not one of ' + CX.LOAD_KEYS.join(', ')); return false; }
      var m = planOf(extra), p = m.load;
      p.ts = null; p.base = hit; p.hrs = ''; p.f2 = ''; p.f7 = ''; p.sd = '';
      replaceWith(extra, CX.compact(m));
      return { label: 'Demand shape', value: CX.PROFILES[hit].label, el: document.querySelector('[data-prof="load"]') };
    }

    // json: the whole plan, in the saved form (CX.compact). Anything CX.load cannot use is left out and said.
    function whole(obj, extra, api){
      if(!obj || typeof obj !== 'object' || !Array.isArray(obj.tech)){ api.error('json: send the plan as {"v":2,"tech":[...]}, in the form this tool saves it'); return false; }
      // A plan written now is the current version: its load profile is the one in "load", whatever "v" says.
      var raw = { v: CX.VERSION, next: obj.next, tech: obj.tech.slice(0, 500), load: obj.load };
      var m = CX.load(raw);
      if(!m.tech.length){ api.error('json: the plan has no technology, so it was not used'); return false; }
      var left = obj.tech.length - m.tech.length;
      if(left > 0) api.error('json: ' + left + ' technolog' + (left === 1 ? 'y' : 'ies') + ' left out (more than ' + CX.MAX_TECH + ', or not an object)');
      var said = 0;
      raw.tech.slice(0, CX.MAX_TECH).forEach(function(r){
        if(!r || typeof r !== 'object') return;
        Object.keys(CX.SPEC).forEach(function(k){
          var sp = CX.SPEC[k], n = has(r, k) ? CX.num(r[k]) : NaN;
          if(sp[0] !== 'n' || isNaN(n) || (n >= sp[1] && n <= sp[2]) || said >= 10) return;
          said++;
          api.clamp('json', String(r.name || r.kind || 'technology').slice(0, 40) + ' ' + k + ' ' + short(n), short(Math.min(sp[2], Math.max(sp[1], n))));
        });
      });
      replaceWith(extra, CX.compact(m));
      var n = function(kind){ return m.tech.filter(function(e){ return e.kind === kind; }).length; };
      return { label: 'Whole plan', el: list(),
               value: m.tech.length + ' technologies (' + [['pv', 'solar'], ['wind', 'wind'], ['firm', 'firm'], ['store', 'storage']].filter(function(x){ return n(x[0]); })
                 .map(function(x){ return n(x[0]) + ' ' + x[1]; }).join(', ') + '), ' + CX.PROFILES[CX.loadBase(m.load)].label.toLowerCase() + ' demand' };
    }

    function describe(key){
      if(key === 'json') return { label: 'Whole plan', el: list() };
      if(key === 'loadShape') return { label: 'Demand shape', el: document.querySelector('[data-prof="load"]') };
      var rest = key.slice(5), dot = rest.lastIndexOf('.');
      if(key.indexOf('tech.') !== 0 || dot < 1) return null;
      var k = paramOf(rest.slice(dot + 1));
      return { label: rest.slice(0, dot) + ': ' + (k ? PARAM[k][0] : rest.slice(dot + 1)), el: list() };
    }

    SharedAgent.register({
      tool: 'capacityexpansion-planner',
      family: { 'tech.': patch },
      compact: { loadShape: shape },
      json: whole,
      describe: describe
    });
  })();

  /* ── Start: draw at once, solve as soon as the engine is in ── */
  if(!restoredAtLoad && !EMBED){
    var p0 = CX.PRESETS[CX.PRESET_DEFAULT];
    Object.keys(p0.fields || {}).forEach(function(k){ setField(k, p0.fields[k]); });
  }
  fixSelects();
  ensureLoc();
  syncForm();
  renderLoadProf();
  renderTechs();
  renderChecks(CX.validate(app.model, plan()));
  showResults();
  updateStale();
  // An embed solves the scenario its link carries, once SharedShare has loaded it.
  if(!EMBED && !holdRun) run();

  // The guided tour (tour.js) points at the results, so a plan that changed
  // since its last run is solved first.
  window.__CX_TOUR = { ensureResults: function(){ if(!running && isStale()) return run(); } };
  window.__cx = { app: app, CX: CX, run: run, applyPreset: applyPreset, plan: plan, setYear: setYear, unfold: unfold, solveKey: solveKey };
})();
