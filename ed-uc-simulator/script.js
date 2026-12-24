/* ED/UC Simulator: the page.

   ed-core.js holds the model and the bridge to PSA.js, ed-draw.js draws the
   diagram at an hour, ed-editor.js handles the pointer and the keyboard on
   it, ed-charts.js draws the charts under it, and ed-worker.js runs the
   optimisation off the main thread. This file ties them to the page: the
   inspector, the Run gate, the hour, the results, the mini cache, Share and
   the exports. It follows the Load Flow Simulator's script.js. */
(function(){
  'use strict';
  var ED = window.ED;
  var $ = function(id){ return document.getElementById(id); };
  var EMBED = !!(window.SharedShare && window.SharedShare.embedded);
  var svg = $('sldSvg'), stage = $('sldStage');

  var app = window.EDApp = {
    model: ED.load(ED.PRESETS[ED.PRESET_DEFAULT].model),
    res: null,           // the last results, kept (dimmed) while the network changes
    solvedKey: null,     // what those results were solved for
    L: null, scene: null,
    sel: new Set(),
    view: null,          // the visible part of the diagram, in diagram px
    readOnly: EMBED,
    svg: svg, stage: stage
  };

  /* ── The engine: a module worker, or this page when a worker cannot run ── */
  var worker = null, workerDead = false, reqId = 0, pending = {};
  var mainP = null;
  function mainEngine(){
    if(!mainP){
      mainP = import('./engine/psa-opt.min.js');
      mainP.catch(function(){ mainP = null; });
    }
    return mainP;
  }
  function viaMain(msg){
    return mainEngine().then(function(psa){
      if(msg.init) return { types: psa.stdTypes() };
      return ED.solve(psa, ED.load(msg.model), msg.opts).then(function(res){ return { res: res }; });
    });
  }
  function startWorker(){
    if(worker || workerDead) return worker;
    try { worker = new Worker('ed-worker.js', { type: 'module' }); }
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
  var typesP = null;
  // Solved results kept (../solve-cache.js).
  var solves = window.SolveCache ? SolveCache.create('ed-uc-simulator') : { get: function(){ return Promise.resolve(null); }, put: function(){} };
  function loadTypes(){
    if(!typesP){
      typesP = call({ init: true }).then(function(d){ ED.setTypes(d.types); renderInspector(); return d.types; });
      typesP.catch(function(){ typesP = null; });
    }
    return typesP;
  }

  /* ── Colours come from the theme's tokens, read once per drawing ── */
  // The Style template's firm (firm-styles.js) in place of the page's tokens, when one is picked.
  function paint(){
    var cs = window.FirmStyles ? FirmStyles.cs('sld') : getComputedStyle(document.body), cache = {};
    return function(t){ return cache[t] || (cache[t] = cs.getPropertyValue(t).trim() || '#888'); };
  }
  app.paint = paint;

  /* ── Display options: what the diagram shows ── */
  var LABEL_DEFAULTS = {
    Bus: ['name', 'price'],
    Line: ['p', 'load'],
    Transformer: ['name', 'p', 'load'],
    Generator: ['name', 'p'],
    Load: ['name', 'p'],
    StorageUnit: ['name', 'p', 'soc'],
    Link: ['name', 'p']
  };
  var QTY = { name: 'Name', price: 'Price', p: 'P', load: 'Loading', loss: 'Losses', status: 'On or off', cost: 'Marginal cost', soc: 'State of charge', socbar: 'SoC bar' };
  var CLASS_TITLE = { Bus: 'Buses', Line: 'Lines', Transformer: 'Transformers', Generator: 'Generators and grids', Load: 'Loads',
                      StorageUnit: 'Storage', Link: 'HVDC links' };
  function lbId(c, q){ return 'lb_' + c + '_' + q; }
  function buildLabelMatrix(){
    var html = '';
    ED.CLASSES.forEach(function(c){
      html += '<div class="field-group lbl-group" data-c="' + c + '"><div class="group-title">' + CLASS_TITLE[c] + '</div><div class="lbl-chips">';
      ED.LABELS[c].forEach(function(q){
        var on = LABEL_DEFAULTS[c].indexOf(q) >= 0;
        html += '<label class="lbl-chip"><input type="checkbox" id="' + lbId(c, q) + '"' + (on ? ' checked' : '') + '/>' + QTY[q] + '</label>';
      });
      html += '</div></div>';
    });
    $('labelMatrix').innerHTML = html + '<p class="note" id="lblEmpty" hidden>Add elements to the diagram to choose their labels.</p>';
  }
  function syncLabelMatrix(){
    var used = {};
    app.model.el.forEach(function(e){ used[e.c] = 1; });
    Array.prototype.forEach.call(document.querySelectorAll('#labelMatrix .lbl-group'), function(g){ g.hidden = !used[g.getAttribute('data-c')]; });
    var empty = $('lblEmpty');
    if(empty) empty.hidden = Object.keys(used).length > 0;
  }
  function cur(){ var v = $('edCur').value; return typeof v === 'string' ? v : '$'; }
  function hourNow(){
    var H = app.res && app.res.report && app.res.report.ok ? app.res.T : 1;
    var h = parseInt($('edHour').value, 10);
    return isFinite(h) ? Math.max(0, Math.min(H - 1, h)) : 0;
  }
  function display(){
    var labels = {};
    ED.CLASSES.forEach(function(c){
      labels[c] = {};
      ED.LABELS[c].forEach(function(q){ var el = $(lbId(c, q)); labels[c][q] = !!(el && el.checked); });
    });
    return { labels: labels, colourBy: $('colourBy').value, animP: $('animP').checked, hour: hourNow(), cur: cur() };
  }
  function solveOptions(){
    return ED.solveOptions({ mode: $('edMode').value, hours: spanHours(), start: $('edStart').value, limits: $('edLimits').checked, shed: $('edShed').checked,
                             voll: $('edVoll').value, gap: $('edGap').value, time: $('edTime').value });
  }
  /* The horizon is a number and its unit, hours or days, up to 30 days. */
  var SPAN_MAX = { h: ED.MAX_HOURS, d: ED.MAX_HOURS / 24 };
  function spanUnit(){ return $('edSpanUnit').value === 'h' ? 'h' : 'd'; }
  function spanHours(){
    var n = Math.round(parseFloat($('edSpan').value));
    if(!isFinite(n) || n < 1) n = 1;
    var u = spanUnit();
    return Math.min(ED.MAX_HOURS, Math.min(SPAN_MAX[u], n) * (u === 'd' ? 24 : 1));
  }
  // Shown in days when it is whole days, in hours otherwise.
  function setSpan(H){
    H = Math.max(1, Math.min(ED.MAX_HOURS, Math.round(H) || 24));
    var d = H % 24 === 0;
    $('edSpanUnit').value = d ? 'd' : 'h';
    $('edSpanUnit').dataset.prev = d ? 'd' : 'h';
    $('edSpan').value = String(d ? H / 24 : H);
  }
  // Hour t of the result shown, dated from the start it was solved for.
  function hourText(t, res){ res = res || shownResults(); return ED.hourLabel(t, res ? res.T : 1, res ? res.report.opts.start : $('edStart').value); }
  app.display = display;

  /* ── Drawing ── */
  var G = ED.G;
  function hitLayer(){
    var s = '', L = app.L;
    Object.keys(L.br).forEach(function(id){ s += '<path d="' + ED.pathD(L.br[id].pts) + '" fill="none" stroke="none" stroke-width="16" pointer-events="stroke" data-id="' + id + '"/>'; });
    Object.keys(L.bus).forEach(function(id){
      var g = L.bus[id], pad = g.node ? 9 : 7;
      s += '<rect x="' + (Math.min(g.x1, g.x2) - pad) + '" y="' + (Math.min(g.y1, g.y2) - pad) + '" width="' + (Math.abs(g.x2 - g.x1) + 2 * pad) + '" height="' + (Math.abs(g.y2 - g.y1) + 2 * pad) + '" fill="none" pointer-events="all" data-id="' + id + '"/>';
    });
    Object.keys(L.dev).forEach(function(id){
      var g = L.dev[id];
      s += '<circle cx="' + g.cx + '" cy="' + g.cy + '" r="17" fill="none" pointer-events="all" data-id="' + id + '"/>';
    });
    return s;
  }
  function shownResults(){ return app.res && app.res.report && app.res.report.ok ? app.res : null; }
  /* The flow arrows outlive a render: a lane keeps its elements, and so its
     running arrows, while its markup is unchanged, and a lane that changes speed
     picks up where its arrows are (ED.carryLanes). */
  var under = null, flow = null, over = null, laneEls = new Map(), laneState = null;
  function syncFlow(lanes){
    var next = new Map(), add = [];
    laneState = ED.carryLanes(laneState, lanes, svg.getCurrentTime ? svg.getCurrentTime() : 0);
    lanes.forEach(function(l){
      var html = ED.laneSvg([l]), key = html;
      while(next.has(key)) key += '+';
      var g = laneEls.get(key);
      if(g){ laneEls.delete(key); next.set(key, g); } else add.push([key, html]);
    });
    laneEls.forEach(function(g){ g.remove(); });
    if(add.length){
      var first = flow.children.length;
      flow.insertAdjacentHTML('beforeend', add.map(function(a){ return a[1]; }).join(''));
      add.forEach(function(a, i){ next.set(a[0], flow.children[first + i]); });
    }
    laneEls = next;
  }
  function render(){
    var d = display();
    var p = paint();
    app.L = ED.layout(app.model);
    var sc = app.scene = ED.draw(app.model, app.L, shownResults(), d, p);
    var C = sc.colours;
    if(!flow){
      svg.innerHTML = '<g></g><g class="lyr-res"><g class="lyr-flow"></g></g><g></g>';
      under = svg.firstChild; flow = svg.querySelector('.lyr-flow'); over = svg.lastChild;
    }
    under.innerHTML =
      '<defs><pattern id="edDots" width="' + G + '" height="' + G + '" patternUnits="userSpaceOnUse"><circle cx="' + G / 2 + '" cy="' + G / 2 + '" r="0.8" fill="' + C.border + '"/></pattern></defs>' +
      (app.readOnly ? '' : '<rect class="ed-grid" x="-100000" y="-100000" width="200000" height="200000" fill="url(#edDots)" pointer-events="none"/>') +
      '<g class="lyr-base">' + sc.base + '</g>';
    syncFlow(sc.lanes);
    over.innerHTML =
      '<g class="lyr-hit">' + hitLayer() + '</g>' +
      '<g class="lyr-lbl">' + ED.labelSvg(sc.labels, C, function(l){ return !l.res; }) + '</g>' +
      '<g class="lyr-res">' + ED.labelSvg(sc.labels, C, function(l){ return l.res; }) + '</g>' +
      '<g class="lyr-ovl"></g><g class="lyr-tmp"></g>';
    svg.classList.toggle('no-p', !d.animP);
    $('gifBtn').hidden = !(shownResults() && d.animP);
    syncLabelMatrix();
    renderOverlay();
    applyView();
    setSig(d);
  }
  app.render = render;
  var rafPending = false;
  app.renderSoon = function(){
    if(rafPending) return;
    rafPending = true;
    requestAnimationFrame(function(){ rafPending = false; render(); });
  };

  // Selection outlines and the handles of a single selected element.
  function renderOverlay(){
    var g = svg.querySelector('.lyr-ovl');
    if(!g) return;
    if(app.readOnly){ g.innerHTML = ''; return; }
    var C = app.scene.colours, s = '', L = app.L;
    var hl = 'fill="none" stroke="' + C.accent + '" stroke-opacity=".38" stroke-linecap="round" stroke-linejoin="round" pointer-events="none"';
    app.sel.forEach(function(id){
      if(L.bus[id]){ var b = L.bus[id]; s += '<path d="M' + b.x1 + ' ' + b.y1 + 'L' + b.x2 + ' ' + b.y2 + '" stroke-width="13" ' + hl + '/>'; }
      else if(L.br[id]) s += '<path d="' + ED.pathD(L.br[id].pts) + '" stroke-width="9" ' + hl + '/>';
      else if(L.dev[id]){ var d = L.dev[id]; s += '<circle cx="' + d.cx + '" cy="' + d.cy + '" r="17" stroke-width="5" ' + hl + '/>'; }
    });
    if(app.sel.size === 1){
      var id = app.sel.values().next().value, H = 'fill="' + C.bg + '" stroke="' + C.accent + '" stroke-width="2"';
      if(L.bus[id]){
        var b = L.bus[id];
        if(!b.node) s += '<rect data-h="end1" x="' + (b.x1 - 5) + '" y="' + (b.y1 - 5) + '" width="10" height="10" rx="2" ' + H + ' style="cursor:' + (b.v ? 'ns' : 'ew') + '-resize"/>';
        if(!b.node) s += '<rect data-h="end2" x="' + (b.x2 - 5) + '" y="' + (b.y2 - 5) + '" width="10" height="10" rx="2" ' + H + ' style="cursor:' + (b.v ? 'ns' : 'ew') + '-resize"/>';
        var kx = b.v ? b.x2 : b.x2 + 20, ky = b.v ? b.y2 + 20 : b.y2;
        s += '<g data-h="knob" style="cursor:crosshair"><title>Drag to another bus to connect</title><circle cx="' + kx + '" cy="' + ky + '" r="8" fill="' + C.accent + '"/>' +
             '<path d="M' + (kx - 4) + ' ' + ky + 'h8M' + kx + ' ' + (ky - 4) + 'v8" stroke="' + C.bg + '" stroke-width="2" stroke-linecap="round"/></g>';
      } else if(L.br[id]){
        var r = L.br[id];
        s += '<circle data-h="p0" cx="' + r.p0.x + '" cy="' + r.p0.y + '" r="5.5" ' + H + ' style="cursor:move"/>';
        s += '<circle data-h="p1" cx="' + r.p1.x + '" cy="' + r.p1.y + '" r="5.5" ' + H + ' style="cursor:move"/>';
        if(r.pts.length === 4){
          var a = r.pts[1], c = r.pts[2], mx = (a[0] + c[0]) / 2, my = (a[1] + c[1]) / 2, vert = a[0] === c[0];
          s += '<rect data-h="mid" x="' + (mx - 4.5) + '" y="' + (my - 4.5) + '" width="9" height="9" transform="rotate(45 ' + mx + ' ' + my + ')" ' + H + ' style="cursor:' + (vert ? 'ew' : 'ns') + '-resize"/>';
        }
      }
    }
    g.innerHTML = s;
  }
  app.renderOverlay = renderOverlay;

  /* ── The view: pan and zoom are the SVG's viewBox ── */
  function stageSize(){ return { w: stage.clientWidth || 800, h: stage.clientHeight || 600 }; }
  function applyView(){
    if(!app.view) fit();
    var v = app.view;
    svg.setAttribute('viewBox', v.x + ' ' + v.y + ' ' + v.w + ' ' + v.h);
    var grid = svg.querySelector('.ed-grid');
    if(grid) grid.style.opacity = stageSize().w / v.w < 0.55 ? '0' : '1';
  }
  // The extent fit() frames. A read-only view (an embed) measures what is
  // drawn, labels included (it has no grid to measure, and the flow's arrows
  // move), and only ever grows it while the network stays put, so a label
  // changing width hour by hour does not rock the frame.
  function drawnBox(){
    var bb = app.scene ? app.scene.bbox : { x: 0, y: 0, w: 800, h: 500 };
    if(!app.readOnly || !under) return bb;
    var net = [bb.x, bb.y, bb.w, bb.h].join(), o = app.drawn && app.drawn.net === net ? app.drawn : null;
    var x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    [under.querySelector('.lyr-base'), over.querySelector('.lyr-lbl'), over.querySelector('.lyr-lbl + .lyr-res')].forEach(function(g){
      var b = null;
      try { b = g && g.getBBox(); } catch(e){}
      if(!b || !(b.width > 0 && b.height > 0)) return;
      x0 = Math.min(x0, b.x); y0 = Math.min(y0, b.y); x1 = Math.max(x1, b.x + b.width); y1 = Math.max(y1, b.y + b.height);
    });
    if(!isFinite(x0)) return o || bb;
    if(o){ x0 = Math.min(x0, o.x); y0 = Math.min(y0, o.y); x1 = Math.max(x1, o.x + o.w); y1 = Math.max(y1, o.y + o.h); }
    return (app.drawn = { x: x0, y: y0, w: x1 - x0, h: y1 - y0, net: net });
  }
  function fit(){
    var bb = drawnBox();
    var s = stageSize(), pad = 28;
    var k = Math.min(s.w / (bb.w + 2 * pad), s.h / (bb.h + 2 * pad), 1.5);
    if(!isFinite(k) || k <= 0) k = 1;
    var w = s.w / k, h = s.h / k;
    app.view = { x: bb.x + bb.w / 2 - w / 2, y: bb.y + bb.h / 2 - h / 2, w: w, h: h };
  }
  // An embed's frame is as tall as the diagram is drawn at the frame's
  // width, so fit() fills it edge to edge with only its margin to spare.
  if(window.SharedShare && SharedShare.fit) SharedShare.fit('sldStage', function(width){
    var bb = drawnBox(), pad = 28;
    return (bb.h + 2 * pad) * Math.min(width / (bb.w + 2 * pad), 1.5);
  });
  app.fit = function(){ app.userView = false; fit(); applyView(); };
  app.zoomAt = function(factor, cx, cy){
    app.fitPending = false; app.userView = true;
    var v = app.view, s = stageSize();
    var k = s.w / v.w * factor;
    k = Math.min(4, Math.max(0.15, k));
    var w = s.w / k, h = s.h / k;
    if(cx === undefined){ cx = v.x + v.w / 2; cy = v.y + v.h / 2; }
    var fx = (cx - v.x) / v.w, fy = (cy - v.y) / v.h;
    app.view = { x: cx - fx * w, y: cy - fy * h, w: w, h: h };
    applyView();
  };
  app.panBy = function(dx, dy){ app.fitPending = false; app.userView = true; app.view.x -= dx; app.view.y -= dy; applyView(); };
  app.applyView = applyView;
  if(window.ResizeObserver){
    var lastW = 0;
    new ResizeObserver(function(){
      var s = stageSize();
      // A stage that was hidden (0 wide) when a network was framed is framed
      // again the first time it has a size, unless the reader has moved the view.
      if(!app.view || !lastW){ lastW = s.w; if(app.view && s.w && !app.userView){ fit(); applyView(); } return; }
      if(!app.userView){ lastW = s.w; fit(); applyView(); return; }
      var k = lastW / app.view.w;
      var cx = app.view.x + app.view.w / 2, cy = app.view.y + app.view.h / 2;
      app.view = { x: cx - s.w / k / 2, y: cy - s.h / k / 2, w: s.w / k, h: s.h / k };
      lastW = s.w;
      applyView();
    }).observe(stage);
  }

  /* ── What changed, and what it costs ──
     'geom' moves or renames: drawn again, results still valid.
     'elec' changes what the optimiser sees: the results step back.
     Both are undoable and saved. */
  var history = [], hIdx = -1, lastMerge = null, lastMergeAt = 0;
  function snap(){ return JSON.stringify(ED.compact(app.model)); }
  function pushHistory(mergeKey){
    var now = Date.now();
    var s = snap();
    if(hIdx >= 0 && history[hIdx] === s) return;
    if(mergeKey && mergeKey === lastMerge && now - lastMergeAt < 900 && hIdx > 0){ history[hIdx] = s; lastMergeAt = now; return; }
    history = history.slice(0, hIdx + 1);
    history.push(s);
    if(history.length > 200) history.shift();
    hIdx = history.length - 1;
    lastMerge = mergeKey || null; lastMergeAt = now;
    syncUndo();
  }
  function restoreHistory(i){
    if(i < 0 || i >= history.length) return;
    hIdx = i;
    var keep = new Set(app.sel);
    app.model = ED.load(JSON.parse(history[i]));
    var ids = ED.byId(app.model);
    app.sel = new Set(Array.from(keep).filter(function(id){ return ids[id]; }));
    lastMerge = null;
    afterChange();
    syncUndo();
  }
  app.undo = function(){ restoreHistory(hIdx - 1); };
  app.redo = function(){ restoreHistory(hIdx + 1); };
  function syncUndo(){
    var u = $('undoBtn'), r = $('redoBtn');
    if(u) u.disabled = hIdx <= 0;
    if(r) r.disabled = hIdx >= history.length - 1;
  }
  function afterChange(){
    ensureLoc();
    render();
    renderInspector();
    updateStale();
    if(persist) persist.schedule();
  }
  app.change = function(kind, mergeKey){
    ensureLoc();
    pushHistory(mergeKey);
    afterChange();
  };
  function changeFromField(mergeKey){
    pushHistory(mergeKey);
    app.renderSoon();
    updateStale();
    refreshDerived();
    if(persist) persist.schedule();
  }

  /* ── The Run gate ──
     One run takes from a few milliseconds to seconds, and drawing a network
     passes through states that cannot be solved, so the page never re-solves
     on its own: a change steps the results back and lights the button. */
  function solveKey(){ return ED.elecKey(app.model) + '|' + JSON.stringify(solveOptions()); }
  function isStale(){ return !app.res || solveKey() !== app.solvedKey; }
  function updateStale(){
    var stale = !running && isStale();
    syncBtns();
    document.body.classList.toggle('is-stale', stale && !!app.res);
    $('runBtn').classList.toggle('needs-run', stale);
    $('staleNote').textContent = app.res ? 'The network changed. Press Run dispatch to solve it.' : 'Press Run dispatch to solve the network.';
    if(!app.res) document.body.classList.toggle('is-stale', false);
    if(svg.pauseAnimations){ if(stale && app.res) svg.pauseAnimations(); else svg.unpauseAnimations(); }
  }
  app.updateStale = updateStale;
  var running = false, runQueued = null, locWaiting = null;
  /* Run dispatch is on while there is something to run: an input moved, nothing is
     solved yet, a unit's weather did not come, or the engine stopped short of an
     answer, which another try may give. It says aria-busy while it works, which is
     not the same as being off. */
  function busyBtn(text){
    $('runBtn').setAttribute('aria-busy', String(!!text));
    $('runBtn').textContent = text || '▶ Run dispatch';
    syncBtns();
  }
  function syncBtns(){
    var r = app.res && app.res.report;
    var late = app.res && app.res.validation && app.res.validation.warnings.some(function(x){ return x.wait; });
    var short = r && !r.ok && !r.blocked && !/infeasible|unbounded/.test(r.condition);
    $('runBtn').disabled = running || !!locWaiting || (!isStale() && !late && !short);
    if(report) report.sync();
  }
  var report = window.ToolReport && !EMBED ? ToolReport.attach({
    tool: 'ed-uc-simulator', button: $('reportBtn'), files: ['ed-export.js', 'report-eq.js', 'report.js'],
    staleTitle: 'The network changed. Run it again to report on it.',
    state: function(){ return !shownResults() ? 'none' : running || locWaiting ? 'busy' : isStale() ? 'stale' : 'ready'; },
    data: function(){ return { model: ED.load(ED.compact(app.model)), res: app.res, cur: cur(), display: display(), paint: paint }; }
  }) : null;
  /* Run dispatch waits for any unit's weather still on its way from NASA
     POWER, then solves what is on screen. */
  function run(){
    var w = window.REW ? locWait() : null;
    if(!w) return solveNow();
    if(!locWaiting){
      setSub('Fetching NASA POWER’s weather…');
      locWaiting = w.then(function(){ locWaiting = null; busyBtn(''); return run(); });
      busyBtn('▶ Fetching weather…');
    }
    return locWaiting;
  }
  function solveNow(){
    if(running){
      // A second press while solving waits for the first, then solves what is on screen.
      if(!runQueued) runQueued = new Promise(function(r){ queuedResolve = r; });
      return runQueued;
    }
    var model = app.model;
    var opts = solveOptions();
    var key = solveKey();
    running = true;
    stopPlay();
    busyBtn('▶ Solving…');
    setSub('Solving' + (opts.mode === 'uc' ? ' the unit commitment' : opts.mode === 'lin' ? ' the relaxed unit commitment' : ' the economic dispatch') + '…');
    var v = ED.validate(model, opts);
    renderIssues(v);
    var job, fresh = false;
    if(v.errors.length){
      job = Promise.resolve({ report: { ok: false, error: '', blocked: v.errors }, bus: {}, br: {}, dev: {}, totals: {} });
    } else {
      // A network solved before (a Quick Start, or this reader's own) opens
      // solved, with the checks it was solved with (they need the line types,
      // which come with the engine, so it loads behind it).
      job = solves.get(key).then(function(hit){
        if(hit && hit.validation){ v = hit.validation; renderIssues(v); loadTypes().catch(function(){}); return hit; }
        return loadTypes().catch(function(){}).then(function(){
          // Checked again once the line types are known.
          var v2 = ED.validate(model, opts);
          renderIssues(v2);
          if(v2.errors.length) return { report: { ok: false, error: '', blocked: v2.errors }, bus: {}, br: {}, dev: {}, totals: {} };
          v = v2;
          fresh = true;
          return call({ model: ED.compact(model), opts: opts }).then(function(d){ return d.res; });
        });
      });
    }
    return job.then(function(res){
      res.validation = v;
      if(fresh) solves.put(key, res);
      app.res = res;
      app.solvedKey = key;
      try { performance.mark('ed-solved'); } catch(e){}
    }, function(err){
      app.res = { report: { ok: false, error: 'The optimisation engine could not load. Check your connection and press Run dispatch again.' }, bus: {}, br: {}, dev: {}, totals: {} };
      app.solvedKey = null;
      if(window.console) console.warn(err);
    }).then(function(){
      running = false;
      busyBtn('');
      syncHourRange();
      showResults();
      render();
      if(app.fitPending){ app.fitPending = false; app.fit(); }
      updateStale();
      if(runQueued){ var q = queuedResolve; runQueued = null; queuedResolve = null; run().then(q); }
      return app.res;
    });
  }
  var queuedResolve = null;
  app.run = run;
  // Pressed on an up-to-date result: the button is on because weather did not come, so it is asked for again.
  function press(){
    if(!isStale()) Object.keys(locJob).forEach(function(id){ if(locJob[id].err) delete locJob[id]; });
    return run();
  }
  // Ctrl+Enter follows the button, and queues a run behind one in progress.
  app.runKey = function(){ if(!$('runBtn').disabled || running) press(); };
  $('runBtn').addEventListener('click', function(){ press(); });

  /* An AI link written with run=0 (SharedAgent) opens the network without solving it: the
     reader presses Run dispatch, so the answer comes when they ask for it. That includes the
     results a Quick Start has solved ahead of time and the ones kept from an earlier solve,
     which would otherwise show at once. The hash is read here, before the loader takes it off
     the address, and the hold ends once the link has been applied. With no such link nothing
     is held and every network that is put on screen is solved, as ever. */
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
  // A network has just been put on screen (a Quick Start, a file, a Share or AI link, or the first draw): solve it, unless the link held the run.
  function opened(){
    if(!holdRun) return run();
    showResults();
    updateStale();
    return Promise.resolve(app.res);
  }

  /* ── The hour ── */
  function syncHourRange(){
    var res = shownResults(), el = $('edHour');
    var H = res ? res.T : 1;
    // With no result yet the hour is kept as it is, for the result to come.
    if(res){
      el.max = String(Math.max(0, H - 1));
      var h = parseInt(el.value, 10);
      if(!isFinite(h) || h > H - 1) el.value = String(Math.min(H - 1, Math.max(0, isFinite(h) ? h : 0)));
    }
    var off = !res || H <= 1;
    el.disabled = off;
    $('playBtn').disabled = off;
    document.querySelector('.hour-ctl').toggleAttribute('data-off', off && !res);
    $('hourOut').textContent = res ? hourText(hourNow(), res) : '–';
  }
  function setHour(h, fromChart){
    var res = shownResults();
    if(!res) return;
    h = Math.max(0, Math.min(res.T - 1, h | 0));
    $('edHour').value = String(h);
    $('hourOut').textContent = hourText(h, res);
    render();
    if(window.EDCharts) EDCharts.hour(h);
    writeHover(hovered !== null ? hovered : (app.sel.size === 1 ? app.sel.values().next().value : null));
    setSubHour();
    if(persist) persist.schedule();
    void fromChart;
  }
  app.setHour = setHour;
  $('edHour').addEventListener('input', function(){ stopPlay(); setHour(parseInt(this.value, 10)); });
  var playT = null;
  function playStep(T){ return T > 168 ? 100 : T > 48 ? 250 : 600; }
  function stopPlay(){
    if(!playT) return;
    clearInterval(playT); playT = null;
    $('playBtn').textContent = '▶';
    $('playBtn').title = 'Play the hours'; $('playBtn').setAttribute('aria-label', 'Play the hours');
    $('playBtn').setAttribute('aria-pressed', 'false');
  }
  $('playBtn').addEventListener('click', function(){
    if(playT){ stopPlay(); return; }
    var res = shownResults();
    if(!res || res.T <= 1) return;
    this.textContent = '⏸';
    this.title = 'Pause'; this.setAttribute('aria-label', 'Pause');
    this.setAttribute('aria-pressed', 'true');
    var step = playStep(res.T);
    playT = setInterval(function(){
      var r = shownResults();
      if(!r){ stopPlay(); return; }
      setHour((hourNow() + 1) % r.T);
    }, step);
  });

  /* ── Results ── */
  var F = ED.fmt;
  function setSub(t){ $('sldSub').textContent = t; }
  function esc(s){ return ED.esc(s); }
  function name(id){ var e = ED.byId(app.model)[id]; return e ? ED.nameOf(e) : '?'; }
  var MODE_NAME = { uc: 'Unit commitment, mixed-integer', lin: 'Unit commitment, linear relaxation', edm: 'Economic dispatch', ed: 'Economic dispatch, no minimum output' };
  /* The line under the diagram says only what the metrics and the hour
     control do not: load shed, a warning in Checks, a run that failed, work
     in progress. */
  function subLine(){
    var res = app.res, r = res && res.report;
    if(!r || !r.ok) return '';
    var warns = (res.validation && res.validation.warnings) || [];
    var warnTxt = warns.length ? ' ' + (warns.length === 1 ? 'One warning' : warns.length + ' warnings') + ' in Checks.' : '';
    var shed = res.totals.shedEnergy > 1e-6 ? ' ' + F.mwh(res.totals.shedEnergy) + ' MWh of load shed.' : '';
    return (shed + warnTxt).trim();
  }
  function setSubHour(){
    var res = shownResults();
    if(!res || busyNow) return;
    setSub(subLine());
  }
  function showResults(){
    var res = app.res, r = res && res.report;
    ['mCost', 'mPrice', 'mUnits', 'mCong'].forEach(function(id){ $(id).classList.remove('neg'); $(id).classList.remove('warn'); });
    if(!r){ clearKpis(); renderCharts(); return; }
    if(r.blocked || !r.ok){
      var why = r.blocked ? r.blocked.map(function(x){ return x.msg; }).join(' ') : (r.error || 'No result.');
      setSub(r.blocked ? 'Not solved: the network has ' + (r.blocked.length === 1 ? 'a problem' : 'problems') + ' to fix first.' : 'Not solved.');
      clearKpis();
      $('mCost').textContent = r.blocked ? 'Fix ' + (r.blocked.length === 1 ? 'one problem' : r.blocked.length + ' problems') : 'Not solved';
      $('mCost').classList.add('neg');
      $('mCostSub').textContent = why;
      renderCharts(); renderTable(); renderAssumptions();
      return;
    }
    var T = res.totals, c = T.costs, C = cur(), H = res.T, o = r.opts;
    setSubHour();
    // Operating cost
    $('mCost').textContent = F.money(T.cost, C);
    var parts = [];
    parts.push('energy ' + F.money(c.energy, C));
    if(c.start + c.shut > 0.5) parts.push('start-ups and shut-downs ' + F.money(c.start + c.shut, C));
    if(c.standby > 0.5) parts.push('no-load ' + F.money(c.standby, C));
    if(c.shed > 0.5) parts.push('load shed ' + F.money(c.shed, C));
    $('mCostSub').textContent = 'Over ' + hoursText(H) + ': ' + parts.join(', ') + '.';
    if(T.shedEnergy > 1e-6) $('mCost').classList.add('warn');
    // Average price
    if(r.pricing === 'none' || !isFinite(T.avgPrice)){
      $('mPrice').textContent = '–';
      $('mPriceSub').textContent = r.pricing === 'none' ? 'No prices: the run with the commitment fixed could not be solved.' : 'No load to weight the prices by.';
    } else {
      $('mPrice').textContent = F.price(T.avgPrice, C);
      var many = app.model.el.filter(function(e){ return e.c === 'Bus'; }).length > 1;
      $('mPriceSub').textContent = 'per MWh, ' + (Math.abs(T.maxPrice - T.minPrice) < 0.005 ? 'the same in every hour' + (many ? ' and at every bus' : '') : 'from ' + F.price(T.minPrice, C) + ' to ' + F.price(T.maxPrice, C) + (many ? ' across hours and buses' : ' across the hours'));
      if(T.maxPrice >= o.voll - 1e-6 && o.shed) $('mPrice').classList.add('warn');
    }
    // Commitment
    var gens = app.model.el.filter(function(e){ return e.c === 'Generator' && res.dev[e.id]; });
    var com = gens.filter(function(e){ return res.dev[e.id].status; });
    if(com.length){
      $('mUnitsLabel').innerHTML = '<span class="tip-wrap">Start-ups <i class="tip-icon" data-tip="Times a committable unit was switched on over the horizon, and how much of their time the committable units ran.">?</i></span>';
      var ran = com.filter(function(e){ return res.dev[e.id].status.some(function(v){ return v > 1e-3; }); }).length;
      $('mUnits').textContent = fmtCount(T.starts);
      $('mUnitsSub').textContent = ran + ' of ' + com.length + ' committable unit' + (com.length === 1 ? '' : 's') + ' ran, on for ' + F.pct(100 * T.unitHoursOn / Math.max(1, T.unitHours)) + '% of their hours' + (r.mode === 'lin' ? ', as fractions of an hour' : '') + '.';
    } else {
      $('mUnitsLabel').innerHTML = '<span class="tip-wrap">Units running <i class="tip-icon" data-tip="Units that produced anything over the horizon. Economic dispatch never switches a unit off, it only sets its output.">?</i></span>';
      var ranG = gens.filter(function(e){ return res.dev[e.id].p.some(function(v){ return v > 1e-6; }); }).length;
      $('mUnits').textContent = ranG + ' of ' + gens.length;
      $('mUnitsSub').textContent = 'Peak demand ' + F.mw(T.peak) + ' MW at ' + hourText(T.peakAt, res) + '.';
    }
    // Congestion
    var brs = app.model.el.filter(function(e){ return ED.BRANCH[e.c] && res.br[e.id]; });
    var top = null, topH = 0;
    // With line limits off only an HVDC link still has a limit to reach.
    brs.filter(function(e){ return o.limits || e.c === 'Link'; }).forEach(function(e){
      var n = res.br[e.id].load.filter(function(v){ return v >= 99.95; }).length;
      if(n > topH){ top = e; topH = n; }
    });
    if(!brs.length){ $('mCong').textContent = '–'; $('mCongSub').textContent = app.model.el.filter(function(e){ return e.c === 'Bus'; }).length > 1 ? 'No branches: each bus has its own price.' : 'No branches: one bus, one price.'; }
    else if(!o.limits && top){
      $('mCong').textContent = topH + ' h';
      $('mCongSub').textContent = 'Lines unlimited; ' + ED.nameOf(top) + ' at its ' + F.mwr(res.br[top.id].rating) + ' MW limit for ' + (topH === H ? 'every hour' : topH + ' of ' + H + ' hours') + '.';
      $('mCong').classList.add('warn');
    }
    else if(!o.limits){ $('mCong').textContent = 'Off'; $('mCongSub').textContent = 'Line limits are off, so no line or transformer congests.'; }
    else if(!top){
      var hi = null, hiV = -1;
      brs.forEach(function(e){ res.br[e.id].load.forEach(function(v){ if(isFinite(v) && v > hiV){ hiV = v; hi = e; } }); });
      $('mCong').textContent = 'None';
      $('mCongSub').textContent = hi ? 'No branch reaches its limit; the most loaded is ' + ED.nameOf(hi) + ' at ' + F.pctl(hiV, 100) + '%.' : 'No branch has a limit.';
    } else {
      $('mCong').textContent = topH + ' h';
      $('mCongSub').textContent = ED.nameOf(top) + ' at its ' + F.mwr(res.br[top.id].rating) + ' MW limit for ' + (topH === H ? 'every hour' : topH + ' of ' + H + ' hours') + '.';
      $('mCong').classList.add('warn');
    }
    renderCharts();
    renderTable();
    renderAssumptions();
  }
  function fmtCount(x){ var r = Math.round(x * 10) / 10; return (Math.abs(r - Math.round(r)) < 1e-9 ? String(Math.round(r)) : r.toFixed(1)); }
  function hoursText(H){ return H === 1 ? 'one hour' : H === 24 ? 'a day' : H === 168 ? 'a week' : H % 24 === 0 && H > 24 ? H / 24 + ' days' : H + ' hours'; }
  function clearKpis(){
    ['mCost', 'mPrice', 'mUnits', 'mCong'].forEach(function(id){ $(id).textContent = '–'; $(id + 'Sub').textContent = ''; });
  }

  /* Charts: one card each, shown only when the result has something for it */
  var CARD = { disp: 'dispCard', price: 'priceCard', commit: 'commitCard', store: 'storeCard' };
  function renderCharts(){
    var res = shownResults();
    var show = window.EDCharts ? EDCharts.render(res, app.model, display(), function(h){ stopPlay(); setHour(h, true); }) : {};
    Object.keys(CARD).forEach(function(k){ $(CARD[k]).hidden = !show[k]; });
  }
  [['disp', 'Dispatch'], ['price', 'Nodal prices'], ['commit', 'Unit commitment'], ['store', 'Storage']].forEach(function(c){
    var k = c[0];
    var title = function(){ return (app.model.name ? app.model.name + ': ' : '') + c[1]; };
    var file = function(ext){ return fileBase() + '-' + c[1].toLowerCase().replace(/[^a-z]+/g, '-') + '.' + ext; };
    $(k + 'SvgBtn').addEventListener('click', function(){ var b = EDCharts.svg(k + 'Canvas', title(), k + 'Legend'); if(b) EDCharts.save(b, file('svg')); });
    $(k + 'PngBtn').addEventListener('click', function(){ EDCharts.png(k + 'Canvas', title(), k + 'Legend').then(function(b){ EDCharts.save(b, file('png')); }); });
    $(k + 'CopyBtn').addEventListener('click', function(){ SharedShare.copyImage(function(){ return EDCharts.png(k + 'Canvas', title(), k + 'Legend'); }, this); });
    $(k + 'ZoomBtn').addEventListener('click', function(){ EDCharts.resetZoom(k); });
    // Every chart but Dispatch folds away under its title, open until the reader closes it.
    if(k !== 'disp' && window.SharedFold) SharedFold.attach($(CARD[k]), {
      key: 'educ-simulator-' + k, open: true, text: { show: 'Show chart', hide: 'Hide chart' },
      bodies: ['#' + k + 'Sub', '#storePickWrap', '#' + k + 'Legend', '.canvas-wrap', '#' + k + 'Hover'],
      onOpen: function(){ var ch = window.EDCharts && EDCharts.get(k); if(ch) ch.resize(); }
    });
  });

  /* Tables */
  var tableKind = 'unit';
  function hourCost(res, t){
    var c = 0, o = res.report.opts;
    app.model.el.forEach(function(e){
      var d = res.dev[e.id];
      if(e.c !== 'Generator' || !d) return;
      c += ED.energyCost(e, d.p[t]);
      if(d.status){ c += e.start_up_cost * d.su[t] + e.shut_down_cost * d.sd[t] + e.stand_by_cost * d.status[t]; }
      else if(o.mode === 'edm' && e.committable) c += e.stand_by_cost;
    });
    Object.keys(res.bus).forEach(function(id){ c += res.bus[id].shed[t] * o.voll; });
    app.model.el.forEach(function(e){
      var b = res.br[e.id];
      if(e.c === 'Link' && b && e.both && e.efficiency < 1) c += ED.LINK_EPS * (Math.max(0, b.p0[t]) + Math.max(0, b.p1[t]));
    });
    return c;
  }
  function tableData(){
    var res = shownResults(), m = app.model, rows = [], head, units, C = cur();
    var H = res ? res.T : 0;
    var sum = function(a){ var s = 0; if(a) for(var t = 0; t < a.length; t++) s += a[t]; return s; };
    if(tableKind === 'unit'){
      head = ['Unit', 'Kind', 'Bus', 'Rating MW', 'Energy MWh', 'Capacity factor %', 'Hours on', 'Starts', 'Cost', 'Average cost per MWh'];
      units = 'Totals over the horizon, money in ' + (C || 'currency units') + '; storage counts what it gives back.';
      m.el.forEach(function(e){
        if(e.c !== 'Generator' && e.c !== 'StorageUnit') return;
        var d = res && res.dev[e.id];
        var kind = e.c === 'StorageUnit' ? 'Storage' : e.grid ? 'Grid' : e.style === 'pv' ? 'Solar' : e.style === 'wind' ? 'Wind' : e.committable ? 'Generator, committable' : 'Generator';
        var en = d ? (e.c === 'StorageUnit' ? sum(d.p.map(function(v){ return Math.max(0, v); })) : sum(d.p)) : NaN;
        var on = d && d.status ? sum(d.status) : NaN, st = d && d.su ? sum(d.su) : NaN;
        rows.push({ id: e.id, cells: [ED.nameOf(e), kind, e.bus ? name(e.bus) : 'not on a bus', F.mwr(e.p_nom), d ? F.mwh(en) : '–',
          d && e.c === 'Generator' && e.p_nom > 0 ? F.pct(100 * en / (e.p_nom * H)) : '–',
          isFinite(on) ? fmtCount(on) : '–', isFinite(st) ? fmtCount(st) : '–',
          d && e.c === 'Generator' ? F.money(d.cost, C) : '–', d && e.c === 'Generator' && en > 1e-9 ? F.price(d.cost / en, C) : '–'], neg: [] });
      });
    } else if(tableKind === 'bus'){
      head = ['Bus', 'Nominal kV', 'Average price', 'Lowest price', 'Highest price', 'Demand MWh', 'Shed MWh'];
      units = 'Prices in ' + (C || 'currency units') + ' per MWh.';
      m.el.forEach(function(e){
        if(e.c !== 'Bus') return;
        var b = res && res.bus[e.id];
        var avg = NaN, lo = NaN, hi = NaN;
        if(b){
          var wp = 0, wl = 0, s = 0, n = 0;
          b.price.forEach(function(v, t){ if(!isFinite(v)) return; wp += v * b.load[t]; wl += b.load[t]; s += v; n++; if(!(lo <= v)) lo = v; if(!(hi >= v)) hi = v; });
          avg = wl > 0 ? wp / wl : n ? s / n : NaN;
        }
        var shed = b ? sum(b.shed) : 0;
        rows.push({ id: e.id, cells: [ED.nameOf(e), e.v_nom, b ? F.price(avg, C) : '–', b ? F.price(lo, C) : '–', b ? F.price(hi, C) : '–', b ? F.mwh(sum(b.load)) : '–', b ? F.mwh(shed) : '–'],
                    neg: shed > 1e-6 ? [6] : [] });
      });
    } else if(tableKind === 'branch'){
      head = ['Branch', 'Kind', 'From', 'To', 'Limit MW', 'Highest flow MW', 'Highest loading %', 'Hours at limit', 'Energy MWh', 'Losses MWh'];
      units = '';
      m.el.forEach(function(e){
        if(!ED.BRANCH[e.c]) return;
        var r = res && res.br[e.id];
        var hiF = 0, hiL = NaN, at = 0, en = 0, loss = 0;
        if(r) for(var t = 0; t < H; t++){
          var f = Math.max(Math.abs(r.p0[t]), Math.abs(r.p1[t]));
          if(f > hiF) hiF = f;
          if(isFinite(r.load[t]) && !(hiL >= r.load[t])) hiL = r.load[t];
          if(r.load[t] >= 99.95) at++;
          en += Math.abs(r.p0[t]); loss += r.loss[t];
        }
        var lim = r ? (res.report.opts.limits && isFinite(r.rating) ? F.mwr(r.rating) : 'none') : (isFinite(ED.rating(e, ED.byId(m)[e.bus0])) ? F.mwr(ED.rating(e, ED.byId(m)[e.bus0])) : 'none');
        rows.push({ id: e.id, cells: [ED.nameOf(e), ED.WORD[e.c], name(e.bus0), name(e.bus1), lim, r ? F.mw(hiF) : '–', r && isFinite(hiL) ? F.pctl(hiL, 100) : '–', r ? String(at) : '–', r ? F.mwh(en) : '–', r ? F.mwh(loss) : '–'],
                    neg: at ? [7] : [] });
      });
    } else {
      head = ['Hour', 'Demand MW', 'Generation MW', 'Storage MW', 'Shed MW', 'Curtailed MW', 'Average price', 'Cost'];
      units = 'Money in ' + (C || 'currency units') + '; storage is positive when discharging.';
      if(res){
        var T = res.totals;
        for(var t = 0; t < H; t++){
          var wp = 0, wl = 0;
          Object.keys(res.bus).forEach(function(id){ var b = res.bus[id]; if(isFinite(b.price[t])){ wp += b.price[t] * b.load[t]; wl += b.load[t]; } });
          rows.push({ id: 'h' + t, hour: t, cells: [hourText(t, res), F.mw(T.load[t]), F.mw(T.gen[t]), F.mw(T.store[t]), F.mw(T.shed[t]), F.mw(T.curtail[t]), wl > 0 ? F.price(wp / wl, C) : '–', F.money(hourCost(res, t), C)],
                      neg: T.shed[t] > 1e-6 ? [4] : [] });
        }
      }
    }
    return { head: head, rows: rows, units: units };
  }
  function renderTable(){
    var t = tableData();
    $('tableUnits').textContent = t.units;
    $('tableUnits').hidden = !t.units;
    var h = '<table><thead><tr>' + t.head.map(function(x){ return '<th>' + SharedTable.head(x) + '</th>'; }).join('') + '</tr></thead><tbody>';
    t.rows.forEach(function(r){
      var selected = r.hour !== undefined ? r.hour === hourNow() : app.sel.has(r.id);
      h += '<tr data-row="' + r.id + '"' + (selected ? ' class="is-sel"' : '') + '>' + r.cells.map(function(c, i){
        return '<td' + (r.neg.indexOf(i) >= 0 ? ' class="neg"' : '') + '>' + esc(c) + '</td>';
      }).join('') + '</tr>';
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
  $('tableWrap').addEventListener('click', function(e){
    var tr = e.target.closest('tr[data-row]');
    if(!tr) return;
    var key = tr.getAttribute('data-row');
    if(key.charAt(0) === 'h'){ stopPlay(); setHour(+key.slice(1)); renderTable(); return; }
    if(app.readOnly) return;
    app.select([+key]);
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
    a.download = 'dispatch-' + { unit: 'units', bus: 'buses', branch: 'branches', hour: 'hours' }[tableKind] + '.csv';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function(){ URL.revokeObjectURL(a.href); }, 1000);
  });
  if(window.SharedFold) SharedFold.attach($('tablesCard'), { key: 'educ-simulator', bodies: ['#tableUnits', '#tableWrap'] });

  /* What this assumes, from the reader's own network */
  function renderAssumptions(){
    var res = shownResults(), m = app.model, o = res ? res.report.opts : solveOptions(), li = [], C = cur();
    var has = function(c, f){ return m.el.some(function(e){ return e.c === c && (!f || f(e)); }); };
    var branches = has('Line') || has('Transformer');
    li.push('<strong>One-hour steps over ' + hoursText(o.hours) + ' from ' + ED.hourLabel(0, o.hours, o.start) + ',</strong> solved together as one problem.');
    if(branches) li.push('<strong>A lossless DC power flow:</strong> power divides between paths by reactance, every voltage is 1 p.u., and there is no reactive power.');
    if(o.mode === 'uc') li.push('<strong>Committable units are on or off in each hour.</strong> On, they run between their minimum and their rating; the cost is proved within ' + (o.gap * 100) + '% of the best possible.');
    else if(o.mode === 'lin') li.push('<strong>Commitment is relaxed:</strong> a unit may be partly on, so its minimum output and start-up costs are shared out, and the cost is a lower bound on the true one.');
    else if(o.mode === 'edm') li.push('<strong>Economic dispatch: every unit is on in every hour,</strong> between its minimum stable loading and its rating, so there are no start-ups and no minimum up or down times' +
      (has('Generator', function(e){ return e.committable && e.stand_by_cost > 0; }) ? '. Committable units pay their no-load cost in every hour.' : '.'));
    else if(has('Generator', function(e){ return e.committable || e.p_min_pu > 0; })) li.push('<strong>Economic dispatch with no minimum output:</strong> every unit can run anywhere from zero to its rating, so start-up costs, minimum stable loading and minimum up and down times are left out.');
    if(ED.commits(o.mode) && has('Generator', function(e){ return !e.committable && e.p_min_pu > 0; }))
      li.push('<strong>Units that are not committable are always on,</strong> never below their minimum stable loading, or below what is available when that is less.');
    if(has('Generator', ED.hasCurve)) li.push('<strong>A marginal cost that rises with the output is solved as ' + ED.CURVE_PIECES + ' straight pieces</strong> of its cost curve, from 0 MW to the minimum stable loading and on to the rating: exact at every breakpoint and a little above the curve between them, so prices step from piece to piece.' +
      (o.mode === 'lin' ? ' In the relaxation the pieces follow the unit’s output, not the share of it that is on.' : ''));
    if(res){
      if(res.report.pricing === 'fixed' || res.report.pricing === 'fixed-noramp')
        li.push('<strong>Prices come from a second, linear run</strong> with the commitment held as found. A unit that is off can only set the price above every unit running, as the next to start.' +
          (res.report.pricing === 'fixed-noramp' ? ' Ramp limits were left out of that run, since it could not be solved with them.' : ''));
      else if(res.report.pricing === 'lp') li.push('<strong>Prices are the duals of each bus’s power balance:</strong> what one more MW there would cost in that hour.');
    }
    if(o.shed) li.push('<strong>Load that cannot be served is shed at ' + F.money(o.voll, C) + ' per MWh,</strong> which caps every price.');
    else li.push('<strong>Every MW of demand must be served:</strong> with no load shedding, a shortfall makes the problem infeasible.');
    if(branches && !o.limits) li.push('<strong>Line and transformer limits are ignored,</strong> so power still splits by reactance; an HVDC link still keeps its rating.');
    if(has('Generator', function(e){ return e.committable; }) && ED.commits(o.mode))
      li.push('<strong>Committable units start the horizon as set:</strong> one running has met its minimum up time, one off its minimum down time.');
    if(has('Generator', function(e){ return e.ramp_limit_up < 1 || e.ramp_limit_down < 1; })) li.push('<strong>Ramp limits cap the change in output from one hour to the next.</strong>' +
      (ED.commits(o.mode) && has('Generator', function(e){ return e.committable && (e.ramp_limit_up < 1 || e.ramp_limit_down < 1); }) ? ' A committable unit that starts up reaches at most its minimum plus one hour’s ramp up, and one that shuts down falls from at most its minimum plus one hour’s ramp down.' : ''));
    if(has('StorageUnit')){
      var st = m.el.filter(function(e){ return e.c === 'StorageUnit' && ED.onBus(m, e); });
      var cyc = st.every(function(e){ return e.cyclic; });
      li.push('<strong>Storage loses its round-trip efficiency</strong> half on the way in and half on the way out' + (cyc ? ', and ends the horizon holding what it started with.' : '.'));
    }
    if(has('Link')) li.push('<strong>HVDC links carry what the optimiser sets,</strong> up to their rating, and lose (1 − efficiency) of it. They are not bound by reactance.' +
      (has('Link', function(e){ return e.both && e.efficiency < 1; }) ? ' A lossy one that runs both ways costs a token ' + ED.LINK_EPS + ' per MWh sent, so it never sends both ways at once.' : ''));
    // Each profile by what sets its days: a file, daily variability, or its shape alone.
    var shaped = m.el.filter(function(e){ return (e.c === 'Load' || e.c === 'Generator') && ED.onBus(m, e); });
    var placed = window.REW ? shaped.filter(function(e){ return placeable(e) && ED.locCovers(e, o.hours, o.start); }) : [];
    var fromFile = shaped.some(function(e){ return ED.hasTs(e) && !e.loc; }), plain = shaped.filter(function(e){ return !ED.hasTs(e) && !Array.isArray(e.dprof); });
    var daily = shaped.some(function(e){ return !ED.hasTs(e) && Array.isArray(e.dprof) && ED.dailyOn(e); });
    var builtIn = plain.some(ED.ownWeek), weather = plain.some(function(e){ return ED.ownWeek(e) && ED.baseOf(e).kind === 'gen'; });
    var custom = plain.some(function(e){ return Array.isArray(e.prof) && !ED.baseOf(e); });
    if(fromFile) li.push('<strong>Profiles from a file are taken hour by hour</strong> as the file gives them, each row placed on its hour by its date and time.');
    // Based on location: where and when, then how the weather becomes each unit's output.
    if(placed.length){
      var list = function(parts){ return parts.length < 2 ? parts.join('') : parts.slice(0, -1).join(', ') + ' and ' + parts[parts.length - 1]; };
      var at = function(e){ return REW.read(e.loc, ED.genType(e)); }, nm = function(e){ return esc(ED.nameOf(e)); };
      li.push('<strong>' + list(placed.map(nm)) + ' follow' + (placed.length === 1 ? 's' : '') + ' NASA POWER’s hourly weather where ' + (placed.length === 1 ? 'it stands' : 'they stand') + ',</strong> on the clock there: ' +
        list(placed.map(function(e){ var l = at(e), sp = locSpan(l, o); return nm(e) + ' at ' + esc(l.name || REW.coordText(l.lat, l.lon)) + ' ' + sp.words; })) +
        ', the horizon’s own dates and hours in the weather year. Output may be spilled.');
      var pvs = placed.filter(function(e){ return ED.genType(e) === 'pv'; }), wds = placed.filter(function(e){ return ED.genType(e) === 'wind'; });
      var rig = function(l){ return l.trk === 'fix' ? 'panels fixed at ' + REW.tiltOf(l) + '° facing the equator' : l.trk === '2ax' ? 'dual-axis trackers' : 'single-axis trackers turning up to 60° each way, backtracking'; };
      if(pvs.length) li.push('<strong>Solar from the weather</strong> takes each hour’s sunlight on the ground and its diffuse part, with the sun’s place every 10 minutes, onto ' +
        list(pvs.map(function(e){ var l = at(e); return nm(e) + '’s ' + rig(l) + ' at a DC:AC ratio of ' + l.ilr; })) +
        '. The cells lose 0.35% of their power for each °C above 25 °C, warmed by the sun and cooled by the wind; 14% is lost on the DC side and 4% in the inverters, which clip anything above their rating.');
      if(wds.length) li.push('<strong>Wind from the weather</strong> takes NASA’s wind at 50 m to the hub with each hour’s own shear from 10 m, corrected to the air’s density, through ' +
        list(wds.map(function(e){ var l = at(e); return nm(e) + '’s turbines at a ' + l.hub + ' m hub, cutting in at ' + l.ci + ' m/s, rated at ' + l.vr + ' m/s and cutting out at ' + l.co + ' m/s'; })) +
        '. A farm’s turbines meet a spread of winds, so the curve is smoothed, and 15% is lost to wakes, outages and the electrical system.');
    }
    if(daily) li.push('<strong>Daily variability multiplies the hourly profile:</strong> 80% at 14:00 on a 50% day is 40% of the peak or rating. The days run Monday to Sunday by the calendar.');
    if(builtIn && o.hours > 24) li.push('<strong>Built-in profiles change from day to day:</strong> ' + (weather ? 'demand follows the weekday, with a weekend day of its own that wakes later and runs lower, and the older solar and wind shapes have cloudier and calmer days.' : 'demand follows the weekday, with a weekend day of its own that wakes later and runs lower.'));
    else if(custom && o.hours > 24) li.push('<strong>Custom profiles repeat every day</strong> of the horizon' + (daily ? ' unless daily variability is on.' : '.'));
    li.push('<strong>No reserve is held</strong> and forecasts are perfect: every unit may run to its rating, and solar, wind and demand are known for every hour' + (placed.length ? ', the weather included' : '') + '.');
    if(has('Line', function(e){ return !!ED.lineType(e); }))
      li.push('<strong>Standard line types use 50 Hz data.</strong> A typed line is rated √3 × voltage × rated current × circuits.');
    $('assumptions').innerHTML = li.map(function(x){ return '<li>' + x + '</li>'; }).join('');
  }

  /* ── The share signature: what the diagram draws, to tell when it has settled ── */
  function setSig(d){
    var res = app.res;
    var digest = !res ? '' : res.report && res.report.ok ? JSON.stringify(res.raw, function(k, v){ return typeof v === 'number' ? Math.round(v * 1e6) / 1e6 : v; }) : 'err';
    if(!res){ stage.removeAttribute('data-share-sig'); return; }
    stage.setAttribute('data-share-sig', ED.hash(JSON.stringify(ED.compact(app.model)) + JSON.stringify(d) + (window.FirmStyles ? FirmStyles.current() : '') + digest + (isStale() ? 'stale' : '')));
  }

  /* ── Hover readout, at the hour shown ── */
  var hovered = null;
  app.hover = function(id){
    if(id === hovered) return;
    hovered = id;
    writeHover(id !== null && id !== undefined ? id : (app.sel.size === 1 ? app.sel.values().next().value : null));
  };
  function writeHover(id){
    var box = $('hoverBox');
    var e = id !== null && id !== undefined ? ED.byId(app.model)[id] : null;
    if(!e){ box.innerHTML = app.readOnly ? 'Hover or tap an element to read its values.' : 'Hover or tap an element to read its values. Drag a part from the toolbar onto the diagram to add it.'; return; }
    var res = shownResults(), parts = [], h = hourNow(), C = cur();
    var n = '<strong>' + esc(ED.nameOf(e)) + '</strong>';
    var mono = function(s){ return '<span class="mono">' + s + '</span>'; };
    var when = res ? ' at ' + hourText(h, res) : '';
    if(e.c === 'Bus'){
      parts.push(n + ', ' + e.v_nom + ' kV bus' + when);
      var r = res && res.bus[e.id];
      if(r){
        parts.push('price ' + mono(F.price(r.price[h], C) + '/MWh'));
        parts.push('net injection ' + mono(F.mw(r.p[h]) + ' MW'));
        if(r.load[h] > 1e-9) parts.push('demand ' + mono(F.mw(r.load[h]) + ' MW'));
        if(r.shed[h] > 1e-6) parts.push('shed ' + mono(F.mw(r.shed[h]) + ' MW'));
      }
    } else if(ED.BRANCH[e.c]){
      parts.push(n + ', ' + (e.c === 'Link' ? 'HVDC link' : ED.WORD[e.c].toLowerCase()) + ' from ' + esc(name(e.bus0)) + ' to ' + esc(name(e.bus1)) + when);
      var b = res && res.br[e.id];
      if(b){
        parts.push('in at ' + esc(name(e.bus0)) + ' ' + mono(F.mw(b.p0[h]) + ' MW'));
        parts.push('in at ' + esc(name(e.bus1)) + ' ' + mono(F.mw(b.p1[h]) + ' MW'));
        if(e.c === 'Link') parts.push('losses ' + mono(F.mw(b.loss[h]) + ' MW'));
        if(isFinite(b.load[h])) parts.push('loading ' + mono(F.pctl(b.load[h], 100) + '%') + ' of ' + mono(F.mwr(b.rating) + ' MW'));
      }
    } else {
      var kind = e.c === 'Generator' ? (e.grid ? 'grid' : e.style === 'pv' ? 'solar' : e.style === 'wind' ? 'wind' : 'generator') : ED.WORD[e.c].toLowerCase();
      parts.push(n + ', ' + kind + (e.bus ? ' on ' + esc(name(e.bus)) : ', not on a bus') + when);
      var dv = res && res.dev[e.id];
      if(dv){
        if(e.c === 'Generator'){
          parts.push('output ' + mono(F.mw(dv.p[h]) + ' MW') + ' of ' + mono(F.mw(dv.avail[h]) + ' MW') + ' available');
          if(dv.status) parts.push(dv.status[h] > 0.999 ? (dv.su[h] > 0.5 ? 'starts this hour' : 'running') : dv.status[h] < 0.001 ? (dv.sd[h] > 0.5 ? 'shuts down this hour' : 'off') : 'running ' + Math.round(dv.status[h] * 100) + '%');
          parts.push((ED.hasCurve(e) ? 'marginal cost ' : 'at ') + mono(F.price(ED.mcAt(e, dv.p[h]), C) + '/MWh'));
        } else if(e.c === 'StorageUnit'){
          parts.push(dv.p[h] > 1e-6 ? 'discharging ' + mono(F.mw(dv.p[h]) + ' MW') : dv.p[h] < -1e-6 ? 'charging ' + mono(F.mw(-dv.p[h]) + ' MW') : 'idle');
          parts.push('holding ' + mono(F.mwh(dv.soc[h]) + ' MWh') + ' of ' + mono(F.mwh(dv.cap) + ' MWh'));
        } else parts.push('demand ' + mono(F.mw(dv.p[h]) + ' MW'));
      }
    }
    box.innerHTML = parts.join(' · ');
  }

  /* ── Selection ── */
  app.select = function(ids, add){
    if(app.readOnly) return;
    if(!add) app.sel = new Set();
    (ids || []).forEach(function(id){
      if(add && app.sel.has(id)) app.sel.delete(id); else app.sel.add(id);
    });
    renderOverlay();
    renderInspector();
    writeHover(app.sel.size === 1 ? app.sel.values().next().value : null);
    Array.prototype.forEach.call(document.querySelectorAll('#tableWrap tr[data-row]'), function(tr){
      var k = tr.getAttribute('data-row');
      if(k.charAt(0) !== 'h') tr.classList.toggle('is-sel', app.sel.has(+k));
    });
    document.body.classList.toggle('ed-sheet', app.sel.size > 0 && window.matchMedia('(max-width:1100px)').matches);
    document.body.classList.toggle('ed-has-sel', app.sel.size > 0);
    if(window.SharedCtrl){
      var overlay = document.body.classList.contains('ed-sheet') || document.documentElement.classList.contains('sld-full-open');
      if(app.sel.size && !overlay && !SharedCtrl.isOpen()) SharedCtrl.open();
      SharedCtrl.hold('selection', app.sel.size > 0 && overlay);
    }
    if(app.sel.size) showTab('element');
  };

  /* ── New elements, sized to the voltage they join ── */
  var LINE_BY_KV = [[0.4, 'NAYY 4x150 SE', 0.2], [10, 'NA2XS2Y 1x240 RM/25 6/10 kV', 2], [20, 'NA2XS2Y 1x240 RM/25 12/20 kV', 3],
                    [110, '243-AL1/39-ST1A 110.0', 20], [220, 'Al/St 240/40 2-bundle 220.0', 50], [380, 'Al/St 240/40 4-bundle 380.0', 80]];
  function scaleFor(kv){ return kv <= 1 ? 0.01 : kv <= 36 ? 0.1 : kv <= 150 ? 1 : 5; }
  app.newElement = function(c, extra){
    var m = app.model, id = m.next++;
    var e = { c: ED.toolClass(c), id: id, name: c === 'Grid' ? 'Grid ' + id : '' };
    var d = ED.DEFAULTS[e.c];
    for(var k in d) e[k] = d[k];
    var nw = ED.NEW[c] || {};
    for(var k2 in nw) e[k2] = nw[k2];
    for(var k3 in extra) e[k3] = extra[k3];
    var byId = ED.byId(m);
    var kv = e.c === 'Bus' ? e.v_nom : ED.isBranch(e) ? (byId[e.bus0] ? byId[e.bus0].v_nom : 110) : (byId[e.bus] ? byId[e.bus].v_nom : 110);
    var s = scaleFor(kv);
    if(e.c === 'Line'){
      var t = LINE_BY_KV.filter(function(r){ return r[0] === kv; })[0];
      if(t && ED.types.line[t[1]]){ e.type = t[1]; e.length = t[2]; e.r = 0; e.x = 0; e.s_nom = 0; }
      else { var z = kv * kv / 100; e.x = +(0.1 * z).toPrecision(3); e.r = +(0.0125 * z).toPrecision(3); e.s_nom = 100 * s; }
    }
    if(e.c === 'Transformer'){ e.s_nom = kv <= 1 ? 0.63 : kv <= 36 ? 0.63 : kv <= 150 ? 40 : 250; e.x = kv <= 36 ? 0.06 : 0.12; e.r = 0.01; }
    if(e.c === 'Load') e.p_set = 50 * s;
    if(e.c === 'Generator' && !e.grid) e.p_nom = 100 * s;
    if(e.c === 'Generator' && e.grid) e.p_nom = 1000 * s;
    if(e.c === 'StorageUnit') e.p_nom = 20 * s;
    if(e.c === 'Link') e.p_nom = 100 * s;
    m.el.push(e);
    return e;
  };
  app.deleteSelected = function(){
    if(!app.sel.size) return;
    var gone = app.sel, m = app.model, L = app.L;
    m.el.forEach(function(e){
      if(ED.DEVICE[e.c] && gone.has(e.bus) && !gone.has(e.id)){
        var g = L.dev[e.id];
        e.bus = null;
        e.at = g ? [Math.round(g.cx / G), Math.round(g.cy / G)] : [0, 0];
      }
    });
    m.el = m.el.filter(function(e){ return !gone.has(e.id) && !(ED.BRANCH[e.c] && (gone.has(e.bus0) || gone.has(e.bus1))); });
    app.sel = new Set();
    app.change('elec');
  };
  app.duplicateSelected = function(){
    if(!app.sel.size) return;
    var m = app.model, map = {}, added = [];
    var src = m.el.filter(function(e){ return app.sel.has(e.id); });
    src.forEach(function(e){
      var c = JSON.parse(JSON.stringify(e));
      c.id = m.next++;
      map[e.id] = c.id;
      if(c.name) c.name = c.name + ' copy';
      if(c.c === 'Bus') c.at = [c.at[0] + 3, c.at[1] + 3, c.at[2], c.at[3]];
      else if(ED.DEVICE[c.c] && c.bus === null && c.at) c.at = [c.at[0] + 3, c.at[1] + 3];
      else if(ED.DEVICE[c.c] && c.at) c.at = null;
      if(ED.BRANCH[c.c]) c.at = null;
      added.push(c);
    });
    added.forEach(function(c){
      if(ED.BRANCH[c.c]){ if(map[c.bus0]) c.bus0 = map[c.bus0]; if(map[c.bus1]) c.bus1 = map[c.bus1]; }
      if(ED.DEVICE[c.c] && map[c.bus]) c.bus = map[c.bus];
      m.el.push(c);
    });
    app.sel = new Set(added.map(function(c){ return c.id; }));
    app.change('elec');
  };

  /* ── The inspector ── */
  var TIP = {
    locYr: 'The year of NASA POWER’s hourly weather it runs on, from 2001 to last year. The horizon’s dates and hours are taken from that year.',
    trk: '<ul><li><strong>Single-axis:</strong> rows on a north–south axis turn east to west, up to 60° each way, backtracking, as most new farms are built.</li><li><strong>Fixed tilt:</strong> facing the equator.</li><li><strong>Dual-axis:</strong> always facing the sun.</li></ul>',
    tilt: 'Degrees from flat, facing the equator. Blank takes the latitude’s, up to 60°.',
    ilr: 'The panels’ DC rating over the inverters’ AC rating. Above 1 the inverters clip the brightest hours. Its rating here is the AC rating.',
    hub: 'Height of the rotor’s centre. NASA gives the wind at 10 and 50 m, and each hour’s own change between the two carries it up to the hub.',
    ci: 'The wind the turbines start giving power at.',
    vr: 'The wind they reach their rating at. Between cut-in and rated, output rises with the cube of the wind.',
    co: 'The wind they stop at, to protect themselves.',
    v_nom: 'The line-to-line voltage the bus is rated at. Line types and per-unit values are on it.',
    length: 'Route length. A line type gives its reactance per kilometre.',
    num_parallel: 'Identical circuits side by side: reactance divides and rating multiplies.',
    r: 'Series resistance of the whole line. A DC power flow is lossless, so it is kept for reference only.',
    x: 'Series reactance of the whole line, not per kilometre. Power divides between paths by it.',
    s_nom: 'The most the line may carry. 0 means no limit.',
    tx_s: 'The most it may carry, and the base its reactance is per unit on.',
    tx_x: 'Series reactance, per unit on the transformer’s own rating.',
    tx_r: 'Series resistance, per unit on its rating, kept for reference: the DC power flow is lossless.',
    grid_nom: 'The most that can be imported.',
    mc: 'What one more MWh from it costs: fuel and variable running costs. The merit order is sorted by it.',
    mcurve: '<ul><li><strong>Scalar:</strong> every MWh costs the same.</li><li><strong>Linear:</strong> it rises in a straight line with the output, a + b × P.</li><li><strong>Quadratic:</strong> it rises along a curve, a + b × P + c × P².</li></ul>',
    mc_b: { lin: 'How much dearer each MWh gets per MW more output: b in a + b × P. An hour at P MW then costs a × P + b × P² / 2. Below 0 each MWh gets cheaper, which a cost curve cannot do: it has to rise or stay flat.',
            quad: 'How much dearer each MWh gets per MW more output at the start: b in a + b × P + c × P². Below 0 it starts by getting cheaper, so the curvature has to turn it back up straight away.' },
    mc_c: 'Bends the line: c in a + b × P + c × P². Above 0 it gets dearer faster as the output rises; below 0, slower. An hour costs a × P + b × P² / 2 + c × P³ / 3.',
    grid_mc: 'The price paid for each MWh imported.',
    committable_on: 'The unit is switched on or off hour by hour, with the costs and limits below.',
    committable_off: 'The unit is always available, from zero to its rating, with no start-up cost or minimum output.',
    p_min: { com: 'The least it can run at while on, as a share of its rating. Unit commitment switches it off rather than run it lower.',
             on: 'It is always on, so it never runs below this share of its rating, or below what is available when that is less.',
             ed: 'The least it runs at while on. Economic dispatch with no minimum output leaves it out and runs every unit from zero.' },
    type: { '': '<strong>Generator:</strong> a thermal or hydro unit: a minimum stable loading, a marginal cost that can rise with its output, commitment and ramp limits.',
            pv: '<strong>Solar:</strong> produces up to what the sun gives in each hour, and any of it can be spilled. No minimum, commitment or ramp limit.',
            wind: '<strong>Wind:</strong> produces up to what the wind gives in each hour, and any of it can be spilled. No minimum, commitment or ramp limit.',
            grid: '<strong>Grid:</strong> an external grid, imported from at its price up to its limit in any hour.' },
    min_up: 'Hours it must stay on once started.',
    min_down: 'Hours it must stay off once stopped.',
    standby: 'Paid for every hour it is on, whatever it produces.',
    init: 'Its state just before the first hour.<ul><li><strong>Running:</strong> it has already met its minimum up time.</li><li><strong>Off:</strong> it has already met its minimum down time.</li></ul>',
    ramp_up: 'The most its output can rise from one hour to the next, as a share of its rating. 100% is no limit. A committable unit starting up reaches at most its minimum plus this.',
    ramp_down: 'The most its output can fall from one hour to the next. 100% is no limit. A committable unit shuts down from at most its minimum plus this.',
    load_p: 'Demand at the profile’s highest hour. The profile scales it hour by hour.',
    store_p: 'The most it can charge or discharge at.',
    store_h: 'How long it can discharge at full power. Energy capacity is power × hours.',
    eff: 'Share of the energy put in that comes back out, lost half on the way in and half on the way out.',
    cyclic: 'It must refill what it used by the last hour, so it cannot empty itself for free at the end of the horizon.',
    soc0: 'How full it is at the start, as a share of its energy capacity.',
    link_nom: 'The most it can send, in either direction it runs.',
    link_eff: 'Share of the power sent that arrives at the far end.',
    link_both: '<ul><li><strong>Both ways:</strong> either direction, up to its rating.</li><li><strong>One way:</strong> only from its first end, the bus it was drawn from.</li></ul>',
    upright: 'Stands the bar on end. R does the same to every selected bus.',
    upnode: 'Devices leave the node left and right instead of above and below. R does the same to every selected bus.'
  };
  function F_(k, label, unit, o){ o = o || {}; o.k = k; o.label = label; o.unit = unit; return o; }
  var typed = function(e){ return !!ED.lineType(e); }, custom = function(e){ return !ED.lineType(e); };
  var isCom = function(e){ return !!e.committable; };
  /* A generator's type decides what it offers: a Generator everything, Solar,
     Wind and Grid their rating, price and availability. Another type shows a
     Generator's value too when it holds something other than the default, so
     nothing the run reads is ever hidden; changing the type resets them. */
  var isGenType = function(e){ return e.c === 'Generator' && !ED.genType(e); };
  function holds(e, k){ var d = ED.DEFAULTS[e.c][k]; return JSON.stringify(e[k]) !== JSON.stringify(d); }
  function genField(k, also){ return function(e){ return (isGenType(e) || holds(e, k)) && (!also || also(e)); }; }
  var curveShown = genField('mcurve');
  var isCurve = function(e){ return e.mcurve === 'lin' || e.mcurve === 'quad'; };
  function pMinTip(e){ return solveOptions().mode === 'ed' ? TIP.p_min.ed : e.committable && solveOptions().mode !== 'edm' ? TIP.p_min.com : TIP.p_min.on; }
  var notCyclic = function(e){ return !e.cyclic; };
  var FIELDS = {
    Bus: [F_('style', 'Shape', '', { kind: 'seg', opts: [['', 'Bar'], ['node', 'Node']] }),
          F_('v_nom', 'Nominal voltage', 'kV', { min: 0.1, max: 1500, tip: TIP.v_nom })],
    Line: [F_('type', 'Line type', '', { kind: 'linetype' }),
           F_('length', 'Length', 'km', { min: 0, max: 5000, tip: TIP.length, show: typed }),
           F_('num_parallel', 'Parallel circuits', '', { min: 1, max: 20, step: 1, tip: TIP.num_parallel, show: typed }),
           F_('x', 'Reactance', 'Ω', { min: -1e5, max: 1e5, tip: TIP.x, show: custom }),
           F_('r', 'Resistance', 'Ω', { min: 0, max: 1e5, tip: TIP.r, show: custom }),
           F_('s_nom', 'Rating', 'MW', { min: 0, max: 1e5, tip: TIP.s_nom, show: custom })],
    Transformer: [F_('s_nom', 'Rating', 'MVA', { min: 0, max: 1e5, tip: TIP.tx_s }),
           F_('x', 'Reactance', 'p.u.', { min: -10, max: 10, step: 0.0001, tip: TIP.tx_x }),
           F_('r', 'Resistance', 'p.u.', { min: 0, max: 10, step: 0.0001, tip: TIP.tx_r })],
    Generator: [F_('sym', 'Type', '', { kind: 'seg', opts: [['', 'Generator'], ['pv', 'Solar'], ['wind', 'Wind'], ['grid', 'Grid']], wide: true, tipOptions: true, tip: function(e){ return TIP.type[ED.genType(e)]; } }),
           F_('p_nom', 'Rating', 'MW', { min: 0, max: 1e5, tip: function(e){ return e.grid ? TIP.grid_nom : ''; } }),
           F_('p_min_pu', 'Minimum stable loading', '%', { scale: 100, min: 0, max: 100, step: 0.1, tip: pMinTip, show: genField('p_min_pu'), after: function(e){ return derivedHtml(e); } }),
           F_('marginal_cost', 'Marginal cost', '/MWh', { money: true, min: -1e4, max: 1e5, tip: function(e){ return e.grid ? TIP.grid_mc : TIP.mc; }, show: function(e){ return !curveShown(e); } }),
           F_('prof', 'Availability', '', { kind: 'profile' }),
           F_('mcurve', 'Marginal cost', '', { kind: 'seg', opts: [['', 'Scalar'], ['lin', 'Linear'], ['quad', 'Quadratic']], wide: true, tip: TIP.mcurve, show: curveShown, group: 'Cost' }),
           F_('marginal_cost', function(e){ return isCurve(e) ? 'At 0 MW' : 'At any output'; }, '/MWh', { money: true, min: -1e4, max: 1e5, tip: function(e){ return isCurve(e) ? '' : TIP.mc; }, show: curveShown }),
           F_('marginal_cost_quadratic', 'Slope', '/MWh per MW', { money: true, stack: true, scale: 2, min: -2e3, max: 2e3, tip: function(e){ return TIP.mc_b[e.mcurve === 'quad' ? 'quad' : 'lin']; }, show: function(e){ return curveShown(e) && isCurve(e); } }),
           F_('marginal_cost_cubic', 'Curvature', '/MWh per MW²', { money: true, stack: true, scale: 3, min: -3e3, max: 3e3, tip: TIP.mc_c, show: function(e){ return curveShown(e) && e.mcurve === 'quad'; } }),
           F_('curve', '', '', { kind: 'costcurve', show: function(e){ return curveShown(e) && isCurve(e); } }),
           F_('committable', 'Committable', '', { kind: 'toggle', tip: function(e){ return e.committable ? TIP.committable_on : TIP.committable_off; }, show: genField('committable'), group: 'Commitment' }),
           F_('min_up_time', 'Minimum up time', 'h', { min: 0, max: 168, step: 1, tip: TIP.min_up, show: genField('min_up_time', isCom) }),
           F_('min_down_time', 'Minimum down time', 'h', { min: 0, max: 168, step: 1, tip: TIP.min_down, show: genField('min_down_time', isCom) }),
           F_('start_up_cost', 'Start-up cost', '', { money: true, min: 0, max: 1e8, show: genField('start_up_cost', isCom) }),
           F_('shut_down_cost', 'Shut-down cost', '', { money: true, min: 0, max: 1e8, show: genField('shut_down_cost', isCom) }),
           F_('stand_by_cost', 'No-load cost', '/h', { money: true, min: 0, max: 1e7, tip: TIP.standby, show: genField('stand_by_cost', isCom) }),
           F_('init', 'Before the first hour', '', { kind: 'seg', opts: [[1, 'Running'], [0, 'Off']], tip: TIP.init, show: genField('init', isCom) }),
           F_('ramp_limit_up', 'Ramp up limit', '%/h', { scale: 100, min: 1, max: 100, step: 0.1, tip: TIP.ramp_up, show: genField('ramp_limit_up'), group: 'Ramping' }),
           F_('ramp_limit_down', 'Ramp down limit', '%/h', { scale: 100, min: 1, max: 100, step: 0.1, tip: TIP.ramp_down, show: genField('ramp_limit_down') })],
    Load: [F_('p_set', 'Peak demand', 'MW', { min: 0, max: 1e5, tip: TIP.load_p }),
           F_('prof', 'Profile', '', { kind: 'profile' })],
    StorageUnit: [F_('p_nom', 'Power rating', 'MW', { min: 0, max: 1e5, tip: TIP.store_p }),
           F_('max_hours', 'Hours at full power', 'h', { min: 0, max: 1000, tip: TIP.store_h }),
           F_('eff', 'Round-trip efficiency', '%', { scale: 100, min: 1, max: 100, step: 0.1, tip: TIP.eff }),
           F_('cyclic', 'End where it started', '', { kind: 'toggle', tip: TIP.cyclic }),
           F_('soc0', 'Starting charge', '%', { scale: 100, min: 0, max: 100, step: 0.1, tip: TIP.soc0, show: notCyclic })],
    Link: [F_('p_nom', 'Rating', 'MW', { min: 0, max: 1e5, tip: TIP.link_nom }),
           F_('efficiency', 'Efficiency', '%', { scale: 100, min: 1, max: 100, step: 0.1, tip: TIP.link_eff }),
           F_('both', 'Direction', '', { kind: 'seg', opts: [[1, 'Both ways'], [0, 'One way']], tip: TIP.link_both })]
  };
  function getVal(e, f){ return e[f.k] * (f.scale || 1); }
  function setVal(e, f, v){ e[f.k] = v / (f.scale || 1); }
  function fmtField(v){
    if(!isFinite(v)) return '';
    var a = Math.abs(v);
    if(a !== 0 && (a < 1e-4 || a >= 1e7)) return String(+v.toPrecision(6));
    return String(+v.toPrecision(8));
  }
  var typeKv = ED.lineTypeKv;
  function tipHtml(t, opts){ return t ? ' <i class="tip-icon"' + (opts ? ' data-tip-options' : '') + ' data-tip="' + esc(t) + '">?</i>' : ''; }
  var KIND_ICON = {
    Bus: '<path d="M3 12h18" stroke-width="3"/>',
    Line: '<path d="M3 7h5M16 17h5M8 7v10h8" />',
    Transformer: '<circle cx="9.5" cy="12" r="5"/><circle cx="14.5" cy="12" r="5"/>',
    Node: '<path d="M12 3v5.5M12 15.5V21M3 12h5.5"/><circle cx="12" cy="12" r="3.5" fill="currentColor"/>',
    Generator: '<circle cx="12" cy="12" r="8"/><path d="M8 12q2-3.5 4 0t4 0"/>',
    PV: '<rect x="4" y="4" width="16" height="16" rx="1.5"/><path d="M4 9.3h16M4 14.7h16M12 4v16"/>',
    Wind: '<circle cx="12" cy="12" r="8"/><path d="M12 10.3V5.5M10.5 12.9l-4.2 2.4M13.5 12.9l4.2 2.4" stroke-width="2.4"/><circle cx="12" cy="12" r="1.3"/>',
    Grid: '<rect x="4" y="4" width="16" height="16" rx="1.5"/><path d="M4 12l8-8M4 20 20 4M12 20l8-8"/>',
    Load: '<path d="M12 3v9"/><path d="M6 12h12l-6 9z" fill="currentColor"/>',
    StorageUnit: '<rect x="5" y="6" width="14" height="13" rx="1.5"/><path d="M9 3v3M15 3v3M9.5 10v5M14.5 11.5v2"/>',
    Link: '<rect x="1" y="9" width="6" height="6" rx="1"/><path d="M1 15 7 9"/><rect x="17" y="9" width="6" height="6" rx="1"/><path d="M17 15 23 9"/><path d="M7 12h2.4M12 12h0M14.6 12H17" stroke-width="1.3"/>'
  };
  ED.KIND_ICON = KIND_ICON;
  function kindIcon(e){
    var k = e.c === 'Generator' && e.grid ? 'Grid' : e.c === 'Generator' && e.style === 'pv' ? 'PV' : e.c === 'Generator' && e.style === 'wind' ? 'Wind' :
            e.c === 'Bus' && e.style === 'node' ? 'Node' : e.c;
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + KIND_ICON[k] + '</svg>';
  }

  /* A profile: Flat or a built-in shape, with 24 bars to adjust it and,
     with daily variability, seven more that multiply them, Monday to Sunday;
     or Custom, which takes every hour of the horizon from a file. Dragging a
     bar keeps the shape it started from (pbase), so its days and its weekend
     still apply; the list shows it as that shape, edited. */
  var PROFILE_TIP = {
    load: 'Demand as a share of its peak. Built-in shapes come with daily variability, lower at the weekend; drag a bar to adjust one. Custom takes every hour from a file.',
    gen: 'What share of its rating the unit can produce, the same every day. Drag a bar to adjust it. Based on location takes every hour from NASA POWER’s weather where a solar or wind farm stands. Custom takes every hour from a file.'
  };
  var DAILY_TIP = {
    off: 'On, seven bars set Monday to Sunday and each hour is hourly × daily. Off, every weekday is the same.',
    on: 'Each hour is its hourly bar × its day’s bar: 80% at 14:00 on a 50% day is 40%. Days run Monday to Sunday by the calendar.'
  };
  function profKind(e){ return e.c === 'Load' ? 'load' : 'gen'; }
  // Custom picked, and no file opened yet: shown, not saved, so nothing changes until one is.
  // Based on location picked, and no place yet, the same.
  var customPick = {}, locPick = {}, lastLoc = {}, locJob = {}, locInfo = {};
  // What a profile's list shows beyond the shapes: what was just picked, else what it runs on.
  function shownProf(e){
    if(customPick[e.id]) return 'custom';
    if(locPick[e.id] || e.loc) return 'loc';
    return ED.hasTs(e) ? 'custom' : null;
  }
  function isCustom(e){ return shownProf(e) === 'custom'; }
  function round2(v){ return Math.round(v * 100) / 100; }
  // One bar an hour, 10 units wide, on a baseline at y 58; 100% is 54 units tall.
  // The axis runs 00 to 24 under the hour boundaries, and the bar being dragged
  // or pointed at (at) carries its hour and value above it.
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
      var x = Math.max(22, Math.min(218, cx)), y = Math.max(-4, top - 4);
      s += '<text class="pb-v" x="' + x + '" y="' + y + '" text-anchor="middle">' + ('0' + at).slice(-2) + ':00  ' + Math.round(v * 100) + '%</text>';
    }
    return s;
  }
  // Seven bars, Monday to Sunday, on the same scale, with 100% marked: a day may go above it.
  var DW = 240 / 7, DAY_MAX = 1.2;
  function daysSvg(vals, at){
    var s = '<rect x="-8" y="-14" width="256" height="90" fill="transparent"/>';
    s += '<path class="pb-ref" d="M0 4H240"/><text class="pb-t" x="0" y="1">100%</text>';
    vals.forEach(function(v, i){
      var bh = Math.max(0.5, Math.min(v, DAY_MAX) * 54);
      s += '<rect class="pb pb-day' + (i === at ? ' pb-on' : '') + '" x="' + (i * DW + 3).toFixed(2) + '" y="' + (58 - bh) + '" width="' + (DW - 6).toFixed(2) + '" height="' + bh + '" rx="2"/>';
      s += '<text class="pb-t" x="' + (i * DW + DW / 2).toFixed(2) + '" y="70.5" text-anchor="middle">' + ED.DAYS[i] + '</text>';
    });
    s += '<path class="pb-axis" d="M0 58.5H240"/>';
    if(at !== null && at !== undefined && at >= 0 && at < 7){
      var v = vals[at], top = 58 - Math.max(0.5, Math.min(v, DAY_MAX) * 54);
      s += '<text class="pb-v" x="' + Math.max(22, Math.min(218, at * DW + DW / 2)).toFixed(2) + '" y="' + Math.max(-4, top - 4) + '" text-anchor="middle">' + ED.DAYS[at] + '  ' + Math.round(v * 100) + '%</text>';
    }
    return s;
  }
  // A line of hourly values, 240 units wide, with its days marked and, when pointed at, an hour read out.
  function lineSvg(vals, opts){
    var n = vals.length, top = 1, s = '<rect x="-8" y="-6" width="256" height="62" fill="transparent"/>';
    vals.forEach(function(v){ if(v > top) top = v; });
    var X = function(i){ return n > 1 ? i * 240 / (n - 1) : 120; }, Y = function(v){ return 42 - Math.min(v, top) / top * 40; };
    var d = '';
    for(var i = 0; i < n; i++) d += (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(vals[i]).toFixed(1);
    (opts.marks || []).forEach(function(m){
      var lx = X(m.i) + (m.w || 0) / 2, anchor = lx < 12 ? 'start' : lx > 228 ? 'end' : 'middle';
      s += '<path class="pb-ref" d="M' + X(m.i).toFixed(1) + ' 2V42"/>' + (m.label ? '<text class="pb-t" x="' + (anchor === 'start' ? Math.max(0, lx - 2) : lx).toFixed(1) + '" y="52" text-anchor="' + anchor + '">' + m.label + '</text>' : '');
    });
    s += '<path class="pb-axis" d="M0 42.5H240"/><path class="pl-area" d="' + d + 'L240 42H0Z"/><path class="pl" d="' + d + '"/>';
    if(top > 1) s += '<path class="pb-ref" d="M0 ' + Y(1).toFixed(1) + 'H240"/>';
    if(opts.at !== null && opts.at !== undefined && opts.at >= 0 && opts.at < n){
      var ax = X(opts.at);
      s += '<circle class="pl-dot" cx="' + ax.toFixed(1) + '" cy="' + Y(vals[opts.at]).toFixed(1) + '" r="2.4"/>' +
           '<text class="pb-v" x="' + Math.max(48, Math.min(192, ax)).toFixed(1) + '" y="0" text-anchor="middle">' + esc(opts.label(opts.at)) + '  ' + Math.round(vals[opts.at] * 100) + '%</text>';
    }
    return s;
  }
  // Every hour of the horizon, as the run will take it.
  function profLineSvg(e, at){
    var o = solveOptions(), a = ED.startMs(ED.parseStart(o.start)), n = o.hours, marks = [];
    var h0 = new Date(a).getUTCHours(), two = function(x){ return ('0' + x).slice(-2); };
    var date = function(i){ var dd = new Date(a + i * 3600000); return two(dd.getUTCDate()) + '/' + two(dd.getUTCMonth() + 1); };
    // Up to two days: the clock every few hours, the date at midnight. Longer: the date
    // at midnight, every day or every few, so no more than about seven are written.
    var step = n <= 48 ? (n <= 6 ? 1 : n <= 12 ? 3 : n <= 24 ? 6 : 12) : 24 * Math.ceil(n / 24 / 7);
    var first = n <= 48 ? (step - h0 % step) % step : (24 - h0) % 24;
    for(var i = first; i < n; i += step){
      var hh = (h0 + i) % 24;
      marks.push({ i: i, label: hh === 0 ? date(i) : two(hh) + ':00' });
    }
    var vals = ED.series(e, n, o.start, e.c === 'Generator' ? 1 : 0);
    return lineSvg(vals, { marks: marks, at: at, label: function(i){ var l = ED.msLabel(a + i * 3600000); return l.slice(0, 5) + l.slice(10); } });
  }
  // The seven daily factors the day bars show: its own, or what its shape does now.
  function weekShown(e){ return Array.isArray(e.dprof) ? e.dprof : ED.weekOf(e, solveOptions().start); }
  // A week of hours, Monday 00:00 to Sunday 24:00, as the run takes it: each
  // hour its hourly value × its day's factor, a demand shape's weekend hours on
  // Saturday and Sunday.
  function weekVals(e){
    var o = solveOptions(), st = ED.parseStart(o.start), wd0 = ED.cal(st).wd0 || 0;
    var vals = ED.series(e, 168, st.slice(0, 10) + 'T00:00', e.c === 'Generator' ? 1 : 0), out = [];
    for(var i = 0; i < 168; i++) out.push(vals[((Math.floor(i / 24) - wd0 + 7) % 7) * 24 + i % 24]);
    return out;
  }
  function weekLineSvg(e, at){
    var marks = ED.DAYS.map(function(d, k){ return { i: k * 24, w: 24 * 240 / 167, label: d }; });
    return lineSvg(weekVals(e), { marks: marks, at: at, label: function(i){ return ED.DAYS[Math.floor(i / 24)] + ' ' + ('0' + i % 24).slice(-2) + ':00'; } });
  }
  // A message from the last file or template, shown where it was asked for.
  var fileMsg = { scope: null, html: '', err: false };
  function fileMsgHtml(scope, id){
    return '<div class="up-msg' + (fileMsg.scope === scope && fileMsg.err ? ' is-err' : '') + '" id="' + id + '" role="status" aria-live="polite"' +
      (fileMsg.scope === scope && fileMsg.html ? '' : ' hidden') + '>' + (fileMsg.scope === scope ? fileMsg.html : '') + '</div>';
  }
  function profileHtml(e){
    var kind = profKind(e), custom = isCustom(e), daily = ED.dailyOn(e), shown = shownProf(e);
    // Edited bars show as the shape they started from; ones saved before that was kept, as Flat.
    var edited = !shown && Array.isArray(e.prof);
    var curK = shown ? shown : edited ? (ED.baseOf(e) ? e.pbase : '') : e.prof;
    // An old shape is offered only to the element that already has it.
    // A unit is offered the shapes of its type: the sun's to Solar, the wind's to Wind, none to a Generator or a Grid.
    var keys = Object.keys(ED.PROFILES).filter(function(k){
      var p = ED.PROFILES[k];
      if(k === curK) return true;
      return p.kind === kind && !p.old && (kind === 'load' || shapeType(p) === ED.genType(e));
    });
    var opts = [['', kind === 'load' ? 'Flat' : 'Always available']].concat(keys.map(function(k){ return [k, ED.PROFILES[k].label]; }))
      .concat(placeable(e) || shown === 'loc' ? [['loc', 'Based on location']] : []).concat([['custom', 'Custom']]);
    var label = kind === 'load' ? 'Profile' : 'Availability';
    var html = '<div class="field-row prof-row"><div class="field-label"><span class="tip-wrap">' + label + tipHtml(PROFILE_TIP[kind]) + '</span></div>' +
      '<select class="sel-input" id="f_prof" data-k="prof">' + opts.map(function(o){ return '<option value="' + o[0] + '"' + (o[0] === curK ? ' selected' : '') + '>' + o[1] + (edited && o[0] === curK ? ', edited' : '') + '</option>'; }).join('') + '</select>';
    if(shown === 'loc') html += locHtml(e, label);
    else if(custom){
      html += '<div class="prof-file"><button type="button" class="btn-secondary btn-sm" data-icon="open" id="profOpen" title="Take every hour of the horizon from an Excel or CSV file">Open file</button>' +
        '<button type="button" class="btn-secondary btn-sm" id="profTpl" title="A CSV with a row for each hour of the horizon, filled with this profile">⬇ Template (.csv)</button></div>' +
        fileMsgHtml(e.id, 'profMsg') +
        '<svg class="prof-line" id="tsLine" viewBox="-8 -6 256 62" role="img" aria-label="' + label + ', hour by hour through the horizon">' + profLineSvg(e) + '</svg>';
    } else {
      html += '<svg class="prof-bars" id="profBars" viewBox="-8 -14 256 90" role="img" aria-label="' + label + ' through the day, hour by hour, from 00:00 to 24:00. Drag a bar to change it.">' + barsSvg(ED.hourShape(e)) + '</svg>';
      html += '<div class="toggle-row prof-toggle"><div class="toggle-label"><span class="tip-wrap">Daily variability' + tipHtml(DAILY_TIP[daily ? 'on' : 'off']) + '</span></div>' +
        '<label class="toggle-switch"><input type="checkbox" id="f_daily"' + (daily ? ' checked' : '') + '/><span class="toggle-track"><span class="toggle-knob"></span></span></label></div>';
      if(daily){
        html += '<svg class="prof-bars" id="dayBars" viewBox="-8 -14 256 90" role="img" aria-label="Daily factor, Monday to Sunday. Drag a bar to change it.">' + daysSvg(weekShown(e)) + '</svg>' +
          '<svg class="prof-line" id="weekLine" viewBox="-8 -6 256 62" role="img" aria-label="' + label + ' through the week, hour by hour, Monday to Sunday">' + weekLineSvg(e) + '</svg>';
      }
    }
    return html + '</div>';
  }
  /* Based on location: the place, the weather year and the farm (for solar
     its tracking and DC:AC ratio, for wind its hub and its turbine's curve,
     drawn), where its weather is coming from, and its line through the
     horizon once worked out. */
  var TRACK_WORD = { '1ax': 'Single-axis', fix: 'Fixed tilt', '2ax': 'Dual-axis' };
  var FIND_ICON = '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6"/><path d="m15 15 5 5"/></svg>';
  function pct1(x){ return (Math.round(x * 1000) / 10).toFixed(1); }
  function locRow(label, tip, ctl){ return '<div class="field-row inline"><div class="field-label"><span class="tip-wrap">' + label + tipHtml(tip) + '</span></div>' + ctl + '</div>'; }
  function locNum(k, v, unit, o){
    return '<div class="affix-wrap"><input class="affix-input' + (unit ? ' has-suffix' : '') + '" type="text" inputmode="decimal" data-lk="' + k + '"' +
      ' data-min="' + o.min + '" data-max="' + o.max + '" data-step="' + o.step + '" value="' + (v === '' ? '' : fmtField(v)) + '"' + (o.ph ? ' placeholder="' + o.ph + '"' : '') + ' aria-label="' + o.aria + '"/>' +
      (unit ? '<span class="suffix">' + unit + '</span>' : '') + '</div>';
  }
  // The horizon's first and last hours as they fall in the weather year.
  function locSpan(loc, o){
    var a = ED.startMs(ED.parseStart(o.start)), d = new Date(a), L0 = Date.UTC(loc.yr, d.getUTCMonth(), d.getUTCDate(), d.getUTCHours());
    var from = ED.msLabel(L0).slice(0, 10), to = ED.msLabel(L0 + (o.hours - 1) * 3600000).slice(0, 10);
    return { L0: L0, from: from, to: to, words: from === to ? 'on ' + from : 'from ' + from + ' to ' + to };
  }
  function locHtml(e, label){
    var loc = window.REW && e.loc ? REW.read(e.loc, ED.genType(e)) : null, job = locJob[e.id], o = solveOptions(), sun = ED.genType(e) === 'pv';
    var fits = !!loc && ED.locCovers(e, o.hours, o.start), sh = ED.baseOf(e), fall = sh ? 'its ' + sh.label + ' shape' : 'always available';
    var html = '<div class="loc-box"><div class="loc-wrap"><input class="txt-input loc-input" type="text" id="locPlace" data-lk="place" autocomplete="off" spellcheck="false" placeholder="A place, or latitude, longitude"' +
      ' aria-label="Where it stands: a place, or latitude, longitude" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="locList" value="' + esc(loc ? loc.name || REW.coordText(loc.lat, loc.lon) : '') + '"/>' +
      '<button type="button" class="btn-bare loc-find" id="locFind" title="Find this place" aria-label="Find this place">' + FIND_ICON + '</button>' +
      '<div class="combo-list loc-list" id="locList" role="listbox" hidden data-no-abbr></div></div>';
    if(!loc) return html + '<p class="derived">Type a town, a region or its latitude and longitude, then pick the place. Until then it runs as ' + (ED.hasTs(e) ? 'its file' : fall) + '.</p></div>';
    var clock = REW.clock(loc), span = locSpan(loc, o);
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
      html += '<svg class="prof-line loc-curve" id="locCurve" viewBox="-8 -6 256 62" role="img" aria-label="Its power curve: output as a share of the rating at each wind at the hub, the turbine’s dashed and the farm’s solid, over bars of how often each wind blows once the weather is in">' + REW.curveSvg(loc, windShare(loc)) + '</svg>';
    }
    if(!fits && job && job.busy) html += '<div class="up-msg loc-msg" role="status" aria-live="polite">Fetching NASA POWER’s ' + loc.yr + ' weather here…</div>';
    else if(!fits && job && job.err) html += '<div class="up-msg loc-msg is-err" role="status" aria-live="polite"><b>Its weather did not come.</b> ' + esc(job.err) + ' Until it does, it runs as ' + fall + '. ' +
      '<button type="button" class="btn-secondary btn-sm loc-retry" id="locRetry">Try again</button></div>';
    html += '<svg class="prof-line' + (fits ? '' : ' is-wait') + '" id="tsLine" viewBox="-8 -6 256 62" role="img" aria-label="' + label + ', hour by hour through the horizon">' + profLineSvg(e) + '</svg>';
    if(fits){
      var v = ED.series(e, o.hours, o.start, 1), info = locInfo[e.id];
      html += '<p class="derived">NASA POWER’s weather here ' + span.words + ' gives <b>' + pct1(v.reduce(function(a, b){ return a + b; }, 0) / v.length) + '%</b> of its rating on average' +
        (info && info.sig === REW.sig(loc, ED.genType(e)) ? ', against <b>' + pct1(info.cf) + '%</b> over ' + loc.yr : '') + '.' + (info && info.miss ? ' NASA has no value for ' + info.miss + ' of its hours, which run at nothing.' : '') + '</p>';
    }
    return html + '</div>';
  }
  /* ── Based on location: NASA POWER's weather, worked into the horizon ──
     A solar or wind unit Based on location (e.loc) runs on its hours (e.ts)
     once they are worked out for the horizon: its dates and hours in the
     weather year, on the clock where it stands (ED.locCovers). ensureLoc works
     them out for each unit whose hours do not cover the horizon: at once when
     its weather is here (fetched this visit, or kept from the last few) and
     its clock known, else once the zone at the place and the weather have
     come. Until then it runs on its shape, and Run dispatch waits for them. */
  var outMemo = {}, outKeys = [];
  function locOut(loc, kind, wx){
    var k = REW.sig(loc, kind);
    if(!Object.prototype.hasOwnProperty.call(outMemo, k)){
      outMemo[k] = REW.output(wx, loc, kind); outKeys.push(k);
      if(outKeys.length > 8) delete outMemo[outKeys.shift()];
    }
    return outMemo[k];
  }
  function placeable(e){ return e.c === 'Generator' && (ED.genType(e) === 'pv' || ED.genType(e) === 'wind'); }
  function locSig(e, o){ var kind = ED.genType(e), l = REW.read(e.loc, kind); if(!l) return ''; l.zone = ''; return REW.sig(l, kind) + '|' + ED.parseStart(o.start) + '|' + o.hours; }
  function locApply(e, loc, wx, o){
    var kind = ED.genType(e), out = locOut(loc, kind, wx), clock = REW.clock(loc), span = locSpan(loc, o);
    var got = REW.local(wx, out, clock, span.L0, o.hours);
    if(got.miss > o.hours / 4) throw new Error('NASA POWER has no ' + (kind === 'pv' ? 'sunlight' : 'wind') + ' for ' + Math.round(100 * got.miss / o.hours) + '% of these hours here.');
    e.ts = { at: ED.parseStart(o.start), v: got.v.map(function(x){ return Math.round(Math.max(0, Math.min(1, x)) * 1e4) / 1e4; }) };
    var sig = REW.sig(loc, kind), info = locInfo[e.id];
    if(!info || info.sig !== sig){
      var y0 = Date.UTC(loc.yr, 0, 1);
      info = { sig: sig, cf: REW.mean(REW.local(wx, out, clock, y0, Math.round((Date.UTC(loc.yr + 1, 0, 1) - y0) / 3600000)).v) };
    }
    info.miss = got.miss;
    locInfo[e.id] = info;
  }
  function ensureLoc(){
    if(!window.REW) return;
    var o = solveOptions();
    app.model.el.forEach(function(e){
      if(!e.loc || !placeable(e) || ED.locCovers(e, o.hours, o.start)) return;
      var id = e.id, kind = ED.genType(e), sig = locSig(e, o), job = locJob[id];
      if(!sig || (job && job.sig === sig)) return;
      job = locJob[id] = { sig: sig, busy: true, err: '' };
      var loc = REW.read(e.loc, kind), z = loc.tz !== '' || loc.zone ? loc.zone : REW.zoneCached(loc.lat, loc.lon), wx = REW.have(loc);
      // The unit as it is now: undo puts a copy of it on screen.
      var now = function(){ var x = ED.byId(app.model)[id]; return locJob[id] === job && x && x.loc && placeable(x) && locSig(x, solveOptions()) === sig ? x : null; };
      // The zone found is kept with the place, so a link opens on the same clock.
      var setZone = function(x, zone){
        if(!x || !zone || loc.tz !== '' || loc.zone) return;
        loc.zone = zone;
        var cur = REW.read(x.loc, kind); cur.zone = zone; x.loc = REW.compact(cur, kind);
      };
      if(wx && z !== undefined){
        setZone(e, z);
        try { locApply(e, loc, wx, o); } catch(err){ job.err = err.message; }
        job.busy = false;
        return;
      }
      job.p = (z === undefined ? REW.findZone(loc.lat, loc.lon) : Promise.resolve(z)).then(function(zone){
        setZone(now(), zone);
        return REW.weather(loc);
      }).then(function(got){
        var x = now();
        if(x) locApply(x, loc, got, solveOptions());
      }).then(null, function(err){ job.err = err && err.message || String(err); }).then(function(){
        job.busy = false;
        if(locJob[id] === job) locSettled();
      });
    });
  }
  // Its hours are in (or did not come): the step it belongs to keeps them, and the page shows them.
  function locSettled(){
    windMemo = {};
    if(hIdx >= 0) history[hIdx] = snap();
    keepFocus(renderInspector);
    app.renderSoon();
    updateStale();
    if(persist) persist.schedule();
  }
  // Once every fetch under way is in; null when none is.
  function locWait(){
    ensureLoc();
    var ps = Object.keys(locJob).map(function(k){ return locJob[k]; }).filter(function(j){ return j.busy && j.p; }).map(function(j){ return j.p; });
    return ps.length ? Promise.all(ps) : null;
  }
  // A fetch in progress for this unit's hours.
  function locBusy(id){ var j = locJob[id]; return !!(j && j.busy); }
  // How often each wind blows at a wind farm's hub, once its weather is here.
  var windMemo = {};
  function windShare(loc){
    var k = REW.sig(loc, 'wind');
    if(!Object.prototype.hasOwnProperty.call(windMemo, k)){ var wx = REW.have(loc); windMemo[k] = wx ? REW.windShare(wx, loc) : null; }
    return windMemo[k];
  }
  // The inspector drawn again with the field being typed in still in hand.
  function keepFocus(fn){
    var a = document.activeElement, keep = null;
    if(a && insp.contains(a)){
      var sel = a.id ? '#' + a.id : a.hasAttribute('data-lk') ? '[data-lk="' + a.getAttribute('data-lk') + '"]' : a.hasAttribute('data-k') ? '[data-k="' + a.getAttribute('data-k') + '"]' : '';
      if(sel) keep = { sel: sel, text: a.tagName === 'INPUT' && a.type === 'text', val: a.value, s0: a.selectionStart, s1: a.selectionEnd };
    }
    fn();
    if(!keep) return;
    var el = insp.querySelector(keep.sel);
    if(!el) return;
    if(keep.text) el.value = keep.val;
    el.focus({ preventScroll: true });
    if(keep.text) try { el.setSelectionRange(keep.s0, keep.s1); } catch(e){}
  }
  // Based on location picked: the place it stood at before, else a place to find.
  function pickLoc(e){
    delete customPick[e.id];
    if(e.loc){ delete locPick[e.id]; renderInspector(); return; }
    var k = lastLoc[e.id];
    if(k){ delete locPick[e.id]; e.loc = k.loc; e.ts = k.ts; app.change('elec'); return; }
    locPick[e.id] = 1;
    renderInspector();
  }
  // A shape or a file picked: the place is kept to come back to.
  function leaveLoc(e){
    if(e.loc) lastLoc[e.id] = { loc: e.loc, ts: e.ts };
    e.loc = null;
  }
  /* A place picked: the unit is Based on location there, on the weather year
     it had (the last full year for a first place) and its own figures, the
     clock looked up again. */
  function pickPlace(e, at){
    var kind = ED.genType(e), old = e.loc ? REW.read(e.loc, kind) : lastLoc[e.id] ? REW.read(lastLoc[e.id].loc, kind) : null, raw = {};
    if(old) Object.keys(old).forEach(function(k){ raw[k] = old[k]; });
    else raw.yr = REW.lastYear();
    raw.lat = at.lat; raw.lon = at.lon; raw.name = at.name || ''; raw.tz = ''; raw.zone = '';
    var next = REW.read(raw, kind);
    delete locPick[e.id]; delete customPick[e.id];
    if(e.loc && old.lat === next.lat && old.lon === next.lon && old.name === next.name){ renderInspector(); return; }
    e.loc = REW.compact(next, kind); e.ts = null;
    app.change('elec');
  }
  // A location's figure, committed: its hours are worked out again.
  function setLocField(e, el){
    var k = el.getAttribute('data-lk'), kind = ED.genType(e), loc = e.loc ? REW.read(e.loc, kind) : null;
    if(!loc || k === 'place') return;
    var raw = String(el.value).trim(), before = REW.sig(loc, kind), v = parseFloat(raw.replace(/−/g, '-').replace(/,/g, ''));
    if(k === 'trk') loc.trk = raw;
    else if(k === 'yr') loc.yr = v;
    else if(k === 'tilt') loc.tilt = raw === '' || !isFinite(v) ? '' : v;
    else if(isFinite(v)) loc[k] = v;
    var next = REW.read(loc, kind);
    if(REW.sig(next, kind) !== before){ e.loc = REW.compact(next, kind); e.ts = null; app.change('elec'); return; }
    renderInspector();
  }
  function attachPlace(e){
    var input = $('locPlace'), list = $('locList'), id = e.id;
    if(!input || !list || !window.REW) return;
    input.__rewH = REW.placeField(input, list, function(at){ var x = ED.byId(app.model)[id]; if(x) pickPlace(x, at); },
      function(){ var x = ED.byId(app.model)[id]; return x && x.loc ? x.loc : null; });
  }
  function fieldHtml(e, f){
    var id = 'f_' + f.k;
    var tip = typeof f.tip === 'function' ? f.tip(e) : f.tip;
    var label = typeof f.label === 'function' ? f.label(e) : f.label;
    if(f.kind === 'profile') return profileHtml(e);
    if(f.kind === 'costcurve') return costCurveHtml(e);
    if(f.kind === 'linetype'){
      var types = ED.types.line;
      var names = Object.keys(types).filter(function(n){ return types[n].f_nom > 0; });
      var kv = NaN, byId = ED.byId(app.model);
      if(byId[e.bus0]) kv = byId[e.bus0].v_nom;
      var near = names.filter(function(n){ return typeKv(n) === kv; });
      var rest = names.filter(function(n){ return near.indexOf(n) < 0; });
      var opt = function(n){ return '<option value="' + esc(n) + '"' + (e.type === n ? ' selected' : '') + '>' + esc(n) + '</option>'; };
      var unknown = e.type && names.indexOf(e.type) < 0;
      var html = '<option value=""' + (!e.type || unknown ? ' selected' : '') + '>Custom: my own values</option>';
      if(!names.length) html += '<option disabled>Loading the standard types…</option>';
      if(near.length) html += '<optgroup label="At ' + kv + ' kV">' + near.map(opt).join('') + '</optgroup>';
      if(rest.length) html += '<optgroup label="' + (near.length ? 'Other voltages' : 'Standard types') + '">' + rest.map(opt).join('') + '</optgroup>';
      return '<div class="field-row"><div class="field-label"><span class="tip-wrap">' + f.label + tipHtml('PyPSA’s standard line types. A type sets the reactance and the rating; Custom takes your own.') + '</span></div><select class="sel-input" id="' + id + '" data-k="' + f.k + '">' + html + '</select></div>';
    }
    if(f.kind === 'toggle'){
      return '<div class="toggle-row"><div class="toggle-label"><span class="tip-wrap">' + label + tipHtml(tip) + '</span></div><label class="toggle-switch"><input type="checkbox" data-k="' + f.k + '"' + (e[f.k] ? ' checked' : '') + '/><span class="toggle-track"><span class="toggle-knob"></span></span></label></div>';
    }
    if(f.kind === 'seg'){
      var cur0 = f.k === 'sym' ? ED.genType(e) : e[f.k];
      return '<div class="field-row' + (f.wide ? '' : ' inline') + '"><div class="field-label"><span class="tip-wrap">' + label + tipHtml(tip, f.tipOptions) + '</span></div><div class="seg-group" data-k="' + f.k + '" role="group" aria-label="' + label + '">' +
        f.opts.map(function(o){ return '<button type="button" class="seg-btn' + (o[0] === cur0 ? ' active' : '') + '" data-val="' + o[0] + '">' + o[1] + '</button>'; }).join('') + '</div></div>';
    }
    var v = getVal(e, f);
    var pre = f.money && cur() ? '<span class="prefix">' + esc(cur()) + '</span>' : '';
    // A unit too long to sit beside a short box puts the box under its label, full width.
    return '<div class="field-row' + (f.stack ? '' : ' inline') + '"><div class="field-label"><span class="tip-wrap">' + label + tipHtml(tip) + '</span></div>' +
      '<div class="affix-wrap">' + pre + '<input class="affix-input' + (f.unit ? ' has-suffix' : '') + (f.stack ? ' long-suffix' : '') + '" type="text" inputmode="' + (f.min < 0 ? 'text' : 'decimal') + '" id="' + id + '" data-k="' + f.k + '"' +
      ' data-min="' + f.min + '" data-max="' + f.max + '"' + (f.step ? ' data-step="' + f.step + '"' : '') + ' value="' + fmtField(v) + '"/>' +
      (f.unit ? '<span class="suffix">' + f.unit + '</span>' : '') + '</div></div>';
  }
  function derivedHtml(e){
    var byId = ED.byId(app.model);
    if(e.c === 'Line'){
      var t = ED.lineType(e);
      if(t){
        var x = t.x_per_length * e.length / e.num_parallel;
        return '<p class="derived" id="derived">From the type: <b>' + F.mw(x) + ' Ω</b> reactance, rated <b>' + F.mw(ED.rating(e, byId[e.bus0])) + ' MW</b> (' + F.ka(t.i_nom * e.num_parallel) + ' kA).</p>';
      }
      var b0 = byId[e.bus0];
      if(b0 && b0.v_nom){ var z = b0.v_nom * b0.v_nom; return '<p class="derived" id="derived">Reactance per unit on 100 MVA: <b>' + F.v(e.x / z * 100) + '</b>.' + (e.s_nom > 0 ? '' : ' No limit.') + '</p>'; }
    }
    if(e.c === 'Generator' && e.p_nom > 0) return '<p class="derived" id="derived">' + (e.committable ? 'While on' : 'Always on') + ': <b>' + F.mw(e.p_min_pu * e.p_nom) + '</b> to <b>' + F.mw(e.p_nom) + ' MW</b>.</p>';
    if(e.c === 'StorageUnit') return '<p class="derived" id="derived">Energy capacity <b>' + F.mwh(e.p_nom * e.max_hours) + ' MWh</b>; each way <b>' + F.pct(100 * Math.sqrt(e.eff)) + '%</b> efficient.</p>';
    return '';
  }
  function refreshDerived(){
    var el = $('derived');
    if(app.sel.size !== 1) return;
    var e = ED.byId(app.model)[app.sel.values().next().value];
    if(!e) return;
    if(el){
      var tmp = document.createElement('div');
      tmp.innerHTML = derivedHtml(e);
      if(tmp.firstChild) el.innerHTML = tmp.firstChild.innerHTML;
    }
    if($('costCurve')){ $('costCurve').innerHTML = costSvg(e); $('costKey').innerHTML = costKeyHtml(e); $('costLine').innerHTML = costLineHtml(e); }
  }

  /* A cost curve: its marginal cost against its output, from its minimum
     stable loading to its rating, with its linearisation, the pieces the
     optimiser solves it as. Pointing at it reads it. */
  var CC = { x0: 34, x1: 248, y0: 12, y1: 64 };
  // The output the graph starts from: its minimum stable loading, or 0 MW when it has none.
  function costFrom(e, P){ var pm = Math.max(0, Math.min(1, e.p_min_pu)) * P; return pm < P ? pm : 0; }
  function costScale(e){
    var P = e.p_nom > 0 ? e.p_nom : 1, a = costFrom(e, P), pc = ED.costPieces(e), lo = Infinity, hi = -Infinity, pts = [];
    for(var i = 0; i <= 64; i++){ var x = a + (P - a) * i / 64, v = ED.mcAt(e, x); pts.push([x, v]); if(v < lo) lo = v; if(v > hi) hi = v; }
    var cLo = lo, cHi = hi;
    if(pc) pc.s.forEach(function(v, k){ if(pc.x[k + 1] > a + 1e-9){ if(v < lo) lo = v; if(v > hi) hi = v; } });
    if(!(hi - lo > 1e-9)){ lo -= 1; hi += 1; }
    var pad = (hi - lo) * 0.08;
    lo -= pad; hi += pad;
    return { P: P, a: a, pc: pc, pts: pts, lo: cLo, hi: cHi,
      X: function(x){ return CC.x0 + (CC.x1 - CC.x0) * (Math.max(a, Math.min(P, x)) - a) / (P - a); },
      Y: function(v){ return CC.y1 - (CC.y1 - CC.y0) * (v - lo) / (hi - lo); } };
  }
  function costSvg(e, atP){
    var k = costScale(e), X = k.X, Y = k.Y, P = k.P, C = cur();
    var r = function(v){ return (Math.round(v * 10) / 10).toFixed(1); };
    var s = '<rect x="0" y="0" width="256" height="84" fill="transparent"/>';
    s += '<path class="pb-axis" d="M' + CC.x0 + ' ' + (CC.y0 - 2) + 'V' + (CC.y1 + 0.5) + 'H' + CC.x1 + '"/>';
    if(k.pc){
      var d = '';
      k.pc.s.forEach(function(v, i){
        if(k.pc.x[i + 1] <= k.a + 1e-9) return;
        d += (d ? 'V' : 'M' + r(X(Math.max(k.a, k.pc.x[i]))) + ' ') + r(Y(v)) + 'H' + r(X(k.pc.x[i + 1]));
      });
      s += '<path class="cc-step" d="' + d + '"/>';
    }
    s += '<path class="pl" d="' + k.pts.map(function(p, i){ return (i ? 'L' : 'M') + r(X(p[0])) + ' ' + r(Y(p[1])); }).join('') + '"/>';
    // The axes: its output in MW along the bottom, the price per MWh up the side.
    var tick = function(x, t, a){ return '<text class="pb-t" x="' + r(x) + '" y="74" text-anchor="' + a + '">' + t + '</text>'; };
    s += tick(CC.x0, F.mwr(k.a), 'middle') + tick(CC.x1, F.mwr(P) + ' MW', 'end');
    s += '<text class="pb-t" x="2" y="6">' + esc(C) + '/MWh</text>';
    s += '<text class="pb-t" x="' + (CC.x0 - 3) + '" y="' + r(Y(k.hi) + 2.5) + '" text-anchor="end">' + F.price(k.hi, '') + '</text>';
    if(Y(k.lo) - Y(k.hi) > 9) s += '<text class="pb-t" x="' + (CC.x0 - 3) + '" y="' + r(Y(k.lo) + 2.5) + '" text-anchor="end">' + F.price(k.lo, '') + '</text>';
    if(atP !== null && atP !== undefined && isFinite(atP)){
      var v = ED.mcAt(e, atP), ax = X(atP);
      s += '<path class="pb-ref" d="M' + r(ax) + ' ' + CC.y0 + 'V' + CC.y1 + '"/><circle class="pl-dot" cx="' + r(ax) + '" cy="' + r(Y(v)) + '" r="2.4"/>' +
           '<text class="pb-v" x="' + r(Math.max(110, Math.min(196, ax))) + '" y="6" text-anchor="middle">' + F.mw(atP) + ' MW  ' + esc(F.price(v, C)) + '/MWh</text>';
    }
    return s;
  }
  function costKeyHtml(e){
    return '<span><i class="cc-k-curve"></i>Marginal cost</span><span><i class="cc-k-step"></i>Linearisation</span>';
  }
  function costLineHtml(e){
    if(!(e.p_nom > 0)) return 'Give it a rating to draw its curve.';
    var C = cur(), pm = costFrom(e, e.p_nom);
    return 'From <b>' + esc(F.price(ED.mcAt(e, pm), C)) + '/MWh</b> at ' + F.mwr(pm) + ' MW to <b>' + esc(F.price(ED.mcAt(e, e.p_nom), C)) + '/MWh</b> at ' + F.mwr(e.p_nom) + ' MW.';
  }
  function costCurveHtml(e){
    return '<svg class="cost-curve" id="costCurve" viewBox="0 0 256 84" role="img" aria-label="Marginal cost against output, from its minimum stable loading to its rating">' + costSvg(e) + '</svg>' +
      '<div class="cc-key" id="costKey">' + costKeyHtml(e) + '</div>' +
      '<p class="derived" id="costLine">' + costLineHtml(e) + '</p>';
  }
  // The output under the pointer, in MW, or null off the plot.
  function costAt(ev, e){
    var el = $('costCurve'), m = el && el.getScreenCTM && el.getScreenCTM();
    if(!m || !(e.p_nom > 0)) return null;
    var pt = el.createSVGPoint();
    pt.x = ev.clientX; pt.y = ev.clientY;
    pt = pt.matrixTransform(m.inverse());
    if(pt.x < CC.x0 - 6 || pt.x > CC.x1 + 6) return null;
    var a0 = costFrom(e, e.p_nom);
    return Math.max(a0, Math.min(e.p_nom, a0 + (pt.x - CC.x0) / (CC.x1 - CC.x0) * (e.p_nom - a0)));
  }
  function labelOverrideHtml(e){
    var own = typeof e.lb === 'number';
    var list = ED.LABELS[e.c];
    var html = '<div class="field-group"><div class="group-title">Labels</div><div class="toggle-row"><div class="toggle-label"><span class="tip-wrap">Its own labels</span></div>' +
      '<label class="toggle-switch"><input type="checkbox" id="lbOwn"' + (own ? ' checked' : '') + '/><span class="toggle-track"><span class="toggle-knob"></span></span></label></div>';
    if(own){
      html += '<div class="lbl-chips">' + list.map(function(q, i){
        return '<label class="lbl-chip"><input type="checkbox" data-lbq="' + i + '"' + (e.lb & (1 << i) ? ' checked' : '') + '/>' + QTY[q] + '</label>';
      }).join('') + '</div>';
    }
    return html + '</div>';
  }
  function renderInspector(){
    var box = $('inspector');
    if(app.readOnly){ box.innerHTML = ''; return; }
    var m = app.model, byId = ED.byId(m);
    if(app.sel.size !== 1){ customPick = {}; locPick = {}; }
    if(app.sel.size === 1){
      var e = byId[app.sel.values().next().value];
      // A Custom or Based on location pick with nothing in it yet lasts while its element stays selected.
      Object.keys(customPick).forEach(function(id){ if(!e || +id !== e.id) delete customPick[id]; });
      Object.keys(locPick).forEach(function(id){ if(!e || +id !== e.id) delete locPick[id]; });
      if(e){ box.innerHTML = elementHtml(e); SharedIcon.hydrate(box); attachPlace(e); return; }
    }
    if(app.sel.size > 1){
      box.innerHTML = '<div class="insp-head"><strong style="flex:1">' + app.sel.size + ' elements selected</strong><span class="insp-actions">' +
        SharedIcon.button('duplicate', 'Duplicate them (Ctrl+D)', 'insp-dup') + SharedIcon.button('trash', 'Delete them (Del)', 'insp-del') + SharedIcon.button('close', 'Deselect (Esc)', 'insp-close') + '</span></div>' +
        '<p class="insp-sub">Drag any of them to move them together.</p>' + doneHtml();
      return;
    }
    var v = ED.validate(m, solveOptions());
    var counts = {};
    m.el.forEach(function(x){ counts[x.c] = (counts[x.c] || 0) + 1; });
    var isl = ED.islands(m);
    var cnt = function(k, one, many){ return '<strong>' + k + '</strong> ' + (k === 1 ? one : many); };
    var html = '<div class="field-row"><div class="field-label">Network name</div><input class="txt-input" type="text" id="netName" maxlength="60" value="' + esc(m.name) + '" placeholder="My network"/></div>' +
      '<p class="stat-line">' + cnt(counts.Bus || 0, 'bus', 'buses') + ', ' + cnt((counts.Line || 0) + (counts.Transformer || 0) + (counts.Link || 0), 'branch', 'branches') + ', ' +
      cnt(counts.Generator || 0, 'generator', 'generators') + ', ' + cnt(counts.Load || 0, 'load', 'loads') + ', <strong>' + (counts.StorageUnit || 0) + '</strong> storage, ' + cnt(isl, 'island', 'islands') + '.</p>';
    html += '<div class="field-group" id="checksGroup"' + (v.errors.length || shownWarnings(v).length ? '' : ' hidden') + '><div class="group-title">Checks</div><div class="fg-body"><ul class="issue-list" id="issueList">' + issuesHtml(v) + '</ul></div></div>';
    html += '<div class="field-group"><div class="group-title">Elements</div>';
    EL_GROUPS.forEach(function(gr){
      var list = m.el.filter(gr[1]);
      if(!list.length) return;
      html += '<div class="el-group"><div class="el-group-title">' + gr[0] + '</div><div class="el-list">' + list.map(function(x){
        var free = ED.DEVICE[x.c] && !x.bus;
        return '<button type="button" class="el-chip' + (free ? ' is-free' : '') + '" data-sel="' + x.id + '">' + esc(ED.nameOf(x)) + '</button>';
      }).join('') + '</div></div>';
    });
    html += '</div>';
    box.innerHTML = html;
  }
  var isC = function(c){ return function(x){ return x.c === c; }; };
  var EL_GROUPS = [['Buses', isC('Bus')], ['Lines', isC('Line')], ['Transformers', isC('Transformer')],
    ['Generators', function(x){ return x.c === 'Generator' && !x.grid; }], ['External grids', function(x){ return x.c === 'Generator' && !!x.grid; }],
    ['Loads', isC('Load')], ['Storage', isC('StorageUnit')], ['HVDC links', isC('Link')]];
  function doneHtml(){ return '<div class="insp-done"><button type="button" class="btn-primary" id="inspDone" style="width:100%;margin-top:10px">✓ Done</button></div>'; }
  // A unit's weather still on its way is no problem yet: its fetch says so on the unit.
  function shownWarnings(v){ return v.warnings.filter(function(x){ return !(x.wait && locBusy(x.id)); }); }
  function issuesHtml(v){
    var items = v.errors.map(function(x){ return '<li class="err" data-sel="' + (x.id === null ? '' : x.id) + '">' + esc(x.msg) + '</li>'; })
      .concat(shownWarnings(v).map(function(x){ return '<li data-sel="' + (x.id === null ? '' : x.id) + '">' + esc(x.msg) + '</li>'; }));
    return items.length ? items.join('') : '<li class="none">No problems found.</li>';
  }
  function renderIssues(v){
    var el = $('issueList'), grp = $('checksGroup');
    if(el) el.innerHTML = issuesHtml(v);
    if(grp) grp.hidden = !(v.errors.length || shownWarnings(v).length);
  }
  function elementHtml(e){
    var byId = ED.byId(app.model);
    var kind = e.c === 'Generator' ? { '': 'Generator', pv: 'Solar', wind: 'Wind', grid: 'External grid' }[ED.genType(e)] : e.c === 'StorageUnit' ? 'Storage unit' : e.c === 'Link' ? 'HVDC link' : e.c;
    var where = '';
    if(ED.BRANCH[e.c]) where = 'From <strong>' + esc(ED.nameOf(byId[e.bus0])) + '</strong> to <strong>' + esc(ED.nameOf(byId[e.bus1])) + '</strong>';
    else if(ED.DEVICE[e.c]) where = e.bus ? 'On <strong>' + esc(ED.nameOf(byId[e.bus])) + '</strong>' : 'Not on a bus: drag it onto one';
    var html = '<div class="insp-head"><span class="insp-kind" title="' + kind + '">' + kindIcon(e) + '</span>' +
      '<input class="txt-input" type="text" id="elName" maxlength="40" value="' + esc(ED.nameOf(e)) + '" aria-label="Name"/>' +
      '<span class="insp-actions">' + SharedIcon.button('duplicate', 'Duplicate (Ctrl+D)', 'insp-dup') + SharedIcon.button('trash', 'Delete (Del)', 'insp-del') + SharedIcon.button('close', 'Deselect (Esc)', 'insp-close') + '</span></div>' +
      '<p class="insp-sub">' + kind + (where ? '. ' + where + '.' : '.') + '</p>';
    // A group is drawn only when its type offers something in it.
    var groups = [{ title: e.c === 'Bus' ? 'Bus' : 'Parameters', html: '' }];
    (FIELDS[e.c] || []).forEach(function(f){
      if(f.group) groups.push({ title: f.group, html: '' });
      if(!f.show || f.show(e)) groups[groups.length - 1].html += fieldHtml(e, f) + (f.after ? f.after(e) : '');
    });
    if(e.c === 'Bus') groups[0].html += '<div class="toggle-row"><div class="toggle-label"><span class="tip-wrap">' + (e.style === 'node' ? 'Devices to the sides' + tipHtml(TIP.upnode) : 'Upright bar' + tipHtml(TIP.upright)) + '</span></div><label class="toggle-switch"><input type="checkbox" id="busUpright"' + (e.at[3] === 1 ? ' checked' : '') + '/><span class="toggle-track"><span class="toggle-knob"></span></span></label></div>';
    if(e.c !== 'Generator') groups[0].html += derivedHtml(e);
    groups.forEach(function(g){ if(g.html) html += '<div class="field-group"><div class="group-title">' + g.title + '</div>' + g.html + '</div>'; });
    html += labelOverrideHtml(e);
    return html + doneHtml();
  }

  // One set of listeners for everything the inspector draws.
  var insp = $('inspector');
  function selectedEl(){ return app.sel.size === 1 ? ED.byId(app.model)[app.sel.values().next().value] : null; }
  function fieldOf(e, k){ return (FIELDS[e.c] || []).filter(function(f){ return f.k === k; })[0]; }
  insp.addEventListener('input', function(ev){
    var t = ev.target;
    if(t.id === 'netName'){ app.model.name = t.value.slice(0, 60); pushHistory('name'); if(persist) persist.schedule(); return; }
    var e = selectedEl();
    if(!e) return;
    if(t.id === 'elName'){
      var v = t.value.trim();
      e.name = v && v !== ED.autoName(e) ? v.slice(0, 40) : '';
      pushHistory('name' + e.id); app.renderSoon(); if(persist) persist.schedule();
      return;
    }
    var k = t.getAttribute('data-k');
    if(!k || t.tagName !== 'INPUT' || t.type !== 'text') return;
    var f = fieldOf(e, k), x = parseFloat(String(t.value).replace(/−/g, '-').replace(/,/g, ''));
    if(!f || !isFinite(x)) return;
    if(x < f.min || x > f.max) return; // the change event pulls it back
    if(f.step === 1) x = Math.round(x);   // hours and counts are whole even mid-typing
    setVal(e, f, x);
    changeFromField('f' + e.id + k);
  });
  insp.addEventListener('change', function(ev){
    var t = ev.target, e = selectedEl();
    if(t.id === 'netName' || t.id === 'elName'){ renderInspector(); return; }
    if(!e) return;
    if(t.id === 'busUpright'){ e.at = [e.at[0], e.at[1], e.at[2], t.checked ? 1 : 0]; app.change('geom'); return; }
    if(t.id === 'lbOwn'){
      if(t.checked){
        var d = display(), mask = 0;
        ED.LABELS[e.c].forEach(function(q, i){ if(d.labels[e.c][q]) mask |= 1 << i; });
        e.lb = mask;
      } else delete e.lb;
      app.change('geom');
      return;
    }
    if(t.hasAttribute('data-lbq')){
      var i = +t.getAttribute('data-lbq');
      e.lb = t.checked ? (e.lb | (1 << i)) : (e.lb & ~(1 << i));
      app.change('geom', 'lb' + e.id);
      return;
    }
    if(t.id === 'f_daily'){
      // A shape with days of its own turns them on and off ('' and seven 1s); any
      // other starts from what it does now from the first hour, so nothing jumps.
      if(ED.ownWeek(e)) e.dprof = t.checked ? '' : [1, 1, 1, 1, 1, 1, 1];
      else e.dprof = t.checked ? ED.weekOf(e, $('edStart').value).map(function(v){ return Math.round(v * 1e6) / 1e6; }) : '';
      app.change('elec');
      return;
    }
    if(t.hasAttribute('data-lk')){ setLocField(e, t); return; }
    var k = t.getAttribute('data-k');
    if(!k) return;
    if(t.type === 'checkbox'){ e[k] = t.checked ? 1 : 0; app.change('elec'); return; }
    if(t.tagName === 'SELECT' && k === 'prof'){
      // Custom keeps the profile as it is until a file is opened; the template starts from it.
      if(t.value === 'custom'){ delete locPick[e.id]; customPick[e.id] = 1; renderInspector(); return; }
      if(t.value === 'loc'){ pickLoc(e); return; }
      delete customPick[e.id]; delete locPick[e.id];
      leaveLoc(e);
      // A shape comes with its own days: a demand shape's daily variability, none for a unit's.
      e.ts = null; e.prof = t.value; e.pbase = ''; e.dprof = '';
      app.change('elec');
      return;
    }
    if(t.tagName === 'SELECT'){
      e.type = t.value;
      if(e.c === 'Line' && ED.lineType(e) && !(e.length > 0)) e.length = 1;
      app.change('elec');
      return;
    }
    var f = fieldOf(e, k), x = parseFloat(String(t.value).replace(/−/g, '-').replace(/,/g, ''));
    if(!f) return;
    if(!isFinite(x)){ t.value = fmtField(getVal(e, f)); return; }
    x = Math.min(f.max, Math.max(f.min, x));
    if(f.step === 1) x = Math.round(x);
    setVal(e, f, x);
    t.value = fmtField(getVal(e, f));
    changeFromField('f' + e.id + k);
    if(k === 'v_nom' || k === 'p_min_pu' || k === 'p_nom') refreshDerived();
  });
  insp.addEventListener('click', function(ev){
    var t = ev.target;
    var chip = t.closest('[data-sel]');
    if(chip && chip.getAttribute('data-sel') !== ''){ app.select([+chip.getAttribute('data-sel')]); return; }
    if(t.closest('.insp-del')){ app.deleteSelected(); return; }
    if(t.closest('.insp-dup')){ app.duplicateSelected(); return; }
    if(t.closest('.insp-close') || t.closest('#inspDone')){ app.select([]); return; }
    if(t.closest('#profOpen')){ var pe = selectedEl(); if(pe) openProfileFile(pe.id); return; }
    if(t.closest('#locFind')){ var lp = $('locPlace'); if(lp && lp.__rewH){ lp.focus(); lp.__rewH.choose(); } return; }
    if(t.closest('#locRetry')){ var le = selectedEl(); if(le){ delete locJob[le.id]; ensureLoc(); afterChange(); } return; }
    if(t.closest('#profTpl')){ var te = selectedEl(); if(te) downloadTemplate('csv', te); return; }
    var seg = t.closest('.seg-group[data-k] .seg-btn');
    if(seg){
      var e = selectedEl(), k = seg.parentElement.getAttribute('data-k'), v = seg.getAttribute('data-val');
      if(!e) return;
      if(k === 'sym'){ setType(e, v); app.change('elec'); return; }
      if(k === 'mcurve'){ setCurve(e, v); app.change('elec'); return; }
      if(k === 'style'){ e.style = v; app.change('geom'); return; }
      e[k] = k === 'init' || k === 'both' ? +v : v;
      app.change('elec');
    }
  });
  /* A new type keeps the rating, the price and a file of hours. What it does
     not offer goes back to its default, and a generator made from another type
     starts its commitment as a new one does, minimum stable loading and all.
     Its availability becomes the sun's or the wind's for Solar and Wind, and
     always available for a Generator or a Grid, unless it already fits. */
  var GEN_ONLY = ['committable', 'p_min_pu', 'start_up_cost', 'shut_down_cost', 'stand_by_cost', 'min_up_time', 'min_down_time',
                  'ramp_limit_up', 'ramp_limit_down', 'init', 'mcurve', 'marginal_cost_quadratic', 'marginal_cost_cubic'];
  function setType(e, v){
    var was = ED.genType(e), d = ED.DEFAULTS.Generator;
    if(v === was) return;
    e.grid = v === 'grid' ? 1 : 0;
    e.style = v === 'pv' || v === 'wind' ? v : '';
    if(v) GEN_ONLY.forEach(function(k){ e[k] = d[k]; });
    else ['committable', 'p_min_pu', 'min_up_time', 'min_down_time', 'start_up_cost'].forEach(function(k){ e[k] = ED.NEW.Generator[k]; });
    if(e.loc && shapeType(ED.baseOf(e)) !== (v === 'pv' || v === 'wind' ? v : '')){ e.loc = null; e.ts = null; }
    if(!ED.hasTs(e) && shapeType(ED.baseOf(e)) !== (v === 'pv' || v === 'wind' ? v : '')){
      e.prof = v === 'pv' ? 'pv' : v === 'wind' ? 'wnd' : '';
      e.pbase = ''; e.dprof = '';
    }
  }
  // The type a built-in unit shape belongs to: 'pv', 'wind', or '' for none.
  function shapeType(p){ return p && p.kind === 'gen' ? (p.noun === 'solar' ? 'pv' : 'wind') : ''; }
  /* A curve picked with no slope yet starts with one, so it draws as a curve:
     the marginal cost rises by a quarter of itself across the rating, half of
     that in the bend for Quadratic. */
  function setCurve(e, v){
    e.mcurve = v;
    if(!v || !(e.p_nom > 0)) return;
    var rise = Math.max(1, Math.abs(e.marginal_cost) * 0.25), r2 = function(x){ return +x.toPrecision(2); };
    if(!e.marginal_cost_quadratic) e.marginal_cost_quadratic = r2((v === 'quad' ? rise / 2 : rise) / e.p_nom) / 2;
    if(v === 'quad' && !e.marginal_cost_cubic) e.marginal_cost_cubic = r2(rise / 2 / (e.p_nom * e.p_nom)) / 3;
  }

  // Dragging a profile bar sets that hour's value, or that day's.
  var profDrag = null, peek = null;
  var BAR_IDS = { profBars: 'h', dayBars: 'd', tsLine: 't', weekLine: 'w', locCurve: 'c' };
  function barOf(ev){ var el = ev.target && ev.target.closest && ev.target.closest('#profBars, #dayBars, #tsLine, #weekLine, #locCurve'); return el ? BAR_IDS[el.id] : null; }
  // The pointer in the bars' own units, through the SVG's transform, so it holds
  // at any width the inspector gives them.
  function profAt(ev, which){
    var id = which === 'd' ? 'dayBars' : which === 't' ? 'tsLine' : which === 'w' ? 'weekLine' : which === 'c' ? 'locCurve' : 'profBars';
    var bars = $(id), m = bars && bars.getScreenCTM && bars.getScreenCTM();
    if(!m) return null;
    var pt = bars.createSVGPoint();
    pt.x = ev.clientX; pt.y = ev.clientY;
    pt = pt.matrixTransform(m.inverse());
    if(which === 'd') return { h: Math.max(0, Math.min(6, Math.floor(pt.x / DW))), v: Math.max(0, Math.min(DAY_MAX, (58 - pt.y) / 54)) };
    if(which === 't'){
      var n = solveOptions().hours;
      return { h: Math.max(0, Math.min(n - 1, Math.round(pt.x / 240 * (n - 1)))) };
    }
    if(which === 'w') return { h: Math.max(0, Math.min(167, Math.round(pt.x / 240 * 167))) };
    if(which === 'c'){ var ce = selectedEl(), cl = ce && ce.loc && REW.read(ce.loc, 'wind'); return cl ? { h: REW.curveAt(cl, pt.x) } : null; }
    return { h: Math.max(0, Math.min(23, Math.floor(pt.x / 10))), v: Math.max(0, Math.min(1, (58 - pt.y) / 54)) };
  }
  function drawProf(e, which, at){
    if($('profBars')) $('profBars').innerHTML = barsSvg(ED.hourShape(e), which === 'h' ? at : null);
    if($('dayBars')) $('dayBars').innerHTML = daysSvg(weekShown(e), which === 'd' ? at : null);
    if($('weekLine')) $('weekLine').innerHTML = weekLineSvg(e, which === 'w' ? at : null);
    if($('tsLine')) $('tsLine').innerHTML = profLineSvg(e, which === 't' ? at : null);
    var cl = $('locCurve') && e.loc && REW.read(e.loc, 'wind');
    if(cl) $('locCurve').innerHTML = REW.curveSvg(cl, windShare(cl), which === 'c' ? at : null);
  }
  function profSet(ev){
    var e = selectedEl(), which = profDrag && profDrag.which, p = which && profAt(ev, which);
    if(!e || !p) return;
    if(which === 'd'){
      // The first drag on a shape's own days makes them the element's.
      if(!Array.isArray(e.dprof)) e.dprof = weekShown(e).map(round2);
      e.dprof[p.h] = round2(p.v);
    } else {
      // The first drag keeps the shape it started from, so its days and weekend still apply.
      if(!Array.isArray(e.prof)){ e.pbase = typeof e.prof === 'string' ? e.prof : ''; e.prof = ED.hourShape(e).map(round2); }
      e.prof[p.h] = round2(p.v);
    }
    peek = null;
    drawProf(e, which, p.h);
    changeFromField((which === 'd' ? 'dprof' : 'prof') + e.id);
  }
  // Pointing at a bar or a line, without pressing, reads it.
  function profPeek(ev, which){
    var e = selectedEl(), p = profAt(ev, which);
    if(!e || !p || (peek && peek.which === which && peek.h === p.h)) return;
    peek = { which: which, h: p.h };
    drawProf(e, which, p.h);
  }
  // Pointing at the cost curve, or touching it, reads the marginal cost at that output.
  function costPeek(ev){
    var e = selectedEl(), el = $('costCurve');
    if(!e || !el) return false;
    if(!(ev.target && ev.target.closest && ev.target.closest('#costCurve'))) return false;
    el.innerHTML = costSvg(e, costAt(ev, e));
    return true;
  }
  insp.addEventListener('pointerdown', function(ev){
    if(costPeek(ev)) return;
    var which = barOf(ev);
    if(which !== 'h' && which !== 'd') return;
    ev.preventDefault();
    profDrag = { id: ev.pointerId, which: which };
    try { $(which === 'd' ? 'dayBars' : 'profBars').setPointerCapture(ev.pointerId); } catch(e){}
    profSet(ev);
  });
  insp.addEventListener('pointermove', function(ev){
    if(!profDrag && costPeek(ev)) return;
    if(profDrag && profDrag.id === ev.pointerId) profSet(ev);
    else if(!profDrag && ev.pointerType === 'mouse'){ var which = barOf(ev); if(which) profPeek(ev, which); }
  });
  // Released: the list now reads as the shape, edited.
  insp.addEventListener('pointerup', function(ev){ if(profDrag && profDrag.id === ev.pointerId){ profDrag = null; renderInspector(); } });
  insp.addEventListener('pointercancel', function(){ profDrag = null; });
  insp.addEventListener('pointerout', function(ev){
    var cc = $('costCurve');
    if(cc && ev.target && ev.target.closest && ev.target.closest('#costCurve') && !(ev.relatedTarget && cc.contains(ev.relatedTarget))){ var ce = selectedEl(); if(ce) cc.innerHTML = costSvg(ce); return; }
    var which = barOf(ev), e = selectedEl();
    if(!which || profDrag || !e) return;
    var el = ev.target.closest('svg');
    if(ev.relatedTarget && el && el.contains(ev.relatedTarget)) return;
    peek = null; drawProf(e, null, null);
  });

  /* ── Profiles from a file, and the template to fill in ──
     ed-profiles.js reads the file and writes the template; it loads the first
     time either is asked for, and SheetJS only for an Excel file. */
  var profilesP = null, sheetP = null;
  function loadScript(src, ready){
    return new Promise(function(resolve, reject){
      if(ready()) return resolve(ready());
      var s = document.createElement('script');
      s.src = src;
      s.onload = function(){ ready() ? resolve(ready()) : reject(new Error(src + ' did not load.')); };
      s.onerror = function(){ reject(new Error('Could not load ' + src.split('/').pop() + '. Check your connection.')); };
      document.head.appendChild(s);
    });
  }
  function profilesLib(){
    if(!profilesP){ profilesP = loadScript('ed-profiles.js', function(){ return ED.readProfiles ? ED : null; }); profilesP.catch(function(){ profilesP = null; }); }
    return profilesP;
  }
  function sheetLib(){
    if(!sheetP){ sheetP = loadScript('https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js', function(){ return window.XLSX || null; }); sheetP.catch(function(){ sheetP = null; }); }
    return sheetP;
  }
  app.profilesLib = profilesLib; app.sheetLib = sheetLib;
  function setFileMsg(scope, html, err){
    fileMsg = { scope: scope, html: html, err: !!err };
    var el = scope === 'all' ? $('profAllMsg') : $('profMsg');
    if(el && (scope === 'all' || (selectedEl() && selectedEl().id === scope))){ el.innerHTML = html; el.hidden = !html; el.classList.toggle('is-err', !!err); }
  }
  function downloadAs(blob, name){
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function(){ URL.revokeObjectURL(a.href); }, 4000);
  }
  function slug(t){ return String(t).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'profile'; }
  // A template for one element (CSV), or for every load and generator (CSV or Excel).
  function downloadTemplate(kind, e){
    var o = solveOptions(), scope = e ? e.id : 'all';
    var name = fileBase() + (e ? '-' + slug(ED.nameOf(e)) : '') + '-profiles';
    return (kind === 'xlsx' ? Promise.all([profilesLib(), sheetLib()]) : profilesLib().then(function(){ return [ED]; })).then(function(libs){
      var tpl = ED.profileTemplate(app.model, o.hours, o.start, e ? [e.id] : null);
      if(!tpl.els.length) throw new Error('There is no load or generator to make a template for.');
      if(kind === 'xlsx') downloadAs(new Blob([ED.templateBook(libs[1], tpl)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), name + '.xlsx');
      else downloadAs(new Blob([ED.templateCsv(tpl)], { type: 'text/csv' }), name + '.csv');
      setFileMsg(scope, 'The template has ' + o.hours + ' hour' + (o.hours === 1 ? '' : 's') + ', ' + ED.hourLabel(0, o.hours, o.start) + ' to ' + ED.hourLabel(o.hours - 1, o.hours, o.start) +
        ', and ' + (e ? 'this profile' : tpl.els.length + ' profile' + (tpl.els.length === 1 ? '' : 's')) + ' as ' + (e ? 'it is' : 'they are') + ' now, per unit. Fill it in and open it here.', false);
    }).catch(function(err){ setFileMsg(scope, esc(err && err.message || String(err)), true); });
  }
  var fileInput = document.createElement('input');
  fileInput.type = 'file'; fileInput.id = 'profFile'; fileInput.hidden = true;
  fileInput.accept = '.csv,.tsv,.txt,.xlsx,.xlsm,.xls,.ods,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel';
  fileInput.setAttribute('data-no-persist', '');
  document.body.appendChild(fileInput);
  var fileOnly = null;
  function openProfileFile(only){ fileOnly = only === undefined ? null : only; fileInput.value = ''; fileInput.click(); }
  fileInput.addEventListener('change', function(){
    var f = fileInput.files && fileInput.files[0];
    if(f) applyProfileFile(f, fileOnly);
  });
  // Text in whatever encoding a spreadsheet saved it: UTF-8, or UTF-16 with its mark.
  function decodeText(buf){
    var b = new Uint8Array(buf, 0, Math.min(2, buf.byteLength));
    var enc = b[0] === 0xFF && b[1] === 0xFE ? 'utf-16le' : b[0] === 0xFE && b[1] === 0xFF ? 'utf-16be' : 'utf-8';
    return new TextDecoder(enc).decode(buf);
  }
  function isSheet(name, buf){
    var b = new Uint8Array(buf, 0, Math.min(4, buf.byteLength));
    return /\.(xlsx|xlsm|xls|ods|xlsb)$/i.test(name) || (b[0] === 0x50 && b[1] === 0x4B && b[2] === 3 && b[3] === 4) || (b[0] === 0xD0 && b[1] === 0xCF && b[2] === 0x11 && b[3] === 0xE0);
  }
  // Read a file and apply what it holds, whole or not at all. Resolves to what ED.readProfiles said.
  function applyProfileFile(file, only){
    var scope = only === null || only === undefined ? 'all' : only;
    if(file.size > 50 * 1024 * 1024){ setFileMsg(scope, 'That file is over 50 MB. Keep the hours around the horizon.', true); return Promise.resolve(null); }
    setFileMsg(scope, 'Reading ' + esc(file.name) + '…', false);
    var o = solveOptions();
    return Promise.all([profilesLib(), (file.arrayBuffer ? file.arrayBuffer() : new Response(file).arrayBuffer())]).then(function(r){
      var buf = r[1];
      return (isSheet(file.name, buf) ? sheetLib().then(function(X){ return ED.sheetRows(X, new Uint8Array(buf)); }) : Promise.resolve(ED.csvRows(decodeText(buf))));
    }).then(function(table){
      var out = ED.readProfiles(table, app.model, { H: o.hours, start: o.start, only: scope === 'all' ? null : scope });
      if(out.errors.length){
        setFileMsg(scope, '<b>' + esc(file.name) + ' was not used.</b> ' + out.errors.slice(0, 4).map(esc).join(' ') + (out.errors.length > 4 ? ' And ' + (out.errors.length - 4) + ' more.' : ''), true);
        return out;
      }
      var byId = ED.byId(app.model);
      out.changes.forEach(function(ch){
        var e = byId[ch.id];
        if(!e) return;
        if(e.loc){ lastLoc[e.id] = { loc: e.loc, ts: e.ts }; e.loc = null; }
        delete locPick[e.id];
        e.ts = ch.ts;
        if(ch.p_set !== undefined) e.p_set = ch.p_set;
      });
      var u = out.used;
      var msg = '<b>' + esc(file.name) + ':</b> ' + H_(u.rows) + ', ' + ED.msLabel(u.from) + ' to ' + ED.msLabel(u.to) +
        (u.outside ? ', with ' + u.outside.toLocaleString('en-AU') + ' row' + (u.outside === 1 ? '' : 's') + ' outside the horizon left out' : '') + '. ' +
        out.notes.map(esc).join(' ');
      // The message is set before the change, so the inspector it redraws shows it.
      fileMsg = { scope: scope, html: msg, err: false };
      if(out.changes.length) app.change('elec');
      setFileMsg(scope, msg, false);
      return out;
    }).catch(function(err){
      setFileMsg(scope, '<b>' + esc(file.name) + ' could not be read.</b> ' + esc(err && err.message || String(err)), true);
      return null;
    });
  }
  function H_(n){ return n + ' hour' + (n === 1 ? '' : 's'); }
  app.applyProfileFile = applyProfileFile; app.downloadTemplate = downloadTemplate;

  /* ── Tabs ── */
  function showTab(nm){
    Array.prototype.forEach.call(document.querySelectorAll('.ctrl-tab'), function(b){ b.classList.toggle('active', b.getAttribute('data-tab') === nm); });
    Array.prototype.forEach.call(document.querySelectorAll('.ctrl-panel'), function(p){ p.classList.toggle('active', p.id === 'tab-' + nm); });
  }
  Array.prototype.forEach.call(document.querySelectorAll('.ctrl-tab'), function(b){
    b.addEventListener('click', function(){ showTab(b.getAttribute('data-tab')); });
  });

  /* ── Dispatch tab and display options ── */
  var MODE_TIP = {
    uc: '<strong>Unit commitment, mixed-integer:</strong> each committable unit is on or off in each hour, with its start-up costs, minimum output and up and down times. Exact.',
    lin: '<strong>Unit commitment, linear relaxation:</strong> on or off becomes a share from 0 to 1. Quick, and its cost is a lower bound on the exact one.',
    edm: '<strong>Economic dispatch:</strong> every unit is on in every hour, between its minimum stable loading and its rating, cheapest first. No start-ups or up and down times.',
    ed: '<strong>Economic dispatch, no minimum output:</strong> every unit runs anywhere from zero to its rating, cheapest first. No start-ups, minimum output or up and down times.'
  };
  var LIMITS_TIP = {
    on: 'Lines and transformers carry no more than their ratings, and an HVDC link always keeps its own. A full one splits the price on either side of it.',
    off: 'No line or transformer limit binds, so power still splits by reactance. An HVDC link keeps its rating, so prices can still differ across it.'
  };
  function fixForm(){
    var el = $('edVoll'), v = parseFloat(el.value);
    if(isFinite(v)){ var c = Math.min(1e5, Math.max(100, v)); if(c !== v) el.value = c; }
    var sp = $('edSpan'), u = spanUnit(), n = Math.round(parseFloat(sp.value));
    sp.max = String(SPAN_MAX[u]);
    if(isFinite(n)){ var cn = Math.min(SPAN_MAX[u], Math.max(1, n)); if(String(cn) !== sp.value) sp.value = String(cn); }
    $('edSpanUnit').dataset.prev = u;
    var st = $('edStart');
    if(st.value !== ED.parseStart(st.value)) st.value = ED.parseStart(st.value);
    ['edMode', 'edSpanUnit', 'edGap', 'edTime', 'colourBy'].forEach(function(id){
      var s = $(id);
      if(s.selectedIndex >= 0) return;
      var d = Array.prototype.filter.call(s.options, function(o){ return o.defaultSelected; })[0] || s.options[0];
      if(d) d.selected = true;
    });
  }
  function syncDispatchForm(){
    fixForm();
    $('edModeTip').setAttribute('data-tip', MODE_TIP[$('edMode').value] || '');
    $('edLimitsTip').setAttribute('data-tip', LIMITS_TIP[$('edLimits').checked ? 'on' : 'off']);
    $('vollRow').style.display = $('edShed').checked ? '' : 'none';
    $('gapRow').style.display = $('edMode').value === 'uc' ? '' : 'none';
    $('vollCur').textContent = cur();
    $('vollCur').hidden = !cur();
  }
  // A new unit keeps the horizon as it was, as near as the new unit can say it.
  $('edSpanUnit').addEventListener('change', function(){
    var prev = this.dataset.prev === 'h' ? 'h' : 'd', u = spanUnit(), n = parseFloat($('edSpan').value);
    if(prev !== u && isFinite(n)) $('edSpan').value = String(u === 'd' ? Math.max(1, Math.round(n / 24)) : Math.round(n * 24));
    this.dataset.prev = u;
  });
  ['edMode', 'edSpan', 'edSpanUnit', 'edStart', 'edLimits', 'edShed', 'edVoll', 'edGap', 'edTime'].forEach(function(id){
    $(id).addEventListener('change', function(){ syncDispatchForm(); ensureLoc(); updateStale(); renderInspector(); if(!running && app.res) renderAssumptions(); });
  });
  // The currency and the display options read the result; they never send it back to be solved.
  $('edCur').addEventListener('change', function(){ syncDispatchForm(); render(); renderInspector(); if(app.res) showResults(); });
  ['colourBy', 'animP'].forEach(function(id){
    $(id).addEventListener('change', function(){ if(id === 'colourBy') syncDispatchForm(); render(); });
  });
  $('labelMatrix').addEventListener('change', function(){ render(); });
  // The Style template: the diagram's (and the charts') colours and typeface. It solves nothing again.
  if(window.FirmStyles){
    FirmStyles.bind($('edStyle'));
    $('edStyle').addEventListener('change', function(){ FirmStyles.sync(); render(); if(app.res) renderCharts(); });
  }
  $('tplCsvBtn').addEventListener('click', function(){ downloadTemplate('csv'); });
  $('profAllBtn').addEventListener('click', function(){ openProfileFile(null); });

  /* ── Quick Start ── */
  function resetForm(rt){
    Array.prototype.forEach.call(rt.querySelectorAll('input, select'), function(el){
      if(el.closest('[data-no-persist]')) return;
      if(el.type === 'checkbox') el.checked = el.defaultChecked;
      else if(el.tagName === 'SELECT') Array.prototype.forEach.call(el.options, function(o){ o.selected = o.defaultSelected; });
      else el.value = el.defaultValue;
    });
  }
  function applyPreset(key){
    var p = ED.PRESETS[key];
    if(!p) return;
    stopPlay();
    resetForm($('tab-dispatch')); resetForm($('tab-display')); resetForm(document.querySelector('.sld-viewbar'));
    if(p.opts.mode) $('edMode').value = p.opts.mode;
    setSpan(p.opts.hours || 24);
    applyMotionDefault(true);
    syncDispatchForm();
    app.model = ED.load(p.model);
    app.sel = new Set();
    app.res = null; app.solvedKey = null;
    locPick = {}; lastLoc = {}; locJob = {}; locInfo = {};
    ensureLoc();
    $('edHour').max = String(Math.max(0, (p.opts.hours || 24) - 1));
    $('edHour').value = String(p.hour || 0);
    pushHistory();
    app.view = null;
    render();
    app.fit();
    app.fitPending = true;
    renderInspector();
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
    render();
    if(app.res) renderCharts();
  });

  /* ── Motion: flows move unless the reader asked for less motion ── */
  (function(){
    var r = '';
    [-8, 4, 16, 28].forEach(function(x){ r += '<path d="' + ED.GLYPH.p.d + '" transform="translate(' + x + ' 5)"/>'; });
    document.querySelector('.flow-key-p').innerHTML = '<g class="fk-run">' + r + '</g>';
  })();
  var motionChosen = false;
  function applyMotionDefault(force){
    if(motionChosen && !force) return;
    var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if(reduce) $('animP').checked = false;
  }
  $('animP').addEventListener('change', function(){ motionChosen = true; });

  /* ── Diagram exports and Share ── */
  var exportP = null;
  function exporter(){
    if(!exportP){
      exportP = new Promise(function(resolve, reject){
        var s = document.createElement('script');
        s.src = 'ed-export.js';
        s.onload = function(){ resolve(window.EDExport); };
        s.onerror = function(){ exportP = null; reject(new Error('The exporter could not load.')); };
        document.head.appendChild(s);
      });
    }
    return exportP;
  }
  app.exporter = exporter;
  function fileBase(){ return (app.model.name || 'dispatch').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'dispatch'; }
  function download(blob, ext){
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = fileBase() + '.' + ext;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function(){ URL.revokeObjectURL(a.href); }, 4000);
  }
  // The export's subtitle is the run summary without its timing, which changes on every run.
  function exportSub(res, h){ return MODE_NAME[res.report.mode] + ', ' + hourText(h, res) + ', in ' + hoursText(res.T) + '.'; }
  function exportCtx(){
    var res = shownResults();
    return { app: app, ED: ED, display: display(), res: res, stale: isStale(), title: app.model.name || 'Dispatch', sub: res ? exportSub(res, hourNow()) : '' };
  }
  /* Download as GIF asks first: the diagram as it is now, or the hours played
     through (at the pace ▶ plays them) with the charts ticked under it. */
  var CHART_NAME = { disp: 'Dispatch', curt: 'Curtailment', price: 'Nodal prices', commit: 'Unit commitment', store: 'Storage' };
  /* The charts a GIF or an embed can carry. Curtailment is the pane under
     Dispatch, offered after it while the chart shows one. */
  function chartChoices(){
    var list = Object.keys(CARD).filter(function(k){ return !$(CARD[k]).hidden && window.EDCharts && EDCharts.get(k); });
    var at = list.indexOf('disp');
    if(at >= 0 && EDCharts.curtShown()) list.splice(at + 1, 0, 'curt');
    return list;
  }
  // The panes of Dispatch a pick asks for. A pick from before Curtailment was one has none of it.
  function dispParts(picked){
    var has = function(k){ return picked.indexOf(k) >= 0; };
    return { disp: has('disp') || !has('curt'), curt: has('curt') };
  }
  // The cards a pick fills: either pane of Dispatch is the Dispatch card.
  function pickedCards(picked){
    var out = [];
    picked.forEach(function(k){ k = k === 'curt' ? 'disp' : k; if(CARD.hasOwnProperty(k) && out.indexOf(k) < 0) out.push(k); });
    return out;
  }
  function gifCtx(series, picked){
    var ctx = exportCtx(), res = ctx.res;
    if(series && res && res.T > 1){
      ctx.series = { step: playStep(res.T), sub: function(h){ return exportSub(res, h); } };
      var paint = app.paint(), bg = paint('--panel'), fg = paint('--text');
      // Every chart's plot area on the same edges, so the hour marker runs straight down them.
      var want = dispParts(picked || []), keys = pickedCards(picked || []).filter(function(k){ return EDCharts.get(k); }), edge = EDCharts.stillEdges(keys, want);
      ctx.charts = keys.map(function(k){
        return k === 'disp' ? EDCharts.still(k, want.disp ? CHART_NAME.disp : CHART_NAME.curt, bg, fg, edge, want) : EDCharts.still(k, CHART_NAME[k], bg, fg, edge);
      }).filter(Boolean);
    }
    return ctx;
  }
  var gifDlg = null, gifSeries = null, gifPicked = {};
  function gifDialog(){
    if(gifDlg) return gifDlg;
    var ov = document.createElement('div');
    ov.className = 'share-embed-overlay';
    ov.setAttribute('data-no-abbr', '');
    ov.innerHTML =
      '<div class="share-embed card gif-dlg" role="dialog" aria-modal="true" aria-labelledby="gifDlgTitle">' +
        '<div class="share-embed-head"><h2 id="gifDlgTitle">Download as GIF</h2>' + SharedIcon.button('close', 'Close', 'gif-dlg-close') + '</div>' +
        '<label class="gif-dlg-series"><input type="checkbox" data-no-persist> Play the diagram through the hours</label>' +
        '<div class="share-embed-choices gif-dlg-charts" role="group" aria-label="Charts"></div>' +
        '<div class="share-embed-actions"><button type="button" class="btn-primary gif-dlg-go">⬇ Download</button></div>' +
      '</div>';
    document.body.appendChild(ov);
    gifDlg = { el: ov, series: ov.querySelector('.gif-dlg-series input'), charts: ov.querySelector('.gif-dlg-charts'), go: ov.querySelector('.gif-dlg-go'), back: null };
    var shut = function(){ ov.classList.remove('is-open'); if(gifDlg.back) gifDlg.back.focus({ preventScroll: true }); };
    gifDlg.close = shut;
    ov.addEventListener('click', function(e){ if(e.target === ov) shut(); });
    ov.querySelector('.gif-dlg-close').addEventListener('click', shut);
    ov.addEventListener('keydown', function(e){
      if(e.key === 'Escape'){ e.preventDefault(); e.stopPropagation(); shut(); return; }
      if(e.key !== 'Tab') return;
      var f = Array.prototype.filter.call(ov.querySelectorAll('button, input'), function(x){ return x.offsetParent !== null; });
      var i = f.indexOf(document.activeElement);
      if(e.shiftKey && i <= 0){ e.preventDefault(); f[f.length - 1].focus(); }
      else if(!e.shiftKey && i === f.length - 1){ e.preventDefault(); f[0].focus(); }
    });
    gifDlg.series.addEventListener('change', function(){ gifSeries = this.checked; gifDlg.charts.hidden = !this.checked || !gifDlg.charts.firstChild; });
    gifDlg.charts.addEventListener('change', function(e){ if(e.target.value) gifPicked[e.target.value] = e.target.checked; });
    gifDlg.go.addEventListener('click', function(){
      var series = gifDlg.series.checked, picked = [];
      Array.prototype.forEach.call(gifDlg.charts.querySelectorAll('input'), function(x){ if(x.checked) picked.push(x.value); });
      shut();
      makeGif(series, series ? picked : []);
    });
    return gifDlg;
  }
  function openGifDialog(){
    var d = gifDialog(), list = chartChoices();
    d.back = document.querySelector('#sldCard .share-toggle') || $('gifBtn');
    // While the hours play, the time series is ticked to begin with.
    d.series.checked = gifSeries == null ? !!playT : gifSeries;
    d.charts.innerHTML = (list.length ? '<span class="share-embed-inc">Include:</span><span class="share-embed-opts">' : '') + list.map(function(k){
      return '<label><input type="checkbox" data-no-persist value="' + k + '"' + (gifPicked[k] ? ' checked' : '') + '> ' + CHART_NAME[k] + '</label>';
    }).join('') + (list.length ? '</span>' : '');
    d.charts.hidden = !d.series.checked || !list.length;
    d.el.classList.add('is-open');
    d.go.focus({ preventScroll: true });
  }
  function makeGif(series, picked){
    exporter().then(function(X){
      var ctx = gifCtx(series, picked);
      return X.gifBlob(ctx, function(p){ busy(true, (ctx.series ? 'Making the GIF of the hours… ' : 'Making the GIF… ') + Math.round(p * 100) + '%'); });
    }).then(function(b){ busy(false); download(b, 'gif'); }, function(err){ busy(false); alert('The GIF could not be made: ' + (err && err.message || err)); });
  }
  // While busy, the hours playing on leave the progress line alone.
  var busyNow = false;
  function busy(on, text){ busyNow = on; setSub(on ? text : ''); if(!on && app.res) showResults(); }
  $('svgBtn').addEventListener('click', function(){ exporter().then(function(X){ download(X.svgBlob(exportCtx()), 'svg'); }); });
  $('pngBtn').addEventListener('click', function(){ exporter().then(function(X){ return X.pngBlob(exportCtx()); }).then(function(b){ download(b, 'png'); }); });
  $('gifBtn').addEventListener('click', function(){
    var res = shownResults();
    // One hour has no time series to ask about.
    if(res && res.T > 1) openGifDialog(); else makeGif(false, []);
  });

  /* Embed as HTML offers the charts too: ticked ones ride in the link and,
     in the frame, move into the diagram's card, under it. */
  function chartHeight(k, picked){
    var c = $(CARD[k]), w = c.querySelector('.canvas-wrap'), probe = w;
    // Dispatch is as tall as the panes picked for it make it.
    if(k === 'disp'){ probe = document.createElement('div'); probe.className = ('canvas-wrap ' + EDCharts.paneClass(dispParts(picked))).trim(); }
    var desk = (window.SharedExport && SharedExport.desktopHeight(probe)) || (k === 'commit' ? 300 : 380);
    var chrome = c.classList.contains('is-folded') || !w.offsetHeight ? 130 : c.offsetHeight - w.offsetHeight;
    return 14 + desk + chrome;
  }
  function embedCharts(list){
    var card = $('sldCard'), want = dispParts(list);
    // Dispatch draws the panes picked for it, and alone its curtailment is named for what it is.
    if(window.EDCharts) EDCharts.parts(want);
    if(!want.disp) $('dispCard').querySelector('h2').textContent = CHART_NAME.curt;
    pickedCards(list).forEach(function(k){
      var c = $(CARD[k]);
      c.classList.remove('is-folded');
      c.classList.add('sld-embed-chart');
      card.appendChild(c);
    });
    card.classList.toggle('sld-with-charts', !!card.querySelector('.sld-embed-chart'));
    if(app.res) renderCharts();
  }
  SharedShare.view('sldStage', {
    choices: function(){ return chartChoices().map(function(k){ return { value: k, label: CHART_NAME[k] }; }); },
    save: function(picked){ return picked && picked.length ? { charts: picked } : undefined; },
    height: function(picked){ return pickedCards(picked).reduce(function(sum, k){ return sum + chartHeight(k, picked); }, 0); },
    load: function(v){ if(EMBED && v && Array.isArray(v.charts)) embedCharts(v.charts); },
    // In the embed viewer the ticked charts are panels under the diagram, their hour marker on its slider.
    panels: function(picked){
      return pickedCards(picked || []).map(function(k){ var c = $(CARD[k]) && $(CARD[k]).querySelector('canvas'); return c && c.id; }).filter(Boolean);
    }
  });
  $('copyBtn').addEventListener('click', function(){
    var btn = this, d = display();
    var animated = !!(shownResults() && d.animP);
    var png = function(){ return exporter().then(function(X){ return X.pngBlob(exportCtx()); }); };
    if(!animated){ SharedShare.copyImage(png, btn); return; }
    SharedShare.copyImage(png, btn, {
      gif: function(){ return exporter().then(function(X){ return X.gifBlob(exportCtx()); }); },
      onDone: function(kind){
        setSub(kind === 'gif' ? 'Copied the animated GIF.' : 'Copied a still PNG. Apps that paste rich text, such as email and documents, get the animated GIF. For a GIF file, use Download as GIF.');
        setTimeout(function(){ if(app.res) showResults(); }, 6000);
      }
    });
  });
  $('fitBtn').addEventListener('click', function(){ app.fit(); });
  $('zoomIn').addEventListener('click', function(){ app.zoomAt(1.25); });
  $('zoomOut').addEventListener('click', function(){ app.zoomAt(0.8); });

  // ⤢ lifts the diagram card out of the page to fill the window.
  var sldFull = false;
  function setSldFull(on){
    on = !!on;
    if(on === sldFull) return;
    sldFull = on;
    $('sldCard').classList.toggle('is-full', on);
    document.documentElement.classList.toggle('sld-full-open', on);
    var b = $('sldFull'), label = on ? 'Put the diagram back in the page' : 'Enlarge the diagram to fill the screen';
    b.setAttribute('aria-pressed', String(on));
    b.title = label; b.setAttribute('aria-label', label);
    if(!on) $('sldCard').scrollIntoView({ block: 'nearest' });
  }
  $('sldFull').addEventListener('click', function(){ setSldFull(!sldFull); });
  document.addEventListener('keydown', function(ev){
    if(ev.key !== 'Escape' || !sldFull || ev.defaultPrevented) return;
    var t = ev.target, tag = t && t.tagName;
    if(tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (t && t.isContentEditable)) return;
    if(app.sel.size || document.querySelector('.pal-btn.is-armed')) return;
    setSldFull(false);
  }, true);

  /* ── Mini cache, scenario files and Share links ── */
  var persist = null, restoredAtLoad = false;
  buildLabelMatrix();
  applyMotionDefault();
  syncDispatchForm();
  // The tool's first folder was educ-simulator. Its saved state is keyed on that
  // name (this cache, scenario files, the folded table), so the name stays.
  persist = Persist.init('educ-simulator', {
    extra: {
      save: function(){ return ED.compact(app.model); },
      // Something that is not a saved network at all leaves the one on screen.
      restore: function(d){ if(!d || typeof d !== 'object') return; app.model = ED.load(d); restoredAtLoad = !persist; }
    },
    // A scenario file or a Share link: the whole network is replaced and solved.
    // (The mini cache restores inside init, before persist exists; start-up below handles that.)
    onRestore: function(saved){ migrateHorizon(saved); if(persist) return afterRestore(); }
  });
  /* The horizon used to be one select, edHours, in hours from a Monday at 00:00.
     State saved then has no number, unit or start: it keeps its horizon, and a
     start on a Monday (29/12/2025) keeps every weekday where it was. */
  function migrateHorizon(saved){
    var f = saved && (saved.__fields || saved);
    if(!f || typeof f !== 'object') return;
    if(f['v:edSpan'] == null && f['v:edHours'] != null) setSpan(ED.solveOptions({ hours: f['v:edHours'] }).hours);
    if(f['v:edStart'] == null && f['v:edMode'] != null) $('edStart').value = '2025-12-29T00:00';
    syncDispatchForm();
  }
  function afterRestore(){
    stopPlay();
    app.sel = new Set();
    app.res = null; app.solvedKey = null;
    locPick = {}; lastLoc = {}; locJob = {}; locInfo = {};
    syncDispatchForm();
    ensureLoc();
    history = []; hIdx = -1;
    pushHistory();
    syncDispatchForm();
    motionChosen = true;
    app.view = null;
    render();
    app.fit();
    app.fitPending = true;
    renderInspector();
    Array.prototype.forEach.call(document.querySelectorAll('.quick-start-btn.active'), function(b){ b.classList.remove('active'); });
    return opened();
  }
  SharedScenario.mount('.quick-start-row', { tool: 'educ-simulator', persist: persist });

  /* ── AI links (SharedAgent): patch a Quick Start's parts, or send a whole network ──
     A chatbot's link starts from a Quick Start, then changes parts by their visible
     name (el.<name>.<param>=<value>) or replaces the network with json in the saved
     form. Both work on that saved form (ED.compact, which the mini cache carries as
     __extra) and read it back through ED.load, so a value meets exactly the bounds
     any saved network does. Names and units are the saved ones (PyPSA's), as in json.
     The options (mode, horizon, VoLL ...) are ordinary fields and need nothing here.
     run=0 is held by opened(), above. */
  if(window.SharedAgent) (function(){
    // What a link may change on each class: the saved name, how the banner says it and its unit
    // ($ stands for the currency symbol chosen). Draw-only values, the line type, the cost curve,
    // uploaded series and the hourly shapes of 24 numbers are left to json.
    var PARAM = {
      Bus:         { v_nom: ['nominal voltage', 'kV'] },
      Line:        { length: ['length', 'km'], num_parallel: ['parallel circuits', ''], r: ['resistance', 'ohm'], x: ['reactance', 'ohm'], s_nom: ['rating', 'MW'] },
      Transformer: { s_nom: ['rating', 'MVA'], x: ['reactance', 'p.u.'], r: ['resistance', 'p.u.'] },
      Generator:   { p_nom: ['rating', 'MW'], marginal_cost: ['marginal cost', '$/MWh'], committable: ['committable', ''], p_min_pu: ['minimum stable loading', 'p.u.'],
                     start_up_cost: ['start-up cost', '$'], shut_down_cost: ['shut-down cost', '$'], stand_by_cost: ['no-load cost', '$/h'],
                     min_up_time: ['minimum up time', 'h'], min_down_time: ['minimum down time', 'h'],
                     ramp_limit_up: ['ramp up limit', 'p.u./h'], ramp_limit_down: ['ramp down limit', 'p.u./h'], init: ['before the first hour', ''], prof: ['availability', ''],
                     // Based on location (LOC_KEY), solar and wind only: the place, then the farm's figures there.
                     location: ['location', ''], place: ['place name', ''], year: ['weather year', ''], tracking: ['tracking', ''], tilt: ['tilt', '°'], dcac: ['DC:AC ratio', ''],
                     hub: ['hub height', 'm'], cutin: ['cut-in wind', 'm/s'], rated: ['rated wind', 'm/s'], cutout: ['cut-out wind', 'm/s'] },
      Load:        { p_set: ['peak demand', 'MW'], prof: ['profile', ''] },
      StorageUnit: { p_nom: ['power rating', 'MW'], max_hours: ['hours at full power', 'h'], eff: ['round-trip efficiency', 'p.u.'],
                     soc0: ['starting charge', 'p.u.'], cyclic: ['end where it started', ''] },
      Link:        { p_nom: ['rating', 'MW'], efficiency: ['efficiency', 'p.u.'], both: ['direction', ''] }
    };
    var FLAG = { committable: ['no', 'yes'], init: ['off', 'running'], cyclic: ['no', 'yes'], both: ['one way', 'both ways'] };
    var LOC_KEY = { place: 'name', year: 'yr', tracking: 'trk', tilt: 'tilt', dcac: 'ilr', hub: 'hub', cutin: 'ci', rated: 'vr', cutout: 'co' };
    var LOC_ONLY = { tracking: 'pv', tilt: 'pv', dcac: 'pv', hub: 'wind', cutin: 'wind', rated: 'wind', cutout: 'wind' };
    var LOC_ALIAS = { dcacratio: 'dcac', ilr: 'dcac', hubheight: 'hub', weatheryear: 'year', track: 'tracking' };
    var TRACK = { '1ax': '1ax', single: '1ax', 'single-axis': '1ax', 'single axis': '1ax', tracker: '1ax', tracking: '1ax',
                  fix: 'fix', fixed: 'fix', 'fixed tilt': 'fix', 'fixed-tilt': 'fix', '2ax': '2ax', dual: '2ax', 'dual-axis': '2ax', 'dual axis': '2ax' };
    var has = function(o, k){ return Object.prototype.hasOwnProperty.call(o, k); };
    var norm = function(s){ return String(s == null ? '' : s).replace(/\s+/g, ' ').trim().toLowerCase(); };
    var squash = function(s){ return norm(s).replace(/[ _]/g, ''); };
    var short = function(n){ return String(+Number(n).toFixed(6)); };
    var sld = function(){ return $('sldCard'); };
    function replaceWith(extra, next){
      Object.keys(extra).forEach(function(k){ delete extra[k]; });
      Object.keys(next).forEach(function(k){ extra[k] = next[k]; });
    }
    function paramOf(c, p){
      var list = has(PARAM, c) ? PARAM[c] : {}, low = String(p).toLowerCase(), hit = null;
      if(has(list, p)) return p;
      Object.keys(list).forEach(function(k){ if(!hit && k.toLowerCase() === low) hit = k; });
      if(!hit && c === 'Generator'){
        var bare = low.replace(/[\s_-]+/g, '');
        hit = has(LOC_KEY, bare) || bare === 'location' ? bare : has(LOC_ALIAS, bare) ? LOC_ALIAS[bare] : null;
      }
      return hit;
    }
    // The elements called this: the name as written (any case), else with spaces and underscores ignored (Load B, LoadB).
    function find(list, name){
      var a = norm(name), z = squash(name), hits = [];
      [function(e){ return norm(ED.nameOf(e)) === a; }, function(e){ return squash(ED.nameOf(e)) === z; }].some(function(test){
        hits = list.filter(test);
        return hits.length > 0;
      });
      return hits;
    }
    // The shapes a link may name: flat, or a built-in one of the kind the element uses (the old ones only where it already has one).
    function shapesOf(e){
      var kind = e.c === 'Load' ? 'load' : 'gen';
      return Object.keys(ED.PROFILES).filter(function(k){ var p = ED.PROFILES[k]; return p.kind === kind && (!p.old || e.prof === k); });
    }

    // el.<name>.<param>=<value>: one value of one element.
    function patch(raw, extra, api, key){
      if(!Array.isArray(extra.el)) replaceWith(extra, ED.compact(app.model));
      var rest = key.slice(3), dot = rest.lastIndexOf('.');
      var name = rest.slice(0, Math.max(dot, 0)).trim(), pname = rest.slice(dot + 1).trim();
      if(dot < 1 || !name || !pname){ api.error(key + ': write it as el.<name>.<param>'); return false; }
      var net = ED.load(extra), hits = find(net.el, name);
      if(!hits.length){ api.error(key + ': no element is called "' + name + '"'); return false; }
      var fits = hits.filter(function(e){ return !!paramOf(e.c, pname); });
      if(!fits.length){
        api.error(key + ': ' + ED.nameOf(hits[0]) + ' is a ' + ED.WORD[hits[0].c].toLowerCase() + ' and takes ' + Object.keys(PARAM[hits[0].c]).join(', '));
        return false;
      }
      if(fits.length > 1){ api.error(key + ': ' + fits.length + ' elements are called "' + name + '"'); return false; }
      var e = fits[0], param = paramOf(e.c, pname), spec = ED.SPEC[e.c][param], text = String(raw).trim();
      var v, given, shown;
      if(param === 'location' || has(LOC_KEY, param)) return locPatch(net, e, param, text, raw, extra, api, key);
      if(param === 'prof'){
        var low = text.toLowerCase();
        v = /^(flat|none|)$/.test(low) ? '' : shapesOf(e).filter(function(k){ return k === text || k.toLowerCase() === low; })[0];
        if(v === undefined){ api.error(key + ': "' + text.slice(0, 40) + '" is not one of flat, ' + shapesOf(e).join(', ')); return false; }
        shown = v ? ED.PROFILES[v].label : 'flat';
      } else if(spec[0] === 'e'){
        v = /^(1|true|on|yes)$/i.test(text) ? 1 : /^(0|false|off|no)$/i.test(text) ? 0 : NaN;
        if(isNaN(v)){ api.error(key + ': "' + text.slice(0, 40) + '" is not 0 or 1'); return false; }
        shown = FLAG[param][v];
      } else {
        v = given = api.number(raw);
        if(!isFinite(v)){ api.error(key + ': "' + text.slice(0, 40) + '" is not a number'); return false; }
      }
      e[param] = v;
      // A shape the link names replaces whatever an edited or uploaded one held, a location's included.
      if(param === 'prof'){ e.pbase = ''; e.ts = null; e.loc = null; }
      var back = ED.load(ED.compact(net)), got = null;
      back.el.forEach(function(x){ if(x.id === e.id) got = x; });
      var used = got ? got[param] : v;
      if(given !== undefined && used !== given) api.clamp(key, given, used);
      replaceWith(extra, ED.compact(back));
      var unit = PARAM[e.c][param][1].replace(/^\$/, cur());
      return { label: ED.nameOf(e) + ': ' + PARAM[e.c][param][0], value: shown !== undefined ? shown : short(used) + (unit ? ' ' + unit : ''), el: sld() };
    }

    /* el.<name>.location=<lat>,<lon>, then its place name, weather year and
       farm: a solar or wind unit Based on location. Its hours are fetched
       from NASA POWER once the link has opened. */
    function locPatch(net, e, param, text, raw, extra, api, key){
      // A link hands the value over as written: a place name may still be percent-encoded.
      text = String(raw == null ? '' : raw).replace(/\+/g, ' ');
      try { text = decodeURIComponent(text); } catch(err){ /* left as written */ }
      text = text.replace(/[\u0000-\u001f]/g, ' ').trim();
      var kind = ED.genType(e), nm = ED.nameOf(e), given, shown;
      var done = function(){
        var back = ED.load(ED.compact(net));
        replaceWith(extra, ED.compact(back));
        return { label: nm + ': ' + PARAM.Generator[param][0], value: shown, el: sld() };
      };
      if(kind !== 'pv' && kind !== 'wind'){ api.error(key + ': ' + nm + ' is not a solar or wind unit, so it has no location'); return false; }
      if(has(LOC_ONLY, param) && LOC_ONLY[param] !== kind){
        api.error(key + ': ' + nm + ' is ' + (kind === 'pv' ? 'solar and takes tracking, tilt and dcac' : 'wind and takes hub, cutin, rated and cutout') + ' with its location');
        return false;
      }
      if(param === 'location'){
        if(/^(none|shape|off|no)$/i.test(text)){ e.loc = null; e.ts = null; shown = 'none, its shape'; return done(); }
        var c = REW.parseCoord(text.replace(/[()\[\]]/g, ''));
        if(!c){ api.error(key + ': "' + text.slice(0, 40) + '" is not a latitude and longitude such as -31.48,118.28, or none'); return false; }
        var old = e.loc ? REW.read(e.loc, kind) : null, at = {};
        if(old) Object.keys(old).forEach(function(k){ at[k] = old[k]; }); else at.yr = REW.lastYear();
        at.lat = c[0]; at.lon = c[1]; at.name = ''; at.tz = ''; at.zone = '';
        e.loc = REW.compact(REW.read(at, kind), kind); e.ts = null;
        shown = REW.coordText(c[0], c[1]);
        return done();
      }
      if(!e.loc){ api.error(key + ': ' + nm + ' is not Based on location; give el.' + nm + '.location=<lat>,<lon> before it'); return false; }
      var loc = REW.read(e.loc, kind), k = LOC_KEY[param];
      if(param === 'place'){ loc.name = text; shown = text.slice(0, 80) || 'its coordinates'; }
      else if(param === 'tracking'){
        var t = TRACK[norm(text)];
        if(!t){ api.error(key + ': "' + text.slice(0, 40) + '" is not fixed, single or dual'); return false; }
        loc.trk = t; shown = TRACK_WORD[t];
      } else if(param === 'tilt' && /^(|latitude|auto|blank)$/i.test(text)){ loc.tilt = ''; shown = 'the latitude’s'; }
      else {
        given = api.number(raw);
        if(!isFinite(given)){ api.error(key + ': "' + text.slice(0, 40) + '" is not a number'); return false; }
        loc[k] = given;
      }
      var next = REW.read(loc, kind);
      if(given !== undefined){
        if(next[k] !== given) api.clamp(key, given, next[k]);
        var u = PARAM.Generator[param][1];
        shown = short(next[k]) + (u ? (u === '°' ? '' : ' ') + u : '');
      }
      e.loc = REW.compact(next, kind); e.ts = null;
      return done();
    }

    // Buses written without coordinates are laid out in rows by their distance from the first bus.
    function placeBuses(list){
      var els = list.filter(function(e){ return e && typeof e === 'object'; });
      var buses = els.filter(function(e){ return e.c === 'Bus'; });
      if(!buses.some(function(b){ return !Array.isArray(b.at); })) return;
      var byId = {}, nbr = {}, deg = {}, level = {}, rows = [];
      buses.forEach(function(b){ byId[+b.id] = b; });
      var count = function(id){ deg[id] = (deg[id] || 0) + 1; };
      els.forEach(function(e){
        if(ED.BRANCH[e.c]){
          var a = +e.bus0, b = +e.bus1;
          (nbr[a] = nbr[a] || []).push(b); (nbr[b] = nbr[b] || []).push(a); count(a); count(b);
        } else if(ED.DEVICE[e.c]) count(+e.bus);
      });
      var width = function(id){ return Math.min(30, Math.max(8, 4 + 3 * (deg[id] || 0))); };
      buses.forEach(function(b){
        var id = +b.id;
        if(level[id] !== undefined) return;
        var queue = [id], base = rows.length;
        level[id] = base;
        for(var i = 0; i < queue.length; i++){
          var at = level[queue[i]];
          (rows[at] = rows[at] || []).push(queue[i]);
          (nbr[queue[i]] || []).forEach(function(n){ if(has(byId, n) && level[n] === undefined){ level[n] = at + 1; queue.push(n); } });
        }
      });
      var span = rows.map(function(r){ return r.reduce(function(a, id){ return a + width(id) + 8; }, -8); });
      var widest = Math.max.apply(null, span);
      rows.forEach(function(r, y){
        var x = 10 + (widest - span[y]) / 2;
        r.forEach(function(id){
          if(!Array.isArray(byId[id].at)) byId[id].at = [Math.round(x + width(id) / 2), 14 + y * 26, width(id)];
          x += width(id) + 8;
        });
      });
    }

    // json: the whole network, in the saved form (ED.compact). Anything ED.load cannot use is left out and said.
    function whole(obj, extra, api){
      if(!obj || typeof obj !== 'object' || !Array.isArray(obj.el)){ api.error('json: send the network as {"v":2,"el":[...]}, in the form this tool saves it'); return false; }
      // A network written now is read as the current version (a unit's minimum holds whenever it is on).
      var raw = { v: obj.v == null ? ED.VERSION : obj.v, name: obj.name, next: obj.next, el: obj.el.slice(0, 5000) };
      placeBuses(raw.el);
      var net = ED.load(raw);
      if(!net.el.some(function(e){ return e.c === 'Bus'; })){ api.error('json: the network has no bus, so it was not used'); return false; }
      var left = raw.el.length - net.el.length;
      if(left > 0) api.error('json: ' + left + ' element' + (left === 1 ? '' : 's') + ' left out (not a known class, or a line, transformer or link missing a bus at one end)');
      var said = 0;
      raw.el.forEach(function(r){
        if(!r || typeof r !== 'object' || !has(ED.SPEC, r.c)) return;
        Object.keys(ED.SPEC[r.c]).forEach(function(k){
          var sp = ED.SPEC[r.c][k], n = has(r, k) ? ED.num(r[k]) : NaN;
          if((sp[0] !== 'n' && sp[0] !== 'i') || isNaN(n) || (n >= sp[1] && n <= sp[2]) || said >= 10) return;
          said++;
          api.clamp('json', (r.name || ED.WORD[r.c] + ' ' + r.id) + ' ' + k + ' ' + short(n), short(Math.min(sp[2], Math.max(sp[1], n))));
        });
      });
      replaceWith(extra, ED.compact(net));
      var n = function(f){ return net.el.filter(f).length; }, pl = function(k, one, many){ return k + ' ' + (k === 1 ? one : many); };
      return { label: 'Whole network', el: sld(),
               value: (net.name ? net.name + ': ' : '') + pl(n(function(e){ return e.c === 'Bus'; }), 'bus', 'buses') + ', ' +
                      pl(n(function(e){ return ED.BRANCH[e.c]; }), 'branch', 'branches') + ', ' + pl(n(function(e){ return ED.DEVICE[e.c]; }), 'device', 'devices') };
    }

    function describe(key){
      if(key === 'json') return { label: 'Whole network', el: sld() };
      var rest = key.slice(3), dot = rest.lastIndexOf('.');
      if(key.indexOf('el.') !== 0 || dot < 1) return null;
      var p = rest.slice(dot + 1), label = p;
      Object.keys(PARAM).forEach(function(c){ var k = paramOf(c, p); if(k && label === p) label = PARAM[c][k][0]; });
      return { label: rest.slice(0, dot) + ': ' + label, el: sld() };
    }

    SharedAgent.register({
      tool: 'educ-simulator',
      family: { 'el.': patch },
      json: whole,
      describe: describe,
      // The horizon box takes hours (up to 720) or days (up to 30), and its limit follows the unit
      // on the page. A link may name both at once, so the loader reads the wider limit; patch() below
      // says when days run past 30, and the form goes back to the unit's own limit.
      ready: function(){ $('edSpan').max = String(ED.MAX_HOURS); },
      // Pressing a Quick Start puts the box's limit back, so it is widened again after the press.
      preset: function(key){
        var btns = document.querySelectorAll('.quick-start-btn[data-preset]'), low = String(key).toLowerCase(), hit = null;
        Array.prototype.forEach.call(btns, function(b){ if(!hit && b.getAttribute('data-preset').toLowerCase() === low) hit = b; });
        if(!hit || hit.disabled) return false;
        hit.click();
        $('edSpan').max = String(ED.MAX_HOURS);
        return (hit.textContent || '').replace(/\s+/g, ' ').trim() || key;
      },
      patch: function(extra, api){
        if(api.applied('edSpan') || api.applied('edSpanUnit')){
          var n = api.num('edSpan'), cap = SPAN_MAX[api.field('edSpanUnit') === 'h' ? 'h' : 'd'];
          if(isFinite(n) && n > cap) api.clamp('edSpan', n, cap);
        }
        syncDispatchForm();
      }
    });
  })();

  /* ── Start: draw at once, solve as soon as the engine is in ── */
  if(restoredAtLoad) motionChosen = true;
  else if(!EMBED){
    // A first visit opens on the default Quick Start, solved the way it is meant to be.
    var p0 = ED.PRESETS[ED.PRESET_DEFAULT];
    $('edMode').value = p0.opts.mode; setSpan(p0.opts.hours);
    $('edHour').max = String(p0.opts.hours - 1); $('edHour').value = String(p0.hour);
  }
  syncDispatchForm();
  ensureLoc();
  pushHistory();
  syncHourRange();
  render();
  app.fit();
  app.fitPending = true;
  renderInspector();
  writeHover(null);
  showResults();
  try { performance.mark('ed-first-render'); } catch(e){}
  if(ED.Editor) ED.Editor(app);
  // An embed solves the scenario its link carries, once SharedShare has loaded it.
  if(!EMBED) opened();
  else loadTypes();

  // The guided tour (tour.js) points at the results, so a network that changed
  // since its last run is solved first. It never edits the diagram.
  window.__ED_TOUR = { ensureResults: function(){ if(!running && isStale()) return run(); } };
  window.__ed = { app: app, ED: ED, run: run, applyPreset: applyPreset, display: display, solveOptions: solveOptions, setHour: setHour, solveKey: solveKey };
})();
