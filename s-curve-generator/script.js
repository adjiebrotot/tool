/* S-Curve Generator: the S-curve view.

   The page is the shared project workspace (../project-kit/workspace.js):
   the project card, the toolbar and the Table of the Gantt Chart Maker and
   the Project Schedule Network Diagram Maker, on the same project. This file
   adds the S-curve to it (window.PS_PAGE, which the workspace reads when it
   starts) and the answer under it.

   The curve is earned value over time (sc-engine.js, SCurve.build, from the
   schedule the workspace has worked out): planned value, earned value and
   actual cost to the status date, then the forecast to completion. Its own
   fields (Measure, Unit) are form fields, saved by id in the workspace's
   mini cache (Persist, namespace s-curve-generator); the project is saved
   beside them, as on the other two pages. The status date, the calendar and
   Weight by are the project's own, in the project card and the toolbar.   */
(function () {
  'use strict';
  var SC = window.SCurve, PS = window.PSched;
  var $ = function (id) { return document.getElementById(id); };
  var R = null, chart = null, app = null;
  var TOOL = 's-curve-generator';
  // The page's state as a scenario file and a Share link hold it.
  function isSaved(o) { return !!o && o.tool === TOOL && !!o.state && typeof o.state === 'object'; }

  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  // A colour token as the chart sees it: the Style picker's firm (project-kit/draw.js), else the page's.
  function cssVar(n) { return window.PSDraw && PSDraw.styleVar ? PSDraw.styleVar(n) : getComputedStyle(document.body).getPropertyValue(n).trim(); }
  function sans() { return window.PSDraw && PSDraw.sans ? PSDraw.sans() : '"DM Sans", sans-serif'; }

  /* ── The curve's fields ── */
  function val(id) { var el = $(id); return el ? el.value : ''; }
  // Cost, % complete, or Both (cost, with each amount also read as a share of the budget). The
  // handles (vtype: nominal, weighted) are the field's from before; both was added beside them.
  function measureAsked() { return val('vtype') === 'weighted' ? 'pct' : 'cost'; }
  // Both, and a budget to read the amounts against (with nothing costed the curve is % complete alone).
  function dual() { return val('vtype') === 'both' && !!R && R.measure === 'cost' && R.total > 0; }
  function pctOf(v) { return v / R.total * 100; }
  function scale() { var s = val('scaleSel'); return s === 'day' || s === 'month' ? s : 'week'; }
  function name() { return app ? app.project().name || '' : ''; }
  // The money the curve is drawn in is the project's own currency (the project card), written by the
  // one rule the other tools use (PS.moneyWrap). sym is what a heading says: the symbol, or nothing.
  function money() { var c = app ? PS.curText(app.project().cur) : ''; return { sym: c, pct: false }; }
  // The unit the curve is drawn in.
  function unit() { return R && R.measure === 'pct' ? { sym: '%', pct: true } : money(); }

  /* ── Numbers on the page ── */
  function nf(v, dp) { return Number(v).toLocaleString('en-US', { minimumFractionDigits: dp, maximumFractionDigits: dp }); }
  function dpOf(v) { var a = Math.abs(v); return a >= 100 || Math.abs(a - Math.round(a)) < 1e-9 ? 0 : 2; }
  function fmtV(v, u) {
    u = u || unit();
    if (v == null || !isFinite(v)) return '–';
    if (u.pct) return nf(v, 1) + '%';
    var neg = v < -1e-9 ? '−' : '', a = Math.abs(v);
    return PS.moneyWrap(nf(a, dpOf(a)), u.sym, !!neg);
  }
  function fmtVar(v, u) {
    u = u || unit();
    if (v == null || !isFinite(v)) return '–';
    var sign = v > 1e-9 ? '+' : v < -1e-9 ? '−' : '';
    if (u.pct) return sign + nf(Math.abs(v), 1) + ' pts';
    return sign + fmtV(Math.abs(v), u);
  }
  function compact(v, u) {
    u = u || unit();
    if (u.pct) return nf(v, 0) + '%';
    var a = Math.abs(v), s = a >= 1e9 ? nf(a / 1e9, a >= 1e10 ? 0 : 1) + 'b' : a >= 1e6 ? nf(a / 1e6, a >= 1e7 ? 0 : 1) + 'm' : a >= 1e4 ? nf(a / 1e3, 0) + 'k' : nf(a, a >= 100 ? 0 : 1);
    s = s.replace(/\.0(?=[kmb]?$)/, '');
    return PS.moneyWrap(s, u.sym, v < 0);
  }
  // A percent of the budget, with its decimals while it is small.
  function fmtPct(v) {
    if (v == null || !isFinite(v)) return '–';
    var a = Math.abs(v);
    return (v < -1e-9 ? '−' : '') + nf(a, a > 0 && a < 0.95 ? 2 : 1) + '%';
  }
  // An amount and its share of the budget, for one line of text (Both).
  function fmtDual(v, u) { return v == null || !isFinite(v) ? '–' : fmtV(v, u) + ' (' + fmtPct(pctOf(v)) + ')'; }
  function days(n) { n = Math.abs(n); return n + (n === 1 ? ' day' : ' days'); }
  // The last day shown on the plan, or the forecast (u), as the Gantt and Network say it (project-kit, lastDay):
  // a plan that ends on a milestone no task leads into finishes on that milestone's own day.
  function lastDay(S, u) {
    var t = (u ? S.upd.finish : S.finish) - 1;
    S.acts.forEach(function (k) { var x = S.rows[k], o = u ? x.u : x; if (o && o.es != null) t = Math.max(t, PS.finishShown(Object.assign({ D: x.D }, o))); });
    return t;
  }
  function wdays(n) { var S = app && app.schedule(); return days(n).replace('day', S && S.cal.biz ? 'working day' : 'day'); }

  /* ══ The answer: the cards ═══════════════════════════════════════════════ */
  function setKpi(id, value, sub, cls) {
    $(id).textContent = value;
    $(id + 'Sub').innerHTML = sub || '';
    var card = $(id).closest('.metric');
    card.classList.remove('is-bad', 'is-good');
    if (cls) card.classList.add(cls);
  }
  function renderKpis() {
    var S = app.schedule(), u = unit(), t = R.toDate, m = money(), cost = R.hasCost, tol = u.pct ? 0.05 : Math.max(1e-9, R.total * 0.0005);
    var has = S.acts.length > 0 && R.total > 0, act = has && S.anyActual;
    setKpi('mPv', has ? fmtV(t.pv, u) : '–', has ? (u.pct ? 'planned by ' + PS.fmt(S.status) : nf(R.pctPlan, 1) + '% of the budget, by ' + PS.fmt(S.status)) : '');
    setKpi('mEv', has ? fmtV(t.ev, u) : '–', has ? (u.pct ? 'complete (' + fmtVar(t.ev - t.pv, u) + ' against plan)' : nf(R.pctDone, 1) + '% complete, ' + fmtVar(t.ev - t.pv, u) + ' against plan') : '',
      act && t.ev < t.pv - tol ? 'is-bad' : '');
    // Money: AC, ETC and EAC are costs, whatever the curve is drawn in.
    var E = S.evm;
    if (cost) {
      var M = m;
      setKpi('mAc', act ? fmtV(E.ac, M) : fmtV(0, M), act ? (Math.abs(E.ac - E.ev) < 0.5 ? 'as much as the value earned' : fmtV(Math.abs(E.ac - E.ev), M) + (E.ac > E.ev ? ' more' : ' less') + ' than the value earned') : 'nothing spent yet',
        act && E.ac > E.ev + 0.5 ? 'is-bad' : '');
      var ofBac = function (v) { return dual() && E.bac > 0 ? nf(v / E.bac * 100, 1) + '% of the budget, ' : ''; };
      if (dual() && act) $('mAcSub').innerHTML = esc(ofBac(E.ac)) + $('mAcSub').innerHTML;
      setKpi('mEtc', fmtV(E.etc, M), ofBac(E.etc) + (E.etcBy === 'budget' || E.fallback ? 'at the budget rate' : 'at ' + (E.etcBy === 'cpi' ? 'CPI ' : 'CPI × SPI ') + E.div.toFixed(2)));
      var over = E.eac - E.bac;
      setKpi('mEac', fmtV(E.eac, M), 'against a budget (BAC) of ' + fmtV(E.bac, M) + (Math.abs(over) >= 0.5 ? ': ' + fmtVar(over, M) : ''), over >= 0.5 ? 'is-bad' : '');
    } else {
      setKpi('mAc', '–', 'Needs costs in the Resources');
      setKpi('mEtc', has ? fmtV(t.etc, u) : '–', '');
      setKpi('mEac', '–', 'Needs costs in the Resources');
    }
    if (has) {
      var fv = S.upd.vari;
      setKpi('mFore', PS.fmt(lastDay(S, true)), fv === 0 ? 'as planned' : wdays(fv) + (fv > 0 ? ' later' : ' earlier') + ' than the plan\'s ' + PS.fmt(lastDay(S)), fv > 0 ? 'is-bad' : '');
    } else setKpi('mFore', '–', '');
  }
  function renderChecks() {
    // Only what needs mending is a check; what merely explains the chart sits under them as a plain note.
    var list = R.notes.filter(function (n) { return n.level !== 'info'; });
    var info = R.notes.filter(function (n) { return n.level === 'info'; });
    var S = app.schedule();
    var nt = $('scurveNote');
    nt.hidden = !info.length;
    nt.textContent = info.map(function (n) { return n.msg; }).join(' ');
    if (S.counts.flagged) list.push({ level: 'warn', msg: S.counts.flagged + ' task' + (S.counts.flagged === 1 ? ' needs' : 's need') + ' a look: see the flags on the Table\'s Actuals side.' });
    $('scChecks').hidden = !list.length;
    // The Checks' own pills: Fix for what needs mending, Note for the rest.
    $('scCheckList').innerHTML = list.map(function (p) { var bad = p.level === 'error'; return '<li><span class="ck-kind ' + (bad ? 'ck-err' : 'ck-warn') + '">' + (bad ? 'Fix' : 'Note') + '</span><span>' + esc(p.msg) + '</span></li>'; }).join('');
  }
  function th(text, unitText, cls, tip) {
    return '<th class="' + (cls || '') + '" scope="col">' + (tip ? '<span class="tip-wrap">' + text + ' <span class="tip-icon" data-tip="' + esc(tip) + '">?</span></span>' : text) +
      (unitText ? ' <span class="th-unit">' + esc(unitText) + '</span>' : '') + '</th>';
  }
  function cols() {
    var c = [
      { k: 'pv', h: 'Planned', tip: 'PV in the period: the plan\'s cost of the work scheduled in it.' },
      { k: 'ev', h: 'Earned', tip: 'EV in the period: the budget of the work done in it.' }
    ];
    if (R.measure === 'cost') c.push({ k: 'ac', h: 'Actual cost', tip: 'AC in the period: what the work done in it cost.' });
    c.push({ k: 'cumPv', h: 'PV to date', tip: 'PV added up to the end of the period.' });
    c.push({ k: 'cumEv', h: 'EV to date', tip: 'EV added up to the end of the period (to the status date in its period).' });
    if (R.measure === 'cost') c.push({ k: 'cumAc', h: 'AC to date', tip: 'AC added up to the end of the period (to the status date in its period).' });
    c.push({ k: 'cumFc', h: 'Forecast', tip: R.measure === 'cost' ? 'After the status date: actual cost to date plus the cost of the work left (the ETC), cumulative, at the end of the period. It ends at the EAC.' : 'After the status date: the work done plus the work left as the updated schedule runs it, cumulative, at the end of the period. It ends at 100%.' });
    // Every cell carries its own symbol or %, so the header needs no unit line.
    return c;
  }
  function renderTable() {
    var u = unit(), C = cols(), two = dual();
    // Both: each cell is the amount over its share of the budget, so a column reads either way down.
    var unitLine = two ? (u.sym || 'cost') + ' and % of BAC' : '';
    $('resultTable').classList.toggle('is-dual', two);
    $('resultHead').innerHTML = '<tr>' + th('Period', '', 'r-per') + C.map(function (c) { return th(c.h, unitLine, 'r-num', c.tip); }).join('') + '</tr>';
    function cell(v) {
      if (v == null) return '<span class="r-none">–</span>';
      if (!two) return fmtV(v, u);
      return '<span class="r-amt">' + fmtV(v, u) + '</span><span class="r-pct">' + fmtPct(pctOf(v)) + '</span>';
    }
    $('resultBody').innerHTML = R.periods.length ? R.periods.map(function (r) {
      var st = r.isStatus ? ' class="is-status"' : '';
      return '<tr' + st + '><td class="r-per">' + esc(r.label) + (r.isStatus ? ' <span class="r-tag">status date</span>' : '') + '</td>' +
        C.map(function (c) { return '<td class="r-num">' + cell(r[c.k]) + '</td>'; }).join('') + '</tr>';
    }).join('') : '<tr><td class="r-empty" colspan="' + (C.length + 1) + '">The table fills in once the plan has a task.</td></tr>';
  }
  function renderAssumptions() {
    var el = $('assumptions'), S = app.schedule(), items = [];
    if (!S.acts.length) { el.innerHTML = '<li>Enter a plan to see what the curve rests on.</li>'; return; }
    items.push(R.measure === 'cost'
      ? '<strong>The budget is ' + fmtV(R.toDate.bac, unit()) + '</strong>, the BAC: each task\'s cost, added up.'
      : '<strong>Percent complete weighs each task by its ' + (S.weightBy === 'cost' ? 'cost' : 'duration') + '</strong>, as the project\'s Weight by says' + (S.weightAsked === 'cost' && S.weightBy !== 'cost' ? ' (nothing has a cost, so by duration)' : '') + '.');
    items.push('<strong>Planned value is spread evenly over each task\'s planned ' + (S.cal.biz ? 'working days' : 'days') + '</strong>.');
    items.push('<strong>Earned value is a task\'s ' + (R.measure === 'cost' ? 'budget' : 'weight') + ' × its % complete</strong>, spread evenly from its Actual start to its Actual finish, or to the status date while it runs.');
    if (R.measure === 'cost') items.push('<strong>Actual cost comes from the Actual resources</strong>: a blank one is taken as planned.');
    var E = S.evm, by = !E || E.fallback ? 'budget' : E.etcBy;
    items.push(R.measure === 'cost'
      ? '<strong>The forecast costs the work left ' + (by === 'cpi' ? 'at the cost efficiency so far' : by === 'budget' ? 'at the budget rate' : 'at CPI × SPI, so falling behind schedule adds to it') + '</strong> (ETC = ' +
        (by === 'cpi' ? '(BAC − EV) ÷ CPI' : by === 'budget' ? 'BAC − EV' : '(BAC − EV) ÷ (CPI × SPI)') + ') and spreads it over the dates the updated schedule gives it.'
      : '<strong>The forecast spreads the work left over the dates the updated schedule gives it</strong>, up to 100%.');
    if (dual()) items.push('<strong>Each percent is a share of the budget</strong>: the amount beside it divided by the BAC, so the two axes and the two figures in a cell say the same thing' +
      (S.weightBy === 'cost' ? '.' : '. With Weight by on duration, that is not the % complete that Measure % complete draws.'));
    items.push('<strong>Everything is counted to the end of the status date, ' + PS.fmt(S.status) + '</strong>' + (S.statusToday ? ' (today)' : '') + '.');
    el.innerHTML = items.map(function (t) { return '<li>' + t + '</li>'; }).join('');
  }

  /* ══ The chart ════════════════════════════════════════════════════════ */
  function chartTitle() { var n = name().trim(); return n ? 'S-curve: ' + n : 'S-curve: earned value'; }
  function tickText(d) {
    var t = PS.ymd(d), M = PS.MONTHS[t.m - 1];
    if (R.period === 'month') return M + ' ' + String(t.y).slice(2);
    return t.d + ' ' + M;
  }
  function pointTitle(p) {
    if (p.kind === 'status') return p.label;
    if (p.kind === 'start') return 'Start, ' + PS.fmt(p.x);
    return R.period === 'day' ? p.label : p.label + ', to ' + PS.fmt(p.x - 1);
  }
  // The status date, a dashed line with its day on it, and the budget across.
  var markers = {
    id: 'scMarkers',
    afterDatasetsDraw: function (ch) {
      if (!R) return;
      var a = ch.chartArea, x = ch.scales.x, y = ch.scales.y, ctx = ch.ctx;
      ctx.save();
      if (R.measure === 'cost' && R.total > 0 && shows('scBac')) {
        var by = y.getPixelForValue(R.total);
        if (by >= a.top - 1 && by <= a.bottom) {
          ctx.strokeStyle = cssVar('--muted'); ctx.globalAlpha = 0.7; ctx.lineWidth = 1; ctx.setLineDash([2, 3]);
          ctx.beginPath(); ctx.moveTo(a.left, by); ctx.lineTo(a.right, by); ctx.stroke();
          ctx.setLineDash([]); ctx.globalAlpha = 1;
          ctx.fillStyle = cssVar('--muted'); ctx.font = '600 10.5px ' + sans(); ctx.textAlign = 'left'; ctx.textBaseline = 'bottom';
          ctx.fillText('BAC ' + compact(R.total, unit()) + (dual() ? ' = 100%' : ''), a.left + 6, by - 3);
        }
      }
      if (R.statusIn && shows('scStatus')) {
        var sx = x.getPixelForValue(R.dd);
        if (sx >= a.left - 1 && sx <= a.right + 1) {
          var acc = cssVar('--accent');
          ctx.strokeStyle = acc; ctx.lineWidth = 1.5; ctx.setLineDash([5, 4]);
          ctx.beginPath(); ctx.moveTo(sx, a.top); ctx.lineTo(sx, a.bottom); ctx.stroke();
          ctx.setLineDash([]);
          // The tag sits in the band kept clear over the plot (layout.padding.top), not on the lines.
          var txt = 'Status ' + PS.fmt(R.status, true);
          ctx.font = '600 10.5px ' + sans();
          var w = ctx.measureText(txt).width + 12, h = 17, ty = Math.max(0, a.top - h - 5), px = Math.max(a.left, Math.min(a.right - w, sx - w / 2));
          ctx.fillStyle = acc;
          if (ctx.roundRect) { ctx.beginPath(); ctx.roundRect(px, ty, w, h, 8); ctx.fill(); } else ctx.fillRect(px, ty, w, h);
          ctx.beginPath(); ctx.moveTo(sx, ty + h); ctx.lineTo(sx, a.top); ctx.strokeStyle = acc; ctx.lineWidth = 1.5; ctx.stroke();
          ctx.fillStyle = cssVar('--text-inv') || '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText(txt, px + w / 2, ty + h / 2 + 0.5);
        }
      }
      ctx.restore();
    }
  };
  // The top of a money axis: the highest point of any line (and the BAC), up to a round step.
  function niceTop(pts) {
    var m = R.total;
    pts.forEach(function (p) { ['pv', 'ev', 'ac', 'fc'].forEach(function (key) { if (p[key] != null && p[key] > m) m = p[key]; }); });
    if (!(m > 0)) return 1;
    var raw = m / 5, mag = Math.pow(10, Math.floor(Math.log10(raw))), f = raw / mag;
    var step = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * mag;
    return Math.ceil(m / step - 1e-9) * step;
  }
  // Display: a box left out of the page (or state saved before it existed) shows its part, as the chart always did.
  function shows(id) { var el = document.getElementById(id); return el ? el.checked : true; }
  function drawChart() {
    $('chartTitle').textContent = chartTitle();
    $('metrics').hidden = !shows('scKpi');
    $('resultCard').hidden = !shows('scTable');
    if (typeof Chart === 'undefined') { $('hoverBox').textContent = 'The chart library could not be loaded, so the chart is unavailable. The table below is still correct.'; return; }
    var u = unit(), pts = R.points, cost = R.measure === 'cost', two = dual();
    var fv = two ? fmtDual : fmtV;
    var grid = cssVar('--chart-grid'), muted = cssVar('--chart-text'), text = cssVar('--text');
    var cPv = cssVar('--line-a'), cEv = cssVar('--gold'), cAc = cssVar('--line-c'); // blue, gold, teal: the design system's series order, apart for colour-blind readers (AC in red sat too near EV's gold)
    var few = pts.length <= 60;
    function line(label, key, color, extra) {
      var d = { label: label, data: pts.map(function (p) { return { x: p.x, y: p[key] }; }), borderColor: color, backgroundColor: color, borderWidth: 2.6,
        pointRadius: few ? 2.5 : 0, pointHoverRadius: 5, tension: 0, spanGaps: false, yAxisID: 'y', clip: 6 };
      Object.keys(extra || {}).forEach(function (k) { d[k] = extra[k]; });
      return d;
    }
    var ds = [line('Planned value (PV)', 'pv', cPv, { order: 3, group: 'Plan' })];
    if (shows('scActual')) {
      ds.push(line('Earned value (EV)', 'ev', cEv, { order: 1, group: 'Actuals' }));
      if (cost) ds.push(line('Actual cost (AC)', 'ac', cAc, { order: 2, group: 'Actuals' }));
    }
    if (shows('scFc')) ds.push(line(cost ? 'Forecast (to EAC)' : 'Forecast', 'fc', cost ? cAc : cEv, { borderDash: [6, 4], borderWidth: 2.2, order: 4, group: 'Outlook' }));
    var xs = pts.map(function (p) { return p.x; }), x0 = xs[0], x1 = xs[xs.length - 1];
    var bounds = R.periods.map(function (r) { return r.from; }).concat([x1]);
    var options = {
      responsive: true, maintainAspectRatio: false, animation: { duration: 250 },
      interaction: { mode: 'index', intersect: false },
      layout: { padding: { top: R.statusIn && shows('scStatus') ? 24 : 4 } },
      plugins: {
        legend: { display: false },
        tooltip: SharedChartTip.options({
          backgroundColor: cssVar('--panel'), titleColor: text, bodyColor: muted, borderColor: grid, borderWidth: 1, padding: 10,
          filter: function (it) { return it.parsed.y != null && !isNaN(it.parsed.y); },
          callbacks: {
            title: function (items) { return items.length ? pointTitle(pts[items[0].dataIndex]) : ''; },
            label: function (ctx) { return '  ' + ctx.dataset.label + ': ' + fv(ctx.parsed.y, u); },
            afterBody: function (items) {
              if (!items.length) return;
              var p = pts[items[0].dataIndex], bits = [pointTitle(p), 'PV ' + fv(p.pv, u)];
              if (p.ev != null) bits.push('EV ' + fv(p.ev, u));
              if (p.ac != null) bits.push('AC ' + fv(p.ac, u));
              if (p.fc != null && p.kind !== 'status') bits.push('Forecast ' + fv(p.fc, u));
              $('hoverBox').textContent = bits.join('  |  ');
              return [];
            }
          }
        }),
        zoom: SharedZoom.options(x1 > x0 ? { min: x0, max: x1, points: pts.length } : {}),
        // Percent runs 0 to 100 whatever the window; money is fitted to it.
        sharedYFit: cost ? { auto: { axes: ['y'], includeZero: true } } : { auto: { axes: ['y'], fixed: ['y'] } }
      },
      scales: {
        x: { type: 'linear', bounds: 'data', min: x0, max: x1, grid: { color: grid },
          title: { display: true, text: { day: 'Day', week: 'Week', month: 'Month' }[R.period], color: muted, font: { size: 11 } },
          afterBuildTicks: function (sc) {
            var inView = bounds.filter(function (b) { return b >= sc.min - 1e-6 && b <= sc.max + 1e-6; });
            var step = Math.max(1, Math.ceil(inView.length / 12));
            sc.ticks = inView.filter(function (b, i) { return i % step === 0; }).map(function (b) { return { value: b }; });
          },
          ticks: { color: muted, font: { size: 11 }, maxRotation: 0, autoSkip: false, callback: function (v) { return tickText(v); } } },
        y: { position: 'left', title: { display: true, text: cost ? 'Cumulative (' + (u.sym || 'cost') + ')' : 'Cumulative (% complete)', color: muted, font: { size: 11 } },
          ticks: { color: muted, font: { size: 11 }, callback: function (v) { return compact(v, u); } }, grid: { color: grid } }
      }
    };
    if (!cost) { options.scales.y.min = 0; options.scales.y.max = 100; options.scales.y.ticks.stepSize = 20; }
    /* Both: a second axis on the right, the left one's money read as a share of the budget. Both
       open on the same round top and stay there through a zoom, as % complete's 0 to 100 does, so
       they are in step wherever the reader looks; written into the options, an embed (which keeps
       no callbacks) draws them in step too. */
    if (two) {
      var k = 100 / R.total, top = niceTop(pts);
      options.scales.y.min = 0; options.scales.y.max = top;
      options.plugins.sharedYFit = { auto: { axes: ['y', 'y2'], fixed: ['y', 'y2'] } };
      options.scales.y2 = { position: 'right', bounds: 'data', min: 0, max: top * k,
        title: { display: true, text: 'Cumulative (% of BAC)', color: muted, font: { size: 11 } },
        grid: { drawOnChartArea: false, color: grid },
        // Round percents only (includeBounds): the axis's own top, 118% say, is left unmarked.
        ticks: { color: muted, font: { size: 11 }, includeBounds: false, callback: function (v) { return nf(v, Math.abs(v - Math.round(v)) > 1e-6 ? 1 : 0) + '%'; } } };
    }
    // Zoom is bounded by the data, and opens on all of it.
    delete options.scales.x.min; delete options.scales.x.max;
    if (chart) chart.destroy();
    Chart.defaults.font.family = sans();
    chart = new Chart($('chartCanvas'), { type: 'line', data: { datasets: ds }, options: options, plugins: [SharedZoom.plugin, markers] });
    renderLegend(ds);
  }
  /* The key, grouped by use (the plan, the actuals, the outlook): a row a group, led by its name, as
     the other charts' grouped keys are. The exports read the entries as they stand, one row. */
  function renderLegend(ds) {
    var el = $('chartLegend'), rows = {};
    el.innerHTML = '';
    el.classList.add('legend-grouped');
    ds.forEach(function (d, i) {
      var item = document.createElement('div');
      item.className = 'legend-item';
      SharedLegend.attach(item, SharedLegend.specOf(d), d.label);
      item.addEventListener('click', function () {
        var hide = !item.classList.contains('hidden');
        item.classList.toggle('hidden', hide);
        chart.setDatasetVisibility(i, !hide);
        chart.update();
      });
      var g = d.group || '';
      if (!rows[g]) {
        var row = document.createElement('div'), box = document.createElement('div');
        row.className = 'legend-group';
        if (g) { var head = document.createElement('span'); head.className = 'legend-group-label'; head.textContent = g + ':'; row.appendChild(head); }
        box.className = 'legend-group-items';
        row.appendChild(box);
        el.appendChild(row);
        rows[g] = box;
      }
      rows[g].appendChild(item);
    });
  }

  /* ── Exports: the chart with its title, key and credit, at the desktop size ── */
  function fileBase() {
    var n = name().trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 50);
    return 's-curve' + (n ? '-' + n : '');
  }
  function subLine() {
    if (!R || !app) return '';
    var S = app.schedule(), u = unit(), t = R.toDate;
    if (!S.acts.length) return '';
    var s = 'Status date ' + PS.fmt(S.status) + ': PV ' + fmtV(t.pv, u) + ', EV ' + fmtV(t.ev, u);
    if (R.measure === 'cost') s += ', AC ' + fmtV(t.ac, u) + ', EAC ' + fmtV(t.eac, u) + ' against BAC ' + fmtV(t.bac, u);
    return s + '. Forecast finish ' + PS.fmt(lastDay(S, true)) + '.';
  }
  function downloadBlob(blob, nm) {
    var url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url; a.download = nm;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }
  var CREDIT = 'Made using tool.adjiebrotots.com/s-curve-generator';
  function chartPng() { return SharedExport.atDesktopSize('chartCanvas', chartPngAtSize); }
  function chartPngAtSize() {
    var src = $('chartCanvas'), pad = 28, headH = 74, footH = 34, items = SharedLegend.itemsOf('chartLegend');
    var K = 1.4, markW = SharedLegend.W * K, gap = 10, itemGap = 26, legendH = items.length ? 34 : 0;
    var dpr = window.devicePixelRatio || 1, OUT = 3;
    var plotW = Math.round(src.width / dpr), plotH = Math.round(src.height / dpr);
    var outW = plotW + pad * 2, outH = plotH + headH + legendH + footH + pad;
    var out = document.createElement('canvas');
    out.width = outW * OUT; out.height = outH * OUT;
    var ctx = out.getContext('2d');
    ctx.scale(OUT, OUT);
    ctx.fillStyle = cssVar('--panel') || '#fff'; ctx.fillRect(0, 0, outW, outH);
    ctx.fillStyle = cssVar('--text'); ctx.font = '700 26px ' + sans();
    ctx.fillText(chartTitle(), pad, pad + 22);
    ctx.fillStyle = cssVar('--muted'); ctx.font = '400 15px ' + sans();
    ctx.fillText(subLine(), pad, pad + 48);
    ctx.drawImage(src, pad, headH, plotW, plotH);
    if (items.length) {
      ctx.font = '500 15px ' + sans(); ctx.textBaseline = 'middle';
      var widths = items.map(function (it) { return markW + gap + ctx.measureText(it.label).width; });
      var totalW = widths.reduce(function (a, b) { return a + b; }, 0) + itemGap * (items.length - 1);
      var x = Math.max(pad, (outW - totalW) / 2), cy = headH + plotH + legendH / 2;
      items.forEach(function (it, i) {
        SharedLegend.paint(ctx, it.swatch || { color: it.color }, x, cy, K);
        x += markW + gap; ctx.fillStyle = cssVar('--text'); ctx.fillText(it.label, x, cy);
        x += widths[i] - markW - gap + itemGap;
      });
      ctx.textBaseline = 'alphabetic';
    }
    ctx.fillStyle = cssVar('--muted'); ctx.font = '400 13px ' + sans();
    ctx.fillText(CREDIT, pad, outH - 14);
    return out;
  }
  function chartSvg() { return SharedExport.atDesktopSize('chartCanvas', chartSvgAtSize); }
  function chartSvgAtSize() {
    var src = $('chartCanvas'), NSV = 'http://www.w3.org/2000/svg', XL = 'http://www.w3.org/1999/xlink';
    var dpr = window.devicePixelRatio || 1, plotW = Math.round(src.width / dpr), plotH = Math.round(src.height / dpr);
    var pad = 20, headH = 64, footH = 24, items = SharedLegend.itemsOf('chartLegend'), markW = SharedLegend.W, gap = 7, itemGap = 19, legendH = items.length ? 24 : 0;
    var W = plotW + pad * 2, H = plotH + headH + legendH + footH + pad;
    var svg = document.createElementNS(NSV, 'svg');
    svg.setAttribute('xmlns', NSV); svg.setAttribute('xmlns:xlink', XL);
    svg.setAttribute('width', W); svg.setAttribute('height', H); svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
    function text(s, x, y, size, weight, fill, base) {
      var t = document.createElementNS(NSV, 'text');
      t.setAttribute('x', x); t.setAttribute('y', y); t.setAttribute('font-family', sans());
      t.setAttribute('font-size', size); t.setAttribute('font-weight', weight); t.setAttribute('fill', fill);
      if (base) t.setAttribute('dominant-baseline', base);
      t.textContent = s; svg.appendChild(t);
    }
    var bg = document.createElementNS(NSV, 'rect');
    bg.setAttribute('width', W); bg.setAttribute('height', H); bg.setAttribute('fill', cssVar('--panel') || '#fff'); svg.appendChild(bg);
    text(chartTitle(), pad, pad + 16, 19, 700, cssVar('--text'));
    text(subLine(), pad, pad + 34, 11, 400, cssVar('--muted'));
    var img = document.createElementNS(NSV, 'image'), href = src.toDataURL('image/png');
    img.setAttribute('x', pad); img.setAttribute('y', headH); img.setAttribute('width', plotW); img.setAttribute('height', plotH);
    img.setAttribute('href', href); img.setAttributeNS(XL, 'href', href); svg.appendChild(img);
    if (items.length) {
      var mc = document.createElement('canvas').getContext('2d');
      mc.font = '500 11px ' + sans();
      var widths = items.map(function (it) { return markW + gap + mc.measureText(it.label).width; });
      var totalW = widths.reduce(function (a, b) { return a + b; }, 0) + itemGap * (items.length - 1);
      var x = Math.max(pad, (W - totalW) / 2), cy = headH + plotH + legendH / 2;
      items.forEach(function (it, i) {
        svg.appendChild(SharedLegend.svgNode(it.swatch || { color: it.color }, x, cy, 1));
        x += markW + gap; text(it.label, x, cy, 11, 500, cssVar('--text'), 'middle');
        x += widths[i] - markW - gap + itemGap;
      });
    }
    text(CREDIT, pad, H - 10, 10, 400, cssVar('--muted'));
    var xml = '<?xml version="1.0" encoding="utf-8"?>\n' + new XMLSerializer().serializeToString(svg);
    downloadBlob(new Blob([xml], { type: 'image/svg+xml;charset=utf-8' }), fileBase() + '.svg');
  }
  function exportPng() { chartPng().toBlob(function (b) { downloadBlob(b, fileBase() + '.png'); }); }
  function exportCsv() {
    if (!R || !app) return;
    var u = unit(), C = cols(), q = function (v) { return '"' + String(v).replace(/"/g, '""') + '"'; };
    var num = function (v) { return v == null ? '' : String(Math.round(v * 1e6) / 1e6); };
    var S = app.schedule();
    var lines = [q('Created with tool.adjiebrotots.com') + (name().trim() ? ',' + q(name().trim()) : ''), q('Status date') + ',' + q(PS.iso(S.status)), ''];
    // Both: each amount followed by its share of the budget.
    var two = dual(), pct = function (v) { return v == null ? '' : num(pctOf(v)); };
    lines.push([q('Period'), q('From'), q('To')].concat([].concat.apply([], C.map(function (c) {
      var h = [q(c.h + ' (' + (u.pct ? '%' : u.sym || 'cost') + ')')];
      return two ? h.concat(q(c.h + ' (% of BAC)')) : h;
    }))).join(','));
    R.periods.forEach(function (r) {
      lines.push([q(r.label), q(PS.iso(r.from)), q(PS.iso(r.to - 1))].concat([].concat.apply([], C.map(function (c) {
        return two ? [num(r[c.k]), pct(r[c.k])] : [num(r[c.k])];
      }))).join(','));
    });
    downloadBlob(new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' }), fileBase() + '.csv');
  }

  /* ══ The fields ═══════════════════════════════════════════════════════ */
  var VTYPE_TIP = { nominal: 'Money from the Resources, forecast to the EAC.', weighted: 'Progress, each task weighed by Weight by, forecast to 100%.',
    both: 'Money, each amount also as a percent of the budget (BAC): a second axis on the right and both figures in every cell.' };
  function syncUI() {
    mirrorCur();
    $('vtypeTip').setAttribute('data-tip', VTYPE_TIP[VTYPE_TIP[val('vtype')] ? val('vtype') : 'nominal']);
  }
  /* ── The currency: the project's own (the project card), kept in this page's old fields too ──
     Before the currency was the project's, this page had its own Currency (#unit, with #unitOther
     for a symbol of one's own), saved with the page, in a Share link and an AI link (unit=Rp).
     Those two fields stay, out of sight, so what was saved with them still opens: they
     mirror the project's currency, and when what is opened carries a different one, or a project
     with no currency of its own, it becomes the project's. */
  var UNITS = ['$', 'A$', 'S$', '€', '£', '¥', 'Rp', '₹', 'RM'];
  var lastMirror = null, legacyExtra = false;
  function unitCur() {
    var u = val('unit');
    return u === 'other' ? PS.curText(val('unitOther')) : PS.curText(u);
  }
  function mirrorCur() {
    if (!app) return;
    var c = PS.curText(app.project().cur), listed = c === '' || UNITS.indexOf(c) >= 0;
    $('unit').value = c === '' ? '' : listed ? c : 'other';
    $('unitOther').value = listed ? '' : c;
    lastMirror = c;
  }
  // A change to the old fields (an AI link set in the page): the project's currency follows.
  function fromUnit() {
    if (!app) return;
    var c = unitCur();
    if (c === PS.curText(app.project().cur)) return;
    app.load(Object.assign({}, app.project(), { cur: c }), { quiet: true });
    save();
  }
  // Opened state (the cache, a file, a link): the page's own currency of before, when it says another.
  function adoptUnit(saved, api) {
    var f = saved && (saved.__fields || saved) || {}, P = api.project();
    var named = Object.prototype.hasOwnProperty.call(f, 'v:unit') || Object.prototype.hasOwnProperty.call(f, 'v:unitOther');
    var c = unitCur();
    if (named && (legacyExtra || c !== (lastMirror == null ? PS.curText(P.cur) : lastMirror))) P.cur = c;
    legacyExtra = false;
  }
  function save() { if (app) app.save(); }

  function compute() {
    var S = app.schedule();
    R = SC.build(S, { measure: measureAsked(), period: scale() });
    renderKpis();
    renderChecks();
    renderTable();
    renderAssumptions();
    $('chartTitle').textContent = chartTitle();
  }
  // A change of this view's own: the project is as it was.
  function recompute() {
    if (!app) return;
    compute();
    if (app.view() === 'scurve') drawChart();
  }

  /* ══ Wiring ═══════════════════════════════════════════════════════════ */
  function wire() {
    SharedSeg.fromSelect($('vtype'), { labelOf: function (o) { return o.textContent; }, ariaLabel: 'Measure', className: 'sc-seg' });
    $('vtype').addEventListener('change', function () { syncUI(); save(); recompute(); });
    $('unit').addEventListener('change', fromUnit);
    $('unitOther').addEventListener('input', fromUnit);
    $('scaleSel').addEventListener('change', function () { recompute(); });
    $('svgBtn').addEventListener('click', chartSvg);
    $('pngBtn').addEventListener('click', exportPng);
    $('copyBtn').addEventListener('click', function () { var b = this; SharedShare.copyImage(function () { return chartPng(); }, b); });
    $('resetZoomBtn').addEventListener('click', function () { if (chart) chart.resetZoom(); });
    $('csvBtn').addEventListener('click', exportCsv);
    $('chartCanvas').addEventListener('mouseleave', function () { $('hoverBox').textContent = ''; });
    new MutationObserver(function () { if (R && app && app.view() === 'scurve') drawChart(); }).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  }

  /* ══ The page, for the shared workspace ═══════════════════════════════ */
  window.PS_PAGE = {
    tool: 's-curve-generator', ns: 's-curve-generator', summary: false, legacyCur: '$', preset: 'fitout',
    // The Display dialog's boxes for the S-curve (workspace.js counts what is hidden; drawChart reads them).
    display: { scurve: ['scActual', 'scFc', 'scStatus', 'scBac', 'scKpi', 'scTable'] },
    views: { scurve: { draw: function (P, S, api) { app = api; if (!R) compute(); drawChart(); } } },
    // The project changed (or was opened): the answer again.
    onView: function (v, api) { app = api; },
    onRefresh: function (P, S, api) { app = api; syncUI(); compute(); },
    // State saved by the page before this version held the project inside { v: 2, project }.
    extraRestore: function (o) {
      var q = o && typeof o === 'object' && o.project && !Array.isArray(o.rows) ? o.project : o;
      // A project saved before it held a currency of its own: the page's old Currency field gives it.
      legacyExtra = !!q && typeof q === 'object' && !Object.prototype.hasOwnProperty.call(q, 'cur');
      return q;
    },
    onRestore: function (saved, api) { app = api; adoptUnit(saved, api); syncUI(); },
    // A scenario file (.json) saved while the page had a save button still opens, through Upload.
    readFile: function (file, api) {
      if (!/\.json$/i.test(file.name || '')) return null;
      return file.text().then(function (t) {
        var o = null;
        try { o = JSON.parse(t); } catch (e) {}
        if (!isSaved(o)) throw new Error('That file is not a saved scenario for this tool.');
        return { open: function () { api.persist().load(o.state); }, report: { errors: [], warns: [], notes: [] } };
      });
    },
    onReady: function (api) {
      app = api;
      // Share links have always carried the state in a scenario file's shape, so they keep it.
      if (window.SharedShare) SharedShare.state({
        save: function () { return { tool: TOOL, kind: 'scenario', version: 1, state: api.persist().snapshot() }; },
        load: function (o) { if (isSaved(o)) api.persist().load(o.state); }
      });
      syncUI();
      recompute();
    }
  };
  wire();

  // For the audit and the tour.
  window.SCApp = { result: function () { return R; }, chartPng: chartPng, preset: function (k) { if (window.PSApp) window.PSApp.preset(k); } };
})();
